// What one hears in Würmer: recordings (tools/sounds.js cuts them, sound/CREDITS.txt names them), played by shared/audio.js. event() gets everything
// that happens in the world (sim.js), frame() keeps the sounds that go on (fuse, fire, jet ...).
window.WormSound = function (o) { // o: { on(), vol(), music() }
  "use strict";
  const FILES = "af98afbb"; // changes with the files (tools/sounds.js writes it, a test compares)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);
  const A = window.GameAudio({ ...o, files: FILES, cache: "wuermer-sound", level: { mus: 0.36, fx: 0.85, amb: 0.8 }, gap: [12, 26], same: { boom: ["boom1", "boom2", "boom3"], small: ["small1", "small2"], throw: ["throw1", "throw2"], whack: ["whack1", "whack2"], baa: ["baa1", "baa2"], jump: ["jump1", "jump2"], ouch: ["ouch1", "ouch2", "ouch3", "ouch4"], splash: ["splash1", "splash2"], tock: ["tock1", "tock2"] } });
  let world = "", cam = null, farT = 9000, go = 0; const lastOf = {};
  // where something is for the ears: quieter further away from the picture, left and right
  const at = (x, y) => { if (!cam || !Number.isFinite(x)) return { v: 1, pan: 0 }; const d = (x - cam.x) * cam.z, e = ((Number.isFinite(y) ? y : cam.y) - cam.y) * cam.z; return { v: clamp(1.25 - Math.sqrt(d * d + e * e) / 1500, 0.25, 1), pan: clamp(d / 900, -0.8, 0.8) }; };
  const near = (n, x, y, v = 1, q) => { const p = at(x, y); return A.play(n, { v: v * p.v, pan: p.pan, ...q }); }, seldom = (k, ms) => { const t = performance.now(); if (t - (lastOf[k] || 0) < ms) return false; lastOf[k] = t; return true; };
  const SHOT = { baz: ["baz", 0.85], nade: ["throw", 0.8], split: ["throw", 0.8], ban: ["throw", 0.8], gott: ["throw", 0.9], brand: ["throw", 0.8], schrot: ["schrot", 0.9], faust: ["punch", 0.9], bat: ["swing", 0.9], mine: ["drop", 0.8], dyn: ["match", 0.8], schaf: ["baa", 0.9], super: ["baa", 0.9] };
  function event(e, W, c) {
    cam = c; const [k, x, y, r] = e, worm = (t, i) => W.worms.find((w) => w.t === t && w.i === i) || {};
    if (k === "boom") { if (r > 80) near("huge", x, y); else if (r >= 26) { near("boom", x, y, clamp(0.55 + r / 110, 0, 1), { rate: clamp(1.2 - r / 230, 0.8, 1.15) }); if (r > 55) near("small", x, y, 0.5, { rate: 0.7 }); } else near("small", x, y, r < 14 ? 0.35 : 0.7); }
    else if (k === "shot") { const s = SHOT[x]; if (s) near(s[0], y, r, s[1]); if (x === "super") near("punch", y, r, 0.4); } else if (k === "tock") { if (seldom("tock", 50)) near("tock", x, y, clamp(r / 7, 0.12, 0.9)); } else if (k === "ouch") { const w = worm(x, y); if (seldom("ouch" + x + y, 260)) near("ouch", w.x, w.y, 0.75); } else if (k === "burn") { const w = worm(x, y); if (seldom("ouch" + x + y, 700)) near("ouch", w.x, w.y, 0.4, { rate: 1.2 }); }
    else if (k === "jump") near(r === "b" ? "flip" : "jump", x, y, 0.75); else if (k === "land" || k === "bump") { if (seldom("land", 70)) near("land", x, y, clamp(r / 11, 0.12, 0.8)); } else if (k === "whack") near("whack", x, y); else if (k === "drown") { near("splash", x, W.sea); near("blub", x, W.sea, 0.7, { wait: 0.7 }); } else if (k === "plop") near("plop", x, W.sea, 0.7); else if (k === "hurt") { const w = worm(x, y); near("hurt", w.x, w.y, 0.6); } else if (k === "die") { const w = worm(x, y); near("die", w.x, w.y, 0.9); }
    else if (k === "click") near("click", x, y, 0.9); else if (k === "choir") near("evil", x, y); else if (k === "crate") near("crate", x, y, 0.8); else if (k === "take") near("take", x, y, 0.9); else if (k === "hook") near("hook", x, y, 0.8); else if (k === "miss") A.play("throw", { v: 0.5, rate: 1.3 }); else if (k === "free") A.play("free", { v: 0.6 }); else if (k === "tele") A.play("tele", { v: 0.9 }); else if (k === "clang") near("clang", x, y, 0.8); else if (k === "plane") { A.play(y ? "plane" : "fall", { v: 0.8 }); } else if (k === "piano") near("piano", x, y);
  }
  let known = new Set();
  function frame(W, c, ms, still) {
    if (!A.live()) return; cam = c; if (still) { A.quiet(); return; } let fuse = 0, fire = 0, prop = 0, p = 0; const fresh = new Set(); for (const q of W.things) { fresh.add(q.id); const a = at(q.x, q.y); if (q.k === "dyn") { fuse = Math.max(fuse, a.v); p = a.pan; } else if (q.k === "flam") fire += 0.07 * a.v; else if (q.k === "super") prop = 0.6 * a.v; else if (q.k === "bitban" && !known.has(q.id)) near("banana", q.x, q.y, 0.7); if ((q.k === "schaf" || q.k === "super") && seldom("baa" + q.id, 2300 + (q.id % 7) * 180)) near("baa", q.x, q.y, 0.7); } known = fresh; const w = W.worms[W.who];
    A.hold("fuse", "fuse", fuse * 0.6, 1, p); A.hold("fire", "fire", clamp(fire, 0, 0.75)); if (fire > 0 && !frame.f) A.play("whoomp", { v: 0.6 }); frame.f = fire > 0; A.hold("jet", "jet", Math.max(prop, w && w.jet ? (W.keys & 7 ? 0.7 : 0.25) : 0), w && w.jet ? 1 : 1.3); A.hold("dig", w && w.dig ? (w.da === 1024 ? "drill" : "torch") : "", w && w.dig ? 0.65 : 0); if (w && w.go !== go) { go = w.go; if (W.k % 13 < 2 && seldom("step", 170)) near("step", w.x, w.y, 0.55); }
    if ((farT -= ms) < 0) { farT = rnd(20, 50) * 1000; const l = FAR[world]; if (l) A.play(l[Math.floor(Math.random() * l.length)], { v: rnd(0.2, 0.4), pan: rnd(-0.8, 0.8) }); }
  }
  const FAR = { wiese: ["rooster", "church"], wueste: ["gust"], eis: ["gust", "chime"], pilz: ["owl", "frog", "chime"], zucker: ["chime"], spuk: ["owl", "church", "gust"], mond: [] };
  return {
    play: A.play, event, frame, fx: (k) => { if (k === "plane") A.play("prop", { v: 0.45 }); else if (k === "flood") A.play("flood", { v: 0.8 }); }, // load, loaded: the bar needs no sound
    place(w) { if (w === world) return; world = w; A.around(w); A.radio([1, 2, 3].map((n) => w + n)); farT = rnd(10, 25) * 1000; },
    off() { world = ""; A.quiet(); A.around(""); A.radio([]); }, end: () => { A.quiet(); A.jingle("end"); }, get state() { return { ...A.state, world }; }
  };
};
