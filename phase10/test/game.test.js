"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

let nextId = 1000;
const C = (c, v) => ({ id: nextId++, c, v: v || 0 });
const W = () => C("w"), SK = () => C("s");
const two = [{ name: "Anna" }, { name: "Ben" }];

test("deck: 108 cards, 96 numbers, 8 jokers, 4 skips", () => {
  const d = G.buildDeck();
  assert.strictEqual(d.length, 108);
  assert.strictEqual(d.filter(G.isWild).length, 8);
  assert.strictEqual(d.filter(G.isSkip).length, 4);
  assert.strictEqual(new Set(d.map((c) => c.id)).size, 108);
  assert.deepStrictEqual([G.points(C("r", 3)), G.points(C("b", 11)), G.points(SK()), G.points(W())], [5, 10, 15, 25]);
  assert.strictEqual(G.phaseName(1), "2 Drillinge");
  assert.strictEqual(G.phaseName(2), "Drilling + 4er-Folge");
  assert.strictEqual(G.phaseName(8), "7 einer Farbe");
});

test("groups: sets, runs and colours with jokers", () => {
  const set = { k: "set", n: 3 }, run = { k: "run", n: 4 }, col = { k: "color", n: 7 };
  assert.ok(G.makeGroup([C("r", 5), C("b", 5), W()], set));
  assert.ok(!G.makeGroup([C("r", 5), C("b", 6), W()], set));
  assert.ok(!G.makeGroup([W(), W(), W()], set), "needs one real card");
  assert.ok(!G.makeGroup([C("r", 5), C("b", 5)], set), "too few");
  assert.ok(!G.makeGroup([C("r", 5), C("b", 5), SK()], set), "skips never count");
  const r = G.makeGroup([C("r", 7), W(), C("g", 5), C("y", 4)], run);
  assert.ok(r);
  assert.deepStrictEqual([r.start, r.len], [4, 4]);
  assert.deepStrictEqual(r.cards.map((c) => c.v || "W"), [4, 5, "W", 7]);
  assert.ok(!G.makeGroup([C("r", 3), C("b", 3), C("g", 4), C("y", 5)], run), "no doubles in a run");
  assert.ok(!G.makeGroup([C("r", 1), C("b", 2), C("g", 3), C("y", 9)], run), "gap too big");
  const top = G.makeGroup([C("r", 11), C("b", 12), W(), W()], run);
  assert.deepStrictEqual([top.start, top.len], [9, 4], "jokers go below when there is no room above");
  assert.ok(G.makeGroup([C("g", 1), C("g", 9), C("g", 4), W(), C("g", 12), C("g", 2), C("g", 7)], col));
  assert.ok(!G.makeGroup([C("g", 1), C("r", 9), C("g", 4), W(), C("g", 12), C("g", 2), C("g", 7)], col));
});

test("hitting: sets take the same number, runs grow at both ends, colours the same colour", () => {
  const set = G.makeGroup([C("r", 5), C("b", 5), C("g", 5)], { k: "set", n: 3 });
  assert.ok(G.fitOnto(set, C("y", 5)) && G.fitOnto(set, W()) && !G.fitOnto(set, C("y", 6)) && !G.fitOnto(set, SK()));
  const run = G.makeGroup([C("r", 5), C("b", 6), C("g", 7), C("y", 8)], { k: "run", n: 4 });
  assert.strictEqual(G.fitOnto(run, C("r", 9)).len, 5);
  assert.strictEqual(G.fitOnto(run, C("r", 4)).start, 4);
  assert.ok(!G.fitOnto(run, C("r", 10)));
  const full = G.makeGroup([C("r", 9), C("b", 10), C("g", 11), C("y", 12)], { k: "run", n: 4 });
  assert.strictEqual(G.fitOnto(full, W()).start, 8, "a joker goes below a run that reaches 12");
  assert.ok(!G.fitOnto(full, C("r", 13)));
});

test("finding a phase and counting what is missing", () => {
  const hand = [C("r", 5), C("b", 5), C("g", 5), C("r", 9), C("y", 9), W(), C("b", 1), C("g", 12), SK(), C("r", 3)];
  const f = G.findPhase(hand, 1);
  assert.ok(f);
  assert.strictEqual(f.length, 2);
  assert.ok(f.every((g) => g.length === 3));
  assert.strictEqual(f[0].filter(G.isWild).length + f[1].filter(G.isWild).length, 1, "real cards first, one joker");
  assert.strictEqual(G.missing(hand, 1), 0);
  assert.ok(G.missing(hand, 4) > 0);
  const run7 = [1, 2, 3, 5, 6, 7].map((v) => C("r", v)).concat([W(), C("b", 11), C("y", 12), SK()]);
  assert.ok(G.findPhase(run7, 4));
  assert.strictEqual(G.missing(run7.filter((c) => !G.isWild(c)), 4), 1);
});

