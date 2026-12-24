"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DROP_GRACE_MS = "60";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "imposter-"));
const { server, wss, rooms, keepTables } = require("../server.js");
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
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("two people, two computers and a watcher: a whole round over WebSockets without a leak, and the way back", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.imposter, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Imposter/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "settings", rounds: 1, laps: 1, time: 0, mode: 1, imps: "constructor" });
  const set = await a.next((m) => m.t === "room" && m.rounds === 1);
  assert.deepStrictEqual([set.laps, set.time, set.mode, set.imps], [1, 0, 1, 1]);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  a.send({ t: "start" });
  assert.match((await a.next((m) => m.t === "error")).msg, /mindestens 3/);
  a.send({ t: "bot" }); a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 4);

  // whatever reaches Ben (the imposter) and the watcher before the round is over must not hold the word
  let word = null;
  const leaks = [];
  for (const [who, c] of [["Ben", b], ["Gast", w]]) c.ws.on("message", (d) => { const t = String(d), m = JSON.parse(t); if (word && m.view && m.view.phase !== "roundEnd" && t.includes(word)) leaks.push(who); });
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "word");
  const S = rooms.get(code).state;
  S.players.forEach((p, i) => { p.imp = i === 1; });
  S.starter = 0; S.word = Game.LIST.findIndex((x) => x.w === "Pinguin"); word = "Pinguin";
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");

  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "hint")).view;
  assert.strictEqual(v.card.word, "Pinguin");
  a.send({ t: "act", a: { t: "hint", text: "Pinguine" } });
  assert.match((await a.next((m) => m.t === "error")).msg, /verrät/);
  a.send({ t: "act", a: { t: "hint", text: "Frack" } });
  v = (await b.next((m) => m.t === "room" && m.view && m.view.cur === 1)).view;
  assert.deepStrictEqual(v.card, { word: "", imp: true, topic: "", mates: [] });
  b.send({ t: "act", a: { t: "said" } });
  await a.next((m) => m.t === "room" && m.view && m.view.phase === "talk"); // the computers gave their hints on their own
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  await a.next((m) => m.t === "room" && m.view && m.view.phase === "vote");
  a.send({ t: "act", a: { t: "vote", i: 1 } }); b.send({ t: "act", a: { t: "vote", i: 0 } });
  await b.next((m) => m.t === "room" && m.view && (m.view.phase === "reveal" || m.view.tied));
  // however the computers voted: finish the round on the engine
  let guard = 0;
  while (S.phase !== "roundEnd" && guard++ < 50) {
    if (S.phase === "vote") S.players.forEach((_, i) => Game.act(S, i, { t: "vote", i: S.tied && !S.tied.includes(1) ? S.tied.find((x) => x !== i) : i === 1 ? (S.tied ? S.tied.find((x) => x !== 1) : 0) : 1 }));
    else if (S.phase === "guess") Game.act(S, S.cur, { t: "guess", text: "weiß nicht" });
    else { S.until = 1; Game.tick(S); }
  }
  assert.strictEqual(S.phase, "roundEnd");
  assert.deepStrictEqual(leaks, []);
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  a.ws.close(); b.ws.close(); w.ws.close();
});

test("at the table: three phones, one falls asleep, nobody is voted out, nobody types", async () => {
  const port = server.address().port, [a, b, c] = [client(port), client(port), client(port)];
  await Promise.all([a.open, b.open, c.open]);
  a.send({ t: "create", name: "Anna" });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben" }); await b.next((m) => m.t === "joined");
  c.send({ t: "join", code, name: "Cem" }); const cem = await c.next((m) => m.t === "joined");
  // only the host changes the place, back and forth, and nonsense means online
  b.send({ t: "settings", place: 2 });
  a.send({ t: "settings", place: 2, laps: 1, rounds: 1, time: 0 });
  assert.strictEqual((await a.next((m) => m.t === "room" && m.laps === 1)).place, 2);
  a.send({ t: "settings", place: "constructor" });
  assert.strictEqual((await a.next((m) => m.t === "room" && m.place === 1)).place, 1);
  a.send({ t: "settings", place: 2 });
  await a.next((m) => m.t === "room" && m.place === 2);
  b.send({ t: "ready", on: true }); c.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members.length === 3 && m.members[1].ready && m.members[2].ready);
  a.send({ t: "start" });
  assert.strictEqual((await a.next((m) => m.t === "room" && m.view)).view.place, 2);
  const room = rooms.get(code), S = room.state;
  S.players.forEach((p, i) => { p.imp = i === 1; });
  S.starter = 0; S.word = Game.LIST.findIndex((x) => x.w === "Pinguin");
  const act = (who, x) => who.send({ t: "act", a: x }), phase = (who, ph, f = () => true) => who.next((m) => m.t === "room" && m.view && m.view.phase === ph && f(m.view));
  a.send({ t: "settings", place: 1 }); // too late, the game runs
  for (const x of [a, b, c]) act(x, { t: "ready" });
  await phase(a, "hint");
  assert.strictEqual(room.place, 2);

  // Cem's phone locks itself: no question to the others, and the seat is his when he is back
  a.flush(); c.ws.close();
  await a.next((m) => m.t === "room" && !m.members[2].online);
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!room.leaveVote && !room.members[2].bot);
  act(a, { t: "said" }); await phase(b, "hint", (v) => v.cur === 1);
  act(b, { t: "hint", text: "Eis" }); assert.match((await b.next((m) => m.t === "error")).msg, /laut/);
  act(b, { t: "said" }); await phase(b, "hint", (v) => v.cur === 2);
  act(b, { t: "skip" }); assert.match((await b.next((m) => m.t === "error")).msg, /Host/);
  act(a, { t: "skip" }); await phase(a, "talk");
  const d = client(port); await d.open;
  d.send({ t: "resume", code, secret: cem.secret });
  await phase(d, "talk");

  // a long talk does not close the room, a forgotten one does
  const now = Date.now(); room.touched = now - 4 * 60000; keepTables(now); assert.strictEqual(room.touched, now);
  keepTables(now + 29 * 60000 - 4 * 60000); const last = room.touched; keepTables(now + 40 * 60000); assert.strictEqual(room.touched, last);

  act(b, { t: "ready" }); act(a, { t: "skip" });
  await phase(b, "vote");
  act(a, { t: "vote", i: 1 }); act(b, { t: "vote", i: 0 }); act(d, { t: "vote", i: 1 });
  await phase(b, "reveal");
  S.until = 1; Game.tick(S);
  act(b, { t: "judge", ok: true }); await b.next((m) => m.t === "error");
  b.flush(); act(b, { t: "said" });
  assert.strictEqual((await phase(b, "check")).view.answer, "Pinguin");
  act(d, { t: "judge", ok: false });
  assert.strictEqual((await phase(a, "roundEnd")).view.last.side, "crew");
  for (const x of [a, b, d]) x.ws.close();
});
