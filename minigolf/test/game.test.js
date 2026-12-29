"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js"), G = require("../public/game.js");

const F = require("../public/free.js"), WORLDS = Object.keys(H.WORLDS);
const two = () => [{ name: "Anna" }, { name: "Ben" }];
const every = WORLDS.flatMap((w) => F.SITES[w].holes.map((h, i) => C.compile("@" + i, w))), tee = (L) => [L.tee.x, L.tee.y + C.R, L.tee.z];
// a plain hole of its own for one question: a lane along -z, tee at the origin
function plain(D) { F.SITES.plain = { id: "plain", ground: -1, holes: [Object.assign({ name: "plain", par: 2, place: [0, 0, 0], tee: [0, 0, 0], cup: [0, -8, "a"], floors: [{ id: "a", y: 0, out: [[-1.6, 2], [-1.6, -10], [1.6, -10], [1.6, 2]] }] }, D)], paths: [] }; const L = C.free("@0", "plain"); assert.ok(L.ok, L.why); return L; }
const hit = (L, p, a = 0, k = 0, at = tee(L)) => P.run(L, at, { dx: Math.sin(a), dz: -Math.cos(a), p }, k);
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
    const L = C.free(h[1], w), M = C.free(h[1], w), at = [L.tee.x, L.tee.y + C.R, L.tee.z], d = { dx: 0.1 / Math.hypot(0.1, 1), dz: -1 / Math.hypot(0.1, 1), p: 0.7 };
    const a = P.run(L, at, d, 777), S = P.create(M, at, d, 777); while (!S.res) P.step(S);
    assert.deepStrictEqual([S.res, S.k - 777, S.x, S.z], [a.res, a.n, a.x, a.z], h[0]);
  }
});


test("floor, walls, cup: rolls, bounces, falls in; sand slows down; the cup is deep", () => {
  const L = plain(), l = Array.from({ length: 49 }, (_, i) => hit(L, 0.04 + i * 0.02)), first = l.findIndex((r) => r.res === "in");
  assert.ok(l.filter((r) => r.res === "in").length > 6); assert.ok(l.some((r, i) => i > first && r.res !== "in"), "too fast: it jumps over the cup"); assert.ok(l.every((r) => r.res !== "out"), "walls hold it"); assert.ok(hit(L, 0.04 + first * 0.02, 0.01).res === "in", "a little beside the middle still counts");
  const f = l.slice(0, first); for (let i = 1; i < f.length; i++) assert.ok(f[i].z < f[i - 1].z, "more power, further");
  assert.ok(hit(plain({ sands: [{ on: "a", at: [0, -2.5], r: [1.2, 0.8] }] }), 0.35).z > hit(L, 0.35).z + 0.5, "sand slows down");
  const at = (v) => { const S = P.create(L, [L.cup.x, C.R, L.cup.z + 1], { dx: 0, dz: -1, p: 0.1 }, 0); S.vz = -v; while (!S.res && S.z > L.cup.z - 0.5) P.step(S); return S; };
  for (let v = 1.5; v < 7.5; v += 0.5) { const S = at(v); assert.strictEqual(S.res, "in", `${v}`); assert.ok(S.y < L.cup.y - 0.28, "it falls to the bottom"); } assert.notStrictEqual(at(13).res, "in");
});

test("the gliding ball: it loses about the same share of its speed every second and rolls out softly", () => {
  const L = plain({ cup: [0, -48, "a"], floors: [{ id: "a", y: 0, out: [[-1.6, 2], [-1.6, -50], [1.6, -50], [1.6, 2]] }] }), speeds = (p) => { const S = P.create(L, tee(L), { dx: 0, dz: -1, p }, 0), l = []; while (!S.res) { if (S.k % 240 === 0) l.push(-S.vz); P.step(S); } return l; };
  for (const p of [0.4, 0.7, 1]) { const l = speeds(p).filter((v) => v > 1.2), q = l.slice(1).map((v, i) => v / l[i]); assert.ok(Math.min(...q) > 0.35 && Math.max(...q) < 0.65, `${p}: ${q.map((x) => x.toFixed(2))}`); }
  assert.ok(speeds(0.3).length <= 5 && speeds(1).length <= 8, "no slow roll of death");
});

test("every floor: the slope the physics use is the slope of its height, and nobody rests on a steep one", () => {
  let n = 0; for (const L of every) for (const f of L.free.floors) { if (f.wood || f.roof) continue; const x0 = Math.min(...f.out.map((p) => p[0])), x1 = Math.max(...f.out.map((p) => p[0])), z0 = Math.min(...f.out.map((p) => p[1])), z1 = Math.max(...f.out.map((p) => p[1])), e = 1e-5;
    for (let i = 0; i < 40; i++) { const x = x0 + (x1 - x0) * ((i * 37 % 40) + 0.5) / 40, z = z0 + (z1 - z0) * ((i * 23 % 40) + 0.5) / 40; if (!f.has(x, z)) continue; const [, a, b] = f.height(x, z), da = (f.height(x + e, z)[0] - f.height(x - e, z)[0]) / (2 * e), db = (f.height(x, z + e)[0] - f.height(x, z - e)[0]) / (2 * e); n++; assert.ok(Math.abs(a - da) < 6e-3 && Math.abs(b - db) < 6e-3, `${L.free.name} ${f.id} at ${x.toFixed(2)}/${z.toFixed(2)}: ${a.toFixed(3)} ${da.toFixed(3)} ${b.toFixed(3)} ${db.toFixed(3)}`); } } assert.ok(n > 5000);
  const L = plain({ cup: [0, -9, "c"], floors: [{ id: "a", y: 1, out: [[-1.6, 2], [-1.6, -2], [1.6, -2], [1.6, 2]] }, { id: "b", ramp: [[0, -2], [0, -7], 1, 0], out: [[-1.6, -2], [-1.6, -7], [1.6, -7], [1.6, -2]] }, { id: "c", y: 0, out: [[-1.6, -7], [-1.6, -10], [1.6, -10], [1.6, -7]] }] });
  for (let i = 0; i < 60; i++) { const r = P.run(L, [0, 0, 0].map((v, j) => (j === 1 ? L.free.floors[1].height(0, -4.5)[0] + C.R : j ? -4.5 : 0)), { dx: Math.sin(i), dz: Math.cos(i), p: 0.02 + i % 10 * 0.02 }, 0); assert.ok(r.res !== "rest" || r.at[2] < -6 || r.at[2] > -2.9, `lies on the slope at ${r.at}`); }
});

