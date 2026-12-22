"use strict";
// Galgenmännchen online: settings, a player picks the word, the others guess, the word stays hidden.
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.PARTY_SECRET = "test-geheim";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hangman-"));
const { server, wss, rooms, saveNow } = require("../server.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

const crypto = require("crypto");
const ticket = (room, name) => { const b = Buffer.from(JSON.stringify({ room, name, exp: Date.now() + 60000 })).toString("base64url"); return b + "." + crypto.createHmac("sha256", process.env.PARTY_SECRET).update(b).digest("base64url"); };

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
  return { ws, next, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("a player picks the word, the other guesses, nobody else sees it", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.hangman, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Galgenmännchen/);

  const anna = client(port), ben = client(port);
  await Promise.all([anna.open, ben.open]);
  anna.send({ t: "create", name: "Anna", pick: "player", goal: 3 });
  const { code } = await anna.next((m) => m.t === "joined");
  const lobby = await anna.next((m) => m.t === "room");
  assert.strictEqual(lobby.pick, "player");
  assert.strictEqual(lobby.goal, 3);
  anna.send({ t: "settings", pick: "nonsense", rules: { hard: true } });
  const set = await anna.next((m) => m.t === "room" && m.rules.hard);
  assert.strictEqual(set.pick, "random", "unknown picks fall back to random words");
  anna.send({ t: "settings", pick: "player" });
  await anna.next((m) => m.t === "room" && m.pick === "player");

  ben.send({ t: "join", code, name: "Ben" });
  await ben.next((m) => m.t === "joined");
  ben.send({ t: "ready", on: true });
  await anna.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].ready);
  anna.send({ t: "start" });
  const a1 = await anna.next((m) => m.t === "room" && m.view);
  const chooser = a1.view.chooser, picker = chooser === 0 ? anna : ben, guesser = chooser === 0 ? ben : anna;
  assert.strictEqual(a1.view.phase, "choose");
  assert.strictEqual(a1.view.maxErrors, 6);

  picker.send({ t: "act", a: { t: "word", word: "zwei Wörter" } });
  assert.match((await picker.next((m) => m.t === "error")).msg, /Leerzeichen/);
  picker.send({ t: "act", a: { t: "word", word: "Straße", hint: "draußen" } });
  const pv = await picker.next((m) => m.t === "room" && m.view && m.view.phase === "play");
  assert.strictEqual(pv.view.word, "STRAßE", "the picker sees the word");
  const gv = await guesser.next((m) => m.t === "room" && m.view && m.view.phase === "play");
  assert.strictEqual(gv.view.word, null, "the guesser does not");
  assert.strictEqual(gv.view.hint, "draußen");
  assert.ok(JSON.stringify(rooms.get(code).state).includes("STRAßE"));
  assert.ok(!JSON.stringify(gv).includes("STRAßE"), "not anywhere in the guesser's message");

  guesser.send({ t: "act", a: { t: "letter", l: "a" } });
  const hit = await guesser.next((m) => m.t === "room" && m.view && m.view.guessed.includes("A"));
  assert.deepStrictEqual(hit.view.mask, [null, null, null, "A", null, null]);
  picker.send({ t: "act", a: { t: "letter", l: "S" } });
  assert.match((await picker.next((m) => m.t === "error")).msg, /du rätst nicht mit/);
  guesser.send({ t: "act", a: { t: "solve", word: "straße" } });
  const end = await guesser.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd");
  assert.strictEqual(end.view.word, "STRAßE");
  assert.strictEqual(end.view.last.solver, end.view.me);
});

test("random words with a computer player: the bot guesses on its own", async () => {
  const port = server.address().port;
  const c = client(port); await c.open;
  c.send({ t: "create", name: "Cleo", pick: "random", level: 3 });
  await c.next((m) => m.t === "room");
  c.send({ t: "bot" });
  await c.next((m) => m.t === "room" && m.members.length === 2);
  c.send({ t: "start" });
  const v = await c.next((m) => m.t === "room" && m.view);
  assert.strictEqual(v.view.phase, "play");
  assert.ok(v.view.cat, "random words come with their category");
  // whenever it is Cleo's turn she plays the rarest letter still open; the round has to end
  const rare = "QXYßJÖÄÜVPKZFWBOMGCLUHDTARSINE".split("");
  const done = await (async () => {
    let m = v; // Cleo may be the one to start
    for (let k = 0; k < 120; k++) {
      if (m.view.phase === "roundEnd") return m;
      if (m.view.cur === m.view.me) {
        const l = rare.find((x) => !m.view.guessed.includes(x) && !m.view.wrong.includes(x));
        c.send({ t: "act", a: { t: "letter", l } });
      }
      m = await c.next((x) => x.t === "room" && x.view, 5000);
    }
  })();
  assert.ok(done, "the round ended");
});

