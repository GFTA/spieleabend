"use strict";
// Rematch after a finished game: everybody who still looks at the result votes, with all votes in the same players start again;
// the host can start early with the ones who voted (shared/room-server.js).
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DROP_GRACE_MS = "0";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maedn-rematch-"));
const { server, wss } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout " + new Error().stack.split("\n").find((l) => /rematch.test/.test(l) && !/:24:/.test(l)) + " " + JSON.stringify(inbox.slice(-2).map((m) => [m.t, m.view && m.view.phase, m.members && m.members.map((x) => x.rematch)])))), ms);
    const check = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } };
    waiter = check; check();
  });
  return { ws, inbox, next, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rematch vote starts the same players again; the host can go early", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const [anna, ben, cleo] = [client(port), client(port), client(port)];
  await Promise.all([anna.open, ben.open, cleo.open]);
  anna.send({ t: "create", name: "Anna" });
  const { code } = await anna.next((m) => m.t === "joined");
  ben.send({ t: "join", code, name: "Ben" }); cleo.send({ t: "join", code, name: "Cleo" });
  await anna.next((m) => m.t === "room" && m.members.length === 3);
  ben.send({ t: "ready", on: true }); cleo.send({ t: "ready", on: true });
  await anna.next((m) => m.t === "room" && m.members[1].ready && m.members[2].ready);
  anna.send({ t: "start" });
  await anna.next((m) => m.t === "room" && m.view && m.view.phase === "play");

  // a vote before the game is over does nothing
  ben.send({ t: "rematch", on: true });
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(!anna.inbox.some((m) => m.t === "room" && m.members.some((x) => x.rematch)));

  for (const p of [ben, cleo]) p.send({ t: "act", a: { t: "giveup" } });
  let v = await anna.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd");
  assert.ok(v.view.last.over);
  ben.send({ t: "rematch", on: true });
  v = await anna.next((m) => m.t === "room" && m.members[1].rematch);
  assert.deepStrictEqual(v.members.map((m) => !!m.rematch), [false, true, false]);
  ben.send({ t: "rematch", on: false });
  v = await anna.next((m) => m.t === "room" && !m.members[1].rematch);
  // everybody in: the same three play again
  for (const p of [anna, ben, cleo]) p.send({ t: "rematch", on: true });
  v = await anna.next((m) => m.t === "room" && m.view && m.view.phase === "play");
  assert.deepStrictEqual(v.view.players.map((p) => p.name), ["Anna", "Ben", "Cleo"]);
  assert.ok(v.members.every((m) => !m.rematch && !m.lobby), "votes are cleared for the new game");

  // second game: Cleo does not vote, the host does not wait
  for (const p of [ben, cleo]) p.send({ t: "act", a: { t: "giveup" } });
  await anna.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd");
  ben.send({ t: "rematchGo" }); // only the host may
  anna.send({ t: "rematchGo" });
  assert.match((await anna.next((m) => m.t === "error")).msg, /mindestens 2/, "nobody voted yet");
  anna.send({ t: "rematch", on: true }); ben.send({ t: "rematch", on: true });
  await anna.next((m) => m.t === "room" && m.members[0].rematch && m.members[1].rematch);
  anna.send({ t: "rematchGo" });
  v = await anna.next((m) => m.t === "room" && m.view && m.view.phase === "play");
  assert.deepStrictEqual(v.view.players.map((p) => p.name), ["Anna", "Ben"]);
  assert.deepStrictEqual(v.members.map((m) => m.lobby), [false, false, true], "Cleo waits in the waiting room");
  for (const c of [anna, ben, cleo]) c.ws.close();
});