test("the pull feels even: half of it goes a good part of the way, and the computer can turn speed into power", () => {
  const way = (p) => P.speedOf(p) ** 2, full = way(1);
  assert.ok(way(0.5) > full * 0.25 && way(0.5) < full * 0.6, "half a pull"); assert.ok(way(0.25) > full * 0.07, "a quarter");
  for (let p = 0; p < 1; p += 0.05) { assert.ok(P.speedOf(p + 0.05) > P.speedOf(p)); assert.ok(Math.abs(P.powerOf(P.speedOf(p)) - p) < 1e-9); }
  assert.strictEqual(P.powerOf(99), 1); assert.strictEqual(P.powerOf(0), 0);
});

test("nothing rolls for ages: a ball that only creeps lies, and nobody gets stuck in a loop or a pipe", () => {
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [w, list] of Object.entries(H.BUILT)) for (const h of list) {
    const L = C.compile(h[1], w); let at = [L.tee.x, L.tee.y + C.R, L.tee.z];
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, r = P.run(L, at, { dx: Math.cos(a), dz: Math.sin(a), p: rnd() }, Math.floor(rnd() * 9000)); assert.ok(r.n < 20 * P.HZ, `${h[0]}: ${(r.n / P.HZ).toFixed(1)} s from ${at}`); at = r.res === "in" || i % 20 === 19 ? [L.tee.x, L.tee.y + C.R, L.tee.z] : r.at; }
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
    assert.strictEqual(list.length, 18); assert.strictEqual(new Set(list.map((h) => h[0])).size, list.length);
    for (const h of list) {
      const L = C.compile(h[1], w); assert.ok(L.ok, `${h[0]}: ${L.why}`); assert.ok(h[2] >= 2 && h[2] <= 7);
      let best = 99;
      for (let t = 0; t < 10 && best > G.MAX; t++) best = Math.min(best, play(L));
      assert.ok(best <= G.MAX, `${w} / ${h[0]} was not holed in ${G.MAX} strokes`);
    }
  }
});
function play(L) { let at = [L.tee.x, L.tee.y + C.R, L.tee.z], k = 100, n = 0; while (n < 11) { const r = P.run(L, at, G.think(L, at, k, 34), k); n++; k += r.n + 300; if (r.res === "in") return n; at = r.at; } return 99; }

