// The land of Würmer: what is solid. Shared by the engine (also on the server), the simulation and the browser. No DOM.
//
// Everything here must come out the same on every device to the last bit: only + - * / and Math.sqrt/floor/imul, sine from a table made of these.
// A land is made from a seed: hills, islands, caves (blobs added and taken away), then things that stand on it (trees, snowmen ...). What the
// game does to it later is a flat list of cuts [x, y, r] (a hole; r < 0: a girder with turn -r - 1), so a state stays small.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WuermerLand = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const H = 1000, SEA = 925;            // height of a land, where the water stands at first
  const EARTH = 1, STUFF = 2, IRON = 3; // what a point is made of (0: air)

  // ---------- numbers that are the same everywhere ----------
  const TURN = 4096, SIN = new Float64Array(TURN); // a whole turn has 4096 steps: 0 right, 1024 down, 2048 left, 3072 up
  { const q = TURN / 4, f = (x) => { let s = x, t = x; for (let n = 1; n < 12; n++) { t = -t * x * x / ((2 * n) * (2 * n + 1)); s += t; } return s; }; for (let i = 0; i <= q; i++) { const v = i === q ? 1 : f(i / TURN * 6.283185307179586); SIN[i] = v; if (i) SIN[2 * q - i] = v; if (i || 1) SIN[(2 * q + i) % TURN] = i ? -v : 0; if (i) SIN[(4 * q - i) % TURN] = -v; } SIN[0] = SIN[2 * q] = 0; }
  const sin = (a) => SIN[a & 4095], cos = (a) => SIN[(a + 1024) & 4095];
  // random numbers with their state in an object: { rnd }
  function rand(o) { o.rnd = (o.rnd + 0x6D2B79F5) | 0; let t = Math.imul(o.rnd ^ (o.rnd >>> 15), 1 | o.rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const between = (o, a, b) => a + (b - a) * rand(o), pick = (o, l) => l[Math.floor(rand(o) * l.length)];
  function noise(o, step) { const v = []; for (let i = 0; i < 64; i++) v.push(rand(o)); return (x) => { const f = x / step + 64, i = Math.floor(f), t = f - i, s = t * t * (3 - 2 * t); return v[i & 63] * (1 - s) + v[(i + 1) & 63] * s; }; }

  // ---------- painting into the mask ----------
  function poly(M, p, v) { // p: [x, y, x, y ...]; v: what it becomes
    let lo = 1e9, hi = -1e9; const n = p.length / 2; for (let i = 0; i < n; i++) { if (p[2 * i + 1] < lo) lo = p[2 * i + 1]; if (p[2 * i + 1] > hi) hi = p[2 * i + 1]; }
    const xs = []; for (let y = Math.max(0, Math.floor(lo)); y <= Math.min(H - 1, Math.floor(hi) + 1); y++) {
      xs.length = 0; const yc = y + 0.5; for (let i = 0, j = n - 1; i < n; j = i++) { const y0 = p[2 * j + 1], y1 = p[2 * i + 1]; if ((y0 > yc) !== (y1 > yc)) xs.push(p[2 * j] + (yc - y0) * (p[2 * i] - p[2 * j]) / (y1 - y0)); }
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.max(0, Math.floor(xs[i] + 0.5)), b = Math.min(M.w - 1, Math.floor(xs[i + 1] - 0.5)); for (let x = a, k = y * M.w + a; x <= b; x++, k++) if (v !== STUFF || M.m[k] === 0) M.m[k] = v; }
    }
  }
  function ell(M, cx, cy, rx, ry, v) { for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(H - 1, Math.floor(cy + ry) + 1); y++) { const d = (y + 0.5 - cy) / ry, q = 1 - d * d; if (q <= 0) continue; const s = rx * Math.sqrt(q), a = Math.max(0, Math.floor(cx - s + 0.5)), b = Math.min(M.w - 1, Math.floor(cx + s - 0.5)); for (let x = a, k = y * M.w + a; x <= b; x++, k++) if (v !== STUFF || M.m[k] === 0) M.m[k] = v; } }
  // a round lump with an uneven edge; flat: how much of its upper half is cut away (floating islands are flat on top)
  function lump(M, o, cx, cy, rx, ry, rough, v, flat = 0) { const f = noise(o, 5), p = [], n = 44; for (let i = 0; i < n; i++) { const a = Math.floor(i * TURN / n), q = 1 + rough * (f(i < n / 2 ? i : n - i) - 0.5) * 2; let y = sin(a) * ry * q; if (y < 0) y *= 1 - flat; p.push(cx + cos(a) * rx * q, cy + y); } poly(M, p, v); }
  const box = (M, cx, cy, l, h, turn, v) => { const c = cos(turn), s = sin(turn), a = l / 2, b = h / 2; poly(M, [cx - a * c + b * s, cy - a * s - b * c, cx + a * c + b * s, cy + a * s - b * c, cx + a * c - b * s, cy + a * s + b * c, cx - a * c - b * s, cy - a * s + b * c], v); };

  // ---------- worlds ----------
  // g: gravity, grip: how fast somebody who slides comes to rest, stuff: what stands around, wild: how rough the hills are
  const WORLDS = {
    wiese: { n: "Wiesental", g: 0.24, stuff: ["baum", "baum", "busch", "heu", "zaun"] },
    wueste: { n: "Wüste", g: 0.24, stuff: ["kaktus", "kaktus", "fels", "knochen"] },
    eis: { n: "Eisland", g: 0.24, slip: 1, stuff: ["tanne", "tanne", "schneemann", "iglu"] },
    pilz: { n: "Pilzwald", g: 0.24, stuff: ["pilz", "pilz", "pilz2", "farn"] },
    zucker: { n: "Zuckerland", g: 0.24, stuff: ["lolli", "lolli", "stange", "donut", "kuchen"] },
    spuk: { n: "Friedhof", g: 0.24, stuff: ["grab", "grab", "kahl", "kuerbis"] },
    mond: { n: "Mond", g: 0.13, stuff: ["krater", "rakete", "kristall", "kristall"] }
  };
  const LIST = Object.keys(WORLDS);
  // what stands there: [width needed, solid parts relative to its foot (x right, y up), size 1]. "c" circle x y r, "e" ellipse x y rx ry, "p" polygon. scene.js draws the same shapes
  const STUFFS = {
    baum: [34, [["p", -9, 0, 9, 0, 6, 62, -6, 62], ["c", 0, 92, 38], ["c", -28, 74, 25], ["c", 28, 74, 25], ["c", 0, 120, 25]]], busch: [40, [["c", 0, 14, 20], ["c", -20, 9, 15], ["c", 20, 9, 15]]], heu: [30, [["c", 0, 21, 23]]], zaun: [62, [["p", -40, 0, -34, 0, -34, 34, -40, 34], ["p", -3, 0, 3, 0, 3, 34, -3, 34], ["p", 34, 0, 40, 0, 40, 34, 34, 34], ["p", -42, 20, 42, 20, 42, 26, -42, 26], ["p", -42, 8, 42, 8, 42, 14, -42, 14]]],
    kaktus: [22, [["p", -10, 0, 10, 0, 10, 84, -10, 84], ["c", 0, 84, 10], ["p", -34, 30, -8, 30, -8, 42, -34, 42], ["p", -38, 34, -26, 34, -26, 66, -38, 66], ["c", -32, 66, 6], ["c", -32, 36, 6], ["p", 8, 42, 32, 42, 32, 54, 8, 54], ["p", 24, 46, 36, 46, 36, 74, 24, 74], ["c", 30, 74, 6], ["c", 30, 48, 6]]], fels: [46, [["p", -40, 0, 42, 0, 34, 30, 12, 46, -20, 40, -36, 22]]], knochen: [70, [["p", -52, 0, -44, 0, -40, 40, -50, 44], ["p", -22, 0, -14, 0, -10, 56, -20, 58], ["p", 8, 0, 16, 0, 20, 56, 10, 58], ["p", 38, 0, 46, 0, 46, 40, 36, 42], ["p", -54, 38, 50, 38, 40, 58, -40, 60]]],
    tanne: [30, [["p", -7, 0, 7, 0, 7, 24, -7, 24], ["p", -44, 20, 44, 20, 0, 66], ["p", -36, 48, 36, 48, 0, 94], ["p", -26, 76, 26, 76, 0, 124]]], schneemann: [28, [["c", 0, 22, 25], ["c", 0, 58, 19], ["c", 0, 86, 14], ["p", -13, 96, 13, 96, 11, 116, -11, 116]]], iglu: [58, [["e", 0, 0, 52, 46], ["p", 40, 0, 74, 0, 74, 26, 40, 30]]],
    pilz: [26, [["p", -12, 0, 12, 0, 8, 66, -8, 66], ["e", 0, 62, 56, 36], ["p", -40, 40, 40, 40, 40, 58, -40, 58]]], pilz2: [20, [["p", -7, 0, 7, 0, 5, 38, -5, 38], ["e", 0, 40, 30, 20]]], farn: [34, [["p", -6, 0, 6, 0, 4, 40, -4, 40], ["c", -14, 40, 12], ["c", 14, 46, 12]]],
    lolli: [18, [["p", -4, 0, 4, 0, 4, 62, -4, 62], ["c", 0, 88, 32]]], stange: [40, [["p", -26, 0, -14, 0, -14, 78, -26, 78], ["c", -20, 78, 6], ["c", -10, 92, 12], ["c", 8, 92, 11], ["p", 8, 66, 20, 66, 20, 88, 8, 92]]], donut: [44, [["c", 0, 36, 38]]], kuchen: [52, [["p", -44, 0, 44, 0, 44, 48, -44, 48], ["p", -28, 48, 28, 48, 28, 78, -28, 78], ["c", 0, 84, 10]]],
    grab: [26, [["p", -20, 0, 20, 0, 20, 40, -20, 40], ["c", 0, 40, 20]]], kahl: [24, [["p", -10, 0, 10, 0, 6, 74, -6, 74], ["p", -4, 58, 4, 66, -36, 106, -42, 100], ["p", -4, 66, 5, 58, 40, 96, 34, 104], ["p", -5, 70, 5, 70, 8, 122, 2, 122]]], kuerbis: [34, [["e", 0, 22, 32, 25]]],
    krater: [40, [["p", -42, 0, 42, 0, 30, 18, 20, 12, -20, 12, -30, 18]]], rakete: [36, [["p", -18, 14, 18, 14, 18, 84, -18, 84], ["p", -18, 84, 18, 84, 0, 126], ["p", -34, 0, -16, 16, -16, 50, -34, 22], ["p", 34, 0, 16, 16, 16, 50, 34, 22], ["p", -10, 6, 10, 6, 10, 16, -10, 16]]], kristall: [26, [["p", -16, 0, 12, 0, 8, 56, -6, 74], ["p", 4, 0, 26, 0, 34, 40, 22, 46], ["p", -12, 0, -26, 0, -38, 34, -26, 42]]]
  };

  // ---------- making a land ----------
  // the top of the ground at x below y (or H when there is none), free: so much air above it is needed
  function floorAt(M, x, from = 0) { x = Math.floor(x); if (x < 0 || x >= M.w) return H; for (let y = Math.max(0, Math.floor(from)), k = y * M.w + x; y < H; y++, k += M.w) if (M.m[k]) return y; return H; }
  function create(seed, world, w) {
    const o = { rnd: seed | 0 }, M = { w, m: new Uint8Array(w * H), stuff: [] }, T = WORLDS[world], kind = Math.floor(rand(o) * 5), mid = w / 2;
    const hills = (x0, x1, base, amp) => { // a piece of mainland that comes out of the sea and goes back into it
      const a = noise(o, between(o, 330, 460)), b = noise(o, 150), c = noise(o, 56), p = []; for (let x = x0; x <= x1; x += 8) { const e = Math.min(1, (x - x0) / 120, (x1 - x) / 120), q = e * (2 - e); p.push(x, H + 60 - q * (H + 60 - (base - amp * (a(x) * 1.1 + b(x) * 0.42 + c(x) * 0.14 - 0.62)))); } p.push(x1, H + 60, x0, H + 60); poly(M, p, EARTH); };
    const edge = 90;
    if (kind === 0) hills(edge, w - edge, 640, 470); // one big island
    else if (kind === 1) { const gap = between(o, 60, 110), c = mid + between(o, -120, 120); hills(edge, c - gap, 650, 440); hills(c + gap, w - edge, 650, 440); lump(M, o, c, between(o, 420, 500), 130, 46, 0.25, EARTH, 0.55); } // two, with something floating between
    else if (kind === 2) { hills(edge, w - edge, 760, 300); const n = Math.floor(w / 480); for (let i = 0; i < n; i++) lump(M, o, edge + 110 + (w - 2 * edge - 220) * (i + 0.5) / n + between(o, -60, 60), between(o, 300, 470), between(o, 110, 175), between(o, 55, 85), 0.28, EARTH, 0.6); } // low, with floating islands
    else if (kind === 3) { hills(edge, w - edge, 500, 420); } // high, with caves
    else { const n = 3, l = (w - 2 * edge) / n; for (let i = 0; i < n; i++) hills(edge + i * l + (i ? 34 : 0), edge + (i + 1) * l - (i < n - 1 ? 34 : 0), i === 1 ? 560 : 680, 430); } // three
    // caves and bites: they make overhangs. A little water gap at the bottom of a cave is fine
    const holes = kind === 3 ? Math.floor(w / 300) : Math.floor(w / 620); for (let i = 0; i < holes; i++) { const x = between(o, 260, w - 260), top = floorAt(M, x); if (top > 780) continue; const deep = kind === 3 ? between(o, 70, 230) : between(o, 40, 130); lump(M, o, x, top + deep, between(o, 70, 150), between(o, 34, 60), 0.35, 0); }
    if (kind === 3) { const x = between(o, 400, w - 400); lump(M, o, x, 640, between(o, 220, 330), 60, 0.4, 0); }
    // no crumbs: whatever is thinner than a few points stays, it breaks soon enough. Things that stand around
    const want = Math.floor(w / 230), used = []; for (let i = 0; i < want * 6 && used.length < want; i++) {
      const x = Math.floor(between(o, 150, w - 150)), k = pick(o, T.stuff), big = between(o, 0.8, 1.25), half = STUFFS[k][0] * big * 0.6, y = floorAt(M, x), l = floorAt(M, x - half), r = floorAt(M, x + half);
      if (y > SEA - 90 || y < 130 || Math.abs(l - y) > half * 0.5 || Math.abs(r - y) > half * 0.5 || used.some((u) => Math.abs(u - x) < 120)) continue;
      used.push(x); M.stuff.push([k, x, Math.max(y, l, r) + 4, Math.round(big * 100) / 100, rand(o) < 0.5 ? -1 : 1]);
    }
    for (const [k, x, y, s, f] of M.stuff) for (const [t, ...a] of STUFFS[k][1]) { if (t === "c") ell(M, x + a[0] * s * f, y - a[1] * s, a[2] * s, a[2] * s, STUFF); else if (t === "e") ell(M, x + a[0] * s * f, y - a[1] * s, a[2] * s, a[3] * s, STUFF); else { const p = []; for (let i = 0; i < a.length; i += 2) p.push(x + a[i] * s * f, y - a[i + 1] * s); poly(M, p, STUFF); } }
    return M;
  }
  // one change: a hole or a girder
  const GIRDER = [104, 14];
  function cut(M, x, y, r) { if (r >= 0) ell(M, x, y, r, r, 0); else box(M, x, y, GIRDER[0], GIRDER[1], (-r - 1) * 256, IRON); }

  // the land of a state: made once, then only the new cuts
  const made = new Map();
  function of(seed, world, w, cuts) {
    const key = `${seed}/${world}/${w}`; let B = made.get(key); if (!B) { B = create(seed, world, w); made.set(key, B); while (made.size > 3) made.delete(made.keys().next().value); }
    const M = { w, m: B.m.slice(), stuff: B.stuff, n: 0 }; for (let i = 0; i < cuts.length; i += 3) cut(M, cuts[i], cuts[i + 1], cuts[i + 2]); return M;
  }
  // places where somebody can stand: [x, y of the ground]. Air above, not too steep, not at the water
  function places(M, free = 46) {
    const l = []; for (let x = 110; x < M.w - 110; x += 13) { let air = free; for (let y = 60, k = 60 * M.w + x; y < SEA - 46; y++, k += M.w) { if (M.m[k]) { if (air >= free) { const a = floorAt(M, x - 9, y - 14), b = floorAt(M, x + 9, y - 14); if (Math.abs(a - y) < 11 && Math.abs(b - y) < 11) l.push([x, y]); } air = 0; } else air++; } }
    return l;
  }
  return { H, SEA, EARTH, STUFF, IRON, TURN, sin, cos, rand, between, pick, noise, WORLDS, LIST, STUFFS, GIRDER, create, cut, of, places, floorAt };
});
