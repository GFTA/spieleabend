"use strict";
const test = require("node:test");
const assert = require("node:assert");
const G = require("../public/game.js");

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: "P" + i }));
const bots = (n) => Array.from({ length: n }, (_, i) => ({ name: "B" + i, bot: true }));
const go = (S, pi, a) => { const r = G.act(S, pi, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); return r.events; };
const jump = (S) => { S.until = 1; return G.tick(S); };
const wi = (w) => G.LIST.findIndex((x) => x.w === w);
// a round with a known word and these imposters, seat 0 begins
function table(n, imps, word, opts = {}) {
  const S = G.newGame(people(n), { time: 0, laps: 1, rounds: 3, imps: imps.length, ...opts });
  S.word = wi(word); S.starter = 0;
  S.decoy = S.mode === 3 ? wi(opts.decoy) : -1;
  S.players.forEach((p, i) => { p.imp = imps.includes(i); });
  return S;
}
const allReady = (S) => S.players.forEach((_, i) => go(S, i, { t: "ready" }));
function toVote(S) {
  allReady(S);
  let k = 0;
  while (S.phase === "hint") go(S, S.cur, { t: "hint", text: "Hinweis" + "abcdefghijklmnopqrst"[k++] });
  assert.strictEqual(S.phase, "talk");
  allReady(S);
  assert.strictEqual(S.phase, "vote");
}

test("the word list: many words, nothing twice, every hint usable", () => {
  assert.ok(G.LIST.length >= 150, String(G.LIST.length));
  assert.strictEqual(new Set(G.LIST.map((x) => G.plain(x.w))).size, G.LIST.length);
  for (const x of G.LIST) {
    assert.ok(x.hints.length >= 5 && new Set(x.hints.map(G.plain)).size === x.hints.length, x.w);
    for (const h of x.hints) { assert.ok(h.length <= G.HINT_MAX, h); assert.ok(!G.plain(h).includes(G.plain(x.w)), `${x.w}: ${h}`); }
  }
  for (const list of G.BY_CAT.values()) assert.ok(list.length >= 10);
});

test("roles: as many imposters as fit the table", () => {
  for (const [n, want, got] of [[3, 3, 1], [4, 2, 1], [5, 2, 2], [7, 3, 2], [8, 3, 3], [10, 1, 1]]) {
    const S = G.newGame(people(n), { imps: want });
    assert.strictEqual(S.players.filter((p) => p.imp).length, got, `${n} players`);
  }
});

