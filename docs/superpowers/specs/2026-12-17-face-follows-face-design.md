# Face follows the real face (roadmap item 1)

Approved on 2026-12-17.

## Why
The app is used while gaming. The avatar should look alive on its own, without
pressing expression keys all the time.

## Goals
- **Pupils** slide where you look and are never drawn outside `EyeBack`.
- **Brows** (`BrowRight`/`BrowLeft`) move up and down with your real brows.
- **Automatic expressions** from the camera: Smile and Surprised on by default, Angry and Sad off by
  default (cameras often guess them wrong). Each can be switched on or off; one sensitivity slider.
- **Hotkeys win:** while any expression from a hotkey or button is active, automatic ones pause.

## Non-goals
- Vowel mouths (item 2). New MediaPipe models or extra tracking work per frame.
- Skins: pupils, brows and face shapes need a CubeCast `.bbmodel`. The settings say so.

Half-closed eyes and small/large mouth opening already work on models (item 0).

## Approaches
- **A, picked: read the face scores (blendshapes) the app already gets every frame.** No extra CPU.
- B: compute gaze from the iris landmarks. Finer, but needs its own calibration; the scores are enough
  for blocky eyes.

## How it behaves
- One gaze for both eyes (average), so the avatar never goes cross-eyed. It follows Mirror mode and
  "Flip left/right turning" like the head does. It holds still while both eyes are closed (the scores
  jump during a blink) and returns to the centre when the face is lost or the camera is off.
- **Recenter** also stores your resting gaze, brows and expression scores, so a camera beside the
  monitor or naturally low brows don't count as looking away or being angry.
- Pupil travel per direction: up to the edge of `EyeBack`; a quarter of `EyeBack`'s size when that axis
  has no room either way (a 1-pixel-high eye, or a pupil layer drawn as large as `EyeBack`). Whatever passes
  the edge is clipped, so it looks like it slides under the eyelid.
- An automatic expression must last 0.25 s before it shows and stays at least 0.4 s, with a lower
  threshold for turning off than for turning on, so it doesn't flicker.
- An automatic expression changes only the face shape: no tears, sweat, head tilt.
  - Automatic Smile keeps open, looking eyes; `EyeHappy` appears when your own eyes narrow.
  - Automatic Surprised shows `MouthSurprised` even though the real mouth is open.
- Demo mode moves the pupils too, so the feature can be seen without a camera.

## Settings
- Tracking tab: "Pupils follow your eyes" (on), "Eye movement" amount, "Brows follow yours" (on).
- Expressions tab: Smile / Surprised / Angry / Sad boxes and "Sensitivity".
- English and Thai. Saved with the other settings.

## Left to the builder
Exact gains and thresholds. They are guesses until the user tries a real camera.
