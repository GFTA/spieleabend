// Not a test: plays every built hole many times with the strong computer and prints how many strokes it needs (that is where the pars come from).
//   node test/par.js [world] [rounds]      node test/par.js roll [rounds]
"use strict";
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js"), G = require("../public/game.js");
const only = process.argv[2], N = +process.argv[3] || 14;
const SK = { 2: [18, 0.032, 0.075], 3: [40, 0.009, 0.024] };
const shake = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;
function play(L, lv) {
  let at = [L.tee.x, L.tee.y + C.R, L.tee.z], k = Math.floor(Math.random() * 5000), n = 0, outs = 0;
  while (n < 12) {
    const d = G.think(L, at, k, SK[lv][0], Math.random() < 0.25), t = shake() * SK[lv][1], c = Math.cos(t), s = Math.sin(t);
    const r = P.run(L, at, { dx: d.dx * c - d.dz * s, dz: d.dx * s + d.dz * c, p: Math.min(1, d.p * (1 + shake() * SK[lv][2])) }, k);
    n++; k += r.n + 400; if (r.res === "in") return { n, outs }; if (r.res === "out") outs++; at = r.at;
  }
  return { n: 12, outs, stuck: at };
}
function row(name, code, w, par) {
  const L = C.compile(code, w); if (!L.ok) { console.log("BAD ", name, L.why); return; }
  const out = [3, 2].map((lv) => { const l = []; for (let i = 0; i < N; i++) l.push(play(L, lv)); const a = l.map((x) => x.n).sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y, 0) / N, med: a[N >> 1], min: a[0], max: a[N - 1], outs: l.reduce((x, y) => x + y.outs, 0) / N, stuck: l.filter((x) => x.stuck).map((x) => x.stuck.map((v) => +v.toFixed(1))) }; });
  console.log(`${name.padEnd(24)} par ${par} est ${H.parOf(L)} | Profi ${out[0].avg.toFixed(1)} (${out[0].min}-${out[0].max}) | Normal ${out[1].avg.toFixed(1)} (${out[1].min}-${out[1].max}) outs ${out[1].outs.toFixed(1)}`, out[0].stuck.concat(out[1].stuck).slice(0, 3).map(String).join(" ; "));
  return [out[0].avg, out[1].avg, H.parOf(L)];
}
if (require.main === module) {
  if (only === "roll") for (let i = 0; i < N * 12; i++) { const w = Object.keys(H.WORLDS)[i % 12], h = H.roll(w, (i % 13) / 12); row(h.c.slice(0, 80), h.c, w, h.p); }
  else for (const w of Object.keys(H.BUILT)) if (!only || only === w) { console.log("== " + w); for (const h of H.BUILT[w]) row(h[0], h[1], w, h[2]); }
}