test("a party asks for a room: seats come pre-filled and resume, an oversize party seats the first ones, the rest watch", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, url = `http://127.0.0.1:${port}/party-room`;
  const post = (secret, body) => fetch(url, { method: "POST", headers: { "x-party-secret": secret, "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.strictEqual((await fetch(url)).status, 405);
  assert.strictEqual((await post("falsch", { members: [{ name: "A" }] })).status, 403);
  assert.strictEqual((await post("test-geheim", { members: [] })).status, 400);

  // 11 people, 8 seats: the first eight (host first) sit, the others watch (the game has watchers)
  const names = Array.from({ length: 11 }, (_, i) => "P" + i);
  const members = names.map((name, i) => ({ name, avatar: "\ue100" }));
  const res = await post("test-geheim", { party: "PART", members });
  assert.strictEqual(res.status, 200);
  const out = await res.json();
  assert.strictEqual(out.max, 8);
  assert.deepStrictEqual(out.seats.map((s) => s.name), ["P0", "P1", "P2", "P3", "P4", "P5", "P6", "P7"]);
  assert.deepStrictEqual(out.watch, ["P8", "P9", "P10"]);
  assert.deepStrictEqual(out.out, []);

  const host = client(port), guest = client(port);
  await Promise.all([host.open, guest.open]);
  host.send({ t: "resume", code: out.code, secret: out.seats[0].secret });
  const joined = await host.next((m) => m.t === "room");
  assert.strictEqual(joined.you, 0);
  assert.strictEqual(joined.host, 0);
  assert.strictEqual(joined.party, "PART");
  assert.strictEqual(joined.members.length, 8);
  assert.deepStrictEqual(joined.members.map((m) => m.ready), [false, false, false, false, false, false, false, false], "everybody starts not ready: ready is pressed in the waiting room");
  guest.send({ t: "partyjoin", code: out.code, token: ticket(out.code, "P8") });
  const w = await guest.next((m) => m.t === "watching");
  assert.strictEqual(w.name, "P8");
  assert.strictEqual((await guest.next((m) => m.t === "room")).you, -1);

  // a small party: everybody sits, nobody watches
  const small = await (await post("test-geheim", { members: [{ name: "A" }, { name: "B" }, { name: "a" }] })).json();
  assert.deepStrictEqual(small.seats.map((s) => s.name), ["A", "B"], "duplicate names are dropped");
  host.ws.close(); guest.ws.close();
});

test("ping is answered, so clients can tell a dead socket from a live one", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const c = client(server.address().port);
  await c.open;
  c.send({ t: "ping" });
  assert.strictEqual((await c.next((m) => m.t === "pong")).t, "pong");
});

// ---- shared room server: transport and robustness ----
const http = require("http");
const get = (port, p, headers) => new Promise((res, rej) => http.get({ port, path: p, headers }, (r) => {
  const chunks = [];
  r.on("data", (c) => chunks.push(c));
  r.on("end", () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks) }));
}).on("error", rej));

test("text is gzipped for browsers that accept it, with security headers on everything", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const plain = await get(port, "/app.js", {});
  const gz = await get(port, "/app.js", { "accept-encoding": "gzip, deflate" });
  assert.strictEqual(plain.headers["content-encoding"], undefined);
  assert.strictEqual(gz.headers["content-encoding"], "gzip");
  assert.strictEqual(require("zlib").gunzipSync(gz.body).toString(), plain.body.toString(), "same bytes once unpacked");
  assert.ok(gz.body.length < plain.body.length / 2, "and much smaller");
  const page = await get(port, "/", { "accept-encoding": "gzip" });
  assert.strictEqual(page.headers["content-encoding"], "gzip");
  assert.strictEqual(page.headers["x-content-type-options"], "nosniff");
  assert.strictEqual(page.headers["referrer-policy"], "same-origin");
  const png = await get(port, "/nope.png", { "accept-encoding": "gzip" });
  assert.strictEqual(png.status, 404);
  assert.strictEqual(png.headers["x-content-type-options"], "nosniff", "also on errors");
});

test("a connection that floods the server is slowed down, a normal one is not", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const calm = client(port), wild = client(port);
  await calm.open; await wild.open;
  for (let i = 0; i < 30; i++) calm.send({ t: "ping" });
  let pongs = 0;
  for (let i = 0; i < 30; i++) { await calm.next((m) => m.t === "pong"); pongs++; }
  assert.strictEqual(pongs, 30, "a burst of 30 is fine");
  let got = 0;
  wild.ws.on("message", (d) => { if (JSON.parse(d).t === "pong") got++; });
  for (let i = 0; i < 150; i++) wild.send({ t: "ping" });
  const err = await wild.next((m) => m.t === "error");
  assert.match(err.msg, /langsamer/);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(got >= 35 && got < 100, "only part of the flood got through: " + got);
  calm.ws.close(); wild.ws.close();
});

test("saveNow writes the rooms to disk at once", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const c = client(server.address().port);
  await c.open;
  c.send({ t: "create", name: "Sven" });
  const j = await c.next((m) => m.t === "joined");
  saveNow();
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, "rooms.json"), "utf8"));
  assert.ok(saved.some((r) => r.code === j.code));
  c.ws.close();
});

