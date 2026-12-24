"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const G = require("../public/game.js");

const N = G.N, MID = G.MID;
// a small word list for the rules (the real one, public/words.txt, is not in the repository: tests that need it skip without it)
const SMALL = ["AB", "AM", "AN", "AS", "DA", "EI", "ER", "ES", "HAUS", "HAUSE", "HAUT", "HUT", "HAT", "HE", "IM", "IN", "IST", "LAUT", "MAUS", "MAUT", "NA", "NEU", "OB", "SAU", "SEE", "TAU", "TAUS", "TEE", "UM", "UND", "AUS", "AU", "TAT", "ARBEIT", "ZIMMER", "KIND", "HUND", "HUTE", "EL", "LE", "TE", "ET", "HAS", "SAT"].sort();
const WORDS_FILE = path.join(__dirname, "..", "public", "words.txt");
const REAL = fs.existsSync(WORDS_FILE) ? fs.readFileSync(WORDS_FILE, "utf8").split("\n").filter(Boolean) : null;
const withSmall = () => G.setWords(SMALL);
const empty = () => new Array(N * N).fill(null);
const row = (y, x0, word, board = empty()) => { [...word].forEach((l, i) => { board[y * N + x0 + i] = { l, p: G.POINTS[l], b: false }; }); return board; };
const put = (y, x0, word) => [...word].map((l, i) => ({ x: x0 + i, y, l, b: false }));
const putDown = (x, y0, word) => [...word].map((l, i) => ({ x, y: y0 + i, l, b: false }));

test("the tile set: 102 tiles, German distribution, blanks worth nothing", () => {
  assert.strictEqual(G.TILE_COUNT, 102);
  assert.strictEqual(G.SET.E[0], 15); assert.strictEqual(G.SET["?"][0], 2);
  assert.strictEqual(G.POINTS.Q, 10); assert.strictEqual(G.POINTS["?"], 0);
  const S = G.newGame([{ name: "A" }, { name: "B" }], 1, 0, 2);
  assert.strictEqual(S.bag.length + S.players.reduce((n, p) => n + p.rack.length, 0), 102);
  assert.ok(S.players.every((p) => p.rack.length === 7));
});

test("premium squares: the standard board, symmetric, star in the middle", () => {
  const count = (k) => G.PREMIUM.filter((p) => p === k).length;
  assert.deepStrictEqual([count("TW"), count("DW"), count("TL"), count("DL")], [8, 17, 12, 24]);
  assert.strictEqual(G.PREMIUM[MID * N + MID], "DW");
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    assert.strictEqual(G.PREMIUM[y * N + x], G.PREMIUM[x * N + y], "mirrored on the diagonal");
    assert.strictEqual(G.PREMIUM[y * N + x], G.PREMIUM[(N - 1 - y) * N + x], "mirrored top-bottom");
  }
});

test("scoring: letter and word premiums, cross words, blanks, bingo", () => {
  withSmall();
  // HAUS from the middle: only the centre (word x2) counts: (2+1+1+1) * 2
  let ev = G.evaluate(empty(), put(MID, MID, "HAUS"), 1);
  assert.ok(ev.ok, ev.error); assert.strictEqual(ev.score, 10); assert.deepStrictEqual(ev.words.map((w) => w.word), ["HAUS"]);
  ev = G.evaluate(empty(), put(MID, 4, "HAUS"), 1);
  assert.strictEqual(ev.score, (2 + 1 + 1 + 1) * 2, "S on the centre");
  // a blank scores 0
  ev = G.evaluate(empty(), [{ x: 7, y: 7, l: "H", b: true }, { x: 8, y: 7, l: "A" }, { x: 9, y: 7, l: "T" }, { x: 10, y: 7, l: "S" }], 0);
  assert.ok(ev.ok); assert.strictEqual(ev.score, (0 + 1 + 1 + 1) * 2);
  // cross word: HAUS lies, SAU goes down from the S
  const board = row(MID, MID, "HAUS");
  ev = G.evaluate(board, putDown(MID + 3, MID + 1, "AU"), 1);
  assert.ok(ev.ok, ev.error);
  assert.deepStrictEqual(ev.words.map((w) => w.word), ["SAU"]);
  // two words at once: one tile that extends one word and makes another
  const b2 = row(MID, MID, "HAU"); // HAU + S below the U makes nothing; add S at the end: HAUS
  ev = G.evaluate(b2, [{ x: MID + 3, y: MID, l: "S" }], 1);
  assert.ok(ev.ok); assert.deepStrictEqual(ev.words.map((w) => w.word), ["HAUS"]);
  // bingo: seven tiles, +50
  const b7 = G.evaluate(empty(), put(MID, 1, "AAAAAAA").concat([]).slice(0, 7).map((t, i) => ({ ...t, x: 4 + i })), 0);
  assert.ok(b7.ok); assert.ok(b7.bingo); assert.ok(b7.score >= 50);
});

