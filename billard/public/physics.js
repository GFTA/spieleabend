// Billiard physics, shared by the engine (game.js, also on the server) and the table in the browser (app.js). No DOM.
//
// Deterministic on purpose: only + - * / and Math.sqrt, which every JavaScript engine rounds the same way (Math.sin, Math.hypot
// or Math.pow are not). The server works out a shot at once, the browsers get only the shot itself and play the same film.
//
// Units are metres and seconds. The table lies from (0,0) to (W,H) between the cushion noses, y points down on the screen,
// z points into the cloth. A ball has a speed (vx, vy), a roll (rx, ry: the speed at which it would roll without slipping,
// so follow and draw are just a roll that differs from the speed) and a side spin s (surface speed around the upright axis).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BillardPhysics = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const W = 2, H = 1, R = 0.03;
  const DT = 1 / 240;
  const G = 9.81;
  const MU_SLIDE = 0.2;     // cloth against a slipping ball
  const MU_ROLL = 0.024;    // rolling resistance
  const SPIN_DECAY = 0.45;  // how fast side spin dies on the cloth (surface speed per second)
  const E_BALL = 0.96;      // bounce of two balls
  const E_RAIL = 0.75;      // bounce of a cushion
  const MU_RAIL = 0.2;      // grip of a cushion (side spin bites here)
  const V_MIN = 0.22, V_MAX = 9;
  const MAX_T = 25;         // no shot runs longer than this

  // ---------- table: cushions, jaws, pockets ----------
  const CORNER = 0.1, SIDE = 0.074;           // from the corner / the middle of the pocket to the cushion nose
  const JAW = 0.075;
  const SEGS = [], POINTS = [], POCKETS = [];
  // a segment knows the direction its table side faces
  function seg(ax, ay, bx, by, nx, ny) {
    const lx = bx - ax, ly = by - ay, len = Math.sqrt(lx * lx + ly * ly);
    SEGS.push({ ax, ay, ux: lx / len, uy: ly / len, len, nx, ny });
  }
  // one nose with its jaw: (dx, dy) runs from the nose into the pocket, the normal looks to the open side of the mouth
  function nose(px, py, dx, dy, mx, my) {
    const len = Math.sqrt(dx * dx + dy * dy), ux = dx / len, uy = dy / len;
    let nx = -uy, ny = ux;
    if (nx * (mx - px) + ny * (my - py) < 0) { nx = -nx; ny = -ny; }
    seg(px, py, px + ux * JAW, py + uy * JAW, nx, ny);
    POINTS.push([px, py]);
  }
  // cushions
  for (const [y, n] of [[0, 1], [H, -1]]) {
    seg(CORNER, y, W / 2 - SIDE, y, 0, n);
    seg(W / 2 + SIDE, y, W - CORNER, y, 0, n);
  }
  for (const [x, n] of [[0, 1], [W, -1]]) seg(x, CORNER, x, H - CORNER, n, 0);
  // corner pockets (142 degrees at the nose) and side pockets (104 degrees)
  for (const [cx, sx] of [[0, 1], [W, -1]]) for (const [cy, sy] of [[0, 1], [H, -1]]) {
    const mx = cx + sx * CORNER / 2, my = cy + sy * CORNER / 2;
    nose(cx + sx * CORNER, cy, -sx * 0.788, -sy * 0.616, mx, my);
    nose(cx, cy + sy * CORNER, -sx * 0.616, -sy * 0.788, mx, my);
    POCKETS.push({ x: cx - sx * 0.012, y: cy - sy * 0.012, r: 0.064, ax: cx + sx * 0.03, ay: cy + sy * 0.03 }); // (ax, ay): where to aim
  }
  for (const [cy, sy] of [[0, 1], [H, -1]]) {
    nose(W / 2 - SIDE, cy, 0.242, -sy * 0.97, W / 2, cy);
    nose(W / 2 + SIDE, cy, -0.242, -sy * 0.97, W / 2, cy);
    POCKETS.push({ x: W / 2, y: cy - sy * 0.046, r: 0.057, ax: W / 2, ay: cy, side: true, sy });
  }

  // how hard a stroke of 0..1 is (soft strokes get most of the way, for the touch shots)
  const speedOf = (p) => V_MIN + (V_MAX - V_MIN) * p * Math.sqrt(p);
  const powerOf = (v) => { const q = Math.max(0, Math.min(1, (v - V_MIN) / (V_MAX - V_MIN))); return Math.pow(q, 2 / 3); };

  // balls: [[x, y] | null, ...] (index 0 = white); shot: { dx, dy (unit vector), p 0..1, sx, sy -1..1 } (sx right, sy follow)
  function create(balls, shot) {
    const n = balls.length;
    const S = {
      n, t: 0, moving: true, on: balls.map((b) => !!b),
      x: balls.map((b) => (b ? b[0] : 0)), y: balls.map((b) => (b ? b[1] : 0)),
      vx: new Array(n).fill(0), vy: new Array(n).fill(0), rx: new Array(n).fill(0), ry: new Array(n).fill(0), s: new Array(n).fill(0),
      ev: [] // what happened since the reader emptied it: { k: "hit", a, b, v } | { k: "rail", a, v } | { k: "pot", a, p, v }
    };
    if (shot && S.on[0]) {
      const v = speedOf(shot.p);
      S.vx[0] = shot.dx * v; S.vy[0] = shot.dy * v;
      S.rx[0] = S.vx[0] * 1.25 * (shot.sy || 0); S.ry[0] = S.vy[0] * 1.25 * (shot.sy || 0);
      S.s[0] = -1.25 * (shot.sx || 0) * v;
    }
    return S;
  }

  const still = (S, i) => S.vx[i] === 0 && S.vy[i] === 0 && S.rx[i] === 0 && S.ry[i] === 0;

  // friction of the cloth for one step
  function cloth(S, i, dt) {
    const ux = S.vx[i] - S.rx[i], uy = S.vy[i] - S.ry[i], u = Math.sqrt(ux * ux + uy * uy);
    const slide = MU_SLIDE * G * dt;
    if (u > 3.5 * slide) {
      const kx = ux / u * slide, ky = uy / u * slide;
      S.vx[i] -= kx; S.vy[i] -= ky;
      S.rx[i] += 2.5 * kx; S.ry[i] += 2.5 * ky;
    } else {
      let vx = S.vx[i] - ux * (2 / 7), vy = S.vy[i] - uy * (2 / 7);
      const v = Math.sqrt(vx * vx + vy * vy), d = MU_ROLL * G * dt;
      if (v <= d * 1.5) { vx = 0; vy = 0; } else { vx -= vx / v * d; vy -= vy / v * d; }
      S.vx[i] = S.rx[i] = vx; S.vy[i] = S.ry[i] = vy;
    }
    const s = S.s[i], ds = SPIN_DECAY * dt;
    S.s[i] = s > ds ? s - ds : s < -ds ? s + ds : 0;
  }

  // when does ball i, moving with (vx, vy), touch a circle of radius rr around (px, py)? Infinity if not within `max`
  function touch(dx, dy, wx, wy, rr, max) { // d = other - me, w = other's speed - mine
    const b = dx * wx + dy * wy;
    if (b >= 0) return Infinity;
    const c = dx * dx + dy * dy - rr * rr;
    if (c <= 0) return 0;
    const a = wx * wx + wy * wy, q = b * b - a * c;
    if (q < 0) return Infinity;
    const t = (-b - Math.sqrt(q)) / a;
    return t <= max ? t : Infinity;
  }

  function bounce(S, i, nx, ny) {
    const vn = S.vx[i] * nx + S.vy[i] * ny;
    if (vn >= 0) return;
    const tx = -ny, ty = nx, hit = -vn, J = (1 + (hit < 0.05 ? 0 : E_RAIL)) * hit;
    const slip = (S.vx[i] * tx + S.vy[i] * ty - S.s[i]) * (2 / 7), max = MU_RAIL * J;
    const k = slip > max ? max : slip < -max ? -max : slip;
    S.vx[i] += J * nx - k * tx; S.vy[i] += J * ny - k * ty;
    S.s[i] += 2.5 * k;
    // the cushion sits above the middle of the ball and turns most of its roll around
    const rn = S.rx[i] * nx + S.ry[i] * ny, want = rn < 0 ? -0.4 * rn : 0.6 * rn;
    S.rx[i] += (want - rn) * nx; S.ry[i] += (want - rn) * ny;
    if (hit > 0.03) S.ev.push({ k: "rail", a: i, v: hit });
  }

  function collide(S, i, j) {
    const dx = S.x[j] - S.x[i], dy = S.y[j] - S.y[i], d = Math.sqrt(dx * dx + dy * dy) || 1, nx = dx / d, ny = dy / d;
    const rel = (S.vx[i] - S.vx[j]) * nx + (S.vy[i] - S.vy[j]) * ny;
    if (rel <= 0) return;
    const J = rel * (1 + (rel < 0.02 ? 0 : E_BALL)) / 2;
    S.vx[i] -= J * nx; S.vy[i] -= J * ny;
    S.vx[j] += J * nx; S.vy[j] += J * ny;
    S.ev.push({ k: "hit", a: i, b: j, v: rel });
  }

  // one step of DT; between two contacts the balls run straight, every contact is found at its exact time
  function step(S) {
    if (!S.moving) return false;
    const { x, y, vx, vy, on, n } = S, live = [], run = [];
    for (let i = 0; i < n; i++) if (on[i]) { live.push(i); if (!still(S, i)) cloth(S, i, DT); }
    let rest = DT;
    for (let guard = 0; rest > 0; guard++) {
      run.length = 0;
      for (const i of live) if (vx[i] !== 0 || vy[i] !== 0) run.push(i);
      if (!run.length) break;
      let best = rest, kind = 0, bi = 0, bj = 0, bn = null;
      if (guard < 300) {
        for (const i of run) {
          const xi = x[i], yi = y[i], vxi = vx[i], vyi = vy[i];
          for (const j of live) {
            if (j === i || (j < i && (vx[j] !== 0 || vy[j] !== 0))) continue; // a pair of two moving balls once
            const dx = x[j] - xi, dy = y[j] - yi, wx = vx[j] - vxi, wy = vy[j] - vyi;
            if (dx * wx + dy * wy >= 0) continue;
            const t = touch(dx, dy, wx, wy, 2 * R, best);
            if (t < best || (t === 0 && kind === 0)) { best = t; kind = 1; bi = i; bj = j; }
          }
          const reach = R + 0.001 + (Math.abs(vxi) + Math.abs(vyi)) * best;
          if (xi > reach && xi < W - reach && yi > reach && yi < H - reach) continue;
          for (const g of SEGS) {
            const vn = vxi * g.nx + vyi * g.ny;
            if (vn >= 0) continue;
            const ox = xi - g.ax, oy = yi - g.ay, dist = ox * g.nx + oy * g.ny;
            if (dist < -0.002) continue; // behind it
            const t = dist <= R ? 0 : (dist - R) / -vn;
            if (t > best || (t === best && kind)) continue;
            const along = (ox + vxi * t) * g.ux + (oy + vyi * t) * g.uy;
            if (along < 0 || along > g.len) continue;
            best = t; kind = 2; bi = i; bn = g;
          }
          for (const q of POINTS) {
            const t = touch(q[0] - xi, q[1] - yi, -vxi, -vyi, R, best);
            if (t < best || (t === 0 && kind === 0)) { best = t; kind = 3; bi = i; bn = q; }
          }
        }
      }
      for (const i of run) { x[i] += vx[i] * best; y[i] += vy[i] * best; }
      rest -= best;
      if (kind === 0) break;
      if (kind === 1) collide(S, bi, bj);
      else if (kind === 2) bounce(S, bi, bn.nx, bn.ny);
      else {
        const ox = x[bi] - bn[0], oy = y[bi] - bn[1], d = Math.sqrt(ox * ox + oy * oy) || 1;
        bounce(S, bi, ox / d, oy / d);
      }
    }
    // balls that got squeezed into each other (many contacts at once) are eased apart
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      const i = live[a], j = live[b], dx = x[j] - x[i], dy = y[j] - y[i], q = dx * dx + dy * dy;
      if (q >= 4 * R * R - 1e-9) continue;
      const d = Math.sqrt(q) || 1e-6, push = (2 * R - d) / 2 + 1e-7;
      x[i] -= dx / d * push; y[i] -= dy / d * push; x[j] += dx / d * push; y[j] += dy / d * push;
    }
    // pockets
    let moving = false;
    for (const i of live) {
      if (x[i] < 0.09 || x[i] > W - 0.09 || y[i] < 0.02 || y[i] > H - 0.02) {
        let hole = -1;
        for (let k = 0; k < POCKETS.length; k++) { const q = POCKETS[k], dx = x[i] - q.x, dy = y[i] - q.y; if (dx * dx + dy * dy < q.r * q.r) hole = k; }
        if (hole < 0 && (x[i] < -0.02 || x[i] > W + 0.02 || y[i] < -0.02 || y[i] > H + 0.02)) { // never leave a ball outside
          let far = Infinity;
          for (let k = 0; k < POCKETS.length; k++) { const q = POCKETS[k], dx = x[i] - q.x, dy = y[i] - q.y, d = dx * dx + dy * dy; if (d < far) { far = d; hole = k; } }
        }
        if (hole >= 0) {
          S.ev.push({ k: "pot", a: i, p: hole, v: Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) });
          on[i] = false; vx[i] = vy[i] = S.rx[i] = S.ry[i] = S.s[i] = 0;
          continue;
        }
      }
      if (!still(S, i)) moving = true;
    }
    S.t += DT;
    if (S.t >= MAX_T) moving = false;
    if (!moving) for (let i = 0; i < n; i++) { vx[i] = vy[i] = S.rx[i] = S.ry[i] = S.s[i] = 0; }
    S.moving = moving;
    return moving;
  }

  // positions are kept with five decimals (a hundredth of a millimetre): small messages, and everybody starts from the same numbers
  const round5 = (v) => Math.round(v * 1e5) / 1e5;
  const positions = (S) => S.on.map((o, i) => (o ? [round5(S.x[i]), round5(S.y[i])] : null));

  // the whole shot at once: { balls, first (ball the white touches first, 0 = none), rail (a cushion after that), pots: [{ n, p }], ms }
  // firstOnly stops at the first contact (the computer looks for a ball it can reach at all)
  function run(balls, shot, firstOnly) {
    const S = create(balls, shot), out = { first: 0, rail: false, rails: 0, pots: [] };
    while (S.moving) {
      step(S);
      for (const e of S.ev) {
        if (e.k === "hit") { if (!out.first && (e.a === 0 || e.b === 0)) out.first = e.a || e.b; }
        else if (e.k === "rail") { if (out.first) { out.rail = true; if (e.a) out.rails++; } }
        else out.pots.push({ n: e.a, p: e.p });
      }
      S.ev.length = 0;
      if (firstOnly && (out.first || !S.on[0])) break;
    }
    out.balls = positions(S);
    out.ms = Math.round(S.t * 1000);
    return out;
  }

  // may the white lie here? `kitchen`: only behind the head string (break)
  const HEAD = W / 4, FOOT = W * 3 / 4;
  function free(balls, x, y, kitchen, skip) {
    if (!(x >= R + 0.001 && x <= (kitchen ? HEAD : W - R - 0.001) && y >= R + 0.001 && y <= H - R - 0.001)) return false;
    for (let i = 0; i < balls.length; i++) {
      if (i === (skip || 0) || !balls[i]) continue;
      const dx = balls[i][0] - x, dy = balls[i][1] - y;
      if (dx * dx + dy * dy < 4 * R * R + 1e-6) return false;
    }
    return true;
  }
  // the free place nearest to (x, y), searched in rings
  function nearest(balls, x, y, kitchen, skip) {
    if (free(balls, x, y, kitchen, skip)) return [round5(x), round5(y)];
    for (let r = 1; r < 80; r++) for (let k = 0; k < 4 * r; k++) {
      const side = Math.floor(k / r), o = k % r, q = [[r - o, o], [-o, r - o], [o - r, -o], [o, o - r]][side]; // a diamond around the point
      const px = x + q[0] * R / 2, py = y + q[1] * R / 2;
      if (free(balls, px, py, kitchen, skip)) return [round5(px), round5(py)];
    }
    return [round5(x), round5(y)];
  }

  // where a straight stroke goes: { x, y } is the white at its first contact, hit the ball it meets (0 = a cushion or nothing),
  // (ox, oy) the way that ball leaves, (cx, cy) the way the white leaves (hit without spin), cut = how full the ball is hit (1 = full)
  function aim(balls, x, y, dx, dy) {
    let best = Infinity, hit = 0;
    for (let i = 1; i < balls.length; i++) if (balls[i]) {
      const t = touch(balls[i][0] - x, balls[i][1] - y, -dx, -dy, 2 * R, Infinity);
      if (t < best) { best = t; hit = i; }
    }
    const wall = Math.min(dx > 0 ? (W - R - x) / dx : dx < 0 ? (R - x) / dx : Infinity, dy > 0 ? (H - R - y) / dy : dy < 0 ? (R - y) / dy : Infinity);
    if (!hit || wall < best) return { x: x + dx * Math.max(0, wall), y: y + dy * Math.max(0, wall), hit: 0 };
    const gx = x + dx * best, gy = y + dy * best, ox = (balls[hit][0] - gx) / (2 * R), oy = (balls[hit][1] - gy) / (2 * R), cut = dx * ox + dy * oy;
    let cx = dx - cut * ox, cy = dy - cut * oy;
    const c = Math.sqrt(cx * cx + cy * cy);
    if (c > 1e-6) { cx /= c; cy /= c; } else cx = cy = 0;
    return { x: gx, y: gy, hit, ox, oy, cx, cy, cut };
  }

  return { W, H, R, DT, HEAD, FOOT, SEGS, POINTS, POCKETS, CORNER, SIDE, speedOf, powerOf, create, step, run, positions, free, nearest, aim, round5 };
});
