"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.RATE_PER_S = "5000";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "billard-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  });
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rooms, ready-up, a full game, a spectator and a computer opponent over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info["billard"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Billard/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port);
  await a.open; await b.open;
  a.send({ t: "create", name: "Anna", goal: 1, kind: 9, level: 1, avatar: Game.AVATARS[3] });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, Game.AVATARS[3]);
  assert.strictEqual(lobby.kind, 9);
  a.send({ t: "settings", kind: 8, aid: 2 });
  await a.next((m) => m.t === "room" && m.kind === 8 && m.aid === 2);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.kind, 8);

  // the live aim reaches the other one, and only from the player on turn
  const seat = [a, b], on = seat[v.cur], off = seat[1 - v.cur];
  on.send({ t: "aim", v: [1, 0, 0.25, 0, 0, 0.44, 0.5] });
  const seen = await off.next((m) => m.t === "aim");
  assert.strictEqual(seen.pi, v.cur); assert.strictEqual(seen.v[2], 0.25);
  off.send({ t: "aim", v: [1, 0, 0.25, 0, 0, 0.44, 0.5] });
  on.send({ t: "aim", v: ["constructor"] });

  // both play with the strokes the computer would choose until somebody wins; everybody can replay each shot from the event alone
  const P = require("../public/physics.js"), S = rooms.get(joined.code).state;
  let guard = 0;
  while (v.phase === "play" && guard++ < 400) {
    const pi = v.cur, shots = v.shots;
    await new Promise((r) => setTimeout(r, 70)); a.flush(); b.flush(); // under the rate limit
    seat[pi].send({ t: "act", a: Game.botMove(S, pi) });
    const got = await seat[1 - pi].next((m) => m.t === "aim" || (m.t === "room" && m.view && (m.view.shots !== shots || m.view.phase === "roundEnd")));
    assert.strictEqual(got.t, "room", "no aim from somebody who is not on turn");
    const e = got.events.find((x) => x.t === "shot"), film = P.run(e.from, e.shot);
    assert.strictEqual(film.ms, e.ms);
    film.balls.forEach((x, n) => { if (n && n !== e.spot) assert.deepStrictEqual(got.view.balls[n], x); });
    v = got.view;
  }
  assert.strictEqual(v.phase, "roundEnd");
  assert.strictEqual(v.last.over, true);

  b.send({ t: "act", a: { t: "shot", dx: 1, dy: 0, p: 1, sx: 0, sy: 0 } }); // nobody is on turn any more
  assert.match((await b.next((m) => m.t === "error")).msg, /niemand/);

  // back to the waiting room, Ben leaves, the computer joins and plays on its own
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  await a.next((m) => m.t === "room" && m.members.length === 1);
  a.send({ t: "bot" });
  const withBot = await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot);
  assert.strictEqual(withBot.members[1].name, Game.BOT_NAMES[0]);
  a.send({ t: "start" });
  v = (await a.next((m) => m.t === "room" && m.view)).view;
  if (v.cur === 0) { a.send({ t: "act", a: { t: "skip" } }); }
  const shot = await a.next((m) => m.t === "room" && m.events.some((e) => e.t === "shot" && e.pi === 1));
  assert.ok(shot.view.shots >= 1);
  a.ws.close(); b.ws.close();
});
