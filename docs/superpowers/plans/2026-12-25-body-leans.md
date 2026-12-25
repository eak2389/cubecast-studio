# Body Leans With You Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** the avatar steps in, steps back and leans sideways with the user's body.

**Architecture:** `readCamera` turns the tracker's matrix into a neck position, compares it with `restPos` and
sets `T.near` / `T.side`; the frame loop smooths them into `S`; `leanPose(A)` puts them on the rig after the rest
pose and before `poseArms`. Models follow the rig by themselves.

**Spec:** docs/superpowers/specs/2026-12-25-body-leans-design.md

## Global Constraints
- `index.html` has CRLF line endings. Interface texts in English with a Thai entry in `TH`.
- Movement is per second, never per frame.

## Review Focus
- Turning only the head must not move the body.
- A big lean in the face view must not push the head through the screen.
- Camera restarted or another chair: no lean left over from last time.
- Tracker results without a matrix must not break anything.
- Old settings with "Flip left/right turning" ticked keep the head's direction.

### Task 1: lean, mirror fix, panel
**Files:** Modify `index.html`; Test `checks/body_lean.js`
**Interfaces:** `T/S.near` (+ = closer), `T/S.side` (+ = screen right), `restPos`, `leanPose(A)`, settings `leanOn: true`, `leanAmount: 1`.
- [ ] Write `checks/body_lean.js`, run `python checks/run.py body_lean`, see it fail
- [ ] Implement, see it pass
- [ ] `python checks/run.py` and the Python tests: all pass

### Task 2: look, documents, exe
- [ ] Look at the real poses on a CubeCast model; `README.md`, `docs/roadmap.md`; build the exe; commit
