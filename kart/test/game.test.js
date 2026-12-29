"use strict";
const test = require("node:test"), assert = require("node:assert");
const K = require("../public/track.js"), Tr = require("../public/tracks2.js"), Rc = require("../public/race.js"), Game = require("../public/game.js");

// a clock the tests can push forward
const real = Date.now.bind(Date); let skew = 0; Date.now = () => real() + skew;
const P = (...bots) => bots.map((b, i) => ({ name: "ABCDEFGH"[i], bot: !!b }));
const bots = (n, lv, kart) => Array.from({ length: n }, () => ({ kart: kart || "flitzer", lv: lv || 2, bot: true }));
// one race of computers to its end; watch(e, R) sees every event
function drive(o, players, watch, secs = 420) { const R = Rc.create(players, { cls: 2, laps: 1, seed: 7, ...o }); R.t = -0.05; for (let i = 0; i < secs * 60 && !R.over; i++) { R.step({}); for (const e of R.out) if (watch) watch(e, R); R.out.length = 0; } return R; }
function finish(S) { for (let i = 0; i < 200000 && S.phase !== "roundEnd"; i++) { skew += Math.max(0, Game.nextDeadline(S)) + 30; Game.tick(S); if (S.stage === "pause" || S.stage === "garage") S.players.forEach((p, k) => { if (!p.ready) Game.act(S, k, { t: "ready" }); }); } }

test("tracks: closed, smooth, nothing on the same height crosses, pads and boxes lie on the road", () => {
  assert.strictEqual(Tr.LIST.length, 32); assert.deepStrictEqual(Object.values(Tr.CUPS).flatMap((c) => c.list).sort(), Tr.LIST.slice().sort(), "every track is in one cup");
  for (const id of Tr.LIST) {
    const T = Tr.get(id), M = T.ribs[0]; const lap = T.len / Rc.speedOf(id, 2); assert.ok(lap > 46 && lap < 68, `${id}: a lap of ${lap.toFixed(0)} s`);
    for (let i = 0; i < M.n; i++) {
      const j = (i + 1) % M.n, dot = M.tx[i] * M.tx[j] + M.ty[i] * M.ty[j] + M.tz[i] * M.tz[j]; assert.ok(M.ds[i] > 0.3 && M.ds[i] < 2.2, `${id}: gap of ${M.ds[i]} at ${i}`); assert.ok(dot > 0.98, `${id}: kink at ${M.s[i].toFixed(0)}`);
      const up = M.ux[i] ** 2 + M.uy[i] ** 2 + M.uz[i] ** 2; assert.ok(Math.abs(up - 1) < 1e-6);
      for (let k = i + 60; k < M.n; k += 9) { const along = Math.min(M.s[k] - M.s[i], M.len - M.s[k] + M.s[i]); if (along < 60 || !M.ground[i] || !M.ground[k] || M.loop[i] || M.loop[k]) continue; const d = Math.hypot(M.x[i] - M.x[k], M.z[i] - M.z[k]); if (d < M.hw[i] + M.hw[k]) assert.ok(Math.abs(M.y[i] - M.y[k]) > 6, `${id}: two pieces run into each other at ${M.s[i].toFixed(0)} and ${M.s[k].toFixed(0)}`); }
    }
    for (const b of T.boxes) { const R = T.ribs[b.r], i = T.idx(R, b.s); assert.ok(R.ground[i] && Math.abs(b.d) < R.hw[i], `${id}: a box beside the road`); }
    for (const p of T.pads) { const R = T.ribs[p.r]; for (const s of [p.s, p.s + p.l]) { const i = T.idx(R, s % R.len); assert.ok(R.ground[i] && Math.abs(p.d) + p.w <= R.hw[i] + 0.5, `${id}: a pad beside the road`); } }
    for (const h of T.hazards) if (h.k !== "roll" && h.k !== "slide") assert.ok(T.ribs[h.r].ground[T.idx(T.ribs[h.r], h.s)], `${id}: ${h.look} over nothing`);
    assert.ok(T.boxes.length >= 12 && T.coins.length >= 15 && T.hazards.length >= 3 && (T.ribs.length >= 2 || T.jumps.length || T.belts.length), id);
  }
  const all = Tr.LIST.map((id) => Tr.get(id).ribs[0]); assert.ok(all.some((M) => M.loop.some(Boolean)), "a loop"); assert.ok(all.filter((M) => M.glide.some(Boolean)).length >= 3, "gliders");
});

test("a place on the track and back again: loops, twists and side ways", () => {
  const o = {}, q = {};
  for (const id of Tr.LIST) { const T = Tr.get(id); T.ribs.forEach((R, r) => { for (let s = 3; s < R.len - 3; s += 7.3) for (const d of [-3, 0, 2.5]) { T.place(r, s, d, 0.4, o); T.frame(r, o.i, o.x, o.y, o.z, q); assert.ok(Math.abs(q.s - s) < 0.7 && Math.abs(q.d - d) < 0.2 && Math.abs(q.h - 0.4) < 0.2, `${id} ribbon ${r} at ${s}: ${q.s} ${q.d} ${q.h}`); } }); }
});

test("computers finish every track in every class, nobody gets lost", () => {
  for (const id of Tr.LIST) for (const cls of [1, 2, 3]) {
    let falls = 0; const R = drive({ track: id, cls, items: 0 }, bots(4), (e) => { if (e[0] === "fall") falls++; });
    assert.ok(R.karts.every((k) => k.fin), `${id} class ${cls}: ${R.karts.map((k) => k.prog.toFixed(0))}`); assert.ok(falls <= 2, `${id} class ${cls}: ${falls} falls`);
    const best = Math.min(...R.karts.map((k) => k.fin)); assert.ok(best > T0(id, cls) * 0.8 && best < T0(id, cls) * 1.35, `${id} class ${cls}: ${best}`);
  }
  function T0(id, cls) { return Tr.get(id).len / Rc.speedOf(id, cls); }
});

test("a better computer is faster, a drift gives a turbo", () => {
  for (const id of ["sonne", "rummel"]) { const t = [1, 2, 3].map((lv) => { let turbo = 0; const R = drive({ track: id, laps: 2, items: 0 }, bots(1, lv), (e) => { if (e[0] === "turbo") turbo++; }); return [R.karts[0].fin, turbo]; }); assert.ok(t[0][0] > t[1][0] && t[1][0] > t[2][0], `${id}: ${t.map((x) => x[0].toFixed(1))}`); assert.ok(t[2][1] >= 4); }
});

