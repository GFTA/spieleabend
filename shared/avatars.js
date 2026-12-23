// Avatar library and colours shared by the servers (validation), the games and the start page.
// An avatar is stored and sent as ONE private-use character (FIRST + its place in the list). In a page this file paints the
// picture over that character, wherever a game writes it, so no game needs its own drawing code. Append new ones at the end.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SAAvatars = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // ---------- the drawings (viewBox 0 0 100 100) ----------
  let U = 0;
  const P = (d, f, x = "") => `<path d="${d}" fill="${f}" ${x}/>`;
  const C = (cx, cy, r, f, x = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" ${x}/>`;
  const E = (cx, cy, rx, ry, f, x = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}" ${x}/>`;
  const R = (x, y, w, h, r, f, e = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${e}/>`;
  const L = (d, c, w, x = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const both = (s) => s + `<g transform="matrix(-1 0 0 1 100 0)">${s}</g>`;
  const eye = (x, y, r = 5, iris = "#1b1b2b") => C(x, y, r, iris) + C(x + r * .35, y - r * .4, r * .36, "#fff") + C(x - r * .4, y + r * .35, r * .16, "#fff");
  function bg(a, b, deco) {
    const id = "g" + ++U;
    let d = "";
    if (deco === "rays") for (let i = 0; i < 12; i++) d += P("M50 55L44-40H56Z", "#fff", `opacity=".08" transform="rotate(${i * 30} 50 55)"`);
    if (deco === "dots") for (let y = 8; y < 100; y += 14) for (let x = (y / 14 & 1) ? 6 : 13; x < 100; x += 14) d += C(x, y, 2, "#fff", 'opacity=".13"');
    if (deco === "stars") for (const [x, y, r] of [[12,16,1.6],[84,12,2.2],[91,44,1.2],[8,52,1.1],[24,8,1],[72,28,1],[16,84,1.4],[88,78,1.6]]) d += C(x, y, r, "#fff", 'opacity=".85"');
    if (deco === "grid") { for (let y = 66; y < 100; y += 7 + (y - 66) / 5) d += L(`M0 ${y}H100`, "#ff4fd8", .7, 'opacity=".55"'); for (let x = -100; x <= 200; x += 25) d += L(`M50 56L${x} 100`, "#ff4fd8", .7, 'opacity=".4"'); }
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` + R(0, 0, 100, 100, 0, `url(#${id})`) + d + "<!--fg-->";
  }
  const shoulders = (c, c2) => P("M14 100C16 82 30 76 50 76S84 82 86 100Z", c) + P("M38 78L50 92L62 78Z", c2);

  // ---- Tierbande ----
  const tiere = {
    Fuchs: bg("#ffb457", "#c2410c", "rays") + shoulders("#2f4a73", "#f4f1ea") + both(P("M19 44L17 8L45 27Z", "#e8651c") + P("M23 34L22 17L37 27Z", "#3a1e14")) + P("M50 20C72 20 83 36 84 52L93 62L76 67C70 79 60 85 50 85S30 79 24 67L7 62L16 52C17 36 28 20 50 20Z", "#f4761f") + P("M16 55L7 62L24 67C30 79 40 85 50 85S70 79 76 67L93 62L84 55C68 54 58 62 50 72C42 62 32 54 16 55Z", "#fff6ea") + both(eye(35, 50)) + both(L("M27 42Q35 37 43 43", "#8a3208", 2.5)) + P("M43 69Q50 65 57 69Q55 76 50 77Q45 76 43 69Z", "#23130c"),
    Panda: bg("#7ee0a8", "#0f766e", "dots") + shoulders("#d9483b", "#ffd166") + both(C(24, 28, 13, "#20222e") + C(24, 28, 6, "#3b3f52")) + E(50, 52, 34, 31, "#fbfbf7") + both(E(34, 50, 9, 11.5, "#20222e", 'transform="rotate(32 34 50)"') + eye(36, 49, 4.6, "#0b0b12") + C(36, 49, 4.6, "none", 'stroke="#fff" stroke-width=".8"')) + both(E(27, 63, 5, 3, "#ff9aa8", 'opacity=".7"')) + P("M44 61Q50 58 56 61Q54 67 50 67T44 61Z", "#20222e") + L("M50 67V71M42 70Q46 76 50 71Q54 76 58 70", "#20222e", 2),
    Frosch: bg("#8fd3ff", "#1d4ed8", "dots") + shoulders("#f5c518", "#2b2b3a") + E(50, 60, 37, 26, "#5cc63c") + both(C(30, 35, 15, "#5cc63c") + C(30, 34, 10, "#fff") + eye(31, 35, 6.5)) + P("M17 62Q50 76 83 62Q76 84 50 84T17 62Z", "#c9f29b") + L("M27 62Q50 76 73 62", "#1f5c17", 3) + both(E(22, 60, 5.5, 3.5, "#ff8fa3", 'opacity=".75"') + C(46, 49, 1.5, "#1f5c17")),
    Eule: bg("#4338ca", "#0f0b33", "stars") + both(P("M20 38L13 10L42 25Z", "#7a4a26")) + P("M50 18C74 18 84 38 84 60C84 84 70 100 50 100S16 84 16 60C16 38 26 18 50 18Z", "#96602f") + E(50, 84, 22, 20, "#e9c9995e") + both(C(35, 46, 17, "#f3dcb4") + C(35, 46, 11, "#ffb703") + eye(35, 46, 7)) + P("M50 54L43 62L50 73L57 62Z", "#f77f00") + both(L("M17 30Q32 24 47 37", "#5a3318", 4)) + L("M38 80l4 4 4-4M54 80l4 4 4-4M46 90l4 4 4-4", "#f3dcb4", 2.2),
    Katze: bg("#f9a8d4", "#7e22ce", "rays") + shoulders("#1f2937", "#fbbf24") + both(P("M18 46L19 11L46 27Z", "#4b4f66") + P("M24 36L24 20L38 29Z", "#ff9fb2")) + E(50, 54, 33, 29, "#5b607a") + L("M50 26V36M42 28L44 36M58 28L56 36", "#3b3f55", 3) + both(E(36, 50, 8, 9, "#bef264") + E(36, 50, 2.6, 8, "#14141f") + C(39, 46, 2, "#fff")) + E(50, 68, 15, 10, "#e8e9f2") + P("M45 62H55L50 67Z", "#ff6f91") + L("M50 67Q48 73 43 71M50 67Q52 73 57 71", "#3b3f55", 1.8) + both(L("M30 65L8 61M30 69L9 73", "#fff", 1.2)),
    Pinguin: bg("#bae6fd", "#0369a1", "stars") + P("M50 14C76 14 86 38 86 64V100H14V64C14 38 24 14 50 14Z", "#1e2a44") + P("M50 40C57 28 76 30 76 50C76 62 70 66 70 80V100H30V80C30 66 24 62 24 50C24 30 43 28 50 40Z", "#f8fafc") + both(eye(37, 48, 5) + E(31, 59, 5, 3, "#fda4af", 'opacity=".8"')) + P("M38 59Q50 52 62 59L50 70Z", "#fb923c") + R(22, 76, 56, 11, 5, "#dc2626") + R(61, 80, 11, 20, 4, "#b91c1c"),
    Hund: bg("#fcd34d", "#b45309", "dots") + shoulders("#2563eb", "#fde68a") + E(50, 52, 31, 30, "#d9a066") + both(P("M24 28C8 30 8 58 16 66C28 62 30 44 34 30Z", "#7c4a21")) + both(eye(37, 48, 5)) + E(50, 66, 18, 14, "#fbe8cd") + E(50, 60, 7, 5, "#2b1a10") + L("M50 65V71M42 71Q50 77 58 71", "#2b1a10", 2) + P("M46 74Q50 85 54 74Z", "#fb7185"),
    Bär: bg("#86efac", "#166534", "rays") + shoulders("#b91c1c", "#fef3c7") + both(C(25, 29, 12, "#8a5a33") + C(25, 29, 6, "#d8a878")) + E(50, 53, 33, 31, "#8a5a33") + both(eye(37, 47, 4.6)) + E(50, 65, 17, 13, "#e8c39e") + E(50, 60, 7, 5, "#23130c") + L("M50 65V70M43 71Q50 76 57 71", "#23130c", 2),
    Hase: bg("#c4b5fd", "#5b21b6", "stars") + both(E(36, 24, 9, 24, "#f1f5f9", 'transform="rotate(-10 36 24)"') + E(36, 25, 4.5, 17, "#f9a8d4", 'transform="rotate(-10 36 25)"')) + shoulders("#0d9488", "#fef08a") + E(50, 60, 29, 26, "#f1f5f9") + both(eye(38, 56, 5) + E(30, 68, 5.5, 3.5, "#f9a8d4") + L("M36 68L16 65M36 72L18 76", "#94a3b8", 1.2)) + P("M45 65H55L50 70Z", "#ec4899") + L("M50 70V74M44 74Q47 77 50 74Q53 77 56 74", "#64748b", 1.6) + R(46, 76, 8, 8, 1.5, "#fff", 'stroke="#94a3b8"'),
    Löwe: bg("#fde68a", "#d97706", "rays") + shoulders("#7c2d12", "#fef3c7") + Array.from({ length: 16 }, (_, i) => E(50, 20, 9, 16, i % 2 ? "#c2410c" : "#9a3412", `transform="rotate(${i * 22.5} 50 52)"`)).join("") + both(C(29, 31, 8, "#f6b545")) + E(50, 53, 28, 29, "#f6b545") + both(eye(39, 48, 4.6) + L("M32 40L45 43", "#7c2d12", 2.5)) + E(50, 67, 16, 12, "#fff1d0") + P("M43 59H57L50 66Z", "#5b2a0c") + L("M50 66V71M43 72Q50 76 57 72", "#5b2a0c", 2),
    Tiger: bg("#67e8f9", "#155e75", "dots") + shoulders("#111827", "#f59e0b") + both(C(25, 30, 11, "#f08c1e") + C(25, 30, 5, "#fff1e0")) + E(50, 53, 34, 30, "#f59e1b") + L("M50 24V36M42 26L45 35M58 26L55 35", "#1c1410", 3.5) + both(L("M17 48L29 50M18 58L28 57M23 38L32 42", "#1c1410", 3.2) + eye(37, 48, 5, "#14532d")) + both(C(43, 67, 11, "#fff8ee")) + P("M43 58H57L50 65Z", "#e11d48") + L("M50 65V70M44 72Q50 76 56 72", "#1c1410", 2),
    Koala: bg("#fda4af", "#9f1239", "dots") + shoulders("#334155", "#a7f3d0") + both(C(19, 40, 17, "#9aa5b4") + C(19, 40, 9, "#f1f5f9")) + E(50, 54, 31, 29, "#a8b2c1") + both(eye(36, 49, 4.4) + E(31, 62, 5, 3, "#fb7185", 'opacity=".6"')) + E(50, 58, 8.5, 12, "#2f3542") + E(47, 53, 2.5, 4, "#fff5") + L("M43 76Q50 80 57 76", "#2f3542", 2),
  };
  // ---- Mecha ----
  const bot = (a, b, body, dark, glow, head, face) => bg(a, b, "grid") + shoulders(dark, glow) + R(42, 70, 16, 12, 3, "#4b5563") + head(body, dark, glow) + face(glow);
  const mecha = {
    Visor: bot("#1e1b4b", "#4c1d95", "#e5e7eb", "#6b7280", "#22d3ee", (b, d, g) => R(48, 8, 4, 16, 2, d) + C(50, 9, 5, g) + R(12, 40, 10, 22, 4, d) + R(78, 40, 10, 22, 4, d) + R(20, 22, 60, 54, 18, b) + P("M20 56H80V60Q80 76 62 76H38Q20 76 20 60Z", "#cbd5e1"), (g) => R(26, 36, 48, 18, 9, "#0f172a") + R(31, 42, 38, 6, 3, g) + R(36, 43, 10, 2, 1, "#fff") + L("M40 66H60M44 71H56", "#64748b", 2.5)),
    Bulldozer: bot("#3b0764", "#9d174d", "#f59e0b", "#78350f", "#fef08a", (b, d) => R(18, 24, 64, 52, 8, b) + R(18, 24, 64, 10, 5, "#fbbf24") + P("M18 62L32 76H18ZM42 62H56L68 76H54ZM72 62H82V70Z", "#1f2937") + R(10, 40, 8, 20, 3, d) + R(82, 40, 8, 20, 3, d), (g) => R(27, 38, 46, 20, 6, "#1c1917") + C(39, 48, 7, g) + C(61, 48, 7, g) + C(41, 46, 2.5, "#fff") + C(63, 46, 2.5, "#fff")),
    Retro: bot("#0c4a6e", "#0f172a", "#2dd4bf", "#115e59", "#fde047", (b, d) => L("M36 24L28 10M64 24L72 10", "#94a3b8", 3) + C(28, 10, 4, "#f43f5e") + C(72, 10, 4, "#f43f5e") + R(22, 22, 56, 56, 6, b) + R(26, 26, 48, 4, 2, "#ffffff66") + C(20, 50, 7, d) + C(80, 50, 7, d), () => both(C(37, 44, 10, "#f8fafc") + C(37, 44, 4.5, "#0f172a")) + R(32, 60, 36, 11, 3, "#0f172a") + L("M36 65.5l4-3 5 6 5-6 5 6 5-6 4 3", "#4ade80", 1.6)),
    Ninja: bot("#450a0a", "#111827", "#374151", "#111827", "#f43f5e", (b, d, g) => P("M50 14L82 32V62L64 78H36L18 62V32Z", b) + P("M50 14L58 36H42Z", g) + P("M18 32L4 20L22 50ZM82 32L96 20L78 50Z", "#9ca3af") + P("M32 62H68L60 78H40Z", d), (g) => P("M24 42L46 48L44 55L27 52ZM76 42L54 48L56 55L73 52Z", g) + L("M42 67H58M45 72H55", "#6b7280", 2)),
    Astro: bot("#172554", "#581c87", "#f1f5f9", "#f97316", "#38bdf8", (b, d) => C(50, 46, 34, b) + R(12, 38, 9, 18, 4, d) + R(79, 38, 9, 18, 4, d), () => E(50, 47, 25, 22, "#0b1026") + L("M32 40Q38 30 50 29", "#7dd3fc", 5, 'opacity=".85"') + C(66, 56, 3, "#f0abfc") + C(41, 53, 1.4, "#fff") + C(57, 37, 1, "#fff") + C(60, 49, 1.8, "#fde68a")),
    Zyklop: bot("#052e16", "#14532d", "#a3e635", "#3f6212", "#ef4444", (b, d) => E(50, 48, 34, 32, b) + P("M18 40Q50 8 82 40Q50 28 18 40Z", "#d9f99d") + R(10, 44, 10, 14, 4, d) + R(80, 44, 10, 14, 4, d), (g) => C(50, 48, 17, "#111827") + C(50, 48, 11, g) + C(50, 48, 4.5, "#fecaca") + C(55, 42, 3, "#fff") + L("M40 72H60", "#365314", 3)),
  };
  // ---- Monster ----
  const monster = {
    Grummel: bg("#fde047", "#ea580c", "dots") + both(P("M27 34Q12 28 14 8Q28 14 40 26Z", "#fef3c7")) + P("M16 100V54C16 34 30 22 50 22S84 34 84 54V100Z", "#7c3aed") + both(eye(36, 48, 7) + L("M25 35L45 43", "#3b0764", 5)) + P("M28 64Q50 58 72 64Q70 84 50 84T28 64Z", "#2e1065") + P("M33 63L38 73L43 62ZM57 62L62 73L67 63Z", "#fff") + E(50, 79, 11, 5, "#fb7185"),
    Glibber: bg("#1e293b", "#020617", "stars") + P("M10 100C4 76 20 74 22 56C24 32 34 20 50 20S76 32 78 56C80 74 96 76 90 100Z", "#4ade80") + E(36, 34, 7, 10, "#ffffff55", 'transform="rotate(35 36 34)"') + both(eye(37, 54, 7.5)) + P("M38 68H62Q60 82 50 82T38 68Z", "#14532d") + C(22, 84, 4, "#86efac") + C(77, 78, 6, "#86efac"),
    Zotti: bg("#a5f3fc", "#0891b2", "rays") + P("M50 12l7 9 11-5 2 12 12 1-4 11 11 7-10 7 8 10-12 4 5 12-12 1v13H32l0-13-12-1 5-12-12-4 8-10-10-7 11-7-4-11 12-1 2-12 11 5Z", "#f43f5e") + C(50, 46, 17, "#fff") + eye(50, 47, 10) + P("M34 70Q50 78 66 70Q62 85 50 85T34 70Z", "#4c0519") + P("M40 73l4 6 4-4M52 75l4 4 4-6", "#fff"),
    Dämon: bg("#7f1d1d", "#18040a", "rays") + both(P("M26 36C6 34 4 14 12 4C14 18 24 22 40 26Z", "#fbbf24")) + P("M50 20C72 20 82 36 80 56C78 76 62 90 50 90S22 76 20 56C18 36 28 20 50 20Z", "#dc2626") + both(P("M27 44L46 52Q40 60 30 55Z", "#fde047") + E(38, 52, 1.8, 4, "#111")) + P("M32 68Q50 78 68 68Q62 82 50 82T32 68Z", "#2b0307") + P("M38 71l3 8 4-6M55 73l4 6 3-8", "#fff") + P("M46 86l4 12 4-12Z", "#111"),
    Geist: bg("#6366f1", "#1e1b4b", "stars") + P("M22 92V46C22 28 34 16 50 16S78 28 78 46V92L68 84L59 92L50 84L41 92L32 84Z", "#f8fafc") + both(E(39, 46, 6, 9, "#1e1b4b") + C(41, 42, 2, "#fff") + E(29, 58, 6, 3.5, "#f9a8d4")) + E(50, 62, 7, 9, "#1e1b4b"),
    Alien: bg("#134e4a", "#042f2e", "stars") + shoulders("#64748b", "#22d3ee") + P("M50 10C78 10 90 28 84 46C78 66 62 82 50 82S22 66 16 46C10 28 22 10 50 10Z", "#86efac") + both(P("M22 40C34 38 46 48 46 60C32 62 22 52 22 40Z", "#0f172a") + C(31, 46, 3, "#fff")) + L("M45 71Q50 74 55 71", "#166534", 2.2),
  };
  // ---- Pixel ----
  function px(a, b, pal, rows) {
    let s = bg(a, b, "stars");
    const n = rows[0].length, u = 84 / n, top = 100 - rows.length * u;
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) s += `<rect x="${(8 + x * u).toFixed(2)}" y="${(top + y * u).toFixed(2)}" width="${(u + .25).toFixed(2)}" height="${(u + .25).toFixed(2)}" fill="${pal[ch]}"/>`; }));
    return s;
  }
  const m = (half) => half.map((r) => r + [...r].reverse().join(""));
  const pixel = {
    Ritter: px("#60a5fa", "#1e3a8a", { k: "#111827", s: "#cbd5e1", d: "#64748b", r: "#ef4444", y: "#fbbf24", e: "#fde047" }, m([".....r", "....rr", "...krr", "..kssk", ".kssss", ".kssss", ".kkkkk", ".kekek", ".kkkkk", ".kssds", ".kssds", "..ksds", ".kkyyy", "kddkyy"])),
    Magier: px("#c084fc", "#3b0764", { k: "#111827", p: "#6d28d9", y: "#fde047", f: "#fcd9b6", w: "#f8fafc", e: "#1e1b4b" }, m([".....k", "....kp", "....pp", "...ppy", "...ppp", "..pppp", "kyyyyy", "..ffff", "..fwef", "..wfff", "..wwww", "...www", ".pp.ww", "pppppw"])),
    Ninja: px("#fb7185", "#4c0519", { k: "#111827", d: "#374151", r: "#dc2626", f: "#fcd9b6", w: "#fff" }, m(["....kk", "...kkk", "..kkkd", ".kkkkk", ".rrrrr", ".kkkkk", ".kffff", ".kfwkf", ".kffff", ".kkkkk", "..kkkd", "...kkk", ".kkkrr", "kkkkkr"])),
    Schleim: px("#fde68a", "#f97316", { k: "#14532d", g: "#22c55e", l: "#bbf7d0", e: "#052e16", m: "#be123c" }, m(["......", "......", "....kk", "...kgg", "..kggg", ".kglgg", ".kllgg", "kggegg", "kggegg", "kggggm", "kggggg", "kggggg", ".kkkkk", "......"])),
    Invader: px("#312e81", "#020617", { g: "#a3e635", e: "#020617" }, m(["......", "..g...", "...g..", "..gggg", ".ggegg", "gggggg", "g.gggg", "g.g...", "...gg.", "......", "......"])),
    Schädel: px("#475569", "#0f172a", { k: "#111827", w: "#f1f5f9", d: "#cbd5e1", r: "#ef4444" }, m(["......", "...kkk", "..kwww", ".kwwww", ".kwwww", "kwwwww", "kwkkkw", "kwkrkw", "kwkkkw", ".kwwwk", "..kwww", "..kwkw", "...kkk", "......"])),
  };
  // ---- Neon-Embleme ----
  function neon(col, a, b, d, extra = "") {
    return bg(a, b) + C(50, 50, 40, "none", `stroke="${col}" stroke-width="1.5" opacity=".5"`) + L(d, col, 11, 'opacity=".16"') + L(d, col, 6.5, 'opacity=".3"') + L(d, col, 3.6) + L(d, "#fff", 1.2) + extra;
  }
  const emblem = {
    Blitz: neon("#facc15", "#3f2d06", "#0c0a02", "M57 18L28 56H47L42 82L72 42H53Z"),
    Flamme: neon("#fb7185", "#4a0d1f", "#10030a", "M50 18C54 34 72 40 70 60C69 74 60 82 50 82S30 74 30 60C30 50 36 44 40 38C41 46 45 49 48 49C44 38 46 28 50 18ZM50 60C57 66 58 74 50 75C42 74 43 66 50 60Z"),
    Krone: neon("#fbbf24", "#3b1d63", "#0d0619", "M26 68L22 34L37 48L50 24L63 48L78 34L74 68ZM28 78H72"),
    Rakete: neon("#38bdf8", "#082f49", "#020617", "M50 16C64 28 66 46 60 66H40C34 46 36 28 50 16ZM40 52L28 70L40 66M60 52L72 70L60 66M45 73L50 85L55 73M50 36a6 6 0 1 0 .1 0Z"),
    Wolf: neon("#a78bfa", "#1e1b4b", "#05040f", "M50 80L38 70L24 52L28 22L42 36H58L72 22L76 52L62 70ZM36 50L44 54M64 50L56 54M45 68L50 72L55 68"),
    Diamant: neon("#34d399", "#064e3b", "#02110c", "M34 28H66L80 44L50 80L20 44ZM20 44H80M34 28L42 44L50 80L58 44L66 28M42 44L50 28L58 44"),
  };

  // ---- Zauberwelt ----
  const lash = L("M29 53L23 49M28 58L22 57", "#2b1a33", 2.2), blush = both(E(29, 68, 5.5, 3.4, "#ff7fa8", 'opacity=".6"')), smile = L("M43 70Q50 77 57 70", "#a8324f", 2.4);
  const spark = (x, y, r, c = "#fff") => P("M" + x + " " + (y - r) + "Q" + x + " " + y + " " + (x + r) + " " + y + "Q" + x + " " + y + " " + x + " " + (y + r) + "Q" + x + " " + y + " " + (x - r) + " " + y + "Q" + x + " " + y + " " + x + " " + (y - r) + "Z", c);
  const bloom = (x, y, r, c, m = "#ffd45f") => [0, 72, 144, 216, 288].map((a) => C(x, y - r, r * .82, c, 'transform="rotate(' + a + " " + x + " " + y + ')"')).join("") + C(x, y, r * .62, m);
  // a face with long hair: hair colour, darker strands, skin, eye colour, dress
  const girl = (h, h2, skin, iris, dress, trim) => P("M50 15C78 15 88 36 87 58C86 76 91 88 95 100H5C9 88 14 76 13 58C12 36 22 15 50 15Z", h) + both(L("M17 60Q15 82 11 98M25 66Q24 84 21 98", h2, 2.4)) + R(43, 74, 14, 14, 5, skin) + P("M20 100C23 86 34 82 50 86S77 86 80 100Z", dress) + P("M38 85Q50 96 62 85L58 83Q50 89 42 83Z", trim) + E(50, 57, 27, 25.5, skin) + both(eye(38, 58, 5.6, iris) + lash) + blush + smile + P("M22 56C18 32 34 19 50 19C68 19 82 32 78 56C73 51 66 44 62 34C54 45 38 52 22 56Z", h) + L("M34 26Q46 20 60 24", "#fff", 2.6, 'opacity=".45"');
  const zauber = {
    Einhorn: bg("#ffd1ec", "#9b7bff", "stars") + both(P("M27 42L23 17L43 32Z", "#fff") + P("M29 36L27 24L37 31Z", "#ffb3d1")) + P("M27 34C9 40 5 64 12 82C15 91 8 96 4 100H34C30 80 30 56 38 38Z", "#ff8fc7") + P("M29 38C16 46 13 66 19 82C21 90 17 96 14 100H36C32 80 32 58 40 40Z", "#c79bff") + P("M31 44C23 54 22 72 27 86L25 100H40V44Z", "#7fd8ff") + P("M50 27C69 27 77 42 75 57C74 67 71 74 70 82C68 94 60 98 50 98S32 94 30 82C29 74 26 67 25 57C23 42 31 27 50 27Z", "#fff") + E(50, 84, 18, 12.5, "#ffd3e4") + both(E(43, 83, 2, 2.8, "#c2638a")) + L("M43 90Q50 95 57 90", "#c2638a", 2.2) + both(eye(35, 59, 6, "#5b2a86") + L("M28 54L22 50M27 59L21 58", "#2b1a33", 2.4) + E(31, 71, 5.5, 3.4, "#ff9cc4", 'opacity=".75"')) + P("M50 0L58 32H42Z", "#ffd45f") + L("M44.500 23L56 19M46.500 14L54 11M43.500 30L57.500 26", "#e09a1c", 2.2) + P("M42 30C36 34 34 44 40 50C44 46 52 44 60 30Z", "#ff8fc7") + P("M50 30C48 38 52 44 58 46C62 40 62 34 58 29Z", "#c79bff") + spark(86, 24, 7) + spark(14, 20, 5, "#fff3b0"),
    Fee: bg("#b9f5d8", "#7a4fd0", "stars") + both(P("M44 66C24 30 2 22 1 40C0 56 16 66 40 70Z", "#e3fbff", 'opacity=".88" stroke="#8fd8ff" stroke-width="1.8"') + P("M42 72C22 70 4 78 8 92C14 102 34 92 44 80Z", "#ffe3f6", 'opacity=".88" stroke="#ff9fd6" stroke-width="1.8"') + L("M38 66C24 48 14 42 7 40", "#8fd8ff", 1.3)) + both(P("M26 56L12 46L25 68Z", "#ffdcc2")) + girl("#ff86bd", "#e05a9c", "#ffdcc2", "#2f9a62", "#5fcf8a", "#fff3b0") + [[25, 33, "#fff"], [37, 24, "#ffd45f"], [50, 20, "#fff"], [63, 24, "#c79bff"], [75, 33, "#fff"]].map(([x, y, c]) => bloom(x, y, 4.2, c, c === "#ffd45f" ? "#f28a30" : "#ffd45f")).join("") + spark(90, 18, 7, "#fff6b0") + spark(9, 16, 5, "#fff6b0"),
    Prinzessin: bg("#ffc4de", "#b04fd0", "dots") + girl("#ffd76a", "#dba531", "#ffe0c8", "#2d6fd6", "#ff6fa8", "#fff") + P("M29 27L32 8L41 18L50 3L59 18L68 8L71 27Q50 18 29 27Z", "#ffe27a", 'stroke="#c08a16" stroke-width="1.6" stroke-linejoin="round"') + P("M50 11L54 17L50 23L46 17Z", "#ff4f93") + both(C(35, 20, 2.3, "#5fc8ff") + C(32, 7, 2, "#fff")) + C(50, 3, 2.4, "#fff") + both(C(22, 74, 2.6, "#fff")) + spark(88, 22, 6),
    Schmetterling: bg("#c8f0ff", "#ff8fc7", "rays") + both(P("M48 48C38 14 8 4 4 26C1 44 20 58 48 58Z", "#b04fd0") + P("M44 46C36 24 16 14 12 28C10 40 24 50 44 52Z", "#ff8fd0") + P("M48 56C24 54 8 68 14 84C20 98 42 88 48 66Z", "#7b5bd6") + P("M44 62C28 62 18 72 22 82C27 90 40 80 44 66Z", "#8fd8ff") + C(17, 28, 4.5, "#fff3b0") + C(26, 36, 3, "#fff") + C(26, 78, 3.5, "#fff3b0")) + both(L("M46 34C42 20 36 14 29 13", "#4a2a6b", 2.6) + C(28, 13, 3.4, "#ffd45f")) + E(50, 70, 8.5, 24, "#4a2a6b") + L("M43 68H57M43 77H57M45 85H55", "#ffd45f", 2.6) + C(50, 45, 17, "#ffe0c8") + both(eye(43.5, 45, 3.8, "#4a2a6b") + E(38.5, 51.5, 3.2, 2, "#ff7fa8", 'opacity=".7"')) + L("M46 52Q50 56 54 52", "#a8324f", 2) + P("M34 42C36 28 64 28 66 42C58 37 42 37 34 42Z", "#4a2a6b"),
    Meerjungfrau: bg("#8ff0e4", "#2d57c9", "stars") + girl("#19b8a6", "#0b8577", "#ffd9bd", "#0f766e", "#b04fd0", "#ffd45f") + [0, 1, 2, 3, 4].map((i) => P("M" + (26 + i * 10) + " 92Q" + (31 + i * 10) + " 101 " + (36 + i * 10) + " 92Z", i % 2 ? "#ff9fe0" : "#d98cff")).join("") + P("M66 38C56 30 60 16 74 17C88 16 92 30 82 38Q74 42 66 38Z", "#ffb0cf", 'stroke="#d9568c" stroke-width="1.6"') + L("M74 39V19M70 38L65 22M78 38L83 22", "#d9568c", 1.6) + P("M29 17L32 25L40 25L34 30L36 38L29 33L22 38L24 30L18 25L26 25Z", "#ffb547", 'stroke="#d97a12" stroke-width="1.2" stroke-linejoin="round"') + [[90, 60, 4], [8, 50, 3], [92, 14, 3], [12, 14, 4]].map(([x, y, r]) => C(x, y, r, "none", 'stroke="#fff" stroke-width="1.5" opacity=".9"')).join(""),
    Reh: bg("#ffe3b0", "#d9708f", "dots") + shoulders("#a8623a", "#fff1de") + both(P("M30 40C10 26 3 32 4 40C6 52 18 54 32 52Z", "#b9733f") + P("M27 42C14 34 9 36 10 41C12 47 20 49 29 48Z", "#ffc4b8")) + P("M50 24C70 24 78 40 76 56C74 74 62 86 50 86S26 74 24 56C22 40 30 24 50 24Z", "#c98347") + P("M50 58C62 56 68 66 64 76C61 84 56 86 50 86S39 84 36 76C32 66 38 56 50 58Z", "#fff1de") + both(eye(35, 54, 6.6, "#3a1e14") + L("M27 50L21 47M26 55L20 54", "#3a1e14", 2.4) + E(29, 66, 5, 3, "#ff8f9f", 'opacity=".7"')) + E(50, 68, 6.5, 4.8, "#3a1e14") + C(48, 66.5, 1.5, "#fff") + L("M50 73V76M44 77Q50 82 56 77", "#3a1e14", 2) + both(C(43, 38, 2.2, "#fff1de") + C(37, 42, 1.7, "#fff1de")) + [[24, 34, "#fff"], [35, 26, "#ff8fb8"], [50, 22, "#ffd45f"], [65, 26, "#ff8fb8"], [76, 34, "#fff"]].map(([x, y, c]) => both(P("M" + x + " " + y + "q-9 -1 -10 -8q9 0 10 8Z", "#5fb86a")).slice(0, 0) + bloom(x, y, 4.8, c, c === "#ffd45f" ? "#f28a30" : "#ffd45f")).join(""),
    Babydrache: bg("#d9c8ff", "#ff7fb5", "stars") + both(P("M24 66C6 56 0 66 2 82L12 78L14 90L26 84Z", "#ffb3d9", 'stroke="#e05a9c" stroke-width="1.6" stroke-linejoin="round"')) + P("M22 100C22 84 34 78 50 78S78 84 78 100Z", "#ff8fc4") + P("M36 100C36 88 42 84 50 84S64 88 64 100Z", "#fff0c4") + both(P("M31 30C24 22 24 12 30 6C34 14 40 20 44 26Z", "#ffe08a", 'stroke="#d99a2b" stroke-width="1.4"') + P("M22 48C8 42 6 50 10 60C16 62 22 60 26 56Z", "#ff6fb0")) + P("M50 20C72 20 82 36 80 52C79 72 66 84 50 84S21 72 20 52C18 36 28 20 50 20Z", "#ff9fce") + P("M50 8L56 22H44ZM42 14L46 24H38ZM58 14L62 24H54Z", "#c79bff") + E(50, 69, 19, 12.5, "#ffd0e8") + both(C(43, 65, 2, "#b83a78") + eye(35, 50, 7.4, "#6a2fb0") + E(27, 63, 5, 3.2, "#ff5fa2", 'opacity=".5"')) + L("M40 73Q50 80 60 73", "#b83a78", 2.4) + P("M44 75L46.500 80L49 76Z", "#fff"),
    Schwan: bg("#bfe3ff", "#8a6bff", "dots") + both(P("M50 100C44 70 24 58 4 62C10 68 8 72 3 74C10 78 10 84 5 88C14 90 16 96 14 100Z", "#fff", 'stroke="#c3cdf2" stroke-width="1.6"')) + P("M38 100C34 82 40 74 38 64H62C60 74 66 82 62 100Z", "#fff") + E(50, 46, 25, 24, "#fff") + both(P("M44 52C36 42 26 44 24 50C30 56 38 56 44 56Z", "#2b1a33") + eye(35, 48, 5.6, "#1b1b2b") + L("M28 43L22 40M27 48L21 47", "#2b1a33", 2.2) + E(31, 60, 5, 3, "#ff9cc4", 'opacity=".8"')) + P("M40 54Q50 48 60 54Q58 64 50 68Q42 64 40 54Z", "#ff9a3c") + L("M42 57Q50 61 58 57", "#c2560c", 1.8) + P("M34 25L36 9L43 17L50 5L57 17L64 9L66 25Q50 19 34 25Z", "#ffe27a", 'stroke="#c08a16" stroke-width="1.5" stroke-linejoin="round"') + C(50, 16, 2.8, "#ff4f93") + both(C(40, 18, 1.8, "#5fc8ff")) + spark(89, 20, 6) + spark(10, 26, 5)
  };

  // ---------- the catalogue ----------
  // lv: unlocked by reaching that level; r: sold in the shop for CoolCoinz (rarity gives the price); neither: free
  const FIRST = 0xe100, AVATARS = [], LIST = [];
  function add(set, group, rule) {
    Object.entries(set).forEach(([name, art], i) => {
      const c = String.fromCharCode(FIRST + AVATARS.length);
      AVATARS.push(c);
      LIST.push(Object.assign({ c, id: c.charCodeAt(0).toString(16), n: name, group, art }, rule(i)));
    });
  }
  add(tiere, "Tierbande", () => ({}));
  add(monster, "Monster", (i) => ({ lv: 3 + i * 2 }));
  add(mecha, "Mecha", () => ({ r: "r" }));
  add(pixel, "Pixel", () => ({ r: "c" }));
  add(emblem, "Neon", () => ({ r: "e" }));
  add(zauber, "Zauberwelt", (i) => (i < 4 ? {} : { r: i === 5 ? "c" : i === 7 ? "e" : "r" })); // unicorn, fairy, princess and butterfly are free
  const byName = (group, n) => LIST.find((a) => a.group === group && a.n === n).c;
  const BOT = byName("Mecha", "Visor");
  const FREE = LIST.filter((a) => !a.lv && !a.r).map((a) => a.c);
  const find = (c) => LIST.find((a) => a.c === c) || null;

  // profiles and saved rooms from the emoji days
  const OLD = { "🦊": "Fuchs", "🐼": "Panda", "🐸": "Frosch", "🦉": "Eule", "🐱": "Katze", "🐧": "Pinguin", "🐶": "Hund", "🐻": "Bär", "🐰": "Hase", "🦁": "Löwe", "🐯": "Tiger", "🐨": "Koala" };
  function upgrade(a) {
    if (typeof a !== "string" || !a) return "";
    if (AVATARS.includes(a)) return a;
    if (a === "🤖") return BOT;
    if (Object.prototype.hasOwnProperty.call(OLD, a)) return byName("Tierbande", OLD[a]);
    if (!/^\p{Extended_Pictographic}/u.test(a)) return "";
    return FREE[a.codePointAt(0) % 12]; // the twelve animals, as it was when the emojis went
  }

  // two layers: the figure, and behind it the player's colour (--av-bg, set by whoever knows the player) or the picture's own background
  const uri = (art) => `url("data:image/svg+xml,${encodeURIComponent(svg(art))}")`;
  const layers = (a) => { const [bg, fg] = a.art.split("<!--fg-->"); return `${uri(fg)},var(${a.group === "Neon" ? "--av-bgd" : "--av-bg"},${uri(bg)})`; };
  // the declarations for a colour: a little lighter behind the head, so that a green frog still stands out on green; neon signs need it dark
  const tintCSS = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? `--av-bg:radial-gradient(circle at 50% 42%,color-mix(in srgb,${c} 55%,#fff),${c} 72%);--av-bgd:radial-gradient(circle at 50% 42%,color-mix(in srgb,${c} 45%,#07060f),color-mix(in srgb,${c} 18%,#07060f) 75%);` : "");
  // everybody at the table: [{ avatar, color }]. Colours the avatar wherever a game writes it; two people with the same picture and different
  // colours are told apart by their seat only (skins.js)
  let tintEl = null;
  function tint(list) {
    if (typeof document === "undefined") return;
    const by = new Map();
    for (const m of list || []) { const a = m && find(m.avatar); if (a) by.set(a.id, by.has(a.id) && by.get(a.id) !== (m.color || "") ? null : m.color || ""); }
    const css = [...by].map(([id, c]) => (c && tintCSS(c) ? `sa-av[data-a="${id}"]{${tintCSS(c)}}` : "")).join("");
    if (!tintEl) { if (!css) return; tintEl = document.head.appendChild(document.createElement("style")); }
    if (tintEl.textContent !== css) tintEl.textContent = css;
  }
  const svg = (art) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${art}</svg>`;

  // ---------- painting ----------
  // The character stays in the page (textContent does not change), wrapped in <sa-av> which shows the picture.
  function paint(doc) {
    const HIT = /[-]/, SKIP = /^(SCRIPT|STYLE|TEXTAREA|OPTION|SA-AV|TITLE)$/;
    const style = doc.createElement("style");
    style.textContent =
      "sa-av{display:inline-block;width:1.4em;height:1.4em;line-height:1.4em;margin:-.2em 0;vertical-align:-.3em;border-radius:28%;overflow:hidden;background-repeat:no-repeat;background-size:var(--fg-s,100%) var(--fg-s,100%),100% 100%;background-position:50% var(--fg-y,100%),center;color:transparent;text-shadow:none;white-space:nowrap;font-style:normal;flex:none;-webkit-user-select:none;user-select:none}" +
      ".avc>sa-av,.cav>sa-av{width:100%;height:100%;margin:0;border-radius:50%}" +
      ".sk-face sa-av,.sk-ring sa-av{display:block;width:var(--sz,40px);height:var(--sz,40px);margin:0;border-radius:0;-webkit-mask:var(--sk-mask) center/100% 100% no-repeat;mask:var(--sk-mask) center/100% 100% no-repeat}" +
      LIST.map((a) => `sa-av[data-a="${a.id}"]{background-image:${layers(a)}${a.group === "Neon" ? ";--fg-y:50%" : ""}}`).join("");
    doc.head.appendChild(style);
    function wrap(node) {
      const p = node.parentNode;
      if (!p || !HIT.test(node.data) || SKIP.test(p.nodeName) || p.namespaceURI !== "http://www.w3.org/1999/xhtml") return;
      const frag = doc.createDocumentFragment();
      for (const part of node.data.split(/([-])/)) {
        if (!part) continue;
        const a = part.length === 1 && find(part);
        if (!a) { frag.appendChild(doc.createTextNode(part)); continue; }
        const el = doc.createElement("sa-av");
        el.dataset.a = a.id; el.setAttribute("role", "img"); el.setAttribute("aria-label", a.n); el.textContent = part;
        frag.appendChild(el);
      }
      p.replaceChild(frag, node);
    }
    function walk(root) {
      if (root.nodeType === 3) return wrap(root);
      if (root.nodeType !== 1) return;
      const w = doc.createTreeWalker(root, 4), hits = [];
      while (w.nextNode()) if (HIT.test(w.currentNode.data)) hits.push(w.currentNode);
      hits.forEach(wrap);
    }
    const start = () => walk(doc.body);
    new MutationObserver((list) => {
      for (const m of list) if (m.type === "characterData") wrap(m.target); else m.addedNodes.forEach(walk);
    }).observe(doc.documentElement, { childList: true, subtree: true, characterData: true });
    if (doc.body) start(); else doc.addEventListener("DOMContentLoaded", start);
  }
  if (typeof document !== "undefined" && document.head && typeof MutationObserver !== "undefined") paint(document);

  // avatar backgrounds: soft enough for light and dark tables, the same names/values everywhere
  const COLORS = ["#e0393e", "#f28a30", "#f2c230", "#8bc34a", "#2fa35b", "#1fb5a8", "#2d9fd6", "#2d6fd6", "#7b5bd6", "#b04fd0", "#e05a9c", "#8a94a6"];
  return { AVATARS, LIST, FREE, BOT, COLORS, find, upgrade, svg, tint, tintCSS, isColor: (c) => COLORS.includes(c) };
});
