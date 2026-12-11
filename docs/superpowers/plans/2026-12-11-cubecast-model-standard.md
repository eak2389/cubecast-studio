# CubeCast Model Standard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load a Blockbench `.bbmodel` built to the CubeCast standard as the whole avatar: face parts switch with blink/talk/expressions, limbs bend smoothly at elbows and knees, items can be shown/hidden, and an example template ships with the app.

**Architecture:** The existing Blockbench loader (`buildBBModel` → `setFigura` → `attachFigura` → `driveFigura` in `index.html`) stays the entry point. After building a model, a recogniser decides whether it is a CubeCast model; if so, a small "CubeCast layer" takes over: standard names map to body roles, limb meshes become `THREE.SkinnedMesh`es with two bones and automatic weights, and face groups are shown/hidden per frame. Anything not recognised keeps today's Figura behaviour.

**Tech Stack:** three.js r170 (`SkinnedMesh`, `Skeleton`, `BoxGeometry` segments), plain JS in `index.html`, Python 3 stdlib for the template generator (`unittest`). Page behaviour is checked with a browser check script run in the preview, like `desktop/check_hotkeys_page.js`.

**Spec:** `docs/superpowers/specs/2026-12-11-cubecast-model-standard-design.md`

## Global Constraints

- Group names match case-insensitively, ignoring spaces, `_` and `-`; Left/Right are the character's own sides.
- A model is a CubeCast model when it has a `Mouth` group and at least one `EyeRight`/`EyeLeft` group with a `Pupil` inside. Anything else loads exactly as today.
- A CubeCast model replaces the skin; the 8×8 face painter is hidden while it is loaded; missing required groups warn but still load.
- **Everything inside a limb group bends** (inner/outer cubes, rotated cubes, mesh elements, sub-groups, items). No rigid exceptions.
- Bend point: a locator/empty group `RightElbow` / `LeftElbow` / `RightKnee` / `LeftKnee` inside the limb, else the middle of the limb. Elbows bend forward, knees backward, 0–150°.
- Default blend zone ±1 texture pixel around the bend point; slices of 1 texture pixel along the limb.
- Pupils stay centred in this build (gaze is roadmap item 1); limbs bend only from the test sliders (camera is item 4).
- Every texture size works (64 … 2048 and others); nearest-neighbour sampling as today.
- Skin PNGs keep working unchanged. Every new UI string has an English text and a Thai `TH` entry.

## Review Focus

1. An existing Figura avatar (has `Head`, `RightArm`… but no `Mouth`/`Pupil`) must load and behave exactly as before — Task 2 check `figuraModelUnchanged`.
2. Bending an arm whose outer layer is inflated and whose cuff sub-group crosses the elbow leaves no gap: vertices on both sides of the bend stay joined — Task 3 check `noGapAtElbow`.
3. A model with only the required groups (no `EyeHalf`, `MouthSmile`, …) shows the fallback part, never nothing — Task 4 check `fallbacksNeverBlank`.
4. A 2048-pixel texture model bends and switches faces like a 64 one (blend zone in pixels, not units) — Task 3 check `hdTextureBendZone`.
5. Removing the model or loading a skin PNG afterwards restores the skin avatar and the face painter — Task 2 check `removeRestoresSkin`.

---

### Task 1: Template `.bbmodel` generator

**Files:**
- Create: `tools/make_cubecast_template.py`
- Create: `examples/cubecast-template.bbmodel` (generated, committed)
- Test: `tools/test_make_cubecast_template.py`

**Interfaces:**
- Produces: `build_template() -> dict` (the `.bbmodel` JSON) and `main()` writing `examples/cubecast-template.bbmodel`. The file is a Blockbench "free" (per-face UV) model, 64×64 texture embedded as a data URL in `textures[0].source`, Minecraft player proportions (head 8³, body 8×12×4, limbs 4×12×4, outer layers inflated 0.25/0.5), facing north.
- Consumed by Tasks 2–5 checks as the fixture model.

