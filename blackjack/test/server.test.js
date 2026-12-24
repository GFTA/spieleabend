"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "blackjack-"));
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

test("two people, a computer and a watcher: bets, the hidden card, the server's clock and the way back", async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info.blackjack, true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Blackjack/);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", rounds: 5, bank: 500, time: 60, avatar: Game.AVATARS[3] });
  const { code } = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code, name: "Ben", avatar: Game.AVATARS[5] });
  await b.next((m) => m.t === "joined");
  a.send({ t: "bot" });
  await a.next((m) => m.t === "room" && m.members.length === 3);
  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", bank: 1000, rounds: "constructor" });
  const set = await a.next((m) => m.t === "room" && m.bank === 1000);
  assert.strictEqual(set.rounds, 10);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  let v = (await a.next((m) => m.t === "room" && m.view)).view;
  assert.strictEqual(v.phase, "bet");
  w.send({ t: "join", code, name: "Gast", watch: true });
  await w.next((m) => m.t === "watching");

  const S = rooms.get(code).state;
  S.shoe.push(...[8, 9, 21, 7, 22, 9, 10, 23].reverse()); // Anna 9+10, Ben 10+J, the computer 9+J, the dealer 8+J (the computer bets on its own)
  a.send({ t: "act", a: { t: "bet", amt: 100 } });
  b.send({ t: "act", a: { t: "bet", amt: 50 } });
  v = (await b.next((m) => m.t === "room" && m.view && m.view.players[0].bet === 100)).view;
  assert.strictEqual(v.players[0].chips, 900);
  b.send({ t: "act", a: { t: "skip", pi: 0 } }); // only the host may skip
  assert.match((await b.next((m) => m.t === "error")).msg, /Host/);
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  v = (await w.next((m) => m.t === "room" && m.view && m.view.phase !== "bet")).view;
  assert.strictEqual(v.dealer.length, 2);
  assert.strictEqual(v.dealer[1], null); // hidden for everybody

  // everybody stands; the server's clock turns the card over, draws and pays
  let guard = 0;
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase !== "bet")).view;
  while (v.phase !== "pay" && guard++ < 60) {
    if (v.phase === "insure") for (const c of [a, b]) c.send({ t: "act", a: { t: "insure", on: false } });
    if (v.phase === "play" && v.cur < 2) [a, b][v.cur].send({ t: "act", a: { t: "stand" } });
    const seq = v.seq, ph = v.phase, n = v.dealer.length, open = v.open;
    v = (await a.next((m) => m.t === "room" && m.view && (m.view.seq !== seq || m.view.phase !== ph || m.view.dealer.length !== n || m.view.open !== open), 8000)).view;
  }
  assert.strictEqual(v.phase, "pay");
  assert.ok(v.dealer.every((c) => c != null));
  assert.strictEqual(v.players[0].chips, 900 + v.players[0].result.back);
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "bet")).view;
  assert.strictEqual(v.round, 2);

  // the last round: the result, then back to the waiting room
  S.round = S.rounds;
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "giveup" } });
  S.players[2].bot = false; a.send({ t: "act", a: { t: "skip", pi: 2 } });
  guard = 0;
  while (S.phase !== "roundEnd" && guard++ < 100) { S.until = S.until && 1; Game.tick(S); if (S.phase === "play") Game.act(S, S.cur, { t: "stand" }); }
  assert.strictEqual(S.phase, "roundEnd");
  a.send({ t: "lobby" }); b.send({ t: "lobby" });
  await a.next((m) => m.t === "room" && !m.view);
  a.ws.close(); b.ws.close(); w.ws.close();
});