test("driving: gas, walls, offroad, a loop upside down, the glider", () => {
  const one = (id) => { const R = Rc.create([{ kart: "flitzer", own: true }], { track: id, cls: 2, laps: 3, items: 0 }); R.t = -0.01; return [R, R.karts[0]]; };
  let [R, k] = one("sonne"); for (let i = 0; i < 150; i++) R.step({ 0: { st: 0, gas: true } }); assert.ok(k.v > 25 && k.v < 31, `speed ${k.v}`);
  for (let i = 0; i < 400; i++) R.step({ 0: { st: -1, gas: true } }); const M = R.T.ribs[0]; assert.ok(Math.abs(k.d) <= M.hw[k.seg] + M.sh[k.seg], "stays inside the walls");
  [R, k] = one("sonne"); R.put(k, 0, 20, 10, 0); k.prog = 20 - R.T.start; for (let i = 0; i < 100; i++) R.step({ 0: { st: 0, gas: true } }); assert.ok(k.rough && k.v < 20, "slow beside the road");
  [R, k] = one("rummel"); const l = R.T.ribs[0].ids.loop1; R.put(k, 0, l.s - 6, 0, 0); k.prog = l.s - 6 - R.T.start; k.v = 27; let low = 1; for (let i = 0; i < 260; i++) { R.step({ 0: { st: 0, gas: true } }); low = Math.min(low, k.uy); } assert.ok(low < -0.9, "upside down in the loop"); assert.ok(k.uy > 0.9 && k.resc === 0 && !k.air, "and out of it again");
  [R, k] = one("sonne"); const f = R.T.ribs[0].ids.flug; R.put(k, 0, f.s - 30, 0, 0); k.prog = f.s - 30 - R.T.start; k.v = 27; let flew = 0, fell = 0; for (let i = 0; i < 600; i++) { R.step({ 0: { st: 0, gas: true } }); if (k.glide) flew++; for (const e of R.out) if (e[0] === "fall") fell++; R.out.length = 0; } assert.ok(flew > 180 && !fell && !k.air, `glider: ${flew} steps`);
});

test("whoever takes off also lands: gliders and jumps, however one steers (without walls: unless one steers off)", () => {
  for (const id of Tr.LIST) { const T = Tr.get(id), M = T.ribs[0]; for (const [name, p] of Object.entries(M.ids)) {
    const i0 = T.idx(M, p.s + 3); if (M.ground[i0]) continue; const glide = !!M.glide[i0];
    for (const cls of [1, 3]) for (const st of Tr.DEFS[id].bare ? [-0.4, 0, 0.4] : [-1, -0.4, 0, 0.4, 1]) for (const up of glide ? [-1, 0, 1] : [0]) for (const v0 of [0.95, 1.35]) for (const d0 of [-6, 0, 6]) for (const wave of [0, 1]) {
      const R = Rc.create([{ own: true }], { track: id, cls, laps: 3, items: 0 }), k = R.karts[0]; R.t = 5; R.put(k, 0, p.s - 6, d0, 0); k.prog = p.s - 6 - T.start; k.v = R.vc * v0; let landed = false, fell = false;
      for (let i = 0; i < 700 && !landed && !fell; i++) { R.step({ 0: { st: wave ? st * Math.sin(i / 25) : i > 8 ? st : 0, gas: true, up } }); for (const e of R.out) { if (e[0] === "fall") fell = true; if (e[0] === "land" && k.s > p.s + 5) landed = true; } R.out.length = 0; }
      assert.ok(landed && !fell, `${id} ${name}: class ${cls}, steering ${st}${wave ? " to and fro" : ""}, up ${up}, speed ${v0}, from ${d0}`);
    }
  } }
});

test("a drift begins neutral, about as wide as the roads bend; steering in makes it tighter bit by bit, against it wider", () => {
  for (const dir of [1, -1]) {
    const go = (f) => { const R = Rc.create([{ kart: "flitzer", own: true }], { track: "sonne", cls: 2, laps: 3, items: 0 }), k = R.karts[0], r = []; R.t = 5; R.put(k, 0, 40, -6 * dir, 0); k.prog = 40 - R.T.start; k.v = R.vc; let h = null;
      for (let i = 0; i < 90 && r.length < 30; i++) { R.step({ 0: { st: dir * (k.drift ? f : 1), gas: true, dr: i > 4 } }); const a = Math.atan2(k.hx, k.hz); if (k.drift && h !== null) { assert.strictEqual(k.drift, dir); r.push(k.v / 60 / Math.abs(Math.atan2(Math.sin(a - h), Math.cos(a - h)))); } h = a; } assert.strictEqual(r.length, 30); return r; };
    const none = go(0), into = go(1), out = go(-1); assert.ok(none[2] > 38 && none[29] > 38 && none[29] < 56, `by itself: ${none[2]} ${none[29]}`);
    assert.ok(into[2] > 34, `the key still held does not throw it in: ${into[2]}`); assert.ok(into[12] < into[2] && into[29] < 20, `tighter: ${into[12]} ${into[29]}`); assert.ok(out[29] > 80, `wider: ${out[29]}`);
  }
});

test("start: the right moment gives a flying start, too early stalls", () => {
  const go = (from) => { const R = Rc.create([{ own: true }], { track: "sonne", items: 0 }); R.t = -3.5; const ev = []; while (R.t < 0.3) { R.step({ 0: { st: 0, gas: R.t >= from } }); ev.push(...R.out.splice(0).map((e) => e[0] + (e[2] || ""))); } return ev; };
  assert.ok(go(-0.6).includes("booststart")); assert.ok(go(-3).includes("stall0") || go(-3).includes("stall")); assert.ok(!go(0.05).some((e) => /start|stall/.test(e)));
});

