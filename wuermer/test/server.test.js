"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wuermer-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout " + String(pred).slice(0, 90) + JSON.stringify(inbox).slice(0, 200))), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  });
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

// plays the turn of whoever has the floor in pieces, the way a page does: presses go to the server, the others get them as they are
const Sim = require("../public/sim.js");
async function turn(me, other, v) {
  const n = v.n, W = Sim.attach(JSON.parse(JSON.stringify(v.W))), send = (r) => { me.send({ t: "i", n, f: steps, r }); steps += Sim.feed(W, r); }; let steps = 0; assert.strictEqual(v.stage, "turn");
  while (W.m === "drop") { let k = 0; const C = Sim.attach(JSON.parse(JSON.stringify(W))); while (C.m === "drop" && k < 50) { Sim.step(C); k++; } send([[k, 0, null]]); await new Promise((r) => setTimeout(r, 2)); }
  // the land is random: walk the way where the worm keeps its feet on the ground, in the air it could not shoot
  const way = [Sim.RIGHT, Sim.LEFT].find((d) => { const C = Sim.attach(JSON.parse(JSON.stringify(W))); Sim.feed(C, [[20, d, null], [5, 0, null]]); const w = Sim.active(C); return C.m === "go" && w && w.on === 1; }) || 0;
  send([[20, way, null], [5, 0, 3400]]); const got = await other.next((m) => m.t === "i" && m.n === n); assert.ok(Array.isArray(got.r)); send([[0, "f", 45], [150, 0, null], [30, 0, null]]); while (W.m === "back") send([[25, 0, null]]);
  const film = (await other.next((m) => m.t === "room" && m.view && m.view.n === n && m.view.stage === "film")).view; assert.ok(film.runs.length >= 4); assert.ok(film.left > 0);
  const next = (await other.next((m) => m.t === "room" && m.view && m.view.n === n + 1, 40000)).view; Sim.finish(W); if (next.phase === "play") Sim.begin(W); assert.strictEqual(JSON.stringify(Sim.snapshot(W)), JSON.stringify(next.W), "server and page have worked out the same"); return next;
}

test("rooms, ready-up, turns in pieces, a spectator, a computer opponent and the end over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r)); const port = server.address().port, info = await (await fetch(`http://127.0.0.1:${port}/info`)).json(); assert.strictEqual(info["wuermer"], true); assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Würmer/); assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404); for (const f of ["audio.js", "land.js", "sim.js", "sound/fx.json"]) assert.strictEqual((await fetch(`http://127.0.0.1:${port}/${f}`)).status, 200, f);
  const a = client(port), b = client(port); await a.open; await b.open; a.send({ t: "create", name: "Anna", land: "eis", each: 1, secs: 20, avatar: Game.AVATARS[3] }); const joined = await a.next((m) => m.t === "joined"); b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: Game.AVATARS[5] }); await b.next((m) => m.t === "joined"); const lobby = await a.next((m) => m.t === "room" && m.members.length === 2); assert.strictEqual(lobby.members[0].avatar, Game.AVATARS[3]); assert.strictEqual(lobby.land, "eis");
  a.send({ t: "settings", secs: 60, each: 2, land: "constructor" }); await a.next((m) => m.t === "room" && m.secs === 60 && m.each === 2 && m.land === "mix"); a.send({ t: "settings", each: 1, land: "wiese" }); b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members[1].ready); a.send({ t: "start" }); let v = (await a.next((m) => m.t === "room" && m.view)).view; await b.next((m) => m.t === "room" && m.view); assert.strictEqual(v.W.worms.length, 2);
  // what does not fit is refused, and only the sender hears of it
  const S0 = rooms.get(joined.code).state, me = [a, b][v.cur], other = [a, b][1 - v.cur]; S0.t0 -= 60000; other.send({ t: "i", n: v.n, f: 0, r: [[5, 0, null]] }); assert.strictEqual((await other.next((m) => m.t === "off")).n, v.n); me.send({ t: "i", n: v.n, f: 7, r: [[5, 0, null]] }); await me.next((m) => m.t === "off"); me.send({ t: "i", n: v.n, f: 0, r: "x" }); await me.next((m) => m.t === "off");
  // two turns, and somebody who comes to watch in between sees the same state
  v = await turn(me, other, v); if (v.phase === "play") { const w = client(port); await w.open; w.send({ t: "join", code: joined.code, name: "Cleo", watch: true }); const seen = (await w.next((m) => m.t === "room" && m.view)).view; assert.strictEqual(seen.me, -1); assert.strictEqual(JSON.stringify(seen.W), JSON.stringify(v.W)); w.ws.close(); }
  if (v.phase === "play") { [a, b][v.cur].send({ t: "act", a: { t: "giveup" } }); v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd", 6000)).view; } assert.strictEqual(v.last.over, true);
  // back to the waiting room, Ben leaves, a computer joins and plays on its own
  a.send({ t: "end" }); await a.next((m) => m.t === "room" && !m.view); b.send({ t: "leave" }); await b.next((m) => m.t === "left"); await a.next((m) => m.t === "room" && m.members.length === 1); a.send({ t: "bot" }); const withBot = await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot); assert.strictEqual(withBot.members[1].name, Game.BOT_NAMES[0]); a.send({ t: "settings", level: 1 }); a.send({ t: "start" }); v = (await a.next((m) => m.t === "room" && m.view)).view;
  if (v.cur === 0) { const s = rooms.get(joined.code).state; s.nextAt = Date.now() + 10; a.send({ t: "chat", text: "hallo" }); a.send({ t: "act", a: { t: "zz" } }); Game.act(s, 1, { t: "skip", pi: 0 }); s.nextAt = Date.now(); a.send({ t: "react", e: "👍" }); a.send({ t: "ready", on: true }); a.send({ t: "act", a: { t: "giveup" } }); } else { const f = (await a.next((m) => m.t === "room" && m.view && m.view.stage === "film" && m.view.cur === 1, 9000)).view; assert.ok(f.runs.length >= 2); assert.ok(f.left > 100); }
  assert.ok(rooms.get(joined.code)); a.ws.close(); b.ws.close();
});
