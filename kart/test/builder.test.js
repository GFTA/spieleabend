"use strict";
// Tracks that people build from cards: every choice becomes a road that closes, can be driven and lies free.
const test = require("node:test"), assert = require("node:assert");
const K = require("../public/track.js"), Tr = require("../public/tracks2.js"), Rc = require("../public/race.js"), Bd = require("../public/builder.js"), Game = require("../public/game.js");

const real = Date.now.bind(Date); let skew = 0; Date.now = () => real() + skew;
let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
const some = (n) => Bd.deal(Math.ceil(n / 2), rnd).flatMap((h, i) => h.slice(0, 2).map((k) => [k, i])).slice(0, n);
const person = (n) => ({ name: n }), bot = (n) => ({ name: n, bot: true });

test("the cards: three each, all different, one of them ungodly", () => {
  for (let n = 1; n <= 8; n++) for (let k = 0; k < 20; k++) {
    const h = Bd.deal(n, rnd), all = h.flat(); assert.ok(h.every((x) => x.length === Bd.HAND && x.some((c) => Bd.PARTS[c].kind === "gott"))); assert.strictEqual(new Set(all).size, n * 3);
  }
  assert.ok(Object.values(Bd.PARTS).every((p) => Bd.KINDS[p.kind] && p.name.length <= 20)); assert.ok(Bd.LANDS.every((l) => Tr.LIST.includes(l)));
});

test("every choice becomes a closed track, everybody's cards are in it, quickly", () => {
  let worst = 0, sum = 0; const N = 60;
  for (let i = 0; i < N; i++) {
    const parts = some([2, 4, 6, 10, 16][i % 5]), t = performance.now(), pl = Bd.make(parts, i * 7919 + 3, Bd.LANDS[i % Bd.LANDS.length]), T = K.build(Bd.def(pl)), ms = performance.now() - t, M = T.ribs[0]; worst = Math.max(worst, ms); sum += ms;
    for (const [k, by] of parts) assert.ok(pl.parts.some((p) => p[0] === k && p[1] === by), `${k} is missing`); assert.ok(pl.parts.length >= Bd.MIN);
    for (let a = 0; a < M.n; a++) {
      const b = (a + 1) % M.n; assert.ok(M.tx[a] * M.tx[b] + M.ty[a] * M.ty[b] + M.tz[a] * M.tz[b] > 0.98, `kink at ${M.s[a]}`); assert.ok(M.ds[a] > 0.3 && M.ds[a] < 2.2); assert.ok(M.rx[a] * M.rx[b] + M.ry[a] * M.ry[b] + M.rz[a] * M.rz[b] > 0.975, `the road twists too fast at ${M.s[a].toFixed(0)}: ${pl.parts}`);
      for (let k = a + 60; k < M.n; k += 9) { const along = Math.min(M.s[k] - M.s[a], M.len - M.s[k] + M.s[a]); if (along < 60 || !M.ground[a] || !M.ground[k] || M.loop[a] || M.loop[k]) continue; if (Math.hypot(M.x[a] - M.x[k], M.z[a] - M.z[k]) < M.hw[a] + M.hw[k]) assert.ok(Math.abs(M.y[a] - M.y[k]) > 6, `two pieces run into each other: ${pl.parts}`); }
    }
    for (const x of T.pads) { const R = T.ribs[x.r], q = T.idx(R, x.s); assert.ok(R.ground[q] && Math.abs(x.d) + x.w <= R.hw[q] + 0.5, `a pad beside the road: ${pl.parts}`); }
  }
  assert.ok(sum / N < 400 && worst < 1500, `building takes ${(sum / N).toFixed(0)} ms, at worst ${worst.toFixed(0)}`); // the server's only thread
});

test("one twist after the other: none is wound back", () => {
  const all = [["korken", "steilwand", "schraube"], ["schraube", "korken", "steilwand"], ["steilwand", "schraube", "korken"]]; for (const l of all) for (let seed = 1; seed < 8; seed++) { const T = K.build(Bd.def(Bd.make(l.map((k) => [k, 0]), seed * 31, "dino"))), M = T.ribs[0]; for (let a = 0; a < M.n; a++) { const b = (a + 1) % M.n; assert.ok(M.rx[a] * M.rx[b] + M.ry[a] * M.ry[b] + M.rz[a] * M.rz[b] > 0.975, `${l} at ${M.s[a].toFixed(0)}`); } for (const m of T.def.marks) if (/korken|schraube/.test(m.kind)) { const p = M.ids[m.at.replace(/a$/, "s")]; let low = 1; for (let s = p.s; s < p.s + p.len; s += 2) low = Math.min(low, M.uy[T.idx(M, s % M.len)]); assert.ok(low < -0.9, `${m.kind} goes upside down`); } }
});

