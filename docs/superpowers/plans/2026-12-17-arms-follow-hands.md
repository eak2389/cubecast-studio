# Arms follow your hands: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The avatar's arms follow the streamer's real arms, with a bending elbow.

**Architecture:** `readPose` runs PoseLandmarker at the chosen rate and stores two target directions per arm (upper arm, forearm) in avatar space. `stepArms` smooths them and a 0..1 presence. `poseArms` turns them into the shoulder's rotation and an elbow angle for `setBend`.

**Tech Stack:** MediaPipe Tasks Vision 0.10.14 PoseLandmarker lite, three.js r170, all in `index.html`.

**Spec:** `docs/superpowers/specs/2026-12-17-arms-follow-hands-design.md`

## Global Constraints
- Same MediaPipe version and WASM files as the face tracker; only the model file `pose_landmarker_lite.task` is new.
- Off by default; nothing is loaded or computed while off.
- Every new visible string has an entry in `TH`.
- All existing check files stay green.

## Review Focus
- Typing and mouse use: wrist below the picture, arms at rest (Task 1).
- Arms crossed or a hand at the chin: not through the body (Task 1).
- Switched off, or the camera stopped, mid-gesture: the arm returns and the elbow straightens (Task 1).
- Switched off while the model is still loading: nothing is left running (Task 2).
- The model can't load (offline in a browser): the face keeps working (Task 2).

### Task 1: From pose result to arm pose
**Files:** Modify `index.html`. Create `checks/arms_follow.js`.

**Interfaces (produced):**
- `state.armsOn = false`, `state.armsRate = 30`
- `readPoseResult(res, now)` takes a PoseLandmarker result; `stepArms(now, dt)`; `poseArms(A)`, called in `frame` before `driveFigura`
- `solveArm(u, f) -> { q: Quaternion, deg: number }`: unit upper-arm and forearm directions in avatar space (x screen right, y up, z to the viewer)
- `_dbg.useTracker({ face, video, pose })`

- [ ] Checks: `restWhenOff`, `armsOut`, `elbowBends`, `forearmReachesDirection`, `mirrorSides`, `onlySeenArmMoves`, `wristOutOfViewRests`, `shortLossIgnored`, `easesNoJump`, `elbowOutOfViewStillFollows`, `notThroughBody`, `noSpinWhenNearlyStraight`, `skinArmStraight`, `offMidGesture`, `cameraStopped`, `testSliderStillWorks`
- [ ] Run: fail. Implement. Run: pass. Commit.

### Task 2: Loading, settings, Windows build
**Files:** Modify `index.html`, `desktop/build.py`, `checks/arms_follow.js`.

- [ ] Checks: `rateLimited` (15 per second gives about 15 calls), `notOnFaceFrames`, `thaiLabels`, `loadFailureKeepsFace`, `offWhileLoading`
- [ ] Implement `ensurePose()` (one load at a time, closes the tracker when switched off), UI, build swap and file list. Run `python desktop/build.py --no-exe`. Run the real tracker on a still picture through the whole app and look at it. Commit.

### Task 3: Docs and review
- [ ] README, roadmap rows 1, 3 and 4. All check files and Python tests. Review the whole diff. Commit.
