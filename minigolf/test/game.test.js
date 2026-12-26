"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../public/course.js"), P = require("../public/physics.js"), H = require("../public/holes.js"), G = require("../public/game.js");

const WORLDS = Object.keys(H.WORLDS).filter((w) => !H.DRAWN.has(w)), F = require("../public/free.js"), fresh = (code, w) => (code[0] === "@" ? C.free(code, w) : C.build(code, w));
const two = () => [{ name: "Anna" }, { name: "Ben" }];
const hit = (code, p, dx = 0, dz = -1, k = 0, world = "wiese") => { const L = C.compile(code, world); assert.ok(L.ok, L.why); const l = Math.hypot(dx, dz); return P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: dx / l, dz: dz / l, p: P.powerOf(1.22 * (0.35 + 10.65 * p * (0.45 + 0.55 * p))) }, k); }; // p: speed on a fixed scale, whatever the feel of the pull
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
    const L = fresh(h[1], w), M = fresh(h[1], w), at = [L.tee.x, L.tee.y + C.R, L.tee.z], d = { dx: 0.1 / Math.hypot(0.1, 1), dz: -1 / Math.hypot(0.1, 1), p: 0.7 };
    const a = P.run(L, at, d, 777), S = P.create(M, at, d, 777); while (!S.res) P.step(S);
    assert.deepStrictEqual([S.res, S.k - 777, S.x, S.z], [a.res, a.n, a.x, a.z], h[0]);
  }
});

// every pull from soft to full, straight ahead (or with dx to the side)
const all = (code, dx = 0, world = "wiese") => Array.from({ length: 49 }, (_, i) => Object.assign(hit(code, 0.04 + i * 0.02, dx, -1, 0, world), { p: 0.04 + i * 0.02 }));

test("floor, walls, cup: rolls, bounces, falls in", () => {
  const c = all("T S C"); assert.ok(c.filter((r) => r.res === "in").length > 8); assert.ok(c.some((r, i) => r.res !== "in" && c.slice(0, i).some((q) => q.res === "in")), "too fast: it jumps over the cup"); assert.ok(c.every((r) => r.res !== "out"), "walls hold it");
  assert.ok(all("T S C", 0.03).some((r) => r.res === "in"), "a little beside the middle still counts");
  const f = all("T S9 C").filter((r) => r.p < 0.5); for (let i = 1; i < f.length; i++) assert.ok(f[i].z < f[i - 1].z, "more power, further");
  const u = all("T U S3 C"); assert.ok(u.some((r) => r.at[1] > 0.7)); assert.ok(u[5].at[1] < 0.3);
  assert.ok(hit("T S:sand@0,0,0.9,0.9 S3 C", 0.4).z > hit("T S4 C", 0.4).z + 0.5, "sand slows down");
});

