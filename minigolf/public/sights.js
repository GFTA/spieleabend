// Minigolf: what the special things on a hole look like (secret ways, catapults, targets, rolling logs, black holes). Only looks, no rules;
// world.js calls it for every hole:  const S = MinigolfSights(X); S[it.k](it)
// X = { T, L, look, solid, glow, form, part, bone, swirl, springs, group(g), move(fn), spin(mesh), mix }
(function () {
  "use strict";
  const C = window.MinigolfCourse, P = window.MinigolfPhysics, { DX, DZ } = C, TAU = Math.PI * 2;

  window.MinigolfSights = function (X) {
    const { T, L, look, solid, glow, part, bone } = X, th = L.theme, m4 = new T.Matrix4(), eu = new T.Euler(), v3 = new T.Vector3();

    // a frame at a place that looks into direction d (a quarter, or any turn): u right, h up, v ahead
    function frame(x, y, z, d) {
      const a = d / 4 * TAU, dx = Math.sin(a), dz = -Math.cos(a), ex = -dz, ez = dx, at = (u, h, v) => [x + ex * u + dx * v, y + h, z + ez * u + dz * v];
      const put = (pile, g, c, u, h, v, sx, sy, sz, rx, ry, rz, top) => { const p = at(u, h, v); m4.makeRotationFromEuler(eu.set(rx || 0, -a + (ry || 0), rz || 0, "YXZ")); m4.scale(v3.set(sx, sy == null ? sx : sy, sz == null ? sx : sz)); m4.setPosition(p[0], p[1], p[2]); pile.put(X.form(g, sx, sy == null ? sx : sy, sz == null ? sx : sz), c, m4, top); };
      return { a, at, b: (...q) => put(solid, ...q), g: (...q) => put(glow, ...q), stick: (c, A, B, r) => bone(solid, c, ...at(...A), ...at(...B), r) };
    }
    const UP = Math.PI / 2;

    // ---------- mouths: the hole is about 0.6 wide and stands at v = 0.12, everything else behind and around it ----------
    const MOUTH = {
      wiese({ b, stick }) { // a hollow tree trunk
        b("cyl", "#7a5132", 0, 0.46, 0.75, 0.56, 1.2, 0.56, UP, 0, 0, "#8a5f3c"); b("ring", "#e6c79a", 0, 0.46, 0.14, 0.47, 0.47, 0.35); for (const r of [0.36, 0.42]) b("thin", "#b98a55", 0, 0.46, 0.13, r, r, 0.3);
        stick("#6d4729", [0.2, 0.95, 0.8], [0.5, 1.45, 0.9], 0.09); b("blob", "#56b04a", 0.55, 1.6, 0.9, 0.34, 0.3, 0.34, 0, 0, 0, "#8fd46a"); for (let i = 0; i < 4; i++) b("blob", "#4f9a3f", -0.5 + i * 0.3, 1 - Math.abs(i - 1.5) * 0.08, 0.5 + i * 0.2, 0.17, 0.09, 0.17);
      },
      pirat({ b }) { // a skull with a bandana
        const B = "#efe6cf"; b("ball", B, 0, 0.95, 0.68, 0.72, 0.62, 0.6, 0, 0, 0, "#fffaf0"); b("box", B, 0, 0.62, 0.42, 0.9, 0.3, 0.5); for (const s of [-1, 1]) { b("ball", "#17121c", s * 0.27, 0.98, 0.18, 0.18, 0.2, 0.12); b("box", B, s * 0.42, 0.32, 0.3, 0.14, 0.64, 0.34); } b("cone6", "#17121c", 0, 0.76, 0.14, 0.09, 0.16, 0.06);
        for (let i = -2; i <= 2; i++) b("box", "#ffffff", i * 0.12, 0.53, 0.16, 0.1, 0.12, 0.08); b("dome", "#d3222a", 0, 1.12, 0.7, 0.76, 0.52, 0.66); b("thin", "#ffffff", 0, 1.14, 0.7, 0.75, 0.64, 0.5, UP); b("blob", "#d3222a", 0.78, 1.1, 0.72, 0.16);
      },
      winter({ b }) { // an igloo
        b("dome", "#d6e6f8", 0, -0.05, 1.05, 1.05, 1.1, 0.95, 0, 0, 0, "#ffffff"); b("cyl", "#cfe2f6", 0, 0.24, 0.42, 0.5, 0.54, 0.5, UP, 0, 0, "#ffffff"); b("ring", "#a9c6e4", 0, 0.26, 0.13, 0.41, 0.41, 0.4);
        for (const h of [0.35, 0.68]) b("thin", "#a9c6e4", 0, h, 1.05, Math.sqrt(1 - (h / 1.1) ** 2) * 1.05, Math.sqrt(1 - (h / 1.1) ** 2) * 0.95, 0.25, UP); b("cyl6", "#6b4a32", 0.3, 1.2, 1, 0.025, 0.6, 0.025); b("box", "#e0393e", 0.45, 1.4, 1, 0.3, 0.18, 0.02);
      },
      burg({ b, g }) { // a dragon's head
        const D = "#3f7a4a", E = "#5fa35c"; b("ball", D, 0, 0.86, 0.85, 0.66, 0.6, 0.72, 0, 0, 0, E); b("box", D, 0, 0.76, 0.36, 0.86, 0.34, 0.62, 0, 0, 0, E); for (const s of [-1, 1]) { b("box", D, s * 0.42, 0.3, 0.34, 0.16, 0.6, 0.5); b("ball", "#fff3b0", s * 0.32, 1.16, 0.42, 0.16); b("ball", "#1b1b22", s * 0.33, 1.17, 0.3, 0.06, 0.12, 0.06); b("cone6", "#e9dcc0", s * 0.42, 1.55, 1, 0.12, 0.7, 0.12, 0.5, 0, -s * 0.3); b("ball", "#22402a", s * 0.16, 0.96, 0.07, 0.05); for (let i = 0; i < 2; i++) b("cone6", "#ffffff", s * (0.12 + i * 0.15), 0.54, 0.1, 0.05, -0.18, 0.05); }
        for (let i = 0; i < 4; i++) b("cone6", "#c8283c", 0, 1.5 - i * 0.1, 0.75 + i * 0.26, 0.1, 0.34, 0.16); g("ball", "#ff8a1f", 0, 0.28, 0.3, 0.2, 0.18, 0.1);
      },
      weltraum({ b, g, at }) { // a wormhole
        g("ring", "#58f0ff", 0, 0.42, 0.2, 0.5, 0.5, 0.5); g("thin", "#ff4fd8", 0, 0.42, 0.26, 0.64, 0.64, 0.6); b("ring", "#4b3fb0", 0, 0.42, 0.34, 0.72, 0.72, 0.8); for (let i = 0; i < 6; i++) { const w = i * TAU / 6; b("box", "#322a86", Math.cos(w) * 0.85, 0.42 + Math.sin(w) * 0.85, 0.36, 0.34, 0.14, 0.2, 0, 0, w); }
        const p = at(0, 0.42, 0.2), m = new T.Mesh(new T.CircleGeometry(0.44, 28), new T.MeshBasicMaterial({ map: X.swirl("#7a4fff"), side: T.DoubleSide })); m.position.set(...p); m.rotation.y = -this.a; X.group(m); X.spin(m);
      },
      zucker({ b }) { // a gingerbread house
        const D = "#a9622f"; b("box", D, 0, 0.7, 0.85, 1.35, 1.4, 1.1, 0, 0, 0, "#c47a40"); for (const s of [-1, 1]) { b("box", "#ffffff", s * 0.38, 1.72, 0.85, 1.05, 0.12, 1.35, 0, 0, -s * 0.72); b("box", "#ff8ac0", s * 0.38, 1.66, 0.85, 1.0, 0.1, 1.3, 0, 0, -s * 0.72); b("box", "#7fd8ff", s * 0.42, 0.98, 0.29, 0.22, 0.24, 0.04); for (let i = 0; i < 4; i++) b("ball", ["#e0393e", "#48c9b0", "#ffd23f", "#9d7bff"][i], s * (0.18 + i * 0.17), 1.98 - i * 0.15, 0.2, 0.07); for (let i = 0; i < 4; i++) b("cyl", i % 2 ? "#ffffff" : "#e0393e", s * 0.42, 0.08 + i * 0.16, 0.18, 0.08, 0.16, 0.08); }
        b("thin", "#ffffff", 0, 0.32, 0.26, 0.37, 0.37, 0.8); b("ball", "#e0393e", 0, 1.28, 0.28, 0.1);
      },
      museum({ b, stick }) { // the skull of a T-Rex
        const B = "#e9dfc6", D = "#cdbf9d"; b("ball", B, 0, 1.05, 0.95, 0.6, 0.5, 0.72, 0, 0, 0, "#fffaf0"); b("box", B, 0, 0.86, 0.42, 0.74, 0.34, 0.72, 0, 0, 0, "#f7f0de"); for (const s of [-1, 1]) { b("ball", "#1d1713", s * 0.46, 1.12, 0.62, 0.15, 0.17, 0.2); b("ball", "#1d1713", s * 0.2, 0.96, 0.08, 0.06, 0.08, 0.05); stick(D, [s * 0.42, 0.08, 0.1], [s * 0.5, 0.75, 1], 0.09); for (let i = 0; i < 4; i++) b("cone6", "#ffffff", s * (0.34 - i * 0.02), 0.6, 0.12 + i * 0.17, 0.055, -0.24, 0.055); b("cone6", "#ffffff", s * 0.12, 0.6, 0.08, 0.055, -0.2, 0.055); }
        b("box", "#4a3322", 0, 0.03, 0.8, 1.3, 0.07, 1.4);
      },
      wueste({ b, g }) { // a pharaoh with an open mouth
        const S = "#d3a765"; b("box", S, 0, 0.75, 0.75, 1.5, 1.5, 0.9, 0, 0, 0, "#efd19a"); for (let i = 0; i < 6; i++) b("box", i % 2 ? "#2fa7a0" : "#e0b24a", 0, 0.12 + i * 0.27, 0.86, 1.62, 0.14, 0.8); b("box", "#e0b24a", 0, 0.98, 0.32, 0.86, 0.95, 0.24, 0, 0, 0, "#f3cf72"); for (const s of [-1, 1]) { b("ball", "#ffffff", s * 0.22, 1.14, 0.19, 0.12, 0.07, 0.04); b("ball", "#17324a", s * 0.22, 1.14, 0.165, 0.05, 0.06, 0.03); b("box", "#17324a", s * 0.22, 1.27, 0.19, 0.28, 0.04, 0.04); b("box", "#e0b24a", s * 0.42, 0.32, 0.26, 0.2, 0.64, 0.24); }
        b("cone6", "#e0b24a", 0, 0.92, 0.17, 0.08, 0.22, 0.08); b("cone6", "#2fa7a0", 0, 1.75, 0.4, 0.14, 0.4, 0.14); g("ball", "#ffcf4a", 0, 1.62, 0.28, 0.08);
      },
      tiefsee({ b, g, stick }) { // a whale
        b("ball", "#3f7fe0", 0, 0.92, 1.2, 0.98, 0.86, 1.15, 0, 0, 0, "#74aef5"); b("ball", "#d7ecff", 0, 0.42, 0.95, 0.74, 0.44, 0.84); b("ring", "#d7ecff", 0, 0.32, 0.18, 0.42, 0.4, 0.5); for (const s of [-1, 1]) { b("ball", "#ffffff", s * 0.7, 1.08, 0.52, 0.15); b("ball", "#14142a", s * 0.76, 1.1, 0.41, 0.075); b("ball", "#3f7fe0", s * 1.05, 0.5, 1.2, 0.42, 0.1, 0.24, 0, 0, s * 0.5); b("ball", "#3f7fe0", s * 0.32, 1.35, 2.35, 0.36, 0.1, 0.24, 0, s * 0.4, -s * 0.3); }
        for (let i = 0; i < 5; i++) { const w = i * TAU / 5; stick("#bff0ff", [0, 1.7, 1.2], [Math.cos(w) * 0.34, 2.3, 1.2 + Math.sin(w) * 0.34], 0.035); g("blob", "#bff0ff", Math.cos(w) * 0.36, 2.34, 1.2 + Math.sin(w) * 0.36, 0.07); }
      },
      olymp({ b, g }) { // the gate of a temple
        b("box", "#dfe4ee", 0, 0.05, 0.6, 1.7, 0.1, 1.1); b("box", "#c9d2e6", 0, 0.8, 0.95, 1.4, 1.5, 0.5); for (const s of [-1, 1]) { b("cyl", "#e9ecf3", s * 0.46, 0.7, 0.24, 0.12, 1.3, 0.12, 0, 0, 0, "#ffffff"); b("cyl", "#e9ecf3", s * 0.74, 0.7, 0.24, 0.12, 1.3, 0.12, 0, 0, 0, "#ffffff"); } b("box", "#ffffff", 0, 1.45, 0.55, 1.85, 0.2, 1.05); b("box", "#3a78cf", 0, 1.45, 0.55, 1.88, 0.08, 1.08); for (const s of [-1, 1]) b("box", "#ffffff", s * 0.45, 1.78, 0.55, 1.05, 0.1, 1.05, 0, 0, -s * 0.42);
        b("ball", "#e8b52e", 0, 1.68, 0.12, 0.13); g("box", "#ffe27a", 0, 0.42, 0.7, 0.66, 0.8, 0.02); b("ring", "#e8b52e", 0, 0.3, 0.16, 0.38, 0.38, 0.4);
      },
      huepf({ b }) { // a clown
        b("ball", "#fff4ec", 0, 0.88, 0.75, 0.74, 0.78, 0.6); b("ring", "#e0393e", 0, 0.34, 0.15, 0.42, 0.36, 0.6); b("ball", "#e0393e", 0, 0.92, 0.12, 0.15); for (const s of [-1, 1]) { b("ball", "#3f8bff", s * 0.27, 1.16, 0.26, 0.15, 0.2, 0.08); b("ball", "#1b1b2a", s * 0.27, 1.15, 0.18, 0.07, 0.1, 0.05); for (let i = 0; i < 3; i++) b("ball", ["#ff8a1f", "#ffd23f", "#ff4f9a"][i], s * (0.74 + (i % 2) * 0.12), 0.72 + i * 0.3, 0.8, 0.26); }
        b("cone", "#7b4bd0", 0, 1.92, 0.75, 0.36, 0.8, 0.36); b("ball", "#ffd23f", 0, 2.34, 0.75, 0.12); b("ring", "#ffd23f", 0, 1.55, 0.75, 0.34, 0.34, 0.5, UP);
      },
      geister({ b, g }) { // a pumpkin
        for (let i = 0; i < 5; i++) b("ball", i % 2 ? "#ff8f2a" : "#f07a1c", 0, 0.72, 0.82, 0.86, 0.74, 0.42, 0, i * Math.PI / 5); b("box", "#f07a1c", 0, 0.62, 0.3, 0.9, 0.16, 0.4); for (const s of [-1, 1]) { b("box", "#e06a10", s * 0.42, 0.32, 0.3, 0.16, 0.62, 0.36); g("cone6", "#ffe27a", s * 0.3, 1.02, 0.1, 0.15, 0.24, 0.05); g("cone6", "#ffe27a", s * 0.12, 0.54, 0.09, 0.05, -0.12, 0.03); }
        b("cyl6", "#4d7d3a", 0.05, 1.52, 0.85, 0.1, 0.36, 0.1, 0, 0, 0.3); b("dome", "#4d7d3a", 0, 1.38, 0.85, 0.3, 0.1, 0.3);
      }
    };

    // the second look of every world: half of the mouths wear it
    const OTHER = {
      wiese({ b, stick }) { // a fox's earth
        b("dome", "#6d4a2c", 0, -0.05, 0.95, 1.15, 1.15, 0.9, 0, 0, 0, "#63b04c"); b("ring", "#8a6238", 0, 0.28, 0.14, 0.4, 0.4, 0.5); for (let i = 0; i < 5; i++) b("rock", "#9aa0a8", -0.6 + i * 0.3, 0.06, 0.1 + (i % 2) * 0.05, 0.1, 0.08, 0.1); b("ball", "#e8742c", 0.52, 1, 0.55, 0.2, 0.2, 0.2); for (const q of [-1, 1]) { b("cone6", "#e8742c", 0.52 + q * 0.12, 1.2, 0.57, 0.07, 0.17, 0.05); b("ball", "#1b1b22", 0.52 + q * 0.07, 1.04, 0.37, 0.03); } b("cone6", "#ffffff", 0.52, 0.95, 0.33, 0.08, 0.16, 0.08, -UP); b("ball", "#1b1b22", 0.52, 0.95, 0.25, 0.035);
      },
      pirat({ b, g }) { // a chest full of gold
        b("box", "#8f5a2d", 0, 0.42, 0.62, 1.3, 0.84, 0.85, 0, 0, 0, "#a86b3c"); b("cyl", "#a86b3c", 0, 1.3, 1.12, 0.43, 1.3, 0.43, 0, 0, UP); for (const q of [-0.5, 0.5]) { b("box", "#4a4a52", q, 0.42, 0.61, 0.1, 0.88, 0.88); b("cyl", "#4a4a52", q, 1.3, 1.12, 0.445, 0.1, 0.445, 0, 0, UP); } for (let i = 0; i < 9; i++) (i % 3 ? b : g)("disc", i % 2 ? "#ffd23f" : "#f2b91e", Math.cos(i * 2.4) * 0.42, 0.9 + (i % 3) * 0.06, 0.6 + Math.sin(i * 2.4) * 0.24, 0.13, 0.05, 0.13, i, 0, i); b("ball", "#e0393e", 0.2, 1.04, 0.5, 0.09); b("ball", "#3fa9ff", -0.24, 1.02, 0.46, 0.08);
      },
      winter({ b, stick }) { // a big snowman with an open mouth
        b("ball", "#ffffff", 0, 0.5, 0.75, 0.86, 0.72, 0.64); b("ball", "#ffffff", 0, 1.42, 0.8, 0.52); for (const q of [-1, 1]) { b("ball", "#22222c", q * 0.19, 1.55, 0.32, 0.06); stick("#6b4a32", [q * 0.75, 0.75, 0.75], [q * 1.3, 1.2, 0.7], 0.035); } b("cone6", "#ff8a1f", 0, 1.42, 0.16, 0.08, 0.42, 0.08, -UP); b("ring", "#e0393e", 0, 1.04, 0.8, 0.45, 0.45, 0.6, UP); b("cyl", "#22222c", 0, 1.86, 0.8, 0.5, 0.06, 0.5); b("cyl", "#22222c", 0, 2.1, 0.8, 0.32, 0.5, 0.32); b("cyl", "#e0393e", 0, 1.94, 0.8, 0.33, 0.1, 0.33); b("ring", "#a9c6e4", 0, 0.28, 0.13, 0.38, 0.38, 0.3);
      },
      burg({ b, g }) { // the fireplace of the castle
        b("box", "#6d6878", 0, 0.75, 0.75, 1.5, 1.5, 0.95, 0, 0, 0, "#8f899c"); b("box", "#928ca0", 0, 0.92, 0.3, 1.2, 0.16, 0.24); b("taper", "#6d6878", 0, 1.9, 0.8, 0.5, 0.9, 0.42, 0, 0, 0, "#8f899c"); for (const q of [-1, 1]) { b("box", "#928ca0", q * 0.44, 0.42, 0.22, 0.16, 0.84, 0.16); g("cone6", "#ff8a1f", q * 0.62, 1.7, 0.42, 0.09, 0.3, 0.09, 0, 0, 0, "#ffe27a"); b("cyl6", "#3d2a22", q * 0.62, 1.5, 0.42, 0.05, 0.24, 0.05); } for (let i = 0; i < 4; i++) g("cone6", i % 2 ? "#ffd23f" : "#ff8a1f", -0.24 + i * 0.16, 1.16 + (i % 2) * 0.06, 0.24, 0.08, 0.3, 0.06, 0, 0, 0, "#ffe27a"); b("box", "#c8283c", 0, 1.32, 0.26, 0.5, 0.3, 0.02);
      },
      weltraum({ b, g }) { // a landed saucer
        b("disc", "#8d86c9", 0, 0.78, 0.95, 1.15, 0.2, 0.95, 0, 0, 0, "#d9d6ff"); b("dome", "#58f0ff", 0, 0.86, 0.95, 0.55, 0.55, 0.5, 0, 0, 0, "#d8fbff"); b("ball", "#7ddc4a", 0, 1.02, 0.95, 0.2, 0.26, 0.2); for (const q of [-1, 1]) { b("ball", "#14142a", q * 0.08, 1.08, 0.5, 0.05); b("cyl6", "#6b5be0", q * 0.6, 0.38, 0.7, 0.06, 0.8, 0.06, 0, 0, q * 0.25); } for (let i = 0; i < 9; i++) { const w = i * TAU / 9; g("ball", i % 2 ? "#ff4fd8" : "#ffd23f", Math.cos(w) * 1.05, 0.72, 0.95 + Math.sin(w) * 0.86, 0.07); } b("box", "#4b3fb0", 0, 0.42, 0.5, 0.86, 0.62, 0.6); g("ring", "#58f0ff", 0, 0.32, 0.15, 0.37, 0.37, 0.3);
      },
      zucker({ b }) { // a doughnut to roll through
        b("donut", "#d99a52", 0, 0.46, 0.42, 0.62, 0.62, 0.62); b("donut", "#ff8ac0", 0, 0.46, 0.34, 0.62, 0.62, 0.56); for (let i = 0; i < 16; i++) { const w = i * 2.399, r = 0.52 + (i % 3) * 0.13; b("box", ["#ffffff", "#7fd8ff", "#ffe27a", "#48c9b0"][i % 4], Math.cos(w) * r, 0.46 + Math.sin(w) * r, 0.09 + Math.abs(r - 0.64) * 0.3, 0.12, 0.035, 0.035, 0, 0, w * 2); } b("dome", "#8a4b2d", 0, -0.02, 0.8, 0.9, 0.24, 0.5);
      },
      museum({ b, g }) { // a painting with a way behind it
        b("box", "#d9b25a", 0, 0.95, 0.3, 1.7, 1.9, 0.12); b("box", "#f0cf7a", 0, 0.95, 0.25, 1.52, 1.72, 0.08); b("box", "#7fb7d9", 0, 1.3, 0.2, 1.36, 0.86, 0.02, 0, 0, 0, "#cfe6f2"); b("box", "#5a8f4a", 0, 0.52, 0.2, 1.36, 0.8, 0.02, 0, 0, 0, "#8fbf6a"); g("disc", "#fff0b0", 0.4, 1.5, 0.185, 0.13, 0.01, 0.13, UP); for (const [u, h] of [[-0.45, 0.62], [-0.2, 0.4], [0.42, 0.5]]) b("cone6", "#3f7fae", u, 0.9 + h * 0.3, 0.18, 0.3, h, 0.02, 0, 0, 0, "#eef4f8"); for (const q of [-1, 1]) b("cyl", "#6b1f2a", q * 0.98, 0.9, 0.4, 0.07, 1.8, 0.07);
      },
      wueste({ b, g }) { // a pyramid with a door
        const S = ["#c9954f", "#d3a35c", "#dcb26c", "#e7c280", "#f0d295"]; for (let i = 0; i < 5; i++) b("box", S[i], 0, 0.22 + i * 0.4, 1.05, 2 - i * 0.4, 0.42, 1.75 - i * 0.36); g("cone6", "#ffcf4a", 0, 2.15, 1.05, 0.2, 0.3, 0.2); for (const q of [-1, 1]) { b("box", "#b98546", q * 0.42, 0.36, 0.2, 0.18, 0.72, 0.2); b("cone6", "#2fa7a0", q * 0.42, 0.86, 0.2, 0.1, 0.24, 0.1); } b("box", "#e0b24a", 0, 0.76, 0.2, 1.06, 0.12, 0.24); b("ball", "#2fa7a0", 0, 0.9, 0.14, 0.12, 0.07, 0.05);
      },
      tiefsee({ b, g }) { // a sea snail
        b("ball", "#ffb37a", 0, 0.75, 1, 0.72, 0.75, 0.62, 0, 0, 0, "#ffe0c2"); for (let i = 0; i < 5; i++) b("ring", i % 2 ? "#ff7a9a" : "#ffd9b0", 0.18 + i * 0.13, 0.85 + i * 0.13, 0.95, 0.66 - i * 0.12, 0.66 - i * 0.12, 0.7, 0, UP); b("cone", "#ff7a9a", 0.95, 1.55, 0.95, 0.14, 0.4, 0.14, 0, 0, -0.9); b("ring", "#ffd9b0", 0, 0.31, 0.16, 0.42, 0.42, 0.7); b("cyl", "#ffb37a", 0, 0.34, 0.5, 0.42, 0.6, 0.42, UP); for (const q of [-1, 1]) { b("cyl6", "#b06bff", q * 0.3, 0.98, 0.32, 0.04, 0.5, 0.04, 0, 0, -q * 0.25); b("ball", "#ffffff", q * 0.37, 1.26, 0.32, 0.1); b("ball", "#14142a", q * 0.37, 1.27, 0.24, 0.05); }
      },
      olymp({ b }) { // a lion of marble
        const M = "#e9ecf3", G = "#e8b52e"; for (let i = 0; i < 11; i++) { const w = i / 10 * Math.PI * 1.3 - 0.47; b("blob", G, Math.cos(w) * 0.7, 0.82 + Math.sin(w) * 0.7, 0.72, 0.27, 0.27, 0.3, 0, 0, 0, "#f7dc8a"); } b("ball", M, 0, 0.85, 0.7, 0.62, 0.62, 0.5, 0, 0, 0, "#ffffff"); b("box", M, 0, 0.7, 0.3, 0.66, 0.24, 0.36); b("ball", "#3a78cf", 0, 0.84, 0.12, 0.1, 0.07, 0.06); for (const q of [-1, 1]) { b("ball", "#3a4a6a", q * 0.24, 1.04, 0.25, 0.07, 0.08, 0.05); b("ball", M, q * 0.46, 1.38, 0.6, 0.16); b("box", M, q * 0.42, 0.3, 0.3, 0.18, 0.6, 0.36); b("cone6", "#ffffff", q * 0.2, 0.53, 0.14, 0.045, -0.18, 0.045); }
      },
      huepf({ b }) { // a striped air tunnel
        for (let i = 0; i < 6; i++) b("donut", ["#ff4f9a", "#ffd23f", "#3f8bff"][i % 3], 0, 0.42, 0.24 + i * 0.24, 0.46, 0.46, 0.42); for (const q of [-1, 1]) { b("ball", "#ffffff", q * 0.3, 1.12, 0.3, 0.2); b("ball", "#1b1b2a", q * 0.3, 1.14, 0.13, 0.09); } for (let i = 0; i < 4; i++) b("cone6", "#7ddc4a", 0, 1.1, 0.55 + i * 0.26, 0.12, 0.3, 0.12);
      },
      geister({ b, g, stick }) { // a haunted house
        b("box", "#3c2836", 0, 0.8, 0.85, 1.3, 1.6, 0.95, 0, 0, 0, "#5a3d50"); for (const q of [-1, 1]) { b("box", "#241833", q * 0.36, 1.85, 0.85, 0.95, 0.1, 1.2, 0, 0, -q * 0.85); g("box", "#ffe27a", q * 0.38, 1.12, 0.36, 0.22, 0.3, 0.02); b("box", "#241833", q * 0.38, 1.12, 0.35, 0.03, 0.32, 0.02); b("box", "#7a5674", q * 0.4, 0.34, 0.24, 0.14, 0.68, 0.16); } b("box", "#7a5674", 0, 0.7, 0.24, 0.96, 0.12, 0.2); g("disc", "#b8ff4f", 0, 1.62, 0.36, 0.13, 0.01, 0.13, UP); b("box", "#241833", 0.42, 2.05, 0.95, 0.2, 0.6, 0.2); stick("#5a3d50", [-0.66, 0, 0.3], [-1, 1.5, 0.45], 0.05); stick("#5a3d50", [-1, 1.5, 0.45], [-0.75, 1.95, 0.5], 0.03);
      }
    };

    // ---------- catapults ----------
    function spring(it) {
      const q = L.mats.find((m) => m.it === it), a = Math.atan2(q.bx, -q.bz), f = frame(it.x, it.y, it.z, a / TAU * 4), g = new T.Group(); g.position.set(it.x, it.y, it.z); g.rotation.y = -a;
      f.b("disc", look.wall[0], 0, 0.006, 0, 0.36, 0.012, 0.36);
      for (let i = 0; i < 3; i++) { const r = part("thin", "#d6dae4", 0, 0.03 + i * 0.035, 0, 0.2, 0.2, 0.35); r.rotation.x = Math.PI / 2; r.castShadow = false; g.add(r); }
      g.add(part("disc", look.accent, 0, 0.14, 0, 0.29, 0.035, 0.29, { emissive: look.accent, emissiveIntensity: 0.3 }), part("cone", "#ffffff", 0, 0.165, -0.1, 0.11, 0.17, 0.03), part("box", "#ffffff", 0, 0.165, 0.07, 0.07, 0.02, 0.18)); g.children[4].rotation.x = -Math.PI / 2;
      ({
        wiese() { for (let i = 0; i < 6; i++) { const w = i * TAU / 6 + 0.5; g.add(part("ball", "#ffffff", Math.cos(w) * 0.235, 0.158, Math.sin(w) * 0.235, 0.04, 0.012, 0.04)); } f.b("cyl", "#f4e6cf", 0, 0.05, 0, 0.17, 0.12, 0.17); }, // a toadstool
        pirat() { f.b("cyl", "#8f5a2d", 0, 0.05, 0, 0.27, 0.12, 0.27); f.b("cyl", "#4a4a52", 0, 0.06, 0, 0.28, 0.03, 0.28); f.stick("#d9c9a0", [0.26, 0.05, 0.1], [0.42, 0.2, 0.16], 0.015); f.g("blob", "#ffd23f", 0.43, 0.22, 0.16, 0.05); }, // a keg of powder
        winter() { for (let i = 0; i < 7; i++) { const w = i * TAU / 7; f.b("cone6", "#8fd3f5", Math.cos(w) * 0.34, 0.07, Math.sin(w) * 0.34, 0.05, 0.16 + (i % 3) * 0.05, 0.05, 0, 0, 0, "#ffffff"); } },
        burg: siege, museum: siege, olymp: siege,
        weltraum() { f.g("thin", "#58f0ff", 0, 0.03, 0, 0.35, 0.35, 0.5, UP); for (let i = 0; i < 3; i++) { const w = i * TAU / 3 + 0.5; f.b("box", "#6b5be0", Math.cos(w) * 0.36, 0.08, Math.sin(w) * 0.36, 0.16, 0.16, 0.05, 0, -w); } }, // a launching pad
        zucker() { f.b("dome", "#ff8ac0", 0, 0, 0, 0.35, 0.13, 0.35); for (let i = 0; i < 8; i++) f.b("ball", ["#48c9b0", "#ffd23f", "#9d7bff", "#ffffff"][i % 4], Math.cos(i * TAU / 8) * 0.34, 0.02, Math.sin(i * TAU / 8) * 0.34, 0.04); }, // a pudding
        wueste() { f.b("disc", "#e0b24a", 0, 0.03, 0, 0.34, 0.06, 0.34); for (let i = 0; i < 4; i++) f.b("box", "#2fa7a0", Math.cos(i * UP + 0.78) * 0.33, 0.06, Math.sin(i * UP + 0.78) * 0.33, 0.09, 0.09, 0.09, 0, 0.78); },
        tiefsee() { f.b("dome", "#e3a8ec", 0, 0.04, 0.33, 0.36, 0.3, 0.12, 0.35, 0, 0, "#ffe6ff"); f.b("dome", "#c98ad8", 0, 0.05, 0, 0.38, -0.05, 0.38); for (let i = 0; i < 5; i++) f.g("blob", "#bff0ff", (i % 2 ? 0.1 : -0.1) * i * 0.4, 0.3 + i * 0.14, 0.05, 0.035); }, // a clam
        huepf() { f.b("donut", "#7b4bd0", 0, 0.05, 0, 0.27, 0.27, 0.2, UP); for (let i = 0; i < 6; i++) f.b("ball", i % 2 ? "#ffd23f" : "#ff4f9a", Math.cos(i * TAU / 6) * 0.36, 0.06, Math.sin(i * TAU / 6) * 0.36, 0.085); }, // an air cushion
        geister() { for (let i = 0; i < 5; i++) { const w = i * TAU / 5 + 0.9, c = Math.cos(w), d = Math.sin(w); f.stick("#4a2660", [c * 0.32, 0, d * 0.32], [c * 0.44, 0.2, d * 0.44], 0.05); f.stick("#3a1c4a", [c * 0.44, 0.2, d * 0.44], [c * 0.34, 0.36, d * 0.34], 0.032); } } // tentacles
      })[th]();
      function siege() { const W = th === "olymp" ? "#eef1f7" : "#7a5132"; for (const s of [-1, 1]) { f.b("box", W, s * 0.33, 0.05, -0.08, 0.06, 0.1, 0.62); f.stick(W, [s * 0.33, 0.06, -0.05], [s * 0.33, 0.42, -0.28], 0.03); } f.stick(look.accent, [-0.36, 0.42, -0.28], [0.36, 0.42, -0.28], 0.03); } // the frame of a catapult
      X.group(g); X.springs.set(it, { g, t: 0, pad: true });
      // the beginning of the flight, as a hint
      const v = Math.hypot(q.bx, q.bz); for (let i = 1; i <= 7; i++) { const t = i * 0.055, r = 0.05 - i * 0.004; f.g("blob", i % 2 ? "#ffffff" : look.accent, 0, 0.16 + q.up * t - L.g * t * t / 2, v * t, r); }
    }

    // ---------- the parts of a fair hole ----------
    const NUM = ["#ffffff", "#ff5a4d", "#ffd23f", "#3fa9ff", "#5ee06a"]; // the colour of an exit and of everything that leads to it
    function lay(m, mat, h) { // a flat thing that follows the floor, its picture runs in direction (vx, vz)
      const g = new T.PlaneGeometry(2 * m.hx, 2 * m.hz, 2, Math.max(2, Math.round(m.hz * 8))); g.rotateX(-UP); g.rotateY(Math.atan2(-m.vx, -m.vz));
      const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = m.x + q.getX(i) * 0.998, z = m.z + q.getZ(i) * 0.998, o = L.cellAt(x, z, m.y + 3); if (o && o.sh !== -1) q.setY(i, C.floorAt(o, x, z) - m.y); } g.computeVertexNormals();
      const w = new T.Mesh(g, mat); w.receiveShadow = true; w.position.set(m.x, m.y + h, m.z); X.group(w); return w;
    }
    // Heads that one shoots into. The openings are where course.js leaves them: eyes 0.42 to 1 beside the middle, 0.55 to 1.1 high, mouth 0.6 wide, 0.45 high.
    function holes(it, f) { for (const [u, h, w, t, n] of [[-0.71, 0.825, 0.58, 0.55, it.p[0]], [0.71, 0.825, 0.58, 0.55, it.p[1]], [0, 0.225, 0.6, 0.45, it.p[2]]]) { f.b("box", "#0b0809", u, h, -0.02, w, t, 0.04); const c = NUM[n % 5]; for (const s of [-1, 1]) { f.b("box", c, u + s * (w / 2 + 0.03), h, -0.31, 0.07, t + 0.13, 0.05); if (s > 0 || h > 0.5) f.b("box", c, u, h + s * (t / 2 + 0.03), -0.31, w + 0.13, 0.07, 0.05); } } }
    const HEAD = {
      wiese(it, f) { // a scarecrow: a sack for a face, a carrot for a nose, a straw hat
        const { b } = f, W = it.p[3], S = "#d9b777", D = "#c39f5e", half = Math.min(W, 1.75);
        for (const [u, h, w, t] of [[-(half + 0.3) / 2, 0.275, half - 0.3, 0.55], [(half + 0.3) / 2, 0.275, half - 0.3, 0.55], [0, 0.5, 0.6, 0.1], [-(half + 1) / 2, 0.825, half - 1, 0.55], [(half + 1) / 2, 0.825, half - 1, 0.55], [0, 0.825, 0.84, 0.55], [0, 1.6, 2 * half, 1]]) b("box", S, u, h, 0, w, t, 0.6, 0, 0, 0, "#e6cb92");
        for (const s of [-1, 1]) { b("cyl", S, s * half, 1.05, 0, 0.3, 2.1, 0.3, 0, 0, 0, "#e6cb92"); if (W > half + 0.35) { b("box", look.wall[0], s * (W + half + 0.25) / 2, 0.75, 0, W - half - 0.25, 1.5, 0.3, 0, 0, 0, X.mix(look.wall[0], "#fff", 0.25).getStyle()); b("box", look.wall[1], s * (W + half + 0.25) / 2, 1.5, 0, W - half - 0.25, 0.07, 0.38); } for (let i = 0; i < 6; i++) b("cone6", "#e8c45a", s * (half + 0.26), 0.2 + i * 0.13, -0.12 + (i % 3) * 0.14, 0.05, 0.6, 0.05, 0, 0, -s * (1.1 + i * 0.12)); }
        holes(it, f); b("cone6", "#ff8a1f", 0, 0.8, -0.55, 0.12, 0.6, 0.12, -UP); b("box", D, -0.95, 1.55, -0.31, 0.42, 0.36, 0.03, 0, 0, 0.2); b("box", "#7c9a4a", 0.98, 0.34, -0.31, 0.34, 0.3, 0.03, 0, 0, -0.15);
        for (const s of [-1, 1]) b("box", "#5b3418", s * 0.71, 1.3, -0.32, 0.5, 0.07, 0.04, 0, 0, s * 0.22);
        b("cyl", "#e2b64f", 0, 2.12, 0, half * 1.45, 0.09, 1.35, 0, 0, 0, "#f0cc6a"); b("taper", "#e2b64f", 0, 2.62, 0, half * 0.72, 0.95, 0.72, 0, 0, 0, "#f0cc6a"); b("taper", "#c8283c", 0, 2.27, 0, half * 0.75, 0.22, 0.75); b("ball", "#f0cc6a", 0, 3.05, 0, half * 0.5, 0.16, 0.5);
      }
    };

    return {
      spring,
      in(it) {
        const q = L.rails.find((r) => r.it === it), f = frame(q.gx, q.gy, q.gz, q.d); f.b("disc", "#0d0a12", 0, 0.29, th === "winter" ? 0.14 : 0.125, 0.31, 0.02, 0.31, UP); f.b("box", "#0d0a12", 0, 0.14, 0.125, 0.6, 0.3, 0.02);
        (L.code.length % 2 ? OTHER : MOUTH)[th].call(f, f);
        if (q.f) { // a grating that opens and closes
          const g = new T.Group(), p = f.at(0, 0, 0.06); g.position.set(...p); g.rotation.y = -f.a; for (let i = -2; i <= 2; i++) g.add(part("cyl6", "#c9c9d6", i * 0.13, 0.3, 0, 0.03, 0.6, 0.03)); g.add(part("box", "#8a8a98", 0, 0.42, 0, 0.64, 0.06, 0.05)); X.group(g);
          let h = 0; X.move((k) => { const open = C.sinT(q.ph + k * P.DT * q.f) > 0 ? 1 : 0; h += (open - h) * 0.25; g.position.y = q.gy + h * 0.62; g.visible = h < 0.97; });
        }
        if (q.open) out(q.to[0] - DX[q.out] * 0.05, q.to[1] - C.R, q.to[2] - DZ[q.out] * 0.05);
      },
      out(it) { const q = L.rails.find((r) => r.k === "warp" && Math.hypot(r.to[0] - it.x, r.to[2] - it.z) < 0.05); out(it.x, q ? q.to[1] - C.R : it.y, it.z, q && q.fair ? NUM[it.p[2] % 5] : null); },
      belt(it) { // a conveyor: rubber with arrows that run, metal rollers at both ends
        const m = L.mats.find((q) => q.it === it), l = Math.hypot(m.bx, m.bz), t = X.beltTex(); t.repeat.set(Math.max(1, Math.round(m.hx / 0.9)), Math.max(1, Math.round(m.hz / 0.6)));
        lay(m, new T.MeshLambertMaterial({ map: t }), 0.012); const step = l * P.DT / (2 * m.hz) * t.repeat.y; X.move((k) => { t.offset.y = -((k * step) % 1); });
        const f = frame(it.x, it.y, it.z, Math.atan2(m.vx, -m.vz) / TAU * 4), flat = it.c && !it.c.ty; if (flat) for (const s of [-1, 1]) { f.b("cyl", "#aab0bb", 0, 0.005, s * m.hz, 0.035, 2 * m.hx, 0.035, 0, 0, UP); f.b("box", "#ffd23f", s * m.hx, 0.008, 0, 0.06, 0.016, 2 * m.hz); }
      },
      disc(it) { // a turntable of planks
        const m = L.mats.find((q) => q.it === it), g = new T.Group(), top = new T.Mesh(new T.CircleGeometry(m.hx, 56).rotateX(-UP), new T.MeshLambertMaterial({ map: X.discTex() })); top.receiveShadow = true; g.add(top); g.position.set(it.x, it.y + 0.012, it.z); X.group(g); X.move((k) => { g.rotation.y = -k * P.DT * m.up; });
        frame(it.x, it.y, it.z, 0).b("thin", "#8a9099", 0, 0.012, 0, m.hx * 1.01, m.hx * 1.01, 0.25, UP);
      },
      pit(it) { // a trap: a dark hole; the colour of its rim is the colour of the place where it lets you out
        const c = NUM[it.p[0] % 5], w = it.p[1], f = frame(it.x, it.y, it.z, 0); f.b("disc", c, 0, 0.007, 0, w + 0.09, 0.01, w + 0.09); f.b("disc", "#3b3440", 0, 0.011, 0, w + 0.015, 0.01, w + 0.015); f.b("disc", "#08060a", 0, 0.015, w * 0.08, w * 0.9, 0.01, w * 0.9);
      },
      fence(it) { // a plank wall with a slot in it
        for (const b of L.blocks) if (b.it === it) { const h = b.top - it.y, f = frame(b.x, it.y, b.z, Math.atan2(b.az, b.ax) / TAU * 4), n = Math.max(1, Math.round(b.hx * 2 / 0.3)); f.b("box", look.wall[0], 0, h / 2, 0, 2 * b.hx, h, 2 * b.hz, 0, 0, 0, X.mix(look.wall[0], "#fff", 0.25).getStyle()); f.b("box", look.wall[1], 0, h, 0, 2 * b.hx + 0.02, 0.05, 2 * b.hz + 0.05); for (const s of [-1, 1]) f.b("cyl6", look.wall[1], s * (b.hx - 0.03), h / 2 + 0.03, 0, 0.055, h + 0.1, 0.11); for (let i = 1; i < n; i++) f.b("box", X.mix(look.wall[0], "#000", 0.25).getStyle(), -b.hx + i * 2 * b.hx / n, h / 2, 0, 0.015, h - 0.06, 2 * b.hz + 0.008); }
      },
      pegs(it) { let i = 0; for (const q of L.posts) if (q.it === it) { const y = q.top - 0.4, c = NUM[1 + i++ % 4]; solid.add("cyl", "#f4ead8", q.x, y + 0.16, q.z, q.r, 0.36, q.r); solid.add("dome", c, q.x, y + 0.33, q.z, q.r * 1.15, q.r * 1.2, q.r * 1.15); } },
      skull(it) { (HEAD[th] || HEAD.wiese)(it, frame(it.x, it.y, it.z, it.d)); },
      board(it) { // a target, big enough to bounce off
        const b = L.blocks.find((q) => q.it === it), a = Math.atan2(-b.az, b.ax), h = b.top - b.bot, y = (b.top + b.bot) / 2, F = frame(b.x, 0, b.z, -a / TAU * 4), low = Math.min(L.ground, b.bot);
        F.b("box", look.wall[0], 0, y, 0, 2 * b.hx, h, 2 * b.hz, 0, 0, 0, X.mix(look.wall[0], "#fff", 0.3).getStyle()); for (const s of [-1, 1]) F.b("cyl6", look.wall[1], s * (b.hx - 0.1), (b.top + low) / 2, 0, 0.09, b.top - low + 0.1, 0.09);
        const r = Math.min(h * 0.44, b.hx * 0.85); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) F.b("disc", i % 2 ? "#ffffff" : look.accent, 0, y + 0.06, s * (b.hz + 0.006 + i * 0.008), r * (1 - i * 0.25), 0.02, r * (1 - i * 0.25), UP);
      },
      log(it) {
        const mv = L.movers.find((q) => q.it === it), g = new T.Group(), roll = new T.Group(), w = mv.hx, r = 0.17, c = { wiese: ["#d9a940", "#b8862c"], pirat: ["#8f5a2d", "#4a4a52"], burg: ["#6b4a32", "#ff8a1f"], wueste: ["#b98546", "#8f6330"], winter: ["#ffffff", "#cfe2f6"] }[th] || [look.accent, "#ffffff"];
        const b = part("cyl", c[0], 0, 0, 0, r, 2 * w, r); b.rotation.z = UP; roll.add(b); for (const u of [-0.6, 0, 0.6]) { const q = part("cyl", c[1], u * w, 0, 0, r * 1.05, 0.06, r * 1.05); q.rotation.z = UP; roll.add(q); } for (const s of [-1, 1]) roll.add(part("box", c[1], 0, s * r * 0.98, 0, 2 * w * 0.96, 0.03, 0.05));
        g.add(roll); g.rotation.y = -it.d * UP; X.group(g);
        X.move((k) => { P.moverAt(mv, k, 0); const x = P.M.x, z = P.M.z, o = L.cellAt(x, z, it.y + 1); g.position.set(x, (o ? C.floorAt(o, x, z) : it.y) + r, z); roll.rotation.x = k * P.DT * 2 * mv.amp * mv.f / r; });
      },
      grav(it) {
        const m = L.mats.find((q) => q.it === it), d = new T.Mesh(new T.CircleGeometry(m.hx, 40).rotateX(-UP), new T.MeshBasicMaterial({ map: X.swirl("#2a1458"), transparent: true, opacity: 0.72, depthWrite: false })); d.position.set(it.x, it.y + 0.01, it.z); X.group(d); X.move((k) => { d.rotation.y = -k * P.DT * 2.4; });
        const f = frame(it.x, it.y, it.z, 0); f.b("disc", "#05030a", 0, 0.012, 0, 0.26, 0.012, 0.26); f.g("thin", "#b06bff", 0, 0.03, 0, 0.3, 0.3, 0.3, UP);
      }
    };
    // where a secret way comes out: a dark hole with a bright rim, flat on the floor
    function out(x, y, z, c) { if (c) { const f = frame(x, y, z, 0); f.b("disc", c, 0, 0.007, 0, 0.27, 0.01, 0.27); f.b("disc", "#0d0a12", 0, 0.012, 0, 0.18, 0.01, 0.18); return; } const f = frame(x, y, z, 0); f.b("disc", "#0d0a12", 0, 0.008, 0, 0.17, 0.01, 0.17); f.g("thin", look.accent, 0, 0.014, 0, 0.19, 0.19, 0.25, UP); }
  };
})();
