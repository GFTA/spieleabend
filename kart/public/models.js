// Everything one can touch: karts, drivers, items, things that move on the road. All built from a few soft shapes, no files.
// A model looks along +z, +y is up, its left is +x. Colours are baked into the corners of the net, so a whole model is one or two draw calls.
window.KartModels = function (T, detail) { // detail < 1: fewer corners (phones)
  "use strict";
  detail = detail || 1;
  const V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI;

  const less = (s) => (s > 7 ? Math.max(7, Math.round(s * detail)) : s);
  // what things are made of: metal, roughness, glow
  const SURF = { cloth: [0, 0.86, 0], fur: [0, 0.96, 0], skin: [0, 0.62, 0], plastic: [0, 0.38, 0], gloss: [0, 0.14, 0], rubber: [0, 0.9, 0], metal: [1, 0.3, 0], chrome: [1, 0.08, 0], gold: [1, 0.24, 0.12], glow: [0, 0.5, 2.6], soft: [0, 0.6, 0.55], eye: [0, 0.06, 0] };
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
  // a skin over ribs along z: [z, width, height, middle height, squareness (1 round .. 0.3 boxy)], smooth in between
  function loft(ribs, seg = 20, steps = 5) {
    const R = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), n = less(seg), st = detail < 1 ? Math.max(2, Math.round(steps * 0.5)) : steps, pos = [], idx = [], p = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < ribs.length - 1; i++) { const q = [ribs[Math.max(0, i - 1)], ribs[i], ribs[i + 1], ribs[Math.min(ribs.length - 1, i + 2)]]; for (let j = 0; j < st; j++) R.push([0, 1, 2, 3, 4].map((k) => cr(q[0][k], q[1][k], q[2][k], q[3][k], j / st))); } R.push(ribs[ribs.length - 1]);
    for (const [z, w, h, y, e] of R) for (let i = 0; i <= n; i++) { const a = 2 * PI * i / n; pos.push(w / 2 * p(Math.cos(a), e), y + h / 2 * p(Math.sin(a), e), z); }
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    for (const [i, f] of [[0, 1], [R.length - 1, 0]]) { const m = pos.length / 3; pos.push(0, R[i][3], R[i][0]); for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; if (f) idx.push(m, a + 1, a); else idx.push(m, a, a + 1); } }
    const g = geo(pos, null, idx), N = g.attributes.normal; for (let i = 0; i < R.length; i++) { const a = i * (n + 1), b = a + n; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const k of [a, b]) N.setXYZ(k, x / l, y / l, z / l); } return g;
  }
  const turned = (pts, s = 14) => pts[0][1] > pts[pts.length - 1][1] ? turned(pts.slice().reverse(), s) : once( // a lathe wants its line from below to above
   "l" + pts.join() + s, () => new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), less(s)));

  // collects parts and makes one net of them
  const col = new T.Color(), col2 = new T.Color(), m4 = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), va = V(), vb = V(), n3 = new T.Matrix3();
  class Net {
    constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.m = []; this.s = SURF.cloth; }
    // what the parts added from now on are made of: a name from SURF or [metal, rough, glow]
    as(k) { this.s = Array.isArray(k) ? k : SURF[k] || SURF.cloth; return this; }
    // at [x, y, z], rot [x, y, z], size number or [x, y, z]; c2: colour at the bottom of the part
    add(g, c, at = [0, 0, 0], rot, size, c2) {
      const s = size === undefined ? [1, 1, 1] : typeof size === "number" ? [size, size, size] : size;
      m4.compose(va.set(at[0], at[1], at[2]), q4.setFromEuler(rot ? e3.set(rot[0], rot[1], rot[2]) : e3.set(0, 0, 0)), vb.set(s[0], s[1], s[2]));
      return this.put(g, c, m4, c2);
    }
    put(g, c, m, c2) {
      const P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3; n3.getNormalMatrix(m); const C = c === null ? g.attributes.color : null, F = c === null ? g.attributes.surf : null; if (!C) col.set(c); // c null: the net keeps its own colours
      const flip = m.determinant() < 0, K = g.userData.tone; // tone: light and dark that belongs to the shape
      let lo = 0, hi = 1; if (c2 !== undefined) { col2.set(c2); g.computeBoundingBox(); lo = g.boundingBox.min.y; hi = g.boundingBox.max.y; }
      for (let i = 0; i < P.count; i++) {
        va.fromBufferAttribute(P, i); const f = c2 === undefined ? 1 : (va.y - lo) / (hi - lo || 1);
        va.applyMatrix4(m); this.p.push(va.x, va.y, va.z); va.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); this.n.push(va.x, va.y, va.z); if (F) this.m.push(F.getX(i), F.getY(i), F.getZ(i)); else this.m.push(this.s[0], this.s[1], this.s[2]);
        if (C) this.c.push(C.getX(i), C.getY(i), C.getZ(i)); else if (c2 === undefined) this.c.push(col.r, col.g, col.b); else this.c.push(col2.r + (col.r - col2.r) * f, col2.g + (col.g - col2.g) * f, col2.b + (col.b - col2.b) * f);
        if (K) { const j = this.c.length; this.c[j - 3] *= K[i]; this.c[j - 2] *= K[i]; this.c[j - 1] *= K[i]; }
      }
      const I = g.index; const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const a = b + (I ? I.getX(i) : i), d = b + (I ? I.getX(i + 1) : i + 1), e = b + (I ? I.getX(i + 2) : i + 2); if (flip) this.i.push(a, e, d); else this.i.push(a, d, e); }
      return this;
    }
    both(g, c, at, rot = [0, 0, 0], size, c2) { this.add(g, c, at, rot, size, c2); return this.add(g, c, [-at[0], at[1], at[2]], [rot[0], -rot[1], -rot[2]], size, c2); }
    get empty() { return !this.i.length; }
    geometry() { const g = geo(this.p, this.n, this.i); g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); g.setAttribute("surf", new T.Float32BufferAttribute(this.m, 3)); return g; }
    mesh(mat) { return new T.Mesh(this.geometry(), mat); }
  }

  // ---------- materials ----------
  // One material for nearly everything: colour, metal, roughness and glow come from the corners of the net (attribute surf), so a figure is one draw call
  // light as on a toy: it wraps around the shape a little, and the edge catches the sky
  const soft = (h) => { h.fragmentShader = h.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
    { float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
    #if NUM_DIR_LIGHTS > 0
      float sd = dot(normal, directionalLights[0].direction); reflectedLight.indirectDiffuse += RECIPROCAL_PI * diffuseColor.rgb * directionalLights[0].color * (max(0., sd * .5 + .5) - max(0., sd)) * .42;
    #endif
    #if NUM_HEMI_LIGHTS > 0
      reflectedLight.indirectDiffuse += (diffuseColor.rgb * .7 + .06) * hemisphereLights[0].skyColor * rim * (.55 + .45 * dot(normal, hemisphereLights[0].direction)) * .55;
    #endif
    }`); };
  function surfed(mat, more) {
    mat.onBeforeCompile = (h) => {
      h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 surf; varying vec3 vSurf;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = surf;");
      h.fragmentShader = h.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSurf;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.y;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.x;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * max(0., vSurf.z);");
      soft(h); if (more) more(h);
    };
    mat.customProgramCacheKey = () => "surf" + (more ? more.key || "x" : ""); return mat;
  }
  const cloth = surfed(new T.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1 }));
  // car paint: a clear coat over the colour, and what is painted on it: stripes, dots and a round field with a star. The pattern is the third number of
  // surf (negative, hulls do not glow): -1 flitzer, -2 brummer, -3 floh, -4 pfeil, -5 kugel, -6 stampfer. All of it is worked out in the picture, so it is sharp from everywhere
  const paint = surfed(new T.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.95 }), Object.assign((h) => {
    h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOb, vOn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOb = position; vOn = normal;");
    h.fragmentShader = h.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vOb, vOn; float inn(float d){ return 1. - smoothstep(0., fwidth(d) * 1.4 + 1e-5, d); }
      float star5(vec2 p, float r){ float a = atan(p.x, p.y), k = 6.28318 / 5.; a = mod(a + k * .5, k) - k * .5; vec2 q = length(p) * vec2(cos(a), abs(sin(a))); vec2 t = vec2(cos(k * .5), sin(k * .5)) * r * .5, e = t - vec2(r, 0.); vec2 n = normalize(vec2(-e.y, e.x)); return dot(q - vec2(r, 0.), n) * (n.x < 0. ? -1. : 1.); }
      vec3 badge(vec3 c, vec2 q, float r, vec3 ink){ float l = length(q); c = mix(c, ink, inn(l - r)); c = mix(c, vec3(.96), inn(l - r * .86)); return mix(c, ink, inn(star5(q, r * .7))); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 ink = diffuseColor.rgb, c = ink; float x = abs(vOb.x), top = step(.2, vOn.y); vec2 sd = vec2(vOb.z * (vOb.x > 0. ? -1. : 1.), vOb.y);
        if (vSurf.z < -5.5) { float f = .5 + .5 * abs(sin(vOb.y * 7. + x * 6.)) * .8; c = mix(c, vec3(1., .66, .08), inn(f - vOb.z)); c = mix(c, vec3(1., .93, .5), inn(f + .42 - vOb.z)); if (x > .5) c = badge(c, sd - vec2(vOb.x > 0. ? .42 : -.42, 1.), .15, ink); }
        else if (vSurf.z < -4.5) { c = mix(c, vec3(.97), inn(vOb.y - .47 - .035 * sin(vOb.z * 7.))); if (vOb.z > .2 && top > .5 && x < .5) c = badge(c, vec2(vOb.x, vOb.z - .66), .2, ink); }
        else if (vSurf.z < -3.5) { float v = abs(fract((vOb.z + x * 1.1) * .62 + .1) - .5); c = mix(c, vec3(.97), inn(v - .07) * step(x, .5)); c = mix(c, ink * .4, inn(vOb.y - .27)); if (x > .72) c = badge(c, sd - vec2(vOb.x > 0. ? .82 : -.82, .55), .13, ink); }
        else if (vSurf.z < -2.5) { for (int i = 0; i < 5; i++) { float f = float(i); vec2 o1 = i == 0 ? vec2(.32, .12) : i == 1 ? vec2(.38, -.32) : i == 2 ? vec2(.17, -.72) : i == 3 ? vec2(.45, .5) : vec2(0., .62); float r = i == 4 ? .13 : i == 2 ? .1 : .105; c = mix(c, vec3(.96), inn(length(vec2(x, vOb.z) - o1) - r) * step(.05, vOn.y)); } if (x > .5) c = badge(c, sd - vec2(0., .5), .145, ink * .55); c = mix(c, vec3(.96), inn(vOb.y - .36) * step(x, .56)); }
        else if (vSurf.z < -1.5) { c = mix(c, vec3(.96), inn(x - .19)); c = mix(c, vec3(.96), inn(abs(x - .265) - .018)); if (vOb.z > .5 && top > .5) c = badge(c, vec2(vOb.x, vOb.z - .84), .23, ink); if (x < .62) c = mix(c, ink * .42, inn(vOb.y - .5) * step(vOb.z, .9)); }
        else if (vSurf.z < -.5) { float w = mix(.1, .05, smoothstep(.4, 1.5, vOb.z)); c = mix(c, vec3(.96), inn(x - w * 1.5)); c = mix(c, vec3(.96), inn(abs(x - w * 2.4) - w * .22)); if (vOb.z < -.6 && vOb.y > 1.) c = ink; if (x > .66 && vOb.y < .7) c = badge(c, sd - vec2(vOb.x > 0. ? .2 : -.2, .37), .15, ink); if (x > .4) c = mix(c, ink * .42, inn(vOb.y - .27)); }
        diffuseColor.rgb = c; }`);
  }, { key: "paint" }));
  const gold = new T.MeshStandardMaterial({ color: 0xffb21e, roughness: 0.22, metalness: 0.9, envMapIntensity: 1.6, emissive: 0xff8a00, emissiveIntensity: 0.32 });
  const glow = new T.MeshBasicMaterial({ vertexColors: true });

  const shade = (c, f) => { const x = new T.Color(c); if (f < 0) x.multiplyScalar(1 + f); else x.lerp(new T.Color("#ffffff"), f); return "#" + x.getHexString(); };
  const RUBBER = "#1b1c21", CHROME = "#c9d1dc";

  // ---------- karts ----------
  // hull: what is painted (its own material), net: all the rest. wheels: [half track, height of the axle, z, radius, width] front and back; seat: where the
  // driver sits; pipes: where the fire comes out; lights: where the lamps are
  const tube = (n, a, b, r, c) => { va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = va.length(); q4.setFromUnitVectors(vb.set(0, 1, 0), va.normalize()); n.put(cyl(1, 1, 1, 8), c, m4.compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q4, V(r, l, r))); };
  function spring(n, a, b, r, c) { n.as("metal"); tube(n, a, b, r * 0.4, "#d5dce6"); n.as("plastic"); va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), va.clone()), k = detail < 1 ? 3 : 5; for (let i = 0; i < k; i++) { const f = (i + 0.7) / (k + 0.4); n.put(ring(1, 0.26, 12, 6), c, new T.Matrix4().compose(V(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f), q, V(r, r, r))); } }
  function cockpit(n, y, z = 0) { // seat, steering wheel, belts
    n.as("cloth").add(loft([[-0.32, 0.62, 0.16, 0, 0.5], [0, 0.72, 0.2, -0.01, 0.5], [0.34, 0.66, 0.14, 0.03, 0.6]], 16), "#23262f", [0, 0.56 + y, -0.16 + z]).add(blob(0.74, 0.86, 0.2, 0.45, 0.6, 16), "#23262f", [0, 0.92 + y, -0.5 + z], [-0.17, 0, 0]).add(blob(0.36, 0.2, 0.17, 0.5), "#191b22", [0, 1.36 + y, -0.58 + z], [-0.17, 0, 0]);
    n.both(blob(0.13, 0.6, 0.2, 0.6), "#31353f", [0.33, 0.92 + y, -0.42 + z], [-0.17, 0, 0]);
    n.as("rubber").add(ring(0.2, 0.032, 24, 8), "#17181d", [0, y + 0.92, 0.24 + z], [-0.95, 0, 0]).as("metal").add(cyl(0.06, 0.06, 0.05, 12), "#c9d1dc", [0, y + 0.92, 0.24 + z], [0.62, 0, 0]); tube(n, [0, y + 0.9, 0.26 + z], [0, y + 0.62, 0.62 + z], 0.025, "#8f98a8");
  }
  const lamp = (n, x, y, z, r) => n.as("chrome").both(cyl(r * 1.18, r * 0.9, 0.1, 18), "#e9eef6", [x, y, z - 0.03], [PI / 2, 0, 0]).as([0, 0.2, 1.0]).both(ball(r, 14), "#fff3cf", [x, y, z], [0, 0, 0], [1, 1, 0.45]);
  const tail = (n, x, y, z, w) => n.as([0, 0.25, 1.15]).both(blob(w, 0.09, 0.05, 0.4), "#ff2b2b", [x, y, z]);
  const KARTS = {
    flitzer(c) {
      const h = new Net().as([0, 0.34, -1]), n = new Net(), d = shade(c, -0.42), l = shade(c, 0.35);
      h.add(loft([[-1.12, 0.62, 0.3, 0.42, 0.55], [-0.72, 0.94, 0.44, 0.42, 0.5], [-0.1, 1.0, 0.36, 0.38, 0.45], [0.5, 0.8, 0.36, 0.4, 0.55], [1.02, 0.5, 0.27, 0.38, 0.7], [1.52, 0.24, 0.14, 0.33, 0.85]], 26, 6), c);
      h.both(loft([[-0.72, 0.18, 0.18, 0.36, 0.6], [-0.44, 0.36, 0.34, 0.37, 0.5], [0.02, 0.38, 0.32, 0.35, 0.5], [0.42, 0.24, 0.2, 0.31, 0.65]], 18), c, [0.58, 0, 0]);
      h.add(loft([[-0.17, 1.42, 0.03, 0, 0.5], [0, 1.46, 0.08, 0.01, 0.6], [0.17, 1.4, 0.03, -0.01, 0.6]], 16), d, [0, 0.21, 1.42]).both(blob(0.05, 0.24, 0.44, 0.45), l, [0.73, 0.29, 1.4]);                        // front wing
      h.add(loft([[-0.2, 1.4, 0.03, 0.05, 0.5], [0, 1.44, 0.075, 0.02, 0.6], [0.22, 1.42, 0.03, -0.05, 0.6]], 16), c, [0, 1.24, -1.12]).add(blob(1.36, 0.05, 0.16, 0.4), l, [0, 1.12, -1.2]).both(blob(0.05, 0.34, 0.56, 0.4), d, [0.73, 1.16, -1.12]); // rear wing
      h.both(cyl(0.17, 0.17, 0.03, 26), c, [0.785, 0.37, -0.2], [0, 0, PI / 2]); for (const s of [1, -1]) { spring(n, [s * 0.3, 0.6, 0.72], [s * 0.52, 0.36, 0.84], 0.055, "#ffd23f"); spring(n, [s * 0.3, 0.72, -0.62], [s * 0.54, 0.42, -0.74], 0.065, "#ffd23f"); tube(n.as("plastic"), [s * 0.5, 0.3, 1.0], [s * 0.3, 0.3, 1.32], 0.03, "#f4f6fb"); }
      n.as("plastic").add(blob(0.72, 0.5, 0.56, 0.45, 0.5, 18), "#23262f", [0, 0.66, -0.82]).add(blob(0.94, 0.07, 1.9, 0.4), "#17181d", [0, 0.2, 0]); for (let i = 0; i < 5; i++) n.as("metal").add(box(0.6, 0.035, 0.05), "#aeb7c4", [0, 0.92, -1.0 + i * 0.09]);
      n.as("metal").both(blob(0.05, 0.5, 0.13, 0.5), "#9aa3b2", [0.4, 0.96, -1.06], [-0.12, 0, 0]); for (const s of [1, -1]) { n.as("metal"); for (const z of [0.7, 0.98]) for (const y of [0.3, 0.42]) tube(n, [s * 0.24, y, 0.86], [s * 0.62, 0.33, z], 0.018, "#b9c2cf"); tube(n, [s * 0.3, 0.4, -0.78], [s * 0.66, 0.38, -0.78], 0.05, "#8f98a8"); n.as("chrome").add(cyl(0.085, 0.07, 0.42, 16), "#d5dce6", [s * 0.23, 0.62, -1.12], [PI / 2 - 0.12, 0, 0]).as("rubber").add(cyl(0.06, 0.06, 0.43, 12), "#0c0d10", [s * 0.23, 0.62, -1.125], [PI / 2 - 0.12, 0, 0]); n.as("plastic"); tube(n, [s * 0.42, 0.62, 0.42], [s * 0.62, 0.8, 0.42], 0.016, "#23262f"); n.as("chrome").add(blob(0.17, 0.1, 0.06, 0.6), "#dfe6ef", [s * 0.66, 0.82, 0.42]); }
      lamp(n, 0.2, 0.43, 1.22, 0.075); tail(n, 0.3, 0.42, -1.14, 0.22); cockpit(n, 0);
      return { hull: h, net: n, wheels: [[0.69, 0.33, 0.86, 0.33, 0.31], [0.72, 0.39, -0.78, 0.39, 0.42]], seat: [0, 0.54, -0.16], pipes: [[0.23, 0.64, -1.34], [-0.23, 0.64, -1.34]], rim: "#ffc62e" };
    },
    brummer(c) {
      const h = new Net().as([0, 0.34, -2]), n = new Net(), d = shade(c, -0.42), l = shade(c, 0.3);
      h.add(loft([[-1.08, 1.02, 0.36, 0.62, 0.4], [-0.7, 1.18, 0.46, 0.6, 0.38], [0.1, 1.18, 0.42, 0.56, 0.36], [0.5, 1.12, 0.6, 0.66, 0.42], [1.06, 0.98, 0.56, 0.66, 0.45], [1.24, 0.82, 0.38, 0.62, 0.5]], 26, 6), c);
      for (const [x, z, w, e] of [[0.74, 0.78, 0.5, 0.94], [0.76, -0.74, 0.54, 1.02]]) { const p = []; for (let i = 0; i <= 12; i++) { const a = 0.32 + i / 12 * (PI - 0.64); p.push([Math.cos(a) * e * 0.62, Math.sin(a) * e * 0.62]); } for (let i = 0; i < 12; i++) h.both(blob(w, 0.075, 0.2, 0.35), i % 11 ? c : d, [x, 0.46 + (p[i][1] + p[i + 1][1]) / 2, z + (p[i][0] + p[i + 1][0]) / 2], [Math.atan2(p[i + 1][1] - p[i][1], -(p[i + 1][0] - p[i][0])) , 0, 0]); } // mudguards
      h.add(blob(0.5, 0.1, 0.56, 0.4), l, [0, 0.98, 0.82]); for (const s of [1, -1]) { spring(n, [s * 0.44, 0.9, 0.62], [s * 0.6, 0.5, 0.76], 0.08, "#ffd23f"); spring(n, [s * 0.46, 0.98, -0.6], [s * 0.62, 0.55, -0.72], 0.085, "#ffd23f"); }
      n.as("plastic").add(blob(1.02, 0.12, 2.1, 0.35), "#17181d", [0, 0.36, 0]).add(blob(0.98, 0.42, 0.42, 0.4), "#23262f", [0, 0.88, -0.98]); for (let i = 0; i < 6; i++) n.as("chrome").add(blob(0.075, 0.3, 0.05, 0.4), "#dfe6ef", [-0.3 + i * 0.12, 0.66, 1.2]);
      n.as("chrome").add(cyl(0.075, 0.075, 1.4, 14), "#e4e9f1", [0, 0.44, 1.3], [0, 0, PI / 2]); for (const s of [1, -1]) { tube(n, [s * 0.42, 0.44, 1.3], [s * 0.42, 0.5, 1.05], 0.05, "#b9c2cf"); n.add(ball(0.09, 10), "#e4e9f1", [s * 0.7, 0.44, 1.3]); tube(n, [s * 0.5, 0.74, -0.52], [s * 0.46, 1.74, -0.62], 0.05, "#dfe6ef"); tube(n, [s * 0.46, 1.74, -0.62], [s * 0.42, 1.0, -1.08], 0.04, "#dfe6ef"); n.as("chrome").add(cyl(0.1, 0.1, 0.8, 16), "#cfd7e2", [s * 0.52, 1.18, -1.04]).as("rubber").add(cyl(0.075, 0.075, 0.81, 12), "#0c0d10", [s * 0.52, 1.185, -1.04]).as("chrome"); for (let i = 0; i < 4; i++) n.add(cyl(0.108, 0.108, 0.03, 16), "#8f98a8", [s * 0.52, 0.95 + i * 0.12, -1.04]); }
      tube(n, [0.46, 1.74, -0.62], [-0.46, 1.74, -0.62], 0.05, "#dfe6ef"); for (const x of [-0.27, -0.09, 0.09, 0.27]) n.as("plastic").add(cyl(0.075, 0.06, 0.09, 14), "#23262f", [x, 1.84, -0.6], [PI / 2, 0, 0]).as([0, 0.2, 1.0]).add(ball(0.062, 10), "#fff3cf", [x, 1.84, -0.555], undefined, [1, 1, 0.4]);
      lamp(n, 0.34, 0.76, 1.19, 0.13); tail(n, 0.36, 0.66, -1.1, 0.24); cockpit(n, 0.17, 0);
      return { hull: h, net: n, wheels: [[0.77, 0.47, 0.78, 0.47, 0.45], [0.8, 0.51, -0.74, 0.51, 0.5]], seat: [0, 0.72, -0.16], pipes: [[0.52, 1.6, -1.04], [-0.52, 1.6, -1.04]], up: true, rim: "#ff5a3c" };
    },
    floh(c) {
      const h = new Net().as([0, 0.34, -3]), n = new Net(), d = shade(c, -0.35), l = shade(c, 0.45);
      h.add(loft([[-0.94, 0.5, 0.36, 0.5, 0.85], [-0.62, 0.98, 0.56, 0.5, 0.8], [0, 1.12, 0.46, 0.44, 0.75], [0.5, 1.02, 0.56, 0.5, 0.85], [0.92, 0.72, 0.44, 0.48, 0.95], [1.1, 0.3, 0.2, 0.46, 1]], 28, 6), c).add(loft([[0.3, 0.3, 0.05, 0.74, 0.9], [0.62, 0.5, 0.13, 0.73, 0.9], [0.98, 0.26, 0.06, 0.6, 0.9]], 16), l);
      h.both(loft([[-0.5, 0.12, 0.12, 0.3, 0.8], [0, 0.22, 0.2, 0.3, 0.7], [0.46, 0.12, 0.12, 0.3, 0.8]], 14), l, [0.58, 0, 0]); for (const z of [0.64, -0.6]) h.both(blob(0.34, 0.14, 0.66, 0.8), d, [0.6, z > 0 ? 0.64 : 0.7, z]);
      h.both(cyl(0.15, 0.15, 0.02, 24), c, [0.565, 0.5, 0], [0, 0, PI / 2]); for (const s of [1, -1]) spring(n, [s * 0.36, 0.56, 0.56], [s * 0.5, 0.33, 0.64], 0.05, "#ffd23f");
      n.as("gloss").both(ball(0.19, 18), "#ffffff", [0.3, 0.68, 0.84]).as("eye").both(ball(0.115, 14), "#16203a", [0.315, 0.695, 0.955]).as([0, 0.2, 1.4]).both(ball(0.035, 8), "#ffffff", [0.35, 0.745, 1.045]);
      n.as("rubber").add(ring(0.25, 0.03, 20, 8, PI), "#1b1b2b", [0, 0.5, 0.99], [0.3, 0, PI]).as("plastic").add(blob(0.9, 0.08, 1.5, 0.6), "#17181d", [0, 0.24, 0]).as("chrome").add(cyl(0.018, 0.018, 0.74, 8), "#dfe6ef", [0.4, 1.08, -0.74], [-0.2, 0, 0]).as([0, 0.3, 0.9]).add(ball(0.085, 14), "#ffd23f", [0.4, 1.46, -0.815]);
      for (const s of [1, -1]) n.as("chrome").add(cyl(0.075, 0.06, 0.34, 16), "#d5dce6", [s * 0.2, 0.42, -0.98], [PI / 2 - 0.1, 0, 0]).as("rubber").add(cyl(0.052, 0.052, 0.35, 12), "#0c0d10", [s * 0.2, 0.42, -0.985], [PI / 2 - 0.1, 0, 0]);
      tail(n, 0.32, 0.56, -0.86, 0.16); cockpit(n, -0.02, 0);
      return { hull: h, net: n, wheels: [[0.61, 0.3, 0.64, 0.3, 0.3], [0.63, 0.33, -0.6, 0.33, 0.34]], seat: [0, 0.52, -0.14], pipes: [[0.2, 0.44, -1.18], [-0.2, 0.44, -1.18]], rim: "#3fd0ff" };
    },
    pfeil(c) { // a wedge with covered wheels and a tall fin
      const h = new Net().as([0, 0.3, -4]), n = new Net(), d = shade(c, -0.42), l = shade(c, 0.35);
      h.add(loft([[-1.32, 0.5, 0.3, 0.5, 0.6], [-0.9, 1.0, 0.46, 0.46, 0.5], [-0.2, 1.06, 0.36, 0.38, 0.45], [0.5, 0.94, 0.32, 0.36, 0.5], [1.12, 0.7, 0.22, 0.3, 0.6], [1.66, 0.34, 0.1, 0.24, 0.8]], 26, 6), c);
      h.both(loft([[0.34, 0.26, 0.1, 0.42, 0.8], [0.62, 0.42, 0.38, 0.46, 0.72], [0.98, 0.44, 0.42, 0.45, 0.72], [1.4, 0.3, 0.14, 0.33, 0.8]], 18), c, [0.67, 0, 0]).both(loft([[-1.42, 0.24, 0.16, 0.56, 0.8], [-1.05, 0.48, 0.56, 0.55, 0.72], [-0.68, 0.48, 0.54, 0.54, 0.72], [-0.24, 0.3, 0.16, 0.42, 0.8]], 18), c, [0.69, 0, 0]);
      h.add(blob(0.09, 0.95, 0.95, 0.4, 0.4, 16), d, [0, 1.1, -1.06], [-0.5, 0, 0]).both(blob(0.06, 0.42, 0.5, 0.4), d, [0.71, 0.92, -1.2], [-0.5, 0, 0.12]).add(loft([[-0.16, 1.5, 0.03, 0, 0.5], [0, 1.54, 0.07, 0, 0.6], [0.16, 1.44, 0.03, 0, 0.6]], 16), d, [0, 0.16, 1.5]);
      n.as([0.2, 0.05, 0]).add(loft([[-0.12, 0.92, 0.05, 0.32, 0.6], [0.06, 0.88, 0.2, 0.2, 0.55], [0.3, 0.72, 0.1, 0.06, 0.6]], 18), "#22304a", [0, 0.58, 0.52]).as("plastic").add(blob(1.0, 0.08, 2.3, 0.4), "#17181d", [0, 0.2, 0]).add(blob(0.72, 0.34, 0.5, 0.45), "#23262f", [0, 0.72, -0.78]);
      n.as("chrome").add(cyl(0.2, 0.26, 0.5, 22), "#d5dce6", [0, 0.62, -1.32], [PI / 2, 0, 0]).as([0, 0.4, 1.4]).add(cyl(0.17, 0.17, 0.52, 18), "#ff8a2e", [0, 0.62, -1.325], [PI / 2, 0, 0]); for (const s of [1, -1]) { n.as("chrome").add(cyl(0.05, 0.05, 0.6, 10), "#d5dce6", [s * 0.46, 0.34, -0.1], [PI / 2, 0, 0]); n.as([0, 0.2, 1.1]).add(blob(0.24, 0.07, 0.1, 0.6), "#fff3cf", [s * 0.67, 0.56, 1.22], [0.5, 0, s * 0.1]); }
      tail(n, 0.69, 0.62, -1.42, 0.2); cockpit(n, -0.02, 0);
      return { hull: h, net: n, wheels: [[0.71, 0.33, 0.84, 0.33, 0.28], [0.74, 0.38, -0.86, 0.38, 0.34]], seat: [0, 0.52, -0.16], pipes: [[0.09, 0.62, -1.56], [-0.09, 0.62, -1.56]], rim: "#dfe6ef" };
    },
    kugel(c) { // round all over, with luggage
      const h = new Net().as([0, 0.3, -5]), n = new Net(), d = shade(c, -0.3);
      h.add(loft([[-1.14, 0.46, 0.28, 0.5, 0.95], [-0.86, 0.98, 0.6, 0.56, 0.88], [-0.2, 1.08, 0.5, 0.48, 0.7], [0.36, 1.04, 0.5, 0.5, 0.75], [0.84, 0.9, 0.5, 0.54, 0.88], [1.18, 0.36, 0.24, 0.48, 1]], 28, 6), c);
      for (const [z, y, w] of [[0.7, 0.44, 0.94], [-0.68, 0.47, 1.0]]) h.both(blob(0.46, 0.6, w, 0.95, 0.95, 20), c, [0.62, y, z]); h.both(blob(0.2, 0.08, 0.7, 0.5), d, [0.63, 0.27, 0.02]);
      lamp(n, 0.44, 0.7, 1.02, 0.15); n.as("chrome").add(blob(1.24, 0.09, 0.09, 0.5), "#e4e9f1", [0, 0.34, 1.26]).add(blob(1.3, 0.09, 0.09, 0.5), "#e4e9f1", [0, 0.36, -1.22]); for (const s of [1, -1]) { n.add(blob(0.08, 0.2, 0.08, 0.6), "#e4e9f1", [s * 0.3, 0.38, 1.29]); tube(n, [s * 0.34, 0.86, -0.72], [s * 0.34, 0.86, -1.2], 0.025, "#e4e9f1"); n.add(cyl(0.055, 0.055, 0.3, 12), "#d5dce6", [s * 0.24, 0.3, -1.2], [PI / 2, 0, 0]); }
      n.as([0.2, 0.05, 0]).add(loft([[-0.08, 0.94, 0.05, 0.36, 0.6], [0.06, 0.9, 0.26, 0.2, 0.55], [0.2, 0.8, 0.08, 0.04, 0.6]], 18), "#4a6a8a", [0, 0.66, 0.5]); n.as("cloth").add(blob(0.78, 0.3, 0.42, 0.22), "#b9743a", [0, 1.04, -0.96]).add(blob(0.5, 0.22, 0.34, 0.22), "#e8c27a", [0.06, 1.3, -0.96]).add(blob(0.1, 0.32, 0.45, 0.2), "#6b4420", [0.22, 1.04, -0.96]).add(blob(0.1, 0.32, 0.45, 0.2), "#6b4420", [-0.22, 1.04, -0.96]); n.as("plastic").add(blob(0.96, 0.08, 1.7, 0.6), "#17181d", [0, 0.22, 0]);
      tail(n, 0.56, 0.6, -1.16, 0.14); cockpit(n, 0, 0);
      return { hull: h, net: n, wheels: [[0.65, 0.31, 0.7, 0.31, 0.27], [0.68, 0.33, -0.68, 0.33, 0.3]], seat: [0, 0.54, -0.14], pipes: [[0.24, 0.3, -1.38], [-0.24, 0.3, -1.38]], rim: "#fff4dc" };
    },
    stampfer(c) { // high up on very big wheels
      const h = new Net().as([0, 0.34, -6]), n = new Net(), d = shade(c, -0.42);
      h.add(loft([[-1.16, 1.06, 0.38, 1.04, 0.35], [-0.6, 1.14, 0.44, 1.0, 0.32], [0.05, 1.14, 0.38, 0.98, 0.32], [0.44, 1.12, 0.56, 1.06, 0.4], [1.0, 1.02, 0.5, 1.04, 0.42], [1.24, 0.84, 0.32, 1.0, 0.5]], 26, 6), c).add(blob(0.46, 0.14, 0.5, 0.4), d, [0, 1.36, 0.8]);
      for (const z of [0.86, -0.82]) { h.both(blob(0.6, 0.08, 0.86, 0.4), c, [0.8, 1.3, z]); for (const s of [1, -1]) { spring(n, [s * 0.34, 1.0, z], [s * 0.56, 0.6, z], 0.09, "#ffd23f"); n.as("metal"); tube(n, [0, 0.62, z], [s * 0.74, 0.6, z], 0.07, "#8f98a8"); tube(n, [s * 0.3, 0.78, z * 0.4], [s * 0.6, 0.58, z], 0.04, "#c9d1dc"); } n.as("metal").add(ball(0.16, 12), "#8f98a8", [0, 0.62, z]); }
      n.as("plastic").add(blob(1.0, 0.14, 2.2, 0.35), "#17181d", [0, 0.8, 0]).add(blob(1.0, 0.36, 0.4, 0.4), "#23262f", [0, 1.24, -0.98]); n.as("chrome").add(blob(0.8, 0.3, 0.06, 0.3), "#3a3f4c", [0, 1.0, 1.22]); for (let i = 0; i < 6; i++) n.add(cone(0.055, 0.17, 6), "#f4f6fb", [-0.3 + i * 0.12, 1.08, 1.27], [PI, 0, 0]).add(cone(0.055, 0.17, 6), "#f4f6fb", [-0.3 + i * 0.12, 0.92, 1.27]);
      for (const s of [1, -1]) { n.as("chrome"); tube(n, [s * 0.5, 1.14, -0.5], [s * 0.46, 2.12, -0.62], 0.055, "#dfe6ef"); tube(n, [s * 0.46, 2.12, -0.62], [s * 0.46, 1.36, -1.1], 0.045, "#dfe6ef"); n.add(cyl(0.09, 0.09, 0.9, 16), "#cfd7e2", [s * 0.58, 1.66, -1.02]).as("rubber").add(cyl(0.065, 0.065, 0.91, 12), "#0c0d10", [s * 0.58, 1.665, -1.02]); }
      n.as("chrome"); tube(n, [0.46, 2.12, -0.62], [-0.46, 2.12, -0.62], 0.055, "#dfe6ef"); for (const x of [-0.27, -0.09, 0.09, 0.27]) n.as("plastic").add(cyl(0.08, 0.065, 0.09, 14), "#23262f", [x, 2.23, -0.6], [PI / 2, 0, 0]).as([0, 0.2, 1.0]).add(ball(0.066, 10), "#fff3cf", [x, 2.23, -0.555], undefined, [1, 1, 0.4]);
      lamp(n, 0.34, 1.16, 1.2, 0.11); tail(n, 0.36, 1.1, -1.18, 0.22); cockpit(n, 0.56, 0);
      return { hull: h, net: n, wheels: [[0.86, 0.6, 0.86, 0.6, 0.54], [0.86, 0.6, -0.82, 0.6, 0.56]], seat: [0, 1.1, -0.16], pipes: [[0.58, 2.14, -1.02], [-0.58, 2.14, -1.02]], up: true, rim: "#ffc62e" };
    }
  };
  // one wheel, radius 1, width 1, axle along x: a fat tyre with blocks, a painted rim with five holes. tint: colour of the rim (the race colours copies of a white one)
  const wheel = (tint = "#ffffff") => once("wheel" + tint, () => {
    const n = new Net(), rot = [0, 0, PI / 2], c = detail < 1 ? 11 : 16; n.as([0, 0.75, 0]).add(turned([[0.58, -0.44], [0.7, -0.5], [0.86, -0.49], [0.96, -0.4], [0.99, -0.22], [0.99, 0.22], [0.96, 0.4], [0.86, 0.49], [0.7, 0.5], [0.58, 0.44]], detail < 1 ? 18 : 34), "#2b2d35", [0, 0, 0], rot);
    for (let i = 0; i < c; i++) { const a = 2 * PI * i / c; for (const s of [1, -1]) n.add(blob(0.36, 0.07, 0.2, 0.3, 0.3, 8), "#363943", [s * 0.23, Math.cos(a + s * 0.1) * 0.985, Math.sin(a + s * 0.1) * 0.985], [a + s * 0.1, s * 0.3, 0]); }
    for (const s of [1, -1]) { n.as("cloth").add(ring(0.79, 0.022, 32, 6), "#f4f6fb", [0.495 * s, 0, 0], [0, PI / 2, 0]).as([0, 0.3, 0]).add(turned([[0, 0.05], [0.16, 0.04], [0.24, -0.03], [0.46, -0.02], [0.56, 0.05], [0.63, 0.06], [0.63, -0.1]], 30), tint, [0.42 * s, 0, 0], [0, 0, s > 0 ? -PI / 2 : PI / 2]); for (let i = 0; i < 5; i++) { const a = 2 * PI * i / 5; n.as("cloth").add(cyl(0.105, 0.105, 0.03, 12), "#23252c", [0.4 * s, Math.cos(a) * 0.35, Math.sin(a) * 0.35], rot); } n.as([0, 0.25, 0]).add(ball(0.13, 12), "#f4f6fb", [0.47 * s, 0, 0], undefined, [0.5, 1, 1]); }
    return n.geometry();
  });

  // ---------- drivers ----------
  // the body in a suit of the player's colour; the head is the avatar (figures.js), it sits at [0, 0, 0] of its own net and turns
  function body(suit, skin) {
    const n = new Net(), d = shade(suit, -0.38), l = shade(suit, 0.3);
    n.as("cloth").add(loft([[-0.2, 0.44, 0.5, 0.2, 0.7], [-0.02, 0.62, 0.66, 0.24, 0.7], [0.18, 0.5, 0.56, 0.22, 0.75], [0.25, 0.3, 0.36, 0.2, 0.8]], 18), suit).add(blob(0.44, 0.17, 0.36, 0.8), "#f4f6fb", [0, 0.55, 0.01]).add(blob(0.07, 0.5, 0.06, 0.4), "#f4f6fb", [0, 0.26, 0.235], [-0.08, 0, 0]).both(blob(0.24, 0.22, 0.26, 0.8), suit, [0.31, 0.42, 0.02]);
    for (const s of [1, -1]) { tube(n, [s * 0.35, 0.4, 0.04], [s * 0.4, 0.2, 0.22], 0.085, suit); tube(n, [s * 0.4, 0.2, 0.22], [s * 0.2, 0.32, 0.4], 0.075, suit); n.add(ball(0.09, 10), suit, [s * 0.4, 0.2, 0.22]).add(cyl(0.088, 0.088, 0.07, 12), l, [s * 0.25, 0.29, 0.355], [0.9, 0, s * 0.9]).as("plastic").add(ball(0.1, 12), skin || "#f4f6fb", [s * 0.19, 0.33, 0.42]).as("cloth").add(loft([[-0.1, 0.24, 0.24, 0, 0.8], [0.25, 0.22, 0.2, 0.02, 0.8], [0.52, 0.17, 0.15, -0.02, 0.8]], 12), d, [s * 0.17, -0.04, 0]).as("plastic").add(blob(0.17, 0.2, 0.26, 0.6), "#f4f6fb", [s * 0.17, -0.02, 0.6]); }
    return n;
  }

  // the wing one hangs under in the air, in the player's colour
  function glider(c) {
    const pos = [], idx = [], cs = [], a = new T.Color(c), b = new T.Color("#ffffff"), N = 12, M2 = 4;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M2; j++) { const u = i / N * 2 - 1, v = j / M2; pos.push(u * 2.1, 0.55 * (1 - u * u) + 0.1 * Math.sin(v * PI), (v - 0.5) * 1.15 * (1 - 0.35 * u * u) - 0.25 * Math.abs(u)); const w = Math.floor((i + 0.5) / 2) % 2 ? a : b; cs.push(w.r, w.g, w.b); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M2; j++) { const p = i * (M2 + 1) + j; idx.push(p, p + 1, p + M2 + 1, p + 1, p + M2 + 2, p + M2 + 1); }
    const g = geo(pos, null, idx); g.setAttribute("color", new T.Float32BufferAttribute(cs, 3));
    const n = new Net().as("metal"); for (const x of [0.9, -0.9]) n.add(cyl(0.02, 0.02, 1.35, 5), "#e8ecf5", [x * 0.62, -0.36, 0], [0, 0, x * 0.62]);
    const grp = new T.Group(); grp.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.6 })), n.mesh(cloth)); return grp;
  }

  // ---------- items ----------
  const ITEM = {
    honig(n) { n.as("plastic").add(turned([[0, -0.5], [0.34, -0.5], [0.46, -0.3], [0.48, 0], [0.4, 0.26], [0.3, 0.34]], 22), "#5fa8e8", [0, 0, 0], undefined, 1, "#3a78c0").add(cyl(0.38, 0.34, 0.12, 22), "#8fcaf8", [0, 0.36, 0]).as("gloss").add(blob(0.68, 0.26, 0.68, 0.8), "#ffc21a", [0, 0.42, 0]); for (const [a, l] of [[0.4, 0.34], [1.7, 0.2], [2.9, 0.42], [4.2, 0.26], [5.3, 0.36]]) n.add(blob(0.17, l * 1.6, 0.13, 0.9), "#ffb80e", [Math.sin(a) * 0.4, 0.34 - l * 0.6, Math.cos(a) * 0.4], [0, a, 0]); n.as("cloth").add(blob(0.4, 0.26, 0.06, 0.4), "#fff1d6", [0, -0.14, 0.47]).as("rubber"); tube(n, [0.1, 0.4, 0], [0.42, 0.92, 0], 0.035, "#8a5a2e"); n.add(ball(0.11, 10), "#c98a4a", [0.44, 0.96, 0]); },
    pfuetze(n) { n.as([0, 0.06, 0.12]); for (const [x, z, r] of [[0, 0, 1.7], [1.2, 0.5, 0.95], [-1.1, 0.7, 1.0], [0.5, -1.2, 0.9], [-0.9, -0.9, 0.85], [0.3, 1.35, 0.75]]) n.add(blob(r * 2, 0.16, r * 2, 0.8, 0.95, 20), "#ffb80e", [x, 0.02, z]); for (const [x, z, r] of [[0.5, 0.3, 0.3], [-0.6, 0.1, 0.2], [0.1, -0.7, 0.24], [1.3, 0.6, 0.18], [-1.2, 0.8, 0.2]]) n.add(ball(r, 10), "#ffd95a", [x, 0.08, z], undefined, [1, 0.35, 1]); },
    bumerang(n) { n.as("gloss"); for (const s of [1, -1]) { n.add(blob(0.3, 0.12, 1.0, 0.7), "#4fc84a", [s * 0.32, 0, -0.18], [0, s * 0.82, 0]).add(blob(0.31, 0.125, 0.2, 0.6), "#fff6e0", [s * 0.52, 0, -0.37], [0, s * 0.82, 0]).add(blob(0.31, 0.125, 0.12, 0.6), "#ff5a3c", [s * 0.62, 0, -0.47], [0, s * 0.82, 0]); } n.add(blob(0.42, 0.13, 0.36, 0.8), "#3aa838", [0, 0, 0.2]); },
    hupe(n) { n.as("gold").add(turned([[0.07, -0.5], [0.09, -0.1], [0.14, 0.2], [0.27, 0.44], [0.46, 0.6], [0.48, 0.64], [0.4, 0.6], [0.2, 0.4]], 26), "#ffc62e", [0.1, 0.05, 0], [0, 0, -1.2]).add(ring(0.1, 0.04, 16, 8), "#ffc62e", [-0.2, -0.05, 0], [0, PI / 2, -0.3]).as("rubber").add(ball(0.26, 18), "#e8322f", [-0.5, -0.16, 0], undefined, [1.15, 0.95, 0.95]); },
    geist(n) { const K = 18, p = [], id = [], rows = [[0, 0.62], [0.24, 0.57], [0.4, 0.36], [0.43, 0.05], [0.46, -0.24], [0.5, -0.44]]; rows.forEach(([r, y], j) => { for (let i = 0; i <= K; i++) { const a = i / K * 2 * PI, w = j === 5 ? 0.09 * Math.cos(a * 5) : 0; p.push(Math.sin(a) * r, y + w, Math.cos(a) * r); } }); for (let j = 0; j < 5; j++) for (let i = 0; i < K; i++) { const a = j * (K + 1) + i, b = a + K + 1; id.push(a, b, a + 1, a + 1, b, b + 1); } n.as("soft").add(geo(p, null, id), "#f4f6ff", [0, 0, 0], undefined, 1, "#b8c4ff").both(blob(0.2, 0.18, 0.3, 0.9), "#f4f6ff", [0.46, 0.08, 0.16], [0, -0.4, 0]).as("eye").both(ball(0.085, 12), "#1b1b3b", [0.14, 0.32, 0.36], undefined, [1, 1.6, 0.5]).add(ball(0.11, 12), "#1b1b3b", [0, 0.08, 0.42], undefined, [1, 1.2, 0.4]); },
    chili(n) { n.as("gloss"); const pts = []; for (let i = 0; i <= 9; i++) { const f = i / 9; pts.push([0, 0]); const r = 0.26 * Math.pow(Math.sin(PI * Math.min(1, 0.32 + f * 0.68)), 0.7) * (1 - f * 0.55); n.add(ball(1, 12), "#ee2b24", [0.55 * f * f, 0.38 - f * 0.98, 0], [0, 0, 0], [r, 0.13, r]); } n.add(cyl(0.05, 0.17, 0.13, 8), "#3fa52f", [0, 0.5, 0]).add(cyl(0.035, 0.045, 0.24, 6), "#3fa52f", [-0.05, 0.63, 0], [0, 0, 0.4]); },
    chili3(n) { for (const [x, r] of [[-0.42, 0.25], [0, 0], [0.42, -0.25]]) { const k = new Net(); ITEM.chili(k); n.put(k.geometry(), null, new T.Matrix4().compose(V(x, x ? -0.06 : 0.12, x ? -0.1 : 0.1), new T.Quaternion().setFromEuler(new T.Euler(0, 0, r)), V(0.72, 0.72, 0.72))); } },
    banane(n) { n.as("plastic"); n.add(ball(0.22, 12), "#ffd92e", [0, 0.42, 0], [0, 0, 0], [0.8, 1.15, 0.8]).add(cyl(0.05, 0.08, 0.2, 6), "#7a5a1c", [0, 0.72, 0]); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; for (let j = 0; j < 4; j++) { const f = j / 3; n.add(blob(0.3 * (1 - f * 0.5), 0.09, 0.3, 0.7), j === 3 ? "#8a6a20" : j % 2 ? "#ffd21a" : "#ffe04a", [Math.sin(a) * (0.16 + f * 0.5), 0.34 - Math.pow(f, 0.7) * 0.3, Math.cos(a) * (0.16 + f * 0.5)], [0.9 - f * 0.8, a, 0], 1, undefined); } } },
    flummi(n) { n.as("gloss"); n.add(ball(0.5, 20), "#ff4fa3").add(ring(0.47, 0.07, 26, 8), "#ffe14a", [0, 0, 0], [PI / 2, 0, 0]).add(ring(0.42, 0.06, 24, 8), "#54e0ff", [0, 0.2, 0], [PI / 2, 0, 0]).add(ring(0.42, 0.06, 24, 8), "#54e0ff", [0, -0.2, 0], [PI / 2, 0, 0]).add(ball(0.12, 8), "#ffffff", [0.2, 0.28, 0.3]); },
    hummel(n) { n.as("fur"); n.add(blob(0.62, 0.58, 0.86, 0.85), "#ffcf2e", [0, 0, 0]); for (const z of [-0.18, 0.1]) n.add(cyl(0.315, 0.315, 0.13, 16), "#26242c", [0, 0, z], [PI / 2, 0, 0], [1, 1, 0.94]); n.add(ball(0.25, 12), "#26242c", [0, 0.04, 0.42]).both(ball(0.09, 10), "#ffffff", [0.1, 0.12, 0.62]).both(ball(0.05, 8), "#d02020", [0.1, 0.12, 0.69]).add(cone(0.07, 0.24, 8), "#26242c", [0, 0, -0.52], [-PI / 2, 0, 0]).both(cyl(0.014, 0.014, 0.24, 5), "#26242c", [0.08, 0.34, 0.5], [0.4, 0, -0.3]); },
    wolke(n) { n.as("cloth"); for (const [x, y, z, r] of [[0, 0, 0, 0.42], [0.4, -0.08, 0, 0.3], [-0.42, -0.06, 0.02, 0.32], [0.18, 0.2, -0.05, 0.3], [-0.18, 0.22, 0.05, 0.28], [0, -0.1, 0.24, 0.28], [0, -0.1, -0.24, 0.28]]) n.add(ball(r, 12), "#5a6180", [x, y + 0.15, z], [0, 0, 0], 1, "#2e3350"); n.as("glow").both(ball(0.075, 8), "#ffe14a", [0.14, 0.16, 0.42]); n.add(blob(0.13, 0.34, 0.07, 0.2), "#ffe14a", [0.07, -0.34, 0], [0, 0, -0.5]).add(blob(0.13, 0.34, 0.07, 0.2), "#ffe14a", [0.02, -0.58, 0], [0, 0, -0.5]); },
    disco(n) { n.as([1, 0.1, 0.35]); const g = new T.IcosahedronGeometry(0.5, 2), cs = ["#ff5fa8", "#ffe14a", "#5fe0ff", "#9dff6a", "#c78bff", "#ffffff"], P = g.attributes.position; for (let i = 0; i < P.count; i += 3) { va.set(0, 0, 0); for (let j = 0; j < 3; j++) va.add(vb.fromBufferAttribute(P, i + j)); va.normalize(); const y = Math.round(va.y * 5), a = Math.round(Math.atan2(va.x, va.z) * 3); const t = geo([0, 1, 2].flatMap((j) => [P.getX(i + j), P.getY(i + j), P.getZ(i + j)]), [va.x, va.y, va.z, va.x, va.y, va.z, va.x, va.y, va.z], [0, 1, 2]); n.put(t, cs[(((y * 7 + a * 3) % 6) + 6) % 6], new T.Matrix4()); } n.add(cyl(0.08, 0.08, 0.14, 8), CHROME, [0, 0.54, 0]); },
    blase(n) { n.as("chrome"); n.add(ball(0.5, 18), "#bfeeff").add(ball(0.12, 8), "#ffffff", [0.2, 0.25, 0.36]); },
    rakete(n) { n.as("gloss"); n.add(turned([[0, 0.8], [0.12, 0.66], [0.25, 0.36], [0.28, 0], [0.22, -0.45], [0, -0.46]], 16), "#f2f5fb").add(turned([[0, 0.82], [0.125, 0.67], [0.22, 0.45]], 16), "#ee3b34").add(ball(0.12, 10), "#48c2ff", [0, 0.18, 0.2]); for (let i = 0; i < 3; i++) { const a = 2 * PI * i / 3 + PI / 6; n.add(blob(0.07, 0.4, 0.3, 0.4), "#ee3b34", [Math.sin(a) * 0.32, -0.38, Math.cos(a) * 0.32], [0, a, 0]); } n.add(cone(0.16, 0.4, 10), "#ffb42e", [0, -0.66, 0], [PI, 0, 0]); },
    schrumpf(n) { n.as([0.4, 0.25, 0.1]); n.add(blob(0.24, 0.5, 0.2, 0.4), "#7a42d8", [-0.2, -0.3, 0], [0, 0, 0.25]).add(cyl(0.17, 0.2, 0.62, 14), "#a06bf5", [0.05, 0.1, 0], [0, 0, PI / 2]).add(cone(0.24, 0.24, 14), "#ffe14a", [0.46, 0.1, 0], [0, 0, PI / 2]).add(ball(0.12, 10), "#7dffb0", [0.6, 0.1, 0]); n.as("glow"); for (const x of [-0.1, 0.06, 0.22]) n.add(ring(0.22, 0.035, 16, 6), "#7dffb0", [x, 0.1, 0], [0, PI / 2, 0]); },
    // two in a kart
    salve(n) { n.as([0, 0.75, 0]); for (const [x, y, z, r] of [[-0.3, -0.2, 0.1, 0.3], [0.3, -0.2, 0.1, 0.3], [0, -0.2, -0.32, 0.3], [0, 0.24, 0, 0.32]]) n.add(ball(r, 14), "#f6fbff", [x, y, z], undefined, 1, "#b9d6ee"); },
    haken(n) { n.as([0.85, 0.3, 0]).add(cyl(0.07, 0.07, 0.8, 10), "#c9d2e2", [0, 0.02, 0]).add(ring(0.12, 0.05, 16, 8), "#ffc62e", [0, 0.5, 0]); for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3, s = Math.sin(a), c = Math.cos(a); tube(n, [0, -0.38, 0], [s * 0.38, -0.28, c * 0.38], 0.065, "#c9d2e2"); tube(n, [s * 0.38, -0.28, c * 0.38], [s * 0.42, 0.06, c * 0.42], 0.055, "#eef2f9"); } },
    netz(n) { n.as("cloth"); for (let i = 0; i < 5; i++) n.add(ring(0.12 + i * 0.1, 0.028, 26, 6), "#ffe9b8", [0, 0.2 - i * 0.1, 0], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = i * PI / 4; tube(n, [0, 0.26, 0], [Math.sin(a) * 0.54, -0.22, Math.cos(a) * 0.54], 0.024, "#ffe9b8"); n.as("metal").add(ball(0.08, 8), "#8a93a8", [Math.sin(a) * 0.55, -0.26, Math.cos(a) * 0.55]).as("cloth"); } },
    feuer(n) { n.as("gloss").add(cyl(0.2, 0.2, 0.62, 16), "#ff3f6a", [0, 0.1, 0]).add(cyl(0.205, 0.205, 0.12, 16), "#ffe14a", [0, 0.1, 0]).add(cone(0.27, 0.34, 16), "#4a7bff", [0, 0.58, 0]).add(cyl(0.03, 0.03, 0.8, 6), "#c98a52", [0.17, -0.45, 0]); n.as([0, 0.3, 2]).add(ball(0.09, 8), "#ffb03a", [0, -0.26, 0]); },
    farbe(n) { n.as("gloss").add(ball(0.44, 20), "#8a4fff").add(blob(0.5, 0.3, 0.5, 0.8), "#35d0a0", [0.12, 0.26, 0.1]).add(blob(0.34, 0.3, 0.3, 0.9), "#ff8f2e", [-0.28, -0.06, 0.24]).add(blob(0.3, 0.26, 0.3, 0.9), "#ff4fa3", [0.2, -0.22, 0.28]).as("metal").add(cyl(0.1, 0.12, 0.14, 12), "#3a3f52", [0, 0.48, 0]); },
    schirm(n) { n.as("cloth"); const K = 8; for (let i = 0; i < K; i++) n.add(new T.SphereGeometry(0.62, 5, 6, i * PI * 2 / K, PI * 2 / K, 0, PI * 0.42), i % 2 ? "#ffffff" : "#ff4d5e", [0, 0, 0], undefined, [1, 0.8, 1]).add(new T.SphereGeometry(0.6, 5, 6, i * PI * 2 / K, PI * 2 / K, 0, PI * 0.42).scale(-1, 1, 1), "#c23a4a", [0, 0, 0], undefined, [1, 0.8, 1]); n.as("metal").add(cyl(0.03, 0.03, 0.95, 8), "#e8ecf5", [0, 0.05, 0]).as("gloss").add(ring(0.09, 0.035, 12, 8), "#7a4a2a", [0.09, -0.44, 0]); },
    magnet(n) { n.as("gloss"); for (let i = 0; i <= 10; i++) { const a = PI + i / 10 * PI; n.add(ball(0.16, 10), "#ee2f3a", [Math.cos(a) * 0.32, Math.sin(a) * 0.32 - 0.05, 0]); } for (const s of [1, -1]) n.as("gloss").add(cyl(0.16, 0.16, 0.26, 14), "#ee2f3a", [s * 0.32, 0.08, 0]).as("metal").add(cyl(0.165, 0.165, 0.2, 14), "#eef2f9", [s * 0.32, 0.3, 0]); },
    sprung(n) { n.as("metal"); for (let i = 0; i < 40; i++) { const a = i * 0.55; n.add(ball(0.05, 6), "#b9c4dd", [Math.sin(a) * 0.28, -0.4 + i * 0.019, Math.cos(a) * 0.28]); } n.as("gloss").add(cyl(0.44, 0.44, 0.12, 24), "#ff5a4d", [0, 0.44, 0]).add(cyl(0.38, 0.44, 0.1, 24), "#3a3f52", [0, -0.48, 0]); },
    eis(n) { n.as([0, 0.08, 0.25]).add(cone(0.16, 0.7, 6), "#aee9ff", [0, 0.2, 0]).add(cone(0.12, 0.5, 6), "#e6fbff", [0.24, 0.06, 0.05], [0, 0, -0.5]).add(cone(0.12, 0.5, 6), "#7fd4f7", [-0.24, 0.06, 0], [0, 0, 0.5]).as("metal").add(cyl(0.2, 0.13, 0.34, 14), "#3f8fe8", [0, -0.3, 0]); },
    zwilling(n) { for (const x of [-0.32, 0.32]) { const k = new Net(); ITEM.hummel(k); n.put(k.geometry(), null, new T.Matrix4().compose(V(x, x > 0 ? 0.18 : -0.16, 0), new T.Quaternion(), V(0.62, 0.62, 0.62))); } },
    herz(n) { n.as("gloss"); for (const [x, c, y, k] of [[-0.18, "#ff4d6e", 0.05, 1], [0.24, "#ffb0c4", -0.12, 0.72]]) for (const s of [1, -1]) n.add(blob(0.44 * k, 0.72 * k, 0.32 * k, 0.9), c, [x + s * 0.15 * k, y, x > 0 ? 0.16 : 0], [0, 0, s * 0.62]); },
    torte(n) { n.as("skin"); n.add(cyl(0.5, 0.42, 0.24, 20), "#e8a860", [0, -0.12, 0]).add(cyl(0.47, 0.5, 0.12, 20), "#fff6ea", [0, 0.05, 0]); for (let i = 0; i < 8; i++) { const a = 2 * PI * i / 8; n.add(ball(0.13, 8), "#ffffff", [Math.sin(a) * 0.34, 0.14, Math.cos(a) * 0.34]); } n.add(blob(0.34, 0.24, 0.34, 0.9), "#ffffff", [0, 0.2, 0]).add(ball(0.12, 10), "#e8203a", [0, 0.38, 0]); }
  };
  const itemGeo = (id) => once("item" + id, () => { const n = new Net(); (ITEM[id] || ITEM.banane)(n); return n.geometry(); });
  function item(id) { return new T.Mesh(itemGeo(id), cloth); }

  // ---------- what moves on the road ----------
  const LOOK = {
    crab() { const n = new Net().as("gloss"); n.add(blob(1.7, 0.8, 1.15, 0.8), "#f2542d", [0, 0.75, 0], undefined, 1, "#b8321a").both(cyl(0.05, 0.06, 0.4, 6), "#f2542d", [0.3, 1.2, 0.3]).both(ball(0.17, 10), "#ffffff", [0.3, 1.45, 0.32]).both(ball(0.1, 8), "#1b1b2b", [0.3, 1.46, 0.43]); n.both(blob(0.3, 0.3, 0.6, 0.8), "#f2542d", [1.02, 0.85, 0.5], [0, 0.4, 0]).both(ball(0.36, 12), "#ff6f42", [1.12, 1.05, 0.98], [0, 0, 0], [0.8, 1, 1.1]).both(cone(0.16, 0.4, 8), "#ffe9d6", [1.12, 1.3, 1.25], [0.9, 0, 0]); for (const z of [-0.35, 0, 0.35]) n.both(blob(0.62, 0.12, 0.12, 0.6), "#c93d1e", [0.98, 0.38, z], [0, 0, -0.75]); return n.mesh(cloth); },
    bumper() { const n = new Net().as("gloss"), c = "#3f7bff"; n.add(blob(2.1, 0.46, 2.5, 0.55), "#20222b", [0, 0.36, 0]).add(blob(1.75, 0.62, 2.1, 0.6), c, [0, 0.66, 0], undefined, 1, "#2447b8").add(blob(1.0, 0.7, 0.3, 0.5), "#20222b", [0, 1.0, -0.55]).add(cyl(0.035, 0.035, 2.4, 6), CHROME, [0, 2.0, -0.85]).add(ball(0.13, 8), "#ffe14a", [0, 3.2, -0.85]).both(ball(0.16, 10), "#fff6cf", [0.55, 0.78, 1.0]).add(blob(1.1, 0.1, 0.9, 0.5), "#ffe14a", [0, 0.96, 0.6]); return n.mesh(cloth); },
    hammer() { const g = new T.Group(), n = new Net().as([0.3, 0.3, 0]); n.add(cyl(0.16, 0.16, 11, 8), "#e8ecf5", [0, -5.5, 0]).add(cyl(1.5, 1.5, 2.6, 22), "#e8384f", [0, -11.3, 0], [0, 0, PI / 2]); for (const s of [1, -1]) n.add(cyl(1.6, 1.6, 0.4, 22), "#ffd23f", [1.35 * s, -11.3, 0], [0, 0, PI / 2]); for (let i = 0; i < 9; i++) n.add(cyl(0.18, 0.18, 0.5, 8), i % 2 ? "#ffd23f" : "#ffffff", [0, -1 - i, 0]); g.add(n.mesh(cloth)); return g; },
    snow() { const n = new Net(); n.add(new T.IcosahedronGeometry(1.75, 2), "#f4faff", [0, 0, 0], undefined, 1, "#a9c9ea"); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - 2 * (i + 0.5) / 14, r = Math.sqrt(1 - y * y); n.add(ball(0.5, 7), i % 2 ? "#ffffff" : "#d5e8fa", [Math.cos(a) * r * 1.45, y * 1.45, Math.sin(a) * r * 1.45]); } return n.mesh(cloth); },
    rock() { const n = new Net(), g = new T.IcosahedronGeometry(1.7, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { va.fromBufferAttribute(P, i); const f = 1 + 0.16 * Math.sin(va.x * 3.1 + va.y * 5.3) + 0.1 * Math.sin(va.z * 6.1); P.setXYZ(i, va.x * f, va.y * f, va.z * f); } g.computeVertexNormals(); n.add(g, "#8d7ba8"); for (let i = 0; i < 6; i++) { const a = i * 2.4, y = 1 - 2 * (i + 0.5) / 6, r = Math.sqrt(1 - y * y); n.add(ring(0.32, 0.1, 10, 5), "#5d4c78", [Math.cos(a) * r * 1.62, y * 1.62, Math.sin(a) * r * 1.62], [Math.asin(-y), Math.atan2(Math.cos(a), Math.sin(a)), 0]); } return n.mesh(cloth); },
    penguin() { const n = new Net(); n.add(blob(1.15, 1.7, 1.0, 0.85), "#23345c", [0, 0.95, 0]).add(blob(0.85, 1.3, 0.5, 0.85), "#fbfdff", [0, 0.85, 0.32]).both(ball(0.13, 8), "#ffffff", [0.2, 1.5, 0.46]).both(ball(0.07, 8), "#1b1b2b", [0.2, 1.5, 0.57]).add(cone(0.13, 0.36, 8), "#ffa726", [0, 1.34, 0.66], [PI / 2, 0, 0]).both(blob(0.16, 0.9, 0.42, 0.7), "#1a2747", [0.64, 0.95, 0], [0, 0, 0.35]).both(blob(0.4, 0.14, 0.6, 0.7), "#ffa726", [0.27, 0.08, 0.2]).add(ring(0.42, 0.12, 14, 8), "#e8384f", [0, 1.2, 0.03], [PI / 2, 0, 0]).add(blob(0.24, 0.5, 0.1, 0.6), "#e8384f", [0.26, 0.95, 0.5], [0.1, 0, 0.15]); return n.mesh(cloth); },
    icicle() { const n = new Net().as([0, 0.08, 0.12]); n.add(cone(1.5, 5.5, 9), "#aee3ff", [0, 2.75, 0], [PI, 0, 0], 1, "#e9fbff").add(cone(0.8, 3.2, 7), "#8fd2f7", [0.95, 4, 0.3], [PI, 0, 0]).add(cone(0.7, 2.8, 7), "#c9efff", [-0.9, 4.2, -0.4], [PI, 0, 0]); return n.mesh(cloth); },
    star() { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.95 : 2.1; s[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); } const g = new T.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.22, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -0.55); const n = new Net().as("gold"); n.add(g, "#ffc93d", [0, 2, 0]).both(ball(0.24, 10), "#1b1b2b", [0.42, 2.3, 0.85], [0, 0, 0], [0.8, 1.4, 0.6]); return n.mesh(cloth); },
    ufo() { const n = new Net().as("chrome"); n.add(turned([[0, -0.35], [0.9, -0.3], [1.8, 0], [1.9, 0.12], [1.5, 0.3], [0.8, 0.45], [0, 0.5]], 24), "#b9c4dd", [0, 1.1, 0]).as([0, 0.1, 0.8]).add(ball(0.78, 20), "#7dffc4", [0, 1.5, 0], [0, 0, 0], [1, 0.85, 1]); n.as("glow"); for (let i = 0; i < 8; i++) { const a = 2 * PI * i / 8; n.add(ball(0.17, 8), i % 2 ? "#ff5fa8" : "#ffe14a", [Math.sin(a) * 1.6, 1.12, Math.cos(a) * 1.6]); } return n.mesh(cloth); }
  };
  // the big barrel at the end of a road: one drives in at the back, at the front one flies out. w: half width of the road, z = 0 is the mouth
  LOOK.CANNON = (w, c) => {
    const [iron, band, wood] = c || ["#39415a", "#ffc62e", "#9a5f34"], g = new T.Group(), b = new T.Group(), ri = w + 0.7, ro = ri + 1.1, n = new Net().as([0.55, 0.38, 0]), S = detail < 1 ? 30 : 52, rot = [PI / 2, 0, 0];
    n.add(turned([[ro * 1.02, -17], [ro * 1.06, -15.5], [ro * 1.02, -9], [ro * 0.98, -1.2], [ro * 1.09, -0.2], [ro * 1.09, 1.2], [ri, 1.5]], S), iron, [0, 1.9, 0], rot); n.as([0.1, 0.8, 0]).add(new T.CylinderGeometry(ri, ri, 18.4, S, 1, true).scale(-1, 1, 1), "#1c2030", [0, 1.9, -7.8], rot).as([0.55, 0.38, 0]).add(ring((ri + ro * 1.02) / 2, (ro * 1.02 - ri) / 2 + 0.1, S, 10), iron, [0, 1.9, -17]);
    n.as("gold"); for (const [z, r] of [[-14.2, 1.06], [-9, 1.045], [-4, 1.02], [0.5, 1.115]]) n.add(ring(ro * r, 0.3, S, 10), band, [0, 1.9, z]); n.as([0, 0.5, 2]); for (let i = 0; i < 4; i++) n.add(ring(ri - 0.12, 0.1, S, 6), i % 2 ? "#ffd23f" : "#ff7a2e", [0, 1.9, -13.5 + i * 3.8]);
    b.add(n.mesh(cloth)); const f = new Net().as("rubber"); for (const s of [1, -1]) { const X = s * (ro + 1.5); f.as("rubber").add(ring(4.1, 0.5, 34, 10), wood, [X, 0.6, -7.5], [0, PI / 2, 0]).add(cyl(0.9, 0.9, 1.5, 20), wood, [X, 0.6, -7.5], [0, 0, PI / 2]); for (let i = 0; i < 8; i++) { const a = i * PI / 4; tube(f, [X, 0.6, -7.5], [X, 0.6 + Math.sin(a) * 4, -7.5 + Math.cos(a) * 4], 0.24, wood); } f.as("metal").add(ring(4.55, 0.16, 34, 6), "#c9d1dc", [X, 0.6, -7.5], [0, PI / 2, 0]).as("gold").add(ball(0.6, 14), band, [X + s * 0.8, 0.6, -7.5]).as("rubber").add(blob(1.0, 2.4, 13, 0.2), wood, [s * (ro + 0.35), -1.4, -9], [0.05, 0, 0]); }
    g.add(b, f.mesh(cloth)); g.userData.kick = (t) => { const k = t < 0.9 ? Math.sin(Math.min(1, t * 7) * PI * 0.5) * Math.exp(-t * 5) : 0; b.position.z = -1.7 * k; b.scale.set(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.06 * k); }; return g;
  };
  // turntables in the road, turned by world.js. w > 0 turns to the right
  const arrows = (n, rad, w, c) => { for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3, K = 7, s = w > 0 ? -1 : 1; for (let j = 0; j < K; j++) { const b = a + s * j * 0.13; n.add(blob(0.5, 0.03, rad * 0.13, 0.3), c, [Math.sin(b) * rad * 0.62, 0.1, Math.cos(b) * rad * 0.62], [0, b + PI / 2, 0]); } const e = a + s * K * 0.13; n.add(cyl(0.95, 0.95, 0.03, 3), c, [Math.sin(e) * rad * 0.62, 0.1, Math.cos(e) * rad * 0.62], [0, e + (s > 0 ? PI / 2 : -PI / 2), 0]); } };
  const gearPlate = (r, teeth, hole = 0) => { const s = new T.Shape(), N = teeth * 4; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, q = i % 4 < 2 ? r : r * 0.9; s[i ? "lineTo" : "moveTo"](Math.sin(a) * q, Math.cos(a) * q); } if (hole) { const h = new T.Shape(); h.absarc(0, 0, hole, 0, 2 * PI, true); s.holes.push(h); } return s; };
  LOOK.gearPlate = gearPlate;
  LOOK.DISC = {
    plate(r, st, w) { const n = new Net().as("metal").add(cyl(r, r, 0.12, 44), "#7f8aa6", [0, 0.02, 0]).add(ring(r - 0.15, 0.12, 48, 6), "#ffc62e", [0, 0.07, 0], [PI / 2, 0, 0]).as("cloth"); arrows(n, r, w, "#ffd23f"); return n.mesh(cloth); },
    record(r, st, w) { const n = new Net().as([0, 0.22, 0]).add(cyl(r, r, 0.14, 56), "#1b1c22", [0, 0.02, 0]); for (let i = 0; i < 9; i++) n.as([0.3, 0.2, 0]).add(ring(r * (0.42 + i * 0.062), 0.03, 56, 4), "#3a3d49", [0, 0.09, 0], [PI / 2, 0, 0]); n.as("cloth").add(cyl(r * 0.34, r * 0.34, 0.16, 36), "#ff5a4d", [0, 0.03, 0]).add(cyl(r * 0.12, r * 0.12, 0.17, 20), "#fff6e0", [0, 0.035, 0]); arrows(n, r, w, "#ffd23f"); return n.mesh(cloth); },
    cookie(r, st, w) { const n = new Net().as("rubber").add(turned([[0, -0.05], [r * 0.96, -0.05], [r, 0.02], [r * 0.95, 0.1], [0, 0.12]], 44), "#e0a45a"); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = r * 0.92 * Math.sqrt((i + 0.6) / 26); n.as("plastic").add(blob(0.5, 0.12, 0.42, 0.6), i % 4 ? "#5a3018" : "#ff7fb8", [Math.sin(a) * q, 0.12, Math.cos(a) * q], [0, a, 0]); } n.as("cloth"); arrows(n, r, w, "#fff6e6"); return n.mesh(cloth); },
    gear(r, st, w) { const n = new Net().as([0.8, 0.34, 0]), e = new T.ExtrudeGeometry(gearPlate(r, 22), { depth: 0.12, bevelEnabled: false }); n.add(e, "#d9a441", [0, 0.09, 0], [PI / 2, 0, 0]).as([0.8, 0.3, 0]).add(ring(r * 0.8, 0.09, 44, 6), "#8a5a2a", [0, 0.09, 0], [PI / 2, 0, 0]).add(ring(r * 0.3, 0.12, 30, 6), "#8a5a2a", [0, 0.09, 0], [PI / 2, 0, 0]).add(cyl(r * 0.16, r * 0.16, 0.2, 24), "#ffd98a", [0, 0.05, 0]); for (let i = 0; i < 6; i++) { const a = i * PI / 3; n.add(blob(0.5, 0.05, r * 0.42, 0.4), "#b57f33", [Math.sin(a) * r * 0.55, 0.095, Math.cos(a) * r * 0.55], [0, a, 0]).add(cyl(0.22, 0.22, 0.2, 12), "#ffe9b0", [Math.sin(a + 0.5) * r * 0.9, 0.04, Math.cos(a + 0.5) * r * 0.9]); } n.as("cloth"); arrows(n, r * 0.98, w, "#fff1c0"); return n.mesh(cloth); }
  };
  const hazard = (look) => { const m = (LOOK[look] || LOOK.rock)(); m.userData.look = look; return m; };
  // how it stands at this moment: a = race.hazardAt, h = its line in tracks.js, at = sparks. The x of a model points to the LEFT of the road, d counts to the right.
  // Everything that decides where one sees an obstacle belongs here: a test holds it against what hits (Rc.HULL)
  const low = (m) => { let y = 0; m.traverse((x) => { if (x.geometry) { x.geometry.computeBoundingBox(); y = Math.min(y, x.geometry.boundingBox.min.y); } }); return -y; }; // how far down it hangs
  const hang = (m) => (m.userData.low = m.userData.low || low(m)) + 0.4;
  function pose(m, h, a, t, at) {
    const L = h.look, s = Math.sin;
    if (h.k === "cross") { m.rotation.y = L === "crab" ? s(t * 9) * 0.1 : L === "ufo" ? t * 2 : a[5] > 0 ? -PI / 2 : PI / 2; m.position.y = L === "penguin" ? Math.abs(s(t * 6)) * 0.12 : L === "ufo" ? 0.35 + s(t * 3) * 0.2 : L === "crab" ? Math.abs(s(t * 12)) * 0.12 : 0; if (L === "penguin") m.rotation.z = s(t * 6) * 0.14; }
    else if (h.k === "roll") { m.position.y = 1.7; m.rotation.x = (h.dir || -1) * a[4] * (h.len || 60) / 1.75; }
    else if (h.k === "stomp") { m.position.y = a[2] + (L === "icicle" ? 0.1 : 0); if (L === "star") m.rotation.y = 0; }
    else if (h.k === "swing") { m.position.y = hang(m); m.rotation.z = -Math.asin(Math.max(-0.95, Math.min(0.95, a[5] * h.w / (hang(m) - 1.6)))); }
    else if (h.k === "spin") { m.rotation.y = -a[5]; m.scale.z = (h.arm || 4.6) / 4.6; }
    if (m.userData.act) m.userData.act(m, a, t, h, at || (() => {}));
    if (h.hop) { const y = a[2], q = y < 0.7 ? 1 - (0.7 - y) * 0.32 : 1 + Math.min(0.1, (y - 0.7) * 0.05); m.position.y = (h.look === "ufo" || h.look === "jelly" ? 0.3 : 0) + y; m.rotation.z = 0; m.scale.set(2 - q, q, 2 - q); } // squeezed where it lands, long in the air
  }

  return { Net, SURF, LOOK, surfed, loft, tube, body, blob, ball, cyl, cone, ring, box, turned, geo, shade, paint, cloth, gold, glow, KARTS, wheel, glider, item, itemGeo, hazard, pose, hang };
};
