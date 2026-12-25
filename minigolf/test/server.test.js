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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "minigolf-"));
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
  assert.strictEqual(info["minigolf"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Minigolf/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port);
  await a.open; await b.open;
  a.send({ t: "create", name: "Anna", course: "burg", holes: 3, limit: 0, level: 1, avatar: Game.AVATARS[3] });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, Game.AVATARS[3]);
  assert.strictEqual(lobby.course, "burg"); assert.strictEqual(lobby.holes, 3); assert.strictEqual(lobby.limit, 0);
  a.send({ t: "settings", course: "wiese", kind: 0 });
  await a.next((m) => m.t === "room" && m.course === "wiese");
  a.send({ t: "settings", course: "constructor" });
  await a.next((m) => m.t === "room" && m.course === "mix");
  a.send({ t: "settings", course: "wiese" });
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  const w = client(port); await w.open; w.send({ t: "join", code: joined.code, name: "Zuschauer", watch: true });
  a.send({ t: "start" });
  const first = await b.next((m) => m.t === "room" && m.view);
  assert.strictEqual(first.view.stage, "hole"); assert.strictEqual(first.view.players.length, 3);

  // both strike at the same time, the other one sees it and can replay it from the event alone
  const C = require("../public/course.js"), P = require("../public/physics.js"), S = rooms.get(joined.code).state, L = C.compile(S.holes[0].c, S.holes[0].w);
  a.send({ t: "act", a: { t: "shot", dx: 0, dz: -1, p: 0.12, k: Math.floor((Date.now() - S.t0) * 0.24) } });
  b.send({ t: "act", a: { t: "shot", dx: 0.1, dz: -1, p: 0.12 } });
  const seen = (m, pi) => m.t === "room" && m.events.find((e) => e.t === "shot" && e.pi === pi);
  const e0 = seen(await b.next((m) => seen(m, 0)), 0), e1 = seen(await a.next((m) => seen(m, 1)), 1);
  for (const e of [e0, e1]) { const r = P.run(L, e.from, e.d, e.k); assert.deepStrictEqual([r.res, r.n, r.at], [e.res, e.n, e.to]); }
  assert.ok(seen(await w.next((m) => seen(m, 0)), 0), "spectators see it too");
  a.send({ t: "act", a: { t: "shot", dx: 0, dz: -1, p: 0.3 } });
  assert.match((await a.next((m) => m.t === "error")).msg, /rollt/);

  // the rest of the round: pick the ball up, let the computer finish, look at the score card
  let v = null, guard = 0;
  while (guard++ < 400) {
    await new Promise((r) => setTimeout(r, 25));
    const S = rooms.get(joined.code).state; if (S.phase === "roundEnd") break;
    if (S.stage === "pause") { if (!S.players[0].ready) a.send({ t: "act", a: { t: "ready" } }); if (!S.players[1].ready) b.send({ t: "act", a: { t: "ready" } }); continue; }
    if (S.nextAt) { S.nextAt = Date.now(); a.send({ t: "act", a: { t: "nichts" } }); continue; } // do not wait for the last ball in a test
    for (const [i, c] of [[0, a], [1, b]]) if (!S.players[i].done) { S.players[i].free = 0; c.send({ t: "act", a: { t: "pick" } }); }
  }
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd", 5000)).view;
  assert.ok(v.last.over); assert.deepStrictEqual(v.last.winners, [2], "the computer is the only one who played");
  assert.ok(v.players.every((p) => p.scores.length === 3));
  a.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && m.members[0].lobby || (m.t === "room" && !m.view));
  for (const c of [a, b, w]) c.ws.close();
});
