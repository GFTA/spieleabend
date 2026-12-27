// Minigolf: long holes are walked, not outlined. trail(height) stands at the tee and looks ahead (-z), every call adds a piece of lane where it stands and goes on at its end:
//   go(length, { dy, w, w1, keep, side }) straight on (side: both edges curl up, a half pipe) · bend(turns, radius, { dy, side, tilt }) · turn(±0.25, { wedge }) a sharp corner with a
//   cushion · room(length, width) · gap(length, dy) nothing there · jump(forward, sideways, turn, height) goes on somewhere else · at(piece, forward 0..1, sideways) a spot on a
//   piece, dir(piece) its direction, id(piece). Used by wood.js and temple.js.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfTrail = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TAU = 6.283185307179586, sin = (a) => Math.sin(a * TAU), cos = (a) => Math.cos(a * TAU), W = 3.2, r3 = (v) => Math.round(v * 1000) / 1000;
  function trail(y0, s) { // s: { x, z, h, id } a second way that starts somewhere else, its pieces are called id0, id1 …
    s = s || {}; const name = s.id || "p"; let x = s.x || 0, z = s.z === undefined ? 2.2 : s.z, h = s.h || 0, y = y0 || 0, w = W; const floors = [], wedges = [], from = [];
    const p = (f, u, o) => { const q = o || { x, z, h }; return [r3(q.x + sin(q.h) * f + cos(q.h) * u), r3(q.z - cos(q.h) * f + sin(q.h) * u)]; };
    const add = (f, l) => { from.push({ x, z, h, y, l, f }); floors.push(Object.assign({ id: name + floors.length }, f)); };
    const more = (o) => { const q = {}; for (const k of ["over", "look", "flow", "blink", "sway", "mounds", "open", "side", "cross"]) if (o[k] !== undefined) q[k] = o[k]; return q; };
    const T = {
      floors, wedges, go(l, o) {
        o = o || {}; const a = (o.w || w) / 2, b = (o.w1 || o.w || w) / 2, out = [p(0, -a), p(l, -b), p(l, b), p(0, a)], q = Object.assign(more(o), { dir: h, out });
        if (q.mounds) q.mounds = q.mounds.map(([f, u, r, m]) => [...p(f * l, u), r, m]);
        if (o.dy) q.ramp = [p(0, 0), p(l, 0), r3(y), r3(y + o.dy)]; else q.y = r3(y); add(q, l); [x, z] = p(l, 0); y += o.dy || 0; if (o.keep) w = o.w; return T;
      },
      bend(t, r, o) {
        o = o || {}; const s = t < 0 ? -1 : 1, c = p(0, r * s), n = Math.max(1, Math.ceil(Math.abs(t) / 0.5 - 1e-9)); // at most half a turn each
        for (let i = 0; i < n; i++) { add(Object.assign(more(o), { arc: { c, r, w: o.w || w, from: h - 0.25 * s, sweep: t / n, y: [r3(y), r3(y + (o.dy || 0) / n)], side: o.side || 0, tilt: o.tilt || 0 } }), Math.abs(t / n) * TAU * r); h += t / n; [x, z] = [c[0] - cos(h) * r * s, c[1] - sin(h) * r * s]; y += (o.dy || 0) / n; } return T;
      },
      turn(t, o) {
        o = o || {}; const s = t < 0 ? -1 : 1, a = w / 2, k = o.wedge === undefined ? w * 0.56 : o.wedge; add(Object.assign(more(o), { y: r3(y), out: [p(0, -a), p(w, -a), p(w, a), p(0, a)] }), w); if (k) wedges.push({ on: floors[floors.length - 1].id, pts: [p(w - k, -a * s), p(w, (-a + k) * s)], back: p(w, -a * s) }); [x, z] = p(a, a * s); h += t; return T;
      },
      room(l, b, o) { o = o || {}; const a = w / 2, c = Math.min((b - w) / 2, l / 2.5), q = b / 2, m = more(o); if (m.mounds) m.mounds = m.mounds.map(([f, u, r, h]) => [...p(f * l, u), r, h]); add(Object.assign(m, { y: r3(y), out: [p(0, -a), p(c, -q), p(l - c, -q), p(l, -a), p(l, a), p(l - c, q), p(c, q), p(0, a)] }), l); [x, z] = p(l, 0); return T; },
      gap(l, dy) { [x, z] = p(l, 0); y += dy || 0; return T; },
      jump(f, u, t, ny) { [x, z] = p(f, u); h += t; if (ny !== undefined) y = ny; return T; },
      at(i, f, u) { const q = from[i < 0 ? from.length + i : i]; if (q.f.arc) { const A = q.f.arc, s = A.sweep < 0 ? -1 : 1, a = A.from + A.sweep * f, r = A.r - (u || 0) * s; return [r3(A.c[0] + sin(a) * r), r3(A.c[1] - cos(a) * r)]; } return p(q.l * f, u || 0, q); },
      dir(i) { return from[i < 0 ? from.length + i : i].h; }, id: (i) => floors[i < 0 ? floors.length + i : i].id
    };
    return T;
  }
  // the end of a hole: cup on the last piece
  const hole = (name, par, T, f, u, o) => Object.assign({ name, par, tee: [0, 0, 0], cup: [...T.at(-1, f, u), T.id(-1)], floors: T.floors, wedges: T.wedges }, o);
  const wall = (T, i, f, a, b) => ({ on: T.id(i), kind: "stone", pts: [T.at(i, f, a), T.at(i, f, b)] });
  // a block of stone that stands on a piece: a diamond (its point towards the player) or a bar, len across, thick along, turned by so many turns
  const block = (T, i, f, u, len, thick, turn) => { const c = T.at(i, f, u), a = T.dir(i) + (turn || 0), v = [sin(a), -cos(a)], w = [cos(a), sin(a)], l = len / 2, t = thick / 2; return { on: T.id(i), pts: [[-l, t], [l, t], [l, -t], [-l, -t]].map(([p, q]) => [r3(c[0] + w[0] * p + v[0] * q), r3(c[1] + w[1] * p + v[1] * q)]) }; };
  const diamond = (T, i, f, u, r) => block(T, i, f, u, r * 1.41421, r * 1.41421, 0.125);
  return { trail, hole, wall, block, diamond, sin, cos, r3, W };
});
