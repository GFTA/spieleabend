"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wizard-"));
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
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("two people, a computer and a watcher: a round over WebSockets, hands stay private, and the way back", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.wizard, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Wizard/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", rounds: 5, avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", rule: 1, rounds: 5, level: 3, time: "constructor" });
  const set = await a.next((m) => m.t === "room" && m.rule === 1);
  assert.deepStrictEqual([set.rounds, set.level, set.time], [5, 3, 0]);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready);
  a.send({ t: "start" });
  assert.match((await a.next((m) => m.t === "error")).msg, /mindestens 3/);
  a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  a.send({ t: "start" });
  await a.next((m) => m.t === "room" && m.view);
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");
  const S = rooms.get(code).state;

  // both people play through the server until the points of round 1 are shown
  const sent = new Set();
  const step = (c, pi) => c.ws.on("message", (d) => {
    const m = JSON.parse(d), v = m.view;
    if (m.t !== "room" || !v) return;
    if (v.me >= 0) assert.ok(v.hand.length <= v.round);
    assert.ok(v.players.every((p) => p.hand === undefined));
    if (v.cur !== pi || sent.has(v.turn) || v.round > 1) return;
    sent.add(v.turn);
    if (v.phase === "trump") c.send({ t: "act", a: { t: "trump", suit: 2 } });
    else if (v.phase === "bid") c.send({ t: "act", a: { t: "bid", n: v.no === 0 ? 1 : 0 } });
    else c.send({ t: "act", a: { t: "play", id: v.legal[0] } });
  });
  step(a, 0); step(b, 1); step(w, -1);
  a.send({ t: "settings" }); // any message: the listeners above get the current view with the next broadcast
  if (S.cur === 0 || S.cur === 1) { const c = [a, b][S.cur]; sent.add(S.turn); c.send({ t: "act", a: S.phase === "trump" ? { t: "trump", suit: 2 } : { t: "bid", n: 0 } }); }
  let v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "score", 12000)).view;
  assert.ok(v.players.every((p) => p.hist.length === 1));
  assert.strictEqual(v.players.reduce((n, p) => n + p.hist[0][1], 0), 1);
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.round === 2)).view;
  assert.strictEqual(v.hand.length, 2);

  // the end, then back to the waiting room
  let guard = 0;
  while (S.phase !== "roundEnd" && guard++ < 400) { if (S.phase === "score") S.players.forEach((_, i) => Game.act(S, i, { t: "ready" })); else { S.until = S.until && 1; Game.tick(S); if (S.cur >= 0) Game.act(S, S.cur, { t: "skip" }); else if (S.phase === "trick") { S.until = 1; Game.tick(S); } } }
  assert.strictEqual(S.phase, "roundEnd");
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  a.ws.close(); b.ws.close(); w.ws.close();
});
