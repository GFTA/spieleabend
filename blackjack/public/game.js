// Blackjack engine. Pure state + rules, shared by the browser (single player) and the Node server (online). No DOM, no I/O.
// Everybody bets at the same time, then the seats play one after the other against the dealer; after the last round whoever
// holds the most chips wins. Six decks, the dealer stands on every 17 and looks for a blackjack first, a blackjack pays 3:2.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BlackjackGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 7;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const ROUNDS = { 5: "5 Runden", 10: "10 Runden", 15: "15 Runden", 20: "20 Runden" };
  const BANKS = { 500: "500", 1000: "1000", 2000: "2000" };
  const TIMES = { 0: "Ohne", 20: "20 s", 30: "30 s", 45: "45 s", 60: "60 s" };
  const DENOMS = [10, 20, 50, 100, 500]; // every bet is a multiple of 10, so halves (3:2, insurance) stay whole numbers
  const DECKS = 6, RESHUFFLE = 80, MAX_HANDS = 4;
  const DEAL_MS = 170, STEP_MS = 1100, PAY_MS = 5500, INSURE_S = 15; // DEAL_MS: one card after the other when the round is dealt

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const normRounds = (n) => (own(ROUNDS, n) ? +n : 10);
  const normBank = (n) => (own(BANKS, n) ? +n : 1000);
  const normTime = (n) => (own(TIMES, n) ? +n : 30);
  const normLevel = (n) => (own(LEVELS, n) ? +n : 2);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);

  // ---------- cards: a number from 0 to 6 * 52 - 1 ----------
  const rankOf = (id) => (id % 13) + 1; // 1 = ace, 11 to 13 = jack, queen, king
  const suitOf = (id) => Math.floor((id % 52) / 13);
  const valueOf = (id) => Math.min(10, rankOf(id)); // the ace counts 1 here, total() adds the 10
  function total(cards) {
    let sum = 0, ace = false;
    for (const c of cards) { if (c == null) continue; sum += valueOf(c); if (rankOf(c) === 1) ace = true; }
    const soft = ace && sum <= 11;
    return { sum: soft ? sum + 10 : sum, soft };
  }
  const isBJ = (cards) => cards.length === 2 && total(cards).sum === 21;
  function freshShoe() {
    const s = Array.from({ length: DECKS * 52 }, (_, i) => i);
    for (let i = s.length - 1; i > 0; i--) { const j = rand(i + 1); [s[i], s[j]] = [s[j], s[i]]; }
    return s;
  }

  const staked = (p) => p.hands.reduce((n, h) => n + h.bet, 0) + p.ins;
  // chips with what still lies on the table (for a game that is ended early)
  const worth = (p, phase) => p.chips + p.bet + (phase === "pay" || phase === "roundEnd" ? 0 : staked(p));
  const broke = (p) => p.out || p.chips + p.bet < DENOMS[0];
  const inRound = (p) => p.hands.length > 0;
  const allReady = (S) => S.players.every((p) => p.ready);

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // players: [{ name, bot, avatar }]; opts: { rounds, bank, time, level }
  function newGame(players, opts = {}) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      rounds: normRounds(opts.rounds), bank: normBank(opts.bank), time: normTime(opts.time), level: normLevel(opts.level), game: 0
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    startGame(S);
    return S;
  }

  function startGame(S) {
    S.game++;
    S.round = 0; S.turn = 0; S.seq = 0; S.busy = 0;
    S.log = []; S.last = null;
    S.shoe = freshShoe();
    for (const p of S.players) Object.assign(p, { chips: S.bank, bet: 0, order: [], prev: 0, hands: [], ins: 0, ready: false, out: false, result: null, plan: null, naturals: 0, best: 0 });
    openBets(S, []);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch. Drawn last, so a seeded tutorial deals the same game
  }

  function openBets(S, events) {
    S.round++;
    S.phase = "bet"; S.cur = -1; S.hi = 0;
    S.dealer = []; S.open = false;
    S.until = S.time ? Date.now() + S.time * 1000 : 0;
    if (S.shoe.length < RESHUFFLE) { S.shoe = freshShoe(); log(S, "Der Dealer mischt neu."); events.push({ t: "shuffle" }); }
    for (const p of S.players) Object.assign(p, { bet: 0, order: [], hands: [], ins: 0, result: null, plan: null, ready: broke(p) });
    log(S, `Runde ${S.round} von ${S.rounds}: Bitte setzen.`);
  }

  const draw = (S) => { if (!S.shoe.length) S.shoe = freshShoe(); return S.shoe.pop(); };

  // everybody is ready or the time is up: the cards come
  function deal(S, events) {
    const seats = S.players.map((_, i) => i).filter((i) => S.players[i].bet > 0);
    for (const p of S.players) p.ready = true;
    if (!seats.length) { log(S, "Niemand hat gesetzt."); after(S, events); return; }
    for (const i of seats) { const p = S.players[i]; p.prev = p.bet; p.hands = [{ cards: [], bet: p.bet, st: "play" }]; p.bet = 0; p.order = []; }
    for (let k = 0; k < 2; k++) {
      for (const i of seats) S.players[i].hands[0].cards.push(draw(S));
      S.dealer.push(draw(S));
    }
    for (const i of seats) {
      const p = S.players[i], h = p.hands[0];
      if (isBJ(h.cards)) { h.st = "bj"; p.naturals++; log(S, `${p.name} hat einen Blackjack!`); }
    }
    events.push({ t: "deal", seats });
    S.busy = Date.now() + (seats.length * 2 + 2) * DEAL_MS + 500; // the cards are still flying: nobody moves, no clock runs yet
    if (rankOf(S.dealer[0]) !== 1) { peek(S, events); return; }
    S.phase = "insure";
    S.until = S.time ? S.busy + INSURE_S * 1000 : 0;
    for (const i of seats) S.players[i].ready = S.players[i].chips < S.players[i].hands[0].bet / 2;
    if (allReady(S)) peek(S, events);
  }

  // the dealer looks at the hidden card under an ace or a ten: with a blackjack the round is over at once
  function peek(S, events) {
    for (const p of S.players) p.ready = true;
    if (isBJ(S.dealer)) { toDealer(S); return; }
    if (rankOf(S.dealer[0]) === 1) { log(S, "Der Dealer hat keinen Blackjack."); events.push({ t: "peek" }); }
    S.phase = "play";
    nextHand(S, 0, 0);
  }

  // the next hand that still has to play, from seat pi, hand hi on
  function nextHand(S, pi, hi) {
    for (let i = pi; i < S.players.length; i++) {
      const hands = S.players[i].hands;
      for (let h = i === pi ? hi : 0; h < hands.length; h++) {
        if (hands[h].st !== "play") continue;
        if (total(hands[h].cards).sum === 21) { hands[h].st = "stand"; continue; }
        S.cur = i; S.hi = h; S.turn++;
        clock(S);
        return;
      }
    }
    toDealer(S);
  }
  function clock(S) { S.seq++; S.until = S.time && !S.players[S.cur].bot ? Math.max(Date.now(), S.busy) + S.time * 1000 : 0; }
  function toDealer(S) { S.phase = "dealer"; S.cur = -1; S.hi = 0; S.until = Math.max(Date.now() + STEP_MS, S.busy + 400); }

  // one visible step of the dealer: turn the hidden card, draw, or pay
  function dealerStep(S, events) {
    const live = S.players.some((p) => p.hands.some((h) => h.st === "stand"));
    if (!S.open) {
      S.open = true;
      const bj = isBJ(S.dealer);
      log(S, bj ? "Der Dealer hat einen Blackjack!" : `Der Dealer hat ${total(S.dealer).sum}.`);
      events.push({ t: "hole", id: S.dealer[1], bj });
    } else if (live && total(S.dealer).sum < 17) {
      const id = draw(S);
      S.dealer.push(id);
      const t = total(S.dealer).sum;
      log(S, t > 21 ? `Der Dealer überkauft sich mit ${t}.` : `Der Dealer zieht und hat ${t}.`);
      events.push({ t: "dcard", id, bust: t > 21 });
    } else { pay(S, events); return; }
    S.until = Date.now() + STEP_MS;
  }

  function pay(S, events) {
    const dt = total(S.dealer).sum, dbj = isBJ(S.dealer), wins = [];
    S.players.forEach((p, pi) => {
      if (!inRound(p)) return;
      const stake = staked(p);
      let back = dbj ? p.ins * 3 : 0;
      for (const h of p.hands) {
        const t = total(h.cards).sum;
        if (h.st === "bust") h.res = "bust";
        else if (h.st === "bj") h.res = dbj ? "push" : "bj";
        else if (dbj || (dt <= 21 && dt > t)) h.res = "lose";
        else h.res = dt > 21 || t > dt ? "win" : "push";
        back += h.res === "bj" ? h.bet * 2.5 : h.res === "win" ? h.bet * 2 : h.res === "push" ? h.bet : 0;
      }
      p.chips += back;
      p.result = { stake, back, net: back - stake };
      p.best = Math.max(p.best, back - stake);
      wins.push({ pi, stake, back });
    });
    S.phase = "pay";
    S.until = Date.now() + PAY_MS;
    for (const p of S.players) p.ready = p.bot || p.out;
    const names = wins.filter((w) => w.back > w.stake).map((w) => `${S.players[w.pi].name} +${w.back - w.stake}`);
    log(S, names.length ? names.join(", ") : wins.some((w) => w.back === w.stake) ? "Niemand gewinnt etwas dazu." : "Die Bank gewinnt.");
    events.push({ t: "pay", wins });
  }

  function endGame(S, events) {
    const top = Math.max(...S.players.map((p) => p.chips));
    // alone at the table you play against the bank: only more chips than at the start are a win
    const winners = S.players.length === 1 && top <= S.bank ? [] : S.players.map((_, i) => i).filter((i) => S.players[i].chips === top && !S.players[i].out);
    for (const i of winners) S.players[i].wins++;
    S.phase = "roundEnd"; S.cur = -1; S.until = 0;
    S.last = { winners, over: true, chips: S.players.map((p) => p.chips) };
    log(S, winners.length ? `${winners.map((i) => S.players[i].name).join(" und ")} ${winners.length > 1 ? "gewinnen" : "gewinnt"} mit ${top} Chips.` : "Die Bank gewinnt.");
    events.push({ t: "end", winners });
  }

  // the round is through: the next one, or the end (last round, nobody left to play for, or only one of several still has chips)
  function after(S, events) {
    const humans = S.players.filter((p) => !p.bot), left = S.players.filter((p) => !broke(p));
    if (S.round >= S.rounds || !left.length || (humans.length && humans.every(broke)) || (S.players.length > 1 && left.length === 1)) endGame(S, events);
    else { openBets(S, events); events.push({ t: "open", round: S.round }); }
  }

  const nextDeadline = (S) => (S && S.until ? Math.max(0, S.until - Date.now()) : -1);

  // the clock: called by the server and by the browser in single player
  function tick(S) {
    const events = [];
    if (!S || !S.until || Date.now() < S.until) return events;
    if (S.phase === "bet") deal(S, events);
    else if (S.phase === "insure") { peek(S, events); events.push({ t: "step" }); }
    else if (S.phase === "play") { events.push({ t: "timeout", pi: S.cur }); stand(S, events); }
    else if (S.phase === "dealer") dealerStep(S, events);
    else if (S.phase === "pay") after(S, events);
    return events;
  }

  function stand(S, events) {
    const p = S.players[S.cur], h = p.hands[S.hi];
    h.st = "stand";
    log(S, `${p.name} bleibt bei ${total(h.cards).sum}.`);
    events.push({ t: "stand", pi: S.cur, h: S.hi });
    nextHand(S, S.cur, S.hi + 1);
  }

  // what the player whose turn it is may do (null: nobody)
  function options(S) {
    if (S.phase !== "play" || S.cur < 0) return null;
    const p = S.players[S.cur], h = p.hands[S.hi], two = h.cards.length === 2, rich = p.chips >= h.bet;
    return { hit: true, stand: true, double: two && rich, split: two && rich && p.hands.length < MAX_HANDS && valueOf(h.cards[0]) === valueOf(h.cards[1]) };
  }

  // Actions: bet {amt}, undo, clear, rebet, ready | insure {on} | hit, stand, double, split | skip {pi}, giveup, next
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = Number.isInteger(pi) ? S.players[pi] : null;
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    // somebody got ready: once everybody is, the round goes on
    const goOn = () => {
      if (!allReady(S)) return;
      if (S.phase === "bet") deal(S, events);
      else if (S.phase === "insure") peek(S, events);
      else if (S.phase === "pay") after(S, events);
    };

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Spiel läuft noch.");
      startGame(S);
      events.push({ t: "open", round: 1 });
      return ok();
    }
    if (S.phase === "roundEnd") return fail("Das Spiel ist vorbei.");

    if (a.t === "ready") {
      if (S.phase !== "bet" && S.phase !== "pay") return fail("Gerade nicht.");
      if (P.ready) return fail("Du bist schon fertig.");
      P.ready = true;
      events.push({ t: "ready", pi });
      goOn();
      return ok();
    }
    if (["bet", "undo", "clear", "rebet"].includes(a.t)) {
      if (S.phase !== "bet") return fail("Gesetzt wird erst wieder in der nächsten Runde.");
      if (P.out) return fail("Du hast den Tisch verlassen.");
      if (a.t === "bet") {
        if (!DENOMS.includes(a.amt)) return fail("Diesen Chip gibt es nicht.");
        if (P.chips < a.amt) return fail("Dafür reichen deine Chips nicht.");
        P.chips -= a.amt; P.bet += a.amt; P.order.push(a.amt);
        events.push({ t: "bet", pi, amt: a.amt });
      } else if (a.t === "rebet") {
        if (P.bet) return fail("Erst alle Chips zurücknehmen.");
        if (!P.prev) return fail("Es gibt noch keinen letzten Einsatz.");
        if (P.prev > P.chips) return fail("Dafür reichen deine Chips nicht mehr.");
        let rest = P.prev;
        for (const d of DENOMS.slice().reverse()) while (rest >= d) { P.order.push(d); rest -= d; }
        P.chips -= P.prev; P.bet = P.prev;
        events.push({ t: "bet", pi, amt: P.prev });
      } else {
        if (!P.order.length) return fail("Du hast noch nichts gesetzt.");
        const amt = a.t === "undo" ? P.order.pop() : P.bet;
        if (a.t === "clear") P.order = [];
        P.chips += amt; P.bet -= amt;
        events.push({ t: "undo", pi, amt });
      }
      P.ready = false;
      return ok();
    }
    if (a.t === "insure") {
      if (S.phase !== "insure" || P.ready || !inRound(P)) return fail("Gerade gibt es keine Versicherung.");
      if (typeof a.on !== "boolean") return fail("Ja oder nein?");
      if (a.on) { P.ins = P.hands[0].bet / 2; P.chips -= P.ins; log(S, `${P.name} versichert sich.`); }
      P.ready = true;
      events.push({ t: "insure", pi, on: a.on });
      goOn();
      return ok();
    }
    if (a.t === "skip") { // the host (or the admin) moves on without somebody who is away
      const ti = a.pi === undefined ? S.cur : a.pi, T = Number.isInteger(ti) ? S.players[ti] : null;
      if (!T || (S.phase === "play" ? ti !== S.cur : T.ready)) return fail("Auf den Spieler wartet niemand.");
      events.push({ t: "skip", pi: ti });
      if (S.phase === "play") stand(S, events); else { T.ready = true; goOn(); }
      return ok();
    }
    if (a.t === "giveup") {
      if (P.out) return fail("Du hast den Tisch schon verlassen.");
      const mine = S.phase === "play" && S.cur === pi;
      Object.assign(P, { out: true, chips: 0, bet: 0, order: [], hands: [], ins: 0, ready: true });
      log(S, `${P.name} steht vom Tisch auf.`);
      events.push({ t: "giveup", pi });
      if (mine) nextHand(S, pi + 1, 0); else goOn();
      return ok();
    }

    if (!["hit", "stand", "double", "split"].includes(a.t)) return fail("Unbekannte Aktion.");
    if (S.phase !== "play") return fail("Gerade ist niemand am Zug.");
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
    const o = options(S), h = P.hands[S.hi];
    if (a.t === "stand") { stand(S, events); return ok(); }
    if (a.t === "split") {
      if (!o.split) return fail("Diese Hand kannst du nicht teilen.");
      const aces = rankOf(h.cards[0]) === 1, second = { cards: [h.cards.pop()], bet: h.bet, st: "play" };
      P.chips -= h.bet;
      P.hands.splice(S.hi + 1, 0, second);
      h.cards.push(draw(S)); second.cards.push(draw(S));
      if (aces) h.st = second.st = "stand"; // split aces get one card each
      log(S, `${P.name} teilt.`);
      events.push({ t: "split", pi, h: S.hi, ids: [h.cards[1], second.cards[1]] });
      nextHand(S, pi, S.hi);
      return ok();
    }
    if (a.t === "double") {
      if (!o.double) return fail("Verdoppeln geht nur mit zwei Karten und genug Chips.");
      P.chips -= h.bet; h.bet *= 2; h.dbl = true;
    }
    const id = draw(S), hi = S.hi;
    h.cards.push(id);
    const t = total(h.cards).sum;
    if (t > 21) h.st = "bust"; else if (t === 21 || a.t === "double") h.st = "stand";
    log(S, `${P.name} ${a.t === "double" ? "verdoppelt" : "zieht"} und ${t > 21 ? `überkauft sich mit ${t}` : `hat ${t}`}.`);
    events.push({ t: "card", pi, h: hi, id, dbl: a.t === "double", bust: t > 21 });
    if (h.st === "play") clock(S); else nextHand(S, pi, hi + 1);
    return ok();
  }

  // ---------- the best move by the book (computers and the hint button) ----------
  // six decks, the dealer stands on 17, double after a split allowed
  function advise(cards, up, o) {
    const t = total(cards), d = valueOf(up) === 1 ? 11 : valueOf(up), v = valueOf(cards[0]), within = (a, b) => d >= a && d <= b;
    if (o.split) {
      if (v === 1 || v === 8) return "split";
      if ((v === 2 || v === 3 || v === 7) && within(2, 7)) return "split";
      if (v === 6 && within(2, 6)) return "split";
      if (v === 4 && within(5, 6)) return "split";
      if (v === 9 && (within(2, 6) || within(8, 9))) return "split";
    }
    if (t.soft) {
      if (t.sum >= 19) return "stand";
      if (o.double && ((t.sum >= 17 && within(3, 6)) || (t.sum >= 15 && within(4, 6)) || within(5, 6))) return "double";
      return t.sum === 18 && d <= 8 ? "stand" : "hit";
    }
    if (t.sum >= 17) return "stand";
    if (t.sum >= 13) return d <= 6 ? "stand" : "hit";
    if (t.sum === 12) return within(4, 6) ? "stand" : "hit";
    if (o.double && ((t.sum === 11 && d <= 10) || (t.sum === 10 && d <= 9) || (t.sum === 9 && within(3, 6)))) return "double";
    return "hit";
  }

  // a computer bets a few chips it can afford, one after the other
  function plan(p) {
    const share = [0.04, 0.07, 0.12, 0.2][rand(4)], out = [];
    let rest = Math.min(p.chips, Math.max(DENOMS[0], Math.round((p.chips * share) / 10) * 10));
    for (const d of DENOMS.slice().reverse()) while (rest >= d && out.length < 4) { out.push(d); rest -= d; }
    return out;
  }
  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || !p.bot) return null;
    if (S.phase === "bet" && !p.ready) {
      if (!p.plan) p.plan = plan(p);
      while (p.plan.length) { const amt = p.plan.shift(); if (p.chips >= amt) return { t: "bet", amt }; }
      return { t: "ready" };
    }
    if (S.phase === "insure" && !p.ready) return { t: "insure", on: lvOf(S, pi) === 1 && rand(3) === 0 };
    if (S.phase === "pay" && !p.ready) return { t: "ready" };
    if (S.phase !== "play" || S.cur !== pi) return null;
    const h = p.hands[S.hi];
    if (rand(100) < [0, 28, 7, 0][lvOf(S, pi)]) return { t: total(h.cards).sum >= 15 ? "stand" : "hit" }; // a guess instead of the book
    return { t: advise(h.cards, S.dealer[0], options(S)) };
  }
  function botPlan(S) {
    if (!S) return null;
    const wait = Math.max(0, S.busy - Date.now());
    if (S.phase === "play") {
      const p = S.players[S.cur];
      return p && p.bot ? { pi: S.cur, delay: wait + 1000 + rand(700), key: `${S.uid}:${S.round}:p${S.seq}` } : null;
    }
    if (!["bet", "insure", "pay"].includes(S.phase)) return null;
    // all at the same time: the pauses are shared, so a full table is not slower than a single computer
    const left = (p) => (p.plan ? p.plan.length : 99), open = S.players.map((_, i) => i).filter((i) => S.players[i].bot && !S.players[i].ready);
    if (!open.length) return null;
    const pi = open.reduce((x, y) => (left(S.players[y]) > left(S.players[x]) ? y : x)), p = S.players[pi];
    return { pi, delay: wait + Math.round((p.plan ? 450 + rand(400) : 800 + rand(900)) / open.length), key: `${S.uid}:${S.round}:${S.phase}:${pi}:${p.plan ? p.plan.length : -1}` };
  }

  // The dealer's second card stays hidden until it is turned over; everything else on the table is public.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    return {
      me, phase: S.phase, cur: S.cur, hi: S.hi, turn: S.turn, seq: S.seq, rid: S.uid, round: S.round, rounds: S.rounds, bank: S.bank, time: S.time, level: S.level,
      left: S.until ? Math.max(0, S.until - Date.now()) : 0,
      total: S.phase === "bet" || S.phase === "play" ? S.time * 1000 : S.phase === "insure" && S.time ? INSURE_S * 1000 : 0,
      shoe: S.shoe.length, dealer: S.open ? S.dealer.slice() : S.dealer.map((c, i) => (i ? null : c)), open: S.open,
      opts: S.cur === me && me >= 0 ? options(S) : null,
      players: S.players.map((p, i) => ({
        name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, chips: p.chips, bet: p.bet, prev: p.prev, ins: p.ins, ready: p.ready, out: p.out, broke: broke(p) && !inRound(p),
        hands: p.hands.map((h) => ({ cards: h.cards.slice(), bet: h.bet, st: h.st, dbl: !!h.dbl, res: h.res || null })), result: p.result, naturals: p.naturals, best: p.best
      })),
      log: S.log.slice(), last: S.last
    };
  }

  return { MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, ROUNDS, BANKS, TIMES, DENOMS, DECKS, DEAL_MS, STEP_MS, PAY_MS,
    normRounds, normBank, normTime, normLevel, rankOf, suitOf, valueOf, total, isBJ, staked, worth, options, advise,
    newGame, nextDeadline, tick, act, botMove, botPlan, view };
});
