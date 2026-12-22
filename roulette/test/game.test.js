"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

const mk = (n = 2, bots = false, o = {}) => G.newGame(Array.from({ length: n }, (_, i) => ({ name: "P" + i, bot: bots && i > 0 })), Object.assign({ spins: 5, bank: 1000, time: 30 }, o));
const run = (S) => { S.until = 1; return G.tick(S); };
const spinTo = (S, n) => { // close the betting, force the number, pay
  if (S.phase === "bet") run(S);
  S.result = n;
  return run(S);
};

test("the table has every field once and each pays 36 / numbers - 1", () => {
  const count = (re) => [...G.BETS.keys()].filter((k) => re.test(k)).length;
  assert.strictEqual(count(/^n\d+$/), 37);
  assert.strictEqual(count(/^s\d+-\d+$/), 60); // 24 across a row, 33 between columns, 3 with the zero
  assert.strictEqual(count(/^c[1-9]\d*$/), 22);
  assert.strictEqual(count(/^t\d+$/), 12);
  assert.strictEqual(count(/^l\d+$/), 11);
  assert.strictEqual(G.paysOf("n7"), 35);
  assert.strictEqual(G.paysOf("s1-2"), 17);
  assert.strictEqual(G.paysOf("t1"), 11);
  assert.strictEqual(G.paysOf("c1"), 8);
  assert.strictEqual(G.paysOf("z4"), 8);
  assert.strictEqual(G.paysOf("l1"), 5);
  assert.strictEqual(G.paysOf("d2"), 2);
  assert.strictEqual(G.paysOf("col3"), 2);
  assert.strictEqual(G.paysOf("red"), 1);
  assert.deepStrictEqual(G.BETS.get("col3").slice(0, 3), [3, 6, 9]);
  assert.strictEqual(G.BETS.get("red").length, 18);
  assert.strictEqual(new Set(G.WHEEL).size, 37);
});

test("bets take chips, can be undone, cleared, doubled and repeated", () => {
  const S = mk();
  const P = S.players[0], go = (a) => G.act(S, 0, a);
  assert.ok(!go({ t: "rebet" }).ok, "nothing to repeat yet");
  assert.ok(!go({ t: "double" }).ok, "nothing to double yet");
  assert.ok(go({ t: "bet", key: "red", amt: 100 }).ok);
  assert.ok(go({ t: "bet", key: "n17", amt: 5 }).ok);
  assert.strictEqual(P.chips, 895);
  assert.ok(go({ t: "undo" }).ok);
  assert.deepStrictEqual(P.bets, { red: 100 });
  assert.ok(go({ t: "double" }).ok);
  assert.deepStrictEqual(P.bets, { red: 200 });
  assert.strictEqual(P.chips, 800);
  assert.ok(go({ t: "undo" }).ok);
  assert.deepStrictEqual(P.bets, { red: 100 });
  spinTo(S, 1); run(S); // red wins, next round opens
  assert.strictEqual(S.phase, "bet");
  assert.strictEqual(P.chips, 1100);
  assert.ok(go({ t: "rebet" }).ok);
  assert.deepStrictEqual(P.bets, { red: 100 });
  assert.ok(go({ t: "clear" }).ok);
  assert.strictEqual(P.chips, 1100);
});

test("payouts and the streak: only a round with a net win counts, sitting out changes nothing", () => {
  const S = mk();
  const P = S.players[0];
  G.act(S, 0, { t: "bet", key: "n17", amt: 10 });
  spinTo(S, 17);
  assert.strictEqual(P.chips, 1000 - 10 + 360);
  assert.strictEqual(P.streak, 1);
  assert.strictEqual(P.result.plein, true);
  run(S);
  spinTo(S, 3); run(S); // no bet
  assert.strictEqual(P.streak, 1);
  G.act(S, 0, { t: "bet", key: "red", amt: 10 });
  G.act(S, 0, { t: "bet", key: "black", amt: 10 });
  spinTo(S, 3); // one side pays the other: no net win
  assert.strictEqual(P.streak, 0);
  assert.strictEqual(P.best, 1);
  run(S);
  G.act(S, 0, { t: "bet", key: "even", amt: 10 });
  const before = P.chips;
  spinTo(S, 0); // the zero takes the outside bets
  assert.strictEqual(P.chips, before);
});

