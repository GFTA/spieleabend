"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.PARTY_SECRET = "dame-secret";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "dame-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout waiting for " + pred + "\ninbox: " + JSON.stringify(inbox).slice(0, 400))), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  });
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rooms, settings, spectators, moves, starting again from the waiting room and a computer opponent over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info["dame"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Dame/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port), c = client(port);
  await a.open; await b.open; await c.open;
  a.send({ t: "create", name: "Anna", goal: 2, rules: { free: true, bogus: true }, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, "\ue109");
  assert.deepStrictEqual(lobby.rules, { free: true, clock: false });
  assert.strictEqual(lobby.goal, 2);

  c.send({ t: "join", code: joined.code, name: "Chris", avatar: "\ue103" });
  assert.strictEqual((await c.next((m) => m.t === "watching")).name, "Chris");

  a.send({ t: "settings", rules: { clock: true }, goal: 1, level: 3 });
  await a.next((m) => m.t === "room" && m.goal === 1 && m.level === 3 && m.rules.clock && !m.rules.free);
  a.send({ t: "settings", rules: { free: false }, level: 2 });
  await a.next((m) => m.t === "room" && m.level === 2 && !m.rules.clock);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.legal.length, 7);
  assert.strictEqual((await c.next((m) => m.t === "room" && m.view)).view.me, -1);

  // a move that is not legal is refused, a legal one is played for everybody
  const seat = [a, b];
  const first = seat[v.cur];
  first.send({ t: "act", a: { t: "move", path: [0, 63] } });
  assert.match((await first.next((m) => m.t === "error")).msg, /nicht erlaubt/);
  seat[1 - v.cur].send({ t: "act", a: { t: "move", path: v.legal[0].path } });
  assert.match((await seat[1 - v.cur].next((m) => m.t === "error")).msg, /ist dran/);
  first.send({ t: "act", a: { t: "move", path: v.legal[0].path } });
  const after = (await first.next((m) => m.t === "room" && m.view && m.view.turn > v.turn)).view;
  assert.strictEqual(after.lastMove.pi, v.cur);
  assert.strictEqual(after.cur, 1 - v.cur);
  assert.deepStrictEqual(after.lastMove.path, v.legal[0].path);

  // the one on turn gives up: round over
  const other = seat[after.cur];
  other.send({ t: "act", a: { t: "giveup" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd")).view;
  assert.strictEqual(v.last.why, "giveup");
  assert.strictEqual(v.last.winners[0], 1 - after.cur);
  // the game is over: there is no rematch vote, everybody goes back to the waiting room and the host starts again from there
  a.send({ t: "act", a: { t: "next" } });
  assert.match((await a.next((m) => m.t === "error")).msg, /Warteraum/);
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  const again = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "play")).view;
  assert.ok(again.legal || again.cur != null);

  // back to the waiting room, then the computer takes Ben's seat
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  c.send({ t: "leave" });
  await c.next((m) => m.t === "left");
  await a.next((m) => m.t === "room" && m.members.length === 1 && m.watchers.length === 0);
  a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot);
  a.send({ t: "settings", level: 1 });
  a.send({ t: "start" });
  v = (await a.next((m) => m.t === "room" && m.view)).view;
  // Anna plays the first legal move each time, the computer answers on its own, until she has had enough
  for (let k = 0; k < 6 && v.phase === "play"; k++) {
    if (v.cur === 1) { v = (await a.next((m) => m.t === "room" && m.view && (m.view.cur === 0 || m.view.phase !== "play"))).view; continue; }
    const turn = v.turn;
    a.send({ t: "act", a: { t: "move", path: v.legal[0].path } });
    v = (await a.next((m) => m.t === "room" && m.view && (m.view.turn > turn || m.view.phase !== "play"))).view;
  }
  assert.ok(v.players[0].moves >= 1 && Game.QUIET_PLIES > 0);
  a.send({ t: "act", a: { t: "giveup" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd")).view;
  assert.strictEqual(v.last.winners[0], 1);
  assert.ok(rooms.get(joined.code));
  a.ws.close(); b.ws.close(); c.ws.close();
});

// ---------- the shared room server (shared/room-server.js) ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ticket = (o) => {
  const b = Buffer.from(JSON.stringify(Object.assign({ exp: Date.now() + 3600e3 }, o))).toString("base64url");
  return b + "." + require("crypto").createHmac("sha256", "dame-secret").update(b).digest("base64url");
};
async function pair() {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, a = client(port), b = client(port);
  await a.open; await b.open;
  a.send({ t: "create", name: "Anna" });
  const ja = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: ja.code, name: "Ben" });
  const jb = await b.next((m) => m.t === "joined");
  await a.next((m) => m.t === "room" && m.members.length === 2);
  return { port, a, b, ja, jb, code: ja.code, room: rooms.get(ja.code) };
}

test("leaving the waiting room takes all tabs of that person along: the second one never lands on somebody else's seat", async () => {
  const { port, a, b, ja, code, room } = await pair();
  const a2 = client(port); await a2.open;
  a2.send({ t: "resume", code, secret: ja.secret });
  await a2.next((m) => m.t === "room");
  a.send({ t: "leave" });
  await a.next((m) => m.t === "left");
  await a2.next((m) => m.t === "left");
  await sleep(50);
  assert.deepStrictEqual(room.members.map((m) => m.name), ["Ben"]);
  assert.deepStrictEqual([...wss.clients].filter((ws) => ws.code === code).map((ws) => ws.pid), [0], "only Ben's connection is left, on his own seat");
  for (const x of [a, a2, b]) x.ws.close();
});

