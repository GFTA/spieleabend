// Shared server for every Spieleabend game: serves the web app and runs the online rooms
// over WebSockets. Rooms, waiting room and ready-up, back to the waiting room after a game, reconnecting, computer
// players, the turn clock, closing a room and idle cleanup all live here, once. A game's
// own server.js only hands over its engine (public/game.js) and a few game-specific hooks:
//
//   require("../shared/room-server.js")({
//     dir: __dirname, Game, id: "uno", title: "Uno", maxPlayers: 10, reactions: [...],
//     newRoom(msg)            -> the settings a new room starts with ({ goal, rules, ... })
//     roomFields(room)        -> those settings as sent to the players with every room update
//     settings(room, msg)     -> host changes settings in the waiting room ({t:"settings"})
//     handlers: { t(room, msg, ctx) }  extra messages (Uno's {t:"rules"}, {t:"goal"}, ...)
//     newGame(room, players)  -> a fresh game state for these members
//     // optional:
//     watchers: 20            -> a full room lets people watch instead of turning them away
//     botPlan(room, ctx)      -> { key, delay, pi } for the next computer move, or null (or "default": the usual plan, the one whose turn it is)
//     botMove(room, pi, ctx)  -> make that move, true if it happened (default: Game.botMove)
//     turnClock(room)         -> key of the running 30 s turn clock (Game.TURN_MS), or null
//     minPlayers: 4           -> fewer players (computers count) cannot start (default 2)
//     chatBlock(room, pid, what) -> a text when this person (-1: a watcher) may not use the chat (what "react": the reactions) right now, else null
//     hostHandover: true      -> when the host goes offline, the next person online becomes host
//     legacyPath, metaName    -> old /info alias and the version <meta> name
//   })  -> { server, wss, rooms }
//
// Start a game with `node server.js` (PORT, HOST, DATA_DIR, BOT_MS and RATE_PER_S, the messages per second
// one connection may send, are optional env vars).
"use strict";

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { createRequire } = require("module");

// everything comes from this origin ('unsafe-inline': the pages' own styles and the bot check Cloudflare injects)
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ";
const HSTS = "max-age=15552000"; // browsers ignore it over plain http (local network, tests)

