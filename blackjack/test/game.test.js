"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

const C = (rank, suit = 0) => suit * 13 + rank - 1; // a card by rank (1 = ace) and suit
const people = (n) => Array.from({ length: n }, (_, i) => ({ name: "P" + i }));
const bots = (n) => Array.from({ length: n }, (_, i) => ({ name: "B" + i, bot: true }));
// the next cards from the shoe, in this order (deal: every seat, dealer, every seat, dealer)
const stack = (S, ...cards) => { S.shoe.push(...cards.slice().reverse()); };
const go = (S, pi, a) => { const r = G.act(S, pi, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); return r.events; };
const jump = (S) => { S.until = 1; return G.tick(S); };
function start(cards, bets = [100], opts = {}) {
  const S = G.newGame(people(bets.length), { time: 0, ...opts });
  stack(S, ...cards);
  bets.forEach((b, i) => { for (const d of [500, 100, 50, 20, 10]) while (b >= d) { go(S, i, { t: "bet", amt: d }); b -= d; } });
  bets.forEach((_, i) => go(S, i, { t: "ready" }));
  return S;
}
const settle = (S) => { let n = 0; while (S.phase === "dealer" && n++ < 20) jump(S); assert.strictEqual(S.phase, "pay"); };

test("totals: aces count 11 as long as it fits", () => {
  assert.deepStrictEqual(G.total([C(1), C(13)]), { sum: 21, soft: true });
  assert.deepStrictEqual(G.total([C(1), C(1), C(9)]), { sum: 21, soft: true });
  assert.deepStrictEqual(G.total([C(1), C(6), C(10)]), { sum: 17, soft: false });
  assert.ok(G.isBJ([C(1), C(11)]));
  assert.ok(!G.isBJ([C(7), C(7), C(7)]));
  const S = G.newGame(people(1));
  assert.strictEqual(new Set(S.shoe).size, 6 * 52);
});

test("betting: chips move, undo and rebet, only real chips count", () => {
  const S = G.newGame(people(2), { time: 0, bank: 500 });
  go(S, 0, { t: "bet", amt: 100 }); go(S, 0, { t: "bet", amt: 20 });
  assert.deepStrictEqual([S.players[0].chips, S.players[0].bet], [380, 120]);
  go(S, 0, { t: "undo" });
  assert.deepStrictEqual([S.players[0].chips, S.players[0].bet], [400, 100]);
  assert.ok(!G.act(S, 0, { t: "bet", amt: 500 }).ok);
  assert.ok(!G.act(S, 0, { t: "bet", amt: 7 }).ok);
  assert.ok(!G.act(S, 0, { t: "rebet" }).ok);
  go(S, 0, { t: "clear" });
  assert.deepStrictEqual([S.players[0].chips, S.players[0].bet], [500, 0]);
  go(S, 0, { t: "bet", amt: 50 });
  stack(S, C(10), C(10), C(9), C(8)); // P0 19, dealer 18
  go(S, 0, { t: "ready" });
  assert.strictEqual(S.phase, "bet"); // the other one has not decided yet
  go(S, 1, { t: "ready" }); // sits this one out
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.players[1].hands.length, 0);
  go(S, 0, { t: "stand" }); settle(S);
  assert.strictEqual(S.players[0].chips, 550);
  go(S, 0, { t: "ready" }); go(S, 1, { t: "ready" });
  assert.strictEqual(S.round, 2);
  go(S, 0, { t: "rebet" });
  assert.strictEqual(S.players[0].bet, 50);
});

test("win, lose, push and bust", () => {
  // three seats: 20, 18, 12 + 10; the dealer 10 + 8
  const S = start([C(10), C(10), C(10), C(10), C(13), C(8), C(2), C(8), C(12)], [100, 100, 100]);
  go(S, 0, { t: "stand" }); go(S, 1, { t: "stand" });
  const ev = go(S, 2, { t: "hit" });
  assert.ok(ev[0].bust);
  settle(S);
  assert.deepStrictEqual(S.players.map((p) => p.hands[0].res), ["win", "push", "bust"]);
  assert.deepStrictEqual(S.players.map((p) => p.chips), [1100, 1000, 900]);
});

