// Roulette UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.RouletteGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS) {
    let tried = false;
    try { tried = sessionStorage.getItem("roulette.reloaded") === "1"; sessionStorage.setItem("roulette.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("roulette.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "roulette.v1", online: "roulette.online", me: "roulette.me", spins: "roulette.spins", bank: "roulette.bank", time: "roulette.time", chip: "roulette.chip",
    sound: "roulette.sound", avatar: "roulette.avatar", look: "roulette.look" };
  const store = Spieleabend.store;
  const NS = "http://www.w3.org/2000/svg";

  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");
  const list = (o) => Object.entries(o).map(([v, name]) => [+v, name]);
  const SPINS = list(G.SPINS), BANKS = list(G.BANKS), TIMES = list(G.TIMES);
  const PCOL = ["#e0393e", "#2f6fdd", "#2fa35b", "#d98d00", "#9b4fd0", "#0e93a8", "#d64789", "#6b7280"];
  const pcol = (i) => (Spieleabend.cbColor ? Spieleabend.cbColor(PCOL[i % PCOL.length]) : PCOL[i % PCOL.length]);
  const DCOL = { 5: "#c0392b", 10: "#2f6fdd", 25: "#2fa35b", 100: "#22222a", 500: "#8e44ad" };

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;
  let V = null;           // view currently on screen
  let peek = false;
  let server = null;
  let serverState = "checking";
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "roulette.opp", min: 0, max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let spinsLocal = G.normSpins(store.get(K.spins) || 10), bankLocal = G.normBank(store.get(K.bank) || 1000), timeLocal = G.normTime(store.get(K.time) || 30);
  let chip = G.DENOMS.includes(store.get(K.chip)) ? store.get(K.chip) : 10;
  let confettiFor = null, newChips = new Set(), flyups = {};

  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const { toast, confetti, showBubble } = Spieleabend;
  const calm = () => !!(Spieleabend.calm && Spieleabend.calm());

  // ---------- sound: chips clink, the ball rolls, rattles over the frets and drops ----------
  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      chip: () => { tone(2600, 0, 0.035, "triangle", 0.14); tone(3400, 0.028, 0.045, "triangle", 0.1); noise(0.03, 0, 0.12, 5200); },
      chips: () => [0, 0.05, 0.1, 0.16].forEach((d, i) => { tone(2400 + i * 260, d, 0.04, "triangle", 0.11); noise(0.03, d, 0.08, 5000); }),
      back: () => tone(520, 0, 0.09, "triangle", 0.12, 340),
      nomore: () => { tone(784, 0, 0.14, "sine", 0.14); tone(523, 0.14, 0.3, "sine", 0.14); },
      roll: () => { noise(2.6, 0, 0.11, 900); noise(2.4, 2.2, 0.08, 620); noise(1.6, 4.3, 0.05, 420); },
      fret: () => { tone(1900, 0, 0.018, "square", 0.045); noise(0.02, 0, 0.1, 3800); },
      clack: () => { tone(760, 0, 0.05, "square", 0.1, 380); noise(0.06, 0, 0.22, 2600); },
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, i * 0.085, 0.3, "triangle", 0.15); tone(f * 2, i * 0.085, 0.12, "sine", 0.05); }),
      plein: () => [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.09, 0.28, "triangle", 0.17)),
      lose: () => { tone(330, 0, 0.18, "sine", 0.1, 220); tone(220, 0.18, 0.34, "sine", 0.1, 150); },
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); }
    })
  });

  // ---------- the table: drawn once per orientation; logical units, 1400 wide (zero to column bets) x 460 high ----------
  let upright = null, svg = null, gChips = null, cells = new Map(), spots = [];
  const wide = matchMedia("(min-width:900px) and (min-height:600px)");
  // logical point -> drawing point (phones stand the table upright, numbers 1-2-3 from left to right)
  let squeeze = 0.5; // how far the upright table is squeezed in height, so that it fits the phone without scrolling (see fit)
  const P = (x, y) => (upright ? [460 - y, x * squeeze] : [x, y]);
  const back = (x, y) => (upright ? [y / squeeze, 460 - x] : [x, y]);
  const size = () => (upright ? [460, 1400 * squeeze] : [1400, 460]);
  const centre = (n) => { const c = Math.floor((n - 1) / 3), r = 2 - ((n - 1) % 3); return [150 + 100 * c, 50 + 100 * r]; };

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  }
  function field(key, x, y, w, h, cls, label, fs) {
    const [ax, ay] = P(x, y), [bx, by] = P(x + w, y + h);
    const r = el("rect", { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay), class: "cell " + cls, "data-key": key }, svg);
    const [tx, ty] = P(x + w / 2, y + h / 2);
    el("text", { x: tx, y: ty, "font-size": fs }, svg).textContent = label;
    cells.set(key, { rect: r, x, y, w, h });
  }
  function buildTable() {
    cells = new Map(); spots = [];
    const row = upright ? 100 * squeeze : 100; // height of a number
    const [W, H] = size();
    svg = el("svg", { viewBox: `-8 -8 ${W + 16} ${H + 16}`, role: "img", "aria-label": "Roulette-Tisch" });
    el("rect", { x: -8, y: -8, width: W + 16, height: H + 16, rx: 18, class: "felt" }, svg);
    field("n0", 0, 0, 100, 300, "green", "0", Math.min(44, row * 0.85));
    for (let n = 1; n <= 36; n++) { const [cx, cy] = centre(n); field("n" + n, cx - 50, cy - 50, 100, 100, G.colorOf(n), String(n), Math.min(36, row * 0.78)); }
    for (let r = 0; r < 3; r++) field("col" + (3 - r), 1300, r * 100, 100, 100, "", "2:1", Math.min(26, row * 0.7));
    ["1. 12", "2. 12", "3. 12"].forEach((t, i) => field("d" + (i + 1), 100 + 400 * i, 300, 400, 80, "", t, 30));
    [["low", "1–18", ""], ["even", "Gerade", ""], ["red", "◆", "red"], ["black", "◆", "black"], ["odd", "Ungerade", ""], ["high", "19–36", ""]]
      .forEach(([k, t, c], i) => field(k, 100 + 200 * i, 380, 200, 80, c, t, t === "◆" ? 46 : upright ? 15.5 : 27));
    // the fields that lie on lines and corners
    const mid = (a, b) => [(centre(a)[0] + centre(b)[0]) / 2, (centre(a)[1] + centre(b)[1]) / 2];
    for (const key of G.BETS.keys()) {
      let m, at = null;
      if ((m = /^s0-(\d)$/.exec(key))) at = [100, centre(+m[1])[1]];
      else if ((m = /^s(\d+)-(\d+)$/.exec(key))) at = mid(+m[1], +m[2]);
      else if ((m = /^c([1-9]\d*)$/.exec(key))) at = mid(+m[1], +m[1] + 4);
      else if ((m = /^t(\d+)$/.exec(key))) at = [centre(+m[1])[0], 300];
      else if ((m = /^l(\d+)$/.exec(key))) at = [centre(+m[1])[0] + 50, 300];
      else if (key === "z12") at = [100, 200];
      else if (key === "z23") at = [100, 100];
      else if (key === "z4") at = [100, 300];
      if (at) spots.push({ key, at });
    }
    gChips = el("g", {}, svg);
    $("#tableWrap").replaceChildren(svg);
    svg.addEventListener("click", (e) => { const key = keyAt(e); if (key) place(key); });
    svg.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") highlight(keyAt(e)); });
    svg.addEventListener("pointerleave", () => highlight(null));
  }
  // phones: the whole table always fits the room between the players and the dock. Upright its rows get lower or higher, in landscape it lies down.
  function fit() {
    const box = $("#tableWrap"), w = box.clientWidth, h = box.clientHeight;
    if (!V || $("#game").hidden || !w || (!wide.matches && !h)) return;
    const up = !wide.matches && w / h < 1.4, k = up ? Math.max(0.2, Math.min(0.62, ((h / w) * 476 - 16) / 1400)) : squeeze;
    if (svg && up === upright && Math.abs(k - squeeze) < 0.004) return;
    upright = up; squeeze = k;
    buildTable(); renderChips();
  }
  wide.addEventListener("change", fit);
  new ResizeObserver(fit).observe($("#tableWrap"));

  function keyAt(e) {
    const m = svg.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    // how close to a line or corner counts as "on it": measured in fields (100 x 100), so the middle of a number always means the number
    const [lx, ly] = back(p.x, p.y), near = upright ? 23 : 27;
    let best = null, bd = near * near;
    for (const s of spots) { const d = (lx - s.at[0]) ** 2 + (ly - s.at[1]) ** 2; if (d < bd) { bd = d; best = s.key; } }
    if (best) return best;
    for (const [key, c] of cells) {
      const [ax, ay] = P(c.x, c.y), [bx, by] = P(c.x + c.w, c.y + c.h);
      if (p.x >= Math.min(ax, bx) && p.x <= Math.max(ax, bx) && p.y >= Math.min(ay, by) && p.y <= Math.max(ay, by)) return key;
    }
    return null;
  }
  let hl = null;
  function highlight(key) {
    if (key === hl) return;
    hl = key;
    const nums = key ? G.BETS.get(key) : [];
    for (const [k, c] of cells) c.rect.classList.toggle("hl", k === key || (k[0] === "n" && nums.includes(+k.slice(1))));
    if (key && canBet()) $("#whoHint").textContent = `${fieldName(key)} · zahlt ${G.paysOf(key)}:1`;
  }
  const NAMES = { red: "Rot", black: "Schwarz", odd: "Ungerade", even: "Gerade", low: "1–18", high: "19–36" };
  function fieldName(key) {
    if (NAMES[key]) return NAMES[key];
    if (key[0] === "d" && key.length === 2) return `${key[1]}. Dutzend`;
    if (key.startsWith("col")) return `${key[3]}. Kolonne`;
    const nums = G.BETS.get(key);
    return `${["", "Plein", "Cheval", "Transversale", "Carré", "", "Sechserreihe"][nums.length]} ${nums.join("·")}`;
  }
  const spotOf = (key) => {
    const s = spots.find((x) => x.key === key);
    if (s) return P(...s.at);
    const c = cells.get(key);
    return c ? P(c.x + c.w / 2, c.y + c.h / 2) : [0, 0];
  };

  const short = (v) => (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace(".", ",") + "k" : String(v));
  function renderChips() {
    if (!svg) { fit(); if (!svg) { upright = !wide.matches; buildTable(); } }
    gChips.textContent = "";
    const n = V.result, paid = (V.phase === "pay" || V.phase === "roundEnd") && n != null;
    for (const [k, c] of cells) c.rect.classList.toggle("win", paid && G.BETS.get(k).includes(n));
    const at = new Map();
    V.players.forEach((p, i) => { for (const key in p.bets) (at.get(key) || at.set(key, []).get(key)).push([i, p.bets[key]]); });
    for (const [key, stack] of at) {
      const [x, y] = spotOf(key);
      stack.sort((a, b) => (a[0] === V.me) - (b[0] === V.me)); // my own chip lies on top
      stack.forEach(([pi, amt], j) => {
        const off = (j - (stack.length - 1) / 2) * 17;
        const g = el("g", { transform: `translate(${x + off} ${y - off * 0.35})` }, gChips);
        const inner = el("g", { class: "chip" + (newChips.has(pi + ":" + key) ? " new" : "") + (paid ? (G.BETS.get(key).includes(n) ? " won" : " lost") : "") }, g);
        const r = (pi === V.me ? 28 : 23) - (upright ? 3 + Math.max(0, 0.5 - squeeze) * 22 : 0);
        el("circle", { r, class: "body", fill: pcol(pi) }, inner);
        el("circle", { r: r - 4, class: "ring" }, inner);
        el("text", {}, inner).textContent = short(amt);
      });
    }
    newChips = new Set();
  }

  // ---------- the wheel ----------
  const SEG = 360 / G.WHEEL.length;
  let rotor = null, ball = null, spinAnim = null, wheelAngle = 0;
  function buildWheel() {
    const s = el("svg", { viewBox: "-102 -102 204 204", "aria-hidden": "true" });
    const defs = el("defs", {}, s);
    const grad = (id, stops) => { const g = el("radialGradient", { id }, defs); for (const [o, c] of stops) el("stop", { offset: o, "stop-color": c }, g); };
    grad("rwood", [["0.7", "var(--rwood2,#3a1d0b)"], ["0.86", "var(--rwood1,#8a4b1f)"], ["1", "var(--rwood2,#3a1d0b)"]]);
    grad("rgold", [["0", "#fff3c0"], ["0.5", "var(--rgold,#d8a930)"], ["1", "#7a5a10"]]);
    el("circle", { r: 101, fill: "url(#rwood)" }, s);
    el("circle", { r: 92, fill: "none", stroke: "url(#rgold)", "stroke-width": 1.6 }, s);
    el("circle", { r: 87, fill: "#1b0f08" }, s);
    rotor = el("g", {}, s);
    const pt = (r, a) => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)];
    G.WHEEL.forEach((n, i) => {
      const a0 = (i - 0.5) * SEG, a1 = (i + 0.5) * SEG;
      const [x0, y0] = pt(81, a0), [x1, y1] = pt(81, a1), [x2, y2] = pt(56, a1), [x3, y3] = pt(56, a0);
      const col = { red: "var(--rred,#b8202c)", black: "var(--rblack,#17151c)", green: "var(--rgreen,#1e8a4c)" }[G.colorOf(n)];
      el("path", { d: `M${x0} ${y0}A81 81 0 0 1 ${x1} ${y1}L${x2} ${y2}A56 56 0 0 0 ${x3} ${y3}Z`, fill: col, stroke: "var(--rgold,#d8a930)", "stroke-width": 0.7 }, rotor);
      const t = el("text", { x: 0, y: -74, transform: `rotate(${i * SEG})`, "text-anchor": "middle", "dominant-baseline": "central", fill: "#fff", "font-size": 8.4, "font-weight": 800 }, rotor);
      t.textContent = n;
    });
    el("circle", { r: 56, fill: "url(#rwood)", stroke: "url(#rgold)", "stroke-width": 1.4 }, rotor);
    el("circle", { r: 34, fill: "none", stroke: "url(#rgold)", "stroke-width": 1 }, rotor);
    for (let i = 0; i < 4; i++) {
      const g = el("g", { transform: `rotate(${i * 90 + 45})` }, rotor);
      el("rect", { x: -2.2, y: -38, width: 4.4, height: 38, rx: 2, fill: "url(#rgold)" }, g);
      el("circle", { cy: -40, r: 5, fill: "url(#rgold)" }, g);
    }
    el("circle", { r: 14, fill: "url(#rgold)" }, rotor);
    ball = el("circle", { r: 4.2, fill: "#f8f8f2", stroke: "#8a8a80", "stroke-width": 0.6 }, s);
    ball.style.filter = "drop-shadow(0 1.5px 1.5px rgba(0,0,0,.7))";
    ball.style.display = "none";
    $("#wheel").replaceChildren(s);
  }
  function putBall(angle, r) {
    ball.style.display = "";
    ball.setAttribute("cx", r * Math.sin(angle * Math.PI / 180));
    ball.setAttribute("cy", -r * Math.cos(angle * Math.PI / 180));
  }
  const spinMs = G.SPIN_MS - 1200; // the ball rests for a moment before the chips are paid
  const ease = (u) => 1 - Math.pow(1 - u, 3);
  function rest(n) {
    const i = G.WHEEL.indexOf(n);
    rotor.setAttribute("transform", `rotate(${wheelAngle})`);
    putBall(wheelAngle + i * SEG, 63);
  }
  function showNumber(n) {
    const b = $("#bigNum");
    b.hidden = false; b.className = "bignum " + G.colorOf(n); b.textContent = n;
  }
  // start (or join) the spin: elapsed = how long the wheel has been turning already
  function startSpin(n, elapsed) {
    stopSpin();
    const i = G.WHEEL.indexOf(n), from = wheelAngle, turns = 900, to = from + turns;
    const finish = () => { wheelAngle = to % 360; rest(n); showNumber(n); spinAnim = null; };
    $("#bigNum").hidden = true;
    if (calm() || elapsed >= spinMs - 200) { finish(); return; }
    $("#wheelBox").classList.add("big");
    $("#arena").scrollTo({ top: 0, behavior: "smooth" });
    if (elapsed < 600) sfx("roll");
    const t0 = performance.now() - elapsed;
    let lastPocket = null, lastTick = 0, drops = 0;
    spinAnim = { n };
    const frame = (now) => {
      if (!spinAnim) return;
      const u = Math.min(1, (now - t0) / spinMs);
      const w = from + turns * ease(u);
      rotor.setAttribute("transform", `rotate(${w})`);
      // relative to the wheel the ball runs backwards, slows down and settles into the number's pocket
      const k = Math.min(1, u / 0.86), rel = i * SEG + 360 * 9 * Math.pow(1 - k, 2.4);
      let r = 89;
      if (u > 0.56) {
        const d = Math.min(1, (u - 0.56) / 0.3);
        r = 89 - 26 * ease(d) + Math.abs(Math.sin(d * Math.PI * 4)) * 9 * (1 - d); // the hops over the frets
        const hop = Math.floor(d * 4);
        if (hop > drops && d < 1) { drops = hop; sfx("clack"); }
      }
      putBall(w + rel, r);
      const pocket = Math.floor(rel / (SEG * 2));
      if (pocket !== lastPocket && u < 0.86 && now - lastTick > 55) { lastTick = now; sfx("fret"); }
      lastPocket = pocket;
      if (u < 1) requestAnimationFrame(frame);
      else { finish(); sfx("clack"); buzz(40); }
    };
    requestAnimationFrame(frame);
    // a hidden tab draws no frames: end where the server is anyway
    spinAnim.t = setTimeout(() => { if (spinAnim && spinAnim.n === n) finish(); }, spinMs - elapsed + 400);
  }
  function stopSpin() {
    if (spinAnim) clearTimeout(spinAnim.t);
    spinAnim = null;
  }

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  function handleEvents(events, v) {
    if (!v) return;
    for (const ev of events || []) {
      if (ev.t === "bet") { newChips.add(ev.pi + ":" + ev.key); sfx("chip"); }
      if (ev.t === "rebet" || ev.t === "double") { for (const key in v.players[ev.pi].bets) newChips.add(ev.pi + ":" + key); sfx("chips"); }
      if (ev.t === "undo" || ev.t === "clear") sfx("back");
      if (ev.t === "ready") sfx("pop");
      if (ev.t === "skip") toast(`${v.players[ev.pi].name} setzt diese Runde aus.`);
      if (ev.t === "giveup") toast(ev.pi === v.me ? "Du bist vom Tisch aufgestanden." : `${v.players[ev.pi].name} steht vom Tisch auf.`);
      if (ev.t === "spin") { sfx("nomore"); buzz(20); }
      if (ev.t === "open") { sfx("turn"); }
      if (ev.t === "pay") {
        flyups = {};
        for (const w of ev.wins) flyups[w.pi] = w.back - w.stake;
        const mine = ev.wins.find((w) => w.pi === v.me);
        if (mine) {
          const net = mine.back - mine.stake, r = v.players[v.me].result;
          if (net > 0) { sfx(r && r.plein ? "plein" : "win"); buzz([40, 60, 40]); if (r && r.plein) confetti(); toast(`Gewonnen: +${net}`); }
          else if (!mine.back) sfx("lose");
          else sfx("chips");
          const p = v.players[v.me];
          Spieleabend.feat(p.streak >= 5, "strahne5");
          Spieleabend.feat(!!(r && r.plein), "plein");
          Spieleabend.feat(p.chips >= v.bank * 3, "dreifach");
        }
      }
    }
  }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, 0, a);
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      handleEvents(res.events, G.view(L, 0));
      store.set(K.local, L);
      render();
      scheduleBot();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }
  const canBet = () => !!V && V.phase === "bet" && V.me >= 0;
  function place(key) {
    if (!V) return;
    if (!canBet()) { toast(V.me < 0 ? "Du schaust zu." : "Nichts geht mehr, warte auf die nächste Runde."); return; }
    if (V.players[V.me].chips < chip) { toast("Dafür reichen deine Chips nicht."); sfx("bad"); return; }
    buzz(8);
    doAct({ t: "bet", key, amt: chip });
  }
  const quick = (t) => { if (canBet()) { buzz(10); doAct({ t }); } };

  // single player: the computers and the clock run in the browser (online the server does both)
  let botT = null, botKey = null;
  const held = () => !$("#menu").hidden || !!(window.Tutorial && Tutorial.held());
  function scheduleBot() {
    if (mode !== "local" || !L) return;
    const p = G.botPlan(L);
    if (!p) return;
    if (p.key === botKey && botT) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botT = null;
      if (mode !== "local" || !L) return;
      if (held()) { botKey = null; scheduleBot(); return; }
      const a = G.botMove(L, p.pi), res = a ? G.act(L, p.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, 0)); store.set(K.local, L); render(); }
      scheduleBot();
    }, p.delay);
  }
  setInterval(() => {
    if (mode !== "local" || !L) return;
    if (held()) { if (L.until && L.phase === "bet") L.until += 200; return; } // the clock waits while the menu or the tutorial is open
    const ev = G.tick(L);
    if (ev.length) { handleEvents(ev, G.view(L, 0)); store.set(K.local, L); render(); }
    scheduleBot();
  }, 200);

  // ---------- rendering ----------
  function showScreen(id) {
    for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id;
  }
  function render() {
    if (mode === "local" && L) {
      V = G.view(L, 0);
      showScreen("game");
      renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null;
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const stake = G.staked(p), fly = flyups[i];
    const meta = stake ? `Einsatz ${stake}` : p.streak > 1 ? `${p.streak}× in Folge` : p.bot ? "" : away ? "offline" : i === V.me ? "du" : "";
    return `<div class="plate${away ? " away" : ""}" data-seat="${i}" style="--pc:${pcol(i)}"><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${meta || ""}</span></span>` +
      `<span class="pscore">${p.chips}</span>` +
      (V.phase === "bet" && p.ready ? '<span class="ok" title="Fertig">✓</span>' : "") +
      (fly ? `<span class="flyup${fly < 0 ? " neg" : ""}">${fly > 0 ? "+" : ""}${fly}</span>` : "") + `</div>`;
  }

  let clockKey = null, lowT = null;
  function renderClock() {
    const bar = $("#clock");
    const key = `${V.rid}:${V.round}:${V.phase}`;
    bar.style.visibility = V.phase === "bet" ? "" : "hidden";
    if (key === clockKey) return;
    clockKey = key; bar.classList.remove("low"); clearTimeout(lowT);
    const i = bar.firstElementChild;
    i.getAnimations().forEach((a) => a.cancel());
    if (V.phase !== "bet") return;
    i.animate([{ transform: `scaleX(${V.left / (V.time * 1000)})` }, { transform: "scaleX(0)" }], { duration: V.left, fill: "forwards" });
    lowT = setTimeout(() => { if (clockKey !== key) return; bar.classList.add("low"); sfx("tick"); }, Math.max(0, V.left - 7000));
  }

  let shownSpin = null, plateKey = "";
  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    if (!rotor) buildWheel();
    const phtml = V.players.map((_, i) => plateHTML(i)).join("");
    if (phtml !== plateKey) { plateKey = phtml; $("#plates").innerHTML = phtml; }
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b>/${V.spins}`;
    renderClock();
    renderChips();

    // the wheel
    const spinKey = `${V.rid}:${V.round}`;
    if (V.phase === "spin") {
      if (shownSpin !== spinKey) { shownSpin = spinKey; startSpin(V.result, G.SPIN_MS - V.left); }
    } else {
      $("#wheelBox").classList.remove("big");
      if (V.phase === "bet") { stopSpin(); $("#bigNum").hidden = true; flyups = {}; }
      else if (V.result != null && !spinAnim) { if (shownSpin !== spinKey) { shownSpin = spinKey; rest(V.result); } showNumber(V.result); }
    }
    // the number is only listed once the chips are paid
    const hist = V.history.map((n) => `<b class="${G.colorOf(n)}">${n}</b>`).join("");
    if ($("#history").dataset.k !== hist) { $("#history").dataset.k = hist; $("#history").innerHTML = hist; }

    const lmEl = $("#lastMove"), lines = V.phase === "spin" ? ["Nichts geht mehr."] : V.log.slice(-1), lmKey = lines.join("\n");
    if (lmEl.dataset.k !== lmKey) { lmEl.dataset.k = lmKey; lmEl.innerHTML = lines.map((l) => `<div>${esc(l)}</div>`).join(""); }

    // dock
    const me = V.me >= 0 ? V.players[V.me] : null, betting = canBet(), stake = me ? G.staked(me) : 0;
    let who = me ? `Chips ${me.chips}${stake ? ` · Einsatz ${stake}` : ""}` : "Du schaust zu", hint = "";
    if (V.phase === "bet") hint = !me ? "Die anderen setzen." : me.ready ? "Warte auf die anderen …" : stake ? "Tippe auf „Drehen“, wenn du fertig bist." : "Chip wählen, dann auf den Tisch tippen.";
    else if (V.phase === "spin") hint = "Die Kugel läuft …";
    else if (V.phase === "pay" && me && me.result) hint = me.result.net > 0 ? `Gewonnen: +${me.result.net}` : me.result.net < 0 ? `Verloren: ${me.result.net}` : "Einsatz zurück.";
    else if (V.phase === "pay") hint = "Ausgezahlt.";
    else hint = "Spiel vorbei.";
    $("#whoName").textContent = who;
    $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", betting && !me.ready);
    const dhtml = G.DENOMS.map((d) => `<button type="button" class="denom" data-chip="${d}" style="--dc:${DCOL[d]}" aria-pressed="${d === chip}" aria-label="Chip ${d}"${me && me.chips < d ? " disabled" : ""}>${d}</button>`).join("");
    if ($("#denoms").dataset.k !== dhtml) { $("#denoms").dataset.k = dhtml; $("#denoms").innerHTML = dhtml; }
    $("#undoBtn").disabled = $("#clearBtn").disabled = !betting || !stake;
    $("#rebetBtn").disabled = !betting || !!stake || !me.canRebet;
    $("#doubleBtn").disabled = !betting || !stake || me.chips < stake;
    $("#spinBtn").hidden = V.phase === "roundEnd";
    $("#spinBtn").disabled = !betting || me.ready;
    $("#spinBtn").textContent = stake || !betting ? "Drehen" : "Aussetzen";
    $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = betting ? "<kbd>Leertaste</kbd> drehen · <kbd>Z</kbd> zurück · <kbd>R</kbd> wiederholen · <kbd>D</kbd> verdoppeln" : "";

    $("#roundEnd").hidden = V.phase !== "roundEnd" || peek;
    if (V.phase === "roundEnd") {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`, w = V.last.winners;
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (w.length && (V.me < 0 || w.includes(V.me))) setTimeout(() => { confetti(); sfx("win"); }, 700);
        else setTimeout(() => sfx("lose"), 700);
      }
    }
  }

  $("#spinBtn").addEventListener("click", () => quick("ready"));
  $("#undoBtn").addEventListener("click", () => quick("undo"));
  $("#clearBtn").addEventListener("click", () => quick("clear"));
  $("#rebetBtn").addEventListener("click", () => quick("rebet"));
  $("#doubleBtn").addEventListener("click", () => quick("double"));
  $("#denoms").addEventListener("click", (e) => { const b = e.target.closest("[data-chip]"); if (!b) return; chip = +b.dataset.chip; store.set(K.chip, chip); sfx("chip"); if (V) renderGame(); });
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, button") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (open || $("#game").hidden || !$("#roundEnd").hidden || !canBet()) return;
    const k = e.key.toLowerCase();
    const t = k === " " ? "ready" : k === "z" ? "undo" : k === "r" ? "rebet" : k === "d" ? "double" : null;
    if (t) { e.preventDefault(); quick(t); }
  });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = pi >= 0 ? document.querySelector(`#plates [data-seat="${pi}"]`) : $("#dock");
    if (!host) return;
    const b = document.createElement("span");
    b.className = "bubble" + (e.length > 3 ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b);
    setTimeout(() => b.remove(), 2800);
    sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-e]"); if (!b) return;
    $("#reactBar").hidden = true;
    wsSend({ t: "react", e: b.dataset.e });
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  function scoreList(box, winners) {
    box.innerHTML = V.players.map((p, i) => [p, i]).sort((a, b) => b[0].chips - a[0].chips).map(([p, i]) =>
      `<li class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${i === V.me ? " (du)" : ""}<small>${p.best > 1 ? `beste Serie ${p.best}×` : ""}</small></span><b>${p.chips}</b></li>`).join("");
  }
  function renderRoundEnd() {
    const last = V.last, w = last.winners;
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = !w.length ? "Die Bank gewinnt!" : w.length > 1 ? `${w.map((i) => V.players[i].name).join(" und ")} gewinnen!` : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`}!`;
    $("#reText").textContent = `Nach ${V.round} Runden.` + (V.players.length === 1 ? ` Gestartet mit ${V.bank} Chips, übrig sind ${last.chips[0]}.` : "");
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: true, next: "Nochmal" });
  }

  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("roulette", key, { won: V.last.winners.includes(i), online: mode === "online" });
  }

  function segHTML(items, cur) {
    return items.map(([v, a]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}</button>`).join("");
  }
  function renderHome() {
    LOOK.render();
    $("#myAvatar").textContent = myAvatar;
    for (const b of document.querySelectorAll("#modeTabs button")) b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    $("#onlinePanel").hidden = tab !== "online" || !webHost;
    $("#onlineOff").hidden = tab !== "online" || webHost;
    const sh = $("#serverHint");
    sh.hidden = serverState === "ok";
    sh.textContent = serverState === "checking" ? "Suche den Spiel-Server …"
      : "Unter dieser Adresse antwortet kein Spiel-Server. Du kannst es trotzdem versuchen, „Einzelspieler“ geht immer.";
    $("#localPanel").hidden = tab !== "local";
    $("#spinsLocal").innerHTML = segHTML(SPINS, spinsLocal);
    $("#bankLocal").innerHTML = segHTML(BANKS, bankLocal);
    $("#timeLocal").innerHTML = segHTML(TIMES, timeLocal);
    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(", ")} · Runde ${saved.round}`;
    HOME.render();
  }

  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined() { mode = "online"; wake(); },
      room(m) { R = m; mode = "online"; if (m.view) handleEvents(m.events, m.view); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() {},
      left() { R = null; mode = null; stopSpin(); }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "roulette",
    early: (V) => ({ part: (V.round - (V.phase === "bet" ? 1 : 0)) / V.spins, score: V.players.map((p) => p.chips + (V.phase === "bet" ? Object.values(p.bets).reduce((n, x) => n + x, 0) : 0)), show: (i) => V.players[i].chips + (V.phase === "bet" ? Object.values(V.players[i].bets).reduce((n, x) => n + x, 0) : 0) + " Chips" }),
    renderSettings(host) {
      for (const [id, items, cur] of [["#spinsOnline", SPINS, R.spins], ["#bankOnline", BANKS, R.bank], ["#timeOnline", TIMES, R.time]]) {
        const box = $(id), k = cur + ":" + host;
        if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = segHTML(items, cur); for (const b of box.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `Runde ${V.round} von ${V.spins}. Wer am Ende die meisten Chips hat, gewinnt.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { L = G.newGame(L.players, L); peek = false; shownSpin = null; store.set(K.local, L); render(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; clearTimeout(botT); botT = null; stopSpin(); render(); })
        );
      },
      player(box) {
        if (V && V.phase === "bet" && V.me >= 0) box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: () => false // nobody waits on one player: the betting clock runs out by itself
    }
  });
  function wsSend(m) { return UI.send(m); }

  Spieleabend.avatarPicker();

  // ---------- start screen ----------
  const SETTINGS = [["spins", (v) => (spinsLocal = v)], ["bank", (v) => (bankLocal = v)], ["time", (v) => (timeLocal = v)]];
  for (const [key, set] of SETTINGS) {
    $(`#${key}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
    $(`#${key}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; set(+b.dataset.v); store.set(K[key], +b.dataset.v); renderHome(); });
  }
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });

  $("#myName").value = store.get(K.me) || "";
  $("#myName").addEventListener("input", (e) => store.set(K.me, e.target.value));
  $("#joinCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
  const myName = () => {
    const n = $("#myName").value.trim();
    if (!n) { toast("Bitte gib zuerst deinen Namen ein."); $("#myName").focus(); }
    return n;
  };
  function join() {
    const n = myName(); if (!n) return;
    const code = $("#joinCode").value.trim();
    if (code.length !== 4) { toast("Der Raum-Code hat 4 Buchstaben."); $("#joinCode").focus(); return; }
    store.del(K.online);
    wsSend({ t: "join", code, name: n, avatar: myAvatar });
  }
  $("#joinBtn").addEventListener("click", join);
  $("#joinCode").addEventListener("keydown", (e) => { if (e.key === "Enter") join(); });
  $("#createBtn").addEventListener("click", () => {
    const n = myName(); if (!n) return;
    store.del(K.online);
    wsSend({ t: "create", name: n, spins: spinsLocal, bank: bankLocal, time: timeLocal, avatar: myAvatar });
  });

  function startLocal(state) {
    L = state; mode = "local"; peek = false; shownSpin = null; clockKey = null;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const players = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(players, { spins: spinsLocal, bank: bankLocal, time: timeLocal }));
  });
  $("#resumeBtn").addEventListener("click", () => {
    const s = store.get(K.local); if (!s) return render();
    if (s.until && s.phase === "bet") s.until = Date.now() + s.time * 1000;
    startLocal(s);
  });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { store.del(K.local); L = null; mode = null; clearTimeout(botT); botT = null; render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (mode) wake();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("roulette-server", "roulette").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
