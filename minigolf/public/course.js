// Minigolf holes: what every hole has in common: the numbers of ball and cup, a sine that is the same everywhere, the empty hole with the feel of the ball, and
// the grid that tells the physics what is near. The holes themselves are drawn (site.js, bay.js, wood.js, temple.js) and built by free.js. No DOM.
//
// Deterministic like physics.js: only + - * / and Math.sqrt, because server and browsers build the same hole.
//
// Units: the grid has squares of 2 x 2, the ball has a radius of 0.07. World: x right, y up, z towards the viewer; turns: 0 = -z, 0.25 = +x, 0.5 = +z, 0.75 = -x.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MinigolfCourse = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const R = 0.07, CUP = 0.19; // ball, cup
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

  // a cell is a square of the grid with one floor over it (reg, see free.js)
  const hasFloor = (c, x, z) => !!c && c.reg.has(x, z), floorAt = (c, x, z) => c.reg.height(x, z)[0];

  // "@3" in the world "pirat" is its fourth hole
  const cache = new Map();
  function compile(code, theme) {
    const key = theme + "|" + code, old = cache.get(key);
    if (old) return old;
    const L = api.free(code, theme);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(key, L);
    return L;
  }

  // An empty hole. How the ball feels: it loses about the same SHARE of its speed every second (drag), like the ball in Golf With Your Friends (Unity
  // damps in proportion; its patch notes fight a "slow roll of death"), and roll is only what finally stops it. A floor that brakes with a constant force does
  // the opposite: nothing to feel at first, and then the rest of the speed is gone at once (Artur 2026-12-25: "exponentiell total schnell weg").
  const base = (code, theme) => ({ code, theme, g: 8.2, bounce: 0.34, wall: 0.74, roll: 0.45, drag: 0.5, kick: 1.12, ok: true, why: "", cells: [], walls: [], rails: [], movers: [], posts: [], blocks: [], mats: [], cup: null, tee: null });

  function index(L, at, bad) {
    // a grid of what is near each cell
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const c of L.cells) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); }
    if (x1 - x0 > 30 || z1 - z0 > 30) bad("zu groß");
    const gx = L.gx = x0 - 3, gz = L.gz = z0 - 3, gw = L.gw = x1 - x0 + 7, gh = L.gh = z1 - z0 + 7;
    L.grid = new Array(gw * gh).fill(null).map(() => ({ c: null, walls: [], faces: [], posts: [], blocks: [], movers: [], mats: [], rails: [] }));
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
    for (const p of L.posts) put("posts", p, p.x, p.z, p.x, p.z, p.r + 0.15);
    for (const b of L.blocks) { const r = b.hx + b.hz + 0.15; put("blocks", b, b.x - r, b.z - r, b.x + r, b.z + r, 0); }
    for (const m of L.movers) { const r = Math.max(m.reach, m.rv) + 0.5; put("movers", m, m.x - r, m.z - r, m.x + r, m.z + r, 0); }
    for (const m of L.mats) { const r = Math.max(m.hx, m.hz); put("mats", m, m.x - r, m.z - r, m.x + r, m.z + r, 0); }
    for (const q of L.rails) if (!q.pit) put("rails", q, q.gx, q.gz, q.gx, q.gz, 0.5);
  }

  const api = { R, CUP, sinT, cosT, hasFloor, floorAt, compile, base, index, free: null };
  return api;
});
