# Global Hotkeys Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Windows app, hotkeys that include Ctrl or Alt trigger CubeCast actions and expressions even while a game has focus.

**Architecture:** A new `desktop/hotkeys.py` owns a Win32 thread that registers combos with `RegisterHotKey` and reports press/release; `desktop/main.py` exposes it to the page through pywebview `js_api` and forwards presses with `evaluate_js`. `index.html` decides which combos are global, shows their status, and runs them through the same code path as a local key press.

**Tech Stack:** Python 3 + ctypes (user32), pywebview (Edge WebView2), plain JS in `index.html`. Tests: Python `unittest` (no new dependency); page behavior checked in the browser preview with a stubbed `window.pywebview`.

**Spec:** `docs/superpowers/specs/2026-12-11-global-hotkeys-design.md`

## Global Constraints

- Only combos containing **Ctrl or Alt** are global. Bare keys and Shift-only combos stay window-only.
- `RegisterHotKey` only; no low-level keyboard hook, no new runtime dependency.
- Combo string format is the app's existing one: modifiers in the order `Ctrl+Alt+Shift+`, then `KeyboardEvent.code` (e.g. `Ctrl+Alt+Digit1`).
- Browser version and OBS Browser Source behave exactly as today.
- Every new UI string has an English text and a Thai entry in the `TH` table.
- Combos are registered with `MOD_NOREPEAT`; all are unregistered when the app closes.

## Review Focus

1. A global combo pressed while the CubeCast window has focus must fire **once**, not twice — Task 4 test `focusedGlobalComboFiresOnce`.
2. A **Hold** expression on a global combo turns off when the main key is released, even if Ctrl/Alt were let go first — Task 2 test `test_release_reported_when_main_key_up`.
3. Recording a new hotkey while the same combo is registered globally must reach the recorder — Task 4 test `recordingPausesGlobal`.
4. The same combo on an action and an expression is registered once and does what a local press does (action wins) — Task 4 test `duplicateComboRegisteredOnce`.
5. A combo another app already owns is marked ⚠ and still works while CubeCast is focused — Task 2 test `test_taken_combo_reports_false`, Task 4 test `takenComboStillWorksLocally`.

---

### Task 1: Combo parsing

**Files:**
- Create: `desktop/hotkeys.py`
- Test: `desktop/test_hotkeys.py`

**Interfaces:**
- Produces: `parse_combo(combo: str) -> tuple[int, int] | None` returning `(modifiers, vk)` with `MOD_ALT=0x1, MOD_CONTROL=0x2, MOD_SHIFT=0x4` (no `MOD_NOREPEAT`), or `None` when the combo has no Ctrl/Alt or its key code has no mapping. Module constant `CODE_TO_VK: dict[str, int]`.

- [ ] **Step 1: Write the failing tests** (`unittest.TestCase` class `ParseComboTest`)
  - `parse_combo('Ctrl+Alt+Digit1') == (0x3, 0x31)`
  - `parse_combo('Alt+KeyH') == (0x1, 0x48)`
  - `parse_combo('Ctrl+Shift+F5') == (0x6, 0x74)`
  - `parse_combo('Ctrl+Numpad3') == (0x2, 0x63)`
  - `parse_combo('Digit1') is None`, `parse_combo('Shift+KeyE') is None`, `parse_combo('') is None`
  - `parse_combo('Ctrl+IntlRo') is None` (unmapped code)
- [ ] **Step 2: Run and see it fail** — `python -m unittest desktop.test_hotkeys -v` → ImportError / AttributeError.
- [ ] **Step 3: Implement `parse_combo` and `CODE_TO_VK`** covering `KeyA–KeyZ`, `Digit0–9`, `F1–F24`, `Numpad0–9`, `NumpadAdd/Subtract/Multiply/Divide/Decimal`, arrows, `Space`, `Enter`, `Tab`, `Backquote`, `Minus`, `Equal`, `BracketLeft/Right`, `Backslash`, `Semicolon`, `Quote`, `Comma`, `Period`, `Slash`, `Insert`, `Delete`, `Home`, `End`, `PageUp`, `PageDown`.
- [ ] **Step 4: Run and see it pass** — same command → OK.
- [ ] **Step 5: Commit** — `git add desktop/hotkeys.py desktop/test_hotkeys.py && git commit -m "Add combo parsing for global hotkeys"`