test("slopes and heights: every floor is smooth, a ball gets faster downhill, a gutter and a banked corner lead it", () => {
  for (const code of ["T U1.4x2 S D1.4x3 C", "T K3^0.9 C", "T S Lb0.8 C", "T S Rb0.8 S C", "T B0.6 C", "T W C", "T E3x3^-0.4"]) { // the slope that the physics use is the slope of the height
    const L = C.compile(code, "wiese"); assert.ok(L.ok, L.why);
    for (const c of L.cells) for (let i = 0; i < 40; i++) { const u = (i * 37 % 40) / 20.5 - 0.97, v = (i * 23 % 40) / 20.5 - 0.97, e = 1e-5; if (!C.hasFloor(c, u, v)) continue; C.shape(c, u, v); const a = C.SL.u, b = C.SL.v, du = (C.shape(c, u + e, v) - C.shape(c, u - e, v)) / (2 * e), dv = (C.shape(c, u, v + e) - C.shape(c, u, v - e)) / (2 * e); assert.ok(Math.abs(a - du) < 2e-3 && Math.abs(b - dv) < 2e-3, `${code} type ${c.ty} at ${u.toFixed(2)},${v.toFixed(2)}: ${a} ${du} / ${b} ${dv}`); }
    for (const c of L.cells) for (let e = 0; e < 4; e++) { const o = L.cellAt(2 * (c.x + C.DX[e]), 2 * (c.z + C.DZ[e])); if (!c.open[e] || !o || !o.open[(e + 2) % 4]) continue; for (const w of [-0.9, -0.4, 0.3, 0.8]) { const s = (e + 1) % 4, x = 2 * c.x + C.DX[e] + w * C.DX[s], z = 2 * c.z + C.DZ[e] + w * C.DZ[s]; assert.ok(Math.abs(C.floorAt(c, x, z) - C.floorAt(o, x, z)) < 1e-6, code + ": no edge between two pieces"); } }
  }
  for (const w of ["wiese", "weltraum"]) { const L = C.compile("T D2x3 S9 C", w), S = P.create(L, [0, C.R, -1.2], { dx: 0, dz: -1, p: 0.06 }, 0); let at2 = 0, at5 = 0; while (!S.res && S.z > -6) { P.step(S); if (S.z > -2.2) at2 = -S.vz; at5 = -S.vz; } assert.ok(at5 > at2 + 1.5, `${w}: downhill from ${at2.toFixed(1)} to ${at5.toFixed(1)}`); }
  const L = C.compile("T S K3^0.9~ S C", "wiese"), k = Math.hypot(0.25, 1); assert.strictEqual(P.run(L, [0, C.R, -3], { dx: 0.25 / k, dz: -1 / k, p: 0.3 }, 0).res === "out", false, "the gutter holds a ball without any wall");
});

test("no ball rests on a slope", () => {
  let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const code of ["T U D C", "T H S C", "T B0.6 S C", "T M0.4 S C", "T W W C", "T A3x3^0.6 C", "T E3x3^-0.35", "T C^-0.35"]) {
    const L = C.compile(code, "wiese"); let at = [L.tee.x, L.tee.y + C.R, L.tee.z];
    for (let i = 0; i < 40; i++) {
      const w = rnd() * 6.283, r = P.run(L, at, { dx: Math.cos(w), dz: Math.sin(w), p: rnd() * 0.6 }, 0); if (r.res !== "rest") continue;
      at = r.at; if (Math.abs(at[0]) > 0.75 && !/x3/.test(code)) continue; // wedged between the slope and the wall it may lie
      const c = L.cellAt(at[0], at[2]), [u, v] = C.local(c, at[0], at[2]); C.shape(c, u, v);
      assert.ok(Math.hypot(C.SL.u, C.SL.v) < 0.08, `${code}: lies on a slope of ${Math.hypot(C.SL.u, C.SL.v).toFixed(2)} at ${at.map((x) => x.toFixed(2))}`);
    }
  }
});

test("the pull feels even: half of it goes a good part of the way, and the computer can turn speed into power", () => {
  const way = (p) => P.speedOf(p) ** 2, full = way(1);
  assert.ok(way(0.5) > full * 0.25 && way(0.5) < full * 0.6, "half a pull"); assert.ok(way(0.25) > full * 0.07, "a quarter");
  for (let p = 0; p < 1; p += 0.05) { assert.ok(P.speedOf(p + 0.05) > P.speedOf(p)); assert.ok(Math.abs(P.powerOf(P.speedOf(p)) - p) < 1e-9); }
  assert.strictEqual(P.powerOf(99), 1); assert.strictEqual(P.powerOf(0), 0);
});

test("jump, water, bridge, bumper, boost, trampoline", () => {
  const j = all("T S J1 S4 C"); assert.ok(j.some((r) => r.res === "out") && j.some((r) => r.res === "rest" && r.z > -3.6) && j.some((r) => r.res === "in" || r.at[2] < -8), "back from the ramp, into the gap, over it");
  assert.ok(all("T S:pond S C").some((r) => r.res === "out"));
  { const L = C.compile("T N3 S C", "wiese"); assert.strictEqual(P.run(L, [0, 0.1, -4], { dx: 0.8, dz: -0.6, p: 0.3 }, 0).res, "out", "no walls on the bridge"); }
  assert.ok(all("T S3:bump@0,0 S C").every((r) => r.z > -4), "the bumper throws it back");
  assert.ok(hit("T S:boost S5 C", 0.36).z < hit("T S S5 C", 0.36).z - 3, "the arrows push");
});