test("items: every one does something, the last gets the strong ones, a bubble saves", () => {
  const seen = { first: {}, last: {} };
  for (let seed = 1; seed < 260; seed++) for (const w of ["first", "last"]) { const R = Rc.create(bots(8), { track: "sonne", seed }); R.t = 60; R.karts.forEach((k, i) => { k.prog = 500 - i * 20; }); R.places(); const k = R.karts[w === "first" ? 0 : 7]; R.box(0, k); seen[w][k.item] = (seen[w][k.item] || 0) + 1; }
  assert.ok(!seen.first.hummel && !seen.first.rakete && !seen.first.wolke && seen.first.banane > 30); assert.ok(!seen.last.banane && seen.last.rakete > 20 && seen.last.disco > 20);
  for (const c of Rc.CODE) {
    const R = Rc.create(bots(4), { track: "sonne", seed: 3 }), a = R.karts[2], got = new Set(); R.t = 40; R.karts.forEach((k, i) => { R.put(k, 0, 150 - i * 9, 0, 0); k.prog = 100 - i * 9; k.v = 25; }); R.places(); R.give(a, c); a.roll = 0; assert.ok(R.use(a, c === "banane" ? false : undefined), c);
    for (let i = 0; i < 60 * 8; i++) { R.step({}); for (const e of R.out) got.add(e[0]); R.out.length = 0; } if (/chili|disco|blase|rakete/.test(c)) assert.ok(got.has("use")); else assert.ok(got.has(c === "schrumpf" ? "zap" : c === "torte" ? "pie" : c === "honig" ? "sticky" : "hit") || got.has("gone"), `${c}: ${[...got]}`);
  }
  const R = Rc.create(bots(2), { track: "sonne" }), k = R.karts[0]; R.t = 10; k.shield = 5; assert.ok(!R.hurt(k, "spin", 1)); assert.ok(k.shield === 0 && k.spin === 0); k.imm = 0; k.coins = 5; assert.ok(R.hurt(k, "spin", 1)); assert.ok(k.coins === 2 && k.spin > 0); assert.ok(!R.hurt(k, "spin", 1), "not twice");
});

test("the rainbow road has no wall anywhere, and one can fall off it", () => {
  const M = Tr.get("stern").ribs[0], B = Tr.get("wolken").ribs[0]; for (let i = 0; i < M.n; i++) if (M.ground[i]) assert.ok(!M.el[i] && !M.er[i], `wall at ${M.s[i]}`);
  const p = B.ids.regenbogen; for (let s = p.s + 1; s < p.s + 30; s += 3) { const i = B.closed && Tr.get("wolken").idx(B, s); assert.ok(!B.el[i] && !B.er[i], `wall on the rainbow at ${s}`); }
  const R = Rc.create([{ own: true }], { track: "stern", cls: 2, laps: 3, items: 0 }); R.t = 5; let fell = false; for (let i = 0; i < 600 && !fell; i++) { R.step({ 0: { st: 1, gas: true } }); fell = R.out.some((e) => e[0] === "fall"); R.out.length = 0; } assert.ok(fell);
});
test("side ways are open at both ends and count as progress", () => {
  for (const id of Tr.LIST) { const T = Tr.get(id); for (let r = 1; r < T.ribs.length; r++) { const W = T.ribs[r], R = Rc.create([{ own: true, bot: true, lv: 3 }], { track: id, items: 0 }), k = R.karts[0]; R.actT = [0, 0, 0]; R.t = 5; R.put(k, 0, W.m0 - 25, 0, 0); k.prog = Rc.wrap(W.m0 - 25 - T.start, T.len); k.v = 26; k.way = r; let used = 0, fell = 0; for (let i = 0; i < 900 && T.ms(k.r, k.s) !== -1; i++) { R.pace = k.prog; k.asked = -1; if (!used) k.way = r; R.step({}); if (k.r === r) used++; for (const e of R.out) if (e[0] === "fall") fell++; R.out.length = 0; if (used && k.r === 0) break; } assert.ok(used > 60 && k.r === 0 && !fell, `${id} way ${r}: used ${used}, fell ${fell}`); assert.ok(Math.abs(Rc.wrap(k.prog - (W.m1 - T.start), T.len)) < 25, `${id}: progress ${k.prog} at ${W.m1 - T.start}`); } }
});

test("a cup: garage, four races, points add up, one winner, a new number every time", () => {
  const S = Game.newGame(P(0, 1, 1, 1), "cup", 3, 1, 1, 2); assert.strictEqual(S.stage, "garage"); assert.strictEqual(Game.nextDeadline(S), -1, "one person alone has all the time");
  assert.ok(Game.act(S, 0, { t: "pick", kart: "floh" }).ok); assert.ok(Game.act(S, 0, { t: "ready" }).ok); assert.strictEqual(S.stage, "race"); assert.strictEqual(S.players[0].kart, "floh");
  assert.ok(!Game.act(S, 0, { t: "pick", kart: "flitzer" }).ok); S.players[0].bot = true; finish(S);
  assert.strictEqual(S.results.length, 4); assert.deepStrictEqual(S.results.map((r) => r.track), Tr.CUPS.cup.list); for (const r of S.results) assert.deepStrictEqual(r.list.map((x) => x.pts), [15, 12, 10, 9]);
  assert.strictEqual(S.players.reduce((a, p) => a + p.points, 0), 4 * 46); const w = S.last.winners[0]; assert.ok(S.players.every((p) => p.points <= S.players[w].points)); assert.ok(S.last.over);
  const uid = S.uid; assert.ok(Game.act(S, 0, { t: "next" }).ok); assert.strictEqual(S.uid, uid + 1); assert.strictEqual(S.stage, "garage"); assert.strictEqual(S.players[0].points, 0);
});

test("the own avatar drives, computers borrow other ones", () => {
  const A = Game.AVATARS, S = Game.newGame([{ name: "a", avatar: A[5] }, { name: "b", avatar: A[40] }, ...Array.from({ length: 6 }, (_, i) => ({ name: "c" + i, bot: true }))], "sonne"); const figs = () => Game.view(S, 0).players.map((p) => p.fig), f = figs();
  assert.strictEqual(f[0], A[5]); assert.strictEqual(f[1], A[40]); assert.strictEqual(new Set(f).size, 8, "nobody twice"); assert.ok(f.every((x) => A.includes(x))); assert.ok(!f.slice(2).includes(Game.BOT_AVATAR));
  S.players[1].bot = true; assert.strictEqual(figs()[1], A[40], "a computer takes over the wheel, not the figure"); for (const p of S.players) delete p.fig; assert.ok(figs().every((x) => A.includes(x)), "games saved before");
});