test("everybody ready spins early, the number stays secret while betting, the last spin ends the game", () => {
  const S = mk(2);
  assert.strictEqual(G.view(S, 0).result, null);
  G.act(S, 0, { t: "ready" });
  assert.strictEqual(S.phase, "bet");
  const r = G.act(S, 1, { t: "ready" });
  assert.strictEqual(S.phase, "spin");
  assert.ok(r.events.some((e) => e.t === "spin"));
  assert.ok(!G.act(S, 0, { t: "bet", key: "red", amt: 5 }).ok);
  let guard = 0;
  while (S.phase !== "roundEnd" && guard++ < 40) run(S);
  assert.strictEqual(S.round, 5);
  assert.strictEqual(S.last.over, true);
  assert.deepStrictEqual(S.last.winners, [0, 1]);
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(S.round, 1);
  assert.strictEqual(S.players[0].chips, 1000);
});

test("hostile input never changes the table", () => {
  const S = mk();
  const before = JSON.stringify(S.players);
  for (const a of [null, {}, { t: "bet" }, { t: "bet", key: "constructor", amt: 5 }, { t: "bet", key: "__proto__", amt: 5 }, { t: "bet", key: "red", amt: -5 },
    { t: "bet", key: "red", amt: "5" }, { t: "bet", key: "red", amt: 1e9 }, { t: "skip" }, { t: "skip", pi: 99 }, { t: "next" }, { t: "payme" }]) assert.strictEqual(G.act(S, 0, a).ok, false, JSON.stringify(a));
  assert.strictEqual(G.act(S, 7, { t: "ready" }).ok, false);
  assert.strictEqual(JSON.stringify(S.players), before);
});

test("computers bet with chips they have, then say ready, at a human pace", () => {
  for (let game = 0; game < 60; game++) {
    const S = mk(4, true, { bank: 500 });
    G.act(S, 0, { t: "ready" });
    let guard = 0;
    while (S.phase === "bet" && guard++ < 100) {
      const p = G.botPlan(S);
      const open = S.players.filter((q) => q.bot && !q.ready).length; // the pauses are shared: each one bets at a human pace
      assert.ok(p && p.delay * open >= 440 && p.delay * open <= 2800, `${p && p.delay} ms, ${open} computers`);
      const a = G.botMove(S, p.pi);
      assert.ok(G.act(S, p.pi, a).ok, JSON.stringify(a));
    }
    assert.strictEqual(S.phase, "spin");
    assert.ok(S.players.every((p) => p.chips >= 0));
  }
});

test("timing: a full table of computers is handled in no time", () => {
  const t = process.hrtime.bigint();
  for (let game = 0; game < 200; game++) {
    const S = mk(8, true);
    for (let i = 0, p; (p = G.botPlan(S)) && i < 80; i++) G.act(S, p.pi, G.botMove(S, p.pi));
    spinTo(S, 7);
  }
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 2000);
});

test("two games that end the same have a different id (rid), a rematch counts on, old saves without one go on", () => {
  const ids = new Set(Array.from({ length: 20 }, () => G.view(mk(2), 0).rid));
  assert.ok(ids.size >= 19 && [...ids].every(Number.isInteger), [...ids].join());
  const S = mk(2), before = S.uid;
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.strictEqual(G.view(S, 0).rid, before + 1);
  delete S.uid;
  assert.doesNotThrow(() => G.view(S, 0));
  S.phase = "roundEnd"; S.last = { winners: [0], over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(G.view(S, 0).rid));
});

test("a full table of computers bets at the same time and is done well inside the shortest clock", () => {
  for (let game = 0; game < 200; game++) {
    const S = mk(8, true, { time: 20 }), first = [];
    let t = 0;
    for (let p; (p = G.botPlan(S));) { t += p.delay; if (first.length < 7) first.push(p.pi); assert.ok(G.act(S, p.pi, G.botMove(S, p.pi)).ok); }
    assert.ok(t < 12000, `${t} ms`);
    assert.strictEqual(new Set(first).size, 7, "everybody lays a chip before anybody lays the second");
    assert.ok(S.players.slice(1).every((p) => G.staked(p) > 0 && p.ready));
  }
});

test("alone at the table only more chips than at the start are a win", () => {
  const end = (chips) => { const S = mk(1); S.round = S.spins; S.phase = "pay"; S.players[0].chips = chips; run(S); assert.strictEqual(S.phase, "roundEnd"); return S; };
  assert.deepStrictEqual(end(1005).last.winners, [0]);
  for (const chips of [1000, 995, 0]) { const S = end(chips); assert.deepStrictEqual(S.last.winners, []); assert.strictEqual(S.players[0].wins, 0); assert.match(S.log.at(-1), /Die Bank gewinnt/); }
  const T = mk(2); T.round = T.spins; T.phase = "pay"; T.players[0].chips = 400; T.players[1].chips = 300; run(T);
  assert.deepStrictEqual(T.last.winners, [0], "with others at the table the most chips win");
});
