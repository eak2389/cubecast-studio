# Interface redesign: design

**Goal.** One panel that is easy during a stream and still holds every setting, in a light and a dark look.

**What was wrong.** 192 controls in 11 tabs sorted by kind of data; everything had the same weight; the things pressed
live (expressions, gestures, effects, items, outfits, shots) were spread over four tabs; two tabs were three screens long.

**Approaches.** A: dark studio with an icon rail and a deck along the bottom. B: block style with a hotbar.
C: light, stage on the left, one panel on the right that is either "Live" or "Dress and set up". Chosen: the layout of C
with two looks, its own light one and the graphite and amber of A as the dark one.

## Layout
- Stage left, panel right. In stage mode only the avatar is left, edge to edge.
- **Live**: every button of `remoteGroups()` (the same list the phone remote uses). Buttons whose result can be seen are
  picture tiles; the rest are small text buttons. Each group has an "Edit" link to its settings. A row on top jumps to a group.
- **Dress and set up**: five groups, each with a few pages. Character (skin, 3D model, eyes and mouth, ears and tail, items
  and outfits), Movement (camera and mic, what follows, expressions, gestures), Scene (background, camera shots, effects),
  Stream (OBS, remote control), App (look, smoothness, hotkeys, save).
- A search field finds a setting by its name and opens its page.
- Lists of expressions, items and effects open the editor under the chosen line; the same click closes it.
- A setting that depends on a switch shows only while the switch is on.
- Camera and microphone chips on the stage switch the device on and off.
- Every element id stays, so saved settings, checks and the Windows app are not affected.

## Look
- `theme`: `auto` (follows Windows, the default), `light`, `dark`. Belongs to the computer, not to the avatar file.
- Colours only through CSS variables. Text has at least 4.5:1 contrast in both looks. Line icons, no emoji.

## Pictures on the tiles
- Drawn from the user's own avatar in a corner of the app's own canvas just before a frame, which then draws over it:
  no second renderer, no flicker. One picture at a time, only while the live page is open and only when something it
  shows has changed. Swinging hair is left alone while posing.

## Also
- "Recenter" is remembered for the camera it was made with.
- A hotkey used twice says so when it is chosen, and stays marked in the lists.

## Not in this step
Connection to OBS scenes, transparent picture for OBS, viewer triggers.