test("party-seat: a member who comes late gets a seat, asking again gives the same seat, a full room says watch, secrets are checked", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, seat = `http://127.0.0.1:${port}/party-seat`, room = `http://127.0.0.1:${port}/party-room`;
  const post = (url, secret, body) => fetch(url, { method: "POST", headers: { "x-party-secret": secret, "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.strictEqual((await fetch(seat)).status, 405);
  assert.strictEqual((await post(seat, "falsch", { code: "AAAA", name: "X" })).status, 403);
  const made = await (await post(room, "test-geheim", { party: "SEAT", members: [{ id: "i1", name: "Anna" }, { id: "i2", name: "Ben" }] })).json();
  assert.deepStrictEqual(made.seats.map((s) => s.id), ["i1", "i2"], "the ids come back");
  assert.strictEqual((await (await post(seat, "test-geheim", { code: "ZZZZ", name: "Cem" })).json()).exists, false);

  const late = await (await post(seat, "test-geheim", { code: made.code, id: "i3", name: "Cem", avatar: "\ue102" })).json();
  assert.strictEqual(late.role, "play"); assert.ok(late.secret); assert.strictEqual(late.started, false);
  const again = await (await post(seat, "test-geheim", { code: made.code, name: "cem" })).json();
  assert.strictEqual(again.secret, late.secret, "same person (any spelling of the case), same seat");
  const anna = await (await post(seat, "test-geheim", { code: made.code, name: "Anna" })).json();
  assert.strictEqual(anna.secret, made.seats[0].secret, "an existing member gets his own seat, no second one");

  const c = client(port); await c.open;
  c.send({ t: "resume", code: made.code, secret: late.secret });
  const r = await c.next((m) => m.t === "room");
  assert.strictEqual(r.members.length, 3); assert.strictEqual(r.members[r.you].name, "Cem");
  c.ws.close();

  // fill the room, the next one only watches (hangman has watchers) and takes no seat
  let last;
  for (let i = 0; i < 12; i++) last = await (await post(seat, "test-geheim", { code: made.code, name: "N" + i })).json();
  assert.ok(last.role === "watch" || last.role === "out", "room full: " + last.role);
  assert.strictEqual(rooms.get(made.code).members.length <= 8, true);
});

test("a party's room cannot be entered by code and name (no stolen seats), names cannot imitate each other", async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const made = await (await fetch(`http://127.0.0.1:${port}/party-room`, { method: "POST", headers: { "x-party-secret": "test-geheim", "content-type": "application/json" }, body: JSON.stringify({ party: "ROOM", members: [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }] }) })).json();
  const c = client(port); await c.open;
  c.send({ t: "join", code: made.code, name: "Ben" }); // Ben is offline: before, anybody could take his seat this way
  assert.match((await c.next((m) => m.t === "error")).msg, /Party/);
  c.send({ t: "join", code: made.code, name: "Zoe" });
  assert.match((await c.next((m) => m.t === "error")).msg, /Party/, "and no new seat either");
  c.send({ t: "join", code: made.code, name: "Zoe", watch: true });
  assert.match((await c.next((m) => m.t === "error")).msg, /Party/, "a guessed code does not even let one watch");
  c.send({ t: "join", code: made.code, name: "Ben​", watch: true });
  c.ws.close();
  assert.strictEqual(rooms.get(made.code).members.length, 2);
  // a name with hidden characters is the same name
  const d = client(port); await d.open;
  d.send({ t: "create", name: "An​na‮" });
  const j = await d.next((m) => m.t === "room");
  assert.strictEqual(j.members[0].name, "Anna");
  d.ws.close();
});

test("in production nobody can open a room by hand over the socket (only the party makes rooms)", async () => {
  const { spawn } = require("child_process");
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ["server.js"], { cwd: path.join(__dirname, ".."), env: { ...process.env, PORT: String(port), NODE_ENV: "production", DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "prod-")), NO_SIGNAL_HANDLERS: "" } });
  try {
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("no start")), 8000); child.stdout.on("data", (d) => { if (/läuft auf/.test(String(d))) { clearTimeout(t); res(); } }); child.on("exit", () => rej(new Error("exited"))); });
    const c = client(port); await c.open;
    c.send({ t: "create", name: "Eve" });
    assert.match((await c.next((m) => m.t === "error")).msg, /Party/);
    c.ws.close();
  } finally { child.kill(); }
});

test("one address cannot hold hundreds of connections", async () => {
  const port = server.address().port, open = [];
  const connect = () => new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { "cf-connecting-ip": "203.0.113.9" } });
    open.push(ws);
    ws.on("close", (code) => resolve(code));
    ws.on("open", () => setTimeout(() => resolve(0), 50));
    ws.on("error", () => resolve(-1));
  });
  const codes = await Promise.all(Array.from({ length: 35 }, connect));
  assert.strictEqual(codes.filter((c) => c === 1013).length, 5);
  for (const ws of open) ws.terminate();
});
