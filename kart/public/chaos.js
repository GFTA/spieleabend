// Disasters one sees (def.acts, rules in race.js): pieces of road that crack and fall, what runs over the road, rocks that burst open a way, and the mood of the land.
window.KartChaos = function (T, M, o) {
  "use strict";
  const { P3, strip, runs, basis, dust, fire, small, clamp, mix, time, burst, FOG, LIN, OUT, fogU } = o, R3 = () => Math.random() - 0.5;
  const FLOW = { // two colours, how it glows, how fast it runs
    lava: ["#ff6a12", "#7a1408", 2.1, 0.5], goo: ["#ff8fc4", "#d8468f", 0.95, 0.35], water: ["#58c8ee", "#1f7fc0", 1, 1.1], ice: ["#e6fbff", "#8fd4f4", 1, 0], milk: ["#ffffff", "#e8ecf4", 1, 0.3]
  };
  const flowMat = (k, act) => new T.ShaderMaterial({ uniforms: { time, on: { value: 0 }, a: { value: new T.Color(FLOW[k][0]) }, b: { value: new T.Color(FLOW[k][1]) }, lit: { value: FLOW[k][2] }, v: { value: FLOW[k][3] }, ...fogU }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, userData: { act },
    vertexShader: "varying vec2 q; varying vec3 w; varying float d; void main(){ q = uv; w = position; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }",
    fragmentShader: FOG + LIN + "varying vec2 q; varying vec3 w; varying float d; uniform float time, on, lit, v; uniform vec3 a, b; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }" +
      "void main(){ vec2 p = w.xz * .42; float t = time * v, f = n(p + vec2(t, 0.)) * .6 + n(p * 2.1 - vec2(0., t * 1.4)) * .4; float e = min(min(q.x, 1. - q.x) * 6., min(q.y, 1. - q.y) * 14.), edge = e + (n(w.xz * .9) - .5) * .9; if (edge < .12 || q.x + (f - .5) * .3 > on * 1.35) discard; vec3 c = mix(b, a, smoothstep(.36, .62, f)); c = mix(c, vec3(1.), smoothstep(.7, .78, f) * .5); c = mix(c * .55 + .1, c, smoothstep(.12, .45, edge)); gl_FragColor = vec4(foggy(lin(c) * lit, d), .97); " + OUT + "}" });

  return (L, matOf, st) => {
    const Tk = L.T, def = Tk.def, R = Tk.ribs[0], root = L.root, slabs = [], flows = [], doors = [], race = L.race, body = st.deck || "#7b6a5a"; let shown = 0;
    // the pieces that break: slabs about three units long, each falls by itself
    for (const [a, b] of runs(R, (i) => !!R.brk[i], 999)) for (let i = a; i < b; i += 3) {
      const j = Math.min(b, i + 3), m = (i + j) >> 1, c = [R.x[m % R.n], R.y[m % R.n], R.z[m % R.n]], g = new T.Group(), lim = R.hw[i] + R.sh[i], cols = [-1, 0, 1].map((f) => [(q) => f * R.hw[q], () => 0, [0, 1]]);
      const top = new T.Mesh(strip(R, i, j, cols, null, true), matOf(R.surf[i])); top.receiveShadow = true;
      const n = new M.Net().as("plastic"), len = R.ds[i] * (j - i); n.add(M.box(lim * 2 + 0.4, 0.8, len + 0.05), i % 2 ? body : M.shade(body, 0.12), [0, -0.44, 0]); for (const s of [1, -1]) n.add(M.box(0.5, 0.9, len * 0.86), (st.curb || ["#ffffff", "#ff5a4d"])[((i - a) / 3 | 0) % 2], [s * (lim + 0.1), 0.42, 0]);
      const low = n.mesh(M.cloth); low.castShadow = low.receiveShadow = true; const q = Tk.place(0, R.s[i] + len / 2, 0, 0, {}); low.matrixAutoUpdate = false; low.matrix.copy(basis(q)); low.matrix.setPosition(q.x - c[0], q.y - c[1], q.z - c[2]); top.position.set(-c[0], -c[1], -c[2]);
      g.add(top, low); g.position.set(...c); root.add(g); slabs.push({ g, y: c[1], act: R.brk[i], t: Math.random() * 0.35 + (i - a) * 0.035, vx: R3() * 3, r: [R3() * 2.2, R3() * 1.4, R3() * 2.6], c });
    }
    for (const z of Tk.zones) { const mat = flowMat(z.k, z.act), m = L.patch(0, z.s, z.d, z.w, z.l, 0.06, mat); m.renderOrder = 3; m.visible = !z.act; mat.uniforms.on.value = z.act ? 0 : 1; flows.push({ z, m, mat }); }
    // rocks before a way that is still shut
    Tk.ribs.forEach((Q, r) => { if (!r || !Q.way.act) return; const g = new T.Group(), i = Tk.idx(Q, Q.fork + 6), n = new M.Net().as("rubber"), c = def.rock || ["#8a7f78", "#a2968c"], w = Q.hw[i] + 0.6; for (let k = 0; k < 9; k++) { const s = 1.2 + (k * 7 % 5) * 0.22; n.add(M.blob(s, s * 0.86, s, 0.45), c[k % 2], [(k % 5 - 2) * w * 0.44, k < 5 ? s * 0.5 : 2.1, (k % 3 - 1) * 0.7], [k, k * 2, 0]); } const m = n.mesh(M.cloth), q = Tk.place(r, Q.s[i], 0, 0, {}); m.castShadow = m.receiveShadow = true; g.add(m); g.matrixAutoUpdate = false; g.matrix.copy(basis(q)); root.add(g); doors.push({ g, q, act: Q.way.act }); });
    // what throws one over the hole: the last piece of road folds up, as wide as the road, with stripes that glow
    const boards = Tk.jumps.filter((p) => p.act).map((p) => { const g = new T.Group(), n = new M.Net().as("metal"), w = R.hw[Tk.idx(R, p.s)]; n.add(M.box(w * 2, 0.24, 5), "#2b2d3a", [0, 0, 2.5]); n.as([0, 0.35, 1.7]); for (let i = 0; i < 9; i++) n.add(M.box(w * 2 / 13, 0.06, 4.9), i % 2 ? "#ff5a2a" : "#ffd23f", [(i - 4) * w * 2 / 9, 0.15, 2.5]); const m = n.mesh(M.cloth); m.castShadow = m.receiveShadow = true; g.add(m); g.matrixAutoUpdate = false; g.matrix.copy(basis(Tk.place(0, p.s - 1, 0, 0.04, {}))); root.add(g); return { g, m, p }; });
    const near = (p, r) => (p.x - o.cam.position.x) ** 2 + (p.z - o.cam.position.z) ** 2 < r * r;
    const sunI = o.sun.intensity, hemi = o.hemi.intensity, fog0 = fogU.fogC.value.clone(), fog1 = new T.Color(def.dusk || st.fog[0]), FALL = { ash: ["#5a4a52", 1.1, -3, 0.5], ember: ["#ff8a2a", 0.3, -4, 1], rain: ["#cfe6ff", 0.22, -34, 0.8], crumb: ["#d8b48a", 0.42, -13, 1], snow: ["#ffffff", 0.45, -7, 0.9], feather: ["#ffffff", 0.6, -3, 0.9], spark: ["#ffd98a", 0.3, -9, 1] }[def.falls];
    const out = {
      dim: 1,
      boom(n) { // everything that is near bursts
        for (const d of doors) if (d.act === n && near(d.q, 220)) { for (let i = 0; i < 4; i++) burst(d.q.x + R3() * 5, d.q.y + 1.5, d.q.z + R3() * 5, "puff", "#d8cfc4"); burst(d.q.x, d.q.y + 1, d.q.z, "boom"); }
        for (const s of slabs) if (s.act === n && near(s.g.position, 220)) burst(s.c[0], s.c[1], s.c[2], "land", 1);
      },
      step(dt) {
        const t = race.t, act = race.on(2) ? 2 : race.on(1) ? 1 : 0;
        for (const s of slabs) {
          const w = t - race.actT[s.act]; if (w < -3 || t < 0) { if (s.moved) { s.moved = false; s.g.position.set(...s.c); s.g.rotation.set(0, 0, 0); s.g.visible = true; } continue; } s.moved = true;
          if (w < 0) { const k = 0.05 + 0.1 * (1 + w / 3); s.g.position.set(s.c[0], s.c[1] + R3() * k, s.c[2]); s.g.rotation.set(R3() * k * 0.25, 0, R3() * k * 0.25); continue; } // it trembles before it goes
          const f = Math.max(0, w - s.t); s.g.visible = f < 3.4; s.g.position.set(s.c[0] + s.vx * f, s.c[1] - 13 * f * f, s.c[2]); s.g.rotation.set(s.r[0] * f, s.r[1] * f, s.r[2] * f);
        }
        for (const p of flows) { const on = race.on(p.z.act) && t > -1e8 && (!p.z.act || t > 0); p.m.visible = on; if (p.z.act) p.mat.uniforms.on.value = on ? clamp((t - race.actT[p.z.act]) / 1.6, 0, 1) : 0; if (on && p.z.k === "lava" && Math.random() < 0.3) { const q = Tk.place(0, p.z.s + Math.random() * p.z.l, p.z.d + (Math.random() * 2 - 1) * p.z.w * 0.8, 0.2, {}); if (near(q, 70)) fire.add(q.x, q.y, q.z, R3() * 2, 2 + Math.random() * 4, R3() * 2, 0.7, 0.4, 0.05, Math.random() < 0.5 ? "#ffb03a" : "#ff5a1a", 1, 3, 0.5); } }
        for (const d of doors) d.g.visible = !race.on(d.act);
        for (const b of boards) { const w = t - race.actT[b.p.act]; b.g.visible = w > 0 && t > 0; b.m.rotation.x = -0.34 * clamp(w * 3, 0, 1); }
        shown += ((t > 0 ? act : 0) - shown) * Math.min(1, dt * 0.8); o.sun.intensity = sunI * (1 - 0.24 * shown); o.hemi.intensity = hemi * (1 - 0.12 * shown); fogU.fogC.value.copy(fog0).lerp(fog1, shown * 0.42); out.dim = 1 - 0.09 * shown; if (o.scene.fog) o.scene.fog.color.copy(fogU.fogC.value);
        if (FALL && act && t > 0) for (let i = 0; i < (small ? 1 : 2) * act; i++) { const p = o.cam.position, l = def.falls === "ember" || def.falls === "spark" ? fire : dust; if (Math.random() < 0.75) l.add(p.x + R3() * 60, p.y + 6 + Math.random() * 14, p.z + R3() * 60, R3() * 3, FALL[2], R3() * 3, 1.6, FALL[1], FALL[1], FALL[0], FALL[3], 0, 0); }
      }
    };
    void mix; return out;
  };
};
