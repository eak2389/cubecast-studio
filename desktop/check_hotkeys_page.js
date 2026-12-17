// Page-side checks for global hotkeys. Run in a browser on index.html (fresh load, English):
//   await (0, eval)(await (await fetch('desktop/check_hotkeys_page.js')).text())
// It fakes the desktop app's window.pywebview.api (Ctrl+Alt+Digit9 is "taken by another app"),
// changes hotkeys, and returns { name: true | 'why it failed' }. It edits the saved settings: reload after.
(async () => {
  const C = window.__cubecast, S = C.state, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const key = (code, mods = {}) => dispatchEvent(new KeyboardEvent('keydown', { code, key: code, ctrlKey: !!mods.ctrl, altKey: !!mods.alt, bubbles: true }));
  const keyUp = code => dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
  const exOn = id => document.querySelector(`#exList [data-ex="${id}"]`)?.classList.contains('on');
  // the stage-mode action shows at once (a hop needs animation frames, which a background tab doesn't get)
  const staged = () => document.body.classList.contains('stage-mode');
  const unstage = () => { if (staged()) C.doAction('stage'); };

  // an earlier run leaves its Ctrl+Alt keys in the saved settings: start from the default ones
  Object.assign(S.hotkeys, C._dbg.DEFAULTS.hotkeys); for (const d of C._dbg.DEFAULTS.expressions) { const e = S.expressions.find(x => x.id === d.id); if (e) e.key = d.key; }

  await check('browserUnchanged', () =>
    !(document.querySelector('#hkTable').textContent + document.querySelector('#exList').textContent).match(/🌐|⚠/) && getComputedStyle(document.querySelector('#hkGlobalBox')).display === 'none' || 'gaming UI shown without the desktop app');

  const calls = [];
  window.pywebview = { api: {
    set_hotkeys: async combos => { calls.push(['set', combos]); return Object.fromEntries(combos.map(c => [c, c !== 'Ctrl+Alt+Digit9'])); },
    pause_hotkeys: async () => { calls.push(['pause']); },
    resume_hotkeys: async () => { calls.push(['resume']); return {}; },
  } };
  dispatchEvent(new Event('pywebviewready'));
  await wait(100);
  const lastSet = () => [...calls].reverse().find(c => c[0] === 'set')?.[1] || [];
  const e1 = S.expressions.find(e => e.id === 'e1'), e2 = S.expressions.find(e => e.id === 'e2');
  const syncNow = async () => { await C.syncGlobalHotkeys(); await wait(50); };

  await check('syncCombos', async () => {
    S.hotkeys.stage = 'Ctrl+Alt+KeyH'; e1.key = 'Ctrl+Alt+Digit1'; await syncNow();
    const s = lastSet();
    return s.includes('Ctrl+Alt+KeyH') && s.includes('Ctrl+Alt+Digit1') && !s.includes('KeyJ') && !s.includes('Shift+KeyE') || JSON.stringify(s);
  });
  await check('globalBoxShown', () => getComputedStyle(document.querySelector('#hkGlobalBox')).display !== 'none' || 'hint/button hidden in the desktop app');
  await check('badgeGlobal', () => document.querySelector('#hkTable').textContent.includes('🌐') || 'no 🌐 in the hotkeys table');

  await check('holdViaGlobal', async () => {
    e1.mode = 'hold'; C.globalKey('Ctrl+Alt+Digit1', 'down'); await wait(30);
    const on = exOn('e1'); C.globalKey('Ctrl+Alt+Digit1', 'up'); await wait(30);
    return on && !exOn('e1') || `down→${on} up→${exOn('e1')}`;
  });

  await check('focusedGlobalComboFiresOnce', async () => {
    key('KeyH', { ctrl: true, alt: true }); const s = staged(); unstage();
    return !s || 'local keydown also ran a combo that is claimed globally';
  });

  await check('duplicateComboRegisteredOnce', async () => {
    e1.key = 'Ctrl+Alt+KeyH'; await syncNow();
    const n = lastSet().filter(c => c === 'Ctrl+Alt+KeyH').length;
    C.globalKey('Ctrl+Alt+KeyH', 'down'); await wait(30); const s = staged(), e = exOn('e1'); C.globalKey('Ctrl+Alt+KeyH', 'up'); unstage();
    const r = n === 1 && s && !e || `sent ${n}×, stage mode=${s}, e1 on=${e}`;
    e1.key = 'Ctrl+Alt+Digit1'; await syncNow(); return r;
  });

  await check('takenComboStillWorksLocally', async () => {
    e2.key = 'Ctrl+Alt+Digit9'; e2.mode = 'hold'; await syncNow();
    const warned = document.querySelector('#exList').textContent.includes('⚠');
    key('Digit9', { ctrl: true, alt: true }); await wait(30); const on = exOn('e2'); keyUp('Digit9');
    return warned && on || `⚠ shown=${warned}, works locally=${on}`;
  });

  await check('recordingPausesGlobal', async () => {
    calls.length = 0;
    document.querySelector('[data-hk="nod"]').click(); await wait(30);
    const paused = calls.some(c => c[0] === 'pause');
    key('KeyN', { ctrl: true, alt: true }); await wait(80);
    return paused && S.hotkeys.nod === 'Ctrl+Alt+KeyN' && lastSet().includes('Ctrl+Alt+KeyN') || JSON.stringify(calls);
  });

  await check('gamingSetButton', async () => {
    S.hotkeys.bighop = 'KeyJ'; S.hotkeys.toggleEars = 'Shift+KeyE'; e2.key = 'Digit2';
    document.querySelector('#btnGamingKeys').click(); await wait(80);
    return S.hotkeys.bighop === 'Ctrl+Alt+KeyJ' && S.hotkeys.toggleEars === 'Ctrl+Alt+Shift+KeyE' && e2.key === 'Ctrl+Alt+Digit2' && S.hotkeys.stage === 'Ctrl+Alt+KeyH'
      || JSON.stringify({ bighop: S.hotkeys.bighop, ears: S.hotkeys.toggleEars, e2: e2.key, stage: S.hotkeys.stage });
  });
  await check('systemCombosStayLocal', async () => {
    S.hotkeys.squash = 'Ctrl+KeyS'; S.hotkeys.tiltL = 'Alt+F4'; await syncNow();
    const s = lastSet();
    return !s.includes('Ctrl+KeyS') && !s.includes('Alt+F4') || JSON.stringify(s);
  });

  await check('staleSyncIgnored', async () => {
    // an older sync that answers last must not overwrite the newer answer
    const real = window.pywebview.api.set_hotkeys; let n = 0;
    window.pywebview.api.set_hotkeys = combos => {
      const first = ++n === 1, ans = Object.fromEntries(combos.map(c => [c, !first]));
      return new Promise(r => setTimeout(() => r(ans), first ? 300 : 20));
    };
    S.hotkeys.nod = 'Ctrl+Alt+KeyN';
    const p1 = C.syncGlobalHotkeys(), p2 = C.syncGlobalHotkeys(); await Promise.all([p1, p2]);
    window.pywebview.api.set_hotkeys = real;
    const cell = document.querySelector('[data-hk="nod"]').textContent;
    return cell.includes('🌐') && !cell.includes('⚠') || 'nod shows: ' + cell;
  });
  return out;
})();
