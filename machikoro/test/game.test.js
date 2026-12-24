"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const two = () => Game.newGame([{ name: "Anna" }, { name: "Ben" }], 1, 2);
const bots = (n = 2, level = 2) => Game.newGame(
  Array.from({ length: n }, (_, i) => ({ name: "R" + (i + 1), bot: true })),
  1, level
);

test("a new game starts with Wheat Field + Bakery and 3 coins", () => {
  const S = two();
  assert.strictEqual(S.phase, "play");
  assert.ok(S.cur === 0 || S.cur === 1);
  assert.strictEqual(S.step, "roll");
  for (const p of S.players) {
    assert.strictEqual(p.coins, 3);
    assert.strictEqual(p.cards.wheat, 1);
    assert.strictEqual(p.cards.bakery, 1);
    assert.strictEqual(Game.landmarksDone(p), 0);
  }
  assert.ok(Game.AVATARS.includes(S.players[0].avatar));
});

test("settings are normalised", () => {
  assert.strictEqual(Game.normGoal(9), 1);
  assert.strictEqual(Game.normGoal(2), 2);
  assert.strictEqual(Game.normLevel(3), 3);
  assert.strictEqual(Game.normLevel("x"), 2);
});

test("only the player on turn may act", () => {
  const S = two(), other = 1 - S.cur;
  assert.strictEqual(Game.act(S, other, { t: "roll", dice: 1 }).ok, false);
  assert.strictEqual(Game.act(S, S.cur, { t: "pass" }).ok, false);
  assert.strictEqual(Game.act(S, S.cur, { t: "dance" }).ok, false);
});

test("rolling activates blue income for everyone and green for the roller", () => {
  const S = two(), first = S.cur;
  const real = Math.random;
  try {
    Math.random = () => 0; // die = 1 → Wheat Field
    const res = Game.act(S, first, { t: "roll", dice: 1 });
    assert.ok(res.ok);
    assert.ok(res.events.some((e) => e.t === "roll"));
    assert.ok(res.events.some((e) => e.t === "income"));
    // both players have wheat → both gain 1
    assert.strictEqual(S.players[0].coins, 4);
    assert.strictEqual(S.players[1].coins, 4);
    assert.strictEqual(S.step, "build");
  } finally { Math.random = real; }
});

test("café takes coins from the roller on red activation", () => {
  const S = two(), first = S.cur, other = 1 - first;
  S.players[other].cards.cafe = 1;
  const real = Math.random;
  try {
    Math.random = () => 2 / 6; // die ≈ 3 (floor(0.333*6)+1 = 3)
    // more reliable: force exactly
    Math.random = () => (3 - 1) / 6; // 2/6 = 0.333 → floor(2)+1 = 3? floor(0.333*6)=floor(2)=2 +1 =3
    Game.act(S, first, { t: "roll", dice: 1 });
    assert.strictEqual(S.dice[0], 3);
    // roller had 3, cafe takes 1 → 3-1+bakery(green on 2-3)=3-1+1=3; other had 3+1 cafe =4
    assert.ok(S.players[other].coins >= 4);
    assert.ok(S.players[first].coins <= 4);
  } finally { Math.random = real; }
});

test("buying a card and completing all landmarks wins the round", () => {
  const S = two(), pi = S.cur;
  S.step = "build";
  S.players[pi].coins = 100;
  // build all landmarks
  for (const id of Game.LANDMARK_ORDER) {
    assert.ok(Game.act(S, pi, { t: "landmark", id }).ok, id);
    if (S.phase === "roundEnd") break;
    // after landmark, turn may advance — force back to build for remaining
    if (S.phase === "play" && Game.landmarksDone(S.players[pi]) < 4) {
      S.cur = pi;
      S.step = "build";
      S.extra = true; // prevent amusement park looping oddly
    }
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.last.winners[0], pi);
  assert.strictEqual(S.last.over, true);
});

test("train station allows two dice; amusement park grants an extra turn on doubles", () => {
  const S = two(), pi = S.cur;
  S.players[pi].lm.station = true;
  S.players[pi].lm.park = true;
  const real = Math.random;
  try {
    let calls = 0;
    Math.random = () => { // always 4 → doubles 4+4
      calls++;
      return (4 - 1) / 6;
    };
    Game.act(S, pi, { t: "roll", dice: 2 });
    assert.deepStrictEqual(S.dice, [4, 4]);
    assert.strictEqual(S.doubles, true);
    // skip build
    assert.strictEqual(S.step, "build");
    Game.act(S, pi, { t: "pass" });
    // extra turn for same player
    assert.strictEqual(S.cur, pi);
    assert.strictEqual(S.extra, true);
    assert.strictEqual(S.step, "roll");
  } finally { Math.random = real; }
});

