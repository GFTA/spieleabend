// Not a test: looks for a way to hole-in-one on every built hole and measures how well a human hand hits it.
//   node test/ace.js [world] [tries]
"use strict";
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js");
const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) / 0.7071; };
const shot = (L, a, p, k, max) => P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(a), dz: -Math.cos(a), p }, k, max);
// { best: how often the best way works with a hand that shakes (0.45 degrees, 1.2 % power, 80 ms), share: of all blind strokes, how, a, p }
function ace(L, tries) {
  const hits = []; tries = tries || 5000; let n = 0;
  for (; n < tries * 3 && (n < tries || !hits.length); n++) { const a = Math.random() * 6.283185, p = 0.12 + 0.88 * Math.sqrt(Math.random()), k = Math.floor(Math.random() * 2400), r = shot(L, a, p, k, 14 * P.HZ); if (r.res === "in") hits.push({ a, p, k, short: r.short }); }
  let best = 0, how = null;
  const rate = (h, m) => { let g = 0; for (let j = 0; j < m; j++) if (shot(L, h.a + gauss() * 0.0079, Math.min(1, h.p * (1 + gauss() * 0.012)), Math.max(0, Math.round(h.k + gauss() * 19)), 14 * P.HZ).res === "in") g++; return g / m; };
  for (const h of hits.sort(() => Math.random() - 0.5).slice(0, 24)) { const q = rate(h, 14); if (q > best) { best = q; how = h; } }
  if (how) best = rate(how, 60);
  return { best, share: hits.length / n, how };
}
module.exports = { ace, gauss };
if (require.main === module) {
  const only = process.argv[2]; let none = 0;
  for (const w of Object.keys(H.BUILT)) if (!only || only === "all" || only === w) { console.log("== " + w); for (const h of H.BUILT[w]) { const L = C.compile(h[1], w), r = ace(L, +process.argv[3] || 5000); if (r.best < 0.1) none++; console.log(`${h[0].padEnd(24)} len ${L.length.toFixed(0).padStart(3)} par ${h[2]}  ace ${(r.best * 100).toFixed(0).padStart(3)} %  blind ${(r.share * 100).toFixed(2)} %${r.how ? `  ${((r.how.a - L.tee.d * Math.PI / 2) * 57.3 % 360).toFixed(0)}°, ${(r.how.p * 100).toFixed(0)} %${r.how.short ? ", Geheimweg" : ""}` : ""}`); } }
  console.log(none + " ohne brauchbaren Weg");
}
