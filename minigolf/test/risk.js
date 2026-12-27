// Not a test: is a short cut a real decision? Plays the drawn holes (free.js) many times, once always the safe way and once always the short cut,
// with hands of different steadiness, and prints the average number of strokes. A good short cut: a shaky hand loses with it, a steady one wins.
//   node test/risk.js [hole number, 0 = all with a short cut] [rounds] [world]
"use strict";
const C = require("../public/course.js"), F = require("../public/free.js"), P = require("../public/physics.js"), G = require("../public/game.js"), { gauss } = require("./ace.js");
const HANDS = [["wacklig", 0.03, 0.06, 48], ["normal", 0.0157, 0.03, 30], ["ruhig", 0.0079, 0.012, 19]]; // direction (radians), power, moment (steps)
const tee = (L) => [L.tee.x, L.tee.y + C.R, L.tee.z], run = (L, at, h, k) => P.run(L, at, { dx: Math.sin(h[0]), dz: -Math.cos(h[0]), p: h[1] }, k);
const shaky = (h, H) => [h[0] + gauss() * H[1], Math.max(0.03, Math.min(1, h[1] * (1 + gauss() * H[2])))];
// from here on like the strong computer, but with this hand; never over the short cut (safe: a hole without it)
function rest(L, at, H, k, n) { let w = 0; while (n < 12) { const d = G.think(L, at, k, 40); if (d.gain < 0.8 && L.timed && w < 24) { w++; k += 84; continue; } w = 0; const r = run(L, at, shaky([Math.atan2(d.dx, -d.dz), d.p], H), k); n++; k += r.n + 300; if (r.res === "in") return n; at = r.at; } return 12; }
// the best stroke for the short cut with this hand: how it goes on afterwards counts too (a guess: 1 more stroke if it is over, 0 if in the cup)
function plan(L, cut, H) {
  const o = tee(L), T = cut.aim, list = []; let best = null;
  for (let i = 0; i < 2600; i++) { const h = [Math.atan2(T[0] - o[0], -(T[1] - o[2])) + (Math.random() - 0.5) * 0.16, 0.25 + 0.75 * Math.random()], k = Math.random() * 1400 | 0, r = run(L, o, h, k); if (r.res === "in" || r.res === "rest" && cut.over(r.at)) list.push([h, k, r.res === "in" ? 1 : 0]); }
  for (const [h, k] of list.sort((a, b) => b[2] - a[2]).slice(0, 60)) { let s = 0; for (let j = 0; j < 24; j++) { const r = run(L, o, shaky(h, H), Math.max(0, k + Math.round(gauss() * H[3]))); s += r.res === "in" ? 0 : r.res === "rest" && cut.over(r.at) ? 1.3 : 2.6; } if (!best || s < best.s) best = { s, h, k }; }
  return best;
}
function cutWay(L, cut, H, b) { let n = 0, at = tee(L); while (n < 12) { const k = b.k + Math.round(gauss() * H[3]) + 0, r = run(L, at, shaky(b.h, H), Math.max(0, k)); n++; if (r.res === "in") return n; if (r.res === "out") continue; return cut.over(r.at) ? rest(L, r.at, H, 500, n) : rest(cut.safe, r.at, H, 500, n); } return 12; }
function compare(i, N, name, world) {
  const W = world || "muehltal", D = F.SITES[W].holes[i], keep = JSON.stringify(D), L = C.free("@" + i, W); if (!L.ok) { console.log(name, L.why); return; }
  D.floors = D.floors.filter((f) => !D.cut.floors.includes(f.id)); if (D.walls) D.walls = D.walls.filter((w) => !D.cut.floors.includes(w.on)); D.gaps = []; D.kicks = []; D.rails = (D.rails || []).filter((w) => !D.cut.floors.includes(w.on)); const safe = C.free("@" + i, W); Object.assign(D, JSON.parse(keep));
  const cut = { aim: L.free.cut.aim, safe, over: (at) => L.left(at[0], at[2], at[1]) < L.free.cut.near };
  console.log(`${name || D.name} (Par ${D.par})`);
  for (const H of HANDS) { let a = 0, b = 0, outs = 0; const p = plan(L, cut, H); for (let j = 0; j < N; j++) { a += rest(safe, tee(L), H, j * 37, 0); if (p) b += cutWay(L, cut, H, p); } if (p) for (let j = 0; j < N; j++) { const r = run(L, tee(L), shaky(p.h, H), Math.max(0, p.k + Math.round(gauss() * H[3]))); if (r.res === "out") outs++; } console.log(`  ${H[0].padEnd(8)} sicher ${(a / N).toFixed(2)}   Abkürzung ${p ? (b / N).toFixed(2) : "geht nicht"}   (im Wasser oder Aus: ${(outs / N * 100).toFixed(0)} %)`); }
}
module.exports = { compare };
if (require.main === module) { const W = process.argv[4] || "muehltal", l = F.SITES[W].holes; for (const i of +process.argv[2] ? [+process.argv[2] - 1] : l.map((h, i) => i).filter((i) => l[i].cut)) compare(i, +process.argv[3] || 160, "", W); }