test("blackjack pays 3:2 and does not play, against a dealer's blackjack it is a push", () => {
  let S = start([C(1), C(9), C(13), C(9)], [30]);
  assert.strictEqual(S.phase, "dealer");
  settle(S);
  assert.strictEqual(S.players[0].hands[0].res, "bj");
  assert.strictEqual(S.players[0].chips, 1045);
  S = start([C(1), C(10), C(13), C(1, 1)], [100]);
  assert.strictEqual(S.phase, "dealer"); // the dealer looked under the ten
  settle(S);
  assert.strictEqual(S.players[0].hands[0].res, "push");
  assert.strictEqual(S.players[0].chips, 1000);
});

test("insurance against an ace: pays 2:1 with a dealer's blackjack, is lost otherwise", () => {
  let S = start([C(10), C(1), C(9), C(13)], [100]);
  assert.strictEqual(S.phase, "insure");
  assert.ok(!G.act(S, 0, { t: "hit" }).ok);
  go(S, 0, { t: "insure", on: true });
  assert.strictEqual(S.phase, "dealer");
  settle(S);
  assert.strictEqual(S.players[0].chips, 1000); // 100 lost, 50 insured pay 100
  S = start([C(10), C(1), C(9), C(6)], [100]);
  go(S, 0, { t: "insure", on: true });
  assert.strictEqual(S.phase, "play");
  go(S, 0, { t: "stand" }); settle(S);
  assert.strictEqual(S.dealer.length, 2); // ace and six: the dealer stands on a soft 17
  assert.strictEqual(S.players[0].chips, 1050); // 100 won, 50 insurance lost
});

test("double: the bet doubles, one card, then the hand is over", () => {
  const S = start([C(6), C(6), C(5), C(10), C(10), C(9)], [100]);
  const o = G.options(S);
  assert.ok(o.double && !o.split);
  go(S, 0, { t: "double" });
  assert.strictEqual(S.phase, "dealer");
  settle(S);
  assert.strictEqual(S.players[0].hands[0].bet, 200);
  assert.strictEqual(S.players[0].chips, 1200); // 21 against 25
});

test("split: two hands with their own bets, up to four, aces get one card each", () => {
  let S = start([C(8), C(6), C(8, 1), C(10), C(8, 2), C(3), C(10), C(10), C(2)], [100]);
  go(S, 0, { t: "split" }); // 8+8 and 8+3
  assert.strictEqual(S.players[0].hands.length, 2);
  assert.strictEqual(S.players[0].chips, 800);
  go(S, 0, { t: "split" }); // 8+10, 8+10, 8+3
  assert.deepStrictEqual(S.players[0].hands.map((h) => G.total(h.cards).sum), [18, 18, 11]);
  go(S, 0, { t: "stand" }); go(S, 0, { t: "stand" });
  assert.strictEqual(S.hi, 2);
  go(S, 0, { t: "stand" });
  S = start([C(1), C(9), C(1, 1), C(9), C(13), C(5)], [100]);
  go(S, 0, { t: "split" });
  assert.strictEqual(S.phase, "dealer");
  assert.strictEqual(S.players[0].hands[0].st, "stand"); // 21 after a split is no blackjack
  settle(S);
  assert.strictEqual(S.players[0].chips, 1000); // one hand 21 wins, one 16 loses
  S = start([C(8), C(6), C(9), C(10)], [100]);
  assert.ok(!G.act(S, 0, { t: "split" }).ok);
});

test("the dealer draws to 17 and does not draw when everybody is through", () => {
  const S = start([C(10), C(2), C(13), C(3), C(4), C(6), C(9)], [100]);
  go(S, 0, { t: "stand" }); settle(S);
  assert.strictEqual(G.total(S.dealer).sum, 24);
  assert.strictEqual(S.players[0].chips, 1100);
  const T = start([C(10), C(2), C(6), C(3), C(10)], [100]);
  go(T, 0, { t: "hit" }); settle(T);
  assert.strictEqual(T.dealer.length, 2);
});

