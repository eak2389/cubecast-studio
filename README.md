# CubeCast Studio

Turn a Minecraft skin into a 3D VTuber avatar that follows your face through a webcam. It's a single HTML file: run it in the browser, or use it as a Windows app.

## Features

- **Skins:** 64×64, 64×32 (legacy) and HD 128–2048 · classic or slim arms · outer layer as flat panels or 3D voxels
- **Face tracking** with MediaPipe: turn, look up/down, tilt, blink, open your mouth. Everything is processed on your computer; no video leaves it.
- **Microphone:** mouth moves with your voice, optional hop when you start talking
- **Eyes and mouth:** paint them on the 8×8 face, or add separate eyes-closed / mouth-open skins
- **Expressions:** blush, tears, sweat drop, 💢, each on a hotkey you choose
- **Ears and tails:** cat, fox, wolf, bunny, bear, with spring physics
- **Figura / Blockbench models** (`.bbmodel`): Head/Body/Arm/Leg groups follow tracking automatically
  - Hair, braid and tail physics: reads Figura's Swinging Physics script (`swingBody` / `swingOnHead`) from the avatar's `.lua` files so they swing like in-game, or uses the built-in "soft chain" that stays out of the body
- **OBS:** stage mode hides the menus; green, transparent or image background, or a Browser Source with `?stage=1`
- **Export:** Twitch-size emotes, full-body renders, 1920×1080 thumbnails
- **Hotkeys while gaming** (Windows app): hotkeys with Ctrl or Alt work even when a game has focus, and the game doesn't receive them; "Use gaming hotkeys" turns the whole set into Ctrl+Alt+… in one click
- **Language:** English or Thai (TH / EN switch at the top of the side panel)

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
2. In the 📷 Camera/mic tab, press **Start camera**
3. Look straight ahead and press **Recenter** (hotkey `C`)
4. Enter stage mode (hotkey `F`) and capture the window in OBS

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
| `desktop/build.py` | Packs everything into an `.exe` with PyInstaller |

## License

[MIT](LICENSE)

The Thai interface uses [Noto Sans Thai](https://github.com/notofonts/thai) (SIL Open Font License 1.1), loaded from jsDelivr in the browser and bundled into the `.exe`.

---

Minecraft is a trademark of Mojang / Microsoft. Figura and Blockbench belong to their respective developers. This project isn't affiliated with any of them.
