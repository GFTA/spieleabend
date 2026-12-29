// The sounds are recordings: every name the game plays must be in the file, every track has its music, and everything is credited.
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"); const P = path.join(__dirname, "..", "public"), D = path.join(P, "sound"), Tr = require("../public/tracks2.js");
const read = (f) => fs.readFileSync(path.join(P, f), "utf8"), fx = JSON.parse(read("sound/fx.json")).at, len = JSON.parse(read("sound/music.json")), snd = read("sound.js"), app = read("app.js");
test("every sound the game asks for exists", () => {
  const names = new Set(); for (const m of (snd + app).matchAll(/(?:play|plain|near)\("(\w+)"(?! \+)/g)) names.add(m[1]); for (const m of snd.matchAll(/hold\([^,]+, "(\w+)"/g)) names.add(m[1]);
  for (const m of /const LOOK = \{(.*?)\};/s.exec(snd)[1].matchAll(/\["(\w+)"/g)) names.add(m[1]); for (const m of /FAR = \{(.*?)\};/s.exec(snd)[1].matchAll(/\["(\w+)"/g)) names.add(m[1]);
  for (const n of ["cannon", "klaxon", "ghost", "sticky", "steam", "beep", "beep2", "beep3", "spark1", "spark2", "spark3", "turbo1", "turbo2", "turbo3", "snow", "gravel"]) names.add(n); assert.ok(names.size > 60); for (const n of names) assert.ok(fx[n], n);
  const same = /const SAME = \{(.*?)\}, last/s.exec(snd)[1]; for (const m of same.matchAll(/"(\w+)"/g)) assert.ok(fx[m[1]], m[1]);
  const used = new Set([...app.matchAll(/sfx\("(\w+)"/g)].map((m) => m[1])), has = /effects: \(\) => \(\{(.*?)\n  \}\) \}\);/s.exec(app)[1]; for (const n of used) assert.match(has, new RegExp(`\\b${n}:`), n);
});
test("music, last lap and surroundings of every track", () => {
  for (const id0 of Tr.LIST) for (const t of ["", "-last"]) { const id = Tr.DEFS[id0].like || id0; if (t && !len[id + t]) continue; assert.ok(len[id + t] > 40, id + t); assert.ok(fs.statSync(path.join(D, `mus-${id}${t}.mp3`)).size > 3e5); }
  for (const n of ["garage", "best", "good", "poor"]) assert.ok(len[n] > 40 && fs.existsSync(path.join(D, `mus-${n}.mp3`))); for (const m of snd.matchAll(/"(jin-\w+)"/g)) assert.ok(fs.existsSync(path.join(D, m[1] + ".mp3")), m[1]);
  for (const m of /const LAND = \{(.*?)\};/s.exec(snd)[1].matchAll(/: "(\w+)"/g)) assert.ok(len["amb-" + m[1]] && fs.existsSync(path.join(D, `amb-${m[1]}.mp3`)), m[1]);
});
test("the version in sound.js belongs to the files", () => {
  const h = require("crypto").createHash("sha1"); for (const f of fs.readdirSync(D).sort()) if (/\.(mp3|json)$/.test(f)) h.update(f).update(fs.readFileSync(path.join(D, f))); assert.equal(/const FILES = "(\w+)"/.exec(snd)[1], h.digest("hex").slice(0, 8), "run tools/sounds.js");
});
test("nothing hums from an oscillator, and where everything comes from is written down", () => {
  assert.doesNotMatch(snd + app, /createOscillator|createPeriodicWave|\btone\(/); const c = fs.readFileSync(path.join(D, "CREDITS.txt"), "utf8"), tool = fs.readFileSync(path.join(__dirname, "..", "tools", "sounds.js"), "utf8");
  for (const m of tool.matchAll(/(?:\bB\(|bsb\/)"?(\d{4})/g)) assert.ok(c.includes(m[1]), `recording ${m[1]} is missing in CREDITS.txt`); assert.match(c, /CC0/);
});

// ---------- a whole race with a pretended loudspeaker ----------
const log = []; let clock = 0; const param = (v = 0) => ({ get value() { return v; }, set value(x) { assert.ok(Number.isFinite(x), "a value that is no number"); v = x; }, setTargetAtTime(x, t, c) { assert.ok(Number.isFinite(x) && Number.isFinite(t) && c > 0, "a value that is no number"); v = x; }, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const node = (kind) => { const n = { kind, gain: param(1), pan: param(), frequency: param(), Q: param(), playbackRate: param(1), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: (d) => { (n.to = n.to || []).push(d); return d; }, disconnect() {}, stop() { n.off = true; }, start(t, o, d) { assert.ok(t === undefined || Number.isFinite(t)); log.push({ n, o, d, at: clock }); } }; return n; };
class Ctx { constructor(ch, l, sr) { this.sr = sr; this.state = "running"; this.destination = node("out"); } get currentTime() { return clock; } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } createGain() { return node("gain"); } createDynamicsCompressor() { return node("limit"); } createWaveShaper() { return node("shape"); } createStereoPanner() { return node("pan"); } createBiquadFilter() { return node("filter"); } createBufferSource() { return node("source"); }
  decodeAudioData() { const d = new Float32Array(32000); d[3200 + 640] = 1; return Promise.resolve({ duration: 90, sampleRate: 32000, getChannelData: () => d }); } }
test("all tracks by ear: hazards, engine, ground; nothing piles up and no value is no number", async () => {
  const had = {}, put = (k, v) => { had[k] = globalThis[k]; globalThis[k] = v; }; put("window", { AudioContext: Ctx, OfflineAudioContext: Ctx }); put("document", { hidden: false, addEventListener() {} }); put("fetch", async (f) => ({ ok: true, arrayBuffer: async () => { const b = fs.readFileSync(path.join(P, f.replace(/\?.*/, ""))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } })); let look = null; put("setInterval", (f) => { look = f; return 0; });
  try {
    (0, eval)(snd); const H = window.KartSound({ on: () => true, vol: () => 1, music: () => true }), Rc = require("../public/race.js"), turn = () => new Promise((r) => setImmediate(r)); look(); H.music.garage(); for (let i = 0; i < 20; i++) await turn(); look(); assert.equal(H.state.out.gain.value, 1, "the main slider is up"); assert.ok(H.state.desk.mus.gain.value > 0.3); assert.ok(Math.abs(H.state.shift - 0.02) < 1e-3, "how far this decoder is off");
    const nameOf = (o) => Object.keys(fx).find((k) => Math.abs(fx[k][0] + H.state.shift - o) < 1e-4), LOOKS = { press: "press", cube: "thud", coconut: "knock", icicle: "ice", star: "starfall", lavabomb: "blast", bolt: "strike", slime: "geyser", flame: "fire", hammer: "sweep", axe: "sweep", bell: "gong", sheep: "baa", ghost: "owl", robot: "servo", drum: "beat", wave: "surf", retrocar: "pass", skier: "pass", train: "whistle", foot: "stampf", raptor: "screech", geyser: "geyser", windup: "ratchet", gummy: "squeak", pendulum: "tock", cannonball: "blast", brick: "knock", spirit: "whale", sandjet: "geyser", jelly: "bubble" };
    for (const id of Tr.LIST) {
      const R = Rc.create(Array.from({ length: 8 }, (_, i) => ({ kart: "flitzer", lv: 1 + i % 3, bot: true })), { track: id, cls: 2, laps: 3, seed: 4 }), k = R.karts[2]; log.length = 0; R.actT = [0, 0, 0]; const as = Tr.DEFS[id].like || id; H.land(as); H.music.race(as); for (let i = 0; i < 8; i++) await turn(); assert.equal(H.state.tune, "mus-" + as);
      R.t = -3; const t0 = clock, count = {}; let most = 0; for (let i = 0; i < 60 * 75; i++) { clock += 1 / 60; R.step(); R.out.length = 0; H.frame(R, k, { on: true, track: as, gas: true, brake: false, danger: 0, dt: 1 / 60 }); most = Math.max(most, H.state.loops.length); }
      for (const l of log) { if (l.d === undefined) continue; const n = nameOf(l.o); assert.ok(n, `${id}: ${l.o}`); count[n] = (count[n] || 0) + 1; } if (process.env.SHOW) console.log(id, JSON.stringify(count), "loops at most", most);
      const all = Object.values(count).reduce((a, b) => a + b, 0); assert.ok(all < 150, `${id}: ${all} sounds in 75 s`); assert.ok(most <= 18, `${id}: ${most} voices`); for (const z of R.T.hazards) { const w = LOOKS[z.look]; if (w) assert.ok(count[w] || count[w + "2"], `${id}: ${z.look} is silent`); } assert.ok(H.state.rev > 40 || k.v < 12, `${id}: ${H.state.rev}`); assert.ok(clock > t0);
    }
    // the volume is the very last thing: a limiter behind it would make up for what is turned down
    { const seen = [], walk = (n) => { seen.push(n.kind); for (const m of n.to || []) walk(m); }; walk(H.state.desk.mus); assert.ok(seen.includes("limit") && seen.includes("shape")); assert.deepEqual(H.state.out.to.map((n) => n.kind), ["out"]); assert.ok(H.state.desk.mus.to.every((n) => n !== H.state.out)); }
    H.music.last("sonne"); for (let i = 0; i < 8; i++) await turn(); assert.equal(H.state.tune, "mus-sonne-last"); H.music.last("uhr"); for (let i = 0; i < 8; i++) await turn(); assert.equal(H.state.tune, "mus-uhr"); H.music.finish(1, 8); for (let i = 0; i < 8; i++) await turn(); assert.equal(H.state.tune, "mus-best"); H.music.off(); assert.equal(H.state.tune, null);
    for (let i = 0; i < 50; i++) H.quiet(); assert.equal(H.state.loops.length, 0, "silence after the race");
  } finally { for (const k in had) globalThis[k] = had[k]; }
});
test("the volume slider follows the ear: half way is about half as loud, no jump at the beginning", () => {
  const kit = fs.readFileSync(path.join(__dirname, "..", "..", "shared", "kit.js"), "utf8"), f = new Function("volPos", "return " + /const loud = \(\) => ([^;]+);/.exec(kit)[1]), heard = (p) => 2 ** (20 * Math.log10(f(p)) / 10);
  assert.equal(f(1), 1); assert.equal(f(0), 0); assert.ok(heard(0.5) > 0.35 && heard(0.5) < 0.55, `half way sounds like ${heard(0.5)}`); let last = 0; for (let p = 0.05; p <= 1.001; p += 0.05) { const h = heard(p); assert.ok(h - last < 0.08, `step at ${p}: ${h - last}`); last = h; } assert.doesNotMatch(app, /pref\("vol"/);
});
test("what the display takes for the number of a kart is one", () => { // the place of a lightning bolt once was, and stopped the picture
  const not = new Set([.../const NOKART = new Set\(\[(.*?)\]\)/.exec(app)[1].matchAll(/"(\w+)"/g)].map((m) => m[1])), race = read("race.js"); let n = 0;
  for (const m of race.matchAll(/\bev\("(\w+)"(?:, ([^,)]+))?/g)) { n++; if (!/^(k|j|sa \? \w+ : \w+)\.i$|^i$|^x\.by$/.test(m[2] || "")) assert.ok(not.has(m[1]), `${m[1]}: ${m[2]}`); } assert.ok(n > 40 && not.has("box")); assert.match(app, /try \{ onRace\(e\); \} catch/);
});
