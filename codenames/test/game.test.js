"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const four = (bots = 0) => ["Anna", "Ben", "Cem", "Dora"].map((name, i) => ({ name, bot: i >= 4 - bots }));
// a started game with known seats: chief and guesser of the team on turn
function started(opts) {
  const S = Game.newGame(four(), Object.assign({ level: 3 }, opts));
  assert.ok(Game.act(S, 0, { t: "go" }).ok);
  return S;
}
const chief = (S, t = S.team) => S.players.findIndex((p) => p.team === t && p.chief);
const guesser = (S, t = S.team) => S.players.findIndex((p) => p.team === t && !p.chief);
const card = (S, kind) => S.key.findIndex((k, i) => k === kind && !S.open[i]);
const SAFE = "Quarkstrudel";

test("the deck: 25 different words, 9 + 8 + 7 + 1, the bigger team begins", () => {
  assert.ok(Game.WORDS.length >= 400);
  assert.strictEqual(new Set(Game.WORDS.map(Game.norm)).size, Game.WORDS.length, "no word twice");
  for (let k = 0; k < 50; k++) {
    const S = started();
    assert.strictEqual(new Set(S.words).size, 25);
    const n = (x) => S.key.filter((v) => v === x).length;
    assert.deepStrictEqual([n(S.first), n(1 - S.first), n(Game.NEUTRAL), n(Game.KILLER)], [9, 8, 7, 1]);
    assert.strictEqual(S.team, S.first);
  }
});

test("teams: people choose side and role, a computer makes room, a person does not", () => {
  const S = Game.newGame(four(2), {});
  assert.strictEqual(S.phase, "setup");
  for (const t of [0, 1]) assert.ok(chief(S, t) >= 0 && guesser(S, t) >= 0);
  const mine = S.players[0].team;
  assert.ok(Game.act(S, 0, { t: "side", team: mine, chief: true }).ok);
  assert.strictEqual(chief(S, mine), 0);
  assert.strictEqual(Game.act(S, 1, { t: "side", team: mine, chief: true }).ok, false, "the seat of a person is taken");
  assert.ok(Game.act(S, 1, { t: "side", team: mine, chief: false }).ok);
  assert.ok(chief(S, 1 - mine) >= 0, "a computer takes the empty chair");
  assert.ok(Game.act(S, 1, { t: "shuffle" }).ok);
  assert.ok(Game.act(S, 1, { t: "go" }).ok);
  assert.strictEqual(S.phase, "clue");
});

test("no start without a chief and a guesser on both sides", () => {
  const S = Game.newGame(four(), {});
  S.players.forEach((_, i) => Game.act(S, i, { t: "side", team: 0, chief: false }));
  assert.strictEqual(Game.act(S, 0, { t: "go" }).ok, false);
});

test("a clue is one word that is not on the table", () => {
  const S = started(), c = chief(S), w = "Anker";
  S.words = [w, "Ei"].concat(S.words.filter((x) => x !== w && x !== "Ei").slice(0, 23)); // fixed, the deck is random
  assert.strictEqual(Game.act(JSON.parse(JSON.stringify(S)), c, { t: "clue", text: "Eihaus", n: 2 }).ok, true, "a word of two letters is in too many others to forbid them all");
  for (const text of ["", "  ", "zwei Worte", w, w.toUpperCase(), w + "haus", "x".repeat(30), "!!!", 5, null]) assert.strictEqual(Game.act(S, c, { t: "clue", text, n: 2 }).ok, false, String(text));
  for (const n of [-2, 10, 1.5, "2", null, NaN]) assert.strictEqual(Game.act(S, c, { t: "clue", text: SAFE, n }).ok, false);
  assert.strictEqual(Game.act(S, guesser(S), { t: "clue", text: SAFE, n: 2 }).ok, false, "only the chief");
  assert.strictEqual(Game.act(S, chief(S, 1 - S.team), { t: "clue", text: SAFE, n: 2 }).ok, false, "only the team on turn");
  assert.ok(Game.act(S, c, { t: "clue", text: SAFE, n: 2 }).ok);
  assert.strictEqual(S.phase, "guess");
});

