# CubeCast model standard (.bbmodel) — design

## Why
The streamer will build their avatar in **Blockbench** (only Blockbench, no Blender) as a `.bbmodel`,
instead of a skin PNG with an 8×8 painted face map. They want to draw every face themselves (how
the avatar smiles, how it looks sad), have eyes that look around, and arms/legs that **bend without a
visible seam**, like a rigged Blender character. Roadmap items 1 (face), 2 (vowel mouths), 4 (arms),
5 (gestures) and 6 (items/outfits) all read the model, so the group names are fixed here once,
before any of them is built.

The model for CubeCast is a **separate file** from the user's Figura avatar: no Figura naming
rules apply.

## Goals
- A list of group names the app recognises: which are required, which optional, and what the app
  shows when an optional one is missing.
- Bones the Blender way, without weight painting: Blockbench groups are bones; the app works out the
  smooth bend at elbows and knees itself.
- Any texture size (64 to 2048 and anything else Blockbench allows).
- A ready-to-paint example `.bbmodel` with every group in place.

## Non-goals
- Figura compatibility (separate file by choice).
- VRM / glTF / Blender rigs and hand-painted weights (Blockbench has no weights; dropped by the user).
- Changing what skin PNGs do today: PNG skins keep working exactly as now.
- Implementing the face, arm, gesture and item features: this spec only fixes the model format they use.

## Anti-goals
- A seam or gap at elbows/knees when they bend (the user rejected the two-block hinge for this).
- Requiring the user to subdivide cubes, add bones by hand for every joint, or learn a second tool.

## Approaches considered
- **Bones = Blockbench groups, app computes bend weights (chosen).** Works with the user's only tool;
  limbs are ordinary one-cube Minecraft limbs; the app subdivides them on load and blends the bend
  over a short zone, like Blender's "Automatic Weights". Can't fine-tune weights per vertex.
- VRM from Blender: full weights and a standard expression set, but needs Blender. Rejected: user
  uses Blockbench only.
- In-app weight painter: rebuilds Blender. Rejected: too large for what a blocky avatar needs.
- Two-block hinge (upper arm + forearm): simple, but leaves a wedge-shaped gap when bent. Rejected
  by the user (no visible seam).

## How a CubeCast model gets into the app
- Opened from the existing **3D model** tab (Choose files / folder, or drag and drop), same as today.
- A `.bbmodel` is a **CubeCast model** when it has a `Mouth` group and at least one eye group with a
  `Pupil` inside. Anything else is treated exactly as today (Figura-style model, roles, offsets),
  so existing Figura avatars are never sliced or re-faced by accident.
- A CubeCast model **replaces the skin** (the user builds the avatar as a model instead of a skin):
  the skin's boxes are hidden; the 8×8 face painter is hidden while a CubeCast model is loaded.
- Missing required groups: the model still loads; a message lists what's missing and what the app
  uses instead (see the fallbacks below).

## What the first build delivers (this spec)
Loader + recognition above, the bending rig (limbs sliced and weighted, bend driven by a test slider
until roadmap items 4/5 drive it), face parts switched by what the app already tracks (blink, talk,
expression hotkeys), items hidden/shown, and the example `.bbmodel`. **Pupil movement from your real
gaze is roadmap item 1**; until then `Pupil` stays centred. Elbow/knee angles from the camera are
item 4.

## The standard

