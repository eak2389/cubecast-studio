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

  await removeModel();
  return out;
})()