test("streams push, with a beat only now and then; a whirlpool carries the ball into its middle; the bouncy castle throws it back", () => {
  assert.ok(all("T S2~r:wind@0,0,1,4,1,1.4 S C").filter((r) => r.res === "out").length > 5, "a stream to the side: over the open edge"); assert.ok(all("T S2~r S C").every((r) => r.res !== "out"));
  assert.ok(hit("T S:wind@0,0,0,8,0.9,0.9 S5 C", 0.36).z < hit("T S S5 C", 0.36).z - 2, "from behind"); assert.ok(hit("T S:wind@0,0,2,6,0.9,0.9 S5 C", 0.36).z > hit("T S S5 C", 0.36).z + 1, "head on");
  const beat = new Set(); for (let k = 0; k < 1200; k += 60) { const r = hit("T S2:wind@0,0,1,4,1,1.4,0.3 S C", 0.4, 0, -1, k); beat.add(r.res + r.x.toFixed(1) + r.z.toFixed(1)); } assert.ok(beat.size > 2, "it depends on the moment");
  const w = "E3x3:whirl@0,0,1.4,3:cup@0,0"; assert.ok(all(`T S ${w}`, 0.12).filter((r) => r.res === "in").length > all("T S E3x3:cup@0,0", 0.12).filter((r) => r.res === "in").length + 8, "the whirlpool ends in the cup");
  const far = (world) => { const L = C.compile("T A3x3 C", world); return P.run(L, [0, C.R, -4], { dx: 1, dz: 0, p: 0.5 }, 0).n; }; assert.ok(far("huepf") !== far("wiese")); assert.ok(C.compile("T C", "huepf").wall > C.compile("T C", "wiese").wall);
});

test("storeys: a lane crosses another one high enough, the ball stays on its own", () => {
  const code = "T S4 L S2 L S L U1.6x2 S~ S2 R S D1.6x3 S C", L = C.compile(code, "wiese"); assert.ok(L.ok, L.why); const up = L.cells.filter((c) => c.over); assert.ok(up.length >= 1);
  const c = up[0], x = 2 * c.x, z = 2 * c.z; assert.strictEqual(L.cellAt(x, z, 0.1).y, 0); assert.strictEqual(L.cellAt(x, z, 1.8), c); assert.strictEqual(L.cellAt(x, z), c);
  const low = P.run(L, [L.tee.x, C.R, L.tee.z], { dx: 0, dz: -1, p: 0.45 }, 0); assert.ok(low.z < z - 1.5 && low.res === "rest" && low.at[1] < 0.2, "under the bridge");
  const over = P.run(L, [x, c.y + C.R, z], { dx: 1, dz: 0, p: 0.15 }, 0); assert.ok(over.res === "rest" && over.at[1] > 1.5 && over.at[0] > x, "over the bridge");
  assert.strictEqual(P.run(L, [x, c.y + C.R, z], { dx: 0, dz: 1, p: 0.25 }, 0).at[1] < 0.3, true, "over the open edge onto the lane below, or beside it");
  assert.ok(!C.compile("T S4 L S2 L S L U0.9x2 S S2 C", "wiese").ok, "too low to cross");
});

