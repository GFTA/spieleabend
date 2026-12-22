"use strict";
// The hub proxy: /g/<id>/... reaches the game server (HTTP and WebSocket), nothing else does.
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const net = require("net");
const fs = require("fs");
const os = require("os");
const path = require("path");

const seen = [];
// a fake game server: answers HTTP, echoes WebSocket frames raw after the handshake
const game = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    seen.push({ url: req.url, method: req.method, headers: req.headers, body });
    if (req.url === "/slow") return; // never answers
    if (req.url === "/dies") { res.writeHead(200, { "content-type": "text/plain", "content-length": 1000 }); res.write("halb"); return setTimeout(() => req.socket.destroy(), 50); }
    if (req.url === "/moved") { res.writeHead(302, { location: "/elsewhere", "set-cookie": ["a=1", "b=2"] }); return res.end(); }
    if (req.url === "/teapot") { res.writeHead(418, { "content-type": "text/plain" }); return res.end("tee"); }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ url: req.url, method: req.method, body }));
  });
});
game.on("upgrade", (req, socket) => {
  seen.push({ upgrade: req.url, headers: req.headers });
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: x\r\n\r\n");
  socket.on("data", (d) => socket.write("echo:" + d));
});
game.listen(0);

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hub-")), "games.json");
process.env.PORT = "0";
process.env.GAMES_FILE = file;
let base, port;

test.before(async () => {
  await new Promise((r) => (game.listening ? r() : game.on("listening", r)));
  fs.writeFileSync(file, JSON.stringify([
    { id: "uno", name: "Uno", url: "/g/uno/", status: `http://127.0.0.1:${game.address().port}/info` },
    { id: "gone", name: "Weg", url: "/g/gone/", status: "http://127.0.0.1:9/info" }
  ]));
  const { server } = require("../server.js");
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  port = server.address().port; base = `http://127.0.0.1:${port}`;
});
test.after(() => { game.close(); setImmediate(() => process.exit()); });

test("HTTP: path prefix is stripped, query, method and body arrive, the hub marks the request", async () => {
  const r = await fetch(base + "/g/uno/app.js?v=1", { method: "POST", body: "hallo", headers: { "x-hub": "0" } });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { url: "/app.js?v=1", method: "POST", body: "hallo" });
  const last = seen[seen.length - 1];
  assert.strictEqual(last.headers["x-hub"], "1", "a client cannot fake or unset the hub marker");
});
test("HTTP: status codes, redirects and several cookies pass through untouched", async () => {
  const t = await fetch(base + "/g/uno/teapot"); assert.strictEqual(t.status, 418); assert.strictEqual(await t.text(), "tee");
  const m = await fetch(base + "/g/uno/moved", { redirect: "manual" });
  assert.strictEqual(m.status, 302); assert.strictEqual(m.headers.get("location"), "/elsewhere");
  assert.deepStrictEqual(m.headers.getSetCookie(), ["a=1", "b=2"]);
});
test("a game address without the trailing slash is redirected, the query survives", async () => {
  const r = await fetch(base + "/g/uno?party=ABCD", { redirect: "manual" });
  assert.strictEqual(r.status, 301); assert.strictEqual(r.headers.get("location"), "/g/uno/?party=ABCD");
});
test("unknown game: 404, game server down: 502, neither crashes the hub", async () => {
  assert.strictEqual((await fetch(base + "/g/nope/")).status, 404);
  assert.strictEqual((await fetch(base + "/g/gone/info")).status, 502);
  assert.strictEqual((await fetch(base + "/games.json")).status, 200, "the hub itself still answers");
});
test("the internal party endpoints of a game are not reachable from outside", async () => {
  const before = seen.length;
  for (const p of ["/g/uno/party-room", "/g/uno/party-status", "/g/uno/party-seat"]) {
    const r = await fetch(base + p, { method: "POST", headers: { "x-party-secret": "x" }, body: "{}" });
    assert.strictEqual(r.status, 404, p);
  }
  assert.strictEqual(seen.length, before, "the request never reached the game");
});
test("path tricks stay inside: dot segments cannot reach other hosts' files or the game's internals", async () => {
  const r = await fetch(base + "/g/uno/../../etc/passwd");
  assert.notStrictEqual(r.status, 200);
  const r2 = await fetch(base + "/g/uno/%2e%2e/%2e%2e/etc/passwd");
  assert.ok(r2.status === 404 || r2.status === 200, "answered by the game, not by the file system");
  if (r2.status === 200) assert.ok(!/root:/.test(await r2.text()));
});
test("the game id in the path must look like an id", async () => {
  for (const p of ["/g/UNO/", "/g/u/", "/g/../x", "/g/uno%2fx/"]) {
    const r = await fetch(base + p, { redirect: "manual" });
    assert.ok([301, 400, 404].includes(r.status), p + " -> " + r.status);
  }
});

