// One race: how karts drive, drift, jump and glide, what lies on the road, the items and the computer drivers. No DOM, runs in the browser and on the server.
//
// Who works out what: a kart with `own` is driven here (alone against the computer: all of them; online: mine in my browser, the computers' on the server).
// Every other kart is only shown: it rolls on from the last thing we heard (read, coast). `auth` is the one place that decides about items and hits
// (the server, or the browser when playing alone). Without it a kart that touches something asks (R.ask).
//
// Units: a kart is about 2 long, speeds in units per second. r, s, d, h: ribbon, along, across, above (track.js). Turning right is +.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./track.js"), require("./tracks.js"));
  else root.KartRace = factory(root.KartTrack, root.KartTracks);
})(typeof self !== "undefined" ? self : this, function (K, Tr) {
  "use strict";
  const { clamp } = K, DT = 1 / 60, G = 19.5, sq = Math.sqrt;
  // a drift: how much it bends by itself (about as much as most roads do), what steering into it adds, what steering against it takes away; TIGHT: how fast it gets tighter
  const DK = 0.021, DI = 0.037, DO = 0.012, TIGHT = 2.6, bend = (k) => { const u = k.steer * k.drift; return k.drift * (DK + (u > 0 ? DI : DO) * u); };
  const SPEED = { 1: 24, 2: 29, 3: 35, 4: 35 };                           // top speed by class (4: the mirror class, only the picture is turned round)
  const KARTS = {                                                         // top speed, pull, turning, weight
    flitzer: { name: "Flitzer", top: 1, acc: 1, turn: 1, kg: 1 },
    brummer: { name: "Brummer", top: 1.025, acc: 0.82, turn: 0.94, kg: 1.5 },
    floh: { name: "Floh", top: 0.98, acc: 1.25, turn: 1.07, kg: 0.7 },
    pfeil: { name: "Pfeil", top: 1.035, acc: 0.74, turn: 0.97, kg: 0.85 },
    kugel: { name: "Kugel", top: 0.99, acc: 1.12, turn: 1.04, kg: 1.05 },
    stampfer: { name: "Stampfer", top: 1.005, acc: 0.95, turn: 0.98, kg: 1.9, off: 0.74 } // big wheels: loses less beside the road
  };
  // name, and how likely by place: first, front, middle, back, last
  const ITEMS = {
    banane: ["Banane", 30, 18, 7, 0, 0], blase: ["Seifenblase", 26, 13, 6, 0, 0], flummi: ["Flummi", 28, 24, 16, 5, 0], hummel: ["Hummel", 0, 20, 19, 10, 3],
    chili: ["Chili", 9, 17, 23, 18, 8], chili3: ["Drei Chilis", 0, 2, 12, 23, 22], torte: ["Sahnetorte", 0, 6, 8, 6, 3], disco: ["Discokugel", 0, 0, 3, 12, 20],
    rakete: ["Rakete", 0, 0, 0, 9, 22], schrumpf: ["Schrumpfstrahl", 0, 0, 2, 6, 10], wolke: ["Gewitterwolke", 0, 0, 4, 9, 8],
    honig: ["Honigtopf", 14, 14, 8, 2, 0], bumerang: ["Bumerang", 5, 16, 16, 8, 2], hupe: ["Hupe", 11, 10, 6, 3, 0], geist: ["Gespenst", 0, 7, 12, 8, 2],
    // only for two in a kart (never in a box otherwise): see DUO
    salve: ["Schneebälle", 0, 0, 0, 0, 0], haken: ["Enterhaken", 0, 0, 0, 0, 0], netz: ["Fangnetz", 0, 0, 0, 0, 0], feuer: ["Feuerwerk", 0, 0, 0, 0, 0], farbe: ["Farbbombe", 0, 0, 0, 0, 0], schirm: ["Regenschirm", 0, 0, 0, 0, 0],
    magnet: ["Magnet", 0, 0, 0, 0, 0], sprung: ["Sprungfeder", 0, 0, 0, 0, 0], eis: ["Eisstrahl", 0, 0, 0, 0, 0], zwilling: ["Zwillingsbienen", 0, 0, 0, 0, 0], herz: ["Doppelherz", 0, 0, 0, 0, 0]
  };
  // two in a kart: how likely by place (first, front, middle, back, last). More to throw, less that one only waits for
  const DUO = {
    salve: [22, 22, 20, 12, 6], haken: [0, 14, 18, 16, 12], netz: [16, 14, 12, 6, 2], feuer: [6, 14, 16, 14, 8], farbe: [10, 12, 10, 6, 2], schirm: [20, 10, 6, 2, 0], magnet: [10, 8, 6, 4, 2], sprung: [6, 8, 8, 8, 4], eis: [4, 8, 10, 8, 4], zwilling: [0, 4, 8, 12, 12], herz: [0, 4, 10, 16, 22],
    banane: [16, 8, 4, 0, 0], honig: [10, 6, 3, 0, 0], flummi: [12, 12, 8, 3, 0], chili: [4, 8, 10, 8, 4], blase: [10, 5, 2, 0, 0], rakete: [0, 0, 0, 4, 14], disco: [0, 0, 2, 6, 10], wolke: [0, 0, 2, 5, 6]
  };
  const COUNT = { chili3: 3, salve: 5 };
  const CODE = Object.keys(ITEMS), RARE = { schrumpf: 1, wolke: 1, rakete: 1 };
  const STAGE = [0, 0.85, 1.9, 3.1], TURBO = [0, 0.7, 1.2, 1.9];          // drifting: seconds to blue, orange, pink, and how long the turbo then pushes
  const NET = new Set(["box", "item", "use", "drop", "shot", "gone", "hit", "block", "fin", "zap", "pie", "strike", "close", "steal", "act", "fx", "parry", "blast", "swing"]); // what the server tells everybody
  const SKILL = { 1: { v: 0.875, band: 0.08, drift: 0.35, stage: 1, wob: 2.6, wait: 4 }, 2: { v: 0.945, band: 0.06, drift: 0.8, stage: 2, wob: 1.5, wait: 2.4 }, 3: { v: 0.995, band: 0.035, drift: 1, stage: 3, wob: 0.6, wait: 1.2 } };
  // What hits: half length along the road, half width across, height, 1 = a box (else round). A little less than one sees (test/shapes.js measures the models)
  const HULL = {
    crab: [0.95, 1.25, 1.45], hammer: [1.3, 1.05, 12], bumper: [0.95, 1.15, 2.85], snow: [1.65, 1.6, 3], penguin: [0.75, 0.6, 1.6], icicle: [0.8, 0.8, 4.95], ufo: [1.65, 1.65, 2.15],
    rock: [1.6, 1.45, 3], star: [0.7, 1.3, 3.9], elephant: [1, 1.75, 3.05], log: [1.3, 2.65, 2.35, 1], coconut: [1.2, 1.2, 2.55], slime: [1.35, 1.45, 2.9], ghost: [1.15, 1.1, 2.7],
    axe: [0.25, 1.4, 12], press: [2.05, 2.85, 5.1, 1], laser: [0.35, 4.55, 2.6, 1], robot: [1.4, 1, 3.3], invader: [0.45, 1.6, 2.5, 1], cube: [1.75, 1.7, 3.25, 1], cherry: [1.1, 1.65, 1.8],
    hover: [2.15, 1.1, 1.9, 1], "cross hover": [1.1, 2.1, 1.9, 1], sheep: [1.15, 1.35, 2.75], candy: [1.45, 2.35, 2.7, 1], daruma: [1.6, 1.6, 3], bell: [1.55, 1.25, 12], drum: [0.95, 1.4, 2.65],
    lavabomb: [1.4, 1.4, 2.85], flame: [1.65, 1.65, 4.25], lavaball: [1.65, 1.6, 3.1], retrocar: [2.15, 1.1, 1.3, 1], skier: [0.8, 0.5, 2.2], drone: [1.4, 1.3, 1.8], wave: [3.85, 1.65, 2.9, 1],
    tornado: [1.2, 1.2, 5.1], train: [1.45, 10.7, 4.85, 1], tumble: [1.05, 1, 2.9], scorpion: [1.45, 1.6, 2.5], sandjet: [1.7, 1.7, 3.1], jelly: [0.85, 0.85, 3.25], puffer: [1.6, 1.65, 3.1],
    anchor: [0.35, 1.25, 12], bubbles: [1.8, 1.8, 3.1], barrel: [1.3, 1.45, 2.35, 1], cannonball: [1.2, 1.2, 2.7], foot: [2.25, 2.05, 5.1], paw: [2.15, 1.65, 5.1], raptor: [0.6, 1.05, 3.1], egg: [1.3, 1.45, 2.3],
    geyser: [2.25, 2, 3.1], top: [1.3, 1.15, 2.95], windup: [1.35, 0.65, 3.45], marble: [1.5, 1.5, 2.75], brick: [1.85, 1.75, 2.4, 1], gummy: [0.8, 0.65, 3.6], doughnut: [1.65, 0.55, 3],
    choco: [1.4, 1.3, 3.1], lolly: [0.4, 1.55, 5.1], pendulum: [0.35, 1.15, 12], gear: [1.7, 0.55, 3.15], striker: [1.9, 1.9, 5.1], comet: [1.6, 1.6, 3.25], spirit: [1.6, 1.45, 2.4],
    bolt: [1.6, 1.6, 6], firebar: [4.6, 0.45, 1.1], canebar: [4.6, 0.35, 1], lightbar: [4.6, 0.3, 1], clockbar: [4.6, 0.4, 1], logbar: [4.6, 0.45, 1.1], bonebar: [4.6, 0.35, 1], icebar: [4.6, 0.4, 1.1], steelbar: [4.6, 0.4, 1.1]
  }, HALF = [0.95, 0.6]; // half a kart, a little less than one sees
  const hullOf = (z) => HULL[z.k + " " + z.look] || HULL[z.look];
  // the top speed on a track: some are faster than others (def.fast)
  const speedOf = (track, cls) => (SPEED[cls] || 29) * ((typeof track === "string" ? Tr.DEFS[track] : track.def).fast || 1);
  const wrap = (v, n) => { v %= n; if (v > n / 2) v -= n; else if (v < -n / 2) v += n; return v; };

  // players: [{ kart, lv, own, bot }]; o: { track, cls, laps, items (0 off, 1 normal, 2 many), auth, seed }
  function create(players, o) {
    const T = typeof o.track === "string" ? Tr.get(o.track) : o.track, M = T.ribs[0], n = players.length;
    let seed = o.seed || 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const vc = speedOf(o.track, o.cls), q2 = (vc / 29) * (vc / 29);            // everything in the air scales with it, so a jump is as wide in every class
    const R = { T, n, t: -1e9, vc, laps: o.laps, len: T.len, auth: o.auth !== false, items: o.items === undefined ? 1 : o.items, out: [], drops: [], shots: [], nid: 1, rank: [], order: [], boxT: T.boxes.map(() => -1), coinT: T.coins.map(() => -1), closeAt: 0, over: false, ask: null, floor: null, me: -1, lastRare: {}, duo: !!o.duo, actT: [0, 1e9, 1e9] };
    const ev = (...a) => { R.out.push(a); };
    const Q = {}, A = {}, B = {};
    // disasters: two acts, each begins when the leader has done a third and two thirds of the race (auth says when). What belongs to an act has act: 1 or 2
    const on = (act) => !act || R.t >= R.actT[act], solid = (i) => M.ground[i] && !(M.brk[i] && on(M.brk[i])), shut = (r) => r > 0 && !on(T.ribs[r].way.act);
    const frame = (r, i, x, y, z, o) => { const q = T.frame(r, i, x, y, z, o); if (r === 0 && M.brk[q.c] && on(M.brk[q.c])) q.ground = 0; return q; };
    R.on = on; R.shut = shut;
    const zoneAt = (k) => { if (T.zones.length && k.r === 0) for (const z of T.zones) if (on(z.act)) { const a = wrap(k.s - z.s, T.len); if (a > 0 && a < z.l && Math.abs(k.d - z.d) < z.w) return z; } return null; };

    R.karts = players.map((p, i) => ({
      i, own: p.own !== false, bot: !!p.bot, lv: p.lv || 2, st: KARTS[p.kart] || KARTS.flitzer,
      x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 1, ux: 0, uy: 1, uz: 0, v: 0, vx: 0, vy: 0, vz: 0, r: 0, seg: 0, s: 0, d: 0, h: 0, al: 0, g: 0, prog: 0, lap: 0,
      air: false, airT: 0, glide: false, off: false, steer: 0, sl: 0, drift: 0, ch: 0, stage: 0, hop: 0, hopV: 0, hh: 0, wasDr: false, bt: 0, bk: 1, spin: 0, crush: 0, imm: 0, small: 0, star: 0, shield: 0, ghost: 0, honey: 0, gun: 0, auto: 0, coins: 0,
      item: "", cnt: 0, item2: "", cnt2: 0, aim: 0, lean: 0, parry: 0, pcool: 0, umb: 0, mag: 0, chill: 0, net: 0, drag: 0, pull: 0, pullTo: -1, slip: 0, beam: 0, leap: 0, leapt: 0, heart: 0, press: -9, gbot: true, gT: 0, roll: 0, trick: 0, tw: 0, wind: 0, resc: 0, fin: 0, place: 0, done: false, px: 0, py: 0, pz: 0, rough: false, wrong: 0, rev: 0, stall: 0, brake: false, kick: 0,
      safe: { r: 0, s: 0, t: 0, gl: false }, pie: 0, nose: 0, ringT: 0, padT: 0, line: 0, wob: rnd() * 6, useT: 0, dT: 0, way: 0, stuck: 0, es: 0, ed: 0, eh: 0, ea: 0, look: 0, tun: 0.97 + rnd() * 0.06
    }));
    // the grid: two in a row, staggered, behind the line
    const grid = o.grid || R.karts.map((_, i) => i);
    grid.forEach((ki, pos) => {
      const k = R.karts[ki]; if (!k) return;
      put(k, 0, T.start - 7 - pos * 4.6, (pos % 2 ? 1 : -1) * M.hw[0] * 0.42, 0); k.prog = -7 - pos * 4.6; k.place = pos + 1; k.safe.s = k.s;
    });
    function put(k, r, s, d, h) { const q = T.place(r, s, d, h, A); k.r = r; k.seg = q.i; k.s = r ? s : ((s % T.len) + T.len) % T.len; k.d = d; k.h = h; k.x = q.x; k.y = q.y; k.z = q.z; k.hx = q.tx; k.hy = q.ty; k.hz = q.tz; k.ux = q.ux; k.uy = q.uy; k.uz = q.uz; k.al = 0; k.air = h > 0.2; k.vx = k.vy = k.vz = 0; k.g = 0; }
    R.put = put;

    // ---------- driving ----------
    const boost = (k, t, f, why) => { if (k.bt < t) k.bt = t; k.bk = Math.max(k.bt > 0.05 ? k.bk : 1, f); if (why) ev("boost", k.i, why); };
    R.boost = boost;
    const free = (k) => k.spin <= 0 && k.crush <= 0 && k.resc <= 0;

    function drive(k, inp, dt) {
      for (const f of ["bt", "spin", "crush", "imm", "small", "star", "shield", "ghost", "honey", "pie", "kick", "tw", "stall", "chill", "net", "drag", "pull", "slip"]) if (k[f] > 0) k[f] = Math.max(0, k[f] - dt);
      if (k.bt <= 0) k.bk = 1;
      if (k.resc > 0) return rescue(k, dt);
      if (k.gun || (k.r === 0 && M.gun[k.seg] && !k.off)) return cannon(k, dt);
      if (k.auto > 0) return rocket(k, dt);
      const st = free(k) ? clamp(inp.st || 0, -1, 1) : 0, gas = !!inp.gas && k.stall <= 0, dr = !!inp.dr && free(k), press = dr && !k.wasDr, slow = k.small > 0;
      k.wasDr = !!inp.dr;
      if (press) { k.tw = 0.32; k.press = R.t; }                                             // a hop shortly before or after take-off is a trick
      { const in1 = k.drift && k.steer * k.drift >= 0 && st * k.drift > 0 ? TIGHT : 7; k.steer += clamp(st - k.steer, -(k.drift < 0 ? in1 : 7) * dt, (k.drift > 0 ? in1 : 7) * dt); }
      let q = frame(k.r, k.seg, k.x, k.y, k.z, Q); k.seg = q.i;
      const R0 = T.ribs[k.r], zone = k.air ? null : zoneAt(k), surf = k.slip > 0 && !k.air ? 1 : zone ? { ice: 1, goo: 2, milk: 6, water: 6 }[zone.k] || 0 : R0.surf[q.c], ice = surf === 1;
      if (zone && zone.k === "lava" && k.hh <= 0 && k.imm <= 0 && free(k) && k.star <= 0 && k.ghost <= 0) hurt(k, "spin", -1);
      let max = vc * k.st.top * (1 + k.coins * 0.006) * (slow ? 0.76 : 1) * (k.star > 0 ? 1.14 : 1) * (inp.f || 1);
      k.rough = !k.air && Math.abs(q.d) > q.hw + 0.2 && k.star <= 0;
      if (k.honey > 0) max *= k.bt > 0 ? 0.75 : 0.48; if (k.rough && k.bt <= 0) max *= k.st.off || 0.56; else if ((surf === 2 || surf === 6) && k.bt <= 0 && k.star <= 0) max *= surf === 2 ? 0.6 : 0.8;
      if (k.bt > 0) max *= k.bk;
      if (R.duo) { // what the other one behind me does, and what others threw at us
        if (k.net > 0) max *= 0.42; else if (k.chill > 0) max *= 0.66; if (k.drag > 0) max *= 0.8;
        if (k.pull > 0) { const j = R.karts[k.pullTo], g = j ? wrap(j.prog - k.prog, 1e9) : 0; if (!j || g < 4.5 || g > 90) k.pull = 0; else { max *= 1.42; k.v += 34 * dt; } }
        if (k.leap && !k.air && free(k)) { k.leap = 0; k.leapt = 1; k.v = Math.max(k.v, vc * 0.7); leave(k, q, 15 * vc / 29, false); ev("spring", k.i, 15); return; }
        if (!k.drift && !k.air) k.steer = clamp(k.steer + k.lean * 0.1 * dt * 6, -1, 1);
      }
      if (!k.drift && !k.air) max *= 1 - 0.07 * Math.abs(k.steer);

      if (!k.air) {
        // speed
        if (!free(k)) { k.v -= k.v * (k.crush > 0 ? 5 : 2.4) * dt; }
        else if (inp.brake && !gas) { k.v = Math.max(-8, k.v - (k.v > 0 ? 38 : 12) * dt); }
        else if (gas || k.bt > 0) {
          if (k.v < max) { const f = clamp(k.v / max, 0, 1); k.v += (k.bt > 0 ? 62 : 27 * k.st.acc * (1 - Math.pow(f, 1.7)) + 1.5) * (vc / 29) * dt; if (k.v > max) k.v = max; }
          else k.v += Math.max(max - k.v, -(k.rough ? 34 : 15) * dt);
        } else k.v -= Math.sign(k.v) * Math.min(Math.abs(k.v), 9 * dt);
        k.brake = !!inp.brake && k.v > 1;
        const up = q.tx * k.hx + q.ty * k.hy + q.tz * k.hz, sticky = R0.sticky[q.c]; if (!sticky) k.v -= q.ty * Math.sign(up) * 5 * dt;
        if (sticky && k.v < vc * 0.55 && free(k) && gas) k.v += 30 * dt;     // nobody gets stuck in a loop

        // the hop, and out of it the drift
        if (press && k.hh <= 0 && !k.drift) { k.hopV = 5.4; k.hop = 1; ev("hop", k.i); }
        if (k.hh > 0 || k.hopV > 0) { k.hopV -= 30 * dt; k.hh += k.hopV * dt; if (k.hh <= 0) { k.hh = 0; k.hopV = 0; if (k.hop && dr && Math.abs(st) > 0.2 && k.v > vc * 0.42 && !k.rough) startDrift(k, Math.sign(st)); k.hop = 0; } }
        else if (dr && !k.drift && !k.hop && k.kick <= 0 && Math.abs(st) > 0.55 && k.v > vc * 0.5 && !k.rough && inp.keep) startDrift(k, Math.sign(st));
        if (k.drift) {
          if (!dr || k.v < vc * 0.36 || (k.rough && k.bt <= 0)) endDrift(k, !dr && k.v >= vc * 0.36);
          else { const was = k.stage, f = (1 + 0.45 * k.steer * k.drift) * (R.duo ? 1 + 0.55 * k.lean * k.drift : 1); k.ch += dt * f; k.stage = k.ch > STAGE[3] ? 3 : k.ch > STAGE[2] ? 2 : k.ch > STAGE[1] ? 1 : 0; if (k.stage > was) ev("spark", k.i, k.stage); }
        }
        // steering: a curvature, so a bend is as wide in every class
        const v1 = clamp(Math.abs(k.v) / vc, 0, 1);
        let kap = k.drift ? bend(k) : k.steer / (8 + 15.5 * Math.pow(v1, 1.4));
        kap *= k.st.turn * (ice ? 0.86 : 1); if (k.hh > 0) kap *= 0.7;
        turn(k, kap * k.v * dt);
        if (R0.loop[q.c] && !k.drift) turn(k, -k.al * Math.min(1, dt * 5) * (1 - 0.8 * Math.abs(k.steer))); // a loop leads sideways: the road takes the kart along
        const want = k.drift ? -k.drift * k.v * (ice ? 0.16 : 0.07) : ice ? -k.steer * k.v * 0.14 : 0; k.sl += (want - k.sl) * Math.min(1, dt * (ice ? 2.2 : 7));
        let r1 = k.hy * k.uz - k.hz * k.uy, r2 = k.hz * k.ux - k.hx * k.uz, r3 = k.hx * k.uy - k.hy * k.ux; // to the right of the kart
        k.x += (k.hx * k.v + r1 * k.sl + k.px) * dt; k.y += (k.hy * k.v + r2 * k.sl + k.py) * dt; k.z += (k.hz * k.v + r3 * k.sl + k.pz) * dt;
        q = frame(k.r, k.seg, k.x, k.y, k.z, Q); k.seg = q.i;
        if (q.out) q = change(k, q, true) || q;
        q = walls(k, q, dt);
        const lim = q.hw + q.sh, g0 = k.g, g1 = q.ground && Math.abs(q.d) <= lim + 0.4 ? T.bump(k.r, q.s, q.d, R.t) : 0;
        if (!q.ground || Math.abs(q.d) > lim + 0.4) {
          if (Math.abs(q.d) > lim + 0.4) { if (change(k, q, false)) { stick(k, q, 0); prog(k, q); return after(k, q, inp, dt); } k.off = true; }
          leave(k, q, 0, !!R0.glide[q.c]);
        } else if (g0 - g1 > 0.4) { stick(k, q, g0); leave(k, q, 4.2 + 0.19 * k.v, false); k.kick = 0.3; }
        else stick(k, q, g1);
      } else {
        // in the air
        k.airT += dt;
        if (press && k.airT < 0.45 && !k.trick && !k.off) { k.trick = 1; ev("trick", k.i); }
        const R1 = T.ribs[k.r], sticky = R1.sticky[q.c] && !k.off, g = G * q2 * (T.def.grav || 1); turn(k, k.steer * (k.glide ? 0.95 : 0.55) * dt * (vc / 29));
        const sp = sq(k.vx * k.vx + k.vz * k.vz) || 1;
        if (k.glide) {
          // up and down are free between a little above the line of the flight and a ceiling that comes down towards the landing. Diving is fast, climbing slow
          const up = clamp(inp.up || 0, -1, 1), top = q.ground ? 0 : Math.min(16, 0.8 + R1.rest[q.c] * 0.17), hv = q.h; k.nose += (up - k.nose) * Math.min(1, dt * 5);
          let rise = up > 0.05 ? up * 9.5 : up < -0.05 ? up * 13 : clamp((1.8 - hv) * 0.3, -2, 3); if (hv > top) rise = Math.min(rise, -4 - (hv - top) * 3); else if (rise > 0) rise *= clamp((top - hv) / 1.6, 0, 1); else if (hv < 2.2) rise *= clamp((hv - 0.7) / 1.5, 0, 1);
          const sink = q.ground ? Math.min(-3, q.ty * k.v + clamp((-1 - hv) * 1.4, -10, 7)) : q.ty * k.v + rise * vc / 29, f = vc * k.st.top * (k.bt > 0 ? 1.3 : 1.0) * (slow ? 0.8 : 1) * (1 - (k.nose > 0 ? 0.14 : 0.2) * k.nose); k.v += clamp(f - k.v, -20 * dt, 16 * dt);
          k.vx = k.hx * k.v; k.vz = k.hz * k.v; k.vy += (sink - k.vy) * Math.min(1, dt * 3.2);
        } else {
          if (sticky) { k.vx -= q.ux * g * dt; k.vy -= q.uy * g * dt; k.vz -= q.uz * g * dt; } else k.vy -= g * dt;
          const l = sq(k.hx * k.hx + k.hz * k.hz) || 1; if (!sticky) { const w = Math.min(1, dt * 2.5); k.vx += (k.hx / l * sp - k.vx) * w; k.vz += (k.hz / l * sp - k.vz) * w; }
        }
        k.x += (k.vx + k.px) * dt; k.y += (k.vy + k.py) * dt; k.z += (k.vz + k.pz) * dt;
        q = frame(k.r, k.seg, k.x, k.y, k.z, Q); k.seg = q.i;
        if (q.out) q = change(k, q, true) || q;
        const lim = q.hw + q.sh, gl = R1.glide[q.c];
        // nobody flies past the landing: held inside a funnel, never turned around, never below the line of the flight
        if (!q.ground && !k.off) {
          const room = R1.air[q.c], over = Math.abs(q.d) - room; if (over > 0) { const w = over * Math.sign(q.d); k.x -= q.rx * w; k.y -= q.ry * w; k.z -= q.rz * w; q.d -= w; }
          const al = Math.atan2(k.hx * q.rx + k.hy * q.ry + k.hz * q.rz, k.hx * q.tx + k.hy * q.ty + k.hz * q.tz), most = over > -2 && al * q.d > 0 ? 0.05 : 0.7; if (Math.abs(al) > most) turn(k, -(al - Math.sign(al) * most) * Math.min(1, dt * 9));
        }
        if (k.r && !q.ground && !k.off && q.h < -2.1) change(k, q, false); // too slow over the road below: one lands on that (q is then a place on it)
        if (k.glide && !k.off && q.h < 0.5 && q.h > -12 && !q.ground) { const w = (0.5 - q.h) * Math.min(1, dt * 12); k.x += q.ux * w; k.y += q.uy * w; k.z += q.uz * w; q.h += w; if (k.vy < q.ty * k.v) k.vy = q.ty * k.v; }
        if (k.glide && q.ground && q.h < 0 && q.h > -8 && Math.abs(q.d) <= lim) { k.y -= q.h * q.uy; k.x -= q.h * q.ux; k.z -= q.h * q.uz; q.h = 0; k.vy = Math.min(k.vy, 0); }
        if (gl && k.airT > 0.22 && !k.glide && !k.off) { k.glide = true; ev("glide", k.i); }
        if (q.ground && !k.off) q = walls(k, q, dt);
        const g1 = q.ground && Math.abs(q.d) <= lim ? T.bump(k.r, q.s, q.d, R.t) : 0;
        if (q.ground && q.h <= g1 + 0.02 && q.h > (k.airT < 0.25 ? -3 : -2.1) && Math.abs(q.d) <= lim && (k.vx * q.ux + k.vy * q.uy + k.vz * q.uz) < 3) land(k, q, g1, dr, st);
        else if (Math.abs(q.d) > lim && q.h < 0.4 && !gl) { if (change(k, q, false) && q.h <= 0.1) land(k, q, 0, dr, st); }
        if (k.air && R.floor && (q.h < -0.6 || k.off) && !k.glide && k.y < R.floor(k.x, k.z) + 0.3) { fall(k); return; }
        if (k.air && (q.h < -10 || k.airT > (k.glide ? 25 : 9) || (k.off && k.airT > 1.1))) { fall(k); return; }
        k.h = q.h; k.d = q.d;
        // the kart levels out
        const w = Math.min(1, dt * 4), ux = sticky ? q.ux : 0, uy = sticky ? q.uy : 1, uz = sticky ? q.uz : 0; k.ux += (ux - k.ux) * w; k.uy += (uy - k.uy) * w; k.uz += (uz - k.uz) * w; level(k);
      }
      prog(k, q);
      after(k, q, inp, dt);
    }

    function level(k) { let l = 1 / sq(k.ux * k.ux + k.uy * k.uy + k.uz * k.uz); k.ux *= l; k.uy *= l; k.uz *= l; const c = k.hx * k.ux + k.hy * k.uy + k.hz * k.uz; k.hx -= k.ux * c; k.hy -= k.uy * c; k.hz -= k.uz * c; l = 1 / (sq(k.hx * k.hx + k.hy * k.hy + k.hz * k.hz) || 1); k.hx *= l; k.hy *= l; k.hz *= l; }
    function turn(k, a) { // + = to the right, around the kart's own up
      const r1 = k.hy * k.uz - k.hz * k.uy, r2 = k.hz * k.ux - k.hx * k.uz, r3 = k.hx * k.uy - k.hy * k.ux, c = Math.cos(a), s = Math.sin(a);
      k.hx = k.hx * c + r1 * s; k.hy = k.hy * c + r2 * s; k.hz = k.hz * c + r3 * s;
    }
    function stick(k, q, g) { // on the road
      k.ux = q.ux; k.uy = q.uy; k.uz = q.uz; level(k); k.x = q.px + q.rx * q.d + q.ux * g; k.y = q.py + q.ry * q.d + q.uy * g; k.z = q.pz + q.rz * q.d + q.uz * g; k.g = g; k.h = g; k.d = q.d; k.air = false;
    }
    function leave(k, q, lift, gl) {
      k.air = true; k.airT = 0; k.g = 0; k.vx = k.hx * k.v + q.ux * lift; k.vy = k.hy * k.v + q.uy * lift; k.vz = k.hz * k.v + q.uz * lift;
      if (k.drift) endDrift(k, true); k.hh = k.hopV = k.hop = 0; k.trick = 0;
      if (k.tw > 0 && !k.off) { k.trick = 1; ev("trick", k.i); }
      if (gl) k.airT = 0.01; ev("jump", k.i);
    }
    function land(k, q, g, dr, st) {
      const vu = k.vx * q.ux + k.vy * q.uy + k.vz * q.uz, vf = k.vx * k.hx + k.vy * k.hy + k.vz * k.hz; k.v = k.glide ? k.v : Math.max(vf, 0); k.glide = false; k.off = false; k.sl = 0;
      stick(k, q, g); ev("land", k.i, -vu, k.trick); if (k.trick) { boost(k, 0.75, 1.26, "trick"); k.trick = 0; }
      if (dr && Math.abs(st) > 0.3 && k.v > vc * 0.5) startDrift(k, Math.sign(st));
    }
    function startDrift(k, dir) { k.drift = dir; k.steer = 0; k.ch = 0; k.stage = 0; ev("drift", k.i, dir); }
    function endDrift(k, ok) { const g = k.stage; k.drift = 0; k.ch = 0; k.stage = 0; if (ok && g) { boost(k, TURBO[g], 1.17 + 0.05 * g); ev("turbo", k.i, g); } }

    // over the edge of a ribbon: is there another one? (side ways start and end inside the main road) Then q describes the place on that one
    // (it is the same object, Q) and the answer is q, else null
    function change(k, q, end) {
      const o1 = T.other(k.x, k.y, k.z, k.r, 3.5, shut);
      if (o1) { k.r = o1[0]; k.seg = o1[1]; const w = frame(k.r, k.seg, k.x, k.y, k.z, Q); k.seg = w.i; return w; }
      if (end && k.r) { const R1 = T.ribs[k.r], s = q.out < 0 ? R1.m0 : R1.m1; k.r = 0; k.seg = T.idx(M, s); const w = frame(0, k.seg, k.x, k.y, k.z, Q); k.seg = w.i; return w; }
      return null;
    }
    function walls(k, q, dt) {
      const lim = q.hw + q.sh - 0.95, R1 = T.ribs[k.r]; if (Math.abs(q.d) <= lim) return q;
      const side = Math.sign(q.d); if (!(side < 0 ? R1.el[q.c] : R1.er[q.c])) return (!k.air && !k.off && q.ground && change(k, q, false)) || q; // no wall: at the edge onto the road that branches off here, if there is one
      if (change(k, q, false)) return q;
      if (Math.abs(q.d) > lim + 4) return q;
      const out = (k.hx * q.rx + k.hy * q.ry + k.hz * q.rz) * side, sp = Math.abs(k.v) + 0.01;
      const m = q.d - side * lim; k.x -= q.rx * m; k.y -= q.ry * m; k.z -= q.rz * m; q.d = side * lim;
      if (k.air) { const vo = (k.vx * q.rx + k.vy * q.ry + k.vz * q.rz) * side; if (vo > 0) { const w = vo * 1.3 * side; k.vx -= q.rx * w; k.vy -= q.ry * w; k.vz -= q.rz * w; } }
      if (out > 0 && k.v > 0) { // turn along the wall, lose speed by how hard it was
        const w = (out + 0.05) * side; k.hx -= q.rx * w; k.hy -= q.ry * w; k.hz -= q.rz * w; level(k);
        const hit = out * sp; k.v *= 1 - Math.min(0.55, out * 0.8); if (hit > 3.5) { ev("wall", k.i, hit, side); const p = Math.min(9, hit * 0.5) * -side; k.px += q.rx * p; k.py += q.ry * p; k.pz += q.rz * p; if (hit > 9 && k.drift) endDrift(k, false); }
        else k.v -= k.v * 0.5 * dt;
      }
      return q;
    }
    function prog(k, q) {
      k.s = q.s; const m = T.ms(k.r, q.s), now = wrap(m - T.start, T.len), was = wrap(k.prog, T.len), d = wrap(now - was, T.len);
      if (Math.abs(d) < 90) { k.prog += d; k.far = 0; } else if ((k.far = (k.far || 0) + 1) > 90 && k.own) { fall(k); k.far = 0; }
      const l = Math.floor(k.prog / T.len) + 1; if (l > k.lap) { k.lap = l; if (l > 1 && l <= R.laps) ev("lap", k.i, l); }
      let c = k.hx * q.tx + k.hy * q.ty + k.hz * q.tz; const w = k.hx * q.rx + k.hy * q.ry + k.hz * q.rz; k.al = Math.atan2(w, c);
      if (c < -0.35 && !k.air && Math.abs(k.v) > 3) k.wrong += DT; else k.wrong = 0;
      if (!k.air && q.ground && Math.abs(q.d) < q.hw + q.sh && R.t - k.safe.t > 0.2) { k.safe.r = k.r; k.safe.s = q.s; k.safe.t = R.t; k.safe.gl = false; }
      else if (k.glide && T.ribs[k.r].glide[q.c]) { k.safe.r = k.r; k.safe.s = q.s; k.safe.gl = true; }
    }
    // pads, coins, boxes, slipstream: whatever a kart that is driven here touches
    function after(k, q, inp, dt) {
      const e = Math.min(1, dt * 6); k.px -= k.px * e; k.py -= k.py * e; k.pz -= k.pz * e;
      if (k.roll > 0) k.roll = Math.max(0, k.roll - dt);
      if (!k.air) {
        const near = T.ribs[k.r].near[Math.floor(q.s / 8)];
        if (near) for (const p of near.pad) { let a = q.s - p.s; if (a < -T.ribs[k.r].len / 2) a += T.ribs[k.r].len; if (a >= -0.5 && a <= p.l && Math.abs(q.d - p.d - T.sway(p, R.t)) <= p.w + 0.5 && free(k)) { if (k.bt < 0.6) ev("boost", k.i, "pad"); boost(k, 0.95, 1.36); } }
        if (near && k.hh <= 0.3) {
          const over = (p) => { let a = q.s - p.s; if (a < -T.ribs[k.r].len / 2) a += T.ribs[k.r].len; return a >= -0.3 && a <= p.l && Math.abs(q.d - p.d - (p.go ? T.sway(p, R.t) : 0)) <= p.w + 0.4; };
          for (const p of near.belt) if (over(p)) { const a = p.v * 6 * dt, b = p.side * 6 * dt; k.px += q.tx * a + q.rx * b; k.py += q.ty * a + q.ry * b; k.pz += q.tz * a + q.rz * b; k.belt = R.t; }
          for (const p of near.disc) { const a = wrap(q.s - p.c, T.len), b = q.d - p.d; if (a * a + b * b < p.rad * p.rad) { const vt = -p.w * b * 6 * dt, vr = p.w * a * 6 * dt; k.px += q.tx * vt + q.rx * vr; k.py += q.ty * vt + q.ry * vr; k.pz += q.tz * vt + q.rz * vr; turn(k, p.w * dt * 0.45); k.belt = R.t; } }
          for (const p of near.jump) if (over(p) && on(p.act) && k.v > 6 && R.t > k.padT && free(k)) { k.padT = R.t + 0.6; k.v = Math.max(k.v, vc * 0.8); leave(k, q, p.v * vc / 29, false); ev("spring", k.i, p.v); break; }
        }
      }
      if (T.winds.length && k.r === 0 && k.resc <= 0) for (const z of T.winds) { const a = wrap(q.s - z.s, T.len), g = R.windAt(z, R.t); if (a > 0 && a < z.len && g) { const b = g * z.v * 6 * dt * Math.min(1, a / 8, (z.len - a) / 8) * (k.star > 0 ? 0.3 : 1); k.px += q.rx * b; k.py += q.ry * b; k.pz += q.rz * b; } }
      if (R.t > k.ringT) for (let i = 0; i < T.rings.length; i++) { const c = T.rings[i], w = T.sway(c, R.t), x = k.x - c.x - c.rx * w, y = k.y + 0.9 - c.y - c.ry * w - T.bob(c, R.t), z = k.z - c.z - c.rz * w, a = x * c.tx + y * c.ty + z * c.tz; if (Math.abs(a) > 1.4 || x * x + y * y + z * z - a * a > 10.5) continue; k.ringT = R.t + 0.4; if (k.coins < 10) k.coins++; boost(k, 0.9, 1.3); ev("ring", k.i, i); break; }
      for (let i = 0; i < T.coins.length; i++) { const c = T.coins[i]; if (R.coinT[i] > R.t || Math.abs(c.x - k.x) > (k.mag > 0 ? 7 : 1.6) || Math.abs(c.z - k.z) > (k.mag > 0 ? 7 : 1.6) || Math.abs(c.y - k.y) > 2.4) continue; R.coinT[i] = R.t + 7; if (k.coins < 10) k.coins++; ev("coin", k.i, i); }
      if (R.items) for (let i = 0; i < T.boxes.length; i++) { const c = T.boxes[i], w = T.sway(c, R.t); if (R.boxT[i] > R.t || Math.abs(c.x + c.rx * w - k.x) > 1.9 || Math.abs(c.z + c.rz * w - k.z) > 1.9 || Math.abs(c.y - k.y) > 2.6) continue; if (R.auth) R.box(i, k); else { R.boxT[i] = R.t + 1.6; ev("box", i, k.i); if (R.ask) R.ask("box", i); } }
      let w = false; if (!k.air && k.v > vc * 0.7) for (const j of R.karts) if (j !== k && j.r === k.r && j.resc <= 0) { const a = j.prog - k.prog; if (a > 3 && a < 13 && Math.abs(j.d - k.d) < 1.5) { w = true; break; } }
      if (w) { k.wind += dt; if (k.wind > 1.25) { k.wind = 0; boost(k, 1.0, 1.2, "wind"); } } else k.wind = Math.max(0, k.wind - dt * 2);
      if (k.imm <= 0 && free(k) && k.star <= 0) hazard(k);
      // body: how far the kart looks into the bend
      k.look += ((k.drift ? k.drift * (0.46 + 0.16 * k.steer * k.drift) : k.steer * 0.1) - k.look) * Math.min(1, dt * 9);
    }

    // a gust across the road: from -1 to 1, sideways, calm in between
    R.windAt = (z, t) => { const w = t / z.every + z.off, f = w - Math.floor(w); return f < 0.55 ? Math.sin(f / 0.55 * Math.PI) * (Math.floor(w) % 2 ? -1 : 1) : 0; };

    // ---------- moving things on the road: where are they now? Only the clock of the race decides ----------
    // Returns [s, d, h, on, how far through its round, side]: on = dangerous right now. la, lb: half length along and across (else rad)
    R.hazardAt = (z, t, o) => {
      o = o || []; const w = t / (z.every || 4) + (z.off || 0), f = w - Math.floor(w); o[0] = z.s; o[1] = z.d || 0; o[2] = 0; o[3] = 1; o[4] = f; if (z.act && t < R.actT[z.act] + 0.6) { o[3] = 0; return o; } // not yet
      if (z.k === "cross") { const g = f < 0.5 ? f * 2 : 2 - f * 2; o[1] = (z.d || 0) + (g * 2 - 1) * z.w; o[5] = f < 0.5 ? 1 : -1; if (z.hop) { const u = g * z.hop; o[2] = 3.6 * Math.sin((u - Math.floor(u)) * Math.PI); } }                              // walks to and fro
      else if (z.k === "roll") { const l = z.len || 60; o[0] = z.s + (z.dir || -1) * f * l; o[1] = (z.d || 0) + Math.sin(f * 6.28 * (z.weave || 0)) * (z.w || 0); o[3] = f > 0.03 && f < 0.97 ? 1 : 0; } // rolls along the road
      else if (z.k === "stomp") { o[2] = f < 0.55 ? 6 : f < 0.62 ? 6 * (1 - ((f - 0.55) / 0.07) ** 2) : f < 0.78 ? 0 : 6 * (f - 0.78) / 0.22; o[3] = o[2] < 1.6 ? 1 : 0; }       // comes down
      else if (z.k === "swing") { const a = Math.sin(f * 6.2832); o[1] = (z.d || 0) + a * z.w; o[2] = 11.5 - sq(132.25 - (a * z.w) ** 2); o[5] = a; }                       // hangs from above
      else if (z.k === "spin") o[5] = f * 6.2832 * (z.dir || 1);                                                                                                  // a bar that turns round: 0 = along the road
      else if (z.k === "jet") { o[3] = f > 0.62 ? 1 : 0; }                                                                                                       // fire, steam, water: on and off. lift: it throws up instead of hurting
      else if (z.k === "gate") { o[5] = Math.floor(w) % 2 ? 1 : -1; o[1] = (z.d || 0) + o[5] * z.w; o[3] = f > 0.3 ? 1 : 0; }                                       // a barrier over half the road, then over the other half
      else if (z.k === "pass") { const p = z.on || 0.4; o[5] = z.dir || 1; o[1] = o[5] * ((f / p) * 2 - 1) * z.w; o[3] = f < p ? 1 : 0; }                          // runs across once: trains
      else if (z.k === "slide") { const p = z.on || 0.5; o[5] = Math.floor(w) % 2 ? 1 : -1; o[0] = z.s + Math.min(1, f / p) * z.len; o[1] = (z.d || 0) + o[5] * z.w; o[3] = f < p ? 1 : 0; } // comes down the road from behind on one side: avalanches                                                                                                       // fire, steam: on and off
      return o;
    };
    const HZ = [];
    function hazard(k) {
      for (const z of T.hazards) {
        if (z.r !== k.r) continue; const rough = wrap(k.s - z.s, T.len); if (Math.abs(rough) > (z.len || 0) + 8) continue;
        const o1 = R.hazardAt(z, R.t, HZ); if (!o1[3]) continue;
        const a1 = wrap(k.s - o1[0], T.len), b = Math.abs(k.d - o1[1]); let hit;
        if (z.k === "slide") hit = (a1 > 0 ? a1 : Math.max(0, -a1 - (z.body || 16))) < z.la + 0.9 && b < z.lb + 0.7 && k.h - k.g < z.tall;
        else if (z.k === "spin") { const c = Math.cos(o1[5]), e = Math.sin(o1[5]), x = k.d - o1[1], u = Math.abs(a1 * c + x * e), w = Math.abs(x * c - a1 * e), H = hullOf(z); hit = Math.max(0, u - 0.7) < (z.arm || 4.6) && w < H[1] + 0.65 && k.h - k.g < H[2]; }
        else { const H = hullOf(z), u = Math.max(0, Math.abs(a1) - HALF[0]) / H[0], w = Math.max(0, b - HALF[1]) / H[1]; hit = (H[3] ? u < 1 && w < 1 : u * u + w * w < 1) && k.h - k.g < o1[2] + H[2] && k.h + 1.3 > o1[2]; }
        if (hit) {
          if (z.lift) { if (!k.air && R.t > k.padT) { k.padT = R.t + 0.8; leave(k, frame(k.r, k.seg, k.x, k.y, k.z, Q), z.lift * vc / 29, false); ev("spring", k.i, z.lift); } return; }
          if (z.k === "stomp") hurt(k, "crush", -1); else if (z.k === "slide") { if (hurt(k, "spin", -1)) { const q = T.place(k.r, k.s, k.d, 0, B); k.px += q.tx * 26; k.py += q.ty * 26; k.pz += q.tz * 26; } } else if (z.soft) { const s = Math.sign(k.d - o1[1]) || 1, q = T.place(k.r, k.s, k.d, 0, B); k.px += q.rx * 16 * s; k.py += q.ry * 16 * s; k.pz += q.rz * 16 * s; k.v *= 0.72; k.imm = 0.5; ev("bounce", k.i, z.id); } else hurt(k, "spin", -1);
          return;
        }
      }
    }

    // ---------- hits, falls ----------
    // a kart that is driven here (or stands for a player elsewhere) is hit
    function hurt(k, kind, by) {
      if (k.imm > 0 || k.resc > 0) return false;
      if (k.star > 0 || k.auto > 0 || k.ghost > 0 || k.gun) return false;
      if (R.duo && guard(k, by)) return false;
      if (k.shield > 0) { k.shield = 0; k.imm = 0.8; ev("block", k.i, by); if (!R.auth && R.ask) R.ask("pop", 0); return false; }
      const t = kind === "crush" ? 1.5 : kind === "zap" ? 1.7 : 1.15; if (kind === "crush") k.crush = t; else k.spin = t; k.spin0 = t;
      k.imm = t + 1.9; k.drift = 0; k.stage = 0; k.ch = 0; k.bt = 0; k.coins = Math.max(0, k.coins - (kind === "zap" ? 4 : 3)); ev("hit", k.i, kind, by); return true;
    }
    R.hurt = hurt;
    // two in a kart: a swat at the right moment, or the umbrella held against it
    function guard(k, by1) {
      if (by1 < 0 || by1 === k.i || by1 === undefined) return false; const j = R.karts[by1]; if (!j) return false;
      if (k.parry <= 0) { if (k.umb <= 0) return false; const a = Math.atan2(j.d - k.d, wrap(j.prog - k.prog, 1e9)) - k.al - k.aim; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 1.4) return false; }
      k.imm = Math.max(k.imm, 0.5); if (R.auth) ev("parry", k.i, by1); return true;
    }
    // something that lasts: worked out where the kart is driven, told by auth. bad: one can ward it off
    const FX = { chill: 1.2, net: 2.1, drag: 2.2, pull: 2.4, slip: 0.7, leap: 1, heart: 3.2, rob: 0 };
    R.fx = (k, name, by1, bad) => {
      if (bad) { if (k.fin || k.resc > 0 || k.star > 0 || k.ghost > 0 || k.auto > 0 || k.imm > 0.9 || (R.duo && guard(k, by1))) return false; if (k.shield > 0) { k.shield = 0; k.imm = 0.8; ev("block", k.i, by1); return false; } }
      doFx(k, name, by1); ev("fx", k.i, name, by1); return true;
    };
    function doFx(k, name, by1) {
      if (name === "rob") k.coins = Math.max(0, k.coins - 1); else if (name === "coin") k.coins = Math.min(10, k.coins + 1); else if (name === "pull") { k.pull = FX.pull; k.pullTo = by1; } else if (name === "heart") { k.star = 3.4; k.spin = k.crush = 0; k.small = 0; if (k.own) boost(k, 3.2, 1.5, "heart"); } else if (name === "leap") k.leap = 1; else k[name] = FX[name];
      if (name === "net" || name === "chill") { k.drift = 0; k.stage = 0; if (name === "net") k.bt = 0; }
    }
    function fall(k) { if (k.resc > 0) return; k.resc = 2.5; k.drift = 0; k.stage = 0; k.bt = 0; k.glide = false; k.coins = Math.max(0, k.coins - 2); ev("fall", k.i); }
    R.fall = fall;
    function rescue(k, dt) {
      const was = k.resc; k.resc = Math.max(0, k.resc - dt);
      if (was > 1.75 && k.resc > 1.75) { k.vy -= G * dt; k.x += k.vx * dt; k.y += Math.max(-30, k.vy) * dt; k.z += k.vz * dt; if (R.floor) { const f = R.floor(k.x, k.z); if (k.y < f) { k.y = f; k.vx *= 0.9; k.vz *= 0.9; if (!k.wet) { k.wet = true; ev("splash", k.i); } } } return; }
      if (was > 1.75) { k.wet = false; // set down: before a jump one could not make from standing, on its other side; in the glide back into the air
        const p = k.safe, R1 = T.ribs[p.r]; let r = p.r, s = p.s;
        if (r && R1.way.jump && R1.ground.indexOf(0, T.idx(R1, s)) >= 0) { s = R1.m0 + 6; r = 0; } // from standing one does not get over the gap of a short cut: back to the fork
        if (!p.gl && r === 0) for (let a = 0; a < 62; a += 2) { const i = T.idx(M, s + a); if (!solid(i)) { if (M.glide[i] || M.gun[i]) break; let b = a; while (!solid(T.idx(M, s + b))) b += 2; s += b + 5; break; } }
        const gl = p.gl; put(k, r, r ? clamp(s, 0, R1.len - 1) : s, 0, gl ? 3 : 4.5); k.v = 0; k.off = false; k.airT = 0;
        const d = wrap(T.ms(r, k.s) - T.start - wrap(k.prog, T.len), T.len); if (Math.abs(d) < 160 || r !== p.r) k.prog += d; if (gl) { k.glide = true; k.v = vc * 0.7; }
        ev("back", k.i);
      }
      if (k.glide) { if (k.resc <= 0) { k.air = true; k.imm = 2; } return; }
      const q = T.place(k.r, k.s, 0, 0.0 + 4.5 * clamp((k.resc - 0.25) / 1.5, 0, 1), A); k.x = q.x; k.y = q.y; k.z = q.z; k.h = 0; k.d = 0; k.air = k.resc > 0.3; if (k.resc <= 0) { k.air = false; k.imm = 2; k.g = 0; }
    }
    // out of the barrel: a high arc down the middle of the gap, nothing to steer; where it ends one gets a push
    function cannon(k, dt) {
      if (!k.gun) { k.gun = 1; k.drift = 0; k.glide = false; k.off = false; k.spin = k.crush = 0; k.trick = 0; k.hh = k.hopV = k.hop = 0; ev("cannon", k.i); }
      k.auto = Math.max(0, k.auto - dt); const v = vc * 1.62; k.v += clamp(v - k.v, -40 * dt, 110 * dt); k.airT += dt;
      const s = k.s + k.v * dt, i = T.idx(M, s), d = k.d + clamp(-k.d, -5 * dt, 5 * dt);
      if (M.gun[i]) { put(k, 0, s, d, 0.3 + T.arc(i, ((s % T.len) + T.len) % T.len)); k.air = true; } else { put(k, 0, s, d, 0); k.gun = 0; k.air = false; k.airT = 0; k.imm = Math.max(k.imm, 0.6); boost(k, 0.9, 1.3); ev("land", k.i, 9, 0); }
      frame(0, k.seg, k.x, k.y, k.z, Q); prog(k, Q); after(k, Q, {}, dt);
    }
    // the rocket takes over: down the middle, very fast
    function rocket(k, dt) {
      k.auto = Math.max(0, k.auto - dt); const v = vc * 1.62; k.v += clamp(v - k.v, -40 * dt, 60 * dt); if (k.r) { const m = T.ms(k.r, k.s); k.r = 0; k.s = m % T.len; }
      const s = k.s + k.v * dt, d = k.d + clamp(M.line[k.seg] * 0.4 - k.d, -6 * dt, 6 * dt), i = T.idx(M, s), gap = !solid(i); k.flyH = (k.flyH || 0) + clamp((gap ? 1.6 : 0.5) - (k.flyH || 0), -3 * dt, 3 * dt);
      put(k, 0, s, d, k.flyH); k.drift = 0; k.glide = false; k.off = false; k.spin = 0;
      const last = k.auto <= 0; if (last && (gap || !solid(T.idx(M, s + 14)))) k.auto = 0.05; else if (last) { k.flyH = 0; k.air = false; k.h = 0; k.g = 0; k.imm = 1.2; boost(k, 0.8, 1.25); ev("rocketend", k.i); }
      frame(0, k.seg, k.x, k.y, k.z, Q); prog(k, Q); after(k, Q, {}, dt);
    }

    // ---------- items ----------
    const by = (i) => R.karts[i];
    R.box = (i, k) => {
      R.boxT[i] = R.t + 1.6; ev("box", i, k.i); if ((k.item && (!R.duo || k.item2)) || k.fin || k.done || k.auto > 0) return;
      const f = R.n < 2 ? 2 : clamp((k.place - 1) / (R.n - 1), 0, 1) * 4, lo = Math.floor(f), hi = Math.min(4, lo + 1), w = f - lo; let sum = 0;
      const list = CODE.map((c) => { let p = R.duo ? (DUO[c] ? DUO[c][lo] * (1 - w) + DUO[c][hi] * w : 0) : ITEMS[c][1 + lo] * (1 - w) + ITEMS[c][1 + hi] * w; if (RARE[c] && (R.t < 18 || R.t - (R.lastRare[c] || -99) < (c === "rakete" ? 6 : 24))) p = 0; if ((c === "hummel" || c === "zwilling" || c === "haken") && k.place === 1) p = 0; if (R.duo && c === k.item) p *= 0.2; if (R.n < 2 && !/chili|disco|blase/.test(c)) p = 0; sum += p; return p; });
      let x = rnd() * sum, j = 0; while (j < list.length - 1 && (x -= list[j]) > 0) j++;
      const c = CODE[j]; if (RARE[c]) R.lastRare[c] = R.t;
      R.give(k, c);
    };
    R.give = (k, c) => { if (R.duo && k.item) { k.item2 = c; k.cnt2 = COUNT[c] || 1; ev("item", k.i, c, 1); return; } k.item = c; k.cnt = COUNT[c] || 1; k.roll = R.duo ? 0.9 : 1.5; k.useT = 0; ev("item", k.i, c); };
    const spent = (k) => { k.item = ""; k.cnt = 0; if (k.item2) { k.item = k.item2; k.cnt = k.cnt2; k.item2 = ""; k.cnt2 = 0; k.useT = 0; k.roll = 0.25; } };
    R.turn = (k) => { if (!k.item2 || k.roll > 0) return false; [k.item, k.cnt, k.item2, k.cnt2] = [k.item2, k.cnt2, k.item, k.cnt]; return true; }; // the other one first
    const SHOT = { flummi: 1.45, hummel: 1.7, wolke: 3, bumerang: 1.95 };
    // what a player does to himself is done where he is driven, at once
    R.self = (k, c) => {
      if (c === "chili" || c === "chili3") boost(k, 1.15, 1.42, "chili");
      else if (c === "disco") { k.star = 7.5; k.spin = k.crush = 0; k.small = 0; }
      else if (c === "blase") k.shield = 12;
      else if (c === "geist") k.ghost = 6;
      else if (c === "rakete") { k.auto = 4.2; k.flyH = k.h; k.spin = k.crush = 0; k.small = 0; k.glide = false; }
    };
    R.use = (k, back, aim) => {
      if (R.duo) return fire(k, aim === undefined ? (back === true ? Math.PI : 0) : aim);
      if (!k.item || k.roll > 0 || k.spin > 0 || k.crush > 0 || k.resc > 0 || k.auto > 0 || R.t < 0) return false;
      const c = k.item; if (--k.cnt <= 0) { k.item = ""; k.cnt = 0; }
      ev("use", k.i, c, back ? 1 : 0);
      if (/^(chili3?|disco|blase|rakete)$/.test(c)) { R.self(k, c); return true; }
      if (c === "geist") R.self(k, c);
      if (!R.auth) return true;
      if (c === "banane" || c === "honig") {
        const R1 = T.ribs[k.r]; let s = back === false ? k.s + 26 : k.s - 3.2, r = k.r, d = k.d; if (!R1.closed && (s < 0 || s > R1.len)) { s = T.ms(k.r, k.s) + (back === false ? 26 : -3.2); r = 0; }
        for (let g = 0; g < 70 && !T.ribs[r].ground[T.idx(T.ribs[r], s)]; g += 2) s += back === false ? 2 : -2;
        R.drop(c, r, s, d, k.i, back === false ? 0.55 : 0);
      } else if (SHOT[c]) {
        const id = R.nid++, b = c === "flummi" && back === true, sh = { id, c, r: k.r, s: k.s + (b ? -2.6 : 2.6), d: k.d, h: c === "wolke" ? 7 : 0.5, v: (b ? -1.1 : SHOT[c]) * vc, vd: c === "flummi" ? Math.sin(k.al) * vc * SHOT[c] : 0, by: k.i, to: -1, life: c === "wolke" ? 14 : 9, q: 0, wait: 0 };
        if (c === "hummel") sh.to = ahead(k); if (c === "wolke") sh.to = R.order.find((i) => !by(i).fin) ?? -1; if (c === "flummi") sh.v = b ? sh.v : Math.max(sh.v, k.v + 9);
        R.shots.push(sh); ev("shot", id, c, k.i, sh.to);
      } else if (c === "schrumpf") { ev("zap", k.i); for (const j of R.karts) if (j !== k) shrink(j, k.i); }
      else if (c === "hupe") { // whatever flies or lies close by is gone, whoever drives close by spins
        const far = (x, y, z) => (x - k.x) ** 2 + (y - k.y) ** 2 + (z - k.z) ** 2;
        for (const x of R.shots.slice()) { const q = T.place(x.r, x.s, x.d, x.h, B); if (x.by !== k.i && far(q.x, q.y, q.z) < 256) gone(x, "hit"); } for (const x of R.drops.slice()) if (far(x.x, x.y, x.z) < 196) gone(x, "hit");
        for (const j of R.karts) if (j !== k && j.resc <= 0 && far(j.x, j.y, j.z) < 90) hurt(j, "spin", k.i);
      }
      else if (c === "geist") { const l = R.karts.filter((j) => j !== k && j.item && j.roll <= 0 && !j.fin && !j.done); if (l.length) { const j = l[Math.floor(rnd() * l.length)], w = j.item, n1 = j.cnt; j.item = ""; j.cnt = 0; ev("steal", k.i, j.i, w); R.give(k, w); k.cnt = Math.max(1, n1); } }
      else if (c === "torte") { const l = R.karts.filter((j) => j !== k && !j.fin && j.place < k.place && j.star <= 0).map((j) => j.i); for (const i of l) by(i).pie = 5; ev("pie", k.i, l); }
      return true;
    };
    // ---------- two in a kart: thrown where the one in the back looks (aim: to the right of the way the kart points) ----------
    // speed (times the top speed), how long it flies, what it does
    const THROW = { salve: [1.75, 0.95], haken: [2.5, 0.6], netz: [1.5, 0.75], feuer: [1.9, 1.15], farbe: [1.6, 0.9], flummi: [1.5, 9] };
    function fire(k, aim) {
      if (!k.item || k.roll > 0 || k.crush > 0 || k.resc > 0 || k.auto > 0 || R.t < 0) return false; aim = Number.isFinite(aim) ? clamp(aim, -3.2, 3.2) : 0; k.aim = aim;
      const c = k.item; if (--k.cnt <= 0) spent(k); ev("use", k.i, c, Math.abs(aim) > 1.6 ? 1 : 0); const a = k.al + aim, fwd = Math.cos(a), side = Math.sin(a);
      if (/^(chili|disco|blase|rakete)$/.test(c)) { R.self(k, c); return true; }
      if (!R.auth) return true;
      if (c === "schirm") k.umb = 8; else if (c === "magnet") k.mag = 7; else if (c === "eis") k.beam = 2.6; else if (c === "sprung") R.fx(k, "leap", k.i);
      else if (c === "herz") { k.heart = 1.4; ev("fx", k.i, "beat", k.i); }
      else if (c === "banane" || c === "honig") { const l = fwd > 0.2 ? 24 : 3.4, R1 = T.ribs[k.r]; let s = k.s + l * (fwd > 0.2 ? fwd : -1), r = k.r; if (!R1.closed && (s < 0 || s > R1.len)) { s = T.ms(k.r, k.s) + l * fwd; r = 0; } for (let g = 0; g < 70 && !T.ribs[r].ground[T.idx(T.ribs[r], s)]; g += 2) s += fwd > 0.2 ? 2 : -2; const lim = T.ribs[r].hw[T.idx(T.ribs[r], s)]; R.drop(c, r, s, clamp(k.d + side * (fwd > 0.2 ? l : 4), -lim, lim), k.i, fwd > 0.2 ? 0.5 : 0); }
      else if (c === "zwilling" || c === "wolke") { const l = c === "wolke" ? [R.order.find((i) => !by(i).fin)] : R.order.slice(0, R.order.indexOf(k.i)).filter((i) => !by(i).fin).slice(-2); if (!l.length) l.push(-1); l.forEach((to, i) => { const id = R.nid++, kind = c === "wolke" ? "wolke" : "hummel"; R.shots.push({ id, c: kind, r: k.r, s: k.s + 2.6 + i * 2, d: k.d + (i ? 1.6 : -0.6), h: c === "wolke" ? 7 : 0.6, v: SHOT[kind] * vc, vd: 0, by: k.i, to: to === undefined ? -1 : to, life: c === "wolke" ? 14 : 9, q: 0, wait: i * 0.2 }); ev("shot", id, kind, k.i, to === undefined ? -1 : to); }); }
      else { const [sp, life] = THROW[c], id = R.nid++; R.shots.push({ id, c, r: k.r, s: k.s + fwd * 1.6, d: k.d + side * 1.6, h: 0.9, v: fwd * sp * vc + k.v * Math.cos(k.al) * 0.75, vd: side * sp * vc + k.v * Math.sin(k.al) * 0.6, by: k.i, to: -1, life, l0: life, q: 0, wait: 0, free: true }); ev("shot", id, c, k.i, -1); }
      return true;
    }
    // swat: half a second in which nothing thrown gets through, then the arm needs a rest
    R.swat = (k) => { if (!R.duo || k.pcool > 0 || k.resc > 0 || R.t < 0) return false; k.parry = 0.5; k.pcool = 2.2; ev("swing", k.i); return true; };
    // something thrown reaches a kart: what now?
    function struck(x, k) {
      if (x.c === "feuer") return bang(x);
      if (x.c === "salve") R.fx(k, "chill", x.by, true); else if (x.c === "netz") R.fx(k, "net", x.by, true); else if (x.c === "farbe") { if (k.star <= 0 && !guard(k, x.by)) { k.pie = 5; ev("pie", x.by, [k.i]); } }
      else if (x.c === "haken") { if (R.fx(k, "drag", x.by, true)) R.fx(by(x.by), "pull", k.i); }
      gone(x, "hit");
    }
    function bang(x) { const q = T.place(x.r, x.s, x.d, x.h, B), px = q.x, py = q.y, pz = q.z; gone(x, "hit"); ev("blast", +px.toFixed(1), +py.toFixed(1), +pz.toFixed(1), x.by); for (const k of R.karts) if (k.i !== x.by && k.resc <= 0 && (k.x - px) ** 2 + (k.y - py) ** 2 + (k.z - pz) ** 2 < 42) hurt(k, "spin", x.by); }
    // every step, only auth: what lasts, the heart that takes two, and the computers in the back
    function duoStep(dt) {
      for (const k of R.karts) {
        for (const f of ["parry", "pcool", "umb", "mag", "beam", "heart"]) if (k[f] > 0) k[f] = Math.max(0, k[f] - dt);
        if (k.heart > 0 && (R.t - k.press < 0.5 || (k.bot && k.heart < 1))) { k.heart = 0; R.fx(k, "heart", k.i); } // the driver hops while the other one holds the heart up
        else if (k.heart === 0 && k.hadHeart) { if (!(k.star > 0)) R.fx(k, "beat0", k.i); } k.hadHeart = k.heart > 0;
        if (k.beam > 0 && Math.floor(R.t * 6) !== Math.floor((R.t - dt) * 6)) for (const j of R.karts) if (j !== k && j.slip <= 0.3) { const g = wrap(j.prog - k.prog, 1e9), a = Math.atan2(j.d - k.d, g) - k.al - k.aim, l = Math.hypot(j.d - k.d, g); if (l < 30 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.3 + 1.6 / l) R.fx(j, "slip", k.i, true); }
        if (k.mag > 0 && Math.floor(R.t * 1.4) !== Math.floor((R.t - dt) * 1.4)) { let b = null, bd = 14; for (const j of R.karts) if (j !== k && j.coins > 0) { const l = Math.hypot(j.x - k.x, j.y - k.y, j.z - k.z); if (l < bd) { bd = l; b = j; } } if (b && k.coins < 10) { R.fx(b, "rob", k.i); R.fx(k, "coin", b.i); } }
        if (k.leapt && k.air) k.leapt = 2; if (k.leapt === 2 && !k.air) { k.leapt = 0; ev("blast", +k.x.toFixed(1), +k.y.toFixed(1), +k.z.toFixed(1), k.i, 1); for (const j of R.karts) if (j !== k && j.resc <= 0 && (k.x - j.x) ** 2 + (k.y - j.y) ** 2 + (k.z - j.z) ** 2 < 50) hurt(j, "spin", k.i); }
        if (k.gbot && !k.fin && !k.done) thinkGun(k, dt);
      }
    }
    // the computer in the back: leans into the drift, swats now and then, aims a little beside, throws when it lines up
    function thinkGun(k, dt) {
      k.lean += clamp((k.drift || 0) * (k.lv > 1 ? 1 : 0.5) - k.lean, -3 * dt, 3 * dt); k.gT += dt; k.useT += dt;
      if (k.pcool <= 0) for (const x of R.shots) if (x.by !== k.i && (x.to === k.i || x.free)) { const g = Math.abs(wrap(T.ms(x.r, x.s) - T.ms(k.r, k.s), T.len)); if (g < 6 && Math.abs(x.d - k.d) < 3 && k.seenShot !== x.id) { k.seenShot = x.id; if (rnd() < 0.18 * k.lv) R.swat(k); } }
      if (!k.item || k.roll > 0) return; const c = k.item, S = SKILL[k.lv] || SKILL[2], want = 0.5 + S.wait * 0.45; let best = null, bd = c === "haken" ? 34 : c === "salve" ? 38 : 32;
      for (const j of R.karts) { if (j === k || j.fin || j.resc > 0) continue; const g = wrap(j.prog - k.prog, 1e9), l = Math.hypot(g, j.d - k.d) * (c === "haken" && g < 6 ? 9 : j.bot && j.gbot ? 1.15 : 1); if (l < bd) { bd = l; best = j; } }
      if (best) { const g = wrap(best.prog - k.prog, 1e9), a = Math.atan2(best.d - k.d + Math.sin(best.al) * best.v * bd / 60, g) - k.al + Math.sin(R.t * 2.3 + k.i) * S.wob * 0.055, e = Math.atan2(Math.sin(a - k.aim), Math.cos(a - k.aim)); k.aim += clamp(e, -4.5 * dt, 4.5 * dt); k.aim = Math.atan2(Math.sin(k.aim), Math.cos(k.aim)); if (Math.abs(e) < 0.12 && k.useT > (c === "salve" && k.cnt < 5 ? 0.45 : want) && (THROW[c] || c === "eis")) { R.use(k, undefined, k.aim); k.useT = 0; return; } }
      if (k.useT < want) return; const late = k.useT > 7;
      if (c === "schirm") { if (late || R.shots.some((x) => x.to === k.i)) R.use(k, undefined, Math.PI); } else if (c === "banane" || c === "honig") { if (late || R.karts.some((j) => j !== k && k.prog - j.prog > 3 && k.prog - j.prog < 24 && Math.abs(j.d - k.d) < 6)) R.use(k, undefined, Math.PI); }
      else if (c === "blase" || c === "magnet" || c === "sprung" || c === "chili" || c === "disco" || c === "rakete" || c === "herz" || c === "wolke" || c === "zwilling") { if (!k.air && (c !== "sprung" || late || (best && bd < 9))) { R.use(k, undefined, 0); k.useT = 0; } } else if (late) { R.use(k, undefined, 0); k.useT = 0; }
    }

    function shrink(j, by1) {
      if (j.fin || j.star > 0 || j.auto > 0 || j.resc > 0) return; if (j.shield > 0) { j.shield = 0; ev("block", j.i, by1); return; }
      j.small = 3.4 + 3 * (1 - (j.place - 1) / Math.max(1, R.n - 1)); j.spin = Math.max(j.spin, 0.7); j.spin0 = 0.7; j.drift = 0; j.stage = 0; j.imm = Math.max(j.imm, 1); ev("shrink", j.i);
    }
    const ahead = (k) => { const p = R.order.indexOf(k.i); for (let j = p - 1; j >= 0; j--) if (!by(R.order[j]).fin) return R.order[j]; return -1; };
    R.drop = (c, r, s, d, i, wait) => { const q = T.place(r, s, d, 0, B), R1 = T.ribs[r]; const x = { id: R.nid++, c, r, s: R1.closed ? ((s % R1.len) + R1.len) % R1.len : s, d, x: q.x, y: q.y, z: q.z, by: i, on: R.t + (wait || 0), t: R.t }; if (R.drops.length > 40) gone(R.drops[0], ""); R.drops.push(x); ev("drop", x.id, c, r, +x.s.toFixed(2), +d.toFixed(2), i, wait || 0); return x; };
    const gone = (x, why) => { const i = R.drops.indexOf(x), j = R.shots.indexOf(x); if (i >= 0) R.drops.splice(i, 1); if (j >= 0) R.shots.splice(j, 1); ev("gone", x.id, why || ""); };
    R.gone = gone;

    function touchDrops() {
      for (let a = R.drops.length - 1; a >= 0; a--) {
        const x = R.drops[a]; if (!x || x.on > R.t) continue; const honey = x.c === "honig"; if (honey && R.auth && R.t - x.t > 18) { gone(x, "old"); continue; }
        for (const k of R.karts) {
          if (!k.own && !R.auth) continue; if (k.i === x.by && R.t - x.t < 0.9) continue; if (k.ghost > 0) continue; if (honey) { // a puddle: it stays, and whoever drives through it sticks for a moment
            if (k.own && !k.air && k.honey <= 0.2 && k.star <= 0 && k.auto <= 0 && k.resc <= 0 && (k.x - x.x) ** 2 + (k.z - x.z) ** 2 < 7.3 && Math.abs(k.y - x.y) < 1.6) { if (k.honey <= 0) ev("sticky", k.i); k.honey = 1.3; } continue; }
          const rad = k.own ? 1.5 : 1.05;
          if (Math.abs(k.x - x.x) > rad || Math.abs(k.z - x.z) > rad || Math.abs(k.y - x.y) > 1.6 || k.resc > 0) continue;
          if (R.auth) { gone(x, "hit"); hurt(k, "spin", x.by); } else { if (k.imm <= 0 || k.star > 0) { R.drops.splice(a, 1); hurt(k, "spin", x.by); R.out.push(["gone", x.id, "hit"]); if (R.ask) R.ask("drop", x.id); } }
          break;
        }
      }
    }
    // things that fly run along the ribbon; the browser runs the same from the last thing it heard
    R.moveShot = (x, dt) => {
      let R1 = T.ribs[x.r]; x.life -= dt;
      if (x.free && x.c !== "flummi") { x.s += x.v * dt; x.d += x.vd * dt; x.h = 0.9 + (x.c === "netz" || x.c === "farbe" ? 1.1 : 0.2) * Math.sin(Math.PI * clamp(1 - x.life / (x.l0 || 1), 0, 1)); const i = T.idx(R1, x.s); if (R1.ground[i] && Math.abs(x.d) > R1.hw[i] + R1.sh[i] - 0.3 && (x.d < 0 ? R1.el[i] : R1.er[i])) x.wall = true; }
      else if (x.c === "flummi") { x.s += x.v * dt; x.d += x.vd * dt; const i = T.idx(R1, x.s), lim = R1.hw[i] + R1.sh[i] - 0.5; if (Math.abs(x.d) > lim && x.vd * x.d > 0) { if (R1.ground[i] && !(x.d < 0 ? R1.el[i] : R1.er[i])) x.life = Math.min(x.life, 0.15); else { x.d = Math.sign(x.d) * lim; x.vd = -x.vd; x.q++; x.v *= 0.99; } } }
      else if (x.c === "bumerang") { // out, and from a second later on back to whoever threw it
        const k = by(x.by), gap = wrap(T.ms(k.r, k.s) - T.ms(x.r, x.s), T.len);
        if (x.life > 7.95) x.s += x.v * dt; else { if (x.r !== k.r && Math.abs(gap) < 45) { x.r = k.r; R1 = T.ribs[x.r]; x.s = k.s - gap; if (!R1.closed) x.s = clamp(x.s, 0, R1.len - 0.1); } const v = Math.max(gap > 0 ? vc * 2 : vc * 0.9, 12) * dt; x.s += clamp(gap, -v, v); x.d += clamp(k.d - x.d, -12 * dt, 12 * dt); }
      } else {
        const k = x.to >= 0 ? by(x.to) : null, dir = 1; if (x.wait > 0) x.wait -= dt;
        if (k && !k.fin) {
          const gap = wrap(T.ms(k.r, k.s) - T.ms(x.r, x.s), T.len); if (x.r !== k.r && Math.abs(gap) < 45) { x.r = k.r; R1 = T.ribs[x.r]; x.s = k.s - gap; if (!R1.closed) x.s = clamp(x.s, 0, R1.len - 0.1); }
          const over = x.c === "wolke" && Math.abs(gap) < 3; if (over) { x.s += clamp(gap, -60 * dt, 60 * dt); x.hang = (x.hang || 0) + dt; } else { const v = x.v * dt; x.s += gap > 0 && gap < v ? gap : gap < -20 && gap > -60 ? 0 : v; }
          x.d += clamp(k.d - x.d, -14 * dt, 14 * dt);
        } else x.s += x.v * dt * dir;
      }
      if (R1.closed) x.s = ((x.s % R1.len) + R1.len) % R1.len; else if (x.s > R1.len - 0.5 || x.s < 0) { const m = x.s < 0 ? R1.m0 : R1.m1; x.r = 0; x.s = m % T.len; }
    };
    function flyShots(dt) {
      for (let a = R.shots.length - 1; a >= 0; a--) {
        const x = R.shots[a]; R.moveShot(x, dt); if (!R.auth) { if (x.life < -1) R.shots.splice(a, 1); continue; }
        const q = T.place(x.r, x.s, x.d, x.h, B); let end = x.life <= 0 || x.q > 9; if (x.c === "bumerang" && x.life < 7.95 && (by(x.by).x - q.x) ** 2 + (by(x.by).z - q.z) ** 2 < 6) { gone(x, "back"); continue; }
        if (x.c === "wolke") { if (x.hang > 1.25) { ev("strike", +q.px.toFixed(1), +q.py.toFixed(1), +q.pz.toFixed(1)); for (const k of R.karts) if ((k.x - q.px) ** 2 + (k.y - q.py) ** 2 + (k.z - q.pz) ** 2 < 49) hurt(k, "zap", x.by); end = true; } }
        else if (x.free && x.c !== "flummi") { let hit = null; for (const k of R.karts) if (k.i !== x.by && k.resc <= 0 && k.ghost <= 0 && (k.x - q.x) ** 2 + (k.y - q.y) ** 2 + (k.z - q.z) ** 2 < (x.c === "netz" ? 7 : x.c === "haken" ? 6 : 4.2)) { hit = k; break; } if (hit) { struck(x, hit); continue; } if (x.wall) end = true; if (end && x.c === "feuer") { bang(x); continue; } }
        else for (const k of R.karts) {
          if (k.resc > 0 || k.ghost > 0 || (k.i === x.by && (x.life > 8 || x.c === "bumerang"))) continue; const dd = (k.x - q.x) ** 2 + (k.y - q.y) ** 2 + (k.z - q.z) ** 2;
          if (dd < (x.c === "hummel" && k.i === x.to ? 6 : 3.2)) { hurt(k, "spin", x.by); if (x.c !== "bumerang") end = true; break; }
        }
        if (!end && x.c !== "wolke" && x.c !== "bumerang") for (const y of R.drops) if (y.on <= R.t && y.c !== "honig" && (y.x - q.x) ** 2 + (y.y - q.y) ** 2 + (y.z - q.z) ** 2 < 3) { gone(y, "hit"); end = true; break; } // a banana stops a ball or a bee
        if (end) gone(x, "hit");
      }
    }

    // ---------- karts among each other ----------
    function push() {
      const l = R.karts;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = l[i], b = l[j]; if ((!a.own && !b.own && !R.auth) || a.resc > 0 || b.resc > 0 || a.ghost > 0 || b.ghost > 0 || a.gun || b.gun) continue;
        const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d2 = x * x + y * y + z * z; if (d2 > 5 || d2 < 1e-6) continue;
        if (R.auth) { const sa = a.star > 0 || a.auto > 0, sb = b.star > 0 || b.auto > 0; if (sa !== sb) { hurt(sa ? b : a, "spin", sa ? i : j); continue; } }
        if (d2 > 3.8 || a.auto > 0 || b.auto > 0) continue;
        const dd = sq(d2), m = (1.95 - dd) / dd, ka = a.st.kg * (a.small > 0 ? 0.5 : 1), kb = b.st.kg * (b.small > 0 ? 0.5 : 1), fa = kb / (ka + kb), fb = 1 - fa, p = 4.5 / dd;
        const da = a.hx * x + a.hy * y + a.hz * z; // mostly sideways: a kart behind should not stop the one in front
        if (a.own) { a.x -= x * m * fa; a.z -= z * m * fa; a.px -= x * p * fa; a.pz -= z * p * fa; if (da > dd * 0.8 && a.v > b.v) a.v = Math.max(b.v, a.v - 3); }
        if (b.own) { b.x += x * m * fb; b.z += z * m * fb; b.px += x * p * fb; b.pz += z * p * fb; if (da < -dd * 0.8 && b.v > a.v) b.v = Math.max(a.v, b.v - 3); }
        if (R.t - (a.bumpT || 0) > 0.35) { a.bumpT = R.t; ev("bump", i, j); }
      }
    }

    // ---------- the computer drives ----------
    const inp0 = { st: 0, gas: true, brake: false, dr: false, up: 0, keep: true, f: 1 };
    const kAhead = (R1, s, a, b) => { let t = 0, c = 0; for (let e = a; e <= b; e += 3) { t += R1.k[T.idx(R1, s + e)]; c++; } return t / c; };
    function think(k, dt) {
      const S = SKILL[k.lv] || SKILL[2], R1 = T.ribs[k.r], I = inp0; I.gas = true; I.brake = false; I.up = 0; I.dr = false;
      // not all equally fast, and nobody runs away from the players or loses touch for good
      const ref = R.pace; I.f = k.done ? 0.86 : S.v * k.tun * (1 - clamp((k.prog - ref) / 260, -1, 1) * S.band);
      k.wob += dt * (0.5 + 0.2 * (k.i % 3)); const look = 7 + Math.max(4, k.v) * 0.44;
      if (!k.way && k.r === 0 && !k.done) for (let w = 1; w < T.ribs.length; w++) { if (shut(w)) continue; const W = T.ribs[w], a = wrap(W.m0 - k.s, T.len); if (a > 0 && a < 34 && k.asked !== w * 1000 + k.lap) { k.asked = w * 1000 + k.lap; const fast = W.surf[Math.floor(W.n / 2)] !== 2 || (k.item && /chili|disco/.test(k.item)); if (fast && rnd() < 0.25 + 0.2 * k.lv) k.way = w; } }
      let aim, slow = false; if (k.glide) { let b = 60, up = 0.12; for (const c of T.rings) { const a = wrap(c.s - k.s, T.len); if (a > 2 && a < b) { b = a; up = clamp((c.h - 0.9 - k.h) * 0.35, -1, 1); } } I.up = k.lv > 1 || k.i % 2 ? up : 0; }
      if (k.way && k.r === 0) { const W = T.ribs[k.way], a = wrap(k.s - W.m0, T.len); if (a > W.fork + 20) { k.way = 0; } else aim = T.place(k.way, Math.max(0, a + look), 0, 0, A); }
      if (k.way && k.r === k.way) { k.wayIn = true; } else if (k.wayIn) { k.way = 0; k.wayIn = false; }
      if (!aim) {
        let r = k.r, s = k.s + look; if (r && s > R1.len - 0.5) { s = R1.m1 + (s - R1.len); r = 0; }
        const X = T.ribs[r], i = T.idx(X, s), room = X.hw[i] - 1.4; let d = X.line[i] * (0.65 + 0.12 * k.lv) + Math.sin(k.wob + k.i * 1.7) * S.wob;
        d = clamp(d + (k.i % 2 ? 0.8 : -0.8), -room, room);
        if (!k.item && R.items && !k.done) { let best = 1e9, bd = 0; for (const b of T.boxes) if (b.r === r) { const a = wrap(b.s - k.s, T.len); if (a > 3 && a < 40) { const e = b.d + T.sway(b, R.t + a / Math.max(8, k.v)), c = Math.abs(e - k.d) + a * 0.05; if (c < best) { best = c; bd = e; } } } if (best < 1e9) d = bd; }
        // around what lies or moves on the road
        const dodge = (a, dd, rad) => { if (a > 1 && a < look + 9 && Math.abs(dd - d) < rad) d = clamp(dd + (d >= dd ? rad : -rad), -room - 1, room + 1); };
        if (k.lv > 1 || (k.i + k.lap) % 2) { for (const x of R.drops) if (x.r === k.r) dodge(wrap(x.s - k.s, T.len), x.d, 2.4); for (const z of T.hazards) if (z.r === k.r && Math.abs(wrap(z.s - k.s, T.len)) < 90) { const h = R.hazardAt(z, R.t + (look / Math.max(8, k.v)), HZ); if (z.lift) continue;
            const a = wrap(h[0] - k.s, T.len); if (z.k === "slide") { if (h[3] && a > -46 && a < 14) d = -h[5] * room * 0.72; } else if (z.k === "gate") { if (a > 0 && a < 60) d = -h[5] * room * 0.6; } else if (z.k === "spin") { if (a > -3 && a < 30 + 14 * k.lv) d = (k.d + d >= 0 ? 1 : -1) * Math.min(room + 0.4, (z.arm || 4.6) + 1.8); } else if (z.k === "pass") { if (h[3] && a > 2 && a < 24 && !k.air && Math.abs(h[1] - k.d) < hullOf(z)[1] + 5) slow = true; } else if (h[3] || z.k === "stomp") dodge(a, h[1], hullOf(z)[1] + 1.9); }
          for (const z of T.zones) if (k.r === 0 && z.k !== "ice" && on(z.act)) { const a = wrap(k.s - z.s, T.len); if (a > -look - 10 && a < z.l && Math.abs(d - z.d) < z.w + 1) d = z.d >= 0 ? Math.max(-room, z.d - z.w - 1.6) : Math.min(room, z.d + z.w + 1.6); }
          for (const p of T.jumps) if (p.r === k.r && !p.act) { const a = wrap(p.s - k.s, T.len); if (a > 2 && a < 44 && (k.i + k.lap + p.s) % 3 > 1) d = p.d; } }
        aim = T.place(r, s, d, 0, A);
      }
      const x = aim.x - k.x, y = aim.y - k.y, z = aim.z - k.z, r1 = k.hy * k.uz - k.hz * k.uy, r2 = k.hz * k.ux - k.hx * k.uz, r3 = k.hx * k.uy - k.hy * k.ux;
      const ang = Math.atan2(x * r1 + y * r2 + z * r3, x * k.hx + y * k.hy + z * k.hz), kp = 2 * Math.sin(clamp(ang, -1.4, 1.4)) / Math.max(6, sq(x * x + y * y + z * z));
      const off = k.way && k.r === 0, ka = off ? 0 : kAhead(R1, k.s, 4, 26); // off: it goes straight on where the road bends
      if (k.drift) {
        // hold it while the bend goes on; let go when it ends, when the turbo is as good as this driver waits for, or before the inner edge
        const need = kp * k.drift, on = off ? 0 : kAhead(R1, k.s, 3, 21) * k.drift, room = R1.hw[k.seg] - k.d * k.drift;
        I.st = k.drift * clamp((need - DK) / (need > DK ? DI : DO) + (room < 2.2 ? -0.8 : 0), -1, 1); I.dr = true;
        if (on < 1 / 110 || (need < 0.002 && room < 3) || need < -0.02 || (k.stage >= S.stage && on < 1 / 48)) I.dr = false;
      } else {
        I.st = clamp(kp * (8 + 15.5 * clamp(k.v / vc, 0, 1)) * 1.25, -1, 1); k.dT -= dt;
        if (!k.air && k.hh <= 0 && Math.abs(ka) > 1 / 41 && k.v > vc * 0.6 && k.dT <= 0 && R1.hw[k.seg] - k.d * Math.sign(ka) > 5) { if (rnd() < S.drift) { I.dr = true; k.hold = Math.sign(ka); k.dT = 0.5; } else k.dT = 2; }
        if (k.hold && (k.hop || I.dr)) { I.dr = true; if (I.st * k.hold < 0.25) I.st = 0.25 * k.hold; } else k.hold = 0;
        if (slow && k.v > 9) { I.gas = false; I.brake = true; }
        if (Math.abs(ang) > 1.2 && k.v > 12) { I.gas = false; I.brake = true; }
        if (k.air && k.airT < 0.1 && k.lv > 1 && !k.trick && rnd() < 0.12 * k.lv) I.dr = true;
      }
      if (k.v < 2 && R.t > 3 && free(k)) { k.stuck += dt; if (k.stuck > 2) { fall(k); k.stuck = 0; } } else k.stuck = 0;
      if (R.auth && !R.duo && k.item && k.roll <= 0 && !k.done && free(k)) items(k, S, ka, dt);
      return I;
    }
    function items(k, S, ka, dt) {
      k.useT += dt; if (k.useT < 0.4 + ((k.i * 7 + k.lap * 3) % 5) * 0.2 * S.wait) return;
      const late = k.useT > S.wait * 3.2, c = k.item, near = (a, b, w) => R.karts.some((j) => j !== k && !j.fin && j.prog - k.prog > a && j.prog - k.prog < b && Math.abs(j.d - k.d) < w), straight = Math.abs(ka) < 1 / 90 && !k.air;
      if (c === "chili" || c === "chili3") { if ((straight || k.rough) && k.bt <= 0) R.use(k); }
      else if (c === "banane" || c === "honig") { if (near(-22, -3, 6) || late) R.use(k, true); }
      else if (c === "bumerang") { if ((near(4, 34, 3) && straight) || late) R.use(k, false); }
      else if (c === "hupe") { if (near(-7, 7, 7) || R.shots.some((x) => x.to === k.i && k.lv > 1) || late) R.use(k); }
      else if (c === "flummi") { if (near(5, 38, 2.6) && straight) R.use(k, false); else if (near(-26, -5, 2) && k.lv > 1) R.use(k, true); else if (late) R.use(k, false); }
      else if (c === "blase") { if (k.lv > 2 ? R.shots.some((x) => x.to === k.i) || late : k.useT > 2) R.use(k); }
      else if (c === "rakete" || c === "disco") { if (!k.air) R.use(k); }
      else R.use(k, false);
    }

    // ---------- karts driven somewhere else ----------
    R.pack = (k) => {
      const b = (k.air ? 1 : 0) | (k.glide ? 2 : 0) | (k.drift > 0 ? 4 : k.drift < 0 ? 8 : 0) | (k.stage << 4) | (k.bt > 0 ? 64 : 0) | (k.spin > 0 ? 128 : 0) | (k.small > 0 ? 256 : 0) | (k.star > 0 ? 512 : 0) | (k.shield > 0 ? 1024 : 0) | (k.auto > 0 ? 2048 : 0) | (k.resc > 0 ? 4096 : 0) | (k.fin || k.done ? 8192 : 0) | (k.rough ? 16384 : 0) | (k.crush > 0 ? 32768 : 0) | (k.trick ? 65536 : 0) | (k.brake ? 131072 : 0) | (k.pie > 0 ? 262144 : 0) | (k.ghost > 0 ? 524288 : 0);
      return [k.r, Math.round(k.s * 100) / 100, Math.round(k.d * 100) / 100, Math.round(k.h * 100) / 100, Math.round(k.al * 1000) / 1000, Math.round(k.v * 10) / 10, b, Math.round(k.steer * 100) / 100, k.coins, Math.round(k.prog * 10) / 10];
    };
    R.packGun = (k) => [k.item2 ? CODE.indexOf(k.item2) + 1 : 0, k.cnt2, Math.round(k.aim * 100) / 100, Math.round(k.lean * 10) / 10, (k.parry > 0 ? 1 : 0) | (k.umb > 0 ? 2 : 0) | (k.mag > 0 ? 4 : 0) | (k.beam > 0 ? 8 : 0) | (k.heart > 0 ? 16 : 0) | (k.net > 0 ? 32 : 0) | (k.pull > 0 ? 64 : 0) | (k.chill > 0 ? 128 : 0), k.pull > 0 ? k.pullTo : -1];
    // own: my kart, mine: I sit in the back and know my own aim best
    R.readGun = (k, a, mine) => { k.item2 = a[0] ? CODE[a[0] - 1] : ""; k.cnt2 = a[1]; if (!mine) { k.aim = a[2]; k.lean = a[3]; } const b = a[4]; k.parry = b & 1 ? 0.2 : 0; k.umb = b & 2 ? 0.3 : 0; k.mag = b & 4 ? 0.3 : 0; k.beam = b & 8 ? 0.3 : 0; k.heart = b & 16 ? 0.3 : 0; if (!k.own) { k.net = b & 32 ? 0.3 : 0; k.pull = b & 64 ? 0.3 : 0; k.pullTo = a[5]; k.chill = b & 128 ? 0.3 : 0; } };
    // a = what pack sent, age = how old it is (s). Shown is where the kart is by now; what was wrong before melts away
    R.read = (k, a, age, full) => {
      const R1 = T.ribs[a[0]], was = k.heard && k.r === a[0] ? [k.s + k.es, k.d + k.ed, k.h + k.eh, k.al + k.ea] : null, b = a[6];
      k.heard = true; k.r = a[0]; k.v = a[5]; k.steer = a[7]; k.coins = a[8]; k.air = !!(b & 1); k.glide = !!(b & 2); k.drift = b & 4 ? 1 : b & 8 ? -1 : 0; k.stage = (b >> 4) & 3; k.bt = b & 64 ? 0.3 : 0; k.rough = !!(b & 16384); k.brake = !!(b & 131072); k.trick = b & 65536 ? 1 : 0;
      const on = (f, bit, t) => { if (b & bit) { if (k[f] <= 0.12) k[f] = t; } else k[f] = 0; }; on("spin", 128, 0.6); on("crush", 32768, 0.6); on("resc", 4096, 0.4); if (full) { on("small", 256, 0.6); on("star", 512, 0.6); on("shield", 1024, 0.6); on("auto", 2048, 0.4); on("pie", 262144, 0.6); } on("ghost", 524288, 0.6);
      k.gun = k.air && k.r === 0 && T.ribs[0].gun[T.idx(M, a[1])] ? 1 : 0; const st = b & 4096 ? 0 : k.v * age; let s = a[1] + Math.cos(a[4]) * st; if (R1.closed) s = ((s % R1.len) + R1.len) % R1.len; else s = clamp(s, 0, R1.len);
      k.s = s; k.d = a[2] + Math.sin(a[4]) * st; k.h = a[3]; k.al = a[4]; k.prog = a[9] + Math.cos(a[4]) * st;
      if (was) { const e = R1.closed ? wrap(was[0] - s, R1.len) : was[0] - s; if (Math.abs(e) < 14) { k.es = e; k.ed = was[1] - k.d; k.eh = was[2] - k.h; k.ea = Math.atan2(Math.sin(was[3] - k.al), Math.cos(was[3] - k.al)); } else k.es = k.ed = k.eh = k.ea = 0; } else k.es = k.ed = k.eh = k.ea = 0;
      set(k);
    };
    function set(k) {
      if (k.gun && k.r === 0) { const i = T.idx(M, k.s); if (M.gun[i]) k.h = 0.3 + T.arc(i, k.s); else k.gun = 0; }
      const q = T.place(k.r, k.s + k.es, k.d + k.ed, Math.max(k.h + k.eh, k.air ? -30 : 0), A), al = k.al + k.ea, c = Math.cos(al), s = Math.sin(al); k.seg = q.i; k.x = q.x; k.y = q.y; k.z = q.z;
      k.hx = q.tx * c + q.rx * s; k.hy = q.ty * c + q.ry * s; k.hz = q.tz * c + q.rz * s; const up = !k.air || T.ribs[k.r].sticky[q.i]; const w = up ? 1 : 0.1; k.ux += (( up ? q.ux : 0) - k.ux) * w; k.uy += ((up ? q.uy : 1) - k.uy) * w; k.uz += ((up ? q.uz : 0) - k.uz) * w; level(k); k.lap = Math.floor(k.prog / T.len) + 1;
    }
    function coast(k, dt) {
      const R1 = T.ribs[k.r]; if (k.resc <= 0) { const m = k.v * dt; k.s += Math.cos(k.al) * m; k.prog += Math.cos(k.al) * m; const lim = R1.hw[k.seg] + R1.sh[k.seg]; k.d = clamp(k.d + Math.sin(k.al) * m, -lim, lim); if (R1.closed) k.s = ((k.s % R1.len) + R1.len) % R1.len; else if (k.s > R1.len) { k.r = 0; k.s = R1.m1 % T.len; } if (k.drift) k.al += bend(k) * m - R1.k[k.seg] * m; }
      const e = Math.min(1, dt * 7); k.es -= k.es * e; k.ed -= k.ed * e; k.eh -= k.eh * e; k.ea -= k.ea * e; set(k);
      for (const f of ["spin", "crush", "imm", "small", "star", "shield", "ghost", "auto", "pie", "bt"]) if (k[f] > 0) k[f] = Math.max(0, k[f] - dt); if (k.roll > 0) k.roll = Math.max(0, k.roll - dt);
      k.look += ((k.drift ? k.drift * (0.46 + 0.16 * k.steer * k.drift) : k.steer * 0.1) - k.look) * Math.min(1, dt * 9);
    }

    // ---------- what the server tells (online, in a browser) ----------
    R.hear = (e) => {
      const [t, a, b, c] = e, me = R.karts[R.me], mine = me && me.own;
      if (t === "box") { if (b === R.me && R.boxT[a] > R.t) return; R.boxT[a] = R.t + 1.6; }
      else if (t === "item" && c === 1) { const k = R.karts[a]; k.item2 = b; k.cnt2 = COUNT[b] || 1; }
      else if (t === "fx") { const k = R.karts[a]; if (k && FX[b] !== undefined || b === "coin") doFx(k, b, c); }
      else if (t === "parry") { const k = R.karts[a]; k.imm = Math.max(k.imm, 0.5); }
      else if (t === "item") { const k = R.karts[a]; k.item = b; k.cnt = COUNT[b] || 1; k.roll = R.duo ? 0.9 : 1.5; }
      else if (t === "use") { if (a === R.me && mine) return; }                                 // done already, when I pressed
      else if (t === "drop") R.drops.push(place(a, b, c, e[4], e[5], e[6], e[7]));
      else if (t === "gone") { const i = R.drops.findIndex((x) => x.id === a), j = R.shots.findIndex((x) => x.id === a); if (i < 0 && j < 0) return; const x = i >= 0 ? R.drops[i] : R.shots[j], q = i >= 0 ? x : T.place(x.r, x.s, x.d, x.h, {}); if (i >= 0) R.drops.splice(i, 1); else R.shots.splice(j, 1); e = ["gone", a, b, q.x, q.y, q.z, x.c]; }
      else if (t === "hit") { if (a === R.me && mine) { me.shield = 0; hurt(me, b, c); return; } }
      else if (t === "block") { if (a === R.me && mine) { me.shield = 0; me.imm = Math.max(me.imm, 0.8); } }
      else if (t === "fin") { const k = R.karts[a]; k.fin = b; k.done = true; k.item = ""; places(); }
      else if (t === "zap") { if (mine && a !== R.me) shrink(me, a); }
      else if (t === "steal") { R.karts[b].item = ""; R.karts[b].cnt = 0; }
      else if (t === "pie") { for (const i of b) R.karts[i].pie = 5; }
      else if (t === "close") R.closeAt = R.t + a;
      else if (t === "act") R.actT[a] = b;
      R.out.push(e);
    };
    const place = (id, c, r, s, d, by1, wait) => { const q = T.place(r, s, d, 0, B); return { id, c, r, s, d, x: q.x, y: q.y, z: q.z, by: by1, on: R.t + (wait || 0), t: R.t }; };
    R.lay = (l) => { R.drops = l.map((x) => place(x[0], x[1], x[2], x[3], x[4], x[5], 0)); };
    R.fly = (l, age) => { R.shots = l.map((x) => { const y = { id: x[0], c: x[1], r: x[2], s: x[3], d: x[4], h: x[5], v: x[6], vd: x[7], by: x[8], to: x[9], life: x[10], q: 0, wait: 0, ...(x[11] ? { free: true, l0: x[11] } : {}) }; if (age > 0) R.moveShot(y, Math.min(0.3, age)); return y; }); };

    // ---------- places, end of the race ----------
    function places() {
      R.order = R.karts.map((k) => k.i).sort((a, b) => { const p = R.karts[a], q = R.karts[b]; return p.fin || q.fin ? (p.fin || 1e9) - (q.fin || 1e9) : q.prog - p.prog; });
      R.order.forEach((i, p) => { R.karts[i].place = p + 1; });
      let h = -1e9, l = -1e9; for (const k of R.karts) { if (!k.bot && !k.fin && k.prog > h) h = k.prog; if (!k.fin && k.prog > l) l = k.prog; } R.pace = h > -1e9 ? h : l - 25;
    }
    R.places = places;
    const goal = () => T.len * R.laps;
    function finish() {
      let left = 0, humans = 0;
      for (const k of R.karts) {
        if (!k.fin && k.prog >= goal() && R.auth) { k.fin = Math.max(0.01, R.t - (k.prog - goal()) / Math.max(5, k.v)); k.done = true; if (k.own) k.bot0 = true; k.item = ""; places(); ev("fin", k.i, +k.fin.toFixed(3), k.place); }
        else if (!k.fin && k.prog >= goal() && k.own && !k.done) { k.done = true; k.item = ""; ev("goal", k.i); }
        if (!k.fin) { left++; if (!k.bot) humans++; }
      }
      if (!R.auth || R.over) return;
      const f = R.n - left; if (f && !R.closeAt && f >= Math.ceil(R.n / 2)) { R.closeAt = R.t + 45; if (humans) ev("close", 45); }
      if (!R.endAt && (left === 0 || (humans === 0 && R.karts.some((k) => !k.bot)))) R.endAt = R.t + 4;
      if ((R.endAt && R.t >= R.endAt) || (R.closeAt && R.t >= R.closeAt) || R.t > 600) R.over = true;
    }
    // who came where; whoever is still driving gets the time he would have needed
    R.result = () => { places(); return R.order.map((i) => { const k = R.karts[i], rest = Math.max(0, goal() - k.prog); return { i, time: k.fin || Math.max(R.t, 1) + rest / (vc * 0.9), fin: !!k.fin || (k.bot && !R.closeAt) || (k.bot && !k.fin && R.t < R.closeAt) }; }).sort((a, b) => (b.fin - a.fin) || a.time - b.time); };

    // ---------- one step of 1/60 s ----------
    // inputs: { [kart]: { st, gas, brake, dr, up } } for the karts driven here by people
    const still = { st: 0, gas: false, brake: false, dr: false };
    R.step = (inputs) => {
      if (R.trace) for (const k of R.karts) { const q = k.o || (k.o = {}); q.x = k.x; q.y = k.y; q.z = k.z; q.hx = k.hx; q.hy = k.hy; q.hz = k.hz; q.ux = k.ux; q.uy = k.uy; q.uz = k.uz; } // for pictures between two steps
      R.t += DT;
      if (R.t < 0) { // the lights: gas (or the hop button) at the right moment gives a flying start
        for (const k of R.karts) if (k.own && !k.bot) { const a = inputs && inputs[k.i], on = !!a && (a.go !== undefined ? a.go : a.gas); if (on && !k.revOn) k.rev = R.t; if (!on) k.rev = 0; k.revOn = on; }
        return;
      }
      if (!R.gone1) { R.gone1 = true; ev("go"); for (const k of R.karts) if (k.own) { if (k.bot) { if (rnd() < 0.2 * k.lv) boost(k, 0.8, 1.25, "start"); } else if (k.rev && k.rev > -1.25) boost(k, k.rev > -0.75 ? 1.2 : 0.8, 1.32, "start"); else if (k.rev && k.rev < -2.2 && !k.noStall) { k.stall = 0.8; ev("stall", k.i); } } }
      for (const k of R.karts) {
        if (!k.own) { coast(k, DT); continue; }
        drive(k, k.bot || k.done ? think(k, DT) : (inputs && inputs[k.i]) || still, DT);
      }
      push(); touchDrops(); flyShots(DT); if (R.duo && R.auth) duoStep(DT);
      if ((R.tick = (R.tick || 0) + 1) % 6 === 0 || !R.order.length) places();
      if (R.auth && T.def.acts) for (const a of [1, 2]) if (R.actT[a] > 1e8 && R.karts.some((k) => k.prog > goal() * a / 3)) { R.actT[a] = R.t + 3; ev("act", a, +R.actT[a].toFixed(2)); } // three seconds of warning
      if (R.trace && T.def.acts) for (const a of [1, 2]) if (R.t >= R.actT[a] && R.told2 !== a && (R.told2 || 0) < a) { R.told2 = a; ev("boom", a); }
      finish();
    };
    places();
    return R;
  }

  return { HULL, HALF, hullOf, create, DT, SPEED, speedOf, KARTS, ITEMS, CODE, NET, STAGE, SKILL, DUO, COUNT, wrap };
});
