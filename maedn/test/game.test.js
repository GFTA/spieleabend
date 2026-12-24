"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

const names = (n) => ["Anna", "Ben", "Cem", "Dora", "Emil", "Fritz", "Gina", "Hugo"].slice(0, n).map((name) => ({ name }));
// a fresh game where Anna begins and the dice come from `rig`
function game(n, rules, goal) {
  const S = G.newGame(names(n || 2), goal || 1, rules);
  S.round = 0; S.starter = 0; G.startRound(S);
  S.rig = [];
  return S;
}
const roll = (S, d) => { S.rig.push(d); return G.act(S, S.cur, { t: "roll" }); };
const move = (S, k) => G.act(S, S.cur, { t: "move", k });
// place pieces by hand: pieces[pi] = [rel, rel, rel, rel]
const setup = (S, pieces) => pieces.forEach((p, i) => { if (p) S.players[i].pieces = p.slice(); });

test("settings are normalised, house rules have defaults", () => {
  assert.deepStrictEqual(G.normRules(null), { three: true, hit: false, safeStart: false, freeSix: false, easyOut: false, rush: false, jumpGoal: false, hitAgain: false, goalAgain: false, sixPenalty: false, teams: false, clock: false });
  assert.strictEqual(G.normRules({ three: false, hit: true, bogus: true }).three, false);
  assert.strictEqual(G.normRules({ hit: "yes" }).hit, false);
  assert.strictEqual(G.normGoal(2), 2);
  assert.strictEqual(G.normGoal(7), 1);
  assert.strictEqual(G.normLevel(9), 2);
});

test("seats: two players sit opposite, teams only with four", () => {
  assert.deepStrictEqual(game(2).players.map((p) => p.seat), [0, 2]);
  assert.deepStrictEqual(game(3).players.map((p) => p.seat), [0, 1, 2]);
  assert.strictEqual(game(3, { teams: true }).rules.teams, false);
  assert.strictEqual(game(4, { teams: true }).rules.teams, true);
});

test("big boards: 5-6 players get 6 arms, 7-8 get 8, a lap is 30 steps on 8 arms and 48 on 6, everybody has an own start and colour", () => {
  assert.strictEqual(G.MAX_PLAYERS, 8);
  assert.strictEqual(G.COLORS.length, 8);
  for (const [n, arms] of [[2, 4], [4, 4], [5, 6], [6, 6], [7, 8], [8, 8]]) {
    const S = game(n);
    assert.strictEqual(S.arms, arms, n + " players");
    assert.strictEqual(S.track, G.lapFor(arms));
    assert.strictEqual(G.armsFor(n), arms);
    assert.strictEqual(new Set(S.players.map((p) => p.seat)).size, n);
    assert.ok(S.players.every((p) => p.seat < arms));
    const v = G.view(S, 0);
    assert.strictEqual(v.arms, arms);
    assert.strictEqual(v.track, G.lapFor(arms));
  }
  assert.strictEqual(G.newGame(names(8).concat([{ name: "Extra" }]), 1).players.length, 8);
  assert.strictEqual(game(6, { teams: true }).rules.teams, false);
  assert.strictEqual(G.BOT_NAMES.length, 7);
});

test("on the 6-arm board a lap is 48 steps, then the piece enters the goal", () => {
  const S = game(6);
  setup(S, [[45, -1, -1, -1], [10, -1, -1, -1]]);
  roll(S, 3);
  assert.deepStrictEqual(G.view(S, 0).moves.map((m) => [m.k, m.from, m.to]), [[0, 45, 48]], "step 48 is the first goal field");
  move(S, 0);
  assert.strictEqual(S.players[0].pieces[0], 48);
  // a piece on the last track field needs exactly 4 to reach the last goal field, 5 is too far
  setup(S, [[47, -1, -1, -1]]);
  S.cur = 0; S.need = "roll"; S.dice = 0;
  roll(S, 4);
  assert.deepStrictEqual(G.view(S, 0).moves.map((m) => m.to), [51]);
  const T = game(6);
  setup(T, [[47, -1, -1, -1]]);
  roll(T, 5);
  assert.deepStrictEqual(G.view(T, 0).moves, []);
});

