// Roulette engine (European wheel, one zero). Pure state + rules, shared by the browser (single player)
// and the Node server (online). No DOM, no I/O. Everybody bets at the same time against the clock, then the
// wheel turns; after the last spin whoever holds the most chips wins.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RouletteGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 8;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = "\ue112"; // the robot (avatars.js BOT)
  const SPINS = { 5: "5 Runden", 10: "10 Runden", 15: "15 Runden", 20: "20 Runden" };
  const BANKS = { 500: "500", 1000: "1000", 2000: "2000" };
  const TIMES = { 20: "20 s", 30: "30 s", 45: "45 s", 60: "60 s" };
  const DENOMS = [5, 10, 25, 100, 500];
  const SPIN_MS = 9000, PAY_MS = 4500;
  const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  const colorOf = (n) => (n === 0 ? "green" : RED.includes(n) ? "red" : "black");

  // every field of the table: key -> the numbers it covers. A field pays 36 / count - 1 to 1.
  const BETS = (() => {
    const m = new Map(), add = (key, nums) => m.set(key, nums);
    const all = Array.from({ length: 36 }, (_, i) => i + 1);
    for (let n = 0; n <= 36; n++) add("n" + n, [n]);
    for (let n = 1; n <= 36; n++) {
      if (n % 3 !== 0) add(`s${n}-${n + 1}`, [n, n + 1]);
      if (n <= 33) add(`s${n}-${n + 3}`, [n, n + 3]);
      if (n % 3 !== 0 && n <= 32) add("c" + n, [n, n + 1, n + 3, n + 4]);
      if (n % 3 === 1) add("t" + n, [n, n + 1, n + 2]);
      if (n % 3 === 1 && n <= 31) add("l" + n, all.slice(n - 1, n + 5));
    }
    for (const n of [1, 2, 3]) add(`s0-${n}`, [0, n]);
    add("z12", [0, 1, 2]); add("z23", [0, 2, 3]); add("z4", [0, 1, 2, 3]);
    for (const d of [1, 2, 3]) add("d" + d, all.slice((d - 1) * 12, d * 12));
    for (const c of [1, 2, 3]) add("col" + c, all.filter((n) => (n - 1) % 3 === c - 1));
    add("red", all.filter((n) => RED.includes(n))); add("black", all.filter((n) => !RED.includes(n)));
    add("odd", all.filter((n) => n % 2)); add("even", all.filter((n) => n % 2 === 0));
    add("low", all.slice(0, 18)); add("high", all.slice(18));
    return m;
  })();
  const paysOf = (key) => (BETS.has(key) ? Math.floor(36 / BETS.get(key).length) - 1 : 0);

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const normSpins = (n) => (own(SPINS, n) ? +n : 10);
  const normBank = (n) => (own(BANKS, n) ? +n : 1000);
  const normTime = (n) => (own(TIMES, n) ? +n : 30);
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const staked = (p) => Object.values(p.bets).reduce((a, b) => a + b, 0);
  const broke = (p) => p.chips + staked(p) < DENOMS[0];

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // players: [{ name, bot, avatar }]; opts: { spins, bank, time }
  function newGame(players, opts = {}) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      spins: normSpins(opts.spins), bank: normBank(opts.bank), time: normTime(opts.time),
      game: 0, cur: -1, history: [], log: [], last: null
    };
    startGame(S);
    return S;
  }

  function startGame(S) {
    S.game++;
    S.round = 0;
    S.log = [];
    S.history = [];
    S.last = null;
    for (const p of S.players) Object.assign(p, { chips: S.bank, bets: {}, prev: {}, order: [], ready: false, streak: 0, best: 0, result: null });
    startSpin(S);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch: key for confetti, statistics and the clocks. Drawn last, so a seeded tutorial deals the same game
  }

  function startSpin(S) {
    S.round++;
    S.phase = "bet";
    S.result = null;
    S.until = Date.now() + S.time * 1000;
    for (const p of S.players) {
      p.prev = Object.keys(p.bets).length ? p.bets : p.prev;
      p.bets = {}; p.order = []; p.result = null; p.plan = null;
      p.ready = broke(p);
    }
    log(S, `Runde ${S.round} von ${S.spins}: Bitte setzen.`);
  }

  function spin(S, events) {
    S.phase = "spin";
    S.result = rand(37);
    S.until = Date.now() + SPIN_MS;
    for (const p of S.players) p.ready = true;
    log(S, "Nichts geht mehr.");
    events.push({ t: "spin", n: S.result, round: S.round });
  }

  function payOut(S, events) {
    const n = S.result, wins = [];
    S.players.forEach((p, pi) => {
      const stake = staked(p);
      if (!stake) return; // sitting out neither builds nor breaks a streak
      let back = 0, plein = false;
      for (const [key, amt] of Object.entries(p.bets)) {
        if (!BETS.get(key).includes(n)) continue;
        back += amt * (paysOf(key) + 1);
        if (key === "n" + n) plein = true;
      }
      p.chips += back;
      p.streak = back > stake ? p.streak + 1 : 0;
      p.best = Math.max(p.best, p.streak);
      p.result = { stake, back, net: back - stake, plein };
      wins.push({ pi, stake, back });
    });
    S.phase = "pay";
    S.until = Date.now() + PAY_MS;
    S.history.unshift(n);
    if (S.history.length > 14) S.history.pop();
    const winners = wins.filter((w) => w.back > w.stake).map((w) => `${S.players[w.pi].name} +${w.back - w.stake}`);
    log(S, `Die ${n}${n ? (colorOf(n) === "red" ? " Rot" : " Schwarz") : " Grün"}. ${winners.length ? winners.join(", ") : "Die Bank gewinnt."}`);
    events.push({ t: "pay", n, wins });
  }

  function endGame(S, events) {
    const top = Math.max(...S.players.map((p) => p.chips));
    // alone at the table you play against the bank: only more chips than at the start are a win
    const winners = S.players.length === 1 && top <= S.bank ? [] : S.players.map((p, i) => i).filter((i) => S.players[i].chips === top);
    winners.forEach((i) => { S.players[i].wins++; });
    S.phase = "roundEnd";
    S.until = 0;
    S.last = { winners, over: true, chips: S.players.map((p) => p.chips) };
    log(S, winners.length ? `${winners.map((i) => S.players[i].name).join(" und ")} ${winners.length > 1 ? "gewinnen" : "gewinnt"} mit ${top} Chips.` : `Die Bank gewinnt. ${S.players[0].name} hat noch ${top} Chips.`);
    events.push({ t: "end", winners });
  }

  function advance(S, events) {
    const humans = S.players.filter((p) => !p.bot);
    if (S.round >= S.spins || (humans.length && humans.every(broke))) endGame(S, events);
    else { startSpin(S); events.push({ t: "open", round: S.round }); }
  }

  const nextDeadline = (S) => (S && S.until ? Math.max(0, S.until - Date.now()) : -1);

  // the clock: called by the server and by the browser in single player
  function tick(S) {
    const events = [];
    if (!S || !S.until || Date.now() < S.until) return events;
    if (S.phase === "bet") spin(S, events);
    else if (S.phase === "spin") payOut(S, events);
    else if (S.phase === "pay") advance(S, events);
    return events;
  }

  // Actions: {t:"bet",key,amt} {t:"undo"} {t:"clear"} {t:"rebet"} {t:"double"} {t:"ready"} {t:"skip"} {t:"giveup"} {t:"next"}
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = S.players[pi];
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Spiel läuft noch.");
      startGame(S);
      events.push({ t: "open", round: 1 });
      return ok();
    }
    if (S.phase !== "bet") return fail("Nichts geht mehr, warte auf die nächste Runde.");
    const done = () => { if (S.players.every((p) => p.ready)) spin(S, events); };

    if (a.t === "bet") {
      if (typeof a.key !== "string" || !BETS.has(a.key)) return fail("Dieses Feld gibt es nicht.");
      if (!DENOMS.includes(a.amt)) return fail("Diesen Chip gibt es nicht.");
      if (P.chips < a.amt) return fail("Dafür reichen deine Chips nicht.");
      P.chips -= a.amt;
      P.bets[a.key] = (P.bets[a.key] || 0) + a.amt;
      P.order.push([a.key, a.amt]);
      P.ready = false;
      events.push({ t: "bet", pi, key: a.key, amt: a.amt });
      return ok();
    }
    if (a.t === "undo") {
      const last = P.order.pop();
      if (!last) return fail("Du hast noch nichts gesetzt.");
      const [key, amt] = last;
      P.chips += amt;
      P.bets[key] -= amt;
      if (!P.bets[key]) delete P.bets[key];
      P.ready = false;
      events.push({ t: "undo", pi, key, amt });
      return ok();
    }
    if (a.t === "clear") {
      P.chips += staked(P);
      P.bets = {}; P.order = []; P.ready = false;
      events.push({ t: "clear", pi });
      return ok();
    }
    if (a.t === "rebet") {
      const list = Object.entries(P.prev || {}), sum = list.reduce((s, [, v]) => s + v, 0);
      if (!list.length) return fail("Es gibt noch keinen letzten Einsatz.");
      if (staked(P)) return fail("Erst alle Chips zurücknehmen.");
      if (sum > P.chips) return fail("Dafür reichen deine Chips nicht mehr.");
      for (const [key, amt] of list) { P.chips -= amt; P.bets[key] = amt; P.order.push([key, amt]); }
      events.push({ t: "rebet", pi });
      return ok();
    }
    if (a.t === "double") {
      const list = Object.entries(P.bets), sum = staked(P);
      if (!sum) return fail("Erst setzen, dann verdoppeln.");
      if (sum > P.chips) return fail("Zum Verdoppeln reichen deine Chips nicht.");
      for (const [key, amt] of list) { P.chips -= amt; P.bets[key] += amt; P.order.push([key, amt]); }
      P.ready = false;
      events.push({ t: "double", pi });
      return ok();
    }
    if (a.t === "ready") {
      P.ready = true;
      events.push({ t: "ready", pi });
      done();
      return ok();
    }
    if (a.t === "skip") { // the host moves on without somebody who is away
      const ti = Number.isInteger(a.pi) ? a.pi : -1, T = S.players[ti];
      if (!T || T.ready) return fail("Auf den Spieler wartet niemand.");
      T.ready = true;
      events.push({ t: "skip", pi: ti });
      done();
      return ok();
    }
    if (a.t === "giveup") {
      P.chips = 0; P.bets = {}; P.order = []; P.ready = true;
      log(S, `${P.name} steht vom Tisch auf.`);
      events.push({ t: "giveup", pi });
      done();
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- computer players: a few chips on the fields they like, then "ready" ----------
  const OUTSIDE = ["red", "black", "odd", "even", "low", "high", "d1", "d2", "d3", "col1", "col2", "col3"];
  const INSIDE = [...BETS.keys()].filter((k) => /^(s|t|l)\d|^c\d/.test(k));
  const pick = (list) => list[rand(list.length)];
  function plan(p) {
    const style = rand(3), want = [];
    const unit = DENOMS.filter((d) => d <= Math.max(5, p.chips / 12)).pop();
    if (style === 0) want.push(pick(OUTSIDE), pick(OUTSIDE));
    else if (style === 1) want.push(pick(OUTSIDE), "n" + rand(37), pick(INSIDE));
    else for (let i = 0, n = 3 + rand(3); i < n; i++) want.push("n" + rand(37));
    return want.map((key) => ({ t: "bet", key, amt: unit }));
  }
  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || !p.bot || S.phase !== "bet" || p.ready) return null;
    if (!p.plan) p.plan = plan(p);
    while (p.plan.length) {
      const a = p.plan.shift();
      if (p.chips >= a.amt) return a;
    }
    return { t: "ready" };
  }
  function botPlan(S) {
    if (!S || S.phase !== "bet") return null;
    // they all bet at the same time: whoever has the most left to do is next, and the pauses are shared between those still betting,
    // so each one keeps a human pace and a full table is not slower than a single computer
    const left = (p) => (p.plan ? p.plan.length : 99), open = S.players.map((_, i) => i).filter((i) => S.players[i].bot && !S.players[i].ready);
    if (!open.length) return null;
    const pi = open.reduce((a, b) => (left(S.players[b]) > left(S.players[a]) ? b : a)), p = S.players[pi];
    return { pi, delay: Math.round((p.plan ? 450 + rand(500) : 900 + rand(1800)) / open.length), key: `${S.game}:${S.round}:${pi}:${p.plan ? p.plan.length : -1}` };
  }

  // Everything on the table is public; pi only marks who "me" is. The number is known once the wheel turns.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    return {
      me, phase: S.phase, cur: -1, rid: S.uid, round: S.round, spins: S.spins, bank: S.bank, time: S.time,
      left: S.until ? Math.max(0, S.until - Date.now()) : 0,
      result: S.phase === "bet" ? null : S.result,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, chips: p.chips, bets: Object.assign({}, p.bets), ready: p.ready,
        streak: p.streak, best: p.best, result: p.result, canRebet: !!Object.keys(p.prev || {}).length })),
      history: S.history.slice(), log: S.log.slice(), last: S.last
    };
  }

  return { MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, SPINS, BANKS, TIMES, DENOMS, WHEEL, BETS, SPIN_MS, PAY_MS,
    colorOf, paysOf, staked, normSpins, normBank, normTime, newGame, nextDeadline, tick, act, botMove, botPlan, view };
});