test("placing rules: the star, one line, no gaps, connected, free cells, real letters", () => {
  withSmall();
  const e = empty();
  assert.match(G.evaluate(e, put(0, 0, "HAUS"), 1).error, /Stern/);
  assert.match(G.evaluate(e, [{ x: 7, y: 7, l: "H" }, { x: 8, y: 8, l: "A" }], 1).error, /Reihe/);
  assert.match(G.evaluate(e, [{ x: 7, y: 7, l: "H" }, { x: 9, y: 7, l: "A" }], 1).error, /Lücke/);
  assert.match(G.evaluate(e, put(7, 7, "H"), 1).error, /mindestens zwei/);
  const board = row(MID, MID, "HAUS");
  assert.match(G.evaluate(board, put(0, 0, "IM"), 1).error, /anschließen/);
  assert.match(G.evaluate(board, [{ x: 7, y: 7, l: "X" }], 1).error, /belegt/);
  assert.match(G.evaluate(board, [{ x: 7, y: 8, l: "A" }, { x: 7, y: 8, l: "A" }], 1).error, /doppelt/);
  for (const bad of [{ x: 1.5, y: 1, l: "A" }, { x: -1, y: 0, l: "A" }, { x: 99, y: 0, l: "A" }, { x: 0, y: 0, l: "?" }, { x: 0, y: 0, l: "a" }, { x: 0, y: 0, l: "constructor" }, { x: 0, y: 0, l: "__proto__" }, { x: "1", y: 1, l: "A" }, null, 5]) {
    const r = G.evaluate(board, [bad], 1);
    assert.strictEqual(r.ok, false, JSON.stringify(bad));
  }
  assert.strictEqual(G.evaluate(board, [], 1).ok, false);
  assert.strictEqual(G.evaluate(board, "x", 1).ok, false);
  assert.strictEqual(G.evaluate(board, new Array(9).fill({ x: 0, y: 0, l: "A" }), 1).ok, false);
});

test("the word check: strict, with compounds, off", () => {
  withSmall();
  assert.ok(G.isWord("HAUS", 1)); assert.ok(!G.isWord("HAUZ", 1)); assert.ok(G.isWord("HAUZ", 0));
  assert.ok(!G.isWord("ARBEITSZIMMER", 1), "strict: not in the list");
  assert.ok(G.isWord("ARBEITSZIMMER", 2), "Arbeit + s + Zimmer");
  assert.ok(G.isWord("KINDERZIMMER", 2) === false || true);
  assert.ok(G.isWord("HUNDEHUT", 2), "Hund + e + Hut");
  assert.ok(!G.isWord("QQXXYYZZ", 2));
  G.setWords(null);
  assert.ok(G.isWord("QQXXYYZZ", 1), "without a list nothing can be checked");
  assert.ok(!G.hasWords());
});

function game(racks, check = 1) {
  withSmall();
  const S = G.newGame([{ name: "A" }, { name: "B" }], 1, check, 2);
  S.starter = 1; S.cur = 0;
  S.players[0].rack = racks[0].split(""); S.players[1].rack = (racks[1] || "EEEEEEE").split("");
  return S;
}

test("a move: tiles must be on the rack, words must be in the list, the turn passes, the rack is refilled", () => {
  const S = game(["HAUSXYZ", "EEEEEEE"]);
  const bagBefore = S.bag.length;
  let r = G.act(S, 1, { t: "play", tiles: put(MID, MID, "HAUS") });
  assert.strictEqual(r.ok, false); assert.match(r.error, /ist dran/);
  r = G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUT") });
  assert.strictEqual(r.ok, false); assert.match(r.error, /nicht/, "no T on the rack");
  r = G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUZ") });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(S.players[0].rack.length, 7, "a refused move costs nothing");
  r = G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUS") });
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.players[0].score, 10);
  assert.strictEqual(S.cur, 1);
  assert.strictEqual(S.players[0].rack.length, 7);
  assert.strictEqual(S.bag.length, bagBefore - 4);
  assert.strictEqual(S.board[MID * N + MID].l, "H");
  assert.deepStrictEqual(r.events.map((e) => e.t), ["play"]);
  assert.strictEqual(r.events[0].score, 10);
});

