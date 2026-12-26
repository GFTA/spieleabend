// Minigolf in 3D: builds the picture of a hole (course.js) with three.js and draws balls, obstacles and effects. Only looks, no rules.
//
//   const W = MinigolfWorld(canvas)          throws when the browser has no WebGL
//   W.load(level)                            a compiled hole
//   W.frame(step, ms, balls)                 draw; step = the hole's clock, balls = [{ x, y, z, q, color, hide, me }]
//   W.cam = { x, y, z, yaw, pitch, dist }    the point looked at and from where; yaw 0 looks along -z
//   W.project(x, y, z) -> [px, py, visible], W.burst(...), W.squash(item), W.arrow(...)
//
// Everything that stands still goes into a few merged meshes with vertex colours (few draw calls: phones), what moves has its own group.
(function () {
  "use strict";
  const C = window.MinigolfCourse, P = window.MinigolfPhysics;
  const { R, CUP, WALL, WH, DX, DZ } = C;
  const TAU = Math.PI * 2;

  // ---------- the twelve worlds ----------
  // floor: colours of the lane, wall: [side, top], skirt "full" (down to the ground) or "slab", ground: what lies below. post: what carries the lanes, drift: what floats in the air [colour, size, speed up]
  const LOOKS = {
    wiese: { sky: ["#4aa3e8", "#cfeefc"], fog: ["#cfeefc", 34, 120], sun: ["#fff1d0", 2.6, [-0.55, 1, 0.7]], hemi: ["#dff2ff", "#6d8f4a", 1.35], floor: ["#4fb34c", "#5cc257", "check"], wall: ["#b5643c", "#f4e6cf"], skirt: ["full", "#a4552f"], ground: ["grass", "#7cc35a", "#5ba844"], accent: "#e0393e", flag: "#e0393e", block: "#e2b64f", clouds: 1 },
    muehltal: { sky: ["#5b93b8", "#cfdcc4"], fog: ["#8fa98c", 26, 88], sun: ["#ffeec8", 2.75, [-0.5, 1, 0.62]], hemi: ["#dcead8", "#3d5a35", 1.15], floor: ["#4f9e35", "#63b843", "check"], wall: ["#7d4a28", "#96603a"], skirt: ["full", "#57524a"], ground: ["wood", "#3c6a30", "#4d7a38"], accent: "#b3262e", flag: "#d3262e", block: "#a87442" },
    // the enchanted wood (wood.js): deep night, lamps from leg to leg, the lanes are the brightest things in it
    zauber: { sky: ["#060a20", "#1c2a5e"], fog: ["#141c48", 20, 80], sun: ["#a9b8ff", 1.5, [-0.45, 1, 0.5]], hemi: ["#9fb0ff", "#33265f", 1.5], floor: ["#4fae4a", "#66c65c", "check"], wall: ["#6a3f5e", "#8a5676"], skirt: ["full", "#2b2650"], ground: ["wood", "#1e4038", "#28503f"], accent: "#ff5fb0", flag: "#8a4dff", block: "#6a62b4", stars: 1, lit: "#cfeaff", drift: ["#e6ff8a", 0.075, 0.1] },
    // the drawn bay (bay.js): late afternoon, dark water, bright decks
    "pirat@": { sky: ["#2b4f86", "#ffb27a"], fog: ["#d99a78", 30, 105], sun: ["#ffcf94", 3.0, [-0.75, 0.8, 0.45]], hemi: ["#cfd8f0", "#7a5a48", 1.15], floor: ["#c78a4d", "#d89c5c", "planks"], wall: ["#5a3825", "#7a4e31"], skirt: ["full", "#6f5d42"], ground: ["water", "#1a7f8e", "#0c4258"], accent: "#e0393e", flag: "#e0262e", block: "#a86b3c" },
    pirat: { sky: ["#2f9fe0", "#d9f5f5"], fog: ["#c9eef2", 34, 130], sun: ["#fff0cf", 2.8, [0.5, 1, 0.75]], hemi: ["#e6fbff", "#b79a62", 1.3], floor: ["#c98f55", "#d9a266", "planks"], wall: ["#7a4a28", "#a86b3c"], skirt: ["slab", "#6b3f22"], ground: ["water", "#1fb4c8", "#0d7fa8"], accent: "#e0393e", flag: "#1b1b22", block: "#a86b3c", clouds: 1 },
    winter: { sky: ["#5f8fc9", "#eaf4ff"], fog: ["#e3effb", 28, 100], sun: ["#fff6ea", 2.3, [-0.45, 1, 0.75]], hemi: ["#eef6ff", "#9fb6d4", 1.5], floor: ["#d7e8f8", "#e9f3fd", "check"], wall: ["#4d7fb8", "#ffffff"], skirt: ["full", "#8fb0d6"], ground: ["snow", "#ffffff", "#e2eefb"], accent: "#e0393e", flag: "#e0393e", block: "#9ad1ee", snow: 1 },
    burg: { sky: ["#2a1b3a", "#e0703c"], fog: ["#8a3f35", 26, 95], sun: ["#ffd9b0", 3.1, [0.6, 0.9, 0.7]], hemi: ["#ffe0d2", "#a35a48", 2.1], floor: ["#a09bab", "#b3aebd", "bricks"], wall: ["#6d6878", "#928ca0"], skirt: ["full", "#4c4754"], ground: ["lava", "#ff8a1f", "#b3240f"], accent: "#f2c230", flag: "#e0393e", block: "#6e6879", crown: 1 },
    weltraum: { sky: ["#070417", "#25124a"], fog: ["#150b30", 40, 160], sun: ["#e6e2ff", 2.6, [-0.5, 1, 0.65]], hemi: ["#b9b2ff", "#6a3fae", 2.1], floor: ["#35317a", "#443f94", "neon"], wall: ["#4b3fb0", "#58f0ff"], skirt: ["slab", "#322a86"], ground: ["void", "#0a0620", "#0a0620"], accent: "#ff4fd8", flag: "#ff4fd8", block: "#6b5be0", glow: 1, stars: 1 },
    museum: { sky: ["#3a2f2a", "#6b5646"], fog: ["#6b5646", 60, 170], sun: ["#fff1d8", 2.7, [-0.5, 1, 0.6]], hemi: ["#fff4e2", "#8a6a50", 1.75], floor: ["#efe8da", "#ddd2bf", "marble"], wall: ["#6b1f2a", "#d9b25a"], skirt: ["slab", "#4a151d"], ground: ["hall", "#8a5a38", "#744829"], accent: "#c8283c", flag: "#c8283c", block: "#cfe6ee" },
    wueste: { sky: ["#3f97dd", "#fde7bd"], fog: ["#fbe3b8", 36, 135], sun: ["#ffe9bf", 2.9, [0.55, 1, 0.65]], hemi: ["#fff0d2", "#c08a4e", 1.45], floor: ["#f3e0b4", "#e9cf98", "bricks"], wall: ["#b97a3c", "#2fa7a0"], skirt: ["full", "#a86c34"], ground: ["sand", "#f0cf8e", "#e2b469"], accent: "#d94f30", flag: "#2fa7a0", block: "#4fa64a", dunes: 1 },
    zucker: { sky: ["#f58ac4", "#fff0dc"], fog: ["#ffe3ea", 32, 110], sun: ["#fff3e2", 2.4, [0.45, 1, 0.7]], hemi: ["#fff0fa", "#e8a9c2", 1.45], floor: ["#ffc2de", "#ffd3e8", "dots"], wall: ["#e0393e", "#ffffff"], skirt: ["full", "#8a4b2d"], ground: ["cream", "#fff1da", "#ffdcea"], accent: "#48c9b0", flag: "#48c9b0", block: "#8fdcc9", stripes: "#ffffff", clouds: 1 },
    tiefsee: { sky: ["#04103a", "#1a5fa8"], fog: ["#0f3f80", 20, 78], sun: ["#fff0e0", 2.3, [0.45, 1, 0.6]], hemi: ["#cfeaff", "#6a4fc0", 1.7], floor: ["#1b6f78", "#23858a", "neon"], wall: ["#b4522a", "#ff9a52"], skirt: ["full", "#7c3a22"], ground: ["seabed", "#23569a", "#173a78"], accent: "#ff5fb0", flag: "#ffd23f", block: "#5fd0c0", drift: ["#bff0ff", 0.09, 0.7], glint: "#7ff5e8" },
    olymp: { sky: ["#3b86e0", "#ffe3ee"], fog: ["#eaf0ff", 34, 130], sun: ["#fff0d0", 2.5, [-0.5, 1, 0.65]], hemi: ["#f4f8ff", "#a9b6dc", 1.3], floor: ["#4c9e62", "#5bb070", "check"], wall: ["#e9ecf3", "#3a78cf"], skirt: ["slab", "#d3d9e6"], ground: ["mist", "#c9daf6", "#a9c2ec"], post: "#eef1f7", accent: "#e8b52e", flag: "#e8b52e", block: "#f1f3f8", clouds: 1 },
    huepf: { sky: ["#38b0f0", "#e2f8ff"], fog: ["#d6f3ff", 34, 125], sun: ["#fff4d8", 2.6, [0.5, 1, 0.7]], hemi: ["#f2fcff", "#86b84a", 1.45], floor: ["#2fbfc4", "#4ad3d2", "check"], wall: ["#ff4f9a", "#ff4f9a"], skirt: ["full", "#7b4bd0"], ground: ["grass", "#8fd65e", "#6cbf48"], accent: "#ffd23f", flag: "#ff4f9a", block: "#7b4bd0", stripes: "#ffd23f", puff: 1, clouds: 1 },
    geister: { sky: ["#160824", "#b8327e"], fog: ["#5a1f5e", 24, 90], sun: ["#ffc4e4", 2.3, [-0.55, 0.9, 0.6]], hemi: ["#e0b8ff", "#6a2f8a", 1.9], floor: ["#5a9566", "#6aa975", "check"], wall: ["#4a2b45", "#8a5674"], skirt: ["full", "#3a2238"], ground: ["ooze", "#8f2aa8", "#2c0a48"], accent: "#b8ff4f", flag: "#ff8a1f", block: "#9a94ac", stars: 1, drift: ["#c8ff7a", 0.075, 0.18] }
  };

  window.MinigolfWorld = function (canvas) {
    const T = window.THREE;
    const phone = matchMedia("(pointer:coarse)").matches;
    const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    gl.outputColorSpace = T.SRGBColorSpace;
    gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.info.autoReset = false; // (tris and calls count the shadows, too)
    gl.debug.checkShaderErrors = false; // asking for errors makes the page wait for the compiler
    const cam3 = new T.PerspectiveCamera(52, 1, 0.1, 400), scene = new T.Scene();
    const sun = new T.DirectionalLight("#fff", 2.5), hemi = new T.HemisphereLight("#fff", "#888", 1.2);
    sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target, hemi);
    const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.55, dist: 5 };

    // ---------- small helpers ----------
    const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t);
    let seed = 1;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const geos = {
      box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 18), cyl6: new T.CylinderGeometry(1, 1, 1, 7), cone: new T.ConeGeometry(1, 1, 12), cone6: new T.ConeGeometry(1, 1, 7), taper: new T.CylinderGeometry(0.7, 1, 1, 14),
      ball: new T.SphereGeometry(1, 18, 12), blob: new T.IcosahedronGeometry(1, 1), rock: new T.IcosahedronGeometry(1, 0), dome: new T.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI / 2), ring: new T.TorusGeometry(1, 0.18, 8, 28), thin: new T.TorusGeometry(1, 0.07, 8, 36), donut: new T.TorusGeometry(1, 0.45, 12, 24), disc: new T.CylinderGeometry(1, 1, 1, 36)
    };
    // Small things are drawn with fewer corners, big ones as above: [largest size, form]. Nobody sees it, the phone does. Everything that comes in
    // through Pile.add picks its form here; `far` makes what stands off the lane count as smaller still.
    const ball = (a, b) => new T.SphereGeometry(1, a, b), dome = (a, b) => new T.SphereGeometry(1, a, b, 0, TAU, 0, Math.PI / 2), torus = (r, a, b) => new T.TorusGeometry(1, r, a, b), tube = (a) => new T.CylinderGeometry(1, 1, 1, a);
    const LESS = {
      ball: [[0.03, ball(7, 5)], [0.06, ball(10, 6)], [0.13, ball(12, 8)], [0.25, ball(15, 10)]], dome: [[0.05, dome(8, 3)], [0.13, dome(11, 4)], [0.28, dome(14, 6)]],
      cyl: [[0.05, geos.cyl6], [0.08, tube(12)]], disc: [[0.1, tube(24)]],
      ring: [[0.08, torus(0.18, 5, 12)], [0.2, torus(0.18, 6, 18)], [0.45, torus(0.18, 7, 24)]], thin: [[0.08, torus(0.07, 4, 12)], [0.2, torus(0.07, 4, 18)], [0.5, torus(0.07, 5, 26)]], donut: [[0.2, torus(0.45, 9, 16)], [0.45, torus(0.45, 10, 20)]]
    };
    geos.blob = weld(geos.blob);
    let far = 1; const keen = phone ? 1 : 1.5; // a screen on the desk shows more of it
    function form(name, sx, sy, sz) {
      const l = LESS[name]; if (!l) return geos[name] || name;
      const a = Math.abs(sx), b = Math.abs(sy), c = Math.abs(sz), r = (name === "cyl" || name === "disc" ? Math.max(a, c) : Math.max(a, b, name === "ball" || name === "dome" ? c : 0)) * far * keen;
      for (const [max, g] of l) if (r <= max) return g;
      return geos[name];
    }
    // the same point with the same normal only once (an icosahedron comes with every corner of every triangle)
    function weld(g) {
      const p = g.attributes.position, n = g.attributes.normal, at = new Map(), pos = [], nor = [], idx = [];
      for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)].map((v) => v.toFixed(4)).join(); let j = at.get(k); if (j === undefined) { at.set(k, j = pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } idx.push(j); }
      const o = new T.BufferGeometry(); o.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); o.setIndex(idx); return o;
    }
    const m4 = new T.Matrix4(), qu = new T.Quaternion(), eu = new T.Euler(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), c1 = new T.Color(), c2 = new T.Color();

    // collects triangles with a colour per vertex
    function Pile() {
      let n = 0, pos = new Float32Array(6144), nor = new Float32Array(6144), col = new Float32Array(6144), uv = new Float32Array(4096); const idx = []; // n corners so far
      const room = (more) => { let to = pos.length / 3; if (n + more <= to) return; while (to < n + more) to *= 2; const big = (a, k) => { const b = new Float32Array(to * k); b.set(a); return b; }; pos = big(pos, 3); nor = big(nor, 3); col = big(col, 3); uv = big(uv, 2); };
      const self = {
        empty: () => !n,
        vert(x, y, z, nx, ny, nz, c, u, v) { room(1); const i = n * 3; pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz; col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; uv[n * 2] = u || 0; uv[n * 2 + 1] = v || 0; return n++; },
        tri(a, b, c) { idx.push(a, b, c); },
        // a ready-made form: colour (and a second one towards its top), place, turn, size
        add(g, color, x, y, z, sx, sy, sz, rx, ry, rz, top) {
          if (typeof g === "string") g = form(g, sx, sy == null ? sx : sy, sz == null ? sx : sz); m4.compose(v1.set(x, y, z), qu.setFromEuler(eu.set(rx || 0, ry || 0, rz || 0)), v2.set(sx, sy == null ? sx : sy, sz == null ? sx : sz));
          return self.put(g, color, m4, top);
        },
        put(g, color, m, top) {
          const P0 = g.attributes.position.array, N0 = g.attributes.normal.array, base = n, e = m.elements, size = P0.length; room(size / 3);
          c1.set(color); if (top) c2.set(top);
          const [a, b, c, , d, f, h, , i, j, k, , tx, ty, tz] = e, A = f * k - h * j, B = h * i - d * k, C1 = d * j - f * i, s = a * A + b * B + c * C1 < 0 ? -1 : 1; // normals: the cofactors of m, i.e. its inverse transposed
          const D = c * j - b * k, E = a * k - c * i, F = b * i - a * j, G1 = b * h - c * f, H = c * d - a * h, I = a * f - b * d;
          for (let q = 0, o = n * 3; q < size; q += 3, o += 3) {
            const x = P0[q], y = P0[q + 1], z = P0[q + 2], nx = N0[q], ny = N0[q + 1], nz = N0[q + 2];
            pos[o] = a * x + d * y + i * z + tx; pos[o + 1] = b * x + f * y + j * z + ty; pos[o + 2] = c * x + h * y + k * z + tz;
            const u = A * nx + D * ny + G1 * nz, v = B * nx + E * ny + H * nz, w = C1 * nx + F * ny + I * nz, l = s / (Math.sqrt(u * u + v * v + w * w) || 1); nor[o] = u * l; nor[o + 1] = v * l; nor[o + 2] = w * l;
            if (top) { const t = Math.max(0, Math.min(1, y + 0.5)); col[o] = c1.r + (c2.r - c1.r) * t; col[o + 1] = c1.g + (c2.g - c1.g) * t; col[o + 2] = c1.b + (c2.b - c1.b) * t; } else { col[o] = c1.r; col[o + 1] = c1.g; col[o + 2] = c1.b; }
          }
          n += size / 3;
          if (g.index) { const id = g.index.array; for (let q = 0; q < id.length; q++) idx.push(base + id[q]); } else for (let q = 0; q < size / 3; q++) idx.push(base + q);
          return self;
        },
        // a profile [[a, b], …] pulled along frames [{ p, x, y, low }]; b === null means "down to low". colours: one per side of the profile
        pull(frames, profile, colours, stripe) {
          for (let s = 0; s < profile.length - 1; s++) {
            const A = profile[s], B = profile[s + 1];
            for (let i = 0; i < frames.length - 1; i++) {
              const f = frames[i], g = frames[i + 1], c = c1.set(stripe && i % 2 ? stripe : colours[Math.min(s, colours.length - 1)]);
              const at = (q, k) => { const up = k[1] === null ? q.low - q.p[1] : k[1]; return [q.p[0] + q.x[0] * k[0] + q.y[0] * up, q.p[1] + q.x[1] * k[0] + q.y[1] * up, q.p[2] + q.x[2] * k[0] + q.y[2] * up]; };
              const a = at(f, A), b = at(f, B), d = at(g, A), e = at(g, B);
              v1.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); if (v1.lengthSq() < 1e-9) v1.set(e[0] - b[0], e[1] - b[1], e[2] - b[2]);
              v2.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); v1.cross(v2).normalize();
              const n = v1, q = [a, b, d, e].map((w) => self.vert(w[0], w[1], w[2], n.x, n.y, n.z, c));
              idx.push(q[0], q[2], q[1], q[1], q[2], q[3]);
            }
          }
          return self;
        },
        mesh(mat, shadow) {
          if (!n) return null;
          const g = new T.BufferGeometry();
          for (const [name, a, k] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["uv", uv, 2]]) g.setAttribute(name, new T.BufferAttribute(a.slice(0, n * k), k));
          g.setIndex(new T.BufferAttribute(Uint32Array.from(idx), 1));
          const m = new T.Mesh(g, mat); m.castShadow = !!shadow; m.receiveShadow = true; m.matrixAutoUpdate = true;
          return m;
        },
        // the same as a group of tiles: what the camera does not see is not drawn. 
        tiles: (mat, shadow) => { const m = self.mesh(mat, shadow); return m && tiles(m); }
      };
      return self;
    }

    geos.box.computeBoundingSphere();
    const TILE = 3000, SMALL = 5, FINE = 48; // a tile is cut in two while it has more triangles than this and is wider than that; along a net of FINE x FINE
    function tiles(whole) {
      const g = whole.geometry, p = g.attributes.position.array, id = g.index.array, n = id.length / 3, at = new Uint16Array(n), out = new T.Group(), many = new Uint32Array(FINE * FINE), tileOf = new Uint16Array(FINE * FINE), found = [];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 3) { const x = p[i], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const w = (x1 - x0) / FINE + 1e-6, d = (z1 - z0) / FINE + 1e-6;
      for (let t = 0; t < n; t++) { const a = id[t * 3] * 3, b = id[t * 3 + 1] * 3, c = id[t * 3 + 2] * 3; many[at[t] = Math.floor(((p[a + 2] + p[b + 2] + p[c + 2]) / 3 - z0) / d) * FINE + Math.floor(((p[a] + p[b] + p[c]) / 3 - x0) / w)]++; }
      (function cut(i0, i1, j0, j1) {
        const row = new Array(i1 - i0).fill(0), col = new Array(j1 - j0).fill(0); let sum = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const m = many[j * FINE + i]; sum += m; row[i - i0] += m; col[j - j0] += m; }
        if (!sum) return;
        const l = (i1 - i0) * w > (j1 - j0) * d ? row : col;
        if (sum > TILE && l.length > 1 && l.length * (l === row ? w : d) > SMALL) { let k = 0, half = 0; while (k < l.length - 2 && half + l[k] / 2 < sum / 2) half += l[k++]; k = Math.max(1, k); if (l === row) { cut(i0, i0 + k, j0, j1); cut(i0 + k, i1, j0, j1); } else { cut(i0, i1, j0, j0 + k); cut(i0, i1, j0 + k, j1); } return; }
        for (let j = j0; j < j1; j++) tileOf.fill(found.length, j * FINE + i0, j * FINE + i1); found.push({ sum, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
      })(0, FINE, 0, FINE);
      const sorted = new Uint32Array(id.length); let start = 0; for (const f of found) { f.start = f.next = start; start += f.sum * 3; }
      for (let t = 0; t < n; t++) { const f = found[tileOf[at[t]]], lo = f.lo, hi = f.hi; for (let j = 0; j < 3; j++) { const c = sorted[f.next++] = id[t * 3 + j]; for (let q = 0; q < 3; q++) { const v = p[c * 3 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; } } }
      const index = new T.BufferAttribute(sorted, 1);
      for (const f of found) {
        const o = new T.BufferGeometry(), b = o.boundingSphere = geos.box.boundingSphere.clone(); for (const a in g.attributes) o.setAttribute(a, g.attributes[a]); o.setIndex(index); o.setDrawRange(f.start, f.sum * 3); // all share the same corners, each draws its part of the list
        b.center.set((f.lo[0] + f.hi[0]) / 2, (f.lo[1] + f.hi[1]) / 2, (f.lo[2] + f.hi[2]) / 2); b.radius = Math.hypot(f.hi[0] - f.lo[0], f.hi[1] - f.lo[1], f.hi[2] - f.lo[2]) / 2;
        const m = new T.Mesh(o, whole.material); m.castShadow = whole.castShadow; m.receiveShadow = whole.receiveShadow; m.renderOrder = whole.renderOrder; m.matrixAutoUpdate = false; m.userData.still = true; out.add(m);
      }
      out.position.copy(whole.position);
      return out;
    }

    // ---------- painted textures ----------
    const texCache = {};
    function paint(key, size, draw, repeat) {
      if (texCache[key]) return texCache[key];
      const cv = document.createElement("canvas"); cv.width = cv.height = size; draw(cv.getContext("2d"), size);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repeat !== false) t.wrapS = t.wrapT = T.RepeatWrapping;
      return (texCache[key] = t);
    }
    function speckle(g, s, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a * Math.random()})` : `rgba(0,0,0,${a * Math.random()})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
    const floorTex = (w, [a, b, kind]) => paint("floor" + w, 512, (g, s) => { // covers 4 x 4 units
      const q = s / 4;
      g.fillStyle = a; g.fillRect(0, 0, s, s);
      if (kind === "check") { g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * q, j * q, q, q); speckle(g, s, 9000, 0.1); }
      if (kind === "planks") {
        const h = s / 12;
        for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 === 0 ? b : i % 3 === 1 ? a : "#bd8248"; g.fillRect(0, i * h, s, h); g.fillStyle = "rgba(60,25,5,.4)"; g.fillRect(0, i * h, s, 2.5); const x = (i * 197) % s; g.fillRect(x, i * h, 2.5, h); g.fillStyle = "rgba(40,20,5,.5)"; for (const e of [-7, 9]) { g.beginPath(); g.arc((x + e + s) % s, i * h + h / 2, 2, 0, 7); g.fill(); }
          g.strokeStyle = "rgba(80,40,10,.14)"; for (let j = 0; j < 4; j++) { g.beginPath(); const y = i * h + 5 + Math.random() * (h - 8); g.moveTo(0, y); g.bezierCurveTo(s / 3, y + 3, s / 2, y - 3, s, y); g.stroke(); } }
      }
      if (kind === "bricks") { const h = s / 8, l = s / 4; for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const x = i * l + (j % 2 ? l / 2 : 0); g.fillStyle = mix(a, b, Math.random()).getStyle(); g.fillRect(x + 1.5, j * h + 1.5, l - 3, h - 3); if (x < 0) g.fillRect(x + s + 1.5, j * h + 1.5, l - 3, h - 3); } g.globalCompositeOperation = "destination-over"; g.globalCompositeOperation = "source-over"; speckle(g, s, 8000, 0.1); }
      if (kind === "marble") { g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * q, j * q, q, q); for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(150,120,95,${0.08 + Math.random() * 0.16})`; g.lineWidth = 0.8 + Math.random() * 1.6; let x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (Math.random() - 0.35) * 46; y += (Math.random() - 0.4) * 46; g.lineTo(x, y); } g.stroke(); } g.strokeStyle = "rgba(120,95,70,.35)"; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.strokeRect(i * q, -2, q, s + 4); g.strokeRect(-2, i * q, s + 4, q); } }
      if (kind === "dots") { const cols = ["#ff7fb6", "#ffffff", "#7fd8ff", "#ffe27a", "#a9e6b0"]; for (let i = 0; i < 170; i++) { const x = Math.random() * s, y = Math.random() * s, r = Math.random() * 3.1; g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = cols[i % 5]; g.beginPath(); g.roundRect(-8, -2.4, 16, 4.8, 2.4); g.fill(); g.restore(); } }
      if (kind === "neon") { g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * q, j * q, q, q); g.strokeStyle = w === "tiefsee" ? "rgba(120,255,225,.3)" : "rgba(120,235,255,.42)"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q, s); g.moveTo(0, i * q); g.lineTo(s, i * q); g.stroke(); } }
    });
    const groundTex = (w, a, b) => paint("ground" + w, 256, (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); speckle(g, s, 3500, w === "wiese" || w === "huepf" || w === "muehltal" || w === "zauber" ? 0.13 : 0.045); });
    // A golf ball: white, with dimples, and a printed line and two dots in the player's colour (so everybody knows theirs and sees it roll).
    // The dimples sit evenly on the ball (a spiral from pole to pole); near the poles the picture is stretched, so they are painted wider there.
    function dimples(g, s, draw) {
      const N = 252, r = 0.092;
      for (let i = 0; i < N; i++) {
        const y = 1 - (i + 0.5) * 2 / N, sin = Math.sqrt(1 - y * y), u = (i * 0.6180339887) % 1, v = Math.acos(y) / Math.PI, rx = Math.min(0.5, r / (TAU * sin)) * s, ry = r / Math.PI * s;
        for (const o of [-1, 0, 1]) { const x = (u + o) * s; if (x + rx < 0 || x - rx > s) continue; g.save(); g.translate(x, v * s); g.scale(rx, ry); draw(g); g.restore(); }
      }
    }
    const disc = (g, stops) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, c] of stops) f.addColorStop(t, c); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); };
    const ballTex = (color) => paint("ball" + color, 512, (g, s) => {
      g.fillStyle = "#fbfbf7"; g.fillRect(0, 0, s, s); g.fillStyle = color; g.fillRect(0, s * 0.462, s, s * 0.076);
      for (const x of [0.25, 0.75]) for (const y of [0.2, 0.8]) { g.beginPath(); g.ellipse(s * x, s * y, s * 0.05, s * 0.06, 0, 0, 7); g.fill(); }
      dimples(g, s, (q) => disc(q, [[0, "rgba(80,95,120,.26)"], [0.62, "rgba(80,95,120,.17)"], [0.86, "rgba(80,95,120,.03)"], [1, "rgba(255,255,255,0)"]]));
    }, false);
    const ballBump = () => { const t = paint("ballBump", 512, (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); dimples(g, s, (q) => disc(q, [[0, "#000"], [0.6, "#444"], [1, "rgba(255,255,255,0)"]])); }, false); t.colorSpace = T.NoColorSpace || ""; return t; };
    const chevron = () => paint("chevron", 128, (g, s) => { g.fillStyle = "#1b1b2a"; g.fillRect(0, 0, s, s); g.fillStyle = "#ffd23f"; for (const y of [0, 64]) { g.beginPath(); g.moveTo(14, y + 52); g.lineTo(64, y + 14); g.lineTo(114, y + 52); g.lineTo(114, y + 30); g.lineTo(64, y - 8); g.lineTo(14, y + 30); g.fill(); } });
    const drafts = () => paint("drafts", 128, (g, s) => { g.strokeStyle = "#fff"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(34, 78); g.lineTo(64, 46); g.lineTo(94, 78); g.stroke(); });
    const swirl = (a) => paint("swirl" + a, 128, (g, s) => { g.translate(s / 2, s / 2); g.fillStyle = a; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill(); g.lineCap = "round"; for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 7; g.beginPath(); for (let i = 0; i < 30; i++) { const r = i * 2.1, w = i * 0.12; g.lineTo(Math.cos(w) * r, Math.sin(w) * r); } g.stroke(); } }, false);

    // ---------- water, lava and sky ----------
    const waves = (kind, a, b) => new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, a: { value: new T.Color(a) }, b: { value: new T.Color(b) }, fc: { value: new T.Color("#fff") }, fn: { value: 30 }, ff: { value: 120 }, hot: { value: kind === "lava" ? 1 : 0 } },
      vertexShader: "varying vec2 w; varying float d; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xz; vec4 m = viewMatrix * p; d = -m.z; gl_Position = projectionMatrix * m; }",
      fragmentShader: `uniform float t,fn,ff,hot; uniform vec3 a,b,fc; varying vec2 w; varying float d;
        vec2 h(vec2 p){ vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
        vec2 sway(vec2 x){ x = abs(fract(x)*2.-1.); return x*x*(6.-4.*x)-1.; } // as good as a cosine, and much cheaper
        float cells(vec2 p){ vec2 i=floor(p), f=fract(p); float m=8., n=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=h(i+g); o=.5+.42*sway(vec2(t*.1114)+o); vec2 r=g+o-f; float q=dot(r,r); if(q<m){n=m;m=q;} else if(q<n) n=q; } return sqrt(n)-sqrt(m); }
        void main(){ if (d > ff) { gl_FragColor = vec4(fc,1.);
          #include <colorspace_fragment>
          return; }
          float e = hot < .5 && d > 45. ? 1. : cells(w*mix(.8,.4,hot)+vec2(t*.05,0.)); float line = 1.-smoothstep(.03,mix(.1,.22,hot),e); float big = .5+.5*sin(w.x*.21+t*.2)*sin(w.y*.17-t*.15);
          vec3 c = mix(b, a, big*.7+.15); c = hot>.5 ? mix(b*.55, a*1.25, line*.9+.12*big) : mix(c, vec3(1.), line*.2*(1.-.6*big)*(1.-smoothstep(12.,45.,d)));
          c = mix(c, fc, smoothstep(fn,ff,d)); gl_FragColor = vec4(c,1.);
          #include <colorspace_fragment>

        }`
    });
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, stars: { value: 0 } },
      vertexShader: "varying vec3 n; void main(){ n = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `uniform vec3 a,b; uniform float stars; varying vec3 n; float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453); }
        void main(){ vec3 d = normalize(n); vec3 c = mix(b, a, smoothstep(-.02,.75,d.y)); if(stars>.5){ vec3 q = d*70., g = floor(q); float s = h(g); vec3 f = fract(q)-.5; c += step(.985,s)*smoothstep(.32,0.,length(f))*(.6+.4*h(g+1.)); c += vec3(.35,.1,.45)*pow(max(0.,1.-abs(d.y*1.4+d.x*.5-.25)),6.)*.5; } gl_FragColor = vec4(c,1.);
          #include <colorspace_fragment>
 }`
    });
    const sky = new T.Mesh(new T.SphereGeometry(300, 24, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = 2; scene.add(sky);

    // a stick between two points
    const yUp = new T.Vector3(0, 1, 0), bone = (p, c, x1, y1, z1, x2, y2, z2, r, r2) => { v1.set(x2 - x1, y2 - y1, z2 - z1); const l = v1.length() || 1e-3; qu.setFromUnitVectors(yUp, v1.multiplyScalar(1 / l)); m4.compose(v2.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), qu, v3.set(r, l + r, r2 || r)); p.put(geos.cyl6, c, m4); };
    // ---------- props (p = pile, x, y, z, s = size) ----------
    const PROPS = {
      dino(p, x, y, z, s) { // a skeleton on a pedestal: tail, ribs, legs, neck and a big skull
        const a = rnd() * 6, B = "#efe6cf", D = "#d8cbae", cs = Math.cos(a), sn = Math.sin(a), q = (u, h, v) => [x + (cs * u - sn * v) * s, y + h * s, z + (sn * u + cs * v) * s], b = (c, A, E, r) => bone(p, c, ...A, ...E, r * s);
        p.add("box", "#4a3322", x, y + 0.16 * s, z, 5.6 * s, 0.32 * s, 2.2 * s, 0, -a); p.add("box", "#d9b25a", x, y + 0.33 * s, z, 5.7 * s, 0.05 * s, 2.3 * s, 0, -a);
        const back = [[-3, 1.35], [-2.3, 1.55], [-1.6, 1.8], [-0.8, 2.05], [0, 2.2], [0.8, 2.3], [1.4, 2.55], [1.8, 3], [2.1, 3.45]]; back.forEach(([u, h], i) => { if (i) b(B, q(back[i - 1][0], back[i - 1][1], 0), q(u, h, 0), 0.05 + i * 0.008); p.add("rock", D, ...q(u, h + 0.09, 0), 0.13 * s, 0.16 * s, 0.09 * s, 0, -a); });
        for (let i = 0; i < 6; i++) { const u = -0.7 + i * 0.32, w = 0.5 - Math.abs(i - 2.5) * 0.05; for (const v of [-1, 1]) { b(B, q(u, 2.1, 0), q(u + 0.05, 1.75, v * w), 0.035); b(B, q(u + 0.05, 1.75, v * w), q(u + 0.1, 1.2, v * w * 0.45), 0.03); } }
        for (const v of [-1, 1]) { b(B, q(-0.7, 1.95, v * 0.25), q(-0.35, 1.25, v * 0.42), 0.09); b(B, q(-0.35, 1.25, v * 0.42), q(-0.8, 0.75, v * 0.42), 0.07); b(B, q(-0.8, 0.75, v * 0.42), q(-0.6, 0.38, v * 0.42), 0.06); p.add("box", D, ...q(-0.45, 0.38, v * 0.42), 0.45 * s, 0.08 * s, 0.24 * s, 0, -a); b(B, q(1.1, 2.1, v * 0.3), q(1.45, 1.75, v * 0.36), 0.04); b(B, q(1.45, 1.75, v * 0.36), q(1.6, 1.95, v * 0.3), 0.03); }
        p.add("box", B, ...q(2.45, 3.62, 0), 0.95 * s, 0.32 * s, 0.42 * s, 0, -a, 0.08); p.add("box", D, ...q(2.5, 3.28, 0), 0.85 * s, 0.12 * s, 0.36 * s, 0, -a, -0.18); for (const v of [-1, 1]) { p.add("ball", "#1d1713", ...q(2.25, 3.68, v * 0.2), 0.09 * s); for (let i = 0; i < 5; i++) p.add("cone6", "#ffffff", ...q(2.55 + i * 0.08, 3.42, v * 0.17), 0.03 * s, -0.13 * s, 0.03 * s); }
      },
      vase(p, x, y, z, s) { const c = ["#c8643c", "#2f6f8f", "#e0c48a", "#7a3b5e"][rnd() * 4 | 0]; p.add("box", "#efe6d6", x, y + 0.45 * s, z, 0.62 * s, 0.9 * s, 0.62 * s, 0, 0, 0, "#ffffff"); p.add("taper", c, x, y + 1.05 * s, z, 0.2 * s, -0.3 * s, 0.2 * s); p.add("ball", c, x, y + 1.32 * s, z, 0.27 * s, 0.26 * s, 0.27 * s); p.add("thin", "#f7e6b8", x, y + 1.34 * s, z, 0.27 * s, 0.27 * s, 0.3 * s, Math.PI / 2); p.add("cyl", c, x, y + 1.62 * s, z, 0.11 * s, 0.22 * s, 0.11 * s); p.add("cyl", c, x, y + 1.74 * s, z, 0.17 * s, 0.05 * s, 0.17 * s); },
      bust(p, x, y, z, s) { const a = rnd() * 6; p.add("cyl", "#8a8078", x, y + 0.5 * s, z, 0.34 * s, 1 * s, 0.34 * s, 0, 0, 0, "#b5aaa0"); p.add("box", "#6e655d", x, y + 1.03 * s, z, 0.82 * s, 0.1 * s, 0.82 * s, 0, a); p.add("dome", "#f2eee6", x, y + 1.08 * s, z, 0.36 * s, 0.34 * s, 0.24 * s, 0, a); p.add("cyl", "#f2eee6", x, y + 1.45 * s, z, 0.1 * s, 0.2 * s, 0.1 * s); p.add("ball", "#f2eee6", x, y + 1.68 * s, z, 0.19 * s, 0.24 * s, 0.21 * s); p.add("rock", "#f2eee6", x + Math.sin(a) * 0.2 * s, y + 1.66 * s, z + Math.cos(a) * 0.2 * s, 0.05 * s); },
      column(p, x, y, z, s) { p.add("box", "#cbb898", x, y + 0.2, z, 1.5, 0.4, 1.5); p.add("cyl", "#efe4cf", x, y + 5.6, z, 0.5, 10.6, 0.5, 0, 0, 0, "#fff8ea"); for (let i = 0; i < 8; i++) p.add("box", "#d9cbb0", x + Math.cos(i * TAU / 8) * 0.48, y + 5.6, z + Math.sin(i * TAU / 8) * 0.48, 0.08, 10.4, 0.1, 0, -i * TAU / 8); p.add("box", "#d9b25a", x, y + 11, z, 1.6, 0.5, 1.6); },
      rope(p, x, y, z) { const a = rnd() * 6; for (const u of [-0.7, 0.7]) { const px = x + Math.cos(a) * u, pz = z + Math.sin(a) * u; p.add("cyl", "#d9b25a", px, y + 0.04, pz, 0.17, 0.08, 0.17); p.add("cyl", "#d9b25a", px, y + 0.45, pz, 0.035, 0.9, 0.035); p.add("ball", "#f0cf7a", px, y + 0.92, pz, 0.07); } for (let i = 0; i < 6; i++) { const f = (k) => { const u = -0.7 + k * 0.7 / 3; return [x + Math.cos(a) * u, y + 0.82 - 0.24 * (1 - (u / 0.7) ** 2), z + Math.sin(a) * u]; }; bone(p, "#a3192c", ...f(i), ...f(i + 1), 0.035); } },
      mummy(p, x, y, z, s) { const a = rnd() * 6; p.add("box", "#c99a3a", x, y + 0.22 * s, z, 0.95 * s, 0.44 * s, 0.7 * s, 0, a); p.add("box", "#2f6f8f", x, y + 1.35 * s, z, 0.72 * s, 1.9 * s, 0.42 * s, 0, a, 0, "#e0b24a"); for (let i = 0; i < 5; i++) p.add("box", i % 2 ? "#f0cf7a" : "#c8283c", x, y + (0.65 + i * 0.27) * s, z, 0.76 * s, 0.08 * s, 0.46 * s, 0, a); p.add("ball", "#e8c26a", x, y + 2.42 * s, z, 0.32 * s, 0.38 * s, 0.26 * s, 0, a); p.add("ball", "#2f6f8f", x, y + 2.5 * s, z, 0.38 * s, 0.4 * s, 0.22 * s, 0, a); },
      pyramid(p, x, y, z, s) { m4.compose(v1.set(x, y + 3.6 * s, z), qu.setFromEuler(eu.set(0, rnd() * 1.5, 0)), v2.set(6.2 * s, 7.6 * s, 6.2 * s)); p.put(new T.ConeGeometry(1, 1, 4), "#c9954f", m4, "#f3d391"); },
      cactus(p, x, y, z, s) { const g = "#3f9a4a", a = rnd() * 6, c = Math.cos(a), d = Math.sin(a); p.add("cyl", g, x, y + 0.75 * s, z, 0.19 * s, 1.5 * s, 0.19 * s, 0, 0, 0, "#6cc266"); p.add("ball", "#6cc266", x, y + 1.5 * s, z, 0.19 * s); for (const [k, h, l] of [[1, 0.65, 0.5], [-1, 0.9, 0.38]]) { bone(p, g, x, y + h * s, z, x + c * k * 0.42 * s, y + h * s, z + d * k * 0.42 * s, 0.11 * s); bone(p, g, x + c * k * 0.42 * s, y + h * s, z + d * k * 0.42 * s, x + c * k * 0.42 * s, y + (h + l) * s, z + d * k * 0.42 * s, 0.11 * s); p.add("ball", "#ff6f91", x + c * k * 0.42 * s, y + (h + l + 0.1) * s, z + d * k * 0.42 * s, 0.07 * s); } },
      obelisk(p, x, y, z, s) { p.add("box", "#b98546", x, y + 0.2 * s, z, 1.1 * s, 0.4 * s, 1.1 * s); m4.compose(v1.set(x, y + 2.2 * s, z), qu.setFromEuler(eu.set(0, Math.PI / 4, 0)), v2.set(0.5 * s, 3.7 * s, 0.5 * s)); p.put(new T.CylinderGeometry(0.72, 1, 1, 4), "#cf9d55", m4, "#eecb8a"); m4.compose(v1.set(x, y + 4.25 * s, z), qu, v2.set(0.37 * s, 0.45 * s, 0.37 * s)); p.put(new T.ConeGeometry(1, 1, 4), "#ffd23f", m4); },
      ruin(p, x, y, z, s) { for (let i = 0; i < 3; i++) { const h = (0.7 + rnd() * 1.6) * s, px = x + (i - 1) * 0.95 * s; p.add("cyl", "#d3a765", px, y + h / 2, z, 0.26 * s, h, 0.26 * s, 0, 0, 0, "#efd19a"); p.add("box", "#c08f4e", px, y + h, z, 0.66 * s, 0.14 * s, 0.66 * s, 0, rnd()); } p.add("cyl", "#d3a765", x + 0.7 * s, y + 0.2 * s, z + 0.9 * s, 0.24 * s, 1.3 * s, 0.24 * s, Math.PI / 2, 0, rnd() * 3); },
      sphinx(p, x, y, z, s) { const a = (rnd() - 0.5) * 1.4, S1 = "#d3a765", S2 = "#efd19a", q = (u, h, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s], b = (c, u, h, v, sx, sy, sz, t) => p.add("box", c, ...q(u, h, v), sx * s, sy * s, sz * s, 0, -a, 0, t); b(S1, -0.6, 0.75, 0, 3.6, 1.1, 1.5, S2); for (const v of [-0.5, 0.5]) b(S1, 1.7, 0.35, v, 1.8, 0.6, 0.45, S2); b(S1, 1.1, 1.5, 0, 0.9, 1.5, 1.1, S2); b("#2fa7a0", 1.15, 2.65, 0, 0.9, 1.15, 1.35); b("#e0b24a", 1.3, 2.65, 0, 0.75, 1.0, 0.8); b("#e0b24a", 1.15, 3.28, 0, 1.0, 0.16, 1.4); for (const v of [-0.2, 0.2]) p.add("ball", "#2a1d12", ...q(1.7, 2.8, v), 0.07 * s); },
      skull(p, x, y, z, s) { p.add("ball", "#f2ead6", x, y + 0.14 * s, z, 0.22 * s, 0.19 * s, 0.3 * s, 0, rnd() * 6); for (const k of [-1, 1]) bone(p, "#e6dabd", x + k * 0.14 * s, y + 0.24 * s, z, x + k * 0.55 * s, y + 0.42 * s, z, 0.045 * s); },
      tree(p, x, y, z, s) { const g = ["#3f9a3d", "#56b04a", "#2f8a45"][rnd() * 3 | 0]; p.add("cyl6", "#7a5132", x, y + 0.55 * s, z, 0.13 * s, 1.1 * s, 0.13 * s); for (const [a, b, c, r] of [[0, 1.55, 0, 0.72], [0.42, 1.2, 0.2, 0.5], [-0.38, 1.25, -0.2, 0.52], [0.05, 1.15, 0.45, 0.46]]) p.add("blob", g, x + a * s, y + b * s, z + c * s, r * s, r * 0.92 * s, r * s, 0, rnd() * 6, 0, "#8fd46a"); },
      bush(p, x, y, z, s) { for (let i = 0; i < 3; i++) p.add("blob", "#3f9a3d", x + (i - 1) * 0.34 * s, y + 0.2 * s, z + (rnd() - 0.5) * 0.3, 0.36 * s, 0.32 * s, 0.36 * s, 0, rnd() * 6, 0, "#79c95a"); },
      flower(p, x, y, z, s) { const c = ["#ff6f91", "#ffd23f", "#ffffff", "#b388ff", "#ff8a3d"][rnd() * 5 | 0], h = 0.22 + rnd() * 0.16; p.add("cyl6", "#3f8f3a", x, y + h / 2, z, 0.014, h, 0.014); for (let i = 0; i < 5; i++) p.add("rock", c, x + Math.cos(i * TAU / 5) * 0.055, y + h, z + Math.sin(i * TAU / 5) * 0.055, 0.042, 0.022, 0.042); p.add("rock", "#ffb300", x, y + h + 0.015, z, 0.032); },
      hay(p, x, y, z, s) { p.add("cyl", "#d9a940", x, y + 0.42 * s, z, 0.42 * s, 0.75 * s, 0.42 * s, Math.PI / 2, 0, rnd() * 3, "#f0cc6a"); },
      fence(p, x, y, z) { const a = rnd() * 6; for (let i = -2; i <= 2; i++) p.add("box", "#f4ead8", x + Math.cos(a) * i * 0.5, y + 0.3, z + Math.sin(a) * i * 0.5, 0.09, 0.6, 0.09, 0, -a); for (const h of [0.22, 0.45]) p.add("box", "#f4ead8", x, y + h, z, 2.2, 0.07, 0.05, 0, -a); },
      rock(p, x, y, z, s) { p.add("rock", "#8b8f98", x, y + 0.16 * s, z, 0.42 * s, 0.32 * s, 0.36 * s, rnd(), rnd() * 6, 0, "#b9bdc6"); },
      palm(p, x, y, z, s) { p.add("cyl", "#e9d29a", x, y - 0.1, z, 1.5 * s, 0.35, 1.3 * s, 0, 0, 0, "#f8e6b8"); const lean = rnd() * 6; let px = x, pz = z; for (let i = 0; i < 7; i++) { const h = i * 0.34 * s; px = x + Math.cos(lean) * i * i * 0.018 * s; pz = z + Math.sin(lean) * i * i * 0.018 * s; p.add("cyl6", i % 2 ? "#a5733f" : "#b98549", px, y + 0.2 + h, pz, (0.13 - i * 0.008) * s, 0.36 * s, (0.13 - i * 0.008) * s); }
        const top = y + 0.2 + 2.2 * s; for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + lean; for (let j = 0; j < 4; j++) { const r = (0.28 + j * 0.32) * s; p.add("rock", j % 2 ? "#3aa64c" : "#2f9444", px + Math.cos(a) * r, top + (0.16 - j * j * 0.07) * s, pz + Math.sin(a) * r, 0.26 * s, 0.045 * s, (0.17 - j * 0.02) * s, 0, -a, -0.2 - j * 0.22); } } for (let i = 0; i < 3; i++) p.add("ball", "#6b4423", px + Math.cos(i * 2) * 0.14 * s, top - 0.08 * s, pz + Math.sin(i * 2) * 0.14 * s, 0.1 * s); },
      barrel(p, x, y, z, s) { p.add("cyl", "#8f5a2d", x, y + 0.28 * s, z, 0.24 * s, 0.6 * s, 0.24 * s); for (const h of [0.1, 0.46]) p.add("cyl", "#4a4a52", x, y + h * s, z, 0.25 * s, 0.05 * s, 0.25 * s); },
      isle(p, x, y, z, s) { p.add("cyl", "#e9d29a", x, y - 0.1, z, 1.1 * s, 0.4, 0.9 * s, 0, rnd() * 3, 0, "#f8e6b8"); if (rnd() < 0.5) PROPS.barrel(p, x + 0.3, y + 0.1, z, 1); else { p.add("box", "#9a5f2c", x, y + 0.28, z, 0.6, 0.34, 0.4, 0, 0.6); p.add("cyl", "#b87333", x, y + 0.45, z, 0.2, 0.6, 0.2, 0, 0.6, Math.PI / 2); p.add("box", "#ffd23f", x + 0.12, y + 0.36, z + 0.17, 0.12, 0.14, 0.12, 0, 0.6); } p.add("rock", "#8b8f98", x - 0.7 * s, y + 0.05, z + 0.3, 0.35 * s); },
      ship(p, x, y, z, s) { const a = rnd() * 6, put = (g, c, u, h, v, sx, sy, sz, rx, ry, rz) => p.add(g, c, x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s, sx * s, sy * s, sz * s, rx || 0, -a + (ry || 0), rz || 0);
        put("box", "#7a4526", 0, 0.45, 0, 3.4, 0.9, 1.3); put("box", "#8f5a2d", -1.5, 1.1, 0, 0.9, 0.7, 1.4); put("cone6", "#7a4526", 2.05, 0.45, 0, 0.62, 1.2, 0.62, 0, 0, -Math.PI / 2); for (const u of [-0.7, 0.8]) { put("cyl6", "#5b3418", u, 2.1, 0, 0.07, 3, 0.07); put("box", "#f7f3e8", u + 0.12, 2.6, 0, 0.08, 1.4, 1.9); } put("box", "#1b1b22", 0.8, 3.75, 0.3, 0.04, 0.4, 0.6); },
      pine(p, x, y, z, s) { p.add("cyl6", "#6b4a32", x, y + 0.25 * s, z, 0.11 * s, 0.5 * s, 0.11 * s); for (let i = 0; i < 3; i++) { p.add("cone6", "#2f6f5b", x, y + (0.85 + i * 0.55) * s, z, (0.78 - i * 0.2) * s, 0.9 * s, (0.78 - i * 0.2) * s, 0, i, 0); p.add("cone6", "#ffffff", x, y + (1.03 + i * 0.55) * s, z, (0.5 - i * 0.13) * s, 0.58 * s, (0.5 - i * 0.13) * s, 0, i, 0); } },
      snowman(p, x, y, z, s) { const a = rnd() * 6; p.add("ball", "#ffffff", x, y + 0.38 * s, z, 0.45 * s); p.add("ball", "#ffffff", x, y + 0.98 * s, z, 0.32 * s); p.add("ball", "#ffffff", x, y + 1.42 * s, z, 0.23 * s); p.add("cone6", "#ff8a1f", x + Math.cos(a) * 0.3 * s, y + 1.42 * s, z + Math.sin(a) * 0.3 * s, 0.05 * s, 0.26 * s, 0.05 * s, 0, -a, -Math.PI / 2); p.add("ring", "#e0393e", x, y + 1.22 * s, z, 0.23 * s, 0.23 * s, 0.4 * s, Math.PI / 2); p.add("cyl", "#22222c", x, y + 1.66 * s, z, 0.27 * s, 0.05 * s, 0.27 * s); p.add("cyl", "#22222c", x, y + 1.8 * s, z, 0.17 * s, 0.3 * s, 0.17 * s); for (const e of [-0.35, 0.35]) p.add("ball", "#22222c", x + Math.cos(a + e) * 0.21 * s, y + 1.5 * s, z + Math.sin(a + e) * 0.21 * s, 0.03 * s); },
      igloo(p, x, y, z, s) { p.add("dome", "#dbeafa", x, y, z, 1.1 * s, 0.95 * s, 1.1 * s, 0, 0, 0, "#ffffff"); const a = rnd() * 6; p.add("cyl", "#cfe2f6", x + Math.cos(a) * 1.05 * s, y + 0.12 * s, z + Math.sin(a) * 1.05 * s, 0.42 * s, 0.8 * s, 0.42 * s, 0, -a, Math.PI / 2); p.add("cyl", "#33507a", x + Math.cos(a) * 1.46 * s, y + 0.12 * s, z + Math.sin(a) * 1.46 * s, 0.3 * s, 0.04, 0.3 * s, 0, -a, Math.PI / 2); },
      ice(p, x, y, z, s) { for (let i = 0; i < 4; i++) p.add("cone6", "#8fd3f5", x + (rnd() - 0.5) * 0.7 * s, y + 0.35 * s, z + (rnd() - 0.5) * 0.7 * s, 0.17 * s, (0.7 + rnd() * 0.8) * s, 0.17 * s, (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4, "#ffffff"); },
      drift(p, x, y, z, s) { p.add("dome", "#eef5fd", x, y - 0.05, z, 0.9 * s, 0.32 * s, 0.7 * s, 0, rnd() * 6, 0, "#ffffff"); },
      tower(p, x, y, z, s) { p.add("cyl", "#5a5563", x, y + 1.6 * s, z, 0.75 * s, 3.4 * s, 0.75 * s, 0, 0, 0, "#7d7788"); p.add("cyl", "#6e6879", x, y + 3.4 * s, z, 0.92 * s, 0.4 * s, 0.92 * s); for (let i = 0; i < 8; i++) p.add("box", "#6e6879", x + Math.cos(i * TAU / 8) * 0.8 * s, y + 3.75 * s, z + Math.sin(i * TAU / 8) * 0.8 * s, 0.26 * s, 0.34 * s, 0.26 * s, 0, -i * TAU / 8); p.add("cone", "#a3282c", x, y + 4.4 * s, z, 0.75 * s, 1.5 * s, 0.75 * s); for (let i = 0; i < 3; i++) p.add("box", "#ffcf6b", x + Math.cos(i * 2.1) * 0.74 * s, y + (1.4 + i * 0.6) * s, z + Math.sin(i * 2.1) * 0.74 * s, 0.1 * s, 0.34 * s, 0.2 * s, 0, -i * 2.1); },
      crag(p, x, y, z, s) { p.add("rock", "#3a2a30", x, y + 0.3 * s, z, 0.9 * s, (0.9 + rnd()) * s, 0.8 * s, rnd() * 0.4, rnd() * 6, 0, "#6a4a48"); },
      torch(p, x, y, z, s, glow) { p.add("cyl6", "#3d2a22", x, y + 0.6 * s, z, 0.06 * s, 1.6 * s, 0.06 * s); p.add("cyl6", "#4c4754", x, y + 1.42 * s, z, 0.13 * s, 0.14 * s, 0.13 * s); glow.add("cone6", "#ff8a1f", x, y + 1.68 * s, z, 0.13 * s, 0.42 * s, 0.13 * s, 0, 0, 0, "#ffe27a"); },
      planet(p, x, y, z, s) { const c = ["#ff8a5c", "#5cc8ff", "#b388ff", "#7fe0a8", "#ffd23f"][rnd() * 5 | 0], r = 1.4 + rnd() * 2.6; y += -3 + rnd() * 9; p.add("ball", c, x, y, z, r, r, r, 0.4, 0, 0.3, mix(c, "#fff", 0.5).getStyle()); if (rnd() < 0.55) p.add("thin", "#ffe9c9", x, y, z, r * 1.7, r * 1.7, r * 0.5, 1.25, 0.3, 0); },
      meteor(p, x, y, z, s) { p.add("rock", "#5a4f86", x, y + rnd() * 3 - 1, z, (0.25 + rnd() * 0.5) * s, (0.25 + rnd() * 0.4) * s, (0.25 + rnd() * 0.5) * s, rnd() * 6, rnd() * 6, 0, "#8d80c9"); },
      rocket(p, x, y, z, s) { p.add("cyl", "#e9e6ff", x, y + 1.3 * s, z, 0.34 * s, 1.7 * s, 0.34 * s); p.add("cone", "#ff4fd8", x, y + 2.5 * s, z, 0.34 * s, 0.75 * s, 0.34 * s); p.add("ball", "#58f0ff", x, y + 1.65 * s, z, 0.36 * s, 0.17 * s, 0.36 * s); for (let i = 0; i < 3; i++) p.add("box", "#ff4fd8", x + Math.cos(i * TAU / 3) * 0.42 * s, y + 0.6 * s, z + Math.sin(i * TAU / 3) * 0.42 * s, 0.4 * s, 0.6 * s, 0.07 * s, 0, -i * TAU / 3); },
      crystal(p, x, y, z, s, glow) { for (let i = 0; i < 3; i++) glow.add("cone6", ["#58f0ff", "#ff4fd8", "#9d7bff"][i], x + (rnd() - 0.5) * 0.6, y + 0.2 + i * 0.12, z + (rnd() - 0.5) * 0.6, 0.12 * s, (0.6 + rnd() * 0.5) * s, 0.12 * s, (rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6); p.add("rock", "#463a8c", x, y - 0.1, z, 0.55 * s, 0.25 * s, 0.55 * s); },
      lolly(p, x, y, z, s) { const c = ["#ff5fa2", "#5cc8ff", "#ffd23f", "#8fdc6a"][rnd() * 4 | 0], a = rnd() * 3; p.add("cyl6", "#ffffff", x, y + 0.9 * s, z, 0.055 * s, 1.8 * s, 0.055 * s); p.add("disc", c, x, y + 2.1 * s, z, 0.6 * s, 0.2 * s, 0.6 * s, Math.PI / 2, 0, a); for (const r of [0.16, 0.34, 0.52]) p.add("thin", "#ffffff", x, y + 2.1 * s, z, r * s, r * s, 1.5 * s, 0, -a, 0); },
      cane(p, x, y, z, s) { const a = rnd() * 6; for (let i = 0; i < 15; i++) { let u = 0, h = i * 0.16; if (i > 8) { const w = (i - 8) / 6 * Math.PI; u = 0.32 * (1 - Math.cos(w)); h = 8 * 0.16 + 0.32 * Math.sin(w); } p.add("blob", i % 2 ? "#e0393e" : "#ffffff", x + Math.cos(a) * u * s, y + (0.1 + h) * s, z + Math.sin(a) * u * s, 0.115 * s, 0.13 * s, 0.115 * s); } },
      donut(p, x, y, z, s) { const a = rnd() * 6, t = 1.1 + rnd() * 0.3; p.add("donut", "#d99a52", x, y + 0.6 * s, z, 0.55 * s, 0.55 * s, 0.55 * s, 0, a, 0); p.add("donut", ["#ff8ac0", "#7a4526", "#ffffff"][rnd() * 3 | 0], x + Math.sin(a) * 0.06 * s, y + 0.6 * s, z + Math.cos(a) * 0.06 * s, 0.55 * s, 0.55 * s, 0.5 * s, 0, a, 0); },
      gum(p, x, y, z, s) { p.add("dome", ["#ff5fa2", "#48c9b0", "#ffb02e", "#9d7bff", "#8fdc6a"][rnd() * 5 | 0], x, y, z, 0.42 * s, 0.6 * s, 0.42 * s); },
      cupcake(p, x, y, z, s) { p.add("taper", "#c98a4a", x, y + 0.4 * s, z, -0.7 * s, 0.8 * s, 0.7 * s, Math.PI); for (let i = 0; i < 3; i++) p.add("ball", "#ffd3e8", x, y + (0.92 + i * 0.27) * s, z, (0.72 - i * 0.2) * s, 0.25 * s, (0.72 - i * 0.2) * s); p.add("ball", "#e0393e", x, y + 1.75 * s, z, 0.14 * s); },
      // --- deep sea
      octopus(p, x, y, z, s, glow) { const c = ["#8a4fe0", "#e0508a", "#3f8be0"][rnd() * 3 | 0], hi = mix(c, "#fff", 0.35).getStyle(), a = rnd() * 6, q = (u, h, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s]; p.add("ball", c, ...q(0, 2.3, 0), 1.25 * s, 1.5 * s, 1.2 * s, 0, -a, 0, hi); p.add("ball", c, ...q(0.1, 1.15, 0), 0.95 * s, 0.75 * s, 0.95 * s);
        for (const v of [-1, 1]) { p.add("ball", "#ffffff", ...q(0.95, 1.85, v * 0.5), 0.34 * s, 0.4 * s, 0.34 * s); p.add("ball", "#14142a", ...q(1.2, 1.85, v * 0.48), 0.17 * s, 0.22 * s, 0.17 * s); }
        for (let i = 0; i < 8; i++) { const w = a + i * TAU / 8 + 0.2; let px = x + Math.cos(w) * 0.6 * s, pz = z + Math.sin(w) * 0.6 * s, py = y + 0.8 * s; for (let j = 1; j <= 7; j++) { const r = (0.6 + j * 0.3) * s, w2 = w + Math.sin(j * 0.9 + i) * 0.18, h = y + (j < 4 ? 0.8 - j * 0.2 : 0.2 + (j - 4) ** 2 * 0.13) * s, nx = x + Math.cos(w2) * r, nz = z + Math.sin(w2) * r; bone(p, j % 2 ? c : hi, px, py, pz, nx, h, nz, (0.27 - j * 0.028) * s); px = nx; pz = nz; py = h; } } },
      jaw(p, x, y, z, s) { const a = rnd() * 3, f = (w, r) => [x + Math.cos(a) * Math.cos(w) * r * s, y + (0.1 + Math.sin(w) * r * 1.15) * s, z + Math.sin(a) * Math.cos(w) * r * s]; for (let i = 0; i < 14; i++) bone(p, "#e9e0c8", ...f(i / 14 * Math.PI, 1.9), ...f((i + 1) / 14 * Math.PI, 1.9), 0.2 * s); for (let i = 1; i < 14; i++) { const w = i / 14 * Math.PI, A = f(w, 1.72), B = f(w, 1.25); v1.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const l = v1.length(); qu.setFromUnitVectors(yUp, v1.multiplyScalar(1 / l)); m4.compose(v2.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), qu, v3.set(0.13 * s, l, 0.09 * s)); p.put(geos.cone6, "#ffffff", m4); } },
      wreck(p, x, y, z, s) { const a = rnd() * 6, put = (g, c, u, h, v, sx, sy, sz, rz) => p.add(g, c, x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s, sx * s, sy * s, sz * s, 0, -a, rz || 0); put("box", "#4f3a34", 0, 0.75, 0, 4.2, 1.3, 1.6, 0.16); put("box", "#6b4d3f", -1.8, 1.35, 0, 1.2, 0.9, 1.7, 0.16); put("cone6", "#4f3a34", 2.5, 1.15, 0, 0.75, 1.5, 0.75, -1.4); for (const u of [-0.6, 1]) { put("cyl6", "#3d2b26", u, 2.6, 0, 0.09, 3.4, 0.09, 0.28); put("box", "#7a8a96", u - 0.35, 2.9, 0, 0.05, 1.1, 1.5, 0.28); } for (let i = 0; i < 6; i++) put("ball", ["#48c9b0", "#ff5fb0", "#ffe066"][i % 3], -1.8 + i * 0.7, 1.4 + i * 0.1, 0.75, 0.16, 0.12, 0.16); },
      kelp(p, x, y, z, s) { const c = ["#2fae7a", "#4fc06a", "#1f8f8a"][rnd() * 3 | 0], a = rnd() * 6; for (let k = 0; k < 3; k++) { const bx = x + (k - 1) * 0.28 * s, bz = z + (rnd() - 0.5) * 0.4 * s, n = 6 + (rnd() * 4 | 0); for (let i = 0; i < n; i++) p.add("rock", i % 2 ? c : "#7fe0a0", bx + Math.sin(i * 0.8 + a + k) * 0.16 * s, y + (0.22 + i * 0.42) * s, bz + Math.cos(i * 0.7 + a) * 0.1 * s, 0.13 * s, 0.3 * s, 0.05 * s, 0, i + a, Math.cos(i * 0.8 + a + k) * 0.3); } },
      coral(p, x, y, z, s) { const c = ["#ff5f8f", "#ff9a3d", "#b06bff", "#ffd84f", "#ff6fd0"][rnd() * 5 | 0], hi = mix(c, "#fff", 0.45).getStyle(); if (rnd() < 0.4) { const a = rnd() * 6; for (let i = -4; i <= 4; i++) { const w = i * 0.2; bone(p, i % 2 ? c : hi, x, y, z, x + Math.sin(w) * Math.cos(a) * 0.95 * s, y + Math.cos(w) * 1.05 * s, z + Math.sin(w) * Math.sin(a) * 0.95 * s, 0.05 * s); } return; } for (let i = 0; i < 5; i++) { const w = i * TAU / 5 + rnd(), r = (0.22 + rnd() * 0.25) * s, h = (0.5 + rnd() * 0.55) * s, ex = x + Math.cos(w) * r, ez = z + Math.sin(w) * r; bone(p, c, x, y, z, ex, y + h * 0.6, ez, 0.08 * s); bone(p, c, ex, y + h * 0.6, ez, ex + Math.cos(w) * 0.08 * s, y + h, ez + Math.sin(w) * 0.08 * s, 0.065 * s); p.add("blob", hi, ex + Math.cos(w) * 0.08 * s, y + h, ez + Math.sin(w) * 0.08 * s, 0.095 * s); } },
      anemone(p, x, y, z, s, glow) { const c = ["#ff6fc8", "#6ff0ff", "#b98cff", "#8dffb0"][rnd() * 4 | 0]; p.add("dome", "#5a3f9a", x, y, z, 0.3 * s, 0.22 * s, 0.3 * s); for (let i = 0; i < 9; i++) { const w = i * TAU / 9, k = i % 2 ? 0.24 : 0.12; glow.add("blob", c, x + Math.cos(w) * k * s, y + (0.32 + (i % 2) * 0.05) * s, z + Math.sin(w) * k * s, 0.045 * s, 0.17 * s, 0.045 * s, Math.sin(w) * 0.4, 0, -Math.cos(w) * 0.4); } },
      jelly(p, x, y, z, s, glow) { const c = ["#ff9ae0", "#8fe8ff", "#c0a0ff"][rnd() * 3 | 0], h = y + 1.8 + rnd() * 4; glow.add("dome", c, x, h, z, 0.5 * s, 0.45 * s, 0.5 * s, 0, 0, 0, "#ffffff"); for (let i = 0; i < 6; i++) { const w = i * TAU / 6; for (let j = 0; j < 4; j++) glow.add("rock", mix(c, "#1a5fa8", j * 0.2).getStyle(), x + (Math.cos(w) * 0.3 + Math.sin(j + i) * 0.05) * s, h - (0.12 + j * 0.24) * s, z + Math.sin(w) * 0.3 * s, 0.03 * s, 0.14 * s, 0.03 * s); } },
      clam(p, x, y, z, s, glow) { const a = rnd() * 6; p.add("dome", "#c98ad8", x, y + 0.24 * s, z, 0.6 * s, -0.24 * s, 0.5 * s, 0, a); p.add("dome", "#e3a8ec", x - Math.sin(a) * 0.32 * s, y + 0.5 * s, z - Math.cos(a) * 0.32 * s, 0.6 * s, 0.26 * s, 0.5 * s, -0.8, a, 0, "#ffe6ff"); glow.add("ball", "#fff6e8", x, y + 0.34 * s, z, 0.15 * s); },
      fishes(p, x, y, z, s) { const c = ["#ffd23f", "#ff7a4f", "#5fe0ff"][rnd() * 3 | 0], a = rnd() * 6, h = y + 1.2 + rnd() * 3; for (let i = 0; i < 7; i++) { const u = (rnd() - 0.5) * 1.8, v = (rnd() - 0.5) * 1.2, k = (rnd() - 0.5) * 0.9, px = x + Math.cos(a) * u - Math.sin(a) * v, pz = z + Math.sin(a) * u + Math.cos(a) * v; p.add("blob", c, px, h + k, pz, 0.17 * s, 0.1 * s, 0.05 * s, 0, -a); p.add("cone6", "#ffffff", px - Math.cos(a) * 0.2 * s, h + k, pz - Math.sin(a) * 0.2 * s, 0.09 * s, 0.12 * s, 0.03 * s, 0, -a, -Math.PI / 2); } },
      reef(p, x, y, z, s) { p.add("rock", "#2b4f8a", x, y + 0.3 * s, z, 0.8 * s, (0.6 + rnd()) * s, 0.7 * s, rnd() * 0.4, rnd() * 6, 0, "#4a86c0"); for (let i = 0; i < 3; i++) p.add("ball", ["#ff5fb0", "#ffe066", "#48e0b8"][i], x + (rnd() - 0.5) * 0.9 * s, y + 0.5 * s, z + (rnd() - 0.5) * 0.9 * s, 0.1 * s); },
      // --- Olympus
      temple(p, x, y, z, s) { const a = rnd() * 6, q = (u, h, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s], b = (c, u, h, v, sx, sy, sz, t) => p.add("box", c, ...q(u, h, v), sx * s, sy * s, sz * s, 0, -a, 0, t); b("#d9dfeb", 0, 0.2, 0, 5.2, 0.5, 3.6, "#ffffff"); b("#e6eaf2", 0, 0.55, 0, 4.7, 0.25, 3.2); for (let i = 0; i < 5; i++) for (const v of [-1.25, 1.25]) { p.add("cyl", "#e4e8f0", ...q(-1.9 + i * 0.95, 1.95, v), 0.22 * s, 2.6 * s, 0.22 * s, 0, 0, 0, "#ffffff"); b("#ffffff", -1.9 + i * 0.95, 3.2, v, 0.6, 0.14, 0.6); } b("#c9d2e6", 0, 1.9, 0, 2.6, 2.4, 1.6); b("#ffffff", 0, 3.45, 0, 4.9, 0.4, 3.3); b("#3a78cf", 0, 3.45, 0, 4.95, 0.16, 3.36);
        m4.compose(v1.set(...q(0, 4.15, 0)), qu.setFromEuler(eu.set(0, -a, 0)), v2.set(4.9 * s, 1.05 * s, 3.3 * s)); const g = new T.CylinderGeometry(0.02, 0.707, 1, 4); g.rotateY(Math.PI / 4); p.put(g, "#e9b7a0", m4, "#d98a6a"); p.add("ball", "#ffcf4a", ...q(0, 4.75, 0), 0.2 * s); },
      islet(p, x, y, z, s) { const h = y + 1 + rnd() * 5; p.add("cone6", "#8f9ab4", x, h - 0.9 * s, z, 1.5 * s, -1.9 * s, 1.4 * s, 0, rnd() * 6, 0, "#c3cbdb"); p.add("cyl", "#5bb070", x, h + 0.05 * s, z, 1.5 * s, 0.22 * s, 1.4 * s, 0, 0, 0, "#7fce86"); PROPS.cypress(p, x + 0.5 * s, h + 0.1 * s, z, 0.7 * s); PROPS.pillar(p, x - 0.5 * s, h + 0.1 * s, z + 0.2 * s, 0.6 * s); },
      godhead(p, x, y, z, s) { const a = rnd() * 6, W = "#eef1f7", q = (u, h, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s]; p.add("box", "#d3d9e6", x, y + 0.5 * s, z, 1.5 * s, 1 * s, 1.5 * s, 0, -a, 0, "#ffffff"); p.add("box", "#3a78cf", x, y + 0.86 * s, z, 1.56 * s, 0.14 * s, 1.56 * s, 0, -a); p.add("dome", W, ...q(0, 1, 0), 0.6 * s, 0.75 * s, 0.85 * s, 0, -a); p.add("ball", W, ...q(0, 2.2, 0), 0.5 * s, 0.6 * s, 0.48 * s); for (let i = 0; i < 7; i++) p.add("blob", "#dfe4ee", ...q(0.34 + (i % 2) * 0.08, 1.75 - (i % 3) * 0.16, (i - 3) * 0.12), 0.17 * s); for (const v of [-1, 1]) p.add("ball", "#8f9ab4", ...q(0.44, 2.3, v * 0.18), 0.06 * s); p.add("rock", W, ...q(0.52, 2.15, 0), 0.1 * s); p.add("thin", "#e8b52e", ...q(0, 2.5, 0), 0.5 * s, 0.5 * s, 0.9 * s, Math.PI / 2); },
      pillar(p, x, y, z, s) { const h = (1 + rnd() * 2.4) * s; p.add("box", "#d9dfeb", x, y + 0.1 * s, z, 0.8 * s, 0.3 * s, 0.8 * s); p.add("cyl", "#dfe4ee", x, y + h / 2, z, 0.26 * s, h, 0.26 * s, 0, 0, 0, "#ffffff"); if (rnd() < 0.6) { p.add("box", "#ffffff", x, y + h, z, 0.72 * s, 0.16 * s, 0.72 * s); p.add("box", "#3a78cf", x, y + h - 0.12 * s, z, 0.6 * s, 0.08 * s, 0.6 * s); } else p.add("rock", "#ffffff", x, y + h, z, 0.25 * s, 0.14 * s, 0.25 * s); },
      cypress(p, x, y, z, s) { const c = ["#3f8a4f", "#5a9e48", "#c9b445"][rnd() * 5 | 0] || "#3f8a4f"; p.add("cyl6", "#7a5a3f", x, y + 0.15 * s, z, 0.08 * s, 0.5 * s, 0.08 * s); p.add("ball", c, x, y + 1.35 * s, z, 0.36 * s, 1.2 * s, 0.36 * s, 0, 0, 0, mix(c, "#fff", 0.25).getStyle()); },
      amphora(p, x, y, z, s) { const c = ["#d9743c", "#3a78cf", "#e8b52e"][rnd() * 3 | 0]; p.add("box", "#ffffff", x, y + 0.2 * s, z, 0.55 * s, 0.4 * s, 0.55 * s); p.add("ball", c, x, y + 0.82 * s, z, 0.27 * s, 0.38 * s, 0.27 * s); p.add("cyl", c, x, y + 1.24 * s, z, 0.09 * s, 0.24 * s, 0.09 * s); p.add("cyl", "#2a2a38", x, y + 0.84 * s, z, 0.275 * s, 0.08 * s, 0.275 * s); p.add("cyl", c, x, y + 1.36 * s, z, 0.15 * s, 0.05 * s, 0.15 * s); for (const k of [-1, 1]) p.add("thin", c, x + k * 0.19 * s, y + 1.12 * s, z, 0.13 * s); },
      halo(p, x, y, z, s, glow) { const h = y + 2.4 + rnd() * 2, a = rnd() * 3; p.add("ring", "#e8b52e", x, h, z, 0.95 * s, 0.95 * s, 0.7 * s, 0, a, 0, "#ffe9a0"); for (let i = 0; i < 3; i++) glow.add("blob", "#ffffff", x + (i - 1) * 0.7 * s, h - 1.25 * s, z, 0.6 * s, 0.34 * s, 0.5 * s); },
      puff(p, x, y, z, s, glow) { for (let i = 0; i < 4; i++) glow.add("blob", i % 2 ? "#ffffff" : "#f0f4ff", x + (i - 1.5) * 0.75 * s, y + (0.1 + (i % 2) * 0.28) * s, z + (rnd() - 0.5) * 0.8 * s, (0.7 + rnd() * 0.4) * s, 0.45 * s, (0.6 + rnd() * 0.3) * s); },
      // --- bouncy castle
      bouncy(p, x, y, z, s) { const a = rnd() * 6, q = (u, h, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, y + h * s, z + (Math.sin(a) * u + Math.cos(a) * v) * s], C4 = ["#ff4f9a", "#3f8bff", "#ffd23f", "#7ddc4a"]; p.add("box", "#7b4bd0", ...q(0, 0.35, 0), 4.6 * s, 0.7 * s, 4 * s, 0, -a, 0, "#9a6ff0"); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { p.add("cyl", C4[i], ...q(u * 2, 1.6, v * 1.7), 0.55 * s, 3.2 * s, 0.55 * s); for (const h of [0.9, 1.9, 2.9]) p.add("ring", "#ffffff", ...q(u * 2, h, v * 1.7), 0.5 * s, 0.5 * s, 0.6 * s, Math.PI / 2); p.add("cone", C4[(i + 1) % 4], ...q(u * 2, 3.85, v * 1.7), 0.68 * s, 1.3 * s, 0.68 * s); p.add("ball", "#ffffff", ...q(u * 2, 4.55, v * 1.7), 0.13 * s); }); for (let i = 0; i < 6; i++) p.add("cyl", C4[i % 4], ...q(-1.4 + i * 0.56, 1.35, -1.7), 0.3 * s, 1.5 * s, 0.3 * s); for (const v of [-1.7, 1.7]) p.add("cyl", v < 0 ? "#ffd23f" : "#ff4f9a", ...q(0, v < 0 ? 2.15 : 0.85, v), 0.27 * s, 3.4 * s, 0.27 * s, 0, -a, Math.PI / 2); },
      arch(p, x, y, z, s) { const a = rnd() * 3, C4 = ["#ff4f9a", "#ffd23f", "#3f8bff", "#7ddc4a", "#7b4bd0"]; for (let i = 0; i <= 12; i++) { const w = i / 12 * Math.PI; p.add("ball", C4[i % 5], x + Math.cos(a) * Math.cos(w) * 1.6 * s, y + (0.3 + Math.sin(w) * 1.9) * s, z + Math.sin(a) * Math.cos(w) * 1.6 * s, 0.33 * s); } },
      dancer(p, x, y, z, s) { const c = ["#ff4f9a", "#ff8a1f", "#3f8bff", "#7ddc4a"][rnd() * 4 | 0], a = rnd() * 6; let px = x, pz = z; p.add("cyl", "#3a3a48", x, y + 0.12 * s, z, 0.34 * s, 0.24 * s, 0.34 * s); for (let i = 0; i < 8; i++) { px = x + Math.sin(i * 0.7 + a) * 0.2 * i * 0.3 * s; pz = z + Math.cos(i * 0.5 + a) * 0.06 * i * s; p.add("cyl", c, px, y + (0.4 + i * 0.32) * s, pz, 0.2 * s, 0.38 * s, 0.2 * s, 0, 0, Math.cos(i * 0.7 + a) * 0.2); if (i === 5) for (const k of [-1, 1]) for (let j = 1; j < 5; j++) p.add("blob", c, px + k * j * 0.2 * s, y + (2 + Math.sin(j * 0.8 + a) * 0.22 + j * 0.05) * s, pz, 0.1 * s); } p.add("ball", c, px, y + 2.9 * s, pz, 0.26 * s); for (const k of [-1, 1]) p.add("ball", "#ffffff", px + k * 0.1 * s, y + 2.96 * s, pz + 0.2 * s, 0.07 * s); for (let i = 0; i < 4; i++) p.add("cone6", "#ffd23f", px + (i - 1.5) * 0.1 * s, y + 3.22 * s, pz, 0.05 * s, 0.26 * s, 0.05 * s, 0, 0, (1.5 - i) * 0.25); },
      balloons(p, x, y, z, s) { const C5 = ["#ff4f9a", "#ffd23f", "#3f8bff", "#7ddc4a", "#ff8a1f"], h = 1.9 * s; for (let i = 0; i < 5; i++) { const w = i * TAU / 5 + 0.3, r = i ? 0.36 * s : 0, bx = x + Math.cos(w) * r, bz = z + Math.sin(w) * r, by = y + h + (i % 2) * 0.32 * s; bone(p, "#ffffff", x, y, z, bx, by - 0.25 * s, bz, 0.008); p.add("ball", C5[i], bx, by, bz, 0.24 * s, 0.3 * s, 0.24 * s); p.add("rock", "#ffffff", bx + 0.09 * s, by + 0.12 * s, bz + 0.17 * s, 0.035 * s); } },
      beach(p, x, y, z, s) { const C3 = ["#ff4f9a", "#3f8bff", "#ffd23f"][rnd() * 3 | 0], r = 0.42 * s, a = rnd() * 3; p.add("ball", "#ffffff", x, y + r, z, r); for (let i = 0; i < 3; i++) p.add("ball", C3, x, y + r, z, r * 1.012, r * 1.012, r * 0.3, 0, a + i * Math.PI / 3, 0); },
      hoops(p, x, y, z, s) { ["#ff4f9a", "#ffd23f", "#3f8bff", "#7ddc4a"].forEach((c, i) => p.add("donut", c, x, y + (0.18 + i * 0.27) * s, z, (0.42 - i * 0.07) * s, (0.42 - i * 0.07) * s, 0.3 * s, Math.PI / 2)); p.add("ball", "#ffffff", x, y + 1.25 * s, z, 0.16 * s); },
      roundtree(p, x, y, z, s) { p.add("cyl6", "#a56a3f", x, y + 0.5 * s, z, 0.14 * s, 1.1 * s, 0.14 * s); const c = ["#5fc04a", "#7bd35a", "#49b06a"][rnd() * 3 | 0]; p.add("ball", c, x, y + 1.6 * s, z, 0.78 * s, 0.82 * s, 0.78 * s, 0, 0, 0, "#b8ee86"); },
      // --- haunted forest
      tentacle(p, x, y, z, s) { const a = rnd() * 6, k = rnd() < 0.5 ? 1 : -1; let px = x, py = y - 0.3 * s, pz = z; for (let i = 1; i <= 11; i++) { const t = i / 11, w = t * t * 4.2, u = (Math.sin(t * 2.2) * 0.7 + (1 - Math.cos(w)) * 0.32) * s * k, h = (t < 0.7 ? t * 3 : 2.1 + Math.sin((t - 0.7) * 7) * 0.45) * s, nx = x + Math.cos(a) * u, nz = z + Math.sin(a) * u, r = (0.32 - t * 0.27) * s; bone(p, i % 2 ? "#3a1c4a" : "#4a2660", px, py, pz, nx, y + h, nz, r); if (i % 2) p.add("ball", "#ff6fd8", (px + nx) / 2 + Math.sin(a) * r * 0.85, (py + y + h) / 2, (pz + nz) / 2 - Math.cos(a) * r * 0.85, r * 0.4); px = nx; py = y + h; pz = nz; } },
      deadtree(p, x, y, z, s) { const B = "#3c2836", H = "#5a3d50"; p.add("dome", "#33223a", x, y - 0.15, z, 1.1 * s, 0.5 * s, 1 * s, 0, 0, 0, "#4f6a45"); bone(p, B, x, y, z, x + 0.12 * s, y + 1.5 * s, z, 0.2 * s); bone(p, B, x + 0.12 * s, y + 1.5 * s, z, x - 0.1 * s, y + 2.7 * s, z + 0.1 * s, 0.13 * s); for (let i = 0; i < 6; i++) { const w = i * 1.9 + rnd(), h = (1.2 + i * 0.27) * s, r = (0.95 - i * 0.08) * s, ex = x + Math.cos(w) * r, ez = z + Math.sin(w) * r, ey = y + h + 0.5 * s; bone(p, H, x, y + h, z, ex, ey, ez, 0.06 * s); bone(p, H, ex, ey, ez, ex + Math.cos(w + 0.8) * 0.4 * s, ey + 0.4 * s, ez + Math.sin(w + 0.8) * 0.4 * s, 0.035 * s); bone(p, H, ex, ey, ez, ex + Math.cos(w - 0.9) * 0.35 * s, ey + 0.1 * s, ez + Math.sin(w - 0.9) * 0.35 * s, 0.03 * s); } },
      grave(p, x, y, z, s) { const a = rnd() * 6, t = (rnd() - 0.5) * 0.35; p.add("dome", "#33223a", x, y - 0.12, z, 0.75 * s, 0.4 * s, 0.6 * s, 0, 0, 0, "#4f6a45"); p.add("box", "#8b859e", x, y + 0.6 * s, z, 0.52 * s, 0.7 * s, 0.15 * s, 0, a, t, "#b0abc0"); p.add("disc", "#b0abc0", x - Math.sin(t) * 0.35 * s * Math.cos(a), y + 0.94 * s, z + Math.sin(t) * 0.35 * s * Math.sin(a), 0.26 * s, 0.15 * s, 0.26 * s, Math.PI / 2, 0, -a); if (rnd() < 0.4) p.add("box", "#5b5568", x, y + 0.72 * s, z, 0.07 * s, 0.34 * s, 0.17 * s, 0, a, t); },
      pumpkin(p, x, y, z, s, glow) { const a = rnd() * 6, r = 0.34 * s; p.add("dome", "#33223a", x, y - 0.12, z, 0.7 * s, 0.34 * s, 0.7 * s, 0, 0, 0, "#4f6a45"); const h = y + 0.45 * s; for (let i = 0; i < 5; i++) p.add("ball", i % 2 ? "#ff8f2a" : "#f07a1c", x, h, z, r * 1.05, r * 0.82, r * 0.5, 0, i * Math.PI / 5); p.add("cyl6", "#4d7d3a", x, h + r * 0.9, z, 0.05 * s, 0.18 * s, 0.05 * s, 0, 0, 0.3); const f = (u, v, sx, sy) => glow.add("box", "#ffe27a", x + Math.cos(a) * r * 0.98 - Math.sin(a) * u * s, h + v * s, z + Math.sin(a) * r * 0.98 + Math.cos(a) * u * s, 0.08 * s, sy * s, sx * s, 0, -a); f(-0.11, 0.08, 0.09, 0.08); f(0.11, 0.08, 0.09, 0.08); f(0, -0.08, 0.26, 0.05); },
      ghost(p, x, y, z, s, glow) { const h = y + 1.1 + rnd() * 1.8, a = rnd() * 6; glow.add("cyl", "#b9c8ff", x, h, z, 0.32 * s, 0.6 * s, 0.32 * s, 0, 0, 0, "#f4f7ff"); glow.add("dome", "#f4f7ff", x, h + 0.3 * s, z, 0.32 * s, 0.36 * s, 0.32 * s); for (let i = 0; i < 5; i++) glow.add("cone6", "#a9b8f5", x + Math.cos(i * 1.257) * 0.2 * s, h - 0.4 * s, z + Math.sin(i * 1.257) * 0.2 * s, 0.12 * s, -0.26 * s, 0.12 * s); for (const k of [-0.35, 0.35]) p.add("ball", "#1d1330", x + Math.cos(a + k) * 0.31 * s, h + 0.3 * s, z + Math.sin(a + k) * 0.31 * s, 0.06 * s, 0.09 * s, 0.06 * s); p.add("ball", "#1d1330", x + Math.cos(a) * 0.32 * s, h + 0.1 * s, z + Math.sin(a) * 0.32 * s, 0.05 * s, 0.07 * s, 0.05 * s); },
      shroom(p, x, y, z, s, glow) { const c = ["#5fe8ff", "#b8ff4f", "#ff8ae8"][rnd() * 3 | 0]; p.add("dome", "#33223a", x, y - 0.1, z, 0.55 * s, 0.26 * s, 0.5 * s); for (let i = 0; i < 3; i++) { const bx = x + (i - 1) * 0.24 * s, bz = z + (rnd() - 0.5) * 0.3 * s, h = (0.3 + rnd() * 0.4) * s; p.add("cyl6", "#e8dff5", bx, y + h / 2, bz, 0.035 * s, h + 0.2, 0.035 * s); glow.add("dome", c, bx, y + h, bz, 0.16 * s, 0.15 * s, 0.16 * s); } },
      skyisle(p, x, y, z, s) { const h = y + 2.5 + rnd() * 5; p.add("cone6", "#3a2344", x, h - 1.1 * s, z, 1.7 * s, -2.4 * s, 1.5 * s, 0, rnd() * 6, 0, "#6a4478"); p.add("cyl6", "#4f6a45", x, h + 0.12 * s, z, 1.7 * s, 0.22 * s, 1.5 * s, 0, 0, 0, "#6a8a55"); PROPS.deadtree(p, x + 0.4 * s, h + 0.2 * s, z, 0.7 * s); PROPS.grave(p, x - 0.6 * s, h + 0.2 * s, z + 0.3 * s, 0.7 * s); for (let i = 0; i < 4; i++) p.add("rock", "#5a3a68", x + (rnd() - 0.5) * 4 * s, h - (1 + rnd() * 2) * s, z + (rnd() - 0.5) * 4 * s, 0.2 * s); },
      bigeye(p, x, y, z, s, glow) { const a = Math.atan2(L.tee.z - z, L.tee.x - x), q = (r) => [x + Math.cos(a) * r * s, y + 2.4 * s, z + Math.sin(a) * r * s]; p.add("ball", "#4a2660", x, y + 2.3 * s, z, 1.9 * s, 1.8 * s, 1.9 * s); p.add("ball", "#ffe8f4", ...q(0.75), 1.35 * s); glow.add("ball", "#ff3fc0", ...q(1.62), 0.62 * s); p.add("ball", "#160824", ...q(2.03), 0.3 * s, 0.42 * s, 0.3 * s); for (let i = 0; i < 7; i++) { const w = i * TAU / 7; bone(p, "#3a1c4a", x + Math.cos(w) * 1.2 * s, y + 1.2 * s, z + Math.sin(w) * 1.2 * s, x + Math.cos(w) * 2.4 * s, y - 0.3 * s, z + Math.sin(w) * 2.4 * s, 0.35 * s); } },
      crag2(p, x, y, z, s) { p.add("rock", "#2c1a38", x, y + 0.3 * s, z, 0.9 * s, (0.9 + rnd()) * s, 0.8 * s, rnd() * 0.4, rnd() * 6, 0, "#5a3a68"); }
    };
    // [name, how many, size from..to, room it needs, how far out it may stand]
    const DECOR = {
      museum: [["dino", 4, 1, 1.5, 6, 17], ["column", 12, 1, 1, 4.5, 17], ["mummy", 5, 1, 1.2, 2.8, 10], ["vase", 14, 0.9, 1.2, 2.3, 12], ["bust", 12, 0.9, 1.2, 2.3, 13], ["rope", 16, 1, 1, 2.2, 9]],
      wueste: [["pyramid", 5, 1, 2.1, 17, 46], ["sphinx", 1, 1.3, 1.6, 7, 13], ["obelisk", 5, 0.8, 1.3, 3.4, 14], ["palm", 7, 0.9, 1.4, 3, 13], ["ruin", 6, 0.8, 1.3, 3.2, 14], ["cactus", 24, 0.7, 1.5, 2.1, 17], ["rock", 12, 0.6, 1.5, 2, 15], ["skull", 5, 0.9, 1.3, 2, 9]],
      wiese: [["tree", 34, 1, 1.9, 2.9, 20], ["bush", 26, 0.8, 1.4, 2, 12], ["flower", 130, 1, 1, 1.35, 7], ["hay", 5, 1, 1.3, 2.4, 9], ["fence", 6, 1, 1, 2.8, 9], ["rock", 12, 0.6, 1.4, 1.8, 14]],
      pirat: [["palm", 12, 1, 1.5, 3.4, 15], ["isle", 9, 1, 1.4, 2.8, 14], ["ship", 2, 1.3, 1.8, 8, 20], ["rock", 14, 1, 2.2, 2.3, 18]],
      winter: [["pine", 44, 1, 2, 2.7, 20], ["snowman", 4, 0.9, 1.2, 2.2, 7], ["igloo", 2, 1, 1.4, 3.2, 10], ["ice", 12, 0.8, 1.5, 2, 12], ["drift", 24, 0.8, 1.8, 2.2, 15], ["rock", 7, 0.7, 1.4, 2, 12]],
      burg: [["tower", 7, 0.9, 1.5, 4.2, 15], ["crag", 26, 0.6, 1.8, 2.7, 20], ["torch", 14, 1, 1.2, 1.9, 5]],
      weltraum: [["planet", 7, 1, 1, 11, 34], ["meteor", 44, 0.6, 2, 2.4, 20], ["rocket", 2, 1, 1.3, 3.2, 9], ["crystal", 14, 0.9, 1.5, 2, 9]],
      zucker: [["lolly", 15, 0.8, 1.4, 2.4, 13], ["cane", 16, 0.8, 1.5, 2.1, 12], ["gum", 30, 0.6, 1.5, 1.8, 13], ["donut", 8, 0.8, 1.5, 2.5, 13], ["cupcake", 8, 0.8, 1.6, 2.8, 15]],
      tiefsee: [["octopus", 2, 1.1, 1.6, 5.5, 13], ["jaw", 2, 1, 1.5, 4.2, 14], ["wreck", 1, 1.4, 1.8, 7.5, 18], ["kelp", 26, 0.9, 1.8, 2.2, 16], ["coral", 34, 0.7, 1.5, 1.9, 12], ["anemone", 26, 0.8, 1.6, 1.8, 11], ["jelly", 13, 0.8, 1.5, 2.6, 13], ["clam", 4, 0.9, 1.3, 2, 8], ["fishes", 7, 0.9, 1.2, 2.6, 11], ["reef", 16, 0.7, 2, 2.4, 18]],
      olymp: [["temple", 3, 1, 1.4, 6.5, 16], ["islet", 7, 0.8, 1.5, 5, 18], ["godhead", 4, 1, 1.4, 3, 10], ["pillar", 12, 0.8, 1.3, 2.5, 13], ["cypress", 26, 0.8, 1.6, 2.2, 15], ["amphora", 9, 0.8, 1.2, 2, 9], ["halo", 3, 1, 1.4, 3.4, 11], ["puff", 46, 0.7, 2, 2.3, 24]],
      huepf: [["bouncy", 2, 1, 1.4, 6, 15], ["arch", 4, 1, 1.4, 4, 13], ["dancer", 5, 0.9, 1.2, 2.6, 10], ["balloons", 11, 0.9, 1.3, 2.4, 13], ["beach", 10, 0.7, 1.4, 1.9, 11], ["hoops", 5, 0.8, 1.2, 2.2, 11], ["roundtree", 20, 0.9, 1.6, 2.8, 18], ["flower", 70, 1, 1, 1.35, 7]],
      geister: [["skyisle", 5, 0.9, 1.6, 6, 20], ["bigeye", 1, 1.2, 1.5, 7, 13], ["tentacle", 15, 0.8, 1.7, 2.7, 14], ["deadtree", 13, 0.9, 1.5, 3, 15], ["grave", 13, 0.9, 1.2, 2.1, 9], ["pumpkin", 13, 0.8, 1.4, 2, 9], ["ghost", 7, 0.9, 1.3, 2.5, 10], ["shroom", 16, 0.8, 1.6, 1.9, 10], ["crag2", 14, 0.7, 1.7, 2.6, 19]]
    };

    // ---------- building a hole ----------
    let world = null, L = null, look = null, moving = [], fluids = [], spins = [], springs = new Map(), flag = null, boosts = [], drift = null, worn = []; // worn: textures of this hole only
    function clear() {
      if (!world) return;
      scene.remove(world);
      for (const t of worn) t.dispose(); worn = [];
      world.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !o.material.userData.keep) o.material.dispose(); });
      world = null;
    }
    const std = (o) => new T.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));

    function load(level) {
      clear();
      L = level; look = L.free && LOOKS[L.theme + "@"] || LOOKS[L.theme]; world = new T.Group(); moving = []; fluids = []; spins = []; boosts = []; springs = new Map(); drift = null;
      seed = 7; for (const ch of L.free ? "valley" : L.code) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
      const S = look, B = L.box, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, span = Math.max(B.x1 - B.x0, B.z1 - B.z0);
      skyMat.uniforms.a.value.set(S.sky[0]); skyMat.uniforms.b.value.set(S.sky[1]); skyMat.uniforms.stars.value = S.stars ? 1 : 0;
      scene.fog = new T.Fog(S.fog[0], S.fog[1], S.fog[2]);
      sun.color.set(S.sun[0]); sun.intensity = S.sun[1]; hemi.color.set(S.hemi[0]); hemi.groundColor.set(S.hemi[1]); hemi.intensity = S.hemi[2];
      const r = span / 2 + 5; sun.target.position.set(cx, L.ground, cz); sun.position.set(cx + S.sun[2][0] * 30, L.ground + S.sun[2][1] * 30, cz + S.sun[2][2] * 30);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 75 }); sun.shadow.camera.updateProjectionMatrix();

      const solid = Pile(), floor = Pile(), glow = Pile(), glass = Pile(), upFloor = Pile(), upSolid = Pile(); // up: lanes that run over another one
      if (L.free) { // holes that were drawn lie together in one landscape (valley.js)
        const under = Pile(); window.MinigolfValley({ T, L, look, solid, floor, glow, under, Pile, waves, fluid: (m) => { m.uniforms.fc.value.set(S.fog[0]); m.uniforms.fn.value = S.fog[1]; m.uniforms.ff.value = S.fog[2]; fluids.push(m); }, paint, far: (v) => { far = v; }, part: (g, color, x, y, z, sx, sy, sz) => { const m = new T.Mesh(geos[g].clone(), new T.MeshLambertMaterial({ color })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; return m; }, bone, rnd, group: (g) => world.add(g), move: (f) => moving.push(f), soft, groundTex, tiles, geo: geos, mix, swirl, props: PROPS, above: () => self.above, flying: () => self.fly < 0.5 });
        const u = under.mesh(soft(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })), false); if (u) { u.renderOrder = 1; world.add(u); }
      } else {
        lanes(floor, solid, glow, upFloor, upSolid);
        things(solid, glow, glass);
        rails(solid, glow, glass);
        ground(solid);
        decor(solid, glow);
      }
      cup(solid);

      const fm = soft(new T.MeshLambertMaterial({ vertexColors: true, map: floorTex(L.theme + (L.free ? "@" : ""), S.floor) }));
      const add = (m) => { if (m) world.add(m); return m; };
      add(floor.tiles(fm, false)); add(solid.tiles(soft(std({ side: T.DoubleSide })), true));
      add(glow.tiles(new T.MeshBasicMaterial({ vertexColors: true, fog: false }), false));
      upper = [upFloor.mesh(soft(new T.MeshLambertMaterial({ vertexColors: true, map: fm.map, transparent: true })), true), upSolid.mesh(soft(std({ side: T.DoubleSide, transparent: true })), true)].filter(Boolean); upper.forEach(add); seeThrough = 1;
      const gm = add(glass.mesh(new T.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.34, shininess: 90, side: T.DoubleSide, depthWrite: false }), false)); if (gm) gm.renderOrder = 3;
      if (S.snow || S.glow || S.drift) drift = add(flakes(cx, cz, r));
      scene.add(world); cast(); warm = true;
    }

    const white = new T.Color("#fff");
    const lowOf = (y, c) => (look.skirt[0] === "full" && !(c && c.over) ? L.ground - 0.05 : y - 0.34);
    let upper = [], seeThrough = 1;
    function lanes(lowFloor, lowSolid, glow, upFloor, upSolid) {
      let floor = lowFloor, solid = lowSolid; const storey = (c) => { floor = c && c.over ? upFloor : lowFloor; solid = c && c.over ? upSolid : lowSolid; };
      // floors: a net of points over (u, v), dense only where the floor bends
      for (const c of L.cells) {
        if (c.sh === -1) continue;
        storey(c);
        const bend = c.ty !== 0, n = bend ? (c.ty === 9 ? 18 : 14) : 2, e = (c.d + 1) % 4, ox = 2 * c.x, oz = 2 * c.z;
        const point = (u, v) => { const h = c.y + C.shape(c, u, v), gu = C.SL.u, gv = C.SL.v, sx = gu * DX[e] + gv * DX[c.d], sz = gu * DZ[e] + gv * DZ[c.d], l = Math.hypot(sx, 1, sz), x = ox + u * DX[e] + v * DX[c.d], z = oz + u * DZ[e] + v * DZ[c.d]; return floor.vert(x, h, z, -sx / l, 1 / l, -sz / l, white, x / 4 + 0.25, z / 4 + 0.25); };
        const net = (a, b, f) => { const id = []; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) id.push(f(i / a, j / b)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = id[i * (b + 1) + j], q = id[(i + 1) * (b + 1) + j]; quad(p, q, id[i * (b + 1) + j + 1], id[(i + 1) * (b + 1) + j + 1]); } };
        const quad = (a, b, d, f) => { floor.tri(a, b, d); floor.tri(b, f, d); };
        if (c.cup) { // the square with a round hole
          const [cu, cv] = C.local(c, L.cup.x, L.cup.z);
          net(48, bend ? 10 : 3, (s, t) => { const w = -s * TAU, dx = Math.cos(w), dy = Math.sin(w), k = Math.min(dx > 0 ? (1 - cu) / dx : dx < 0 ? (-1 - cu) / dx : 9, dy > 0 ? (1 - cv) / dy : dy < 0 ? (-1 - cv) / dy : 9), q = CUP + (k - CUP) * t; return point(cu + dx * q, cv + dy * q); });
          for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { // the corners between two rays
            const w = Math.atan2(v - cv, u - cu), st = TAU / 48, a = Math.floor(w / st) * st, ray = (g) => { const dx = Math.cos(g), dy = Math.sin(g), k = Math.min(dx > 0 ? (1 - cu) / dx : (-1 - cu) / dx, dy > 0 ? (1 - cv) / dy : (-1 - cv) / dy); return point(cu + dx * k, cv + dy * k); };
            floor.tri(ray(a), point(u, v), ray(a + st));
          }
        } else if (c.sh === 1) net(10, 14, (s, t) => { const w = (c.pu > 0 ? 1 - t : t) * Math.PI / 2, q = s * 2; return point(c.pu - c.pu * Math.cos(w) * q, -1 + Math.sin(w) * q); });
        else if (c.sh === 3) { const k = -c.kx * c.ky; net(bend ? 12 : 4, bend ? 12 : 4, (s, t) => { const q = k > 0 ? s : 1 - s; return point(-c.kx + 2 * c.kx * q, c.ky + 0 - 2 * c.ky * q * t); }); } // half a cell
        else if (c.sh === 2) net(1, 4, (s, t) => point(s * 0.84 - 0.42, t * 2 - 1));
        else net(n, n, (s, t) => point(s * 2 - 1, t * 2 - 1));
        if (c.over) { // its underside
          const e2 = (c.d + 1) % 4, under = c1.set(look.skirt[1]).clone(), m = bend ? 6 : 1, id = []; for (let i = 0; i <= m; i++) for (const u of [-1, 1]) { const v = i / m * 2 - 1; id.push(solid.vert(2 * c.x + u * DX[e2] + v * DX[c.d], c.y + C.shape(c, c.ty === 9 ? 0 : u, v) - 0.3, 2 * c.z + u * DZ[e2] + v * DZ[c.d], 0, -1, 0, under)); } for (let i = 0; i < m; i++) { solid.tri(id[2 * i], id[2 * i + 1], id[2 * i + 2]); solid.tri(id[2 * i + 1], id[2 * i + 3], id[2 * i + 2]); }
        }
      }
      // walls, their round heads, and the sides of the lane below them
      const [side, top] = look.wall, ends = new Set();
      const prof = (h, w) => look.puff ? [[-w, null], [-w * 1.15, h * 0.35], [-w * 1.1, h * 0.72], [-w * 0.6, h * 0.97], [0, h * 1.05], [w * 0.6, h * 0.97], [w * 1.1, h * 0.72], [w * 1.15, h * 0.35], [w, null]] : [[-w, null], [-w, h - 0.05], [-w * 0.55, h], [w * 0.55, h], [w, h - 0.05], [w, null]], cols = [side, top, top, top, side];
      const wall = (pts, w, wh, cell) => {
        storey(cell);
        const f = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return { p, x: [dz / l, 0, -dx / l], y: [0, 1, 0], low: lowOf(p[1], cell) }; });
        solid.pull(f, prof(wh, w), cols, look.stripes || null);
        if (look.glow) glow.pull(f, [[-w * 0.5, wh + 0.012], [w * 0.5, wh + 0.012]], [top]);
        if (look.crown && w === WALL) for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = pts.length < 4 ? 4 : 1, sl = Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])); if (pts.length >= 4 && i % 3) continue; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; solid.add("box", top, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + wh + 0.05, a[2] + (b[2] - a[2]) * t, 0.22, 0.09, 2 * w, 0, -Math.atan2(b[2] - a[2], b[0] - a[0]), sl); } }
        for (const p of [pts[0], pts[pts.length - 1]]) { const k = p.map((v) => v.toFixed(2)).join(); if (ends.has(k)) continue; ends.add(k); const lo = lowOf(p[1], cell), h = p[1] + wh - lo; solid.add("cyl", look.stripes || top, p[0], lo + h / 2, p[2], w * 1.12, h + 0.02, w * 1.12); if (look.puff) solid.add("ball", "#7b4bd0", p[0], p[1] + wh, p[2], w * 1.5); }
      };
      for (const w of L.walls) {
        const n = look.stripes ? Math.max(2, Math.round(Math.hypot(w.bx - w.ax, w.bz - w.az) * 4)) : w.c.ty ? 12 : 1, pts = [];
        for (let i = 0; i <= n; i++) { const x = w.ax + (w.bx - w.ax) * i / n, z = w.az + (w.bz - w.az) * i / n; pts.push([x, C.floorAt(w.c, x, z), z]); }
        wall(pts, w.w, w.wh, w.c);
        if (w.spring) { const l = Math.hypot(w.bx - w.ax, w.bz - w.az), n0 = C.DX, e = (w.c.d + 1) % 4, nx = w.c.kx * n0[e] + w.c.ky * n0[w.c.d], nz = w.c.kx * DZ[e] + w.c.ky * DZ[w.c.d], q = Math.hypot(nx, nz), m = [(w.ax + w.bx) / 2 + nx / q * (w.w + 0.012), (w.az + w.bz) / 2 + nz / q * (w.w + 0.012)], y = C.floorAt(w.c, m[0], m[1]); // a rubber cushion: the ball leaves it as fast as it came
          solid.add("box", "#e0393e", m[0], y + 0.12, m[1], l - 0.22, 0.13, 0.045, 0, -Math.atan2(w.bz - w.az, w.bx - w.ax)); solid.add("box", "#ffffff", m[0], y + 0.12, m[1], l * 0.3, 0.05, 0.05, 0, -Math.atan2(w.bz - w.az, w.bx - w.ax)); }
      }
      for (const a of L.arcs) { const pts = [], n = 14; for (let i = 0; i <= n; i++) { const w = i / n * Math.PI / 2; const cx = a.x + a.sx * 2 * Math.cos(w), cz = a.z + a.sz * 2 * Math.sin(w); pts.push([cx, a.c.ty ? C.floorAt(a.c, a.x + (cx - a.x) * 0.98, a.z + (cz - a.z) * 0.98) : a.c.y, cz]); } wall(pts, WALL, WH, a.c); }
      for (const f of L.faces) { // an open edge: the side of the lane
        storey(f.c);
        const n = f.c.ty ? 10 : 1, fr = []; for (let i = 0; i <= n; i++) { const x = f.ax + (f.bx - f.ax) * i / n, z = f.az + (f.bz - f.az) * i / n, y = C.floorAt(f.c, x, z); fr.push({ p: [x, y, z], x: [1, 0, 0], y: [0, 1, 0], low: f.c.sh === 2 ? y - 0.2 : lowOf(y, f.c) }); }
        solid.pull(fr, [[0, 0], [0, null]], [look.skirt[1]]);
        if (f.bare) { if (f.n) edge(fr.map((q) => q.p), f.n[0], f.n[1]); else edge(fr.map((q) => q.p), -DX[f.e], -DZ[f.e]); }
      }
      for (const r of L.rims) { // a corner without its wall
        storey(r.c);
        const s = C.local(r.c, r.x, r.z), pts = []; for (let i = 0; i <= 14; i++) { const w = i / 14 * Math.PI / 2, u = s[0] - r.c.pu * 2 * Math.cos(w), v = -1 + 2 * Math.sin(w), e = (r.c.d + 1) % 4; pts.push([2 * r.c.x + u * DX[e] + v * DX[r.c.d], r.c.y, 2 * r.c.z + u * DZ[e] + v * DZ[r.c.d]]); }
        solid.pull(pts.map((p) => ({ p, x: [1, 0, 0], y: [0, 1, 0], low: lowOf(p[1], r.c) })), [[0, 0], [0, null]], [look.skirt[1]]);
        const f = pts.map((p) => { const l = Math.hypot(r.x - p[0], r.z - p[2]); return { p: [p[0], p[1] + 0.006, p[2]], x: [(r.x - p[0]) / l, 0, (r.z - p[2]) / l], y: [0, 1, 0], low: 0 }; }); (look.glow ? glow : solid).pull(f, [[0, 0], [0.09, 0]], [look.accent]);
      }
      function edge(pts, nx, nz) { (look.glow ? glow : solid).pull(pts.map((p) => ({ p: [p[0], p[1] + 0.006, p[2]], x: [nx, 0, nz], y: [0, 1, 0], low: 0 })), [[0, 0], [0.09, 0]], [look.accent]); }
      storey(null);
      if (L.theme === "museum") for (const c of L.cells) if (c.sh === 2) { // the bridge is the back of a dinosaur
        const e = (c.d + 1) % 4, q = (u, h, v) => [2 * c.x + u * DX[e] + v * DX[c.d], c.y + h, 2 * c.z + u * DZ[e] + v * DZ[c.d]];
        for (let i = 0; i < 4; i++) { const v = -0.75 + i * 0.5; for (const s of [-1, 1]) { bone(solid, "#efe6cf", ...q(s * 0.38, -0.12, v), ...q(s * 0.95, -0.3, v), 0.06); bone(solid, "#efe6cf", ...q(s * 0.95, -0.3, v), ...q(s * 0.82, -0.95, v), 0.05); } }
      }
      // what one flies over in a jump
      for (const c of L.cells) if (c.sh === -1 && !c.wi && L.cellAt(2 * c.x, 2 * c.z) === c) {
        const x = 2 * c.x, z = 2 * c.z, g = L.ground, T0 = L.theme;
        if (T0 === "pirat") { const a = rnd() * 6; solid.add("cone6", "#5d6b7a", x, g + 0.22, z, 0.32, 0.75, 0.09, 0, a, -0.25); solid.add("rock", "#c9d6de", x, g + 0.02, z, 0.6, 0.03, 0.3, 0, a); }
        else if (T0 === "burg") for (let i = 0; i < 7; i++) solid.add("cone6", "#8a8794", x + (rnd() - 0.5) * 1.5, g + 0.3, z + (rnd() - 0.5) * 1.5, 0.12, 0.9 + rnd() * 0.3, 0.12, 0, 0, 0, "#e6e4ee");
        else if (T0 === "weltraum") solid.add("rock", "#5a4f86", x, g + 0.1, z, 0.55, 0.38, 0.5, rnd(), rnd() * 6, 0, "#8d80c9");
        else if (T0 === "olymp") for (let i = 0; i < 3; i++) glow.add("blob", "#ffffff", x + (i - 1) * 0.55, g + 0.25 + (i % 2) * 0.16, z + (rnd() - 0.5) * 0.5, 0.52, 0.34, 0.46);
        else PROPS[{ tiefsee: "anemone", huepf: "beach", geister: "tentacle", wiese: "hay", winter: "snowman", zucker: "donut", museum: "mummy", wueste: "cactus" }[T0]](solid, x, g, z, { tiefsee: 1, huepf: 0.8, geister: 0.5, winter: 0.5, zucker: 0.75, museum: 0.42, wueste: 0.6, wiese: 0.9 }[T0], glow);
      }
      // what carries the lanes over water and lava
      if (look.skirt[0] === "slab" && !look.glow) for (const c of L.cells) if (c.sh === 0 && !c.over && (c.x + c.z) % 2 === 0) { for (const u of [-0.8, 0.8]) { const top = C.floorAt(c, 2 * c.x + u, 2 * c.z + u) - 0.3, h = top - L.ground + 0.6; solid.add("cyl6", look.post || "#5b3418", 2 * c.x + u, top - h / 2, 2 * c.z + u, look.post ? 0.15 : 0.09, h, look.post ? 0.15 : 0.09); } }
      if (look.skirt[0] === "slab") for (const c of L.cells) if (c.sh === 0 && !c.ty && !c.over) solid.add("box", look.skirt[1], 2 * c.x, c.y - 0.2, 2 * c.z, 1.98, 0.26, 1.98); // seen from below in a jump
      if (look.glow) for (const c of L.cells) if (c.sh !== -1 && !c.over) glow.add("box", "#58f0ff", 2 * c.x, Math.min(c.y, C.floorAt(c, 2 * c.x, 2 * c.z), c.y + (c.ty === 6 ? Math.min(0, c.a) : 0)) - 0.42, 2 * c.z, 0.9, 0.03, 0.9);
      // the tee
      const t = L.tee; solid.add("disc", "#ffffff", t.x, t.y + 0.004, t.z, 0.17, 0.01, 0.17); solid.add("disc", look.accent, t.x, t.y + 0.007, t.z, 0.12, 0.01, 0.12);
    }

    function cup(solid) {
      const q = L.cup, g = new T.Group(); g.position.set(q.x, q.y, q.z);
      const pit = new T.Mesh(new T.CylinderGeometry(CUP, CUP, 0.4, 32, 1, true), new T.MeshBasicMaterial({ color: "#34343f", side: T.BackSide })); pit.position.y = -0.2;
      const bottom = new T.Mesh(new T.CircleGeometry(CUP, 32), new T.MeshBasicMaterial({ color: "#07070b" })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -0.36;
      const rim = new T.Mesh(new T.RingGeometry(CUP - 0.005, CUP + 0.035, 40), new T.MeshBasicMaterial({ color: "#ffffff" })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.006;
      flag = new T.Group();
      const pole = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 1.5, 8), new T.MeshLambertMaterial({ color: "#f4f4f4" })); pole.position.y = 0.5;
      const cg = new T.PlaneGeometry(0.62, 0.38, 10, 1); cg.translate(0.31, 0, 0);
      const cloth = new T.Mesh(cg, new T.MeshLambertMaterial({ color: look.flag, side: T.DoubleSide })); cloth.position.y = 1.04;
      pole.castShadow = cloth.castShadow = true; flag.add(pole, cloth); flag.userData = { cloth, base: cg.attributes.position.array.slice(), up: 0 };
      g.add(pit, bottom, rim, flag); world.add(g);
    }

    function things(solid, glow, glass) {
      const part = (g, color, x, y, z, sx, sy, sz, opt) => { const m = new T.Mesh(geos[g].clone(), new T.MeshLambertMaterial(Object.assign({ color }, opt))); m.position.set(x, y, z); m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); m.castShadow = m.receiveShadow = true; return m; };
      const post = (it) => {
        const r = it.p[0], y = it.y;
        if (it.k === "bump") {
          const g = new T.Group(); g.position.set(it.x, y, it.z);
          const c = L.theme === "winter" ? "#ffffff" : L.theme === "zucker" ? ["#ff5fa2", "#48c9b0", "#ffb02e", "#9d7bff"][it.seed % 4] : L.theme === "weltraum" ? "#8d80c9" : L.theme === "huepf" ? ["#ff4f9a", "#ffd23f", "#7b4bd0", "#3f8bff"][it.seed % 4] : "#e0393e";
          if (L.theme === "winter") { g.add(part("ball", c, 0, r * 0.7, 0, r), part("ball", c, 0, r * 1.95, 0, r * 0.7), part("ball", c, 0, r * 2.9, 0, r * 0.48), part("cyl", "#22222c", 0, r * 3.35, 0, r * 0.55, r * 0.12, r * 0.55), part("cyl", "#22222c", 0, r * 3.65, 0, r * 0.35, r * 0.6, r * 0.35), part("cone", "#ff8a1f", 0, r * 2.9, r * 0.6, r * 0.1, r * 0.6, r * 0.1)); g.children[5].rotation.x = Math.PI / 2; }
          else if (L.theme === "zucker") g.add(part("dome", c, 0, 0, 0, r, r * 1.7, r));
          else if (L.theme === "huepf") { g.add(part("ball", c, 0, r * 0.85, 0, r * 1.02, r * 0.95, r * 1.02)); for (const h of [0.5, 1.2]) g.add(part("thin", "#ffffff", 0, r * h, 0, r * 0.93, r * 0.93, r)); g.children[1].rotation.x = g.children[2].rotation.x = Math.PI / 2; g.children[1].castShadow = g.children[2].castShadow = false; }
          else if (L.theme === "weltraum") g.add(part("blob", c, 0, r * 0.7, 0, r, r * 0.95, r), part("thin", "#58f0ff", 0, 0.08, 0, r * 1.02, r * 1.02, r, { emissive: "#58f0ff" }));
          else { g.add(part("cyl", "#f7f1e3", 0, 0.12, 0, r * 0.72, 0.24, r * 0.72), part("dome", c, 0, 0.2, 0, r * 1.15, r * 1.05, r * 1.15)); for (let i = 0; i < 5; i++) g.add(part("ball", "#ffffff", Math.cos(i * 1.257) * r * 0.75, 0.2 + r * 0.72, Math.sin(i * 1.257) * r * 0.75, r * 0.17, r * 0.1, r * 0.17)); }
          world.add(g); springs.set(it, { g, t: 0, pad: false }); return;
        }
        if (L.theme === "museum") { const c = ["#c8643c", "#2f6f8f", "#7a3b5e", "#48a08a"][it.seed % 4]; solid.add("cyl", "#efe6d6", it.x, y + 0.09, it.z, r, 0.18, r); solid.add("ball", c, it.x, y + 0.3, it.z, r * 0.95, 0.14, r * 0.95); solid.add("cyl", c, it.x, y + 0.45, it.z, r * 0.45, 0.1, r * 0.45); solid.add("cyl", "#f7e6b8", it.x, y + 0.5, it.z, r * 0.7, 0.03, r * 0.7); }
        else if (L.theme === "zucker") for (let i = 0; i < 6; i++) solid.add("cyl", i % 2 ? "#ffffff" : "#e0393e", it.x, y + 0.05 + i * 0.09, it.z, r, 0.09, r);
        else if (L.theme === "pirat") { solid.add("cyl", "#8f5a2d", it.x, y + 0.24, it.z, r, 0.5, r); for (const h of [0.08, 0.4]) solid.add("cyl", "#4a4a52", it.x, y + h, it.z, r * 1.05, 0.05, r * 1.05); }
        else if (L.theme === "wiese") { solid.add("cyl", "#8a5a34", it.x, y + 0.2, it.z, r, 0.42, r, 0, 0, 0, "#a5733f"); solid.add("cyl", "#e6c79a", it.x, y + 0.42, it.z, r * 0.94, 0.02, r * 0.94); }
        else if (L.theme === "tiefsee") { const c = ["#ff5fb0", "#ff9a3d", "#b06bff", "#ffe066"][it.seed % 4]; solid.add("cyl", c, it.x, y + 0.2, it.z, r * 0.85, 0.42, r * 0.85, 0, 0, 0, "#ffffff"); for (let i = 0; i < 6; i++) { const w = i * TAU / 6; glow.add("ball", c, it.x + Math.cos(w) * r * 0.75, y + 0.44, it.z + Math.sin(w) * r * 0.75, r * 0.34, r * 0.6, r * 0.34); } }
        else if (L.theme === "olymp") { solid.add("box", "#ffffff", it.x, y + 0.03, it.z, r * 2.1, 0.06, r * 2.1); solid.add("cyl", "#e4e8f0", it.x, y + 0.36, it.z, r * 0.9, 0.66, r * 0.9, 0, 0, 0, "#ffffff"); for (let i = 0; i < 8; i++) { const w = i * TAU / 8; solid.add("box", "#c3cbdb", it.x + Math.cos(w) * r * 0.86, y + 0.36, it.z + Math.sin(w) * r * 0.86, 0.02, 0.6, 0.03, 0, -w); } solid.add("box", "#3a78cf", it.x, y + 0.72, it.z, r * 2.1, 0.07, r * 2.1); }
        else if (L.theme === "huepf") { solid.add("cyl", "#ffffff", it.x, y + 0.13, it.z, r * 0.95, 0.28, r * 0.95); solid.add("ball", "#ffffff", it.x, y + 0.27, it.z, r * 0.95, r * 0.8, r * 0.95); solid.add("cyl", "#ff4f9a", it.x, y + 0.34, it.z, r * 0.52, 0.05, r * 0.52); solid.add("ball", "#ffffff", it.x, y + 0.47, it.z, r * 0.62); }
        else { solid.add("cyl", look.wall[0], it.x, y + 0.22, it.z, r, 0.46, r, 0, 0, 0, look.wall[1]); if (look.glow) glow.add("thin", look.accent, it.x, y + 0.46, it.z, r * 0.9, r * 0.9, r, Math.PI / 2); }
      };
      const sights = window.MinigolfSights({ T, L, look, solid, glow, form, part, bone, swirl, springs, mix, group: (g) => world.add(g), move: (f) => moving.push(f), spin: (m) => spins.push(m),
        beltTex: () => { const t = paint("belt", 128, (g, s) => { g.fillStyle = "#3c414b"; g.fillRect(0, 0, s, s); g.fillStyle = "#343842"; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16, s, 3); g.strokeStyle = "#ffd23f"; g.lineWidth = 13; g.lineJoin = "miter"; g.beginPath(); g.moveTo(26, 84); g.lineTo(64, 46); g.lineTo(102, 84); g.stroke(); }).clone(); t.needsUpdate = true; worn.push(t); return t; },
        discTex: () => paint("disc", 512, (g, s) => { const c = s / 2; g.translate(c, c); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#c98f4e" : "#e8c48a"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, c, i * TAU / 12, (i + 1) * TAU / 12); g.fill(); } g.strokeStyle = "rgba(90,50,20,.45)"; g.lineWidth = 3; for (const r of [0.35, 0.68, 0.97]) { g.beginPath(); g.arc(0, 0, c * r, 0, 7); g.stroke(); } g.fillStyle = "#7a4a26"; g.beginPath(); g.arc(0, 0, c * 0.1, 0, 7); g.fill(); g.fillStyle = "#e0393e"; for (let i = 0; i < 3; i++) { const w = i * TAU / 3; g.save(); g.rotate(w); g.translate(c * 0.82, 0); g.beginPath(); g.moveTo(-14, -26); g.lineTo(18, 0); g.lineTo(-14, 26); g.fill(); g.restore(); } }, false) });
      for (const it of L.items) {
        if (sights[it.k]) { sights[it.k](it); continue; }
        if (it.k === "prop") { PROPS[it.what](solid, it.x, it.c ? it.y : L.ground, it.z, it.p[0], glow); continue; }
        const e = (it.d + 1) % 4, turn = -it.d * Math.PI / 2, p = it.p, at = (u, v) => [it.x + u * DX[e] + v * DX[it.d], it.z + u * DZ[e] + v * DZ[it.d]];
        const lay = (g, m, h) => { m.position.set(it.x, it.y + h, it.z); m.rotation.y = turn; world.add(m); return m; };
        if (it.k === "post" || it.k === "bump") post(it);
        else if (it.k === "block") { const b = L.blocks.find((q) => q.it === it), a = -Math.atan2(b.az, b.ax); solid.add("box", look.block, it.x, it.y + 0.17, it.z, 2 * b.hx, 0.34, 2 * b.hz, 0, a, 0, mix(look.block, "#fff", 0.35).getStyle()); if (L.theme === "geister" && b.hx < 0.5) { solid.add("disc", look.block, it.x, it.y + 0.34, it.z, b.hx * 0.98, 0.18, b.hx * 0.7, Math.PI / 2, 0, -a); solid.add("box", "#5b5568", it.x, it.y + 0.34, it.z, 0.05, 0.26, 2 * b.hz + 0.02, 0, a); solid.add("box", "#5b5568", it.x, it.y + 0.38, it.z, 0.17, 0.05, 2 * b.hz + 0.02, 0, a); } if (L.theme === "olymp") { solid.add("box", "#3a78cf", it.x, it.y + 0.35, it.z, 2 * b.hx + 0.04, 0.05, 2 * b.hz + 0.05, 0, a); } if (L.theme === "wiese") for (const u of [-0.5, 0.5]) solid.add("box", "#9a5a2a", it.x + b.ax * b.hx * u, it.y + 0.175, it.z + b.az * b.hx * u, 0.05, 0.35, 2 * b.hz + 0.01, 0, a); }
        else if (it.k === "wall") overs(it, at, turn, solid, glow, glass);
        else if (it.k === "tnt") { const g = new T.Group(); g.position.set(it.x, it.y, it.z); g.add(part("cyl", "#d3222a", 0, 0.24, 0, p[0], 0.48, p[0])); for (const h of [0.09, 0.39]) g.add(part("cyl", "#f4e6cf", 0, h, 0, p[0] * 1.06, 0.05, p[0] * 1.06)); g.add(part("cyl6", "#3a3a40", 0, 0.52, 0, 0.018, 0.12, 0.018), part("rock", "#ffd23f", 0, 0.59, 0, 0.045, 0.045, 0.045, { emissive: "#ff8a1f" }), part("box", "#1b1b22", 0, 0.24, 0, p[0] * 1.5, 0.13, p[0] * 1.55)); world.add(g); springs.set(it, { g, t: 0, pad: false, boom: true }); }
        else if (it.k === "gate") {
          const hw = (1 - p[0]) / 2; for (const s of [-1, 1]) { const q = at(s * (1 + p[0]) / 2, 0); solid.add("box", look.wall[0], q[0], it.y + 0.45, q[1], 2 * hw, 0.95, 0.28, 0, turn, 0, look.wall[1]); }
          const q = at(0, 0); solid.add("box", look.wall[0], q[0], it.y + 1.05, q[1], 2.1, 0.28, 0.34, 0, turn); for (let i = -2; i <= 2; i++) { const w = at(i * 0.46, 0); solid.add("box", look.wall[1], w[0], it.y + 1.27, w[1], 0.24, 0.2, 0.34, 0, turn); }
        }
        else if (it.k === "mill") mill(it, at, turn, solid, part);
        else if (it.k === "spin" || it.k === "slide" || it.k === "press" || it.k === "pend") mover(it, at, turn, solid, part);
        else if (it.k === "ice") { const g = new T.PlaneGeometry(2 * p[0], 2 * p[1]); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshPhongMaterial({ color: "#a9e2fb", transparent: true, opacity: 0.72, shininess: 140, specular: "#ffffff" })); m.receiveShadow = true; lay(g, m, 0.006); }
        else if (it.k === "sand") { const g = new T.CircleGeometry(1, 36); g.scale(p[0], p[1], 1); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: { burg: "#b8936a", wueste: "#c4823c", geister: "#5a4630" }[L.theme] || "#f0d592", map: groundTex("sand") })); m.receiveShadow = true; lay(g, m, 0.008); }
        else if (it.k === "pond") { // in a bowl the water stands as high as its shore
          let up = 0; for (let i = 0; i < 16; i++) { const q = at(Math.cos(i / 16 * TAU) * p[0], Math.sin(i / 16 * TAU) * p[1]), c = L.cellAt(q[0], q[1], it.y + 1); if (c && c.ty === 6) up = Math.max(up, C.floorAt(c, q[0], q[1]) - it.y); }
          const g = new T.CircleGeometry(1, 40); g.scale(p[0], p[1], 1); g.rotateX(-Math.PI / 2); const choc = L.theme === "zucker", mt = waves("water", choc ? "#8a4b2d" : "#37c4e0", choc ? "#5c2f1a" : "#1583b8"); mt.uniforms.fc.value.set(look.fog[0]); mt.uniforms.fn.value = look.fog[1]; mt.uniforms.ff.value = look.fog[2]; fluids.push(mt); lay(g, new T.Mesh(g, mt), up + 0.01);
          for (let i = 0; i < 26; i++) { const w = i / 26 * TAU, q = at(Math.cos(w) * p[0], Math.sin(w) * p[1]); solid.add("rock", choc ? "#ffd3e8" : "#c9b48a", q[0], it.y + up, q[1], 0.08, 0.035, 0.08, 0, i, 0); }
        }
        else if (it.k === "wind") { // arrows that drift along; a fan (or bubbles) where it comes from
          const m = L.mats.find((q) => q.it === it), n = Math.max(6, Math.min(44, Math.round(m.hx * m.hz * 12))), wet = L.theme === "tiefsee", frac = (i, q) => (i * q) % 1;
          const mat = new T.MeshBasicMaterial({ color: wet ? "#9ff4ff" : "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }), g = new T.InstancedMesh(geos[wet ? "blob" : "box"].clone(), mat, n), bits = []; g.frustumCulled = false; world.add(g);
          for (let i = 0; i < n; i++) bits.push({ u: (frac(i, 0.618) * 2 - 1) * (m.hx - 0.12), h: wet ? 0.05 + frac(i, 0.37) * 0.4 : 0.04 + frac(i, 0.37) * 0.45, p: frac(i, 0.755), s: 0.7 + frac(i, 0.29) * 0.6 });
          const at0 = it.c, tex = drafts().clone(); tex.needsUpdate = true; worn.push(tex); tex.repeat.set(Math.round(m.hx * 3), Math.round(m.hz * 3));
          const fg = new T.PlaneGeometry(2 * m.hx - 0.16, 2 * m.hz, 2, 24); fg.rotateX(-Math.PI / 2); fg.rotateY(Math.atan2(-m.vx, -m.vz)); { const q = fg.attributes.position; for (let i = 0; i < q.count; i++) { const x = it.x + q.getX(i), z = it.z + q.getZ(i), o = L.cellAt(x, z, it.y + 1) || at0; if (o.sh !== -1) q.setY(i, C.floorAt(o, x, z) - it.y); } }
          const fm = new T.MeshBasicMaterial({ map: tex, color: mat.color, transparent: true, opacity: 0.5, depthWrite: false }), fl = new T.Mesh(fg, fm); fl.position.set(it.x, it.y + 0.011, it.z); world.add(fl);
          const back = (u, v) => [it.x + m.ux * u + m.vx * v, it.z + m.uz * u + m.vz * v], a = Math.atan2(m.vx, m.vz), y = it.y;
          let blades = null;
          if (!wet && !L.cellAt(...back(0, -m.hz - 0.5)) || (!wet && p[0] % 2)) { const f = new T.Group(), q = back(0, -m.hz - 0.2); f.position.set(q[0], y + 0.62, q[1]); f.rotation.y = a; blades = new T.Group(); for (let i = 0; i < 4; i++) { const b = new T.Group(); b.rotation.z = i * Math.PI / 2; b.add(part("box", look.accent, 0, 0.17, 0, 0.13, 0.32, 0.03)); b.children[0].rotation.y = 0.5; blades.add(b); } f.add(part("ring", look.wall[1], 0, 0, 0, 0.4, 0.4, 0.5), blades, part("ball", "#ffffff", 0, 0, 0.03, 0.07)); world.add(f); solid.add("cyl", look.wall[0], q[0], (y + 0.25 + lowOf(y)) / 2, q[1], 0.07, y + 0.25 - lowOf(y), 0.07); }
          let force = 0, was = 0, run = 0;
          moving.push((k) => { const on = P.gust(m, k) ? 1 : 0; force += (on - force) * 0.12; run = (run + Math.max(0, Math.min(40, k - was)) / P.HZ * (0.12 + force * 0.9) * (0.5 + m.up * 0.09)) % 100; was = k; mat.opacity = 0.08 + 0.67 * force; fm.opacity = 0.08 + 0.42 * force; tex.offset.y = -(run * tex.repeat.y) % 1;
            qu.setFromEuler(eu.set(0, a, 0));
            bits.forEach((q, i) => { const v = (q.p + run) % 1, w = back(q.u, (v * 2 - 1) * m.hz), e = Math.min(1, v * 6, (1 - v) * 6) * q.s, c = L.cellAt(w[0], w[1], y + 1); m4.compose(v1.set(w[0], (c && c.sh !== -1 ? C.floorAt(c, w[0], w[1]) : y) + q.h, w[1]), qu, wet ? v2.setScalar(0.045 * e + 0.001) : v2.set(0.018 * e + 0.001, 0.012, (0.12 + 0.2 * force) * e + 0.001)); g.setMatrixAt(i, m4); });
            g.instanceMatrix.needsUpdate = true;
            if (blades) blades.rotation.z = run * 26; });
        }
        else if (it.k === "whirl") { // a disc that turns, with foam along its arms
          const c = L.theme === "geister" ? "#7a2bd0" : L.theme === "tiefsee" || L.theme === "pirat" ? "#1f9fd0" : look.accent, cup = Math.hypot(L.cup.x - it.x, L.cup.z - it.z) < 0.1;
          const g = new T.RingGeometry(cup ? CUP * 1.05 : 0.02, p[0], 48, 10); g.rotateX(-Math.PI / 2);
          const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = it.x + q.getX(i), z = it.z + q.getZ(i), o = L.cellAt(x, z, it.y + 0.8); if (o) q.setY(i, C.floorAt(o, x, z) - it.y); } // follows a bowl
          const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: swirl(c), transparent: true, opacity: 0.62, depthWrite: false })); m.position.set(it.x, it.y + 0.008, it.z); world.add(m); moving.push((k) => { m.rotation.y = -(k / P.HZ) * 1.5; });
        }
        else if (it.k === "boost") {
          const g = new T.PlaneGeometry(1.1, 1.2); g.rotateX(-Math.PI / 2); const t = chevron().clone(); t.needsUpdate = true; t.repeat.set(1, 1); boosts.push(t);
          const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: t })); lay(g, m, 0.009); m.rotation.y = turn - p[0] * Math.PI / 2;
        }
        else if (it.k === "hop") { // a wedge with an arrow
          const m = L.mats.find((q) => q.it === it), a = -Math.atan2(m.uz, m.ux), w = [[-0.24, 0.004], [0.24, 0.13], [0.24, 0]];
          const fr = [-m.hx, m.hx].map((s) => ({ p: [it.x + m.ux * s, it.y, it.z + m.uz * s], x: [m.vx, 0, m.vz], y: [0, 1, 0], low: it.y })); solid.pull(fr, w, ["#ffd23f", "#e0393e"]);
          for (let s = -Math.floor(m.hx / 0.24 - 0.5); s <= m.hx / 0.24 - 0.5; s++) solid.add("box", "#1b1b2a", it.x + m.ux * s * 0.24 + m.vx * 0.05, it.y + 0.088, it.z + m.uz * s * 0.24 + m.vz * 0.05, 0.05, 0.01, 0.24, 0.265, a, 0);
        }
        else if (it.k === "pad") { const g = new T.Group(); g.position.set(it.x, it.y, it.z); const c = L.theme === "weltraum" ? "#ff4fd8" : "#48c9b0"; if (p[2]) { g.rotation.y = turn; g.add(part("box", "#ffffff", 0, 0.01, 0, 2 * p[1], 0.03, 2 * p[2]), part("box", c, 0, 0.02, 0, 2 * p[1] - 0.14, 0.03, 2 * p[2] - 0.14, { emissive: c, emissiveIntensity: 0.25 })); for (let i = -1; i <= 1; i++) g.add(part("box", "#ffffff", 0, 0.03, i * p[2] * 0.5, p[1], 0.02, 0.05)); }
          else { g.add(part("cyl", c, 0, 0.012, 0, 0.42, 0.03, 0.42, { emissive: c, emissiveIntensity: 0.25 }), part("ring", "#ffffff", 0, 0.03, 0, 0.36, 0.36, 0.12)); g.children[1].rotation.x = Math.PI / 2; } world.add(g); springs.set(it, { g, t: 0, pad: true }); }
      }
    }

    // what stands across the lane, different in every world; the slope in front of it lets a ball roll back
    function overs(it, at, turn, solid, glow, glass) {
      const y = it.y, h = it.p[0], w = it.p[1], T0 = L.theme, B = (c, u, hh, v, sx, sy, sz, top, g) => { const q = at(u, v); (g || solid).add("box", c, q[0], y + hh, q[1], sx, sy, sz, 0, turn, 0, top); }, G = (g, c, u, hh, v, sx, sy, sz, rx, ry, rz) => { const q = at(u, v); solid.add(g, c, q[0], y + hh, q[1], sx, sy, sz, rx || 0, turn + (ry || 0), rz || 0); };
      { const e = (it.d + 1) % 4, fr = [-w, w].map((s) => { const q = at(s, 0); return { p: [q[0], y, q[1]], x: [DX[it.d], 0, DZ[it.d]], y: [0, 1, 0], low: y }; }); solid.pull(fr, [[-0.8, 0.004], [-0.13, 0.09]], [look.accent]); }
      if (T0 === "wiese") for (const u of [-0.62, 0, 0.62]) { G("cyl", "#e2b64f", u, 0.225, 0, 0.225, 0.6, 0.225, 0, 0, Math.PI / 2); for (const k of [-0.15, 0.15]) G("cyl", "#9a5a2a", u + k, 0.225, 0, 0.23, 0.03, 0.23, 0, 0, Math.PI / 2); }
      else if (T0 === "pirat") for (let i = 0; i < 4; i++) { const u = -0.69 + i * 0.46; G("cyl", "#8f5a2d", u, h / 2, 0, 0.2, h, 0.2); for (const k of [0.1, 0.35]) G("cyl", "#4a4a52", u, k, 0, 0.208, 0.04, 0.208); }
      else if (T0 === "winter") { B("#e6f0fb", 0, h / 2, 0, 2 * w, h, 0.28, "#ffffff"); for (let i = 0; i < 7; i++) G("ball", "#ffffff", -0.78 + i * 0.26, h, 0, 0.15, 0.08, 0.16); }
      else if (T0 === "burg") { B(look.wall[0], 0, h / 2, 0, 2 * w, h, 0.26, look.wall[1]); for (let i = 0; i < 6; i++) G("cone6", "#c9c9d6", -0.75 + i * 0.3, h + 0.05, 0, 0.05, 0.16, 0.05); }
      else if (T0 === "weltraum") { for (const s of [-1, 1]) B("#4b3fb0", s * w, h / 2, 0, 0.1, h + 0.06, 0.26); for (let i = 0; i < 4; i++) B("#ff4fd8", 0, 0.08 + i * 0.12, 0, 2 * w, 0.035, 0.035, null, glow); }
      else if (T0 === "zucker") { B("#6b3a20", 0, h / 2, 0, 2 * w, h, 0.26, "#8a4b2d"); for (let i = 0; i < 6; i++) for (const k of [0.12, 0.33]) B("#a3623c", -0.76 + i * 0.304, k, 0, 0.25, 0.16, 0.29); }
      else if (T0 === "tiefsee") { G("cyl", "#7a4a2c", 0, h * 0.5, 0, h * 0.5, 2 * w, h * 0.5, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) { const u = -0.7 + i * 0.35; G("ball", ["#ff5fb0", "#ff9a3d", "#b06bff"][i % 3], u, h * 0.92, 0, 0.1, 0.08, 0.1); } }
      else if (T0 === "olymp") { B("#e9ecf3", 0, h * 0.42, 0, 2 * w, h * 0.84, 0.24, "#ffffff"); B("#3a78cf", 0, h * 0.62, 0, 2 * w + 0.01, 0.07, 0.26); B("#ffffff", 0, h * 0.93, 0, 2 * w + 0.04, h * 0.14, 0.3); }
      else if (T0 === "huepf") for (let i = 0; i < 5; i++) G("ball", ["#ff4f9a", "#ffd23f", "#3f8bff", "#7ddc4a", "#7b4bd0"][i], -0.72 + i * 0.36, h * 0.5, 0, 0.2, h * 0.52, 0.17);
      else if (T0 === "geister") for (let i = 0; i < 4; i++) { const u = -0.69 + i * 0.46; G("ball", "#f07a1c", u, h * 0.42, 0, 0.23, h * 0.44, 0.18); G("cyl6", "#4d7d3a", u, h * 0.92, 0, 0.03, 0.12, 0.03); for (const s of [-1, 1]) { const q = at(u + s * 0.08, -0.165); glow.add("box", "#ffe27a", q[0], y + h * 0.52, q[1], 0.05, 0.06, 0.03, 0, turn); } const q = at(u, -0.17); glow.add("box", "#ffe27a", q[0], y + h * 0.3, q[1], 0.16, 0.04, 0.03, 0, turn); }
      else if (T0 === "museum") { B("#4a3322", 0, 0.06, 0, 2 * w, 0.12, 0.3); B("#cfe6ee", 0, h / 2 + 0.05, 0, 2 * w, h - 0.1, 0.26, null, glass); B("#d9b25a", 0, h, 0, 2 * w + 0.02, 0.025, 0.29); ["#c8643c", "#ffd23f", "#2f6f8f", "#e8e0d0", "#48c9b0"].forEach((c, i) => G(["ball", "cone6", "cyl6", "rock", "ring"][i], c, -0.68 + i * 0.34, 0.24, 0, 0.09, 0.13, 0.09)); }
      else for (let i = 0; i < 5; i++) { const u = -0.72 + i * 0.36; G("cyl", "#3f9a4a", u, h * 0.42, 0, 0.1, h * 0.84, 0.1); G("ball", "#6cc266", u, h * 0.86, 0, 0.1); if (i % 2) G("ball", "#ff6f91", u, h * 0.98, 0, 0.05); else for (const s of [-1, 1]) G("ball", "#6cc266", u + s * 0.12, h * 0.55, 0, 0.055, 0.09, 0.055); }
    }

    function mill(it, at, turn, solid, part) {
      const y = it.y, body = L.theme === "zucker" ? "#ffd3e8" : "#f4e6cf";
      for (const s of [-1, 1]) { const q = at(s * 0.69, 0.1); solid.add("box", body, q[0], y + 0.42, q[1], 0.62, 0.86, 0.68, 0, turn, 0, "#fff8ea"); }
      const m = at(0, 0.1); solid.add("box", body, m[0], y + 1.2, m[1], 1.9, 0.72, 0.68, 0, turn); solid.add("box", "#8a5a34", m[0], y + 0.85, m[1], 0.86, 0.09, 0.74, 0, turn);
      solid.add("cone6", "#c0392b", m[0], y + 2, m[1], 1.25, 0.9, 0.72, 0, turn); const w = at(0, -0.26); for (const u of [-0.55, 0.55]) { const q = at(u, -0.25); solid.add("box", "#5cc8ff", q[0], y + 1.3, q[1], 0.24, 0.26, 0.04, 0, turn); }
      const h = at(0, -0.42), g = new T.Group(), mv = L.movers.find((q) => q.it === it); g.position.set(h[0], y + 1.35, h[1]); g.rotation.y = turn;
      const rot = new T.Group(); for (let i = 0; i < 4; i++) { const b = new T.Group(); b.rotation.z = i * Math.PI / 2; b.add(part("box", "#8a5a34", 0, -0.65, 0, 0.06, 1.3, 0.05), part("box", "#ffffff", 0.09, -0.78, 0.01, 0.2, 0.95, 0.025)); rot.add(b); }
      rot.add(part("cyl", "#5b3418", 0, 0, 0, 0.1, 0.16, 0.1)); rot.children[4].rotation.x = Math.PI / 2; g.add(rot); world.add(g);
      moving.push((k) => { rot.rotation.z = (mv.ph + k / P.HZ * mv.f) * TAU; }); // the blade that points down moves to the right, as in physics.js
    }
    function mover(it, at, turn, solid, part) {
      const mv = L.movers.find((q) => q.it === it), g = new T.Group(), y = it.y, ac = look.accent; g.position.set(it.x, y, it.z); g.rotation.y = turn; world.add(g);
      if (it.k === "spin") {
        solid.add("cyl", look.wall[0], it.x, y + 0.2, it.z, 0.12, 0.42, 0.12, 0, 0, 0, look.wall[1]);
        const bar = part("box", ac, 0, 0.17, 0, 2 * mv.len, 0.2, 0.14); g.add(bar); for (const s of [-1, 1]) g.add(part("ball", "#ffffff", s * mv.len, 0.17, 0, 0.1));
        for (let i = -3; i <= 3; i += 2) g.add(part("box", "#ffffff", i * mv.len / 4, 0.17, 0, mv.len / 8, 0.205, 0.145));
        moving.push((k) => { g.rotation.y = turn + (mv.ph + k / P.HZ * mv.f) * TAU; });
        return;
      }
      if (it.k === "slide") {
        const b = new T.Group(); g.add(b); const pen = L.theme === "winter";
        if (pen) { b.add(part("ball", "#22283a", 0, 0.26, 0, 0.26, 0.3, 0.17), part("ball", "#ffffff", 0, 0.22, 0.05, 0.19, 0.24, 0.14), part("ball", "#22283a", 0, 0.62, 0, 0.17), part("cone", "#ff8a1f", 0, 0.6, 0.2, 0.05, 0.16, 0.05), part("box", "#ff8a1f", 0, 0.02, 0.05, 0.34, 0.04, 0.2)); b.children[3].rotation.x = Math.PI / 2; for (const s of [-1, 1]) b.add(part("ball", "#ffffff", s * 0.07, 0.67, 0.13, 0.035)); }
        else if (L.theme === "geister") { const w = { emissive: "#8fb8ff", emissiveIntensity: 0.55 }; b.add(part("cyl", "#eef2ff", 0, 0.24, 0, 0.27, 0.36, 0.14, w), part("ball", "#eef2ff", 0, 0.42, 0, 0.27, 0.27, 0.14, w)); for (const s of [-1, 0, 1]) b.add(part("ball", "#eef2ff", s * 0.18, 0.07, 0, 0.09, 0.07, 0.1, w)); for (const z of [-1, 1]) { for (const s of [-1, 1]) b.add(part("ball", "#1d1330", s * 0.09, 0.47, z * 0.12, 0.045, 0.065, 0.03)); b.add(part("ball", "#1d1330", 0, 0.34, z * 0.13, 0.04, 0.05, 0.02)); } }
        else if (L.theme === "tiefsee") { b.add(part("ball", "#ff9a3d", 0, 0.24, 0, 0.3, 0.2, 0.13), part("ball", "#ffffff", 0.05, 0.24, 0, 0.055, 0.19, 0.136), part("cone", "#ff7a1f", -0.34, 0.24, 0, 0.16, 0.2, 0.05), part("box", "#ff7a1f", 0, 0.42, 0, 0.18, 0.12, 0.04)); b.children[2].rotation.z = -Math.PI / 2; for (const s of [-1, 1]) b.add(part("ball", "#ffffff", 0.19, 0.29, s * 0.09, 0.045), part("ball", "#14142a", 0.21, 0.29, s * 0.115, 0.025)); }
        else b.add(part("box", L.theme === "pirat" ? "#8f5a2d" : ac, 0, 0.17, 0, 2 * mv.hx, 0.34, 2 * mv.hz), part("box", "#ffffff", 0, 0.2, 0, 2 * mv.hx + 0.012, 0.07, 2 * mv.hz + 0.012));
        const rail = at(0, 0); solid.add("box", "#3a3a48", rail[0], y + 0.004, rail[1], 2 * (mv.amp + mv.hx) - 0.1, 0.012, 0.08, 0, turn);
        moving.push((k) => { const t = mv.ph + k / P.HZ * mv.f; b.position.x = mv.amp * C.sinT(t); if (L && L.theme === "tiefsee") b.scale.x = C.cosT(t) < 0 ? -1 : 1; if (L && L.theme === "geister") b.position.y = 0.04 + Math.sin(k * 0.02) * 0.03; if (pen) b.rotation.z = Math.sin(k * 0.05) * 0.12; });
        return;
      }
      if (it.k === "press" && L.theme === "tiefsee") { // the jaws of a shark
        const jaw = (p, up) => { for (let i = 0; i <= 12; i++) { const w = i / 12 * Math.PI, u = Math.cos(w) * 1.02, h = Math.sin(w) * 0.85; if (i < 12) { const w2 = (i + 1) / 12 * Math.PI, a = at(u, 0), b = at(Math.cos(w2) * 1.02, 0); bone(p, "#efe6cf", a[0], y + 0.55 + h, a[1], b[0], y + 0.55 + Math.sin(w2) * 0.85, b[1], 0.1); } } };
        jaw(solid); for (const s of [-1, 1]) { const q = at(s * 1.02, 0); solid.add("cyl", "#d8cbae", q[0], y + 0.2, q[1], 0.11, 0.8, 0.11); }
        const b = new T.Group(); b.add(part("box", "#e08a9a", 0, 0.46, 0, 1.76, 0.16, 0.36)); for (let i = -4; i <= 4; i++) { b.add(part("cone6", "#ffffff", i * 0.2, 0.2, 0.1, 0.09, -0.4, 0.06), part("cone6", "#f4eddc", i * 0.2 + 0.1 * (i < 4 ? 1 : 0), 0.24, -0.1, 0.08, -0.34, 0.05)); } g.add(b);
        for (let i = -4; i <= 4; i++) { const q = at(i * 0.21, 0); const m = Math.sqrt(Math.max(0, 1 - (i * 0.21) ** 2)); solid.add("cone6", "#ffffff", q[0], y + 0.5 + m * 0.85 - 0.08, q[1], 0.07, -0.26, 0.06); }
        moving.push((k) => { const s = C.sinT(mv.ph + k / P.HZ * mv.f), up = s < -0.2 ? 0 : s > 0.2 ? 1 : (s + 0.2) * 2.5; b.position.y = 0.02 + 0.8 * up * up * (3 - 2 * up); });
        return;
      }
      if (it.k === "press") {
        for (const s of [-1, 1]) { const q = at(s * 1.02, 0); solid.add("box", look.wall[0], q[0], y + 0.95, q[1], 0.2, 2, 0.6, 0, turn, 0, look.wall[1]); }
        const q = at(0, 0); solid.add("box", look.wall[0], q[0], y + 1.95, q[1], 2.24, 0.24, 0.62, 0, turn);
        const b = new T.Group(); b.add(part("box", "#4a4a55", 0, 0.5, 0, 1.76, 0.24, 0.42)); for (let i = -3; i <= 3; i++) b.add(part("box", "#6f6f7d", i * 0.25, 0.3, 0, 0.09, 0.6, 0.09), part("cone6", "#c9c9d6", i * 0.25, 0.06, 0, 0.07, -0.14, 0.07)); g.add(b);
        moving.push((k) => { const s = C.sinT(mv.ph + k / P.HZ * mv.f), up = s < -0.2 ? 0 : s > 0.2 ? 1 : (s + 0.2) * 2.5; b.position.y = 0.02 + 0.8 * up * up * (3 - 2 * up); });
        return;
      }
      // pendulum
      for (const s of [-1, 1]) { const q = at(s * 1.02, 0); solid.add("box", look.wall[0], q[0], y + 1.1, q[1], 0.16, 2.4, 0.2, 0, turn); }
      const q = at(0, 0); solid.add("box", look.wall[1], q[0], y + 2.3, q[1], 2.3, 0.16, 0.24, 0, turn);
      const arm = new T.Group(); arm.position.y = 2.3; arm.add(part("cyl6", "#3d3a46", 0, -1, 0, 0.03, 2, 0.03), L.theme === "huepf" ? part("cyl", "#ff4f9a", 0, -2, 0, 0.25, 0.3, 0.25) : L.theme === "geister" ? part("ball", "#f07a1c", 0, -2, 0, 0.27, 0.23, 0.27, { emissive: "#7a2c00" }) : part(L.theme === "winter" ? "ball" : "blob", L.theme === "winter" ? "#ffffff" : "#4a4a55", 0, -2, 0, 0.24)); g.add(arm);
      if (L.theme === "huepf") { arm.children[1].rotation.x = Math.PI / 2; for (const s of [-1, 1]) { const m = part("cyl", "#ffd23f", 0, -2, s * 0.155, 0.19, 0.02, 0.19), q = part("rock", "#ffffff", 0, -2, s * 0.165, 0.1, 0.1, 0.02); m.rotation.x = Math.PI / 2; arm.add(m, q); } }
      else if (L.theme === "geister") for (const s of [-1, 1]) { for (const u of [-1, 1]) arm.add(part("cone6", "#ffe27a", u * 0.09, -1.95, s * 0.24, 0.05, 0.09, 0.03, { emissive: "#ffc23f" })); arm.add(part("box", "#ffe27a", 0, -2.07, s * 0.25, 0.2, 0.04, 0.02, { emissive: "#ffc23f" })); }
      else if (L.theme !== "winter") for (let i = 0; i < 6; i++) { const a = i * TAU / 6; arm.add(part("cone6", "#c9c9d6", Math.cos(a) * 0.26, -2 + Math.sin(a) * 0.26, 0, 0.05, 0.14, 0.05)); arm.children[arm.children.length - 1].rotation.z = a - Math.PI / 2; }
      moving.push((k) => { arm.rotation.z = Math.asin(Math.max(-1, Math.min(1, mv.amp * C.sinT(mv.ph + k / P.HZ * mv.f) / 2))); });
    }

    function rails(solid, glow, glass) {
      for (const q of L.rails) {
        const e = (q.d + 1) % 4, ex = [DX[e], 0, DZ[e]];
        if (q.k === "loop") {
          const f = q.pts.map((p, i) => { const a = q.pts[Math.max(0, i - 1)], b = q.pts[Math.min(q.pts.length - 1, i + 1)]; v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); v2.set(ex[0], 0, ex[2]); v3.crossVectors(v2, v1).normalize(); const n = [v3.x, v3.y, v3.z]; return { p: [p[0] - n[0] * (R + 0.012), p[1] - n[1] * (R + 0.012), p[2] - n[2] * (R + 0.012)], x: ex, y: n, low: 0 }; });
          solid.pull(f, [[-0.26, -0.04], [-0.26, 0.11], [-0.21, 0.11], [-0.21, 0], [0.21, 0], [0.21, 0.11], [0.26, 0.11], [0.26, -0.04], [-0.26, -0.04]], [look.accent, "#ffffff", look.accent, look.floor[1], look.accent, "#ffffff", look.accent, look.accent], null);
          if (look.glow) glow.pull(f, [[-0.26, 0.12], [-0.21, 0.12]], ["#58f0ff"]).pull(f, [[0.21, 0.12], [0.26, 0.12]], ["#58f0ff"]);
        } else if (q.k === "pipe") { // the shortcut: golden, high over the course
          const N = q.pts.length - 1, f = q.pts.map((p, i) => { const a = q.pts[Math.max(0, i - 1)], b = q.pts[Math.min(N, i + 1)]; v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); v2.set(-v1.z, 0, v1.x).normalize(); v3.crossVectors(v2, v1).normalize(); return { p: [p[0], p[1] + 0.05, p[2]], x: [v2.x, 0, v2.z], y: [v3.x, v3.y, v3.z], low: 0, yaw: Math.atan2(-v1.x, -v1.z), up: Math.asin(v1.y) }; });
          const ring = []; for (let i = 0; i <= 14; i++) ring.push([Math.cos(i / 14 * TAU) * 0.18, Math.sin(i / 14 * TAU) * 0.18]);
          glass.pull(f, ring, ["#ffd23f"]);
          for (let i = 0; i <= N; i += 9) { const w = f[i], big = i === 0 || i === N; m4.makeRotationFromEuler(eu.set(w.up, w.yaw, 0, "YXZ")); m4.scale(v2.set(big ? 0.24 : 0.185, big ? 0.24 : 0.185, big ? 0.34 : 0.25)); m4.setPosition(w.p[0], w.p[1] + (big ? 0.04 : 0), w.p[2]); solid.put(geos.ring, big ? "#ffb300" : "#ffe27a", m4); }
        } else if (q.k === "tube") {
          const f = q.pts.map((p, i) => { const a = q.pts[Math.max(0, i - 1)], b = q.pts[Math.min(q.pts.length - 1, i + 1)]; v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); v2.set(ex[0], 0, ex[2]); v3.crossVectors(v2, v1).normalize(); return { p: [p[0], p[1] + 0.05, p[2]], x: ex, y: [v3.x, v3.y, v3.z], low: 0 }; });
          const ring = []; for (let i = 0; i <= 16; i++) ring.push([Math.cos(i / 16 * TAU) * 0.2, Math.sin(i / 16 * TAU) * 0.2]);
          glass.pull(f, ring, ["#bfeaff"]);
          for (let i = 0; i < f.length; i += 6) { const w = f[i], slope = i ? Math.atan2(q.pts[i][1] - q.pts[i - 1][1], q.ds) : 0; m4.makeRotationFromEuler(eu.set(slope, -q.d * Math.PI / 2, 0, "YXZ")); m4.scale(v2.set(0.205, 0.205, 0.3)); m4.setPosition(w.p[0], w.p[1], w.p[2]); solid.put(geos.ring, i % 12 ? "#ffffff" : look.accent, m4); }
        } else if (q.k === "portal") {
          for (const [x, y, z, c, o] of [[q.gx, q.gy + 0.42, q.gz, "#ff9d2e", q.d], [q.to[0], q.to[1] + 0.32, q.to[2], "#3fa9ff", q.out]]) {
            const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = -o * Math.PI / 2;
            const disc = new T.Mesh(new T.CircleGeometry(0.46, 32), new T.MeshBasicMaterial({ map: swirl(c), transparent: true, opacity: 0.9, side: T.DoubleSide })), rim = new T.Mesh(geos.ring.clone(), new T.MeshBasicMaterial({ color: c })); rim.scale.set(0.47, 0.47, 0.4); g.add(disc, rim); world.add(g); spins.push(disc);
          }
        } else if (q.k === "cannon") {
          const a = -q.d * Math.PI / 2, u = (s, v) => [q.gx + s * DX[e] + v * DX[q.d], q.gz + s * DZ[e] + v * DZ[q.d]], y = q.gy, b = u(0, 0.32);
          m4.makeRotationFromEuler(eu.set(-Math.PI / 2 + 0.85, a, 0, "YXZ")); m4.scale(v2.set(0.26, 1.35, 0.26)); m4.setPosition(b[0], y + 0.52, b[1]); solid.put(geos.taper, "#24242e", m4, "#4a4a5a");
          const tip = u(0, 0.78); m4.makeRotationFromEuler(eu.set(0.85, a, 0, "YXZ")); m4.scale(v2.set(0.2, 0.2, 0.3)); m4.setPosition(tip[0], y + 0.95, tip[1]); solid.put(geos.ring, "#f2c230", m4);
          for (const s of [-1, 1]) { const w = u(s * 0.34, 0.3); solid.add("cyl", "#7a4526", w[0], y + 0.26, w[1], 0.27, 0.1, 0.27, 0, a, Math.PI / 2); solid.add("cyl", "#f2c230", w[0], y + 0.26, w[1], 0.07, 0.13, 0.07, 0, a, Math.PI / 2); }
          const m = u(0, -0.02); m4.makeRotationFromEuler(eu.set(0, a, 0)); m4.scale(v2.set(0.22, 0.22, 0.4)); m4.setPosition(m[0], y + 0.2, m[1]); solid.put(geos.ring, "#f2c230", m4);
        }
      }
    }

    function ground(solid) {
      const [kind, a, b] = look.ground, B = L.box, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
      if (kind === "void") return;
      if (kind === "water" || kind === "lava" || kind === "ooze") { const g = new T.PlaneGeometry(360, 360); g.rotateX(-Math.PI / 2); const m = waves(kind === "ooze" ? "lava" : kind, a, b); m.uniforms.fc.value.set(look.fog[0]); m.uniforms.fn.value = look.fog[1]; m.uniforms.ff.value = look.fog[2]; fluids.push(m); const q = new T.Mesh(g, m); q.position.set(cx, L.ground, cz); q.renderOrder = 1; world.add(q); return; } // what lies behind everything comes last: hidden parts of it cost nothing
      if (kind === "hall") {
        const w = B.x1 - B.x0 + 44, d = B.z1 - B.z0 + 44, tex = paint("parquet", 256, (g, s) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const q = s / 8, k = (i + j) % 2; for (let n = 0; n < 4; n++) { g.fillStyle = ["#9c6a42", "#8f5e39", "#a5734a", "#875733"][(i * 3 + j * 5 + n) % 4]; if (k) g.fillRect(i * q, j * q + n * q / 4, q - 1, q / 4 - 1); else g.fillRect(i * q + n * q / 4, j * q, q / 4 - 1, q - 1); } } }).clone(); tex.repeat.set(w / 5, d / 5); tex.needsUpdate = true;
        const f = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshPhongMaterial({ map: tex, shininess: 60, specular: "#4a3a2a" })); f.position.set(cx, L.ground, cz); f.receiveShadow = true; f.renderOrder = 1; soft(f.material); world.add(f);
        const inside = Pile(), hgt = 13, flat = new T.PlaneGeometry(1, 1), y = L.ground;
        for (const [px, pz, t, len] of [[cx, cz - d / 2, 0, w], [cx, cz + d / 2, Math.PI, w], [cx - w / 2, cz, Math.PI / 2, d], [cx + w / 2, cz, -Math.PI / 2, d]]) {
          const nx = Math.sin(t), nz = Math.cos(t), tx = Math.cos(t), tz = -Math.sin(t), q = (c, u, h, sx, sy, o) => { m4.compose(v1.set(px + tx * u + nx * o, y + h, pz + tz * u + nz * o), qu.setFromEuler(eu.set(0, t, 0)), v2.set(sx, sy, 1)); inside.put(flat, c, m4); };
          q("#7c2f3a", 0, hgt / 2, len, hgt, 0); q("#4a2f20", 0, 1.2, len, 2.4, 0.03); q("#d9b25a", 0, 2.45, len, 0.14, 0.05); q("#efe4cf", 0, hgt - 0.5, len, 1, 0.05);
          for (let u = -len / 2 + 4; u < len / 2 - 3; u += 6.5) { const a = 2.4 + rnd() * 1.6, h = 2.6 + rnd() * 1.6, c = ["#3f7fae", "#4f8a55", "#c98a3a", "#8a4f7a", "#d9c29a", "#a33b3b"]; q("#d9b25a", u, 6.2, a + 0.45, h + 0.45, 0.08); const k = rnd() * 6 | 0; q(c[k], u, 6.2, a, h, 0.1); q(c[(k + 2) % 6], u, 6.2 - h * 0.28, a, h * 0.44, 0.12); q(c[(k + 4) % 6], u + a * (rnd() - 0.5) * 0.5, 6.2 + h * 0.12, a * 0.28, a * 0.28, 0.14); }
        }
        const m = inside.mesh(new T.MeshLambertMaterial({ vertexColors: true }), false); m.receiveShadow = false; world.add(m); return;
      }
      const N = 90, W = 240, g = new T.PlaneGeometry(W, W, N, N); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, uv = g.attributes.uv, col = [], ca = new T.Color(a), cb = new T.Color(b), s1 = rnd() * 9;
      for (let i = 0; i < p.count; i++) { // the grid is finer near the course; hills only begin behind it
        const x = Math.sign(p.getX(i)) * Math.pow(Math.abs(p.getX(i)) / 120, 1.6) * 120, z = Math.sign(p.getZ(i)) * Math.pow(Math.abs(p.getZ(i)) / 120, 1.6) * 120, d = Math.max(0, away(cx + x, cz + z) - 5), h = d * 0.05 * (1.2 + Math.sin(x * 0.16 + s1) + Math.cos(z * 0.13 - s1)) + (d > 30 ? (d - 30) * 0.06 : 0);
        p.setXYZ(i, x, h, z); uv.setXY(i, x / 6, z / 6); const t = 0.5 + 0.5 * Math.sin(x * 0.5 + Math.sin(z * 0.4) * 2) * Math.cos(z * 0.33); col.push(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
      }
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      let m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, map: groundTex(L.theme) })); m.position.set(cx, L.ground, cz); m.receiveShadow = true; m.renderOrder = 1; soft(m.material); m = tiles(m); world.add(m);
      ground.h = (x, z) => { const d = Math.max(0, away(x, z) - 5); return d * 0.05 * (1.2 + Math.sin((x - cx) * 0.16 + s1) + Math.cos((z - cz) * 0.13 - s1)) + (d > 30 ? (d - 30) * 0.06 : 0); };
    }
    // how far a point is from the nearest piece of lane
    function away(x, z) { let m = 1e9; for (const c of L.cells) { const dx = Math.max(0, Math.abs(x - 2 * c.x) - 1), dz = Math.max(0, Math.abs(z - 2 * c.z) - 1), d = dx * dx + dz * dz; if (d < m) m = d; } return Math.sqrt(m); }
    function decor(solid, glow) {
      const B = L.box, land = look.ground[0] === "seabed" || look.ground[0] === "mist" || look.ground[0] === "grass" || look.ground[0] === "sand" || look.ground[0] === "snow" || look.ground[0] === "cream", taken = L.items.filter((it) => it.k === "board" || it.k === "prop" || it.k === "in").map((it) => [it.x, it.z, 1.6]);
      for (const [name, n, s0, s1, room, out] of DECOR[L.theme]) for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
        const x = B.x0 - out + rnd() * (B.x1 - B.x0 + 2 * out), z = B.z0 - out + rnd() * (B.z1 - B.z0 + 2 * out), s = s0 + rnd() * (s1 - s0), d = away(x, z), big = room > 1.9;
        if (name !== "flower" && Math.hypot(x - L.tee.x + 3 * DX[L.tee.d], z - L.tee.z + 3 * DZ[L.tee.d]) < 4.2) continue; // the camera stands there first
        if (d < room - 0.4 + (big ? s * 0.6 : -0.6) || (big && taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < room * 0.55 + q[2] * 0.4))) continue;
        if (big) taken.push([x, z, room]);
        far = 1 / (1 + Math.max(0, d - 2) / 12); PROPS[name](solid, x, L.ground + (land && ground.h ? ground.h(x, z) : 0), z, s, glow); i++;
      }
      far = 1;
      if (look.clouds) for (let i = 0; i < 9; i++) { const w = rnd() * TAU, r = 55 + rnd() * 45, x = Math.cos(w) * r, z = Math.sin(w) * r, y = 20 + rnd() * 16; for (let j = 0; j < 4; j++) glow.add("blob", L.theme === "zucker" ? "#ffe3f1" : "#ffffff", x + (j - 1.5) * 4, y + (j % 2) * 1.4, z, 4 + rnd() * 2, 2.4, 3); }
    }
    function flakes(cx, cz, r) {
      const n = 260, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = cx + (rnd() - 0.5) * 2.6 * r; pos[i * 3 + 1] = L.ground + rnd() * 11; pos[i * 3 + 2] = cz + (rnd() - 0.5) * 2.6 * r; }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); const m = new T.Points(g, new T.PointsMaterial({ color: look.drift ? look.drift[0] : look.glow ? "#9fe8ff" : "#ffffff", size: look.drift ? look.drift[1] : look.glow ? 0.05 : 0.09, transparent: true, opacity: 0.85 })); if (look.lit) { m.material.map = halo(); m.material.blending = T.AdditiveBlending; m.material.depthWrite = false; m.material.size = 0.2; } m.frustumCulled = false; return m;
    }

    // ---------- balls, shadows, trails, effects, the aiming arrow ----------
    const balls = [], ballGeo = new T.SphereGeometry(R, 32, 22), shadeGeo = new T.CircleGeometry(R * 1.05, 20); shadeGeo.rotateX(-Math.PI / 2);
    const TRAIL = 26;
    const halo = () => paint("ballhalo", 128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, "#fff"); r.addColorStop(0.3, "#666"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, s, s); }, false);
    function ballOf(i, color) {
      let b = balls[i];
      if (!b) {
        b = balls[i] = { m: new T.Mesh(ballGeo, new T.MeshPhongMaterial({ shininess: 55, specular: "#555", bumpMap: ballBump(), bumpScale: 0.6, emissive: "#2c2e33" })), s: new T.Mesh(shadeGeo, new T.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35, depthWrite: false })), pts: [], color: null };
        b.m.castShadow = true; b.m.layers.enable(MOVES);
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(TRAIL * 8), 4).setUsage(T.DynamicDrawUsage));
        const id = []; for (let j = 0; j < TRAIL - 1; j++) id.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); g.setIndex(id);
        b.t = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); b.t.frustumCulled = false;
        scene.add(b.m, b.s, b.t);
      }
      if (b.color !== color) { warm = true; b.color = color; b.m.material.map = ballTex(color); b.m.material.needsUpdate = true; b.c3 = new T.Color(color); }
      return b;
    }
    const upV = new T.Vector3(0, 1, 0), flat = (o, x, z, y) => { // lay a disc on the floor, slopes too
      const c = L.cellAt(x, z, y); v3.set(0, 1, 0);
      if (c && c.ty && C.hasFloor(c, ...C.local(c, x, z))) { const [u, v] = C.local(c, x, z), e = (c.d + 1) % 4; C.shape(c, u, v); v3.set(-(C.SL.u * DX[e] + C.SL.v * DX[c.d]), 1, -(C.SL.u * DZ[e] + C.SL.v * DZ[c.d])).normalize(); }
      o.quaternion.setFromUnitVectors(upV, v3);
    };
    function drawBalls(list) {
      for (let i = list.length; i < balls.length; i++) { balls[i].m.visible = balls[i].s.visible = balls[i].t.visible = false; balls[i].pts.length = 0; }
      list.forEach((q, i) => {
        const b = ballOf(i, q.color), on = !q.hide;
        b.m.visible = b.s.visible = on; b.t.visible = on;
        if (!on) { b.pts.length = 0; return; }
        b.m.position.set(q.x, q.y, q.z); if (q.q) b.m.quaternion.copy(q.q);
        const c = L.cellAt(q.x, q.z, q.y), [u, v] = c ? C.local(c, q.x, q.z) : [0, 0], fl = c && C.hasFloor(c, u, v) ? C.floorAt(c, q.x, q.z) : L.ground, h = q.y - R - fl;
        b.s.position.set(q.x, fl + 0.014, q.z); flat(b.s, q.x, q.z, q.y); 
        if (!!look.lit !== !!b.lit) { // in the dark the ball glows and throws light instead of a shadow
          b.lit = look.lit; const m = b.s.material; m.map = look.lit ? halo() : null; m.color.set(look.lit || "#000"); m.blending = look.lit ? T.AdditiveBlending : T.NormalBlending; m.needsUpdate = true; b.m.material.emissive.set(look.lit ? "#8296bc" : "#2c2e33"); b.s.scale.setScalar(1);
        }
        if (look.lit) { b.s.scale.setScalar(12); b.s.material.opacity = h > -0.05 && h < 4 ? 0.6 * (1 - h / 4) : 0; }
        else b.s.material.opacity = h > -0.05 && h < 4 ? 0.42 * (1 - h / 5) * (h > 0.04 || !c ? 1 : 0.5) : 0;
        const last = b.pts[0]; if (!last || Math.hypot(last[0] - q.x, last[1] - q.y, last[2] - q.z) > 0.04) { if (last && Math.hypot(last[0] - q.x, last[1] - q.y, last[2] - q.z) > 1.2) b.pts.length = 0; b.pts.unshift([q.x, q.y, q.z]); if (b.pts.length > TRAIL) b.pts.pop(); } else if (b.pts.length > 1) b.pts.pop();
        const p = b.t.geometry.attributes.position, k = b.t.geometry.attributes.color, n = b.pts.length;
        for (let j = 0; j < TRAIL; j++) {
          const a = b.pts[Math.min(j, n - 1)], z = b.pts[Math.min(j + 1, n - 1)], y = b.pts[Math.max(0, Math.min(j - 1, n - 1))]; let dx = y[0] - z[0], dz = y[2] - z[2]; const l = Math.hypot(dx, dz) || 1, w = R * 0.75 * (1 - j / TRAIL); dx = dx / l * w; dz = dz / l * w;
          p.setXYZ(j * 2, a[0] - dz, a[1] - 0.02, a[2] + dx); p.setXYZ(j * 2 + 1, a[0] + dz, a[1] - 0.02, a[2] - dx); const al = n > 3 ? 0.5 * (1 - j / Math.max(4, n)) : 0; k.setXYZW(j * 2, b.c3.r, b.c3.g, b.c3.b, Math.max(0, al)); k.setXYZW(j * 2 + 1, b.c3.r, b.c3.g, b.c3.b, Math.max(0, al));
        }
        p.needsUpdate = k.needsUpdate = true;
      });
    }

    const BITS = 240, bits = [], bitMesh = new T.InstancedMesh(new T.BoxGeometry(0.06, 0.06, 0.02), new T.MeshBasicMaterial(), BITS); bitMesh.frustumCulled = false; bitMesh.count = 0; scene.add(bitMesh);
    for (let i = 0; i < BITS; i++) bitMesh.setColorAt(i, white);
    // confetti, splashes, sparks: n little pieces from a point
    function burst(x, y, z, n, cols, up, wide, size) { for (let i = 0; i < n && bits.length < BITS; i++) { const a = Math.random() * TAU, s = Math.random() * wide; bits.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * s, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: 0.7 + Math.random() * 0.9, c: cols[i % cols.length], s: size || 1 }); } }
    function drawBits(dt) {
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t > b.life) { bits.splice(i, 1); continue; } b.vy -= 7 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; }
      bitMesh.count = bits.length;
      bits.forEach((b, i) => { const s = b.s * Math.min(1, (b.life - b.t) * 4); m4.compose(v1.set(b.x, b.y, b.z), qu.setFromEuler(eu.set(b.a, b.a * 0.7, b.a * 0.4)), v2.set(s, s, s)); bitMesh.setMatrixAt(i, m4); bitMesh.setColorAt(i, c1.set(b.c)); });
      if (bits.length) { bitMesh.instanceMatrix.needsUpdate = true; bitMesh.instanceColor.needsUpdate = true; }
    }

    // the arrow lies on the floor in front of the ball: longer and redder with more power
    const DOTS = 16, arrowMesh = new T.InstancedMesh(new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false }), DOTS), tip = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide, depthTest: false, transparent: true }));
    tip.geometry.setAttribute("position", new T.Float32BufferAttribute([0, 0, -0.2, -0.15, 0, 0.08, 0.15, 0, 0.08], 3)); arrowMesh.frustumCulled = tip.frustumCulled = false; arrowMesh.count = 0; tip.visible = false; arrowMesh.renderOrder = 4; tip.renderOrder = 5; arrowMesh.material.depthTest = false;
    for (let i = 0; i < DOTS; i++) arrowMesh.setColorAt(i, white);
    scene.add(arrowMesh, tip);
    const ring = new T.Mesh(new T.RingGeometry(R * 1.5, R * 1.9, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.8, depthWrite: false })); ring.visible = false; scene.add(ring);
    function arrow(o) { // null or { x, y, z, dx, dz, p, ready }
      const on = !!o && o.p > 0.005; arrowMesh.count = 0; tip.visible = on; ring.visible = !!o && !!o.ready;
      if (o && o.ready) { const s = 1 + 0.12 * Math.sin(performance.now() / 260); const c = L.cellAt(o.x, o.z, o.y); ring.position.set(o.x, (c ? C.floorAt(c, o.x, o.z) : o.y - R) + 0.018, o.z); ring.scale.set(s, 1, s); flat(ring, o.x, o.z, o.y); }
      if (o && o.ahead && !on) { // with a mouse the stroke goes straight ahead: a faint line shows where
        arrowMesh.material.depthTest = true;
        let y = o.y - R; for (let i = 0; i < 9; i++) { const d = 0.32 + i * 0.2, x = o.x + o.ahead[0] * d, z = o.z + o.ahead[1] * d, c = L.cellAt(x, z, y + 0.3); if (c) { const [u, v] = C.local(c, x, z); if (C.hasFloor(c, u, v)) y = C.floorAt(c, x, z); } m4.makeScale(0.014, 1, 0.014); m4.setPosition(x, y + 0.03, z); arrowMesh.setMatrixAt(i, m4); arrowMesh.setColorAt(i, white); }
        arrowMesh.count = 9; arrowMesh.instanceMatrix.needsUpdate = true; arrowMesh.instanceColor.needsUpdate = true;
      }
      if (!on) return;
      const near = !!o.ahead; arrowMesh.material.depthTest = near; const len = near ? 0.36 + 1.1 * o.p : 0.5 + 3 * o.p, dot = near ? 0.02 : 0.045, n = Math.max(2, Math.min(DOTS, Math.round(len / (near ? 0.1 : 0.21)))), // near: the camera stands close behind the ball, there a big arrow hides the lane
         col = o.p < 0.5 ? mix("#5ee06a", "#ffd23f", o.p * 2) : mix("#ffd23f", "#ff3b30", o.p * 2 - 1); let y = o.y - R;
      const hAt = (x, z) => { const c = L.cellAt(x, z, y + 0.3); if (!c) return y; const [u, v] = C.local(c, x, z); return C.hasFloor(c, u, v) ? (y = C.floorAt(c, x, z)) : y; };
      for (let i = 0; i < n; i++) { const d = 0.2 + (len - 0.2) * i / n, x = o.x + o.dx * d, z = o.z + o.dz * d; m4.makeScale(dot, 1, dot); m4.setPosition(x, hAt(x, z) + 0.03, z); arrowMesh.setMatrixAt(i, m4); arrowMesh.setColorAt(i, col); }
      arrowMesh.count = n; arrowMesh.instanceMatrix.needsUpdate = true; arrowMesh.instanceColor.needsUpdate = true;
      const x = o.x + o.dx * len, z = o.z + o.dz * len; tip.position.set(x, hAt(x, z) + 0.035, z); tip.rotation.y = Math.atan2(-o.dx, -o.dz); tip.material.color.copy(col); tip.scale.setScalar(near ? 0.42 : 1);
    }

    // ---------- shadows ----------
    // What stands still is drawn into a map of its own once per hole. Every picture then only takes the piece around the moving things from there
    // and draws those (few triangles) over it. So the shadows of a long hole with much around it cost no more than those of a short one.
    const STILL = 1, MOVES = 2, SHEETS = 3, shade = (side) => new T.ShaderMaterial({ side, vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }", fragmentShader: `
          #include <packing>
          void main(){ gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }` });
    const shadeBoth = shade(T.DoubleSide), shadeBack = shade(T.BackSide), casters = [];
    let map = null, still = null, fresh = false, dirty = null;
    sun.layers.enableAll(); hemi.layers.enableAll(); gl.setClearColor("#fff", 1);
    function maps(n) { // both maps, n points wide
      if (!map) { sun.shadow.mapSize.set(n, n); gl.render(scene, cam3); map = sun.shadow.map; still = map.clone(); gl.shadowMap.autoUpdate = false; } // (three.js makes the first one)
      if (map.width !== n) { sun.shadow.mapSize.set(n, n); map.setSize(n, n); still.setSize(n, n); }
      fresh = true;
    }
    function cast() { // a new hole
      casters.length = 0; world.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (o.userData.still) o.layers.enable(STILL); else casters.push(o); });
      world.updateMatrixWorld(true); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      frames = -12; times.length = sum = 0; sun.castShadow = FINENESS[quality][1] > 0; if (sun.castShadow) maps(mapSize());
    }
    const mapSize = () => { const n = FINENESS[quality][1]; return n === 1024 && Math.max(L.box.x1 - L.box.x0, L.box.z1 - L.box.z0) > 34 ? 1536 : n; }; // a long hole would get blurred shadows
    function pass(target, layer, mat, wipe) {
      const c = sun.shadow.camera; c.layers.set(layer); scene.overrideMaterial = mat; gl.autoClear = wipe; gl.setRenderTarget(target); gl.render(scene, c);
      gl.setRenderTarget(null); gl.autoClear = true; scene.overrideMaterial = null;
    }
    function shadows() {
      if (!sun.castShadow || !map) return;
      const n = map.width, all = fresh, c = sun.shadow.camera;
      if (fresh) { fresh = false; dirty = null; still.scissorTest = map.scissorTest = false; sun.shadow.updateMatrices(sun); pass(still, STILL, shadeBoth, true); }
      scene.updateMatrixWorld();
      const now = [n, n, 0, 0], near = 14 + cam.dist, grow = (o) => { const g = o.geometry, k = o.matrixWorld; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere; v1.copy(b.center).applyMatrix4(k); if (Math.hypot(v1.x - cam.x, v1.z - cam.z) > near) return false; const r = b.radius * k.getMaxScaleOnAxis() / (c.right - c.left) * n + 2; v1.project(c); const x = (v1.x + 1) / 2 * n, y = (v1.y + 1) / 2 * n; if (x + r > 0 && y + r > 0 && x - r < n && y - r < n) { now[0] = Math.min(now[0], x - r); now[1] = Math.min(now[1], y - r); now[2] = Math.max(now[2], x + r); now[3] = Math.max(now[3], y + r); } return true; };
      let sheets = false; for (const o of casters) { const on = o.castShadow && grow(o), two = o.material.side === T.DoubleSide; if (on && !two) o.layers.enable(MOVES); else o.layers.disable(MOVES); if (on && two) { sheets = true; o.layers.enable(SHEETS); } else o.layers.disable(SHEETS); } // (castShadow may change while it is played)
      for (const b of balls) if (b.m.visible) grow(b.m);
      const on = now[2] > now[0], was = all ? [0, 0, n, n] : dirty; if (!on && !was) return;
      const q = was ? [Math.min(now[0], was[0]), Math.min(now[1], was[1]), Math.max(now[2], was[2]), Math.max(now[3], was[3])] : now, x0 = Math.max(0, Math.floor(q[0])), y0 = Math.max(0, Math.floor(q[1])), x1 = Math.min(n, Math.ceil(q[2])), y1 = Math.min(n, Math.ceil(q[3]));
      const raw = gl.getContext(), fb = (t) => { gl.setRenderTarget(t); return gl.properties.get(t).__webglFramebuffer; }, from = fb(still); map.scissorTest = false; const to = fb(map);
      gl.state.bindFramebuffer(raw.READ_FRAMEBUFFER, from); gl.state.bindFramebuffer(raw.DRAW_FRAMEBUFFER, to); raw.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, raw.COLOR_BUFFER_BIT | raw.DEPTH_BUFFER_BIT, raw.NEAREST); gl.state.bindFramebuffer(raw.READ_FRAMEBUFFER, null);
      map.scissor.set(x0, y0, x1 - x0, y1 - y0); map.scissorTest = true; if (on) { pass(map, MOVES, shadeBack, false); if (sheets) pass(map, SHEETS, shadeBoth, false); } else gl.setRenderTarget(null); dirty = on ? now : null;
    }
    // three.js looks at 17 points of the map for every pixel of a soft edge. Where the middle and its four neighbours agree there is no edge: 5 will do.
    function soft(mat) { mat.onBeforeCompile = SOFT; return mat; }
    function SOFT(s) {
      s.fragmentShader = s.fragmentShader.replace("#include <shadowmap_pars_fragment>", `#include <shadowmap_pars_fragment>
        #if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
        float quickShadow(sampler2D m, vec2 size, float power, float bias, float radius, vec4 c){
          c.xyz /= c.w; c.z += bias; if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
          vec2 a = radius/size, b = a*.5; float s = texture2DCompare(m,c.xy,c.z)+texture2DCompare(m,c.xy+vec2(a.x,0.),c.z)+texture2DCompare(m,c.xy-vec2(a.x,0.),c.z)+texture2DCompare(m,c.xy+vec2(0.,a.y),c.z)+texture2DCompare(m,c.xy-vec2(0.,a.y),c.z);
          if (s < .5 || s > 4.5) return mix(1.,s*.2,power);
          s += texture2DCompare(m,c.xy+a,c.z)+texture2DCompare(m,c.xy-a,c.z)+texture2DCompare(m,c.xy+vec2(a.x,-a.y),c.z)+texture2DCompare(m,c.xy+vec2(-a.x,a.y),c.z)
            +texture2DCompare(m,c.xy+b,c.z)+texture2DCompare(m,c.xy-b,c.z)+texture2DCompare(m,c.xy+vec2(b.x,-b.y),c.z)+texture2DCompare(m,c.xy+vec2(-b.x,b.y),c.z)
            +texture2DCompare(m,c.xy+vec2(b.x,0.),c.z)+texture2DCompare(m,c.xy-vec2(b.x,0.),c.z)+texture2DCompare(m,c.xy+vec2(0.,b.y),c.z)+texture2DCompare(m,c.xy-vec2(0.,b.y),c.z);
          return mix(1.,s/17.,power);
        }
        #define getShadow quickShadow
        #endif`);
    }

    // ---------- camera and frame ----------
    // How finely it is drawn: [pixels per point, width of the shadow map (0 = no shadows)]. A phone starts one below the best. On some
    // phones it is the shadows that cost the time, not the pixels: they go before the picture gets really coarse.
    const FINENESS = (phone ? [[2, 1024], [1.6, 1024], [1.2, 1024], [1.6, 0], [1.2, 0], [0.9, 0]] : [[2, 2048], [1.5, 2048], [1, 1024], [0.75, 0]]).map(([r, s]) => [Math.min(devicePixelRatio || 1, r), s]).filter((q, i, l) => !i || q[0] !== l[i - 1][0] || q[1] !== l[i - 1][1]);
    let W = 1, H = 1, quality = phone ? 1 : 0;
    try { const q = parseInt(localStorage.getItem("minigolf.gfx"), 10); if (q >= 0 && q < FINENESS.length) quality = q; } catch (e) {} // what this device managed last time
    function size(w, h) { W = Math.max(1, w); H = Math.max(1, h); gl.setPixelRatio(FINENESS[quality][0]); gl.setSize(W, H, false); cam3.aspect = W / H; cam3.fov = W < H ? 62 : 50; cam3.updateProjectionMatrix(); }
    function setQuality(q) { quality = q; frames = -12; times.length = sum = 0; const n = FINENESS[q][1]; try { localStorage.setItem("minigolf.gfx", q); } catch (e) {} sun.castShadow = n > 0; if (L && n) maps(mapSize()); size(W, H); }
    // Looks at the middle time of the pictures, more than half a second at a time.
    // Really slow (below about 48 a second): coarser, step by step, down to where the shadows are off, and for some minutes only every other picture
    // (calm), so that a hot phone cools down. If no step helps, the drawing is not to blame (a phone that saves power only shows 30): back to the
    // finest one that is as quick as the best. Quick enough, but slower than the screen could (self.screen: ms between two pictures): a little
    // coarser if that helps, for a smooth 120 or 240 is worth more than the last pixel. Nothing is for ever: it looks again, later and later.
    let frames = -12, times = [], sum = 0, good = 0, cost = new Map(), rest = 0, pause = 45e3, ran = 0, calm = 0, chill = 12e4, tried = null, softAt = 0, softWait = 6e4; const heavy = new Map(), fails = new Map(), fine = new Map(), story = [];
    const blame = () => { const n = fails.get(quality) || 0; fails.set(quality, n + 1); heavy.set(quality, ran + 12e4 * 3 ** Math.min(3, n)); }; // not this one again for 2, 6, 18, 54 minutes
    function step1(q, why) { story.push(`${(performance.now() / 1000).toFixed(0)}s ${quality}→${q} ${why}`); if (story.length > 7) story.shift(); setQuality(q); }
    function watch(ms) {
      ran += ms; if (document.hidden || self.hold || ++frames <= 0) { if (self.hold) { frames = -6; times.length = sum = 0; } return; }
      times.push(ms); sum += ms; if (times.length < 12 || sum < 600) return;
      const m = times.sort((a, b) => a - b)[times.length >> 1], last = FINENESS.length - 1, goal = Math.max(self.screen, ran < calm ? 16.7 : 0); times.length = sum = 0;
      if (ran < rest) return;
      if (m > 21) {
        cost.set(quality, m); good = 0; blame(); tried = null; if (ran >= calm && fine.get(quality) > 15e3) { calm = ran + chill; chill = Math.min(12e5, chill * 2); fine.clear(); story.push(`${(performance.now() / 1000).toFixed(0)}s heiß: Schonmodus`); } // it ran well with this before
        if (quality < last) { step1(Math.min(last, quality + (m > 40 ? 2 : 1)), m.toFixed(0) + " ms"); return; }
        const best = Math.min(...cost.values()); let q = last; for (const [k, c] of cost) if (k < q && c < best * 1.12) q = k;
        cost.clear(); rest = ran + pause; pause = Math.min(6e5, pause * 3); if (q !== quality) step1(q, "hilft nicht, " + m.toFixed(0) + " ms"); return;
      }
      cost.clear(); fine.set(quality, (fine.get(quality) || 0) + 600);
      if (tried) { // did the coarser step bring it nearer to what the screen can?
        const t = tried; tried = null; if (m > t.m * 0.85) { heavy.delete(t.q); fails.delete(t.q); softAt = ran + softWait; softWait = Math.min(12e5, softWait * 3); step1(t.q, "bringt nichts, " + m.toFixed(1) + " ms"); return; }
      }
      if (m > goal * 1.35 && ran >= softAt && quality < last && FINENESS[quality + 1][1]) { good = 0; blame(); tried = { q: quality, m }; step1(quality + 1, m.toFixed(1) + " statt " + goal.toFixed(1) + " ms"); }
      else if (m > goal * 1.15 && m > 9) good = 0;
      else if (++good >= 8 && quality && !(ran < heavy.get(quality - 1))) { good = 0; step1(quality - 1, "schnell"); }
    }
    let time = 0, over = 0, pulled = 1, lean = 0;
    function frame(step, ms, list) {
      if (!L) return;
      const dt = Math.min(0.1, ms / 1000); time += dt; watch(ms);
      for (const f of moving) f(step);
      for (const m of fluids) m.uniforms.t.value = time;
      for (const s of spins) s.rotation.z -= dt * 2.2;
      for (const t of boosts) t.offset.y = -(time * 1.1) % 1;
      for (const s of springs.values()) if (s.boom) { if (s.t > 0) { s.t = Math.max(0, s.t - dt * 0.7); const k = s.t > 0.35 ? 0 : 1 - s.t / 0.35; s.g.visible = k > 0; s.g.scale.setScalar(Math.max(0.01, k)); } } else if (s.t > 0) { s.t = Math.max(0, s.t - dt * 2.6); const w = Math.sin(s.t * 18) * s.t * 0.35; s.g.scale.set(1 + w, 1 - w * (s.pad ? 2 : 1), 1 + w); }
      if (drift) { const p = drift.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + (look.drift ? look.drift[2] : look.glow ? 0.12 : -0.75) * dt; if (y < L.ground) y += 11; else if (y > L.ground + 11) y -= 11; p.setY(i, y); if (!look.glow) p.setX(i, p.getX(i) + Math.sin(time + i) * 0.2 * dt); } p.needsUpdate = true; }
      if (flag) { // steps aside when a ball comes near, waves in the wind
        const near = list.some((b) => !b.hide && Math.hypot(b.x - L.cup.x, b.z - L.cup.z) < 1.1), u = flag.userData; u.up += ((near ? 1 : 0) - u.up) * Math.min(1, dt * 7); flag.position.y = u.up * 0.9; flag.rotation.y = cam.yaw * -1 + 0.35;
        const p = u.cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(u.base[i * 3] * 9 - time * 7) * 0.09 * u.base[i * 3]); p.needsUpdate = true;
      }
      drawBalls(list); drawBits(dt);
      if (upper.length) { // a lane between the camera and the ball turns into glass
        const aim = hidden() ? 0.22 : 1; seeThrough += (aim - seeThrough) * Math.min(1, dt * 9); if (Math.abs(aim - seeThrough) < 0.01) seeThrough = aim;
        for (const m of upper) { m.material.opacity = seeThrough; m.material.depthWrite = seeThrough > 0.9; m.castShadow = seeThrough > 0.5; }
      }
      const free = 1 - (1 - roomBehind()) * self.fly; pulled += (free - pulled) * (1 - Math.exp(-ms / (free < pulled ? 40 : 260))); const dist = cam.dist * pulled;
      const cp = Math.cos(cam.pitch), px = cam.x - Math.sin(cam.yaw) * cp * dist, py = cam.y + Math.sin(cam.pitch) * dist, pz = cam.z + Math.cos(cam.yaw) * cp * dist;
      { const need = tooLow(px, py, pz) * self.fly; over += (need - over) * (1 - Math.exp(-ms / (need > over ? 90 : 240))); }
      cam3.position.set(px, Math.max(py + over, L.ground + 0.4), pz); cam3.lookAt(cam.x, cam.y, cam.z);
      if (L.free) { const c = self.rocks && cam.dist < 8 && L.cellAt(cam.x, cam.z, cam.y + 0.3), w = c && c.reg.sway && c.reg.has(cam.x, cam.z) ? c.reg.sway : null, to = w ? -0.028 * w.a * C.sinT(step * P.DT * w.f) * (w.dx * Math.cos(cam.yaw) + w.dz * Math.sin(cam.yaw)) : 0; lean += (to - lean) * Math.min(1, dt * 5); if (Math.abs(lean) > 1e-4) cam3.rotateZ(lean); } // the deck of a ship leans, and with it the picture
      if (cam.lift) { cam3.setViewOffset(W, H, 0, cam.lift * H, W, H); } else if (cam3.view) cam3.clearViewOffset();
      sky.position.copy(cam3.position);
      if (warm) { warm = false; gl.compile(scene, cam3); } // also what only shows up later (confetti, arrow): else the first stroke jerks
      gl.info.reset(); shadows(); gl.render(scene, cam3); keep();
    }
    // Would the camera there see that point, past everything high (towers, trees, gates)? For the flight over a new hole
    function sees(x, y, z, yaw, pitch, dist) {
      const cp = Math.cos(pitch) * dist, dx = -Math.sin(yaw) * cp, dz = Math.cos(yaw) * cp, dy = Math.sin(pitch) * dist, N = 16;
      for (const o of L.tall || []) { if (Math.hypot(o.x - x, o.z - z) > o.r + cp + 0.5) continue; for (let i = 2; i <= N; i++) { const t = i / N, h = y + dy * t; if (h > o.top + 0.25 || h < o.bot - 0.2) continue; if (Math.hypot(x + dx * t - o.x, z + dz * t - o.z) < (o.cone ? o.r * (1 - 0.85 * Math.max(0, h - o.bot) / (o.top - o.bot)) : o.r) + 0.3) return false; } }
      if (!L.free) for (const b of L.blocks) { if (b.top - y < 0.6) continue; for (let i = 2; i <= N; i++) { const t = i / N, h = y + dy * t, u = x + dx * t - b.x, v = z + dz * t - b.z; if (h < b.top + 0.2 && h > b.bot && Math.abs(u * b.ax + v * b.az) < b.hx + 0.25 && Math.abs(-u * b.az + v * b.ax) < b.hz + 0.25) return false; } }
      return true;
    }
    // Something high (a head, a plank wall) stands between the ball and the camera: it comes closer, as far as there is room (1 = as wanted)
    function roomBehind() {
      if (cam.dist > 8) return 1;
      const cp = Math.cos(cam.pitch) * cam.dist, dx = -Math.sin(cam.yaw) * cp, dz = Math.cos(cam.yaw) * cp, dy = Math.sin(cam.pitch) * cam.dist; let best = 1;
      for (const b of L.big ? L.blocks.concat(L.big) : L.blocks) {
        if (b.top - cam.y < 0.35 || Math.abs(b.x - cam.x) > 9 || Math.abs(b.z - cam.z) > 9) continue;
        const x = cam.x - b.x, z = cam.z - b.z, u = x * b.ax + z * b.az, v = -x * b.az + z * b.ax, du = dx * b.ax + dz * b.az, dv = -dx * b.az + dz * b.ax, m = 0.12; let t0 = 0, t1 = best;
        for (const [o, d, h] of [[u, du, b.hx + m], [v, dv, b.hz + m]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) > h) t1 = -1; continue; } const a = (-h - o) / d, c = (h - o) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
        if (t0 < t1 && t0 > 0 && cam.y + dy * t0 < b.top + 0.1 && cam.y + dy * t0 > b.bot) best = Math.min(best, t0);
      }
      return Math.max(0.3, best);
    }
    // Close behind the ball the camera would dip into a slope, or a wall would hide the ball: how much higher it has to be to look over them
    function tooLow(px, py, pz) {
      if (L.free) { // over every beam that crosses the line of sight, and over the floor
        let need = 0; const low = (x, z) => { const c = L.cellAt(x, z, cam.y + 0.6); return c && !c.over && c.reg.has(x, z) ? c.reg.height(x, z)[0] : L.ground; };
        for (const w of L.walls) { if (w.c.over) continue; const dx = px - cam.x, dz = pz - cam.z, ex = w.bx - w.ax, ez = w.bz - w.az, q = dx * ez - dz * ex; if (Math.abs(q) < 1e-9) continue; const t = ((w.ax - cam.x) * ez - (w.az - cam.z) * ex) / q, s = ((w.ax - cam.x) * dz - (w.az - cam.z) * dx) / q; if (t < 0.04 || t > 1 || s < -0.1 || s > 1.1) continue; const top = C.floorAt(w.c, cam.x + dx * t, cam.z + dz * t) + (w.spring ? 0.32 : w.wh) + 0.1; if (top < cam.y + 1.6) need = Math.max(need, cam.y + (top - cam.y) / t - py); }
        { const dx = px - cam.x, dz = pz - cam.z, q = dx * dx + dz * dz; for (const o of L.stumps) { const t = ((o.x - cam.x) * dx + (o.z - cam.z) * dz) / q; if (t < 0.04 || t > 1.05 || Math.hypot(cam.x + dx * t - o.x, cam.z + dz * t - o.z) > o.r + 0.06) continue; const top = o.y + 0.47; if (top < cam.y + 1.6) need = Math.max(need, cam.y + (top - cam.y) / Math.max(0.1, t - o.r / Math.sqrt(q)) - py); } }
        for (const t of [0.35, 0.7, 1]) need = Math.max(need, cam.y + (low(cam.x + (px - cam.x) * t, cam.z + (pz - cam.z) * t) + (t === 1 ? 0.35 : 0.05) - cam.y) / t - py);
        return Math.min(need, cam.dist * 0.75);
      }
      const floor = (c, x, z) => { const [u, v] = C.local(c, x, z); return C.hasFloor(c, u, v) ? C.floorAt(c, x, z) : null; };
      let need = 0, was = L.cellAt(cam.x, cam.z, cam.y + 0.3); if (!was || was.sh === -1) return 0;
      let low = floor(was, cam.x, cam.z); if (low === null) low = cam.y - 0.19;
      for (let i = 1; i <= 20; i++) {
        const t = i / 20, x = cam.x + (px - cam.x) * t, z = cam.z + (pz - cam.z) * t, c = L.cellAt(x, z, cam.y + 0.9), h = c && c.sh !== -1 ? floor(c, x, z) : null;
        let wall = false;
        if (was) { if (c === was) wall = h === null && (was.sh === 1 || was.sh === 3) && !was.bare; else { const dx = Math.floor((x + 1) / 2) - was.x, dz = Math.floor((z + 1) / 2) - was.z; for (let e = 0; e < 4; e++) if ((DX[e] && DX[e] === Math.sign(dx) || DZ[e] && DZ[e] === Math.sign(dz)) && !was.open[e] && !(was.bare && was.bare[e])) wall = true; } }
        const top = wall ? low + WH + 0.07 : h === null ? null : h + (i === 20 ? 0.4 : 0.05);
        if (top !== null) need = Math.max(need, cam.y + (top - cam.y) / t - py);
        if (h === null) was = null; else { was = c; low = h; }
      }
      return Math.min(need, cam.dist * 0.75);
    }
    function hidden() {
      if (L.free) return false;
      const cp = Math.cos(cam.pitch) * cam.dist, dx = -Math.sin(cam.yaw) * cp, dz = Math.cos(cam.yaw) * cp, dy = Math.sin(cam.pitch) * cam.dist;
      for (let i = 0; i <= 12; i++) { const t = i / 12, x = cam.x + dx * t, z = cam.z + dz * t, c = L.cellAt(x, z); if (!c || !c.over) continue; const h = C.floorAt(c, x, z); if (cam.y < h - 0.1 && cam.y + dy * Math.min(1, t + 0.2) > h - 0.5) return true; }
      return false;
    }
    // the compiled shaders stay: without this every new hole compiles the same ones again (a jerk of up to half a second on a phone)
    let kept = 0, warm = false; function keep() { const l = gl.info.programs; if (l.length === kept) return; for (const p of l) if (!p.stays) { p.stays = true; p.usedTimes++; p.getUniforms(); p.getAttributes(); } kept = l.length; }
    function project(x, y, z) { v1.set(x, y, z).project(cam3); return [(v1.x + 1) / 2 * W, (1 - v1.y) / 2 * H, v1.z < 1 && Math.abs(v1.x) < 1.1 && Math.abs(v1.y) < 1.1]; }

    const self = {
      above: false, rocks: true, fly: 1, // rocks: may the picture lean with a ship? · 0: the opening flight, it has planned its way and nothing pulls at it; in between: it hands over
      sees, hold: false, // true: something lies over the picture, its times say nothing
      screen: 16.7, calm: () => ran < calm, // ms between two pictures of this screen; true: only every other one, please
      about: () => { const x = gl.getContext(), d = x.getExtension("WEBGL_debug_renderer_info"); return { q: quality, px: FINENESS[quality][0], shade: FINENESS[quality][1] ? mapSize() : 0, calls: gl.info.render.calls, tris: gl.info.render.triangles, progs: gl.info.programs.length, geo: gl.info.memory.geometries, gpu: d ? x.getParameter(d.UNMASKED_RENDERER_WEBGL) : "", story }; },
      cam, load, size, frame, project, burst, arrow, T,
      squash(it) { const s = springs.get(it); if (s) s.t = 1; },
      looks: () => look, level: () => L, quality: (q) => { if (q != null) { rest = Infinity; setQuality(q); } return quality; }, // (with a number: stay there, for tests)
      calls: () => gl.info.render.calls, tris: () => gl.info.render.triangles
    };
    return self;
  };
  window.MinigolfWorld.LOOKS = LOOKS;
})();
