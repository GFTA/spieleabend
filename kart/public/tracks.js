// The tracks as data. How a track is walked: track.js. What stands beside it: scenery.js (by theme and by the tags of the pieces).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./track.js"));
  else root.KartTracks = factory(root.KartTrack);
})(typeof self !== "undefined" ? self : this, function (K) {
  "use strict";
  const { S, C, LOOP, JUMP, GLIDE, CANNON } = K;

  const DEFS = {
    // Along the beach, over an inlet, up to the lighthouse and with the glider back over the bay. The first one: wide, walls almost everywhere.
    sonne: {
      name: "Sonnenbucht", c: ["#2fa8e8", "#ffb42e"], theme: "beach", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(84, { id: "go", tag: "start" }),
        C(180, 34, { id: "strand", tag: "beach" }),
        S(39, { id: "kisten1" }),
        C(-145, 28),
        S(40, { id: "anlauf" }),
        JUMP(27, { id: "bucht", dy: -1.6, y: 3 }),
        S(36, { id: "steg", surf: "wood", deck: 1, sh: 0, w: 7.5 }),
        C(125, 29, { id: "dorf", surf: "road", deck: 0, sh: 4, w: 8, y: 6, tag: "village" }),
        S(30, { id: "gasse", tag: "village" }),
        C(-115, 28, { y: 12, tag: "village" }),
        S("free", { id: "hang", y: 19 }),
        C(205, 28, { id: "kehre", y: 27 }),
        S(40, { id: "klippe", y: 30, w: 9 }),
        GLIDE(150, { id: "flug", dy: -25, y: 4, w: 11 }),
        S(46, { id: "landung", surf: "sand", w: 9, sh: 5 }),
        C(40, 31, { id: "palmen", surf: "road", w: 8, sh: 4, tag: "palms" }),
        S("free", { id: "zurueck", y: 3 }),
        C(-25, 31, { id: "esse" }),
        S(20),
        C(95, 28, { id: "bogen", tag: "beach" })
      ],
      boxes: [{ at: ["kisten1", 14] }, { at: ["gasse", 12], n: 4 }, { at: ["klippe", 6] }, { at: ["landung", 34] }],
      coins: [{ at: ["strand", 22], n: 6, d: 5 }, { at: ["anlauf", 4], n: 4, d: -4 }, { at: ["steg", 8], n: 5, d: [-4, 4] }, { at: ["hang", 2], n: 5, d: 0 }, { at: ["flug", 40], n: 7, h: 1.5, gap: 6, d: [-6, 6] }, { at: ["bogen", 6], n: 6, d: 5 }],
      pads: [{ at: ["anlauf", -26], w: 2.6 }, { at: ["klippe", -26], w: 3 }, { at: ["esse", 2], d: 5 }],
      rings: [{ at: ["flug", 46], n: 4, gap: 24, h: [4, 10, 8, 3], d: [0, -5, 5, 0] }],
      ramps: [{ at: ["zurueck", 6], d: -4.5, w: 2.6 }, { at: ["go", 66], d: 5, w: 2.4 }],
      hazards: [{ k: "cross", look: "crab", at: ["landung", 16], w: 7, every: 6, rad: 1.5 }, { k: "cross", look: "crab", at: ["bogen", 34], w: 6, every: 5, off: 0.4, rad: 1.5 }, { k: "cross", look: "crab", at: ["kisten1", 34], w: 6, every: 5.6, off: 0.7, rad: 1.5 }],
      ways: [{ from: ["strand", 2, 7], to: ["strand", -2, 7], arc: 17.6, w: 3.8, sh: 0.5, surf: "dirt", tag: "dune" }]
    },

    // A fair at dusk: two loops, a corkscrew, the big drop of the roller coaster.
    rummel: {
      name: "Rummelplatz", c: ["#ff5f8f", "#7a3fd8"], theme: "fair", w: 8, sh: 3, y: 2, start: ["go", 50],
      path: [
        S(90, { id: "go", tag: "start" }),
        C(85, 33, { id: "tor" }),
        S(46, { id: "schwung" }),
        LOOP(13, 19, { id: "loop1", w: 6.5 }),
        S(50, { id: "nachloop", w: 8 }),
        C(-35, 28, { id: "zelte", tag: "tents" }),
        S(27, { id: "buden", tag: "tents" }),
        C(70, 31, { id: "teller" }),
        S(38, { id: "anstieg", y: 13, deck: 1, sh: 0, w: 7 }),
        S(80, { id: "schraube", roll: 360, y: 16, surf: "metal" }),
        S(48, { id: "danach", surf: "road" }),
        C(180, 38, { id: "kurve3", y: 24 }),
        S("free", { id: "gipfel", y: 27 }),
        S(58, { id: "abfahrt", y: 4 }),
        S(76, { id: "tal", deck: 0, sh: 3, w: 8 }),
        C(-100, 28, { id: "schiff" }),
        S("free", { id: "gerade2" }),
        LOOP(15, 19, { id: "loop2", w: 6.5 }),
        S(54, { id: "nach2", w: 8 }),
        C(85, 30, { id: "rad" }),
        S(21),
        C(75, 33, { id: "ende" })
      ],
      boxes: [{ at: ["schwung", 8] }, { at: ["buden", 10] }, { at: ["gipfel", 6], n: 4 }, { at: ["nach2", 22] }],
      coins: [{ at: ["tor", 10], n: 5, d: 5 }, { at: ["loop1", 8], n: 6, gap: 10 }, { at: ["schraube", 10], n: 6, gap: 11 }, { at: ["tal", 20], n: 6, d: [-5, 5] }, { at: ["loop2", 10], n: 6, gap: 11 }, { at: ["ende", 6], n: 5, d: 5 }],
      pads: [{ at: ["schwung", -10], w: 3 }, { at: ["anstieg", -8], w: 2.6 }, { at: ["gerade2", -10], w: 3 }, { at: ["go", 72], d: -4.5 }],
      ramps: [{ at: ["tal", 46], d: 4.5, w: 2.6 }, { at: ["nachloop", 22], d: -4.5, w: 2.4 }],
      hazards: [{ k: "swing", look: "hammer", at: ["tal", 34], w: 7, every: 4.2, rad: 1.7, tall: 3 }, { k: "cross", look: "bumper", at: ["teller", 14], w: 5, every: 4.6, rad: 1.7, soft: true }, { k: "cross", look: "bumper", at: ["teller", 26], w: 5, every: 5.4, off: 0.5, rad: 1.7, soft: true }, { k: "swing", look: "hammer", at: ["rad", 24], w: 6, every: 3.8, off: 0.3, rad: 1.7, tall: 3 }],
      ways: [{ from: ["abfahrt", 2, -4], to: ["tal", 34, -5], w: 3.4, edge: "oo", surf: "metal", deck: 1, tag: "rail", pull: 1, side: -13, hump: 5 }]
    },

    // Up the mountain in hairpins, off the ski jump with the glider, over the frozen lake, through the ice cave.
    frost: {
      name: "Frostgipfel", c: ["#3f8fe8", "#9fd8f8"], theme: "snow", w: 8, sh: 4, y: 4, start: ["go", 50],
      path: [
        S(84, { id: "go", tag: "start" }),
        C(160, 35, { id: "huetten", tag: "huts" }),
        S(90, { id: "kisten1", y: 8 }),
        C(-185, 47, { id: "kehre1", y: 14, tag: "forest" }),
        S("free", { id: "hang1", y: 19 }),
        C(70, 41, { id: "kehre2", y: 26 }),
        S(30, { id: "grat", y: 32 }),
        C(145, 35, { id: "gipfel", y: 36 }),
        S(38, { id: "schanze", y: 37, w: 9 }),
        GLIDE(165, { id: "flug", dy: -30, y: 4, w: 11 }),
        S(46, { id: "landung", surf: "ice", w: 11, sh: 4 }),
        C(165, 46, { id: "see", surf: "ice", w: 12, sh: 3, tag: "lake" }),
        C(-55, 41, { id: "hoehle", surf: "road", w: 8, sh: 4, tag: "cave" }),
        S(40, { id: "hoehle2", tag: "cave" }),
        JUMP(24, { id: "spalte", dy: -1.4, y: 4 }),
        S("free", { id: "danach" }),
        C(60, 28, { id: "ziel" })
      ],
      boxes: [{ at: ["kisten1", 40] }, { at: ["hang1", 12] }, { at: ["schanze", 6] }, { at: ["hoehle2", 6] }],
      coins: [{ at: ["huetten", 20], n: 6, d: 5 }, { at: ["kehre2", 8], n: 5, d: 5 }, { at: ["gipfel", 20], n: 5, d: 5 }, { at: ["flug", 40], n: 8, h: 1.5, gap: 6, d: [6, -6] }, { at: ["see", 20], n: 7, d: 8 }, { at: ["ziel", 4], n: 5, d: 4 }],
      pads: [{ at: ["hoehle2", -24], w: 2.8 }, { at: ["schanze", -24], w: 3 }, { at: ["kisten1", 66], d: -5 }],
      rings: [{ at: ["flug", 46], n: 5, gap: 22, h: [4, 10, 12, 8, 3], d: [0, 5, 0, -5, 0] }],
      ramps: [{ at: ["kisten1", 20], d: 5, w: 2.4 }, { at: ["danach", 8], d: -4.5, w: 2.4 }],
      hazards: [{ k: "roll", look: "snow", at: ["hang1", 56], len: 90, dir: -1, d: 3, w: 2.5, weave: 1, every: 7, rad: 1.8 }, { k: "roll", look: "snow", at: ["hang1", 56], len: 90, dir: -1, d: -3.5, w: 2, weave: 1.5, every: 7, off: 0.55, rad: 1.8 },
        { k: "cross", look: "penguin", at: ["see", 34], w: 9, every: 6, rad: 1.4 }, { k: "cross", look: "penguin", at: ["see", 62], w: 9, every: 7, off: 0.3, rad: 1.4 }, { k: "cross", look: "penguin", at: ["see", 90], w: 9, every: 5.5, off: 0.6, rad: 1.4 }, { k: "stomp", look: "icicle", at: ["hoehle", 22], d: -3.5, every: 4.4, rad: 1.6 }, { k: "stomp", look: "icicle", at: ["hoehle", 34], d: 3.5, every: 4.4, off: 0.5, rad: 1.6 }],
      ways: [{ from: ["kehre1", 6, -7], to: ["kehre1", -6, -7], arc: -20, w: 4, sh: 0.5, surf: "dirt", tag: "deep" }]
    },

    // A ribbon of light between the planets: a loop, a wall to drive on, a spiral, a twist, and no walls where it hurts.
    stern: {
      name: "Sternenstraße", c: ["#5a2fc8", "#e03fb0"], theme: "space", w: 9, sh: 0, edge: "oo", bare: true, y: 40, start: ["go", 50], surf: "metal",
      path: [
        S(84, { id: "go", tag: "start", deck: 1 }),
        C(190, 35, { id: "kurve1" }),
        S(37, { id: "schwung" }),
        LOOP(16, 21, { id: "loop", w: 8 }),
        S(36, { id: "nachloop", w: 9, y: 37 }),
        C(25, 61, { id: "offen", y: 28 }),
        S(26, { id: "hinein", roll: 70, y: 25 }),
        C(110, 38, { id: "wand" }),
        S(28, { id: "heraus", roll: 0 }),
        JUMP(28, { id: "luecke", dy: -2, y: 25 }),
        S("free", { id: "insel" }),
        C(-230, 36, { id: "spirale", y: 62 }),
        S(84, { id: "dreh", roll: 360, y: 64 }),
        S(28, { id: "rampe" }),
        GLIDE(150, { id: "flug", dy: -28, y: 38, w: 12 }),
        S(46, { id: "landung", w: 10 }),
        C(185, 29, { id: "kurve5" }),
        S("free", { id: "zurueck" }),
        C(80, 60, { id: "bogen", y: 40 })
      ],
      boxes: [{ at: ["schwung", 6] }, { at: ["insel", 12] }, { at: ["rampe", 3] }, { at: ["zurueck", 20] }],
      coins: [{ at: ["kurve1", 20], n: 6, d: 5 }, { at: ["loop", 14], n: 6, gap: 13 }, { at: ["wand", 10], n: 6, gap: 9, d: [-4, 4] }, { at: ["dreh", 10], n: 6, gap: 12 }, { at: ["flug", 30], n: 9, h: 1.5, gap: 6, d: [-7, 7] }, { at: ["kurve5", 14], n: 6, d: 4 }],
      pads: [{ at: ["schwung", -10], w: 3 }, { at: ["heraus", -26], w: 3 }, { at: ["rampe", -22], w: 3 }, { at: ["zurueck", 50], d: -4 }, { at: ["zurueck", 66], d: 4 }],
      rings: [{ at: ["flug", 44], n: 4, gap: 24, h: [4, 11, 9, 3], d: [0, -6, 6, 0] }],
      ramps: [{ at: ["insel", 40], d: 0, w: 3 }],
      hazards: [{ k: "cross", look: "ufo", at: ["insel", 62], w: 6, every: 5, rad: 1.7, soft: true }, { k: "roll", look: "rock", at: ["bogen", 74], len: 90, dir: -1, d: 2, w: 4, weave: 1.5, every: 8, rad: 1.8 }, { k: "stomp", look: "star", at: ["go", 74], d: -4, every: 4, rad: 1.7 }, { k: "stomp", look: "star", at: ["go", 74], d: 4, every: 4, off: 0.5, rad: 1.7 }],
      ways: [{ from: ["spirale", 6, -5], to: ["spirale", -6, -5], arc: -14.5, w: 3.3, edge: "oo", surf: "metal", deck: 1, tag: "beam" }]
    },
    // ---------- a track for every kind of avatar ----------
    // Animals: through the jungle, over drums, along the waterfall, past elephants and rolling logs.
    dschungel: {
      name: "Dschungelpfad", c: ["#2f9a4a", "#b8c83a"], theme: "jungle", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(120, { id: "go", tag: "start" }),
        C(40, 34, { id: "farn" }),
        S(64, { id: "trommeln" }),
        C(-50, 33, { id: "baeume", y: 8 }),
        S("free", { id: "lichtung", y: 10 }),
        C(210, 48, { id: "fluss", tag: "river", y: 14 }),
        S(45, { id: "anlauf" }),
        JUMP(27, { id: "wasserfall", dy: -1.8, y: 13 }),
        S(42, { id: "insel", surf: "dirt" }),
        C(-30, 28, { id: "lianen", surf: "road", y: 22 }),
        S(45, { id: "anstieg", y: 30, w: 9 }),
        GLIDE(150, { id: "flug", dy: -22, y: 5, w: 11 }),
        S(69, { id: "landung", w: 9 }),
        C(155, 42, { id: "tempel", w: 8, tag: "ruin" }),
        S("free", { id: "zurueck", y: 3 }),
        C(35, 47, { id: "bogen" })
      ],
      boxes: [{ at: ["trommeln", 8] }, { at: ["insel", 8], n: 4 }, { at: ["anstieg", 10] }, { at: ["zurueck", 10] }],
      coins: [{ at: ["farn", 16], n: 6, d: 5 }, { at: ["lichtung", 8], n: 5, d: [-4, 4] }, { at: ["fluss", 14], n: 6, d: 5 }, { at: ["flug", 26], n: 6, h: 6, gap: 6, d: 0 }, { at: ["bogen", 14], n: 6, d: 5 }],
      pads: [{ at: ["anlauf", -14], w: 3 }, { at: ["anstieg", -20], w: 3 }, { at: ["zurueck", 34], d: 4 }],
      jumps: [{ at: ["trommeln", 24], d: -4.6 }, { at: ["trommeln", 24], d: 0 }, { at: ["trommeln", 24], d: 4.6 }, { at: ["lichtung", 30], d: -4 }],
      rings: [{ at: ["trommeln", 36], h: 5, d: -4.6 }, { at: ["trommeln", 36], h: 5, d: 4.6 }, { at: ["flug", 44], n: 4, gap: 24, h: [3, 9, 9, 3], d: [-4, 0, 4, 0] }],
      hazards: [{ k: "cross", look: "elephant", at: ["farn", 44], w: 6, every: 8, rad: 2.1, tall: 4 }, { k: "roll", look: "log", at: ["lianen", 48], len: 80, dir: -1, d: 0, w: 4, weave: 1, every: 6, rad: 1.3, lb: 2.6, tall: 1.6 }, { k: "stomp", look: "coconut", at: ["tempel", 30], d: -3.6, every: 3.8, rad: 1.4 }, { k: "stomp", look: "coconut", at: ["tempel", 46], d: 3.6, every: 3.8, off: 0.5, rad: 1.4 }, { k: "cross", look: "elephant", at: ["bogen", 40], w: 6, every: 9, off: 0.5, rad: 2.1, tall: 4 }],
      ways: [{ from: ["fluss", 6, 7], to: ["fluss", -6, 7], arc: 17, w: 3.8, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Monsters: the moor at night, geysers of slime, ghosts, swinging axes in the castle.
    spuk: {
      name: "Spukmoor", c: ["#4a3a8a", "#7ab83a"], theme: "spook", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(82, { id: "go", tag: "start" }),
        C(-225, 42, { id: "friedhof", tag: "grave" }),
        S(36, { id: "kisten1", tag: "grave" }),
        C(225, 44, { id: "moor", tag: "swamp" }),
        S("free", { id: "steg", surf: "wood", deck: 1, sh: 0, w: 7.5 }),
        C(30, 40, { id: "tor", surf: "road", deck: 0, sh: 3, w: 8, y: 9 }),
        S(59, { id: "schloss", tag: "castle", y: 15 }),
        C(120, 51, { id: "turm", tag: "castle", y: 21 }),
        S(44, { id: "zinne", tag: "castle", y: 22 }),
        JUMP(27, { id: "graben", dy: -2, y: 20 }),
        S("free", { id: "hof", y: 14 }),
        C(210, 46, { id: "gruft", y: 3 })
      ],
      boxes: [{ at: ["kisten1", 12] }, { at: ["steg", 16], n: 4 }, { at: ["schloss", 8] }, { at: ["hof", 20] }],
      coins: [{ at: ["friedhof", 12], n: 5, d: -5 }, { at: ["moor", 12], n: 6, d: 5 }, { at: ["steg", 34], n: 5, d: [4, -4] }, { at: ["tor", 12], n: 6, d: 5 }, { at: ["gruft", 16], n: 7, d: 5 }],
      pads: [{ at: ["zinne", -14], w: 3 }, { at: ["steg", 6], w: 2.4 }, { at: ["go", 70], d: 4 }],
      jumps: [{ at: ["hof", 40], d: -4 }, { at: ["hof", 40], d: 4 }],
      rings: [{ at: ["hof", 52], h: 5, d: -4 }, { at: ["hof", 52], h: 5, d: 4 }],
      hazards: [{ k: "jet", look: "slime", at: ["moor", 28], d: -3.5, every: 3.4, rad: 1.7, lift: 13 }, { k: "jet", look: "slime", at: ["moor", 44], d: 3.5, every: 3.4, off: 0.5, rad: 1.7, lift: 13 }, { k: "jet", look: "slime", at: ["moor", 60], d: -1, every: 3.8, off: 0.25, rad: 1.7, lift: 13 }, { k: "cross", look: "ghost", at: ["friedhof", 30], w: 8, every: 5, rad: 1.4 }, { k: "cross", look: "ghost", at: ["kisten1", 30], w: 8, every: 6, off: 0.4, rad: 1.4 }, { k: "cross", look: "ghost", at: ["gruft", 50], w: 8, every: 5.4, rad: 1.4 }, { k: "swing", look: "axe", at: ["schloss", 28], w: 6, every: 3.6, rad: 1.5, tall: 3 }, { k: "swing", look: "axe", at: ["schloss", 48], w: 6, every: 3.6, off: 0.5, rad: 1.5, tall: 3 }],
      ways: [{ from: ["gruft", 6, 6], to: ["gruft", -6, 6], arc: 16.5, w: 3.6, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Machines: belts that carry, presses, barriers of light, a loop between the pipes.
    werk: {
      name: "Roboterwerk", c: ["#e0622e", "#8a93a8"], theme: "factory", w: 8, sh: 2, y: 2, start: ["go", 50], surf: "metal",
      path: [
        S(135, { id: "go", tag: "start" }),
        C(40, 35, { id: "halle1" }),
        S(105, { id: "band", tag: "hall" }),
        C(155, 46, { id: "halle2" }),
        S(84, { id: "presse", tag: "hall" }),
        C(-35, 37, { id: "rohr", y: 8 }),
        S("free", { id: "licht", y: 10, deck: 1 }),
        C(30, 32, { id: "kran", y: 14 }),
        S(32, { id: "anlauf", y: 13 }),
        JUMP(27, { id: "schmelze", dy: -2, y: 11 }),
        S(53, { id: "steg", y: 6 }),
        C(125, 38, { id: "senke", y: 2, deck: 0 }),
        LOOP(14, 19, { id: "loop", w: 6.5 }),
        S("free", { id: "gerade", w: 8 }),
        C(45, 50, { id: "ende" })
      ],
      boxes: [{ at: ["band", 8] }, { at: ["licht", 8] }, { at: ["steg", 12], n: 4 }, { at: ["gerade", 30] }],
      coins: [{ at: ["halle1", 10], n: 5, d: 4 }, { at: ["band", 24], n: 6, d: 4.5 }, { at: ["rohr", 8], n: 5, d: -4 }, { at: ["loop", 12], n: 6, gap: 11 }, { at: ["ende", 8], n: 5, d: 4 }],
      pads: [{ at: ["anlauf", -14], w: 3 }, { at: ["senke", -8], w: 3 }],
      belts: [{ at: ["band", 18], d: 4.5, w: 3.4, l: 46, v: 9 }, { at: ["band", 18], d: -4.5, w: 3.4, l: 46, v: -7 }, { at: ["steg", 18], d: 0, w: 7.5, l: 18, v: 0, side: 6 }],
      jumps: [{ at: ["gerade", 44], d: 0, w: 2.6 }],
      rings: [{ at: ["gerade", 57], h: 5 }],
      hazards: [{ k: "stomp", look: "press", at: ["presse", 14], d: -4, every: 3.2, rad: 2.1, lb: 3 }, { k: "stomp", look: "press", at: ["presse", 28], d: 4, every: 3.2, off: 0.5, rad: 2.1, lb: 3 }, { k: "stomp", look: "press", at: ["presse", 42], d: -4, every: 3.2, off: 0.1, rad: 2.1, lb: 3 }, { k: "gate", look: "laser", at: ["licht", 26], w: 4.6, la: 0.3, lb: 4.2, tall: 1.8, every: 3 }, { k: "gate", look: "laser", at: ["licht", 46], w: 4.6, la: 0.3, lb: 4.2, tall: 1.8, every: 3, off: 1 }, { k: "cross", look: "robot", at: ["halle2", 26], w: 5.5, every: 5, rad: 1.6 }]
    },
    // Pixels: a land of cubes with square corners, springs, falling blocks and invaders.
    pixel: {
      name: "Pixelland", c: ["#3f7bff", "#4fc04a"], theme: "pixel", w: 8, sh: 4, y: 4, start: ["go", 50],
      path: [
        S(126, { id: "go", tag: "start" }),
        C(90, 39, { id: "ecke1" }),
        S(62, { id: "wuerfel" }),
        C(-90, 30, { id: "ecke2", y: 10 }),
        S(66, { id: "stufe", y: 16 }),
        C(90, 40, { id: "ecke3" }),
        S("free", { id: "plateau", y: 20 }),
        C(90, 28, { id: "ecke4", y: 22 }),
        S(27, { id: "anlauf" }),
        JUMP(27, { id: "luecke1", dy: -1.6, y: 20 }),
        S(27, { id: "insel", sh: 1 }),
        JUMP(25, { id: "luecke2", dy: -2, y: 17 }),
        S(32, { id: "danach", sh: 4, y: 12 }),
        C(90, 43, { id: "ecke5", y: 8 }),
        S(60, { id: "muenzen" }),
        C(-90, 47, { id: "ecke6" }),
        S("free", { id: "zurueck", y: 4 }),
        C(180, 47, { id: "ecke7" })
      ],
      boxes: [{ at: ["wuerfel", 6] }, { at: ["plateau", 8] }, { at: ["insel", 12], n: 4 }, { at: ["muenzen", 6] }],
      coins: [{ at: ["go", 64], n: 5, d: -5 }, { at: ["stufe", 6], n: 6, d: [-5, 5] }, { at: ["ecke4", 8], n: 5, d: 5 }, { at: ["muenzen", 14], n: 6, d: 0 }, { at: ["ecke7", 14], n: 8, d: 5 }],
      pads: [{ at: ["anlauf", -14], w: 3 }, { at: ["insel", -10], w: 2.6 }, { at: ["zurueck", 10], d: 0, w: 2.6 }],
      jumps: [{ at: ["wuerfel", 22], d: -5 }, { at: ["wuerfel", 22], d: 0 }, { at: ["wuerfel", 22], d: 5 }, { at: ["plateau", 36], d: 4 }],
      rings: [{ at: ["wuerfel", 34], h: 5, d: [-5] }, { at: ["wuerfel", 34], h: 5, d: 5 }, { at: ["plateau", 48], h: 5, d: 4 }],
      hazards: [{ k: "cross", look: "invader", at: ["ecke1", 24], w: 7, every: 4.6, rad: 1.6 }, { k: "stomp", look: "cube", at: ["stufe", 26], d: -4, every: 3.4, rad: 2 }, { k: "stomp", look: "cube", at: ["stufe", 26], d: 4, every: 3.4, off: 0.5, rad: 2 }, { k: "cross", look: "invader", at: ["plateau", 24], w: 7, every: 5, off: 0.3, rad: 1.6 }, { k: "roll", look: "cherry", at: ["zurueck", 70], len: 70, dir: -1, d: 0, w: 4.5, weave: 1, every: 5.5, rad: 1.6 }, { k: "cross", look: "invader", at: ["ecke7", 50], w: 7, every: 4.2, rad: 1.6 }],
      ways: [{ from: ["ecke7", 8, 6], to: ["ecke7", -8, 6], arc: 16, w: 3.6, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Neon signs: the city at night, over the roofs, between flying cars.
    neon: {
      name: "Neonstadt", c: ["#3a2fa8", "#ff2fa0"], theme: "city", w: 9, sh: 1, y: 3, start: ["go", 50], fast: 1.1,
      path: [
        S(130, { id: "go", tag: "start" }),
        C(40, 51, { id: "ecke" }),
        S("free", { id: "allee" }),
        C(190, 32, { id: "auffahrt", y: 12, deck: 1 }),
        S(68, { id: "hochstrasse", y: 14 }),
        C(-215, 50, { id: "bruecke", y: 18 }),
        S(36, { id: "anlauf" }),
        JUMP(27, { id: "schlucht", dy: -2, y: 17 }),
        S(67, { id: "dach", y: 22, tag: "roof" }),
        C(190, 45, { id: "dachkurve", y: 30, tag: "roof" }),
        S(40, { id: "kante", y: 31, w: 10 }),
        GLIDE(150, { id: "flug", dy: -24, y: 4, w: 12 }),
        S(45, { id: "landung", deck: 0, w: 10 }),
        C(65, 58, { id: "markt", w: 9 }),
        S("free", { id: "zurueck", y: 3 }),
        C(90, 57, { id: "ende" })
      ],
      boxes: [{ at: ["allee", 10] }, { at: ["hochstrasse", 8] }, { at: ["dach", 10] }, { at: ["zurueck", 12] }],
      coins: [{ at: ["ecke", 10], n: 6, d: 5 }, { at: ["auffahrt", 14], n: 6, d: 5 }, { at: ["dachkurve", 12], n: 7, d: 5 }, { at: ["flug", 26], n: 7, h: 7, gap: 7, d: [-5, 5] }, { at: ["markt", 8], n: 5, d: 5 }],
      pads: [{ at: ["anlauf", -16], w: 3 }, { at: ["kante", -16], w: 3.4 }, { at: ["allee", 40], d: -5 }, { at: ["zurueck", 40], d: 5 }],
      rings: [{ at: ["flug", 40], n: 5, gap: 20, h: [4, 9, 12, 8, 3], d: [0, -5, 0, 5, 0] }],
      jumps: [{ at: ["hochstrasse", 44], d: 0, w: 2.6 }],
      hazards: [{ k: "roll", look: "hover", at: ["hochstrasse", 74], len: 150, dir: -1, d: -4.5, every: 7, la: 2.2, lb: 1.4 }, { k: "roll", look: "hover", at: ["hochstrasse", 74], len: 150, dir: -1, d: 4.5, every: 7, off: 0.5, la: 2.2, lb: 1.4 }, { k: "gate", look: "laser", at: ["dach", 32], w: 5, la: 0.3, lb: 4.6, tall: 1.8, every: 3.2 }, { k: "cross", look: "hover", at: ["allee", 60], w: 9, every: 4.4, rad: 1.7 }, { k: "cross", look: "hover", at: ["zurueck", 60], w: 9, every: 5, off: 0.4, rad: 1.7 }]
    },
    // Magic: a road through the clouds, over the rainbow, mushrooms to bounce on, round the castle.
    wolken: {
      name: "Wolkenschloss", c: ["#e86fb8", "#7aa8f8"], theme: "dream", w: 8, sh: 3, y: 40, start: ["go", 50],
      path: [
        S(126, { id: "go", tag: "start" }),
        C(115, 57, { id: "zucker" }),
        S(90, { id: "pilze" }),
        C(-60, 54, { id: "wiese", y: 44 }),
        S("free", { id: "regenbogen", surf: "metal", sh: 0, deck: 1, y: 48, edge: "oo" }),
        C(220, 57, { id: "schloss", surf: "road", sh: 3, deck: 0, y: 64, edge: "ww", tag: "castle" }),
        S(41, { id: "balkon", w: 9 }),
        GLIDE(160, { id: "flug", dy: -28, y: 38, w: 12 }),
        S(43, { id: "landung", w: 9 }),
        C(-135, 28, { id: "quelle", w: 8 }),
        S("free", { id: "sterne", y: 40 }),
        C(220, 40, { id: "bogen" })
      ],
      boxes: [{ at: ["pilze", 6] }, { at: ["regenbogen", 10] }, { at: ["balkon", 8] }, { at: ["sterne", 8] }],
      coins: [{ at: ["zucker", 16], n: 7, d: 5 }, { at: ["regenbogen", 24], n: 6, d: [-5, 5] }, { at: ["schloss", 30], n: 8, d: 5 }, { at: ["flug", 30], n: 7, h: 8, gap: 6, d: 0 }, { at: ["bogen", 16], n: 7, d: 5 }],
      pads: [{ at: ["balkon", -18], w: 3.2 }, { at: ["regenbogen", 4], w: 3 }],
      jumps: [{ at: ["pilze", 22], d: -4.8 }, { at: ["pilze", 22], d: 4.8 }, { at: ["pilze", 36], d: 0 }, { at: ["sterne", 30], d: 4 }],
      rings: [{ at: ["pilze", 34], h: 5, d: -4.8 }, { at: ["pilze", 34], h: 5, d: 4.8 }, { at: ["pilze", 48], h: 5, d: 0 }, { at: ["flug", 44], n: 5, gap: 21, h: [4, 10, 13, 8, 3], d: [4, -4, 0, 5, 0] }],
      hazards: [{ k: "stomp", look: "star", at: ["zucker", 50], d: -3.8, every: 4, rad: 1.7 }, { k: "stomp", look: "star", at: ["zucker", 66], d: 3.8, every: 4, off: 0.5, rad: 1.7 }, { k: "cross", look: "sheep", at: ["wiese", 24], w: 6, every: 6, rad: 1.7, soft: true }, { k: "cross", look: "sheep", at: ["quelle", 20], w: 6, every: 5.4, off: 0.4, rad: 1.7, soft: true }, { k: "stomp", look: "star", at: ["sterne", 52], d: 0, every: 3.6, rad: 1.7 }, { k: "roll", look: "candy", at: ["schloss", 110], len: 90, dir: -1, d: 0, w: 4.5, weave: 1, every: 6, rad: 1.6 }],
      ways: [{ from: ["schloss", 8, 6], to: ["schloss", -8, 6], arc: 17, w: 3.6, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Legends: cherry blossom, red gates, a wooden bridge over the lake, up to the pagoda.
    tempel: {
      name: "Kirschtempel", c: ["#d8323c", "#ff9cc4"], theme: "temple", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(126, { id: "go", tag: "start" }),
        C(205, 44, { id: "kirschen" }),
        S(54, { id: "allee", tag: "torii" }),
        C(-220, 42, { id: "garten", tag: "garden" }),
        S(54, { id: "kisten1" }),
        C(215, 48, { id: "see", tag: "lake" }),
        S("free", { id: "bruecke", surf: "wood", deck: 1, sh: 0, w: 7.5 }),
        C(-55, 29, { id: "wald", surf: "road", deck: 0, sh: 4, w: 8, y: 8, tag: "bamboo" }),
        S(44, { id: "treppe", y: 17, tag: "torii" }),
        C(130, 28, { id: "pagode", y: 24, tag: "pagoda" }),
        S(51, { id: "anlauf" }),
        JUMP(28, { id: "schlucht", dy: -2.4, y: 20 }),
        S("free", { id: "abstieg", y: 8 }),
        C(85, 38, { id: "bogen", y: 3 })
      ],
      boxes: [{ at: ["allee", 10] }, { at: ["kisten1", 10] }, { at: ["treppe", 8] }, { at: ["abstieg", 20] }],
      coins: [{ at: ["kirschen", 10], n: 5, d: 5 }, { at: ["garten", 10], n: 5, d: -5 }, { at: ["see", 14], n: 7, d: 5 }, { at: ["bruecke", 14], n: 6, d: [-4, 4] }, { at: ["pagode", 14], n: 6, d: 5 }],
      pads: [{ at: ["anlauf", -14], w: 3 }, { at: ["bruecke", 4], w: 2.6 }, { at: ["go", 70], d: -4 }],
      jumps: [{ at: ["allee", 28], d: -4 }, { at: ["allee", 28], d: 4 }, { at: ["abstieg", 38], d: 0, w: 2.6 }],
      rings: [{ at: ["allee", 40], h: 5, d: -4 }, { at: ["allee", 40], h: 5, d: 4 }, { at: ["abstieg", 51], h: 5 }],
      hazards: [{ k: "roll", look: "daruma", at: ["treppe", 46], len: 90, dir: -1, d: -3, w: 2.5, weave: 1, every: 6, rad: 1.8 }, { k: "roll", look: "daruma", at: ["treppe", 46], len: 90, dir: -1, d: 3, w: 2.5, weave: 1.5, every: 6, off: 0.5, rad: 1.8 }, { k: "swing", look: "bell", at: ["bogen", 34], w: 6, every: 4, rad: 1.7, tall: 3 }, { k: "cross", look: "drum", at: ["garten", 26], w: 6, every: 5, rad: 1.5 }, { k: "swing", look: "bell", at: ["pagode", 40], w: 6, every: 4.4, off: 0.4, rad: 1.7, tall: 3 }],
      ways: [{ from: ["see", 6, 7], to: ["see", -6, 7], arc: 17, w: 3.8, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Myths: up the burning mountain, between fountains of fire, off the edge of the crater.
    vulkan: {
      name: "Drachenvulkan", c: ["#8a2f5a", "#ff7a1f"], theme: "lava", w: 8, sh: 4, y: 4, start: ["go", 50],
      path: [
        S(126, { id: "go", tag: "start" }),
        C(30, 43, { id: "asche" }),
        S("free", { id: "lavafluss", deck: 1, sh: 0, y: 6, tag: "lava" }),
        C(-55, 51, { id: "knochen", deck: 0, sh: 4, y: 12, tag: "bones" }),
        S(90, { id: "hang", y: 22 }),
        C(210, 52, { id: "krater", y: 34, tag: "crater" }),
        S(59, { id: "rand", w: 9, y: 35 }),
        GLIDE(155, { id: "flug", dy: -26, y: 6, w: 12 }),
        S(72, { id: "landung", w: 9 }),
        C(-25, 34, { id: "saeulen", w: 8 }),
        S("free", { id: "zurueck", y: 4 }),
        C(130, 43, { id: "drache", tag: "dragon" }),
        S(45, { id: "kurz" }),
        C(70, 51, { id: "bogen" })
      ],
      boxes: [{ at: ["lavafluss", 10] }, { at: ["hang", 8] }, { at: ["rand", 6] }, { at: ["zurueck", 10] }],
      coins: [{ at: ["asche", 14], n: 6, d: 5 }, { at: ["knochen", 12], n: 6, d: -5 }, { at: ["krater", 14], n: 7, d: 5 }, { at: ["flug", 30], n: 6, h: 10, gap: 6, d: 0 }, { at: ["bogen", 14], n: 7, d: 5 }],
      pads: [{ at: ["rand", -18], w: 3.2 }, { at: ["lavafluss", 30], w: 2.6 }, { at: ["kurz", 6], d: 0, w: 2.6 }],
      rings: [{ at: ["flug", 42], n: 5, gap: 20, h: [5, 11, 11, 7, 3], d: [-5, 0, 5, 0, 0] }],
      jumps: [{ at: ["zurueck", 36], d: 0, w: 2.6 }],
      hazards: [{ k: "stomp", look: "lavabomb", at: ["asche", 34], d: -3.5, every: 4.2, rad: 1.7 }, { k: "stomp", look: "lavabomb", at: ["asche", 52], d: 3.5, every: 4.2, off: 0.5, rad: 1.7 }, { k: "jet", look: "flame", at: ["knochen", 24], d: 3.6, every: 3.4, rad: 1.6, tall: 6 }, { k: "jet", look: "flame", at: ["knochen", 40], d: -3.6, every: 3.4, off: 0.5, rad: 1.6, tall: 6 }, { k: "roll", look: "lavaball", at: ["krater", 24], len: 90, dir: -1, d: 0, w: 4.5, weave: 1, every: 5.6, rad: 1.8 }, { k: "jet", look: "flame", at: ["drache", 20], d: 0, every: 3.8, rad: 1.7, tall: 6 }, { k: "stomp", look: "lavabomb", at: ["bogen", 40], d: 0, every: 3.8, rad: 1.7 }],
      ways: [{ from: ["bogen", 8, 6], to: ["bogen", -8, 6], arc: 16.5, w: 3.6, sh: 0.5, surf: "dirt", tag: "deep" }]
    },

    // ---------- the fast ones ----------
    // The sun that never sets: a wide road over the grid, slow cars, barriers of light.
    retro: {
      name: "Retrowelle", c: ["#7a2fd0", "#ff4f8a"], theme: "retro", w: 10, sh: 2, y: 2, start: ["go", 60], fast: 1.28,
      path: [
        S(158, { id: "go", tag: "start" }),
        C(80, 101, { id: "kurve1" }),
        S("free", { id: "allee", tag: "palms" }),
        C(215, 51, { id: "kueste", y: 8 }),
        S(85, { id: "huegel", y: 3 }),
        C(-195, 56, { id: "gegen", y: 10 }),
        S(45, { id: "anlauf", y: 14 }),
        JUMP(27, { id: "sprung", dy: -2, y: 12 }),
        S(78, { id: "tunnel", y: 4, tag: "tunnel" }),
        C(140, 48, { id: "sonne" }),
        S("free", { id: "schnell" }),
        C(120, 86, { id: "ende", y: 2 })
      ],
      boxes: [{ at: ["allee", 20] }, { at: ["huegel", 20] }, { at: ["tunnel", 12] }, { at: ["schnell", 20] }],
      coins: [{ at: ["kurve1", 20], n: 7, d: 6 }, { at: ["kueste", 24], n: 8, d: 6 }, { at: ["tunnel", 24], n: 7, d: [-6, 6] }, { at: ["sonne", 24], n: 8, d: 6 }, { at: ["ende", 24], n: 8, d: 6 }],
      pads: [{ at: ["anlauf", -20], w: 3.6 }, { at: ["go", 84], d: -5 }, { at: ["go", 84], d: 5 }, { at: ["huegel", 4], w: 3 }, { at: ["schnell", 50], d: 0, w: 3 }],
      jumps: [{ at: ["allee", 60], d: -5.5, w: 2.2 }, { at: ["allee", 60], d: 5.5, w: 2.2 }, { at: ["schnell", 84], d: 0, w: 2.8 }],
      rings: [{ at: ["allee", 76], h: 5, d: -5.5 }, { at: ["allee", 76], h: 5, d: 5.5 }, { at: ["schnell", 100], h: 5 }],
      hazards: [{ k: "roll", look: "retrocar", at: ["kurve1", 10], len: 200, dir: 1, d: 5.5, every: 13, la: 2.4, lb: 1.4 }, { k: "roll", look: "retrocar", at: ["sonne", 0], len: 220, dir: 1, d: -5.5, every: 14, la: 2.4, lb: 1.4 }, { k: "roll", look: "retrocar", at: ["sonne", 0], len: 220, dir: 1, d: 5.5, every: 14, off: 0.5, la: 2.4, lb: 1.4 }, { k: "gate", look: "laser", at: ["huegel", 48], w: 5.6, la: 0.3, lb: 5.2, tall: 1.8, every: 3 }, { k: "gate", look: "laser", at: ["ende", 60], w: 5.6, la: 0.3, lb: 5.2, tall: 1.8, every: 3, off: 0.5 }]
    },
    // Up the mountain and straight down again, with the avalanche behind.
    lawine: {
      name: "Lawinenpiste", c: ["#e8623c", "#a8c0e0"], theme: "alps", w: 10, sh: 5, y: 4, start: ["go", 60], fast: 1.25,
      path: [
        S(139, { id: "go", tag: "start" }),
        C(85, 89, { id: "tal", y: 12, tag: "huts" }),
        S("free", { id: "aufstieg", y: 34 }),
        C(200, 42, { id: "gipfel", y: 58 }),
        S(99, { id: "steilhang", y: 42 }),
        C(-130, 78, { id: "schwung", y: 32 }),
        S(104, { id: "hang", y: 18 }),
        JUMP(27, { id: "spalte", dy: -3, y: 14 }),
        S(70, { id: "auslauf", y: 8 }),
        C(205, 72, { id: "wald", y: 5, tag: "forest" }),
        S("free", { id: "zurueck", y: 4 })
      ],
      boxes: [{ at: ["aufstieg", 20] }, { at: ["gipfel", 60], n: 4 }, { at: ["schwung", 30] }, { at: ["auslauf", 20] }],
      coins: [{ at: ["tal", 24], n: 7, d: 6 }, { at: ["gipfel", 20], n: 7, d: 6 }, { at: ["steilhang", 20], n: 8, gap: 6, d: [-6, 6] }, { at: ["hang", 10], n: 8, gap: 6, d: [6, -6] }, { at: ["wald", 30], n: 7, d: 6 }],
      pads: [{ at: ["aufstieg", 4], w: 3.6 }, { at: ["aufstieg", 44], w: 3.6 }, { at: ["hang", -22], w: 4 }, { at: ["steilhang", 6], d: 0, w: 3 }],
      jumps: [{ at: ["steilhang", 62], d: -6, w: 2.2, v: 11 }, { at: ["steilhang", 62], d: 6, w: 2.2, v: 11 }, { at: ["hang", 40], d: 0, w: 2.6, v: 11 }],
      rings: [{ at: ["steilhang", 78], h: 5, d: -6 }, { at: ["steilhang", 78], h: 5, d: 6 }, { at: ["hang", 56], h: 5 }],
      hazards: [{ k: "slide", look: "avalanche", at: ["gipfel", 120], len: 360, w: 5.8, lb: 6.4, la: 1.5, every: 14, on: 0.6, tall: 6, body: 14 }, { k: "roll", look: "snow", at: ["aufstieg", 60], len: 110, dir: -1, d: 4, w: 3, weave: 1, every: 7, rad: 1.8 }, { k: "roll", look: "snow", at: ["aufstieg", 60], len: 110, dir: -1, d: -4, w: 3, weave: 1.5, every: 7, off: 0.5, rad: 1.8 }, { k: "cross", look: "skier", at: ["wald", 70], w: 11, every: 5, rad: 1.4 }, { k: "cross", look: "skier", at: ["wald", 100], w: 11, every: 4.4, off: 0.5, rad: 1.4 }]
    },
    // As fast as it gets: twists, a loop, belts of light high above the clouds.
    hyper: {
      name: "Hyperring", c: ["#2f5fe8", "#2fc8e8"], theme: "hyper", w: 10, sh: 0, y: 40, start: ["go", 60], surf: "metal", fast: 1.45,
      path: [
        S(180, { id: "go", tag: "start", deck: 1 }),
        C(95, 120, { id: "kurve1" }),
        S("free", { id: "schraube1", roll: 360, y: 46 }),
        C(160, 82, { id: "kurve2" }),
        S(66, { id: "schwung" }),
        LOOP(20, 23, { id: "loop", w: 8 }),
        S(63, { id: "nachloop", w: 10 }),
        C(-125, 67, { id: "gegen", y: 54 }),
        S(99, { id: "schraube2", roll: -360, y: 58 }),
        S(41, { id: "anlauf", roll: -360 }),
        JUMP(27, { id: "sprung", dy: -3, y: 54 }),
        S(76, { id: "danach", y: 48 }),
        C(185, 49, { id: "wand", y: 42 }),
        S("free", { id: "gerade", y: 40 }),
        C(45, 113, { id: "ende" })
      ],
      boxes: [{ at: ["schwung", 10] }, { at: ["nachloop", 30] }, { at: ["danach", 30] }, { at: ["gerade", 20] }],
      coins: [{ at: ["kurve1", 30], n: 8, gap: 5, d: 6 }, { at: ["schraube1", 10], n: 6, gap: 12 }, { at: ["loop", 16], n: 7, gap: 14 }, { at: ["wand", 24], n: 8, gap: 6, d: 6 }, { at: ["ende", 24], n: 8, d: 6 }],
      pads: [{ at: ["schwung", -14], w: 4 }, { at: ["anlauf", -22], w: 4 }, { at: ["go", 90], d: 0, w: 3.4 }, { at: ["gegen", 4], w: 3 }],
      belts: [{ at: ["gerade", 40], d: -5, w: 3.6, l: 60, v: 12 }, { at: ["gerade", 40], d: 5, w: 3.6, l: 60, v: 12 }],
      rings: [{ at: ["sprung", 14], h: 3.4 }],
      hazards: [{ k: "gate", look: "laser", at: ["kurve2", 40], w: 5.6, la: 0.3, lb: 5.2, tall: 1.8, every: 3 }, { k: "gate", look: "laser", at: ["danach", 52], w: 5.6, la: 0.3, lb: 5.2, tall: 1.8, every: 3, off: 1 }, { k: "roll", look: "drone", at: ["gerade", 10], len: 200, dir: 1, d: 0, w: 5, weave: 2, every: 9, rad: 1.7 }, { k: "gate", look: "laser", at: ["gegen", 50], w: 5.6, la: 0.3, lb: 5.2, tall: 1.8, every: 3.4 }]
    },
    // The cape in a thunderstorm: gusts from the side, waves over the dam, whirlwinds that carry one off, lightning.
    sturm: {
      name: "Sturmkap", c: ["#3a4f7a", "#d8b02e"], theme: "storm", w: 10, sh: 3, y: 4, start: ["go", 60], fast: 1.22,
      path: [
        S(156, { id: "go", tag: "start" }),
        C(25, 84, { id: "bucht" }),
        S("free", { id: "damm", sh: 1, tag: "dam" }),
        C(190, 59, { id: "klippe", sh: 3, y: 20 }),
        S(45, { id: "kante", y: 24, w: 11 }),
        GLIDE(180, { id: "flug", dy: -18, y: 6, w: 13 }),
        S(50, { id: "landung", w: 11 }),
        C(-85, 44, { id: "wirbel", w: 10, y: 14 }),
        S(50, { id: "anlauf", y: 20 }),
        JUMP(27, { id: "riff", dy: -3, y: 17 }),
        S("free", { id: "mole", y: 6 }),
        C(205, 68, { id: "hafen", y: 4, tag: "harbour" }),
        S(90, { id: "kai" }),
        C(25, 81, { id: "ende" })
      ],
      boxes: [{ at: ["damm", 20] }, { at: ["kante", 8] }, { at: ["mole", 30] }, { at: ["kai", 16] }],
      coins: [{ at: ["bucht", 20], n: 7, d: 6 }, { at: ["klippe", 20], n: 7, d: 6 }, { at: ["flug", 30], n: 7, h: 9, gap: 7, d: [-6, 6] }, { at: ["wirbel", 14], n: 6, d: -6 }, { at: ["hafen", 24], n: 7, d: 6 }],
      pads: [{ at: ["kante", -20], w: 4 }, { at: ["anlauf", -20], w: 3.6 }, { at: ["damm", 6], w: 3 }],
      rings: [{ at: ["flug", 44], n: 6, gap: 21, h: [4, 11, 14, 8, 10, 3], d: [0, 6, 0, -6, 4, 0] }],
      jumps: [{ at: ["mole", 60], d: -5, w: 2.4 }, { at: ["mole", 60], d: 5, w: 2.4 }],
      winds: [{ at: ["damm", 10], len: 80, v: 8, every: 6 }, { at: ["klippe", 10], len: 70, v: 6, every: 5 }],
      hazards: [{ k: "pass", look: "wave", at: ["damm", 50], w: 24, la: 3.4, lb: 4, every: 7, on: 0.45, tall: 3.4 }, { k: "pass", look: "wave", at: ["damm", 82], w: 24, la: 3.4, lb: 4, every: 7, off: 0.5, on: 0.45, tall: 3.4 }, { k: "roll", look: "tornado", at: ["wirbel", 60], len: 120, dir: -1, d: 0, w: 6, weave: 1.5, every: 8, rad: 2.2, lift: 15 }, { k: "stomp", look: "bolt", at: ["hafen", 40], d: -4, every: 3.6, rad: 2 }, { k: "stomp", look: "bolt", at: ["hafen", 66], d: 4, every: 3.6, off: 0.5, rad: 2 }, { k: "stomp", look: "bolt", at: ["ende", 50], d: 0, every: 3.4, rad: 2 }]
    },

    // ---------- adventures ----------
    // Between dunes and pyramids, an express train across the road, through the canyon and over it.
    wueste: {
      name: "Wüstenexpress", c: ["#e8873a", "#3fb0c8"], theme: "desert", w: 9, sh: 4, y: 3, start: ["go", 52], fast: 1.12,
      path: [
        S(148, { id: "go", tag: "start" }),
        C(180, 49, { id: "duenen", tag: "dunes" }),
        S("free", { id: "gleise", tag: "rails" }),
        C(-185, 32, { id: "oase", y: 6, tag: "oasis" }),
        S(90, { id: "schlucht", y: 12, tag: "canyon" }),
        C(225, 65, { id: "fels", y: 22, tag: "canyon" }),
        S(47, { id: "kante", y: 24 }),
        JUMP(27, { id: "canyon", dy: -2, y: 21 }),
        S("free", { id: "mesa", y: 10 }),
        C(25, 53, { id: "ruinen", y: 5, tag: "ruins" }),
        S(47, { id: "sandbett", surf: "sand", y: 3 }),
        C(115, 75, { id: "ende", surf: "road" })
      ],
      boxes: [{ at: ["duenen", 12] }, { at: ["oase", 12] }, { at: ["kante", 8] }, { at: ["ende", 14] }],
      coins: [{ at: ["duenen", 50], n: 7, d: 6 }, { at: ["gleise", 8], n: 5, d: [-5, 5] }, { at: ["fels", 60], n: 8, d: 6 }, { at: ["mesa", 52], n: 6, d: 0 }, { at: ["ende", 70], n: 7, d: 6 }],
      pads: [{ at: ["kante", -16], w: 3.6 }, { at: ["go", 96], w: 3 }, { at: ["schlucht", 44], w: 3 }],
      jumps: [{ at: ["mesa", 22], d: -5 }, { at: ["mesa", 22], d: 5 }, { at: ["go", 118], d: 0 }],
      rings: [{ at: ["mesa", 34], h: 5, d: -5 }, { at: ["mesa", 34], h: 5, d: 5 }, { at: ["go", 130], h: 5, d: 0 }],
      hazards: [{ k: "pass", look: "train", at: ["gleise", 62], w: 46, la: 2, lb: 17, every: 9, on: 0.55, tall: 4 }, { k: "roll", look: "tumble", at: ["schlucht", 84], len: 84, dir: -1, d: 2, w: 4, weave: 1.5, every: 6, rad: 1.4, soft: true }, { k: "cross", look: "scorpion", at: ["duenen", 104], w: 6, every: 6, rad: 1.6 }, { k: "cross", look: "scorpion", at: ["fels", 150], w: 6, every: 5.4, off: 0.4, rad: 1.6 }, { k: "jet", look: "sandjet", at: ["sandbett", 24], d: -4.5, every: 3.6, rad: 1.7, lift: 13 }, { k: "jet", look: "sandjet", at: ["sandbett", 24], d: 4.5, every: 3.6, off: 0.5, rad: 1.7, lift: 13 }],
      ways: [{ from: ["fels", 14, 7], to: ["fels", -14, 7], arc: 18.5, w: 4, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // On the bottom of the sea: everything falls slowly, currents push, bubbles lift one up.
    tiefsee: {
      name: "Korallenriff", c: ["#0f7ac0", "#ff6f8f"], theme: "reef", w: 9, sh: 4, y: 3, start: ["go", 50], grav: 0.55, shots: [0.15, 0.64, 0.9],
      path: [
        S(135, { id: "go", tag: "start" }),
        C(-215, 44, { id: "riff", tag: "coral" }),
        S(57, { id: "strom", tag: "tunnel" }),
        C(215, 44, { id: "hoehle", y: 8, tag: "cave" }),
        S("free", { id: "wrack", y: 14, tag: "wreck" }),
        C(-220, 49, { id: "kuppel", y: 20, tag: "dome" }),
        S(62, { id: "anlauf", y: 21 }),
        JUMP(27, { id: "graben", dy: -2, y: 17 }),
        S("free", { id: "tang", y: 8, tag: "kelp" }),
        C(-140, 69, { id: "bogen", y: 3 })
      ],
      boxes: [{ at: ["riff", 16] }, { at: ["hoehle", 12] }, { at: ["wrack", 12] }, { at: ["bogen", 16] }],
      coins: [{ at: ["riff", 60], n: 7, d: -6 }, { at: ["strom", 10], n: 7, d: 0, gap: 5 }, { at: ["hoehle", 60], n: 7, d: 6 }, { at: ["kuppel", 50], n: 8, d: -6 }, { at: ["tang", 14], n: 6, d: [-5, 5] }, { at: ["bogen", 70], n: 7, d: -6 }],
      pads: [{ at: ["anlauf", -22], w: 3.6 }, { at: ["bogen", 6], w: 3 }],
      belts: [{ at: ["strom", 6], d: 0, w: 8, l: 44, v: 10 }, { at: ["tang", 30], d: 0, w: 8.5, l: 18, side: 6 }],
      jumps: [{ at: ["go", 96], d: 0 }, { at: ["wrack", 30], d: -5.4 }, { at: ["wrack", 30], d: 5.4 }],
      rings: [{ at: ["go", 116], h: 7, d: 0 }, { at: ["wrack", 48], h: 6.5, d: -5 }, { at: ["wrack", 48], h: 6.5, d: 5 }],
      hazards: [{ k: "cross", look: "jelly", at: ["riff", 110], w: 6, every: 6, rad: 1.7, soft: true }, { k: "cross", look: "jelly", at: ["kuppel", 110], w: 6, every: 5.4, off: 0.3, rad: 1.7, soft: true }, { k: "roll", look: "puffer", at: ["bogen", 130], len: 100, dir: -1, d: 0, w: 5, weave: 1.5, every: 7, rad: 1.7 }, { k: "swing", look: "anchor", at: ["anlauf", 20], w: 7, every: 4.4, rad: 1.8, tall: 3 }, { k: "jet", look: "bubbles", at: ["hoehle", 110], d: 4, every: 3.8, rad: 1.8, lift: 9 }, { k: "jet", look: "bubbles", at: ["hoehle", 126], d: -4, every: 3.8, off: 0.5, rad: 1.8, lift: 9 }],
      ways: [{ from: ["kuppel", 14, -7], to: ["kuppel", -14, -7], arc: -18, w: 4, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // The bay of the pirates: over the pier, up to the fort and out of the big cannon across the water.
    kanone: {
      name: "Kanonenbucht", c: ["#1f7f9a", "#c8323c"], theme: "pirate", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(132, { id: "go", tag: "start" }),
        C(170, 41, { id: "hafen", tag: "harbour" }),
        S("free", { id: "pier", surf: "wood", deck: 1, sh: 0, tag: "pier" }),
        C(-185, 57, { id: "dorf", surf: "road", deck: 0, sh: 4, y: 7, tag: "village" }),
        C(230, 51, { id: "fort", y: 19, tag: "fort" }),
        S(51, { id: "rohr", y: 21, w: 7, sh: 2, tag: "fort" }),
        CANNON(170, { id: "schuss", dy: -17, y: 3, w: 8 }),
        S(54, { id: "insel", w: 9, sh: 5, surf: "sand", tag: "beach" }),
        C(120, 50, { id: "palmen", w: 8, sh: 4, surf: "road", tag: "palms" }),
        S("free", { id: "hoehle", tag: "cave" }),
        C(25, 63, { id: "ende" })
      ],
      boxes: [{ at: ["hafen", 12] }, { at: ["dorf", 24] }, { at: ["rohr", 6] }, { at: ["hoehle", 10] }],
      coins: [{ at: ["hafen", 40], n: 7, d: 5 }, { at: ["pier", 10], n: 6, d: [-4, 4] }, { at: ["fort", 60], n: 8, d: 5 }, { at: ["schuss", 16], n: 12, gap: 12, gun: true }, { at: ["palmen", 30], n: 7, d: 5 }],
      pads: [{ at: ["pier", 4], w: 3 }, { at: ["go", 92], w: 3 }, { at: ["insel", 30], w: 3 }],
      jumps: [{ at: ["hoehle", 52], d: -4.6 }, { at: ["hoehle", 52], d: 4.6 }, { at: ["go", 110], d: 0 }],
      rings: [{ at: ["hoehle", 64], h: 5, d: -4.6 }, { at: ["hoehle", 64], h: 5, d: 4.6 }, { at: ["go", 122], h: 5, d: 0 }],
      hazards: [{ k: "roll", look: "barrel", at: ["fort", 190], len: 130, dir: -1, d: 3.6, w: 2.4, weave: 1, every: 6.4, rad: 1.4 }, { k: "roll", look: "barrel", at: ["fort", 190], len: 130, dir: -1, d: -3.6, w: 2.4, weave: 1, every: 6.4, off: 0.5, rad: 1.4 }, { k: "stomp", look: "cannonball", at: ["dorf", 90], d: -3.8, every: 3.8, rad: 1.7 }, { k: "stomp", look: "cannonball", at: ["dorf", 110], d: 3.8, every: 3.8, off: 0.5, rad: 1.7 }, { k: "swing", look: "anchor", at: ["hafen", 98], w: 7, every: 4.2, rad: 1.8, tall: 3 }, { k: "cross", look: "crab", at: ["insel", 44], w: 7, every: 5.6, rad: 1.5 }],
      ways: [{ from: ["fort", 12, 6], to: ["fort", -12, 6], arc: 17, w: 3.8, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // The valley of the dinosaurs: under their feet, through ribs, past eggs and hot springs.
    dino: {
      name: "Urzeittal", c: ["#3f8a3a", "#e07a2e"], theme: "dino", w: 9, sh: 4, y: 3, start: ["go", 50], fast: 1.06,
      path: [
        S(138, { id: "go", tag: "start" }),
        C(-195, 49, { id: "farn" }),
        S("free", { id: "herde", tag: "herd" }),
        C(210, 46, { id: "teich", y: 8, tag: "lake" }),
        S(93, { id: "gerippe", y: 14, tag: "bones" }),
        C(-195, 39, { id: "hang", y: 26 }),
        S(49, { id: "klippe", y: 28 }),
        JUMP(27, { id: "schlucht", dy: -3, y: 24 }),
        S(49, { id: "plateau", y: 20 }),
        C(-85, 70, { id: "nest", y: 12, tag: "nest" }),
        S("free", { id: "tal", y: 4 }),
        C(-95, 49, { id: "ende", y: 3 })
      ],
      boxes: [{ at: ["farn", 16] }, { at: ["teich", 14] }, { at: ["klippe", 8] }, { at: ["nest", 18] }],
      coins: [{ at: ["farn", 60], n: 7, d: -6 }, { at: ["teich", 60], n: 7, d: 6 }, { at: ["gerippe", 12], n: 6, d: [-5, 5], gap: 6 }, { at: ["hang", 40], n: 7, d: -6 }, { at: ["tal", 60], n: 6, d: 0 }],
      pads: [{ at: ["klippe", -18], w: 3.6 }, { at: ["gerippe", 60], w: 3 }, { at: ["go", 96], w: 3 }],
      jumps: [{ at: ["tal", 26], d: -5 }, { at: ["tal", 26], d: 5 }, { at: ["go", 116], d: 0 }],
      rings: [{ at: ["tal", 38], h: 5, d: -5 }, { at: ["tal", 38], h: 5, d: 5 }, { at: ["go", 128], h: 5, d: 0 }],
      hazards: [{ k: "stomp", look: "foot", at: ["herde", 18], d: -4.6, every: 4.4, rad: 2.3 }, { k: "stomp", look: "foot", at: ["herde", 30], d: 4.6, every: 4.4, off: 0.5, rad: 2.3 }, { k: "stomp", look: "foot", at: ["herde", 52], d: 0, every: 4.4, off: 0.25, rad: 2.3 }, { k: "cross", look: "raptor", at: ["farn", 110], w: 7, every: 5.2, rad: 1.6 }, { k: "cross", look: "raptor", at: ["hang", 90], w: 7, every: 5.6, off: 0.4, rad: 1.6 }, { k: "roll", look: "egg", at: ["nest", 100], len: 90, dir: -1, d: 0, w: 5, weave: 1.5, every: 7, rad: 1.5 }, { k: "jet", look: "geyser", at: ["teich", 110], d: 4, every: 3.8, rad: 1.8, lift: 13 }, { k: "jet", look: "geyser", at: ["teich", 126], d: -4, every: 3.8, off: 0.5, rad: 1.8, lift: 13 }],
      ways: [{ from: ["farn", 14, -7], to: ["farn", -14, -7], arc: -18, w: 4, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // ---------- dreams ----------
    // As small as a toy: over books, along the ruler, through the loop, on the carpet between bricks.
    zimmer: {
      name: "Kinderzimmer", c: ["#ff5a4d", "#2f9dff"], theme: "toys", w: 8, sh: 2, y: 2, start: ["go", 50], shots: [0.3, 0.45, 0.88],
      path: [
        S(126, { id: "go", tag: "start" }),
        C(-195, 30, { id: "teppich", y: 2 }),
        S(43, { id: "buecher", deck: 1, y: 11, tag: "books" }),
        JUMP(27, { id: "luecke", dy: -2, y: 8 }),
        S("free", { id: "tisch", tag: "desk" }),
        C(175, 28, { id: "lineal", y: 9, tag: "ruler" }),
        S(45, { id: "schwung" }),
        LOOP(14, 20, { id: "loop", w: 7 }),
        S(45, { id: "nachloop", w: 8 }),
        C(-195, 39, { id: "bahn", deck: 0, y: 2, tag: "rails" }),
        S("free", { id: "bett", y: 2, tag: "bed" }),
        C(-145, 58, { id: "kloetze", tag: "bricks" })
      ],
      boxes: [{ at: ["teppich", 16] }, { at: ["tisch", 6] }, { at: ["nachloop", 14] }, { at: ["kloetze", 20] }],
      coins: [{ at: ["teppich", 40], n: 7, d: -5 }, { at: ["lineal", 24], n: 7, d: 5 }, { at: ["loop", 14], n: 6, gap: 13 }, { at: ["bahn", 30], n: 7, d: -5 }, { at: ["bett", 74], n: 6, d: 0 }, { at: ["kloetze", 60], n: 7, d: -5 }],
      pads: [{ at: ["schwung", -10], w: 3 }, { at: ["buecher", -18], w: 3.2 }, { at: ["go", 88], w: 3 }],
      jumps: [{ at: ["bett", 40], d: -4.4 }, { at: ["bett", 40], d: 4.4 }, { at: ["go", 106], d: 0 }],
      rings: [{ at: ["bett", 52], h: 5, d: -4.4 }, { at: ["bett", 52], h: 5, d: 4.4 }, { at: ["go", 118], h: 5, d: 0 }],
      discs: [{ at: ["tisch", 26], rad: 7, w: 1.7 }],
      hazards: [{ k: "cross", look: "top", at: ["teppich", 66], w: 5.6, every: 5, rad: 1.6 }, { k: "cross", look: "windup", at: ["kloetze", 100], w: 5.6, every: 5.6, off: 0.3, rad: 1.6 }, { k: "roll", look: "marble", at: ["bahn", 110], len: 90, dir: -1, d: 3.4, w: 2, weave: 1, every: 6, rad: 1.6 }, { k: "roll", look: "marble", at: ["bahn", 110], len: 90, dir: -1, d: -3.4, w: 2, weave: 1, every: 6, off: 0.5, rad: 1.6 }, { k: "stomp", look: "brick", at: ["bett", 16], d: -3.6, every: 3.6, rad: 1.9 }, { k: "stomp", look: "brick", at: ["bett", 16], d: 3.6, every: 3.6, off: 0.5, rad: 1.9 }],
      ways: [{ from: ["kloetze", 10, -6], to: ["kloetze", -10, -6], arc: -14.5, w: 3.6, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Everything can be eaten: chocolate river, turning cookies, gummy bears, a doughnut to drive around.
    zucker: {
      name: "Naschwerk", c: ["#ff7fb8", "#8a5a34"], theme: "candy", w: 8, sh: 4, y: 3, start: ["go", 50],
      path: [
        S(100, { id: "go", tag: "start" }),
        C(150, 37, { id: "lolli", tag: "lolly" }),
        S("free", { id: "keks", tag: "cookie" }),
        C(-195, 28, { id: "torte", y: 12, tag: "cake" }),
        S(69, { id: "schoko", y: 16 }),
        C(225, 60, { id: "donut", y: 27, tag: "donut" }),
        S(41, { id: "kante", y: 30, w: 9 }),
        GLIDE(150, { id: "flug", dy: -24, y: 4, w: 11 }),
        S(45, { id: "landung", w: 9 }),
        C(115, 54, { id: "wald", w: 8 }),
        S("free", { id: "fluss", y: 3 }),
        C(65, 47, { id: "ende" })
      ],
      boxes: [{ at: ["lolli", 14] }, { at: ["schoko", 8] }, { at: ["kante", 5] }, { at: ["fluss", 8] }],
      coins: [{ at: ["lolli", 40], n: 7, d: 5 }, { at: ["torte", 30], n: 7, d: -5 }, { at: ["donut", 60], n: 9, d: 5 }, { at: ["flug", 30], n: 7, h: 9, gap: 7, d: [-5, 5] }, { at: ["wald", 40], n: 7, d: 5 }],
      pads: [{ at: ["kante", -16], w: 3.4 }, { at: ["go", 78], w: 3 }, { at: ["landung", 20], w: 3 }],
      jumps: [{ at: ["fluss", 72], d: -4.6 }, { at: ["fluss", 72], d: 4.6 }],
      rings: [{ at: ["flug", 42], n: 5, gap: 20, h: [4, 10, 12, 8, 3], d: [0, 5, 0, -5, 0] }, { at: ["fluss", 84], h: 5, d: -4.6 }, { at: ["fluss", 84], h: 5, d: 4.6 }],
      discs: [{ at: ["keks", 25], rad: 7, w: 1.5 }, { at: ["fluss", 42], rad: 7, w: -1.5 }],
      hazards: [{ k: "cross", look: "gummy", at: ["lolli", 74], w: 6, every: 5.6, rad: 1.7, soft: true }, { k: "cross", look: "gummy", at: ["wald", 80], w: 6, every: 5, off: 0.4, rad: 1.7, soft: true }, { k: "roll", look: "doughnut", at: ["donut", 200], len: 130, dir: -1, d: 0, w: 4, weave: 1.5, every: 6.4, rad: 1.6 }, { k: "jet", look: "choco", at: ["schoko", 40], d: -3.8, every: 3.6, rad: 1.7, lift: 13 }, { k: "jet", look: "choco", at: ["schoko", 40], d: 3.8, every: 3.6, off: 0.5, rad: 1.7, lift: 13 }, { k: "stomp", look: "lolly", at: ["donut", 40], d: -3.8, every: 4, rad: 1.7 }],
      ways: [{ from: ["donut", 14, 6], to: ["donut", -14, 6], arc: 17, w: 3.8, sh: 0.5, surf: "dirt", tag: "deep" }]
    },
    // Inside a clock: wheels that turn the road, pendulums, springs, the bell high up.
    uhr: {
      name: "Uhrwerk", c: ["#c8923a", "#2f6f8a"], theme: "clock", w: 9, sh: 1, y: 3, start: ["go", 48], surf: "metal",
      path: [
        S(98, { id: "go", tag: "start", deck: 1 }),
        C(105, 60, { id: "feder" }),
        S("free", { id: "raeder", tag: "wheels" }),
        C(225, 54, { id: "turm", y: 22, tag: "tower" }),
        S(47, { id: "bruecke", y: 25 }),
        C(-200, 32, { id: "schraube", y: 30 }),
        S(37, { id: "anlauf", y: 32 }),
        JUMP(27, { id: "luecke", dy: -2, y: 29 }),
        S(66, { id: "unruh", y: 24, tag: "wheels" }),
        C(195, 52, { id: "glocke", y: 12, tag: "bell" }),
        S("free", { id: "pendel", y: 4, tag: "pendulum" }),
        C(35, 30, { id: "ende", y: 3 })
      ],
      boxes: [{ at: ["feder", 18] }, { at: ["turm", 16] }, { at: ["schraube", 14] }, { at: ["glocke", 16] }],
      coins: [{ at: ["feder", 50], n: 7, d: 5 }, { at: ["turm", 70], n: 8, d: 6 }, { at: ["schraube", 50], n: 7, d: -6 }, { at: ["glocke", 60], n: 8, d: 6 }, { at: ["pendel", 12], n: 5, d: 0, gap: 22 }],
      pads: [{ at: ["anlauf", -16], w: 3.6 }, { at: ["go", 78], w: 3 }, { at: ["pendel", 92], w: 3 }],
      belts: [{ at: ["bruecke", 8], d: -4.4, w: 3.8, l: 30, v: 9 }, { at: ["bruecke", 8], d: 4.4, w: 3.8, l: 30, v: -5 }],
      discs: [{ at: ["raeder", 20], rad: 7.6, w: 1.6 }, { at: ["raeder", 50], rad: 7.6, w: -1.6 }, { at: ["raeder", 80], rad: 7.6, w: 1.6 }, { at: ["unruh", 38], rad: 7.6, w: -1.8 }],
      hazards: [{ k: "swing", look: "pendulum", at: ["pendel", 22], w: 7.4, every: 3.8, rad: 1.8, tall: 3 }, { k: "swing", look: "pendulum", at: ["pendel", 48], w: 7.4, every: 3.8, off: 0.33, rad: 1.8, tall: 3 }, { k: "swing", look: "pendulum", at: ["pendel", 74], w: 7.4, every: 3.8, off: 0.66, rad: 1.8, tall: 3 }, { k: "roll", look: "gear", at: ["glocke", 160], len: 120, dir: -1, d: 0, w: 4.5, weave: 1.5, every: 6.4, rad: 1.7 }, { k: "stomp", look: "striker", at: ["turm", 130], d: -4, every: 3.6, rad: 1.9 }, { k: "stomp", look: "striker", at: ["turm", 130], d: 4, every: 3.6, off: 0.5, rad: 1.9 }],
      ways: [{ from: ["glocke", 12, 6], to: ["glocke", -12, 6], arc: 16, w: 3.6, edge: "oo", surf: "metal", deck: 1, tag: "beam" }]
    },
    // The last one: a road of light under the aurora, no wall anywhere, a loop, and out of a cannon through the sky.
    nordlicht: {
      name: "Nordlicht", c: ["#1f3f8a", "#4fffb0"], theme: "aurora", w: 10, sh: 0, edge: "oo", bare: true, surf: "metal", y: 30, start: ["go", 60], fast: 1.25,
      path: [
        S(99, { id: "go", tag: "start", deck: 1 }),
        C(-60, 100, { id: "auf", y: 36 }),
        S(90, { id: "welle", y: 40 }),
        C(95, 49, { id: "schleier", y: 30 }),
        S("free", { id: "eis", surf: "ice", y: 28 }),
        LOOP(20, 25, { id: "loop", surf: "metal" }),
        S(87, { id: "nachloop", roll: 360 }),
        C(-205, 79, { id: "krone", y: 44, tag: "crown" }),
        S(81, { id: "rohr", y: 46 }),
        CANNON(210, { id: "schuss", dy: -16, y: 28 }),
        S(105, { id: "landung", w: 11 }),
        C(-55, 106, { id: "bogen", w: 10 }),
        S("free", { id: "funkeln", y: 30 }),
        C(-135, 59, { id: "ende" })
      ],
      boxes: [{ at: ["auf", 14] }, { at: ["eis", 12] }, { at: ["krone", 30] }, { at: ["funkeln", 12] }],
      coins: [{ at: ["schleier", 16], n: 8, d: 6 }, { at: ["loop", 16], n: 7, gap: 16 }, { at: ["krone", 90], n: 9, d: -6 }, { at: ["schuss", 20], n: 14, gap: 12, gun: true }, { at: ["ende", 40], n: 8, d: -6 }],
      pads: [{ at: ["eis", -16], w: 4 }, { at: ["go", 80], w: 3.4 }, { at: ["landung", 24], w: 3.4 }, { at: ["welle", 30], d: -5, w: 2.4 }, { at: ["welle", 52], d: 5, w: 2.4 }],
      jumps: [{ at: ["funkeln", 52], d: -5.5, w: 2.4 }, { at: ["funkeln", 52], d: 5.5, w: 2.4 }],
      rings: [{ at: ["funkeln", 66], h: 5.5, d: -5.5 }, { at: ["funkeln", 66], h: 5.5, d: 5.5 }],
      hazards: [{ k: "roll", look: "comet", at: ["krone", 240], len: 170, dir: -1, d: -3, w: 4, weave: 1.5, every: 7, rad: 1.8 }, { k: "stomp", look: "star", at: ["landung", 60], d: -4.4, every: 4, rad: 1.7 }, { k: "stomp", look: "star", at: ["landung", 60], d: 4.4, every: 4, off: 0.5, rad: 1.7 }, { k: "cross", look: "spirit", at: ["ende", 80], w: 7, every: 6, rad: 1.7, soft: true }],
      ways: [{ from: ["krone", 20, -6], to: ["krone", -20, -6], arc: -17, w: 3.8, edge: "oo", surf: "metal", deck: 1, tag: "beam" }]
    }
  };
  // Cups: four tracks each. "mix" draws four at random
  const CUPS = {
    cup: { name: "Klassik-Pokal", list: ["sonne", "rummel", "frost", "stern"] },
    cup2: { name: "Wilder Pokal", list: ["dschungel", "spuk", "werk", "pixel"] },
    cup3: { name: "Sagen-Pokal", list: ["neon", "wolken", "tempel", "vulkan"] },
    cup4: { name: "Turbo-Pokal", list: ["retro", "lawine", "hyper", "sturm"] },
    cup5: { name: "Abenteuer-Pokal", list: ["wueste", "tiefsee", "kanone", "dino"] },
    cup6: { name: "Traum-Pokal", list: ["zimmer", "zucker", "uhr", "nordlicht"] }
  };
  return { DEFS, CUPS, LIST: Object.keys(DEFS), get: (id) => K.get(id, DEFS) };
});