module.exports = function roomServer(g) {
  const Game = g.Game;
  // npm packages come from the game's own node_modules, this folder has none
  const gameRequire = createRequire(path.join(g.dir, "server.js"));
  const { WebSocketServer } = gameRequire("ws");
  const QR_LIB = gameRequire.resolve("qrcode-generator/qrcode.js");

  const PORT = process.env.PORT ? +process.env.PORT : 8080; // "0" = any free port (tests)
  const HOST = process.env.HOST || "0.0.0.0";
  const PUBLIC = path.join(g.dir, "public");
  const DATA_DIR = process.env.DATA_DIR || path.join(g.dir, "data");
  const SAVE_FILE = path.join(DATA_DIR, "rooms.json");
  const MAX_PLAYERS = g.maxPlayers;
  const MIN_PLAYERS = Math.max(2, g.minPlayers || 2);
  const MAX_WATCHERS = g.watchers || 0;
  const MAX_ROOMS = 200;
  const CHAT_MAX = 200, CHAT_KEEP = 100; // characters per chat line, lines kept per room
  const ROOM_TTL = 12 * 3600 * 1000;
  const IDLE_TTL = 5 * 60 * 1000; // close a room nobody has touched in a while, even mid-game
  const LEAVE_VOTE_MS = +process.env.LEAVE_VOTE_MS || 45 * 1000; // soft timeout for mid-game leave votes
  const BOT_MS = +process.env.BOT_MS || 1100; // how long a computer player "thinks" (default bot plan)
  const A = require("./avatars.js");
  const BOT_AVATAR = Game.BOT_AVATAR || A.BOT;
  const avatarOf = (a) => { const u = A.upgrade(a); return Game.AVATARS.includes(u) ? u : A.FREE[crypto.randomInt(A.FREE.length)]; };
  const COLORS = require("./avatars.js").COLORS;
  const colorOf = (c) => (COLORS.includes(c) ? c : "");
  const lookOf = (x) => require("./progress.js").cleanCard(x); // the visiting card (level, skins) of a player, or null

  const TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8"
  };

  // ---------- rooms ----------
  /** code -> { code, host, ...settings, members: [{ name, secret, avatar, bot, standIn, lobby, ready }], state, touched } */
  const rooms = new Map();
  /** code -> Set<ws> */
  const sockets = new Map();
  // A connection that is gone is not a "leave" at once: a server restart (deploy), a tunnel hiccup or a phone that changes network all
  // reconnect within seconds. Only after this long without a socket the others are asked (bot or wait). 0 = at once (tests).
  const DROP_GRACE_MS = process.env.DROP_GRACE_MS != null ? Math.max(0, +process.env.DROP_GRACE_MS || 0) : 12 * 1000;
  const CHAT_BURST = 5, CHAT_WINDOW = 10000, chatTimes = new WeakMap(); // room -> who -> times of the last lines
  const graceTimers = new Map(); // "CODE:pid" -> timer
  const LOADING_MS = 30 * 1000;
  const loadTimers = new Map(); // code -> timer that re-announces the room when the "still loading" grace period ends

  function loadRooms() {
    try {
      const list = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8"));
      for (const r of list) if (Date.now() - r.touched < ROOM_TTL) rooms.set(r.code, r);
      for (const r of rooms.values()) {
        schedule(r); if (r.leaveVote) armLeaveVoteTimer(r); // bots, clocks and leave votes carry on after a restart
        // after a restart nobody is connected yet: everybody gets the grace time to come back before anybody counts as gone
        if (r.state && DROP_GRACE_MS > 0) r.members.forEach((m, i) => { if (!m.bot) armDrop(r, i); });
      }
      console.log(`${rooms.size} Räume aus ${SAVE_FILE} geladen`);
    } catch (e) { /* first start */ }
  }
  let saveTimer = null;
  function saveNow() {
    clearTimeout(saveTimer);
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(SAVE_FILE + ".tmp", JSON.stringify([...rooms.values()]));
      fs.renameSync(SAVE_FILE + ".tmp", SAVE_FILE);
    } catch (e) { console.error("Speichern fehlgeschlagen:", e.message); }
  }
  function saveRooms() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
  }
  // a timer callback that throws must not take the whole server, and with it every room, down
  const guard = (what, fn) => () => { try { fn(); } catch (e) { console.error(`${g.id}: ${what} fehlgeschlagen:`, e); } };

  function newCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I/O to avoid mix-ups with 1/0
    for (;;) {
      let c = "";
      for (let i = 0; i < 4; i++) c += A[crypto.randomInt(A.length)];
      if (!rooms.has(c)) return c;
    }
  }
  // the same cleaning as the party server (invisible and control characters out, emoji not cut in half): a name cannot imitate another one
  const NAME_JUNK = new RegExp("[" + [[0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0xfff9, 0xfffb]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");
  const cleanName = (n) => {
    let t = typeof n === "string" || typeof n === "number" ? String(n) : "";
    // junk out first: an invisible character between a letter and its accent would otherwise survive NFC once and compose on the second pass
    t = t.replace(NAME_JUNK, "");
    try { t = t.normalize("NFC"); } catch (e) { /* keep as is */ }
    t = t.replace(/\s+/g, " ").trim().slice(0, 18);
    if (/[\ud800-\udbff]$/.test(t)) t = t.slice(0, -1);
    return t.trim();
  };
  // Rooms are made by the party (hub). Opening one by hand over the socket (create / join by code) is for tests and local development:
  // in production it is off, so nobody can fill the server with rooms or take a seat by guessing a code and a name.
  const OPEN_ROOMS = process.env.OPEN_ROOMS ? process.env.OPEN_ROOMS !== "0" : process.env.NODE_ENV !== "production";

  function online(code) {
    const on = new Set();
    for (const ws of sockets.get(code) || []) if (ws.pid != null && ws.pid >= 0) on.add(ws.pid);
    return on;
  }
  // spectators: sockets with pid -1 and a name, they watch the table without any secrets
  const watchers = (code) => [...(sockets.get(code) || [])].filter((ws) => ws.pid === -1).map((ws) => ws.watchName);
  function watch(ws, room, name) {
    detach(ws);
    ws.code = room.code; ws.pid = -1; ws.watchName = name;
    if (!sockets.has(room.code)) sockets.set(room.code, new Set());
    sockets.get(room.code).add(ws);
    send(ws, { t: "watching", code: room.code, name });
    send(ws, { t: "chatlog", list: room.chat || [] });
    broadcast(room);
  }

  // ---------- computer players and clocks ----------
  // Three timers per room: the next computer move, the engine's own deadline (UNO window,
  // shot clock, ...) and the server's 30 s turn clock. schedule() runs after every change.
  const botTimers = new Map();  // code -> { key, t }
  const deadTimers = new Map(); // code -> timeout
  const turnTimers = new Map(); // code -> { key, t, ends }
  const leaveVoteTimers = new Map(); // code -> timeout for soft leave-vote resolve
  const moves = new Map();      // code -> counter of applied actions, tells one bot move from the next
  const bump = (room) => moves.set(room.code, (moves.get(room.code) || 0) + 1);

  function clearTimer(map, code) { const x = map.get(code); if (x) clearTimeout(x.t || x); map.delete(code); }
  function armDrop(room, pid, ms = DROP_GRACE_MS, last = false) {
    const key = room.code + ":" + pid;
    clearTimeout(graceTimers.get(key));
    const t = setTimeout(guard("Verbindungsabbruch", () => {
      graceTimers.delete(key);
      if (rooms.get(room.code) !== room || !room.state || room.leaveVote || !inGame(room, pid)) return; // (a running vote: resolveLeaveVote comes back to this seat)
      const m = room.members[pid];
      if (!m || m.bot || online(room.code).has(pid)) return;
      if (gameOver(room.state)) { maybeAgain(room); return; } // the votes on the result sheet no longer wait for this person
      if (deserted(room)) { // nobody at the table could vote, but somebody waits: as long as a vote would take, then the table is free
        if (!last) return armDrop(room, pid, LEAVE_VOTE_MS, true);
        if (freeTable(room)) { broadcast(room); saveRooms(); }
        return;
      }
      startLeaveVote(room, pid);
      broadcast(room); saveRooms();
    }), ms);
    if (t.unref) t.unref();
    graceTimers.set(key, t);
  }
  // everybody who is still gone and was not asked about yet gets their own vote, one after the other (only while somebody is here to vote)
  function armGone(room) {
    if (!room.state || room.leaveVote || gameOver(room.state)) return;
    const on = online(room.code);
    const gone = room.members.map((_, i) => i).filter((i) => inGame(room, i) && !room.members[i].bot && !on.has(i) && !room.members[i].waited);
    if (!gone.length || !(deserted(room) || room.members.some((m, i) => inGame(room, i) && !m.bot && on.has(i)))) return;
    for (const i of gone) if (!graceTimers.has(room.code + ":" + i)) armDrop(room, i, 0); // no timer left: the grace time is over already
  }
  function clearTimers(code) { for (const [k, t] of graceTimers) if (k.startsWith(code + ":")) { clearTimeout(t); graceTimers.delete(k); } clearTimer(botTimers, code); clearTimer(deadTimers, code); clearTimer(turnTimers, code); clearTimer(loadTimers, code); clearLeaveVoteTimer(code); moves.delete(code); }

  // Mid-game leave: remaining players vote bot vs wait (same for every game).
  // leaveVote keeps the member + secret so reconnect still works; bot path uses standIn.
  function clearLeaveVoteTimer(code) { const t = leaveVoteTimers.get(code); if (t) clearTimeout(t); leaveVoteTimers.delete(code); }
  function publicLeaveVote(lv) {
    if (!lv) return null;
    return { seat: lv.seat, name: lv.name, started: lv.started, votes: Object.assign({}, lv.votes), left: Math.max(0, LEAVE_VOTE_MS - (Date.now() - lv.started)), total: LEAVE_VOTE_MS };
  }
  function clearLeaveVote(room) { clearLeaveVoteTimer(room.code); delete room.leaveVote; }
  function installStandIn(room, seat) {
    const m = room.members[seat];
    if (!m || !room.state || !room.state.players[seat]) return;
    m.bot = true; m.standIn = true; // keep secret/name/avatar so reconnect hands the seat back
    room.state.players[seat].bot = true;
    if (Game.resetClock && room.state.phase === "play") Game.resetClock(room.state);
    room.touched = Date.now();
  }
  // the computer hands the seat back to its person
  function endStandIn(room, seat) {
    const m = room.members[seat];
    m.bot = false; delete m.standIn;
    if (room.state && room.state.players[seat]) room.state.players[seat].bot = false;
  }
  // back at the table: also somebody who sat in the waiting room while the computer played on for them
  function takeSeatBack(room, seat) {
    endStandIn(room, seat);
    if (holdsSeat(room, seat)) room.members[seat].lobby = false;
  }
  function eligibleLeaveVoters(room) {
    const on = online(room.code), seat = room.leaveVote && room.leaveVote.seat;
    return room.members.map((_, i) => i).filter((i) => i !== seat && inGame(room, i) && !room.members[i].bot && on.has(i));
  }
  function armLeaveVoteTimer(room) {
    clearLeaveVoteTimer(room.code);
    if (!room.leaveVote) return;
    const left = Math.max(0, LEAVE_VOTE_MS - (Date.now() - room.leaveVote.started));
    leaveVoteTimers.set(room.code, setTimeout(guard("Leave-Abstimmung", () => {
      leaveVoteTimers.delete(room.code);
      if (rooms.get(room.code) !== room || !room.leaveVote) return;
      resolveLeaveVote(room);
    }), left).unref());
  }
  function startLeaveVote(room, pid) {
    if (room.leaveVote || !room.state || gameOver(room.state) || !inGame(room, pid)) return;
    const m = room.members[pid];
    if (!m || m.bot) return;
    room.leaveVote = { seat: pid, name: m.name, secret: m.secret, started: Date.now(), votes: {} };
    armLeaveVoteTimer(room);
    room.touched = Date.now();
  }
  function resolveLeaveVote(room) {
    const lv = room.leaveVote;
    if (!lv) return;
    const eligible = eligibleLeaveVoters(room);
    let bots = 0, waits = 0;
    // all voted → count every eligible vote; soft timeout → majority among cast; none cast / no eligible → wait
    const pool = !eligible.length ? []
      : eligible.every((i) => lv.votes[i]) ? eligible
      : eligible.filter((i) => lv.votes[i]);
    for (const i of pool) { if (lv.votes[i] === "bot") bots++; else waits++; }
    const seat = lv.seat;
    clearLeaveVote(room);
    if (bots > waits) installStandIn(room, seat); // tie prefers wait
    else if (eligible.length && room.members[seat]) room.members[seat].waited = true; // they decided to wait: not asked again until the person was back
    room.touched = Date.now();
    broadcast(room); saveRooms();
    armGone(room); // somebody else may have dropped out during this vote
  }
  function maybeResolveLeaveVote(room) {
    if (!room.leaveVote) return false;
    const eligible = eligibleLeaveVoters(room);
    if (!eligible.length || eligible.every((i) => room.leaveVote.votes[i])) { resolveLeaveVote(room); return true; }
    return false;
  }

  // the default computer player: the one whose turn it is moves after BOT_MS
  function defaultBotPlan(room) {
    const S = room.state;
    if (!Game.botMove || S.phase !== "play" || !S.players[S.cur] || !S.players[S.cur].bot) return null;
    return { key: `bot:${moves.get(room.code) || 0}`, delay: BOT_MS, pi: S.cur };
  }
  function defaultBotMove(room, pi) {
    const a = Game.botMove(room.state, pi);
    return !!a && apply(room, pi, a).ok;
  }

  function schedule(room) {
    const S = room.state, code = room.code;
    clearTimer(deadTimers, code);
    if (!S || !rooms.has(code)) { clearTimer(botTimers, code); clearTimer(turnTimers, code); return; }
    // the engine's own deadline: always re-armed, it counts to a fixed point in time
    const ms = Game.nextDeadline ? Game.nextDeadline(S) : -1;
    if (ms >= 0) deadTimers.set(code, setTimeout(guard("Zeitschritt", () => {
      deadTimers.delete(code);
      if (rooms.get(code) !== room || room.state !== S) return;
      const events = Game.tick(S);
      if (events.length) { bump(room); broadcast(room, events); saveRooms(); }
      else schedule(room);
    }), ms + 30).unref());
    if (S.phase === "roundEnd") { clearTimer(botTimers, code); clearTimer(turnTimers, code); return; }
    // the next computer move, restarted only when it is a different move than the waiting one
    let plan = g.botPlan ? g.botPlan(room, ctx) : "default";
    if (plan === "default") plan = defaultBotPlan(room); // a game's botPlan may hand the ordinary case back
    plan = plan || { key: null };
    const old = botTimers.get(code);
    if (!old || old.key !== plan.key) {
      clearTimer(botTimers, code);
      if (plan.key) botTimers.set(code, { key: plan.key, t: setTimeout(guard("Computerzug", () => {
        botTimers.delete(code);
        if (rooms.get(code) !== room || room.state !== S) return;
        const done = asMachine(() => (g.botMove ? g.botMove(room, plan.pi, ctx) : defaultBotMove(room, plan.pi)));
        if (!done) schedule(room); // try again after another pause
      }), plan.delay).unref() });
    }
    // the 30 s turn clock (house rule): runs out into a {t:"timeout"} only the server may send
    const tkey = g.turnClock ? g.turnClock(room) : null;
    if (tkey) {
      const t = turnTimers.get(code);
      if (!t || t.key !== tkey) {
        clearTimer(turnTimers, code);
        turnTimers.set(code, { key: tkey, ends: Date.now() + Game.TURN_MS, t: setTimeout(guard("Zugzeit", () => {
          turnTimers.delete(code);
          if (room.state === S && g.turnClock(room) === tkey) asMachine(() => apply(room, S.cur, { t: "timeout" }));
        }), Game.TURN_MS).unref() });
      }
    } else clearTimer(turnTimers, code);
  }

  // computer moves and clock run-outs must not count as activity, or a room nobody is in never closes
  let machine = false;
  function asMachine(fn) { machine = true; try { return fn(); } finally { machine = false; } }

  // apply an action for player pi and tell everybody; run-out deadlines are resolved first
  function apply(room, pi, a) {
    const expired = Game.tick ? Game.tick(room.state) : [];
    const res = Game.act(room.state, pi, a);
    if (!machine) room.touched = Date.now();
    if (res.ok || expired.length) {
      bump(room);
      broadcast(room, expired.concat(res.ok ? res.events || [] : []));
      saveRooms();
    }
    return res;
  }

  function broadcast(room, events) {
    const on = online(room.code);
    if (room.state && gameOver(room.state)) {
      if (room.leaveVote) clearLeaveVote(room); // nobody is waited for any more
      // who watched the computer play on for them from the waiting room is a normal member again
      room.members.forEach((m, i) => { if (m.standIn && m.lobby && on.has(i)) endStandIn(room, i); });
    }
    // in a party room the party host is the host whenever they are here, and nobody takes over while their page is still loading
    const boss = room.partyHost ? room.members.findIndex((m) => !m.bot && m.pid === room.partyHost) : -1;
    const awaited = boss >= 0 && !room.members[boss].connected && !on.has(boss) && Date.now() - room.partyAt < LOADING_MS;
    // the host went away: the next person who is still here takes over (games with hostHandover)
    // a computer standing in for the host cannot start, kick or close anything: a person who is here takes over (else the room would be stuck)
    if (room.members[room.host] && room.members[room.host].bot) {
      const h = room.members.findIndex((m, i) => !m.bot && on.has(i));
      if (h >= 0) room.host = h;
    }
    if (g.hostHandover && !awaited && !on.has(room.host)) { const h = room.members.findIndex((m, i) => !m.bot && on.has(i)); if (h >= 0) room.host = h; }
    if (boss >= 0 && on.has(boss)) room.host = boss;
    schedule(room);
    const clock = turnTimers.get(room.code);
    const members = room.members.map((m, i) => ({
      name: m.name, online: !!m.bot || on.has(i), bot: !!m.bot, ...(m.standIn ? { standIn: true } : {}), avatar: m.bot && !m.standIn ? BOT_AVATAR : avatarOf(m.avatar), color: m.bot ? "" : colorOf(m.color), ...((!m.bot || m.standIn) && m.look ? { look: m.look } : {}),
      lobby: !!room.state && !inGame(room, i), ready: !!m.ready, ...(m.away && !m.bot ? { away: true } : {}), ...(m.rematch ? { rematch: true } : {}), ...(m.playon ? { playon: true } : {}),
      // seated by the party but the page is still loading: the host waits a moment for them instead of starting without them
      ...(!m.bot && !m.connected && !on.has(i) && room.partyAt && Date.now() - room.partyAt < LOADING_MS ? { loading: true } : {})
    }));
    const seen = watchers(room.code), fields = g.roomFields(room);
    const loadLeft = members.some((m) => m.loading) ? Math.max(0, LOADING_MS - (Date.now() - room.partyAt)) : 0;
    if (loadLeft) { clearTimeout(loadTimers.get(room.code)); const t = setTimeout(guard("Ladezeit", () => { loadTimers.delete(room.code); if (rooms.get(room.code) === room) broadcast(room); }), loadLeft + 100); if (t.unref) t.unref(); loadTimers.set(room.code, t); }
    for (const ws of sockets.get(room.code) || []) {
      if (ws.pid == null) continue;
      const viewer = room.state && ws.pid >= 0 && ws.pid < room.state.players.length ? ws.pid : -1;
      send(ws, Object.assign({ t: "room", code: room.code, you: ws.pid, host: room.host, party: room.party || null, ...(room.cfg || room.state ? {} : { fresh: true }), ...(ws.pid === room.host && room.bans && room.bans.length ? { bans: room.bans.map((b) => b.name) } : {}) }, fields, {
        members, loadLeft, watchers: seen, leaveVote: publicLeaveVote(room.leaveVote),
        turnLeft: clock ? Math.max(0, clock.ends - Date.now()) : 0, turnPid: clock && room.state ? room.state.cur : -1, ...(canPlayOn(room.state) ? { playOnVoters: playOnVoters(room) } : {}),
        view: room.state ? Game.view(room.state, viewer) : null, events: Game.redact ? (events || []).map((e) => Game.redact(e, viewer)) : events || [] // hidden cards stay hidden
      }));
    }
  }
  function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

  function attach(ws, room, pid) {
    detach(ws);
    ws.code = room.code;
    ws.pid = pid;
    if (!sockets.has(room.code)) sockets.set(room.code, new Set());
    sockets.get(room.code).add(ws);
    room.touched = Date.now();
    const m = room.members[pid];
    clearTimeout(graceTimers.get(room.code + ":" + pid)); graceTimers.delete(room.code + ":" + pid); // back in time: nothing happened
    if (room.leaveVote && room.leaveVote.seat === pid) clearLeaveVote(room); // back during the vote: cancel it
    if (m.bot && m.standIn) takeSeatBack(room, pid); // back from a break: the computer hands the seat back
    m.connected = true; delete m.waited; delete m.away;
    send(ws, { t: "joined", code: room.code, pid, secret: m.secret });
    send(ws, { t: "chatlog", list: room.chat || [] });
    armGone(room); // others may have dropped out while nobody was here to vote
  }
  function detach(ws) {
    if (!ws.code) return;
    const code = ws.code, pid = ws.pid;
    const set = sockets.get(code);
    if (set) { set.delete(ws); if (!set.size) sockets.delete(code); }
    const room = rooms.get(code);
    ws.code = null; ws.pid = null;
    if (!room) return;
    if (closing) return; // the server is shutting down: everybody "drops" at once, that says nothing about the players
    // phone kill / drop mid-game: after the grace time the same leave vote as for an explicit leave (if none is running yet)
    if (pid != null && pid >= 0 && room.state && inGame(room, pid)) {
      const m = room.members[pid];
      if (m && !m.bot && !online(code).has(pid)) {
        if (DROP_GRACE_MS > 0) armDrop(room, pid); else startLeaveVote(room, pid);
      }
      if (room.leaveVote) maybeResolveLeaveVote(room); // voter dropped: maybe everyone else already voted
    }
    if (settleOver(room)) return;
    if (DROP_GRACE_MS > 0 || !maybeAgain(room)) broadcast(room);
  }

  const KICK_BAN_MS = 5 * 60 * 1000;
  function banned(room, name) {
    const t = room.banned && room.banned[String(name).toLowerCase()];
    if (!t) return false;
    if (t > Date.now()) return true;
    delete room.banned[String(name).toLowerCase()];
    return false;
  }

  // While a game runs, member i is seat i, also for somebody who sits in the waiting room: such a seat is never taken out,
  // the computer plays it (or it just stays, for somebody who is through already).
  const holdsSeat = (room, i) => !!room.state && !gameOver(room.state) && i >= 0 && i < room.state.players.length;
  // tell every connection of a seat (somebody may have two tabs open) that it is out, and let go of it
  function letGo(room, pid, msg) {
    for (const s of [...(sockets.get(room.code) || [])]) if (s.pid === pid) { send(s, msg); detach(s); }
  }

  // take a seat out of the waiting room and shift everyone behind it (its sockets are gone already, see letGo)
  function removeMember(room, pid) {
    // While a game exists, member i is seat i. Somebody who went back to the waiting room after the game still holds a seat of the
    // finished game: taking him out would slide everybody behind him onto the wrong seat, so the finished table is closed first.
    if (room.state && pid < room.state.players.length) toLobby(room);
    room.members.splice(pid, 1);
    for (const s of sockets.get(room.code) || []) if (s.pid > pid) s.pid--;
    if (room.host > pid) room.host--;
    else if (room.host === pid) {
      const on = online(room.code), here = room.members.findIndex((m, i) => !m.bot && on.has(i));
      room.host = here >= 0 ? here : Math.max(0, room.members.findIndex((m) => !m.bot)); // somebody who is here, so the room is not stuck
    }
  }
  // no person left among the members: somebody who only watches the computer play for them gets the seat back, else the room closes
  function nobodyLeft(room) {
    if (room.members.some((m) => !m.bot)) return false;
    const on = online(room.code), i = room.members.findIndex((m, k) => m.standIn && on.has(k));
    if (i < 0) return true;
    takeSeatBack(room, i);
    return false;
  }

  // A party (start page group) asks for a room with everyone already seated, host first. More
  // people than seats: only those who got ready play (the host always), the rest watch if the game
  // has watchers. Each seat gets its secret, the phones open the game with it and resume that seat.
  function partyRoom(body) {
    const seen = new Set(), list = [];
    for (const m of (Array.isArray(body.members) ? body.members : []).slice(0, 40)) {
      const name = cleanName(m && m.name);
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      list.push({ id: String((m && m.id) || "").slice(0, 24), name, avatar: avatarOf(m.avatar), color: colorOf(m.color), look: lookOf(m.look) });
    }
    if (!list.length) return { error: "Die Party ist leer." };
    if (rooms.size >= MAX_ROOMS) return { error: "Der Server ist voll." };
    const seated = list.slice(0, MAX_PLAYERS); // host first, then in the order of the party
    const rest = list.filter((m) => !seated.includes(m));
    const watch = MAX_WATCHERS ? rest.slice(0, MAX_WATCHERS) : [];
    const r = Object.assign({ code: newCode(), host: 0, party: String(body.party || "").replace(/[^A-Z]/g, "").slice(0, 8) || null }, g.newRoom({}), {
      members: seated.map((m) => ({ name: m.name, secret: crypto.randomUUID(), avatar: m.avatar, color: m.color, look: m.look || null, ready: false, pid: m.id })), state: null, touched: Date.now(), partyAt: Date.now(), partyHost: seated[0].id
    });
    // whom the host banned from this party stays out of its next games
    for (const b of (Array.isArray(body.bans) ? body.bans : []).slice(0, 40)) {
      const name = cleanName(b && b.name); if (!name) continue;
      const id = String(b.id || "").slice(0, 24);
      (r.bans || (r.bans = [])).push({ id, name }); r.banned = r.banned || {};
      r.banned[name.toLowerCase()] = Date.now() + ROOM_TTL; if (id) r.banned["#" + id] = Date.now() + ROOM_TTL;
    }
    rooms.set(r.code, r); saveRooms();
    // the party matches people by id (names may be cleaned differently on the two sides), the names stay for older callers
    const idOf = new Map(list.map((m) => [m.name.toLowerCase(), m.id]));
    const out = rest.filter((m) => !watch.includes(m));
    return { code: r.code, max: MAX_PLAYERS, seats: r.members.map((m) => ({ name: m.name, secret: m.secret, id: idOf.get(m.name.toLowerCase()) || "" })),
      watch: watch.map((m) => m.name), watchIds: watch.map((m) => m.id), out: out.map((m) => m.name), outIds: out.map((m) => m.id) };
  }
  const PARTY_SECRET = process.env.PARTY_SECRET || "";
  // The party hands everybody a signed ticket for the room ("pt" in the game's address): { room, id, name, avatar, color, exp }, signed
  // with PARTY_SECRET. The game checks it itself, so there are no seat secrets to carry around and no second server to ask:
  // a valid ticket always ends in a seat (the same one again for the same person), or in watching, or in an honest "full".
  function verifyTicket(tok) {
    if (!PARTY_SECRET || typeof tok !== "string" || tok.length > 4000) return null; // a full visiting card makes about 1500
    const [b, sig] = tok.split(".");
    if (!b || !sig) return null;
    const want = crypto.createHmac("sha256", PARTY_SECRET).update(b).digest("base64url");
    if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
    let d;
    try { d = JSON.parse(Buffer.from(b, "base64url").toString("utf8")); } catch (e) { return null; }
    return d && typeof d === "object" && typeof d.exp === "number" && d.exp > Date.now() ? d : null;
  }
  function partyJoin(ws, msg) {
    const d = verifyTicket(msg.token), r = rooms.get(String(msg.code || "").toUpperCase());
    if (!r) return send(ws, { t: "gone", reason: "gone" });
    if (!d || d.room !== r.code) return send(ws, { t: "left", reason: "ticket" });
    const name = cleanName(d.name);
    if (!name) return send(ws, { t: "left", reason: "ticket" });
    const id = typeof d.id === "string" ? d.id.slice(0, 24) : "";
    if (banned(r, name) || (id && banned(r, "#" + id))) return send(ws, { t: "left", reason: "kicked" }); // before looking for a seat: a removed player's seat is still there mid-game
    let i = id ? r.members.findIndex((m) => m.pid === id) : -1;
    const byId = i >= 0;
    if (i < 0) i = r.members.findIndex((m) => m.name.toLowerCase() === name.toLowerCase());
    if (i >= 0) {
      const m = r.members[i];
      // the name alone opens a seat only when nobody else sits there (the same person after joining the party anew)
      if ((m.bot && !m.standIn) || (!byId && m.pid && online(r.code).has(i))) return send(ws, { t: "left", reason: "name" });
      if (id) m.pid = id;
      attach(ws, r, i); broadcast(r); return;
    }
    if (r.members.length < MAX_PLAYERS) {
      r.members.push({ name, secret: crypto.randomUUID(), avatar: avatarOf(d.avatar), color: colorOf(d.color), look: lookOf(d.look), pid: id, lobby: !!r.state });
      attach(ws, r, r.members.length - 1); broadcast(r); saveRooms(); return;
    }
    if (MAX_WATCHERS && watchers(r.code).length < MAX_WATCHERS) { ws.watchAvatar = avatarOf(d.avatar); ws.watchColor = colorOf(d.color); ws.watchLook = lookOf(d.look); return watch(ws, r, name); }
    send(ws, { t: "left", reason: "full" });
  }

  // ---------- the admin panel of the hub (POST /party-admin, only with PARTY_SECRET) ----------
  // The hub checks who the admin is; here the call is as trustworthy as the party server's others.
  // the seats the table is waiting for: the one whose move it is, or in a race (nobody's turn) everybody who is not through yet
  const actorOf = (S) => { const v = Game.view(S, -1); return Number.isInteger(v.actor) ? v.actor : null; }; // catan, monopoly: not always S.cur
  function waitingFor(room) {
    const S = room.state;
    if (!S || S.phase === "roundEnd") return [];
    const act = actorOf(S), w = act != null ? act : Game.waitingFor ? Game.waitingFor(S) : S.cur;
    return S.players.map((_, i) => i).filter((i) => inGame(room, i) && !room.members[i].bot && (w >= 0 ? i === w : w === -1 && !Game.waitingFor && !S.players[i].done && !S.players[i].out && !S.players[i].ready));
  }
  // "Überspringen": the game's own {t:"skip"} (what the host has too, some only take it from another seat). Games that only skip a
  // computer's seat (activity, scribble) see this one as a computer for that moment; without any skip the computer makes the move.
  function skipTurn(room, i) {
    const S = room.state;
    if (!waitingFor(room).includes(i)) return false;
    const p = S.players[i], turn = S.turn, free = S.players.findIndex((q, k) => k !== i && !q.out), other = free >= 0 ? free : i ? 0 : 1;
    const once = () => asMachine(() => {
      if (apply(room, other, { t: "skip", pi: i }).ok) return true;
      p.bot = true;
      try { return apply(room, other, { t: "skip", pi: i }).ok || (g.botMove ? !!g.botMove(room, i, ctx) : !!Game.botMove && defaultBotMove(room, i)); }
      finally { p.bot = false; }
    });
    let moved = once();
    // where a skip is one step of a longer turn (roll, buy, build, ...): on to the end of this turn
    for (let n = 0; moved && n < 60 && actorOf(S) != null && S.turn === turn && waitingFor(room).includes(i); n++) if (!once()) break;
    broadcast(room); saveRooms();
    return moved;
  }
  // out of the room for good (ms: how long they cannot come back). Mid-game the seat stays, the computer plays on in it.
  function throwOut(room, who, ms, forGood) {
    const id = String(who.id || "").slice(0, 24), name = cleanName(who.name), low = name.toLowerCase();
    let i = id ? room.members.findIndex((m) => m.pid === id && !m.bot) : -1;
    if (i < 0 && low) i = room.members.findIndex((m) => m.name.toLowerCase() === low && (!m.bot || m.standIn));
    const m = room.members[i];
    const gone = [...(sockets.get(room.code) || [])].filter((s) => (m ? s.pid === i : s.pid === -1 && String(s.watchName).toLowerCase() === low));
    const ban = room.banned || (room.banned = {});
    if (id) ban["#" + id] = Date.now() + ms;
    if (low) ban[low] = Date.now() + ms;
    // banned by the host: the party hears about it (partyStatus) and keeps the person out of its next games too
    if (forGood) room.bans = (room.bans || []).filter((b) => b.name.toLowerCase() !== low).concat({ id: (m && m.pid) || id, name: m ? m.name : name }).slice(-40);
    if (m) {
      if (id && m.name.toLowerCase() !== low) ban[m.name.toLowerCase()] = Date.now() + ms;
      if (m.pid) ban["#" + m.pid] = Date.now() + ms;
      if (inGame(room, i) || holdsSeat(room, i)) {
        if (room.leaveVote && room.leaveVote.seat === i) clearLeaveVote(room);
        installStandIn(room, i); m.lobby = false;
        m.secret = crypto.randomUUID(); delete m.pid; // neither the old seat secret nor the ticket opens this seat again
      }
    }
    for (const s of gone) { send(s, { t: "left", reason: "kicked" }); detach(s); }
    freeTable(room);
    if (m && !inGame(room, i) && !holdsSeat(room, i) && room.members[i] === m) removeMember(room, i);
    if (nobodyLeft(room)) closeRoom(room.code, "closed");
    else if (rooms.get(room.code) === room) { room.touched = Date.now(); if (!room.leaveVote || !maybeResolveLeaveVote(room)) broadcast(room); saveRooms(); }
    return !!m || gone.length > 0;
  }
  // where the members of a party room are: waiting room, in the game, watching
  function partyStatus(b) {
    const room = rooms.get(String(b.code || "").toUpperCase());
    if (!room) return { exists: false };
    const on = online(room.code);
    return {
      exists: true, started: !!room.state, free: Math.max(0, MAX_PLAYERS - room.members.length), max: MAX_PLAYERS,
      host: room.partyHost || "", bans: room.bans || [],
      members: room.members.map((m, i) => ({ pid: m.pid || "", name: m.name, online: on.has(i), state: inGame(room, i) ? "game" : "lobby" })),
      watchers: watchers(room.code)
    };
  }
  function partyAdmin(b) {
    if (b.t === "list") {
      return { rooms: [...rooms.values()].map((r) => {
        const on = online(r.code), turn = waitingFor(r);
        return { code: r.code, party: r.party || null, started: !!r.state, over: !!r.state && gameOver(r.state), idle: Date.now() - r.touched, max: MAX_PLAYERS, watchers: watchers(r.code),
          members: r.members.map((m, i) => ({ id: m.pid || "", name: m.name, avatar: m.bot && !m.standIn ? BOT_AVATAR : avatarOf(m.avatar), bot: !!m.bot, standIn: !!m.standIn, online: on.has(i), host: i === r.host, inGame: inGame(r, i), turn: turn.includes(i) })) };
      }) };
    }
    const room = rooms.get(String(b.code || "").toUpperCase());
    if (!room) return { error: "Diesen Raum gibt es nicht mehr." };
    if (b.t === "close") { settleEarly(room, true); closeRoom(room.code, "closed"); return { ok: true }; }
    if (b.t === "end") { if (room.state) { settleEarly(room); toLobby(room); room.touched = Date.now(); broadcast(room); saveRooms(); } return { ok: true }; }
    if (b.t === "kick") return throwOut(room, b, b.ban ? ROOM_TTL : b.soft ? 0 : KICK_BAN_MS) ? { ok: true } : { error: "Diese Person ist nicht mehr im Raum." };
    if (b.t === "host") { const m = room.members.find((x) => x.pid && x.pid === b.id); if (m) { room.partyHost = m.pid; broadcast(room); saveRooms(); } return { ok: !!m }; } // the party has another host now
    if (b.t === "skip") {
      const i = room.members.findIndex((m) => m.name.toLowerCase() === cleanName(b.name).toLowerCase());
      return i >= 0 && skipTurn(room, i) ? { ok: true } : { error: "Diese Person ist gerade nicht am Zug." };
    }
    return { error: "Unbekannte Aktion." };
  }

  const HUB_URL = (process.env.HUB_URL || "").replace(/\/$/, ""); // e.g. https://games.cool-kidz.net: the one public address
  const sameSecret = (a) => {
    const h = (x) => crypto.createHash("sha256").update(String(x || "")).digest();
    return !!PARTY_SECRET && crypto.timingSafeEqual(h(a), h(PARTY_SECRET));
  };

  // the person (no computer) a message is about: by place in the list, and still the one the sender saw there
  const person = (room, msg) => { const i = msg.i, m = room && Number.isInteger(i) ? room.members[i] : null; return m && !m.bot && (msg.name === undefined || m.name === msg.name) ? i : -1; };

  // what a game's hooks may use
  const ctx = { rooms, sockets, online, broadcast, saveRooms, apply, schedule, send, BOT_MS };

  function handle(ws, msg) {
    const err = (m) => send(ws, { t: "error", msg: m });
    const room = ws.code ? rooms.get(ws.code) : null;
    const isHost = !!room && ws.pid === room.host;

    switch (msg.t) {
      case "ping": return send(ws, { t: "pong" }); // clients check that a socket that looks open is still alive
      case "create": {
        if (!OPEN_ROOMS) return err("Räume entstehen über die Spieleabend-Party.");
        const name = cleanName(msg.name);
        if (!name) return err("Bitte gib deinen Namen ein.");
        if (rooms.size >= MAX_ROOMS) return err("Der Server ist voll. Versuch es später nochmal.");
        const r = Object.assign({ code: newCode(), host: 0 }, g.newRoom(msg), {
          members: [{ name, secret: crypto.randomUUID(), avatar: avatarOf(msg.avatar), color: colorOf(msg.color), look: lookOf(msg.look) }], state: null, touched: Date.now()
        });
        rooms.set(r.code, r);
        attach(ws, r, 0);
        broadcast(r); saveRooms();
        return;
      }
      case "join": {
        const r = rooms.get(String(msg.code || "").toUpperCase().trim());
        const name = cleanName(msg.name);
        if (!r) return err("Diesen Raum gibt es nicht. Prüf den Code.");
        if (!name) return err("Bitte gib deinen Namen ein.");
        // a party's room is entered through the party only (tickets and seat secrets), also to watch
        if (r.party || !OPEN_ROOMS) return err("Dieser Raum gehört zu einer Party. Tritt über die Party bei.");
        if (banned(r, name)) return err("Der Host hat dich aus diesem Raum entfernt. Versuch es in ein paar Minuten noch einmal.");
        const same = r.members.findIndex((m) => m.name.toLowerCase() === name.toLowerCase());
        if (same >= 0) {
          // same name: only allowed to take the seat back when that player is offline
          const m = r.members[same];
          if ((m.bot && !m.standIn) || online(r.code).has(same)) return err(`Der Name „${name}“ ist schon vergeben.`);
          attach(ws, r, same); broadcast(r); return;
        }
        if (r.members.length >= MAX_PLAYERS || (msg.watch && MAX_WATCHERS)) {
          if (!MAX_WATCHERS) return err(`Der Raum ist voll (${MAX_PLAYERS} Spieler).`);
          // full room (or asked to only watch): watch instead
          if (watchers(r.code).length >= MAX_WATCHERS) return err("Der Raum ist voll, auch zum Zuschauen.");
          ws.watchAvatar = avatarOf(msg.avatar); ws.watchColor = colorOf(msg.color); ws.watchLook = lookOf(msg.look);
          return watch(ws, r, name);
        }
        r.members.push({ name, secret: crypto.randomUUID(), avatar: avatarOf(msg.avatar), color: colorOf(msg.color), look: lookOf(msg.look), lobby: !!r.state });
        attach(ws, r, r.members.length - 1);
        broadcast(r); saveRooms();
        return;
      }
      case "partyjoin": return partyJoin(ws, msg);
      case "resume": {
        const r = rooms.get(String(msg.code || ""));
        const pid = r && msg.secret ? r.members.findIndex((m) => m.secret === msg.secret) : -1;
        if (pid < 0) return send(ws, { t: "gone" });
        attach(ws, r, pid); broadcast(r);
        return;
      }
      case "sit": { // a spectator takes a free seat in the waiting room (also while a game runs)
        if (room && ws.pid >= 0 && room.members[ws.pid].standIn) { // or somebody in the waiting room takes over from the computer again
          takeSeatBack(room, ws.pid); room.touched = Date.now();
          broadcast(room); saveRooms();
          return;
        }
        if (!room || ws.pid !== -1) return;
        if (room.members.length >= MAX_PLAYERS) return err(`Der Raum ist voll (${MAX_PLAYERS} Spieler).`);
        const name = ws.watchName;
        if (banned(room, name)) return err("Der Host hat dich aus diesem Raum entfernt.");
        if (room.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) return err(`Der Name „${name}“ ist schon vergeben.`);
        room.members.push({ name, secret: crypto.randomUUID(), avatar: avatarOf(ws.watchAvatar), color: colorOf(ws.watchColor), look: ws.watchLook || null, lobby: !!room.state });
        attach(ws, room, room.members.length - 1);
        broadcast(room); saveRooms();
        return;
      }
      case "ready": { // waiting room: ready for the next game
        if (!room || ws.pid == null || ws.pid < 0 || inGame(room, ws.pid) || (room.members[ws.pid].bot && !room.members[ws.pid].standIn)) return;
        room.members[ws.pid].ready = !!msg.on;
        room.touched = Date.now();
        broadcast(room); saveRooms();
        return;
      }
      case "rematch": { // after a game: vote for the same game again with the same players
        if (!room || !room.state || ws.pid == null || ws.pid < 0 || !inGame(room, ws.pid) || room.members[ws.pid].bot || !gameOver(room.state)) return;
        if (msg.on) room.members[ws.pid].rematch = true; else delete room.members[ws.pid].rematch;
        room.touched = Date.now();
        if (!maybeRematch(room)) { broadcast(room); saveRooms(); }
        return;
      }
      case "playon": { // after the winner is known: vote to keep playing until only one is left (the places 2, 3, … get played out)
        if (!room || !room.state || ws.pid == null || ws.pid < 0 || !canPlayOn(room.state) || !playOnVoters(room).includes(ws.pid)) return;
        if (msg.on) room.members[ws.pid].playon = true; else delete room.members[ws.pid].playon;
        room.touched = Date.now();
        if (!maybePlayOn(room)) { broadcast(room); saveRooms(); }
        return;
      }
      case "playonGo": { // the host does not wait for the others: carry on now (everybody who did not vote is just watching)
        if (!room || !isHost || !room.state || !canPlayOn(room.state)) return;
        if (!maybePlayOn(room, true)) return err("Es muss mindestens einer weiterspielen wollen.");
        return;
      }
      case "rematchGo": { // the host does not wait for the others: start now with everybody who voted
        if (!room || !isHost || !room.state || !gameOver(room.state)) return;
        if (!maybeRematch(room, true)) return err(`Es braucht mindestens ${MIN_PLAYERS} Spieler für eine Revanche.`);
        return;
      }
      case "lobby": { // after a game: back to the waiting room (the only way on; the host starts the next game from there)
        if (!room || !room.state || !inGame(room, ws.pid)) return;
        if (!gameOver(room.state)) return;
        room.members[ws.pid].lobby = true; room.members[ws.pid].ready = false; delete room.members[ws.pid].rematch; delete room.members[ws.pid].playon;
        room.touched = Date.now();
        if (!settleOver(room) && !maybeAgain(room)) { broadcast(room); saveRooms(); }
        return;
      }
      case "close": { // host closes the room for everyone
        if (!room || !isHost) return;
        settleEarly(room, true);
        closeRoom(room.code, "closed");
        return;
      }
      case "leave": {
        if (!room) return;
        const pid = ws.pid;
        if (pid === -1) { send(ws, { t: "left" }); detach(ws); return; }
        if (isHost && room.party) { settleEarly(room, true); closeRoom(room.code, "closed"); return; } // in a party everybody goes back together with the host
        if (inGame(room, pid)) { // at the table: keep the member + secret and (mid-game) start a leave vote (bot vs wait)
          startLeaveVote(room, pid);
          letGo(room, pid, { t: "left" });
          clearTimeout(graceTimers.get(room.code + ":" + pid)); graceTimers.delete(room.code + ":" + pid); // gone on purpose
          if (freeTable(room)) removeMember(room, pid);
          if (rooms.get(room.code) === room && room.state && gameOver(room.state)) maybeAgain(room);
        } else if (holdsSeat(room, pid)) { // from the waiting room while the others play on: the computer keeps the seat
          installStandIn(room, pid); room.members[pid].lobby = false;
          letGo(room, pid, { t: "left" });
          if (freeTable(room)) removeMember(room, pid);
        } else {
          const m = room.members[pid];
          letGo(room, pid, { t: "left" });
          if (room.members[pid] === m) removeMember(room, pid);
        }
        if (nobodyLeft(room)) closeRoom(room.code, "closed"); // the last person went: whoever still watches is told, nothing stays attached to a dead room
        else if (!room.leaveVote || !maybeResolveLeaveVote(room)) broadcast(room);
        saveRooms();
        return;
      }
      case "leaveVote": {
        if (!room || !room.leaveVote || ws.pid == null || ws.pid < 0) return;
        const choice = msg.choice === "bot" || msg.choice === "wait" ? msg.choice : null;
        if (!choice || !eligibleLeaveVoters(room).includes(ws.pid)) return;
        room.leaveVote.votes[ws.pid] = choice; // idempotent update
        room.touched = Date.now();
        if (!maybeResolveLeaveVote(room)) { broadcast(room); saveRooms(); }
        return;
      }
      case "bot": { // host adds a computer player in the waiting room
        if (!room || !isHost || room.state) return;
        if (room.members.length >= MAX_PLAYERS) return err(`Mehr als ${MAX_PLAYERS} Spieler gehen nicht.`);
        const taken = new Set(room.members.map((m) => m.name));
        const name = Game.BOT_NAMES.find((n) => !taken.has(n)) || `Computer ${room.members.length + 1}`;
        room.members.push({ name, bot: true, secret: null, avatar: BOT_AVATAR });
        broadcast(room); saveRooms();
        return;
      }
      case "unbot": {
        const i = +msg.i;
        if (!room || !isHost || room.state || !room.members[i] || !room.members[i].bot) return;
        removeMember(room, i);
        broadcast(room); saveRooms();
        return;
      }
      case "kick": { // host removes a person from the waiting room: they may come back, unless it is a ban
        const i = person(room, msg);
        if (!isHost || i < 0 || i === ws.pid || inGame(room, i)) return;
        throwOut(room, { id: room.members[i].pid, name: room.members[i].name }, msg.ban === true ? ROOM_TTL : 0, msg.ban === true);
        return;
      }
      case "unban": { // the host lets somebody back in
        if (!room || !isHost) return;
        const low = cleanName(msg.name).toLowerCase(), b = (room.bans || []).find((x) => x.name.toLowerCase() === low);
        if (!b) return;
        room.bans = room.bans.filter((x) => x !== b);
        if (room.banned) { delete room.banned[low]; if (b.id) delete room.banned["#" + b.id]; }
        broadcast(room); saveRooms();
        return;
      }
      case "host": { // the host hands over to somebody who is here (in a party: of the whole party, it reads partyStatus)
        const i = person(room, msg);
        if (!isHost || i < 0 || i === ws.pid || !online(room.code).has(i)) return;
        if (room.partyHost) { if (!room.members[i].pid) return; room.partyHost = room.members[i].pid; }
        room.host = i; room.touched = Date.now();
        broadcast(room); saveRooms();
        return;
      }
      case "poke": { // a nudge in the waiting room, from anybody, one every 10 s per sender
        const i = person(room, msg);
        if (i < 0 || ws.pid == null || ws.pid < 0 || i === ws.pid || inGame(room, i) || !online(room.code).has(i)) return;
        const now = Date.now();
        if (now - (ws.lastPoke || 0) < 10000) return err("Du hast gerade erst angestupst. Warte einen Moment.");
        ws.lastPoke = now;
        for (const s of sockets.get(room.code) || []) if (s.pid === i) send(s, { t: "nudge", name: room.members[ws.pid].name, lobby: true });
        send(ws, { t: "nudged", name: room.members[i].name });
        return;
      }
      case "away": { // this person has not touched the page for a while (or is back)
        const m = room && ws.pid >= 0 && room.members[ws.pid];
        if (!m || m.bot || !!m.away === !!msg.on) return;
        if (msg.on) m.away = true; else delete m.away;
        broadcast(room);
        return;
      }
      case "defaults": { // the host puts the settings back to how a new room starts
        if (!room || !isHost || room.state) return;
        Object.assign(room, g.newRoom({}), { cfg: true });
        broadcast(room); saveRooms();
        return;
      }
      case "standIn": { // host lets the computer play for someone who dropped out (manual override when no vote / after "wait")
        const i = +msg.seat;
        if (!room || !isHost || !room.state || !room.members[i] || room.members[i].bot || !room.state.players[i]) return;
        if (room.leaveVote && room.leaveVote.seat === i) return err("Die anderen stimmen gerade ab.");
        if (online(room.code).has(i)) return err(`${room.members[i].name} ist noch online.`);
        installStandIn(room, i);
        broadcast(room); saveRooms();
        return;
      }
      case "settings": { // host changes what was picked when creating the room, in the waiting room
        if (!room || !isHost || room.state || !g.settings) return;
        g.settings(room, msg); room.cfg = true;
        broadcast(room); saveRooms();
        return;
      }
      case "start": {
        if (!room) return;
        if (!isHost) return err("Nur wer den Raum erstellt hat, kann starten.");
        const play = readyPlayers(room, true);
        if (room.state) {
          if (!gameOver(room.state)) return;
          if (startError(room, play)) return err(startError(room, play)); // nothing changes for anybody when the start is not possible
          toLobby(room); // the round is over: whoever is still looking at the result goes to the waiting room, the next game starts from there
        }
        const e = startWith(room, play);
        if (e) err(e);
        return;
      }
      case "act": {
        if (!room || !room.state) return;
        const a = msg.a || {};
        if (ws.pid == null || !inGame(room, ws.pid)) return err("Du bist gerade nicht im Spiel.");
        if (a.t === "next" && gameOver(room.state)) return err("Das Spiel ist zu Ende: Zurück in den Warteraum, dort startet der Host das nächste.");
        if (a.t === "skip" && !isHost) return err("Nur der Host kann Spieler überspringen.");
        if (a.t === "timeout") return; // only the server's clock may do that
        if (a.t === "playon") return; // only the vote below may do that
        const res = apply(room, ws.pid, a);
        if (!res.ok) err(res.error);
        return;
      }
      case "chat": { // a chat line for everyone in the room, watchers too; the last CHAT_KEEP stay while the room lives
        if (!room || ws.pid == null) return;
        const text = String(msg.text || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
        if (!text) return;
        const blocked = g.chatBlock && room.state ? g.chatBlock(room, ws.pid) : null;
        if (blocked) return err(blocked);
        const now = Date.now();
        if (now - (ws.lastChat || 0) < 1000) return err("Nicht so schnell, eine Nachricht pro Sekunde.");
        // per seat, not per connection: reconnecting does not start over
        const who = ws.pid >= 0 ? ws.pid : "w:" + ws.watchName;
        if (!chatTimes.has(room)) chatTimes.set(room, new Map());
        const sent = (chatTimes.get(room).get(who) || []).filter((t) => now - t < CHAT_WINDOW);
        if (sent.length >= CHAT_BURST) return err("Nicht so schnell, warte kurz mit der nächsten Nachricht.");
        chatTimes.get(room).set(who, sent.concat(now));
        ws.lastChat = now;
        const me = ws.pid >= 0 ? room.members[ws.pid] : null;
        const line = { id: (room.chatSeq = (room.chatSeq || 0) + 1), at: now, pi: ws.pid, name: me ? me.name : ws.watchName, avatar: me ? avatarOf(me.avatar) : avatarOf(ws.watchAvatar), color: me ? colorOf(me.color) : colorOf(ws.watchColor), look: me ? me.look || null : ws.watchLook || null, text };
        room.chat = (room.chat || []).concat(line).slice(-CHAT_KEEP);
        room.touched = now;
        for (const s of sockets.get(room.code) || []) if (s.pid != null) send(s, { t: "chat", line });
        saveRooms();
        return;
      }
      case "look": { // changed skins in the middle of a game (the profile in another tab): the others see it at once
        const me = room && ws.pid >= 0 && room.members[ws.pid];
        if (!me || Date.now() - (ws.lastLook || 0) < 700) return;
        ws.lastLook = Date.now();
        me.look = lookOf(msg.look);
        broadcast(room); saveRooms();
        return;
      }
      case "react": { // emoji for everyone at the table, at most one per second
        if (!room || !g.reactions.includes(msg.e)) return;
        if (g.chatBlock && room.state && g.chatBlock(room, ws.pid, "react")) return;
        const now = Date.now();
        if (now - (ws.lastReact || 0) < 1000) return;
        ws.lastReact = now;
        for (const s of sockets.get(room.code) || []) if (s.pid != null) send(s, { t: "react", pi: ws.pid, e: msg.e, name: ws.pid === -1 ? ws.watchName : undefined });
        return;
      }
      case "nudge": { // a gentle "your move" for the player whose turn it is (people only, one every 20 s per sender)
        const S = room && room.state;
        if (!S || ws.pid == null || ws.pid < 0 || !inGame(room, ws.pid) || S.phase === "roundEnd") return;
        const cur = actorOf(S) ?? S.cur, target = Number.isInteger(cur) ? room.members[cur] : null;
        if (!target || cur === ws.pid || !inGame(room, cur)) return;
        if (target.bot) return err("Der Computer braucht keinen Anstoß.");
        const now = Date.now();
        if (now - (ws.lastNudge || 0) < 20000) return err("Du hast gerade erst angestupst. Gib ihnen einen Moment.");
        ws.lastNudge = now;
        for (const s of sockets.get(room.code) || []) if (s.pid === cur) send(s, { t: "nudge", name: room.members[ws.pid].name });
        send(ws, { t: "nudged", name: target.name });
        return;
      }
      case "end": { // host ends the game and returns everyone to the waiting room
        if (!room || !isHost) return;
        settleEarly(room);
        toLobby(room);
        broadcast(room); saveRooms();
        return;
      }
      default: { // game-specific messages
        const h = g.handlers && Object.prototype.hasOwnProperty.call(g.handlers, msg.t) && g.handlers[msg.t];
        if (!h || !room) return;
        if (h(room, msg, Object.assign({ ws, isHost, err }, ctx)) !== false) { broadcast(room); saveRooms(); }
      }
    }
  }

  // ---------- waiting room: ready up, sit out, back here after every game ----------
  // While a game runs, room.members[0..n) are its players (member index = seat, n =
  // state.players.length). Everyone behind them, and anyone marked .lobby, is in the
  // waiting room and may watch. Waiting-room members mark themselves .ready for the next game.
  const inGame = (room, i) => !!room.state && i >= 0 && i < room.state.players.length && !room.members[i].lobby;
  const gameOver = (S) => S.phase === "roundEnd" && !!S.last && !!S.last.over;

  // put the next game's players first and everyone else behind them; sockets and host follow
  function seatPlayers(room, play) {
    const order = play.concat(room.members.map((_, i) => i).filter((i) => !play.includes(i)));
    const to = new Map(order.map((from, i) => [from, i]));
    room.members = order.map((i) => room.members[i]);
    for (const ws of sockets.get(room.code) || []) if (ws.pid != null && ws.pid >= 0) ws.pid = to.get(ws.pid);
    room.host = to.get(room.host);
    room.members.forEach((m, i) => { m.lobby = i >= play.length; m.ready = false; delete m.rematch; delete m.playon; delete m.waited; });
  }
  // who plays next: the computers, and whoever is here and ready (the host too when starting by hand)
  function readyPlayers(room, withHost) {
    const on = online(room.code);
    return room.members.map((_, i) => i).filter((i) => room.members[i].bot || (on.has(i) && (room.members[i].ready || (withHost && i === room.host))));
  }
  // start a new game with these members; returns an error text if that isn't possible
  const startError = (room, play) => (play.length < MIN_PLAYERS || play.every((i) => room.members[i].bot) ? `Es braucht mindestens ${MIN_PLAYERS} Spieler, die bereit sind${MIN_PLAYERS > 2 ? " (Computer zählen mit)" : ""}.` : null);
  function startWith(room, play) {
    play = play.slice(0, MAX_PLAYERS);
    const bad = startError(room, play);
    if (bad) return bad;
    seatPlayers(room, play);
    room.state = g.newGame(room, room.members.slice(0, play.length));
    // test stack only (scripts/e2e/playtest): the computer plays for everybody, so a watcher sees a whole game without a human at the table
    if (process.env.PLAYTEST_AUTOPLAY) for (let i = 0; i < play.length; i++) if (!room.members[i].bot) installStandIn(room, i);
    room.touched = Date.now();
    bump(room);
    broadcast(room); saveRooms();
    return null;
  }
  // A game never starts by itself because everybody is ready: only the host starts it ("start"), with the ready players.
  // everyone back to the waiting room (somebody who is back there already keeps being ready)
  // The game stops before its end: every client counts what was played so far from its last view (RoomUI, option "early").
  // closing: the room goes with it.
  function settleEarly(room, closing) {
    if (!room.state || gameOver(room.state)) return;
    for (const ws of sockets.get(room.code) || []) send(ws, { t: "early", closing: !!closing });
  }
  function toLobby(room) {
    const on = online(room.code);
    room.members.forEach((m, i) => { if (m.standIn && on.has(i)) endStandIn(room, i); }); // the person is here: no computer any more
    room.state = null;
    clearLeaveVote(room);
    room.members.forEach((m) => { if (!m.lobby) m.ready = false; m.lobby = false; delete m.rematch; delete m.playon; });
    schedule(room);
  }
  // A running game without anybody at the table, while somebody sits in the waiting room: one went back after the game, the other one took
  // the rematch and then left it. Nobody could vote or end it, and the start button stays hidden as long as a game runs.
  // Somebody whose computer plays on for them (standIn) still has a part in the game.
  function deserted(room) {
    if (!room.state || gameOver(room.state)) return false;
    const on = online(room.code), here = room.members.map((_, i) => i).filter((i) => on.has(i));
    return here.length > 0 && !here.some((i) => room.members[i].standIn || inGame(room, i));
  }
  // ... then the game is over. Returns true if it acted; somebody whose connection has just dropped is waited for (armDrop).
  function freeTable(room) {
    if (!deserted(room) || room.members.some((m, i) => inGame(room, i) && !m.bot && graceTimers.has(room.code + ":" + i))) return false;
    toLobby(room);
    const on = online(room.code);
    if (!on.has(room.host)) room.host = room.members.findIndex((m, i) => !m.bot && on.has(i)); // somebody has to be able to start
    room.touched = Date.now();
    return true;
  }
  // After a game everybody goes back to the waiting room and the host starts the next game from there: there is no rematch vote.
  // Once nobody (online) is left looking at the result, the room is back in the waiting room by itself. Returns true if it acted.
  function settleOver(room) {
    const S = room.state;
    if (!S || !gameOver(S)) return false;
    const on = online(room.code);
    const still = room.members.map((_, i) => i).filter((i) => inGame(room, i) && !room.members[i].bot && on.has(i));
    if (still.length) return false;
    toLobby(room); broadcast(room); saveRooms();
    return true;
  }

  // Play on after the game: when the first one is through (a game with Game.canPlayOn), every person who still looks at the result can vote
  // "Weiterspielen"; with all votes in, the game goes on until only one is left and the places behind the winner are played out.
  // The host may carry on early with those who voted ("go"). Computers always play on.
  const canPlayOn = (S) => !!S && gameOver(S) && !!Game.canPlayOn && !!Game.playOn && !!Game.canPlayOn(S);
  // who votes: the people at the table who are not through yet (only finished ones left to ask: they decide, so computers can be watched)
  function playOnVoters(room) {
    const on = online(room.code);
    const people = room.members.map((_, i) => i).filter((i) => inGame(room, i) && !room.members[i].bot && !room.members[i].lobby && on.has(i));
    const open = people.filter((i) => { const p = room.state.players[i]; return p && !p.fin && !p.done && !p.out; });
    return open.length ? open : people;
  }
  function maybePlayOn(room, force) {
    const S = room.state;
    if (!canPlayOn(S)) return false;
    const people = playOnVoters(room);
    if (!people.length || !(force || people.every((i) => room.members[i].playon))) return false;
    if (!people.some((i) => room.members[i].playon)) return false;
    const res = Game.playOn(S);
    if (!res || !res.ok) return false;
    // somebody who already went back to the waiting room is still in the game: the computer plays for them until they come back ("sit", or a reload)
    for (const i of room.members.map((_, i) => i)) {
      const m = room.members[i];
      if (m.lobby && !m.bot && S.players[i] && !S.players[i].fin && i < S.players.length) installStandIn(room, i);
      delete m.playon;
    }
    bump(room);
    broadcast(room, res.events || []); saveRooms();
    armGone(room);
    return true;
  }

  // Rematch after a finished game: every person who is still looking at the result can vote "Revanche"; once all of them did, the same
  // players (computers included) start again at once. The host may also start early with those who voted ("go").
  function rematchPlayers(room) {
    const on = online(room.code);
    return room.members.map((_, i) => i).filter((i) => inGame(room, i) && (room.members[i].bot || (on.has(i) && room.members[i].rematch)));
  }
  function maybeRematch(room, force) {
    const S = room.state;
    if (!S || !gameOver(S)) return false;
    const on = online(room.code);
    const people = room.members.map((_, i) => i).filter((i) => inGame(room, i) && !room.members[i].bot && on.has(i));
    if (!people.length || !(force || people.every((i) => room.members[i].rematch))) return false;
    if (!people.some((i) => room.members[i].rematch)) return false;
    return !startWith(room, rematchPlayers(room));
  }

  // somebody left the result sheet: are the votes of everybody who still looks at it complete now?
  const maybeAgain = (room) => maybeRematch(room) || maybePlayOn(room);

  // close a room for good and tell everyone still in it why ("idle" or "closed" by the host)
  function closeRoom(code, reason) {
    for (const ws of sockets.get(code) || []) { send(ws, { t: "gone", reason }); ws.code = null; ws.pid = null; }
    clearTimers(code);
    sockets.delete(code);
    rooms.delete(code); saveRooms();
  }

  // ---------- http ----------
  function lanIps() {
    const ips = [];
    for (const list of Object.values(os.networkInterfaces()))
      for (const a of list || []) if (a.family === "IPv4" && !a.internal) ips.push(a.address);
    return ips;
  }

  // Scripts get a content hash in their URL (app.js?v=1a2b3c4d), so a phone or a CDN
  // holding an old copy can never mix old and new files after an update.
  // The shared base (kit.css/.js) and waiting room + menu (room-ui.css/.js) are served next to the game's files.
  const SHARED = { "/avatars.js": path.join(__dirname, "avatars.js"), "/progress.js": path.join(__dirname, "progress.js"), "/skins.js": path.join(__dirname, "skins.js"), "/skins.css": path.join(__dirname, "skins.css"), "/profile.js": path.join(__dirname, "profile.js"), "/kit.css": path.join(__dirname, "kit.css"), "/kit.js": path.join(__dirname, "kit.js"), "/room-ui.js": path.join(__dirname, "room-ui.js"), "/room-ui.css": path.join(__dirname, "room-ui.css"), "/home-ui.js": path.join(__dirname, "home-ui.js"), "/cards.js": path.join(__dirname, "cards.js"), "/audio.js": path.join(__dirname, "audio.js"), "/cards.css": path.join(__dirname, "cards.css"), "/tutorial.js": path.join(__dirname, "tutorial.js"), "/tutorial.css": path.join(__dirname, "tutorial.css"), "/fonts.css": path.join(__dirname, "fonts.css") };
  const FONT_DIR = path.join(__dirname, "fonts");
  const SCRIPTS = ["/kit.css", "/room-ui.css", "/cards.css", "/avatars.js", "/progress.js", "/profile.js", "/skins.js", "/skins.css", "/kit.js", "/room-ui.js", "/home-ui.js", "/cards.js", "/audio.js", "/game.js", "/app.js", "/tutorial.js", "/tutorial.css", "/tour.js"];
  const fileOf = (p) => SHARED[p] || path.join(PUBLIC, p);
  const hash = crypto.createHash("sha1");
  for (const p of SCRIPTS) hash.update(fs.readFileSync(fileOf(p)));
  const VERSION = hash.digest("hex").slice(0, 10);
  const INDEX = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8")
    .replace('<link rel="stylesheet" href="kit.css">', `<link rel="stylesheet" href="kit.css?v=${VERSION}">`)
    .replace('<script src="avatars.js"></script>', `<script src="avatars.js?v=${VERSION}"></script>`)
    .replace('<script src="progress.js"></script>', `<script src="progress.js?v=${VERSION}"></script>`)
    .replace('<link rel="stylesheet" href="skins.css">', `<link rel="stylesheet" href="skins.css?v=${VERSION}">`)
    .replace('<script src="skins.js"></script>', `<script src="skins.js?v=${VERSION}"></script>`)
    .replace('<script src="profile.js"></script>', `<script src="profile.js?v=${VERSION}"></script>`)
    .replace('<script src="kit.js"></script>', `<script src="kit.js?v=${VERSION}"></script>`)
    .replace('<link rel="stylesheet" href="room-ui.css">', `<link rel="stylesheet" href="room-ui.css?v=${VERSION}">`)
    .replace('<script src="room-ui.js"></script>', `<script src="room-ui.js?v=${VERSION}"></script>`)
    .replace('<script src="home-ui.js"></script>', `<script src="home-ui.js?v=${VERSION}"></script>`)
    .replace('<link rel="stylesheet" href="cards.css">', `<link rel="stylesheet" href="cards.css?v=${VERSION}">`)
    .replace('<script src="cards.js"></script>', `<script src="cards.js?v=${VERSION}"></script>`)
    .replace('<script src="audio.js"></script>', `<script src="audio.js?v=${VERSION}"></script>`)
    .replace('<script src="game.js"></script>', `<script src="game.js?v=${VERSION}"></script>`)
    .replace('<script src="app.js"></script>', `<script src="app.js?v=${VERSION}"></script>`)
    .replace("<head>", `<head>\n<meta name="${g.metaName || g.id + "-version"}" content="${VERSION}">`);

  // text goes out gzipped when the browser accepts it (the compressed copy is kept until the file changes)
  const gzCache = new Map();
  const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json)|image\/svg)/;
  function reply(req, res, code, headers, data, key) {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const ae = req.headers["accept-encoding"] || "";
    if (buf.length > 1024 && COMPRESSIBLE.test(headers["content-type"] || "") && /\b(br|gzip)\b/.test(ae)) {
      const br = /\bbr\b/.test(ae);
      let c = gzCache.get(key);
      if (!c || !c.raw.equals(buf)) { c = { raw: buf }; gzCache.set(key, c); }
      const enc = br ? "br" : "gzip";
      if (!c[enc]) c[enc] = br ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : zlib.gzipSync(buf, { level: 9 });
      res.writeHead(code, Object.assign({}, headers, { "content-encoding": enc, vary: "accept-encoding" }));
      return res.end(c[enc]);
    }
    res.writeHead(code, headers);
    res.end(buf);
  }

  // what only the hub's party server may call: it knows PARTY_SECRET (POST, JSON in and out)
  const PARTY_API = {
    "/party-room": { max: 32768, run: partyRoom },
    "/party-status": { max: 1024, run: partyStatus },
    "/party-admin": { max: 1024, run: partyAdmin }
  };
  function partyApi(req, res, api) {
    const answer = (code, obj) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };
    if (req.method !== "POST") return answer(405, { error: "POST" });
    if (!PARTY_SECRET) return answer(503, { error: "Party-Räume sind hier nicht eingerichtet." });
    if (!sameSecret(req.headers["x-party-secret"])) return answer(403, { error: "Nicht erlaubt." });
    const parts = []; let size = 0;
    req.on("data", (c) => { parts.push(c); size += c.length; if (size > api.max) req.destroy(); });
    req.on("end", () => {
      let body, out;
      try { body = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (e) { return answer(400, { error: "Kein JSON." }); }
      try { out = api.run(body && typeof body === "object" ? body : {}); } catch (e) { console.error(e); return answer(500, { error: "Serverfehler." }); }
      answer(out.error ? 400 : 200, out);
    });
  }

  const server = http.createServer((req, res) => {
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "same-origin");
    res.setHeader("permissions-policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("x-frame-options", "SAMEORIGIN"); // only the hub (same origin) may embed a game, no foreign page
    res.setHeader("content-security-policy", CSP + "'self'");
    res.setHeader("strict-transport-security", HSTS);
    let url;
    try { url = new URL(req.url, "http://x"); } catch (e) { res.writeHead(400); return res.end(); }
    // the old public address of this game (<game>.cool-kidz.net): everything lives at HUB_URL/g/<id>/ now
    if (HUB_URL && /\.cool-kidz\.net$/i.test(String(req.headers.host || "").split(":")[0]) && !req.headers["x-hub"] && !/^\/(info|party-room|party-status|party-admin)$/.test(url.pathname)) {
      const rest = url.pathname === "/index.html" ? "/" : url.pathname;
      res.writeHead(301, { location: `${HUB_URL}/g/${process.env.HUB_ID || g.id}${rest}${url.search}`, "cache-control": "public, max-age=3600" });
      return res.end();
    }
    if (url.pathname === "/info" || url.pathname === (g.legacyPath || `/${g.id}-server`)) {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      // room counts are for the hub and the deploy script only, not for whoever asks from outside
      const outside = req.headers["cf-connecting-ip"] || req.headers["x-hub"];
      return res.end(JSON.stringify({ [g.id]: true, version: VERSION, ...(outside ? {} : { rooms: rooms.size, active: [...rooms.keys()].filter((c) => (sockets.get(c) || new Set()).size > 0).length }) }));
    }
    if (Object.prototype.hasOwnProperty.call(PARTY_API, url.pathname)) return partyApi(req, res, PARTY_API[url.pathname]);
    const p0 = url.pathname;
    if (url.pathname === "/vendor/qrcode.js") {
      return fs.readFile(QR_LIB, (e, data) => {
        if (e) { res.writeHead(404); return res.end(); }
        reply(req, res, 200, { "content-type": TYPES[".js"], "cache-control": "public, max-age=86400" }, data, p0);
      });
    }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
    if (p.includes("\0")) { res.writeHead(400); return res.end(); } // fs.readFile throws on a null byte
    if (p === "/" || p === "/index.html") {
      return reply(req, res, 200, { "content-type": TYPES[".html"], "cache-control": "no-store" }, INDEX, "/");
    }
    const font = /^\/fonts\/[\w-]+\.woff2$/.test(p) ? path.join(FONT_DIR, path.basename(p)) : null; // the self-hosted fonts of fonts.css
    const file = font || SHARED[p] || path.normalize(path.join(PUBLIC, p));
    if (!font && !SHARED[p] && !file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (e, data) => {
      if (e) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("Nicht gefunden"); }
      const ext = path.extname(file);
      const versioned = url.searchParams.get("v") === VERSION && SCRIPTS.includes(p);
      reply(req, res, 200, {
        "content-type": TYPES[ext] || "application/octet-stream",
        "cache-control": versioned ? "public, max-age=31536000, immutable"
          : ext === ".png" || ext === ".svg" || ext === ".txt" ? "public, max-age=86400" : ext === ".woff2" ? "public, max-age=604800" : "no-store"
      }, data, file);
    });
  });

  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 8192 });
  // one connection may send a burst, then RATE_PER_S messages a second; more is dropped, a flood is cut off
  const RATE_BURST = 40, RATE_PER_S = +process.env.RATE_PER_S || 15, FLOOD_CUT = 400;
  // one address may hold only so many connections, and open only so many a minute (a household shares one)
  const MAX_PER_IP = +process.env.MAX_PER_IP || 30, NEW_PER_IP = 120, perIp = new Map();
  wss.on("connection", (ws, req) => {
    const ip = String(req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket.remoteAddress || "").trim().slice(0, 64);
    if (!/^(::1|(::ffff:)?127\.0\.0\.1)$/.test(ip)) { // the machine itself (tests, health checks) is not limited
      const now = Date.now(), c = perIp.get(ip) || { open: 0, at: now, fresh: 0 };
      if (now - c.at > 60000) { c.at = now; c.fresh = 0; }
      if (c.open >= MAX_PER_IP || c.fresh >= NEW_PER_IP) {
        ws.on("error", () => {});
        send(ws, { t: "error", msg: "Zu viele Verbindungen von deinem Anschluss. Schließ ein paar Tabs." });
        return ws.close(1013, "too many connections");
      }
      c.open++; c.fresh++; perIp.set(ip, c);
      ws.on("close", () => { c.open--; if (!c.open && Date.now() - c.at > 60000) perIp.delete(ip); });
    }
    ws.alive = true; ws.tokens = RATE_BURST; ws.tokenAt = Date.now(); ws.dropped = 0; ws.warnAt = 0;
    ws.on("pong", () => { ws.alive = true; });
    ws.on("message", (raw) => {
      const now = Date.now();
      ws.tokens = Math.min(RATE_BURST, ws.tokens + ((now - ws.tokenAt) * RATE_PER_S) / 1000); ws.tokenAt = now;
      if (ws.tokens < 1) {
        if (++ws.dropped > FLOOD_CUT) return ws.terminate();
        if (now - ws.warnAt > 2000) { ws.warnAt = now; send(ws, { t: "error", msg: "Zu viele Nachrichten, bitte etwas langsamer." }); }
        return;
      }
      ws.tokens--; ws.dropped = 0;
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg && typeof msg.t === "string") {
        try { handle(ws, msg); } catch (e) { console.error(e); send(ws, { t: "error", msg: "Serverfehler." }); }
      }
    });
    // a broken or oversized frame makes the library emit "error" (and close the socket): without a listener that would take the whole
    // server down, with every room on it
    ws.on("error", () => { try { ws.terminate(); } catch (e) { /* gone */ } });
    ws.on("close", () => detach(ws));
  });
  wss.on("error", (e) => console.error(`${g.id}: WebSocket-Server:`, e.message));

  // keep connections alive through phones' sleep and home routers; drop dead ones;
  // close rooms nobody has done anything in for IDLE_TTL
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
    for (const [ip, c] of perIp) if (!c.open && Date.now() - c.at > 60000) perIp.delete(ip);
    for (const [code, r] of rooms) {
      if (Date.now() - r.touched > IDLE_TTL) closeRoom(code, "idle");
    }
  }, 25000).unref();

  loadRooms();
  // docker stop sends SIGTERM: write the rooms now (the save is debounced) and let the clients
  // reconnect to the new container instead of waiting for the kill after ten seconds
  let closing = false;
  function shutdown(sig) {
    if (closing) return;
    closing = true;
    console.log(`${sig}: speichere ${rooms.size} Räume und beende mich`);
    saveNow();
    for (const ws of wss.clients) ws.close(1001, "restart");
    server.close();
    setTimeout(() => process.exit(0), 300).unref();
  }
  if (!process.env.NO_SIGNAL_HANDLERS) for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => shutdown(sig));
  server.listen(PORT, HOST, () => {
    console.log(`${g.title} läuft auf Port ${PORT} (Version ${VERSION})`);
    for (const ip of lanIps()) console.log(`  im WLAN öffnen: http://${ip}:${PORT}`);
  });

  return { server, wss, rooms, saveNow };
};
