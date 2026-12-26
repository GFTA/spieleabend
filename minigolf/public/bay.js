// Minigolf: the pirate bay, 18 drawn holes on small islands, jetties and ships. Only data, written like site.js (its head explains the fields); free.js builds it, cove.js draws it.
// A little harder than the mill valley: narrower, more open edges over the water, more things that move. More fields here:
// sea: true = the hole stands on piles in the water, not on an island · sands: { on, at, r: [half width, half length], turn } · tides: { on, from, to, w, f, run } a bank with waves
// running across it · whirls: { on, at, r, pull } · guns: { on, at, r, dir, amp, f, v: [forward, up], out, land } a swinging cannon · rafts: { on, gate, dir, way, size, half, f } ·
// a floor's sway: [direction, how strongly, turns a second] = the deck of a ship · open: [edges without a beam], counted along the outline
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfBay = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // where each hole lies: [x, z, turn]
  const PLACE = {"Die Lagune": [-10, 12, 0], "Der Zickzacksteg": [-16, -4, 0.125], "Die Fässer": [5, -16, 0.5], "Das Kapitänsdeck": [15, -2, 0.625], "Die Kanone": [11, 11, 0.75], "Die Brandung": [-6, 20, 0.25], "Das Gangspill": [12, 22, 0.5], "Der Strudel": [3, 34, 0.75], "Die Hängebrücke": [-11, 23, 0.875], "Die Krake": [-20, 4, 0.625], "Die Schatzkiste": [-26, -8, 0.25], "Das Floß": [-15, -19, 0.25], "Das Wrack": [3, -26, 0.375], "Die Kanonenpforten": [19, -15, 0.375], "Der Totenkopf": [25, -1, 0.5], "Über die Planke": [24, 14, 0.5], "Der Schatzhügel": [21, 27, 0.25], "Der letzte Fang": [40, 18, 0]};
  // outline of a jetty along a line of points, w wide; its edges: first the right side, then the end, then the left side back, then the start
  const path = (pts, w) => {
    const r = [], l = [], n = pts.length, dir = (a, b) => { const d = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    pts.forEach((p, i) => { const a = i ? dir(pts[i - 1], p) : dir(p, pts[1]), b = i < n - 1 ? dir(p, pts[i + 1]) : a, mx = a[0] + b[0], mz = a[1] + b[1], m = Math.sqrt(mx * mx + mz * mz), nx = -mz / m, nz = mx / m, k = w / 2 / (nx * -a[1] + nz * a[0]); r.push([p[0] + nx * k, p[1] + nz * k]); l.push([p[0] - nx * k, p[1] - nz * k]); });
    return r.concat(l.reverse());
  };
  // outline of a round place
  const ring = (x, z, r, n, turn) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n + (turn || 0)) * 6.283185307179586; o.push([x + Math.sin(a) * r, z - Math.cos(a) * r]); } return o; };

  // the basin of the maelstrom, and the part of its edge where a lane from the south (between x0 and x1) or from the east (between z0 and z1) meets it
  const POOL = ring(2.3, -7.4, 3.75, 24, 1 / 48), onEdge = (j, v, far) => { let best = null; POOL.forEach((a, i) => { const b = POOL[(i + 1) % 24], t = (v - a[j]) / (b[j] - a[j]); if (t >= 0 && t <= 1) { const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (!best || p[1 - j] > best[1 - j]) best = p; } }); void far; return best; };
  const between = (a, b, j) => POOL.filter((p) => p[1 - j] > (j ? 2.3 : -7.4) && p[j] < Math.max(a[j], b[j]) - 1e-9 && p[j] > Math.min(a[j], b[j]) + 1e-9).sort((p, q) => (a[j] < b[j] ? p[j] - q[j] : q[j] - p[j]));
  const pool = (x0, x1) => { const a = onEdge(0, x0), b = onEdge(0, x1); return [a, ...between(a, b, 0), b]; }, pool2 = (z0, z1) => { const a = onEdge(1, z0), b = onEdge(1, z1); return [a, ...between(a, b, 1), b]; };

  const holes = [
    { // around a lagoon, on the left or on the right: the left way is shorter, but sandy
      name: "Die Lagune", par: 2, tee: [0, 0, 0], cup: [-1.1, -13.4, "end"],
      floors: [{ id: "a", y: 0, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -2.75], [-1.4, -2.75]] },
        { id: "right", arc: { c: [0, -6.5], r: 3, w: 2.5, from: 0.5, sweep: -0.5, y: [0, 0] } }, { id: "left", arc: { c: [0, -6.5], r: 3, w: 2.5, from: 0.5, sweep: 0.5, y: [0, 0] } },
        { id: "end", y: 0, out: [[1.4, -10.25], [1.4, -12.4], [-0.1, -14.8], [-2.6, -14.8], [-2.6, -12.6], [-1.4, -11.6], [-1.4, -10.25]] }],
      sands: [{ on: "left", at: [-3, -6.9], r: [1.0, 0.75] }],
      ponds: [ring(0, -6.5, 1.55, 16)], hints: [[2.9, -5.6], [2.2, -9], [-2.4, -9]]
    },
    { // a jetty in zigzags, a step lower at every bend. On the left of the first leg a little ramp throws the ball over the water onto the third one
      name: "Der Zickzacksteg", par: 2, tee: [-0.75, 0, 0.05], cup: [4.6, -18.1, "d"], sea: true,
      floors: ((o) => [{ id: "a", y: 1, out: [o[0], o[1], o[10], o[11]] }, { id: "b", ramp: [[0.8, -5], [3.6, -7.8], 1, 0.5], out: [o[1], o[2], o[9], o[10]] }, { id: "c", y: 0.5, open: [1], out: [o[2], o[3], o[8], o[9]] }, { id: "d", y: 0, out: [o[3], o[4], o[5], o[6], o[7], o[8]] }])(path([[0, 2.2], [0, -4.2], [4.6, -8.8], [0.6, -12.8], [4.4, -16.6], [4.4, -19.4]], 3.2)),
      kicks: [{ on: "a", at: [-0.42, -2.3], dir: 0.0222, w: 0.5, l: 1.1, h: 0.34 }], gaps: [[0.78, -10.36, 1.5]],
      cut: { aim: [-0.35, -2.8], floors: ["kick0"], near: 10 }, hints: [[3.2, -7.4], [4.4, -9], [0.9, -12.9], [4, -16.4]]
    },
    { // rum barrels roll down the ramp, on the left and on the right by turns; the cup lies on the store deck behind the corner
      name: "Die Fässer", par: 2, tee: [0, 0, 0], cup: [-6.4, -9.8, "top"],
      floors: [{ id: "a", y: 0, out: [[-1.5, 2.2], [1.5, 2.2], [1.5, -2], [-1.5, -2]] }, { id: "ramp", ramp: [[0, -2], [0, -8], 0, 1.2], out: [[-1.5, -2], [1.5, -2], [1.5, -8], [-1.5, -8]] },
        { id: "top", y: 1.2, out: [[-1.5, -8], [1.5, -8], [1.5, -11.2], [-4.6, -11.2], [-7.6, -11.2], [-7.6, -7.4], [-5, -7.4], [-5, -8.6]] }],
      movers: [{ k: "log", on: "ramp", at: [-0.72, -4.9], dir: 0, amp: 3.1, hx: 0.55, f: 0.21, look: "barrel" }, { k: "log", on: "ramp", at: [0.72, -4.9], dir: 0, amp: 3.1, hx: 0.55, f: 0.21, ph: 0.5, look: "barrel" }],
      wedges: [{ on: "top", pts: [[1.5, -9.5], [-0.2, -11.2]], back: [1.5, -11.2] }], pins: [{ on: "top", r: 0.24, look: "keg", at: [[-4.6, -9.4], [-4.3, -10.5]] }], hints: [[0.6, -10.3], [-3.4, -8.9]]
    },
    { // the deck of a ship at anchor: it leans slowly from side to side and pulls the ball with it. Down from the aft deck by the ramp on the right, or over the edge on the left
      name: "Das Kapitänsdeck", par: 2, tee: [0, 0, 0], cup: [0.75, -12.3, "deck"], sea: true,
      floors: [{ id: "aft", y: 0.9, sway: [0.25, 1.5, 0.12], open: [3], out: [[-1.9, 2], [1.9, 2], [2.1, -1.8], [0.2, -1.8], [-2.1, -1.8]] },
        { id: "steps", ramp: [[0, -1.8], [0, -3.8], 0.9, 0.35], sway: [0.25, 1.5, 0.12], out: [[0.2, -1.8], [2.1, -1.8], [2.3, -3.8], [0.2, -3.8]] },
        { id: "deck", y: 0.35, sway: [0.25, 1.5, 0.12], out: [[-2.1, -1.8], [0.2, -1.8], [0.2, -3.8], [2.3, -3.8], [2.4, -7.5], [1.9, -10.8], [0.7, -13.9], [-0.7, -13.9], [-1.9, -10.8], [-2.4, -7.5]] }],
      pins: [{ on: "deck", r: 0.26, look: "mast", at: [[0, -5.4], [0, -10.4]] }], movers: [], rails: [{ on: "deck", kind: "board", pts: [[-0.8, -7.2], [0.8, -7.2], [0.8, -8.6], [-0.8, -8.6], [-0.8, -7.2]] }], hints: [[1.5, -8], [-1.5, -8]]
    },
    { // the cannon swings slowly to and fro: it fires after a short fuse, wherever it points by then
      name: "Die Kanone", par: 2, tee: [0, 0, 0], cup: [2.0, -14.6, "isle"],
      floors: [{ id: "a", y: 0.5, out: [[-1.5, 2.2], [1.5, 2.2], [1.5, -1.6], [0.62, -3.6], [0.62, -4.6], [-0.62, -4.6], [-0.62, -3.6], [-1.5, -1.6]] }, { id: "isle", y: 0, out: ring(0, -12.4, 3.6, 12, 1 / 24), mounds: [[-1.2, -12.6, 1.5, 0.25]] }],
      guns: [{ on: "a", at: [0, -4], r: 0.4, dir: 0, amp: 0.05, f: 0.2, v: [5.4, 3.6], out: "isle", land: [0, -11] }],
      sands: [{ on: "isle", at: [2.1, -12.6], r: [0.75, 0.55] }], ponds: [], hints: [[0, -4]]
    },
    { // a sandbank in the surf: the waves run across it from the left, one after the other. Behind a wave the way is free
      name: "Die Brandung", par: 2, tee: [0, 0, 0], cup: [-4.3, -13.0, "b"],
      floors: [{ id: "a", y: 0, out: [[-1.5, 2.2], [1.5, 2.2], [1.5, -2.8], [-1.5, -2.8]] }, { id: "bank", y: 0, look: "bank", open: [1, 3], out: [[-1.05, -2.8], [1.05, -2.8], [1.05, -8.2], [-1.05, -8.2]] },
        { id: "b", y: 0, out: [[-1.5, -8.2], [1.5, -8.2], [2.2, -9.4], [2.2, -14.4], [-5.6, -14.4], [-5.6, -11.6], [-2.6, -11.6], [-1.5, -10.4]] }],
      tides: [{ on: "bank", from: [0, -2.95], to: [0, -8.05], w: 2.1, f: 0.26, run: 4.4 }], wedges: [{ on: "b", pts: [[2.2, -12], [-0.2, -14.4]], back: [2.2, -14.4] }], hints: [[0, -9.6], [0.9, -12], [-2.4, -13]]
    },
    { // the capstan turns in the middle of the place, its bars push everything on to the right
      name: "Das Gangspill", par: 2, tee: [0, 0, 0], cup: [7.4, -3.4, "a"],
      floors: [{ id: "a", y: 0, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -3.2], [2.6, -4.4], [4.55, -6.35], [6.0, -4.9], [6.0, -2], [8.8, -2], [8.8, -6.1], [5.1, -9.8], [2.4, -9.8], [1.2, -11], [-1.2, -11], [-3.0, -9.2], [-3.0, -4.8], [-1.4, -3.2]] }],
      movers: [{ k: "spin", on: "a", at: [0, -7], dir: 0, len: 1.95, f: 0.11, look: "capstan" }, { k: "spin", on: "a", at: [0, -7], dir: 0.25, len: 1.95, f: 0.11, look: "capstan2" }], hints: [[1.9, -9.6], [4.4, -8.4], [7.4, -6]]
    },
    { // the maelstrom in its basin: around it on the narrow rim, or straight through with a lot of speed. Whoever is too slow is swallowed and washed ashore at the tee
      name: "Der Strudel", par: 3, tee: [0, 0, 0], cup: [8.9, -4.6, "out"],
      floors: [{ id: "a", y: 1, out: [[-1.3, 2.2], [1.3, 2.2]].concat(pool(1.3, -1.3, 1)) }, { id: "pool", y: 1, out: POOL, mounds: [[2.3, -7.4, 2.75, -0.8]] },
        { id: "out", y: 1, out: pool2(-9.2, -6.6).concat([[6.6, -6.6], [7.6, -5.4], [7.6, -3.4], [10.4, -3.4], [10.4, -6.8], [7.6, -9.2]]) }],
      whirls: [{ on: "pool", at: [2.3, -7.4], r: 2.7, pull: 5, spin: 2, grip: 2 }], drains: [{ on: "pool", at: [2.3, -7.4], r: 0.45, out: "a", to: [0.85, 0.6], dir: 0.75, v: 1.2, more: 0, T: 1.2 }], hints: [[-0.9, -7], [-0.4, -9.3], [2.3, -10.6], [4.9, -9.3], [6.4, -7.9], [-0.9, -5.4], [0.9, -4.4], [2.8, -4.2], [5.2, -5.6]]
    },
    { // the rope bridge sags and swings, and there is nothing to hold on to
      name: "Die Hängebrücke", par: 2, tee: [0, 0, 0], cup: [5.0, -14.6, "b"],
      floors: [{ id: "a", y: 1, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -2.4], [-1.4, -2.4]] }, { id: "d1", look: "bridge", ramp: [[0, -2.4], [0, -6], 1, 0.6], sway: [0.25, 0.8, 0.22], open: [1, 3], out: [[-0.6, -2.4], [0.6, -2.4], [0.6, -6], [-0.6, -6]] },
        { id: "d2", look: "bridge", ramp: [[0, -6], [0, -9.6], 0.6, 1], sway: [0.25, 0.8, 0.22], open: [1, 3], out: [[-0.6, -6], [0.6, -6], [0.6, -9.6], [-0.6, -9.6]] },
        { id: "b", y: 1, out: [[-1.4, -9.6], [1.4, -9.6], [2.6, -10.8], [6.4, -13], [6.4, -16], [3.6, -16], [1.6, -14.2], [-1.4, -12.6]] }],
      sea: true, stones: [{ on: "b", at: [3.7, -13.4], r: 0.4 }], hints: [[0, -11], [2.2, -12.6]]
    },
    { // the arms of the kraken come up through the deck and go down again; two legs around the hold. Beside the tee a little ramp leads over both beams onto the second leg
      name: "Die Krake", par: 2, tee: [0, 0, 0], cup: [4.6, 1.2, "b"], sea: true,
      floors: [{ id: "a", y: 0.5, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -6], [-1.4, -6]] }, { id: "n", arc: { c: [2.2, -6], r: 2.2, w: 2.8, from: 0.75, sweep: 0.5, y: [0.5, 0.25], side: 0.15 } }, { id: "b", y: 0.25, out: [[3, -6], [5.8, -6], [5.8, 2.4], [3, 2.4]] }],
      movers: [[0, -2.6, 0], [-0.75, -4.6, 0.33], [0.75, -4.6, 0.66], [4.4, -4.2, 0.2], [3.75, -2.2, 0.55], [5.05, -2.2, 0.9], [4.4, -0.4, 0.4], [2.2, -8.2, 0.75]].map(([x, z, ph]) => ({ k: "press", on: z < -7 ? "n" : x < 2 ? "a" : "b", at: [x, z], dir: 0, hx: 0.24, hz: 0.24, f: 0.17, ph, look: "arm" })), kicks: [{ on: "a", at: [0.25, -0.066], dir: 0.208, w: 0.44, l: 0.9, h: 0.33 }],
      cut: { aim: [0.7, -0.187], floors: ["kick0"], near: 6 }, hints: [[0.2, -7], [4.2, -7]]
    },
    { // the chest opens and shuts: its lid is the only way to the cup
      name: "Die Schatzkiste", par: 3, tee: [0, 0, 0], cup: [-5.2, -10.55, "a"],
      floors: [{ id: "a", y: 0, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -4.6], [-0.4, -7.4], [-1.7, -9.6], [-4.1, -11.6], [-7.2, -11.6], [-7.2, -8.6], [-4.4, -6.9], [-2.7, -5.9], [-1.4, -4.4]], mounds: [[-2.4, -7.7, 1.1, 0.26]] }],
      sands: [{ on: "a", at: [-3.0, -9.75], r: [0.55, 0.42], turn: 0.1 }],
      movers: [{ k: "press", on: "a", at: [-5.2, -9.85], dir: 0, hx: 0.78, f: 0.16, look: "chest" }], rails: [{ on: "a", kind: "crate", pts: [[-6.05, -9.75], [-6.05, -11.35], [-4.35, -11.35], [-4.35, -9.75]] }], hints: [[-1.1, -6], [-5.2, -9], [-3.6, -8.4]]
    },
    { // the raft carries the ball across, when it has put in. Who will not wait takes the little ramp beside it and jumps over the whole water
      name: "Das Floß", par: 2, tee: [-0.75, 0, 0.02], cup: [-3.2, -13.4, "b"],
      floors: [{ id: "a", y: 0, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -2.6], [0.8, -3.8], [-0.8, -3.8], [-1.4, -2.6]], open: [3] }, { id: "b", y: 0, out: [[-0.8, -9.65], [0.8, -9.65], [1.6, -10.8], [1.6, -14.8], [-4.8, -14.8], [-4.8, -12], [-1.6, -12], [-1.6, -10.8]], open: [0] }],
      rafts: [{ on: "a", gate: [0, -3.8], dir: 0, way: 4.1, size: 1.6, half: 0.66, f: 0.11 }], wedges: [{ on: "b", pts: [[1.6, -12.2], [-1, -14.8]], back: [1.6, -14.8] }], kicks: [{ on: "a", at: [-0.72, -0.95], dir: 0.006, w: 0.5, l: 1.15, h: 0.45 }], cut: { aim: [-0.7, -1.5], floors: ["kick0"], near: 9 }, hints: [[0, -3.9], [0.2, -13.4]]
    },
    { // a wreck in two halves: jump over the broken place with speed, or go the long way around on the planks on the left
      name: "Das Wrack", par: 2, tee: [0, 0, 0], cup: [3.9, -13.6, "bow"], sea: true,
      floors: [{ id: "stern", y: 0.7, out: [[-1.5, 2.2], [1.5, 2.2], [1.5, -3], [-1.5, -3]] }, { id: "tilt", ramp: [[0, -3], [0, -6.6], 0.7, 1.25], out: [[-1.5, -3], [1.5, -3], [1.5, -5.2], [-1.5, -5.2]], open: [2] },
        { id: "bow", y: 0.3, out: [[-1.5, -11.1], [1.5, -11.1], [2.1, -11.7], [4.6, -12.7], [4.6, -16.1], [1.8, -16.1], [-1.5, -13.8]], open: [0] },
        { id: "p1", ramp: [[-1.5, -1.6], [-3, -1.6], 0.7, 0.3], out: [[-1.5, -0.4], [-1.5, -2.8], [-3, -2.8], [-3, -0.4]] }, { id: "p2", y: 0.3, out: [[-3, -0.4], [-3, -2.8], [-3, -11.2], [-1.5, -11.2], [-1.5, -13.6], [-5.4, -13.6], [-5.4, -0.4]] }],
      wedges: [{ on: "p2", pts: [[-5.4, -11.7], [-3.5, -13.6]], back: [-5.4, -13.6] }], cut: { aim: [0, -5.2], floors: [], near: 9 }, hints: [[-4.2, -1.8], [-4.4, -11.7], [0, -11.9], [3.2, -13.3]]
    },
    { // three gun ports in the side of the ship, their shutters go up and down by turns
      name: "Die Kanonenpforten", par: 2, tee: [0, 0, 0], cup: [5.6, -5.0, "a"],
      floors: [{ id: "a", y: 0, out: [[-2.4, 2.2], [2.4, 2.2], [2.4, -5], [4.2, -5], [4.2, -3.6], [7, -3.6], [7, -9.8], [-2.4, -9.8]] }],
      rails: [[-2.6, -1.9], [-1.1, -0.4], [0.4, 1.1], [1.9, 2.5]].map(([a, b]) => ({ on: "a", kind: "hull", pts: [[a, -5], [b, -5]] })),
      movers: [[-1.5, 0], [0, 0.33], [1.5, 0.66]].map(([x, ph]) => ({ k: "press", on: "a", at: [x, -5], dir: 0, hx: 0.42, f: 0.15, ph, look: "port" })), wedges: [{ on: "a", pts: [[7, -7.6], [4.8, -9.8]], back: [7, -9.8] }], pins: [{ on: "a", r: 0.24, look: "keg", at: [[3.6, -7.6], [1.9, -7.0]] }], hints: [[1.5, -5], [0, -5], [-1.5, -5], [5.9, -8.6]]
    },
    { // three ways into the skull, and each has the colour of the pipe it comes out of: green close to the cup, but the jaw snaps; yellow far away from it; red back to the tee
      name: "Der Totenkopf", par: 2, tee: [0, 0, 0], cup: [7.5, -9.0, "b"],
      floors: [{ id: "a", y: 0, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -2.6], [2.6, -4], [2.6, -7.35], [-2.6, -7.35], [-2.6, -4], [-1.4, -2.6]] }, { id: "b", y: 0, out: [[4.4, -3.2], [8.4, -3.2], [8.4, -11], [4.4, -11]], mounds: [[6.6, -7, 1.3, 0.25]] }],
      rails: [[-2.75, -2.1], [-1.1, -0.5], [0.5, 1.1], [2.1, 2.75]].map(([x0, x1]) => ({ on: "a", kind: "hull", pts: [[x0, -6.4], [x1, -6.4]] })).concat([-0.8, 0.8].map((x) => ({ on: "a", kind: "hull", pts: [[x, -6.4], [x, -7.4]] }))),
      movers: [{ k: "press", on: "a", at: [0, -6.4], dir: 0, hx: 0.48, f: 0.16, look: "jaw" }],
      drains: [{ on: "a", at: [0, -7.0], r: 0.4, out: "b", to: [4.9, -9.6], dir: 0.25, v: 0.35, more: 0.36, color: "#3fcf5a" }, { on: "a", at: [1.7, -7.0], r: 0.42, out: "b", to: [4.9, -4.3], dir: 0.25, v: 1.6, more: 0.1, color: "#ffc83a" }, { on: "a", at: [-1.7, -7.0], r: 0.42, out: "a", to: [-0.95, -0.9], dir: 0.25, v: 1.2, more: 0, color: "#e0393e" }], hints: [[0, -6.9], [1.65, -6.9]]
    },
    { // walk the plank: the cup lies near the end of a narrow board high over the water
      name: "Über die Planke", par: 3, tee: [0, 0, 0], cup: [6.6, -7.9, "plank"], sea: true,
      floors: [{ id: "a", y: 0.9, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -6.4], [1.4, -9.4], [-1.4, -9.4]], open: [2] }, { id: "plank", look: "plank", y: 0.9, open: [1, 2, 3], out: [[1.4, -8.45], [1.4, -7.35], [7.4, -7.35], [7.4, -8.45]] }],
      gaps: [], rails: [{ on: "a", kind: "log", pts: [[1.4, -6.3], [1.4, -7.35]] }, { on: "a", kind: "log", pts: [[1.4, -8.45], [1.4, -9.4]] }], stones: [{ on: "a", at: [0.2, -4.4], r: 0.45 }], hints: [[0, -7.9], [-0.6, -8]]
    },
    { // the treasure lies on top of the hill, and the hill lies in the water: too weak and it rolls back, too strong and it is gone
      name: "Der Schatzhügel", par: 2, tee: [0, 0, 0], cup: [1.6, -9.6, "hill"], sea: true,
      floors: [{ id: "a", y: 0, out: [[-1.3, 2.2], [1.3, 2.2], [1.3, -3.6], [2.4, -5.6], [-0.9, -6.6], [-1.3, -4.6]] }, { id: "hill", y: 0, out: ring(1.6, -9.6, 3.9, 20, 1 / 40), mounds: [[1.6, -9.6, 3.1, 0.62]], open: [1, 2, 3, 4] }],
      stones: [{ on: "a", at: [0.6, -5.0], r: 0.35 }], hints: [[-1.2, -8], [3.8, -7.4], [1.6, -9.6]]
    },
    { // home with the loot: from the high deck over the hump and through the double bend along the anchored ship, past the last barrels to the skull rock
      name: "Der letzte Fang", par: 3, tee: [0, 0, 0], cup: [-8.7, 5.4, "end"],
      floors: [{ id: "a", y: 1.1, out: [[-1.4, 2.2], [1.4, 2.2], [1.4, -2.4], [-1.4, -2.4]] }, { id: "r", ramp: [[0, -2.4], [0, -5.6], 1.1, 0.3], out: [[-1.4, -2.4], [1.4, -2.4], [1.4, -7], [-1.4, -7]], mounds: [[0, -6, 0.95, 0.28]] },
        { id: "n", arc: { c: [-2.3, -7], r: 2.3, w: 2.8, from: 0.25, sweep: -0.5, y: [0.3, 0.3], side: 0.2 } }, { id: "b", y: 0.3, out: [[-6, -7], [-3.2, -7], [-3.2, 1.2], [-6, 1.2]] },
        { id: "s", arc: { c: [-6.9, 1.2], r: 2.3, w: 2.8, from: 0.25, sweep: 0.5, y: [0.3, 0], side: 0.2 } }, { id: "c", y: 0, out: [[-10.6, 1.2], [-7.8, 1.2], [-7.8, -5.6], [-10.6, -5.6]] },
        { id: "end", y: 0, out: [[-10.6, -5.6], [-7.8, -5.6], [-7.8, -8.8], [-10.6, -8.8]] }],
      movers: [{ k: "log", on: "b", at: [-3.95, -3], dir: 0.5, amp: 2.8, hx: 0.5, f: 0.16, look: "barrel" }, { k: "log", on: "b", at: [-5.25, -3], dir: 0.5, amp: 2.8, hx: 0.5, f: 0.16, ph: 0.5, look: "barrel" }], hints: [[-2.3, -9.3], [-4.6, -2], [-6.9, 3.5], [-9.2, -4]]
    }
  ];
  holes[17].cup = [-9.7, -7.7, "end"];
  for (const h of holes) h.place = PLACE[h.name] || [0, 0, 0];
  return { id: "pirat", ground: -0.12, sea: -0.3, holes, paths: [], wide: 60 };
});
