"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js"), G = require("../public/game.js");

const two = () => [{ name: "Anna" }, { name: "Ben" }];
const hit = (code, p, dx = 0, dz = -1, k = 0, world = "wiese") => { const L = C.compile(code, world); assert.ok(L.ok, L.why); const l = Math.hypot(dx, dz); return P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: dx / l, dz: dz / l, p }, k); };
// the clock of the engine under our control
function withClock(fn) { const real = Date.now; let now = 1e12; Date.now = () => now; try { return fn((ms) => { now += ms; }); } finally { Date.now = real; } }

test("the physics use nothing that browsers round differently", () => {
  for (const f of ["course.js", "physics.js"]) {
    const src = fs.readFileSync(path.join(__dirname, "../public", f), "utf8").replace(/\/\/.*$/gm, "");
    const used = new Set([...src.matchAll(/Math\.(\w+)/g)].map((m) => m[1]));
    for (const m of used) assert.ok(["sqrt", "floor", "min", "max", "round", "abs"].includes(m), `${f} uses Math.${m}`);
    assert.ok(!/\*\*|Date|random/.test(src), f);
  }
  for (let i = -20; i < 40; i++) assert.ok(Math.abs(C.sinT(i / 13) - Math.sin(i / 13 * 2 * Math.PI)) < 1e-5);
});

test("the same stroke ends in the same place, step by step or at once", () => {
  for (const [w, list] of Object.entries(H.BUILT)) for (const h of list) {
    const L = C.build(h[1], w), M = C.build(h[1], w), at = [L.tee.x, L.tee.y + C.R, L.tee.z], d = { dx: 0.1 / Math.hypot(0.1, 1), dz: -1 / Math.hypot(0.1, 1), p: 0.7 };
    const a = P.run(L, at, d, 777), S = P.create(M, at, d, 777); while (!S.res) P.step(S);
    assert.deepStrictEqual([S.res, S.k - 777, S.x, S.z], [a.res, a.n, a.x, a.z], h[0]);
  }
});

test("floor, walls, cup: rolls, bounces, falls in", () => {
  assert.ok([0.46, 0.5, 0.54, 0.58].every((p) => hit("T S C", p).res === "in")); assert.notStrictEqual(hit("T S C", 1).res, "in", "too fast: it jumps over the cup"); assert.strictEqual(hit("T S C", 0.5, 0.03).res, "in", "a little beside the middle still counts");
  assert.notStrictEqual(hit("T S4 C", 1).res, "out", "the end wall holds");
  const soft = hit("T S4 C", 0.3), more = hit("T S4 C", 0.4); assert.ok(more.at[2] < soft.at[2], "more power, further");
  assert.strictEqual(hit("T S4 C", 1, 1, -0.2).res !== "out", true, "walls hold the ball");
  const up = hit("T U S3 C", 0.6), back = hit("T U S3 C", 0.32); assert.ok(up.at[1] > 0.7); assert.ok(back.at[1] < 0.3, "too slow for the ramp: it rolls back");
  assert.strictEqual(hit("T S4:sand@0,0,0.9,0.9 C", 0.5).at[2] > hit("T S4 C", 0.5).at[2], true, "sand slows down");
});

test("jump, water, bridge, bumper, boost, trampoline", () => {
  assert.strictEqual(hit("T S J1 S4 C", 0.35).res, "rest"); // rolls back from the ramp
  const far = hit("T S J1 S4 C", 0.75); assert.ok(far.res === "in" || far.at[2] < -8, "over the gap");
  assert.strictEqual(hit("T S J2 S4 C", 0.72).res, "out");
  assert.strictEqual(hit("T S:pond S C", 0.5).res, "out");
  { const L = C.compile("T N3 S C", "wiese"); assert.strictEqual(P.run(L, [0, 0.1, -4], { dx: 0.8, dz: -0.6, p: 0.4 }, 0).res, "out", "no walls on the bridge"); }
  assert.ok(hit("T S3:bump@0,0 S C", 0.6).at[2] > -4, "the bumper throws it back");
  assert.strictEqual(hit("T S:boost S5 C", 0.4).res, "in"); assert.ok(hit("T S S5 C", 0.4).at[2] > -4, "without the arrows it does not get there");
  assert.ok(hit("T S:pad@0,0,5 S5 C", 0.4).res !== "out");
});

