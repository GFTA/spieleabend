// The player profile, shared by every game and the start page: name, avatar, colour, the
// settings that should follow the player into every game (table design, sound, volume,
// less motion, high contrast, vibration, notifications) and the per-game statistics. It lives in one
// cookie for .cool-kidz.net (so all game subdomains see the same profile) with a localStorage
// copy as fallback; the newer of the two wins.
(function () {
  "use strict";
  const A = window.SAAvatars;
  const COOKIE = "sa_profile", LS = "spieleabend.profile";
  const DOMAIN = /(^|\.)cool-kidz\.net$/.test(location.hostname) ? "; Domain=.cool-kidz.net" : "";
  const PR = window.SAProgress; // levels, XP, coins, cosmetics (progress.js); everything below works without it too
  const LOOK = "sa_look", LOOK_LS = "spieleabend.look";
  const listeners = [], resultListeners = [];
  const int = (x) => Math.max(0, Math.floor(+x) || 0);

  // settings that travel with the player: table design, sound on/off, volume 0-100, less motion,
  // high contrast, vibration, notifications. A key that is missing means "not chosen yet".
  function cleanPrefs(x) {
    const o = {};
    if (!x || typeof x !== "object") return o;
    if (typeof x.table === "string" && /^[a-z]{2,12}$/.test(x.table)) o.table = x.table;
    if (typeof x.sound === "boolean") o.sound = x.sound;
    if (x.vol != null && Number.isFinite(+x.vol)) o.vol = Math.min(100, Math.max(0, Math.round(+x.vol)));
    if (typeof x.motion === "boolean") o.motion = x.motion;
    if (typeof x.contrast === "boolean") o.contrast = x.contrast;
    if (typeof x.cb === "boolean") o.cb = x.cb; // colour-blind mode: safe palette and shapes next to colours
    if (typeof x.notify === "boolean") o.notify = x.notify;
    if (typeof x.haptic === "boolean") o.haptic = x.haptic;
    return o;
  }

  function clean(p) {
    const o = { v: 1, name: "", av: "", col: "", u: 0, pf: {}, stats: {} };
    if (!p || typeof p !== "object") return o;
    o.pf = cleanPrefs(p.pf);
    o.name = String(p.name || "").slice(0, 18);
    o.av = A.upgrade(p.av);
    o.col = A.isColor(p.col) ? p.col : "";
    o.u = +p.u || 0;
    const ft = p.feats && typeof p.feats === "object" ? Object.keys(p.feats).filter((k) => /^[a-z0-9]{2,16}$/.test(k) && p.feats[k]).slice(0, 40) : [];
    if (ft.length) o.feats = Object.fromEntries(ft.map((k) => [k, 1]));
    const st = p.stats && typeof p.stats === "object" ? p.stats : {};
    for (const g of Object.keys(st)) {
      const s = st[g];
      if (!/^[a-z0-9]{2,20}$/.test(g) || !s || typeof s !== "object") continue;
      // g games, w wins, d draws, cs current win streak, bs best streak, og/ow online games/wins, k last result key, i legacy imported
      o.stats[g] = { g: int(s.g), w: int(s.w), d: int(s.d), cs: int(s.cs), bs: int(s.bs), og: int(s.og), ow: int(s.ow), k: String(s.k || "").slice(0, 40), i: s.i ? 1 : 0 };
    }
    return o;
  }
  function fromCookie() {
    try {
      const c = document.cookie.split("; ").find((x) => x.startsWith(COOKIE + "="));
      return c ? JSON.parse(decodeURIComponent(c.slice(COOKIE.length + 1))) : null;
    } catch (e) { return null; }
  }
  function fromStorage() { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { return null; } }
  function load() {
    const a = clean(fromCookie()), b = clean(fromStorage()), win = b.u > a.u ? b : a, other = win === a ? b : a;
    // a cookie that had to drop the result keys to fit: take them back from the copy of the same state
    if (other.u === win.u) for (const g of Object.keys(win.stats)) if (!win.stats[g].k && other.stats[g] && other.stats[g].g === win.stats[g].g) win.stats[g].k = other.stats[g].k;
    return win;
  }
  function save(p) {
    p.u = Date.now();
    const json = JSON.stringify(p);
    try { localStorage.setItem(LS, json); } catch (e) {}
    // a cookie holds about 4 KB: with many games played, leave the result keys and the zeros out of it (clean() fills them in, the localStorage copy keeps the keys)
    let enc = encodeURIComponent(json);
    if (enc.length > 3600) {
      const slim = JSON.parse(json);
      for (const g of Object.keys(slim.stats)) slim.stats[g] = Object.fromEntries(Object.entries(slim.stats[g]).filter(([k, v]) => k !== "k" && v));
      enc = encodeURIComponent(JSON.stringify(slim));
    }
    try { document.cookie = `${COOKIE}=${enc}; Path=/; Max-Age=157680000; SameSite=Lax${DOMAIN}${location.protocol === "https:" ? "; Secure" : ""}`; } catch (e) {}
    for (const f of listeners) try { f(p); } catch (e) {}
  }

  // What was played lately (separate from the profile so its backup code stays small): the last
  // results, minutes played per game and the days with a game. One short cookie string
  // "history_minutes_days": history entries "game.w|l|d.minute36" joined by "~".
  const ACT = "sa_act", ACT_LS = "spieleabend.act", HIST_MAX = 40, DAYS_MAX = 60;
  const dayNo = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 864e5);
  function rawAct() {
    let raw = "";
    try { const c = document.cookie.split("; ").find((x) => x.startsWith(ACT + "=")); if (c) raw = decodeURIComponent(c.slice(ACT.length + 1)); } catch (e) {}
    if (!raw) try { raw = localStorage.getItem(ACT_LS) || ""; } catch (e) {}
    return raw;
  }
  function readAct(raw = rawAct()) {
    const [h = "", p = "", d = ""] = raw.split("_"), o = { h: [], p: {}, d: [] };
    for (const e of h.split("~")) {
      const m = /^([a-z0-9]{2,20})\.([wld])\.([0-9a-z]{1,8})$/.exec(e);
      if (m) o.h.push({ game: m[1], res: m[2], at: parseInt(m[3], 36) * 60000 });
    }
    for (const e of p.split("~")) { const m = /^([a-z0-9]{2,20})\.(\d{1,7})$/.exec(e); if (m) o.p[m[1]] = +m[2]; }
    for (const e of d.split("~")) { const n = parseInt(e, 36); if (n > 0) o.d.push(n); }
    return o;
  }
  function packAct(o) {
    o.h = o.h.slice(-HIST_MAX); o.d = [...new Set(o.d)].sort((a, b) => a - b).slice(-DAYS_MAX);
    return [o.h.map((e) => `${e.game}.${e.res}.${Math.floor(e.at / 60000).toString(36)}`).join("~"), Object.entries(o.p).map(([g, m]) => `${g}.${m}`).join("~"), o.d.map((n) => n.toString(36)).join("~")].join("_");
  }
  function writeAct(o) {
    const raw = packAct(o);
    try { localStorage.setItem(ACT_LS, raw); } catch (e) {}
    try { document.cookie = `${ACT}=${encodeURIComponent(raw)}; Path=/; Max-Age=157680000; SameSite=Lax${DOMAIN}${location.protocol === "https:" ? "; Secure" : ""}`; } catch (e) {}
    syncSoon();
  }
  function activity() {
    const o = readAct(), today = dayNo(), have = new Set(o.d);
    let streak = 0;
    for (let n = have.has(today) ? today : today - 1; have.has(n); n--) streak++;
    return { history: o.h.slice().reverse(), play: o.p, days: o.d, playedToday: have.has(today), streak };
  }
  // the rooms this browser sits in, for the start page's "back to your game": cookie "game.CODE.minute36" joined by "~"
  const ROOMS = "sa_rooms", ROOM_TTL = 6 * 3600 * 1000;
  function readRooms() {
    let raw = "";
    try { const c = document.cookie.split("; ").find((x) => x.startsWith(ROOMS + "=")); if (c) raw = decodeURIComponent(c.slice(ROOMS.length + 1)); } catch (e) {}
    const out = {};
    for (const e of raw.split("~")) {
      const m = /^([a-z0-9]{2,20})\.([A-Z]{4})\.([0-9a-z]{1,8})$/.exec(e), at = m ? parseInt(m[3], 36) * 60000 : 0;
      if (m && Date.now() - at < ROOM_TTL) out[m[1]] = { code: m[2], at };
    }
    return out;
  }
  function setRoom(game, code) {
    if (!/^[a-z0-9]{2,20}$/.test(game)) return;
    const o = readRooms();
    if (code && /^[A-Z]{4}$/.test(code)) { if (o[game] && o[game].code === code && Date.now() - o[game].at < 600000) return; o[game] = { code, at: Date.now() }; }
    else if (o[game]) delete o[game]; else return;
    const raw = Object.entries(o).map(([g, r]) => `${g}.${r.code}.${Math.floor(r.at / 60000).toString(36)}`).join("~");
    try { document.cookie = `${ROOMS}=${encodeURIComponent(raw)}; Path=/; Max-Age=${raw ? 21600 : 0}; SameSite=Lax${DOMAIN}${location.protocol === "https:" ? "; Secure" : ""}`; } catch (e) {}
  }

  // ---- level, XP, coins and cosmetics: its own cookie "sa_look" (the profile cookie is nearly full already) ----
  function lookCookie() { try { const c = document.cookie.split("; ").find((x) => x.startsWith(LOOK + "=")); return c ? JSON.parse(decodeURIComponent(c.slice(LOOK.length + 1))) : null; } catch (e) { return null; } }
  function lookStorage() { try { return JSON.parse(localStorage.getItem(LOOK_LS) || "null"); } catch (e) { return null; } }
  // the newer copy wins; nothing yet (first visit with levels): worked out from the old statistics, once
  function loadLook() {
    if (!PR) return null;
    const a = lookCookie(), b = lookStorage(), raw = [a, b].filter(Boolean).sort((x, y) => (+y.u || 0) - (+x.u || 0))[0];
    return raw ? PR.clean(raw) : null;
  }
  function saveLook(st) {
    st.u = Date.now();
    const json = JSON.stringify(st);
    try { localStorage.setItem(LOOK_LS, json); } catch (e) {}
    // a cookie holds about 4 KB: a long list of items goes into it in a shorter spelling (clean() reads both)
    let enc = encodeURIComponent(json);
    if (enc.length > 3600) enc = encodeURIComponent(JSON.stringify(Object.assign({}, st, { bought: PR.packBought(st.bought) })));
    try { document.cookie = `${LOOK}=${enc}; Path=/; Max-Age=157680000; SameSite=Lax${DOMAIN}${location.protocol === "https:" ? "; Secure" : ""}`; } catch (e) {}
    for (const f of listeners) try { f(load()); } catch (e) {}
  }
  function ensureLook() {
    let st = loadLook();
    if (!st) { st = PR.migrate(clean(load()).stats, PR.newSeed()); saveLook(st); }
    return st;
  }

  function update(fn) { const p = load(); fn(p); save(p); return p; }

  // ---- the same profile on several devices (start/sync.js keeps it) ----
  // Kept here: { id, key, rev, base, pend, dev, at }. base = the state both sides last agreed on, so what this device did since then can be added to
  // what others did (three-way). pend = pushes without an answer yet (the page may close first): each has a number, and the server names the
  // last one it took, so nothing is ever added twice, also with several tabs open. Without a connection everything works on as before.
  const SYNC_LS = "spieleabend.sync", applyListeners = [];
  let syncTimer = 0, syncBusy = null, syncAgain = false, joined = null;
  const readSync = () => { try { const s = JSON.parse(localStorage.getItem(SYNC_LS) || "null"); return s && s.id && s.key ? s : null; } catch (e) { return null; } };
  const writeSync = (s) => { try { if (s) localStorage.setItem(SYNC_LS, JSON.stringify(s)); else localStorage.removeItem(SYNC_LS); } catch (e) {} };
  const snap = () => ({ p: load(), lk: PR ? ensureLook() : null, act: rawAct() });
  const cleanSnap = (d) => ({ p: clean(d && d.p), lk: PR && d && d.lk ? PR.clean(d.lk) : null, act: packAct(readAct(typeof (d && d.act) === "string" ? d.act.slice(0, 6000) : "")) });
  // the same content gives the same text, whatever the order of the keys and whenever it was written
  const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().filter((k) => k !== "u").map((k) => [k, sorted(x[k])])) : x);
  const sign = (d) => JSON.stringify(sorted(cleanSnap(d)));
  function mergeSnap(b, l, r) {
    const newer = l.p.u > r.p.u, pick = PR.choose, plus = (x, y, z) => Math.max(0, int(y) + int(z) - int(x));
    const p = clean(r.p), S = (o, g) => o.stats[g] || clean({ stats: { [g]: {} } }).stats[g];
    for (const k of ["name", "av", "col"]) p[k] = pick(b.p[k], l.p[k], r.p[k], newer);
    for (const k of new Set([...Object.keys(r.p.pf), ...Object.keys(l.p.pf)])) { const v = pick(b.p.pf[k], l.p.pf[k], r.p.pf[k], newer); if (v === undefined) delete p.pf[k]; else p.pf[k] = v; }
    // what both have or one added; what one of them took away stays away
    const both = (B, L, R) => [...new Set(R.concat(L))].filter((x) => (L.includes(x) && R.includes(x)) || !B.includes(x));
    const ft = both(Object.keys(b.p.feats || {}), Object.keys(l.p.feats || {}), Object.keys(r.p.feats || {}));
    if (ft.length) p.feats = Object.fromEntries(ft.map((k) => [k, 1])); else delete p.feats;
    for (const g of new Set([...Object.keys(r.p.stats), ...Object.keys(l.p.stats)])) {
      const B = S(b.p, g), L = S(l.p, g), R = S(r.p, g), o = {};
      for (const k of ["g", "w", "d", "og", "ow"]) o[k] = plus(B[k], L[k], R[k]);
      for (const k of ["cs", "k"]) o[k] = pick(B[k], L[k], R[k], newer);
      o.bs = l.p.stats[g] && r.p.stats[g] ? Math.max(L.bs, R.bs) : L.bs + R.bs; o.i = L.i || R.i ? 1 : 0;
      if (o.g || o.k) p.stats[g] = o; else delete p.stats[g];
    }
    const A = [b, l, r].map((x) => readAct(x.act)), line = (e) => `${e.game}.${e.res}.${e.at}`, all = new Map([...A[1].h, ...A[2].h].map((e) => [line(e), e]));
    const act = { h: both(...A.map((a) => a.h.map(line))).map((x) => all.get(x)).sort((x, y) => x.at - y.at), p: {}, d: both(...A.map((a) => a.d)) };
    for (const g of new Set([...Object.keys(A[2].p), ...Object.keys(A[1].p)])) { const m = plus(A[0].p[g], A[1].p[g], A[2].p[g]); if (m) act.p[g] = m; }
    return { p, lk: l.lk && r.lk ? PR.mergeLook(b.lk, l.lk, r.lk, window.SAAch && window.SAAch.xpOf) : r.lk || l.lk, act: packAct(act) };
  }
  function applySnap(d) {
    save(clean(d.p)); if (d.lk) saveLook(d.lk); writeAct(readAct(d.act));
    for (const f of applyListeners) try { f(); } catch (e) {}
  }
  // an answer of the server: it is only news when its number is higher than the one known (another tab may have been faster)
  function takeSync(res) {
    const s = readSync(); if (!s) return;
    if (Array.isArray(res.dev)) s.dev = res.dev;
    s.at = Date.now();
    if (!(res.rev > s.rev)) { writeSync(s); return; }
    const hit = s.pend.find((x) => x.n === res.n), before = snap();
    if (hit) s.base = hit.d;
    s.pend = []; s.rev = res.rev;
    if (!res.data) { writeSync(s); return; }
    const remote = cleanSnap(res.data), out = mergeSnap(cleanSnap(s.base), before, remote);
    s.base = remote; writeSync(s);
    if (sign(out) !== sign(before)) applySnap(out);
  }
  async function askSync(op, body) {
    let r, j = null;
    try { r = await fetch("/sync/" + op, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: op === "push", cache: "no-store" }); }
    catch (e) { throw Object.assign(new Error("Gerade keine Verbindung."), { net: true }); }
    try { j = await r.json(); } catch (e) { /* not our server */ }
    if (!r.ok || !j) throw Object.assign(new Error((j && j.error) || "Das klappt gerade nicht."), { status: r.status });
    return j;
  }
  // sends what is new here, or (force) asks what is new there; the server answers a push on an old state with the newest one, then merge and again
  async function syncOnce(force) {
    for (let i = 0; i < 4; i++) {
      const s = readSync(); if (!s || !PR) return;
      const mine = snap(), dirty = sign(mine) !== sign(s.base), who = { id: s.id, key: s.key, rev: s.rev };
      if (!dirty && !force) return;
      if (dirty) { const n = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); s.pend = s.pend.concat({ n, d: mine }).slice(-4); writeSync(s); Object.assign(who, { n, data: mine }); }
      let res;
      try { res = await askSync(dirty ? "push" : "pull", who); }
      catch (e) { if (e.status === 410) { const x = readSync(); if (x && x.key === s.key) writeSync(null); for (const f of applyListeners) try { f(); } catch (x2) {} } throw e; }
      takeSync(res);
      if (!res.stale && !(dirty === false && res.data)) return;
      force = false;
    }
  }
  function syncNow(force) {
    if (!readSync()) return Promise.resolve();
    clearTimeout(syncTimer);
    if (syncBusy) { syncAgain = true; return syncBusy; }
    return (syncBusy = syncOnce(force).catch((e) => { if (!e.net && e.status !== 410) console.warn("Abgleich:", e.message); }).then(() => { syncBusy = null; if (syncAgain) { syncAgain = false; syncSoon(); } }));
  }
  function syncSoon() { if (typeof setTimeout !== "function" || !readSync()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 1200); }
  const devKind = () => { const u = navigator.userAgent || ""; return /iPad|Tablet|Android(?!.*Mobile)/i.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "Tablet" : /Mobi|iPhone|Android/i.test(u) ? "Handy" : "Computer"; };
  const brief = (d) => { const c = cleanSnap(d); return { name: c.p.name, av: c.p.av, col: c.p.col, level: c.lk ? PR.levelOf(c.lk.xp).level : 1, coins: c.lk ? c.lk.coins : 0, games: Object.values(c.p.stats).reduce((n, s) => n + s.g, 0) }; };
  const sync = {
    // null = not connected, otherwise { dev: [{ id, k (kind), at, me }], at (last answer) }
    state() { const s = readSync(); return s ? { dev: s.dev || [], at: s.at || 0 } : null; },
    now: () => syncNow(true),
    // f() after something from another device came in, or this device was taken off
    onApply: (f) => applyListeners.push(f),
    // a code for one more device; the first call creates the store
    async code() {
      if (!readSync()) { const d = snap(), r = await askSync("create", { data: d, kind: devKind() }); writeSync({ id: r.id, key: r.key, rev: r.rev, base: d, pend: [], dev: r.dev, at: Date.now() }); }
      await syncNow();
      const s = readSync(); if (!s) throw new Error("Dieses Gerät ist nicht mehr verbunden.");
      return askSync("code", { id: s.id, key: s.key });
    },
    // with the code of another device: { there, here } = the two saved games to choose from; here is null when this device has nothing worth keeping
    async join(code) {
      if (readSync()) throw new Error("Dieses Gerät ist schon verbunden. Trenne es erst.");
      const r = await askSync("join", { code, kind: devKind() }), mine = snap(), b = brief(mine);
      joined = r;
      return { there: brief(r.data), here: b.games || (mine.lk && mine.lk.xp) ? b : null };
    },
    // the answer to it: true keeps this device's saved game (for all), false takes the other one, null backs out
    async keep(here) {
      const r = joined; joined = null; if (!r) return;
      if (here === null) { await askSync("leave", { id: r.id, key: r.key }).catch(() => {}); return; }
      const base = cleanSnap(r.data);
      writeSync({ id: r.id, key: r.key, rev: r.rev, base, pend: [], dev: r.dev, at: Date.now() });
      if (here) await syncNow(); else applySnap(base);
    },
    // without an id: this device. The saved game stays on it; the last device to go deletes the copy on the server
    async leave(dev) {
      const s = readSync(); if (!s) return;
      if (!dev) await syncNow();
      const r = await askSync("leave", { id: s.id, key: s.key, dev }).catch((e) => { if (e.status === 410 || !dev) return { dev: [] }; throw e; }); // leaving works without a connection too
      if (!dev || !r.dev.length) writeSync(null); else { const x = readSync(); if (x) { x.dev = r.dev; writeSync(x); } }
    }
  };
  if (typeof document !== "undefined" && document.addEventListener && typeof fetch === "function") {
    let last = 0;
    const look = () => { if (Date.now() - last > 5000) { last = Date.now(); syncNow(true); } };
    look();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") look(); else syncNow(); });
    window.addEventListener("pagehide", () => syncNow());
    window.addEventListener("online", look);
  }

  listeners.push(syncSoon);

  window.SAProfile = {
    get: load,
    sync,
    onChange: (f) => listeners.push(f),
    // called after every game that was counted, with { game, xp, parts: [{ why, xp }], level, levelUps }: the kit shows "+55 XP" and level-ups after the game
    onResult: (f) => resultListeners.push(f),
    // patch: any of { name, av, col }; invalid values are ignored
    set(patch) {
      return update((p) => {
        if (patch.name != null) p.name = String(patch.name).slice(0, 18);
        if (patch.av != null && A.AVATARS.includes(patch.av)) p.av = patch.av;
        if (patch.col != null && (patch.col === "" || A.isColor(patch.col))) p.col = patch.col;
      });
    },
    // the settings that follow the player (see cleanPrefs): only what was chosen
    prefs() { return Object.assign({}, load().pf); },
    // patch: any of { table, sound, vol, motion, contrast, cb, notify, haptic }; invalid values are ignored, null forgets a choice
    setPrefs(patch) {
      return update((p) => {
        const ok = cleanPrefs(patch), next = Object.assign({}, p.pf);
        for (const k of Object.keys(patch || {})) { if (patch[k] === null) delete next[k]; else if (k in ok) next[k] = ok[k]; }
        p.pf = cleanPrefs(next);
      });
    },
    // one finished game (or round, as the game counts it); the same key twice is ignored (page reloads)
    result(game, key, { won, draw, online, place, players } = {}) {
      if (!/^[a-z0-9]{2,20}$/.test(game)) return false;
      let counted = false;
      const before = PR ? ensureLook() : null; // before the statistics change, so old games are not counted twice
      update((p) => {
        const s = p.stats[game] || (p.stats[game] = clean({ stats: { [game]: {} } }).stats[game]);
        key = String(key == null ? "" : key).slice(0, 40);
        if (key && s.k === key) return;
        counted = true;
        s.k = key;
        s.g++;
        if (online) s.og++;
        if (won) { s.w++; s.cs++; s.bs = Math.max(s.bs, s.cs); if (online) s.ow++; }
        else if (draw) s.d++;
        else s.cs = 0;
      });
      if (counted && PR) { // XP for the game, once (the result key above already ruled out a repeat)
        const r = PR.award(before, { won, draw, online, place, players }, { day: dayNo(), streak: activity().streak });
        saveLook(r.st);
        const info = { game, won: !!won, draw: !!draw, online: !!online, key: String(key == null ? "" : key).slice(0, 40), xp: r.xp, parts: r.parts, level: PR.levelOf(r.st.xp), levelUps: r.levelUps };
        for (const f of resultListeners) try { f(info); } catch (e) {}
      }
      if (counted) { const a = readAct(); a.h.push({ game, res: won ? "w" : draw ? "d" : "l", at: Date.now() }); a.d.push(dayNo()); writeAct(a); }
      return counted;
    },
    // a game that was ended before its end: XP for the part that was played (0..1), nothing in the statistics. rid = the game's own number, the
    // start of every result key: a game that already counted (or was ended early before) gives nothing. Returns the info or null.
    early(game, rid, { part, won, draw, online } = {}) {
      if (!PR || !/^[a-z0-9]{2,20}$/.test(game) || !(part > 0)) return null;
      const before = ensureLook();
      let counted = false;
      update((p) => {
        const s = p.stats[game] || (p.stats[game] = clean({ stats: { [game]: {} } }).stats[game]);
        if (String(s.k || "").split(":")[0] === String(rid)) return;
        s.k = `${rid}:early`; counted = true;
      });
      if (!counted) return null;
      const r = PR.award(before, { won, draw, online, part: Math.min(0.99, part) }, { day: dayNo(), streak: activity().streak });
      saveLook(r.st);
      const info = { game, early: true, won: false, draw: false, online: !!online, xp: r.xp, parts: r.parts, level: PR.levelOf(r.st.xp), levelUps: r.levelUps };
      for (const f of resultListeners) try { f(info); } catch (e) {}
      return info;
    },
    // something special done in a game: true only the first time
    feat(id) {
      if (!/^[a-z0-9]{2,16}$/.test(id) || (load().feats || {})[id]) return false;
      update((p) => { p.feats = Object.assign({}, p.feats, { [id]: 1 }); });
      return true;
    },
    activity,
    rooms: readRooms,
    setRoom,
    // minutes spent in a game (the kit counts the visible time of a game page)
    addPlay(game, minutes) {
      if (!/^[a-z0-9]{2,20}$/.test(game) || !(minutes > 0)) return;
      const a = readAct();
      a.p[game] = Math.min(9999999, (a.p[game] || 0) + Math.round(minutes));
      a.d.push(dayNo());
      writeAct(a);
    },
    // old per-game "Bilanz" of this browser: add {rounds, wins} once
    importLegacy(game, { rounds, wins }) {
      const p0 = load();
      if (!/^[a-z0-9]{2,20}$/.test(game) || (p0.stats[game] && p0.stats[game].i) || !(rounds > 0)) return;
      update((p) => {
        const s = p.stats[game] || (p.stats[game] = clean({ stats: { [game]: {} } }).stats[game]);
        s.g += int(rounds); s.w += Math.min(int(wins), int(rounds)); s.i = 1;
      });
    },
    // one game's statistics, or (without argument) all of them and the Meisterstücke
    reset(game) { if (!game) writeAct({ h: [], p: {}, d: [] }); return update((p) => { if (game) delete p.stats[game]; else { p.stats = {}; delete p.feats; } }); },
    // a profile taken from a backup code (see profile.html): everything is validated again; returns the new profile or null
    importAll(obj) {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
      const c = clean(obj);
      if (!c.name && !c.av && !Object.keys(c.stats).length && !Object.keys(c.pf).length) return null;
      if (PR && obj.lk && typeof obj.lk === "object") { const lk = PR.clean(obj.lk), cur = loadLook(); if (!cur || lk.xp >= cur.xp) saveLook(lk); } // a backup never takes level away
      return update((p) => { Object.assign(p, c); });
    },
    // ---- level, XP, coins, cosmetics (see progress.js) ----
    // the whole state, or null when progress.js is not on the page
    look() { return PR ? ensureLook() : null; },
    // level, XP bar and what is owned: { level, into, need, toNext, pct, xp, coins, owned }
    level() { if (!PR) return null; const st = ensureLook(); return Object.assign(PR.levelOf(st.xp), { xp: st.xp, coins: st.coins, owned: PR.owned(st) }); },
    // the level the player has not been shown yet (window after the game), or 0; ackLevel() marks it as seen
    pendingLevel() { if (!PR) return 0; const st = ensureLook(), lv = PR.levelOf(st.xp).level; return lv > st.sl ? lv : 0; },
    ackLevel() { if (!PR) return; const st = ensureLook(), lv = PR.levelOf(st.xp).level; if (st.sl !== lv) { st.sl = lv; saveLook(st); } },
    // one free texture (levels 10, 20 ...): pickTexture("die", "ice")
    pickTexture(type, id) { if (!PR) return { ok: false }; const r = PR.pick(ensureLook(), type, id); if (r.ok) saveLook(r.st); return r; },
    // shop: buy("hat:crown") takes the price in coins, only when there are enough
    buy(key) { if (!PR) return { ok: false }; const r = PR.buy(ensureLook(), key); if (r.ok) saveLook(r.st); return r; },
    // wear something: equip({ hat: "crown", plate: "ice" }); what the player does not own is ignored
    equip(patch) { if (!PR) return { ok: false }; const r = PR.equip(ensureLook(), patch); saveLook(r.st); return r; },
    // the visiting card others see (level and equipment), or null; see progress.js cleanCard
    card() {
      if (!PR) return null;
      const st = clean(load()).stats, all = Object.entries(st).filter(([, s]) => s.g > 0);
      const look = ensureLook();
      return PR.card(Object.assign({}, look, { eq: Object.assign({}, look.eq, { won: this.worn() }) }), { g: all.reduce((n, [, s]) => n + s.g, 0), w: all.reduce((n, [, s]) => n + s.w, 0), t: all.sort((a, b) => b[1].g - a[1].g).slice(0, 3).map(([id, s]) => [id, s.g, s.w]) });
    },
    // the dice and card designs won with a feat that are switched on (per game, in its settings): ["game:design", ...]
    worn() {
      if (!PR) return [];
      const feats = load().feats || {}, out = [];
      for (const [id, w] of Object.entries(PR.WON)) for (const g of w.games) {
        let on = ""; try { on = JSON.parse(localStorage.getItem("sa.gamelook." + g) || "\"\""); } catch (e) { /* storage may be blocked */ }
        if (feats[id] && on === id) out.push(g + ":" + id);
      }
      return PR.cleanWon(out);
    },
    // who may see what: "a" everything, "s" level and skins, "h" nothing (see progress.js card)
    visibility() { return PR ? ensureLook().vis : "a"; },
    setVisibility(v) { if (!PR) return; const st = ensureLook(); st.vis = v === "s" || v === "h" ? v : "a"; saveLook(st); },
    // the text of the title and medals others see, written by the profile page (it knows the achievements): { ti, md: [{ i, n, t }] }
    setDisplay(d) { if (!PR) return; const st = ensureLook(), c = PR.cleanDisplay(d); if (JSON.stringify(c) !== JSON.stringify(st.ds)) { st.ds = c; saveLook(st); } },
    // the people this browser has played with lately (their visiting cards), newest first, for "played with you lately" on the profile
    seen: {
      list() { try { const l = JSON.parse(localStorage.getItem("spieleabend.seen") || "[]"); return Array.isArray(l) ? l.filter((m) => m && typeof m.name === "string").slice(0, 30) : []; } catch (e) { return []; } },
      // members = [{ name, avatar, color, look }] of a room or party (without me and without computer players)
      add(members) {
        if (!PR || !Array.isArray(members)) return;
        let l = this.list(); const mine = (clean(load()).name || "").toLowerCase();
        for (const m of members) {
          if (!m || typeof m.name !== "string" || m.bot || !m.name.trim() || m.name.toLowerCase() === mine) continue;
          const e = { name: m.name.slice(0, 18), avatar: A.upgrade(m.avatar), color: A.isColor(m.color) ? m.color : "", look: PR.cleanCard(m.look) || undefined, at: Date.now() };
          l = [e].concat(l.filter((x) => x.name.toLowerCase() !== e.name.toLowerCase()));
        }
        try { localStorage.setItem("spieleabend.seen", JSON.stringify(l.slice(0, 30))); } catch (e) {}
      }
    },
    // what the level-up window shows: the levels reached since the last ackLevel(), summed up (see progress.js pending)
    // chests from level-ups that wait to be opened, and opening the next one: { ok, level, color, prize } (saved at once, see progress.js openBox)
    boxes() { return PR ? PR.boxes(ensureLook()) : 0; },
    openBox() { if (!PR) return { ok: false }; const r = PR.openBox(ensureLook()); if (r.ok) saveLook(r.st); return r; },
    pendingRewards() { return PR ? PR.pending(ensureLook()) : null; },
    // pay XP for achievements that were reached: items = [{ id, xp }]; returns the ones that were new (each is paid once)
    claimAchievements(items) { if (!PR) return []; const r = PR.claim(ensureLook(), items); if (r.got.length) saveLook(r.st); return r.got; },
    // everything that goes into a backup code: the profile plus its level and items
    exportAll() { const o = load(); if (PR) o.lk = ensureLook(); return o; },
    // name, avatar, colour, settings and statistics (level, coins and items stay: they are not statistics)
    resetAll() { writeAct({ h: [], p: {}, d: [] }); return update((p) => { p.name = ""; p.av = ""; p.col = ""; p.pf = {}; p.stats = {}; delete p.feats; }); }
  };
})();
