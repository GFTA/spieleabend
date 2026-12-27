// Minigolf: the forgotten temple, 18 long drawn holes in the jungle, over lava and through old traps. Only data; walked with trail() (trail.js), built by free.js, drawn by jungle.js.
// More fields: carts: { on, gate, dir, pts: [[x, y, z], …], out, end, v } a mine cart that takes the ball along its track · geysers: { on, at, r, dir, v: [forward, up] } a vent that
// blows whatever touches it up and on · floods: { on, from, to, w, f } a trench in which the lava rises and falls · plates: { on, at, r } a stone that holds the gates with plate: seconds
// open · movers log with r: a rolling ball of stone · a floor's cross: its flow runs so many turns beside its direction (a river across the lane) · side: a half pipe
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./trail.js"));
  else root.MinigolfTemple = factory(root.MinigolfTrail);
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";
  const { trail, hole, wall, r3, W } = R;
  // where each hole lies: [x, z, turn]
  const PLACE = {"Der Dschungelpfad": [-19, 8, 0.25], "Die Halbröhre": [13, -4, 0.5], "Die rollenden Kugeln": [-8, 37, 0], "Die Lore": [-33, 31, 0], "Die Dampfspalten": [-6, -28, 0.25], "Der Pfad der Zeichen": [4, -21, 0.75], "Die Geysire": [-5, -35, 0.25], "Die Riesenschlange": [36, -21, 0.5], "Die Pendeläxte": [22, 18, 0.5], "Der Lavapegel": [1, 48, 0.75], "Die Drehbrücke": [-34, 39, 0.75], "Die Druckplatte": [-68, 27, 0], "Die Pfeilfalle": [-60, -12, 0.25], "Der reißende Fluss": [-29, -33, 0], "Die Knochenbrücke": [-11, -68, 0.75], "Der Steingott": [-52, -61, 0], "Die Tempeltreppe": [-37, -58, 0.5], "Das Herz des Vulkans": [3, -68, 0]};
  const HOLES = [], add = (f) => HOLES.push(f()), gateOf = (T, i, f) => [wall(T, i, f, -1.75, -0.95), wall(T, i, f, 0.95, 1.75)];

  add(() => { // the way in: two wide bends through the jungle, roots under the stones. Over the bank of the first bend a bold ball gets onto the last leg
    const T = trail().go(10).bend(-0.25, 4.6, { side: 0.25 }).go(8, { mounds: [[0.3, -0.4, 1.5, 0.24], [0.7, 0.5, 1.5, 0.24]] }).bend(0.4, 4.6, { side: 0.25 }).go(10);
    return hole("Der Dschungelpfad", 3, T, 0.8, -0.6, { pins: [{ on: "p4", r: 0.42, look: "head", at: [T.at(4, 0.42, 0.5)] }], hints: [T.at(1, 0.6, 0), T.at(2, 0.6, 0), T.at(3, 0.6, 0), T.at(4, 0.5, -0.8)] });
  });
  add(() => { // a half pipe of stone: too far up the wall and the ball swings from side to side, past the pillars or into them
    const T = trail().go(7.5).go(17, { w: 4.4, side: 1.1 }).go(4).turn(0.25).go(9.5).bend(-0.25, 4).go(5.5);
    return hole("Die Halbröhre", 3, T, 0.6, 0.7, { pins: [{ on: "p1", r: 0.3, look: "pillar", at: [T.at(1, 0.24, -0.5), T.at(1, 0.44, 0.6), T.at(1, 0.64, -0.6), T.at(1, 0.84, 0.5)] }], hints: [T.at(1, 0.5, -1.2), T.at(1, 0.9, -0.6), T.at(2, 0.9, 0), T.at(4, 0.7, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // balls of stone roll down the long stairs: run between two of them, there are niches on both sides
    const T = trail().go(7.5).go(12, { dy: 1.9 }).go(4.5).turn(-0.25).go(9).turn(-0.25).go(9, { dy: -1.2 }).go(5);
    return hole("Die rollenden Kugeln", 3, T, 0.6, -0.6, { movers: [{ k: "log", on: "p1", at: T.at(1, 0.5, -0.75), dir: 0, amp: 6, hx: 0.6, r: 0.62, f: 0.11, look: "boulder" }, { k: "log", on: "p1", at: T.at(1, 0.5, 0.75), dir: 0, amp: 6, hx: 0.6, r: 0.62, f: 0.11, ph: 0.5, look: "boulder" }], hints: [T.at(2, 0.7, 0), T.at(4, 0.7, 0), T.at(6, 0.9, 0), T.at(7, 0.6, 0)] });
  });
  add(() => { // the mine cart takes the ball over the gorge, up and down and around the corner
    const T = trail().go(9.5, { open: [1] }).jump(24, 12, 0.25, 0.8).go(7, { open: [3] }).turn(-0.25).go(9, { dy: -0.8 }).bend(0.25, 4).go(5.5), a = T.at(1, 0, 0);
    return hole("Die Lore", 3, T, 0.6, 0.7, { carts: [{ on: "p0", gate: T.at(0, 0.985, 0), dir: 0, half: 1.4, pts: [[0, 0.2, -10.5], [0.2, 1.3, -14.5], [1.2, 2.6, -18.5], [3.6, 2.2, -21.6], [6.6, 1.1, -22.1], [a[0] - 2.4, 0.95, a[1]], [a[0] - 0.4, 0.92, a[1]]], out: 0.25, end: "p1", v: 8.5, exit: 3.2 }], hints: [T.at(0, 1, 0), T.at(1, 0.9, 0), T.at(3, 0.7, 0), T.at(5, 0.5, 0)] });
  });
  add(() => { // walls of steam shoot out of the cracks. The one at the back opens and shuts first: whoever strikes hard as soon as the one in front opens gets through all three
    const T = trail().go(8.5).go(13).turn(0.25).go(11).bend(0.25, 4).go(6), J = [[1, 0.12, 0], [1, 0.5, 0.07], [1, 0.88, 0.14], [3, 0.55, 0.15]];
    return hole("Die Dampfspalten", 4, T, 0.6, -0.7, { movers: J.map(([i, f, ph]) => ({ k: "press", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i), hx: 1.58, hz: 0.16, f: 0.17, ph, look: "steam" })), hints: [T.at(1, 0.3, 0), T.at(1, 0.7, 0), T.at(2, 0.4, 0), T.at(3, 0.85, 0), T.at(5, 0.5, 0)] });
  });
  add(() => { // only the stones with the sign of the sun carry; between them the lava glows
    const T = trail(0.4).go(8.5, { open: [1] }), S = 2.1, tile = [[0, 0], [1, 1], [1, 2], [0, 3], [-1, 4], [-1, 5], [0, 6]], z0 = -6.3, floors = T.floors.slice();
    tile.forEach(([u, v], i) => { const x = u * 1.2, z = z0 - v * S; floors.push({ id: "sign" + i, y: 0.4, look: "sign", open: [0, 1, 2, 3], out: [[r3(x - 1.45), r3(z)], [r3(x + 1.45), r3(z)], [r3(x + 1.45), r3(z - S)], [r3(x - 1.45), r3(z - S)]] }); });
    const E = trail(0.4).jump(8.5 + 7 * S, 0, 0, 0.4).go(4, { open: [3] }).turn(0.25).go(11).turn(0.25).go(9); E.floors.forEach((f) => { f.id = "e" + f.id; }); E.wedges.forEach((w) => { w.on = "e" + w.on; });
    return { name: "Der Pfad der Zeichen", par: 3, tee: [0, 0, 0], cup: [...E.at(-1, 0.75, 0.6), "ep4"], floors: floors.concat(E.floors), wedges: E.wedges, hints: [...tile.map(([u, v]) => [u * 1.2, z0 - (v + 0.5) * S]), E.at(0, 0.6, 0), E.at(2, 0.8, 0), E.at(4, 0.5, 0)] };
  });
  add(() => { // two terraces: whatever rolls onto the vent is blown up to the next one, at any time
    const T = trail().go(10.5).jump(1.1, 0, 0, 1.5).go(11, { open: [3] }).jump(1.1, 0, 0, 3).go(3.2, { open: [3] }).turn(0.25).go(9, { dy: -1.2 }).bend(-0.25, 4.2).go(6);
    return hole("Die Geysire", 4, T, 0.6, 0.7, { geysers: [{ on: "p0", at: T.at(0, 0.92, 0), r: 0.85, dir: 0, v: [2.4, 6.2] }, { on: "p1", at: T.at(1, 0.92, 0), r: 0.85, dir: 0, v: [2.4, 6.2] }], ways: [[T.at(0, 0.92, 0), T.at(1, 0.12, 0)], [T.at(1, 0.92, 0), T.at(2, 0.4, 0)]], hints: [T.at(0, 0.92, 0), T.at(1, 0.92, 0), T.at(3, 0.5, 0), T.at(4, 0.8, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // over the back of the giant snake, no beams, and it winds. Its open mouth is the end
    const o = { w: 2.3, look: "snake", open: undefined }, T = trail(0.7).go(8).bend(0.2, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(-0.4, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(0.4, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(-0.2, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).go(9); void o;
    const inner = [1, 2, 3, 4].flatMap((i) => [0.3, 0.5, 0.7].map((f) => [...T.at(i, f, (i % 2 ? 1 : -1) * 1.25), 1.7]));
    return hole("Die Riesenschlange", 3, T, 0.75, 0, { gaps: inner, deco: [["snakehead", ...T.at(5, 0.75, 0), T.dir(5)], ["snaketail", ...T.at(1, 0, 0), T.dir(0)]], hints: [T.at(1, 0.6, 0.2), T.at(2, 0.5, -0.2), T.at(3, 0.5, 0.2), T.at(4, 0.6, 0), T.at(5, 0.4, 0)] });
  });
  add(() => { // three axes swing across the way
    const T = trail().go(8.5).go(14).bend(0.25, 4).go(8).turn(-0.25).go(7.5);
    return hole("Die Pendeläxte", 3, T, 0.65, -0.7, { movers: [[1, 0.15, 0, 0.27], [1, 0.48, 0.3, 0.33], [1, 0.81, 0.6, 0.27], [3, 0.5, 0.2, 0.3]].map(([i, f, ph, q]) => ({ k: "pend", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i), amp: 1.35, f: q, ph, look: "axe" })), hints: [T.at(1, 0.3, 0.8), T.at(1, 0.65, -0.8), T.at(1, 0.97, 0), T.at(3, 0.85, 0), T.at(5, 0.6, 0)] });
  });
  add(() => { // lava rises in the trench and falls again. On the left a narrow ledge leads along over it, always dry, for a very steady hand
    const T = trail(0.7).go(8.5).go(4.4, { dy: -0.7 }).go(7).go(4.4, { dy: 0.7 }).go(3).turn(0.25).go(9.5).bend(0.25, 4).go(6);
    return Object.assign(hole("Der Lavapegel", 3, T, 0.6, 0.6, { cut: { aim: [-1.12, -6.3], floors: ["ledge"], near: 24 }, floods: [{ on: "p2", from: T.at(2, 0.02, 0), to: T.at(2, 0.98, 0), w: W, f: 0.13 }], hints: [T.at(1, 0.9, 0), T.at(4, 0.7, 0), T.at(6, 0.7, 0), T.at(8, 0.5, 0)] }), { tee: [-1.12, 0, 0.01], floors: T.floors.concat({ id: "ledge", ramp: [[-1.12, -6.1], [-1.12, -22.3], 0.7, 0.7], wood: 0.3, look: "ledge", out: [[-1.27, -6.1], [-0.97, -6.1], [-0.97, -22.3], [-1.27, -22.3]] }) });
  });
  add(() => { // the bridge turns on a pier in the abyss: straight on it leads to the short way with the leap, to the right to the long and safe one (stop on the pier)
    const T = trail(0.6).go(9, { open: [1] }).go(8, { w: 2.4, look: "turn", blink: [0.11, 0, 0.1], open: [0, 2] }).go(9, { open: [3] }).jump(-13, 4, 0.25).go(8, { open: [3] }).bend(-0.25, 4).go(12).turn(-0.25).go(16); T.floors.push({ id: "side", y: 0.6, look: "turn", blink: [0.11, 0.5, 0.1], open: [0, 1, 2], out: [[-4, -9.6], [4, -9.6], [4, -12], [-4, -12]] }, { id: "pier", y: 0.6, look: "pier", open: [0, 1, 2, 3, 4, 5, 6, 7], out: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r3(2 * Math.sin((i + 0.5) * Math.PI / 4)), r3(-10.8 - 2 * Math.cos((i + 0.5) * Math.PI / 4))]) });
    return Object.assign(hole("Die Drehbrücke", 4, T, 0.6, 0.6, { kicks: [{ on: "p2", at: T.at(2, 0.66, 0), dir: 0, w: 0.9, l: 1.5, h: 0.34 }], cut: { aim: T.at(1, 0.5, 0), floors: ["kick0"], near: 16 }, hints: [T.at(1, 0.5, 0), T.at(2, 0.6, 0), T.at(3, 0.6, 0), T.at(5, 0.6, 0)] }), { cup: [...T.at(7, 0.3, 0.6), "p7"] });
  });
  add(() => { // the stone gate opens while something lies on a plate, and for a few seconds more: stop there and go on, or roll over it and off the wall straight through
    const T = trail().go(8.5).room(10, 7.4).go(6).turn(0.25).go(10).bend(-0.25, 4).go(6.5);
    return hole("Die Druckplatte", 4, T, 0.65, 0.7, { plates: [{ on: "p1", at: T.at(1, 0.55, -2.1), r: 0.95 }, { on: "p1", at: T.at(1, 0.55, 2.1), r: 0.95 }], movers: [{ k: "press", on: "p2", at: T.at(2, 0.12, 0), dir: 0, hx: 0.88, f: 0, ph: 0.75, plate: 5, look: "slab" }], rails: gateOf(T, 2, 0.12), hints: [T.at(1, 0.55, -2.1), T.at(1, 0.55, 2.1), T.at(1, 0.95, 0), T.at(2, 0.6, 0), T.at(4, 0.7, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // stone faces spit darts across the passage
    const T = trail().go(8.5).go(13).turn(-0.25).go(8).bend(0.25, 4).go(8), D = [[1, 0.1, 0, 0.5, 1], [1, 0.32, 0.4, 0.62, -1], [1, 0.54, 0.1, 0.5, 1], [1, 0.76, 0.7, 0.62, -1], [3, 0.5, 0.3, 0.55, 1]];
    return hole("Die Pfeilfalle", 3, T, 0.7, -0.6, { movers: D.map(([i, f, ph, q, s]) => ({ k: "log", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i) + 0.25 * s, amp: 1.5, hx: 0.07, f: q, ph, look: "dart" })), hints: [T.at(1, 0.95, 0), T.at(2, 0.4, 0), T.at(3, 0.85, 0), T.at(5, 0.5, 0)] });
  });
  add(() => { // the river runs across the lane and over the edge on the right: aim upstream
    const c = { look: "river", flow: 2.7, cross: 0.25, open: [2] }, T = trail(0.8).go(8.5).go(6.5, c).go(4.5).go(6.5, { look: "river", flow: 2.7, cross: -0.25, open: [0] }).go(4).turn(0.25).go(10).turn(0.25).go(8);
    return hole("Der reißende Fluss", 4, T, 0.7, -0.6, { hints: [T.at(1, 0.5, -1), T.at(2, 0.6, 0), T.at(3, 0.5, 1), T.at(4, 0.7, 0), T.at(6, 0.7, 0), T.at(8, 0.5, 0)] });
  });
  add(() => { // over the backbone of a giant, up and down, the ribs hold a little
    const T = trail(0.6).go(8.5).go(6.5, { dy: 1.1, w: 1.7, look: "bone" }).go(7, { w: 1.7, look: "bone" }).go(6.5, { dy: -1.1, w: 1.7, look: "bone" }).go(4).bend(-0.3, 4.4).go(9), g = []; for (const i of [1, 2, 3]) for (const f of [0.17, 0.5, 0.83]) for (const s of [-1, 1]) g.push([...T.at(i, f, s * 0.85), 1.25]);
    return hole("Die Knochenbrücke", 3, T, 0.7, 0.6, { gaps: g, hints: [T.at(2, 0.5, 0), T.at(4, 0.6, 0), T.at(5, 0.6, 0), T.at(6, 0.5, 0)] });
  });
  add(() => { // the tongue of the stone god is a ramp: over the lava into the open hand, or by the long way around the gorge
    const T = trail(0.5).go(10.5).go(2.6).turn(0.25).go(8).turn(-0.25).go(5).turn(-0.25).go(8).bend(0.25, 4).go(7).turn(0.25, { wedge: 0 }).go(7.5);
    return Object.assign(hole("Der Steingott", 4, T, 0.8, -0.7, { kicks: [{ on: "p0", at: T.at(0, 0.72, -0.82), dir: 0, w: 0.6, l: 1.7, h: 0.66 }], deco: [["stonegod", -1.45, -15.7, 0]], cut: { aim: T.at(0, 0.72, -0.82), floors: ["kick0"], near: 16 }, hints: [T.at(1, 0.8, 0.4), T.at(3, 0.7, 0), T.at(5, 0.7, 0), T.at(7, 0.7, 0), T.at(8, 0.6, 0), T.at(9, 0.7, 0), T.at(11, 0.4, 0)] }), { tee: [-0.4, 0, 0] });
  });
  add(() => { // down the steps of the pyramid, each a cliff; from the corner of the top one a leap leads straight down to the last
    const T = trail(3.2).go(9, { open: [1] }).jump(0, 0, 0, 2.6).go(6, { w: 4.6, open: [1] }).jump(0, 0, 0, 2).room(5, 7).turn(0.25).go(6, { open: [1] }).jump(0, 0, 0, 1.4).go(6, { w: 4.6, open: [1] }).jump(0, 0, 0, 0.8).room(5, 7).turn(0.25).go(6, { open: [1] }).jump(0, 0, 0, 0.2).go(9);
    return hole("Die Tempeltreppe", 3, T, 0.75, -0.6, { hints: [T.at(1, 0.5, 0), T.at(2, 0.8, 0), T.at(4, 0.7, 0), T.at(5, 0.5, 0), T.at(6, 0.8, 0), T.at(8, 0.7, 0), T.at(9, 0.4, 0)] });
  });
  add(() => { // the heart of the volcano: past the steam and the balls of stone, down in the cart, through the half pipe and up to the crater
    const T = trail(1).go(9).go(9).turn(0.25).go(8.5, { open: [1] }).jump(13, 15, 0.25, 0).go(6, { open: [3] }).go(15, { w: 4.4, side: 1.1 }).go(4).turn(0.25).go(8).room(6.5, 6.4, { mounds: [] }), a = T.at(4, 0, 0), g = T.at(3, 0.985, 0);
    return hole("Das Herz des Vulkans", 5, T, 0.55, 0, { movers: [{ k: "press", on: "p1", at: T.at(1, 0.15, 0), dir: 0, hx: 1.58, hz: 0.16, f: 0.17, look: "steam" }, { k: "press", on: "p1", at: T.at(1, 0.75, 0), dir: 0, hx: 1.58, hz: 0.16, f: 0.17, ph: 0.5, look: "steam" }, { k: "pend", on: "p8", at: T.at(8, 0.5, 0), dir: T.dir(8), amp: 1.35, f: 0.3, look: "axe" }], pins: [{ on: "p5", r: 0.3, look: "pillar", at: [T.at(5, 0.3, 0.6), T.at(5, 0.55, -0.6), T.at(5, 0.8, 0.6)] }],
      carts: [{ on: "p3", gate: g, dir: T.dir(3), half: 1.4, pts: [[g[0] + 2.5, 1.2, g[1]], [g[0] + 6.5, 2.4, g[1] + 0.6], [g[0] + 10.5, 1.9, g[1] + 3], [g[0] + 12.7, 0.9, g[1] + 7.5], [a[0], 0.3, a[1] - 2.6], [a[0], 0.12, a[1] - 0.4]], out: T.dir(4), end: "p4", v: 9, exit: 3.4 }], deco: [["crater", ...T.at(9, 0.55, 0), T.dir(9)]], hints: [T.at(1, 0.45, 0), T.at(2, 0.4, 0), T.at(3, 1, 0), T.at(4, 0.8, 0), T.at(5, 0.6, 0.8), T.at(6, 0.8, 0), T.at(8, 0.9, 0), T.at(9, 0.5, 0)] });
  });
  for (const h of HOLES) h.place = PLACE[h.name] || [0, 0, 0];
  return { id: "tempel", ground: -0.12, holes: HOLES, paths: [], wide: 95 };
});
