// The kit: a track made of parts that people picked. Pure geometry and data, no DOM (browser and server).
//
// Everybody picks some parts (PARTS). plan() finds an order and the bends between them so that the road closes and never meets itself; what comes out is
// a small list of numbers. def() turns such a plan into the same kind of data as in tracks.js, the same in every browser: the search runs in one place only.
//
// The search starts with all bends to the same side: such a road is always closed and never crosses itself. From there it is bent more and more, and
// only what is still free of crossings stays. So there is a track for every choice, and never a long wait.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./track.js"), require("./tracks.js"));
  else root.KartBuilder = factory(root.KartTrack, root.KartTracks);
})(typeof self !== "undefined" ? self : this, function (K, Tr) {
  "use strict";
  const { S, C, LOOP, JUMP, GLIDE, CANNON, clamp } = K, RAD = Math.PI / 180;

  // ---------- the lands a built track can lie in: looks and hazards come from the track that has this theme ----------
  const LANDS = ["sonne", "rummel", "frost", "dschungel", "spuk", "werk", "pixel", "neon", "tempel", "vulkan", "retro", "wueste", "dino", "zimmer", "zucker", "uhr"];
  const ANY = { cross: "bumper", stomp: "cube", swing: "hammer", spin: "lightbar", roll: "marble", jet: "flame", gate: "laser" };
  // a hazard of this kind as it looks in this land
  function hazards(land) {
    const l = Tr.DEFS[land].hazards; let n = 0;
    return (k, o) => { const own = l.filter((h) => h.k === k), h = own.length ? own[n++ % own.length] : { k, look: ANY[k] }, q = { k, look: h.look, every: k === "spin" ? 5 : h.every || 4.4 }; for (const x of ["soft", "hop", "lift"]) if (h[x]) q[x] = h[x]; return Object.assign(q, o); };
  }

  // ---------- the parts ----------
  // make(id, haz): the pieces from a level straight to a level straight, and what lies on them. id(name) = the name of a piece of this very part.
  // Bends inside a part add up to 0 (or 360: the spiral), heights are above the level it starts on.
  const PARTS = {
    looping: { name: "Looping", kind: "wild", make: (id) => ({
      path: [S(34, { id: id("a") }), LOOP(14, 19, { id: id("l"), w: 6.5 }), S(44, { id: id("b"), w: 8 })],
      pads: [{ at: [id("a"), 16], w: 3 }], coins: [{ at: [id("l"), 8], n: 6, gap: 10 }] }) },
    doppel: { name: "Doppellooping", kind: "wild", make: (id) => ({
      path: [S(34, { id: id("a") }), LOOP(13, 19, { id: id("l"), w: 6.5 }), S(30, { id: id("m") }), LOOP(16, -21, { id: id("k") }), S(46, { id: id("b"), w: 8 })],
      pads: [{ at: [id("a"), 16], w: 3 }, { at: [id("m"), 10], w: 3 }], coins: [{ at: [id("l"), 8], n: 5, gap: 10 }, { at: [id("k"), 10], n: 6, gap: 12 }] }) },
    schraube: { name: "Schraube", kind: "wild", make: (id) => ({
      path: [S(50, { id: id("a"), y: 11 }), S(84, { id: id("s"), roll: 360, sh: 0, w: 7, deck: 1, y: 13 }), S(54, { id: id("b"), y: 0, w: 8 })],
      pads: [{ at: [id("a"), 12], w: 3 }], coins: [{ at: [id("s"), 10], n: 6, gap: 11 }] }) },
    steilwand: { name: "Steilwand", kind: "wild", make: (id) => ({
      path: [S(46, { id: id("a"), y: 9 }), S(30, { id: id("i"), roll: 66, sh: 0, deck: 1, y: 13 }), C(74, 50, { id: id("w") }), S(56, { id: id("m"), roll: -66 }), C(-74, 50, { id: id("v") }), S(36, { id: id("o"), roll: 0, y: 10 }), S(48, { y: 0, deck: 0, sh: 4 })],
      pads: [{ at: [id("a"), 26], w: 3 }], coins: [{ at: [id("w"), 10], n: 6, gap: 8, d: [-4, 4] }, { at: [id("v"), 10], n: 6, gap: 8, d: [4, -4] }] }) },
    spirale: { name: "Spirale", kind: "wild", make: (id) => ({
      path: [S(58, { id: id("a") }), C(180, 38, { id: id("u"), y: 9, w: 7.5, sh: 1 }), C(180, 38, { id: id("v"), y: 18, deck: 1, sh: 0 }), S(62, { id: id("o"), y: 18 }), S(62, { id: id("d"), y: 0, deck: 0 }), S(20)],
      coins: [{ at: [id("u"), 30], n: 7, d: 5 }, { at: [id("v"), 30], n: 7, d: 5 }], pads: [{ at: [id("o"), 40], w: 3 }] }) },
    schlucht: { name: "Schluchtsprung", kind: "flug", make: (id) => ({
      path: [S(52, { id: id("a") }), JUMP(27, { id: id("j"), dy: -1.8, y: 0 }), S(44, { id: id("b") })],
      pads: [{ at: [id("a"), -26], w: 3 }], coins: [{ at: [id("b"), 16], n: 5, d: [-4, 4] }] }) },
    gleiter: { name: "Gleitflug", kind: "flug", make: (id) => ({
      path: [S(74, { id: id("a"), y: 20 }), S(36, { id: id("k"), y: 22, w: 9 }), GLIDE(130, { id: id("f"), dy: -23, y: 0, w: 11 }), S(48, { id: id("b"), w: 9 })],
      pads: [{ at: [id("k"), -24], w: 3 }], coins: [{ at: [id("f"), 24], n: 6, h: 1.5, gap: 6, d: [-6, 6] }],
      rings: [{ at: [id("f"), 44], n: 3, gap: 24, h: [4, 9, 4], d: [0, -5, 5], go: 2.4, bob: 1.8, every: 6, lag: 0.17 }] }) },
    kanone: { name: "Kanone", kind: "flug", make: (id) => ({
      path: [S(50, { id: id("a"), y: 13 }), S(44, { id: id("r"), y: 15, w: 7, sh: 2 }), CANNON(160, { id: id("f"), dy: -14, y: 0, w: 8 }), S(50, { id: id("b"), w: 9, sh: 4 })],
      coins: [{ at: [id("f"), 16], n: 11, gap: 12, gun: true }], boxes: [{ at: [id("r"), 6] }] }) },
    trampolin: { name: "Trampoline", kind: "flug", make: (id) => ({
      path: [S(132, { id: id("a") })],
      jumps: [{ at: [id("a"), 26], d: -4.6 }, { at: [id("a"), 26], d: 4.6 }, { at: [id("a"), 80], d: 0, w: 2.6, go: 3.4, every: 5 }],
      rings: [{ at: [id("a"), 39], h: 5, d: -4.6 }, { at: [id("a"), 39], h: 5, d: 4.6 }, { at: [id("a"), 93], h: 5, d: 0, go: 3.4, every: 5 }] }) },
    schanzen: { name: "Schanzen", kind: "flug", make: (id) => ({
      path: [S(128, { id: id("a") })],
      ramps: [{ at: [id("a"), 18], d: 0, w: 2.8, go: 4.2, every: 5 }, { at: [id("a"), 56], d: -4, w: 2.8, flap: true, every: 5.5 }, { at: [id("a"), 56], d: 4, w: 2.8, flap: true, every: 5.5, off: 0.5 }],
      coins: [{ at: [id("a"), 26], n: 5, h: 3, arc: true, d: 0 }] }) },
    abkuerzung: { name: "Geheimweg", kind: "tempo", make: (id) => ({
      path: [S(40, { id: id("a") }), C(-55, 42, { id: id("p") }), S(31, { id: id("q") }), C(110, 34, { id: id("r") }), S(31, { id: id("s") }), C(-55, 36, { id: id("t") }), S(40, { id: id("b") })],
      coins: [{ at: [id("r"), 8], n: 6, d: 5 }], line: [[id("a"), 1], [id("b"), 6]],
      ways: [{ from: [id("a"), -5], to: [id("b"), 6], w: 3.4, edge: "oo", surf: "wood", deck: 1, jump: 17, tag: "cut" }] }) },
    turbo: { name: "Turbogasse", kind: "tempo", make: (id) => ({
      path: [S(140, { id: id("a"), w: 7 })],
      pads: [[12, -4], [36, 0], [60, 4], [84, 0], [108, -4]].map(([s, d]) => ({ at: [id("a"), s], d, w: 2 })), coins: [{ at: [id("a"), 18], n: 5, d: [-4, 0] }, { at: [id("a"), 66], n: 5, d: [4, 0] }] }) },
    rutsche: { name: "Rutschbahn", kind: "tempo", make: (id) => ({
      path: [S(24, { id: id("a") }), C(-46, 40, { id: id("p"), surf: "ice", w: 9 }), C(92, 42, { id: id("q") }), C(-46, 40, { id: id("r") }), S(34, { id: id("b") })],
      coins: [{ at: [id("q"), 12], n: 7, d: 5 }] }) },
    baender: { name: "Förderbänder", kind: "tempo", make: (id) => ({
      path: [S(124, { id: id("a") })],
      belts: [{ at: [id("a"), 14], d: -4, w: 3.6, l: 40, v: 9 }, { at: [id("a"), 14], d: 4, w: 3.6, l: 40, v: -5 }, { at: [id("a"), 66], d: -4, w: 3.6, l: 40, v: -5 }, { at: [id("a"), 66], d: 4, w: 3.6, l: 40, v: 9 }],
      coins: [{ at: [id("a"), 18], n: 6, d: -4, gap: 6 }, { at: [id("a"), 70], n: 6, d: 4, gap: 6 }] }) },
    hammer: { name: "Pendelhalle", kind: "fies", make: (id, haz) => ({
      path: [S(118, { id: id("a") })], hazards: [0, 1, 2].map((i) => haz("swing", { at: [id("a"), 30 + i * 28], w: 6.8, off: i * 0.33 })), coins: [{ at: [id("a"), 36], n: 4, d: 0 }] }) },
    stampfer: { name: "Stampfer", kind: "fies", make: (id, haz) => ({
      path: [S(122, { id: id("a") })], hazards: [[26, -4, 0], [26, 4, 0.5], [54, 0, 0.25], [82, -4, 0.5], [82, 4, 0]].map(([s, d, off]) => haz("stomp", { at: [id("a"), s], d, off, every: 4 })) }) },
    dreher: { name: "Drehbalken", kind: "fies", make: (id, haz) => ({
      path: [S(116, { id: id("a") })], hazards: [haz("spin", { at: [id("a"), 28], arm: 4.4 }), haz("spin", { at: [id("a"), 60], arm: 4.4, dir: -1 }), haz("spin", { at: [id("a"), 90], arm: 4.4 })], pads: [{ at: [id("a"), 40], d: -5, w: 2 }] }) },
    lawine: { name: "Lawine", kind: "fies", make: (id, haz) => ({
      path: [S(60, { id: id("a"), y: 14 }), S(90, { id: id("d"), y: 0 }), S(24)],
      hazards: [haz("roll", { at: [id("d"), 80], len: 110, dir: -1, d: 3.6, w: 2.4, weave: 1, every: 6 }), haz("roll", { at: [id("d"), 80], len: 110, dir: -1, d: -3.6, w: 2.4, weave: 1, every: 6, off: 0.5 })] }) },
    herde: { name: "Querverkehr", kind: "fies", make: (id, haz) => ({
      path: [S(120, { id: id("a") })], hazards: [haz("cross", { at: [id("a"), 28], w: 6, every: 5 }), haz("cross", { at: [id("a"), 58], w: 6, every: 5.6, n: 3, gap: 5, lag: 0.07, off: 0.4 }), haz("cross", { at: [id("a"), 94], w: 6, every: 4.8, off: 0.7 })] }) },
    kreisel: { name: "Drehscheiben", kind: "fies", make: (id) => ({
      path: [S(112, { id: id("a"), w: 9 })], discs: [{ at: [id("a"), 28], rad: 7.4, w: 1.6 }, { at: [id("a"), 58], rad: 7.4, w: -1.6 }, { at: [id("a"), 88], rad: 7.4, w: 1.6 }] }) },

    // ---------- the ungodly ones: everybody is dealt at least one ----------
    dreifach: { name: "Dreifachlooping", kind: "gott", make: (id) => ({
      path: [S(34, { id: id("a") }), LOOP(12, 19, { id: id("l"), w: 6.5 }), S(30, { id: id("m") }), LOOP(17, -21, { id: id("k") }), S(34, { id: id("n") }), LOOP(23, 23, { id: id("g") }), S(48, { id: id("b"), w: 8 })],
      pads: [{ at: [id("a"), 16], w: 3 }, { at: [id("m"), 10], w: 3 }, { at: [id("n"), 12], w: 3 }], coins: [{ at: [id("k"), 10], n: 6, gap: 12 }, { at: [id("g"), 10], n: 7, gap: 17 }] }) },
    wahnsinn: { name: "Turm des Wahnsinns", kind: "gott", make: (id) => ({
      path: [S(58, { id: id("a") }), C(170, 38, { id: id("u"), y: 8, w: 7.5, sh: 1 }), C(190, 38, { id: id("w"), y: 17, deck: 1, sh: 0 }), C(360, 38, { id: id("v"), y: 34, deck: 1, sh: 0 }), S(74, { id: id("k"), y: 36, w: 9 }), GLIDE(210, { id: id("f"), dy: -37, y: 0, w: 11 }), S(50, { id: id("b"), w: 9, deck: 0 })],
      pads: [{ at: [id("k"), -24], w: 3 }], coins: [{ at: [id("u"), 60], n: 7, d: 5 }, { at: [id("v"), 60], n: 7, d: 5 }],
      rings: [{ at: [id("f"), 44], n: 5, gap: 26, h: [5, 12, 5, 12, 4], d: [0, -6, 6, -6, 0], go: 3, bob: 2, every: 5, lag: 0.17 }] }) },
    korken: { name: "Korkenzieher", kind: "gott", make: (id) => ({
      path: [S(52, { id: id("a"), y: 11 }), S(216, { id: id("s"), roll: 1080, sh: 0, w: 7, deck: 1, y: 13 }), S(56, { id: id("b"), y: 0, w: 8 })],
      pads: [{ at: [id("a"), 12], w: 3 }, { at: [id("s"), 100], w: 3 }], coins: [{ at: [id("s"), 12], n: 14, gap: 14 }] }) },
    salve: { name: "Doppelkanone", kind: "gott", make: (id) => ({
      path: [S(50, { id: id("a"), y: 13 }), S(40, { id: id("r"), y: 15, w: 7, sh: 2 }), CANNON(130, { id: id("f"), dy: 3, y: 20, w: 8 }), S(62, { id: id("q"), y: 22, w: 7 }), CANNON(170, { id: id("g"), dy: -21, y: 0, w: 8 }), S(50, { id: id("b"), w: 9, sh: 4 })],
      coins: [{ at: [id("f"), 16], n: 9, gap: 12, gun: true }, { at: [id("g"), 16], n: 12, gap: 12, gun: true }] }) },
    eisgrat: { name: "Eisgrat ohne Bande", kind: "gott", make: (id) => ({
      path: [S(30, { id: id("a"), y: 5 }), S(34, { id: id("i"), y: 9, w: 5.5, sh: 0, edge: "oo", surf: "ice", deck: 1 }), C(-34, 60, { id: id("p") }), C(68, 60, { id: id("q") }), C(-34, 60, { id: id("r") }), S(40, { id: id("b"), y: 0, w: 8 })],
      coins: [{ at: [id("q"), 8], n: 8, d: [2, -2], gap: 6 }] }) },
    nadel: { name: "Nadelöhr", kind: "gott", make: (id) => ({
      path: [S(34, { id: id("a"), y: 6 }), S(96, { id: id("s"), w: 3.2, sh: 0, edge: "oo", deck: 1, y: 8 }), S(40, { id: id("b"), w: 8, y: 0 })],
      pads: [{ at: [id("s"), 74], w: 2.4 }], coins: [{ at: [id("s"), 24], n: 9, gap: 6 }] }) },
    himmel: { name: "Himmelfahrt", kind: "gott", make: (id) => ({
      path: [S(210, { id: id("a"), w: 9 })], pads: [{ at: [id("a"), 14], w: 3 }], jumps: [{ at: [id("a"), 34], d: 0, w: 8, v: 21 }],
      rings: [{ at: [id("a"), 58], n: 3, gap: 17, h: [10, 13.5, 10], d: [0, 4, -4], go: 2.4, every: 5, lag: 0.2 }] }) },
    hoelle: { name: "Stampferhölle", kind: "gott", make: (id, haz) => ({
      path: [S(176, { id: id("a") })],
      hazards: [...[[26, -5, 0], [26, 0, 0.33], [26, 5, 0.66], [70, 5, 0], [70, 0, 0.33], [70, -5, 0.66], [140, -5, 0], [140, 0, 0.33], [140, 5, 0.66]].map(([s, d, off]) => haz("stomp", { at: [id("a"), s], d, off, every: 4.2 })), haz("swing", { at: [id("a"), 48], w: 6.8, every: 3.6 }), haz("spin", { at: [id("a"), 105], arm: 4.4, every: 4.4 }), haz("swing", { at: [id("a"), 160], w: 6.8, every: 3.6, off: 0.5 })] }) },
    geister: { name: "Geisterfahrer", kind: "gott", make: (id, haz) => ({
      path: [S(200, { id: id("a"), w: 9 })],
      hazards: [[-5, 0, 0], [5, 0.22, 1], [0, 0.45, 2], [-5, 0.68, 1], [5, 0.86, 0]].map(([d, off, w]) => haz("roll", { at: [id("a"), 194], len: 178, dir: -1, d, w, weave: 1, every: 5, off })) }) },
    drehwahn: { name: "Drehwahn", kind: "gott", make: (id, haz) => ({
      path: [S(150, { id: id("a"), w: 9 })], discs: [1.9, -1.9, 1.9, -1.9].map((w, i) => ({ at: [id("a"), 28 + i * 30], rad: 8.2, w })),
      hazards: [43, 73, 103].map((s, i) => haz("spin", { at: [id("a"), s], arm: 4.2, every: 4.6, dir: i % 2 ? -1 : 1 })) }) },
    laufband: { name: "Laufband des Grauens", kind: "gott", make: (id, haz) => ({
      path: [S(140, { id: id("a") })], belts: [{ at: [id("a"), 16], d: 0, w: 8, l: 104, v: -11 }], pads: [{ at: [id("a"), 6], w: 3 }, { at: [id("a"), 44], d: 4, w: 2, go: 1.5, every: 4 }, { at: [id("a"), 82], d: -4, w: 2, go: 1.5, every: 4 }],
      hazards: [haz("roll", { at: [id("a"), 128], len: 112, dir: -1, d: 0, w: 5.5, weave: 1.5, every: 6 })] }) },
    zorn: { name: "Zorn des Berges", kind: "gott", make: (id, haz) => ({
      path: [S(74, { id: id("a"), y: 22 }), S(40, { id: id("k") }), S(170, { id: id("d"), y: 0 }), S(24)],
      hazards: [Object.assign({}, Tr.DEFS.lawine.hazards.find((h) => h.k === "slide"), { at: [id("k"), 6], len: 190, every: 9 }), haz("roll", { at: [id("d"), 160], len: 130, dir: -1, d: 0, w: 5, weave: 1.5, every: 7 })] }) }
  };
  // parts of the disasters (tracks2.js), never dealt as cards. The number at the end is the act in which it happens
  const EXTRA = {}, partOf = (k) => (has(PARTS, k) ? PARTS[k] : has(EXTRA, k) ? EXTRA[k] : null);
  for (const act of [1, 2]) Object.assign(EXTRA, {
    ["bruch" + act]: { make: (id) => ({ // a bridge; its middle falls, and what is left of it throws one over
      path: [S(50, { id: id("a"), y: 13 }), S(34, { id: id("m"), y: 14, sh: 0.5, deck: 1 }), S(24, { id: id("x"), y: 14, brk: act }), S(40, { id: id("n"), y: 13 }), S(50, { id: id("b"), y: 0, sh: 4, deck: 0 })],
      jumps: [{ at: [id("m"), -7], d: 0, w: 8, v: 13, act }], coins: [{ at: [id("x"), 2], n: 5, d: 0 }], ramps: [{ at: [id("n"), 22], d: 0, w: 2.8, flap: true, every: 5.5 }] }) },
    ["strom" + act]: { make: (id, haz, D) => ({ path: [S(136, { id: id("a") })], zones: [{ k: D.flow, at: [id("a"), 18], l: 46, d: -4.2, w: 3.8, act }, { k: D.flow, at: [id("a"), 78], l: 46, d: 4.2, w: 3.8, act }], coins: [{ at: [id("a"), 24], n: 6, d: 4 }, { at: [id("a"), 84], n: 6, d: -4 }] }) },
    ["regen" + act]: { make: (id, haz, D) => ({ path: [S(132, { id: id("a") })], hazards: [[24, -4.4, 0], [40, 3.6, 0.4], [58, 0, 0.7], [76, -4, 0.2], [92, 4.4, 0.55], [110, -1, 0.85]].map(([s, d, off]) => haz("stomp", { at: [id("a"), s], d, off, every: 3.6, act, ...(D.rain ? { look: D.rain } : {}) })) }) },
    ["steig" + act]: { make: (id, haz) => ({ // rocks lie before this way until they burst
      path: [S(44, { id: id("a") }), C(-100, 46, { id: id("p") }), S(41, { id: id("q") }), C(100, 38, { id: id("r") }), S(42, { id: id("b") })], line: [[id("a"), 1], [id("b"), 6]], coins: [{ at: [id("q"), 8], n: 5, d: -4 }], hazards: [haz("spin", { at: [id("q"), 24], arm: 4.2, every: 5 })],
      ways: [{ from: [id("a"), -5], to: [id("b"), 6], w: 3.4, edge: "oo", surf: "wood", deck: 1, over: 5, tag: "cut", act }] }) },
    ["rollt" + act]: { make: (id, haz) => ({ path: [S(56, { id: id("a"), y: 12 }), S(84, { id: id("d"), y: 0 }), S(22)], hazards: [[4, 0], [-4, 0.36], [0, 0.7]].map(([d, off]) => haz("roll", { at: [id("d"), 80], len: 120, dir: -1, d, w: 2.4, weave: 1, every: 5.4, off, act })) }) },
    ["quer" + act]: { make: (id, haz, D) => ({ path: [S(128, { id: id("a") })], hazards: [haz("cross", { at: [id("a"), 26], w: 6, every: 4.6, n: 3, gap: 5, lag: 0.08, act }), haz("cross", { at: [id("a"), 62], w: 6, every: 5.2, n: 3, gap: 5, lag: 0.08, off: 0.5, act }), haz("cross", { at: [id("a"), 100], w: 6, every: 4.6, off: 0.3, act })].map((h) => (D.herd ? { ...h, look: D.herd } : h)) }) },
    ["welle" + act]: { make: (id) => ({ path: [S(136, { id: id("a") })], hazards: [[34, 1, 0], [68, -1, 0.5], [102, 1, 0.25]].map(([s, dir, off]) => ({ k: "pass", look: "wave", at: [id("a"), s], w: 17, dir, every: 5, on: 0.5, off, act })) }) }
  });
  const KINDS = { wild: "Wild", flug: "Flug", tempo: "Tempo", fies: "Fies", gott: "Gottlos" }, IDS = Object.keys(PARTS), MIN = 6, MAX = 16, GAP = 24, HAND = 3, TAKE = 2;
  const has = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
  const LISTS = ["boxes", "coins", "pads", "rings", "ramps", "jumps", "belts", "discs", "hazards", "zones", "ways"];

  // the cards: every hand gets different ones, and one of them is always ungodly
  function deal(n, rnd) {
    const mix = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, bad = mix(IDS.filter((k) => PARTS[k].kind === "gott")), good = mix(IDS.filter((k) => PARTS[k].kind !== "gott"));
    const hands = Array.from({ length: n }, () => [bad.pop()]), rest = mix(good.concat(bad.splice(0, Math.floor(bad.length / 2)))); for (const h of hands) { while (h.length < HAND) h.push(rest.pop()); mix(h); } return hands;
  }

  // ---------- how a part lies on the plan ----------
  // points about 9 apart from its start (looking along +z), and where it ends. The same walk as in track.js
  const shapes = new Map();
  function shape(kind) {
    if (shapes.has(kind)) return shapes.get(kind);
    const p = partOf(kind).make((n) => n, () => ({}), {}), pts = [], at = {}; let x = 0, z = 0, a = 0, len = 0, long = 0;
    for (const q of p.path) {
      if (q.id) at[q.id] = { x, z, a, len: q.len, s: len };
      if (q.k === "l") { pts.push([x, z, len]); x += Math.sin(a) * q.adv - Math.cos(a) * q.shift; z += Math.cos(a) * q.adv + Math.sin(a) * q.shift; len += Math.hypot(q.adv, q.shift); long += 2 * Math.PI * q.up; continue; } // seen from above a loop is short
      const n = Math.max(1, Math.ceil(q.len / 9)), da = q.k === "c" ? -q.deg * RAD / n : 0, l = q.k === "c" ? 2 * q.rad * Math.sin(Math.abs(da) / 2) : q.len / n;
      for (let i = 0; i < n; i++) { pts.push([x, z, len + q.len * i / n]); a += da / 2; x += Math.sin(a) * l; z += Math.cos(a) * l; a += da / 2; } len += q.len; long += q.len;
    }
    if (p.line) { const [f, t] = p.line.map(([n, o]) => { const q = at[n], s = o < 0 ? q.len + o : o; return [q.x + Math.sin(q.a) * s, q.z + Math.cos(q.a) * s, q.s + s]; }); for (let i = 1; i < 12; i++) pts.push([0, 1, 2].map((c) => f[c] + (t[c] - f[c]) * i / 12)); } // the side way needs its place too
    const o = { pts, x, z, len, long }; shapes.set(kind, o); return o;
  }

  // ---------- the search ----------
  // parts: ids in the order they were picked. Returns { v, land, parts: [[id, who picked it]], bends: [[straight before it, degrees, radius]], free: [i, j] }
  function plan(parts, seed, land, min = MIN) {
    let sd = (seed >>> 0) || 1; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }, pick = (n) => Math.floor(rnd() * n);
    const list = parts.filter((p) => partOf(p[0])).slice(0, MAX).map((p) => [p[0], p[1]]);
    while (list.length < min) { const free = IDS.filter((k) => !list.some((p) => p[0] === k)); list.push([free[pick(free.length)], -1]); } // the rest is drawn
    for (let i = list.length - 1; i > 0; i--) { const j = pick(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
    const n = list.length, side = rnd() < 0.5 ? -1 : 1, GO = 118, go = { pts: Array.from({ length: 13 }, (_, i) => [0, i * 9, i * 9]), x: 0, z: GO, len: GO };
    // bend i comes after piece i (0 = the start straight, i = part i); before the bend a straight of len GAP or more (none before the first bend)
    const bends = Array.from({ length: n + 1 }, () => [side * 360 / (n + 1), 34 + pick(15)]);
    const X = new Float64Array(2000), Z = new Float64Array(2000), A = new Float64Array(2000), P = []; // place from above, how far along; P: per piece its points and a circle around them
    const NEAR = 34, FAR = 260; // from middle to middle; the longest free straight
    // lays it out. Returns the cost: small and bent is good, every place where two roads come too close is bad. out.hits must be 0 in the end
    function lay(order, out) {
      const dirs = []; let x = 0, z = 0, a = 0, far = 0, c = 0, put = false;
      const pt = (u, v, s) => { X[c] = u; Z[c] = v; A[c++] = far + s; };
      const piece = (from) => { let u = 0, v = 0, r = 0; for (let i = from; i < c; i++) { u += X[i]; v += Z[i]; } u /= c - from; v /= c - from; for (let i = from; i < c; i++) r = Math.max(r, (X[i] - u) ** 2 + (Z[i] - v) ** 2); P.push([from, c, u, v, Math.sqrt(r)]); };
      const walk = (extra) => { x = z = a = far = 0; c = 0; P.length = 0;
        for (let i = 0; i <= n; i++) {
          const q = i ? shape(order[i - 1][0]) : go, s = Math.sin(a), e = Math.cos(a); let from = c;
          if (put) { for (const p of q.pts) pt(x + p[1] * s + p[0] * e, z + p[1] * e - p[0] * s, p[2]); piece(from); } far += q.len;
          const dx = q.z * s + q.x * e, dz = q.z * e - q.x * s; x += dx; z += dz;
          const l = GAP + (extra ? extra[i] : 0); from = c; if (put) { for (let t = 0; t < l; t += 9) pt(x + s * t, z + e * t, t); piece(from); } else dirs.push([s, e]); x += s * l; z += e * l; far += l;
          const [deg, rad] = bends[i], m = Math.ceil(Math.abs(deg) * RAD * rad / 9), da = -deg * RAD / m, h = 2 * rad * Math.sin(Math.abs(da) / 2); from = c;
          for (let j = 0; j < m; j++) { if (put) pt(x, z, j * rad * Math.abs(da)); a += da / 2; x += Math.sin(a) * h; z += Math.cos(a) * h; a += da / 2; } if (put) piece(from); far += rad * Math.abs(deg) * RAD;
        } };
      walk(); let best = null;
      for (let i = 0; i <= n; i++) for (let j = i + 1; j <= n; j++) { const [ax, az] = dirs[i], [bx, bz] = dirs[j], det = ax * bz - bx * az; if (Math.abs(det) < 0.34) continue; const u = (-x * bz + bx * z) / det, v = (-ax * z + x * az) / det; if (u >= 0 && v >= 0 && u < FAR && v < FAR && (!best || u + v < best[0])) best = [u + v, i, j, u, v]; }
      if (!best) return 1e4 + Math.hypot(x, z);
      const extra = new Array(n + 1).fill(0); extra[best[1]] = best[3]; extra[best[2]] = best[4]; put = true; walk(extra);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < c; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Z[i] < z0) z0 = Z[i]; if (Z[i] > z1) z1 = Z[i]; }
      let hits = 0; for (let p = 0; p < P.length; p++) for (let q = p + 1; q < P.length; q++) { const a1 = P[p], b1 = P[q]; if (Math.hypot(a1[2] - b1[2], a1[3] - b1[3]) > a1[4] + b1[4] + NEAR) continue; for (let i = a1[0]; i < a1[1]; i++) for (let j = b1[0]; j < b1[1]; j++) { const u = X[i] - X[j], v = Z[i] - Z[j]; if (u * u + v * v >= NEAR * NEAR) continue; const g = Math.abs(A[i] - A[j]); if (Math.min(g, far - g) > 62) hits++; } }
      if (out) { out.free = [best[1], best[2]]; out.hits = hits; }
      return hits * 4 + (x1 - x0) * (z1 - z0) / 9000 + best[0] / 9 - bends.reduce((t, b) => t + Math.min(110, Math.abs(b[0])), 0) / 40;
    }
    let cost = lay(list);
    const steps = 1100; for (let k = 0; k < steps; k++) {
      const heat = 6 * (1 - k / steps), was = [], i = pick(n + 1), j = pick(n + 1); let swap = null;
      if (rnd() < 0.18) { const p = pick(n), q = pick(n); swap = [p, q]; [list[p], list[q]] = [list[q], list[p]]; }
      else { if (i === j) continue; was.push([i, bends[i]], [j, bends[j]]); const d = (rnd() - 0.5) * 110, a = bends[i][0] + d, b = bends[j][0] - d; if (Math.abs(a) > 150 || Math.abs(b) > 150 || Math.abs(a) < 18 || Math.abs(b) < 18) continue; bends[i] = [a, 32 + pick(20)]; bends[j] = [b, 32 + pick(20)]; }
      const c = lay(list); if (c < cost || rnd() < Math.exp((cost - c) / Math.max(0.05, heat))) { cost = c; continue; }
      if (swap) { const [p, q] = swap; [list[p], list[q]] = [list[q], list[p]]; } else for (const [q, b] of was) bends[q] = b;
    }
    // whole degrees, so that every browser reads the same numbers: what is lost goes into the widest bend
    const deg = bends.map((b) => Math.round(b[0])), sum = deg.reduce((a, b) => a + b, 0), big = deg.reduce((m, v, i) => (Math.abs(v) > Math.abs(deg[m]) ? i : m), 0); deg[big] += side * 360 - sum; bends.forEach((b, i) => { b[0] = deg[i]; });
    const o = {}; if (lay(list, o) > 9e3 || o.hits) return null;
    return { v: 1, land, parts: list, bends: bends.map((b) => [b[0], b[1]]), free: o.free };
  }

  // ---------- from the plan to a track ----------
  function def(pl, more = {}) {
    const src = Tr.DEFS[pl.land], base = { w: 8, sh: src.sh === undefined ? 4 : Math.min(4, src.sh), edge: "ww", surf: src.surf || "road", deck: 0 }, y0 = src.y || 3, haz = hazards(pl.land), D = { boxes: [], coins: [], pads: [], rings: [], ramps: [], jumps: [], belts: [], discs: [], hazards: [], zones: [], ways: [] };
    const path = [S(118, { id: "go", tag: "start" })], marks = []; let turns = 0;
    pl.bends.forEach(([deg, rad], i) => {
      if (i) {
        const [kind, by] = pl.parts[i - 1], p = partOf(kind).make((n) => `p${i}${n}`, haz, more); marks.push({ at: p.path[0].id, kind, by });
        let y = 0; for (const q of p.path) { if (q.roll !== undefined) q.roll += turns * 360; if (q.k === "l") continue; if (q.y === undefined) q.y = y; else y = q.y; q.y += y0; } for (const q of p.path) if (q.roll !== undefined) turns = Math.round(q.roll / 360); /* whole turns stay, or the next tilt would wind them all back */ // every piece says how high it ends, or a climb would already begin parts earlier
        path.push(...p.path); for (const k of LISTS) if (p[k]) D[k].push(...p[k]);
      }
      const s = `s${i}`, b = `b${i}`; path.push(S(pl.free.includes(i) ? "free" : GAP, Object.assign({ id: s, y: y0 }, base)), C(deg, rad, { id: b, y: y0 }));
      if (i % 2 === 0) D.boxes.push(more.acts && i === 2 ? { at: [s, 12], n: 3, go: 3, every: 4 } : { at: [s, 12] }); else D.coins.push({ at: [b, 6], n: Math.max(3, Math.min(7, Math.floor(Math.abs(deg) * RAD * rad / 6))), d: Math.sign(deg) * 5 });
      if (Math.abs(deg) >= 88 && rad >= 40) D.ways.push({ from: [b, 0, Math.sign(deg) * 6], to: [b, -1, Math.sign(deg) * 6], arc: Math.sign(deg) * 16, w: 3.8, sh: 0.5, surf: "dirt", tag: "dune" });
    });
    if (more.acts) D.ramps.push({ at: ["go", 64], d: 0, w: 2.6, go: 4, every: 5 });
    return Object.assign({ name: "Eure Strecke", c: src.c, theme: src.theme, like: pl.land, built: true, quiet: pl.bends.length, start: ["go", 50], y: y0, marks, path }, base, D, more);
  }

  // makes the track of a plan known to the rest of the game under this name
  function use(id, pl) {
    if (Tr.DEFS[id]) return id; const d = def(pl); Tr.add(id, d);
    const T = Tr.get(id), at = d.marks.map((m) => { const p = T.ribs[0].ids[m.at]; return { ...m, s: p.s }; }), rank = { gott: 0, wild: 1, flug: 2, fies: 3, tempo: 4 }; T.marks = at; // where which part begins
    const best = at.slice().sort((a, b) => rank[PARTS[a.kind].kind] - rank[PARTS[b.kind].kind] || a.s - b.s).slice(0, 3).sort((a, b) => a.s - b.s); d.shots = best.map((m) => m.s / T.len); // the look before the start shows the wildest ones
    return id;
  }
  // a track for this choice, whatever happens
  function make(parts, seed, land) { for (let i = 0; i < 6; i++) { const pl = plan(parts, seed + i * 101, land); if (pl) return pl; } return plan([["looping", -1], ["schlucht", -1]], 7, land); }

  return { use, make, PARTS, KINDS, IDS, LANDS, MIN, MAX, HAND, TAKE, deal, plan, def, shape, has };
});
