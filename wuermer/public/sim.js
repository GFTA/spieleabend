// The world of Würmer in steps of 1/50 s: worms, shots, mines, crates, rope, water. Shared by the engine (also on the server) and the browser. No DOM.
//
// Deterministic on purpose, like land.js: only + - * / and Math.sqrt. A turn is nothing but its beginning (a small plain object) and the list of what was
// pressed: runs [steps, keys, aim] and commands [0, name, ...]. Whoever plays it back sees exactly the same, so only the presses travel.
//
// W.m: "drop" (a crate comes down), "go" (somebody plays; W.hold: the clock waits so long), "back" (a shot has left, time to run), "rest" (until everything
// lies still), "count" (damage is taken off, the dead go one by one), "end". begin() starts the next turn.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./land.js"));
  else root.WuermerSim = factory(root.WuermerLand);
})(typeof self !== "undefined" ? self : this, function (L) {
  "use strict";
  const { sin, cos, rand, between, WORLDS } = L;
  const HZ = 50, R = 9;                        // steps a second; a worm is a ball of this radius for the ground
  const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, CHARGE = 16; // keys; CHARGE is only for the eye (the bar that fills)
  const HURT_V = 8.6, WALK = 1.2, CLIMB = 2.6; // from this speed on landing hurts; steps a walking worm takes, and how high
  const FULL = 60;                             // so many steps until the bar is full

  // ---------- weapons ----------
  // n: name, k: how it is used: "charge" (aim + power), "aim" (direction only), "drop" (at the feet), "spot" (a place on the map), "tool"
  // ammo: at the start of a normal game (-1: without end), much: with many weapons, w: how often in a crate, fuse: seconds can be chosen, run: time to get away
  const WEAPONS = {
    baz: { n: "Bazooka", k: "charge", ammo: -1, much: -1, w: 0, wind: 1, run: 3, t: "Fliegt im Bogen, der Wind trägt sie weg." },
    nade: { n: "Granate", k: "charge", ammo: -1, much: -1, w: 0, fuse: 1, run: 4, t: "Springt und rollt, bis die Zeit um ist." },
    split: { n: "Splittergranate", k: "charge", ammo: 2, much: 5, w: 3, fuse: 1, run: 4, t: "Zerspringt in fünf kleine Bomben." },
    schrot: { n: "Schrotflinte", k: "aim", ammo: -1, much: -1, w: 0, shots: 2, run: 3, t: "Zwei Schüsse, immer geradeaus." },
    faust: { n: "Feuerfaust", k: "aim", ammo: -1, much: -1, w: 0, run: 3, t: "Ein Sprung nach oben, durch Erde und Gegner." },
    bat: { n: "Schläger", k: "aim", ammo: 1, much: 3, w: 2, run: 3, t: "Schickt den Nachbarn auf eine Reise." },
    mine: { n: "Mine", k: "drop", ammo: 2, much: 4, w: 2, run: 5, t: "Bleibt liegen und wartet auf Besuch." },
    dyn: { n: "Dynamit", k: "drop", ammo: 1, much: 3, w: 2, run: 5, t: "Fünf Sekunden, dann ein großes Loch." },
    brand: { n: "Brandflasche", k: "charge", ammo: 1, much: 3, w: 3, wind: 1, run: 4, t: "Zerbricht und brennt eine Weile." },
    schaf: { n: "Schaf", k: "drop", ammo: 1, much: 2, w: 2, run: 4, t: "Hüpft los. Noch einmal auslösen, dann knallt es." },
    luft: { n: "Luftangriff", k: "spot", ammo: 1, much: 2, w: 2, run: 3, t: "Fünf Raketen von oben auf einen Punkt." },
    ban: { n: "Bananenbombe", k: "charge", ammo: 0, much: 1, w: 1, fuse: 1, run: 5, t: "Eine Banane, dann viele Bananen." },
    gott: { n: "Gottlose Granate", k: "charge", ammo: 0, much: 1, w: 1, run: 5, t: "Kommt zur Ruhe, dann kommt niemand mehr zur Ruhe." },
    super: { n: "Superschaf", k: "drop", ammo: 0, much: 1, w: 1, run: 3, t: "Fliegt. Links und rechts lenkt es." },
    klav: { n: "Omas Klavier", k: "spot", ammo: 0, much: 1, w: 1, run: 4, t: "Fällt vom Himmel und spielt sich durch die Erde." },
    seil: { n: "Seil", k: "tool", ammo: 3, much: 8, w: 2, t: "Schießen, schwingen, loslassen." },
    jet: { n: "Düsenrucksack", k: "tool", ammo: 1, much: 3, w: 2, t: "Fliegen, solange der Tank reicht." },
    tele: { n: "Teleporter", k: "spot", ammo: 1, much: 3, w: 1, t: "Bringt dich an einen freien Platz. Danach ist der Zug vorbei." },
    traeger: { n: "Stahlträger", k: "spot", ammo: 2, much: 5, w: 1, t: "Brücke oder Schutzwand." },
    brenner: { n: "Schweißbrenner", k: "aim", ammo: 1, much: 3, w: 1, run: 3, t: "Gräbt einen Gang nach vorn." },
    bohrer: { n: "Bohrer", k: "drop", ammo: 1, much: 3, w: 1, run: 3, t: "Gräbt senkrecht nach unten." }
  };
  const IDS = Object.keys(WEAPONS), AMMO = ["ammo", "much", "wild"], own = (o, k) => (typeof k === "string") && Object.prototype.hasOwnProperty.call(o, k);

  // ---------- making a world ----------
  // teams: how many, each: worms per team, hp, world, seed, arms: 0 normal, 1 many, 2 everything without end, flood: from which round on the water rises (0: never), secs per turn
  function create({ teams, each, hp, world, seed, arms = 0, flood = 0, secs = 45 }) {
    const w = Math.min(3000, Math.max(1800, 1500 + teams * each * 70)), W = { seed: seed | 0, rnd: (seed ^ 0x5bd1e995) | 0, world, w, sea: L.SEA, k: 0, m: "end", c: 0, hold: 0, left: 0, secs, flood, teams, team: -1, who: -1, nx: [], turns: 0, round: 0, wind: 0, id: 1, sel: [], fuse: [], ammo: [], worms: [], things: [], cuts: [], used: null, shots: 0, fresh: false };
    attach(W); const M = W.land, spots = L.places(M), taken = [];
    // far from each other: of some random places always the one with the most room around it
    const place = (gap) => { let best = null, bd = -1; for (let i = 0; i < 26 && spots.length; i++) { const p = spots[Math.floor(rand(W) * spots.length)]; let d = 1e9; for (const t of taken) { const dx = p[0] - t[0], dy = p[1] - t[1]; d = Math.min(d, dx * dx + dy * dy); } if (d > bd) { bd = d; best = p; } if (d > gap * gap) break; } best = best || [W.w / 2, 100]; taken.push(best); return best; };
    const n = teams * each, gap = (w - 200) / n * 0.8, at = []; for (let i = 0; i < n; i++) at.push(place(gap)); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand(W) * (i + 1)); [at[i], at[j]] = [at[j], at[i]]; }
    for (let t = 0; t < teams; t++) { W.nx.push(-1); W.sel.push("baz"); W.fuse.push(3); W.ammo.push(IDS.map((id) => (arms === 2 ? -1 : WEAPONS[id][AMMO[arms]]))); }
    for (let i = 0; i < n; i++) { const [x, y] = at[i]; W.worms.push({ t: i % teams, i: Math.floor(i / teams), x, y: y - R - 1, vx: 0, vy: 0, on: 1, bl: 0, hp, hurt: 0, gone: 0, f: x < w / 2 ? 1 : -1, aim: x < w / 2 ? 0 : 2048 }); }
    for (let i = 0; i < Math.round(n * 0.4) + 1; i++) { const [x, y] = place(120); thing(W, "mine", x, y - 7, 0, 0, { s: 0, arm: 0 }); }
    for (let i = 0; i < Math.round(n * 0.3) + 1; i++) { const [x, y] = place(120); thing(W, "fass", x, y - 13, 0, 0, { s: 0 }); }
    for (const q of W.things) q.on = 1; return W;
  }
  // land and events hang on a state without being part of it (JSON leaves them out)
  function attach(W, land) { Object.defineProperty(W, "land", { value: land || L.of(W.seed, W.world, W.w, W.cuts), writable: true, enumerable: false, configurable: true }); Object.defineProperty(W, "ev", { value: [], writable: true, enumerable: false, configurable: true }); return W; }
  const snapshot = (W) => JSON.parse(JSON.stringify(W));

  // ---------- the ground ----------
  function solid(W, x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < W.w && y < L.H && W.land.m[y * W.w + x] !== 0; }
  const RING = [], INNER = []; for (let i = 0; i < 16; i++) { RING.push([cos(i * 256), sin(i * 256)]); } for (const q of [0.35, 0.7, 1.12]) for (let i = 0; i < 16; i++) INNER.push([cos(i * 256 + 128) * q, sin(i * 256 + 128) * q]);
  const hits = (W, x, y, r) => { for (let i = 0; i < 16; i++) if (solid(W, x + RING[i][0] * r, y + RING[i][1] * r)) return true; return false; };
  const N = [0, 0]; // the way out of the ground around (x, y)
  function normal(W, x, y, r) { let a = 0, b = 0; for (const [u, v] of INNER) if (solid(W, x + u * r, y + v * r)) { a -= u; b -= v; } const l = Math.sqrt(a * a + b * b); if (l < 0.01) { N[0] = 0; N[1] = -1; } else { N[0] = a / l; N[1] = b / l; } return N; }
  function cut(W, x, y, r) { x = Math.round(x); y = Math.round(y); W.cuts.push(x, y, r); L.cut(W.land, x, y, r); W.ev.push(["cut", x, y, r]); }

  const thing = (W, k, x, y, vx, vy, more) => { const o = Object.assign({ id: W.id++, k, x, y, vx, vy, on: 0, a: 0 }, more); W.things.push(o); return o; };
  const active = (W) => W.worms[W.who], alive = (w) => !w.gone && w.hp > 0, teamAlive = (W, t) => W.worms.some((w) => w.t === t && alive(w));
  const say = (W, ...e) => { W.ev.push(e); };

  // ---------- an explosion ----------
  // hole: radius, dmg: at its middle, push: how far it throws. Everything near is hit, less with the distance
  function boom(W, x, y, hole, dmg, push = 1, from = null) {
    say(W, "boom", x, y, hole); if (hole > 0) cut(W, x, y, hole); const far = Math.max(26, hole * 1.75) + R;
    for (const w of W.worms) { if (w.gone) continue; const dx = w.x - x, dy = w.y - y, d = Math.sqrt(dx * dx + dy * dy); if (d > far) continue; const q = 1 - d / far, s = d < 1 ? 1 : d; if (w.hp > 0) { const n = Math.max(1, Math.round(dmg * Math.min(1, q * 1.25))); w.hurt += n; say(W, "ouch", w.t, w.i, n); } const v = (3 + 9 * q) * push; shove(w, dx / s * v, dy / s * v - 2.4 * push); }
    for (const o of W.things) { if (o === from || o.dead) continue; const dx = o.x - x, dy = o.y - y, d = Math.sqrt(dx * dx + dy * dy); if (d > far) continue; const q = 1 - d / far, s = d < 1 ? 1 : d;
      if (o.k === "fass" || o.k === "kiste") { if (!o.s) o.s = 4 + Math.floor(d / 14); } else if (o.k === "mine" && !o.s) o.s = 20 + Math.floor(rand(W) * 50); if (o.k === "mine" || o.k === "fass" || o.k === "grab" || o.k === "dyn") { o.vx += dx / s * 7 * q; o.vy += dy / s * 7 * q - 2; o.on = 0; } }
  }
  function shove(w, vx, vy) { w.vx += vx; w.vy += vy; const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy); if (v > 15) { w.vx *= 15 / v; w.vy *= 15 / v; } w.on = 0; w.bl = 1; w.rope = null; w.jet = 0; w.dig = 0; w.up = 0; }

  // ---------- worms ----------
  function walk(W, w, dir) {
    w.f = dir; const x = w.x + dir * WALK; for (let up = 0; up <= CLIMB; up += 0.5) if (!hits(W, x, w.y - up, R)) { w.x = x; w.y -= up; let d = 0; while (d < 4 && !hits(W, x, w.y + 0.5, R)) { w.y += 0.5; d += 0.5; } if (d >= 4) { w.on = 0; w.vx = dir * WALK; w.vy = 0.5; } w.go = (w.go || 0) + 1; return true; } return false;
  }
  function moveWorm(W, w, g) {
    if (w.gone) return; if (w.y > W.sea + 4) { sink(W, w); return; } if (w.x < -260 || w.x > W.w + 260) { w.x = Math.max(-260, Math.min(W.w + 260, w.x)); w.vx = 0; }
    if (w.rope) { swing(W, w, g); return; } if (w.dig || w.up) return;
    if (w.on) { if (!(w.on === 2 ? hits(W, w.x, w.y, R + 2.5) : hits(W, w.x, w.y + 1, R))) { w.on = 0; w.vx = 0; w.vy = 0; } else return; }
    if (!w.jet && wedged(W, w)) { w.bl = 0; return; }
    if (hits(W, w.x, w.y, R)) { normal(W, w.x, w.y, R); const nx = N[0], ny = N[1]; let i = 0; while (i++ < 8 && hits(W, w.x, w.y, R)) { w.x += nx; w.y += ny; } } // pushed out of the ground
    w.vy += w.jet ? g * 0.75 : g; if (w.vy > 16) w.vy = 16; if (w.jet) { w.vx *= 0.975; w.vy *= 0.985; }
    const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy), n = Math.max(1, Math.ceil(v / 3)); for (let i = 0; i < n; i++) {
      const x = w.x + w.vx / n, y = w.y + w.vy / n; if (!hits(W, x, y, R)) { w.x = x; w.y = y; continue; }
      normal(W, x, y, R); const nx = N[0], ny = N[1], vn = w.vx * nx + w.vy * ny; if (vn >= 0) { w.x += nx * 0.6; w.y += ny * 0.6; break; } const hit = -vn, floor = ny < -0.45, slip = WORLDS[W.world].slip;
      if (floor && hit > HURT_V && !w.jet && w.hp > 0) { const q = Math.min(45, Math.round((hit - HURT_V) * 5)); if (q > 0) { w.hurt += q; say(W, "ouch", w.t, w.i, q, 1); } }
      if (floor && (!w.bl || hit < 2.6 && v < 4.5)) { const tx = w.vx - vn * nx; if (w.bl && slip && Math.abs(tx) > 0.7) { w.vx = tx * 0.985; w.vy = (w.vy - vn * ny) * 0.985 - 0.05; w.y += ny * 0.4; break; } w.vx = w.vy = 0; w.on = 1; w.bl = 0; w.jet = w.jet ? w.jet : 0; if (hit > 2.5) say(W, "land", w.x, w.y, hit); break; }
      const e = w.bl ? 1.45 : 1.2, rub = w.bl ? (slip ? 0.97 : 0.8) : 0.95; w.vx -= e * vn * nx; w.vy -= e * vn * ny; const t = w.vx * -ny + w.vy * nx, u = w.vx * nx + w.vy * ny; w.vx = -ny * t * rub + nx * u; w.vy = nx * t * rub + ny * u; if (hit > 2.5) say(W, "bump", w.x, w.y, hit); break;
    }
  }
  function sink(W, w) { w.gone = 1; w.hp = 0; w.hurt = 0; w.rope = null; w.jet = 0; w.vx = w.vy = 0; w.on = 1; say(W, "drown", w.x, w.t, w.i); }

  // ---------- the rope: the last of w.rope.p is where it hangs, the ones before are corners it lies around ----------
  function clear(W, x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy), n = Math.floor(l / 2); for (let i = 2; i < n - 5; i++) if (solid(W, x0 + dx * i / n, y0 + dy * i / n)) return i / n; return 0; }
  function hook(W, w, aim) {
    const c = cos(aim), s = sin(aim); for (let d = 14; d < 430; d += 2) { const x = w.x + c * d, y = w.y + s * d; if (y < -400) break; if (solid(W, x, y)) { if (d < 24) break; w.rope = { p: [[x - c * 2, y - s * 2]], s: [], l: d - 2 }; w.on = 0; w.bl = 0; say(W, "hook", x, y); return true; } }
    say(W, "miss", w.x + c * 430, w.y + s * 430); return false;
  }
  function swing(W, w, g) {
    const r = w.rope; let [ax, ay] = r.p[r.p.length - 1]; w.vy += g; const k = W.keys;
    if (k & UP && r.l > 18) r.l -= 3.2; if (k & DOWN && r.l + r.p.length * 2 < 470) r.l += 3.2;
    { const dx = w.x - ax, dy = w.y - ay, d = Math.sqrt(dx * dx + dy * dy) || 1; if (dy > -20) { const q = (k & RIGHT ? 0.15 : 0) - (k & LEFT ? 0.15 : 0); w.vx += q * dy / d; w.vy -= q * dx / d; } if (k & 3) w.f = k & RIGHT ? 1 : -1; } w.vx *= 0.997; w.vy *= 0.997;
    const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy); if (v > 13) { w.vx *= 13 / v; w.vy *= 13 / v; } const x0 = w.x, y0 = w.y, n = Math.max(1, Math.ceil(v / 4));
    for (let i = 0; i < n; i++) {
      let x = w.x + w.vx / n, y = w.y + w.vy / n; const dx = x - ax, dy = y - ay, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
      if (d > r.l) { const q = Math.max(r.l, d - 4); x = ax + ux * q; y = ay + uy * q; const o = w.vx * ux + w.vy * uy; if (o > 0) { w.vx -= o * ux; w.vy -= o * uy; } }
      if (hits(W, x, y, R)) { normal(W, x, y, R); const vn = w.vx * N[0] + w.vy * N[1]; if (vn < 0) { w.vx -= 1.7 * vn * N[0]; w.vy -= 1.7 * vn * N[1]; if (vn < -2) say(W, "bump", w.x, w.y, -vn); } r.l = Math.min(r.l + 1, Math.sqrt((w.x - ax) * (w.x - ax) + (w.y - ay) * (w.y - ay)) + 1); if (!hits(W, w.x + N[0], w.y + N[1], R)) { w.x += N[0]; w.y += N[1]; } break; }
      w.x = x; w.y = y;
    }
    { const dx = w.x - ax, dy = w.y - ay, d = Math.sqrt(dx * dx + dy * dy); if (d > r.l + 2) r.l = d - 2; } // it cannot be pulled through the ground
    // it lies around a corner: from the blocked point back towards where the rope was a moment ago, until the air begins
    const t = clear(W, ax, ay, w.x, w.y); if (t && r.p.length < 14) { for (let i = 1; i <= 24; i++) { const q = i / 24, ex = w.x + (x0 - w.x) * q, ey = w.y + (y0 - w.y) * q, x = ax + (ex - ax) * t, y = ay + (ey - ay) * t; if (!solid(W, x, y)) { const dx = x - ax, dy = y - ay, d = Math.sqrt(dx * dx + dy * dy); if (d > 3) { const c = dx * (w.y - y) - dy * (w.x - x); r.p.push([x, y]); r.s.push(c >= 0 ? 1 : -1); r.l = Math.max(12, r.l - d); } break; } } }
    else if (r.p.length > 1) { const [bx, by] = r.p[r.p.length - 2], dx = ax - bx, dy = ay - by, c = dx * (w.y - ay) - dy * (w.x - ax); if ((c >= 0 ? 1 : -1) !== r.s[r.s.length - 1] && !clear(W, bx, by, w.x, w.y)) { r.p.pop(); r.s.pop(); r.l += Math.sqrt(dx * dx + dy * dy); } }
    if (w.y > W.sea + 4) sink(W, w);
  }

  // ---------- things that fly, roll and lie around ----------
  const BALL = {  nade: [5, 0.52], split: [5, 0.5], ban: [6, 0.72], gott: [7, 0.4], mine: [6, 0.3], dyn: [6, 0.12], fass: [12, 0.15], kiste: [12, 0.1], grab: [9, 0.1], flam: [2, 0] };
  // Wedged between two slopes something round would tremble forever: hardly moved for half a second = it lies (on: 2, then any ground around it holds it)
  function wedged(W, o) { if (W.k % 25 !== 0) return false; const d = o.px === undefined ? 9 : Math.abs(o.x - o.px) + Math.abs(o.y - o.py); o.px = o.x; o.py = o.y; if (d < 2 && hits(W, o.x, o.y, (BALL[o.k] || [R])[0] + 2.5)) { o.on = 2; o.vx = o.vy = 0; return true; } return false; }
  const held = (W, o, r) => (o.on === 2 ? hits(W, o.x, o.y, r + 2.5) : hits(W, o.x, o.y + 1.5, r));
  // one step of something round. Returns how hard it touched the ground (0: not)
  function roll(W, o, g) {
    const [r, e] = BALL[o.k]; if (o.on) { if (W.k % 3 || held(W, o, r)) return 0; o.on = 0; } if (wedged(W, o)) return 0; let touch = 0; o.vy += g; if (o.vy > 15) o.vy = 15; const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy), n = Math.max(1, Math.ceil(v / 4));
    for (let i = 0; i < n; i++) { const x = o.x + o.vx / n, y = o.y + o.vy / n; if (!hits(W, x, y, r)) { o.x = x; o.y = y; continue; } normal(W, x, y, r); const nx = N[0], ny = N[1], vn = o.vx * nx + o.vy * ny; if (vn >= 0) { o.x += nx * 0.7; o.y += ny * 0.7; break; } touch = -vn; const tx = o.vx - vn * nx, ty = o.vy - vn * ny, slip = WORLDS[W.world].slip ? 0.985 : 0.94; o.vx = tx * slip - e * vn * nx; o.vy = ty * slip - e * vn * ny; if (-vn * e < 0.5 && Math.sqrt(tx * tx + ty * ty) < 0.55 && ny < -0.5) { o.vx = o.vy = 0; o.on = 1; } break; }
    o.a += o.vx * 0.1; return touch;
  }
  const near = (W, o, r, skip) => { for (const w of W.worms) { if (w.gone || w === skip) continue; const dx = w.x - o.x, dy = w.y - o.y; if (dx * dx + dy * dy < r * r) return w; } return null; };
  function burst(W, o, kind, n, speed) { for (let i = 0; i < n; i++) { const a = 3072 + Math.floor((i - (n - 1) / 2) * 1500 / n) + Math.floor(between(W, -60, 60)), v = speed * between(W, 0.8, 1.15); thing(W, kind, o.x, o.y - 6, cos(a) * v, sin(a) * v, { t: 0 }); } }
  function fire(W, x, y, n, speed) { for (let i = 0; i < n; i++) { const a = Math.floor(between(W, 2048, 4096)), v = speed * between(W, 0.3, 1); thing(W, "flam", x + between(W, -6, 6), y - 6, cos(a) * v, sin(a) * v, { t: Math.floor(between(W, 130, 230)) }); } }
  // returns true while it keeps the turn from ending
  function moveThing(W, o, g) {
    const wind = W.wind * 0.0007, by = o.by ? W.worms[o.by - 1] : null;
    if (o.y > W.sea + 6) { o.dead = 1; if (o.k !== "flam") say(W, "plop", o.x, o.k); if (o.id === W.pet) W.pet = 0; return false; } if (o.x < -700 || o.x > W.w + 700 || o.y < -3000) { o.dead = 1; if (o.id === W.pet) W.pet = 0; return false; }
    switch (o.k) {
      case "baz": case "brand": case "bit": case "raket": case "bitban": {
        if (o.k !== "raket") { o.vy += g; if (o.k !== "bit" && o.k !== "bitban") o.vx += wind; } const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy), n = Math.max(1, Math.ceil(v / 4)); o.t++;
        for (let i = 0; i < n; i++) { o.x += o.vx / n; o.y += o.vy / n; if (solid(W, o.x, o.y) || near(W, o, R + 4, o.t < 9 ? by : null)) { o.dead = 1; if (o.k === "baz") boom(W, o.x, o.y, 46, 48); else if (o.k === "bit") boom(W, o.x, o.y, 28, 22, 0.8); else if (o.k === "bitban") boom(W, o.x, o.y, 48, 50); else if (o.k === "raket") boom(W, o.x, o.y, 34, 32, 0.9); else { boom(W, o.x, o.y, 12, 8, 0.4); fire(W, o.x, o.y, 22, 5); } return true; } } return true; }
      case "nade": case "split": case "ban": { const q = roll(W, o, g); if (q > 0.8) say(W, "tock", o.x, o.y, q); if (--o.t <= 0) { o.dead = 1; if (o.k === "nade") boom(W, o.x, o.y, 46, 48); else if (o.k === "split") { boom(W, o.x, o.y, 26, 20, 0.7); burst(W, o, "bit", 5, 6.4); } else { boom(W, o.x, o.y, 48, 50); burst(W, o, "bitban", 5, 8.6); } } return true; }
      case "gott": { const q = roll(W, o, g); if (q > 0.8) say(W, "tock", o.x, o.y, q); if (o.s) { if (--o.s <= 0) { o.dead = 1; boom(W, o.x, o.y, 104, 95, 1.35); } } else if (--o.t <= 0 && (o.on || o.t < -150)) { o.s = 85; say(W, "choir", o.x, o.y); } return true; }
      case "dyn": { roll(W, o, g); if (--o.t <= 0) { o.dead = 1; boom(W, o.x, o.y, 70, 75, 1.15); } return true; }
      case "mine": { roll(W, o, g); if (o.arm > 0) { o.arm--; return !o.on || W.m !== "back"; } if (o.s) { if (--o.s <= 0) { o.dead = 1; boom(W, o.x, o.y, 44, 45); } return true; } if (near(W, o, 30)) { o.s = 50 + Math.floor(rand(W) * 100); say(W, "click", o.x, o.y); return true; } return !o.on; }
      case "fass": { roll(W, o, g); if (o.s && --o.s <= 0) { o.dead = 1; boom(W, o.x, o.y, 50, 40); fire(W, o.x, o.y, 14, 5.5); } return !!o.s || !o.on; }
      case "kiste": { if (o.air) { o.vy = 1.7; o.y += 1.7; if (hits(W, o.x, o.y + 2, 12)) { o.air = 0; o.on = 1; o.vy = 0; say(W, "crate", o.x, o.y); } } else roll(W, o, g); if (o.s && --o.s <= 0) { o.dead = 1; boom(W, o.x, o.y, 40, 32); return true; } const w = o.dead ? null : near(W, o, 24); if (w && w.hp > 0) { o.dead = 1; take(W, w, o); } return !!o.s || !!o.air || !o.on; }
      case "grab": roll(W, o, g); return !o.on;
      case "flam": { if (!o.on) roll(W, o, g * 0.7); else if (o.t % 5 === 0 && !solid(W, o.x, o.y + 4)) o.on = 0; if (o.t % 14 === o.id % 14) { const w = near(W, o, 15); if (w && w.hp > 0) { w.hurt += 2; say(W, "burn", w.t, w.i, 2); } } for (const q of W.things) if (o.t % 20 === 0 && (q.k === "fass" || q.k === "kiste") && !q.s && !q.air && Math.abs(q.x - o.x) < 16 && Math.abs(q.y - o.y) < 18) q.s = 12; if (--o.t <= 0) { o.dead = 1; if (o.id % 2 === 0) cut(W, o.x, o.y + 2, 7); } return true; }
      case "schaf": {
        if (--o.t <= 0) { o.dead = 1; W.pet = 0; boom(W, o.x, o.y, 64, 72, 1.1); return true; }
        if (o.on) { const x = o.x + o.f * 1.9; let ok = false; for (let up = 0; up <= 5; up += 1) if (!hits(W, x, o.y - up, 8)) { o.x = x; o.y -= up; ok = true; let d = 0; while (d < 5 && !hits(W, x, o.y + 1, 8)) { o.y += 1; d++; } if (d >= 5) { o.on = 0; o.vx = o.f * 1.9; o.vy = 0; } break; } if (!ok || o.t % 60 === 0) { o.on = 0; o.vx = o.f * 2.4; o.vy = -5; o.tries = ok ? 0 : (o.tries || 0) + 1; if (o.tries > 1) { o.f = -o.f; o.vx = -o.vx; o.tries = 0; } } }
        else { o.vy += g; if (o.vy > 14) o.vy = 14; const n = Math.max(1, Math.ceil(Math.sqrt(o.vx * o.vx + o.vy * o.vy) / 3)); for (let i = 0; i < n; i++) { if (!hits(W, o.x + o.vx / n, o.y + o.vy / n, 8)) { o.x += o.vx / n; o.y += o.vy / n; } else if (o.vy >= 0 && hits(W, o.x, o.y + 3, 8)) { o.on = 1; o.vy = 0; break; } else { o.vx = 0; if (o.vy < 0) o.vy = 0; if (!hits(W, o.x, o.y + 1, 8)) o.y += 1; else { o.on = 1; break; } } } } return true; }
      case "super": { if (--o.t <= 0) { o.dead = 1; W.pet = 0; boom(W, o.x, o.y, 62, 70, 1.1); return true; } if (W.pet === o.id) { if (W.keys & LEFT) o.h -= 44; if (W.keys & RIGHT) o.h += 44; } o.vx = cos(o.h) * 5.4; o.vy = sin(o.h) * 5.4; o.f = o.vx < 0 ? -1 : 1; for (let i = 0; i < 2; i++) { o.x += o.vx / 2; o.y += o.vy / 2; if (hits(W, o.x, o.y, 7) || near(W, o, R + 7, o.t > 670 ? by : null)) { o.dead = 1; W.pet = 0; boom(W, o.x, o.y, 62, 70, 1.1); break; } } return true; }
      case "klav": { o.vy += g * 1.4; if (o.vy > 13) o.vy = 13; const n = Math.ceil(Math.abs(o.vy) / 4) || 1; for (let i = 0; i < n; i++) { o.y += o.vy / n; if (o.vy > 0 && (hits(W, o.x, o.y, 22) || near(W, o, 26))) { boom(W, o.x, o.y + 16, 58, 62, 0.9, o); say(W, "piano", o.x, o.y); o.vy = -5; if (++o.n >= 5) o.dead = 1; break; } } return true; }
      default: o.dead = 1; return false;
    }
  }
  function take(W, w, o) { if (o.c === "hp") { w.hp += o.q; say(W, "take", o.x, o.y, "hp", o.q, w.t, w.i); return; } const i = IDS.indexOf(o.c); if (W.ammo[w.t][i] >= 0) W.ammo[w.t][i] += o.q; say(W, "take", o.x, o.y, o.c, o.q, w.t, w.i); }

  // ---------- using a weapon ----------
  const ammoOf = (W, t, id) => W.ammo[t][IDS.indexOf(id)], spend = (W, id) => { const a = W.ammo[W.team], i = IDS.indexOf(id); if (a[i] > 0) a[i]--; };
  function fired(W, id) { const w = WEAPONS[id]; spend(W, id); W.used = id; W.m = "back"; W.left = (w.run || 0) * HZ; W.hold = 0; W.fresh = false; }
  // can the active worm use weapons right now?
  const ready = (W) => W.m === "go" && (!W.used || W.shots > 0);
  function command(W, c) {
    const w = active(W), g = W.m === "go"; if (!w || (!g && W.m !== "back") || w.gone) return false; const name = c[1];
    if (name === "j" || name === "b") { W.hold = 0; W.fresh = false; const late = name === "b" && !w.on && w.jk && W.k - w.jk <= 14; if (!w.on && !late || w.dig || w.up || w.rope || w.jet || W.pet && W.things.some((o) => o.id === W.pet && o.k === "super")) return false; w.jk = name === "j" ? W.k : 0; w.on = 0; // a second press just after the jump turns it into a somersault
      w.bl = 0; const s = WORLDS[W.world].g / 0.24, q = 0.5 + 0.5 * s; if (name === "j") { w.vx = w.f * 2.15; w.vy = -4.3 * q; } else { w.vx = -w.f * 0.95; w.vy = -6.1 * q; } say(W, "jump", w.x, w.y, name); return true; }
    if (name === "s") { if (!g || !W.fresh) return false; const l = W.worms.filter((q) => q.t === W.team && alive(q)); if (l.length < 2) return false; const n = l[(l.indexOf(w) + 1) % l.length]; W.who = W.worms.indexOf(n); W.nx[W.team] = n.i; say(W, "pick", n.t, n.i); return true; }
    if (name === "e") { if (!g) return false; W.hold = 0; W.fresh = false; settle(W); return true; }
    if (name === "u") { if (!Number.isInteger(c[2]) || c[2] < 1 || c[2] > 5) return false; W.fuse[W.team] = c[2]; return true; }
    if (name === "w") { if (!g || !own(WEAPONS, c[2]) || W.used || w.dig || W.pet || !ammoOf(W, W.team, c[2])) return false; if (w.rope || w.jet) return false; W.sel[W.team] = c[2]; return true; }
    const id = W.sel[W.team], T = WEAPONS[id];
    if (name === "f") { // power 0..100
      const pet = W.pet && W.things.find((o) => o.id === W.pet); if (pet) { if (pet.t > 690) return false; pet.t = 1; return true; }
      if (w.rope) { w.rope = null; w.bl = 0; say(W, "free"); return true; } if (w.jet) { w.jet = 0; return true; } if (w.dig) { w.dig = 0; w.on = 0; return true; }
      if (!ready(W) || w.up) return false; const p = Number.isFinite(c[2]) ? Math.max(0, Math.min(100, c[2])) : 100, a = w.aim, x = w.x + cos(a) * 13, y = w.y - 3 + sin(a) * 13, v = 2 + p * 0.142, by = W.who + 1;
      if (T.k === "spot") return false; if (T.k !== "tool" && !w.on && id !== "faust") return false; W.hold = 0; W.fresh = false; w.f = cos(a) >= 0 ? 1 : -1;
      if (T.k === "charge") { const o = thing(W, id, x, y, cos(a) * v, sin(a) * v, { t: id === "baz" || id === "brand" ? 0 : id === "gott" ? 110 : W.fuse[W.team] * HZ, by }); if (BALL[id] && hits(W, o.x, o.y, BALL[id][0])) { o.x = w.x; o.y = w.y - 6; } W.look = o.id; fired(W, id); say(W, "shot", id, x, y); return true; }
      switch (id) {
        case "schrot": { say(W, "shot", id, x, y); let ex = x, ey = y; for (let d = 0; d < 1500; d += 3) { ex = x + cos(a) * d; ey = y + sin(a) * d; const q = near(W, { x: ex, y: ey }, 12, w); if (q || solid(W, ex, ey) || W.things.some((o) => (o.k === "fass" || o.k === "kiste") && Math.abs(o.x - ex) < 12 && Math.abs(o.y - ey) < 13)) { boom(W, ex, ey, 17, 26, 0.62); break; } } say(W, "ray", x, y, ex, ey); if (!W.shots) { spend(W, id); W.used = id; W.shots = 1; } else { W.shots = 0; W.m = "back"; W.left = T.run * HZ; } return true; }
        case "faust": w.up = 16; w.on = 0; w.hitlist = []; fired(W, id); say(W, "shot", id, x, y); return true;
        case "bat": { fired(W, id); say(W, "shot", id, x, y); for (const q of W.worms) { if (q === w || q.gone) continue; const dx = q.x - w.x, dy = q.y - w.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 38 && (d < 8 || (dx * cos(a) + dy * sin(a)) / d > 0.35)) { if (q.hp > 0) { q.hurt += 30; say(W, "ouch", q.t, q.i, 30); } q.vx = q.vy = 0; shove(q, cos(a) * 13, sin(a) * 13 - 1.5); say(W, "whack", q.x, q.y); } } return true; }
        case "mine": thing(W, "mine", w.x + w.f * 13, w.y - 3, w.f * 1.6, -1, { s: 0, arm: 120 }); fired(W, id); say(W, "shot", id, x, y); return true;
        case "dyn": W.look = thing(W, "dyn", w.x + w.f * 13, w.y - 3, w.f * 1.2, -1, { t: 5 * HZ }).id; fired(W, id); say(W, "shot", id, x, y); return true;
        case "schaf": W.pet = W.look = thing(W, "schaf", w.x + w.f * 4, w.y, w.f * 2, -3, { t: 700, f: w.f, by }).id; fired(W, id); say(W, "shot", id, x, y); return true;
        case "super": W.pet = W.look = thing(W, "super", w.x + cos(a) * 16, w.y - 4 + sin(a) * 16, 0, 0, { t: 700, f: w.f, h: a, by }).id; fired(W, id); say(W, "shot", id, x, y); return true;
        case "brenner": { const q = sin(a), e = q < -0.3 ? -360 : q > 0.3 ? 360 : 0; w.dig = 210; w.da = w.f > 0 ? e & 4095 : 2048 - e; w.hitlist = []; fired(W, id); W.left += 210; return true; }
        case "bohrer": w.dig = 130; w.da = 1024; w.hitlist = []; fired(W, id); W.left += 130; return true;
        case "seil": { if (!W.ropes) { spend(W, id); W.ropes = 6; } if (W.ropes < 2 && !w.on) return false; if (w.on) W.ropes = Math.max(W.ropes, 5); W.ropes--; hook(W, w, a); return true; }
        case "jet": spend(W, id); w.jet = 330; w.on = 0; w.vy = -1; w.bl = 0; return true;
      }
      return false;
    }
    if (name === "p") { // a place on the map: x, y, turn of a girder 0..7
      const x = c[2], y = c[3]; if (!Number.isFinite(x) || !Number.isFinite(y) || x < -50 || x > W.w + 50 || y < -100 || y > L.H || !ready(W) || T.k !== "spot" || w.rope || w.jet) return false;
      if (id === "luft") { W.hold = 0; const d = w.f; for (let i = 0; i < 5; i++) thing(W, "raket", x + (i - 2) * 36 - d * 4 / 11 * (y + 500), -500 - i * 6, d * 4, 11, { t: 0 }); W.look = W.id - 3; fired(W, id); say(W, "plane", x, d); return true; }
      if (id === "klav") { W.look = thing(W, "klav", x, -420, 0, 4, { n: 0 }).id; fired(W, id); say(W, "plane", x, 0); return true; }
      if (id === "tele") { if (hits(W, x, y, R + 1) || y > W.sea - 14) return false; say(W, "tele", w.x, w.y, x, y); w.x = x; w.y = y; w.vx = w.vy = 0; w.on = 0; w.bl = 0; fired(W, id); W.left = 25; return true; }
      if (id === "traeger") { const t = c[4]; if (!Number.isInteger(t) || t < 0 || t > 7 || !girderFits(W, x, y, t)) return false; W.hold = 0; W.fresh = false; cut(W, x, y, -t - 1); spend(W, id); say(W, "clang", x, y); if (!ammoOf(W, W.team, id)) W.sel[W.team] = "baz"; return true; }
    }
    return false;
  }
  function girderFits(W, x, y, t) { const w = active(W); if (!w) return false; const dx = x - w.x, dy = y - w.y; if (dx * dx + dy * dy > 300 * 300) return false; const c = cos(t * 256), s = sin(t * 256), h = L.GIRDER[0] / 2; for (const q of W.worms) { if (q.gone) continue; const ex = q.x - x, ey = q.y - y, u = Math.abs(ex * c + ey * s), v = Math.abs(ey * c - ex * s); if (u < h + R && v < L.GIRDER[1] / 2 + R + 1) return false; } for (const o of W.things) if (Math.abs(o.x - x) < 20 && Math.abs(o.y - y) < 20) return false; let n = 0; for (let i = -5; i <= 5; i++) if (solid(W, x + c * h * i / 5.5, y + s * h * i / 5.5)) n++; return n < 7; }

  // ---------- one step ----------
  function settle(W) { W.m = "rest"; W.c = 0; W.calm = 0; W.left = 0; const w = active(W); if (w) { w.rope = null; w.jet = 0; if (w.dig || w.up) { w.dig = w.up = 0; w.on = 0; } } W.shots = 0; }
  // keys and aim of whoever plays (0 and null when nobody does)
  function step(W, keys = 0, aim = null) {
    W.k++; const g = WORLDS[W.world].g, w = active(W); W.keys = W.m === "go" || W.m === "back" ? keys : 0;
    if (W.m === "end") return;
    if (W.m === "drop") { if (--W.c <= 0 || !W.things.some((o) => o.air)) { W.m = "go"; } }
    else if (W.m === "go" || W.m === "back") {
      const pet = W.pet ? W.things.find((o) => o.id === W.pet) : null, steer = pet && pet.k === "super"; if (W.pet && !pet) W.pet = 0;
      if (w && !w.gone && !steer) {
        if (aim !== null && (aim & 4095) !== w.aim) { w.aim = aim & 4095; if (!(keys & 3) && !w.rope) w.f = cos(w.aim) >= 0 ? 1 : -1; }
        if (keys & 15) { if (W.hold) W.hold = 0; W.fresh = false; } const d = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0);
        if (w.dig) dig(W, w); else if (w.up) punch(W, w);
        else if (w.jet) { if (keys & UP) { w.vy -= g * 1.75; w.jet--; w.on = 0; } if (d) { w.vx += d * 0.16; w.f = d; w.jet--; if (w.on) { w.on = 0; w.vy -= g; } } const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy); if (v > 6.5) { w.vx *= 6.5 / v; w.vy *= 6.5 / v; } if (w.jet <= 0) w.jet = 0; }
        else if (w.on && !w.rope && d && !(keys & CHARGE)) walk(W, w, d);
      }
      if (W.m === "go") { if (W.hold > 0) W.hold--; else if (--W.left <= 0) settle(W); } else if (--W.left <= 0 && !(w && (w.dig || w.up)) && !steer) settle(W);
      if (w && (w.gone || w.hurt > 0 || w.hp <= 0) && W.m !== "rest") settle(W); // whoever hurts oneself has had it
    }
    let busy = false; for (const q of W.worms) { moveWorm(W, q, g); if (!q.on && !q.gone) busy = true; }
    for (let i = 0; i < W.things.length; i++) if (!W.things[i].dead && moveThing(W, W.things[i], g)) busy = true; if (W.things.some((o) => o.dead)) W.things = W.things.filter((o) => !o.dead);
    if (W.m === "rest") {
      W.calm = busy ? 0 : (W.calm || 0) + 1; if (++W.c > 1700) { W.calm = 99; W.things = W.things.filter((o) => ["mine", "fass", "kiste", "grab"].includes(o.k)); for (const q of W.worms) if (!q.on && !q.gone && !hits(W, q.x, q.y, R)) { q.vx = q.vy = 0; } } // nothing takes longer than half a minute
      if (W.calm >= 14) { W.m = "count"; W.c = 0; }
    } else if (W.m === "count") count(W);
    if (W.k % 10 === 0) for (const q of W.worms) if (!q.gone) { q.x = Math.round(q.x * 1000) / 1000; q.y = Math.round(q.y * 1000) / 1000; } // short numbers in a saved state
  }
  function count(W) {
    if (W.c > 0) { if (--W.c === 0 && W.dying) { const w = W.worms[W.dying - 1]; W.dying = 0; w.gone = 1; w.on = 1; boom(W, w.x, w.y, 22, 14, 0.7); thing(W, "grab", w.x, w.y - 2, 0, -2, { s: 0, w: W.worms.indexOf(w) }); settle(W); } return; }
    let any = false; for (const w of W.worms) if (w.hurt > 0) { const n = Math.min(w.hurt, w.hp); if (n > 0) { say(W, "hurt", w.t, w.i, w.hurt); w.hp -= n; any = true; } w.hurt = 0; } if (any) { W.c = 55; return; }
    const i = W.worms.findIndex((w) => !w.gone && w.hp <= 0); if (i >= 0) { W.dying = i + 1; W.c = 42; say(W, "die", W.worms[i].t, W.worms[i].i); return; }
    W.m = "end"; W.team0 = W.team;
  }
  function punch(W, w) { w.up--; w.vx = w.f * 1.5; w.vy = -6.6; const x = w.x + w.vx, y = w.y + w.vy; if (hits(W, x, y, R + 2)) cut(W, x, y, 14); w.x = x; w.y = y; for (const q of W.worms) { if (q === w || q.gone || w.hitlist.includes(q.t * 10 + q.i)) continue; const dx = q.x - w.x, dy = q.y - w.y; if (dx * dx + dy * dy < 26 * 26) { w.hitlist.push(q.t * 10 + q.i); if (q.hp > 0) { q.hurt += 32; say(W, "ouch", q.t, q.i, 32); } q.vx = q.vy = 0; shove(q, w.f * 3.4, -9.5); say(W, "whack", q.x, q.y); } } if (w.up <= 0) { w.up = 0; w.vx = w.f * 1.2; w.vy = -3; w.on = 0; w.bl = 0; delete w.hitlist; } }
  function dig(W, w) { // eats a tunnel; in the open air it stops
    w.dig--; const down = w.da === 1024, dx = cos(w.da), dy = sin(w.da), v = down ? 1.05 : 1.1; if (w.dig % 4 === 0) { const r = down ? 14 : 12, x = w.x + dx * 6, y = w.y + dy * 6 - (down ? 0 : 3); if (hits(W, x, y, r - 1) || hits(W, w.x + dx * 3, w.y + dy * 3, R) || solid(W, w.x + dx * 18, w.y + dy * 18)) { cut(W, x, y, r); say(W, "dig", x, y); w.fall = 0; } else w.fall = (w.fall || 0) + 1; }
    let x = w.x + dx * v, y = w.y + dy * v; for (let i = 0; i < 3 && !down && hits(W, x, y, R); i++) y -= 1; if (!hits(W, x, y, R)) { w.x = x; w.y = y; } if (w.da === 0 || w.da === 2048) { let i = 0; while (i++ < 2 && !hits(W, w.x, w.y + 1, R)) w.y += 1; }
    if (w.y > W.sea) { w.dig = 0; w.on = 0; } for (const q of W.worms) { if (q === w || q.gone || w.hitlist.includes(q.t * 10 + q.i)) continue; const ex = q.x - w.x - dx * 14, ey = q.y - w.y - dy * 14; if (ex * ex + ey * ey < 22 * 22) { w.hitlist.push(q.t * 10 + q.i); if (q.hp > 0) { q.hurt += 16; say(W, "ouch", q.t, q.i, 16); } shove(q, w.f * 3.5, -3.5); } }
    if (w.dig <= 0 || w.fall > 16) { w.dig = 0; w.fall = 0; w.on = 0; delete w.hitlist; }
  }

  // ---------- the next turn ----------
  // false: at most one team is left
  function begin(W, skip) { // skip(t): this team has given up
    const left = []; for (let t = 0; t < W.teams; t++) if (teamAlive(W, t) && !(skip && skip(t))) left.push(t); if (left.length < 2) return false;
    let t = W.team; do { t = (t + 1) % W.teams; if (t === 0 && W.turns) W.round++; } while (!left.includes(t)); W.team = t; const mine = W.worms.filter((w) => w.t === t), n = mine.length; let i = W.nx[t]; do { i = (i + 1) % n; } while (!alive(mine[i])); W.nx[t] = i; W.who = W.worms.indexOf(mine[i]);
    W.turns++; W.wind = Math.floor(rand(W) * 201) - 100; W.used = null; W.shots = 0; W.pet = 0; W.look = 0; W.ropes = 0; W.dying = 0; W.keys = 0; W.fresh = true; W.hold = 5 * HZ; W.left = W.secs * HZ; W.m = "go"; W.c = 0; if (!ammoOf(W, t, W.sel[t])) W.sel[t] = "baz";
    if (W.flood && W.round >= W.flood) { W.sea -= 22; say(W, "flood"); }
    if (W.turns > 1 && rand(W) < 0.42 && W.things.filter((o) => o.k === "kiste").length < 5) { const x = between(W, 160, W.w - 160), hp = rand(W) < 0.36; let c = "hp", q = 25; if (!hp) { q = 1; let s = 0; for (const id of IDS) s += WEAPONS[id].w; s *= rand(W); for (const id of IDS) if ((s -= WEAPONS[id].w) < 0) { c = id; break; } } const top = L.floorAt(W.land, x); if (top < W.sea - 20) { thing(W, "kiste", x, Math.min(-30, top - 420), 0, 0, { s: 0, air: 1, c, q }); W.look = W.id - 1; W.m = "drop"; W.c = 500; } }
    return true;
  }
  // plays a list of presses; returns how many steps it took
  function feed(W, runs) { let n = 0; for (const r of runs) { if (r[0] === 0) { command(W, r); continue; } for (let i = 0; i < r[0] && W.m !== "end"; i++, n++) step(W, r[1], r[2]); } return n; }
  function finish(W) { let n = 0; while (W.m !== "end" && n < 9000) { step(W); n++; W.ev.length = 0; } return n; }
  // is this list what it says it is? (it comes from outside)
  function valid(runs, most = 600) { if (!Array.isArray(runs) || runs.length > 240) return false; let n = 0; for (const r of runs) { if (!Array.isArray(r) || r.length < 2 || r.length > 6) return false; if (r[0] === 0) { if (typeof r[1] !== "string" || r[1].length > 2) return false; for (const v of r.slice(2)) if (typeof v !== "number" && !(typeof v === "string" && v.length < 12)) return false; } else { if (!Number.isInteger(r[0]) || r[0] < 1 || r[0] > most || !Number.isInteger(r[1]) || r[1] < 0 || r[1] > 31 || !(r[2] === null || Number.isInteger(r[2]) && r[2] >= 0 && r[2] < 4096)) return false; n += r[0]; } } return n <= most; }

  return { HZ, R, FULL, LEFT, RIGHT, UP, DOWN, CHARGE, WEAPONS, IDS, BALL, create, attach, snapshot, step, feed, finish, begin, command, valid, active, alive, teamAlive, ammoOf, ready, solid, hits, walk, roll, girderFits, thing, moveWorm };
});
