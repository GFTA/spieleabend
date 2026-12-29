// What one hears on the minigolf course: recordings (tools/sounds.js cuts them, sound/CREDITS.txt names them), played by shared/audio.js.
// Calm on purpose (Artur, 2026-12-29): quiet music with pauses, birds, water and crickets around, the ball in front.
window.GolfSound = function (o) { // o: { on(), vol(), music() }
  "use strict";
  const FILES = "59f0aa74"; // changes with the files (tools/sounds.js writes it, a test compares)
  const P = window.MinigolfPhysics, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);
  const A = window.GameAudio({ ...o, files: FILES, cache: "minigolf-sound", level: { mus: 0.42, fx: 0.8, amb: 1 }, gap: [16, 34],
    same: { putt: ["putt1", "putt2", "putt3"], wood: ["wood1", "wood2", "wood3", "wood4"], stone: ["stone1", "stone2"], floor: ["floor1", "floor2"], splash: ["splash1", "splash2", "splash3"] } });
  const songs = (w) => [1, 2, 3, 4].map((n) => w + n);

  // ---------- the ball ----------
  let world = "", L = null, ear = null; // ear: { x, y, z, yaw } where the listener is (the ball looked at) and which way it looks
  // how loud and from which side something at (x, y, z) is; far: from how many units on it is gone
  const SIDE = [0, 0];
  function hear(x, y, z, far) { if (!ear) { SIDE[0] = SIDE[1] = 0; return SIDE; } const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); SIDE[0] = clamp(1.12 - d / far, 0, 1) ** 1.6; SIDE[1] = clamp((dx * Math.cos(ear.yaw) + dz * Math.sin(ear.yaw)) / Math.max(3, d), -1, 1) * 0.8; return SIDE; }
  const FX = {
    putt(p) { if (p > 0.82) A.play("swing", { v: 0.95 }); else A.play("putt", { v: 0.22 + 0.75 * p, rate: 0.93 + 0.14 * p, cut: 1800 + 7000 * p }); },
    wall(v) { const a = clamp(v / 8, 0, 1); A.play(world === "tempel" ? "stone" : "wood", { v: 0.12 + 0.75 * a ** 0.8, rate: 0.92 + 0.16 * a, cut: 1500 + 7000 * a }); },
    mover(v) { FX.wall(v); }, floor(v) { const a = clamp(v / 6, 0, 1); A.play("floor", { v: 0.1 + 0.7 * a, cut: 1200 + 4000 * a }); },
    cup: () => A.play("cup", { v: 0.95 }), rim: () => A.play("rim", { v: 0.5 }), bump: () => A.play("spring", { v: 0.8 }), hop: () => A.play("boing", { v: 0.85 }), pit: () => A.play("pipe", { v: 0.75 }), warp2: () => A.play("out", { v: 0.7 }),
    loop: () => A.play("whoosh", { v: 0.8 }), whirl: () => A.play("splash", { v: 0.35, rate: 0.8 }), portal: () => A.play("portal", { v: 0.8 }), belt: () => A.play("gate", { v: 0.35, rate: 1.2 }), board: () => A.play("clunk", { v: 0.7 }), scoop: () => A.play("scoop", { v: 0.8 }), tip: () => A.play("out", { v: 0.5, rate: 0.8 }),
    cannon: () => A.play("fuse", { v: 0.7 }), fire: () => A.play("cannon", { v: 0.8 }), geyser: () => A.play("geyser", { v: 0.8 }), plate: () => A.play("stone", { v: 0.8 }), sand: () => A.play("sand", { v: 0.6 }),
    // off the course: what is down there decides (wet: water, lava, else grass and leaves)
    out(kind) { A.play(kind === "lava" ? "lava" : kind === "wet" ? "splash" : "drop", { v: 0.75 }); }, open: () => A.play("gate", { v: 0.6 })
  };
  // S: the running film of the ball one looks at, or null
  function ball(S) {
    let roll = 0, wood = 0, rate = 1, swirl = 0, brook = 0;
    if (S && !S.res && !S.sunk) {
      const v = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz), q = S.rail;
      if (q) { if (q.k === "cart") { wood = clamp(0.35 + (S.sv || 0) / 14, 0, 0.9); rate = 0.7 + clamp((S.sv || 0) / 12, 0, 0.7); } else if (q.k === "lift" || q.k === "raft") brook = 0.5; else if (q.k === "loop") { wood = 0.4; rate = 1.3; } }
      else if (S.on) { const g = clamp(v / 9, 0, 1), reg = floor(S); if (reg) { wood = 0.55 * g ** 0.8; rate = 0.75 + 0.6 * g; } else { roll = 0.34 * g ** 0.9; rate = 0.7 + 0.65 * g; } if (S.flow) brook = 0.55; if (S.boost && S.boost.k === "whirl") swirl = 0.7; }
    }
    A.hold("roll", "roll", roll, rate); A.hold("plank", "plank", wood, rate); A.hold("swirl", "swirl", swirl); A.hold("ride", "brook", brook);
  }
  // does it roll over boards (or stone) instead of felt?
  const HARD = { "kick": 1, bridge: 1, plank: 1, trunk: 1, bark: 1, bone: 1, turn: 1, ledge: 1, roof: 1 };
  function floor(S) { if (!L) return false; const i = Math.floor((S.x + 1) / 2) - L.gx, j = Math.floor((S.z + 1) / 2) - L.gz; if (i < 0 || j < 0 || i >= L.gw || j >= L.gh) return false; const g = L.grid[j * L.gw + i], l = g.cs || (g.c ? [g.c] : []); for (const c of l) { const r = c.reg; if (r && (r.wood || HARD[r.look]) && r.has && r.has(S.x, S.z) && Math.abs(r.height(S.x, S.z)[0] - S.y) < 0.2) return true; } return false; }

  // ---------- what moves beside the ball ----------
  // look: [sound, how loud, how fast, moments of its round (0..1)]
  const MOVE = { door: ["gate", 0.5, 0.8, [0.25, 0.75]], sack: ["rope", 0.8, 1, [0, 0.5]], gate: ["thump", 0.7, 0.9, [0.53]], barrel: ["thump", 0.35, 1.2, [0]], capstan: ["creak", 0.6, 1, [0, 0.5]], arm: ["slap", 0.7, 1, [0.53]], chest: ["thump", 0.8, 1.2, [0.53]], port: ["thump", 0.7, 1, [0.53]], jaw: ["press", 0.6, 1.2, [0.53]], star: ["chime", 0.7, 1, [0.53]], broom: ["sweep", 0.6, 1.3, [0, 0.5]], boulder: ["press", 0.5, 0.8, [0]], steam: ["hiss", 0.8, 1, [0.97]], axe: ["sweep", 0.9, 0.9, [0, 0.5]], slab: ["press", 0.8, 0.9, [0.53]], dart: ["fly", 0.35, 1.5, [0]], mill: ["creak", 0.7, 0.7, [0.1, 0.6]] };
  let ks = -1, spots = [], humT = 0;
  function stage(level) { // a new hole: where are the water wheel, the brook, the lava?
    L = level; ks = -1; spots = []; if (!L) return; const F = L.free;
    for (const q of L.rails) if (q.k === "lift") spots.push(["mill", "mill", q.gx, q.gy + 0.6, q.gz, 0.55, 13]); // it plays with the wheel only
    for (const m of L.mats) if (m.k === "lava" || m.k === "flood") spots.push(["lava", "bubble", m.x, m.y, m.z, 0.5, 9]); else if (m.k === "geyser") spots.push(["steam", "bubble", m.x, m.y, m.z, 0.4, 6]); else if (m.k === "whirl") spots.push(["whirl", "swirl", m.x, m.y, m.z, 0.45, 9]); else if (m.k === "tide") spots.push(["surf", "swirl", m.x, m.y, m.z, 0.3, 9]);
    for (const f of F.floors) if (f.flow || f.look === "water" || f.look === "river") { let x = 0, z = 0, n = 0; for (const p of f.out || []) { x += p[0]; z += p[1]; n++; } if (n) { x /= n; z /= n; spots.push(["water", "brook", x, (f.hi + f.lo) / 2 || 0, z, 0.4, 9]); } }
    for (const m of L.movers) if (m.k === "mill") spots.push(["wind", "rumble", m.x, m.y + 1, m.z, 0.22, 10]);
  }
  const VOICES = ["mill", "lava", "steam", "whirl", "surf", "water", "wind"];
  function around(k, ms) {
    if ((humT -= ms) <= 0) { humT = 90; for (const key of VOICES) { let g = 0, p = 0, name = ""; for (const s of spots) if (s[0] === key) { const h = hear(s[2], s[3], s[4], s[6]); if (h[0] * s[5] > g || !name) { g = h[0] * s[5]; p = h[1]; name = s[1]; } } if (name) A.hold("at-" + key, name, g, 1, p); else A.hold("at-" + key, "", 0); } }
    const k0 = ks; ks = k; if (k0 < 0 || k <= k0 || k - k0 > 120 || !L.free) return;
    L.movers.forEach((m, i) => { const w = MOVE[(L.free.movers[i] || {}).look] || MOVE[m.k]; if (!w) return; const h = hear(m.x, m.y, m.z, 9); if (h[0] < 0.03) return; const v = h[0], pan = h[1], a = m.ph + k0 / P.HZ * m.f, b = m.ph + k / P.HZ * m.f; for (const t of w[3]) if (Math.floor(a - t) !== Math.floor(b - t)) A.play(w[0], { v: v * w[1], rate: w[2], pan }); });
  }
  // ---------- now and then something far away ----------
  const FAR = { muehltal: [["rooster", 0.35], ["cows", 0.4], ["church", 0.3]], pirat: [["gull", 0.5], ["gull", 0.35], ["rope", 0.5], ["horn", 0.25]], zauber: [["owl", 0.4], ["owl", 0.25], ["chime", 0.3], ["frog", 0.3]], tempel: [["piha", 0.45], ["piha", 0.3], ["gong", 0.3], ["stones", 0.3]] };
  let farT = 9000;
  function frame(e, S, k, ms) { // e: ear, S: the film of the ball looked at, k: the hole's clock
    if (!A.live()) return; ear = e; ball(S); if (L) around(k, ms);
    if ((farT -= ms) < 0) { farT = rnd(18, 45) * 1000; const l = FAR[world]; if (l) { const f = l[Math.floor(Math.random() * l.length)]; A.play(f[0], { v: f[1], pan: rnd(-0.8, 0.8) }); } }
  }
  return {
    play: A.play, fx: (k, ...a) => { if (FX[k]) FX[k](...a); }, frame, quiet: () => { A.quiet(); },
    // a hole of this world is played
    place(w, level) { stage(level); if (w === world) return; world = w; A.around(w); A.radio(songs(w)); farT = rnd(10, 25) * 1000; },
    off() { world = ""; stage(null); A.quiet(); A.around(""); A.radio([]); },
    end: () => A.jingle("end"), load: A.load, get state() { return { ...A.state, world, spots, ear }; }
  };
};
