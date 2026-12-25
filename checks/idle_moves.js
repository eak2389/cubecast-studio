// Page-side checks for roadmap item 5.1 (idle moves). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/idle_moves.js', {cache:'no-store'})).text())
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE, useTracker } = D, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r)), $ = s => document.querySelector(s), V = (...a) => new THREE.Vector3(...a);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const IDS = ['iStretch', 'iLook', 'iWeight', 'iNeck', 'iTap'], A = () => C.avatar, now = () => D.gesture(), idle = () => !!now()?.idle;
  const until = async (fn, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return Math.round(performance.now() - t0); await frame(); } return null; };

  // fake camera: head position and direction, talking, hands; `noise` shakes it a little like the real tracker does
  let at = {}, seen = true, jaw = 0, hands = false, noise = 0;
  const rnd = k => (Math.random() - .5) * 2 * noise * k;
  const face = { detectForVideo: () => seen ? { faceBlendshapes: [{ categories: [{ categoryName: 'jawOpen', score: jaw }] }], facialTransformationMatrixes: [{ data: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((at.pitch || 0) + rnd(.02), (at.yaw || 0) + rnd(.03), rnd(.02), 'YXZ')).setPosition((at.x || 0) + rnd(.4), 14, -66 + rnd(.8)).toArray() }] } : { faceBlendshapes: [] } };
  const pose = { detectForVideo: () => { const p = (x, y) => ({ x, y, z: 0, visibility: hands ? .95 : .1 }), n = Array.from({ length: 33 }, () => p(.5, .5)), w = n.map(() => p(0, 0)); [[11, .15, -.5], [13, .4, -.5], [15, .65, -.5], [12, -.15, -.5], [14, -.4, -.5], [16, -.65, -.5]].forEach(([i, x, y]) => { w[i] = p(x, y); n[i] = p(.5 + x * .4, .5 + y * .4); }); return { landmarks: [n], worldLandmarks: [w] }; } };
  const video = { readyState: 4, get currentTime() { return performance.now(); } };
  const cam = () => { at = {}; jaw = 0; hands = false; seen = true; S.trackMode = 'camera'; useTracker({ face, pose, video }); };
  const calm = async () => { C.doAction('clearExpr'); C.playGesture(null); await wait(60); }; // counts as a sign of life: the waiting starts again
  Object.assign(S, { lang: 'en', trackMode: 'off', figuraMode: 'off', gestures: [], idleOn: true, idleAfter: .4, idleOff: [], armsOn: true, smoothing: .05, awayEnabled: true, awaySeconds: 60, micMouth: false });
  if (D.idleGap) Object.assign(D.idleGap, { min: 100, spread: 0 });

  await check('defaults', () => { const d = D.DEFAULTS; return d.idleOn === true && d.idleAfter === 15 && Array.isArray(d.idleOff) && !d.idleOff.length || JSON.stringify([d.idleOn, d.idleAfter, d.idleOff]); });
  await check('startsAfterTheSetTime', async () => { S.idleAfter = 1; await calm(); const t = await until(idle, 3000); S.idleAfter = .4; return t > 850 && t < 1300 || 'after ' + t + ' ms'; });
  await check('allOfThemNeverTwiceInARow', () => { const got = []; for (let i = 0; i < 300; i++) got.push(D.pickIdle()); const twice = got.some((g, i) => i && g === got[i - 1]); return !twice && IDS.every(i => got.includes(i)) && got.every(g => IDS.includes(g)) || JSON.stringify({ twice, kinds: [...new Set(got)] }); });
  cam(); await wait(400);
  await check('aStillPersonIsStill', async () => { noise = 1; await calm(); const t = await until(idle, 2500); let broken = 0; const t0 = performance.now(); while (performance.now() - t0 < 2000) { await frame(); if (!idle()) broken++; } noise = 0; return t !== null && !broken || 'started after ' + t + ', broken ' + broken; });
  const ends = (name, act, undo) => check(name, async () => { await calm(); if (await until(idle, 2500) === null) return 'no idle move began'; await wait(250); await act(); const t = await until(() => !idle(), 1000); await wait(200); const again = idle(); await undo?.(); return t !== null && t < 400 && !again || 'ended after ' + t + ', back at once: ' + again; });
  await ends('headTurnEndsIt', () => { at = { yaw: .3 }; });
  await check('turnedAndHeldIsStillAgain', async () => { const t = await until(idle, 2500); at = {}; return t !== null || 'never idle with the head turned'; });
  await ends('leaningEndsIt', () => { at = { x: 9 }; }, () => { at = {}; });
  await check('talkingKeepsItAway', async () => { await calm(); await until(idle, 2500); jaw = .6; const t = await until(() => !idle(), 1000); const back = await until(idle, 1200); jaw = 0; return t !== null && t < 400 && back === null || 'ended after ' + t + ', back after ' + back; });
  await check('handsInViewKeepItAway', async () => { await calm(); await until(idle, 2500); hands = true; const t = await until(() => !idle(), 1500); await wait(300); const back = await until(idle, 900); hands = false; return t !== null && back === null || 'ended after ' + t + ', back after ' + back; });
  await ends('hotkeyEndsIt', () => C.doAction('hop'));
  await ends('expressionEndsIt', () => C.triggerExpr('e5', 'down'), () => C.triggerExpr('e5', 'down'));
  await ends('clickEndsIt', () => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await ends('keyEndsIt', () => dispatchEvent(new KeyboardEvent('keydown', { code: 'F13', key: 'F13', bubbles: true })));
  await check('sleepsWhenYouAreGone', async () => { S.awaySeconds = .3; await calm(); seen = false; await wait(600); const t = await until(idle, 1500); seen = true; S.awaySeconds = 60; return t === null || 'idle move while away, after ' + t; });
  await check('yourGestureWins', async () => {
    await calm(); await until(idle, 2500); C.doAction('gDance'); if (now()?.id !== 'gDance' || idle()) return 'the dance did not replace it'; await wait(1500); const still = now()?.id === 'gDance' && !idle(); C.playGesture(null); return still || 'the dance was interrupted';
  });
  useTracker(null); S.trackMode = 'off';
  await check('worksWithoutACamera', async () => { await calm(); return await until(idle, 2000) !== null || 'nothing'; });
  await check('worksInTheDemo', async () => { S.trackMode = 'demo'; await calm(); const t = await until(idle, 2000); await wait(600); const on = idle(); S.trackMode = 'off'; return t !== null && on || t + ' / ' + on; });
  await check('switchedOff', async () => { await until(idle, 2000); $('#idleOn').click(); const t = await until(() => !now(), 500); const back = await until(idle, 1200); $('#idleOn').click(); return t !== null && back === null && S.idleOn || 'ended ' + t + ', back ' + back; });
  await check('onlyTheTickedOnes', async () => {
    const boxes = [...document.querySelectorAll('[data-idle]')]; if (boxes.length !== 5) return boxes.length + ' boxes'; boxes.filter(b => b.dataset.idle !== 'iLook').forEach(b => b.click());
    const got = new Set(Array.from({ length: 20 }, () => D.pickIdle())); $('[data-idle="iLook"]').click(); const none = D.pickIdle(); await calm(); const t = await until(idle, 1200); boxes.forEach(b => b.click());
    return got.size === 1 && got.has('iLook') && !none && t === null && !S.idleOff.length || JSON.stringify({ got: [...got], none, t, off: S.idleOff });
  });
  await check('yourOwnPlaysOneRound', async () => {
    const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify({ name: 'Mine', emote: { isLoop: 'true', returnTick: 2, endTick: 12, stopTick: 13, degrees: true, moves: [{ tick: 3, rightArm: { pitch: -90 } }, { tick: 9, rightArm: { pitch: -60 } }] } })], 'm.json')); const i = $('#gestureFiles'); i.files = dt.files; i.dispatchEvent(new Event('change')); await wait(300);
    if (Array.from({ length: 60 }, () => D.pickIdle()).includes(S.gestures[0].id)) return 'picked without a tick';
    $('#gestureList [data-gidle]').click(); S.idleOff = [...IDS]; D.idleGap.min = 5000; await calm(); const t = await until(() => now()?.id === S.gestures[0].id && idle(), 2000), len = await until(() => !now(), 3000); D.idleGap.min = 100; S.idleOff = [];
    const kept = S.gestures[0].idle; $('#gestureList [data-gdel]').click(); await wait(200); return t !== null && len > 450 && len < 900 && kept === true || JSON.stringify({ t, len, kept });
  });
  await check('waitsBetweenMoves', async () => { D.idleGap.min = 700; await calm(); await until(idle, 2000); const len = await until(() => !now(), 9000); const gap = await until(idle, 2500); D.idleGap.min = 100; return len !== null && gap > 550 && gap < 1000 || 'gap ' + gap; });
  await check('tryOneNow', async () => { S.idleAfter = 60; await calm(); $('#btnTryIdle').click(); const on = idle(); S.idleAfter = .4; return on || 'nothing played'; });

  // the moves themselves, on a model with elbows and knees
  S.idleOn = false; { const text = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text(), dt = new DataTransfer(); dt.items.add(new File([text], 't.bbmodel')); const i = $('#figFiles'); i.files = dt.files; i.dispatchEvent(new Event('change')); await wait(1500); }
  const bend = l => C.figura.cc.bend[l].deg * Math.PI / 180, foot = l => A()[l].localToWorld(V(0, -6, 0).add(V(0, -6, 0).applyAxisAngle(V(1, 0, 0), bend(l)))), hand = l => A()[l].localToWorld(V(0, -4, 0).add(V(0, -6, 0).applyAxisAngle(V(1, 0, 0), -bend(l))));
  await check('movesFeetPlantedAndBack', async () => {
    let n0 = 0; A().root.traverse(o => { if (o.isMesh && o.visible) n0++; });
    for (const id of IDS) {
      C.playGesture(id); let worst = 0, low = 0, high = 0, moved = 0, n = 0; const start = hand('rArm'), t0 = performance.now(), head0 = A().head.getWorldQuaternion(new THREE.Quaternion());
      const len = await until(() => { if (performance.now() - t0 > 300 && now()) for (const [l, x] of [['rLeg', -2], ['lLeg', 2]]) { const f = foot(l); worst = Math.max(worst, Math.hypot(f.x - x, f.z)); low = Math.min(low, f.y); high = Math.max(high, f.y); } moved = Math.max(moved, hand('rArm').distanceTo(start), 10 * A().head.getWorldQuaternion(new THREE.Quaternion()).angleTo(head0)); return !now(); }, 9000);
      A().root.traverse(o => { if (o.isMesh && o.visible) n++; }); await wait(400);
      if (len === null || worst > 1.2 || low < -.6 || high > 2 || moved < 3 || n !== n0 || hand('rArm').distanceTo(V(-6, 12, 0)) > 1.5) return `${id}: ${len} ms, slid ${worst.toFixed(2)}, foot ${low.toFixed(2)} to ${high.toFixed(2)}, moved ${moved.toFixed(1)}, shapes ${n0} -> ${n}, hand at ${hand('rArm').toArray().map(v => v.toFixed(1))}`;
    }
    return true;
  });
  await check('panelInThai', () => { const box = $('#idleBox'), texts = [...box.querySelectorAll('h3,label,button,.hint')].map(e => e.textContent.trim()).filter(Boolean), missing = texts.filter(x => !D.TH[x]); return texts.length >= 9 && !missing.length || JSON.stringify({ texts, missing }); });
  await check('avatarFile', () => { const ok = D.readAvatarData({ expressions: [], idleOn: false, idleAfter: 30, idleOff: ['iLook'] }), bad = [{ idleOff: [3] }, { idleOff: 'x' }, { idleAfter: 'x' }].map(b => D.readAvatarData({ expressions: [], ...b })); return ok.idleOn === false && ok.idleAfter === 30 && ok.idleOff[0] === 'iLook' && bad.every(b => b.idleOff === undefined && b.idleAfter === undefined) || JSON.stringify([ok.idleOff, bad.map(b => [b.idleOff, b.idleAfter])]); });
  return out;
})()
