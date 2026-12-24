// Wizard engine. Pure state + rules, shared by the browser (single player) and the Node server (online). No DOM, no I/O.
// 60 cards: four suits from 1 to 13, four wizards and four jesters. In round r everybody gets r cards, says how many tricks they
// will take, and scores 20 plus 10 per trick for an exact hit, or minus 10 for every trick they were off.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WizardGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 6, MIN_PLAYERS = 3, DECK = 60;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const ROUNDS = { 5: "5 Runden", 7: "7 Runden", 10: "10 Runden", 20: "Alle Karten" }; // 20: until the deck is dealt out (3 players 20, 4: 15, 5: 12, 6: 10)
  const RULES = { 0: "Frei", 1: "Darf nicht aufgehen" };
  const TIMES = { 0: "Ohne", 20: "20 s", 30: "30 s", 45: "45 s", 60: "60 s" };
  const SUITS = ["Rot", "Gelb", "Grün", "Blau"];
  const TRICK_MS = 1700, SCORE_MS = 20000;

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const normRounds = (n) => (own(ROUNDS, n) ? +n : 10);
  const normRule = (n) => (own(RULES, n) ? +n : 0);
  const normTime = (n) => (own(TIMES, n) ? +n : 0);
  const normLevel = (n) => (own(LEVELS, n) ? +n : 2);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- cards: 0-51 suit * 13 + value - 1, 52-55 jesters, 56-59 wizards ----------
  const isWizard = (c) => c >= 56;
  const isJester = (c) => c >= 52 && c < 56;
  const suitOf = (c) => (c < 52 ? Math.floor(c / 13) : -1);
  const rankOf = (c) => (c < 52 ? (c % 13) + 1 : 0);
  const cardName = (c) => (isWizard(c) ? "Zauberer" : isJester(c) ? "Narr" : `${SUITS[suitOf(c)]} ${rankOf(c)}`);

  // the suit that has to be followed: the first card that is no jester decides, a wizard frees everybody
  function leadSuit(trick) {
    for (const c of trick) if (!isJester(c)) return suitOf(c);
    return -1;
  }
  function legal(hand, trick) {
    const s = leadSuit(trick);
    return s >= 0 && hand.some((c) => suitOf(c) === s) ? hand.filter((c) => c >= 52 || suitOf(c) === s) : hand.slice();
  }
  // which card of the trick takes it: the first wizard, else the highest trump, else the highest of the suit led, else the first jester
  function takes(trick, trump) {
    const s = leadSuit(trick);
    let best = 0, top = -1;
    for (let i = 0; i < trick.length; i++) {
      const c = trick[i];
      if (isWizard(c)) return i;
      const v = isJester(c) ? 0 : suitOf(c) === trump ? 100 + rankOf(c) : suitOf(c) === s ? rankOf(c) : 0;
      if (v > top) { top = v; best = i; }
    }
    return best;
  }
  const points = (bid, tricks) => (bid === tricks ? 20 + 10 * bid : -10 * Math.abs(bid - tricks));

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // players: [{ name, bot, avatar }]; opts: { rounds, rule, time, level }
  function newGame(players, opts = {}) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      rounds: normRounds(opts.rounds), rule: normRule(opts.rule), time: normTime(opts.time), level: normLevel(opts.level)
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    S.first = rand(S.players.length);
    startGame(S, []);
    return S;
  }
  const lastRound = (S) => Math.min(S.rounds, Math.floor(DECK / S.players.length));

  function startGame(S, events) {
    S.round = 0; S.turn = 0; S.log = []; S.last = null; S.busy = 0;
    for (const p of S.players) Object.assign(p, { score: 0, hist: [], hand: [], bid: null, tricks: 0, ready: true });
    S.first = (S.first + 1) % S.players.length;
    startRound(S, events);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch. Drawn last, so a seeded tutorial deals the same game
  }

  function startRound(S, events) {
    const n = S.players.length;
    S.round++;
    S.dealer = (S.first + S.round - 1) % n;
    const deck = shuffle(Array.from({ length: DECK }, (_, i) => i));
    for (const p of S.players) Object.assign(p, { hand: deck.splice(0, S.round), bid: null, tricks: 0, ready: true });
    S.card = deck.length ? deck[0] : null; // turned over: its suit is trump, a jester means none, with a wizard the dealer picks
    S.trump = S.card == null ? -1 : suitOf(S.card);
    S.trick = []; S.seen = S.card == null ? [] : [S.card]; S.done = 0;
    S.leader = (S.dealer + 1) % n;
    S.busy = Date.now() + 900 + Math.min(S.round * n * 45, 1500); // the cards are still being dealt: nobody moves yet
    log(S, `Runde ${S.round}: ${S.players[S.dealer].name} gibt.${S.card == null || isWizard(S.card) ? "" : S.trump < 0 ? " Kein Trumpf." : ` Trumpf ist ${SUITS[S.trump]}.`}`);
    events.push({ t: "deal", round: S.round });
    if (S.card != null && isWizard(S.card)) turn(S, "trump", S.dealer);
    else turn(S, "bid", S.leader);
  }

  function turn(S, phase, pi) {
    S.phase = phase; S.cur = pi; S.turn++;
    S.until = S.time && !S.players[pi].bot ? Math.max(Date.now(), S.busy) + S.time * 1000 : 0;
  }

  // the number the dealer may not say when the bids must not add up to the tricks (else -1)
  function forbidden(S) {
    if (!S.rule || S.phase !== "bid" || S.cur !== S.dealer) return -1;
    const left = S.round - S.players.reduce((n, p) => n + (p.bid || 0), 0);
    return left >= 0 ? left : -1;
  }

  function setBid(S, pi, n, events) {
    const p = S.players[pi];
    p.bid = n;
    log(S, `${p.name} sagt ${n} ${n === 1 ? "Stich" : "Stiche"} an.`);
    events.push({ t: "bid", pi, n });
    if (pi === S.dealer) turn(S, "play", S.leader); else turn(S, "bid", (pi + 1) % S.players.length);
  }
  function setTrump(S, suit, events) {
    S.trump = suit;
    log(S, `${S.players[S.cur].name} wählt ${SUITS[suit]} als Trumpf.`);
    events.push({ t: "trump", pi: S.cur, suit });
    turn(S, "bid", S.leader);
  }
  function playCard(S, pi, id, events) {
    const p = S.players[pi];
    p.hand.splice(p.hand.indexOf(id), 1);
    S.trick.push({ pi, id }); S.seen.push(id);
    log(S, `${p.name} spielt ${cardName(id)}.`);
    events.push({ t: "play", pi, id });
    if (S.trick.length < S.players.length) { turn(S, "play", (pi + 1) % S.players.length); return; }
    // everybody sees the full trick for a moment, then it is taken away (tick)
    S.taker = S.trick[takes(S.trick.map((x) => x.id), S.trump)].pi;
    S.players[S.taker].tricks++;
    log(S, `${S.players[S.taker].name} macht den Stich.`);
    events.push({ t: "taken", pi: S.taker });
    S.phase = "trick"; S.cur = -1; S.until = Date.now() + TRICK_MS;
  }
  function collect(S, events) {
    events.push({ t: "collect", pi: S.taker });
    S.trick = []; S.done++;
    S.leader = S.taker;
    if (S.done < S.round) { turn(S, "play", S.leader); return; }
    S.players.forEach((p) => {
      const pts = points(p.bid, p.tricks);
      p.score += pts;
      p.hist.push([p.bid, p.tricks, pts]);
    });
    const hit = S.players.filter((p) => p.bid === p.tricks).map((p) => p.name);
    log(S, hit.length ? `Genau getroffen: ${hit.join(", ")}.` : "Niemand hat genau getroffen.");
    S.cur = -1;
    if (S.round >= lastRound(S)) { endGame(S, events); return; }
    S.phase = "score";
    for (const p of S.players) p.ready = false;
    // alone the table waits for the person, with several people a clock makes sure it goes on
    S.until = S.players.filter((p) => !p.bot).length === 1 ? 0 : Date.now() + SCORE_MS;
    events.push({ t: "score", pts: S.players.map((p) => p.hist[p.hist.length - 1][2]) });
  }
  function endGame(S, events) {
    const top = Math.max(...S.players.map((p) => p.score)), winners = S.players.map((_, i) => i).filter((i) => S.players[i].score === top);
    for (const i of winners) S.players[i].wins++;
    S.phase = "roundEnd"; S.cur = -1; S.until = 0;
    S.last = { winners, over: true };
    log(S, `${winners.map((i) => S.players[i].name).join(" und ")} ${winners.length > 1 ? "gewinnen" : "gewinnt"} mit ${top} Punkten.`);
    events.push({ t: "end", winners });
  }

  const nextDeadline = (S) => (S && S.until ? Math.max(0, S.until - Date.now()) : -1);
  // the clock: called by the server and by the browser in single player
  function tick(S) {
    const events = [];
    if (!S || !S.until || Date.now() < S.until) return events;
    if (S.phase === "trick") collect(S, events);
    else if (S.phase === "score") startRound(S, events);
    else if (S.cur >= 0) { events.push({ t: "timeout", pi: S.cur }); standIn(S, events); }
    return events;
  }
  // somebody let the clock run out (or is away): the move a normal computer would make
  function standIn(S, events) {
    const pi = S.cur, a = choose(S, pi, 2);
    if (a.t === "trump") setTrump(S, a.suit, events);
    else if (a.t === "bid") setBid(S, pi, a.n, events);
    else playCard(S, pi, a.id, events);
  }

  // Actions: {t:"trump",suit} {t:"bid",n} {t:"play",id} {t:"ready"} {t:"skip",pi} {t:"next"}
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = Number.isInteger(pi) ? S.players[pi] : null;
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Spiel läuft noch.");
      startGame(S, events);
      return ok();
    }
    if (S.phase === "roundEnd") return fail("Das Spiel ist vorbei.");
    if (a.t === "ready") {
      if (S.phase !== "score" || P.ready) return fail("Gerade nicht.");
      P.ready = true;
      events.push({ t: "ready", pi });
      if (S.players.every((p) => p.ready)) startRound(S, events);
      return ok();
    }
    if (a.t === "skip") { // the host (or the admin) moves on without somebody who is away
      const ti = a.pi === undefined ? S.cur : a.pi;
      if (S.phase === "score" && Number.isInteger(ti) && S.players[ti] && !S.players[ti].ready) {
        S.players[ti].ready = true;
        events.push({ t: "skip", pi: ti });
        if (S.players.every((p) => p.ready)) startRound(S, events);
        return ok();
      }
      if (S.cur < 0 || ti !== S.cur) return fail("Auf den Spieler wartet niemand.");
      events.push({ t: "skip", pi: ti });
      standIn(S, events);
      return ok();
    }
    if (!["trump", "bid", "play"].includes(a.t)) return fail("Unbekannte Aktion.");
    if (S.cur < 0) return fail("Einen Moment noch.");
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
    if (a.t !== S.phase) return fail(S.phase === "bid" ? "Sag zuerst an, wie viele Stiche du machst." : S.phase === "trump" ? "Wähle zuerst den Trumpf." : "Jetzt wird gespielt.");
    if (a.t === "trump") {
      if (!Number.isInteger(a.suit) || a.suit < 0 || a.suit > 3) return fail("Diese Farbe gibt es nicht.");
      setTrump(S, a.suit, events);
      return ok();
    }
    if (a.t === "bid") {
      if (!Number.isInteger(a.n) || a.n < 0 || a.n > S.round) return fail("So viele Stiche gibt es nicht.");
      if (a.n === forbidden(S)) return fail(`${a.n} geht nicht: Zusammen dürfen die Ansagen nicht aufgehen.`);
      setBid(S, pi, a.n, events);
      return ok();
    }
    if (!Number.isInteger(a.id) || !P.hand.includes(a.id)) return fail("Diese Karte hast du nicht.");
    const trick = S.trick.map((x) => x.id);
    if (!legal(P.hand, trick).includes(a.id)) return fail(`Du musst ${SUITS[leadSuit(trick)]} bedienen.`);
    playCard(S, pi, a.id, events);
    return ok();
  }

  // ---------- computer players: they know their own hand and what everybody has seen, nothing else ----------
  const power = (c, trump) => (isWizard(c) ? 200 : isJester(c) ? -1 : suitOf(c) === trump ? 100 + rankOf(c) : rankOf(c));
  const low = (cards, trump) => cards.reduce((a, b) => (power(b, trump) < power(a, trump) ? b : a));
  const high = (cards, trump) => cards.reduce((a, b) => (power(b, trump) > power(a, trump) ? b : a));
  // a sensible card for somebody who still needs `need` tricks (n: players)
  function policy(hand, trick, trump, need, n) {
    const can = legal(hand, trick);
    if (can.length === 1) return can[0];
    if (!trick.length) return need > 0 ? high(can, trump) : low(can, trump);
    const wins = [], loses = [], lastOne = trick.length === n - 1;
    for (const c of can) (takes(trick.concat(c), trump) === trick.length ? wins : loses).push(c);
    if (need > 0) {
      if (!wins.length) return low(loses, trump);
      if (lastOne) return low(wins, trump);
      const plain = wins.filter((c) => !isWizard(c)), best = plain.length ? high(plain, trump) : null;
      return best != null && (suitOf(best) === trump || rankOf(best) >= 11 || plain.length === wins.length) ? best : high(wins, trump);
    }
    if (loses.length) return high(loses, trump);
    return lastOne ? high(wins, trump) : low(wins, trump);
  }
  // roughly how many tricks a hand is worth: a card that is stronger than the share x of all cards beats n - 1 others with x^(n - 1).
  // Over the whole deck that adds up to exactly one trick per n cards, so the computers do not all bid too low or too high.
  function worth(hand, trump, n) {
    const plain = trump >= 0 ? 39 : 52;
    let sum = 0;
    for (const c of hand) {
      const x = isWizard(c) ? 1 : isJester(c) ? 0 : suitOf(c) === trump ? (4 + plain + rankOf(c) - 0.5) / DECK : (4 + (rankOf(c) - 0.5) * (plain / 13)) / DECK;
      sum += Math.pow(x, n - 1);
    }
    return sum;
  }
  // play the rest of the round once with random hands for the others; true if player pi ends on `target`
  function rollout(S, pi, unseen, target, first) {
    const n = S.players.length, deck = shuffle(unseen.slice()), trump = S.trump;
    const hands = S.players.map((p, i) => (i === pi ? p.hand.slice() : deck.splice(0, p.hand.length)));
    const need = S.players.map((p, i) => (i === pi ? target : p.bid == null ? Math.round(worth(hands[i], trump, n)) : p.bid) - p.tricks);
    let trick = S.trick.map((x) => x.id), who = S.trick.map((x) => x.pi), cur = S.phase === "play" ? S.cur : S.leader, card = first;
    for (let left = hands.reduce((a, h) => a + h.length, 0); left > 0; left--) {
      const h = hands[cur], c = card != null && cur === pi ? card : policy(h, trick, trump, need[cur], n);
      if (cur === pi) card = null;
      h.splice(h.indexOf(c), 1);
      trick.push(c); who.push(cur);
      if (trick.length === n) { cur = who[takes(trick, trump)]; need[cur]--; trick = []; who = []; } else cur = (cur + 1) % n;
    }
    return need[pi];
  }
  const unseenFor = (S, pi) => { const known = new Set(S.seen.concat(S.players[pi].hand)); return Array.from({ length: DECK }, (_, i) => i).filter((c) => !known.has(c)); };
  function choose(S, pi, level) {
    const p = S.players[pi], n = S.players.length;
    if (S.phase === "trump") {
      const sum = [0, 0, 0, 0];
      for (const c of p.hand) if (c < 52) sum[suitOf(c)] += 6 + rankOf(c);
      return { t: "trump", suit: sum.indexOf(Math.max(...sum)) };
    }
    if (S.phase === "bid") {
      const no = forbidden(S), est = worth(p.hand, S.trump, n) + (level === 1 ? (Math.random() - 0.5) * 2.4 : 0);
      const near = [...Array(S.round + 1).keys()].filter((b) => b !== no).sort((a, b) => Math.abs(a - est) - Math.abs(b - est));
      if (level < 3) return { t: "bid", n: near[0] };
      const unseen = unseenFor(S, pi), N = 40;
      let best = near[0], top = -1e9;
      for (const b of near.slice(0, 3)) {
        let sum = 0;
        for (let k = 0; k < N; k++) { const off = Math.abs(rollout(S, pi, unseen, b, null)); sum += off ? -10 * off : 20 + 10 * b; }
        if (sum > top) { top = sum; best = b; }
      }
      return { t: "bid", n: best };
    }
    const trick = S.trick.map((x) => x.id), can = legal(p.hand, trick);
    if (level === 1 && rand(3) === 0) return { t: "play", id: can[rand(can.length)] };
    if (level < 3 || can.length === 1) return { t: "play", id: policy(p.hand, trick, S.trump, p.bid - p.tricks, n) };
    const unseen = unseenFor(S, pi), N = Math.max(12, Math.round(240 / can.length));
    let best = can[0], top = -1e9;
    for (const c of can) {
      let sum = 0;
      for (let k = 0; k < N; k++) { const off = Math.abs(rollout(S, pi, unseen, p.bid, c)); sum += off ? -10 * off : 20 + 10 * p.bid; }
      if (sum > top) { top = sum; best = c; }
    }
    return { t: "play", id: best };
  }
  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || !p.bot) return null;
    if (S.phase === "score") return p.ready ? null : { t: "ready" };
    if (S.cur !== pi) return null;
    return choose(S, pi, lvOf(S, pi));
  }
  function botPlan(S) {
    if (!S) return null;
    if (S.phase === "score") {
      const pi = S.players.findIndex((p) => p.bot && !p.ready);
      return pi < 0 ? null : { pi, delay: 500 + rand(500), key: `${S.uid}:${S.round}:s${pi}` };
    }
    if (S.cur < 0 || !S.players[S.cur].bot) return null;
    return { pi: S.cur, delay: Math.max(0, S.busy - Date.now()) + (S.phase === "play" ? 800 + rand(700) : 1100 + rand(900)), key: `${S.uid}:${S.turn}` };
  }

  // Everybody sees their own hand; of the others only how many cards they hold.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1, turnOf = me >= 0 && S.cur === me;
    return {
      me, phase: S.phase, cur: S.cur, turn: S.turn, rid: S.uid, round: S.round, rounds: lastRound(S), rule: S.rule, time: S.time, level: S.level, dealer: S.dealer, leader: S.leader,
      left: S.until ? Math.max(0, S.until - Date.now()) : 0, total: S.phase === "score" ? SCORE_MS : S.cur >= 0 ? S.time * 1000 : 0,
      card: S.card, trump: S.trump, trick: S.trick.map((x) => ({ pi: x.pi, id: x.id })), taker: S.phase === "trick" ? S.taker : -1,
      hand: me >= 0 ? S.players[me].hand.slice() : [], legal: turnOf && S.phase === "play" ? legal(S.players[me].hand, S.trick.map((x) => x.id)) : [],
      no: turnOf ? forbidden(S) : -1,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, score: p.score, bid: p.bid, tricks: p.tricks, count: p.hand.length, ready: p.ready, hist: p.hist.map((h) => h.slice()) })),
      log: S.log.slice(), last: S.last
    };
  }

  return { MAX_PLAYERS, MIN_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, ROUNDS, RULES, TIMES, SUITS, TRICK_MS,
    normRounds, normRule, normTime, normLevel, isWizard, isJester, suitOf, rankOf, cardName, leadSuit, legal, takes, points, power,
    newGame, nextDeadline, tick, act, botMove, botPlan, view };
});
