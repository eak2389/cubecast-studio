// Page-side checks for roadmap item 2 (vowel mouth shapes from the camera). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/vowel_mouths.js', {cache:'no-store'})).text())
// Feeds made-up face scores through a stand-in tracker, so the whole path from camera result to model runs.
// Returns { name: true | 'why it failed' }. It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, { useTracker } = C._dbg, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };

  // fake camera: `scores` is what MediaPipe would report; null = no face in view
  let scores = {};
  const face = { detectForVideo: () => scores ? { faceBlendshapes: [{ categories: Object.entries(scores).map(([categoryName, score]) => ({ categoryName, score })) }], facialTransformationMatrixes: [] } : { faceBlendshapes: [] } };
  const video = { readyState: 4, get currentTime() { return performance.now(); } };
  const see = async (s, ms = 700) => { scores = s; await wait(ms); };
  const neutral = () => see({}, 900);

  const A = { jawOpen: .7 }, O = { jawOpen: .35, mouthFunnel: .7 }, U = { jawOpen: .2, mouthPucker: .8 };
  const I = { jawOpen: .2, mouthStretchLeft: .8, mouthStretchRight: .8 }, E = { jawOpen: .4, mouthStretchLeft: .7, mouthStretchRight: .7 };

  const template = async () => (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text();
  const load = async (txt, name = 'cubecast-template.bbmodel') => {
    if (C.figura) { $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle(); }
    const dt = new DataTransfer(); dt.items.add(new File([txt], name, { type: 'application/json' }));
    const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 60 && !C.figura; i++) await wait(100);
    await wait(200);
  };
  // MouthX (renamed below) is not a standard name, so the app leaves it alone: only standard parts count
  const mouthShown = () => C.figura.parts.filter(p => p.parentPart === C.figura.cc.mouth.group && p.group.visible && p.name !== 'MouthX').map(p => p.name).join('+');
  const watch = async (ms, fn) => { const end = performance.now() + ms; while (performance.now() < end) { await frame(); fn(performance.now()); } };

  S.lang = 'en'; S.mirror = true; S.invertYaw = false; S.awayEnabled = false; S.trackMode = 'camera'; S.vowelsOn = true; S.vowelSens = .5;
  await load(await template()); C.doAction('clearExpr');
  useTracker({ face, video });
  await neutral(); C.doAction('calibrate');

  await check('eachVowelShows', async () => {
    const got = {};
    for (const [v, s] of Object.entries({ A, O, U, I, E })) { await neutral(); await see(s); got[v] = mouthShown(); }
    const bad = Object.entries(got).filter(([v, m]) => m !== 'Mouth' + v);
    return !bad.length || JSON.stringify(got);
  });
  await check('closedMouthIgnoresShape', async () => { await neutral(); await see({ mouthPucker: .8 }); const m = mouthShown(); return m === 'MouthClosed' || m; });
  await check('unclearShapeFallsBack', async () => { await neutral(); await see({ jawOpen: .2 }); const m = mouthShown(); return ['MouthOpenSmall', 'MouthOpen'].includes(m) || m; });
  await check('smilingWideOpenIsA', async () => { await neutral(); await see({ jawOpen: .7, mouthSmileLeft: .9, mouthSmileRight: .9 }); const m = mouthShown(); return m === 'MouthA' || m; });
  await check('briefShapeIgnored', async () => {
    await neutral(); await see(A); const seen = new Set();
    scores = O; await wait(30); scores = A;
    await watch(300, () => seen.add(mouthShown()));
    return !seen.has('MouthO') || [...seen].join();
  });
  await check('switchesAtLowFrameRate', async () => {
    await neutral(); await see(A); let at = null, frames = 0; const t0 = performance.now();
    scores = O;
    await watch(400, now => { frames++; if (at === null && mouthShown() === 'MouthO') at = now - t0; });
    const fps = Math.round(frames / .4);
    return (at !== null && at <= 250) || `MouthO after ${at} ms at ${fps} fps`;
  });
  await check('switchOffKeepsOldMouth', async () => {
    S.vowelsOn = false; await neutral(); await see(A); const m = mouthShown(); S.vowelsOn = true;
    return m === 'MouthOpen' || m;
  });
  await check('missingVowelFallsBack', async () => {
    const json = JSON.parse(await template());
    const el = json.elements.find(e => e.name === 'MouthO'); if (!el) return 'template has no MouthO element';
    el.name = 'MouthX';
    await load(JSON.stringify(json), 'no-o.bbmodel');
    await neutral(); await see(O); const o = mouthShown();
    await neutral(); await see(A); const a = mouthShown();
    await load(await template()); await neutral();
    return (['MouthOpen', 'MouthOpenSmall'].includes(o) && a === 'MouthA') || `O shows ${o}, A shows ${a}`;
  });
  await check('recenterIsRest', async () => {
    const pushed = { jawOpen: .2, mouthPucker: .5 };
    await neutral(); C.doAction('calibrate'); await see(pushed); const before = mouthShown();
    await see({ mouthPucker: .3 }); C.doAction('calibrate'); await neutral(); await see(pushed); const after = mouthShown();
    await neutral(); C.doAction('calibrate');
    return (before === 'MouthU' && after !== 'MouthU') || `before recenter ${before}, after ${after}`;
  });
  await check('faceLostClearsVowel', async () => {
    await neutral(); await see(A); if (C._dbg.vowel !== 'a') return 'A not picked: ' + C._dbg.vowel;
    scores = null; await wait(300); const v = C._dbg.vowel; scores = {};
    return v === null || 'still ' + v;
  });
  await check('hotkeyFaceStillTalksVowel', async () => {
    const sad = S.expressions.find(e => e.id === 'e8'), was = sad.mouth;
    sad.mouth = 'track'; C.triggerExpr('e8', 'down');
    await neutral(); await see(O); const m = mouthShown();
    C.triggerExpr('e8', 'down'); sad.mouth = was;
    return m === 'MouthO' || m;
  });
  await check('forcedOpenMouthIgnoresVowel', async () => { // Happy and Surprised set the mouth open themselves: that stays MouthOpen, whatever the real lips do
    await neutral(); await see({ mouthSmileLeft: .8, mouthSmileRight: .8 }, 300);
    C.triggerExpr('e4', 'down'); await wait(400); const happy = mouthShown();
    C.doAction('clearExpr'); await neutral(); await see(O, 300);
    C.triggerExpr('e6', 'down'); await wait(400); const surprised = mouthShown(); C.doAction('clearExpr');
    return (happy === 'MouthOpen' && surprised === 'MouthOpen') || `Happy shows ${happy}, Surprised shows ${surprised}`;
  });
  await check('firstVowelNeedsHold', async () => { // from the plain open mouth, a 30 ms flash of a vowel never shows
    await neutral(); await see({ jawOpen: .2 }); const seen = new Set();
    scores = I; await wait(30); scores = { jawOpen: .2 };
    await watch(300, () => seen.add(mouthShown()));
    return !seen.has('MouthI') || [...seen].join();
  });
  await check('weakerVowelKeptNotDropped', async () => { // a vowel that fades a little below the start line stays, so it doesn't flicker
    await neutral(); await see(I); const strong = mouthShown();
    await see({ jawOpen: .2, mouthStretchLeft: .27, mouthStretchRight: .27 }); const weaker = mouthShown();
    return (strong === 'MouthI' && weaker === 'MouthI') || `strong ${strong}, weaker ${weaker}`;
  });
  await check('autoSurprisedStillWins', async () => {
    await neutral(); await see({ browInnerUp: .9, browOuterUpLeft: .9, browOuterUpRight: .9, eyeWideLeft: .8, eyeWideRight: .8, jawOpen: .6 });
    const m = mouthShown(); return m === 'MouthSurprised' || m;
  });
  await check('oldSettingsGetDefaults', () => { // saved settings are laid over DEFAULTS, so a key missing from an old save takes its value from here
    const d = C._dbg.DEFAULTS; return (d.vowelsOn === true && d.vowelSens === .5) || JSON.stringify({ vowelsOn: d.vowelsOn, vowelSens: d.vowelSens });
  });

  await check('thaiLabels', () => {
    const thai = /[฀-๿]/, bad = ['vowelsOn', 'vowelSens'].filter(id => { const el = $('#' + id); if (!el) return true; const txt = (el.closest('label') || el.parentElement.querySelector('label')).textContent.trim(); return !thai.test(txt) && !thai.test(C._dbg.TH[txt] || ''); });
    return !bad.length || 'no Thai for ' + bad.join();
  });
  await check('uiDrivesSetting', () => {
    const el = $('#vowelsOn'); if (!el) return 'no #vowelsOn';
    const was = S.vowelsOn; el.click(); const flipped = S.vowelsOn === !was; el.click();
    return (flipped && S.vowelsOn === was) || `clicking gave ${!was ? 'no change' : S.vowelsOn}`;
  });

  useTracker(null); S.trackMode = 'demo'; $('#btnFigRemove').click(); await wait(150); await C._dbg.charsIdle();
  return out;
})()
