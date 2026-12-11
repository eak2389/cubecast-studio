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

## Next, in order

| # | Feature | Size | What it means | Why this position |
|---|---|---|---|---|
| 0 | **CubeCast model standard (.bbmodel)** | M | Fixed group names for a Blockbench avatar: face layers (eye background, pupil, closed eye, mouths per expression and vowel), limbs that bend smoothly at elbows/knees (app-computed weights, no seams), items. Loader, bend rig, face-part switching, and an example `.bbmodel`. Spec: `docs/superpowers/specs/2026-12-11-cubecast-model-standard-design.md`. | Items 1, 2, 4, 5 and 6 all read these groups. |
| 1 | **Face follows the real face** | S–M | Pupils follow where you look (1 cell on 8×8, finer on HD skins); half-closed eyes; mouth opens by how much you open yours; automatic expressions from a real smile / raised brows. Reference: niam.dll "Facial Features update" reel. | Uses MediaPipe data the app already reads every frame; no new model, no extra CPU. |
| 2 | **Vowel mouth shapes** | S–M | Mouth shape follows the vowel you say (A / I / U / E / O style), not just open/closed. | Same face renderer as #1; build together or right after. |
| 3 | **Performance mode** | S | Tracking rate (15 / 30 / 60 per second), render resolution, physics on/off. | Has to exist before body tracking, which adds a second model while a game is running. |
| 4 | **Arms follow your hands** | L | MediaPipe Pose next to the face tracker; each arm turns from the shoulder toward the real elbow and bends there toward the wrist (smooth bend from item 0); arms ease back to rest when hands leave the frame. Reference: niam.dll "Full body soon" reel. | Biggest visible change; needs #3 first. |
| 5 | **Preset gestures** | M | Hotkey plays a short move: wave, clap, peace sign, dance. Works without a camera. | Shares the arm rig from #4; covers moments the camera can't see. |
| 6 | **Items on the avatar + outfit switch** | M | Hat, glasses, hand-held items toggled by hotkey; several skins/outfits switched by hotkey. | Both are "swap what's on the avatar" on the existing hotkey system. |
| 7 | **Effects around the avatar, with sound — built-in and your own** | M–L | Particles tied to expressions or their own hotkey: hearts when happy, rain cloud when sad. **Your own effects:** a transparent PNG or a small `.bbmodel` (Blockbench), with a ready-made motion — float up, burst, fall, circle the head, stay in place — plus count, speed, size and duration; capped particle count. **Sound:** optional per effect, off by default, one master volume and per-sound volume, mute-all; short sounds the app synthesizes itself (Web Audio) or **your own sound files** (MP3 / WAV / OGG), kept in the app and in the avatar `.json`. No sounds or images copied from games or other sites. Watch for: effect sounds mixing with game audio in OBS, and the mic picking them up through speakers and moving the mouth (mic echo cancellation is off today). | Builds on the expression and hotkey systems and item 1. |
| 8 | **Remote control (Stream Deck / phone)** | M | Trigger actions from a Stream Deck or a page on your phone. Global hotkeys already cover Stream Deck key-presses; this adds a phone/remote page. | Nice once there are many actions (#5–#7). |
| 9 | **Virtual camera** | L | Use the avatar as a webcam in Discord / Zoom without OBS. OBS Virtual Camera already works as a stand-in. | Lowest priority: a workaround exists. |

## Later / only if the camera allows

| Feature | Why later |
|---|---|
| Viewers can trigger things (Twitch / YouTube) | Dropped for now by the user: not needed yet. |
| Legs follow your legs | Needs standing with the whole body in view; while seated the legs aren't seen. |
| Finger tracking | Webcam finger tracking is jittery; on a blocky hand it tends to twitch more than it adds. |

## Housekeeping (any time)

- Camera/mic permission hook in `desktop/main.py` fails to install, so the app asks for camera access on every launch (pre-existing).
- Deferred minor findings from the two code reviews (first review: 5; global hotkeys: 4).
- Build the full `.exe` and try global hotkeys in a real game (including one running as admin or with anti-cheat).
