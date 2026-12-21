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