test("the hidden card is in no view and no event before it is turned over", () => {
  const S = start([C(10), C(9), C(6), C(7, 3)], [100]);
  for (const pi of [-1, 0]) assert.deepStrictEqual(G.view(S, pi).dealer, [C(9), null]);
  assert.strictEqual(G.view(S, 0).shoe, S.shoe.length);
  go(S, 0, { t: "stand" });
  assert.strictEqual(G.view(S, 0).dealer[1], null);
  assert.deepStrictEqual(jump(S), [{ t: "hole", id: C(7, 3), bj: false }]);
  assert.strictEqual(G.view(S, 0).dealer[1], C(7, 3));
});

test("the clock: no bet means sitting out, a turn that runs out stands", () => {
  const S = G.newGame(people(2), { time: 20 });
  assert.ok(G.nextDeadline(S) > 19000);
  go(S, 0, { t: "bet", amt: 100 });
  stack(S, C(10), C(10), C(5), C(8));
  jump(S);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.cur, 0);
  assert.strictEqual(jump(S)[0].t, "timeout");
  assert.strictEqual(S.phase, "dealer");
  const T = G.newGame(people(1), { time: 0 });
  assert.strictEqual(G.nextDeadline(T), -1);
});

test("the end: after the last round the most chips win, alone only a plus counts, broke ends it", () => {
  const S = start([C(10), C(10), C(9), C(5), C(8), C(4)], [100, 50], { rounds: 5 });
  S.round = 5;
  go(S, 0, { t: "stand" }); go(S, 1, { t: "stand" }); settle(S);
  go(S, 0, { t: "ready" }); go(S, 1, { t: "ready" });
  assert.strictEqual(S.phase, "roundEnd");
  assert.ok(S.last.over);
  const uid = S.uid;
  go(S, 0, { t: "next" });
  assert.notStrictEqual(S.uid, uid);
  assert.strictEqual(S.players[0].chips, 1000);

  const T = start([C(10), C(10), C(7), C(9)], [500], { bank: 500 });
  go(T, 0, { t: "stand" }); settle(T);
  go(T, 0, { t: "ready" });
  assert.strictEqual(T.phase, "roundEnd");
  assert.deepStrictEqual(T.last.winners, []);
});

test("giving up: the seat is empty, the game goes on for the others", () => {
  const S = start([C(10), C(10), C(9), C(5), C(8), C(8)], [100, 50]);
  go(S, 0, { t: "giveup" });
  assert.strictEqual(S.cur, 1);
  go(S, 1, { t: "stand" }); settle(S);
  go(S, 1, { t: "ready" });
  assert.strictEqual(S.phase, "roundEnd"); // only one is left
  assert.deepStrictEqual(S.last.winners, [1]);
});

test("basic strategy: a few known plays", () => {
  const o = { double: true, split: false }, sp = { double: true, split: true };
  assert.strictEqual(G.advise([C(10), C(6)], C(10), o), "hit");
  assert.strictEqual(G.advise([C(10), C(6)], C(6), o), "stand");
  assert.strictEqual(G.advise([C(10), C(2)], C(2), o), "hit");
  assert.strictEqual(G.advise([C(6), C(5)], C(6), o), "double");
  assert.strictEqual(G.advise([C(1), C(7)], C(9), o), "hit");
  assert.strictEqual(G.advise([C(1), C(7)], C(5), o), "double");
  assert.strictEqual(G.advise([C(8), C(8)], C(10), sp), "split");
  assert.strictEqual(G.advise([C(13), C(12)], C(6), sp), "stand");
  assert.strictEqual(G.advise([C(9), C(9)], C(7), sp), "stand");
});