- [ ] **Step 1: Write the failing tests** (`TemplateTest`): `build_template()` has groups (normalised names) `head, body, rightarm, leftarm, rightleg, leftleg, eyeright, eyeleft, mouth`; each eye group contains `eyeback, pupil, eyeclosed, eyehalf, eyehappy, eyesad`; `mouth` contains `mouthclosed, mouthopen, mouthopensmall, mouthsmile, mouthsad, mouthangry, mouthsurprised, moutha, mouthi, mouthu, mouthe, moutho`; `browright, browleft, blush, tears, sweat, anger, itemhat` exist; locators `rightelbow, leftelbow, rightknee, leftknee` exist inside their limbs at y = limb middle; `textures[0].source` starts with `data:image/png;base64,`; every element uuid is unique and referenced once in the outliner.
- [ ] **Step 2: Run and see it fail** — `python -m unittest tools.test_make_cubecast_template -v` → ImportError.
- [ ] **Step 3: Implement `build_template()`** with stdlib only (PNG written with `zlib` + `struct`). Each face part gets its own texture area with a distinct placeholder colour so it's obvious where to paint; face parts are 0.01-thick cubes 0.05 in front of the head's north face; `Pupil` 1×1 at the centre of a 2×1 `EyeBack`.
- [ ] **Step 4: Run and see it pass**; run `python tools/make_cubecast_template.py` to write the file; open it with the `bbmodel` skill's render script and confirm the PNG shows a Minecraft-shaped figure with eyes and a mouth.
- [ ] **Step 5: Commit** — `git commit -m "Add a CubeCast template .bbmodel"`

### Task 2: Recognise a CubeCast model

**Files:**
- Modify: `index.html` (`buildBBModel` locator handling ~1619, `setFigura` ~1658, `attachFigura` ~1694, `renderFiguraUI` ~2083, `#tab-face` markup ~249, `window.__cubecast` ~2420)
- Create: `checks/model_standard.js` (browser check script; loads `examples/cubecast-template.bbmodel` through `#figFiles`)

**Interfaces:**
- Produces: `normName(name: string) -> string` (lowercase, no spaces/`_`/`-`); `cubecastModel(parts) -> null | { head, body, limbs: {rArm,lArm,rLeg,lLeg}, eyes: {right,left}, mouth, brows, effects, items, missing: string[] }` where each entry is a part from `figura.parts` (or null) and `eyes.right = { group, back, pupil, closed, half, happy, sad }`, `mouth = { group, closed, open, openSmall, smile, sad, angry, surprised, a, i, u, e, o }`; `figura.cc` holds that object for a CubeCast model, else `null`. `buildBBModel` also returns `locators: Map<normName, {position:[x,y,z], parentPath}>`.

- [ ] **Step 1: Write the checks**: `recognisesTemplate` (loading the template sets `figura.cc`, `figura.cc.missing` is `[]`, `state.figuraMode === 'replace'`); `figuraModelUnchanged` (a copy of the template with `Mouth` renamed `Jaw` → `figura.cc === null`, roles from `autoRole` as before); `missingRequiredWarns` (template without `EyeLeft/EyeClosed` → loads, toast text names `EyeLeft/EyeClosed`); `facePainterHidden` (`#faceCanvas` hidden, a hint shown in the Eyes/mouth tab); `removeRestoresSkin` (Remove model → skin boxes visible, face painter visible).
- [ ] **Step 2: Run in the preview** (`await (0, eval)(await (await fetch('checks/model_standard.js', {cache:'no-store'})).text())`) and see them fail.
- [ ] **Step 3: Implement** `normName`, `cubecastModel`, locator collection in `addElement` (`el.type === 'locator'`), recognition in `setFigura` (fresh load of a CubeCast model sets `figuraMode = 'replace'`), the missing-groups toast, hiding the face painter, and `figura.cc` on `__cubecast.figura`. Standard body names map to the existing roles (`head`, `body`, `rArm`…) so `driveFigura` keeps moving them.
- [ ] **Step 4: Run the checks and see them pass**; switch to TH and confirm new strings are Thai.
- [ ] **Step 5: Commit** — `git commit -m "Recognise CubeCast models"`

### Task 3: Smooth bending of limbs

**Files:**
- Modify: `index.html` (new section after `computeFiguraRest`; `attachFigura` calls it; Move parts `<details>` ~233 gets the test sliders)
- Modify: `checks/model_standard.js`

**Interfaces:**
- Consumes: `figura.cc.limbs`, locators (Task 2).
- Produces: `buildBendRig(cc, locators, texelSize: number) -> void` (converts every mesh under each limb group into a `THREE.SkinnedMesh` bound to a two-bone skeleton `[upper at limb pivot, lower at bend point]`); `setBend(limb: 'rArm'|'lArm'|'rLeg'|'lLeg', degrees: number) -> void` (clamped 0–150; arms forward, legs backward); exposed as `window.__cubecast.setBend`. Test sliders `#bendArms`, `#bendLegs` (0–150) in Move parts, shown only for CubeCast models.

