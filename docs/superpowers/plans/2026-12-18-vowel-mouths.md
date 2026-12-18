# Vowel Mouth Shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While talking, a CubeCast `.bbmodel` shows `MouthA/I/U/E/O` matching the real mouth shape seen by the camera.

**Architecture:** The face tracker's blendshapes already reach `readFaceScores` every frame. Add four mouth-shape numbers to `rawFace`, score the five vowels with a pure function, and pick one with a small hold so it can't flicker. `mouthPartFor` shows the picked vowel's part while talking and falls back to today's open / small open.

**Tech Stack:** single-file `index.html`, three.js r170, MediaPipe Tasks Vision 0.10.14; browser checks in `checks/`.

**Spec:** `docs/superpowers/specs/2026-12-18-vowel-mouths-design.md`

## Global Constraints

- Only while talking and only when the camera sees the face; mic only, face lost or switch off = open / small open exactly as today.
- No clear winner, or a vowel part the model lacks → open / small open as today. A model with no vowel parts behaves exactly as before.
- Hotkey faces (smile, sad, angry) still give way to the talking mouth, which is now the vowel; automatic Surprised still shows `MouthSurprised`. An expression whose own mouth setting is "closed" or "open" keeps forcing that, as today.
- Mouth-shape scores are read relative to the face stored by **Recenter**.
- Switch on by default, one sensitivity slider (default .5), Thai and English text, in the Eyes/mouth tab.
- Plain skin PNGs unchanged. No new MediaPipe models, no extra tracking work per frame.
- Checks run on `http://127.0.0.1:5173` with the Browser pane visible and the tab in front.

## Review Focus

1. Talking while smiling: `mouthSmile` feeds "wide", so a smiling talker may read as I/E more than intended → expect A/O when the jaw is clearly open (pinned by `smilingWideOpenIsA`).
2. 30 fps machines: the 80 ms hold is under 3 frames, a real vowel must still switch (pinned by `switchesAtLowFrameRate`).
3. A model with only some vowel parts: the missing one falls back, the others still show (pinned by `missingVowelFallsBack`).
4. Old saved settings without the new keys get `vowelsOn: true`, `vowelSens: .5` (pinned by `oldSettingsGetDefaults`).
5. Face lost mid-word: the vowel clears and the mouth returns to the old rule, no stuck vowel (pinned by `faceLostClearsVowel`).

---

### Task 1: Read vowels from the camera and show the part

**Files:**
- Modify: `index.html` (face scores near `readFaceScores`, frame loop near `composeFace`, `mouthPartFor` / `applyCubeCastFace`, `DEFAULTS`, `window.__cubecast._dbg`)
- Create: `checks/vowel_mouths.js`

**Interfaces:**
- Produces:
  - `FACE_NEUTRAL` gains `jaw: 0, round: 0, pucker: 0, wide: 0`; `rawFace` / `restFace` carry them.
  - `mouthShape(bs) -> { jaw, round, pucker, wide }`: `jaw = jawOpen`, `round = mouthFunnel`, `pucker = mouthPucker`, `wide = clamp(avg(mouthStretchLeft/Right) + avg(mouthSmileLeft/Right) * .4)`. Merged into `rawFace` in `readFaceScores`.
  - `vowelScores(face, rest) -> { a, i, u, e, o }` (pure, each 0..1).
  - `stepVowel(face, talking, now) -> 'a'|'i'|'u'|'e'|'o'|null` (`face` null = no face in view or switch off).
  - `F.vowel` set in the frame loop right after `composeFace`; `mouthPartFor(cc, mouth, talking, value, face, vowel)`.
  - `DEFAULTS.vowelsOn = true`, `DEFAULTS.vowelSens = .5`; `_dbg.vowel` getter (the vowel picked last frame).

- [ ] **Step 1: Write `checks/vowel_mouths.js`** with the same header, fake tracker, `see`, `loadTemplate` and `mouthShown` helpers as `checks/face_follow.js` (camera mode, mirror on, template loaded, `clearExpr`). Fixtures:

```js
const A = { jawOpen: .7 }, O = { jawOpen: .35, mouthFunnel: .7 }, U = { jawOpen: .2, mouthPucker: .8 };
const I = { jawOpen: .2, mouthStretchLeft: .8, mouthStretchRight: .8 }, E = { jawOpen: .4, mouthStretchLeft: .7, mouthStretchRight: .7 };
```

Checks, each `await neutral()` first:
- `eachVowelShows`: `see(A)` → `'MouthA'`, O → `'MouthO'`, U → `'MouthU'`, I → `'MouthI'`, E → `'MouthE'`.
- `closedMouthIgnoresShape`: `see({ mouthPucker: .8 })` → `'MouthClosed'`.
- `unclearShapeFallsBack`: `see({ jawOpen: .2 })` → one of `'MouthOpenSmall'`, `'MouthOpen'`.
- `smilingWideOpenIsA`: `see({ jawOpen: .7, mouthSmileLeft: .9, mouthSmileRight: .9 })` → `'MouthA'`.
- `briefShapeIgnored`: `see(A)`; set O for 30 ms, back to A; sample `mouthShown()` every animation frame for 300 ms → never `'MouthO'`.
- `switchesAtLowFrameRate`: from A, set O and sample over 400 ms → `'MouthO'` within 250 ms. (Run once at normal rate; the hold is time-based, not frame-counted, so this also holds at 30 fps. Note the fps in the result.)
- `switchOffKeepsOldMouth`: `S.vowelsOn = false; see(A)` → `'MouthOpen'`; restore `true`.
- `missingVowelFallsBack`: load the template with element `MouthO` renamed `MouthX` → O gives `'MouthOpen'` or `'MouthOpenSmall'`, A still `'MouthA'`; reload the normal template.
- `recenterIsRest`: without recenter, `see({ jawOpen: .2, mouthPucker: .5 })` → `'MouthU'`; then `see({ mouthPucker: .3 })`, `C.doAction('calibrate')`, `see({ jawOpen: .2, mouthPucker: .5 })` → not `'MouthU'`; recenter again on `see({})`.
- `faceLostClearsVowel`: `see(A)`; `scores = null`; wait 300 ms → `C._dbg.vowel === null`.
- `hotkeyFaceStillTalksVowel`: set `S.expressions` entry `e8` (Sad, toggle) to `mouth: 'track'`, `C.triggerExpr('e8','down')`, `see(O)` → `'MouthO'`; toggle off and restore `mouth: 'closed'`. (Default Sad forces a closed mouth, which stays as it is.)
- `autoSurprisedStillWins`: `see({ browInnerUp: .9, browOuterUpLeft: .9, browOuterUpRight: .9, eyeWideLeft: .8, eyeWideRight: .8, jawOpen: .6 })` → `'MouthSurprised'`.
- `oldSettingsGetDefaults`: `C._dbg.DEFAULTS.vowelsOn === true && C._dbg.DEFAULTS.vowelSens === .5`.

