// Page-side checks for roadmap item 5 (gestures: six presets and your own Emotecraft files). Run in a browser on index.html
// (fresh load, page visible):   await (0, eval)(await (await fetch('checks/gestures.js', {cache:'no-store'})).text())
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE, useTracker } = D, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r)), $ = s => document.querySelector(s), V = (...a) => new THREE.Vector3(...a);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const n1 = v => v.map(x => +x.toFixed(1)).join(', '), A = () => C.avatar, act = a => C.doAction(a);
  const watch = async (ms, fn) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { await frame(); fn(performance.now() - t0); } };
  const bendOf = limb => S.figuraMode !== 'off' && C.figura?.cc?.bend?.[limb]?.deg || 0;
  // where the end of a limb is, elbow or knee included
  const end = limb => { const arm = /Arm/.test(limb), b = bendOf(limb) * Math.PI / 180 * (arm ? -1 : 1), up = arm ? 4 : 6; return A()[limb].localToWorld(V(0, -up, 0).add(V(0, -6, 0).applyAxisAngle(V(1, 0, 0), b))); };
  const LIMBS = ['rArm', 'lArm', 'rLeg', 'lLeg'], still = () => LIMBS.every(l => bendOf(l) < .5) && end('rArm').distanceTo(V(-6, 12, 0)) < 1.5 && end('lArm').distanceTo(V(6, 12, 0)) < 1.5 && end('rLeg').distanceTo(V(-2, 0, 0)) < .2 && end('lLeg').distanceTo(V(2, 0, 0)) < .2 && A().torso.position.distanceTo(V(0, 12, 0)) < .05;
  const quiet = async () => { if (D.gesture()) { const id = D.gesture().id; C.playGesture(id); if (D.gesture()) C.playGesture(null); } await wait(400); };
  const ACTIONS = ['gWave', 'gClap', 'gPhoto', 'gWai', 'gCheer', 'gDance'];
  const load = async () => { const text = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text(), dt = new DataTransfer(); dt.items.add(new File([text], 't.bbmodel')); const i = $('#figFiles'); i.files = dt.files; i.dispatchEvent(new Event('change')); await wait(1500); };
  const file = (moves, more = {}) => ({ name: 'Test', author: 'someone', emote: { isLoop: 'false', returnTick: 0, beginTick: 0, endTick: 10, stopTick: 14, degrees: true, moves, ...more } });
  const add = async (...files) => { const dt = new DataTransfer(); files.forEach(([n, d]) => dt.items.add(new File([typeof d === 'string' ? d : JSON.stringify(d)], n))); const i = $('#gestureFiles'); i.files = dt.files; i.dispatchEvent(new Event('change')); await wait(300); };
  Object.assign(S, { lang: 'en', trackMode: 'off', gestures: [], fpsCap: 0, figuraMode: 'off' });

  await check('hotkeysInTheTable', () => {
    const k = D.DEFAULTS.hotkeys, want = ['Shift+KeyW', 'Shift+KeyC', 'Shift+KeyV', 'Shift+KeyG', 'Shift+KeyH', 'Shift+KeyD']; if (ACTIONS.some((a, i) => k[a] !== want[i])) return JSON.stringify(ACTIONS.map(a => k[a]));
    const names = [...document.querySelectorAll('#hkTable tr')].filter(tr => ACTIONS.includes(tr.querySelector('[data-hk]').dataset.hk)).map(tr => tr.cells[0].textContent); return names.length === 6 && names.every(n => D.TH[n]) || 'names: ' + names;
  });
  await check('skinPlaysWithStraightArms', async () => { act('gWave'); await wait(600); const y = end('rArm').y, m = D.gesture()?.id; await wait(1800); return m === 'gWave' && y > 25 && !D.gesture() && still() || [m, y.toFixed(1), !!D.gesture(), n1(end('rArm').toArray())].join(' / '); });
  await load(); if (!C.figura?.cc?.bend) out.template = 'the template model did not load';
  const shapes = () => { let n = 0; A().root.traverse(o => { if (o.isMesh && o.visible) n++; }); return n; };
  await check('nothingIsAddedToTheAvatar', async () => { const before = shapes(); for (const a of ACTIONS) { act(a); await wait(500); const now = shapes(); if (now !== before) return a + ': ' + before + ' shapes became ' + now; } await quiet(); return true; });
  await check('waveUpAndBack', async () => { await quiet(); let top = 0, flips = 0, last = 0, dir = 0; act('gWave'); await watch(1700, () => { const h = end('rArm'); top = Math.max(top, h.y); const d = Math.sign(h.x - last); if (h.y > 26 && d && d !== dir && Math.abs(h.x - last) > .02) { flips++; dir = d; } last = h.x; }); await wait(700); return top > 28 && flips >= 5 && still() && !D.gesture() || `top ${top.toFixed(1)}, turns ${flips}, still ${still()}`; });
  await check('clapHandsMeet', async () => { let near = 99, claps = 0, open = true; act('gClap'); await watch(2400, () => { const d = end('rArm').distanceTo(end('lArm')); near = Math.min(near, d); if (open && d < 3) { claps++; open = false; } if (d > 7) open = true; }); await wait(400); return near < 1.5 && claps === 6 || 'nearest ' + near.toFixed(1) + ', claps ' + claps; });
  await check('waiHandsTogetherAndBow', async () => { act('gWai'); await wait(900); const d = end('rArm').distanceTo(end('lArm')), look = V(0, 0, 1).applyQuaternion(A().head.getWorldQuaternion(new THREE.Quaternion())).y; await wait(1700); return d < 1.5 && look < -.25 && still() || [d.toFixed(1), look.toFixed(2), still()].join(' / '); });
  await check('presetFeetStayPlanted', async () => {
    for (const a of ACTIONS.filter(a => a !== 'gCheer')) { act(a); let worst = 0, low = 0; await watch(a === 'gDance' ? 3600 : 2000, ms => { if (ms < 300) return; for (const [l, x] of [['rLeg', -2], ['lLeg', 2]]) { const f = end(l); worst = Math.max(worst, Math.hypot(f.x - x, f.z)); low = Math.min(low, f.y); } }); await quiet(); if (worst > 1 || low < -.6) return `${a}: slid ${worst.toFixed(2)}, sank ${low.toFixed(2)}`; }
    return true;
  });
  await check('cheerJumps', async () => { let up = 0; act('gCheer'); await watch(1500, () => { up = Math.max(up, Math.min(end('rLeg').y, end('lLeg').y)); }); await wait(900); return up > 3 && still() || 'feet up to ' + up.toFixed(1); });
  await check('danceUntilPressedAgain', async () => { act('gDance'); await wait(4500); const on = D.gesture()?.id; act('gDance'); const off = D.gesture(); await wait(500); return on === 'gDance' && !off && still() || on + ' / ' + off; });
  await check('noJumpsAnywhere', async () => {
    let last = null, t = 0, worst = 0, when = ''; const hands = () => ['rArm', 'lArm', 'rLeg', 'lLeg'].map(end), step = async (what, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { const now = await frame(), h = hands(), dt = now - t; t = now; if (last) h.forEach((p, i) => { const v = p.distanceTo(last[i]) / dt; if (v > worst) { worst = v; when = what; } }); last = h; } };
    act('gDance'); await step('start', 700); act('gWave'); await step('switch', 420); act('gCheer'); await step('switch 2', 500); act('gDance'); await step('switch 3', 260); act('gDance'); await step('stop', 500);
    return worst < .25 || worst.toFixed(3) + ' units a ms at ' + when; // the quickest preset moves reach about 0.15; a hand that jumps 3 units in one frame is 0.4
  });
  await check('sameSpeedAt30Fps', async () => { S.fpsCap = 30; act('gWai'); await wait(1000); const d = end('rArm').distanceTo(end('lArm')); await wait(1350); const done = !D.gesture(); S.fpsCap = 0; await wait(300); return d < 1.6 && done || d.toFixed(1) + ' / ' + done; });
  await check('elbowSliderComesBack', async () => { const el = $('#bendArms'); el.value = 40; el.dispatchEvent(new Event('input')); act('gWave'); await wait(2400); const b = [bendOf('rArm'), bendOf('lArm'), bendOf('rLeg')]; el.value = 0; el.dispatchEvent(new Event('input')); return Math.abs(b[0] - 40) < 1 && Math.abs(b[1] - 40) < 1 && b[2] < 1 || n1(b); });
  await check('headStillFollowsYou', async () => {
    const m = new THREE.Matrix4().makeRotationY(.5).setPosition(0, 14, -66).toArray(); Object.assign(S, { trackMode: 'camera', mirror: true, invertYaw: false, smoothing: .05 });
    useTracker({ face: { detectForVideo: () => ({ faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: [{ data: m }] }) }, video: { readyState: 4, get currentTime() { return performance.now(); } } });
    act('gClap'); await wait(800); const x = V(0, 0, 1).applyQuaternion(A().head.getWorldQuaternion(new THREE.Quaternion())).x; useTracker(null); S.trackMode = 'off'; await quiet(); return x < -.25 || 'faces x ' + x.toFixed(2);
  });
  await check('hopWhileDancing', async () => { act('gDance'); await wait(500); let up = 0; act('bighop'); await watch(500, () => { up = Math.max(up, A().hop.position.y); }); await quiet(); return up > 4 || 'up ' + up.toFixed(1); });
  await check('rebuiltInTheMiddle', async () => { act('gDance'); await wait(400); const l = $('#layerMode'), was = l.value; for (const v of ['voxel', was]) { l.value = v; l.dispatchEvent(new Event('change')); l.dispatchEvent(new Event('input')); await wait(300); } const on = !!D.gesture(); await quiet(); return on && still() || on + ' / ' + n1(end('rArm').toArray()); });

  // the Emotecraft format
  const show = async (moves, more) => { C.playGesture(null); await wait(300); const id = await D.tryEmote(file(moves, { endTick: 40, stopTick: 44, ...more })); await wait(900); return id; };
  await check('formatDirections', async () => { // from the user's notes on the format, checked there on the Emotecraft rig
    await show([{ tick: 5, rightArm: { pitch: -90 } }, { tick: 5, leftArm: { roll: -90 } }]); let r = end('rArm'), l = end('lArm'); if (!(r.z > 9 && Math.abs(r.y - 22) < 1.5)) return 'arm forward: ' + n1(r.toArray()); if (!(l.x > 14)) return 'left arm out: ' + n1(l.toArray());
    await show([{ tick: 5, rightArm: { bend: -90 } }, { tick: 5, leftLeg: { bend: 90 } }]); r = end('rArm'); l = end('lLeg'); if (!(r.z > 5 && Math.abs(r.y - 18) < 1)) return 'elbow: ' + n1(r.toArray()); if (!(l.z < -5)) return 'knee: ' + n1(l.toArray());
    await show([{ tick: 5, torso: { yaw: 90, y: .5 } }, { tick: 5, head: { pitch: 40 } }]); const q = A().head.getWorldQuaternion(new THREE.Quaternion()), f = V(0, 0, 1).applyQuaternion(q); if (!(f.x > .6 && f.y < -.5 && end('rLeg').y > 7)) return 'body: faces ' + n1(f.toArray()) + ', foot ' + n1(end('rLeg').toArray());
    await show([{ tick: 5, torso: { bend: 30 } }]); const h = A().head.getWorldPosition(V()); if (!(h.z > 4 && end('rLeg').distanceTo(V(-2, 0, 0)) < .2)) return 'body bend: ' + n1(h.toArray());
    await show([{ tick: 5, rightArm: { y: 0 } }]); return Math.abs(end('rArm').y - 14) < .3 || 'arm raised by 2: ' + n1(end('rArm').toArray());
  });
  await check('formatNumbers', () => {
    const at = (m, t, more) => D.emoteAt(D.readEmote(file(m, more)), 'rightArm', 'pitch', t), k = (tick, v, easing) => ({ tick, easing, rightArm: { pitch: v } }), close = (a, b) => Math.abs(a - b) < .05, bad = [];
    const say = (n, a, b) => { if (!close(a, b)) bad.push(`${n}: ${a.toFixed(2)} not ${b}`); };
    say('line', at([k(0, 0, 'LINEAR'), k(10, 100, 'LINEAR')], 2.5), 25); say('quad', at([k(0, 0, 'EASEINQUAD'), k(10, 100)], 5), 25); say('in out', at([k(0, 0, 'easeInOutQuad'), k(10, 100)], 2.5), 12.5); say('constant', at([k(0, 7, 'CONSTANT'), k(10, 100)], 9), 7); say('unknown', at([k(0, 0, 'true'), k(10, 100)], 5), 50);
    say('unsorted', at([k(10, 100, 'LINEAR'), k(0, 0, 'LINEAR')], 5), 50); say('radians', at([k(0, Math.PI / 2, 'LINEAR')], 3, { degrees: false }), 90); say('radians as text', at([k(0, Math.PI / 2, 'LINEAR')], 3, { degrees: 'false' }), 90); say('fades out', at([k(0, 80, 'LINEAR')], 12), 40);
    const loop = { isLoop: 'true', returnTick: 2, endTick: 9 }, m = [k(2, 0, 'LINEAR'), k(6, 40, 'LINEAR')]; say('loop back', at(m, 8, loop), 20); say('second round', at(m, 14, loop), 40); say('loop on 1 tick', at([k(0, 5)], 300, { isLoop: true, endTick: 0, stopTick: 0 }), 5);
    return !bad.length || bad.join('; ');
  });
  await check('addNamePlayDelete', async () => {
    C.playGesture(null); await add(['my dance.json', file([{ tick: 4, rightArm: { pitch: -90 } }], { isLoop: 'true' })], ['b.json', { ...file([{ tick: 4, leftArm: { pitch: -90 } }]), name: '' }]);
    if (S.gestures.length !== 2 || S.gestures[0].name !== 'Test' || S.gestures[1].name !== 'b') return JSON.stringify(S.gestures);
    const rows = document.querySelectorAll('#gestureList .exitem'); if (rows.length !== 2) return rows.length + ' rows'; const box = rows[0].querySelector('input'); box.value = 'Mine'; box.dispatchEvent(new Event('change')); if (S.gestures[0].name !== 'Mine') return 'not renamed';
    const play = () => document.querySelector('#gestureList [data-gplay]'); play().click(); await wait(500); const on = D.gesture()?.id === S.gestures[0].id && end('rArm').z > 9 && play().classList.contains('on'); play().click(); await wait(400); const off = !D.gesture();
    document.querySelectorAll('#gestureList [data-gdel]')[0].click(); await wait(200); const kept = await D.storedGestures(); return on && off && S.gestures.length === 1 && S.gestures[0].name === 'b' && Object.keys(kept).length === 1 || JSON.stringify({ on, off, g: S.gestures, kept: Object.keys(kept) });
  });
  await check('refusesOtherFiles', async () => { const n = S.gestures.length; for (const bad of ['{', '[]', '{"format_version":"1.8","animations":{}}', JSON.stringify({ emote: { moves: [], endTick: 5 } }), JSON.stringify({ emote: { moves: [{ tick: 'x', head: { pitch: 'y' } }, null, 3], endTick: 5 } }), JSON.stringify(file([{ tick: 1, head: { pitch: 5 } }], { endTick: 'z' }))]) { $('#toast').textContent = ''; await add(['x.json', bad]); if (S.gestures.length !== n || !/x\.json/.test($('#toast').textContent)) return bad + ' -> ' + S.gestures.length + ', "' + $('#toast').textContent + '"'; } return true; });
  await check('ownHotkey', async () => {
    const g = S.gestures[0]; g.key = 'Shift+KeyK'; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', key: 'K', shiftKey: true, bubbles: true })); await wait(100); const a = D.gesture()?.id === g.id; C.playGesture(null); $('#btnGamingKeys').click(); const b = g.key; C.globalKey('Ctrl+Alt+Shift+KeyK', 'down'); await wait(100); const c = D.gesture()?.id === g.id; C.playGesture(null);
    const fill = D.readSettings({ gestures: [{ id: 'g1', name: 'x', key: 'Shift+KeyW' }] }).hotkeys.gWave; return a && b === 'Ctrl+Alt+Shift+KeyK' && c && fill === '' || JSON.stringify([a, b, c, fill]);
  });
  await check('missingDataSaysSo', async () => { S.gestures.push({ id: 'gone', name: 'Gone', key: '' }); $('#toast').textContent = ''; C.playGesture('gone'); const ok = !D.gesture() && /Gone/.test($('#toast').textContent); S.gestures.pop(); return ok || $('#toast').textContent; });
  await check('stayOutOfTheAvatarFile', () => { const d = D.avatarData(), back = D.readAvatarData({ expressions: [], gestures: [{ id: 'a', name: 'b', key: '' }] }); return d.gestures === undefined && d.hotkeys.gWave !== undefined && back.gestures === undefined || JSON.stringify([d.gestures, back.gestures]); });
  await check('panelInThai', () => { const texts = [...document.querySelectorAll('[data-gesture]')].map(b => b.textContent.trim()), more = [$('#btnAddGesture').textContent.trim()], missing = [...texts, ...more].filter(x => !D.TH[x]); return texts.length === 6 && !missing.length || JSON.stringify({ texts, missing }); });
  return out;
})()