- [ ] **Step 1: Write the checks**: `straightIsUnchanged` (at 0° every limb vertex's world position equals its position before the rig, within 1e-4); `elbowBendsForward` (`setBend('rArm', 90)` → the lowest vertex of the right arm moves toward the model's front, and ends within ±1 unit of the elbow's height); `noGapAtElbow` (at 90°, for every pair of vertices that coincided before bending, both inner and outer layer and the cuff sub-group, the distance after bending is < 1e-3); `kneeBendsBackward`; `clampedAt150` (`setBend('rLeg', 200)` equals `setBend('rLeg', 150)`); `locatorMovesBend` (template copy with `RightElbow` 2 units higher → bend centre 2 units higher); `hdTextureBendZone` (template re-saved with a 2048 texture and `resolution` 2048 → blend zone spans the same model distance as at 64).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** Cubes inside a limb are rebuilt with `BoxGeometry(w, h, d, 1, slices, 1)` where `slices = round(h / texelSize)`; their UVs are recomputed per vertex by interpolating the face's UV rectangle (the existing `addCube` maps only 4 corners per face). Weights: with `t` = signed distance along the limb's long axis from the bend point (positive toward the limb's end) and `z` = blend half-width (`texelSize`), `wLower = smoothstep(-z, z, t)`, `wUpper = 1 - wLower`. Mesh elements keep their vertices and get the same weights. Bind each `SkinnedMesh` in the limb's rest pose (from `computeFiguraRest`), so `driveFigura`'s existing shoulder/hip rotation still applies to the whole limb.
- [ ] **Step 4: Run the checks and see them pass**; drag the test sliders in the preview and look at the template from the side: no gap, outer layer follows.
- [ ] **Step 5: Commit** — `git commit -m "Bend CubeCast limbs smoothly at elbows and knees"`

### Task 4: Face parts follow blink, talk and expressions

**Files:**
- Modify: `index.html` (`EXPR_BASE` ~436 and `DEFAULT_EXPRS`, expression editor `#exEditor` ~308, `composeFace` ~1402, `driveFigura` ~2063, `TH`)
- Modify: `checks/model_standard.js`

**Interfaces:**
- Consumes: `figura.cc.eyes`, `figura.cc.mouth`, `figura.cc.effects`, `figura.cc.brows` (Task 2).
- Produces: expression field `face: 'none'|'smile'|'sad'|'angry'|'surprised'` (default `'none'`; built-ins: Happy → `smile`, Sad → `sad`, Angry → `angry`, Surprised → `surprised`); `composeFace` returns `face` too; `applyCubeCastFace(cc, F, mouthState) -> void` called from `driveFigura` for CubeCast models.

- [ ] **Step 1: Write the checks**: `blinkShowsClosed` (eye closed → only `EyeClosed` visible in that eye); `talkShowsOpen` (mouth open → only `MouthOpen` visible); `smallOpenUsesOpenSmall` (mouth value just over the talk threshold → `MouthOpenSmall`); `happyExpression` (Happy on → `EyeHappy` both eyes, `MouthSmile` when not talking, `Blush` visible); `fallbacksNeverBlank` (template without `EyeHappy`, `EyeHalf`, `MouthSmile`, `MouthOpenSmall` → Happy shows open eyes and `MouthClosed`; each eye and the mouth always have exactly one part visible); `effectsUseModelGroups` (Tears on → model `Tears` visible, app's built-in tear painting not drawn).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement** the visibility rules and fallback chains exactly as the spec's Face table lists them (brows are simply always visible here; moving them with your real brows is roadmap item 1); the expression editor gets a "Face shape" select (`none / smile / sad / angry / surprised`), shown for all models (it does nothing on skin PNGs); Thai entries for the new strings.
- [ ] **Step 4: Run the checks and see them pass.**
- [ ] **Step 5: Commit** — `git commit -m "Switch CubeCast face parts with blink, talk and expressions"`

### Task 5: Items, docs, end-to-end

**Files:**
- Modify: `index.html` (3D model tab: item list), `README.md`, `checks/model_standard.js`

**Interfaces:**
- Consumes: `figura.cc.items` (Task 2).
- Produces: `state.ccItems: { [normName]: boolean }` (shown items, saved); item checkboxes in the 3D model tab.

- [ ] **Step 1: Write the checks**: `itemsHiddenAtStart` (`ItemHat` hidden after load); `itemToggle` (ticking its checkbox shows it, saved in `state.ccItems`, still shown after reload); `itemInArmBends` (an item inside `RightArm` crossing the elbow bends with it — no gap, as `noGapAtElbow`).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement** the item list; README gets a "Make your own CubeCast model" section linking the spec and `examples/cubecast-template.bbmodel`.
- [ ] **Step 4: Run all checks** (`checks/model_standard.js` → all pass, `desktop/check_hotkeys_page.js` still 12/12, `python -m unittest desktop.test_hotkeys tools.test_make_cubecast_template` OK); load the template in the preview in TH and EN, blink/talk/Happy/bend sliders by hand, console clean.
- [ ] **Step 5: Commit** — `git commit -m "Show and hide CubeCast items; document the model standard"`