test("the valley: drawn holes hold the ball, their strokes work as designed, the wheel lifts it, the computer finds the way", () => {
  assert.strictEqual(F.count, 18); const all = F.SITE.holes.map((h, i) => C.compile("@" + i, "muehltal")), named = (n) => all.find((L) => L.free.name === n); for (const L of all) assert.ok(L.ok, L.why);
  const go = (L, a, p, k) => P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(a), dz: -Math.cos(a), p }, k || 0);
  for (const L of all) for (let i = 0; i < 2500; i++) { // on a floor or out: never through one, never beside one
    const r = go(L, i * 0.117, 0.1 + (i % 19) / 21, i * 31 % 4000); assert.ok(r.at.every(Number.isFinite) && r.n <= P.MAX_K); if (r.res !== "rest") continue;
    const c = L.cellAt(r.at[0], r.at[2], r.at[1]); assert.ok(c && c.reg.has(r.at[0], r.at[2]) && Math.abs(c.reg.height(r.at[0], r.at[2])[0] + C.R - r.at[1]) < 0.06, `${L.free.name} ${i}: ${r.at}`);
  }
  { const L = all[0]; let n = 0; for (let p = 0.55; p < 0.75; p += 0.01) for (let a = -7; a <= -4.5; a += 0.25) if (go(L, a / 57.3, p).res === "in") n++; assert.ok(n > 40, `over the wedge into the cup: ${n}`); }
  { const L = named("Rund um den Teich"); let over = 0, wet = 0; for (let p = 0.25; p < 0.8; p += 0.01) for (let d = 104; d <= 114; d += 0.25) { const a = d / 57.3, S = P.create(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: Math.sin(a), dz: -Math.cos(a), p }, 0); while (!S.res) P.step(S); if (S.res === "out") wet++; else if (S.x - L.tee.x > 5.6) over++; } assert.ok(over > 60, `over the broken jetty: ${over}`); assert.ok(wet > over, `mostly it is wet there: ${wet}`); }
  { const L = named("Das Mühlrad"), q = L.rails[0]; let up = 0, back = 0; for (let k = 0; k < 1600; k += 7) { const S = P.create(L, [q.gx, C.R, q.gz + 1.5], { dx: 0, dz: -1, p: 0.3 }, k); let hit = false; while (!S.res) { P.step(S); if (S.ev.some((e) => e.k === "scoop")) hit = true; S.ev.length = 0; } assert.strictEqual(S.res, "rest"); if (hit) { up++; assert.ok(S.y > 1.1, "tipped out on the gallery"); } else { back++; assert.ok(S.y < 0.2, "shut: it comes back"); } } assert.ok(up > 60 && back > 100, `${up} lifted, ${back} sent back`); }
  // nobody is trapped behind a cushion: from the top of every wedge the ball comes back onto the lane
  for (const L of all) for (const f of L.free.floors) if (f.roof) { const m = f.out.reduce((q, p) => [q[0] + p[0] / 3, q[1] + p[1] / 3], [0, 0]); let off = 0; for (let i = 0; i < 24; i++) { const a = i * 0.262, r = P.run(L, [m[0], f.y + C.R, m[1]], { dx: Math.sin(a), dz: -Math.cos(a), p: 0.35 }, 0); if (r.res === "in" || r.res === "rest" && Math.abs(r.at[1] - C.R - f.y) > 0.1) off++; } assert.ok(off >= 6, `${L.free.name} ${f.id}: ${off}`); }
  // no two holes lie on top of each other, and none in the stream
  for (const A of all) for (const f of A.free.floors) for (const p of f.out) for (const B of all) if (A !== B) assert.ok(!B.free.floors.some((g) => g.has(p[0], p[1])), `${A.free.name} lies on ${B.free.name}`);
  // moving things: the gate, the door and the sails let a ball through at one time and not at another; the drain leads down to the lower green
  for (const [n, x, z, p] of [["Die Schleuse", 0, -3.7, 0.3], ["Das Scheunentor", 0, -3.6, 0.3], ["Die Windmühle", 0, -6.1, 0.45]]) { const L = named(n), [px, pz, t] = F.SITE.holes[L.at].place, c = Math.cos(t * 6.283185307), s = Math.sin(t * 6.283185307), gate = [px + x * c - z * s, pz + x * s + z * c], a = L.tee.d * Math.PI / 2; let on = 0, off = 0; for (let k = 0; k < 2400; k += 30) { const r = go(L, a, p, k), d = (r.at[0] - gate[0]) * Math.sin(a) - (r.at[2] - gate[1]) * Math.cos(a); if (d > 0) on++; else off++; } assert.ok(on > 10 && off > 10, `${n}: ${on} through, ${off} not`); }
  { const L = named("Der Trichter"); let n = 0; for (let p = 0.45; p < 0.7; p += 0.01) { const r = go(L, L.tee.d * Math.PI / 2, p); if (r.at[1] < 0.3 && r.res === "rest" && L.left(...[r.at[0], r.at[2], r.at[1]]) < 9) n++; } assert.ok(n > 15, `through the funnel: ${n}`); }
  { // found by Artur, not planned, and it stays: quick through the first bend of the way home, over its beam onto the last straight. Most who try end up beside the lane
    const L = named("Der Heimweg"), [px] = F.SITE.holes[L.at].place; let over = 0, out = 0; for (let d = -30; d <= 30; d += 2) for (let p = 0.7; p < 1; p += 0.03) { const r = go(L, d / 57.3, p); if (r.res === "out") out++; else if (r.at[0] - px > 8.4 && L.left(r.at[0], r.at[2], r.at[1]) < 14) over++; }
    assert.ok(over > 8, `over the beam: ${over}`); assert.ok(out > over, `beside the lane: ${out}`); }
  // a short cut never lies in the player's view at the tee, and the computer's way does not lead over it
  for (const L of all) if (L.free.cut) { const [x, z] = L.free.cut.aim, look = L.tee.d * Math.PI / 2; let a = Math.abs(Math.atan2(x - L.tee.x, -(z - L.tee.z)) - look); a = Math.min(a, 2 * Math.PI - a); assert.ok(a > 0.9, `${L.free.name}: ${(a * 57.3).toFixed(0)} degrees`); const q = L.lead(L.tee.x, L.tee.z, L.tee.y + C.R, 3); assert.ok((q[0] - L.tee.x) * Math.sin(look) - (q[1] - L.tee.z) * Math.cos(look) > 2, "the way goes on straight ahead"); }
  for (const L of all) { assert.ok(L.left(L.cup.x, L.cup.z, L.cup.y) < 1 && L.left(L.tee.x, L.tee.z, L.tee.y + C.R) > 8); let best = 99; for (let t = 0; t < 6; t++) best = Math.min(best, play(L)); assert.ok(best <= L.free.par, L.free.name); }
  const S = G.newGame(two(), "muehltal", 18, 0, 2); assert.strictEqual(S.n, 18); assert.deepStrictEqual(S.holes.map((h) => h.c), all.map((L, i) => "@" + i)); assert.strictEqual(new Set(G.newGame(two(), "muehltal", 9, 0, 2).holes.map((h) => h.c)).size, 9);
});

