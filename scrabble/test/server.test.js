"use strict";
const test = require("node:test");
const crypto = require("crypto");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.PARTY_SECRET = "test-geheim";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "scrabble-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
// a small word list, so the test does not depend on public/words.txt (which is not in the repository)
const WORDS = ["AB", "AM", "AN", "AS", "DA", "EI", "ER", "ES", "HAUS", "HUT", "HAT", "HE", "IM", "IN", "IST", "NA", "NEU", "OB", "SAU", "SEE", "TAU", "TEE", "UM", "UND", "AUS", "AU", "EL", "LE", "TE", "ET", "RE", "EN", "NE", "SE", "DE", "ED", "AR", "RA", "AL", "LA", "AT", "TA", "UT", "UR"].sort();
Game.setWords(WORDS);
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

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
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rooms, ready-up, a game with real moves, hidden racks, a spectator and a computer opponent over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info["scrabble"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Scrabble/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", goal: 1, check: 1, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, "\ue109");
  assert.strictEqual(lobby.check, 1);

  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", check: 0 });
  await a.next((m) => m.t === "room" && m.check === 0);
  a.send({ t: "settings", check: 1 });
  a.send({ t: "settings", check: "constructor" }); // never trusted: falls back to the default
  await a.next((m) => m.t === "room" && m.check === 2);
  a.send({ t: "settings", check: 1 });
  await a.next((m) => m.t === "room" && m.check === 1);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  const vb = (await b.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.rack.length, 7); assert.strictEqual(vb.rack.length, 7);
  assert.ok(!JSON.stringify(v).includes(vb.rack.join("")) || v.rack.join("") === vb.rack.join(""), "nobody sees the other rack");
  w.send({ t: "partyjoin", code: joined.code, token: ticket(joined.code, "Zora") });
  const spec = (await w.next((m) => m.t === "room" && m.view)).view;
  assert.deepStrictEqual(spec.rack, [], "a spectator sees no rack"); assert.strictEqual(spec.me, -1);

  // each turn: the first legal move the engine finds for that rack, else pass
  const seat = [a, b];
  let guard = 0, moves = 0;
  while (v.phase === "play" && guard++ < 14) {
    const me = seat[v.cur], turn = v.turn, room = rooms.get(joined.code);
    const found = Game.generate(room.state, room.state.players[v.cur].rack);
    await new Promise((r) => setTimeout(r, 10)); a.flush(); b.flush();
    if (found.length) { me.send({ t: "act", a: { t: "play", tiles: found[0] } }); moves++; } else me.send({ t: "act", a: { t: "pass" } });
    const got = await me.next((m) => m.t === "error" || (m.t === "room" && m.view && (m.view.turn !== turn || m.view.phase === "roundEnd")));
    assert.ok(got.view, got.msg);
    v = got.view;
  }
  assert.ok(moves > 0, "somebody played a word");
  assert.ok(v.tiles.length >= 2);
  assert.ok(v.players.some((p) => p.score !== 0)); // the end of a round subtracts the rest tiles, so it may be negative

  // hostile: a move for the other player, tiles that are not mine, a bad word
  const room = rooms.get(joined.code);
  if (v.phase === "play") {
    const other = seat[1 - v.cur], mine = seat[v.cur];
    other.send({ t: "act", a: { t: "play", tiles: [{ x: 0, y: 0, l: "A" }] } });
    assert.match((await other.next((m) => m.t === "error")).msg, /dran/);
    mine.send({ t: "act", a: { t: "play", tiles: "constructor" } });
    assert.ok((await mine.next((m) => m.t === "error")).msg);
    mine.send({ t: "act", a: { t: "giveup", x: 1 } });
    await mine.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd");
  }
  assert.strictEqual(rooms.get(joined.code).state.phase, "roundEnd");

  w.send({ t: "leave" }); // a party ticket gives the spectator a seat as soon as the table is back in the lobby
  await w.next((m) => m.t === "left");
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  await a.next((m) => m.t === "room" && m.members.length === 1);
  a.send({ t: "bot" });
  const withBot = await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot);
  assert.strictEqual(withBot.members[1].name, Game.BOT_NAMES[0]);
  a.send({ t: "settings", level: 1 });
  a.send({ t: "start" });
  v = (await a.next((m) => m.t === "room" && m.view)).view;
  // whoever starts: the computer answers on its own (BOT_MS is short in tests)
  guard = 0;
  while (v.phase === "play" && guard++ < 8) {
    if (v.cur === 1) { v = (await a.next((m) => m.t === "room" && m.view && (m.view.cur === 0 || m.view.phase !== "play"))).view; continue; }
    const turn = v.turn;
    a.send({ t: "act", a: { t: "pass" } });
    v = (await a.next((m) => m.t === "room" && m.view && (m.view.turn !== turn || m.view.phase !== "play"))).view;
  }
  assert.ok(v.log.length >= 2, "the computer took its turns: " + v.log.join(" | "));
  assert.ok(rooms.get(joined.code));
  a.ws.close(); b.ws.close(); w.ws.close();
});
