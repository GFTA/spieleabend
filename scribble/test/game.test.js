"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const mk = (n = 2, o = {}) => Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "P" + i })), Object.assign({ rounds: 1, time: 60, words: 3, hints: 2, level: 2 }, o));
const other = (S, k = 0) => S.players.map((p, i) => i).filter((i) => i !== S.cur)[k];
const play = (S) => { if (S.phase === "choose") assert.ok(Game.act(S, S.cur, { t: "pick", i: 0 }).ok); return S; };

test("a new game starts with the first player choosing among the words", () => {
  const S = mk(3);
  assert.strictEqual(S.phase, "choose");
  assert.strictEqual(S.cands.length, 3);
  assert.strictEqual(new Set(S.cands.map((w) => w.text)).size, 3);
  assert.strictEqual(S.turns, 3);
  assert.ok(Game.AVATARS.includes(S.players[0].avatar));
});

test("settings are normalised", () => {
  assert.strictEqual(Game.normRounds(99), 3);
  assert.strictEqual(Game.normRounds("4"), 4);
  assert.strictEqual(Game.normTime(31), 80);
  assert.strictEqual(Game.normTime(120), 120);
  assert.strictEqual(Game.normWords(0), 3);
  assert.strictEqual(Game.normWords(5), 5);
  assert.strictEqual(Game.normHints(0), 0);
  assert.strictEqual(Game.normHints(9), 2);
  assert.strictEqual(Game.normLevel("constructor"), 2);
  assert.strictEqual(Game.normLevel(3), 3);
});

test("the number of words to choose from is respected, one word starts at once", () => {
  for (const n of [2, 4, 5]) assert.strictEqual(mk(2, { words: n }).cands.length, n);
  const S = mk(2, { words: 1 });
  assert.strictEqual(S.phase, "play");
  assert.ok(S.word.text);
});

test("there are enough words, none twice", () => {
  const all = Game.WORDS.flat();
  assert.ok(all.length >= 250);
  assert.strictEqual(new Set(all.map(Game.norm)).size, all.length);
});

test("only the one who draws sees the words and the word; the others see the number of letters", () => {
  const S = mk(3);
  const o = other(S);
  assert.strictEqual(Game.view(S, S.cur).cands.length, 3);
  assert.strictEqual(Game.view(S, o).cands, null);
  assert.strictEqual(Game.view(S, -1).cands, null);
  play(S);
  const mine = Game.view(S, S.cur), theirs = Game.view(S, o), spec = Game.view(S, -1);
  assert.strictEqual(mine.word, S.word.text);
  assert.strictEqual(theirs.word, null);
  assert.strictEqual(spec.word, null);
  assert.strictEqual(theirs.pattern.length, S.word.text.length);
  assert.strictEqual(theirs.count, Game.letterCount(S.word.text));
  assert.ok(!/\p{L}/u.test(theirs.pattern.replace(/[ -]/g, "")));
  assert.ok(!JSON.stringify(theirs).includes(S.word.text));
});

test("only the one who draws can choose, with a valid index", () => {
  const S = mk(2);
  const o = other(S);
  assert.match(Game.act(S, o, { t: "pick", i: 0 }).error, /ist dran/);
  for (const i of [-1, 3, 1.5, "0", null, undefined, NaN]) assert.strictEqual(Game.act(S, S.cur, { t: "pick", i }).ok, false);
  assert.strictEqual(S.phase, "choose");
  assert.ok(Game.act(S, S.cur, { t: "pick", i: 2 }).ok);
  assert.strictEqual(S.phase, "play");
  assert.match(Game.act(S, S.cur, { t: "pick", i: 0 }).error, /schon gewählt/);
});

test("nobody picks in time: the engine picks one", () => {
  const S = mk(2);
  S.until = Date.now() - 1;
  const ev = Game.tick(S);
  assert.strictEqual(S.phase, "play");
  assert.ok(ev.some((e) => e.t === "go"));
  assert.ok(S.word.text);
});

test("guess matching: case, umlauts, articles, plural, typos, near misses", () => {
  assert.strictEqual(Game.match(["Fußball"], "FUSSBALL"), "ok");
  assert.strictEqual(Game.match(["Schlüssel"], "schluessel"), "ok");
  assert.strictEqual(Game.match(["Katze"], "die katze"), "ok");
  assert.strictEqual(Game.match(["Katze"], "Katzen"), "ok");
  assert.strictEqual(Game.match(["Schmetterling"], "Schmeterling"), "ok");
  assert.strictEqual(Game.match(["Haus"], "Maus"), "close");
  assert.strictEqual(Game.match(["Haus"], "Auto"), "no");
  assert.strictEqual(Game.match(["Haus"], "   "), "no");
});

