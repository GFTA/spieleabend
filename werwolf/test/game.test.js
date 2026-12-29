"use strict";
const test = require("node:test");
const assert = require("node:assert");
const Game = require("../public/game.js");

const NAMES = ["Anna", "Ben", "Cem", "Dora", "Emil", "Fritzi", "Gerd", "Hanna", "Ida", "Jan", "Kira", "Leo", "Mona", "Nils", "Olga", "Paul"];
// a game with these roles in seat order, in the first night
function village(roles, bots) {
  const S = Game.newGame(roles.map((_, i) => ({ name: NAMES[i], bot: !!bots })), { mode: 2 });
  S.players.forEach((p, i) => { p.role = p.first = roles[i]; p.know = {}; p.st = roles[i] === "gunner" ? { bullets: 2 } : roles[i] === "hunter" ? { target: 0 } : {}; });
  if (!bots) step(S);
  return S;
}
// the clock runs out
function step(S) { S.until = Date.now() - 1; return Game.tick(S); }
function until(S, phase) { let g = 0; while (S.phase !== phase && S.phase !== "roundEnd" && g++ < 10) step(S); assert.strictEqual(S.phase, phase); }
const use = (S, pi, k, i) => Game.act(S, pi, { t: "use", k, i });
const yes = (r) => assert.ok(r.ok, r.error);
const no = (r) => assert.strictEqual(r.ok, false);
const out = (S) => S.players.map((p, i) => (p.out ? i : -1)).filter((i) => i >= 0);
// everybody but `but` votes for i
function lynch(S, i) { until(S, "vote"); S.players.forEach((p, j) => { if (!p.out && j !== i) yes(use(S, j, "vote", i)); }); step(S); }

test("the roles fit every number of players and every mode", () => {
  for (const mode of [1, 2, 3]) for (let n = Game.MIN_PLAYERS; n <= Game.MAX_PLAYERS; n++) for (let k = 0; k < 20; k++) {
    const d = Game.deck(n, mode), w = d.filter((r) => Game.ROLES[r].team === "w").length;
    assert.strictEqual(d.length, n);
    assert.ok(w >= 1 && w < n / 2 - 0.4, `${w} wolves of ${n}`);
    assert.ok(d.includes("seer") || d.includes("aura"));
  }
});

test("settings are normalised", () => {
  for (const f of [Game.normMode, Game.normTempo, Game.normLevel]) { assert.strictEqual(f("3"), 3); for (const x of [9, "x", null, undefined, {}, [1], "constructor", true]) assert.strictEqual(f(x), 2); }
  assert.deepStrictEqual([Game.normMode(0), Game.normTempo(0), Game.normLevel(0)], [2, 2, 0]); // 0 = random strength
});

test("a night: the pack kills, the doctor saves, the seer sees", () => {
  let S = village(["villager", "wolf", "seer", "doctor", "villager", "villager"]);
  assert.strictEqual(S.phase, "night");
  yes(use(S, 1, "bite", 0)); yes(use(S, 3, "heal", 0)); yes(use(S, 2, "see", 1));
  assert.strictEqual(Game.view(S, 2).players[1].role, "wolf");
  no(use(S, 2, "see", 0)); // once per night
  step(S);
  assert.deepStrictEqual(out(S), []);
  until(S, "night");
  yes(use(S, 1, "bite", 0)); step(S);
  assert.deepStrictEqual(out(S), [0]);
  assert.strictEqual(Game.view(S, 4).players[0].role, "villager", "the role of the dead is public");
});

test("the pack: most votes, the alpha counts twice, no wolf bites a wolf", () => {
  const S = village(["villager", "wolf", "alpha", "villager", "villager", "villager", "villager", "villager"]);
  no(use(S, 1, "bite", 2)); no(use(S, 0, "bite", 1));
  yes(use(S, 1, "bite", 0)); yes(use(S, 2, "bite", 3));
  step(S);
  assert.deepStrictEqual(out(S), [3]);
});

