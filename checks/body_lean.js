// Page-side checks for roadmap item 3.1 (the body leans with you). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/body_lean.js', {cache:'no-store'})).text())
// Feeds made-up head positions through a stand-in tracker, so the whole path from camera result to avatar runs.
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE, useTracker } = D, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const n2 = v => v.map(x => +x.toFixed(2)).join(', ');

  // fake camera, in the tracker's own terms (measured on the real one): cm; +x = right in the picture = the user's own left;
  // the camera looks along -z; a positive turn = toward the user's own left. The head turns on the neck.
  const REST = { x: 0, dist: 66, yaw: 0, pitch: 0, roll: 0 }, NECK = new THREE.Vector3(0, -9, -5);
  let at = { ...REST }, seen = true, withMatrix = true;
  const matrix = () => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(at.pitch, at.yaw, at.roll, 'YXZ'));
    return m.setPosition(new THREE.Vector3(at.x, 14, -at.dist - 5).sub(NECK.clone().applyMatrix4(m))).toArray();
  };
  const face = { detectForVideo: () => seen ? { faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: withMatrix ? [{ data: matrix() }] : [] } : { faceBlendshapes: [] } };
  const video = { readyState: 4, get currentTime() { return performance.now(); } };
  const go = async (p, ms = 650) => { at = { ...REST, ...p }; await wait(ms); };
  const start = async p => { at = { ...REST, ...p }; useTracker(null); useTracker({ face, video }); await wait(1300); };

  const A = () => C.avatar, headAt = () => A().head.getWorldPosition(new THREE.Vector3());
  const facing = () => new THREE.Vector3(0, 0, 1).applyQuaternion(A().head.getWorldQuaternion(new THREE.Quaternion()));
  const top = () => new THREE.Vector3(0, 1, 0).applyQuaternion(A().head.getWorldQuaternion(new THREE.Quaternion()));
  const foot = leg => A()[leg].localToWorld(new THREE.Vector3(0, -12, 0));
  const straight = () => { const h = headAt(); return Math.abs(h.x) < .1 && Math.abs(h.z) < .1 && Math.abs(A().torso.rotation.x) < .02 && Math.abs(A().torso.rotation.z) < .02; };

  Object.assign(S, { lang: 'en', trackMode: 'camera', mirror: true, invertYaw: false, invertPitch: false, sensitivity: 1, smoothing: .05, awayEnabled: false, leanOn: true, leanAmount: 1, figuraMode: 'off' });
  $('[data-frame="bust"]').click();
  await start({});

  await check('standsStraightAtRest', () => straight() || 'head at ' + n2(headAt().toArray()));
  await check('closerComesIn', async () => {
    await go({ dist: 51 }); const z = headAt().z, bend = A().torso.rotation.x;
    if (!(z > 3 && z < 9)) return 'head moved forward by ' + z.toFixed(2);
    return bend > .04 && bend < .2 || 'bend ' + bend.toFixed(2);
  });
  await check('furtherStepsBack', async () => { await go({ dist: 81 }); const z = headAt().z; return z < -3 && z > -9 || 'head z ' + z.toFixed(2); });
  await check('sidewaysLikeAMirror', async () => { // your left is screen left
    await go({ x: 15 }); const l = headAt().x, tilt = A().torso.rotation.z;
    if (!(l < -2 && l > -6 && tilt > .05)) return 'own left: head x ' + l.toFixed(2) + ', tilt ' + tilt.toFixed(2);
    await go({ x: -15 }); const r = headAt().x; return r > 2 && r < 6 || 'own right: head x ' + r.toFixed(2);
  });
  await check('sidewaysNotMirrored', async () => {
    S.mirror = false; await go({ x: 15 }); const a = headAt().x; S.mirror = true; S.invertYaw = true; await wait(900); const b = headAt().x; S.invertYaw = false;
    return a > 2 && b > 2 || 'not mirrored: ' + a.toFixed(2) + ', flipped: ' + b.toFixed(2);
  });
  await check('headTurnsAndTiltsLikeAMirror', async () => { // the same side as the eyes, brows and arms
    await go({ yaw: .4 }); const y = facing().x; if (!(y < -.2)) return 'turned to your left, the avatar faces x ' + y.toFixed(2);
    await go({ roll: -.3 }); const r = top().x; if (!(r < -.15)) return 'tilted to your left, the top of the head is at x ' + r.toFixed(2);
    S.mirror = false; await go({ yaw: .4 }); const n = facing().x; S.mirror = true; return n > .2 || 'not mirrored: ' + n.toFixed(2);
  });
  await check('turningTheHeadKeepsTheBodyStill', async () => {
    for (const p of [{ yaw: .6 }, { pitch: .4 }, { roll: .35 }]) { await go(p); const h = headAt(), z = A().root.position.z, x = A().torso.position.x; if (Math.abs(x) > .1 || Math.abs(z) > .1) return JSON.stringify(p) + ' moved the hips to ' + n2([x, z]) + ', head ' + n2(h.toArray()); }
    return true;
  });
  await check('faceKeepsItsDirection', async () => {
    const pose = { yaw: .3, pitch: .15, roll: .2 }; S.leanOn = false; await go(pose); const f = facing(), t = top();
    S.leanOn = true; await go({ ...pose, x: 15, dist: 51 }, 1100); const a = facing().angleTo(f), b = top().angleTo(t);
    return a < .03 && b < .03 && Math.abs(headAt().x) > 2 || 'off by ' + n2([a, b]) + ' rad, head x ' + headAt().x.toFixed(2);
  });
  await check('feetStayOnTheirSpot', async () => {
    await go({ x: 25 }); if (Math.abs(headAt().x) < 2) return 'no lean';
    for (const [leg, x] of [['rLeg', -2], ['lLeg', 2]]) { const f = foot(leg); if (Math.abs(f.x - x) > .4 || Math.abs(f.y) > .3) return leg + ' at ' + n2(f.toArray()); }
    return true;
  });
  await check('legsStayJoinedToTheBody', () => { const d = A().torso.position.y - A().rLeg.position.y, x = A().torso.position.x - 2 - A().rLeg.position.x; return Math.abs(d) < .01 && Math.abs(x) < .01 || n2([d, x]); });
  await check('smallMovesAreIgnored', async () => { await go({ x: .8, dist: 65.3 }); return straight() || 'head at ' + n2(headAt().toArray()); });
  await check('strengthSlider', async () => {
    await go({ x: 10 }); const one = Math.abs(headAt().x); S.leanAmount = .3; await wait(900); const low = Math.abs(headAt().x); S.leanAmount = 1;
    return low > .1 && low < one * .5 || 'at 1: ' + one.toFixed(2) + ', at 0.3: ' + low.toFixed(2);
  });
  await check('neverThroughTheScreen', async () => {
    S.leanAmount = 2; const gap = {};
    for (const view of ['face', 'bust']) { $(`[data-frame="${view}"]`).click(); await go({ dist: 20 }, 1100); gap[view] = 26 * (view === 'bust' ? 2 : 1) - headAt().z - 4; }
    S.leanAmount = 1; return gap.face > 14 && gap.bust > 34 || 'face to camera: ' + JSON.stringify(gap);
  });
  await check('recenterSetsTheRestingPlace', async () => {
    await go({ x: 12, dist: 56 }); if (straight()) return 'no lean before'; C.doAction('calibrate'); await wait(900);
    if (!straight()) return 'head at ' + n2(headAt().toArray()); await go({}); return headAt().x > 1.5 && headAt().z < -1.5 || 'then back at the old place: ' + n2(headAt().toArray());
  });
  await check('newCameraStartLearnsAnewPlace', async () => { await start({ x: -14, dist: 85 }); await wait(500); return straight() || 'head at ' + n2(headAt().toArray()); });
  await check('lostFaceGlidesBack', async () => {
    await start({}); await go({ x: 15, dist: 51 }); if (straight()) return 'no lean'; seen = false; await wait(100); const soon = Math.abs(headAt().x); await wait(3500); const ok = straight(); seen = true;
    return soon > 1.5 && ok || 'after 0.1 s: ' + soon.toFixed(2) + ', later straight: ' + ok;
  });
  await check('switchedOff', async () => { await go({ x: 15, dist: 51 }); S.leanOn = false; await wait(900); const ok = straight(); S.leanOn = true; return ok || 'head at ' + n2(headAt().toArray()); });
  await check('stillAndDemoStandStraight', async () => {
    await wait(700); if (straight()) return 'no lean before'; S.trackMode = 'off'; await wait(900); const off = straight(); S.trackMode = 'demo'; await wait(300); const x = A().torso.position.x; S.trackMode = 'camera';
    return off && Math.abs(x) < .05 || 'still: ' + off + ', demo hips ' + x.toFixed(2);
  });
  await check('resultWithoutAPosition', async () => { await start({}); withMatrix = false; await wait(400); const ok = Number.isFinite(headAt().x) && Number.isFinite(headAt().z); withMatrix = true; return ok || 'head at ' + n2(headAt().toArray()); });
  await check('tailSwingsAlong', async () => {
    const sel = $('#tail'); sel.value = 'cat'; sel.dispatchEvent(new Event('change')); sel.dispatchEvent(new Event('input')); await go({}, 1500);
    if (!A().tailSegs.length) return 'no tail';
    const swing = async x => { let m = 0; at = { ...REST, x }; const t0 = performance.now(); while (performance.now() - t0 < 600) { await wait(10); m = Math.max(m, ...A().tailSegs.map(p => Math.abs(p.rotation.y))); } return m; };
    const still = await swing(0), moved = await swing(-25); sel.value = 'none'; sel.dispatchEvent(new Event('change')); sel.dispatchEvent(new Event('input'));
    return moved > still + .05 || 'still ' + still.toFixed(3) + ', moved ' + moved.toFixed(3);
  });
  await check('modelFollowsToo', async () => {
    const text = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text(), dt = new DataTransfer();
    dt.items.add(new File([text], 'template.bbmodel')); const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change')); await go({}, 2000);
    const head = C.figura.parts.find(p => p.name.toLowerCase() === 'head').group, where = () => head.getWorldPosition(new THREE.Vector3()), a = where();
    await go({ x: 15, dist: 51 }); const d = where().sub(a); return d.x < -2 && d.z > 3 || 'model head moved by ' + n2(d.toArray());
  });
  await check('modelLoadedWhileLeaning', async () => { // switching an option puts the model on the rig again
    const gaps = () => C.figura.parts.filter(p => p.rest).map(p => new THREE.Vector3().setFromMatrixPosition(p.rest)); await go({}, 900); const el = $('#figPhysSoft'), flip = async () => { el.click(); await wait(100); el.click(); await wait(100); };
    await flip(); const a = gaps(); await go({ x: 25, dist: 45 }); await flip(); const b = gaps(), off = Math.max(...a.map((v, i) => v.distanceTo(b[i]))); return off < .01 || 'a part sits ' + off.toFixed(2) + ' off';
  });
  await check('panel', async () => {
    const on = $('#leanOn'), amount = $('#leanAmount'); if (!on || !amount) return 'controls missing';
    on.click(); const off = S.leanOn; on.click(); amount.value = 1.5; amount.dispatchEvent(new Event('input')); const v = S.leanAmount; amount.value = 1; amount.dispatchEvent(new Event('input'));
    const box = on.closest('.row'), texts = [box.textContent.trim(), amount.closest('.row').querySelector('label').textContent.trim()], missing = texts.filter(t => !D.TH[t]);
    return off === false && S.leanOn === true && v === 1.5 && !missing.length || JSON.stringify({ off, v, missing });
  });
  await check('avatarFileCarriesIt', () => { const n = D.readAvatarData({ expressions: [], leanOn: false, leanAmount: .5 }); return n.leanOn === false && n.leanAmount === .5 || JSON.stringify([n.leanOn, n.leanAmount]); });
  await check('oldFlipTickIsRemoved', () => {
    const old = D.readSettings({ invertYaw: true }), now = D.readSettings({ invertYaw: true, leanOn: true }), file = D.readAvatarData({ expressions: [], invertYaw: true });
    return old.invertYaw === false && now.invertYaw === true && file.invertYaw === false || JSON.stringify([old.invertYaw, now.invertYaw, file.invertYaw]);
  });
  useTracker(null);
  return out;
})()
