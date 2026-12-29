"use strict";
// Two in a kart: seats, changing places, and what the one in the back can do.
const test = require("node:test"), assert = require("node:assert");
const Rc = require("../public/race.js"), Tr = require("../public/tracks2.js"), Game = require("../public/game.js");
const real = Date.now.bind(Date); let skew = 0; Date.now = () => real() + skew;
const people = (n, bots = 0) => Array.from({ length: n + bots }, (_, i) => ({ name: "P" + i, bot: i >= n }));
const game = (n, bots, course = "sonne") => Game.newGame(people(n, bots), course, 2, 1, 1, 2, 2);
const race = (n = 3, o = {}) => { const R = Rc.create(Array.from({ length: n }, () => ({ kart: "flitzer", own: true })), { track: "sonne", cls: 2, laps: 3, seed: 5, items: 1, duo: true, ...o }); for (const k of R.karts) k.gbot = false; R.t = 30; return R; };
const at = (R, i, s, d = 0) => { const k = R.karts[i]; R.put(k, 0, R.T.start + s, d, 0); k.prog = s; k.v = 20; return k; };
const steps = (R, n, f, inp) => { for (let i = 0; i < n; i++) { R.step(inp || {}); for (const e of R.out) if (f) f(e); R.out.length = 0; } };
const arm = (k, c) => { k.item = c; k.cnt = Rc.COUNT[c] || 1; k.roll = 0; };

