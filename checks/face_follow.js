// Page-side checks for roadmap item 1 (pupils, brows, automatic expressions). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/face_follow.js', {cache:'no-store'})).text())
// Feeds made-up face scores through a stand-in tracker, so the whole path from camera result to model runs.
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, { THREE, useTracker } = C._dbg, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const setBox = (id, on) => { const el = $('#' + id); if (el.checked !== on) el.click(); };
  const setRange = (id, v) => { const el = $('#' + id); el.value = v; el.dispatchEvent(new Event('input')); };

  // fake camera: `scores` is what MediaPipe would report; null = no face in view
  let scores = {};
  const face = { detectForVideo: () => scores ? { faceBlendshapes: [{ categories: Object.entries(scores).map(([categoryName, score]) => ({ categoryName, score })) }], facialTransformationMatrixes: [] } : { faceBlendshapes: [] } };
  const video = { readyState: 4, get currentTime() { return performance.now(); } };
  const see = async (s, ms = 700) => { scores = s; await wait(ms); };
  const ownLeft = { eyeLookOutLeft: .6, eyeLookInRight: .6 }, ownRight = { eyeLookInLeft: .6, eyeLookOutRight: .6 }; // where the user looks, in their own left/right
  const up = { eyeLookUpLeft: .6, eyeLookUpRight: .6 }, closedEyes = { eyeBlinkLeft: 1, eyeBlinkRight: 1 };
  const smile = { mouthSmileLeft: .9, mouthSmileRight: .9 }, shock = { browInnerUp: .9, browOuterUpLeft: .9, browOuterUpRight: .9, eyeWideLeft: .8, eyeWideRight: .8, jawOpen: .6 };
  const angry = { browDownLeft: .9, browDownRight: .9 };

  const loadTemplate = async () => {
    if (C.figura) { $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle(); }
    const txt = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text();
    const dt = new DataTransfer(); dt.items.add(new File([txt], 'cubecast-template.bbmodel', { type: 'application/json' }));
    const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 60 && !C.figura; i++) await wait(100);
    await wait(200);
  };
  const boxInHead = o => { // an object's box in the head's frame: +x = screen right, +y = up
    C.avatar.root.updateMatrixWorld(true);
    const inv = C.avatar.head.matrixWorld.clone().invert(), b = new THREE.Box3();
    o.traverse(m => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); });
    return b;
  };
  const centre = o => boxInHead(o).getCenter(new THREE.Vector3());
  const eye = side => C.figura.cc.eyes[side];
  const gaze = side => centre(eye(side).pupil.group).sub(centre(eye(side).back.group)); // pupil relative to the eye background
  const near = (a, b, tol = .05) => Math.abs(a - b) < tol;
  const shownIn = part => C.figura.parts.filter(p => p.parentPart === part && p.group.visible).map(p => p.name).join('+');
  const mouthShown = () => shownIn(C.figura.cc.mouth.group), eyeShown = () => shownIn(eye('right').group);
  const neutral = () => see({}, 900);

  S.lang = 'en'; S.mirror = true; S.invertYaw = false; S.awayEnabled = false; S.trackMode = 'camera';
  await loadTemplate(); C.doAction('clearExpr');
  useTracker({ face, video });
  await neutral();

  await check('pupilCentredAtRest', () => ['right', 'left'].every(s => near(gaze(s).x, 0) && near(gaze(s).y, 0)) || JSON.stringify([gaze('right'), gaze('left')]));

  await check('pupilFollowsGaze', async () => {
    await see(ownLeft); const l = [gaze('right').x, gaze('left').x]; // like a mirror: your left is screen left
    if (!l.every(x => x < -.2)) return 'mirror, look left: ' + l;
    await see(ownRight); const r = [gaze('right').x, gaze('left').x];
    if (!r.every(x => x > .2)) return 'mirror, look right: ' + r;
    S.mirror = false; await see(ownLeft); const n = gaze('right').x; S.mirror = true;
    if (!(n > .2)) return 'not mirrored, look left: ' + n;
    S.invertYaw = true; await see(ownLeft); const f = gaze('right').x; S.invertYaw = false;
    if (!(f > .2)) return 'flip left/right, look left: ' + f;
    await see(up); return gaze('right').y > .1 || 'look up: ' + gaze('right').y;
  });

  await check('pupilStaysInEyeBack', async () => {
    S.gazeAmount = 2;
    try {
      for (const g of [ownLeft, ownRight, { ...ownLeft, ...up }, { ...ownRight, eyeLookDownLeft: 1, eyeLookDownRight: 1 }]) {
        await see(Object.fromEntries(Object.keys(g).map(k => [k, 1])), 500);
        for (const s of ['right', 'left']) {
          const b = boxInHead(eye(s).back.group), p = centre(eye(s).pupil.group);
          if (p.x < b.min.x || p.x > b.max.x || p.y < b.min.y || p.y > b.max.y) return `${s} pupil centre outside EyeBack for ${Object.keys(g)}`;
          // what is drawn outside is clipped: the planes must sit on EyeBack's edges
          const mats = []; eye(s).pupil.group.traverse(o => o.isMesh && mats.push(...[].concat(o.material)));
          const m = mats.find(x => x.visible); if (m.clippingPlanes?.length !== 4) return 'no clipping planes on the pupil';
          const H = C.avatar.head, mid = () => b.getCenter(new THREE.Vector3());
          if (!m.clippingPlanes.every(q => q.distanceToPoint(H.localToWorld(mid())) > 0)) return 'the eye itself is clipped';
          for (const [axis, v] of [['x', b.max.x + .1], ['x', b.min.x - .1], ['y', b.max.y + .1], ['y', b.min.y - .1]]) {
            const w = mid(); w[axis] = v; H.localToWorld(w);
            if (!m.clippingPlanes.some(q => q.distanceToPoint(w) < 0)) return `not clipped past the edge ${axis}=${v}`;
          }
          const back = []; eye(s).back.group.traverse(o => o.isMesh && back.push(...[].concat(o.material)));
          if (back.some(x => x.clippingPlanes?.length)) return 'EyeBack shares the clipped material';
        }
      }
      return true;
    } finally { S.gazeAmount = 1; }
  });

  await check('gazeHoldsInBlink', async () => {
    await see(ownRight); const before = gaze('right').x;
    await see({ ...closedEyes, eyeLookDownLeft: .9, eyeLookDownRight: .9 }, 250);
    const g = gaze('right'); return near(g.x, before, .08) && near(g.y, 0, .08) || `${before} -> ${g.x}, ${g.y}`;
  });

  await check('gazeReturnsWhenFaceLost', async () => {
    await see(ownRight); await see(null, 900); if (!near(gaze('right').x, 0)) return 'face lost: ' + gaze('right').x;
    await see(ownRight); useTracker(null); await wait(900); const x = gaze('right').x; useTracker({ face, video });
    return near(x, 0) || 'camera stopped: ' + x;
  });

  await check('recenterZeroesGaze', async () => {
    const aside = { eyeLookOutLeft: .3, eyeLookInRight: .3, browDownLeft: .3, browDownRight: .3 };
    await see(aside); if (near(gaze('right').x, 0)) return 'no gaze before recentring';
    const low = centre(C.figura.cc.brows.right.group).y;
    C.doAction('calibrate'); await wait(700); const x = gaze('right').x, y = centre(C.figura.cc.brows.right.group).y;
    await neutral(); C.doAction('calibrate'); await wait(500);
    return near(x, 0) && y > low + .05 || `gaze ${x}, brow ${low} -> ${y}`;
  });

  await check('gazeOffStaysCentred', async () => {
    setBox('gazeOn', false); await see(ownRight); const x = gaze('right').x; setBox('gazeOn', true);
    await see(ownRight); return near(x, 0) && gaze('right').x > .2 || `off ${x}, on ${gaze('right').x}`;
  });

  await check('pupilDirectionWithFlip', async () => {
    S.figuraOffsets = { [eye('right').pupil.path]: [0, .2, 0] };
    $('#figuraFlip').click();
    try { await see(ownRight); const a = gaze('right').x; await neutral(); const c = gaze('right'); return a > .2 && near(c.x, 0) && near(c.y, .2) || `flipped: ${a}, rest ${c.x}, ${c.y}`; }
    finally { S.figuraOffsets = {}; $('#figuraFlip').click(); }
  });

  // an iris drawn against the nose side of the eye: it must not slide out of sight when there is room on its other side
  await check('pupilAtEdgeIsNotCutOff', async () => {
    const boxes = () => [boxInHead(eye('right').pupil.group), boxInHead(eye('right').back.group)];
    S.figuraOffsets = { [eye('right').pupil.path]: [.5, 0, 0] }; $('#figuraMode').dispatchEvent(new Event('change')); // pupil touches the screen-right edge
    try {
      await see(ownRight); const [p, b] = boxes(); if (p.max.x > b.max.x + .02) return `looking right: ${(p.max.x - b.max.x).toFixed(2)} cut off`;
      await see(ownLeft); const [q] = boxes(); return q.min.x < p.min.x - .5 || 'looking left barely moves: ' + (p.min.x - q.min.x);
    } finally { S.figuraOffsets = {}; $('#figuraMode').dispatchEvent(new Event('change')); await neutral(); }
  });

  await check('browsFollow', async () => {
    const y = s => centre(C.figura.cc.brows[s].group).y; await neutral(); const r0 = y('right'), l0 = y('left');
    await see({ browInnerUp: .8, browOuterUpLeft: .8, browOuterUpRight: .8 }); if (!(y('right') > r0 + .2 && y('left') > l0 + .2)) return 'up: ' + [y('right') - r0, y('left') - l0];
    await see({ browDownLeft: .9 }); // mirror: your left brow is the screen-left one = the character's right
    if (!(y('right') < r0 - .1 && near(y('left'), l0))) return 'own left down: ' + [y('right') - r0, y('left') - l0];
    setBox('browsOn', false); await wait(400); const off = y('right'); setBox('browsOn', true); await neutral();
    return near(off, r0) || 'switched off: ' + (off - r0);
  });

  await check('demoMovesPupils', async () => {
    S.trackMode = 'demo'; const seen = []; for (let i = 0; i < 14; i++) { await wait(300); seen.push(gaze('right').x); } S.trackMode = 'camera'; await neutral();
    const range = Math.max(...seen) - Math.min(...seen); return range > .2 || 'range ' + range;
  });

  /* ---- automatic expressions ---- */
  await check('autoSmileShows', async () => {
    await neutral(); if (mouthShown() !== 'MouthClosed') return 'neutral shows ' + mouthShown();
    await see(smile); const m = mouthShown(), F = C.composeFace(performance.now()); await neutral();
    return m === 'MouthSmile' && F.auto === true && !F.fx.blush && mouthShown() === 'MouthClosed' || `${m}, auto ${F.auto}, after: ${mouthShown()}`;
  });
  await check('autoSmileKeepsEyes', async () => {
    await see({ ...smile, ...ownRight }); const e = eyeShown(), x = gaze('right').x; return e === 'EyeBack+Pupil' && x > .2 || `${e}, ${x}`;
  });
  await check('autoSmileSquintHappyEyes', async () => {
    await see({ ...smile, eyeBlinkLeft: .42, eyeBlinkRight: .42 }); const e = eyeShown(); return e === 'EyeHappy' || e;
  });
  await check('autoSurprisedMouth', async () => { await neutral(); await see(shock); const m = mouthShown(); return m === 'MouthSurprised' || m; });
  await check('angrySadOffByDefault', async () => {
    await neutral(); await see(angry); if (mouthShown() !== 'MouthClosed') return 'shown while off: ' + mouthShown();
    setBox('autoAngry', true); await wait(700); const m = mouthShown(); setBox('autoAngry', false); await wait(800);
    if (m !== 'MouthAngry' || mouthShown() !== 'MouthClosed') return `on: ${m}, off again: ${mouthShown()}`;
    await neutral(); setBox('autoSad', true); await see({ mouthFrownLeft: .7, mouthFrownRight: .7, browInnerUp: .5 }); const s = [mouthShown(), eyeShown()].join(); setBox('autoSad', false); await neutral();
    return s === 'MouthSad,EyeSad' || 'sad: ' + s;
  });
  await check('shortTwitchIgnored', async () => {
    await neutral(); scores = smile; await wait(120); scores = {}; let seen = false;
    for (let i = 0; i < 20; i++) { await wait(25); seen ||= mouthShown() === 'MouthSmile'; }
    return !seen || 'a 0.12 s smile showed';
  });
  await check('hotkeyWins', async () => {
    await see(smile); C.triggerExpr('e8', 'down'); await wait(300); const F = C.composeFace(performance.now()), m = mouthShown(); C.triggerExpr('e8', 'down'); await wait(300);
    if (F.face !== 'sad' || F.auto || m !== 'MouthSad') return `during: ${F.face} ${F.auto} ${m}`;
    if (mouthShown() !== 'MouthSmile') return 'after the hotkey: ' + mouthShown();
    C.triggerExpr('e1', 'down'); await wait(200); const w = C.composeFace(performance.now()).face; C.triggerExpr('e1', 'up'); // Wink has no face shape of its own
    return w === 'none' || 'during Wink: ' + w;
  });
  await check('autoEndsWhenFaceLost', async () => {
    await see(smile); await see(null, 400); if (C.composeFace(performance.now()).face !== 'none') return 'still on without a face';
    await see(smile); S.trackMode = 'demo'; await wait(200); const f = C.composeFace(performance.now()).face; S.trackMode = 'camera'; return f === 'none' || 'still on in demo mode: ' + f;
  });
  await check('sensitivityMatters', async () => {
    const weak = { mouthSmileLeft: .4, mouthSmileRight: .4 }; await neutral(); setRange('autoSens', .1); await see(weak); const lo = mouthShown();
    setRange('autoSens', .9); await see(weak); const hi = mouthShown(); setRange('autoSens', .5); await neutral();
    return lo === 'MouthClosed' && hi === 'MouthSmile' || `${lo} / ${hi}`;
  });
  await check('oldSettingsGetDefaults', () => { // saved settings are laid over DEFAULTS, so a key missing from an old save takes its value from here
    const d = C._dbg.DEFAULTS, want = { gazeOn: true, gazeAmount: 1, browsOn: true, autoSmile: true, autoSurprised: true, autoAngry: false, autoSad: false, autoSens: .5 };
    const bad = Object.keys(want).filter(k => d[k] !== want[k]); return !bad.length || bad.join();
  });
  await check('thaiLabels', () => {
    const ids = ['gazeOn', 'gazeAmount', 'browsOn', 'autoSmile', 'autoSurprised', 'autoAngry', 'autoSad', 'autoSens'];
    const thai = /[฀-๿]/, bad = ids.filter(id => { const el = $('#' + id), txt = (el.closest('label') || el.parentElement.querySelector('label')).textContent.trim(); return !thai.test(txt) && !thai.test(C._dbg.TH[txt] || ''); });
    return !bad.length || 'no Thai for ' + bad.join();
  });

  useTracker(null); S.trackMode = 'demo'; $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle();
  return out;
})()