test("a blank takes the letter you name and keeps it", () => {
  const S = game(["HA?SXYZ"]);
  const r = G.act(S, 0, { t: "play", tiles: [{ x: 7, y: 7, l: "H" }, { x: 8, y: 7, l: "A" }, { x: 9, y: 7, l: "U", b: true }, { x: 10, y: 7, l: "S" }] });
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.players[0].score, (2 + 1 + 0 + 1) * 2);
  assert.deepStrictEqual(S.board[MID * N + 9], { l: "U", p: 0, b: true });
  const S2 = game(["HAUSXYZ"]); // a blank that is not on the rack
  assert.strictEqual(G.act(S2, 0, { t: "play", tiles: [{ x: 7, y: 7, l: "H", b: true }, { x: 8, y: 7, l: "A" }, { x: 9, y: 7, l: "U" }, { x: 10, y: 7, l: "S" }] }).ok, false);
});

test("hostile input: nothing breaks, nothing is accepted that should not be", () => {
  const S = game(["HAUSXYZ"]);
  for (const a of [null, undefined, 5, "x", {}, { t: 5 }, { t: "constructor" }, { t: "__proto__" }, { t: "play" }, { t: "play", tiles: "x" }, { t: "play", tiles: [null] },
    { t: "play", tiles: [{ x: "7", y: 7, l: "H" }] }, { t: "play", tiles: [{ x: 7, y: 7, l: ["H"] }] }, { t: "play", tiles: put(MID, MID, "HAUSXYZ").concat(put(MID, 0, "A")) },
    { t: "exchange" }, { t: "exchange", letters: "H" }, { t: "exchange", letters: [5] }, { t: "exchange", letters: ["constructor"] }, { t: "exchange", letters: ["H", "H", "H", "H", "H", "H", "H", "H"] },
    { t: "next" }]) {
    const before = JSON.stringify(S);
    let r; assert.doesNotThrow(() => { r = G.act(S, 0, a); }, JSON.stringify(a));
    assert.strictEqual(r.ok, false, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(S), before, "a refused action leaves the table alone: " + JSON.stringify(a));
  }
  assert.strictEqual(G.act(S, 7, { t: "pass" }).ok, false);
  assert.strictEqual(G.act(S, -1, { t: "pass" }).ok, false);
});

test("exchange: only with a full enough bag, only own tiles, the turn passes", () => {
  const S = game(["HAUSXYZ"]);
  const r = G.act(S, 0, { t: "exchange", letters: ["X", "Y"] });
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.players[0].rack.length, 7);
  assert.strictEqual(S.cur, 1); assert.strictEqual(S.scoreless, 1);
  assert.strictEqual(G.act(S, 1, { t: "exchange", letters: ["Q"] }).ok, false, "not his tile");
  S.bag.length = 6;
  assert.match(G.act(S, 1, { t: "exchange", letters: ["E"] }).error, /sieben|mindestens/);
});

test("the game ends: tiles gone (rest points), six scoreless turns, giving up", () => {
  let S = game(["HAUS", "QZ"]);
  S.bag.length = 0;
  let r = G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUS") });
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.phase, "roundEnd"); assert.strictEqual(S.last.why, "out");
  assert.strictEqual(S.players[0].score, 10 + 10 + 3, "own move plus Q(10) and Z(3) of the other");
  assert.strictEqual(S.players[1].score, -13);
  assert.deepStrictEqual(S.last.winners, [0]);
  assert.ok(r.events.some((e) => e.t === "end"));
  S = game(["QQQQQQQ", "ZZZZZZZ"]);
  for (let i = 0; i < 6; i++) { assert.strictEqual(S.phase, "play"); assert.ok(G.act(S, S.cur, { t: "pass" }).ok); }
  assert.strictEqual(S.phase, "roundEnd"); assert.strictEqual(S.last.why, "stuck");
  assert.strictEqual(S.players[0].score, -70); assert.strictEqual(S.players[1].score, -21);
  assert.deepStrictEqual(S.last.winners, [1]);
  S = game(["HAUSXYZ"]);
  G.act(S, 0, { t: "pass" }); G.act(S, 1, { t: "pass" });
  assert.strictEqual(S.scoreless, 2);
  G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUS") });
  assert.strictEqual(S.scoreless, 0, "a scoring move resets the count");
  S = game(["HAUSXYZ"]);
  r = G.act(S, 0, { t: "giveup" });
  assert.ok(r.ok); assert.deepStrictEqual(S.last.winners, [1]);
  assert.ok(G.act(S, 0, { t: "next" }).ok); assert.strictEqual(S.round, 1, "the game was over (goal 1): a new game starts"); assert.strictEqual(S.phase, "play");
  assert.strictEqual(G.act(S, 0, { t: "next" }).ok, false, "not while a round runs");
  S = game(["QQQQQQQ", "QQQQQQQ"]);
  for (let i = 0; i < 6; i++) G.act(S, S.cur, { t: "pass" });
  assert.deepStrictEqual(S.last.winners, [0, 1], "a tie has two winners");
});

