"use strict";
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "scribble-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js");
test.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  let waiter = null;
  ws.on("message", (d) => { inbox.push(JSON.parse(d)); if (waiter) waiter(); });
  const next = (pred, ms = 3000) => { const where = new Error("timeout"); return new Promise((res, rej) => {
    const t = setTimeout(() => rej(where), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); }
    };
    waiter = check; check();
  }); };
  const flush = () => { inbox.length = 0; };
  return { ws, next, flush, inbox: () => inbox, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}

test("rooms, a full game with choosing, drawing, guessing and hints, a spectator and a computer opponent over WebSockets", async () => {
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const port = server.address().port;

  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.strictEqual(info["scribble"], true);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Scribble/);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);

  const a = client(port), b = client(port), w = client(port);
  await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", rounds: 1, time: 45, words: 4, hints: 3, avatar: "\ue109" });
  const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben", avatar: "\ue10a" });
  await b.next((m) => m.t === "joined");
  const lobby = await a.next((m) => m.t === "room" && m.members.length === 2);
  assert.strictEqual(lobby.members[0].avatar, "\ue109");
  assert.deepStrictEqual([lobby.rounds, lobby.time, lobby.words, lobby.hints], [1, 45, 4, 3]);

  a.send({ t: "settings", level: 0 }); // "Zufällig"
  await a.next((m) => m.t === "room" && m.level === 0);
  a.send({ t: "settings", rounds: 2, time: 120, words: 2, hints: 0 });
  await a.next((m) => m.t === "room" && m.rounds === 2 && m.time === 120 && m.words === 2 && m.hints === 0);
  a.send({ t: "settings", rounds: 99, time: 7, words: "x", hints: -1 }); // out of range: back to the defaults
  await a.next((m) => m.t === "room" && m.rounds === 3 && m.time === 80 && m.words === 3 && m.hints === 2);
  b.send({ t: "settings", rounds: 1 }); // only the host
  a.send({ t: "settings", rounds: 1, time: 60, words: 3, hints: 2 });
  await a.next((m) => m.t === "room" && m.rounds === 1 && m.time === 60);
  b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members[1].ready);
  a.send({ t: "start" });
  const va = (await a.next((m) => m.t === "room" && m.view)).view, vb = (await b.next((m) => m.t === "room" && m.view)).view;
  let v = va;
  const room = rooms.get(joined.code), S = room.state;
  assert.strictEqual(v.phase, "choose");

  const seat = [a, b], actor = seat[v.cur], guesser = seat[1 - v.cur], gi = 1 - v.cur;
  const actorView = v.cur === 0 ? va : vb, guesserView = v.cur === 0 ? vb : va;
  assert.strictEqual(actorView.cands.length, 3);
  assert.strictEqual(guesserView.cands, null);
  assert.ok(!JSON.stringify(guesserView).includes(JSON.stringify(S.cands[0].text)));

  w.send({ t: "join", code: joined.code, name: "Gast", watch: true });
  await w.next((m) => m.t === "joined" || m.t === "watching");

  guesser.send({ t: "act", a: { t: "guess", text: "Haus" } }); // too early
  assert.match((await guesser.next((m) => m.t === "error")).msg, /nicht geraten/);
  guesser.send({ t: "act", a: { t: "pick", i: 0 } }); // not your turn
  assert.match((await guesser.next((m) => m.t === "error")).msg, /ist dran/);
  actor.send({ t: "act", a: { t: "pick", i: 1 } });
  v = (await guesser.next((m) => m.t === "room" && m.view && m.view.phase === "play")).view;
  assert.ok(v.pattern.includes("_"));
  assert.strictEqual(v.count, Game.letterCount(S.word.text));
  assert.strictEqual(v.word, null);

  // strokes are relayed to everybody else, not echoed, and not by a guesser
  guesser.flush(); w.flush(); actor.flush();
  guesser.send({ t: "draw", ops: [["x"]] });
  assert.ok((await guesser.next((m) => m.t === "error")).msg);
  actor.send({ t: "draw", ops: [["b", 1, 1, 100, 100], ["m", 200, 200, 300, 250], ["f", 2, 10, 10]] });
  const got = await guesser.next((m) => m.t === "draw");
  assert.deepStrictEqual(got, { t: "draw", from: 0, n: 1, ops: [["b", 1, 1, 100, 100], ["m", 200, 200, 300, 250], ["f", 2, 10, 10]] });
  assert.strictEqual((await w.next((m) => m.t === "draw")).n, 1);
  actor.send({ t: "draw", ops: [["b", 0, 0, "nope", 5]] });
  assert.ok((await actor.next((m) => m.t === "error")).msg);
  assert.ok(!actor.inbox().some((m) => m.t === "draw"), "the one drawing gets no echo");
  assert.strictEqual(S.dn, 1);
  w.send({ t: "drawsync" });
  const full = await w.next((m) => m.t === "draw" && m.full);
  assert.strictEqual(full.strokes.length, 2);
  assert.deepStrictEqual(full.strokes[0], { c: 1, w: 1, p: [100, 100, 200, 200, 300, 250] });
  assert.strictEqual(full.strokes[1].f, 1);

  // a wrong guess is public, a close one only for the guesser
  guesser.flush(); actor.flush();
  guesser.send({ t: "act", a: { t: "guess", text: "Quatsch" } });
  const pub = await actor.next((m) => m.t === "room" && m.view && m.view.feed.length === 1);
  assert.strictEqual(pub.view.feed[0].text, "Quatsch");
  // the right one scores and ends the turn
  guesser.send({ t: "act", a: { t: "guess", text: S.word.text } });
  v = (await actor.next((m) => m.t === "room" && m.view && m.view.phase === "reveal")).view;
  assert.strictEqual(v.lastTurn.word, S.word.text);
  assert.ok(v.players[gi].score >= 100);
  assert.ok(v.players[v.cur].score >= 100);
  assert.strictEqual((await w.next((m) => m.t === "room" && m.view && m.view.phase === "reveal")).view.lastTurn.reason, "all");

  // the engine's own clock moves on (made due by hand; the next action resolves it)
  const second = gi;
  S.until = Date.now() - 1;
  seat[second].send({ t: "act", a: { t: "giveup" } }); // resolves the reveal; it is now this player's turn to choose, giving up skips
  v = (await seat[second].next((m) => m.t === "room" && m.view && (m.view.phase === "roundEnd" || m.view.phase === "reveal" || m.view.phase === "choose"))).view;
  assert.ok(v);
  while (v.phase !== "roundEnd") {
    S.until = Date.now() - 1;
    seat[0].send({ t: "act", a: { t: "next" } }); // only resolves what ran out
    v = (await seat[0].next((m) => m.t === "room" && m.view)).view;
  }
  assert.strictEqual(v.last.over, true);
  b.send({ t: "act", a: { t: "pick", i: 0 } }); // nobody is on any more
  assert.match((await b.next((m) => m.t === "error")).msg, /spielt niemand/);

  // back to the waiting room, Ben leaves, the computer joins and guesses on its own
  a.send({ t: "end" });
  await a.next((m) => m.t === "room" && !m.view);
  b.send({ t: "leave" });
  await b.next((m) => m.t === "left");
  await a.next((m) => m.t === "room" && m.members.length === 1);
  a.send({ t: "bot" });
  const withBot = await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].bot);
  assert.strictEqual(withBot.members[1].name, Game.BOT_NAMES[0]);
  a.send({ t: "settings", level: 3, rounds: 1, words: 1, hints: 1 });
  await a.next((m) => m.t === "room" && m.level === 3 && m.words === 1);
  const real = Math.random;
  Math.random = () => 0.01; // the computer will make a wrong guess, then the right one
  a.send({ t: "start" });
  v = (await a.next((m) => m.t === "room" && m.view)).view;
  Math.random = real;
  assert.strictEqual(v.phase, "play"); // one word: no choosing
  assert.strictEqual(v.cur, 0);
  v = (await a.next((m) => m.t === "room" && m.view && m.view.phase === "reveal", 5000)).view;
  assert.strictEqual(v.lastTurn.reason, "all");
  assert.strictEqual(v.lastTurn.solvers.length, 1);
  assert.ok(v.feed.every((f) => f.pi === 1));
  assert.ok(rooms.get(joined.code));
  a.ws.close(); b.ws.close(); w.ws.close();
});

