// Minigolf: the mill valley, a site with 18 drawn holes. Only data; free.js turns a hole into floors, walls and machines, valley.js draws it.
// Every hole is written from its tee: the tee is (0, 0), north is -z, x to the right. place: [x, z, turn] puts it into the valley.
// name, par, tee: [x, z, look (turns)], cup: [x, z, floor], floors: see floor() in free.js. Beams come by themselves along every free edge (free.js, fences), unless a hole
// has its own walls; gaps: [[x, z, width]] leaves some out. wedges: { on, pts: [a, b], back: corner } cushions · stones: millstones · pins: { on, r, at: [...] } posts ·
// movers: { k: slide | spin | pend | press | mill, on, at, dir, f (turns a second), ph, … } · belts: { on, from, to, w, v } · discs: { on, at, r, w } ·
// drains: { on, at, r, out, to, dir, v, more } · lifts: scoop wheels · ponds: outlines, who falls in there is out · rails: low boards along something ·
// cut: { aim, floors, near } the short cut, for test/risk.js · deco: what stands around it (valley.js)
// How they are designed: docs/notes/minigolf.md.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfSite = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const SITE = {
    id: "muehltal", ground: -0.12,
    stream: { w: 1.7, pts: [[-5.4, -40], [-4.6, -26], [-4.1, -14], [-4.1, -3], [-3.4, 4], [0.5, 9.5], [4, 15], [5, 30]] },
    wide: 46, piles: [[-9.7, 1.2, 0.05], [-2.6, -14.6, 0.2]], bridges: [[-4.3, -16.6], [4.55, 23]],
    // from every cup to the next tee
    paths: [[[-13, -12.5], [-11, -14], [-9, -14.5], [-7, -14.5], [-6.5, -16.5], [-6.5, -18.5], [-6.5, -20.5], [-6.5, -22.5], [-6.5, -24.5], [-6.5, -26.5], [-7, -28.5], [-7, -30.5], [-7, -32.5], [-7, -34.5], [-7, -36.5], [-7.5, -38.5], [-7.5, -40.5], [-5.5, -42], [-4, -40.5], [-3.5, -38.5], [-3, -36.5], [-3, -34.5], [-3, -32.5], [-3, -30.5], [-2.5, -28.5], [-2.5, -26.5], [-2.5, -24.5], [-2.5, -22.5], [-1.5, -21]], [[12.5, -15], [14.5, -16.5], [16.5, -18.5]], [[23.5, -13.5], [25.5, -13.5], [27.5, -13.5], [29.5, -13.5], [31.5, -13.5], [33.5, -13.5], [34.5, -12], [34.5, -10], [34.5, -8], [34.5, -6], [34.5, -4], [34, -2], [32.5, -0.5], [31, -0.5]], [[24.5, -4], [22.5, -2], [22, 0], [22, 2], [21.5, 4], [19.5, 4], [17.5, 4], [15.5, 4], [13.5, 3.5], [12.5, 1.5]], [[14, 4], [12, 4], [10, 4], [8, 4], [6, 4], [5, 6], [5, 8], [6.5, 9.5], [8.5, 9.5], [10.5, 11.5], [12.5, 13.5], [14.5, 15.5], [16.5, 15.5], [17, 15.5]], [[6, 9.5], [7.5, 11.5], [8, 13.5], [8.5, 14.5]], [[26, 17.5], [28, 17], [30, 15.5], [32, 15.5]], [[22.5, 21], [22.5, 23], [22.5, 25], [22.5, 27], [22.5, 29], [24, 30], [26, 30], [28, 30], [30, 31], [32, 31], [34, 31], [36, 29], [36, 27], [36, 25], [36, 23], [35.5, 21], [35.5, 19], [34.5, 17], [33.5, 15.5], [31.5, 14], [29.5, 12], [27.5, 10], [25.5, 8], [23.5, 6], [21.5, 4]], [[6, 4], [4, 2.5], [2, 2.5], [0, 2.5]], [[8.5, -7.5], [9, -9.5], [10, -11.5], [12, -12], [12.5, -14], [13, -15]], [[14, -16], [14, -18], [14, -20], [13.5, -22], [11.5, -24], [9.5, -25], [7.5, -25], [5.5, -25], [3.5, -25], [1.5, -25.5], [-0.5, -26.5], [-2.5, -28.5]], [[-7, -29.5], [-9, -27.5]], [[-19.5, -14], [-20.5, -12]], [[-23.5, -2], [-25.5, -2], [-27.5, -2.5], [-29.5, -4.5], [-31.5, -4.5], [-32.5, -3.5]], [[-21.5, 7], [-20, 8.5], [-20.5, 10.5], [-22, 12.5], [-23, 13.5]], [[-4, 26], [-2.5, 24], [-0.5, 23.5], [0, 23.5]], [[-11, 34], [-11.5, 36], [-11.5, 38], [-11, 40], [-9, 40], [-7, 40], [-5, 40], [-3, 40], [-1, 40], [1, 40], [3, 40], [5, 40], [7, 40], [9, 40], [11, 40], [13, 40], [15, 40], [17, 40], [19, 38], [21, 36], [23, 34], [25, 32], [27, 30]], [[8, 14], [7, 16], [7, 18], [7, 20], [7, 22], [7, 24], [7, 26], [7.5, 28]], [[5, 32.5], [3.5, 30.5], [2.5, 28.5], [2.5, 26.5], [2.5, 24.5], [1, 23.5], [0, 23.5]], [[-2, 23.5], [-4, 23.5], [-6, 23.5], [-8, 21.5], [-10, 21], [-12, 21], [-14, 21], [-16, 21], [-17, 20.5]]],
    holes: [
      { // one bank around the corner: the wedge fills only half of it, so one has to aim at it
        name: "Der Mühlstein", par: 2, place: [-15.5, 1, 0], tee: [0, 0, 0], cup: [4.53, -11.95, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.75, 2.4], [1.75, 2.4], [1.75, -7.99], [7.37, -11.235], [5.62, -14.266], [-1.75, -10.01]] }],
        walls: [{ on: "a", closed: 1, pts: [[-1.75, 2.4], [1.75, 2.4], [1.75, -7.99], [7.37, -11.235], [5.62, -14.266], [-1.75, -10.01]] }],
        wedges: [{ on: "a", pts: [[-1.75, -8.11], [-0.105, -10.96]], back: [-1.75, -10.01] }],
        stones: [{ on: "a", at: [1.0, -9.35], r: 0.55 }],
        hints: [[-0.93, -9.53], [0.4, -9.9]]
      },
      { // a grassy bank instead of a cushion: it turns the ball around the corner, but whoever is too fast shoots over its top
        name: "Die Böschung", par: 2, place: [2, -21, 0.25], tee: [0, 0, 0], cup: [6.1, -8.1, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -6.4], [7.8, -6.4], [7.8, -9.6], [1.6, -9.6], [-1.6, -6.4]] },
          { id: "bank", curve: [[0, -8], [-1.35, -9.35], 0, 1.15], out: [[-1.6, -6.4], [1.6, -9.6], [0.25, -10.95], [-2.95, -7.75]] }],
        stones: [{ on: "a", at: [3.6, -7.0], r: 0.42 }],
        deco: [["hay", 3.4, -4.6, 0.15, 1.05], ["wood", 4.8, -4.6, 0.25, 1.8]],
        hints: [[-0.6, -8.6]]
      },
      { // from the high deck through a banked slide down to the green, which lies beside the tee again
        name: "Die Wasserrutsche", par: 2, place: [19, -21, 0.125], tee: [0, 0, 0], cup: [6.55, 2.7, "green"],
        floors: [{ id: "deck", y: 1.5, out: [[-1.6, 2.2], [1.6, 2.2], [1.6, -2], [1.15, -3], [-1.15, -3], [-1.6, -2]] },
          { id: "slide", look: "water", arc: { c: [2.7, -3], r: 2.7, w: 2.3, from: 0.75, sweep: 0.5, y: [1.5, 0], side: 0.5 } },
          { id: "green", y: 0, out: [[4.25, -3], [6.55, -3], [7.6, -1.4], [7.6, 4], [4.0, 4], [4.0, -1.8]], mounds: [[5.2, 0.6, 1.1, 0.16]] }],
        hints: [[0, -3]]
      },
      { // through the sliding door into the barn, around its corner and out again into the yard
        name: "Das Scheunentor", par: 3, place: [31, -4, 0], tee: [0, 0, 0], cup: [-6.4, -2.1, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -3.4], [2.4, -3.4], [2.4, -8.6], [-7.9, -8.6], [-7.9, -0.8], [-4.7, -0.8], [-4.7, -3.4], [-1.6, -3.4]] }],
        wedges: [{ on: "a", pts: [[2.4, -5.7], [-0.5, -8.6]], back: [2.4, -8.6] }, { on: "a", pts: [[-7.9, -6.8], [-6.1, -8.6]], back: [-7.9, -8.6] }],
        movers: [{ k: "slide", on: "a", at: [0, -3.55], dir: 0, amp: 0.85, hx: 0.72, f: 0.16, look: "door" }],
        deco: [["barn", -1.15, -6, 0, 7.1, 5.2]],
        hints: [[0.9, -7.1], [-7.0, -7.7]]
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
      { // nine pins in front of the cup, and the alley lies around the corner
        name: "Die Kegelbahn", par: 2, place: [17, 12, 0], tee: [0, 0, 0], cup: [-9.3, -5.2, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.2], [1.6, 2.2], [1.6, -6.8], [-10.4, -6.8], [-10.9, -6.3], [-10.9, -4.1], [-10.4, -3.6], [-1.6, -3.6]] }],
        wedges: [{ on: "a", pts: [[1.6, -4.4], [-0.8, -6.8]], back: [1.6, -6.8] }],
        pins: [{ on: "a", r: 0.13, look: "pin", at: [[-5.9, -5.2], [-6.5, -4.8], [-6.5, -5.6], [-7.1, -4.4], [-7.1, -5.2], [-7.1, -6.0], [-7.7, -4.8], [-7.7, -5.6], [-8.3, -5.2]] }],
        deco: [["lamp", -4.6, -2.7], ["lamp", -8.6, -2.7], ["hay", -2.9, -2.2, 0.1, 1]],
        hints: [[0.45, -5.55]]
      },
      { // the lane bends along the bank of the stream and leans outward: aim at the inner side, the last part of the edge has no beam
        name: "Die schiefe Kurve", par: 2, place: [11, 17, 0.375], tee: [0, 0, 0], cup: [-10.7, -9.0, "end"],
        floors: [{ id: "a", y: 0.6, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -2.6], [-1.6, -2.6]] },
          { id: "bend", arc: { c: [-5, -2.6], r: 5, w: 3.2, from: 0.25, sweep: -0.3, y: [0.6, 0.35], tilt: -0.75 } },
          { id: "end", y: 0.35, out: [[-6.0509, -5.8345], [-7.0397, -8.8776], [-11.2, -10.2], [-13, -8.6], [-12.6, -6], [-9.5, -4.72]] }],
        gaps: [[-1.4, -8.1, 2.6]],
        ponds: [[[-3.1, -9.9], [-0.9, -8.75], [0.8, -7.4], [2.4, -5.2], [4, -6.4], [1.8, -9.4], [-1.9, -11.9]]],
        deco: [["hay", -4.6, -3.2, 0.2, 1.05], ["hay", -5.4, -2.6, 0.6, 1]],
        hints: [[-0.9, -4.6], [-5.5, -7.2]]
      },
      { // up a ramp into a big funnel; whatever goes around in it falls through and comes out of a pipe on the lower green
        name: "Der Trichter", par: 3, place: [32, 19, 0.5], tee: [0, 0, 0], cup: [8.0, -2.7, "low"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -2.4], [-1.6, -2.4]] },
          { id: "up", ramp: [[0, -2.4], [0, -5], 0, 1.1], out: [[-1.6, -2.4], [1.6, -2.4], [1.6, -5], [-1.6, -5]] },
          { id: "bowl", y: 1.1, out: [[-1.6, -5], [1.6, -5], [3.1, -6.5], [3.1, -9.3], [1.5, -10.9], [-1.5, -10.9], [-3.1, -9.3], [-3.1, -6.5]], mounds: [[0, -7.9, 2.95, -0.55]] },
          { id: "low", y: 0, out: [[4.1, -10.2], [8.6, -10.2], [8.6, -7.6], [8.9, -7], [8.9, -1.6], [5.4, -1.6], [5.4, -6.4], [4.1, -7]], mounds: [[6.4, -4.6, 0.95, 0.2]] }],
        drains: [{ on: "bowl", at: [0, -7.9], r: 0.34, out: "low", to: [4.55, -8.6], dir: 0.25, v: 1.4, more: 1 }],
        wedges: [{ on: "low", pts: [[6.6, -10.0], [8.4, -8.2]], back: [8.6, -10.2] }],
        hints: [[0, -7.9]]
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
      },
      { // three terraces, down in a zigzag. Beside the tee the edge of the upper one is open: over the ditch to the middle one, if the ball is fast enough
        name: "Die Terrassen", par: 3, place: [-9, -24, 0.5], tee: [0, 0, 0], cup: [10.4, -7.6, "c"],
        floors: [{ id: "a", y: 1.2, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -5.2], [1.9, -5.2], [1.9, -8.4], [-1.6, -8.4]] },
          { id: "r1", ramp: [[1.9, -6.8], [4.1, -6.8], 1.2, 0.6], out: [[1.9, -5.2], [4.1, -5.2], [4.1, -8.4], [1.9, -8.4]] },
          { id: "b", y: 0.6, out: [[4.1, -5.2], [4.1, 3], [7.3, 3], [7.3, -8.4], [4.1, -8.4]] },
          { id: "c", y: 0, out: [[8.7, -0.6], [8.7, -9], [11.9, -9], [11.9, 3], [8.7, 3]] },
          { id: "r2", ramp: [[7.3, 1.2], [8.7, 1.2], 0.6, 0], out: [[7.3, -0.6], [8.7, -0.6], [8.7, 3], [7.3, 3]] }],
        wedges: [{ on: "a", pts: [[-1.6, -6.6], [0.2, -8.4]], back: [-1.6, -8.4] }, { on: "b", pts: [[5.5, -8.4], [7.3, -6.6]], back: [7.3, -8.4] }],
        gaps: [[1.6, 0.75, 0.61], [4.1, 1.92, 0.85]],
        ponds: [[[2.0, -4.8], [3.7, -4.8], [3.7, 2.8], [2.0, 2.8]]],
        cut: { aim: [1.6, 0.75], floors: [], near: 14 }, hints: [[-0.7, -7.5], [6.4, -7.5], [5.7, 1.2]]
      },
      { // a great millstone turns in the middle of the place and carries every ball around with it; the way out is on the left
        name: "Der Mahlgang", par: 3, place: [-24, -12, 0.75], tee: [0, 0, 0], cup: [-7.6, 0.4, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -3.2], [3.2, -4.8], [3.2, -8], [1.6, -9.6], [-1.6, -9.6], [-3.6, -7.6], [-9.2, -2], [-9.2, 1.9], [-6, 1.9], [-6, -0.68], [-2.54, -4.14], [-1.6, -3.2]] }],
        discs: [{ on: "a", at: [0, -6.4], r: 2.15, w: -0.22 }],
        stones: [{ on: "a", at: [0, -6.4], r: 0.5 }],
        deco: [["sacks", -3.2, -1.2, 0.2], ["sacks", 4, -4, 0.5]],
        hints: [[1.4, -5.4], [-3, -6], [-7.6, -2]]
      },
      { // a double bend around the stacked wood. A hollow trunk lies in the bushes beside the tee: it goes straight through, but only a fast ball gets out at the other end
        name: "Der hohle Stamm", par: 3, place: [-30, -1, 0.375], tee: [0, 0, 0], cup: [2.2, -11.5, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -3.4], [7.9, -3.4], [7.9, -13.1], [0.6, -13.1], [0.6, -9.9], [4.7, -9.9], [4.7, -6.6], [-1.6, -6.6]] },
          { id: "trunk", ramp: [[1.576, -1.182], [4.64, -3.48], 0, 0.24], wood: 0.38, look: "trunk", out: [[1.69, -1.03], [1.462, -1.334], [4.526, -3.632], [4.754, -3.328]] }],
        gaps: [[1.6, -1.2, 0.95], [4.533, -3.4, 1.05]],
        rails: [{ on: "trunk", kind: "trunk", pts: [[1.69, -1.03], [4.674, -3.268]] }, { on: "trunk", kind: "trunk", pts: [[1.462, -1.334], [4.446, -3.572]] }],
        cut: { aim: [1.6, -1.2], floors: ["trunk"], near: 11 },
        wedges: [{ on: "a", pts: [[-1.6, -4.7], [0.3, -6.6]], back: [-1.6, -6.6] }, { on: "a", pts: [[6.1, -3.4], [7.9, -5.2]], back: [7.9, -3.4] }, { on: "a", pts: [[7.9, -11.3], [6.1, -13.1]], back: [7.9, -13.1] }],
        deco: [["wood", 1.6, -8.25, 0.25, 3.2], ["wood", 5.2, -1.5, 0.1, 2]],
        hints: [[-0.7, -5.7], [7.1, -4.4], [7.1, -12.3]]
      },
      { // flour sacks swing across the yard, then sharply back around the point
        name: "Der Kranhof", par: 3, place: [-23, 17, 0.5], tee: [0, 0, 0], cup: [6.2, -2.2, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.7, 2.4], [1.7, 2.4], [1.7, -6.2], [2.5, -6.6], [4.9, -0.9], [7.85, -2.15], [3.7, -11.9], [-1.7, -11.9]] }],
        wedges: [{ on: "a", pts: [[-1.7, -9.9], [0.3, -11.9]], back: [-1.7, -11.9] }],
        movers: [{ k: "pend", on: "a", at: [0, -3.4], dir: 0, amp: 1.25, f: 0.3, look: "sack" }, { k: "pend", on: "a", at: [0, -6.2], dir: 0, amp: 1.25, f: 0.3, ph: 0.5, look: "sack" }],
        deco: [["crane", -3.2, -8.6, 0.3], ["sacks", 3.3, 0.2, 0.1], ["sacks", 2.9, -0.7, 0.6]],
        hints: [[-0.5, -10.7], [3.0, -9.6]]
      },
      { // the sack elevator: the left belt pulls the ball up, the right one brings it back down
        name: "Das Mehlband", par: 3, place: [-34, 22, 0.875], tee: [0, 0, 0], cup: [6.5, -2.7, "end"],
        floors: [{ id: "a", y: 0, out: [[-1.8, 2.4], [1.8, 2.4], [1.8, -3], [-1.8, -3]] },
          { id: "up", ramp: [[0, -3], [0, -7.4], 0, 1.3], out: [[-1.8, -3], [1.8, -3], [1.8, -7.4], [-1.8, -7.4]] },
          { id: "top", y: 1.3, out: [[-1.8, -7.4], [1.8, -7.4], [1.8, -8.4], [-1.8, -8.4]] },
          { id: "round", arc: { c: [3.6, -8.4], r: 3.6, w: 3.6, from: 0.75, sweep: 0.5, y: [1.3, 0.9], side: 0.3 } },
          { id: "end", y: 0.9, out: [[5.4, -8.4], [9, -8.4], [9, -2.6], [7.8, -1.4], [5.4, -1.4]], mounds: [[7.1, -5.6, 1.3, 0.22]] }],
        belts: [{ on: "up", from: [-0.92, -3.1], to: [-0.92, -7.3], w: 1.6, v: 3.2 }, { on: "up", from: [0.92, -7.3], to: [0.92, -3.1], w: 1.6, v: 2.6 }],
        deco: [["sacks", 3.2, -4.4, 0.1], ["sacks", 3.8, -5.6, 0.4], ["sacks", -2.9, -1.4, 0.2]],
        hints: [[-0.92, -5], [-0.9, -8]]
      },
      { // two lock gates that open by turns; between them the ball waits in the basin
        name: "Die Schleuse", par: 4, place: [-22, 34, 0.125], tee: [0, 0, 0], cup: [6.7, -15.9, "a"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -3.6], [3.4, -5.4], [3.4, -10.6], [5.2, -12.4], [8.3, -12.4], [8.3, -17.4], [0.2, -17.4], [0.2, -10.6], [-1.6, -8.8]] }],
        movers: [{ k: "press", on: "a", at: [0, -3.7], dir: 0, hx: 0.75, f: 0.14, look: "gate" }, { k: "press", on: "a", at: [1.8, -10.7], dir: 0, hx: 0.75, f: 0.14, ph: 0.5, look: "gate" }],
        rails: [{ on: "a", kind: "log", pts: [[-1.75, -3.7], [-0.95, -3.7]] }, { on: "a", kind: "log", pts: [[0.95, -3.7], [1.75, -3.7]] }, { on: "a", kind: "log", pts: [[0.05, -10.7], [0.85, -10.7]] }, { on: "a", kind: "log", pts: [[2.75, -10.7], [3.6, -10.7]] }],
        wedges: [{ on: "a", pts: [[0.2, -15.4], [2.2, -17.4]], back: [0.2, -17.4] }],
        hints: [[0, -3.7], [1.8, -10.7], [1.1, -16.5]]
      },
      { // up the hill and through the door of the windmill between two sails, then down to the right
        name: "Die Windmühle", par: 3, place: [0, 27, 0.5], tee: [0, 0, 0], cup: [9.5, -7.8, "low"],
        floors: [{ id: "a", y: 0, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -1.6], [-1.6, -1.6]] },
          { id: "up", ramp: [[0, -1.6], [0, -4.2], 0, 0.8], out: [[-1.6, -1.6], [1.6, -1.6], [1.6, -4.2], [-1.6, -4.2]] },
          { id: "hill", y: 0.8, out: [[-1.6, -4.2], [1.6, -4.2], [1.6, -8.2], [3, -8.2], [3, -11.4], [-1.6, -11.4]] },
          { id: "down", ramp: [[3, -9.8], [6, -9.8], 0.8, 0], out: [[3, -8.2], [6, -8.2], [6, -11.4], [3, -11.4]] },
          { id: "low", y: 0, out: [[6, -8.2], [6, -6], [8.6, -6], [10.6, -8], [10.6, -12.2], [6.8, -12.2], [6, -11.4]], mounds: [[7.8, -9.4, 1.1, 0.18]] }],
        movers: [{ k: "mill", on: "hill", at: [0, -6.1], dir: 0, w: 3.2, f: 0.07, look: "mill" }],
        wedges: [{ on: "hill", pts: [[-1.6, -9.5], [0.3, -11.4]], back: [-1.6, -11.4] }],
        deco: [["hay", 3.2, -6.2, 0.1, 1], ["hay", 3.9, -5.8, 0.3, 1.1], ["sacks", -2.6, -5, 0.2]],
        hints: [[0, -6.1], [-0.7, -10.5]]
      },
      { // the ramp winds up around the granary to the loading deck beside the tee. On the inner side, where the way is shortest, the grain hatch stands
        // open: whoever cuts the corner too closely falls through the granary and comes out of the chute at the foot of the ramp again
        name: "Der Kornspeicher", par: 4, place: [11, 28, 0.25], tee: [0, 0, 0], cup: [4.5, 4.1, "deck"],
        floors: [{ id: "a", y: 0, out: [[-1.4, 2.4], [1.4, 2.4], [1.4, -4], [-1.4, -4]] },
          { id: "n", arc: { c: [4.2, -4], r: 4.2, w: 2.8, from: 0.75, sweep: 0.375, y: [0, 0.45], side: 0.12 } },
          { id: "s", arc: { c: [4.2, -4], r: 4.2, w: 2.8, from: 1.125, sweep: 0.375, y: [0.45, 0.8], side: 0.12 } },
          { id: "deck", y: 0.8, out: [[4.2, -1.2], [3.6, -1.2], [3.6, 4.8], [6.8, 4.8], [6.8, 2.2], [5.6, 1.9], [4.2, 1.6]] }],
        drains: [{ on: "s", at: [7.4, -2.9], r: 0.3, out: "n", to: [2.35, -6.35], dir: 0.875, v: 1.4, more: 0.1, T: 1.1 }],
        deco: [["silo", 4.2, -4, 0.5, 1.75, 3.1], ["sacks", 2.5, 1.4, 0.1]],
        hints: [[1, -7.2], [7.4, -7.2], [8.75, -3.2], [4.4, 0.4]]
      },
      { // the long way home in a double bend: down from the hill, around the pond, over the hump, past the last sack and up to the mill.
        name: "Der Heimweg", par: 4, place: [-16.9, 16.9, 0], tee: [0, 0, 0], cup: [10.5, -19.2, "door"],
        floors: [{ id: "a", y: 1, out: [[-1.6, 2.4], [1.6, 2.4], [1.6, -2.6], [-1.6, -2.6]] },
          { id: "r", ramp: [[0, -2.6], [0, -5.6], 1, 0], out: [[-1.6, -2.6], [1.6, -2.6], [1.6, -7.5], [-1.6, -7.5]] },
          { id: "n", arc: { c: [2.6, -7.5], r: 2.6, w: 3.2, from: 0.75, sweep: 0.5, y: [0, 0], side: 0.35 } },
          { id: "b", y: 0, out: [[3.6, -7.5], [6.8, -7.5], [6.8, -1], [3.6, -1]] },
          { id: "s", arc: { c: [7.6, -1], r: 2.4, w: 3.2, from: 0.75, sweep: -0.5, y: [0, 0], side: 0.35 } },
          { id: "c", y: 0, out: [[8.4, -1], [11.6, -1], [11.6, -15.6], [8.4, -15.6]], mounds: [[10, -5, 1.5, 0.3]] },
          { id: "up", ramp: [[10, -15.6], [10, -17.4], 0, 0.4], out: [[8.4, -15.6], [11.6, -15.6], [11.6, -17.4], [8.4, -17.4]] },
          { id: "door", y: 0.4, out: [[8.4, -17.4], [11.6, -17.4], [11.6, -20.4], [8.4, -20.4]] }],
        movers: [{ k: "pend", on: "c", at: [10, -10.6], dir: 0, amp: 1.15, f: 0.28, look: "sack" }],
        ponds: [[[1.95, -5.4], [3.25, -5.4], [3.25, 1.6], [1.95, 1.6]]],
        deco: [["lamp", 7.6, -13.6], ["lamp", 7.6, -8.2], ["lamp", 7.7, -18.4]],
        hints: [[5.2, -3.5], [10, -8], [10, -14]]
      }
    ]
  };
  return SITE;
});
