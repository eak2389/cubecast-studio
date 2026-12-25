// Page-side checks for things that go wrong around the avatar: broken files, an unplugged camera, lost key releases.
// Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/robustness.js', {cache:'no-store'})).text())
// Uses stand-ins for the camera and microphone, never the real ones. Returns { name: true | 'why it failed' }.
// It changes saved settings and the loaded model: reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, { useTracker } = C._dbg, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const key = (type, code, mods = {}) => dispatchEvent(new KeyboardEvent(type, { code, key: code, ctrlKey: !!mods.ctrl, altKey: !!mods.alt, bubbles: true }));
  const exOn = id => $(`#exList [data-ex="${id}"]`).classList.contains('on');
  const choose = async (sel, name, text, ms = 400) => {
    const dt = new DataTransfer(); dt.items.add(new File([text], name, { type: 'application/json' }));
    const inp = $(sel); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); await wait(ms);
  };
  const toastText = () => $('#toast').textContent;
  const template = await (await fetch('examples/cubecast-template.bbmodel', { cache: 'no-store' })).text();

  S.lang = 'en'; S.awayEnabled = false; if (C.figura) { $('#btnFigRemove').click(); await wait(200); await C._dbg.charsIdle(); }
  window.confirm = () => true; $('#btnResetKeys').click();

  /* ---- model and avatar files ---- */
  await check('brokenModelKeepsTheOldOne', async () => {
    await choose('#figFiles', 'good.bbmodel', template, 800);
    const old = C.figura; if (!old) return 'template did not load';
    const bad = [];
    for (const [name, text] of [['not json', 'oops'], ['null', 'null'], ['no parts', '{"meta":{}}'], ['broken cube', '{"elements":[{"uuid":"a","name":"x"}],"outliner":["a"]}']]) {
      $('#toast').textContent = ''; await choose('#figFiles', 'bad.bbmodel', text);
      if (C.figura !== old || !old.root.parent) bad.push(`${name}: the old model is gone`); else if (!toastText()) bad.push(`${name}: no message`);
    }
    return !bad.length || bad.join('; ');
  });
  await check('newestModelWins', async () => {
    // the slow (large) one is chosen first and finishes last
    const slow = JSON.parse(template); slow.name = 'slow'; const T = slow.textures[0]; slow.textures = Array.from({ length: 60 }, () => ({ ...T }));
    choose('#figFiles', 'slow.bbmodel', JSON.stringify(slow)); await choose('#figFiles', 'fast.bbmodel', template, 1200);
    const inScene = C.avatar.hop.children.filter(o => o.children.some(c => /^(slow|fast)$/.test(c.name))).length;
    return C.figura.files[0].name === 'fast.bbmodel' && inScene === 1 || `showing ${C.figura.files[0].name}, ${inScene} models in the scene`;
  });
  await check('moveBoxForgetsAGroupThatIsGone', async () => {
    const shown = () => $('#figOffBox').style.display !== 'none';
    $('#figParts .fsel').click(); const before = shown(); await choose('#figFiles', 'other.bbmodel', template.replaceAll('"Head"', '"Head2"').replaceAll('"name":"cubecast', '"name":"other'), 800);
    return before && !shown() || `box before: ${before}, after another model: ${shown()} (${$('#figOffName').textContent})`;
  });
  if (C.figura) { $('#btnFigRemove').click(); await wait(200); await C._dbg.charsIdle(); }

  await check('wrongAvatarFileChangesNothing', async () => {
    const before = JSON.stringify({ ...S, skin: null }), bad = [];
    for (const text of ['{"model":"slim","expressions":5}', 'null', ...(C._dbg.readAvatarData ? ['[1,2]', '{"name":"some other json"}'] : [])]) { // those last two used to be accepted, which reloads the page
      $('#toast').textContent = ''; await choose('#avatarFile', 'x.json', text, 200);
      if (JSON.stringify({ ...S, skin: null }) !== before) { bad.push(text + ' changed the settings'); Object.assign(S, JSON.parse(before), { skin: S.skin }); }
      else if (!/valid/.test(toastText())) bad.push(text + ' gave no message');
    }
    return !bad.length || bad.join('; ');
  });
  await check('avatarFileIsCleaned', () => {
    const read = C._dbg.readAvatarData; if (!read) return 'nothing checks what an avatar file holds';
    const full = { ...JSON.parse(JSON.stringify(S)), earSize: 1.3, lang: 'th' }; delete full.view;
    const good = read(full);
    if (good?.earSize !== 1.3 || good.skin !== S.skin || JSON.stringify(good.expressions) !== JSON.stringify(S.expressions) || JSON.stringify(good.hotkeys) !== JSON.stringify(S.hotkeys)) return 'a saved avatar did not come back the same';
    if ('lang' in good) return 'an avatar file changes the language';
    const n = read({ expressions: [{ id: '"><img src=x>', name: 'A', key: '<img src=x>', mode: 'nope', pitch: 'x' }, null], hotkeys: { hop: '<b>', nod: 'KeyM' }, earSize: 'big', faceMap: [1, 2], skin: 'https://example.com/a.png' });
    const e = n.expressions[0];
    return n.expressions.length === 1 && /^[\w-]+$/.test(e.id) && e.key === '' && e.mode === 'toggle' && e.pitch === 0 && n.hotkeys.hop === '' && n.hotkeys.nod === 'KeyM' && !('earSize' in n) && !('faceMap' in n) && !('skin' in n) || JSON.stringify(n);
  });
  await check('hotkeyTextIsNotHtml', async () => {
    const e = S.expressions[0], old = e.key; e.key = '<i class=evil>'; $(`[data-sel="${e.id}"]`).click();
    const evil = !!$('.evil'); e.key = old; $(`[data-sel="${e.id}"]`).click(); return !evil || 'a hotkey became an element';
  });

  /* ---- camera ---- */
  const looks = { faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: [] };
  let seen = true, frozen = 0;
  const face = { detectForVideo: () => seen ? looks : { faceBlendshapes: [] } };
  const video = { readyState: 4, get currentTime() { return frozen || performance.now(); }, play: async () => {} };
  const media = navigator.mediaDevices, realGet = media.getUserMedia;
  let opened = [], delay = 0;
  const live = () => opened.filter(t => !t.stopped).length;
  media.getUserMedia = async c => {
    if (delay) await wait(delay);
    if (c.audio) { const st = new AudioContext().createMediaStreamDestination().stream, tr = st.getTracks()[0], stop = tr.stop.bind(tr); tr.stop = () => { tr.stopped = true; stop(); }; opened.push(tr); return st; }
    const tr = Object.assign(new EventTarget(), { stopped: false, id: c.video.deviceId?.exact || '', stop() { this.stopped = true; } }); opened.push(tr);
    return { getTracks: () => [tr], getVideoTracks: () => [tr] };
  };
  const mode = m => $(`#trackSeg [data-mode="${m}"]`).click(), running = () => $('#btnCam').textContent === 'Stop camera';
  const reset = async () => { if (running()) $('#btnCam').click(); opened = []; delay = 0; frozen = 0; seen = true; video.play = async () => {}; mode('camera'); await wait(50); };
  mode('camera'); useTracker({ face, video }); $('#btnCam').textContent = 'Stop camera'; await reset(); // keeps the stand-in tracker, camera off
  const start = async (ms = 200) => { $('#btnCam').click(); await wait(ms); };

  await check('frozenPictureCountsAsNoFace', async () => {
    await start(400); const before = $('#trackText').textContent;
    frozen = 123; await wait(2500); const after = $('#trackText').textContent; await reset();
    return before === 'Tracking face' && after === 'No face seen' || `${before} → ${after}`;
  });
  await check('unpluggedCameraCanBeStartedAgain', async () => {
    await start(); if (!running()) return 'camera did not start: ' + $('#camStatus').textContent;
    opened[0].dispatchEvent(new Event('ended')); await wait(50);
    const r = !running() && /disconnected/.test($('#camStatus').textContent) || `button: ${$('#btnCam').textContent}, status: ${$('#camStatus').textContent}`; await reset(); return r;
  });
  await check('leavingCameraModeWhileStartingTurnsItOff', async () => {
    delay = 300; await start(50); mode('demo'); await wait(500); const n = live(); await reset(); return n === 0 || `${n} camera still on in demo mode`;
  });
  await check('failedStartLetsTheCameraGo', async () => {
    video.play = async () => { throw new Error('no picture'); }; await start(); const n = live(); await reset(); return n === 0 || `${n} camera left on`;
  });
  await check('cameraChosenWhileStartingIsUsed', async () => {
    const sel = $('#camSelect'); sel.add(new Option('Second', 'cam2')); delay = 200; await start(50); sel.value = 'cam2'; sel.dispatchEvent(new Event('change')); await wait(800);
    const on = opened.filter(t => !t.stopped).map(t => t.id || 'default').join(); S.camId = ''; await reset(); return on === 'cam2' || 'open: ' + (on || 'none');
  });
  await check('recenterNeedsAFace', async () => {
    seen = false; await start(300); $('#toast').textContent = ''; $('#btnCalib').click(); const m = toastText(); await reset(); return m === 'No face seen' || m;
  });

  /* ---- microphone ---- */
  await check('micPressedTwiceOpensOnce', async () => {
    opened = []; delay = 150; const b = $('#btnMic'); b.click(); b.click(); await wait(400); const on = live(); if (b.textContent.startsWith('Turn off')) b.click(); await wait(50);
    return on === 1 && live() === 0 || `${on} opened, ${live()} still on after turning it off`;
  });
  media.getUserMedia = realGet; delete media.getUserMedia; useTracker(null); mode('still' in {} ? 'still' : 'off');

  /* ---- keys ---- */
  await check('heldExpressionEndsWhenTheWindowLosesFocus', async () => {
    Object.assign(S.expressions.find(e => e.id === 'e1'), { mode: 'hold', key: 'Digit1' }); key('keydown', 'Digit1'); const on = exOn('e1');
    dispatchEvent(new Event('blur')); const after = exOn('e1'); C.doAction('clearExpr'); return on && !after || `held: ${on}, after leaving the window: ${after}`;
  });
  await check('recordingEndsWhenTheWindowLosesFocus', async () => {
    const b = () => $('[data-hk="nod"]'); b().click(); key('keydown', 'KeyN'); b().click(); dispatchEvent(new Event('blur')); const label = b().textContent; key('keydown', 'KeyP'); const got = S.hotkeys.nod;
    S.hotkeys.nod = 'KeyN'; return label === 'N' && got === 'KeyN' || `button says ${label}, nod = ${got}`;
  });
  await check('gamingKeysHaveEachModifierOnce', async () => {
    S.hotkeys.squash = 'Ctrl+KeyS'; S.hotkeys.nod = 'Alt+F4'; S.hotkeys.toggleEars = 'Shift+KeyE'; $('#btnGamingKeys').click(); const r = [S.hotkeys.squash, S.hotkeys.nod, S.hotkeys.toggleEars].join(' '); $('#btnResetKeys').click();
    return r === 'Ctrl+Alt+KeyS Ctrl+Alt+F4 Ctrl+Alt+Shift+KeyE' || r;
  });

  /* ---- small things ---- */
  await check('hiddenEarsStayHidden', async () => {
    const set = (id, v) => { const el = $('#' + id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('ears', 'cat'); C.doAction('toggleEars'); set('model', 'slim'); const hidden = !C.avatar.earsGroup.visible;
    set('ears', 'fox'); const back = C.avatar.earsGroup.visible; set('ears', 'none'); set('model', 'auto');
    return hidden && back || `hidden after a rebuild: ${hidden}, shown when new ears are picked: ${back}`;
  });
  await check('paintingStopsOnPointerCancel', async () => {
    const cv = $('#faceCanvas'), was = S.faceMap.slice(), capture = cv.setPointerCapture; cv.setPointerCapture = () => {}; $('[data-tab="face"]').click();
    const r = cv.getBoundingClientRect(), ev = (type, x) => cv.dispatchEvent(new PointerEvent(type, { clientX: r.left + r.width * (x + .5) / 8, clientY: r.top + r.height * .06, pointerId: 1 }));
    ev('pointerdown', 0); ev('pointercancel', 0); ev('pointermove', 2); const leaked = S.faceMap[2] !== was[2];
    ev('pointerup', 2); S.faceMap = was; cv.setPointerCapture = capture; $('[data-tab="skin"]').click(); return !leaked || 'kept painting after the pointer was cancelled';
  });
  return out;
})();
