# Idle Moves Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** the avatar moves by itself while the user is still.

**Architecture:** `noteActive()` marks the last sign of life and ends an idle move. `stepIdle(now)` runs every frame: it
reads head, hands and voice, and starts a random move from `idlePool()`. Moves are ordinary gestures played with
`playing.idle = true`.

**Spec:** docs/superpowers/specs/2026-12-25-idle-moves-design.md

## Global Constraints
- No fingers or added shapes. Interface texts in English with a Thai entry in `TH`. `index.html` has CRLF line endings.
- The other page checks run with idle moves off (`checks/run.py`), or a move could start in the middle of one.

## Review Focus
- A dance or an expression the user started is never interrupted.
- Tracker noise must not keep the avatar from ever being idle.
- Head turned and then held still: that is still.
- Every move unticked, or an own gesture whose data is gone.
- An avatar file with nonsense in the new settings.

### Task 1: idle moves
**Files:** Modify `index.html`, `checks/run.py`; Test `checks/idle_moves.js`
**Interfaces:** ids `iStretch`, `iLook`, `iWeight`, `iNeck`, `iTap`; settings `idleOn: true`, `idleAfter: 15`, `idleOff: []` (unticked ids), `gestures[].idle`; `_dbg.idleGap`, `_dbg.pickIdle`.
- [ ] Write the check, run `python checks/run.py idle`, see it fail
- [ ] Implement, see it pass
- [ ] `python checks/run.py` and the Python tests: all pass

### Task 2: look, documents, exe
- [ ] Look at the five; `README.md`, `docs/roadmap.md`; build the exe; commit
