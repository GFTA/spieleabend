"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "roulette-"));
const { server, wss } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 15000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  });
  return { ws, next, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("a room with two people and a computer: bets are shared, the wheel turns and pays", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.roulette, true);

  const a = client(port), b = client(port);
  await a.open; await b.open;
  a.send({ t: "create", name: "Anna", spins: 5, bank: 500, time: 20, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code, name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  a.send({ t: "settings", spins: 10 });
  await a.next((m) => m.t === "room" && m.spins === 10);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "bet");
  assert.strictEqual(v.spins, 10);

  a.send({ t: "act", a: { t: "bet", key: "red", amt: 25 } });
  v = (await b.next((m) => m.t === "room" && m.view && m.view.players[0].bets.red === 25)).view;
  assert.strictEqual(v.players[0].chips, 475);
  b.send({ t: "act", a: { t: "skip", pi: 0 } }); // only the host may skip
  assert.match((await b.next((m) => m.t === "error")).msg, /Host/);
  a.send({ t: "act", a: { t: "ready" } });
  b.send({ t: "act", a: { t: "ready" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "spin")).view;
  assert.ok(Number.isInteger(v.result));
  // the server's own clock pays out and opens the next round
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "pay", Game.SPIN_MS + 4000)).view;
  assert.strictEqual(v.history[0], v.result);
  assert.strictEqual(v.players[0].chips, Game.colorOf(v.result) === "red" ? 525 : 475);
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "bet", Game.PAY_MS + 4000)).view;
  assert.strictEqual(v.round, 2);
  a.ws.close(); b.ws.close();
});
