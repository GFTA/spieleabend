// Finds the layouts of the disaster tracks (public/tracks2.js) and writes them into the file: node test/find.js [id ...]. Not a test
"use strict";
const fs = require("fs"), path = require("path"), file = path.join(__dirname, "../public/tracks2.js"), K = require("../public/track.js"), Tr = require("../public/tracks2.js"), Bd = require("../public/builder.js"), Rc = require("../public/race.js");
const only = process.argv.slice(2), found = {};
for (const [id, q] of Object.entries(Tr.CHAOS)) {
  if (only.length && !only.includes(id)) { const d = /PLANS = (\{.*\});/.exec(fs.readFileSync(file, "utf8")); if (d) found[id] = JSON.parse(d[1])[id]; continue; }
  let best = null; for (let seed = 1; seed < 500; seed++) {
    const pl = Bd.plan(q.parts.map((p) => [p, -1]), seed * 7919 + id.length * 31, q.land, q.parts.length); if (!pl) continue; const dunes = pl.bends.filter(([d, r]) => Math.abs(d) >= 88 && r >= 40).length; if (!dunes) continue;
    const order = pl.parts.map((p) => p[0]), late = order.findIndex((p) => /^steig/.test(p)); if (late === 0) continue; // nothing branches off right behind the start
    let T; try { T = K.build(Bd.def(pl, { ...q, built: true })); } catch (e) { continue; } const lap = T.len / Rc.SPEED[2], M = T.ribs[0], w = Math.max(...M.x) - Math.min(...M.x), h = Math.max(...M.z) - Math.min(...M.z), turns = pl.bends.filter((b) => Math.sign(b[0]) !== Math.sign(pl.bends[0][0])).length;
    if (lap < 50 || lap > 67) continue; const cost = w * h / 20000 + Math.max(w, h) / Math.min(w, h) * 2 - turns * 2.4 - dunes; if (!best || cost < best.cost) best = { cost, pl, lap, turns, dunes, w, h };
  }
  if (!best) { console.log(id, "nothing found"); continue; } found[id] = { parts: best.pl.parts, bends: best.pl.bends, free: best.pl.free }; console.log(id, `${best.lap.toFixed(0)} s, ${best.w.toFixed(0)} x ${best.h.toFixed(0)}, ${best.turns} bends the other way, ${best.dunes} dunes:`, best.pl.parts.map((p) => p[0]).join(" "));
}
fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/PLANS = \{.*\};/, () => `PLANS = ${JSON.stringify(found)};`));