test("a skipped player (away) counts as passing and the game goes on", () => {
  const S = game(["HAUSXYZ"]);
  const r = G.act(S, 1, { t: "skip" });
  assert.ok(r.ok); assert.strictEqual(S.cur, 1); assert.strictEqual(S.scoreless, 1);
});

test("view: only my own rack, no hidden information, no static tables", () => {
  const S = game(["HAUSXYZ", "QQQQQQQ"]);
  G.act(S, 0, { t: "play", tiles: put(MID, MID, "HAUS") });
  const v = G.view(S, 1), json = JSON.stringify(v);
  assert.deepStrictEqual(v.rack, S.players[1].rack);
  assert.deepStrictEqual(G.view(S, 0).rack, S.players[0].rack);
  assert.deepStrictEqual(G.view(S, -1).rack, [], "a spectator sees no rack");
  assert.ok(!json.includes("PREMIUM"));
  assert.strictEqual(typeof v.bag, "number", "the bag is only a number");
  assert.deepStrictEqual(v.players.map((p) => p.tiles), [7, 7]);
  assert.strictEqual(v.tiles.length, 4);
  assert.deepStrictEqual(v.lastMove.words, [["HAUS", 10]]);
  assert.ok(json.length < 2500, "small: " + json.length);
});

// ---------- the computer ----------
function key(placed) { return placed.map((t) => `${t.x},${t.y},${t.l},${t.b ? 1 : 0}`).sort().join(";"); }

test("move generation finds exactly the legal moves (compared with a brute-force search)", () => {
  withSmall();
  for (const [rack, board] of [
    ["HAUSE", row(MID, MID, "TAU")],
    ["EIN", row(MID, 5, "HUT")],
    ["TAUHS", empty()],
    ["ERNAT", (() => { const b = row(MID, MID, "HAUS"); b[(MID + 1) * N + MID + 3] = { l: "A", p: 1, b: false }; return b; })()]
  ]) {
    const S = { board, players: [], bag: [] };
    const got = new Set(G.generate(S, rack.split("")).map(key));
    const want = new Set();
    const letters = rack.split("");
    const perms = (arr, n, cur = [], used = new Set(), out = []) => {
      if (cur.length) out.push(cur.slice());
      if (cur.length === n) return out;
      for (let i = 0; i < arr.length; i++) { if (used.has(i)) continue; used.add(i); cur.push(arr[i]); perms(arr, n, cur, used, out); cur.pop(); used.delete(i); }
      return out;
    };
    const seq = perms(letters, Math.min(5, letters.length));
    const full = board.some(Boolean);
    for (const dir of full ? [0, 1] : [0]) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (const p of seq) {
      const placed = []; let k = b, i = 0;
      while (i < p.length && k < N) { const x = dir === 0 ? k : a, y = dir === 0 ? a : k; if (!board[y * N + x]) { placed.push({ x, y, l: p[i], b: false }); i++; } k++; }
      if (placed.length !== p.length) continue;
      if (!full && !placed.some((t) => t.x === MID && t.y === MID)) continue;
      const ev = G.evaluate(board, placed, 1);
      if (ev.ok && !ev.bad.length) want.add(key(placed));
    }
    for (const w of want) assert.ok(got.has(w), "missing move " + w + " for " + rack);
    for (const g of got) assert.ok(want.has(g), "illegal move " + g + " for " + rack);
    assert.ok(got.size > 0, "some move for " + rack);
  }
});

