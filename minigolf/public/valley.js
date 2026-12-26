// Minigolf: the landscape of the free holes (free.js) in 3D: all holes of the site lie in one valley with a stream, a mill, paths and a dark wood around them.
// Only looks, no rules. world.js calls it instead of its own lanes, things, ground and scenery:  MinigolfValley(X)
// X = { T, L, look, solid, floor, glow, waves, fluid, paint, part, bone, rnd, group(g), move(fn), soft, groundTex, tiles, geo, mix }
(function () {
  "use strict";
  const C = window.MinigolfCourse, P = window.MinigolfPhysics, F = window.MinigolfFree, TAU = Math.PI * 2, { R, CUP } = C;
  const BARK = "#5e3820", LOG = "#7d4a28", LOGTOP = "#96603a", CUT = "#d9a566", RING = "#b07a42", STONE = ["#7d776c", "#8b8478", "#6f6a61", "#97907f"], MORTAR = "#57524a", PLANK = "#a87442", DARK = "#4a2d1a", FELT = "#b3262e", IRON = "#6d7580";

  const plain = []; let spots = null; // what stays the same from hole to hole

  window.MinigolfValley = function (X) {
    const { T, L, solid, floor, rnd, bone } = X, S = F.SITE, G0 = S.ground, white = new T.Color("#fff"), v3 = new T.Vector3();
    // the other holes only as far as they are near enough to be seen
    const gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1)), every = S.holes.map((h, i) => (i === L.at ? L : (plain[i] = plain[i] || F.build("@" + i, L.theme, true)))), all = every.filter((H) => gap(H.box, L.box) < 16);
    const mid = [Math.round((L.box.x0 + L.box.x1) / 2), Math.round((L.box.z0 + L.box.z1) / 2)], off = (x, z) => Math.hypot(Math.max(0, L.box.x0 - x, x - L.box.x1), Math.max(0, L.box.z0 - z, z - L.box.z1)); // how far from this hole
    const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / q)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
    const lineD = (x, z, l) => { let m = 1e9; for (let i = 0; i + 1 < l.length; i++) m = Math.min(m, segD([x, z], l[i], l[i + 1])); return m; };
    const laneD = (x, z) => { let m = 1e9; for (const H of every) { const b = H.box; if (x < b.x0 - 4 || x > b.x1 + 4 || z < b.z0 - 4 || z > b.z1 + 4) continue; for (const f of H.free.floors.concat(H.free.ponds.map((o) => ({ out: o, has: (u, v) => F.inside(o, u, v) })))) { if (f.has(x, z)) return 0; m = Math.min(m, lineD(x, z, f.out.concat([f.out[0]]))); } } return m; };
    const HUT = { x: -6.75, z: -7.12, w: 2.5, d: 3.2 }, hutD = (x, z) => Math.hypot(Math.max(0, Math.abs(x - HUT.x) - HUT.w / 2), Math.max(0, Math.abs(z - HUT.z) - HUT.d / 2));
    const curve = (pts, n) => { const o = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); o.push([q(0), q(1)]); } } o.push(pts[pts.length - 1]); return o; };
    const stream = curve(S.stream.pts, 6), paths = S.paths.map((p) => curve(p, 5));

    // ---------- the lanes ----------
    // triangles of an outline of any shape
    function ears(o) {
      const p = o.slice(), out = []; let area = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) p.reverse();
      for (let guard = 0; p.length > 3 && guard < 200; guard++) for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]; if (F.side(a, b, c) <= 1e-9) continue; if (p.some((q) => q !== a && q !== b && q !== c && F.side(a, b, q) >= 0 && F.side(b, c, q) >= 0 && F.side(c, a, q) >= 0)) continue; out.push([a, b, c]); p.splice(i, 1); break; }
      out.push(p); return out;
    }
    const cut = (poly, j, v, keep) => { const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[j] - v) * keep, db = (b[j] - v) * keep; if (da >= 0) o.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
    const works = window.MinigolfWorks(X);
    function lane(H) {
      const free = H.free, byId = Object.fromEntries(free.floors.map((f) => [f.id, f])), q = H.cup;
      for (const f of free.floors) {
        if (f.roof) continue;
        const co = Math.cos(f.grid * TAU), si = Math.sin(f.grid * TAU), pile = f.wood ? solid : floor, col = f.wood ? new T.Color(PLANK) : white;
        const wc = f.old ? ["#8c8679", "#7b766a", "#9a9486", "#5f5b52"] : ["#8f6236", "#bd8a52", "#b27f48", "#6e4a28"], vert = (x, z) => { const [y, sx, sz] = f.height(x, z), l = Math.hypot(sx, 1, sz); return pile.vert(x, y, z, -sx / l, 1 / l, -sz / l, col, (x * co + z * si) / 2, (z * co - x * si) / 2); };
        const fan = (o) => { if (o.length < 3) return; const id = o.map(([x, z]) => vert(x, z)); for (let i = 1; i + 1 < o.length; i++) pile.tri(id[0], id[i + 1], id[i]); };
        const bent = f.mounds.length || f.arc || f.steep || f.ramp && Math.abs(f.ramp[0][0] - f.ramp[1][0]) > 0.01 && Math.abs(f.ramp[0][1] - f.ramp[1][1]) > 0.01;
        const strips = (o) => { if (bent && !f.wood) { net(o); return; } if (!f.ramp) { fan(o); return; } const [a, b] = f.ramp, j = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1; const lo = Math.min(...o.map((p) => p[j])), hi = Math.max(...o.map((p) => p[j])), n = Math.ceil((hi - lo) / 0.22); for (let i = 0; i < n; i++) fan(cut(cut(o, j, lo + (hi - lo) * i / n, 1), j, lo + (hi - lo) * (i + 1) / n, -1)); };
        const net = (o) => { if (o.length < 3) return; const S0 = H === L ? 0.4 : 0.8, x0 = Math.floor(Math.min(...o.map((p) => p[0])) / S0), x1 = Math.max(...o.map((p) => p[0])) / S0, z0 = Math.floor(Math.min(...o.map((p) => p[1])) / S0), z1 = Math.max(...o.map((p) => p[1])) / S0; for (let i = x0; i < x1; i++) { const c = cut(cut(o, 0, i * S0, 1), 0, (i + 1) * S0, -1); if (c.length > 2) for (let j = z0; j < z1; j++) fan(cut(cut(c, 1, j * S0, 1), 1, (j + 1) * S0, -1)); } };
        if (f.arc) { // a bend: rings and spokes
          const A = f.arc, n = Math.ceil(Math.abs(A.sweep) * (H === L ? 56 : 28)), m = H === L ? 8 : 4, id = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (A.a0 + A.sweep * i / n) * TAU, r = A.r + A.w * (j / m - 0.5); id.push(vert(A.c[0] + Math.sin(a) * r, A.c[1] - Math.cos(a) * r)); }
          for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1, q = A.sweep > 0; pile.tri(id[a], id[q ? b : a + 1], id[q ? a + 1 : b]); pile.tri(id[a + 1], id[q ? b : b + 1], id[q ? b + 1 : b]); }
          if (f.look === "water") { const g = new T.BufferGeometry(), v = [], t = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (A.a0 + A.sweep * i / n) * TAU, r = A.r + (A.w - 0.3) * (j / m - 0.5), x = A.c[0] + Math.sin(a) * r, z = A.c[1] - Math.cos(a) * r; v.push(x, f.height(x, z)[0] + 0.02, z); if (i && j) { const e = i * (m + 1) + j; t.push(e, e - 1, e - m - 1, e - 1, e - m - 2, e - m - 1); } } g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(t); g.computeVertexNormals(); const w = X.waves("water", "#6fd0dc", "#3aa0b8"); w.side = T.DoubleSide; X.fluid(w); X.group(new T.Mesh(g, w)); }
          continue;
        }
        const cup = f.id === q.c.reg.id, h = 0.5;
        for (const t of ears(f.out)) {
          if (!cup) { strips(t); continue; }
          strips(cut(t, 0, q.x - h, -1)); strips(cut(t, 0, q.x + h, 1)); const m = cut(cut(t, 0, q.x - h, 1), 0, q.x + h, -1); strips(cut(m, 1, q.z - h, -1)); strips(cut(m, 1, q.z + h, 1));
        }
        if (cup) { const N = 40, ring = (i, k) => { const w = i / N * TAU, dx = Math.cos(w), dz = Math.sin(w), m = h / Math.max(Math.abs(dx), Math.abs(dz)), r = k ? m : CUP; return vert(q.x + dx * r, q.z + dz * r); }; for (let i = 0; i < N; i++) { const a = ring(i, 0), b = ring(i + 1, 0), c = ring(i, 1), d = ring(i + 1, 1); floor.tri(a, b, c); floor.tri(b, d, c); }
          for (const w of [45, 135, 225, 315]) { const c = Math.sign(Math.cos(w * TAU / 360)), d = Math.sign(Math.sin(w * TAU / 360)); /* the rays hit the corners exactly (N is a multiple of 8) */ void c; void d; } }
        if (f.wood && f.look !== "trunk") { // a bare plank of two boards on trestles
          const [a, b, y0, y1] = f.ramp, l = F.len(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, w = f.wood / 2 + 0.01, fr = []; for (let k = 0; k <= 12; k++) { const u = -0.02 + (l + 0.04) * k / 12, x = a[0] + dx * u, z = a[1] + dz * u; fr.push({ p: [x, f.height(x, z)[0], z], x: [-dz, 0, dx], y: [0, 1, 0], low: 0 }); }
          for (const s of [-1, 1]) solid.pull(fr, s < 0 ? [[-w, -0.07], [-w, 0.003], [-0.008, 0.003], [-0.008, -0.07]] : [[0.008, -0.07], [0.008, 0.003], [w, 0.003], [w, -0.07]], s < 0 ? [wc[0], wc[1], wc[3]] : [wc[3], wc[2], wc[0]]);
          for (const u of [0.18, l - 0.18]) for (const s of [-1, 1]) solid.add("rock", IRON, a[0] + dx * u - dz * s * w * 0.5, y0 + (y1 - y0) * u / l + 0.008, a[1] + dz * u + dx * s * w * 0.5, 0.02, 0.008, 0.02);
          if (f.old) for (let u = 0.35; u < l + 0.1; u += 0.62) for (const s of [-1, 1]) { const x = a[0] + dx * u - dz * s * (w + 0.05), z = a[1] + dz * u + dx * s * (w + 0.05), y = f.height(x, z)[0]; solid.add("cyl6", "#6d675a", x, (y + 0.05 + G0 - 0.1) / 2 + (s > 0 ? 0.05 : 0), z, 0.045, y - G0 + 0.25, 0.045); } // the old jetty stands on posts
          else if (y0 < 0.3 && y1 < 0.3) for (let u = 0.3; u < l; u += 0.62) for (const s of [-1, 1]) solid.add("cyl6", DARK, a[0] + dx * u - dz * s * w * 0.92, y0 - 0.12, a[1] + dz * u + dx * s * w * 0.92, 0.045, 0.3, 0.045);
          for (let u = 0.9; u < l - 0.2 && Math.max(y0, y1) > 0.3; u += 0.95) { const x = a[0] + dx * u, z = a[1] + dz * u, y = f.height(x, z)[0] - 0.09; for (const s of [-1, 1]) bone(solid, LOG, x + dz * s * 0.1, y, z - dx * s * 0.1, x + dz * s * 0.36, G0, z - dx * s * 0.36, 0.05); solid.add("box", DARK, x, y - 0.01, z, 2 * w + 0.1, 0.07, 0.1, 0, Math.atan2(dx, dz)); }
        }
      }
      // beams with their stone footing
      const at = (p, f) => [p[0], f.height(p[0], p[1])[0], p[1]];
      for (const w of H.beams) {
        if (w.kind === "trunk") continue;
        const f = byId[w.on], l = F.len(w.a, w.b), n = f.ramp || f.mounds.length ? Math.max(2, Math.ceil(l / 0.35)) : 1, more = f.arc ? 0.03 : 0, fx = -(w.b[1] - w.a[1]) / l, fz = (w.b[0] - w.a[0]) / l, fr = [];
        for (let i = 0; i <= n; i++) { const k = i / n + (i ? more : -more) / l, x = w.a[0] + (w.b[0] - w.a[0]) * k, z = w.a[1] + (w.b[1] - w.a[1]) * k; fr.push({ p: at([x, z], f), x: [fx, 0, fz], y: [0, 1, 0], low: G0 - 0.05 }); }
        if (w.kind === "board") { solid.pull(fr, [[-0.03, -0.09], [-0.03, 0.13], [0.03, 0.13], [0.03, -0.09]], [PLANK, "#c08d58", PLANK]); continue; }
        const t = F.LOG, h = F.HIGH; solid.pull(fr, [[-t, -0.03], [-t, h * 0.7], [-t * 0.6, h], [t * 0.6, h], [t, h * 0.7], [t, -0.03]], [LOG, LOGTOP, LOGTOP, LOGTOP, LOG]);
        solid.pull(fr, [[-t * 0.85, null], [-t * 0.85, 0]], [MORTAR]); solid.pull(fr, [[t * 0.85, 0], [t * 0.85, null]], [MORTAR]);
        for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const u = i ? l - 0.42 : 0.42, k = u / l, x = w.a[0] + (w.b[0] - w.a[0]) * k + fx * s * t * 0.35, z = w.a[1] + (w.b[1] - w.a[1]) * k + fz * s * t * 0.35; if (l > 1.4 && H === L) solid.add("rock", "#a9aeb5", x, at([x, z], f)[1] + h + 0.008, z, 0.028, 0.012, 0.028); }
        const deep = Math.max(fr[0].p[1], fr[n].p[1]) - G0; if (deep > 0.35 && (H === L || gap(H.box, L.box) < 7)) for (let u = l > 0.34 ? 0.2 : l / 2; u < Math.max(l - 0.1, l / 2 + 0.01); u += H === L ? 0.34 : 0.68) { const k = u / l, x = w.a[0] + (w.b[0] - w.a[0]) * k, z = w.a[1] + (w.b[1] - w.a[1]) * k, top = at([x, z], f)[1] - 0.05; for (let y = G0 + 0.09, r = 0; y < top - 0.05; y += 0.19, r++) for (const s of [-1, 1]) if (rnd() < (H === L ? 0.86 : 0.6)) solid.add("box", STONE[rnd() * 4 | 0], x + fx * s * t * 0.86 + (w.b[0] - w.a[0]) / l * (r % 2) * 0.15, y, z + fz * s * t * 0.86 + (w.b[1] - w.a[1]) / l * (r % 2) * 0.15, 0.26 + rnd() * 0.05, 0.15, 0.05, 0, -Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0])); }
      }
      for (const w of free.faces) for (let i = 0; i + 1 < w.pts.length; i++) { const f = byId[w.on], a = w.pts[i], b = w.pts[i + 1], l = F.len(a, b); solid.pull([a, b].map((p) => ({ p: at(p, f), x: [1, 0, 0], y: [0, 1, 0], low: G0 - 0.05 })), [[0, 0], [0, null]], [MORTAR]); bone(solid, DARK, ...at(a, f).map((v, k) => v - (k === 1 ? 0.04 : 0)), ...at(b, f).map((v, k) => v - (k === 1 ? 0.04 : 0)), 0.045); void l; }
      for (const s of H.stumps) { // tree stumps hold the beams together
        const h = s.y + F.HIGH + (s.end ? 0.02 : 0.07), r = s.end ? F.LOG * 1.12 : s.r; solid.add(H === L ? "cyl" : "cyl6", BARK, s.x, (h + G0 - 0.1) / 2, s.z, r, h - G0 + 0.1, r, 0, rnd() * 6, 0, LOG); solid.add(H === L ? "disc" : "cyl6", CUT, s.x, h + 0.004, s.z, r * 0.9, 0.012, r * 0.9); if (!s.end && H === L) { solid.add("disc", RING, s.x, h + 0.008, s.z, r * 0.62, 0.012, r * 0.62); solid.add("disc", CUT, s.x, h + 0.012, s.z, r * 0.5, 0.012, r * 0.5); solid.add("disc", RING, s.x, h + 0.016, s.z, r * 0.2, 0.012, r * 0.2); }
      }
      for (const w of free.wedges) { // a frame of beams, filled with planks, felt where the ball meets it
        const y = byId[w.on].height(w.back[0], w.back[1])[0], h = F.HIGH - 0.05, [a, b] = w.pts, c = w.back, l = F.len(a, b), q = F.side(a, b, c) > 0 ? 1 : -1, nx = -(b[1] - a[1]) / l * q, nz = (b[0] - a[0]) / l * q, top = new T.Color("#b9ab92"), v = [a, b, c].map((p) => solid.vert(p[0], y + h, p[1], 0, 1, 0, top)); if (q > 0) solid.tri(v[0], v[2], v[1]); else solid.tri(v[0], v[1], v[2]);
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; bone(solid, LOG, mid[0], y + h, mid[1], c[0], y + h, c[1], 0.05);
        const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]); solid.add("box", LOGTOP, mid[0] + nx * 0.07, y + (h + 0.05) / 2, mid[1] + nz * 0.07, l, h + 0.05, 0.12, 0, turn); solid.add("box", FELT, mid[0] + nx * 0.006, y + 0.13, mid[1] + nz * 0.006, l - 0.12, 0.13, 0.03, 0, turn);
      }
      for (const s of free.stones) { // a worn millstone
        const y = byId[s.on].height(s.at[0], s.at[1])[0], [x, z] = s.at; solid.add("cyl", "#8a857a", x, y + 0.16, z, s.r, 0.32, s.r, 0, 0, 0, "#aca698"); solid.add("disc", "#b7b1a3", x, y + 0.322, z, s.r * 0.93, 0.012, s.r * 0.93); for (let i = 0; i < 10; i++) { const w = i * TAU / 10; solid.add("box", "#837d70", x + Math.cos(w) * s.r * 0.55, y + 0.33, z + Math.sin(w) * s.r * 0.55, s.r * 0.66, 0.008, 0.03, 0, -w + 0.35); } solid.add("disc", "#2a2622", x, y + 0.332, z, s.r * 0.17, 0.012, s.r * 0.17);
      }
      const t = H.tee; solid.add("disc", "#f4ead8", t.x, t.y + 0.004, t.z, 0.17, 0.01, 0.17); solid.add("disc", FELT, t.x, t.y + 0.007, t.z, 0.12, 0.01, 0.12);
      for (const r of H.rails) if (r.k === "lift") wheel(H, r);
      works.hole(H);
      { // the sign beside the tee
        const a = t.d / 4 * TAU, rx = Math.cos(a), rz = Math.sin(a), sx = t.x + rx * -2.4 + Math.sin(a) * 0.6, sz = t.z + rz * -2.4 - Math.cos(a) * 0.6; bone(solid, LOG, sx, G0, sz, sx, 1.05 + t.y * 0.7, sz, 0.07); const g = new T.Group(); g.position.set(sx + Math.sin(a) * -0.09, 0.85 + t.y * 0.7, sz + Math.cos(a) * 0.09); g.rotation.y = -a + 0.25;
        const tex = X.paint("sign" + H.at, 256, (c, s) => { c.fillStyle = "#8a5730"; c.fillRect(0, 0, s, s); c.fillStyle = "#754625"; c.fillRect(0, s * 0.48, s, 5); c.fillStyle = "#fff6df"; c.textAlign = "center"; c.font = `bold ${s * 0.27}px sans-serif`; c.fillText("Bahn", s / 2, s * 0.36); c.font = `bold ${s * 0.44}px sans-serif`; c.fillText(String(H.at + 1), s / 2, s * 0.87); }, false);
const back = new T.Mesh(X.geo.box.clone(), new T.MeshLambertMaterial({ color: LOG })); back.scale.set(0.72, 0.56, 0.07); back.castShadow = true; g.add(back);
        const m = new T.Mesh(new T.PlaneGeometry(0.72, 0.56), new T.MeshLambertMaterial({ map: tex })); m.position.z = 0.037; g.add(m); X.group(g);
      }
      if (H !== L) { solid.add("disc", "#ffffff", q.x, q.y + 0.004, q.z, CUP + 0.03, 0.01, CUP + 0.03); const pole = 1.35; solid.add("disc", "#17171d", q.x, q.y + 0.008, q.z, CUP, 0.01, CUP); solid.add("cyl6", "#f4f4f4", q.x, q.y + pole / 2, q.z, 0.018, pole, 0.018); solid.add("box", X.look.flag, q.x + 0.24, q.y + pole - 0.17, q.z, 0.46, 0.27, 0.015); }
    }

    // ---------- the machine: the water wheel in the stream drives the scoop wheel, both sit on one axle that comes out of the mill ----------
    function wheel(H, q) {
      const { part } = X, x0 = q.hx, WX = -3.25, UP = Math.PI / 2;
      const make = (x, draw) => { const p = X.Pile(); draw(p); const m = p.mesh(new T.MeshLambertMaterial({ vertexColors: true }), true); m.position.set(x, q.hy, q.hz); X.group(m); X.move((k) => { m.rotation.x = (q.ph + k * P.DT * q.w) * TAU; }); }; // one mesh for each wheel
      make(x0, (p) => { // few buckets, bright yellow: one sees them come down in front
        const r = q.rho; for (const s of [-1, 1]) p.add("ring", "#6e4526", s * (q.half + 0.14), 0, 0, r * 0.8, r * 0.8, 0.4, 0, UP);
        for (let i = 0; i < q.n; i++) { const w = i / q.n * TAU, c = Math.cos(w), d = Math.sin(w), b = (col, x, y, z, sx, sy, sz) => p.add("box", col, x, y * c - z * d, y * d + z * c, sx, sy, sz, w); const bw = 2 * q.half + 0.2; b("#f2b21d", 0, -r - 0.05, 0, bw, 0.05, 0.4); b("#e09a12", 0, -r + 0.07, -0.19, bw, 0.24, 0.04); for (const s of [-1, 1]) b("#d18c0e", s * (bw / 2 - 0.02), -r + 0.05, 0, 0.04, 0.2, 0.4); b("#6e4526", 0, -r * 0.42, 0, 0.1, r * 0.84, 0.1); }
      });
      make(WX, (p) => { const r = 1.32; for (const s of [-1, 1]) p.add("ring", "#5b3a22", s * 0.34, 0, 0, r * 0.9, r * 0.9, 0.45, 0, UP); for (let i = 0; i < 12; i++) { const w = i / 12 * TAU, y = -Math.cos(w), z = -Math.sin(w); /* the same way round */ p.add("box", i % 2 ? "#7a4f2c" : "#6a4326", 0, y * r * 0.92, z * r * 0.92, 0.72, r * 0.34, 0.05, w); if (i % 3 === 0) p.add("box", "#5b3a22", 0, y * r * 0.45, z * r * 0.45, 0.1, r * 0.9, 0.1, w); } });
      const pw = q.half + 0.36, l = x0 + pw + 0.07 - (HUT.x + HUT.w / 2 - 0.2), ax = part("cyl", "#4a2d1a", x0 + pw + 0.07 - l / 2, q.hy, q.hz, 0.075, l, 0.075); ax.rotation.z = Math.PI / 2; X.group(ax);
      for (const [x, z0] of [[x0 + pw, 0], [x0 - pw, 0], [WX + 0.72, 0]]) for (const s of [-1, 1]) bone(solid, LOG, x, q.hy + 0.05, q.hz + z0, x, G0, q.hz + s * 0.42, 0.065);
      for (const x of [x0 + pw, x0 - pw, WX + 0.72]) solid.add("cyl", IRON, x, q.hy, q.hz, 0.12, 0.16, 0.12, 0, 0, Math.PI / 2);
      { // the slide at the gate: striped, it sinks into the ground while a bucket stands behind it; two lamps say the same from afar
        const g = new T.Group(), H0 = 0.34, n = 4; g.position.set(q.gx, q.gy, q.gz - 0.02); for (let i = 0; i < n; i++) if (!q.bow) g.add(part("box", i % 2 ? "#f4ead8" : "#d3262e", 0, H0 * (i + 0.5) / n, 0, 2 * q.half + 0.1, H0 / n, 0.06)); else for (const s of [-1, 1]) { const m = part("box", i % 2 ? "#f4ead8" : "#d3262e", s * (q.half + 0.02) / 2, H0 * (i + 0.5) / n, 0.03, (q.half + 0.02) * 1.16, H0 / n, 0.05); m.rotation.y = s * -0.52; g.add(m); } X.group(g);
        const lamp = [-1, 1].map((s) => { const m = new T.Mesh(X.geo.ball.clone(), new T.MeshBasicMaterial({ color: "#d3262e" })); m.position.set(q.gx + s * (q.half + 0.09), q.gy + 0.66, q.gz); m.scale.setScalar(0.075); X.group(m); return m; }); for (const s of [-1, 1]) solid.add("cyl", LOG, q.gx + s * (q.half + 0.09), q.gy + 0.24, q.gz, 0.07, 0.72, 0.07);
        let y = 0, was = null; X.move((k) => { const on = P.isOpen(q, k); y += ((on ? -H0 - 0.02 : 0) - y) * 0.35; g.position.y = q.gy + y; if (on !== was) { was = on; for (const m of lamp) m.material.color.set(on ? "#5dff6e" : "#d3262e"); } });
      }
    }

    // ---------- the mill ----------
    function mill() {
      const { x, z, w, d } = HUT, b = (c, u, h, v, sx, sy, sz, rz, top, rx) => solid.add("box", c, x + u, G0 + h, z + v, sx, sy, sz, rx || 0, 0, rz || 0, top), H1 = 1.5, H2 = 3.1, half = Math.PI / 4.4;
      b(MORTAR, 0, H1 / 2, 0, w, H1, d); for (let h = 0.12; h < H1; h += 0.22) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { if (rnd() < 0.8) b(STONE[rnd() * 4 | 0], -w / 2 + 0.16 + i * (w - 0.3) / 8, h, s * d / 2, 0.26, 0.17, 0.07); if (rnd() < 0.8) b(STONE[rnd() * 4 | 0], s * w / 2, h, -d / 2 + 0.16 + i * (d - 0.3) / 8, 0.07, 0.17, 0.3); }
      b("#e9dcc0", 0, (H1 + H2) / 2, 0, w + 0.12, H2 - H1, d + 0.12); for (const s of [-1, 1]) for (const q of [-1, 0, 1]) { b(DARK, q * w / 2, (H1 + H2) / 2, s * (d / 2 + 0.07), 0.13, H2 - H1, 0.07); b(DARK, s * (w / 2 + 0.07), (H1 + H2) / 2, q * d / 2, 0.07, H2 - H1, 0.13); }
      for (const s of [-1, 1]) for (const h of [H1, H2]) { b(DARK, 0, h, s * (d / 2 + 0.07), w + 0.26, 0.13, 0.09); b(DARK, s * (w / 2 + 0.07), h, 0, 0.09, 0.13, d + 0.26); } for (const s of [-1, 1]) { b(DARK, s * w / 4, (H1 + H2) / 2, d / 2 + 0.07, 0.1, 1.75, 0.05, s * 0.6); b("#f7d98a", s * w / 4, 0.95, d / 2 + 0.05, 0.42, 0.5, 0.04); b("#f7d98a", 0.0 + w / 2 + 0.08, (H1 + H2) / 2, s * d / 4, 0.03, 0.55, 0.5); }
      b("#6b4022", 0, 0.62, d / 2 + 0.06, 0.62, 1.24, 0.07); const rl = w / 2 / Math.cos(half) + 0.35; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7 * rl; b(["#8c3a2c", "#9a4433", "#7f3226"][i % 3], s * (t * Math.cos(half)), H2 + 0.05 + (rl - 0.3 - t) * Math.sin(half), 0, rl / 7 + 0.07, 0.09, d + 0.7, -s * half); }
      const apex = H2 + 0.05 + (rl - 0.3) * Math.sin(half); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; b("#e9dcc0", 0, H2 + t * (apex - H2 - 0.1), s * d / 2, (w + 0.1) * (1 - t), (apex - H2) / 6, 0.1); } b("#7d776c", -w * 0.28, apex + 0.1, -d * 0.25, 0.4, 1.3, 0.4, 0, "#97907f"); b(DARK, 0, apex + 0.02, 0, 0.16, 0.14, d + 0.8);
      for (const [u, v, s] of [[-0.95, 2.05, 1], [-0.55, 2.15, 0.9], [-0.76, 2.0, 0.85]]) { const up = s === 0.85 ? 0.42 : 0; solid.add("ball", "#e8dcc2", x + u, G0 + 0.24 * s + up, z + v, 0.24 * s, 0.28 * s, 0.2 * s); solid.add("ball", "#cdbf9f", x + u, G0 + 0.5 * s + up, z + v, 0.07, 0.07, 0.07); } // sacks of flour
    }

    // ---------- ground, water, paths, wood ----------
    const ribbon = (pts, w, h, c, wob) => { const cc = new T.Color(c), id = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = F.len(a, b) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (const s of [-1, 1]) { const q = w / 2 * (1 + (rnd() - 0.5) * wob); id.push(X.under.vert(p[0] + nx * s * q, G0 + h, p[1] + nz * s * q, 0, 1, 0, cc, 0, 0)); } }); for (let i = 0; i + 1 < pts.length; i++) { X.under.tri(id[2 * i], id[2 * i + 1], id[2 * i + 2]); X.under.tri(id[2 * i + 1], id[2 * i + 3], id[2 * i + 2]); } };
    const hill = (x, z) => { const r = Math.max(0, Math.hypot(x + 3, z - 7) - S.wide); return G0 + r * r * 0.006 * (1.1 + Math.sin(x * 0.12) * Math.cos(z * 0.1)); };
    function land() {
      const N = 96, W = 220, g = new T.PlaneGeometry(W, W, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv, col = [], A = new T.Color(X.look.ground[1]), B = new T.Color(X.look.ground[2]), E = new T.Color("#4a3a22"), c = new T.Color();
      for (let i = 0; i < p.count; i++) { const x = Math.sign(p.getX(i)) * Math.pow(Math.abs(p.getX(i)) / 110, 1.35) * 110, z = Math.sign(p.getZ(i)) * Math.pow(Math.abs(p.getZ(i)) / 110, 1.35) * 110, X0 = x + mid[0], Z0 = z + mid[1], d = Math.min(laneD(X0, Z0), hutD(X0, Z0)); p.setXYZ(i, x, hill(X0, Z0) - G0, z); uv.setXY(i, X0 / 3, Z0 / 3); const t = 0.5 + 0.5 * Math.sin(X0 * 0.6 + Math.sin(Z0 * 0.45) * 2) * Math.cos(Z0 * 0.37); c.copy(A).lerp(B, t); if (d < 1.6) c.lerp(E, 0.55 * (1 - d / 1.6)); col.push(c.r, c.g, c.b); }
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, X.soft(new T.MeshLambertMaterial({ vertexColors: true, map: X.groundTex("muehltal") }))); m.position.set(mid[0], G0, mid[1]); m.receiveShadow = true; m.renderOrder = 1; X.group(X.tiles(m));
      ribbon(stream, S.stream.w + 1.1, 0.012, "#4d3d26", 0.35); ribbon(stream, S.stream.w + 0.35, 0.02, "#6b6350", 0.2); for (const q of paths) { ribbon(q, 1.5, 0.014, "#5b4226", 0.35); ribbon(q, 0.95, 0.02, "#72532f", 0.3); }
      for (const H of all) for (const o of H.free.ponds) { // ponds and the mill race: water between stone edges, planks of old wood around it
        const g = new T.BufferGeometry(), v = [], t = []; for (const tr of ears(o)) { const n = v.length / 3; for (const p of tr) v.push(p[0], 0, p[1]); for (let i = 1; i + 1 < tr.length; i++) t.push(n, n + i + 1, n + i); } g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(t); g.computeVertexNormals();
        const m = X.waves("water", "#3fa7a8", "#1d6f7d"); m.side = T.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -8; X.fluid(m); const q = new T.Mesh(g, m); q.position.y = G0 + 0.05; q.renderOrder = 2; X.group(q);
        o.forEach((a, i) => { const b = o[(i + 1) % o.length], l = F.len(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let u = 0.12; u < l; u += 0.27) { const k = 0.1 + rnd() * 0.05, x = a[0] + dx * u, z = a[1] + dz * u; if (lineD(x, z, stream) < S.stream.w / 2) continue; solid.add("rock", STONE[rnd() * 4 | 0], x + (rnd() - 0.5) * 0.06, G0 + 0.05, z + (rnd() - 0.5) * 0.06, k * 1.3, k * 0.8, k, 0, rnd() * 6, 0, "#a39c8c"); } });
        for (let i = 0; i < 26; i++) { const e = o[rnd() * o.length | 0], c = o.reduce((s, p) => [s[0] + p[0] / o.length, s[1] + p[1] / o.length], [0, 0]), k = 0.25 + rnd() * 0.6, x = c[0] + (e[0] - c[0]) * k + (rnd() - 0.5) * 0.8, z = c[1] + (e[1] - c[1]) * k + (rnd() - 0.5) * 0.8; if (!F.inside(o, x, z) || H.free.floors.some((f) => f.wood && lineD(x, z, f.out) < 0.35) || H.free.lifts.length) continue; solid.add("disc", i % 2 ? "#3f8a45" : "#56a350", x, G0 + 0.065, z, 0.13 + rnd() * 0.08, 0.012, 0.12 + rnd() * 0.07); if (i % 6 === 0) solid.add("rock", "#f6d5e4", x, G0 + 0.1, z, 0.06, 0.04, 0.06); } // water lilies
      }
      const w = [], id = []; stream.forEach((q, i) => { const a = stream[Math.max(0, i - 1)], b = stream[Math.min(stream.length - 1, i + 1)], l = F.len(a, b) || 1; for (const s of [-1, 1]) w.push(q[0] - (b[1] - a[1]) / l * s * S.stream.w / 2, 0, q[1] + (b[0] - a[0]) / l * s * S.stream.w / 2); if (i) id.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); });
      const wg = new T.BufferGeometry(); wg.setAttribute("position", new T.Float32BufferAttribute(w, 3)); wg.setIndex(id); wg.computeVertexNormals(); const wm = X.waves("water", "#3fa7a8", "#1d6f7d"); wm.side = T.DoubleSide; wm.polygonOffset = true; wm.polygonOffsetFactor = -4; wm.polygonOffsetUnits = -8; X.fluid(wm); const water = new T.Mesh(wg, wm); water.position.y = G0 + 0.04; water.renderOrder = 2; X.group(water);
      for (let i = 0; i < 170; i++) { const q = stream[rnd() * stream.length | 0], s = rnd() < 0.5 ? -1 : 1, x = q[0] + s * (S.stream.w / 2 + 0.05 + rnd() * 0.5), z = q[1] + (rnd() - 0.5) * 2; if (off(x, z) > 22 || laneD(x, z) < 0.6) continue; if (i % 3) { const k = 0.1 + rnd() * 0.22; solid.add("rock", STONE[rnd() * 4 | 0], x, G0 + k * 0.3, z, k, k * 0.7, k, rnd(), rnd() * 6, 0, "#a39c8c"); } else for (let j = 0; j < 4; j++) { const u = x + (rnd() - 0.5) * 0.3, v = z + (rnd() - 0.5) * 0.3, h = 0.5 + rnd() * 0.45; bone(solid, "#5f8a3a", u, G0, v, u + (rnd() - 0.5) * 0.12, G0 + h, v, 0.014); if (j < 2) solid.add("cyl6", "#6b4022", u, G0 + h, v, 0.032, 0.17, 0.032); } } // stones and reeds
      for (const q of S.bridges) if (off(...q) < 30) { for (let i = -5; i <= 5; i++) solid.add("box", ["#8a5a34", "#7a4d2b", "#96643c"][(i + 5) % 3], q[0] + i * 0.27, G0 + 0.16 - i * i * 0.004, q[1] + i * -0.05, 0.25, 0.07, 1.25, 0, 0.18); for (const s of [-1, 1]) { bone(solid, LOG, q[0] - 1.5, G0 + 0.55, q[1] + s * 0.6 + 0.27, q[0] + 1.5, G0 + 0.55, q[1] + s * 0.6 - 0.27, 0.045); for (const u of [-1.4, 0, 1.4]) bone(solid, LOG, q[0] + u, G0, q[1] + s * 0.6 - u * 0.18, q[0] + u, G0 + 0.62, q[1] + s * 0.6 - u * 0.18, 0.05); } } // the footbridge
      const free = (x, z, r) => laneD(x, z) > r && lineD(x, z, stream) > S.stream.w / 2 + 0.5 && paths.every((q) => lineD(x, z, q) > 0.8) && hutD(x, z) > r * 1.1 && every.every((H) => { const a = H.tee.d / 4 * TAU; return Math.hypot(x - H.tee.x + Math.sin(a) * 2.4, z - H.tee.z - Math.cos(a) * 2.4) > r + 0.9; });
      // where things stand is found out once; drawn is only what is near this hole
      const some = (n, span, room, far, apart, draw) => { const key = room + ":" + n; let l = spots.get(key); if (!l) { l = []; for (let t = 0; l.length < n && t < n * 9; t++) { const x = -3 + (rnd() - 0.5) * 2 * span, z = 7 + (rnd() - 0.5) * 2 * span; if (free(x, z, room) && !(apart && l.some((q) => Math.hypot(q[0] - x, q[1] - z) < apart))) l.push([x, z]); } spots.set(key, l); } for (const [x, z] of l) if (off(x, z) < far) draw(x, hill(x, z), z); };
      some(330, 68, 2.5, 30, 2, (x, y, z) => { const s = 1.15 + rnd() * 1.1; if (off(x, z) < 12) L.tall.push({ x, z, r: 1.15 * s, bot: y + 0.7 * s, top: y + 5.2 * s, cone: true }); const d = off(x, z), g = ["#23502f", "#2b5a33", "#1f472c"][rnd() * 3 | 0]; solid.add("cyl6", "#4f3220", x, y + 0.7 * s, z, 0.15 * s, 1.6 * s, 0.15 * s); const n = d > 14 ? 3 : 4; for (let i = 0; i < n; i++) solid.add(d > 6 ? "cone6" : "cone", g, x, y + (1.45 + i * 0.78 * 4 / n) * s, z, (1.12 - i * 0.24 * 4 / n) * s, 1.35 * s, (1.12 - i * 0.24 * 4 / n) * s, 0, i + rnd(), 0, "#4d8246"); }); // firs
      some(1500, 50, 0.45, 9, 0, (x, y, z) => { const c = ["#3d7037", "#4a7f3d", "#356432"][rnd() * 3 | 0], s = 0.7 + rnd() * 0.8; for (let i = 0; i < 4; i++) { const w = rnd() * 6; solid.add("cone6", c, x + Math.cos(w) * 0.1 * s, y + 0.1 * s, z + Math.sin(w) * 0.1 * s, 0.045 * s, 0.26 * s, 0.045 * s, Math.sin(w) * 0.5, 0, -Math.cos(w) * 0.5, "#7fae58"); } }); // tufts of grass
      some(230, 50, 0.9, 11, 0, (x, y, z) => { for (let i = 0; i < 6; i++) { const w = i * TAU / 6 + rnd(); solid.add("rock", "#2f6b38", x + Math.cos(w) * 0.2, y + 0.13, z + Math.sin(w) * 0.2, 0.24, 0.03, 0.075, 0, -w, 0.45, "#5b9a4c"); } }); // ferns
      some(100, 50, 0.8, 14, 0, (x, y, z) => { const r = 0.16 + rnd() * 0.12, h = 0.2 + rnd() * 0.25; solid.add("cyl", BARK, x, y + h / 2, z, r, h, r, 0, 0, 0, LOG); solid.add("disc", CUT, x, y + h, z, r * 0.9, 0.012, r * 0.9); solid.add("disc", RING, x, y + h + 0.005, z, r * 0.5, 0.012, r * 0.5); });
      some(60, 52, 1.3, 20, 0, (x, y, z) => { const k = 0.4 + rnd() * 0.75; solid.add("rock", "#6d6c68", x, y + k * 0.25, z, k, k * 0.75, k * 0.85, rnd(), rnd() * 6, 0, "#96948b"); solid.add("rock", "#77756f", x + k * 0.8, y + k * 0.12, z + k * 0.3, k * 0.5, k * 0.4, k * 0.45, rnd(), rnd() * 6, 0, "#a09d92"); });
      some(360, 48, 0.5, 9, 0, (x, y, z) => { const c = ["#d8434a", "#4b78d8", "#f2d14a", "#f4f1e8"][rnd() * 4 | 0]; for (let i = 0; i < 3; i++) { const u = x + (rnd() - 0.5) * 0.4, v = z + (rnd() - 0.5) * 0.4; solid.add("cyl6", "#3f7a36", u, y + 0.08, v, 0.01, 0.16, 0.01); solid.add("rock", c, u, y + 0.17, v, 0.05, 0.028, 0.05); } });
      for (const [x, z, a] of S.piles) if (off(x, z) < 20) for (const [u, h] of [[-0.2, 0.17], [0.2, 0.17], [0, 0.5]]) { const p = [x + Math.cos(a) * u, z + Math.sin(a) * u], q = [-Math.sin(a) * 0.85, Math.cos(a) * 0.85]; bone(solid, LOG, p[0] - q[0], G0 + h, p[1] - q[1], p[0] + q[0], G0 + h, p[1] + q[1], 0.19); for (const s of [-1, 1]) solid.add("disc", CUT, p[0] + s * q[0], G0 + h, p[1] + s * q[1], 0.17, 0.02, 0.17, Math.PI / 2, 0, a); } // piles of logs
    }

    // what stands around the two ways, so that the short ones look like a part of the place
    function props() {
      const sack = (x, y, z, k) => { solid.add("ball", "#e8dcc2", x, y + 0.2 * k, z, 0.22 * k, 0.24 * k, 0.18 * k); solid.add("ball", "#cdbf9f", x, y + 0.43 * k, z, 0.06, 0.06, 0.06); };
      if (all.some((H) => H.free.lifts.length)) { const [px, pz] = S.holes.find((h) => h.lifts).place; for (const [x, z, y, k] of [[2.5, 2.05, 0, 1], [2.95, 2.2, 0, 1.05], [2.7, 2.1, 0.36, 0.9], [3.5, 1.95, 0, 0.95], [2.6, -0.5, 0, 1]]) sack(px + x, G0 + y, pz + z, k);
        const cx = px + 3.2, cz = pz - 1.6; solid.add("box", "#8a5a34", cx, G0 + 0.42, cz, 0.75, 0.08, 1.15); for (const s of [-1, 1]) { solid.add("box", "#a06a3c", cx + s * 0.36, G0 + 0.55, cz, 0.05, 0.24, 1.15); solid.add("ring", "#5b3a22", cx + s * 0.46, G0 + 0.3, cz, 0.26, 0.26, 0.2, 0, Math.PI / 2); bone(solid, "#7a4f2c", cx + s * 0.3, G0 + 0.42, cz + 0.55, cx + s * 0.26, G0 + 0.08, cz + 1.25, 0.035); } sack(cx - 0.1, G0 + 0.46, cz - 0.2, 1); sack(cx + 0.15, G0 + 0.46, cz + 0.22, 0.95); } // a cart
      if (all.some((H) => H.free.name === "Rund um den Teich")) { const [px, pz] = S.holes.find((h) => h.name === "Rund um den Teich").place, bx = px + 3.4, bz = pz - 2.6, a = 0.5; for (let i = -4; i <= 4; i++) { const w = 0.34 * Math.sqrt(1 - (i / 4.7) ** 2), x = bx + Math.sin(a) * i * 0.17, z = bz + Math.cos(a) * i * 0.17; solid.add("box", "#7a4d2b", x, G0 + 0.1, z, 2 * w, 0.06, 0.18, 0, a); for (const s of [-1, 1]) solid.add("box", "#96643c", x + Math.cos(a) * s * w, G0 + 0.2, z - Math.sin(a) * s * w, 0.05, 0.2, 0.19, 0, a); } solid.add("box", "#a87442", bx, G0 + 0.24, bz, 0.62, 0.04, 0.16, 0, a); bone(solid, "#b98a55", bx - 0.3, G0 + 0.27, bz + 0.5, bx + 0.45, G0 + 0.3, bz - 0.7, 0.025); // a rowing boat
        for (const [x, z] of [[2.25, 1.75], [4.75, 0.7], [2.3, -0.6]]) { bone(solid, "#6d675a", px + x, G0 - 0.05, pz + z, px + x + 0.05, G0 + 0.42, pz + z, 0.045); } } // left-over posts
    }
    L.tall = [{ x: HUT.x, z: HUT.z, r: 1.9, bot: G0, top: 4.6 }]; // what stands high, for the flight over a new hole
    L.big = [{ x: HUT.x, z: HUT.z, ax: 1, az: 0, hx: HUT.w / 2 + 0.3, hz: HUT.d / 2 + 0.4, top: 4.4, bot: G0 }]; // what the camera must not stand in
    if (!spots) spots = new Map();
    all.forEach((H) => { X.far(H === L ? 1 : 0.35); lane(H); }); X.far(0.6); if (off(HUT.x, HUT.z) < 34) mill(); props(); land(); X.far(1);
  };
})();