test("a right guess scores more the earlier it comes; a wrong one shows in the chat", () => {
  const S = play(mk(3)), a = other(S, 0), b = other(S, 1);
  assert.ok(Game.act(S, a, { t: "guess", text: "zzz" }).ok);
  assert.strictEqual(S.feed.length, 1);
  assert.strictEqual(S.players[a].score, 0);
  const early = Game.act(S, a, { t: "guess", text: S.word.text });
  assert.ok(early.ok);
  const first = S.solved[a];
  assert.ok(first >= 450 && first <= 500, String(first));
  S.until = Date.now() + S.total * 0.1; // late
  Game.act(S, b, { t: "guess", text: S.word.text });
  assert.ok(S.solved[b] < first);
  assert.ok(S.solved[b] >= 40);
  assert.strictEqual(S.phase, "reveal"); // everybody has it
  const lt = Game.view(S, a).lastTurn;
  assert.strictEqual(lt.solvers.length, 2);
  assert.strictEqual(lt.drawerPts, Math.round((S.solved[a] + S.solved[b]) / 2));
  assert.strictEqual(S.players[S.cur].score, lt.drawerPts);
});

test("chat of those who have it or draw is private and may not give the word away", () => {
  const S = play(mk(3)), a = other(S, 0), b = other(S, 1);
  assert.strictEqual(Game.act(S, S.cur, { t: "guess", text: S.word.text }).ok, false);
  Game.act(S, a, { t: "guess", text: S.word.text });
  assert.strictEqual(Game.act(S, a, { t: "guess", text: S.word.text }).ok, false); // already solved: giving it away
  assert.ok(Game.act(S, a, { t: "guess", text: "gut gemacht" }).ok);
  assert.ok(Game.act(S, S.cur, { t: "guess", text: "danke" }).ok);
  assert.ok(Game.view(S, a).feed.some((f) => f.text === "gut gemacht"));
  assert.ok(Game.view(S, S.cur).feed.some((f) => f.text === "gut gemacht"));
  assert.ok(!Game.view(S, b).feed.some((f) => f.text === "gut gemacht" || f.text === "danke"));
  assert.ok(!Game.view(S, -1).feed.some((f) => f.priv));
  assert.ok(Game.view(S, b).feed.some((f) => f.solved)); // that someone has it is public
});

test("a close guess is only shown to the one who made it", () => {
  const S = play(mk(3, { words: 1 })), a = other(S, 0), b = other(S, 1);
  S.word = { text: "Katze", alias: ["Katze"], d: 1, raw: "Katze" };
  Game.act(S, a, { t: "guess", text: "Tatze" });
  assert.ok(Game.view(S, a).feed.some((f) => f.close));
  assert.ok(!Game.view(S, b).feed.some((f) => f.close));
  assert.ok(!Game.view(S, S.cur).feed.some((f) => f.close));
});

test("letters are revealed step by step, at the chosen number of hints, never more than half", () => {
  const S = play(mk(2, { hints: 3, words: 1 }));
  S.word = { text: "Haus", alias: ["Haus"], d: 1, raw: "Haus" };
  S.hintOrder = [0, 1, 2, 3]; S.maxHints = Math.min(S.hintCount, 2);
  assert.strictEqual(Game.view(S, other(S)).pattern, "____");
  S.startedAt = Date.now() - S.total * 0.3; S.until = S.startedAt + S.total;
  assert.strictEqual(Game.tick(S).length, 1);
  assert.strictEqual(Game.view(S, other(S)).pattern, "H___");
  S.startedAt = Date.now() - S.total * 0.9; S.until = S.startedAt + S.total;
  Game.tick(S); Game.tick(S); Game.tick(S);
  assert.strictEqual(S.hints, 2);
  assert.strictEqual(Game.view(S, other(S)).pattern.replace(/_/g, "").length, 2);
  const none = play(mk(2, { hints: 0, words: 1 }));
  none.startedAt = Date.now() - none.total * 0.95; none.until = none.startedAt + none.total;
  Game.tick(none);
  assert.strictEqual(none.hints, 0);
});

test("hint times are spread evenly over the time", () => {
  const S = mk(2, { hints: 2, words: 1 });
  S.word = { text: "Schmetterling", alias: ["Schmetterling"], d: 1, raw: "x" };
  S.maxHints = 2;
  const dl = Game.nextDeadline(S);
  assert.ok(Math.abs(dl - S.total / 3) < 400, String(dl));
});

