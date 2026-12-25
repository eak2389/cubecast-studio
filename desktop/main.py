"""CubeCast Studio — desktop app.

Opens the studio (app/index.html) in its own window using Edge WebView2, which ships with Windows 11.
Everything the page needs (three.js, the face-tracking model) is bundled, so it also runs offline.
Settings, skins and models are kept in %APPDATA%\\CubeCastStudio between launches.
"""
import ctypes
import json
import os
import sys
import threading
from ctypes import wintypes

import webview

from donations import DonationReader
from hotkeys import HotkeyManager
from remote import RemoteServer
from virtualcam import VirtualCamera

APP_NAME = 'CubeCast Studio'
# A fixed address: the browser keeps saved data per address, so it must not change between launches.
PORT = 51730


def resource(*parts):
    base = getattr(sys, '_MEIPASS', os.path.dirname(os.path.abspath(__file__)))  # PyInstaller unpacks here
    return os.path.join(base, *parts)


media_allowed = threading.Event()  # set once the camera and microphone may be opened without a question


def allow_camera_and_mic(window):
    """Face tracking and lip-sync need the camera/microphone; grant them without a browser prompt."""
    if getattr(allow_camera_and_mic, 'done', False):  # 'loaded' fires on every reload; hook once
        return
    allow_camera_and_mic.done = True
    try:
        from System import Action
        from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind as Kind, CoreWebView2PermissionState as State
        form = window.native

        def on_permission(sender, args):
            if args.PermissionKind in (Kind.Camera, Kind.Microphone):
                args.State = State.Allow

        def install():
            core = form.webview.CoreWebView2
            core.PermissionRequested += on_permission  # += makes the .NET event handler; add_PermissionRequested wouldn't take a function

        form.Invoke(Action(install))
    except Exception as e:  # never stop the app over this; WebView2 then just asks the user itself
        print('permission hook not installed:', e)
    finally:
        media_allowed.set()


def already_running():
    """True when CubeCast is open already: two windows would overwrite each other's settings and fight over
    the global hotkeys. Brings the open window to the front."""
    kernel32, user32 = ctypes.WinDLL('kernel32', use_last_error=True), ctypes.WinDLL('user32')
    kernel32.CreateMutexW.restype = wintypes.HANDLE
    user32.FindWindowW.restype = wintypes.HWND
    user32.IsIconic.argtypes = user32.SetForegroundWindow.argtypes = [wintypes.HWND]
    user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    already_running.mutex = kernel32.CreateMutexW(None, False, 'CubeCastStudio.running')  # Windows frees it when the app ends
    if ctypes.get_last_error() != 183:  # ERROR_ALREADY_EXISTS
        return False
    hwnd = user32.FindWindowW(None, APP_NAME)
    if hwnd:
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        user32.SetForegroundWindow(hwnd)
    return True


class Api:
    """What the page can call as window.pywebview.api.*: hotkeys that work while gaming, the remote control, the virtual camera, donations."""

    def __init__(self, hotkeys, remote, camera, donations):
        self._hotkeys, self._remote, self._camera, self._donations = hotkeys, remote, camera, donations

    def set_hotkeys(self, combos):
        return self._hotkeys.set_hotkeys(combos)

    def pause_hotkeys(self):
        self._hotkeys.pause()

    def resume_hotkeys(self):
        return self._hotkeys.resume()

    def media_ready(self):
        return media_allowed.wait(8)

    def start_remote(self, key, lan):
        return self._remote.start(key, bool(lan))

    def stop_remote(self):
        self._remote.stop()

    def set_remote(self, state):
        self._remote.set_state(state)

    def vcam_start(self, width, height, fps):
        return self._camera.start(width, height, fps)

    def vcam_stop(self):
        self._camera.stop()

    def donate_key(self, key):
        return self._donations.set_key(key)

    def donate_forget(self):
        self._donations.forget_key()

    def donate_start(self):
        self._donations.start()

    def donate_stop(self):
        self._donations.stop()

    def donate_poll(self, session, seq):
        return self._donations.poll(session, seq)


def main():
    if already_running():
        return
    data_dir = os.path.join(os.environ.get('APPDATA', os.path.expanduser('~')), 'CubeCastStudio')
    os.makedirs(data_dir, exist_ok=True)
    # a hotkey pressed in a game may play an effect's sound before the window was ever clicked
    browser_args = os.environ.get('WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS', '')
    os.environ['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'] = f'{browser_args} --autoplay-policy=no-user-gesture-required'.strip()
    webview.settings['ALLOW_DOWNLOADS'] = True  # "save .json", screenshots, emotes
    webview.settings['OPEN_DEVTOOLS_IN_DEBUG'] = False
    # hotkeys with Ctrl/Alt work while a game has focus: presses are passed on to the page
    def tell_page(phase):
        return lambda combo: window.evaluate_js(f'window.__cubecast?.globalKey({json.dumps(combo)}, {json.dumps(phase)})')
    hotkeys = HotkeyManager(tell_page('down'), tell_page('up'))
    hotkeys.start()
    remote = RemoteServer(lambda button, phase: window.evaluate_js(f'window.__cubecast?.remotePress({json.dumps(button)}, {json.dumps(phase)})'), resource('app', 'remote.html'))
    camera, donations = VirtualCamera(), DonationReader(os.path.join(data_dir, 'easydonate.key'))
    window = webview.create_window(
        APP_NAME, resource('app', 'index.html'), js_api=Api(hotkeys, remote, camera, donations),
        width=1360, height=860, min_size=(900, 600), background_color='#0e1015', text_select=True,
    )
    window.events.loaded += lambda: allow_camera_and_mic(window)
    window.events.closing += hotkeys.stop
    window.events.closed += lambda: (remote.stop(), camera.stop(), donations.stop())
    webview.start(
        gui='edgechromium', http_server=True, http_port=PORT,
        private_mode=False, storage_path=data_dir, debug='--debug' in sys.argv,
        icon=resource('icon.ico'),
    )


if __name__ == '__main__':
    main()