function upgrade(p, extra = "") {
  return new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1", () => s.write(`GET ${p} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: abc\r\nSec-WebSocket-Version: 13\r\n${extra}\r\n`));
    let buf = ""; const t = setTimeout(() => { s.destroy(); resolve({ buf, s, closed: false }); }, 1500);
    s.on("data", (d) => { buf += d; if (/\r\n\r\n/.test(buf)) { clearTimeout(t); resolve({ buf, s, closed: false }); } });
    s.on("close", () => { clearTimeout(t); resolve({ buf, s, closed: true }); });
    s.on("error", () => {});
  });
}
test("WebSocket: the handshake reaches /ws of the game and bytes flow both ways", async () => {
  const { buf, s } = await upgrade("/g/uno/ws?x=1");
  assert.match(buf, /^HTTP\/1.1 101/);
  assert.strictEqual(seen[seen.length - 1].upgrade, "/ws?x=1");
  assert.strictEqual(seen[seen.length - 1].headers["x-hub"], "1");
  const echo = await new Promise((r) => { s.once("data", (d) => r(String(d))); s.write("ping"); });
  assert.strictEqual(echo, "echo:ping");
  s.destroy();
});
test("WebSocket: only /ws of a known, running game is let through", async () => {
  for (const p of ["/g/uno/info", "/g/nope/ws", "/g/gone/ws", "/ws", "/party/events"]) {
    const r = await upgrade(p);
    assert.ok(r.closed && !/101/.test(r.buf), p + " must be refused, got " + JSON.stringify(r.buf.slice(0, 30)));
  }
});
test("a client that vanishes mid-handshake does not take the hub down", async () => {
  for (let i = 0; i < 20; i++) { const s = net.connect(port, "127.0.0.1", () => { s.write("GET /g/uno/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n"); s.destroy(); }); s.on("error", () => {}); }
  await new Promise((r) => setTimeout(r, 200));
  assert.strictEqual((await fetch(base + "/g/uno/info")).status, 200);
});
test("a game server that dies in the middle of an answer ends it for the browser too", async () => {
  const r = await fetch(base + "/g/uno/dies", { signal: AbortSignal.timeout(3000) });
  assert.strictEqual(r.status, 200);
  await assert.rejects(r.text(), (e) => e.name !== "TimeoutError", "the connection is cut, nobody waits forever");
  assert.strictEqual((await fetch(base + "/g/uno/info")).status, 200, "the hub is fine");
});
test("games.json is re-read when it changes (a new game appears without a restart)", async () => {
  assert.strictEqual((await fetch(base + "/g/new/")).status, 404);
  const list = JSON.parse(fs.readFileSync(file, "utf8")); list.push({ id: "new", name: "N", url: "/g/new/", status: `http://127.0.0.1:${game.address().port}/info` });
  fs.writeFileSync(file, JSON.stringify(list, null, 1));
  assert.strictEqual((await fetch(base + "/g/new/info")).status, 200);
});
