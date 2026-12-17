# Arms follow your hands (roadmap item 4)

Approved on 2026-12-17, together with item 1. Takes the tracking-rate part of item 3 with it.

## Why
Talking with your hands is the biggest thing a face-only avatar can't show. It must not slow down a
game running on the same PC, and must look calm when the hands are on mouse and keyboard.

## Goals
- Each upper arm points where the real one points, and the elbow bends toward the real wrist.
- A hand out of view: that arm eases back to its normal rest pose, without a jerk.
- Off by default. Rate choice: 15 or 30 times per second.

## Non-goals
Fingers, legs, shoulders/torso following, render-resolution and physics settings (rest of item 3).

## Approaches
- **A, picked by the user: MediaPipe Pose (lite model) next to the face tracker.** Sees shoulder, elbow
  and wrist; can be off on its own; face tracking stays as it is.
- B: one combined face+hands+body model. Gives fingers; heavier, and replaces the working face tracking.
- C: hand tracker only. Detailed hands; the elbow would be a guess.

## How it behaves
- An arm follows while its shoulder is seen and its wrist is inside the picture. The elbow may be out of
  view (close camera, hand raised beside the face): the tracker's estimate is used.
- A brief loss (under 0.3 s) is ignored. After that the arm eases back over about half a second.
- Mirror mode and "Flip left/right turning" apply as they do to the head: in mirror mode your left arm
  moves the arm on the left of the screen.
- The elbow bends at most 150 degrees. Upper arm and forearm are kept from going through the chest or head: the
  further an arm reaches across, the further it is held in front. Arms never point far behind the back.
- The arm's twist is chosen so the elbow always bends the way the model's elbow does, with no sudden spin
  while the arm is nearly straight.
- A model without a bend rig, or a skin: the whole arm points from shoulder to wrist as one straight piece.
- Directions are copied, not positions: the avatar's arms are much shorter than yours, so touching your
  nose won't land the hand exactly on the avatar's nose.
- The tracker loads only when switched on, and is unloaded when switched off. It runs on frames where the
  face tracker doesn't, so the two don't add up in one frame. If it can't load, face tracking goes on and
  a message says so.
- The first detection froze the page about 5 s on the development PC (graphics set-up), so the status text says
  beforehand that it may freeze for a few seconds. After that: about 8 ms per detection there, measured
  with no game running.
- The Windows app bundles the model file like the others, so it works offline.

## Settings (Camera/mic tab)
"Arms follow your hands" (off), "How often" (15 / 30 per second), and a status line: loading, following,
or no hands in view. English and Thai.

## Left to the builder
Smoothing and thresholds: starting guesses until the user tries a real camera.
