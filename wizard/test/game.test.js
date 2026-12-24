"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

const W = 56, W2 = 57, N = 52, N2 = 53, C = (suit, rank) => suit * 13 + rank - 1; // suits: 0 red, 1 yellow, 2 green, 3 blue
const people = (n) => Array.from({ length: n }, (_, i) => ({ name: "P" + i }));
const bots = (n) => Array.from({ length: n }, (_, i) => ({ name: "B" + i, bot: true }));
const go = (S, pi, a) => { const r = G.act(S, pi, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); return r.events; };
const jump = (S) => { S.until = 1; return G.tick(S); };
// a round with these hands; the person after the dealer (seat 0) begins
function table(hands, trump, opts = {}) {
  const S = G.newGame(people(hands.length), opts);
  const round = hands[0].length;
  Object.assign(S, { round, dealer: hands.length - 1, first: 0, leader: 0, phase: "bid", cur: 0, trump, card: null, seen: [], trick: [], done: 0, until: 0 });
  S.players.forEach((p, i) => { p.hand = hands[i].slice(); p.bid = null; p.tricks = 0; });
  return S;
}

test("deck: 60 different cards, one more per round, the rest decides the trump", () => {
  const S = G.newGame(people(4), { rounds: 20 });
  assert.strictEqual(S.round, 1);
  assert.ok(S.players.every((p) => p.hand.length === 1));
  assert.strictEqual(new Set(S.players.flatMap((p) => p.hand).concat(S.card)).size, 5);
  assert.strictEqual(S.cur, S.phase === "trump" ? S.dealer : (S.dealer + 1) % 4);
  assert.strictEqual(G.view(S, 0).rounds, 15);
  assert.strictEqual(G.view(G.newGame(people(6), { rounds: 20 }), 0).rounds, 10);
  assert.strictEqual(G.view(G.newGame(people(3), { rounds: 7 }), 0).rounds, 7);
});

test("following suit: only the suit led, wizards and jesters always go", () => {
  const hand = [C(0, 3), C(0, 9), C(1, 5), W, N];
  assert.deepStrictEqual(G.legal(hand, []), hand);
  assert.deepStrictEqual(G.legal(hand, [C(0, 1)]), [C(0, 3), C(0, 9), W, N]);
  assert.deepStrictEqual(G.legal(hand, [C(3, 1)]), hand);
  assert.deepStrictEqual(G.legal(hand, [W2, C(0, 1)]), hand); // a wizard first: nobody has to follow
  assert.deepStrictEqual(G.legal(hand, [N2, C(1, 1)]), [C(1, 5), W, N]); // a jester first: the next card decides
});

test("who takes the trick", () => {
  assert.strictEqual(G.takes([C(0, 5), C(0, 9), C(1, 13)], 2), 1);
  assert.strictEqual(G.takes([C(0, 5), C(2, 1), C(0, 13)], 2), 1);
  assert.strictEqual(G.takes([C(2, 13), W, W2], 2), 1);
  assert.strictEqual(G.takes([N, N2, C(1, 1)], -1), 2);
  assert.strictEqual(G.takes([N, N2, 54], 1), 0);
  assert.strictEqual(G.takes([N, C(1, 2), C(3, 12)], -1), 1);
});

test("points: 20 plus 10 per trick for a hit, minus 10 per trick off", () => {
  assert.deepStrictEqual([G.points(0, 0), G.points(3, 3), G.points(2, 0), G.points(0, 4)], [20, 50, -20, -40]);
});

