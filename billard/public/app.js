// Billard UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.BillardGame, P = window.BillardPhysics, BT = window.BillardTable;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !window.BillardTable) {
    let tried = false;
    try { tried = sessionStorage.getItem("billard.reloaded") === "1"; sessionStorage.setItem("billard.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("billard.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "billard.v1", online: "billard.online", me: "billard.me", goal: "billard.goal", kind: "billard.kind", aid: "billard.aid", level: "billard.level",
    sound: "billard.sound", avatar: "billard.avatar", look: "billard.look" };
  const store = Spieleabend.store;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });

  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const KINDS = Object.entries(G.KINDS).map(([v, name]) => [+v, name]), AIDS = Object.entries(G.AIDS).map(([v, name]) => [+v, name]);
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]).sort((x, y) => (x[0] || 9) - (y[0] || 9)); // "Zufällig" (0) last
  const GOALS = [[1, "Eine Runde"], [2, "Bis 2 Siege"], [3, "Bis 3 Siege"], [5, "Bis 5 Siege"]];

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // round over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "billard.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  const pick = (key, norm, def) => { const v = store.get(key); return norm(v == null ? def : v); };
  let goalLocal = pick(K.goal, G.normGoal, 1), kindLocal = pick(K.kind, G.normKind, 8), aidLocal = pick(K.aid, G.normAid, 1), levelLocal = pick(K.level, G.normLevel, 2);
  let lastTurn = null, lastCur = null, confettiFor = null;

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  // the human sits at index 0 when playing alone, online it is your seat
  const canPlay = () => !!V && V.phase === "play" && V.cur >= 0 && V.cur === V.me;
  const pname = (i) => (i === V.me ? "Du" : V.players[i].name);
  const { toast, confetti, showBubble } = Spieleabend;

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      hit: (v) => { const a = Math.min(1, v / 4); noise(0, 0.03, 0.08 + 0.5 * a, 5200); tone(1500 + 900 * a, 0, 0.035, "sine", 0.03 + 0.16 * a, 900); },
      rail: (v) => { const a = Math.min(1, v / 4); noise(0, 0.09, 0.05 + 0.4 * a, 420); tone(120, 0, 0.09, "sine", 0.04 + 0.14 * a, 70); },
      pot: () => { noise(0, 0.12, 0.3, 700); tone(210, 0, 0.12, "triangle", 0.14, 95); tone(150, 0.14, 0.12, "sine", 0.12, 70); },
      cue: (p) => { noise(0, 0.03, 0.12 + 0.4 * p, 2400); tone(430, 0, 0.05, "triangle", 0.06 + 0.12 * p, 190); },
      tick: () => tone(900, 0, 0.02, "sine", 0.03),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- what the server or the engine reports ----------
  // Every news is a pair of events and the table afterwards. A shot is played as a film first (the same physics as on the server, from the
  // same start), only then the new table counts: nobody reads the result before the balls have stopped.
  const news = [];          // waiting pairs { events, view }
  let film = null;          // the shot that is running on the screen
  const busy = () => !!film || news.length > 0;

  function receive(events, view) {
    const shot = (events || []).find((e) => e.t === "shot"), item = { events: events || [], view, shot };
    if (film && film.own && !film.item && !film.dropped) { // my own shot runs already: this may be the answer to it
      if (view.shots === film.shots && view.rid === film.rid && view.phase === "play" && !item.events.length) return; // older than my shot
      if (shot || view.shots !== film.shots || view.rid !== film.rid) { film.item = item; if (film.done) finish(); return; }
    }
    if (V && view.rid !== V.rid && !shot && !item.events.length) dropFilm(); // somebody started the next round while I was still watching
    news.push(item);
    pump();
  }
  function pump() {
    while (!film && news.length) {
      const it = news.shift();
      // far behind (hidden tab, very fast computers): no film for what is long over
      if (it.shot && !document.hidden && news.filter((n) => n.shot).length < 2 && V && V.balls && !$("#game").hidden) startFilm(it.shot, it);
      else show(it);
    }
  }
  function show(it) {
    V = it.view;
    handleEvents(it.events, V);
    render();
  }
  function dropFilm() { film = null; news.length = 0; }

  function handleEvents(events, v) {
    for (const ev of events) {
      const who = ev.pi != null && v.players[ev.pi] ? v.players[ev.pi].name : "", mine = ev.pi === v.me;
      if (ev.t === "shot") {
        if (ev.foul) {
          toast(`${mine ? "Foul!" : `Foul von ${who}!`} ${ev.foul}${v.phase === "play" && v.hand === "any" && canPlay() ? " Leg die Weiße, wohin du willst." : ""}`);
          sfx("bad"); if (mine) buzz([30, 40, 30]);
        }
        if (ev.spot) { born[ev.spot] = performance.now(); if (!ev.foul) toast(`Die ${ev.spot} kommt zurück auf den Tisch.`); }
        if (ev.pots.includes(0)) born[0] = performance.now();
      }
      if (ev.t === "group") {
        const my = v.me >= 0 && v.players[v.me].side === ev.side, g = v.me < 0 || my ? ev.g : ev.g === "v" ? "h" : "v";
        if (v.me >= 0) toast(`Du spielst ${G.GROUPS[g]}.`); else toast(`${v.players.find((p) => p.side === ev.side).name} spielt ${G.GROUPS[g]}.`);
      }
      if (ev.t === "giveup") toast(mine ? "Du hast aufgegeben." : `${who} gibt auf.`);
      if (ev.t === "skip") toast(mine ? "Du wurdest übersprungen." : `${who} wird übersprungen.`);
      if (ev.t === "end") setTimeout(() => sfx("win"), 300);
    }
  }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, a.t === "next" ? 0 : L.cur, a); // between rounds nobody is on turn (cur is -1): the human sits at seat 0
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      store.set(K.local, L);
      receive(res.events, G.view(L, 0));
      scheduleBot();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // the computer in single player (online the server moves it)
  let botT = null;
  function scheduleBot() {
    clearTimeout(botT);
    const plan = mode === "local" && L ? G.botPlan(L) : null;
    if (!plan) return;
    botT = setTimeout(() => {
      const now = mode === "local" && L ? G.botPlan(L) : null;
      if (!now) return;
      if (now.key !== plan.key || busy() || !$("#menu").hidden || (window.Tutorial && Tutorial.held())) { scheduleBot(); return; } // paused while balls roll, the menu or an explaining card is open
      const a = G.botMove(L, now.pi), res = a ? G.act(L, now.pi, a) : null;
      if (res && res.ok) { store.set(K.local, L); receive(res.events, G.view(L, 0)); }
      scheduleBot();
    }, busy() ? 500 : Math.min(plan.delay, 1600));
  }

  // ---------- the table ----------
  const cv = $("#table"), T = BT(cv), power = $("#power"), wheel = $("#wheel"), spinBtn = $("#spinBtn"), spinPop = $("#spinPop"), spinBall = $("#spinBall");
  const ori = [];           // how every ball is turned
  const born = {};          // balls that just came back: when
  let aim = null;           // my stroke: { key, dx, dy, p, sx, sy, at: [x, y] | null (the white in my hand) }
  let far = null;           // the stroke of the person on turn, as it arrives: { v, cur }
  let drag = null;          // what the pointer holds: { id, what: "pull" | "turn" | "white" | "power" | "wheel", … }
  let mouseHold = null;     // where the mouse stood when the keys took over the aim
  let raf = 0, lastT = 0;

  const canAim = () => canPlay() && !film && !news.length;
  const rnd6 = (v) => Math.round(v * 1e6) / 1e6;
  function restOri(n) { // numbers up, each one a little askew
    const a = Math.sin(n * 12.9898) * 0.5, b = Math.cos(n * 78.233) * 0.22, c = Math.sin(n * 39.425) * 0.22;
    return BT.mul(T.upright(), BT.mul(BT.turn(0, 0, 1, a), BT.mul(BT.turn(1, 0, 0, b), BT.turn(0, 1, 0, c))));
  }
  function wakeUp() { if (!raf && !document.hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }

  // my stroke starts out pointing at the nearest ball I have to hit
  function prepareAim() {
    if (!canAim()) { if (aim && !canPlay()) aim = null; return; }
    const key = `${V.rid}:${V.turn}:${V.shots}`;
    if (aim && aim.key === key) return;
    const at = V.hand ? V.balls[0].slice() : null, w = V.balls[0];
    let to = [P.FOOT, P.H / 2], best = Infinity;
    if (!V.brk) for (const n of V.aims) { const b = V.balls[n], d = Math.hypot(b[0] - w[0], b[1] - w[1]); if (d < best) { best = d; to = b; } }
    const l = Math.hypot(to[0] - w[0], to[1] - w[1]) || 1;
    aim = { key, dx: (to[0] - w[0]) / l, dy: (to[1] - w[1]) / l, p: 0, sx: 0, sy: 0, at };
    mouseHold = null;
    if (drag) drag = null;
    paintSpin(); paintPower(0);
  }
  const white = () => (aim && aim.at) || V.balls[0];
  function setDir(dx, dy) { const l = Math.hypot(dx, dy); if (l < 1e-6) return; aim.dx = dx / l; aim.dy = dy / l; sendAim(); wakeUp(); }
  function rotate(a) { const c = Math.cos(a), s = Math.sin(a); setDir(aim.dx * c - aim.dy * s, aim.dx * s + aim.dy * c); }
  function aimAt(px, py) { const [x, y] = T.toTable(px, py), w = white(); if (Math.hypot(x - w[0], y - w[1]) > P.R * 0.8) setDir(x - w[0], y - w[1]); }
  function setPower(p) { aim.p = Math.max(0, Math.min(1, p)); paintPower(aim.p); sendAim(); wakeUp(); }
  function setSpin(x, y) { const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (l < 0.12) x = y = 0; aim.sx = x; aim.sy = y; paintSpin(); sendAim(); }
  function paintPower(p) { power.classList.toggle("set", p > 0.02); power.style.setProperty("--p", p.toFixed(3)); power.setAttribute("aria-valuenow", Math.round(p * 100)); }
  function paintSpin() { for (const b of [spinBtn, spinBall]) { b.style.setProperty("--sx", (aim ? aim.sx : 0).toFixed(3)); b.style.setProperty("--sy", (aim ? aim.sy : 0).toFixed(3)); } }

  // the others watch me aim (a few messages a second, only when something changed)
  let sentAt = 0, sentT = 0;
  function sendAim() {
    if (mode !== "online" || sentT) return;
    sentT = setTimeout(() => {
      sentT = 0; sentAt = Date.now();
      if (!aim || !canAim()) return;
      const w = white();
      wsSend({ t: "aim", v: [rnd6(aim.dx), rnd6(aim.dy), rnd6(aim.p), rnd6(aim.sx), rnd6(aim.sy), w[0], w[1]] });
    }, Math.max(0, 140 - (Date.now() - sentAt)));
  }

  function shoot() {
    if (!aim || !canAim()) return;
    const a = { t: "shot", dx: rnd6(aim.dx), dy: rnd6(aim.dy), p: rnd6(aim.p), sx: rnd6(aim.sx), sy: rnd6(aim.sy) };
    if (aim.at) { a.x = aim.at[0]; a.y = aim.at[1]; }
    buzz(15);
    if (mode === "online") { // the film starts at once, the server's answer joins it
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); setPower(0); return; }
      const from = V.balls.map((b) => (b ? b.slice() : null)), l = Math.sqrt(a.dx * a.dx + a.dy * a.dy);
      if (aim.at) from[0] = aim.at.slice();
      startFilm({ from, shot: { dx: a.dx / l, dy: a.dy / l, p: a.p, sx: a.sx, sy: a.sy }, pi: V.me }, null);
    } else if (!doAct(a)) setPower(0);
  }

  // ---------- the film of a shot ----------
  function startFilm(ev, item) {
    const own = V && ev.pi === V.me, who = V && V.players[ev.pi], f = far && V && far.cur === V.cur ? far.v : null, d = ev.shot;
    film = {
      own: own && !item, item, rid: V.rid, shots: V.shots, sim: P.create(ev.from, d), shot: d, white: ev.from[0].slice(), drops: [], done: false, t: 0, acc: 0, rolled: false,
      // the swing: mine is over at once, the others and the computer take theirs so everybody sees it coming
      intro: own ? 90 : who && who.bot ? G.INTRO - 100 : 450, pull0: own ? (aim ? aim.p : 0) : f ? f[2] : 0,
      ang0: own ? 0 : f ? Math.atan2(f[0] * d.dy - f[1] * d.dx, f[0] * d.dx + f[1] * d.dy) : 0.55
    };
    aim = null; far = null; drag = null;
    spinPop.hidden = true;
    paintPower(0);
    renderDock();
    wakeUp();
  }
  function finish() { // the balls lie still and the answer is here
    const it = film.item;
    film = null;
    if (it) show(it); else render();
    pump();
    wakeUp();
  }
  function stepFilm(ms) {
    const f = film, rate = 1 + news.filter((n) => n.shot).length * 2;
    f.t += ms * rate;
    if (f.t < f.intro) return;
    if (!f.rolled) { f.rolled = true; f.acc = 0; sfx("cue", f.shot.p); }
    else f.acc += ms * rate / 1000;
    const S = f.sim; let loud = null, bump = 0, pots = 0;
    f.acc = Math.min(f.acc, 0.25 * rate);
    while (f.acc >= P.DT && S.moving) {
      f.acc -= P.DT;
      P.step(S);
      for (let i = 0; i < S.n; i++) if (S.on[i] && (S.rx[i] || S.ry[i] || S.s[i])) {
        const w = Math.hypot(S.rx[i], S.ry[i], S.s[i]) / P.R;
        if (w > 0.01) ori[i] = BT.mul(BT.turn(S.ry[i], -S.rx[i], S.s[i], w * P.DT), ori[i] || restOri(i));
      }
      for (const e of S.ev) {
        if (e.k === "hit") loud = Math.max(loud || 0, e.v);
        else if (e.k === "rail") bump = Math.max(bump, e.v);
        else { pots++; f.drops.push({ n: e.a, x: S.x[e.a], y: S.y[e.a], hole: P.POCKETS[e.p], t: f.t }); }
      }
      S.ev.length = 0;
    }
    if (loud > 0.05) sfx("hit", loud);
    if (bump > 0.15) sfx("rail", bump);
    if (pots) { sfx("pot"); buzz(12); }
    if (S.moving) return;
    if (!f.still) { // everything lies: the numbers turn up again
      f.still = f.t; f.turn = ori.map((M, n) => (M && S.on[n] ? turnTo(M, restOri(n)) : null));
    }
    const u = Math.min(1, (f.t - f.still) / 380), e = u * u * (3 - 2 * u);
    f.turn.forEach((q, n) => { if (q) ori[n] = u < 1 ? BT.mul(BT.turn(q.x, q.y, q.z, q.a * e), q.M) : restOri(n); });
    if (u < 1 || f.drops.some((d) => f.t - d.t < 260)) return;
    f.done = true;
    if (f.item) return finish();
    if (f.dropped || f.t - f.still > 6000) { film = null; if (R && R.view) V = R.view; render(); pump(); } // no answer: back to what the server knows
  }
  function turnTo(M, Z) { // the turn that takes M to Z: axis and angle
    const D = BT.mul(Z, [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]), c = Math.max(-1, Math.min(1, (D[0] + D[4] + D[8] - 1) / 2));
    let x = D[7] - D[5], y = D[2] - D[6], z = D[3] - D[1];
    if (Math.hypot(x, y, z) < 1e-4) { x = 1; y = 0; z = 0; }
    return { M, x, y, z, a: Math.acos(c) };
  }

  function frame(now) {
    raf = 0;
    if ($("#game").hidden || !V) return;
    const ms = lastT ? Math.min(100, now - lastT) : 16;
    lastT = now;
    if (film) stepFilm(ms);
    if (!V) return;
    draw(now, ms);
    const back = Object.keys(born).some((n) => now - born[n] < 500);
    if (raf) return; // somebody asked for the next picture already: never two loops side by side
    if (film || back || (aim && aim.at && canAim()) || (far && far.moving)) raf = requestAnimationFrame(frame); else lastT = 0;
  }
  function draw(now, ms) {
    const balls = [], sc = { balls };
    const put = (n, x, y, size, alpha) => balls.push({ n, x, y, M: ori[n] || (ori[n] = restOri(n)), size: size == null ? 1 : size, alpha: alpha == null ? 1 : alpha });
    if (film) {
      const S = film.sim, f = film;
      for (const d of f.drops) { const u = Math.min(1, (f.t - d.t) / 240); if (u < 1) put(d.n, d.x + (d.hole.x - d.x) * u, d.y + (d.hole.y - d.y) * u, 1 - 0.4 * u, 1 - u * u); }
      for (let i = 0; i < S.n; i++) if (S.on[i]) put(i, S.x[i], S.y[i]);
      const after = f.t - f.intro;
      if (after < 260) { // turn to the line, pull back, strike
        const u = Math.min(1, Math.max(0, f.t / f.intro)), full = 0.12 + 0.88 * f.shot.p;
        const a = f.ang0 * Math.pow(1 - Math.min(1, u / 0.5), 2), c = Math.cos(a), s = Math.sin(a), long = f.intro > 200;
        const back = !long ? f.pull0 * (1 - u) : u < 0.5 ? f.pull0 * (1 - u / 0.5) + 0.03 : u < 0.86 ? 0.03 + full * (1 - Math.pow(1 - (u - 0.5) / 0.36, 2)) : (0.03 + full) * (1 - (u - 0.86) / 0.14);
        sc.cue = { x: f.white[0], y: f.white[1], dx: f.shot.dx * c + f.shot.dy * s, dy: f.shot.dy * c - f.shot.dx * s, pull: after > 0 ? -0.06 * Math.min(1, after / 60) * f.shot.p : back, alpha: after > 0 ? 1 - after / 260 : long ? Math.min(1, u * 5) : 1 };
      }
      return T.draw(sc);
    }
    const mine = canAim() && aim, f = !mine && far && far.cur === V.cur ? far : null;
    if (f) { // glide to the last message
      const q = Math.min(1, ms / 110); let d = 0;
      f.v = f.v.map((x, i) => { const n = x + (f.to[i] - x) * q; d = Math.max(d, Math.abs(f.to[i] - n)); return n; });
      f.moving = d > 1e-4;
    }
    const w = mine ? white() : f ? [f.v[5], f.v[6]] : V.balls[0];
    V.balls.forEach((b, n) => {
      if (!b) return;
      const u = born[n] ? Math.min(1, (now - born[n]) / 350) : 1;
      put(n, n ? b[0] : w[0], n ? b[1] : w[1], 1 + (1 - u) * 0.7, u);
    });
    if (V.phase === "play") {
      const s = mine ? aim : f ? { dx: f.v[0], dy: f.v[1], p: f.v[2] } : null;
      if (s) {
        const B = V.balls.slice(); B[0] = null;
        const l = Math.hypot(s.dx, s.dy) || 1, dx = s.dx / l, dy = s.dy / l, hit = P.aim(B, w[0], w[1], dx, dy);
        sc.aim = { x: w[0], y: w[1], dx, dy, line: V.aid, hit, bad: V.aid > 0 && !!hit.hit && !V.aims.includes(hit.hit) && !(V.brk && V.kind === 8) };
        sc.cue = { x: w[0], y: w[1], dx, dy, pull: s.p };
      }
      if (mine) { sc.targets = V.brk || (V.kind === 8 && V.aims.length > 7) ? null : V.aims; sc.hand = V.hand; if (aim.at && !(drag && drag.what === "pull")) sc.ring = { x: w[0], y: w[1] }; }
    }
    T.draw(sc);
  }

  function layoutTable() {
    const a = $("#arena"), w = a.clientWidth, h = a.clientHeight;
    if ($("#game").hidden || !w || !h) return;
    const big = w > 760 && h > 460, pw = power.offsetWidth || 44, gap = big ? 18 : 8;
    // the table and the power bar are one block in the middle
    const box = T.layout(w, h, { right: pw + gap, left: big ? pw + gap : 0, pad: big ? 14 : h < 460 ? 5 : 8 });
    if (layoutTable.up !== box.up) { layoutTable.up = box.up; if (!film) ori.length = 0; }
    const ph = Math.min(box.h, big ? 620 : 560);
    power.style.left = Math.min(w - pw - 6, box.x + box.w + gap) + "px"; power.style.top = box.y + (box.h - ph) / 2 + "px"; power.style.height = ph + "px";
    power.style.setProperty("--ph", ph + "px");
    wakeUp();
  }
  if (window.ResizeObserver) new ResizeObserver(layoutTable).observe($("#arena")); else addEventListener("resize", layoutTable);
  new MutationObserver(wakeUp).observe(document.documentElement, { attributes: true, attributeFilter: ["data-table", "data-cb"] });

  // ---------- pointer: aim, pull, move the white ----------
  const at = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const nearWhite = (x, y, touch) => { const w = white(), [sx, sy] = T.toScreen(w[0], w[1]); return Math.hypot(x - sx, y - sy) < Math.max(P.R * T.k * 1.6, touch ? 30 : 16); };
  function refuse() {
    if (!V || V.phase !== "play" || busy()) return;
    toast(V.me < 0 ? "Du schaust zu." : `Warte, ${V.players[V.cur].name} ist dran.`);
  }
  cv.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || drag) return;
    if (!canAim() || !aim) { refuse(); return; }
    const [x, y] = at(e), touch = e.pointerType !== "mouse";
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (aim.at && nearWhite(x, y, touch)) {
      const w = T.toScreen(aim.at[0], aim.at[1]);
      drag = { id: e.pointerId, what: "white", ox: w[0] - x, oy: w[1] - y, touch, y0: y };
      sfx("tick"); buzz(8);
    } else if (touch) drag = { id: e.pointerId, what: "turn", x, y, x0: x, y0: y, moved: false };
    else { if (!mouseHold) aimAt(x, y); drag = { id: e.pointerId, what: "pull", x, y, moved: false }; }
    e.preventDefault();
  });
  cv.addEventListener("pointermove", (e) => {
    const [x, y] = at(e);
    if (!drag) {
      if (e.pointerType !== "mouse" || !canAim() || !aim) return;
      cv.classList.toggle("grab", !!aim.at && nearWhite(x, y, false));
      if (mouseHold) { if (Math.hypot(x - mouseHold[0], y - mouseHold[1]) < 14) return; mouseHold = null; }
      if (!cv.classList.contains("grab")) aimAt(x, y);
      return;
    }
    if (e.pointerId !== drag.id || !aim) return;
    if (drag.what === "white") {
      const lift = drag.touch ? Math.min(T.k * P.R * 1.6, Math.abs(y - drag.y0) * 0.5) : 0; // the finger must not hide the ball
      let [tx, ty] = T.toTable(x + drag.ox, y + drag.oy - lift);
      tx = Math.max(P.R + 0.002, Math.min(V.hand === "break" ? P.HEAD : P.W - P.R - 0.002, tx)); ty = Math.max(P.R + 0.002, Math.min(P.H - P.R - 0.002, ty));
      aim.at = P.nearest(V.balls, tx, ty, V.hand === "break");
      drag.moved = true;
      sendAim(); wakeUp();
    } else if (drag.what === "turn") {
      if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 6) return;
      if (!drag.moved) { drag.moved = true; drag.x = x; drag.y = y; return; }
      // the line turns with the finger around the white; close to it the finger counts as if it were further away
      const w = white(), [cx, cy] = T.toScreen(w[0], w[1]), rx = drag.x - cx, ry = drag.y - cy, r = Math.hypot(rx, ry) || 1, far = Math.max(r, T.k * 0.45);
      rotate(((x - drag.x) * -ry + (y - drag.y) * rx) / r / far);
      drag.x = x; drag.y = y;
    } else if (drag.what === "pull") {
      const o = T.toScreen(0, 0), d = T.toScreen(aim.dx, aim.dy), back = -((x - drag.x) * (d[0] - o[0]) + (y - drag.y) * (d[1] - o[1])) / T.k;
      if (Math.hypot(x - drag.x, y - drag.y) > 5) drag.moved = true;
      setPower((back - 4) / Math.min(300, Math.max(150, T.k * 0.6)));
    }
  });
  function letGo(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!aim) return;
    if (d.what === "turn" && !d.moved && !cancelled) aimAt(d.x0, d.y0);
    if (d.what === "pull" || d.what === "power") {
      power.classList.remove("hold");
      if (!cancelled && aim.p > 0.02) shoot();
      else { if (d.what === "pull" && !d.moved && !cancelled && !store.get("billard.pulltip")) { store.set("billard.pulltip", 1); toast("Maustaste halten, zurückziehen und loslassen."); } setPower(0); }
    }
    if (d.what === "white") sfx("tick");
    wakeUp();
  }
  for (const el of [cv, power, wheel]) {
    el.addEventListener("pointerup", (e) => letGo(e, false));
    el.addEventListener("pointercancel", (e) => letGo(e, true));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  power.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || drag) return;
    if (!canAim() || !aim) { refuse(); return; }
    try { power.setPointerCapture(e.pointerId); } catch (err) {}
    drag = { id: e.pointerId, what: "power", y: e.clientY }; power.classList.add("hold");
    if (aim.p) setPower(0);
    e.preventDefault();
  });
  power.addEventListener("pointermove", (e) => { if (drag && drag.what === "power" && e.pointerId === drag.id && aim) setPower((e.clientY - drag.y - 6) / (Math.min(power.offsetHeight, 460) * 0.72)); });
  wheel.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || drag) return;
    if (!canAim() || !aim) { refuse(); return; }
    try { wheel.setPointerCapture(e.pointerId); } catch (err) {}
    drag = { id: e.pointerId, what: "wheel", x: e.clientX };
    e.preventDefault();
  });
  let wheelX = 0;
  wheel.addEventListener("pointermove", (e) => {
    if (!drag || drag.what !== "wheel" || e.pointerId !== drag.id || !aim) return;
    const d = e.clientX - drag.x; drag.x = e.clientX; wheelX += d;
    wheel.style.setProperty("--wx", wheelX % 12 + "px");
    rotate(d * 0.0011);
  });
  cv.addEventListener("wheel", (e) => { if (!canAim() || !aim || drag) return; e.preventDefault(); rotate(Math.sign(e.deltaY) * 0.0025); mouseHold = at(e); }, { passive: false });

  // spin: tap the white in the dock, put the dot where the cue shall hit
  spinBtn.addEventListener("click", () => { if (!canAim() || !aim) { refuse(); return; } paintSpin(); spinPop.hidden = false; });
  const spinAt = (e) => { if (!aim) return; const b = spinBall.getBoundingClientRect(), r = b.width / 2 * 0.62; setSpin((e.clientX - b.left - b.width / 2) / r, -(e.clientY - b.top - b.height / 2) / r); };
  let spinning = null;
  spinPop.addEventListener("pointerdown", (e) => {
    if (e.target !== spinBall) { spinPop.hidden = true; return; }
    spinning = e.pointerId; try { spinBall.setPointerCapture(e.pointerId); } catch (err) {}
    spinAt(e); e.preventDefault();
  });
  spinPop.addEventListener("pointermove", (e) => { if (spinning === e.pointerId) spinAt(e); });
  spinPop.addEventListener("pointerup", (e) => { if (spinning !== e.pointerId) return; spinning = null; sfx("tick"); setTimeout(() => { if (spinning === null) spinPop.hidden = true; }, 220); });
  spinPop.addEventListener("pointercancel", () => { spinning = null; });

  // a hidden tab shows no film: the result counts at once, so "Du bist dran" rings
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { wakeUp(); return; }
    if (film && film.item) { ori.length = 0; finish(); }
  });

  // ---------- rendering ----------
  function showScreen(id) {
    for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id;
  }

  function render() {
    if (mode === "local" && L) {
      if (!busy()) V = G.view(L, 0);
      showScreen("game");
      renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { dropFilm(); aim = far = null; V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { if (!busy() || !V) V = R.view; showScreen("game"); renderGame(); }
    } else {
      dropFilm(); aim = far = null;
      V = null;
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  const mini = (n, gone) => `<i class="mb${n > 8 ? " st" : ""}${n === 8 ? " b8" : ""}${gone ? " gone" : ""}" style="--b:${BT.colorOf(n)}"></i>`;
  // what a side still has to pot: its seven, then the 8
  function traceHTML(side) {
    if (V.kind === 9) return "";
    const g = V.groups[side];
    if (!g) return "offen";
    const own = g === "v" ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
    return own.map((n) => mini(n, !V.balls[n])).join("") + mini(8, !V.balls[8]);
  }
  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const cls = ["plate", V.phase === "play" && V.cur === i ? "active" : "", away ? "away" : "", p.out ? "outp" : ""].join(" ");
    const meta = away ? "offline" : p.out ? "raus" : V.kind === 9 ? `${p.pots} versenkt` : traceHTML(p.side);
    return `<div class="${cls}" data-seat="${i}"><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${meta}</span></span>` +
      `${p.wins ? `<span class="pwins" title="Siege">${p.wins}</span>` : ""}</div>`;
  }

  function playHint() {
    if (V.brk) return "Anstoß. Die Weiße darfst du verschieben.";
    const n = V.aims.length, what = V.kind === 9 ? `Zuerst die ${V.aims[0]} treffen.` : V.aims[0] === 8 && n === 1 ? "Jetzt die 8!" : !V.groups[V.players[V.cur].side] ? "Offener Tisch: Volle oder Halbe." : `${V.groups[V.players[V.cur].side] === "v" ? "Volle" : "Halbe"}, noch ${n}.`;
    return V.hand ? `Verschieb die Weiße, wie du willst. ${what}` : what;
  }
  function renderDock() {
    const play = canAim();
    let who = "", hint = "", av = "";
    if (V.phase === "roundEnd") {
      const w = V.last.winners;
      who = w.includes(V.me) ? (w.length > 1 ? "Ihr gewinnt" : "Du gewinnst") : `${w.map((i) => V.players[i].name).join(" und ")} ${w.length > 1 ? "gewinnen" : "gewinnt"}`;
      av = V.players[w[0]].avatar;
      hint = "Runde vorbei.";
    } else {
      const p = V.players[V.cur];
      av = p.avatar;
      if (canPlay()) { who = "Du bist dran"; hint = film ? "" : playHint(); }
      else { who = `${p.name} ist dran`; hint = film ? "" : V.log[V.log.length - 1] || ""; }
    }
    $("#whoAv").textContent = av;
    $("#whoName").textContent = who;
    $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", play);
    power.classList.toggle("off", !play); wheel.classList.toggle("off", !play); spinBtn.disabled = !play;
    cv.classList.toggle("aiming", play);
    if (!play) cv.classList.remove("grab");
    $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = "Maus halten, zurückziehen, loslassen<br><kbd>←</kbd> <kbd>→</kbd> fein zielen";
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    const plates = V.players.map((_, i) => plateHTML(i)).join("");
    if (renderGame.plates !== plates) { renderGame.plates = plates; $("#plates").innerHTML = plates; } // untouched avatars are not drawn anew
    $("#roundInfo").innerHTML = `${G.KINDS[V.kind]}${V.goal === 1 ? "" : ` · bis ${V.goal} Siege`}`;
    prepareAim();
    renderDock();
    layoutTable();
    wakeUp();

    // turn change feedback
    const play = canAim(), key = `${V.rid}:${V.turn}`;
    // no Spieleabend.mine() here: its glow over the whole screen edge would light up and go out again after every single shot
    if (play && lastTurn !== key && lastTurn !== null) { buzz([40, 60, 40]); if (lastCur !== V.cur) sfx("turn"); }
    if (!busy()) { lastTurn = key; lastCur = V.cur; }

    $("#roundEnd").hidden = V.phase !== "roundEnd" || peek;
    if (V.phase === "roundEnd") {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`; // the round's own number first: the same key never comes twice
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (V.me < 0 || V.last.winners.includes(V.me)) setTimeout(() => confetti(), 700);
      }
    }
  }

  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // keys: arrows aim and set the power, space shoots, WASD spin, Q hits the middle, Esc closes or cancels
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar", "#spinPop"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; else if (aim && aim.p) { drag = null; power.classList.remove("hold"); setPower(0); } return; }
    if (open || $("#game").hidden || !$("#roundEnd").hidden || !canAim() || !aim || drag) return;
    const k = e.key.toLowerCase(), spin = { w: [0, 0.25], s: [0, -0.25], a: [-0.25, 0], d: [0.25, 0] }[k];
    if (k === "arrowleft" || k === "arrowright") { e.preventDefault(); rotate((k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 0.0006 : 0.006)); mouseHold = mouseHold || lastMouse; }
    else if (k === "arrowup" || k === "arrowdown") { e.preventDefault(); setPower(aim.p + (k === "arrowup" ? 0.05 : -0.05)); }
    else if (k === " ") { if (e.target.closest("button")) return; e.preventDefault(); if (aim.p > 0.02) shoot(); else toast("Erst mit ↑ die Kraft einstellen."); }
    else if (spin) setSpin(aim.sx + spin[0], aim.sy + spin[1]);
    else if (k === "q") setSpin(0, 0);
  });
  let lastMouse = [0, 0];
  cv.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") lastMouse = at(e); });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = pi >= 0 ? document.querySelector(`#plates [data-seat="${pi}"]`) : $("#dock");
    if (!host) return;
    const b = document.createElement("span");
    const text = e.length > 3;
    b.className = "bubble" + (text ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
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

  function scoreList(el, winners) {
    el.innerHTML = V.players.map((p, i) => {
      const you = i === V.me ? " (du)" : "";
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${you}<small>${p.pots} versenkt in ${p.shots} ${p.shots === 1 ? "Stoß" : "Stößen"}</small></span>` +
        `<b>${p.wins} ${p.wins === 1 ? "Sieg" : "Siege"}</b></li>`;
    }).join("");
  }

  const RESULT_WHY = { eight: "Alle eigenen Kugeln und die 8 versenkt.", nine: "Die 9 ist gefallen.", early: "Die 8 ist zu früh gefallen.", eightfoul: "Die 8 ist bei einem Foul gefallen.", giveup: "Aufgabe." };
  function renderRoundEnd() {
    const last = V.last, w = last.winners, names = w.map((i) => V.players[i].name).join(" und "), mine = w.includes(V.me);
    $("#reLabel").textContent = last.over ? "Spiel vorbei" : `Runde ${V.round} vorbei`;
    $("#reTitle").textContent = `${mine ? (w.length > 1 ? "Ihr gewinnt" : "Du gewinnst") : `${names} ${w.length > 1 ? "gewinnen" : "gewinnt"}`} ${last.over ? "das Spiel" : "die Runde"}!`;
    $("#reText").textContent = `${RESULT_WHY[last.why] || ""}` + (last.over ? "" : ` Gespielt wird bis ${V.goal} Siege, als Nächstes stößt ${V.players[V.nextStarter].name} an.`);
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: last.over, next: "Nächste Runde" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("billard", key, { won: V.last.winners.includes(i), draw: !V.last.winners.length, online: mode === "online" });
  }

  function segHTML(list, cur) {
    return list.map(([v, a, b]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}${b ? `<small>${b}</small>` : ""}</button>`).join("");
  }

  function renderHome() {
    LOOK.render();
    $("#kindLocal").innerHTML = segHTML(KINDS, kindLocal);
    $("#aidLocal").innerHTML = segHTML(AIDS, aidLocal);
    $("#goalLocal").innerHTML = segHTML(GOALS, goalLocal);
    $("#levelLocal").innerHTML = segHTML(LEVELS, levelLocal);

    const saved = store.get(K.local);
    HOME.resume(saved && saved.players ? `${saved.players.map((p) => p.name).join(" gegen ")} · Runde ${saved.round}` : "");
    HOME.render();
  }

  // ---------- waiting room and menu: shared (room-ui.js), plus this game's own parts ----------
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined(m) { mode = "online"; wake(); },
      room(m) {
        const meM = m.members[m.you], waiting = !!(m.view && meM && meM.lobby) && !watching, fresh = mode !== "online" || !V;
        R = m; mode = "online";
        if (m.view && !waiting && !fresh) receive(m.events, m.view);
        render();
      },
      msg(m) { // somebody else is aiming
        if (m.t !== "aim" || !V || film || news.length || m.pi !== V.cur || m.pi === V.me || !Array.isArray(m.v)) return;
        far = { cur: V.cur, v: far && far.cur === V.cur ? far.v : m.v.slice(), to: m.v, moving: true };
        wakeUp();
      },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() { if (film && film.own && !film.item) { film = null; if (R && R.view) V = R.view; render(); pump(); } }, // my shot was refused: everything back
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "billard",
    // "Jetzt beenden und werten": how far the game is (0..1) and how it stands
    early: (V) => ({ part: Math.min(0.9, V.balls.filter((b, n) => n && !b).length / (V.kind === 9 ? 9 : 12)), score: V.players.map((p) => V.players.reduce((n, q) => n + (q.side === p.side ? q.pots : 0), 0)), show: (i) => V.players[i].pots + " versenkt" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, list, cur] of [["#kindOnline", KINDS, R.kind], ["#goalOnline", GOALS, R.goal], ["#aidOnline", AIDS, R.aid], ["#levelOnline", LEVELS, R.level]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(list, cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `${G.KINDS[V.kind]}, ${V.goal === 1 ? "eine Runde" : `bis ${V.goal} Siege`}, Ziellinie: ${G.AIDS[V.aid].toLowerCase()}.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Runde neu starten", () => { L.round--; dropFilm(); aim = null; G.startRound(L); peek = false; store.set(K.local, L); render(); scheduleBot(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; clearTimeout(botT); render(); })
        );
      },
      player(box) {
        if (V && V.phase === "play" && V.me >= 0) box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: (v) => v.phase === "play" && v.cur !== v.me && !v.players[v.cur].bot
    }
  });
  function wsSend(m) { return UI.send(m); }

  // ---------- start screen ----------
  for (const [id, key] of [["kind", "kind"], ["goal", "goal"], ["aid", "aid"], ["level", "level"]]) {
    $(`#${id}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
  }
  $("#kindLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { kindLocal = +b.dataset.v; store.set(K.kind, kindLocal); renderHome(); } });
  $("#aidLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { aidLocal = +b.dataset.v; store.set(K.aid, aidLocal); renderHome(); } });
  $("#goalLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { goalLocal = +b.dataset.v; store.set(K.goal, goalLocal); renderHome(); } });
  $("#levelLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { levelLocal = +b.dataset.v; store.set(K.level, levelLocal); renderHome(); } });

  function startLocal(state) {
    L = state; mode = "local"; peek = false; dropFilm(); aim = null; ori.length = 0; lastTurn = null;
    L.busy = 0;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster();
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, goalLocal, kindLocal, aidLocal, levelLocal));
  });
  $("#resumeBtn").addEventListener("click", () => {
    const s = store.get(K.local); if (!s) return render();
    startLocal(s);
  });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { store.del(K.local); L = null; mode = null; clearTimeout(botT); render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  // keep the screen on while playing (needs HTTPS; silently skipped otherwise)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (mode) wake();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("billard-server", "billard").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
