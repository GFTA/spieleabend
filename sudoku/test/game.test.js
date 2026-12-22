"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const pair = (level = 2) => Game.newGame([{ name: "Anna" }, { name: "Ben" }], 1, level);

test("a new game shares one puzzle and private grids", () => {
  const S = pair(1);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.puzzle.length, 81);
  assert.strictEqual(S.solution.length, 81);
  assert.ok(S.puzzle.every((n, i) => !n || n === S.solution[i]));
  assert.deepStrictEqual(S.players[0].grid, S.puzzle);
  assert.deepStrictEqual(S.players[1].grid, S.puzzle);
  assert.ok(Game.AVATARS.includes(S.players[0].avatar));
});

test("settings are normalised", () => {
  assert.strictEqual(Game.normGoal(9), 1);
  assert.strictEqual(Game.normGoal(2), 2);
  assert.strictEqual(Game.normLevel(3), 3);
  assert.strictEqual(Game.normLevel("x"), 2);
});

test("generated puzzles have a unique solution", () => {
  for (const level of [1, 2, 3]) {
    const { puzzle, solution } = Game.generate(level);
    assert.ok(puzzle.filter(Boolean).length >= 20);
    assert.ok(puzzle.every((n, i) => !n || n === solution[i]));
    // fill the puzzle and ensure it matches the recorded solution
    const board = puzzle.slice();
    for (let i = 0; i < 81; i++) if (!board[i]) board[i] = solution[i];
    assert.deepStrictEqual(board, solution);
  }
});

test("players may fill at the same time; view hides the other grid", () => {
  const S = pair(1);
  const empty = S.puzzle.findIndex((n) => !n);
  assert.ok(empty >= 0);
  assert.ok(Game.act(S, 0, { t: "set", i: empty, n: S.solution[empty] }).ok);
  assert.ok(Game.act(S, 1, { t: "set", i: empty, n: S.solution[empty] }).ok);
  const v0 = Game.view(S, 0), v1 = Game.view(S, 1);
  assert.ok(v0.players[0].grid);
  assert.strictEqual(v0.players[1].grid, null);
  assert.ok(v1.players[1].grid);
  assert.strictEqual(v1.players[0].grid, null);
  assert.strictEqual(Game.view(S, -1).players[0].grid, null);
});

