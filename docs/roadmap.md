# CubeCast Studio roadmap

Goal: make CubeCast feel like a full VTuber app for a solo streamer who plays games while streaming.
Each item goes through the same steps before code: agree what it should do → pick an approach →
design doc (`docs/superpowers/specs/`) approved → plan (`docs/superpowers/plans/`) → build with tests →
whole-branch review.

Sizes: S = small, M = medium, L = large.

## Done

| Feature | Notes |
|---|---|
| Review fixes (storage, reset, camera, boot) | 5 bugs from the first code review |
| Thai interface + TH / EN switch | |
| Bundled Thai font (Noto Sans Thai) | also inside the `.exe`, works offline |
| Hotkeys while gaming | Ctrl/Alt combos claimed with `RegisterHotKey` in the Windows app; spec + plan in `docs/superpowers/` |
| CubeCast model standard (.bbmodel) | Blockbench avatar with drawn face layers, limbs that bend with no seam, items; template `examples/cubecast-template.bbmodel`; guide in README; spec + plan in `docs/superpowers/` |
| 1. Face follows the real face | Pupils, brows, automatic Smile / Surprised (Angry / Sad optional) on a CubeCast model; `checks/face_follow.js`. Gains not yet tuned on a real camera |
| 2. Vowel mouth shapes | From the camera: `MouthA` / `I` / `U` / `E` / `O` while talking, switch + sensitivity under Movement → What follows you; `checks/vowel_mouths.js`. Tuned on made-up scores, not yet on a real camera |
| 3. Performance mode | Smoothest / Balanced (default) / Light, or your own mix: frame cap, face and arm tracking rate, sharpness, swinging, tracking on the graphics card or the processor. Movement is now the same at every frame rate; `checks/performance.js`. On the built `.exe` (mid-range gaming PC, fake camera without a face): graphics card 20% → 6% → 3.5%. Not yet measured with a real face or next to a game |
| 3.1 Body leans with you | Closer: a step in with a small bend; sideways: the body leans, the feet stay; the face keeps the direction of the real head. Switch + strength under Movement → What follows you, Recenter also sets where you sit; `checks/body_lean.js`. Fixed with it: in Mirror mode the head turned and tilted the opposite way from the eyes and arms. The neck position is an estimate, not yet tried with a real person |
| 3.2 Camera shots on hotkeys | Face / half body / full body, three shots of your own and one turn around the avatar. Glides around the avatar in a set time (0 = cut), the same key goes back, the mouse takes over; `checks/camera_shots.js` |
| 4. Arms follow your hands | MediaPipe Pose, elbow bend, 15 to 30 per second, off by default; `checks/arms_follow.js` |
| 4.1 Better following, no overlaps | Head, body, arms and gaze go through a filter that is slow while nothing moves and quick when it does; elbows and knees bend along an arc instead of folding into themselves; limbs, body and head no longer share planes; raised arms stay beside the head; no stray colours along edges. `checks/follow_quality.js` measures shaking, delay and jerkiness with made-up trackers, `checks/no_overlap.js` the shapes. Not yet tuned on a real camera |
| 5. Gestures | Wave, clap, photo pose, wai, cheer and dance on hotkeys, without a camera, plus your own Emotecraft `.json` files; `checks/gestures.js`. No fingers or other added shapes, by design: hands stay plain blocks. Not supported: `.emotecraft` files, held items |
| 5.1 Idle moves | Still and silent for 15 s (adjustable): stretch, look around, rest a leg, loosen the neck or arms folded, at random, plus ticked gestures of your own. Ends as soon as you move, talk, show a hand or press a key; `checks/idle_moves.js`. How much head movement still counts as still (8 degrees, 4 cm) is not yet tried with a real person |
| 6. Items and outfits | Headphones, glasses, cap, crown, mug and sword, or your own `.png` / `.bbmodel`, with hotkeys and sliders; hand items follow the bent elbow. Outfits keep skin, model, face, ears, tail and items; `checks/items_outfits.js` |
| 6.1 3D scene | One `.bbmodel` room at the avatar's scale, with the avatar's real shadow; what blocks the camera is cut away; `checks/scene.js`. Tried with a room of 18 cubes and a scene of 300, not yet with a large build of the user's |
| 7. Effects with sound | Hearts, sparkles, confetti, rain cloud, music notes, exclamation mark, or your own `.png` / `.bbmodel`; six motions; by hotkey or with an expression. Six synthesized sounds or your own files, silent until chosen; `checks/effects.js` |
| 8. Remote control | Windows app: a page with buttons for a phone on the same Wi-Fi (QR code), and an address per button for a Stream Deck. Off until switched on, behind a key; `desktop/test_remote.py`, `checks/remote_camera.js`. Not yet tried with a real phone or Stream Deck |
| 9. Virtual camera | Windows app: the avatar as a webcam through the camera driver OBS installs, without OBS running; 720p or 1080p, 30 a second (about 23 while minimised); `desktop/test_virtualcam.py`. Read back with ffmpeg, not yet tried in Discord or Zoom |
| 10. New interface | A live page with pictures of your own avatar and a settings page in five groups, bright and dark look, search, camera and microphone buttons on the stage; Recenter is remembered, a hotkey used twice is marked; `checks/interface.js` |
| 11. Character library | What is opened stays in a "Recent" list with all its settings; switch by click, hotkey or remote without a reload; star, search, copy, files, backup of the whole library; `checks/library.js` |

