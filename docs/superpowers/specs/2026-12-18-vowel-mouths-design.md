# Vowel mouth shapes (roadmap item 2)

Approved on 2026-12-18: from the camera first.

## Why
While talking, the mouth only opens big or small today;
a mouth that takes the shape of the vowel (a, i, u, e, o) looks like real speech. The model standard
has `MouthA` / `MouthI` / `MouthU` / `MouthE` / `MouthO`, and the app already finds those parts but
never shows them.

## Goals
- While talking, a CubeCast `.bbmodel` shows the vowel part that matches the shape of the real mouth,
  read from the camera.
- No flicker: a new vowel must hold for a short moment before it replaces the current one.
- A switch (on by default) and one sensitivity slider in the Eyes/mouth tab, with Thai and English text.

## Non-goals
- **Vowels from the microphone.** Deferred by the user: decide after the other roadmap items whether it
  is needed. The mic keeps opening and closing the mouth by loudness, as today.
- Plain skin PNGs (the face drawn on the skin): unchanged.
- New MediaPipe models or extra tracking work per frame.

## Approaches
- **A, picked: read the mouth scores (blendshapes) the face tracker already gives every frame**
  (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthStretch*`, `mouthSmile*` and the like). No extra CPU,
  same data as item 1.
- B, deferred: listen to the vowel in the mic sound (formants). Works without the camera, but needs a
  recording of each vowel per user to calibrate, and game sound in the mic gives wrong shapes.

## How it behaves
- Only while talking (the mouth is open by the existing rule) and only when the camera sees the face.
  - Mic only, face lost or switch off: open / small open exactly as today.
- Rough shape rules (the builder tunes the numbers):
  - **A**: jaw wide open, lips not rounded.
  - **O**: lips rounded with the jaw part open.
  - **U**: lips pushed forward, jaw almost closed.
  - **I**: lips stretched wide, jaw almost closed.
  - **E**: lips stretched with the jaw part open.
- **Recenter** already stores the resting face; mouth scores are read relative to it, so a face that
  rests with stretched or pushed lips does not read as I or U.
- **No clear winner:** below a minimum score, the mouth falls back to open / small open as today.
- **Missing vowel parts:** a vowel the model lacks falls back the same way. A model with none behaves
  exactly as before.
- **Expressions:**
  - A face from a hotkey (smile, sad, angry) still gives way to the talking mouth, as today; the talking mouth is now the vowel.
  - Automatic Surprised still shows `MouthSurprised`.
- **Sensitivity:** low = only clear shapes change the vowel; high = small differences do.

## Constraints
- Single file `index.html`; three.js r170 and MediaPipe Tasks Vision 0.10.14 as today.
- Checks in the browser through `__cubecast._dbg.useTracker` with made-up face scores, like
  `checks/face_follow.js`.

## Left to the builder
Exact score formulas and thresholds, the hold time (about 0.06-0.1 s), setting names, and where the
switch and slider sit in the Eyes/mouth tab.
