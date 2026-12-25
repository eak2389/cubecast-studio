// Page-side checks for roadmap item 6 (items and outfits). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/items_outfits.js', {cache:'no-store'})).text())
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE } = D, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), V = (...a) => new THREE.Vector3(...a);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const n1 = v => v.map(x => +x.toFixed(1)).join(', '), A = () => C.avatar;
  const give = async (sel, ...files) => { const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); const i = $(sel); i.files = dt.files; i.dispatchEvent(new Event('change')); await wait(700); };
  const box = id => { A().root.updateMatrixWorld(true); const b = new THREE.Box3(), n = D.itemNode(id); if (!n) return null; n.updateMatrixWorld(true); n.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); return b; };
  const item = id => S.items.find(x => x.id === id), put = async (id, on = true) => { if (!!item(id).on !== on) D.toggleItem(id); await wait(250); };
  const png = async (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return new File([await new Promise(r => c.toBlob(r))], 'pic.png', { type: 'image/png' }); };
  const cube = (name, from, to, group) => new File([JSON.stringify({ meta: { format_version: '4.10' }, resolution: { width: 16, height: 16 }, textures: [], elements: [{ uuid: 'c', name: 'c', type: 'cube', from, to, origin: [0, 0, 0], faces: Object.fromEntries(['north', 'east', 'south', 'west', 'up', 'down'].map(f => [f, { uv: [0, 0, 1, 1], texture: 0 }])) }], outliner: group ? [{ uuid: 'g', name: group, origin: [0, 0, 0], children: ['c'] }] : ['c'], textures: [{ uuid: 't', name: 't.png', source: solid }] })], name);
  const solid = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#d04040'; x.fillRect(0, 0, 16, 16); return c.toDataURL(); })();
  const template = async () => new File([await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text()], 'template.bbmodel');
  Object.assign(S, { lang: 'en', trackMode: 'off', fpsCap: 0 });
  const BUILT = ['headphones', 'glasses', 'cap', 'crown', 'mug', 'sword'];

  await check('builtInItems', async () => {
    if (S.items.map(i => i.id).join() !== BUILT.join() || S.items.some(i => i.on)) return JSON.stringify(S.items.map(i => [i.id, i.on]));
    const where = { headphones: [0, 28, 0, 7], glasses: [0, 28, 4, 4], cap: [0, 32, 1, 5], crown: [0, 33, 0, 4], mug: [-6, 12, 3, 5], sword: [-6, 14, 8, 8] };
    for (const id of BUILT) { await put(id); const b = box(id); if (!b) return id + ' is not there'; const c = b.getCenter(V()), [x, y, z, r] = where[id]; if (c.distanceTo(V(x, y, z)) > r) return `${id} at ${n1(c.toArray())}`; await put(id, false); if (D.itemNode(id)) return id + ' stays when off'; }
    return true;
  });
  await check('glassesSitOnTheEyes', async () => {
    await put('glasses'); const y = () => { const b = box('glasses'); return (b.min.y + b.max.y) / 2 - A().head.getWorldPosition(V()).y; }, map = S.faceMap.slice(), row = r => { S.faceMap = Array(64).fill(0); S.faceMap[r * 8 + 1] = 1; S.faceMap[r * 8 + 6] = 2; D.placeItems(); return wait(150); };
    await row(3); const high = y(); await row(5); const low = y(); S.faceMap = map; await put('glasses', false); return Math.abs(high - 4.6) < .4 && Math.abs(high - low - 2) < .1 || n1([high, low]);
  });
  await check('manyTonesNotFlat', async () => { await put('cap'); const g = []; D.itemNode('cap').traverse(o => o.isMesh && g.push(o)); const c = g[0].geometry.attributes.color, tones = new Set(); for (let i = 0; i < c.count; i++) tones.add([c.getX(i), c.getY(i), c.getZ(i)].map(v => v.toFixed(2)).join()); await put('cap', false); return tones.size >= 8 || tones.size + ' tones'; });
  await check('followsTheHead', async () => { await put('crown'); const a = box('crown').getCenter(V()); C.playGesture('iLook'); await wait(1300); const q = A().head.getWorldQuaternion(new THREE.Quaternion()), p = D.itemNode('crown').getWorldQuaternion(new THREE.Quaternion()); C.playGesture(null); await wait(400); return q.angleTo(p) < .02 && q.angleTo(new THREE.Quaternion()) > .3 && a.y > 30 || 'angle ' + q.angleTo(p).toFixed(2); });
  await check('hotkeyAndGlobalKey', async () => { item('cap').key = 'Shift+KeyK'; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', shiftKey: true, bubbles: true })); await wait(250); const on = item('cap').on; $('#btnGamingKeys').click(); C.globalKey('Ctrl+Alt+Shift+KeyK', 'down'); await wait(250); const off = !item('cap').on, k = item('cap').key; item('cap').key = ''; return on && off && k === 'Ctrl+Alt+Shift+KeyK' || JSON.stringify([on, off, k]); });
  await check('slidersMoveTurnSize', async () => {
    await put('crown'); const a = box('crown'), i = item('crown'); $('[data-itemsel="crown"]').click(); const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('#itX', 3); set('#itY', 2); set('#itSize', 2); await wait(200); const b = box('crown'), d = b.getCenter(V()).sub(a.getCenter(V())), k = b.getSize(V()).x / a.getSize(V()).x; const ok = Math.abs(d.x - 3) < .6 && Math.abs(k - 2) < .1; set('#itRY', 90); await wait(150); const r = i.rot[1]; $('#btnItemReset').click(); await wait(200); const c = box('crown').getCenter(V()).distanceTo(a.getCenter(V())); await put('crown', false);
    return ok && r === 90 && c < .4 && i.size === 1 || n1([...d.toArray(), k, r, c]);
  });
  await check('ownPngInTheHand', async () => {
    await give('#itemFiles', await png(16, 16, x => { x.fillStyle = '#7a4a20'; for (let i = 0; i < 6; i++) x.fillRect(i, 15 - i, 1, 1); x.fillStyle = '#60d0e0'; for (let i = 6; i < 15; i++) x.fillRect(i, 14 - i, 2, 2); })); const i = S.items.at(-1); if (!i || !i.id.startsWith('u') || !i.on) return JSON.stringify(i);
    const b = box(i.id), s = b.getSize(V()), c = b.getCenter(V()), hand = A().rArm.localToWorld(V(0, -9.5, 0)); return s.x < 2.2 && s.y > 8 && s.z > 8 && c.z > hand.z + 1 && b.distanceToPoint(hand) < 2.5 || n1([...s.toArray(), ...c.toArray()]);
  });
  await check('ownModelCentredAndFitted', async () => { await give('#itemFiles', cube('big.bbmodel', [100, 0, 100], [180, 40, 120])); const i = S.items.at(-1); i.slot = 'head'; D.placeItems(); await wait(300); const b = box(i.id), c = b.getCenter(V()), s = b.getSize(V()); return Math.abs(c.x) < .5 && Math.abs(c.z) < .5 && b.min.y > 30 && s.x <= 16.1 && s.x > 10 || n1([...c.toArray(), ...s.toArray()]); });
  await check('ownModelWornWhereDrawn', async () => { await give('#itemFiles', cube('horn.bbmodel', [2, 30, -5], [3, 36, -4], 'Head')); const i = S.items.at(-1), b = box(i.id), c = b.getCenter(V()); return i.slot === 'head' && Math.abs(c.x + 2.5) < .3 && Math.abs(c.y - 33) < .3 && Math.abs(c.z - 4.5) < .3 || i.slot + ' ' + n1(c.toArray()); }); // Blockbench faces north: turned to face the camera
  await check('refusesOtherFiles', async () => { const n = S.items.length; await give('#itemFiles', new File(['{'], 'x.bbmodel'), new File(['zz'], 'y.png'), new File(['hi'], 'z.txt')); return S.items.length === n || (S.items.length - n) + ' added'; });
  await check('skinAndRebuildKeepThem', async () => { await put('cap'); const l = $('#layerMode'), w = l.value; l.value = 'voxel'; l.dispatchEvent(new Event('input')); l.dispatchEvent(new Event('change')); await wait(400); const a = !!box('cap'); l.value = w; l.dispatchEvent(new Event('input')); l.dispatchEvent(new Event('change')); await wait(400); let n = 0; A().root.traverse(o => { if (o.userData.item === 'cap') n++; }); await put('cap', false); return a && n === 1 || a + ' / ' + n; });

  // outfits
  const skinOf = async color => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 64, 64); return c.toDataURL(); };
  const wearing = () => { const c = document.createElement('canvas'); return S.skin; };
  const red = await skinOf('#c03030'), blue = await skinOf('#3050c0');
  await check('saveAndChangeOutfits', async () => {
    await D.setSkin(red); await put('crown'); S.ears = 'cat'; $('#btnSaveOutfit').click(); await wait(400); await D.setSkin(blue); await put('crown', false); await put('mug'); S.ears = 'none'; await give('#figFiles', await template()); await wait(900); $('#btnSaveOutfit').click(); await wait(400);
    if (S.outfits.length !== 2) return S.outfits.length + ' outfits'; await D.wear(S.outfits[0].id); const a = [S.skin === red, !C.figura, item('crown').on, !item('mug').on, S.ears === 'cat', $('#ears').value === 'cat', S.figuraMode !== 'replace'];
    await D.wear(S.outfits[1].id); await wait(200); const b = [S.skin === blue, !!C.figura?.cc, !item('crown').on, item('mug').on, S.ears === 'none', S.figuraMode === 'replace']; return [...a, ...b].every(Boolean) || JSON.stringify([a, b]);
  });
  await check('lastOneWins', async () => { const [a, b] = S.outfits; D.wear(b.id); D.wear(a.id); D.wear(b.id); await D.wear(a.id); await wait(1200); return S.skin === red && !C.figura && item('crown').on || [S.skin === red, !C.figura, item('crown').on].join(); });
  await check('outfitHotkey', async () => { const o = S.outfits[1]; o.key = 'Ctrl+Alt+KeyO'; C.globalKey(o.key, 'down'); await wait(1500); const ok = S.skin === blue && !!C.figura; o.key = ''; return ok || 'not changed'; });
  await check('handItemFollowsTheElbow', async () => {
    await put('sword'); const lower = C.figura.cc.bend.rArm.lower, rel = () => { A().root.updateMatrixWorld(true); D.itemNode('sword').updateMatrixWorld(true); return lower.matrixWorld.clone().invert().multiply(D.itemNode('sword').matrixWorld); };
    const a = rel(); C.playGesture('gWave'); await wait(700); const deg = C.figura.cc.bend.rArm.deg, b = rel(); C.playGesture(null); await wait(400); await put('sword', false); const off = Math.max(...a.elements.map((v, i) => Math.abs(v - b.elements[i]))); return deg > 5 && off < .05 || 'elbow ' + deg.toFixed(0) + ', off ' + off.toFixed(2);
  });
  await check('modelItemHotkeys', async () => { const el = $('#figItems [data-cckey]'); if (!el) return 'no key button'; const name = el.dataset.cckey; S.ccKeys = [{ name, key: 'Ctrl+Alt+KeyI' }]; const was = !!S.ccItems[name]; C.globalKey('Ctrl+Alt+KeyI', 'down'); await wait(200); const now = !!S.ccItems[name]; C.globalKey('Ctrl+Alt+KeyI', 'down'); S.ccKeys = []; return now === !was || was + ' -> ' + now; });
  await check('survivesAReload', async () => { await D.saveNow(); const ids = [...S.items.filter(i => i.id.startsWith('u')).map(i => i.id), ...S.outfits.map(o => o.id)]; for (const id of ids) if (!await D.storedAsset(id)) return id + ' is not stored'; return ids.length === 5 || ids.length + ' files'; });
  await check('avatarFileWithTheirFiles', async () => {
    const d = JSON.parse(JSON.stringify(D.avatarData())), n = D.readAvatarData(d); if (!n || n.items.length !== S.items.length || n.outfits.length !== 2 || Object.keys(n.assets).length !== 5) return JSON.stringify([n?.items?.length, n?.outfits?.length, Object.keys(n?.assets || {}).length]);
    const id = S.items.at(-1).id, bad = D.readAvatarData({ ...d, items: [3, { id: 'cap' }, { ...S.items[0], pos: ['x'], size: 'big', slot: 'nose' }], outfits: [{ id: 'uq', name: 5 }], assets: { [id]: { type: 'png', data: 'javascript:1' }, '__proto__x y': { type: 'png', data: 'data:image/png;base64,AA' } } });
    return bad.items.every(i => typeof i.name === 'string' && i.pos.length === 3 && i.pos.every(Number.isFinite) && Number.isFinite(i.size) && ['head', 'face', 'body', 'back', 'rHand', 'lHand'].includes(i.slot)) && bad.outfits.length === 0 && !Object.keys(bad.assets).length || JSON.stringify([bad.items, bad.outfits, bad.assets]);
  });
  await check('missingFileSaysSo', async () => { S.items.push({ id: 'ugone', name: 'Gone', key: '', on: false, slot: 'head', pos: [0, 0, 0], rot: [0, 0, 0], size: 1 }); $('#toast').textContent = ''; D.toggleItem('ugone'); await wait(200); const ok = /Gone/.test($('#toast').textContent); S.items.pop(); return ok || $('#toast').textContent; });
  await check('deleteThem', async () => { const own = S.items.filter(i => i.id.startsWith('u')).map(i => i.id), fits = S.outfits.map(o => o.id); for (const id of own) { $(`[data-itemsel="${id}"]`).click(); $('#btnItemDel').click(); await wait(50); } for (const id of fits) { $(`[data-outfitdel="${id}"]`).click(); await wait(50); } await wait(200); for (const id of [...own, ...fits]) if (await D.storedAsset(id)) return id + ' is still stored'; return S.items.length === 6 && !S.outfits.length || S.items.length + ' / ' + S.outfits.length; });
  await check('panelInThai', () => { const texts = [...$('#tab-items').querySelectorAll('h3,label,button,.hint,option')].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue.replace(/\s+/g, ' ').trim())).filter(x => /[a-z]{2}/i.test(x)), missing = [...new Set(texts)].filter(x => !D.TH[x]); return texts.length > 20 && !missing.length || JSON.stringify(missing); });
  return out;
})()
