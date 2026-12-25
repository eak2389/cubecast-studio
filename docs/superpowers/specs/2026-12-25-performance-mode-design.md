# Performance mode (roadmap item 3)

Approved on 2026-12-25.

## Why
The app runs next to a game. Measured on the built `.exe` on a mid-range gaming PC (CubeCast model, fake
camera without a face, so a real face costs somewhat more):

| | GPU | CPU |
|---|---|---|
| no camera, 144 fps | 5% | 7% |
| face tracking, no limit | 21% | 13% |
| face tracking, drawing capped | 13% | 9% |
| the same, face tracked 15 times a second | 5% | 4% |
| the same, tracked on the processor | 4% | 5% |

Face tracking is the main cost, not drawing.

## What the user sees
A **Performance** heading in the Camera/mic tab: three buttons, a line saying what the chosen one does, and
the frame rate the app really reaches.

| Preset | Drawing | Face | Arms | Sharpness |
|---|---|---|---|---|
| Smoothest | as fast as the screen | every camera picture | 30/s | 100% |
| **Balanced** (default) | 60 fps | 20/s | 15/s | 100% |
| Light | 30 fps | 15/s | 15/s | 75% |

**Adjust it yourself** opens the four values above, plus two choices no preset touches: swinging hair, ears
and tail on/off, and tracking on the graphics card or the processor. When the four values match no preset, no
button is lit and the line says it is the user's own mix.

## Rules
- Movement looks the same at every frame rate. Tail kick, ear and hop springs, the drift back to centre when
  the face is lost, the fall of the mic level and the glide after turning the view are per second. The
  reference is what they look like today at 144 fps.
- The cap is an average: 60 on a 144 Hz screen is really 60, and a 60 Hz screen never loses a frame to it.
- Settings saved before this feature start on Balanced.
- These settings belong to the computer: an avatar file neither changes them nor carries them to someone else.
- "Save image" keeps full sharpness whatever the setting.
- Changing the tracking device while the camera is on restarts the tracking by itself.

## Approaches
- **A, picked: three presets plus the separate settings.**
- B: only separate settings. The user would have to guess what helps.
- C: lower things automatically when the frame rate drops. Changes the look by itself in the middle of a stream.

## Trade-offs told to the user
Tracking the face less often makes blinks and the mouth follow up to about 0.05-0.07 s later; head turns stay
smoothed.