test("loop, tube, portal and cannon carry the ball on", () => {
  assert.ok(hit("T S Q S3 C", 0.45).at[2] > -5, "too slow for the loop");
  const l = hit("T S Q S4 C", 0.92, -0.06); assert.ok(l.res === "in" || l.at[2] < -7, "through the loop");
  const i = hit("T S I2-0.6 S3 C", 0.6); assert.ok(Math.abs(i.x) < 0.3 && i.z < -9, `tube: ${i.x} ${i.z}`); assert.ok(i.res === "in" || i.at[1] < -0.4, "and further down");
  const x = hit("T S X2,2 S3 C", 0.6); assert.ok(x.res === "in" || x.at[0] > 3);
  const f = hit("T S F3 A3x3:sand@0,-0.6,1.8,1.1 S C", 0.5); assert.ok(f.res === "rest" && f.at[2] < -11, "the cannon always hits the same spot");
  assert.deepStrictEqual(f.at, hit("T S F3 A3x3:sand@0,-0.6,1.8,1.1 S C", 0.5, 0, -1, 99).at);
});

test("obstacles move with the clock: the same stroke at another moment ends elsewhere", () => {
  for (const code of ["T S S:mill S C", "T S S:spin S C", "T S S:slide S C", "T S S:press S C", "T S S:pend S C"]) {
    const ends = new Set(); for (let k = 0; k < 2400; k += 80) { const r = hit(code, 0.5, 0, -1, k); ends.add(r.res + r.z.toFixed(1)); }
    assert.ok(ends.size > 1, code);
  }
});

test("no stroke escapes, hangs or turns into NaN", () => {
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [w, list] of Object.entries(H.BUILT)) for (const h of list) {
    const L = C.compile(h[1], w); let at = [L.tee.x, L.tee.y + C.R, L.tee.z];
    for (let i = 0; i < 25; i++) {
      const a = rnd() * 6.283, r = P.run(L, at, { dx: Math.cos(a), dz: Math.sin(a), p: rnd() }, Math.floor(rnd() * 9000));
      assert.ok(["in", "out", "rest"].includes(r.res)); assert.ok(r.at.every(Number.isFinite), h[0]); assert.ok(r.n <= P.MAX_K + 1);
      if (r.res === "rest") { const c = L.cellAt(r.at[0], r.at[2]); assert.ok(c, `${h[0]}: lies beside the lane at ${r.at}`); at = r.at; }
    }
  }
});

test("every built hole is valid and can be holed", () => {
  for (const [w, list] of Object.entries(H.BUILT)) {
    assert.strictEqual(list.length, 9);
    for (const h of list) {
      const L = C.compile(h[1], w); assert.ok(L.ok, `${h[0]}: ${L.why}`); assert.ok(h[2] >= 2 && h[2] <= 7);
      let best = 99;
      for (let t = 0; t < 4 && best > G.MAX; t++) best = Math.min(best, play(L));
      assert.ok(best <= G.MAX, `${w} / ${h[0]} was not holed in ${G.MAX} strokes`);
    }
  }
});
function play(L) { let at = [L.tee.x, L.tee.y + C.R, L.tee.z], k = 100, n = 0; while (n < 11) { const r = P.run(L, at, G.think(L, at, k, 34), k); n++; k += r.n + 300; if (r.res === "in") return n; at = r.at; } return 99; }

test("rolled holes: always valid, quick, playable, different", () => {
  const seen = new Set(), t0 = process.hrtime.bigint();
  for (let i = 0; i < 600; i++) { const h = H.roll(Object.keys(H.WORLDS)[i % 6], (i % 10) / 9), L = C.compile(h.c, h.w); assert.ok(L.ok, h.c + ": " + L.why); assert.ok(h.p >= 2 && h.p <= 7 && h.n); assert.ok(h.c.length < 400); seen.add(h.c); }
  assert.ok(Number(process.hrtime.bigint() - t0) / 6e8 < 12, "a hole takes a few milliseconds at most");
  assert.ok(seen.size > 450);
  for (let i = 0; i < 36; i++) { const h = H.roll(Object.keys(H.WORLDS)[i % 6], i / 35), L = C.compile(h.c, h.w); let ok = false; for (let t = 0; t < 4 && !ok; t++) ok = play(L) <= 11; assert.ok(ok, "not holed: " + h.c); }
});