test("a whole round: bids in turn, tricks, points, the next round has one card more", () => {
  const S = table([[C(0, 13), C(1, 2)], [C(0, 2), W], [C(0, 5), C(1, 9)]], 3);
  assert.ok(!G.act(S, 1, { t: "bid", n: 1 }).ok);
  assert.ok(!G.act(S, 0, { t: "play", id: C(0, 13) }).ok);
  assert.ok(!G.act(S, 0, { t: "bid", n: 3 }).ok);
  go(S, 0, { t: "bid", n: 1 }); go(S, 1, { t: "bid", n: 1 }); go(S, 2, { t: "bid", n: 1 });
  assert.strictEqual(S.phase, "play");
  go(S, 0, { t: "play", id: C(0, 13) }); go(S, 1, { t: "play", id: C(0, 2) });
  assert.match(G.act(S, 2, { t: "play", id: C(1, 9) }).error, /Rot bedienen/);
  go(S, 2, { t: "play", id: C(0, 5) });
  assert.strictEqual(S.phase, "trick");
  assert.strictEqual(G.view(S, 1).taker, 0);
  assert.ok(!G.act(S, 0, { t: "play", id: C(1, 2) }).ok);
  assert.deepStrictEqual(jump(S), [{ t: "collect", pi: 0 }]);
  assert.strictEqual(S.cur, 0);
  go(S, 0, { t: "play", id: C(1, 2) }); go(S, 1, { t: "play", id: W }); go(S, 2, { t: "play", id: C(1, 9) });
  const ev = jump(S);
  assert.deepStrictEqual(ev[1], { t: "score", pts: [30, 30, -10] });
  assert.strictEqual(S.phase, "score");
  for (const i of [0, 1, 2]) go(S, i, { t: "ready" });
  assert.strictEqual(S.round, 3);
  assert.ok(S.players.every((p) => p.hand.length === 3 && p.bid === null));
  assert.deepStrictEqual(S.players[0].hist, [[1, 1, 30]]);
});

test("house rule: the last bid must not make it add up", () => {
  const S = table([[1, 2], [14, 15], [27, 28]], -1, { rule: 1 });
  go(S, 0, { t: "bid", n: 1 }); go(S, 1, { t: "bid", n: 0 });
  assert.strictEqual(G.view(S, 2).no, 1);
  assert.strictEqual(G.view(S, 0).no, -1);
  assert.match(G.act(S, 2, { t: "bid", n: 1 }).error, /aufgehen/);
  go(S, 2, { t: "bid", n: 2 });
});

test("a wizard turned over: the dealer picks the trump before anybody bids", () => {
  const S = table([[1], [14], [27]], -1);
  Object.assign(S, { phase: "trump", cur: 2, card: W });
  assert.ok(!G.act(S, 2, { t: "trump", suit: 4 }).ok);
  assert.ok(!G.act(S, 0, { t: "trump", suit: 1 }).ok);
  go(S, 2, { t: "trump", suit: 3 });
  assert.deepStrictEqual([S.trump, S.phase, S.cur], [3, "bid", 0]);
});

test("nobody sees the cards of the others", () => {
  const S = G.newGame(people(3), { rounds: 10 });
  while (S.round < 5) { S.round = 4; S.phase = "score"; S.players.forEach((p) => { p.ready = false; }); for (const i of [0, 1, 2]) go(S, i, { t: "ready" }); }
  for (const pi of [-1, 0, 1]) {
    const text = JSON.stringify(G.view(S, pi)), v = JSON.parse(text);
    assert.deepStrictEqual(v.hand, pi < 0 ? [] : S.players[pi].hand);
    assert.ok(v.players.every((p) => p.hand === undefined && p.count === 5));
  }
});

test("the clock plays for whoever sleeps, and the points go on by themselves", () => {
  const S = table([[C(0, 13)], [C(0, 2)], [C(0, 5)]], 3, { time: 20 });
  S.until = 1;
  assert.deepStrictEqual(G.tick(S).map((e) => e.t), ["timeout", "bid"]);
  assert.ok(G.nextDeadline(S) > 18000);
  let n = 0;
  while (S.phase !== "score" && n++ < 20) jump(S);
  assert.ok(G.nextDeadline(S) > 0);
  const r = S.round; jump(S);
  assert.strictEqual(S.round, r + 1);
  const T = table([[1], [2], [3]], -1);
  go(T, 0, { t: "skip" }); // the host moves on without whoever is on turn
  assert.strictEqual(T.cur, 1);
});

