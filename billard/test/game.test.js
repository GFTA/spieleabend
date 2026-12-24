"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");
const P = require("../public/physics.js");

const R = P.R;
const game = (n = 2, kind = 8, goal = 1) => Game.newGame(["Anna", "Ben", "Cleo", "Dirk"].slice(0, n).map((name) => ({ name })), goal, kind, 1, 2);
// a table with only these balls: { n: [x, y] }, `cur` to shoot, the break is over
function scene(S, balls, cur = 0) {
  S.balls = S.balls.map((_, n) => (balls[n] ? balls[n].slice() : null));
  S.brk = false; S.hand = null; S.cur = cur;
  return S;
}
const shoot = (S, dx, dy, p, more) => { const pi = S.cur, res = Game.act(S, pi, Object.assign({ t: "shot", dx, dy, p, sx: 0, sy: 0 }, more)); assert.ok(res.ok, res.error); return res.events; };
const NEAR_POCKET = [1, 0.12], BELOW = [1, 0.4]; // a ball in front of the upper side pocket and the white straight below it

// ---------- physics ----------
test("a shot is the same film everywhere: the same start gives the same end, bit by bit", () => {
  const S = game(), shot = { dx: 1, dy: 0, p: 1, sx: 0.3, sy: -0.4 };
  const a = P.run(S.balls, shot), b = P.run(JSON.parse(JSON.stringify(S.balls)), JSON.parse(JSON.stringify(shot)));
  assert.deepStrictEqual(a, b);
  const sim = P.create(S.balls, shot); while (sim.moving) P.step(sim); // the browser steps through it
  assert.deepStrictEqual(P.positions(sim), a.balls);
  const src = require("fs").readFileSync(require.resolve("../public/physics.js"), "utf8").split("function create")[1].split("function free")[0];
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /Math\.(sin|cos|tan|atan2?|pow|exp|log|hypot|cbrt|random)|\*\*/, "only exact maths while balls roll");
});

test("straight shots stay straight, a full hit hands the speed over", () => {
  const S = P.create([[0.5, 0.5], [0.8, 0.5]], { dx: 1, dy: 0, p: 0.3, sx: 0, sy: 0 });
  while (S.moving && !S.ev.length) P.step(S);
  assert.strictEqual(S.ev[0].k, "hit");
  assert.ok(S.vx[1] > 0.9 * (S.vx[0] + S.vx[1]), "nearly all of it");
  assert.strictEqual(S.vy[1], 0);
});

test("follow runs after, draw comes back", () => {
  const end = (sy) => P.run([[0.6, 0.3], [0.9, 0.3]], { dx: 1, dy: 0, p: 0.25, sx: 0, sy }).balls[0][0];
  const contact = 0.9 - 2 * R;
  assert.ok(end(-1) < contact - 0.03, "draw " + end(-1));
  assert.ok(end(1) > contact + 0.1, "follow " + end(1));
  assert.ok(end(-1) < end(0) && end(0) < end(1), "and nothing in between is mixed up");
});

test("side spin turns the white away at the cushion, to the side it was hit on", () => {
  const end = (sx) => P.run([[1.5, 0.6]], { dx: 0, dy: -1, p: 0.25, sx, sy: 0 }).balls[0][0];
  assert.ok(Math.abs(end(0) - 1.5) < 1e-6);
  assert.ok(end(0.8) > 1.53, "right " + end(0.8));
  assert.ok(end(-0.8) < 1.47, "left " + end(-0.8));
});

test("energy never grows, balls stay on the table or fall, none overlap, every shot ends", () => {
  for (let k = 0; k < 60; k++) {
    const S = game(2, k % 2 ? 9 : 8), a = k * 0.7, sim = P.create(S.balls, { dx: Math.cos(a / 40), dy: Math.sin(a / 40), p: 0.4 + (k % 7) / 10, sx: Math.sin(k), sy: 0 });
    const energy = () => sim.vx.reduce((e, v, i) => e + v * v + sim.vy[i] * sim.vy[i] + 0.4 * (sim.rx[i] * sim.rx[i] + sim.ry[i] * sim.ry[i] + sim.s[i] * sim.s[i]), 0);
    let e = energy();
    while (sim.moving) { P.step(sim); const n = energy(); assert.ok(n <= e + 1e-6, `energy ${e} -> ${n}`); e = n; }
    assert.ok(sim.t < 20, "too long: " + sim.t);
    const b = P.positions(sim);
    b.forEach((p, i) => {
      if (!p) return;
      assert.ok(p[0] > -0.03 && p[0] < P.W + 0.03 && p[1] > -0.03 && p[1] < P.H + 0.03, "outside " + p);
      for (let j = 0; j < i; j++) if (b[j]) assert.ok(Math.hypot(p[0] - b[j][0], p[1] - b[j][1]) > 2 * R - 1e-3, "overlap");
    });
  }
});