function rigged(p, hand0) {
  const S = G.newGame(two, 10, {}, 2);
  S.cur = 0; S.step = "draw";
  S.players[0].phase = p;
  S.players[0].hand = hand0.slice();
  return S;
}

test("a turn: draw, lay the phase, hit, discard; skip cards can't be picked up", () => {
  const hand = [C("r", 5), C("b", 5), C("g", 5), C("r", 9), C("y", 9), C("b", 9), C("g", 9), C("b", 1), C("g", 12), C("r", 3)];
  const S = rigged(1, hand);
  S.discard.push(SK());
  assert.match(G.act(S, 0, { t: "draw", from: "discard" }).error, /Aussetzen/);
  assert.match(G.act(S, 0, { t: "discard", id: hand[0].id }).error, /Zieh zuerst/);
  assert.ok(G.act(S, 0, { t: "draw", from: "deck" }).ok);
  assert.match(G.act(S, 0, { t: "hit", id: hand[6].id, meld: 0 }).error, /eigene Phase/);
  assert.match(G.act(S, 0, { t: "lay", groups: [[hand[0].id, hand[1].id, hand[3].id], [hand[4].id, hand[5].id, hand[6].id]] }).error, /2 Drillinge/);
  const r = G.act(S, 0, { t: "lay", groups: [[hand[0].id, hand[1].id, hand[2].id], [hand[3].id, hand[4].id, hand[5].id]] });
  assert.ok(r.ok, r.error);
  assert.ok(S.players[0].laid);
  assert.strictEqual(S.melds.length, 2);
  assert.ok(G.act(S, 0, { t: "hit", id: hand[6].id, meld: 1 }).ok);
  assert.strictEqual(S.melds[1].cards.length, 4);
  const before = S.players[0].hand.length;
  assert.ok(G.act(S, 0, { t: "discard", id: hand[9].id }).ok);
  assert.strictEqual(S.players[0].hand.length, before - 1);
  assert.strictEqual(S.cur, 1);
  assert.strictEqual(S.step, "draw");
});

test("laying needs a card left to discard", () => {
  const hand = [C("r", 5), C("b", 5), C("g", 5), C("r", 9), C("y", 9), C("b", 9)];
  const S = rigged(1, hand);
  G.act(S, 0, { t: "draw" });
  const drawn = S.players[0].hand[6];
  S.players[0].hand.pop(); // pretend the hand is just the two sets
  assert.match(G.act(S, 0, { t: "lay", groups: [hand.slice(0, 3).map((c) => c.id), hand.slice(3).map((c) => c.id)] }).error, /abwerfen/);
  assert.ok(drawn);
});

test("going out ends the round: penalties, phases move on, the game ends after the last phase", () => {
  const S = rigged(10, [C("r", 4)]);
  S.players[0].laid = true;
  S.players[1].hand = [W(), SK(), C("b", 11), C("y", 2)];
  G.act(S, 0, { t: "draw" });
  S.players[0].hand = [C("r", 4)];
  const r = G.act(S, 0, { t: "discard", id: S.players[0].hand[0].id });
  assert.ok(r.ok);
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.players[1].score, 25 + 15 + 10 + 5);
  assert.strictEqual(S.players[0].phase, 11);
  assert.strictEqual(S.players[1].phase, 1, "no phase laid, no progress");
  assert.ok(S.last.over);
  assert.deepStrictEqual(S.last.winners, [0]);
  G.act(S, 0, { t: "next" });
  assert.ok(S.players.every((p) => p.phase === 1 && p.score === 0), "rematch starts over");
});

