// Draws a track from above with its heights: node test/plan.js <track|all> out.html (for designing, not a test)
"use strict";
const fs = require("fs"), Tr = require("../public/tracks2.js");
const list = process.argv[2] === "all" ? Tr.LIST : [process.argv[2]];
const COL = ["#667", "#8cf", "#a75", "#c93", "#99a", "#ec8", "#eef"];
let html = "<body style='margin:0;background:#fff;font:12px sans-serif'>";
for (const id of list) {
  const T = Tr.get(id), M = T.ribs[0];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < M.n; i++) { x0 = Math.min(x0, M.x[i]); x1 = Math.max(x1, M.x[i]); z0 = Math.min(z0, M.z[i]); z1 = Math.max(z1, M.z[i]); }
  x0 -= 25; z0 -= 25; x1 += 25; z1 += 25;
  let g = "";
  for (let i = Math.ceil(x0 / 50) * 50; i < x1; i += 50) g += `<path d="M${i} ${z0}V${z1}" stroke="#ddd"/><text x="${i}" y="${z0 + 10}" font-size="8">${i}</text>`;
  for (let i = Math.ceil(z0 / 50) * 50; i < z1; i += 50) g += `<path d="M${x0} ${i}H${x1}" stroke="#ddd"/><text x="${x0}" y="${i}" font-size="8">${i}</text>`;
  T.ribs.forEach((R, r) => {
    const order = [...Array(R.segs).keys()].sort((a, b) => R.y[a] - R.y[b]);
    for (const i of order) {
      const j = (i + 1) % R.n, p = (q, d) => `${(R.x[q] + R.rx[q] * d).toFixed(1)} ${(R.z[q] + R.rz[q] * d).toFixed(1)}`, w = R.hw[i], o = w + R.sh[i], v = Math.max(0, Math.min(1, (R.y[i] - 0) / 45));
      if (R.ground[i]) { if (R.sh[i] > 0.3) g += `<path d="M${p(i, -o)}L${p(j, -o)}L${p(j, o)}L${p(i, o)}Z" fill="#bdb"/>`; g += `<path d="M${p(i, -w)}L${p(j, -w)}L${p(j, w)}L${p(i, w)}Z" fill="${COL[R.surf[i]]}" fill-opacity="${0.45 + 0.55 * v}"/>`; }
      else g += `<path d="M${p(i, 0)}L${p(j, 0)}" stroke="${R.glide[i] ? "#08f" : "#f00"}" stroke-width="${w * 2}" stroke-opacity=".18"/>`;
      if (R.el[i]) g += `<path d="M${p(i, -o)}L${p(j, -o)}" stroke="#222" stroke-width=".7"/>`; if (R.er[i]) g += `<path d="M${p(i, o)}L${p(j, o)}" stroke="#222" stroke-width=".7"/>`;
      if (i % 2 === 0) g += `<path d="M${p(i, R.line[i])}L${p(j, R.line[j])}" stroke="#d0f" stroke-width=".5"/>`;
    }
  });
  for (const [k, p] of Object.entries(M.ids)) { const q = T.place(0, p.s, 0, 0); g += `<circle cx="${q.x}" cy="${q.z}" r="1.5" fill="red"/><text x="${q.x + 3}" y="${q.z}" font-size="7" font-weight="bold" fill="#a00">${k} ${p.s.toFixed(0)} (y${q.y.toFixed(0)})</text>`; }
  for (const b of T.boxes) g += `<circle cx="${b.x}" cy="${b.z}" r="1.3" fill="#f80"/>`; for (const c of T.coins) g += `<circle cx="${c.x}" cy="${c.z}" r=".9" fill="#ec0" stroke="#850" stroke-width=".3"/>`;
  for (const p of T.pads) { const q = T.place(p.r, p.s, p.d, 0), e = T.place(p.r, p.s + p.l, p.d, 0); g += `<path d="M${q.x} ${q.z}L${e.x} ${e.z}" stroke="#0c8" stroke-width="${p.w * 2}"/>`; }
  for (const p of T.ramps) { const q = T.place(p.r, p.s, p.d, 0), e = T.place(p.r, p.s + p.l, p.d, 0); g += `<path d="M${q.x} ${q.z}L${e.x} ${e.z}" stroke="#fa0" stroke-width="${p.w * 2}"/>`; }
  for (const h of T.hazards) { const q = T.place(h.r, h.s, h.d || 0, 0); g += `<circle cx="${q.x}" cy="${q.z}" r="3" fill="none" stroke="#f0f"/><text x="${q.x + 3}" y="${q.z + 6}" font-size="6" fill="#90c">${h.k}</text>`; }
  let prof = ""; for (let i = 0; i < M.n; i += 2) prof += `${i ? "L" : "M"}${M.s[i].toFixed(0)} ${(60 - M.y[i]).toFixed(1)}`;
  let kink = 0, steep = 0; for (let i = 0; i < M.n; i++) { const j = (i + 1) % M.n; kink = Math.max(kink, Math.acos(Math.min(1, M.tx[i] * M.tx[j] + M.ty[i] * M.ty[j] + M.tz[i] * M.tz[j]))); if (!M.loop[i]) steep = Math.max(steep, Math.abs(M.ty[i])); }
  const info = `${T.def.name}: ${T.len.toFixed(0)} lang, freie Geraden ${M.free.map((f) => f.toFixed(0)).join(" / ")}, größter Knick ${(kink * 57.3).toFixed(1)} Grad, steilste Stelle ${(steep * 100).toFixed(0)} %`;
  console.log(info);
  html += `<h3 style="margin:4px">${info}</h3><svg viewBox="${x0} ${z0} ${x1 - x0} ${z1 - z0}" style="width:1250px;max-height:1000px;display:block">${g}</svg><svg viewBox="0 0 ${T.len} 80" style="width:1250px;display:block;background:#eef">${Object.entries(M.ids).map(([k, p]) => `<text x="${p.s}" y="8" font-size="9">${k}</text><path d="M${p.s} 10V80" stroke="#bbb"/>`).join("")}<path d="${prof}" fill="none" stroke="#06c" stroke-width="1.5"/></svg>`;
}
fs.writeFileSync(process.argv[3] || "plan.html", html);