## Next, in order

1. **OBS connection** (obs-websocket): a scene change in OBS changes outfit, shot or expression, and the other way round.
2. **Transparent picture for OBS** (Spout2 plugin): no green screen.
3. **Scenes from other files** (size M): `.glb` / `.gltf`, `.obj`, `.fbx`, and `.blend` through Blender; the design so far is below.
4. **Donation reactions** (EasyDonate, Windows app, size M): on hold until asked for; the design so far is below.

Everything built so far still has to be tried with a real camera, a real phone and a real game (below).

### Scenes from other files: design so far

The 3D scene takes more than `.bbmodel`. Position, turning, size, the avatar's shadow and cutting away what blocks the camera stay as
they are.

- **`.glb` / `.gltf`** first: what Blender exports itself and what three.js reads best. Then **`.obj`** (with `.mtl` and pictures) and
  **`.fbx`**. Their readers are part of three.js; loaded only when such a file is opened, and bundled into the `.exe`.
- **`.blend`**: a page can't read it. The Windows app has the user's own Blender convert it to `.glb` in the background, with scripts
  inside the file switched off (`-Y`). Tried with Blender 5.2: a small file takes about 4 seconds; modifiers, plain colours and
  pictures arrive. In the browser, or without Blender: say so and explain the export to `.glb`.
- **What doesn't arrive:** materials made up by nodes (noise, gradients) come out white until baked into a picture; lights, cameras,
  particles and smoke are left out. The app names the materials that lost their look.
- **Size:** one metre is one block (16 units), as in Blender. A model far from that is offered a size that fits the avatar.
- **Large files:** show how many triangles and how much memory for pictures, and warn before a scene slows the game down.
- **Not in this step:** animated scenes, the same file types for characters and items, Minecraft worlds and schematics.

### Donation reactions: design so far

A donation of a set amount makes the avatar do what a price table says. The app only reads what came in; it never touches money.

- **Source:** the [EasyDonate API](https://docs.easydonate.app/developer/quickstart), `GET /api/v1/donations`, with a read-only key
  (scope `read:donations`), asked about every 3 seconds (the limit is 60 requests a minute). The key stays on the computer: not in
  avatar files, library backups or the repository.
- **Each row:** amount, on/off, one or more actions (expression, gesture, effect, item, outfit, character, shot), once or for a set
  time and then back, a label, a test button.
- **Live buttons**, also for the phone remote and hotkeys: system on/off, pause, skip, clear the queue, one button per price.
- **Rules:** an amount between two rows gets the lower one; donations wait in a queue, 1 second apart; the same reward again extends
  its time; donations from before the app was opened are not played.
- **Off at first:** the price table on stream, the donor's name, the amount and the donor's message. EasyDonate's own alert already
  shows name and amount; its goal and leaderboard widgets are not rebuilt either.
- **To see:** connection state, the last donations with "play again".
- **Starting table:** 10 hop and hearts, 20 wave, 50 dance and confetti, 100 crown for 5 minutes.
- **Open:** the documentation doesn't show what the answer looks like, so it needs one try with a real account.

## Later / only if the camera allows

| Feature | Why later |
|---|---|
| Viewers can trigger things for free (Twitch / YouTube chat, channel points) | Not needed yet. Donations are planned above and would bring the queue this needs too. |
| Legs follow your legs | Needs standing with the whole body in view; while seated the legs aren't seen. |
| Vowels from the microphone | Deferred by the user (2026-12-18): decide after the other items whether it's needed. The camera already gives vowels; the mic would need a per-user vowel recording and can pick up game sound. |
| Finger tracking | Webcam finger tracking is jittery; on a blocky hand it tends to twitch more than it adds. |

## Housekeeping (any time)

- Deferred minor findings from the two code reviews (first review: 5; global hotkeys: 4).
- Build the full `.exe` and try global hotkeys in a real game (including one running as admin or with anti-cheat).
