// Page-side checks for choosing the microphone and for camera and microphone starting by themselves. Run in a browser on
// index.html (fresh load, page visible):   await (0, eval)(await (await fetch('checks/devices.js', {cache:'no-store'})).text())
// Made-up cameras and microphones: nothing real is opened. Returns { name: true | 'why it failed' }. Reload afterwards.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, out = {}, $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const media = navigator.mediaDevices, tracks = []; let asked = [], denied = false, slow = 0;
  let there = [['audioinput', 'default', 'Default - Desk mic'], ['audioinput', 'communications', 'Communications - Desk mic'], ['audioinput', 'mic1', 'Desk mic'], ['audioinput', 'mic2', 'Headset <b>"x"</b>'], ['videoinput', 'cam1', 'Webcam']];
  media.enumerateDevices = async () => there.map(([kind, deviceId, label]) => ({ kind, deviceId, label }));
  const picture = document.createElement('canvas'); picture.width = picture.height = 16; picture.getContext('2d').fillRect(0, 0, 16, 16); setInterval(() => picture.getContext('2d').fillRect(0, 0, 16, 16), 50);
  media.getUserMedia = async c => {
    const kind = c.audio ? 'audioinput' : 'videoinput', id = (c.audio || c.video).deviceId?.exact || null; asked.push([kind, id]); if (slow) await wait(slow);
    if (denied) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); if (id && !there.some(d => d[0] === kind && d[1] === id)) throw Object.assign(new Error('gone'), { name: 'OverconstrainedError' });
    const s = kind === 'audioinput' ? new AudioContext().createMediaStreamDestination().stream : picture.captureStream(20); s.getTracks().forEach(t => tracks.push([kind, id, t])); return s;
  };
  const live = kind => tracks.filter(t => t[0] === kind && t[2].readyState === 'live').map(t => t[1] || 'default').join();
  let permission = 'granted'; navigator.permissions.query = async () => ({ state: permission });
  const faceOnly = { face: { detectForVideo: () => ({ faceBlendshapes: [] }) }, video: null, loadFace: async () => ({ detectForVideo: () => ({ faceBlendshapes: [] }), close() {} }) };
  D.useTracker({ ...faceOnly, video: document.createElement('video') }); $('#btnCam').click(); // off again: from here on the button starts the made-up camera
  const mic = $('#btnMic'), cam = $('#btnCam'), pick = $('#micSelect'), micOn = () => mic.textContent === 'Turn off microphone', camOn = () => cam.textContent === 'Stop camera';
  // opening the sound system takes 30 ms or 300 ms, depending on what the computer is doing
  const until = async (fn, ms = 4000) => { const t = Date.now(); while (!fn() && Date.now() - t < ms) await wait(20); await wait(40); }, micSwitchOn = async () => { mic.click(); await until(micOn); };
  const allOff = async () => { if (micOn()) mic.click(); if (camOn()) cam.click(); await wait(80); asked = []; };
  Object.assign(S, { lang: 'en', trackMode: 'camera', camId: '', micId: '', idleOn: false }); await allOff();

  await check('listsTheMicrophones', async () => { await micSwitchOn(); await until(() => pick.options.length > 1); const o = [...pick.options].map(x => [x.value, x.textContent]); return JSON.stringify(o) === JSON.stringify([['', 'Default'], ['mic1', 'Desk mic'], ['mic2', 'Headset <b>"x"</b>']]) && !pick.querySelector('b') && live('audioinput') === 'default' || JSON.stringify(o); });
  const choose = async id => { pick.value = id; pick.dispatchEvent(new Event('change')); await wait(100); if (micOn() || !live('audioinput')) await until(() => micOn() && live('audioinput') === id, micOn() ? 4000 : 200); };
  await check('changingItSwitchesAtOnce', async () => { await choose('mic2'); return live('audioinput') === 'mic2' && S.micId === 'mic2' && micOn() || live('audioinput'); });
  await check('changingItWhileOffOnlyRemembers', async () => { mic.click(); await wait(60); asked = []; await choose('mic1'); return !asked.length && S.micId === 'mic1' && !micOn() || JSON.stringify([asked, S.micId, micOn(), pick.value, [...pick.options].map(o => o.value), live('audioinput')]); });
  await check('usesTheChosenOne', async () => { await micSwitchOn(); return live('audioinput') === 'mic1' || live('audioinput'); });
  await check('goneMicrophoneFallsBackAndSaysSo', async () => { await allOff(); S.micId = 'mic9'; $('#toast').textContent = ''; await micSwitchOn(); await wait(60); const o = pick.selectedOptions[0]; return live('audioinput') === 'default' && S.micId === 'mic9' && /microphone/i.test($('#toast').textContent) && o.value === 'mic9' && /not connected/i.test(o.textContent) || [live('audioinput'), S.micId, $('#toast').textContent, o?.textContent].join(' / '); });
  await check('listFollowsPlugging', async () => { there.push(['audioinput', 'mic9', 'USB mic']); media.dispatchEvent(new Event('devicechange')); await wait(100); const o = pick.selectedOptions[0]; return o.value === 'mic9' && o.textContent === 'USB mic' || o?.textContent; });
  await check('lateOldAnswerIsIgnored', async () => { const real = media.enumerateDevices; let n = 0; media.enumerateDevices = async () => { if (!n++) { await wait(200); return []; } return real(); }; for (let i = 0; i < 2; i++) media.dispatchEvent(new Event('devicechange')); await wait(350); media.enumerateDevices = real; const o = [...pick.options].map(x => x.value).join(); return o === ',mic1,mic2,mic9' || o; });
  await check('quickChangesLeaveOneOpen', async () => { S.micId = ''; await allOff(); await micSwitchOn(); slow = 80; for (const id of ['mic1', 'mic2', 'mic1', 'mic2']) { pick.value = id; pick.dispatchEvent(new Event('change')); await wait(15); } await until(() => micOn() && live('audioinput') === 'mic2'); await wait(300); slow = 0; return live('audioinput') === 'mic2' || 'open: ' + live('audioinput'); });

  const again = async () => { D.stopDevices(); await wait(60); asked = []; await D.startDevices(); await until(() => (!S.camWanted || S.trackMode !== 'camera' || camOn()) && (!S.micWanted || micOn()), 600); }; // like opening the app again
  await check('nothingOpensUnasked', async () => { await allOff(); await again(); return !asked.length || JSON.stringify(asked); });
  await check('opensWhatWasOn', async () => { cam.click(); await micSwitchOn(); await until(camOn); await again(); return camOn() && micOn() && live('videoinput') === 'default' && live('audioinput') === 'mic2' || [camOn(), micOn(), live('videoinput'), live('audioinput')].join(); });
  await check('staysOffWhatWasSwitchedOff', async () => { mic.click(); await wait(80); await again(); return camOn() && !micOn() || [camOn(), micOn()].join(); });
  await check('notInTheDemo', async () => { S.trackMode = 'demo'; await again(); const r = !camOn(); S.trackMode = 'camera'; return r || 'camera opened'; });
  await check('tickSwitchesItOff', async () => { await micSwitchOn(); $('#autoDevices').click(); await again(); const r = !asked.length; $('#autoDevices').click(); return r && S.autoDevices === true || JSON.stringify(asked); });
  await check('noQuestionOutOfTheBlueInABrowser', async () => { permission = 'prompt'; await again(); permission = 'granted'; return !asked.length || JSON.stringify(asked); });
  await check('sayWhenItCannot', async () => { denied = true; $('#toast').textContent = ''; await again(); const said = $('#toast').textContent; denied = false; return !camOn() && !micOn() && !!said && S.camWanted && S.micWanted || said; });
  await check('waitsForTheWindowsApp', async () => {
    let ready = false; const api = Object.fromEntries(['set_hotkeys', 'pause_hotkeys', 'resume_hotkeys', 'stop_remote', 'vcam_stop', 'start_remote', 'set_remote'].map(n => [n, async () => ({})])); api.media_ready = async () => { await wait(300); ready = true; return true; };
    window.pywebview = { api }; dispatchEvent(new Event('pywebviewready')); permission = 'prompt'; let early = false; const real = media.getUserMedia; media.getUserMedia = c => { if (!ready) early = true; return real(c); }; D.stopDevices(); await wait(60); await D.startDevices(); await until(() => camOn() && micOn()); media.getUserMedia = real; return !early && camOn() && micOn() || [early, camOn(), micOn()].join();
  });
  await check('staysOnThisComputer', () => { const d = D.avatarData(), n = D.readAvatarData({ expressions: [], micId: 'x', camId: 'x', camWanted: true, micWanted: true, autoDevices: false }); const keys = ['micId', 'camId', 'camWanted', 'micWanted', 'autoDevices']; return keys.every(k => d[k] === undefined && n[k] === undefined) || JSON.stringify(keys.map(k => [d[k], n[k]])); });
  await check('panelInThai', () => { const texts = [$('#autoDevices').closest('label').textContent.trim(), pick.closest('.row').querySelector('label').textContent.trim()], missing = texts.filter(x => !D.TH[x]); return !missing.length || missing.join(); });
  await allOff(); delete media.getUserMedia; delete media.enumerateDevices; delete navigator.permissions.query; D.useTracker(null);
  return out;
})()
