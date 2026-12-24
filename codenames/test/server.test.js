"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "codenames-"));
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

test("a whole game over WebSockets: four are needed, teams at the table, the key only for the chiefs", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.codenames, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Codenames/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", time: 60, avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", time: 0, level: 3 });
  await a.next((m) => m.t === "room" && m.time === 0 && m.level === 3);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  a.send({ t: "start" });
  assert.match((await a.next((m) => m.t === "error")).msg, /mindestens 4/);
  a.send({ t: "bot" }); a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 4);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "setup");
  assert.strictEqual(v.key, null);

  // Anna is the chief of red, Ben guesses for red, the computers are blue
  a.send({ t: "act", a: { t: "side", team: 0, chief: true } });
  b.send({ t: "act", a: { t: "side", team: 0, chief: false } });
  await a.next((m) => m.t === "room" && m.view && m.view.players[0].chief && m.view.players[1].team === 0);
  const S = rooms.get(code).state;
  for (const i of [2, 3]) { S.players[i].team = 1; S.players[i].chief = i === 2; }
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");
  a.flush(); b.flush();
  a.send({ t: "act", a: { t: "go" } });
  const va = (await a.next((m) => m.t === "room" && m.view && m.view.phase !== "setup")).view, vb = (await b.next((m) => m.t === "room" && m.view && m.view.phase !== "setup")).view;
  assert.ok(Array.isArray(va.key));
  assert.strictEqual(vb.key, null);
  assert.strictEqual((await w.next((m) => m.t === "room" && m.view && m.view.phase !== "setup")).view.key, null);

  // red plays perfectly, blue is played by the computers
  v = va;
  let guard = 0;
  while (v.phase !== "roundEnd" && guard++ < 300) {
    if (v.phase === "clue" && v.cur === 0) a.send({ t: "act", a: { t: "clue", text: "Quark" + "abcdefghij"[guard % 10], n: -1 } });
    else if (v.phase === "guess" && v.team === 0) b.send({ t: "act", a: { t: "pick", i: S.key.findIndex((k, i) => k === 0 && !S.open[i]) } });
    const seq = v.seq;
    v = (await a.next((m) => m.t === "room" && m.view && (m.view.seq !== seq || m.view.phase === "roundEnd"))).view;
  }
  assert.strictEqual(v.phase, "roundEnd");
  assert.strictEqual(v.last.over, true);
  assert.ok(v.last.winners.length >= 2);
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  a.ws.close(); b.ws.close(); w.ws.close();
});
