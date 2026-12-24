"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "werwolf-"));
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

test("a whole game over WebSockets: secrets stay secret, the room's chat is closed while it runs", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.werwolf, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Werwolf/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", mode: 1, avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", mode: 9, tempo: 1, level: 3 });
  await a.next((m) => m.t === "room" && m.mode === 2 && m.tempo === 1 && m.level === 3);
  a.send({ t: "settings", mode: 1 });
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  a.send({ t: "bot" }); a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 4);
  a.send({ t: "start" });
  assert.match((await a.next((m) => m.t === "error")).msg, /mindestens 5/);
  for (let i = 0; i < 3; i++) a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 7);
  b.send({ t: "chat", text: "Hallo im Warteraum" });
  await a.next((m) => m.t === "chat");
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "roles");
  w.send({ t: "join", code, name: "Gast", watch: true });
  const seen = (await w.next((m) => m.t === "room" && m.view)).view;
  assert.ok(seen.players.every((p) => p.role === undefined));
  assert.strictEqual(seen.my, null);

  // the room's chat would reach everybody, also from the dead and the sleeping
  b.send({ t: "chat", text: "Ich bin tot und sage alles" });
  assert.match((await b.next((m) => m.t === "error")).msg, /Spiel-Chat/);

  // Anna and Ben only say when they are done, the computers do the rest
  const S = rooms.get(code).state;
  let guard = 0;
  const seat = [a, b];
  while (S.phase !== "roundEnd" && guard++ < 1500) {
    seat.forEach((c, i) => { if (!S.players[i].out && !S.players[i].ready && S.phase !== "roundEnd") c.send({ t: "act", a: { t: S.phase === "vote" ? "abstain" : "ready" } }); });
    if (S.phase === "vote" && S.until) S.until = Math.min(S.until, Date.now() + 60); // the last call takes no three seconds here
    await new Promise((r) => setTimeout(r, 25));
    if (guard % 4 === 0 && S.phase === "vote" && Date.now() > S.until) a.send({ t: "act", a: { t: "abstain" } });
  }
  assert.strictEqual(S.phase, "roundEnd");
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd")).view;
  assert.ok(v.last.over && v.players.every((p) => p.role));
  b.send({ t: "chat", text: "Jetzt wieder" }); // open again after the game
  await a.next((m) => m.t === "chat" && m.line.text === "Jetzt wieder");
  a.ws.close(); b.ws.close(); w.ws.close();
});
