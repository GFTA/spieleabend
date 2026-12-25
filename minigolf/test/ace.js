// Not a test: looks for the hole-in-one on every built hole and tells a skilled shot from a gift.
//   node test/ace.js [world|all] [tries] [from] [to]
// hand: how often a very steady hand (0.45 degrees, 1.2 % power, 80 ms) that KNOWS the shot gets it · good: a good player's hand (0.9 degrees, 3 %)
// plain: the same steady hand, but only ways with at most three touches of a wall (the ones a player can see)
// casual: strokes roughly along the lane with any power, what somebody gets who does not think · blind: any direction, any power
"use strict";
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js");
const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) / 0.7071; };
const shot = (L, a, p, k, max) => P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(a), dz: -Math.cos(a), p }, k, max || 16 * P.HZ);
const near = (h) => (g, r, t) => ({ a: h.a + gauss() * g, p: Math.max(0.02, Math.min(1, h.p * (1 + gauss() * r))), k: Math.max(0, Math.round(h.k + gauss() * t)) });
function rate(L, h, m, g, r, t) { const f = near(h); let n = 0; for (let j = 0; j < m; j++) { const q = f(g, r, t); if (shot(L, q.a, q.p, q.k).res === "in") n++; } return n / m; }
// how good an end is: in the cup, else how far it still is
const score = (L, r) => (r.res === "in" ? -1 : r.res === "out" ? 99 : C.wayLeft(L, r.at[0], r.at[2], r.at[1]));
// how many times a stroke touches a wall or an obstacle on its way
function touches(L, h) { const S = P.create(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(h.a), dz: -Math.cos(h.a), p: h.p }, h.k); let n = 0, last = -99; while (!S.res && S.k - h.k < 16 * P.HZ) { P.step(S); for (const e of S.ev) if ((e.k === "wall" || e.k === "mover") && e.v > 0.8 && S.k - last > 12) { n++; last = S.k; } S.ev.length = 0; } return n; }
function ace(L, tries) {
  tries = tries || 3000; const base = L.tee.d * Math.PI / 2, all = []; let blind = 0, casual = 0;
  const go = (a, p, k) => { const r = shot(L, a, p, k); all.push({ a, p, k, s: score(L, r), short: r.short }); return r.res === "in" ? 1 : 0; };
  for (let i = 0; i < tries; i++) blind += go(base + (Math.random() - 0.5) * 6.283, 0.12 + 0.88 * Math.sqrt(Math.random()), Math.floor(Math.random() * 2400));
  for (let i = 0; i < tries; i++) casual += go(base + gauss() * 0.06, 0.25 + 0.75 * Math.random(), Math.floor(Math.random() * 2400));
  let pool = all; // climb from the best ends towards the cup
  for (let r = 0; r < 4; r++) { const l = pool.slice().sort((x, y) => x.s - y.s), top = l.slice(0, 25).concat(l.filter((x) => x.s < 0).sort(() => Math.random() - 0.5).slice(0, 15)), n = all.length; for (const h of top) { const f = near(h); for (let j = 0; j < 12; j++) { const q = f(0.03 / (r + 1), 0.05 / (r + 1), 40); go(q.a, q.p, q.k); } } pool = all.slice(n).concat(top); }
  const hits = all.filter((x) => x.s < 0); let how = null, best = 0, plain = 0, clear = null;
  for (const h of hits.sort(() => Math.random() - 0.5).slice(0, 60)) { const q = rate(L, h, 14, 0.0079, 0.012, 19); if (q > best) { best = q; how = h; } if (q > plain && touches(L, h) <= 3) { plain = q; clear = h; } }
  if (clear) plain = rate(L, clear, 80, 0.0079, 0.012, 19);
  let good = 0; if (how) { best = rate(L, how, 100, 0.0079, 0.012, 19); good = rate(L, how, 100, 0.0157, 0.03, 30); }
  return { plain, clear, best, good, casual: casual / tries, share: blind / tries, how };
}
module.exports = { ace, touches, gauss, shot, rate };
if (require.main === module) {
  const only = process.argv[2];
  for (const w of Object.keys(H.BUILT)) if (!only || only === "all" || only === w) { console.log("== " + w); H.BUILT[w].slice(+process.argv[4] || 0, +process.argv[5] || 99).forEach((h, i) => { const L = C.compile(h[1], w); if (!L.ok) { console.log("BAD", h[0], L.why); return; } const r = ace(L, +process.argv[3] || 3000), z = (x) => (x * 100).toFixed(0).padStart(3) + " %"; console.log(`${String(i + 1 + (+process.argv[4] || 0)).padStart(2)} ${h[0].padEnd(20)} len ${L.length.toFixed(0).padStart(3)} par ${h[2]}  hand ${z(r.best)} good ${z(r.good)} plain ${z(r.plain)} casual ${(r.casual * 100).toFixed(1)} % blind ${(r.share * 100).toFixed(2)} %${r.how ? `  ${(((r.how.a - L.tee.d * Math.PI / 2) * 57.3 + 540) % 360 - 180).toFixed(0)}°, ${(r.how.p * 100).toFixed(0)} %${r.how.short ? ", Geheimweg" : ""}` : ""}`); }); }
}