test("the glider goes up and down, diving is faster; rings, springs, belts and wind do something", () => {
  const T = Tr.get("sonne"), f = T.ribs[0].ids.flug, fly = (up) => { const R = Rc.create([{ own: true }], { track: "sonne", items: 0 }), k = R.karts[0]; R.t = 5; R.put(k, 0, f.s - 6, 0, 0); k.prog = f.s - 6 - T.start; k.v = R.vc; let h = 0; for (let i = 0; i < 170; i++) { R.step({ 0: { st: 0, gas: true, up: i < 90 ? 1 : up } }); h = Math.max(h, k.h); } return { h: k.h, v: k.v, top: h, air: k.glide }; };
  const hi = fly(1), lo = fly(-1); assert.ok(hi.top > 9 && hi.air && lo.air); assert.ok(hi.h > lo.h + 6, `${hi.h} ${lo.h}`); assert.ok(lo.v > hi.v + 4, `${lo.v} ${hi.v}`);
  const run = (track, s, d, n, keys = {}) => { const R = Rc.create([{ own: true }], { track, items: 0 }), k = R.karts[0], ev = []; R.t = 5; R.put(k, 0, s, d, 0); k.prog = Rc.wrap(s - R.T.start, R.len); k.v = R.vc * 0.8; k.imm = 9; const s0 = k.prog; for (let i = 0; i < n; i++) { R.step({ 0: { st: 0, gas: true, ...keys } }); ev.push(...R.out.splice(0).map((e) => e[0])); } return { ev, k, way: k.prog - s0 }; };
  const J = Tr.get("dschungel").jumps[1], a = run("dschungel", J.s - 8, J.d, 120); assert.ok(a.ev.includes("spring") && a.ev.includes("land"));
  const Q = Tr.get("dschungel").jumps.find((j) => j.d === -4.6), b = run("dschungel", Q.s - 8, Q.d, 90); assert.ok(b.ev.includes("ring"), "through the ring over the drum");
  const B = [4.5, -4.5].map((d) => Tr.get("werk").belts.find((b) => b.d === d)), on = run("werk", B[0].s, B[0].d, 60), off = run("werk", B[1].s, B[1].d, 60); assert.ok(on.way > off.way + 8, `${on.way} ${off.way}`);
  const W = Tr.get("sturm").winds[0], R = Rc.create([{ own: true }], { track: "sturm", items: 0 }), k = R.karts[0]; R.t = W.every * 0.1; R.put(k, 0, W.s + 20, 0, 0); for (let i = 0; i < 50; i++) R.step({ 0: { st: 0, gas: false } }); assert.ok(Math.abs(k.d) > 1.5, "blown aside " + k.d);
});

test("no hazard leaves a track without a way through", () => {
  const h = []; for (const id of Tr.LIST) { const T = Tr.get(id), R = Rc.create([{ own: true }], { track: id }); R.actT = [0, -9, -9]; for (const z of T.hazards) { const M = T.ribs[z.r], room = M.hw[T.idx(M, z.s)]; if (z.k === "pass" || z.lift) continue; if (z.k === "spin") { assert.ok((z.arm || 4.6) + 0.7 + Rc.HALF[1] < room - 0.4, `${id}: no way past the ${z.look}`); continue; } let shut = 0, n = 0; for (let t = 0; t < (z.every || 4) * 2; t += 0.05) { R.hazardAt(z, t, h); if (!h[3] || h[2] > 1.3) { n++; continue; } n++; const half = z.k === "slide" ? z.lb + 0.7 : Rc.hullOf(z)[1] + Rc.HALF[1]; if (room - (h[1] + half) < 1 && (h[1] - half) + room < 1) shut++; } assert.ok(shut / n < 0.25, `${id} ${z.look}: closed ${Math.round(shut / n * 100)} % of the time`); } }
});

test("alone it is against the clock; giving up ends a game for two", () => {
  const S = Game.newGame(P(0), "sonne", 2, 1, 1, 2); Game.act(S, 0, { t: "ready" }); S.players[0].bot = true; finish(S); assert.ok(S.last.alone && S.last.par > 20 && S.last.total > 20, "roundEnd with a time");
  const D = Game.newGame(P(0, 0), "sonne"); assert.ok(Game.act(D, 1, { t: "giveup" }).ok); assert.strictEqual(D.phase, "roundEnd"); assert.deepStrictEqual(D.last.winners, []);
});

test("hostile messages change nothing", () => {
  const S = Game.newGame(P(0, 0, 1), "cup"), bad = [undefined, null, 5, "x", [], {}, { t: 5 }, { t: "constructor" }, { t: "__proto__" }, { t: "pick" }, { t: "pick", kart: "constructor" }, { t: "pick", kart: "toString" }, { t: "pick", kart: ["floh"] }, { t: "pick", kart: null }, { t: "next" }];
  for (const a of bad) for (const pi of [0, 1, -1, 9, "0", null]) { const was = JSON.stringify(S); assert.strictEqual(Game.act(S, pi, a).ok, false); assert.strictEqual(JSON.stringify(S), was); }
  Game.act(S, 0, { t: "ready" }); Game.act(S, 1, { t: "ready" }); Game.tick(S); skew += Game.INTRO + 2000; Game.tick(S); for (let i = 0; i < 40; i++) { skew += 50; Game.tick(S); }
  const W = Game.live(S), k = W.karts[0], ok = W.pack(k), at = [k.x, k.y, k.z, k.prog].join();
  for (const a of [null, {}, [], "x", ok.slice(1), ok.concat(1), ok.map(() => "constructor"), ok.map(() => NaN), ok.map(() => Infinity), ok.map(() => 1e9), [7, ...ok.slice(1)], [-1, ...ok.slice(1)], [0.5, ...ok.slice(1)], [ok[0], 700, ...ok.slice(2)], [...ok.slice(0, 5), 500, ...ok.slice(6)], [...ok.slice(0, 6), -3, ...ok.slice(7)]]) assert.strictEqual(Game.heard(S, 0, a, W.t), false, JSON.stringify(a));
  assert.strictEqual(Game.heard(S, 0, ok, "x"), false); assert.strictEqual(Game.heard(S, 2, ok, W.t), false, "not for a computer"); assert.strictEqual(at, [k.x, k.y, k.z, k.prog].join()); assert.ok(Game.heard(S, 0, ok, W.t));
  for (const m of [{}, { k: "box" }, { k: "box", i: "constructor" }, { k: "box", i: 1e9 }, { k: "box", i: 9 }, { k: "drop", i: -1 }, { k: "use" }, { k: "__proto__" }]) assert.strictEqual(Game.asked(S, 0, m), false, JSON.stringify(m)); assert.strictEqual(k.item, "");
});

test("a person who jumps ahead on the track is not believed", () => {
  const S = Game.newGame(P(0, 1), "sonne"); Game.act(S, 0, { t: "ready" }); Game.tick(S); skew += Game.INTRO + 500; Game.tick(S); const W = Game.live(S), k = W.karts[0]; for (let i = 0; i < 30; i++) { skew += 50; Game.tick(S); }
  const far = [0, (W.T.start + 300) % W.len, 0, 0, 0, 30, 0, 0, 0, 0]; assert.strictEqual(Game.heard(S, 0, far, W.t), false); assert.ok(k.prog < 40);
});

