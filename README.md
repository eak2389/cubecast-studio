# CubeCast Studio

Turn a Minecraft skin into a 3D VTuber avatar that follows your face through a webcam. It's a single HTML file: run it in the browser, or use it as a Windows app.

## Features

- **Skins:** 64×64, 64×32 (legacy) and HD 128–2048 · classic or slim arms · outer layer as flat panels or 3D voxels
- **Face tracking** with MediaPipe: turn, look up/down, tilt, blink, open your mouth. Everything is processed on your computer; no video leaves it.
- **Live buttons**: every expression, gesture, effect, item, outfit and camera shot on one page, with pictures of your own avatar. Everything else is under **Dress and set up**, with a search field.
- **Character library** (Character → Library): every skin, 3D model or avatar file you open stays there with its own expressions, items, outfits and ears, last used first. One click, hotkey or phone button changes the character; the camera stays on. Save one character or the whole library as a file.
- **Bright and dark look**: follows Windows, or choose one (Settings → Look).
- **Follows you closely**: steady while you sit still, quick when you move; the body turns after the head, and looking down is not taken for a blink.
- **Arms follow your hands** (Movement → What follows you, off by default): raise a hand into the picture and the avatar raises its arm; a hand the camera can't see rests at its side. Uses more of your graphics card.
- **Body lean** (Movement → What follows you): move closer and the avatar comes closer, move sideways and it leans along with its feet in place. Set the strength or switch it off; Recenter also remembers where you sit, and is kept for the next time the app opens.
- **Smoothness** (Settings → Smoothness): Smoothest, Balanced or Light, or set the frame cap, tracking rates, sharpness and swinging yourself. Tracking your face is what costs most; when a game keeps the graphics card full, let the processor do it.
- **Microphone:** mouth moves with your voice, optional hop when you start talking
- **Eyes and mouth:** paint them on the 8×8 face, or add separate eyes-closed / mouth-open skins
- **Expressions:** blush, tears, sweat drop, 💢, each on a hotkey you choose
- **Ears and tails:** cat, fox, wolf, bunny, bear, with spring physics
- **Figura / Blockbench models** (`.bbmodel`): Head/Body/Arm/Leg groups follow tracking automatically
  - Hair, braid and tail physics: reads Figura's Swinging Physics script (`swingBody` / `swingOnHead`) from the avatar's `.lua` files so they swing like in-game, or uses the built-in "soft chain" that stays out of the body
