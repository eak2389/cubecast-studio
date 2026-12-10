# Global hotkeys (work while gaming) — design

## Why
The streamer uses CubeCast Studio while playing a game. Today hotkeys (expressions 1–8, hop, tilt…)
only fire when the CubeCast window has focus, so they're useless mid-game. Goal: trigger the same
actions and expressions from inside the game, without the game also reacting to the key.

## Goals
- In the Windows app (`.exe`), hotkeys that include **Ctrl or Alt** work system-wide, even when a
  game or OBS has focus.
- Works for both action hotkeys (hop, tilt, recenter, stage mode…) and expression hotkeys,
  including **Hold** expressions (on while the key is down, off when released).
- The game does not receive a combo that CubeCast has claimed.
- The user can see which hotkeys are global and is told when a combo can't be claimed.

## Non-goals
- Global hotkeys in the browser version or an OBS Browser Source (not possible from a web page);
  there everything keeps working as today, window-only.
- Bare keys (`1`, `H`) as global hotkeys: they would block typing that key everywhere.
- Stream Deck / Twitch / remote control (later features).

## Anti-goals
- Anything that looks like a keylogger (no low-level keyboard hook) or trips anti-cheat / antivirus.
- An action firing twice for one key press (once global, once from the focused window).

## Approaches considered
- **A. `RegisterHotKey` via ctypes (chosen by the user).** Windows tells us only about the combos we
  register and doesn't pass them on to the game. No new dependency. Needs Ctrl/Alt. No key-up event,
  so key release is detected by polling `GetAsyncKeyState`. Registration can fail if another app owns
  the combo.
- B. Low-level keyboard hook (pynput/keyboard). Sees every key, passes keys through, native key-up.
  Rejected: keylogger-like, antivirus/anti-cheat risk, game also reacts to the key.

## Design
**Python side (`desktop/main.py`, new `desktop/hotkeys.py`):**
- A background thread owns all registrations and runs a Win32 message loop
  (`RegisterHotKey(NULL, id, mods | MOD_NOREPEAT, vk)` + `GetMessageW`). Changes are sent to that
  thread (e.g. `PostThreadMessageW` with a custom message), because hotkeys belong to the thread that
  registered them.
- On `WM_HOTKEY`: call into the page with `window.evaluate_js("window.__cubecast.globalKey(combo, 'down')")`,
  then poll `GetAsyncKeyState(vk)` every ~20 ms until released and send `'up'`.
- Exposed to the page through pywebview `js_api`:
  `set_hotkeys(combos) -> {combo: ok}`, `pause()`, `resume()`.
- Combo strings use the app's existing format (`Ctrl+Alt+Shift+Digit1`, from `comboOf`). A table maps
  `KeyboardEvent.code` → virtual-key code (letters, digits, F1–F24, numpad, arrows, common punctuation).
  Codes without a mapping are reported as not ok.
- All hotkeys are unregistered when the app closes.

**Page side (`index.html`):**
- Detect the desktop app (`window.pywebview` after the `pywebviewready` event). In the browser nothing
  changes.
- After any hotkey change (and at start), send every action/expression combo that contains Ctrl or Alt
  to `set_hotkeys`. Mark each one in the Hotkeys table and the expression list: 🌐 = works while gaming,
  ⚠ = couldn't be claimed (taken by another app), no mark = only while CubeCast is focused.
- `globalKey(combo, phase)` runs the same code path as a local key press (`doAction` /
  `triggerExpr` with down/up), so Hold expressions work.
- The local `keydown` handler skips combos that are currently claimed globally, so nothing fires twice.
- While the user is recording a new hotkey, global hotkeys are paused, so the combo reaches the
  recorder; they're re-registered afterwards.
- Hotkeys tab gets a one-line hint: "Hotkeys with Ctrl or Alt work while you're in a game (desktop app)",
  and a button **"Use gaming hotkeys (Ctrl+Alt+…)"** that adds Ctrl+Alt to every bare-key hotkey
  (actions and expressions) so the whole set becomes global in one click. Defaults stay as they are.
- New strings get Thai translations in the existing table.

## Left to the builder
- Exact polling interval and thread-safety details of calling `evaluate_js` from the hotkey thread.
- Exact wording of the hint and badges (EN + TH).
- How to test without a game: e.g. focus Notepad and press the combo.
