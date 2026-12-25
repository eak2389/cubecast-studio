# Camera Shots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** hotkeys glide the view to ready-made and own shots, and once around the avatar.

**Architecture:** `glide` (from, to, time) and `spin` (start) describe the movement; `moveView(now, dt)` places the
camera from them on each frame and hands back to OrbitControls when both are done. `goShot(id, toggle)` and
`turnAround()` start them; hotkeys go through `doAction` like every other action.

**Spec:** docs/superpowers/specs/2026-12-25-camera-shots-design.md

## Global Constraints
- `index.html` has CRLF line endings. Interface texts in English with a Thai entry in `TH`.
- Movement depends on time, never on the number of frames.

## Review Focus
- A shot from behind must not send the camera through the avatar.
- Mouse or wheel in the middle of a glide or turn: no jump, no fight.
- Leftover drag momentum must not bend a glide.
- Broken or missing shots in an avatar file must not break the view.
- Existing users' own hotkeys must keep working.

### Task 1: shots, hotkeys, panel
**Files:** Modify `index.html`; Test `checks/camera_shots.js`
**Interfaces:** actions `viewFace`, `viewBust`, `viewFull`, `shot1`-`shot3`, `turnAround`; settings `shots: [null, null, null]` (each `{ pos, target }`), `glideTime: .8`; `_dbg.camera`, `_dbg.controls`.
- [ ] Write `checks/camera_shots.js`, run `python checks/run.py camera_shots`, see it fail
- [ ] Implement, see it pass
- [ ] `python checks/run.py` and the Python tests: all pass

### Task 2: look, documents, exe
- [ ] Look at the panel in Thai; `README.md`, `docs/roadmap.md`; build the exe; commit