test("guessing: right words go on up to number + 1, a bystander or a foe ends the turn", () => {
  let S = started(), t = S.team;
  Game.act(S, chief(S), { t: "clue", text: SAFE, n: 1 });
  assert.strictEqual(Game.act(S, guesser(S), { t: "stop" }).ok, false, "at least one word");
  assert.strictEqual(Game.act(S, chief(S), { t: "pick", i: 0 }).ok, false, "the chief does not guess");
  assert.ok(Game.act(S, guesser(S), { t: "mark", i: card(S, t) }).ok);
  assert.strictEqual(S.open.filter(Boolean).length, 0, "a mark uncovers nothing");
  Game.act(S, guesser(S), { t: "pick", i: card(S, t) });
  assert.strictEqual(S.team, t);
  const open = S.open.indexOf(true);
  assert.strictEqual(Game.act(S, guesser(S), { t: "pick", i: open }).ok, false);
  Game.act(S, guesser(S), { t: "pick", i: card(S, t) });
  assert.strictEqual(S.team, 1 - t, "number + 1 reached");
  for (const kind of [Game.NEUTRAL, 1 - t]) {
    S = started(); t = S.team;
    Game.act(S, chief(S), { t: "clue", text: SAFE, n: 0 });
    Game.act(S, guesser(S), { t: "pick", i: card(S, kind === Game.NEUTRAL ? kind : 1 - t) });
    assert.strictEqual(S.team, 1 - t);
  }
});

test("the assassin loses at once, the last word wins (also when the other team uncovers it)", () => {
  let S = started(), t = S.team;
  Game.act(S, chief(S), { t: "clue", text: SAFE, n: -1 });
  Game.act(S, guesser(S), { t: "pick", i: card(S, Game.KILLER) });
  assert.deepStrictEqual([S.phase, S.last.team, S.last.reason, S.last.over], ["roundEnd", 1 - t, "killer", true]);
  S.last.winners.forEach((i) => assert.strictEqual(S.players[i].wins, 1));
  S = started(); t = S.team;
  Game.act(S, chief(S), { t: "clue", text: SAFE, n: -1 });
  for (let k = 0; k < 9; k++) assert.ok(Game.act(S, guesser(S), { t: "pick", i: card(S, t) }).ok);
  assert.deepStrictEqual([S.phase, S.last.team, S.last.reason], ["roundEnd", t, "all"]);
  S = started(); t = S.team;
  S.key.forEach((k, i) => { if (k === 1 - t) S.open[i] = true; }); S.open[S.key.indexOf(1 - t)] = false;
  Game.act(S, chief(S), { t: "clue", text: SAFE, n: 1 });
  Game.act(S, guesser(S), { t: "pick", i: card(S, 1 - t) });
  assert.deepStrictEqual([S.last.team, S.last.reason], [1 - t, "all"]);
});

test("the colours stay secret: guessers and watchers never get the key, nor a hint of it", () => {
  const S = started();
  assert.deepStrictEqual(Game.view(S, chief(S)).key, S.key);
  for (const pi of [guesser(S, 0), guesser(S, 1), -1]) {
    const v = Game.view(S, pi);
    assert.strictEqual(v.key, null);
    assert.ok(v.open.every((o) => o === -1));
  }
  Game.act(S, 0, { t: "giveup" });
  assert.deepStrictEqual(Game.view(S, -1).key, S.key, "open after the game");
});

test("the clock passes the turn on, a right word restarts it", () => {
  const S = started({ time: 60 }), t = S.team;
  assert.ok(Game.nextDeadline(S) > 59000);
  assert.deepStrictEqual(Game.tick(S), []);
  S.until = Date.now() - 1;
  assert.ok(Game.tick(S).some((e) => e.t === "endturn" && e.why === "time"));
  assert.strictEqual(S.team, 1 - t);
  assert.strictEqual(Game.nextDeadline(started()), -1, "no clock by default");
});

test("computers finish every game at every level, with legal moves", () => {
  for (const level of [1, 2, 3]) for (let n = 4; n <= 10; n += 3) for (let k = 0; k < 8; k++) {
    const S = Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "R" + i, bot: true })), { level });
    let guard = 0;
    while (S.phase !== "roundEnd" && guard++ < 1500) {
      const p = Game.botPlan(S);
      assert.ok(p && p.delay >= 1000, "human pace");
      const res = Game.act(S, p.pi, Game.botMove(S, p.pi));
      assert.ok(res.ok, res.error);
    }
    assert.strictEqual(S.phase, "roundEnd");
  }
});

test("computers never decide for people: they only mark, and only once", () => {
  for (let k = 0; k < 40; k++) {
    const S = Game.newGame([{ name: "Anna" }, { name: "R1", bot: true }, { name: "R2", bot: true }, { name: "R3", bot: true }, { name: "R4", bot: true }, { name: "R5", bot: true }], { quick: true, level: 3 });
    let guard = 0;
    while (S.phase !== "roundEnd" && guard++ < 200) {
      const p = Game.botPlan(S);
      if (!p) break;
      const a = Game.botMove(S, p.pi);
      if (S.phase === "guess" && S.team === S.players[0].team) assert.strictEqual(a.t, "mark");
      assert.ok(Game.act(S, p.pi, a).ok);
    }
    if (S.phase !== "roundEnd") assert.ok(S.phase === "guess" && S.team === S.players[0].team, "waits for the person");
  }
});

