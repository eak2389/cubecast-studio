# Preset gestures, and your own (roadmap item 5)

Approved on 2026-12-25, from drafts of six gestures and two Emotecraft files. One condition: **no fingers, ever**, because
Minecraft has none. Hands stay the plain block end of the arm. The peace sign therefore became a photo pose.

## What the user sees
| Gesture | Default key | |
|---|---|---|
| Wave | `Shift+W` | plays once |
| Clap | `Shift+C` | plays once |
| Photo pose | `Shift+V` | plays once |
| Wai | `Shift+G` | plays once |
| Cheer | `Shift+H` | plays once |
| Dance | `Shift+D` | until pressed again |

Expressions tab, **Gestures**: a button for each, then **My gestures**: add Emotecraft `.json` files, name them, give
each a hotkey, play, delete.

## Rules
- Works without a camera, on skins and models. A model with elbows and knees bends; anything else keeps straight limbs.
- Eyes, mouth and expressions go on. The head follows the user on top of the gesture. Arms that follow the hands and
  the body lean pause, and come back smoothly afterwards.
- Starting, switching and stopping never jump (a quarter of a second of blending).
- The preset feet stay planted, except in Cheer.
- Emotecraft files play as in the game: 20 ticks a second, its easings, its loops. A body bend becomes a lean from the
  hips; held items and scaling are left out. `.emotecraft` files are not supported.
- My gestures stay on this computer. They are not in the avatar file: the files are often bought or made by others.
- A file that isn't an emote is refused with a message.

## Approaches
- A: only the presets. - **B, picked: presets plus the user's own files, one player for both.** - C: also an editor in
the app. Very large, and emotes can already be made in Blender.

## Fixed with it
Loading a model, or changing a model option, while the body was leaning (item 3.1) left its parts askew.