test("radio tower offers a reroll that replaces the first result", () => {
  const S = two(), pi = S.cur;
  S.players[pi].lm.tower = true;
  const real = Math.random;
  try {
    let n = 0;
    Math.random = () => (n++ === 0 ? 0 : (6 - 1) / 6); // first 1, then 6
    Game.act(S, pi, { t: "roll", dice: 1 });
    assert.strictEqual(S.step, "reroll");
    assert.strictEqual(S.dice[0], 1);
    Game.act(S, pi, { t: "reroll" });
    assert.strictEqual(S.dice[0], 6);
    assert.ok(S.step === "build" || S.step === "tv" || S.step === "trade");
  } finally { Math.random = real; }
});

test("shopping mall adds +1 to bakery income", () => {
  const S = two(), pi = S.cur;
  S.players[pi].lm.mall = true;
  const real = Math.random;
  try {
    Math.random = () => (2 - 1) / 6; // roll 2 → bakery
    const before = S.players[pi].coins;
    Game.act(S, pi, { t: "roll", dice: 1 });
    // bakery 1+1 mall = 2 (wheat doesn't fire on 2)
    assert.strictEqual(S.players[pi].coins, before + 2);
  } finally { Math.random = real; }
});

test("purple TV station asks for a target, then steals up to 5", () => {
  const S = two(), pi = S.cur, other = 1 - pi;
  S.players[pi].cards.tv = 1;
  S.players[other].coins = 4;
  const real = Math.random;
  try {
    Math.random = () => (6 - 1) / 6;
    Game.act(S, pi, { t: "roll", dice: 1 });
    assert.strictEqual(S.step, "tv");
    Game.act(S, pi, { t: "tv", target: other });
    assert.strictEqual(S.players[other].coins, 0);
    assert.ok(S.players[pi].coins >= 4);
    assert.strictEqual(S.step, "build");
  } finally { Math.random = real; }
});

test("the computer always makes a legal move and finishes a game", () => {
  for (const level of [1, 2, 3]) {
    const S = bots(2, level);
    let guard = 0;
    while (S.phase === "play" && guard++ < 5000) {
      const a = Game.botMove(S, S.cur);
      assert.ok(a, `no move at step=${S.step} turn=${S.turn} level=${level}`);
      const res = Game.act(S, S.cur, a);
      assert.ok(res.ok, res.error + " action=" + JSON.stringify(a));
    }
    assert.strictEqual(S.phase, "roundEnd", `level ${level} did not finish after ${guard} moves`);
  }
});

test("botPlan paces computers and bot-only games stay under a second", () => {
  const S = bots(3, 2);
  const plan = Game.botPlan(S);
  assert.ok(plan);
  assert.strictEqual(plan.pi, S.cur);
  assert.ok(plan.delay >= 500);
  assert.ok(plan.key);

  const t0 = Date.now();
  for (let k = 0; k < 40; k++) {
    const G = bots(2, 2);
    let guard = 0;
    while (G.phase === "play" && guard++ < 5000) {
      const a = Game.botMove(G, G.cur);
      assert.ok(Game.act(G, G.cur, a).ok);
    }
    assert.strictEqual(G.phase, "roundEnd");
  }
  assert.ok(Date.now() - t0 < 2000, `took ${Date.now() - t0} ms`);
});

test("view marks who is me and exposes the market", () => {
  const S = two();
  const v = Game.view(S, 1);
  assert.strictEqual(v.me, 1);
  assert.strictEqual(Game.view(S, -1).me, -1);
  assert.strictEqual(v.players.length, 2);
  assert.ok(v.market.wheat > 0);
  assert.strictEqual(v.cards, undefined);
  assert.strictEqual(v.landmarks, undefined);
  assert.strictEqual(v.cardOrder, undefined);
  assert.strictEqual(v.landmarkOrder, undefined);
  assert.ok(Game.CARD_ORDER.length >= 15);
});