test("computers understand clues: own table, words of the game, endings", () => {
  assert.strictEqual(Game.fit("Tier", "Hund"), 1);
  assert.strictEqual(Game.fit("tiere", "Hund"), 1);
  assert.ok(Game.fit("Katze", "Hund") >= 0.5);
  assert.strictEqual(Game.fit("Tier", "Pizza"), 0);
  assert.strictEqual(Game.fit("constructor", "Pizza"), 0);
});

test("every game has its own number (rid), also after a rematch, and the view always has the log", () => {
  const S = started(), rids = new Set();
  for (let k = 0; k < 4; k++) {
    const v = Game.view(S, 0);
    assert.ok(Number.isInteger(v.rid) && !rids.has(v.rid));
    assert.ok(Array.isArray(v.log));
    rids.add(v.rid);
    if (S.phase === "setup") Game.act(S, 0, { t: "go" });
    Game.act(S, 0, { t: "giveup" });
    assert.strictEqual(Game.view(S, 0).rid, v.rid);
    assert.ok(Game.act(S, 0, { t: "next" }).ok);
  }
});

test("the engine is fast", () => {
  const t0 = Date.now();
  for (let k = 0; k < 40; k++) {
    const S = Game.newGame(Array.from({ length: 4 }, (_, i) => ({ name: "R" + i, bot: true })), { level: 2 });
    let g = 0;
    while (S.phase !== "roundEnd" && g++ < 1500) { const p = Game.botPlan(S); Game.act(S, p.pi, Game.botMove(S, p.pi)); }
  }
  assert.ok(Date.now() - t0 < 4000, `took ${Date.now() - t0} ms`);
});

test("hostile messages are rejected and leave the state untouched", () => {
  const hostile = [null, undefined, 5, "clue", [], {}, { t: null }, { t: "constructor" }, { t: "__proto__" }, { t: "side", team: "constructor", chief: true }, { t: "side", team: 1, chief: "x" }, { t: "side", team: 2, chief: true },
    { t: "clue", text: { toString: 1 }, n: 1 }, { t: "clue", text: "constructor", n: Infinity }, { t: "mark", i: "__proto__" }, { t: "mark", i: -1 }, { t: "pick", i: 25 }, { t: "pick", i: 1.5 }, { t: "pick", i: "0" }, { t: "stop" }, { t: "next" }];
  const setup = Game.newGame(four(), {}), clue = started(), guess = started();
  Game.act(guess, chief(guess), { t: "clue", text: SAFE, n: 2 });
  for (const S of [setup, clue, guess]) for (let pi = -1; pi <= 4; pi++) for (const a of hostile) {
    const before = JSON.stringify(S);
    let res;
    assert.doesNotThrow(() => { res = Game.act(S, pi, a); });
    assert.strictEqual(res.ok, false, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(S), before);
  }
});

test("random strength (level 0): every seat rolls its own, it stays secret, and the computer plays like it", () => {
  const mk = (level) => Game.newGame(Array.from({ length: 6 }, (_, i) => ({ name: "R" + i, bot: true })), { level }), rolled = new Set();
  for (let k = 0; k < 40; k++) {
    const S = mk(0);
    S.players.forEach((p) => { assert.ok([1, 2, 3].includes(p.lvl)); rolled.add(p.lvl); });
    assert.strictEqual(Game.view(S, 0).level, 0);
    assert.ok(!JSON.stringify(Game.view(S, 0)).includes('"lvl"'));
  }
  assert.strictEqual(rolled.size, 3);
  assert.ok(mk(2).players.every((p) => p.lvl === undefined), "a fixed strength is not rolled");
  assert.strictEqual(Game.normLevel("0"), 0); assert.strictEqual(Game.normLevel(null), 2); assert.strictEqual(Game.normLevel(""), 2);
  // the same position and the same luck: seat pi with lvl x decides like level x, whatever the other seats are
  const think = (S, pi, level, lvl) => {
    const T = JSON.parse(JSON.stringify(S)), real = Math.random; let s = 4711;
    T.level = level; T.players.forEach((p, i) => { p.lvl = i === pi ? lvl : 1 + (lvl % 3); });
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    try { return Game.botMove(T, pi); } finally { Math.random = real; }
  };
  const S = mk(2);
  for (let k = 0; k < 60 && S.phase !== "roundEnd"; k++) {
    const p = Game.botPlan(S);
    if (!p) { break; continue; }
    const pi = p.pi;
    for (const lv of [1, 2, 3]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
    assert.ok(Game.act(S, pi, Game.botMove(S, pi)).ok);
  }
});
