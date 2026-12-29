// The computer players of Würmer. A thought is a whole turn: the list of presses (see sim.js) from now on, worked out by trying strokes in a copy of
// the world. Shared by the server and the browser. No DOM. How good it is lies in LV: how exactly it aims, how far it looks around, what it uses.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./land.js"), require("./sim.js"));
  else root.WuermerBrain = factory(root.WuermerLand, root.WuermerSim);
})(typeof self !== "undefined" ? self : this, function (L, S) {
  "use strict";
  const { sin, cos, WORLDS } = L, { HZ, R, LEFT, RIGHT, CHARGE, FULL, WEAPONS } = S;
  // aim: error in steps of 1/4096 turn, pow: error of the power, walk: seconds it walks around, spots: places it tries from, arms: what it knows, care: how much its own skin counts
  const LV = { 1: { aim: 170, pow: 17, walk: 2, spots: 2, tries: 0.5, care: 1, arms: ["baz", "nade", "schrot", "faust", "mine"] }, 2: { aim: 52, pow: 6.5, walk: 4, spots: 4, tries: 0.8, care: 1.6, arms: ["baz", "nade", "schrot", "faust", "bat", "split", "brand", "dyn", "mine", "luft", "ban"] }, 3: { aim: 9, pow: 1.2, walk: 6, spots: 6, tries: 1, care: 2.2, arms: ["baz", "nade", "schrot", "faust", "bat", "split", "brand", "dyn", "luft", "ban", "gott", "klav", "schaf"] } };
  const rnd = () => Math.random(), copy = (W) => S.attach(S.snapshot(W), { w: W.land.w, m: W.land.m.slice(), stuff: W.land.stuff });

  // what an explosion at (x, y) is worth
  function gain(W, me, x, y, hole, dmg, care, w0 = null) {
    const far = Math.max(26, hole * 1.75) + R; let s = 0; for (const w of W.worms) { if (w.gone || w.hp <= 0) continue; const p = w === me && w0 ? w0 : w, dx = p.x - x, dy = p.y - y, d = Math.sqrt(dx * dx + dy * dy); if (d > far) continue; const q = 1 - d / far, n = Math.min(w.hp, dmg * Math.min(1, q * 1.25)), kill = n >= w.hp ? 28 : 0;
      if (w === me) s -= (n + kill * 3) * care * 1.3; else if (w.t === me.t) s -= (n + kill) * care; else { s += n + kill; const e = Math.floor(p.x + (dx > 0 ? 95 : -95)); if (q > 0.25 && L.floorAt(W.land, e, p.y - 30) >= W.sea) s += 26; } } // behind it only water
    return s;
  }
  // where a shot comes down; null: in the sea
  function flight(W, me, x0, y0, id, aim, p, fuse) {
    const g = WORLDS[W.world].g, v = 2 + p * 0.142, o = { k: id, x: x0 + cos(aim) * 13, y: y0 - 3 + sin(aim) * 13, vx: cos(aim) * v, vy: sin(aim) * v, on: 0, a: 0 }, wind = WEAPONS[id].wind ? W.wind * 0.0007 : 0;
    if (S.BALL[id]) { if (S.hits(W, o.x, o.y, S.BALL[id][0])) return [x0, y0]; const n = id === "gott" ? 175 : fuse * HZ; for (let i = 0; i < n; i++) { S.roll(W, o, g); if (o.y > W.sea) return null; } return [o.x, o.y]; }
    for (let t = 0; t < 420; t++) { o.vy += g; o.vx += wind; const n = Math.max(1, Math.ceil(Math.sqrt(o.vx * o.vx + o.vy * o.vy) / 6)); for (let i = 0; i < n; i++) { o.x += o.vx / n; o.y += o.vy / n; if (S.solid(W, o.x, o.y)) return [o.x, o.y]; for (const w of W.worms) if (!w.gone && (w !== me || t > 9)) { const dx = w.x - o.x, dy = w.y - o.y; if (dx * dx + dy * dy < 160) return [o.x, o.y]; } } if (o.y > W.sea || o.x < -400 || o.x > W.w + 400) return null; }
    return null;
  }
  const HOLE = { baz: [46, 48], nade: [46, 48], split: [58, 52], brand: [40, 44], ban: [100, 80], gott: [104, 95] }, COST = { split: 6, brand: 8, ban: 22, gott: 34, luft: 14, klav: 26, dyn: 6, mine: 0, schaf: 12, bat: 2 };

  // places it can reach on foot: [{ x, y, runs, crate }]
  function reach(W, me, q) {
    const l = [{ x: me.x, y: me.y, runs: [], on: me.on, bonus: 0, f: me.f }]; for (const dir of [LEFT, RIGHT]) {
      const w = { ...me, hurt: 0, rope: null, jet: 0 }, F = { w: W.w, land: W.land, world: W.world, sea: W.sea, ev: [], k: 0, keys: 0, worms: [], things: [] }, runs = [], d = dir === LEFT ? -1 : 1, g = WORLDS[W.world].g; let jumps = 0, n = 0;
      for (let t = 1; t <= q.walk * HZ; t++) {
        F.k = t; let ok = true; if (w.on) ok = S.walk(F, w, d); if (!ok) { if (jumps++ > 2) break; if (n) runs.push([n, dir, null]); n = 0; runs.push([0, "j"]); w.on = 0; w.bl = 0; w.f = d; const s = 0.5 + 0.5 * g / 0.24; w.vx = d * 2.15; w.vy = -4.3 * s; } S.moveWorm(F, w, g); n++;
        if (w.gone || w.hurt || w.y > W.sea - 25) break; if (W.things.some((o) => (o.k === "mine" || o.k === "flam") && Math.abs(o.x - w.x) < 44 && Math.abs(o.y - w.y) < 44)) break;
        const c = W.things.find((o) => o.k === "kiste" && !o.air && Math.abs(o.x - w.x) < 20 && Math.abs(o.y - w.y) < 20); if (w.on && (t % 45 === 0 || c)) { l.push({ x: w.x, y: w.y, runs: runs.concat([[n, dir, null]]), on: 1, bonus: c ? 22 : 0, f: d }); if (c) break; }
      }
    }
    return l;
  }

  // the best stroke from one place: { v: worth, id, aim, p, fuse, spot }
  function look(W, me, at, q, foes) {
    let best = { v: -5, id: null }; const has = (id) => q.arms.includes(id) && S.ammoOf(W, me.t, id) !== 0, put = (v, o) => { v += (q.mood[o.id] || 0) - (COST[o.id] || 0); if (v > best.v) best = Object.assign(o, { v }); }, val = (id, r) => (r ? gain(W, me, r[0], r[1], HOLE[id][0], HOLE[id][1], q.care, at) : -1);
    const arcs = (id, step, list, fuses) => { let b = null; for (let a = 1900 + Math.floor(rnd() * step); a < 4300; a += step) for (const p of list) for (const f of fuses) { const v = val(id, flight(W, me, at.x, at.y, id, a & 4095, p, f)); if (!b || v > b.v) b = { v, a, p, f }; }
      if (b && b.v > 3) for (let i = 0; i < 26 * q.tries; i++) { const s = i < 10 ? 1 : 0.35, a = Math.round(b.a + (rnd() - 0.5) * step * 1.3 * s), p = Math.max(12, Math.min(100, b.p + (rnd() - 0.5) * 16 * s)), v = val(id, flight(W, me, at.x, at.y, id, a & 4095, p, b.f)); if (v > b.v) b = { v, a, p, f: b.f }; } if (b) put(b.v, { id, aim: b.a & 4095, p: b.p, fuse: b.f }); };
    const wide = q.tries >= 1 ? 74 : 110; for (const id of ["baz", "brand"]) if (has(id)) arcs(id, wide, [34, 48, 62, 76, 88, 100], [3]); const rolls = ["nade", "split", "ban", "gott"].filter(has); if (rolls.length) arcs("nade", wide * 1.7, [30, 50, 70, 92], q.tries >= 1 ? [2, 4] : [3]);
    if (best.id === "nade") for (const id of rolls) if (id !== "nade") { const v = val(id, flight(W, me, at.x, at.y, id, best.aim, best.p, best.fuse)); put(v, { id, aim: best.aim, p: best.p, fuse: best.fuse }); }
    for (const e of foes) {
      const dx = e.x - at.x, dy = e.y - at.y, d = Math.sqrt(dx * dx + dy * dy), aim = Math.round(Math.atan2(dy + 3, dx) / (2 * Math.PI) * 4096) & 4095;
      if (has("schrot") && d < 620 && d > 20) { let ok = true; for (let i = 16; i < d - 12; i += 4) if (S.solid(W, at.x + cos(aim) * i, at.y - 3 + sin(aim) * i)) { ok = false; break; } if (ok) put(Math.min(e.hp, 44) + (e.hp <= 40 ? 24 : 0) - d * 0.02, { id: "schrot", aim, e }); }
      if (d < 34) { const wet = L.floorAt(W.land, Math.floor(e.x + (dx > 0 ? 150 : -150)), e.y - 40) >= W.sea ? 40 : 0; if (has("bat")) put(34 + wet + (e.hp <= 30 ? 28 : 0), { id: "bat", aim: dx > 0 ? 3700 : 2444 }); if (has("faust")) put(33 + wet / 2 + (e.hp <= 32 ? 28 : 0), { id: "faust", aim: dx > 0 ? 0 : 2048 }); }
      if (has("dyn") && d < 54) put(gain(W, null === me ? me : { t: me.t }, at.x + (dx > 0 ? 14 : -14), at.y, 70, 75, q.care) * 0.8, { id: "dyn", aim: dx > 0 ? 0 : 2048 }); if (has("mine") && d < 40) put(Math.min(40, e.hp) * 0.7, { id: "mine", aim: dx > 0 ? 0 : 2048 });
      if (Math.abs(L.floorAt(W.land, Math.floor(e.x), 0) - e.y) < 26) { if (has("luft")) put(gain(W, me, e.x, e.y + 8, 62, 62, q.care, at) * 0.85, { id: "luft", spot: [e.x, e.y + 8] }); if (has("klav")) put(gain(W, me, e.x, e.y + 10, 76, 90, q.care, at), { id: "klav", spot: [e.x, e.y] }); }
    }
    return best;
  }

  // the whole turn from the state W on (which is not changed): { runs, note }
  function think(W, level) {
    const q = { ...(LV[level] || LV[2]), mood: {} }, runs = []; for (const id of q.arms) q.mood[id] = rnd() * 14; /* not always the same weapon */ let C = W; if (W.m === "drop") { C = copy(W); let n = 0; while (C.m === "drop" && n < 590) { S.step(C); n++; } C.ev.length = 0; if (n) runs.push([n, 0, null]); }
    const me = S.active(C); if (!me || C.m !== "go" || me.gone) return { runs: [[30, 0, null], [0, "e"]], note: "nothing" }; const foes = C.worms.filter((w) => S.alive(w) && w.t !== me.t); runs.push([30 + Math.floor(rnd() * 30), 0, null]);
    let list = reach(C, me, q); if (!me.on) list = list.slice(0, 1); const first = list[0]; list = [first].concat(list.slice(1).sort(() => rnd() - 0.5)).slice(0, q.spots + 1); 
    const cands = list.map((at) => { const b = look(C, me, at, q, foes); return { at, b, v: b.v + at.bonus - at.runs.length * 0.5 + (level === 1 ? rnd() * 25 : 0) }; }).sort((a, b) => b.v - a.v); let pick = cands[0];
    // sheep: let one run in a copy and see where it would hurt most
    let sheep = null; if (q.arms.includes("schaf") && S.ammoOf(C, me.t, "schaf") !== 0 && pick.b.v < 45 && me.on) for (const f of [1, -1]) { const D = copy(C); S.feed(D, [[0, "w", "schaf"], [2, 0, f > 0 ? 0 : 2048], [0, "f", 100]]); const id = D.pet, m = D.worms[D.who]; for (let t = 1; t < 420 && D.pet; t++) { S.step(D); const o = D.things.find((x) => x.id === id); if (!o) break; if (t > 25) { const v = gain(D, m, o.x, o.y, 64, 72, q.care) - COST.schaf; if (v > pick.v + 5 && (!sheep || v > sheep.v)) sheep = { v, t, f }; } } }
    if (sheep) { runs.push([0, "w", "schaf"], [25, 0, sheep.f > 0 ? 0 : 2048], [0, "f", 100], [sheep.t, 0, null], [0, "f", 100], [60, 0, null]); return { runs, note: "schaf" }; }
    let b = pick.b; if (pick.at.runs.length && b.id) runs.push(...pick.at.runs, [8, 0, null]);
    if (!b.id || b.v < 1) { // nothing to hit from here: out of a hole, or a shot in their direction
      const tele = S.ammoOf(C, me.t, "tele") !== 0 && level > 1 && (rnd() < 0.5 || me.y > C.sea - 90); if (tele) { const spots = L.places(C.land).filter((s) => s[1] < C.sea - 160 && foes.every((e) => Math.abs(e.x - s[0]) > 90)); if (spots.length) { const s = spots[Math.floor(rnd() * spots.length)]; runs.push([0, "w", "tele"], [40, 0, null], [0, "p", s[0], s[1] - R - 3, 0], [20, 0, null]); return { runs, note: "tele" }; } }
      const e = foes.slice().sort((x, y) => Math.abs(x.x - me.x) - Math.abs(y.x - me.x))[0], dx = e ? e.x - me.x : 1; b = { id: "baz", aim: dx > 0 ? 3584 : 2560, p: Math.max(45, Math.min(100, 42 + Math.sqrt(Math.abs(dx)) * 1.9)), v: 0 }; if (gain(C, me, ...(flight(C, me, me.x, me.y, "baz", b.aim, b.p, 3) || [0, 9999]), 46, 48, 2) < -5) { runs.push([0, "e"]); return { runs, note: "pass" }; }
    }
    // the hand: a little beside, slowly there, then the bar
    const T = WEAPONS[b.id]; runs.push([0, "w", b.id]); if (T.fuse && b.fuse) runs.push([0, "u", b.fuse]); if (b.spot) { runs.push([45, 0, null], [0, "p", Math.round(b.spot[0] + (rnd() - 0.5) * q.aim * 0.9), Math.round(b.spot[1]), 0]); }
    else {
      const off = T.k === "charge" || b.id === "schrot" ? (rnd() + rnd() - 1) * q.aim * (b.id === "schrot" ? 0.8 : 1) : 0, aim = Math.round(b.aim + off) & 4095, f = cos(aim) >= 0 ? 1 : -1; let a = f > 0 ? 0 : 2048; const from = a, turn = ((aim - a + 2048) & 4095) - 2048, n = 14 + Math.floor(rnd() * 8); for (let i = 1; i <= n; i++) { const u = i / n, s = u * u * (3 - 2 * u); a = Math.round(from + turn * s) & 4095; runs.push([2, 0, a]); } runs.push([10 + Math.floor(rnd() * 14), 0, aim]);
      if (T.k === "charge") { const p = Math.max(8, Math.min(100, b.p + (rnd() + rnd() - 1) * q.pow)); runs.push([Math.max(1, Math.round(p / 100 * FULL)), CHARGE, aim], [0, "f", Math.round(p * 10) / 10]); } else if (b.id === "schrot") runs.push([0, "f", 100], [34, 0, aim], [0, "f", 100]); else runs.push([0, "f", 100]);
    }
    // where to go afterwards: try standing, left and right in a copy
    let run = null; for (const way of [null, LEFT, RIGHT]) { const D = copy(W), tail = way === null ? [[(T.run || 1) * HZ, 0, null]] : [[12, way, null], [0, "j"], [38, way, null], [0, "j"], [Math.max(1, (T.run || 1) * HZ - 50), way, null]], h0 = D.worms.map((w) => w.hp); S.feed(D, runs.concat(tail)); S.finish(D); let v = way === null ? 1 : 0; D.worms.forEach((w, i) => { const n = h0[i] - (w.gone ? 0 : w.hp); v -= (i === W.who ? 2 : w.t === me.t ? 1.4 : -1) * n; }); if (!run || v > run.v) run = { v, tail }; if (level === 1) break; }
    runs.push(...run.tail); return { runs, note: b.id, v: b.v, real: run.v };
  }
  return { LV, think, gain, flight, reach, look };
});
