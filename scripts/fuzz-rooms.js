#!/usr/bin/env node
// Room lifecycle fuzz: several clients create, join, resume, leave, kick, get ready, start, give up, go back, drop their connection and
// come back, in random order, against the real server of a game. After every step the room's invariants must hold:
//   - names unique (any case), a valid host who is not a computer, member i is seat i while a game exists, a leave vote has a real seat,
//   - every open socket points at an existing member (or watches), no room without a human is left behind, the server answers.
//   node scripts/fuzz-rooms.js [game ...]   (default: maedn uno poker; SEED, STEPS)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const root = path.resolve(__dirname, "..");
process.env.PORT = "0"; process.env.BOT_MS = "40"; process.env.RATE_PER_S = "100000"; process.env.NO_SIGNAL_HANDLERS = "1";
let seed = +process.env.SEED || 777;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const STEPS = +process.env.STEPS || 700;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ["Anna", "Ben", "Cleo", "Dora", "Emil", "anna", "BEN", "Anna ", "Fi​n", "Gus"];

async function run(id) {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "fuzzr-" + id + "-"));
  const dir = path.join(root, id), Game = require(path.join(dir, "public", "game.js"));
  const { server, wss, rooms } = require(path.join(dir, "server.js"));
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, WebSocket = require(require.resolve("ws", { paths: [dir, root, path.join(root, "maedn")] }));
  const problems = [], stats = { withGame: 0, gameOver: 0, vote: 0, maxMembers: 0, rooms: new Set(), watchers: 0, lobbyInGame: 0 };
  const clients = []; // { ws, name, secret, code, seen }
  function open() {
    const c = { ws: new WebSocket(`ws://127.0.0.1:${port}/ws`), secret: null, code: null, last: null, name: pick(NAMES) };
    c.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "joined") { c.secret = m.secret; c.code = m.code; } if (m.t === "room") c.last = m; if (m.t === "left" || m.t === "gone") { c.code = null; c.secret = null; } if (m.t === "watching") c.code = m.code; });
    c.ws.on("error", () => {});
    clients.push(c); return c;
  }
  const send = (c, m) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };
  const codes = () => [...rooms.keys()];
  function check(step) {
    for (const [code, r] of rooms) {
      stats.rooms.add(code); if (r.state) { stats.withGame++; if (r.state.phase === "roundEnd") stats.gameOver++; if (r.members.some((m, i) => m.lobby && i < r.state.players.length)) stats.lobbyInGame++; } if (r.leaveVote) stats.vote++; stats.maxMembers = Math.max(stats.maxMembers, r.members.length);
      const names = r.members.map((m) => m.name.toLowerCase());
      if (new Set(names).size !== names.length) problems.push(`${step}: duplicate names in ${code}: ${names}`);
      if (!r.members.length) problems.push(`${step}: room ${code} without members`);
      else if (!r.members[r.host] || r.members[r.host].bot) { if (r.members.some((m) => !m.bot)) problems.push(`${step}: host index ${r.host} invalid in ${code} (${r.members.map((m) => m.name + (m.bot ? "(bot)" : ""))})`); }
      if (r.state) {
        if (r.members.length < r.state.players.length) problems.push(`${step}: fewer members than seats in ${code}`);
        r.state.players.forEach((p, i) => { if (r.members[i] && p.name !== undefined && r.members[i].name !== p.name) problems.push(`${step}: seat ${i} is ${p.name} but member is ${r.members[i].name} in ${code}`); });
      }
      if (r.leaveVote && (!r.members[r.leaveVote.seat] || !r.state)) problems.push(`${step}: leave vote for a missing seat in ${code}`);
      if (!r.members.some((m) => !m.bot) && rooms.has(code)) problems.push(`${step}: room ${code} has only computers`);
    }
    for (const ws of wss.clients) {
      if (ws.code && rooms.get(ws.code)) { const r = rooms.get(ws.code); if (ws.pid != null && ws.pid >= 0 && !r.members[ws.pid]) problems.push(`${step}: socket points at missing member ${ws.pid} in ${ws.code}`); }
      else if (ws.code && !rooms.get(ws.code)) problems.push(`${step}: socket still attached to the closed room ${ws.code}`);
    }
  }
  const ops = {
    create: (c) => send(c, { t: "create", name: c.name }),
    join: (c) => codes().length && send(c, { t: "join", code: pick(codes()), name: c.name, watch: rnd() < 0.2 }),
    resume: (c) => c.code && c.secret && send(c, { t: "resume", code: c.code, secret: c.secret }),
    badResume: (c) => codes().length && send(c, { t: "resume", code: pick(codes()), secret: "zzz" }),
    ready: (c) => send(c, { t: "ready", on: rnd() < 0.8 }),
    start: (c) => send(c, { t: "start" }),
    bot: (c) => send(c, { t: "bot" }),
    unbot: (c) => send(c, { t: "unbot", i: Math.floor(rnd() * 4) }),
    kick: (c) => send(c, { t: "kick", i: Math.floor(rnd() * 4) }),
    ban: (c) => rnd() < 0.3 && send(c, { t: "kick", i: Math.floor(rnd() * 4), ban: true }),
    unban: (c) => send(c, { t: "unban", name: pick(["constructor", c.name, 7]) }),
    host: (c) => send(c, { t: "host", i: pick([0, 1, 2, 3, "1", null]) }),
    poke: (c) => send(c, { t: "poke", i: Math.floor(rnd() * 4) }),
    away: (c) => send(c, { t: "away", on: rnd() < 0.5 }),
    defaults: (c) => send(c, { t: "defaults" }),
    leave: (c) => send(c, { t: "leave" }),
    giveup: (c) => send(c, { t: "act", a: { t: "giveup" } }),
    next: (c) => send(c, { t: "act", a: { t: "next" } }),
    lobby: (c) => send(c, { t: "lobby" }),
    end: (c) => send(c, { t: "end" }),
    sit: (c) => send(c, { t: "sit" }),
    vote: (c) => send(c, { t: "leaveVote", choice: pick(["bot", "wait", "x"]) }),
    standIn: (c) => send(c, { t: "standIn", seat: Math.floor(rnd() * 4) }),
    close: (c) => rnd() < 0.2 && send(c, { t: "close" }),
    drop: (c) => { try { c.ws.terminate(); } catch (e) { /* gone */ } },
    reopen: (c) => { if (c.ws.readyState > 1) { const n = open(); n.name = c.name; n.code = c.code; n.secret = c.secret; if (c.code && c.secret) n.ws.on("open", () => send(n, { t: "resume", code: c.code, secret: c.secret })); clients.splice(clients.indexOf(c), 1); } },
    rename: (c) => { c.name = pick(NAMES); },
    // everybody in this client's room gets ready and the host starts: so games really run, end, and the rest of the steps meet them
    setup: (c) => { for (const o of clients) if (o.code && o.code === c.code) send(o, { t: "ready", on: true }); setTimeout(() => { for (const o of clients) if (o.last && o.code === c.code && o.last.you === o.last.host) send(o, { t: "start" }); }, 20); },
    everyoneGivesUp: (c) => { for (const o of clients) if (o.code && o.code === c.code) send(o, { t: "act", a: { t: "giveup" } }); },
    everyoneBack: (c) => { for (const o of clients) if (o.code && o.code === c.code) send(o, { t: "lobby" }); }
  };
  const weight = { setup: 6, everyoneGivesUp: 3, everyoneBack: 3, start: 2, giveup: 2, ready: 3, leave: 0.6, close: 0.3, end: 0.4, kick: 0.6, drop: 1.5, reopen: 2.5 };
  const names = Object.keys(ops).flatMap((k) => Array(Math.max(1, Math.round((weight[k] || 1) * 2))).fill(k));
  for (let i = 0; i < 4; i++) open();
  await sleep(150);
  for (let step = 0; step < STEPS && problems.length < 5; step++) {
    if (clients.length < 3) open();
    const c = pick(clients), op = pick(names);
    try { ops[op](c); } catch (e) { problems.push(`${step}: op ${op} threw in the harness: ${e.message}`); }
    await sleep(3);
    check(`step ${step} (${op} by ${c.name})`);
    if (step % 100 === 99) { const pong = await new Promise((res) => { const p = new WebSocket(`ws://127.0.0.1:${port}/ws`); p.on("open", () => p.send('{"t":"ping"}')); p.on("message", () => { p.close(); res(true); }); p.on("error", () => res(false)); setTimeout(() => res(false), 2000); }); if (!pong) problems.push(`step ${step}: the server stopped answering`); }
  }
  await sleep(300); check("end");
  for (const c of clients) try { c.ws.terminate(); } catch (e) { /* gone */ }
  for (const w of wss.clients) w.terminate();
  server.close();
  problems.stats = `${stats.rooms.size} rooms, game running in ${stats.withGame} checks, round ends ${stats.gameOver}, leave votes ${stats.vote}, back-in-lobby-with-game ${stats.lobbyInGame}, max ${stats.maxMembers} members`;
  return problems;
}
(async () => {
  const list = process.argv.slice(2).length ? process.argv.slice(2) : ["maedn", "uno", "poker"];
  let bad = 0;
  for (const id of list) { const p = await run(id); console.log(`${p.length ? "FAIL" : "ok  "} ${id.padEnd(10)} ${STEPS} steps (${p.stats})${p.length ? "\n      " + p.slice(0, 5).join("\n      ") : ""}`); if (p.length) bad++; }
  process.exit(bad ? 1 : 0);
})();
