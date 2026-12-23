"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DROP_GRACE_MS = "0"; // these tests expect the leave vote at once (the real server waits a few seconds)
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maedn-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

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
  // newest room state seen so far; empties the inbox so no stale state is read later
  const latest = () => {
    const err = inbox.find((m) => m.t === "error");
    if (err) throw new Error(err.msg);
    const last = inbox.filter((m) => m.t === "room" && m.view).pop();
    inbox.length = 0;
    return last;
  };
  return { ws, next, latest, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rooms, avatars, spectators, a full game with computers over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.maedn, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Mensch ärgere dich nicht/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/vendor/qrcode.js`)).status, 200);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port), c = client(port), d = client(port);
  await a.open; await b.open; await c.open; await d.open;
  a.send({ t: "create", name: "Anna", goal: 1, rules: { hit: true }, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, "\ue109");
  assert.strictEqual(lobby.members[1].avatar, "\ue10a");
  assert.strictEqual(lobby.rules.hit, true);
  assert.strictEqual(lobby.rules.three, false);

  // two computers make four players
  a.send({ t: "bot" }); a.send({ t: "bot" });
  const full = await a.next((m) => m.t === "room" && m.members.length === 4);
  assert.deepStrictEqual(full.members.slice(2).map((m) => m.name), ["Robo Rudi", "Käpt'n Chip"]);
  b.send({ t: "start" });
  assert.match((await b.next((m) => m.t === "error")).msg, /Nur/);
  b.send({ t: "ready", on: true }); // the host starts with everyone who is ready
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "settings", goal: 2, level: 1, rules: { rush: true } });
  await a.next((m) => m.t === "room" && m.goal === 2 && m.rules.rush);

  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.deepStrictEqual(v.players.map((p) => p.seat), [0, 1, 2, 3]);
  assert.deepStrictEqual(v.players.map((p) => p.pieces[0]), [0, 0, 0, 0], "quick start");
  // Chris comes late and watches the running game
  c.send({ t: "join", code: joined.code, name: "Chris", avatar: "\ue103", watch: true });
  assert.strictEqual((await c.next((m) => m.t === "watching")).name, "Chris");
  assert.strictEqual((await c.next((m) => m.t === "room" && m.view)).you, -1);
  c.send({ t: "react", e: "Ärger dich nicht!" });
  assert.deepStrictEqual(await a.next((m) => m.t === "react"), { t: "react", pi: -1, e: "Ärger dich nicht!", name: "Chris" });

  // Anna and Ben roll and take the first move; the computers play on their own
  // (both inboxes get drained before every step and the newest state wins; reading one
  // inbox while the other kept older states made the test act for the wrong player)
  const seat = [a, b];
  for (let k = 0; k < 12; k++) {
    await new Promise((r) => setTimeout(r, 60));
    const la = a.latest(), lb = b.latest();
    v = (la || lb || { view: v }).view;
    if (v.phase !== "play" || v.cur > 1) continue; // the computers are on
    const me = seat[v.cur];
    if (v.need === "roll") me.send({ t: "act", a: { t: "roll" } });
    else me.send({ t: "act", a: { t: "move", k: v.moves[0].k } });
  }
  await new Promise((r) => setTimeout(r, 60));
  a.latest(); b.latest(); // a move that went wrong shows up here as an error
  // Ben leaves mid-game: leave vote → Anna votes bot → standIn takes his seat (secret kept)
  const benSecret = rooms.get(joined.code).members[1].secret;
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  const voting = await a.next((m) => m.t === "room" && m.leaveVote && m.leaveVote.seat === 1);
  assert.strictEqual(voting.leaveVote.name, "Ben");
  assert.strictEqual(voting.members[1].bot, false);
  a.send({ t: "leaveVote", choice: "bot" });
  const taken = await a.next((m) => m.t === "room" && m.members[1].bot && !m.leaveVote);
  assert.strictEqual(taken.members[1].name, "Ben");
  assert.strictEqual(taken.view.players[1].bot, true);
  assert.strictEqual(rooms.get(joined.code).members[1].secret, benSecret, "secret preserved for reconnect");
  assert.strictEqual(rooms.get(joined.code).members[1].standIn, true);
  // Anna gives up: the computers finish without her
  a.send({ t: "act", a: { t: "giveup" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.players[0].out)).view;
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd", 60000)).view;
  assert.strictEqual(v.last.places.length, 4);
  assert.strictEqual(v.last.places[3], 0, "whoever gave up is last");

  // back to the waiting room; the spectator sits down on a free seat
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  a.send({ t: "unbot", i: 3 });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  c.send({ t: "sit" });
  assert.strictEqual((await c.next((m) => m.t === "joined")).pid, 3);
  d.send({ t: "join", code: joined.code, name: "anna" });
  assert.match((await d.next((m) => m.t === "error")).msg, /vergeben/);
  a.ws.close(); b.ws.close(); c.ws.close(); d.ws.close();
});

test("up to eight people or computers share a room and get the 80-field board", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;
  const a = client(port);
  await a.open;
  a.send({ t: "create", name: "Anna", goal: 1, rules: { teams: true } });
  await a.next((m) => m.t === "joined");
  for (let i = 0; i < 7; i++) a.send({ t: "bot" });
  const full = await a.next((m) => m.t === "room" && m.members.length === 8);
  assert.deepStrictEqual(full.members.slice(1).map((m) => m.name), Game.BOT_NAMES);
  a.send({ t: "bot" });
  assert.match((await a.next((m) => m.t === "error")).msg, /Mehr als 8/);
  a.send({ t: "start" });
  const v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.arms, 8);
  assert.strictEqual(v.track, 30);
  assert.deepStrictEqual(v.players.map((p) => p.seat), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.strictEqual(v.rules.teams, false, "teams need exactly four");
  a.ws.close();
});

test("the host can throw someone out of the waiting room: they may come back, unless they are banned", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;
  const a = client(port), b = client(port), c = client(port), d = client(port);
  await Promise.all([a.open, b.open, c.open, d.open]);
  a.send({ t: "create", name: "Hanna", goal: 1 });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code, name: "Kim" });
  await b.next((m) => m.t === "joined");
  c.send({ t: "join", code: joined.code, name: "Lena" });
  await c.next((m) => m.t === "joined");
  await a.next((m) => m.t === "room" && m.members.length === 3);

  b.send({ t: "kick", i: 2 }); // not the host: ignored
  a.send({ t: "kick", i: 0 }); // the host cannot kick themselves
  a.send({ t: "kick", i: 1 });
  assert.deepStrictEqual(await b.next((m) => m.t === "left"), { t: "left", reason: "kicked" });
  const after = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.deepStrictEqual(after.members.map((m) => m.name), ["Hanna", "Lena"]);
  assert.strictEqual((await c.next((m) => m.t === "room" && m.members.length === 2)).you, 1, "seats behind the kicked one move up");

  b.send({ t: "join", code: joined.code, name: "Kim" });
  await b.next((m) => m.t === "joined");
  await a.next((m) => m.t === "room" && m.members.length === 3);
  a.send({ t: "kick", i: 2, name: "Kim", ban: true });
  await b.next((m) => m.t === "left");
  d.send({ t: "join", code: joined.code, name: "kim" });
  assert.match((await d.next((m) => m.t === "error")).msg, /entfernt/);
  d.send({ t: "join", code: joined.code, name: "Otto" });
  await d.next((m) => m.t === "joined");
  rooms.get(joined.code).banned.kim = Date.now() - 1; // ban over
  b.send({ t: "join", code: joined.code, name: "Kim" });
  await b.next((m) => m.t === "joined");
  for (const x of [a, b, c, d]) x.ws.close();
});

test("static files are sent compressed with brotli when the browser can read it", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port, zlib = require("zlib");
  const get = (enc) => new Promise((resolve, reject) => require("http").get({ port, path: "/", headers: { "accept-encoding": enc } }, (res) => {
    const parts = []; res.on("data", (c) => parts.push(c)); res.on("end", () => resolve({ enc: res.headers["content-encoding"], body: Buffer.concat(parts) }));
  }).on("error", reject));
  const br = await get("gzip, br"), gz = await get("gzip"), plain = await get("identity");
  assert.strictEqual(br.enc, "br");
  assert.strictEqual(gz.enc, "gzip");
  assert.strictEqual(plain.enc, undefined);
  assert.ok(zlib.brotliDecompressSync(br.body).equals(plain.body));
  assert.ok(zlib.gunzipSync(gz.body).equals(plain.body));
  assert.ok(br.body.length < gz.body.length);
});
