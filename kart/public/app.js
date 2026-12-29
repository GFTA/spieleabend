// Kart UI: single player (against the computer or the clock) and online rooms share one 3D view (world.js).
// The race runs in race.js. Alone everything is driven here; online my kart is driven here at once, without waiting for the server, and the others
// come from it about 20 times a second.
(() => {
  "use strict";
  const G = window.KartGame, Rc = window.KartRace, Tr = window.KartTracks, Bd = window.KartBuilder;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !G.nameOf || !Rc || !Tr || !Bd || !window.KartSound) {
    let tried = false;
    try { tried = sessionStorage.getItem("kart.reloaded") === "1"; sessionStorage.setItem("kart.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("kart.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s), { DT } = Rc, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const K = { local: "kart.v1", online: "kart.online", me: "kart.me", course: "kart.course", cls: "kart.cls", laps: "kart.laps", items: "kart.items", level: "kart.level", crew: "kart.crew",
    sound: "kart.sound", avatar: "kart.avatar", look: "kart.look", kart: "kart.kart", music: "kart.music", gas: "kart.gas", aid: "kart.aid", best: "kart.best", glided: "kart.glided", gfx: "kart.gfx2" };
  const store = Spieleabend.store;

  // table design (shared, kit.js), applied before anything is drawn; the race always fills the screen, so there is no size
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: null });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, norm]
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]).sort((x, y) => (x[0] || 9) - (y[0] || 9)); // "Zufällig" (0) last
  const SET = {
    course: [Object.entries(G.COURSES), G.normCourse], cls: [Object.entries(G.CLASSES), G.normCls], laps: [G.LAPS.map((n) => [n, String(n)]), G.normLaps],
    items: [[[1, G.ITEMS[1]], [0, G.ITEMS[0]]], G.normItems], level: [LEVELS, G.normLevel], crew: [Object.entries(G.CREWS).map(([v, n]) => [+v, n]), G.normCrew]
  };
  const own = {}; // my settings for single player
  for (const k of Object.keys(SET)) { const v = store.get(K[k]); own[k] = SET[k][1](v == null ? undefined : v); }

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // cup over, looking at the podium
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol), touch = matchMedia("(pointer:coarse)").matches;
  const HOME = window.HomeUI({ key: "kart.opp", max: G.MAX_KARTS, botNames: G.BOT_NAMES, min: 0, start: 7, onChange: () => renderHome() });

  // Two in a kart: the engine counts people, everything shown here counts karts. V.players then are karts, V.me is mine, V.seat what I do in it ("d" drives,
  // "g" sits in the back), V.pi who I am and V.raw what the engine said. Alone in a kart both are the same.
  function karts(v) {
    if (!v || v.raw) return v; const q = { ...v, raw: v, pi: v.me, seat: "d" }; if (!v.crews) return q;
    q.me = v.me < 0 ? -1 : v.crews.findIndex((c) => c.d === v.me || c.g === v.me); q.seat = q.me >= 0 && v.crews[q.me].g === v.me ? "g" : "d"; const on = (i) => i >= 0 && !v.players[i].bot && !v.players[i].out;
    q.players = v.crews.map((c, i) => ({ ...c, name: `${c.nd} & ${c.ng}`, fig: c.fd, fig2: c.fg, avatar: c.fd, bot: !on(c.d) && !on(c.g), hd: on(c.d), hg: on(c.g), out: i === q.me && !!v.players[v.me].out, ready: [c.d, c.g].every((x) => !on(x) || v.players[x].ready) })); return q;
  }
  const I = () => (V && V.pi >= 0 ? V.raw.players[V.pi] : null), who = (i) => (V.raw.players[i] ? V.raw.players[i].name : ""), member = (i) => (V.raw.crews ? V.players[i].d : i), seatAttr = (i) => { const m = member(i); return m >= 0 ? m : ""; }; // a person's own place in the room
  const back = () => !!V && V.seat === "g" && !!V.raw.crews;

  // ---------- helpers ----------
  const esc = Spieleabend.esc, { toast, confetti, showBubble } = Spieleabend;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ord = (n) => `${n}.`, opt = (k, d) => { const v = store.get(K[k]); return v == null ? d : v; };
  const set = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } }, put = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } }, show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };

  // what one hears: sound.js plays recordings; here only which one belongs to what
  const HEAR = window.KartSound({ on: () => SND.isOn(), vol: () => SND.loud(), music: () => opt("music", true) !== false }), music = HEAR.music;
  const plain = (n, q) => () => HEAR.play(n, q), near = (n, q) => (v = 1) => HEAR.play(n, { ...q, v: v * ((q && q.v) || 1) });
  const SND = Spieleabend.sound({ key: K.sound, effects: () => ({
    beep: (n = 3) => HEAR.play(["", "beep3", "beep2", "beep"][n], { own: true }), go: plain("go", { own: true }), rev: (r = 1) => HEAR.play("rev", { rate: r }), hop: plain("hop", { v: 0.6 }), spark: (n) => HEAR.play("spark" + n, { v: 0.8 }), turbo: (n, v = 1) => HEAR.play("turbo" + n, { v }), boost: near("boost"), spring: near("spring"), ring: plain("ring"),
    quake: () => {}, coin: plain("coin", { v: 0.7 }), box: near("box", { v: 0.9 }), tick: plain("tick", { v: 0.6 }), got: plain("got"), throw: near("throw"), hit: near("hit"), wall: near("wall"), bump: near("bump"), jump: plain("jump"), trick: plain("trick"), land: near("land"), glide: plain("glide"), fall: plain("fall"), back: plain("back"),
    block: near("block"), star: near("star"), bubble: near("bubble"), rocket: near("rocket"), zap: plain("zap"), strike: near("strike"), splash: near("splash"), splat: plain("splat"), warn: plain("warn", { v: 0.8, own: true }), cannon: near("cannon", { own: true }), horn: near("klaxon"), ghost: near("ghost"), sticky: near("sticky"), lap: plain("lap", { own: true }), stall: plain("stall"),
    pop: plain("pop", { v: 0.8 }), low: plain("low", { v: 0.8 }), chime: plain("chime", { v: 0.6, own: true }), turn: plain("chime", { v: 0.7, own: true }), bad: plain("bad"), win: () => {}
  }) });
  const { sfx, buzz, wake } = SND, ring = () => sfx(document.hidden ? "turn" : "chime"); // in the background the chime all games have, it also blinks

  // ---------- colours and names ----------
  const PALETTE = ["#ff4d42", "#2f9dff", "#ffc928", "#4fd65c", "#b968ff", "#ff8f1f", "#2fd9c8", "#ff6fbd"];
  function colorOf(i) {
    const m = mode === "online" && R ? R.members[member(i)] : null, me = mode === "local" && i === 0 ? Spieleabend.profile.get().col : "", c = (m && m.color) || me || "";
    const taken = new Set(V.players.map((_, j) => (mode === "online" && R && R.members[member(j)] && R.members[member(j)].color) || (mode === "local" && j === 0 ? me : "")).filter(Boolean)), mine = c && (!m || R.members.findIndex((x) => x.color === c) === member(i)), free = PALETTE.filter((x) => !taken.has(x));
    return Spieleabend.cbColor(mine ? c : free[i % free.length] || PALETTE[i % 8]);
  }
  const know = (v) => { if (v && v.plan) Bd.use(v.tracks[0], v.plan); }; // a built track: its numbers came with the state
  const songOf = (id) => (Tr.DEFS[id] && Tr.DEFS[id].like) || id;         // music and surroundings belong to the land it lies in
  const nameOf = (i) => (i !== V.me ? V.players[i].name : V.raw.crews ? `Du & ${V.seat === "g" ? V.players[i].nd : V.players[i].ng}` : "Du"), wins = (l) => (V.raw.crews ? "gewinnen" : "gewinnt") + l;

  // ---------- the clock of the race ----------
  // Alone: the engine's own time, it stands still while the menu or an explaining card is open. Online: the server's, taken from the message that
  // needed the shortest way.
  let race = null, raceKey = "", world = null, studio = null, icons = null, pausedAt = 0, dateOff = 0, base = 0, baseTo = 0, baseKey = "";
  const nowD = (now) => { const o = Date.now() - performance.now(); if (Math.abs(o - dateOff) > 4) dateOff = o; return now + dateOff; };
  const clock = (now) => (mode === "local" && L ? ((pausedAt || nowD(now)) - L.t0) / 1000 : (now + base) / 1000);
  function heardClock(ms) { const b = ms - performance.now(), k = V ? `${V.rid}:${V.ri}` : ""; if (k !== baseKey || Math.abs(b - baseTo) > 600) { baseKey = k; base = baseTo = b; } else baseTo = Math.max(baseTo - 0.05, b); }

  // a new race is on: build the track and put everybody on the grid
  function openRace() {
    const key = `${mode}:${V.rid}:${V.ri}`; if (key === raceKey || !world) return;
    know(V); raceKey = key; shownPart = null; if (mode === "local" && !pausedAt) pausedAt = Date.now(); follow = -1; lastItem = ""; finT = 0; shownLap = 0; count = 9; watchI = -1; closing = 0; sent = 0; { const id = songOf(V.track), key1 = key, left = () => (raceKey === key1 ? -3 - clock(performance.now()) : -99); HEAR.land(id); if (left() > 0) music.intro(id, left); else music.race(id); }
    if (mode === "local") { L.solo = true; race = G.live(L); }
    else { race = Rc.create(V.players.map((p, i) => ({ kart: p.kart, lv: p.lv, bot: V.raw.crews ? !p.hd : p.bot, own: i === V.me && V.seat === "d" && !(V.raw.crews ? !p.hd : p.bot || p.out) })), { duo: !!V.raw.crews, track: V.track, cls: V.cls, laps: V.laps, items: V.items, auth: false, seed: V.seed, grid: V.grid }); race.t = V.clock / 1000; race.ask = (k, i) => wsSend({ t: "x", k, i }); }
    race.me = V.me; race.trace = true; race.floor = world.floor; aimSum = shots = 0; for (const k of ["go", "m", "turbo", "item", "used", "aim", "shot", "swat", "parry", "heart"]) delete $("#game").dataset[k];
    world.load(race, V.players.map((p, i) => ({ kart: p.kart, av: p.fig, av2: p.fig2, color: colorOf(i) }))); world.aimer(back() ? V.me : -1); aimAt = 0; world.sounds({ knock: tipped, bang: (d) => { if (V.stage === "race") HEAR.play("blast", { v: clamp(0.4 - d / 200, 0.08, 0.3), rate: 1.25 }); } }); world.reset(); layout(); mapFor(race.T); tagEls.forEach((t) => t.remove()); tagEls.length = 0;
  }

  // changed places in the middle of a race: whoever has the wheel now drives here from where the kart is
  function reseat() {
    if (!race || !race.duo || V.stage !== "race") return; world.aimer(back() ? V.me : -1);
    race.karts.forEach((k, i) => { const p = V.players[i]; if (mode === "local") return; k.bot = !p.hd; const own = i === V.me && V.seat === "d" && p.hd && !I().out; if (own && !k.own) { const v = k.v, g = k.prog; race.put(k, k.r, k.s, k.d, 0); k.v = v; k.prog = g; k.es = k.ed = k.eh = k.ea = 0; } k.own = own; });
  }

  // ---------- online: what the server tells ----------
  let sent = 0, usedAt = 0;
  function hear(m) {
    if (!race || !V || V.stage !== "race" || mode !== "online" || m.k.length !== race.n) return;
    heardClock(m.c * 1000); const age = clamp(race.t - m.c, 0, 0.4), full = m.t === "full", me = V.me;
    if (full) { race.told = true; race.lay(m.d); m.b.forEach((t, i) => { race.boxT[i] = t ? race.t + t : -1; }); m.f.forEach((t, i) => { if (t) { race.karts[i].fin = t; race.karts[i].done = true; } }); if (m.e) race.closeAt = race.t + m.e; if (m.a) race.actT = m.a; }
    m.k.forEach((a, i) => {
      const k = race.karts[i], item = a[10] ? Rc.CODE[a[10] - 1] : "";
      if (i === me && k.own) { // my own kart: only what the server decides about
        if (full && a[9] > 1 && k.prog < 1) { race.put(k, a[0], a[1], a[2], 0); k.v = a[5]; k.prog = a[9]; k.coins = a[8]; k.lap = Math.floor(a[9] / race.len) + 1; }
        if (performance.now() - usedAt > 600 && k.roll <= 0 && k.item !== item) { k.item = item; k.cnt = a[11]; } else if (performance.now() - usedAt > 600) k.cnt = a[11];
        if (race.duo) race.readGun(k, a.slice(12), false); return;
      }
      const mine = i === me && back(); race.read(k, a, age, true); if (race.duo) race.readGun(k, a.slice(12), mine); if (!mine || performance.now() - usedAt > 450) { if (k.item !== item && race.duo && k.roll <= 0) k.roll = 0; k.item = item; k.cnt = a[11]; }
    });
    race.fly(m.z || [], age);
    for (const e of m.n || []) race.hear(e);
  }

  // ---------- controls ----------
  const keys = new Set(), inp = { st: 0, gas: false, brake: false, dr: false, up: 0, go: false }, tc = { st: 0, up: 0, dr: false, brake: false }, pad = { on: false, was: [] };
  let backView = false, climb = false; // climb: in the air the gas key means up, but only when it was pressed anew (it is still held from driving)
  const KEY = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "g", KeyW: "g", ArrowDown: "b", KeyS: "b", Space: "d", ShiftLeft: "d", ShiftRight: "d", KeyC: "v" };
  const canDrive = () => race && V && V.stage === "race" && V.me >= 0 && !I().out && !blocked();
  const blocked = () => ["#menu", "#settings", "#chat", "#reactBar", "#pause", "#roundEnd"].some((s) => { const e = $(s); return e && !e.hidden; });
  // the back seat: aim with the mouse, a finger or the right stick, lean, swat
  let aimSum = 0, shots = 0, aimWas = 0, aimAt = 0, leanTo = 0, gunSent = 0, gunWas = "";
  const gunner = () => canDrive() && back() && race.t >= 0 && !race.karts[V.me].done && !race.karts[V.me].fin;
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function shoot() { if (!gunner()) return; const k = race.karts[V.me]; if (k.roll > 0) return; k.aim = aimAt; if (race.use(k, undefined, aimAt)) { done("shot", ++shots); usedAt = performance.now(); if (mode === "online") wsSend({ t: "x", k: "use", a: +aimAt.toFixed(2), l: +leanTo.toFixed(1) }); } }
  function swat() { if (!gunner()) return; done("swat"); const k = race.karts[V.me]; if (mode === "local") race.swat(k); else { wsSend({ t: "x", k: "swat", a: +aimAt.toFixed(2) }); if (!(k.pc > race.t)) { k.pc = race.t + 2.2; k.parry = 0.5; sfx("throw"); } } knock(16); }
  function other() { if (!gunner()) return; const k = race.karts[V.me]; if (race.turn(k)) { usedAt = performance.now(); sfx("tick"); if (mode === "online") wsSend({ t: "x", k: "turn" }); } }
  function swapSeats() { if (V && V.raw.crews && V.me >= 0 && !I().out && (V.stage === "race" || V.stage === "garage")) doAct({ t: "swap" }); }
  function aiming(now, dt) { // every picture
    if (!gunner()) return; const k = race.karts[V.me], f = mirror ? -1 : 1; if (pad.on && pad.ax !== undefined && Math.hypot(pad.ax, pad.ay) > 0.45) aimAt = f * Math.atan2(pad.ax, -pad.ay);
    const want = clamp((keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0) + (pad.on ? pad.st || 0 : 0), -1, 1) * f; leanTo += clamp((want || (touch ? k.drift * 0.7 : 0)) - leanTo, -6 * dt, 6 * dt); k.aim = aimAt; k.lean = leanTo; aimSum += Math.abs(wrapA(aimAt - aimWas)); aimWas = aimAt; done("aim", Math.floor(aimSum));
    if (mode === "online" && now - gunSent > 80) { const s = `${aimAt.toFixed(2)}:${leanTo.toFixed(1)}`; if (s !== gunWas) { gunWas = s; gunSent = now; wsSend({ t: "x", k: "gun", a: +aimAt.toFixed(2), l: +leanTo.toFixed(1) }); } }
  }
  $("#arena").addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || !gunner()) return; const r = $("#arena").getBoundingClientRect(); aimAt = wrapA((mirror ? -1 : 1) * clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * 3.14); });
  $("#arena").addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || !gunner() || e.target.closest("button")) return; e.preventDefault(); if (e.button === 2) swat(); else if (e.button === 0) shoot(); });
  $("#arena").addEventListener("contextmenu", (e) => { if (back()) e.preventDefault(); });
  $("#arena").addEventListener("wheel", () => { if (gunner() && performance.now() - usedAt > 250) other(); }, { passive: true });
  function useItem(behind) {
    if (back()) return shoot(); if (V && V.raw.crews) return;
    if (!canDrive() || race.t < 0) return; const k = race.karts[V.me]; if (!k.own || k.done) return;
    if (k.roll > 0) { k.roll = Math.min(k.roll, 0.12); return; } // a tap stops the drum
    if (race.use(k, behind)) { usedAt = performance.now(); if (mode === "online") wsSend({ t: "x", k: "use", ...(behind === undefined ? {} : { b: behind }) }); }
  }
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey || $("#game").hidden || !V) return;
    if (e.key === "Escape") { const o = ["#menu", "#reactBar"].find((s) => !$(s).hidden); if (o) $(o).hidden = true; else if (V.stage === "race") $("#menuBtn").click(); return; }
    if (V.stage !== "race" || blocked()) return; if (e.code === "KeyT" && !e.repeat) { swapSeats(); return; } const k = KEY[e.code]; if (back() && !e.repeat && (k === "d" || e.code === "KeyQ" || e.code === "KeyR")) { e.preventDefault(); if (k === "d") swat(); else other(); return; }
    if (k) { e.preventDefault(); if (k === "g" && !e.repeat) climb = true; keys.add(k); if (k === "v") backView = true; if (document.activeElement && document.activeElement !== document.body && document.activeElement.tagName === "BUTTON") document.activeElement.blur(); }
    else if (!e.repeat && (e.code === "KeyE" || e.code === "Enter" || e.code === "ControlLeft" || e.code === "KeyX")) { e.preventDefault(); useItem(keys.has("b") ? true : undefined); }
    else if (!e.repeat && (e.code === "KeyQ" || e.code === "KeyR")) { e.preventDefault(); const it = race && V.me >= 0 ? race.karts[V.me].item : ""; useItem(it === "banane" ? false : true); }
  });
  document.addEventListener("keyup", (e) => { const k = KEY[e.code]; if (k) { keys.delete(k); if (k === "v") backView = false; } });
  addEventListener("blur", () => { keys.clear(); backView = false; });

  // fingers: left half steers (the thumb may land anywhere), on the right drift, item and brake
  const steer = $("#steer"), knob = $("#knob"); let sid = null, sx = 0, sy = 0, aim0 = 0;
  steer.addEventListener("pointerdown", (e) => { if (sid !== null) return; sid = e.pointerId; try { steer.setPointerCapture(sid); } catch (x) {} const r = steer.getBoundingClientRect(); sx = e.clientX; sy = e.clientY; if (back()) aim0 = aimAt; knob.style.left = `${e.clientX - r.left}px`; knob.style.top = `${e.clientY - r.top}px`; knob.classList.add("on"); e.preventDefault(); });
  steer.addEventListener("pointermove", (e) => { if (e.pointerId !== sid) return; if (back()) { aimAt = wrapA(aim0 + (mirror ? -1 : 1) * (e.clientX - sx) * 0.0105); knob.firstElementChild.style.transform = `translate(${clamp((e.clientX - sx) / 4, -34, 34)}px,0)`; return; } const w = 52, dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > w * 1.25) sx = e.clientX - Math.sign(dx) * w * 1.25; const v = clamp((e.clientX - sx) / w, -1, 1); tc.st = Math.sign(v) * Math.pow(Math.abs(v), 1.25); tc.up = Math.abs(dy) < 9 ? 0 : clamp(-dy / 46, -1, 1); knob.firstElementChild.style.transform = `translate(${v * 34}px,${clamp(dy / 60, -1, 1) * 18}px)`; });
  const lift = (e) => { if (e.pointerId !== sid) return; sid = null; tc.st = 0; tc.up = 0; knob.classList.remove("on"); knob.firstElementChild.style.transform = ""; };
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) steer.addEventListener(t, lift);
  const hold = (el, on, off) => { let id = null; el.addEventListener("pointerdown", (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch (x) {} el.classList.add("down"); on(e); e.preventDefault(); }); const up = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove("down"); off(e); }; for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, up); };
  $("#swapBtn").addEventListener("click", swapSeats);
  hold($("#driftBtn"), () => { if (back()) { swat(); return; } tc.dr = true; buzz(12); }, () => { tc.dr = false; });
  hold($("#brakeBtn"), () => { tc.brake = true; }, () => { tc.brake = false; });
  { let y0 = 0; hold($("#slot"), (e) => { y0 = e.clientY; }, (e) => { if (e.type === "pointercancel") return; if (back() && e.clientY - y0 > 28) { other(); return; } const d = e.clientY - y0; useItem(d < -28 ? false : d > 28 ? true : undefined); }); } // swipe up: forwards, down: backwards
  for (const el of [steer, $("#slot"), $("#driftBtn"), $("#brakeBtn")]) el.addEventListener("contextmenu", (e) => e.preventDefault());

  function gamepad() {
    const l = navigator.getGamepads ? navigator.getGamepads() : [], p = [...l].find((x) => x && x.connected && x.buttons.length > 7); pad.on = !!p; if (!p) return;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed), x = Math.abs(p.axes[0]) > 0.14 ? p.axes[0] : 0; pad.ax = p.axes[2]; pad.ay = p.axes[3]; pad.st = clamp((b(15) ? 1 : 0) - (b(14) ? 1 : 0) + Math.sign(x) * Math.pow(Math.abs(x), 1.3), -1, 1); pad.up = b(12) ? 1 : b(13) ? -1 : Math.abs(p.axes[1]) > 0.25 ? -p.axes[1] : 0; pad.dev = p;
    pad.gas = b(0) || b(7) && false; pad.brake = b(1); pad.dr = b(5) || b(7); pad.back = b(2) || b(3);
    const edge = (i) => b(i) && !pad.was[i]; if (back() && gunner()) { if (edge(7) || edge(0)) shoot(); if (edge(6) || edge(4)) swat(); if (edge(3)) other(); } else if (edge(4) || edge(6)) useItem(p.axes[1] > 0.5 ? true : p.axes[1] < -0.5 ? false : undefined); if (edge(8)) swapSeats(); if (edge(9)) { if ($("#menu").hidden) $("#menuBtn").click(); else $("#menu").hidden = true; }
    if (edge(0)) for (const id of ["#goBtn", "#paBtn"]) { const e = $(id); if (e.offsetParent && !e.disabled) { e.click(); break; } }
    pad.was = p.buttons.map((q) => q.pressed);
  }
  function gather(k) {
    const auto = opt("gas", touch), g = keys.has("g") || pad.on && pad.gas, b = keys.has("b") || tc.brake || pad.on && pad.brake;
    let st = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0) + tc.st + (pad.on ? pad.st : 0); if (mirror) st = -st;
    inp.brake = b; inp.gas = (g || auto) && !b; inp.dr = keys.has("d") || tc.dr || pad.on && pad.dr; inp.go = auto ? g || inp.dr : g;
    inp.up = k.glide ? clamp((climb && keys.has("g") ? 1 : 0) - (keys.has("b") ? 1 : 0) + tc.up + (pad.on ? pad.up || 0 : 0), -1, 1) : 0; if (k.glide) inp.brake = false;
    // steering aid: it leans against the edge before the kart gets there
    if (opt("aid", touch) && !k.air && !k.done && race.t > 0) { const T1 = race.T.ribs[k.r], v = Math.max(0, k.v), t = 0.55, d1 = k.d + (k.al - T1.k[(k.seg + 8) % T1.n] * v * 0.35) * v * t, lim = T1.hw[k.seg] - 0.6; if (Math.abs(d1) > lim && Math.abs(k.al) < 1.2) st -= Math.sign(d1) * Math.min(k.drift ? 0.5 : 0.85, (Math.abs(d1) - lim) * 0.2); }
    inp.st = clamp(st, -1, 1); return inp;
  }

  // ---------- what one feels: knocks for what happens, a hum for what lasts (phones; gamepads that can shake too) ----------
  let knockT = 0, humT = 0, humA = 0;
  const shakePad = (ms, a) => { const d = pad.on && pad.dev && pad.dev.vibrationActuator, h = Spieleabend.pref("haptic", null); if (d && d.playEffect && h !== false) d.playEffect("dual-rumble", { duration: ms, strongMagnitude: clamp(a, 0, 1), weakMagnitude: clamp(a * 0.7, 0, 1) }).catch(() => {}); };
  // something at the edge of the road was run over: by whom, how far from the camera
  let tipT = 0; function tipped(i, d) { const t = performance.now(); if (d > 50 || t - tipT < 45) return; tipT = t; HEAR.play("knock", { v: (i === camKart() ? 0.55 : 0.3) * (1 - d / 60), rate: 1.1 + Math.random() * 0.5 }); if (i === V.me) knock(12); }
  function knock(p) { const l = [].concat(p), ms = l.reduce((a, b) => a + b, 0); knockT = performance.now() + ms + 25; buzz(p); shakePad(Math.max(60, ms), 0.35 + ms / 260); }
  // how strongly the kart trembles right now, 0..1
  function tremble(k) {
    if (k.fin || k.resc > 0 || race.t < 0) return 0; const R1 = race.T.ribs[k.r], s = R1.surf[k.seg]; let a = 0;
    if (!k.air) { a = k.rough ? 0.62 : s === 3 ? 0.3 : s === 2 ? 0.4 : 0; if (k.drift) a = Math.max(a, 0.16 + 0.13 * k.stage); if (k.belt && race.t - k.belt < 0.1) a = Math.max(a, 0.3); if (Math.abs(k.v) < 3) a = 0; }
    if (k.auto > 0) a = 0.85; else if (k.bt > 0) a = Math.max(a, 0.5); if (k.glide) a = Math.max(a, 0.05 + Math.max(0, -k.nose) * 0.35); if (R1.loop[k.seg]) a = Math.max(a, 0.28);
    for (const z of race.T.winds) { const d = Rc.wrap(k.s - z.s, race.len); if (d > 0 && d < z.len) a = Math.max(a, Math.abs(race.windAt(z, race.t)) * 0.45); }
    return Math.max(a, danger.near * 0.9);
  }
  function hum(now, k) { if (now - humT < 120) return; humT = now; const a = k ? tremble(k) : 0; if (now < knockT) return; if (a > 0.04) { const on = Math.round(4 + a * 20), off = Math.round(34 - a * 22), l = []; for (let t = 0; t < 135; t += on + off) l.push(on, off); buzz(l); shakePad(140, a * 0.5); } else if (humA > 0.04) buzz(0); humA = a; }

  // ---------- an avalanche behind me: which side is safe? ----------
  const danger = { near: 0, side: 0, T: [] };
  function lookBack(k, now) { let near = 0, side = 0; const flip = mirror ? -1 : 1; if (k && !k.fin && race.t > 0) for (const z of race.T.hazards) if (z.k === "slide") { const h = race.hazardAt(z, race.t, danger.T), d = Rc.wrap(k.s - h[0], race.len); if (h[3] && d > -12 && d < 95) { near = clamp(1.05 - Math.max(0, d) / 95, 0.12, 1); side = -h[5] * flip; } } danger.near = near; danger.side = side; show(el.alarm, near > 0); if (near) { const l = side < 0; if (el.alarm._s !== side) { el.alarm._s = side; el.alarm.classList.toggle("left", l); el.alarm.querySelector("span").textContent = l ? "Nach links!" : "Nach rechts!"; } if (now - (danger.t || 0) > 420) { danger.t = now; if (near > 0.6) world.shake(near * 0.35); } } }

  // ---------- what happens in the race: sound, sparks, words ----------
  let mirror = false; // the mirror class: the race is the same, but the picture, the map, the steering and the ears are turned round
  let shake = 0, lastItem = "", finT = 0, shownLap = 0, count = 9, follow = -1, watchI = -1, closing = 0; void shake;
  const loud = (i) => { const c = camKart(); if (!race || c < 0 || i < 0) return 0.5; if (i === c) return 1; const a = race.karts[i], b = race.karts[c], d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); return d > 55 ? 0 : 0.6 * (1 - d / 55); };
  const at = (i, kind, col) => { const k = race.karts[i]; if (loud(i) > 0) world.burst(k.x, k.y, k.z, kind, col); };
  const done = (k, v = 1) => { const d = $("#game").dataset; if (d[k] !== String(v)) d[k] = v; }; // what has happened, for the tutorial
  const NOKART = new Set(["go", "box", "strike", "gone", "drop", "shot", "close", "act", "boom", "blast"]); // events whose first value is not a kart
  function onRace(e) {
    const [t, a, b, c, d1] = e, me = a === V.me, cam = a === camKart(), v = Number.isInteger(a) && a >= 0 && a < race.n && !NOKART.has(t) ? loud(a) : 0; HEAR.side = v && !cam ? HEAR.pan(race.karts[camKart()], race.karts[a].x, race.karts[a].y, race.karts[a].z) : 0;
    if (t === "go") { done("go"); sfx("go"); knock(110); music.race(songOf(V.track)); if (race.laps < 3) music.soon(songOf(V.track)); }
    else if (t === "hop") { if (me) sfx("hop"); }
    else if (t === "spark") { if (cam) { sfx("spark", b); knock([10 + b * 7]); } }
    else if (t === "turbo") { if (me) { done("turbo"); knock([26 + b * 16]); } if (v) sfx("turbo", b, v); }
    else if (t === "boost") { if (v && b !== "wind") sfx("boost", v); if (me && b === "start") say("Raketenstart!", "", 1100); else if (me && b === "wind") sfx("turbo", 1, 0.7); if (me) knock(b === "start" ? 90 : 34); }
    else if (t === "stall") { if (me) { say("Abgewürgt!", "Zu früh Gas gegeben", 1200); sfx("stall"); } at(a, "puff", "#777777"); }
    else if (t === "coin") { if (me) sfx("coin"); if (v) { const q = race.T.coins[b]; world.burst(q.x, q.y, q.z, "coin"); } }
    else if (t === "box") { const q = race.T.boxes[a], w = loud(b), e = race.T.sway(q, race.t); if (w) { world.burst(q.x + q.rx * e, q.y, q.z + q.rz * e, "box"); sfx("box", w); } }
    else if (t === "use") { if (v) { if (b === "disco") sfx("star", v); else if (b === "blase") sfx("bubble", v); else if (b === "rakete") sfx("rocket", v); else if (b === "hupe") { sfx("horn", v); const k = race.karts[a]; world.wave(k.x, k.y, k.z); if (me) { world.shake(0.4); knock([70, 20, 40]); } } else if (b === "geist") { sfx("ghost", v); at(a, "puff", "#dfe6ff"); } else if (!/^chili/.test(b)) sfx("throw", v); } if (me) { buzz(15); done("used"); } }
    else if (t === "hit") { if (v) { sfx("hit", v); at(a, b === "zap" ? "boom" : "hit"); } if (me) { world.shake(0.9); knock([90, 40, 60, 40, 40]); if (c >= 0 && c !== a) toast(`${V.players[c].name} ${V.raw.crews ? "haben euch" : "hat dich"} erwischt!`); } else if (c === V.me && a !== V.me) { toast(`Treffer: ${V.players[a].name}!`); sfx("got"); } }
    else if (t === "block") { if (v) { sfx("block", v); at(a, "puff", "#bfeeff"); } }
    else if (t === "bounce") { if (v) { sfx("bump", v); at(a, "wall"); } if (me) world.shake(0.5); }
    else if (t === "shrink") at(a, "puff", "#b48bff");
    else if (t === "wall") { if (v) { sfx("wall", v * Math.min(1, b / 14)); const k = race.karts[a]; world.burst(k.x, k.y, k.z, "wall"); } if (me) { world.shake(Math.min(0.7, b / 22)); knock(b > 7 ? 55 : 18); } }
    else if (t === "bump") { const w = Math.max(loud(a), loud(b)); if (w) sfx("bump", w); if (me || b === V.me) knock(22); }
    else if (t === "jump") { if (me) sfx("jump"); }
    else if (t === "trick") { if (me) sfx("trick"); if (v) at(a, "coin"); }
    else if (t === "land") { if (v) { sfx("land", v * Math.min(1, b / 9)); at(a, "land", c); } if (me) { world.shake(Math.min(0.5, b / 26)); if (b > 2) knock(Math.round(Math.min(70, 12 + b * 5))); } }
    else if (t === "cannon") { if (v) { sfx("cannon", v); world.cannon(); } if (me) { world.shake(1); knock([120, 30, 90, 30, 60]); } }
    else if (t === "steal") { if (me) toast(`Stibitzt: ${Rc.ITEMS[c][0]} von ${V.players[b].name}!`); else if (b === V.me) { toast(`${V.players[a].name} klaut dein Item!`); sfx("bad"); } }
    else if (t === "sticky") { if (v) sfx("sticky", v); if (me) knock([50, 30, 30]); }
    else if (t === "glide") { if (me && V.seat === "d") { sfx("glide"); climb = false; knock(18); const n = opt("glided", 0); if (n < 3) { store.set(K.glided, n + 1); say("Gleiten", touch ? "Daumen hoch: steigen. Runter: Sturzflug" : pad.on ? "Stick hoch: steigen. Runter: Sturzflug" : "↑ steigen, ↓ Sturzflug", 2400); } } }
    else if (t === "spring") { if (v) { sfx("spring", v); const k = race.karts[a]; world.spring(k.x, k.z); at(a, "land", 1); } if (me) knock([28, 30, 12]); }
    else if (t === "ring") { if (cam) { world.ring(b); sfx("ring"); const q = race.T.rings[b], e = race.T.sway(q, race.t); world.burst(q.x + q.rx * e, q.y + race.T.bob(q, race.t), q.z + q.rz * e, "box"); } if (me) knock([14, 24, 14]); }
    else if (t === "fall") { if (me) { sfx("fall"); knock([60, 50, 30]); } }
    else if (t === "splash") { const k = race.karts[a], wet = world.wet(k.x, k.z); if (v) sfx(wet ? "splash" : "land", v); world.burst(k.x, k.y, k.z, wet ? "splash" : "land", 1); }
    else if (t === "back") { if (me) sfx("back"); at(a, "puff"); }
    else if (t === "lap") { if (me) { if (b === race.laps) { say("Letzte Runde!", "", 1700); if (!calm()) world.party(4); music.last(songOf(V.track)); } else { say(`Runde ${b}`, "", 1200); sfx("lap"); if (b === race.laps - 1) music.soon(songOf(V.track)); } } }
    else if (t === "goal" || (t === "fin" && me)) { if (!finT && (t === "fin" || a === V.me)) { finT = performance.now(); const p = race.karts[V.me].place; say(race.n > 1 ? `${ord(p)} Platz!` : "Ziel!", G.timeText(race.karts[V.me].fin || race.t), 3400, p <= 3); music.finish(p, race.n); knock([60, 60, 60, 60, 160]); if (!calm()) world.party(p <= 3 ? 12 : 5); if (p === 1 && race.n > 1 && !calm()) confetti(); world.reset(); } }
    else if (t === "zap") { sfx("zap"); if (a !== V.me && V.me >= 0) toast(`${V.players[a].name} ${V.raw.crews ? "schrumpfen" : "schrumpft"} alle!`); }
    else if (t === "pie") { if (b.includes(V.me)) splat(a); else if (loud(a)) sfx("throw", loud(a)); }
    else if (t === "strike") { world.bolt(a, b, c); const k = race.karts[camKart()]; if (k) { HEAR.side = HEAR.pan(k, a, b, c); sfx("strike", clamp(1.25 - Math.hypot(a - k.x, b - k.y, c - k.z) / 170, 0.25, 1)); } }
    else if (t === "gone") { if (b === "hit" && c !== undefined) world.burst(c, e[4], e[5], "puff", e[6] === "flummi" ? "#ff7fc4" : "#ffe14a"); }
    else if (t === "close") closing = race.t + a;
    else if (t === "swing") { if (v) sfx("throw", v); }
    else if (t === "parry") { if (v) { sfx("block", v); const k = race.karts[a]; world.wave(k.x, k.y, k.z, "#7fe0ff"); at(a, "puff", "#bfeeff"); } if (me) { done("parry"); say("Abgewehrt!", "", 900, false, true); knock([20, 20, 40]); } }
    else if (t === "blast") { const k = race.karts[camKart()], w = clamp(1.2 - Math.hypot(a - k.x, b - k.y, c - k.z) / 120, 0, 1); world.burst(a, b, c, e[5] ? "land" : "boom", 1); world.wave(a, b, c, e[5] ? "#ffffff" : "#ffb03a"); if (w) HEAR.play(e[5] ? "stampf" : "blast", { v: w }); }
    else if (t === "fx") {
      if (b === "beat") { if (me) { say(V.seat === "d" ? "Jetzt hüpfen!" : "Doppelherz!", V.seat === "d" ? (touch ? "Drift drücken" : "Leertaste") : `${V.players[a].nd} muss hüpfen`, 1300); sfx("got"); } }
      else if (b === "beat0") { if (me) sfx("bad"); } else if (b === "heart") { if (v) sfx("star", v); if (me) done("heart"); if (me) say("Doppelherz!", "", 900, false, true); }
      else if (b === "chill") { if (v) { sfx("bump", v); at(a, "puff", "#ffffff"); } if (me) { world.shake(0.4); knock(30); } } else if (b === "net") { if (v) sfx("sticky", v); if (me) { say("Im Netz!", "", 900, false, true); knock([40, 30, 40]); } }
      else if (b === "drag") { if (v) sfx("turn", v); if (me) toast(`${V.players[c].name} hängen an euch!`); } else if (b === "pull") { if (v) sfx("boost", v); if (me) knock(60); } else if (b === "slip") { if (me) knock(14); } else if (b === "coin") { if (me) sfx("coin"); }
      if (me && V.seat === "g" && c >= 0 && c !== a) void 0; else if (c === V.me && a !== V.me && /chill|net|drag/.test(b)) sfx("got");
    }
    else if (t === "act") { const [big, small] = race.T.def.acts[a - 1]; say(big, small, 3200); sfx("warn"); setTimeout(() => sfx("warn"), 420); HEAR.play("thunder", { v: 0.8 }); knock([40, 60, 40, 60, 90]); }
    else if (t === "boom") { world.boom(a); HEAR.play("blast", { v: 0.9, rate: 0.7 }); world.shake(1.3); knock([160, 40, 120, 40, 200]); }
    void d1;
  }
  function splat(by) { const b = $("#splat"); sfx("splat"); toast(`Sahnetorte von ${V.players[by].name}!`); b.innerHTML = Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + (i * 37) % 84}%;top:${6 + (i * 53) % 74}%;--s:${(0.7 + (i * 29 % 10) / 10).toFixed(2)};--d:${(i % 4) * 0.05}s"></i>`).join(""); b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); clearTimeout(splat.t); splat.t = setTimeout(() => { b.classList.remove("on"); b.innerHTML = ""; }, 5200); }

  let sayT = 0;
  function say(big, small, ms, cheer, slim) { const el = $("#title"); clearTimeout(sayT); el.classList.remove("show", "cheer"); void el.offsetWidth; el.firstElementChild.textContent = big; el.lastElementChild.textContent = small || ""; el.classList.toggle("cheer", !!cheer); el.classList.toggle("slim", !!slim); el.classList.add("show"); sayT = setTimeout(() => el.classList.remove("show"), ms); }

  // ---------- one picture ----------
  let raf = 0, lastT = 0; const cv = $("#table");
  function camKart() { if (!race) return -1; if (watchI >= 0 && race.karts[watchI]) return watchI; if (V.me >= 0 && !I().out) return V.me; return race.order[0]; }
  function wakeUp() { if (!raf && !document.hidden && world && !$("#game").hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }
  // single player: does everything stand still?
  const still = () => document.hidden || !world || world.busy || !$("#menu").hidden || !$("#settings").hidden || !!(window.Tutorial && Tutorial.held());
  function hush() { if (mode !== "local" || !L) return false; if (still()) { if (!pausedAt) pausedAt = Date.now(); return true; } if (pausedAt) { G.shift(L, Date.now() - pausedAt); pausedAt = 0; } return false; }
  function frame(now) {
    raf = 0; if ($("#game").hidden || !V || !world) return;
    const covered = V.stage === "pause" || (V.stage === "race" && !$("#menu").hidden && mode === "local"), gap = covered ? 30 : touch ? 6.4 : 3.9;
    if (lastT && now - lastT < gap) { raf = requestAnimationFrame(frame); return; }
    const dt = lastT ? clamp((now - lastT) / 1000, 0.0005, 0.1) : 1 / 60; lastT = now; gamepad();
    $("#loading").hidden = !(world.busy && V.stage === "race"); const quiet = hush(), w = cv.clientWidth, h = cv.clientHeight;
    if (V.stage === "garage") { const p = V.players[Math.max(0, V.me)]; studio.garage({ kart: V.me >= 0 ? pick.kart : p.kart, av: p.fig, av2: p.fig2, color: colorOf(Math.max(0, V.me)) }, dt, w, h, w > h * 1.15 ? -0.27 : 0, w > h * 1.15 ? 0.02 : -0.2); HEAR.quiet(); }
    else if (V.stage === "end") { const l = V.last.order.filter((i) => !V.players[i].out).slice(0, 3).map((i) => ({ kart: V.players[i].kart, av: V.players[i].fig, av2: V.players[i].fig2, color: colorOf(i) })); studio.podium(l, quiet ? 0 : dt, w, h, w > h * 1.15 && !peek ? (h < 520 ? -0.31 : -0.23) : 0, w > h * 1.15 ? (peek ? 0.05 : 0.02) : peek ? 0 : -0.37); HEAR.quiet(); }
    else if (race) drive(now, dt, quiet);
    if (mode === "local" && !quiet) { const ev = G.tick(L); if (ev.length) { saveLocal(); receive(ev, G.view(L, 0)); render(); } }
    raf = requestAnimationFrame(frame);
  }
  function drive(now, dt, quiet) {
    if (base < baseTo) base = Math.min(baseTo, base + dt * 60); else if (base > baseTo + 0.5) base -= dt * 30;
    aiming(now, dt); const T1 = clock(now), me = V.me >= 0 ? race.karts[V.me] : null, running = V.stage === "race";
    if (!quiet) {
      if (running) {
        race.hand = Date.now(); if (T1 - race.t > 1.2) { if (mode === "online") race.t = T1 - DT; } // the page was asleep
        const input = me && me.own && !me.bot ? { [V.me]: canDrive() && V.seat === "d" ? gather(me) : { st: 0, gas: false } } : {}; let n = 0;
        while (race.t + DT <= T1 && n++ < 90) { race.step(input); if (race.out.length) { const l = race.out.splice(0); for (const e of l) try { onRace(e); } catch (x) { console.error(x); } HEAR.side = 0; } }
        if (mode === "online" && !race.told && now - (race.asked || 0) > 1500) { race.asked = now; wsSend({ t: "hi" }); } // where is everybody? Until that is known my kart says nothing (after a reload it would report from the start)
        if (mode === "online" && race.told && me && me.own && now - sent > 48 && race.t > -1) { sent = now; wsSend({ t: "k", a: race.pack(me), c: Math.round(race.t * 1000) / 1000 }); }
      } else { for (const k of race.karts) { k.own = true; k.done = true; } race.auth = false; race.step({}); race.out.length = 0; } // between two races they roll on
    }
    const f = running && !quiet ? clamp((T1 - race.t) / DT, 0, 1) : 1, c = camKart(), t = race.t;
    if (c >= 0) { const k = race.karts[c]; if (t < -3.4 && running && !calm()) world.tour(clamp((t + G.INTRO / 1000) / (G.INTRO / 1000 - 3.4), 0, 0.999)); else if (!running || (finT && now - finT > 900) || (k.fin && c !== V.me)) world.orbit(k, f, dt); else if (back() && c === V.me) world.gunner(k, f, dt, aimAt); else world.chase(k, f, dt, backView || (pad.on && pad.back)); }
    world.lamps(t >= 0 ? 9 : t > -1 ? 3 : t > -2 ? 2 : t > -3 ? 1 : 0); world.frame(quiet ? 0.0001 : dt, f);
    const k = c >= 0 ? race.karts[c] : null; HEAR.frame(race, k, { on: running && !quiet && !!k && t > -3.4 && !k.fin, track: songOf(V.track), gas: t < 0 ? inp.go : k && k.i === V.me && !k.bot ? inp.gas : k && k.v > 4, brake: !!k && k.i === V.me && inp.brake, danger: danger.near, dt });
    hud(now, t, k, running); hum(now, running && !quiet && k && k.i === V.me ? k : null);
  }

  // ---------- the display ----------
  const el = { place: $("#place"), lap: $("#lap"), coins: $("#coins"), time: $("#time"), slot: $("#slot"), slotI: $("#slot img"), slotN: $("#slot b"), warn: $("#warn"), big: $("#count"), wrong: $("#wrong"), alarm: $("#alarm"), map: $("#map") };
  let hudT = 0, drum = 0, drumI = 0;
  function hud(now, t, k, running) {
    const n = t < -3 || !running ? 4 : t < 0 ? Math.ceil(-t) : 0; // the lights: 3, 2, 1, go
    if (n !== count) { count = n; if (n > 0 && n < 4) { put(el.big, String(n)); el.big.className = "count on"; void el.big.offsetWidth; el.big.classList.add("pop"); sfx("beep", n); knock(24); } else if (n === 0 && t < 1) { put(el.big, "LOS!"); el.big.className = "count on go"; void el.big.offsetWidth; el.big.classList.add("pop"); setTimeout(() => { el.big.className = "count"; }, 900); } else el.big.className = "count"; }
    if (now - hudT > 60 && k) {
      hudT = now; const over = !!k.fin || k.done, lap = clamp(k.lap, 1, race.laps);
      document.body.classList.toggle("racing", running && t > -3.4); document.body.classList.toggle("finished", k.i === V.me && over); if (el.place._p !== k.place) { el.place._p = k.place; el.place.innerHTML = `${k.place}<small>/${race.n}</small>`; el.place.dataset.p = k.place; el.place.classList.remove("pop"); void el.place.offsetWidth; el.place.classList.add("pop"); }
      set(el.lap, `<small>Runde</small> ${lap}<small>/${race.laps}</small>`); put(el.coins, String(k.coins)); put(el.time, closing && !over && t < closing ? `Noch ${Math.ceil(closing - t)} s` : G.timeText(Math.max(0, k.fin || t))); el.time.classList.toggle("low", !!closing && !over);
      tellPart(k); if (k.i === V.me) done("m", Math.max(0, Math.floor(k.prog / 40)));
      show(el.wrong, k.wrong > 1.1 && !over && k.i === V.me); lookBack(k.i === V.me && !over ? k : null, now); ranking(); drawMap(); // something is coming for me
      const s = running && race.shots.find((x) => { if (x.to !== k.i && !(x.c === "flummi" && x.by !== k.i)) return false; const g = Rc.wrap(race.T.ms(k.r, k.s) - race.T.ms(x.r, x.s), race.len) * Math.sign(x.v); return g > 0 && g < (x.to === k.i ? 75 : 28) && (x.to === k.i || Math.abs(x.d - k.d) < 4); }); show(el.warn, !!s && !over); if (s && icons) { const u = icons.item[s.c]; if (el.warn._u !== u) { el.warn._u = u; el.warn.firstElementChild.src = u; } if (now - (hud.w || 0) > 330) { hud.w = now; sfx("warn"); } }
    }
    if (k) { // the drum with the items
      const id = k.roll > 0 && k.item ? "?" : k.item; if (id === "?" && now - drum > 75) { drum = now; drumI = (drumI + 1) % Rc.CODE.length; if (icons) el.slotI.src = icons.item[Rc.CODE[drumI]]; if (k.i === V.me) sfx("tick"); }
      if (id !== lastItem) { if (id && id !== "?" && k.i === V.me) done("item"); if (id && id !== "?" && icons) { el.slotI.src = icons.item[id]; el.slot.setAttribute("aria-label", `Item benutzen: ${Rc.ITEMS[id][0]}`); if (k.i === V.me && lastItem === "?") { sfx("got"); el.slot.classList.remove("got"); void el.slot.offsetWidth; el.slot.classList.add("got"); buzz(15); } } el.slot.classList.toggle("full", !!id); el.slot.classList.toggle("ready", !!id && id !== "?"); lastItem = id; }
      { const two = race.duo && k.item2; show($("#slot2"), !!two); if (two && icons && $("#slot2")._i !== k.item2) { $("#slot2")._i = k.item2; $("#slot2 img").src = icons.item[k.item2]; } } put(el.slotN, k.item && k.cnt > 1 && k.roll <= 0 ? `×${k.cnt}` : "");
    }
    tags();
  }
  function ranking() { const html = race.order.map((i, p) => { const q = V.players[i], k = race.karts[i], mb = member(i), off = mode === "online" && R && R.members[mb] && !R.members[mb].online; return `<button type="button" class="plate${i === V.me ? " me" : ""}${i === watchI ? " watch" : ""}${off || q.out ? " away" : ""}" data-seat="${seatAttr(i)}" data-k="${i}"><b class="no">${p + 1}</b><span class="pav" style="--c:${colorOf(i)}" aria-hidden="true">${q.fig}</span>${q.fig2 ? `<span class="pav two" style="--c:${colorOf(i)}" aria-hidden="true">${q.fig2}</span>` : ""}<span class="pname">${esc(nameOf(i))}</span>${k.fin ? '<i class="ok">✓</i>' : k.item && k.roll <= 0 && icons ? `<img src="${icons.item[k.item]}" alt="">` : ""}</button>`; }).join(""); set($("#plates"), html); }
  // the map: the track once, the karts on it every time
  let mapBase = null, mapFit = null;
  function mapFor(T) {
    const S = 220, R1 = T.ribs[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < R1.n; i++) { x0 = Math.min(x0, R1.x[i]); x1 = Math.max(x1, R1.x[i]); z0 = Math.min(z0, R1.z[i]); z1 = Math.max(z1, R1.z[i]); }
    const turn = z1 - z0 > (x1 - x0) * 1.15, w = turn ? z1 - z0 : x1 - x0, h = turn ? x1 - x0 : z1 - z0, f = (S - 34) / Math.max(w, h), W1 = Math.round(w * f + 34), H1 = Math.round(h * f + 34); mapFit = (x, z) => (turn ? [(z - z0) * f + 17, (x - x0) * f + 17] : [(x1 - x) * f + 17, (z1 - z) * f + 17]);
    mapBase = document.createElement("canvas"); mapBase.width = W1 * 2; mapBase.height = H1 * 2; const g = mapBase.getContext("2d"); g.scale(2, 2); g.lineCap = g.lineJoin = "round"; const line = (Q, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= (Q.closed ? Q.n : Q.n - 1); i += 3) { const p = mapFit(Q.x[i % Q.n], Q.z[i % Q.n]); g[i ? "lineTo" : "moveTo"](p[0], p[1]); } if (Q.closed) g.closePath(); g.stroke(); };
    for (const [c, a, b] of [["rgba(12,10,30,.75)", 10, 7], ["#ffffff", 5.5, 2.5]]) T.ribs.forEach((Q, r) => line(Q, c, r ? b : a)); const s = T.place(0, T.start, 0, 0, {}), p = mapFit(s.x, s.z); g.fillStyle = "#ff4d42"; g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill(); el.map.width = W1 * 2; el.map.height = H1 * 2; el.map.style.aspectRatio = `${W1}/${H1}`; return mapBase;
  }
  function drawMap() { const g = el.map.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.map.width, el.map.height); g.drawImage(mapBase, 0, 0); g.scale(2, 2); const c = camKart(); for (let p = race.order.length - 1; p >= 0; p--) { const i = race.order[p]; if (i === c) continue; dot(g, i, 5); } if (c >= 0) dot(g, c, 7.5); }
  function dot(g, i, r) { const k = race.karts[i], p = mapFit(k.x, k.z); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = colorOf(i); g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); }
  const tagEls = [];
  function tags() { const c = camKart(), me = race.karts[c]; race.karts.forEach((k, i) => { let e = tagEls[i]; if (!e) { e = tagEls[i] = document.createElement("span"); e.className = "tag"; e.textContent = V.players[i].name; $("#tags").append(e); } const d = me ? Math.hypot(k.x - me.x, k.y - me.y, k.z - me.z) : 99, q = i !== c && d < 42 && k.resc <= 0 ? world.project(k.x + k.ux * 2.7, k.y + k.uy * 2.7, k.z + k.uz * 2.7) : null, on = !!q && q[2] && V.stage === "race" && race.t > -3.4; if (e._on !== on) { e._on = on; e.hidden = !on; } if (on) e.style.transform = `translate(${(mirror ? cv.clientWidth - q[0] : q[0]).toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.25 - d / 60, 0.6, 1).toFixed(2)})`; }); }

  function layout() { const a = $("#arena"); if (world && a.clientWidth && a.clientHeight) world.size(a.clientWidth, a.clientHeight); }
  if (window.ResizeObserver) new ResizeObserver(layout).observe($("#arena")); else addEventListener("resize", layout);
  document.addEventListener("visibilitychange", () => { hush(); if (!document.hidden) wakeUp(); else HEAR.quiet(); });

  // ---------- events and state from the engine ----------
  function handleEvents(events) {
    for (const ev of events || []) {
      if (ev.t === "giveup") toast(ev.pi === V.pi ? "Du hast aufgegeben, der Computer fährt weiter." : `${who(ev.pi)} gibt auf.`);
      if (ev.t === "sit") sfx("low");
      if (ev.t === "ask" && ev.c === V.me) toast(ev.pi === V.pi ? `${who(ev.to)} muss auch tauschen wollen.` : `${who(ev.pi)} will tauschen. ${touch ? "Tipp auf „Tauschen“" : "Drück T"}.`);
      if (ev.t === "swap") { if (ev.c === V.me) { sfx("got"); say(V.seat === "g" ? "Du zielst!" : "Du fährst!", "", 1300, false, true); buzz(30); } reseat(); }
      if (ev.t === "ready" && ev.pi !== V.pi) sfx("low");
      if ((ev.t === "pick" || ev.t === "parts") && ev.pi !== V.pi) sfx("low");
      if (ev.t === "garage") { peek = false; ring(); }
      if (ev.t === "open") ring();
      if (ev.t === "race") sfx("pop");
      if (ev.t === "end") { if (studio) studio.reset(); music.result(); }
    }
  }
  function receive(events, view) {
    V = karts(view); if (mode === "online" && V.stage === "race") { if (`${V.rid}:${V.ri}` !== baseKey) heardClock(V.clock); }
    if (world && V.stage === "race") openRace();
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

  // three.js and the 3D parts are only fetched when a game starts (and quietly in advance while somebody looks at the start screen)
  let loading = null, failed = "";
  const script = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
  function need3D() { HEAR.load(); return loading = loading || script("three.min.js").then(() => Promise.all(["models.js", "dangers.js", "dangers2.js", "figures.js", "surface.js", "post.js", "scenery.js", "lands.js", "lands2.js", "lands3.js", "lands4.js", "life.js", "chaos.js", "world.js"].map(script))).catch((e) => { loading = null; throw e; }); }
  setTimeout(() => need3D().catch(() => {}), 1200);
  async function openWorld() {
    if (world || failed) return;
    try { await need3D(); } catch (e) { $("#loading").textContent = "Die 3D-Ansicht lädt nicht. Bitte die Seite neu laden."; setTimeout(() => { if (mode) openWorld(); }, 3000); return; }
    if (world) return;
    try { world = window.KartWorld(cv, { onQuality: (q) => store.set(K.gfx, { q, t: Date.now() }) }); studio = world.studio(); icons = studio.icons(); } catch (e) { console.error(e); world = null; failed = "Dieser Browser zeigt kein 3D (WebGL fehlt oder ist ausgeschaltet)."; $("#loading").textContent = failed; return; }
    { const g = store.get(K.gfx); if (g && Number.isInteger(g.q) && g.q > world.level && Date.now() - g.t < 3 * 864e5) world.quality(g.q); } // remembered for three days, then it tries the finer picture again
    $("#loading").hidden = true;
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); toast("Die 3D-Ansicht startet neu …"); setTimeout(() => location.reload(), 800); });
    layout(); raceKey = ""; if (V) { if (V.stage === "race") openRace(); render(); } wakeUp();
  }

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }
  function reset() { raceKey = ""; race = null; if (world) world.clear(); if (studio) studio.reset(); music.off(); HEAR.quiet(); HEAR.land(null); $("#pause").hidden = true; $("#title").classList.remove("show"); document.body.classList.remove("racing"); el.big.className = "count"; tagEls.forEach((t) => t.remove()); tagEls.length = 0; }

  function render() {
    if (mode === "local" && L) {
      if (!V || V.rid !== L.uid || V.phase !== L.phase || V.stage !== L.stage || V.ri !== L.ri) { V = karts(G.view(L, 0)); if (V.stage === "race") openRace(); }
      showScreen("game"); renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { if (V) reset(); V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { if (!V) receive([], R.view); showScreen("game"); renderGame(); }
    } else {
      if (V) reset(); V = null;
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  // ---------- the garage ----------
  const pick = { kart: "" };
  const BARS = { top: "Tempo", acc: "Antrieb", turn: "Lenkung", kg: "Gewicht", off: "Gelände" }, level5 = (k, v) => ({ top: (v - 0.96) / 0.018 + 0.9, acc: (v - 0.6) / 0.14, turn: (v - 0.88) / 0.045, kg: v * 2.6, off: ((v || 0.56) - 0.56) / 0.18 * 3 + 2 }[k]);
  function garage() {
    const on = V.stage === "garage", me = I(), crew = V.raw.crews, mk = V.me >= 0 ? V.players[V.me] : null; show($("#garage"), on); { const g = $("#game"), d = !!crew && V.me >= 0 && V.stage === "race"; g.classList.toggle("gun", d && V.seat === "g"); g.classList.toggle("duo", !!crew); show($("#swapBtn"), d && !me.out); put($("#driftBtn"), d && V.seat === "g" ? "Abwehr" : "Drift"); } if (!on) return;
    if (!pick.kart) { const k = store.get(K.kart); pick.kart = Object.prototype.hasOwnProperty.call(G.KARTS, String(k)) ? k : (mk || V.players[0]).kart; } if (crew && mk) pick.kart = mk.kart;
    if (!crew && me && !me.ready && mk.kart !== pick.kart && garage.sent !== pick.kart + V.rid) { garage.sent = pick.kart + V.rid; doAct({ t: "pick", kart: pick.kart }); return; }
    const dis = !me || me.ready ? " disabled" : "";
    set($("#karts"), Object.entries(G.KARTS).map(([id, k]) => `<button type="button" data-kart="${id}" aria-pressed="${id === pick.kart}"${dis}>${icons ? `<img src="${icons.kart[id]}" alt="">` : ""}<b>${k.name}</b></button>`).join(""));
    { const k = G.KARTS[pick.kart]; set($("#kartBars"), Object.entries(BARS).map(([q, n]) => `<i><em>${n}</em><u style="--v:${clamp(level5(q, k[q]), 0.6, 5) / 5}"></u></i>`).join("")); }
    const bau = V.course === "bau"; $("#garage").classList.toggle("build", bau); show($("#parts"), bau); show($("#gaTracks"), !bau); if (bau) partsBox(me); else set($("#gaTracks"), V.tracks.map((id, i) => `<div class="gt"><img src="${mapPic(id)}" alt=""><b>${V.n > 1 ? `<span>${i + 1}. </span>` : ""}${esc(G.nameOf(id))}</b></div>`).join("")); $("#gaTracks").classList.toggle("one", V.n === 1); $("#gaTracks").classList.toggle("flip", V.cls === 4);
    put($("#gaInfo"), `${G.CLASSES[V.cls]} · ${V.laps} ${V.laps === 1 ? "Runde" : "Runden"}${V.items ? "" : " · ohne Items"}`);
    show($("#seats"), !!crew); $("#garage").classList.toggle("duo", !!crew); if (crew) seatBox(me); const wait = V.raw.players.filter((p, i) => !p.ready && !p.bot && !p.out && i !== V.pi).map((p) => p.name); $("#goBtn").hidden = !me; $("#goBtn").disabled = !!(me && me.ready) || (bau && !!me && mineParts.length < Bd.TAKE); put($("#goBtn"), me && me.ready ? (wait.length ? `Warte auf ${wait.length > 2 ? `${wait.length} andere` : wait.join(" und ")} …` : "Gleich geht es los …") : "Los geht’s!");
  }
  // who sits where: a tap on a free seat takes it, whoever sits there next to it is one's partner
  function seatBox(me) {
    const seat = (c, i, s) => { const p = c[s], on = s === "d" ? c.hd : c.hg, mine = p === V.pi, dis = !me || me.ready || on; return `<button type="button" class="st${mine ? " me" : ""}${on ? " on" : ""}" data-c="${i}" data-s="${s}"${dis && !mine ? " disabled" : ""} aria-label="${s === "d" ? "Fahrer" : "Beifahrer"}: ${esc(on ? who(p) : "frei")}"><i class="av-i" aria-hidden="true">${on ? (s === "d" ? c.fig : c.fig2) : ""}</i><svg viewBox="0 0 24 24" aria-hidden="true">${s === "d" ? '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M12 14.5V21M9.6 11.2L3.4 9.6M14.4 11.2L20.6 9.6"/>' : '<circle cx="12" cy="12" r="7"/><path d="M12 2V8M12 16V22M2 12H8M16 12H22"/>'}</svg><b>${on ? (mine ? "Du" : esc(who(p))) : ""}</b></button>`; };
    set($("#seatGrid"), V.players.map((c, i) => `<div class="crew${i === V.me ? " mine" : ""}${!c.hd && !c.hg ? " auto" : ""}" style="--c:${colorOf(i)}">${seat(c, i, "d")}${seat(c, i, "g")}</div>`).join(""));
    put($("#seHead"), !me ? "Wer sitzt wo?" : V.seat === "g" ? (V.players[V.me].hd ? `Du zielst, ${who(V.players[V.me].d)} fährt` : "Du zielst, der Computer fährt") : V.players[V.me].hg ? `Du fährst, ${who(V.players[V.me].g)} zielt` : "Du fährst, der Computer zielt");
  }
  $("#seatGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b || b.disabled) return; if (b.classList.contains("me")) return; doAct({ t: "sit", c: +b.dataset.c, s: b.dataset.s }); });

  // building: which parts I want. What the others take stays secret, only how many they have
  let mineParts = null, mineKey = "";
  function partsBox(me) {
    const k = `${mode}:${V.rid}`, fresh = mineKey !== k; if (fresh) { mineKey = k; mineParts = V.parts.slice(); }
    const left = Bd.TAKE - mineParts.length, dis = !me || me.ready, people = V.raw.players.map((p, i) => ({ p, i })).filter((x) => !x.p.bot && x.i !== V.pi);
    set($("#paHead"), `<b>${!me ? "Die Strecke entsteht" : me.ready ? "Verdeckt gelegt" : left > 0 ? `Leg ${left === 1 ? "noch eine Karte" : "zwei Karten"}` : "Daraus wird gebaut"}</b>${people.map(({ p, i }) => `<span class="who" title="${esc(p.name)}">${avi(p.fig)}<i style="--c:${colorOf(V.raw.crews ? Math.max(0, V.raw.crews.findIndex((c) => c.d === i || c.g === i)) : i)}">${p.ready ? "✓" : `${p.np || 0}/${Bd.TAKE}`}</i></span>`).join("")}`);
    set($("#partGrid"), V.hand.map((id, i) => { const on = mineParts.includes(id), q = Bd.PARTS[id]; return `<button type="button" class="pc k-${q.kind}" data-part="${id}" aria-pressed="${on}" style="--i:${i}"${dis ? " disabled" : ""}><small>${Bd.KINDS[q.kind]}</small><svg viewBox="0 0 48 30" aria-hidden="true">${ICON[id]}</svg><b>${q.name}</b></button>`; }).join(""));
    if (fresh && V.hand.length) { $("#partGrid").classList.remove("deal"); void $("#partGrid").offsetWidth; $("#partGrid").classList.add("deal"); V.hand.forEach((_, i) => setTimeout(() => sfx("low"), 160 + i * 130)); }
  }
  const ICON = (() => {
    const l = (d) => `<path d="${d}"/>`, dot = (x, y, r = 2.6) => `<circle class="f" cx="${x}" cy="${y}" r="${r}"/>`;
    return {
      looping: l("M3 26H20C34 26 36 5 24 5S14 26 28 26H45"), doppel: l("M2 26H12C22 26 23 7 15.5 7S9 26 19 26H29C39 26 40 5 32 5S25 26 36 26H46"), schraube: l("M3 9C15 9 15 22 25 22S35 9 45 9M3 22C15 22 15 9 25 9S35 22 45 22"),
      steilwand: l("M4 26C10 26 12 6 24 6S38 26 44 26M12 26L17 14M22 26V11M31 26L30 12"), spirale: l("M3 27H24C41 27 41 15 24 15S9 4 24 4C33 4 36 6 45 6"), schlucht: l("M2 22H13L19 18M31 20H46") + l("M21 13C24 9 28 10 30 14M30 14L30.5 9.5M30 14L26 13.5"),
      gleiter: l("M2 26L12 14H17M36 27H46") + `<path class="f" d="M18 9C24 2 33 2 38 8L28 12Z"/>` + l("M28 12L30 19"), kanone: `<path class="f" d="M7 24L24 11L29 18L13 28Z"/>` + dot(38, 7, 3.4) + dot(11, 26, 3.6), trampolin: l("M8 26H20M28 26H40M10 26V21H18V26M30 26V21H38V26M14 16V6M10.5 9.500L14 6L17.5 9.500M34 16V6M30.5 9.500L34 6L37.5 9.5"),
      schanzen: `<path class="f" d="M4 26L20 14V26Z"/><path class="f" d="M27 26L43 14V26Z"/>` + l("M8 7H19M16 4L19 7L16 10M40 7H29M32 4L29 7L32 10"), abkuerzung: l("M3 24C12 24 10 6 24 6S36 24 45 24") + `<path class="dash" d="M10 24H38"/>`, turbo: l("M8 6L17 15L8 24M20 6L29 15L20 24M32 6L41 15L32 24"),
      rutsche: l("M3 10C14 10 14 21 24 21S34 10 45 10") + l("M10 3L12 5M36 26L38 28M23 9V13"), baender: `<rect x="4" y="11" width="40" height="13" rx="6.5"/>` + dot(11, 17.5) + dot(24, 17.5) + dot(37, 17.5) + l("M14 5H34M30 2L34 5L30 8"), hammer: l("M24 2L34 19M24 2L12 18") + dot(35, 22, 5) + `<path class="dash" d="M12 24C17 28 25 28 29 26"/>`,
      stampfer: `<rect class="f" x="12" y="3" width="24" height="11" rx="2"/>` + l("M6 27H42M17 18V22M24 18V22M31 18V22"), dreher: dot(24, 15, 3.6) + l("M5 20L43 10") + l("M37 3C41 4 43 6 44 9M11 27C7 26 5 24 4 21"), lawine: l("M3 6L45 26") + dot(14, 5, 3.4) + dot(27, 10, 4.6) + dot(39, 16, 3.2), herde: l("M4 9H40M35 5L40 9L35 13M44 21H8M13 17L8 21L13 25"), dreifach: l("M2 27C9 27 10 13 6.5 13S4 27 11 27H14C22 27 23 8 18.5 8S14 27 21 27H27C38 27 40 3 33 3S26 27 37 27H46"), wahnsinn: l("M5 27C18 27 18 21 11 21S5 15 12 15S19 9 12 9S8 3 17 3") + `<path class="f" d="M27 7C32 1 40 2 44 8L35 11Z"/>` + l("M35 11L37 18"), korken: l("M2 9C7 9 7 21 12 21S17 9 22 9S27 21 32 21S37 9 46 9M2 21C7 21 7 9 12 9S17 21 22 21S27 9 32 9S37 21 46 21"),
      salve: `<path class="f" d="M3 27L13 17L18 22L8 30Z"/><path class="f" d="M22 21L32 11L37 16L27 25Z"/>` + dot(21, 10, 2.6) + dot(42, 5, 3), eisgrat: l("M3 24C12 24 12 9 24 9S36 24 45 24") + l("M24 2V5M18 3L19.5 5.500M30 3L28.5 5.500M8 12L10 14M40 12L38 14"), nadel: l("M2 5L19 14H29L46 5M2 25L19 16H29L46 25"),
      himmel: l("M24 27V6M14 14L24 4L34 14M12 27H36"), hoelle: `<rect class="f" x="3" y="2" width="11" height="13" rx="2"/><rect class="f" x="18.5" y="7" width="11" height="13" rx="2"/><rect class="f" x="34" y="2" width="11" height="13" rx="2"/>` + l("M3 28H45"), geister: l("M44 8H10M16 3L10 8L16 13M44 22H10M16 17L10 22L16 27") + dot(41, 15, 3),
      drehwahn: `<circle cx="16" cy="15" r="10"/><circle cx="35" cy="15" r="9"/>` + l("M8 19L24 11M28 11L42 19"), laufband: `<rect x="4" y="12" width="40" height="13" rx="6.5"/>` + dot(12, 18.5) + dot(24, 18.5) + dot(36, 18.5) + l("M36 5H13M18 1.500L13 5L18 8.5"), zorn: `<path class="f" d="M2 28L17 4L25 16L30 10L46 28Z"/>` + l("M30 3L34 6M38 7L42 11"),
      kreisel: `<circle cx="24" cy="15" r="11.5"/>` + dot(24, 15, 2.6) + l("M24 9C28 9 30 12 30 15M24 21C20 21 18 18 18 15")
    };
  })();
  $("#partGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-part]"); if (!b || b.disabled || !mineParts) return; const id = b.dataset.part, i = mineParts.indexOf(id); if (i >= 0) mineParts.splice(i, 1); else { if (mineParts.length >= Bd.TAKE) mineParts.shift(); mineParts.push(id); } sfx(i < 0 ? "got" : "low"); buzz(10); doAct({ t: "parts", parts: mineParts.slice() }); render(); });
  // on the first lap: which part begins here, and who wanted it
  let shownPart = null;
  function tellPart(k) {
    const l = race.T.marks; if (!l || k.lap > 1 || race.t < 1 || k.r || k.fin) return; const m = l.find((x) => k.s >= x.s - 6 && k.s < x.s + 26); if (!m || m === shownPart) return;
    shownPart = m; const p = m.by >= 0 ? V.raw.players[m.by] : null; say(Bd.PARTS[m.kind].name, p ? (m.by === V.pi ? "von dir" : `von ${p.name}`) : "", 1500, false, true);
  }
  const pics = {}; function mapPic(id) { if (!pics[id]) { const was = [mapBase, mapFit, el.map.width, el.map.height, el.map.style.aspectRatio]; pics[id] = mapFor(Tr.get(id)).toDataURL(); if (was[0]) { [mapBase, mapFit] = was; el.map.width = was[2]; el.map.height = was[3]; el.map.style.aspectRatio = was[4]; } } return pics[id]; }
  $("#garage").addEventListener("click", (e) => { const b = e.target.closest("[data-kart]"); if (!b || b.disabled) return; pick.kart = b.dataset.kart; store.set(K.kart, pick.kart); sfx("rev", { flitzer: 1, brummer: 0.8, floh: 1.25, pfeil: 1.15, kugel: 1.05, stampfer: 0.66 }[pick.kart]); garage.sent = ""; if (V.me >= 0) doAct({ t: "pick", kart: pick.kart }); render(); });
  $("#goBtn").addEventListener("click", () => { if (mode === "online") $("#goBtn").disabled = true; doAct({ t: "ready" }); });

  // ---------- the points between two races and at the end ----------
  function board(over) {
    const last = V.results[V.results.length - 1]; if (!last) return "";
    const by = Object.fromEntries(last.list.map((r, p) => [r.i, { ...r, p }])), was = V.players.map((p, i) => i).sort((a, b) => (V.players[b].points - by[b].pts) - (V.players[a].points - by[a].pts)), cup = V.n > 1, order = cup ? G.standing({ players: V.players, results: V.results }) : last.list.map((r) => r.i), first = last.list[0].t;
    return `<ol class="rank"${over ? ' id="reScores"' : ""}>${order.map((i, p) => { const q = V.players[i], r = by[i], up = cup && V.results.length > 1 ? was.indexOf(i) - p : 0, gap = r.p === 0 ? G.timeText(r.t) : `+${(r.t - first).toFixed(2).replace(".", ",")} s`;
      return `<li data-seat="${seatAttr(i)}" class="${[i === V.me ? "me" : "", p === 0 ? "first" : "", over && V.last.winners.includes(i) ? "win" : "", q.out ? "outp" : ""].join(" ").trim()}" style="--i:${p}"><span class="no">${p + 1}${up ? `<i class="mv ${up > 0 ? "up" : "dn"}">${up > 0 ? "▲" : "▼"}</i>` : ""}</span><span class="av" aria-hidden="true">${q.fig}${q.fig2 ? `<span class="two">${q.fig2}</span>` : ""}<i class="dot" style="--c:${colorOf(i)}"></i></span><span class="nm"><b>${esc(nameOf(i))}</b><span>${q.out ? "aufgegeben" : cup ? `${ord(r.p + 1)} Platz · ${r.fin ? gap : "nicht im Ziel"}` : r.fin ? gap : "nicht im Ziel"}</span></span><span class="sum">${cup ? `<small>+${r.pts}</small><b>${q.points}</b>` : `<b>${r.pts}</b>`}</span></li>`; }).join("")}</ol>`;
  }
  function renderPause() {
    const on = V.phase === "play" && V.stage === "pause", me = I(); if (!on) { $("#pause").hidden = true; return; }
    const r = V.results[V.results.length - 1], mine = me ? r.list.findIndex((q) => q.i === V.me) + 1 : 0;
    put($("#paLabel"), `Rennen ${V.ri + 1} von ${V.n} · ${G.nameOf(r.track)}`); put($("#paTitle"), mine ? (mine === 1 ? "Gewonnen!" : `${ord(mine)} Platz`) : `${V.players[r.list[0].i].name} ${wins("!")}`); put($("#paNext"), `Als Nächstes: ${G.nameOf(V.tracks[V.ri + 1])}`); set($("#paBoard"), board(false));
    const wait = V.raw.players.filter((p, i) => !p.ready && !p.bot && !p.out && i !== V.pi).length; $("#paBtn").hidden = !me || me.out; $("#paBtn").disabled = !!(me && me.ready); put($("#paBtn"), me && me.ready ? (wait ? "Warte auf die anderen …" : "Gleich geht es weiter …") : "Nächstes Rennen"); $("#pause").hidden = false;
  }

  function renderGame() {
    if (!world) { openWorld(); if (!failed) $("#loading").hidden = false; }
    if (V.phase !== "roundEnd") peek = false;
    const g = $("#game"); mirror = V.cls === 4 && (V.stage === "race" || V.stage === "pause"); g.classList.toggle("mirrored", mirror); HEAR.flip = mirror ? -1 : 1; if (g.dataset.stage !== V.stage) { g.dataset.stage = V.stage; if (V.stage !== "race") { document.body.classList.remove("racing"); $("#title").classList.remove("show"); show(el.warn, false); show(el.wrong, false); HEAR.land(null); if (V.stage === "garage") music.garage(); else music.result(); $("#splat").classList.remove("on"); tagEls.forEach((t) => { t.hidden = true; t._on = false; }); } else { say(G.nameOf(V.track), `${V.n > 1 ? `Rennen ${V.ri + 1} von ${V.n} · ` : ""}${V.laps} ${V.laps === 1 ? "Runde" : "Runden"}`, 3600); } if (V.stage === "garage" || V.stage === "end") { raceKey = ""; race = null; if (world) world.clear(); } }
    garage(); renderPause(); wakeUp(); $("#reactBtn").hidden = mode !== "online"; $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    const over = V.phase === "roundEnd"; $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`; // the round's own number first: the same key never comes twice
      if (confettiFor !== k) { confettiFor = k; record(k); if (V.me < 0 || V.last.winners.includes(V.me)) setTimeout(() => confetti(), 500); }
    }
  }
  let confettiFor = null;
  $("#paBtn").addEventListener("click", () => { if (mode === "online") $("#paBtn").disabled = true; doAct({ t: "ready" }); });
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });
  $("#plates").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"), i = b ? +b.dataset.k : -1; if (!race || i < 0 || !(V.me < 0 || I().out || race.karts[V.me].fin)) return; watchI = watchI === i ? -1 : i; finT = watchI >= 0 && V.me >= 0 ? 0 : finT; world.reset(); });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = $("#bubbles"), b = document.createElement("span"); b.className = "bubble" + (e.length > 3 ? " say" : ""); b.textContent = `${pi >= 0 && V && V.players[pi] ? V.players[pi].name : who || ""}: ${e}`; showBubble(host, b); setTimeout(() => b.remove(), 2800); sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  function scoreList(box, winners) {
    const order = G.standing({ players: V.players, results: V.results });
    box.innerHTML = order.map((i) => { const p = V.players[i]; return `<li data-seat="${seatAttr(i)}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.fig)}${esc(p.name)}${mode === "online" && i === V.me ? " (du)" : ""}<small>${p.out ? "aufgegeben" : G.KARTS[p.kart] ? G.KARTS[p.kart].name : ""}</small></span><b>${p.points}</b></li>`; }).join("");
  }
  function renderRoundEnd() {
    const last = V.last, w = last.winners, mine = w.includes(V.me), cup = V.n > 1, me = V.me >= 0 ? last.order.indexOf(V.me) + 1 : 0, key = `${V.tracks.join()}:${V.cls}:${V.laps}`;
    put($("#reLabel"), last.alone ? "Zeitfahren" : cup ? "Siegerehrung" : G.nameOf(V.tracks[0]));
    if (last.alone) { const best = store.get(K.best) || {}, old = best[key]; if (last.total && confettiFor !== `${V.rid}:${w.join(",")}` && (!old || last.total < old)) { best[key] = last.total; store.set(K.best, best); renderRoundEnd.rec = V.rid; } put($("#reTitle"), renderRoundEnd.rec === V.rid && old !== undefined ? "Neue Bestzeit!" : w.length ? "Unter der Vorgabe!" : "Im Ziel"); put($("#reText"), `Deine Zeit ${G.timeText(last.total)}, Vorgabe ${G.timeText(last.par)}${best[key] && best[key] < last.total ? `, Bestzeit ${G.timeText(best[key])}` : ""}.`); }
    else { put($("#reTitle"), mine ? (V.raw.crews ? "Ihr gewinnt!" : "Du gewinnst!") : w.length ? `${V.players[w[0]].name} ${wins("!")}` : "Niemand gewinnt"); put($("#reText"), me && !mine ? `${V.raw.crews ? "Ihr werdet" : "Du wirst"} ${ord(me)} von ${V.players.length}.` : cup ? `${V.n} Rennen, ${G.CLASSES[V.cls]}.` : ""); }
    set($("#reBoard"), last.alone ? "" : board(true)); UI.roundEndFooter({ over: true, next: "Nochmal" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" || V.raw.crews ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0 || !V.results.length) return;
    profile.result("kart", key, { won: V.last.winners.includes(i), online: mode === "online" });
  }

  const segHTML = (list, cur) => list.map(([v, a]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${a}</button>`).join("");
  // the tracks: first the cups, below them the four of the cup one is in; a cup drives all four
  const cupOf = (c) => (c === "mix" || c === "bau" || G.CUPS[c] ? c : Object.keys(G.CUPS).find((k) => G.CUPS[k].list.includes(c)));
  const courseHTML = (cur) => { const cup = cupOf(cur), b = (v, cls, style) => `<button type="button" class="${cls}"${style || ""} data-v="${v}" aria-pressed="${v === cur}">${esc(G.COURSES[v])}</button>`; return Object.keys(G.CUPS).concat("mix", "bau").map((c) => b(c, `cup${c === cup ? " open" : ""}${c === "bau" ? " bau" : ""}`)).join("") + (cup === "mix" ? `<p class="note">Vier Strecken, jedes Mal andere.</p>` : cup === "bau" ? `<p class="note">Jeder bekommt drei Karten und legt zwei davon. Daraus wird die Strecke.</p>` : G.CUPS[cup].list.map((id) => b(id, "trk", ` style="--a:${Tr.DEFS[id].c[0]};--b:${Tr.DEFS[id].c[1]}"`)).join("")); };
  const choices = (k, v) => (k === "course" ? courseHTML(v) : segHTML(SET[k][0], v));
  function renderHome() {
    LOOK.render();
    for (const k of Object.keys(SET)) $(`#${k}Local`).innerHTML = choices(k, own[k]);
    const s = store.get(K.local);
    HOME.resume(s && s.players && s.phase === "play" && Array.isArray(s.tracks) ? (s.stage === "garage" ? "In der Garage" : `${G.nameOf(s.tracks[s.ri])} · Rennen ${s.ri + 1} von ${s.n}`) : "");
    HOME.render();
  }

  // ---------- waiting room and menu: shared (room-ui.js), plus this game's own parts ----------
  const UI = window.RoomUI({
    room: () => R, view: () => (V ? V.raw : V), mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } if (race && mode === "online") wsSend({ t: "hi" }); },
      joined() { mode = "online"; wake(); },
      room(m) {
        const meM = m.members[m.you], waiting = !!(m.view && meM && meM.lobby) && !watching;
        R = m; mode = "online";
        if (m.view && !waiting) receive(m.events, m.view);
        render();
      },
      msg(m) { if (m.t === "s" || m.t === "full") hear(m); },
      react(m) { bubble(m.pi, m.e, m.name); },
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "kart",
    // "Jetzt beenden und werten": how far the cup is (0..1) and how it stands
    early: (V) => ({ part: Math.min(0.95, V.results.length / V.n), score: V.players.map((p) => p.points - (p.out ? 99 : 0)), show: (i) => V.players[i].points + " Punkte" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const id of Object.keys(SET)) {
        const box = $(`#${id}Online`), k = R[id] + ":" + host;
        if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = choices(id, R[id]); for (const b of box.querySelectorAll("button")) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render(); HEAR.quiet();
        for (const [id, k, d] of [["#optMusic", "music", true], ["#optGas", "gas", touch], ["#optAid", "aid", touch]]) $(id).checked = opt(k, d) !== false;
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `${G.COURSES[V.course]}, ${G.CLASSES[V.cls]}, ${V.laps} ${V.laps === 1 ? "Runde" : "Runden"}.` : "";
      },
      local(box) {
        if (V && V.stage === "race") box.append(UI.armed("Rennen neu starten", () => { L.t0 = Date.now() + G.INTRO; pausedAt = 0; raceKey = ""; L.seed++; G.restart(L); V = karts(G.view(L, 0)); openRace(); $("#game").dataset.stage = ""; render(); }));
        box.append(
          UI.armed("Neu starten", () => { L.round--; G.startRound(L); pausedAt = 0; peek = false; raceKey = ""; saveLocal(); receive([], G.view(L, 0)); render(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; render(); })
        );
      },
      player(box) {
        if (!V || V.phase !== "play" || V.me < 0 || I().out) return;
        box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: () => false
    }
  });
  function wsSend(m) { return UI.send(m); }
  for (const [id, k] of [["#optMusic", "music"], ["#optGas", "gas"], ["#optAid", "aid"]]) document.addEventListener("change", (e) => { if (e.target && "#" + e.target.id === id) store.set(K[k], e.target.checked); });

  // ---------- start screen ----------
  for (const k of Object.keys(SET)) {
    const val = (b) => SET[k][1](b.dataset.v);
    $(`#${k}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [k]: val(b) }); });
    $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { own[k] = val(b); store.set(K[k], own[k]); renderHome(); } });
  }
  function startLocal(state) {
    L = state; mode = "local"; peek = false; watching = false; reset(); V = null; L.solo = true;
    if (L.savedAt) G.shift(L, Date.now() - L.savedAt); // the clock stood still while the game was closed
    pausedAt = 0; if (L.stage === "race") { L.t0 = Date.now() + 4500; G.restart(L); } // a race that was left starts again
    saveLocal(); V = karts(G.view(L, 0)); render(); wake();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster();
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, own.course, own.cls, own.laps, own.items, own.level, own.crew));
  });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (!s || !Array.isArray(s.tracks) || !(s.course === "bau" ? s.stage === "garage" || s.plan : s.tracks.every((t) => Tr.LIST.includes(t)))) { store.del(K.local); return render(); } startLocal(s); });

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
  document.body.classList.toggle("touch", touch);
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("kart-server", "kart").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
