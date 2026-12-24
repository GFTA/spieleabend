"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "imposter-"));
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

test("two people, two computers and a watcher: a whole round over WebSockets without a leak, and the way back", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.imposter, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Imposter/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "settings", rounds: 1, laps: 1, time: 0, mode: 1, imps: "constructor" });
  const set = await a.next((m) => m.t === "room" && m.rounds === 1);
  assert.deepStrictEqual([set.laps, set.time, set.mode, set.imps], [1, 0, 1, 1]);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  a.send({ t: "start" });
  assert.match((await a.next((m) => m.t === "error")).msg, /mindestens 3/);
  a.send({ t: "bot" }); a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 4);

  // whatever reaches Ben (the imposter) and the watcher before the round is over must not hold the word
  let word = null;
  const leaks = [];
  for (const [who, c] of [["Ben", b], ["Gast", w]]) c.ws.on("message", (d) => { const t = String(d), m = JSON.parse(t); if (word && m.view && m.view.phase !== "roundEnd" && t.includes(word)) leaks.push(who); });
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "word");
  const S = rooms.get(code).state;
  S.players.forEach((p, i) => { p.imp = i === 1; });
  S.starter = 0; S.word = Game.LIST.findIndex((x) => x.w === "Pinguin"); word = "Pinguin";
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");

  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "hint")).view;
  assert.strictEqual(v.card.word, "Pinguin");
  a.send({ t: "act", a: { t: "hint", text: "Pinguine" } });
  assert.match((await a.next((m) => m.t === "error")).msg, /verrät/);
  a.send({ t: "act", a: { t: "hint", text: "Frack" } });
  v = (await b.next((m) => m.t === "room" && m.view && m.view.cur === 1)).view;
  assert.deepStrictEqual(v.card, { word: "", imp: true, topic: "", mates: [] });
  b.send({ t: "act", a: { t: "said" } });
  await a.next((m) => m.t === "room" && m.view && m.view.phase === "talk"); // the computers gave their hints on their own
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  await a.next((m) => m.t === "room" && m.view && m.view.phase === "vote");
  a.send({ t: "act", a: { t: "vote", i: 1 } }); b.send({ t: "act", a: { t: "vote", i: 0 } });
  await b.next((m) => m.t === "room" && m.view && (m.view.phase === "reveal" || m.view.tied));
  // however the computers voted: finish the round on the engine
  let guard = 0;
  while (S.phase !== "roundEnd" && guard++ < 50) {
    if (S.phase === "vote") S.players.forEach((_, i) => Game.act(S, i, { t: "vote", i: S.tied && !S.tied.includes(1) ? S.tied.find((x) => x !== i) : i === 1 ? (S.tied ? S.tied.find((x) => x !== 1) : 0) : 1 }));
    else if (S.phase === "guess") Game.act(S, S.cur, { t: "guess", text: "weiß nicht" });
    else { S.until = 1; Game.tick(S); }
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(leaks, []);
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  a.ws.close(); b.ws.close(); w.ws.close();
});
