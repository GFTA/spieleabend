// Everything one can touch: karts, drivers, items, things that move on the road. All built from a few soft shapes, no files.
// A model looks along +z, +y is up, its left is +x. Colours are baked into the corners of the net, so a whole model is one or two draw calls.
window.KartModels = function (T, detail) { // detail < 1: fewer corners (phones)
  "use strict";
  detail = detail || 1;
  const V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI;

  const less = (s) => (s > 7 ? Math.max(7, Math.round(s * detail)) : s);
  // ---------- shapes ----------
  // a soft box: e near 0 = sharp corners, 1 = ball. taper: narrower to the front (+z), slope: lower to the front
  const memo = new Map(), once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
  function blob(w, h, d, e1 = 0.55, e2 = e1, seg = 14, taper = 0, slope = 0) {
    return once(["b", w, h, d, e1, e2, seg, taper, slope].join(), () => {
      const n = less(Math.max(6, seg)), m = Math.max(4, Math.round(n * 0.6)), pos = [], nor = [], idx = [], p = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
      for (let j = 0; j <= m; j++) { const a = -PI / 2 + PI * j / m, ca = Math.max(0, Math.cos(a)), sa = Math.sin(a); for (let i = 0; i <= n; i++) {
        const b = 2 * PI * i / n, cb = Math.cos(b), sb = Math.sin(b), x = p(ca, e1) * p(cb, e2), y = p(sa, e1), z = p(ca, e1) * p(sb, e2), f = 1 - taper * z;
        pos.push(w / 2 * x * f, h / 2 * (y * (1 - slope * Math.max(0, z) * (y > 0 ? 1 : 0))), d / 2 * z);
        const nx = p(ca, 2 - e1) * p(cb, 2 - e2) / w, ny = p(sa, 2 - e1) / h, nz = p(ca, 2 - e1) * p(sb, 2 - e2) / d, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); } }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, q = c + 1; idx.push(a, c, b, b, c, q); }
      return geo(pos, nor, idx);
    });
  }
  function geo(pos, nor, idx) { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); if (idx) g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; }
  const ball = (r, s = 12) => once("s" + r + "," + s, () => new T.SphereGeometry(r, less(s), Math.max(4, Math.round(less(s) * 0.7))));
  const cyl = (a, b, h, s = 12, open = false) => once(["c", a, b, h, s, open].join(), () => new T.CylinderGeometry(a, b, h, less(s), 1, open));
  const cone = (r, h, s = 10) => once(["k", r, h, s].join(), () => new T.ConeGeometry(r, h, less(s)));
  const ring = (r, t, s = 16, q = 8, arc = 2 * PI) => once(["t", r, t, s, q, arc].join(), () => new T.TorusGeometry(r, t, detail < 1 ? Math.min(q, 5) : q, less(s), arc));
  const box = (w, h, d) => once(["x", w, h, d].join(), () => new T.BoxGeometry(w, h, d));
  const turned = (pts, s = 14) => once("l" + pts.join() + s, () => new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), less(s)));

  // collects parts and makes one net of them
  const col = new T.Color(), col2 = new T.Color(), m4 = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), va = V(), vb = V(), n3 = new T.Matrix3();
  class Net {
    constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
    // at [x, y, z], rot [x, y, z], size number or [x, y, z]; c2: colour at the bottom of the part
    add(g, c, at = [0, 0, 0], rot, size, c2) {
      const s = size === undefined ? [1, 1, 1] : typeof size === "number" ? [size, size, size] : size;
      m4.compose(va.set(at[0], at[1], at[2]), q4.setFromEuler(rot ? e3.set(rot[0], rot[1], rot[2]) : e3.set(0, 0, 0)), vb.set(s[0], s[1], s[2]));
      return this.put(g, c, m4, c2);
    }
    put(g, c, m, c2) {
      const P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3; n3.getNormalMatrix(m); const C = c === null ? g.attributes.color : null; if (!C) col.set(c); // c null: the net keeps its own colours
      const flip = m.determinant() < 0;
      let lo = 0, hi = 1; if (c2 !== undefined) { col2.set(c2); g.computeBoundingBox(); lo = g.boundingBox.min.y; hi = g.boundingBox.max.y; }
      for (let i = 0; i < P.count; i++) {
        va.fromBufferAttribute(P, i); const f = c2 === undefined ? 1 : (va.y - lo) / (hi - lo || 1);
        va.applyMatrix4(m); this.p.push(va.x, va.y, va.z); va.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); this.n.push(va.x, va.y, va.z);
        if (C) this.c.push(C.getX(i), C.getY(i), C.getZ(i)); else if (c2 === undefined) this.c.push(col.r, col.g, col.b); else this.c.push(col2.r + (col.r - col2.r) * f, col2.g + (col.g - col2.g) * f, col2.b + (col.b - col2.b) * f);
      }
      const I = g.index; const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const a = b + (I ? I.getX(i) : i), d = b + (I ? I.getX(i + 1) : i + 1), e = b + (I ? I.getX(i + 2) : i + 2); if (flip) this.i.push(a, e, d); else this.i.push(a, d, e); }
      return this;
    }
    both(g, c, at, rot = [0, 0, 0], size, c2) { this.add(g, c, at, rot, size, c2); return this.add(g, c, [-at[0], at[1], at[2]], [rot[0], -rot[1], -rot[2]], size, c2); }
    get empty() { return !this.i.length; }
    geometry() { const g = geo(this.p, this.n, this.i); g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); return g; }
    mesh(mat) { return new T.Mesh(this.geometry(), mat); }
  }

  // ---------- materials ----------
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, envMapIntensity: 1.0 });   // shiny: karts
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.55 });       // fur, cloth, rubber
  const gold = new T.MeshStandardMaterial({ color: 0xffb020, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.1, emissive: 0xc26a00, emissiveIntensity: 0.6 });
  const glow = new T.MeshBasicMaterial({ vertexColors: true });

  const shade = (c, f) => { const x = new T.Color(c); if (f < 0) x.multiplyScalar(1 + f); else x.lerp(new T.Color("#ffffff"), f); return "#" + x.getHexString(); };
  const DARK = "#23252e", RUBBER = "#1d1e24", CHROME = "#c9d1dc";

  // ---------- karts ----------
  // wheels: [half track, height of the axle, z, radius, width] front and back; seat: where the driver sits; pipes: where the fire comes out
  const KARTS = {
    flitzer(c) {
      const n = new Net(), d = shade(c, -0.4), l = shade(c, 0.35);
      n.add(blob(1.02, 0.36, 2.1, 0.45, 0.5, 18, 0.16), c, [0, 0.36, 0.05]).add(blob(0.74, 0.3, 1.05, 0.6, 0.6, 16, 0.3, 0.3), c, [0, 0.46, 0.86], [0.06, 0, 0]);
      n.add(blob(0.2, 0.05, 0.95, 0.5), "#ffffff", [0, 0.6, 0.84], [0.17, 0, 0]);                                                   // stripe on the nose
      n.add(blob(1.42, 0.13, 0.34, 0.35, 0.6, 14), d, [0, 0.25, 1.36]).both(blob(0.07, 0.22, 0.36, 0.5), l, [0.7, 0.32, 1.36]);     // front wing
      n.both(blob(0.34, 0.32, 1.05, 0.5, 0.45, 14), l, [0.56, 0.35, -0.08]).both(blob(0.1, 0.16, 0.34, 0.4), DARK, [0.72, 0.36, 0.36]); // side pods
      n.add(blob(0.72, 0.46, 0.5, 0.5, 0.5, 14), DARK, [0, 0.62, -0.76]).add(blob(0.56, 0.1, 0.4, 0.4), CHROME, [0, 0.87, -0.76]);   // engine
      n.both(blob(0.07, 0.5, 0.16, 0.4), d, [0.42, 0.92, -1.0], [-0.15, 0, 0]).add(blob(1.36, 0.08, 0.42, 0.3, 0.4, 14), c, [0, 1.19, -1.06], [-0.12, 0, 0]).both(blob(0.06, 0.24, 0.48, 0.4), l, [0.68, 1.2, -1.06]);
      seat(n, c); front(n, 0.42, 1.28, 0.44); return { net: n, wheels: [[0.68, 0.33, 0.86, 0.33, 0.3], [0.7, 0.38, -0.78, 0.38, 0.4]], seat: [0, 0.52, -0.2], pipes: [[0.24, 0.62, -1.1], [-0.24, 0.62, -1.1]] };
    },
    brummer(c) {
      const n = new Net(), d = shade(c, -0.42), l = shade(c, 0.3);
      n.add(blob(1.2, 0.5, 1.95, 0.35, 0.4, 16, 0.05), c, [0, 0.56, 0]).add(blob(1.02, 0.36, 0.86, 0.45, 0.45, 14, 0.12), c, [0, 0.76, 0.72]).add(blob(0.62, 0.12, 0.66, 0.4), DARK, [0, 0.95, 0.72]);
      n.both(blob(0.52, 0.16, 0.82, 0.5, 0.55, 14), d, [0.68, 0.88, 0.76]).both(blob(0.56, 0.16, 0.9, 0.5, 0.55, 14), d, [0.7, 0.94, -0.72]);                      // mudguards
      n.add(blob(1.36, 0.22, 0.26, 0.4), CHROME, [0, 0.46, 1.2]).both(ball(0.14, 10), "#fff6cf", [0.36, 0.76, 1.13]);
      for (const x of [0.52, -0.52]) n.add(cyl(0.05, 0.05, 1.0, 8), l, [x, 1.16, -0.52], [0.12, 0, 0]); n.add(cyl(0.05, 0.05, 1.08, 8), l, [0, 1.66, -0.58], [0, 0, PI / 2]); // roll bar
      n.add(blob(0.9, 0.5, 0.42, 0.4), DARK, [0, 0.86, -0.92]).both(cyl(0.09, 0.09, 0.66, 10), CHROME, [0.44, 1.16, -1.0]);
      seat(n, c, 0.16); front(n, 0.62, 1.32, 0.5); return { net: n, wheels: [[0.76, 0.46, 0.78, 0.46, 0.44], [0.78, 0.5, -0.74, 0.5, 0.48]], seat: [0, 0.7, -0.18], pipes: [[0.44, 1.5, -1.0], [-0.44, 1.5, -1.0]] };
    },
    floh(c) {
      const n = new Net(), d = shade(c, -0.35), l = shade(c, 0.45);
      n.add(blob(1.16, 0.58, 1.72, 0.75, 0.75, 18), c, [0, 0.48, 0.06]).add(blob(0.86, 0.34, 0.8, 0.8, 0.8, 14), l, [0, 0.6, 0.6]);
      n.both(ball(0.17, 12), "#ffffff", [0.33, 0.64, 0.9]).both(ball(0.09, 8), "#1b1b2b", [0.34, 0.65, 1.02]);                                                       // it has eyes
      n.add(ring(0.24, 0.035, 14, 6, PI), "#1b1b2b", [0, 0.5, 0.95], [0.25, 0, PI]);
      n.add(blob(0.66, 0.42, 0.42, 0.7), d, [0, 0.66, -0.74]).add(cyl(0.03, 0.03, 0.62, 6), CHROME, [0.4, 1.0, -0.72], [-0.2, 0, 0]).add(ball(0.09, 8), "#ffd23f", [0.4, 1.32, -0.78]);
      n.both(blob(0.2, 0.2, 1.1, 0.7), l, [0.58, 0.34, 0.02]); seat(n, c, 0.02); front(n, 0.44, 1.1, 0.36);
      return { net: n, wheels: [[0.6, 0.29, 0.64, 0.29, 0.3], [0.62, 0.32, -0.6, 0.32, 0.34]], seat: [0, 0.52, -0.16], pipes: [[0.2, 0.5, -0.92], [-0.2, 0.5, -0.92]] };
    }
  };
  function seat(n, c, y = 0) { n.add(blob(0.76, 0.2, 0.62, 0.5), DARK, [0, 0.55 + y, -0.22]).add(blob(0.74, 0.7, 0.2, 0.5), "#30333f", [0, 0.86 + y, -0.5], [-0.16, 0, 0]).add(blob(0.5, 0.5, 0.06, 0.5), shade(c, 0.15), [0, 0.88 + y, -0.6], [-0.16, 0, 0]); }
  function front(n, y, z, w) { n.add(ring(0.2, 0.035, 16, 6), DARK, [0, y + 0.44, 0.24], [-0.95, 0, 0]).add(cyl(0.03, 0.03, 0.4, 6), DARK, [0, y + 0.3, 0.36], [0.62, 0, 0]); void z; void w; }
  // one wheel, radius 1, width 1, axle along x
  function wheel() {
    const n = new Net(), rot = [0, 0, PI / 2]; n.add(turned([[0.55, -0.5], [0.86, -0.5], [1, -0.34], [1, 0.34], [0.86, 0.5], [0.55, 0.5]], 20), RUBBER, [0, 0, 0], rot);
    for (let i = 0, c = detail < 1 ? 6 : 10; i < c; i++) { const a = 2 * PI * i / c; n.add(box(0.9, 0.09, 0.2), "#2c2e37", [0, Math.cos(a) * 0.98, Math.sin(a) * 0.98], [a, 0, 0]); }
    for (const s of [1, -1]) { n.add(cyl(0.58, 0.58, 0.04, 16), CHROME, [0.4 * s, 0, 0], rot).add(cyl(0.2, 0.24, 0.12, 10), "#ffd23f", [0.45 * s, 0, 0], rot); for (let i = 0; i < 5; i++) { const a = 2 * PI * i / 5; n.add(box(0.05, 0.44, 0.13), "#7c8696", [0.43 * s, Math.cos(a) * 0.34, Math.sin(a) * 0.34], [a, 0, 0]); } }
    return n.geometry();
  }

  // ---------- drivers ----------
  // the head sits at [0, 0, 0] of its own net (it turns), the body with arms in another. s = colour of the suit
  const FUR = { fuchs: ["#f0711e", "#fff3e2", "#4a2412"], panda: ["#fbfbf7", "#fbfbf7", "#23252f"], frosch: ["#5fcb3e", "#d3f5a4", "#2f7d22"], katze: ["#777d9b", "#e9ebf5", "#ff9fb2"], pinguin: ["#23345c", "#fbfdff", "#ffa726"], hase: ["#f4f1f7", "#ffffff", "#ffb3cf"], loewe: ["#f7b645", "#fff0cf", "#b4481a"], baer: ["#8d5b35", "#e9c79d", "#4a2c18"] };
  function eyes(n, x, y, z, r, tilt = 0) { n.both(ball(r, 12), "#ffffff", [x, y, z], [0, 0, tilt], [1, 1.15, 0.6]).both(ball(r * 0.62, 10), "#1b1b2b", [x * 0.94, y, z + r * 0.38], [0, 0, 0], [1, 1.2, 0.6]).both(ball(r * 0.22, 6), "#ffffff", [x * 0.94 + r * 0.18, y + r * 0.3, z + r * 0.7]); }
  const HEAD = {
    fuchs(n, [a, b, c]) { n.add(blob(0.8, 0.68, 0.72, 0.85), a, [0, 0, 0]).add(blob(0.62, 0.4, 0.5, 0.8), b, [0, -0.12, 0.2]).add(cone(0.19, 0.42, 12), b, [0, -0.08, 0.5], [PI / 2, 0, 0]).add(ball(0.075, 8), "#1b1b2b", [0, -0.05, 0.7]); n.both(cone(0.17, 0.42, 10), a, [0.26, 0.42, -0.04], [-0.1, 0, -0.28]).both(cone(0.1, 0.27, 8), c, [0.26, 0.4, 0.05], [-0.1, 0, -0.28]); eyes(n, 0.17, 0.07, 0.31, 0.1); },
    panda(n, [a, , c]) { n.add(blob(0.86, 0.76, 0.74, 0.88), a).both(ball(0.17, 12), c, [0.32, 0.35, -0.04], [0, 0, 0], [1, 1, 0.6]).both(ball(0.15, 10), c, [0.18, 0.05, 0.28], [0, 0, 0.5], [0.9, 1.25, 0.6]).add(blob(0.34, 0.26, 0.2, 0.9), "#ffffff", [0, -0.14, 0.33]).add(ball(0.06, 8), "#1b1b2b", [0, -0.07, 0.44]); eyes(n, 0.17, 0.05, 0.36, 0.075); },
    frosch(n, [a, b, c]) { n.add(blob(0.94, 0.56, 0.74, 0.85), a, [0, -0.06, 0]).add(blob(0.8, 0.24, 0.62, 0.85), b, [0, -0.2, 0.09]).both(ball(0.2, 12), a, [0.24, 0.26, 0.06]).add(ring(0.27, 0.022, 16, 5, PI), c, [0, -0.02, 0.27], [0.5, 0, PI]); eyes(n, 0.24, 0.29, 0.18, 0.145); for (const x of [0.2, -0.16, 0.02]) n.add(ball(0.06, 6), c, [x, 0.17, -0.24], [0, 0, 0], [1.2, 0.5, 1.2]); },
    katze(n, [a, b, c]) { n.add(blob(0.82, 0.7, 0.7, 0.86), a).add(blob(0.4, 0.28, 0.24, 0.9), b, [0, -0.12, 0.28]).add(ball(0.05, 8), c, [0, -0.04, 0.41]).both(cone(0.18, 0.34, 4), a, [0.26, 0.4, -0.02], [0, 0.78, -0.26]).both(cone(0.1, 0.22, 4), c, [0.26, 0.38, 0.05], [0, 0.78, -0.26]); for (const y of [-0.1, -0.17]) n.both(cyl(0.01, 0.01, 0.34, 4), "#ffffff", [0.33, y, 0.3], [0, 0.3, PI / 2 + (y + 0.13) * 2]); for (const z of [0, -0.14, -0.27]) n.add(blob(0.36, 0.05, 0.07, 0.6), "#4c516e", [0, 0.33 + z * 0.25, z]); eyes(n, 0.18, 0.06, 0.3, 0.105); },
    pinguin(n, [a, b, c]) { n.add(blob(0.78, 0.78, 0.72, 0.9), a).both(ball(0.22, 12), b, [0.15, 0.04, 0.19], [0, 0, 0], [1, 1.1, 0.8]).add(blob(0.5, 0.34, 0.4, 0.9), b, [0, -0.16, 0.16]).add(cone(0.12, 0.3, 10), c, [0, -0.06, 0.48], [PI / 2, 0, 0], [1.25, 1, 0.7]); eyes(n, 0.16, 0.08, 0.32, 0.085); n.add(blob(0.08, 0.2, 0.08, 0.6), a, [0, 0.42, -0.04], [-0.5, 0, 0]); },
    hase(n, [a, , c]) { n.add(blob(0.76, 0.68, 0.68, 0.88), a).both(blob(0.2, 0.74, 0.13, 0.8), a, [0.19, 0.64, -0.08], [-0.16, 0, -0.16]).both(blob(0.1, 0.56, 0.07, 0.8), c, [0.19, 0.64, -0.01], [-0.16, 0, -0.16]).both(ball(0.12, 10), "#ffffff", [0.09, -0.14, 0.3]).add(ball(0.05, 8), "#ff7fa8", [0, -0.06, 0.4]).add(box(0.1, 0.1, 0.03), "#ffffff", [0, -0.25, 0.32]); eyes(n, 0.18, 0.08, 0.28, 0.1); },
    loewe(n, [a, b, c]) { for (let i = 0; i < 12; i++) { const w = 2 * PI * i / 12; n.add(blob(0.32, 0.4, 0.34, 0.8, 0.8, 10), i % 2 ? c : "#cf5c22", [Math.sin(w) * 0.37, Math.cos(w) * 0.35 + 0.02, -0.08], [0, 0, -w]); } n.add(blob(0.5, 0.6, 0.4, 0.8), c, [0, 0.02, -0.26]).add(blob(0.72, 0.64, 0.62, 0.88), a, [0, 0, 0.05]).add(blob(0.36, 0.26, 0.22, 0.9), b, [0, -0.13, 0.33]).add(ball(0.065, 8), "#5b2a12", [0, -0.05, 0.45]); eyes(n, 0.16, 0.08, 0.33, 0.09); },
    baer(n, [a, b, c]) { n.add(blob(0.86, 0.74, 0.72, 0.86), a).both(ball(0.16, 12), a, [0.31, 0.33, -0.02], [0, 0, 0], [1, 1, 0.6]).both(ball(0.09, 10), b, [0.31, 0.33, 0.06], [0, 0, 0], [1, 1, 0.6]).add(blob(0.4, 0.3, 0.26, 0.9), b, [0, -0.13, 0.31]).add(ball(0.075, 8), c, [0, -0.05, 0.45], [0, 0, 0], [1.3, 0.9, 1]); eyes(n, 0.18, 0.08, 0.31, 0.085); }
  };
  function driver(id, suit) {
    const f = FUR[id] || FUR.fuchs, head = new Net(), body = new Net(), dark = shade(suit, -0.35), arm = id === "pinguin" ? f[0] : suit, hand = id === "panda" ? f[2] : id === "pinguin" ? f[0] : f[0];
    HEAD[id in HEAD ? id : "fuchs"](head, f);
    body.add(blob(0.62, 0.66, 0.46, 0.75), suit, [0, 0.24, 0], [0.05, 0, 0], 1, dark).add(blob(0.46, 0.2, 0.34, 0.8), "#ffffff", [0, 0.5, 0.02]).add(blob(0.24, 0.24, 0.05, 0.9), "#ffffff", [0, 0.27, 0.23]);
    body.both(blob(0.2, 0.2, 0.5, 0.8), arm, [0.33, 0.3, 0.2], [0.35, -0.42, 0]).both(ball(0.115, 10), hand, [0.2, 0.22, 0.46]).both(blob(0.24, 0.22, 0.56, 0.8), dark, [0.18, -0.02, 0.26]);
    const tail = { fuchs: () => body.add(blob(0.3, 0.3, 0.6, 0.85), f[0], [0.34, 0.2, -0.4], [0.7, 0.3, 0]).add(blob(0.22, 0.22, 0.26, 0.9), f[1], [0.42, 0.46, -0.6]), katze: () => body.add(ring(0.24, 0.05, 12, 6, 3.6), f[0], [0.3, 0.42, -0.34], [0, 0.5, 0]), loewe: () => body.add(ball(0.11, 8), f[2], [0.34, 0.5, -0.42]), hase: () => body.add(ball(0.15, 10), "#ffffff", [0.22, 0.05, -0.32]) }[id]; if (tail) tail();
    return { head, body };
  }

  // the wing one hangs under in the air, in the player's colour
  function glider(c) {
    const pos = [], idx = [], cs = [], a = new T.Color(c), b = new T.Color("#ffffff"), N = 12, M2 = 4;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M2; j++) { const u = i / N * 2 - 1, v = j / M2; pos.push(u * 2.1, 0.55 * (1 - u * u) + 0.1 * Math.sin(v * PI), (v - 0.5) * 1.15 * (1 - 0.35 * u * u) - 0.25 * Math.abs(u)); const w = Math.floor((i + 0.5) / 2) % 2 ? a : b; cs.push(w.r, w.g, w.b); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M2; j++) { const p = i * (M2 + 1) + j; idx.push(p, p + 1, p + M2 + 1, p + 1, p + M2 + 2, p + M2 + 1); }
    const g = geo(pos, null, idx); g.setAttribute("color", new T.Float32BufferAttribute(cs, 3));
    const n = new Net(); for (const x of [0.9, -0.9]) n.add(cyl(0.02, 0.02, 1.35, 5), "#e8ecf5", [x * 0.62, -0.36, 0], [0, 0, x * 0.62]);
    const grp = new T.Group(); grp.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.6 })), n.mesh(cloth)); return grp;
  }

  // ---------- items ----------
  const ITEM = {
    chili(n) { const pts = []; for (let i = 0; i <= 9; i++) { const f = i / 9; pts.push([0, 0]); const r = 0.26 * Math.pow(Math.sin(PI * Math.min(1, 0.32 + f * 0.68)), 0.7) * (1 - f * 0.55); n.add(ball(1, 12), "#ee2b24", [0.55 * f * f, 0.38 - f * 0.98, 0], [0, 0, 0], [r, 0.13, r]); } n.add(cyl(0.05, 0.17, 0.13, 8), "#3fa52f", [0, 0.5, 0]).add(cyl(0.035, 0.045, 0.24, 6), "#3fa52f", [-0.05, 0.63, 0], [0, 0, 0.4]); },
    chili3(n) { for (const [x, r] of [[-0.42, 0.25], [0, 0], [0.42, -0.25]]) { const k = new Net(); ITEM.chili(k); n.put(k.geometry(), null, new T.Matrix4().compose(V(x, x ? -0.06 : 0.12, x ? -0.1 : 0.1), new T.Quaternion().setFromEuler(new T.Euler(0, 0, r)), V(0.72, 0.72, 0.72))); } },
    banane(n) { n.add(ball(0.22, 12), "#ffd92e", [0, 0.42, 0], [0, 0, 0], [0.8, 1.15, 0.8]).add(cyl(0.05, 0.08, 0.2, 6), "#7a5a1c", [0, 0.72, 0]); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; for (let j = 0; j < 4; j++) { const f = j / 3; n.add(blob(0.3 * (1 - f * 0.5), 0.09, 0.3, 0.7), j === 3 ? "#8a6a20" : j % 2 ? "#ffd21a" : "#ffe04a", [Math.sin(a) * (0.16 + f * 0.5), 0.34 - Math.pow(f, 0.7) * 0.3, Math.cos(a) * (0.16 + f * 0.5)], [0.9 - f * 0.8, a, 0], 1, undefined); } } },
    flummi(n) { n.add(ball(0.5, 20), "#ff4fa3").add(ring(0.47, 0.07, 26, 8), "#ffe14a", [0, 0, 0], [PI / 2, 0, 0]).add(ring(0.42, 0.06, 24, 8), "#54e0ff", [0, 0.2, 0], [PI / 2, 0, 0]).add(ring(0.42, 0.06, 24, 8), "#54e0ff", [0, -0.2, 0], [PI / 2, 0, 0]).add(ball(0.12, 8), "#ffffff", [0.2, 0.28, 0.3]); },
    hummel(n) { n.add(blob(0.62, 0.58, 0.86, 0.85), "#ffcf2e", [0, 0, 0]); for (const z of [-0.18, 0.1]) n.add(cyl(0.315, 0.315, 0.13, 16), "#26242c", [0, 0, z], [PI / 2, 0, 0], [1, 1, 0.94]); n.add(ball(0.25, 12), "#26242c", [0, 0.04, 0.42]).both(ball(0.09, 10), "#ffffff", [0.1, 0.12, 0.62]).both(ball(0.05, 8), "#d02020", [0.1, 0.12, 0.69]).add(cone(0.07, 0.24, 8), "#26242c", [0, 0, -0.52], [-PI / 2, 0, 0]).both(cyl(0.014, 0.014, 0.24, 5), "#26242c", [0.08, 0.34, 0.5], [0.4, 0, -0.3]); },
    wolke(n) { for (const [x, y, z, r] of [[0, 0, 0, 0.42], [0.4, -0.08, 0, 0.3], [-0.42, -0.06, 0.02, 0.32], [0.18, 0.2, -0.05, 0.3], [-0.18, 0.22, 0.05, 0.28], [0, -0.1, 0.24, 0.28], [0, -0.1, -0.24, 0.28]]) n.add(ball(r, 12), "#5a6180", [x, y + 0.15, z], [0, 0, 0], 1, "#2e3350"); n.both(ball(0.075, 8), "#ffe14a", [0.14, 0.16, 0.42]); n.add(blob(0.13, 0.34, 0.07, 0.2), "#ffe14a", [0.07, -0.34, 0], [0, 0, -0.5]).add(blob(0.13, 0.34, 0.07, 0.2), "#ffe14a", [0.02, -0.58, 0], [0, 0, -0.5]); },
    disco(n) { const g = new T.IcosahedronGeometry(0.5, 2), cs = ["#ff5fa8", "#ffe14a", "#5fe0ff", "#9dff6a", "#c78bff", "#ffffff"], P = g.attributes.position; for (let i = 0; i < P.count; i += 3) { va.set(0, 0, 0); for (let j = 0; j < 3; j++) va.add(vb.fromBufferAttribute(P, i + j)); va.normalize(); const y = Math.round(va.y * 5), a = Math.round(Math.atan2(va.x, va.z) * 3); const t = geo([0, 1, 2].flatMap((j) => [P.getX(i + j), P.getY(i + j), P.getZ(i + j)]), [va.x, va.y, va.z, va.x, va.y, va.z, va.x, va.y, va.z], [0, 1, 2]); n.put(t, cs[(((y * 7 + a * 3) % 6) + 6) % 6], new T.Matrix4()); } n.add(cyl(0.08, 0.08, 0.14, 8), CHROME, [0, 0.54, 0]); },
    blase(n) { n.add(ball(0.5, 18), "#bfeeff").add(ball(0.12, 8), "#ffffff", [0.2, 0.25, 0.36]); },
    rakete(n) { n.add(turned([[0, 0.8], [0.12, 0.66], [0.25, 0.36], [0.28, 0], [0.22, -0.45], [0, -0.46]], 16), "#f2f5fb").add(turned([[0, 0.82], [0.125, 0.67], [0.22, 0.45]], 16), "#ee3b34").add(ball(0.12, 10), "#48c2ff", [0, 0.18, 0.2]); for (let i = 0; i < 3; i++) { const a = 2 * PI * i / 3 + PI / 6; n.add(blob(0.07, 0.4, 0.3, 0.4), "#ee3b34", [Math.sin(a) * 0.32, -0.38, Math.cos(a) * 0.32], [0, a, 0]); } n.add(cone(0.16, 0.4, 10), "#ffb42e", [0, -0.66, 0], [PI, 0, 0]); },
    schrumpf(n) { n.add(blob(0.24, 0.5, 0.2, 0.4), "#7a42d8", [-0.2, -0.3, 0], [0, 0, 0.25]).add(cyl(0.17, 0.2, 0.62, 14), "#a06bf5", [0.05, 0.1, 0], [0, 0, PI / 2]).add(cone(0.24, 0.24, 14), "#ffe14a", [0.46, 0.1, 0], [0, 0, PI / 2]).add(ball(0.12, 10), "#7dffb0", [0.6, 0.1, 0]); for (const x of [-0.1, 0.06, 0.22]) n.add(ring(0.22, 0.035, 16, 6), "#7dffb0", [x, 0.1, 0], [0, PI / 2, 0]); },
    torte(n) { n.add(cyl(0.5, 0.42, 0.24, 20), "#e8a860", [0, -0.12, 0]).add(cyl(0.47, 0.5, 0.12, 20), "#fff6ea", [0, 0.05, 0]); for (let i = 0; i < 8; i++) { const a = 2 * PI * i / 8; n.add(ball(0.13, 8), "#ffffff", [Math.sin(a) * 0.34, 0.14, Math.cos(a) * 0.34]); } n.add(blob(0.34, 0.24, 0.34, 0.9), "#ffffff", [0, 0.2, 0]).add(ball(0.12, 10), "#e8203a", [0, 0.38, 0]); }
  };
  const itemGeo = (id) => once("item" + id, () => { const n = new Net(); (ITEM[id] || ITEM.banane)(n); return n.geometry(); });
  function item(id) { const m = new T.Mesh(itemGeo(id), id === "banane" ? cloth : paint); return m; }

  // ---------- what moves on the road ----------
  const LOOK = {
    crab() { const n = new Net(); n.add(blob(1.7, 0.8, 1.15, 0.8), "#f2542d", [0, 0.75, 0], undefined, 1, "#b8321a").both(cyl(0.05, 0.06, 0.4, 6), "#f2542d", [0.3, 1.2, 0.3]).both(ball(0.17, 10), "#ffffff", [0.3, 1.45, 0.32]).both(ball(0.1, 8), "#1b1b2b", [0.3, 1.46, 0.43]); n.both(blob(0.3, 0.3, 0.6, 0.8), "#f2542d", [1.02, 0.85, 0.5], [0, 0.4, 0]).both(ball(0.36, 12), "#ff6f42", [1.12, 1.05, 0.98], [0, 0, 0], [0.8, 1, 1.1]).both(cone(0.16, 0.4, 8), "#ffe9d6", [1.12, 1.3, 1.25], [0.9, 0, 0]); for (const z of [-0.35, 0, 0.35]) n.both(blob(0.62, 0.12, 0.12, 0.6), "#c93d1e", [0.98, 0.38, z], [0, 0, -0.75]); return n.mesh(paint); },
    bumper() { const n = new Net(), c = "#3f7bff"; n.add(blob(2.1, 0.46, 2.5, 0.55), "#20222b", [0, 0.36, 0]).add(blob(1.75, 0.62, 2.1, 0.6), c, [0, 0.66, 0], undefined, 1, "#2447b8").add(blob(1.0, 0.7, 0.3, 0.5), "#20222b", [0, 1.0, -0.55]).add(cyl(0.035, 0.035, 2.4, 6), CHROME, [0, 2.0, -0.85]).add(ball(0.13, 8), "#ffe14a", [0, 3.2, -0.85]).both(ball(0.16, 10), "#fff6cf", [0.55, 0.78, 1.0]).add(blob(1.1, 0.1, 0.9, 0.5), "#ffe14a", [0, 0.96, 0.6]); return n.mesh(paint); },
    hammer() { const g = new T.Group(), n = new Net(); n.add(cyl(0.16, 0.16, 11, 8), "#e8ecf5", [0, -5.5, 0]).add(cyl(1.5, 1.5, 2.6, 22), "#e8384f", [0, -11.3, 0], [0, 0, PI / 2]); for (const s of [1, -1]) n.add(cyl(1.6, 1.6, 0.4, 22), "#ffd23f", [1.35 * s, -11.3, 0], [0, 0, PI / 2]); for (let i = 0; i < 9; i++) n.add(cyl(0.18, 0.18, 0.5, 8), i % 2 ? "#ffd23f" : "#ffffff", [0, -1 - i, 0]); g.add(n.mesh(paint)); return g; },
    snow() { const n = new Net(); n.add(new T.IcosahedronGeometry(1.75, 2), "#f4faff", [0, 0, 0], undefined, 1, "#a9c9ea"); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - 2 * (i + 0.5) / 14, r = Math.sqrt(1 - y * y); n.add(ball(0.5, 7), i % 2 ? "#ffffff" : "#d5e8fa", [Math.cos(a) * r * 1.45, y * 1.45, Math.sin(a) * r * 1.45]); } return n.mesh(cloth); },
    rock() { const n = new Net(), g = new T.IcosahedronGeometry(1.7, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { va.fromBufferAttribute(P, i); const f = 1 + 0.16 * Math.sin(va.x * 3.1 + va.y * 5.3) + 0.1 * Math.sin(va.z * 6.1); P.setXYZ(i, va.x * f, va.y * f, va.z * f); } g.computeVertexNormals(); n.add(g, "#8d7ba8"); for (let i = 0; i < 6; i++) { const a = i * 2.4, y = 1 - 2 * (i + 0.5) / 6, r = Math.sqrt(1 - y * y); n.add(ring(0.32, 0.1, 10, 5), "#5d4c78", [Math.cos(a) * r * 1.62, y * 1.62, Math.sin(a) * r * 1.62], [Math.asin(-y), Math.atan2(Math.cos(a), Math.sin(a)), 0]); } return n.mesh(cloth); },
    penguin() { const n = new Net(); n.add(blob(1.15, 1.7, 1.0, 0.85), "#23345c", [0, 0.95, 0]).add(blob(0.85, 1.3, 0.5, 0.85), "#fbfdff", [0, 0.85, 0.32]).both(ball(0.13, 8), "#ffffff", [0.2, 1.5, 0.46]).both(ball(0.07, 8), "#1b1b2b", [0.2, 1.5, 0.57]).add(cone(0.13, 0.36, 8), "#ffa726", [0, 1.34, 0.66], [PI / 2, 0, 0]).both(blob(0.16, 0.9, 0.42, 0.7), "#1a2747", [0.64, 0.95, 0], [0, 0, 0.35]).both(blob(0.4, 0.14, 0.6, 0.7), "#ffa726", [0.27, 0.08, 0.2]).add(ring(0.42, 0.12, 14, 8), "#e8384f", [0, 1.2, 0.03], [PI / 2, 0, 0]).add(blob(0.24, 0.5, 0.1, 0.6), "#e8384f", [0.26, 0.95, 0.5], [0.1, 0, 0.15]); return n.mesh(cloth); },
    icicle() { const n = new Net(); n.add(cone(1.5, 5.5, 9), "#aee3ff", [0, 2.75, 0], [PI, 0, 0], 1, "#e9fbff").add(cone(0.8, 3.2, 7), "#8fd2f7", [0.95, 4, 0.3], [PI, 0, 0]).add(cone(0.7, 2.8, 7), "#c9efff", [-0.9, 4.2, -0.4], [PI, 0, 0]); return n.mesh(paint); },
    star() { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.95 : 2.1; s[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); } const g = new T.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.22, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -0.55); const n = new Net(); n.add(g, "#ffc93d", [0, 2, 0]).both(ball(0.24, 10), "#1b1b2b", [0.42, 2.3, 0.85], [0, 0, 0], [0.8, 1.4, 0.6]); return n.mesh(paint); },
    ufo() { const n = new Net(); n.add(turned([[0, -0.35], [0.9, -0.3], [1.8, 0], [1.9, 0.12], [1.5, 0.3], [0.8, 0.45], [0, 0.5]], 24), "#b9c4dd", [0, 1.1, 0]).add(ball(0.78, 16), "#7dffc4", [0, 1.5, 0], [0, 0, 0], [1, 0.85, 1]); for (let i = 0; i < 8; i++) { const a = 2 * PI * i / 8; n.add(ball(0.17, 8), i % 2 ? "#ff5fa8" : "#ffe14a", [Math.sin(a) * 1.6, 1.12, Math.cos(a) * 1.6]); } return n.mesh(paint); }
  };
  const hazard = (look) => { const m = (LOOK[look] || LOOK.rock)(); m.userData.look = look; return m; };

  return { Net, blob, ball, cyl, cone, ring, box, turned, geo, shade, paint, cloth, gold, glow, KARTS, FUR, wheel, driver, glider, item, itemGeo, hazard };
};