test("on the 8-arm board seats are 10 fields apart on a ring of 80 and hits find the piece on the other arm", () => {
  const S = game(8);
  // seat 7 stands on rel 15 = field 85 % 80 = 5; seat 0 reaches field 5 from rel 1 with a 4
  setup(S, [[1, -1, -1, -1], null, null, null, null, null, null, [15, -1, -1, -1]]);
  roll(S, 4);
  const m = G.view(S, 0).moves;
  assert.strictEqual(m.length, 1);
  assert.deepStrictEqual(m[0].hit, { pi: 7, k: 0 });
  move(S, 0);
  assert.strictEqual(S.players[7].pieces[0], -1, "sent back to the yard");
  // the wrap-around: seat 7's rel 9 is field 79, seat 0's next field is 0
  const T = game(8);
  setup(T, [[-1, -1, -1, -1], null, null, null, null, null, null, [9, -1, -1, -1]]);
  T.cur = 7; T.need = "roll"; T.dice = 0;
  roll(T, 2);
  assert.strictEqual(G.view(T, 7).moves[0].to, 11);
  T.players[0].pieces[0] = 1; // field 1 = seat 7's rel 11
  assert.deepStrictEqual(G.view(T, 7).moves[0].hit, { pi: 0, k: 0 });
});

test("a 6 brings a piece out, then roll again; no 6 means three tries", () => {
  const S = game(2);
  assert.strictEqual(S.need, "roll");
  roll(S, 3);
  assert.strictEqual(S.cur, 0, "still Anna: nothing on the board, second try");
  assert.strictEqual(S.tries, 1);
  roll(S, 2);
  roll(S, 4);
  assert.strictEqual(S.cur, 1, "three misses, Ben is on");
  roll(S, 6);
  assert.strictEqual(S.need, "move");
  assert.deepStrictEqual(G.legalMoves(S, 1, 6).map((m) => [m.from, m.to]), [[-1, 0]], "one move for all yard pieces");
  assert.ok(move(S, 0).ok);
  assert.strictEqual(S.players[1].pieces[0], 0);
  assert.strictEqual(S.cur, 1);
  assert.strictEqual(S.need, "roll");
  // with the start field taken the next move has to clear it
  roll(S, 6);
  assert.deepStrictEqual(G.legalMoves(S, 1, 6).map((m) => m.from), [0]);
  move(S, 0);
  assert.strictEqual(S.players[1].pieces[0], 6);
  roll(S, 2);
  move(S, 0);
  assert.strictEqual(S.cur, 0);
  assert.match(move(S, 0).error, /würfeln/);
  assert.match(G.act(S, 1, { t: "roll" }).error, /ist dran/);
});

test("without the three-tries rule one miss ends the turn", () => {
  const S = game(2, { three: false });
  roll(S, 2);
  assert.strictEqual(S.cur, 1);
});

test("hitting sends a piece home; own pieces block; jumping over is fine", () => {
  const S = game(2);
  // Anna (seat 0) on field 5, Ben (seat 2) 20 fields further round: his rel 25 is Anna's field 5
  setup(S, [[5, 8, -1, -1], [25, 41, 42, 43]]);
  roll(S, 3);
  assert.strictEqual(G.legalMoves(S, 0, 3).find((m) => m.k === 0), undefined, "5 + 3 lands on Anna's own piece");
  move(S, 1);
  assert.strictEqual(S.players[0].pieces[1], 11, "8 jumps over nothing and moves on");
  // Ben: 25 + 6 = 31 -> Anna's field 11
  roll(S, 6);
  const r = move(S, 0);
  assert.ok(r.events.some((e) => e.t === "hit" && e.victim === 0));
  assert.strictEqual(S.players[0].pieces[1], -1);
  assert.strictEqual(S.players[1].hits, 1);
  assert.strictEqual(S.players[0].lost, 1);
});