test("giving up hands the round to the best of the others", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 1, 2);
  S.players[2].lm.station = true;
  S.players[2].lm.mall = true;
  Game.act(S, 0, { t: "giveup" });
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.last.winners[0], 2);
});

test("solo with one human finishes when all landmarks are built", () => {
  const S = Game.newGame([{ name: "Solo" }], 1, 2);
  assert.strictEqual(S.players.length, 1);
  S.step = "build";
  S.players[0].coins = 100;
  for (const id of Game.LANDMARK_ORDER) {
    if (S.phase !== "play") break;
    S.cur = 0; S.step = "build"; S.extra = true;
    Game.act(S, 0, { t: "landmark", id });
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.last.winners[0], 0);
});

// Every message from a browser reaches Game.act unchecked: nothing hostile may change the state or throw.
// Table lookups by a client value need hasOwnProperty, else "constructor" / "__proto__" slip through.
test("hostile messages are rejected and leave the state untouched", () => {
  const phases = [
    { step: "build", setup: (S) => { S.step = "build"; S.players[S.cur].coins = 20; } },
    { step: "trade", setup: (S) => { S.step = "trade"; S.pendingTrade = true; S.players[S.cur].cards.wheat = 1; S.players[1 - S.cur].cards.ranch = 1; } },
    { step: "tv", setup: (S) => { S.step = "tv"; S.pendingTv = true; S.players[1 - S.cur].coins = 5; } },
    { step: "reroll", setup: (S) => { S.step = "reroll"; S.dice = [1]; S.diceN = 1; S.players[S.cur].lm.tower = true; } },
    { step: "roll", setup: (S) => { S.step = "roll"; } }
  ];
  const hostile = [
    null, undefined, 5, "roll", [], {},
    { t: null }, { t: "constructor" }, { t: "__proto__" }, { t: "toString" },
    { t: "buy", id: "constructor" }, { t: "buy", id: "__proto__" }, { t: "buy", id: "toString" },
    { t: "buy", id: null }, { t: "buy", id: 1 }, { t: "buy", id: ["wheat"] },
    { t: "landmark", id: "constructor" }, { t: "landmark", id: "__proto__" },
    { t: "trade", from: "constructor", their: "wheat", with: 1 },
    { t: "trade", from: "wheat", their: "constructor", with: 1 },
    { t: "trade", from: "wheat", their: "ranch", with: "constructor" },
    { t: "trade", from: "__proto__", their: "toString", with: 0 },
    { t: "tv", target: "constructor" }, { t: "tv", target: null }, { t: "tv", target: 1.5 },
    { t: "tv", target: -1 }, { t: "tv", target: 99 },
    { t: "roll", dice: "constructor" }, { t: "roll", dice: null }, { t: "roll", dice: 1.5 },
    { t: "roll", dice: 0 }, { t: "roll", dice: 3 }, { t: "roll", dice: Infinity },
    { t: "buy", id: "wheat", extra: { __proto__: { polluted: true } } }
  ];
  for (const phase of phases) {
    const S = two();
    phase.setup(S);
    for (let pi = -1; pi <= 2; pi++) {
      for (const a of hostile) {
        const before = JSON.stringify(S);
        let res;
        assert.doesNotThrow(() => { res = Game.act(S, pi, a); });
        if (!res.ok) assert.strictEqual(JSON.stringify(S), before, `rejected action must not change state (${phase.step}): ` + JSON.stringify(a));
        Object.assign(S, JSON.parse(before));
      }
    }
  }
  // Specific: buy constructor must not NaN coins; trade constructor must not write a function into cards
  {
    const S = two();
    S.step = "build";
    S.players[S.cur].coins = 20;
    const beforeCoins = S.players[S.cur].coins;
    const beforeCards = JSON.stringify(S.players[S.cur].cards);
    const res = Game.act(S, S.cur, { t: "buy", id: "constructor" });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(S.players[S.cur].coins, beforeCoins);
    assert.strictEqual(JSON.stringify(S.players[S.cur].cards), beforeCards);
    assert.ok(typeof S.players[S.cur].coins === "number" && !Number.isNaN(S.players[S.cur].coins));
  }
  {
    const S = two();
    const pi = S.cur, other = 1 - pi;
    S.step = "trade";
    S.pendingTrade = true;
    S.players[pi].cards.wheat = 1;
    S.players[other].cards.ranch = 1;
    const before = JSON.stringify(S.players.map((p) => p.cards));
    assert.strictEqual(Game.act(S, pi, { t: "trade", from: "constructor", their: "ranch", with: other }).ok, false);
    assert.strictEqual(Game.act(S, pi, { t: "trade", from: "wheat", their: "constructor", with: other }).ok, false);
    assert.strictEqual(JSON.stringify(S.players.map((p) => p.cards)), before);
    for (const p of S.players) for (const id of Object.keys(p.cards)) assert.strictEqual(typeof p.cards[id], "number");
  }
});