test("the server's only thread: a whole room costs little", () => {
  const R = Rc.create(bots(8, 3), { track: "rummel", laps: 3 }); R.t = 0; const t0 = process.hrtime.bigint(); for (let i = 0; i < 1800; i++) { R.step({}); R.out.length = 0; } const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms < 1500, `30 s of racing took ${ms.toFixed(0)} ms`); const t1 = Date.now(); for (const id of Tr.LIST) K.build(Tr.DEFS[id]); assert.ok(Date.now() - t1 < 3000);
});

test("the state survives saving, a race starts again after a restart", () => {
  const S = Game.newGame(P(0, 1), "frost"); Game.act(S, 0, { t: "ready" }); skew += 20000; Game.tick(S); const C = JSON.parse(JSON.stringify(S)); Game.tick(C); assert.ok(Game.live(C).t < 0, "from the lights again"); assert.strictEqual(C.stage, "race"); assert.ok(JSON.stringify(Game.view(C, 0)).length < 6000); assert.ok(Array.isArray(Game.view(C, -1).log)); assert.strictEqual(Game.botPlan(C), null); assert.strictEqual(Game.botMove(C, 1), null);
});

// ---------- what came with the Abenteuer and the Traum cup ----------
const alone = (track, o = {}) => { const R = Rc.create([{ own: true, kart: o.kart }, ...Array.from({ length: o.more || 0 }, () => ({ own: true }))], { track, cls: o.cls || 2, laps: 3, items: 1, seed: 3 }); R.t = 5; return R; };
const run = (R, n, inp, f) => { for (let i = 0; i < n; i++) { R.step({ 0: { st: 0, gas: true, ...inp } }); const l = R.out.splice(0); if (f && f(l, i)) return i; } return -1; };
test("a barrel shoots everybody over the gap, high up, steering or not, in every class", () => {
  for (const [id, piece] of [["kanone", "schuss"], ["nordlicht", "schuss"]]) for (const cls of [1, 2, 3, 4]) for (const st of [-1, 0, 1]) for (const d of [-5, 0, 5]) {
    const R = alone(id, { cls }), k = R.karts[0], T = R.T, p = T.ribs[0].ids[piece]; R.put(k, 0, p.s - 8, d, 0); k.prog = p.s - 8 - T.start; k.v = R.vc * 0.9; let shot = 0, high = 0, landed = false;
    run(R, 900, { st: 0 }, (l, i) => { if (l.some((e) => e[0] === "cannon")) shot++; high = Math.max(high, k.h); if (l.some((e) => e[0] === "fall")) assert.fail(`${id}: fell`); if (shot && !k.gun) { landed = true; return true; } if (shot) k.steer = st; void i; return false; });
    assert.equal(shot, 1); assert.ok(landed && high > 20 && high < 60, `${id}: ${high}`); assert.ok(!k.air && Math.abs(k.d) < 3 && T.ribs[0].ground[k.seg], "back on the road, in the middle"); assert.ok(k.bt > 0, "with a push");
  }
});
test("a kart somewhere else flies the same arc, from messages alone", () => {
  const R = alone("kanone"), k = R.karts[0], p = R.T.ribs[0].ids.schuss, Q = Rc.create([{ own: false }], { track: "kanone", cls: 2, laps: 3, auth: false }), q = Q.karts[0]; Q.t = 5; R.put(k, 0, p.s - 4, 0, 0); k.prog = p.s - 4 - R.T.start; k.v = 28; let worst = 0; run(R, 260, {}, (l, i) => { if (i % 3 === 0) Q.read(q, R.pack(k), 0, true); else Q.step({}); if (k.gun && i > 12) worst = Math.max(worst, Math.hypot(k.x - q.x, k.y - q.y, k.z - q.z)); return false; }); assert.ok(worst < 6, `off by ${worst.toFixed(1)}`);
});
test("a turntable carries a kart round, the way it turns", () => {
  for (const id of ["uhr", "zucker", "zimmer"]) { const T = Tr.get(id); assert.ok(T.discs.length); for (const z of T.discs) { const R = alone(id), k = R.karts[0]; R.put(k, 0, z.c + z.rad * 0.6, z.d, 0); k.v = 0; k.prog = Rc.wrap(z.c - T.start, T.len); const d0 = k.d; run(R, 14, { gas: false }); assert.ok(Math.sign(k.d - d0) === Math.sign(z.w), `${id}: ${k.d - d0} at ${z.w}`); assert.ok(Math.abs(z.d) + z.rad < T.ribs[0].hw[T.idx(T.ribs[0], z.c)] + T.ribs[0].sh[T.idx(T.ribs[0], z.c)] + 0.1, "it lies on the road"); } }
});
test("under water everything falls slowly", () => { const t = (id) => { const R = alone(id), k = R.karts[0], M = R.T.ribs[0], s = R.T.start + 6; R.put(k, 0, s, 0, 6); k.vy = 0; k.v = 10; k.prog = 6; void M; return run(R, 400, { gas: false }, (l) => l.some((e) => e[0] === "land")); }; const a = t("sonne"), b = t("tiefsee"); assert.ok(a > 5 && b > a * 1.2, `${a} against ${b} steps`); });
test("honey sticks and stays, the boomerang comes back, the horn clears the air, the ghost steals", () => {
  { const R = alone("sonne", { more: 1 }), [k, j] = R.karts; j.own = false; R.put(j, 0, R.T.start + 200, 0, 0); R.put(k, 0, R.T.start + 20, 0, 0); k.prog = 20; k.v = 29; R.t = 8; R.drop("honig", 0, R.T.start + 40, 0, 1, 0); let stuck = false; run(R, 90, {}, (l) => { if (l.some((e) => e[0] === "sticky")) stuck = true; }); assert.ok(stuck && k.v < 20, `still ${k.v}`); assert.equal(R.drops.length, 1, "it stays"); run(R, 60 * 18); assert.equal(R.drops.length, 0, "not for ever"); }
  { const R = alone("sonne", { more: 1 }), [k, j] = R.karts; R.put(k, 0, R.T.start + 10, 0, 0); k.prog = 10; k.v = 29; R.put(j, 0, R.T.start + 34, 0, 0); j.prog = 34; j.imm = 0; k.item = "bumerang"; k.cnt = 1; assert.ok(R.use(k, false)); let hit = 0, back = false; run(R, 400, {}, (l) => { for (const e of l) { if (e[0] === "hit" && e[1] === 1) hit++; if (e[0] === "hit" && e[1] === 0) assert.fail("hits its owner"); if (e[0] === "gone" && e[2] === "back") back = true; } return back; }); assert.ok(hit >= 1 && back, `hit ${hit}, back ${back}`); }
  { const R = alone("sonne", { more: 2 }), [k, j, m] = R.karts; R.put(k, 0, R.T.start + 60, 0, 0); k.prog = 60; R.put(j, 0, R.T.start + 65, 2, 0); j.prog = 65; R.put(m, 0, R.T.start + 20, 0, 0); m.prog = 20; m.item = "hummel"; m.cnt = 1; k.imm = j.imm = 0; R.places(); R.shots.push({ id: 99, c: "hummel", r: 0, s: k.s - 9, d: 0, h: 0.5, v: 50, vd: 0, by: 2, to: 0, life: 9, q: 0, wait: 0 }); k.item = "hupe"; k.cnt = 1; assert.ok(R.use(k)); assert.equal(R.shots.length, 0, "the bee is gone"); assert.ok(j.spin > 0 && !(m.spin > 0) && !(k.spin > 0), "who is close spins"); }
  { const R = alone("sonne", { more: 1 }), [k, j] = R.karts; R.put(k, 0, R.T.start + 20, 0, 0); R.put(j, 0, R.T.start + 60, 0, 0); j.item = "rakete"; j.cnt = 1; k.item = "geist"; k.cnt = 1; assert.ok(R.use(k)); assert.equal(k.item, "rakete"); assert.equal(j.item, ""); assert.ok(k.ghost > 5); k.imm = 0; assert.equal(R.hurt(k, "spin", 1), false, "nothing touches a ghost"); const b = R.pack(k)[6]; assert.ok(b & 524288 && b < 1 << 20); }
});
test("the monster truck loses less beside the road, the mirror class is as fast as the third", () => {
  const v = (kart) => { const R = alone("sonne", { kart }), k = R.karts[0], M = R.T.ribs[0]; let top = 0; R.put(k, 0, R.T.start + 5, M.hw[0] + 1.6, 0); k.prog = 5; for (let i = 0; i < 90; i++) { R.step({ 0: { st: 0, gas: true } }); R.out.length = 0; if (k.rough) top = Math.max(top, k.v); } return top; }; assert.ok(v("stampfer") > v("flitzer") * 1.2, `${v("stampfer")} ${v("flitzer")}`);
  assert.equal(Rc.speedOf("sonne", 4), Rc.speedOf("sonne", 3)); assert.equal(Game.normCls(4), 4); assert.equal(Game.normCls(5), 2); assert.equal(Object.keys(Game.KARTS).length, 6);
});