test("goal lane: exact count, no jumping over own pieces unless allowed", () => {
  const S = game(2);
  setup(S, [[38, 41, 43, -1]]);
  roll(S, 3); // 38 + 3 = 41 is taken, 38 + 3 can't go past 41 either
  assert.strictEqual(G.legalMoves(S, 0, 3).length, 0);
  const J = game(2, { jumpGoal: true });
  setup(J, [[38, 41, 43, -1]]);
  assert.deepStrictEqual(G.legalMoves(J, 0, 4).map((m) => m.to), [42], "jumps over 41 into 42");
  assert.deepStrictEqual(G.legalMoves(S, 0, 4).map((m) => m.to), [], "blocked by 41 without the rule");
  assert.deepStrictEqual(G.legalMoves(S, 0, 1).map((m) => [m.k, m.to]), [[0, 39], [1, 42]]);
  assert.deepStrictEqual(G.legalMoves(S, 0, 6).map((m) => m.from), [-1], "43 is the end of the lane, only coming out is left");
});

test("finishing wins the game, or plays on for places", () => {
  const S = game(3);
  setup(S, [[43, 42, 41, 39]]);
  roll(S, 1);
  const r = move(S, 3);
  assert.ok(r.events.some((e) => e.t === "finish" && e.place === 1));
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
  assert.strictEqual(S.last.places[0], 0);
  assert.strictEqual(S.players[0].wins, 1);

  const P = game(3, null, 2);
  setup(P, [[43, 42, 41, 39]]);
  roll(P, 1); move(P, 3);
  assert.strictEqual(P.phase, "play");
  assert.strictEqual(P.cur, 1, "Anna is done, the others play on");
  setup(P, [null, [43, 42, 41, 38]]);
  roll(P, 2); move(P, 3);
  assert.strictEqual(P.phase, "roundEnd", "only one left");
  assert.deepStrictEqual(P.last.places, [0, 1, 2]);
  assert.ok(G.act(P, 0, { t: "next" }).ok);
  assert.strictEqual(P.round, 2);
  assert.deepStrictEqual(P.players.map((p) => p.wins), [1, 0, 0]);
});

test("house rules: hit duty, safe start, free six, out with 1, quick start", () => {
  const H = game(2, { hit: true });
  setup(H, [[5, 10, -1, -1], [27, -1, -1, -1]]); // Ben at 27 = Anna's 7
  assert.deepStrictEqual(G.legalMoves(H, 0, 2).map((m) => m.k), [0], "must hit");
  const N = game(2);
  setup(N, [[5, 10, -1, -1], [27, -1, -1, -1]]);
  assert.strictEqual(G.legalMoves(N, 0, 2).length, 2);

  const safe = game(2, { safeStart: true });
  setup(safe, [[17, -1, -1, -1], [0, -1, -1, -1]]); // Ben on his start = Anna's 20
  assert.strictEqual(G.legalMoves(safe, 0, 3).length, 0);
  const unsafe = game(2);
  setup(unsafe, [[17, -1, -1, -1], [0, -1, -1, -1]]);
  assert.ok(G.legalMoves(unsafe, 0, 3)[0].hit);

  const free = game(2, { freeSix: true });
  setup(free, [[10, -1, -1, -1]]);
  assert.deepStrictEqual(G.legalMoves(free, 0, 6).map((m) => m.from).sort(), [-1, 10]);
  const must = game(2);
  setup(must, [[10, -1, -1, -1]]);
  assert.deepStrictEqual(G.legalMoves(must, 0, 6).map((m) => m.from), [-1]);

  const one = game(2, { easyOut: true });
  assert.deepStrictEqual(G.legalMoves(one, 0, 1).map((m) => m.from), [-1]);
  assert.deepStrictEqual(game(2).players[0].pieces, [-1, -1, -1, -1]);
  assert.deepStrictEqual(game(2, { rush: true }).players[1].pieces, [0, -1, -1, -1]);
});

test("house rules: extra roll after a hit, the third six is lost", () => {
  const S = game(2, { hitAgain: true });
  setup(S, [[5, -1, -1, -1], [27, -1, -1, -1]]);
  roll(S, 2); move(S, 0);
  assert.strictEqual(S.cur, 0, "hit, roll again");
  const P = game(2, { sixPenalty: true });
  setup(P, [[5, 20, -1, -1]]);
  P.rules.freeSix = true;
  roll(P, 6); move(P, 0);
  roll(P, 6); move(P, 0);
  const r = roll(P, 6);
  assert.ok(r.events.some((e) => e.t === "penalty"));
  assert.strictEqual(P.cur, 1);
});

