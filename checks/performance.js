// Page-side checks for roadmap item 3 (performance mode). Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/performance.js', {cache:'no-store'})).text())
// Uses stand-ins for the camera and the tracker. Returns { name: true | 'why it failed' }.
// It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const set = (id, v) => { const el = $('#' + id); if (el.type === 'checkbox') { if (el.checked !== v) el.click(); } else { el.value = v; el.dispatchEvent(new Event('input')); } };
  const press = name => $(`#perfSeg [data-perf="${name}"]`).click(), lit = () => [...document.querySelectorAll('#perfSeg .on')].map(b => b.dataset.perf).join();
  const values = () => [S.fpsCap, S.faceRate, S.armsRate, S.renderScale].join();
  const canvas = $('#stage canvas');

  /* ---- the rate limiter, on a made-up clock ---- */
  await check('capIsAnAverage', () => {
    const run = (screen, cap, jitter = 0) => { // how many of a second's frames get through, over 20 s
      const due = D.makePacer(); let n = 0; for (let i = 0; i < screen * 20; i++) if (due(1000 + i * 1000 / screen + (i % 3 - 1) * jitter, cap)) n++; return n / 20;
    };
    const bad = [];
    for (const [screen, cap, want] of [[144, 60, 60], [144, 30, 30], [240, 60, 60], [75, 60, 60], [60, 60, 60], [59.94, 60, 59.94], [60.05, 60, 60.05], [61, 60, 61], [60, 30, 30], [60, 20, 20], [30, 20, 20], [30, 15, 15], [50, 60, 50], [144, 0, 144]])
      for (const jitter of [0, 1]) { const got = run(screen, cap, jitter); if (Math.abs(got - want) > want * .02) bad.push(`${screen} Hz capped to ${cap}: ${got.toFixed(1)}`); }
    return !bad.length || bad.join('; ');
  });
  await check('capRecoversAfterAPause', () => {
    const due = D.makePacer(); let t = 0; for (let i = 0; i < 200; i++) due(t += 7, 30);
    t += 5000; let n = 0; for (let i = 0; i < 143; i++) if (due(t += 7, 30)) n++; return n >= 28 && n <= 36 || `${n} frames in the second after a pause`;
  });

  /* ---- settings ---- */
  await check('oldSettingsStartBalanced', () => {
    const fresh = D.readSettings({}), old = D.readSettings({ armsRate: 30, earSize: 1.2 }), own = D.readSettings({ fpsCap: 30, faceRate: 0, armsRate: 30, renderScale: .5 });
    const v = s => [s.fpsCap, s.faceRate, s.armsRate, s.renderScale].join();
    return v(fresh) === '60,30,20,1' && v(old) === '60,30,20,1' && v(D.readSettings({ fpsCap: 60, faceRate: 20, armsRate: 15, renderScale: 1 })) === '60,30,20,1' && old.earSize === 1.2 && v(own) === '30,0,30,0.5' || [v(fresh), v(old), v(own)].join(' / ');
  });
  await check('presetsSetTheValues', () => {
    const got = ['smooth', 'light', 'balanced'].map(p => { press(p); return `${values()}:${lit()}:${$('#fpsCap').value}/${$('#faceRate').value}/${$('#armsRate').value}/${$('#renderScale').value}`; }).join(' ');
    return got === '0,0,30,1:smooth:0/0/30/1 30,15,15,0.75:light:30/15/15/0.75 60,30,20,1:balanced:60/30/20/1' || got;
  });
  await check('ownMixLightsNoButton', () => {
    press('balanced'); const a = $('#perfHint').textContent; set('faceRate', '10'); const mixed = lit(), b = $('#perfHint').textContent; set('faceRate', '30');
    return mixed === '' && a && b && a !== b && lit() === 'balanced' && S.faceRate === 30 || `mixed: "${mixed}", then "${lit()}", ${typeof S.faceRate}`;
  });
  await check('avatarFileLeavesPerformanceAlone', () => {
    const next = D.readAvatarData({ ...JSON.parse(JSON.stringify(S)), fpsCap: 30, faceRate: 10, armsRate: 30, renderScale: .5, swingOn: false, trackOn: 'cpu' });
    const leaked = ['fpsCap', 'faceRate', 'armsRate', 'renderScale', 'swingOn', 'trackOn'].filter(k => k in next); return !leaked.length || leaked.join();
  });
  await check('avatarFileCarriesNoPerformance', async () => {
    let text = null; const real = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = b => { text = b.text(); return 'blob:none'; }; HTMLAnchorElement.prototype.click = () => {};
    try { $('#btnSaveAvatar').click(); await wait(100); } finally { URL.createObjectURL = real; HTMLAnchorElement.prototype.click = click; }
    const saved = JSON.parse(await text), leaked = ['fpsCap', 'faceRate', 'armsRate', 'renderScale', 'swingOn', 'trackOn'].filter(k => k in saved); return 'expressions' in saved && !leaked.length || leaked.join();
  });

  /* ---- drawing ---- */
  const drawn = async (ms = 1500) => { const n = D.renderer.info.render.frame, t = performance.now(); await wait(ms); return (D.renderer.info.render.frame - n) * 1000 / (performance.now() - t); };
  await check('drawingIsCapped', async () => {
    set('fpsCap', '0'); await wait(200); const free = await drawn(); set('fpsCap', '30'); await wait(200); const capped = await drawn(); press('balanced');
    return free > 40 && capped > 27 && capped < 33 || `no limit: ${free.toFixed(1)}, limit 30: ${capped.toFixed(1)}`;
  });
  await check('realRateIsShown', async () => {
    set('fpsCap', '30'); await wait(2500); const shown = parseInt($('#perfFps').textContent); press('balanced'); return Math.abs(shown - 30) <= 3 || 'shown: ' + $('#perfFps').textContent;
  });
  await check('sharpnessChangesTheCanvas', async () => {
    press('smooth'); await wait(100); const full = canvas.width; press('light'); await wait(100); const less = canvas.width, css = canvas.getBoundingClientRect().width; press('balanced'); await wait(100);
    return Math.abs(less - full * .75) <= 1 && Math.abs(css - $('#stage').getBoundingClientRect().width) < 1 && canvas.width === full || `${full} → ${less} → ${canvas.width}, on the page ${css}`;
  });
  await check('savedPictureStaysSharp', async () => {
    const size = async p => { press(p); await wait(100); let w = 0; const click = HTMLAnchorElement.prototype.click; let href; HTMLAnchorElement.prototype.click = function () { href = this.href; };
      try { $('#btnShot').click(); } finally { HTMLAnchorElement.prototype.click = click; } const i = new Image(); i.src = href; await i.decode(); return i.width + 'x' + i.height; };
    const full = await size('smooth'), light = await size('light'); press('balanced'); return full === light || `${full} → ${light}`;
  });

  /* ---- tracking ---- */
  let faceCalls = 0, seen = true, yaw = 0, step = 1000 / 30; // the fake camera gives 30 pictures a second
  const matrix = () => new D.THREE.Matrix4().makeRotationY(yaw).toArray();
  const face = { detectForVideo: () => { faceCalls++; return seen ? { faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: [{ data: matrix() }] } : { faceBlendshapes: [] }; } };
  const video = { readyState: 4, get currentTime() { return Math.floor(performance.now() / step); }, play: async () => {} };
  S.trackMode = 'camera'; S.awayEnabled = false; D.useTracker({ face, video });
  await check('faceIsTrackedLessOften', async () => {
    const rate = async v => { set('faceRate', v); await wait(300); faceCalls = 0; const t = performance.now(); await wait(2000); return faceCalls * 1000 / (performance.now() - t); };
    set('fpsCap', '0'); const all = await rate('0'), twenty = await rate('20'), ten = await rate('10'); set('fpsCap', '30'); const low = await rate('15'); press('balanced');
    return all > 25 && all < 33 && twenty > 17 && twenty < 22 && ten > 8.5 && ten < 11.5 && low > 13 && low < 17 || [all, twenty, ten, low].map(x => x.toFixed(1)).join(' / ');
  });

  const media = navigator.mediaDevices; let opened = []; const live = () => opened.filter(t => !t.stopped).length;
  media.getUserMedia = async () => { const tr = Object.assign(new EventTarget(), { stopped: false, stop() { this.stopped = true; } }); opened.push(tr); return { getTracks: () => [tr], getVideoTracks: () => [tr] }; };
  await check('deviceChangeRestartsTracking', async () => {
    const made = []; const loadFace = async on => { await wait(80); const f = { ...face, on, closed: 0, close() { this.closed++; } }; made.push(f); return f; };
    D.useTracker({ face: null, video, loadFace }); $('#btnCam').textContent = 'Stop camera'; $('#btnCam').click(); $('#btnCam').click(); await wait(300);
    const first = made.map(f => f.on).join(); set('trackOn', 'cpu'); await wait(300); const second = made.map(f => f.on + f.closed).join();
    set('trackOn', 'gpu'); set('trackOn', 'cpu'); set('trackOn', 'gpu'); await wait(900); const open = made.filter(f => !f.closed); faceCalls = 0; await wait(300);
    const cam = live(), ok = first === 'gpu' && second === 'gpu1,cpu0' && open.length === 1 && open[0].on === 'gpu' && cam === 1 && faceCalls > 2;
    $('#btnCam').click(); set('trackOn', 'cpu'); await wait(300); const off = live(); set('trackOn', 'gpu'); await wait(200);
    return ok && off === 0 || `${first} | ${second} | open: ${open.map(f => f.on)} | cameras ${cam}, calls ${faceCalls} | with the camera off: ${off}`;
  });
  await check('deviceChangeReloadsArms', async () => {
    const made = []; set('armsOn', true);
    D.useTracker({ face, video, loadFace: async () => face, loadPose: async on => { const p = { on, closed: 0, detectForVideo: () => ({}), close() { this.closed++; } }; made.push(p); return p; } }); await wait(300);
    set('trackOn', 'cpu'); await wait(500); const r = made.map(p => p.on + p.closed).join(); set('trackOn', 'gpu'); await wait(300); set('armsOn', false); return r === 'gpu1,cpu0' || r;
  });
  delete media.getUserMedia;

  /* ---- the same movement at every frame rate ---- */
  const head = () => C.avatar.head.rotation.y;
  D.useTracker({ face, video }); set('smoothing', 0);
  await check('driftBackIsTheSame', async () => {
    const half = async cap => { // ms until a lost face has come half way back to the centre
      set('fpsCap', cap); set('faceRate', '0'); seen = true; yaw = .6; await wait(900); const from = head(), t = performance.now(); seen = false; yaw = 0;
      while (Math.abs(head()) > Math.abs(from) / 2 && performance.now() - t < 5000) await new Promise(r => requestAnimationFrame(r)); seen = true; return from ? performance.now() - t : NaN;
    };
    const free = await half('0'), slow = await half('30'); return free > 150 && free < 450 && Math.abs(slow / free - 1) < .3 || `${free.toFixed(0)} ms, at 30 fps ${slow.toFixed(0)} ms`;
  });
  D.useTracker(null); S.trackMode = 'off'; S.physics = 1; set('tail', 'cat'); await wait(300);
  const tail = () => C.avatar.tailSegs[3].rotation.y;
  const hopPeak = async () => { // how far a big hop throws the tail; the tail also sways slowly, so always hop at the same moment of the sway
    const frame = () => new Promise(r => requestAnimationFrame(r)), turn = 2000 * Math.PI / 2.2; let sum = 0;
    for (let i = 0; i < 2; i++) {
      do await frame(); while (performance.now() % turn > 25);
      const base = tail(), t0 = performance.now(); let low = 0; C.doAction('bighop');
      while (performance.now() - t0 < 500) { await frame(); low = Math.min(low, tail() - base); }
      sum -= low / 2;
    }
    return sum;
  };
  await check('tailKickIsTheSame', async () => {
    set('fpsCap', '0'); const free = await hopPeak(); set('fpsCap', '30'); const slow = await hopPeak(); press('balanced');
    return free > .1 && Math.abs(slow / free - 1) < .2 || `${free.toFixed(3)}, at 30 fps ${slow.toFixed(3)}`;
  });
  await check('swingOffIsStill', async () => {
    const moves = async () => { let lo = 9, hi = -9; C.doAction('hop'); const t = performance.now(); while (performance.now() - t < 700) { await new Promise(r => requestAnimationFrame(r)); lo = Math.min(lo, tail()); hi = Math.max(hi, tail()); } return hi - lo; };
    const on = await moves(); set('swingOn', false); await wait(1500); const off = await moves(); set('swingOn', true); await wait(100); return on > .02 && off < .002 || `on ${on.toFixed(3)}, off ${off.toFixed(4)}`;
  });
  await check('swingOffStopsTheModelsHair', async () => {
    const m = JSON.parse(await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text());
    const headGroup = (m.groups || []).find(g => g.name === 'Head') || (function find(l) { for (const n of l) { if (n.name === 'Head') return n; const r = n.children && find(n.children); if (r) return r; } })(m.outliner);
    headGroup.name = 'Head'; const cube = { ...JSON.parse(JSON.stringify(m.elements.find(e => e.from))), uuid: 'swing-cube', name: 'lock', from: [-1, 14, 5], to: [1, 26, 6], origin: [0, 26, 5] }; m.elements.push(cube);
    const g = { uuid: 'swing-group', name: 'HairBack', origin: [0, 26, 5], rotation: [0, 0, 0] }, node = m.groups ? { uuid: g.uuid, children: [cube.uuid] } : { ...g, children: [cube.uuid] }; if (m.groups) m.groups.push(g);
    m.outliner.push(node);
    const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(m)], 'hair.bbmodel', { type: 'application/json' })); const inp = $('#figFiles'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); await wait(1200);
    const running = () => C.figura.parts.filter(p => p.phys?.started).length; const on = running(); set('swingOn', false); await wait(300); const off = running(); set('swingOn', true); await wait(300); const again = running();
    $('#btnFigRemove').click(); return on > 0 && off === 0 && again === on || `swinging parts: ${on}, off ${off}, on again ${again}`;
  });

  await check('panelIsTranslated', () => {
    const bad = [];
    const box = $('#perfBox'); for (const el of box.querySelectorAll('button, label, option, summary, p')) for (const n of el.childNodes) if (n.nodeType === 3) { const s = n.textContent.trim(); if (/[a-z]{3}/i.test(s) && !(s in D.TH) && !/fps$/.test(s)) bad.push(s); }
    for (const p of ['smooth', 'balanced', 'light']) { press(p); if (!($('#perfHint').textContent in D.TH)) bad.push($('#perfHint').textContent); } press('balanced');
    return !bad.length || bad.join(' | ');
  });
  return out;
})()