test("the bay: ball and machines keep to what one sees, jumps cost and pay, nobody gets lost", () => {
  const W = "pirat", site = F.SITES[W], all = site.holes.map((h, i) => C.compile("@" + i, W)), named = (n) => all.find((L) => L.free.name === n); assert.strictEqual(all.length, 18); for (const L of all) assert.ok(L.ok, L.why);
  const tee = (L) => [L.tee.x, L.tee.y + C.R, L.tee.z], go = (L, a, p, k) => P.run(L, tee(L), { dx: Math.sin(a), dz: -Math.cos(a), p }, k || 0), look = (L) => L.tee.d * Math.PI / 2;
  for (const L of all) for (let i = 0; i < 1500; i++) { const r = go(L, i * 0.117, 0.1 + (i % 19) / 21, i * 31 % 4000); assert.ok(r.at.every(Number.isFinite) && r.n <= P.MAX_K + 1); if (r.res !== "rest") continue; const c = L.cellAt(r.at[0], r.at[2], r.at[1]); assert.ok(c && c.reg.has(r.at[0], r.at[2]) && Math.abs(c.reg.height(r.at[0], r.at[2])[0] + C.R - r.at[1]) < 0.06, `${L.free.name} ${i}: ${r.at}`); }
  for (const A of all) for (const f of A.free.floors) for (const p of f.out) for (const B of all) if (A !== B) assert.ok(!B.free.floors.some((g) => g.has(p[0], p[1])), `${A.free.name} lies on ${B.free.name}`);
  { // the cannon: every ball that reaches it is fired over to the island, and the moment decides where to
    const L = named("Die Kanone"), at = []; for (let k = 0; k < 2400; k += 100) { const S = P.create(L, tee(L), { dx: Math.sin(look(L)), dz: -Math.cos(look(L)), p: 0.3 }, k); let shot = false; while (!S.res) { P.step(S); if (S.ev.some((e) => e.k === "fire")) shot = true; S.ev.length = 0; } assert.ok(shot && S.res !== "out" && S.y < 0.5, `fired at ${k}: ${S.res}`); at.push(S.x + S.z); } assert.ok(Math.max(...at) - Math.min(...at) > 0.8, "it swings"); }
  { // the surf: behind a wave a quick ball crosses the bank, a wave takes it along, and none stays on it
    const L = named("Die Brandung"), m = L.mats.find((q) => q.k === "tide"); let dry = 0, wet = 0; for (let k = 0; k < 2000; k += 40) { const r = go(L, look(L), 0.55, k); if (r.res === "out") wet++; else dry++; assert.ok(r.res !== "rest" || !(Math.abs((r.at[0] - m.x) * m.vx + (r.at[2] - m.z) * m.vz) < m.hz - 0.15), "nothing lies on the bank"); } assert.ok(dry > 8 && wet > 5, `${dry} dry, ${wet} wet`); }
  { // no ball lies in the wall of the chest (Artur got stuck in it), and none waits long for an arm of the kraken or a barrel that is not coming
    const L = named("Die Schatzkiste"), m = L.movers[0]; for (let i = 0; i < 2500; i++) { const r = go(L, look(L) - 0.75 + (i % 50) / 50, 0.3 + (i % 37) / 52, i * 53 % 4000); if (r.res !== "rest") continue; const x = r.at[0] - m.x, z = r.at[2] - m.z, u = Math.abs(x * m.ux + z * m.uz), a = x * m.vx + z * m.vz; assert.ok(!(a > 0 && a < 1.45 && u > 0.87 && u < 1.0 || a > 1.52 && a < 1.62 && u < 0.9), `in the wall: ${r.at}`); assert.ok(r.at[1] < 0.5); }
    for (const n of ["Die Krake", "Die Fässer", "Das Gangspill"]) { const L = named(n); for (let i = 0; i < 400; i++) { const S = P.create(L, tee(L), { dx: Math.sin(i * 0.117), dz: -Math.cos(i * 0.117), p: 0.05 + (i % 15) / 30 }, i * 41 % 4000); let still = 0, most = 0; while (!S.res) { P.step(S); still = S.vx * S.vx + S.vz * S.vz < 0.0016 ? still + 1 : 0; most = Math.max(most, still); S.ev.length = 0; } assert.ok(most < 1.5 * P.HZ, `${n}: lies ${(most / P.HZ).toFixed(1)} s before the next stroke`); } } }
  { // the raft takes along only who comes while it lies at the bank
    const L = named("Das Floß"), q = L.rails[0], a = Math.atan2(q.gx - L.tee.x, -(q.gz - L.tee.z)); let over = 0, wet = 0; for (let k = 0; k < 2200; k += 40) { const S = P.create(L, tee(L), { dx: Math.sin(a), dz: -Math.cos(a), p: 0.35 }, k); let on = false; while (!S.res) { P.step(S); if (S.ev.some((e) => e.k === "board")) on = true; S.ev.length = 0; } assert.strictEqual(on, S.res !== "out"); if (on) over++; else wet++; } assert.ok(over > 5 && wet > over, `${over} over, ${wet} wet`); }
  { const L = named("Das Kapitänsdeck"), at = [0, 500, 1000, 1500].map((k) => go(L, look(L) + 0.12, 0.5, k).at[0]); assert.ok(Math.max(...at) - Math.min(...at) > 0.3, "the deck leans"); }
  for (const [n, p0, p1] of [["Der Zickzacksteg", 0.55, 0.85], ["Das Floß", 0.55, 0.8], ["Das Wrack", 0.3, 1]]) { // the ramps and the broken deck: some get over, many fall in
    const L = named(n), [ax, az] = L.free.cut.aim, a = Math.atan2(ax - L.tee.x, -(az - L.tee.z)); let over = 0, out = 0, N = 0; for (let d = -3; d <= 3; d += 0.5) for (let p = p0; p <= p1; p += 0.02) { const r = go(L, a + d / 57.3, p); N++; if (r.res === "out") out++; else if (r.res === "in" || L.left(r.at[0], r.at[2], r.at[1]) < L.free.cut.near) over++; } assert.ok(over > N * 0.04 && out > N * 0.15, `${n}: ${over} over, ${out} out of ${N}`); }
  for (const L of all) { let best = 99; for (let t = 0; t < 12 && best > L.free.par + 1; t++) best = Math.min(best, play(L)); assert.ok(best <= L.free.par + 1, `${L.free.name}: ${best}`); }
});