test("house rule goalAgain: bringing a piece home earns another roll", () => {
  const S = game(2, { goalAgain: true });
  setup(S, [[39, -1, -1, -1], [27, -1, -1, -1]]);
  roll(S, 1); move(S, 0);
  assert.strictEqual(S.cur, 0, "home, roll again");
  const N = game(2);
  setup(N, [[39, -1, -1, -1], [27, -1, -1, -1]]);
  roll(N, 1); move(N, 0);
  assert.strictEqual(N.cur, 1, "without the rule the turn passes");
});

test("view: moves carry their risk and a tip names the best one", () => {
  const S = game(2);
  setup(S, [[5, 20, -1, -1], [12, -1, -1, -1]]);
  S.need = "move"; S.dice = 3;
  const v = G.view(S, 0);
  assert.ok(v.moves.length >= 2);
  for (const m of v.moves) assert.strictEqual(typeof m.risk, "number");
  assert.ok(v.moves.some((m) => m.k === v.tip), "the tip is a legal move");
  assert.strictEqual(G.suggest(S, 0), v.tip);
  const R = game(2);
  assert.strictEqual(G.view(R, 0).tip, null, "no tip before the roll");
});

test("teams: partners never hit each other, a finished player moves the partner's pieces", () => {
  const S = game(4, { teams: true });
  // Anna (seat 0) and Cem (seat 2) are a team; Cem at rel 27 = Anna's field 7
  setup(S, [[5, -1, -1, -1], null, [27, -1, -1, -1]]);
  assert.strictEqual(G.legalMoves(S, 0, 2).length, 0);
  // Anna done, her turn moves Cem
  setup(S, [[40, 41, 42, 43], null, [3, -1, -1, -1]]);
  S.players[0].done = true; S.places = [0];
  assert.deepStrictEqual(G.legalMoves(S, 0, 2).map((m) => m.to), [5]);
  roll(S, 2); move(S, 0);
  assert.strictEqual(S.players[2].pieces[0], 5);
  // team wins once both are home
  S.cur = 2; S.need = "roll";
  setup(S, [null, null, [43, 42, 41, 38]]);
  roll(S, 2); move(S, 3);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0, 2]);
});

test("giving up, skipping and the turn clock", () => {
  const S = game(3, { clock: true });
  assert.ok(S.deadline > Date.now());
  assert.deepStrictEqual(G.tick(S), []);
  S.rig.push(6);
  const ev = G.tick(S, S.deadline + 5000);
  assert.strictEqual(ev[0].t, "timeout");
  assert.ok(ev.some((e) => e.t === "roll"));
  assert.strictEqual(S.need, "move");
  const ev2 = G.tick(S, S.deadline + 5000);
  assert.ok(ev2.some((e) => e.t === "move"), "the game also moves for a sleeper");
  assert.ok(G.act(S, 0, { t: "skip" }).ok);
  assert.strictEqual(S.cur, 1);
  G.act(S, 1, { t: "giveup" });
  assert.strictEqual(S.cur, 2);
  assert.deepStrictEqual(S.players[1].pieces, [-2, -2, -2, -2]);
  G.act(S, 2, { t: "giveup" });
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
});

test("avatars and views", () => {
  const S = G.newGame([{ name: "A", avatar: "\ue109" }, { name: "C", bot: true, avatar: "\ue109" }], 1);
  const v = G.view(S, 0);
  assert.deepStrictEqual(v.players.map((p) => p.avatar), ["\ue109", "\ue112"]);
  assert.deepStrictEqual(v.players.map((p) => p.seat), [0, 2]);
  assert.strictEqual(v.need, "roll");
  assert.strictEqual(G.view(S, -1).me, -1);
});

test("the computer prefers hitting and coming out; games between computers always end", () => {
  const S = game(2);
  setup(S, [[5, 10, -1, -1], [27, -1, -1, -1]]);
  S.level = 3; roll(S, 2);
  assert.deepStrictEqual(G.botMove(S, 0), { t: "move", k: 0 });
  for (const n of [2, 3, 4, 5, 6, 7, 8]) for (const level of [1, 2, 3]) for (const rules of [null, { hit: true, teams: true, rush: true }]) {
    const B = G.newGame(names(n).map((p) => ({ ...p, bot: true })), 2, rules, level);
    let k = 0;
    while (B.phase === "play" && k++ < 400000) assert.ok(G.act(B, B.cur, G.botMove(B, B.cur)).ok);
    assert.strictEqual(B.phase, "roundEnd");
  }
});

