// Page-side checks for the CubeCast model standard (recognition). Run in a browser on index.html (fresh load):
//   await (0, eval)(await (await fetch('checks/model_standard.js', {cache:'no-store'})).text())
// Loads examples/cubecast-template.bbmodel (and edited copies) through #figFiles and returns { name: true | 'why it failed' }.
// It removes any loaded model and sets English first. It changes saved settings: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const shown = el => !!el && getComputedStyle(el).display !== 'none'; // the element's own display (its tab may be in the background)
  const skinBoxes = () => { const a = []; C.avatar.root.traverse(o => { if (o.userData.skinMesh) a.push(o); }); return a; };

  const removeModel = async () => { if (C.figura) { $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle(); } };
  const template = async () => JSON.parse(await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text());
  // walk the outliner: fn(node, siblings, index)
  const walk = (nodes, fn) => { for (let i = nodes.length - 1; i >= 0; i--) { if (typeof nodes[i] === 'string') continue; fn(nodes[i], nodes, i); walk(nodes[i].children || [], fn); } };
  const rename = (json, from, to) => { walk(json.outliner, n => { if (n.name === from) n.name = to; }); (json.groups || []).forEach(g => { if (g.name === from) g.name = to; }); };
  const drop = (json, name, parentName) => walk(json.outliner, (n, sib, i) => { if (n.name === name) sib.splice(i, 1); });
  const loadJson = async (json, name = 'test.bbmodel') => {
    const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(json)], name, { type: 'application/json' }));
    const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 60 && !C.figura; i++) await wait(100);
    await wait(150);
  };

  S.lang = 'en'; S.figuraMode = 'combine';
  await removeModel();

  await check('recognisesTemplate', async () => {
    await loadJson(await template(), 'cubecast-template.bbmodel');
    const cc = C.figura?.cc;
    if (!cc) return 'figura.cc not set: ' + JSON.stringify(cc);
    if (cc.missing.length) return 'missing: ' + cc.missing.join(', ');
    const names = [cc.head, cc.body, cc.limbs?.rArm, cc.limbs?.lArm, cc.limbs?.rLeg, cc.limbs?.lLeg, cc.eyes?.right?.group, cc.eyes?.left?.group, cc.mouth?.group].map(p => p?.name);
    if (names.join() !== 'Head,Body,RightArm,LeftArm,RightLeg,LeftLeg,EyeRight,EyeLeft,Mouth') return 'wrong parts: ' + names.join();
    const e = cc.eyes.right, m = cc.mouth;
    if (![e.back, e.pupil, e.closed, e.half, e.happy, e.sad].every(Boolean)) return 'right eye parts: ' + JSON.stringify(Object.keys(e).filter(k => !e[k]));
    if (![m.closed, m.open, m.openSmall, m.smile, m.sad, m.angry, m.surprised, m.a, m.i, m.u, m.e, m.o].every(Boolean)) return 'mouth parts: ' + JSON.stringify(Object.keys(m).filter(k => !m[k]));
    if (!cc.brows?.right || !cc.brows?.left) return 'brows missing';
    if (!cc.effects?.blush || !cc.effects?.tears || !cc.effects?.sweat || !cc.effects?.anger) return 'effects missing';
    if (!cc.items?.some(p => p.name === 'ItemHat')) return 'ItemHat not in items';
    return S.figuraMode === 'replace' || `figuraMode is ${S.figuraMode}, not replace`;
  });

  await check('locatorsCollected', async () => {
    const L = C.figura?.locators;
    if (!(L instanceof Map)) return 'figura.locators is not a Map';
    const k = [...L.keys()].sort().join();
    if (k !== 'leftelbow,leftknee,rightelbow,rightknee') return 'keys: ' + k;
    const e = L.get('rightelbow');
    return (Array.isArray(e.position) && e.position.length === 3 && /RightArm/.test(e.parentPath)) || 'bad entry ' + JSON.stringify(e);
  });

  await check('bodyRolesStillWork', () => {
    const role = n => C.figura.parts.find(p => p.name === n)?.auto;
    const got = ['Head', 'Body', 'RightArm', 'LeftArm', 'RightLeg', 'LeftLeg'].map(role).join();
    return got === 'head,body,rArm,lArm,rLeg,lLeg' || got;
  });

  await check('hidesSkinBoxes', () => skinBoxes().length > 0 && skinBoxes().every(o => !o.visible) || 'skin boxes still visible');

  await check('facePainterHidden', () => {
    if (shown($('#faceCanvas'))) return '#faceCanvas still shown';
    const hint = $('#tab-face .cc-hint');
    return shown(hint) && hint.textContent.trim().length > 20 || 'no hint shown in the Eyes/mouth tab';
  });

  await check('removeRestoresSkin', async () => {
    await removeModel();
    if (C.figura) return 'model still loaded';
    if (!skinBoxes().every(o => o.visible)) return 'skin boxes hidden';
    if (!shown($('#faceCanvas'))) return 'face painter still hidden';
    return !shown($('#tab-face .cc-hint')) || 'cc hint still shown';
  });

  await check('figuraModelUnchanged', async () => {
    const j = await template(); rename(j, 'Mouth', 'Jaw'); S.figuraMode = 'combine';
    await loadJson(j);
    if (!C.figura) return 'did not load';
    if (C.figura.cc !== null) return 'cc is ' + JSON.stringify(Object.keys(C.figura.cc || {}));
    const role = n => C.figura.parts.find(p => p.name === n)?.auto;
    const got = ['Head', 'RightArm', 'Jaw', 'Blush'].map(role).join();
    if (got !== 'head,rArm,none,none') return 'roles: ' + got;
    let groups = 0; walk(j.outliner, () => groups++);
    if (C.figura.parts.length !== groups) return `parts ${C.figura.parts.length} vs groups ${groups}: face cubes became parts`;
    if (S.figuraMode !== 'combine') return 'mode changed to ' + S.figuraMode;
    return skinBoxes().some(o => o.visible) || 'skin boxes hidden for a plain Figura model';
  });

  await check('missingRequiredWarns', async () => {
    await removeModel();
    const j = await template(); drop(j, 'EyeLeft'); // one eye gone ...
    const by = Object.fromEntries(j.elements.map(e => [e.uuid, e])); let n = 0; // ... and the other without EyeClosed (a cube inside the eye group)
    walk(j.outliner, g => { if (g.name === 'EyeRight') g.children = g.children.filter(c => by[c]?.name !== 'EyeClosed' || n++); });
    await loadJson(j);
    const cc = C.figura?.cc;
    if (!cc) return 'not recognised as a CubeCast model';
    const txt = $('#toast').textContent;
    if (!/EyeLeft/.test(txt) || !/EyeClosed/.test(txt)) return 'toast: ' + txt;
    if (!/groups are missing: .*EyeLeft/.test(txt) || !/EyeClosed/.test(txt)) return 'toast must list the missing groups: ' + txt;
    if (!/blink/i.test(txt) || !/instead/i.test(txt)) return 'toast must say what is used instead of EyeClosed: ' + txt;
    if (/MouthOpen|talking/i.test(txt)) return 'toast mentions a MouthOpen fallback though MouthOpen is there: ' + txt;
    return cc.missing.some(m => /EyeLeft/.test(m)) && cc.missing.some(m => /EyeClosed/.test(m)) || 'missing: ' + cc.missing.join(', ');
  });

  await check('thaiStrings', async () => {
    S.lang = 'th';
    const j = await template(); drop(j, 'EyeLeft'); await removeModel(); await loadJson(j);
    const txt = $('#toast').textContent; S.lang = 'en';
    return /[\u0E00-\u0E7F]/.test(txt) && /EyeLeft/.test(txt) || 'toast not Thai: ' + txt;
  });

  // ---- bending at the elbow and knee ----
  // Positions are read straight from the geometry and bones (no waiting for rendered frames). Every
  // position is in the limb group's own frame, i.e. Blockbench units relative to the limb's pivot:
  // +Y up, -Z the model's front.
  const THREE = C._dbg.THREE, LIMBS = ['rArm', 'lArm', 'rLeg', 'lLeg'];
  const limbGroup = limb => C.figura.parts.find(p => p.auto === limb).group; // also for a plain Figura model (no cc)
  const limbMeshes = limb => { const a = []; limbGroup(limb).traverse(o => { if (o.isMesh) a.push(o); }); return a; };
  // per mesh: static vertex positions (the geometry as built), skinned positions (as drawn), uvs, normals, lower-bone weights
  const limbVerts = limb => {
    C.figura.root.updateMatrixWorld(true);
    const inv = limbGroup(limb).matrixWorld.clone().invert();
    return limbMeshes(limb).map(m => {
      const g = m.geometry, P = g.attributes.position, n = P.count, toLimb = inv.clone().multiply(m.matrixWorld);
      const st = [], sk = [], local = [], uv = [], nrm = [], w = [];
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(P, i); local.push(v.clone()); st.push(v.clone().applyMatrix4(toLimb));
        sk.push(m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(toLimb));
        uv.push(new THREE.Vector2().fromBufferAttribute(g.attributes.uv, i)); nrm.push(new THREE.Vector3().fromBufferAttribute(g.attributes.normal, i));
        const sw = g.attributes.skinWeight, si = g.attributes.skinIndex; w.push(sw ? Math.min(1, Math.max(0, ((si.getX(i) - 4) * sw.getX(i) + (si.getY(i) - 4) * sw.getY(i) + 1) / 2)) : NaN); // the place along the row of bones: 0 = a unit above the bend point, 1 = a unit below
      }
      return { mesh: m, st, sk, local, uv, nrm, w };
    });
  };
  const box = pts => pts.reduce((b, p) => (b.expandByPoint(p), b), new THREE.Box3());
  const near = (a, b, e) => a.distanceTo(b) < e;
  const setBend = (limb, d) => C.setBend(limb, d);
  const rigged = () => {
    if (typeof C.setBend !== 'function') return 'window.__cubecast.setBend missing';
    for (const l of LIMBS) { const ms = limbMeshes(l); if (!ms.length || !ms.every(m => m.isSkinnedMesh)) return `${l}: not every mesh is a SkinnedMesh`; }
    return true;
  };
  const tpl = await template();
  const origin = name => { let o; walk(tpl.outliner, n => { if (n.name === name) o = n.origin; }); return o; };
  const locY = name => tpl.elements.find(e => e.name === name).position[1];

  // reference: the same model loaded as a plain Figura model (no rig, cubes exactly as before)
  const ref = {};
  { const j = await template(); rename(j, 'Mouth', 'Jaw'); await removeModel(); await loadJson(j); for (const l of LIMBS) ref[l] = limbVerts(l); }
  await removeModel(); await loadJson(await template(), 'cubecast-template.bbmodel');

  await check('straightIsUnchanged', () => {
    const r = rigged(); if (r !== true) return r;
    for (const l of LIMBS) {
      setBend(l, 0);
      const V = limbVerts(l), R = ref[l];
      if (V.length !== R.length) return `${l}: ${V.length} meshes, ${R.length} before`;
      for (let k = 0; k < V.length; k++) {
        const { st, sk } = V[k];
        for (let i = 0; i < st.length; i++) if (!near(st[i], sk[i], 1e-4)) return `${l} mesh ${k} vertex ${i} moved: ${sk[i].toArray()} vs ${st[i].toArray()}`;
        const b = box(sk), rb = box(R[k].st);
        if (!near(b.min, rb.min, 1e-4) || !near(b.max, rb.max, 1e-4)) return `${l} mesh ${k} box ${b.min.toArray()}..${b.max.toArray()} was ${rb.min.toArray()}..${rb.max.toArray()}`;
        // every vertex lies on the surface of the original box
        for (const p of sk) if (!['x', 'y', 'z'].some(a => Math.abs(p[a] - rb.min[a]) < 1e-4 || Math.abs(p[a] - rb.max[a]) < 1e-4)) return `${l} mesh ${k}: vertex ${p.toArray()} inside the box`;
      }
    }
    return true;
  });

  // the sliced cubes show the same texture: each vertex's uv is the original face's uv at that point
  await check('slicedUVsMatch', () => {
    const r = rigged(); if (r !== true) return r;
    for (const l of LIMBS) {
      const V = limbVerts(l), R = ref[l];
      for (let k = 0; k < V.length; k++) {
        const v = V[k], rf = R[k];
        if (rf.local.length !== 24) continue; // only cubes
        if (v.local.length <= 24) return `${l} mesh ${k} was not sliced (${v.local.length} vertices)`;
        for (let i = 0; i < v.local.length; i++) {
          const f = [0, 1, 2, 3, 4, 5].find(f => rf.nrm[f * 4].distanceTo(v.nrm[i]) < 1e-4); if (f === undefined) return `${l} mesh ${k}: no face for normal ${v.nrm[i].toArray()}`;
          const P = j => rf.local[f * 4 + j], U = j => rf.uv[f * 4 + j]; // BoxGeometry face: 0 = (0,0), 1 = (1,0), 2 = (0,1), 3 = (1,1) in the plane's grid
          const e1 = P(3).clone().sub(P(2)), e2 = P(0).clone().sub(P(2)), d = v.local[i].clone().sub(P(2));
          const s = d.dot(e1) / e1.lengthSq(), t = d.dot(e2) / e2.lengthSq();
          const want = U(2).clone().addScaledVector(U(3).clone().sub(U(2)), s).addScaledVector(U(0).clone().sub(U(2)), t);
          if (want.distanceTo(v.uv[i]) > 1e-5) return `${l} mesh ${k} vertex ${i}: uv ${v.uv[i].toArray()} expected ${want.toArray()}`;
        }
      }
    }
    return true;
  });

  // at 90° the forearm lies level, so its lowest point sits half the arm's thickness (plus the outer layer) below the elbow
  const thickness = name => { const e = tpl.elements.find(e => e.name === name); return e.to[2] - e.from[2]; };
  const bendCheck = (limb, groupName, locName, cubeName, outerName, dir) => {
    const r = rigged(); if (r !== true) return r;
    setBend(limb, 0);
    const before = limbVerts(limb).flatMap(v => v.sk);
    const iLow = before.reduce((b, p, i) => p.y < before[b].y ? i : b, 0);
    setBend(limb, 90);
    const after = limbVerts(limb).flatMap(v => v.sk); setBend(limb, 0);
    const moved = (after[iLow].z - before[iLow].z) * dir; // dir -1: toward the front (-Z), +1: toward the back
    if (!(moved > 3)) return `the end of the limb moved ${moved.toFixed(2)} units ${dir < 0 ? 'forward' : 'backward'} (z ${before[iLow].z.toFixed(2)} → ${after[iLow].z.toFixed(2)})`;
    const low = Math.min(...after.map(p => p.y)), bendY = locY(locName) - origin(groupName)[1];
    const tol = thickness(cubeName) / 2 + (tpl.elements.find(e => e.name === outerName).inflate || 0) + 1;
    return Math.abs(low - bendY) <= tol || `lowest point at ${low.toFixed(2)}, bend at ${bendY}: more than ${tol} apart`;
  };
  await check('elbowBendsForward', () => bendCheck('rArm', 'RightArm', 'RightElbow', 'RightArm', 'RightArmOuter', -1));
  await check('kneeBendsBackward', () => bendCheck('rLeg', 'RightLeg', 'RightKnee', 'RightLeg', 'RightLegOuter', 1));
  await check('leftElbowBendsForward', () => bendCheck('lArm', 'LeftArm', 'LeftElbow', 'LeftArm', 'LeftArmOuter', -1));
  await check('leftKneeBendsBackward', () => bendCheck('lLeg', 'LeftLeg', 'LeftKnee', 'LeftLeg', 'LeftLegOuter', 1));

  await check('clampedAt150', () => {
    const r = rigged(); if (r !== true) return r;
    const at = d => { setBend('rLeg', d); return limbVerts('rLeg').flatMap(v => v.sk); };
    const a150 = at(150), a200 = at(200), a140 = at(140), aNeg = at(-30), a0 = at(0);
    if (!a150.every((p, i) => near(p, a200[i], 1e-6))) return '200° differs from 150°';
    if (a150.every((p, i) => near(p, a140[i], 1e-3))) return '140° looks the same as 150°: not bending';
    return aNeg.every((p, i) => near(p, a0[i], 1e-6)) || '-30° differs from 0°';
  });

  // the blend zone: how far along the limb vertices follow both bones (0 < lower weight < 1)
  const blendZone = limb => {
    const ys = limbVerts(limb).flatMap(v => v.st.filter((p, i) => v.w[i] > 1e-3 && v.w[i] < 1 - 1e-3).map(p => p.y));
    return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  };
  const zone64 = C.figura?.cc?.bend ? blendZone('rArm') : 0;
  const bendCentre = limb => { const rig = C.figura.cc.bend[limb]; C.figura.root.updateMatrixWorld(true); return limbGroup(limb).worldToLocal(rig.lower.getWorldPosition(new THREE.Vector3())); };
  const centre64 = C.figura?.cc?.bend ? bendCentre('rArm') : null, hinge64 = C.figura?.cc?.bend?.rArm.hinge.clone();
  // the template re-saved with a size×size texture. scaleUp: image and uvs scaled up (an HD re-save);
  // else the 64 image sits in the corner of a bigger canvas and the uvs stay put (a bigger atlas, 1 pixel = 1 unit)
  const resaved = async (size, scaleUp = true) => {
    const j = await template(), K = scaleUp ? size / 64 : 1;
    const img = new Image(); img.src = j.textures[0].source; await img.decode();
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 64 * K, 64 * K);
    Object.assign(j.textures[0], { source: cv.toDataURL('image/png'), width: size, height: size, uv_width: size, uv_height: size });
    j.resolution = { width: size, height: size };
    for (const e of j.elements) for (const f of Object.values(e.faces || {})) {
      if (Array.isArray(f.uv)) f.uv = f.uv.map(v => v * K); else if (f.uv) for (const k in f.uv) f.uv[k] = f.uv[k].map(v => v * K);
    }
    return j;
  };
  const armChildren = (j, fn) => walk(j.outliner, n => { if (n.name === 'RightArm') fn(n); });
  const uuidOf = name => tpl.elements.find(e => e.name === name).uuid;
  const solidFaces = () => Object.fromEntries(['north', 'east', 'south', 'west', 'up', 'down'].map(f => [f, { uv: [0, 0, 1, 1], texture: 0 }]));

  await check('noGapAtElbow', async () => {
    // a cuff across the elbow: a sub-group with a cube that shares edges with the arm, a rotated cube and a mesh element
    const j = await template();
    const uv = { north: { uv: [44, 20, 48, 26], texture: 0 }, east: { uv: [40, 20, 44, 26], texture: 0 }, south: { uv: [52, 20, 56, 26], texture: 0 }, west: { uv: [48, 20, 52, 26], texture: 0 }, up: { uv: [48, 20, 44, 16], texture: 0 }, down: { uv: [52, 16, 48, 20], texture: 0 } };
    j.elements.push(
      { name: 'CuffBand', type: 'cube', uuid: 'cuff-band', from: [4, 15, -2], to: [8, 21, 2], origin: [6, 18, 0], rotation: [0, 0, 0], faces: uv },
      { name: 'CuffGem', type: 'cube', uuid: 'cuff-gem', from: [5.5, 17.5, -2.6], to: [6.5, 18.5, -2], origin: [6, 18, -2.3], rotation: [0, 0, 45], faces: uv },
      { name: 'CuffStrip', type: 'mesh', uuid: 'cuff-strip', origin: [6, 18, 0], rotation: [0, 0, 0],
        vertices: { a: [-2, -3, -2.4], b: [2, -3, -2.4], c: [2, 3, -2.4], d: [-2, 3, -2.4] },
        faces: { f: { vertices: ['a', 'b', 'c', 'd'], uv: { a: [44, 26], b: [48, 26], c: [48, 20], d: [44, 20] }, texture: 0 } } });
    walk(j.outliner, n => { if (n.name === 'RightArm') n.children.push({ name: 'Cuff', uuid: 'cuff-group', origin: [6, 18, 0], rotation: [0, 0, 0], children: ['cuff-band', 'cuff-gem', 'cuff-strip'] }); });
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    if (limbMeshes('rArm').length !== 5) return `${limbMeshes('rArm').length} meshes in RightArm, expected 5 (arm, outer, band, gem, strip)`;
    setBend('rArm', 0); const before = limbVerts('rArm'); setBend('rArm', 90); const after = limbVerts('rArm'); setBend('rArm', 0);
    const buckets = new Map();
    before.forEach((v, k) => v.st.forEach((p, i) => { const key = p.toArray().map(x => Math.round(x * 1e4)).join(); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push([k, i]); }));
    let crossMesh = 0, worst = 0;
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const [k0, i0] = list[0], p0 = after[k0].sk[i0];
      for (const [k, i] of list.slice(1)) { if (k !== k0) crossMesh++; worst = Math.max(worst, p0.distanceTo(after[k].sk[i])); }
    }
    if (!crossMesh) return 'no vertices shared between the cuff and the arm: the check proves nothing';
    if (worst >= 1e-3) return `vertices that touched before bending are ${worst.toFixed(4)} apart at 90°`;
    // and the cuff really bends with the arm: its bottom moved forward
    const bandBefore = before[2].st, bandBent = after[2].sk, iLow = bandBefore.reduce((b, p, i) => p.y < bandBefore[b].y ? i : b, 0);
    return bandBent[iLow].z < bandBefore[iLow].z - 1 || `cuff did not bend: z ${bandBefore[iLow].z} → ${bandBent[iLow].z}`;
  });

  await check('locatorMovesBend', async () => {
    if (!centre64) return 'no bend rig on the template';
    const j = await template(); j.elements.find(e => e.name === 'RightElbow').position[1] += 2;
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    const c = bendCentre('rArm');
    return Math.abs(c.y - centre64.y - 2) < 1e-4 && Math.abs(c.x - centre64.x) < 1e-4 && Math.abs(c.z - centre64.z) < 1e-4 || `bend centre ${c.toArray()} vs ${centre64.toArray()} on the template`;
  });

  await check('hdTextureBendZone', async () => {
    if (!(zone64 > 0)) return 'no blend zone on the template: ' + zone64;
    await removeModel(); await loadJson(await resaved(2048));
    const r = rigged(); if (r !== true) return r;
    const z = blendZone('rArm');
    return Math.abs(z - zone64) < 1e-3 || `blend zone ${z.toFixed(4)} units at 2048, ${zone64.toFixed(4)} at 64`;
  });

  // slices and blend half-width are one model unit whatever the texture: a plain 128 px texture, and faces mapped to a 1×1 swatch
  await check('oneUnitAtAnyTexture', async () => {
    const oneUnit = () => {
      const v = limbVerts('rArm')[0]; // the inner arm cube
      const ys = [...new Set(v.st.map(p => Math.round(p.y * 1e4) / 1e4))].sort((a, b) => a - b), gaps = ys.slice(1).map((y, i) => y - ys[i]);
      if (gaps.some(g => Math.abs(g - 1) > 1e-4)) return `inner arm slices are ${[...new Set(gaps.map(g => g.toFixed(3)))].join('/')} units thick, not 1`;
      const c = bendCentre('rArm').y, wAt = y => v.w[v.st.findIndex(p => Math.abs(p.y - y) < 1e-4)], got = [wAt(c + 1), wAt(c), wAt(c - 1)];
      return got[0] === 0 && Math.abs(got[1] - .5) < 1e-6 && got[2] === 1 || `lower-bone weight 1 unit above / at / 1 unit below the bend: ${got.join(', ')} (want 0, 0.5, 1)`;
    };
    const j128 = await resaved(128, false), jSwatch = await template();
    for (const e of jSwatch.elements) if (/^(Right|Left)(Arm|Leg)/.test(e.name) && e.faces) e.faces = solidFaces();
    for (const [name, j] of [['64 px', await template()], ['128 px', j128], ['1×1 swatch uvs', jSwatch]]) {
      await removeModel(); await loadJson(j);
      const r = rigged() === true ? oneUnit() : rigged(); if (r !== true) return name + ': ' + r;
    }
    return true;
  });

  // a long item held in the hand doesn't change the limb's axis, hinge or middle
  await check('itemDoesNotTurnTheLimb', async () => {
    if (!centre64) return 'no bend rig on the template';
    for (const locator of [true, false]) {
      const j = await template();
      j.elements.push({ name: 'ItemSword', type: 'cube', uuid: 'item-sword', from: [5, 10, -22], to: [7, 12, -2], origin: [6, 11, -2], rotation: [0, 0, 0], faces: solidFaces() });
      armChildren(j, n => { n.children.push('item-sword'); if (!locator) n.children = n.children.filter(c => c !== uuidOf('RightElbow')); });
      await removeModel(); await loadJson(j);
      const r = rigged(); if (r !== true) return r;
      const rig = C.figura.cc.bend.rArm, c = bendCentre('rArm'), how = locator ? 'with the locator' : 'without the locator';
      if (rig.hinge.distanceTo(hinge64) > 1e-6) return `${how}: hinge ${rig.hinge.toArray()} instead of ${hinge64.toArray()}`;
      if (c.distanceTo(centre64) > 1e-4) return `${how}: bend centre ${c.toArray()} instead of ${centre64.toArray()}`;
      const segs = limbMeshes('rArm')[0].geometry.parameters.heightSegments;
      if (segs !== 12) return `${how}: inner arm cut into ${segs} slices along its length, not 12`;
    }
    return true;
  });

  // a RightElbow locator outside RightArm is not the elbow: the bend falls back to the middle of the arm
  await check('locatorOutsideLimbIgnored', async () => {
    if (!centre64) return 'no bend rig on the template';
    const j = await template(), id = uuidOf('RightElbow');
    j.elements.find(e => e.uuid === id).position[1] = 20;
    armChildren(j, n => { n.children = n.children.filter(c => c !== id); });
    walk(j.outliner, n => { if (n.name === 'Body') n.children.push(id); });
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    const c = bendCentre('rArm'); // the middle of the arm (y 12..24 → 18, i.e. -6 from the shoulder), not the stray locator's 20 (-4)
    return Math.abs(c.y - -6) < 1e-4 || `bend centre at ${c.y.toFixed(3)} (the stray locator is at -4, the middle at -6)`;
  });

  // a ribbon sub-group on the forearm, swung the way a Swinging Physics script does it (group.rotation), moves straight and bent;
  // at a bend it is the straight swung ribbon turned with the forearm, and vertex positions written in its own frame
  // (what the soft-chain engine does) show as written, not turned a second time
  await check('swungSubGroupMoves', async () => {
    const j = await template();
    j.elements.push({ name: 'RibbonCube', type: 'cube', uuid: 'ribbon-cube', from: [8.25, 8, -0.5], to: [9.25, 14, 0.5], origin: [8.75, 14, 0], rotation: [0, 0, 0], faces: solidFaces() });
    armChildren(j, n => n.children.push({ name: 'Ribbon', uuid: 'ribbon-group', origin: [8.75, 14, 0], rotation: [0, 0, 0], children: ['ribbon-cube'] }));
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    const part = C.figura.parts.find(p => p.name === 'Ribbon'), k = limbMeshes('rArm').findIndex(m => m.parent.parent === part.group);
    if (k < 0) return 'ribbon mesh not found';
    const swing = a => part.group.rotation.set(part.base.x, part.base.y, part.base.z + a * Math.PI / 180);
    const ribbon = () => limbVerts('rArm')[k];
    const rig = C.figura.cc.bend.rArm, turn = new THREE.Quaternion().setFromAxisAngle(rig.hinge, Math.PI / 2);
    try {
      for (const d of [0, 90]) {
        setBend('rArm', d); swing(0); const still = ribbon().sk; swing(30); const swung = ribbon().sk;
        const moved = Math.max(...still.map((p, i) => p.distanceTo(swung[i])));
        if (moved < 1) return `swinging the Ribbon group 30° moved it ${moved.toFixed(3)} units at a ${d}° bend`;
      }
      setBend('rArm', 0); swing(30); const s0 = ribbon().sk; setBend('rArm', 90); const v = ribbon();
      for (let i = 0; i < s0.length; i++) {
        const want = s0[i].clone().sub(rig.bend).applyMatrix4(rig.lower.matrix); // the last bone carries everything below the arc
        if (!near(v.sk[i], want, 1e-4)) return `at 90° vertex ${i} is at ${v.sk[i].toArray()}, the swung ribbon turned with the forearm is ${want.toArray()}`;
        if (!near(v.sk[i], v.st[i], 1e-4)) return `at 90° vertex ${i} shows at ${v.sk[i].toArray()} but its own frame puts it at ${v.st[i].toArray()}: turned twice`;
      }
      return true;
    } finally { swing(0); setBend('rArm', 0); }
  });

  // ---- the face follows blink, talk and expressions ----
  // The face logic is called directly with a composed face state (no waiting for rendered frames).
  const faceF = o => ({ eyeA: 1, eyeB: 1, mouth: 0, pitch: 0, roll: 0, face: 'none', fx: { blush: false, tears: false, sweat: false, anger: false, earsDown: false }, ...o });
  const applyFace = (F, cc = C.figura.cc) => C.applyCubeCastFace(cc, F, F.mouth > .2 ? 1 : 0);
  const kidsOf = g => C.figura.parts.filter(p => p.parentPart === g);
  const shownNames = g => [...new Set(kidsOf(g).filter(p => p.group.visible).map(p => p.name))].sort().join('+'); // what is on show inside an eye / the mouth
  const eyeShown = side => shownNames(C.figura.cc.eyes[side].group), mouthShown = () => shownNames(C.figura.cc.mouth.group);
  const OPEN_EYE = 'EyeBack+Pupil';
  const dropCubes = (json, names) => { // cubes are plain uuid strings in the outliner
    const gone = new Set(json.elements.filter(e => names.includes(e.name)).map(e => e.uuid));
    const strip = nodes => { for (let i = nodes.length - 1; i >= 0; i--) { if (typeof nodes[i] === 'string') { if (gone.has(nodes[i])) nodes.splice(i, 1); } else strip(nodes[i].children || []); } };
    strip(json.outliner); json.elements = json.elements.filter(e => !gone.has(e.uuid));
  };
  const copyCubes = (json, groupName, cubeName, extra) => { // makes `extra` more cubes named cubeName inside every group called groupName
    let k = 0;
    walk(json.outliner, g => { if (g.name !== groupName) return;
      for (const id of [...g.children]) { const el = json.elements.find(e => e.uuid === id); if (el?.name !== cubeName) continue;
        for (let i = 0; i < extra; i++) { const c = { ...JSON.parse(JSON.stringify(el)), uuid: `copy-${groupName}-${cubeName}-${k++}` }; json.elements.push(c); g.children.push(c.uuid); } } });
  };
  const loadTemplate = async edit => { await removeModel(); const j = await template(); if (edit) edit(j); await loadJson(j); return C.figura?.cc ? true : 'not recognised as a CubeCast model'; };

  await check('blinkShowsClosed', async () => {
    const ok = await loadTemplate(); if (ok !== true) return ok;
    applyFace(faceF({ eyeA: 0, eyeB: 1 })); // eyeA is the screen-left eye = the character's right eye
    if (eyeShown('right') !== 'EyeClosed') return 'right eye shows ' + eyeShown('right');
    if (eyeShown('left') !== OPEN_EYE) return 'left eye shows ' + eyeShown('left');
    applyFace(faceF({ eyeA: 1, eyeB: 0 }));
    if (eyeShown('left') !== 'EyeClosed' || eyeShown('right') !== OPEN_EYE) return `after the other wink: right ${eyeShown('right')}, left ${eyeShown('left')}`;
    applyFace(faceF());
    return (eyeShown('right') === OPEN_EYE && eyeShown('left') === OPEN_EYE) || `eyes open show ${eyeShown('right')} / ${eyeShown('left')}`;
  });

  await check('halfClosedUsesEyeHalf', () => {
    applyFace(faceF({ eyeA: .3, eyeB: .3 }));
    return (eyeShown('right') === 'EyeHalf' && eyeShown('left') === 'EyeHalf') || `half closed shows ${eyeShown('right')} / ${eyeShown('left')}`;
  });

  // optional lash layers drawn in front of the pupil: the pupil stays on show (and keeps following the eyes) under a lowered lid
  await check('lashLayers', async () => {
    const addLashes = names => j => { // a copy of every EyeBack under each lash name
      walk(j.outliner, g => { if (!/^Eye(Right|Left)$/.test(g.name)) return; const back = j.elements.find(e => e.name === 'EyeBack' && g.children.includes(e.uuid));
        for (const name of names) { const c = { ...JSON.parse(JSON.stringify(back)), name, uuid: `lash-${g.name}-${name}` }; j.elements.push(c); g.children.push(c.uuid); } });
    };
    const shows = o => { applyFace(faceF(o)); return eyeShown('right'); };
    let ok = await loadTemplate(addLashes(['EyeLash', 'EyeLashHalf', 'EyeLashSad'])); if (ok !== true) return ok;
    const all = [shows({}), shows({ eyeA: .4 }), shows({ face: 'sad' }), shows({ eyeA: 0 }), shows({ face: 'smile' })].join(' | ');
    if (all !== 'EyeBack+EyeLash+Pupil | EyeBack+EyeLashHalf+Pupil | EyeBack+EyeLashSad+Pupil | EyeClosed | EyeHappy') return all;
    ok = await loadTemplate(addLashes(['EyeLash'])); if (ok !== true) return ok;
    const only = [shows({}), shows({ eyeA: .4 }), shows({ face: 'sad' })].join(' | ');
    await loadTemplate();
    return only === 'EyeBack+EyeLash+Pupil | EyeHalf | EyeSad' || 'only EyeLash: ' + only;
  });

  await check('talkShowsOpen', () => {
    applyFace(faceF({ mouth: 0 }));
    if (mouthShown() !== 'MouthClosed') return 'quiet mouth shows ' + mouthShown();
    applyFace(faceF({ mouth: .6 }));
    return mouthShown() === 'MouthOpen' || 'talking mouth shows ' + mouthShown();
  });

  await check('smallOpenUsesOpenSmall', () => {
    applyFace(faceF({ mouth: .3 }));
    if (mouthShown() !== 'MouthOpenSmall') return 'just over the threshold shows ' + mouthShown();
    applyFace(faceF({ mouth: .15 }));
    return mouthShown() === 'MouthClosed' || 'just under the threshold shows ' + mouthShown();
  });

  await check('happyExpression', () => {
    C.doAction('clearExpr'); C.triggerExpr('e4', 'down'); // Happy
    const F = C.composeFace(performance.now());
    if (F.face !== 'smile') return 'Happy composes face ' + F.face;
    applyFace(F);
    if (eyeShown('right') !== 'EyeHappy' || eyeShown('left') !== 'EyeHappy') return `Happy eyes: ${eyeShown('right')} / ${eyeShown('left')}`;
    if (mouthShown() !== 'MouthOpen') return 'Happy keeps its open mouth, shows ' + mouthShown(); // the built-in Happy opens the mouth
    const cc = C.figura.cc;
    if (!cc.effects.blush.group.visible) return 'Blush hidden';
    if (cc.effects.tears.group.visible || cc.effects.sweat.group.visible || cc.effects.anger.group.visible) return 'other effects visible';
    applyFace({ ...F, mouth: 0 });
    C.doAction('clearExpr');
    return mouthShown() === 'MouthSmile' || 'not talking, Happy shows ' + mouthShown();
  });

  await check('otherFacesPickTheirParts', () => {
    const cases = [['sad', 'EyeSad', 'MouthSad'], ['angry', OPEN_EYE, 'MouthAngry'], ['surprised', OPEN_EYE, 'MouthSurprised']];
    for (const [face, eye, mouth] of cases) {
      applyFace(faceF({ face }));
      if (eyeShown('right') !== eye || eyeShown('left') !== eye) return `${face}: eyes ${eyeShown('right')} / ${eyeShown('left')}, want ${eye}`;
      if (mouthShown() !== mouth) return `${face}: mouth ${mouthShown()}, want ${mouth}`;
    }
    applyFace(faceF({ face: 'sad', mouth: .6 }));
    return mouthShown() === 'MouthOpen' || 'talking while sad shows ' + mouthShown();
  });

  await check('builtInExpressionsHaveFaces', () => {
    const want = { e4: 'smile', e8: 'sad', e7: 'angry', e6: 'surprised', e1: 'none', e5: 'none' };
    const got = Object.fromEntries(Object.keys(want).map(id => [id, S.expressions.find(e => e.id === id)?.face]));
    return JSON.stringify(got) === JSON.stringify(want) || JSON.stringify(got);
  });

  await check('fallbacksNeverBlank', async () => {
    const ok = await loadTemplate(j => dropCubes(j, ['EyeHappy', 'EyeHalf', 'MouthSmile', 'MouthOpenSmall', 'MouthAngry', 'MouthSad', 'MouthSurprised', 'EyeSad'])); if (ok !== true) return ok;
    const cc = C.figura.cc; if (cc.eyes.right.happy || cc.mouth.smile || cc.mouth.openSmall) return 'the dropped parts are still found';
    applyFace(faceF({ face: 'smile' }));
    if (eyeShown('right') !== OPEN_EYE || eyeShown('left') !== OPEN_EYE) return `Happy without EyeHappy/EyeHalf: ${eyeShown('right')} / ${eyeShown('left')}`;
    if (mouthShown() !== 'MouthClosed') return 'Happy without MouthSmile shows ' + mouthShown();
    const eyeOk = new Set([OPEN_EYE, 'EyeClosed']), mouthOk = new Set(['MouthClosed', 'MouthOpen']);
    for (const face of ['none', 'smile', 'sad', 'angry', 'surprised']) for (const v of [0, .3, .45, .7, 1]) for (const m of [0, .1, .3, .6, 1]) {
      applyFace(faceF({ face, eyeA: v, eyeB: 1 - v, mouth: m }));
      for (const side of ['right', 'left']) if (!eyeOk.has(eyeShown(side))) return `${face} eye ${v}: ${side} eye shows "${eyeShown(side)}"`;
      if (!mouthOk.has(mouthShown())) return `${face} mouth ${m}: shows "${mouthShown()}"`;
    }
    applyFace(faceF({ face: 'surprised' }));
    if (mouthShown() !== 'MouthOpen') return 'Surprised without MouthSurprised shows ' + mouthShown();
    applyFace(faceF({ eyeA: .3 }));
    return eyeShown('right') === 'EyeClosed' || 'more than half closed and no EyeHalf shows ' + eyeShown('right');
  });

  await check('everyPartFollowsSeveralCubes', async () => {
    const ok = await loadTemplate(j => { copyCubes(j, 'EyeRight', 'Pupil', 2); copyCubes(j, 'Mouth', 'MouthOpen', 1); }); if (ok !== true) return ok;
    const cc = C.figura.cc, pupils = kidsOf(cc.eyes.right.group).filter(p => p.name === 'Pupil'), opens = kidsOf(cc.mouth.group).filter(p => p.name === 'MouthOpen');
    if (pupils.length !== 3 || opens.length !== 2) return `found ${pupils.length} Pupil, ${opens.length} MouthOpen cubes`;
    applyFace(faceF({ eyeA: 0, mouth: .6 }));
    if (pupils.some(p => p.group.visible)) return 'a Pupil cube is still visible while the eye is closed';
    if (opens.some(p => !p.group.visible)) return 'a MouthOpen cube is hidden while talking';
    applyFace(faceF({ eyeA: 1, mouth: 0 }));
    if (pupils.some(p => !p.group.visible)) return 'a Pupil cube is hidden while the eye is open';
    return opens.every(p => !p.group.visible) || 'a MouthOpen cube is visible while the mouth is closed';
  });

  await check('effectsUseModelGroups', async () => {
    const ok = await loadTemplate(); if (ok !== true) return ok;
    const cc = C.figura.cc, fx = { blush: true, tears: true, sweat: true, anger: true, earsDown: false };
    applyFace(faceF({ fx: { ...fx, blush: false, sweat: false, anger: false } }));
    const vis = k => cc.effects[k].group.visible;
    if (!vis('tears') || vis('blush') || vis('sweat') || vis('anger')) return `Tears on: tears ${vis('tears')}, blush ${vis('blush')}, sweat ${vis('sweat')}, anger ${vis('anger')}`;
    const app = C.appEffects(fx);
    if (app.blush || app.tears || app.sweat || app.anger) return 'built-in effects still drawn: ' + JSON.stringify(app);
    if (app.earsDown !== false) return 'appEffects lost earsDown';
    // a model without a Tears group keeps the app's own tears (and the other effects, which it does have, are the model's)
    const ok2 = await loadTemplate(j => { drop(j, 'Tears'); drop(j, 'Anger'); }); if (ok2 !== true) return ok2;
    const app2 = C.appEffects(fx);
    return (app2.tears && app2.anger && !app2.blush && !app2.sweat) || 'without Tears/Anger groups the app draws: ' + JSON.stringify(app2);
  });

  await check('plainFiguraModelFaceUntouched', async () => {
    await removeModel();
    const j = await template(); rename(j, 'Mouth', 'Jaw'); S.figuraMode = 'combine'; await loadJson(j);
    if (C.figura.cc) return 'recognised as CubeCast';
    const before = C.figura.parts.map(p => p.group.visible).join();
    C.applyCubeCastFace(null, faceF({ eyeA: 0 }), 0); // not a CubeCast model: nothing to do
    return C.figura.parts.map(p => p.group.visible).join() === before || 'visibility changed on a plain Figura model';
  });

  await check('faceShapeEditor', async () => {
    const sel = $('#exFace'); if (!sel) return 'no #exFace select';
    if ([...sel.options].map(o => o.value).join() !== 'none,smile,sad,angry,surprised') return 'options: ' + [...sel.options].map(o => o.value).join();
    const html = await (await fetch('index.html', { cache: 'no-store' })).text();
    return (/"Face shape": "[^"]*[\u0E00-\u0E7F]/.test(html) && /"Smile": "[^"]*[\u0E00-\u0E7F]/.test(html)) || 'no Thai entries for Face shape / Smile';
  });

  // the face really changes through the app's own frame loop (needs the tab in front: a background tab throttles frames)
  await check('happyThroughFrames', async () => {
    const ok = await loadTemplate(); if (ok !== true) return ok;
    // Happy is a 1.5 s "once" expression: look at the eyes on each rendered frame until they show it (or it has run out)
    const waitHappy = () => new Promise(res => { let k = 0; const t0 = performance.now(), f = () => { k++; if (eyeShown('right') === 'EyeHappy' && eyeShown('left') === 'EyeHappy') res({ ok: true }); else if (performance.now() - t0 > 1300) res({ ok: false, frames: k }); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    C.doAction('clearExpr'); C.triggerExpr('e4', 'down'); // Happy
    try {
      const r = await waitHappy();
      return r.ok || `the eyes never showed EyeHappy in the ${r.frames} frames that ran in 1.3 s (${eyeShown('right')} / ${eyeShown('left')}); if that is only a few frames the tab is in the background: bring it to the front and run again`;
    } finally { C.doAction('clearExpr'); }
  });

  // ---- items: Item<Name> groups start hidden, a checkbox shows them, an item inside a limb bends with it ----
  const itemBox = norm => $(`#figItems input[data-cc-item="${norm}"]`);
  await check('itemsHiddenAtStart', async () => {
    S.ccItems = {}; const ok = await loadTemplate(); if (ok !== true) return ok;
    const hat = C.figura.cc.items.find(p => p.name === 'ItemHat'); if (!hat) return 'no ItemHat in cc.items';
    if (hat.group.visible) return 'ItemHat is visible right after load';
    return !!itemBox('itemhat') && !itemBox('itemhat').checked || 'no unticked ItemHat checkbox in the 3D model tab';
  });

  await check('itemToggle', async () => {
    S.ccItems = {}; const ok = await loadTemplate(); if (ok !== true) return ok;
    const hat = () => C.figura.cc.items.find(p => p.name === 'ItemHat').group, box = itemBox('itemhat');
    if (!box) return 'no ItemHat checkbox';
    box.click(); await wait(400); // saving is debounced
    if (!hat().visible) return 'ticking the checkbox did not show ItemHat';
    if (S.ccItems.itemhat !== true) return 'state.ccItems = ' + JSON.stringify(S.ccItems);
    if ($$('#figItems input').length !== 1) return `${$$('#figItems input').length} item checkboxes, expected 1 (a group inside an item follows it, it is not an item of its own)`;
    const inner = C.figura.parts.find(p => p.name === 'ItemHatCube');
    if (inner && !inner.group.visible) return 'ItemHatCube (inside ItemHat) is still hidden when ItemHat is shown';
    if (JSON.parse(localStorage.getItem('cubecast.v1') || '{}').ccItems?.itemhat !== true) return 'not saved to localStorage';
    $('#figuraMode').dispatchEvent(new Event('change')); // any UI change re-attaches the model: the item stays shown
    if (!hat().visible) return 'ItemHat hidden again by a UI change';
    await loadTemplate(); // loading again (as after a reload) keeps it shown
    if (!C.figura.cc.items.find(p => p.name === 'ItemHat').group.visible) return 'ItemHat hidden after loading the model again';
    itemBox('itemhat').click(); await wait(100);
    return !C.figura.cc.items.find(p => p.name === 'ItemHat').group.visible || 'unticking did not hide ItemHat';
  });

  await check('itemInArmBends', async () => {
    S.ccItems = { itemcuff: true };
    const j = await template();
    const uv = { north: { uv: [44, 20, 48, 26], texture: 0 }, east: { uv: [40, 20, 44, 26], texture: 0 }, south: { uv: [52, 20, 56, 26], texture: 0 }, west: { uv: [48, 20, 52, 26], texture: 0 }, up: { uv: [48, 20, 44, 16], texture: 0 }, down: { uv: [52, 16, 48, 20], texture: 0 } };
    j.elements.push({ name: 'CuffBand', type: 'cube', uuid: 'item-cuff-band', from: [4, 15, -2], to: [8, 21, 2], origin: [6, 18, 0], rotation: [0, 0, 0], faces: uv });
    armChildren(j, n => n.children.push({ name: 'ItemCuff', uuid: 'item-cuff-group', origin: [6, 18, 0], rotation: [0, 0, 0], children: ['item-cuff-band'] }));
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    const cuff = C.figura.cc.items.find(p => p.name === 'ItemCuff'); if (!cuff) return 'no ItemCuff in cc.items';
    if (!cuff.group.visible) return 'ticked item is hidden';
    if (limbMeshes('rArm').length !== 3) return `${limbMeshes('rArm').length} meshes in RightArm, expected 3 (arm, outer, cuff)`;
    setBend('rArm', 0); const before = limbVerts('rArm'); setBend('rArm', 90); const after = limbVerts('rArm'); setBend('rArm', 0);
    const buckets = new Map();
    before.forEach((v, k) => v.st.forEach((p, i) => { const key = p.toArray().map(x => Math.round(x * 1e4)).join(); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push([k, i]); }));
    let crossMesh = 0, worst = 0;
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const [k0, i0] = list[0], p0 = after[k0].sk[i0];
      for (const [k, i] of list.slice(1)) { if (k !== k0) crossMesh++; worst = Math.max(worst, p0.distanceTo(after[k].sk[i])); }
    }
    if (!crossMesh) return 'no vertices shared between the item and the arm: the check proves nothing';
    if (worst >= 1e-3) return `vertices that touched before bending are ${worst.toFixed(4)} apart at 90°`;
    const low = before[2].st.reduce((b, p, i) => p.y < before[2].st[b].y ? i : b, 0);
    return after[2].sk[low].z < before[2].st[low].z - 1 || `item did not bend: z ${before[2].st[low].z} → ${after[2].sk[low].z}`;
  });

  // ---- review fixes: built-in effects on a model, the mode after a CubeCast model, fallbacks for EyeClosed / MouthOpen ----
  const frames = n => new Promise(res => { let k = 0; const f = () => ++k >= n ? res() : requestAnimationFrame(f); requestAnimationFrame(f); });
  const chainVisible = o => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  // visible meshes of the avatar's head that are not part of the loaded model or the skin, with their world boxes
  // boxes in the HEAD's own frame (x right, y up, z out of the face), so a turning or nodding head can't
  // make a sticker that sits correctly on the face measure as "behind" it
  const headBox = obj => {
    C.avatar.root.updateMatrixWorld(true);
    const inv = C.avatar.head.matrixWorld.clone().invert(), box = new THREE.Box3(), m = new THREE.Matrix4();
    obj.traverse(o => { if (!o.isMesh || !o.geometry) return; o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); });
    return box;
  };
  const stickersOnHead = pred => { const a = []; C.avatar.head.traverse(o => { if (o.isMesh && !o.userData.skinMesh && chainVisible(o) && pred(o.material.color)) { let inModel = false; for (let n = o; n; n = n.parent) if (n === C.figura.root) inModel = true; if (!inModel) a.push(headBox(o)); } }); return a; };
  const isPink = c => c.getHex() === 0xff6b8a, isTear = c => c.getHex() === 0x79c6ff; // the colours the app's blush and tears have always had
  const eyeBox = side => headBox(C.figura.cc.eyes[side].group.group);
  const inFrontBelow = (boxes, what) => {
    if (boxes.length < 2) return `${boxes.length} visible ${what} sticker(s): expected one per eye`;
    for (const side of ['right', 'left']) {
      const eb = eyeBox(side), cx = (eb.min.x + eb.max.x) / 2, half = (eb.max.x - eb.min.x);
      const mine = boxes.filter(b => Math.abs((b.min.x + b.max.x) / 2 - cx) < half + 1.5);
      if (!mine.length) return `no ${what} sticker near the ${side} eye (x ${cx.toFixed(2)})`;
      if (!mine.some(b => b.max.z >= eb.max.z - .05)) return `${what} near the ${side} eye is behind the model's face (z ${mine[0].max.z.toFixed(2)} vs eye front ${eb.max.z.toFixed(2)})`;
      if (!mine.some(b => (b.min.y + b.max.y) / 2 < eb.max.y)) return `${what} near the ${side} eye is not below the top of the eye`;
    }
    return true;
  };
  await check('blushAndTearsVisibleOnModel', async () => {
    const ok = await loadTemplate(j => { drop(j, 'Blush'); drop(j, 'Tears'); }); if (ok !== true) return ok;
    if (S.figuraMode !== 'replace') return 'mode is ' + S.figuraMode;
    if (!skinBoxes().every(o => !o.visible)) return 'skin boxes visible: the skin texture would show the effect, the check proves nothing';
    try {
      C.doAction('clearExpr'); C.triggerExpr('e5', 'down'); await frames(6); // Shy: blush + sweat
      const r1 = inFrontBelow(stickersOnHead(isPink), 'blush'); if (r1 !== true) return 'Shy: ' + r1;
      C.doAction('clearExpr'); await frames(4);
      if (stickersOnHead(isPink).length) return 'blush still visible after the expression ended';
      C.triggerExpr('e8', 'down'); await frames(6); // Sad: tears
      const r2 = inFrontBelow(stickersOnHead(isTear), 'tears'); if (r2 !== true) return 'Sad: ' + r2;
      C.doAction('clearExpr'); await frames(4);
      return !stickersOnHead(isTear).length || 'tears still visible after the expression ended';
    } finally { C.doAction('clearExpr'); }
  });

  await check('stickerStaysOnFaceWhenHeadNods', async () => {
    // the same blush, with the head straight and nodded down: it must sit the same distance in front of the eye
    const ok = await loadTemplate(j => { drop(j, 'Blush'); }); if (ok !== true) return ok;
    const keep = { track: S.trackMode, ex: S.expressions }; S.trackMode = 'off';
    const gap = async pitch => {
      S.expressions = [{ ...S.expressions[0], id: 'tstBlush', name: 'tst', eyeA: 'track', eyeB: 'track', mouth: 'track', blush: true, tears: false, sweat: false, anger: false, pitch, roll: 0, mode: 'toggle', face: 'none', key: '' }];
      C.doAction('clearExpr'); C.triggerExpr('tstBlush', 'down'); await frames(40);
      const b = stickersOnHead(isPink); if (b.length < 2) return null;
      return Math.min(...b.map(x => x.min.z)) - eyeBox('right').max.z;
    };
    try {
      const flat = await gap(0), nod = await gap(.4);
      if (flat === null || nod === null) return 'blush stickers not visible';
      return Math.abs(flat - nod) < .05 || `blush sits ${flat.toFixed(2)} in front of the eye with the head straight but ${nod.toFixed(2)} when it nods`;
    } finally { C.doAction('clearExpr'); S.expressions = keep.ex; S.trackMode = keep.track; }
  });

  await check('modeComesBackAfterCubeCast', async () => {
    const flipDropdown = v => { const sel = $('#figuraMode'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); };
    await removeModel(); S.figuraMode = 'combine'; delete S.figuraModeBeforeCC;
    let ok = await loadTemplate(); if (ok !== true) return ok;
    if (S.figuraMode !== 'replace') return 'CubeCast model did not set replace: ' + S.figuraMode;
    await removeModel();
    if (S.figuraMode !== 'combine') return 'after removing the CubeCast model the mode is ' + S.figuraMode + ', was combine';
    // CubeCast model, then straight to a plain Figura model (no remove in between)
    ok = await loadTemplate(); if (ok !== true) return ok;
    const j = await template(); rename(j, 'Mouth', 'Jaw'); await loadJson(j);
    if (C.figura.cc) return 'edited model is still CubeCast';
    if (S.figuraMode !== 'combine') return 'plain Figura model after a CubeCast one: mode ' + S.figuraMode;
    if (!skinBoxes().some(o => o.visible)) return 'skin boxes hidden for the plain Figura model';
    // two CubeCast models in a row still remember the first mode
    await removeModel(); S.figuraMode = 'off'; delete S.figuraModeBeforeCC;
    ok = await loadTemplate(); if (ok !== true) return ok;
    ok = await loadTemplate(); if (ok !== true) return ok;
    await removeModel();
    if (S.figuraMode !== 'off') return 'two CubeCast loads lost the first mode: ' + S.figuraMode;
    // the user's own choice in the dropdown wins
    ok = await loadTemplate(); if (ok !== true) return ok;
    flipDropdown('combine'); await removeModel();
    if (S.figuraMode !== 'combine') return 'user chose combine, removal changed it to ' + S.figuraMode;
    S.figuraMode = 'combine'; delete S.figuraModeBeforeCC;
    return true;
  });

  await check('missingEyeClosedKeepsOpenEye', async () => {
    const ok = await loadTemplate(j => dropCubes(j, ['EyeClosed'])); if (ok !== true) return ok;
    if (C.figura.cc.eyes.right.closed) return 'EyeClosed still found';
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [.9, .9], [1, 1]]) for (const face of ["none", "smile", "sad"]) {
      applyFace(faceF({ eyeA: a, eyeB: b, face }));
      for (const side of ['right', 'left']) {
        const shownNow = eyeShown(side);
        if (!shownNow) return `${face} eyes ${a}/${b}: ${side} eye shows nothing`;
        if (face === 'none' && shownNow !== OPEN_EYE) return `eyes ${a}/${b}: ${side} eye shows "${shownNow}", expected the open eye ${OPEN_EYE}`;
      }
    }
    // toast says what is used instead
    const txt = $('#toast').textContent;
    return (/EyeClosed/.test(txt) && /instead/i.test(txt)) || 'toast: ' + txt;
  });

  await check('missingMouthOpenKeepsMouth', async () => {
    let ok = await loadTemplate(j => dropCubes(j, ['MouthOpen', 'MouthOpenSmall'])); if (ok !== true) return ok;
    const txt = $('#toast').textContent;
    if (!/MouthOpen/.test(txt) || !/instead/i.test(txt)) return 'toast: ' + txt;
    for (const m of [0, .3, .6, 1]) { applyFace(faceF({ mouth: m })); if (mouthShown() !== 'MouthClosed') return `talking ${m} without MouthOpen/MouthOpenSmall shows "${mouthShown()}"`; }
    ok = await loadTemplate(j => dropCubes(j, ['MouthOpen'])); if (ok !== true) return ok; // MouthOpenSmall is still there
    for (const m of [.3, .6, 1]) { applyFace(faceF({ mouth: m })); if (mouthShown() === '' || !/^MouthOpenSmall$|^MouthClosed$/.test(mouthShown())) return `talking ${m} without MouthOpen shows "${mouthShown()}"`; }
    applyFace(faceF({ mouth: 0 }));
    return mouthShown() === 'MouthClosed' || 'closed mouth shows ' + mouthShown();
  });

  await check('missingFallbackToastThai', async () => {
    S.lang = 'th';
    try {
      await removeModel(); const j = await template(); dropCubes(j, ['EyeClosed', 'MouthOpen']); await loadJson(j);
      const txt = $('#toast').textContent;
      return (/EyeClosed/.test(txt) && /MouthOpen/.test(txt) && !/instead|blinking|talking/i.test(txt) && (txt.match(/[\u0E00-\u0E7F]+/g) || []).join('').length > 40) || 'toast: ' + txt;
    } finally { S.lang = 'en'; }
  });

  S.ccItems = {};
  await removeModel();
  return out;
})()