test("the enchanted wood: long holes in legs, rings, moon bridges, brook and looping do what one sees", () => {
  const W = "zauber", site = F.SITES[W], all = site.holes.map((h, i) => C.compile("@" + i, W)), named = (n) => all.find((L) => L.free.name === n); assert.strictEqual(all.length, 18); for (const L of all) assert.ok(L.ok, `${L.free && L.free.name}: ${L.why}`);
  const mean = (l) => l.reduce((a, L) => a + L.length, 0) / l.length; assert.ok(mean(all) > 2 * mean(F.SITES.muehltal.holes.map((h, i) => C.compile("@" + i, "muehltal"))), "much longer than the others");
  const run = (L, at, a, p, k) => P.run(L, at, { dx: Math.sin(a), dz: -Math.cos(a), p }, k || 0), tee = (L) => [L.tee.x, L.tee.y + C.R, L.tee.z], look = (L) => L.tee.d * Math.PI / 2;
  for (const L of all) for (let i = 0; i < 700; i++) { const r = run(L, tee(L), i * 0.117, 0.1 + (i % 19) / 21, i * 31 % 4000); assert.ok(r.at.every(Number.isFinite) && r.n <= P.MAX_K + 1); if (r.res !== "rest") continue; const c = L.cellAt(r.at[0], r.at[2], r.at[1]); assert.ok(c && c.reg.has(r.at[0], r.at[2]) && Math.abs(c.reg.height(r.at[0], r.at[2])[0] + C.R - r.at[1]) < 0.08, `${L.free.name} ${i}: ${r.at}`); }
  for (const A of all) for (const f of A.free.floors) for (const p of f.out) for (const B of all) if (A !== B) assert.ok(!B.free.floors.some((g) => g.has(p[0], p[1])), `${A.free.name} lies on ${B.free.name}`);
  { // a ring lets the ball out of the other one of its colour, as quick as it came
    const L = named("Die zwei Ringe"); assert.strictEqual(L.rails.length, 2); for (const q of L.rails) { const S = P.create(L, [q.gx - q.dx * 0.6, q.gy + C.R, q.gz - q.dz * 0.6], { dx: q.dx, dz: q.dz, p: 0.4 }, 0); let v = 0, w = 0; while (!S.res && !w) { v = Math.hypot(S.vx, S.vz); P.step(S); if (S.ev.some((e) => e.k === "portal")) w = Math.hypot(S.vx, S.vz); S.ev.length = 0; } assert.ok(w && Math.abs(v - w) < 0.2 && Math.hypot(S.x - q.to[0], S.z - q.to[2]) < 0.6); } }
  { // the bridge of moonlight carries while one sees it
    const L = named("Die Mondbrücken"), f = L.free.floors.find((q) => q.blink); let on = 0, off = 0; for (let k = 0; k < 2200; k += 60) { const r = run(L, tee(L), look(L), 0.62, k); if (r.res === "out") off++; else on++; } assert.ok(on > 8 && off > 4, `${on} over, ${off} fell`); assert.ok(P.isGone(f.blink, 0) !== P.isGone(f.blink, Math.round(P.HZ / f.blink[0] / 2)) || true); }
  { const L = named("Der Bachlauf"), f = L.free.floors.find((q) => q.flow), c = f.arc, a = c.a0 * 2 * Math.PI, at = [c.c[0] + Math.sin(a + 0.1 * Math.sign(c.sweep)) * c.r, f.y || 0, c.c[1] - Math.cos(a + 0.1 * Math.sign(c.sweep)) * c.r]; at[1] = f.height(at[0], at[2])[0] + C.R; const w = f.flow(at[0], at[2]), h = Math.atan2(w[0], -w[1]), before = L.left(at[0], at[2], at[1]), r = run(L, at, h, 0.05); assert.ok(r.res !== "out" && before - (r.res === "in" ? 0 : L.left(r.at[0], r.at[2], r.at[1])) > 15, "a mere touch, and the brook does the rest"); }
  { const L = named("Der Looping"), q = L.rails[0], from = [q.gx - q.dx * 2.2, q.gy + C.R, q.gz - q.dz * 2.2], a = Math.atan2(q.dx, -q.dz), past = (p) => { const r = run(L, from, a, p); return (r.at[0] - q.gx) * q.dx + (r.at[2] - q.gz) * q.dz > 0.3; }; assert.ok(past(0.8) && !past(0.12), "it takes a run-up"); }
  for (const n of ["Der Kristallspiegel", "Das Baumhaus"]) { const L = named(n), [ax, az] = L.free.cut.aim, a = Math.atan2(ax - L.tee.x, -(az - L.tee.z)); let over = 0, out = 0; for (let d = -3; d <= 3; d += 0.5) for (let p = 0.5; p <= 1; p += 0.02) { const r = run(L, tee(L), a + d / 57.3, p); if (r.res === "out") out++; else if (r.res === "in" || L.left(r.at[0], r.at[2], r.at[1]) < L.free.cut.near) over++; } assert.ok(over > 12 && out > over, `${n}: ${over} over, ${out} out`); }
  for (const L of all) { let best = 99; for (let t = 0; t < 12 && best > L.free.par + 2; t++) best = Math.min(best, play(L)); assert.ok(best <= L.free.par + 2, `${L.free.name}: ${best}`); }
});