// computers play everything: legal moves only, chips stay whole, the game ends
function playOut(S) {
  let n = 0;
  while (S.phase !== "roundEnd" && n++ < 20000) {
    const p = G.botPlan(S);
    if (p) { const a = G.botMove(S, p.pi); const r = G.act(S, p.pi, a); assert.ok(r.ok, JSON.stringify(a) + r.error); } else jump(S);
    for (const q of S.players) assert.ok(Number.isInteger(q.chips) && q.chips >= 0);
  }
  assert.strictEqual(S.phase, "roundEnd");
}
test("computers finish whole games, fast, and the book is close to even", () => {
  const t0 = Date.now();
  let net = 0, staked = 0;
  for (let i = 0; i < 150; i++) {
    const S = G.newGame(bots(1 + (i % 7)), { rounds: 20, bank: 2000, level: 3, time: 0 });
    const act = G.act;
    let n = 0;
    while (S.phase !== "roundEnd" && n++ < 20000) {
      const p = G.botPlan(S);
      if (p) { const r = act(S, p.pi, G.botMove(S, p.pi)); assert.ok(r.ok); } else for (const e of jump(S)) if (e.t === "pay") for (const w of e.wins) { net += w.back - w.stake; staked += w.stake; }
    }
    assert.strictEqual(S.phase, "roundEnd");
  }
  for (const level of [1, 2]) playOut(G.newGame(bots(5), { rounds: 10, level, time: 30 }));
  assert.ok(Date.now() - t0 < 5000);
  assert.ok(Math.abs(net / staked) < 0.06, `edge ${net / staked}`);
});

test("the pace of the computers is human and does not grow with their number", () => {
  const S = G.newGame(people(1).concat(bots(1)), { time: 0 });
  assert.ok(G.botPlan(S).delay >= 400);
  const T = start([C(10), C(9), C(6), C(7)], [100]);
  T.players[0].bot = true;
  assert.ok(G.botPlan(T).delay >= 900);
});

test("hostile messages change nothing", () => {
  const S = start([C(10), C(10), C(9), C(5), C(8), C(8)], [100, 50]);
  const T = G.newGame(people(2), { time: 0 });
  const bad = [null, undefined, 5, "hit", [], {}, { t: 1 }, { t: "constructor" }, { t: "__proto__" }, { t: "bet" }, { t: "bet", amt: "constructor" }, { t: "bet", amt: "100" }, { t: "bet", amt: -10 }, { t: "bet", amt: NaN }, { t: "bet", amt: [10] },
    { t: "insure", on: "x" }, { t: "insure" }, { t: "skip", pi: "constructor" }, { t: "skip", pi: 99 }, { t: "skip", pi: null }, { t: "split" }, { t: "next" }, { t: "toString" }];
  for (const X of [S, T]) for (const a of bad) {
    const before = JSON.stringify(X);
    assert.ok(!G.act(X, 0, a).ok, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(X), before);
  }
  assert.ok(!G.act(S, 1, { t: "hit" }).ok); // not their turn
  assert.ok(!G.act(S, "constructor", { t: "hit" }).ok);
  assert.strictEqual(G.newGame(people(1), { rounds: "constructor", bank: "__proto__", time: "toString", level: {} }).rounds, 10);
});

test("random strength (level 0): every seat rolls its own, it stays secret, and the computer plays like it", () => {
  const mk = (level) => G.newGame(bots(3), { rounds: 5, level }), rolled = new Set();
  for (let k = 0; k < 40; k++) {
    const S = mk(0);
    S.players.forEach((p) => { assert.ok([1, 2, 3].includes(p.lvl)); rolled.add(p.lvl); });
    assert.strictEqual(G.view(S, 0).level, 0);
    assert.ok(!JSON.stringify(G.view(S, 0)).includes('"lvl"'));
  }
  assert.strictEqual(rolled.size, 3);
  assert.ok(mk(2).players.every((p) => p.lvl === undefined), "a fixed strength is not rolled");
  assert.strictEqual(G.normLevel("0"), 0); assert.strictEqual(G.normLevel(null), 2); assert.strictEqual(G.normLevel(""), 2);
  // the same position and the same luck: seat pi with lvl x decides like level x, whatever the other seats are
  const think = (S, pi, level, lvl) => {
    const T = JSON.parse(JSON.stringify(S)), real = Math.random; let s = 4711;
    T.level = level; T.players.forEach((p, i) => { p.lvl = i === pi ? lvl : 1 + (lvl % 3); });
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    try { return G.botMove(T, pi); } finally { Math.random = real; }
  };
  const S = mk(2);
  for (let k = 0; k < 150 && S.phase !== "roundEnd"; k++) {
    const p = G.botPlan(S);
    if (!p) { jump(S); continue; }
    const pi = p.pi;
    for (const lv of [1, 2, 3]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
    assert.ok(G.act(S, pi, G.botMove(S, pi)).ok);
  }
});
