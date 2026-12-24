// Skyjo engine. Pure state + rules, shared by the browser (single player) and the Node server (online).
// No DOM, no I/O.
//
// Every player has 12 cards in a grid of 4 columns with 3 cards each (three below each other). Slot i sits in
// column floor(i / 3), row i % 3. Cards are -2 … 12 (150 in the deck). Whoever has the lowest total at the end wins.
//   setup  every player turns two cards, one after the other (S.cur)
//   pick   on your turn take the top card of the draw pile or of the discard pile
//   place  a card from the draw pile: swap it with any grid card (open or hidden) OR throw it away and ...
//   flip   ... turn one hidden card over (a card from the discard pile must be swapped in)
// Three equal open cards in a column go to the discard pile. When somebody has no hidden card left, everybody else
// gets one more turn; the round is scored (the one who ended gets double if somebody else has the same or less).
// The game ends when somebody's total reaches the target; the lowest total wins.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SkyjoGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 8;
  const COLS = 4, ROWS = 3, SLOTS = COLS * ROWS;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = "\ue112"; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const TARGETS = { 50: "Kurz: 50", 100: "Normal: 100", 150: "Lang: 150" };
  // how many of each card are in the deck
  const COUNTS = { "-2": 5, "-1": 10, "0": 15 };
  for (let v = 1; v <= 12; v++) COUNTS[v] = 10;
  const DECK_SIZE = Object.keys(COUNTS).reduce((n, k) => n + COUNTS[k], 0);

  const normTarget = (n) => (TARGETS[+n] ? +n : 100);
  const normLevel = (n) => (Object.prototype.hasOwnProperty.call(LEVELS, String(n)) ? +n : 2);
  // level 0 = random: every computer player got its own strength when the game started
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2;
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const isSlot = (i) => Number.isInteger(i) && i >= 0 && i < SLOTS;
  const colOf = (i) => Math.floor(i / ROWS);

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  function shuffle(d) {
    for (let i = d.length - 1; i > 0; i--) { const j = rand(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  function buildDeck() {
    const d = [];
    for (const k of Object.keys(COUNTS)) for (let n = 0; n < COUNTS[k]; n++) d.push(+k);
    return shuffle(d);
  }

  // players: [{ name, bot, avatar }]; target: the game ends when somebody reaches it; level: computer strength
  function newGame(players, target, level) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), total: 0, score: 0, cards: [], up: [], flips: 0, moves: 0 })),
      target: normTarget(target), level: normLevel(level),
      round: 0, starter: 0, ender: -1, first: true, log: [], last: null
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3);
    S.starter = rand(S.players.length);
    startRound(S);
    return S;
  }

  function startRound(S) {
    S.round++;
    S.phase = "play";
    S.step = "setup";
    S.last = null;
    S.log = [];
    S.ender = -1;
    S.held = null;       // { v, from: "deck" | "disc" } the card in somebody's hand
    S.turn = 0;
    S.deck = buildDeck();
    S.disc = [S.deck.pop()];
    for (const p of S.players) {
      p.cards = []; p.up = []; p.flips = 0; p.score = 0; p.moves = 0;
      for (let i = 0; i < SLOTS; i++) { p.cards.push(S.deck.pop()); p.up.push(false); }
    }
    S.cur = S.starter % S.players.length;
    log(S, `Runde ${S.round}: Jeder deckt zwei Karten auf.`);
    S.uid = S.uid == null ? Math.floor(Math.random() * 1e6) : S.uid + 1; // never repeats, not even after a rematch: key for confetti and statistics (drawn last, so a seeded tutorial deals the same)
  }

  // ---------- helpers ----------
  const gone = (p, i) => p.cards[i] === null;
  const downSlots = (p) => { const r = []; for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && !p.up[i]) r.push(i); return r; };
  const openSum = (p) => { let s = 0; for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && p.up[i]) s += p.cards[i]; return s; };
  const fullSum = (p) => { let s = 0; for (let i = 0; i < SLOTS; i++) if (!gone(p, i)) s += p.cards[i]; return s; };

  // take the top of the draw pile; an empty pile is made from the discard pile (events gets { t: "reshuffle" })
  function drawCard(S, events) {
    if (!S.deck.length) {
      if (S.disc.length < 2) return null;
      const top = S.disc.pop(), rest = S.disc;
      S.disc = [top];
      S.deck = shuffle(rest);
      events.push({ t: "reshuffle" });
    }
    return S.deck.pop();
  }

  // three equal open cards in a column leave the table
  function clearColumns(S, pi, events) {
    const p = S.players[pi];
    for (let c = 0; c < COLS; c++) {
      const a = c * ROWS;
      if (p.cards[a] === null || p.cards[a + 1] === null || p.cards[a + 2] === null) continue;
      if (!p.up[a] || !p.up[a + 1] || !p.up[a + 2]) continue;
      if (p.cards[a] !== p.cards[a + 1] || p.cards[a] !== p.cards[a + 2]) continue;
      const v = p.cards[a];
      for (let r = 0; r < ROWS; r++) { S.disc.push(p.cards[a + r]); p.cards[a + r] = null; p.up[a + r] = true; }
      log(S, `${p.name} räumt eine Spalte mit drei ${v} ab.`);
      events.push({ t: "clear", pi, col: c, v });
    }
  }

  function revealAll(S, events) {
    for (let pi = 0; pi < S.players.length; pi++) {
      const p = S.players[pi], list = [];
      for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && !p.up[i]) { p.up[i] = true; list.push([i, p.cards[i]]); }
      if (list.length) events.push({ t: "reveal", pi, cards: list });
    }
  }

  function endRoundState(S) {
    S.phase = "roundEnd";
    S.step = "";
    S.cur = -1;
    S.held = null;
    S.first = false;
  }

  function scoreRound(S, events) {
    revealAll(S, events);
    const raw = S.players.map((p) => fullSum(p));
    let doubled = false;
    const sc = raw.slice();
    if (S.ender >= 0) {
      const e = S.ender;
      const beaten = raw.some((s, i) => i !== e && s <= raw[e]);
      if (beaten && raw[e] > 0) { sc[e] = raw[e] * 2; doubled = true; }
    }
    S.players.forEach((p, i) => { p.score = sc[i]; p.total += sc[i]; });
    const over = S.players.some((p) => p.total >= S.target);
    const pool = over ? S.players.map((p) => p.total) : sc;
    const best = Math.min(...pool);
    const winners = pool.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
    endRoundState(S);
    S.starter = S.ender >= 0 ? S.ender : S.starter;
    S.last = { winners, over, ender: S.ender, doubled, scores: sc, raw, totals: S.players.map((p) => p.total), moves: S.players.reduce((m, p) => m + p.moves, 0) };
    log(S, over ? `${winners.map((i) => S.players[i].name).join(" und ")} gewinnt das Spiel.` : `Runde ${S.round} ist vorbei.`);
    events.push({ t: "end", winners, over });
  }

  // the turn is over: columns, the end of the round, the next player
  function finishTurn(S, pi, events) {
    const p = S.players[pi];
    clearColumns(S, pi, events);
    S.held = null;
    S.step = "pick";
    S.turn++;
    p.moves++;
    if (S.ender < 0 && !downSlots(p).length) {
      S.ender = pi;
      log(S, `${p.name} hat alle Karten offen. Alle anderen sind noch einmal dran.`);
      events.push({ t: "last", pi });
    }
    nextPlayer(S, pi, events);
  }

  function nextPlayer(S, pi, events) {
    const next = (pi + 1) % S.players.length;
    if (S.ender >= 0 && next === S.ender) { scoreRound(S, events); return; }
    S.cur = next;
  }

  // after the second flip of the last player: who starts the round
  function endSetup(S) {
    S.step = "pick";
    const n = S.players.length;
    let first = S.starter % n;
    if (S.first) { // first round: the highest open sum begins
      let best = -Infinity;
      for (let k = 0; k < n; k++) {
        const i = (S.starter + k) % n, s = openSum(S.players[i]);
        if (s > best) { best = s; first = i; }
      }
    }
    S.cur = first;
    log(S, `${S.players[first].name} beginnt.`);
  }

  function advanceSetup(S, pi) {
    const n = S.players.length;
    if (S.players.every((p) => p.flips >= 2)) { endSetup(S); return; }
    let k = (pi + 1) % n;
    while (S.players[k].flips >= 2) k = (k + 1) % n;
    S.cur = k;
  }

  function flipSlot(S, pi, i, events, setup) {
    const p = S.players[pi];
    p.up[i] = true;
    events.push({ t: "flip", pi, i, v: p.cards[i], setup: !!setup });
  }

  // Apply an action by player `pi`. Returns { ok, error?, events }.
  // Actions: {t:"flip", i} {t:"draw"} {t:"take"} {t:"swap", i} {t:"discard"} {t:"skip"} {t:"giveup"} {t:"next"}
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = S.players[pi];
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      if (S.last && S.last.over) { S.players.forEach((p) => { p.total = 0; }); S.round = 0; S.first = true; }
      startRound(S);
      return ok();
    }
    if (S.phase !== "play") return fail("Gerade ist niemand dran.");
    if (a.t === "giveup") { // the best of the others wins the game
      log(S, `${P.name} gibt auf.`);
      events.push({ t: "giveup", pi });
      revealAll(S, events);
      S.players.forEach((p) => { p.score = fullSum(p); p.total += p.score; });
      const rest = S.players.map((p, i) => i).filter((i) => i !== pi);
      const best = Math.min(...rest.map((i) => S.players[i].total));
      const winners = rest.filter((i) => S.players[i].total === best);
      endRoundState(S);
      S.last = { winners, over: true, ender: -1, doubled: false, quit: pi, scores: S.players.map((p) => p.score), raw: S.players.map((p) => p.score), totals: S.players.map((p) => p.total), moves: S.players.reduce((m, p) => m + p.moves, 0) };
      events.push({ t: "end", winners, over: true });
      return ok();
    }
    if (a.t === "skip") { // the host moves on when the current player is away
      const cp = S.cur, c = S.players[cp];
      log(S, `${c.name} wird übersprungen.`);
      events.push({ t: "skip", pi: cp });
      if (S.step === "setup") {
        while (c.flips < 2) { const d = downSlots(c); flipSlot(S, cp, d[rand(d.length)], events, true); c.flips++; }
        advanceSetup(S, cp);
        return ok();
      }
      if (S.held) { S.disc.push(S.held.v); events.push({ t: "discard", pi: cp, v: S.held.v }); S.held = null; }
      S.step = "pick";
      nextPlayer(S, cp, events);
      return ok();
    }
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);

    if (S.step === "setup") {
      if (a.t !== "flip") return fail("Decke zuerst zwei Karten auf.");
      if (!isSlot(a.i) || gone(P, a.i) || P.up[a.i]) return fail("Wähle eine verdeckte Karte.");
      flipSlot(S, pi, a.i, events, true);
      P.flips++;
      if (P.flips >= 2) advanceSetup(S, pi);
      return ok();
    }

    if (a.t === "draw" || a.t === "take") {
      if (S.step !== "pick") return fail("Du hast schon eine Karte genommen.");
      if (a.t === "draw") {
        const v = drawCard(S, events);
        if (v === null) return fail("Der Stapel ist leer.");
        S.held = { v, from: "deck" };
        events.push({ t: "draw", pi, v });
      } else {
        if (!S.disc.length) return fail("Der Ablagestapel ist leer.");
        const v = S.disc.pop();
        S.held = { v, from: "disc" };
        events.push({ t: "take", pi, v });
      }
      S.step = "place";
      return ok();
    }
    if (a.t === "swap") {
      if (S.step !== "place") return fail("Nimm zuerst eine Karte.");
      if (!isSlot(a.i) || gone(P, a.i)) return fail("Wähle eine Karte aus deinem Raster.");
      const old = P.cards[a.i], wasUp = P.up[a.i], v = S.held.v, from = S.held.from;
      P.cards[a.i] = v; P.up[a.i] = true;
      S.disc.push(old);
      log(S, `${P.name} tauscht ${wasUp ? "die" : "eine verdeckte"} ${old} gegen ${v}.`);
      events.push({ t: "swap", pi, i: a.i, v, old, wasUp, from });
      finishTurn(S, pi, events);
      return ok();
    }
    if (a.t === "discard") {
      if (S.step !== "place") return fail("Nimm zuerst eine Karte.");
      if (S.held.from !== "deck") return fail("Eine Karte vom Ablagestapel musst du ins Raster legen.");
      if (!downSlots(P).length) return fail("Du hast keine verdeckte Karte mehr.");
      S.disc.push(S.held.v);
      events.push({ t: "discard", pi, v: S.held.v });
      S.held = null;
      S.step = "flip";
      return ok();
    }
    if (a.t === "flip") {
      if (S.step !== "flip") return fail("Jetzt kannst du keine Karte aufdecken.");
      if (!isSlot(a.i) || gone(P, a.i) || P.up[a.i]) return fail("Wähle eine verdeckte Karte.");
      flipSlot(S, pi, a.i, events, false);
      log(S, `${P.name} legt ab und deckt eine ${P.cards[a.i]} auf.`);
      finishTurn(S, pi, events);
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- computer player ----------
  // average value of a card nobody has seen yet (the hidden ones in the grids and the deck)
  function unseenMean(S) {
    const left = Object.assign({}, COUNTS);
    const seen = (v) => { if (v !== null && left[v] > 0) left[v]--; };
    for (const p of S.players) for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && p.up[i]) seen(p.cards[i]);
    for (const v of S.disc) seen(v);
    if (S.held) seen(S.held.v);
    let n = 0, s = 0;
    for (const k of Object.keys(left)) { n += left[k]; s += left[k] * +k; }
    return n ? s / n : 5;
  }

  // what putting value v on slot i gains (estimated points saved); known cards count as they are, hidden ones as the mean
  function gainOf(p, i, v, mean, level) {
    const cur = p.up[i] ? p.cards[i] : mean;
    let g = cur - v;
    const c = colOf(i) * ROWS, others = [c, c + 1, c + 2].filter((k) => k !== i);
    const [x, y] = others;
    if (!gone(p, x) && !gone(p, y) && p.up[x] && p.up[y] && p.cards[x] === v && p.cards[y] === v) return cur + 2 * v; // the column goes away
    if (level >= 2) {
      const same = others.filter((k) => !gone(p, k) && p.up[k] && p.cards[k] === v).length;
      if (same === 1 && v >= 1) g += 1.5; // a pair in the making
      // do not break up a pair for nothing
      if (p.up[i] && others.some((k) => !gone(p, k) && p.up[k] && p.cards[k] === p.cards[i])) g -= 3;
    }
    return g;
  }
  function bestSlot(p, v, mean, level) {
    let best = -1, bg = -Infinity;
    for (let i = 0; i < SLOTS; i++) {
      if (gone(p, i)) continue;
      const g = gainOf(p, i, v, mean, level) + Math.random() * 0.01;
      if (g > bg) { bg = g; best = i; }
    }
    return { i: best, gain: bg };
  }
  function pickFlip(p, level) {
    const d = downSlots(p);
    if (!d.length) return -1;
    if (level >= 2) { // prefer the column that already has two equal open cards, then the one with most open cards
      let best = d[0], bs = -1;
      for (const i of d) {
        const c = colOf(i) * ROWS, o = [c, c + 1, c + 2].filter((k) => k !== i && !gone(p, k) && p.up[k]);
        const s = (o.length === 2 && p.cards[o[0]] === p.cards[o[1]] ? 10 : 0) + o.length + Math.random();
        if (s > bs) { bs = s; best = i; }
      }
      return best;
    }
    return d[rand(d.length)];
  }

  // ---------- the profi: expected values ----------
  // It weighs every choice by the points its grid will probably still have at the end of the round, from what everybody
  // can see: open cards, the discard pile and so how many of each card are still out. Hidden cards stay unknown, its own too.
  // pivot: cards above it get replaced in time (rep per turn, by a card worth `into`); looks: cards seen per turn for the third
  // of a column; single: a lone card as the start of a column; swing/sd: what an opponent still improves and how unsure that is;
  // pat: every turn after turn `late` costs that much, otherwise nobody would dare to end a round.
  const W = { pivot: 4.5, rep: 0.8, into: 2, looks: 1.5, single: 0.25, swing: 2.5, sd: 3.7, pat: 1.5, late: 8 };
  const HIDDEN = 99, GONE = 98;
  const phi = (x) => 1 / (1 + Math.exp(-1.7 * x)); // close enough to the normal distribution
  function proMind(S, pi) {
    const left = new Array(15).fill(0), me = S.players[pi], foes = S.players.filter((p, i) => i !== pi); // left[v + 2]: cards still out
    for (let v = -2; v <= 12; v++) left[v + 2] = COUNTS[v];
    const seen = (v) => { if (left[v + 2] > 0) left[v + 2]--; };
    for (const p of S.players) for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && p.up[i]) seen(p.cards[i]);
    for (const v of S.disc) seen(v);
    if (S.held) seen(S.held.v);
    let n = 0, sum = 0;
    for (let v = -2; v <= 12; v++) { n += left[v + 2]; sum += left[v + 2] * v; }
    const mean = n ? sum / n : 5, odds = left.map((k) => (n ? k / n : 1 / 15));
    const alone = left.map((k, i) => (i > 2 ? W.single * (i - 2) * Math.min(1, odds[i] * 14) * 0.5 : 0));
    const foeDown = Math.min(...foes.map((p) => downSlots(p).length)), last = S.ender >= 0;
    const pairs = []; // pairs[T][v + 2]: chance to find the third card within T turns
    const pairOdds = (T) => pairs[T] || (pairs[T] = odds.map((q) => 1 - Math.pow(1 - Math.min(0.9, q * W.looks), T)));
    const grid = []; // my cards
    for (let i = 0; i < SLOTS; i++) grid.push(gone(me, i) ? GONE : me.up[i] ? me.cards[i] : HIDDEN);

    // expected points of my grid at the end of the round
    function worth(down) {
      let bad = down, s = 0;
      for (let i = 0; i < SLOTS; i++) if (grid[i] > W.pivot && grid[i] < GONE) bad++;
      const T = last ? 0 : Math.min(foeDown, down + 1), third = pairOdds(T); // the turns left: until somebody has no hidden card any more
      const fr = bad ? Math.min(0.95, (T * W.rep) / bad) : 0, unknown = mean + (W.into - mean) * fr, start = Math.min(1, T / 10);
      const f = (c) => (c === HIDDEN ? unknown : c > W.pivot ? c + (W.into - c) * fr : c);
      for (let c = 0; c < SLOTS; c += ROWS) {
        const a = grid[c], b = grid[c + 1], d = grid[c + 2];
        if (a === GONE || (a !== HIDDEN && a === b && a === d)) continue; // cleared
        let val = f(a) + f(b) + f(d), v = HIDDEN, rest = 0;
        if (a === b) { v = a; rest = d; } else if (a === d) { v = a; rest = b; } else if (b === d) { v = b; rest = a; }
        if (v !== HIDDEN) { if (v > 0) val = Math.min(val, (1 - third[v + 2]) * (2 * v + f(rest))); }
        else val -= ((a < GONE ? alone[a + 2] : 0) + (b < GONE ? alone[b + 2] : 0) + (d < GONE ? alone[d + 2] : 0)) * start;
        s += val;
      }
      return s;
    }
    // what the round costs me when I end it with this sum: the others still get one turn, and it is doubled if one of them is not above me
    function ending(s) {
      if (s <= 0) return s;
      let clear = 1;
      for (const p of foes) {
        const d = downSlots(p).length;
        clear *= phi((openSum(p) + d * mean - W.swing - s) / (W.sd * Math.sqrt(d + 0.6)));
      }
      return s * (2 - clear);
    }
    // the cost (lower is better) of having this grid when my turn is over
    function cost() {
      let down = 0;
      for (let i = 0; i < SLOTS; i++) if (grid[i] === HIDDEN) down++;
      if (last || down) return worth(down) + (last ? 0 : Math.max(0, me.moves - W.late) * W.pat);
      let s = 0;
      for (let c = 0; c < SLOTS; c += ROWS) if (grid[c] !== GONE && !(grid[c] === grid[c + 1] && grid[c] === grid[c + 2])) s += grid[c] + grid[c + 1] + grid[c + 2];
      return ending(s);
    }
    // slots that differ in nothing (the same card with the same two others in its column) are weighed once
    const spots = [], known = new Set();
    for (let i = 0; i < SLOTS; i++) {
      if (grid[i] === GONE) continue;
      const c0 = colOf(i) * ROWS, x = grid[c0 + ((i + 1) % ROWS)], y = grid[c0 + ((i + 2) % ROWS)];
      const key = (grid[i] + 2) * 1e6 + (Math.min(x, y) + 2) * 1e3 + Math.max(x, y);
      if (!known.has(key)) { known.add(key); spots.push(i); }
    }
    const withCard = (i, v) => { const old = grid[i]; grid[i] = v; const c = cost(); grid[i] = old; return c; };
    function place(v) { // the best slot for a card
      let best = { c: Infinity, i: -1 };
      for (const i of spots) { const c = withCard(i, v); if (c < best.c) best = { c, i }; }
      return best;
    }
    function turnOver() { // the best hidden card to turn (after throwing a card away)
      let best = { c: Infinity, i: -1 };
      for (const i of spots) {
        if (grid[i] !== HIDDEN) continue;
        let c = 0;
        for (let v = -2; v <= 12; v++) if (odds[v + 2]) c += odds[v + 2] * withCard(i, v);
        if (c < best.c) best = { c, i };
      }
      return best;
    }
    return { odds, place, turnOver };
  }
  function proMove(S, pi) {
    const M = proMind(S, pi);
    if (S.step === "flip") return { t: "flip", i: M.turnOver().i };
    const flip = M.turnOver();
    if (S.step === "place") {
      const b = M.place(S.held.v);
      return S.held.from === "deck" && flip.i >= 0 && flip.c < b.c ? { t: "discard" } : { t: "swap", i: b.i };
    }
    const top = S.disc[S.disc.length - 1];
    if (top === undefined) return { t: "draw" };
    let draw = 0;
    for (let v = -2; v <= 12; v++) if (M.odds[v + 2]) draw += M.odds[v + 2] * Math.min(M.place(v).c, flip.c);
    return M.place(top).c < draw ? { t: "take" } : { t: "draw" };
  }

  function botMove(S, pi) {
    if (S.phase !== "play" || S.cur !== pi) return null;
    const p = S.players[pi], level = lvOf(S, pi);
    if (S.step === "setup") {
      const d = downSlots(p);
      if (!d.length) return null;
      const open = new Set();
      for (let i = 0; i < SLOTS; i++) if (!gone(p, i) && p.up[i]) open.add(colOf(i));
      const fresh = d.filter((i) => !open.has(colOf(i))); // two cards in different columns
      const from = fresh.length ? fresh : d;
      return { t: "flip", i: from[rand(from.length)] };
    }
    if (level === 3) return proMove(S, pi);
    const mean = unseenMean(S);
    if (S.step === "pick") {
      const top = S.disc[S.disc.length - 1];
      const need = level === 1 ? 4 : 2.5;
      if (top !== undefined && bestSlot(p, top, mean, level).gain >= need && !(level === 1 && Math.random() < 0.25)) return { t: "take" };
      return { t: "draw" };
    }
    if (S.step === "place") {
      const b = bestSlot(p, S.held.v, mean, level);
      if (S.held.from === "disc") return { t: "swap", i: b.i };
      const need = level === 1 ? 0 : 0.5;
      if (downSlots(p).length && (b.gain < need || (level === 1 && Math.random() < 0.2))) return { t: "discard" };
      return { t: "swap", i: b.i };
    }
    if (S.step === "flip") return { t: "flip", i: pickFlip(p, level) };
    return null;
  }

  // Which computer moves next and after how long: human pace, every step of a turn (take, place, turn over) needs its pause.
  // Shared by the server (online) and the browser (single player). The key changes with every decision.
  const BOT_PAUSE = { setup: 520, pick: 1000, place: 850, flip: 700 };
  function botPlan(S) {
    if (!S || S.phase !== "play" || !S.players[S.cur] || !S.players[S.cur].bot) return null;
    const p = S.players[S.cur];
    return { pi: S.cur, delay: BOT_PAUSE[S.step] || 900, key: `bot:${S.round}:${S.turn}:${S.cur}:${S.step}:${p.flips}` };
  }

  // Cards nobody may see stay hidden: `cards` holds a value only for open cards, `st` says per slot
  // "u" (open), "d" (hidden) or "x" (gone from the table).
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    return {
      me, phase: S.phase, step: S.step, cur: S.cur, turn: S.turn, round: S.round, rid: S.uid, target: S.target, level: S.level == null ? 2 : S.level,
      held: S.held ? { v: S.held.v, from: S.held.from } : null,
      deckN: S.deck ? S.deck.length : 0, disc: S.disc ? S.disc.slice(-3) : [], discN: S.disc ? S.disc.length : 0,
      ender: S.ender,
      players: S.players.map((p, i) => ({
        name: p.name, bot: p.bot, avatar: avatarOf(p, i), total: p.total, score: p.score, moves: p.moves || 0, flips: p.flips || 0,
        st: p.cards.map((v, k) => (v === null ? "x" : p.up[k] ? "u" : "d")).join(""),
        cards: p.cards.map((v, k) => (v !== null && p.up[k] ? v : null)),
        open: openSum(p)
      })),
      log: S.log.slice(), last: S.last, nextStarter: S.starter % S.players.length
    };
  }

  return { MAX_PLAYERS, COLS, ROWS, SLOTS, DECK_SIZE, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, TARGETS, normTarget, normLevel, newGame, startRound, act, botMove, botPlan, view };
});