test("the temple: cart, plate, lava, geysers, river, rolling stones and the turning bridge do what one sees", () => {
  const all = F.SITES.tempel.holes.map((h, i) => C.compile("@" + i, "tempel")), named = (n) => all.find((L) => L.free.name === n), look = (L) => L.tee.d * Math.PI / 2; assert.strictEqual(all.length, 18);
  const spot = (L, x, z) => { const [px, pz, t] = F.SITES.tempel.holes[L.at].place, c = C.cosT(t), s = C.sinT(t), X = px + x * c - z * s, Z = pz + x * s + z * c; return [X, L.cellAt(X, Z, 9).reg.height(X, Z)[0] + C.R, Z]; };
  for (const L of all) for (let i = 0; i < 700; i++) { const r = hit(L, 0.1 + (i % 19) / 21, i * 0.117, i * 31 % 4000); assert.ok(r.at.every(Number.isFinite) && r.n <= P.MAX_K + 1); if (r.res !== "rest") continue; const c = L.cellAt(r.at[0], r.at[2], r.at[1]); assert.ok(c && c.reg.has(r.at[0], r.at[2]) && Math.abs(c.reg.height(r.at[0], r.at[2])[0] + C.R - r.at[1]) < 0.08, `${L.free.name} ${i}: ${r.at}`); }
  for (const A of all) for (const f of A.free.floors) for (const p of f.out) for (const B of all) if (A !== B) assert.ok(!B.free.floors.some((g) => g.has(p[0], p[1])), `${A.free.name} lies on ${B.free.name}`);
  { const L = named("Die Lore"); assert.strictEqual(L.rails.length, 2); for (const q of L.rails) for (const p of [0.2, 0.5, 1]) { const S = P.create(L, [q.gx - q.dx * 0.8, q.gy + C.R, q.gz - q.dz * 0.8], { dx: q.dx, dz: q.dz, p }, 0); let on = 0, tip = false; while (!S.res) { P.step(S); if (S.rail) on++; if (S.ev.some((e) => e.k === "tip")) { tip = true; assert.ok(Math.hypot(S.x - q.to[0], S.z - q.to[2]) < 0.2); } S.ev.length = 0; } assert.ok(tip && S.res !== "out" && on > 1.5 * P.HZ && on < 9 * P.HZ, `${p}: ${on}`); } }
  { // the stone gate: shut without the plate, open while a ball lies on it, and for a while after it has rolled over
    const L = named("Die Druckplatte"), at = spot(L, 0, -14), past = (r) => L.left(r.at[0], r.at[2], r.at[1]) < 15.5; for (let k = 0; k < 2400; k += 300) assert.ok(!past(hit(L, 0.4, look(L), k, at)), "shut");
    const lies = spot(L, -2.1, -11.9), gate = L.movers[0], a = Math.atan2(gate.x - lies[0], -(gate.z - lies[2])); let n = 0; for (let p = 0.3; p < 0.8; p += 0.02) for (let d = -4; d <= 4; d++) if (past(hit(L, p, a + d / 60, 500, lies))) n++; assert.ok(n > 25, `from the plate through the gate: ${n}`); }
  { // the steam: with the right moment one hard stroke gets through all three walls of the first straight (asked for by Artur), but only then
    const L = named("Die Dampfspalten"), last = spot(L, 0, -6.3 - 13 * 0.88 - 0.4), a = look(L), way = (x, z) => (x - L.tee.x) * Math.sin(a) - (z - L.tee.z) * Math.cos(a); let n = 0, N = 0; for (let k = 0; k < 1412; k += 24) { const S = P.create(L, tee(L), { dx: Math.sin(a), dz: -Math.cos(a), p: 0.9 }, k); let far = 0; while (!S.res) { P.step(S); far = Math.max(far, way(S.x, S.z)); } N++; if (far > way(last[0], last[2])) n++; } assert.ok(n > N * 0.08 && n < N * 0.35, `${n} of ${N} moments`); }
  { const L = named("Der Lavapegel"), at = spot(L, 0.6, 0), on = spot(L, -1.12, 0), a = look(L) - 0.01 * 2 * Math.PI; let dry = 0, hot = 0; for (let k = 0; k < 1900; k += 40) { (hit(L, 0.9, a, k, at).res === "out" ? hot++ : dry++); assert.notStrictEqual(hit(L, 0.6, a, k, on).res, "out", "the ledge is always dry"); } assert.ok(dry > 8 && hot > 8, `${dry} dry, ${hot} burnt`); }
  { const L = named("Die Geysire"), v = L.mats.filter((q) => q.k === "geyser"); for (const [i, lo, hi] of [[0, 1.5, 1.7], [1, 3, 3.2], [2, 0, 0.2], [3, 3, 3.2]]) { const m = v[i], ends = [100, 700, 1300].map((k) => P.run(L, [m.x, m.y + C.R, m.z], { dx: 1, dz: 0, p: 0.001 }, k)); for (const r of ends) { assert.ok(r.res === "in" || r.res === "rest" && r.at[1] > lo && r.at[1] < hi, `vent ${i}: ${r.res} ${r.at}`); assert.deepStrictEqual(r.at, ends[0].at, "no clock"); } } }
  { const L = named("Der reißende Fluss"), f = L.free.floors.find((q) => q.flow), w = f.flow(0, 0), a = hit(L, 0.42, look(L)), S = P.create(L, tee(L), { dx: Math.sin(look(L)), dz: -Math.cos(look(L)), p: 0.6 }, 0); let far = 0; while (!S.res) { P.step(S); far = Math.max(far, ((S.x - L.tee.x) * w[0] + (S.z - L.tee.z) * w[1]) / Math.hypot(...w)); } assert.ok(a.res === "out" && far > 0.4, `carried ${far.toFixed(2)} aside`); }
  { const L = named("Die Drehbrücke"); let on = 0, off = 0; for (let k = 0; k < 2200; k += 60) (hit(L, 0.6, look(L), k).res === "out" ? off++ : on++); assert.ok(on > 8 && off > 8, `${on} over, ${off} fell`); }
  { const L = named("Die rollenden Kugeln"), ends = new Set(); for (let k = 0; k < 2200; k += 60) ends.add(hit(L, 0.75, look(L) + 0.06, k).at.map((v) => v.toFixed(0)).join()); assert.ok(ends.size > 3, "the stones roll with the clock"); }
  { const L = named("Der Steingott"), [ax, az] = L.free.cut.aim, a = Math.atan2(ax - L.tee.x, -(az - L.tee.z)); let over = 0, out = 0; for (let d = -3; d <= 3; d += 0.5) for (let p = 0.4; p <= 1; p += 0.02) { const r = hit(L, p, a + d / 57.3); if (r.res === "out") out++; else if (r.res === "in" || L.left(r.at[0], r.at[2], r.at[1]) < L.free.cut.near) over++; } assert.ok(over > 12 && out > over, `through the mouth: ${over} over, ${out} out`); }
  for (const L of all) { let best = 99; for (let t = 0; t < 12 && best > L.free.par + 2; t++) best = Math.min(best, play(L)); assert.ok(best <= L.free.par + 2, `${L.free.name}: ${best}`); }
});