test("seats: everybody has one, up to sixteen people in eight karts, more than eight people always share", () => {
  for (const [n, bots, K] of [[1, 0, 4], [2, 0, 4], [4, 3, 7], [8, 0, 8], [9, 0, 8], [16, 0, 8]]) { const S = game(n, bots); assert.strictEqual(S.crews.length, K); const l = S.crews.flatMap((c) => [c.d, c.g]).filter((x) => x >= 0); assert.deepStrictEqual(l.slice().sort((a, b) => a - b), S.players.map((_, i) => i)); assert.ok(Game.view(S, 0).crews.every((c) => c.nd && c.ng && c.fd && c.fg)); }
  assert.ok(Game.newGame(people(9), "sonne", 2, 1, 1, 2, 1).crews, "nine people do not fit into eight karts of their own"); assert.strictEqual(Game.newGame(people(4), "sonne", 2, 1, 1, 2, 1).crews, null);
});
test("one picks with whom one sits: free seats and seats of computers, never one that is taken", () => {
  const S = game(3, 2); assert.ok(Game.act(S, 1, { t: "sit", c: 0, s: "g" }).ok); assert.deepStrictEqual([S.crews[0].d, S.crews[0].g, S.crews[1].d], [0, 1, -1]);
  assert.match(Game.act(S, 2, { t: "sit", c: 0, s: "g" }).error, /jemand/); assert.ok(Game.act(S, 2, { t: "sit", c: 3, s: "d" }).ok, "a computer moves over"); assert.strictEqual(S.crews[3].d, 2); assert.strictEqual(S.crews[2].d, 3);
  for (const a of [{ t: "sit" }, { t: "sit", c: 99, s: "d" }, { t: "sit", c: -1, s: "d" }, { t: "sit", c: 0, s: "constructor" }, { t: "sit", c: "0", s: "d" }, { t: "sit", c: 1.5, s: "g" }]) assert.ok(!Game.act(S, 2, a).ok, JSON.stringify(a));
  assert.ok(Game.act(S, 1, { t: "pick", kart: "stampfer" }).ok); assert.strictEqual(S.crews[0].kart, "stampfer", "both pick the kart"); Game.act(S, 2, { t: "ready" }); assert.ok(!Game.act(S, 2, { t: "sit", c: 1, s: "d" }).ok, "who is ready stays");
  assert.ok(!Game.act(Game.newGame(people(3), "sonne", 2, 1, 1, 2, 1), 0, { t: "sit", c: 1, s: "g" }).ok, "not when everybody drives alone");
});
test("changing places: at once with a computer, with a friend when both want to; also while driving", () => {
  const S = game(2, 0); Game.act(S, 1, { t: "sit", c: 0, s: "g" }); assert.strictEqual(Game.act(S, 0, { t: "swap" }).events[0].t, "ask"); assert.strictEqual(S.crews[0].d, 0); assert.strictEqual(Game.act(S, 1, { t: "swap" }).events[0].t, "swap"); assert.deepStrictEqual([S.crews[0].d, S.crews[0].g], [1, 0]);
  assert.ok(!Game.act(S, 1, { t: "swap" }).ok, "not twice a second"); Game.act(S, 0, { t: "ready" }); Game.act(S, 1, { t: "ready" }); assert.strictEqual(S.stage, "race"); Game.live(S); skew += Game.INTRO + 3000; Game.tick(S); const W = Game.live(S), k = W.karts[0]; assert.ok(!k.own && !k.gbot, "one drives in his browser, the other one sits in the back");
  Game.act(S, 0, { t: "swap" }); Game.act(S, 1, { t: "swap" }); assert.strictEqual(S.crews[0].d, 0); const pack = W.pack(k); assert.ok(!Game.heard(S, 1, pack, W.t), "the old driver is no longer heard"); assert.ok(Game.heard(S, 0, pack, W.t));
  Game.act(S, 1, { t: "giveup" }); Game.tick(S); assert.ok(k.gbot, "the computer sits in for him"); assert.strictEqual(S.phase, "play", "the other one goes on"); Game.act(S, 0, { t: "giveup" }); assert.strictEqual(S.phase, "roundEnd");
});
test("only the one in the back throws, and rubbish does nothing", () => {
  const S = game(2, 0); Game.act(S, 1, { t: "sit", c: 0, s: "g" }); Game.act(S, 0, { t: "ready" }); Game.act(S, 1, { t: "ready" }); Game.live(S); skew += Game.INTRO + 3000; Game.tick(S); const W = Game.live(S), k = W.karts[0]; arm(k, "salve");
  assert.ok(!Game.asked(S, 0, { k: "use", a: 0 }), "not the driver"); assert.strictEqual(k.cnt, 5);
  for (const m of [{ k: "constructor" }, { k: "gun", a: NaN, l: 9 }, { k: "gun", a: "1", l: null }, { k: "gun", a: Infinity }]) { Game.asked(S, 1, m); assert.ok(Number.isFinite(k.aim) && Math.abs(k.aim) <= 3.2 && Math.abs(k.lean) <= 1); }
  assert.ok(Game.asked(S, 1, { k: "use", a: 0.5, l: 0 })); assert.strictEqual(k.cnt, 4); assert.strictEqual(k.aim, 0.5); assert.ok(Game.asked(S, 1, { k: "swat" })); assert.ok(!Game.asked(S, 1, { k: "swat" }), "the arm rests"); assert.ok(!Game.asked(S, 5, { k: "swat" }) && !Game.asked(S, -1, { k: "swat" }));
});
test("what one throws goes where one looks, and does what it should", () => {
  const hitBy = (c, d, want) => { const R = race(), a = at(R, 0, 100, 0), b = at(R, 1, 116, d); at(R, 2, 400); b.v = a.v = 0; arm(a, c); assert.ok(R.use(a, undefined, Math.atan2(d, 16))); let seen = false; steps(R, 90, (e) => { if (want(e)) seen = true; }); return seen; };
  for (const d of [-4, 0, 4]) { assert.ok(hitBy("salve", d, (e) => e[0] === "fx" && e[1] === 1 && e[2] === "chill"), "snowball " + d); assert.ok(hitBy("netz", d, (e) => e[0] === "fx" && e[1] === 1 && e[2] === "net"), "net " + d); assert.ok(hitBy("farbe", d, (e) => e[0] === "pie" && e[2].includes(1)), "paint " + d); assert.ok(hitBy("feuer", d, (e) => e[0] === "hit" && e[1] === 1), "firework " + d); }
  assert.ok(hitBy("haken", 0, (e) => e[0] === "fx" && e[1] === 0 && e[2] === "pull"), "the hook pulls me"); assert.ok(hitBy("eis", 0, (e) => e[0] === "fx" && e[1] === 1 && e[2] === "slip"));
  const R = race(), a = at(R, 0, 100), b = at(R, 1, 116); at(R, 2, 400); arm(a, "salve"); R.use(a, undefined, Math.PI); let bad = false; steps(R, 90, (e) => { if (e[0] === "fx" && e[1] === 1) bad = true; }); assert.ok(!bad, "backwards does not hit the one in front"); void b;
});
test("a swat at the right moment and the umbrella keep it off, a moment too late does not", () => {
  const go = (f) => { const R = race(), a = at(R, 0, 100), b = at(R, 1, 118); at(R, 2, 400); a.v = b.v = 0; arm(a, "feuer"); R.use(a, undefined, 0); let hit = 0, parry = 0; for (let i = 0; i < 60; i++) { f(R, b, i); steps(R, 1, (e) => { if (e[0] === "hit" && e[1] === 1) hit++; if (e[0] === "parry" && e[1] === 1) parry++; }); } return [hit, parry]; };
  assert.deepStrictEqual(go(() => {}), [1, 0]); assert.deepStrictEqual(go((R, b, i) => { if (i === 2) assert.ok(R.swat(b)); }), [0, 1]); assert.deepStrictEqual(go((R, b, i) => { if (i === 50) R.swat(b); }), [1, 0]);
  assert.deepStrictEqual(go((R, b) => { b.umb = 1; b.aim = Math.PI; }), [0, 1], "held against it"); assert.deepStrictEqual(go((R, b) => { b.umb = 1; b.aim = 0; }), [1, 0], "held the wrong way");
});
test("a heart takes two: the driver has to hop while it is held up", () => {
  for (const hop of [true, false]) { const R = race(1), k = at(R, 0, 100); arm(k, "herz"); R.use(k, undefined, 0); let heart = 0, fizz = 0; for (let i = 0; i < 100; i++) steps(R, 1, (e) => { if (e[0] === "fx" && e[2] === "heart") heart++; if (e[0] === "fx" && e[2] === "beat0") fizz++; }, { 0: { st: 0, gas: true, dr: hop && i > 25 && i < 30 } }); assert.deepStrictEqual([heart, fizz], hop ? [1, 0] : [0, 1]); }
});
test("leaning into the bend charges the drift faster, out of it slower", () => {
  const time = (lean) => { const R = race(1, { items: 0 }), k = at(R, 0, 90); k.v = R.vc; k.lean = lean; k.drift = 1; let t = 0; for (; t < 400 && k.stage < 1; t++) { R.step({ 0: { st: 0.3, gas: true, dr: true, keep: true } }); if (!k.drift) k.drift = 1; } return t; };
  assert.ok(time(1) < time(0) * 0.8 && time(-1) > time(0) * 1.3, `${time(1)} ${time(0)} ${time(-1)}`);
});
test("two things at once: the second one waits, one can change them", () => {
  const R = race(2), k = at(R, 0, 100); at(R, 1, 300); R.give(k, "salve"); R.give(k, "netz"); k.roll = 0; assert.deepStrictEqual([k.item, k.item2], ["salve", "netz"]); assert.ok(R.turn(k)); assert.strictEqual(k.item, "netz"); assert.ok(R.use(k, undefined, 0)); assert.deepStrictEqual([k.item, k.cnt, k.item2], ["salve", 5, ""]);
});
test("computers drive and throw on every kind of track, nobody gets stuck, everything is used", () => {
  const used = new Set(); for (const id of ["sonne", "rummel", "stern", "ausbruch", "katze", "wueste"]) { const R = Rc.create(Array.from({ length: 8 }, (_, i) => ({ kart: "flitzer", lv: 1 + i % 3, bot: true })), { track: id, cls: 2, laps: 2, seed: 5, items: 1, duo: true }); R.t = -0.05; for (let i = 0; i < 300 * 60 && !R.over; i++) { R.step({}); for (const e of R.out) if (e[0] === "use") used.add(e[2]); R.out.length = 0; for (const k of R.karts) assert.ok(Number.isFinite(k.x + k.aim + k.v)); } assert.ok(R.karts.every((k) => k.fin), id); }
  for (const c of Object.keys(Rc.DUO)) assert.ok(used.has(c), `${c} is never used`); assert.ok(Object.keys(Rc.DUO).length >= 18);
});
test("a whole cup for two and the computer; points belong to the kart; the next cup keeps the crews", () => {
  const S = game(2, 0, "cup"); Game.act(S, 1, { t: "sit", c: 0, s: "g" }); S.solo = true; S.players.forEach((_, i) => Game.act(S, i, { t: "ready" }));
  for (let i = 0; i < 6000 && S.phase === "play"; i++) { skew += 500; Game.tick(S); const W = Game.live(S); if (W) for (const k of W.karts) k.bot = k.gbot = true; if (S.stage === "pause") S.players.forEach((p, k) => { if (!p.ready) Game.act(S, k, { t: "ready" }); }); }
  assert.strictEqual(S.phase, "roundEnd"); const v = Game.view(S, 1); assert.strictEqual(v.crews.reduce((t, c) => t + c.points, 0), 4 * (15 + 12 + 10 + 9)); assert.strictEqual(v.players[0].points, v.players[1].points); assert.strictEqual(v.last.order.length, 4); Game.act(S, 0, { t: "next" }); assert.deepStrictEqual([S.crews[0].d, S.crews[0].g], [0, 1]); assert.ok(JSON.stringify(v).length < 9000);
});
