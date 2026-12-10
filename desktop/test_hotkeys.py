"""Tests for desktop/hotkeys.py. Run from the repo root: python -m unittest desktop.test_hotkeys -v

The HotkeyManager tests press real keys with SendInput (Ctrl+Alt+Shift+F13/F14, which nothing
normally uses), so they need an interactive Windows desktop.
"""
import ctypes
import sys
import threading
import time
import unittest

from desktop.hotkeys import parse_combo

if sys.platform == 'win32':
    from ctypes import wintypes
    from desktop.hotkeys import HotkeyManager

    user32 = ctypes.WinDLL('user32', use_last_error=True)
    VK_CONTROL, VK_MENU, VK_SHIFT, VK_F13 = 0x11, 0x12, 0x10, 0x7C
    KEYEVENTF_KEYUP = 0x2

    class KEYBDINPUT(ctypes.Structure):
        _fields_ = [('wVk', wintypes.WORD), ('wScan', wintypes.WORD), ('dwFlags', wintypes.DWORD),
                    ('time', wintypes.DWORD), ('dwExtraInfo', ctypes.c_size_t)]

    class _U(ctypes.Union):  # sized like the largest member (MOUSEINPUT) so cbSize is right
        _fields_ = [('ki', KEYBDINPUT), ('pad', ctypes.c_byte * 32)]

    class INPUT(ctypes.Structure):
        _fields_ = [('type', wintypes.DWORD), ('u', _U)]

    def send_keys(*events):
        """events: (vk, down) pairs, sent in order."""
        arr = (INPUT * len(events))()
        for i, (vk, down) in enumerate(events):
            arr[i].type = 1  # INPUT_KEYBOARD
            arr[i].u.ki = KEYBDINPUT(vk, 0, 0 if down else KEYEVENTF_KEYUP, 0, 0)
        sent = user32.SendInput(len(events), arr, ctypes.sizeof(INPUT))
        assert sent == len(events), ctypes.get_last_error()

    MODS = (VK_CONTROL, VK_MENU, VK_SHIFT)

    def press_mods():
        send_keys(*[(vk, True) for vk in MODS])

    def release_mods():
        send_keys(*[(vk, False) for vk in reversed(MODS)])


@unittest.skipUnless(sys.platform == 'win32', 'Windows only')
class ManagerTest(unittest.TestCase):
    A, B = 'Ctrl+Alt+Shift+F13', 'Ctrl+Alt+Shift+F14'

    def setUp(self):
        self.pressed, self.released = [], []
        self.press_evt, self.release_evt = threading.Event(), threading.Event()
        self.m = HotkeyManager(lambda c: (self.pressed.append(c), self.press_evt.set()),
                               lambda c: (self.released.append(c), self.release_evt.set()))
        self.m.start()

    def tearDown(self):
        send_keys((VK_F13, False), *[(vk, False) for vk in MODS])  # never leave a key stuck down
        self.m.stop()

    def claim_here(self, combo, hid):
        mods, vk = parse_combo(combo)
        return bool(user32.RegisterHotKey(None, hid, mods, vk))

    def test_press_and_release_reported(self):
        self.assertEqual(self.m.set_hotkeys([self.A]), {self.A: True})
        press_mods(); send_keys((VK_F13, True))
        self.assertTrue(self.press_evt.wait(1))
        send_keys((VK_F13, False)); release_mods()
        self.assertTrue(self.release_evt.wait(1))
        self.assertEqual((self.pressed, self.released), ([self.A], [self.A]))

    def test_release_reported_when_main_key_up(self):
        self.m.set_hotkeys([self.A])
        press_mods(); send_keys((VK_F13, True))
        self.assertTrue(self.press_evt.wait(1))
        release_mods()
        time.sleep(0.2)
        self.assertEqual(self.released, [])
        send_keys((VK_F13, False))
        self.assertTrue(self.release_evt.wait(0.5))

    def test_taken_combo_reports_false(self):
        self.assertTrue(self.claim_here(self.B, 0xB00))
        try:
            self.assertEqual(self.m.set_hotkeys([self.B]), {self.B: False})
        finally:
            user32.UnregisterHotKey(None, 0xB00)

    def test_pause_unregisters(self):
        self.m.set_hotkeys([self.A])
        self.m.pause()
        self.assertTrue(self.claim_here(self.A, 0xB01))
        user32.UnregisterHotKey(None, 0xB01)
        self.assertEqual(self.m.resume(), {self.A: True})

    def test_set_replaces_previous(self):
        self.m.set_hotkeys([self.A])
        self.m.set_hotkeys([self.B])
        self.assertTrue(self.claim_here(self.A, 0xB02))
        user32.UnregisterHotKey(None, 0xB02)

    def test_each_call_answers_for_its_own_combos(self):
        # keep the hotkey thread busy so two set_hotkeys calls are queued together
        threading.Thread(target=self.m._on_thread, args=(lambda: time.sleep(0.3),)).start()
        time.sleep(0.05)
        first = {}
        t = threading.Thread(target=lambda: first.update(self.m.set_hotkeys([self.A])))
        t.start(); time.sleep(0.05)
        second = self.m.set_hotkeys([self.B])
        t.join(2)
        self.assertEqual((first, second), ({self.A: True}, {self.B: True}))

    def test_release_still_reported_when_press_callback_fails(self):
        def boom(combo):
            self.pressed.append(combo); self.press_evt.set()
            raise RuntimeError('page went away')
        self.m.on_press = boom
        self.m.set_hotkeys([self.A])
        press_mods(); send_keys((VK_F13, True))
        self.assertTrue(self.press_evt.wait(1))
        send_keys((VK_F13, False)); release_mods()
        self.assertTrue(self.release_evt.wait(1))

    def test_duplicates_and_invalid(self):
        self.assertEqual(self.m.set_hotkeys([self.A, self.A, 'Digit1']), {self.A: True, 'Digit1': False})


class ParseComboTest(unittest.TestCase):
    def test_ctrl_alt_digit(self):
        self.assertEqual(parse_combo('Ctrl+Alt+Digit1'), (0x3, 0x31))

    def test_alt_letter(self):
        self.assertEqual(parse_combo('Alt+KeyH'), (0x1, 0x48))

    def test_ctrl_shift_function_key(self):
        self.assertEqual(parse_combo('Ctrl+Shift+F5'), (0x6, 0x74))

    def test_ctrl_numpad(self):
        self.assertEqual(parse_combo('Ctrl+Numpad3'), (0x2, 0x63))

    def test_bare_key_is_not_global(self):
        self.assertIsNone(parse_combo('Digit1'))

    def test_shift_only_is_not_global(self):
        self.assertIsNone(parse_combo('Shift+KeyE'))

    def test_empty_combo(self):
        self.assertIsNone(parse_combo(''))

    def test_unmapped_code(self):
        self.assertIsNone(parse_combo('Ctrl+IntlRo'))

    def test_system_shortcuts_are_never_claimed(self):
        for combo in ('Ctrl+KeyC', 'Ctrl+KeyV', 'Ctrl+KeyS', 'Ctrl+KeyZ', 'Alt+F4', 'Alt+Tab', 'Ctrl+Tab'):
            self.assertIsNone(parse_combo(combo), combo)
        self.assertEqual(parse_combo('Ctrl+Shift+KeyC'), (0x6, 0x43))  # with another modifier it's free


if __name__ == '__main__':
    unittest.main()