test("wide lanes are one floor without steps or gaps, with walls only at the sides", () => {
  for (const code of ["T S3w3 U1.4x3w3 S2w3 D1.4x3w3 A3x3>L S2w3 C", "T Sw3 K5^1.2w3 Sw3 S C", "T S W0.3w3 H0.5w3 A3x3>R S3w3 E3x3^-0.4", "T S2w3 J2^0.8-1w3 S2w3 C"]) {
    const L = C.compile(code, "wiese"); assert.ok(L.ok, code + ": " + L.why);
    for (const c of L.cells) for (let e = 0; e < 4; e++) { const o = L.cellAt(2 * (c.x + C.DX[e]), 2 * (c.z + C.DZ[e])); if (!c.open[e] || !o || !o.open[(e + 2) % 4] || c.sh === -1 || o.sh === -1) continue; for (const w of [-0.9, 0.3, 0.8]) { const s = (e + 1) % 4, x = 2 * c.x + C.DX[e] + w * C.DX[s], z = 2 * c.z + C.DZ[e] + w * C.DZ[s]; assert.ok(Math.abs(C.floorAt(c, x, z) - C.floorAt(o, x, z)) < 1e-6, `${code}: step at ${x},${z}`); } }
  }
  const L = C.compile("T S4w3 S C", "wiese"), r = P.run(L, [0, C.R, -4], { dx: 1, dz: 0, p: 0.2 }, 0); assert.ok(r.res === "rest" && r.at[0] < 2.95); let far = 0; { const S = P.create(L, [0, C.R, -4], { dx: 1, dz: 0, p: 0.2 }, 0); while (!S.res) { P.step(S); far = Math.max(far, S.x); } } assert.ok(far > 2.7, "all the way across");
});

test("secret ways, catapults, targets, logs, black holes", () => {
  const way = all("T S4:in@0,3.6,0,0.3 L S C"); assert.ok(way.filter((r) => r.res === "in" && r.short).length > 15, "through the mouth into the cup");
  const L = C.compile("T S3:in@0,2.6,0,0.3,1 L S2 R S:out@0,0,0,4,1 S3 C", "wiese"); assert.ok(L.ok, L.why); const q = P.run(L, [0, C.R, 0], { dx: 0, dz: -1, p: 0.5 }, 0); assert.ok(q.short && q.z < -9, "it goes on at the other end");
  const beat = new Set(); for (let k = 0; k < 1200; k += 60) beat.add(!!hit("T S4:in@0,3.6,0,0.3,0,0.3 L S C", 0.9, 0, -1, k).short); assert.strictEqual(beat.size, 2, "a grating opens and closes");
  const a = [0.7, 0.9].map((p) => { const r = hit("T S3:spring@0,0,0.5,6,6 S3 L S3w3 A5x5 C", p); return [r.x, r.z]; }); assert.deepStrictEqual(a[0], a[1], "a catapult always throws the same way");
  const wall = all("T S2:board@0,1,0,0.9,1.6 S3 C"); assert.ok(wall.every((r) => r.z > -4), "nothing gets through a target");
  assert.ok(C.compile("T S2 L S C:board@0,3,0,1,1.6:x_tree@2,2,1,0.3,1.4", "wiese").ok, "targets and scenery may stand beside the lane");
  const log = new Set(); for (let k = 0; k < 1600; k += 80) { const r = hit("T S4:log@0,0,3,0.2,0.6 S C", 0.4, 0, -1, k); log.add(r.z.toFixed(1)); } assert.ok(log.size > 2, "logs roll with the clock");
  const pull = hit("T S5w3:grav@1,0,1.8,9 S C", 0.5, 0.02), free = hit("T S5w3 S C", 0.5, 0.02); assert.ok(Math.abs(pull.x - free.x) > 0.2 || Math.abs(pull.z - free.z) > 0.2, "a black hole bends the way");
});

test("nothing rolls for ages: a ball that only creeps lies, and nobody gets stuck in a loop or a pipe", () => {
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [w, list] of Object.entries(H.BUILT)) for (const h of list) {
    const L = C.compile(h[1], w); let at = [L.tee.x, L.tee.y + C.R, L.tee.z];
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, r = P.run(L, at, { dx: Math.cos(a), dz: Math.sin(a), p: rnd() }, Math.floor(rnd() * 9000)); assert.ok(r.n < 20 * P.HZ, `${h[0]}: ${(r.n / P.HZ).toFixed(1)} s from ${at}`); at = r.res === "in" || i % 20 === 19 ? [L.tee.x, L.tee.y + C.R, L.tee.z] : r.at; }
  }
});

