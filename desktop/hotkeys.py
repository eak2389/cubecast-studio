"""Global hotkeys for the desktop app: combos that work while another window (a game) has focus.

Combos use the page's format: optional "Ctrl+", "Alt+", "Shift+", then a KeyboardEvent.code
("Ctrl+Alt+Digit1"). Only combos with Ctrl or Alt are claimed: a bare key would stop that key
from typing anywhere on the computer.
"""

MOD_ALT, MOD_CONTROL, MOD_SHIFT = 0x1, 0x2, 0x4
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


def parse_combo(combo):
    """'Ctrl+Alt+Digit1' -> (modifiers, vk), or None if it has no Ctrl/Alt or the key isn't known."""
    *mods, code = (combo or '').split('+')
    if any(m not in _MODS for m in mods):
        return None
    flags = 0
    for m in mods:
        flags |= _MODS[m]
    if not flags & (MOD_CONTROL | MOD_ALT) or code not in CODE_TO_VK:
        return None
    return flags, CODE_TO_VK[code]
