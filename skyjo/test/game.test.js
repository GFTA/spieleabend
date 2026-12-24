"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const mk = (n = 2, target = 100, level = 2) => Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "P" + i })), target, level);
// finish the setup (everybody turns two cards)
function setup(S) {
  let g = 0;
  while (S.step === "setup" && g++ < 100) {
    const p = S.players[S.cur], i = p.up.findIndex((u, k) => !u && p.cards[k] !== null);
    assert.ok(Game.act(S, S.cur, { t: "flip", i }).ok);
  }
  assert.strictEqual(S.step, "pick");
}
// put exact cards into a player's grid (all hidden unless open[i])
function grid(S, pi, cards, open = []) {
  const p = S.players[pi];
  p.cards = cards.slice(); p.up = cards.map((_, i) => open.includes(i));
}
const bots = (n, level = 2, target = 100) => Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "R" + i, bot: true })), target, level);
function playOut(S, max = 20000) {
  let g = 0;
  while (S.phase === "play" && g++ < max) {
    const a = Game.botMove(S, S.cur);
    assert.ok(a, "bot has a move in step " + S.step);
    const r = Game.act(S, S.cur, a);
    assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`);
  }
  return g;
}

test("the deck has 150 cards, the grid is 4 columns of 3", () => {
  const S = mk(3);
  assert.strictEqual(Game.DECK_SIZE, 150);
  assert.strictEqual(Game.COLS, 4); assert.strictEqual(Game.ROWS, 3);
  for (const p of S.players) assert.strictEqual(p.cards.length, 12);
  const all = [].concat(S.deck, S.disc, ...S.players.map((p) => p.cards));
  assert.strictEqual(all.length, 150);
  assert.strictEqual(all.filter((v) => v === -2).length, 5);
  assert.strictEqual(all.filter((v) => v === -1).length, 10);
  assert.strictEqual(all.filter((v) => v === 0).length, 15);
  for (let v = 1; v <= 12; v++) assert.strictEqual(all.filter((x) => x === v).length, 10);
  assert.strictEqual(S.disc.length, 1);
  assert.ok(Game.AVATARS.includes(S.players[0].avatar));
});

test("settings are normalised", () => {
  assert.strictEqual(Game.normTarget(150), 150);
  assert.strictEqual(Game.normTarget("constructor"), 100);
  assert.strictEqual(Game.normTarget(7), 100);
  assert.strictEqual(Game.normLevel(3), 3);
  assert.strictEqual(Game.normLevel("__proto__"), 2);
});

test("setup: everybody turns two cards one after the other, then the round starts", () => {
  const S = mk(3);
  const first = S.cur;
  assert.strictEqual(S.step, "setup");
  assert.strictEqual(Game.act(S, (first + 1) % 3, { t: "flip", i: 0 }).ok, false);
  assert.strictEqual(Game.act(S, first, { t: "draw" }).ok, false);
  assert.ok(Game.act(S, first, { t: "flip", i: 0 }).ok);
  assert.strictEqual(Game.act(S, first, { t: "flip", i: 0 }).ok, false); // already open
  assert.strictEqual(S.cur, first);
  assert.ok(Game.act(S, first, { t: "flip", i: 5 }).ok);
  assert.strictEqual(S.cur, (first + 1) % 3);
  setup(S);
  assert.ok(S.players.every((p) => p.up.filter(Boolean).length === 2));
  assert.strictEqual(S.phase, "play");
  // in round one the highest open sum begins
  const sums = S.players.map((p) => p.cards.reduce((s, v, i) => s + (p.up[i] ? v : 0), 0));
  assert.strictEqual(sums[S.cur], Math.max(...sums));
});

test("a draw-pile card can be swapped with a hidden or an open card", () => {
  const S = mk(2); setup(S);
  const pi = S.cur, p = S.players[pi];
  grid(S, pi, [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4], [0, 1]);
  S.deck.push(-2);
  assert.ok(Game.act(S, pi, { t: "draw" }).ok);
  assert.deepStrictEqual(S.held, { v: -2, from: "deck" });
  assert.strictEqual(S.step, "place");
  assert.strictEqual(Game.act(S, pi, { t: "draw" }).ok, false);
  const r = Game.act(S, pi, { t: "swap", i: 7 });
  assert.ok(r.ok);
  assert.strictEqual(p.cards[7], -2); assert.strictEqual(p.up[7], true);
  assert.strictEqual(S.disc[S.disc.length - 1], 12);
  assert.strictEqual(r.events[0].old, 12); assert.strictEqual(r.events[0].wasUp, false);
  assert.strictEqual(S.cur, (pi + 1) % 2);
  assert.strictEqual(S.step, "pick");
});

test("taking the discard pile forces a swap, a deck card may be thrown away for a flip", () => {
  const S = mk(2); setup(S);
  const pi = S.cur, p = S.players[pi];
  grid(S, pi, [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4], [0]);
  S.disc.push(3);
  assert.ok(Game.act(S, pi, { t: "take" }).ok);
  assert.strictEqual(S.held.from, "disc");
  assert.strictEqual(Game.act(S, pi, { t: "discard" }).ok, false);
  assert.strictEqual(Game.act(S, pi, { t: "flip", i: 1 }).ok, false);
  assert.ok(Game.act(S, pi, { t: "swap", i: 0 }).ok);
  assert.strictEqual(p.cards[0], 3);

  const pj = S.cur;
  grid(S, pj, [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4], [0]);
  S.deck.push(9);
  assert.ok(Game.act(S, pj, { t: "draw" }).ok);
  assert.ok(Game.act(S, pj, { t: "discard" }).ok);
  assert.strictEqual(S.step, "flip");
  assert.strictEqual(S.disc[S.disc.length - 1], 9);
  assert.strictEqual(Game.act(S, pj, { t: "flip", i: 0 }).ok, false); // already open
  assert.strictEqual(Game.act(S, pj, { t: "swap", i: 0 }).ok, false);
  assert.ok(Game.act(S, pj, { t: "flip", i: 4 }).ok);
  assert.strictEqual(S.players[pj].up[4], true);
  assert.strictEqual(S.cur, (pj + 1) % 2);
});

test("three equal open cards in a column leave the table", () => {
  const S = mk(2); setup(S);
  const pi = S.cur, p = S.players[pi];
  grid(S, pi, [7, 7, 2, 8, 9, 10, 11, 12, 1, 2, 3, 4], [0, 1]);
  S.deck.push(7);
  Game.act(S, pi, { t: "draw" });
  const before = S.disc.length;
  const r = Game.act(S, pi, { t: "swap", i: 2 });
  assert.ok(r.ok);
  assert.ok(r.events.some((e) => e.t === "clear" && e.col === 0 && e.v === 7));
  assert.deepStrictEqual(p.cards.slice(0, 3), [null, null, null]);
  assert.strictEqual(S.disc.length, before + 1 + 3);
  assert.strictEqual(Game.view(S, 0).players[pi].st.slice(0, 3), "xxx");
  // 7 7 hidden-7 does not clear: all three have to be open
  const q = S.cur;
  grid(S, q, [4, 4, 4, 8, 9, 10, 11, 12, 1, 2, 3, 6], [0, 1]);
  S.deck.push(5);
  Game.act(S, q, { t: "draw" }); Game.act(S, q, { t: "discard" });
  assert.ok(Game.act(S, q, { t: "flip", i: 2 }).ok);
  assert.strictEqual(S.players[q].cards[0], null); // 4 4 4 cleared by the flip
  // removed slots cannot be chosen
  const k = S.cur; Game.act(S, k, { t: "draw" });
  assert.strictEqual(Game.act(S, k, { t: "swap", i: 12 }).ok, false);
});

test("an empty draw pile is made from the discard pile", () => {
  const S = mk(2); setup(S);
  S.deck = [];
  S.disc = [1, 2, 3, 4, 5];
  const r = Game.act(S, S.cur, { t: "draw" });
  assert.ok(r.ok);
  assert.ok(r.events.some((e) => e.t === "reshuffle"));
  assert.strictEqual(S.disc.length, 1); assert.strictEqual(S.disc[0], 5);
  assert.strictEqual(S.deck.length, 3);
  assert.strictEqual(S.held.v === 5, false);
});

test("the round ends when everybody had one more turn; the ender is doubled if not strictly lowest", () => {
  const S = mk(3); setup(S);
  const a = S.cur, b = (a + 1) % 3, c = (a + 2) % 3;
  const hi = [9, 8, 7, 9, 8, 7, 9, 8, 7, 9, 8, 7], lo = [1, 0, 2, 3, 0, 1, 2, 1, 0, 1, 1, 1];
  grid(S, a, hi.slice(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); // one hidden left
  grid(S, b, lo.slice(), [0, 1, 2, 3, 4, 5, 6]);
  grid(S, c, lo.slice(), [0, 1, 2, 3, 4, 5, 6]);
  S.deck.push(9);
  Game.act(S, a, { t: "draw" }); Game.act(S, a, { t: "discard" });
  const r = Game.act(S, a, { t: "flip", i: 11 });
  assert.ok(r.events.some((e) => e.t === "last"));
  assert.strictEqual(S.ender, a);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.cur, b);
  S.deck.push(5); Game.act(S, b, { t: "draw" }); Game.act(S, b, { t: "discard" }); Game.act(S, b, { t: "flip", i: 7 });
  assert.strictEqual(S.cur, c);
  S.deck.push(5); Game.act(S, c, { t: "draw" }); Game.act(S, c, { t: "discard" }); const end = Game.act(S, c, { t: "flip", i: 7 });
  assert.strictEqual(S.phase, "roundEnd");
  assert.ok(end.events.some((e) => e.t === "end"));
  assert.ok(S.players.every((p) => p.up.every(Boolean)), "everything is turned over");
  assert.strictEqual(S.last.raw[a], 96);
  assert.strictEqual(S.last.doubled, true);
  assert.strictEqual(S.last.scores[a], 192);
  assert.strictEqual(S.players[a].total, 192);
  assert.strictEqual(S.last.over, true); // 192 >= 100
  assert.deepStrictEqual(S.last.winners.slice().sort(), [b, c].sort().filter((i) => S.last.totals[i] === Math.min(S.last.totals[b], S.last.totals[c])));
});

test("the ender with the strictly lowest score keeps it, a negative score is never doubled", () => {
  const S = mk(2); setup(S);
  const a = S.cur, b = 1 - a;
  grid(S, a, [-2, -2, -1, 0, 0, 0, 1, 1, 1, 2, 2, -1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  grid(S, b, [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], [0, 1, 2, 3, 4, 5]);
  S.deck.push(7);
  Game.act(S, a, { t: "draw" }); Game.act(S, a, { t: "discard" }); Game.act(S, a, { t: "flip", i: 11 });
  S.deck.push(7); Game.act(S, b, { t: "draw" }); Game.act(S, b, { t: "discard" }); Game.act(S, b, { t: "flip", i: 6 });
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.last.doubled, false);
  assert.strictEqual(S.last.scores[a], S.last.raw[a]);
  assert.strictEqual(S.last.over, false);
  assert.deepStrictEqual(S.last.winners, [a]);
  assert.strictEqual(S.starter, a);
});

test("the game goes on until somebody reaches the target, then totals start over", () => {
  const S = mk(2, 50);
  S.players[0].total = 40; S.players[1].total = 10;
  const p = S.players;
  Game.act(S, S.cur, { t: "giveup" });
  assert.strictEqual(S.last.over, true);
  const S2 = mk(2, 50); setup(S2);
  S2.players[0].total = 45; S2.players[1].total = 10;
  S2.ender = 0; S2.cur = 1;
  grid(S2, 0, new Array(12).fill(1), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  grid(S2, 1, new Array(12).fill(0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  S2.deck.push(0); Game.act(S2, 1, { t: "draw" }); Game.act(S2, 1, { t: "discard" }); Game.act(S2, 1, { t: "flip", i: 11 });
  assert.strictEqual(S2.phase, "roundEnd");
  assert.strictEqual(S2.last.over, true);
  assert.deepStrictEqual(S2.last.winners, [1]); // lowest total wins
  assert.strictEqual(Game.act(S2, 0, { t: "next" }).ok, true);
  assert.ok(S2.players.every((q) => q.total === 0));
  assert.strictEqual(S2.round, 1);
  assert.strictEqual(p.length, 2);
});

test("giving up hands the game to the best of the others", () => {
  const S = mk(3);
  S.players[0].total = 50; S.players[1].total = 80; S.players[2].total = 20;
  Game.act(S, 2, { t: "giveup" });
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners.length, 1);
  assert.notStrictEqual(S.last.winners[0], 2);
});

test("skip moves on for an absent player, also during setup, and returns a held card", () => {
  const S = mk(2);
  const first = S.cur;
  assert.ok(Game.act(S, 1 - first, { t: "skip" }).ok);
  assert.strictEqual(S.players[first].flips, 2);
  setup(S);
  const pi = S.cur;
  Game.act(S, pi, { t: "draw" });
  const held = S.held.v, n = S.disc.length;
  assert.ok(Game.act(S, 1 - pi, { t: "skip" }).ok);
  assert.strictEqual(S.disc.length, n + 1);
  assert.strictEqual(S.disc[S.disc.length - 1], held);
  assert.strictEqual(S.cur, 1 - pi);
  assert.strictEqual(S.step, "pick");
});

test("view hides every closed card and shows what is open", () => {
  const S = mk(2); setup(S);
  const v = Game.view(S, 0);
  for (let pi = 0; pi < 2; pi++) {
    const p = v.players[pi];
    assert.strictEqual(p.st.length, 12);
    for (let i = 0; i < 12; i++) assert.strictEqual(p.cards[i] === null, p.st[i] !== "u");
    assert.strictEqual(p.st.split("").filter((c) => c === "u").length, 2);
  }
  assert.ok(!JSON.stringify(v).includes('"deck"'));
  assert.strictEqual(v.deckN, S.deck.length);
  assert.strictEqual(Game.view(S, -1).me, -1);
});

test("the computer always makes a legal move and finishes rounds and games", () => {
  for (const level of [1, 2, 3]) for (const n of [2, 3, 8]) {
    const S = bots(n, level, 50);
    let rounds = 0;
    while (rounds++ < 40) {
      playOut(S);
      assert.strictEqual(S.phase, "roundEnd");
      assert.ok(S.players.every((p) => p.up.every(Boolean)));
      assert.ok(S.last.scores.every(Number.isInteger));
      if (S.last.over) break;
      assert.ok(Game.act(S, 0, { t: "next" }).ok);
    }
    assert.ok(S.last.over, "a game of 50 points ends");
    assert.ok(S.last.winners.length >= 1);
  }
});

// The same shuffles and throws every time, so these games come out the same on every run.
function seeded(fn) {
  const real = Math.random; let s = 20261224;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = real; }
}
// one seat plays level x, all others level y: the share of games that seat wins
const duel = (n, games, x, y) => seeded(() => {
  let won = 0;
  for (let g = 0; g < games; g++) {
    const S = bots(n), seat = g % n;
    for (let k = 0; k < 20000 && !(S.phase === "roundEnd" && S.last.over); k++) {
      if (S.phase === "roundEnd") { Game.act(S, 0, { t: "next" }); continue; }
      S.level = S.cur === seat ? x : y;
      assert.ok(Game.act(S, S.cur, Game.botMove(S, S.cur)).ok);
    }
    if (S.last.winners.includes(seat)) won += 1 / S.last.winners.length;
  }
  return won / games;
});

test("the levels are in order: Profi beats Normal beats Leicht, for two and for four", () => {
  const p2 = duel(2, 160, 3, 2), p4 = duel(4, 160, 3, 2), e2 = duel(2, 100, 2, 1);
  assert.ok(p2 > 0.62, `profi against normal: ${p2}`);
  assert.ok(p4 > 0.33, `profi against three normal: ${p4}`);
  assert.ok(e2 > 0.6, `normal against easy: ${e2}`);
});

test("only profis at the table: rounds still come to an end", () => {
  for (const n of [2, 4, 8]) for (let g = 0; g < 6; g++) {
    const S = bots(n, 3);
    assert.ok(playOut(S) < 60 * n * 3, `${n} players`);
    assert.strictEqual(S.phase, "roundEnd");
  }
});

test("the profi never looks at hidden cards", () => {
  for (let g = 0; g < 60; g++) {
    const S = bots(3, 3);
    for (let k = 0; k < 20 + g; k++) Game.act(S, S.cur, Game.botMove(S, S.cur));
    if (S.phase !== "play" || S.step === "setup") continue;
    const T = JSON.parse(JSON.stringify(S));
    T.deck.reverse();
    for (const p of T.players) p.cards = p.cards.map((v, i) => (v !== null && !p.up[i] ? 12 : v));
    assert.deepStrictEqual(Game.botMove(T, T.cur), Game.botMove(S, S.cur));
  }
});

test("level 0 (random): every computer gets its own strength for the whole game", () => {
  assert.strictEqual(Game.LEVELS[0], "Zufällig");
  assert.strictEqual(Game.normLevel(0), 0);
  assert.strictEqual(Game.normLevel("0"), 0);
  for (const bad of [null, undefined, "", " ", [], {}, false, 4, -1, "constructor"]) assert.strictEqual(Game.normLevel(bad), 2);
  const seen = new Set();
  for (let g = 0; g < 40; g++) {
    const S = bots(3, 0);
    assert.strictEqual(S.level, 0);
    assert.strictEqual(Game.view(S, 0).level, 0);
    for (const p of S.players) { assert.ok([1, 2, 3].includes(p.lvl)); seen.add(p.lvl); }
    if (g < 5) { const was = S.players.map((p) => p.lvl).join(); playOut(S); assert.strictEqual(S.phase, "roundEnd"); assert.strictEqual(S.players.map((p) => p.lvl).join(), was); }
  }
  assert.strictEqual(seen.size, 3);
  const T = bots(3, 3);
  assert.ok(T.players.every((p) => p.lvl === undefined), "only level 0 rolls strengths (scripted tutorials stay the same)");
  delete T.level;
  assert.strictEqual(Game.view(T, 0).level, 2, "old saved games count as normal");
});

test("the engine is fast: 100 bot-only games take well under a second or two", () => {
  const t0 = Date.now();
  for (let k = 0; k < 100; k++) {
    const S = bots(4, 3, 100);
    for (let r = 0; r < 30; r++) { playOut(S); if (S.last.over) break; Game.act(S, 0, { t: "next" }); }
  }
  assert.ok(Date.now() - t0 < 4000, `took ${Date.now() - t0} ms`);
});

test("hostile messages are rejected and leave the state untouched", () => {
  const S = mk(2); setup(S);
  S.disc.push(3);
  const hostile = [null, undefined, 5, "draw", [], {}, { t: null }, { t: "constructor" }, { t: "__proto__" }, { t: "toString" },
    { t: "swap" }, { t: "swap", i: "constructor" }, { t: "swap", i: -1 }, { t: "swap", i: 12 }, { t: "swap", i: 1.5 }, { t: "swap", i: NaN }, { t: "swap", i: null },
    { t: "flip", i: "0" }, { t: "flip", i: [0] }, { t: "flip", i: { valueOf() { return 0; } } }, { t: "discard" }, { t: "next" }];
  for (let pi = -1; pi <= 2; pi++) for (const a of hostile) {
    const before = JSON.stringify(S);
    let res;
    assert.doesNotThrow(() => { res = Game.act(S, pi, a); });
    assert.strictEqual(res.ok, false, "must be refused: " + JSON.stringify(a) + " by " + pi);
    assert.strictEqual(JSON.stringify(S), before, "a rejected action must not change the state: " + JSON.stringify(a));
  }
  // the same in the middle of a turn, with a card in hand
  Game.act(S, S.cur, { t: "draw" });
  for (const a of hostile) {
    if (a && a.t === "discard") continue;
    const before = JSON.stringify(S);
    let res;
    assert.doesNotThrow(() => { res = Game.act(S, S.cur, a); });
    if (!res.ok) assert.strictEqual(JSON.stringify(S), before, "must not change: " + JSON.stringify(a));
    else Object.assign(S, JSON.parse(before));
  }
});

test("the computer plays at human pace: every step has its own pause and key", () => {
  const S = bots(3, 2); const keys = new Set();
  let g = 0;
  while (S.phase === "play" && g++ < 3000) {
    const plan = Game.botPlan(S);
    assert.ok(plan && plan.pi === S.cur && plan.delay >= 450 && plan.delay <= 1500, JSON.stringify(plan));
    assert.ok(!keys.has(plan.key), "the key must change with every move: " + plan.key); keys.add(plan.key);
    Game.act(S, S.cur, Game.botMove(S, S.cur));
  }
  // a human's turn has no computer plan
  const H = mk(2); H.players[0].bot = false; H.cur = 0;
  assert.strictEqual(Game.botPlan(H), null);
  assert.strictEqual(Game.botPlan(null), null);
});

test("two games in a row have different result ids, also in a game saved before there were any", () => {
  const S = Game.newGame([{ name: "a" }, { name: "b" }], 50, 2), first = Game.view(S, 0).rid;
  assert.ok(Number.isInteger(first));
  assert.strictEqual(Game.view(S, 1).rid, first, "everybody sees the same id");
  S.phase = "roundEnd"; S.last = { over: true };
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.notStrictEqual(Game.view(S, 0).rid, first);
  delete S.uid;
  assert.doesNotThrow(() => Game.view(S, 0));
  S.phase = "roundEnd"; S.last = { over: true };
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(Game.view(S, 0).rid));
});