test("every name of three.js that the pictures use is in three.min.js", () => {
  assert.deepStrictEqual(require("../../scripts/three-names.js")(require("path").join(__dirname, "..")), []);
});

test("an obstacle hits where one sees it, and only there", () => {
  const { all } = require("./shapes.js"); const seen = all(); assert.ok(seen.length > 45);
  for (const x of seen) {
    if (x.k === "slide" || x.k === "spin" || x.look === "bolt" || x.look === "icicle" || x.look === "tornado") continue; // snow, a mark on the ground, a point, a funnel
    const H = Rc.hullOf(x.h); assert.ok(H, `${x.key}: no size in Rc.HULL`); assert.ok(x.n, `${x.key}: never seen`);
    assert.ok(x.off < 1, `${x.key} is drawn ${x.off.toFixed(1)} beside the place where it hits`);
    for (const [i, l] of [[0, x.along], [1, x.across]]) assert.ok(H[i] <= l * 1.02 && H[i] > l * 0.6 - 0.1, `${x.key}: hits ${H[i]}, seen ${l.toFixed(2)} (${i ? "across" : "along"})`);
  }
});

test("driving past an obstacle is free, driving into it is not", () => {
  const T = Tr.get("rummel"), z = T.hazards.find((x) => x.k === "swing"), H = Rc.hullOf(z), fresh = () => Rc.create([{ kart: "flitzer", own: true }], { track: "rummel", cls: 2, seed: 3 }), at = [];
  const hit = (d, t) => { const R = fresh(); R.t = t; R.put(R.karts[0], 0, z.s, d, 0); R.step({ 0: {} }); return R.out.some((e) => e[0] === "hit"); };
  let right = 0; for (let t = 10; t < 20; t += 0.05) { fresh().hazardAt(z, t, at); if (at[2] > 0.8) continue; right++; assert.ok(hit(at[1], t), "into it"); assert.ok(!hit(at[1] + H[1] + 1.1, t) && !hit(at[1] - H[1] - 1.1, t), "just past it"); if (Math.abs(at[1]) > 2.6) assert.ok(!hit(-at[1], t), "on the other side of the road"); }
  assert.ok(right > 40);
});

// one good computer from before the fork to behind the place where both meet again: over the side way r, or not
function fork(id, r, on, cls, seed) {
  const T = Tr.get(id), W = T.ribs[r], R = Rc.create([{ kart: "flitzer", lv: 3, own: true, bot: true }], { track: id, cls, laps: 3, items: 0, seed }), k = R.karts[0], s = W.m0 - 40; R.actT = [0, 0, 0]; R.t = 5 + seed * 0.7; R.put(k, 0, s, 0, 0); k.prog = s - T.start; k.v = R.vc; let falls = 0, used = false; const t0 = R.t;
  for (let i = 0; i < 3600 && k.prog < W.m1 - T.start + 30; i++) { for (let w = 1; w < T.ribs.length; w++) { const a = Rc.wrap(T.ribs[w].m0 - k.s, T.len); if (a > -2 && a < 36) k.asked = w * 1000 + k.lap; } const a = Rc.wrap(W.m0 - k.s, T.len); if (on && a > 0 && a < 34 && !used) k.way = r; if (k.r === r) used = true; R.step({}); for (const e of R.out) if (e[0] === "fall") falls++; R.out.length = 0; }
  return { t: R.t - t0, falls, used };
}
test("three side ways on every track: one jumps a gap, one jumps over the road itself, both save time in every class", () => {
  for (const id of Tr.LIST) {
    const T = Tr.get(id); assert.ok(T.ribs.length >= 4, id); assert.ok(T.ribs.some((R) => R.way && R.way.jump) && T.ribs.some((R) => R.way && R.way.over), id);
    for (let r = 1; r < T.ribs.length; r++) { if (T.ribs[r].way.tag !== "cut") continue; for (const cls of [1, 2, 3]) {
      let a = 0, b = 0, falls = 0; for (let seed = 0; seed < 4; seed++) { const x = fork(id, r, false, cls, seed), y = fork(id, r, true, cls, seed); assert.ok(y.used, `${id} way ${r}`); a += x.t; b += y.t; falls += y.falls; }
      assert.ok(!falls, `${id} way ${r} class ${cls}: ${falls} falls`); assert.ok(a - b > 1.2 && a - b < 17, `${id} way ${r} class ${cls}: saves ${((a - b) / 4).toFixed(2)} s`);
    } }
  }
});
test("too slow for a side way: over the road one lands on it, in a gap one falls and starts again at the fork", () => {
  for (const id of Tr.LIST) { const T = Tr.get(id); for (let r = 1; r < T.ribs.length; r++) { const W = T.ribs[r]; if (!W.gapAt) continue; const R = Rc.create([{ own: true }], { track: id, cls: 2, laps: 3, items: 0 }), k = R.karts[0]; R.actT = [0, 0, 0]; R.t = 5; R.put(k, r, W.gapAt - 2, 0, 0); k.prog = T.ms(r, W.gapAt - 2) - T.start; k.v = R.vc * 0.42; let fell = 0; for (let i = 0; i < 460; i++) { R.step({ 0: { st: 0, gas: k.air } }); for (const e of R.out) if (e[0] === "fall") fell++; R.out.length = 0; }
    if (Tr.DEFS[id].bare || Tr.DEFS[id].edge === "oo") continue; assert.ok(k.r === 0 && !k.resc, `${id} way ${r}: on ribbon ${k.r}`); if (W.way.over) assert.ok(!fell, `${id} way ${r}: fell`); else assert.ok(fell === 1 && Math.abs(Rc.wrap(k.s - W.m0, T.len)) < 40, `${id} way ${r}: ${fell} falls, at ${k.s - W.m0}`); } }
});

