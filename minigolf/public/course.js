// Minigolf holes: a hole is a short line of building blocks ("T S U L S:mill C"), walked like a turtle. compile() turns it into cells,
// walls, movers and rails for the physics (physics.js), the picture (world.js) and the computer player (game.js). No DOM.
//
// Deterministic like physics.js: only + - * / and Math.sqrt, because server and browsers build the same hole from the same line.
//
// Units: a cell is 2 x 2, the ball has a radius of 0.07. World: x right, y up, z towards the viewer; direction 0 = -z, 1 = +x, 2 = +z, 3 = -x.
// Inside a piece: u to the right, v ahead (seen in walking direction), both from -1 to 1 in a single cell.
//
// Blocks:  T tee · S<n> straight · L / R corner · U<h>[x<n>] / D<h>[x<n>] ramp (over n cells: a slide) · Lb<h> / Rb<h> banked corner · K<n>^<h> gutter over n cells · H<h> hump · V<h> dip · W<h> waves · B<h> banked (+ right side up) · M<h> mound
//          J<n>[^a][+-h] ramp (a = how steep, 0.5) and jump over n cells, landing h higher or lower · N<n> narrow bridge without walls · P<h> step down (P-<h> up) · Q loop (Q- mirrored) · I<n>[+-h] tube over n cells · F<n> cannon over n cells
//          X<n>,<m>,<h> portal (n ahead, m to the right, h up) · A<w>x<l>[^h][>exit] open space · C[^h] cup · E<w>x<l>[^h] green with the cup
// Jumping: ":hop@u,v,turn,strength,halfwidth" a wedge · ":wall@u,v,height,halfwidth" something to jump over · ":pad@u,v,strength" throws it up · ":tnt@u,v" blows it away
// Streams: ":wind@u,v,turn,strength,halfwidth,halflength,beat" pushes the ball, on the floor and in the air (beat 0 = always, else gusts per second) · ":whirl@u,v,radius,pull" carries it round and round into its middle
// Shortcuts: ":hop@u,v,turn" a wedge that throws the ball over a wall · ":pipe@u,v,turn" a tube to right in front of the cup
// "~" behind a block: no walls, the ball can fall off ("~l" "~r" "~e": only left, right, at the end), e.g. "S2~" "B0.6~l" "C~e" "E3x3~"
// Wide: "S4w3" "U1.6x3w3" "J2^0.8w3" "K3^1w3" "H0.4w3" are three cells wide (odd numbers), ">L" ">R" leaves a room to the side as wide as the next block
// Storeys: a lane may cross another one if it runs at least CLEAR higher ("over" cells); a jump may always go over a lane
// Beside the lane or on it: ":board@u,v,turn,halfwidth,height,lift" something big to bounce off · ":x_name@u,v,size,radius,height" a piece of scenery (PROPS in world.js), solid with a radius
// Secret ways: ":in@u,v,turn,halfwidth,number,beat" a mouth, comes out at ":out@u,v,turn,speed,number" or, without one, right in front of the cup
// ":spring@u,v,turn,up,ahead" throws the ball always the same way · ":grav@u,v,radius,strength" a black hole · ":log@u,v,halflength,speed,halfwidth" rolls towards the tee, again and again
// 45 degrees: "Rk" "Lk" a corner cut off by a straight wall at 45 degrees (a ball that comes straight leaves straight) · "Zr3" "Zl3" a lane that runs diagonally, three
// cells aside and three ahead · "A5x5k" "A7x7kk" "E5x5k" a room whose free corners are cut off (one or two cells)
// Forks: after the cup " | @3r S L U1x2" starts a second way out of block 3 (T is 0, P does not count) to its right (l, r: like a room's exits; 0: straight ahead,
// other numbers: a column of a room) and runs until it meets a lane again. Several " | " are possible.
// Moving floors: ":belt@u,v,turn,speed,halfwidth,halflength" a conveyor · ":disc@u,v,radius,speed" a turntable
// Traps and openings: ":pit@u,v,number,radius" a hole that leads to ":out" number · ":fence@u,v,halfwidth,gap at,gap width,turn,height" a high wall with a slot ·
// ":pegs@u,v,halfwidth,halflength,apart,rows apart,radius" pachinko · ":skull@u,v,left eye,right eye,mouth,halfwidth" a head across the lane whose openings lead to those numbers
// Things on a block: ":name@u,v,…" (see ITEMS)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfCourse = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const R = 0.07, CUP = 0.19, WALL = 0.08, WH = 0.26; // ball, cup, half a wall's thickness, how high walls stand over the floor
  const CLEAR = 1.25; // room under a lane that crosses another one
  const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
  const PI = 3.141592653589793;

  // sine of a turn (1 = once around) from plain arithmetic: the same number in every browser
  function sinT(x) {
    x -= Math.floor(x);
    let s = 1;
    if (x >= 0.5) { x -= 0.5; s = -1; }
    if (x > 0.25) x = 0.5 - x;
    const a = 2 * PI * x, q = a * a;
    return s * a * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72))));
  }
  const cosT = (x) => sinT(x + 0.25);

  // ---------- floors ----------
  // height of the floor over the cell's own level at (u, v); the slope goes into SL
  const SL = { u: 0, v: 0 };
  function shape(c, u, v) {
    const a = c.a;
    SL.u = 0; SL.v = 0;
    switch (c.ty) {
      case 11: { const [h, sx, sz] = c.reg.height(2 * c.x + u, 2 * c.z - v); SL.u = sx; SL.v = -sz; return h; } // a free hole (free.js): the floor of its region
      case 1: { const t = (v + 1) / 2; if (t <= 0) return 0; if (t >= 1) return a; SL.v = a * 3 * t * (1 - t); return a * t * t * (3 - 2 * t); }          // ramp
      case 2: { const q = 1 - v * v; if (q <= 0) return 0; SL.v = -4 * a * v * q; return a * q * q; }                                                    // hump, dip
      case 3: { const w = v < 0 ? 2 * v + 1 : 2 * v - 1, s = v < 0 ? a : -a, q = 1 - w * w; if (q <= 0) return 0; SL.v = -8 * s * w * q; return s * q * q; } // waves
      case 4: { const q = 1 - v * v; if (q <= 0) return 0; const n = c.wn || 1, U = (u + 2 * (c.wi || 0)) / n, b = a < 0 ? -a : a, k = a < 0 ? 1 - U : U + 1; SL.u = (a < 0 ? -b : b) / 2 * q * q / n; SL.v = -2 * b * k * v * q; return b * k / 2 * q * q; } // banked
      case 5: { const p = 1 - u * u, q = 1 - v * v; if (p <= 0 || q <= 0) return 0; SL.u = -4 * a * u * p * q * q; SL.v = -4 * a * v * q * p * p; return a * p * p * q * q; } // mound
      case 6: { const x = u - c.ou, y = v - c.ov, q = 1 - (x * x + y * y) / c.rr; if (q <= 0) return 0; SL.u = -4 * a * x * q / c.rr; SL.v = -4 * a * y * q / c.rr; return a * q * q; } // bowl, hill (also over several cells)
      case 7: { const t = (v + 1) / 2; if (t <= 0) return 0; SL.v = a * t; return a * t * t; }                                                            // jump
      case 8: { const t = (v + 1 + 2 * c.i) / (2 * c.m); if (t <= 0) return 0; if (t >= 1) return a; SL.v = a * 3 * t * (1 - t) / c.m; return a * t * t * (3 - 2 * t); } // long ramp, slide (piece i of m)
      case 9: { // gutter: both sides curve up, flat at its two ends
        const e = v + 1 + 2 * c.i, r = 2 * c.m - e, x = e < r ? e : r; if (x <= 0) return 0; const w = x >= 1 ? 1 : x * x * (3 - 2 * x), dw = x >= 1 ? 0 : 6 * x * (1 - x) * (e < r ? 1 : -1), n = c.wn || 1, U = (u + 2 * (c.wi || 0)) / n, q = U * U;
        SL.u = 4 * a * U * q * w / n; SL.v = a * q * q * dw; return a * q * q * w;
      }
      case 10: { // banked corner: the further out, the higher; flat where it begins and ends
        const X = u - c.pu, Y = v + 1, s = X < 0 ? -1 : 1, D = X * X + Y * Y, d = Math.sqrt(D); if (d <= 0.7 || Y <= 0 || X * c.pu >= 0) return 0;
        const f = d - 0.7, q = 2 * X * s * Y / D, g = a * q * q, k = 2 * a * f * f * q; // h = a f^2 q^2
        SL.u = 2 * f * g * X / d + k * (2 * s * Y / D - 2 * q * X / D); SL.v = 2 * f * g * Y / d + k * (2 * X * s / D - 2 * q * Y / D); return g * f * f;
      }
    }
    return 0;
  }
  const hasFloor = (c, u, v) => {
    if (!c || c.sh === -1) return false;
    if (c.sh === 1) { const x = u - c.pu, y = v - c.pv; return x * x + y * y < 4; }
    if (c.sh === 2) return u > -0.42 && u < 0.42;
    if (c.sh === 9) return c.reg.has(2 * c.x + u, 2 * c.z - v);
    if (c.sh === 3) return u * c.kx + v * c.ky > 0;
    return true;
  };
  const local = (c, x, z) => { const d = c.d, e = (d + 1) % 4, px = x - 2 * c.x, pz = z - 2 * c.z; return [px * DX[e] + pz * DZ[e], px * DX[d] + pz * DZ[d]]; };
  const floorAt = (c, x, z) => { const [u, v] = local(c, x, z); return c.y + shape(c, u, v); };

  // ---------- things on the lane ----------
  // name: default numbers after u, v
  const ITEMS = {
    post: [0.13], bump: [0.2], block: [0.5, 0.15, 0], mill: [0.2], gate: [0.36], spin: [0.8, 0.22], slide: [0.55, 0.3, 0.3, 0.13], press: [0.35, 0.9], pend: [0.8, 0.35],
    ice: [1, 1], sand: [0.7, 0.55], pond: [0.6, 0.45], boost: [0], pad: [4, 0.42, 0], hop: [0, 0.46, 0.42], pipe: [0], wall: [0.45, 0.92], tnt: [0.16], wind: [0, 5, 0.9, 0.9, 0], whirl: [1.4, 3], grav: [1.6, 9], spring: [0, 5, 6], board: [0, 0.8, 1.5, 0], log: [1.6, 0.25, 0.5], in: [0, 0.34, 0, 0], out: [0, 3, 0], belt: [0, 4, 0.9, 0.9], disc: [1.4, 0.25], pit: [1, 0.2], fence: [1, 0, 0.3, 0, 0.75], pegs: [2.6, 4, 0.8, 0.8, 0.1], skull: [1, 2, 3, 3], cup: [], rail: [0, 0, 0], deco: [0]
  };

  const num = (s, d) => { const n = parseFloat(s); return n === n ? n : d; };

  // ---------- turtle ----------
  const cache = new Map();
  function compile(code, theme) {
    const key = theme + "|" + code, old = cache.get(key);
    if (old) return old;
    const L = code[0] === "@" && api.free ? api.free(code, theme) : build(code, theme);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(key, L);
    return L;
  }

  // an empty hole with the feel of its world
  function base(code, theme) {
    const space = theme === "weltraum", soft = theme === "huepf"; // the bouncy castle throws everything back
    // How the ball feels. glide: it loses about the same SHARE of its speed every second (drag), like the ball in Golf With Your Friends (Unity
    // damps in proportion; its patch notes fight a "slow roll of death"), and roll is only what finally stops it. A floor that brakes with a constant
    // force does the opposite: nothing to feel at first, and then the rest of the speed is gone at once (Artur 2026-12-25: "exponentiell total
    // schnell weg"). Gravity stays, it bounces a little less than the old one. kick: struck a little harder, or it would not get as far.
    // First only on the meadow; the other worlds still have catapults whose numbers were worked out for the old ball.
    const glide = theme === "wiese" || code[0] === "@"; // (and every drawn hole)
    return { code, theme, g: space ? 5.2 : 8.2, bounce: space ? 0.28 : soft ? 0.55 : glide ? 0.34 : 0.42, wall: soft ? 0.96 : glide ? 0.74 : 0.78, roll: glide ? 0.45 : 1.9, drag: glide ? 0.5 : 0.15, kick: glide ? 1.12 : 1, ok: true, why: "", cells: [], walls: [], arcs: [], rims: [], items: [], rails: [], movers: [], pieces: [], posts: [], blocks: [], mats: [], forks: [], diag: [], end: -1, cup: null, tee: null };
  }

  function build(code, theme) {
    const L = base(code, theme);
    const at = new Map(), K = (x, z) => x * 4096 + z;
    let x = 0, z = 0, d = 0, y = 0;
    const bad = (w) => { if (L.ok) { L.ok = false; L.why = w; } };
    function cell(cx, cz, o) {
      const k = K(cx, cz), old = at.get(k) || [], c = Object.assign({ x: cx, z: cz, d, y, sh: 0, ty: 0, a: 0, open: [false, false, false, false], n: L.pieces.length }, o);
      { const p = c.ty === 8 ? shape(c, 0, -1) : 0, q = c.ty === 8 ? shape(c, 0, 1) : c.a; c.lo = c.y + Math.min(0, p, q); c.hi = c.y + Math.max(0, p, q); if (c.ty === 8) c.lo = c.y + Math.min(p, q); }
      for (const q of old) if (q.sh !== -1 && c.sh !== -1 && Math.max(q.lo - c.hi, c.lo - q.hi) < CLEAR) bad(`Bahn kreuzt sich bei ${cx},${cz}`);
      at.set(k, old.concat(c)); L.cells.push(c);
      return c;
    }
    const ahead = (n) => { x += DX[d] * (n || 1); z += DZ[d] * (n || 1); };
    const world = (cx, cz, dd, u, v) => { const e = (dd + 1) % 4; return [2 * cx + u * DX[e] + v * DX[dd], 2 * cz + u * DZ[e] + v * DZ[dd]]; };
    const back = () => (d + 2) % 4;
    // a side cell of something wide: open to the row behind it, if that belongs to it or to the block before
    const link = (c) => { const n = L.pieces.length; for (const q of at.get(K(c.x - DX[d], c.z - DZ[d])) || []) if (q !== c && q.n >= n - 1) { q.open[d] = true; c.open[back()] = true; } };
    // a wall inside a piece, from (u1, v1) to (u2, v2)
    const inner = (c, u1, v1, u2, v2, w, h) => { const p = world(c.x, c.z, c.d, u1, v1), q = world(c.x, c.z, c.d, u2, v2); L.walls.push({ ax: p[0], az: p[1], bx: q[0], bz: q[1], w: w || WALL, c, wh: h || WH }); };
    // a cell of which only half is floor: the wall runs from corner to corner, (kx, ky) points to the floor
    const cut = (c, kx, ky, bare) => {
      Object.assign(c, { sh: 3, kx, ky }); const a = [-kx, ky], b = [kx, -ky];
      if (!bare) { inner(c, a[0], a[1], b[0], b[1]); L.walls[L.walls.length - 1].spring = 0.96; return; } // a cushion: the ball leaves as fast as it came, at a right angle
      const p = world(c.x, c.z, c.d, a[0], a[1]), q = world(c.x, c.z, c.d, b[0], b[1]), n = world(0, 0, c.d, kx * 0.7071067811865476, ky * 0.7071067811865476); L.diag.push({ ax: p[0], az: p[1], bx: q[0], bz: q[1], c, bare: true, n });
    };
    const door = (c, v, half) => { inner(c, -1, v, -half, v); inner(c, half, v, 1, v); };

    let fork = null; // { from, first, x, z, d }: the way that is being laid after the cup
    const join = () => { // a second way ends where it meets a lane: the highest one that is not over it
      if (!fork) return;
      const t = (at.get(K(x, z)) || []).filter((c) => c.sh !== -1 && c.y <= y + 0.05).sort((a, b) => b.y - a.y)[0], l = L.pieces[L.pieces.length - 1];
      if (!t || L.pieces.length === fork.first) { bad("Abzweig endet im Leeren"); return; }
      t.open[back()] = true; l.next = t.n; fork = null;
    };
    for (const tok of code.trim().replace(/Z([lr])(\d)/g, (m, q, n) => new Array(+n).fill(q === "r" ? "Rk Lk" : "Lk Rk").join(" ")).split(/\s+/)) {
      if (tok === "|") { if (!L.cup) { bad("Abzweig vor dem Loch"); break; } join(); continue; }
      if (tok[0] === "@") {
        const m = /^@(\d+)([lrLR]|-?\d)$/.exec(tok), p = m && L.pieces[+m[1]], own = p ? L.cells.filter((c) => c.n === +m[1] && c.sh !== -1) : []; if (!own.length) { bad("Abzweig von nirgendwo " + tok); break; }
        const pd = p.d, e = (pd + 1) % 4, along = (c) => c.x * DX[pd] + c.z * DZ[pd], side = (c) => c.x * DX[e] + c.z * DZ[e], far = Math.max(...own.map(along)), near = Math.min(...own.map(along));
        let c, nd;
        if (/[lrLR]/.test(m[2])) { const q = /r/i.test(m[2]) ? 1 : -1, row = own.filter((o) => along(o) === (/[lr]/.test(m[2]) ? far : near + ((far - near) >> 1))); c = row.sort((a, b) => q * (side(b) - side(a)))[0]; nd = (pd + q + 4) % 4; }
        else { const mid = own.filter((o) => along(o) === far).sort((a, b) => side(a) - side(b)), i = (mid.length >> 1) + +m[2]; c = mid[i]; nd = pd; }
        if (!c) { bad("Abzweig von nirgendwo " + tok); break; }
        c.open[nd] = true; x = c.x + DX[nd]; z = c.z + DZ[nd]; d = nd; y = c.y; fork = { from: +m[1], first: L.pieces.length }; L.forks.push(fork); continue;
      }
      const [raw, ...things] = tok.split(":"), open = /~([lre]*)$/.exec(raw), head0 = open ? raw.slice(0, open.index) : raw, wide = /w(\d)$/.exec(head0), head = wide ? head0.slice(0, wide.index) : head0, half0 = wide ? (+wide[1] - 1) / 2 : 0, bare = open ? open[1] || "lre" : "", t = head[0], rest = head.slice(1), cy = y, cd = d;
      let ox = 2 * x, oz = 2 * z, first = null, ends = null, end = false;
      const piece = { t, d, y }, from = L.cells.length;
      const sides = (o) => { const e = (d + 1) % 4; for (let i = -half0; i <= half0; i++) if (i) { const c = cell(x + DX[e] * i, z + DZ[e] * i, Object.assign({}, o, { wi: i, wn: 2 * half0 + 1 })); c.open[e] = i < half0; c.open[(e + 2) % 4] = i > -half0; link(c); if (c.sh === -1) c.open = [true, true, true, true]; } };
      const one = (o) => { const c = cell(x, z, half0 ? Object.assign({ wi: 0, wn: 2 * half0 + 1 }, o) : o); c.open[back()] = true; c.open[d] = true; if (half0) { c.open[(d + 1) % 4] = c.open[(d + 3) % 4] = true; sides(o || {}); } return c; };
      if (L.cup && !fork || fork && /^[TCE]/.test(t)) { bad("nach dem Loch geht es weiter"); break; }
      if (t === "T") { first = one(); first.open[back()] = false; const p = world(x, z, d, 0, -0.45); L.tee = { x: p[0], z: p[1], d }; ahead(); }
      else if (t === "S") { const n = num(rest, 1); for (let i = 0; i < n; i++) { const c = one(); if (i === ((n - 1) >> 1)) { first = c; ox = 2 * x + (n % 2 ? 0 : DX[d]); oz = 2 * z + (n % 2 ? 0 : DZ[d]); } ahead(); } }
      else if ((t === "L" || t === "R") && rest[0] === "k") {
        const side = t === "R" ? 1 : -1, c = first = cell(x, z), nd = (d + side + 4) % 4; c.open[back()] = true; c.open[nd] = true;
        const p = world(x, z, d, side, -1); if (!bare) L.posts.push({ x: p[0], z: p[1], r: WALL, c, corner: true });
        cut(c, side, -1, !!bare); d = nd; ahead();
      }
      else if (t === "L" || t === "R") {
        const side = t === "R" ? 1 : -1, c = first = cell(x, z, Object.assign({ sh: 1, pu: side, pv: -1 }, rest[0] === "b" ? { ty: 10, a: num(rest.slice(1), 0.5) } : {})), nd = (d + side + 4) % 4;
        c.open[back()] = true; c.open[nd] = true;
        const p = world(x, z, d, side, -1), m = world(x, z, d, -side, 1); // the pivot, and the corner that is cut off
        L.arcs.push({ x: p[0], z: p[1], sx: m[0] > p[0] ? 1 : -1, sz: m[1] > p[1] ? 1 : -1, c });
        L.posts.push({ x: p[0], z: p[1], r: WALL, c, corner: true });
        d = nd; ahead();
      }
      else if (t === "U" || t === "D") {
        const m = /x(\d)$/.exec(rest), n = m ? +m[1] : 1, h = num(rest, 0.7) * (t === "U" ? 1 : -1);
        if (n === 1) { first = one({ ty: 1, a: h }); ahead(); }
        else for (let i = 0; i < n; i++) { const c = one({ ty: 8, a: h, i, m: n }); if (i === (n >> 1)) { first = c; ox = 2 * x; oz = 2 * z; } ahead(); }
        y += h;
      }
      else if (t === "K") { const m = /^(\d)?(?:\^([\d.]+))?/.exec(rest), n = num(m[1], 2); for (let i = 0; i < n; i++) { const c = one({ ty: 9, a: num(m[2], 0.7), i, m: n }); if (i === (n >> 1)) { first = c; ox = 2 * x; oz = 2 * z; } ahead(); } }
      else if (t === "H" || t === "V") { first = one({ ty: 2, a: num(rest, 0.4) * (t === "H" ? 1 : -1) }); ahead(); }
      else if (t === "W") { first = one({ ty: 3, a: num(rest, 0.16) }); ahead(); }
      else if (t === "B") { first = one({ ty: 4, a: num(rest, 0.5) }); ahead(); }
      else if (t === "M") { first = one({ ty: 5, a: num(rest, 0.35) }); ahead(); }
      else if (t === "J") {
        const m = /^(\d+)?(?:\^([\d.]+))?([+-][\d.]+)?/.exec(rest), n = num(m[1], 1);
        first = one({ ty: 7, a: num(m[2], 0.5) }); ahead();
        for (let i = 0; i < n; i++) { const c = cell(x, z, { sh: -1 }); c.open = [true, true, true, true]; if (half0) sides({ sh: -1 }); ahead(); }
        y += num(m[3], 0);
      }
      else if (t === "N") {
        const n = num(rest, 1);
        for (let i = 0; i < n; i++) { const c = one({ sh: 2 }); if (!first) { first = c; inner(c, -1, -1, -0.5, -1); inner(c, 0.5, -1, 1, -1); } if (i === n - 1) { inner(c, -1, 1, -0.5, 1); inner(c, 0.5, 1, 1, 1); } ahead(); }
      }
      else if (t === "P") { y -= num(rest, 0.5); continue; }
      else if (t === "Q") {
        const c = first = one(), rho = 0.72, N = 60, pts = [], m = rest[0] === "-" ? -1 : 1; // Q- is the mirrored one: in on the right, out on the left
        inner(c, -m, -1, -0.72 * m, -1); inner(c, 0.12 * m, -1, m, -1); inner(c, 0.02 * m, -1, 0, -0.12, 0.04);
        for (let i = 0; i <= N; i++) { const s = i / N, p = world(x, z, d, m * (-0.3 + 0.6 * s * s * (3 - 2 * s)), rho * sinT(s)); pts.push([p[0], y + R + rho * (1 - cosT(s)), p[1]]); }
        rail("loop", pts, world(x, z, d, -0.3 * m, 0), d, 0.4, y, d, { rho, cy: y + R + rho });
        ahead();
      }
      else if (t === "I") {
        const m = /^(\d+)([+-][\d.]+)?/.exec(rest) || [0, 2], n = +m[1], h = num(m[2], 0), N = 12 * n, pts = [];
        const c = first = one(), a = world(x, z, d, 0, 1); door(c, 1, 0.4);
        for (let i = 0; i <= N; i++) { const s = i / N; pts.push([a[0] + DX[d] * 2 * n * s, y + R + h * s * s * (3 - 2 * s), a[1] + DZ[d] * 2 * n * s]); }
        rail("tube", pts, a, d, 0.36, y, d);
        ahead(n + 1); y += h;
        const b = one(); door(b, -1, 0.4); ahead();
        ends = b;
      }
      else if (t === "F") {
        const n = num(rest, 3), c = first = one(); c.open[d] = false;
        inner(c, -1, 0.1, -0.4, 0.1); inner(c, 0.4, 0.1, 1, 0.1);
        const e = world(x, z, d, 0, 0.1), m = world(x, z, d, 0, 0.75), D = 2 * (n + 1) - 0.75, T = 0.5 + 0.13 * D, y0 = y + 0.95;
        const rl = rail("cannon", [[e[0], y + R, e[1]], [m[0], y0, m[1]]], e, d, 0.36, y, d);
        ahead(n + 1);
        rl.vh = D / T; rl.T = T; rl.y0 = y0; rl.vy = 0; rl.pending = true; // aimed at the middle of the next cell, once its height is known
      }
      else if (t === "X") {
        const [n, m, h] = rest.split(",").map((s) => num(s, 0)), c = first = one(), a = world(x, z, d, 0, 1);
        door(c, 1, 0.45);
        const rl = rail("portal", null, a, d, 0.4, y, d);
        ahead(n + 1); { const e = (d + 1) % 4; x += DX[e] * (m || 0); z += DZ[e] * (m || 0); } y += h || 0;
        const b = one(), q = world(x, z, d, 0, -1); door(b, -1, 0.45); ahead();
        rl.to = [q[0], y + R, q[1]]; rl.y2 = y; ends = b;
      }
      else if (t === "A" || t === "E") {
        const m = /^(\d)x(\d)(k*)(?:\^(-?[\d.]+))?(?:>([lrLR]|-?\d))?/.exec(rest) || [0, 3, 3, ""], w = +m[1], l = +m[2], kk = m[3].length, h = num(m[4], 0), half = (w - 1) / 2, e = (d + 1) % 4;
        const mx = x + DX[d] * (l - 1) / 2, mz = z + DZ[d] * (l - 1) / 2;
        ox = 2 * mx; oz = 2 * mz;
        const rr = Math.min(w, l) * 0.97, room = [];
        for (let j = 0; j < l; j++) for (let i = -half; i <= half; i++) {
          const o = { ou: -2 * i, ov: -2 * (j - (l - 1) / 2), rr: rr * rr, room: [w, l] };
          if (h) { o.ty = 6; o.a = h; }
          const nl = Math.min(i + half, half - i) + Math.min(j, l - 1 - j), exl = /[lrLR]/.test(m[5] || ""), gone = kk && nl < kk - 1 && !(exl && j === l - 1 && /[lr]/.test(m[5]) && (m[5] === "r" ? i > 0 : i < 0)); // cut corners, but not where the way goes out
          if (gone) { room.push(null); continue; }
          const c = cell(x + DX[d] * j + DX[e] * i, z + DZ[d] * j + DZ[e] * i, o); room.push(c); c.nl = kk && nl === kk - 1 && !(exl && j === l - 1 && /[lr]/.test(m[5]) && (m[5] === "r" ? i > 0 : i < 0)) ? [i < 0 ? 1 : -1, j < (l - 1) / 2 ? 1 : -1] : null;
          c.open[d] = j < l - 1; c.open[back()] = j > 0 || i === 0; if (!j && i) link(c); c.open[e] = i < half; c.open[(e + 2) % 4] = i > -half;
          if (!first && i === 0 && j === (l >> 1)) first = c;
        }
        for (const c of room) if (c && c.nl) { // which of its sides are behind the cut
          const [kx, ky] = c.nl; c.open[kx > 0 ? (e + 2) % 4 : e] = false; c.open[ky > 0 ? back() : d] = false; cut(c, kx, ky, !!bare);
          for (const q of [kx > 0 ? (e + 2) % 4 : e, ky > 0 ? back() : d]) { const o = room.find((k) => k && k.x === c.x + DX[q] && k.z === c.z + DZ[q]); if (o) o.open[(q + 2) % 4] = false; }
        }
        if (kk) for (const c of room) if (c && !c.nl) for (let q = 0; q < 4; q++) if (c.open[q] && !room.some((o) => o && o.x === c.x + DX[q] && o.z === c.z + DZ[q]) && !(q === back() && c.x === x && c.z === z)) c.open[q] = false;
        if (t === "A") {
          const ex = m[5] || "0";
          const inRoom = (i, j) => room[j * w + i + half];
          if (/[lrLR]/.test(ex)) {
            const s = ex === "r" || ex === "R" ? 1 : -1, c = inRoom(half * s, ex === "l" || ex === "r" ? l - 1 : (l - 1) >> 1), nd = (d + s + 4) % 4;
            c.open[nd] = true; x = c.x; z = c.z; d = nd; ends = c; ahead();
          } else { const i = +ex, c = i >= -half && i <= half ? inRoom(i, l - 1) : null; if (!c) { bad("Ausgang"); break; } c.open[d] = true; x = c.x; z = c.z; ends = c; ahead(); }
        } else { end = true; const own = things.find((s) => s.startsWith("cup@")), q = own ? own.slice(4).split(",").map(Number) : [0, h ? 0 : l - 1]; L.cup = cupAt(q[0], q[1]); }
      }
      else if (t === "C") {
        const h = num(rest.replace("^", ""), 0);
        first = one(h ? { ty: 6, a: h, ou: 0, ov: 0, rr: 0.94 } : {}); first.open[d] = false; end = true;
        const own = things.find((s) => s.startsWith("cup@")), q = own ? own.slice(4).split(",").map(Number) : [0, h ? 0 : 0.15];
        L.cup = cupAt(q[0], q[1]);
      }
      else { bad("Unbekannter Baustein " + tok); break; }

      function cupAt(u, v) { const e = (cd + 1) % 4, px = ox + u * DX[e] + v * DX[cd], pz = oz + u * DZ[e] + v * DZ[cd]; return { x: px, z: pz, y: 0 }; }
      if (bare) for (const c of L.cells.slice(from)) { c.bare = [false, false, false, false]; if (bare.includes("l")) c.bare[(cd + 3) % 4] = true; if (bare.includes("r")) c.bare[(cd + 1) % 4] = true; if (bare.includes("e")) c.bare[cd] = true; }
      if (bare && (t === "L" || t === "R") && rest[0] !== "k") { L.arcs.pop(); L.posts.pop(); L.rims.push({ x: 2 * first.x + (first.pu * DX[(cd + 1) % 4] - DX[cd]), z: 2 * first.z + (first.pu * DZ[(cd + 1) % 4] - DZ[cd]), c: first }); }
      // where this piece hands over to the next one
      const ec = ends || L.cells[L.cells.length - 1];
      piece.exit = end ? null : t === "J" || t === "F" ? null : [x * 2 - DX[d], z * 2 - DZ[d]];
      if (t === "J") { const q = world(first.x, first.z, first.d, 0, 1); piece.exit = [q[0], q[1]]; }
      if (t === "F") piece.exit = world(first.x, first.z, first.d, 0, 0.1);
      if (t === "I" || t === "X") { piece.split = ec; piece.gate = world(first.x, first.z, first.d, 0, 1); }
      piece.in = [ox, oz]; piece.d2 = d;
      piece.next = L.pieces.length + 1; if (end) { piece.next = -1; L.end = L.pieces.length; }
      L.pieces.push(piece);
      for (const s of things) {
        const m = /^(x_[a-z0-9]+|[a-z]+)(?:@(.*))?$/.exec(s), scenery = m && m[1][0] === "x" && m[1][1] === "_";
        if (!m || !scenery && !Object.prototype.hasOwnProperty.call(ITEMS, m[1])) { bad("Unbekanntes Ding " + s); continue; }
        if (m[1] === "cup") continue;
        const a = (m[2] || "").split(","), u = num(a[0], 0), v = num(a[1], 0), e = (cd + 1) % 4;
        const it = { k: scenery ? "prop" : m[1], what: scenery ? m[1].slice(2) : "", d: cd, at: cy, x: ox + u * DX[e] + v * DX[cd], z: oz + u * DZ[e] + v * DZ[cd], p: (scenery ? [1, 0, 1.2] : ITEMS[m[1]]).map((q, i) => num(a[i + 2], q)), n: L.pieces.length - 1, seed: L.items.length };
        L.items.push(it);
      }
    }

    join();
    function rail(k, pts, gate, dir, half, gy, out, more) {
      const q = Object.assign({ k, i: L.rails.length, gx: gate[0], gz: gate[1], gy, d: dir, half, out }, more);
      if (pts) { // the same distance between all points
        const N = pts.length - 1; let len = 0; const cum = [0];
        for (let i = 0; i < N; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; len += Math.sqrt(dx * dx + dy * dy + dz * dz); cum.push(len); }
        q.len = len; q.ds = len / N; q.pts = [];
        for (let i = 0, j = 0; i <= N; i++) { const s = Math.min(len, i * q.ds); while (j < N - 1 && cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = pts[j], b = pts[j + 1]; q.pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]); }
      }
      L.rails.push(q);
      return q;
    }

    if (!L.tee || !L.cup) { bad("Abschlag oder Loch fehlt"); return L; }
    // storeys, the highest first; a gap only counts where nothing else is
    for (const [k, l] of at) if (l.length > 1) { const q = l.filter((c) => c.sh !== -1).sort((a, b) => b.y - a.y); at.set(k, q.length ? q : l.slice(0, 1)); q.forEach((c, i) => { c.over = i < q.length - 1; }); }
    // the cell at a place; with a height: the one a ball up there lies on or falls onto
    const cellAt = (wx, wz, wy) => {
      const l = at.get(K(Math.floor((wx + 1) / 2), Math.floor((wz + 1) / 2))); if (!l) return undefined;
      if (l.length > 1 && wy != null) { for (const c of l) { const [u, v] = local(c, wx, wz); if (hasFloor(c, u, v) && wy >= c.y + shape(c, u, v) - 0.25) return c; } return l[l.length - 1]; }
      return l[0];
    };
    L.cellAt = cellAt;
    const cc = L.cells.filter((c) => c.n === L.end).find((c) => c.x === Math.floor((L.cup.x + 1) / 2) && c.z === Math.floor((L.cup.z + 1) / 2));
    if (!cc) { bad("Loch neben der Bahn"); return L; }
    { const [u, v] = local(cc, L.cup.x, L.cup.z); if (u > 0.75 || u < -0.75 || v > 0.75 || v < -0.75) bad("Loch auf einer Fuge"); }
    cc.cup = true; L.cup.c = cc; L.cup.y = floorAt(cc, L.cup.x, L.cup.z);
    L.tee.y = floorAt(L.cells[0], L.tee.x, L.tee.z);
    for (const q of L.rails) if (q.pending) { // the cannon hits the middle of the cell behind the gap
      const p = L.pieces.findIndex((s) => s.t === "F" && s.exit[0] === q.gx && s.exit[1] === q.gz), c = L.cells.find((s) => s.n === p + 1);
      q.vy = (c ? (c.y + R - q.y0) / q.T : 0) + L.g * q.T / 2; q.pending = false;
    }

    // walls along closed edges, faces where one floor ends higher than the next (or over nothing)
    L.faces = L.diag.slice();
    for (const c of L.cells) {
      if (c.sh === -1) continue;
      for (let e = 0; e < 4; e++) {
        const s = (e + 1) % 4, ax = 2 * c.x + DX[e] - DX[s], az = 2 * c.z + DZ[e] - DZ[s], bx = 2 * c.x + DX[e] + DX[s], bz = 2 * c.z + DZ[e] + DZ[s];
        if ((c.sh === 1 || c.sh === 3) && !c.open[e]) continue; // the arc stands there, or the wall from corner to corner
        if (c.sh === 2 && !c.open[e]) { const k = 0.58, f = { ax: ax - DX[e] * k, az: az - DZ[e] * k, bx: bx - DX[e] * k, bz: bz - DZ[e] * k, c }; L.faces.push(f); continue; }
        if (!c.open[e] && c.bare && c.bare[e]) { L.faces.push({ ax, az, bx, bz, c, bare: true, e }); continue; }
        if (!c.open[e]) { L.walls.push({ ax, az, bx, bz, w: WALL, c, wh: WH, e }); continue; }
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, h = floorAt(c, mx, mz), o = (at.get(K(c.x + DX[e], c.z + DZ[e])) || []).slice().sort((p, q) => dy(p) - dy(q))[0];
        function dy(q) { const w = floorAt(q, mx, mz) - h; return w < 0 ? -w : w; }
        if (!o || o.sh === -1 || floorAt(o, mx, mz) < h - 0.01) L.faces.push({ ax, az, bx, bz, c });
      }
    }

    // things
    for (const it of L.items) {
      const free = it.k === "board" || it.k === "prop", c = cellAt(it.x, it.z, it.at + 0.6);
      if (!c && !free) { bad("Ding neben der Bahn: " + it.k); continue; }
      it.c = c; it.y = c ? floorAt(c, it.x, it.z) : it.at;
      const e = (it.d + 1) % 4, ux = DX[e], uz = DZ[e], vx = DX[it.d], vz = DZ[it.d], p = it.p;
      const block = (u, v, hx, hz, turn, top) => { const cs = cosT(turn || 0), sn = sinT(turn || 0); L.blocks.push({ x: it.x + ux * u + vx * v, z: it.z + uz * u + vz * v, ax: ux * cs + vx * sn, az: uz * cs + vz * sn, hx, hz, top: it.y + top, bot: it.y - 1, it }); };
      const mover = (o) => L.movers.push(Object.assign({ k: it.k, x: it.x, z: it.z, y: it.y, ux, uz, vx, vz, ph: (it.seed * 0.37) % 1, it }, o));
      const mat = (o) => L.mats.push(Object.assign({ k: it.k, x: it.x, z: it.z, y: it.y, ux, uz, vx, vz, it }, o));
      switch (it.k) {
        case "post": L.posts.push({ x: it.x, z: it.z, r: p[0], top: it.y + 0.45, it }); break;
        case "bump": L.posts.push({ x: it.x, z: it.z, r: p[0], top: it.y + 0.4, kick: 3.4, it }); break;
        case "block": block(0, 0, p[0], p[1], p[2], 0.34); break;
        case "gate": block(-(1 + p[0]) / 2, 0, (1 - p[0]) / 2, 0.14, 0, 0.8); block((1 + p[0]) / 2, 0, (1 - p[0]) / 2, 0.14, 0, 0.8); break;
        case "mill": block(-0.69, 0.1, 0.31, 0.34, 0, 2.2); block(0.69, 0.1, 0.31, 0.34, 0, 2.2); mover({ f: p[0], v: -0.42, reach: 0.95, rv: 0.3 }); break;
        case "spin": L.posts.push({ x: it.x, z: it.z, r: 0.12, top: it.y + 0.4, it }); mover({ f: p[1], len: p[0], reach: p[0] + 0.25, rv: p[0] + 0.25 }); break;
        case "slide": mover({ amp: p[0], f: p[1], hx: p[2], hz: p[3], reach: p[0] + p[2] + 0.2, rv: p[3] + 0.2 }); break;
        case "press": mover({ f: p[0], hx: p[1], hz: 0.26, reach: 1, rv: 0.46 }); break;
        case "pend": mover({ amp: p[0], f: p[1], r: 0.24, reach: p[0] + 0.4, rv: 0.4 }); break;
        case "ice": mat({ rect: true, hx: p[0], hz: p[1] }); break;
        case "belt": { const q = (it.d + p[0] + 4) % 4, l = (q + 1) % 4; mat({ rect: true, hx: p[2], hz: p[3], ux: DX[l], uz: DZ[l], vx: DX[q], vz: DZ[q], bx: DX[q] * p[1], bz: DZ[q] * p[1] }); break; }
        case "disc": mat({ hx: p[0], hz: p[0], up: p[1] * 6.283185307179586 }); break;
        case "fence": { // two pieces with a slot between them
          const cs = cosT(p[3]), sn = sinT(p[3]), a = -p[0], b = p[1] - p[2] / 2, c2 = p[1] + p[2] / 2, e2 = p[0];
          for (const [q, w] of [[a, b], [c2, e2]]) if (w - q > 0.02) block(cs * (q + w) / 2, sn * (q + w) / 2, (w - q) / 2, 0.09, p[3], p[4]);
          break;
        }
        case "pegs": { // rows of pegs, every other row half a step aside
          const [hw, hl, du, dv, r] = p, rows = Math.floor(2 * hl / dv) + 1;
          for (let j = 0; j < rows; j++) { const v = -hl + j * dv, off = j % 2 ? du / 2 : 0; for (let u = -Math.floor(hw / du) * du + off; u <= hw + 0.001; u += du) { const px = it.x + ux * u + vx * v, pz = it.z + uz * u + vz * v, q = cellAt(px, pz, it.y + 2.5); if (q && q.sh !== -1) L.posts.push({ x: px, z: pz, r, top: floorAt(q, px, pz) + 0.4, it, c: q, e: 0.7 }); } }
          break;
        }
        case "skull": { // a head across the lane: jaw, cheeks, nose, forehead as boxes, three openings between them
          const W = p[3], box = (u0, u1, y0, y1) => L.blocks.push({ x: it.x + ux * (u0 + u1) / 2, z: it.z + uz * (u0 + u1) / 2, ax: ux, az: uz, hx: (u1 - u0) / 2, hz: 0.3, top: it.y + y1, bot: it.y + y0, it });
          const m = 0.3, a = 0.42, b = 1.0, h0 = 0.55, h1 = 1.1;
          box(-W, -m, -1, h0); box(m, W, -1, h0); box(-m, m, 0.45, h0); box(-W, -b, h0, h1); box(-a, a, h0, h1); box(b, W, h0, h1); box(-W, W, h1, 2.3);
          for (const [u, num, up] of [[-(a + b) / 2, p[0], h0], [(a + b) / 2, p[1], h0], [0, p[2], 0]]) {
            const o = L.items.find((k) => k.k === "out" && k.p[2] === num); if (!o) { bad("Auge führt nirgendwohin"); break; }
            const od = (o.d + o.p[0] + 4) % 4, c1 = cellAt(o.x, o.z, o.at + 0.6), y1 = floorAt(c1, o.x, o.z), gx = it.x + ux * u - vx * 0.2, gz = it.z + uz * u - vz * 0.2, dx = o.x - gx, dz = o.z - gz;
            rail("warp", null, [gx, gz], it.d, up ? (b - a) / 2 : m, it.y + up, od, { n: it.n, it, to: [o.x, y1 + R, o.z], T: Math.max(0.35, Math.min(1.1, Math.sqrt(dx * dx + dz * dz) / 16)), v: o.p[1], f: 0, ph: 0, fair: up ? "eye" : "mouth", tall: up ? 0.55 : 0.45 });
          }
          break;
        }
        case "pit": { // not the cup: it spits the ball out somewhere else
          const o = L.items.find((k) => k.k === "out" && k.p[2] === p[0]); if (!o) { bad("Falle ohne Ausgang"); break; }
          const od = (o.d + o.p[0] + 4) % 4, c1 = cellAt(o.x, o.z, o.at + 0.6), y1 = floorAt(c1, o.x, o.z), dx = o.x - it.x, dz = o.z - it.z;
          const q = rail("warp", null, [it.x, it.z], it.d, 0, it.y, od, { n: it.n, it, to: [o.x, y1 + R, o.z], T: Math.max(0.5, Math.min(1.3, Math.sqrt(dx * dx + dz * dz) / 14)), v: o.p[1], f: 0, ph: 0, pit: true, fair: "pit" });
          mat({ hx: p[1], hz: p[1], rail: q }); break;
        }
        case "sand": case "pond": mat({ hx: p[0], hz: p[1] }); break;
        case "boost": { const q = (it.d + p[0] + 4) % 4; mat({ rect: true, hx: 0.55, hz: 0.6, bx: DX[q], bz: DZ[q] }); break; }
        case "pad": mat({ hx: p[1], hz: p[2] || p[1], up: p[0], rect: !!p[2] }); break;
        case "board": { const cs = cosT(p[0] / 4), sn = sinT(p[0] / 4); L.blocks.push({ x: it.x, z: it.z, ax: ux * cs + vx * sn, az: uz * cs + vz * sn, hx: p[1], hz: 0.09, top: it.y + p[3] + p[2], bot: it.y + p[3] - 0.1, it, free: true }); break; }
        case "prop": if (p[1]) L.posts.push({ x: it.x, z: it.z, r: p[1], top: (c ? it.y : it.at) + p[2], it, free: true }); break;
        case "grav": mat({ hx: p[0], hz: p[0], up: p[1] }); break;
        case "spring": { const cs = cosT(p[0] / 4), sn = sinT(p[0] / 4), bx = vx * cs + ux * sn, bz = vz * cs + uz * sn; mat({ hx: 0.3, hz: 0.3, bx: bx * p[2], bz: bz * p[2], up: p[1] }); break; } // any direction, also between the quarters
        case "log": mover({ amp: p[0], f: p[1], hx: p[2], hz: 0.12, reach: p[2] + 0.2, rv: p[0] + 0.3 }); break;
        case "out": break;
        case "in": { // a mouth: whoever rolls in comes out somewhere else
          const q = (it.d + p[0] + 4) % 4, r = (q + 1) % 4, o = L.items.find((k) => k.k === "out" && k.p[2] === p[2]), nd = L.pieces[L.end].d2;
          const out = o ? (o.d + o.p[0] + 4) % 4 : nd, x1 = o ? o.x : L.cup.x - DX[out] * 1.1, z1 = o ? o.z : L.cup.z - DZ[out] * 1.1, c1 = o ? cellAt(x1, z1, o.at + 0.6) : cellAt(x1, z1, L.cup.y + 0.6);
          if (!c1) { bad("Geheimgang endet neben der Bahn"); break; }
          const y1 = floorAt(c1, x1, z1), dx = x1 - it.x, dz = z1 - it.z, T = Math.max(0.5, Math.min(1.3, Math.sqrt(dx * dx + dz * dz) / 14));
          rail("warp", null, [it.x, it.z], q, p[1], it.y, out, { n: it.n, it, to: [x1, y1 + R, z1], T, v: o ? o.p[1] : 2.2, f: p[3], ph: (it.seed * 0.37) % 1, open: !o });
          for (const s of [-1, 1]) L.posts.push({ x: it.x + DX[r] * (p[1] + 0.1) * s, z: it.z + DZ[r] * (p[1] + 0.1) * s, r: 0.1, top: it.y + 0.6, it });
          break;
        }
        case "wind": { const q = (it.d + p[0] + 4) % 4, r = (q + 1) % 4; mat({ rect: true, hx: p[2], hz: p[3], ux: DX[r], uz: DZ[r], vx: DX[q], vz: DZ[q], bx: DX[q], bz: DZ[q], up: p[1], f: p[4], ph: (it.seed * 0.37) % 1 }); break; }
        case "whirl": mat({ hx: p[0], hz: p[0], up: p[1] }); break;
        case "hop": { const cs = cosT(p[0] / 4), sn = sinT(p[0] / 4), bx = vx * cs + ux * sn, bz = vz * cs + uz * sn; L.mats.push({ k: "hop", x: it.x, z: it.z, y: it.y, ux: -bz, uz: bx, vx: bx, vz: bz, rect: true, hx: p[2], hz: 0.24, up: p[1], bx, bz, it }); break; } // turned any way, also between the quarters
        case "wall": block(0, 0, p[1], 0.13, 0, p[0]); L.mats.push({ k: "back", x: it.x - vx * 0.46, z: it.z - vz * 0.46, y: it.y, ux, uz, vx, vz, rect: true, hx: p[1], hz: 0.34, bx: -vx, bz: -vz, it }); break; // in front of it the floor leans back: nobody gets stuck between wedge and wall
        case "tnt": L.posts.push({ x: it.x, z: it.z, r: p[0], top: it.y + 0.5, boom: true, it }); break;
        case "pipe": { // straight in, up in a bow, and out towards the cup
          const q = (it.d + p[0] + 4) % 4, r = (q + 1) % 4, o = L.pieces[L.end].d2, x1 = L.cup.x - DX[o] * 1.1, z1 = L.cup.z - DZ[o] * 1.1, c1 = cellAt(x1, z1); if (!c1) { bad("Röhre endet neben der Bahn"); break; }
          const y1 = floorAt(c1, x1, z1), dx = x1 - it.x, dz = z1 - it.z, k = Math.min(4, 0.55 * Math.sqrt(dx * dx + dz * dz)), N = 72, pts = [];
          for (let i = 0; i <= N; i++) {
            const s = i / N, t = 1 - s, b0 = t * t * t, b1 = 3 * t * t * s, b2 = 3 * t * s * s, b3 = s * s * s, w = 16 * s * s * t * t;
            pts.push([b0 * it.x + b1 * (it.x + DX[q] * k) + b2 * (x1 - DX[o] * k) + b3 * x1, R + it.y + (y1 - it.y) * s * s * (3 - 2 * s) + 1.05 * w, b0 * it.z + b1 * (it.z + DZ[q] * k) + b2 * (z1 - DZ[o] * k) + b3 * z1]);
          }
          rail("pipe", pts, [it.x, it.z], q, 0.2, it.y, o, { n: it.n });
          for (const s of [-1, 1]) L.posts.push({ x: it.x + DX[r] * 0.31 * s, z: it.z + DZ[r] * 0.31 * s, r: 0.07, top: it.y + 0.42, it });
          break;
        }
        case "rail": break;
      }
    }

    // which storey an obstacle belongs to
    for (const l of [L.blocks, L.movers, L.posts]) for (const o of l) if (!o.c && !o.free) o.c = o.it && o.it.c;

    index(L, at, bad);

    // the way to the cup: how far it still is from the end of every piece
    let to = 0;
    const dist = (a, b) => { const dx = a[0] - b[0], dz = a[1] - b[1]; return Math.sqrt(dx * dx + dz * dz); };
    const order = []; for (let i = L.end; i >= 0; i--) order.push(i); for (let i = L.pieces.length - 1; i > L.end; i--) order.push(i); // first the main way, then the others: they end in it
    for (const f of L.forks) for (let i = f.first; i < L.pieces.length && L.pieces[i].next > L.end; i++) if (L.pieces[i].next === i + 1 && L.forks.some((g) => g !== f && g.first === i + 1)) bad("Abzweig ohne Ende");
    for (const i of order) {
      const p = L.pieces[i], n = p.next >= 0 ? L.pieces[p.next] : null;
      if (!n) { p.exit = [L.cup.x, L.cup.z]; p.rest = 0; continue; }
      const nin = n.split ? n.gate : n.exit;
      p.rest = to = (n.split ? n.rest + 2 + 1 : n.rest) + (p.t === "J" || p.t === "F" ? dist(p.exit, n.in) * 0.4 + dist(n.in, nin) : dist(p.exit, nin));
    }
    L.length = L.pieces[0].rest + 1.4;
    return L;
  }

  // which cells, walls and things are near each square: the physics only looks there
  function index(L, at, bad) {
    // a grid of what is near each cell
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, lo = 1e9, hi = -1e9;
    for (const c of L.cells) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); if (c.sh !== -1) { lo = Math.min(lo, c.y, c.y + Math.min(0, c.a)); hi = Math.max(hi, c.y, c.y + Math.max(0, c.a)); } }
    if (x1 - x0 > 30 || z1 - z0 > 30) bad("zu groß");
    L.box = { x0: 2 * x0 - 1, x1: 2 * x1 + 1, z0: 2 * z0 - 1, z1: 2 * z1 + 1, y0: lo, y1: hi };
    L.ground = lo - 0.8;
    const gx = L.gx = x0 - 3, gz = L.gz = z0 - 3, gw = L.gw = x1 - x0 + 7, gh = L.gh = z1 - z0 + 7;
    L.grid = new Array(gw * gh).fill(null).map(() => ({ c: null, walls: [], faces: [], arcs: [], posts: [], blocks: [], movers: [], mats: [], rails: [] }));
    const cellOf = (v) => Math.floor((v + 1) / 2);
    const put = (list, o, ax, az, bx, bz, m) => {
      for (let i = cellOf(Math.min(ax, bx) - m); i <= cellOf(Math.max(ax, bx) + m); i++) for (let j = cellOf(Math.min(az, bz) - m); j <= cellOf(Math.max(az, bz) + m); j++) {
        if (i < gx || j < gz || i >= gx + gw || j >= gz + gh) continue;
        L.grid[(j - gz) * gw + i - gx][list].push(o);
      }
    };
    for (const l of at.values()) { const g = L.grid[(l[0].z - gz) * gw + l[0].x - gx]; g.c = l[0]; if (l.length > 1) g.cs = l; }
    for (const w of L.walls) put("walls", w, w.ax, w.az, w.bx, w.bz, 0.25);
    for (const w of L.faces) put("faces", w, w.ax, w.az, w.bx, w.bz, 0.15);
    for (const a of L.arcs) put("arcs", a, a.x, a.z, a.x + 2 * a.sx, a.z + 2 * a.sz, 0.25);
    for (const p of L.posts) put("posts", p, p.x, p.z, p.x, p.z, p.r + 0.15);
    for (const b of L.blocks) { const r = b.hx + b.hz + 0.15; put("blocks", b, b.x - r, b.z - r, b.x + r, b.z + r, 0); }
    for (const m of L.movers) { const r = Math.max(m.reach, m.rv) + 0.5; put("movers", m, m.x - r, m.z - r, m.x + r, m.z + r, 0); }
    for (const m of L.mats) { const r = Math.max(m.hx, m.hz); put("mats", m, m.x - r, m.z - r, m.x + r, m.z + r, 0); }
    for (const q of L.rails) if (!q.pit) {
      put("rails", q, q.gx, q.gz, q.gx, q.gz, 0.5);
      if (q.k === "tube") { const e = q.pts[q.pts.length - 1]; put("rails", q, e[0], e[2], e[0], e[2], 0.5); }
    }
  }

  // how far a ball lying at (x, z) still has to go
  function wayLeft(L, x, z, y) {
    if (L.left) return L.left(x, z, y);
    const c = L.cellAt(x, z, y); if (!c) return 1e3;
    const p = L.pieces[c.n], d = (q) => { const dx = q[0] - x, dz = q[1] - z; return Math.sqrt(dx * dx + dz * dz); };
    if (p.split && c !== p.split) return d(p.gate) + 3 + p.rest;
    return d(p.exit) + p.rest;
  }

  const api = { R, CUP, WALL, WH, CLEAR, DX, DZ, ITEMS, sinT, cosT, shape, SL, hasFloor, local, floorAt, compile, build, base, index, wayLeft, free: null };
  return api;
});