test("a round: all holes, strokes add up, the fewest win", () => withClock((pass) => {
  const S = G.newGame(two(), "wiese", 3, 90, 2, 0);
  assert.strictEqual(S.holes.length, 3); assert.strictEqual(S.phase, "play");
  let guard = 0;
  while (S.phase === "play" && guard++ < 300) {
    if (S.stage === "pause") { assert.ok(G.act(S, 0, { t: "ready" }).ok); assert.strictEqual(S.stage, "pause"); assert.ok(G.act(S, 1, { t: "ready" }).ok); assert.strictEqual(S.stage, "hole"); continue; }
    const pi = S.players.findIndex((p) => !p.done);
    if (pi < 0) { pass(G.nextDeadline(S) + 10); assert.ok(G.tick(S).some((e) => e.t === "hole")); continue; }
    pass(Math.max(0, S.players[pi].free - Date.now()) + 500);
    if (S.phase !== "play" || S.stage !== "hole") continue;
    const L = C.compile(S.holes[S.h].c, S.holes[S.h].w), k = Math.floor((Date.now() - S.t0) * 0.24), d = G.think(L, S.players[pi].at, k, pi ? 4 : 30), r = G.act(S, pi, { t: "shot", ...d, k });
    assert.ok(r.ok || /Zeit/.test(r.error), r.error);
    if (!r.ok) { pass(G.nextDeadline(S) + 10); G.tick(S); }
  }
  assert.strictEqual(S.phase, "roundEnd"); assert.ok(S.last.over);
  for (const p of S.players) { assert.strictEqual(p.scores.length, 3); assert.strictEqual(p.total, p.scores.reduce((a, b) => a + b, 0)); }
  const best = Math.min(...S.players.map((p) => p.total)); assert.deepStrictEqual(S.last.winners, S.players.map((p, i) => i).filter((i) => S.players[i].total === best));
  const uid = S.uid; assert.ok(G.act(S, 0, { t: "next" }).ok); assert.strictEqual(S.uid, uid + 1); assert.strictEqual(S.players[0].total, 0);
}));

test("no second stroke while the ball rolls, ten strokes are the end, time runs out", () => withClock((pass) => {
  const S = G.newGame(two(), "wiese", 3, 60, 2, 0), shot = { t: "shot", dx: 0, dz: 1, p: 0.01, k: 0 };
  assert.ok(G.act(S, 0, { ...shot, dz: -1, p: 0.25 }).ok); assert.match(G.act(S, 0, shot).error, /rollt/);
  assert.strictEqual(G.act(S, 0, { t: "pick" }).ok, false);
  for (let i = 1; i < G.MAX; i++) { pass(Math.max(0, S.players[0].free - Date.now()) + 1); if (!S.players[0].done) assert.ok(G.act(S, 0, { ...shot, p: 0.02 }).ok); }
  assert.ok(S.players[0].done); if (!S.players[0].holed) assert.strictEqual(S.players[0].scores[0], G.MAX + 1);
  assert.match(G.act(S, 0, shot).error, /fertig/);
  pass(G.nextDeadline(S) + 5); const ev = G.tick(S); assert.ok(ev.some((e) => e.t === "time")); if (S.stage === "hole") { pass(G.nextDeadline(S) + 5); G.tick(S); }
  assert.strictEqual(S.stage, "pause"); assert.strictEqual(S.players[1].scores[0], S.holes[0].p + 2);
  pass(G.nextDeadline(S) + 5); assert.ok(G.tick(S).some((e) => e.t === "open")); assert.strictEqual(S.h, 1); assert.strictEqual(S.players[1].strokes, 0);
}));

test("a stroke may name a moment close to the server's clock, nothing else", () => withClock((pass) => {
  const S = G.newGame(two(), "wiese", 3, 0, 2, 0); pass(5000);
  const e = G.act(S, 0, { t: "shot", dx: 0, dz: -1, p: 0.1, k: 1150 }).events[0]; assert.strictEqual(e.k, 1150);
  const f = G.act(S, 1, { t: "shot", dx: 0, dz: -1, p: 0.1, k: 5 }).events[0]; assert.strictEqual(f.k, 1200);
  assert.strictEqual(G.nextDeadline(S), -1, "no limit: nothing to wait for");
}));

test("giving up, skipping, picking up", () => withClock((pass) => {
  let S = G.newGame(two(), "burg", 3, 0, 2, 0);
  assert.ok(G.act(S, 0, { t: "giveup" }).ok); assert.strictEqual(S.phase, "roundEnd"); assert.deepStrictEqual(S.last.winners, [1]);
  S = G.newGame(two().concat({ name: "Cem" }), "burg", 3, 0, 2, 0);
  assert.ok(G.act(S, 0, { t: "giveup" }).ok); assert.strictEqual(S.phase, "play"); assert.ok(G.act(S, 1, { t: "pick" }).ok); assert.ok(G.act(S, 1, { t: "skip", pi: 2 }).ok);
  pass(G.nextDeadline(S) + 1); G.tick(S); assert.strictEqual(S.stage, "pause");
  assert.ok(G.act(S, 1, { t: "ready" }).ok); assert.ok(G.act(S, 2, { t: "ready" }).ok); assert.strictEqual(S.h, 1); assert.ok(S.players[0].done, "whoever gave up stays out");
  assert.ok(G.act(S, 1, { t: "skip" }).ok, "without a seat: everybody else"); assert.ok(S.players[2].done && !S.players[1].done);
}));

