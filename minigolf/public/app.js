// Minigolf UI: single player (against the computer or par) and online rooms share one 3D view (world.js).
(() => {
  "use strict";
  const G = window.MinigolfGame, P = window.MinigolfPhysics, C = window.MinigolfCourse;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !window.MinigolfWorld) {
    let tried = false;
    try { tried = sessionStorage.getItem("minigolf.reloaded") === "1"; sessionStorage.setItem("minigolf.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("minigolf.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "minigolf.v1", online: "minigolf.online", me: "minigolf.me", course: "minigolf.course", holes: "minigolf.holes", kind: "minigolf.kind", limit: "minigolf.limit", level: "minigolf.level",
    sound: "minigolf.sound", avatar: "minigolf.avatar", look: "minigolf.look" };
  const store = Spieleabend.store;

  // table design (shared, kit.js), applied before anything is drawn; the hole always fills the screen, so there is no size
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: null });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, norm]
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]).sort((x, y) => (x[0] || 9) - (y[0] || 9)); // "Zufällig" (0) last
  const SET = {
    course: [Object.entries(G.COURSES), G.normCourse], holes: [G.HOLES.map((n) => [n, String(n)]), G.normHoles], kind: [Object.entries(G.KINDS).map(([v, n]) => [+v, n]), G.normKind],
    limit: [G.LIMITS.map((n) => [n, n ? `${n} s` : "Ohne"]), G.normLimit], level: [LEVELS, G.normLevel]
  };
  const own = {}; // my settings for single player
  for (const k of Object.keys(SET)) { const v = store.get(K[k]); own[k] = SET[k][1](v == null ? undefined : v); }

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // round over, looking at the hole
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "minigolf.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, min: 0, start: 2, onChange: () => renderHome() });

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const { toast, confetti, showBubble } = Spieleabend;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hits = (n) => `${n} ${n === 1 ? "Schlag" : "Schläge"}`;
  const rel = (n) => (n === 0 ? "Par" : n > 0 ? `+${n}` : `−${-n}`);

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      putt: (p) => { noise(0, 0.03, 0.1 + 0.3 * p, 2600); tone(620 + 200 * p, 0, 0.06, "triangle", 0.08 + 0.12 * p, 260); },
      wall: (v) => { const a = Math.min(1, v / 6); noise(0, 0.04, 0.04 + 0.2 * a, 1700); tone(350 + 140 * a, 0, 0.05, "triangle", 0.03 + 0.12 * a, 200); },
      floor: (v) => { const a = Math.min(1, v / 5); tone(430 + 140 * a, 0, 0.045, "triangle", 0.03 + 0.1 * a, 260); },
      bump: () => { tone(420, 0, 0.16, "sine", 0.2, 980); tone(840, 0.03, 0.1, "triangle", 0.08, 1500); },
      rim: () => tone(1300, 0, 0.05, "sine", 0.08, 900),
      cup: () => { tone(900, 0, 0.05, "sine", 0.12, 500); [0.07, 0.13, 0.18, 0.22].forEach((t, i) => tone(520 - i * 50, t, 0.05, "triangle", 0.13 - i * 0.02, 300)); },
      splash: () => { noise(0, 0.45, 0.3, 900); tone(330, 0, 0.3, "sine", 0.08, 90); },
      boost: () => { noise(0, 0.3, 0.12, 3200); tone(300, 0, 0.3, "sawtooth", 0.05, 1100); },
      pad: () => tone(190, 0, 0.3, "sine", 0.22, 760),
      whoosh: () => { noise(0, 0.4, 0.14, 1500); tone(240, 0, 0.35, "sine", 0.06, 620); },
      portal: () => { tone(900, 0, 0.3, "sine", 0.1, 220); tone(300, 0.12, 0.3, "sine", 0.1, 1200); },
      fuse: () => noise(0, 0.8, 0.07, 5200),
      fire: () => { noise(0, 0.4, 0.5, 500); tone(130, 0, 0.35, "sine", 0.3, 45); },
      click: () => { noise(0, 0.03, 0.1, 1500); tone(480, 0, 0.07, "triangle", 0.09, 330); },
      low: () => tone(700, 0, 0.05, "sine", 0.06),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      cheer: () => [659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.2, "triangle", 0.14)),
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- the hole's clock ----------
  // Local: the engine's own times, which stand still while the menu or an explaining card is open. Online: the server's clock, taken from
  // the message that needed the shortest way (the clock only ever jumps forward a little).
  let base = 0, baseKey = "", pausedAt = 0;
  let picT = 0, dateOff = 0, baseTo = 0;         // picT: the time of the picture that is being drawn, the same for balls, obstacles and camera
  const nowP = () => picT || performance.now();
  const nowD = () => { const o = Date.now() - performance.now(); if (Math.abs(o - dateOff) > 4) dateOff = o; return nowP() + dateOff; }; // Date.now() only knows whole milliseconds
  const clockMs = () => (mode === "local" && L ? (pausedAt || nowD()) - L.t0 : nowP() + base);
  const stepNow = () => clockMs() * P.HZ / 1000;
  function syncClock(v) { const b = v.clock - performance.now(), k = `${v.rid}:${v.h}`; if (k !== baseKey || Math.abs(b - base) > 700) { baseKey = k; base = baseTo = b; } else baseTo = Math.max(baseTo, b); } // corrections flow in gently, see frame()

  // ---------- balls ----------
  const PALETTE = ["#ff5a4d", "#3fa9ff", "#ffd23f", "#5ee06a", "#c77dff", "#ff9d2e", "#4de0d0", "#ff7fc4"];
  let B = [];             // one per player: { x, y, z, q, film, queue, hide }
  let world = null, level = null, shown = ""; // the 3D view, the compiled hole and its key
  function colorOf(i) {
    const m = mode === "online" && R ? R.members[i] : null, me = mode === "local" && i === 0 ? Spieleabend.profile.get().col : "";
    const c = (m && m.color) || me || "";
    const used = new Set(V.players.map((_, j) => (mode === "online" && R && R.members[j] && R.members[j].color) || "").filter(Boolean)), own = c && (!m || R.members.findIndex((x) => x.color === c) === i);
    const free = PALETTE.filter((x) => !used.has(x));
    return Spieleabend.cbColor(own ? c : free[i % free.length] || PALETTE[i % 8]);
  }
  const rolling = () => B.some((b) => b.film || b.queue.length);
  const doneOf = (i) => !!V && V.players[i].done && !(B[i] && (B[i].film || B[i].queue.length));

  function showHole() { // a new hole is on: build it and put every ball where the view says
    const key = `${V.rid}:${V.h}`;
    if (key === shown || !world) return;
    shown = key; level = C.compile(V.hole.c, V.hole.w); aim = null; watch = -1; overview = false; turned = false; swing = null; follow = -1; lifted = 0; cheerT = 0;
    world.load(level); world.fly = 1; world.above = false; world.rocks = !calm(); world.arrow(null);
    B = V.players.map((p) => ({ x: p.at[0], y: p.at[1], z: p.at[2], q: new world.T.Quaternion(), film: null, queue: [], hide: p.holed || p.out, gone: 0 }));
    const b = B[V.me >= 0 ? V.me : 0], cam = world.cam;
    Object.assign(cam, { x: b.x, y: b.y, z: b.z, yaw: wayYaw(b.x, b.z, b.y), pitch: homePitch(), dist: homeDist() });
    want.yaw = cam.yaw; want.pitch = cam.pitch; want.dist = homeDist();
    intro = clockMs() < G.INTRO - 300 && V.phase === "play" && V.stage === "hole" && !calm() ? { t: 0, from: Math.max(0, clockMs()) } : null;
    say(V.hole.n, `Bahn ${V.h + 1} von ${V.n} · Par ${V.hole.p}`, 2800, false);
  }
  // the direction (as camera yaw) in which the way goes on from here
  function wayYaw(x, z, y) {
    if (level.free) { if (Math.hypot(x - level.tee.x, z - level.tee.z) < 0.05) return level.tee.d * Math.PI / 2; const q = level.lead(x, z, y, 3); return Math.atan2(q[0] - x, -(q[1] - z)); }
    const c = level.cellAt(x, z, y); if (!c) return -level.tee.d * -Math.PI / 2;
    const far = (q) => Math.hypot(q[0] - x, q[1] - z) > 1.3; let p = level.pieces[c.n], t = p.split && c !== p.split ? p.gate : p.exit;
    while (!far(t) && p.next >= 0) { p = level.pieces[p.next]; t = p.gate || p.exit; }
    return Math.atan2(t[0] - x, -(t[1] - z));
  }

  function startFilm(i, ev) {
    const b = B[i]; b.hide = false; b.gone = 0;
    b.film = { ev, sim: P.create(level, ev.from, ev.d, ev.k), k: ev.k, s: ev.s, wait: 0 };
    [b.x, b.y, b.z] = ev.from;
    if (heard(i)) sfx("putt", ev.d.p);
  }
  const heard = (i) => i === (watch >= 0 ? watch : V.me) || (V.me < 0 && i === Math.max(0, watch));
  function gotShot(ev) {
    if (!world || ev.h !== V.h) return;
    const b = B[ev.pi]; if (!b) return;
    if (b.film && !b.film.ev.n && b.film.s === ev.s) { // the answer to my own stroke, which already runs
      if (b.film.k === ev.k) { b.film.ev = ev; return; }
      b.film = null; startFilm(ev.pi, ev); return;
    }
    if (b.film) { b.queue.push(ev); if (b.queue.length > 1) { finishFilm(ev.pi, true); } return; }
    startFilm(ev.pi, ev);
  }
  function advance(i, ms) {
    const b = B[i], f = b.film; if (!f) { if (b.gone && (b.gone -= ms) <= 0) { b.gone = 0; b.hide = false; } return; }
    const S = f.sim, px = b.x, pz = b.z;
    let loud = null;
    // the clock belongs to another hole by now (or jumped back): this film can never catch up, so it ends here
    if (stepNow() < S.k - 2 * P.HZ) { if (f.ev.n) finishFilm(i, true); else b.film = null; return; }
    for (let n = Math.floor(stepNow()) - S.k; n > 0 && !S.res; n--) { f.lx = S.x; f.ly = S.y; f.lz = S.z; // always as far as the hole's clock: balls and obstacles agree on every screen
      P.step(S);
      if (S.ev.length) { for (const e of S.ev) loud = noise(i, e, S, loud); S.ev.length = 0; }
      if (S.bumped) { world.squash(S.bumped.it); S.bumped = null; }
    }
    b.x = S.x; b.y = S.y; b.z = S.z; b.hide = !!(S.rail && S.rail.k === "warp"); // in a secret way nobody sees it
    if (!S.res && f.lx !== undefined) { // a picture falls between two steps: without this the ball stutters on 90 and 120 Hz screens
      const u = Math.max(0, Math.min(1, stepNow() - S.k)), ex = S.x - f.lx, ey = S.y - f.ly, ez = S.z - f.lz;
      if (Math.abs(ex) + Math.abs(ey) + Math.abs(ez) < 0.2) { b.x += ex * u; b.y += ey * u; b.z += ez * u; }
    }
    const dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz);
    if (d > 1e-5 && d < 2) { roll.setFromAxisAngle(axis.set(dz / d, 0, -dx / d), d / C.R); b.q.premultiply(roll); }
    if (!S.res) return;
    if (!f.ev.n) { f.wait += ms; if (f.wait > 5000) { b.film = null; [b.x, b.y, b.z] = V.players[i].at; } return; } // no answer yet
    finishFilm(i, false);
  }
  function noise(i, e, S, last) {
    const mine = heard(i);
    if (e.k === "pad") for (const it of level.items) if ((it.k === "pad" || it.k === "spring") && Math.hypot(it.x - S.x, it.z - S.z) < 1.1) world.squash(it);
    if (e.k === "fire") world.burst(S.x, S.y, S.z, 26, ["#ffffff", "#d8d8e0", "#ffb02e"], 2, 1.6, 1.6);
    if (e.k === "boom") world.burst(S.x, S.y + 0.1, S.z, 46, ["#ff8a1f", "#ffd23f", "#ff3b30", "#5a5a66"], 3.4, 2.6, 1.9);
    if (e.k === "portal") world.burst(S.x, S.y, S.z, 14, ["#3fa9ff", "#ffffff"], 1.5, 1);
    if (!mine) return last;
    if (e.k === "wall" || e.k === "mover") { if (e.v > 0.5 && last !== "w") sfx("wall", e.v); if (e.v > 4) buzz(8); return "w"; }
    if (e.k === "floor") { if (e.v > 1.2) sfx("floor", e.v); return last; }
    if (e.k === "boom") { sfx("fire"); buzz([40, 30, 60]); }
    else if (e.k === "bump") { sfx("bump"); buzz(12); }
    else if (e.k === "rim") sfx("rim");
    else if (e.k === "loop" || e.k === "tube" || e.k === "wind" || e.k === "whirl") sfx("whoosh");
    else if (e.k === "warp") { sfx("portal"); buzz(20); toast("Geheimgang!"); }
    else if (e.k === "warp2") sfx("pop");
    else if (e.k === "eye") { sfx("portal"); buzz([20, 30, 20]); }
    else if (e.k === "mouth") sfx("whoosh");
    else if (e.k === "pit") { sfx("splash"); buzz([30, 40]); }
    else if (e.k === "belt") sfx("low");
    else if (e.k === "board") sfx("wall", 2);
    else if (e.k === "scoop") { sfx("wall", 3); buzz(15); }
    else if (e.k === "tip") sfx("pop");
    else if (e.k === "pipe") { sfx("whoosh"); toast("Abkürzung!"); }
    else if (e.k === "hop") sfx("pad");
    else if (e.k === "cannon") sfx("fuse");
    else if (e.k === "boost" || e.k === "pad" || e.k === "portal" || e.k === "fire") sfx(e.k);
    return last;
  }
  function finishFilm(i, quick) {
    const b = B[i], ev = b.film.ev, me = i === V.me;
    b.film = null;
    if (ev.res === "in") {
      b.hide = true; const q = level.cup;
      world.burst(q.x, q.y + 0.15, q.z, me || ev.s === 1 ? 70 : 24, [colorOf(i), "#ffffff", "#ffd23f", "#5ee06a", "#3fa9ff"], 4.2, 1.7);
      if (!quick && heard(i)) sfx("cup");
      if (me) { say(ev.name || hits(ev.s), ev.name && ev.s > 1 ? hits(ev.s) : ev.s === 1 ? "Mit dem ersten Schlag!" : "", 2400, true); if (ev.s <= V.hole.p) setTimeout(() => sfx("cheer"), 250); buzz([30, 50, 60]); }
      else if (ev.s === 1) toast(`${V.players[i].name}: Hole-in-one!`);
    } else if (ev.res === "out") {
      const wet = level.theme === "pirat" || b.y > level.ground + 0.5; world.burst(b.x, Math.max(b.y, level.ground), b.z, 26, level.theme === "burg" ? ["#ff8a1f", "#ffd23f"] : level.theme === "geister" ? ["#e05cff", "#8f2aa8", "#c8ff7a"] : level.theme === "tiefsee" ? ["#bff0ff", "#7ff5e8", "#ffffff"] : wet || level.theme === "winter" ? ["#bfeaff", "#ffffff"] : ["#ffffff", "#e8e0d0"], 3, 1.4);
      if (!quick && heard(i)) { sfx("splash"); buzz([20, 40, 20]); }
      b.hide = true; b.gone = quick ? 1 : 550; [b.x, b.y, b.z] = ev.to;
      if (me && !ev.max) toast("Daneben! Der Ball liegt wieder am alten Platz.");
    } else [b.x, b.y, b.z] = ev.to;
    if (me) { turned = false; swing = "look"; }
    if (ev.max) { b.hide = true; if (me) say("Schluss", `Nach ${G.MAX} Schlägen geht es weiter.`, 2400, false); }
    if (b.queue.length) startFilm(i, b.queue.shift());
    render();
  }

  function handleEvents(events) {
    for (const ev of events || []) {
      const p = V.players[ev.pi], who = p ? p.name : "", me = ev.pi === V.me;
      if (ev.t === "shot") gotShot(ev);
      if (ev.t === "time") { toast("Die Zeit ist um!"); sfx("bad"); }
      if (ev.t === "skip") { toast(me ? "Du wurdest übersprungen." : `${who} wird übersprungen.`); if (B[ev.pi]) B[ev.pi].hide = true; }
      if (ev.t === "pick") { if (B[ev.pi]) B[ev.pi].hide = true; toast(me ? "Ball aufgehoben." : `${who} hebt den Ball auf.`); }
      if (ev.t === "giveup") { if (B[ev.pi]) B[ev.pi].hide = true; toast(me ? "Du hast aufgegeben." : `${who} gibt auf.`); }
      if (ev.t === "hole") sfx("pop");
      if (ev.t === "ready" && !me) sfx("low");
      if (ev.t === "open") { peek = false; sfx("turn"); }
      if (ev.t === "end") setTimeout(() => sfx("win"), 300);
    }
  }
  // the new state first (the hole may be a different one), then what led to it
  function receive(events, view) {
    V = view;
    if (mode === "online") syncClock(view);
    showHole();
    handleEvents(events);
  }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, 0, a);
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      saveLocal(); receive(res.events, G.view(L, 0)); render();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }
  function saveLocal() { L.savedAt = pausedAt || Date.now(); store.set(K.local, L); }

  // single player: the engine's clock and the computers. Everything stands still while the menu or an explaining card is open.
  const still = () => document.hidden || !world || !$("#menu").hidden || !$("#settings").hidden || !!(window.Tutorial && Tutorial.held());
  function localTick() {
    if (mode !== "local" || !L) return;
    if (still()) { if (!pausedAt) pausedAt = Date.now(); return; }
    if (pausedAt) { G.shift(L, Date.now() - pausedAt); pausedAt = 0; }
    if (L.phase !== "play") return;
    let events = G.tick(L);
    const plan = events.length ? null : G.botPlan(L);
    if (plan && plan.delay <= 60) { const w = ponder(plan); if (w === undefined) events = strike(plan.pi, G.botMove(L, plan.pi)); }
    show(events);
  }
  function strike(pi, a) { const res = a ? G.act(L, pi, a) : null; return res && res.ok ? res.events : []; }
  function show(events) { if (events.length) { saveLocal(); receive(events, G.view(L, 0)); render(); } }
  // A computer tries up to 40 strokes in its head. That takes a phone some hundred milliseconds, in which nothing would move, so it happens in a
  // worker (think.js). Without one (single file, tutorial with its scripted strokes, an error) it thinks here: undefined.
  let brain = null, thinking = "", thinkT = 0, lost = 0;
  function ponder(plan) {
    if (brain === false || !webHost || (window.Tutorial && Tutorial.active)) return undefined;
    if (thinking && performance.now() - thinkT < 6000) return null;
    if (thinking) { brain.terminate(); thinking = ""; brain = ++lost < 4 ? null : false; if (!brain && lost >= 4) return undefined; } // no answer (a phone that slept forgets it): a new one, a few times
    try {
      if (!brain) {
        brain = new Worker("think.js");
        brain.onerror = () => { brain = false; thinking = ""; };
        brain.onmessage = (e) => {
          const { key, pi, a } = e.data; if (key !== thinking) return; thinking = ""; lost = 0;
          const now = mode === "local" && L && !pausedAt && !still() && !(window.Tutorial && Tutorial.active) ? G.botPlan(L) : null;
          if (now && now.key === key) show(strike(pi, a)); // otherwise the game went on (or stands still) meanwhile: it thinks again
        };
      }
      thinking = plan.key; thinkT = performance.now(); brain.postMessage({ key: plan.key, pi: plan.pi, S: L });
    } catch (e) { brain = false; thinking = ""; return undefined; }
    return null;
  }
  setInterval(localTick, 90);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) thinkT = performance.now(); }); // while the phone slept nobody thought

  // ---------- aiming ----------
  let aim = null;         // { dx, dz, p } while I pull; dx, dz point where the ball will go
  let ptr = new Map(), drag = null, pinch = 0, charge = null;
  const cv = $("#table"), power = $("#power");
  const canShoot = () => !!V && !!world && V.phase === "play" && V.stage === "hole" && V.me >= 0 && !V.players[V.me].done && !V.players[V.me].out && !!B[V.me] && !B[V.me].film && !B[V.me].gone && !(R && mode === "online" && R.members[R.you] && R.members[R.you].lobby);
  const at = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const nearBall = (x, y, touch) => { if (!canShoot()) return false; const b = B[V.me], q = world.project(b.x, b.y, b.z); return q[2] && Math.hypot(q[0] - x, q[1] - y) < (touch ? 74 : 46); };
  const full = () => Math.min(240, Math.max(120, cv.clientHeight * 0.28));

  function setAim(x, y) {
    const b = B[V.me], q = world.project(b.x, b.y, b.z), cam = world.cam, px = x - drag.x0, py = y - drag.y0, len = Math.hypot(px, py), up = py / Math.max(0.35, Math.sin(cam.pitch)), l = Math.hypot(px, up);
    if (len < 14) { aim = null; paintPower(q, 0); return; }
    const f = up / l, r = -px / l, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    aim = { dx: s * f + c * r, dz: -c * f + s * r, p: Math.min(1, (len - 14) / full()) };
    paintPower(q, aim.p);
  }
  function paintPower(q, p) { power.classList.toggle("on", p > 0); if (p > 0) { power.style.setProperty("--p", p.toFixed(3)); power.style.transform = `translate(${q[0].toFixed(0)}px,${(q[1] + 26).toFixed(0)}px)`; } }
  const rnd6 = (v) => Math.round(v * 1e6) / 1e6;
  function shoot() {
    const a0 = aim; aim = null; paintPower([0, 0], 0);
    if (!a0 || !canShoot() || a0.p < 0.01) return;
    const seenAt = lastT ? Math.max(0, Math.min(60, performance.now() - lastT)) : 0; // from the moment of the picture I let go at: else the next one would still show a ball at rest
    const k = Math.max(0, Math.floor(stepNow() - seenAt * P.HZ / 1000)), a = { t: "shot", dx: rnd6(a0.dx), dz: rnd6(a0.dz), p: rnd6(a0.p), k };
    if (mode === "local" && pausedAt) return;
    buzz(15); intro = null; world.fly = 1; overview = false; watch = -1;
    if (mode === "online") { // the film starts at once, the server's answer joins it
      const b = B[V.me], from = V.players[V.me].at.slice(), l = Math.sqrt(a.dx * a.dx + a.dz * a.dz);
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return; }
      b.film = null; startFilm(V.me, { from, d: { dx: a.dx / l, dz: a.dz / l, p: a.p }, k, s: V.players[V.me].strokes + 1, pi: V.me, h: V.h });
      render();
    } else doAct(a);
  }
  function cancelAim() { aim = null; drag = null; charge = null; push = null; paintPower([0, 0], 0); cv.classList.remove("drag"); }

  // With a mouse it plays like a third person game (Artur, 2026-12-25): a click into the picture catches the mouse, moving it turns the camera around
  // the ball, and the stroke always goes straight ahead. Holding the button and pushing forward gives power, letting go strikes, pulling back
  // to nothing or the right button calls it off. Esc frees the mouse. Fingers still pull back from the ball.
  const FULL = 330;       // so far (in points) the mouse is pushed for full power
  let wantLock = false, noLock = false, push = null; // push: { y } while the button is held; noLock: this browser does not catch the mouse, then dragging does the same
  const pc = matchMedia("(hover:hover) and (pointer:fine)").matches, locked = () => document.pointerLockElement === cv;
  const homeDist = () => (pc ? 1.9 : 4), homePitch = () => (level && level.free ? (pc ? 0.28 : 0.42) : pc ? 0.4 : 0.64); // drawn holes show the flag from the tee: look further ahead
  function catchMouse() { // refused at times (just after Esc, no click yet): then the next click does it
    if (locked() || noLock) return;
    if (!cv.requestPointerLock) { noLock = true; if (V) renderDock(); return; }
    try { const q = cv.requestPointerLock(); if (q && q.catch) q.catch((e) => { if (e && e.name === "NotSupportedError") noLock = true; }); } catch (e) { noLock = true; }
  }
  function freeMouse() { if (locked()) document.exitPointerLock(); }
  const busy = () => still() || !$("#pause").hidden || !$("#roundEnd").hidden || !$("#reactBar").hidden || $("#game").hidden; // something to click on lies over the picture
  document.addEventListener("pointerlockchange", () => { if (locked()) wantLock = true; else { if (!busy()) wantLock = false; if (push) cancelAim(); } if (V && mode) renderDock(); });
  function startPush() { if (!canShoot() || overview || watch >= 0) return false; push = { y: 0, top: 0 }; holdStill(); buzz(6); cv.classList.add("drag"); return true; }
  function movePush(dx, dy) {
    if (!canShoot()) { cancelAim(); return; }
    // sideways still turns, a little finer than without the button. A hand that pushes forward always drifts a bit: that much is ignored
    const side = Math.sign(dx) * Math.max(0, Math.abs(dx) - Math.abs(dy) * 0.3); if (side) turnBy(side * 0.0019, 0);
    push.y = Math.max(-20, Math.min(FULL + 8, push.y - dy)); push.top = Math.max(push.top, push.y); const p = Math.min(1, (push.y - 8) / FULL), b = B[V.me];
    aim = p > 0 ? { dx: Math.sin(want.yaw), dz: -Math.cos(want.yaw), p } : null;
    paintPower(world.project(b.x, b.y, b.z), p > 0 ? p : 0);
  }
  function endPush() { const go = !!aim, tap = push.top <= 8; push = null; cv.classList.remove("drag"); if (go) shoot(); else { cancelAim(); if (tap && !store.get("minigolf.pushtip")) { store.set("minigolf.pushtip", 1); toast("Taste halten, Maus nach vorne schieben, loslassen."); } } }
  const look = (dx, dy) => turnBy(dx * 0.0028, dy * 0.0022);
  const sane = (v) => Math.max(-300, Math.min(300, v || 0)); // some browsers report a wild jump now and then
  function mouseDown(e) {
    if (intro) endIntro();
    if (e.button === 2) { if (push) cancelAim(); return; }
    if (e.button) return;
    if (!noLock && !locked()) { catchMouse(); return; }
    if (overview) { setOverview(false); return; }
    if (noLock && !nearBall(...at(e), false)) { drag = { what: "look", id: e.pointerId }; cv.classList.add("drag"); return; } // without a caught mouse: beside the ball turns, on the ball strikes
    startPush();
  }
  document.addEventListener("mousemove", (e) => { if (!world || !V || !(locked() || push || (drag && drag.what === "look"))) return; const dx = sane(e.movementX), dy = sane(e.movementY); if (push) movePush(dx, dy); else look(dx, dy); });
  document.addEventListener("mouseup", (e) => { if (e.button) return; if (push) endPush(); else if (drag && drag.what === "look") { drag = null; cv.classList.remove("drag"); } });

  cv.addEventListener("pointerdown", (e) => {
    if (!world || !V || (e.button > 0 && e.button !== 2)) return;
    if (e.pointerType === "mouse") { e.preventDefault(); cv.focus({ preventScroll: true }); mouseDown(e); return; }
    e.preventDefault(); cv.focus({ preventScroll: true });
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    const [x, y] = at(e), touch = e.pointerType !== "mouse";
    ptr.set(e.pointerId, [x, y]);
    if (intro) { endIntro(); }
    if (ptr.size === 2) { cancelAim(); const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = { what: "turn", id: e.pointerId, x, y }; return; }
    if (ptr.size > 2) return;
    if (e.button === 0 && !overview && watch < 0 && nearBall(x, y, touch)) { drag = { what: "pull", id: e.pointerId, x0: x, y0: y }; holdStill(); buzz(6); }
    else { drag = { what: "turn", id: e.pointerId, x, y, x0: x, y0: y, moved: false }; }
    cv.classList.add("drag");
  });
  cv.addEventListener("pointermove", (e) => {
    const [x, y] = at(e);
    if (!ptr.has(e.pointerId)) { return; }
    ptr.set(e.pointerId, [x, y]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; }
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.what === "pull") { if (!canShoot()) { cancelAim(); return; } setAim(x, y); return; }
    if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 5) return;
    drag.moved = true; turnBy((x - drag.x) * 0.0062, (y - drag.y) * 0.0045); drag.x = x; drag.y = y;
  });
  function letGo(e, lost) {
    if (!ptr.delete(e.pointerId)) return;
    pinch = 0;
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null; cv.classList.remove("drag");
    if (d.what === "pull") { if (!lost && aim) shoot(); else { const none = !aim && !lost; cancelAim(); if (none && !store.get("minigolf.pulltip")) { store.set("minigolf.pulltip", 1); toast("Vom Ball nach hinten ziehen und loslassen."); } } }
  }
  cv.addEventListener("pointerup", (e) => letGo(e, false));
  cv.addEventListener("pointercancel", (e) => letGo(e, true));
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(Math.sign(e.deltaY) * 0.12)); }, { passive: false });

  // ---------- camera ----------
  const want = { yaw: 0, pitch: homePitch(), dist: homeDist() }; // what the camera glides to
  let intro = null, overview = false, turned = false, watch = -1; // turned: I moved the camera myself since my last stroke; watch: whose ball I look at (-1: mine)
  let ride = 0;            // 0..1: my ball is being carried by a wheel
  let swing = null;       // the one turn after a stroke: "look" = check whether it is needed, else { from, by, t }
  let follow = -1, lifted = 0; // who is watched after my ball is in; how long (ms) the camera still looks over a mill
  const axis = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  let roll = null;
  function holdStill() { swing = null; want.yaw = world.cam.yaw; } // while I aim nothing turns
  function turnBy(a, b) { turned = true; swing = null; want.yaw += a; want.pitch = Math.max(0.16, Math.min(1.45, want.pitch + b)); }
  function zoom(f) { want.dist = Math.max(pc ? 1.2 : 1.8, Math.min(overview ? 60 : 16, want.dist * f)); }
  // The opening flight is planned before it starts: along the way from the cup to the tee, turned nearly as at the tee; where something high
  // would stand in the picture it swings around it or climbs and looks down more steeply, both in good time. It ends exactly where the camera stands for the first stroke.
  function flight() {
    const N = 60, b = B[V.me >= 0 ? V.me : 0], o = level.box, far = Math.max(7, Math.min(12, 0.55 * Math.max(o.x1 - o.x0, o.z1 - o.z0) + 1)), pts = level.pieces.slice(0, level.end + 1).map((p) => p.in).concat([[level.cup.x, level.cup.z]]).reverse(), yaw = wayYaw(b.x, b.z, b.y), ease = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    pts[pts.length - 1] = [b.x, b.z]; const sum = [0]; for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const raw = [], all = sum[sum.length - 1] || 1; for (let k = 0, i = 1; k <= N; k++) { const d = all * k / N; while (i < sum.length - 1 && sum[i] < d) i++; const r = (d - sum[i - 1]) / (sum[i] - sum[i - 1] || 1), x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * r, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * r; raw.push([x, level.cup.y + (b.y - level.cup.y) * k / N, z]); }
    const soft = (get, n) => raw.map((q, k) => { const w = Math.min(n, k, N - k); let s = 0; for (let j = -w; j <= w; j++) s += get(k + j); return s / (2 * w + 1); }); // both ends stay where they are
    const x = soft((k) => raw[k][0], 7), y = soft((k) => raw[k][1], 7), z = soft((k) => raw[k][2], 7), way = x.map((q, k) => { const e = ease((k / N - 0.4) / 0.6); return { x: x[k], y: y[k] + 0.12, z: z[k], yaw: yaw + 0.5 * (1 - ease(k / N)), pitch: 0.92 + (homePitch() - 0.92) * e, dist: far + (homeDist() - far) * e }; });
    // for every point and every turn to the side: how much steeper must it look down? Then the easiest row of turns, without jumps, back to none at the tee
    const SIDE = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2], steep = way.map((q) => SIDE.map((a) => { let p = q.pitch; while (p < 1.4 && !world.sees(q.x, q.y, q.z, q.yaw + a, p, q.dist)) p += 0.05; return p - q.pitch; })), sum2 = [], from = [];
    for (let k = 0; k <= N; k++) { sum2.push([]); from.push([]); SIDE.forEach((a, i) => { let m = k ? 1e9 : 0, w = i; if (k) SIDE.forEach((c, j) => { const v = sum2[k - 1][j] + (Math.abs(i - j) > 1 ? 1e6 : Math.abs(i - j) * 0.7); if (v < m) { m = v; w = j; } }); sum2[k].push(m + steep[k][i] * 1.6 + Math.abs(a) * 0.12); from[k].push(w); }); }
    const turn = [], more = []; for (let k = N, i = 4; k >= 0; k--) { turn[k] = SIDE[i]; more[k] = steep[k][i]; i = from[k][i]; }
    const wide = more.map((q, k) => Math.max(...more.slice(Math.max(0, k - 4), k + 5))); wide[N] = 0;
    const up = soft((k) => wide[k], 6), by = soft((k) => turn[k], 7); way.forEach((q, k) => { q.pitch += up[k]; q.yaw += by[k]; }); return way;
  }
  function endIntro() { intro = null; swing = null; world.fly = 1; const b = B[V.me >= 0 ? V.me : 0], c = world.cam; want.dist = homeDist(); want.pitch = homePitch(); want.yaw = c.yaw + turnDiff(c.yaw, wayYaw(b.x, b.z, b.y)); }
  const turnDiff = (from, to) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
  function setOverview(on) { // from above, seen from the same side as before
    const box = level.box, w = box.x1 - box.x0, d = box.z1 - box.z0, cs = Math.abs(Math.cos(world.cam.yaw)), sn = Math.abs(Math.sin(world.cam.yaw)), wide = cs * w + sn * d, deep = sn * w + cs * d;
    holdStill(); overview = on; if (world) world.above = on;
    if (on) { setOverview.old = { pitch: want.pitch, dist: want.dist }; want.pitch = 1.05; const ar = cv.clientWidth / Math.max(1, cv.clientHeight); want.dist = Math.max(9, Math.max(deep * 1.05, wide / Math.min(1.7, ar)) * 1.02 + 3); }
    else { const o = setOverview.old || {}; want.pitch = o.pitch || homePitch(); want.dist = o.dist || homeDist(); }
    $("#viewBtn").setAttribute("aria-pressed", on ? "true" : "false");
  }
  // my ball is in: look at somebody who still plays, and stay with them until their ball is in too
  function eye() {
    if (watch >= 0 && B[watch]) return watch;
    if (V.me >= 0 && !doneOf(V.me)) return (follow = V.me);
    const plays = (j) => j >= 0 && B[j] && !V.players[j].out && !doneOf(j);
    if (!plays(follow)) follow = V.players.findIndex((p, j) => plays(j));
    return follow;
  }
  function moveCamera(ms) {
    const cam = world.cam, q = calm() ? 1 : 1 - Math.exp(-ms / 130);
    cam.lift = upright ? -0.1 : -0.06;
    if (intro) { // from the cup back over the hole to the tee
      intro.t += ms; const t = Math.min(1, intro.t / 2700), u = t * t * (3 - 2 * t), way = intro.way = intro.way || flight(), f = u * (way.length - 1), i = Math.min(way.length - 2, Math.floor(f)), r = f - i;
      for (const k of ["x", "y", "z", "yaw", "pitch", "dist"]) cam[k] = way[i][k] + (way[i + 1][k] - way[i][k]) * r;
      const h = Math.max(0, (u - 0.75) / 0.25); world.fly = h * h * (3 - 2 * h);
      if (t >= 1) endIntro();
      return;
    }
    let tx, ty, tz;
    if (overview) { const o = level.box; tx = (o.x0 + o.x1) / 2; ty = o.y0; tz = (o.z0 + o.z1) / 2; }
    else {
      const i = eye(), b = i >= 0 ? B[i] : { x: level.cup.x, y: level.cup.y + 0.2, z: level.cup.z };
      tx = b.x; ty = b.y + 0.12; tz = b.z;
      // My ball lies still after a stroke. Only when the way goes on somewhere else (around a corner) the camera turns there, once. It leaves
      // the view alone when I turned it myself or already pull.
      if (swing === "look" && i === V.me && !b.film && !b.gone) { const by = turnDiff(cam.yaw, wayYaw(b.x, b.z, b.y)); swing = !turned && !drag && !push && !locked() && Math.abs(by) > 0.75 && !doneOf(V.me) ? { from: cam.yaw, by, t: 0 } : null; }
      if (swing && swing.t != null) { swing.t = Math.min(1, swing.t + ms / 900); const u = swing.t * swing.t * (3 - 2 * swing.t); cam.yaw = want.yaw = swing.from + swing.by * u; if (swing.t >= 1) swing = null; }
      if (!turned && !locked() && !(drag && drag.what === "pull") && inTheWay(tx, ty, tz)) lifted = 900; else if (!(drag && drag.what === "pull")) lifted = turned || locked() ? 0 : Math.max(0, lifted - ms);
    }
    // It sticks to a rolling ball. Only when the ball is suddenly somewhere else (portal, fell off, another player, overview) it glides there.
    // Gliding fades out after half a second, or it would trail behind a ball that moves on. A fast ball alone (15 units a second) is no jump.
    if (cam.tx === undefined || Math.hypot(tx - cam.tx, tz - cam.tz) > Math.max(0.6, ms * 0.026)) cam.glide = 500; cam.tx = tx; cam.tz = tz;
    cam.glide = Math.max(0, (cam.glide || 0) - ms); const g = cam.glide / 500;
    const near = calm() ? 1 : 1 - Math.exp(-ms / (12 + 150 * g)), soft = calm() ? 1 : 1 - Math.exp(-ms / (60 + 100 * g)), hand = calm() || push || locked() && !overview ? 1 : 1 - Math.exp(-ms / (drag ? 40 : 130)); // a caught mouse turns the camera at once: any gliding feels like a delay
    cam.x += (tx - cam.x) * near; cam.y += (ty - cam.y) * soft; cam.z += (tz - cam.z) * near;
    { const i = overview ? -1 : eye(), f = i >= 0 && B[i].film, on = !!(f && f.sim.rail && (f.sim.rail.k === "lift" || f.sim.rail.k === "raft" || f.sim.rail.k === "gun")); ride += ((on ? 1 : 0) - ride) * (1 - Math.exp(-ms / (on ? 160 : 420))); if (ride < 0.002) ride = 0; } // in a bucket: from further away and above
    cam.yaw += (want.yaw - cam.yaw) * hand; cam.pitch += ((!overview && lifted ? Math.max(want.pitch, 1.2) : want.pitch + ride * Math.max(0, 0.78 - want.pitch)) - cam.pitch) * (lifted ? 1 - Math.exp(-ms / 380) : hand); cam.dist += (want.dist + ride * Math.max(0, 4.2 - want.dist) - cam.dist) * (ride ? 1 - Math.exp(-ms / 60) : q);
  }
  // a windmill or gate stands between the ball and the camera: then it looks over it from higher up
  function inTheWay(x, y, z) {
    const cp = Math.cos(want.pitch) * want.dist, dx = -Math.sin(world.cam.yaw) * cp, dz = Math.cos(world.cam.yaw) * cp, dy = Math.sin(want.pitch) * want.dist;
    return level.items.some((it) => {
      const high = { mill: 2.4, gate: 1.3, in: 1.7, board: 1.8 }[it.k]; if (!high) return false;
      const top = it.y + high, e = (it.d + 1) % 4;
      for (let i = 1; i <= 14; i++) {
        const t = i / 14, px = x + dx * t - it.x, pz = z + dz * t - it.z;
        if (y + dy * t < top && Math.abs(px * C.DX[e] + pz * C.DZ[e]) < 1.1 && Math.abs(px * C.DX[it.d] + pz * C.DZ[it.d]) < 0.55) return true;
      }
      return false;
    });
  }
  $("#viewBtn").addEventListener("click", () => { if (!world || !V) return; if (intro) endIntro(); setOverview(!overview); cv.focus({ preventScroll: true }); });
  $("#plates").addEventListener("click", (e) => { // whose ball to look at
    const b = e.target.closest("[data-seat]"); if (!b || !world || !V) return;
    const i = +b.dataset.seat; watch = i === V.me || i === watch ? -1 : i; holdStill(); if (overview) setOverview(false); render();
  });

  // ---------- pictures ----------
  let lockT = 0, raf = 0, lastT = 0, cheerT = 0, upright = true; // upright: asking the canvas for its size in every picture would cost a layout
  const small = matchMedia("(pointer:coarse)").matches, beats = []; let beatT = 0; // beats: how often the screen asks for a picture
  // How fast is it here? Tap "Bahn 1/9" five times: pictures a second, what they cost, what the automatic did. For finding out why a device is slow.
  let gauge = null, taps = 0, tapT = 0, gt = 0, gn = 0, gj = 0, gm = 0, last1 = 0;
  function measure(now, js) {
    if (last1) gm = Math.max(gm, now - last1); last1 = now; gn++; gj += js; if (!gt) gt = now; if (now - gt < 700) return;
    const a = world.about(), mind = brain === false ? "Hauptthread" : brain ? "eigener Thread" : "-";
    gauge.textContent = [`${(gn / (now - gt) * 1000).toFixed(0)} Bilder/s · längstes ${gm.toFixed(0)} ms · Skript ${(gj / gn).toFixed(1)} ms`, `Bildschirm ${(1000 / world.screen).toFixed(0)} Hz${world.calm() ? " · Schonmodus" : ""} · Stufe ${a.q} · ${a.px.toFixed(2)}x · Schatten ${a.shade} · ${a.calls} Aufrufe · ${(a.tris / 1000).toFixed(0)}k Dreiecke`, `${cv.width}x${cv.height} · Shader ${a.progs} · Netze ${a.geo} · Computer: ${mind}`, a.gpu, ...a.story].join("\n");
    gt = now; gn = gj = gm = 0;
  }
  function showGauge(on) { if (!on) { if (gauge) gauge.remove(); gauge = null; return; } gauge = document.createElement("pre"); gauge.id = "gauge"; $("#game").append(gauge); gt = last1 = gn = gj = gm = 0; }
  $("#roundInfo").addEventListener("click", () => { const t = performance.now(); taps = t - tapT < 600 ? taps + 1 : 1; tapT = t; if (taps >= 5) { taps = 0; showGauge(!gauge); } });
  function wakeUp() { if (!raf && !document.hidden && world && !$("#game").hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if ($("#game").hidden || !V || !world || !level) return;
    if (now - beatT > 2 && beatT) { beats.push(now - beatT); if (beats.length >= 48) { world.screen = Math.min(world.screen, Math.max(3.9, beats.sort((a, b) => a - b)[12])); beats.length = 0; } } beatT = now;
    // As many pictures as the screen shows: up to 144 on a phone, 240 on a PC. When that gets too much for the device (world.calm), 60 to 80.
    // Behind the score card or the menu nothing much happens: a few pictures a second.
    if (locked() ? busy() : wantLock && !busy()) { if (locked()) freeMouse(); else if (now - lockT > 1500) { lockT = now; catchMouse(); } } // buttons need a mouse; afterwards it is caught again
    const covered = !$("#pause").hidden || !$("#menu").hidden || !$("#roundEnd").hidden, gap = covered ? 90 : world.calm() ? 9.5 : small ? 6.4 : 3.9;
    world.hold = covered || !!intro;
    if (lastT && now - lastT < gap) { raf = requestAnimationFrame(frame); return; }
    const began = performance.now(), ms = lastT ? Math.min(100, now - lastT) : 16; lastT = now; picT = now;
    if (base < baseTo) base = Math.min(baseTo, base + ms * 0.05);
    if (!pausedAt || mode !== "local") for (let i = 0; i < B.length; i++) advance(i, ms);
    if (charge) { charge.t += ms; const w = (charge.t / 1100) % 2, p = w < 1 ? w : 2 - w; aim = { dx: Math.sin(world.cam.yaw), dz: -Math.cos(world.cam.yaw), p }; if (!canShoot()) cancelAim(); }
    if (level.free) for (const q of level.rails) if (q.k === "lift") { const on = P.isOpen(q, Math.floor(stepNow())); if (on !== q.was) { const b = V.me >= 0 ? B[V.me] : null; if (q.was !== undefined && on && b && canShoot() && !document.hidden && b.y < q.gy + 0.5 && Math.hypot(b.x - q.gx, b.z - q.gz) < 9) sfx("click"); q.was = on; } } // one hears the slide open
    moveCamera(ms);
    const mine = V.me >= 0 ? B[V.me] : null, ready = canShoot() && !overview && !intro;
    world.arrow(mine && ready ? { x: mine.x, y: mine.y, z: mine.z, dx: aim ? aim.dx : 0, dz: aim ? aim.dz : 0, p: aim ? aim.p : 0, ready: !aim, ahead: pc && (locked() || !!push) ? [Math.sin(world.cam.yaw), -Math.cos(world.cam.yaw)] : null } : null);
    world.frame(stepNow(), ms, B.map((b, i) => ({ x: b.x, y: b.y, z: b.z, q: b.q, hide: b.hide || (!!mine && !mine.hide && b !== mine && under(b, mine)), color: b.color || (b.color = colorOf(i)), me: i === V.me })));
    if (aim && mine) paintPower(world.project(mine.x, mine.y, mine.z), aim.p);
    tags(); paintClock(); picT = 0; if (gauge) measure(now, performance.now() - began);
    raf = requestAnimationFrame(frame);
  }
  const under = (b, m) => Math.hypot(b.x - m.x, b.y - m.y, b.z - m.z) < 0.12; // balls lie inside each other (at the tee): only mine shows
  const tagEls = [];
  function tags() {
    B.forEach((b, i) => {
      let el = tagEls[i]; if (!el) { el = tagEls[i] = document.createElement("span"); el.className = "tag"; $("#tags").append(el); }
      const q = i !== V.me && !b.hide && !intro && !(V.me >= 0 && !B[V.me].hide && under(b, B[V.me])) ? world.project(b.x, b.y + 0.3, b.z) : null, on = !!q && q[2];
      if (el._on !== on) { el._on = on; el.hidden = !on; }
      if (!on) return;
      if (el._n !== V.players[i].name) { el._n = V.players[i].name; el.textContent = el._n; }
      el.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`;
    });
    for (let i = B.length; i < tagEls.length; i++) if (tagEls[i]._on !== false) { tagEls[i]._on = false; tagEls[i].hidden = true; }
  }
  let clockText = null, lowAt = -1, leftAt = 0;
  function paintClock() {
    const el = $("#clock"); if (!el || !V) return;
    let s = null;
    if (V.phase === "play" && V.stage === "hole" && V.left != null) s = Math.max(0, Math.ceil(Math.min((V.clock + V.left - clockMs()) / 1000, V.limit)));
    const t = s == null ? "" : `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`;
    if (t === clockText) return; clockText = t; el.textContent = t; el.classList.toggle("low", s != null && s <= 10);
    if (s != null && s <= 5 && s > 0 && s !== lowAt && V.me >= 0 && !doneOf(V.me)) sfx("low"); lowAt = s;
  }
  let sayT = 0;
  function say(big, small, ms, cheer) {
    const el = $("#title"); clearTimeout(sayT); el.classList.remove("show", "cheer"); void el.offsetWidth;
    el.firstElementChild.textContent = big; el.lastElementChild.textContent = small; el.classList.toggle("cheer", !!cheer); el.classList.add("show");
    sayT = setTimeout(() => el.classList.remove("show"), ms);
  }
  function layout() { const a = $("#arena"); if (world && a.clientWidth && a.clientHeight) { upright = a.clientHeight > a.clientWidth; world.size(a.clientWidth, a.clientHeight); } }
  if (window.ResizeObserver) new ResizeObserver(layout).observe($("#arena")); else addEventListener("resize", layout);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wakeUp(); });

  // three.js is only fetched when a game starts (and quietly in advance while somebody looks at the start screen)
  let loading = null;
  function need3D() {
    return loading = loading || new Promise((ok, no) => {
      const s = document.createElement("script"); s.src = "three.min.js"; s.onload = ok; s.onerror = () => { loading = null; s.remove(); no(new Error("three.min.js")); }; document.head.append(s);
    });
  }
  setTimeout(() => need3D().catch(() => {}), 1200);
  let failed = "";
  async function openWorld() {
    if (world || failed) return;
    try { await need3D(); } catch (e) { $("#loading").textContent = "Die 3D-Ansicht lädt nicht. Bitte die Seite neu laden."; setTimeout(() => { if (mode) openWorld(); }, 3000); return; }
    if (world) return;
    try { world = window.MinigolfWorld(cv); } catch (e) { failed = "Dieser Browser zeigt kein 3D (WebGL fehlt oder ist ausgeschaltet)."; $("#loading").textContent = failed; return; }
    roll = new world.T.Quaternion();
    $("#loading").hidden = true;
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); toast("Die 3D-Ansicht startet neu …"); setTimeout(() => location.reload(), 800); });
    layout(); shown = ""; if (V) { showHole(); render(); } wakeUp();
  }

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }
  function reset() { shown = ""; B = []; level = null; cancelAim(); intro = null; watch = -1; overview = false; $("#pause").hidden = true; $("#title").classList.remove("show"); }

  function render() {
    if (mode === "local" && L) {
      if (!V || V.rid !== L.uid || V.phase !== L.phase || V.h !== L.h) { V = G.view(L, 0); showHole(); }
      showScreen("game"); renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { reset(); V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { if (!V) { V = R.view; syncClock(V); } showScreen("game"); renderGame(); }
    } else {
      reset(); V = null;
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  // totals only count holes whose last stroke has been seen
  const parTo = (n) => V.pars.slice(0, n).reduce((a, b) => a + b, 0);
  const seen = (i) => V.players[i].scores.length - (V.players[i].done && !doneOf(i) ? 1 : 0);
  const totalOf = (i) => V.players[i].scores.slice(0, seen(i)).reduce((a, b) => a + b, 0);
  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null, away = members && members[i] && !members[i].online, n = seen(i), d = doneOf(i);
    const cls = ["plate", watch === i ? "watch" : "", away ? "away" : "", p.out ? "outp" : ""].filter(Boolean).join(" ");
    const now = away ? "offline" : p.out ? "raus" : d ? `<b>✓ ${p.scores[V.h]}</b>`   : `<b>${V.players.length > 2 ? p.strokes : hits(p.strokes)}</b>`;
    return `<button type="button" class="${cls}" data-seat="${i}"${i === V.me ? "" : ` title="Ball von ${esc(p.name)} ansehen"`}><span class="pav" aria-hidden="true">${p.avatar}<i class="dot" style="--c:${colorOf(i)}"></i></span>` +
      `<span class="pinfo"><span class="pname">${i === V.me ? "Du" : esc(p.name)}</span><span class="pmeta">${now}${n ? `<i class="${tone(totalOf(i) - parTo(n))}">${rel(totalOf(i) - parTo(n))}</i>` : ""}</span></span></button>`;
  }

  function renderDock() {
    let who = "", hint = "";
    const p = V.me >= 0 ? V.players[V.me] : null, can = canShoot(), i = world && level && B.length ? eye() : -1;
    if (V.phase === "roundEnd") { who = "Runde vorbei"; }
    else if (!p) { who = "Du schaust zu"; hint = "Tippe oben auf einen Spieler, um seinem Ball zu folgen."; }
    else if (watch >= 0) { who = `Ball von ${V.players[watch].name}`; hint = "Tippe oben noch einmal für deinen Ball."; }
    else if (doneOf(V.me)) { who = p.out ? "Aufgegeben" : p.holed ? `Drin mit ${p.scores[V.h]} ${p.scores[V.h] === 1 ? "Schlag" : "Schlägen"}` : "Bahn vorbei"; const left = V.players.filter((q, j) => !doneOf(j) && !q.out).length; hint = left ? (i >= 0 ? `Du siehst jetzt ${V.players[i].name} zu.` : "") : "Gleich geht es weiter."; }
    else if (can) { who = p.strokes ? `Schlag ${p.strokes + 1}` : "Abschlag"; hint = pc && !noLock && !locked() ? "Ins Bild klicken, dann mit der Maus umsehen. Esc gibt sie wieder frei." : p.strokes < 1 && V.h === 0 ? (pc ? "Linke Taste halten, nach vorne schieben, loslassen." : "Vom Ball nach hinten ziehen und loslassen.") : p.strokes >= G.MAX - 1 ? "Das ist der letzte Schlag auf dieser Bahn." : ""; }
    else { who = hits(p.strokes); }
    $("#whoName").textContent = who; $("#whoHint").textContent = hint; $("#whoHint").hidden = !hint;
    $("#dock").classList.toggle("myturn", can);
    $("#who").hidden = V.phase === "roundEnd" && peek;
    $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    $("#reactBtn").hidden = mode !== "online";
  }

  // The score board. Standings: place, how it changed on this hole, what was played here, the total against par. Below: every hole, nine beside each other
  const standing = (sum) => { const l = V.players.map((_, i) => i).sort((a, b) => V.players[a].out - V.players[b].out || sum(a) - sum(b)), no = new Map(); l.forEach((i, k) => no.set(i, k && !V.players[i].out && !V.players[l[k - 1]].out && sum(l[k - 1]) === sum(i) ? no.get(l[k - 1]) : k + 1)); return [l, no]; };
  const mark = (s, par) => (s === 1 ? "ace" : s <= par - 2 ? "uu" : s < par ? "u" : s > par + 1 ? "oo" : s > par ? "o" : "");
  const tone = (d) => (d < 0 ? "t-u" : d > 0 ? "t-o" : "");
  const nameTag = (i) => (i === V.me ? "Du" : esc(V.players[i].name));
  function boardHTML(over) {
    const h = V.h, [order, no] = standing((i) => V.players[i].total), was = standing((i) => V.players[i].total - (V.players[i].scores[h] || 0))[1], cnt = (p, f) => p.scores.filter((s, k) => s != null && f(s, V.pars[k])).length;
    let top;
    if (V.players.length === 1) { const p = V.players[0], d = p.total - parTo(p.scores.length); top = `<div class="solo"${over ? ' id="reScores"' : ""}><div><b class="${tone(d)}">${rel(d)}</b><small>zum Par</small></div><div><b>${p.total}</b><small>Schläge</small></div><div><b>${cnt(p, (s, par) => s < par)}</b><small>unter Par</small></div></div>`; }
    else top = `<ol class="rank"${over ? ' id="reScores"' : ""}>${order.map((i) => {
      const p = V.players[i], s = p.scores[h], d = p.total - parTo(p.scores.length), up = h > 0 && !over && !p.out ? was.get(i) - no.get(i) : 0, best = over ? [p.aces && `${p.aces} × Hole-in-one`, cnt(p, (q, par) => q < par) && `${cnt(p, (q, par) => q < par)} × unter Par`].filter(Boolean).join(" · ") : "";
      const line = p.out ? "aufgegeben" : over ? best || "&nbsp;" : s == null ? "&nbsp;" : `<i class="sc ${mark(s, V.pars[h])}" style="font-style:normal">${s}</i>${G.nameOf(s, V.pars[h]) || `${rel(s - V.pars[h])} zum Par`}`;
      return `<li data-seat="${i}" class="${[no.get(i) === 1 && !p.out ? "first" : "", over && V.last.winners.includes(i) ? "win" : "", p.out ? "outp" : ""].join(" ").trim()}"><span class="no">${p.out ? "–" : no.get(i)}${up ? `<span class="mv ${up > 0 ? "up" : "dn"}" aria-label="${up > 0 ? "aufgestiegen" : "zurückgefallen"} um ${Math.abs(up)}">${up > 0 ? "▲" : "▼"}${Math.abs(up)}</span>` : ""}</span><span class="av" aria-hidden="true">${p.avatar}<i class="dot" style="--c:${colorOf(i)}"></i></span><span class="nm"><b>${nameTag(i)}</b><span>${line}</span></span><span class="sum"><b class="${tone(d)}">${rel(d)}</b><small>${hits(p.total)}</small></span></li>`;
    }).join("")}</ol>`;
    const blocks = []; for (let a = 0; a < V.n && (over || a <= h); a += 9) { // nine holes each, as far as one has come
      const cols = Array.from({ length: Math.min(9, V.n - a) }, (_, k) => a + k), add = (l) => cols.reduce((q, k) => q + (l[k] || 0), 0), now = (k) => (k === h && !over ? " now" : "");
      blocks.push(`<table class="card9${!over && h >= a && h < a + 9 ? " cur" : ""}"><thead><tr><th class="w" scope="col" aria-label="Spieler"></th>${cols.map((k) => `<th scope="col" class="${now(k).trim()}">${k + 1}</th>`).join("")}<th class="t" scope="col" aria-label="Summe">Σ</th></tr></thead><tbody><tr class="par"><td class="w">Par</td>${cols.map((k) => `<td class="${now(k).trim()}">${V.pars[k]}</td>`).join("")}<td class="t" style="font-size:14px">${add(V.pars)}</td></tr>` +
        order.map((i) => { const p = V.players[i]; return `<tr${i === V.me ? ' class="me"' : ""}><td class="w" style="--c:${colorOf(i)}">${nameTag(i)}</td>${cols.map((k) => { const s = p.scores[k]; return `<td class="${now(k).trim()}">${s == null ? "" : `<span class="sc ${mark(s, V.pars[k])}">${s}</span>`}</td>`; }).join("")}<td class="t">${add(p.scores) || ""}</td></tr>`; }).join("") + "</tbody></table>");
    }
    return `<div class="topcol">${top}</div><div class="cards">${blocks.join("")}<p class="key18"><span><i class="sc ace"></i>Hole-in-one</span><span><i class="sc u"></i>unter Par</span><span><i class="sc o"></i>über Par</span></p></div>`;
  }

  function renderGame() {
    if (!world) { openWorld(); if (!failed) $("#loading").hidden = false; }
    if (V.phase !== "roundEnd") peek = false;
    const head = `<span>Bahn ${V.h + 1}/${V.n}</span><small>Par ${V.hole.p}</small>${V.limit ? '<span id="clock"></span>' : ""}`;
    if (renderGame.head !== head) { renderGame.head = head; $("#roundInfo").innerHTML = head; clockText = null; }
    const plates = V.players.map((_, i) => plateHTML(i)).join("");
    if (renderGame.plates !== plates) { renderGame.plates = plates; $("#plates").innerHTML = plates; $("#plates").classList.toggle("many", V.players.length > 2); }
    B.forEach((b, i) => { b.color = colorOf(i); });
    renderDock(); wakeUp();

    // between two holes
    const calmNow = !rolling(), pause = V.phase === "play" && V.stage === "pause" && calmNow;
    if (pause) {
      const me = V.me >= 0 ? V.players[V.me] : null, s = me ? me.scores[V.h] : null, d = s == null ? 0 : s - V.hole.p;
      $("#paLabel").textContent = `Bahn ${V.h + 1} von ${V.n} geschafft`;
      $("#paTitle").textContent = me && me.holed ? `${G.nameOf(s, V.hole.p) || hits(s)}!` : V.hole.n;
      $("#paText").textContent = me && me.holed ? `${V.hole.n} · ${hits(s)} bei Par ${V.hole.p}` : `Par ${V.hole.p}`;
      const html = boardHTML(false); if (renderGame.board !== html) { renderGame.board = html; $("#paBoard").innerHTML = html; }
      const wait = V.players.filter((p, i) => !p.ready && !p.bot && !p.out && i !== V.me).length;
      $("#paBtn").hidden = !me || me.out; $("#paBtn").disabled = !!(me && me.ready);
      $("#paBtn").textContent = me && me.ready ? (wait ? "Warte auf die anderen …" : "Gleich geht es weiter …") : "Nächste Bahn";
      if ($("#pause").hidden) { $("#pause").hidden = false; $("#paBoard").scrollTop = 0; }
    } else $("#pause").hidden = true;

    const over = V.phase === "roundEnd" && calmNow;
    $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`; // the round's own number first: the same key never comes twice
      if (confettiFor !== k) { confettiFor = k; record(k); if (V.me < 0 || V.last.winners.includes(V.me)) setTimeout(() => confetti(), 500); }
    }
  }
  let confettiFor = null;
  $("#paBtn").addEventListener("click", () => { if (mode === "online") { $("#paBtn").disabled = true; } doAct({ t: "ready" }); });
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // keys: arrows turn the camera, space (hold and let go) strikes straight ahead, Q the whole hole, Esc closes or cancels
  const held = new Set();
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; else if (aim || charge) cancelAim(); else if (overview) setOverview(false); return; }
    if (open || $("#game").hidden || !$("#roundEnd").hidden || !$("#pause").hidden || !world || !V || !level) return;
    const k = e.key.toLowerCase(), t = e.shiftKey ? 0.008 : 0.04;
    if (k === "arrowleft" || k === "arrowright") { e.preventDefault(); turnBy(k === "arrowleft" ? -t : t, 0); }
    else if (k === "arrowup" || k === "arrowdown") { e.preventDefault(); turnBy(0, k === "arrowup" ? 0.05 : -0.05); }
    else if (k === "+" || k === "-") zoom(k === "+" ? 0.88 : 1.14);
    else if (k === "q") $("#viewBtn").click();
    else if (k === " ") { if (e.target.closest("button")) return; e.preventDefault(); if (e.repeat || held.has(" ")) return; held.add(" "); if (intro) endIntro(); else if (canShoot() && !drag) { overview = false; watch = -1; charge = { t: 0 }; } }
  });
  document.addEventListener("keyup", (e) => { if (e.key !== " ") return; held.delete(" "); if (charge) { charge = null; shoot(); } });
  addEventListener("blur", () => { held.clear(); if (charge) cancelAim(); });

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
  $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  function scoreList(el, winners) {
    const n = V.phase === "roundEnd" ? V.h + 1 : 0, order = V.players.map((_, i) => i).sort((a, b) => V.players[a].out - V.players[b].out || V.players[a].total - V.players[b].total);
    el.innerHTML = order.map((i) => {
      const p = V.players[i], m = p.scores.length, you = mode === "online" && i === V.me ? " (du)" : "";
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${you}<small>${p.out ? "aufgegeben" : (m || n ? rel(p.total - parTo(m)) : "") + (p.aces ? ` · ${p.aces} Hole-in-one` : "")}</small></span><b>${p.total}</b></li>`;
    }).join("");
  }
  function renderRoundEnd() {
    const last = V.last, w = last.winners, mine = w.includes(V.me), names = w.map((i) => V.players[i].name).join(" und "), n = w.length ? V.players[w[0]].total : V.players[0].total;
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = last.alone ? (w.length ? (n < last.par ? "Unter Par!" : "Genau Par!") : "Geschafft!") : mine ? (w.length > 1 ? "Ihr gewinnt!" : "Du gewinnst!") : w.length ? `${names} ${w.length > 1 ? "gewinnen" : "gewinnt"}!` : "Niemand gewinnt";
    $("#reText").textContent = `${hits(n)} auf ${V.h + 1} ${V.h ? "Bahnen" : "Bahn"}, Par ist ${last.par}.`;
    $("#reBoard").innerHTML = boardHTML(true);
    UI.roundEndFooter({ over: true, next: "Nochmal" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("minigolf", key, { won: V.last.winners.includes(i), draw: V.last.winners.length > 1 && V.last.winners.includes(i), online: mode === "online" });
  }

  const segHTML = (list, cur) => list.map(([v, a]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${a}</button>`).join("");
  function renderHome() {
    LOOK.render();
    for (const k of Object.keys(SET)) $(`#${k}Local`).innerHTML = segHTML(SET[k][0], own[k]);
    const s = store.get(K.local);
    HOME.resume(s && s.players && s.phase === "play" ? `${G.COURSES[s.course] || ""} · Bahn ${s.h + 1} von ${s.n}` : "");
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
        const meM = m.members[m.you], waiting = !!(m.view && meM && meM.lobby) && !watching;
        R = m; mode = "online";
        if (m.view && !waiting) receive(m.events, m.view);
        render();
      },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() { const b = V && B[V.me]; if (b && b.film && !b.film.ev.n) { b.film = null; [b.x, b.y, b.z] = V.players[V.me].at; render(); } }, // my stroke was refused
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "minigolf",
    // "Jetzt beenden und werten": how far the game is (0..1) and how it stands
    early: (V) => ({ part: Math.min(0.95, V.players.reduce((n, p) => n + p.scores.length, 0) / (V.players.length * V.n)), low: true, score: V.players.map((p) => p.total + V.pars.slice(p.scores.length).reduce((a, b) => a + b, 0) + (p.out ? 99 : 0)), show: (i) => V.players[i].total + " Schläge" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const id of Object.keys(SET)) {
        const el = $(`#${id}Online`), k = R[id] + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(SET[id][0], R[id]); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `${G.COURSES[V.course]}, ${V.n} Bahnen${V.kind ? ", gewürfelt" : ""}${V.limit ? `, ${V.limit} Sekunden pro Bahn` : ""}.` : "";
      },
      local(box) {
        if (V && V.phase === "play" && V.stage === "hole" && !V.players[0].done) box.append(UI.armed("Diese Bahn auslassen (zählt 11)", () => { localTick(); doAct({ t: "pick" }); }));
        box.append(
          UI.armed("Neu starten", () => { L.round--; G.startRound(L); pausedAt = 0; peek = false; saveLocal(); receive([], G.view(L, 0)); render(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; render(); })
        );
      },
      player(box) {
        if (!V || V.phase !== "play" || V.me < 0 || V.players[V.me].out) return;
        if (V.stage === "hole" && !V.players[V.me].done) box.append(UI.armed("Diese Bahn auslassen (zählt 11)", () => wsSend({ t: "act", a: { t: "pick" } })));
        if (R && R.you === R.host && V.stage === "hole" && V.players.some((p, i) => i !== V.me && !p.done)) box.append(UI.armed("Bahn für die anderen beenden", () => wsSend({ t: "act", a: { t: "skip" } })));
        box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: () => false
    }
  });
  function wsSend(m) { return UI.send(m); }

  // ---------- start screen ----------
  for (const k of Object.keys(SET)) {
    const val = (b) => SET[k][1](b.dataset.v);
    $(`#${k}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [k]: val(b) }); });
    $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { own[k] = val(b); store.set(K[k], own[k]); renderHome(); } });
  }
  function startLocal(state) {
    L = state; mode = "local"; peek = false; watching = false; reset(); V = null;
    if (L.savedAt) G.shift(L, Date.now() - L.savedAt); // the clock stood still while the game was closed
    pausedAt = 0; saveLocal(); V = G.view(L, 0); showHole(); render(); wake();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster();
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, own.course, own.holes, own.limit, own.level, own.kind));
  });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (!s) return render(); startLocal(s); });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { store.del(K.local); L = null; mode = null; render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  // keep the screen on while playing (needs HTTPS; silently skipped otherwise)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && mode) wake(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("minigolf-server", "minigolf").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
