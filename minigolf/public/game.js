// Minigolf engine. Pure state + rules, shared by the browser (single player) and the Node server (online). No DOM, no I/O.
// How the ball rolls is in physics.js, what a hole is in course.js, which holes there are in holes.js.
//
// Everybody plays the same hole at the same time, balls do not touch each other. A stroke is worked out at once; the event carries where
// the ball lay, how it was hit and at which step of the hole's clock (k), and every browser plays the same film from it. Until the film is over
// (p.free) the next stroke has to wait.
//
// S.stage: "hole" (S.t0 = when its clock began, S.limitAt = when it closes) or "pause" (the score card between two holes, until S.nextAt).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"), require("./physics.js"), require("./holes.js"), require("../../shared/avatars.js"));
  else root.MinigolfGame = factory(root.MinigolfCourse, root.MinigolfPhysics, root.MinigolfHoles, root.SAAvatars);
})(typeof self !== "undefined" ? self : this, function (C, P, H, AV) {
  "use strict";

  const MAX_PLAYERS = 8;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Mega Max", "Laser Lea"];
  const AVATARS = AV.AVATARS;
  const BOT_AVATAR = AV.BOT; // the robot
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const COURSES = Object.assign({ mix: "Bunt gemischt" }, H.WORLDS);
  const KINDS = { 0: "Gebaut", 1: "Gewürfelt" };
  const HOLES = [3, 6, 9, 18], LIMITS = [60, 90, 120, 180, 0];
  const MAX = 10;                 // after this many strokes a hole is over; without the cup it counts one more
  const INTRO = 3200;             // the flight over a new hole
  const PAUSE = 9000;             // how long the score card stays between two holes
  const LATE = 0.24 * 900;        // a stroke may name a step this far away from the server's own clock (the way through the net)

  const has = (o, k) => (typeof k === "number" || typeof k === "string") && k !== "" && Object.prototype.hasOwnProperty.call(o, k);
  const normCourse = (n) => (typeof n === "string" && has(COURSES, n) ? n : "mix");
  const normKind = (n) => (has(KINDS, n) ? +n : 0);
  const normHoles = (n) => (HOLES.includes(+n) ? +n : 6);
  const normLimit = (n) => (n != null && n !== "" && LIMITS.includes(+n) ? +n : 90);
  const normLevel = (n) => (has(LEVELS, n) ? +n : 2);
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const lvOf = (S, pi) => S.level || S.players[pi].lvl || 2; // 0 = random: every computer got its own strength
  const rand = (n) => Math.floor(Math.random() * n);
  const num = (v, a, b) => typeof v === "number" && v >= a && v <= b;
  const sum = (l) => l.reduce((a, b) => a + b, 0);

  function log(S, msg) { S.log.push(msg); if (S.log.length > 60) S.log.shift(); }

  // ---------- game flow ----------
  function plan(course, kind, n) {
    const worlds = Object.keys(H.WORLDS).filter((w) => kind !== 1 || !H.DRAWN.has(w));
    for (let i = worlds.length - 1; i > 0; i--) { const j = rand(i + 1); [worlds[i], worlds[j]] = [worlds[j], worlds[i]]; }
    const list = [], used = new Set();
    for (let i = 0; i < n; i++) {
      const w = course === "mix" ? worlds[i % worlds.length] : course, hard = n > 1 ? i / (n - 1) : 0;
      if (kind === 1) { list.push(H.roll(w, hard, Math.random)); continue; }
      // every world lists its holes from easy to hard: take one near the right place. Which one differs from game to game, except when all of them are played
      const last = H.BUILT[w].length - 1, near = H.BUILT[w].map((h, j) => j).filter((j) => !used.has(w + j)).sort((a, b) => Math.abs(a - hard * last) - Math.abs(b - hard * last));
      const j = near[course !== "mix" && n > last ? 0 : rand(Math.min(3, near.length))];
      used.add(w + j);
      const h = H.BUILT[w][j];
      list.push({ w, n: h[0], c: h[1], p: h[2] });
    }
    if (course !== "mix" && kind !== 1) { const names = H.BUILT[course].map((h) => h[0]); list.sort((a, b) => names.indexOf(a.n) - names.indexOf(b.n)); }
    return list;
  }

  // players: [{ name, bot, avatar }]; course: a world or "mix"; holes: how many; limit: seconds per hole (0 = none); kind: built or rolled
  function newGame(players, course, holes, limit, level, kind) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, lvl: 1 + rand(3) })),
      course: normCourse(course), n: normHoles(holes), limit: normLimit(limit), level: normLevel(level), kind: normKind(kind), round: 0, log: [], last: null
    };
    if (H.DRAWN.has(S.course)) S.kind = 0;
    startRound(S);
    return S;
  }

  function startRound(S) {
    S.round++; S.phase = "play"; S.last = null; S.cur = -1; S.log = [];
    S.holes = plan(S.course, S.kind, S.n);
    for (const p of S.players) Object.assign(p, { scores: [], total: 0, out: false, aces: 0 });
    log(S, `${COURSES[S.course]}, ${S.n} Bahnen${S.kind ? ", frisch gewürfelt" : ""}.`);
    openHole(S, 0);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // last: the tutorial counts on the random numbers before it
  }

  const levelOf = (S) => C.compile(S.holes[S.h].c, S.holes[S.h].w);
  function openHole(S, h) {
    const now = Date.now();
    S.h = h; S.stage = "hole"; S.t0 = now; S.limitAt = S.limit ? now + INTRO + S.limit * 1000 : 0; S.nextAt = 0;
    const L = levelOf(S);
    S.players.forEach((p) => Object.assign(p, { at: [L.tee.x, L.tee.y + C.R, L.tee.z], strokes: 0, done: p.out, holed: false, ready: false, free: now, botAt: p.bot ? now + INTRO + rand(2500) : 0 }));
    log(S, `Bahn ${h + 1}: „${S.holes[h].n}“, Par ${S.holes[h].p}.`);
  }

  const inPlay = (S) => S.players.filter((p) => !p.out);
  const stepNow = (S) => Math.max(0, Math.floor((Date.now() - S.t0) * P.HZ / 1000));

  // a player is through with this hole
  function finish(S, p, score) { p.done = true; p.scores[S.h] = score; p.total = sum(p.scores); }
  function checkDone(S) {
    if (S.stage !== "hole" || !S.players.every((p) => p.done)) return;
    S.nextAt = Math.max(Date.now(), ...S.players.map((p) => p.free)) + 1600; // the last ball rolls to its end first
  }
  function closeHole(S, events) {
    for (const p of S.players) if (!p.done) finish(S, p, Math.min(MAX + 1, Math.max(p.strokes, S.holes[S.h].p) + 2));
    events.push({ t: "hole", h: S.h });
    const best = Math.min(...inPlay(S).map((p) => p.scores[S.h])), who = inPlay(S).filter((p) => p.scores[S.h] === best);
    log(S, `Bahn ${S.h + 1}: ${who.map((p) => p.name).join(", ")} mit ${best} ${best === 1 ? "Schlag" : "Schlägen"}.`);
    if (S.h + 1 >= S.n || (S.players.length > 1 && inPlay(S).length < 2) || !inPlay(S).length) { endRound(S, events); return; }
    S.stage = "pause"; S.nextAt = Date.now() + PAUSE; S.limitAt = 0;
    for (const p of S.players) p.ready = p.bot || p.out;
  }
  function endRound(S, events) {
    const list = inPlay(S), best = list.length ? Math.min(...list.map((p) => p.total)) : 0;
    let winners = S.players.map((p, i) => i).filter((i) => !S.players[i].out && S.players[i].total === best);
    const par = sum(S.holes.slice(0, S.h + 1).map((h) => h.p));
    if (S.players.length === 1 && best > par) winners = []; // alone you play against par
    S.phase = "roundEnd"; S.stage = "end"; S.nextAt = S.limitAt = 0;
    for (const i of winners) S.players[i].wins++;
    S.last = { winners, over: true, par, alone: S.players.length === 1 };
    log(S, winners.length ? `${winners.map((i) => S.players[i].name).join(" und ")} ${winners.length > 1 ? "gewinnen" : "gewinnt"} mit ${best} Schlägen (Par ${par}).` : `Runde vorbei: ${best} Schläge, Par ${par}.`);
    events.push({ t: "end", winners });
  }

  // the hole's own clock: time up, last ball in, the next hole begins
  function nextDeadline(S) {
    if (S.phase !== "play") return -1;
    const t = S.nextAt || (S.stage === "hole" ? S.limitAt : 0); // once the end of the hole is fixed, the time limit does not matter any more
    return t ? Math.max(0, t - Date.now()) : -1;
  }
  function tick(S) {
    const events = [], now = Date.now();
    if (S.phase !== "play") return events;
    if (S.stage === "hole") {
      if (S.nextAt && now >= S.nextAt) closeHole(S, events);
      else if (!S.nextAt && S.limitAt && now >= S.limitAt) {
        // balls that still roll may come to their end; whoever lies there has run out of time
        const late = Math.max(...S.players.map((p) => p.free));
        if (late > now) { S.nextAt = late + 1200; return [{ t: "time" }]; }
        events.push({ t: "time" }); closeHole(S, events);
      }
    } else if (S.stage === "pause" && now >= S.nextAt) { openHole(S, S.h + 1); events.push({ t: "open", h: S.h }); }
    return events;
  }
  // single player: the menu was open or the page closed, everything moves back by ms
  function shift(S, ms) {
    for (const k of ["t0", "limitAt", "nextAt"]) if (S[k]) S[k] += ms;
    for (const p of S.players) { p.free += ms; if (p.botAt) p.botAt += ms; }
  }

  // Actions: {t:"shot", dx, dz, p, k} (direction, power 0..1, step of the hole's clock), {t:"ready"} (score card seen), {t:"pick"} (pick up the ball,
  // the hole is over for me), {t:"giveup"}, {t:"skip", pi?} (host: close the hole for somebody, without pi for all the others), {t:"next"}
  function act(S, pi, a) {
    const events = [], fail = (error) => ({ ok: false, error, events: [] }), ok = () => ({ ok: true, events });
    const p = Number.isInteger(pi) ? S.players[pi] : null;
    if (!p) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      startRound(S); events.push({ t: "open", h: 0 });
      return ok();
    }
    if (S.phase !== "play") return fail("Die Runde ist vorbei.");

    if (a.t === "giveup") {
      if (p.out) return fail("Du bist schon raus.");
      p.out = true; p.ready = true; if (!p.done) finish(S, p, MAX + 1);
      log(S, `${p.name} gibt auf.`); events.push({ t: "giveup", pi });
      if (inPlay(S).length < (S.players.length > 1 ? 2 : 1)) endRound(S, events); else { checkDone(S); allReady(S, events); }
      return ok();
    }
    if (a.t === "ready") {
      if (S.stage !== "pause") return fail("Gerade ist keine Pause.");
      if (p.ready) return fail("Du bist schon bereit.");
      p.ready = true; events.push({ t: "ready", pi });
      allReady(S, events);
      return ok();
    }
    if (S.stage !== "hole") return fail("Gleich kommt die nächste Bahn.");

    if (a.t === "skip") {
      if (a.pi != null && !(Number.isInteger(a.pi) && S.players[a.pi])) return fail("Den Spieler gibt es nicht.");
      const list = S.players.map((q, i) => i).filter((i) => !S.players[i].done && (a.pi == null ? i !== pi : i === a.pi));
      if (!list.length) return fail("Alle sind schon fertig.");
      for (const i of list) { finish(S, S.players[i], MAX + 1); log(S, `${S.players[i].name} wird auf Bahn ${S.h + 1} übersprungen.`); events.push({ t: "skip", pi: i }); }
      checkDone(S);
      return ok();
    }
    if (p.done) return fail("Du bist mit dieser Bahn fertig.");
    if (a.t === "pick") {
      if (p.free > Date.now() + 300) return fail("Dein Ball rollt noch.");
      finish(S, p, MAX + 1); log(S, `${p.name} hebt den Ball auf.`); events.push({ t: "pick", pi });
      checkDone(S);
      return ok();
    }

    if (a.t === "wait") { // a computer looks at a gate that is shut just now and tries again in a moment
      if (!p.bot) return fail("Unbekannte Aktion.");
      p.waits = (p.waits || 0) + 1; p.botAt = Date.now() + 350; return ok();
    }
    if (a.t === "shot") {
      if (!num(a.dx, -1.01, 1.01) || !num(a.dz, -1.01, 1.01) || !num(a.p, 0, 1)) return fail("Ungültiger Schlag.");
      const l = Math.sqrt(a.dx * a.dx + a.dz * a.dz);
      if (l < 0.5) return fail("Ungültiger Schlag.");
      const now = Date.now(), mine = stepNow(S);
      if (!p.bot && p.free > now + 400) return fail("Dein Ball rollt noch.");
      if (S.nextAt && !S.players.every((q) => q.done)) return fail("Die Zeit ist um.");
      const k = Number.isInteger(a.k) && a.k >= 0 && Math.abs(a.k - mine) <= LATE ? a.k : mine;
      const d = { dx: a.dx / l, dz: a.dz / l, p: a.p }, L = levelOf(S), from = p.at, r = P.run(L, from, d, k);
      p.strokes++; p.waits = 0; p.at = r.at; p.free = S.t0 + (k + r.n) * 1000 / P.HZ;
      if (p.free < now) p.free = now;
      const ev = { t: "shot", pi, h: S.h, s: p.strokes, from, d, k, n: r.n, res: r.res, to: r.at };
      if (r.res === "in") {
        p.holed = true; if (p.strokes === 1) p.aces++;
        finish(S, p, p.strokes); ev.name = nameOf(p.strokes, S.holes[S.h].p);
        log(S, `${p.name}: Bahn ${S.h + 1} mit ${p.strokes} ${p.strokes === 1 ? "Schlag" : "Schlägen"}${ev.name ? ` (${ev.name})` : ""}.`);
      } else if (p.strokes >= MAX) { finish(S, p, MAX + 1); ev.max = true; log(S, `${p.name} schafft Bahn ${S.h + 1} nicht in ${MAX} Schlägen.`); }
      if (p.bot && !p.done) p.botAt = p.free + 900 + rand(2200);
      events.push(ev);
      checkDone(S);
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }
  function allReady(S, events) {
    if (S.stage !== "pause" || !S.players.every((p) => p.ready || p.bot || p.out)) return;
    openHole(S, S.h + 1); events.push({ t: "open", h: S.h });
  }

  function nameOf(n, par) {
    if (n === 1) return "Hole-in-one";
    const d = n - par;
    return d <= -3 ? "Albatros" : d === -2 ? "Eagle" : d === -1 ? "Birdie" : d === 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Doppelbogey" : "";
  }

  // ---------- computer player ----------
  // It tries strokes in its head (the real physics, from the step the clock shows now), takes the one that leaves the shortest way, and then
  // its hand shakes. sims: how many it tries, err: spread of the direction (radians), pow: spread of the power.
  const SKILL = { 1: { sims: 9, err: 0.075, pow: 0.15, trick: 0.1 }, 2: { sims: 18, err: 0.032, pow: 0.075, trick: 0.25 }, 3: { sims: 40, err: 0.009, pow: 0.024, trick: 0.5 } };
  const shake = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75; // about -2..2, mostly near 0

  function think(L, at, k, sims, trick) {
    const c = L.cellAt(at[0], at[2], at[1]), here = C.wayLeft(L, at[0], at[2], at[1]), aims = []; // here: how far it still is
    const n = c ? c.n : 0;
    if (L.free) { // a drawn hole: along the way to the cup, straight at the cup, and at the spots its strokes were designed for
      const to = (q, w) => { const x = q[0] - at[0], z = q[1] - at[2], d = Math.sqrt(x * x + z * z); if (d > 0.15) aims.push({ x: x / d, z: z / d, d, w }); };
      to(L.lead(at[0], at[2], at[1], 2.5), 3); to(L.lead(at[0], at[2], at[1], 5), 2); to([L.cup.x, L.cup.z], here < 4 ? 5 : 1.5); for (const q of L.free.hints) to(q, 1.5);
    } else {
    // the next four blocks on the way to the cup, and the first two of every other way that starts here
    const way = []; for (let i = n, w = 3; i >= 0 && w > 1; i = L.pieces[i].next, w -= 0.5) way.push([i, w, i !== n]);
    for (const f of L.forks) if (f.from === n || way[1] && f.from === way[1][0]) for (let i = f.first, w = 2.6; i >= f.first && i < f.first + 2 && i < L.pieces.length; i++, w -= 0.8) way.push([i, w, true]);
    for (const [i, w, on] of way) {
      const q = L.pieces[i], add = (t, w) => { const x = t[0] - at[0], z = t[1] - at[2], d = Math.sqrt(x * x + z * z); if (d > 0.15) aims.push({ x: x / d, z: z / d, d, w }); };
      if (i === L.end) add([L.cup.x, L.cup.z], 4);
      else { if (q.gate && !(q.split && c === q.split)) add(q.gate, 3); add(q.exit, w); if (on) add(q.in, 1.5); }
    }
    for (const q of L.items) if (q.k === "fence" && q.n === n && !q.p[3]) { // through the slot or around the end of a wall
      const e = (q.d + 1) % 4; for (const [u, w] of [[q.p[1], 1.2], [-q.p[0] - 0.4, 1.6], [q.p[0] + 0.4, 1.6]]) { const x = q.x + u * C.DX[e] - at[0], z = q.z + u * C.DZ[e] - at[2], d = Math.sqrt(x * x + z * z), on = x * C.DX[q.d] + z * C.DZ[q.d], o = L.cellAt(at[0] + x, at[2] + z, at[1]); if (d > 0.3 && on > 0.1 && on < 3.6 && o && o.n === n) aims.push({ x: x / d, z: z / d, d: d + 0.6, w: w }); }
    }
    for (const q of L.rails) if (q.fair && !q.pit && (q.n === n || way[1] && q.n === way[1][0])) { const x = q.gx - at[0], z = q.gz - at[2], d = Math.sqrt(x * x + z * z); if (d > 0.15) aims.push({ x: x / d, z: z / d, d: d + 3, w: 3 }); }
    if (trick) for (const q of L.rails) if (!q.fair && (q.k === "pipe" || q.k === "warp") && q.n >= n && q.n < n + 2) { const x = q.gx - at[0], z = q.gz - at[2], d = Math.sqrt(x * x + z * z); if (d > 0.15) aims.push({ x: x / d, z: z / d, d: d + 6, w: 5 }); }
    }
    if (!aims.length) aims.push({ x: C.DX[L.tee.d], z: C.DZ[L.tee.d], d: 3, w: 1 });
    const all = sum(aims.map((a) => a.w)), end = L.end;
    let best = null;
    for (let i = 0; i < sims; i++) {
      let a = aims[0], r = Math.random() * all; for (const x of aims) if ((r -= x.w) < 0) { a = x; break; }
      const lost = i > sims / 3 && best && best.score > here + 1, wide = lost ? 3 : Math.random() < 0.2 ? 0.7 : Math.random() < 0.6 ? 0.03 : 0.16, t = shake() * wide / 2, cs = Math.cos(t), sn = Math.sin(t);
      const reach = (L.free ? here < 5 : n === end) && Math.random() < 0.6 ? a.d + 0.4 : a.d * (0.9 + Math.random() * 1.6) + Math.random() * 3;
      const more = Math.random() < 0.35 ? Math.random() * 110 : 0, v = L.drag > 0.3 ? L.drag * 0.85 * reach + Math.sqrt(2 * L.roll * reach + more) : Math.sqrt(2 * (L.roll + 0.5) * reach + more); // about what it takes to get so far
      const d = { dx: a.x * cs - a.z * sn, dz: a.x * sn + a.z * cs, p: Math.max(0.03, Math.min(1, P.powerOf(v / L.kick))) };
      const o = P.run(L, at, d, k, 9 * P.HZ);
      if (o.short && !trick) continue;
      const score = o.res === "in" ? -5 + d.p * 0.5 : o.res === "out" ? here + 4 : C.wayLeft(L, o.at[0], o.at[2], o.at[1]) + 0.3;
      if (!best || score < best.score) best = { score, d };
      if (best.score < -4.6 && i > sims / 3) break;
    }
    if (best) best.d.gain = here - best.score; // how much nearer it hopes to get
    return best ? best.d : { dx: aims[0].x, dz: aims[0].z, p: 0.2 };
  }

  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || !p.bot || p.out || S.phase !== "play") return null;
    if (S.stage === "pause") return p.ready ? null : { t: "ready" };
    if (S.stage !== "hole" || p.done || (S.nextAt && !S.players.every((q) => q.done))) return null;
    const q = SKILL[lvOf(S, pi)], k = stepNow(S), d = think(levelOf(S), p.at, k, q.sims, Math.random() < q.trick);
    if (d.gain < 0.8 && levelOf(S).timed && (p.waits || 0) < 24) return { t: "wait" };
    const t = shake() * q.err, cs = Math.cos(t), sn = Math.sin(t);
    return { t: "shot", dx: d.dx * cs - d.dz * sn, dz: d.dx * sn + d.dz * cs, p: Math.max(0.02, Math.min(1, d.p * (1 + shake() * q.pow))), k };
  }

  // Which computer strikes next and when. Shared by the server (online) and the browser (single player).
  function botPlan(S) {
    if (!S || S.phase !== "play" || S.stage !== "hole" || S.nextAt) return null;
    let pi = -1;
    S.players.forEach((p, i) => { if (p.bot && !p.done && !p.out && (pi < 0 || (p.botAt || 0) < (S.players[pi].botAt || 0))) pi = i; });
    if (pi < 0) return null;
    const p = S.players[pi];
    return { pi, delay: Math.max(50, Math.max(p.botAt || 0, p.free + 500) - Date.now()), key: `bot:${S.uid}:${S.h}:${pi}:${p.strokes}:${p.waits || 0}` };
  }

  // Nothing is hidden; pi only marks who "me" is. The hole itself is one line of building blocks, the browser builds it from that.
  function view(S, pi) {
    const now = Date.now(), H1 = S.holes[S.h];
    return {
      me: S.players[pi] ? pi : -1, phase: S.phase, cur: -1, round: S.round, rid: S.uid, stage: S.stage, h: S.h, n: S.n,
      course: S.course, kind: S.kind, limit: S.limit, level: S.level,
      hole: { w: H1.w, n: H1.n, c: H1.c, p: H1.p }, pars: S.holes.map((h) => h.p),
      clock: now - S.t0, left: S.limitAt ? Math.max(0, S.limitAt - now) : null, wait: S.nextAt ? Math.max(0, S.nextAt - now) : null,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, out: !!p.out, at: p.at.slice(), strokes: p.strokes, done: p.done, holed: p.holed, ready: !!p.ready, scores: p.scores.slice(), total: p.total, aces: p.aces })),
      log: S.log.slice(), last: S.last
    };
  }

  return {
    MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, COURSES, KINDS, HOLES, LIMITS, MAX, INTRO, PAUSE,
    normCourse, normKind, normHoles, normLimit, normLevel, nameOf,
    newGame, startRound, act, tick, nextDeadline, shift, botMove, botPlan, think, view
  };
});
