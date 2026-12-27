// Not a test: is a hole more than "full power until the corner"? Plays it with a blunt hand that always strikes with the same power along the way (and only putts
// properly close to the cup) and with the strong computer. A good hole punishes the blunt hand: at least 1.5 strokes more. Close to 0 = boring (Artur 2026-12-27:
// "man braucht einfach nur mehr Full-Power-Schläge, das ist langweilig").
//   node test/dull.js [world] [hole number, 0 = all] [rounds]
"use strict";
const C = require("../public/course.js"), F = require("../public/free.js"), P = require("../public/physics.js"), G = require("../public/game.js"), { gauss } = require("./ace.js");
const tee = (L) => [L.tee.x, L.tee.y + C.R, L.tee.z], MAX = 10;
function round(L, k, stroke) { let at = tee(L), n = 0, w = 0; while (n < MAX) { const d = stroke(at, k); if (d.gain !== undefined && d.gain < 0.8 && L.timed && w < 24) { w++; k += 84; continue; } w = 0; const r = P.run(L, at, d, k); n++; k += r.n + 300; if (r.res === "in") return n; at = r.at; } return MAX + 1; }
const turn = (dx, dz, a) => ({ dx: dx * Math.cos(a) - dz * Math.sin(a), dz: dx * Math.sin(a) + dz * Math.cos(a) });
const near = (L, at) => L.left(at[0], at[2], at[1]) < 3.5;
const good = (L) => (at, k) => { const d = G.think(L, at, k, 40), q = turn(d.dx, d.dz, gauss() * 0.008); return { dx: q.dx, dz: q.dz, p: Math.max(0.03, Math.min(1, d.p * (1 + gauss() * 0.02))), gain: d.gain }; };
const blunt = (L, p, far) => (at, k) => { if (near(L, at)) return Object.assign(good(L)(at, k), { gain: 9 }); const q = L.lead(at[0], at[2], at[1], far), x = q[0] - at[0], z = q[1] - at[2], l = Math.hypot(x, z) || 1, d = turn(x / l, z / l, gauss() * 0.015); return { dx: d.dx, dz: d.dz, p }; };
function measure(L, N) { const mean = (f) => { let s = 0; for (let i = 0; i < N; i++) s += round(L, i * 211, f); return s / N; }, g = mean(good(L)), b = [[1, 3], [1, 6], [0.75, 4]].map(([p, far]) => mean(blunt(L, p, far))); return { good: g, blunt: Math.min(...b), more: Math.min(...b) - g }; }
module.exports = { measure };
if (require.main === module) for (const W of process.argv[2] ? [process.argv[2]] : Object.keys(F.SITES)) { const l = F.SITES[W].holes, all = []; l.forEach((h, i) => { if (+process.argv[3] && +process.argv[3] !== i + 1) return; const m = measure(C.compile("@" + i, W), +process.argv[4] || 30); all.push(m.more); console.log(`${String(i + 1).padStart(2)} ${h.name.padEnd(26)} P${h.par}  gut ${m.good.toFixed(1)}  stumpf ${m.blunt.toFixed(1)}  Abstand ${m.more.toFixed(1)}${m.more < 1 ? "  LANGWEILIG" : ""}`); }); console.log(W, "im Schnitt", (all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)); }
