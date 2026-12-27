// Minigolf: what works in the mill valley and what stands around: gates, sacks, belts, millstones, pipes, the windmill, the barn, the granary. Only looks, no rules
// (those are in free.js and physics.js). valley.js calls  MinigolfWorks(X)  and then .hole(H) for every hole it draws.
(function () {
  "use strict";
  const C = window.MinigolfCourse, P = window.MinigolfPhysics, F = window.MinigolfFree, TAU = Math.PI * 2, UP = Math.PI / 2;
  const LOG = "#7d4a28", LOGTOP = "#96603a", DARK = "#4a2d1a", PLANK = "#a87442", CREAM = "#f4ead8", RED = "#b3262e", IRON = "#6d7580", CLOTH = "#e8dcc2", STONE = ["#7d776c", "#8b8478", "#6f6a61", "#97907f"];

  window.MinigolfWorks = function (X) {
    const { T, L, solid, bone, rnd } = X, G0 = L.site.ground;
    // draws into a pile of its own around (x, y, z), turned by d turns: x to the right, -z ahead. One mesh, so that it can move. Several share a material
    const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    function body(x, y, z, d, draw) { const p = X.Pile(); draw(p); const g = new T.Group(), m = p.mesh(paint, true); g.add(m); g.position.set(x, y, z); g.rotation.y = -d * TAU; X.group(g); return m; }
    // the same, but what stands still goes into the big pile
    const at = (x, z, d) => { const c = Math.cos(d * TAU), s = Math.sin(d * TAU); return (u, v) => [x + c * u - s * v, z + s * u + c * v]; };
    function still(x, y, z, d, pile) { const solid = pile || X.solid, w = at(x, z, d); return { add: (g, c, u, h, v, sx, sy, sz, rx, ry, rz, top) => { const q = w(u, v); if (rx) solid.add(g, c, q[0], y + h, q[1], sx, sy, sz, rx, 0, d * TAU, top); else solid.add(g, c, q[0], y + h, q[1], sx, sy, sz, 0, -d * TAU + (ry || 0), rz || 0, top); }, bone: (c, u, h, v, u2, h2, v2, r) => { const a = w(u, v), b = w(u2, v2); bone(solid, c, a[0], y + h, a[1], b[0], y + h2, b[1], r); }, w }; }
    const live = (H, f) => { f(0); if (H === L) X.move(f); }; // only the hole that is played moves
    const lampOf = (H, w, y) => { const m = new T.Mesh(X.geo[H === L ? "ball" : "rock"].clone(), new T.MeshBasicMaterial({ color: "#d3262e" })); m.position.set(w[0], y, w[1]); m.scale.setScalar(0.08); X.group(m); return m; };

    const MOVE = {
      door(H, m) { // the leaf of the barn door hangs on a rail and slides from one side to the other
        const s = still(m.x, m.y, m.z, m.d), w = m.amp + m.hx; for (const q of [-1, 1]) s.add("box", CREAM, q * (w + 0.1), 0.62, 0.02, 0.14, 1.3, 0.24); s.add("box", CREAM, 0, 1.3, 0.02, 2 * w + 0.5, 0.14, 0.26); s.add("cyl6", IRON, 0, 1.14, 0, 0.03, 2 * w, 0.03, 0, 0, UP); s.add("box", "#5b4226", 0, 0.006, 0, 2 * w, 0.012, 0.1);
        const b = body(m.x, m.y, m.z, m.d, (p) => { const h = 1.02, W = 2 * m.hx; for (let i = 0; i < 6; i++) p.add("box", i % 2 ? "#a3222b" : RED, -m.hx + (i + 0.5) * W / 6, 0.03 + h / 2, 0, W / 6 - 0.01, h, 2 * m.hz); for (const z of [-1, 1]) { const q = z * (m.hz + 0.012); for (const y of [0.08, h - 0.03]) p.add("box", CREAM, 0, y, q, W, 0.1, 0.02); for (const x of [-1, 1]) p.add("box", CREAM, x * (m.hx - 0.05), h / 2 + 0.03, q, 0.1, h, 0.02); const l = Math.hypot(W - 0.1, h - 0.1); p.add("box", CREAM, 0, h / 2 + 0.03, q, l, 0.09, 0.02, 0, 0, Math.atan2(h - 0.1, W - 0.1)); } for (const x of [-0.6, 0.6]) { p.add("box", IRON, x * m.hx, 1.09, 0, 0.05, 0.2, 0.05); p.add("disc", IRON, x * m.hx, 1.17, 0, 0.07, 0.05, 0.07, UP); } });
        live(H, (k) => { b.position.x = m.amp * C.sinT(m.ph + k * P.DT * m.f); });
      },
      gate(H, m) { // a lock gate: planks between two posts, wound up on chains; lamps say when one may go
        const s = still(m.x, m.y, m.z, m.d), w = m.hx + 0.13; for (const q of [-1, 1]) { s.add("box", LOG, q * w, 0.92, 0, 0.18, 1.95, 0.26, 0, 0, 0, LOGTOP); s.add("box", STONE[1], q * w, 0.1, 0, 0.3, 0.24, 0.4); } s.add("box", LOGTOP, 0, 1.86, 0, 2 * w + 0.5, 0.16, 0.22); s.add("cyl", DARK, 0, 1.68, 0, 0.07, 2 * w - 0.2, 0.07, 0, 0, UP); s.add("ring", "#8a5a34", w + 0.2, 1.68, 0, 0.17, 0.17, 0.17, 0, UP);
        const b = body(m.x, m.y, m.z, m.d, (p) => { for (let i = 0; i < 4; i++) p.add("box", i % 2 ? "#6b4526" : "#7d5330", 0, 0.1 + i * 0.19, 0, 2 * m.hx, 0.18, 0.14); for (const x of [-0.5, 0.5]) { p.add("box", IRON, x * m.hx * 1.2, 0.39, 0, 0.07, 0.78, 0.17); p.add("cyl6", IRON, x * m.hx * 1.2, 1.15, 0, 0.018, 0.8, 0.018); } p.add("box", CREAM, 0, 0.39, 0.075, 0.34, 0.3, 0.01); p.add("box", RED, 0, 0.39, 0.083, 0.24, 0.07, 0.01); p.add("box", CREAM, 0, 0.39, -0.075, 0.34, 0.3, 0.01); });
        const lamps = [-1, 1].map((q) => lampOf(H, s.w(q * w, 0.18), m.y + 1.3)); let was = null;
        live(H, (k) => { const q = C.sinT(m.ph + k * P.DT * m.f), up = q < -0.2 ? 0 : q > 0.2 ? 1 : (q + 0.2) * 2.5, h = up * up * (3 - 2 * up), on = h > 0.3; b.position.y = 0.8 * h; if (on !== was) { was = on; for (const l of lamps) l.material.color.set(on ? "#5dff6e" : "#d3262e"); } });
      },
      sack(H, m) { // a crane beam over the lane, a sack of flour on a rope
        const s = still(m.x, m.y, m.z, m.d), l = 2.3, w = 2.12; for (const q of [-1, 1]) { s.bone(LOG, q * w, G0 - m.y, -0.32, q * w, l + 0.12, 0, 0.07); s.bone(LOG, q * w, G0 - m.y, 0.32, q * w, l + 0.12, 0, 0.07); } s.add("box", LOGTOP, 0, l + 0.14, 0, 2 * w + 0.5, 0.16, 0.18); for (const q of [-1, 1]) s.bone(LOG, q * w, l - 0.5, 0, q * (w - 0.55), l + 0.1, 0, 0.045); s.add("disc", IRON, 0, l, 0, 0.1, 0.08, 0.1, UP);
        const b = body(m.x, m.y, m.z, m.d, (p) => { p.add("cyl6", "#c9b48a", 0, -0.88, 0, 0.022, 1.75, 0.022); p.add("ball", CLOTH, 0, -l + 0.33, 0, 0.27, 0.3, 0.24); p.add("ball", "#cdbf9f", 0, -l + 0.63, 0, 0.09, 0.08, 0.09); p.add("ring", RED, 0, -l + 0.6, 0, 0.07, 0.07, 0.1, UP); p.add("box", RED, 0, -l + 0.33, 0.235, 0.2, 0.05, 0.02); p.add("box", RED, 0, -l + 0.33, -0.235, 0.2, 0.05, 0.02); }); b.position.y = l;
        live(H, (k) => { b.rotation.z = Math.asin(Math.max(-1, Math.min(1, m.amp * C.sinT(m.ph + k * P.DT * m.f) / (l - 0.33)))); });
      },
      mill(H, m) { // the windmill stands across the lane, its sails sweep over the way in
        // a gatehouse with the way through, behind it the round tower; the sails turn in front of both
        const s = still(m.x, m.y, m.z, m.d), w = m.w / 2 + 0.16, wall = "#f0e4cb", tile = "#8c3a2c"; for (const q of [-1, 1]) { const u = (w + 0.42) / 2 * q, l = w - 0.42; s.add("box", wall, u, 0.5, -0.35, l, 1.02, 1.5, 0, 0, 0, "#fbf3e0"); s.add("box", STONE[1], u, 0.1, -0.35, l + 0.04, 0.26, 1.56); s.add("box", STONE[2], u, (G0 - m.y) / 2, -0.35, l + 0.04, m.y - G0, 1.56); s.add("box", DARK, q * 0.47, 0.49, 0.4, 0.1, 0.98, 0.05); s.add("box", DARK, q * (w - 0.05), 0.55, 0.4, 0.1, 0.9, 0.05); for (let i = 0; i < 3; i++) s.add("box", i % 2 ? "#9a4433" : tile, u, 1.05 + i * 0.07, -0.35, l + 0.16 - i * 0.06, 0.08, 1.72 - i * 0.4); }
        s.add("box", DARK, 0, 1.03, 0.4, 1.06, 0.12, 0.06); s.add("box", wall, 0, 1.12, -0.35, 0.9, 0.1, 1.5);
        const T0 = -0.52, p1 = [0.84, 0.588, 1.05], p2 = [0.588, 0.4116, 1.05]; for (const [r, , h, y] of [[...p1, 1.08], [...p2, 2.13]]) s.add("taper", y > 2 ? "#f7ecd6" : wall, 0, y + h / 2, T0, r, h, r, 0, 0, 0, "#fbf3e0"); s.add("ring", DARK, 0, 2.13, T0, 0.56, 0.56, 0.3, UP); s.add("cone", tile, 0, 3.52, T0, 0.72, 0.8, 0.72, 0, 0, 0, "#a94a38"); s.add("ball", "#e8b52e", 0, 3.95, T0, 0.07); s.add("box", DARK, 0, 2.62, T0 + 0.47, 0.3, 0.36, 0.08); s.add("box", "#f7d98a", 0, 2.62, T0 + 0.49, 0.2, 0.26, 0.08); s.add("cyl", DARK, 0, 1.35, 0.1, 0.075, 0.8, 0.075, UP);
        L.tall.push({ x: s.w(0, T0)[0], z: s.w(0, T0)[1], r: 1.45, bot: m.y + 1, top: m.y + 4 }, { x: s.w(0, 0)[0], z: s.w(0, 0)[1], r: w, bot: m.y, top: m.y + 1.4 });
        const b = body(...(() => { const q = s.w(0, 0.49); return [q[0], m.y + 1.35, q[1]]; })(), m.d, (p) => { p.add("ball", RED, 0, 0, 0.1, 0.13); for (let i = 0; i < 4; i++) { const a = i * UP, c = Math.cos(a), d = Math.sin(a), o = (col, x, y, sx, sy, sz, z) => p.add("box", col, x * c - y * d, x * d + y * c, z || 0, sx, sy, sz, 0, 0, a); o("#8a5a34", 0, -0.66, 0.07, 1.3, 0.06); o(CREAM, 0.11, -0.8, 0.2, 0.92, 0.025); for (let j = 0; j < 4; j++) o("#8a5a34", 0.1, -0.42 - j * 0.27, 0.26, 0.035, 0.035); o(RED, 0.02, -1.24, 0.3, 0.12, 0.07); } });
        live(H, (k) => { b.rotation.z = (m.ph + k * P.DT * m.f) * TAU; });
      }
    };

    function belt(H, m) { // cloth with arrows, it runs over rollers
      const f = H.cellAt(m.x, m.z, m.y + 0.3).reg, n = 14, pos = [], uv = [], id = [], len = 2 * m.hz; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const v = -m.hz + len * i / n, x = m.x + m.ux * m.hx * s + m.vx * v, z = m.z + m.uz * m.hx * s + m.vz * v; pos.push(x, f.height(x, z)[0] + 0.012, z); uv.push((s + 1) / 2, len * i / n / 1.2); if (i && s > 0) { const a = 2 * i - 2; id.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
      const t = X.paint("sackbelt", 128, (c, s) => { c.fillStyle = "#c7a266"; c.fillRect(0, 0, s, s); c.fillStyle = "#b48f55"; for (let i = 0; i < 8; i++) c.fillRect(0, i * 16, s, 5); c.strokeStyle = "#fff3d6"; c.lineWidth = 15; c.lineJoin = "miter"; c.beginPath(); c.moveTo(26, 82); c.lineTo(64, 44); c.lineTo(102, 82); c.stroke(); }).clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true;
      const q = new T.Mesh(g, new T.MeshLambertMaterial({ map: t, side: T.DoubleSide })); q.receiveShadow = true; X.group(q); const v = Math.hypot(m.bx, m.bz); live(H, (k) => { t.offset.y = -(k * P.DT * v / 1.2) % 1; });
      for (const e of [-1, 1]) { const x = m.x + m.vx * m.hz * e, z = m.z + m.vz * m.hz * e; bone(solid, IRON, x - m.ux * m.hx, f.height(x, z)[0] - 0.01, z - m.uz * m.hx, x + m.ux * m.hx, f.height(x, z)[0] - 0.01, z + m.uz * m.hx, 0.035); }
    }
    function disc(H, m) { // the runner stone, seen from above: furrows and an iron band
      const r = m.hx, b = body(m.x, m.y, m.z, 0, (p) => { p.add("disc", "#a49d8d", 0, 0.004, 0, r, 0.014, r); p.add("disc", "#b9b2a2", 0, 0.006, 0, r * 0.95, 0.014, r * 0.95); for (let i = 0; i < 12; i++) { const w = i * TAU / 12; for (const [q, l, o] of [[0.62, 0.66, 0], [0.74, 0.4, 0.16]]) p.add("box", "#8d8677", Math.cos(w + o) * r * q, 0.0125, Math.sin(w + o) * r * q, r * l, 0.004, 0.05, 0, -w - 0.5); } for (let i = 0; i < 3; i++) { const w = i * TAU / 3; p.add("box", RED, Math.cos(w) * r * 0.86, 0.014, Math.sin(w) * r * 0.86, 0.1, 0.005, 0.42, 0, -w); } });
      const g = b.parent; live(H, (k) => { g.rotation.y = -k * P.DT * m.up; }); solid.add("thin", IRON, m.x, m.y + 0.006, m.z, r * 1.01, r * 1.01, 0.2, UP);
    }
    function drain(H, q, m) { // a hole with an iron rim, and the pipe it leads into
      const [x, z, r] = [m.x, m.z, m.hx], y = m.y; solid.add("disc", m.color || IRON, x, y + 0.012, z, r + (m.color ? 0.13 : 0.09), 0.03, r + (m.color ? 0.13 : 0.09)); solid.add("disc", "#14100d", x, y + 0.026, z, r, 0.012, r); for (let i = 0; i < 6; i++) { const w = i * TAU / 6; solid.add("rock", "#a9aeb5", x + Math.cos(w) * (r + 0.05), y + 0.03, z + Math.sin(w) * (r + 0.05), 0.02, 0.01, 0.02); }
      const e = [q.to[0] - q.ox * 0.1, q.to[1] + 0.02, q.to[2] - q.oz * 0.1], b = [e[0] - q.ox * 0.75, e[1] + 0.05, e[2] - q.oz * 0.75]; bone(solid, "#8f6236", b[0], b[1], b[2], e[0], e[1], e[2], 0.21); if (m.color) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const u = 0.35 + i * 0.3; solid.add("box", m.color, q.to[0] + q.ox * u + q.oz * s * 0.08, q.to[1] - 0.064, q.to[2] + q.oz * u - q.ox * s * 0.08, 0.05, 0.01, 0.24, 0, Math.atan2(q.ox, q.oz) - s * 0.75); } /* arrows show which way the ball comes out */ solid.add("disc", "#120d0a", e[0] + q.ox * 0.03, e[1], e[2] + q.oz * 0.03, 0.16, 0.012, 0.155, UP, 0, Math.atan2(-q.ox, q.oz)); bone(solid, m.color || IRON, e[0] - q.ox * (m.color ? 0.24 : 0.07), e[1], e[2] - q.oz * (m.color ? 0.24 : 0.07), e[0] - q.ox * 0.01, e[1], e[2] - q.oz * 0.01, 0.232); if (L.site.id !== "pirat" && L.site.id !== "tempel") bone(solid, "#8f6236", b[0], b[1], b[2], x, y - 0.35, z, 0.2);
    }

    const pins = (H, p) => { for (const q of p.at) { const y = H.cellAt(q[0], q[1], 9).reg.height(q[0], q[1])[0]; solid.add("cyl", "#f6efe0", q[0], y + 0.12, q[1], p.r, 0.24, p.r, 0, 0, 0, "#fffaf0"); solid.add("ball", "#fffaf0", q[0], y + 0.24, q[1], p.r * 0.96, 0.1, p.r * 0.96); solid.add("cyl", RED, q[0], y + 0.31, q[1], p.r * 0.5, 0.05, p.r * 0.5); solid.add("ball", "#fffaf0", q[0], y + 0.4, q[1], p.r * 0.62, 0.085, p.r * 0.62); } };
    // a hollow trunk lies over the narrow floor: an open tube of bark
    function trunk(f) { const [a, b] = f.ramp, l = F.len(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, r = f.wood / 2 + 0.1, turn = Math.atan2(dx, dz), slope = (f.ramp[3] - f.ramp[2]) / l, n = 9; for (let i = 0; i < n; i++) { const w = (i / (n - 1) * 1.36 - 0.18) * Math.PI, u = Math.cos(w) * r, h = 0.16 + Math.sin(w) * r * 1.1, x = (a[0] + b[0]) / 2 + dz * u, z = (a[1] + b[1]) / 2 - dx * u, y = (f.ramp[2] + f.ramp[3]) / 2 + h; solid.add("box", i % 2 ? "#5e3820" : "#6d4428", x, y, z, 0.17, 0.07, l - 0.36, -Math.atan(slope), turn, w - UP); if (i > 1 && i < 6) solid.add("box", "#5b8a3c", x + dz * Math.cos(w) * 0.03 + dx * (i % 3 - 1) * 0.5, y + 0.04, z - dx * Math.cos(w) * 0.03 + dz * (i % 3 - 1) * 0.5, 0.15, 0.04, 0.7, -Math.atan(slope), turn, w - UP); } }

    const hay = (x, y, z, a, k) => { solid.add("cyl", "#d9b44a", x, y + 0.32 * k, z, 0.32 * k, 0.6 * k, 0.32 * k, 0, a, UP, "#e8c866"); for (const s of [-1, 1]) solid.add("disc", "#c39a35", x + Math.cos(a) * s * 0.302 * k, y + 0.32 * k, z - Math.sin(a) * s * 0.302 * k, 0.24 * k, 0.01, 0.24 * k, 0, a, UP); };
    const DECO = {
      barn(x, z, d, w, l) { // the frame of a barn: a red front with the door in it (the door itself: door), posts and rafters over the yard
        const s = still(x, 0, z, d), H1 = 1.75, front = l / 2 + 0.1, half = w / 2 + 0.35, rise = 1.15; for (const [a, b] of [[-half, 1.15 - 1.75], [1.15 + 1.75, half]]) { const n = Math.max(1, Math.round((b - a) / 0.32)); for (let i = 0; i < n; i++) s.add("box", i % 2 ? "#a3222b" : RED, a + (i + 0.5) * (b - a) / n, (G0 + 1.5) / 2, front, (b - a) / n - 0.015, 1.5 - G0, 0.1); s.add("box", CREAM, (a + b) / 2, 1.5, front, b - a, 0.1, 0.16); }
        for (const u of [-half, half]) for (const v of [-l / 2 - 0.35, 0, front]) s.add("box", LOG, u, (H1 + G0) / 2, v, 0.18, H1 - G0, 0.18, 0, 0, 0, LOGTOP); for (const u of [-half, half]) s.add("box", LOGTOP, u, H1, 0, 0.16, 0.16, l + 0.9);
        for (const v of [-l / 2 - 0.35, 0, front]) { for (const q of [-1, 1]) s.bone(LOGTOP, q * half, H1, v, 0, H1 + rise, v, 0.07); if (v !== 0) s.add("box", LOG, 0, H1, v, 2 * half, 0.13, 0.13); } s.add("box", LOG, 0, H1 + rise, 0, 0.14, 0.14, l + 0.9);
        const q = (u, v) => s.w(u, v); for (const [u, v, k, a] of [[half + 0.7, 1.2, 1, 0.3], [half + 0.75, 0.3, 1.05, 0.1], [half + 0.72, 0.75, 0.9, 0.2], [-2.4, front + 0.75, 0.95, 1.4]]) hay(...((p) => [p[0], G0 + (k === 0.9 ? 0.62 : 0), p[1]])(q(u, v)), a - d * TAU, k);
      },
      silo(x, z, d, r, h) { // the granary: a round tower of boards with a thatched roof
        const n = 20; for (let i = 0; i < n; i++) { const w = i / n * TAU; solid.add("box", ["#b98a55", "#a87844", "#c59a63"][i % 3], x + Math.cos(w) * r, G0 + h / 2 + 0.2, z + Math.sin(w) * r, 0.06, h - 0.4, r * TAU / n - 0.012, 0, -w); } solid.add("cyl", STONE[1], x, G0 + 0.2, z, r + 0.12, 0.44, r + 0.12); for (const y of [0.9, 1.9, h - 0.15]) solid.add("ring", DARK, x, G0 + y, z, r + 0.02, r + 0.02, 0.28, UP);
        solid.add("cone", "#c9a24a", x, G0 + h + 0.62, z, r + 0.55, 1.5, r + 0.55, 0, 0, 0, "#e3c270"); solid.add("cone", "#b08a38", x, G0 + h + 0.1, z, r + 0.7, 0.55, r + 0.7, 0, 0, 0, "#caa450"); const a = d * TAU, c = [Math.sin(a), -Math.cos(a)]; solid.add("box", DARK, x + c[0] * (r + 0.02), G0 + 1.75, z + c[1] * (r + 0.02), 0.62, 0.95, 0.12, 0, -a); solid.add("box", "#7a4d2b", x + c[0] * (r + 0.08), G0 + 1.75, z + c[1] * (r + 0.08), 0.5, 0.82, 0.08, 0, -a);
        L.big.push({ x, z, ax: 1, az: 0, hx: r, hz: r, top: h + 1, bot: G0 }); L.tall.push({ x, z, r: r + 0.75, bot: G0, top: G0 + h + 1.5 });
      },
      hay(x, z, d, k) { hay(x, G0, z, d * TAU, k || 1); },
      sacks(x, z, d) { for (const [u, v, y, k] of [[-0.25, 0, 0, 1], [0.24, 0.1, 0, 1.05], [0, 0.05, 0.36, 0.9]]) { const q = at(x, z, d)(u, v); solid.add("ball", CLOTH, q[0], G0 + y + 0.2 * k, q[1], 0.22 * k, 0.24 * k, 0.18 * k); solid.add("ball", "#cdbf9f", q[0], G0 + y + 0.43 * k, q[1], 0.06); } },
      wood(x, z, d, l) { const s = still(x, G0, z, d); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const u = (i - (3 - r) / 2) * 0.36, h = 0.17 + r * 0.31; s.bone(LOG, u, h, -l / 2, u, h, l / 2, 0.175); for (const e of [-1, 1]) s.add("disc", "#d9a566", u, h, e * l / 2, 0.155, 0.02, 0.155, UP); } },
      lamp(x, z) { bone(solid, LOG, x, G0, z, x, 1.5, z, 0.05); solid.add("box", DARK, x, 1.62, z, 0.2, 0.05, 0.2); X.glow.add("box", "#ffdf8a", x, 1.5, z, 0.13, 0.2, 0.13); solid.add("cone6", DARK, x, 1.72, z, 0.17, 0.14, 0.17); },
      crane(x, z, d) { const s = still(x, G0, z, d); s.add("cyl", STONE[1], 0, 0.15, 0, 0.55, 0.32, 0.55); s.add("cyl", LOG, 0, 1.4, 0, 0.13, 2.6, 0.13); s.bone(LOGTOP, 0, 2.6, 0.7, 0, 3.0, -1.9, 0.09); s.bone(LOG, 0, 1.3, 0, 0, 2.86, -1.1, 0.06); s.add("cyl6", "#c9b48a", 0, 2.35, -1.8, 0.02, 1.2, 0.02); s.add("ball", CLOTH, 0, 1.6, -1.8, 0.25, 0.28, 0.22); s.add("ball", STONE[0], 0, 2.3, 0.75, 0.28); s.add("ring", "#8a5a34", 0.2, 0.9, 0, 0.3, 0.3, 0.2, 0, UP); }
    };

    function sand(H, m) { // a bunker: pale, raked in lines, its edge a little uneven
      const N = 28, co = [m.ux, m.uz], f = H.cellAt(m.x, m.z, m.y + 0.3).reg, a = new T.Color("#ecd9a6"), b = new T.Color("#dcc283"), at = (w, r, c, h) => { const k = r * (1 + 0.05 * Math.sin(w * 5) + 0.03 * Math.sin(w * 9 + 1)), u = Math.cos(w) * m.hx * k, v = Math.sin(w) * m.hz * k, x = m.x + co[0] * u - co[1] * v, z = m.z + co[1] * u + co[0] * v; return solid.vert(x, f.height(x, z)[0] + h, z, 0, 1, 0, c); };
      for (let r = 0; r < 5; r++) for (let i = 0; i < N; i++) { const w = i / N * TAU, q = (i + 1) / N * TAU, c = r % 2 ? a : b, p = [at(w, r / 5, c, 0.008), at(q, r / 5, c, 0.008), at(w, (r + 1) / 5, c, 0.008), at(q, (r + 1) / 5, c, 0.008)]; solid.tri(p[0], p[1], p[2]); solid.tri(p[1], p[3], p[2]); }
    }

    return { MOVE, DECO, body, still, live, lampOf, at, hole(H) {
      H.movers.forEach((m, i) => { const o = H.free.movers[i]; MOVE[o.look](H, Object.assign({}, m, { d: o.dir, w: o.w })); });
      for (const m of H.mats) if (m.k === "belt") belt(H, m); else if (m.k === "disc") disc(H, m); else if (m.k === "sand") sand(H, m); else if (m.k === "pit" && m.rail.k !== "gun") drain(H, m.rail, m);
      for (const p of H.free.pins) if (!p.look || p.look === "pin") pins(H, p); for (const f of H.free.floors) if (f.look === "trunk") trunk(f);
      for (const [k, ...a] of H.free.deco) DECO[k](...a);
    } };
  };
})();
