// Party groups on the start page. Everyone in a party sees the same member list; only the host
// picks a game. Launching asks that game's server for a room with everyone already seated
// (POST /party-room, secured with PARTY_SECRET) and hands every member their own way in.
// Everybody who is here gets a signed ticket for the game room (HMAC with PARTY_SECRET, checked by the game server itself):
// no seat secrets, no per-member asking back and forth. Updates go out over server-sent events (EventSource reconnects on its own), actions are POSTs.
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
const EXPIRE_MS = 60 * 60 * 1000;      // a party nobody visited for this long is gone
const GHOST_MS = 60 * 60 * 1000;       // a member offline this long is dropped from the list
const GAME_TTL = 12 * 60 * 60 * 1000;  // the "running game" of a party is forgotten after this
const STATUS_MS = 4000;                // how often the game servers are asked where the members of a running game are
const TAKEOVER_MS = 15 * 1000;         // an offline member's seat can be taken back by the same name after this
const BAD_CODES = /SEX|FUCK|SHIT|NAZI|HURE|FICK|NUTT|PIMM|KACK|SCHW|ARSC|HASS|MORD|TOD/;
const CODE_LEN = 6; // long enough that guessing is hopeless with the limit on wrong codes
const NAME_JUNK = new RegExp("[" + [[0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0xfff9, 0xfffb]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");

class PartyError extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}

function createParties({ games, secret, fetchImpl = fetch, now = Date.now, store = null, limits = {} }) {
  const L = Object.assign({ createMax: 6, blockMax: 20, wrongMax: 20, perIp: 6, roomMax: 60, windowMs: 10 * 60 * 1000 }, limits);
  const parties = new Map();
  const online = (m) => m.streams.size > 0;
  const present = (m) => online(m) || now() - m.seen < PRESENT_MS;
  const id8 = () => crypto.randomBytes(4).toString("hex");

  // the same cleaning the game servers do, plus invisible characters, so a name reaches the game unchanged
  function clean(n) {
    let s = String(n == null ? "" : n);
    s = s.replace(NAME_JUNK, ""); // before NFC, so cleaning twice gives the same name
    try { s = s.normalize("NFC"); } catch (e) { /* keep as is */ }
    s = s.replace(/\s+/g, " ").trim().slice(0, 18);
    if (/[\ud800-\udbff]$/.test(s)) s = s.slice(0, -1); // do not cut an emoji in half
    return s.trim();
  }
  const A = (() => { try { return require("./shared/avatars.js"); } catch (e) { return require("../shared/avatars.js"); } })();
  const PRG = (() => { try { return require("./shared/progress.js"); } catch (e) { return require("../shared/progress.js"); } })();
  const cleanLook = (x) => PRG.cleanCard(x); // the visiting card (level, skins), or null
  const cleanColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? String(c).toLowerCase() : "");
  const cleanAvatar = (a) => A.upgrade(a);
  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

  // ---------- abuse limits (per client address; no address = no limit, e.g. in tests) ----------
  const hits = new Map();
  const net = (ip) => (String(ip).includes(":") && !String(ip).includes(".") ? String(ip).split("::")[0].split(":").slice(0, 4).join(":") : ip);
  const recent = (k) => { const a = (hits.get(k) || []).filter((t) => now() - t < L.windowMs); hits.set(k, a); return a; };
  const tooMany = (ip, kind, max) => !!ip && recent(kind + ":" + net(ip)).length >= max;
  const note = (ip, kind) => { if (ip) recent(kind + ":" + net(ip)).push(now()); };
  // a load test spread over many addresses of one block (IPv4 /24, IPv6 /48) has its own, wider limit
  const block = (ip) => "block:" + (String(ip).includes(".") ? String(ip).split(".").slice(0, 3).join(".") : String(ip).split(":").slice(0, 3).join(":"));
  // ---------- bans (admin panel): an address stays out of the parties and games until the ban ends or is lifted ----------
  const BAN_MS = 30 * 24 * 60 * 60 * 1000, MAX_BANS = 500;
  const banFile = store ? path.join(path.dirname(store), "bans.json") : null;
  let bans = [];
  if (banFile) try {
    const list = JSON.parse(fs.readFileSync(banFile, "utf8"));
    if (Array.isArray(list)) bans = list.filter((b) => b && typeof b.net === "string" && b.net && +b.until > now()).map((b) => ({ id: String(b.id || id8()), net: b.net, name: String(b.name || ""), until: +b.until }));
  } catch (e) { /* none yet */ }
  function saveBans() {
    if (!banFile) return;
    try {
      fs.mkdirSync(path.dirname(banFile), { recursive: true });
      fs.writeFileSync(banFile + ".tmp", JSON.stringify(bans), { mode: 0o600 });
      fs.renameSync(banFile + ".tmp", banFile);
    } catch (e) { console.error("Sperren speichern fehlgeschlagen:", e.message); }
  }
  const isBanned = (ip) => { if (!ip || !bans.length) return false; const n = net(ip); return bans.some((b) => b.net === n && b.until > now()); };
  const checkBan = (ip) => { if (isBanned(ip)) throw new PartyError("Du bist von dieser Seite ausgeschlossen.", 403); };
  const slow = () => new PartyError("Zu viele Versuche. Warte ein paar Minuten und probier es dann nochmal.", 429);

  function newCode() {
    for (let i = 0; i < 500; i++) {
      let c = "";
      for (let j = 0; j < CODE_LEN; j++) c += LETTERS[crypto.randomInt(LETTERS.length)];
      if (!parties.has(c) && !BAD_CODES.test(c)) return c;
    }
    throw new PartyError("Gerade sind zu viele Partys offen. Versuch es später nochmal.");
  }
  function member(name, avatar, color, look) {
    return { id: id8(), name, avatar: cleanAvatar(avatar), color: cleanColor(color), look: cleanLook(look), secret: crypto.randomUUID(), streams: new Set(), seen: now() };
  }
  const liveGame = (p) => (p.game && now() - p.game.at < GAME_TTL ? p.game : null);

  // the seat (or null) a member has in the running game's room, by id: the seat keeps the name it was taken with, the member may have a
  // new one by now (an older game server sends no id, then the name has to do)
  function seatOf(p, m) {
    const pg = liveGame(p), st = pg && pg.status, low = m.name.toLowerCase();
    if (!st || !st.exists) return null;
    return st.members.find((x) => x.pid && x.pid === m.id) || st.members.find((x) => !x.pid && String(x.name).toLowerCase() === low) || null;
  }
  // where somebody is: the waiting room or the game itself (from the game server), else the page: shop, profile or the start page ("menu"), else away
  function whereIs(p, m) {
    const pg = liveGame(p), st = pg && pg.status, low = m.name.toLowerCase();
    if (st && st.exists) {
      const e = seatOf(p, m);
      if (e && e.online) return e.state === "game" ? "game" : "lobby";
      if (st.watchers.some((n) => String(n).toLowerCase() === low)) return "watch";
    }
    if (!online(m)) return "away";
    const at = [...m.streams].pop().at; // the page opened last says so itself when it is not the start page
    if (at) return at;
    return m.where === "game" ? "game" : "menu"; // a game frame is open but the game has not reported in (yet)
  }
  // the member's way into the room: valid for as long as the game is remembered
  function ticket(pg, m) {
    const b = Buffer.from(JSON.stringify({ room: pg.room, id: m.id, name: m.name, avatar: m.avatar, color: m.color, look: m.look || undefined, exp: pg.at + GAME_TTL })).toString("base64url");
    return b + "." + crypto.createHmac("sha256", secret).update(b).digest("base64url");
  }
  // what one member gets to see: the list of people, and how to get into the running game
  function view(p, me) {
    let game = null;
    const pg = liveGame(p);
    if (pg) {
      const st = pg.status;
      game = { id: pg.id, room: pg.room, params: { pr: pg.room, pt: ticket(pg, me) },
        playing: st && st.exists ? st.members.length : 0, watching: st && st.exists ? st.watchers.length : 0, alive: !(st && st.exists === false) };
    }
    return {
      code: p.code, you: p.members.indexOf(me), host: p.members.indexOf(p.host), game,
      members: p.members.map((m) => {
        const s = seatOf(p, m), as = s && s.name !== m.name ? s.name : undefined; // "as": the name at the table, when it is another one
        return { id: m.id, name: m.name, as, avatar: m.avatar, color: m.color, look: m.look || null, online: online(m), loc: whereIs(p, m), score: m.score || null };
      })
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
      // whoever is connected was here just now; for everybody else the clock goes on over the restart (a deploy must not make an empty party young again)
      const data = [...parties.values()].map((p) => ({
        code: p.code, ip: p.ip || "", touched: p.members.some(online) ? now() : p.touched, host: p.members.indexOf(p.host),
        members: p.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, look: m.look || null, secret: m.secret, seen: online(m) ? now() : m.seen, score: m.score || null, counted: m.counted || [] })),
        bans: p.bans && p.bans.length ? p.bans : undefined,
        game: p.game && { id: p.game.id, room: p.game.room, at: p.game.at, roomHost: p.game.roomHost, roomBans: p.game.roomBans }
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
        if (!d || !/^[A-Z]{4}([A-Z]{2})?$/.test(d.code) || !Array.isArray(d.members) || !d.members.length || now() - d.touched > EXPIRE_MS) continue;
        const members = d.members.map((m) => ({ id: String(m.id || id8()), name: clean(m.name), avatar: cleanAvatar(m.avatar), color: cleanColor(m.color), look: cleanLook(m.look),
          secret: String(m.secret), streams: new Set(), seen: Math.min(now(), +m.seen || 0),
          score: m.score ? { g: m.score.g | 0, w: m.score.w | 0 } : null, counted: Array.isArray(m.counted) ? m.counted.slice(-60).map(String) : [] })).filter((m) => m.name && m.secret);
        if (!members.length) continue;
        const p = { code: d.code, ip: String(d.ip || ""), members, host: members[d.host] || members[0], game: null, launching: false, touched: Math.min(now(), +d.touched || 0) };
        if (d.game && d.game.id && d.game.room) p.game = { id: String(d.game.id), room: String(d.game.room), at: +d.game.at || now(), roomHost: d.game.roomHost ? String(d.game.roomHost) : undefined, roomBans: Array.isArray(d.game.roomBans) ? d.game.roomBans.map(String) : [] };
        if (Array.isArray(d.bans)) p.bans = d.bans.filter((b) => b && b.name).slice(-40).map((b) => ({ id: String(b.id || ""), name: clean(b.name) }));
        parties.set(p.code, p);
      } catch (e) { /* skip a broken entry */ }
    }
  }
  load();

  // only parties somebody is in (or was in a minute ago) count towards an address's limit: abandoned ones must not block a family on one router
  const ACTIVE_MS = 15 * 60 * 1000;
  const ownedBy = (ip) => (ip ? [...parties.values()].filter((p) => p.ip === ip && (p.members.some(online) || now() - p.touched < ACTIVE_MS)).length : 0);
  function create(name, avatar, color, ip, look) {
    checkBan(ip);
    name = clean(name);
    if (!name) throw new PartyError("Bitte gib deinen Namen ein.");
    if (tooMany(ip, "create", L.createMax) || (ip && recent(block(ip)).length >= L.blockMax) || (ip && ownedBy(ip) >= L.perIp)) throw slow();
    if (parties.size >= MAX_PARTIES) throw new PartyError("Gerade sind zu viele Partys offen. Versuch es später nochmal.", 503);
    const me = member(name, avatar, color, look); me.ip = ip || "";
    const p = { code: newCode(), ip: ip || "", members: [me], host: me, game: null, launching: false, touched: now() };
    parties.set(p.code, p); note(ip, "create"); if (ip) recent(block(ip)).push(now()); save();
    return { secret: me.secret, view: view(p, me) };
  }
  function find(code) { return parties.get(String(code == null ? "" : code).toUpperCase().replace(/[^A-Z]/g, "").slice(0, CODE_LEN)); }
  function join(code, name, avatar, color, ip, look) {
    checkBan(ip);
    if (tooMany(ip, "wrong", L.wrongMax)) throw slow();
    const p = find(code);
    if (!p) { note(ip, "wrong"); throw new PartyError("Diese Party gibt es nicht. Prüf den Code.", 404); }
    name = clean(name);
    if (!name) throw new PartyError("Bitte gib deinen Namen ein.");
    if ((p.bans || []).some((b) => sameName(b.name, name))) throw new PartyError("Der Host hat dich aus dieser Party ausgeschlossen.", 403);
    const same = p.members.find((m) => sameName(m.name, name));
    if (same) {
      // the same person back after clearing their storage or on a new device: the seat is theirs again once the old one is gone
      const away = !online(same) && now() - same.seen > TAKEOVER_MS && (same !== p.host || !present(same));
      if (!away) { note(ip, "wrong"); throw new PartyError(`Der Name „${name}“ ist in dieser Party schon vergeben.`); }
      same.secret = crypto.randomUUID(); same.seen = now(); same.ip = ip || "";
      if (avatar !== undefined && avatar !== "") same.avatar = cleanAvatar(avatar);
      if (color !== undefined) same.color = cleanColor(color) || same.color;
      if (look !== undefined) same.look = cleanLook(look);
      touch(p); push(p);
      return { secret: same.secret, view: view(p, same) };
    }
    if (p.members.length >= MAX_MEMBERS) throw new PartyError("Die Party ist voll.");
    const me = member(name, avatar, color, look); me.ip = ip || "";
    p.members.push(me); touch(p); push(p); // with a running game the ticket is in the view already
    return { secret: me.secret, view: view(p, me) };
  }
  function auth(code, secret) {
    const p = find(code), me = p && secret ? p.members.find((m) => m.secret === secret) : null;
    if (!me) throw new PartyError("Du bist nicht (mehr) in dieser Party.", 404);
    return [p, me];
  }

  // an open event stream: returns a function that closes it again
  function attach(code, secret, res, ip, at) {
    checkBan(ip);
    const [p, me] = auth(code, secret);
    if (ip) me.ip = ip; // only in memory, for a ban
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no", connection: "keep-alive" });
    // a client that reconnects in a loop (or ten open tabs) must not pile up streams: the oldest ones go
    while (me.streams.size >= MAX_STREAMS) { const old = me.streams.values().next().value; me.streams.delete(old); try { old.end(); } catch (e) { /* gone already */ } }
    res.at = at === "shop" || at === "profile" ? at : "";
    me.streams.add(res); me.seen = now(); touch(p);
    send(me, res, `retry: 2500\ndata: ${JSON.stringify(view(p, me))}\n\n`);
    push(p); // the others see you come online
    let closed = false;
    return () => { if (closed) return; closed = true; me.streams.delete(res); me.seen = now(); if (parties.get(p.code) === p) { touch(p); reassignHost(p); push(p); } };
  }
  // a host who is gone for good hands over to somebody who is here
  function reassignHost(p) {
    if (present(p.host)) return;
    const next = p.members.find(online);
    if (next) { p.host = next; tellHost(p); }
  }
  // the running room follows when the party gets another host
  function tellHost(p) { const pg = liveGame(p); if (pg) askGame(pg.id, { t: "host", code: pg.room, id: p.host.id }).catch(() => {}); }
  // ... and the party follows what the host did in the waiting room: handed over, banned somebody, or let them back in
  function followRoom(p, pg, st) {
    const was = pg.roomHost, bans = Array.isArray(st.bans) ? st.bans.filter((b) => b && b.name) : [];
    if (st.host) pg.roomHost = st.host;
    if (st.host && was && st.host !== was) { const m = p.members.find((x) => x.id === st.host); if (m && m !== p.host) { p.host = m; push(p); } }
    const names = bans.map((b) => String(b.name)), before = pg.roomBans || [];
    if (names.join("\n") === before.join("\n")) return;
    pg.roomBans = names;
    p.bans = (p.bans || []).filter((b) => !before.includes(b.name) || names.includes(b.name)); // lifted in the room
    for (const b of bans) {
      if (!p.bans.some((x) => sameName(x.name, b.name))) p.bans.push({ id: String(b.id || ""), name: String(b.name) });
      const m = p.members.find((x) => (b.id && x.id === b.id) || sameName(x.name, b.name));
      if (m && m !== p.host) remove(p, m, "kicked");
    }
    save();
  }
  function remove(p, me, reason) {
    p.members = p.members.filter((m) => m !== me);
    for (const res of me.streams) {
      try { if (reason === "kicked") res.write(`event: kicked\ndata: {}\n\n`); res.end(); } catch (e) { /* gone already */ }
    }
    me.streams.clear();
    if (!p.members.length) { parties.delete(p.code); save(); return; }
    if (p.host === me) { p.host = p.members.find(online) || p.members[0]; tellHost(p); }
    push(p);
  }

  async function launch(p, me, gameId) {
    if (p.host !== me) throw new PartyError("Nur der Host wählt das Spiel.", 403);
    const g = games().find((x) => x.id === gameId);
    if (!g || !g.status) throw new PartyError("Dieses Spiel gibt es nicht.");
    if (p.launching) throw new PartyError("Einen Moment, das Spiel wird gerade vorbereitet.");
    p.launching = true;
    try {
      // the host and everybody who is here are seated at once (ready is pressed in the game's waiting room, not here); everybody
      // else in the party (and anybody joining later) gets in with the ticket, which the game turns into a seat or a watching place
      const people = [me, ...p.members.filter((m) => m !== me && present(m))];
      const base = new URL(g.status).origin;
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
      let out;
      try {
        const r = await fetchImpl(base + "/party-room", {
          method: "POST", signal: ctl.signal,
          headers: { "content-type": "application/json", "x-party-secret": secret },
          body: JSON.stringify({ party: p.code, bans: p.bans && p.bans.length ? p.bans : undefined, members: people.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, look: m.look || undefined })) })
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
      p.game = { id: g.id, room: out.code, at: now(), roomHost: me.id, roomBans: (p.bans || []).map((b) => b.name) };
      touch(p); push(p);
    } finally { p.launching = false; }
  }

  async function act(code, secret, body) {
    const [p, me] = auth(code, secret);
    if (!body || typeof body !== "object") throw new PartyError("Unbekannte Aktion.");
    me.seen = now(); touch(p);
    switch (body.t) {
      case "ready": break; // old pages: there is no ready in the menu any more
      case "score": { // one finished game of this member, counted once
        const room = p.game && p.game.id === body.game ? p.game.room : "", key = room + ":" + String(body.key || "").slice(0, 40);
        if (!room || (me.counted || (me.counted = [])).includes(key)) break;
        me.counted.push(key); if (me.counted.length > 60) me.counted.shift();
        const s = me.score || (me.score = { g: 0, w: 0 });
        s.g++; if (body.won === true) s.w++;
        push(p); break;
      }
      case "where": { const w = body.where === "game" ? "game" : "menu"; if (me.where !== w) { me.where = w; push(p); } break; }
      case "avatar": me.avatar = cleanAvatar(body.avatar); if (body.color !== undefined) me.color = cleanColor(body.color); if (body.look !== undefined) me.look = cleanLook(body.look); push(p); break;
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
        p.host = me; tellHost(p); push(p); break;
      }
      case "kick": {
        if (p.host !== me) throw new PartyError("Nur der Host kann jemanden entfernen.", 403);
        const who = body.id ? p.members.find((m) => m.id === String(body.id)) : p.members[+body.index];
        if (!who || who === me) break;
        const pg = liveGame(p);
        remove(p, who, "kicked");
        // out of the running room too, like a kick from the admin panel (a computer takes the seat); they may join again
        if (pg) askGame(pg.id, { t: "kick", soft: true, code: pg.room, id: who.id, name: who.name }).catch(() => {});
        break;
      }
      case "closeGame": { // the host left the game: the room closes, so everybody is back in the party
        const pg = liveGame(p);
        if (p.host !== me || !pg || pg.room !== body.room) break;
        await askGame(pg.id, { t: "close", code: pg.room }).catch(() => {}); // it may be closed already
        if (p.game === pg) { pg.status = { exists: false }; pg.statusKey = JSON.stringify(pg.status); push(p); }
        break;
      }
      case "ping": break;
      case "reseat": break; // old pages: the ticket always works, there is nothing to fetch any more
      default: throw new PartyError("Unbekannte Aktion.");
    }
    return {};
  }

  function sweep() {
    for (const p of [...parties.values()]) {
      if (p.members.some(online)) touch(p); // somebody is here: a long game without a single party action does not age the party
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
          if (j && typeof j.exists === "boolean") st = j.exists ? { exists: true, members: Array.isArray(j.members) ? j.members : [], watchers: Array.isArray(j.watchers) ? j.watchers : [], host: typeof j.host === "string" ? j.host : "", bans: Array.isArray(j.bans) ? j.bans : [] } : { exists: false };
        } catch (e) { /* the game server is busy or old: no status, the page falls back to its own idea */ } finally { clearTimeout(t); }
        const key = JSON.stringify(st);
        if (p.game === pg && pg.statusKey !== key) { pg.status = st; pg.statusKey = key; if (st && st.exists) followRoom(p, pg, st); push(p); }
      }
    } finally { polling = false; }
  }
  const poller = setInterval(refresh, STATUS_MS);
  poller.unref();

  // ---------- admin panel: the caller (server.js) has checked who is asking ----------
  async function askGame(gameId, body, ms = 2500) {
    const g = games().find((x) => x.id === gameId);
    if (!g || !g.status) throw new PartyError("Dieses Spiel gibt es nicht.", 404);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetchImpl(new URL(g.status).origin + "/party-admin", {
        method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-party-secret": secret }, body: JSON.stringify(body)
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) throw new PartyError(String((j && j.error) || `${g.name} hat unerwartet geantwortet.`).slice(0, 200), 502);
      return j;
    } catch (e) {
      if (e instanceof PartyError) throw e;
      throw new PartyError(`${g.name} ist gerade nicht erreichbar.`, 502);
    } finally { clearTimeout(t); }
  }
  async function adminList() {
    const list = games().filter((g) => g.status), down = [], rooms = [];
    await Promise.all(list.map(async (g) => {
      try { for (const r of (await askGame(g.id, { t: "list" })).rooms || []) rooms.push(Object.assign({}, r, { game: g.id, gameName: g.name })); } catch (e) { down.push(g.name); }
    }));
    return {
      parties: [...parties.values()].map((p) => {
        const pg = liveGame(p);
        return { code: p.code, idle: p.members.some(online) ? 0 : now() - p.touched, here: p.members.some(online), game: pg ? { id: pg.id, room: pg.room } : null,
          members: p.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, online: online(m), loc: whereIs(p, m), host: m === p.host })) };
      }),
      rooms, down: down.sort(), bans: bans.filter((b) => b.until > now()).map(({ id, name, until }) => ({ id, name, until }))
    };
  }
  // b: { t, party, id, name, game, room }, ip: the admin's own address, which is never banned
  async function adminAct(b, ip) {
    const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
    const t = str(b.t, 20), game = str(b.game, 24), room = str(b.room, 8), name = str(b.name, 40), id = str(b.id, 24);
    const p = b.party ? parties.get(str(b.party, 8)) : null;
    switch (t) {
      case "skip": await askGame(game, { t: "skip", code: room, name }); return {};
      case "closeRoom": await askGame(game, { t: "close", code: room }); return {};
      case "endGame": await askGame(game, { t: "end", code: room }); return {};
      case "closeParty": {
        if (!p) throw new PartyError("Diese Party gibt es nicht mehr.", 404);
        const pg = liveGame(p);
        for (const m of [...p.members]) remove(p, m, "kicked");
        if (pg) await askGame(pg.id, { t: "close", code: pg.room }).catch(() => {}); // it may be closed already
        return {};
      }
      case "kick": case "ban": {
        const ban = t === "ban", m = p && (p.members.find((x) => x.id === id) || p.members.find((x) => sameName(x.name, name)));
        let done = false, note = "";
        if (m) {
          if (ban) {
            if (!m.ip) note = "Die Adresse ist gerade nicht bekannt, deshalb gilt die Sperre nur für diesen Raum.";
            else if (ip && net(m.ip) === net(ip)) note = "Diese Person nutzt denselben Anschluss wie du, deshalb gilt die Sperre nur für diesen Raum.";
            else {
              const n = net(m.ip);
              bans = bans.filter((x) => x.net !== n && x.until > now()).concat({ id: id8(), net: n, name: m.name, until: now() + BAN_MS }).slice(-MAX_BANS);
              saveBans();
            }
          }
          remove(p, m, "kicked"); done = true;
        } else if (ban) note = "Diese Person ist in keiner Party mehr, deshalb gilt die Sperre nur für diesen Raum.";
        const pg = p && liveGame(p), at = game && room ? { id: game, room } : pg ? { id: pg.id, room: pg.room } : null;
        if (at) {
          try { await askGame(at.id, { t: "kick", code: at.room, id: m ? m.id : id, name: m ? m.name : name, ban }); done = true; }
          catch (e) { if (!done) throw e; } // out of the party, and not in the room (any more)
        }
        if (!done) throw new PartyError("Diese Person ist nicht mehr da.", 404);
        return note ? { note } : {};
      }
      case "unban": bans = bans.filter((x) => x.id !== id); saveBans(); return {};
      default: throw new PartyError("Unbekannte Aktion.");
    }
  }

  // is this game room still there? For the start page's "Zurück ins Spiel": { exists: true | false | null }, null = could not find out
  // (game server down, too many tries). Only misses count towards the limit, so it is no way to search for open rooms.
  async function roomExists(gameId, code, ip) {
    const g = games().find((x) => x.id === gameId);
    if (!g || !g.status || !/^[A-Z]{4}$/.test(String(code || ""))) return { exists: false };
    if (!secret || tooMany(ip, "room", L.roomMax)) return { exists: null };
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2000);
    try {
      const r = await fetchImpl(new URL(g.status).origin + "/party-status", {
        method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-party-secret": secret }, body: JSON.stringify({ code })
      });
      const j = r.ok ? await r.json().catch(() => null) : null;
      if (!j || typeof j.exists !== "boolean") return { exists: null };
      if (!j.exists) note(ip, "room");
      return { exists: j.exists };
    } catch (e) { return { exists: null }; } finally { clearTimeout(t); }
  }

  // public facts for a link preview (Discord & co): nothing that lets you into the party
  // the link preview must not become a free way to try codes
  function peek(code, ip) {
    if (tooMany(ip, "wrong", L.wrongMax)) return null;
    const p = find(code);
    if (!p) { note(ip, "wrong"); return null; }
    const pg = liveGame(p), g = pg && games().find((x) => x.id === pg.id);
    return { code: p.code, host: p.host.name, count: p.members.length, game: g ? g.name : null };
  }

  return { create, join, attach, act, peek, roomExists, isBanned, adminList, adminAct, sweep, refresh, flush, count: () => parties.size, close: () => { clearInterval(timer); clearInterval(poller); flush(); } };
}

module.exports = { createParties, PartyError };