test("hostile input is refused without touching the game", () => {
  const S = game(3);
  const snap = () => JSON.stringify(S);
  const cur = S.cur;
  let before = snap();
  for (const a of [null, undefined, 5, "roll", [], {}, { t: 7 }, { t: "constructor" }, { t: "__proto__" }, { t: "move", k: 0 }, { t: "next" }]) {
    assert.strictEqual(G.act(S, cur, a).ok, false, JSON.stringify(a));
  }
  assert.strictEqual(G.act(S, (cur + 1) % 3, { t: "roll" }).ok, false, "out of turn");
  for (const pi of [-1, 3, 1.5, NaN, null, undefined, "0", "constructor", "__proto__"]) {
    assert.strictEqual(G.act(S, pi, { t: "roll" }).ok, false, String(pi));
  }
  assert.strictEqual(snap(), before);

  assert.ok(roll(S, 6).ok);
  assert.strictEqual(S.need, "move");
  before = snap();
  for (const k of [-1, 4, 99, 0.5, "0", null, undefined, [0], [], {}, NaN, Infinity, "constructor", true, false]) {
    assert.strictEqual(G.act(S, cur, { t: "move", k }).ok, false, `k ${String(k)}`);
  }
  assert.strictEqual(G.act(S, cur, { t: "roll" }).ok, false, "rolling twice");
  assert.strictEqual(G.act(S, (cur + 1) % 3, { t: "move", k: 0 }).ok, false, "out of turn");
  assert.strictEqual(snap(), before);
  assert.ok(move(S, 0).ok);
});

test("play on: after the first one is home the others play out the places", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 1, {}, 1);
  const HOME = G.lapFor(G.armsFor(3));
  S.cur = 0; S.need = "move"; S.dice = 1;
  assert.ok(!G.canPlayOn(S) && !G.playOn(S).ok);
  // A has three pieces in the goal and the last one just before it; B and C are somewhere
  S.players[0].pieces = [HOME + 3, HOME + 2, HOME + 1, HOME - 1];
  S.players[1].pieces = [HOME + 3, HOME + 2, 5, -1];
  S.players[2].pieces = [-1, -1, -1, -1];
  const mv = G.legalMoves(S, 0, 1).find((m) => m.k === 3);
  assert.ok(mv, "the last piece can step in");
  assert.ok(G.act(S, 0, { t: "move", k: 3 }).ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]);
  assert.ok(G.canPlayOn(S));
  assert.strictEqual(G.view(S, 1).playOn, 2);
  assert.strictEqual(S.players[0].wins, 1);
  assert.ok(G.playOn(S).ok);
  assert.strictEqual(S.phase, "play");
  assert.strictEqual(S.cur, 1, "A is home and skipped");
  assert.ok(!G.canPlayOn(S));
  // B brings the last piece home: place 2, C is left with place 3, no second win for A
  S.players[1].pieces = [HOME + 3, HOME + 2, HOME + 1, HOME - 1];
  S.need = "move"; S.dice = 1; S.cur = 1;
  assert.ok(G.act(S, 1, { t: "move", k: 3 }).ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.places, [0, 1, 2]);
  assert.ok(S.last.played && S.last.over);
  assert.strictEqual(S.players[0].wins, 1);
  assert.strictEqual(S.players[1].wins, 0);
});

test("play on: not for 'all places', teams or a hostile client", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 2, {}, 1);
  assert.ok(!G.act(S, 0, { t: "playon" }).ok);
  assert.ok(!G.canPlayOn(S));
  const T = G.newGame([{ name: "A" }, { name: "B" }], 1, {}, 1);
  assert.ok(!G.canPlayOn(T));
});