test("a bar that turns hits along its arms, as it is drawn, and one can jump over it", () => {
  const { M, T: T3 } = require("./shapes.js"), T = Tr.get("vulkan"), z = T.hazards.find((x) => x.k === "spin"), arm = z.arm || 4.6, at = [], fresh = () => Rc.create([{ kart: "flitzer", own: true }], { track: "vulkan", cls: 2, seed: 3 });
  const hit = (s, d, h, t) => { const R = fresh(); R.t = t; R.put(R.karts[0], 0, z.s + s, d, h || 0); R.step({ 0: {} }); return R.out.some((e) => e[0] === "hit"); };
  for (let t = 10; t < 16; t += 0.31) {
    fresh().hazardAt(z, t, at); const c = Math.cos(at[5]), e = Math.sin(at[5]), D = z.d || 0; assert.ok(hit(c * arm * 0.7, D + e * arm * 0.7, 0, t) && hit(-c * arm * 0.7, D - e * arm * 0.7, 0, t), "on both arms"); assert.ok(!hit(-e * 3, D + c * 3, 0, t) && !hit(e * 3, D - c * 3, 0, t), "between the arms"); assert.ok(!hit(c * 3, D + e * 3, 1.8, t), "above it");
    const m = M.hazard(z.look); M.pose(m, z, at, t); m.updateMatrixWorld(true); const v = new T3.Vector3(0, 0, 4).applyMatrix4(m.matrixWorld); assert.ok(Math.abs(Math.abs(v.z * c - v.x * e) - Math.hypot(v.x, v.z)) < 0.05, "drawn where it hits"); // x points to the left
  }
});
test("ramps that slide or fold: the kart goes over them where they are now", () => {
  let slid = 0, flat = 0; for (const id of Tr.LIST) { const T = Tr.get(id); assert.ok(T.ramps.some((p) => p.go) && T.ramps.some((p) => p.flap), id); assert.ok(T.boxes.some((b) => b.go) && T.hazards.some((z) => z.k === "spin"), id);
    for (const p of T.ramps) { const M = T.ribs[p.r], i = T.idx(M, p.s); assert.ok(M.ground[i] && M.ground[T.idx(M, p.s + p.l)], `${id}: a ramp over nothing`); assert.ok(Math.abs(p.d) + p.go + p.w <= M.hw[i] + 0.3, `${id}: the ramp at ${p.s.toFixed(0)} leaves the road`);
      if (p.go) { const t = p.every * (0.25 - p.off); assert.ok(T.bump(p.r, p.s + p.l - 0.1, p.d + p.go, t) > 1 && !T.bump(p.r, p.s + p.l - 0.1, p.d + p.go, t + p.every / 2)); slid++; } else if (p.flap) { assert.ok(T.bump(p.r, p.s + p.l - 0.1, p.d, p.every * (0.1 - p.off)) < 0.2 && T.bump(p.r, p.s + p.l - 0.1, p.d, p.every * (0.6 - p.off)) > 1.2); flat++; } } }
  assert.ok(slid >= 24 && flat >= 24);
});
test("a leaping obstacle lets one through underneath", () => {
  for (const [id, look] of [["pixel", "invader"], ["wolken", "sheep"]]) { const T = Tr.get(id), z = T.hazards.find((x) => x.look === look), a = [], R = Rc.create([{ own: true }], { track: id }); let up = 0, low = 0; for (let t = 5; t < 5 + z.every; t += 0.03) { R.hazardAt(z, t, a); const Q = Rc.create([{ own: true }], { track: id, items: 0 }); Q.t = t; Q.put(Q.karts[0], 0, z.s, a[1], 0); Q.step({ 0: {} }); const h = Q.out.some((e) => e[0] === "hit" || e[0] === "bounce"); if (a[2] > 1.7) { up++; assert.ok(!h, "underneath"); } else if (a[2] < 1) { low++; assert.ok(h, `${look} on the ground`); } } assert.ok(up > 20 && low > 10); }
});

test("what lives beside the road is there for every land, and it needs nothing the pictures do not have", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "../public/life.js"), "utf8"), { M } = require("./shapes.js");
  const world = src.slice(src.indexOf("const WORLD = {"), src.indexOf("return function (L, theme)")), thing = src.slice(src.indexOf("const THING = {"), src.indexOf("const things = ")), bird = src.slice(src.indexOf("const BIRD = {"), src.indexOf("function birdGeo"));
  for (const id of Tr.LIST) { const l = world.match(new RegExp(`\\b${Tr.DEFS[id].theme}: \\{ put: \\[([^\\]]*)\\], fly: "(\\w+)", walk: \\[([^\\]]*)\\]`)); assert.ok(l, `${Tr.DEFS[id].theme} is missing in life.js`);
    for (const k of l[1].match(/\w+/g)) assert.ok(new RegExp(`\\n    ${k}\\(n`).test(thing), k); assert.ok(new RegExp(`\\b${l[2]}: \\[`).test(bird), l[2]); for (const k of l[3].match(/\w+/g) || []) assert.ok(M.LOOK[k], k); }
  for (const f of ["app.js", "sw.js"]) assert.match(fs.readFileSync(path.join(__dirname, "../public", f), "utf8"), /"life\.js"/, f);
});