// player pi builds every landmark in its turn (the table is forced back to "build")
function buildAll(S, pi) {
  S.players[pi].coins = 100;
  for (const id of Game.LANDMARK_ORDER) {
    if (S.phase !== "play" || S.players[pi].fin) break;
    S.cur = pi; S.step = "build"; S.extra = true;
    Game.act(S, pi, { t: "landmark", id });
  }
}

test("play on: after the win the others build on for the places until one is left", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }], 1, 2);
  assert.ok(!Game.canPlayOn(S) && !Game.playOn(S).ok);
  buildAll(S, 1);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [1]);
  assert.ok(Game.canPlayOn(S));
  assert.strictEqual(Game.view(S, 0).playOn, 3);
  assert.ok(Game.playOn(S).ok);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.cur, 2, "the winner is skipped");
  assert.ok(!Game.canPlayOn(S) && !Game.playOn(S).ok);
  buildAll(S, 2);
  assert.strictEqual(S.players[2].fin, 2);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.cur, 3);
  S.players[0].lm.station = true; // A has built more than D
  buildAll(S, 3);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.places, [1, 2, 3, 0]);
  assert.ok(S.last.played && S.last.over && !Game.canPlayOn(S));
  assert.strictEqual(S.players[1].wins, 1);
  assert.strictEqual(S.players[2].wins, 0);
});

test("play on: giving up puts you last, two players cannot play on, no action for it", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 1, 2);
  assert.ok(!Game.act(S, 0, { t: "playon" }).ok);
  buildAll(S, 0);
  Game.playOn(S);
  assert.ok(Game.act(S, 1, { t: "giveup" }).ok);
  assert.deepStrictEqual(S.last.places, [0, 2, 1]);
  const T = two();
  buildAll(T, T.cur);
  assert.ok(T.phase === "roundEnd" && !Game.canPlayOn(T));
});

test("every round has its own rid, also a second game with the same result (statistics count both)", () => {
  const over = () => { const S = Game.newGame([{ name: "A" }, { name: "B" }], 1); Game.act(S, 1, { t: "giveup" }); return S; };
  const S = over(), first = Game.view(S, 0), key = (v) => `${v.rid}:${v.round}:${v.last.winners}`;
  assert.ok(Number.isInteger(first.rid) && first.last.over, "game over with a rid");
  const rounds = [key(first)];
  for (let i = 0; i < 2; i++) { assert.ok(Game.act(S, 0, { t: "next" }).ok); Game.act(S, 1, { t: "giveup" }); rounds.push(key(Game.view(S, 0))); }
  assert.strictEqual(new Set(rounds).size, 3, "a rematch: " + rounds);
  const ids = new Set(Array.from({ length: 30 }, () => Game.view(over(), 0).rid));
  assert.ok(ids.size > 25, "new games: random start");
  delete S.uid; // a game saved before there was a rid
  assert.doesNotThrow(() => Game.view(S, 0));
  assert.ok(Game.act(S, 0, { t: "next" }).ok && Number.isInteger(Game.view(S, 0).rid));
});

test("play on: whoever is through cannot give up and end it for the others", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 1);
  S.cur = 0; S.step = "build"; S.players[0].coins = 99;
  for (const l of ["station", "mall", "park"]) S.players[0].lm[l] = true;
  assert.ok(Game.act(S, 0, { t: "landmark", id: "tower" }).ok);
  assert.strictEqual(S.last.why, "built");
  assert.ok(Game.playOn(S).ok);
  const before = JSON.stringify(S);
  assert.match(Game.act(S, 0, { t: "giveup" }).error, /schon fertig: Platz 1/);
  assert.strictEqual(JSON.stringify(S), before);
  assert.ok(Game.act(S, 1, { t: "giveup" }).ok);
  assert.deepStrictEqual(S.last.places, [0, 2, 1], "every seat once");
});