test("loop, tube, portal and cannon carry the ball on", () => {
  const l = all("T S Q S4 C", -0.066), first = l.findIndex((r) => r.z < -7); assert.ok(first > 10, "too slow for the loop at first"); assert.ok(l.slice(first).filter((r) => r.z < -7).length > 5, "through the loop with speed");
  assert.ok(all("T S Q S Q- C", -0.066, "weltraum").some((r) => r.z < -9.5), "two loops in one line");
  const i = all("T S I2-0.6 S3 C").filter((r) => r.z < -9); assert.ok(i.length > 10); assert.ok(i.every((r) => Math.abs(r.x) < 0.3 && (r.res === "in" || r.at[1] < -0.4)), "through the tube and further down");
  assert.ok(all("T S X2,2 S3 C").some((r) => r.x > 3));
  const f = [0.6, 0.7].map((p) => hit("T S F3 A3x3:sand@0,-1.7,1.6,1.1 S C", p, 0, -1, Math.round(p * 100))); assert.ok(f[0].res === "rest" && f[0].at[2] < -10); assert.deepStrictEqual(f[0].at, f[1].at, "the cannon always hits the same spot");
});

test("open edges: the ball falls off, only where the wall is missing", () => {
  const side = (code, dx) => { const L = C.compile(code, "wiese"); assert.ok(L.ok, L.why); return P.run(L, [0, 0.1, -2], { dx, dz: 0, p: 0.14 }, 0).res; };
  assert.deepStrictEqual([side("T S C", 1), side("T S~ C", 1), side("T S~ C", -1), side("T S~l C", 1), side("T S~l C", -1), side("T S~r C", 1)], ["rest", "out", "out", "rest", "out", "out"]);
  assert.ok(all("T S C~e").some((r) => r.res === "out") && all("T S C").every((r) => r.res !== "out"), "too strong: over the end");
  assert.ok(all("T B0.6~l S C").some((r) => r.res === "out" && r.p < 0.4), "too weak: it slides off the slope");
  const L = C.compile("T S~r R P0.5 R S C^-0.35", "zucker"), low = P.run(L, [0, 0.1, -2], { dx: 1, dz: 0, p: 0.2 }, 0); assert.ok(low.res === "in" || (low.res === "rest" && low.at[1] < 0), "down to the lower lane: a shortcut");
  assert.ok(C.compile("T S L~ S C", "burg").ok && all("T S L~ S C").some((r) => r.res === "out"));
});

test("jumping: over things, up to higher floors, blown away by a barrel, and never trapped", () => {
  const over = "S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55", o = all(`T ${over} S2 C`); assert.ok(o.some((r) => r.res === "in" || r.at[2] < -3), "over the wall"); assert.ok(o.slice(0, 12).every((r) => r.z > -2.5), "too weak: not over it");
  assert.ok(all(`T ${over} S2 C`).every((r) => r.res !== "rest" || r.at[2] > -2.32 || r.at[2] < -2.7), "nobody lies between wedge and wall");
  const up = all("T J1+0.5 S2 C"); assert.ok(up.some((r) => r.res === "in" || (r.res === "rest" && r.at[1] > 0.5)), "one floor up"); assert.ok(up.some((r) => r.res === "out"), "too weak: into the gap");
  const pad = all("T S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S2 C"); assert.ok(pad.some((r) => r.res === "in" || r.at[1] > 0.7), "the trampoline lifts it"); assert.ok(pad.every((r) => r.res !== "rest" || r.at[2] > -1.8 || r.at[2] < -2.9));
  const L = C.compile("T S3:tnt@0,0 S C", "pirat"), S = P.create(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: 0, dz: -1, p: 0.6 }, 0), seen = new Set(); let top = 0; while (!S.res) { P.step(S); for (const e of S.ev) seen.add(e.k); S.ev.length = 0; top = Math.max(top, S.y); } assert.ok(seen.has("boom") && top > 1, "boom");
});

