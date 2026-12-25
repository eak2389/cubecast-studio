// Page-side measurements of how well the avatar follows: steady while you are still, quick and even while you move.
// Run in a browser on index.html (fresh load, page visible):
//   await (0, eval)(await (await fetch('checks/follow_quality.js', {cache:'no-store'})).text())
// A made-up camera (30 pictures a second) and trackers with the shaking real ones have. Returns { name: true | 'why it failed' }.
(async () => {
  const C = window.__cubecast, S = C.state, D = C._dbg, { THREE, useTracker } = D, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
  const check = async (name, fn) => { try { const r = await fn(); out[name] = r === true ? true : String(r); } catch (e) { out[name] = 'threw: ' + e.message; } };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, noise = s => s * Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const D1 = Math.PI / 180, SHAKE = { turn: .5 * D1, place: .35, arm: .025, eye: .05 }; // about what the trackers give for someone sitting still
  const real = { yaw: () => 0, pitch: () => 0, x: () => 0, arm: () => 0, blink: () => [0, 0], down: () => 0 }, now = () => performance.now() / 1000;
  const face = { detectForVideo: () => { const t = now(), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(real.pitch(t) + noise(SHAKE.turn), real.yaw(t) + noise(SHAKE.turn), noise(SHAKE.turn), 'YXZ')).setPosition(real.x(t) + noise(SHAKE.place), noise(SHAKE.place), -50 + noise(SHAKE.place)), [l, r] = real.blink(t), n = () => noise(SHAKE.eye);
    return { faceBlendshapes: [{ categories: [['eyeBlinkLeft', l + n()], ['eyeBlinkRight', r + n()], ['eyeLookDownLeft', real.down(t)], ['eyeLookDownRight', real.down(t)]].map(([categoryName, score]) => ({ categoryName, score: Math.min(1, Math.max(0, score)) })) }], facialTransformationMatrixes: [{ data: m.toArray() }] }; } };
  const pose = { detectForVideo: () => { const a = real.arm(now()), n = () => noise(SHAKE.arm), w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 })), put = (i, x, y, z) => { w[i] = { x: x + n(), y: y + n(), z: z + n() }; };
    for (const [s, e, h, k] of [[11, 13, 15, 1], [12, 14, 16, -1]]) { put(s, .18 * k, -.5, 0); put(e, .4 * k, -.35, 0); put(h, (.4 + .25 * Math.cos(a)) * k, -.35 - .25 * Math.sin(a), 0); }
    return { landmarks: [w.map(() => ({ x: .5, y: .5, z: 0, visibility: 1 }))], worldLandmarks: [w] }; }, close() {} };
  const video = { readyState: 4, get currentTime() { return Math.floor(performance.now() / 33.3); } }; // a new picture 30 times a second
  Object.assign(S, { lang: 'en', trackMode: 'camera', idleOn: false, armsOn: true, awayEnabled: false, autoBlink: false, sensitivity: 1, mirror: true, invertYaw: false, smoothing: D.DEFAULTS.smoothing, faceRate: D.DEFAULTS.faceRate, armsRate: D.DEFAULTS.armsRate, leanOn: true, fpsCap: 0, swingOn: false });
  useTracker({ face, pose, video }); await wait(1600);

  const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const see = { yaw: () => { C.avatar.head.getWorldQuaternion(q); return e.setFromQuaternion(q, 'YXZ').y; }, hand: () => { const A = C.avatar.lArm; return Math.atan2(v.set(0, -10, 0).applyQuaternion(A.getWorldQuaternion(q)).y, Math.abs(v.x)); }, x: () => C.avatar.torso.position.x };
  const record = async (what, ms) => { const r = [], t0 = performance.now(); while (performance.now() - t0 < ms) { const t = await new Promise(f => requestAnimationFrame(f)); r.push([t / 1000, see[what]()]); } return r; };
  const spread = r => { const m = r.reduce((s, p) => s + p[1], 0) / r.length; return Math.sqrt(r.reduce((s, p) => s + (p[1] - m) ** 2, 0) / r.length); };
  // how many ms the movement is behind, and how far off it still is with that taken into account
  const behind = (r, want) => { let best = [0, 1e9]; for (let d = 0; d <= .4; d += .005) { const err = Math.sqrt(r.reduce((s, [t, y]) => s + (y - want(t - d)) ** 2, 0) / r.length); if (err < best[1]) best = [d, err]; } return [Math.round(best[0] * 1000), best[1]]; };
  // how jerky: the biggest changes of speed from one 1/60 s to the next, compared with the fastest speed
  const jerky = r => { const even = []; for (let t = r[0][0], i = 0; t < r.at(-1)[0]; t += 1 / 60) { while (i < r.length - 2 && r[i + 1][0] < t) i++; const [a, b] = [r[i], r[i + 1]]; even.push(a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)))); } const sp = even.slice(1).map((y, i) => y - even[i]), ch = sp.slice(1).map((y, i) => Math.abs(y - sp[i])).sort((a, b) => a - b); return ch[Math.floor(ch.length * .9)] / Math.max(...sp.map(Math.abs)); };
  const info = [];

  await check('headIsStillWhenYouAre', async () => { const s = spread(await record('yaw', 4000)) / D1; info.push('still ' + s.toFixed(3)); return s < .2 || s.toFixed(3) + ' degrees of shaking'; });
  const turn = t => .45 * Math.sin(2 * Math.PI * .7 * t); let sign = 1;
  await check('headKeepsUp', async () => { real.yaw = turn; await wait(700); const r = await record('yaw', 3500); real.yaw = () => 0; sign = Math.sign(r.reduce((s, [t, y]) => s + y * turn(t - .1), 0)) || 1; const [ms, err] = behind(r.map(([t, y]) => [t, y * sign]), turn), j = jerky(r); info.push(`turn ${ms} ms behind, off ${(err / D1).toFixed(2)}, jerky ${j.toFixed(3)}`); return ms < 95 && err < 1.6 * D1 && j < .16 || info.at(-1); });
  await check('quickTurnDoesNotOvershoot', async () => { const t0 = now() + .2; real.yaw = t => t > t0 ? .5 : 0; const r = (await record('yaw', 1300)).map(p => [p[0], p[1] * sign]); real.yaw = () => 0; await wait(600); const end = r.slice(-20).reduce((s, p) => s + p[1], 0) / 20, over = Math.max(...r.map(p => p[1])) / end - 1, at = r.find(p => p[1] > end * .9)[0] - t0; info.push(`quick turn in ${Math.round(at * 1000)} ms, over ${(over * 100).toFixed(1)}%`); return over < .06 && at < .24 || info.at(-1); });
  await check('bodyIsStillWhenYouAre', async () => { const s = spread(await record('x', 2500)); info.push('body ' + s.toFixed(3)); return s < .05 || s.toFixed(3) + ' units'; });
  await check('armIsStillWhenYoursIs', async () => { real.arm = () => .6; await wait(1500); const s = spread(await record('hand', 5000)) / D1; info.push('arm still ' + s.toFixed(2)); return s < 2.8 || s.toFixed(2) + ' degrees of shaking'; });
  await check('armKeepsUp', async () => { const up = t => .5 + .6 * Math.sin(2 * Math.PI * .6 * t); real.arm = up; await wait(900); const r = await record('hand', 3500); real.arm = () => 0; const mean = r.reduce((s, p) => s + p[1], 0) / r.length, big = Math.sqrt(2 * r.reduce((s, p) => s + (p[1] - mean) ** 2, 0) / r.length), [ms, err] = behind(r.map(([t, y]) => [t, (y - mean) / big]), t => Math.sin(2 * Math.PI * .6 * t)); info.push(`arm ${ms} ms behind, swings ${(big / D1).toFixed(0)}, off ${err.toFixed(2)}, jerky ${jerky(r).toFixed(3)}`); await wait(500); return ms < 215 && big > 22 * D1 && err < .2 || info.at(-1); });
  await check('bodyFollowsTheHeadALittleLater', async () => { const t0 = now(); real.yaw = t => t > t0 ? .5 : 0; const early = [], tors = () => { C.avatar.torso.getWorldQuaternion(q); return Math.abs(e.setFromQuaternion(q, 'YXZ').y); }; await wait(160); const a = tors() / .5, h = Math.abs(see.yaw()) / .5; await wait(1200); const b = tors() / .5, h2 = Math.abs(see.yaw()) / .5; real.yaw = () => 0; await wait(500); info.push(`body ${a.toFixed(2)} -> ${b.toFixed(2)}, head ${h.toFixed(2)} -> ${h2.toFixed(2)}`); return b > .26 && b < .5 && a < b * .75 && h2 > .93 && h2 < 1.07 || info.at(-1); });

  const eyes = () => [D.turn().eyeA, D.turn().eyeB];
  await check('eyesStayOpenWhenYouLookDown', async () => { real.pitch = () => .45; real.down = () => .7; real.blink = () => [.42, .42]; await wait(500); let shut = 0; for (let i = 0; i < 40; i++) { await wait(25); if (Math.min(...eyes()) < .5) shut++; } real.pitch = real.down = () => 0; real.blink = () => [0, 0]; await wait(300); return shut < 2 || shut + ' of 40 times shut'; });
  await check('blinkClosesBoth', async () => { real.blink = () => [.75, .5]; await wait(250); const r = eyes(); real.blink = () => [0, 0]; await wait(250); return Math.max(...r) < .4 && Math.min(...eyes()) > .8 || JSON.stringify([r, eyes()]); });
  await check('winkClosesOne', async () => { real.blink = () => [.85, .1]; await wait(350); const r = eyes().sort(); real.blink = () => [0, 0]; await wait(200); return r[0] < .3 && r[1] > .7 || JSON.stringify(r); });
  await check('realBlinkIsNotMissed', async () => { real.pitch = () => .3; await wait(400); real.blink = () => [.9, .9]; await wait(200); const r = eyes(); real.blink = () => [0, 0]; real.pitch = () => 0; await wait(200); return Math.max(...r) < .3 || JSON.stringify(r); });
  useTracker(null); S.armsOn = false; S.trackMode = 'off'; out.measured = true; console.log(info.join(' | ')); window.__followNumbers = info; return out;
})()
