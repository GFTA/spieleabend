// Party groups on the start page. Everyone in a party sees the same member list; only the host
// picks a game. Launching asks that game's server for a room with everyone already seated
// (POST /party-room, secured with PARTY_SECRET) and hands every member their own way in.
// Updates go out over server-sent events (EventSource reconnects on its own), actions are POSTs.
//
// Hardening (what end users can break, and what happens instead):
//  - names: control / zero-width / bidi characters are stripped, cut at 18 UTF-16 units without splitting an emoji
//  - the same person coming back (cleared storage, new browser) takes their offline seat back by name
//  - ghosts (closed tab, never left) are removed after GHOST_MS, a dead host hands over, "takehost" for the rest
//  - per-IP limits on creating parties and on wrong codes, a cap on streams per member, safe writes to dead streams
//  - the game server's answer is checked before it is trusted; a host who left during a launch does not launch
//  - parties survive a restart when `store` (a file path) is given
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const MAX_PARTIES = 200, MAX_MEMBERS = 24, MAX_STREAMS = 4;
const PRESENT_MS = 5 * 60 * 1000;      // someone who left the page (into the game) still counts for a launch
const EXPIRE_MS = 3 * 60 * 60 * 1000;  // a party nobody visited for this long is gone
const GHOST_MS = 2 * 60 * 60 * 1000;   // a member offline this long is dropped from the list
const GAME_TTL = 12 * 60 * 60 * 1000;  // the "running game" of a party is forgotten after this
const LATE_MS = 60 * 60 * 1000;        // somebody joining within this time after a launch may watch that room
const STATUS_MS = 4000;                // how often the game servers are asked where the members of a running game are
const TAKEOVER_MS = 15 * 1000;         // an offline member's seat can be taken back by the same name after this
const BAD_CODES = /^(SEX.|FUCK|SHIT|NAZI|HURE|FICK|NUTT|PIMM|KACK|SCHW|ARSC|HASS|MORD|TOD.)$/;
const NAME_JUNK = new RegExp("[" + [[0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0xfff9, 0xfffb]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");

class PartyError extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}

function createParties({ games, secret, fetchImpl = fetch, now = Date.now, store = null, limits = {} }) {
  const L = Object.assign({ createMax: 6, wrongMax: 20, perIp: 6, windowMs: 10 * 60 * 1000 }, limits);
  const parties = new Map();
  const online = (m) => m.streams.size > 0;
  const present = (m) => online(m) || now() - m.seen < PRESENT_MS;
  const id8 = () => crypto.randomBytes(4).toString("hex");

  // the same cleaning the game servers do, plus invisible characters, so a name reaches the game unchanged
  function clean(n) {
    let s = String(n == null ? "" : n);
    try { s = s.normalize("NFC"); } catch (e) { /* keep as is */ }
    s = s.replace(NAME_JUNK, "").replace(/\s+/g, " ").trim().slice(0, 18);
    if (/[\ud800-\udbff]$/.test(s)) s = s.slice(0, -1); // do not cut an emoji in half
    return s.trim();
  }
  const cleanColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? String(c).toLowerCase() : "");
  const cleanAvatar = (a) => String(a == null ? "" : a).replace(NAME_JUNK, "").slice(0, 8).replace(/[\ud800-\udbff]$/, "");
  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

  // ---------- abuse limits (per client address; no address = no limit, e.g. in tests) ----------
  const hits = new Map();
  const recent = (k) => { const a = (hits.get(k) || []).filter((t) => now() - t < L.windowMs); hits.set(k, a); return a; };
  const tooMany = (ip, kind, max) => !!ip && recent(kind + ":" + ip).length >= max;
  const note = (ip, kind) => { if (ip) recent(kind + ":" + ip).push(now()); };
  const slow = () => new PartyError("Zu viele Versuche. Warte ein paar Minuten und probier es dann nochmal.", 429);

  function newCode() {
    for (let i = 0; i < 500; i++) {
      let c = "";
      for (let j = 0; j < 4; j++) c += LETTERS[crypto.randomInt(LETTERS.length)];
      if (!parties.has(c) && !BAD_CODES.test(c)) return c;
    }
    throw new PartyError("Gerade sind zu viele Partys offen. Versuch es später nochmal.");
  }
  function member(name, avatar, color) {
    return { id: id8(), name, avatar: cleanAvatar(avatar), color: cleanColor(color), secret: crypto.randomUUID(), ready: false, streams: new Set(), seen: now() };
  }
  const liveGame = (p) => (p.game && now() - p.game.at < GAME_TTL ? p.game : null);

  // where somebody is: the waiting room or the game itself (from the game server), else this page ("menu"), else away
  function whereIs(p, m) {
    const pg = liveGame(p), st = pg && pg.status, low = m.name.toLowerCase();
    if (st && st.exists) {
      const e = st.members.find((x) => String(x.name).toLowerCase() === low);
      if (e && e.online) return e.state === "game" ? "game" : "lobby";
      if (st.watchers.some((n) => String(n).toLowerCase() === low)) return "watch";
    }
    if (!online(m)) return "away";
    return m.where === "game" ? "game" : "menu"; // a game frame is open but the game has not reported in (yet)
  }
  // what one member gets to see: the list of people, and how to get into the running game
  function view(p, me) {
    let game = null;
    const pg = liveGame(p);
    if (pg) {
      // everybody gets a place from the game server (claim): a seat, or a watching place when the room is full.
      // Until that answer is here the member is "pending" (the page shows it and waits, it never guesses "watch").
      const role = pg.roles.get(me.secret) || null, st = pg.status;
      game = { id: pg.id, room: pg.room, max: pg.max, at: pg.at, age: now() - pg.at, playing: pg.playing, watching: pg.watching, out: pg.out,
        role: role ? role.role : me.ready ? "pending" : "idle", params: role ? role.params : null, waiting: !!(role && role.waiting), why: role && role.why || undefined,
        alive: !(st && st.exists === false), started: st && st.exists ? !!st.started : undefined, free: st && st.exists ? st.free : undefined };
    }
    return {
      code: p.code, you: p.members.indexOf(me), host: p.members.indexOf(p.host), game,
      members: p.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, ready: m.ready, online: online(m), loc: whereIs(p, m) }))
    };
  }
  // a dead stream must never break the others
  function send(m, res, data) { try { res.write(data); } catch (e) { m.streams.delete(res); } }
  function push(p) {
    for (const m of p.members) {
      if (!m.streams.size) continue;
      const data = `data: ${JSON.stringify(view(p, m))}\n\n`;
      for (const res of [...m.streams]) send(m, res, data);
    }
    save();
  }
  function touch(p) { p.touched = now(); }

  // ---------- persistence: a restart (deploy) must not throw everybody out of their party ----------
  let saveT = null;
  function save() { if (!store || saveT) return; saveT = setTimeout(() => { saveT = null; flush(); }, 1000); if (saveT.unref) saveT.unref(); }
  function flush() {
    if (!store) return;
    if (saveT) { clearTimeout(saveT); saveT = null; }
    try {
      const data = [...parties.values()].map((p) => ({
        code: p.code, ip: p.ip || "", touched: p.touched, host: p.members.indexOf(p.host),
        members: p.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, secret: m.secret, ready: m.ready, seen: m.seen })),
        game: p.game && { id: p.game.id, room: p.game.room, max: p.game.max, at: p.game.at, playing: p.game.playing, watching: p.game.watching, out: p.game.out, roles: [...p.game.roles] }
      }));
      fs.mkdirSync(path.dirname(store), { recursive: true });
      fs.writeFileSync(store + ".tmp", JSON.stringify(data));
      fs.renameSync(store + ".tmp", store);
    } catch (e) { console.error("Parties speichern fehlgeschlagen:", e.message); }
  }
  function load() {
    if (!store) return;
    let list;
    try { list = JSON.parse(fs.readFileSync(store, "utf8")); } catch (e) { return; }
    if (!Array.isArray(list)) return;
    for (const d of list) {
      try {
        if (!d || !/^[A-Z]{4}$/.test(d.code) || !Array.isArray(d.members) || !d.members.length || now() - d.touched > EXPIRE_MS) continue;
        const members = d.members.map((m) => ({ id: String(m.id || id8()), name: clean(m.name), avatar: cleanAvatar(m.avatar), color: cleanColor(m.color),
          secret: String(m.secret), ready: !!m.ready, streams: new Set(), seen: now() })).filter((m) => m.name && m.secret);
        if (!members.length) continue;
        const p = { code: d.code, ip: String(d.ip || ""), members, host: members[d.host] || members[0], game: null, launching: false, touched: now() };
        if (d.game && d.game.id && d.game.room) p.game = { id: String(d.game.id), room: String(d.game.room), max: d.game.max, at: +d.game.at || now(),
          playing: d.game.playing | 0, watching: d.game.watching | 0, out: d.game.out | 0, roles: new Map(Array.isArray(d.game.roles) ? d.game.roles : []) };
        parties.set(p.code, p);
      } catch (e) { /* skip a broken entry */ }
    }
  }
  load();

  // only parties somebody is in (or was in a minute ago) count towards an address's limit: abandoned ones must not block a family on one router
  const ACTIVE_MS = 15 * 60 * 1000;
  const ownedBy = (ip) => (ip ? [...parties.values()].filter((p) => p.ip === ip && (p.members.some(online) || now() - p.touched < ACTIVE_MS)).length : 0);
  function create(name, avatar, color, ip) {
    name = clean(name);
    if (!name) throw new PartyError("Bitte gib deinen Namen ein.");
    if (tooMany(ip, "create", L.createMax) || (ip && ownedBy(ip) >= L.perIp)) throw slow();
    if (parties.size >= MAX_PARTIES) throw new PartyError("Gerade sind zu viele Partys offen. Versuch es später nochmal.", 503);
    const me = member(name, avatar, color);
    const p = { code: newCode(), ip: ip || "", members: [me], host: me, game: null, launching: false, touched: now() };
    parties.set(p.code, p); note(ip, "create"); save();
    return { secret: me.secret, view: view(p, me) };
  }
  function find(code) { return parties.get(String(code == null ? "" : code).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)); }
  function join(code, name, avatar, color, ip) {
    if (tooMany(ip, "wrong", L.wrongMax)) throw slow();
    const p = find(code);
    if (!p) { note(ip, "wrong"); throw new PartyError("Diese Party gibt es nicht. Prüf den Code.", 404); }
    name = clean(name);
    if (!name) throw new PartyError("Bitte gib deinen Namen ein.");
    const same = p.members.find((m) => sameName(m.name, name));
    if (same) {
      // the same person back after clearing their storage or on a new device: the seat is theirs again once the old one is gone
      const away = !online(same) && now() - same.seen > TAKEOVER_MS && (same !== p.host || !present(same));
      if (!away) { note(ip, "wrong"); throw new PartyError(`Der Name „${name}“ ist in dieser Party schon vergeben.`); }
      const old = same.secret;
      same.secret = crypto.randomUUID(); same.seen = now();
      if (avatar !== undefined && avatar !== "") same.avatar = cleanAvatar(avatar);
      if (color !== undefined) same.color = cleanColor(color) || same.color;
      const pg = p.game;
      if (pg && pg.roles.has(old)) { pg.roles.set(same.secret, pg.roles.get(old)); pg.roles.delete(old); }
      touch(p); push(p); ensurePlace(p, same);
      return { secret: same.secret, view: view(p, same) };
    }
    if (p.members.length >= MAX_MEMBERS) throw new PartyError("Die Party ist voll.");
    const me = member(name, avatar, color);
    p.members.push(me); touch(p); push(p);
    return { secret: me.secret, view: view(p, me) };
  }
  function auth(code, secret) {
    const p = find(code), me = p && secret ? p.members.find((m) => m.secret === secret) : null;
    if (!me) throw new PartyError("Du bist nicht (mehr) in dieser Party.", 404);
    return [p, me];
  }

  // an open event stream: returns a function that closes it again
  function attach(code, secret, res) {
    const [p, me] = auth(code, secret);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no", connection: "keep-alive" });
    // a client that reconnects in a loop (or ten open tabs) must not pile up streams: the oldest ones go
    while (me.streams.size >= MAX_STREAMS) { const old = me.streams.values().next().value; me.streams.delete(old); try { old.end(); } catch (e) { /* gone already */ } }
    me.streams.add(res); me.seen = now();
    send(me, res, `retry: 2500\ndata: ${JSON.stringify(view(p, me))}\n\n`);
    push(p); // the others see you come online
    ensurePlace(p, me);
    let closed = false;
    return () => { if (closed) return; closed = true; me.streams.delete(res); me.seen = now(); if (parties.get(p.code) === p) { reassignHost(p); push(p); } };
  }
  // a host who is gone for good hands over to somebody who is here
  function reassignHost(p) {
    if (present(p.host)) return;
    const next = p.members.find(online);
    if (next) p.host = next;
  }
  function remove(p, me, reason) {
    p.members = p.members.filter((m) => m !== me);
    for (const res of me.streams) {
      try { if (reason === "kicked") res.write(`event: kicked\ndata: {}\n\n`); res.end(); } catch (e) { /* gone already */ }
    }
    me.streams.clear();
    if (p.game) p.game.roles.delete(me.secret);
    if (!p.members.length) { parties.delete(p.code); save(); return; }
    if (p.host === me) p.host = p.members.find(online) || p.members[0];
    push(p);
  }

  const tally = (pg) => { let a = 0, w = 0, o = 0; for (const r of pg.roles.values()) { if (r.role === "play") a++; else if (r.role === "watch") w++; else o++; } pg.playing = a; pg.watching = w; pg.out = o; };
  // ask a game server something (party-room / party-seat); always answers with an object or throws a PartyError
  async function ask(g, route, body, ms = 5000) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetchImpl(new URL(g.status).origin + route, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-party-secret": secret }, body: JSON.stringify(body) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new PartyError(String((out && out.error) || "Fehler").slice(0, 200), 502);
      return out || {};
    } catch (e) { if (e instanceof PartyError) throw e; throw new PartyError(`${g.name} ist gerade nicht erreichbar.`, 502); } finally { clearTimeout(t); }
  }
  // Get (or fix) one member's place in the running room: a seat if there is one, else watching. Safe to call any number of
  // times: the game server gives the same member the same seat again. Used for people who joined after the launch, whose
  // seat did not work, or whose place was "out" while a seat has become free.
  async function claim(p, me) {
    const pg = liveGame(p);
    if (!pg || me.claiming || now() - (me.claimAt || 0) < 1500) return;
    const g = games().find((x) => x.id === pg.id);
    if (!g || !g.status) return;
    me.claiming = true; me.claimAt = now();
    try {
      const out = await ask(g, "/party-seat", { code: pg.room, id: me.id, name: me.name, avatar: me.avatar, color: me.color, ready: me.ready });
      if (parties.get(p.code) !== p || p.game !== pg || !p.members.includes(me)) return;
      if (out.exists === false) { pg.status = { exists: false }; pg.statusKey = JSON.stringify(pg.status); push(p); return; }
      const role = out.role === "play" && out.secret ? { role: "play", params: { pr: pg.room, ps: String(out.secret) }, waiting: !!out.waiting }
        : out.role === "watch" ? { role: "watch", params: { pr: pg.room, pw: me.name }, why: out.full ? "full" : undefined }
        : { role: "out", params: null, why: out.reason || "full" };
      pg.roles.set(me.secret, role); tally(pg); push(p);
    } catch (e) { /* the game server is busy: the next poll tries again */ } finally { me.claiming = false; }
  }

  // a ready member of a party with a running game must have a place; somebody who is not ready is not brought in
  function ensurePlace(p, m) {
    const pg = liveGame(p);
    if (!pg || !m.ready) return;
    const r = pg.roles.get(m.secret);
    if (!r) claim(p, m);
  }

  async function launch(p, me, gameId) {
    if (p.host !== me) throw new PartyError("Nur der Host wählt das Spiel.", 403);
    const g = games().find((x) => x.id === gameId);
    if (!g || !g.status) throw new PartyError("Dieses Spiel gibt es nicht.");
    if (p.launching) throw new PartyError("Einen Moment, das Spiel wird gerade vorbereitet.");
    p.launching = true;
    try {
      // only the host and the members who are ready are brought into the room; the others stay here (they can join with "Mitspielen")
      const people = [me, ...p.members.filter((m) => m !== me && present(m) && m.ready)];
      const base = new URL(g.status).origin;
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
      let out;
      try {
        const r = await fetchImpl(base + "/party-room", {
          method: "POST", signal: ctl.signal,
          headers: { "content-type": "application/json", "x-party-secret": secret },
          body: JSON.stringify({ party: p.code, members: people.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, ready: m.ready })) })
        });
        out = await r.json().catch(() => ({}));
        if (!r.ok) throw new PartyError(String((out && out.error) || `${g.name} kann gerade keinen Raum anlegen.`).slice(0, 200), 502);
      } catch (e) {
        if (e instanceof PartyError) throw e;
        throw new PartyError(`${g.name} ist gerade nicht erreichbar.`, 502);
      } finally { clearTimeout(t); }
      if (!out || !/^[A-Z]{4}$/.test(String(out.code)) || !Array.isArray(out.seats)) throw new PartyError(`${g.name} hat unerwartet geantwortet. Versuch es nochmal.`, 502);
      // the host may have left, or been removed, while the game server was working
      if (parties.get(p.code) !== p || !p.members.includes(me)) throw new PartyError("Die Party gibt es nicht mehr.", 404);
      const roles = new Map();
      const byId = new Map(people.map((m) => [m.id, m])), byName = new Map(people.map((m) => [m.name.toLowerCase(), m]));
      const list = (v) => (Array.isArray(v) ? v : []);
      // match by id (the names may be cleaned differently by the two servers), by name only for an answer without ids
      const who = (id, name) => (id && byId.get(String(id))) || byName.get(String(name || "").toLowerCase());
      for (const s of out.seats) { const m = s && who(s.id, s.name); if (m && s.secret) roles.set(m.secret, { role: "play", params: { pr: out.code, ps: String(s.secret) } }); }
      list(out.watch).forEach((n, i) => { const m = who(list(out.watchIds)[i], n); if (m) roles.set(m.secret, { role: "watch", params: { pr: out.code, pw: m.name }, why: "full" }); });
      list(out.out).forEach((n, i) => { const m = who(list(out.outIds)[i], n); if (m) roles.set(m.secret, { role: "out", params: null, why: "full" }); });
      p.game = { id: g.id, room: out.code, max: out.max, at: now(), roles, playing: 0, watching: 0, out: 0 };
      tally(p.game);
      // somebody who is coming along but is missing in the answer is not left without a place: they ask for one right away
      for (const m of people) if (!roles.has(m.secret)) claim(p, m);
      touch(p); push(p);
    } finally { p.launching = false; }
  }

  async function act(code, secret, body) {
    const [p, me] = auth(code, secret);
    if (!body || typeof body !== "object") throw new PartyError("Unbekannte Aktion.");
    me.seen = now(); touch(p);
    switch (body.t) {
      case "ready": me.ready = !!body.on; push(p); ensurePlace(p, me); break; // getting ready while a room is open brings you in
      case "where": { const w = body.where === "game" ? "game" : "menu"; if (me.where !== w) { me.where = w; push(p); } break; }
      case "avatar": me.avatar = cleanAvatar(body.avatar); if (body.color !== undefined) me.color = cleanColor(body.color); push(p); break;
      case "rename": {
        const name = clean(body.name);
        if (!name) throw new PartyError("Bitte gib deinen Namen ein.");
        if (p.members.some((m) => m !== me && sameName(m.name, name))) throw new PartyError(`Der Name „${name}“ ist in dieser Party schon vergeben.`);
        if (name !== me.name) { me.name = name; push(p); }
        break;
      }
      case "launch": await launch(p, me, String(body.game || "")); break;
      case "leave": remove(p, me, "left"); break;
      case "takehost": {
        // the host's phone died or they walked away: somebody who is here takes over at once
        if (p.host === me) break;
        if (online(p.host)) throw new PartyError("Der Host ist gerade da.", 409);
        p.host = me; push(p); break;
      }
      case "kick": {
        if (p.host !== me) throw new PartyError("Nur der Host kann jemanden entfernen.", 403);
        const who = body.id ? p.members.find((m) => m.id === String(body.id)) : p.members[+body.index];
        if (!who || who === me) break;
        remove(p, who, "kicked"); break;
      }
      case "ping": break;
      case "reseat": { // the game page could not take the seat (or the member wants to play instead of watching): fetch a fresh place
        const pg = liveGame(p);
        if (!pg) throw new PartyError("Es läuft gerade kein Spiel.");
        me.claimAt = 0;
        const before = pg.roles.get(me.secret);
        if (body.play) { me.ready = true; push(p); } // "Mitspielen" means ready
        if (body.play && before && before.role !== "play") pg.roles.delete(me.secret); // wants a seat: ask again from scratch
        await claim(p, me);
        break;
      }
      default: throw new PartyError("Unbekannte Aktion.");
    }
    return {};
  }

  function sweep() {
    for (const p of [...parties.values()]) {
      // ghosts: closed the tab without leaving
      for (const m of [...p.members]) if (!online(m) && now() - m.seen > GHOST_MS && p.members.length > 1) remove(p, m, "left");
      if (!parties.has(p.code)) continue;
      const was = p.host;
      reassignHost(p);
      if (p.game && now() - p.game.at > GAME_TTL) p.game = null;
      if (p.host !== was) push(p);
      if (!p.members.some(online) && now() - p.touched > EXPIRE_MS) parties.delete(p.code);
    }
    for (const k of [...hits.keys()]) if (!recent(k).length) hits.delete(k);
    save();
  }
  const timer = setInterval(sweep, 30000);
  timer.unref();

  // ask the game servers where the members of running games are; tell the party when that changed
  let polling = false;
  async function refresh() {
    if (polling) return;
    polling = true;
    try {
      for (const p of [...parties.values()]) {
        const pg = liveGame(p);
        if (!pg || !p.members.some(online)) continue;
        const g = games().find((x) => x.id === pg.id);
        if (!g || !g.status) continue;
        let st = null;
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2000);
        try {
          const r = await fetchImpl(new URL(g.status).origin + "/party-status", {
            method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-party-secret": secret }, body: JSON.stringify({ code: pg.room })
          });
          const j = r.ok ? await r.json().catch(() => null) : null;
          if (j && typeof j.exists === "boolean") st = j.exists ? { exists: true, started: !!j.started, free: Math.max(0, +j.free || 0), members: Array.isArray(j.members) ? j.members : [], watchers: Array.isArray(j.watchers) ? j.watchers : [] } : { exists: false };
        } catch (e) { /* the game server is busy or old: no status, the page falls back to its own idea */ } finally { clearTimeout(t); }
        const key = JSON.stringify(st);
        if (p.game === pg && pg.statusKey !== key) { pg.status = st; pg.statusKey = key; push(p); }
        // nobody stays without a place: members still waiting for an answer try again, and "out" gets a seat as soon as one is free
        if (p.game === pg && st && st.exists) {
          for (const m of p.members) {
            const r = pg.roles.get(m.secret);
            if ((!r && m.ready) || (r && r.role === "out" && st.free > 0)) claim(p, m);
          }
        }
      }
    } finally { polling = false; }
  }
  const poller = setInterval(refresh, STATUS_MS);
  poller.unref();

  // public facts for a link preview (Discord & co): nothing that lets you into the party
  function peek(code) {
    const p = find(code);
    if (!p) return null;
    const pg = liveGame(p), g = pg && games().find((x) => x.id === pg.id);
    return { code: p.code, host: p.host.name, avatar: p.host.avatar, count: p.members.length, game: g ? g.name : null };
  }

  return { create, join, attach, act, peek, sweep, refresh, flush, count: () => parties.size, close: () => { clearInterval(timer); clearInterval(poller); flush(); } };
}

module.exports = { createParties, PartyError };