// ---------- the disasters ----------
const CHAOS = Tr.LIST.filter((id) => Tr.DEFS[id].acts);
test("disasters: two acts, warned three seconds before, the same moment for everybody", () => {
  assert.strictEqual(CHAOS.length, 8);
  for (const id of CHAOS) {
    const seen = [], R = drive({ track: id, laps: 1, items: 0 }, bots(4), (e, R1) => { if (e[0] === "act") seen.push([e[1], R1.t, e[2], Math.max(...R1.karts.map((k) => k.prog)) / R1.len]); });
    assert.deepStrictEqual(seen.map((x) => x[0]), [1, 2], id); for (const [a, t, at, far] of seen) { assert.ok(Math.abs(at - t - 3) < 0.05); assert.ok(Math.abs(far - a / 3) < 0.03, `${id}: act ${a} at ${far}`); } assert.ok(R.karts.every((k) => k.fin), id);
    const X = Rc.create([{ own: true }], { track: id, auth: false }); X.hear(["act", 1, 33.5]); assert.strictEqual(X.actT[1], 33.5); X.t = 33; assert.ok(!X.on(1)); X.t = 34; assert.ok(X.on(1) && !X.on(2)); // a browser only listens
    const T = Tr.get(id), M = T.ribs[0], used = new Set([...T.hazards, ...T.zones, ...T.jumps].map((z) => z.act).concat([...M.brk], T.ribs.slice(1).map((r) => r.way.act)).filter(Boolean)); assert.ok(used.has(1) && used.has(2), `${id}: both acts change something`);
  }
});
test("a bridge that has fallen: whoever comes jumps over the hole, in every class, straight or not; before that it is a road", () => {
  for (const id of CHAOS) { const T = Tr.get(id), M = T.ribs[0]; for (let i = 0; i < M.n; i++) if (M.brk[i] && !M.brk[i - 1]) for (const cls of [1, 2, 3]) for (const down of [false, true]) for (const d of [-4, 0, 4]) for (const st of [-0.25, 0, 0.25]) {
    const R = Rc.create([{ kart: "flitzer", own: true }], { track: id, cls, laps: 3, items: 0 }), k = R.karts[0]; R.auth = false; R.actT = down ? [0, 0, 0] : [0, 1e9, 1e9]; R.t = 6; R.put(k, 0, M.s[i] - 30, d, 0); k.prog = M.s[i] - 30 - T.start; k.v = R.vc; let fell = 0, flew = 0; for (let j = 0; j < 200 && k.prog < M.s[i] + 44 - T.start; j++) { R.step({ 0: { st: j < 30 ? st : 0, gas: true } }); if (k.air) flew++; for (const e of R.out) if (e[0] === "fall") fell++; R.out.length = 0; }
    assert.ok(!fell, `${id} class ${cls} d ${d} st ${st}: falls`); if (down) assert.ok(flew > 25, `${id}: flies`); else assert.ok(flew < 12, `${id}: a road before (${flew})`);
  } }
  const R = Rc.create([{ kart: "flitzer", own: true }], { track: "ausbruch", cls: 2, laps: 3, items: 0 }), M = R.T.ribs[0], k = R.karts[0], i = M.brk.indexOf(1); R.auth = false; R.actT = [0, 6.5, 1e9]; R.t = 6; R.put(k, 0, M.s[i] + 10, 0, 0); k.prog = M.s[i] + 10 - R.T.start; let fell = 0; for (let j = 0; j < 400; j++) { R.step({ 0: { st: 0, gas: false } }); for (const e of R.out) if (e[0] === "fall") fell++; R.out.length = 0; }
  assert.strictEqual(fell, 1, "who stands on it falls"); assert.ok(k.resc === 0 && !k.air && M.ground[k.seg] && !M.brk[k.seg], "and is set down on what is left");
});
test("what runs over the road: only where one sees it, only from its act on, and one side stays free", () => {
  for (const id of CHAOS) for (const z of Tr.get(id).zones) {
    const go = (d, on) => { const R = Rc.create([{ kart: "flitzer", own: true }], { track: id, cls: 2, laps: 3, items: 0 }), k = R.karts[0]; R.auth = false; R.actT = on ? [0, 0, 0] : [0, 1e9, 1e9]; R.t = 6; R.put(k, 0, z.s + 4, d, 0); k.prog = z.s - R.T.start; k.v = R.vc; let hit = 0; for (let j = 0; j < 60; j++) { R.step({ 0: { st: 0, gas: true } }); for (const e of R.out) if (e[0] === "hit") hit++; R.out.length = 0; } return [k.v / R.vc, hit]; };
    const inside = go(z.d, true), beside = go(-z.d, true), before = go(z.d, false); assert.ok(beside[0] > 0.93 && !beside[1], `${id}: the other side is free`); assert.ok(before[0] > 0.93 && !before[1], `${id}: nothing there before`);
    if (z.k === "lava") assert.ok(inside[1] === 1); else if (z.k !== "ice") assert.ok(inside[0] < 0.87, `${id}: ${z.k} slows down (${inside[0].toFixed(2)})`);
  }
});
test("a way behind rocks is shut until they burst", () => {
  for (const id of CHAOS) { const T = Tr.get(id), r = T.ribs.findIndex((R, i) => i && R.way.act), W = T.ribs[r]; assert.ok(r > 0, id);
    for (const open of [false, true]) { const R = Rc.create([{ kart: "flitzer", lv: 3, own: true, bot: true }], { track: id, cls: 2, laps: 3, items: 0 }), k = R.karts[0]; R.auth = false; R.actT = open ? [0, 0, 0] : [0, 1e9, 1e9]; R.t = 6; R.put(k, 0, W.m0 - 30, 0, 0); k.prog = W.m0 - 30 - T.start; k.v = R.vc; k.way = open ? r : 0; let used = false; for (let i = 0; i < 700; i++) { R.step({}); if (k.r === r) used = true; R.out.length = 0; } assert.strictEqual(used, open, `${id}: ${open ? "open" : "shut"}`); }
  }
});

test("every file the browser loads can be read, and is in the offline list", () => {
  const fs = require("fs"), path = require("path"), vm = require("vm"), dir = path.join(__dirname, "../public"), sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js"))) { assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(dir, f), "utf8"), { filename: f }), f); if (f !== "sw.js" && f !== "tour.js") assert.ok(sw.includes(`"${f}"`), `${f} is missing in sw.js`); }
});
test("the mark in game.js belongs to the track files", () => assert.strictEqual(Game.TRACKS, require("./stamp.js").mark(), "run node test/stamp.js"));
