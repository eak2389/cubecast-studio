"""Global hotkeys for the desktop app: combos that work while another window (a game) has focus.

Combos use the page's format: optional "Ctrl+", "Alt+", "Shift+", then a KeyboardEvent.code
("Ctrl+Alt+Digit1"). Only combos with Ctrl or Alt are claimed: a bare key would stop that key
from typing anywhere on the computer.
"""

import ctypes
import queue
import threading
import time
from ctypes import wintypes

MOD_ALT, MOD_CONTROL, MOD_SHIFT, MOD_NOREPEAT = 0x1, 0x2, 0x4, 0x4000
WM_QUIT, WM_HOTKEY, WM_WAKE = 0x0012, 0x0312, 0x8000 + 1  # WM_WAKE = WM_APP + 1: "requests are queued"
_MODS = {'Ctrl': MOD_CONTROL, 'Alt': MOD_ALT, 'Shift': MOD_SHIFT}

# KeyboardEvent.code -> Windows virtual-key code
CODE_TO_VK = {
    **{f'Key{c}': ord(c) for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'},
    **{f'Digit{d}': 0x30 + d for d in range(10)},
    **{f'F{n}': 0x6F + n for n in range(1, 25)},
    **{f'Numpad{d}': 0x60 + d for d in range(10)},
    'NumpadMultiply': 0x6A, 'NumpadAdd': 0x6B, 'NumpadSubtract': 0x6D, 'NumpadDecimal': 0x6E, 'NumpadDivide': 0x6F,
    'ArrowLeft': 0x25, 'ArrowUp': 0x26, 'ArrowRight': 0x27, 'ArrowDown': 0x28,
    'Space': 0x20, 'Enter': 0x0D, 'Tab': 0x09,
    'Insert': 0x2D, 'Delete': 0x2E, 'Home': 0x24, 'End': 0x23, 'PageUp': 0x21, 'PageDown': 0x22,
    'Backquote': 0xC0, 'Minus': 0xBD, 'Equal': 0xBB, 'BracketLeft': 0xDB, 'BracketRight': 0xDD,
    'Backslash': 0xDC, 'Semicolon': 0xBA, 'Quote': 0xDE, 'Comma': 0xBC, 'Period': 0xBE, 'Slash': 0xBF,
}

# Shortcuts every Windows user relies on: claiming one would stop copy, save, close… in every app,
# so these stay window-only. With an extra modifier (Ctrl+Shift+C) they're fair game.
SYSTEM_SHORTCUTS = {
    *(f'Ctrl+Key{c}' for c in 'ACFNOPRSTVWXYZ'), 'Ctrl+Tab', 'Ctrl+Escape',
    'Alt+F4', 'Alt+Tab', 'Alt+Space', 'Alt+Escape',
}


def parse_combo(combo):
    """'Ctrl+Alt+Digit1' -> (modifiers, vk), or None if it has no Ctrl/Alt or the key isn't known."""
    *mods, code = (combo or '').split('+')
    if combo in SYSTEM_SHORTCUTS or any(m not in _MODS for m in mods):
        return None
    flags = 0
    for m in mods:
        flags |= _MODS[m]
    if not flags & (MOD_CONTROL | MOD_ALT) or code not in CODE_TO_VK:
        return None
    return flags, CODE_TO_VK[code]


class HotkeyManager:
    """Claims combos with RegisterHotKey on a thread of its own and reports presses and releases.

    Windows sends WM_HOTKEY only to the thread that registered the combo, so every
    (un)registration runs on that thread: other threads queue a request and wake it.
    Windows doesn't report the release, so after a press the main key is polled until it's up.
    Callbacks run on a short-lived worker thread per press (press, then release, in order).
    """

    def __init__(self, on_press, on_release):
        self.on_press, self.on_release = on_press, on_release
        self._requests = queue.Queue()
        self._claimed = {}   # hotkey id -> (combo, vk)
        self._wanted = []    # what set_hotkeys last asked for, re-claimed by resume()
        self._tid = None
        self._thread = None
        self._user32 = ctypes.WinDLL('user32', use_last_error=True)
        self._user32.PostThreadMessageW.argtypes = [wintypes.DWORD, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        self._user32.GetMessageW.argtypes = [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT]
        self._user32.PeekMessageW.argtypes = [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT, wintypes.UINT]

    def start(self):
        ready = threading.Event()
        self._thread = threading.Thread(target=self._run, args=(ready,), name='global-hotkeys', daemon=True)
        self._thread.start()
        ready.wait(5)

    def set_hotkeys(self, combos):
        """Claim exactly these combos (releasing the rest). Returns {combo: claimed?}."""
        wanted = self._wanted = list(combos)
        return self._on_thread(lambda: self._claim(wanted))  # this call's combos, even if another call follows

    def pause(self):
        self._on_thread(self._release_all)

    def resume(self):
        return self._on_thread(lambda: self._claim(self._wanted))

    def stop(self):
        if self._tid is not None:
            self._user32.PostThreadMessageW(self._tid, WM_QUIT, 0, 0)
            self._thread.join(2)
            self._tid = None

    # ---- on the hotkey thread ----
    def _run(self, ready):
        self._tid = ctypes.windll.kernel32.GetCurrentThreadId()
        msg = wintypes.MSG()
        self._user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 0)  # creates this thread's message queue
        ready.set()
        try:
            while self._user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == WM_HOTKEY:
                    self._pressed(msg.wParam)
                elif msg.message == WM_WAKE:
                    self._serve_requests()
        finally:
            self._release_all()
            self._serve_requests()  # nobody waits forever on a request that arrived during shutdown

    def _serve_requests(self):
        while True:
            try:
                fn, box, done = self._requests.get_nowait()
            except queue.Empty:
                return
            try:
                box['result'] = fn()
            except Exception as e:  # handed back to the caller
                box['error'] = e
            done.set()

    def _claim(self, combos):
        self._release_all()
        result = {}
        for combo in dict.fromkeys(combos):  # each combo once, in order
            parsed, ok = parse_combo(combo), False
            if parsed:
                mods, vk = parsed
                hid = len(self._claimed) + 1
                ok = bool(self._user32.RegisterHotKey(None, hid, mods | MOD_NOREPEAT, vk))
                if ok:
                    self._claimed[hid] = (combo, vk)
            result[combo] = ok
        return result

    def _release_all(self):
        for hid in self._claimed:
            self._user32.UnregisterHotKey(None, hid)
        self._claimed.clear()

    def _pressed(self, hid):
        hit = self._claimed.get(hid)
        if hit:
            threading.Thread(target=self._press_then_release, args=hit, daemon=True).start()

    # ---- elsewhere ----
    def _press_then_release(self, combo, vk):
        try:
            self.on_press(combo)
        finally:  # a failed press must still be released, or a Hold expression stays on
            while self._user32.GetAsyncKeyState(vk) & 0x8000:
                time.sleep(0.02)
            self.on_release(combo)

    def _on_thread(self, fn):
        if self._tid is None:
            raise RuntimeError('HotkeyManager is not running')
        box, done = {}, threading.Event()
        self._requests.put((fn, box, done))
        self._user32.PostThreadMessageW(self._tid, WM_WAKE, 0, 0)
        if not done.wait(5):
            raise TimeoutError('hotkey thread did not answer')
        if 'error' in box:
            raise box['error']
        return box['result']
