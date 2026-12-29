// What makes a world lively beside the race itself, the same for all of them: things at the edge of the road that fly off when a kart runs into them, birds
// that sit on the road and take off, animals that stroll along beside it, people who jump when somebody comes by, fireworks. Only for the eye: every browser
// has its own, nobody is slowed down by it and the server knows nothing of it.
window.KartLife = function (T, M, X) {
  "use strict";
  const { Net, blob, ball, cyl, cone, box, ring, turned, shade, cloth } = M, { rnd, small, clamp, mix, fire, dust, crowd } = X, PI = Math.PI, sin = Math.sin, cos = Math.cos, V = () => new T.Vector3();

  // ---------- things to run over: stand on y = 0, about 1 high ----------
  const THING = {
    ball(n) { const c = ["#ff5a4d", "#ffffff", "#ffd23f", "#ffffff", "#3fa9ff", "#ffffff"]; n.as("gloss"); for (let i = 0; i < 6; i++) n.add(new T.SphereGeometry(0.55, 3, 10, i * PI / 3, PI / 3), c[i], [0, 0.55, 0]); },
    cone(n, c = "#ff7a1f", d = "#ffffff", g) { n.as("plastic").add(box(0.86, 0.1, 0.86), shade(c, -0.25), [0, 0.05, 0]).add(cyl(0.09, 0.36, 1.0, 14), c, [0, 0.58, 0]).as(g || "plastic").add(cyl(0.19, 0.26, 0.24, 14), d, [0, 0.66, 0]); },
    neon(n) { THING.cone(n, "#2a2358", "#2fe0ff", "glow"); n.as("glow").add(ball(0.13, 8), "#ff3fb0", [0, 1.12, 0]); },
    pin(n) { n.as("gloss").add(turned([[0.2, 0], [0.34, 0.32], [0.3, 0.62], [0.14, 0.88], [0.2, 1.08], [0.13, 1.24], [0, 1.28]], 16), "#ffffff", [0, 0, 0]).add(cyl(0.165, 0.2, 0.09, 16), "#ff3b4f", [0, 0.8, 0]); },
    snowman(n) { n.as("cloth").add(ball(0.46, 14), "#ffffff", [0, 0.42, 0], undefined, 1, "#cfe0f4").add(ball(0.33, 12), "#ffffff", [0, 1.0, 0], undefined, 1, "#dbe8f6").as("rubber").add(cone(0.07, 0.34, 8), "#ff8a2e", [0, 1.02, 0.42], [PI / 2, 0, 0]).both(ball(0.045, 6), "#1b1b2b", [0.12, 1.12, 0.28]).add(cyl(0.2, 0.2, 0.26, 12), "#2b2f3c", [0, 1.4, 0]).add(cyl(0.32, 0.32, 0.05, 12), "#2b2f3c", [0, 1.27, 0]).add(ring(0.3, 0.075, 14, 6), "#ff4d5f", [0, 0.78, 0], [PI / 2, 0, 0]); },
    pumpkin(n) { n.as("rubber"); for (let i = 0; i < 7; i++) n.add(blob(0.5, 0.8, 0.8, 0.9, 0.9, 8), i % 2 ? "#ff8a1f" : "#ff9d3a", [sin(i * 0.9) * 0.24, 0.42, cos(i * 0.9) * 0.24], [0, i * 0.9, 0]); n.add(cyl(0.05, 0.09, 0.28, 7), "#5a8a3a", [0, 0.94, 0], [0.2, 0, 0.2]).as("glow").both(cone(0.1, 0.16, 3), "#ffd23f", [0.18, 0.54, 0.62], [PI / 2, 0, 0]).add(box(0.36, 0.08, 0.06), "#ffd23f", [0, 0.28, 0.66]); },
    crate(n) { n.as("cloth").add(box(0.9, 0.9, 0.9), "#c98a4a", [0, 0.45, 0]); for (const y of [0.08, 0.82]) n.add(box(0.98, 0.14, 0.98), "#a86a32", [0, y, 0]); for (const s of [1, -1]) n.add(box(0.12, 0.9, 0.98), "#a86a32", [s * 0.43, 0.45, 0]); },
    barrel(n) { n.as("rubber").add(turned([[0.34, 0], [0.44, 0.28], [0.46, 0.5], [0.44, 0.72], [0.34, 1.0], [0, 1.0]], 16), "#a8693a", [0, 0, 0]).as("metal"); for (const y of [0.2, 0.8]) n.add(cyl(0.435, 0.435, 0.08, 16), "#8d96ab", [0, y, 0]); },
    cube(n) { n.as("plastic").add(box(0.9, 0.9, 0.9), "#ffd23f", [0, 0.45, 0]); for (const [x, z, w, d] of [[0, 0.46, 0.3, 0.03], [0.46, 0, 0.03, 0.3], [0, -0.46, 0.3, 0.03], [-0.46, 0, 0.03, 0.3]]) n.add(box(w, 0.3, d), "#ffffff", [x, 0.45, z]); },
    star(n) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.27 : 0.6; s[i ? "lineTo" : "moveTo"](sin(a) * r, cos(a) * r); } const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }); g.translate(0, 0.6, -0.1); n.as([0, 0.3, 0.5]).add(g, "#ffd23f"); },
    lantern(n) { n.as([0, 0.6, 0.7]).add(blob(0.8, 0.86, 0.8, 0.85, 0.85, 14), "#ff4d42", [0, 0.56, 0]).as("rubber").add(cyl(0.24, 0.24, 0.12, 14), "#2b2433", [0, 0.1, 0]).add(cyl(0.24, 0.24, 0.12, 14), "#2b2433", [0, 1.02, 0]).as("gold").add(ball(0.09, 8), "#ffc62e", [0, 1.14, 0]); },
    skull(n) { n.as("cloth").add(blob(0.8, 0.72, 0.86, 0.8, 0.8, 14), "#fff4e0", [0, 0.56, 0]).add(blob(0.5, 0.34, 0.5, 0.6), "#f0dfc4", [0, 0.2, 0.18]).as("eye").both(ball(0.13, 10), "#1b1420", [0.19, 0.56, 0.38], undefined, [1, 1.2, 0.5]); },
    crystal(n, c = "#7fd8ff") { n.as([0.1, 0.12, 0.5]); for (const [x, z, h, r, a] of [[0, 0, 1.2, 0.24, 0], [0.24, 0.1, 0.8, 0.17, -0.35], [-0.24, 0.06, 0.7, 0.16, 0.4], [0.02, -0.24, 0.6, 0.15, 0.1]]) n.add(cyl(0.02, r, h, 5), c, [x, h / 2, z], [0, 0, a]); },
    ember(n) { THING.crystal(n, "#ff7a3f"); },
    coconut(n) { n.as("rubber").add(ball(0.42, 14), "#8a5a34", [0, 0.42, 0], undefined, 1, "#5f3a1f").as("eye"); for (const [x, y] of [[0.1, 0.56], [-0.1, 0.56], [0, 0.4]]) n.add(ball(0.055, 6), "#2c1a10", [x, y, 0.38]); },
    egg(n) { n.as("gloss").add(turned([[0, 0], [0.3, 0.06], [0.42, 0.34], [0.34, 0.72], [0.17, 0.98], [0, 1.04]], 16), "#f4ecd0", [0, 0, 0]); for (let i = 0; i < 6; i++) n.as("cloth").add(ball(0.11, 7), i % 2 ? "#5fb08a" : "#e07a2e", [sin(i * 2.4) * 0.36, 0.26 + (i % 3) * 0.2, cos(i * 2.4) * 0.36], undefined, [1, 1, 0.6]); },
    shell(n) { n.as("gloss"); for (let i = 0; i < 7; i++) n.add(blob(0.17, 0.8, 0.22, 0.8), i % 2 ? "#ffb0c8" : "#ff8fae", [(i - 3) * 0.13, 0.44 - Math.abs(i - 3) * 0.05, 0], [0, 0, -(i - 3) * 0.2]); n.add(ball(0.17, 8), "#fff4f0", [0, 0.12, 0.1]); },
    pot(n) { n.as("cloth").add(turned([[0.24, 0], [0.36, 0.44], [0.42, 0.46], [0.42, 0.56], [0, 0.56]], 14), "#d2703a", [0, 0, 0]).as("rubber").add(blob(0.36, 0.86, 0.36, 0.9), "#5a9a4a", [0, 0.92, 0]).both(blob(0.16, 0.42, 0.16, 0.9), "#5a9a4a", [0.26, 0.98, 0]).add(ball(0.1, 7), "#ff5fa0", [0, 1.36, 0]); },
    brick(n) { n.as("plastic").add(blob(1.0, 0.58, 0.66, 0.08), "#ff4d42", [0, 0.29, 0]); for (const x of [0.25, -0.25]) for (const z of [0.16, -0.16]) n.add(cyl(0.12, 0.12, 0.14, 10), "#ff6a5f", [x, 0.62, z]); },
    gumdrop(n) { n.as("gloss").add(turned([[0.44, 0], [0.42, 0.3], [0.3, 0.66], [0.12, 0.82], [0, 0.84]], 16), "#7fe0a8", [0, 0, 0]); for (let i = 0; i < 9; i++) n.as("cloth").add(ball(0.045, 5), "#ffffff", [sin(i * 2.4) * 0.38, 0.12 + (i % 4) * 0.14, cos(i * 2.4) * 0.38]); },
    gear(n) { n.as([0.8, 0.3, 0]).add(cyl(0.42, 0.42, 0.24, 18), "#d9a441", [0, 0.56, 0], [PI / 2, 0, 0]); for (let i = 0; i < 9; i++) { const a = i * PI * 2 / 9; n.add(box(0.19, 0.22, 0.24), "#d9a441", [sin(a) * 0.48, 0.56 + cos(a) * 0.48, 0], [0, 0, -a]); } n.add(cyl(0.14, 0.14, 0.3, 12), "#5a3a34", [0, 0.56, 0], [PI / 2, 0, 0]); }
  };
  const things = new Map(), thing = (k) => { if (!things.has(k)) { const n = new Net(); THING[k](n); things.set(k, n.geometry()); } return things.get(k); };

  // ---------- small ones that fly: body along z, wings to both sides ----------
  // [body, wings, size, how: 0 bird, 1 butterfly, 2 fish, 3 machine]
  const BIRD = { gull: ["#ffffff", "#e4ebf4", 1, 0], dove: ["#a9b2c8", "#c8d0e0", 0.85, 0], parrot: ["#ff4d42", "#2f9dff", 1, 0], bat: ["#4a3a6a", "#6a5596", 0.95, 0], bee: ["#ffc62e", "#dff4ff", 0.75, 3], pixel: ["#ffd23f", "#ff8a2e", 1, 0], neon: ["#2fe0ff", "#ff3fb0", 0.95, 0], butter: ["#5a3a6a", "#ff8fd0", 0.8, 1], petal: ["#6a3a4a", "#ffd0e4", 0.8, 1], spark: ["#ff8a2e", "#ffd23f", 0.9, 0], finch: ["#ff7a4d", "#8d9ab8", 0.7, 0], fish: ["#ff9d2e", "#ffe14a", 0.95, 2], ptero: ["#e0764a", "#ffb08a", 1.15, 0], paper: ["#ffffff", "#dfe8f8", 1.05, 0], brass: ["#d9a441", "#ffd98a", 0.9, 3], glim: ["#dffbff", "#4fffb0", 0.85, 1] };
  function birdGeo(k) {
    const [c, w, , how] = BIRD[k], n = new Net().as(k === "neon" || k === "glim" || k === "spark" ? [0, 0.4, 1.2] : how === 3 ? [0.4, 0.35, 0.1] : "cloth"); if (k === "pixel") n.add(box(0.3, 0.3, 0.62), c, [0, 0, 0]).add(box(0.12, 0.12, 0.2), "#ff5a3c", [0, 0.02, 0.4]); else if (how === 2) n.add(blob(0.2, 0.42, 0.8, 0.9), c, [0, 0, 0]).add(cone(0.22, 0.34, 4), w, [0, 0, -0.5], [PI / 2, 0, 0], [0.3, 1, 1]); else n.add(blob(how === 1 ? 0.12 : 0.26, how === 1 ? 0.12 : 0.26, 0.72, 0.9), c, [0, 0, 0]).add(ball(how === 1 ? 0.09 : 0.15, 8), c, [0, 0.07, 0.38]); if (!how && k !== "pixel" && k !== "paper") n.as("plastic").add(cone(0.05, 0.18, 6), "#ffb42e", [0, 0.05, 0.56], [PI / 2, 0, 0]);
    const g = n.geometry(), b = g.attributes.position.count, P = [...g.attributes.position.array], N = [...g.attributes.normal.array], C = [...g.attributes.color.array], S = [...g.attributes.surf.array], I = [...g.index.array], W = new Array(b).fill(0), col = new T.Color(w), l = how === 2 ? 0.3 : 0.95, q = how === 1 ? 0.42 : 0.24;
    for (const s of [1, -1]) { const o = P.length / 3; for (const [x, z, f] of [[0.08, q, 0], [0.08, -q, 0], [l * 0.6, q * 1.05, 0.55], [l * 0.55, -q * 1.1, 0.5], [l, how === 1 ? q * 0.9 : -0.02, 1], [l * 0.92, -q * 1.2, 0.95]]) { P.push(s * x, 0.03, z); N.push(0, 1, 0); C.push(col.r, col.g, col.b); S.push(0, 0.7, k === "neon" || k === "glim" ? 1 : 0); W.push(f); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3, o + 3, o + 4, o + 5, o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4); }
    const h = new T.BufferGeometry(); for (const [a, v, z] of [["position", P, 3], ["normal", N, 3], ["color", C, 3], ["surf", S, 3], ["wing", W, 1]]) h.setAttribute(a, new T.Float32BufferAttribute(v, z)); h.setIndex(I); return h;
  }
  // wings beat as fast as `beat` of each bird says (0 = folded)
  let wingMat = null; const time = X.time;
  const wings = () => wingMat || (wingMat = M.surfed(new T.MeshStandardMaterial({ vertexColors: true }), Object.assign((h) => { h.uniforms.time = time; h.vertexShader = "attribute float wing; attribute vec2 beat; uniform float time;\n" + h.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed.y += wing * (sin(time * 19. + beat.y) * .55 + .12) * beat.x; transformed.x *= mix(1., mix(.3, 1., beat.x), step(.01, wing));"); }, { key: "wings" })));

  // what lives where
  const WORLD = {
    beach: { put: ["ball", "cone"], fly: "gull", walk: ["crab"], fans: 7 }, fair: { put: ["pin", "ball"], fly: "dove", walk: ["elephant"], fans: 7 }, snow: { put: ["snowman"], fly: "finch", walk: ["penguin"], fans: 5 }, space: { put: ["star"], fly: "neon", walk: [], fans: 0 },
    jungle: { put: ["coconut", "barrel"], fly: "parrot", walk: ["elephant"], fans: 5 }, spook: { put: ["pumpkin"], fly: "bat", walk: ["ghost"], fans: 4 }, factory: { put: ["cone", "crate"], fly: "bee", walk: ["robot"], fans: 4 }, pixel: { put: ["cube"], fly: "pixel", walk: ["invader"], fans: 0 },
    city: { put: ["neon"], fly: "neon", walk: ["robot"], fans: 6 }, dream: { put: ["star", "ball"], fly: "butter", walk: ["sheep"], fans: 0 }, temple: { put: ["lantern"], fly: "petal", walk: ["drum"], fans: 6 }, lava: { put: ["ember", "skull"], fly: "spark", walk: [], fans: 3 },
    retro: { put: ["neon"], fly: "neon", walk: ["robot"], fans: 5 }, alps: { put: ["snowman", "cone"], fly: "finch", walk: ["penguin"], fans: 6 }, hyper: { put: ["neon"], fly: "bee", walk: [], fans: 0 }, storm: { put: ["barrel", "cone"], fly: "gull", walk: [], fans: 4 },
    desert: { put: ["pot", "crate"], fly: "dove", walk: ["scorpion"], fans: 5 }, reef: { put: ["shell"], fly: "fish", walk: ["jelly"], fans: 0 }, pirate: { put: ["barrel", "crate"], fly: "parrot", walk: ["crab"], fans: 6 }, dino: { put: ["egg", "skull"], fly: "ptero", walk: ["raptor"], fans: 4 },
    toys: { put: ["brick", "ball"], fly: "paper", walk: ["windup"], fans: 0 }, candy: { put: ["gumdrop"], fly: "butter", walk: ["gummy"], fans: 0 }, clock: { put: ["gear"], fly: "brass", walk: ["windup"], fans: 0 }, aurora: { put: ["crystal"], fly: "glim", walk: [], fans: 0 }
  };

  return function (L, theme) {
    const cfg = WORLD[theme] || WORLD.beach, Tk = L.T, R = Tk.ribs[0], G = L.ground, m4 = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), a3 = V(), b3 = V(), wrap = (v) => { v %= Tk.len; return v > Tk.len / 2 ? v - Tk.len : v < -Tk.len / 2 ? v + Tk.len : v; };
    const busy = (s, r) => Tk.hazards.some((h) => h.r === 0 && h.k !== "roll" && h.k !== "slide" && Math.abs(wrap(h.s - s)) < r) || [Tk.pads, Tk.ramps, Tk.jumps, Tk.belts].some((l) => l.some((p) => p.r === 0 && wrap(s - p.s) > -r && wrap(s - p.s) < (p.l || 4) + r)) || Tk.discs.some((p) => Math.abs(wrap(p.c - s)) < p.rad + r) || Tk.boxes.some((b) => Math.abs(wrap(b.s - s)) < r * 0.5);
    const fine = (i, up) => R.ground[i] && !R.loop[i] && R.uy[i] > (up || 0.93) && Math.abs(wrap(R.s[i] - Tk.start + 26)) > 46;

    // ---------- things at the edge ----------
    const kinds = cfg.put.map((k) => ({ k, l: [] })), all = []; let last = -99, side = 1, n = 0;
    for (let i = 0; i < R.n; i++) {
      if (R.s[i] - last < (small ? 62 : 44) || !fine(i) || L.side[i] || busy(R.s[i], 9)) continue; last = R.s[i]; side = Math.abs(R.k[i]) > 1 / 120 ? -Math.sign(R.k[i]) : -side; const g = kinds[n++ % kinds.length], sh = R.sh[i], c = 3 + Math.floor(rnd() * 3), open = side > 0 ? !R.er[i] : !R.el[i];
      for (let j = 0; j < c; j++) { const s = R.s[i] + j * 1.9, d = side * (sh > 2 ? R.hw[i] + 0.7 + (j % 2) * Math.min(1.3, sh - 2) : R.hw[i] - (open ? 1.5 : 0.9) - (j % 2) * 0.8), p = Tk.place(0, s, d, 0.02, {}); if (Tk.ribs.slice(1).some((Q) => { for (let k = 0; k < Q.n; k += 3) if ((Q.x[k] - p.x) ** 2 + (Q.z[k] - p.z) ** 2 < (Q.hw[k] + 1) ** 2) return true; return false; })) continue;
        const o = { x: p.x, y: p.y, z: p.z, a: rnd() * 6.28, hx: p.x, hy: p.y, hz: p.z, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wz: 0, t: 0, on: 0, s: 1 }; g.l.push(o); all.push(o); }
    }
    for (const g of kinds) if (g.l.length) { g.m = new T.InstancedMesh(thing(g.k), cloth, g.l.length); g.m.userData.keep = true; g.m.castShadow = g.m.receiveShadow = true; g.m.frustumCulled = false; g.new = true; L.root.add(g.m); }
    function put(o, m, i) { q4.setFromEuler(e3.set(o.rx, o.a + o.ry, o.rz)); m.setMatrixAt(i, m4.compose(a3.set(o.x, o.y, o.z), q4, b3.setScalar(o.s))); }
    function kick(o, k, i, eye) { // off it goes
      const f = 0.75 + rnd() * 0.5, v = Math.max(6, Math.abs(k.v)); o.on = 1; o.t = 0; o.vx = k.hx * v * f + (rnd() - 0.5) * 9; o.vz = k.hz * v * f + (rnd() - 0.5) * 9; o.vy = 5 + v * 0.2 + rnd() * 5; o.wx = (rnd() - 0.5) * 22; o.wz = (rnd() - 0.5) * 22; const d = Math.hypot(o.x - eye.x, o.z - eye.z);
      if (d < 60) for (let j = 0; j < 5; j++) dust.add(o.x, o.y + 0.4, o.z, (rnd() - 0.5) * 6, 1.5 + rnd() * 2, (rnd() - 0.5) * 6, 0.5, 0.4, 1.4, L.st.dust, 0.5, 2, 1.5); if (L.onKnock) L.onKnock(i, d);
    }
    function throwAll(dt, race, eye) {
      for (const g of kinds) { if (!g.m) continue; let moved = g.new; g.new = false;
        g.l.forEach((o, i) => {
          if (!o.on) { for (const k of race.karts) if (k.resc <= 0 && !(k.air && k.h > 1.2) && (k.x - o.x) ** 2 + (k.z - o.z) ** 2 < 2.3 && Math.abs(k.y - o.y) < 1.6 && Math.abs(k.v) > 2) { kick(o, k, k.i, eye); break; } if (!o.on) { if (moved) put(o, g.m, i); return; } }
          moved = true; o.t += dt;
          if (o.on === 1) { o.vy -= 24 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.wx * dt; o.rz += o.wz * dt; const e = G.edge(o.x, o.z), f = e < 0.5 && Math.abs(o.y - o.hy) < 5 ? o.hy + 0.3 : G.at(o.x, o.z) + 0.3; if (o.y < f && o.vy < 0 && f > -900) { o.y = f; o.vy *= -0.42; const q = Math.exp(-dt * 3) * 0.72; o.vx *= q; o.vz *= q; o.wx *= 0.6; o.wz *= 0.6; if (Math.abs(o.vy) < 1.4) o.vy = 0; } if (o.t > 5) { o.s = Math.max(0, 1 - (o.t - 5) * 2.5); if (!o.s) { o.on = 2; o.t = 0; } } }
          else if (o.t > 5 && !race.karts.some((k) => (k.x - o.hx) ** 2 + (k.z - o.hz) ** 2 < 500)) { o.x = o.hx; o.y = o.hy; o.z = o.hz; o.rx = o.rz = 0; const f = (o.t - 5) / 0.45; o.s = f < 1 ? f * (1 + 0.5 * sin(f * PI)) : 1; if (f >= 1) o.on = 0; }
          put(o, g.m, i); });
        if (moved) g.m.instanceMatrix.needsUpdate = true; }
    }

    // ---------- birds on the road ----------
    const [, , size, how] = BIRD[cfg.fly], flocks = []; let bm = null; last = -99;
    for (let i = 0; i < R.n; i += 3) { if (R.s[i] - last < (small ? 230 : 150) || !fine(i) || Math.abs(R.k[i]) > 1 / 70 || busy(R.s[i], 13)) continue; last = R.s[i] + rnd() * 40; const l = []; for (let j = 0; j < (small ? 6 : 9); j++) { const p = Tk.place(0, R.s[i] + (rnd() - 0.5) * 9, (rnd() - 0.5) * R.hw[i] * 1.5, how === 2 ? 1 + rnd() * 1.6 : how === 1 ? 0.7 + rnd() * 1.3 : 0.24, {}); l.push({ hx: p.x, hy: p.y, hz: p.z, x: p.x, y: p.y, z: p.z, a: rnd() * 6.28, p: rnd() * 6.28, vx: 0, vy: 0, vz: 0, b: 0, s: 1 }); } flocks.push({ l, on: 0, t: 0, x: R.x[i], y: R.y[i], z: R.z[i] }); }
    const birds = flocks.flatMap((f) => f.l), beat = new Float32Array(birds.length * 2);
    if (birds.length) { const g = birdGeo(cfg.fly); g.setAttribute("beat", new T.InstancedBufferAttribute(beat, 2).setUsage(T.DynamicDrawUsage)); bm = new T.InstancedMesh(g, wings(), birds.length); bm.userData.own = true; bm.castShadow = true; bm.frustumCulled = false; L.root.add(bm); }
    function flutter(dt, t, race) {
      if (!bm) return; let i = 0;
      for (const f of flocks) {
        f.t += dt; let near = 1e9, who = null; for (const k of race.karts) { const d = (k.x - f.x) ** 2 + (k.z - f.z) ** 2 + (k.y - f.y) ** 2 * 2; if (d < near) { near = d; who = k; } }
        if (!f.on && near < (how === 2 ? 420 : 720) && Math.abs(who.v) > 4) { f.on = 1; f.t = 0; for (const b of f.l) { const dx = b.x - who.x, dz = b.z - who.z, l = Math.hypot(dx, dz) || 1; b.vx = who.hx * 9 + dx / l * 5 + (rnd() - 0.5) * 9; b.vz = who.hz * 9 + dz / l * 5 + (rnd() - 0.5) * 9; b.vy = (how === 2 ? 3 : 7) + rnd() * 5; b.w = rnd() * 0.22; } }
        else if (f.on === 1 && f.t > 6) { f.on = 2; f.t = 0; } else if (f.on === 2 && f.t > 4 && near > 4200) { f.on = 0; f.t = 0; for (const b of f.l) { b.x = b.hx; b.y = b.hy; b.z = b.hz; b.b = 0; } }
        for (const b of f.l) {
          if (f.on === 1 && f.t > b.w) { b.vy += (2.2 - b.vy) * dt * 0.9; const w = dt * 0.5, c = cos(w), s = sin(w), x = b.vx * c - b.vz * s; b.vz = b.vx * s + b.vz * c; b.vx = x; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.b = Math.min(1, b.b + dt * 6); b.a = Math.atan2(b.vx, b.vz); b.s = clamp((6 - f.t) * 1.5, 0, 1); }
          else if (!f.on) { b.s = Math.min(1, b.s + dt * 1.6); if (how) { b.b = how === 3 ? 1 : 0.7; b.x = b.hx + sin(t * 0.7 + b.p) * 0.8; b.z = b.hz + cos(t * 0.6 + b.p * 2) * 0.8; b.y = b.hy + sin(t * 1.7 + b.p) * 0.25 + (how === 3 ? 0.6 : 0); b.a = t * 0.7 + b.p; } else { b.b = 0; b.y = b.hy + Math.max(0, sin(t * 5 + b.p) - 0.75) * 0.6; b.a += (sin(t * 0.8 + b.p) > 0.97 ? dt * 5 : 0); } }
          beat[i * 2] = b.b * (how === 1 ? 1.7 : 1); beat[i * 2 + 1] = b.p * 3; q4.setFromEuler(e3.set(f.on === 1 ? -0.25 : 0, b.a, 0)); bm.setMatrixAt(i++, m4.compose(a3.set(b.x, b.y, b.z), q4, b3.setScalar(b.s * size * 1.15 || 0.0001))); }
      }
      bm.instanceMatrix.needsUpdate = true; bm.geometry.attributes.beat.needsUpdate = true;
    }

    // ---------- animals that stroll along behind the fence ----------
    const walkers = []; if (cfg.walk.length) for (let t = 0; t < 90 && walkers.length < (small ? 2 : 5); t++) {
      const i = Math.floor(rnd() * R.n), s = rnd() < 0.5 ? 1 : -1, len = 26, w = R.hw[i] + R.sh[i] + 5 + rnd() * 4; if (!fine(i, 0.96) || Math.abs(R.k[i]) > 1 / 90 || walkers.some((x) => Math.abs(wrap(x.s0 - R.s[i])) < 90)) continue; let ok = true, y0 = null; for (let k = -len; k <= len; k += 6) { const p = Tk.place(0, R.s[i] + k, s * w, 0, {}), y = G.at(p.x, p.z); if (G.edge(p.x, p.z) < 2.6 || L.keep(p.x, p.z) || (L.st.water !== undefined && y < L.st.water + 0.3) || Math.abs(y - p.y) > 5 || (y0 !== null && Math.abs(y - y0) > 1.6)) { ok = false; break; } y0 = y; }
      if (!ok) continue; const look = cfg.walk[walkers.length % cfg.walk.length], m = M.hazard(look), g = new T.Group(); g.add(m); m.traverse((x) => { x.castShadow = true; }); g.scale.setScalar(look === "elephant" ? 0.9 : 0.8 + rnd() * 0.35); L.root.add(g); walkers.push({ g, m, look, s0: R.s[i], d: s * w, len, v: look === "elephant" ? 2 : 3.4 + rnd() * 1.6, p: rnd() * 60, a: [0, 0, 0, 1, 0, 1], h: { k: "cross", look }, joy: 0 });
    }
    function stroll(dt, t, race, eye) {
      for (const w of walkers) { const T4 = w.len * 4 / w.v, f = ((t + w.p) % T4) / T4, u = f < 0.5 ? f * 4 - 1 : 3 - f * 4, dir = f < 0.5 ? 1 : -1, p = Tk.place(0, w.s0 + u * w.len, w.d, 0, w.q || (w.q = {})); w.g.visible = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < 19000; if (!w.g.visible) continue;
        const near = race.karts.some((k) => (k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 380); w.joy += ((near ? 1 : 0) - w.joy) * Math.min(1, dt * 4); w.g.position.set(p.x, G.at(p.x, p.z) + w.joy * Math.abs(sin(t * 8 + w.p)) * 1.1, p.z); w.g.rotation.y = Math.atan2(p.tz, -p.tx); w.a[5] = dir; w.a[4] = f; M.pose(w.m, w.h, w.a, t + w.p); }
    }

    // ---------- people along the road ----------
    if (cfg.fans && crowd) { let c = 0; last = -99; for (let i = 0; i < R.n && c < (small ? Math.ceil(cfg.fans / 2) : cfg.fans); i += 4) { if (R.s[i] - last < Tk.len / (cfg.fans + 2) || !fine(i, 0.9) || R.deck[i]) continue; const s = Math.abs(R.k[i]) > 1 / 200 ? -Math.sign(R.k[i]) : rnd() < 0.5 ? 1 : -1, spots = []; for (let j = 0; j < 12; j++) { const p = Tk.place(0, R.s[i] + (j % 6) * 1.35 + (j > 5 ? 0.6 : 0), s * (R.hw[i] + R.sh[i] + 3 + (j > 5 ? 1.5 : 0)), 0, {}), y = G.at(p.x, p.z); if (G.edge(p.x, p.z) < 1.2 || L.keep(p.x, p.z) || Math.abs(y - p.y) > 2.4 || (L.st.water !== undefined && y < L.st.water + 0.2)) continue; spots.push([p.x, y - 0.05, p.z, Math.atan2(-p.rx * s, -p.rz * s)]); } if (spots.length < 6) continue; last = R.s[i]; c++; crowd(L, spots); } }

    // ---------- fireworks: over the start, or around somebody ----------
    let party = 0, next = 0; const COL = ["#ff5fa8", "#ffe14a", "#5fe0ff", "#9dff6a", "#c78bff", "#ff9d2e"];
    function shoot(dt, eye) { if (party <= 0) return; party -= dt; next -= dt; if (next > 0) return; next = 0.16 + rnd() * 0.3; const a = rnd() * 6.28, d = 26 + rnd() * 34, x = eye.x + sin(a) * d, z = eye.z + cos(a) * d, y = eye.y + 14 + rnd() * 16, c = COL[Math.floor(rnd() * 6)], c2 = COL[Math.floor(rnd() * 6)], N = small ? 26 : 46, v = 9 + rnd() * 7; for (let i = 0; i < N; i++) { const u = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - u * u), b = i * 2.4; fire.add(x, y, z, cos(b) * r * v, u * v, sin(b) * r * v, 0.9 + rnd() * 0.5, 1.3, 0.12, i % 3 ? c : c2, 1, 5, 1.4); } if (L.onBang) L.onBang(d); }

    return { step(dt, t, race, eye) { throwAll(dt, race, eye); flutter(dt, t, race); stroll(dt, t, race, eye); shoot(dt, eye); }, party: (s) => { party = Math.max(party, s); }, count: () => ({ things: all.length, birds: birds.length, walkers: walkers.length }) };
  };
};