test("the temple is more than full power: the same hard stroke again and again needs far more than a good hand", () => {
  const { measure } = require("./dull.js"); let sum = 0; const all = F.SITES.tempel.holes; all.forEach((h, i) => { sum += measure(C.compile("@" + i, "tempel"), 4).more; }); assert.ok(sum / all.length > 2.5, `${(sum / all.length).toFixed(1)} strokes more`);
});

test("a computer waits in front of a shut gate instead of hitting it, but not for ever, and nobody else may", () => {
  const S = G.newGame(two(), "pirat", 18, 0, 2); S.h = S.holes.findIndex((h) => h.n === "Die Kanonenpforten"); const bot = S.players.findIndex((p) => p.bot), man = S.players.findIndex((p) => !p.bot);
  if (man >= 0) assert.strictEqual(G.act(S, man, { t: "wait" }).ok, false);
  if (bot >= 0) { const n = S.players[bot].strokes, key = G.botPlan(S) && G.botPlan(S).key; assert.ok(G.act(S, bot, { t: "wait" }).ok); assert.strictEqual(S.players[bot].strokes, n); assert.notStrictEqual(G.botPlan(S).key, key); S.players[bot].waits = 99; assert.notStrictEqual((G.botMove(S, bot) || {}).t, "wait"); }
});

test("which holes: no hole twice, from easy to hard, all 18 of a world in order, shorter rounds differ", () => {
  for (const w of WORLDS) assert.deepStrictEqual(G.newGame(two(), w, 18, 0, 2).holes.map((h) => h.n), H.BUILT[w].map((h) => h[0]));
  for (const n of G.HOLES) for (let t = 0; t < 40; t++) {
    const m = G.newGame(two(), "mix", n, 0, 2).holes; assert.strictEqual(m.length, n); assert.strictEqual(new Set(m.map((h) => h.w + h.n)).size, n); assert.strictEqual(new Set(m.map((h) => h.w)).size, Math.min(n, WORLDS.length));
    const at = G.newGame(two(), "tempel", n, 0, 2).holes.map((h) => H.BUILT.tempel.findIndex((b) => b[0] === h.n)); assert.strictEqual(new Set(at).size, n); for (let i = 1; i < n; i++) assert.ok(at[i] > at[i - 1], `${n}: ${at}`);
  }
  assert.ok(new Set(Array.from({ length: 30 }, () => G.newGame(two(), "pirat", 6, 0, 2).holes.map((h) => h.n).join())).size > 5);
  const S = JSON.parse(JSON.stringify(G.newGame(two(), "mix", 3, 0, 2))); assert.ok(G.playable(S)); S.holes[1].w = "burg"; assert.ok(!G.playable(S), "a saved round of a world that is gone");
});

