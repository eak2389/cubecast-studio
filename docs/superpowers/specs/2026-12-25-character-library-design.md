# Character library: design

**Goal.** Several finished characters, each with its own settings, one click apart. It looks and works like the "Recent"
list of Blockbench: what you open appears there by itself, last used first.

**Approaches.** (a) Slots with a "save over" button: nothing changes by accident, but one more thing to remember.
(b) A list that keeps itself, like Blockbench. Chosen: (b). (c) Avatar files in a folder: needs file access a page doesn't have.

## What belongs to a character
Skin (also the eyes-closed and mouth-open ones), 3D model with its textures and scripts, face map, colours, ears and tail, own and
built-in items, outfits, expressions, effects, and the hotkeys in those lists (`CHAR_KEYS`).

Shared by all: camera, microphone, how strongly the avatar follows, scene, light, background, shots, gestures, idle moves,
hotkeys for actions, performance, look, language.

## When something becomes a new character
- Opened from the library: always.
- A skin or model opened elsewhere: when it replaces another one with a different file name. The same name again is a new version
  of the same character. Names that say nothing (`model`, `skin`, ...) always count as different, so nobody is overwritten.
- A model added to a character that only has a skin belongs to it, unless it is a CubeCast model, which is a whole character.
- A new character takes over expressions and effects, but not ears, tail, worn items, outfits or swap skins.
- The sample skin is not a character.

## Storage
- The character in use lives where the settings have always lived. Its record (`char:<id>` in IndexedDB) is written when another
  one takes its place, before anything changes; when that fails, the switch does not happen.
- The list (`chars`: id, name, key, star, last used, ids of its own files) and `charId` are in the settings. `charPics`: the pictures.
- A mark in localStorage during a switch lets the next start finish one that was cut off.
- A file (item, effect sound, outfit) is deleted only when no character uses it any more.
- Switching doesn't reload the page: the camera stays on.

## The page
Cards in three columns with a picture seen from the side front, the name, a star that keeps a character on top, and a menu
(name, hotkey, duplicate, save as a file, delete). Search, cards or list, "Open a character". The one in use can't be deleted.
Characters are also on the live page, on the phone remote and on hotkeys.

## Files
An avatar file now also carries the 3D model. Opening one adds a character instead of replacing the current one. The whole library
can be saved as one file and opened again.
