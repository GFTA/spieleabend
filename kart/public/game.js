// Kart engine: the cup around the races. Pure state + rules, shared by the browser (single player) and the Node server (online). No DOM, no I/O.
// How karts drive and what items do is in race.js, what a track is in track.js, which tracks there are in tracks.js.
//
// S is what is saved and sent to everybody. The race itself (60 steps a second) lives beside it (live): it is worked out up to "now" whenever the clock
// is looked at (tick) and is gone after a restart, then the race simply starts again.
//
// S.stage: "garage" (everybody picks a kart; the driver is always the own avatar), "race" (S.t0 = when the lights go green), "pause" (points between two races, until S.nextAt), "end".
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./tracks2.js"), require("./race.js"), require("../../shared/avatars.js"), require("./builder.js"));
  else root.KartGame = factory(root.KartTracks, root.KartRace, root.SAAvatars, root.KartBuilder);
})(typeof self !== "undefined" ? self : this, function (Tr, Rc, AV, Bd) {
  "use strict";

  const MAX_PLAYERS = 16, MAX_KARTS = 8; // more than eight people: two in a kart
  const TRACKS = "d4ce2be4"; // changes with the files that make up tracks and driving (`node test/stamp.js` writes it): a page that is still open then notices that there is a new version
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Mega Max", "Laser Lea", "Funken Fritz", "Schrauben Susi", "Bolzen Bernd", "Nitro Nina", "Kurven Kurt", "Reifen Rita", "Auspuff Alf", "Blech Bea", "Kolben Karl"];
  const AVATARS = AV.AVATARS, BOT_AVATAR = AV.BOT;
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const CUPS = Tr.CUPS, MIX = 4; // a cup: its four tracks; "mix": four drawn at random
  const COURSES = Object.assign(Object.fromEntries(Object.entries(CUPS).map(([id, c]) => [id, c.name])), { mix: "Bunt gemischt", bau: "Selbst gebaut" }, Object.fromEntries(Tr.LIST.map((id) => [id, Tr.DEFS[id].name])));
  const nameOf = (id) => (has(COURSES, id) ? COURSES[id] : "Eure Strecke"); // a built track has a name of its own only for the program
  const CLASSES = { 1: "Gemütlich", 2: "Flott", 3: "Rasant", 4: "Spiegel" }; // 4: as fast as 3, and left is right (the browser turns the picture and the steering round)
  const ITEMS = { 1: "Mit Items", 0: "Ohne Items" };
  const CREWS = { 1: "Allein im Kart", 2: "Zu zweit im Kart" };
  const LAPS = [1, 2, 3, 4, 5];
  const KARTS = Rc.KARTS;
  const POINTS = [15, 12, 10, 9, 8, 7, 6, 5];
  const INTRO = 8000;        // the look at the track and the lights
  const PAUSE = 16000;       // how long the points stay between two races
  const GARAGE = 45000;      // time to pick, when somebody else is waiting
  const BUILD = 75000;       // the same, when there are parts to choose too

  const has = (o, k) => (typeof k === "number" || typeof k === "string") && k !== "" && Object.prototype.hasOwnProperty.call(o, k);
  const normCourse = (n) => (typeof n === "string" && has(COURSES, n) ? n : "cup");
  const normCls = (n) => (has(CLASSES, n) ? +n : 2);
  const normLaps = (n) => (LAPS.includes(+n) ? +n : 3);
  const normItems = (n) => (n != null && has(ITEMS, n) ? +n : 1);
  const normCrew = (n) => (has(CREWS, n) ? +n : 1);
  const normLevel = (n) => (has(LEVELS, n) ? +n : 2);
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const figOf = (p, i) => (AVATARS.includes(p.fig) ? p.fig : avatarOf(p, i)); // who sits in the kart: the own avatar, a computer borrows one each round
  const rand = (n) => Math.floor(Math.random() * n);
  const log = (S, msg) => { S.log.push(msg); if (S.log.length > 60) S.log.shift(); };
  const timeText = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")},${String(Math.floor(t * 100 % 100)).padStart(2, "0")}`;

  // ---------- two in a kart ----------
  // S.crews (else null): one for every kart, { d, g: who drives and who sits in the back (index of a person, -1 = nobody, the computer does it), kart, points, ... }.
  // What the race and the points count are karts: units(S) = the crews, or the players themselves when everybody has a kart of their own.
  const units = (S) => S.crews || S.players;
  const human = (S, i) => i >= 0 && !!S.players[i] && !S.players[i].bot && !S.players[i].out;
  const seatOf = (S, pi) => { if (!Number.isInteger(pi) || !S.players[pi]) return null; if (!S.crews) return S.players[pi] ? { c: pi, s: "d" } : null; for (let c = 0; c < S.crews.length; c++) for (const s of ["d", "g"]) if (S.crews[c][s] === pi) return { c, s }; return null; };
  const seatName = (S, c, s) => { const q = S.crews[c], i = q[s]; return i >= 0 ? S.players[i].name : s === "g" ? q.ng : q.nd; };
  const unitName = (S, i) => (S.crews ? `${seatName(S, i, "d")} & ${seatName(S, i, "g")}` : S.players[i].name);
  function seats(S, pool, karts) { // friends sit as they like, that is what the garage is for; at first everybody has the wheel, whoever comes after the eighth sits in the back
    const n = S.players.length, old = S.crews, K = Math.min(MAX_KARTS, Math.max(4, n)), all = new Set(S.players.map((_, i) => i)), names = BOT_NAMES.filter((x) => !S.players.some((p) => p.name === x)); let q = n, w = 0; const name = () => names[w++ % names.length]; const bot = () => pool[q++ % pool.length];
    if (old && old.length === K && old.every((c) => ["d", "g"].every((s) => c[s] < 0 || all.delete(c[s]))) && !all.size) S.crews = old.map((c) => ({ d: c.d, g: c.g, kart: c.kart, wins: c.wins })); // the same crews once more
    else S.crews = Array.from({ length: K }, (_, c) => ({ d: c < n ? c : -1, g: c + K < n ? c + K : -1, kart: "", wins: 0 }));
    for (const c of S.crews) { if (!c.kart || (!human(S, c.d) && !human(S, c.g))) c.kart = karts[rand(karts.length)]; Object.assign(c, { points: 0, fd: bot(), fg: bot(), nd: name(), ng: name(), lvl: 1 + rand(3), ask: -1, askAt: 0 }); }
  }

  // ---------- game flow ----------
  // players: [{ name, bot, avatar }]; course: a cup, "mix" or one track
  function newGame(players, course, cls, laps, items, level, crew) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, lvl: 1 + rand(3), fig: "", kart: "", parts: [] })),
      course: normCourse(course), cls: normCls(cls), laps: normLaps(laps), wish: normLaps(laps), items: normItems(items), level: normLevel(level), crew: normCrew(crew), crews: null, round: 0, log: [], last: null
    };
    startRound(S);
    return S;
  }
  function startRound(S) {
    const now = Date.now(), people = S.players.map((p, i) => (p.bot ? "" : avatarOf(p, i))), pool = AVATARS.filter((a) => a !== BOT_AVATAR && !people.includes(a)), karts = Object.keys(KARTS);
    S.round++; S.phase = "play"; S.last = null; S.cur = -1; S.log = [];
    S.tracks = CUPS[S.course] ? CUPS[S.course].list.slice() : S.course === "mix" ? draw() : [S.course]; S.plan = null; S.laps = S.wish || S.laps; S.n = S.tracks.length; S.ri = 0; S.results = []; S.t0 = 0; S.grid = []; S.seed = 1 + rand(1e6);
    for (let i = pool.length - 1; i > 0; i--) { const j = rand(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    S.players.forEach((p, i) => { p.fig = p.bot ? pool[i % pool.length] : people[i]; if (!p.kart || p.bot) p.kart = karts[rand(karts.length)]; Object.assign(p, { points: 0, ready: p.bot, out: false, parts: [] }); });
    if (S.crew === 2 || S.players.length > MAX_KARTS) seats(S, pool, karts); else S.crews = null;
    if (S.course === "bau") { const l = S.players.filter((p) => !p.bot), h = Bd.deal(l.length, Math.random); l.forEach((p, i) => { p.hand = h[i]; }); }
    S.stage = "garage"; S.nextAt = S.players.filter((p) => !p.bot).length > 1 ? now + (S.course === "bau" ? BUILD : GARAGE) : 0;
    log(S, S.course === "bau" ? "Jeder bekommt drei Karten und legt zwei davon. Daraus wird die Strecke." : S.n > 1 ? `${COURSES[S.course]} über ${S.n} Strecken.` : `${COURSES[S.course]}, ein Rennen.`);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // last: the tutorial counts on the random numbers before it
  }
  function draw() { const l = Tr.LIST.slice(); for (let i = l.length - 1; i > 0; i--) { const j = rand(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, MIX); }
  const lvOf = (S, i) => S.level || units(S)[i].lvl || 2; // 0 = random: every computer got its own strength

  // ---------- building ----------
  // the track from the cards everybody laid; whoever ran out of time lays what lies on the left of the hand
  function build(S) {
    const parts = []; S.players.forEach((p, i) => { if (!p.bot) for (const id of (p.parts || []).concat((p.hand || []).filter((x) => !(p.parts || []).includes(x))).slice(0, Bd.TAKE)) parts.push([id, i]); });
    S.plan = Bd.make(parts, 1 + rand(1e6), Bd.LANDS[rand(Bd.LANDS.length)]); S.tracks = [`bau-${rand(1e9).toString(36)}`];
    know(S); S.laps = Math.max(1, Math.min(S.laps, Math.round(S.laps * 78 / (Tr.get(S.tracks[0]).len / 29)))); // many cards make a long lap: then fewer of them
    for (const [id, i] of S.plan.parts) if (i >= 0) log(S, `${Bd.PARTS[id].name} von ${S.players[i].name}.`);
  }
  const know = (S) => { if (S.plan) Bd.use(S.tracks[0], S.plan); }; // after a restart, or when many others were built since

  function openRace(S, ri) {
    if (S.course === "bau" && !S.plan) build(S);
    const now = Date.now(), U = units(S), n = U.length, l = U.map((_, i) => i), auto = (i) => +(S.crews ? !human(S, U[i].d) && !human(S, U[i].g) : U[i].bot);
    S.ri = ri; S.stage = "race"; S.t0 = now + INTRO; S.nextAt = 0; S.seed = 1 + rand(1e6);
    if (!ri) { for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [l[i], l[j]] = [l[j], l[i]]; } if (n > 3) l.sort((a, b) => auto(b) - auto(a)); } // the computers in front, there is something to overtake
    else l.sort((a, b) => U[a].points - U[b].points); // whoever leads starts at the back
    S.grid = l; for (const p of S.players) p.ready = p.bot || p.out;
    lives.delete(S); log(S, `Rennen ${ri + 1}: ${nameOf(S.tracks[ri])}, ${S.laps} ${S.laps === 1 ? "Runde" : "Runden"}.`);
  }

  // the race beside the state. solo: everything is driven here; otherwise the karts of people are driven in their browsers
  const lives = new WeakMap();
  const byBot = (S, i) => (S.crews ? !human(S, S.crews[i].d) : !!(S.players[i].bot || S.players[i].out)), driven = (S, i) => !!S.solo || byBot(S, i);
  function live(S) {
    if (S.stage !== "race") return null;
    know(S);
    let W = lives.get(S);
    if (!W) {
      if (Date.now() > S.t0 + 1500) S.t0 = Date.now() + 4000; // the page or the server was gone in the middle of the race: once more from the lights
      W = Rc.create(units(S).map((p, i) => ({ kart: p.kart, lv: lvOf(S, i), bot: byBot(S, i), own: driven(S, i) })), { track: S.tracks[S.ri], cls: S.cls, laps: S.laps, items: S.items, auth: true, seed: S.seed, grid: S.grid, duo: !!S.crews });
      W.t = (Date.now() - S.t0) / 1000; W.inputs = {}; lives.set(S, W);
    }
    return W;
  }
  // the same race once more from the lights
  const restart = (S) => { lives.delete(S); };
  // work the race out up to now
  function run(S) {
    const W = live(S), want = (Date.now() - S.t0) / 1000;
    units(S).forEach((p, i) => { const k = W.karts[i], b = byBot(S, i), own = driven(S, i); if (S.crews) k.gbot = !human(S, p.g); if (k.bot !== b || k.own !== own) { if (own && !k.own) { const v = k.v, g = k.prog; W.put(k, k.r, k.s, k.d, 0); k.v = v; k.prog = g; } k.bot = b; k.own = own; } });
    for (const k of W.karts) if (!k.own && W.t > 1 && W.t - (k.heardT || 0) > 0.8) k.v *= 0.9; // nothing heard from this one: it rolls to a stop
    if (want - W.t > 20) { S.t0 += (want - W.t - 0.1) * 1000; return W; } // the computer slept
    if (W.hand && Date.now() - W.hand < 250) return W; // the browser makes the steps itself, picture by picture
    while (W.t + Rc.DT <= want && !W.over) W.step(W.inputs);
    if (W.out.length > 4000) W.out.splice(0, 2000); // nobody listens
    return W;
  }

  function closeRace(S, events) {
    const W = lives.get(S), l = W.result(), U = units(S), inn = l.filter((r) => !U[r.i].out).concat(l.filter((r) => U[r.i].out));
    const res = { track: S.tracks[S.ri], list: inn.map((r, p) => ({ i: r.i, t: Math.round(r.time * 1000) / 1000, fin: r.fin, pts: U[r.i].out ? 0 : POINTS[p] || 0 })) };
    for (const r of res.list) U[r.i].points += r.pts;
    S.results.push(res); lives.delete(S);
    const a = res.list[0]; log(S, `${nameOf(res.track)}: ${unitName(S, a.i)} ${S.crews ? "gewinnen" : "gewinnt"} in ${timeText(a.t)}.`);
    events.push({ t: "race", ri: S.ri, first: a.i });
    if (S.ri + 1 >= S.n || inPlay(S).length < least(S)) return endRound(S, events);
    S.stage = "pause"; S.nextAt = Date.now() + PAUSE; for (const p of S.players) p.ready = p.bot || p.out;
  }
  const inPlay = (S) => S.players.filter((p) => !p.out), least = (S) => (S.crews ? 1 : Math.min(2, S.players.length)); // two in a kart: it goes on while anybody plays
  // the best time a decent driver needs: alone one drives against it
  const parOf = (S) => S.tracks.slice(0, S.results.length).reduce((t, id) => t + Tr.get(id).len * S.laps / (Rc.speedOf(id, S.cls) * 0.985), 0);
  const standing = (S) => units(S).map((_, i) => i).sort((a, b) => !!units(S)[a].out - !!units(S)[b].out || units(S)[b].points - units(S)[a].points || lastPlace(S, a) - lastPlace(S, b));
  const lastPlace = (S, i) => { const r = S.results[S.results.length - 1]; return r ? r.list.findIndex((q) => q.i === i) : 0; };
  function endRound(S, events) {
    know(S); const U = units(S), alone = U.length === 1, total = S.results.reduce((t, r) => t + r.list[0].t, 0), par = alone ? Math.round(parOf(S) * 1000) / 1000 : 0, l = standing(S);
    const winners = !S.results.length ? [] : alone ? (total <= par ? [0] : []) : U[l[0]].out ? [] : [l[0]];
    S.phase = "roundEnd"; S.stage = "end"; S.nextAt = 0;
    for (const i of winners) U[i].wins = (U[i].wins || 0) + 1;
    S.last = { winners, over: true, alone, par, total, order: l };
    log(S, alone ? `Ziel in ${timeText(total)}, Vorgabe ${timeText(par)}.` : winners.length ? `${unitName(S, winners[0])} ${S.crews ? "gewinnen" : "gewinnt"} mit ${U[winners[0]].points} Punkten.` : "Das Spiel ist vorbei.");
    events.push({ t: "end", winners });
  }

  const waiting = (S) => S.players.some((p) => !p.ready && !p.bot && !p.out);
  // The race asks for its steps itself: a look at the clock every few hundredths of a second. In the browser every picture does that (solo)
  function nextDeadline(S) {
    if (S.phase !== "play") return -1;
    if (S.stage === "race") return S.solo ? 500 : 12;
    if (!waiting(S)) return 300;
    return S.nextAt ? Math.max(0, S.nextAt - Date.now()) : -1;
  }
  function tick(S) {
    const events = [];
    if (S.phase !== "play") return events;
    if (S.stage === "race") { if (run(S).over) closeRace(S, events); }
    else if (!waiting(S) || (S.nextAt && Date.now() >= S.nextAt)) { openRace(S, S.stage === "garage" ? 0 : S.ri + 1); events.push({ t: "open", ri: S.ri }); }
    return events;
  }
  // single player: the menu was open or the page closed, everything moves back by ms
  function shift(S, ms) { for (const k of ["t0", "nextAt"]) if (S[k]) S[k] += ms; }

  // Actions: {t:"pick", kart} (garage), {t:"ready"} (garage: done, pause: go on), {t:"giveup"}, {t:"next"}
  function act(S, pi, a) {
    const events = [], fail = (error) => ({ ok: false, error, events: [] }), ok = () => ({ ok: true, events });
    const p = Number.isInteger(pi) ? S.players[pi] : null;
    if (!p) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Rennen läuft noch.");
      startRound(S); events.push({ t: "garage" });
      return ok();
    }
    if (S.phase !== "play") return fail("Das Spiel ist vorbei.");
    if (a.t === "giveup") {
      if (p.out) return fail("Du bist schon raus.");
      p.out = true; p.ready = true; log(S, `${p.name} gibt auf.`); events.push({ t: "giveup", pi });
      if (inPlay(S).length < least(S)) endRound(S, events);
      return ok();
    }
    if (a.t === "pick") {
      if (S.stage !== "garage") return fail("Das Rennen hat schon begonnen.");
      if (typeof a.kart !== "string" || !has(KARTS, a.kart)) return fail("Diese Auswahl gibt es nicht.");
      if (S.crews) { const q = seatOf(S, pi); if (!q || p.ready) return fail("Du bist schon bereit."); S.crews[q.c].kart = a.kart; } else p.kart = a.kart; events.push({ t: "pick", pi });
      return ok();
    }
    if (a.t === "sit") { // take a free seat (nobody or a computer sits there); whoever has the wheel and who sits in the back is settled here
      const me = S.crews && seatOf(S, pi), q = me && Number.isInteger(a.c) ? S.crews[a.c] : null;
      if (S.stage !== "garage" || !q || (a.s !== "d" && a.s !== "g")) return fail("Diesen Platz gibt es nicht.");
      if (p.ready) return fail("Du bist schon bereit."); const was = q[a.s]; if (was === pi) return ok(); if (human(S, was)) return fail("Da sitzt schon jemand.");
      S.crews[me.c][me.s] = was; q[a.s] = pi; events.push({ t: "sit", pi, c: a.c });
      return ok();
    }
    if (a.t === "swap") { // change places within the kart, also in the middle of a race: at once with the computer, with a friend when he says yes too
      const me = S.crews && seatOf(S, pi); if (!me || p.out) return fail("Hier gibt es nichts zu tauschen."); const q = S.crews[me.c], o = me.s === "d" ? q.g : q.d, now = Date.now();
      if (S.stage === "garage" && p.ready) return fail("Du bist schon bereit."); if (S.stage === "race" && now < S.t0 - 1500) return fail("Gleich geht es los."); if (now - (q.last || 0) < 1500) return fail("Einen Moment noch.");
      if (human(S, o) && !(q.ask === o && now - q.askAt < 8000)) { q.ask = pi; q.askAt = now; events.push({ t: "ask", pi, c: me.c, to: o }); return ok(); }
      [q.d, q.g] = [q.g, q.d]; q.ask = -1; q.last = now; events.push({ t: "swap", c: me.c, pi });
      return ok();
    }
    if (a.t === "parts") { // which parts I want in the track, all of them at once
      if (S.stage !== "garage" || S.course !== "bau") return fail("Gerade wird nicht gebaut.");
      if (p.ready) return fail("Du bist schon bereit.");
      if (!Array.isArray(a.parts) || a.parts.length > Bd.TAKE || !a.parts.every((x) => typeof x === "string" && (p.hand || []).includes(x)) || new Set(a.parts).size !== a.parts.length) return fail("Diese Auswahl gibt es nicht.");
      p.parts = a.parts.slice(); events.push({ t: "parts", pi });
      return ok();
    }
    if (a.t === "ready") {
      if (S.stage !== "garage" && S.stage !== "pause") return fail("Gerade läuft ein Rennen.");
      if (p.ready) return fail("Du bist schon bereit.");
      p.ready = true; events.push({ t: "ready", pi });
      if (!waiting(S)) { openRace(S, S.stage === "garage" ? 0 : S.ri + 1); events.push({ t: "open", ri: S.ri }); }
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // The computers drive inside the race (race.js, think), here they have nothing to decide
  const botMove = () => null, botPlan = () => null;

  // ---------- messages of a kart that is driven in a browser (online) ----------
  const num = (v, a, b) => typeof v === "number" && v >= a && v <= b;
  // k: what R.pack sent, clock: the race clock it belongs to. The place is believed within what a kart can drive in the time since the last message
  function heard(S, pi, a, clock) {
    const q = seatOf(S, pi), W = q && q.s === "d" && S.stage === "race" ? live(S) : null, k = W && W.karts[q.c]; if (!k || k.own) return false;
    if (!Array.isArray(a) || a.length !== 10 || !a.every((v) => typeof v === "number" && Number.isFinite(v)) || !num(clock, -20, 1e4)) return false;
    const R1 = Number.isInteger(a[0]) && a[0] >= 0 ? W.T.ribs[a[0]] : null;
    if (!R1 || !num(a[1], 0, R1.len + 0.1) || !num(a[2], -40, 40) || !num(a[3], -40, 60) || !num(a[4], -3.2, 3.2) || !num(a[5], -12, W.vc * 2.3) || !Number.isInteger(a[6]) || a[6] < 0 || a[6] >= 1 << 20 || !num(a[7], -1, 1) || !num(a[8], 0, 10)) return false;
    if (W.t < 0) return true;
    const age = Math.max(0, Math.min(0.5, W.t - clock)), now = Rc.wrap(W.T.ms(a[0], a[1]) - W.T.start, W.len), d = Rc.wrap(now - Rc.wrap(k.prog, W.len), W.len), room = (W.t - (k.heardT === undefined ? 0 : k.heardT)) * W.vc * 2.3 + 30;
    if (Math.abs(d) > room) return false;
    k.heardT = W.t; W.read(k, a.slice(0, 9).concat(k.prog + d), k.fin ? 0 : age, false);
    k.coins = Math.round(a[8]);
    return true;
  }
  // something a kart in a browser asks for: { k: "use", b } its item, "box" / "drop" with i (touched it), "pop" (its bubble burst on something)
  function asked(S, pi, m) {
    const seat = seatOf(S, pi), W = seat && S.stage === "race" ? live(S) : null, k = W && W.karts[seat.c]; if (!k || W.t < 0 || k.fin || S.players[pi].out) return false;
    if (S.crews && (seat.s === "g" || m.k === "use" || m.k === "gun" || m.k === "swat" || m.k === "turn")) { // the one in the back
      if (seat.s !== "g" || k.gbot) return false; if (num(m.a, -3.2, 3.2)) k.aim = m.a; if (num(m.l, -1, 1)) k.lean = m.l;
      return m.k === "use" ? W.use(k, undefined, k.aim) : m.k === "swat" ? W.swat(k) : m.k === "turn" ? W.turn(k) : m.k === "gun";
    }
    if (k.own) return false;
    const close = (x, r) => (x.x - k.x) ** 2 + (x.y - k.y) ** 2 + (x.z - k.z) ** 2 < r * r;
    if (m.k === "use") return W.use(k, m.b === true ? true : m.b === false ? false : undefined);
    if (m.k === "pop") { k.shield = 0; return true; }
    if (!Number.isInteger(m.i)) return false;
    if (m.k === "box") { const b = W.T.boxes[m.i]; if (!W.items || !b || W.boxT[m.i] > W.t + 0.25 || !close(b, 14)) return false; W.box(m.i, k); return true; }
    if (m.k === "drop") { const x = W.drops.find((y) => y.id === m.i); if (!x || !close(x, 14)) return false; W.gone(x, "hit"); W.hurt(k, "spin", x.by); return true; }
    return false;
  }

  // Only the parts somebody picks stay hidden until the track is built (np: how many); pi only marks who "me" is. The race itself is not in here, it has its own messages (server.js)
  function view(S, pi) {
    const now = Date.now();
    return {
      me: S.players[pi] ? pi : -1, phase: S.phase, cur: -1, round: S.round, rid: S.uid, crew: S.crew, ...(S.crews ? { crews: S.crews.map((c, i) => ({ d: c.d, g: c.g, nd: seatName(S, i, "d"), ng: seatName(S, i, "g"), fd: human(S, c.d) || (c.d >= 0 && !S.players[c.d].out) ? figOf(S.players[c.d], c.d) : c.fd, fg: human(S, c.g) || (c.g >= 0 && !S.players[c.g].out) ? figOf(S.players[c.g], c.g) : c.fg, kart: c.kart, points: c.points, wins: c.wins || 0, lv: lvOf(S, i), ask: c.ask >= 0 && now - c.askAt < 8000 ? c.ask : -1 })) } : {}), stage: S.stage, ri: S.ri, n: S.n, tracks: S.tracks, track: S.tracks[S.ri],
      course: S.course, ...(S.course === "bau" ? { plan: S.plan, hand: S.players[pi] && !S.players[pi].bot ? (S.players[pi].hand || []).slice() : [], parts: S.players[pi] ? (S.players[pi].parts || []).slice() : [] } : {}), cls: S.cls, laps: S.laps, items: S.items, level: S.level, grid: S.grid, seed: S.seed,
      clock: S.t0 ? now - S.t0 : 0, wait: S.nextAt ? Math.max(0, S.nextAt - now) : null,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, fig: figOf(p, i), kart: p.kart, points: S.crews ? (seatOf(S, i) ? S.crews[seatOf(S, i).c].points : 0) : p.points, ready: !!p.ready, out: !!p.out, lv: S.crews ? 2 : lvOf(S, i), ...(S.course === "bau" && !S.plan ? { np: (p.parts || []).length } : {}) })),
      results: S.results, log: S.log.slice(), last: S.last
    };
  }

  return {
    MAX_PLAYERS, MAX_KARTS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, COURSES, CUPS, CLASSES, ITEMS, CREWS, LAPS, KARTS, POINTS, INTRO, PAUSE, GARAGE, TRACKS, nameOf,
    normCourse, normCls, normLaps, normItems, normLevel, normCrew, timeText, standing, units, seatOf, unitName,
    newGame, startRound, restart, act, tick, nextDeadline, shift, botMove, botPlan, live, heard, asked, view
  };
});
