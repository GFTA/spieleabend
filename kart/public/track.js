// What a track is: a ribbon through space. Pure geometry, no DOM (browser and server).
//
// A track is walked, not outlined: a list of pieces (straight, bend, loop, jump, glide), each going on where the last one ended. Two straights have a
// free length, they are worked out so that the end meets the start. From that come samples about one unit apart: place, direction (t), right (r), up (u),
// half width of the road (hw), shoulder on both sides (sh), kind of edge, surface. Driving, computers, items and pictures all use these samples.
//
// Axes as in three.js (y up). Turns are in degrees, + = to the right. Along the track: s; across: d (+ = right); above it: h.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KartTrack = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const RAD = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, f) => a + (b - a) * f;
  const wrapTo = (v, n) => { v %= n; return v > n / 2 ? v - n : v < -n / 2 ? v + n : v; };
  const ease = (f) => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); };

  // ---------- the pieces ----------
  // options, valid from this piece on until changed: w (half width of the road), sh (shoulder), edge ("ww" walls, "oo" open, left and right), surf
  // ("road", "ice", "dirt", "wood", "metal"), deck (0 lies on the ground, 1 a bridge). Only for this piece: id (name for [id, offset]), y (height at its end), roll (tilt at
  // its end, 360 = once around), sticky (holds karts upside down; automatic in loops and on steep tilts), flat (no tilt of its own in a bend), tag (for the scenery)
  const S = (len, o) => Object.assign({ k: "s", len }, o);
  const C = (deg, rad, o) => Object.assign({ k: "c", deg, rad, len: Math.abs(deg) * RAD * rad }, o);
  const LOOP = (up, shift, o) => Object.assign({ k: "l", up, shift, adv: 6 }, o);                     // a full circle upwards, ends shifted sideways
  const JUMP = (len, o) => Object.assign({ k: "j", len, rise: 0.34, run: 16, dy: -2, fall: -0.24 }, o); // a ramp before it, no ground in it
  const GLIDE = (len, o) => Object.assign({ k: "j", glide: true, len, rise: 0.3, run: 16, dy: -20, fall: -0.12 }, o);

  const CANNON = (len, o) => Object.assign({ k: "j", gun: true, len, rise: 0, run: 6, dy: 0, fall: -0.1 }, o); // no ground, no flying: a barrel shoots the kart over it in a high arc

  const SURF = { road: 0, ice: 1, dirt: 2, wood: 3, metal: 4, sand: 5, snow: 6 };

  // a smooth line through keys [x, y, slope?] that never swings past them
  function curve(keys) {
    const k = keys.slice().sort((a, b) => a[0] - b[0]), n = k.length, m = [];
    const sl = (i) => (k[i + 1][1] - k[i][1]) / Math.max(1e-6, k[i + 1][0] - k[i][0]);
    for (let i = 0; i < n; i++) {
      if (k[i][2] !== undefined) { m.push(k[i][2]); continue; }
      const a = i ? sl(i - 1) : 0, b = i < n - 1 ? sl(i) : 0;
      m.push(!i || i === n - 1 || a * b <= 0 ? 0 : 2 * a * b / (a + b));
    }
    let at = 0;
    return (x) => {
      if (x <= k[0][0]) return k[0][1];
      if (x >= k[n - 1][0]) return k[n - 1][1];
      if (k[at][0] > x) at = 0;
      while (k[at + 1][0] < x) at++;
      const h = k[at + 1][0] - k[at][0], f = (x - k[at][0]) / h, f2 = f * f, f3 = f2 * f;
      return (2 * f3 - 3 * f2 + 1) * k[at][1] + (f3 - 2 * f2 + f) * h * m[at] + (3 * f2 - 2 * f3) * k[at + 1][1] + (f3 - f2) * h * m[at + 1];
    };
  }

  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // samples -> arrays that are quick to read
  function ribbon(list, closed) {
    const n = list.length, R = { n, closed, segs: closed ? n : n - 1 };
    for (const k of ["x", "y", "z", "tx", "ty", "tz", "rx", "ry", "rz", "ux", "uy", "uz", "s", "ds", "hw", "sh", "k", "roll", "line"]) R[k] = new Float64Array(n);
    for (const k of ["el", "er", "surf", "ground", "sticky", "glide", "gun", "deck", "loop", "brk"]) R[k] = new Uint8Array(n);
    R.tag = list.map((p) => p.tag || "");
    list.forEach((p, i) => { R.x[i] = p.x; R.y[i] = p.y; R.z[i] = p.z; });
    for (let i = 0; i < n; i++) {
      const a = closed ? (i + n - 1) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1), p = list[i];
      const t = p.t || norm([R.x[b] - R.x[a], R.y[b] - R.y[a], R.z[b] - R.z[a]]);
      let u = p.u || [0, 1, 0];
      const q = t[0] * u[0] + t[1] * u[1] + t[2] * u[2]; u = norm([u[0] - t[0] * q, u[1] - t[1] * q, u[2] - t[2] * q]);
      let r = cross(t, u);
      const c = Math.cos(p.roll || 0), w = Math.sin(p.roll || 0), r2 = [0, 1, 2].map((j) => r[j] * c - u[j] * w), u2 = [0, 1, 2].map((j) => u[j] * c + r[j] * w);
      [R.tx[i], R.ty[i], R.tz[i]] = t; [R.rx[i], R.ry[i], R.rz[i]] = r2; [R.ux[i], R.uy[i], R.uz[i]] = u2;
      R.hw[i] = p.hw; R.sh[i] = p.sh; R.el[i] = p.el ? 1 : 0; R.er[i] = p.er ? 1 : 0; R.surf[i] = SURF[p.surf] || 0; R.ground[i] = p.gap ? 0 : 1; R.glide[i] = p.glide ? 1 : 0; R.gun[i] = p.gun ? 1 : 0; R.brk[i] = p.brk || 0;
      R.sticky[i] = p.sticky || u2[1] < 0.8 ? 1 : 0; R.deck[i] = p.deck ? 1 : 0; R.loop[i] = p.loop ? 1 : 0; R.roll[i] = p.roll || 0; R.k[i] = p.k || 0;
    }
    let s = 0;
    for (let i = 0; i < n; i++) { const b = (i + 1) % n; R.s[i] = s; R.ds[i] = i === n - 1 && !closed ? 1 : Math.hypot(R.x[b] - R.x[i], R.y[b] - R.y[i], R.z[b] - R.z[i]); s += closed || i < n - 1 ? R.ds[i] : 0; }
    R.len = s;
    return R;
  }

  // ---------- from the pieces to the ribbon ----------
  function main(def) {
    const pieces = def.path.map((p) => Object.assign({}, p));
    // free lengths: where does it end without them, and how long must they be to get back?
    const free = pieces.filter((p) => p.len === "free");
    if (free.length !== 2) throw new Error(`${def.name}: exactly two straights must have a free length`);
    const walk = () => {
      let x = 0, z = 0, a = 0;
      for (const p of pieces) {
        p.a0 = a;
        if (p.k === "c") { const n = Math.ceil(p.len); for (let i = 0; i < n; i++) { a -= p.deg * RAD / n / 2; x += Math.sin(a) * p.len / n; z += Math.cos(a) * p.len / n; a -= p.deg * RAD / n / 2; } }
        else { const l = p.k === "l" ? p.adv : p.len === "free" ? 0 : p.len; x += Math.sin(a) * l; z += Math.cos(a) * l; if (p.k === "l") { x += -Math.cos(a) * p.shift; z += Math.sin(a) * p.shift; } }
      }
      return [x, z, a];
    };
    const [ex, ez, ea] = walk();
    if (def.built ? Math.abs(Math.sin(ea / 2)) > 1e-6 : Math.abs(Math.abs(ea) - 2 * Math.PI) > 1e-6) throw new Error(`${def.name}: the bends add up to ${Math.round(-ea / RAD)} degrees, not to 360`);
    const [p, q] = free, ax = Math.sin(p.a0), az = Math.cos(p.a0), bx = Math.sin(q.a0), bz = Math.cos(q.a0), det = ax * bz - bx * az;
    if (Math.abs(det) < 0.2) throw new Error(`${def.name}: the two free straights are nearly parallel`);
    p.len = (-ex * bz + bx * ez) / det; q.len = (-ax * ez + ex * az) / det;
    if (p.len < 8 || q.len < 8) throw new Error(`${def.name}: free lengths come out as ${p.len.toFixed(0)} and ${q.len.toFixed(0)}`);

    // flat samples (loops are put in afterwards), heights and tilt as keys along the way
    const flat = [], loops = [], ys = [[0, def.y || 0, 0]], rolls = [[0, 0]], ids = {};
    let st = { hw: def.w || 7, sh: def.sh === undefined ? 4 : def.sh, edge: def.edge || "ww", surf: def.surf || "road", deck: 0 }, s = 0, a = 0, yNow = def.y || 0, roll = 0;
    const rampEnd = [];
    for (const p of pieces) {
      const from = Object.assign({}, st);
      if (p.w !== undefined) st.hw = p.w; if (p.sh !== undefined) st.sh = p.sh; if (p.edge) st.edge = p.edge; if (p.surf) st.surf = p.surf; if (p.deck !== undefined) st.deck = p.deck;
      p.s0 = s; p.i0 = flat.length;
      if (p.id) ids[p.id] = p;
      const more = { surf: st.surf, deck: st.deck || p.k === "j" ? 1 : 0, el: st.edge[0] === "w", er: st.edge[1] === "w", tag: p.tag || "", sticky: p.sticky, brk: p.brk }; // brk: 1 or 2, in this act of the disaster the piece breaks away
      if (p.k === "l") { loops.push({ p, at: flat.length, a, hw: st.hw, more: Object.assign({}, more, { loop: true, sticky: true, deck: 1 }) }); p.s1 = s; continue; }
      const n = Math.max(2, Math.round(p.len)), step = p.len / n, da = p.k === "c" ? -p.deg * RAD / n : 0;
      if (p.k === "j") { // take-off: up the ramp; landing: a little downhill
        const y0 = yNow; while (ys.length > 1 && ys[ys.length - 1][0] > s - p.run - 1) ys.pop(); ys.push([s - p.run, y0, 0]); yNow = y0 + p.rise * p.run * 0.42; ys.push([s, yNow, p.rise]); rampEnd.push(s);
        yNow += p.dy; ys.push([s + p.len, yNow, p.fall]);
        if (p.y !== undefined || p.out !== 0) { yNow = p.y !== undefined ? p.y : yNow + p.fall * 6; ys.push([s + p.len + 14, yNow, 0]); }
      }
      for (let i = 0; i < n; i++) {
        const f = ease((i + 0.5) / Math.min(n, 24));
        flat.push(Object.assign({ a: a + da * (i + 0.5), ds: step, s: s + step * i, hw: mix(from.hw, st.hw, f), sh: mix(from.sh, st.sh, f), k: da / step, bank: !p.flat }, more, p.k === "j" ? { gap: true, glide: p.glide, gun: p.gun, el: false, er: false } : null));
      }
      a += da * n; s += p.len; p.s1 = s;
      if (p.k !== "j" && p.y !== undefined) { yNow = p.y; ys.push([s, yNow]); }
      if (p.roll !== undefined) { rolls.push([p.s0, roll]); roll = p.roll * RAD; rolls.push([s, roll]); }
    }
    ys.push([s, def.y || 0, 0]); rolls.push([s, Math.round(roll / 2 / Math.PI) * 2 * Math.PI]);
    const yOf = curve(ys), rollOf = curve(rolls), n = flat.length, W = 5;
    // the bends set in gently
    const sm = (key, w) => { const v = flat.map((q) => q[key]); return v.map((_, i) => { let t = 0, g = 0; for (let j = -w; j <= w; j++) { const e = w + 1 - Math.abs(j); t += v[(i + j + n) % n] * e; g += e; } return t / g; }); };
    { // direction: smooth the change of direction, not the direction (it jumps by 360 at the seam)
      const k = sm("k", W), bank = sm("k", 9); let h = 0, first = null;
      flat.forEach((q, i) => { h += k[i] * q.ds / 2; q.a = h; h += k[i] * q.ds / 2; q.k = -k[i]; q.roll = rollOf(q.s) + (q.bank ? clamp(-bank[i] * 7.5, -0.34, 0.34) : 0); if (first === null) first = q.a; });
    }
    const jump = new Map(loops.map((l) => [l.at, l]));
    let x = 0, z = 0;
    flat.forEach((q, i) => {
      const l = jump.get(i); if (l) { l.x = x; l.z = z; const c = -Math.cos(q.a), e = Math.sin(q.a); l.a = q.a; x += e * l.p.adv + c * l.p.shift; z += -c * l.p.adv + e * l.p.shift; }
      q.x = x; q.z = z; x += Math.sin(q.a) * q.ds; z += Math.cos(q.a) * q.ds;
    });
    flat.forEach((q, i) => { q.x -= x * i / n; q.z -= z * i / n; q.y = yOf(q.s); }); // what smoothing moved is spread over the whole way
    // put it together
    const out = [];
    flat.forEach((q, i) => {
      const l = jump.get(i);
      if (l) {
        const m = Math.round(2 * Math.PI * l.p.up), f = [Math.sin(l.a), Math.cos(l.a)], r = [-Math.cos(l.a), Math.sin(l.a)], y0 = q.y, x0 = l.x - x * i / n, z0 = l.z - z * i / n;
        l.p.j0 = out.length;
        for (let j = 0; j < m; j++) {
          const o = j / m, w = o * 2 * Math.PI, e = ease((o - 0.12) / 0.76), go = l.p.up * Math.sin(w) + l.p.adv * ease(o), hi = l.p.up * (1 - Math.cos(w));
          out.push(Object.assign({}, l.more, { x: x0 + f[0] * go + r[0] * l.p.shift * e, y: y0 + hi, z: z0 + f[1] * go + r[1] * l.p.shift * e, u: [-Math.sin(w) * f[0], Math.cos(w), -Math.sin(w) * f[1]], hw: l.hw, sh: 0, k: 0, el: !def.bare, er: !def.bare }));
        }
      }
      q.j = out.length; out.push(q);
    });
    const R = ribbon(out, true);
    R.ids = {};
    for (const [id, p] of Object.entries(ids)) { const a0 = p.k === "l" ? p.j0 : flat[p.i0].j, l = p.k === "l" ? Math.round(2 * Math.PI * p.up) : Math.max(2, Math.round(p.len)); R.ids[id] = { s: R.s[a0], len: R.s[Math.min(R.n - 1, a0 + l)] - R.s[a0] }; }
    R.free = [p.len, q.len];
    return R;
  }

  // the line a good driver takes: to the inside of the bends, wide before and after
  function raceLine(R) {
    const n = R.n, v = new Float64Array(n), g = (w) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let t = 0, e = 0; for (let j = -w; j <= w; j += 2) { const c = w + 1 - Math.abs(j), q = R.closed ? (i + j + n) % n : clamp(i + j, 0, n - 1); t += R.k[q] * c; e += c; } o[i] = t / e; } return o; };
    const near = g(16), far = g(46);
    for (let i = 0; i < n; i++) v[i] = (near[i] * 1.5 - far[i] * 0.6) * 160;
    for (let i = 0; i < n; i++) { let t = 0, e = 0; for (let j = -8; j <= 8; j++) { const q = R.closed ? (i + j + n) % n : clamp(i + j, 0, n - 1); t += v[q]; e++; } const m = R.hw[i] - 2; R.line[i] = m * Math.tanh(t / e / m); }
  }

  // ---------- a whole track ----------
  function build(def) {
    const T = { def, ribs: [main(def)], len: 0 }, M = T.ribs[0];
    if (def.bare) for (let i = 0; i < M.n; i++) if (!M.ground[i]) M.el[i] = M.er[i] = 1; // a road without any walls: only in the air something keeps one over the landing
    T.len = M.len;
    // (a built track has none of the places the scenery of its land asks for: then it is somewhere on a quiet straight, s0, s1 ...)
    const sOf = (at) => { if (typeof at === "number") return ((at % M.len) + M.len) % M.len; const p = M.ids[at[0]]; if (!p && def.built) { let h = 7; for (const c of String(at[0])) h = (h * 31 + c.charCodeAt(0)) % 997; const q = M.ids["s" + h % def.quiet]; return (q.s + clamp(q.len / 2 + ((at[1] || 0) % 13 - 6), 4, q.len - 4)) % M.len; } if (!p) throw new Error(`${def.name}: no piece "${at[0]}"`); const o = at[1] || 0; return (p.s + (o < 0 ? p.len + o : o) + M.len) % M.len; };
    T.sOf = sOf;
    // place on a ribbon: s, across, above
    T.idx = (R, s) => { if (R.closed) s = ((s % R.len) + R.len) % R.len; else s = clamp(s, 0, R.len - 1e-3); let a = 0, b = R.n - 1; while (a < b) { const c = (a + b + 1) >> 1; if (R.s[c] <= s) a = c; else b = c - 1; } return Math.min(a, R.segs - 1); };
    T.place = (r, s, d, h, o) => {
      const R = T.ribs[r]; if (R.closed) s = ((s % R.len) + R.len) % R.len; else s = clamp(s, 0, R.len - 1e-3);
      const i = T.idx(R, s), j = (i + 1) % R.n, f = clamp((s - R.s[i]) / R.ds[i], 0, 1); o = o || {}; o.i = i; o.f = f; axes(R, i, j, f, o);
      o.x = o.px + o.rx * d + o.ux * h; o.y = o.py + o.ry * d + o.uy * h; o.z = o.pz + o.rz * d + o.uz * h; return o;
    };
    function axes(R, i, j, f, o) {
      const g = 1 - f;
      o.px = R.x[i] * g + R.x[j] * f; o.py = R.y[i] * g + R.y[j] * f; o.pz = R.z[i] * g + R.z[j] * f;
      let x = R.ux[i] * g + R.ux[j] * f, y = R.uy[i] * g + R.uy[j] * f, z = R.uz[i] * g + R.uz[j] * f, l = 1 / Math.sqrt(x * x + y * y + z * z); o.ux = x * l; o.uy = y * l; o.uz = z * l;
      x = R.rx[i] * g + R.rx[j] * f; y = R.ry[i] * g + R.ry[j] * f; z = R.rz[i] * g + R.rz[j] * f; l = 1 / Math.sqrt(x * x + y * y + z * z); o.rx = x * l; o.ry = y * l; o.rz = z * l;
      o.tx = o.uy * o.rz - o.uz * o.ry; o.ty = o.uz * o.rx - o.ux * o.rz; o.tz = o.ux * o.ry - o.uy * o.rx; // forward = up x right
    }
    // where is this point, seen from ribbon r, starting to look at segment i? o: i, f, s, d, h, the axes; out: -1/1 beyond the ends of an open ribbon
    T.frame = (r, i, x, y, z, o) => {
      const R = T.ribs[r], n = R.n, last = R.segs - 1; let j, a, b, turn = 0, back = false; o.out = 0;
      for (;;) {
        j = i + 1 === n ? 0 : i + 1;
        a = (x - R.x[i]) * R.tx[i] + (y - R.y[i]) * R.ty[i] + (z - R.z[i]) * R.tz[i];
        if (a < 0 && turn < 60) { if (!R.closed && i === 0) { o.out = -1; break; } i = i === 0 ? n - 1 : i - 1; turn++; back = true; continue; }
        b = (x - R.x[j]) * R.tx[j] + (y - R.y[j]) * R.ty[j] + (z - R.z[j]) * R.tz[j];
        if (b > 0 && !back && turn < 60) { if (!R.closed && i === last) { o.out = 1; break; } i = j; turn++; continue; }
        break;
      }
      const f = a - b > 1e-9 ? clamp(a / (a - b), 0, 1) : 0;
      axes(R, i, j, f, o); o.r = r; o.i = i; o.f = f; o.s = R.s[i] + R.ds[i] * f;
      x -= o.px; y -= o.py; z -= o.pz; o.d = x * o.rx + y * o.ry + z * o.rz; o.h = x * o.ux + y * o.uy + z * o.uz; o.along = x * o.tx + y * o.ty + z * o.tz;
      const c = f < 0.5 ? i : j; o.c = c; o.hw = R.hw[i] + (R.hw[j] - R.hw[i]) * f; o.sh = R.sh[i] + (R.sh[j] - R.sh[i]) * f; o.ground = R.ground[i] && !o.out;
      return o;
    };

    // side ways: from a place on the main ribbon over some points back to it
    for (const w of def.ways || []) {
      const a = T.place(0, sOf(w.from), w.from[2] || 0, 0, {}), b = T.place(0, sOf(w.to), w.to[2] || 0, 0, {}), pts = [[a.x, a.y, a.z], ...(w.via || []), [b.x, b.y, b.z]], list = [];
      if (w.side) { const l = sOf(w.to) - sOf(w.from); for (const f of [0.3, 0.5, 0.72]) { const q = T.place(0, sOf(w.from) + l * f, w.side, f === 0.5 ? w.hump || 0 : 1, {}); pts.splice(pts.length - 1, 0, [q.x, q.y, q.z]); } }
      const pull = w.pull || (w.over ? 0.4 : 1), tan = pts.map((p, i) => { const l = i === 0 || i === pts.length - 1 ? 0 : 1; if (l) return [0, 1, 2].map((k) => (pts[i + 1][k] - pts[i - 1][k]) / 2); const q = i ? b : a, o = i ? pts[i - 1] : pts[1], len = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) * pull; return [q.tx * len, q.ty * len, q.tz * len]; });
      if (w.arc) { // beside the main road, further in (or out): arc = how far across at its widest
        const s0 = sOf(w.from), l = (sOf(w.to) - s0 + M.len) % M.len, n = Math.round(l * 0.85); for (let j = 0; j <= n; j++) { const f = j / n, e = ease(Math.min(f, 1 - f) / 0.34), q = T.place(0, s0 + l * f, mix(f < 0.5 ? w.from[2] || 0 : w.to[2] || 0, w.arc, e), (w.hump || 0) * Math.sin(Math.PI * f) ** 2, {}); list.push({ x: q.x, y: q.y, z: q.z, hw: w.w || 4, sh: w.sh || 0, el: (w.edge || "ww")[0] === "w", er: (w.edge || "ww")[1] === "w", surf: w.surf || "dirt", deck: w.deck, tag: w.tag || "" }); }
      } else for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i], q = pts[i + 1], m = tan[i], k = tan[i + 1], l = Math.max(4, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 1.06));
        for (let j = 0; j < l + (i === pts.length - 2 ? 1 : 0); j++) { const f = j / l, f2 = f * f, f3 = f2 * f, v = [0, 1, 2].map((c) => (2 * f3 - 3 * f2 + 1) * p[c] + (f3 - 2 * f2 + f) * m[c] + (3 * f2 - 2 * f3) * q[c] + (f3 - f2) * k[c]); list.push({ x: v[0], y: v[1], z: v[2], hw: w.w || 4, sh: w.sh || 0, el: (w.edge || "ww")[0] === "w", er: (w.edge || "ww")[1] === "w", surf: w.surf || "dirt", deck: w.deck, tag: w.tag || "" }); }
      }
      if (w.tag === "cut") { // it leaves and meets the road in its surface, also where that leans, and has a wide mouth, because one leaves at a flat angle
        const n = list.length, q = {}; for (const e of [0, 1]) { let seg = T.idx(M, sOf(e ? w.to : w.from)), up = 0, u = [0, 1, 0], out = -1;
          for (let j = 0; j < n * 0.45; j++) { const p = list[e ? n - 1 - j : j]; if (out < 0) { T.frame(0, seg, p.x, p.y, p.z, q); seg = q.i; if (Math.abs(q.d) > q.hw + q.sh + 1) out = j; else { up = -q.h / Math.max(0.5, q.uy) - 0.14 * ease((q.hw + q.sh + 1 - Math.abs(q.d)) / 4); u = [q.ux, q.uy, q.uz]; } } const f = out < 0 ? 1 : 1 - ease((j - out) / 26); if (f <= 0) break; p.y += up * f; p.u = norm([u[0] * f, u[1] * f + 1 - f, u[2] * f]); } }
        list.forEach((p, i) => { p.hw = mix(6.5, p.hw, ease(Math.min(i - 30, n - 26 - i) / 20)); });
      }
      // a gap: up a ramp, no ground, on again a little lower. jump: so many units of nothing. over: across the main road, as wide as that is there, so many units up
      let g0 = 0;
      if (w.jump || w.over) {
        const n = list.length, at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z)); const L = at[n - 1]; let g1, up = w.ramp || 3, run = 15, out = 16;
        if (w.jump) { g0 = at.findIndex((v) => v > L * (w.where || 0.5) - w.jump / 2); g1 = at.findIndex((v) => v > at[g0] + w.jump); }
        else {
          let best = 1e9; const free = [], on = list.map((p, i) => { let d = 1e9, l = 0; for (let k = 0; k < M.n; k += 2) { const x = p.x - M.x[k], z = p.z - M.z[k], q = x * x + z * z; if (q < d && Math.abs(p.y - M.y[k]) < 8) { d = q; l = M.hw[k] + M.sh[k] + 1.2; } } if (at[i] > L * 0.3 && at[i] < L * 0.7 && d < best) { best = d; g0 = i; } free[i] = Math.sqrt(d) > l + p.hw; return d < l * l; }); // where it meets the middle of the road, and from there to both edges
          if (best > 9) throw new Error(`${def.name}: the way from "${w.from[0]}" crosses nothing`); g1 = g0 + 1; while (on[g0 - 1]) g0--; while (on[g1]) g1++; up = w.over;
          let c0 = g0, c1 = g1; while (c0 > 1 && !free[c0]) c0--; while (c0 > 1 && free[c0]) c0--; while (c1 < n - 1 && !free[c1]) c1++; while (c1 < n - 1 && free[c1]) c1++; // up and down again where no other road is beside it
          run = clamp(at[g0] - at[c0], 20, 25); out = clamp(at[c1] - at[g1], 22, 44); w.room = [at[g0] - at[c0], at[c1] - at[g1]];
        }
        const end = w.over ? up - 0.6 : -0.6, bow = w.over ? 1.9 : 1.7, steep = up * bow / run, a0 = at[g0], gap = at[g1] - a0; // steep: how the ramp ends
        list.forEach((p, i) => { const s = at[i] - a0; if (i >= g0 && i < g1) { const f = s / gap; p.gap = true; p.y += mix(up, end, f) + 4 * f * (1 - f) * steep * gap * 0.17; } else if (i < g0 && s > -run) p.y += up * ((s + run) / run) ** bow; else if (i >= g1 && s < gap + out) p.y += end * (1 - ease((s - gap) / out)); });
      }
      const ra = a, rb = b; list[0].u = [ra.ux, ra.uy, ra.uz]; list[list.length - 1].u = [rb.ux, rb.uy, rb.uz];
      const R = ribbon(list, false), s0 = sOf(w.from), s1 = sOf(w.to);
      for (let i = 1; i < R.n - 1; i++) { const h0 = Math.atan2(R.tx[i - 1], R.tz[i - 1]), h1 = Math.atan2(R.tx[i + 1], R.tz[i + 1]); let d = h0 - h1; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; R.k[i] = d / (R.ds[i] + R.ds[i - 1]); }
      R.m0 = s0; R.m1 = s1 < s0 ? s1 + M.len : s1; R.way = w; R.gapAt = g0 ? R.s[g0] : 0; T.ribs.push(R);
    }
    for (const R of T.ribs) raceLine(R);
    // in the air: how far across a kart may be, so that it meets the road at the other end (wide in the middle of the flight, narrow before the landing)
    for (const R of T.ribs) { R.air = new Float64Array(R.n).fill(99); const gap = (i) => !R.ground[i] || R.brk[i]; for (let i = 0; i < R.n; i++) if (gap(i)) { let j = i, s = 0; while (gap(j % R.n) && j - i < R.n) s += R.ds[j++ % R.n]; const q = j % R.n; R.air[i] = Math.min(R.hw[i] + (R.glide[i] ? 5 : R.sh[i]), R.hw[q] + R.sh[q] - 1.6 + Math.max(0, s - 6) * 0.3); } }
    // in the air: how far it still is to the landing (0 on the ground); a glider may only be as high as it can come down from
    for (const R of T.ribs) { R.rest = new Float64Array(R.n); for (let i = 0; i < R.n; i++) if (!R.ground[i]) { let j = i, s = 0; while (!R.ground[j % R.n] && j - i < R.n) s += R.ds[j++ % R.n]; R.rest[i] = s; } }
    // out of a barrel: how long the flight over this gap is, and how high one is at a place of it
    M.span = new Float64Array(M.n); for (let i = 0; i < M.n; i++) if (M.gun[i]) { let a = i; while (M.gun[(a + M.n - 1) % M.n]) a = (a + M.n - 1) % M.n; M.span[i] = M.rest[a]; }
    T.arc = (i, s) => { const l = M.span[i]; if (!l) return 0; const f = clamp(1 - (M.rest[i] - (s === undefined ? 0 : wrapTo(s - M.s[i], M.len))) / l, 0, 1); return 4 * f * (1 - f) * l * 0.2; };
    // progress on the main ribbon that belongs to a place on any ribbon
    T.ms = (r, s) => { const R = T.ribs[r]; return r === 0 ? s : R.m0 + (R.m1 - R.m0) * clamp(s / R.len, 0, 1); };

    // which ribbons pass here? A grid over the plan, cells of 16
    const grid = new Map(), key = (x, z) => Math.floor(x / 16) + ":" + Math.floor(z / 16);
    T.ribs.forEach((R, r) => { for (let i = 0; i < R.n; i += 3) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(R.x[i] + a * 16, R.z[i] + b * 16); if (!grid.has(k)) grid.set(k, []); const l = grid.get(k), q = l[l.length - 1]; if (!q || q[0] !== r || i - q[1] > 3) l.push([r, i, i]); else { q[1] = i; } } });
    const Q = {};
    // is there ground of another ribbon under this point? Returns [ribbon, segment] or null
    T.other = (x, y, z, not, reach, shut) => {
      const l = grid.get(key(x, z)); if (!l) return null;
      for (const [r, i1, i0] of l) {
        if (r === not || (shut && shut(r))) continue; // (one road can come by twice)
        const R = T.ribs[r]; let best = -1, bd = 1e9;
        for (let i = i0; i <= i1; i += 3) { const d = (R.x[i] - x) ** 2 + (R.y[i] - y) ** 2 + (R.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
        if (best < 0) continue;
        T.frame(r, Math.min(best, R.segs - 1), x, y, z, Q);
        if (!Q.out && Q.ground && Math.abs(Q.d) <= Q.hw + Q.sh - 0.2 && Q.h > -2.2 && Q.h < (reach || 3)) return [r, Q.i];
      }
      return null;
    };
    // how far along a side way still runs over the main road before it leaves it
    T.ribs.forEach((R, r) => { if (!r) return; let i = 2; while (i < R.n / 2 && T.other(R.x[i], R.y[i] + 0.3, R.z[i], r, 3)) i++; R.fork = R.s[i]; });
    // the nearest place on the main ribbon (slow, only for setting down and for the scenery)
    T.nearest = (x, z, step) => { let b = 0, bd = 1e18; for (let i = 0; i < M.n; i += step || 4) { const d = (M.x[i] - x) ** 2 + (M.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };

    // ---------- what lies on the track ----------
    const spread = (n, w) => Array.from({ length: n }, (_, i) => (n < 2 ? 0 : -w + 2 * w * i / (n - 1)));
    // things that do not lie still: go = so far to both sides, bob = up and down, flap = a ramp that lies flat for a while; every = seconds for one round. Only the clock of the race decides
    const live = (p) => ({ go: p.go || 0, bob: p.bob || 0, flap: !!p.flap, every: p.every || 5, off: p.off || 0 });
    T.sway = (p, t) => (p.go ? p.go * Math.sin((t / p.every + p.off) * 6.2832) : 0); T.bob = (p, t) => (p.bob ? p.bob * Math.sin((t / p.every + p.off + 0.25) * 6.2832) : 0);
    T.flap = (p, t) => { if (!p.flap) return 1; let f = t / p.every + p.off; f -= Math.floor(f); return f < 0.3 ? 0.04 : f < 0.42 ? mix(0.04, 1, ease((f - 0.3) / 0.12)) : f < 0.88 ? 1 : mix(1, 0.04, ease((f - 0.88) / 0.12)); };
    T.boxes = []; T.coins = []; T.pads = []; T.ramps = []; T.hazards = []; T.jumps = []; T.belts = []; T.winds = []; T.rings = []; T.discs = []; T.zones = [];
    for (const b of def.boxes || []) { const s = sOf(b.at), R = T.ribs[b.rib || 0], hw = R.hw[T.idx(R, s)]; for (const d of b.d || spread(b.n || 5, hw * 0.72)) { const p = T.place(b.rib || 0, s, d, b.h || 0, {}); T.boxes.push({ ...live(b), rx: p.rx, ry: p.ry, rz: p.rz, r: b.rib || 0, s, d, h: b.h || 0, x: p.x + p.ux * 1.1, y: p.y + p.uy * 1.1, z: p.z + p.uz * 1.1 }); } }
    for (const c of def.coins || []) { const n = c.n || 5, s0 = sOf(c.at); for (let i = 0; i < n; i++) { const s = s0 + i * (c.gap || 4), d = Array.isArray(c.d) ? mix(c.d[0], c.d[1], n < 2 ? 0 : i / (n - 1)) : c.d || 0, h = c.gun ? 0.3 + T.arc(T.idx(M, s), s % M.len) : c.h ? (c.arc ? c.h * Math.sin(Math.PI * i / (n - 1)) : c.h) : 0, p = T.place(c.rib || 0, s, d, h, {}); T.coins.push({ r: c.rib || 0, s, d, h, x: p.x + p.ux * 0.9, y: p.y + p.uy * 0.9, z: p.z + p.uz * 0.9 }); } }
    for (const p of def.pads || []) T.pads.push({ ...live(p), r: p.rib || 0, s: p.rib ? p.at : sOf(p.at), d: p.d || 0, w: p.w || 1.8, l: p.l || 5 });
    T.ribs.forEach((R, r) => { // on every cut: coins that show the way, and a push before it goes over the road
      if (!r || R.way.tag !== "cut") return; if (R.way.over) T.pads.push({ r, s: Math.max(2, R.gapAt - 34), d: 0, w: 1.6, l: 5 });
      for (let i = 0; i < 5; i++) { const s = R.len * (R.gapAt ? 0.8 : 0.3) + i * 4.5 - (R.gapAt ? 9 : 0), p = T.place(r, s, 0, 0, {}); T.coins.push({ r, s, d: 0, h: 0, x: p.x + p.ux * 0.9, y: p.y + p.uy * 0.9, z: p.z + p.uz * 0.9 }); }
    });
    for (const p of def.ramps || []) T.ramps.push({ ...live(p), r: p.rib || 0, s: p.rib ? p.at : sOf(p.at), d: p.d || 0, w: p.w || 2.6, l: p.l || 6, up: p.up || 1.5 });
    for (const h of def.hazards || []) for (let i = 0; i < (h.n || 1); i++) T.hazards.push(Object.assign({}, h, { r: h.rib || 0, s: (h.rib ? h.at : sOf(h.at)) + i * (h.gap || 0), off: (h.off || 0) - i * (h.lag || 0), id: T.hazards.length })); // n of them in a row: gap units apart, each a little later (lag)
    // jumps throw a kart up (v), belts carry it along (v) or sideways (side), winds blow across a stretch (len, v, every), rings hang in the air (h) and push
    for (const p of def.jumps || []) T.jumps.push({ ...live(p), r: p.rib || 0, s: p.rib ? p.at : sOf(p.at), d: p.d || 0, w: p.w || 1.9, l: p.l || 3.4, v: p.v || 12, act: p.act || 0 });
    for (const p of def.zones || []) T.zones.push({ k: p.k, s: sOf(p.at), l: p.l, d: p.d || 0, w: p.w, act: p.act || 0 }); // something runs over the road: "lava" hurts, "goo" and "water" slow down, "ice" is slippery
    for (const p of def.belts || []) T.belts.push({ r: p.rib || 0, s: p.rib ? p.at : sOf(p.at), d: p.d || 0, w: p.w || 3, l: p.l || 20, v: p.v || 0, side: p.side || 0 });
    for (const p of def.discs || []) { const s = sOf(p.at), q = T.place(0, s, p.d || 0, 0, {}); T.discs.push({ r: 0, s: s - p.rad, l: p.rad * 2, c: s, d: p.d || 0, rad: p.rad, w: p.w || 1.4, x: q.x, y: q.y, z: q.z }); } // turntables: w = turns to the right, in radians a second
    for (const p of def.winds || []) T.winds.push({ s: sOf(p.at), len: p.len || 60, v: p.v || 7, every: p.every || 6, off: p.off || 0 });
    for (const c of def.rings || []) { const n = c.n || 1, s0 = sOf(c.at), f = (v, i) => (Array.isArray(v) ? v[i % v.length] : v || 0); for (let i = 0; i < n; i++) { const s = s0 + i * (c.gap || 22), p = T.place(0, s, f(c.d, i), f(c.h, i), {}); T.rings.push({ ...live(c), off: (c.off || 0) + i * (c.lag || 0), rx: p.rx, ry: p.ry, rz: p.rz, s: ((s % M.len) + M.len) % M.len, d: f(c.d, i), h: f(c.h, i), x: p.x, y: p.y, z: p.z, tx: p.tx, ty: p.ty, tz: p.tz }); } }
    // per 8 units of a ribbon: what lies on the road near there
    T.ribs.forEach((R, r) => { R.near = Array.from({ length: Math.ceil(R.len / 8) + 1 }, () => null); for (const [k, list] of [["pad", T.pads], ["ramp", T.ramps], ["jump", T.jumps], ["belt", T.belts], ["disc", T.discs]]) for (const p of list) if (p.r === r) for (let s = p.s - 8; s <= p.s + p.l + 8; s += 4) { const c = Math.floor((((s % R.len) + R.len) % R.len) / 8); const q = R.near[c] = R.near[c] || { pad: [], ramp: [], jump: [], belt: [], disc: [] }; if (!q[k].includes(p)) q[k].push(p); } });
    // height of a ramp at (s, d) above the road
    T.bump = (r, s, d, t) => { const R = T.ribs[r], q = R.near[Math.floor(s / 8)]; if (!q || !q.ramp.length) return 0; for (const p of q.ramp) { let a = s - p.s; if (a < -R.len / 2) a += R.len; if (a >= 0 && a <= p.l && Math.abs(d - p.d - T.sway(p, t)) <= p.w) { const f = a / p.l; return p.up * T.flap(p, t) * f * (0.6 + 0.4 * f); } } return 0; };
    T.start = sOf(def.start || 0);
    return T;
  }

  const cache = new Map();
  const get = (id, defs) => { if (!cache.has(id)) cache.set(id, build(defs[id])); return cache.get(id); };
  const drop = (id) => cache.delete(id);
  return { drop, S, C, LOOP, JUMP, GLIDE, CANNON, SURF, main, build, get, clamp, mix, ease, curve, cross, norm };
});
