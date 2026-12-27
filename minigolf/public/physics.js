// Minigolf physics: one ball on one hole (course.js), shared by the engine (game.js, also on the server) and the browser. No DOM.
//
// Deterministic on purpose, like billard: only + - * / and Math.sqrt. The server works out a stroke at once and sends the stroke itself; every
// browser plays the same film from it. Moving obstacles depend on nothing but the step counter k, which runs since the hole began.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"));
  else root.MinigolfPhysics = factory(root.MinigolfCourse);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  const { R, CUP, sinT, cosT, hasFloor, floorAt } = C;
  const HZ = 240, DT = 1 / HZ, TAU = 6.283185307179586;
  const SAND = 8.5, BELT = 8, DISC = 1.8;                     // how fast a rolling ball slows down (on plain floor: L.roll, L.drag in course.js)
  // how walls and floors bounce: L.wall, L.bounce (course.js), in space less because the ball stays up so long
  const PULL = 1.1;                                 // how strongly a slope pulls a rolling ball (a real one: 5/7, that feels like slow motion)
  const CUP_G = 34;                                 // gravity over the cup
  const HOLD = 0.32;                                // a slope that pulls harder than this (about 4 degrees) never holds a ball
  const V_MIN = 0.35, V_MAX = 14.5;
  const MAX_K = 24 * HZ, WAIT_K = 7 * HZ, SOON = 1.2 * HZ; // no stroke runs longer; how long a ball lies where the sea will take it; how long it waits for an obstacle that is just coming

  // The way a ball rolls grows with the square of its speed. So the speed rises quickly at first and flatter later: half a pull is a real stroke.
  const speedOf = (p) => V_MIN + (V_MAX - V_MIN) * p * (1.2 - 0.2 * p);
  const powerOf = (v) => { const q = (v - V_MIN) / (V_MAX - V_MIN); return q <= 0 ? 0 : q >= 1 ? 1 : (1.2 - Math.sqrt(1.44 - 0.8 * q)) / 0.4; };

  // d = { dx, dz, p }: direction (length 1) and power 0..1; k: the step of the hole's clock at which it is struck
  function create(L, at, d, k) {
    const v = speedOf(d.p) * L.kick;
    return { L, k, k0: k, x: at[0], y: at[1], z: at[2], vx: d.dx * v, vy: 0, vz: d.dz * v, on: true, rail: null, s: 0, sv: 0, off: 0, still: 0, slow: 0, wait: 0, res: null, ev: [], hx: 0, hy: 0, hz: 0 };
  }

  // where a moving obstacle is at step k. Fills M: box (x, z, axis, hx, hz) or disc (r), its speed, height from bot to top
  const M = { x: 0, z: 0, ax: 1, az: 0, hx: 0, hz: 0, r: 0, vx: 0, vz: 0, w: 0, bot: 0, top: 0 };
  function moverAt(m, k, blade) {
    const t = m.ph + k * DT * m.f;
    M.r = 0; M.w = 0; M.ax = m.ux; M.az = m.uz; M.bot = m.y - 1; M.top = m.y + 0.34; M.vx = M.vz = 0; M.x = m.x; M.z = m.z;
    if (m.k === "spin") { M.ax = m.ux * cosT(t) + m.vx * sinT(t); M.az = m.uz * cosT(t) + m.vz * sinT(t); M.hx = m.len; M.hz = 0.07; M.w = m.f * TAU * (m.ux * m.vz - m.uz * m.vx); M.top = m.y + 0.3; return true; }
    if (m.k === "slide") { const u = m.amp * sinT(t), v = m.amp * TAU * m.f * cosT(t); M.x += m.ux * u; M.z += m.uz * u; M.vx = m.ux * v; M.vz = m.uz * v; M.hx = m.hx; M.hz = m.hz; return true; }
    if (m.k === "log") { const v = m.amp * (1 - 2 * (t - Math.floor(t))), w = -2 * m.amp * m.f; M.x += m.vx * v; M.z += m.vz * v; M.vx = m.vx * w; M.vz = m.vz * w; M.hx = m.hx; M.hz = m.hz; if (m.floor) { M.r = m.r || 0; M.top = m.floor.height(M.x, M.z)[0]; M.bot = M.top - 1; M.top += m.r ? 1.6 * m.r : 0.3; } else M.top = m.y + 0.26; return true; }
    if (m.k === "press") { const s = sinT(t), up = s < -0.2 ? 0 : s > 0.2 ? 1 : (s + 0.2) * 2.5; M.hx = m.hx; M.hz = m.hz; M.bot = m.y + 0.8 * up * up * (3 - 2 * up); M.top = M.bot + 1; return M.bot < m.y + 2 * R; }
    if (m.k === "pend") { const s = sinT(t), u = m.amp * s, v = m.amp * TAU * m.f * cosT(t); M.x += m.ux * u; M.z += m.uz * u; M.vx = m.ux * v; M.vz = m.uz * v; M.r = m.r; M.bot = m.y + 0.04 + 0.35 * s * s; M.top = M.bot + 0.5; return true; }
    if (m.k === "mill") { // blade 0..3; it only matters while it points down
      const a = t + blade / 4, c = cosT(a); if (c < 0.885) return false;
      const u = 1.25 * sinT(a) / c, v = 1.25 * TAU * m.f / (c * c);
      M.x += m.ux * u + m.vx * m.v; M.z += m.uz * u + m.vz * m.v; M.vx = m.ux * v; M.vz = m.uz * v; M.hx = 0.15; M.hz = 0.05; return true;
    }
    return false;
  }

  // does the obstacle stand where the ball is?
  function touches(m, k, x, y, z) {
    for (let b = m.k === "mill" ? 3 : 0; b >= 0; b--) if (moverAt(m, k, b)) {
      const dx = x - M.x, dz = z - M.z; if (y - R >= M.top || y + R <= M.bot) continue;
      if (M.r) { if (dx * dx + dz * dz < (M.r + R) * (M.r + R)) return true; continue; }
      let u = dx * M.ax + dz * M.az, v = -dx * M.az + dz * M.ax; u = (u < 0 ? -u : u) - M.hx; v = (v < 0 ? -v : v) - M.hz; if (u < 0) u = 0; if (v < 0) v = 0; if (u * u + v * v < R * R) return true;
    }
    return false;
  }
  // will one of them get to the ball in a moment? Else it counts as lying at once, and nobody has to wait for nothing
  function soon(S, g) { for (let i = 0; i < g.movers.length; i++) for (let k = 0; k <= SOON - S.wait; k += 12) if (touches(g.movers[i], S.k + k, S.x, S.y, S.z)) return true; return false; }

  // the ball touched something: out along (nx, ny, nz) by d, bounce with e, relative to a surface that moves with (wx, wz)
  function hit(S, nx, ny, nz, d, e, wx, wz, kind) {
    S.x += nx * d; S.y += ny * d; S.z += nz * d;
    const vn = (S.vx - wx) * nx + S.vy * ny + (S.vz - wz) * nz;
    if (vn >= 0) return 0;
    const j = -(1 + (vn < -0.25 ? e : 0)) * vn;
    S.vx += nx * j; S.vy += ny * j; S.vz += nz * j;
    if (vn < -0.35 && kind) S.ev.push({ k: kind, v: -vn });
    return -vn;
  }
  // a stick with round edges between (ax, az) and (bx, bz), standing up to top
  function stick(S, ax, az, bx, bz, w, top, e, kind) {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    let t = l > 0 ? ((S.x - ax) * dx + (S.z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    post(S, ax + dx * t, az + dz * t, w, top, e, kind, 0);
  }
  function post(S, px, pz, w, top, e, kind, kick) {
    const x = S.x - px, z = S.z - pz, m = w + R, q = x * x + z * z, h = S.y - top;
    if (q >= m * m || h >= m) return false;
    if (h <= 0) {
      const l = Math.sqrt(q); if (l < 1e-9) return false;
      hit(S, x / l, 0, z / l, m - l, e, 0, 0, kind);
      if (kick) { const vn = (S.vx * x + S.vz * z) / l; if (vn < kick) { S.vx += x / l * (kick - vn); S.vz += z / l * (kick - vn); } }
      return true;
    }
    const l = Math.sqrt(q + h * h); if (l >= m || l < 1e-9) return false;
    hit(S, x / l, h / l, z / l, m - l, e * 0.5, 0, 0, kind);
    return true;
  }
  function box(S, b, wx, wz, w, kind) {
    const x = S.x - b.x, z = S.z - b.z, u = x * b.ax + z * b.az, v = -x * b.az + z * b.ax;
    if (S.y - R >= b.top || S.y + R <= b.bot) return false;
    const cu = u < -b.hx ? -b.hx : u > b.hx ? b.hx : u, cv = v < -b.hz ? -b.hz : v > b.hz ? b.hz : v, du = u - cu, dv = v - cv, q = du * du + dv * dv;
    if (q >= R * R) return false;
    let nu, nv, d;
    if (q > 1e-12) {
      const h = S.y - b.top;
      if (h > 0) { const l = Math.sqrt(q + h * h); if (l >= R) return false; hit(S, (du * b.ax - dv * b.az) / l, h / l, (du * b.az + dv * b.ax) / l, R - l, 0.4, 0, 0, kind); return true; }
      const l = Math.sqrt(q); nu = du / l; nv = dv / l; d = R - l;
    } else {
      if (S.y > b.top - 0.02 && S.vy <= 0 && !w && !wx && !wz) { hit(S, 0, 1, 0, b.top + R - S.y, 0.3, 0, 0, kind); S.flat = true; return true; } // on top of it
      const eu = b.hx - (u < 0 ? -u : u), ev = b.hz - (v < 0 ? -v : v);
      if (eu < ev) { nu = u < 0 ? -1 : 1; nv = 0; d = eu + R; } else { nu = 0; nv = v < 0 ? -1 : 1; d = ev + R; }
    }
    // a bar that turns moves faster further out
    const px = b.x + cu * b.ax - cv * b.az - b.x, pz = b.z + cu * b.az + cv * b.ax - b.z;
    hit(S, nu * b.ax - nv * b.az, 0, nu * b.az + nv * b.ax, d, w || wx || wz ? 0.5 : S.L.wall, wx - w * pz, wz + w * px, kind);
    return true;
  }

  function step(S) {
    if (S.res) return;
    const L = S.L; S.k++;
    if (S.k - S.k0 > MAX_K) { S.res = S.on && !S.rail ? "rest" : "out"; return; }
    if (S.rail) { ride(S); return; }
    if (S.sunk) { // falls down to the bottom of the cup, bouncing off its sides
      const c = L.cup, x = S.x - c.x, z = S.z - c.z, q = Math.sqrt(x * x + z * z), m = CUP - R - 0.01;
      S.vx *= 0.985; S.vz *= 0.985; S.vy -= 14 * DT; S.x += S.vx * DT; S.z += S.vz * DT; S.y += S.vy * DT;
      if (q > m) { const nx = x / q, nz = z / q, v = S.vx * nx + S.vz * nz; S.x = c.x + nx * m; S.z = c.z + nz * m; if (v > 0) { S.vx -= 1.4 * v * nx; S.vz -= 1.4 * v * nz; } }
      if (S.y < c.y - 0.3) S.res = "in";
      return;
    }
    const px = S.x, pz = S.z;

    // gravity; on the floor the slope pulls it along, and it slows down
    S.vy -= L.g * DT;
    let slope = 0, a = L.roll;
    if (S.on) {
      const nx = S.hx, ny = S.hy, nz = S.hz, tx = L.g * ny * nx, ty = L.g * (ny * ny - 1), tz = L.g * ny * nz;
      const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
      S.vx += tx * DT * (PULL - 1); S.vy += ty * DT * (PULL - 1); S.vz += tz * DT * (PULL - 1);
      slope = tl * PULL;
      if (S.mat) a = S.mat === 2 ? SAND : S.grip;
      const fx = S.mat === 3 ? S.fx : 0, fz = S.mat === 3 ? S.fz : 0; // a moving floor brakes the ball against its own speed: it takes it along
      const vn = (S.vx - fx) * nx + S.vy * ny + (S.vz - fz) * nz, wx = S.vx - fx - vn * nx, wy = S.vy - vn * ny, wz = S.vz - fz - vn * nz, v = Math.sqrt(wx * wx + wy * wy + wz * wz);
      if (S.mat !== 3) a += L.drag * v; // a fast ball loses more
      // Downhill the floor never brakes more than a part of the pull: the ball speeds up. Uphill and across it brakes as usual, so it settles in
      // a dip. Nearly at rest it brakes less in every direction: a ball never lies on a slope (only sand holds it).
      if (slope > HOLD && S.mat !== 2 && S.mat !== 3 && a > slope * 0.4) {
        const c = v > 0 ? (wx * tx + wy * ty + wz * tz) / (v * tl) : 1, low = slope * 0.4;
        if (c > 0) a += (low - a) * c;
        if (v < 1) a = low + (a - low) * v;
      }
      if (S.sway && v > 0.3) { const w = S.sway, q = w.a * sinT(S.k * DT * w.f) * (v < 3 ? v / 3 : 1) * DT; S.vx += w.dx * q; S.vz += w.dz * q; } // the deck of a ship: it leans to one side and to the other (a slow ball feels it less, or it would never come to rest)
      const cut = a * DT;
      const f = v <= cut ? 1 : cut / v;
      S.vx -= wx * f; S.vy -= wy * f; S.vz -= wz * f;
    }
    S.x += S.vx * DT; S.y += S.vy * DT; S.z += S.vz * DT;

    const gi = Math.floor((S.x + 1) / 2) - L.gx, gj = Math.floor((S.z + 1) / 2) - L.gz;
    S.on = false; S.mat = 0; /* 2 sand, 3 a floor that moves */ S.flat = false; S.sway = S.flow = null;
    if (gi < 0 || gj < 0 || gi >= L.gw || gj >= L.gh) { if (S.y < L.ground + R) S.res = "out"; return; }
    const g = L.grid[gj * L.gw + gi]; let c = g.c;
    if (g.cs) { // storeys: the highest floor that is not over the ball; the others are its ceiling
      for (let i = 0; i < g.cs.length; i++) {
        c = g.cs[i]; if (!hasFloor(c, S.x, S.z) || c.reg.blink && isGone(c.reg.blink, S.k)) continue;
        const h = floorAt(c, S.x, S.z); if (S.y >= h - 0.25) break;
        if (i < g.cs.length - 1 && S.y + R > h - 0.34) { S.y = h - 0.34 - R; if (S.vy > 0) S.vy *= -0.4; }
      }
    }
    const far = (m) => g.cs !== undefined && (S.y > m.y + 1.6 || S.y < m.y - 1.1); // lies on another storey

    // walls and obstacles first, moving ones before standing ones: a wall always wins. below: they belong to a storey over the ball
    const below = (o) => o !== undefined && o.over && S.y < o.lo - 0.4;
    let near = false, washed = false;
    for (let i = 0; i < g.movers.length; i++) {
      const m = g.movers[i]; if (below(m.c) || m.plate && S.plate !== undefined && S.k - S.plate < m.plate * HZ) continue; // (a gate that a plate holds open)
      const x = S.x - m.x, z = S.z - m.z, u = x * m.ux + z * m.uz, v = x * m.vx + z * m.vz - (m.v || 0);
      if (u > m.reach || u < -m.reach || v > m.rv || v < -m.rv) continue;
      near = true;
      if (S.k === S.k0 + 1 && touches(m, S.k, S.x, S.y, S.z)) S.ghost = (S.ghost || []).concat(m); // the ball lay in its way: it passes, until the ball is out of it
      if (S.ghost && S.ghost.includes(m)) { if (touches(m, S.k, S.x, S.y, S.z)) continue; S.ghost = S.ghost.filter((q) => q !== m); }
      for (let b = m.k === "mill" ? 3 : 0; b >= 0; b--) if (moverAt(m, S.k, b)) {
        if (M.r) {
          const dx = S.x - M.x, dz = S.z - M.z, q = Math.sqrt(dx * dx + dz * dz), n = M.r + R;
          if (q < n && q > 1e-9 && S.y + R > M.bot && S.y < M.top) hit(S, dx / q, 0, dz / q, n - q, 0.6, M.vx, M.vz, "mover");
        } else box(S, M, M.vx, M.vz, M.w, "mover");
      }
    }
    for (let i = 0; i < g.blocks.length; i++) if (!below(g.blocks[i].c)) box(S, g.blocks[i], 0, 0, 0, "wall");
    for (let i = 0; i < g.posts.length; i++) {
      const p = g.posts[i]; if (below(p.c)) continue;
      if (post(S, p.x, p.z, p.r, p.top, p.kick ? 1 : p.e || L.wall, p.kick ? "bump" : "wall", p.kick || 0)) {
        if (p.kick) S.bumped = p;
      }
    }
    for (let i = 0; i < g.walls.length; i++) {
      const w = g.walls[i]; if (below(w.c)) continue;
      const x = S.x - (w.ax + w.bx) / 2, z = S.z - (w.az + w.bz) / 2; if (x * x + z * z > 1.9) continue;
      const dx = w.bx - w.ax, dz = w.bz - w.az; let t = ((S.x - w.ax) * dx + (S.z - w.az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = w.ax + dx * t, qz = w.az + dz * t, ex = S.x - qx, ez = S.z - qz, m = w.w + R;
      if (ex * ex + ez * ez < m * m) post(S, qx, qz, w.w, floorAt(w.c, qx, qz) + w.wh, w.spring || L.wall, "wall", 0);
    }
    for (let i = 0; i < g.faces.length; i++) {
      const w = g.faces[i]; if (below(w.c)) continue;
      const dx = w.bx - w.ax, dz = w.bz - w.az; let t = ((S.x - w.ax) * dx + (S.z - w.az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = w.ax + dx * t, qz = w.az + dz * t, ex = S.x - qx, ez = S.z - qz;
      if (ex * ex + ez * ez < R * R) post(S, qx, qz, -0.002, floorAt(w.c, qx, qz), 0.4, "wall", 0);
    }

    // the floor, with a hole in it where the cup is
    if (c) {
      const blink = c.reg.blink;
      if (blink) near = washed = true;
      if (hasFloor(c, S.x, S.z) && !(blink && isGone(blink, S.k))) {
        const cup = c.cup ? L.cup : null, qx = cup ? S.x - cup.x : 0, qz = cup ? S.z - cup.z : 0, q = cup ? Math.sqrt(qx * qx + qz * qz) : 9;
        if (q < CUP) {
          S.vy -= (CUP_G - L.g) * DT; // over the cup it is drawn down much harder than elsewhere: a stroke that is a bit too fast still drops in
          const h = S.y - cup.y;
          if (h < -R * 0.6) { S.sunk = true; S.ev.push({ k: "in", v: 1 }); return; } // it is in; the rest is only for the eye
          const e = CUP - q, l = Math.sqrt(e * e + h * h);
          if (h <= 0) { if (e < R && q > 1e-9) hit(S, -qx / q, 0, -qz / q, R - e, 0.3, 0, 0, "rim"); }
          else if (l < R && l > 1e-9 && q > 1e-9) hit(S, -qx / q * e / l, h / l, -qz / q * e / l, R - l, 0.2, 0, 0, "rim");
          if (S.vy > 0.5) S.vy = 0.5; // a fast ball hops over the cup, but not over the wall behind it
        } else {
          const [h, sx, sz] = c.reg.height(S.x, S.z), n = 1 / Math.sqrt(1 + sx * sx + sz * sz), gap = (S.y - h) * n - R;
          if (gap < 0.004 && gap > -0.5) {
            S.hx = -sx * n; S.hy = n; S.hz = -sz * n;
            if (gap < 0) {
              let e = 0;
              if (S.vx * S.hx + S.vy * n + S.vz * S.hz < -0.7) {
                e = L.bounce;
                for (let i = 0; i < g.mats.length; i++) if (g.mats[i].k === "sand" && !far(g.mats[i]) && lies(S, g.mats[i])) { e = 0.04; S.vx *= 0.2; S.vz *= 0.2; } // plop
              }
              hit(S, S.hx, n, S.hz, -gap, e, 0, 0, "floor");
            }
            S.on = true; S.sway = c.reg.sway; S.flow = c.reg.flow;
          }
        }
      }
    }
    if (S.flat) { S.on = true; S.hx = S.hz = 0; S.hy = 1; }

    if (S.on && S.flow) { const w = S.flow(S.x, S.z); S.mat = 3; S.fx = w[0]; S.fz = w[1]; S.grip = 5; } // a brook carries the ball along
    // what lies on the floor
    if (S.on) for (let i = 0; i < g.mats.length; i++) {
      const m = g.mats[i]; if (far(m) || !lies(S, m)) continue;
      if (m.k === "sand") S.mat = 2;
      else if (m.k === "belt") { if (S.mat !== 3) { S.fx = S.fz = 0; S.mat = 3; } S.fx = m.bx; S.fz = m.bz; S.grip = BELT; if (S.boost !== m) { S.boost = m; S.ev.push({ k: "belt", v: 1 }); } }
      else if (m.k === "disc") { // it turns the ball and throws it outwards: nobody stays on it
        const x = S.x - m.x, z = S.z - m.z, l = Math.sqrt(x * x + z * z) || 1; S.mat = 3; S.grip = DISC; S.fx = -z * m.up; S.fz = x * m.up; S.vx += x / l * 1.6 * DT; S.vz += z / l * 1.6 * DT; if (S.boost !== m) { S.boost = m; S.ev.push({ k: "belt", v: 1 }); } }
      else if (m.k === "plate") { if (S.plate === undefined || S.k - S.plate > HZ) S.ev.push({ k: "plate", v: 1 }); S.plate = S.k; }
      else if (m.k === "lava") { if (S.y < m.y + 0.2) { S.res = "out"; S.ev.push({ k: "splash", v: 1 }); return; } }
      else if (m.k === "flood") { if (S.y > m.y + 0.4) continue; if (floodAt(m, S.k) > 0.5) { S.res = "out"; S.ev.push({ k: "splash", v: 1 }); return; } near = washed = true; } // lava rises in the trench
      else if (m.k === "geyser") { if ((S.blown = (S.blown || 0) + 1) > 3) continue; S.vx = m.bx; S.vz = m.bz; S.vy = m.up; S.y += 0.01; S.on = false; S.ev.push({ k: "geyser", v: 1 }); } // whoever touches the vent goes up, at any time and always the same way (no clock: Artur 2026-12-27), at most three times in a stroke
      else if (m.k === "tide") { const u = (S.x - m.x) * m.ux + (S.z - m.z) * m.uz - waveAt(m, S.k); if (u < 0.3 && u > -0.3) { S.res = "out"; S.ev.push({ k: "splash", v: 1 }); return; } near = washed = true; } // whoever lies there is washed away by the next wave
      else if (m.k === "pit") { if (S.vx * S.vx + S.vz * S.vz < 49) { S.rail = m.rail; S.s = 0; S.sv = Math.sqrt(S.vx * S.vx + S.vz * S.vz); S.on = false; S.ev.push({ k: m.rail.k === "gun" ? "cannon" : "pit", v: 1 }); ride(S); return; } }
      else if (m.k === "whirl") { // round and round, faster further out, and inwards
        const x = S.x - m.x, z = S.z - m.z, l = Math.sqrt(x * x + z * z); if (l < 0.05) continue;
        const nx = x / l, nz = z / l, t = (l * (m.spin || 1.5) - (S.vz * nx - S.vx * nz)) * (m.grip || 3) * DT, q = m.up * DT;
        S.vx -= nz * t + nx * q; S.vz += nx * t - nz * q;
        if (S.boost !== m) { S.boost = m; S.ev.push({ k: "whirl", v: 1 }); }
      }
      else if (m.k === "hop") { const v = S.vx * m.bx + S.vz * m.bz; if (v > 1.5) { S.vy = m.up * v; S.y += 0.006; S.on = false; S.ev.push({ k: "hop", v }); } }
    } else S.boost = null;

    // loops, carts, rafts, doors, the scoop wheel
    for (let i = 0; i < g.rails.length; i++) {
      const q = g.rails[i];
      if (q.k === "lift") { if (scoop(S, q, px, pz)) return; continue; }
      if (q.k === "gun") continue;
      if (q.k === "cart") { const l = gate(S, q, px, pz); if (l === null) continue; S.rail = q; S.s = 0; S.sv = 0; S.off = l; S.on = false; S.ev.push({ k: "board", v: 1 }); return; }
      if (q.k === "door") { const l = gate(S, q, px, pz); if (l === null) continue; const v = Math.max(1.4, S.vx * q.dx + S.vz * q.dz), w = S.vz * q.dx - S.vx * q.dz; S.x = q.to[0] + q.ox * 0.1 - q.oz * l; S.z = q.to[2] + q.oz * 0.1 + q.ox * l; S.y = q.to[1]; S.vx = q.ox * v - q.oz * w; S.vz = q.oz * v + q.ox * w; S.vy = 0; S.ev.push({ k: "portal", v: 1 }); return; } // comes out as it went in
      if (q.free) { const l = gate(S, q, px, pz); if (l === null) continue; S.off = l; S.rail = q; S.s = 0; S.sv = S.vx * q.dx + S.vz * q.dz; S.ev.push({ k: q.k, v: S.sv }); S.on = false; ride(S); return; }
      if (q.k === "raft" && board(S, q, px, pz)) return;
    }

    if (S.y < L.ground + R) { S.res = "out"; S.ev.push({ k: "splash", v: 1 }); return; }
    // at rest: slow, on the floor, and the slope does not pull it on
    const v2 = S.vx * S.vx + S.vy * S.vy + S.vz * S.vz;
    if (S.on && v2 < 0.0016 && (slope <= a + 0.001 || ++S.slow > HZ)) { // (wedged between a slope and a wall it only creeps: that counts as lying, too)
      if (++S.still < 14) return;
      if (near && ++S.wait < WAIT_K && (washed || S.wait < SOON && soon(S, g))) return; // something is about to push it
      S.res = "rest"; S.vx = S.vy = S.vz = 0;
    } else { S.still = 0; if (v2 >= 0.0016) S.slow = 0; }
  }

  function lies(S, m) { const x = S.x - m.x, z = S.z - m.z, u = (x * m.ux + z * m.uz) / m.hx, v = (x * m.vx + z * m.vz) / m.hz; return m.rect ? u <= 1 && u >= -1 && v <= 1 && v >= -1 : u * u + v * v <= 1; }
  // How high the lava stands in a trench (0: low, 1: over the floor from 0.5 on)
  const floodAt = (m, k) => { const s = 0.5 + 0.9 * sinT(m.ph + k * DT * m.f); return s < 0 ? 0 : s > 1 ? 1 : s; };
  // The surf: where across the sandbank the crest of the wave is at step k (it comes from one side and runs out on the other)
  const waveAt = (m, k) => { const t = m.ph + k * DT * m.f; return m.run * (2 * (t - Math.floor(t)) - 1); };
  // The raft: how far it is from the near bank at step k (0..way); it waits a while at both
  const raftAt = (q, k) => { let u = 0.5 - 0.75 * cosT(q.ph + k * DT * q.f); u = u < 0 ? 0 : u > 1 ? 1 : u; return q.way * u * u * (3 - 2 * u); };
  // Did the ball just cross the line through a gate? How far beside its middle, or null
  function gate(S, q, px, pz) { const f = (S.x - q.gx) * q.dx + (S.z - q.gz) * q.dz, f0 = (px - q.gx) * q.dx + (pz - q.gz) * q.dz, l = (S.z - q.gz) * q.dx - (S.x - q.gx) * q.dz; return f < 0 || f0 >= 0 || f > 0.3 || S.y - q.gy > 0.6 || S.y < q.gy || l > q.half || l < -q.half ? null : l; }
  // Is the bridge of moonlight not there just now? [turns a second, phase]
  const isGone = (b, k) => sinT(b[1] + k * DT * b[0]) < (b[2] === undefined ? -0.5 : b[2]);
  function board(S, q, px, pz) {
    const f = (S.x - q.gx) * q.dx + (S.z - q.gz) * q.dz, f0 = (px - q.gx) * q.dx + (pz - q.gz) * q.dz, l = (S.z - q.gz) * q.dx - (S.x - q.gx) * q.dz;
    if (f < 0 || f0 >= 0 || S.y - q.gy > 0.5 || S.y < q.gy || l > q.half || l < -q.half || raftAt(q, S.k) > 0.12) return false;
    S.rail = q; S.s = 0; S.sv = S.vx * q.dx + S.vz * q.dz; S.off = l; S.on = false; S.ev.push({ k: "board", v: 1 }); return true;
  }
  // Where a swinging cannon points (turns)
  const gunAt = (q, k) => q.dir + q.amp * sinT(q.ph + k * DT * q.f);
  // The scoop wheel: its buckets come down in front, take the ball at the bottom, carry it up behind and tip it out there. A slide shuts the gate until a
  // bucket stands behind it. q: gate (gx, gz) with direction (dx, dz), hub (hx, hy, hz), radius, n buckets, w turns a second.
  // The angle of the bucket that is nearest to the bottom (turns, 0 = lowest point, it grows away from the player)
  const bucket = (q, k) => { let a = (q.ph + k * DT * q.w) * q.n; a -= Math.floor(a); return (a > 0.5 ? a - 1 : a) / q.n; };
  const isOpen = (q, k) => { const a = bucket(q, k); return a >= q.open[0] && a <= q.open[1]; };
  function scoop(S, q, px, pz) {
    const f = (S.x - q.gx) * q.dx + (S.z - q.gz) * q.dz, f0 = (px - q.gx) * q.dx + (pz - q.gz) * q.dz, l = (S.z - q.gz) * q.dx - (S.x - q.gx) * q.dz;
    if (f < -R || f0 >= -R + 1e-9 || S.y - q.gy > 0.5 || S.y < q.gy || l > q.half || l < -q.half) return false;
    const v = S.vx * q.dx + S.vz * q.dz; if (v <= 0) return false;
    if (!isOpen(q, S.k) && !q.bow) { S.x = px; S.z = pz; S.vx -= 1.4 * v * q.dx; S.vz -= 1.4 * v * q.dz; S.ev.push({ k: "wall", v }); return false; } // shut: it comes back
    if (!isOpen(q, S.k)) { // a shutter shaped like the bow of a ship throws the ball aside
      const u = l < 0 ? -1 : 1, w = Math.max(1.1, 0.7 * v), b = 0.2 * v; S.x = px; S.z = pz; S.vx = -q.dz * u * w - q.dx * b; S.vz = q.dx * u * w - q.dz * b; S.ev.push({ k: "wall", v }); return false;
    }
    S.rail = q; S.s = 0; S.sv = v; S.off = l; S.on = false; S.ev.push({ k: "scoop", v: 1 }); return true;
  }

  function leave(S, dx, dz, v) { S.rail = null; S.vx = dx * v; S.vz = dz * v; S.vy = 0; S.off = 0; S.x += dx * 0.02; S.z += dz * 0.02; S.hx = S.hz = 0; S.hy = 1; S.on = true; }
  function ride(S) {
    const q = S.rail, g = S.L.g;
    if (q.k === "lift") { // with its bucket, wherever the clock has that one; on top it leaves with a part of the speed it came with, and drifts a little further aside
      if (!S.s) S.a0 = bucket(q, S.k) - q.w * DT; S.s++;
      const a = S.a0 + S.s * DT * q.w, t = Math.min(1, S.s / 40), sn = sinT(a) * q.rho, y = q.hy - cosT(a) * q.rho + R, x = q.hx + q.dx * sn - q.dz * S.off, z = q.hz + q.dz * sn + q.dx * S.off;
      S.x += (x - S.x) * t; S.y += (y - S.y) * t; S.z += (z - S.z) * t;
      if (a >= q.top) { const v = 1.7 + 0.42 * Math.min(12, S.sv), o = S.off * 0.2; S.rail = null; S.on = false; S.vx = q.dx * v - q.dz * o * v; S.vz = q.dz * v + q.dx * o * v; S.vy = 0; S.off = 0; S.ev.push({ k: "tip", v: 1 }); }
      return;
    }
    if (q.k === "gun") {
      S.s++; const w = gunAt(q, S.k), dx = sinT(w), dz = -cosT(w), t = Math.min(1, S.s / 40), out = S.s >= 0.9 * HZ, r = out ? 0.75 : 0.25;
      S.x += (q.gx + dx * r - S.x) * (out ? 1 : t); S.z += (q.gz + dz * r - S.z) * (out ? 1 : t); S.y += (q.gy + 0.45 - S.y) * (out ? 1 : t);
      if (out) { S.rail = null; S.vx = dx * q.vh; S.vz = dz * q.vh; S.vy = q.vy; S.on = false; S.ev.push({ k: "fire", v: 1 }); }
      return;
    }
    if (q.k === "cart") { // a jolt, then faster and faster along the track, braking at the end
      S.s++; const end = q.far[q.far.length - 1], left = end - S.sv, v = Math.min(q.v, 1 + 3.2 * S.s * DT, 1.2 + 1.5 * left); if (S.s > 0.35 * HZ) S.sv += v * DT;
      let i = 0; while (i < q.far.length - 2 && q.far[i + 1] < S.sv) i++; const a = q.pts[i], b = q.pts[i + 1], t = Math.min(1, (S.sv - q.far[i]) / (q.far[i + 1] - q.far[i])), e = Math.min(1, S.s / 30);
      S.x += (a[0] + (b[0] - a[0]) * t - S.x) * e; S.y += (a[1] + (b[1] - a[1]) * t + 0.22 - S.y) * e; S.z += (a[2] + (b[2] - a[2]) * t - S.z) * e; S.hx = b[0] - a[0]; S.hz = b[2] - a[2];
      if (left < 0.03) { S.x = q.to[0]; S.y = q.to[1]; S.z = q.to[2]; leave(S, q.ox, q.oz, q.exit); S.ev.push({ k: "tip", v: 1 }); }
      return;
    }
    if (q.k === "raft") { // across with it; on the other side it rolls on with a part of its speed
      S.s++; const at = raftAt(q, S.k), t = Math.min(1, S.s / 60), m = at + q.size / 2;
      S.x += (q.gx + q.dx * m - q.dz * S.off - S.x) * t; S.z += (q.gz + q.dz * m + q.dx * S.off - S.z) * t; S.y = q.gy + R;
      if (at > q.way - 0.01) { const o = S.off, v = 1.6 + 0.3 * Math.min(10, S.sv); S.x = q.to[0] - q.dz * o; S.z = q.to[2] + q.dx * o; S.y = q.to[1]; leave(S, q.dx, q.dz, v); S.ev.push({ k: "tip", v: 1 }); }
      return;
    }
    if (q.k === "warp") { // out of sight until it comes out
      S.s++; const t = Math.min(1, S.s * DT / q.T);
      S.x = q.gx + (q.to[0] - q.gx) * t; S.z = q.gz + (q.to[2] - q.gz) * t; S.y = q.gy + R + (q.to[1] - q.gy - R) * t;
      if (t >= 1) { S.x = q.to[0]; S.y = q.to[1]; S.z = q.to[2]; leave(S, q.ox, q.oz, q.v + q.more * S.sv); S.ev.push({ k: "warp2", v: 1 }); }
      return;
    }
    let i = Math.floor(S.s / q.ds); i = i < 0 ? 0 : i > q.pts.length - 2 ? q.pts.length - 2 : i;
    const a = q.pts[i], b = q.pts[i + 1], up = (b[1] - a[1]) / q.ds;
    S.sv -= up * g * 5 / 7 * DT;
    const f = 0.35 * DT; S.sv = S.sv > f ? S.sv - f : S.sv < -f ? S.sv + f : S.sv;
    if (S.y < q.cy && up < 0.1 && up > -0.1 && S.sv < 0.8 && S.sv > -0.8) S.sv = S.sv < 0 ? -0.8 : 0.8; // never gets stuck in there
    S.s += S.sv * DT;
    S.off *= 0.985;
    if (S.s >= q.len) { const p = q.pts[q.pts.length - 1]; S.x = p[0]; S.y = p[1]; S.z = p[2]; leave(S, q.dx, q.dz, Math.max(0.3, S.sv)); return; }
    if (S.s <= 0) { const p = q.pts[0]; S.x = p[0]; S.y = p[1]; S.z = p[2]; leave(S, -q.dx, -q.dz, Math.max(0.3, -S.sv)); return; }
    i = Math.floor(S.s / q.ds); if (i > q.pts.length - 2) i = q.pts.length - 2;
    const c = q.pts[i], n = q.pts[i + 1], t = S.s / q.ds - i, ox = -q.dz * S.off, oz = q.dx * S.off;
    S.x = c[0] + (n[0] - c[0]) * t + ox; S.y = c[1] + (n[1] - c[1]) * t; S.z = c[2] + (n[2] - c[2]) * t + oz;
    // too slow for the top: it falls
    const cs = (q.cy - S.y) / q.rho;
    if (cs < 0 && S.sv * S.sv / q.rho + g * cs < 0) { S.rail = null; S.vx = (n[0] - c[0]) / q.ds * S.sv; S.vy = (n[1] - c[1]) / q.ds * S.sv; S.vz = (n[2] - c[2]) / q.ds * S.sv; S.on = false; S.ev.push({ k: "fall", v: 1 }); }
  }

  // the whole stroke at once: { res: "rest" | "in" | "out", n steps, at }. The computer only looks `max` steps ahead when it tries strokes.
  function run(L, at, d, k, max) {
    const S = create(L, at, d, k);
    while (!S.res) { step(S); S.ev.length = 0; if (max && S.k - k >= max && !S.res) S.res = S.on ? "rest" : "out"; }
    return { res: S.res, n: S.k - S.k0, at: S.res === "rest" ? [S.x, S.y, S.z] : at.slice(), x: S.x, z: S.z };
  }

  return { bucket, isOpen, isGone, waveAt, floodAt, raftAt, gunAt, HZ, DT, V_MAX, MAX_K, speedOf, powerOf, create, step, run, moverAt, M };
});
