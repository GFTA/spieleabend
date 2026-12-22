"use strict";
// The party's signed ticket ("partyjoin"): a valid ticket always ends in the same seat for the same person,
// forged, expired or foreign tickets are refused, a full room is answered honestly.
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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vier-ticket-"));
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

test("a valid ticket gives the seat made by the party, again and again the same one", async () => {
  await started(); const port = server.address().port;
  const room = await post(port, "/party-room", { party: "PRTY", members: [{ id: "m1", name: "Anna" }, { id: "m2", name: "Ben" }] });
  const c = client(port); await c.open;
  const j = await answer(c, room.code, ticket({ room: room.code, id: "m1", name: "Anna" }));
  assert.strictEqual(j.t, "joined");
  assert.strictEqual(j.secret, room.seats.find((s) => s.name === "Anna").secret, "the seat the party created");
  const c2 = client(port); await c2.open;
  const j2 = await answer(c2, room.code, ticket({ room: room.code, id: "m1", name: "Anna" }));
  assert.strictEqual(j2.secret, j.secret, "same person, same seat");
  // somebody whose name changed in the party still gets his seat: matched by id
  const c3 = client(port); await c3.open;
  const j3 = await answer(c3, room.code, ticket({ room: room.code, id: "m2", name: "Benny" }));
  assert.strictEqual(j3.secret, room.seats.find((s) => s.name === "Ben").secret);
});

test("forged, expired, foreign or garbage tickets are refused; a missing room is 'gone'", async () => {
  const port = server.address().port;
  const room = await post(port, "/party-room", { party: "PRT2", members: [{ id: "m1", name: "Anna" }] });
  const bad = [ticket({ room: room.code, id: "x", name: "Mallory" }, "wrong-secret"), ticket({ room: room.code, id: "x", name: "Mallory", exp: Date.now() - 1 }),
    ticket({ room: "ZZZZ", id: "x", name: "Mallory" }), "kaputt", "a.b", null, 42, {}, "x".repeat(2000)];
  for (const t of bad) { const c = client(port); await c.open; const r = await answer(c, room.code, t); assert.strictEqual(r.t, "left", String(t).slice(0, 20)); assert.strictEqual(r.reason, "ticket"); c.ws.close(); }
  const c = client(port); await c.open;
  assert.strictEqual((await answer(c, "NOPE", ticket({ room: "NOPE", id: "x", name: "X" }))).t, "gone");
});

test("a new person with a good ticket gets a free seat; in a full room the answer is watching or an honest 'full'", async () => {
  const port = server.address().port;
  const room = await post(port, "/party-room", { party: "PRT3", members: [{ id: "m1", name: "Anna" }] });
  const b = client(port); await b.open;
  const j = await answer(b, room.code, ticket({ room: room.code, id: "m9", name: "Ben", avatar: "\ue101" }));
  assert.strictEqual(j.t, "joined");
  const c = client(port); await c.open;
  const r = await answer(c, room.code, ticket({ room: room.code, id: "m10", name: "Cem" }));
  assert.ok(r.t === "watching" || (r.t === "left" && r.reason === "full"), JSON.stringify(r));
});

test("somebody seated by the party whose page has not loaded yet is marked 'loading' until he connects", async () => {
  const port = server.address().port;
  const room = await post(port, "/party-room", { party: "PRT4", members: [{ id: "m1", name: "Anna" }, { id: "m2", name: "Ben" }] });
  const a = client(port); await a.open;
  await answer(a, room.code, ticket({ room: room.code, id: "m1", name: "Anna" }));
  const r1 = await a.next((m) => m.t === "room" && m.members.some((x) => x.name === "Ben"));
  assert.strictEqual(r1.members.find((x) => x.name === "Ben").loading, true);
  assert.ok(!r1.members.find((x) => x.name === "Anna").loading);
  const b = client(port); await b.open;
  await answer(b, room.code, ticket({ room: room.code, id: "m2", name: "Ben" }));
  const r2 = await a.next((m) => m.t === "room" && m.members.every((x) => !x.loading));
  assert.ok(r2);
});
