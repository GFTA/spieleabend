// Everything one hears. All of it is recorded: tools/sounds.js cuts the recordings (sound/CREDITS.txt) into one file of short sounds and
// loops (sound/fx.mp3, fx.json says where each one is), the music and the surroundings of a land are files of their own, fetched when needed.
window.KartSound = function (o) { // o: { on() -> sound allowed, vol() 0..1 (a factor), music() -> music wanted, calm() }
  "use strict";
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a), wrap = (v, n) => { v %= n; return v > n / 2 ? v - n : v < -n / 2 ? v + n : v; };
  const HEAD = 0.15; // music starts to loop a little after its beginning: where exactly a decoder begins does not matter then
  let a = null, out = null, B = {}, fx = null, len = null, shift = 0, fxLoad = null, side = 0, was = "";

  // ---------- the desk: music, sounds, engine and surroundings each have a slider, then a limiter ----------
  const LEVEL = { mus: 0.56, fx: 0.85, eng: 0.44, amb: 0.75 };
  function open() {
    if (a) return a; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { a = new AC({ latencyHint: "interactive" }); } catch (e) { try { a = new AC(); } catch (e2) { return null; } }
    const c = a.createDynamicsCompressor(); c.threshold.value = -12; c.knee.value = 10; c.ratio.value = 6; c.attack.value = 0.004; c.release.value = 0.2; const end = a.createGain(), top = a.createWaveShaper(), l = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, y = Math.abs(x); l[i] = y < 0.7 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh((y - 0.7) / 0.26)); } top.curve = l; end.gain.value = 0.45; out = a.createGain(); out.gain.value = 0; c.connect(end).connect(top).connect(out).connect(a.destination); // the last peaks are rounded, not cut
    for (const k in LEVEL) { B[k] = a.createGain(); B[k].gain.value = LEVEL[k]; B[k].connect(c); } // the volume comes last: before the limiter, that would make up for whatever is turned down
    a.onstatechange = () => check(); was = ""; check(); return a; // the desk is new: set its sliders, whatever was looked at before
  }
  // browsers allow sound only after a touch; a hidden page is silent
  const wake = () => { if (!o.on() || document.hidden) return; if (open() && a.state !== "running") a.resume().catch(() => {}); load(); };
  for (const t of ["pointerdown", "pointerup", "touchend", "keydown"]) document.addEventListener(t, wake, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!a) return; if (document.hidden) a.suspend().catch(() => {}); else wake(); });
  const live = () => !!a && a.state === "running" && o.on();
  function check() { // switches in the menu work at once
    const on = o.on(), key = `${on}|${o.vol()}|${o.music()}`; if (key === was) return; was = key; if (!a) { if (on) { wake(); if (want.name) tune(want.name, want.how); if (wantLand !== land) place(wantLand); } return; }
    out.gain.setTargetAtTime(on ? o.vol() : 0, a.currentTime, 0.05); B.mus.gain.setTargetAtTime(o.music() ? LEVEL.mus : 0, a.currentTime, 0.1); if (!on) return; wake(); if (o.music() && want.name && !now) tune(want.name, { ...want.how, first: "" }); if (wantLand !== land) place(wantLand);
  }
  setInterval(check, 400); document.addEventListener("input", () => setTimeout(check)); // the slider is heard while it moves

  // ---------- fetching ----------
  const FILES = "9305a3f2"; // changes with the files (tools/sounds.js writes it, a test compares)
  // every file is fetched once per device and then kept there: a race would cost a megabyte or two each time
  async function bytes(f) {
    const u = `sound/${f}?v=${FILES}`; let c = null; try { c = await window.caches.open("kart-sound"); const h = await c.match(u); if (h) return h.arrayBuffer(); } catch (e) { c = null; }
    const r = await fetch(u); if (!r.ok) throw new Error(f + " " + r.status); if (c) c.put(u, r.clone()).catch(() => {}); return r.arrayBuffer();
  }
  if (window.caches) window.caches.open("kart-sound").then(async (c) => { for (const k of await c.keys()) if (!k.url.endsWith("?v=" + FILES)) await c.delete(k); }).catch(() => {});
  // decoded at 32 kHz: a third less memory than what the device plays at, and nobody hears the difference beside an engine
  async function decode(b, ch) { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; try { return await new O(ch, 1, 32000).decodeAudioData(b.slice(0)); } catch (e) { return a.decodeAudioData(b); } }
  function load() { return fxLoad = fxLoad || Promise.all([bytes("fx.json"), bytes("music.json"), bytes("fx.mp3")]).then(async ([j, m, b]) => {
    const at = JSON.parse(new TextDecoder().decode(j)), buf = await decode(b, 1), d = buf.getChannelData(0); len = JSON.parse(new TextDecoder().decode(m));
    let p = 0, q = 0; for (let i = 0; i < buf.sampleRate * 0.4; i++) if (Math.abs(d[i]) > p) { p = Math.abs(d[i]); q = i; } shift = q / buf.sampleRate - at.click; fx = { buf, at: at.at }; // the click at the beginning tells by how much this decoder is off
  }).catch(() => { fxLoad = null; }); }

  // ---------- one sound ----------
  const SAME = { hit: ["hit", "hit2"], wall: ["wall", "wall2"], bump: ["bump", "bump2"], throw: ["throw", "throw2"], splash: ["splash", "splash2"], baa: ["baa", "baa2"], squeak: ["squeak", "squeak2"] }, last = {};
  // v: how loud, rate: how fast, pan: -1 left .. 1 right, wait: seconds, own: always at the same pitch
  function play(name, q = {}) {
    if (!live() || !fx) return null; const l = SAME[name], n = l ? l[(last[name] = ((last[name] || 0) + 1) % l.length)] : name, e = fx.at[n]; if (!e || (q.v !== undefined && q.v < 0.02)) return null;
    const s = a.createBufferSource(), g = a.createGain(), t = a.currentTime + (q.wait || 0); s.buffer = fx.buf; s.playbackRate.value = (q.rate || 1) * (q.own ? 1 : rnd(0.96, 1.04)); g.gain.value = q.v === undefined ? 1 : q.v;
    s.connect(g); let end = g; const p = q.pan === undefined ? side : q.pan; if (p && a.createStereoPanner) { end = a.createStereoPanner(); end.pan.value = clamp(p, -1, 1); g.connect(end); } end.connect(q.to || B.fx); s.start(t, e[0] + shift, e[1]); return { s, g };
  }
  // ---------- sounds that go on ----------
  const LOOPS = {};
  // key: which voice, name: which recording, g: how loud now, rate, pan, cut: treble up to
  function hold(key, name, g, rate = 1, pan = 0, cut = 0, bus = "eng") {
    let v = LOOPS[key]; if (!v) { if (g < 0.004 || !live() || !fx) return; const e = fx.at[name]; if (!e) return;
      v = LOOPS[key] = { s: a.createBufferSource(), g: a.createGain(), f: cut ? a.createBiquadFilter() : null, p: a.createStereoPanner ? a.createStereoPanner() : null, idle: 0 }; const s = v.s; s.buffer = fx.buf; s.loop = true; s.loopStart = e[0] + shift; s.loopEnd = e[0] + shift + e[1]; v.g.gain.value = 0;
      let n = s; if (v.f) { v.f.type = "lowpass"; v.f.Q.value = 0.4; v.f.frequency.value = cut; n = n.connect(v.f); } n = n.connect(v.g); if (v.p) n = n.connect(v.p); n.connect(B[bus]); s.playbackRate.value = rate; s.start(0, s.loopStart + Math.random() * e[1]); }
    const t = a.currentTime; v.g.gain.setTargetAtTime(g, t, g > 0.004 ? 0.05 : 0.09); if (g > 0.004) { v.idle = 0; v.s.playbackRate.setTargetAtTime(rate, t, 0.045); if (v.f) v.f.frequency.setTargetAtTime(cut, t, 0.06); if (v.p) v.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.06); } else if (++v.idle > 40) { v.s.stop(); v.g.disconnect(); delete LOOPS[key]; }
  }
  const quiet = () => { for (const k in LOOPS) hold(k, "", 0); };

  // ---------- music ----------
  const files = new Map(); let now = null, want = {}, no = 0;
  function get(name) { // at most what is needed next stays in memory
    if (!files.has(name)) files.set(name, bytes(name + ".mp3").then((b) => decode(b, 2)).catch(() => { files.delete(name); return null; })); return files.get(name);
  }
  const keep = (l) => { for (const k of files.keys()) if (!l.includes(k)) files.delete(k); };
  function stop(t = 0.4) { if (!now) return; const n = now; now = null; n.g.gain.cancelScheduledValues(a.currentTime); n.g.gain.setTargetAtTime(0, a.currentTime, t / 3); n.s.stop(a.currentTime + t * 2); }
  // a piece of music, over and over; how: { first: jingle before it, fade }. Switched off: nothing is fetched either
  async function tune(name, how = {}) {
    want = { name, how }; const id = ++no; if (!name || !o.music() || !o.on()) { if (a) stop(how.fade); return; } if (!open()) return; const j = how.first; if (!j) keep([name, "mus-" + how.next]);
    await load(); if (id !== no || !len) return; let t = 0;
    if (j) { stop(0.2); const b = await get(j); if (id !== no) return; if (b && live()) { const s = once(b); t = a.currentTime + (how.gap || b.duration - 0.3); now = s; } }
    const b = await get(name); if (id !== no || !b) return; const l = len[name.slice(4)] || b.duration; if (!j) stop(how.fade);
    const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.loop = true; s.loopStart = HEAD; s.loopEnd = HEAD + l; g.gain.value = how.v || 1; if (how.rate) s.playbackRate.value = how.rate; s.connect(g).connect(B.mus); s.start(Math.max(t, a.currentTime + 0.02)); now = { s, g, name }; if (j) keep([name]);
  }
  function once(b, wait = 0, from = 0) { const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.connect(g).connect(B.mus); s.start(a.currentTime + wait, from); return { s, g }; }
  const M = {
    garage: () => { if (want.name !== "mus-garage") tune("mus-garage", { fade: 0.8, v: 0.8 }); },
    // the flight over the track: a fanfare that ends when the lights begin (left: seconds until then)
    intro(track, left) { stop(0.6); no++; want = {}; keep(["mus-" + track, "jin-intro"]); if (!o.music() || !o.on() || !open()) return; const id = no; get("mus-" + track); get("jin-intro").then((b) => { const t = left(); if (!b || id !== no || !live() || t < 1.5) return; const c = a.currentTime, d = t - 5.2; now = once(b, Math.max(0, d), Math.max(0, -d)); if (d < 0) { now.g.gain.setValueAtTime(0, c); now.g.gain.linearRampToValueAtTime(1, c + 0.25); } now.g.gain.setTargetAtTime(0, c + t, 0.08); }); }, // loaded late: from the middle
    race(track) { tune("mus-" + track, { fade: 0.1 }); },
    // so that the faster piece is there when the last lap begins
    soon(track) { if (o.music() && o.on() && a && (!len || len[track + "-last"])) get(`mus-${track}-last`); },
    last(track) { // without a piece of its own for the last lap the same one runs faster
      if (!o.music()) { play("lap", { own: true }); return; } const l = len && len[track + "-last"];
      play("lap", { own: true, v: 0.7 }); tune(`mus-${track}${l ? "-last" : ""}`, { first: "jin-last", gap: 4.35, rate: l ? 0 : 1.09 });
    },
    finish(p, n) { const k = n < 2 || p <= Math.max(1, Math.min(3, n / 2)) ? 0 : p <= n * 0.7 ? 1 : 2; play(k < 2 ? "cheer" : "clap", { own: true, v: k ? 0.6 : 0.9 }); if (k < 1) play("clap", { own: true, v: 0.6, wait: 0.8 }); tune(["mus-best", "mus-good", "mus-poor"][k], { first: ["jin-win", "jin-fine", "jin-sad"][k] }); },
    result() { if (!/^mus-(best|good|poor)$/.test(want.name || "")) tune("mus-good", { fade: 0.6 }); },
    off(t) { want = {}; no++; if (a) stop(t); }
  };

  // ---------- the surroundings of a land: a long recording, now and then something in the distance ----------
  const LAND = { sonne: "sea", rummel: "fair", frost: "wind", dschungel: "forest", spuk: "moor", werk: "factory", pixel: "meadow", neon: "city", wolken: "sky", tempel: "stream", vulkan: "lava", lawine: "wind", sturm: "storm", wueste: "wind", tiefsee: "deep", kanone: "sea", dino: "forest", zucker: "meadow", uhr: "tick", nordlicht: "wind" };
  const FAR = { sonne: ["horn", 24, 50, 0.5], dschungel: ["piha", 7, 18, 0.7], spuk: ["owl", 12, 26, 0.5], stern: ["chime", 9, 20, 0.4], wolken: ["chime", 9, 20, 0.45], tempel: ["gong", 16, 34, 0.4], sturm: ["thunder", 7, 15, 1], neon: ["honk", 12, 30, 0.3], frost: ["chime", 14, 30, 0.35], wueste: ["whistle", 22, 44, 0.2], tiefsee: ["whale", 9, 20, 0.7], kanone: ["horn", 26, 50, 0.4], dino: ["growl", 8, 18, 0.6], zimmer: ["musicbox", 10, 22, 0.35], zucker: ["chime", 12, 26, 0.35], uhr: ["dong", 14, 28, 0.4], nordlicht: ["whale", 14, 30, 0.45] };
  let land = "", wantLand = "", ambs = null, farT = 0, lno = 0;
  async function place(track) { // null: none
    wantLand = track || ""; if (land === wantLand || (wantLand && !o.on())) return; land = wantLand; const id = ++lno; if (ambs) { const x = ambs; ambs = null; x.g.gain.setTargetAtTime(0, a.currentTime, 0.4); x.s.stop(a.currentTime + 2); } farT = 0; const k = LAND[land]; if (!k || !open()) return;
    await load(); const b = await bytes(`amb-${k}.mp3`).then((x) => decode(x, 2)).catch(() => null); if (!b || id !== lno) return; const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.loop = true; s.loopStart = HEAD; s.loopEnd = HEAD + (len["amb-" + k] || b.duration - 0.5); g.gain.value = 0; g.gain.setTargetAtTime(1, a.currentTime, 0.8); s.connect(g).connect(B.amb); s.start(); ambs = { s, g };
  }

  // ---------- the race, from the seat of one kart ----------
  // where something is for the ears: 0 straight ahead, 1 to the right
  const pan = (k, x, y, z) => { const dx = x - k.x, dy = y - k.y, dz = z - k.z, r1 = k.hy * k.uz - k.hz * k.uy, r2 = k.hz * k.ux - k.hx * k.uz, r3 = k.hx * k.uy - k.hy * k.ux; return clamp((dx * r1 + dy * r2 + dz * r3) / Math.max(7, Math.hypot(dx, dy, dz)), -1, 1) * 0.85 * flip; };
  // strokes a second -> three recordings, each near the speed it was recorded at, one fades into the next
  const mixE = (f) => { const x = clamp((f - 27) / 11, 0, 1), y = clamp((f - 44) / 20, 0, 1); return [Math.cos(x * 1.571), Math.sin(x * 1.571) * Math.cos(y * 1.571), Math.sin(y * 1.571)]; };
  function engine(key, f, g, p, cut) { const m = mixE(f); hold(key + "1", "idle", g * m[0], f / 25, p, cut); hold(key + "2", "mid", g * m[1], f / 36, p, cut); hold(key + "3", "high", g * m[2] * 0.85, f / 63, p, cut); }
  const TICK = { spin: [0.24, 0.74], stomp: [0.62], jet: [0.62], swing: [0.25, 0.75], cross: [0, 0.5], gate: [0.3], pass: [0] };
  const LOOK = { firebar: ["fire", 0.35, 1.5], canebar: ["sweep", 0.4, 1.7], lightbar: ["sweep", 0.4, 2], clockbar: ["ratchet", 0.5, 0.8], logbar: ["sweep", 0.5, 1.2], bonebar: ["sweep", 0.45, 1.4], icebar: ["ice", 0.3, 1.5], steelbar: ["servo", 0.5, 0.8], press: ["press", 1], cube: ["thud", 0.9], coconut: ["knock", 1], icicle: ["ice", 1], star: ["starfall", 0.8], lavabomb: ["blast", 1], bolt: ["strike", 0.8], slime: ["geyser", 0.9], flame: ["fire", 0.9], hammer: ["sweep", 0.8], axe: ["sweep", 0.8, 1.2], bell: ["gong", 0.8], sheep: ["baa", 0.7], ghost: ["owl", 0.6, 0.75], elephant: ["thud", 0.8, 0.65], robot: ["servo", 0.7], bumper: ["knock", 0.6, 1.3], drum: ["beat", 0.8], wave: ["surf", 1.1], penguin: ["hop", 0.4, 1.5], laser: ["spark1", 0.5], train: ["whistle", 1], scorpion: ["tick", 1, 0.7], sandjet: ["geyser", 0.7, 0.8], jelly: ["bubble", 0.6], anchor: ["sweep", 0.9, 0.8], bubbles: ["bubble", 1, 0.8], cannonball: ["blast", 0.8], foot: ["stampf", 1], paw: ["stampf", 1.25], raptor: ["screech", 0.6], geyser: ["geyser", 1], windup: ["ratchet", 0.6], brick: ["knock", 1], gummy: ["squeak", 0.5], choco: ["geyser", 0.9, 0.7], lolly: ["knock", 0.8, 1.2], pendulum: ["tock", 1], striker: ["press", 0.9], spirit: ["whale", 0.7] };
  const ROLL = { snow: 0.8, rock: 1.2, log: 1.5, daruma: 1.4, cherry: 1.6, candy: 1.6, lavaball: 1, tumble: 2, barrel: 1.5, egg: 1.6, marble: 1.8, doughnut: 1.3, gear: 1.7, comet: 1.2 }, HUM = { top: 1.6, ufo: 1.25, drone: 1.5, hover: 0.9, invader: 1.1 }, GO = { retrocar: 1.25, hover: 1.5, drone: 1.9, skier: 2.2 };
  let flip = 1, rev = 25, frameN = 0, haz = [], hazOf = null, near = { roll: 0, rollP: 0, rollR: 1, hum: 0, humP: 0, humR: 1, twist: 0, steam: 0, steamP: 0, bee: 0, beeP: 0 }, dists = [], H = [], Q = {};
  function around(race, k) { // hazards and things that fly: what is near, what has just come down
    if (hazOf !== race) { hazOf = race; haz = race.T.hazards.map(() => [NaN, NaN]); } for (const x in near) near[x] = 0; near.rollR = near.humR = 1; const L = race.len, my = race.T.ms(k.r, k.s);
    race.T.hazards.forEach((z, i) => {
      const h = race.hazardAt(z, race.t, H), ds = wrap(race.T.ms(z.r, h[0]) - my, L), st = haz[i], f0 = st[0], d0 = st[1]; st[0] = h[4]; st[1] = ds; if (Math.abs(ds) > 75) return;
      const q = race.T.place(z.r, h[0], h[1], h[2] || 0, Q), dist = Math.hypot(q.x - k.x, q.y - k.y, q.z - k.z), v = clamp(1.15 - dist / 55, 0, 1) ** 1.4, p = pan(k, q.x, q.y, q.z), l = LOOK[z.look];
      if (v > 0.02 && l && f0 === f0) for (const c of TICK[z.k] || []) if (f0 !== h[4] && (f0 < h[4] ? f0 < c && h[4] >= c : c > f0 || h[4] >= c)) play(l[0], { v: v * l[1], rate: l[2] || 1, pan: p });
      if (z.hop && v > 0.05 && f0 === f0 && Math.floor(f0 * 2 * z.hop) !== Math.floor(h[4] * 2 * z.hop)) play("hop", { v: v * 0.45, rate: 0.75, pan: p }); // lands and leaps again
      if (h[3] && z.k === "roll" && ROLL[z.look] && v > near.roll) { near.roll = v; near.rollP = p; near.rollR = ROLL[z.look]; } if (h[3] && z.look === "train") { near.steam = Math.max(near.steam, v); near.steamP = p; } if (h[3] && z.look === "tornado") near.twist = Math.max(near.twist, v);
      const hu = z.look === "laser" ? (h[3] ? 1 : 0) : HUM[z.look]; if (hu && v * 0.8 > near.hum && h[3]) { near.hum = v * 0.8; near.humP = p; near.humR = hu; }
      if (GO[z.look] && h[3] && d0 > 0 && ds <= 14 && d0 > 14 && d0 - ds < 12) play("pass", { v: 0.75, rate: GO[z.look], pan: p });
    });
    for (const x of race.shots) if (x.c === "hummel") { const q = race.T.place(x.r, x.s, x.d, x.h, Q), d = Math.hypot(q.x - k.x, q.y - k.y, q.z - k.z), v = clamp(1.1 - d / 60, 0, 1); if (v > near.bee) { near.bee = v; near.beeP = pan(k, q.x, q.y, q.z); } }
  }
  const SOFT = { frost: 1, lawine: 1 };
  // s: { on, track, gas, brake, danger: 0..1 avalanche behind, dt }
  function frame(race, k, s) {
    if (!live() || !fx || !k || !s.on) { quiet(); return; } const vc = race.vc, v = Math.abs(k.v) / vc, t = race.t, name = s.track, boost = k.bt > 0 || k.auto > 0, wet = k.resc > 0;
    // the engine: turns with the wheels, freely in the air, and the more it has to do the brighter it is
    const gas = s.gas ? 1 : 0, aim = wet ? 24 : t < 0 ? 25 + gas * 30 : 27 + 72 * Math.min(1.5, v) ** 0.85 * (boost ? 1.1 : 1) + (k.air && !k.glide ? 9 * gas : 0) + (k.drift ? 3 * Math.sin(t * 17) : 0); rev += (aim - rev) * (1 - Math.exp(-s.dt * (aim > rev ? 7 : 5)));
    engine("me", rev, wet ? 0 : k.glide ? 0.3 : (0.5 + 0.35 * gas + (boost ? 0.15 : 0)), 0, 700 + 5200 * (0.25 + 0.75 * gas) * (0.35 + Math.min(1, v)));
    // the others: the two nearest, higher when they come, lower when they have gone by
    if (++frameN % 3 === 0) around(race, k);
    const l = race.karts.filter((q) => q !== k && !q.done && !(q.resc > 0)).map((q) => [Math.hypot(q.x - k.x, q.y - k.y, q.z - k.z), q]).sort((x, y) => x[0] - y[0]);
    for (let i = 0; i < 2; i++) { const q = l[i]; if (!q || q[0] > 45) { engine("o" + i, 60, 0, 0, 3000); dists[i] = null; continue; } const u = dists[i] && dists[i].q === q[1] ? dists[i] : (dists[i] = { q: q[1], d: q[0], r: 0 }); u.r += ((q[0] - u.d) / Math.max(0.004, s.dt) - u.r) * Math.min(1, s.dt * 6); u.d = q[0]; engine("o" + i, (27 + 68 * Math.min(1.4, Math.abs(q[1].v) / vc) ** 0.85) * clamp(1 - u.r / 160, 0.82, 1.2) * (1.03 + (q[1].i % 4) * 0.035), 0.55 * clamp(1.1 - q[0] / 42, 0, 1) ** 1.5, pan(k, q[1].x, q[1].y, q[1].z), 2600); }
    // tyres and ground
    const R1 = race.T.ribs[k.r], surf = R1.surf[k.seg], ground = !k.air && !wet, soft = SOFT[name], off = ground && (k.rough || surf === 2 || surf === 5 || surf === 6); hold("skid", "skid", ground && k.drift ? 0.3 + 0.12 * (k.stage || 0) : ground && s.brake && v > 0.3 ? 0.3 : 0, 0.92 + 0.1 * (k.stage || 0), 0);
    hold("loose", soft && surf !== 2 ? "snow" : "gravel", off ? Math.min(1, v * 1.8) * (k.rough ? 0.9 : 0.5) : 0, 0.8 + v * 0.5); hold("road", "road", ground && !off ? 0.34 * Math.min(1.3, v) ** 1.5 : 0, 0.7 + v * 0.5);
    hold("wind", "wind", clamp((k.glide ? 0.55 + 0.35 * Math.max(0, -(k.nose || 0)) : 0.26 * v * v) + (boost ? 0.12 : 0) + near.twist * 0.8 + (k.air ? 0.1 : 0), 0, 1.1), 0.75 + 0.45 * v); hold("burn", "burn", boost ? 0.5 : 0, 1.05);
    // what comes towards one
    const dg = s.danger || 0; hold("rumble", "rumble", Math.max(dg * 1.2, near.roll * 0.8), dg * 1.2 > near.roll * 0.8 ? 0.85 + dg * 0.3 : near.rollR, dg ? 0 : near.rollP); hold("hum", "hum", near.hum * 0.4, near.humR, near.humP); hold("steam", "steam", near.steam, 1, near.steamP); hold("bee", "buzz", near.bee * 0.9, 0.95 + near.bee * 0.25, near.beeP);
    const st = Math.abs(wrap(race.T.ms(k.r, k.s) - race.T.start, race.len)); hold("crowd", "crowd", name === "stern" || name === "spuk" ? 0 : clamp(1.1 - st / 85, 0, 1) * 0.55, 1, 0);
    const F = FAR[land]; if (F && t > 2) { if (!farT) farT = t + rnd(2, F[2]); else if (t > farT) { farT = t + rnd(F[1], F[2]); play(F[0], { v: F[3], pan: rnd(-0.8, 0.8) }); } }
  }
  return { play, frame, quiet, land: place, music: M, load: () => { if (o.on()) load(); }, set side(v) { side = v; }, set flip(v) { flip = v; }, pan, get state() { return { ctx: a && a.state, fx: !!fx, shift, loops: Object.keys(LOOPS), tune: now && now.name, want: want.name, land, files: [...files.keys()], rev, near, desk: B, out }; } };
};
