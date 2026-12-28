// The tracks as data. How a track is walked: track.js. What stands beside it: scenery.js (by theme and by the tags of the pieces).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./track.js"));
  else root.KartTracks = factory(root.KartTrack);
})(typeof self !== "undefined" ? self : this, function (K) {
  "use strict";
  const { S, C, LOOP, JUMP, GLIDE } = K;

  const DEFS = {
    // Along the beach, over an inlet, up to the lighthouse and with the glider back over the bay. The first one: wide, walls almost everywhere.
    sonne: {
      name: "Sonnenbucht", theme: "beach", w: 8, sh: 4, y: 3, start: ["go", 50],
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
      ramps: [{ at: ["zurueck", 6], d: -4.5, w: 2.6 }, { at: ["go", 66], d: 5, w: 2.4 }],
      hazards: [{ k: "cross", look: "crab", at: ["landung", 16], w: 7, every: 6, rad: 1.5 }, { k: "cross", look: "crab", at: ["bogen", 34], w: 6, every: 5, off: 0.4, rad: 1.5 }, { k: "cross", look: "crab", at: ["kisten1", 34], w: 6, every: 5.6, off: 0.7, rad: 1.5 }],
      ways: [{ from: ["strand", 2, 7], to: ["strand", -2, 7], arc: 17.6, w: 3.8, sh: 0.5, surf: "dirt", tag: "dune" }]
    },

    // A fair at dusk: two loops, a corkscrew, the big drop of the roller coaster.
    rummel: {
      name: "Rummelplatz", theme: "fair", w: 8, sh: 3, y: 2, start: ["go", 50],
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
      name: "Frostgipfel", theme: "snow", w: 8, sh: 4, y: 4, start: ["go", 50],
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
      ramps: [{ at: ["kisten1", 20], d: 5, w: 2.4 }, { at: ["danach", 8], d: -4.5, w: 2.4 }],
      hazards: [{ k: "roll", look: "snow", at: ["hang1", 56], len: 90, dir: -1, d: 3, w: 2.5, weave: 1, every: 7, rad: 1.8 }, { k: "roll", look: "snow", at: ["hang1", 56], len: 90, dir: -1, d: -3.5, w: 2, weave: 1.5, every: 7, off: 0.55, rad: 1.8 },
        { k: "cross", look: "penguin", at: ["see", 34], w: 9, every: 6, rad: 1.4 }, { k: "cross", look: "penguin", at: ["see", 62], w: 9, every: 7, off: 0.3, rad: 1.4 }, { k: "cross", look: "penguin", at: ["see", 90], w: 9, every: 5.5, off: 0.6, rad: 1.4 }, { k: "stomp", look: "icicle", at: ["hoehle", 22], d: -3.5, every: 4.4, rad: 1.6 }, { k: "stomp", look: "icicle", at: ["hoehle", 34], d: 3.5, every: 4.4, off: 0.5, rad: 1.6 }],
      ways: [{ from: ["kehre1", 6, -7], to: ["kehre1", -6, -7], arc: -20, w: 4, sh: 0.5, surf: "dirt", tag: "deep" }]
    },

    // A ribbon of light between the planets: a loop, a wall to drive on, a spiral, a twist, and no walls where it hurts.
    stern: {
      name: "Sternenstraße", theme: "space", w: 8, sh: 0, y: 40, start: ["go", 50], surf: "metal",
      path: [
        S(84, { id: "go", tag: "start", deck: 1 }),
        C(190, 35, { id: "kurve1" }),
        S(37, { id: "schwung" }),
        LOOP(16, 21, { id: "loop", w: 7 }),
        S(36, { id: "nachloop", w: 8, edge: "oo", y: 37 }),
        C(25, 61, { id: "offen", y: 28 }),
        S(26, { id: "hinein", edge: "ww", roll: 70, y: 25 }),
        C(110, 38, { id: "wand" }),
        S(28, { id: "heraus", roll: 0 }),
        JUMP(28, { id: "luecke", dy: -2, y: 25 }),
        S("free", { id: "insel" }),
        C(-230, 36, { id: "spirale", y: 62 }),
        S(84, { id: "dreh", roll: 360, y: 64 }),
        S(28, { id: "rampe", w: 9 }),
        GLIDE(150, { id: "flug", dy: -28, y: 38, w: 12 }),
        S(46, { id: "landung", w: 9 }),
        C(185, 29, { id: "kurve5", w: 8, edge: "oo" }),
        S("free", { id: "zurueck", edge: "ww" }),
        C(80, 60, { id: "bogen", y: 40 })
      ],
      boxes: [{ at: ["schwung", 6] }, { at: ["insel", 12] }, { at: ["rampe", 3] }, { at: ["zurueck", 20] }],
      coins: [{ at: ["kurve1", 20], n: 6, d: 5 }, { at: ["loop", 14], n: 6, gap: 13 }, { at: ["wand", 10], n: 6, gap: 9, d: [-4, 4] }, { at: ["dreh", 10], n: 6, gap: 12 }, { at: ["flug", 30], n: 9, h: 1.5, gap: 6, d: [-7, 7] }, { at: ["kurve5", 14], n: 6, d: 4 }],
      pads: [{ at: ["schwung", -10], w: 3 }, { at: ["heraus", -26], w: 3 }, { at: ["rampe", -22], w: 3 }, { at: ["zurueck", 50], d: -4 }, { at: ["zurueck", 66], d: 4 }],
      ramps: [{ at: ["insel", 40], d: 0, w: 3 }],
      hazards: [{ k: "cross", look: "ufo", at: ["insel", 62], w: 6, every: 5, rad: 1.7, soft: true }, { k: "roll", look: "rock", at: ["bogen", 74], len: 90, dir: -1, d: 2, w: 4, weave: 1.5, every: 8, rad: 1.8 }, { k: "stomp", look: "star", at: ["go", 74], d: -4, every: 4, rad: 1.7 }, { k: "stomp", look: "star", at: ["go", 74], d: 4, every: 4, off: 0.5, rad: 1.7 }],
      ways: [{ from: ["spirale", 6, -4], to: ["spirale", -6, -4], arc: -14.5, w: 3.3, edge: "oo", surf: "metal", deck: 1, tag: "beam" }]
    }
  };
  return { DEFS, LIST: Object.keys(DEFS), get: (id) => K.get(id, DEFS) };
});