test("the end: after the last round the most points win, then a new game with a new number", () => {
  const S = table([[C(0, 13)], [C(0, 2)], [C(0, 5)]], 3, { rounds: 5 });
  S.round = 5; S.done = 4;
  go(S, 0, { t: "bid", n: 1 }); go(S, 1, { t: "bid", n: 0 }); go(S, 2, { t: "bid", n: 1 });
  go(S, 0, { t: "play", id: C(0, 13) }); go(S, 1, { t: "play", id: C(0, 2) }); go(S, 2, { t: "play", id: C(0, 5) });
  jump(S);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last, { winners: [0], over: true });
  const uid = S.uid;
  go(S, 0, { t: "next" });
  assert.notStrictEqual(S.uid, uid);
  assert.deepStrictEqual([S.round, S.players[0].score, S.players[0].wins], [1, 0, 1]);
});

test("computers finish games on every level, legally and fast, and the better ones score more", () => {
  const t0 = Date.now(), sum = [0, 0, 0, 0];
  let slow = 0;
  for (let g = 0; g < 9; g++) {
    const n = 3 + (g % 4), lv = Array.from({ length: n }, (_, i) => 1 + ((i + g) % 3)), S = G.newGame(bots(n), { rounds: 20, rule: g % 2 });
    let k = 0;
    while (S.phase !== "roundEnd" && k++ < 9000) {
      if (S.phase === "score") { const p = G.botPlan(S); go(S, p.pi, G.botMove(S, p.pi)); continue; }
      if (S.cur < 0) { jump(S); continue; }
      S.level = lv[S.cur];
      const t = performance.now(), a = G.botMove(S, S.cur);
      slow = Math.max(slow, performance.now() - t);
      go(S, S.cur, a);
    }
    assert.strictEqual(S.phase, "roundEnd");
    S.players.forEach((p, i) => { sum[lv[i]] += p.score / p.hist.length; assert.strictEqual(p.score, p.hist.reduce((s, h) => s + h[2], 0)); });
  }
  assert.ok(sum[3] > sum[1], sum.join());
  assert.ok(slow < 400, `slowest move ${slow} ms`);
  assert.ok(Date.now() - t0 < 60000);
});

test("the computers wait until the cards are dealt and take their time", () => {
  const S = G.newGame(bots(4));
  assert.ok(G.botPlan(S).delay >= 1500);
  assert.strictEqual(G.botMove(G.newGame(people(3)), 0), null);
});

test("hostile messages change nothing", () => {
  const S = table([[C(0, 13)], [C(0, 2)], [C(0, 5)]], 3);
  const bad = [null, undefined, 5, "bid", [], {}, { t: 1 }, { t: "constructor" }, { t: "__proto__" }, { t: "bid" }, { t: "bid", n: "constructor" }, { t: "bid", n: "1" }, { t: "bid", n: -1 }, { t: "bid", n: NaN }, { t: "bid", n: 0.5 },
    { t: "trump", suit: 1 }, { t: "play", id: "__proto__" }, { t: "play", id: 12 }, { t: "ready" }, { t: "next" }, { t: "skip", pi: "constructor" }, { t: "skip", pi: null }, { t: "skip", pi: 2 }];
  for (const a of bad) {
    const before = JSON.stringify(S);
    assert.ok(!G.act(S, 0, a).ok, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(S), before);
  }
  assert.ok(!G.act(S, "constructor", { t: "bid", n: 0 }).ok);
  const T = G.newGame(people(3), { rounds: "constructor", rule: "__proto__", time: {}, level: "toString" });
  assert.deepStrictEqual([T.rounds, T.rule, T.time, T.level], [10, 0, 0, 2]);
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
  for (let k = 0; k < 40 && S.phase !== "roundEnd"; k++) {
    if (S.cur < 0 && S.phase !== "score") { jump(S); continue; }
    const pi = S.phase === "score" ? G.botPlan(S).pi : S.cur;
    for (const lv of [1, 2, 3]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
    assert.ok(G.act(S, pi, G.botMove(S, pi)).ok);
  }
});
