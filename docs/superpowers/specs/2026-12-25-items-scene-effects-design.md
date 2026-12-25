# Items and outfits, 3D scene, effects with sound (roadmap items 6, 6.1, 7)

Built in one go on 2026-12-25. The outline is the one agreed in the roadmap; the details below are the builder's calls.
Everything drawn by the app is blocks and pixels in several tones. No fingers, nothing copied from games or websites.

## 6. Items and outfits (new tab)
- **Items:** headphones, glasses, cap, crown, mug and sword from the app, and your own `.bbmodel` or `.png` (a PNG becomes
  a pixel-thick block picture, like an item in the game). Each has a switch, a hotkey, a place (head, face, chest, back,
  right or left hand), and sliders for position, turn and size. Hand items follow the bent elbow.
- A `.bbmodel` whose groups are named `Head`, `Body`, `RightArm`, … is worn exactly where it was drawn; any other is
  centred on the place and made to fit.
- The `Item…` groups of a CubeCast model get hotkeys too.
- **Outfits:** "Save what I'm wearing" keeps the skin, model, face, ears and tail, and the items that are on. Click or
  hotkey changes into it.
- Items and outfits go along in the avatar file, with their files.

## 6.1 3D scene (Scene/OBS tab)
- One `.bbmodel` room or house, in the same scale as the avatar (16 units a block). Switch with a hotkey (`Shift+B`),
  position, turn and size.
- The avatar's real shadow falls on its floor and furniture. The scene itself casts none: a roof would black out the room.
- Whatever stands between the camera and the avatar is cut away (can be switched off), so four walls are fine.
- Cubes are joined into one mesh per texture. Stays on this computer; not in the avatar file.

## 7. Effects (new tab)
- Hearts, sparkles, confetti, rain cloud, music notes, exclamation marks, and your own `.png` or `.bbmodel`.
- Motion: float up, burst, fall, circle the head, stay above the head. Count (at most 60), speed, size, time.
- Played by a hotkey, or as long as an expression is on: hearts with Happy and the rain cloud with Sad from the start.
- **Sound** per effect, off by default: six short ones the app synthesizes, or your own MP3 / WAV / OGG (up to 5 MB).
  Volume per effect, one master volume, mute-all with a hotkey (`Shift+N`).
- In the avatar file, with pictures and sounds.
- The position of every particle is worked out from its age, so it looks the same at every frame rate. At most 8 effects
  at once.
- Told in the panel: with loudspeakers the microphone hears effect sounds and moves the mouth.

## Review Focus
- An outfit change while another one is still loading: the last one wins.
- Avatar files with broken items, effects or files.
- Rebuilding the avatar, changing the skin or removing the model with items on.
- A scene with hundreds of cubes; a scene off-centre; no light that casts shadows ("Flat").
- Own file gone from the browser storage.
- Hotkeys of all these lists: one press, one thing; never taking a key that is in use.