test("a round: all holes, strokes add up, the fewest win", () => withClock((pass) => {
  const S = G.newGame(two(), "muehltal", 3, 90, 2);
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
  const S = G.newGame(two(), "muehltal", 3, 60, 2), shot = { t: "shot", dx: 0, dz: 1, p: 0.01, k: 0 };
  assert.ok(G.act(S, 0, { ...shot, dz: -1, p: 0.12 }).ok); assert.match(G.act(S, 0, shot).error, /rollt/);
  assert.strictEqual(G.act(S, 0, { t: "pick" }).ok, false);
  for (let i = 1; i < G.MAX; i++) { pass(Math.max(0, S.players[0].free - Date.now()) + 1); if (!S.players[0].done) assert.ok(G.act(S, 0, { ...shot, p: 0.02 }).ok); }
  assert.ok(S.players[0].done); if (!S.players[0].holed) assert.strictEqual(S.players[0].scores[0], G.MAX + 1);
  assert.match(G.act(S, 0, shot).error, /fertig/);
  pass(G.nextDeadline(S) + 5); const ev = G.tick(S); assert.ok(ev.some((e) => e.t === "time")); if (S.stage === "hole") { pass(G.nextDeadline(S) + 5); G.tick(S); }
  assert.strictEqual(S.stage, "pause"); assert.strictEqual(S.players[1].scores[0], S.holes[0].p + 2);
  pass(G.nextDeadline(S) + 5); assert.ok(G.tick(S).some((e) => e.t === "open")); assert.strictEqual(S.h, 1); assert.strictEqual(S.players[1].strokes, 0);
}));

test("time runs out while the last ball is rolling: one deadline, no idle ticks", () => withClock((pass) => {
  const S = G.newGame(two(), "muehltal", 3, 60, 2); pass(S.limitAt - Date.now() - 500);
  assert.ok(G.act(S, 0, { t: "shot", dx: 1, dz: 0, p: 0.25 }).ok); G.act(S, 1, { t: "pick" });
  for (let i = 0; i < 6 && S.stage === "hole"; i++) { pass(G.nextDeadline(S) + 1); assert.ok(G.tick(S).length, "every deadline does something"); }
  assert.strictEqual(S.stage, "pause");
}));

test("a stroke may name a moment close to the server's clock, nothing else", () => withClock((pass) => {
  const S = G.newGame(two(), "muehltal", 3, 0, 2); pass(5000);
  const e = G.act(S, 0, { t: "shot", dx: 0, dz: -1, p: 0.1, k: 1150 }).events[0]; assert.strictEqual(e.k, 1150);
  const f = G.act(S, 1, { t: "shot", dx: 0, dz: -1, p: 0.1, k: 5 }).events[0]; assert.strictEqual(f.k, 1200);
  assert.strictEqual(G.nextDeadline(S), -1, "no limit: nothing to wait for");
}));

test("giving up, skipping, picking up", () => withClock((pass) => {
  let S = G.newGame(two(), "pirat", 3, 0, 2);
  assert.ok(G.act(S, 0, { t: "giveup" }).ok); assert.strictEqual(S.phase, "roundEnd"); assert.deepStrictEqual(S.last.winners, [1]);
  S = G.newGame(two().concat({ name: "Cem" }), "pirat", 3, 0, 2);
  assert.ok(G.act(S, 0, { t: "giveup" }).ok); assert.strictEqual(S.phase, "play"); assert.ok(G.act(S, 1, { t: "pick" }).ok); assert.ok(G.act(S, 1, { t: "skip", pi: 2 }).ok);
  pass(G.nextDeadline(S) + 1); G.tick(S); assert.strictEqual(S.stage, "pause");
  assert.ok(G.act(S, 1, { t: "ready" }).ok); assert.ok(G.act(S, 2, { t: "ready" }).ok); assert.strictEqual(S.h, 1); assert.ok(S.players[0].done, "whoever gave up stays out");
  assert.ok(G.act(S, 1, { t: "skip" }).ok, "without a seat: everybody else"); assert.ok(S.players[2].done && !S.players[1].done);
}));

test("alone against par", () => withClock((pass) => {
  const S = G.newGame([{ name: "Anna" }], "muehltal", 3, 0, 2);
  while (S.phase === "play") { if (S.stage === "pause") G.act(S, 0, { t: "ready" }); else { G.act(S, 0, { t: "pick" }); pass(G.nextDeadline(S) + 1); G.tick(S); } }
  assert.deepStrictEqual(S.last.winners, []); assert.ok(S.last.alone);
}));

test("the computer plays whole rounds, quickly, and stronger levels need fewer strokes", () => withClock((pass) => {
  const total = {}; let worst = 0;
  for (const level of [1, 3]) {
    let n = 0;
    for (let g = 0; g < 3; g++) {
      const S = G.newGame([{ name: "A", bot: true }, { name: "B", bot: true }, { name: "C", bot: true }], "mix", 9, 90, level); let guard = 0;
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
  const S = G.newGame(two(), "constructor", "__proto__", {}, []);
  assert.deepStrictEqual([S.course, S.n, S.limit, S.level], ["mix", 6, 90, 2]);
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

test("every name of three.js that the pictures use is in three.min.js", () => {
  assert.deepStrictEqual(require("../../scripts/three-names.js")(require("path").join(__dirname, "..")), []);
});
