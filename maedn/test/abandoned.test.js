"use strict";
// A game that nobody plays any more must not keep the people in the waiting room out (shared/room-server.js, freeTable).
const test = require("node:test"), assert = require("node:assert"), os = require("os"), path = require("path"), fs = require("fs"), WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "100000"; // the computers stand still: only people decide here
process.env.DROP_GRACE_MS = "150";
process.env.LEAVE_VOTE_MS = "300";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maedn-abandoned-"));
const { server, wss, rooms } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function client() {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`), inbox = []; let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    waiter = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } }; waiter();
  });
  await new Promise((r) => ws.on("open", r));
  return { ws, next, send: (m) => ws.send(JSON.stringify(m)) };
}
// Anna (host) and Ben have finished a game, Anna is back in the waiting room, Ben alone wanted a rematch with the computers
async function rematchOfOne() {
  const anna = await client(), ben = await client();
  anna.send({ t: "create", name: "Anna" }); const { code } = await anna.next((m) => m.t === "joined");
  ben.send({ t: "join", code, name: "Ben" }); const { secret } = await ben.next((m) => m.t === "joined");
  anna.send({ t: "bot" }); ben.send({ t: "ready", on: true }); await anna.next((m) => m.t === "room" && m.members.length === 3 && m.members.some((x) => x.ready));
  anna.send({ t: "start" }); await ben.next((m) => m.t === "room" && m.view);
  const S = rooms.get(code).state; S.phase = "roundEnd"; S.last = Object.assign({}, S.last, { over: true, winners: [0] });
  anna.send({ t: "lobby" }); await ben.next((m) => m.t === "room" && m.members.some((x) => x.name === "Anna" && x.lobby));
  ben.send({ t: "rematch", on: true }); const r = await anna.next((m) => m.t === "room" && m.view && m.view.phase !== "roundEnd" && m.members.some((x) => x.lobby)); // not a message of the first game
  assert.deepStrictEqual(r.members.filter((x) => x.lobby).map((x) => x.name), ["Anna"]);
  return { anna, ben, code, secret, room: rooms.get(code) };
}
const free = (m) => m.t === "room" && !m.view;
async function startsAgain(anna) {
  anna.send({ t: "start" }); const r = await anna.next((m) => m.t === "room" && m.view);
  assert.strictEqual(r.members[r.you].lobby, false, "Anna plays"); assert.strictEqual(r.host, r.you);
}

test("the last person leaves a rematch: the waiting room is free again and the host can start", async () => {
  const { anna, ben } = await rematchOfOne();
  ben.send({ t: "leave" }); await ben.next((m) => m.t === "left");
  const r = await anna.next(free); assert.ok(!r.members.some((x) => x.name === "Ben"), "Ben is out"); await startsAgain(anna);
  anna.ws.close();
});
test("the connection of the last person is gone: free after a while, a short break does no harm", async () => {
  const { anna, ben, code, secret, room } = await rematchOfOne();
  ben.ws.close(); await sleep(250); assert.ok(room.state, "not at once");
  const again = await client(); again.send({ t: "resume", code, secret }); await again.next((m) => m.t === "room" && m.view); await sleep(500);
  assert.ok(room.state, "Ben is back and plays on");
  again.ws.close(); await anna.next(free); await startsAgain(anna);
  anna.ws.close();
});
test("somebody still plays: nothing is ended when another one leaves", async () => {
  const { anna, ben, code, room } = await rematchOfOne();
  const cleo = await client(); cleo.send({ t: "join", code, name: "Cleo" }); await cleo.next((m) => m.t === "room");
  cleo.send({ t: "leave" }); await cleo.next((m) => m.t === "left"); await sleep(600);
  assert.ok(room.state && room.members.some((m) => m.name === "Ben" && !m.bot)); anna.ws.close(); ben.ws.close();
});