test("giving up is named as the reason, a skip is an event", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }], 1), cur = S.cur;
  assert.deepStrictEqual(Game.act(S, 0, { t: "skip" }).events, [{ t: "skip", pi: cur }]);
  Game.act(S, 0, { t: "giveup" });
  assert.strictEqual(S.last.why, "giveup");
});

test("the income names every building the roll woke up, with its owner, coins and payer", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 1, 2);
  S.cur = 0; S.step = "roll";
  S.players[0].cards = { bakery: 2, wheat: 1 }; S.players[1].cards = { cafe: 1 }; S.players[2].cards = { cafe: 5 };
  S.players[0].coins = 3;
  const real = Math.random; Math.random = () => 0.4; // a 3
  try { assert.ok(Game.act(S, 0, { t: "roll", dice: 1 }).ok); } finally { Math.random = real; }
  const hits = Game.view(S, 1).income.hits;
  assert.deepStrictEqual(hits, [{ pi: 2, id: "cafe", n: 3, from: 0 }, { pi: 1, id: "cafe", n: 0, from: 0 }, { pi: 0, id: "bakery", n: 2 }]);
  assert.strictEqual(S.players[0].coins, 2);
});

// The same dice and choices every time, so these games come out the same on every run.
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
    for (let k = 0; k < 9000 && S.phase === "play"; k++) {
      const who = S.cur;
      S.level = who === seat ? x : y;
      const r = Game.act(S, who, Game.botMove(S, who));
      assert.ok(r.ok, r.error);
    }
    if (S.last && S.last.winners.includes(seat)) won++;
  }
  return won / games;
});

test("the levels are in order: Profi beats Normal beats Leicht, for two and for four", () => {
  const p2 = duel(2, 60, 3, 2), p4 = duel(4, 24, 3, 2), n2 = duel(2, 200, 2, 1), n4 = duel(4, 200, 2, 1);
  assert.ok(p2 > 0.6, `profi against normal: ${p2}`);
  assert.ok(p4 > 0.4, `profi against three normal: ${p4}`);
  assert.ok(n2 > 0.7, `normal against easy: ${n2}`);
  assert.ok(n4 > 0.4, `normal against three easy: ${n4}`);
});

test("the profi takes the number of dice that pays more, and the last landmark as soon as it can", () => {
  const S = bots(2, 3), pi = S.cur, p = S.players[pi];
  p.lm.station = true; p.cards = { convenience: 4, wheat: 1 };
  assert.deepStrictEqual(Game.botMove(S, pi), { t: "roll", dice: 1 });
  p.cards = { ranch: 3, cheese: 3 };
  assert.deepStrictEqual(Game.botMove(S, pi), { t: "roll", dice: 2 });
  p.lm.tower = true; S.step = "reroll"; S.diceN = 2; S.dice = [6, 6];
  assert.strictEqual(Game.botMove(S, pi).t, "reroll");
  S.dice = [3, 4];
  assert.strictEqual(Game.botMove(S, pi).t, "keep");
  S.step = "build"; p.lm.mall = true; p.coins = 16;
  assert.deepStrictEqual(Game.botMove(S, pi), { t: "landmark", id: "park" });
});

test("level 0 (random): every computer gets its own strength for the whole game", () => {
  assert.strictEqual(Game.LEVELS[0], "Zufällig");
  for (const good of [0, "0"]) assert.strictEqual(Game.normLevel(good), 0);
  for (const bad of [null, undefined, "", " ", [], {}, false, 4, -1, 1.5, "constructor"]) assert.strictEqual(Game.normLevel(bad), 2);
  const seen = new Set();
  for (let g = 0; g < 40; g++) {
    const S = bots(3, 0);
    assert.strictEqual(S.level, 0);
    assert.strictEqual(Game.view(S, 0).level, 0);
    for (const p of S.players) { assert.ok([1, 2, 3].includes(p.lvl)); seen.add(p.lvl); }
    if (g < 2) {
      const was = S.players.map((p) => p.lvl).join();
      for (let k = 0; k < 9000 && S.phase === "play"; k++) { const who = S.cur; assert.ok(Game.act(S, who, Game.botMove(S, who)).ok); }
      assert.strictEqual(S.players.map((p) => p.lvl).join(), was);
    }
  }
  assert.strictEqual(seen.size, 3);
  assert.ok(bots(2).players.every((p) => p.lvl === undefined), "only drawn when it is needed");
});