test("time running out ends the drawing, then the next player is on; the round ends with a ranking", () => {
  const S = mk(2, { words: 1 });
  const first = S.cur;
  Game.act(S, other(S), { t: "guess", text: S.word.text });
  assert.strictEqual(S.phase, "reveal");
  S.until = Date.now() - 1; Game.tick(S);
  assert.strictEqual(S.phase, "play");
  assert.notStrictEqual(S.cur, first);
  S.until = Date.now() - 1; Game.tick(S);
  assert.strictEqual(S.phase, "reveal");
  S.until = Date.now() - 1; const ev = Game.tick(S);
  assert.strictEqual(S.phase, "roundEnd");
  assert.ok(ev.some((e) => e.t === "end"));
  assert.deepStrictEqual(S.last.winners, S.players.map((p, i) => i).filter((i) => S.players[i].score === S.last.top && S.last.top > 0));
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.round, 2);
});

test("everybody draws once per round, rounds repeat the order", () => {
  const S = mk(3, { rounds: 2, words: 1 });
  assert.strictEqual(S.turns, 6);
  const seen = [];
  for (let k = 0; k < 6; k++) { seen.push(S.cur); S.until = Date.now() - 1; Game.tick(S); S.until = Date.now() - 1; Game.tick(S); }
  assert.strictEqual(S.phase, "roundEnd");
  for (const i of [0, 1, 2]) assert.strictEqual(seen.filter((x) => x === i).length, 2);
});

test("computers never draw: they are skipped; humans alone draw all rounds", () => {
  const S = Game.newGame([{ name: "Ich" }, { name: "Bot", bot: true }], { rounds: 3, words: 1 });
  assert.strictEqual(S.turns, 3);
  assert.strictEqual(S.cur, 0);
});

test("the computers guess according to a plan and score like everybody", () => {
  const S = Game.newGame([{ name: "Ich" }, { name: "B1", bot: true }, { name: "B2", bot: true }], { rounds: 1, words: 1, level: 3, time: 60 });
  let guessed = 0;
  for (let k = 0; k < 50 && S.phase === "play"; k++) {
    const p = Game.botPlan(S);
    if (!p) break;
    const a = Game.botMove(S, p.pi);
    assert.strictEqual(a.t, "guess");
    assert.ok(Game.act(S, p.pi, a).ok);
    guessed++;
  }
  assert.ok(guessed >= 1);
});

test("a computer on the seat of a drawer is skipped", () => {
  const S = Game.newGame([{ name: "Ich" }, { name: "Bot", bot: true }], { rounds: 1, words: 1 });
  S.cur = 1; // a computer took over this seat
  assert.deepStrictEqual(Game.botMove(S, 1), { t: "skip" });
  assert.ok(Game.act(S, 1, { t: "skip" }).ok);
});

test("drawing: strokes, fills and undo are checked and kept", () => {
  const S = play(mk(2));
  const d = (ops, pi = S.cur) => Game.draw(S, pi, ops);
  assert.ok(d([["b", 3, 1, 10, 10], ["m", 20, 20, 30, 30]]).ok);
  assert.ok(d([["f", 4, 500, 500]]).ok);
  assert.deepStrictEqual(S.draw.map((s) => !!s.f), [false, true]);
  assert.strictEqual(S.draw[0].p.length, 6);
  assert.ok(d([["u"]]).ok);
  assert.strictEqual(S.draw.length, 1);
  assert.ok(d([["x"]]).ok);
  assert.strictEqual(S.draw.length, 0);
  assert.strictEqual(S.dn, 4);
});

test("drawing: hostile input is refused", () => {
  const S = play(mk(2));
  const d = (ops, pi = S.cur) => Game.draw(S, pi, ops);
  assert.strictEqual(d([["b", 3, 1, 10, 10]], other(S)).ok, false);
  for (const bad of [null, [], "x", [["b"]], [["b", 99, 1, 1, 1]], [["b", 0, 9, 1, 1]], [["b", 0, 1, "a", 1]], [["b", 0, 1, NaN, 1]], [["m", 1, 1]], [["f", 99, 1, 1]], [["f", 0, 1]], [["constructor"]], [[1]], [["m", 1]]]) assert.strictEqual(d(bad).ok, false, JSON.stringify(bad));
  assert.ok(d([["b", 0, 1, 5000, -20]]).ok); // clamped, not refused
  assert.deepStrictEqual(S.draw[0].p, [1000, 0]);
  assert.ok(d([["f", 0, 1, 1]]).ok);
  assert.strictEqual(d([["m", 4, 4]]).ok, false); // a fill cannot be extended
  assert.strictEqual(d(Array.from({ length: 81 }, () => ["u"])).ok, false);
  S.phase = "reveal";
  assert.strictEqual(d([["x"]]).ok, false);
});

