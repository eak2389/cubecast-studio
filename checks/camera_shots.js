// Page-side checks for roadmap item 3.2 (camera shots on hotkeys). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/camera_shots.js', {cache:'no-store'})).text())
// Returns { name: true | 'why it failed' }. It changes saved settings: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE, camera, controls } = D, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const n1 = v => v.map(x => +x.toFixed(1)).join(', '), pos = () => camera.position.toArray();
  const FACE = [0, 29, 26], BUST = [0, 26, 52], FULL = [0, 19, 78], BEHIND = { pos: [3, 26, -50], target: [0, 23.5, 0] };
  const near = (p, by = .1) => camera.position.distanceTo(new THREE.Vector3(...p)) < by;
  const at = async (p, by) => { await wait(60); return near(p, by) || 'camera at ' + n1(pos()) + ', not ' + n1(p); };
  const act = a => C.doAction(a), menu = f => $(`[data-frame="${f}"]`).click();
  const flat = () => Math.hypot(camera.position.x, camera.position.z);
  const watch = async (ms, fn) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { await frame(); fn(performance.now() - t0); } };
  const wheel = () => D.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
  const ACTIONS = ['viewFace', 'viewBust', 'viewFull', 'shot1', 'shot2', 'shot3', 'turnAround'];
  Object.assign(S, { lang: 'en', trackMode: 'off', shots: [null, null, null], glideTime: 0 });
  const home = async f => { S.glideTime = 0; menu(f); await wait(60); S.glideTime = .4; };

  await check('hotkeysInTheTable', () => {
    const k = D.DEFAULTS.hotkeys, want = ['Shift+Digit1', 'Shift+Digit2', 'Shift+Digit3', 'Shift+Digit4', 'Shift+Digit5', 'Shift+Digit6', 'Shift+KeyR'];
    if (ACTIONS.some((a, i) => k[a] !== want[i])) return JSON.stringify(ACTIONS.map(a => k[a]));
    const names = [...document.querySelectorAll('#hkTable tr')].filter(tr => ACTIONS.includes(tr.querySelector('[data-hk]').dataset.hk)).map(tr => tr.cells[0].textContent);
    return names.length === 7 && names.every(n => D.TH[n]) || 'names: ' + names;
  });
  await check('glidesInTheSetTime', async () => {
    await home('bust'); S.glideTime = .8; let last = camera.position.clone(), biggest = 0, there = 0, half = 0; act('viewFace');
    await watch(1200, ms => { biggest = Math.max(biggest, camera.position.distanceTo(last)); last.copy(camera.position); if (!there && near(FACE, .02)) there = ms; if (ms < 420) half = camera.position.z; });
    if (!(there > 650 && there < 950)) return 'arrived after ' + Math.round(there) + ' ms at ' + n1(pos());
    return biggest < 4 && half < 45 && half > 32 || 'biggest step ' + biggest.toFixed(1) + ', half-way z ' + half.toFixed(1);
  });
  await check('sameTimeAt30Fps', async () => { await home('bust'); S.fpsCap = 30; S.glideTime = .8; act('viewFull'); await wait(550); const early = near(FULL, .5); await wait(350); const ok = near(FULL, .05); S.fpsCap = 0; return !early && ok || 'early ' + early + ', then at ' + n1(pos()); });
  await check('sameKeyGoesBack', async () => {
    await home('full'); act('viewFace'); await wait(500); let r = await at(FACE); if (r !== true) return r;
    act('viewFace'); await wait(500); r = await at(FULL); if (r !== true) return 'second press: ' + r;
    act('viewFace'); await wait(500); r = await at(FACE); return r === true || 'third press: ' + r;
  });
  await check('backToADraggedView', async () => {
    await home('bust'); wheel(); await wait(400); const mine = pos(); if (near(BUST, 1)) return 'the wheel did nothing';
    act('viewFace'); await wait(500); act('viewFace'); await wait(500); return at(mine, .2);
  });
  await check('menuButtonStays', async () => { await home('bust'); menu('face'); await wait(500); menu('face'); await wait(500); return at(FACE); });
  await check('cutAtZero', async () => { await home('bust'); S.glideTime = 0; act('viewFace'); await frame(); await frame(); await frame(); return near(FACE) || 'at ' + n1(pos()); });
  await check('goesAroundTheAvatar', async () => {
    await home('bust'); S.shots = [BEHIND, null, null]; act('shot1'); let min = 99; await watch(550, () => { min = Math.min(min, flat()); });
    const r = await at(BEHIND.pos); return r === true ? min > 45 || 'came as near as ' + min.toFixed(1) : r;
  });
  await check('changesItsMindHalfway', async () => {
    await home('full'); S.glideTime = .6; act('viewFace'); await wait(250); let last = camera.position.clone(), jump = 0; act('viewBust');
    await watch(750, () => { jump = Math.max(jump, camera.position.distanceTo(last)); last.copy(camera.position); }); const r = await at(BUST); return r === true ? jump < 5 || 'jumped ' + jump.toFixed(1) : r;
  });
  await check('mouseStopsTheGlide', async () => {
    await home('full'); S.glideTime = 1; act('viewFace'); await wait(350); wheel(); await wait(300); const a = camera.position.clone(); await wait(900);
    if (near(FACE, 2) || near(FULL, 2)) return 'went on to ' + n1(pos()); return camera.position.distanceTo(a) < .5 || 'still moving';
  });
  await check('oldMomentumDoesNotBendIt', async () => {
    await home('bust'); controls.rotateSpeed = 1; const el = D.renderer.domElement, cap = el.setPointerCapture, rel = el.releasePointerCapture; el.setPointerCapture = el.releasePointerCapture = () => {};
    const p = (type, x) => new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: 300, bubbles: true });
    try { el.dispatchEvent(p('pointerdown', 700)); for (let x = 700; x < 1000; x += 60) { (el.ownerDocument).dispatchEvent(p('pointermove', x)); el.dispatchEvent(p('pointermove', x)); } el.dispatchEvent(p('pointerup', 1000)); el.ownerDocument.dispatchEvent(p('pointerup', 1000)); }
    finally { el.setPointerCapture = cap; el.releasePointerCapture = rel; }
    await frame(); if (near(BUST, .5)) return 'the drag did nothing'; act('viewFace'); await wait(900); return at(FACE, .05);
  });
  await check('emptySlotSaysSo', async () => { await home('bust'); S.shots = [null, null, null]; $('#toast').textContent = ''; act('shot2'); await wait(500); return near(BUST) && /2/.test($('#toast').textContent) || 'toast "' + $('#toast').textContent + '", at ' + n1(pos()); });
  await check('saveAndGo', async () => {
    await home('bust'); controls.target.set(2, 24, 0); camera.position.set(30, 30, 30); await wait(100); $('[data-saveshot="1"]').click(); const v = S.shots[1];
    if (!v || Math.hypot(v.pos[0] - 30, v.pos[2] - 30) > .5) return 'saved ' + JSON.stringify(v);
    menu('face'); await wait(500); $('[data-goshot="1"]').click(); await wait(500); const r = await at(v.pos); return r === true ? controls.target.distanceTo(new THREE.Vector3(...v.target)) < .1 || 'looks at another place' : r;
  });
  await check('goButtonOffWhenEmpty', () => $('[data-goshot="0"]').disabled && !$('[data-goshot="1"]').disabled || 'disabled: ' + [0, 1, 2].map(i => $(`[data-goshot="${i}"]`).disabled));
  await check('onceAround', async () => {
    await home('bust'); let turned = 0, back = 0, last = Math.atan2(camera.position.x, camera.position.z), ends = 0, off = 0; act('turnAround');
    await watch(4400, ms => { let d = Math.atan2(camera.position.x, camera.position.z) - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); last += d; turned += d; if (d * turned < -1e-6) back++; off = Math.max(off, Math.abs(flat() - 52)); if (!ends && Math.abs(turned) > 6.28) ends = ms; if (ms > 1500 && ms < 1550) act('turnAround'); });
    if (Math.abs(Math.abs(turned) - 2 * Math.PI) > .02) return 'turned ' + turned.toFixed(2); if (back || off > .1) return 'back ' + back + ', distance off by ' + off.toFixed(2);
    return ends > 3300 && ends < 4300 && near(BUST) || 'ended after ' + Math.round(ends) + ' at ' + n1(pos());
  });
  await check('shotDuringATurn', async () => { await home('bust'); act('turnAround'); await wait(1500); act('viewFace'); await wait(500); let r = await at(FACE); if (r !== true) return r; await wait(300); return at(FACE); });
  await check('mouseStopsTheTurn', async () => { await home('bust'); act('turnAround'); await wait(1200); wheel(); await wait(400); const a = camera.position.clone(); await wait(500); return camera.position.distanceTo(a) < .3 && !near(BUST, 5) || 'at ' + n1(pos()); });
  await check('opensInTheLastShot', async () => { await home('bust'); act('viewFull'); await wait(500); const a = S.view.pos + ''; act('turnAround'); await wait(600); const b = S.view.pos + ''; menu('bust'); await wait(500); return a === FULL + '' && b === a || a + ' / ' + b; });
  await check('realKeyPress', async () => { await home('full'); dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', key: '!', shiftKey: true, bubbles: true })); await wait(500); return at(FACE); });
  await check('avatarFileCarriesShots', () => {
    const good = D.readAvatarData({ expressions: [], shots: [BEHIND, null, null] }).shots, bad = [[1], 'x', [{ pos: [1, 2], target: [0, 0, 0] }, null, null], [{ pos: [1, 2, 'a'], target: [0, 0, 0] }, null, null], [{}, null, null], [null, null, null, BEHIND]].map(shots => D.readAvatarData({ expressions: [], shots }).shots);
    return JSON.stringify(good) === JSON.stringify([BEHIND, null, null]) && bad.every(b => b === undefined) || JSON.stringify({ good, bad });
  });
  await check('newKeysNeverTakeYours', () => {
    const mine = { hotkeys: { hop: 'Shift+Digit1' }, expressions: [{ id: 'e1', name: 'x', key: 'Shift+KeyR' }] };
    const a = D.readSettings(mine).hotkeys, b = D.readAvatarData(mine).hotkeys, fresh = D.readSettings({}).hotkeys;
    return [a, b].every(h => h.hop === 'Shift+Digit1' && h.viewFace === '' && h.turnAround === '' && h.viewBust === 'Shift+Digit2') && fresh.viewFace === 'Shift+Digit1' || JSON.stringify([a, b]);
  });
  await check('panelInThai', () => {
    const el = $('#glideTime'); el.value = 1.5; el.dispatchEvent(new Event('input')); const v = S.glideTime;
    const texts = [el.closest('.row').querySelector('label'), $('#btnTurn'), $('[data-goshot="0"]'), $('[data-saveshot="0"]'), $('[data-goshot="2"]').closest('.row').querySelector('label')].map(x => x.textContent.trim()), missing = texts.filter(x => !D.TH[x]);
    return v === 1.5 && !missing.length || JSON.stringify({ v, missing });
  });
  return out;
})()