test("the aiming line tells the truth", () => {
  const balls = [[0.5, 0.5], [1.1, 0.53]], h = P.aim(balls, 0.5, 0.5, 1, 0), S = P.create(balls, { dx: 1, dy: 0, p: 0.4, sx: 0, sy: 0 });
  assert.strictEqual(h.hit, 1);
  while (!S.ev.length) P.step(S);
  const v = Math.hypot(S.vx[1], S.vy[1]);
  assert.ok(Math.abs(S.vx[1] / v - h.ox) < 0.01 && Math.abs(S.vy[1] / v - h.oy) < 0.01);
  assert.strictEqual(P.aim(balls, 0.5, 0.5, -1, 0).hit, 0);
});

// ---------- rules ----------
test("a new game racks up correctly", () => {
  for (let k = 0; k < 30; k++) {
    const S = game();
    assert.strictEqual(S.balls.filter(Boolean).length, 16);
    const [ex, ey] = S.balls[8];
    assert.ok(Math.abs(ex - P.FOOT - 2 * 0.052) < 0.005 && Math.abs(ey - 0.5) < 0.005, "the 8 in the middle");
    const back = S.balls.map((b, n) => [b, n]).filter(([b, n]) => n && b[0] > P.FOOT + 0.2).sort((a, b) => a[0][1] - b[0][1]).map((x) => x[1]);
    assert.strictEqual(back.length, 5);
    assert.notStrictEqual(Game.groupOf(back[0]), Game.groupOf(back[4]), "one of each in the back corners");
    const N = game(2, 9);
    assert.strictEqual(N.balls.filter(Boolean).length, 10);
    assert.ok(N.balls[1][0] < N.balls[9][0]);
    assert.strictEqual(S.hand, "break");
  }
});

test("settings are normalised", () => {
  assert.strictEqual(Game.normGoal(9), 1); assert.strictEqual(Game.normGoal(5), 5);
  assert.strictEqual(Game.normKind("9"), 9); assert.strictEqual(Game.normKind("constructor"), 8);
  assert.strictEqual(Game.normAid(0), 0); assert.strictEqual(Game.normAid("__proto__"), 1);
  assert.strictEqual(Game.normLevel(0), 0); assert.strictEqual(Game.normLevel(null), 2);
});

test("only the player on turn may shoot, and on the break the white stays behind the line", () => {
  const S = game(), shot = { t: "shot", dx: 1, dy: 0, p: 0.5, sx: 0, sy: 0 };
  assert.strictEqual(Game.act(S, 1 - S.cur, shot).ok, false);
  assert.strictEqual(Game.act(S, S.cur, Object.assign({}, shot, { x: 0.8, y: 0.5 })).ok, false);
  assert.strictEqual(Game.act(S, S.cur, Object.assign({}, shot, { x: 0.3, y: 0.3 })).ok, true);
});

test("the first ball after the break decides who plays which, and the shooter stays on", () => {
  const S = scene(game(), { 0: BELOW, 11: NEAR_POCKET, 3: [0.3, 0.8], 8: [1.6, 0.6] });
  const ev = shoot(S, 0, -1, 0.3, { sy: -0.4 });
  assert.deepStrictEqual(ev[0].pots, [11]);
  assert.deepStrictEqual(S.groups, ["h", "v"]);
  assert.strictEqual(ev[1].t, "group");
  assert.strictEqual(S.cur, 0);
  assert.strictEqual(S.hand, null);
});

test("fouls: wrong ball first, nothing hit, white potted -> the other one gets the white in hand", () => {
  let S = scene(game(), { 0: BELOW, 11: NEAR_POCKET, 3: [0.3, 0.8], 8: [1.6, 0.6] });
  S.groups = ["v", "h"];
  let ev = shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.match(ev[0].foul, /Zuerst die 11/);
  assert.strictEqual(S.cur, 1); assert.strictEqual(S.hand, "any");
  assert.ok(Game.act(S, 1, { t: "shot", dx: -1, dy: 0, p: 0.2, sx: 0, sy: 0, x: 1.8, y: 0.9 }).ok, "anywhere on the table");

  S = scene(game(), { 0: [0.5, 0.5], 3: [0.3, 0.8], 8: [1.6, 0.6] });
  assert.match(shoot(S, 0, -1, 0.1)[0].foul, /Keine Kugel/);

  S = scene(game(), { 0: BELOW, 3: [0.3, 0.8], 8: [1.6, 0.6] });
  ev = shoot(S, 0, -1, 0.4);
  assert.match(ev[0].foul, /Weiße/);
  assert.ok(S.balls[0], "the white is back on the table");
});

