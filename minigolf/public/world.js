// Minigolf in 3D: builds the picture of a hole (course.js) with three.js and draws balls, obstacles and effects. Only looks, no rules.
//
//   const W = MinigolfWorld(canvas)          throws when the browser has no WebGL
//   W.load(level)                            a compiled hole
//   W.frame(step, ms, balls)                 draw; step = the hole's clock, balls = [{ x, y, z, q, color, hide, me }]
//   W.cam = { x, y, z, yaw, pitch, dist }    the point looked at and from where; yaw 0 looks along -z
//   W.project(x, y, z) -> [px, py, visible], W.burst(...), W.arrow(...)
//
// Everything that stands still goes into a few merged meshes with vertex colours (few draw calls: phones), what moves has its own group.
(function () {
  "use strict";
  const C = window.MinigolfCourse, P = window.MinigolfPhysics;
  const { R, CUP } = C;
  const TAU = Math.PI * 2;

  // ---------- the worlds ----------
  // floor: colours of the lane, wall: [side, top], skirt "full" (down to the ground) or "slab", ground: what lies below. drift: what floats in the air [colour, size, speed up]
  const LOOKS = {
    muehltal: { sky: ["#5b93b8", "#cfdcc4"], fog: ["#8fa98c", 26, 88], sun: ["#ffeec8", 2.75, [-0.5, 1, 0.62]], hemi: ["#dcead8", "#3d5a35", 1.15], floor: ["#4f9e35", "#63b843", "check"], wall: ["#7d4a28", "#96603a"], skirt: ["full", "#57524a"], ground: ["wood", "#3c6a30", "#4d7a38"], accent: "#b3262e", flag: "#d3262e", block: "#a87442" },
    // the enchanted wood (wood.js): deep night, lamps from leg to leg, the lanes are the brightest things in it
    zauber: { sky: ["#060a20", "#1c2a5e"], fog: ["#141c48", 20, 80], sun: ["#a9b8ff", 1.5, [-0.45, 1, 0.5]], hemi: ["#9fb0ff", "#33265f", 1.5], floor: ["#4fae4a", "#66c65c", "check"], wall: ["#6a3f5e", "#8a5676"], skirt: ["full", "#2b2650"], ground: ["wood", "#1e4038", "#28503f"], accent: "#ff5fb0", flag: "#8a4dff", block: "#6a62b4", stars: 1, lit: "#cfeaff", drift: ["#e6ff8a", 0.075, 0.1] },
    // the forgotten temple (temple.js): a bright day in the jungle, warm stone, lava
    tempel: { sky: ["#2f86d8", "#cfe9ee"], fog: ["#a4d0c0", 34, 125], sun: ["#fff0c8", 2.7, [-0.5, 1, 0.6]], hemi: ["#e4f4e0", "#5a6a38", 1.25], floor: ["#c9a672", "#a98455", "slabs"], wall: ["#8f8a72", "#aaa58d"], skirt: ["full", "#5b5846"], ground: ["wood", "#3f7a34", "#569440"], accent: "#e0261e", flag: "#18b8c8", block: "#8f8a72" },
    // the drawn bay (bay.js): late afternoon, dark water, bright decks
    pirat: { sky: ["#2b4f86", "#ffb27a"], fog: ["#d99a78", 30, 105], sun: ["#ffcf94", 3.0, [-0.75, 0.8, 0.45]], hemi: ["#cfd8f0", "#7a5a48", 1.15], floor: ["#c78a4d", "#d89c5c", "planks"], wall: ["#5a3825", "#7a4e31"], skirt: ["full", "#6f5d42"], ground: ["water", "#1a7f8e", "#0c4258"], accent: "#e0393e", flag: "#e0262e", block: "#a86b3c" },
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
      if (kind === "slabs") { // worn slabs of sandstone in all sizes, moss and grass in the joints, a small sun cut into a few of them
        const N = 8, c = s / N, used = new Set(), SIZES = [[3, 2], [2, 3], [2, 2], [3, 1], [1, 2], [2, 1], [1, 1]]; g.fillStyle = "#5f7a34"; g.fillRect(0, 0, s, s); speckle(g, s, 5000, 0.25); let n = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (used.has(x + y * N)) continue;
          const [w, h] = SIZES.slice(n * 5 % 4).concat(SIZES).find(([w, h]) => { for (let u = 0; u < w; u++) for (let v = 0; v < h; v++) if (x + u >= N || y + v >= N || used.has(x + u + (y + v) * N)) return false; return true; }); for (let u = 0; u < w; u++) for (let v = 0; v < h; v++) used.add(x + u + (y + v) * N);
          const X = x * c + 3, Y = y * c + 3, W = w * c - 6, H = h * c - 6; g.fillStyle = "rgba(50,34,16,.55)"; g.beginPath(); g.roundRect(X - 1, Y - 1, W + 4, H + 4, 9); g.fill(); g.fillStyle = mix(a, b, (n * 0.618) % 1).getStyle(); g.beginPath(); g.roundRect(X, Y, W, H, 9); g.fill(); g.strokeStyle = "rgba(255,240,205,.4)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X + 3, Y + H - 8); g.lineTo(X + 3, Y + 8); g.quadraticCurveTo(X + 3, Y + 3, X + 8, Y + 3); g.lineTo(X + W - 8, Y + 3); g.stroke();
          g.strokeStyle = "rgba(70,45,20,.3)"; g.lineWidth = 1.6; if (n % 3 === 0) { g.beginPath(); let u = X + W * 0.2, v = Y + 2; g.moveTo(u, v); for (let k = 0; k < 4; k++) { u += W * 0.13 * (k % 2 ? 0.4 : 1.2); v += H * 0.16; g.lineTo(u, v); } g.stroke(); }
          if (n % 5 === 1 && w > 1 && h > 1) { const u = X + W / 2, v = Y + H / 2, r = c * 0.3; g.strokeStyle = "rgba(105,62,24,.6)"; g.lineWidth = 4; g.beginPath(); g.arc(u, v, r, 0, 7); g.stroke(); for (let k = 0; k < 12; k++) { const e = k / 12 * TAU; g.beginPath(); g.moveTo(u + Math.cos(e) * r * 1.35, v + Math.sin(e) * r * 1.35); g.lineTo(u + Math.cos(e) * r * 1.8, v + Math.sin(e) * r * 1.8); g.stroke(); } }
          n++; }
        speckle(g, s, 14000, 0.13);
      }
    });
    const groundTex = (w) => paint("ground" + w, 256, (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); speckle(g, s, 3500, w === "sand" ? 0.045 : 0.13); });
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
    const ballBump = () => { const t = paint("ballBump", 512, (g, s) => { g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); dimples(g, s, (q) => disc(q, [[0, "#000"], [0.6, "#444"], [1, "rgba(255,255,255,0)"]])); }, false); t.colorSpace = ""; return t; };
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
      palm(p, x, y, z, s) { p.add("cyl", "#e9d29a", x, y - 0.1, z, 1.5 * s, 0.35, 1.3 * s, 0, 0, 0, "#f8e6b8"); const lean = rnd() * 6; let px = x, pz = z; for (let i = 0; i < 7; i++) { const h = i * 0.34 * s; px = x + Math.cos(lean) * i * i * 0.018 * s; pz = z + Math.sin(lean) * i * i * 0.018 * s; p.add("cyl6", i % 2 ? "#a5733f" : "#b98549", px, y + 0.2 + h, pz, (0.13 - i * 0.008) * s, 0.36 * s, (0.13 - i * 0.008) * s); }
        const top = y + 0.2 + 2.2 * s; for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + lean; for (let j = 0; j < 4; j++) { const r = (0.28 + j * 0.32) * s; p.add("rock", j % 2 ? "#3aa64c" : "#2f9444", px + Math.cos(a) * r, top + (0.16 - j * j * 0.07) * s, pz + Math.sin(a) * r, 0.26 * s, 0.045 * s, (0.17 - j * 0.02) * s, 0, -a, -0.2 - j * 0.22); } } for (let i = 0; i < 3; i++) p.add("ball", "#6b4423", px + Math.cos(i * 2) * 0.14 * s, top - 0.08 * s, pz + Math.sin(i * 2) * 0.14 * s, 0.1 * s); }
    };

    // ---------- building a hole ----------
    let world = null, L = null, look = null, moving = [], fluids = [], flag = null, drift = null;
    function clear() {
      if (!world) return;
      const kept = new Set(Object.values(texCache)); // a copy that runs on its own (water, belts) goes with its hole
      scene.remove(world);
      world.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !o.material.userData.keep) { const t = o.material.map; if (t && !kept.has(t)) t.dispose(); o.material.dispose(); } });
      world = null;
    }
    const std = (o) => new T.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));

    function load(level) {
      clear();
      L = level; look = LOOKS[L.theme]; world = new T.Group(); moving = []; fluids = []; drift = null;
      seed = 7; for (const ch of "valley") seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
      const S = look, B = L.box, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, span = Math.max(B.x1 - B.x0, B.z1 - B.z0);
      skyMat.uniforms.a.value.set(S.sky[0]); skyMat.uniforms.b.value.set(S.sky[1]); skyMat.uniforms.stars.value = S.stars ? 1 : 0;
      scene.fog = new T.Fog(S.fog[0], S.fog[1], S.fog[2]);
      sun.color.set(S.sun[0]); sun.intensity = S.sun[1]; hemi.color.set(S.hemi[0]); hemi.groundColor.set(S.hemi[1]); hemi.intensity = S.hemi[2];
      const r = span / 2 + 5; sun.target.position.set(cx, L.ground, cz); sun.position.set(cx + S.sun[2][0] * 30, L.ground + S.sun[2][1] * 30, cz + S.sun[2][2] * 30);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 75 }); sun.shadow.camera.updateProjectionMatrix();

      const solid = Pile(), floor = Pile(), glow = Pile(), under = Pile(); // all holes of a world lie together in one landscape (valley.js)
      window.MinigolfValley({ T, L, look, solid, floor, glow, under, Pile, waves, fluid: (m) => { m.uniforms.fc.value.set(S.fog[0]); m.uniforms.fn.value = S.fog[1]; m.uniforms.ff.value = S.fog[2]; fluids.push(m); }, paint, far: (v) => { far = v; }, part: (g, color, x, y, z, sx, sy, sz) => { const m = new T.Mesh(geos[g].clone(), new T.MeshLambertMaterial({ color })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; return m; }, bone, rnd, group: (g) => world.add(g), move: (f) => moving.push(f), soft, groundTex, tiles, geo: geos, mix, swirl, props: PROPS, guest: () => self.guest, above: () => self.above, flying: () => self.fly < 0.5 });
      const u = under.mesh(soft(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })), false); if (u) { u.renderOrder = 1; world.add(u); }
      cup();

      const fm = soft(new T.MeshLambertMaterial({ vertexColors: true, map: floorTex(L.theme, S.floor) }));
      const add = (m) => { if (m) world.add(m); return m; };
      add(floor.tiles(fm, false)); add(solid.tiles(soft(std({ side: T.DoubleSide })), true));
      add(glow.tiles(new T.MeshBasicMaterial({ vertexColors: true, fog: false }), false));
      if (S.drift) drift = add(flakes(cx, cz, r));
      scene.add(world); cast(); warm = true;
    }

    const white = new T.Color("#fff");

    function cup() {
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


    // what stands across the lane, different in every world; the slope in front of it lets a ball roll back



    // how far a point is from the nearest piece of lane
    function flakes(cx, cz, r) {
      const n = 260, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = cx + (rnd() - 0.5) * 2.6 * r; pos[i * 3 + 1] = L.ground + rnd() * 11; pos[i * 3 + 2] = cz + (rnd() - 0.5) * 2.6 * r; }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); const m = new T.Points(g, new T.PointsMaterial({ color: look.drift[0], size: look.drift[1], transparent: true, opacity: 0.85 })); if (look.lit) { m.material.map = halo(); m.material.blending = T.AdditiveBlending; m.material.depthWrite = false; m.material.size = 0.2; } m.frustumCulled = false; return m;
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
      if (C.hasFloor(c, x, z)) { const f = c.reg.height(x, z); v3.set(-f[1], 1, -f[2]).normalize(); }
      o.quaternion.setFromUnitVectors(upV, v3);
    };
    function drawBalls(list) {
      for (let i = list.length; i < balls.length; i++) { balls[i].m.visible = balls[i].s.visible = balls[i].t.visible = false; balls[i].pts.length = 0; }
      list.forEach((q, i) => {
        const b = ballOf(i, q.color), on = !q.hide;
        b.m.visible = b.s.visible = on; b.t.visible = on;
        if (!on) { b.pts.length = 0; return; }
        b.m.position.set(q.x, q.y, q.z); if (q.q) b.m.quaternion.copy(q.q);
        const c = L.cellAt(q.x, q.z, q.y), fl = C.hasFloor(c, q.x, q.z) ? C.floorAt(c, q.x, q.z) : L.ground, h = q.y - R - fl;
        b.s.position.set(q.x, fl + 0.014, q.z); flat(b.s, q.x, q.z, q.y); 
        if (!!look.lit !== !!b.lit) { // in the dark the ball glows and throws light instead of a shadow
          b.lit = look.lit; const m = b.s.material; m.map = look.lit ? halo() : null; m.color.set(look.lit || "#000"); m.blending = look.lit ? T.AdditiveBlending : 1; /* 1 = normal, three.min.js only has the names we ask for */ m.needsUpdate = true; b.m.material.emissive.set(look.lit ? "#8296bc" : "#2c2e33"); b.s.scale.setScalar(1);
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
        let y = o.y - R; for (let i = 0; i < 9; i++) { const d = 0.32 + i * 0.2, x = o.x + o.ahead[0] * d, z = o.z + o.ahead[1] * d, c = L.cellAt(x, z, y + 0.3); if (C.hasFloor(c, x, z)) y = C.floorAt(c, x, z); m4.makeScale(0.014, 1, 0.014); m4.setPosition(x, y + 0.03, z); arrowMesh.setMatrixAt(i, m4); arrowMesh.setColorAt(i, white); }
        arrowMesh.count = 9; arrowMesh.instanceMatrix.needsUpdate = true; arrowMesh.instanceColor.needsUpdate = true;
      }
      if (!on) return;
      const near = !!o.ahead; arrowMesh.material.depthTest = near; const len = near ? 0.36 + 1.1 * o.p : 0.5 + 3 * o.p, dot = near ? 0.02 : 0.045, n = Math.max(2, Math.min(DOTS, Math.round(len / (near ? 0.1 : 0.21)))), // near: the camera stands close behind the ball, there a big arrow hides the lane
         col = o.p < 0.5 ? mix("#5ee06a", "#ffd23f", o.p * 2) : mix("#ffd23f", "#ff3b30", o.p * 2 - 1); let y = o.y - R;
      const hAt = (x, z) => { const c = L.cellAt(x, z, y + 0.3); return C.hasFloor(c, x, z) ? (y = C.floorAt(c, x, z)) : y; };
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
      if (drift) { const p = drift.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + look.drift[2] * dt; if (y < L.ground) y += 11; else if (y > L.ground + 11) y -= 11; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(time + i) * 0.2 * dt); } p.needsUpdate = true; }
      if (flag) { // steps aside when a ball comes near, waves in the wind
        const near = list.some((b) => !b.hide && Math.hypot(b.x - L.cup.x, b.z - L.cup.z) < 1.1), u = flag.userData; u.up += ((near ? 1 : 0) - u.up) * Math.min(1, dt * 7); flag.position.y = u.up * 0.9; flag.rotation.y = cam.yaw * -1 + 0.35;
        const p = u.cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(u.base[i * 3] * 9 - time * 7) * 0.09 * u.base[i * 3]); p.needsUpdate = true;
      }
      drawBalls(list); drawBits(dt);
      const free = 1 - (1 - roomBehind()) * self.fly; pulled += (free - pulled) * (1 - Math.exp(-ms / (free < pulled ? 40 : 260))); const dist = cam.dist * pulled;
      const cp = Math.cos(cam.pitch), px = cam.x - Math.sin(cam.yaw) * cp * dist, py = cam.y + Math.sin(cam.pitch) * dist, pz = cam.z + Math.cos(cam.yaw) * cp * dist;
      { const need = tooLow(px, py, pz) * self.fly; over += (need - over) * (1 - Math.exp(-ms / (need > over ? 90 : 240))); }
      cam3.position.set(px, Math.max(py + over, L.ground + 0.4), pz); cam3.lookAt(cam.x, cam.y, cam.z);
      { const c = self.rocks && cam.dist < 8 && L.cellAt(cam.x, cam.z, cam.y + 0.3), w = c && c.reg.sway && c.reg.has(cam.x, cam.z) ? c.reg.sway : null, to = w ? -0.028 * w.a * C.sinT(step * P.DT * w.f) * (w.dx * Math.cos(cam.yaw) + w.dz * Math.sin(cam.yaw)) : 0; lean += (to - lean) * Math.min(1, dt * 5); if (Math.abs(lean) > 1e-4) cam3.rotateZ(lean); } // the deck of a ship leans, and with it the picture
      if (cam.lift) { cam3.setViewOffset(W, H, 0, cam.lift * H, W, H); } else if (cam3.view) cam3.clearViewOffset();
      sky.position.copy(cam3.position);
      if (warm) { warm = false; gl.compile(scene, cam3); } // also what only shows up later (confetti, arrow): else the first stroke jerks
      gl.info.reset(); shadows(); gl.render(scene, cam3); keep();
    }
    // Would the camera there see that point, past everything high (towers, trees, gates)? For the flight over a new hole
    function sees(x, y, z, yaw, pitch, dist) {
      const cp = Math.cos(pitch) * dist, dx = -Math.sin(yaw) * cp, dz = Math.cos(yaw) * cp, dy = Math.sin(pitch) * dist, N = 16;
      for (const o of L.tall || []) { if (Math.hypot(o.x - x, o.z - z) > o.r + cp + 0.5) continue; for (let i = 2; i <= N; i++) { const t = i / N, h = y + dy * t; if (h > o.top + 0.25 || h < o.bot - 0.2) continue; if (Math.hypot(x + dx * t - o.x, z + dz * t - o.z) < (o.cone ? o.r * (1 - 0.85 * Math.max(0, h - o.bot) / (o.top - o.bot)) : o.r) + 0.3) return false; } }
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
      // over every beam that crosses the line of sight, and over the floor
      let need = 0; const low = (x, z) => { const c = L.cellAt(x, z, cam.y + 0.6); return c && !c.over && c.reg.has(x, z) ? c.reg.height(x, z)[0] : L.ground; };
      for (const w of L.walls) { if (w.c.over) continue; const dx = px - cam.x, dz = pz - cam.z, ex = w.bx - w.ax, ez = w.bz - w.az, q = dx * ez - dz * ex; if (Math.abs(q) < 1e-9) continue; const t = ((w.ax - cam.x) * ez - (w.az - cam.z) * ex) / q, s = ((w.ax - cam.x) * dz - (w.az - cam.z) * dx) / q; if (t < 0.04 || t > 1 || s < -0.1 || s > 1.1) continue; const top = C.floorAt(w.c, cam.x + dx * t, cam.z + dz * t) + (w.spring ? 0.32 : w.wh) + 0.1; if (top < cam.y + 1.6) need = Math.max(need, cam.y + (top - cam.y) / t - py); }
      { const dx = px - cam.x, dz = pz - cam.z, q = dx * dx + dz * dz; for (const o of L.stumps) { const t = ((o.x - cam.x) * dx + (o.z - cam.z) * dz) / q; if (t < 0.04 || t > 1.05 || Math.hypot(cam.x + dx * t - o.x, cam.z + dz * t - o.z) > o.r + 0.06) continue; const top = o.y + 0.47; if (top < cam.y + 1.6) need = Math.max(need, cam.y + (top - cam.y) / Math.max(0.1, t - o.r / Math.sqrt(q)) - py); } }
      for (const t of [0.35, 0.7, 1]) need = Math.max(need, cam.y + (low(cam.x + (px - cam.x) * t, cam.z + (pz - cam.z) * t) + (t === 1 ? 0.35 : 0.05) - cam.y) / t - py);
      return Math.min(need, cam.dist * 0.75);
    }
    // the compiled shaders stay: without this every new hole compiles the same ones again (a jerk of up to half a second on a phone)
    let kept = 0, warm = false; function keep() { const l = gl.info.programs; if (l.length === kept) return; for (const p of l) if (!p.stays) { p.stays = true; p.usedTimes++; p.getUniforms(); p.getAttributes(); } kept = l.length; }
    function project(x, y, z) { v1.set(x, y, z).project(cam3); return [(v1.x + 1) / 2 * W, (1 - v1.y) / 2 * H, v1.z < 1 && Math.abs(v1.x) < 1.1 && Math.abs(v1.y) < 1.1]; }

    const self = {
      guest: { cart: -1 }, above: false, rocks: true, fly: 1, // rocks: may the picture lean with a ship? · 0: the opening flight, it has planned its way and nothing pulls at it; in between: it hands over
      sees, hold: false, // true: something lies over the picture, its times say nothing
      screen: 16.7, calm: () => ran < calm, // ms between two pictures of this screen; true: only every other one, please
      about: () => { const x = gl.getContext(), d = x.getExtension("WEBGL_debug_renderer_info"); return { q: quality, px: FINENESS[quality][0], shade: FINENESS[quality][1] ? mapSize() : 0, calls: gl.info.render.calls, tris: gl.info.render.triangles, progs: gl.info.programs.length, geo: gl.info.memory.geometries, gpu: d ? x.getParameter(d.UNMASKED_RENDERER_WEBGL) : "", story }; },
      cam, load, size, frame, project, burst, arrow, T,
      looks: () => look, level: () => L, quality: (q) => { if (q != null) { rest = Infinity; setQuality(q); } return quality; }, // (with a number: stay there, for tests)
      calls: () => gl.info.render.calls, tris: () => gl.info.render.triangles
    };
    return self;
  };
  window.MinigolfWorld.LOOKS = LOOKS;
})();
