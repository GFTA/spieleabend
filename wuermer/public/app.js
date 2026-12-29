// Würmer UI: single player (against the computer) and online rooms share one picture (scene.js) and one way of playing a turn: the world is
// simulated here (sim.js). In my own turn my presses go into it at once and are sent on, in all others the presses that arrive are played back.
(() => {
  "use strict";
  const G = window.WuermerGame, S = window.WuermerSim, A = window.WuermerArt, Land = window.WuermerLand;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !S || !A || !window.WuermerScene || !window.WormSound || !window.GameAudio) {
    let tried = false;
    try { tried = sessionStorage.getItem("wuermer.reloaded") === "1"; sessionStorage.setItem("wuermer.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("wuermer.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "wuermer.v1", online: "wuermer.online", me: "wuermer.me", land: "wuermer.land", each: "wuermer.each", secs: "wuermer.secs", arms: "wuermer.arms", level: "wuermer.level", sound: "wuermer.sound", avatar: "wuermer.avatar", look: "wuermer.look", music: "wuermer.music", tips: "wuermer.tips" };
  const store = Spieleabend.store, LOOK = Spieleabend.look({ key: K.look, sizeLabel: null }), myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS }), avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, norm]
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]).sort((x, y) => (x[0] || 9) - (y[0] || 9));
  const SET = { land: [Object.entries(G.LANDS), G.normLand], each: [G.EACH.map((n) => [n, String(n)]), G.normEach], secs: [G.SECS.map((n) => [n, `${n} s`]), G.normSecs], arms: [Object.entries(G.ARMS), G.normArms], level: [LEVELS, G.normLevel] };
  const own = {}; for (const k of Object.keys(SET)) { const v = store.get(K[k]); own[k] = SET[k][1](v == null ? undefined : v); }
  { const s = store.get(K.local); let ok = false; try { ok = G.playable(s); } catch (e) {} if (s && !ok) store.set(K.local, null); }

  let mode = null, L = null, R = null, V = null, watching = false, peek = false, server = null, serverState = "checking"; // mode: "local" | "online" | null; L: local engine state; R: last room message; V: the view on screen
  const webHost = /^https?:$/.test(location.protocol), HOME = window.HomeUI({ key: "wuermer.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, start: 1, onChange: () => renderHome() });

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])), { toast, confetti, showBubble } = Spieleabend, calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), coarse = matchMedia("(pointer:coarse)").matches;
  // what one hears: sound.js plays recordings and music; here only which one belongs to what
  const HEAR = window.WormSound({ on: () => SND.isOn(), vol: () => SND.loud(), music: () => store.get(K.music) !== false }), says = (n, v) => () => HEAR.play(n, { v, own: true });
  const SND = Spieleabend.sound({ key: K.sound, effects: () => ({ click: says("tick", 0.8), low: says("tick", 0.7), pop: says("pop", 0.8), turn: says("next", 0.9), chime: says("next", 0.9), bad: says("bad", 0.8), win: says("clap", 0.8) }) }), { sfx, buzz, wake } = SND;

  const PALETTE = ["#ff4d42", "#2f9dff", "#ffc928", "#4fd65c", "#c06bff", "#ff8f1f"];
  function colorOf(i) {
    const m = mode === "online" && R ? R.members[i] : null, me = mode === "local" && i === 0 ? Spieleabend.profile.get().col : "", col = (m && m.color) || me || "", used = new Set(V.players.map((_, j) => (mode === "online" && R && R.members[j] && R.members[j].color) || (mode === "local" && j === 0 ? me : "")).filter(Boolean)), mine = col && (!m || R.members.findIndex((x) => x.color === col) === i), free = PALETTE.filter((x) => !used.has(x));
    return Spieleabend.cbColor(mine ? col : free[i % free.length] || PALETTE[i % 6]);
  }

  // ---------- the turn that is on screen ----------
  // T: { n, rid, W, q: runs still to play, have: how many the server has told, left: steps left of the first one, steps, mine, out, sent, charge }
  const cv = $("#table"), scene = window.WuermerScene(cv, { calm }); let T = null, next = null, nextAt = 0, acc = 0, lastT = 0, raf = 0, cols = [];
  const playing = (W) => W.m === "go" || W.m === "back" || W.m === "drop", myGo = () => !!T && T.mine && T.W.m === "go" && !still(), hands = () => !!T && T.mine && (T.W.m === "go" || T.W.m === "back");
  function load(view, jump) { // a turn begins on screen; jump: it did not follow the one before (page opened, came back)
    if (window.__w && window.__w.check && T && !jump) window.__w.check(T.W, view); // tests: did both work out the same?
    const old = T && T.W, same = old && old.seed === view.W.seed && old.world === view.W.world && old.cuts.length === view.W.cuts.length && old.cuts.every((v, i) => v === view.W.cuts[i]); V = view; next = null;
    const W = S.attach(JSON.parse(JSON.stringify(view.W)), same ? old.land : undefined); T = { n: view.n, rid: view.rid, W, q: view.runs.slice(), have: view.runs.length, left: 0, steps: 0, mine: view.phase === "play" && view.stage === "turn" && view.cur === view.me && view.me >= 0, out: [], sent: 0, charge: 0, seen: 0 }; cols = V.players.map((_, i) => colorOf(i)); acc = 0; spot = null; charging = false; keysHeld.jump = 0;
    if (jump && T.q.length) { let skip = Infinity; if (T.mine) skip = Infinity; else if (view.stage === "film") { const C = S.attach(S.snapshot(W), { w: W.land.w, m: W.land.m.slice(), stuff: W.land.stuff }), n = S.feed(C, T.q) + S.finish(C); skip = Math.max(0, n - Math.max(0, view.left - 700) / 20); } else skip = Math.max(0, T.q.reduce((n, r) => n + r[0], 0) - 15); while (skip-- > 0 && (T.q.length || view.stage === "film") && W.m !== "end") if (!one(false)) break; T.sent = T.steps; }
    W.ev.length = 0; scene.show(W, cols, G.nameOf); HEAR.place(W.world); const me = W.worms[W.who]; if (view.phase === "play") { const act = T.mine; if (!jump || !W.k) banner(act ? "Du bist dran!" : `${V.players[view.cur].name} ist dran`, act && W.turns <= V.players.length * 2 ? G.nameOf(me.t, me.i) : "", act ? 1500 : 1100, act); if (act) { sfx(document.hidden ? "turn" : "chime"); buzz(30); } if (W.m === "drop") HEAR.fx("plane"); if (W.round >= G.FLOOD && W.flood) HEAR.fx("flood"); }
    kb.aim = me ? me.aim : 0; look.free = 0; render();
  }
  // one step of the world. quiet: nobody watches (catching up). Returns false when there is nothing to do yet
  function one(live = true) {
    const W = T.W; if (W.m === "end") return false; for (const o of W.worms) { o.rx = o.x; o.ry = o.y; } for (const o of W.things) { o.rx = o.x; o.ry = o.y; }
    if (live && T.mine && V.stage === "turn" && playing(W) && !T.q.length) { const [keys, aim] = press(W); S.step(W, keys, aim); const l = T.out[T.out.length - 1]; if (l && l[0] && l[1] === keys && l[2] === aim && l[0] < 400) l[0]++; else T.out.push([1, keys, aim]); if (!playing(W)) flush(); }
    else { let did = false; while (T.q.length) { const r = T.q[0]; if (r[0] === 0) { S.command(W, r); T.q.shift(); continue; } if (!T.left) T.left = r[0]; S.step(W, r[1], r[2]); if (--T.left <= 0) { T.left = 0; T.q.shift(); } did = true; break; } if (!did) { if (playing(W) && V.stage !== "film" && !(live && next && performance.now() - nextAt > 300)) return false; S.step(W); } }
    T.steps++; T.charge = playing(W) && W.keys & S.CHARGE ? T.charge + 1 : 0; return true;
  }
  // my presses go out about nine times a second, at once when something is fired
  function flush() { if (!T || !T.mine || !T.out.length) return; const r = T.out, a = { t: "i", n: T.n, f: T.sent, r }; T.out = []; T.sent += r.reduce((n, x) => n + x[0], 0); if (mode === "local") { const res = G.act(L, 0, a); if (res.ok) { if (L.stage !== "turn") saveLocal(); took(G.view(L, 0)); } else resync(); } else wsSend(a); }
  setInterval(flush, 110);
  function cmd(...c) { if (!hands() || still()) return false; const l = [0, ...c]; if (!S.command(T.W, l)) return false; T.out.push(l); if (c[0] !== "u") flush(); return true; }
  function resync() { const v = mode === "local" && L ? G.view(L, 0) : R && R.view; if (v) load(v, true); }
  // a state has come: the same turn (more presses, or it is over), or the next one, which waits until this one has been seen
  function took(view) {
    if (!T || T.rid !== view.rid || view.n < T.n) { load(view, true); return; } if (view.n === T.n) { if (!T.mine && view.runs.length > T.have) { T.q.push(...view.runs.slice(T.have)); T.have = view.runs.length; } if (V !== view) { const was = V.stage; V = view; if (was !== view.stage) render(); } return; } if (!next || next.n !== view.n) nextAt = performance.now(); next = view;
  }
  function relay(m) { // presses of whoever plays, straight from the server
    if (!T || !Array.isArray(m.r)) return; if (m.n === T.n) { if (!T.mine) { T.q.push(...m.r); T.have += m.r.length; } } else if (next && m.n === next.n) next.runs = next.runs.concat(m.r); }

  // what happens in the world: pictures, sounds, words
  function news(W) {
    if (!W.ev.length) return; const l = W.ev.splice(0); for (const e of l) {
      scene.event(e); HEAR.event(e, W, scene.cam); const [k, a, b, n] = e;
      if (k === "hurt") { const w = W.worms.find((q) => q.t === a && q.i === b); if (w) scene.word(w.x, w.y, `−${n}`, cols[a] || "#fff", 20); } else if (k === "take") { const t = e[3], w = t === "hp" ? `+${e[4]}` : S.WEAPONS[t].n; scene.word(a, b, w, t === "hp" ? "#7dff8a" : "#ffe97a", 18); if (T.mine && t !== "hp") toast(`${S.WEAPONS[t].n} gefunden: ${S.WEAPONS[t].t}`); renderArsenal(true); } else if (k === "boom") buzz(n > 60 ? [40, 30, 60] : n > 30 ? 25 : 8);
      else if (k === "drown") { const w = W.worms.find((q) => q.t === b && q.i === n); if (w) scene.word(a, W.sea - 10, "Blubb!", cols[b] || "#fff", 20); } else if (k === "choir") banner("Oh nein!", "", 1300, true); else if (k === "flood") { /* the sound comes with the turn */ } else if (k === "pick") { kb.aim = W.worms[W.who].aim; look.free = 0; }
    }
  }
  let bannerT = 0; function banner(big, small, ms, cheer) { const el = $("#title"); clearTimeout(bannerT); el.classList.remove("show", "cheer"); void el.offsetWidth; el.firstElementChild.textContent = big; el.lastElementChild.textContent = small; el.classList.toggle("cheer", !!cheer); el.classList.add("show"); bannerT = setTimeout(() => el.classList.remove("show"), ms); }

  // ---------- hands: keyboard, mouse, fingers ----------
  const keysHeld = { l: false, r: false, u: false, d: false, jump: 0 }, kb = { on: false, aim: 0, v: 0 }, ptr = { x: 0, y: 0, in: false }; let charging = false, power = 0, sling = null, spot = null, turnG = 0; // sling: { x0, y0 } while a finger pulls back from the worm; spot: where something shall come down
  const weapon = () => (T ? T.W.sel[T.W.team] : "baz"), kind = () => S.WEAPONS[weapon()].k, busyHands = (w) => !!(w.rope || w.jet || w.dig || T.W.pet);
  function mouseAim(w) { const [x, y] = scene.toWorld(ptr.x, ptr.y); return Math.round(Math.atan2(y - w.y + 3, x - w.x) / (2 * Math.PI) * 4096) & 4095; }
  function press(W) { // the keys and the aim of this step
    const w = W.worms[W.who]; if (!w) return [0, null]; let k = (keysHeld.l ? S.LEFT : 0) | (keysHeld.r ? S.RIGHT : 0) | (keysHeld.u ? S.UP : 0) | (keysHeld.d ? S.DOWN : 0); if ((k & 3) === 3) k &= ~3; const free = !w.rope && !w.jet && !W.pet;
    if (kb.on && free) { const dir = (keysHeld.d ? 1 : 0) - (keysHeld.u ? 1 : 0); if (k & 3 && w.on) { const f = k & 2 ? 1 : -1; if ((S_cos(kb.aim) >= 0 ? 1 : -1) !== f) kb.aim = (2048 - kb.aim) & 4095; } if (dir) { kb.v = Math.min(26, kb.v + 1.1); const f = S_cos(kb.aim) >= 0 ? 1 : -1; let a = f > 0 ? ((kb.aim + 1024) & 4095) - 1024 : 1024 - ((kb.aim + 1024) & 4095) + 1024; a = clamp(a + dir * Math.round(3 + kb.v), -1023, 1023); kb.aim = (f > 0 ? a : 2048 - a) & 4095; k &= ~12; } else kb.v = 0; }
    if (charging && W.m === "go") { k |= S.CHARGE; if (sling) power = sling.p; else { power = Math.min(1, power + 1 / S.FULL); if (power >= 1) setTimeout(release); } } else if (sling && sling.p > 0 && kind() === "charge" && W.m === "go") k |= S.CHARGE;
    let aim = null; if (sling && sling.p > 0) aim = sling.a; else if (kb.on) aim = kb.aim; else if (!coarse && ptr.in) aim = mouseAim(w); return [k, aim === null || aim === w.aim && !(aim !== null && !(k & 3)) ? null : aim]; }
  const S_cos = (a) => Land.cos(a);
  function fire() { // pressed: loads the bar, or does it at once
    if (!hands()) return; const w = S.active(T.W), W = T.W; if (busyHands(w)) { cmd("f", 100); return; } if (W.m !== "go" || !S.ready(W)) return; const id = weapon(), k = S.WEAPONS[id].k; closeArms();
    if (!kb.on && !sling && !coarse && ptr.in) { const a = mouseAim(w); if (a !== w.aim) { S.step(W, 0, a); T.steps++; T.out.push([1, 0, a]); } } if (k === "charge") { if (!w.on) return; charging = true; power = 0.04; HEAR.fx("load"); return; } if (k === "spot") { if (spot) place(); else if (coarse) toast("Tippe auf die Stelle in der Landschaft."); return; } if (!cmd("f", 100) && !w.on) sfx("bad"); }
  function release() { if (!charging) return; charging = false; HEAR.fx("loaded"); const p = Math.round(power * 1000) / 10; power = 0; if (cmd("f", p)) buzz(20); }
  function place() { if (!spot || !cmd("p", Math.round(spot[0]), Math.round(spot[1]), turnG)) { sfx("bad"); if (spot && T && weapon() === "traeger") toast("Dort passt er nicht hin."); return; } spot = null; }
  function jump() { if (!hands()) return; const w = S.active(T.W); if (w.rope || w.jet) { cmd("f", 100); return; } cmd("j"); }
  function backflip() { if (hands()) cmd("b"); }
  // it jumps at once; pressed again within a moment it becomes a somersault backwards
  function jumpKey() { const t = performance.now(), again = t - keysHeld.jump < 270; keysHeld.jump = again ? 0 : t; if (again) backflip(); else jump(); }

  const at = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, look = { free: 0, drag: null }, fingers = new Map(); let pinch = 0;
  function pan(dx, dy) { const c = scene.cam; c.tx -= dx / c.z; c.ty -= dy / c.z; c.x = c.tx; c.y = c.ty; look.free = 2600; }
  function zoom(f, hold) { scene.cam.tz = clamp(scene.cam.tz * f, scene.base() * 0.4, scene.base() * 1.9); look.zoom = scene.cam.tz / scene.base(); if (hold) scene.cam.z = scene.cam.tz; }
  const nearMe = (x, y, r) => { if (!hands()) return false; const w = S.active(T.W), q = scene.toScreen(w.x, w.y); return Math.hypot(q[0] - x, q[1] - y) < r; };
  function tapped(x, y) { // a worm of mine at the start: that one plays
    if (!myGo() || !T.W.fresh) return false; const [wx, wy] = scene.toWorld(x, y), l = T.W.worms.filter((w) => w.t === T.W.team && S.alive(w)), w = l.find((q) => Math.hypot(q.x - wx, q.y - wy) < 26); if (!w || w === S.active(T.W)) return false; for (let i = 0; i < l.length && S.active(T.W) !== w; i++) if (!cmd("s")) return false; sfx("click"); return true; }
  cv.addEventListener("pointerdown", (e) => {
    cv.focus({ preventScroll: true }); if (!T) return; const [x, y] = at(e); e.preventDefault(); if (!$("#arms").hidden && e.button !== 2) { closeArms(); return; }
    if (e.pointerType === "mouse") { ptr.x = x; ptr.y = y; ptr.in = true; if (e.button === 2 || e.button === 1) { look.drag = { x, y, x0: x, y0: y, menu: e.button === 2, moved: false }; cv.setPointerCapture(e.pointerId); return; } if (e.button) return; if (tapped(x, y)) return; kb.on = false; if (kind() === "spot" && myGo() && !busyHands(S.active(T.W))) { spot = scene.toWorld(x, y); fire(); } else fire(); return; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {} fingers.set(e.pointerId, [x, y]); if (fingers.size === 2) { sling = null; charging = false; power = 0; const [a, b] = [...fingers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); look.drag = null; return; } if (fingers.size > 2) return;
    if (tapped(x, y)) return; const w = hands() ? S.active(T.W) : null, k = w ? kind() : ""; if (w && T.W.m === "go" && S.ready(T.W) && w.on && !busyHands(w) && (k === "charge" || k === "aim") && nearMe(x, y, 62)) { sling = { id: e.pointerId, x0: x, y0: y, p: 0, a: w.aim }; kb.on = false; buzz(6); return; } look.drag = { x, y, x0: x, y0: y, moved: false, tap: true }; });
  cv.addEventListener("pointermove", (e) => {
    const [x, y] = at(e); if (e.pointerType === "mouse") { if (Math.hypot(x - ptr.x, y - ptr.y) > 0.5) { if (kb.on && Math.hypot(e.movementX || 0, e.movementY || 0) > 2) kb.on = false; } ptr.x = x; ptr.y = y; ptr.in = true; if (kind() === "spot" && myGo()) spot = scene.toWorld(x, y); const d = look.drag; if (d) { if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 5) return; d.moved = true; pan(x - d.x, y - d.y); d.x = x; d.y = y; } return; }
    if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [x, y]); if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && d > 0) zoom(d / pinch, true); pinch = d; look.free = 2600; return; }
    if (sling && sling.id === e.pointerId) { const dx = sling.x0 - x, dy = sling.y0 - y, l = Math.hypot(dx, dy); sling.p = l < 16 ? 0 : clamp((l - 16) / Math.min(190, Math.max(120, cv.clientHeight * 0.24)), 0.04, 1); if (sling.p) sling.a = Math.round(Math.atan2(dy, dx) / (2 * Math.PI) * 4096) & 4095; return; }
    const d = look.drag; if (d) { if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 9) return; d.moved = true; pan(x - d.x, y - d.y); d.x = x; d.y = y; } });
  function up(e, lost) {
    if (e.pointerType === "mouse") { const d = look.drag; if (d) { look.drag = null; if (d.menu && !d.moved) toggleArms(); return; } if (!e.button) release(); return; } fingers.delete(e.pointerId); pinch = 0; if (sling && sling.id === e.pointerId) { const q = sling; sling = null; if (!lost && q.p > 0 && hands()) { const w = S.active(T.W); if (w.aim !== q.a) { S.step(T.W, 0, q.a); T.steps++; T.out.push([1, 0, q.a]); } if (cmd("f", Math.round(q.p * 1000) / 10)) buzz(20); kb.aim = q.a; } else if (!lost && !store.get("wuermer.slingtip")) { store.set("wuermer.slingtip", 1); toast("Vom Wurm nach hinten ziehen und loslassen."); } return; }
    const d = look.drag; look.drag = null; if (!d || d.moved || lost) return; const [x, y] = at(e); if (!hands()) return; const w = S.active(T.W); if (weapon() === "seil" && !T.W.used && !w.rope) { const [wx, wy] = scene.toWorld(x, y), a = Math.round(Math.atan2(wy - w.y, wx - w.x) / (2 * Math.PI) * 4096) & 4095; kb.aim = a; if (w.aim !== a) { S.step(T.W, 0, a); T.steps++; T.out.push([1, 0, a]); } cmd("f", 100); } else if (busyHands(w)) cmd("f", 100); else if (kind() === "spot" && myGo()) { const p = scene.toWorld(x, y); if (spot && Math.hypot(p[0] - spot[0], p[1] - spot[1]) < 34) place(); else { spot = p; sfx("click"); } } }
  cv.addEventListener("pointerup", (e) => up(e, false)); cv.addEventListener("pointercancel", (e) => up(e, true)); cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !charging) ptr.in = false; }); cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("wheel", (e) => { e.preventDefault(); if (myGo() && weapon() === "traeger" && !e.ctrlKey) { turnG = (turnG + (e.deltaY > 0 ? 1 : 7)) % 8; return; } zoom(Math.exp(-Math.sign(e.deltaY) * 0.13)); }, { passive: false });
  const CODE = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "u", ArrowDown: "d", KeyS: "d" };
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return; const open = ["#menu", "#reactBar", "#arms"].find((s) => !$(s).hidden); if (e.key === "Escape") { if (open) $(open).hidden = true; else if (charging) { charging = false; power = 0; } return; }
    if ($("#game").hidden || !$("#menu").hidden || !$("#roundEnd").hidden || !T) return; const c = e.code, w = hands() ? S.active(T.W) : null; let k = CODE[c]; if (c === "KeyW") k = w && (w.rope || w.jet) ? "u" : "";
    if (k) { e.preventDefault(); keysHeld[k] = true; if (/^Arrow(Up|Down)/.test(c) && w && !w.rope && !w.jet && !kb.on) { kb.on = true; kb.aim = w.aim; kb.v = 0; } return; } if (e.target.closest("button") && (c === "Space" || c === "Enter")) return; if (e.repeat) { if (c === "Space" || c === "Tab" || c === "Enter") e.preventDefault(); return; }
    if (c === "Space") { e.preventDefault(); if (kind() === "spot" && !spot && ptr.in) spot = scene.toWorld(ptr.x, ptr.y); fire(); } else if (c === "KeyW" || c === "Enter") { e.preventDefault(); jumpKey(); } else if (c === "Backspace") { e.preventDefault(); backflip(); } else if (c === "KeyE" || c === "KeyQ") toggleArms(); else if (c === "Tab") { e.preventDefault(); if (cmd("s")) sfx("click"); } else if (/^Digit[1-5]$/.test(c)) setFuse(+c.slice(5)); else if (c === "KeyR") turnG = (turnG + 1) % 8; else if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? 1.15 : 0.87); });
  document.addEventListener("keyup", (e) => { const k = CODE[e.code]; if (k) keysHeld[k] = false; if (e.code === "KeyW") keysHeld.u = false; if (e.code === "Space") release(); });
  addEventListener("blur", () => { keysHeld.l = keysHeld.r = keysHeld.u = keysHeld.d = false; charging = false; power = 0; });
  for (const [id, k] of [["#tLeft", "l"], ["#tRight", "r"], ["#tUp", "u"], ["#tDown", "d"]]) { const b = $(id), set = (on) => (e) => { e.preventDefault(); keysHeld[k] = on; b.classList.toggle("down", on); if (on) { look.free = 0; if (T && hands() && !kb.on) { kb.on = true; kb.aim = S.active(T.W).aim; } } }; b.addEventListener("pointerdown", set(true)); for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, set(false)); b.addEventListener("contextmenu", (e) => e.preventDefault()); }
  $("#tJump").addEventListener("pointerdown", (e) => { e.preventDefault(); look.free = 0; jumpKey(); }); $("#tFire").addEventListener("pointerdown", (e) => { e.preventDefault(); $("#tFire").classList.add("down"); look.free = 0; fire(); }); for (const t of ["pointerup", "pointercancel", "pointerleave"]) $("#tFire").addEventListener(t, () => { $("#tFire").classList.remove("down"); release(); }); for (const id of ["#tJump", "#tFire"]) $(id).addEventListener("contextmenu", (e) => e.preventDefault());

  // ---------- the weapon chest ----------
  const count = (n) => (n < 0 ? "∞" : n); let armsKey = "";
  function renderArsenal(force) {
    const on = !!T && T.mine && V.phase === "play" && T.W.m !== "end", W = T && T.W, id = weapon(), n = on ? S.ammoOf(W, W.team, id) : 0, fuse = on && W.m === "go" && !W.used && S.WEAPONS[id].fuse, key = [on, id, n, fuse, on && W.fuse[W.team], $("#arms").hidden, on && W.used, on && W.m].join("|"); if (key === armsKey && !force) return; armsKey = key; const b = $("#arsenal"); b.hidden = !on || W.m !== "go" || !!W.used;
    if (!b.hidden) { b.querySelector("img").src = A.icon(id, 48); b.querySelector("b").textContent = S.WEAPONS[id].n; const s = b.querySelector("small"); s.textContent = count(n); s.hidden = n < 0; } $("#fuse").hidden = !fuse; $("#dock").classList.toggle("fused", !!fuse); if (fuse) { const cur = W.fuse[W.team]; $("#fuse").innerHTML = [1, 2, 3, 4, 5].map((i) => `<button type="button" data-u="${i}" aria-pressed="${i === cur}" aria-label="${i} Sekunden">${i}</button>`).join(""); } if (b.hidden) $("#arms").hidden = true; if (!$("#arms").hidden) $("#armsGrid").innerHTML = S.IDS.map((k) => { const q = S.ammoOf(W, W.team, k); return `<button type="button" data-w="${k}" aria-pressed="${k === id}" aria-label="${esc(S.WEAPONS[k].n)}"${q ? "" : " disabled"}><img alt="" src="${A.icon(k, 48)}">${q > 0 ? `<small>${q}</small>` : ""}</button>`; }).join(""); }
  const tell = (id) => { $("#armsText").innerHTML = `<b>${esc(S.WEAPONS[id].n)}</b>${esc(S.WEAPONS[id].t)}`; };
  function toggleArms() { if (!myGo() || T.W.used) return; const a = $("#arms"); a.hidden = !a.hidden; charging = false; if (!a.hidden) tell(weapon()); renderArsenal(true); sfx("click"); } function closeArms() { if (!$("#arms").hidden) { $("#arms").hidden = true; } }
  function setFuse(n) { if (S.WEAPONS[weapon()].fuse && cmd("u", n)) { sfx("click"); renderArsenal(true); } }
  $("#arsenal").addEventListener("click", toggleArms); $("#fuse").addEventListener("click", (e) => { const b = e.target.closest("[data-u]"); if (b) setFuse(+b.dataset.u); }); $("#armsGrid").addEventListener("pointerover", (e) => { const b = e.target.closest("[data-w]"); if (b) tell(b.dataset.w); });
  $("#armsGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-w]"); if (!b || !cmd("w", b.dataset.w)) return; spot = null; turnG = 0; closeArms(); sfx("click"); renderArsenal(true); cv.focus({ preventScroll: true }); if (coarse && S.WEAPONS[b.dataset.w].k === "spot") toast("Tippe auf die Stelle in der Landschaft, dann auf Feuer."); });

  // ---------- the camera: whatever matters most right now ----------
  function follow(ms) {
    const W = T.W, c = scene.cam; if (look.drag && look.drag.moved || (look.free -= ms) > 0 && !(T.mine && (keysHeld.l || keysHeld.r || charging || sling && sling.p))) { c.fast = 14; return; } let x, y, z = 1, fast = 5; const w = W.worms[W.who], shot = W.look && W.things.find((o) => o.id === W.look);
    const moving = shot || W.things.find((o) => ["baz", "nade", "split", "ban", "bitban", "gott", "brand", "klav", "schaf", "super", "raket"].includes(o.k)); if (W.m === "drop" && shot) { x = shot.x; y = shot.y + 60; } else if (moving && W.m !== "go") { x = moving.x + (moving.vx || 0) * 9; y = moving.y + Math.max(-60, Math.min(60, (moving.vy || 0) * 8)); fast = 7; z = moving.k === "baz" || moving.k === "nade" ? 0.92 : 0.85; if (moving.k === "gott") z = 0.8; if (y < 330) { z *= clamp(1 - (330 - y) / 1500, 0.62, 1); y = 330 - (330 - y) * 0.62; } } // high up: from further away, so that the ground stays in the picture
    else if (W.m === "rest" || W.m === "count") { let best = null, v = 0; if (W.dying) best = W.worms[W.dying - 1]; else for (const q of W.worms) if (!q.gone) { const s = Math.hypot(q.vx, q.vy) + (q.hurt > 0 ? 3 : 0); if (s > v) { v = s; best = q; } } if (W.m === "count" && !W.dying && T.hurt) best = T.hurt; if (best) { x = best.x; y = best.y; } else if (T.eye) [x, y] = T.eye; fast = 4; }
    if (x === undefined && w && !w.gone) { x = w.x; y = w.y - 24; if (T.mine && W.m === "go" && !coarse && ptr.in && !kb.on && $("#arms").hidden) { const [vw, vh] = scene.view(), [a, b] = [(ptr.x / vw - 0.5) * 2, (ptr.y / vh - 0.5) * 2], q = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.35) / 0.65; x += q(a) * vw / 2 / c.z * 0.7; y += q(b) * vh / 2 / c.z * 0.6; } if (w.rope || w.jet) { fast = 8; z = 0.9; } } if (x === undefined) return; T.eye = [x, y]; c.tx = x; c.ty = y; c.tz = scene.base() * (look.zoom || 1) * z; c.fast = fast; }

  // ---------- the loop ----------
  const still = () => mode === "local" && (document.hidden || !$("#menu").hidden || !$("#settings").hidden || !!(window.Tutorial && Tutorial.held())); let pausedAt = 0;
  function wakeUp() { if (!raf && !document.hidden && T && !$("#game").hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }
  function run(ms) { // plays so much time
    const W = T.W, wait = next ? performance.now() - nextAt : 0, lag = !T.mine && V.stage === "turn" && !(V.players[V.cur] || {}).bot ? T.q.reduce((n, r) => n + r[0], 0) : 0; let rate = wait > 9000 ? 6 : wait > 4000 ? 2.5 : lag > 60 ? 2 : lag > 18 ? 1.25 : 1; if (next && wait > 500 && (T.mine || !T.q.length && !T.left && V.stage === "turn" && playing(W))) { load(next, next.n > T.n + 1); return; } /* how this turn went on is not known: straight to what is now */ acc += Math.min(ms, 250) * rate; let n = 0; while (acc >= 20 && n++ < 40) { acc -= 20; if (!one()) { acc = Math.min(acc, 20); break; } news(W); if (W.m === "count") { const h = W.worms.find((q) => q.hurt > 0); if (h) T.hurt = h; } else T.hurt = null; } if (W.m === "end" && next && scene.ready()) load(next); else if (W.m === "end" && !next && acc > 20) acc = 20; }
  function frame(now) {
    raf = 0; if ($("#game").hidden || !V || !T) return; const ms = lastT ? Math.min(400, now - lastT) : 16; lastT = now; if (!still() && scene.ready() && V.phase !== "roundEnd") run(ms); const W = T.W, w = W.worms[W.who], go = W.m === "go", act = w && !w.gone && go && !w.rope && !w.jet && !w.dig; if (V.phase !== "roundEnd" || !T.eye) follow(ms);
    const st = { names: coarse ? false : !hands() }; if (act && S.ready(W)) { const id = weapon(), k = S.WEAPONS[id].k, p = T.mine ? (sling ? (k === "charge" ? sling.p : 0) : charging ? power : 0) : T.charge / S.FULL, a = (T.mine && sling && sling.p ? sling.a : w.aim) / 4096 * Math.PI * 2, x = w.x, y = w.y - 3; if (k !== "spot" && k !== "drop") { st.aim = { x, y, a, p: Math.min(1, p), cross: true, col: cols[w.t] }; if (T.mine && k === "charge") st.aim.dots = path(W, x, y, a, p || 0.5, id); } if (T.mine && k === "spot") st.ghost = (c) => ghost(c, id, w); } if (V.phase === "roundEnd" && V.last && V.last.winners.length) st.happy = V.last.winners[0];
    scene.frame(ms / 1000, clamp(acc / 20, 0, 1), st); HEAR.frame(W, scene.cam, ms, still()); hud(); raf = requestAnimationFrame(frame); }
  function path(W, x, y, a, p, id) { const l = [], v = 2 + p * 14.2, g = Land.WORLDS[W.world].g, wd = S.WEAPONS[id].wind ? W.wind * 0.0007 : 0; let px = x + Math.cos(a) * 13, py = y + Math.sin(a) * 13, vx = Math.cos(a) * v, vy = Math.sin(a) * v; for (let i = 0; i < 26; i++) { vy += g; vx += wd; px += vx; py += vy; if (S.solid(W, px, py)) break; if (i % 2) l.push([px, py]); } return l; }
  function ghost(c, id, w) {
    if (!spot) return; const [x, y] = spot, t = performance.now() / 1000; c.save(); c.translate(x, y); if (id === "traeger") { const ok = S.girderFits(T.W, Math.round(x), Math.round(y), turnG); c.globalAlpha = 0.75; c.rotate(turnG * Math.PI / 8); A.beam(c, Land.GIRDER[0], Land.GIRDER[1]); A.C.box(c, -Land.GIRDER[0] / 2, -Land.GIRDER[1] / 2, Land.GIRDER[0], Land.GIRDER[1], 2); c.strokeStyle = ok ? "#5ee06a" : "#ff3b30"; c.lineWidth = 3; c.stroke(); c.restore(); c.setLineDash([8, 8]); c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2; A.C.ell(c, w.x, w.y, 300); c.stroke(); c.setLineDash([]); return; }
    if (id === "tele") { const ok = !S.hits(T.W, x, y, S.R + 1); c.globalAlpha = 0.6; A.worm(c, { i: w.i + w.t, col: cols[w.t], f: w.f, aim: 0, t }); c.globalAlpha = 1; A.C.ell(c, 0, 0, 24); c.strokeStyle = ok ? "#5fe0ff" : "#ff3b30"; c.lineWidth = 3; c.stroke(); } else { const r = 20 + Math.sin(t * 6) * 3; for (const [q, l] of [["#2b1d2e", 7], ["#ff4d42", 3.5]]) { A.C.ell(c, 0, 0, r); c.strokeStyle = q; c.lineWidth = l; c.stroke(); A.line(c, [-r - 9, 0, -r + 7, 0], q, l); A.line(c, [r + 9, 0, r - 7, 0], q, l); A.line(c, [0, -r - 9, 0, -r + 7], q, l); A.line(c, [0, r + 9, 0, r - 7], q, l); } } c.restore(); }
  // the numbers that change all the time
  const el = { clock: $("#clock"), wind: $("#wind"), pad: $("#pad") }, put = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }; let lowAt = -1;
  function hud() {
    const W = T.W, s = V.phase !== "play" ? "" : W.m === "go" ? Math.ceil(W.left / S.HZ) : W.m === "back" ? Math.max(0, Math.ceil(W.left / S.HZ)) : ""; put(el.clock, s === "" ? "·" : String(s)); const low = W.m === "go" && s <= 5; if (el.clock._l !== low) { el.clock._l = low; el.clock.classList.toggle("low", low); } if (low && T.mine && s !== lowAt && s > 0 && !W.hold) sfx("low"); lowAt = s; const wd = W.wind / 100; if (el.wind._w !== wd) { el.wind._w = wd; el.wind.style.setProperty("--w", Math.abs(wd)); el.wind.classList.toggle("l", wd < 0); el.wind.setAttribute("aria-label", `Wind ${Math.abs(W.wind)} nach ${wd < 0 ? "links" : "rechts"}`); }
    const hp = W.worms.map((w) => (w.gone ? 0 : w.hp)).join(); if (hud.hp !== hp + V.n) { hud.hp = hp + V.n; V.players.forEach((p, i) => { const u = document.querySelector(`#plates [data-seat="${i}"] u`); if (u) u.style.setProperty("--h", health(i)); }); } const w = W.worms[W.who], h = hands(), fly = h && w && (w.rope || w.jet), key = `${h}|${!!fly}|${!!(w && w.rope)}`; if (hud.pad !== key) { hud.pad = key; el.pad.hidden = !h; $("#game").classList.toggle("handson", h && coarse); $("#tUp").hidden = !fly; $("#tDown").hidden = !(w && w.rope); $("#tJump").hidden = !!fly; } renderArsenal(); renderDock(); }
  const health = (i) => { const l = T.W.worms.filter((w) => w.t === i); return clamp(l.reduce((n, w) => n + (w.gone ? 0 : w.hp), 0) / (l.length * G.HP), 0, 1); };

  // ---------- actions ----------
  function doAct(a) { if (mode === "local") { const res = G.act(L, 0, a); if (!res.ok) { toast(res.error); sfx("bad"); return false; } saveLocal(); handleEvents(res.events); took(G.view(L, 0)); render(); return true; } if (mode === "online") { if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; } return true; } return false; }
  function saveLocal() { L.savedAt = pausedAt || Date.now(); store.set(K.local, L); }
  function handleEvents(events) { for (const ev of events || []) { const p = V && V.players[ev.pi], me = V && ev.pi === V.me; if (ev.t === "skip" && p) toast(me ? "Dein Zug wurde übersprungen." : `${p.name} wird übersprungen.`); else if (ev.t === "giveup" && p) toast(me ? "Du hast aufgegeben." : `${p.name} gibt auf.`); } } // turn, film, runs and end show themselves in the world
  function localTick() { if (mode !== "local" || !L) return; if (still()) { if (!pausedAt) pausedAt = Date.now(); return; } if (pausedAt) { G.shift(L, Date.now() - pausedAt); pausedAt = 0; } if (L.phase !== "play" || !T) return; if (T.n !== L.n && L.stage === "turn") return; let ev = G.tick(L); if (!ev.length) { const p = G.botPlan(L); if (p && !next && T.n === L.n && scene.ready() && Date.now() - L.t0 > p.delay) { const a = G.botMove(L, p.pi), r = a ? G.act(L, p.pi, a) : null; ev = r && r.ok ? r.events : []; } } if (ev.length) { saveLocal(); handleEvents(ev); took(G.view(L, 0)); render(); } }
  setInterval(localTick, 90); setInterval(() => { if (document.hidden && mode === "online" && T && T.mine && !T.q.length) run(500); }, 500); // my own turn goes on while the page is hidden: the others wait
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wakeUp(); });

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; } function reset() { T = null; next = null; HEAR.off(); $("#title").classList.remove("show"); $("#arms").hidden = true; keysHeld.l = keysHeld.r = keysHeld.u = keysHeld.d = false; charging = false; sling = null; hud.hp = hud.pad = ""; armsKey = ""; }
  function layout() { const a = $("#arena"); if (a.clientWidth && a.clientHeight) scene.size(a.clientWidth, a.clientHeight); } if (window.ResizeObserver) new ResizeObserver(layout).observe($("#arena")); else addEventListener("resize", layout);
  function render() {
    if (mode === "local" && L) { showScreen("game"); if (!T || L.n > (next || T).n || L.uid !== T.rid) took(G.view(L, 0)); renderGame(); } // the engine may be ahead of the picture
    else if (mode === "online" && R) { const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby); if (!waiting) watching = false; if (!R.view || waiting && !watching) { reset(); V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; } else { showScreen("game"); if (!T) took(R.view); renderGame(); } }
    else { reset(); V = null; $("#roundEnd").hidden = true; showScreen("home"); renderHome(); } UI.update(); }
  function plateHTML(i) { const p = V.players[i], members = mode === "online" && R ? R.members : null, away = members && members[i] && !members[i].online, h = T ? health(i) : 1, cls = ["plate", V.cur === i ? "cur" : "", away ? "away" : "", p.out || !h ? "outp" : ""].filter(Boolean).join(" "); return `<div class="${cls}" data-seat="${i}" style="--c:${cols[i] || colorOf(i)}"><span class="pav" aria-hidden="true">${p.avatar}</span><span class="pinfo"><span class="pname">${i === V.me ? "Du" : esc(p.name)}</span>${away ? '<span class="pmeta">offline</span>' : `<span class="bar" role="img" aria-label="${Math.round(h * 100)} Prozent Leben"><u style="--h:${h}"></u></span>`}</span></div>`; }
  let dockKey = ""; function renderDock() {
    const W = T && T.W, me = V.me >= 0, w = W && W.worms[W.who]; let who = "", hint = "", my = false; if (V.phase === "roundEnd") who = "Runde vorbei"; else if (T && T.mine && W.m !== "end") { my = W.m === "go"; const tips = store.get(K.tips) || 0; if (W.m === "drop") { who = "Eine Kiste kommt"; } else if (my) { who = W.pet ? "Noch einmal Feuer zum Zünden" : w.rope ? "Schwing dich!" : w.jet ? "Flieg!" : W.shots ? "Noch ein Schuss" : "Du bist dran"; if (tips < 4 && !W.used) hint = coarse ? "Vom Wurm nach hinten ziehen und loslassen." : "A und D laufen, W springt. Maus zielt, gedrückt halten und loslassen."; if (weapon() === "traeger" && !W.used) hint = coarse ? "Tippe auf die Stelle, Feuer setzt ihn." : "Mausrad dreht, Klick setzt."; else if (weapon() === "super" && W.pet) hint = "Links und rechts lenkt."; } else who = W.m === "back" ? (W.pet ? "Noch einmal Feuer zum Zünden" : "In Deckung!") : "Mal sehen …"; }
    else if (!me) { who = V.cur >= 0 ? `${V.players[V.cur].name} spielt` : ""; hint = "Du schaust zu."; } else if (V.cur >= 0) { who = V.cur === V.me ? "Dein Zug" : `${V.players[V.cur].name} spielt`; } const key = who + hint + my + V.phase + peek; if (key === dockKey) return; dockKey = key; $("#whoName").textContent = who; $("#whoHint").textContent = hint; $("#whoHint").hidden = !hint; $("#dock").classList.toggle("myturn", my); $("#who").hidden = V.phase === "roundEnd" && peek; $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek); }
  let confettiFor = null; function renderGame() {
    if (!T) return; const now = V.players.map((_, i) => colorOf(i)); if (now.join() !== cols.join()) { cols = now; scene.show(T.W, cols, G.nameOf); } if (V.phase !== "roundEnd") peek = false; const plates = V.players.map((_, i) => plateHTML(i)).join(""); if (renderGame.plates !== plates) { renderGame.plates = plates; $("#plates").innerHTML = plates; $("#plates").classList.toggle("many", V.players.length > 3); } $("#reactBtn").hidden = mode !== "online"; dockKey = ""; renderDock(); renderArsenal(true); wakeUp(); const over = V.phase === "roundEnd"; $("#roundEnd").hidden = !over || peek;
    if (over) { if (!peek) renderRoundEnd(); const k = `${V.rid}:${V.last.winners.join(",")}`; if (confettiFor !== k) { confettiFor = k; record(k); HEAR.end(); if (V.last.winners.includes(V.me)) { sfx("win"); setTimeout(() => confetti(), 400); } } } }
  function renderRoundEnd() {
    const last = V.last, w = last.winners, mine = w.includes(V.me), order = V.players.map((_, i) => i).sort((a, b) => last.places[a] - last.places[b]); $("#reLabel").textContent = "Spiel vorbei"; $("#reTitle").textContent = !w.length ? "Niemand hat überlebt" : mine ? "Du gewinnst!" : `${V.players[w[0]].name} gewinnt!`; const left = w.length ? T.W.worms.filter((q) => q.t === w[0] && !q.gone) : []; $("#reText").textContent = left.length ? `${left.map((q) => G.nameOf(q.t, q.i)).join(" und ")} ${left.length > 1 ? "stehen" : "steht"} noch.` : "Alle Würmer sind weg.";
    $("#reBoard").innerHTML = `<div class="topcol"><ol class="rank" id="reScores">${order.map((i) => { const p = V.players[i]; return `<li data-seat="${i}" class="${last.places[i] === 1 ? "first" : ""}${w.includes(i) ? " win" : ""}"><span class="no">${last.places[i]}</span><span class="av" aria-hidden="true">${p.avatar}<i class="dot" style="--c:${cols[i]}"></i></span><span class="nm"><b>${i === V.me ? "Du" : esc(p.name)}</b><span>${p.out ? "aufgegeben" : `${p.kills} ${p.kills === 1 ? "Wurm" : "Würmer"} erledigt`}</span></span><span class="sum"><b>${p.dmg}</b><small>Schaden</small></span></li>`; }).join("")}</ol></div>`; UI.roundEndFooter({ over: true, next: "Nochmal" }); }
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });
  const profile = Spieleabend.profile; function record(key) { const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot); if (i < 0) return; profile.result("wuermer", key, { won: V.last.winners.includes(i), draw: !V.last.winners.length, online: mode === "online" }); }

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) { const host = pi >= 0 ? document.querySelector(`#plates [data-seat="${pi}"]`) : $("#dock"); if (!host) return; const b = document.createElement("span"); b.className = "bubble" + (e.length > 3 ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e; showBubble(host, b); setTimeout(() => b.remove(), 2800); sfx("pop"); }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; }); $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); }); document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  const segHTML = (list, cur) => list.map(([v, a]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${a}</button>`).join("");
  function renderHome() { LOOK.render(); for (const k of Object.keys(SET)) $(`#${k}Local`).innerHTML = segHTML(SET[k][0], own[k]); const s = store.get(K.local); HOME.resume(s && s.players && s.phase === "play" ? `${Land.WORLDS[s.world] ? Land.WORLDS[s.world].n : ""} · Zug ${s.n}` : ""); HOME.render(); }

  // ---------- waiting room and menu: shared (room-ui.js), plus this game's own parts ----------
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server, watching: (v) => (v === undefined ? watching : (watching = v)), onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } }, joined() { mode = "online"; wake(); T = null; }, msg(m) { if (m.t === "i") relay(m); else if (m.t === "off" && T && m.n === T.n) resync(); }, // presses of others; mine did not fit
      room(m) { const meM = m.members[m.you], waiting = !!(m.view && meM && meM.lobby) && !watching; R = m; mode = "online"; if (m.view && !waiting) { if (V) handleEvents(m.events); took(m.view); } render(); }, react(m) { bubble(m.pi, m.e, m.name); }, left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name), toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "wuermer",
    // only from V: scripts/sim-games.js runs this line on its own
    early: (V) => ({ part: Math.max(0.02, Math.min(0.95, 1 - V.players.reduce((n, p) => n + p.hp, 0) / (V.W.worms.length * 100) + V.W.turns * 0.01)), score: V.players.map((p) => (p.out ? -1 : p.hp)), show: (i) => V.players[i].hp + " Leben" }),
    renderSettings(host) { for (const id of Object.keys(SET)) { const e = $(`#${id}Online`), k = R[id] + ":" + host; if (e.dataset.k !== k) { e.dataset.k = k; e.innerHTML = segHTML(SET[id][0], R[id]); for (const b of e.children) b.disabled = !host; } } },
    menu: {
      open() { LOOK.render(); $("#optMusic").checked = store.get(K.music) !== false; if (V) { const l = V.players.map((_, i) => i).sort((a, b) => (T ? health(b) - health(a) : 0)); $("#menuScores").innerHTML = l.map((i) => `<li data-seat="${i}"><span>${avi(V.players[i].avatar)}${esc(V.players[i].name)}<small>${V.players[i].dmg} Schaden</small></span><b>${T ? Math.round(health(i) * 100) : 100} %</b></li>`).join(""); } $("#menuRules").textContent = V ? `${Land.WORLDS[V.world].n}, ${V.secs} Sekunden pro Zug, Runde ${V.W.round + 1}.` : ""; },
      local(box) { box.append(UI.armed("Neu starten", () => { L.round--; G.startRound(L); pausedAt = 0; peek = false; saveLocal(); T = null; took(G.view(L, 0)); render(); }), UI.endGame(() => { store.del(K.local); L = null; mode = null; render(); })); },
      player(box) { if (!V || V.phase !== "play" || V.me < 0 || V.players[V.me].out) return; box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } }))); },
      skip: (v) => v.phase === "play" && v.stage === "turn" && v.cur !== v.me
    }
  });
  function wsSend(m) { return UI.send(m); }
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "optMusic") store.set(K.music, e.target.checked); });

  // ---------- start screen ----------
  for (const k of Object.keys(SET)) { const val = (b) => SET[k][1](b.dataset.v); $(`#${k}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [k]: val(b) }); }); $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { own[k] = val(b); store.set(K[k], own[k]); renderHome(); } }); }
  function startLocal(state) { L = state; mode = "local"; peek = false; watching = false; reset(); V = null; if (L.savedAt) G.shift(L, Date.now() - L.savedAt); pausedAt = 0; saveLocal(); store.set(K.tips, (store.get(K.tips) || 0) + 1); took(G.view(L, 0)); render(); wake(); }
  $("#startLocal").addEventListener("click", () => { const { names, bots } = HOME.roster(), list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar })); startLocal(G.newGame(list, own.land, own.each, own.secs, own.arms, own.level)); });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (!s) return render(); startLocal(s); });
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); }); $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => { if (mode === "local") { store.del(K.local); L = null; mode = null; render(); } else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); } else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" }); else wsSend({ t: "end" }); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && mode) wake(); }); if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode(); layout(); render(); if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("wuermer-server", "wuermer").then((info) => { if (info) { server = Object.assign(server || {}, info); serverState = "ok"; } else if (serverState !== "ok") serverState = "none"; render(); });
  if (/[?&]debug=1/.test(location.search)) window.__w = { get T() { return T; }, get V() { return V; }, get L() { return L; }, S, scene, G, cmd, next: () => next };
})();
