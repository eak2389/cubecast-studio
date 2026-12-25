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
| 2. Vowel mouth shapes | From the camera: `MouthA` / `I` / `U` / `E` / `O` while talking, switch + sensitivity in the Camera/mic tab; `checks/vowel_mouths.js`. Tuned on made-up scores, not yet on a real camera |
| 3. Performance mode | Smoothest / Balanced (default) / Light, or your own mix: frame cap, face and arm tracking rate, sharpness, swinging, tracking on the graphics card or the processor. Movement is now the same at every frame rate; `checks/performance.js`. On the built `.exe` (mid-range gaming PC, fake camera without a face): graphics card 20% → 6% → 3.5%. Not yet measured with a real face or next to a game |
| 3.1 Body leans with you | Closer: a step in with a small bend; sideways: the body leans, the feet stay; the face keeps the direction of the real head. Switch + strength in the Camera/mic tab, Recenter also sets where you sit; `checks/body_lean.js`. Fixed with it: in Mirror mode the head turned and tilted the opposite way from the eyes and arms. The neck position is an estimate, not yet tried with a real person |
| 3.2 Camera shots on hotkeys | Face / half body / full body, three shots of your own and one turn around the avatar. Glides around the avatar in a set time (0 = cut), the same key goes back, the mouse takes over; `checks/camera_shots.js` |
| 4. Arms follow your hands | MediaPipe Pose, elbow bend, 15 / 30 per second, off by default; `checks/arms_follow.js`. Smoothing not yet tuned on a real camera |
| 5. Gestures | Wave, clap, photo pose, wai, cheer and dance on hotkeys, without a camera, plus your own Emotecraft `.json` files; `checks/gestures.js`. No fingers or other added shapes, by design: hands stay plain blocks. Not supported: `.emotecraft` files, held items |
| 5.1 Idle moves | Still and silent for 15 s (adjustable): stretch, look around, rest a leg, loosen the neck or arms folded, at random, plus ticked gestures of your own. Ends as soon as you move, talk, show a hand or press a key; `checks/idle_moves.js`. How much head movement still counts as still (8 degrees, 4 cm) is not yet tried with a real person |

## Next, in order

| # | Feature | Size | What it means | Why this position |
|---|---|---|---|---|
| 6 | **Items on the avatar + outfit switch** | M | Hat, glasses, hand-held items toggled by hotkey; several skins/outfits switched by hotkey. | Both are "swap what's on the avatar" on the existing hotkey system. |
| 6.1 | **3D scene** | M–L | The avatar stands in a room or house you built in Blockbench (`.bbmodel`) instead of in front of a flat picture. Move, turn and size the scene; the avatar's shadow falls on its floor. | Reuses the `.bbmodel` loader and the show/hide work from item 6. A large scene costs frame rate, so performance mode (item 3) comes first. |
| 7 | **Effects around the avatar, with sound — built-in and your own** | M–L | Particles tied to expressions or their own hotkey: hearts when happy, rain cloud when sad. **Your own effects:** a transparent PNG or a small `.bbmodel` (Blockbench), with a ready-made motion — float up, burst, fall, circle the head, stay in place — plus count, speed, size and duration; capped particle count. **Sound:** optional per effect, off by default, one master volume and per-sound volume, mute-all; short sounds the app synthesizes itself (Web Audio) or **your own sound files** (MP3 / WAV / OGG), kept in the app and in the avatar `.json`. No sounds or images copied from games or other sites. Watch for: effect sounds mixing with game audio in OBS, and the mic picking them up through speakers and moving the mouth (mic echo cancellation is off today). | Builds on the expression and hotkey systems and item 1. |
| 8 | **Remote control (Stream Deck / phone)** | M | Trigger actions from a Stream Deck or a page on your phone. Global hotkeys already cover Stream Deck key-presses; this adds a phone/remote page. | Nice once there are many actions (#5–#7). |
| 9 | **Virtual camera** | L | Use the avatar as a webcam in Discord / Zoom without OBS. OBS Virtual Camera already works as a stand-in. | Lowest priority: a workaround exists. |

## Later / only if the camera allows

| Feature | Why later |
|---|---|
| Viewers can trigger things (Twitch / YouTube) | Dropped for now by the user: not needed yet. |
| Legs follow your legs | Needs standing with the whole body in view; while seated the legs aren't seen. |
| Vowels from the microphone | Deferred by the user (2026-12-18): decide after the other items whether it's needed. The camera already gives vowels; the mic would need a per-user vowel recording and can pick up game sound. |
| Finger tracking | Webcam finger tracking is jittery; on a blocky hand it tends to twitch more than it adds. |

## Housekeeping (any time)

- Deferred minor findings from the two code reviews (first review: 5; global hotkeys: 4).
- Build the full `.exe` and try global hotkeys in a real game (including one running as admin or with anti-cheat).
- Warn when two actions get the same hotkey.
- Remember the recentered pose between launches.
