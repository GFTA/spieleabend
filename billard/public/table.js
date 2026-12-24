// Draws the billiard table: cloth, cushions, rolling balls, cue and aiming line on one canvas. No game rules in here.
//   const T = BillardTable(canvas);  T.layout(box)  T.draw(scene)  T.toTable(px, py)  T.toScreen(x, y)
// The table lies flat on wide screens and stands upright on phones (head string at the bottom, so you shoot upwards).
(function () {
  "use strict";
  const P = window.BillardPhysics, { W, H, R } = P;
  const FRAME = 0.105, DEPTH = 0.046; // wooden frame, how deep a cushion is
  const COLORS = ["#f7f3e6", "#f5c518", "#1f55c4", "#d92b2f", "#6a35a0", "#f27a1a", "#15834c", "#8a2432", "#18181d"];
  const colorOf = (n) => COLORS[n > 8 ? n - 8 : n];
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

  // ---------- orientation of a ball: a 3x3 matrix, columns = the ball's own axes in table coordinates (z points into the cloth) ----------
  const mul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
  function turn(x, y, z, ang) { // turn by ang around the axis (x, y, z)
    const l = Math.hypot(x, y, z) || 1, c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    x /= l; y /= l; z /= l;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }

  // the numbers, drawn once per size: how dark each point of the white disc is
  const glyphs = {};
  function glyph(n, G) {
    const key = n + ":" + G;
    if (glyphs[key]) return glyphs[key];
    const c = document.createElement("canvas"), z = 4; c.width = c.height = G * z; // drawn bigger, then averaged: clean edges in any size
    const g = c.getContext("2d", { willReadFrequently: true }), S = G * z;
    g.font = `800 ${Math.round(S * (n > 9 ? 0.66 : 0.82))}px Figtree, Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#000";
    const m = g.measureText(String(n)), up = m.actualBoundingBoxAscent || S * 0.55;
    g.fillText(String(n), S / 2, S / 2 + up / 2);
    if (n === 6 || n === 9) g.fillRect(S * 0.3, S * 0.86, S * 0.4, S * 0.07); // tells the two apart
    const d = g.getImageData(0, 0, S, S).data, out = new Float32Array(G * G);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[Math.floor(y / z) * G + Math.floor(x / z)] += d[(y * S + x) * 4 + 3] / 255 / z / z;
    return (glyphs[key] = out);
  }
  const at2 = (t, G, x, y) => { // between the points of the disc
    const i = Math.max(0, Math.min(G - 2, Math.floor(x))), j = Math.max(0, Math.min(G - 2, Math.floor(y))), u = Math.max(0, Math.min(1, x - i)), v = Math.max(0, Math.min(1, y - j)), o = j * G + i;
    return (t[o] * (1 - u) + t[o + 1] * u) * (1 - v) + (t[o + G] * (1 - u) + t[o + G + 1] * u) * v;
  };

  window.BillardTable = function (canvas) {
    const ctx = canvas.getContext("2d");
    let k = 100, ox = 0, oy = 0, up = false, dpr = 1, cw = 0, ch = 0, still = null, stillKey = "";
    const sprites = [];

    const toScreen = (x, y) => (up ? [ox + y * k, oy + (W - x) * k] : [ox + x * k, oy + y * k]);
    const toTable = (px, py) => (up ? [W - (py - oy) / k, (px - ox) / k] : [(px - ox) / k, (py - oy) / k]);
    const upright = () => (up ? [0, -1, 0, 1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1]); // the number straight up towards the player

    // box: { w, h } of the canvas in CSS pixels, right / pad: space the table keeps free; returns where the table ends up
    function layout(w, h, { left = 0, right = 0, pad = 0 } = {}) {
      const long = W + 2 * FRAME, short = H + 2 * FRAME, aw = w - left - right - 2 * pad, ah = h - 2 * pad;
      const flat = Math.min(aw / long, ah / short), tall = Math.min(aw / short, ah / long);
      up = tall > flat;
      k = Math.max(40, up ? tall : flat);
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const tw = (up ? short : long) * k, th = (up ? long : short) * k;
      const x0 = left + pad + (aw - tw) / 2, y0 = pad + (ah - th) / 2;
      ox = x0 + FRAME * k; oy = y0 + FRAME * k;
      if (cw !== w || ch !== h || canvas.width !== Math.round(w * dpr)) {
        cw = w; ch = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = w + "px"; canvas.style.height = h + "px";
      }
      return { x: x0, y: y0, w: tw, h: th, up, k };
    }

    // ---------- the table itself (drawn once per size and design) ----------
    function base() {
      const cs = getComputedStyle(document.documentElement), v = (n, d) => cs.getPropertyValue(n).trim() || d;
      const cloth = v("--cloth", "#1d7a5a"), cloth2 = v("--cloth2", "#125541"), rail = v("--cushion", "#249069"), wood = v("--wood", "#6b3d22"), wood2 = v("--wood2", "#3f2213");
      const key = [k, ox, oy, up, dpr, cw, ch, cloth, cloth2, rail, wood, wood2].join();
      if (still && key === stillKey) return still;
      stillKey = key;
      still = still || document.createElement("canvas");
      still.width = canvas.width; still.height = canvas.height;
      const g = still.getContext("2d");
      const table = () => (up ? g.setTransform(0, -k * dpr, k * dpr, 0, ox * dpr, (oy + W * k) * dpr) : g.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr));
      const box = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
      table();
      // frame
      g.save(); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 12 * dpr; g.shadowOffsetY = 4 * dpr;
      let q = g.createLinearGradient(0, -FRAME, 0, H + FRAME); q.addColorStop(0, wood); q.addColorStop(0.5, wood2); q.addColorStop(1, wood);
      g.fillStyle = q; box(-FRAME, -FRAME, W + 2 * FRAME, H + 2 * FRAME, 0.075); g.fill(); g.restore();
      g.lineWidth = 0.005; g.strokeStyle = "rgba(255,255,255,.16)"; box(-FRAME + 0.004, -FRAME + 0.004, W + 2 * FRAME - 0.008, H + 2 * FRAME - 0.008, 0.072); g.stroke();
      // cloth
      q = g.createRadialGradient(W / 2, H / 2, 0.1, W / 2, H / 2, 1.25); q.addColorStop(0, cloth); q.addColorStop(1, cloth2);
      g.fillStyle = q; g.fillRect(-DEPTH, -DEPTH, W + 2 * DEPTH, H + 2 * DEPTH);
      g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = 0.004; g.beginPath(); g.moveTo(P.HEAD, 0); g.lineTo(P.HEAD, H); g.stroke();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(P.FOOT, H / 2, 0.008, 0, 7); g.fill();
      // cushions: from nose to nose, the ends follow the jaws
      const C = P.CORNER, S = P.SIDE, cj = DEPTH * 0.788 / 0.616, ej = DEPTH * 0.616 / 0.788, sj = DEPTH * 0.242 / 0.97;
      const cushion = (pts, shade) => {
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
        g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 0.03 * k * dpr; g.fillStyle = rail; g.fill(); g.restore();
        g.fillStyle = shade; g.fill();
        g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 0.005; g.stroke();
      };
      for (const [y, n, sh] of [[0, -1, "rgba(0,0,0,.12)"], [H, 1, "rgba(255,255,255,.05)"]]) {
        cushion([[C, y], [W / 2 - S, y], [W / 2 - S + sj, y + n * DEPTH], [C - cj, y + n * DEPTH]], sh);
        cushion([[W / 2 + S, y], [W - C, y], [W - C + cj, y + n * DEPTH], [W / 2 + S - sj, y + n * DEPTH]], sh);
      }
      for (const [x, n, sh] of [[0, -1, "rgba(0,0,0,.05)"], [W, 1, "rgba(0,0,0,.08)"]])
        cushion([[x, C], [x, H - C], [x + n * DEPTH, H - C + cj], [x + n * DEPTH, C - cj]], sh);
      // pockets
      for (const p of P.POCKETS) {
        const r = p.side ? 0.055 : 0.064;
        g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(p.x, p.y, r + 0.009, 0, 7); g.fill();
        q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); q.addColorStop(0, "#000"); q.addColorStop(0.75, "#0a0a0c"); q.addColorStop(1, "#26232b");
        g.fillStyle = q; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      }
      // diamonds on the frame
      g.fillStyle = "rgba(255,240,210,.75)";
      const dia = (x, y) => { g.beginPath(); g.moveTo(x - 0.009, y); g.lineTo(x, y - 0.009); g.lineTo(x + 0.009, y); g.lineTo(x, y + 0.009); g.fill(); };
      const m = (FRAME + DEPTH) / 2;
      for (let i = 1; i < 8; i++) if (i !== 4) { dia(i * W / 8, -m); dia(i * W / 8, H + m); }
      for (let i = 1; i < 4; i++) { dia(-m, i * H / 4); dia(W + m, i * H / 4); }
      return still;
    }

    // ---------- balls: every pixel of the sphere looks up where it is on the turned ball ----------
    let shadeR = 0, shade = null;
    function shading(D) { // light and edge for one size
      if (shadeR === D) return shade;
      shadeR = D; const n = D * D, r = (D - 1) / 2, rr = D / 2 - 0.5; shade = { a: new Uint8Array(n), u: new Float32Array(n), v: new Float32Array(n), z: new Float32Array(n), d: new Float32Array(n), s: new Float32Array(n) };
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
        const o = j * D + i; let u = (i - r) / rr, w = (j - r) / rr; const q = Math.sqrt(u * u + w * w);
        shade.a[o] = Math.max(0, Math.min(1, (1 - q) * rr + 0.5)) * 255;
        if (!shade.a[o]) continue;
        if (q > 0.999) { u *= 0.999 / q; w *= 0.999 / q; }
        const z = Math.sqrt(1 - Math.min(0.998, u * u + w * w));
        shade.u[o] = u; shade.v[o] = w; shade.z[o] = z;
        const l = Math.max(0, -0.42 * u - 0.56 * w + 0.714 * z), h = Math.max(0, -0.227 * u - 0.302 * w + 0.926 * z);
        shade.d[o] = 0.42 + 0.68 * l; shade.s[o] = Math.pow(h, 70) * 215;
      }
      return shade;
    }
    function sprite(n, M) {
      const D = Math.max(8, Math.ceil(2 * R * k * dpr)), key = D + ":" + up;
      let s = sprites[n];
      if (!s) { s = sprites[n] = { c: document.createElement("canvas"), M: null, key: "" }; }
      if (s.key === key && s.M === M) return s.c;
      if (s.key !== key) { s.c.width = s.c.height = D; s.g = s.c.getContext("2d"); s.img = s.g.createImageData(D, D); }
      s.key = key; s.M = M;
      const L = shading(D), px = s.img.data, col = rgb(colorOf(n)), disc = 0.54, GL = Math.max(10, Math.round(D * disc)), gl = n ? glyph(n, GL) : null, stripe = n > 8, soft = D / 2;
      const mix = (e) => Math.max(0, Math.min(1, e * soft + 0.5)); // 0..1 across the pixel at an edge
      for (let o = 0, i = 0; o < D * D; o++, i += 4) {
        const a = L.a[o]; if (!a) { px[i + 3] = 0; continue; }
        const x = up ? -L.v[o] : L.u[o], y = up ? L.u[o] : L.v[o], z = -L.z[o];
        const lx = M[0] * x + M[3] * y + M[6] * z, ly = M[1] * x + M[4] * y + M[7] * z, lz = M[2] * x + M[5] * y + M[8] * z;
        let r = col[0], g = col[1], b = col[2];
        if (n) {
          if (stripe) { const t = mix(Math.abs(ly) - 0.6); r += (247 - r) * t; g += (243 - g) * t; b += (230 - b) * t; }
          const q = Math.sqrt(lx * lx + ly * ly), t = q < disc + 0.1 ? mix(disc - q) : 0;
          if (t) {
            const w = 250 - 225 * at2(gl, GL, ((lz < 0 ? lx : -lx) / disc * 0.5 + 0.5) * GL - 0.5, (ly / disc * 0.5 + 0.5) * GL - 0.5);
            r += (w - r) * t; g += (w - g) * t; b += (w - b) * t;
          }
        } else { // red dots: the spin of the white shows
          const q = Math.max(lx * lx, ly * ly, lz * lz), t = q > 0.9 ? mix(0.22 - Math.sqrt(Math.max(0, 1 - q))) : 0;
          if (t) { r += (214 - r) * t; g += (48 - g) * t; b += (49 - b) * t; }
        }
        const d = L.d[o], h = L.s[o];
        px[i] = r * d + h; px[i + 1] = g * d + h; px[i + 2] = b * d + h; px[i + 3] = a;
      }
      s.g.putImageData(s.img, 0, 0);
      return s.c;
    }

    // ---------- one picture ----------
    // scene: { balls: [{ n, x, y, M, size (0..1), alpha }], targets: [n], aim: { x, y, dx, dy, line, hit, bad }, cue: { x, y, dx, dy, pull, alpha }, hand, ring }
    const line = (a, b, w, style, dash) => { ctx.lineWidth = w; ctx.strokeStyle = style; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); };
    function draw(sc) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(base(), 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = R * k, thin = Math.max(1.2, k * 0.006);
      if (sc.hand === "break") { // where the white may lie
        const a = toScreen(0, 0), b = toScreen(P.HEAD, H);
        ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
      }
      for (const b of sc.balls) { // shadows first, no ball lies on another
        const [x, y] = toScreen(b.x, b.y), q = r * b.size;
        ctx.fillStyle = `rgba(0,0,0,${0.3 * b.alpha})`; ctx.beginPath(); ctx.ellipse(x + q * 0.28, y + q * 0.36, q * 1.02, q * 0.98, 0, 0, 7); ctx.fill();
      }
      for (const b of sc.balls) if (sc.targets && sc.targets.includes(b.n)) {
        const [x, y] = toScreen(b.x, b.y);
        ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, 7); ctx.stroke();
      }
      const A = sc.aim;
      if (A) {
        const s = toScreen(A.x, A.y), h = A.hit, e = toScreen(h.x, h.y), soft = "rgba(255,255,255,.85)";
        // minimal: a tiny stub that shows where the white starts to; short: up to the ball, whose own way is just a stub; long: that way up to the cushion, and the way of the white
        if (!A.line) { const d = Math.min(R * 4.5, Math.max(R, Math.hypot(h.x - A.x, h.y - A.y))); line(toScreen(A.x + A.dx * R, A.y + A.dy * R), toScreen(A.x + A.dx * d, A.y + A.dy * d), thin, "rgba(255,255,255,.6)"); }
        else {
          line(s, e, thin, soft);
          ctx.lineWidth = thin; ctx.strokeStyle = A.bad ? "#ff6b61" : soft; ctx.beginPath(); ctx.arc(e[0], e[1], r, 0, 7); ctx.stroke();
          if (A.bad) line([e[0] - r * 0.55, e[1] - r * 0.55], [e[0] + r * 0.55, e[1] + r * 0.55], thin * 1.3, "#ff6b61");
          else if (h.hit) {
            const long = A.line === 2, bx = h.x + h.ox * 2 * R, by = h.y + h.oy * 2 * R;
            const far = long ? (() => { const w = P.aim([null], bx, by, h.ox, h.oy); return Math.hypot(w.x - bx, w.y - by); })() : R + 0.02 + 0.02 * h.cut;
            line(toScreen(bx + h.ox * R, by + h.oy * R), toScreen(bx + h.ox * Math.max(R, far), by + h.oy * Math.max(R, far)), thin, soft);
            if (long && (h.cx || h.cy)) { const l = 0.3 * Math.sqrt(Math.max(0, 1 - h.cut * h.cut)) + R; line(toScreen(h.x + h.cx * R, h.y + h.cy * R), toScreen(h.x + h.cx * l, h.y + h.cy * l), thin, "rgba(255,255,255,.45)"); }
          }
        }
      }
      for (const b of sc.balls) {
        const [x, y] = toScreen(b.x, b.y), q = r * b.size;
        ctx.globalAlpha = b.alpha; ctx.drawImage(sprite(b.n, b.M), x - q, y - q, 2 * q, 2 * q);
      }
      ctx.globalAlpha = 1;
      if (sc.ring) { // the white can be moved
        const [x, y] = toScreen(sc.ring.x, sc.ring.y), q = r * (1.55 + 0.12 * Math.sin(performance.now() / 260));
        ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = "#f2c230"; ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.stroke();
        ctx.fillStyle = "#f2c230";
        for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(x, y); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(q + r * 0.75, 0); ctx.lineTo(q + r * 0.25, -r * 0.4); ctx.lineTo(q + r * 0.25, r * 0.4); ctx.fill(); ctx.restore(); }
      }
      if (sc.cue) cue(sc.cue);
    }

    function cue(c) {
      const [x, y] = toScreen(c.x, c.y), [x2, y2] = toScreen(c.x - c.dx, c.y - c.dy), a = Math.atan2(y2 - y, x2 - x), u = k, from = (R + 0.014 + c.pull * 0.3) * u, L = 1.35 * u;
      ctx.save(); ctx.globalAlpha = c.alpha == null ? 1 : c.alpha; ctx.translate(x, y);
      const stick = (dx, dy, fill) => { ctx.save(); ctx.translate(dx, dy); ctx.rotate(a); fill(); ctx.restore(); };
      const w1 = 0.0075 * u, w2 = 0.017 * u, body = (f, t, style) => { const wa = w1 + (w2 - w1) * f, wb = w1 + (w2 - w1) * t; ctx.fillStyle = style; ctx.beginPath(); ctx.moveTo(from + L * f, -wa); ctx.lineTo(from + L * t, -wb); ctx.lineTo(from + L * t, wb); ctx.lineTo(from + L * f, wa); ctx.fill(); };
      stick(0.02 * u, 0.03 * u, () => body(0, 1, "rgba(0,0,0,.28)"));
      stick(0, 0, () => {
        const g = ctx.createLinearGradient(0, -w2, 0, w2); g.addColorStop(0, "#f0d3a0"); g.addColorStop(0.45, "#d9ae6d"); g.addColorStop(1, "#a87840");
        const d = ctx.createLinearGradient(0, -w2, 0, w2); d.addColorStop(0, "#7c2f34"); d.addColorStop(0.45, "#4e151b"); d.addColorStop(1, "#2a090d");
        body(0, 0.012, "#3f7fc0"); body(0.012, 0.035, "#f4f1ea"); body(0.035, 0.6, g); body(0.6, 0.615, "#e8c15a"); body(0.615, 1, d);
      });
      ctx.restore();
    }

    return { layout, draw, toScreen, toTable, upright, get up() { return up; }, get k() { return k; } };
  };
  Object.assign(window.BillardTable, { mul, turn, colorOf });
})();