- **OBS:** stage mode hides the menus; green, transparent or image background, or a Browser Source with `?stage=1`. OBS keeps its own settings, so open your skin or avatar file once inside the source: right-click it → **Interact**, then press `Esc`
- **Export:** Twitch-size emotes, full-body renders, 1920×1080 thumbnails
- **Gestures** (Movement → Gestures): wave, clap, photo pose, wai, cheer and dance by button or hotkey, no camera needed. Add your own Emotecraft `.json` files and give each a hotkey; they stay on your computer.
- **Idle moves** (Movement → Gestures): stay still and silent for a while and the avatar stretches, looks around, rests a leg and so on, until you move or talk. Choose which, add your own gestures, set the time or switch it off.
- **Items and outfits** (Character → Items/outfits): headphones, glasses, cap, crown, mug and sword, or your own `.png` (becomes a pixel-thick block picture) and `.bbmodel`. Move, turn and size them, switch them by hotkey, and save whole outfits (skin, model, face, ears, tail and items) to change into by hotkey.
- **Effects** (Scene → Effects): hearts, sparkles, confetti, a rain cloud, music notes, an exclamation mark, or your own picture or model, by hotkey or while an expression is on. Each can have a sound: one of six the app makes itself, or your own MP3 / WAV / OGG.
- **Virtual camera** (Windows app, Stream → OBS and calls): your avatar as a webcam in Discord, Zoom and other apps. OBS has to be installed (its camera driver is used) but not open.
- **Remote control** (Windows app, Stream → Remote control): press expressions, gestures, effects, items, outfits and views from your phone (scan the QR code, same Wi-Fi) or a Stream Deck. Off until you switch it on; use it on your home network only.
- **Donation reactions** (Windows app, Stream → Donations): 10 baht makes the avatar hop, 50 makes it dance, 100 puts a crown on for five minutes … set your own price table. Reads donations from [EasyDonate](https://easydonate.app) with a read-only key (`read:donations`) that stays encrypted on your computer. Queue, pause, skip, test buttons and a price table for the stream.
- **3D scene** (Scene → Background): the avatar stands in a room or house you built in Blockbench (`.bbmodel`), with its real shadow. A hotkey can switch it.
- **Camera shots** (Scene → Camera framing): glide to the face, half body, full body or a view you saved, or go once around the avatar. With a hotkey, the same key again goes back.
- **Hotkeys**: none is set at first; choose your own under Settings → Hotkeys and in each list.
- **Hotkeys while gaming** (Windows app): hotkeys with Ctrl or Alt work even when a game has focus, and the game doesn't receive them; "Use gaming hotkeys" turns the whole set into Ctrl+Alt+… in one click
- **Language:** English or Thai (TH / EN switch at the top of the side panel)

## Make your own CubeCast model

A Blockbench `.bbmodel` built to the CubeCast naming standard is recognised on load: it gets smooth elbows and knees, its own blinking eyes and talking mouth, expression effects and show/hide items. Start from [`examples/cubecast-template.bbmodel`](examples/cubecast-template.bbmodel) and read the full standard in the [design spec](docs/superpowers/specs/2026-12-11-cubecast-model-standard-design.md).

- **Required groups:** `Head`, `Body`, `RightArm`, `LeftArm`, `RightLeg`, `LeftLeg`; inside `Head`, `EyeRight` and `EyeLeft` (each with `EyeBack`, `Pupil`, `EyeClosed`) and `Mouth` (with `MouthClosed`, `MouthOpen`). Names ignore case, spaces, `_` and `-`.
- **Follows your face:** with the camera on, `Pupil` slides over `EyeBack` to where you look (anything past `EyeBack`'s edge is cut off), brows move with yours, a real smile or surprised face shows by itself, and while you talk the mouth takes the shape of your vowel (`MouthA` / `I` / `U` / `E` / `O`). Set it up in the **Camera/mic** and **Expressions** tabs; press **Recenter** while looking at your screen with a relaxed face.
- **Nicer eyes (optional):** put the upper lashes and eyelid in `EyeLash`, in front of `Pupil`, so the pupil slides *under* them. `EyeLashHalf` and `EyeLashSad` are the same for a half-closed and a sad eye: the pupil stays visible and keeps moving.
- **Optional:** `EyeHalf`, `EyeHappy`, `EyeSad`, brows, more mouth shapes, `Blush`/`Tears`/`Sweat`/`Anger`, and `Item…` groups (hidden at start; tick them under **Items** on the 3D model page). Put an item inside the bone it belongs to so it moves with it.
- **Limbs bend by themselves:** keep each arm and leg as one cube (plus its outer layer); there is no need to split them. Everything inside a limb, items included, bends with it. Optional `RightElbow`, `LeftElbow`, `RightKnee`, `LeftKnee` locators inside a limb move the bend point (default: the middle of the limb).
- **Any texture size works** (64 up to 2048 and beyond).
- **Head layers:** face parts sit just in front of the head (z −4.05), so the head's outer "hat" layer (inflated, its front at −4.5) must stay transparent over the face, or it will cover the eyes and mouth.
- A Figura avatar file is kept separate from the CubeCast model.

## Getting it

### Windows app
Download `CubeCast-Studio.exe` from [Releases](../../releases) and run it. No install needed. It needs Microsoft Edge WebView2, which comes with Windows 10/11, and works offline. Settings are kept in `%APPDATA%\CubeCastStudio`.

Windows SmartScreen may warn because the app isn't signed: click **More info**, then **Run anyway**.

### In the browser
The camera only works on `http://localhost` or https, so serve the folder locally:

```powershell
python -m http.server 5173
```

Then open <http://localhost:5173>. three.js and MediaPipe load from a CDN, so this needs an internet connection.

### Get started in 4 steps
1. Choose your skin PNG (or drop it on the window)
2. Under **Dress and set up → Movement → Camera/mic**, press **Start camera**, or click the camera button at the top left of the stage. Next time the app opens, the camera and the microphone come back on by themselves if they were on (a tick there switches that off)
3. Look straight ahead and press **Recenter**
4. Press **Stage mode** (`Esc` leaves it) and capture the window in OBS

## Building the .exe

```powershell
python -m venv C:\cc\v
C:\cc\v\Scripts\pip install pywebview pyinstaller pillow
C:\cc\v\Scripts\python.exe desktop\build.py
```

The result is `desktop\dist\CubeCast Studio.exe`. The script downloads three.js and the MediaPipe model and bundles them in. Keep the venv on a short path: Windows can't load DLLs from very deep folders.

## Layout

| File | |
|---|---|
| `index.html` | The whole app (three.js r170 + MediaPipe Tasks Vision 0.10.14) |
| `desktop/main.py` | Opens the app in its own window with pywebview (Edge WebView2) |
| `desktop/hotkeys.py` | Hotkeys that work while a game has focus (Windows `RegisterHotKey`) |
| `desktop/remote.py`, `desktop/remote.html` | The remote control's small web server and the page a phone gets |
| `desktop/donations.py` | Reads new donations from EasyDonate; keeps the key |
| `desktop/virtualcam.py` | Hands pictures to OBS's virtual camera driver |
| `desktop/build.py` | Packs everything into an `.exe` with PyInstaller |
| `examples/` | The template model to start your own from |
| `tools/make_cubecast_template.py` | Writes that template |
| `checks/` | Checks that run inside the page |

## Checking a change

```powershell
python checks/run.py
python -m unittest desktop.test_hotkeys desktop.test_build desktop.test_remote desktop.test_virtualcam desktop.test_donations tools.test_make_cubecast_template
```

The first line runs every page check in a hidden Edge window with an empty profile (about a minute and a half; needs an internet connection). Add part of a file name to run only that one: `python checks/run.py robust`.

## License

[MIT](LICENSE)

The Thai interface uses [Noto Sans Thai](https://github.com/notofonts/thai) (SIL Open Font License 1.1), loaded from jsDelivr in the browser and bundled into the `.exe`.

---

Minecraft is a trademark of Mojang / Microsoft. Figura and Blockbench belong to their respective developers. This project isn't affiliated with any of them.