test("every round has its own rid, also a second game with the same result (statistics count both)", () => {
  const over = () => { const S = G.newGame([{ name: "A" }, { name: "B" }], 1, {}); G.act(S, 1, { t: "giveup" }); return S; };
  const S = over(), first = G.view(S, 0), key = (v) => `${v.rid}:${v.round}:${v.last.winners}`;
  assert.ok(Number.isInteger(first.rid) && first.last.over, "game over with a rid");
  const rounds = [key(first)];
  for (let i = 0; i < 2; i++) { assert.ok(G.act(S, 0, { t: "next" }).ok); G.act(S, 1, { t: "giveup" }); rounds.push(key(G.view(S, 0))); }
  assert.strictEqual(new Set(rounds).size, 3, "a rematch: " + rounds);
  const ids = new Set(Array.from({ length: 30 }, () => G.view(over(), 0).rid));
  assert.ok(ids.size > 25, "new games: random start");
  delete S.uid; // a game saved before there was a rid
  assert.doesNotThrow(() => G.view(S, 0));
  assert.ok(G.act(S, 0, { t: "next" }).ok && Number.isInteger(G.view(S, 0).rid));
});

test("a roll without a possible move still shows its number: lastRoll is in the view", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }], 1, {});
  S.rig = [3];
  const pi = S.cur, r = G.act(S, pi, { t: "roll" });
  assert.ok(r.events.some((e) => e.t === "pass") && S.cur !== pi);
  const v = G.view(S, 0);
  assert.strictEqual(v.dice, 0);
  assert.deepStrictEqual({ pi: v.lastRoll.pi, d: v.lastRoll.d }, { pi, d: 3 });
});

test("whoever is home cannot give up any more, except in a team; a skip is an event", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 2, {});
  S.players[0].done = true; S.players[0].place = 1; S.players[0].pieces = [40, 41, 42, 43]; S.places = [0]; S.cur = 1;
  const before = JSON.stringify(S);
  assert.match(G.act(S, 0, { t: "giveup" }).error, /schon fertig: Platz 1/);
  assert.strictEqual(JSON.stringify(S), before);
  assert.deepStrictEqual(G.act(S, 0, { t: "skip" }).events, [{ t: "skip", pi: 1 }]);
  const T = G.newGame([0, 1, 2, 3].map((i) => ({ name: "P" + i })), 1, { teams: true });
  T.players[0].done = true;
  assert.ok(G.act(T, 0, { t: "giveup" }).ok && T.phase === "roundEnd");
});

// The same shuffles and throws every time, so these games come out the same on every run.
function seeded(fn) {
  const real = Math.random; let s = 20261224;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = real; }
}
// one seat plays level x, all others level y: the share of games that seat wins
const duel = (n, games, x, y, rules) => seeded(() => {
  let won = 0;
  for (let g = 0; g < games; g++) {
    const S = G.newGame(names(n).map((p) => ({ ...p, bot: true })), 1, rules, 2), seat = g % n;
    for (let k = 0; k < 50000 && S.phase === "play"; k++) { S.level = S.cur === seat ? x : y; G.act(S, S.cur, G.botMove(S, S.cur)); }
    if (S.last.winners.includes(seat)) won++;
  }
  return won / games;
});

test("the levels are in order: Profi beats Normal beats Leicht, for two and for four", () => {
  const p2 = duel(2, 800, 3, 2, null), p4 = duel(4, 600, 3, 2, null), e2 = duel(2, 300, 2, 1, null);
  assert.ok(p2 > 0.53, `profi against normal: ${p2}`);
  assert.ok(p4 > 0.265, `profi against three normal: ${p4}`);
  assert.ok(e2 > 0.57, `normal against easy: ${e2}`);
});

test("the profi keeps out of reach and hits the piece that has come furthest", () => {
  const S = game(2);
  // the opponent (start field 20) stands on field 9; my piece could stop right in front of it or go on with the other one
  setup(S, [[8, 30, -1, 43], [29, -1, -1, -1]]);
  S.level = 3; S.need = "move"; S.dice = 2;
  assert.deepStrictEqual(G.botMove(S, 0), { t: "move", k: 1 });
  const T = game(2);
  setup(T, [[2, 22, -1, 43], [25, 5, -1, -1]]); // field 5 (25 steps gone) or field 25 (5 steps gone)
  T.level = 3; T.need = "move"; T.dice = 3;
  assert.deepStrictEqual(G.botMove(T, 0), { t: "move", k: 0 });
});