### Task 2: Hotkey thread

**Files:**
- Modify: `desktop/hotkeys.py`
- Test: `desktop/test_hotkeys.py`

**Interfaces:**
- Consumes: `parse_combo` (Task 1).
- Produces: `class HotkeyManager(on_press: Callable[[str], None], on_release: Callable[[str], None])` with
  `start() -> None`, `set_hotkeys(combos: list[str]) -> dict[str, bool]` (blocks until the hotkey thread has re-registered; duplicates collapse to one entry; unparseable combos map to `False`), `pause() -> None` (unregister all, remember the list), `resume() -> dict[str, bool]`, `stop() -> None` (unregister all, end the thread). Callbacks run on a worker thread.

- [ ] **Step 1: Write the failing tests** (class `ManagerTest`, Windows only, `skipUnless(sys.platform == 'win32')`). Use `SendInput` from the test to press `Ctrl+Alt+Shift+F13` (unlikely to be taken).
  - `test_press_and_release_reported`: after `set_hotkeys(['Ctrl+Alt+Shift+F13'])` returns `{'Ctrl+Alt+Shift+F13': True}`, pressing and releasing the combo calls `on_press('Ctrl+Alt+Shift+F13')` then `on_release('Ctrl+Alt+Shift+F13')` within 1 s.
  - `test_release_reported_when_main_key_up`: press combo, release Ctrl/Alt/Shift first, F13 still down → no release yet after 200 ms; release F13 → `on_release` within 500 ms.
  - `test_taken_combo_reports_false`: register `Ctrl+Alt+Shift+F14` with ctypes in the test thread first; `set_hotkeys(['Ctrl+Alt+Shift+F14'])` → `{...: False}`.
  - `test_pause_unregisters`: after `pause()`, a test-thread `RegisterHotKey` of the same combo succeeds; after unregistering it, `resume()` returns `True` for the combo.
  - `test_set_replaces_previous`: `set_hotkeys([A])` then `set_hotkeys([B])` → A can be registered by the test thread (it was released).
- [ ] **Step 2: Run and see them fail** — `python -m unittest desktop.test_hotkeys -v`.
- [ ] **Step 3: Implement `HotkeyManager`.** Thread runs `GetMessageW` loop; requests from other threads are queued and the thread is woken with `PostThreadMessageW(tid, WM_APP + 1, 0, 0)`; `set_hotkeys`/`pause`/`resume` wait on a `threading.Event` for the result. On `WM_HOTKEY` call `on_press`, then poll `GetAsyncKeyState(vk) & 0x8000` every 20 ms on a separate short-lived thread until up, then call `on_release`. Register with `mods | MOD_NOREPEAT (0x4000)`.
- [ ] **Step 4: Run and see them pass.**
- [ ] **Step 5: Commit** — `git commit -m "Add a RegisterHotKey thread for global hotkeys"`

### Task 3: Desktop bridge

**Files:**
- Modify: `desktop/main.py`

**Interfaces:**
- Consumes: `HotkeyManager` (Task 2).
- Produces for the page: `window.pywebview.api.set_hotkeys(combos) -> {combo: bool}`, `.pause_hotkeys() -> null`, `.resume_hotkeys() -> {combo: bool}`. The app calls `window.__cubecast?.globalKey(combo, 'down' | 'up')` in the page.

- [ ] **Step 1: Add `class Api`** with the three methods delegating to one `HotkeyManager`; pass `js_api=Api()` to `create_window`. Callbacks call `window.evaluate_js(f"window.__cubecast?.globalKey({json.dumps(combo)}, 'down')")` (and `'up'`). Start the manager before `webview.start`; stop it on `window.events.closing`.
- [ ] **Step 2: Verify the app still opens** — in a venv with `pywebview`: `python desktop/main.py --debug`; window opens, console shows no errors, `await pywebview.api.set_hotkeys(['Ctrl+Alt+Shift+F13'])` in devtools returns `{"Ctrl+Alt+Shift+F13": true}`.
- [ ] **Step 3: Commit** — `git commit -m "Expose global hotkeys to the page"`

