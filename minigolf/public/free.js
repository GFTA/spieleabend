// Minigolf: free holes. Not laid from blocks like the others (course.js), but drawn: places of any shape and height, beams along their edges, wedges
// and machines, all in ONE landscape. Every hole is designed from its stroke: tee, bank and cup first, the walls around them last.
// Only + - * / and Math.sqrt (floor, min, max), like course.js: server and browsers must build the same hole. No DOM.
//
// What a hole is made of: see site.js, where all of them are written down.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"), require("./site.js"), require("./bay.js"), require("./wood.js"), require("./temple.js"));
  else root.MinigolfFree = factory(root.MinigolfCourse, root.MinigolfSite, root.MinigolfBay, root.MinigolfWood, root.MinigolfTemple);
})(typeof self !== "undefined" ? self : this, function (C, SITE, BAY, WOOD, TEMPLE) {
  "use strict";
  const { R, sinT, cosT } = C, LOG = 0.15, HIGH = 0.3;

  // ---------- small geometry ----------
  const inside = (o, x, z) => { let on = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const a = o[i], b = o[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
  // three points in a row: more than 0 when (cx, cz) lies to the right of the line a → b (z points towards the viewer)
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const len = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1]; return Math.sqrt(x * x + z * z); };

  // the i-th hole of the site, everything moved to its place
  // The top of a wedge is a floor of its own: a ball that hops over the cushion lies on it and can be played down again, instead of being trapped behind it
  const TOP = 0.25, BLOCK = 0.4; // how high a wedge and a block of stone are
  const SITES = { [SITE.id]: SITE, [BAY.id]: BAY, [WOOD.id]: WOOD, [TEMPLE.id]: TEMPLE }; // the drawn worlds

  // One floor: { id, out: outline } with a height: y (flat) · ramp [from, to, y0, y1] (smooth at both ends) · curve [from, to, y0, h] (curls up like a quarter pipe) ·
  // arc { c, r, w, from, sweep, y: [y0, y1], side, tilt } a bend, at most half a turn, clockwise if sweep > 0; side: how high both edges curl up, tilt: the outer edge
  // is higher (or lower: < 0) by that. mounds: [[x, z, radius, height (< 0: a bowl)]] on top of any of them
  function floor(f, at, t) {
    const o = { id: f.id, over: !!f.over, wood: f.wood || 0, old: !!f.old, roof: !!f.roof, look: f.look || "", grid: (f.grid || 0) + t, y: f.y, open: f.open || [], steep: !!f.curve, blink: f.blink || null, flow: null, sway: f.sway ? { dx: sinT(f.sway[0] + t), dz: -cosT(f.sway[0] + t), a: f.sway[1], f: f.sway[2] } : null, mounds: (f.mounds || []).map((m) => at(m)) }; let base;
    if (f.arc) {
      const A = f.arc, c = at(A.c), a0 = A.from + t, n = Math.max(6, Math.floor((A.sweep < 0 ? -A.sweep : A.sweep) * 36)), q = A.sweep < 0 ? -1 : 1, h = A.w / 2, out = [], ray = (a, r) => [c[0] + sinT(a) * r, c[1] - cosT(a) * r];
      for (let k = 0; k <= n; k++) out.push(ray(a0 + A.sweep * k / n, A.r + h)); for (let k = n; k >= 0; k--) out.push(ray(a0 + A.sweep * k / n, A.r - h));
      const sx = sinT(a0), sz = -cosT(a0), end = 1 - cosT(A.sweep), [y0, y1] = A.y, S = A.side || 0, K = A.tilt || 0; o.out = out; o.arc = { c, r: A.r, w: A.w, a0, sweep: A.sweep, n };
      base = (x, z) => {
        const dx = x - c[0], dz = z - c[1], r = Math.sqrt(dx * dx + dz * dz) || 1, ux = dx / r, uz = dz / r, co = ux * sx + uz * sz, si = (ux * -sz + uz * sx) * q; // how far around: from the cosine, no angle needed
        let w = (1 - co) / end; if (si < 0) w = co > 0 ? 0 : 1; w = w < 0 ? 0 : w > 1 ? 1 : w; const dw = w > 0 && w < 1 ? si / r / end : 0, g = w * w * (3 - 2 * w), m = 4 * w * (1 - w), E = m * (2 - m), dE = (2 - 2 * m) * 4 * (1 - 2 * w) * dw;
        const e = (r - A.r) / h, p = K < 0 ? -K * (1 - e) / 2 : K * (1 + e) / 2, side = S * e * e * e * e + p, ds = (S * 4 * e * e * e + K / 2) / h * E, dt = ((y1 - y0) * 6 * w * (1 - w) * dw + side * dE) * q; // along the way, clockwise
        return [y0 + (y1 - y0) * g + side * E, ux * ds - uz * dt, uz * ds + ux * dt];
      };
      o.lo = Math.min(y0, y1); o.hi = Math.max(y0, y1) + S + (K < 0 ? -K : K);
    } else {
      const out = o.out = f.out.map(at);
      if (f.ramp || f.curve) {
        const [p, q0, y0, y1] = f.ramp || f.curve, a = at(p), b = at(q0), h = f.ramp ? y1 - y0 : y1, dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz; o.ramp = [a, b, y0, y0 + h];
        base = f.ramp ? (x, z) => { const w = ((x - a[0]) * dx + (z - a[1]) * dz) / q; if (w <= 0) return [y0, 0, 0]; if (w >= 1) return [y0 + h, 0, 0]; const k = 6 * w * (1 - w) * h / q; return [y0 + h * w * w * (3 - 2 * w), k * dx, k * dz]; }
          : (x, z) => { let w = ((x - a[0]) * dx + (z - a[1]) * dz) / q; if (w <= 0) return [y0, 0, 0]; if (w > 1.05) w = 1.05; const k = 2 * w * h / q; return [y0 + h * w * w, k * dx, k * dz]; };
        o.lo = Math.min(y0, y0 + h); o.hi = Math.max(y0, y0 + h);
      } else { base = () => [f.y, 0, 0]; o.lo = o.hi = f.y; }
      if (f.side) { // a half pipe: both edges curl up, at its ends it is flat again
        const d = (f.dir || 0) + t, vx = sinT(d), vz = -cosT(d), p = [(out[0][0] + out[3][0]) / 2, (out[0][1] + out[3][1]) / 2], l = (out[1][0] - out[0][0]) * vx + (out[1][1] - out[0][1]) * vz, h = len(out[0], out[3]) / 2, S = f.side, low = base;
        base = (x, z) => { const b = low(x, z), dx = x - p[0], dz = z - p[1]; let w = (dx * vx + dz * vz) / l; const e = (dx * -vz + dz * vx) / h, k = w <= 0 || w >= 1 ? 0 : 1; w = w < 0 ? 0 : w > 1 ? 1 : w; const n = 6 * w * (1 - w), m = n > 1 ? 1 : n, E = m * (2 - m), dE = n > 1 ? 0 : (2 - 2 * m) * 6 * (1 - 2 * w) / l * k, q = e * e, a = S * q * E, da = 2 * S * e * E / h, dl = S * q * dE; return [b[0] + a, b[1] + da * -vz + dl * vx, b[2] + da * vx + dl * vz]; };
        o.hi += S; o.bent = true;
      }
      void out;
    }
    const M = o.mounds; for (const m of M) { if (m[3] < 0) o.lo += m[3]; else o.hi += m[3]; }
    o.height = M.length ? (x, z) => { const b = base(x, z); for (const [mx, mz, r, h] of M) { const dx = x - mx, dz = z - mz, q = 1 - (dx * dx + dz * dz) / (r * r); if (q > 0) { b[0] += h * q * q; b[1] -= 4 * h * q * dx / (r * r); b[2] -= 4 * h * q * dz / (r * r); } } return b; } : base;
    if (f.flow) { // the floor runs: { at speed, along the ramp or bend }
      const V = f.flow; if (o.arc) { const A = o.arc, q = A.sweep < 0 ? -1 : 1; o.flow = (x, z) => { const dx = x - A.c[0], dz = z - A.c[1], r = Math.sqrt(dx * dx + dz * dz) || 1; return [-dz / r * V * q, dx / r * V * q]; }; }
      else { const d = (f.dir || 0) + (f.cross || 0) + t, u = [sinT(d) * V, -cosT(d) * V]; o.flow = () => u; }
    }
    const O = o.out; o.has = (x, z) => inside(O, x, z); return o;
  }

  // Beams along every edge behind which there is nothing or a lower floor. Not where another floor goes on at the same height, not at edges a floor calls open
  // (open: [number of the edge, …]) and not in gaps ([x, z, width]). An edge without a beam still holds from below.
  function fences(H) {
    const walls = [], faces = [], STEP = 0.1;
    for (const f of H.floors) if (!f.roof && !f.wood) {
      let o = f.out, area = 0; o.forEach((a, i) => { const b = o[(i + 1) % o.length]; area += a[0] * b[1] - b[0] * a[1]; }); const flip = area < 0; if (flip) o = o.slice().reverse(); const n = o.length, runs = [];
      for (let i = 0; i < n; i++) {
        const a = o[i], b = o[(i + 1) % n], l = len(a, b), m = Math.max(1, Math.floor(l / STEP + 0.5)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, edge = flip ? (2 * n - 2 - i) % n : i, list = [];
        for (let k = 0; k < m; k++) {
          const u = (k + 0.5) / m * l, x = a[0] + dx * u, z = a[1] + dz * u, y = f.height(x - dz * -0.01, z - dx * 0.01)[0], px = x + dz * 0.06, pz = z - dx * 0.06; let kind = "wall";
          if (f.open.includes(edge) || H.gaps.some((g) => { const e = [g[0] - x, g[1] - z]; return Math.sqrt(e[0] * e[0] + e[1] * e[1]) < g[2] / 2; })) kind = "open";
          for (const g of H.floors) if (g !== f && !g.roof && !g.wood && g.has(px, pz)) { const d = g.height(px, pz)[0] - y; if ((g.over || f.over) && (d > 0.6 || d < -0.6)) continue; if (d > -0.08) { kind = d < 0.08 ? "join" : "under"; break; } }
          const last = list[list.length - 1]; if (last && last.kind === kind) last.to = (k + 1) / m; else list.push({ kind, from: k / m, to: (k + 1) / m, i });
        }
        for (const q of list) runs.push({ kind: q.kind, a: [a[0] + (b[0] - a[0]) * q.from, a[1] + (b[1] - a[1]) * q.from], b: [a[0] + (b[0] - a[0]) * q.to, a[1] + (b[1] - a[1]) * q.to] });
      }
      // neighbouring pieces of the same kind become one line
      const lines = []; for (const q of runs) { const l = lines[lines.length - 1]; if (l && l.kind === q.kind) l.pts.push(q.b); else lines.push({ kind: q.kind, pts: [q.a, q.b] }); }
      if (lines.length > 1 && lines[0].kind === lines[lines.length - 1].kind) { const e = lines.pop(); lines[0].pts = e.pts.concat(lines[0].pts.slice(1)); }
      for (const l of lines) { const whole = lines.length === 1; let w = 0; for (let i = 0; i + 1 < l.pts.length; i++) w += len(l.pts[i], l.pts[i + 1]); if (l.kind === "wall" && w > 0.2) walls.push({ on: f.id, kind: "log", closed: whole, pts: whole ? l.pts.slice(0, -1) : l.pts }); if (l.kind === "open") faces.push({ on: f.id, pts: l.pts }); }
    }
    return { walls, faces };
  }

  // A little ramp that throws the ball: { on, at: [middle of its foot], dir, w, l, h }, it curls up along dir and ends in the air
  function kick(q, k, H) {
    const f = H.floors.find((o) => o.id === q.on), dx = sinT(q.dir), dz = -cosT(q.dir), nx = -dz * q.w / 2, nz = dx * q.w / 2, a = q.at, b = [a[0] + dx * q.l, a[1] + dz * q.l], y = q.y === undefined ? f.y : q.y;
    return { id: "kick" + k, curve: [a, b, y, q.h], wood: q.w, look: "kick", out: [[a[0] - nx, a[1] - nz], [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz]] };
  }

  function lay(i, site) {
    const H = (site || SITE).holes[i], [px, pz, t] = H.place, c = cosT(t), s = sinT(t), at = (p) => [px + p[0] * c - p[1] * s, pz + p[0] * s + p[1] * c].concat(p.slice(2)), all = (l) => l.map(at);
    const O = {
      name: H.name, par: H.par, turn: t, tee: (() => { const q = at(H.tee); return [q[0], q[1], H.tee[2] + t]; })(), cup: at(H.cup),
      floors: H.floors.concat((H.kicks || []).map((q, k) => kick(q, k, H)), (H.wedges || []).map((w, k) => ({ id: "wedge" + k, y: H.floors.find((f) => f.id === w.on).y + TOP, out: [w.pts[0], w.pts[1], w.back], roof: 1 })), (H.blocks || []).map((w, k) => ({ id: "block" + k, y: H.floors.find((f) => f.id === w.on).y + BLOCK, out: w.pts, roof: 1, look: "block" }))).map((f) => floor(f, at, t)),
      blocks: (H.blocks || []).map((w) => ({ on: w.on, pts: all(w.pts) })), lava: (H.lava || []).map((d) => Object.assign({}, d, { at: at(d.at), turn: (d.turn || 0) + t })),
      walls: (H.walls || []).map((w) => ({ on: w.on, kind: w.kind || "log", closed: !!w.closed, pts: all(w.pts) })), faces: (H.faces || []).map((w) => ({ on: w.on, pts: all(w.pts) })),
      wedges: (H.wedges || []).map((w) => ({ on: w.on, pts: all(w.pts), back: at(w.back) })), ponds: (H.ponds || []).map(all), stones: (H.stones || []).map((q) => ({ on: q.on, at: at(q.at), r: q.r })),
      lifts: (H.lifts || []).map((q) => { const g = at(q.gate), h = at([q.hub[0], q.hub[2]]); return { on: q.on, gate: g, dir: [s, -c], half: q.half, hub: [h[0], q.hub[1], h[1]], rho: q.rho, n: q.n, w: q.w, open: q.open, top: q.top, bow: !!q.bow }; }),
      hints: all(H.hints || []), cut: H.cut ? { aim: at(H.cut.aim), near: H.cut.near } : null, gaps: (H.gaps || []).map(at), sea: !!H.sea, ways: (H.ways || []).map((w) => w.map(at)),
      sands: (H.sands || []).map((d) => Object.assign({}, d, { at: at(d.at), turn: (d.turn || 0) + t })), plates: (H.plates || []).map((d) => Object.assign({}, d, { at: at(d.at) })), geysers: (H.geysers || []).map((d) => Object.assign({}, d, { at: at(d.at), dir: d.dir + t })), floods: (H.floods || []).map((d) => Object.assign({}, d, { from: at(d.from), to: at(d.to) })), carts: (H.carts || []).map((d) => Object.assign({}, d, { gate: at(d.gate), dir: d.dir + t, out: d.out + t, pts: d.pts.map((p) => { const q = at([p[0], p[2]]); return [q[0], p[1], q[1]]; }) })),
      tides: (H.tides || []).map((d) => Object.assign({}, d, { from: at(d.from), to: at(d.to) })), whirls: (H.whirls || []).map((d) => Object.assign({}, d, { at: at(d.at) })),
      guns: (H.guns || []).map((d) => Object.assign({}, d, { at: at(d.at), land: at(d.land), dir: d.dir + t })), doors: (H.doors || []).map((d) => Object.assign({}, d, { at: at(d.at), dir: d.dir + t, to: at(d.to), out: d.out + t })), loops: (H.loops || []).map((d) => Object.assign({}, d, { at: at(d.at), dir: d.dir + t })), hops: (H.hops || []).map((d) => Object.assign({}, d, { at: at(d.at), dir: d.dir + t })),
      rafts: (H.rafts || []).map((d) => Object.assign({}, d, { gate: at(d.gate), dir: d.dir + t })),
      movers: (H.movers || []).map((m) => Object.assign({}, m, { at: at(m.at), dir: (m.dir || 0) + t })), belts: (H.belts || []).map((b) => Object.assign({}, b, { from: at(b.from), to: at(b.to) })), discs: (H.discs || []).map((d) => Object.assign({}, d, { at: at(d.at) })),
      drains: (H.drains || []).map((d) => Object.assign({}, d, { at: at(d.at), to: at(d.to), dir: d.dir + t })), pins: (H.pins || []).map((p) => ({ kick: p.kick || 0, on: p.on, r: p.r || 0.12, look: p.look || "", at: p.at.map(at) })), deco: (H.deco || []).map((d) => [d[0], ...at([d[1], d[2]]), (d[3] || 0) + t, ...d.slice(4)])
    };
    for (const f of O.floors) if (f.look === "kick") O.faces.push({ on: f.id, pts: [f.out[1], f.out[2], f.out[3], f.out[0]] }); // one gets onto it only from the front
    if (!H.walls) { const f = fences(O); O.walls = f.walls; O.faces = O.faces.concat(f.faces); }
    for (const w of H.rails || []) O.walls.push({ on: w.on, kind: w.kind || "board", closed: false, pts: w.pts.map(at) });
    return O;
  }

  function build(code, theme, plain) { // plain: only what the picture needs
    const SITE = SITES[theme], L = C.base(code, theme), i = +code.slice(1), H = SITE && SITE.holes[i] ? lay(i, SITE) : null, bad = (w) => { if (L.ok) { L.ok = false; L.why = w; } };
    if (!H) { bad("Unbekannte Bahn " + code); return L; }
    L.free = H; L.site = SITE; L.at = i; L.faces = [];
    const at = new Map(), of = {}, K = (x, z) => x * 4096 + z;
    for (const f of H.floors) { // the squares of the physics that this floor touches
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of f.out) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      for (let x = Math.floor((x0 + 1) / 2); x <= Math.floor((x1 + 1) / 2); x++) for (let z = Math.floor((z0 + 1) / 2); z <= Math.floor((z1 + 1) / 2); z++) {
        let on = f.out.some((p) => p[0] >= 2 * x - 1 && p[0] <= 2 * x + 1 && p[1] >= 2 * z - 1 && p[1] <= 2 * z + 1); for (let a = 0; a < 121 && !on; a++) on = f.has(2 * x - 1 + a % 11 * 0.2, 2 * z - 1 + Math.floor(a / 11) * 0.2);
        if (!on) continue;
        const c = { x, z, reg: f, over: f.over, lo: f.lo, hi: f.hi };
        L.cells.push(c); of[f.id] = of[f.id] || c; at.set(K(x, z), (at.get(K(x, z)) || []).concat(c).sort((a, b) => (b.over - a.over) || b.hi - a.hi || (b.reg.wood ? 1 : 0) - (a.reg.wood ? 1 : 0)));
      }
    }
    const floorOf = (id) => of[id].reg;
    L.cellAt = (x, z, y) => {
      const l = at.get(K(Math.floor((x + 1) / 2), Math.floor((z + 1) / 2))); if (!l) return undefined; let first;
      for (const c of l) if (c.reg.has(x, z)) { first = c; if (y == null || y >= c.reg.height(x, z)[0] - 0.25) return c; }
      return first || l[0];
    };
    // beams: their inner side is the line, so the middle lies half a beam to the left of it; cut into short pieces, because the physics looks at the middle of a wall
    const piece = (list, a, b, o) => { const n = Math.max(1, Math.floor(len(a, b) / 1.6) + 1); for (let k = 0; k < n; k++) list.push(Object.assign({ ax: a[0] + (b[0] - a[0]) * k / n, az: a[1] + (b[1] - a[1]) * k / n, bx: a[0] + (b[0] - a[0]) * (k + 1) / n, bz: a[1] + (b[1] - a[1]) * (k + 1) / n }, o)); };
    L.beams = []; L.stumps = [];
    for (const w of H.walls) {
      const t = w.kind === "board" || w.kind === "trunk" ? 0.03 : w.kind === "stone" ? 0.09 : LOG, n = w.pts.length, seg = w.closed ? n : n - 1, c = of[w.on], off = [];
      for (let k = 0; k < seg; k++) { const a = w.pts[k], b = w.pts[(k + 1) % n], l = len(a, b), nx = (b[1] - a[1]) / l * -t, nz = (b[0] - a[0]) / l * t; off.push([[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz]]); }
      off.forEach(([a, b], k) => { piece(L.walls, a, b, { w: t, c, wh: w.kind === "board" ? 0.13 : w.kind === "trunk" || w.kind === "hull" ? 0.9 : w.kind === "crate" ? 0.75 : w.kind === "stone" ? 0.5 : HIGH }); L.beams.push({ a, b, on: w.on, kind: w.kind }); });
      if (w.kind === "log") for (let k = 0; k < n; k++) { // a stump at every corner and at both ends
        const p = off[(k - 1 + seg) % seg], q = off[k % seg], turn = w.closed || (k > 0 && k < n - 1), bend = turn ? side(p[0], p[1], q[1]) / (len(p[0], p[1]) * len(q[0], q[1])) : 1, m = turn ? [(p[1][0] + q[0][0]) / 2, (p[1][1] + q[0][1]) / 2] : k ? off[seg - 1][1] : off[0][0];
        if (bend < 0.3 && bend > -0.3) continue; // a round edge: no stump at every little bend
        const r = 0.24, y = floorOf(w.on).height(w.pts[k][0], w.pts[k][1])[0]; if (L.stumps.some((o) => len([o.x, o.z], m) < 0.3 && Math.abs(o.y - y) < 0.2)) continue;
        L.stumps.push({ x: m[0], z: m[1], r, y, end: !turn }); L.posts.push({ x: m[0], z: m[1], r: turn ? r : LOG, top: y + HIGH + 0.06, c });
      }
    }
    for (const w of H.faces) for (let k = 0; k + 1 < w.pts.length; k++) piece(L.faces, w.pts[k], w.pts[k + 1], { c: of[w.on] });
    for (const w of H.wedges) { const [a, b] = w.pts, l = len(a, b), q = side(a, b, w.back) > 0 ? 1 : -1, nx = -(b[1] - a[1]) / l * 0.06 * q, nz = (b[0] - a[0]) / l * 0.06 * q; piece(L.walls, [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], { w: 0.06, c: of[w.on], wh: TOP - 0.065, spring: 0.92 }); }
    for (const w of H.blocks) { let p = w.pts, area = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; }); if (area < 0) p = p.slice().reverse(); // walls inside their outline, a ball bounces off it well
      const d = 0.05, n = p.length; p.forEach((a, i) => { const b = p[(i + 1) % n], l = len(a, b), nx = -(b[1] - a[1]) / l * d, nz = (b[0] - a[0]) / l * d, ex = (b[0] - a[0]) / l * d, ez = (b[1] - a[1]) / l * d; piece(L.walls, [a[0] + nx + ex, a[1] + nz + ez], [b[0] + nx - ex, b[1] + nz - ez], { w: d, c: of[w.on], wh: BLOCK - 0.05, spring: 0.85 }); }); }
    for (const q of H.stones) { const y = floorOf(q.on).height(q.at[0], q.at[1])[0]; L.posts.push({ x: q.at[0], z: q.at[1], r: q.r, top: y + 0.34, c: of[q.on] }); }
    for (const q of H.lifts) L.rails.push({ k: "lift", i: L.rails.length, on: q.on, gx: q.gate[0], gz: q.gate[1], gy: floorOf(q.on).height(q.gate[0], q.gate[1])[0], dx: q.dir[0], dz: q.dir[1], d: 0, half: q.half, hx: q.hub[0], hy: q.hub[1], hz: q.hub[2], rho: q.rho, n: q.n, w: q.w, open: q.open, top: q.top, bow: q.bow, ph: 0 });

    for (const q of H.lifts) for (const s of [-1, 1]) L.posts.push({ x: q.gate[0] - q.dir[1] * s * (q.half + 0.09), z: q.gate[1] + q.dir[0] * s * (q.half + 0.09), r: 0.07, top: floorOf(q.on).lo + 0.6, c: of[q.on] }); // the posts of the gate

    // things that move, carry or swallow
    const Y = (on, p) => floorOf(on).height(p[0], p[1])[0], heading = (d) => ({ vx: sinT(d), vz: -cosT(d), ux: cosT(d), uz: sinT(d) });
    for (const p of H.pins) for (const q of p.at) L.posts.push({ x: q[0], z: q[1], r: p.r, top: Y(p.on, q) + (p.kick ? 0.6 : 0.4), c: of[p.on], e: 0.6, kick: p.kick || undefined });
    for (const m of H.movers) {
      const y = Y(m.on, m.at), o = Object.assign({ k: m.k, x: m.at[0], z: m.at[1], y, ph: m.ph || 0, f: m.f, amp: m.amp || 0, c: of[m.on], it: { y } }, heading(m.dir)), wall = (u, v, hx, hz, top) => L.blocks.push({ x: o.x + o.ux * u + o.vx * v, z: o.z + o.uz * u + o.vz * v, ax: o.ux, az: o.uz, hx, hz, top: y + top, bot: y - 1, c: of[m.on] });
      if (m.k === "spin") { Object.assign(o, { len: m.len, reach: m.len + 0.25, rv: m.len + 0.25 }); L.posts.push({ x: o.x, z: o.z, r: 0.14, top: y + 0.5, c: of[m.on] }); }
      if (m.k === "slide") Object.assign(o, { hx: m.hx, hz: m.hz || 0.09, reach: m.amp + m.hx + 0.2, rv: 0.4 });
      if (m.k === "press") Object.assign(o, { hx: m.hx, hz: m.hz || 0.12, reach: m.hx + 0.1, rv: (m.hz || 0) + 0.4 });
      if (m.k === "log") Object.assign(o, { hx: m.hx, hz: 0.19, r: m.r || 0, reach: (m.r || m.hx) + 0.2, rv: m.amp + (m.r || 0) + 0.4, floor: floorOf(m.on) });
      if (m.plate) o.plate = m.plate; // rolls along dir, down a ramp, too
      if (m.k === "pend") Object.assign(o, { r: 0.26, reach: m.amp + 0.45, rv: 0.45 });
      if (m.k === "mill") { Object.assign(o, { v: -0.42, reach: 0.95, rv: 0.3 }); const w = m.w / 2, h = (w - 0.42) / 2; for (const s of [-1, 1]) wall(s * (0.42 + h), 0.35, h, 0.75, 3); }
      L.movers.push(o); m.y = y;
    }
    for (const b of H.belts) { const l = len(b.from, b.to), vx = (b.to[0] - b.from[0]) / l, vz = (b.to[1] - b.from[1]) / l, x = (b.from[0] + b.to[0]) / 2, z = (b.from[1] + b.to[1]) / 2; L.mats.push({ k: "belt", rect: true, x, z, y: Y(b.on, [x, z]), ux: -vz, uz: vx, vx, vz, hx: b.w / 2, hz: l / 2, bx: vx * b.v, bz: vz * b.v, it: {} }); }
    for (const d of H.discs) L.mats.push({ k: "disc", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, up: d.w * 6.283185307179586, it: {} });
    for (const d of H.sands) L.mats.push({ k: "sand", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: cosT(d.turn), uz: sinT(d.turn), vx: sinT(d.turn), vz: -cosT(d.turn), hx: d.r[0], hz: d.r[1], it: {} });
    for (const d of H.whirls) L.mats.push({ k: "whirl", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, up: d.pull, spin: d.spin, grip: d.grip, it: {} });
    for (const d of H.tides) { const l = len(d.from, d.to), vx = (d.to[0] - d.from[0]) / l, vz = (d.to[1] - d.from[1]) / l, x = (d.from[0] + d.to[0]) / 2, z = (d.from[1] + d.to[1]) / 2; L.mats.push({ k: "tide", rect: true, x, z, y: Y(d.on, [x, z]), ux: -vz, uz: vx, vx, vz, hx: d.w / 2, hz: l / 2, f: d.f, ph: d.ph || 0, run: d.run, it: {} }); }
    for (const d of H.guns) { // a cannon that swings to and fro: what rolls into it is fired after a short fuse, wherever it points by then
      const y = Y(d.on, d.at), q = { k: "gun", fair: "gun", i: L.rails.length, gx: d.at[0], gz: d.at[1], gy: y, d: 0, half: 0, out: 0, dir: d.dir, amp: d.amp, f: d.f, ph: d.ph || 0, vh: d.v[0], vy: d.v[1], to: [d.land[0], Y(d.out, d.land) + R, d.land[1]] };
      L.rails.push(q); L.mats.push({ k: "pit", x: d.at[0], z: d.at[1], y, ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, rail: q, it: {} });
    }
    for (const d of H.rafts) { const o = heading(d.dir), y = Y(d.on, [d.gate[0] - o.vx * 0.05, d.gate[1] - o.vz * 0.05]); L.rails.push({ k: "raft", fair: "raft", i: L.rails.length, gx: d.gate[0], gz: d.gate[1], gy: y, dx: o.vx, dz: o.vz, d: 0, half: d.half, way: d.way, size: d.size, f: d.f, ph: d.ph || 0, to: [d.gate[0] + o.vx * (d.way + d.size + 0.15), y + R, d.gate[1] + o.vz * (d.way + d.size + 0.15)] }); }
    for (const d of H.doors) { const o = heading(d.dir), e = heading(d.out), y = Y(d.on, d.at); L.rails.push({ k: "door", fair: "door", i: L.rails.length, gx: d.at[0], gz: d.at[1], gy: y, dx: o.vx, dz: o.vz, ox: e.vx, oz: e.vz, d: 0, half: d.half || 0.42, color: d.color, to: [d.to[0], Y(d.end, d.to) + R, d.to[1]] }); } // a pair of magic rings
    for (const d of H.loops) { // in on the left, out on the right
      const o = heading(d.dir), y = Y(d.on, d.at), rho = d.rho || 0.72, N = 60, pts = [], P0 = (u, v) => [d.at[0] + o.ux * u + o.vx * v, d.at[1] + o.uz * u + o.vz * v]; for (let i = 0; i <= N; i++) { const s = i / N, p = P0(-0.3 + 0.6 * s * s * (3 - 2 * s), rho * sinT(s)); pts.push([p[0], y + R + rho * (1 - cosT(s)), p[1]]); }
      const g = P0(-0.3, 0); L.rails.push({ k: "loop", free: true, fair: "loop", i: L.rails.length, gx: g[0], gz: g[1], gy: y, d: 0, out: 0, dx: o.vx, dz: o.vz, half: 0.44, pts, rho, cy: y + R + rho, len: 0, ds: 0 }); const q = L.rails[L.rails.length - 1]; let l = 0; for (let i = 1; i <= N; i++) { const a = pts[i - 1], b = pts[i]; l += Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2])); } q.len = l; q.ds = l / N;
      const w = d.w / 2; for (const [a, b, t] of [[[-w, -1], [-0.74, -1], 0.06], [[0.14, -1], [w, -1], 0.06], [[0.02, -1], [0, -0.1], 0.04]]) piece(L.walls, P0(...a), P0(...b), { w: t, c: of[d.on], wh: HIGH });
    }
    for (const d of H.hops) { const o = heading(d.dir); L.mats.push({ k: "hop", rect: true, x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: -o.vz, uz: o.vx, vx: o.vx, vz: o.vz, hx: d.w / 2, hz: 0.24, up: d.up, bx: o.vx, bz: o.vz, it: {} }); }
    for (const d of H.plates) L.mats.push({ k: "plate", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, it: {} });
    for (const d of H.geysers) { const o = heading(d.dir); L.mats.push({ k: "geyser", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, bx: o.vx * d.v[0], bz: o.vz * d.v[0], up: d.v[1], color: d.color || "", it: {} }); }
    for (const d of H.lava) L.mats.push({ k: "lava", x: d.at[0], z: d.at[1], y: Y(d.on, d.at), ux: cosT(d.turn), uz: sinT(d.turn), vx: sinT(d.turn), vz: -cosT(d.turn), hx: d.r[0], hz: d.r[1], it: {} });
    for (const d of H.floods) { const l = len(d.from, d.to), vx = (d.to[0] - d.from[0]) / l, vz = (d.to[1] - d.from[1]) / l, x = (d.from[0] + d.to[0]) / 2, z = (d.from[1] + d.to[1]) / 2; L.mats.push({ k: "flood", rect: true, x, z, y: Y(d.on, [x, z]), ux: -vz, uz: vx, vx, vz, hx: d.w / 2, hz: l / 2, f: d.f, ph: d.ph || 0, it: {} }); }
    for (const d of H.carts) { // it waits at the end of the lane, takes the ball along its track and tips it out at the other end
      const o = heading(d.dir), e = heading(d.out), y = Y(d.on, [d.gate[0] - o.vx * 0.05, d.gate[1] - o.vz * 0.05]), pts = [[d.gate[0] + o.vx * 0.45, y + 0.12, d.gate[1] + o.vz * 0.45]].concat(d.pts), at0 = [0]; { const raw = pts.splice(0); for (let i = 0; i + 1 < raw.length; i++) { const a = raw[i ? i - 1 : 0], b = raw[i], c = raw[i + 1], e = raw[i + 2 < raw.length ? i + 2 : i + 1]; for (let k = 0; k < 6; k++) { const t = k / 6; pts.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t * t * t))); } } pts.push(raw[raw.length - 1]); } /* a smooth line through the points */ for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; at0.push(at0[i - 1] + Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2]))); }
      const q = pts[pts.length - 1]; L.rails.push({ k: "cart", fair: "cart", i: L.rails.length, gx: d.gate[0], gz: d.gate[1], gy: y, dx: o.vx, dz: o.vz, ox: e.vx, oz: e.vz, d: 0, half: d.half || 0.7, pts, far: at0, v: d.v || 8, exit: d.exit || 3, to: [q[0] + e.vx * 0.6, Y(d.end, [q[0] + e.vx * 0.6, q[2] + e.vz * 0.6]) + R, q[2] + e.vz * 0.6] });
    }
    for (const d of H.drains) { // a hole in the floor; what falls in comes out of a pipe, the quicker it went in the quicker it comes
      const y = Y(d.on, d.at), y1 = Y(d.out, d.to), o = heading(d.dir), q = { k: "warp", pit: true, fair: "pit", i: L.rails.length, gx: d.at[0], gz: d.at[1], gy: y, d: 0, half: 0, out: 0, ox: o.vx, oz: o.vz, to: [d.to[0], y1 + R, d.to[1]], T: d.T || 0.7, v: d.v, more: d.more || 0, f: 0, ph: 0, lift: false };
      L.rails.push(q); L.mats.push({ k: "pit", x: d.at[0], z: d.at[1], y, ux: 1, uz: 0, vx: 0, vz: 1, hx: d.r, hz: d.r, rail: q, it: {}, color: d.color || "" });
    }

    const [tx, tz, look] = H.tee, tc = L.cellAt(tx, tz, 99), [cx, cz, on] = H.cup, cc = L.cells.find((c) => c.reg.id === on && c.x === Math.floor((cx + 1) / 2) && c.z === Math.floor((cz + 1) / 2));
    if (!tc || !cc) { bad("Abschlag oder Loch neben der Bahn"); return L; }
    L.tee = { x: tx, z: tz, d: look * 4, y: tc.reg.height(tx, tz)[0] };
    for (const c of L.cells) c.cup = c.reg.id === on; // the cup may lie on the border of two squares
    L.cup = { x: cx, z: cz, y: cc.reg.height(cx, cz)[0], c: cc };
    C.index(L, at, bad);
    let lo = 1e9, hi = -1e9; for (const f of H.floors) { lo = Math.min(lo, f.lo); hi = Math.max(hi, f.hi); } L.ground = SITE.ground;
    L.box = Object.assign({}, bounds(H), { y0: lo, y1: hi });
    L.timed = L.movers.length > 0 || L.mats.some((m) => m.k === "tide" || m.k === "flood") || L.rails.some((q) => q.k === "raft" || q.k === "lift") || H.floors.some((f) => f.blink); // a clock decides when the way is open
    if (!plain) field(L, H);
    return L;
  }
  function bounds(H) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of H.floors) for (const p of f.out) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { x0, x1, z0, z1 }; }

  // The way to the cup from everywhere: points on a net, neighbours joined where no wall stands between them (down any step, up none), then counted from the cup.
  // The computer and the camera ask it.
  function field(L, H) {
    const N = 0.34, nodes = [], at = new Map(), B = L.box, key = (i, j, f) => i + ":" + j + ":" + f;
    H.floors.forEach((f, q) => { for (let i = 0; B.x0 + i * N <= B.x1; i++) for (let j = 0; B.z0 + j * N <= B.z1; j++) { const x = B.x0 + i * N, z = B.z0 + j * N; if (f.has(x, z) && !(!f.roof && H.lava.some((d) => { const u = x - d.at[0], v = z - d.at[1], c = cosT(d.turn), s = sinT(d.turn), a = (u * c + v * s) / (d.r[0] + 0.12), b = (u * s - v * c) / (d.r[1] + 0.12); return a * a + b * b < 1; }))) { at.set(key(i, j, q), nodes.length); nodes.push({ x, z, y: f.height(x, z)[0], i, j, over: f.over, narrow: f.wood > 0 || f.steep, left: 1e9, next: -1, from: [] }); } } });
    const blocked = (a, b) => L.walls.some((w) => !(w.c.over && !a.over && !b.over) && Math.max(a.y, b.y) > w.c.reg.lo - 0.4 && Math.min(a.y, b.y) < w.c.reg.hi + 0.3 && cross([a.x, a.z], [b.x, b.z], [w.ax, w.az], [w.bx, w.bz])) || L.posts.some((p) => len([p.x, p.z], [b.x, b.z]) < p.r + R && b.y < p.top);
    nodes.forEach((a, n) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (di || dj) for (let q = 0; q < H.floors.length; q++) { const m = at.get(key(a.i + di, a.j + dj, q)); if (m === undefined) continue; const b = nodes[m]; if (b.y - a.y > 0.3 || a.y - b.y > 0.8 || blocked(a, b) || L.rails.some((r) => (r.pit || r.k === "gun") && Math.abs(a.y - r.gy) < 0.35 && len([a.x, a.z], [r.gx, r.gz]) < 0.45)) continue; /* nobody walks out of a drain again */ b.from.push([n, len([a.x, a.z], [b.x, b.z]) * (a.narrow || b.narrow ? 6 : 1) + Math.max(0, b.y - a.y) * 1.5 + (a.y - b.y > 0.4 ? 1 : 0)]); } });
    for (const q of L.rails) if (q.pit || q.k === "gun" || q.k === "raft" || q.k === "door" || q.k === "cart") { let down = null, m = 1; nodes.forEach((a) => { const d = len([a.x, a.z], [q.to[0], q.to[2]]) + Math.abs(a.y + R - q.to[1]) * 3; if (d < m) { m = d; down = a; } }); if (down) nodes.forEach((a, n) => { if (Math.abs(a.y - q.gy) < 0.35 && len([a.x, a.z], [q.gx, q.gz]) < 0.6) down.from.push([n, 2]); }); } // a drain is a step down
    for (const [p, r] of H.ways) { let to = null, m = 1; nodes.forEach((a) => { const d = len([a.x, a.z], r); if (d < m && !(a.over && r[2])) { m = d; to = a; } }); if (to) nodes.forEach((a, n) => { if (len([a.x, a.z], p) < 0.7) to.from.push([n, 2 + len(p, r)]); }); } // over water or a gap: a designed flight
    for (const q of L.rails) if (q.k === "lift") { const top = [q.hx + q.dx * 1.1, q.hz + q.dz * 1.1]; let up = null, m = 1; nodes.forEach((a) => { const d = len([a.x, a.z], top); if (d < m && a.y > q.gy + 0.5) { m = d; up = a; } }); if (up) nodes.forEach((a, n) => { if (Math.abs(a.y - q.gy) < 0.1 && len([a.x, a.z], [q.gx, q.gz]) < 0.6) up.from.push([n, 3]); }); } // the wheel is a step up
    const open = []; nodes.forEach((a, n) => { const d = len([a.x, a.z], [L.cup.x, L.cup.z]); if (d < 0.5 && Math.abs(a.y - L.cup.y) < 0.1) { a.left = d; open.push(n); } });
    while (open.length) { let k = 0; for (let q = 1; q < open.length; q++) if (nodes[open[q]].left < nodes[open[k]].left) k = q; const n = open.splice(k, 1)[0]; for (const [m, d] of nodes[n].from) if (nodes[n].left + d < nodes[m].left - 1e-9) { if (nodes[m].left > 1e8) open.push(m); nodes[m].left = nodes[n].left + d; nodes[m].next = n; } }
    const near = (x, z, y) => { let best = null, m = 1e9; for (const a of nodes) { const d = len([a.x, a.z], [x, z]) + Math.abs(a.y - (y - R)) * 2; if (d < m && a.left < 1e8) { m = d; best = a; } } return best; };
    L.left = (x, z, y) => { const a = near(x, z, y == null ? 0 : y); return a ? a.left + len([a.x, a.z], [x, z]) * 0.5 : 1e3; };
    L.lead = (x, z, y, far) => { let a = near(x, z, y), w = 0; if (!a) return [L.cup.x, L.cup.z]; while (a.next >= 0 && w < far) { const b = nodes[a.next]; w += len([a.x, a.z], [b.x, b.z]); a = b; } return w < far ? [L.cup.x, L.cup.z] : [a.x, a.z]; }; // the point so far along that way
    const way = [[L.tee.x, L.tee.z]]; for (let w = 2.5; w < 120; w += 2.5) { const q = L.lead(L.tee.x, L.tee.z, L.tee.y + R, w); way.push(q); if (q[0] === L.cup.x && q[1] === L.cup.z) break; }
    L.way = way; if (way[way.length - 1][0] !== L.cup.x || way[way.length - 1][1] !== L.cup.z) way.push([L.cup.x, L.cup.z]); // for the flight over a new hole
    L.length = L.left(L.tee.x, L.tee.z, L.tee.y + R); if (!(L.length < 900)) { L.ok = false; L.why = "kein Weg zum Loch"; }
  }

  C.free = build;
  return { SITE, SITES, lay, build, inside, side, len, LOG, HIGH, count: SITE.holes.length };
});