test("alone against par", () => withClock((pass) => {
  const S = G.newGame([{ name: "Anna" }], "wiese", 3, 0, 2, 0);
  while (S.phase === "play") { if (S.stage === "pause") G.act(S, 0, { t: "ready" }); else { G.act(S, 0, { t: "pick" }); pass(G.nextDeadline(S) + 1); G.tick(S); } }
  assert.deepStrictEqual(S.last.winners, []); assert.ok(S.last.alone);
}));

test("the computer plays whole rounds, quickly, and stronger levels need fewer strokes", () => withClock((pass) => {
  const total = {}; let worst = 0;
  for (const level of [1, 3]) {
    let n = 0;
    for (let g = 0; g < 3; g++) {
      const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }, { name: "C", bot: true }], "mix", 9, 90, level, g % 2); let guard = 0;
      while (S.phase === "play" && guard++ < 2000) {
        const plan = G.botPlan(S), dead = G.nextDeadline(S);
        if (plan && (dead < 0 || plan.delay <= dead)) { pass(plan.delay); const t = process.hrtime.bigint(), a = G.botMove(S, plan.pi); worst = Math.max(worst, Number(process.hrtime.bigint() - t) / 1e6); assert.ok(a); assert.ok(G.act(S, plan.pi, a).ok); }
        else { pass(dead + 1); assert.ok(G.tick(S).length); }
      }
      assert.strictEqual(S.phase, "roundEnd"); n += S.players.reduce((a, p) => a + p.total, 0);
    }
    total[level] = n;
  }
  assert.ok(total[3] < total[1] * 0.9, `easy ${total[1]}, pro ${total[3]}`);
  assert.ok(worst < 400, `one stroke of the computer took ${worst.toFixed(0)} ms`);
}));

test("settings and hostile input change nothing", () => {
  const S = G.newGame(two(), "constructor", "__proto__", {}, [], "toString");
  assert.deepStrictEqual([S.course, S.n, S.limit, S.level, S.kind], ["mix", 6, 90, 2, 0]);
  assert.deepStrictEqual([G.normCourse("__proto__"), G.normCourse(null), G.normLimit(null), G.normLimit("0"), G.normHoles("18")], ["mix", "mix", 90, 0, 18]);
  const before = JSON.stringify(S);
  for (const a of [null, 5, "shot", {}, { t: 7 }, { t: "constructor" }, { t: "__proto__" }, { t: "shot" }, { t: "shot", dx: "0", dz: -1, p: 0.5 }, { t: "shot", dx: NaN, dz: 1, p: 0.5 }, { t: "shot", dx: 0, dz: 0, p: 0.5 }, { t: "shot", dx: 0, dz: 1, p: 2 }, { t: "shot", dx: 0, dz: 1, p: -1 }, { t: "shot", dx: Infinity, dz: 1, p: 1 }, { t: "shot", dx: [0], dz: 1, p: 1 }, { t: "skip", pi: "constructor" }, { t: "skip", pi: 9 }, { t: "skip", pi: -1 }, { t: "next" }, { t: "ready" }]) assert.strictEqual(G.act(S, 0, a).ok, false, JSON.stringify(a));
  for (const pi of ["constructor", "__proto__", -1, 2, 1.5, null]) assert.strictEqual(G.act(S, pi, { t: "giveup" }).ok, false);
  assert.strictEqual(JSON.stringify(S), before);
  const e = G.act(S, 0, { t: "shot", dx: 0, dz: -1, p: 0.2, k: "constructor" }); assert.ok(e.ok && Number.isInteger(e.events[0].k));
});

test("the view is small, survives JSON, and a round can be shifted in time", () => {
  const S = G.newGame(Array.from({ length: 8 }, (_, i) => ({ name: "P" + i })), "mix", 18, 90, 2, 1), v = G.view(S, 3);
  assert.strictEqual(v.me, 3); assert.strictEqual(G.view(S, -1).me, -1); assert.ok(JSON.stringify(v).length < 6000, String(JSON.stringify(v).length)); assert.ok(C.compile(v.hole.c, v.hole.w).ok);
  const t0 = S.t0, lim = S.limitAt; G.shift(S, 5000); assert.strictEqual(S.t0, t0 + 5000); assert.strictEqual(S.limitAt, lim + 5000); G.shift(S, -5000);
  const T = JSON.parse(JSON.stringify(S)); assert.ok(G.act(T, 0, { t: "shot", dx: 0, dz: -1, p: 0.3 }).ok);
});