### Name matching
Group names are matched **case-insensitively, ignoring spaces, `_` and `-`** (`Eye_Left`,
`eyeleft`, `EyeLeft` are the same). **Left/Right are the character's own left/right**, as in
Minecraft (`RightArm` is on the viewer's left when the avatar faces you). The model faces north (−Z)
like every Blockbench player model; the app already turns it to face the camera.

### Body and bones
| Group | Required | What it is |
|---|---|---|
| `Head` | yes | Turns with your head. Pivot at the neck. Face groups go inside it. |
| `Body` | yes | Leans/turns a little with your head; later with your shoulders (item 4). Pivot at the hips. |
| `RightArm`, `LeftArm` | yes | One cube (plus its outer-layer cube) each, Minecraft-sized or not. Pivot at the shoulder. Bends at the elbow. |
| `RightLeg`, `LeftLeg` | yes | Same, pivot at the hip, bends at the knee. |
| `RightElbow`, `LeftElbow`, `RightKnee`, `LeftKnee` | no | A **locator** (or empty group) inside the limb marking where it bends. Missing → the bend is at the middle of the limb. |
| any other group | no | A rigid bone (hair, tail, ears, skirt…). Follows its parent. Hair-like names keep today's swing physics. |

**How bending works (for the builder):** on load, **everything inside a limb group bends** — inner and
outer layer cubes, rotated cubes, Blockbench mesh elements, sub-groups and items (a bracelet or cuff
across the elbow bends with it, by the user's choice: no seams anywhere). Every cube becomes a mesh cut into thin slices along the limb's length. Each vertex follows the upper bone or
the lower bone; within a short blend zone around the bend point (default ±1 texture pixel of the
limb's length, tunable) it follows both, weighted by distance — a two-bone smooth skin with automatic
weights. Inner and outer layer use the same weights so they bend together. Elbows bend forward,
knees backward, both limited to about 150°. Texture pixels in the blend zone stretch on the outside
of the bend and squash on the inside; everything outside the zone keeps its shape.

### Face (all inside `Head`)
Face parts are thin cubes or planes in front of the head's face, drawn in the model's texture.

| Group | Required | Shown when |
|---|---|---|
| `EyeRight`, `EyeLeft` | yes | Container for one eye. Its pivot is the eye's centre. |
| ↳ `EyeBack` | yes | Always while the eye is open: the eye white / background of the eye. |
| ↳ `Pupil` | yes | Eye open. Slides around on `EyeBack` to follow where you look (item 1). Its centre stays inside `EyeBack`'s box: make `EyeBack` only as big as the area the pupil may move in. |
| ↳ `EyeClosed` | yes | Blinking or eyes closed (hides `EyeBack` and `Pupil`). |
| ↳ `EyeHalf` | no | Half-closed (squint, sleepy). Missing → `EyeClosed` when more closed than half, else open. |
| ↳ `EyeLash`, `EyeLashHalf`, `EyeLashSad` | no | Added 2026-12-17. Lashes and eyelid drawn in front of `Pupil`, shown together with `EyeBack` and `Pupil` while the eye is open / half-closed / sad. They win over `EyeHalf` and `EyeSad`. |
| ↳ `EyeHappy` | no | Smiling eyes (^ ^) for the happy face. Missing → `EyeHalf`, then open. |
| ↳ `EyeSad` | no | Sad face. Missing → open. |
| `BrowRight`, `BrowLeft` | no | Always; move up/down with your real brows. |
| `Mouth` | yes | Container; exactly one child is shown at a time. |
| ↳ `MouthClosed` | yes | Neutral, not talking. |
| ↳ `MouthOpen` | yes | Talking / mouth open. Missing smaller sizes use this. |
| ↳ `MouthOpenSmall` | no | Slightly open. Missing → `MouthOpen`. |
| ↳ `MouthSmile`, `MouthSad`, `MouthAngry`, `MouthSurprised` | no | That expression, while not talking. Missing → `MouthClosed` (`MouthSurprised` → `MouthOpen`). |
| ↳ `MouthA`, `MouthI`, `MouthU`, `MouthE`, `MouthO` | no | Vowel shapes while talking (item 2). Missing → `MouthOpen` / `MouthOpenSmall`. |
| `Blush`, `Tears`, `Sweat`, `Anger` | no | The matching expression effect is on. Missing → the app's built-in effect, as today. |

A model with only the required groups already blinks and talks; once item 1 is built its eyes look around.

### Items (item 6)
| Group | Required | What it is |
|---|---|---|
| `Item<Name>` (e.g. `ItemHat`, `ItemGlasses`, `ItemSword`) | no | Hidden at start; shown/hidden by a hotkey. Put it inside the bone it belongs to (`Head`, `RightArm`…) so it moves with it; inside a limb it bends with the limb like everything else there. |

### Textures
Any size the `.bbmodel` uses (64 up to 2048 and beyond), several textures allowed. The app keeps
pixels sharp (no smoothing) at every size, as today.

## Decided by the user
- Blockbench only; separate file from Figura.
- Seamless bending (one-cube limbs bent by the app), not a two-block hinge.
- Bones the Blender way via Blockbench groups; no weight painting.
- Face drawn as separate layers in the model: eyes, eye background, several mouths per expression.
- Everything inside a limb bends, accessories and items included (no rigid exceptions).

## My calls (correct any)
- Exact group names and the fallback chain above.
- Bend point defaults to the middle of the limb; optional locator to move it.
- Elbows bend forward only, knees backward only, max about 150°.
- `Pupil` is clamped to `EyeBack`'s box (not to the drawn pixels): simple and predictable; the user sizes `EyeBack` to set the range.
- CubeCast models are recognised by `Mouth` + an eye with `Pupil`; anything else loads the old way.
- A CubeCast model replaces the skin; missing required groups warn but still load.
- Until items 1/4 exist, pupils stay centred and limbs bend only from a test slider.

## Left to the builder
- Slice count per limb and blend-zone width defaults (start: slices of 1 texture pixel, zone ±1 pixel).
- How groups already recognised today (Figura-style `blinkShow` roles, physics groups) map onto
  these names; the role dropdown keeps working for anything not named by the standard.
- The example `.bbmodel`: a 64×64 Minecraft-shaped avatar with every group above, placeholder
  colours, and a texture laid out so each face part has its own spot to paint.
