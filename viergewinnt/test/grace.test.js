"use strict";
// A connection that drops is not a "leave" at once: a restart or a flaky network brings it back within seconds. Only after the grace
// time the others are asked; coming back in time means nothing happened at all.
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "3600000";
process.env.DROP_GRACE_MS = "700";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vier-grace-"));
const { server, wss, rooms } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const check = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } };
    waiter = check; check();
  });
  return { ws, next, flush: () => { inbox.length = 0; }, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("a drop that comes back in time starts no vote; one that does not, starts it after the grace time", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const a = client(port), b = client(port); await a.open; await b.open;
  a.send({ t: "create", name: "Anna" });
  const ja = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: ja.code, name: "Ben" });
  const jb = await b.next((m) => m.t === "joined");
  await a.next((m) => m.t === "room" && m.members.length === 2);
  b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  await a.next((m) => m.t === "room" && m.view);

  // Ben's connection breaks and comes back after 200 ms
  b.ws.terminate();
  const off = await a.next((m) => m.t === "room" && !m.members[1].online);
  assert.ok(!off.leaveVote, "no vote while the grace time runs: the member only shows as offline");
  await sleep(200);
  const b2 = client(port); await b2.open;
  b2.send({ t: "resume", code: ja.code, secret: jb.secret });
  await b2.next((m) => m.t === "room" && m.view);
  await sleep(900); // longer than the grace time: the timer must have been cancelled
  assert.ok(!rooms.get(ja.code).leaveVote, "back in time: nothing happened");
  assert.ok(!rooms.get(ja.code).members[1].bot);

  // now Ben is gone for good
  a.flush();
  b2.ws.terminate();
  const vote = await a.next((m) => m.t === "room" && m.leaveVote && m.leaveVote.seat === 1, 3000);
  assert.strictEqual(vote.leaveVote.name, "Ben");
  assert.ok(vote.leaveVote.left > 0 && vote.leaveVote.total > 0, "the vote carries its countdown");
  a.ws.close();
});