test("a ball must fall or something must reach a cushion", () => {
  const S = scene(game(), { 0: [0.8, 0.5], 3: [1, 0.5], 8: [1.6, 0.6] });
  assert.match(shoot(S, 1, 0, 0.02)[0].foul, /Keine/);
});

test("8-Ball: the 8 wins at the end, loses too early and with a foul", () => {
  let S = scene(game(), { 0: BELOW, 8: NEAR_POCKET, 11: [0.3, 0.8] });
  S.groups = ["v", "h"];
  shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(S.last.winners, [0]); assert.strictEqual(S.last.why, "eight"); assert.strictEqual(S.last.over, true);

  S = scene(game(), { 0: BELOW, 8: NEAR_POCKET, 2: [0.3, 0.8] });
  S.groups = ["v", "h"];
  shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.deepStrictEqual(S.last.winners, [1]); assert.strictEqual(S.last.why, "early");

  S = game(); S.groups = ["v", "h"]; scene(S, { 0: BELOW, 8: NEAR_POCKET, 11: [0.3, 0.8] });
  assert.ok(Game.judge(S, 0, { first: 8, rail: false, pots: [{ n: 8 }, { n: 0 }] }).lose, "the white falls with it");
  S.brk = true;
  assert.strictEqual(Game.judge(S, 0, { first: 1, rail: true, pots: [{ n: 8 }] }).spot, 8, "on the break it comes back");
});

test("9-Ball: lowest ball first, the 9 wins at any time, with a foul it comes back", () => {
  let S = scene(game(2, 9), { 0: BELOW, 9: NEAR_POCKET, 2: [0.3, 0.8] });
  const ev = shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.match(ev[0].foul, /die 2/); assert.strictEqual(ev[0].spot, 9);
  assert.ok(S.balls[9]); assert.strictEqual(S.cur, 1);
  S = scene(game(2, 9), { 0: BELOW, 9: NEAR_POCKET });
  shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.deepStrictEqual(S.last.winners, [0]); assert.strictEqual(S.last.why, "nine");
  S = scene(game(2, 9), { 0: [0.3, 0.3], 2: [0.6, 0.6], 9: NEAR_POCKET });
  assert.ok(Game.judge(S, 0, { first: 2, rail: true, pots: [{ n: 9 }] }).win, "by a combination");
});

test("four players: two teams take turns, partners alternate, both win", () => {
  const S = game(4), first = S.cur, order = [first];
  for (let k = 0; k < 4; k++) { scene(S, { 0: [0.5, 0.5], 3: [0.3, 0.8], 8: [1.6, 0.6] }, S.cur); shoot(S, 0, -1, 0.05); order.push(S.cur); }
  assert.strictEqual(new Set(order.slice(0, 4)).size, 4, "everybody shoots: " + order);
  for (let k = 1; k < order.length; k++) assert.notStrictEqual(order[k] % 2, order[k - 1] % 2, "teams alternate");
  assert.strictEqual(order[4], order[0]);
  S.groups = ["v", "h"]; scene(S, { 0: BELOW, 8: NEAR_POCKET }, 2);
  shoot(S, 0, -1, 0.3, { sy: -0.5 });
  assert.deepStrictEqual(S.last.winners, [0, 2]);
});

test("giving up: a partner plays on alone, the last side wins", () => {
  const S = game(4);
  Game.act(S, 0, { t: "giveup" });
  assert.strictEqual(S.phase, "play"); assert.notStrictEqual(S.cur, 0);
  assert.strictEqual(Game.act(S, 0, { t: "giveup" }).ok, false);
  Game.act(S, 2, { t: "giveup" });
  assert.strictEqual(S.phase, "roundEnd"); assert.deepStrictEqual(S.last.winners, [1, 3]);
  const N = game(3, 9);
  Game.act(N, 1, { t: "giveup" }); assert.strictEqual(N.phase, "play");
  Game.act(N, 0, { t: "giveup" }); assert.deepStrictEqual(N.last.winners, [2]);
});

test("rounds: the start alternates, wins add up to the goal, every round has its own number", () => {
  const S = game(2, 8, 2), rids = new Set(), starters = [];
  for (let k = 0; k < 4; k++) {
    const v = Game.view(S, 0);
    assert.ok(Number.isInteger(v.rid) && !rids.has(v.rid)); rids.add(v.rid);
    assert.ok(Array.isArray(v.log));
    starters.push(S.cur);
    Game.act(S, 1, { t: "giveup" });
    assert.strictEqual(S.last.over, k % 2 === 1);
    assert.ok(Game.act(S, 0, { t: "next" }).ok);
  }
  assert.notStrictEqual(starters[0], starters[1]);
});

