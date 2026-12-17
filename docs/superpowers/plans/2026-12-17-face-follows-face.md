# Face follows the real face: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Pupils, brows and automatic expressions on a CubeCast model follow the camera.

**Architecture:** `readCamera` hands the blendshape scores to `readFaceScores`, which fills new targets on `T`. `frame` smooths them into `S`. `composeFace` adds the automatic face shape. `applyFaceMotion` moves pupils and brows after `applyCubeCastFace`.

**Tech Stack:** three.js r170, MediaPipe FaceLandmarker 0.10.14, all in `index.html`. Checks run in the browser.

**Spec:** `docs/superpowers/specs/2026-12-17-face-follows-face-design.md`

## Global Constraints
- No new MediaPipe model and no new dependency.
- Every new visible string has an entry in `TH`.
- `checks/model_standard.js` stays at 45/45 and `desktop/check_hotkeys_page.js` at 12/12.

## Review Focus
- Blink while looking aside: pupils must not jump (Task 1).
- Face lost or camera stopped while looking aside or smiling: back to centre and neutral (Tasks 1, 2).
- Hotkey expression while really smiling: the hotkey's face only (Task 2).
- "Flip model" on, or a moved part: the pupil still goes the right way from its moved place (Task 1).
- Settings saved by an older version: new options get their defaults (Task 2).

### Task 1: Pupils and brows
**Files:** Modify `index.html`. Create `checks/face_follow.js`.

**Interfaces (produced):**
- `state.gazeOn = true`, `state.gazeAmount = 1`, `state.browsOn = true`
- `T/S.gazeX` (-1..1, + = screen right), `gazeY` (+ = up), `browA` (screen left), `browB` (-1..1, + = up)
- `readFaceScores(bs)`; `measureFaceMotion(cc)`, called at the end of `attachFigura`; `applyFaceMotion(cc, S)`
- `__cubecast._dbg.useTracker({ face, video })`: fake tracker for checks; `null` restores "camera off"

- [ ] Write checks: `pupilFollowsGaze` (both ways, mirrored and not), `pupilStaysInEyeBack` (centre inside, clip planes on the box), `gazeHoldsInBlink`, `gazeReturnsWhenFaceLost`, `pupilDirectionWithFlip`, `recenterZeroesGaze`, `gazeOffStaysCentred`, `browsFollow`, `browsOffStay`
- [ ] Run: they fail. Implement. Run: they pass. Commit.

### Task 2: Automatic expressions
**Files:** Modify `index.html`, `checks/face_follow.js`.

**Interfaces (produced):**
- `state.autoSmile = true`, `autoSurprised = true`, `autoAngry = false`, `autoSad = false`, `autoSens = .5`
- `faceScores(bs) -> { smile, surprised, angry, sad }`, each 0..1
- `stepAutoFace(scores, now) -> 'none' | 'smile' | 'surprised' | 'angry' | 'sad'`
- `composeFace` result gains `auto: boolean`, true when `face` came from the camera

- [ ] Write checks: `autoSmileShows`, `autoSmileKeepsEyes`, `autoSmileSquintHappyEyes`, `autoSurprisedMouth`, `angrySadOffByDefault`, `shortTwitchIgnored`, `hotkeyWins`, `autoEndsWhenFaceLost`, `sensitivityMatters`, `oldSettingsGetDefaults`, `thaiLabels`
- [ ] Run: they fail. Implement. Run: they pass. Commit.

### Task 3: Docs and review
- [ ] README (features, model guide) and roadmap rows. Run every check file, the Python tests and a screenshot. Review the diff. Commit.
