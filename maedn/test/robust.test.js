"use strict";
// Things that once broke a room or the whole server (found by scripts/fuzz-rooms.js and scripts/fuzz-engines.js).
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "3600000";
process.env.DROP_GRACE_MS = "0"; // these tests expect the leave vote at once (the real server waits a few seconds)
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maedn-robust-"));
const { server, wss, rooms } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  ws.on("error", () => {});
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const check = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } };
    waiter = check; check();
  });
  return { ws, next, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}
const port = async () => { await new Promise((r) => (server.listening ? r() : server.once("listening", r))); return server.address().port; };
async function room3(p) {
  const [a, b, c] = [client(p), client(p), client(p)];
  await Promise.all([a.open, b.open, c.open]);
  a.send({ t: "create", name: "Anna" });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben" }); c.send({ t: "join", code, name: "Cleo" });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  b.send({ t: "ready", on: true }); c.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready && m.members[2].ready);
  a.send({ t: "start" });
  await a.next((m) => m.t === "room" && m.view);
  return { a, b, c, code };
}

test("a message that is too big closes that connection and does not take the server down", async () => {
  const p = await port();
  const crashes = []; const onCrash = (e) => crashes.push(e); // before the fix a frame over the limit was an uncaught exception that killed the process
  process.on("uncaughtException", onCrash);
  const evil = client(p); await evil.open;
  evil.ws.send("x".repeat(100000));
  await new Promise((r) => evil.ws.once("close", r));
  await new Promise((r) => setTimeout(r, 200));
  process.off("uncaughtException", onCrash);
  assert.deepStrictEqual(crashes.map((e) => e.message), [], "no uncaught exception");
  const ok = client(p); await ok.open;
  ok.send({ t: "ping" });
  assert.strictEqual((await ok.next((m) => m.t === "pong")).t, "pong", "the server still answers");
});

test("somebody who went back to the waiting room after the game can leave without moving the others onto the wrong seat", async () => {
  const p = await port();
  const { a, b, c, code } = await room3(p);
  for (const x of [b, c]) x.send({ t: "act", a: { t: "giveup" } });
  await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd" && m.view.last.over);
  b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && m.members[1].lobby);
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  const r = rooms.get(code);
  assert.deepStrictEqual(r.members.map((m) => m.name), ["Anna", "Cleo"]);
  assert.ok(!r.state || r.state.players.every((pl, i) => r.members[i] && r.members[i].name === pl.name), "seats still line up with the members");
  a.send({ t: "ready", on: true }); c.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && !m.view && m.members.every((x) => x.ready));
  a.send({ t: "start" });
  const v = await a.next((m) => m.t === "room" && m.view && m.view.phase === "play");
  assert.deepStrictEqual(v.view.players.map((x) => x.name).sort(), ["Anna", "Cleo"], "the next game starts with the right people");
});

test("a computer standing in for the host does not keep the host role", async () => {
  const p = await port();
  const { a, b, c, code } = await room3(p);
  a.send({ t: "leave" }); // the host leaves mid-game: the others vote for a computer
  await a.next((m) => m.t === "left");
  b.send({ t: "leaveVote", choice: "bot" }); c.send({ t: "leaveVote", choice: "bot" });
  const v = await b.next((m) => m.t === "room" && !m.leaveVote && m.members[0].bot, 4000);
  assert.ok(!v.members[v.host].bot, "the host is a person");
  assert.ok(!rooms.get(code).members[rooms.get(code).host].bot);
});

test("when the last person leaves, whoever still watches is told the room is gone", async () => {
  const p = await port();
  const a = client(p), w = client(p); await Promise.all([a.open, w.open]);
  a.send({ t: "create", name: "Solo" });
  const { code } = await a.next((m) => m.t === "joined");
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");
  a.send({ t: "leave" });
  assert.strictEqual((await w.next((m) => m.t === "gone")).t, "gone");
  assert.ok(!rooms.has(code));
  for (const ws of wss.clients) assert.notStrictEqual(ws.code, code, "nothing stays attached to a closed room");
});
