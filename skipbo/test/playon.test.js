"use strict";
// Rooms with several people (shared/room-server.js): playing on after the first one is through while somebody sits in the waiting
// room, votes on the result sheet when people go, two dropouts at once, the host leaves.
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.RATE_PER_S = "5000";
process.env.DROP_GRACE_MS = "120";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "skipbo-playon-"));
const { server, wss, rooms } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, f, ms = 4000) { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return; await sleep(10); } assert.fail("timeout: " + what); }
async function client() {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`), c = { ws, all: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.on("message", (d) => c.all.push(JSON.parse(d)));
  c.of = (t) => c.all.filter((m) => m.t === t);
  Object.defineProperty(c, "room", { get: () => c.of("room").pop() });
  await new Promise((r) => ws.on("open", r));
  return c;
}
async function table(names, start = true) {
  const cs = [await client()];
  cs[0].send({ t: "create", name: names[0] });
  await until("created", () => cs[0].room);
  const code = cs[0].room.code, room = rooms.get(code);
  for (const n of names.slice(1)) {
    const c = await client(); cs.push(c);
    c.send({ t: "join", code, name: n });
    await until(n + " joined", () => c.room);
    c.send({ t: "ready", on: true });
  }
  await until("ready", () => room.members.slice(1).every((m) => m.ready));
  if (start) { cs[0].send({ t: "start" }); await until("started", () => room.state); }
  return { cs, code, room };
}
// seat 0 has played his last stock card: he is through, the others could play on
function firstIsThrough(room) {
  const S = room.state;
  S.phase = "roundEnd"; S.places = [0]; S.players[0].fin = 1; S.last = { over: true, winner: 0, winners: [0], how: "stock", places: [0] };
}
// Dora went back to the waiting room, Ben and Cleo play on
async function playedOn() {
  const t = await table(["Anna", "Ben", "Cleo", "Dora"]), [, b, c, d] = t.cs;
  firstIsThrough(t.room);
  d.send({ t: "lobby" });
  await until("in the waiting room", () => t.room.members[3].lobby);
  b.send({ t: "playon", on: true }); c.send({ t: "playon", on: true });
  await until("played on", () => t.room.state.phase === "play");
  assert.ok(t.room.members[3].bot && t.room.members[3].standIn && t.room.members[3].lobby, "the computer plays for her, she stays in the waiting room");
  return t;
}
const close = (cs) => { for (const c of cs) c.ws.terminate(); };

test("playing on: who is in the waiting room can take the seat back, with the button or by reloading", async () => {
  const { cs, code, room } = await playedOn(), d = cs[3];
  await until("she is told", () => d.room.members[3].standIn && d.room.members[3].lobby);
  d.send({ t: "ready", on: true });
  await until("ready for the next game", () => room.members[3].ready);
  d.send({ t: "sit" });
  await until("back at the table", () => !room.members[3].bot && !room.members[3].lobby);
  assert.strictEqual(room.state.players[3].bot, false);
  // her actions count again
  room.state.cur = 3; const turn = room.state.turn;
  d.send({ t: "act", a: { t: "giveup" } });
  await until("her action was applied", () => room.state.turn !== turn || room.state.phase !== "play" || room.state.players[3].out);
  close(cs);

  const u = await playedOn(), secret = u.cs[3].of("joined")[0].secret;
  u.cs[3].ws.terminate();
  const again = await client();
  again.send({ t: "resume", code: u.code, secret });
  await until("back after a reload", () => !u.room.members[3].bot);
  assert.ok(!u.room.members[3].lobby && !u.room.state.players[3].bot, "at the table, not stuck between the two");
  close(u.cs.concat(again)); assert.ok(code);
});

test("playing on: leaving from the waiting room keeps the game of the others going", async () => {
  const { cs, room } = await playedOn(), state = room.state;
  cs[3].send({ t: "leave" });
  await until("left", () => cs[3].of("left").length);
  cs[0].send({ t: "lobby" }); cs[0].send({ t: "leave" }); // not over any more: a normal leave, with a vote
  await sleep(80);
  assert.strictEqual(room.state, state, "the game still runs");
  assert.deepStrictEqual(room.members.map((m) => m.name), ["Anna", "Ben", "Cleo", "Dora"], "every seat is still there");
  assert.ok(room.members[3].bot && !room.members[3].lobby);
  close(cs);
});

test("when the played-on game is over, whoever sat in the waiting room is a normal member again", async () => {
  const { cs, room } = await playedOn();
  const S = room.state;
  S.phase = "roundEnd"; S.last = { over: true, winner: 0, winners: [0], how: "stock", places: [0, 1, 2, 3], played: true };
  cs[1].send({ t: "lobby" });
  await until("no computer any more", () => !room.members[3].bot && !room.members[3].standIn);
  cs[0].send({ t: "end" });
  await until("waiting room", () => !room.state);
  assert.ok(room.members.every((m) => !m.bot));
  close(cs);
});

test("two people drop out at once: the others vote about both, one after the other", async () => {
  const { cs, room } = await table(["Anna", "Ben", "Cleo", "Dora"]), [a, b, c, d] = cs;
  c.ws.terminate(); d.ws.terminate();
  await until("first vote", () => room.leaveVote);
  const first = room.leaveVote.seat;
  a.send({ t: "leaveVote", choice: "wait" }); b.send({ t: "leaveVote", choice: "wait" });
  await until("second vote", () => room.leaveVote && room.leaveVote.seat !== first);
  const second = room.leaveVote.seat;
  assert.deepStrictEqual([first, second].sort(), [2, 3]);
  a.send({ t: "leaveVote", choice: "bot" }); b.send({ t: "leaveVote", choice: "bot" });
  await until("computer", () => room.members[second].bot);
  await sleep(150);
  assert.ok(!room.leaveVote && !room.members[first].bot, "they decided to wait for the first one: no new question");
  close(cs);
});

test("the votes on the result sheet do not wait for somebody who has gone", async () => {
  // Revanche: Cleo loses the connection for good
  let t = await table(["Anna", "Ben", "Cleo"]), [a, b, c] = t.cs;
  firstIsThrough(t.room);
  const old = t.room.state;
  a.send({ t: "rematch", on: true }); b.send({ t: "rematch", on: true });
  await until("two votes", () => t.room.members[0].rematch && t.room.members[1].rematch);
  assert.strictEqual(t.room.state, old);
  c.ws.terminate();
  await until("Revanche", () => t.room.state && t.room.state !== old);
  assert.deepStrictEqual(t.room.state.players.map((p) => p.name), ["Anna", "Ben"]);
  assert.ok(!t.room.leaveVote);
  close(t.cs);
  // Weiterspielen: Cleo goes back to the waiting room, then the same with leaving the room
  for (const how of ["lobby", "leave"]) {
    t = await table(["Anna", "Ben", "Cleo", "Dora"]); [a, b, c] = t.cs;
    firstIsThrough(t.room);
    b.send({ t: "playon", on: true }); t.cs[3].send({ t: "playon", on: true });
    await until("two votes", () => t.room.members[1].playon && t.room.members[3].playon);
    c.send({ t: how });
    await until("played on after " + how, () => t.room.state.phase === "play");
    close(t.cs);
  }
});

test("the host leaves the waiting room: somebody who is here takes over, not somebody who is gone", async () => {
  const { cs, room } = await table(["Anna", "Ben", "Cleo"], false), [a, b, c] = cs;
  b.ws.terminate();
  await until("Ben offline", () => a.room.members[1] && !a.room.members[1].online);
  a.send({ t: "leave" });
  await until("Anna gone", () => room.members.length === 2);
  assert.strictEqual(room.members[room.host].name, "Cleo");
  c.send({ t: "bot" }); c.send({ t: "start" });
  await until("Cleo can start", () => room.state);
  close(cs);
});