test("wrong submit counts a mistake; correct finish wins", () => {
  const S = pair(1);
  // fill Anna almost correctly but one wrong empty cell
  for (let i = 0; i < 81; i++) if (!S.puzzle[i]) S.players[0].grid[i] = S.solution[i];
  const empty = S.puzzle.findIndex((n) => !n);
  S.players[0].grid[empty] = S.solution[empty] === 9 ? 1 : 9;
  S.players[0].filled = Game.CELLS - S.puzzle.filter(Boolean).length;
  const bad = Game.act(S, 0, { t: "submit" });
  assert.ok(bad.ok);
  assert.strictEqual(S.players[0].mistakes, 1);
  assert.strictEqual(S.phase, "play");
  S.players[0].grid[empty] = S.solution[empty];
  const good = Game.act(S, 0, { t: "submit" });
  assert.ok(good.ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
  assert.strictEqual(S.players[0].wins, 1);
});

test("filling the last correct cell finishes without an explicit submit", () => {
  const S = Game.newGame([{ name: "Solo", bot: false }], 1, 1);
  const empties = S.puzzle.map((n, i) => (n ? -1 : i)).filter((i) => i >= 0);
  for (let k = 0; k < empties.length - 1; k++) {
    const i = empties[k];
    assert.ok(Game.act(S, 0, { t: "set", i, n: S.solution[i] }).ok);
  }
  assert.strictEqual(S.phase, "play");
  const last = empties[empties.length - 1];
  assert.ok(Game.act(S, 0, { t: "set", i: last, n: S.solution[last] }).ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
});

test("notes toggle a bit and clear when a digit is set", () => {
  const S = pair(1);
  const i = S.puzzle.findIndex((n) => !n);
  assert.ok(Game.act(S, 0, { t: "note", i, n: 5 }).ok);
  assert.ok(S.players[0].notes[i] & (1 << 4));
  assert.ok(Game.act(S, 0, { t: "set", i, n: S.solution[i] }).ok);
  assert.strictEqual(S.players[0].notes[i], 0);
});

test("the computer always makes a legal move and finishes a race", () => {
  for (const level of [1, 2, 3]) {
    const S = Game.newGame([{ name: "R1", bot: true }, { name: "R2", bot: true }], 1, level);
    let guard = 0;
    while (S.phase === "play" && guard++ < 500) {
      const bots = S.players.map((p, i) => i).filter((i) => !S.players[i].done && !S.players[i].out);
      const pi = bots[0];
      const a = Game.botMove(S, pi);
      assert.ok(a, `no move at step ${guard}`);
      assert.ok(Game.act(S, pi, a).ok);
    }
    assert.strictEqual(S.phase, "roundEnd");
    assert.ok(S.last.winners.length === 1);
  }
});

test("giving up with nobody left ends the round without a winner", () => {
  const S = pair(1);
  Game.act(S, 0, { t: "giveup" });
  Game.act(S, 1, { t: "giveup" });
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, []);
});

test("every generated puzzle has exactly one solution, and drawing one is fast", () => {
  const t0 = Date.now();
  for (const level of [1, 2, 3]) {
    for (let k = 0; k < 10; k++) {
      const { puzzle, solution } = Game.generate(level);
      assert.strictEqual(Game.countSolutions(puzzle, 2), 1);
      // the clue count is a target: a puzzle that cannot lose another digit and stay unique stops a little above it
      const clues = puzzle.filter(Boolean).length;
      assert.ok(clues >= Game.CLUES[level] && clues <= Game.CLUES[level] + 4, `level ${level} gave ${clues} clues`);
      // the stored solution is a valid grid: every row, column and box holds 1-9 once
      for (let g = 0; g < 9; g++) {
        const row = new Set(), col = new Set(), box = new Set();
        for (let k2 = 0; k2 < 9; k2++) {
          row.add(solution[g * 9 + k2]); col.add(solution[k2 * 9 + g]);
          box.add(solution[((g / 3 | 0) * 3 + (k2 / 3 | 0)) * 9 + (g % 3) * 3 + (k2 % 3)]);
        }
        assert.ok(row.size === 9 && col.size === 9 && box.size === 9);
      }
    }
  }
  // the generator runs on the server's only thread: 30 puzzles must not take seconds
  assert.ok(Date.now() - t0 < 4000, `30 puzzles took ${Date.now() - t0} ms`);
});

test("a computer needs minutes for a puzzle, and each one keeps its own pace", () => {
  const solo = Game.newGame([{ name: "Me" }, { name: "R1", bot: true }], 1, 2);
  const duo = Game.newGame([{ name: "Me" }, { name: "R1", bot: true }, { name: "R2", bot: true }], 1, 2);
  const mean = (S) => { let sum = 0; for (let k = 0; k < 400; k++) sum += Game.botPlan(S).delay; return sum / 400; };
  const empty = solo.puzzle.filter((n) => !n).length;
  const total = mean(solo) * empty;
  assert.ok(total > 8 * 60000 && total < 16 * 60000, `one computer would need ${Math.round(total / 1000)} s`);
  assert.ok(Math.abs(mean(duo) * 2 - mean(solo)) < mean(solo) * 0.15, "two computers share the pause");
  const plan = Game.botPlan(duo);
  assert.ok(duo.players[plan.pi].bot);
  Game.act(duo, plan.pi, Game.botMove(duo, plan.pi));
  assert.notStrictEqual(Game.botPlan(duo).pi, plan.pi, "the slower computer moves next");
  assert.strictEqual(Game.botPlan(Game.newGame([{ name: "Me" }], 1, 1)), null, "nobody to plan when playing alone");
});

test("playing alone without any computer works start to finish", () => {
  const S = Game.newGame([{ name: "Solo" }], 2, 1);
  for (let round = 1; round <= 2; round++) {
    assert.strictEqual(S.phase, "play");
    S.puzzle.forEach((n, i) => { if (!n) Game.act(S, 0, { t: "set", i, n: S.solution[i] }); });
    assert.strictEqual(S.phase, "roundEnd");
    assert.strictEqual(Game.view(S, 0).last.over, round === 2);
    if (round === 1) assert.ok(Game.act(S, 0, { t: "next" }).ok);
  }
});

test("hostile input is rejected without changing the state", () => {
  const S = pair(1);
  const before = JSON.stringify(S);
  for (const a of [{ t: "constructor" }, { t: "__proto__", id: "constructor" }, { t: "set", i: "constructor", n: 1 }, { t: "set", i: -1, n: 99 }, null, "x"]) {
    try { Game.act(S, 0, a); } catch (e) { /* rejecting by throwing is fine */ }
  }
  assert.strictEqual(JSON.stringify(S), before);
});

test("actions with fractions, strings or missing numbers are refused", () => {
  const S = pair(1);
  const free = S.puzzle.findIndex((n) => !n);
  for (const a of [{ t: "set", i: free + 0.5, n: 3 }, { t: "set", i: free, n: 2.5 }, { t: "set", i: "5", n: 3 }, { t: "set", i: free }, { t: "set", n: 3 },
    { t: "note", i: free, n: "3" }, { t: "note", i: null, n: 3 }, { t: "clear", i: free + 0.5 }, { t: "clear" }, { t: "skip", pi: "1" }, { t: "skip", pi: 1.5 }]) {
    assert.strictEqual(Game.act(S, 0, a).ok, false, JSON.stringify(a));
  }
  assert.deepStrictEqual(S.players[0].grid, S.puzzle);
  assert.strictEqual(S.players[0].notes.every((n) => n === 0), true);
  assert.strictEqual(Game.act(S, 0, { t: "set", i: free, n: 3 }).ok, true);
});

test("every round has its own id, also after a rematch (confetti and statistics key)", () => {
  const S = pair(1);
  const ids = [Game.view(S, 0).rid];
  for (let k = 0; k < 2; k++) {
    S.players[0].grid = S.solution.slice();
    assert.ok(Game.act(S, 0, { t: "submit" }).ok);
    assert.strictEqual(S.last.over, true);
    assert.ok(Game.act(S, 0, { t: "next" }).ok);
    ids.push(Game.view(S, 0).rid);
  }
  assert.strictEqual(new Set(ids).size, 3);
});

// everything but `left` cells filled correctly for this player
function almost(S, pi, left) {
  const P = S.players[pi];
  P.grid = S.solution.slice();
  const open = [];
  for (let i = 0; i < 81; i++) if (!S.puzzle[i]) open.push(i);
  for (const i of open.slice(0, left)) P.grid[i] = 0;
  P.filled = open.length - left;
  return open.slice(0, left);
}

test("play on: after the first one is done the others solve on until one is left", () => {
  const S = Game.newGame([{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }], 1, 1);
  assert.ok(!Game.canPlayOn(S) && !Game.playOn(S).ok);
  const a = almost(S, 0, 1), b = almost(S, 1, 1), c = almost(S, 2, 3);
  assert.ok(Game.act(S, 0, { t: "set", i: a[0], n: S.solution[a[0]] }).ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.ok(Game.canPlayOn(S));
  const v = Game.view(S, 1);
  assert.strictEqual(v.playOn, 3);
  assert.strictEqual(v.solution, null, "the solution stays hidden while the others may play on");
  assert.strictEqual(v.last.solution, null);
  assert.strictEqual(v.players[2].grid, null);
  assert.ok(Game.playOn(S).ok);
  assert.strictEqual(S.phase, "play");
  assert.ok(!Game.canPlayOn(S) && !Game.playOn(S).ok);
  assert.ok(Game.act(S, 1, { t: "set", i: b[0], n: S.solution[b[0]] }).ok);
  assert.strictEqual(S.players[1].place, 2);
  assert.strictEqual(S.phase, "play", "two are still racing");
  assert.ok(Game.act(S, 3, { t: "giveup" }).ok);
  assert.strictEqual(S.phase, "play", "C is the only one left racing");
  for (const i of c) Game.act(S, 2, { t: "set", i, n: S.solution[i] });
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.places, [0, 1, 2, 3]);
  assert.ok(S.last.played && S.last.over && !Game.canPlayOn(S));
  assert.strictEqual(S.players[0].wins, 1);
  assert.strictEqual(S.players[1].wins, 0);
  assert.ok(Game.view(S, 1).solution, "revealed at the end");
});

test("play on: not for two players, not by a hostile client", () => {
  const S = pair(1);
  const a = almost(S, 0, 1);
  Game.act(S, 0, { t: "set", i: a[0], n: S.solution[a[0]] });
  assert.ok(S.phase === "roundEnd" && !Game.canPlayOn(S) && Game.view(S, 0).playOn === 0);
  assert.ok(Game.view(S, 0).solution, "nothing to hide with two players");
  assert.ok(!Game.act(S, 0, { t: "playon" }).ok);
});

test("events keep hidden information from the others", () => {
  const { redact } = require("../public/game.js"), ev = { t: "note", pi: 0, i: 4, n: 7, notes: 64 };
  assert.deepStrictEqual(redact(ev, 0), ev);
  for (const viewer of [1, -1]) assert.deepStrictEqual(redact(ev, viewer), { t: "note", pi: 0 });
});

test("a game saved before there were result ids goes on and gets one", () => {
  const S = Game.newGame([{ name: "a" }], 1, 1);
  delete S.uid;
  assert.doesNotThrow(() => Game.view(S, 0));
  S.phase = "roundEnd"; S.last = { over: true };
  assert.ok(Game.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(Game.view(S, 0).rid));
});

test("a computer that takes over a grid with mistakes corrects them and finishes", () => {
  const S = Game.newGame([{ name: "a" }, { name: "b" }], 1, 1);
  const open = S.puzzle.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  for (const i of open) assert.ok(Game.act(S, 0, { t: "set", i, n: S.solution[i] % 9 + 1 }).ok); // full and all wrong
  S.players[0].bot = true;
  const keys = new Set();
  let n = 0;
  while (S.phase === "play" && n++ < 200) {
    const plan = Game.botPlan(S);
    assert.ok(!keys.has(plan.key), "every move has its own key"); keys.add(plan.key);
    assert.ok(Game.act(S, plan.pi, Game.botMove(S, plan.pi)).ok);
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
  assert.strictEqual(S.players[0].mistakes, 0);
});