End like face_follow: `useTracker(null); S.trackMode = 'demo'`, remove the model, return `out`.

- [ ] **Step 2: Run it on 127.0.0.1:5173 and watch it fail**

Run in the page: `await (0, eval)(await (await fetch('checks/vowel_mouths.js', {cache:'no-store'})).text())`
Expected: `eachVowelShows`, `smilingWideOpenIsA`, `switchesAtLowFrameRate`, `missingVowelFallsBack` (A part), `recenterIsRest`, `hotkeyFaceStillTalksVowel`, `oldSettingsGetDefaults` fail; `faceLostClearsVowel` fails or throws (`_dbg.vowel` missing).

- [ ] **Step 3: Implement** `mouthShape`, `vowelScores`, `stepVowel`, the `F.vowel` hand-off, the `mouthPartFor` change and the defaults.

`vowelScores` starting numbers (tune only if a fixture fails; the real-camera tuning comes later). `d(k) = clamp(face[k] - Math.min(rest[k], .3))` for `round`, `pucker`, `wide`; `jaw` is used as is:

```js
const low = clamp(1 - (jaw - .15) / .3), mid = clamp((jaw - .1) / .25);
a = clamp((jaw - .3) / .3) * (1 - round) * (1 - pucker);
o = round * mid;   u = pucker * low;   i = wide * low;   e = wide * mid * (1 - round);
```

`stepVowel`: `null` and memory reset when `!face || !talking`. Minimum score `lerp(.4, .15, state.vowelSens)`; the best vowel above it is "wanted"; it replaces the current one after `VOWEL_HOLD = 80` ms of being wanted, and only if it beats the current one's score by `VOWEL_MARGIN = .08` (or the current one fell under the minimum). Same shape as `stepAutoFace`.
Frame loop: `F.vowel = stepVowel(state.vowelsOn && state.trackMode === 'camera' && camRunning && faceVisible ? rawFace : null, F.mouth > .2, now)`.
`mouthPartFor`: when `talking && vowel && has('mouth' + vowel)` return that name, before today's rules.

- [ ] **Step 4: Run vowel_mouths.js, then face_follow.js, arms_follow.js, model_standard.js**

Expected: vowel_mouths all `true`; face_follow 22/22, arms_follow 22/22, model_standard 46/46.

- [ ] **Step 5: Commit**

```bash
git add index.html checks/vowel_mouths.js
git commit -m "Vowel mouth shapes follow the camera on CubeCast models"
```

### Task 2: Switch, slider, Thai text and docs

**Files:**
- Modify: `index.html` (Eyes/mouth tab HTML after the "Brows follow yours" row, `TH`, `bind` list), `checks/vowel_mouths.js`, `README.md`, `docs/roadmap.md`

**Interfaces:**
- Consumes: `state.vowelsOn`, `state.vowelSens` from Task 1.
- Produces: inputs `#vowelsOn` (checkbox) and `#vowelSens` (range 0..1 step .05).

- [ ] **Step 1: Add check `thaiLabels`** to `checks/vowel_mouths.js` (same test as face_follow's, for ids `vowelsOn`, `vowelSens`), and `uiDrivesSetting`: clicking `#vowelsOn` flips `S.vowelsOn`; restore.
- [ ] **Step 2: Run; expect both to fail** (`#vowelsOn` missing).
- [ ] **Step 3: Add the controls**: an `<h3>Mouth</h3>` with the hint "Needs the camera and a CubeCast .bbmodel with MouthA / I / U / E / O.", a checkbox "Mouth takes the shape of your vowels", a range "Vowel sensitivity"; `bind('vowelsOn', 'vowelsOn')`, `bind('vowelSens', 'vowelSens')`. Thai: "ปาก", "ต้องใช้กล้องและโมเดล CubeCast .bbmodel ที่มี MouthA / I / U / E / O", "รูปปากตามสระที่พูด", "ความไวของสระ".
- [ ] **Step 4: Run vowel_mouths.js and face_follow.js** — Expected: all `true`.
- [ ] **Step 5: Docs.** README: one line under face features. Roadmap: move item 2 to Done ("from the camera; tuned on fake scores, not yet on a real camera"); add to "Later": "Vowels from the microphone — deferred by the user 2026-12-18: decide after the other items whether it's needed".
- [ ] **Step 6: Commit**

```bash
git add index.html checks/vowel_mouths.js README.md docs/roadmap.md
git commit -m "Vowel mouth switch and sensitivity in the Eyes/mouth tab"
```
