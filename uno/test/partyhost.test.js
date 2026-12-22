"use strict";
// The party host stays the host of the game room, also when somebody else loads the page first.
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const http = require("http");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.PARTY_SECRET = "ticket-secret";
process.env.DROP_GRACE_MS = "0";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "uno-host-"));
const { server, wss } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

const ticket = (o, secret = "ticket-secret") => {
  const b = Buffer.from(JSON.stringify(Object.assign({ exp: Date.now() + 3600e3 }, o))).toString("base64url");
  return b + "." + crypto.createHmac("sha256", secret).update(b).digest("base64url");
};
function post(port, route, body) {
  return new Promise((res, rej) => {
    const data = JSON.stringify(body);
    const r = http.request({ port, path: route, method: "POST", headers: { "content-type": "application/json", "x-party-secret": "ticket-secret", "content-length": Buffer.byteLength(data) } }, (m) => { let s = ""; m.on("data", (c) => (s += c)); m.on("end", () => res(JSON.parse(s))); });
    r.on("error", rej); r.end(data);
  });
}
function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const check = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } };
    waiter = check; check();
  });
  return { ws, next, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}
const answer = (c, code, token) => { c.send({ t: "partyjoin", code, token }); return c.next((m) => ["joined", "watching", "left", "gone"].includes(m.t)); };
const started = () => new Promise((r) => server.listening ? r() : server.on("listening", r));

test("the party host is the host of the room, whoever loads first and after coming back", async () => {
  await started(); const port = server.address().port;
  const room = await post(port, "/party-room", { party: "PRTY", members: [{ id: "m1", name: "Anna" }, { id: "m2", name: "Ben" }] });
  const hostIs = (c, n) => c.next((m) => m.t === "room" && m.host === n);
  const join = async (id, name) => { const c = client(port); await c.open; c.send({ t: "partyjoin", code: room.code, token: ticket({ room: room.code, id, name }) }); return c; };
  const ben = await join("m2", "Ben");
  assert.strictEqual((await ben.next((m) => m.t === "room")).host, 0, "nobody takes over while the host is loading");
  const anna = await join("m1", "Anna");
  await hostIs(anna, 0);
  anna.ws.close();
  await hostIs(ben, 1);
  const again = await join("m1", "Anna");
  await hostIs(again, 0);
});

test("admin panel endpoint: list, skip, kick with a stand-in, no way back after a ban, close", async () => {
  await started(); const port = server.address().port;
  const people = [{ id: "a1", name: "Anna" }, { id: "a2", name: "Ben" }, { id: "a3", name: "Cleo" }];
  const room = await post(port, "/party-room", { party: "ADMN", members: people });
  const admin = (b) => post(port, "/party-admin", b), mine = async () => (await admin({ t: "list" })).rooms.find((r) => r.code === room.code);
  const come = async (p) => { const c = client(port); await c.open; return [c, await answer(c, room.code, ticket({ room: room.code, id: p.id, name: p.name }))]; };
  const cs = [];
  for (const p of people) cs.push((await come(p))[0]);
  assert.deepStrictEqual((await mine()).members.map((m) => m.name), ["Anna", "Ben", "Cleo"]);
  assert.strictEqual((await mine()).started, false);
  // out of the waiting room
  await admin({ t: "kick", code: room.code, id: "a3", name: "Cleo", ban: true });
  assert.strictEqual((await cs[2].next((m) => m.t === "left")).reason, "kicked");
  assert.strictEqual((await come(people[2]))[1].t, "left");
  assert.deepStrictEqual((await mine()).members.map((m) => m.name), ["Anna", "Ben"]);

  cs[1].send({ t: "ready", on: true });
  await cs[0].next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  cs[0].send({ t: "start" });
  await cs[1].next((m) => m.t === "room" && m.view);
  const turn = (await mine()).members.find((m) => m.turn).name;
  assert.ok(!(await admin({ t: "skip", code: room.code, name: turn })).error);
  assert.notStrictEqual((await mine()).members.find((m) => m.turn).name, turn);
  await admin({ t: "kick", code: room.code, id: "a2", name: "Ben", ban: true });
  assert.strictEqual((await mine()).started, true, "the game goes on with a computer");
  await admin({ t: "end", code: room.code });
  assert.strictEqual((await mine()).started, false);
  assert.ok((await admin({ t: "kick", code: room.code, name: "Niemand" })).error);
  await admin({ t: "close", code: room.code });
  assert.strictEqual(await mine(), undefined);
  assert.ok((await admin({ t: "close", code: room.code })).error);
});

test("a ticket with a full visiting card still gets a seat", async () => {
  await started(); const port = server.address().port;
  const room = await post(port, "/party-room", { party: "CARD", members: [{ id: "v1", name: "Anna" }] });
  const c = client(port); await c.open;
  const got = await answer(c, room.code, ticket({ room: room.code, id: "v1", name: "Anna", look: { pad: "x".repeat(1500) } }));
  assert.strictEqual(got.t, "joined");
});
