// The sounds are recordings: every name the game plays must be in the file, every world has its music, everything is credited, and a round by ear stays calm.
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"); const P = path.join(__dirname, "..", "public"), D = path.join(P, "sound"), C = require("../public/course.js"), Ph = require("../public/physics.js"), H = require("../public/holes.js"), G = require("../public/game.js");
const read = (f) => fs.readFileSync(path.join(P, f), "utf8"), fx = JSON.parse(read("sound/fx.json")).at, len = JSON.parse(read("sound/music.json")), snd = read("sound.js"), app = read("app.js"), shared = fs.readFileSync(path.join(__dirname, "../../shared/audio.js"), "utf8"), WORLDS = Object.keys(H.BUILT);
test("music and surroundings of every world, and the version belongs to the files", () => {
  for (const w of WORLDS) { for (const n of [1, 2, 3, 4]) assert.ok(fs.existsSync(path.join(D, `mus-${w}${n}.mp3`)), w + n); assert.ok(fs.existsSync(path.join(D, `amb-${w}.mp3`)) && len["amb-" + w] > 20, w); } assert.ok(fs.existsSync(path.join(D, "mus-end.mp3")));
  const h = require("crypto").createHash("sha1"); for (const f of fs.readdirSync(D).sort()) if (/\.(mp3|json)$/.test(f)) h.update(f).update(fs.readFileSync(path.join(D, f))); assert.equal(/const FILES = "(\w+)"/.exec(snd)[1], h.digest("hex").slice(0, 8), "run tools/sounds.js");
});
test("nothing is synthesised, every recording is credited", () => {
  assert.doesNotMatch(snd + shared + app, /createOscillator|createPeriodicWave|tone\(\d/); const c = fs.readFileSync(path.join(D, "CREDITS.txt"), "utf8"), tool = fs.readFileSync(path.join(__dirname, "..", "tools", "sounds.js"), "utf8");
  for (const n of new Set([...tool.matchAll(/\bB\("(\d{4})"/g), ...tool.matchAll(/bsb\/(\d{4})/g)].map((m) => m[1]))) assert.match(c, new RegExp("\\b" + n + "\\b"), "credits: " + n);
});
// ---------- a round with a pretended loudspeaker ----------
const log = []; let clock = 0; const param = (v = 0) => ({ get value() { return v; }, set value(x) { assert.ok(Number.isFinite(x), "a value that is no number"); v = x; }, setTargetAtTime(x, t, c) { assert.ok(Number.isFinite(x) && Number.isFinite(t) && c > 0, "a value that is no number"); v = x; }, cancelScheduledValues() {} });
const node = (kind) => { const n = { kind, gain: param(1), pan: param(), frequency: param(), Q: param(), playbackRate: param(1), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: (d) => { (n.to = n.to || []).push(d); return d; }, disconnect() {}, stop() { n.off = true; }, start(t, o, d) { assert.ok(t === undefined || Number.isFinite(t)); log.push({ n, o, d }); } }; return n; };
class Ctx { constructor() { this.state = "running"; this.destination = node("out"); } get currentTime() { return clock; } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } createGain() { return node("gain"); } createDynamicsCompressor() { return node("limit"); } createWaveShaper() { return node("shape"); } createStereoPanner() { return node("pan"); } createBiquadFilter() { return node("filter"); } createBufferSource() { return node("source"); }
  decodeAudioData() { const d = new Float32Array(32000); d[3200 + 640] = 1; return Promise.resolve({ duration: 90, sampleRate: 32000, getChannelData: () => d }); } }
test("a stroke on all 72 holes by ear: every name exists, no value is no number, nothing piles up", async () => {
  const had = {}, put = (k, v) => { had[k] = globalThis[k]; globalThis[k] = v; }, timers = []; let music = true, on = true, look = null;
  put("window", { AudioContext: Ctx, OfflineAudioContext: Ctx, MinigolfPhysics: Ph }); put("document", { hidden: false, addEventListener() {} }); put("fetch", async (f) => ({ ok: true, arrayBuffer: async () => { const b = fs.readFileSync(path.join(P, f.replace(/\?.*/, ""))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } })); put("setInterval", (f) => { look = f; return 0; });
  const real = globalThis.setTimeout; put("setTimeout", (f, ms) => { timers.push([ms, f]); return 0; }); const turn = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); }, run = async () => { for (const [, f] of timers.splice(0)) f(); await turn(); };
  try {
    (0, eval)(shared); (0, eval)(snd); const A = window.GolfSound({ on: () => on, vol: () => 1, music: () => music }); look(); await turn(); assert.equal(A.state.fx, true); assert.ok(Math.abs(A.state.shift - 0.02) < 1e-3, "how far this decoder is off");
    const nameOf = (o) => Object.keys(fx).find((k) => Math.abs(fx[k][0] + A.state.shift - o) < 1e-4), heard = {};
    for (const w of WORLDS) for (const [n, c] of H.BUILT[w]) {
      const L = C.compile(c, w); A.place(w, L); log.length = 0; let most = 0;
      for (const p of [0.35, 0.9]) { const S = Ph.create(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(L.tee.d * Math.PI / 2), dz: -Math.cos(L.tee.d * Math.PI / 2), p }, 0); A.fx("putt", p); for (let i = 0; i < 60 * 20; i++) { clock += 1 / 60; for (let j = 0; j < 4 && !S.res; j++) { Ph.step(S); for (const e of S.ev) if (e.v > 1) A.fx(e.k, e.v); S.ev.length = 0; } A.frame({ x: S.x, y: S.y, z: S.z, yaw: 0.3 }, S.res ? null : S, i * 4, 1000 / 60); most = Math.max(most, A.state.loops.length); } }
      const l = log.filter((q) => q.d !== undefined); for (const q of l) { const k = nameOf(q.o); assert.ok(k, `${w} ${n}: ${q.o}`); heard[k] = (heard[k] || 0) + 1; } assert.ok(l.length < 100, `${w} ${n}: ${l.length} sounds in 40 s`); assert.ok(most <= 9, `${w} ${n}: ${most} voices`);
    }
    for (const k of ["cup", "rim", "bump", "hop", "pit", "warp2", "loop", "whirl", "portal", "belt", "board", "scoop", "tip", "cannon", "fire", "geyser", "plate", "open"]) { log.length = 0; A.fx(k, 1); assert.equal(log.length, 1, k); assert.ok(nameOf(log[0].o), k); }
    for (const k of ["wet", "lava", "dry"]) { log.length = 0; A.fx("out", k); assert.ok(nameOf(log[0].o), k); }
    for (const m of app.matchAll(/says\("(\w+)"/g)) assert.ok(fx[m[1]], m[1]); for (const k of ["mill", "brook", "bubble", "swirl"]) assert.ok(fx[k][2], k + " goes on");
    // the radio: one piece after the other, never the same twice, a pause between; switched off: silence at once, and nothing new
    A.off(); await run(); A.place("zauber", null); const seen = []; for (let i = 0; i < 12; i++) { await run(); const t = A.state.tune; assert.match(t || "", /^zauber\d$/); assert.notEqual(t, seen[seen.length - 1]); seen.push(t); const me = log.filter((q) => q.n.onended).pop().n; me.onended(); assert.equal(A.state.tune, null); assert.ok(timers.every(([ms]) => ms >= 16000), "a pause"); } assert.equal(new Set(seen.slice(0, 4)).size, 4);
    await run(); assert.ok(A.state.tune); music = false; look(); assert.equal(A.state.tune, null); await run(); assert.equal(A.state.tune, null); music = true; look(); await run(); assert.ok(A.state.tune); A.place("pirat", null); assert.match(A.state.tune, /^zauber/, "it plays to its end"); A.off(); await run(); assert.equal(A.state.tune, null);
    for (let i = 0; i < 70; i++) A.quiet(); assert.equal(A.state.loops.length, 0);
  } finally { for (const k in had) globalThis[k] = had[k]; }
});