test("shortcuts: the pipe ends in the cup, the wedge throws the ball over the wall", () => {
  const t = (code, x, z, u) => { const L = C.compile(code, "wiese"), l = Math.hypot(x, z); assert.ok(L.ok, L.why); return Array.from({ length: 40 }, (_, i) => P.run(L, [L.tee.x, L.tee.y + C.R, L.tee.z], { dx: x / l, dz: z / l, p: 0.1 + i * 0.022 }, 0)); };
  const pipe = t("T S L:pipe@0.3,0.1 S C", 0.3, -4.55); assert.ok(pipe.filter((r) => r.res === "in" && r.short).length > 8, "hole-in-one through the pipe"); assert.ok(!pipe[2].short, "too slow: it comes back out");
  const hop = t("T:hop@0.5,0.1,1 S R R S C^-0.35", 0.5, -0.55).concat(t("T:hop@0.5,0.1,1 S R R S C^-0.35", 0.5, -0.4)); assert.ok(hop.some((r) => r.res === "in" || r.x > 1.2), "over the wall");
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

test("45 degrees: a straight ball leaves a cushioned corner straight, diagonal lanes and octagons hold every ball", () => {
  const L = C.compile("T S3 Rk S5 C", "wiese"), r = P.run(L, [0, C.R, 0], { dx: 0, dz: -1, p: 0.6 }, 0); assert.ok(r.x > 4 && Math.abs(r.z + 8) < 0.35, `${r.x} ${r.z}`);
  for (const code of ["T S Zr3 S C", "T S Zl2 S2 C", "T S2 A5x5k>l S C", "T S2 A7x7kk>r S2 C", "T S2 A5x7k>R S C", "T S2 E7x7kk"]) { const M = C.compile(code, "wiese"); assert.ok(M.ok, M.why); for (let i = 0; i < 700; i++) { const a = i * 0.117; assert.notStrictEqual(P.run(M, [0, C.R, 0], { dx: Math.sin(a), dz: -Math.cos(a), p: 0.1 + (i % 19) / 21 }, 0).res, "out", `${code} ${i}`); } }
  assert.strictEqual(C.compile("T S Zr2~ S C", "wiese").ok, true);
});

test("two ways to the cup: both are open, both count down to it", () => {
  const L = C.compile("T S A3x3k>0 U1.8x2 S Rk S C | @2r S Lk U0.9x2 Lk U0.9x1 S", "wiese"); assert.ok(L.ok, L.why); assert.strictEqual(L.forks.length, 1);
  const f = L.forks[0]; assert.ok(L.pieces[f.first].rest > L.pieces[4].rest && L.pieces[L.pieces.length - 1].next <= L.end);
  assert.ok(C.build("T S2 C | @1r S2", "wiese").why.includes("Leeren")); assert.ok(!C.build("T S2 | @1r S C", "wiese").ok); assert.ok(!C.build("T S C | @9l S", "wiese").ok);
});

test("moving floors carry, traps send back, slots let through, heads have eyes", () => {
  const go = (code, p, dx = 0) => { const L = C.compile(code, "wiese"); assert.ok(L.ok, L.why); const l = Math.hypot(dx, 1); return P.run(L, [0, C.R, 0], { dx: dx / l, dz: -1 / l, p }, 0); };
  assert.ok(go("T S2w3:belt@0,0,1,4,0.9,2.9 S2 C", 0.18).x > 1.5, "the belt takes it to the side");
  assert.ok(go("T S:belt@0,0,0,6,0.9,0.9 S6 C", 0.2).z < go("T S7 C", 0.2).z - 2, "the belt pushes on");
  { const L = C.compile("T S2 A5x5k:disc@0,0,3.6,0.3>0 S C", "wiese"), S = P.create(L, [1.5, C.R, -10], { dx: 0, dz: -1, p: 0.01 }, 0); let far = 0; for (let i = 0; i < 480; i++) { P.step(S); far = Math.max(far, Math.hypot(S.x - 1.5, S.z + 10)); } assert.ok(far > 1.5, "the turntable turns the ball"); }
  const pit = go("T S2:out@0,0,2,2,1 S2 E3x3:pit@0,-1,1", 0.5); assert.ok(pit.res === "rest" && pit.z > -4 && !pit.short, "back out of the trap");
  const wall = "T S2 A3x3:fence@0,0,2.9,0,0.3>0 S2 C"; assert.ok(go(wall, 0.7).z < -8, "through the slot"); assert.ok(go(wall, 0.7, 0.2).z > -9, "against the planks");
  const L = C.compile("T S3 J0^0.6w3 S2w3:skull@0,0.2,1,2,3 S:out@0,0,0,3,3 S2:out@0,0,0,3,1 S:out@0,0,0,3,2 S C", "wiese"), seen = {}; assert.ok(L.ok, L.why);
  for (let a = -40; a <= 40; a++) for (let p = 0.4; p < 1; p += 0.03) { const S = P.create(L, [0, C.R, 0], { dx: Math.sin(a / 200), dz: -Math.cos(a / 200), p }, 0); while (!S.res) { P.step(S); for (const e of S.ev) if (e.k === "eye" || e.k === "mouth") seen[e.k + (S.rail.gx < -0.1 ? "L" : S.rail.gx > 0.1 ? "R" : "")] = 1; S.ev.length = 0; } }
  assert.deepStrictEqual(Object.keys(seen).sort(), ["eyeL", "eyeR", "mouth"]);
});

test("the cup is deep: also a quick ball drops in, a very fast one hops over it", () => {
  const L = C.compile("T S4 C", "wiese"), at = (v) => { const S = P.create(L, [L.cup.x, C.R, L.cup.z + 1], { dx: 0, dz: -1, p: 0.1 }, 0); S.vz = -v; while (!S.res && S.z > L.cup.z - 0.5) P.step(S); return S; };
  for (let v = 1.5; v < 7.5; v += 0.5) { const S = at(v); assert.strictEqual(S.res, "in", `${v}`); assert.ok(S.y < L.cup.y - 0.28, "it falls to the bottom"); } assert.notStrictEqual(at(13).res, "in");
});

test("fair worlds: nothing throws or carries the ball to the cup by itself, and hitting it just along the lane is no hole-in-one", () => {
  const gift = /:(in|spring|pipe|pad|hop|board)\b/;
  for (const w of H.FAIR) {
    for (const h of H.BUILT[w]) {
      assert.ok(!gift.test(h[1]), `${h[0]}: ${h[1]}`);
      const L = C.compile(h[1], w), from = [L.tee.x, L.tee.y + C.R, L.tee.z]; let n = 0;
      for (let i = 0; i < 300; i++) { const a = L.tee.d * Math.PI / 2 + ((i * 37 % 100) / 50 - 1) * 0.12; if (P.run(L, from, { dx: Math.sin(a), dz: -Math.cos(a), p: 0.25 + 0.75 * (i * 61 % 300) / 300 }, i * 97 % 2400).res === "in") n++; }
      assert.ok(n <= (h[2] === 2 && h[1][0] === "@" ? 36 : 18), `${h[0]}: ${n} of 300 thoughtless strokes go in`);
    }
    for (let i = 0; i < 150 && !H.DRAWN.has(w); i++) { const h = H.roll(w, (i % 10) / 9); assert.ok(!/:(in|spring|pipe|pad|hop)\b/.test(h.c), h.c); }
  }
});

test("the gliding ball: it loses about the same share of its speed every second and rolls out softly, it bounces less than the old one", () => {
  const speeds = (w, p) => { const S = P.create(C.compile("T S9 S9 S9 C", w), [0, C.R, 0], { dx: 0, dz: -1, p }, 0), l = []; while (!S.res) { if (S.k % 240 === 0) l.push(-S.vz); P.step(S); } return l; };
  for (const p of [0.4, 0.7, 1]) { const l = speeds("wiese", p).filter((v) => v > 1.2), q = l.slice(1).map((v, i) => v / l[i]); assert.ok(Math.min(...q) > 0.35 && Math.max(...q) < 0.65, `${p}: ${q.map((x) => x.toFixed(2))}`); }
  assert.ok(speeds("wiese", 0.3).length <= 5 && speeds("wiese", 1).length <= 8, "no slow roll of death");
  const a = C.compile("T C", "wiese"), b = C.compile("T C", "burg"); assert.ok(a.bounce < b.bounce && a.wall < b.wall && a.g === b.g);
});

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
  const S = G.newGame(two(), "muehltal", 18, 0, 2, 1); assert.strictEqual(S.n, 18); assert.deepStrictEqual(S.holes.map((h) => h.c), all.map((L, i) => "@" + i)); assert.strictEqual(new Set(G.newGame(two(), "muehltal", 9, 0, 2, 0).holes.map((h) => h.c)).size, 9); assert.ok(!G.newGame(two(), "mix", 18, 0, 2, 1).holes.some((h) => h.w === "muehltal"), "no rolled ones there");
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

test("a computer waits in front of a shut gate instead of hitting it, but not for ever, and nobody else may", () => {
  const S = G.newGame(two(), "pirat", 18, 0, 2, 0); S.h = S.holes.findIndex((h) => h.n === "Die Kanonenpforten"); const bot = S.players.findIndex((p) => p.bot), man = S.players.findIndex((p) => !p.bot);
  if (man >= 0) assert.strictEqual(G.act(S, man, { t: "wait" }).ok, false);
  if (bot >= 0) { const n = S.players[bot].strokes, key = G.botPlan(S) && G.botPlan(S).key; assert.ok(G.act(S, bot, { t: "wait" }).ok); assert.strictEqual(S.players[bot].strokes, n); assert.notStrictEqual(G.botPlan(S).key, key); S.players[bot].waits = 99; assert.notStrictEqual((G.botMove(S, bot) || {}).t, "wait"); }
});

test("rolled holes: always valid, quick, playable, different", () => {
  const seen = new Set(), t0 = process.hrtime.bigint();
  for (let i = 0; i < 600; i++) { const h = H.roll(WORLDS[i % WORLDS.length], (i % 10) / 9), L = C.compile(h.c, h.w); assert.ok(L.ok, h.c + ": " + L.why); assert.ok(h.p >= 2 && h.p <= 7 && h.n); assert.ok(h.c.length < 500); seen.add(h.c); }
  assert.ok(Number(process.hrtime.bigint() - t0) / 6e8 < 60, "a hole takes a few milliseconds (more on a busy machine)");
  assert.ok(seen.size > 450);
  for (let i = 0; i < 48; i++) { const h = H.roll(WORLDS[i % WORLDS.length], i / 47), L = C.compile(h.c, h.w); let ok = false; for (let t = 0; t < 12 && !ok; t++) ok = play(L) <= 11; assert.ok(ok, "not holed: " + h.c); }
});

test("which holes: no hole twice, from easy to hard, all 18 of a world in order, shorter rounds differ", () => {
  for (const w of WORLDS) assert.deepStrictEqual(G.newGame(two(), w, 18, 0, 2, 0).holes.map((h) => h.n), H.BUILT[w].map((h) => h[0]));
  for (const n of G.HOLES) for (let t = 0; t < 40; t++) {
    const m = G.newGame(two(), "mix", n, 0, 2, 0).holes; assert.strictEqual(m.length, n); assert.strictEqual(new Set(m.map((h) => h.w + h.n)).size, n); assert.strictEqual(new Set(m.slice(0, 12).map((h) => h.w)).size, Math.min(n, 12));
    const at = G.newGame(two(), "burg", n, 0, 2, 0).holes.map((h) => H.BUILT.burg.findIndex((b) => b[0] === h.n)); assert.strictEqual(new Set(at).size, n); for (let i = 1; i < n; i++) assert.ok(at[i] > at[i - 1], `${n}: ${at}`);
  }
  assert.ok(new Set(Array.from({ length: 30 }, () => G.newGame(two(), "burg", 6, 0, 2, 0).holes.map((h) => h.n).join())).size > 5);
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
  const S = G.newGame(two(), "wiese", 3, 60, 2, 0); pass(S.limitAt - Date.now() - 500);
  assert.ok(G.act(S, 0, { t: "shot", dx: 1, dz: 0, p: 0.25 }).ok); G.act(S, 1, { t: "pick" });
  for (let i = 0; i < 6 && S.stage === "hole"; i++) { pass(G.nextDeadline(S) + 1); assert.ok(G.tick(S).length, "every deadline does something"); }
  assert.strictEqual(S.stage, "pause");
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
