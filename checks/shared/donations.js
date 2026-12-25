// Used by checks/donations.js and checks/donations_worn.js: a stand-in for the Windows app and its EasyDonate reader.
// No real key, no real donations. (Not in checks/ itself, or it would be run as a check.)
(async before => {
  const C = window.__cubecast, S = C.state, D = C._dbg, out = {}, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await wait(30); } return false; };
  const shown = s => { const e = $(s); return !!e && e.getClientRects().length > 0; }, item = id => S.items.find(i => i.id === id), press = id => C.remotePress(id, 'down');
  Object.assign(S, { lang: 'en', trackMode: 'off', idleOn: false, fpsCap: 0 });
  C.showTab('donate'); if (before) await before({ check, shown });
  const calls = [], given = []; const as = { keyAnswer: { ok: true }, link: 'ok', hasKey: false, session: 's1', fields: '' }; // what the reader would say
  const api = { set_hotkeys: async c => Object.fromEntries(c.map(k => [k, true])), pause_hotkeys: async () => {}, resume_hotkeys: async () => ({}), start_remote: async () => ({ ok: false }), stop_remote: async () => {}, set_remote: async () => {}, vcam_stop: async () => {},
    donate_key: async k => { calls.push(['key', k]); if (as.keyAnswer.ok) as.hasKey = true; return as.keyAnswer; }, donate_forget: async () => { calls.push(['forget']); as.hasKey = false; }, donate_start: async () => { calls.push(['start']); }, donate_stop: async () => { calls.push(['stop']); },
    donate_poll: async (s, n) => ({ session: as.session, seq: given.length, link: S.donate.on && as.hasKey ? as.link : 'off', fields: as.fields, hasKey: as.hasKey, items: given.filter(i => s !== as.session || i.seq > n) }) };
  let made = 0; const give = (amount, more = {}) => { made++; given.push({ seq: given.length + 1, id: 'd' + made, amount, name: 'Mint ' + made, message: 'hi', late: false, at: Date.now(), ...more }); return 'd' + made; };
  const log = id => D.donate.history.find(h => h.id === id), idle = () => until(() => !D.donate.run && !D.donate.busy && !D.donate.queue.length, 9000);
  const rows = (...r) => { S.donate.rows = r.map(([amount, secs, ...acts], i) => ({ id: 'r' + i, on: true, amount, secs, label: '', key: '', acts: acts.map(id => ({ id, name: id })) })); D.renderDonate(); };
  window.pywebview = { api }; dispatchEvent(new Event('pywebviewready')); await wait(200);
  return { C, S, D, out, $, $$, wait, check, until, shown, item, press, calls, given, as, give, log, idle, rows };
})
