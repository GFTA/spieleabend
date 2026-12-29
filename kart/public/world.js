// The picture of a race: road, landscape, karts, sparks, camera. Knows nothing about rules, it draws what race.js holds.
// The landscapes are in scenery.js, karts and items in models.js.
window.KartWorld = function (canvas, o) {
  "use strict";
  o = o || {};
  const T = THREE, K = window.KartTrack, Rc = window.KartRace, small = matchMedia("(pointer:coarse)").matches, M = window.KartModels(T, small ? 0.62 : 1), F = window.KartFigures(T, M, small ? 0.62 : 1), { clamp, mix } = K; Object.assign(M.LOOK, window.KartDangers(T, M)); Object.assign(M.LOOK, window.KartDangers2(T, M));
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", stencil: false }); gl.debug.checkShaderErrors = !!o.tex; // costs time, only for looking for mistakes
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.type = T.PCFSoftShadowMap; gl.info.autoReset = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1.6, 0.25, 1400);
  const hemi = new T.HemisphereLight(0xffffff, 0x888888, 1), sun = new T.DirectionalLight(0xffffff, 2); scene.add(hemi, sun, sun.target);
  const V = (x, y, z) => new T.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), m1 = new T.Matrix4(), m2 = new T.Matrix4(), q1 = new T.Quaternion(), e1 = new T.Euler(), c1 = new T.Color();
  const time = { value: 0 }, fogU = { fogC: { value: new T.Color() }, fogN: { value: 100 }, fogF: { value: 400 } };
  const FOG = "uniform vec3 fogC; uniform float fogN, fogF; vec3 foggy(vec3 c, float d) { return mix(c, fogC, smoothstep(fogN, fogF, d)); }\n";
  const S = window.KartSurface(T, M, gl, { size: o.tex || (small ? 512 : 1024), fine: !small, time }), post = window.KartPost(T, gl);
  // shaders of our own write light; this turns it into screen colours when nothing comes after them. lin(): colours that were picked on a screen
  const OUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n", LIN = "vec3 lin(vec3 c){ return c * c * (.35 + .65 * c); }\n";
  let W = null; // the loaded world: { root, race, T, anims, ... }

  // how fine: px pixels per point (at most max of them), sh shadow map, msaa smooth edges, post the pictures after the picture, grass how dense
  const Q = [{ px: 2, max: 4.2e6, sh: 4096, msaa: 4, post: 1, ao: 1, bloom: 0.55, rays: 0.4, grass: 0.7 }, { px: small ? 1.6 : 1.5, max: small ? 1.5e6 : 2.6e6, sh: small ? 1024 : 2048, msaa: 4, post: 1, ao: 0, bloom: 0.5, rays: small ? 0 : 0.4, grass: small ? 0.35 : 0.6 },
    { px: 1.25, max: 1.1e6, sh: 0, msaa: small ? 2 : 0, post: 1, ao: 0, bloom: 0.45, rays: 0, grass: 0.22 }, { px: 1, max: 8e5, sh: 0, msaa: 0, post: 0, grass: 0 }];
  let level = small ? 1 : 0; // 0 finest .. 3
  // ---------- painted textures ----------
  const texs = new Map();
  function paint(key, w, h, draw, rep) {
    if (!texs.has(key)) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); texs.set(key, t); }
    return texs.get(key);
  }
  let sd = 1; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  function speckle(g, w, h, n, cols, a, r = 2) { for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.fillStyle = cols[Math.floor(rnd() * cols.length)]; const s = 0.6 + rnd() * r; g.fillRect(rnd() * w, rnd() * h, s, s); } g.globalAlpha = 1; }
  const NAMES = Object.keys(K.SURF);

  const ONE = new T.Matrix4();
  // ---------- nets that are cut into tiles, so what is out of sight costs nothing ----------
  class Pile {
    constructor(cell) { this.cell = cell || 90; this.nets = new Map(); this.kind = "cloth"; }
    // the same pile, but what is added is made of something else ("metal", "glow", [metal, rough, glow])
    of(kind) { const p = Object.create(this); p.kind = kind; return p; }
    at(x, z) { const k = Math.floor(x / this.cell) + ":" + Math.floor(z / this.cell); let n = this.nets.get(k); if (!n) this.nets.set(k, n = new M.Net()); return n.as(this.kind); }
    add(g, c, at, rot, size, c2) { this.at(at[0], at[2]).add(g, c, at, rot, size, c2); return this; }
    put(g, c, m, c2) { const e = m.elements; this.at(e[12], e[14]).put(g, c, m, c2); return this; }
    // a finished net with its own colours, in place already
    net(x, z, g, other) { (other || this).at(x, z).put(g, null, ONE); g.dispose(); }
    build(mat, root, shade) { for (const n of this.nets.values()) if (!n.empty) { const m = n.mesh(mat); m.castShadow = !!shade; m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); } }
  }
  // leaves that sway in the wind: triangles with a colour and how far each corner moves
  class Leaves {
    constructor(cell) { this.cell = cell || 90; this.nets = new Map(); }
    // pts: [x, y, z, sway, colour]; tris: corners; nrm: the light sees all of it from there
    add(pts, tris, nrm) { const p = pts[0], k = Math.floor(p[0] / this.cell) + ":" + Math.floor(p[2] / this.cell); let N = this.nets.get(k); if (!N) this.nets.set(k, N = { p: [], n: [], c: [], s: [], i: [] }); const b = N.p.length / 3; pts.forEach((q, i) => { N.p.push(q[0], q[1], q[2]); N.s.push(q[3]); c1.set(q[4]); N.c.push(c1.r, c1.g, c1.b); const n = nrm[i]; N.n.push(n[0], n[1], n[2]); }); for (const t of tris) N.i.push(b + t); }
    build(mat, root) { for (const N of this.nets.values()) { const g = M.geo(N.p, N.n, N.i); g.setAttribute("color", new T.Float32BufferAttribute(N.c, 3)); g.setAttribute("sway", new T.Float32BufferAttribute(N.s, 1)); const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); } }
  }

  // ---------- the road ----------
  const P3 = (R, i, d, h) => [R.x[i] + R.rx[i] * d + R.ux[i] * h, R.y[i] + R.ry[i] * d + R.uy[i] * h, R.z[i] + R.rz[i] * d + R.uz[i] * h];
  // strips along a ribbon. cols: list of [d(i), h(i)] across; tint(i, j) or uv
  function strip(R, i0, i1, cols, tint, way, cover) {
    const pos = [], nor = [], co = [], wa = [], ac = [], cv = [], sh = [], idx = [], n = cols.length;
    for (let i = i0; i <= i1; i++) { const q = i % R.n; for (let j = 0; j < n; j++) { const p = P3(R, q, cols[j][0](q), cols[j][1](q)); pos.push(p[0], p[1], p[2]); const f = cols[j][2] || [0, 1]; nor.push(R.rx[q] * f[0] + R.ux[q] * f[1], R.ry[q] * f[0] + R.uy[q] * f[1], R.rz[q] * f[0] + R.uz[q] * f[1]); if (tint) { c1.set(tint(q, j, i)); co.push(c1.r, c1.g, c1.b); } if (way) { wa.push(cols[j][0](q), R.s[q] + (i >= R.n ? R.len : 0), R.hw[q]); ac.push(R.rx[q], R.ry[q], R.rz[q]); } if (cover) { const w = cover(q, j); cv.push(w[0], w[1], w[2]); sh.push(w[3] === undefined ? 1 : w[3]); } } }
    for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); if (tint) g.setAttribute("color", new T.Float32BufferAttribute(co, 3)); if (way) { g.setAttribute("way", new T.Float32BufferAttribute(wa, 3)); g.setAttribute("across", new T.Float32BufferAttribute(ac, 3)); } if (cover) { g.setAttribute("cover", new T.Float32BufferAttribute(cv, 3)); g.setAttribute("shade", new T.Float32BufferAttribute(sh, 1)); } g.setIndex(idx); return g;
  }
  const isGround = (R, i) => R.ground[i % R.n];
  // runs of samples for which ok(i) holds, cut at length max
  function runs(R, ok, max) { const out = [], n = R.closed ? R.n : R.n - 1; let a = -1; for (let i = 0; i <= n; i++) { const y = i < n && ok(i); if (y && a < 0) a = i; if (a >= 0 && (!y || i - a >= max)) { if (i > a) out.push([a, i]); a = y ? i : -1; } } return out; }

  const dummy = new T.MeshBasicMaterial();
  let chaosOf = null;
  function road(L, st) {
    const Tk = L.T, root = L.root, solid = L.solid.of("plastic"), mats = {}, KIND = { road: "asphalt", snow: "asphalt" };
    const matOf = (s) => mats[s] = mats[s] || (st.space ? spaceRoad(s) : st.mats && st.mats[NAMES[s]] ? st.mats[NAMES[s]]() : S.road(KIND[NAMES[s]] || (NAMES[s] === "dirt" ? "sand" : NAMES[s]), st));
    Tk.ribs.forEach((R, r) => {
      const whole = (i) => isGround(R, i) && !R.brk[i % R.n], low = r ? -0.035 : 0, lim = (i) => R.hw[i] + R.sh[i];
      // where another road joins there is no wall
      R.open = [new Uint8Array(R.n), new Uint8Array(R.n)];
      if (Tk.ribs.length > 1) for (let i = 0; i < R.n; i++) for (const s of [0, 1]) { const p = P3(R, i, (s ? 1 : -1) * lim(i), 0.4); if (Tk.other(p[0], p[1], p[2], r, 3)) R.open[s][i] = 1; }
      for (const [a, b] of runs(R, whole, 44)) {
        for (let i = a; i < b; ) { // one net per kind of surface
          let j = i; while (j < b && R.surf[j] === R.surf[i]) j++;
          const w = R.surf[i], c = [-1, -0.5, 0, 0.5, 1].map((f) => [(q) => f * R.hw[q], () => low, [0, 1], (f + 1) / 2]);
          const m = new T.Mesh(strip(R, i, j, c, null, true), matOf(w)); if (st.space) m.renderOrder = 1; m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); i = j;
        }
        if (R.sh[a] > 0.1 || R.sh[b % R.n] > 0.1) for (const s of [-1, 1]) {
          const c = [[(q) => s * (R.hw[q] - 0.05), () => low - 0.02], [(q) => s * (R.hw[q] + R.sh[q] * 0.5), () => low + 0.02], [(q) => s * lim(q), () => low]]; if (s < 0) c.reverse();
          const m = new T.Mesh(strip(R, a, b, c, null, false, (q, j) => st.shoulder(R, q, j)), L.groundMat || new T.MeshStandardMaterial()); m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m);
        }
        // a bridge has a body
        if (R.deck[a] || R.deck[b % R.n]) { const l = R.loop[a] ? 0.35 : 0.8, dk = st.deck || "#7b6a5a", dk2 = M.shade(dk, -0.35), e = 0.25; solid.net(R.x[a], R.z[a], strip(R, a, b, [[(q) => -lim(q) - e, () => 0.02, [-1, 0]], [(q) => -lim(q) - e, () => -l, [-1, 0]], [(q) => -lim(q) - e, () => -l, [0, -1]], [(q) => lim(q) + e, () => -l, [0, -1]], [(q) => lim(q) + e, () => -l, [1, 0]], [(q) => lim(q) + e, () => 0.02, [1, 0]]].reverse(), (q, j, i) => (j === 2 || j === 3 ? (R.loop[a] ? (Math.floor(i / 5) % 2 ? dk : M.shade(dk, 0.28)) : dk2) : Math.floor(i / 6) % 2 ? dk : M.shade(dk, 0.12))), st.space ? L.solid.of([0, 0.4, 0.3]) : null); }
      }
      // red and white along the bends
      if (!r) for (const [a, b] of runs(R, (i) => whole(i) && R.surf[i] === 0 && Math.abs(R.k[i]) > 1 / 75 && !R.loop[i], 40)) for (const s of [-1, 1]) {
        const c = [[-0.12, 0.0, -0.5, 0.85], [0.02, 0.09, -0.35, 0.93], [0.3, 0.14, -0.05, 1], [0.7, 0.14, 0.05, 1], [0.98, 0.09, 0.35, 0.93], [1.1, 0.0, 0.5, 0.85]].map(([o1, h, no, nu]) => [(q) => s * (R.hw[q] + o1), () => h, [s * no, nu]]); if (s < 0) c.reverse();
        const m = new T.Mesh(strip(R, a, b, c, (q, j, i) => st.curb[Math.floor(i / 2) % 2]).toNonIndexed(), dummy); const A = m.geometry.attributes.color.array; for (let i = 0; i < A.length; i += 18) { for (let k = 3; k < 18; k++) A[i + k] = A[i + k % 3]; } solid.net(R.x[a], R.z[a], m.geometry);
      }
      // walls
      for (const s of [0, 1]) for (const [a, b] of runs(R, (i) => whole(i) && (s ? R.er[i] : R.el[i]) && !R.open[s][i], 44)) L.wall(R, r, s ? 1 : -1, a, b, lim);
      for (const s of [0, 1]) if (R.deck[0] || !r) for (const [a, b] of runs(R, (i) => whole(i) && !(s ? R.er[i] : R.el[i]) && !R.open[s][i], 44)) { // an open edge: a line one can see
        const d = s ? 1 : -1, c = [[(q) => d * (lim(q) - 0.45), () => 0.03], [(q) => d * (lim(q) + 0.1), () => 0.05]]; if (d < 0) c.reverse(); L.solid.of([0, 0.4, 1.2]).net(R.x[a], R.z[a], strip(R, a, b, c, (q, j, i) => (st.edge || ["#ffd23f", "#ff5a3c"])[Math.floor(i / 2) % 2 ? 0 : 1]));
      }
    });
    // where a side way passes close beside the main road (nothing that spans the road may stand there), and where there is room for something big
    { const M0 = Tk.ribs[0]; L.side = new Uint8Array(M0.n); for (const Q of Tk.ribs.slice(1)) for (let i = 0; i < M0.n; i++) for (const s of [1, -1]) { if (L.side[i]) break; const l = s * (M0.hw[i] + M0.sh[i] + 2.6), x = M0.x[i] + M0.rx[i] * l, z = M0.z[i] + M0.rz[i] * l; for (let k = 0; k < Q.n; k += 2) if ((Q.x[k] - x) ** 2 + (Q.z[k] - z) ** 2 < (Q.hw[k] + 3.4) ** 2 && Math.abs(Q.y[k] - M0.y[i]) < 12) { L.side[i] = 1; break; } } }
    L.far = (x, z) => { let m = 1e9; for (const Q of Tk.ribs) for (let i = 0; i < Q.n; i += 4) { const d = Math.hypot(Q.x[i] - x, Q.z[i] - z) - Q.hw[i] - Q.sh[i]; if (d < m) m = d; } return m; };
    L.spot = (x, z, r) => { for (let q = 0; q < 420; q += 6) for (let i = 0; i < (q ? 20 : 1); i++) { const a = i * 0.314 + q, px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q; if (L.far(px, pz) >= r) return [px, pz]; } return null; }; // the nearest place with so much room
    L.away = (a, from, r) => { let q = from; while (q < 900 && L.far(L.ground.cx + Math.sin(a) * q, L.ground.cz + Math.cos(a) * q) < r) q += 10; return q; }; // how far out in this direction, so that no road comes closer than r
    // pads: arrows that run forward
    const padMat = new T.ShaderMaterial({ uniforms: { time, ...fogU }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: "varying vec2 q; varying float d; void main(){ q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: FOG + LIN + "varying vec2 q; varying float d; uniform float time; void main(){ float x = abs(q.x - .5) * 2., y = q.y * 3. - time * 2.6 + x * .9; float a = smoothstep(.0, .12, fract(y)) * smoothstep(.62, .5, fract(y)); float e = smoothstep(.86, .93, x); vec3 c = mix(vec3(.05,.16,.5), vec3(.1,.85,1.), .35); c = mix(c, vec3(1.,.83,.1), a); c = mix(c, vec3(1.), e); gl_FragColor = vec4(foggy(lin(c) * (.9 + 1.9 * a), d), .96); " + OUT + "}" });
    // the rails something slides on
    const rail = (p) => { const l = p.go + p.w + 0.3; for (const z of [p.l * 0.2, p.l * 0.8]) { const q = Tk.place(p.r, p.s + z, p.d, 0.03, {}); L.solid.of("metal").put(M.box(l * 2, 0.05, 0.34), "#3a3f52", basis(q)); for (const s of [1, -1]) { const e = Tk.place(p.r, p.s + z, p.d + s * l, 0.1, {}); L.solid.of([0, 0.3, 1.8]).add(M.ball(0.2, 8), "#ffb42e", [e.x, e.y, e.z]); } } };
    const patch = (r, s, d, w, l, h, mat, sub) => { const R = Tk.ribs[r], n = Math.max(2, Math.ceil(l)), pos = [], uv = [], nor = [], idx = []; for (let i = 0; i <= n; i++) for (const e of sub || [-1, 1]) { const q = Tk.place(r, s + l * i / n, d + e * w, typeof h === "function" ? h(i / n) : h, {}); pos.push(q.x, q.y, q.z); nor.push(q.ux, q.uy, q.uz); uv.push((e + 1) / 2, i / n); } for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); void R; const m = new T.Mesh(g, mat); m.matrixAutoUpdate = false; root.add(m); return m; };
    L.patch = patch;
    L.slide = []; // [thing, group, factor]: what moves to and fro on the road
    for (const p of Tk.pads) { const m = patch(p.r, p.s, p.d, p.w, p.l, 0.05, padMat); if (p.go) { m.frustumCulled = false; L.slide.push([p, m, "patch"]); rail(p); } }
    const cutSign = () => new T.MeshBasicMaterial({ side: T.DoubleSide, map: paint("cutsign", 256, 128, (g) => { g.fillStyle = "#1b1d2b"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#ffd23f"; g.fillRect(6, 6, 244, 116); g.strokeStyle = "#1b1d2b"; g.lineWidth = 17; g.lineJoin = "miter"; for (const y of [44, 84]) { g.beginPath(); g.moveTo(78, y + 26); g.lineTo(128, y - 10); g.lineTo(178, y + 26); g.stroke(); } }) });
    // a fast way that branches off: arrows of light where it leaves the road, so that one sees it in time
    const cutMat = new T.ShaderMaterial({ uniforms: { time, ...fogU }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: "varying vec2 q; varying float d; void main(){ q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: FOG + LIN + "varying vec2 q; varying float d; uniform float time; void main(){ float x = abs(q.x - .5) * 2., y = q.y * 3. + x * .8 - .8, f = fract(y), a = smoothstep(.0, .06, f) * smoothstep(.5, .44, f) * smoothstep(1., .92, x) * step(0., y) * step(y, 3.); if (a < .02) discard; float w = .55 + .45 * sin(time * 7. - floor(y) * 1.4); gl_FragColor = vec4(foggy(lin(vec3(1., .86, .2)) * (.9 + 1.5 * w), d), a * .95); " + OUT + "}" });
    Tk.ribs.forEach((R, r) => { if (!r || R.surf[R.n >> 1] === 2) return; patch(r, Math.max(1, R.fork - 2), 0, 1.7, 9, 0.05, cutMat);
      if (R.way.tag !== "cut") return; // and a little gate over it
      const i = Tk.idx(R, R.fork + 10), w = R.hw[i] + 0.6, yaw = Math.atan2(R.tx[i], R.tz[i]), P = L.solid.of("metal"), g = st.gate || ["#3a3f52", "#ffd23f", "#ff5a4d"]; for (const s of [1, -1]) { const a = P3(R, i, s * w, 2.9); P.add(M.cyl(0.2, 0.26, 6.6, 12), g[0], a); L.solid.of([0, 0.3, 2.2]).add(M.ball(0.36, 12), "#ffd23f", P3(R, i, s * w, 6.3)); }
      P.add(M.box(w * 2, 0.4, 0.4), g[0], P3(R, i, 0, 5.7), [0, yaw, 0]); const b = P3(R, i, 0, 6.9), m = new T.Mesh(new T.PlaneGeometry(4.4, 2.2), cutSign()); m.position.set(b[0], b[1], b[2]); m.rotation.y = yaw + Math.PI; root.add(m); });
    // belts: rubber with arrows that run the way it carries one
    for (const p of Tk.belts) { const v = p.v || p.side, mat = new T.ShaderMaterial({ uniforms: { time, v: { value: Math.abs(v) }, dir: { value: p.side ? new T.Vector2(Math.sign(p.side), 0) : new T.Vector2(0, Math.sign(p.v)) }, size: { value: new T.Vector2(p.w * 2, p.l) }, tone: { value: new T.Color(p.side ? "#b98aff" : p.v > 0 ? "#4fe07a" : "#ff6a4f") }, ...fogU }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: "varying vec2 q; varying float d; void main(){ q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: FOG + LIN + "varying vec2 q; varying float d; uniform float time, v; uniform vec2 dir, size; uniform vec3 tone; void main(){ vec2 p = (q - vec2(.5, 0.)) * size; float a = dot(p, dir), b = abs(dot(p, vec2(dir.y, dir.x))); if (dir.x != 0.) b = abs(fract(p.y / 4.5) - .5) * 4.5; else b = abs(p.x); float y = fract((a + b * .8 - time * v) / 4.); float ar = smoothstep(.0, .04, y) * smoothstep(.34, .3, y) * smoothstep(1.9, 1.75, b); float rib = smoothstep(.42, .5, abs(fract((a - time * v) * 1.4) - .5)); vec3 c = mix(vec3(.24, .25, .32), vec3(.17, .18, .24), rib); c = mix(c, tone, ar); vec2 e = min(q, 1. - q) * size; c = mix(vec3(1., .83, .2), c, smoothstep(.16, .22, min(e.x, e.y))); gl_FragColor = vec4(foggy(lin(c) * 1.1, d), 1.); " + OUT + "}" }); patch(p.r, p.s, p.d, p.w, p.l, 0.045, mat); }
    // turntables, and the barrel one is shot out of
    L.discs = Tk.discs.map((p) => { const q = Tk.place(p.r, p.c, p.d, 0.03, {}), g = new T.Group(), m = (M.LOOK.DISC[st.disc] || M.LOOK.DISC.plate)(p.rad, st, p.w); g.matrixAutoUpdate = false; g.matrix.copy(basis(q)); m.traverse((x) => { x.receiveShadow = true; }); g.add(m); root.add(g); return { p, m }; });
    { const R0 = Tk.ribs[0]; for (let i = 0; i < R0.n; i++) if (R0.gun[i] && !R0.gun[(i + R0.n - 1) % R0.n]) { const q = Tk.place(0, R0.s[i] - 0.5, 0, 0, {}), m = M.LOOK.CANNON(R0.hw[i] + R0.sh[(i + R0.n - 6) % R0.n], st.gun); m.matrixAutoUpdate = false; m.matrix.copy(basis(q)); m.traverse((x) => { x.castShadow = x.receiveShadow = true; }); root.add(m); L.cannon = { m, q, t: 9 }; } }
    // springs, drums, mushrooms
    L.springs = Tk.jumps.map((p) => { const q = Tk.place(p.r, p.s + p.l / 2, p.d, 0, {}), g = new T.Group(), m = (M.LOOK.SPRING[st.spring] || M.LOOK.SPRING.spring)(st.springC), k = Math.min(1.25, p.w / 1.9); m.scale.set(k, 1, 1.05); g.matrixAutoUpdate = false; g.matrix.copy(basis(q)); m.traverse((x) => { x.castShadow = x.receiveShadow = true; }); g.add(m); root.add(g); if (p.go) { L.slide.push([p, g, "base"]); rail(p); } return { p, m, t: 1, k }; });
    const rampTex = paint("ramp", 128, 256, (g, w, h) => { g.fillStyle = "#ff9a1f"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff3c4"; for (const y of [30, 115, 200]) { g.beginPath(); g.moveTo(64, y - 22); g.lineTo(112, y + 26); g.lineTo(112, y + 50); g.lineTo(64, y + 4); g.lineTo(16, y + 50); g.lineTo(16, y + 26); g.fill(); } g.fillStyle = "#c2410c"; g.fillRect(0, 0, 9, h); g.fillRect(w - 9, 0, 9, h); }), rampMat = new T.MeshStandardMaterial({ map: rampTex, side: T.DoubleSide, roughness: 0.45, emissive: 0xffffff, emissiveMap: rampTex, emissiveIntensity: 0.12 });
    for (const p of Tk.ramps) {
      if (p.go || p.flap) { // one that slides on rails, or folds up out of the road
        const g = new T.Group(), K = 8, pos = [], uv = [], id = [], side = []; for (let i = 0; i <= K; i++) { const f = i / K, y = p.up * f * (0.6 + 0.4 * f) + 0.03; for (const e of [1, -1]) { pos.push(e * p.w, y, f * p.l); uv.push(e > 0 ? 0 : 1, f); side.push(e * p.w, y - 0.03, f * p.l, e * p.w, 0, f * p.l); } if (i < K) id.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
        const top = new T.BufferGeometry(); top.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); top.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); top.setIndex(id); top.computeVertexNormals();
        const n = new M.Net().as("plastic"), v = (i, e, b) => side.slice((i * 2 + (e > 0 ? 0 : 1)) * 6 + (b ? 3 : 0), (i * 2 + (e > 0 ? 0 : 1)) * 6 + (b ? 6 : 3)); for (let i = 0; i < K; i++) for (const e of [1, -1]) n.put(M.geo([...v(i, e, 0), ...v(i + 1, e, 0), ...v(i, e, 1), ...v(i + 1, e, 1)], null, e > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]), "#d9601a", m1.identity()); n.put(M.geo([...v(K, 1, 0), ...v(K, -1, 0), ...v(K, 1, 1), ...v(K, -1, 1)], null, [0, 2, 1, 1, 2, 3, 0, 1, 2, 1, 3, 2]), "#c2410c", m1);
        const a = new T.Mesh(top, rampMat), b = n.mesh(M.cloth); a.castShadow = b.castShadow = a.receiveShadow = true; g.add(a, b); g.matrixAutoUpdate = false; root.add(g); L.slide.push([p, g, "ramp"]); if (p.go) rail(p);
        if (p.flap) { const q = Tk.place(p.r, p.s + p.l / 2, p.d, 0.02, {}); L.solid.of("metal").put(M.box(p.w * 2 + 0.7, 0.05, p.l + 0.7), "#3a3f52", basis(q)); for (const e of [1, -1]) for (let i = 0; i < 4; i++) { const w = Tk.place(p.r, p.s + i * p.l / 3, p.d + e * (p.w + 0.5), 0.08, {}); L.solid.of([0, 0.3, 1.8]).add(M.ball(0.16, 8), i % 2 ? "#ff5a3c" : "#ffd23f", [w.x, w.y, w.z]); } }
        continue;
      }
      patch(p.r, p.s, p.d, p.w, p.l, (f) => 0.03 + p.up * f * (0.6 + 0.4 * f), rampMat);
      const q = Tk.place(p.r, p.s + p.l, p.d, 0, {}), a = (d, h) => [q.x + q.rx * d + q.ux * h, q.y + q.ry * d + q.uy * h, q.z + q.rz * d + q.uz * h], z = Tk.place(p.r, p.s, p.d, 0, {}), b = (d) => [z.x + z.rx * d, z.y + z.ry * d, z.z + z.rz * d], A = a(-p.w, 0), B = a(p.w, 0), C = a(p.w, p.up), D = a(-p.w, p.up);
      solid.at(q.x, q.z).put(M.geo([...A, ...B, ...C, ...D], null, [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]), "#c2410c", m1.identity()); solid.at(q.x, q.z).put(M.geo([...b(-p.w), ...A, ...D, ...b(p.w), ...B, ...C], null, [0, 1, 2, 2, 1, 0, 3, 4, 5, 5, 4, 3]), "#d9601a", m1);
    }
    patch(0, Tk.start - 1.6, 0, Tk.ribs[0].hw[0], 3.2, 0.03, new T.MeshStandardMaterial({ roughness: 0.6, map: paint("check", 256, 64, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? "#15161c" : "#fff"; g.fillRect(x * w / 16, y * h / 4, w / 16, h / 4); } }), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // arrows on the outside of tight bends
    const sign = (right) => paint("sign" + st.id + right, 128, 128, (g) => { g.fillStyle = st.sign[0]; g.fillRect(0, 0, 128, 128); g.strokeStyle = st.sign[1]; g.lineWidth = 20; g.lineJoin = "miter"; for (const x of [26, 70]) { g.beginPath(); const f = (v) => (right ? v : 128 - v); g.moveTo(f(x), 22); g.lineTo(f(x + 34), 64); g.lineTo(f(x), 106); g.stroke(); } });
    const R0 = Tk.ribs[0], put = { 1: [], 0: [] }; let lastS = -99;
    for (let i = 0; i < R0.n; i++) if (Math.abs(R0.k[i]) > 1 / 48 && R0.ground[i] && !R0.loop[i] && R0.uy[i] > 0.75 && R0.s[i] - lastS > 9) { const d = -Math.sign(R0.k[i]); if (d < 0 ? R0.open[0][i] || !R0.el[i] : R0.open[1][i] || !R0.er[i]) continue; lastS = R0.s[i]; const p = P3(R0, i, d * (R0.hw[i] + R0.sh[i] + 0.35), 1.75); if (Tk.ribs.some((Q, r) => { if (!r) return false; for (let k = 0; k < Q.n; k += 2) if ((Q.x[k] - p[0]) ** 2 + (Q.z[k] - p[2]) ** 2 < (Q.hw[k] + 2) ** 2) return true; return false; })) continue; /* not on a side way */ v1.set(-R0.rx[i] * d, 0, -R0.rz[i] * d).addScaledVector(v2.set(R0.tx[i], 0, R0.tz[i]), -0.55).normalize(); m2.makeBasis(v2.set(v1.z, 0, -v1.x), v3.set(0, 1, 0), v1); m2.setPosition(p[0], p[1], p[2]); put[R0.k[i] > 0 ? 1 : 0].push(m2.clone()); solid.put(M.box(0.14, 2.2, 0.14), "#e8ecf5", m1.makeTranslation(p[0] - v1.x * 0.12, p[1] - 1.1, p[2] - v1.z * 0.12)); }
    for (const k of [0, 1]) if (put[k].length) { const m = new T.InstancedMesh(new T.PlaneGeometry(1.9, 1.5), new T.MeshStandardMaterial({ map: sign(!!k), side: T.DoubleSide, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: st.night ? 1.1 : 0.12, emissiveMap: sign(!!k) }), put[k].length); put[k].forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; root.add(m); }
    L.chaos = Tk.def.acts && window.KartChaos ? (chaosOf = chaosOf || window.KartChaos(T, M, { P3, strip, runs, basis, dust, fire, small, clamp, mix, time, burst, FOG, LIN, OUT, fogU, cam, sun, hemi, scene }))(L, (w) => matOf(w), st) : null;
  }
  // the ribbon of light: dark glass that mirrors the sky, with a glowing net and sparks in it
  function spaceRoad() { return new T.ShaderMaterial({ uniforms: { time, sky: { value: S.pano }, ...fogU }, side: T.DoubleSide,
    vertexShader: "attribute vec3 way; varying vec3 w; varying float d; varying vec3 n, v; void main(){ w = way; n = normal; vec4 p = modelViewMatrix * vec4(position, 1.); v = position - cameraPosition; d = -p.z; gl_Position = projectionMatrix * p; }",
    fragmentShader: FOG + LIN + S.PANO + `varying vec3 w; varying float d; varying vec3 n, v; uniform float time; uniform sampler2D sky; vec3 hue(float h){ return .55 + .45 * cos(6.2832 * (h + vec3(0., .33, .67))); } float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 g = w.xy / 2.; vec2 c = floor(g), f = fract(g); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), near = smoothstep(120., 15., d), r = rnd(c), x = w.x / w.z; vec3 N = normalize(n), I = normalize(v); if (dot(N, I) > 0.) N = -N; float fr = pow(1. - abs(dot(N, I)), 4.);
        vec3 a = lin(hue(w.y * .0072 + x * .09 - time * .05)); float wave = .5 + .5 * sin(w.y * .11 - time * 1.7 + x * 1.3); vec3 col = a * (.34 + .2 * wave) + vec3(.02, .015, .07); col *= .86 + .28 * r; col *= mix(.72, 1., smoothstep(.04, .13, e)); col += a * .16 * smoothstep(.2, .06, e);
        col += pano(sky, reflect(I, normalize(N + (vec3(rnd(c + 1.), rnd(c + 2.), rnd(c + 3.)) - .5) * .05))) * (.12 + .8 * fr); col = mix(col, mix(a, vec3(1.), .55) * 1.15, smoothstep(.034, .016, e) * (.3 + .7 * near));
        float tw = max(0., sin(time * (1.5 + r * 3.) + r * 40.)); col += vec3(3.) * step(.94, r) * tw * smoothstep(.22, .0, length(f - .5)) * near; float b = abs(x); col = mix(col, vec3(2.6, 2.4, 1.9), smoothstep(.955, .97, b)); col += a * 2.2 * smoothstep(.8, 1., b); float ar = smoothstep(.09, .06, abs(abs(w.x) - fract(w.y / 26. - time * .9) * 0. - (1. - fract(w.y / 26. - time * .55)) * 1.4)) * step(abs(w.x), 1.4) * step(.5, fract(w.y / 26. - time * .55)); col += vec3(1.2) * ar * near;
        gl_FragColor = vec4(foggy(col, d), 1.); ` + OUT + "}" }); }

  // ---------- ground ----------
  // A grid of heights that meets the road at its edge. st.base(x, z, dist) = the land away from it; dist = distance to the nearest road edge
  function terrain(L, st) {
    const Tk = L.T, S5 = small ? 5 : 3.6, pad = st.pad || 150; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const R of Tk.ribs) for (let i = 0; i < R.n; i++) { x0 = Math.min(x0, R.x[i]); x1 = Math.max(x1, R.x[i]); z0 = Math.min(z0, R.z[i]); z1 = Math.max(z1, R.z[i]); }
    x0 = Math.floor((x0 - pad) / S5) * S5; z0 = Math.floor((z0 - pad) / S5) * S5; const nx = Math.ceil((x1 + pad - x0) / S5) + 1, nz = Math.ceil((z1 + pad - z0) / S5) + 1, N = nx * nz;
    const dg = new Float32Array(N).fill(1e3), hg = new Float32Array(N), da = new Float32Array(N).fill(1e3), top = new Float32Array(N).fill(1e3), reach = new Float32Array(N).fill(30);
    Tk.ribs.forEach((R, r) => {
      const soft = new Float32Array(R.n).fill(st.reach || 30); // near a bridge or a jump the land falls away sooner
      if (!r) for (let i = 0; i < R.n; i++) if (R.deck[i] || !R.ground[i]) for (let a = -40; a <= 40; a++) { const j = (i + a + R.n) % R.n, v = 3 + Math.abs(a) * 0.62; if (v < soft[j]) soft[j] = v; }
      for (let i = 0; i < R.n; i += 2) {
        const lim = R.hw[i] + R.sh[i], ground = R.ground[i] && !R.deck[i], rad = lim + 46, a0 = Math.max(0, Math.ceil((R.x[i] - rad - x0) / S5)), a1 = Math.min(nx - 1, Math.floor((R.x[i] + rad - x0) / S5)), b0 = Math.max(0, Math.ceil((R.z[i] - rad - z0) / S5)), b1 = Math.min(nz - 1, Math.floor((R.z[i] + rad - z0) / S5));
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
          const dx = x0 + a * S5 - R.x[i], dz = z0 + b * S5 - R.z[i], dd = Math.sqrt(dx * dx + dz * dz) - lim, k = b * nx + a; if (dd < da[k]) da[k] = dd;
          if (ground) { if (dd < dg[k] - 0.01) { const across = clamp(dx * R.rx[i] + dz * R.rz[i], -lim, lim); dg[k] = dd; hg[k] = R.y[i] + R.ry[i] * across; reach[k] = soft[i]; } }
          else if (dd < 5) top[k] = Math.min(top[k], R.y[i] - (R.ground[i] ? 3.4 : 7) - Math.max(0, 0)); }
      }
    });
    // farther out a coarse look is enough: how far the nearest road is, up to 190
    for (const R of Tk.ribs) for (let i = 0; i < R.n; i += 9) { const lim = R.hw[i] + R.sh[i], rad = lim + 190, a0 = Math.max(0, Math.ceil((R.x[i] - rad - x0) / S5)), a1 = Math.min(nx - 1, Math.floor((R.x[i] + rad - x0) / S5)), b0 = Math.max(0, Math.ceil((R.z[i] - rad - z0) / S5)), b1 = Math.min(nz - 1, Math.floor((R.z[i] + rad - z0) / S5)); for (let b = b0; b <= b1; b++) { const dz = z0 + b * S5 - R.z[i], k0 = b * nx; for (let a = a0; a <= a1; a++) { const k = k0 + a; if (da[k] < 40) continue; const dx = x0 + a * S5 - R.x[i], dd = Math.sqrt(dx * dx + dz * dz) - lim; if (dd < da[k]) da[k] = dd; } } }
    const from2 = (F) => (x, z) => { const a = Math.round((x - x0) / S5), b = Math.round((z - z0) / S5); return a < 0 || b < 0 || a >= nx || b >= nz ? 1e3 : F[b * nx + a]; };
    const H = new Float32Array(N), pos = new Float32Array(N * 3), nm = new Float32Array(N * 3), cov = new Float32Array(N * 4);
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      const k = b * nx + a, x = x0 + a * S5, z = z0 + b * S5, d = Math.max(0, dg[k]), w = K.ease(d / reach[k]), base = st.base(x, z, dg[k], da[k]); let h = dg[k] > 900 ? base : mix(hg[k] - 0.3 - Math.min(0.25, Math.max(0, 3 - Math.abs(dg[k])) * 0.05), base, w); if (dg[k] < 2) h = hg[k] - 0.42; h = Math.min(h, Math.max(top[k], st.floor || -8)); H[k] = h;
    }
    if (st.blocks) { // a land of cubes: every square is flat, its height a whole step, sides where the next one is lower
      const B = st.blocks, h2 = new Float32Array(N); for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) { const k = b * nx + a; h2[k] = Math.floor(Math.min(H[k], H[k + 1], H[k + nx], H[k + nx + 1]) / B.step + 0.02) * B.step; } H.set(h2); const cell = (x, z) => clamp(Math.floor((z - z0) / S5), 0, nz - 2) * nx + clamp(Math.floor((x - x0) / S5), 0, nx - 2);
      const q = (P, C1, n, c) => { const N1 = L.solid.of("cloth").at(P[0], P[2]), o1 = N1.p.length / 3; for (let i = 0; i < 4; i++) { N1.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N1.n.push(n[0], n[1], n[2]); N1.c.push(c.r * C1[i], c.g * C1[i], c.b * C1[i]); N1.m.push(0, 0.9, 0); } N1.i.push(o1, o1 + 1, o1 + 2, o1, o1 + 2, o1 + 3); };
      for (let b = 1; b < nz - 2; b++) for (let a = 1; a < nx - 2; a++) { const k = b * nx + a, h = h2[k], x = x0 + a * S5, z = z0 + b * S5, d = Math.min(dg[k], dg[k + 1], dg[k + nx]); c1.set(B.top(x, h, z, d, (a + b) % 2)); q([x, h, z, x, h, z + S5, x + S5, h, z + S5, x + S5, h, z], [1, 1, 1, 1], [0, 1, 0], c1); for (const [da2, db, P, n] of [[1, 0, (u, w) => [x + S5, u, z + S5, x + S5, w, z + S5, x + S5, w, z, x + S5, u, z], [1, 0, 0]], [-1, 0, (u, w) => [x, u, z, x, w, z, x, w, z + S5, x, u, z + S5], [-1, 0, 0]], [0, 1, (u, w) => [x, u, z + S5, x, w, z + S5, x + S5, w, z + S5, x + S5, u, z + S5], [0, 0, 1]], [0, -1, (u, w) => [x + S5, u, z, x + S5, w, z, x, w, z, x, u, z], [0, 0, -1]]]) { const l = h2[(b + db) * nx + a + da2]; let u = h; if (l >= h) continue; c1.set(B.edge); const e = Math.max(l, h - 0.5); q(P(u, e), [1, 1, 1, 1], n, c1); u = e; if (l < u) { c1.set(B.side); q(P(u, l), [1, 0.72, 0.72, 1], n, c1); } } }
      return { at: (x, z) => H[cell(x, z)], weight: () => 0, edge: from2(da), land: from2(dg), x0, z0, x1: x0 + (nx - 1) * S5, z1: z0 + (nz - 1) * S5 };
    }
    const at = (x, z) => { const u = clamp((x - x0) / S5, 0, nx - 1.001), v = clamp((z - z0) / S5, 0, nz - 1.001), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, k = b * nx + a; return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + nx] * (1 - f) + H[k + nx + 1] * f) * g; };
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const k = b * nx + a, x = x0 + a * S5, z = z0 + b * S5, hx = (H[b * nx + Math.min(nx - 1, a + 1)] - H[b * nx + Math.max(0, a - 1)]) / (2 * S5), hz = (H[Math.min(nz - 1, b + 1) * nx + a] - H[Math.max(0, b - 1) * nx + a]) / (2 * S5); pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z; const w = st.cover(x, H[k], z, Math.sqrt(hx * hx + hz * hz), dg[k]); cov[k * 4] = w[0]; cov[k * 4 + 1] = w[1]; cov[k * 4 + 2] = w[2]; cov[k * 4 + 3] = w[3] === undefined ? 1 : w[3]; nm[k * 3] = -hx; nm[k * 3 + 1] = 1; nm[k * 3 + 2] = -hz; }
    // tiles of 24 x 24, so what lies behind is not drawn
    for (let b = 0; b < nz - 1; b += 24) for (let a = 0; a < nx - 1; a += 24) {
      const w = Math.min(24, nx - 1 - a), h = Math.min(24, nz - 1 - b), p = [], c = [], e = [], nn = [], id = []; let lo = 1e9;
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const k = (b + j) * nx + a + i; p.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); c.push(cov[k * 4], cov[k * 4 + 1], cov[k * 4 + 2]); e.push(cov[k * 4 + 3]); const l = 1 / Math.hypot(nm[k * 3], 1, nm[k * 3 + 2]); nn.push(nm[k * 3] * l, l, nm[k * 3 + 2] * l); lo = Math.max(lo === 1e9 ? -1e9 : lo, H[k]); }
      if (st.water !== undefined && lo < st.water - 3) continue;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * (w + 1) + i; id.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nn, 3)); g.setAttribute("cover", new T.Float32BufferAttribute(c, 3)); g.setAttribute("shade", new T.Float32BufferAttribute(e, 1)); g.setIndex(id); const m = new T.Mesh(g, L.groundMat); m.receiveShadow = true; m.matrixAutoUpdate = false; L.root.add(m);
    }
    const weight = (x, z) => { const a = Math.round((x - x0) / S5), b = Math.round((z - z0) / S5); return a < 1 || b < 1 || a >= nx - 1 || b >= nz - 1 ? 0 : cov[(b * nx + a) * 4]; };
    return { at, weight, edge: from2(da), land: from2(dg), x0, z0, x1: x0 + (nx - 1) * S5, z1: z0 + (nz - 1) * S5 };
  }

  // ---------- karts ----------
  const wheelGeo = M.wheel(), blobTex = paint("blob", 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, "rgba(0,0,0,.62)"); r.addColorStop(0.55, "rgba(0,0,0,.4)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const flameMat = new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: "attribute vec4 tone; varying vec4 c; varying float y; void main(){ c = tone; y = position.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }", fragmentShader: "varying vec4 c; varying float y; void main(){ float a = clamp(1. - y, 0., 1.); gl_FragColor = vec4(mix(c.rgb * 2., vec3(2.6, 2.4, 2.), a * a * .6) * c.a * a, 1.); " + OUT + "}" });
  const bubbleMat = new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, vertexShader: "varying vec3 n, p; void main(){ n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); p = normalize(-q.xyz); gl_Position = projectionMatrix * q; }", fragmentShader: "uniform float time; varying vec3 n, p; void main(){ float f = pow(1. - abs(dot(n, p)), 1.9); vec3 c = .6 + .4 * cos(6.28 * (f * 1.6 + n.y * .5 + time * .25 + vec3(0., .33, .67))); float g = pow(max(0., dot(normalize(n + vec3(-.35, -.5, 0.)), p)), 90.); gl_FragColor = vec4(c * 1.5 + g * 6., clamp(.07 + f * .85 + g, 0., 1.)); " + OUT + "}" });
  // a driver in a kart: painted hull, everything else, body, head. Used for the race, the garage and the podium. p: { kart, av (avatar), color }
  function driverKart(p) {
    const k = (M.KARTS[p.kart] || M.KARTS.flitzer)(p.color), g = new T.Group(), hull = k.hull.mesh(M.paint), net = k.net.mesh(M.cloth), bd = M.body(p.color).mesh(M.cloth), hd = new T.Mesh(F(p.av), M.cloth); hd.userData.keep = true;
    bd.position.set(...k.seat); hd.position.set(k.seat[0], k.seat[1] + 0.98, k.seat[2] + 0.03); hd.scale.setScalar(1.12); for (const m of [hull, net, bd, hd]) m.castShadow = m.receiveShadow = true; g.add(hull, net, bd, hd);
    let gun = null; if (p.av2) { // the one in the back stands on a board behind the seat and turns to where he aims
      const n = new M.Net().as("metal").add(M.box(1.05, 0.1, 0.8), "#3a3f52", [0, 0, 0]).as("gloss").add(M.box(1.09, 0.06, 0.1), "#ffd23f", [0, 0.03, -0.4]); for (const x of [0.46, -0.46]) n.as("metal").add(M.cyl(0.035, 0.035, 0.5, 8), "#c9d2e2", [x, 0.27, 0.32]); n.add(M.cyl(0.035, 0.035, 0.95, 8), "#c9d2e2", [0, 0.52, 0.32], [0, 0, Math.PI / 2]);
      const at = [0, k.seat[1] + 0.2, k.seat[2] - 0.92], board = n.mesh(M.cloth), b2 = M.body(p.color2 || p.color).mesh(M.cloth), h2 = new T.Mesh(F(p.av2), M.cloth), top = new T.Group(), hold = new T.Group(); h2.userData.keep = true; board.position.set(...at); b2.position.set(0, 0.42, 0); h2.position.set(0, 1.4, 0.03); h2.scale.setScalar(1.12); hold.position.set(0.34, 1.0, 0.62); top.position.set(...at); top.add(b2, h2, hold); for (const m of [board, b2, h2]) m.castShadow = m.receiveShadow = true; g.add(board, top); gun = { top, hold, head: h2, item: "", yaw: 0, lean: 0 };
    }
    return { g, k, hd, bd, gun };
  }
  function build(L, players) {
    const n = players.length, wheels = new T.InstancedMesh(wheelGeo, M.cloth, n * 4); wheels.frustumCulled = false; wheels.castShadow = wheels.receiveShadow = true; L.root.add(wheels);
    const flame = new T.ConeGeometry(0.17, 1, 11, 1, true); flame.translate(0, 0.5, 0); const flames = new T.InstancedMesh(flame, flameMat, n * 2); flames.frustumCulled = false; flame.setAttribute("tone", new T.InstancedBufferAttribute(new Float32Array(n * 8), 4)); L.root.add(flames);
    const quad = new T.PlaneGeometry(2.7, 3.2); quad.rotateX(-Math.PI / 2); const blobs = new T.InstancedMesh(quad, new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false }), n); blobs.frustumCulled = false; blobs.renderOrder = 2; L.root.add(blobs);
    L.wheels = wheels; L.flames = flames; L.blobs = blobs; L.tone = flame.attributes.tone;
    L.K = players.map((p, i0) => {
      const g = new T.Group(), body = new T.Group(), D = driverKart(p), k = D.k, gd = M.glider(p.color), sh = new T.Mesh(M.ball(1.6, 26), bubbleMat);
      gd.position.set(0, 2.9, -0.1); gd.visible = false; sh.position.y = 0.9; sh.visible = false; sh.renderOrder = 5; body.add(...D.g.children.slice(), gd, sh); g.add(body); g.matrixAutoUpdate = false; L.root.add(g);
      for (let j = 0; j < 4; j++) wheels.setColorAt(i0 * 4 + j, c1.set(k.rim)); return { g, body, gun: D.gun, head: D.hd, headY: D.hd.position.y, driver: D.bd, gd, sh, wheels: k.wheels, pipes: k.pipes, up: k.up, roll: 0, lean: 0, pitch: 0, gl: 0, y: 0, v0: 0, spin: 0, color: new T.Color(p.color), sc: 1, sq: 1, hop: 0, trick: 0, wh: 0 };
    });
  }

  // ---------- sparks, smoke, skid marks ----------
  function cloud(max, add) {
    const g = new T.BufferGeometry(), P = new Float32Array(max * 3), C = new Float32Array(max * 4), S = new Float32Array(max); g.setAttribute("position", new T.BufferAttribute(P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute("tone", new T.BufferAttribute(C, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute("size", new T.BufferAttribute(S, 1).setUsage(T.DynamicDrawUsage));
    const mat = new T.ShaderMaterial({ uniforms: { px: { value: 600 } }, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, vertexShader: "attribute vec4 tone; attribute float size; uniform float px; varying vec4 c; varying float sd; void main(){ c = tone; sd = fract(tone.a * 7.); vec4 p = modelViewMatrix * vec4(position, 1.); c.a *= smoothstep(1.2, 4.5, -p.z); gl_Position = projectionMatrix * p; gl_PointSize = min(220., size * px / -p.z); }", fragmentShader: `varying vec4 c; varying float sd; float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + vec2(1., 1.)), f.x), f.y); } void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = ${add ? "pow(max(0., 1. - d), 1.6)" : "0."}; ${add ? "" : "vec2 u = gl_PointCoord - .5, z = u * 5. + vec2(sd * 40., sd * 17.); float w = n2(z) * .6 + n2(z * 2.3 + 4.) * .4; a = smoothstep(.95, .25, d + (w - .5) * .9) * .85; float li = .8 + .34 * clamp(.5 - u.y * 1.4 + (w - .5) * 1.2, 0., 1.);"} if (a * c.a < .01) discard; gl_FragColor = ${add ? "vec4(mix(c.rgb * 1.7, vec3(2.4), a * a * .6) * a * c.a, 1.)" : "vec4(c.rgb * li, a * c.a)"}; ${OUT} }` });
    const m = new T.Points(g, mat); m.frustumCulled = false; m.renderOrder = add ? 7 : 6; scene.add(m); const l = [];
    return { m, l, mat, add(x, y, z, vx, vy, vz, life, s0, s1, col, a, grav, drag) { if (l.length >= max) l.shift(); c1.set(col); l.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, r: c1.r, g: c1.g, b: c1.b, a, grav: grav || 0, drag: drag || 0 }); },
      step(dt) { let n = 0; for (let i = l.length - 1; i >= 0; i--) { const p = l[i]; p.t += dt; if (p.t >= p.life) { l.splice(i, 1); continue; } const f = 1 - p.drag * dt; p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } for (const p of l) { const f = p.t / p.life; P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; C[n * 4] = p.r; C[n * 4 + 1] = p.g; C[n * 4 + 2] = p.b; C[n * 4 + 3] = p.a * (1 - f); S[n] = mix(p.s0, p.s1, f); n++; } g.setDrawRange(0, n); m.visible = n > 0; if (n) for (const k of ["position", "tone", "size"]) { g.attributes[k].clearUpdateRanges(); g.attributes[k].addUpdateRange(0, n * g.attributes[k].itemSize); g.attributes[k].needsUpdate = true; } } };
  }
  const fire = cloud(700, true), dust = cloud(420, false), R3 = () => Math.random() - 0.5;
  const SKID = 900, skidP = new Float32Array(SKID * 12), skidB = new Float32Array(SKID * 4).fill(-99), skidG = new T.BufferGeometry(); let skidI = 0;
  { const id = []; for (let i = 0; i < SKID; i++) id.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); skidG.setIndex(id); skidG.setAttribute("position", new T.BufferAttribute(skidP, 3).setUsage(T.DynamicDrawUsage)); skidG.setAttribute("born", new T.BufferAttribute(skidB, 1).setUsage(T.DynamicDrawUsage)); }
  const skids = new T.Mesh(skidG, new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: "attribute float born; varying float a; uniform float time; void main(){ a = clamp(1. - (time - born) / 7., 0., 1.) * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float a; void main(){ gl_FragColor = vec4(.006, .006, .01, a); " + OUT + "}" })); skids.frustumCulled = false; skids.renderOrder = 1; scene.add(skids);
  function skid(k, a, b, r) { const i = skidI++ % SKID, o1 = i * 12; for (const [j, p] of [[0, a], [6, b]]) for (const s of [0, 1]) { const e = (s ? 1 : -1) * 0.14; skidP[o1 + j + s * 3] = p[0] + r.x * e; skidP[o1 + j + s * 3 + 1] = p[1] + r.y * e; skidP[o1 + j + s * 3 + 2] = p[2] + r.z * e; } skidB.fill(time.value, i * 4, i * 4 + 4); for (const [n, q] of [["position", 12], ["born", 4]]) { skidG.attributes[n].addUpdateRange(i * q, q); skidG.attributes[n].needsUpdate = true; } void k; }

  // streaks at the edge of the picture when it goes very fast
  const rush = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { time, on: { value: 0 }, asp: { value: 1.6 } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, vertexShader: "varying vec2 q; void main(){ q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "varying vec2 q; uniform float time, on, asp; float r(float x){ return fract(sin(x * 91.7) * 4375.5); } void main(){ vec2 p = q * vec2(asp, 1.); float a = atan(p.y, p.x) * 22., l = length(p); float i = floor(a), n = r(i + floor(time * 14.) * 7.); float s = step(.72, n) * smoothstep(.5, .0, abs(fract(a) - .5)) * smoothstep(.75 + r(i) * .4, 1.7, l); gl_FragColor = vec4(vec3(1.) * s * on * .16, 1.); " + OUT + "}" })); rush.frustumCulled = false; rush.renderOrder = 20; rush.visible = false; scene.add(rush);

  // ---------- load ----------
  function clear() {
    if (!W) return; const keep = new Set([M.paint, M.cloth, M.gold, M.glow, flameMat, bubbleMat]);
    W.root.traverse((x) => { if (x.isInstancedMesh) x.dispose(); if (x.geometry && x.geometry !== wheelGeo && !x.userData.keep) x.geometry.dispose(); for (const m of x.material ? [].concat(x.material) : []) if (!keep.has(m)) m.dispose(); });
    scene.remove(W.root); scene.environment = null; if (W.env) W.env.dispose(); W = null; fire.l.length = dust.l.length = 0; skidB.fill(-99); skidG.attributes.born.clearUpdateRanges(); skidG.attributes.born.needsUpdate = true;
  }
  // grass and flowers near the road, in tiles; only the tiles around the camera are drawn. g: { h, root, tip, k(x, z, h, weight, d) = how dense, flowers }
  const TILE = 26;
  function meadow(L, g) {
    const R = L.T.ribs, dens = Q[level].grass * (g.dense || 1), tiles = new Map(), blades = small ? 4 : 5, seg = small ? 2 : 3, P = [], N = [], C = [], I = [], a = new T.Color(g.root), b = new T.Color(g.tip); if (!dens) return; sd = 11;
    for (let i = 0; i < blades; i++) { const an = i / blades * 6.28 + rnd() * 0.8, r = 0.05 + rnd() * 0.16, x = Math.sin(an) * r, z = Math.cos(an) * r, h = g.h * (0.6 + rnd() * 0.55), w = 0.055 + rnd() * 0.03, lean = 0.12 + rnd() * 0.3, base = P.length / 3; for (let j = 0; j <= seg; j++) { const f = j / seg, ww = w * (1 - f * 0.92), y = h * f * (1 - lean * f * 0.3), o1 = lean * f * f * h; for (const e of j === seg ? [0] : [-1, 1]) { P.push(x + Math.cos(an) * ww * e + Math.sin(an) * o1, y, z - Math.sin(an) * ww * e + Math.cos(an) * o1); N.push(Math.sin(an) * 0.35, 0.9, Math.cos(an) * 0.35); c1.copy(a).lerp(b, f); C.push(c1.r, c1.g, c1.b); } } for (let j = 0; j < seg; j++) { const k = base + j * 2; if (j === seg - 1) I.push(k, k + 1, k + 2); else I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const tuft = M.geo(P, N, I); tuft.setAttribute("color", new T.Float32BufferAttribute(C, 3)); const fl = g.flowers ? (() => { const n = new M.Net(); n.add(M.cyl(0.012, 0.012, 0.5, 4), "#4f9a3a", [0, 0.25, 0]); for (let i = 0; i < 5; i++) { const q = i * 1.2566; n.add(M.ball(0.075, 5), "#ffffff", [Math.sin(q) * 0.085, 0.52, Math.cos(q) * 0.085], [0.3, q, 0], [0.75, 0.3, 1]); } n.add(M.ball(0.05, 5), "#ffd23f", [0, 0.545, 0]); return n.geometry(); })() : null;
    const mat = S.blades(g.range || (small ? 38 : 62)), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), p = V(), sc = V(); L.tiles = []; L.far = (g.range || (small ? 38 : 62)) + TILE;
    const put = (x, z, y, s, kind, col) => { const k = Math.floor(x / TILE) + ":" + Math.floor(z / TILE); let t = tiles.get(k); if (!t) tiles.set(k, t = { x: (Math.floor(x / TILE) + 0.5) * TILE, z: (Math.floor(z / TILE) + 0.5) * TILE, g: [], f: [] }); t[kind].push([x, y, z, s, rnd() * 6.28, col]); };
    for (const Rb of R) for (let i = 0; i < Rb.n; i++) { if (!Rb.ground[i] || Rb.deck[i] || Rb.surf[i] === 1) continue; const lim = Rb.hw[i] + Rb.sh[i], k = Math.round(26 * dens); for (let j = 0; j < k; j++) { const s = rnd() < 0.5 ? -1 : 1, f = rnd(), d = Rb.hw[i] + 0.7 + (f < 0.22 ? rnd() * Rb.sh[i] : Rb.sh[i] + 1 + rnd() * 17), x = Rb.x[i] + Rb.rx[i] * s * d + Rb.tx[i] * (rnd() - 0.5), z = Rb.z[i] + Rb.rz[i] * s * d + Rb.tz[i] * (rnd() - 0.5), on = d < lim; if (!on && L.ground.edge(x, z) < 0.8) continue; if (on && L.T.ribs.length > 1 && L.T.other(x, Rb.y[i] + 0.3, z, Rb === R[0] ? 0 : 1, 3)) continue; const y = on ? Rb.y[i] + Rb.ry[i] * s * d : L.ground.at(x, z), w = L.ground.weight(x, z), v = g.k(x, z, y, w, d - lim); if (rnd() > v) continue; put(x, z, y - 0.03, (on ? 0.5 : 0.75 + rnd() * 0.6), "g"); if (fl && !on && rnd() < 0.07) { const c = g.flowers[Math.floor(rnd() * g.flowers.length)]; for (let e = 0; e < 3; e++) { const x1 = x + (rnd() - 0.5) * 1.4, z1 = z + (rnd() - 0.5) * 1.4; put(x1, z1, L.ground.at(x1, z1), 0.8 + rnd() * 0.6, "f", c); } } } }
    for (const t of tiles.values()) for (const kind of ["g", "f"]) { const l = t[kind]; if (!l.length || (kind === "f" && !fl)) continue; const x = new T.InstancedMesh(kind === "g" ? tuft : fl, mat, l.length); l.forEach((e, i) => { x.setMatrixAt(i, m.compose(p.set(e[0], e[1], e[2]), q.setFromAxisAngle(up, e[4]), sc.set(e[3], e[3], e[3]))); if (kind === "f") x.setColorAt(i, c1.set(e[5])); else { const v = 0.8 + ((e[4] * 97) % 1) * 0.4; x.setColorAt(i, c1.setRGB(v, v * (0.94 + ((e[4] * 31) % 1) * 0.1), v * 0.95)); } }); x.receiveShadow = true; x.frustumCulled = true; x.computeBoundingSphere(); x.userData.tile = t; x.visible = false; L.root.add(x); L.tiles.push(x); }
  }
  // players: [{ kart, av, color }]
  function load(race, players) {
    clear(); sd = 7; { const d = race.T.def, I = race.T.ribs[0].ids; if (!d.shots && d.marks) d.shots = d.marks.filter((m) => /^(bruch|strom|steig|regen)/.test(m.kind)).slice(0, 3).map((m) => I[m.at].s / race.T.len); } // the look before the start: where it will happen
    const Tk = race.T, st = window.KartScenery(T, M, Tk.def.theme, { S, paint, speckle, rnd, clamp, mix, time, fogU, FOG, LIN, OUT, small });
    const L = W = { T: Tk, race, root: new T.Group(), solid: new Pile(90), leaf: new Leaves(90), anims: [], st }; L.light = L.solid.of("glow");
    scene.add(L.root); const far = st.fog[2] * (small ? 0.75 : 1); scene.fog = new T.Fog(st.fog[0], st.fog[1] * (small ? 0.75 : 1), far); fogU.fogC.value.set(st.fog[0]); fogU.fogN.value = scene.fog.near; fogU.fogF.value = far; cam.far = far + 60;
    hemi.color.set(st.hemi[0]); hemi.groundColor.set(st.hemi[1]); hemi.intensity = st.hemi[2]; sun.color.set(st.sun[0]); sun.intensity = st.sun[1]; L.sunDir = V(...st.sun[2]).normalize();
    // the sky is painted once, and from it comes the light of all sides and what shines in paint and water
    const sd3 = `vec3(${L.sunDir.toArray().map((v) => v.toFixed(4)).join(", ")})`, dome = new T.Mesh(new T.SphereGeometry(1, 48, 32), S.dome(S.sky(st.sky.replace(/SUN/g, sd3), o.sky || (small ? 1024 : 2048), 40), st.live)); dome.frustumCulled = false; dome.renderOrder = 9; L.dome = dome; dome.scale.setScalar(cam.far * 0.98);
    const es = new T.Scene(), ed = new T.Mesh(new T.SphereGeometry(50, 32, 20), dome.material); es.add(ed); const pm = new T.PMREMGenerator(gl), tm = gl.toneMapping; gl.toneMapping = T.NoToneMapping; L.env = pm.fromScene(es, 0.02, 0.1, 100); scene.environment = L.env.texture; gl.toneMapping = tm; pm.dispose(); scene.environmentIntensity = st.env || 0.8; L.root.add(dome);
    L.groundMat = st.land ? st.land() : null; if (st.layers && !st.land) L.groundMat = S.ground(st.layers.map((l) => l[0]), st.layers.map((l) => l[1]), st.sparkle);
    { const l = []; for (let i = 0; i < 30; i++) { tour(i / 30); l.push([cam.position.x, cam.position.z]); } L.keep = (x, z) => l.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 49); } // nothing tall where the camera flies before the start
    L.wall = (...a) => st.wall(L, strip, ...a); L.anim = (f) => L.anims.push(f); L.P3 = P3; L.runs = runs;
    L.ground = st.base ? terrain(L, st) : { at: () => -1e3, weight: () => 0, edge: (x, z) => { let d = 1e9; for (const R of Tk.ribs) for (let i = 0; i < R.n; i += 6) d = Math.min(d, Math.hypot(R.x[i] - x, R.z[i] - z) - 9); return d; }, land: () => 1e3 };
    road(L, st); st.build(L, scene); gate(L, st); if (st.grass) meadow(L, st.grass);
    L.solid.build(S.solid(st.night), L.root, true); if (L.leaf.nets.size) { L.leaf.build(S.leaves(), L.root); }
    L.life = window.KartLife ? life(L, st) : null;
    // boxes and coins
    const box = paint("box", 256, 256, (g) => { const l = g.createLinearGradient(0, 0, 256, 256); ["#ff4f9f", "#ffa52e", "#ffe63f", "#4fdc7c", "#3fb0ff", "#9a6bff"].forEach((c, i) => l.addColorStop(i / 5, c)); g.fillStyle = l; g.globalAlpha = 0.42; g.fillRect(0, 0, 256, 256); const v = g.createRadialGradient(128, 128, 60, 128, 128, 190); v.addColorStop(0, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(255,255,255,.75)"); g.globalAlpha = 1; g.fillStyle = v; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#fff"; g.lineWidth = 12; g.strokeRect(6, 6, 244, 244); g.fillStyle = "#fff"; g.strokeStyle = "rgba(60,20,130,.9)"; g.lineWidth = 18; g.lineJoin = "round"; g.font = "900 178px 'Lilita One', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.strokeText("?", 128, 138); g.fillText("?", 128, 138); });
    const bm = new T.MeshPhysicalMaterial({ map: box, transparent: true, side: T.DoubleSide, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6, emissive: 0xffffff, emissiveMap: box, emissiveIntensity: 0.55 }); L.boxes = new T.InstancedMesh(new T.BoxGeometry(1.5, 1.5, 1.5), bm, Math.max(1, Tk.boxes.length)); L.boxes.frustumCulled = false; L.boxes.renderOrder = 10; L.boxes.visible = !!race.items && Tk.boxes.length > 0; L.root.add(L.boxes);
    const cg = M.turned([[0, -0.07], [0.44, -0.07], [0.47, -0.1], [0.6, -0.1], [0.64, -0.05], [0.64, 0.05], [0.6, 0.1], [0.47, 0.1], [0.44, 0.07], [0, 0.07]], 30).clone(); cg.rotateX(Math.PI / 2); L.coins = new T.InstancedMesh(cg, M.gold, Math.max(1, Tk.coins.length)); L.coins.frustumCulled = false; L.coins.castShadow = true; L.root.add(L.coins);
    if (Tk.rings.length) { const rg = M.ring(2.55, 0.24, small ? 26 : 40, small ? 7 : 10).clone(); L.rings = new T.InstancedMesh(rg, new T.MeshStandardMaterial({ roughness: 0.25, emissive: 0xffffff, emissiveIntensity: st.night ? 0.5 : 0.22 }), Tk.rings.length); L.rings.material.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= diffuseColor.rgb;"); }; L.rings.frustumCulled = false; L.rings.castShadow = true; L.ringT = Tk.rings.map(() => 9); L.root.add(L.rings); }
    L.boxS = Tk.boxes.map(() => 1); L.coinS = Tk.coins.map(() => 1);
    L.haz = Tk.hazards.map((h) => { const m = M.hazard(h.look), g = new T.Group(); g.add(m); m.traverse((x) => { x.castShadow = x.receiveShadow = true; }); g.matrixAutoUpdate = false; L.root.add(g); if (h.k === "swing") { const p = Tk.place(h.r, h.s, h.d || 0, 0, {}), a = new M.Net(), w = Tk.ribs[h.r].hw[p.i] + Tk.ribs[h.r].sh[p.i] + 1.4; for (const s of [1, -1]) { a.as("metal").add(M.cyl(0.3, 0.5, 14.4, 16), "#6b7196", [s * w, 7.2, 0]).as("glow"); for (let i = 0; i < 7; i++) a.add(M.ball(0.2, 8), i % 2 ? "#ff4fa3" : "#ffd23f", [s * (w - 0.42), 1.6 + i * 1.9, 0]); } a.as("metal").add(M.box(2 * w, 0.7, 0.9), "#7b82ab", [0, M.hang(m) + 0.2, 0]); const x = a.mesh(M.cloth); x.matrixAutoUpdate = false; x.matrix.copy(basis(p)); x.castShadow = true; L.root.add(x); } return { h, g, m }; });
    L.things = new Map(); L.item = null; build(L, players); cs.init = false; quality(level); warm();
    return L;
  }
  // translate everything for the graphics chip now, also what is not to be seen yet (glider, bubble, star), or the first use stutters
  function warm() {
    const off = [], extra = new T.Group(); for (const m of [starMat, ghostMat]) { const x = new T.Mesh(M.ball(0.1, 6), m); x.userData.keep = true; extra.add(x); } W.root.add(extra); W.root.traverse((x) => { if (!x.visible && !x.userData.tile) { off.push(x); x.visible = true; } }); for (const m of [fire.m, dust.m, rush]) { if (!m.visible) off.push(m); m.visible = true; }
    const L = W; gl.setRenderTarget(Q[level].post ? post.target : null);
    { const c = gl.getContext(); if (Q[level].post && c.checkFramebufferStatus(c.FRAMEBUFFER) !== c.FRAMEBUFFER_COMPLETE) { auto = false; gl.setRenderTarget(null); quality(3); } } // no bright pictures on this device: draw straight to the screen
    L.busy = true; const done = () => { L.busy = false; }; gl.compileAsync(scene, cam).then(done, done); setTimeout(done, 9000); gl.setRenderTarget(null); for (const x of off) x.visible = false; W.root.remove(extra);
  }
  // what makes it lively beside the race: life.js
  let lifeOf = null; const life = (L, st) => (lifeOf = lifeOf || window.KartLife(T, M, { rnd, small, clamp, mix, fire, dust, time, crowd: (...a) => W.st.crowd(...a) }))(L, L.T.def.theme);
  function basis(p) { return new T.Matrix4().makeBasis(v1.set(-p.rx, -p.ry, -p.rz), v2.set(p.ux, p.uy, p.uz), v3.set(p.tx, p.ty, p.tz)).setPosition(p.x, p.y, p.z); }
  function gate(L, st) { // over the start line
    const p = L.T.place(0, L.T.start, 0, 0, {}), R = L.T.ribs[0], w = R.hw[p.i] + R.sh[p.i] + 0.8, n = new M.Net().as([0.1, 0.35, 0]), c = st.gate; for (const s of [1, -1]) { n.add(M.box(1.3, 9, 1.3), c[0], [s * w, 4.5, 0]).add(M.box(1.5, 0.5, 1.5), c[1], [s * w, 9.1, 0]).add(M.box(1.5, 0.6, 1.5), c[1], [s * w, 0.3, 0]); for (let i = 0; i < 4; i++) n.add(M.box(1.34, 0.5, 1.34), "#ffffff", [s * w, 1.8 + i * 1.9, 0]); n.add(M.cyl(0.06, 0.06, 3, 6), "#e8ecf5", [s * w, 10.6, 0]); }
    n.add(M.box(2 * w + 1.2, 0.3, 1.1), c[1], [0, 9.0, 0]).add(M.box(2 * w + 1.2, 0.3, 1.1), c[1], [0, 6.1, 0]); n.as("glow"); for (let i = 0; i <= 22; i++) for (const y of [5.98, 9.12]) n.add(M.ball(0.13, 7), i % 2 ? "#fff0b8" : "#ffd23f", [(i / 22 - 0.5) * (2 * w + 0.8), y, 0.6]).add(M.ball(0.13, 7), i % 2 ? "#fff0b8" : "#ffd23f", [(i / 22 - 0.5) * (2 * w + 0.8), y, -0.6]); const m = n.mesh(M.cloth), g = new T.Group(); m.castShadow = true;
    const tex = paint("gate" + st.id, 1024, 160, (q, W1, H1) => { const l = q.createLinearGradient(0, 0, W1, 0); l.addColorStop(0, c[0]); l.addColorStop(0.5, c[2]); l.addColorStop(1, c[0]); q.fillStyle = l; q.fillRect(0, 0, W1, H1); for (let x = 0; x < 6; x++) for (let y = 0; y < 5; y++) { q.fillStyle = (x + y) % 2 ? "#14151b" : "#fff"; q.fillRect(x * 32, y * 32, 32, 32); q.fillRect(W1 - 32 - x * 32, y * 32, 32, 32); } q.fillStyle = "#fff"; q.strokeStyle = "rgba(0,0,0,.45)"; q.lineWidth = 14; q.lineJoin = "round"; q.font = "900 104px 'Lilita One', system-ui, sans-serif"; q.textAlign = "center"; q.textBaseline = "middle"; const s = L.T.def.name.toUpperCase(); q.strokeText(s, W1 / 2, H1 / 2 + 6, 600); q.fillText(s, W1 / 2, H1 / 2 + 6, 600); });
    const f = new T.Mesh(new T.PlaneGeometry(2 * w + 0.2, 2.7), new T.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: st.night ? 1.0 : 0.3 })), b = f.clone(); f.position.set(0, 7.55, -0.5); f.rotation.y = Math.PI; b.position.set(0, 7.55, 0.5); g.add(m, f, b);
    L.lamps = [0, 1, 2].map((i) => { const x = new T.Mesh(M.ball(0.5, 14), new T.MeshBasicMaterial({ color: 0x2a2d38 })); x.position.set(1.5 - i * 1.5, 5.3, -0.62); g.add(x); return x; });
    const back = new M.Net(); back.add(M.blob(5, 1.4, 0.5, 0.3), "#1b1d26", [0, 5.3, -0.3]); g.add(back.mesh(M.cloth)); g.matrixAutoUpdate = false; g.matrix.copy(basis(p)); L.root.add(g);
  }

  // ---------- one picture ----------
  const pose = { p: V(), h: V(), u: V(), r: V() };
  // where a kart is between two steps of the race
  function where(k, f, o1) {
    const a = k.o; o1 = o1 || pose; if (!a) { o1.p.set(k.x, k.y, k.z); o1.h.set(k.hx, k.hy, k.hz); o1.u.set(k.ux, k.uy, k.uz); }
    else { o1.p.set(mix(a.x, k.x, f), mix(a.y, k.y, f), mix(a.z, k.z, f)); if (Math.abs(a.x - k.x) + Math.abs(a.z - k.z) > 9) o1.p.set(k.x, k.y, k.z); o1.h.set(mix(a.hx, k.hx, f), mix(a.hy, k.hy, f), mix(a.hz, k.hz, f)); o1.u.set(mix(a.ux, k.ux, f), mix(a.uy, k.uy, f), mix(a.uz, k.uz, f)); }
    o1.u.normalize(); o1.h.addScaledVector(o1.u, -o1.h.dot(o1.u)).normalize(); o1.r.crossVectors(o1.h, o1.u); return o1;
  }
  const SPARK = ["#ffffff", "#5cc8ff", "#ff9a2e", "#ff5fd0"], stand = V();
  function drawKarts(f, dt) {
    const L = W, race = L.race, t = time.value;
    race.karts.forEach((k, i) => {
      const X = L.K[i], P = where(k, f), e = Math.min(1, dt * 10), hide = k.resc > 0 && k.resc < 1.85 && k.resc > 1.6;
      X.lean += (clamp(k.steer * 0.1 + k.drift * 0.09, -0.24, 0.24) - X.lean) * e; X.pitch += (clamp((X.v0 - k.v) * 0.05, -0.08, 0.1) - (k.glide ? k.nose * 0.42 : 0) - X.pitch) * Math.min(1, dt * 6); X.v0 += (k.v - X.v0) * Math.min(1, dt * 5);
      X.sc += ((k.small > 0 ? 0.55 : k.auto > 0 ? 1.12 : 1) - X.sc) * Math.min(1, dt * 8); X.sq += ((k.crush > 0 ? 0.3 : 1) - X.sq) * Math.min(1, dt * (k.crush > 0 ? 30 : 7)); X.gl += ((k.glide ? 1 : 0) - X.gl) * Math.min(1, dt * 9);
      m1.makeBasis(v1.copy(P.r).negate(), P.u, P.h).setPosition(P.p); X.g.matrix.copy(m1); const near2 = i !== L.eye && P.p.distanceToSquared(cam.position) < 12; X.g.visible = !hide && !near2; // a kart right in front of the camera only hides the road
      const b = X.body; b.position.y = k.hh + (k.air || k.v < 2 ? 0 : Math.sin(t * 31 + i * 2) * 0.012) + (k.auto > 0 ? 0.25 : 0); let yaw = -k.look; if (k.spin > 0) { X.spin += dt * 13; yaw -= X.spin; } else X.spin = 0;
      if (k.trick && k.air) X.trick = Math.min(1, X.trick + dt * 1.9); else X.trick = 0;
      b.rotation.set(X.pitch - (k.glide ? 0.05 : 0), yaw + (X.trick ? X.trick * 6.2832 * (i % 2 ? 1 : -1) : 0), -X.lean * (k.air ? 2 : 1) + (X.trick && i % 3 === 0 ? Math.sin(X.trick * 3.14) * 0.5 : 0)); b.scale.set(X.sc * (1 + (1 - X.sq) * 0.35), X.sc * X.sq, X.sc * (1 + (1 - X.sq) * 0.35));
      X.head.rotation.set(0, clamp(-k.steer * 0.5 - k.drift * 0.35, -0.8, 0.8), k.steer * 0.12); X.driver.rotation.z = -k.steer * 0.1; if (k.done && k.fin && k.place <= 3) X.head.position.y = X.head.position.y * 0.8 + (L.K[i].headY || (L.K[i].headY = X.head.position.y)) * 0.2 + Math.abs(Math.sin(t * 7)) * 0.03;
      X.gd.visible = X.gl > 0.03; if (X.gd.visible) { X.gd.scale.setScalar(X.gl); X.gd.rotation.z = -k.steer * 0.25; }
      X.sh.visible = k.shield > 0 && (k.shield > 2 || t * 6 % 1 > 0.4); if (X.sh.visible) X.sh.scale.setScalar(1 + Math.sin(t * 4) * 0.03);
      const star = k.star > 0 || k.auto > 0 ? 1 : k.ghost > 0 && (k.ghost > 1.2 || t * 7 % 1 > 0.5) ? 2 : 0; if (star !== X.star) { X.star = star; for (const m of b.children) if (m.isMesh && m !== X.sh && (m.material === M.paint || m.material === M.cloth || m.userData.own)) { if (star) { m.userData.own = m.userData.own || m.material; m.material = star > 1 ? ghostMat : starMat; } else if (m.userData.own) { m.material = m.userData.own; m.userData.own = null; } } }
      b.updateMatrix(); m2.multiplyMatrices(m1, b.matrix);
      // wheels
      X.wh += k.v * dt; X.wheels.forEach(([x, y, z, rad, w], j) => { for (const s of [1, -1]) { e1.set(X.wh / rad, j === 0 ? -k.steer * 0.42 - k.drift * -0.3 : 0, 0, "YXZ"); q1.setFromEuler(e1); L.wheels.setMatrixAt(i * 4 + j * 2 + (s > 0 ? 0 : 1), L.tmp4 = (L.tmp4 || new T.Matrix4()).compose(v1.set(x * s, y, z), q1, v2.set(hide || near2 ? 0 : w, rad, rad)).premultiply(m2)); } });
      // fire from the pipes
      const on = k.bt > 0 || k.auto > 0; X.pipes.forEach((p, j) => { const l = on ? (k.auto > 0 ? 2 : 1.35) * (0.8 + Math.random() * 0.5) : 0; e1.set(-Math.PI / 2 - 0.12, 0, 0); q1.setFromEuler(e1); L.flames.setMatrixAt(i * 2 + j, L.tmp4.compose(v1.set(p[0], p[1], p[2]), q1, v2.set(on ? 1 : 0, l, on ? 1 : 0)).premultiply(m2)); const c = k.bk > 1.33 || k.auto > 0 ? [1, 0.42, 0.08] : [0.2, 0.62, 1]; L.tone.setXYZW(i * 2 + j, c[0], c[1], c[2], 1); });
      // shadow on the road under it
      const lift = Math.max(0, k.air ? k.h : 0), near = k.air && !W.T.ribs[k.r].ground[k.seg] ? 0 : clamp(1 - lift / 9, 0, 1) * (hide || near2 ? 0 : 1) * X.sc; v3.copy(P.p).addScaledVector(P.u, -lift + 0.05); L.blobs.setMatrixAt(i, L.tmp4.makeBasis(v1.copy(P.r).negate().multiplyScalar(near), v2.copy(P.u), stand.copy(P.h).multiplyScalar(near)).setPosition(v3));
      effects(k, X, P, dt, i);
    });
    L.wheels.instanceMatrix.needsUpdate = L.flames.instanceMatrix.needsUpdate = L.blobs.instanceMatrix.needsUpdate = L.tone.needsUpdate = true;
  }
  const ghostMat = new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, vertexShader: "varying vec3 n, p, w; void main(){ n = normalize(normalMatrix * normal); w = position; vec4 q = modelViewMatrix * vec4(position, 1.); p = normalize(-q.xyz); gl_Position = projectionMatrix * q; }", fragmentShader: "uniform float time; varying vec3 n, p, w; void main(){ float f = pow(1. - abs(dot(n, p)), 1.6); vec3 c = mix(vec3(.45, .6, 1.), vec3(.95, 1., 1.), f); gl_FragColor = vec4(c, .1 + .62 * f + .06 * sin(time * 9. + w.y * 5.)); " + OUT + "}" });
  const starMat = new T.ShaderMaterial({ uniforms: { time }, vertexShader: "varying vec3 n, p; varying vec3 w; void main(){ n = normalize(normalMatrix * normal); w = position; vec4 q = modelViewMatrix * vec4(position, 1.); p = normalize(-q.xyz); gl_Position = projectionMatrix * q; }", fragmentShader: "uniform float time; varying vec3 n, p, w; void main(){ float f = 1. - max(0., dot(n, p)); vec3 c = .55 + .45 * cos(6.28 * (time * 1.4 + w.y * .5 + w.z * .25 + vec3(0., .33, .67))); c = c * c * 1.5; c = mix(c, vec3(3.), pow(f, 2.2) * .8 + pow(max(0., n.y), 6.) * .3); gl_FragColor = vec4(c, 1.); " + OUT + "}" });
  // a ring that runs outwards: the horn
  const waves = []; function wave(x, y, z, col) { for (let i = 0; i < 2; i++) { const m = new T.Mesh(M.ring(1, 0.07, 48, 8), new T.MeshBasicMaterial({ color: new T.Color(col || "#ffe14a").multiplyScalar(2), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.rotation.x = Math.PI / 2; m.position.set(x, y + 0.7 + i * 0.5, z); m.userData.t = -i * 0.09; m.visible = false; scene.add(m); waves.push(m); } }
  let acc = 0;
  function effects(k, X, P, dt, i) {
    const far = P.p.distanceToSquared(cam.position) > 4900; if (far) { X.sk = null; return; }
    const back = (x, y, z) => v3.copy(P.p).addScaledVector(P.h, z).addScaledVector(P.r, x).addScaledVector(P.u, y), turnd = k.look, cz = Math.cos(turnd), sz = Math.sin(turnd), wheelAt = (s) => back(s * 0.68 * cz - 0.85 * sz, 0.12, -0.85 * cz - s * 0.68 * sz * -1);
    const many = acc > 0 ? 1 : 0;
    if (many && k.drift && !k.air) for (const s of [1, -1]) { wheelAt(s); if (k.stage) for (let j = 0; j < 2; j++) fire.add(v3.x, v3.y, v3.z, P.u.x * 3 + R3() * 5 - P.h.x * 4, P.u.y * 3 + R3() * 3 + 1, P.u.z * 3 + R3() * 5 - P.h.z * 4, 0.16 + Math.random() * 0.2, 0.34 + k.stage * 0.09, 0.05, SPARK[k.stage], 1, 9, 1); else if (Math.random() < 0.5) dust.add(v3.x, v3.y, v3.z, R3(), 0.8, R3(), 0.45, 0.4, 1.3, "#ffffff", 0.32, 0, 1); }
    if (k.drift && !k.air || (k.spin > 0 && !k.air)) { const a = [1, -1].map((s) => { const p = wheelAt(s); return [p.x + P.u.x * -0.08, p.y - 0.08 * P.u.y, p.z - 0.08 * P.u.z]; }); if (X.sk) { const m = Math.hypot(a[0][0] - X.sk[0][0], a[0][2] - X.sk[0][2]); if (m > 0.55) { if (m < 4) for (const j of [0, 1]) skid(k, X.sk[j], a[j], P.r); X.sk = a; } } else X.sk = a; } else X.sk = null;
    if (!many) return;
    if (k.rough && !k.air && k.v > 8) { wheelAt(Math.random() < 0.5 ? 1 : -1); dust.add(v3.x, v3.y, v3.z, R3() * 2, 1.6 + Math.random(), R3() * 2, 0.6, 0.5, 1.7, W.st.dust, 0.6, 1, 1); }
    if (k.bt > 0.1 && Math.random() < 0.7) { back(R3() * 0.6, 0.6, -1.5); fire.add(v3.x, v3.y, v3.z, -P.h.x * 5 + R3() * 2, R3() * 2 + 0.6, -P.h.z * 5 + R3() * 2, 0.28, 0.5, 0.08, k.bk > 1.33 ? "#ff7a1a" : "#55b8ff", 0.9, 0, 1); }
    if (k.star > 0 && Math.random() < 0.8) { back(R3() * 1.8, 0.3 + Math.random() * 1.6, R3() * 2); fire.add(v3.x, v3.y, v3.z, R3(), 1, R3(), 0.5, 0.45, 0.05, ["#ff5fa8", "#ffe14a", "#5fe0ff", "#9dff6a"][Math.floor(Math.random() * 4)], 1, 0, 0); }
    if (k.v > 3 && k.v < 14 && !k.drift && Math.random() < 0.15) { back(R3() * 0.4, 0.5, -1.2); dust.add(v3.x, v3.y, v3.z, R3(), 0.7, R3(), 0.5, 0.25, 0.8, "#e8ecf5", 0.3, 0, 1); }
    void i;
  }
  // a cloud of things at one place
  function burst(x, y, z, kind, col) {
    const n = small ? 0.6 : 1, F = (c, k) => { for (let i = 0; i < c * n; i++) k(); };
    if (kind === "box") F(22, () => fire.add(x, y, z, R3() * 13, R3() * 12 + 2, R3() * 13, 0.5 + Math.random() * 0.3, 0.55, 0.1, ["#ff5fa8", "#ffe14a", "#5fe0ff", "#9dff6a", "#c78bff"][Math.floor(Math.random() * 5)], 1, 12, 1.5));
    else if (kind === "coin") F(9, () => fire.add(x, y, z, R3() * 5, R3() * 5 + 2, R3() * 5, 0.4, 0.4, 0.05, "#ffe27a", 1, 4, 1));
    else if (kind === "hit") { F(24, () => fire.add(x, y + 0.6, z, R3() * 14, Math.random() * 9, R3() * 14, 0.45 + Math.random() * 0.3, 0.6, 0.1, col || "#ffd23f", 1, 14, 1)); F(10, () => dust.add(x, y + 0.4, z, R3() * 6, Math.random() * 3, R3() * 6, 0.7, 0.7, 2.4, "#ffffff", 0.55, 0, 1.5)); }
    else if (kind === "boom") { F(46, () => fire.add(x, y + 0.6, z, R3() * 24, Math.random() * 17, R3() * 24, 0.6 + Math.random() * 0.4, 1.1, 0.15, Math.random() < 0.5 ? "#8fd0ff" : "#fff2a0", 1, 16, 1)); F(20, () => dust.add(x, y + 1, z, R3() * 11, Math.random() * 6, R3() * 11, 1.0, 1.2, 4, "#4a4f6b", 0.6, 0, 1.5)); }
    else if (kind === "land") F(col ? 14 : 8, () => dust.add(x, y + 0.15, z, R3() * 9, 0.6 + Math.random(), R3() * 9, 0.5, 0.5, 1.8, W ? W.st.dust : "#fff", 0.5, 0, 2.5));
    else if (kind === "splash") { F(34, () => dust.add(x + R3() * 1.4, y + 0.2, z + R3() * 1.4, R3() * 9, 5 + Math.random() * 9, R3() * 9, 0.9 + Math.random() * 0.4, 0.5, 0.9, "#eafcff", 0.9, 16, 0.5)); F(14, () => dust.add(x, y + 0.2, z, R3() * 14, 1, R3() * 14, 0.8, 1, 3, "#ffffff", 0.6, 0, 2)); }
    else if (kind === "wall") F(12, () => fire.add(x, y + 0.5, z, R3() * 9, Math.random() * 7, R3() * 9, 0.3, 0.32, 0.05, "#ffd98a", 1, 16, 0.5));
    else if (kind === "puff") F(14, () => dust.add(x, y + 0.6, z, R3() * 6, Math.random() * 3, R3() * 6, 0.6, 0.6, 2, col || "#ffffff", 0.7, 0, 1.5));
  }
  const bolts = [];
  function bolt(x, y, z) { const p = []; let a = x, b = z; for (let i = 0; i <= 7; i++) { p.push(V(a, y + 30 - i * 4.3, b)); a = x + R3() * 4 * (1 - i / 7); b = z + R3() * 4 * (1 - i / 7); } p.push(V(x, y, z)); const n = new M.Net(); for (let i = 0; i < p.length - 1; i++) { const d = p[i + 1].clone().sub(p[i]), l = d.length(); n.put(M.cyl(0.22, 0.22, 1, 5), "#fffbd0", m1.compose(p[i].clone().addScaledVector(d, 0.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, l, 1))); } const m = n.mesh(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, fog: false })); m.userData.t = 0.38; scene.add(m); bolts.push(m); flash = 1; burst(x, y, z, "boom"); }
  let flash = 0;

  // things that lie and fly
  function drawThings(dt) {
    const L = W, race = L.race, seen = new Set(), t = time.value, put = (x, c, make) => { seen.add(x.id); let m = L.things.get(x.id); if (!m) { m = M.item(c === "honig" ? "pfuetze" : c); m.castShadow = true; m.userData.born = t; if (make) make(m); L.things.set(x.id, m); L.root.add(m); } return m; };
    for (const x of race.drops) { const m = put(x, x.c), q = L.T.place(x.r, x.s, x.d, 0, {}), f = x.on > x.t ? clamp((race.t - x.t) / (x.on - x.t), 0, 1) : 1; m.matrixAutoUpdate = false; m.matrix.copy(basis(q)); m.matrix.multiply(m2.compose(v1.set(0, Math.sin(f * Math.PI) * 6, (f - 1) * 26 * (x.on > x.t ? 1 : 0)), q1.setFromEuler(e1.set(f < 1 ? f * 12 : 0, x.id, 0)), v2.setScalar(1.15))); }
    for (const x of race.shots) {
      const m = put(x, x.c); L.T.place(x.r, x.s, x.d, x.h, X1); if (x.sx === undefined) { x.sx = X1.x; x.sy = X1.y; x.sz = X1.z; } const w = Math.min(1, dt * 26); m.userData.p = m.userData.p || V(X1.x, X1.y, X1.z); if (m.userData.p.distanceToSquared(v1.set(X1.x, X1.y, X1.z)) > 200) m.userData.p.copy(v1); else m.userData.p.lerp(v1, w); const p = m.userData.p;
      m.position.copy(p).addScaledVector(v2.set(X1.ux, X1.uy, X1.uz), x.c === "flummi" ? 0.2 + Math.abs(Math.sin(t * 9)) * 0.7 : x.c === "hummel" ? 0.6 + Math.sin(t * 13) * 0.15 : 0); m2.makeBasis(v1.set(-X1.rx, -X1.ry, -X1.rz), v2.set(X1.ux, X1.uy, X1.uz), v3.set(X1.tx, X1.ty, X1.tz)); m.quaternion.setFromRotationMatrix(m2); if (x.c === "flummi") m.rotateX(t * 14); if (x.c === "bumerang") { m.position.addScaledVector(v2, 0.5); m.rotateY(t * 24); } if (x.c === "wolke") m.scale.setScalar(2.2);
      if (acc > 0) { if (x.c === "hummel") fire.add(p.x, p.y + 0.6, p.z, R3(), R3(), R3(), 0.35, 0.4, 0.05, "#ffd23f", 0.8, 0, 0); else if (x.c === "bumerang") fire.add(p.x + R3(), p.y + 0.5, p.z + R3(), 0, 0, 0, 0.25, 0.3, 0.05, "#9dff6a", 0.6, 0, 0); else if (x.c === "flummi") fire.add(p.x, p.y + 0.5, p.z, 0, 0, 0, 0.3, 0.7, 0.1, "#ff7fc4", 0.6, 0, 0); else dust.add(p.x + R3() * 2, p.y, p.z + R3() * 2, 0, 0, 0, 0.6, 1, 2.2, "#5a6180", 0.4, 0, 0); }
    }
    for (const [id, m] of L.things) if (!seen.has(id)) { L.root.remove(m); L.things.delete(id); }
    L.haz.forEach((z) => {
      const h = z.h, a = race.hazardAt(h, Math.max(0, race.t), HA); const q = L.T.place(h.r, a[0], h.k === "swing" ? h.d || 0 : a[1], 0, X1); z.g.matrix.copy(basis(q)); const m = z.m; z.g.visible = (h.k !== "roll" || !!a[3]) && race.on(h.act);
      if (h.k === "stomp") { if (a[4] > 0.6 && a[4] < 0.64 && !z.boom) { z.boom = true; if (cam.position.distanceToSquared(v1.set(q.x, q.y, q.z)) < 6400) burst(q.x, q.y, q.z, "land", 1); } if (a[4] > 0.7) z.boom = false; }
      { const near = cam.position.distanceToSquared(v1.set(q.x, q.y, q.z)) < 9000; M.pose(m, h, a, t, (c, n, dx, dy, dz) => { if (!near) return; if (c === "bolt") { bolt(q.x, q.y, q.z); return; } if (n > 1) { const o1 = v2.set(dx || 0, dy || 0.5, dz || 0); dust.add(q.x - q.rx * o1.x + q.ux * o1.y + q.tx * o1.z, q.y - q.ry * o1.x + q.uy * o1.y + q.ty * o1.z, q.z - q.rz * o1.x + q.uz * o1.y + q.tz * o1.z, R3() * 6, 2 + Math.random() * 3, R3() * 6, 0.8, 1.2, 3.4, c, 0.85, 4, 1); } else if (acc > 0 && Math.random() < 0.5) (n ? dust : fire).add(q.x + R3() * 1.6, q.y + 0.6 + Math.random() * 1.6, q.z + R3() * 1.6, R3() * 5, 2 + Math.random() * 4, R3() * 5, 0.5, 0.4, n ? 1.2 : 0.06, c, 0.9, 9, 1); }); }
    });
    for (const d of L.discs) d.m.rotation.y = -d.p.w * Math.max(0, race.t);
    if (race.duo) drawDuo(L, race, t, dt);
    if (L.cannon) { const c = L.cannon; c.t += dt; c.m.userData.kick(c.t); }
    for (const [p, g, how] of L.slide) { const T1 = L.T, tt = Math.max(0, race.t), w = T1.sway(p, tt); if (how === "patch") { const q = T1.place(p.r, p.s + p.l / 2, p.d, 0, X1); g.matrix.makeTranslation(q.rx * w, q.ry * w, q.rz * w); } else { const q = T1.place(p.r, p.s + (how === "ramp" ? 0 : p.l / 2), p.d + w, 0, X1); g.matrix.copy(basis(q)); if (how === "ramp") g.matrix.multiply(m1.makeScale(1, T1.flap(p, tt), 1)); } g.matrixWorldNeedsUpdate = true; }
    if (L.springs) for (const s of L.springs) { s.t += dt; const f = s.t < 0.6 ? 1 + Math.sin(s.t * 26) * Math.exp(-s.t * 6) * 0.7 : 1 + Math.sin(t * 4) * 0.03; s.m.scale.y = f; if (s.p.act) { const w = race.t - race.actT[s.p.act]; s.m.visible = false; void w; } }
    if (L.rings) { L.T.rings.forEach((c, i) => { L.ringT[i] += dt; const w = L.ringT[i], f = w < 0.5 ? 1 + Math.sin(w / 0.5 * Math.PI) * 0.45 : 1; m1.lookAt(v1.set(0, 0, 0), v2.set(-c.tx, -c.ty, -c.tz), v3.set(0, 1, 0)); q1.setFromRotationMatrix(m1); const sw = L.T.sway(c, Math.max(0, race.t)); L.rings.setMatrixAt(i, m1.compose(v1.set(c.x + c.rx * sw, c.y + c.ry * sw + L.T.bob(c, Math.max(0, race.t)), c.z + c.rz * sw), q1, v2.set(f, f, f))); L.rings.setColorAt(i, c1.setHSL((i * 0.13 + t * 0.12) % 1, 0.95, w < 0.5 ? 0.8 : 0.56)); }); L.rings.instanceMatrix.needsUpdate = true; L.rings.instanceColor.needsUpdate = true; }
    // gusts one can see
    if (acc > 0) for (const z of L.T.winds) { const g = race.windAt(z, Math.max(0, race.t)); if (Math.abs(g) < 0.2) continue; const M0 = L.T.ribs[0]; for (let i = 0; i < (small ? 2 : 4); i++) { const s = z.s + Math.random() * z.len, q = L.T.place(0, s, (Math.random() - 0.5) * 30 - Math.sign(g) * 8, 0.6 + Math.random() * 5, X1); if (cam.position.distanceToSquared(v1.set(q.x, q.y, q.z)) > 5000) continue; const v = g * 38; dust.add(q.x, q.y, q.z, q.rx * v, q.ry * v, q.rz * v, 0.5, 0.25, 0.5, "#ffffff", 0.75, 0, 0); } void M0; }
  }
  // two in a kart: turning, the thing in the hand, rope, net, beam, and the line one aims along
  const ropeMat = new T.MeshBasicMaterial({ color: 0xffe2a0 }), beamMat = new T.MeshBasicMaterial({ color: new T.Color(0.7, 1.6, 2.2), transparent: true, opacity: 0.2, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  function drawDuo(L, race, t, dt) {
    if (!L.duo) { L.duo = { dots: new T.InstancedMesh(M.ball(0.16, 10), new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.7, 0.4), transparent: true, opacity: 0.9 }), 12), rope: L.K.map(() => { const m = new T.Mesh(M.cyl(0.05, 0.05, 1, 6), ropeMat); m.visible = false; L.root.add(m); return m; }), net: L.K.map(() => { const m = M.item("netz"); m.visible = false; m.scale.setScalar(3.4); L.root.add(m); return m; }), beam: L.K.map(() => { const g = new T.ConeGeometry(2.3, 24, 20, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 12); const m = new T.Mesh(g, beamMat); m.visible = false; m.renderOrder = 6; L.root.add(m); return m; }) }; L.duo.dots.frustumCulled = false; L.root.add(L.duo.dots); }
    const D = L.duo, pos = (i, up) => v1.set(0, up, 0).applyMatrix4(L.K[i].g.matrix);
    race.karts.forEach((k, i) => {
      const g = L.K[i].gun; if (!g) return; let d = -k.aim - g.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.yaw += d * Math.min(1, dt * 14); g.lean += (k.lean - g.lean) * Math.min(1, dt * 8); const sw = k.parry > 0 ? Math.sin(Math.min(1, (0.5 - k.parry) / 0.5) * Math.PI) : 0; g.top.rotation.set(0, g.yaw + sw * 2.4, 0); g.top.rotation.z = 0; g.top.position.x = -g.lean * 0.42; g.top.children[0].rotation.z = g.lean * 0.5; g.head.rotation.z = g.lean * 0.3;
      const c = k.umb > 0 ? "schirm" : k.item && k.roll <= 0 ? k.item : ""; if (g.item !== c) { g.item = c; g.hold.clear(); if (c) { const m = M.item(c); m.castShadow = true; g.hold.add(m); } } g.hold.scale.setScalar(c === "schirm" && k.umb > 0 ? 2.5 : 0.8 + (k.heart > 0 ? 0.6 + 0.3 * Math.sin(t * 14) : 0)); g.hold.rotation.set(c === "schirm" && k.umb > 0 ? 1.25 : 0, t * (c === "schirm" ? 0 : 1.2), 0);
      const j = k.pull > 0 && race.karts[k.pullTo] ? k.pullTo : -1, rp = D.rope[i]; rp.visible = j >= 0; if (j >= 0) { const a = pos(i, 1.5).clone(), b = pos(j, 0.9), l = a.distanceTo(b); rp.position.copy(a).lerp(b, 0.5); rp.scale.set(1, l, 1); rp.quaternion.setFromUnitVectors(v2.set(0, 1, 0), b.clone().sub(a).normalize()); }
      const nt = D.net[i]; nt.visible = k.net > 0; if (nt.visible) { nt.position.copy(pos(i, 1.0)); nt.rotation.y = t * 2; } const bm = D.beam[i]; bm.visible = k.beam > 0; if (bm.visible) { m1.makeRotationY(-k.aim); bm.matrixAutoUpdate = false; bm.matrix.copy(L.K[i].g.matrix).multiply(m1); bm.matrix.multiply(m2.makeTranslation(0, 1.1, 0.6)); if (acc > 0) { const p = v2.set(R3() * 2, 1 + R3(), 2 + Math.random() * 20).applyMatrix4(bm.matrix); fire.add(p.x, p.y, p.z, R3() * 2, R3() * 2, R3() * 2, 0.4, 0.35, 0.05, "#c8f4ff", 0.9, 0, 0); } }
      if (acc > 0 && k.mag > 0) { const p = pos(i, 1), a = Math.random() * 6.3; fire.add(p.x + Math.sin(a) * 6, p.y, p.z + Math.cos(a) * 6, -Math.sin(a) * 12, 0, -Math.cos(a) * 12, 0.45, 0.3, 0.1, "#ff5a6a", 0.8, 0, 0); } if (acc > 0 && k.chill > 0 && Math.random() < 0.4) { const p = pos(i, 1); dust.add(p.x + R3() * 2, p.y + R3(), p.z + R3() * 2, R3() * 2, 1, R3() * 2, 0.6, 0.3, 0.6, "#ffffff", 0.9, 3, 0); }
    });
    const k = race.karts[L.aimer], on = k && k.item && k.roll <= 0 && !race.over && /^(salve|haken|netz|feuer|farbe|flummi|eis|banane|honig)$/.test(k.item); D.dots.visible = !!on; if (on) { const a = k.al + k.aim; for (let n = 0; n < 12; n++) { const l = 3.5 + n * 2.6, s = k.s + Math.cos(a) * l, R1 = L.T.ribs[k.r], q = L.T.place(k.r, R1.closed ? s : clamp(s, 0, R1.len - 0.1), k.d + Math.sin(a) * l, 0.35, X1); m1.makeScale(1 - n * 0.045, 1 - n * 0.045, 1 - n * 0.045); m1.setPosition(q.x, q.y, q.z); D.dots.setMatrixAt(n, m1); } D.dots.instanceMatrix.needsUpdate = true; }
  }
  const X1 = {}, HA = [];
  function drawPickups(dt) {
    const L = W, race = L.race, t = time.value; q1.setFromEuler(e1.set(0.35, t * 1.7, 0.2));
    L.T.boxes.forEach((b, i) => { const on = race.boxT[i] <= race.t ? 1 : 0; L.boxS[i] += (on - L.boxS[i]) * Math.min(1, dt * (on ? 7 : 30)); const p = L.T.place(b.r, b.s, b.d + L.T.sway(b, Math.max(0, race.t)), 1.25 + b.h + Math.sin(t * 2.2 + i) * 0.13, X1); q1.setFromEuler(e1.set(0.35, t * 1.7 + i * 0.5, 0.25)); L.boxes.setMatrixAt(i, m1.compose(v1.set(p.x, p.y, p.z), q1, v2.setScalar(Math.max(0.001, L.boxS[i])))); });
    L.T.coins.forEach((b, i) => { const on = race.coinT[i] <= race.t ? 1 : 0; L.coinS[i] += (on - L.coinS[i]) * Math.min(1, dt * (on ? 6 : 30)); const p = L.coinP ? L.coinP[i] : ((L.coinB = L.coinB || [])[i] = L.coinB[i] || L.T.place(b.r, b.s, b.d, b.h + 0.95, {})); m2.makeBasis(v1.set(-p.rx, -p.ry, -p.rz), v2.set(p.ux, p.uy, p.uz), v3.set(p.tx, p.ty, p.tz)); q1.setFromRotationMatrix(m2); L.q2 = (L.q2 || new T.Quaternion()).setFromEuler(e1.set(0, t * 3 + i * 0.4, 0)); L.coins.setMatrixAt(i, m1.compose(v1.set(p.x, p.y, p.z), q1.multiply(L.q2), v2.setScalar(Math.max(0.001, L.coinS[i])))); });
    L.boxes.instanceMatrix.needsUpdate = L.coins.instanceMatrix.needsUpdate = true;
  }

  // ---------- camera ----------
  const cs = { dist: 6.4, init: false, p: V(), l: V(), u: V(0, 1, 0), fov: 62, shake: 0, yaw: 0, h: V() }, CP = { p: V(), h: V(), u: V(), r: V() };
  let vw = 1280, vh = 720;
  const wide = (f) => { const a = vw / vh; if (a >= 1.2) return f; const want = 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.2) * 0.86; return clamp(2 * Math.atan(Math.tan(want / 2) / a) * 180 / Math.PI, f, 98); }; // upright phone: keep the road in the picture
  // follow kart k; back: look behind; f: between two steps
  function chase(k, f, dt, back) {
    W.eye = k.i;
    const P = where(k, f, CP), fast = k.bt > 0 || k.auto > 0, e = (v) => 1 - Math.exp(-v * dt), sm = k.small > 0 ? 0.75 : 1;
    if (k.resc > 0 && k.resc > 1.8 && cs.init) { cam.lookAt(P.p); return; } // falls: the camera stays up
    if (!cs.init || (cs.last && cs.last.distanceToSquared(P.p) > 400)) { cs.u.copy(P.u); cs.h.copy(P.h); cs.init = true; cs.dist = 6.4; }
    (cs.last = cs.last || V()).copy(P.p);
    cs.u.lerp(P.u, e(k.air ? 3 : 9)).normalize(); cs.h.lerp(P.h, e(k.drift ? 4.6 : 7.5)); cs.h.addScaledVector(cs.u, -cs.h.dot(cs.u)).normalize();
    cs.dist += ((fast ? 7.3 : 6.1) * sm - cs.dist) * e(3.5); const up = (vw < vh ? 3.3 : 2.75) * sm + (k.glide ? 0.8 : 0) + (W.K[k.i].gun ? 0.95 : 0), d = back ? -cs.dist : cs.dist;
    cam.position.copy(P.p).addScaledVector(cs.h, -d).addScaledVector(cs.u, up); cs.l.copy(P.p).addScaledVector(cs.h, back ? -5 : 5.2).addScaledVector(cs.u, 1.15);
    if (W.ground && k.air) { const g = W.ground.at(cam.position.x, cam.position.z) + 0.8; if (cs.u.y > 0.8 && cam.position.y < g) cam.position.y = g; }
    if (cs.shake > 0) { cs.shake = Math.max(0, cs.shake - dt * 2.2); const s = cs.shake * cs.shake * 0.5; cam.position.x += R3() * s; cam.position.y += R3() * s; cam.position.z += R3() * s; }
    cam.up.copy(cs.u); cam.lookAt(cs.l); cs.fov += ((fast ? 78 : 63 + clamp(k.v / 40, 0, 1) * 5) - cs.fov) * e(fast ? 6 : 2.5); cam.fov = wide(cs.fov);
    rush.material.uniforms.on.value += ((fast ? 1 : 0) - rush.material.uniforms.on.value) * e(6);
  }
  // from the back seat: over the shoulder of the one who aims; aim: to the right of where the kart points
  function gunner(k, f, dt, aim) {
    W.eye = k.i; const P = where(k, f, CP), e = (v) => 1 - Math.exp(-v * dt); if (!cs.init) { cs.u.copy(P.u); cs.h.copy(P.h); cs.init = true; cs.ga = aim; } cs.last = (cs.last || V()).copy(P.p);
    cs.u.lerp(P.u, e(7)).normalize(); cs.h.lerp(P.h, e(9)); cs.h.addScaledVector(cs.u, -cs.h.dot(cs.u)).normalize(); let d = aim - (cs.ga || 0); d = Math.atan2(Math.sin(d), Math.cos(d)); cs.ga = (cs.ga || 0) + d * e(16);
    v1.crossVectors(cs.h, cs.u); v2.copy(cs.h).multiplyScalar(Math.cos(cs.ga)).addScaledVector(v1, Math.sin(cs.ga)); v3.crossVectors(v2, cs.u); // v1: to the right, v2: where one looks
    cam.position.copy(P.p).addScaledVector(v2, -4.4).addScaledVector(cs.u, vw < vh ? 4.1 : 3.8).addScaledVector(v3, vw < vh ? 0.9 : 1.5); cs.l.copy(P.p).addScaledVector(v2, 12).addScaledVector(v3, vw < vh ? 0.2 : 0.5).addScaledVector(cs.u, 0.9);
    if (W.ground && cs.u.y > 0.8) { const g = W.ground.at(cam.position.x, cam.position.z) + 0.8; if (cam.position.y < g) cam.position.y = g; }
    if (cs.shake > 0) { cs.shake = Math.max(0, cs.shake - dt * 2.2); const s = cs.shake * cs.shake * 0.5; cam.position.x += R3() * s; cam.position.y += R3() * s; cam.position.z += R3() * s; }
    cam.up.copy(cs.u); cam.lookAt(cs.l); cam.fov = wide(66); rush.material.uniforms.on.value *= 0.9;
  }
  // around kart k, seen from the front (after the finish)
  function orbit(k, f, dt) { W.eye = k.i; const P = where(k, f, CP); cs.yaw += dt * 0.42; v1.copy(P.h).multiplyScalar(Math.cos(cs.yaw)).addScaledVector(P.r, Math.sin(cs.yaw)); v2.copy(P.p).addScaledVector(v1, 6.6).addScaledVector(P.u, 2.2); if (!cs.orb || cs.orb.distanceToSquared(v2) > 900) cs.orb = v2.clone(); cs.orb.lerp(v2, 1 - Math.exp(-dt * 7)); cam.position.copy(cs.orb); cs.u.lerp(P.u, Math.min(1, dt * 6)).normalize(); cam.up.copy(cs.u); cam.lookAt(v3.copy(P.p).addScaledVector(P.u, 1)); cam.fov = wide(56); rush.material.uniforms.on.value *= 0.9; cs.init = false; }
  // the look at the track before the start: t 0..1
  function tour(t) {
    const Tk = W.T, R = Tk.ribs[0], shots = Tk.def.shots || [0.12, 0.45, 0.75], n = shots.length, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, s = shots[i] * R.len, a = Tk.place(0, s + f * 26, 0, 0, X1), y = a.y, x = a.x, z = a.z, side = i % 2 ? 1 : -1;
    cam.position.set(x + a.rx * side * (16 - f * 6) - a.tx * 20, y + 13 - f * 3, z + a.rz * side * (16 - f * 6) - a.tz * 20); if (W.ground) cam.position.y = Math.max(cam.position.y, W.ground.at(cam.position.x, cam.position.z) + 4); const b = Tk.place(0, s + 34 + f * 30, 0, 2, X1); cam.up.set(0, 1, 0); cam.lookAt(b.x, b.y, b.z); cam.fov = wide(58); cs.init = false; rush.material.uniforms.on.value = 0;
  }
  // free look, for tests and the podium
  function look(p, l, fov) { cam.position.set(...p); cam.up.set(0, 1, 0); cam.lookAt(...l); cam.fov = wide(fov || 55); cs.init = false; }

  // ---------- size, quality, frame ----------
  let auto = true;
  function size(w, h) {
    vw = w; vh = h; cam.aspect = w / h; const q = Q[level], px = Math.min(devicePixelRatio || 1, q.px, Math.sqrt(q.max / Math.max(1, w * h))); gl.setPixelRatio(px); gl.setSize(w, h, false); Object.assign(post.V, { ao: !!q.ao, bloom: q.bloom || 0, rays: q.rays || 0, samples: q.msaa }); if (q.post) post.size(w * px, h * px); else post.free();
    fire.mat.uniforms.px.value = dust.mat.uniforms.px.value = h * px * 0.85; rush.material.uniforms.asp.value = w / h;
  }
  function quality(q) { level = clamp(q, 0, 3); const s = Q[level].sh; gl.shadowMap.enabled = s > 0; sun.castShadow = s > 0; if (s && sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } const c = sun.shadow.camera, r = reach(); c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 230; c.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3; sun.shadow.intensity = 0.72; if (W) W.root.traverse((x) => { for (const m of x.material ? [].concat(x.material) : []) m.needsUpdate = true; }); size(vw, vh); }
  const reach = () => (level ? 34 : 52);
  // too slow: one step coarser (two when it is very slow), measured over a good second. When not even the coarsest helps, drawing is not what is slow
  // (a phone that saves power only shows 30 pictures a second): back to where it began and leave it at that
  const ms = []; let pause = 0, first = null;
  function watch(dt) {
    if (!auto || dt > 0.25) return; if (pause > 0) { pause -= dt; return; } ms.push(dt); if (ms.length < 70) return; ms.sort((a, b) => a - b); const mid = ms[35]; ms.length = 0;
    if (mid > 1 / 44 && level < 3) { first = first || { level, mid }; quality(level + (mid > 1 / 20 ? 2 : 1)); pause = 1.5; return; }
    if (first) { if (level === 3 && mid > first.mid * 0.9) { auto = false; quality(first.level); } else if (o.onQuality) o.onQuality(level); first = null; }
  }

  // dt: seconds since the last picture; f: how far between two steps of the race
  function frame(dt, f) {
    if (!W || W.busy) return; time.value += dt; acc = 0; frame.a = (frame.a || 0) + dt; if (frame.a > 1 / 60) { acc = 1; frame.a = Math.min(frame.a - 1 / 60, 1 / 60); }
    drawKarts(f, dt); drawThings(dt); drawPickups(dt); if (W.chaos) W.chaos.step(dt); if (W.life) W.life.step(Math.min(dt, 0.05), time.value, W.race, cam.position); fire.step(dt); dust.step(dt); for (const a of W.anims) a(time.value, dt, cam);
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.userData.t -= dt; b.material.opacity = clamp(b.userData.t * 3, 0, 1); if (b.userData.t <= 0) { scene.remove(b); b.geometry.dispose(); b.material.dispose(); bolts.splice(i, 1); } } for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i], f = (w.userData.t += dt) / 0.5; w.visible = f > 0; w.scale.setScalar(0.6 + Math.max(0, f) * 10); w.material.opacity = clamp(1 - f, 0, 1); if (f >= 1) { scene.remove(w); w.material.dispose(); waves.splice(i, 1); } }
    if (flash > 0) flash = Math.max(0, flash - dt * 3);
    const q = Q[level], ex = (W.st.exposure || 1) * (W.chaos ? W.chaos.dim : 1) * (1 + flash * 1.2), fast = rush.material.uniforms.on.value; W.dome.position.copy(cam.position); rush.visible = fast > 0.03; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cam.getWorldDirection(v1);
    if (gl.shadowMap.enabled) { const r = reach(); v2.copy(cam.position).addScaledVector(v1, r * 0.72); const g = 2 * r / sun.shadow.mapSize.x * 8; v2.set(Math.round(v2.x / g) * g, Math.round(v2.y / g) * g, Math.round(v2.z / g) * g); sun.target.position.copy(v2); sun.position.copy(v2).addScaledVector(W.sunDir, 115); } else sun.position.copy(cam.position).addScaledVector(W.sunDir, 95), sun.target.position.copy(cam.position);
    if (W.tiles && (frame.t = (frame.t || 0) + 1) % 4 === 1) { const r = W.far * W.far * 1.15; for (const m of W.tiles) { const t = m.userData.tile; m.visible = (t.x - cam.position.x) ** 2 + (t.z - cam.position.z) ** 2 < r; } }
    gl.info.reset(); if (q.post) { const d = v1.dot(W.sunDir); v2.copy(cam.position).addScaledVector(W.sunDir, 500).project(cam); post.render(scene, cam, { sun: [(v2.x + 1) / 2, (v2.y + 1) / 2, clamp((d - 0.15) * 1.6, 0, 1) * clamp(1.6 - Math.max(Math.abs(v2.x), Math.abs(v2.y)), 0, 1)], rush: calmOn() ? 0 : fast, exposure: ex, look: W.st.look }); } else { gl.toneMappingExposure = ex; gl.setRenderTarget(null); gl.render(scene, cam); }
    watch(dt); skidG.attributes.position.clearUpdateRanges(); skidG.attributes.born.clearUpdateRanges();
  }
  const calmOn = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function lamps(n) { if (W && W.lamps && W.lampN !== n) { W.lampN = n; W.lamps.forEach((l, i) => l.material.color.set(n === 9 ? 0x3dff6e : i < n ? 0xff3b30 : 0x2a2d38).multiplyScalar(n === 9 || i < n ? 3.5 : 0.6)); } }
  function project(x, y, z) { v1.set(x, y, z).project(cam); return [(v1.x + 1) / 2 * vw, (1 - v1.y) / 2 * vh, v1.z < 1]; }
  // the small scene beside the race: the turntable in the garage, the podium, little pictures of items and drivers for the buttons
  function studio() {
    const s = new T.Scene(), c = new T.PerspectiveCamera(30, 1, 0.1, 200), root = new T.Group(); s.add(new T.HemisphereLight(0xe8efff, 0xa58ac0, 1.15), root); const d = new T.DirectionalLight(0xfff4e0, 2.3); d.position.set(4, 7, 6); s.add(d);
    const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 p; void main(){ vec3 n = normalize(p); vec3 c = mix(vec3(.7,.75,.9), vec3(.35,.5,.95), smoothstep(0., .8, n.y)); c = mix(c, vec3(.4,.34,.5), smoothstep(.02, -.1, n.y)); c += vec3(3.) * smoothstep(.95, .99, dot(n, normalize(vec3(.4,.7,.5)))); gl_FragColor = vec4(c, 1.); }" })));
    const pm = new T.PMREMGenerator(gl); s.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
    const kart = (x) => { const { g, k, hd, bd: b } = driverKart(x); for (const [x1, y, z, rad, wd] of k.wheels) for (const q of [1, -1]) { const m = new T.Mesh(M.wheel(k.rim), M.cloth); m.userData.keep = true; m.position.set(x1 * q, y, z); m.scale.set(wd, rad, rad); g.add(m); } const bl = new T.Mesh(new T.PlaneGeometry(3.4, 4), new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); bl.rotation.x = -Math.PI / 2; bl.position.y = 0.012; g.add(bl); g.userData = { head: hd, body: b, y: hd.position.y }; return g; };
    const wipe = () => { root.traverse((m) => { if (m.geometry && !m.userData.keep) m.geometry.dispose(); }); root.clear(); };
    const draw = (w, h) => { vw = w; vh = h; gl.setRenderTarget(null); gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.setSize(w, h, false); c.aspect = w / h; c.updateProjectionMatrix(); gl.toneMappingExposure = 1; gl.setClearColor(0, 0); gl.info.reset(); gl.render(s, c); };
    let key = "", yaw = 0.7, t = 0, flakes = null;
    return {
      garage(x, dt, w, h, sx, sy) { const k1 = "g" + [x.kart, x.av, x.color].join(); if (k1 !== key) { key = k1; wipe(); root.add(kart(x)); } const g = root.children[0]; yaw += dt * 0.7; g.rotation.y = yaw; g.userData.head.rotation.y = Math.sin(yaw * 1.7) * 0.25; const dist = (sx ? 9.8 : 7.3) / Math.min(1, w / h * 0.93); c.fov = 30; c.position.set(0, dist * 0.3, dist); c.lookAt(0, 0.95, 0); c.aspect = w / h; c.setViewOffset(w, h, -sx * w, -sy * h, w, h); draw(w, h); c.clearViewOffset(); },
      // l: up to three karts, first place first; shift: the podium moves to one side (-1..1) or up, where the result does not cover it
      podium(l, dt, w, h, sx, sy) {
        const k1 = "p" + l.map((x) => [x.kart, x.av, x.color].join()).join("|"); t += dt;
        if (k1 !== key) { key = k1; t = 0; wipe(); const n = new M.Net(), H = [2.0, 1.35, 0.85], X = [0, -3.5, 3.5], col = ["#ffd23f", "#cfd8e6", "#e0995a"]; l.forEach((x, i) => { const g = kart(x); g.position.set(X[i], H[i], 0); g.rotation.y = -X[i] * 0.07 + 0.25; g.userData.i = i; root.add(g); n.add(M.box(3.4, H[i], 3.7), "#f4f1fb", [X[i], H[i] / 2, 0], undefined, 1, "#a99cc9").add(M.box(3.5, 0.18, 3.8), col[i], [X[i], H[i] - 0.05, 0]); for (let j = 0; j <= i; j++) n.add(M.blob(0.22, 0.62, 0.12, 0.4), col[i], [X[i] + (j - i / 2) * 0.36, H[i] * 0.52, 1.9]); }); root.add(n.mesh(M.cloth)); const g = new T.PlaneGeometry(0.16, 0.26); flakes = new T.InstancedMesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }), 150); for (let i = 0; i < 150; i++) flakes.setColorAt(i, c1.set(["#ff5a4d", "#3fa9ff", "#ffd23f", "#5ee06a", "#c77dff", "#ff7fc4"][i % 6])); flakes.frustumCulled = false; root.add(flakes); }
        for (const g of root.children) if (g.userData.head) { const u = g.userData, j = Math.abs(Math.sin(t * (6.4 - u.i) + u.i)); u.head.position.y = u.y + j * (u.i ? 0.06 : 0.16); u.head.rotation.z = Math.sin(t * 3 + u.i) * 0.14; u.body.rotation.z = Math.sin(t * 3 + u.i) * 0.06; }
        for (let i = 0; i < 150; i++) { const a = i * 2.399, r = 1 + (i * 7919 % 97) / 97 * 8, y = 9 - ((t * (1.3 + (i % 5) * 0.2) + i * 0.13) % 10); flakes.setMatrixAt(i, m1.compose(v1.set(Math.sin(a) * r + Math.sin(t + i) * 0.3, y, Math.cos(a) * r * 0.5 - 1), q1.setFromEuler(e1.set(t * 3 + i, t * 2 + i, 0)), v2.setScalar(1))); } flakes.instanceMatrix.needsUpdate = true;
        const dist = sx ? (h < 520 ? 33 : 25) : (sy < -0.2 ? 22 : 15.5) / Math.min(1, w / h * 0.8); c.fov = 30; c.position.set(Math.sin(t * 0.25) * 2.4, 4.4, dist); c.lookAt(0, 1.75, 0); c.setViewOffset(w, h, -sx * w, -sy * h, w, h); draw(w, h); c.clearViewOffset();
      },
      icons() { // little pictures, once
        const out = { item: {}, kart: {} }, shot = (m, dist, y, tw) => { wipe(); root.add(m); key = ""; c.fov = 26; c.aspect = 1; c.position.set(dist * 0.28, dist * 0.22 + y, dist); c.lookAt(0, y, 0); c.updateProjectionMatrix(); gl.setPixelRatio(1); gl.setSize(tw || 128, tw || 128, false); gl.toneMappingExposure = 1; gl.setClearColor(0, 0); gl.render(s, c); return canvas.toDataURL("image/png"); };
        for (const id of Rc.CODE) { const m = new T.Mesh(M.itemGeo(id), M.cloth); m.userData.keep = true; if (id === "bumerang") m.rotation.set(1.25, 0, 0.3); out.item[id] = shot(m, id === "chili3" ? 4.3 : id === "wolke" ? 3.6 : 3, id === "banane" ? 0.38 : id === "wolke" ? -0.05 : 0.04); }
        for (const id of Object.keys(M.KARTS)) { const g = new T.Group(), k = M.KARTS[id]("#ff5a3c"); g.add(k.hull.mesh(M.paint), k.net.mesh(M.cloth)); for (const [x1, y, z, rad, wd] of k.wheels) for (const q of [1, -1]) { const m = new T.Mesh(M.wheel(k.rim), M.cloth); m.userData.keep = true; m.position.set(x1 * q, y, z); m.scale.set(wd, rad, rad); g.add(m); } g.rotation.y = 0.75; out.kart[id] = shot(g, id === "stampfer" ? 8.2 : 6.6, id === "stampfer" ? 0.95 : 0.62, 192); }
        wipe(); size(vw, vh); return out;
      },
      reset() { key = ""; }
    };
  }
  const about = () => ({ level, px: gl.getPixelRatio(), calls: gl.info.render.calls, tris: gl.info.render.triangles, shadow: gl.shadowMap.enabled, nets: gl.info.memory.geometries, texs: gl.info.memory.textures });
  return { T, M, get busy() { return !!W && !!W.busy; }, load, clear, floor: (x, z) => (W ? Math.max(W.ground.at(x, z), W.st.water === undefined ? -1e3 : W.st.water) : -1e3), wet: (x, z) => !!W && W.st.water !== undefined && W.ground.at(x, z) < W.st.water, frame, chase, gunner, orbit, tour, look, size, quality, studio, lamps, project, burst, bolt, wave, about, aimer: (i) => { if (W) W.aimer = i; }, boom: (n) => { if (W && W.chaos) W.chaos.boom(n); flash = 0.5; }, cannon: () => { if (W && W.cannon) { W.cannon.t = 0; const q = W.cannon.q; for (let i = 0; i < 3; i++) burst(q.x + q.tx * 3, q.y + 2, q.z + q.tz * 3, "boom"); } }, spring: (x, z) => { if (W && W.springs) for (const s of W.springs) { const e = s.m.parent.matrix.elements; if ((e[12] - x) ** 2 + (e[14] - z) ** 2 < 30) s.t = 0; } }, ring: (i) => { if (W && W.ringT) W.ringT[i] = 0; }, shake: (v) => { cs.shake = Math.max(cs.shake, v); }, party: (s) => { if (W && W.life) W.life.party(s); }, sounds: (f) => { if (W) { W.onKnock = f.knock; W.onBang = f.bang; } }, reset: () => { cs.init = false; cs.yaw = Math.PI * 0.1; cs.orb = null; }, cam, get world() { return W; }, set auto(v) { auto = v; }, get level() { return level; } };
};