test("secrets: an imposter's view never holds the word, a watcher sees no roles", () => {
  for (const mode of [1, 2]) {
    const S = table(5, [1, 3], "Pinguin", { mode });
    const check = () => {
      for (const pi of [-1, 1, 3]) assert.ok(!/Pinguin/i.test(JSON.stringify(G.view(S, pi))), `mode ${mode}, seat ${pi}, ${S.phase}`);
      for (const pi of [-1, 0, 2, 4]) { const t = JSON.stringify(G.view(S, pi)); assert.ok(!/"imp":true/.test(t)); assert.ok(!/"mates":\[\d/.test(t)); }
      assert.strictEqual(G.view(S, 0).card.word, "Pinguin");
    };
    check();
    assert.deepStrictEqual(G.view(S, 1).card, { word: "", imp: true, topic: mode === 1 ? "" : "Tiere", mates: [3] });
    allReady(S); check();
    while (S.phase === "hint") { go(S, S.cur, { t: "said" }); check(); }
    allReady(S); check();
    go(S, 0, { t: "vote", i: 1 });
    assert.ok(!/"vote":/.test(JSON.stringify(G.view(S, 2)))); // who voted is visible, for whom not
    assert.deepStrictEqual([G.view(S, 2).players[0].ready, G.view(S, 2).votes, G.view(S, 0).myVote], [true, null, 1]);
  }
});

test("undercover: a similar word, and nobody is told", () => {
  const S = table(4, [2], "Pinguin", { mode: 3, decoy: "Eisbär" });
  assert.deepStrictEqual(G.view(S, 2).card, { word: "Eisbär", imp: false, topic: "Tiere", mates: [] });
  assert.strictEqual(G.view(S, 0).card.word, "Pinguin");
  for (let i = 0; i < 60; i++) { const T = G.newGame(people(3), { mode: 3 }); assert.ok(T.decoy >= 0 && T.decoy !== T.word && G.LIST[T.decoy].cat === G.LIST[T.word].cat); }
});

test("hints: in turn, not the word itself, nothing twice, or said aloud", () => {
  const S = table(3, [1], "Pinguin", { laps: 2 });
  allReady(S);
  assert.deepStrictEqual([S.phase, S.cur], ["hint", 0]);
  assert.ok(!G.act(S, 1, { t: "hint", text: "Eis" }).ok);
  assert.match(G.act(S, 0, { t: "hint", text: "Pinguine" }).error, /verrät/);
  assert.match(G.act(S, 0, { t: "hint", text: " PING uin" }).error, /verrät/);
  assert.ok(!G.act(S, 0, { t: "hint", text: "!" }).ok);
  assert.ok(!G.act(S, 0, { t: "hint", text: "x".repeat(40) }).ok);
  go(S, 0, { t: "hint", text: "  Frack " });
  assert.match(G.act(S, 1, { t: "hint", text: "frack" }).error, /schon/);
  go(S, 1, { t: "hint", text: "Pinguin" }); // the imposter is not told that he hit it
  go(S, 2, { t: "said" });
  assert.deepStrictEqual([S.phase, S.cur, S.lap], ["hint", 0, 1]);
  for (let i = 0; i < 3; i++) go(S, i, { t: "said" });
  assert.strictEqual(S.phase, "talk");
  assert.deepStrictEqual(G.view(S, 1).hints[0], { pi: 0, lap: 0, how: "text", text: "Frack" });
});

test("caught and wrong guess: the others win, whoever voted right gets one more", () => {
  const S = table(4, [1], "Pinguin");
  toVote(S);
  assert.ok(!G.act(S, 0, { t: "vote", i: 0 }).ok);
  go(S, 0, { t: "vote", i: 2 }); go(S, 0, { t: "vote", i: 1 }); // may change as long as somebody is missing
  go(S, 1, { t: "vote", i: 0 }); go(S, 2, { t: "vote", i: 1 });
  const ev = go(S, 3, { t: "vote", i: 0 });
  assert.strictEqual(S.phase, "vote"); // 0 and 1 have two votes each: one more vote between them
  assert.deepStrictEqual([S.tied, ev[1].again], [[0, 1], true]);
  assert.ok(!G.act(S, 0, { t: "vote", i: 2 }).ok);
  go(S, 0, { t: "vote", i: 1 }); go(S, 1, { t: "vote", i: 0 }); go(S, 2, { t: "vote", i: 1 }); go(S, 3, { t: "vote", i: 1 });
  assert.strictEqual(S.phase, "reveal");
  assert.ok(G.view(S, -1).caught);
  jump(S);
  assert.deepStrictEqual([S.phase, S.cur], ["guess", 1]);
  assert.ok(!G.act(S, 0, { t: "guess", text: "Pinguin" }).ok);
  go(S, 1, { t: "guess", text: "Eisbär" });
  assert.deepStrictEqual([S.last.side, S.last.pts, S.last.word], ["crew", [3, 0, 3, 3], "Pinguin"]);
});

test("caught, but the word is guessed (small typing mistakes count)", () => {
  assert.ok(G.matches("pingiun ", wi("Pinguin")) === false && G.matches("Pinguinn", wi("Pinguin")) && G.matches("SCHILDKROTE", wi("Schildkröte")));
  assert.ok(!G.matches("Ein", wi("Ei")) && !G.matches("", wi("Ei")) && G.matches("ei", wi("Ei")));
  const S = table(4, [1], "Pinguin");
  toVote(S);
  for (const [a, b] of [[0, 1], [1, 0], [2, 1], [3, 1]]) go(S, a, { t: "vote", i: b });
  jump(S);
  go(S, 1, { t: "guess", text: "der pinguin".slice(4) });
  assert.deepStrictEqual([S.last.side, S.last.right, S.last.pts], ["imp", true, [1, 2, 1, 1]]);
});

test("the wrong one, or a second draw: the imposter gets away", () => {
  const S = table(4, [1], "Pinguin");
  toVote(S);
  for (const [a, b] of [[0, 2], [1, 2], [2, 1], [3, 2]]) go(S, a, { t: "vote", i: b });
  assert.strictEqual(G.view(S, 0).caught, false);
  jump(S);
  assert.deepStrictEqual([S.phase, S.last.side, S.last.pts, S.last.over], ["roundEnd", "imp", [0, 3, 1, 0], false]);
  const T = table(4, [1], "Pinguin");
  toVote(T);
  for (let k = 0; k < 2; k++) for (const [a, b] of [[0, 1], [1, 0], [2, 1], [3, 0]]) go(T, a, { t: "vote", i: b });
  assert.deepStrictEqual([T.phase, T.out], ["reveal", -1]);
  jump(T);
  assert.strictEqual(T.last.side, "imp");
});

test("rounds: new word and number each time, the most points win at the end", () => {
  const S = table(3, [1], "Pinguin", { rounds: 3 });
  const seen = new Set(), uids = new Set();
  for (let r = 1; r <= 3; r++) {
    assert.strictEqual(S.round, r);
    seen.add(S.word); uids.add(S.uid);
    toVote(S);
    const imp = S.players.findIndex((p) => p.imp);
    S.players.forEach((_, i) => go(S, i, { t: "vote", i: i === imp ? (imp + 1) % 3 : imp }));
    jump(S); go(S, imp, { t: "guess", text: "keine Ahnung" });
    assert.strictEqual(S.last.over, r === 3);
    if (r < 3) go(S, 0, { t: "next" });
  }
  assert.strictEqual(seen.size, 3); assert.strictEqual(uids.size, 3);
  const top = Math.max(...S.players.map((p) => p.score));
  assert.deepStrictEqual(S.last.winners, [0, 1, 2].filter((i) => S.players[i].score === top));
  go(S, 0, { t: "next" });
  assert.deepStrictEqual([S.round, S.players.every((p) => p.score === 0)], [1, true]);
});

test("the clock moves on without the sleepers", () => {
  const S = table(3, [1], "Pinguin", { time: 30 });
  assert.ok(G.nextDeadline(S) > 0);
  jump(S); assert.strictEqual(S.phase, "hint");
  for (let i = 0; i < 3; i++) assert.deepStrictEqual(jump(S)[0], { t: "timeout", pi: i });
  assert.strictEqual(S.phase, "talk"); jump(S); assert.strictEqual(S.phase, "vote");
  jump(S); assert.deepStrictEqual([S.phase, S.out], ["reveal", -1]);
  jump(S); assert.strictEqual(S.phase, "roundEnd");
  const T = table(3, [1], "Pinguin");
  assert.strictEqual(G.nextDeadline(T), -1); // without a clock everybody has to get ready, or the host skips
  go(T, 0, { t: "ready" }); go(T, 0, { t: "skip", pi: 1 }); go(T, 0, { t: "skip", pi: 2 });
  assert.strictEqual(T.phase, "hint");
  go(T, 1, { t: "skip" });
  assert.strictEqual(T.cur, 1);
});

test("at the table: a whole round is spoken, only the votes are tapped", () => {
  const S = table(3, [1], "Pinguin", { place: 2, laps: 2, time: 30 });
  assert.strictEqual(G.view(S, 0).place, 2);
  S.until = 0; S.total = 0; // (table() keeps the word phase newGame made)
  allReady(S);
  assert.strictEqual(G.nextDeadline(S), -1); // no clock while somebody speaks
  assert.match(G.act(S, 0, { t: "hint", text: "Frack" }).error, /laut/);
  assert.ok(!G.act(S, 1, { t: "said" }).ok);
  for (let k = 0; k < 5; k++) { go(S, S.cur, { t: "said" }); assert.strictEqual(G.nextDeadline(S), -1); }
  assert.deepStrictEqual([S.phase, S.cur], ["hint", 2]);
  assert.strictEqual(go(S, 0, { t: "skip" })[1].how, "said"); // the host, for a phone that was put away
  assert.strictEqual(S.phase, "talk");
  assert.ok(G.nextDeadline(S) > 100000, "the talk gets a long clock");
  go(S, 2, { t: "ready" });
  assert.strictEqual(S.phase, "talk");
  assert.deepStrictEqual(go(S, 0, { t: "skip" }).map((e) => e.t), ["skip", "voting"]);
  assert.strictEqual(G.nextDeadline(S), -1);
  go(S, 0, { t: "vote", i: 1 }); go(S, 1, { t: "vote", i: 0 }); go(S, 2, { t: "vote", i: 1 });
  jump(S);
  assert.deepStrictEqual([S.phase, S.cur], ["guess", 1]);
  for (const pi of [-1, 0, 1, 2]) assert.ok(!("answer" in G.view(S, pi)));
  assert.ok(!/Pinguin/.test(JSON.stringify(G.view(S, 1)))); // nobody sees the word before the guess was spoken
  assert.match(G.act(S, 1, { t: "guess", text: "Pinguin" }).error, /laut/);
  assert.ok(!G.act(S, 0, { t: "said" }).ok && !G.act(S, 0, { t: "judge", ok: true }).ok);
  go(S, 1, { t: "said" });
  assert.deepStrictEqual([S.phase, G.view(S, 1).answer, G.view(S, 1).out], ["check", "Pinguin", 1]);
  assert.ok(!G.act(S, 1, { t: "judge", ok: true }).ok); // not about oneself
  for (const ok of [undefined, null, 1, "true", {}]) assert.ok(!G.act(S, 0, { t: "judge", ok }).ok);
  assert.ok(!G.act(S, 0, { t: "skip" }).ok);
  const T = JSON.parse(JSON.stringify(S));
  go(S, 2, { t: "judge", ok: true });
  assert.deepStrictEqual([S.phase, S.last.side, S.last.right, S.last.pts], ["roundEnd", "imp", true, [1, 2, 1]]);
  go(T, 0, { t: "judge", ok: false });
  assert.deepStrictEqual([T.last.side, T.last.pts], ["crew", [3, 0, 3]]);
  go(S, 0, { t: "next" });
  assert.deepStrictEqual([S.phase, S.place, G.nextDeadline(S), "answer" in G.view(S, 0)], ["word", 2, -1, false]);
});

test("at the table: the host goes on without those who are missing, online that does not exist", () => {
  const S = table(4, [1], "Pinguin", { place: 2, time: 0 });
  go(S, 0, { t: "ready" }); go(S, 0, { t: "skip" });
  assert.strictEqual(S.phase, "hint");
  for (let i = 0; i < 4; i++) go(S, i, { t: "said" });
  assert.strictEqual(G.nextDeadline(S), -1); // without a time the talk is open
  allReady(S);
  go(S, 0, { t: "vote", i: 1 });
  go(S, 0, { t: "skip" });
  assert.deepStrictEqual([S.phase, S.out], ["reveal", 1]);
  jump(S); go(S, 0, { t: "skip" }); // the caught one put the phone away: the word appears, the others decide
  assert.strictEqual(S.phase, "check");
  for (const pi of [0, 2, 3]) go(S, 0, { t: "skip", pi });
  assert.strictEqual(S.last.side, "crew");
  const T = table(3, [1], "Pinguin");
  assert.ok(!G.act(T, 0, { t: "skip" }).ok);
  allReady(T); for (let i = 0; i < 3; i++) go(T, i, { t: "said" });
  assert.ok(!G.act(T, 0, { t: "skip" }).ok && !G.act(T, 0, { t: "judge", ok: true }).ok);
});

test("at the table computers still write their hints and guess themselves", () => {
  const S = G.newGame([{ name: "Anna" }, ...bots(3)], { place: 2, rounds: 1, laps: 2, time: 60 });
  S.players.forEach((p, i) => { p.imp = i === 2; });
  let k = 0;
  while (S.phase !== "roundEnd" && k++ < 100) {
    if (S.phase === "vote") { S.players.forEach((_, i) => go(S, i, { t: "vote", i: i === 2 ? 0 : 2 })); continue; }
    const p = G.botPlan(S);
    if (p) { go(S, p.pi, G.botMove(S, p.pi)); continue; }
    if (S.phase === "hint") go(S, 0, { t: "said" }); else if (S.phase === "word" || S.phase === "talk") go(S, 0, { t: "ready" });
    else jump(S);
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.strictEqual(S.hints.filter((h) => h.how === "text").length, 6);
  assert.ok(S.last.caught && S.last.guess);
  // one person among computers: nobody else could have heard the guess
  const T = G.newGame([{ name: "Anna" }, ...bots(2)], { place: 2, time: 0 });
  T.players.forEach((p, i) => { p.imp = i === 0; }); T.phase = "guess"; T.out = T.cur = 0; T.votes = [1, 0, 0];
  go(T, 0, { t: "said" }); go(T, 0, { t: "judge", ok: true });
  assert.strictEqual(T.last.side, "imp");
});

test("computers play whole games in every mode, fast, and both sides win sometimes", () => {
  const t0 = Date.now(), won = { crew: 0, imp: 0 };
  let slow = 0;
  for (let g = 0; g < 240; g++) {
    const S = G.newGame(bots(3 + (g % 8)), { mode: 1 + (g % 3), rounds: 3, laps: 1 + (g % 3), imps: 1 + (g % 2), time: g % 2 ? 30 : 0 });
    let k = 0;
    while (k++ < 900) {
      if (S.phase === "roundEnd") { won[S.last.side]++; if (S.last.over) break; go(S, 0, { t: "next" }); continue; }
      const p = G.botPlan(S);
      if (!p) { jump(S); continue; }
      const t = performance.now(), a = G.botMove(S, p.pi);
      slow = Math.max(slow, performance.now() - t);
      go(S, p.pi, a);
    }
    assert.ok(S.last && S.last.over);
  }
  assert.ok(won.crew > 100 && won.imp > 100, JSON.stringify(won));
  assert.ok(slow < 60, `slowest move ${slow} ms`);
  assert.ok(Date.now() - t0 < 15000);
});

test("the computers take the time a person needs", () => {
  const S = table(3, [1], "Pinguin");
  allReady(S); S.players[0].bot = true;
  assert.ok(G.botPlan(S).delay >= 2000);
  assert.strictEqual(G.botMove(S, 1), null);
});

test("hostile messages change nothing", () => {
  const S = table(4, [1], "Pinguin"), T = table(4, [1], "Pinguin"), U = table(4, [1], "Pinguin");
  toVote(T); allReady(U);
  const bad = [null, undefined, 5, "vote", [], {}, { t: 1 }, { t: "constructor" }, { t: "__proto__" }, { t: "hint" }, { t: "hint", text: { length: 5 } }, { t: "hint", text: ["Eis"] }, { t: "hint", text: String.fromCharCode(0x200b, 0x200b) }, { t: "guess", text: "Pinguin" },
    { t: "vote" }, { t: "vote", i: "constructor" }, { t: "vote", i: "1" }, { t: "vote", i: -1 }, { t: "vote", i: 99 }, { t: "vote", i: NaN }, { t: "skip", pi: "__proto__" }, { t: "skip", pi: null }, { t: "skip", pi: 77 }, { t: "judge", ok: true }, { t: "judge" }, { t: "next" }];
  for (const X of [S, T, U]) for (const a of bad) {
    const before = JSON.stringify(X);
    assert.ok(!G.act(X, 0, a).ok, JSON.stringify(a) + " in " + X.phase);
    assert.strictEqual(JSON.stringify(X), before);
  }
  assert.ok(!G.act(S, "constructor", { t: "ready" }).ok);
  const N = G.newGame(people(3), { mode: "constructor", rounds: "__proto__", laps: {}, imps: "toString", time: [], place: "constructor" });
  assert.deepStrictEqual([N.mode, N.rounds, N.laps, N.imps, N.time, N.place], [2, 3, 2, 1, 60, 1]);
  const H = table(4, [1], "Pinguin", { place: 2 }); allReady(H);
  for (const a of bad.filter((x) => !x || x.t !== "skip")) { const before = JSON.stringify(H); assert.ok(!G.act(H, 1, a).ok); assert.strictEqual(JSON.stringify(H), before); }
});
