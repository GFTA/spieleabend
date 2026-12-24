// Billard engine (8-Ball and 9-Ball). Pure state + rules, shared by the browser (single player) and the Node server (online).
// No DOM, no I/O. How balls move is in physics.js; here is who may shoot, what a shot means, and the computer player.
//
// S.balls[n] is [x, y] or null (in a pocket), n = 0 is the white. A shot is worked out at once; the event carries where the balls
// lay and how the white was hit, and every browser plays the same film from it (S.busy: until when that takes).
// Sides: in 8-Ball two of them (with 3 or 4 players: teams, seats 0+2 against 1+3), in 9-Ball everybody plays for themselves.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./physics.js"), require("../../shared/avatars.js"));
  else root.BillardGame = factory(root.BillardPhysics, root.SAAvatars);
})(typeof self !== "undefined" ? self : this, function (P, AV) {
  "use strict";

  const MAX_PLAYERS = 4;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben"];
  const AVATARS = AV.AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const KINDS = { 8: "8-Ball", 9: "9-Ball" };
  const AIDS = { 0: "Minimal", 1: "Kurz", 2: "Lang" };
  const GROUPS = { v: "die Vollen", h: "die Halben" };
  const INTRO = 1100; // the others see the cue swing before the balls roll

  const has = (o, k) => (typeof k === "number" || typeof k === "string") && k !== "" && Object.prototype.hasOwnProperty.call(o, k);
  const normGoal = (n) => ([1, 2, 3, 5].includes(+n) ? +n : 1);
  const normKind = (n) => (has(KINDS, n) ? +n : 8);
  const normAid = (n) => (has(AIDS, n) ? +n : 1);
  const normLevel = (n) => (has(LEVELS, n) ? +n : 2);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every computer got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const groupOf = (n) => (n >= 1 && n <= 7 ? "v" : n >= 9 ? "h" : null);

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // ---------- game flow ----------
  // players: [{ name, bot, avatar }]; goal: rounds to win; kind: 8 or 9; aid: how long the aiming line is; level: computer strength
  function newGame(players, goal, kind, aid, level) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, lvl: 1 + rand(3), avatar: avatarOf(p, i), wins: 0 })),
      goal: normGoal(goal), kind: normKind(kind), aid: normAid(aid), level: normLevel(level),
      round: 0, starter: 0, log: [], last: null
    };
    S.starter = rand(sides(S));
    startRound(S);
    return S;
  }
  const sides = (S) => (S.kind === 8 ? 2 : S.players.length);
  const sideOf = (S, pi) => (S.kind === 8 ? pi % 2 : pi);
  const crew = (S, side) => S.players.map((_, i) => i).filter((i) => sideOf(S, i) === side && !S.players[i].out);
  const crewName = (S, side) => crew(S, side).map((i) => S.players[i].name).join(" und ") || S.players[side].name;

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // the balls in their triangle or diamond, with a hair of air between them: no two breaks are the same
  function rack(kind) {
    const balls = new Array(kind === 8 ? 16 : 10).fill(null), d = 2 * P.R + 0.0007, air = () => (Math.random() - 0.5) * 0.0006;
    const put = (n, row, c, inRow) => { balls[n] = [P.round5(P.FOOT + row * d * 0.8661 + air()), P.round5(P.H / 2 + (c - (inRow - 1) / 2) * d + air())]; };
    if (kind === 8) {
      const v = shuffle([1, 2, 3, 4, 5, 6, 7]), h = shuffle([9, 10, 11, 12, 13, 14, 15]), corners = shuffle([v.pop(), h.pop()]), rest = shuffle(v.concat(h));
      for (let row = 0; row < 5; row++) for (let c = 0; c <= row; c++)
        put(row === 2 && c === 1 ? 8 : row === 4 && c === 0 ? corners[0] : row === 4 && c === 4 ? corners[1] : rest.pop(), row, c, row + 1);
    } else {
      const rest = shuffle([2, 3, 4, 5, 6, 7, 8]);
      [1, 2, 3, 2, 1].forEach((k, row) => { for (let c = 0; c < k; c++) put(row === 0 ? 1 : row === 2 && c === 1 ? 9 : rest.pop(), row, c, k); });
    }
    balls[0] = [P.round5(P.HEAD - 0.06), P.H / 2];
    return balls;
  }

  function startRound(S) {
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, also not after a rematch: view() sends it as `rid`
    S.round++;
    S.phase = "play";
    S.last = null;
    S.log = [];
    S.turn = 0; S.shots = 0; S.busy = 0;
    S.balls = rack(S.kind);
    S.groups = [null, null];          // 8-Ball: "v" (1-7) or "h" (9-15) per side, null while the table is open
    S.brk = true;                     // the next shot is the break
    S.players.forEach((p) => { p.out = false; p.shots = 0; p.pots = 0; });
    S.rot = new Array(sides(S)).fill(0); // whose turn it is within a team
    const first = S.starter % sides(S);
    S.starter = (first + 1) % sides(S);
    beginTurn(S, first, "break");
    log(S, `Runde ${S.round}: ${S.players[S.cur].name} stößt an.`);
  }

  // hand: the white may be moved before the shot: null, "break" (behind the head string) or "any"
  function beginTurn(S, side, hand) {
    const c = crew(S, side);
    S.cur = c[S.rot[side] % c.length];
    S.turn++;
    S.hand = hand || null;
  }
  function passTurn(S, hand) {
    const n = sides(S), side = sideOf(S, S.cur);
    S.rot[side]++;
    for (let k = 1; k <= n; k++) if (crew(S, (side + k) % n).length) return beginTurn(S, (side + k) % n, hand);
  }

  function endRound(S, side, why, events) {
    const team = S.players.map((_, i) => i).filter((i) => sideOf(S, i) === side);
    for (const i of team) S.players[i].wins++;
    const over = S.players[team[0]].wins >= S.goal;
    S.phase = "roundEnd";
    S.cur = -1;
    S.hand = null;
    S.last = { winners: team, side, over, why, moves: S.shots };
    log(S, `${team.map((i) => S.players[i].name).join(" und ")} ${team.length > 1 ? "gewinnen" : "gewinnt"} ${over ? "das Spiel" : "die Runde"}!`);
    events.push({ t: "end", winners: team });
  }

  // ---------- rules of a shot ----------
  const left = (balls, g) => balls.reduce((n, b, i) => n + (b && groupOf(i) === g ? 1 : 0), 0);
  // the balls the white has to touch first
  function targets(S, side) {
    if (S.kind === 9) { for (let i = 1; i <= 9; i++) if (S.balls[i]) return [i]; return []; }
    const g = S.groups[side], all = [];
    for (let i = 1; i <= 15; i++) if (S.balls[i] && (g ? groupOf(i) === g : i !== 8)) all.push(i);
    return all.length ? all : S.balls[8] ? [8] : [];
  }

  // what a finished shot means, without changing anything: { foul, win, lose, spot (ball that comes back), group, go (same player again) }
  function judge(S, side, o) {
    const pots = o.pots.map((x) => x.n), scratch = pots.includes(0), own = pots.filter((n) => n), aim = targets(S, side), brk = S.brk;
    let foul = "";
    if (scratch) foul = "Die Weiße ist gefallen.";
    else if (!o.first) foul = "Keine Kugel getroffen.";
    else if (!aim.includes(o.first)) { if (S.kind === 9 || !brk) foul = S.kind === 9 ? `Zuerst muss die ${aim[0]} getroffen werden.` : `Zuerst die ${o.first} getroffen.`; }
    else if (!own.length && !o.rail && !brk) foul = "Keine Bande nach dem Treffer.";
    const r = { foul, win: false, lose: false, spot: 0, group: null, go: false };
    if (S.kind === 9) {
      if (own.includes(9)) { if (foul) r.spot = 9; else r.win = true; }
      r.go = !foul && own.length > 0;
      return r;
    }
    const g = S.groups[side];
    if (own.includes(8)) {
      if (brk) r.spot = 8;
      else if (!foul && g && aim[0] === 8) r.win = true;
      else { r.lose = true; r.early = aim[0] !== 8; } // too early, or with a foul on the last shot
      if (!brk) return r;
    }
    if (foul) return r;
    const colour = own.filter((n) => n !== 8);
    if (brk) { r.go = own.length > 0; return r; }
    if (!g && colour.length) r.group = groupOf(colour[0]);
    const mine = g || r.group;
    r.go = colour.some((n) => groupOf(n) === mine);
    return r;
  }

  const num = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi; // NaN fails both
  const list = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : String(a[0]));

  // Apply an action by player `pi`. Returns { ok, error?, events }.
  // Actions: {t:"shot", dx, dy, p, sx, sy, x?, y?} {t:"giveup"} {t:"skip"} {t:"next"}
  //   (dx, dy) the direction, p how hard (0..1), (sx, sy) where the white is hit (-1..1, right and up), (x, y) where it was put (ball in hand)
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const me = S.players[pi];
    if (!me) return fail("Unbekannter Spieler.");
    if (!a || typeof a !== "object" || typeof a.t !== "string") return fail("Unbekannte Aktion.");

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      if (S.last && S.last.over) { S.players.forEach((p) => { p.wins = 0; }); S.round = 0; }
      startRound(S);
      return ok();
    }
    if (S.phase !== "play") return fail("Gerade ist niemand dran.");
    if (a.t === "skip") { // the host moves on when the current player is away
      log(S, `${S.players[S.cur].name} wird übersprungen.`);
      events.push({ t: "skip", pi: S.cur });
      passTurn(S, S.hand);
      return ok();
    }
    if (a.t === "giveup") { // a partner plays on alone; the last side at the table wins
      if (me.out) return fail("Du hast schon aufgegeben.");
      log(S, `${me.name} gibt auf.`);
      events.push({ t: "giveup", pi });
      me.out = true;
      const alive = [];
      for (let s = 0; s < sides(S); s++) if (crew(S, s).length) alive.push(s);
      if (alive.length < 2) endRound(S, alive.length ? alive[0] : 0, "giveup", events);
      else if (S.cur === pi) passTurn(S, S.hand);
      return ok();
    }
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
    if (a.t !== "shot") return fail("Unbekannte Aktion.");

    if (!num(a.dx, -2, 2) || !num(a.dy, -2, 2) || !num(a.p, 0, 1) || !num(a.sx, -1, 1) || !num(a.sy, -1, 1)) return fail("Dieser Stoß geht nicht.");
    const len = Math.sqrt(a.dx * a.dx + a.dy * a.dy);
    if (len < 0.5 || a.sx * a.sx + a.sy * a.sy > 1.0001) return fail("Dieser Stoß geht nicht.");
    const from = S.balls.map((b) => (b ? b.slice() : null));
    if (a.x !== undefined || a.y !== undefined) {
      if (!S.hand) return fail("Die Weiße liegt fest.");
      if (!num(a.x, 0, P.W) || !num(a.y, 0, P.H) || !P.free(from, P.round5(a.x), P.round5(a.y), S.hand === "break")) return fail("Da kann die Weiße nicht liegen.");
      from[0] = [P.round5(a.x), P.round5(a.y)];
    }

    const shot = { dx: a.dx / len, dy: a.dy / len, p: a.p, sx: a.sx, sy: a.sy }, side = sideOf(S, pi);
    const o = P.run(from, shot), r = judge(S, side, o), wasBreak = S.brk, own = o.pots.map((x) => x.n).filter((n) => n);
    S.balls = o.balls;
    S.brk = false;
    S.shots++; me.shots++;
    if (!r.foul) me.pots += own.length;
    S.busy = Date.now() + INTRO + o.ms;
    if (r.spot) S.balls[r.spot] = P.nearest(S.balls, P.FOOT, P.H / 2, false, r.spot);
    if (!S.balls[0]) S.balls[0] = P.nearest(S.balls, P.HEAD, P.H / 2, false);
    events.push({ t: "shot", pi, from, shot, ms: o.ms, pots: o.pots.map((x) => x.n), foul: r.foul, spot: r.spot, brk: wasBreak });
    if (own.length) log(S, `${me.name} versenkt die ${list(own)}.`);
    else if (!r.foul) log(S, wasBreak ? `${me.name} stößt an.` : `${me.name} trifft die ${o.first}, nichts fällt.`);
    if (r.foul) log(S, `Foul von ${me.name}: ${r.foul}`);
    if (r.spot) log(S, `Die ${r.spot} kommt zurück auf den Tisch.`);

    if (r.win) { endRound(S, side, S.kind === 9 ? "nine" : "eight", events); return ok(); }
    if (r.lose) { endRound(S, 1 - side, r.early ? "early" : "eightfoul", events); return ok(); }
    if (r.group) {
      S.groups[side] = r.group; S.groups[1 - side] = r.group === "v" ? "h" : "v";
      log(S, `${crewName(S, side)} ${crew(S, side).length > 1 ? "spielen" : "spielt"} ${GROUPS[r.group]}.`);
      events.push({ t: "group", side, g: r.group });
    }
    if (r.go) { S.turn++; S.hand = null; }
    else passTurn(S, r.foul ? "any" : null);
    return ok();
  }

  // ---------- computer player ----------
  // It looks for straight pots (white -> ball -> pocket), plays the best few of them on its own copy of the table, takes the one that leaves
  // the best next shot, and then its hand shakes a little, more or less with its strength.
  const SKILL = { 1: { sims: 2, err: 0.09, pow: 0.22 }, 2: { sims: 4, err: 0.048, pow: 0.15 }, 3: { sims: 12, err: 0.011, pow: 0.05 } }; // err: how far the aim is off (radians), pow: how far the force
  function clear(balls, x1, y1, x2, y2, skipA, skipB) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1e-9, ux = dx / len, uy = dy / len;
    for (let i = 0; i < balls.length; i++) {
      if (!balls[i] || i === skipA || i === skipB) continue;
      const ox = balls[i][0] - x1, oy = balls[i][1] - y1, along = ox * ux + oy * uy;
      if (along < 0 || along > len + P.R) continue;
      if (Math.abs(ox * uy - oy * ux) < 2 * P.R - 0.0005) return false;
    }
    return true;
  }
  // every pot that is there: { n, gx, gy (where the white has to be at the contact), dx, dy, d1, d2, cut, ease }
  function potsFrom(balls, aims, x, y) {
    const out = [];
    for (const n of aims) {
      const [bx, by] = balls[n];
      for (const q of P.POCKETS) {
        let tx = q.ax - bx, ty = q.ay - by;
        const d2 = Math.sqrt(tx * tx + ty * ty) || 1e-9;
        tx /= d2; ty /= d2;
        if (q.side && Math.abs(ty) < 0.55) continue; // too flat for a side pocket
        const gx = bx - tx * 2 * P.R, gy = by - ty * 2 * P.R;
        if (gx < P.R || gx > P.W - P.R || gy < P.R || gy > P.H - P.R) continue;
        let dx = gx - x, dy = gy - y;
        const d1 = Math.sqrt(dx * dx + dy * dy);
        if (d1 > 1e-6) { dx /= d1; dy /= d1; } else { dx = tx; dy = ty; }
        const cut = dx * tx + dy * ty;
        if (cut < 0.22 || !clear(balls, x, y, gx, gy, 0, n) || !clear(balls, bx, by, q.ax, q.ay, 0, n)) continue;
        out.push({ n, gx, gy, dx, dy, tx, ty, d1, d2, cut, ease: cut * (q.side ? 0.8 : 1) / ((0.15 + d1) * (0.12 + d2)) });
      }
    }
    return out.sort((a, b) => b.ease - a.ease);
  }
  // how the table looks for a side: 0 (nothing to pot) .. 1 (a gift)
  function chance(S, side, balls) {
    const T = Object.assign({}, S, { balls }), c = potsFrom(balls, targets(T, side), balls[0][0], balls[0][1])[0];
    return c ? Math.min(1, c.ease / 6) : 0;
  }
  function rate(S, side, o) {
    const r = judge(S, side, o);
    if (r.win) return 100;
    if (r.lose) return -100;
    if (r.foul) return -12;
    const T = Object.assign({}, S, { balls: o.balls, groups: r.group ? (side ? [r.group === "v" ? "h" : "v", r.group] : [r.group, r.group === "v" ? "h" : "v"]) : S.groups });
    if (r.go) return 10 + 5 * chance(T, side, o.balls);
    return -5 * chance(T, (side + 1) % sides(S), o.balls);
  }
  const shake = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2 / 1.7; // about a normal distribution

  function botMove(S, pi) {
    if (S.phase !== "play" || S.cur !== pi) return null;
    const k = SKILL[lvOf(S, pi)], side = sideOf(S, pi), aims = targets(S, side);
    const stroke = (dx, dy, p, sx, sy, at) => {
      const e = k.err * shake(), l = Math.sqrt(1 + e * e), m = { t: "shot", dx: (dx - dy * e) / l, dy: (dy + dx * e) / l, p: Math.max(0.05, Math.min(1, p * (1 + k.pow * shake()))), sx: sx || 0, sy: sy || 0 };
      if (at) { m.x = at[0]; m.y = at[1]; }
      return m;
    };
    if (S.brk) {
      const at = P.nearest(S.balls, P.HEAD - 0.02, P.H / 2 + (Math.random() - 0.5) * 0.4, true), rx = S.balls[S.kind === 9 ? 1 : 0], ax = (S.kind === 9 ? rx[0] : P.FOOT) - at[0], ay = P.H / 2 - at[1], l = Math.sqrt(ax * ax + ay * ay);
      return stroke(ax / l, ay / l, 1, 0, 0, at);
    }

    // ball in hand: put the white behind the easiest pots, one or two hands away
    let spots = [[S.balls[0], false]];
    if (S.hand) {
      const far = S.balls.slice(); far[0] = null;
      const seen = [];
      for (const n of aims) for (const q of P.POCKETS) {
        let tx = q.ax - S.balls[n][0], ty = q.ay - S.balls[n][1];
        const d = Math.sqrt(tx * tx + ty * ty) || 1e-9; tx /= d; ty /= d;
        if ((q.side && Math.abs(ty) < 0.55) || !clear(far, S.balls[n][0], S.balls[n][1], q.ax, q.ay, 0, n)) continue;
        for (const back of [0.3, 0.18]) {
          const x = P.round5(S.balls[n][0] - tx * back), y = P.round5(S.balls[n][1] - ty * back);
          if (P.free(far, x, y, false)) { const c = potsFrom(far, [n], x, y)[0]; if (c) seen.push([[x, y], c.ease]); }
        }
      }
      seen.sort((a, b) => b[1] - a[1]);
      if (seen.length) spots = seen.slice(0, 4).map((x) => [x[0], true]);
    }

    // the easiest pots, each played with two or three strokes
    const tries = [];
    for (const [at, moved] of spots) {
      const B = S.balls.slice(); B[0] = at;
      for (const c of potsFrom(B, aims, at[0], at[1]).slice(0, 5)) tries.push({ c, B, at: moved ? at : null });
    }
    tries.sort((a, b) => b.c.ease - a.c.ease);
    let best = null, sims = 0;
    const options = [[1, 0], [1.35, -0.6], [1.2, 0.5]];
    outer: for (const [f, sy] of options) for (const { c, B, at } of tries.slice(0, 5)) {
      if (sims++ >= k.sims) break outer;
      const v = Math.min(6, (0.92 + 1.34 * c.d2 + 0.67 * c.d1) / Math.max(0.35, c.cut) * f), p = P.powerOf(v);
      const o = P.run(B, { dx: c.dx, dy: c.dy, p, sx: 0, sy }), score = rate(S, side, o) + Math.min(3, c.ease) * 1.5;
      if (!best || score > best.score) best = { score, m: [c.dx, c.dy, p, 0, sy, at] };
    }
    if (best && best.score > 0) return stroke(...best.m);

    // nothing to pot: reach a legal ball, straight or over a cushion, and leave the others little
    const B = S.balls, w = B[0], legal = [], N = 90, off = Math.random() * 6.2832;
    for (const n of aims) {
      const dx = B[n][0] - w[0], dy = B[n][1] - w[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
      for (const e of [0, 0.6, -0.6]) { // full, or half a ball to the side
        const ex = dx - dy / l * e * P.R * 2, ey = dy + dx / l * e * P.R * 2, el = Math.sqrt(ex * ex + ey * ey), h = P.aim(B, w[0], w[1], ex / el, ey / el);
        if (h.hit === n) legal.push([ex / el, ey / el, 0.35 + 0.14 * l]);
      }
    }
    if (legal.length < 2) for (let i = 0; i < N; i++) {
      const dx = Math.cos(off + i / N * 6.2832), dy = Math.sin(off + i / N * 6.2832);
      if (aims.includes(P.run(B, { dx, dy, p: 0.52, sx: 0, sy: 0 }, true).first)) legal.push([dx, dy, 0.52]);
    }
    shuffle(legal);
    for (const [dx, dy, p] of legal.slice(0, Math.max(2, k.sims >> 1))) {
      const score = rate(S, side, P.run(B, { dx, dy, p, sx: 0, sy: 0 }));
      if (!best || score > best.score) best = { score, m: [dx, dy, p, 0, 0, null] };
    }
    if (best) return stroke(...best.m);
    const n = aims[0] || 0, dx = n ? B[n][0] - w[0] : 1, dy = n ? B[n][1] - w[1] : 0, l = Math.sqrt(dx * dx + dy * dy) || 1;
    return stroke(dx / l, dy / l, 0.4, 0, 0, null);
  }

  // when the computer shoots: after the last balls have come to rest on everybody's screen, plus a moment to think
  function botPlan(S, now) {
    if (S.phase !== "play" || !S.players[S.cur] || !S.players[S.cur].bot) return null;
    const rest = Math.max(0, Math.min(30000, (S.busy || 0) - (now || Date.now())));
    return { pi: S.cur, key: `bot:${S.uid}:${S.turn}:${S.shots}`, delay: rest + 900 + (S.shots * 377) % 700 };
  }

  // the live aim of the player on turn, passed on to the others: [dx, dy, p, sx, sy, x, y] or null
  function checkAim(S, pi, v) {
    if (S.phase !== "play" || S.cur !== pi || !Array.isArray(v) || v.length !== 7) return null;
    if (!num(v[0], -1.01, 1.01) || !num(v[1], -1.01, 1.01) || !num(v[2], 0, 1) || !num(v[3], -1, 1) || !num(v[4], -1, 1) || !num(v[5], 0, P.W) || !num(v[6], 0, P.H)) return null;
    return v.slice();
  }

  // Everything on the table is public; pi only marks who "me" is.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1, side = S.cur >= 0 ? sideOf(S, S.cur) : -1;
    return {
      me, phase: S.phase, cur: S.cur, turn: S.turn, shots: S.shots, round: S.round, rid: S.uid, goal: S.goal, kind: S.kind, aid: S.aid, level: S.level,
      balls: S.balls.map((b) => (b ? b.slice() : null)), hand: S.hand, brk: S.brk, groups: S.groups.slice(), aims: side >= 0 ? targets(S, side) : [],
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, side: sideOf(S, i), out: !!p.out, shots: p.shots, pots: p.pots })),
      log: S.log.slice(), last: S.last, nextStarter: crew(S, S.starter % sides(S))[0] || 0
    };
  }

  return {
    MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, KINDS, AIDS, GROUPS, INTRO, normGoal, normKind, normAid, normLevel, groupOf, left,
    newGame, startRound, act, judge, targets, botMove, botPlan, checkAim, view
  };
});