test("the guard survives the first attack and dies at the second", () => {
  const S = village(["villager", "wolf", "guard", "villager", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); yes(use(S, 2, "guard", 0)); step(S);
  assert.deepStrictEqual(out(S), []);
  until(S, "night");
  yes(use(S, 1, "bite", 2)); step(S);
  assert.deepStrictEqual(out(S), [2]);
});

test("the witch: the potion is kept when nobody attacks, poison not in the first night", () => {
  const S = village(["villager", "wolf", "witch", "villager", "villager", "villager"]);
  no(use(S, 2, "poison", 1));
  yes(use(S, 2, "potion", 0)); step(S);
  assert.ok(!S.players[2].st.potion);
  until(S, "night");
  yes(use(S, 2, "potion", 0)); yes(use(S, 1, "bite", 0)); step(S);
  assert.ok(S.players[2].st.potion);
  assert.deepStrictEqual(out(S), []);
  until(S, "night");
  assert.ok(!Game.skills(S, 2).some((x) => x.k === "potion"));
  yes(use(S, 2, "poison", 1)); step(S);
  assert.strictEqual(S.last.team, "v");
});

test("the jail: safe, silent, alone with the jailer, who may execute once", () => {
  const S = village(["villager", "wolf", "jailer", "villager", "villager", "villager", "villager", "wolf"]);
  until(S, "day");
  yes(use(S, 2, "jail", 1));
  until(S, "night");
  assert.strictEqual(S.jailed, 1);
  no(use(S, 1, "bite", 0));
  assert.deepStrictEqual(Game.channels(S, 1), ["jail"]);
  assert.deepStrictEqual(Game.channels(S, 2), ["jail"]);
  yes(Game.act(S, 2, { t: "say", ch: "jail", text: "Wer bist du?" }));
  const line = Game.view(S, 1).msgs.pop();
  assert.deepStrictEqual([line.text, line.pi, line.as], ["Wer bist du?", -1, "Wärter"], "the prisoner does not learn who the jailer is");
  for (const i of [0, 7, -1]) assert.ok(!Game.view(S, i).msgs.some((m) => m.ch === "jail"));
  yes(use(S, 7, "bite", 1).ok ? { ok: false, error: "a wolf bites a wolf" } : { ok: true });
  yes(use(S, 2, "exec", 1)); step(S);
  assert.deepStrictEqual(out(S), [1]);
  assert.ok(S.players[2].st.exec);
});

test("by day: gunner, priest and mayor", () => {
  let S = village(["villager", "wolf", "gunner", "priest", "mayor", "villager", "villager", "wolf"]);
  no(use(S, 2, "shoot", 1)); // not at night
  until(S, "day");
  yes(use(S, 2, "shoot", 1));
  assert.deepStrictEqual(out(S), [1]);
  assert.strictEqual(Game.view(S, 0).players[2].role, "gunner", "the shot gives the gunner away");
  no(use(S, 2, "shoot", 7)); // one per day
  yes(use(S, 3, "water", 0));
  assert.deepStrictEqual(out(S), [1, 3], "the priest hit an innocent and dies");
  yes(use(S, 4, "crown", 4));
  until(S, "vote");
  yes(use(S, 4, "vote", 7)); yes(use(S, 0, "vote", 5)); step(S);
  assert.deepStrictEqual(S.tally[0], [7, 2]);
  assert.strictEqual(S.last.team, "v");
});

test("the vote: a tie or a single voice kills nobody, everybody in shortens the clock", () => {
  const S = village(["villager", "wolf", "villager", "villager", "villager", "villager"]);
  until(S, "vote");
  yes(use(S, 0, "vote", 1)); yes(use(S, 1, "vote", 0)); step(S);
  assert.deepStrictEqual(out(S), []);
  until(S, "night"); until(S, "vote");
  yes(use(S, 0, "vote", 1)); step(S);
  assert.deepStrictEqual(out(S), []);
  until(S, "night"); until(S, "vote");
  for (const i of [0, 1, 2, 3, 4]) yes(Game.act(S, i, { t: "abstain" }));
  assert.ok(Game.nextDeadline(S) > 5000);
  yes(use(S, 5, "vote", 1));
  assert.ok(Game.nextDeadline(S) <= 3000);
});

test("fool, bounty hunter and killer win alone", () => {
  let S = village(["fool", "wolf", "villager", "villager", "villager"]);
  lynch(S, 0);
  assert.deepStrictEqual([S.last.team, S.last.winners], ["fool", [0]]);
  S = village(["villager", "wolf", "hunter", "villager", "villager", "villager"]);
  lynch(S, 0);
  assert.deepStrictEqual([S.last.team, S.last.winners], ["hunter", [2]]);
  S = village(["villager", "wolf", "hunter", "villager", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); step(S);
  assert.strictEqual(S.players[2].role, "villager", "the target is gone: one of the village now");
  S = village(["killer", "wolf", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); yes(use(S, 0, "stab", 2)); step(S);
  assert.deepStrictEqual(out(S), [2], "wolves cannot kill the killer");
  until(S, "night");
  yes(use(S, 0, "stab", 3)); step(S);
  assert.deepStrictEqual([S.last.team, S.last.winners], ["killer", [0]]);
});

test("the young wolf takes the marked one along, the shaman fools the seer, the medium brings somebody back", () => {
  let S = village(["villager", "junior", "villager", "villager", "villager", "villager", "wolf", "villager"]);
  yes(use(S, 1, "mark", 0)); lynch(S, 1);
  assert.deepStrictEqual(out(S), [0, 1]);
  S = village(["villager", "shaman", "seer", "villager", "villager", "villager"]);
  until(S, "day"); yes(use(S, 1, "hex", 0)); until(S, "night");
  yes(use(S, 2, "see", 0));
  assert.strictEqual(Game.view(S, 2).players[0].role, "wolf");
  S = village(["villager", "wolf", "medium", "villager", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); step(S); until(S, "night");
  yes(use(S, 2, "revive", 0)); step(S);
  assert.deepStrictEqual(out(S), []);
  assert.ok(S.news.some((x) => x.how === "back"));
});

test("wolves win once they are as many as the others, the dead win with their team", () => {
  const S = village(["villager", "wolf", "wolf", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); step(S);
  assert.deepStrictEqual([S.phase, S.last.team, S.last.winners], ["roundEnd", "w", [1, 2]]);
});

test("nothing secret leaves the engine: roles, targets, wolf talk, talk of the dead", () => {
  const S = village(["hunter", "wolf", "junior", "seer", "witch", "medium", "villager", "villager", "villager"]);
  S.players[0].st.target = 6;
  yes(use(S, 1, "bite", 6)); yes(use(S, 2, "mark", 7)); yes(use(S, 3, "see", 1)); yes(use(S, 4, "potion", 8));
  yes(Game.act(S, 1, { t: "say", text: "Wir fressen Gerd" }));
  no(Game.act(S, 6, { t: "say", text: "Hallo?" }));
  no(Game.act(S, 6, { t: "say", ch: "wolf", text: "Hallo?" }));
  for (const i of [7, 8, -1]) {
    const v = Game.view(S, i), txt = JSON.stringify(v);
    v.players.forEach((p, j) => { assert.strictEqual(p.role, j === i ? S.players[j].role : undefined); assert.strictEqual(p.aura, undefined); });
    assert.ok(!txt.includes("fressen") && !txt.includes("know") && !txt.includes('"st"'));
    assert.deepStrictEqual([v.pack, v.votes], [[], []]);
  }
  assert.strictEqual(Game.view(S, 2).pack.length, 1, "the pack sees its own votes");
  step(S); // Gerd dies
  yes(Game.act(S, 6, { t: "say", text: "Es war Nummer zwei" }));
  assert.ok(!Game.view(S, 7).msgs.some((m) => m.ch === "dead") && !Game.view(S, 5).msgs.some((m) => m.ch === "dead"), "by day not even the medium hears the dead");
  until(S, "night");
  yes(Game.act(S, 6, { t: "say", text: "Hört mich jemand" }));
  assert.ok(Game.view(S, 5).msgs.some((m) => m.text === "Hört mich jemand"));
  yes(Game.act(S, 5, { t: "say", ch: "dead", text: "Ja" }));
  const m = Game.view(S, 6).msgs.pop();
  assert.deepStrictEqual([m.pi, m.as], [-1, "Medium"], "the dead do not learn who the medium is");
});

test("events of secret things reach only those who may know", () => {
  const S = village(["villager", "wolf", "seer", "wolf", "villager", "villager", "villager"]);
  const ev = use(S, 1, "bite", 0).events.concat(use(S, 2, "see", 1).events, Game.act(S, 1, { t: "say", text: "psst" }).events);
  assert.strictEqual(ev.length, 3);
  for (const e of ev) { assert.deepStrictEqual(Game.redact(e, 0), { t: "hidden" }); assert.deepStrictEqual(Game.redact(e, -1), { t: "hidden" }); }
  assert.strictEqual(Game.redact(ev[0], 3).t, "sel");
  assert.strictEqual(Game.redact(ev[1], 2).i, 1);
  assert.ok(!("to" in Game.redact(ev[2], 3)));
});

test("everybody ready goes on early, the dead are not waited for", () => {
  const S = village(["villager", "wolf", "villager", "villager", "villager", "villager"]);
  yes(use(S, 1, "bite", 0)); step(S);
  for (const i of [1, 2, 3, 4]) yes(Game.act(S, i, { t: "ready" }));
  no(Game.act(S, 1, { t: "ready" })); no(Game.act(S, 0, { t: "ready" }));
  assert.strictEqual(S.phase, "dawn");
  yes(Game.act(S, 5, { t: "ready" }));
  assert.strictEqual(S.phase, "day");
  yes(Game.act(S, 1, { t: "skip", pi: 2 }));
  assert.ok(S.players[2].ready);
});

test("computers understand accusations in the chat", () => {
  const S = village(["villager", "wolf", "villager", "villager", "villager", "villager"]);
  until(S, "day");
  yes(Game.act(S, 0, { t: "say", text: "Nummer 2 ist ein Werwolf!" }));
  yes(Game.act(S, 2, { t: "say", text: "dora ist unschuldig" }));
  yes(Game.act(S, 3, { t: "say", text: "Schönes Wetter, 5 Grad" }));
  yes(Game.act(S, 4, { t: "say", text: "Nr. 6 Byte Ben ist verdächtig" })); // a number says it all: this is not about Ben
  assert.deepStrictEqual(S.claims.map((c) => [c.by, c.i, c.w]), [[0, 1, 1], [2, 3, -1], [4, 5, 1]]);
});

test("computers finish every game in every mode, only with legal moves", () => {
  const real = Date.now; let skew = 0;
  Date.now = () => real() + skew;
  try {
    for (const mode of [1, 2, 3]) for (const n of [5, 8, 12, 16]) for (let k = 0; k < 6; k++) {
      const S = Game.newGame(Array.from({ length: n }, (_, i) => ({ name: "Robo" + i, bot: true })), { mode, level: 1 + (k % 3) });
      let g = 0;
      while (S.phase !== "roundEnd" && g++ < 20000) {
        const p = Game.botPlan(S), d = Game.nextDeadline(S);
        if (p && p.delay < d) { skew += p.delay; const r = Game.act(S, p.pi, Game.botMove(S, p.pi)); assert.ok(r.ok, r.error); } else { skew += d; Game.tick(S); }
      }
      assert.strictEqual(S.phase, "roundEnd");
      assert.ok(S.last.over);
    }
  } finally { Date.now = real; }
});

test("every game has its own number (rid), and the view always has the log", () => {
  const S = village(["villager", "wolf", "villager", "villager", "villager"]), rids = new Set();
  for (let k = 0; k < 4; k++) {
    const v = Game.view(S, 0);
    assert.ok(Number.isInteger(v.rid) && !rids.has(v.rid)); assert.ok(Array.isArray(v.log)); rids.add(v.rid);
    S.players.forEach((p) => { p.role = "villager"; }); S.players[1].role = "wolf"; lynch(S, 1);
    assert.strictEqual(S.phase, "roundEnd");
    yes(Game.act(S, 0, { t: "next" }));
    assert.strictEqual(S.phase, "roles");
  }
});

test("the engine is fast: views and computer steps of a full village", () => {
  const S = Game.newGame(Array.from({ length: 16 }, (_, i) => ({ name: "Robo" + i, bot: true })), {});
  const t0 = Date.now();
  for (let k = 0; k < 500; k++) { for (let i = 0; i < 16; i++) Game.view(S, i); Game.botPlan(S); }
  assert.ok(Date.now() - t0 < 2500, `took ${Date.now() - t0} ms`);
});

test("hostile messages are rejected and leave the state untouched", () => {
  const S = village(["villager", "wolf", "seer", "witch", "gunner", "villager"]);
  const hostile = [null, undefined, 5, "use", [], {}, { t: null }, { t: "constructor" }, { t: "__proto__" }, { t: "pass" }, { t: "use" }, { t: "use", k: "constructor", i: 0 }, { t: "use", k: "__proto__", i: 0 }, { t: "use", k: ["bite"], i: 0 },
    { t: "use", k: "bite", i: "0" }, { t: "use", k: "bite", i: -1 }, { t: "use", k: "bite", i: 99 }, { t: "use", k: "see", i: NaN }, { t: "use", k: "vote", i: 1 }, { t: "say" }, { t: "say", text: {} }, { t: "say", text: "   " }, { t: "say", text: "x", ch: "constructor" },
    { t: "say", text: "x", ch: "day" }, { t: "abstain" }, { t: "skip", pi: "constructor" }, { t: "skip", pi: 9 }, { t: "next" }];
  for (let pi = -1; pi <= 6; pi++) for (const a of hostile) {
    const before = JSON.stringify(S);
    let res;
    assert.doesNotThrow(() => { res = Game.act(S, pi, a); });
    assert.strictEqual(res.ok, false, JSON.stringify(a));
    assert.strictEqual(JSON.stringify(S), before);
  }
});

test("random strength (level 0): every seat rolls its own, it stays secret, and the computer plays like it", () => {
  const mk = (level) => Game.newGame(Array.from({ length: 8 }, (_, i) => ({ name: "R" + i, bot: true })), { mode: 2, level }), rolled = new Set();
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
  for (let k = 0; k < 150 && S.phase !== "roundEnd"; k++) {
    if (!Game.botPlan(S)) { step(S); continue; }
    const pi = Game.botPlan(S).pi;
    for (const lv of [1, 2, 3]) assert.deepStrictEqual(think(S, pi, 0, lv), think(S, pi, lv, 1 + (lv % 3)));
    assert.ok(Game.act(S, pi, Game.botMove(S, pi)).ok);
  }
});

test("the tutorial: whatever the person does, the computers leave him alone on the first night and at the first vote; without it he can die", () => {
  const path = require("path"), root = path.join(__dirname, "../.."), had = { window: global.window, document: global.document, Tutorial: global.Tutorial }, clock = Date.now, chance = Math.random; let now = 1e12, def = null, moves = 0;
  try {
    global.window = global; global.document = { title: "Werwolf" }; require(path.join(root, "shared/tutorial.js")); const T = global.Tutorial; global.Tutorial = { define(d) { def = d; } }; require("../public/tour.js"); Date.now = () => now;
    const fixed = (name, f) => { Math.random = T._stream("s" + def.seed, name, moves); try { return f(); } finally { Math.random = chance; } };
    const play = (o) => {
      moves = 0; const S = fixed("newGame", () => { const s = Game.newGame(...def.game([[{ name: "Du" }].concat(Array.from({ length: def.opponents }, (_, i) => ({ name: "R" + i, bot: true })))])); if (o.safe) def.arrange(s, Game); return s; }), act = (pi, a) => fixed("act", () => { const r = Game.act(S, pi, a); if (r.ok) moves++; return r; }); let taps = 0, done = false; assert.strictEqual(S.players[0].role, "seer");
      for (let i = 0; i < 6000 && S.phase !== "roundEnd" && S.day < 2; i++) {
        now += 100; if (S.phase === "roles" && now - S.t0 > 3000 && !S.players[0].ready) act(0, { t: "ready" });
        if (S.phase === "night") { if (taps < o.taps && now - S.t0 > (o.wait + taps) * 1000) act(0, { t: "use", k: "see", i: 1 + (o.who + taps++) % 6 }); else if (o.ready && taps >= o.taps && !done && now - S.t0 > (o.wait + taps + 2) * 1000) { done = true; act(0, { t: "ready" }); } }
        fixed("tick", () => Game.tick(S)); const q = fixed("botPlan", () => Game.botPlan(S)); if (q && q.delay <= 250) { const a = fixed("botMove", () => Game.botMove(S, q.pi)); if (a) act(q.pi, a); }
        assert.ok(!JSON.stringify(Game.view(S, 1)).includes("spare")); if (S.players[0].out) return false;
      }
      return true;
    };
    let died = 0; for (const safe of [true, false]) for (const taps of [0, 1, 3]) for (const ready of [true, false]) for (let who = 0; who < 6; who++) for (const wait of [1, 10, 25]) { const alive = play({ safe, taps, ready, who, wait }); if (safe) assert.ok(alive, `dies: ${taps} taps, person ${who}, after ${wait} s`); else if (!alive) died++; }
    assert.ok(died > 5, "the test would notice it");
  } finally { Date.now = clock; Math.random = chance; Object.assign(global, had); }
});