test("strokes that were on their way when the turn ended are dropped without an error, a close guess is private", async () => {
  const port = server.address().port, a = client(port), b = client(port), c = client(port), all = [a, b, c];
  await Promise.all(all.map((x) => x.open));
  a.send({ t: "create", name: "Anna", words: 1, time: 60, rounds: 1 });
  const { code } = await a.next((m) => m.t === "joined");
  for (const [x, name] of [[b, "Ben"], [c, "Cleo"]]) { x.send({ t: "join", code, name }); await x.next((m) => m.t === "joined"); x.send({ t: "ready", on: true }); }
  await a.next((m) => m.t === "room" && m.members.length === 3 && m.members[1].ready && m.members[2].ready);
  a.send({ t: "start" });
  const first = await Promise.all(all.map((x) => x.next((m) => m.t === "room" && m.view))), cur = first[0].view.cur; // one word: the drawing starts at once
  const actor = all[cur], word = first[cur].view.word, [g1, g2] = all.filter((x) => x !== actor);
  g1.send({ t: "act", a: { t: "guess", text: "Qqqqq" } }); // wrong for sure: the event says whether it was close
  const [near, seen] = await Promise.all([g1, g2].map((x) => x.next((m) => m.t === "room" && m.events.some((e) => e.t === "guess"))));
  assert.ok("close" in near.events[0]);
  assert.ok(!("close" in seen.events[0]));
  g1.send({ t: "act", a: { t: "guess", text: word } }); g2.send({ t: "act", a: { t: "guess", text: word } });
  await actor.next((m) => m.t === "room" && m.view && m.view.phase === "reveal");
  actor.send({ t: "draw", ops: [["b", 0, 0, 5, 5]] });
  actor.send({ t: "ping" });
  await actor.next((m) => { assert.notStrictEqual(m.t, "error"); return m.t === "pong"; });
  g1.send({ t: "draw", ops: [["b", 0, 0, 5, 5]] });
  assert.ok(await g1.next((m) => m.t === "error"), "somebody else is still refused");
  for (const x of all) x.ws.close();
});
