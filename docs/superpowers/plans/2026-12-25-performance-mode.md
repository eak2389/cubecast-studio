# Performance Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user choose how much of the computer the app uses, without changing how the avatar moves.

**Architecture:** One small rate limiter, `makePacer()`, is used for both drawing and face tracking. Presets are plain values in `state`; the lit button is worked out from the values, so there is no separate "preset" to get out of step. Springs run in fixed small steps inside a frame.

**Tech Stack:** single-file `index.html`, three.js r170, MediaPipe Tasks Vision 0.10.14; checks in `checks/`, run with `python checks/run.py`.

**Spec:** `docs/superpowers/specs/2026-12-25-performance-mode-design.md`

## Global Constraints
- Presets `{fpsCap, faceRate, armsRate, renderScale}`: smooth `{0, 0, 30, 1}`, balanced `{60, 20, 15, 1}` (default), light `{30, 15, 15, .75}`; 0 = no limit.
- `swingOn: true` and `trackOn: 'gpu'` ('gpu' | 'cpu') are not part of a preset.
- Every new text in English and Thai.

## Review Focus
1. Screens a hair faster or slower than 60 Hz: the cap must not drop a frame now and then (`capIsAnAverage`).
2. Settings saved by the version before (armsRate 30, no other keys) must start on Balanced, not "own mix" (`oldSettingsStartBalanced`).
3. Changing the device twice quickly, or with the camera off, must leave one tracker and one camera (`deviceChangeRestartsTracking`).
4. An avatar file from someone else must not change these settings (`avatarFileLeavesPerformanceAlone`).
5. A saved picture must not get smaller on Light (`savedPictureStaysSharp`).

---

### Task 1: Rates, presets and panel

**Files:** Modify `index.html`; create `checks/performance.js`.

**Interfaces (produces):**
- `makePacer() -> (now, rate) => boolean`: true when something limited to `rate` per second may run now; `rate` 0 = always.
- `PERF = { smooth, balanced, light }`, `PERF_KEYS`; `perfPreset() -> name | null`; `applyPerf()` sets the pixel ratio and refreshes the panel.
- `_dbg.makePacer`, `_dbg.withOldSettings(saved) -> state` (what `loadState` makes of saved settings).
- Elements: `#perfSeg [data-perf]`, `#perfHint`, `#perfFps`, `#fpsCap`, `#faceRate`, `#armsRate`, `#renderScale`, `#swingOn`, `#trackOn`.

- [ ] Write the checks named in Review Focus plus `presetsSetTheValues`, `drawingIsCapped` (30: 27-33 draws a second), `faceIsTrackedLessOften` (15: 13-17 calls a second, every picture: 25+ with a 30/s picture), `sharpnessChangesTheCanvas`, `swingOffIsStill`, `realRateIsShown`, `panelIsTranslated`.
- [ ] Run `python checks/run.py performance`; expected: they fail because the parts don't exist.
- [ ] Implement; run again; expected: all pass.

### Task 2: The same movement at every frame rate

**Files:** Modify `index.html` (`frame`, `readMic`, `stepReactions` caller); test in `checks/performance.js`.

**Interfaces (consumes):** `fpsCap` from Task 1.

- [ ] Write `tailKickIsTheSame` (peak tail turn after a hop at 30 fps within 15% of uncapped) and `driftBackIsTheSame` (time for a lost face to come half way back at 30 fps within 20% of uncapped); expected: both fail, about half the kick and twice the time.
- [ ] Implement: `steps = max(1, ceil(dt * 120))` spring steps per frame; tail force `-R.vy * .576 * phys` per second (`.004 * 144`); drift `damp(x, 0, 2.9, dt)`; mic fall `damp(…, 41, dt)`; `controls.dampingFactor = 1 - exp(-18.4 * dt)`.
- [ ] Run every check: `python checks/run.py`; expected: all pass.

### Task 3: Prove it on the real program
- [ ] Look at the panel in Thai and English; press each button.
- [ ] Build the `.exe`, measure GPU/CPU per preset with the real tracker, on both devices.
- [ ] Update README and roadmap; commit.
