// Minigolf: the forgotten temple, 18 drawn holes in the jungle, over lava and through old traps. Courts with blocks, steps and several ways instead of lanes, so that every
// stroke asks something else and full power is mostly wrong (measured by test/dull.js). Only data; walked with trail() (trail.js), built by free.js, drawn by jungle.js.
// More fields: carts: { on, gate, dir, pts: [[x, y, z], …], out, end, v } a mine cart that takes the ball along its track · geysers: { on, at, r, dir, v: [forward, up] } a vent that
// blows whatever touches it up and on · floods: { on, from, to, w, f } a trench in which the lava rises and falls · plates: { on, at, r } a stone that holds the gates with plate: seconds
// open · movers log with r: a rolling ball of stone · a floor's cross: its flow runs so many turns beside its direction (a river across the lane) · side: a half pipe
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./trail.js"));
  else root.MinigolfTemple = factory(root.MinigolfTrail);
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";
  const { trail, hole, wall, block, diamond, r3, W } = R;
  // where each hole lies: [x, z, turn]
  const PLACE = {"Der Dschungelpfad": [-10, 11, 0], "Die Halbröhre": [-6, -16, 0.25], "Die rollenden Kugeln": [14, -7, 0.5], "Die Lore": [24, 25, 0], "Die Dampfspalten": [30, -9, 0], "Der Pfad der Zeichen": [49, -33, 0.5], "Die Geysire": [22, -26, 0.75], "Die Riesenschlange": [-16, -31, 0.5], "Die Pendeläxte": [-26, 20, 0.25], "Der Lavapegel": [-4, 37, 0.75], "Die Drehbrücke": [-45, 25, 0], "Die Druckplatte": [-33, -11, 0], "Die Pfeilfalle": [-20, -37, 0], "Der reißende Fluss": [-6, -65, 0.75], "Die Knochenbrücke": [-42, -63, 0.5], "Der Steingott": [-53, -29, 0.5], "Die Tempeltreppe": [-53, 18, 0.75], "Das Herz des Vulkans": [3, -68, 0]};
  const HOLES = [], add = (f) => HOLES.push(f()), gateOf = (T, i, f) => [wall(T, i, f, -1.75, -0.95), wall(T, i, f, 0.95, 1.75)];

  add(() => { // the way in: a stone in the middle of the first court throws back whoever just shoots straight. Around it, or over the side in one bank
    const T = trail().go(6.5).room(9.5, 8.6).go(3).turn(0.25, { wedge: 0 }).room(8.5, 8);
    return hole("Der Dschungelpfad", 3, T, 0.45, -2.7, { blocks: [diamond(T, 1, 0.5, 0, 1.55), block(T, 4, 0.42, -1.25, 0.5, 3.4)], pins: [{ on: "p4", r: 0.42, look: "head", at: [T.at(4, 0.62, 1.9)] }], hints: [T.at(1, 0.45, -2.9), T.at(1, 0.45, 2.9), T.at(2, 0.5, 0), T.at(3, 0.5, 0), T.at(4, 0.8, -1.5), T.at(4, 0.8, 0.5)] });
  });
  add(() => { // a half pipe: three thick pillars stand in its middle, one swings around them. Then a drop: too fast and the ball ends in the lava behind the cup
    const T = trail(1.2).go(6).go(16, { w: 5, side: 1.25 }).go(2.6, { open: [1] }).jump(0, 0, 0, 0).room(8.5, 8.6);
    return hole("Die Halbröhre", 3, T, 0.34, 2.1, { pins: [{ on: "p1", r: 0.5, look: "pillar", at: [T.at(1, 0.26, 0), T.at(1, 0.53, 0), T.at(1, 0.8, 0)] }], lava: [{ on: "p3", at: T.at(3, 0.74, 0), r: [2.9, 0.85], turn: 0 }], hints: [T.at(1, 0.3, 1.4), T.at(1, 0.3, -1.4), T.at(1, 0.9, 0), T.at(2, 0.9, 0), T.at(3, 0.3, 0.6)] });
  });
  add(() => { // balls of stone roll down the long stairs: run between two of them. On top two ways: straight down the narrow chute without beams, or around by the wide ramp
    const T = trail().go(7).go(9, { dy: 1.2 }).room(6.5, 7.4).go(7, { dy: -1.2, w: 1.3, open: [0, 2] }).room(7.5, 7.4), Q = trail(1.2, { x: 3.7, z: -17.05, h: 0.25, id: "q" }).go(3).turn(-0.25).go(6.2, { dy: -1.2 }).go(4.6).turn(-0.25).go(3);
    const h = hole("Die rollenden Kugeln", 3, T, 0.62, -2.2, { movers: [{ k: "log", on: "p1", at: T.at(1, 0.5, -0.75), dir: 0, amp: 4.5, hx: 0.6, r: 0.62, f: 0.12, look: "boulder" }, { k: "log", on: "p1", at: T.at(1, 0.5, 0.75), dir: 0, amp: 4.5, hx: 0.6, r: 0.62, f: 0.12, ph: 0.5, look: "boulder" }], hints: [T.at(2, 0.4, 0), T.at(2, 0.9, 0), Q.at(1, 0.5, 0), Q.at(4, 0.5, 0), Q.at(5, 0.8, 0), T.at(4, 0.3, 0)] });
    h.floors = h.floors.concat(Q.floors); h.wedges = h.wedges.concat(Q.wedges); return h;
  });
  add(() => { // two mine carts wait at the gorge: the narrow gate on the left leads straight to the green, the wide one on the right sets one down far away
    const T = trail().go(6).go(5.5, { w: 9 }), B = trail(0.6, { x: 6.5, z: -17.5, h: 0.25, id: "b" }).go(4.5, { open: [3] }).turn(-0.25).go(5.2).turn(-0.25).go(7.4).room(8, 8), g = T.at(1, 0.985, -3.3), k = T.at(1, 0.985, 2.5), a = [-1.4, -21.2];
    return { name: "Die Lore", par: 3, tee: [0, 0, 0], cup: [...B.at(5, 0.55, -1.9), "b5"], floors: T.floors.concat(B.floors), wedges: B.wedges, gaps: [[...g, 1.3], [...k, 2.5]], blocks: [block(T, 1, 0.5, -2.1, 0.45, 2.6)], ways: [[g, a], [k, B.at(0, 0.2, 0)]],
      carts: [{ on: "p1", gate: g, dir: 0, half: 0.45, pts: [[-3.3, 0.4, -11.5], [-3.4, 1.9, -14.6], [-2.6, 2.3, -17.6], [-1.6, 1.3, -20], [a[0], 0.72, a[1]]], out: 0, end: "b5", v: 8.5, exit: 1.6 }, { on: "p1", gate: k, dir: 0, half: 1.05, pts: [[2.5, 0.3, -11.3], [2.7, 1.3, -14.2], [3.6, 1.2, -16.6], [5.2, 0.8, -17.5], [6.3, 0.72, -17.5]], out: 0.25, end: "b0", v: 7, exit: 2.4 }], hints: [g, k, B.at(0, 0.9, 0), B.at(1, 0.5, 0), B.at(2, 0.9, 0), B.at(4, 0.8, 0), B.at(5, 0.4, 0)] };
  });
  add(() => { // walls of steam shoot out of the cracks. The one at the back opens and shuts first: whoever strikes hard as soon as the one in front opens gets through all three
    const T = trail().go(8.5).go(13).turn(0.25, { wedge: 0 }).go(3.4).room(10, 8.6, { mounds: [[0.42, -4.4, 4.6, 1.15]] }), J = [[1, 0.12, 0], [1, 0.5, 0.07], [1, 0.88, 0.14], [3, 0.5, 0.15]];
    return hole("Die Dampfspalten", 4, T, 0.72, -1.5, { movers: J.map(([i, f, ph]) => ({ k: "press", on: "p" + i, at: T.at(i, f, 0), dir: T.dir(i), hx: 1.58, hz: 0.16, f: 0.17, ph, look: "steam" })), hints: [T.at(1, 0.3, 0), T.at(1, 0.7, 0), T.at(2, 0.4, 0), T.at(3, 0.9, 0), T.at(4, 0.3, 1.5), T.at(4, 0.6, 1.8)] });
  });
  add(() => { // only the stones with the sign of the sun carry; between them the lava glows
    const T = trail(0.4).go(8.5, { open: [1] }), S = 2.1, tile = [[0, 0], [1, 1], [1, 2], [0, 3], [-1, 4], [-1, 5], [0, 6]], z0 = -6.3, floors = T.floors.slice();
    tile.forEach(([u, v], i) => { const x = u * 1.2, z = z0 - v * S; floors.push({ id: "sign" + i, y: 0.4, look: "sign", open: [0, 1, 2, 3], out: [[r3(x - 1.45), r3(z)], [r3(x + 1.45), r3(z)], [r3(x + 1.45), r3(z - S)], [r3(x - 1.45), r3(z - S)]] }); });
    const E = trail(0.4).jump(8.5 + 7 * S, 0, 0, 0.4).go(3.5, { open: [3] }).turn(0.25).room(9, 8.6); E.floors.forEach((f) => { f.id = "e" + f.id; }); E.wedges.forEach((w) => { w.on = "e" + w.on; });
    return { name: "Der Pfad der Zeichen", par: 3, tee: [0, 0, 0], cup: [...E.at(-1, 0.84, 0), "ep2"], lava: [{ on: "ep2", at: E.at(2, 0.48, 0), r: [1.7, 1.7] }], floors: floors.concat(E.floors), wedges: E.wedges, hints: [...tile.map(([u, v]) => [u * 1.2, z0 - (v + 0.5) * S]), E.at(0, 0.6, 0), E.at(1, 0.5, 0), E.at(2, 0.5, -2.8), E.at(2, 0.5, 2.8)] };
  });
  add(() => { // vents that blow whatever touches them, always the same way (arrows). The big one in front lifts to the first terrace, the small one behind the stone right up to the cup, the red ones back
    const T = trail().go(6).room(9.5, 9).jump(1.2, 0, 0, 1.5).room(7, 8.4).jump(0, 0, 0, 3).room(8, 8.4), V = (i, f, u, r, dir, v, color) => ({ on: T.id(i), at: T.at(i, f, u), r, dir, v, color });
    return hole("Die Geysire", 3, T, 0.62, -1.7, { blocks: [diamond(T, 1, 0.44, -2.5, 1.05)], geysers: [V(1, 0.8, 2.6, 0.8, 0, [4.2, 6.6]), V(1, 0.73, -2.9, 0.4, 0, [6.9, 9.2], "#ffd23f"), V(1, 0.55, 0.3, 0.62, 0.5, [3, 4], "#ff5a4a"), V(2, 0.78, -2.3, 0.62, 0, [2.4, 6.6]), V(2, 0.5, 0.9, 0.62, 0.5, [4.8, 3.6], "#ff5a4a")], ways: [[T.at(1, 0.8, 2.6), T.at(2, 0.25, 2.6)], [T.at(1, 0.73, -2.9), T.at(3, 0.4, -2.4)], [T.at(2, 0.78, -2.3), T.at(3, 0.3, -2.3)]], hints: [T.at(1, 0.8, 2.6), T.at(1, 0.73, -2.9), T.at(1, 0.6, -1.2), T.at(2, 0.78, -2.3), T.at(3, 0.5, 0)] });
  });
  add(() => { // over the back of the giant snake, no beams, and it winds. Its open mouth is the end
    const o = { w: 2.3, look: "snake", open: undefined }, T = trail(0.7).go(8).bend(0.2, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(-0.4, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(0.4, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).bend(-0.2, 5.2, { w: 2.5, look: "snake", tilt: 0.25 }).go(9); void o;
    const inner = [1, 2, 3, 4].flatMap((i) => [0.3, 0.5, 0.7].map((f) => [...T.at(i, f, (i % 2 ? 1 : -1) * 1.25), 1.7]));
    return hole("Die Riesenschlange", 3, T, 0.75, 0, { gaps: inner, deco: [["snakehead", ...T.at(5, 0.75, 0), T.dir(5)], ["snaketail", ...T.at(1, 0, 0), T.dir(0)]], hints: [T.at(1, 0.6, 0.2), T.at(2, 0.5, -0.2), T.at(3, 0.5, 0.2), T.at(4, 0.6, 0), T.at(5, 0.4, 0)] });
  });
  add(() => { // a wall with three doors: the one in the middle has a quick axe, the wide one on the right a slow one, the narrow one on the left none
    const T = trail().go(6.5).room(10, 9.4).go(3).bend(0.25, 5, { tilt: 0.8, w: 4 }).room(8, 7.4, { mounds: [[0.55, 0.4, 2.2, 0.42]] }), bar = (a, b) => block(T, 1, 0.55, (a + b) / 2, b - a, 0.5), door = (u, amp, f, ph) => ({ k: "pend", on: "p1", at: T.at(1, 0.55, u), dir: 0, amp, f, ph, look: "axe" });
    return hole("Die Pendeläxte", 2, T, 0.55, 0.4, { blocks: [bar(-4.7, -3.25), bar(-2.45, -0.85), bar(0.85, 1.75), bar(3.55, 4.7)], movers: [door(0, 0.85, 0.5, 0), door(2.65, 0.9, 0.27, 0.3)], hints: [T.at(1, 0.55, -2.85), T.at(1, 0.55, 0), T.at(1, 0.55, 2.65), T.at(1, 0.9, 0), T.at(3, 0.5, 0), T.at(4, 0.3, 0)] });
  });
  add(() => { // lava rises in the trench and falls again. On the left a narrow ledge leads along over it, always dry, for a very steady hand
    const T = trail(0.7).go(8.5).go(4.4, { dy: -0.7 }).go(7).go(4.4, { dy: 0.7 }).go(3).turn(0.25).go(2.5).room(9.5, 8.4);
    return Object.assign(hole("Der Lavapegel", 4, T, 0.72, -1.9, { cut: { aim: [-1.12, -6.3], floors: ["ledge"], near: 24 }, lava: [{ on: "p7", at: T.at(7, 0.42, -1.5), r: [3.1, 0.62], turn: 0.25 }], floods: [{ on: "p2", from: T.at(2, 0.02, 0), to: T.at(2, 0.98, 0), w: W, f: 0.13 }], hints: [T.at(1, 0.9, 0), T.at(4, 0.7, 0), T.at(5, 0.5, 0), T.at(7, 0.45, 2.7), T.at(7, 0.72, 1.4)] }), { tee: [-1.12, 0, 0.01], floors: T.floors.concat({ id: "ledge", ramp: [[-1.12, -6.1], [-1.12, -22.3], 0.7, 0.7], wood: 0.3, look: "ledge", out: [[-1.27, -6.1], [-0.97, -6.1], [-0.97, -22.3], [-1.27, -22.3]] }) });
  });
  add(() => { // the bridge turns on a pier in the abyss: straight on it leads to the short way with the leap, to the right to the long and safe one (stop on the pier)
    const T = trail(0.6).go(9, { open: [1] }).go(8, { w: 2.4, look: "turn", blink: [0.11, 0, 0.1], open: [0, 2] }).go(9, { open: [3] }).jump(-13, 4, 0.25).go(8, { open: [3] }).bend(-0.25, 4).go(12).turn(-0.25).go(16); T.floors.push({ id: "side", y: 0.6, look: "turn", blink: [0.11, 0.5, 0.1], open: [0, 1, 2], out: [[-4, -9.6], [4, -9.6], [4, -12], [-4, -12]] }, { id: "pier", y: 0.6, look: "pier", open: [0, 1, 2, 3, 4, 5, 6, 7], out: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r3(2 * Math.sin((i + 0.5) * Math.PI / 4)), r3(-10.8 - 2 * Math.cos((i + 0.5) * Math.PI / 4))]) });
    return Object.assign(hole("Die Drehbrücke", 4, T, 0.6, 0.6, { kicks: [{ on: "p2", at: T.at(2, 0.66, 0), dir: 0, w: 0.9, l: 1.5, h: 0.34 }], cut: { aim: T.at(1, 0.5, 0), floors: ["kick0"], near: 16 }, hints: [T.at(1, 0.5, 0), T.at(2, 0.6, 0), T.at(3, 0.6, 0), T.at(5, 0.6, 0)] }), { cup: [...T.at(7, 0.3, 0.6), "p7"] });
  });
  add(() => { // the stone gate opens while something lies on a plate, and for a few seconds more: stop there and go on, or roll over it and off the wall straight through
    const T = trail().go(8.5).room(10, 7.4).go(6).turn(0.25).go(6.5);
    return hole("Die Druckplatte", 4, T, 0.7, -0.7, { plates: [{ on: "p1", at: T.at(1, 0.55, -2.1), r: 0.95 }, { on: "p1", at: T.at(1, 0.55, 2.1), r: 0.95 }], movers: [{ k: "press", on: "p2", at: T.at(2, 0.12, 0), dir: 0, hx: 0.88, f: 0, ph: 0.75, plate: 5, look: "slab" }], rails: gateOf(T, 2, 0.12), hints: [T.at(1, 0.55, -2.1), T.at(1, 0.55, 2.1), T.at(1, 0.95, 0), T.at(2, 0.6, 0), T.at(3, 0.5, 0), T.at(4, 0.5, 0)] });
  });
  add(() => { // stone faces spit darts across the passage. Behind it three holes: gold comes out beside the cup, blue at the far end, red at the tee
    const T = trail(1.6).go(6.5).go(11.5).room(8, 8.8), L = trail(0, { x: 5.6, z: -19.8, h: 0.25, id: "l" }).go(7).turn(0.25).room(8, 7.6), D = [[0.14, 0, 0.5, 1], [0.4, 0.4, 0.62, -1], [0.66, 0.1, 0.5, 1], [0.9, 0.7, 0.62, -1]], drain = (f, u, r, to, on, dir, v, color) => ({ on: "p2", at: T.at(2, f, u), r, out: on, to, dir, v, more: 0, color, T: 1.1 });
    return { name: "Die Pfeilfalle", par: 3, tee: [0, 0, 0], cup: [...L.at(2, 0.5, -1.6), "l2"], floors: T.floors.concat(L.floors), wedges: L.wedges, movers: D.map(([f, ph, q, s]) => ({ k: "log", on: "p1", at: T.at(1, f, 0), dir: 0.25 * s, amp: 1.5, hx: 0.07, f: q, ph, look: "dart" })), blocks: [block(T, 2, 0.42, -2.6, 2.2, 0.5)],
      drains: [drain(0.66, -2.7, 0.3, L.at(2, 0.18, -1.4), "l2", 0.5, 2.0, "#ffd23f"), drain(0.6, 0, 0.42, [0.9, 1.2], "p0", 0, 0.9, "#ff5a4a"), drain(0.62, 2.7, 0.55, L.at(0, 0.12, 0), "l0", 0.25, 2.2, "#4aa8ff")], hints: [T.at(1, 0.96, 0), T.at(2, 0.3, 2.4), T.at(2, 0.62, 2.7), T.at(2, 0.66, -2.7), L.at(1, 0.5, 0), L.at(2, 0.4, 0)] };
  });
  add(() => { // the river runs across the lane and over the edge on the right: aim upstream
    const c = { look: "river", flow: 2.7, cross: 0.25, open: [2] }, T = trail(0.8).go(8.5).go(6.5, c).go(4.5).go(6.5, { look: "river", flow: 2.7, cross: -0.25, open: [0] }).go(3.4).turn(0.25, { wedge: 0 }).room(8.5, 8, { mounds: [[0.35, -0.9, 1.3, 0.3], [0.5, 1.4, 1.3, 0.3], [0.72, -0.4, 1.3, 0.3]] });
    return hole("Der reißende Fluss", 4, T, 0.82, 1.2, { hints: [T.at(1, 0.5, -1), T.at(2, 0.6, 0), T.at(3, 0.5, 1), T.at(4, 0.7, 0), T.at(5, 0.5, 0), T.at(6, 0.3, 0)] });
  });
  add(() => { // over the backbone of a giant, up and down, the ribs hold a little
    const T = trail(0.6).go(8.5).go(6.5, { dy: 1.1, w: 1.7, look: "bone" }).go(7, { w: 1.7, look: "bone" }).go(6.5, { dy: -1.1, w: 1.7, look: "bone" }).go(3).room(9, 8.4, { look: "skull", mounds: [[0.55, -2, 1.25, -0.3], [0.55, 2, 1.25, -0.3]] }), g = []; for (const i of [1, 2, 3]) for (const f of [0.17, 0.5, 0.83]) for (const s of [-1, 1]) g.push([...T.at(i, f, s * 0.85), 1.25]);
    return hole("Die Knochenbrücke", 2, T, 0.55, 2, { gaps: g, hints: [T.at(2, 0.5, 0), T.at(4, 0.6, 0), T.at(5, 0.3, 1)] });
  });
  add(() => { // the tongue of the stone god is a ramp: over the lava into the open hand, or by the long way around the gorge
    const T = trail(0.5).go(10.5).go(2.6).turn(0.25).go(8).turn(-0.25).go(5).turn(-0.25).go(8).bend(0.25, 4).go(7).turn(0.25, { wedge: 0 }).go(7.5);
    return Object.assign(hole("Der Steingott", 4, T, 0.8, -0.7, { kicks: [{ on: "p0", at: T.at(0, 0.72, -0.82), dir: 0, w: 0.6, l: 1.7, h: 0.66 }], blocks: [block(T, 3, 0.3, -0.85, 1.5, 0.45), block(T, 3, 0.72, 0.85, 1.5, 0.45)], lava: [{ on: "p7", at: T.at(7, 0.45, -0.25), r: [0.75, 1.5], turn: 0.25 }], deco: [["stonegod", -1.45, -15.7, 0]], cut: { aim: T.at(0, 0.72, -0.82), floors: ["kick0"], near: 16 }, hints: [T.at(1, 0.8, 0.4), T.at(3, 0.7, 0), T.at(5, 0.7, 0), T.at(7, 0.7, 0), T.at(8, 0.6, 0), T.at(9, 0.7, 0), T.at(11, 0.4, 0)] }), { tee: [-0.4, 0, 0] });
  });
  add(() => { // down the steps of the pyramid, each a cliff; from the corner of the top one a leap leads straight down to the last
    const T = trail(3.2).go(9, { open: [1] }).jump(0, 0, 0, 2.6).go(6, { w: 4.6, open: [1] }).jump(0, 0, 0, 2).room(5, 7).turn(0.25).go(6, { open: [1] }).jump(0, 0, 0, 1.4).go(6, { w: 4.6, open: [1] }).jump(0, 0, 0, 0.8).room(5, 7).turn(0.25).go(6, { open: [1] }).jump(0, 0, 0, 0.2).go(9);
    return hole("Die Tempeltreppe", 3, T, 0.75, -0.6, { hints: [T.at(1, 0.5, 0), T.at(2, 0.8, 0), T.at(4, 0.7, 0), T.at(5, 0.5, 0), T.at(6, 0.8, 0), T.at(8, 0.7, 0), T.at(9, 0.4, 0)] });
  });
  add(() => { // the heart of the volcano: past the steam and the balls of stone, down in the cart, through the half pipe and up to the crater
    const T = trail(1).go(9).go(9).turn(0.25).go(8.5, { open: [1] }).jump(13, 15, 0.25, 0).go(6, { open: [3] }).go(13, { w: 4.4, side: 1.1 }).go(3).turn(0.25, { wedge: 0 }).go(2.5).room(10.5, 10, { mounds: [[0.52, 0, 4.2, 0.65]] }), a = T.at(4, 0, 0), g = T.at(3, 0.985, 0);
    return hole("Das Herz des Vulkans", 5, T, 0.52, 0, { movers: [{ k: "press", on: "p1", at: T.at(1, 0.15, 0), dir: 0, hx: 1.58, hz: 0.16, f: 0.17, look: "steam" }, { k: "press", on: "p1", at: T.at(1, 0.75, 0), dir: 0, hx: 1.58, hz: 0.16, f: 0.17, ph: 0.5, look: "steam" }, { k: "pend", on: "p6", at: T.at(6, 0.5, 0), dir: T.dir(6), amp: 1.35, f: 0.3, look: "axe" }], pins: [{ on: "p5", r: 0.3, look: "pillar", at: [T.at(5, 0.3, 0.6), T.at(5, 0.55, -0.6), T.at(5, 0.8, 0.6)] }],
      carts: [{ on: "p3", gate: g, dir: T.dir(3), half: 1.4, pts: [[g[0] + 2.5, 1.2, g[1]], [g[0] + 6.5, 2.4, g[1] + 0.6], [g[0] + 10.5, 1.9, g[1] + 3], [g[0] + 12.7, 0.9, g[1] + 7.5], [a[0], 0.3, a[1] - 2.6], [a[0], 0.12, a[1] - 0.4]], out: T.dir(4), end: "p4", v: 9, exit: 3.4 }], deco: [["crater", ...T.at(9, 0.55, 0), T.dir(9)]], hints: [T.at(1, 0.45, 0), T.at(2, 0.4, 0), T.at(3, 1, 0), T.at(4, 0.8, 0), T.at(5, 0.6, 0.8), T.at(6, 0.8, 0), T.at(8, 0.9, 0), T.at(9, 0.2, 0)] });
  });
  for (const h of HOLES) h.place = PLACE[h.name] || [0, 0, 0];
  return { id: "tempel", ground: -0.12, holes: HOLES, paths: [], wide: 95 };
});