test("the same plan is the same track everywhere", () => {
  const pl = Bd.make(some(6), 11, "dino"), a = K.build(Bd.def(pl)), b = K.build(Bd.def(JSON.parse(JSON.stringify(pl)))); assert.strictEqual(a.len, b.len); assert.deepStrictEqual(a.hazards, b.hazards); assert.ok(JSON.stringify(pl).length < 900);
});

test("every part can be driven by computers in every class", () => {
  for (let i = 0; i < Bd.IDS.length; i += 2) for (const cls of [1, 2, 3]) {
    const T = K.build(Bd.def(Bd.make([[Bd.IDS[i], 0], [Bd.IDS[i + 1] || Bd.IDS[0], 0]], i * 31 + 5, Bd.LANDS[i % Bd.LANDS.length]))), R = Rc.create(Array.from({ length: 4 }, () => ({ kart: "flitzer", lv: 2, bot: true })), { track: T, cls, laps: 1, seed: 7, items: 0 }); R.t = -0.05;
    let falls = 0; for (let k = 0; k < 220 * 60 && !R.over; k++) { R.step({}); for (const e of R.out) if (e[0] === "fall") falls++; R.out.length = 0; } assert.ok(R.karts.every((k) => k.fin), `${Bd.IDS[i]}, ${Bd.IDS[i + 1]} class ${cls}: ${R.karts.map((k) => (k.prog / T.len).toFixed(2))}`); assert.ok(falls <= 6, `${Bd.IDS[i]}, ${Bd.IDS[i + 1]}: ${falls} falls`);
  }
});

test("the garage: cards are secret, only one's own two count, then a race on what was built", () => {
  const S = Game.newGame([person("A"), person("B"), bot("C")], "bau", 2, 3, 1, 2), a = Game.view(S, 0), b = Game.view(S, 1);
  assert.strictEqual(a.hand.length, 3); assert.deepStrictEqual(Game.view(S, 2).hand, []); assert.deepStrictEqual(Game.view(S, -1).hand, []); assert.ok(a.hand.every((c) => !b.hand.includes(c)));
  for (const parts of [["constructor", "__proto__"], [b.hand[0]], a.hand, [a.hand[0], a.hand[0]], null, "looping", [null], [1], [{}], {}]) assert.ok(!Game.act(S, 0, { t: "parts", parts }).ok, JSON.stringify(parts));
  const mine = [a.hand[2], a.hand[0]]; assert.ok(Game.act(S, 0, { t: "parts", parts: mine }).ok); assert.deepStrictEqual(Game.view(S, 0).parts, mine);
  const vb = Game.view(S, 1), seen = JSON.stringify({ ...vb, hand: 0, players: vb.players.map((p) => ({ ...p, kart: 0 })) }); // "stampfer" is a card and also a kart
  assert.ok(!a.hand.some((c) => seen.includes(`"${c}"`)), "B sees A's cards"); assert.strictEqual(Game.view(S, 1).players[0].np, 2);
  Game.act(S, 0, { t: "ready" }); assert.ok(!Game.act(S, 0, { t: "parts", parts: [] }).ok); Game.act(S, 1, { t: "ready" }); // B laid nothing: the first two of the hand
  assert.strictEqual(S.stage, "race"); const v = Game.view(S, 1); for (const c of mine) assert.ok(v.plan.parts.some((p) => p[0] === c && p[1] === 0)); assert.strictEqual(v.plan.parts.filter((p) => p[1] === 1).length, 2);
  assert.ok(S.laps >= 1 && S.laps <= 3); assert.strictEqual(Game.nameOf(v.track), "Eure Strecke"); assert.strictEqual(Game.normCourse(v.track), "cup", "nobody can ask for it by name");
  const W = Game.live(S); assert.strictEqual(W.T.def.built, true);
  for (let i = 0; i < 40; i++) Bd.use("other-" + i, S.plan); assert.ok(Object.keys(Tr.DEFS).length < Tr.LIST.length + 15, "old ones go"); // many rooms build
  const again = JSON.parse(JSON.stringify(S)); again.t0 = Date.now() + 100; assert.strictEqual(Game.live(again).T.len, W.T.len, "after a restart it is there again");
  S.solo = true; for (const p of S.players) p.bot = true; for (let i = 0; i < 3000 && S.phase === "play"; i++) { skew += 500; Game.tick(S); } assert.strictEqual(S.phase, "roundEnd");
  S.players[0].bot = S.players[1].bot = false; const old = S.plan; assert.ok(Game.act(S, 0, { t: "next" }).ok); assert.strictEqual(S.plan, null); assert.notStrictEqual(old, S.plan); assert.strictEqual(S.laps, 3, "the laps that were asked for are back"); assert.strictEqual(Game.view(S, 0).hand.length, 3);
});