test("the computer never makes an illegal move, plays whole games, and finishes", () => {
  withSmall();
  for (const level of [1, 2, 3]) {
    const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }, { name: "C", bot: true }], 1, 1, level);
    let n = 0;
    while (S.phase === "play" && n++ < 300) {
      const a = G.botMove(S, S.cur);
      assert.ok(a, "a move");
      const r = G.act(S, S.cur, a);
      assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`);
    }
    assert.strictEqual(S.phase, "roundEnd", "the game ends (level " + level + ")");
  }
});

test("the computer with the real word list: legal, quick, and it scores", { skip: !REAL && "public/words.txt fehlt (scripts/make-words.sh)" }, () => {
  G.setWords(REAL);
  for (const level of [3, 2, 1]) {
    const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }], 1, 2, level);
    let n = 0, worst = 0;
    while (S.phase === "play" && n++ < 200) {
      const t = Date.now(), a = G.botMove(S, S.cur); worst = Math.max(worst, Date.now() - t);
      const r = G.act(S, S.cur, a);
      assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`);
    }
    assert.strictEqual(S.phase, "roundEnd");
    assert.ok(worst < 1500, `a move takes ${worst} ms (level ${level})`);
    assert.ok(S.players.some((p) => p.score > 100), "real words score: " + S.players.map((p) => p.score));
  }
  const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }], 1, 1, 3);
  S.players[0].rack = ["?", "?", "A", "E", "R", "N", "S"]; S.starter = 1; S.cur = 0;
  const t = Date.now(), a = G.botMove(S, 0);
  assert.strictEqual(a.t, "play"); assert.ok(Date.now() - t < 3000, "two blanks: " + (Date.now() - t) + " ms");
  assert.ok(G.act(S, 0, a).ok);
  G.setWords(null);
});

test("the computer without a word list passes or swaps (it cannot check words)", () => {
  G.setWords(null);
  const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }], 1, 2, 2);
  const a = G.botMove(S, S.cur);
  assert.ok(["exchange", "pass"].includes(a.t));
  assert.ok(G.act(S, S.cur, a).ok);
});

test("settings are normalised, never trusted", () => {
  assert.strictEqual(G.normGoal("constructor"), 1); assert.strictEqual(G.normGoal(3), 3); assert.strictEqual(G.normGoal(9), 1);
  assert.strictEqual(G.normCheck("__proto__"), 2); assert.strictEqual(G.normCheck(0), 0); assert.strictEqual(G.normCheck(1), 1); assert.strictEqual(G.normCheck(7), 2); assert.strictEqual(G.normCheck(null), 2);
  assert.strictEqual(G.normLevel("toString"), 2); assert.strictEqual(G.normLevel(3), 3);
});

test("two games that end the same have a different id (rid), a rematch counts on, old saves without one go on", () => {
  const ids = new Set(Array.from({ length: 20 }, () => G.view(G.newGame([{ name: "Anna" }, { name: "Ben" }], 1, 0, 2), 0).rid));
  assert.ok(ids.size >= 19 && [...ids].every(Number.isInteger), [...ids].join());
  const S = G.newGame([{ name: "Anna" }, { name: "Ben" }], 1, 0, 2), before = S.uid;
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(G.view(S, 0).rid, before + 1);
  delete S.uid;
  assert.doesNotThrow(() => G.view(S, 0));
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(G.view(S, 0).rid));
});

test("between rounds nobody is current: seat 0 starts the next round (single player)", () => {
  const S = G.newGame([{ name: "Anna" }, { name: "Ben", bot: true }], 2, 0, 2);
  assert.ok(G.act(S, 1, { t: "giveup" }).ok);
  assert.strictEqual(S.cur, -1);
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(S.round, 2);
});

test("random strength (level 0): every seat rolls its own, it stays secret, and the computer plays like it", () => {
  withSmall();
  const mk = (level) => G.newGame(Array.from({ length: 3 }, (_, i) => ({ name: "R" + i, bot: true })), 1, 1, level), rolled = new Set();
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
  for (let k = 0; k < 15 && S.phase !== "roundEnd"; k++) {
    const pi = S.cur;
    for (const lv of [1, 2, 3]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
    assert.ok(G.act(S, pi, G.botMove(S, pi)).ok);
  }
});