test("a ticket with somebody else's name does not open a seat that is in use", async () => {
  const { port, a, b, code, room } = await pair();
  room.members[0].pid = "id-anna";
  const x = client(port); await x.open;
  x.send({ t: "partyjoin", code, token: ticket({ room: code, id: "id-neu", name: "anna" }) });
  const m = await x.next((q) => q.t === "left" || q.t === "joined");
  assert.deepStrictEqual([m.t, m.reason], ["left", "name"]);
  assert.strictEqual(room.members[0].pid, "id-anna");
  // the same person after joining the party anew (new id): fine once the old connection is gone
  a.ws.terminate(); await sleep(80);
  x.send({ t: "partyjoin", code, token: ticket({ room: code, id: "id-neu", name: "Anna" }) });
  assert.strictEqual((await x.next((q) => q.t === "joined")).pid, 0);
  x.ws.close(); b.ws.close();
});

test("whoever was banned does not come back under another name with the same party id", async () => {
  const { port, a, b, code, room } = await pair();
  room.members[1].pid = "id-ben";
  a.send({ t: "kick", i: 1, ban: true });
  assert.strictEqual((await b.next((m) => m.t === "left")).reason, "kicked");
  const x = client(port); await x.open;
  x.send({ t: "partyjoin", code, token: ticket({ room: code, id: "id-ben", name: "Benno" }) });
  assert.strictEqual((await x.next((m) => m.t === "left" || m.t === "joined")).reason, "kicked");
  assert.strictEqual(room.members.length, 1);
  for (const c of [a, b, x]) c.ws.close();
});

test("the host hands over, nudges, bans and lifts the ban; nobody else can, and odd messages change nothing", async () => {
  const { port, a, b, code, room } = await pair();
  const hosts = () => room.members[room.host].name;
  for (const bad of [{ i: "constructor" }, { i: "1" }, { i: 1.5 }, { i: -1 }, { i: 9 }, { i: null }, {}, { i: 1, name: "Someone else" }, { i: 0 }])
    for (const t of ["host", "kick", "poke"]) a.send(Object.assign({ t }, bad));
  for (const t of ["host", "kick"]) b.send({ t, i: 0 });
  b.send({ t: "defaults" }); b.send({ t: "unban", name: "Anna" }); a.send({ t: "unban", name: { x: 1 } }); a.send({ t: "unban", name: "constructor" });
  b.send({ t: "poke", i: 0, name: "Anna" });
  assert.deepStrictEqual(await a.next((m) => m.t === "nudge"), { t: "nudge", name: "Ben", lobby: true });
  assert.deepStrictEqual([hosts(), room.members.length], ["Anna", 2]);
  b.send({ t: "poke", i: 0 });
  assert.match((await b.next((m) => m.t === "error")).msg, /gerade erst angestupst/);
  // away: seen by the others, over with the next connection or touch
  b.send({ t: "away", on: true });
  await a.next((m) => m.t === "room" && m.members[1].away === true);
  b.send({ t: "away", on: false });
  await a.next((m) => m.t === "room" && !m.members[1].away);
  // settings: a fresh room says so until the host picked something, and can go back to how it started
  assert.strictEqual(room.cfg, undefined);
  a.send({ t: "settings", goal: 3 });
  assert.strictEqual((await a.next((m) => m.t === "room" && m.goal === 3)).fresh, undefined);
  a.send({ t: "defaults" });
  await a.next((m) => m.t === "room" && m.goal === 1);
  a.send({ t: "host", i: 1, name: "Ben" });
  await b.next((m) => m.t === "room" && m.host === 1);
  assert.strictEqual(hosts(), "Ben");
  b.send({ t: "kick", i: 0, name: "Anna", ban: true });
  assert.strictEqual((await a.next((m) => m.t === "left")).reason, "kicked");
  assert.deepStrictEqual((await b.next((m) => m.t === "room" && m.bans)).bans, ["Anna"]);
  const x = client(port); await x.open;
  x.send({ t: "join", code, name: "Anna" });
  assert.match((await x.next((m) => m.t === "error")).msg, /entfernt/);
  b.send({ t: "unban", name: "Anna" });
  await b.next((m) => m.t === "room" && !m.bans);
  x.send({ t: "join", code, name: "Anna" });
  await x.next((m) => m.t === "joined");
  for (const c of [a, b, x]) c.ws.close();
});

test("leaving after the game is over starts no vote about waiting or a computer", async () => {
  const { a, b, room } = await pair();
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  await a.next((m) => m.t === "room" && m.view);
  while (room.state && !(room.state.last && room.state.last.over)) {
    const phase = room.state.phase;
    a.send({ t: "act", a: { t: phase === "play" ? "giveup" : "next" } });
    await sleep(30);
  }
  a.flush();
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  await sleep(80);
  assert.ok(!room.leaveVote);
  const r = await a.next((m) => m.t === "room");
  assert.strictEqual(r.leaveVote, null);
  a.ws.close(); b.ws.close();
});