// ---------- computer ----------
test("the computer always makes a legal shot and finishes the round, in every variant", () => {
  for (const kind of [8, 9]) for (const level of [0, 1, 2, 3]) for (const n of [2, 3, 4]) {
    const S = Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "R" + i, bot: true })), 1, kind, 1, level);
    let guard = 0;
    while (S.phase === "play" && guard++ < 500) {
      const plan = Game.botPlan(S);
      assert.strictEqual(plan.pi, S.cur);
      const res = Game.act(S, S.cur, Game.botMove(S, S.cur));
      assert.ok(res.ok, res.error);
      assert.notStrictEqual(Game.botPlan(S) && Game.botPlan(S).key, plan.key);
    }
    assert.strictEqual(S.phase, "roundEnd", `kind ${kind} level ${level} players ${n}`);
  }
});

test("the stronger computer pots more", () => {
  const rate = (level) => { let pots = 0, shots = 0; for (let k = 0; k < 12; k++) { const S = Game.newGame([{ name: "A", bot: true }, { name: "B", bot: true }], 1, 8, 1, level); let g = 0; while (S.phase === "play" && g++ < 500) { const e = Game.act(S, S.cur, Game.botMove(S, S.cur)).events[0]; shots++; if (e.pots.some((x) => x) && !e.foul) pots++; } } return pots / shots; };
  const weak = rate(1), strong = rate(3);
  assert.ok(strong > weak + 0.1, `${weak} ${strong}`);
});

test("the computer waits until the balls lie still", () => {
  const S = Game.newGame([{ name: "R1", bot: true }, { name: "R2", bot: true }], 1, 8, 1, 2);
  const e = Game.act(S, S.cur, Game.botMove(S, S.cur)).events[0];
  assert.ok(Game.botPlan(S).delay >= e.ms, "waits at least as long as the film");
  assert.ok(Game.botPlan(S).delay < 30000);
});

test("the engine is fast: a stroke and a computer move stay far below a noticeable time", () => {
  const S = Game.newGame([{ name: "R1", bot: true }, { name: "R2", bot: true }], 5, 8, 1, 3);
  let n = 0; const t0 = Date.now();
  while (n < 150) { if (S.phase !== "play") Game.act(S, 0, { t: "next" }); Game.act(S, S.cur, Game.botMove(S, S.cur)); n++; }
  const each = (Date.now() - t0) / n;
  assert.ok(each < 60, `${each} ms per move`);
});

// ---------- what comes from outside ----------
test("hostile messages are rejected and leave the state untouched", () => {
  const S = game(), good = { t: "shot", dx: 1, dy: 0, p: 0.5, sx: 0, sy: 0 };
  const hostile = [null, undefined, 5, "shot", [], {}, { t: null }, { t: "constructor" }, { t: "__proto__" }, { t: "toString" }, { t: "shot" }];
  for (const k of ["dx", "dy", "p", "sx", "sy", "x", "y"]) for (const v of [NaN, Infinity, -Infinity, "1", null, [], {}, true, 1e9, -5, "constructor"]) hostile.push(Object.assign({}, good, { [k]: v }));
  hostile.push(Object.assign({}, good, { dx: 0, dy: 0 }), Object.assign({}, good, { sx: 1, sy: 1 }), Object.assign({}, good, { x: 0.3 }), Object.assign({}, good, { x: P.FOOT, y: 0.5 }));
  for (let pi = -1; pi <= 2; pi++) for (const a of hostile) {
    const before = JSON.stringify(S);
    let res;
    assert.doesNotThrow(() => { res = Game.act(S, pi, a); });
    assert.strictEqual(res.ok, false, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(S), before);
  }
  for (const v of [null, {}, [], "constructor", [1, 0, 0.5, 0, 0, 1], [1, 0, 0.5, 0, 0, 1, NaN], [1, 0, 0.5, 0, 0, "1", 0.5], { length: 7 }]) assert.strictEqual(Game.checkAim(S, S.cur, v), null);
  assert.ok(Game.checkAim(S, S.cur, [1, 0, 0.5, 0, 0, 1, 0.5]));
  assert.strictEqual(Game.checkAim(S, 1 - S.cur, [1, 0, 0.5, 0, 0, 1, 0.5]), null);
});

test("view marks who is me, is plain data and small", () => {
  const S = game();
  assert.strictEqual(Game.view(S, 1).me, 1); assert.strictEqual(Game.view(S, -1).me, -1);
  const v = Game.view(S, 0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v)), v);
  assert.ok(JSON.stringify(v).length < 2500);
});
