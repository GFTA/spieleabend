"use strict";
// The obstacles as they are drawn, without a browser: how far does each reach at the height of a kart? Used by the test that holds it against Rc.HULL.
// `node test/shapes.js` prints all of them (after a new obstacle: put about nine tenths of it into HULL in race.js)
const fs = require("fs"), vm = require("vm"), path = require("path"), dir = path.join(__dirname, "../public/");
const Rc = require("../public/race.js"), Tr = require("../public/tracks2.js");
const brush = new Proxy({}, { get: (t, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === "measureText" ? () => ({ width: 1 }) : t[k] || (() => {})), set: (t, k, v) => { t[k] = v; return true; } });
const box = { console, performance, TextDecoder, setTimeout, document: { createElementNS: () => ({}), createElement: () => ({ getContext: () => brush, width: 1, height: 1 }) } }; box.window = box.self = box; vm.createContext(box);
for (const f of ["three.min.js", "models.js", "dangers.js", "dangers2.js"]) vm.runInContext(fs.readFileSync(dir + f, "utf8") + (f === "three.min.js" ? "\n;globalThis.THREE = THREE;" : ""), box, { filename: f });
const T = box.THREE, M = box.KartModels(T, 1); Object.assign(M.LOOK, box.KartDangers(T, M)); Object.assign(M.LOOK, box.KartDangers2(T, M));

// [along from, to, across from, to, top] between the heights lo and hi; across counts to the right like d
function reach(root, lo, hi) {
  root.updateMatrixWorld(true); const r = [1e9, -1e9, 1e9, -1e9, -1e9], p = [new T.Vector3(), new T.Vector3(), new T.Vector3()], put = (x, z) => { r[0] = Math.min(r[0], z); r[1] = Math.max(r[1], z); r[2] = Math.min(r[2], -x); r[3] = Math.max(r[3], -x); };
  root.traverse((m) => {
    for (let o = m; o; o = o.parent) if (!o.visible) return; const g = m.geometry; if (!g || !g.attributes.position) return; const q = g.attributes.position, n = g.index ? g.index.count : q.count;
    for (let i = 0; i < n; i += 3) {
      p.forEach((v, j) => { v.fromBufferAttribute(q, g.index ? g.index.getX(i + j) : i + j).applyMatrix4(m.matrixWorld); r[4] = Math.max(r[4], v.y); if (v.y >= lo && v.y <= hi) put(v.x, v.z); });
      for (let j = 0; j < 3; j++) { const a = p[j], b = p[(j + 1) % 3]; for (const y of [lo, hi]) if ((a.y - y) * (b.y - y) < 0) { const f = (y - a.y) / (b.y - a.y); put(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f); } }
    }
  });
  return r;
}
// every kind of obstacle once: { key, n: moments it is dangerous, along, across (half sizes, mean), off (how far its middle is from where it hits), top }
function all() {
  const out = [], seen = new Set();
  for (const id of Tr.LIST) { const R = Rc.create([{ own: true }], { track: id }); for (const h0 of R.T.hazards) {
    const h = { ...h0, hop: 0, act: 0 }, key = h.k + " " + h.look; if (seen.has(key)) continue; seen.add(key);
    const m = M.hazard(h.look), g = new T.Group(), A = []; g.add(m); const N = 48, two = h.k === "gate" || h.k === "slide" ? 2 : 1; let n = 0, along = 0, across = 0, off = 0, top = 0;
    for (let i = 0; i < N; i++) { const t = (3 + (i + 0.5) / N * two) * (h.every || 4); R.hazardAt(h, t, A); if (!A[3] || A[2] > 1) continue; M.pose(m, h, A, t); const e = reach(g, 0.25, 1.5); if (e[1] < e[0]) continue; const at = h.k === "swing" ? A[1] - (h.d || 0) : 0; n++; along += (e[1] - e[0]) / 2; across += (e[3] - e[2]) / 2; off += Math.abs((e[2] + e[3]) / 2 - at); top += e[4]; }
    out.push({ key, look: h.look, k: h.k, id, n, along: along / n, across: across / n, off: off / n, top: top / n, h });
  } }
  return out;
}
module.exports = { all, reach, M, T };
if (require.main === module) for (const x of all()) { const f = (v) => v.toFixed(2).padStart(6); console.log(x.key.padEnd(18), "n", String(x.n).padStart(2), "along", f(x.along), "across", f(x.across), "off", f(x.off), "top", f(x.top), "| rad", x.h.rad || "", x.h.la || "", x.h.lb || ""); }