test("feindliche Aktionen: Prototyp-Schlüssel, falsche Typen, falsche Zeit", () => {
  const S = mk(3);
  const o = other(S);
  for (const a of [null, undefined, 5, {}, { t: 5 }, { t: "constructor" }, { t: "__proto__" }, { t: "toString" }, { t: "pick", i: "constructor" }, { t: "guess", text: 5 }]) assert.strictEqual(Game.act(S, o, a).ok, false, JSON.stringify(a));
  assert.strictEqual(Game.act(S, 9, { t: "guess", text: "x" }).ok, false);
  assert.strictEqual(Game.act(S, -1, { t: "guess", text: "x" }).ok, false);
  assert.match(Game.act(S, o, { t: "guess", text: "x" }).error, /nicht geraten/); // still choosing
  assert.strictEqual(Game.act(S, o, { t: "giveup" }).ok, false);
  assert.strictEqual(Game.act(S, o, { t: "next" }).ok, false);
  assert.strictEqual(Game.normLevel("__proto__"), 2);
});

test("giving up and skipping choosing end the turn", () => {
  const S = mk(3);
  const first = S.cur;
  assert.ok(Game.act(S, S.cur, { t: "giveup" }).ok); // while choosing: skip
  assert.notStrictEqual(S.cur, first);
  play(S);
  const ev = Game.act(S, S.cur, { t: "giveup" });
  assert.ok(ev.ok);
  assert.strictEqual(S.phase, "reveal");
  assert.strictEqual(S.lastTurn.reason, "giveup");
});

test("the engine is fast", () => {
  const t = process.cpuUsage(); // time spent working, not on the clock: a busy machine (CI) must not fail this. Usually about 450 ms
  for (let i = 0; i < 300; i++) { const S = mk(6, { words: 5 }); play(S); Game.view(S, 1); }
  const u = process.cpuUsage(t), ms = (u.user + u.system) / 1000; assert.ok(ms < 4000, `took ${ms.toFixed(0)} ms`);
});

test("two games that end the same have a different id (rid), a rematch counts on, old saves without one go on", () => {
  const ids = new Set(Array.from({ length: 20 }, () => Game.view(mk(2), 0).rid));
  assert.ok(ids.size >= 19 && [...ids].every(Number.isInteger), [...ids].join());
  const S = mk(2), before = S.uid;
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(Game.view(S, 0).rid, before + 1);
  delete S.uid;
  assert.doesNotThrow(() => Game.view(S, 0));
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(Game.view(S, 0).rid));
});

test("a saved single player game stands still while it is closed", () => {
  const S = JSON.parse(JSON.stringify(play(mk(2, { words: 1 }))));
  const now = Date.now();
  S.startedAt = now - 7210000; S.until = S.startedAt + S.total; S.savedAt = now - 7200000; // saved 10 s into the turn, two hours ago
  Game.resume(S, now);
  assert.strictEqual(S.until - now, S.total - 10000);
  assert.strictEqual(now - S.startedAt, 10000);
  assert.ok(!Game.tick(S).some((e) => e.t === "reveal"), "the turn is not over");
  assert.strictEqual(S.phase, "play");
  delete S.savedAt; S.startedAt -= 7200000; S.until -= 7200000; // a save from before savedAt: the whole turn again
  Game.resume(S, now);
  assert.strictEqual(S.until - now, S.total);
  const E = mk(2, { words: 1 }); E.phase = "roundEnd"; E.until = 0;
  assert.doesNotThrow(() => Game.resume(E));
});

test("a close guess is told only to the one who made it", () => {
  const S = play(mk(3)), a = other(S), b = other(S, 1);
  S.word = { raw: "Sand", text: "Sand", alias: ["Sand"], d: 1 };
  const e = Game.act(S, a, { t: "guess", text: "San" }).events[0];
  assert.strictEqual(e.close, true);
  assert.strictEqual(Game.redact(e, a).close, true);
  for (const pi of [b, S.cur, -1]) assert.deepStrictEqual(Game.redact(e, pi), { t: "guess", pi: a });
  const end = { t: "reveal", pi: 0 };
  assert.strictEqual(Game.redact(end, 1), end);
});

test("with one word to pick from the next drawer is still told it is their turn", () => {
  const S = mk(2, { words: 1 });
  Game.act(S, S.cur, { t: "giveup" });
  S.until = Date.now() - 1;
  assert.deepStrictEqual(Game.tick(S).map((e) => e.t), ["turn", "go"]);
});

test("random strength (level 0): every seat rolls its own, it stays secret, and the computer plays like it", () => {
  const mk = (level) => Game.newGame([{ name: "Ich" }, { name: "R1", bot: true }, { name: "R2", bot: true }], { rounds: 1, words: 3, level }), rolled = new Set();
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
    T.level = level; T.players.forEach((p, i) => { p.lvl = i === pi ? lvl : 1 + (lvl % 3); p.bot = i === pi; });
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    try { return (Game.act(T, 0, { t: "pick", i: 0 }), T.bots[pi]); } finally { Math.random = real; }
  };
  const S = mk(2);
  for (const lv of [1, 2, 3]) for (const pi of [1, 2]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
});
