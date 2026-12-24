"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.RATE_PER_S = "5000";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "skyjo-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => { const why = new Error("timeout"); 
    const t = setTimeout(() => rej(why), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  });
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

// the human in seat `me` plays: turn hidden cards, then swap every drawn card into a hidden slot
async function play(c, v, me) {
  let guard = 0;
  while (v.phase === "play" && guard++ < 600) {
    if (v.cur !== me) { v = (await c.next((m) => m.t === "room" && m.view && (m.view.cur === me || m.view.phase !== "play"))).view; continue; }
    const mine = v.players[me], hid = mine.st.indexOf("d");
    const a = v.step === "setup" || v.step === "flip" ? { t: "flip", i: hid } : v.step === "pick" ? { t: "draw" } : { t: "swap", i: hid >= 0 ? hid : 0 };
    const key = JSON.stringify([v.turn, v.step, v.cur, mine.st]);
    c.flush();
    c.send({ t: "act", a });
    const got = await c.next((m) => m.t === "error" || (m.t === "room" && m.view && JSON.stringify([m.view.turn, m.view.step, m.view.cur, m.view.players[me].st]) !== key));
    assert.ok(got.view, "action refused: " + JSON.stringify(a) + " " + got.msg);
    v = got.view;
  }
  return v;
}

test("rooms, ready-up, a full game against the computer, a spectator over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info["skyjo"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Skyjo/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port);
  await a.open; await b.open;
  a.send({ t: "create", name: "Anna", target: 50, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, "\ue109");
  assert.strictEqual(lobby.target, 50);

  a.send({ t: "settings", target: 150, level: "constructor" });
  const set = await a.next((m) => m.t === "room" && m.target === 150);
  assert.strictEqual(set.level, 2);
  a.send({ t: "settings", level: 0 }); // "Zufällig" is a real level, not "nothing chosen"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", target: 50, level: 2 });
  await a.next((m) => m.t === "room" && m.target === 50 && m.level === 2);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  const vb = (await b.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.target, 50);
  assert.strictEqual(v.step, "setup");

  // Ben may not play while it is Anna's turn; a hidden card is never sent to the other seat
  const seat = [a, b];
  const other = seat[1 - v.cur];
  other.send({ t: "act", a: { t: "flip", i: 0 } });
  assert.match((await other.next((m) => m.t === "error")).msg, /dran/);
  assert.ok(vb.players.every((p) => p.cards.every((c, i) => (c === null) === (p.st[i] !== "u"))));

  // both play to the end of the round
  a.flush(); b.flush();
  const both = Promise.all([play(a, v, 0), play(b, vb, 1)]);
  const [va] = await both;
  assert.strictEqual(va.phase, "roundEnd");
  assert.ok(va.players.every((p) => !p.st.includes("d")));
  assert.ok(va.last.scores.length === 2);

  b.send({ t: "act", a: { t: "draw" } }); // nobody is on turn now
  assert.match((await b.next((m) => m.t === "error")).msg, /niemand/);

  // back to the waiting room, Ben leaves, the computer joins and plays on its own
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  if (!va.last.over) await b.next((m) => m.t === "early"); // everybody is told to count what was played
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  await a.next((m) => m.t === "room" && m.members.length === 1);
  a.send({ t: "bot" });
  const withBot = await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot);
  assert.strictEqual(withBot.members[1].name, Game.BOT_NAMES[0]);
  a.send({ t: "settings", level: 1 });
  a.send({ t: "start" });
  v = (await a.next((m) => m.t === "room" && m.view)).view;
  v = await play(a, v, 0);
  assert.strictEqual(v.phase, "roundEnd");
  assert.ok(rooms.get(joined.code));
  a.ws.close(); b.ws.close();
});