test("house rule outBonus: going out takes 10 penalty points off, never below zero", () => {
  const go = (rules, score) => {
    const S = G.newGame([{ name: "A" }, { name: "B" }], 10, rules, 2);
    S.cur = 0; S.step = "draw";
    S.players[0].score = score; S.players[0].laid = true;
    S.players[1].hand = [C("b", 11)];
    G.act(S, 0, { t: "draw" });
    S.players[0].hand = [C("r", 4)];
    const r = G.act(S, 0, { t: "discard", id: S.players[0].hand[0].id });
    assert.ok(r.ok);
    return S;
  };
  const a = go({ outBonus: true }, 30);
  assert.strictEqual(a.players[0].score, 20);
  assert.strictEqual(a.last.res[0].bonus, 10);
  assert.strictEqual(go({ outBonus: true }, 4).players[0].score, 0);
  assert.strictEqual(go({}, 30).players[0].score, 30);
});

test("view: a tip for the player on turn (the pro's move) and how many cards the phase still needs", () => {
  const S = rigged(1, [C("r", 4), C("b", 4), C("g", 4), C("r", 9), C("b", 9), C("y", 9), C("g", 2), C("y", 11), C("r", 12), C("b", 7)]);
  const v = G.view(S, 0);
  assert.ok(v.tip && v.tip.t === "draw");
  assert.strictEqual(typeof v.need, "number");
  assert.strictEqual(G.view(S, 1).tip, null, "not your turn, no tip");
  assert.strictEqual(v.need, 0, "two sets of three are there");
  S.players[0].hand[5] = C("y", 5);
  assert.strictEqual(G.view(S, 0).need, 1);
  G.act(S, 0, { t: "draw", from: "deck" });
  assert.ok(["lay", "hit", "discard"].includes(G.view(S, 0).tip.t));
});

test("skip: with three or more players you pick who sits out", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 10, { skipChoose: true }, 2);
  S.cur = 0; S.step = "act";
  const sk = SK(); S.players[0].hand.push(sk);
  assert.ok(G.act(S, 0, { t: "discard", id: sk.id, target: 2 }).ok);
  assert.strictEqual(S.cur, 1);
  S.step = "act";
  G.act(S, 1, { t: "discard", id: S.players[1].hand.find((c) => !G.isSkip(c)).id });
  assert.strictEqual(S.cur, 0, "C was skipped");
});

test("swap: a real card takes a joker's place, the joker goes to your hand", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }], 10, {}, 2);
  S.cur = 0; S.step = "act";
  const me = S.players[0];
  const j1 = W(), j2 = W();
  S.melds = [
    Object.assign(G.makeGroup([C("r", 5), C("b", 5), j1], { k: "set", n: 3 }), { owner: 1 }),
    Object.assign(G.makeGroup([C("r", 4), j2, C("r", 6), C("r", 7)], { k: "run", n: 4 }), { owner: 1 }),
    Object.assign(G.makeGroup([C("g", 1), C("g", 2), C("g", 3), C("g", 4), C("g", 6), C("g", 7), W()], { k: "color", n: 7 }), { owner: 1 })
  ];
  const cj = S.melds[2].cards.find(G.isWild);
  const five = C("y", 5), wrong = C("y", 9), red5 = C("r", 5), green = C("g", 11);
  me.hand = [five, wrong, red5, green, C("b", 2)];
  assert.match(G.act(S, 0, { t: "swap", id: five.id, meld: 0 }).error, /eigene Phase/);
  me.laid = true;
  assert.match(G.act(S, 0, { t: "swap", id: wrong.id, meld: 0 }).error, /keinen Joker/);
  assert.ok(!G.act(S, 0, { t: "swap", id: wrong.id, meld: 1 }).ok, "the run joker stands for the 5");
  const n = me.hand.length;
  const r = G.act(S, 0, { t: "swap", id: five.id, meld: 0 });
  assert.ok(r.ok, r.error);
  assert.strictEqual(me.hand.length, n, "one in, one out");
  assert.ok(me.hand.includes(j1) && !me.hand.includes(five));
  assert.ok(S.melds[0].cards.includes(five) && !S.melds[0].cards.includes(j1));
  assert.strictEqual(S.cur, 0, "swapping is not a whole turn");
  assert.deepStrictEqual(r.events.map((e) => e.t), ["swap"]);
  // the run: the joker stands for the 5
  me.hand.push(C("g", 5));
  const g5 = me.hand[me.hand.length - 1];
  assert.ok(G.act(S, 0, { t: "swap", id: g5.id, meld: 1 }).ok);
  assert.deepStrictEqual(S.melds[1].cards.map((c) => c.v), [4, 5, 6, 7]);
  assert.ok(me.hand.includes(j2));
  // colour group: any card of the colour
  assert.ok(G.act(S, 0, { t: "swap", id: green.id, meld: 2 }).ok);
  assert.ok(S.melds[2].cards.includes(green) && me.hand.includes(cj));
  // no joker left to take
  assert.ok(!G.act(S, 0, { t: "swap", id: red5.id, meld: 0 }).ok);
  for (const meld of [-1, 9, "0", null]) assert.ok(!G.act(S, 0, { t: "swap", id: red5.id, meld }).ok);
  assert.ok(!G.act(S, 0, { t: "swap", id: 424242, meld: 0 }).ok);
});

