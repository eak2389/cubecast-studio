// Page-side checks for roadmap item 4 (arms follow your hands). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/arms_follow.js', {cache:'no-store'})).text())
// Feeds made-up body poses through a stand-in tracker. Returns { name: true | 'why it failed' }.
// It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, { THREE, useTracker } = C._dbg, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), V = (...a) => new THREE.Vector3(...a);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const setBox = (id, on) => { const el = $('#' + id); if (el.checked !== on) el.click(); };

  /* Stand-in tracker. Directions are in the picture's own axes, like MediaPipe's: +x = right in the picture
     (where the user's own LEFT arm is), +y = down, +z = away from the camera. */
  const right = [1, 0, 0], left = [-1, 0, 0], upw = [0, -1, 0], down = [0, 1, 0], toCam = [0, 0, -1];
  let body = {}, poseCalls = 0, faceCalls = 0, faceAt = 0, sameFrame = 0, faceStep = 0;
  const person = ({ L, R }) => {
    const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: .9 })), n = w.map(() => ({ x: .5, y: .5, z: 0, visibility: .9 }));
    for (const [arm, [s, e, h], x] of [[L, [11, 13, 15], .15], [R, [12, 14, 16], -.15]]) {
      const a = arm || { hidden: true, u: down, f: down }, U = V(...a.u).normalize(), F = V(...a.f).normalize();
      const sh = V(x, -.5, 0), el = sh.clone().addScaledVector(U, .28), wr = el.clone().addScaledVector(F, .25);
      [[s, sh], [e, el], [h, wr]].forEach(([i, p]) => { Object.assign(w[i], { x: p.x, y: p.y, z: p.z }); Object.assign(n[i], { x: .5 + p.x * .4, y: .5 + p.y * .4 }); });
      if (a.hidden) { n[h].y = 1.2; n[h].visibility = w[h].visibility = .1; }
      if (a.elbowHidden) n[e].visibility = w[e].visibility = .1;
    }
    return { landmarks: [n], worldLandmarks: [w] };
  };
  const pose = { detectForVideo: () => { poseCalls++; if (performance.now() - faceAt < 3) sameFrame++; return body ? person(body) : { landmarks: [], worldLandmarks: [] }; } };
  const face = { detectForVideo: () => { faceCalls++; faceAt = performance.now(); return { faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: [] }; } };
  const video = { readyState: 4, get currentTime() { return Math.floor(performance.now() / (faceStep || 1)); } }; // faceStep: ms between camera pictures
  const see = async (b, ms = 900) => { body = b; await wait(ms); };

  const A = () => C.avatar, rig = limb => C.figura?.cc?.bend?.[limb];
  const inRoot = q => A().root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q);
  const upperDir = limb => { A().root.updateMatrixWorld(true); return V(0, -1, 0).applyQuaternion(inRoot(A()[limb].getWorldQuaternion(new THREE.Quaternion()))); };
  const foreDir = limb => { A().root.updateMatrixWorld(true); return V(0, -1, 0).applyQuaternion(inRoot(rig(limb).lower.getWorldQuaternion(new THREE.Quaternion()))); };
  const off = (d, want) => THREE.MathUtils.radToDeg(d.angleTo(V(...want).normalize())); // degrees away from the wanted direction
  const show = d => d.toArray().map(v => v.toFixed(2)).join(',');
  const atRest = limb => off(upperDir(limb), [0, -1, 0]) < 8 && (!rig(limb) || rig(limb).deg < 1);

  const loadTemplate = async () => {
    if (C.figura) { $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle(); }
    const txt = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text();
    const dt = new DataTransfer(); dt.items.add(new File([txt], 'cubecast-template.bbmodel', { type: 'application/json' }));
    const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 60 && !C.figura; i++) await wait(100);
    await wait(200);
  };

  S.lang = 'en'; S.mirror = true; S.invertYaw = false; S.awayEnabled = false; S.trackMode = 'camera';
  await loadTemplate(); C.doAction('clearExpr');
  setBox('armsOn', false); useTracker({ face, video, pose });
  const bothOut = { L: { u: right, f: right }, R: { u: left, f: left } }, none = {};

  await check('restWhenOff', async () => {
    if (C._dbg.DEFAULTS.armsOn !== false) return 'on by default';
    poseCalls = 0; await see(bothOut, 600); return atRest('rArm') && atRest('lArm') && poseCalls === 0 || `calls ${poseCalls}, ${show(upperDir('rArm'))}`;
  });
  setBox('armsOn', true);

  await check('armsOut', async () => {
    await see(bothOut); const r = off(upperDir('rArm'), [-1, 0, 0]), l = off(upperDir('lArm'), [1, 0, 0]);
    return r < 6 && l < 6 && rig('rArm').deg < 6 || `${r} / ${l} degrees off, bend ${rig('rArm').deg}`;
  });

  await check('elbowBends', async () => {
    await see({ L: { u: right, f: upw }, R: { u: left, f: upw } }); const d = [rig('rArm').deg, rig('lArm').deg]; return d.every(x => Math.abs(x - 90) < 6) || d.join();
  });

  await check('forearmReachesDirection', async () => {
    // [upper arm, forearm] in the picture -> where both must point on the avatar (mirror: x flips, y and z turn around)
    const cases = { wave: [right, upw], scarecrow: [right, down], handForward: [down, toCam], forwardUp: [toCam, upw], waveOutward: [[.5, .8, -.2], [.6, -.8, 0]], overhead: [[.3, -1, -.1], [.1, -1, -.3]] };
    for (const [name, [u, f]] of Object.entries(cases)) {
      await see({ L: { u, f } });
      const want = v => [-v[0], -v[1], -v[2] * .8], a = off(upperDir('rArm'), want(u)), b = off(foreDir('rArm'), want(f));
      if (a > 8 || b > (V(...u).angleTo(V(...f)) < .6 ? 18 : 12)) return `${name}: upper ${a.toFixed(1)} off (${show(upperDir('rArm'))}), forearm ${b.toFixed(1)} off (${show(foreDir('rArm'))}), bend ${rig('rArm').deg.toFixed(0)}`;
    }
    return true;
  });

  await check('mirrorSides', async () => {
    const mine = { L: { u: right, f: upw } }; // only the user's own left arm
    await see(mine, 1300); if (!(off(upperDir('rArm'), [-1, 0, 0]) < 8 && atRest('lArm'))) return 'mirror: not the screen-left arm';
    S.mirror = false; await see(mine, 1300); if (!(off(upperDir('lArm'), [1, 0, 0]) < 8 && atRest('rArm'))) { S.mirror = true; return 'not mirrored: not the screen-right arm'; }
    S.mirror = true; S.invertYaw = true; await see(mine, 1300); const ok = off(upperDir('lArm'), [1, 0, 0]) < 8 && atRest('rArm'); S.invertYaw = false;
    await see(none, 1300); return ok || 'flip left/right ignored';
  });

  await check('onlySeenArmMoves', async () => { await see({ R: { u: left, f: upw } }); const ok = atRest('rArm') && off(upperDir('lArm'), [1, 0, 0]) < 8; await see(none); return ok || `${show(upperDir('rArm'))} / ${show(upperDir('lArm'))}`; });

  await check('wristOutOfViewRests', async () => {
    await see(bothOut); await see({ L: { u: [.2, 1, 0], f: [-.3, .6, -.6], hidden: true }, R: { u: [-.2, 1, 0], f: [.3, .6, -.6], hidden: true } }, 1500);
    return atRest('rArm') && atRest('lArm') || `${show(upperDir('rArm'))}, bend ${rig('rArm').deg}`;
  });

  await check('shortLossIgnored', async () => {
    await see(bothOut); body = null; let worst = 0; for (let i = 0; i < 8; i++) { await wait(25); worst = Math.max(worst, off(upperDir('rArm'), [-1, 0, 0])); } body = bothOut; await wait(200);
    return worst < 8 || `moved ${worst} degrees during a 0.2 s loss`;
  });

  await check('easesNoJump', async () => {
    const steps = async (b, ms) => { body = b; let last = upperDir('rArm'), worst = 0, t0 = performance.now(); while (performance.now() - t0 < ms) { await new Promise(r => requestAnimationFrame(r)); const d = upperDir('rArm'); worst = Math.max(worst, THREE.MathUtils.radToDeg(d.angleTo(last))); last = d; } return worst; };
    await see(none, 1300); const raised = { L: { u: [.1, -1, 0], f: [0, -1, 0] } }; // straight up: the longest way from rest
    const a = await steps(raised, 1200), b = await steps(null, 1500); body = none;
    return a < 45 && b < 45 && atRest('rArm') || `biggest step: up ${a.toFixed(0)}, back ${b.toFixed(0)} degrees; at rest ${atRest('rArm')}`;
  });

  await check('elbowOutOfViewStillFollows', async () => { await see({ L: { u: [.4, .9, 0], f: [0, -1, -.1], elbowHidden: true } }); const b = off(foreDir('rArm'), [0, 1, .08]); return b < 12 || b + ' degrees off'; });

  await check('notThroughBody', async () => {
    // arms crossed flat over the chest, and a hand at the chin, with no depth reported at all
    for (const [n, arm] of [['crossed', { u: [0, 1, 0], f: [-1, -.2, 0] }], ['chin', { u: [.1, 1, 0], f: [-.5, -.9, 0] }], ['across', { u: [-.7, .7, 0], f: [-1, 0, 0] }], ['behind', { u: [.3, .8, 1], f: [-.6, .5, 1] }]]) {
      await see({ L: arm }); if (rig('rArm').deg < 10) return n + ': the arm did not follow';
      const hand = V(0, 0, 0).addScaledVector(upperDir('rArm'), 4).addScaledVector(foreDir('rArm'), 6).add(V(-6, 0, 0)); // from the shoulder, in model units; the chest's front is z 2
      if (Math.abs(hand.x) < 4 && hand.z < 3) return `${n}: hand at ${show(hand)}`;
      if (hand.z < -4) return `${n}: hand far behind the back ${show(hand)}`;
    }
    return true;
  });

  await check('noSpinWhenNearlyStraight', async () => {
    await see({ L: { u: right, f: right } }); let last = A().rArm.quaternion.clone(), worst = 0;
    for (let i = 0; i < 60; i++) { const n = () => (Math.random() - .5) * .16; body = { L: { u: [1, n(), n()], f: [1, n(), n()] } }; await wait(33); const q = A().rArm.quaternion.clone(); worst = Math.max(worst, THREE.MathUtils.radToDeg(q.angleTo(last))); last = q; }
    return worst < 15 || `jumped ${worst.toFixed(0)} degrees`;
  });

  await check('testSliderStillWorks', async () => {
    await see(none, 1500); const el = $('#bendArms'); el.value = 60; el.dispatchEvent(new Event('input')); await wait(200); const a = rig('rArm').deg;
    await see(bothOut); const b = rig('rArm').deg; await see(none, 1500); const c = rig('rArm').deg; el.value = 0; el.dispatchEvent(new Event('input'));
    return a === 60 && b < 6 && c === 60 || [a, b, c].join();
  });

  await check('offMidGesture', async () => { await see({ L: { u: right, f: upw } }); if (atRest('rArm')) return 'never moved'; setBox('armsOn', false); await wait(1300); const ok = atRest('rArm'), d = show(upperDir('rArm')); setBox('armsOn', true); return ok || d; });
  await check('cameraStopped', async () => { useTracker({ face, video, pose }); await see({ L: { u: right, f: upw } }); if (atRest('rArm')) return 'never moved'; useTracker(null); await wait(1300); const ok = atRest('rArm'), d = show(upperDir('rArm')); useTracker({ face, video, pose }); return ok || d; });

  await check('rateLimited', async () => {
    const rate = async v => { const el = $('#armsRate'); el.value = v; el.dispatchEvent(new Event('input')); await wait(300); poseCalls = 0; await wait(2000); return poseCalls / 2; };
    const lo = await rate('15'), hi = await rate('30'); return lo > 9 && lo < 17 && hi > lo * 1.4 && hi < 33 || `${lo} / ${hi} per second`;
  });
  await check('notOnFaceFrames', async () => {
    faceStep = 40; sameFrame = poseCalls = 0; await wait(2000); faceStep = 0; return sameFrame <= poseCalls * .25 && poseCalls > 20 || `${sameFrame} of ${poseCalls} in the same frame as the face`;
  });

  await check('skinArmStraight', async () => {
    $('#btnFigRemove').click(); await wait(300); await C._dbg.charsIdle(); await see({ L: { u: right, f: upw } }); const d = upperDir('rArm'), want = V(-4, 6, 0).normalize();
    return THREE.MathUtils.radToDeg(d.angleTo(want)) < 8 || show(d);
  });

  await check('loadFailureKeepsFace', async () => {
    const log = console.error; console.error = () => {}; let tries = 0;
    try { useTracker({ face, video, loadPose: async () => { tries++; throw new Error('offline'); } }); await wait(800); } finally { console.error = log; }
    faceCalls = 0; await wait(300); const txt = $('#armStatus').textContent;
    return tries === 1 && faceCalls > 3 && /couldn.t/i.test(txt) || `tries ${tries}, face calls ${faceCalls}, "${txt}"`;
  });
  await check('offWhileLoading', async () => {
    let closed = 0, done; useTracker({ face, video, loadPose: () => new Promise(r => { done = () => r({ ...pose, close: () => closed++ }); }) }); await wait(200);
    if (!/freeze/i.test($('#armStatus').textContent)) return 'no warning about the freeze: ' + $('#armStatus').textContent;
    setBox('armsOn', false); await wait(100); poseCalls = 0; done(); await wait(400);
    return closed === 1 && poseCalls === 0 || `closed ${closed}, calls ${poseCalls}`;
  });
  await check('offInDemoUnloads', async () => {
    let closed = 0; setBox('armsOn', true); useTracker({ face, video, pose: { ...pose, close: () => closed++ } }); await wait(200);
    S.trackMode = 'demo'; await wait(100); setBox('armsOn', false); await wait(100); S.trackMode = 'camera'; return closed === 1 || `closed ${closed} times`;
  });
  await check('thaiLabels', () => {
    const thai = /[฀-๿]/, bad = ['armsOn', 'armsRate'].filter(id => { const el = $('#' + id), txt = (el.closest('label') || el.parentElement.querySelector('label')).textContent.trim(); return !thai.test(txt) && !thai.test(C._dbg.TH[txt] || ''); });
    return !bad.length || bad.join();
  });

  setBox('armsOn', false); useTracker(null); S.trackMode = 'demo';
  return out;
})()
