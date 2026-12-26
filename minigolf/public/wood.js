// Minigolf: the enchanted wood, 18 drawn holes at night. Only data, written like site.js and bay.js (their heads explain the fields); free.js builds it, grove.js draws it.
// The holes are long, in several legs: one plays from lamp to lamp. So they are not written as outlines but walked, with trail():
//   go(length, { dy, w, … }) straight on · bend(turns, radius, { dy, side, tilt }) · turn(±0.25) a sharp corner with a cushion · room(length, width) · gap(length, dy) nothing there
//   at(piece, forward 0..1, sideways) a spot on it, dir(piece) its direction. More fields: blink: [turns a second, phase] a bridge that comes and goes · flow: a brook ·
//   doors: { on, at, dir, end, to, out, color } a pair of magic rings · loops: { on, at, dir, w } · hops: { on, at, dir, w, up } · pins with kick: mushrooms that throw the ball back
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfWood = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // ways: [[from, to], …] flights the net of ways does not see · where each hole lies: [x, z, turn]
  const PLACE = {"Der Laternenweg": [-8, 17, 0], "Die Pilzwiese": [15, -8, 0.5], "Der Bachlauf": [3, 24, 0.75], "Die zwei Ringe": [-18, 27, 0.75], "Der hohle Baum": [-24, -5, 0], "Die Mondbrücken": [-9, -16, 0.25], "Das Hexendach": [17, -26, 0.25], "Der Looping": [24, -4, 0.5], "Die Sternentore": [37, 6, 0.5], "Der Kristallspiegel": [29, 41, 0.75], "Die Seerosen": [-13, 51, 0.5], "Der Wurzelpfad": [-41, 56, 0], "Die Besen": [-36, 18, 0], "Die Riesenpilze": [-53, 9, 0], "Das Baumhaus": [-29, -28, 0.75], "Die Acht": [-16, -34, 0.25], "Die drei Prüfungen": [8, -41, 0], "Der Zauberturm": [30, -41, 0.25]};
  const TAU = 6.283185307179586, sin = (a) => Math.sin(a * TAU), cos = (a) => Math.cos(a * TAU), W = 3.2, r3 = (v) => Math.round(v * 1000) / 1000;
  function trail(y0) {
    let x = 0, z = 2.2, h = 0, y = y0 || 0, w = W; const floors = [], wedges = [], from = [];
    const p = (f, u, o) => { const q = o || { x, z, h }; return [r3(q.x + sin(q.h) * f + cos(q.h) * u), r3(q.z - cos(q.h) * f + sin(q.h) * u)]; };
    const add = (f, l) => { from.push({ x, z, h, y, l, f }); floors.push(Object.assign({ id: "p" + floors.length }, f)); };
    const more = (o) => { const q = {}; for (const k of ["over", "look", "flow", "blink", "sway", "mounds", "open"]) if (o[k] !== undefined) q[k] = o[k]; return q; };
    const T = {
      floors, wedges, go(l, o) {
        o = o || {}; const a = (o.w || w) / 2, b = (o.w1 || o.w || w) / 2, out = [p(0, -a), p(l, -b), p(l, b), p(0, a)], q = Object.assign(more(o), { dir: h, out });
        if (q.mounds) q.mounds = q.mounds.map(([f, u, r, m]) => [...p(f * l, u), r, m]);
        if (o.dy) q.ramp = [p(0, 0), p(l, 0), r3(y), r3(y + o.dy)]; else q.y = r3(y); add(q, l); [x, z] = p(l, 0); y += o.dy || 0; if (o.keep) w = o.w; return T;
      },
      bend(t, r, o) {
        o = o || {}; const s = t < 0 ? -1 : 1, c = p(0, r * s), n = Math.max(1, Math.ceil(Math.abs(t) / 0.5 - 1e-9)); // at most half a turn each
        for (let i = 0; i < n; i++) { add(Object.assign(more(o), { arc: { c, r, w: o.w || w, from: h - 0.25 * s, sweep: t / n, y: [r3(y), r3(y + (o.dy || 0) / n)], side: o.side || 0, tilt: o.tilt || 0 } }), Math.abs(t / n) * TAU * r); h += t / n; [x, z] = [c[0] - cos(h) * r * s, c[1] - sin(h) * r * s]; y += (o.dy || 0) / n; } return T;
      },
      turn(t, o) {
        o = o || {}; const s = t < 0 ? -1 : 1, a = w / 2, k = o.wedge === undefined ? w * 0.56 : o.wedge; add(Object.assign(more(o), { y: r3(y), out: [p(0, -a), p(w, -a), p(w, a), p(0, a)] }), w); if (k) wedges.push({ on: floors[floors.length - 1].id, pts: [p(w - k, -a * s), p(w, (-a + k) * s)], back: p(w, -a * s) }); [x, z] = p(a, a * s); h += t; return T;
      },
      room(l, b, o) { o = o || {}; const a = w / 2, c = Math.min((b - w) / 2, l / 2.5), q = b / 2; add(Object.assign(more(o), { y: r3(y), out: [p(0, -a), p(c, -q), p(l - c, -q), p(l, -a), p(l, a), p(l - c, q), p(c, q), p(0, a)] }), l); [x, z] = p(l, 0); return T; },
      gap(l, dy) { [x, z] = p(l, 0); y += dy || 0; return T; },
      jump(f, u, t, ny) { [x, z] = p(f, u); h += t; if (ny !== undefined) y = ny; return T; },
      at(i, f, u) { const q = from[i < 0 ? from.length + i : i]; if (q.f.arc) { const A = q.f.arc, s = A.sweep < 0 ? -1 : 1, a = A.from + A.sweep * f, r = A.r - (u || 0) * s; return [r3(A.c[0] + sin(a) * r), r3(A.c[1] - cos(a) * r)]; } return p(q.l * f, u || 0, q); },
      dir(i) { return from[i < 0 ? from.length + i : i].h; }, id: (i) => floors[i < 0 ? floors.length + i : i].id
    };
    return T;
  }
  // the end of a hole: cup on the last piece
  const hole = (name, par, T, f, u, o) => Object.assign({ name, par, tee: [0, 0, 0], cup: [...T.at(-1, f, u), T.id(-1)], floors: T.floors, wedges: T.wedges }, o);
  const wall = (T, i, f, a, b) => ({ on: T.id(i), kind: "stone", pts: [T.at(i, f, a), T.at(i, f, b)] });
  const HOLES = [];
  const add = (f) => HOLES.push(f());

  add(() => { // the way of lamps: a long double bend around an old tree
    const T = trail().go(8.5).bend(0.25, 4).go(6.5).bend(-0.25, 4).go(8);
    return hole("Der Laternenweg", 3, T, 0.8, -0.7, { pins: [{ on: "p2", r: 0.7, look: "tree", at: [T.at(2, 0.5, 0.35)] }], hints: [T.at(1, 0.8, 0), T.at(2, 0.6, -1), T.at(3, 0.7, 0), T.at(4, 0.4, 0)] });
  });
  add(() => { // a clearing full of glowing mushrooms, each throws the ball back
    const T = trail().go(7.5).room(9.5, 8.4).go(4).turn(0.25).go(9, { dy: 0.7 }).turn(-0.25).go(6);
    return hole("Die Pilzwiese", 3, T, 0.7, 0.8, { pins: [{ on: "p1", r: 0.3, look: "shroom", kick: 4.2, at: [[0.28, -1.2], [0.28, 1.5], [0.5, 0.1], [0.55, -2.6], [0.55, 2.9], [0.75, -1.3], [0.75, 1.4]].map(([f, u]) => T.at(1, f, u)) }], hints: [T.at(1, 0.4, -0.6), T.at(2, 0.5, 0), T.at(3, 0.7, -0.4), T.at(5, 0.6, 0.5)] });
  });
  add(() => { // the brook takes the ball along; the rocks in it do not
    const w = { flow: 6.5, look: "brook" }, T = trail().go(7).bend(-0.3, 5, w).go(7, w).bend(0.42, 5, w).go(5, w).room(6, 6.4).go(3.5);
    return hole("Der Bachlauf", 3, T, 0.45, 0.6, { pins: [{ on: "p1", r: 0.34, look: "rock", at: [T.at(1, 0.7, 0.5)] }, { on: "p2", r: 0.36, look: "rock", at: [T.at(2, 0.55, -0.7)] }, { on: "p3", r: 0.34, look: "rock", at: [T.at(3, 0.3, 0.7), T.at(3, 0.72, -0.5)] }, { on: "p5", r: 0.32, look: "shroom", kick: 3.8, at: [T.at(5, 0.45, -0.9), T.at(5, 0.62, 0.9), T.at(5, 0.85, -0.3)] }], stones: [], hints: [T.at(1, 0.5, 0), T.at(2, 0.5, 0.6), T.at(4, 0.5, 0), T.at(5, 0.8, 0)] });
  });
  add(() => { // two rings: the blue one is wide and leads to the beginning of the far lane, the violet one hides behind a mushroom and leads far ahead on it
    const T = trail().go(9).room(5, 6.4).jump(0, 10.5, 0.5).go(8).turn(-0.25).go(10).turn(-0.25).go(8);
    return hole("Die zwei Ringe", 2, T, 0.7, -0.6, { rails: [wall(T, 1, 0.86, -1.7, -0.9), wall(T, 1, 0.86, 0.9, 1.7)].slice(0, 0), pins: [{ on: "p1", r: 0.3, look: "shroom", kick: 3.6, at: [T.at(1, 0.55, 1.35)] }],
      doors: [{ on: "p1", at: T.at(1, 0.9, -0.95), dir: 0, half: 0.55, end: "p2", to: T.at(2, 0.1, 0), out: T.dir(2), color: "#3fa9ff" }, { on: "p1", at: T.at(1, 0.9, 1.05), dir: 0, half: 0.36, end: "p4", to: T.at(4, 0.55, 0), out: T.dir(4), color: "#c05cff" }], hints: [T.at(1, 0.95, -0.95), T.at(1, 0.95, 1.05), T.at(2, 0.9, 0), T.at(4, 0.8, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // through the hollow giant tree and around it down to the roots
    const T = trail().go(8.5, { dy: 0.9 }).go(5.5, { w: 1.6, look: "bark" }).go(2.5).bend(0.5, 3.4, { dy: -0.9, side: 0.2 }).go(8).turn(-0.25).go(7.5);
    return hole("Der hohle Baum", 3, T, 0.7, 0.7, { deco: [["giant", ...T.at(1, 0.5, 0), T.dir(1), 5.2]], hints: [T.at(1, 0.6, 0), T.at(3, 0.5, 0), T.at(4, 0.7, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // the bridges are made of moonlight: they fade away and come back
    const T = trail().go(8).go(6.5, { w: 2.6, look: "moon", blink: [0.13, 0], open: [0, 2] }).room(4.5, 5).turn(-0.25).go(4).go(6, { w: 2.6, look: "moon", blink: [0.13, 0.5], open: [0, 2] }).go(4).turn(0.25).go(6.5);
    return hole("Die Mondbrücken", 4, T, 0.7, 0.6, { hints: [T.at(2, 0.5, 0), T.at(3, 0.5, 0), T.at(6, 0.5, 0), T.at(8, 0.6, 0)] });
  });
  add(() => { // over the roof of the witch's house: with too little speed the ball comes back down
    const T = trail().go(8.5).go(4.2, { dy: 1.7, look: "roof" }).go(4.2, { dy: -1.7, look: "roof" }).go(3).turn(0.25).go(9).bend(0.25, 3.8).go(6.5);
    return hole("Das Hexendach", 3, T, 0.75, -0.8, { deco: [["cottage", ...T.at(1, 1, 0), T.dir(1)]], hints: [T.at(3, 0.6, 0), T.at(5, 0.7, 0), T.at(6, 0.6, 0), T.at(7, 0.5, 0)] });
  });
  add(() => { // the looping stands across the way; it takes a run-up
    const T = trail().go(11).go(5).go(5.5).bend(-0.5, 3.8, { side: 0.3 }).go(12);
    return hole("Der Looping", 3, T, 0.85, 0.5, { loops: [{ on: "p1", at: T.at(1, 0.5, 0), dir: T.dir(1), w: W }], hints: [T.at(1, 0.3, -0.3), T.at(3, 0.5, 0), T.at(4, 0.5, 0)] });
  });
  add(() => { // three star gates open one after the other
    const T = trail().go(8.5).go(6).go(5).turn(0.25).go(8).bend(-0.25, 4).go(7.5), G = [[1, 0.1, 0], [2, 0.1, 0.33], [4, 0.6, 0.66]];
    return hole("Die Sternentore", 5, T, 0.7, -0.7, { movers: G.map(([i, f, ph]) => ({ k: "press", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i), hx: 0.85, f: 0.17, ph, look: "star" })), rails: G.flatMap(([i, f]) => [wall(T, i, f, -1.75, -0.9), wall(T, i, f, 0.9, 1.75)]), hints: [T.at(1, 0.6, 0), T.at(2, 0.7, 0), T.at(4, 0.9, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // six mirrors of crystal: a ball that is struck like a ray of light runs through all of them. On the left a little ramp leads over the open edge, far across to the fifth leg
    const T = trail().go(10.5).turn(-0.25).go(4).turn(0.25).go(4.8).turn(0.25).go(4).turn(-0.25).go(6).turn(-0.25).go(6).turn(0.25).go(8);
    return hole("Der Kristallspiegel", 4, T, 0.75, 0.6, { gaps: [[-0.85, -11.5, 1.35]], kicks: [{ on: "p0", at: [-0.95, -6.2], dir: 0, w: 0.34, l: 1.3, h: 0.4 }], cut: { aim: [-0.95, -6.8], floors: ["kick0"], near: 27 }, hints: [T.at(0, 0.98, 0.2), T.at(2, 0.9, 0.2), T.at(4, 0.8, -0.2), T.at(6, 0.8, -0.2), T.at(8, 0.8, 0), T.at(10, 0.9, 0.2), T.at(12, 0.6, 0)] });
  });
  add(() => { // from leaf to leaf, each lies a little lower. Too quick is as bad as too slow
    const T = trail(1.9).go(6.5), pads = [], O = (x, z, r) => { const o = []; for (let i = 0; i < 14; i++) o.push([r3(x + sin(i / 14) * r), r3(z - cos(i / 14) * r)]); return o; };
    [[0.2, -6.9, 1.6], [1.6, -11.2, 1.3], [5.4, -13.7, 1.0], [9.9, -13.6, 0.7]].forEach(([x, z, y], i) => pads.push({ id: "leaf" + i, y, look: "leaf", out: O(x, z, 2.15), open: [...Array(14).keys()], mounds: [[x, z, 2.1, -0.32]] }));
    T.jump(0, 0, 0); const E = trail(0.1).jump(0, 0, 0); void E;
    const end = { id: "end", y: 0.1, open: [0], out: [[12.4, -15.2], [12.4, -12], [14, -12], [16, -10], [16, -2], [19.2, -2], [19.2, -11.6], [15.6, -15.2]] };
    return { name: "Die Seerosen", par: 3, tee: [0, 0, 0], cup: [17.9, -3.2, "end"], floors: T.floors.concat(pads, [end]).map((f) => (f.id === "p0" ? Object.assign(f, { open: [1] }) : f)), wedges: [{ on: "end", pts: [[14.9, -14.4], [18.1, -11.1]], back: [18.2, -14.5] }].slice(0, 0), ways: [[[0, -4], [0.1, -5.4]], [[0.8, -8.7], [1, -9.5]], [[3.2, -12.3], [3.8, -12.7]], [[7.4, -13.7], [8, -13.6]], [[11.8, -13.6], [12.8, -13.6]]], hints: [[0.2, -6.9], [1.6, -11.2], [5.4, -13.7], [9.9, -13.6], [13.6, -13.4], [17.4, -9.6]] };
  });
  add(() => { // along the roots: narrow, over humps, and the bends lean outwards, where a piece of the beam is missing
    const T = trail(0.8).go(8, { w: 2.7, keep: 1 }).bend(0.2, 5, { tilt: -0.45 }).go(8, { mounds: [[0.25, 0, 1.3, 0.26], [0.7, 0, 1.3, 0.26]] }).bend(-0.35, 4.6, { tilt: -0.45 }).go(6, { dy: -0.8 }).bend(0.25, 4).go(7);
    return hole("Der Wurzelpfad", 3, T, 0.75, -0.5, { gaps: [[...T.at(1, 0.7, -1.35), 1.7], [...T.at(3, 0.45, 1.35), 2.2]], hints: [T.at(1, 0.6, 0.6), T.at(2, 0.5, 0), T.at(3, 0.5, -0.6), T.at(4, 0.7, 0), T.at(5, 0.7, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // the brooms of the sorcerer's apprentice sweep to and fro
    const T = trail().go(8).go(11).turn(-0.25).go(8).turn(-0.25).go(9);
    return hole("Die Besen", 3, T, 0.75, 0.7, { movers: [[1, 0.12, 0, 0.2], [1, 0.45, 0.3, 0.24], [1, 0.78, 0.6, 0.2], [5, 0.3, 0.2, 0.22]].map(([i, f, ph, q]) => ({ k: "slide", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i), hx: 0.6, amp: 0.95, f: q, ph, look: "broom" })), hints: [T.at(1, 0.3, 0.6), T.at(1, 0.95, 0), T.at(3, 0.8, 0), T.at(5, 0.6, 0)] });
  });
  add(() => { // giant mushrooms carry a quick ball over the brook
    const T = trail(0.5).go(10.5, { open: [1] }).gap(4.2, -0.5).go(9, { open: [3] }).bend(0.25, 4.2).go(7, { open: [1] }).gap(3.6, 0).go(8, { open: [3] });
    return hole("Die Riesenpilze", 3, T, 0.7, -0.6, { hops: [{ on: "p0", at: T.at(0, 0.965, 0), dir: 0, w: 2.6, up: 0.42 }, { on: "p3", at: T.at(3, 0.94, 0), dir: T.dir(3), w: 2.6, up: 0.42 }], hints: [T.at(1, 0.5, 0), T.at(2, 0.6, 0), T.at(4, 0.5, 0)], ways: [[T.at(0, 0.97, 0), T.at(1, 0.12, 0)], [T.at(3, 0.95, 0), T.at(4, 0.12, 0)]] });
  });
  add(() => { // from the tree house down around the trunk, one and a half times, on wet moss that takes the ball along. On the right of the high deck the rail is missing: far below lies the last leg
    const T = trail(3).go(9, { over: 1 }).bend(1, 5.4, { dy: -1.5, side: 0.3, over: 1, flow: 10, look: "moss" }).bend(0.5, 5.4, { dy: -0.8, side: 0.3, flow: 10, look: "moss" }).go(10, { dy: -0.7, w: 3.2, w1: 2.3 }).turn(0.25).go(5).bend(-0.25, 4).go(6);
    return hole("Das Baumhaus", 3, T, 0.7, 0.6, { gaps: [[1.6, 0.6, 0.6]], cut: { aim: [1.6, 0.6], floors: [], near: 22 }, deco: [["giant2", 5.4, -6.8, 0, 7]], hints: [T.at(1, 0.6, 0), T.at(2, 0.6, 0), T.at(3, 0.6, 0), T.at(4, 0.6, 0), T.at(6, 0.6, 0), T.at(7, 0.5, 0), T.at(8, 0.5, 0)] });
  });
  add(() => { // a figure of eight that crosses over itself. From the bridge one may also drop down to the first leg, which only costs time
    const T = trail().go(9).go(6).bend(0.75, 3.9, { over: 1, side: 0.2, dy: 1.9 }).go(7.8, { over: 1 }).go(5, { dy: -1.5, over: 1 }).bend(0.5, 3.7, { dy: -0.4 }).go(5.5);
    return hole("Die Acht", 4, T, 0.7, -0.6, { hints: [T.at(1, 0.9, 0), T.at(2, 0.6, 0), T.at(3, 0.5, 0), T.at(4, 0.4, 0), T.at(5, 0.7, 0), T.at(6, 0.6, 0)] });
  });
  add(() => { // three trials: the bridge, the gate and the looping
    const T = trail().go(8.5).go(6, { w: 2.6, look: "moon", blink: [0.13, 0.1], open: [0, 2] }).go(3.5).turn(0.25).go(9).turn(0.25).go(9).go(5).go(4).bend(-0.25, 4).go(6.5);
    return hole("Die drei Prüfungen", 5, T, 0.7, 0.5, { movers: [{ k: "press", on: "p4", at: T.at(4, 0.55, 0), dir: T.dir(4), hx: 0.8, f: 0.15, ph: 0.2, look: "star" }], rails: [wall(T, 4, 0.55, -1.75, -0.9), wall(T, 4, 0.55, 0.9, 1.75)], loops: [{ on: "p7", at: T.at(7, 0.5, 0), dir: T.dir(7), w: W }], hints: [T.at(2, 0.5, 0), T.at(4, 0.3, 0), T.at(4, 0.9, 0), T.at(6, 0.6, 0), T.at(7, 0.3, -0.3), T.at(8, 0.6, 0), T.at(10, 0.5, 0)] });
  });
  add(() => { // the last way: past the mushrooms, down the brook, through the brooms and the gate into the sorcerer's tower
    const w = { flow: 6.5, look: "brook" }, T = trail(0.7).go(9).bend(0.25, 4.5).go(6, { dy: -0.7 }).bend(-0.3, 5, w).go(7, w).bend(0.3, 5, w).go(10).turn(0.25).go(9).room(5, 5.4);
    return hole("Der Zauberturm", 4, T, 0.62, 0, { pins: [{ on: "p0", r: 0.28, look: "shroom", kick: 3.8, at: [T.at(0, 0.6, -0.8), T.at(0, 0.8, 0.8)] }], movers: [{ k: "slide", on: "p6", at: T.at(6, 0.35, 0), dir: T.dir(6), hx: 0.6, amp: 0.95, f: 0.22, look: "broom" }, { k: "slide", on: "p6", at: T.at(6, 0.7, 0), dir: T.dir(6), hx: 0.6, amp: 0.95, f: 0.22, ph: 0.5, look: "broom" }, { k: "press", on: "p8", at: T.at(8, 0.8, 0), dir: T.dir(8), hx: 0.8, f: 0.15, look: "star" }], rails: [wall(T, 8, 0.8, -1.75, -0.9), wall(T, 8, 0.8, 0.9, 1.75)], deco: [["tower", ...T.at(9, 0.62, 0), T.dir(9)]], hints: [T.at(1, 0.6, 0), T.at(2, 0.5, 0), T.at(4, 0.5, 0), T.at(6, 0.5, 0), T.at(6, 0.97, 0), T.at(8, 0.6, 0)] });
  });
  HOLES.find((h) => h.name === "Der Kristallspiegel").tee = [-0.95, 0, 0.02];
  for (const h of HOLES) h.place = PLACE[h.name] || [0, 0, 0];
  return { id: "zauber", ground: -0.12, holes: HOLES, paths: [], wide: 80 };
});