test("computer players play whole games on their own", () => {
  for (const level of [1, 2, 3]) {
    const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }, { name: "C", bot: true }], 5, { skipChoose: true }, level);
    let guard = 0, rounds = 0;
    while (!(S.phase === "roundEnd" && S.last.over) && guard++ < 20000) {
      if (S.phase === "roundEnd") { rounds++; G.act(S, 0, { t: "next" }); continue; }
      const pi = S.cur, a = G.botMove(S, pi);
      const r = G.act(S, pi, a);
      assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`);
    }
    assert.ok(S.last && S.last.over, `level ${level} finished`);
    assert.ok(rounds >= 4, `level ${level}: ${rounds} rounds`);
  }
});

test("views: your own hand only, clock turn played for you", () => {
  const S = G.newGame(two, 10, { clock: true }, 2);
  const v = G.view(S, 0);
  assert.strictEqual(v.hand.length, S.players[0].hand.length);
  assert.strictEqual(G.view(S, -1).hand.length, 0);
  const mine = new Set(S.players[0].hand.map((c) => c.id));
  assert.ok(!G.view(S, 1).hand.some((c) => mine.has(c.id)), "nobody sees another hand");
  assert.ok(!("hand" in G.view(S, 1).players[0]), "only the count");
  const pi = S.cur, n = S.players[pi].hand.length;
  const ev = G.tick(S, S.deadline + 5000);
  assert.strictEqual(ev[0].t, "timeout");
  assert.strictEqual(S.players[pi].hand.length, n, "drew one, threw one");
  // with two players the turn only comes straight back when the other one had to sit out (an Aussetzen thrown for them)
  if (!S.log.slice(-2).some((l) => /aussetzen|setzt aus/.test(l))) assert.notStrictEqual(S.cur, pi);
});

test("hostile input is refused without touching the game", () => {
  const hand = [C("r", 5), C("b", 5), C("g", 5), C("r", 9), C("y", 9), C("b", 9), C("g", 9), C("b", 1), C("g", 12), C("r", 3)];
  const S = rigged(1, hand);
  const snap = () => JSON.stringify(S);
  let before = snap();
  for (const a of [null, undefined, 5, "draw", [], {}, { t: 7 }, { t: "constructor" }, { t: "__proto__" }]) {
    assert.strictEqual(G.act(S, 0, a).ok, false, JSON.stringify(a));
  }
  assert.strictEqual(G.act(S, 1, { t: "draw", from: "deck" }).ok, false, "out of turn");
  for (const pi of [-1, 2, 1.5, NaN, null, undefined, "0", "constructor", "__proto__"]) {
    assert.strictEqual(G.act(S, pi, { t: "draw", from: "deck" }).ok, false, String(pi));
  }
  // the discard pile is empty at the start: nothing to take
  S.discard.length = 0;
  before = snap();
  assert.strictEqual(G.act(S, 0, { t: "draw", from: "discard" }).ok, false);
  assert.strictEqual(snap(), before);

  assert.ok(G.act(S, 0, { t: "draw", from: "deck" }).ok);
  before = snap();
  const [a, b, c, d, e, f] = hand.map((x) => x.id);
  const bad = [undefined, null, "x", 5, {}, [], [[]], [[a, b, c]], [[a, b, c], []], [[a, b, c], 5], [[a, b, c], "def"], [[a, b, c], [d, e]],
    [[a, b, c], [d, e, f, f]], [[a, b, c], [a, e, f]], [[a, b, c], [d, e, "9"]], [[a, b, c], [d, e, [f]]], [[a, b, c], [d, e, null]],
    [[String(a), String(b), String(c)], [d, e, f]], [[a, b, c], [d, e, f], [a]], [[a, b, c], [d, e, 1e9]], [[a, b, c], [d, e, NaN]]];
  for (const groups of bad) assert.strictEqual(G.act(S, 0, { t: "lay", groups }).ok, false, `lay ${JSON.stringify(groups)}`);
  assert.strictEqual(snap(), before);

  for (const id of [undefined, null, "x", String(a), [a], {}, NaN, 1e9, -1, true]) {
    assert.strictEqual(G.act(S, 0, { t: "discard", id }).ok, false, `discard ${String(id)}`);
  }
  assert.strictEqual(G.act(S, 0, { t: "hit", id: a, meld: 0 }).ok, false, "hit before laying");
  assert.strictEqual(snap(), before);

  assert.ok(G.act(S, 0, { t: "lay", groups: [[a, b, c], [d, e, f]] }).ok);
  before = snap();
  for (const meld of [undefined, null, "0", "1", [1], {}, -1, 2, 99, 0.5, NaN, "constructor", true]) {
    assert.strictEqual(G.act(S, 0, { t: "hit", id: hand[6].id, meld }).ok, false, `hit meld ${String(meld)}`);
  }
  for (const id of [undefined, null, String(hand[6].id), [hand[6].id], {}, NaN, 1e9]) {
    assert.strictEqual(G.act(S, 0, { t: "hit", id, meld: 1 }).ok, false, `hit id ${String(id)}`);
  }
  assert.strictEqual(snap(), before);
});

test("skip card targets must be real seats", () => {
  const S = G.newGame([{ name: "A" }, { name: "B" }, { name: "C" }], 10, { skipChoose: true }, 2);
  S.cur = 0; S.step = "act";
  const sk = SK();
  S.players[0].hand = [sk, C("r", 3), C("b", 4)];
  const before = JSON.stringify(S);
  for (const target of [0, 3, -1, 1.5, "1", "2", [1], {}, NaN, true, "constructor"]) {
    assert.strictEqual(G.act(S, 0, { t: "discard", id: sk.id, target }).ok, false, `target ${String(target)}`);
  }
  assert.strictEqual(JSON.stringify(S), before);
  assert.ok(G.act(S, 0, { t: "discard", id: sk.id, target: 2 }).ok);
  assert.ok(S.players[2].skipped);
});

test("computer players think fast: no single move takes long", () => {
  let slowest = 0, moves = 0;
  for (const level of [1, 2, 3]) {
    const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }, { name: "C", bot: true }, { name: "D", bot: true }], 3, { skipChoose: true }, level);
    let guard = 0;
    while (!(S.phase === "roundEnd" && S.last.over) && guard++ < 20000) {
      if (S.phase === "roundEnd") { G.act(S, 0, { t: "next" }); continue; }
      const pi = S.cur, t0 = performance.now();
      const a = G.botMove(S, pi);
      slowest = Math.max(slowest, performance.now() - t0);
      moves++;
      assert.ok(G.act(S, pi, a).ok);
    }
  }
  assert.ok(moves > 100, `${moves} moves`);
  assert.ok(slowest < 300, `slowest move ${slowest.toFixed(0)} ms`);
});

test("events keep hidden information from the others", () => {
  const { redact } = require("../public/game.js"), ev = { t: "draw", pi: 0, from: "deck", id: 7 };
  assert.deepStrictEqual(redact(ev, 0), ev);
  for (const viewer of [1, -1]) assert.deepStrictEqual(redact(ev, viewer), { t: "draw", pi: 0, from: "deck" });
});

test("two games in a row have different result ids, also in a game saved before there were any", () => {
  const S = G.newGame([{ name: "a" }, { name: "b" }], 10, {}, 2), first = G.view(S, 0).rid;
  assert.ok(Number.isInteger(first));
  assert.strictEqual(G.view(S, 1).rid, first, "everybody sees the same id");
  S.phase = "roundEnd"; S.last = { over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.notStrictEqual(G.view(S, 0).rid, first);
  delete S.uid;
  assert.doesNotThrow(() => G.view(S, 0));
  S.phase = "roundEnd"; S.last = { over: true };
  assert.ok(G.act(S, 0, { t: "next" }).ok);
  assert.ok(Number.isInteger(G.view(S, 0).rid));
});

test("a turn played for somebody shows the drawn card too, but only to them", () => {
  const S = G.newGame([{ name: "a" }, { name: "b" }], 10, {}, 2), pi = S.cur;
  const r = G.act(S, (pi + 1) % 2, { t: "skip" });
  assert.deepStrictEqual(r.events.map((e) => e.t), ["draw", "discard"]);
  assert.ok(!("id" in G.redact(r.events[0], (pi + 1) % 2)));
});
