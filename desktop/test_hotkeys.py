"""Tests for desktop/hotkeys.py. Run from the repo root: python -m unittest desktop.test_hotkeys -v"""
import unittest

from desktop.hotkeys import parse_combo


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


if __name__ == '__main__':
    unittest.main()
