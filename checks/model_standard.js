// Page-side checks for the CubeCast model standard (recognition). Run in a browser on index.html (fresh load):
//   await (0, eval)(await (await fetch('checks/model_standard.js', {cache:'no-store'})).text())
// Loads examples/cubecast-template.bbmodel (and edited copies) through #figFiles and returns { name: true | 'why it failed' }.
// It removes any loaded model and sets English first. It changes saved settings: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const $ = s => document.querySelector(s);
  const shown = el => !!el && getComputedStyle(el).display !== 'none'; // the element's own display (its tab may be in the background)
  const skinBoxes = () => { const a = []; C.avatar.root.traverse(o => { if (o.userData.skinMesh) a.push(o); }); return a; };

  const removeModel = async () => { if (C.figura) { $('#btnFigRemove').click(); await wait(150); } };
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
    if (!/groups are missing: .*EyeLeft/.test(txt) || /instead|own face/i.test(txt)) return 'toast must only list the missing groups (no fallback promised): ' + txt;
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
        w.push(g.attributes.skinWeight ? g.attributes.skinWeight.getY(i) : NaN);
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
  const centre64 = C.figura?.cc?.bend ? bendCentre('rArm') : null;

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
    // the template re-saved at 2048: texture scaled up 32×, every uv scaled with it
    const j = await template(), K = 2048 / 64;
    const img = new Image(); img.src = j.textures[0].source; await img.decode();
    const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 2048, 2048);
    Object.assign(j.textures[0], { source: cv.toDataURL('image/png'), width: 2048, height: 2048, uv_width: 2048, uv_height: 2048 });
    j.resolution = { width: 2048, height: 2048 };
    for (const e of j.elements) for (const f of Object.values(e.faces || {})) {
      if (Array.isArray(f.uv)) f.uv = f.uv.map(v => v * K); else if (f.uv) for (const k in f.uv) f.uv[k] = f.uv[k].map(v => v * K);
    }
    await removeModel(); await loadJson(j);
    const r = rigged(); if (r !== true) return r;
    const z = blendZone('rArm');
    return Math.abs(z - zone64) < 1e-3 || `blend zone ${z.toFixed(4)} units at 2048, ${zone64.toFixed(4)} at 64`;
  });

  await removeModel();
  return out;
})()
