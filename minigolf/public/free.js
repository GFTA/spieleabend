// Minigolf: free holes. Not laid from blocks like the others (course.js), but drawn: places of any shape and height, beams along their edges, wedges
// and machines, all in ONE landscape. Every hole is designed from its stroke: tee, bank and cup first, the walls around them last.
// Only + - * / and Math.sqrt (floor, min, max), like course.js: server and browsers must build the same hole. No DOM.
//
// SITE.holes[i]: { name, par, place: [x, z, turn], tee: [x, z, look (turns, 0 = north, clockwise)], cup: [x, z, region], floors, walls, wedges, stones, lifts, way, hints }
//   floors: { id, y } flat or { id, ramp: [[x, z], [x, z], y0, y1] } (from, to), out: outline (any shape), grid: how the squares are turned
//   walls: { on: floor, pts, kind: "log" | "board" }: beams beside the line, on its left side when one walks along it · faces: { on, pts } an edge without a beam that holds from below
//   wedges: { on, pts: [a, b], back: corner } a cushion from a to b · stones: { on, at, r } a millstone lying on the lane
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"));
  else root.MinigolfFree = factory(root.MinigolfCourse);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";
  const { R, sinT, cosT } = C, LOG = 0.15, HIGH = 0.3;

  const SITE = {
    id: "muehltal", ground: -0.12,
    stream: { w: 1.7, pts: [[-5.4, -40], [-4.6, -26], [-4.1, -14], [-4.1, -3], [-3.4, 4], [0.5, 9.5], [4, 15], [5, 30]] },
paths: [[[-15.2, 8], [-15.5, 4]], [[-9.2, -13.5], [-6.5, -16.2], [-1.8, -17], [4, -16.6], [8.6, -13.6], [9, -7], [8.95, -1], [10.6, 2.6]], [[19.6, 5], [17, 8], [9, 7.6], [3, 5], [0.3, 2.2]]],
    holes: [
      { // one bank around the corner: the wedge fills only half of it, so one has to aim at it
        name: "Der Mühlstein", par: 2, place: [-15.5, 1, 0], tee: [0, 0, 0], cup: [4.53, -11.95, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.75, 2.4], [1.75, 2.4], [1.75, -7.99], [7.37, -11.235], [5.62, -14.266], [-1.75, -10.01]] }],
        walls: [{ on: "a", closed: 1, pts: [[-1.75, 2.4], [1.75, 2.4], [1.75, -7.99], [7.37, -11.235], [5.62, -14.266], [-1.75, -10.01]] }],
        wedges: [{ on: "a", pts: [[-1.75, -8.11], [-0.105, -10.96]], back: [-1.75, -10.01] }],
        stones: [{ on: "a", at: [1.0, -9.35], r: 0.55 }],
        hints: [[-0.93, -9.53], [0.4, -9.9]]
      },
      { // a wide lane around the mill pond, over a hump bridge, the cup lies on the other bank. Beside the tee, a little behind it, an old broken
        // jetty sticks out into the water: it looks like scenery, but with enough speed a ball flies over the gap
        name: "Rund um den Teich", par: 3, place: [12.4, -2, 0], tee: [0, 0, 0], cup: [7.2, -0.6, "east"],
        floors: [
          { id: "west", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -6], [1.9, -6], [1.9, -9.2], [-1.6, -9.2]] },
          { id: "up", ramp: [[1.9, -7], [3.6, -7], 0, 0.45], out: [[1.9, -6], [3.6, -6], [3.6, -9.2], [1.9, -9.2]] },
          { id: "down", ramp: [[3.6, -7], [5.3, -7], 0.45, 0], out: [[3.6, -6], [5.3, -6], [5.3, -9.2], [3.6, -9.2]] },
          { id: "east", y: 0, out: [[5.3, -6], [5.6, -6], [5.6, 5.2], [8.8, 5.2], [8.8, -9.2], [5.3, -9.2]] },
          { id: "jetty", ramp: [[1.58, 0.543], [3.05, 1.048], 0, 0.2], wood: 0.16, old: 1, out: [[1.554, 0.619], [1.606, 0.467], [3.076, 0.972], [3.024, 1.124]] },
          { id: "stump", ramp: [[4.05, 1.391], [5.63, 1.934], 0.03, 0], wood: 0.24, old: 1, out: [[4.011, 1.504], [4.089, 1.278], [5.669, 1.821], [5.591, 2.047]] }
        ],
        walls: [
          { on: "west", pts: [[1.6, 0.2], [1.6, -6], [1.9, -6]] }, { on: "up", pts: [[1.9, -6], [3.6, -6]] }, { on: "down", pts: [[3.6, -6], [5.3, -6]] }, { on: "east", pts: [[5.3, -6], [5.6, -6], [5.6, 1.58]] },
          { on: "east", pts: [[5.6, 2.29], [5.6, 5.2], [8.8, 5.2], [8.8, -9.2], [5.3, -9.2]] }, { on: "down", pts: [[5.3, -9.2], [3.6, -9.2]] }, { on: "up", pts: [[3.6, -9.2], [1.9, -9.2]] }, { on: "west", pts: [[1.9, -9.2], [-1.6, -9.2], [-1.6, 2.4], [1.6, 2.4], [1.6, 0.9]] }
        ],
        wedges: [{ on: "west", pts: [[-1.6, -7.4], [0.2, -9.2]], back: [-1.6, -9.2] }, { on: "east", pts: [[7, -9.2], [8.8, -7.4]], back: [8.8, -9.2] }, { on: "east", pts: [[8.255, 3.17], [8.745, 2.67]], back: [8.8, 3.25] }],
        ponds: [[[1.98, -5.62], [5.22, -5.62], [5.22, 4.9], [1.98, 4.9]], [[3, -9.58], [4.2, -9.58], [4.6, -14], [3.4, -14]]],
        cut: { aim: [1.6, 0.55], floors: ["jetty", "stump"], near: 5.5 }, hints: [[-0.7, -8.3], [7.9, -8.3], [7.2, -3]]
      },
      { // the wheel is the way: it lifts the ball to a gallery that runs back to the tee, one storey higher. From the gallery a narrow chute for sacks
        // leans down beside the tee; up it goes, too: too weak and the ball comes back, too hard and it shoots over the open loading edge
        name: "Das Mühlrad", par: 3, place: [0, -1.3, 0], tee: [0, 0, 0], cup: [6.2, -6.2, "gallery"],
        floors: [
          { id: "yard", y: 0, out: [[-1.75, 2.4], [1.75, 2.4], [1.75, -5.2], [-1.75, -5.2]] },
          { id: "gallery", y: 1.15, out: [[-1.75, -6.6], [4.6, -6.6], [4.6, 2.9], [7.6, 2.9], [7.6, -10], [-1.75, -10]] },
          { id: "chute", ramp: [[1.72, 0.49], [4.62, 1.32], 0, 1.15], wood: 0.18, out: [[1.695, 0.577], [1.745, 0.403], [4.645, 1.233], [4.595, 1.407]] }
        ],
        walls: [
          { on: "yard", pts: [[1.75, 0.2], [1.75, -5.2], [0.5, -5.2]] }, { on: "yard", pts: [[-0.5, -5.2], [-1.75, -5.2], [-1.75, 2.4], [1.75, 2.4], [1.75, 0.8]] },
          { on: "gallery", pts: [[0.5, -6.6], [4.6, -6.6], [4.6, 1]] }, { on: "gallery", pts: [[4.6, 1.63], [4.6, 2.9], [7.6, 2.9]] }, { on: "gallery", pts: [[7.6, 0.4], [7.6, -10], [-1.75, -10], [-1.75, -6.6], [-0.5, -6.6]] }
        ],
        faces: [{ on: "gallery", pts: [[-0.5, -6.6], [0.5, -6.6]] }],
        wedges: [{ on: "yard", pts: [[-1.75, -4.1], [-0.65, -5.2]], back: [-1.75, -5.2] }, { on: "yard", pts: [[0.65, -5.2], [1.75, -4.1]], back: [1.75, -5.2] }, { on: "gallery", pts: [[-1.75, -7.75], [0.5, -10]], back: [-1.75, -10] }, { on: "gallery", pts: [[5.9, -10], [7.6, -8.3]], back: [7.6, -10] }, { on: "gallery", pts: [[7.187, 2.248], [7.513, 1.952]], back: [7.62, 2.36] }],
        ponds: [[[-3.3, -5.56], [1.5, -5.56], [1.5, -6.28], [-3.3, -6.28]]],
        lifts: [{ on: "yard", gate: [0, -5.2], half: 0.42, hub: [0, 0.85, -5.85], rho: 0.7, n: 3, w: 0.115, open: [-0.04, 0.07], top: 0.42 }],
        cut: { aim: [1.75, 0.5], floors: ["chute"], near: 5 }, hints: [[0, -5.2], [6.7, -9]]
      }
    ]
  };

  // ---------- small geometry ----------
  const inside = (o, x, z) => { let on = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const a = o[i], b = o[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
  // three points in a row: more than 0 when (cx, cz) lies to the right of the line a → b (z points towards the viewer)
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const len = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1]; return Math.sqrt(x * x + z * z); };

  // the i-th hole of the site, everything moved to its place
  // The top of a wedge is a floor of its own: a ball that hops over the cushion lies on it and can be played down again, instead of being trapped behind it
  const TOP = 0.25;
  function lay(i) {
    const H = SITE.holes[i], [px, pz, t] = H.place, c = cosT(t), s = sinT(t), at = (p) => [px + p[0] * c - p[1] * s, pz + p[0] * s + p[1] * c].concat(p.slice(2)), all = (l) => l.map(at);
    return {
      name: H.name, par: H.par, turn: t, tee: (() => { const q = at(H.tee); return [q[0], q[1], H.tee[2] + t]; })(), cup: at(H.cup),
      floors: H.floors.concat((H.wedges || []).map((w, k) => ({ id: "wedge" + k, y: H.floors.find((f) => f.id === w.on).y + TOP, out: [w.pts[0], w.pts[1], w.back], roof: 1 }))).map((f) => { // the height and the slope at a point; ramps are smooth at both ends
        const out = all(f.out), o = { id: f.id, out, over: !!f.over, wood: f.wood || 0, old: !!f.old, roof: !!f.roof, grid: (f.grid || 0) + t, y: f.y, has: (x, z) => inside(out, x, z) };
        if (f.ramp) {
          const a = at(f.ramp[0]), b = at(f.ramp[1]), y0 = f.ramp[2], h = f.ramp[3] - y0, dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz; o.ramp = [a, b, y0, y0 + h];
          o.height = (x, z) => { const w = ((x - a[0]) * dx + (z - a[1]) * dz) / q; if (w <= 0) return [y0, 0, 0]; if (w >= 1) return [y0 + h, 0, 0]; const k = 6 * w * (1 - w) * h / q; return [y0 + h * w * w * (3 - 2 * w), k * dx, k * dz]; };
          o.lo = Math.min(y0, y0 + h); o.hi = Math.max(y0, y0 + h);
        } else { o.height = () => [f.y, 0, 0]; o.lo = o.hi = f.y; }
        return o;
      }),
      walls: H.walls.map((w) => ({ on: w.on, kind: w.kind || "log", closed: !!w.closed, pts: all(w.pts) })), faces: (H.faces || []).map((w) => ({ on: w.on, pts: all(w.pts) })),
      wedges: (H.wedges || []).map((w) => ({ on: w.on, pts: all(w.pts), back: at(w.back) })), ponds: (H.ponds || []).map(all), stones: (H.stones || []).map((q) => ({ on: q.on, at: at(q.at), r: q.r })),
      lifts: (H.lifts || []).map((q) => { const g = at(q.gate), h = at([q.hub[0], q.hub[2]]); return { on: q.on, gate: g, dir: [s, -c], half: q.half, hub: [h[0], q.hub[1], h[1]], rho: q.rho, n: q.n, w: q.w, open: q.open, top: q.top, bow: !!q.bow }; }),
      hints: all(H.hints || []), cut: H.cut ? { aim: at(H.cut.aim), near: H.cut.near } : null
    };
  }

  function build(code, theme) {
    const L = C.base(code, theme), i = +code.slice(1), H = SITE.holes[i] ? lay(i) : null, bad = (w) => { if (L.ok) { L.ok = false; L.why = w; } };
    if (!H) { bad("Unbekannte Bahn " + code); return L; }
    L.free = H; L.at = i; L.faces = [];
    const at = new Map(), of = {}, K = (x, z) => x * 4096 + z;
    for (const f of H.floors) { // the squares of the physics that this floor touches
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of f.out) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      for (let x = Math.floor((x0 + 1) / 2); x <= Math.floor((x1 + 1) / 2); x++) for (let z = Math.floor((z0 + 1) / 2); z <= Math.floor((z1 + 1) / 2); z++) {
        let on = f.out.some((p) => p[0] >= 2 * x - 1 && p[0] <= 2 * x + 1 && p[1] >= 2 * z - 1 && p[1] <= 2 * z + 1); for (let a = 0; a < 121 && !on; a++) on = f.has(2 * x - 1 + a % 11 * 0.2, 2 * z - 1 + Math.floor(a / 11) * 0.2);
        if (!on) continue;
        const c = { x, z, d: 0, y: 0, a: 0, sh: 9, ty: 11, reg: f, over: f.over, lo: f.lo, hi: f.hi, n: 0, open: [true, true, true, true] };
        L.cells.push(c); of[f.id] = of[f.id] || c; at.set(K(x, z), (at.get(K(x, z)) || []).concat(c).sort((a, b) => (b.over - a.over) || b.hi - a.hi));
      }
    }
    const floorOf = (id) => of[id].reg;
    L.cellAt = (x, z, y) => {
      const l = at.get(K(Math.floor((x + 1) / 2), Math.floor((z + 1) / 2))); if (!l) return undefined; let first;
      for (const c of l) if (c.reg.has(x, z)) { first = c; if (y == null || y >= c.reg.height(x, z)[0] - 0.25) return c; }
      return first || l[0];
    };
    // beams: their inner side is the line, so the middle lies half a beam to the left of it; cut into short pieces, because the physics looks at the middle of a wall
    const piece = (list, a, b, o) => { const n = Math.max(1, Math.floor(len(a, b) / 1.6) + 1); for (let k = 0; k < n; k++) list.push(Object.assign({ ax: a[0] + (b[0] - a[0]) * k / n, az: a[1] + (b[1] - a[1]) * k / n, bx: a[0] + (b[0] - a[0]) * (k + 1) / n, bz: a[1] + (b[1] - a[1]) * (k + 1) / n }, o)); };
    L.beams = []; L.stumps = [];
    for (const w of H.walls) {
      const t = w.kind === "board" ? 0.03 : LOG, n = w.pts.length, seg = w.closed ? n : n - 1, c = of[w.on], off = [];
      for (let k = 0; k < seg; k++) { const a = w.pts[k], b = w.pts[(k + 1) % n], l = len(a, b), nx = (b[1] - a[1]) / l * -t, nz = (b[0] - a[0]) / l * t; off.push([[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz]]); }
      off.forEach(([a, b], k) => { piece(L.walls, a, b, { w: t, c, wh: w.kind === "board" ? 0.13 : HIGH }); L.beams.push({ a, b, on: w.on, kind: w.kind }); });
      if (w.kind === "log") for (let k = 0; k < n; k++) { // a stump at every corner and at both ends
        const p = off[(k - 1 + seg) % seg], q = off[k % seg], turn = w.closed || (k > 0 && k < n - 1), m = turn ? [(p[1][0] + q[0][0]) / 2, (p[1][1] + q[0][1]) / 2] : k ? off[seg - 1][1] : off[0][0];
        const r = 0.24, y = floorOf(w.on).height(w.pts[k][0], w.pts[k][1])[0]; if (L.stumps.some((o) => len([o.x, o.z], m) < 0.3 && Math.abs(o.y - y) < 0.2)) continue;
        L.stumps.push({ x: m[0], z: m[1], r, y, end: !turn }); L.posts.push({ x: m[0], z: m[1], r: turn ? r : LOG, top: y + HIGH + 0.06, c });
      }
    }
    for (const w of H.faces) for (let k = 0; k + 1 < w.pts.length; k++) piece(L.faces, w.pts[k], w.pts[k + 1], { c: of[w.on] });
    for (const w of H.wedges) { const [a, b] = w.pts, l = len(a, b), q = side(a, b, w.back) > 0 ? 1 : -1, nx = -(b[1] - a[1]) / l * 0.06 * q, nz = (b[0] - a[0]) / l * 0.06 * q; piece(L.walls, [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], { w: 0.06, c: of[w.on], wh: TOP - 0.065, spring: 0.92 }); }
    for (const q of H.stones) { const y = floorOf(q.on).height(q.at[0], q.at[1])[0]; L.posts.push({ x: q.at[0], z: q.at[1], r: q.r, top: y + 0.34, c: of[q.on] }); }
    for (const q of H.lifts) L.rails.push({ k: "lift", i: L.rails.length, on: q.on, gx: q.gate[0], gz: q.gate[1], gy: floorOf(q.on).height(q.gate[0], q.gate[1])[0], dx: q.dir[0], dz: q.dir[1], d: 0, half: q.half, hx: q.hub[0], hy: q.hub[1], hz: q.hub[2], rho: q.rho, n: q.n, w: q.w, open: q.open, top: q.top, bow: q.bow, ph: 0 });

    for (const q of H.lifts) for (const s of [-1, 1]) L.posts.push({ x: q.gate[0] - q.dir[1] * s * (q.half + 0.09), z: q.gate[1] + q.dir[0] * s * (q.half + 0.09), r: 0.07, top: floorOf(q.on).lo + 0.6, c: of[q.on] }); // the posts of the gate

    const [tx, tz, look] = H.tee, tc = L.cellAt(tx, tz, 99), [cx, cz, on] = H.cup, cc = L.cells.find((c) => c.reg.id === on && c.x === Math.floor((cx + 1) / 2) && c.z === Math.floor((cz + 1) / 2));
    if (!tc || !cc) { bad("Abschlag oder Loch neben der Bahn"); return L; }
    L.tee = { x: tx, z: tz, d: look * 4, y: tc.reg.height(tx, tz)[0] };
    for (const c of L.cells) if (c.reg.id === on) c.cup = true; // the cup may lie on the border of two squares
    L.cup = { x: cx, z: cz, y: cc.reg.height(cx, cz)[0], c: cc };
    C.index(L, at, bad);
    let lo = 1e9, hi = -1e9; for (const f of H.floors) { lo = Math.min(lo, f.lo); hi = Math.max(hi, f.hi); } L.box.y0 = lo; L.box.y1 = hi; L.ground = SITE.ground;
    L.box = Object.assign({}, bounds(H), { y0: lo, y1: hi });
    field(L, H);
    return L;
  }
  function bounds(H) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of H.floors) for (const p of f.out) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { x0, x1, z0, z1 }; }

  // The way to the cup from everywhere: points on a net, neighbours joined where no wall stands between them (down any step, up none), then counted from the cup.
  // The computer and the camera ask it.
  function field(L, H) {
    const N = 0.34, nodes = [], at = new Map(), B = L.box, key = (i, j, f) => i + ":" + j + ":" + f;
    H.floors.forEach((f, q) => { for (let i = 0; B.x0 + i * N <= B.x1; i++) for (let j = 0; B.z0 + j * N <= B.z1; j++) { const x = B.x0 + i * N, z = B.z0 + j * N; if (f.has(x, z)) { at.set(key(i, j, q), nodes.length); nodes.push({ x, z, y: f.height(x, z)[0], i, j, over: f.over, narrow: f.wood > 0, left: 1e9, next: -1, from: [] }); } } });
    const blocked = (a, b) => L.walls.some((w) => !(w.c.over && !a.over && !b.over) && Math.max(a.y, b.y) > w.c.reg.lo - 0.4 && Math.min(a.y, b.y) < w.c.reg.hi + 0.3 && cross([a.x, a.z], [b.x, b.z], [w.ax, w.az], [w.bx, w.bz])) || L.posts.some((p) => len([p.x, p.z], [b.x, b.z]) < p.r + R && b.y < p.top);
    nodes.forEach((a, n) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (di || dj) for (let q = 0; q < H.floors.length; q++) { const m = at.get(key(a.i + di, a.j + dj, q)); if (m === undefined) continue; const b = nodes[m]; if (b.y - a.y > 0.3 || blocked(a, b)) continue; b.from.push([n, len([a.x, a.z], [b.x, b.z]) * (a.narrow || b.narrow ? 6 : 1) + Math.max(0, b.y - a.y) * 1.5 + (a.y - b.y > 0.4 ? 1 : 0)]); } });
    for (const q of L.rails) { const top = [q.hx + q.dx * 1.1, q.hz + q.dz * 1.1]; let up = null, m = 1; nodes.forEach((a) => { const d = len([a.x, a.z], top); if (d < m && a.y > q.gy + 0.5) { m = d; up = a; } }); if (up) nodes.forEach((a, n) => { if (Math.abs(a.y - q.gy) < 0.1 && len([a.x, a.z], [q.gx, q.gz]) < 0.6) up.from.push([n, 3]); }); } // the wheel is a step up
    const open = []; nodes.forEach((a, n) => { const d = len([a.x, a.z], [L.cup.x, L.cup.z]); if (d < 0.5 && Math.abs(a.y - L.cup.y) < 0.1) { a.left = d; open.push(n); } });
    while (open.length) { let k = 0; for (let q = 1; q < open.length; q++) if (nodes[open[q]].left < nodes[open[k]].left) k = q; const n = open.splice(k, 1)[0]; for (const [m, d] of nodes[n].from) if (nodes[n].left + d < nodes[m].left - 1e-9) { if (nodes[m].left > 1e8) open.push(m); nodes[m].left = nodes[n].left + d; nodes[m].next = n; } }
    const near = (x, z, y) => { let best = null, m = 1e9; for (const a of nodes) { const d = len([a.x, a.z], [x, z]) + Math.abs(a.y - (y - R)) * 2; if (d < m && a.left < 1e8) { m = d; best = a; } } return best; };
    L.left = (x, z, y) => { const a = near(x, z, y == null ? 0 : y); return a ? a.left + len([a.x, a.z], [x, z]) * 0.5 : 1e3; };
    L.lead = (x, z, y, far) => { let a = near(x, z, y), w = 0; if (!a) return [L.cup.x, L.cup.z]; while (a.next >= 0 && w < far) { const b = nodes[a.next]; w += len([a.x, a.z], [b.x, b.z]); a = b; } return w < far ? [L.cup.x, L.cup.z] : [a.x, a.z]; }; // the point so far along that way
    const way = [[L.tee.x, L.tee.z]]; for (let w = 2.5; w < 40; w += 2.5) { const q = L.lead(L.tee.x, L.tee.z, L.tee.y + R, w); way.push(q); if (q[0] === L.cup.x && q[1] === L.cup.z) break; }
    L.pieces = way.slice(1).map((q, k) => ({ t: "S", in: way[k], exit: q, rest: 0, next: k + 2 < way.length ? k + 1 : -1, d: 0 })); L.end = L.pieces.length - 1;
    L.length = L.left(L.tee.x, L.tee.z, L.tee.y + R); if (!(L.length < 900)) { L.ok = false; L.why = "kein Weg zum Loch"; }
  }

  C.free = build;
  return { SITE, lay, inside, side, len, LOG, HIGH, count: SITE.holes.length };
});