### Task 4: Page side

**Files:**
- Modify: `index.html` (hotkeys section around `comboOf` / `renderHotkeys` / the `keydown` handler, `renderExprList`, `window.__cubecast`, `TH` table, Hotkeys tab markup)

**Interfaces:**
- Consumes: the `pywebview.api` methods and `globalKey` contract from Task 3.
- Produces: `isGlobalCombo(c: string) -> boolean` (has `Ctrl+` or `Alt+`), `syncGlobalHotkeys() -> Promise<void>` (collects action + expression combos, filters with `isGlobalCombo`, dedupes, stores the result in `globalStatus: Map<combo, boolean>`, re-renders), `globalKey(combo, phase)` on `window.__cubecast`.

- [ ] **Step 1: Write the checks** as a JS snippet run in the browser preview (save it as `desktop/check_hotkeys_page.js` for re-use). It installs a fake `window.pywebview.api` that records calls and returns `{combo: combo !== 'Ctrl+Alt+Digit9'}`, dispatches `pywebviewready`, then asserts:
  - `syncCombos`: after setting hop to `Ctrl+Alt+KeyH` and expression e1 to `Ctrl+Alt+Digit1`, the last `set_hotkeys` call contains exactly those global combos and not `KeyJ` or `Shift+KeyE`.
  - `duplicateComboRegisteredOnce`: hop and e1 both on `Ctrl+Alt+KeyH` → the combo appears once; `globalKey('Ctrl+Alt+KeyH','down')` runs the hop action, not the expression.
  - `holdViaGlobal`: e1 Hold on `Ctrl+Alt+Digit1`: `globalKey(...,'down')` activates it, `globalKey(...,'up')` clears it.
  - `focusedGlobalComboFiresOnce`: a synthetic `keydown` for a registered global combo does not trigger the action locally.
  - `takenComboStillWorksLocally`: `Ctrl+Alt+Digit9` (reported false) shows ⚠ and a synthetic `keydown` for it still triggers locally.
  - `recordingPausesGlobal`: clicking a hotkey button calls `pause_hotkeys`; finishing the recording calls `set_hotkeys` again.
  - `browserUnchanged`: without `window.pywebview`, no badges render and the hint about gaming is hidden.
- [ ] **Step 2: Run in the preview and see them fail.**
- [ ] **Step 3: Implement**: desktop detection on `pywebviewready`; `syncGlobalHotkeys` after boot and after every hotkey/expression-key change; badges 🌐 / ⚠ in the Hotkeys table and expression list (title text: "Works while you're in a game" / "Another app already uses this combo"); local `keydown` skips combos with `globalStatus.get(c) === true`; `startRecording` calls `pause_hotkeys`, the recorder callback re-syncs; hint line and button **"Use gaming hotkeys (Ctrl+Alt+…)"** that prefixes `Ctrl+Alt+` to every hotkey without Ctrl/Alt (Shift kept: `Shift+KeyE` → `Ctrl+Alt+Shift+KeyE`), both shown only in the desktop app; Thai entries for every new string.
- [ ] **Step 4: Run the checks again and see them pass**; switch to TH and confirm the new strings are Thai.
- [ ] **Step 5: Commit** — `git commit -m "Use global hotkeys in the page"`

### Task 5: End-to-end in the desktop app

**Files:** none (verification only; README line in Step 2)

- [ ] **Step 1:** In the venv, run `python desktop/main.py`; click **Use gaming hotkeys**; badges show 🌐. Focus Notepad, press `Ctrl+Alt+1` (Wink left, Hold): the avatar winks while held, stops on release, and Notepad receives nothing. Press `Ctrl+Alt+H`: hop. Focus CubeCast, press `Ctrl+Alt+H`: one hop.
- [ ] **Step 2:** Add one README feature line ("Hotkeys with Ctrl or Alt work while you're in a game (Windows app)"); commit — `git commit -m "Document global hotkeys"`.
