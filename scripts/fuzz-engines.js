#!/usr/bin/env node
// Hostile-input check for every game engine, through the real server of each game:
//   node scripts/fuzz-engines.js [game ...]        (needs the games' node_modules, or NODE_PATH=<a game>/node_modules)
// For each game a room is made and a game is started with computers; then thousands of broken actions (wrong types, prototype keys, huge
// numbers, unknown actions, wrong players) are thrown at Game.act, mixed with real computer moves so the engine is in every phase.
// Rules that must always hold:
//   - Game.act, Game.view and Game.tick never throw
//   - a rejected action ({ok:false}) leaves everything that was in the state unchanged (adding a missing field is fine)
//   - the state stays JSON-serialisable (rooms are saved to disk) and the views of every seat can still be built
// Then garbage messages are sent over the WebSocket: the server must survive and still answer.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const root = path.resolve(__dirname, "..");
const games = JSON.parse(fs.readFileSync(path.join(root, "start", "games.json"), "utf8")).map((g) => g.id);
const only = process.argv.slice(2);
const ITER = +process.env.FUZZ_ITER || 1500;
process.env.PORT = "0"; process.env.BOT_MS = "3600000"; process.env.RATE_PER_S = "100000"; process.env.NO_SIGNAL_HANDLERS = "1";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "fuzz-"));
let seed = +process.env.SEED || 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const NASTY = [undefined, null, NaN, -1, 0, 1, 2, 7, 1e9, -1e9, 0.5, Infinity, "", "x", "constructor", "__proto__", "toString", "0", "1", true, false, [], [0], [[]], {}, { t: "x" }, "A".repeat(5000), [1, 2, 3], { length: 1e9 }, new Array(50).fill(1), { __proto__: null }, { constructor: 1 }, "\u0000", -0, 2 ** 53, [null], [undefined], { a: { b: { c: {} } } }];
// every key that looks like an action field in an engine, so the garbage hits the code that reads them
function vocabulary(src) {
  const types = new Set(["next", "timeout", "giveup", "uno", "roll", "x", "constructor", "__proto__", "start", "pass"]), keys = new Set(["i", "id", "idx", "index", "n", "x", "y", "to", "from", "card", "cards", "color", "path", "pi", "target", "amount", "word", "letter", "ch", "cell", "val", "value", "pos"]);
  for (const m of src.matchAll(/\bt === "(\w+)"/g)) types.add(m[1]);
  for (const m of src.matchAll(/case "(\w+)"/g)) types.add(m[1]);
  for (const m of src.matchAll(/\ba\.(\w+)/g)) keys.add(m[1]);
  for (const m of src.matchAll(/\bact\.(\w+)/g)) keys.add(m[1]);
  return { types: [...types].filter((t) => t.length < 24), keys: [...keys] };
}
// a rejected action must not have changed anything that existed (lazy initialisation of a missing field is allowed)
function changed(a, b, p = "") {
  if (a === b) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    if (Array.isArray(a) !== Array.isArray(b)) return p || "(root)";
    if (Array.isArray(a)) { if (a.length !== b.length) return p + ".length"; for (let i = 0; i < a.length; i++) { const d = changed(a[i], b[i], p + "[" + i + "]"); if (d) return d; } return null; }
    for (const k of Object.keys(a)) { if (!(k in b)) return p + "." + k + " (removed)"; const d = changed(a[k], b[k], p + "." + k); if (d) return d; }
    return null;
  }
  if (typeof a === "number" && typeof b === "number" && isNaN(a) && isNaN(b)) return null;
  return p || "(root)";
}
// not part of the game, so a rejected action may change it: werwolf counts in `bc` how many steps of its plan a computer has tried. It must
// count refused ones too, or the computer would try the same step for ever; and only the server itself ever acts for a computer.
const BOOKKEEPING = { werwolf: ["bc"] };
const clone = (x) => JSON.parse(JSON.stringify(x));
// the servers catch errors of their timers (a computer move, a deadline) and only log them: for the fuzz they are failures
let phase = "setup", serverErrors = [];
const realError = console.error.bind(console);
console.error = (...a) => { const t = a.map((x) => (x && x.stack) || String(x)).join(" "); if (/fehlgeschlagen/.test(t)) serverErrors.push(`[${phase}] ` + t.split("\n").slice(0, 2).join(" | ").slice(0, 260)); else realError(...a); };

async function fuzzGame(id) {
  const dir = path.join(root, id), Game = require(path.join(dir, "public", "game.js"));
  const src = fs.readFileSync(path.join(dir, "public", "game.js"), "utf8"), vocab = vocabulary(src);
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "fuzz-" + id + "-")); // every game has its own saved rooms, as in production
  const { server, wss, rooms } = require(path.join(dir, "server.js"));
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, WebSocket = require(require.resolve("ws", { paths: [dir, root, path.join(root, "maedn")] }));
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [];
  ws.on("message", (d) => inbox.push(JSON.parse(d)));
  await new Promise((r) => ws.on("open", r));
  const send = (m) => ws.send(JSON.stringify(m));
  const wait = async (pred, ms = 3000) => { const t = Date.now(); for (;;) { const m = inbox.find(pred); if (m) return m; if (Date.now() - t > ms) throw new Error("timeout waiting for the server"); await new Promise((r) => setTimeout(r, 15)); } };
  send({ t: "create", name: "Fuzz" });
  const room0 = await wait((m) => m.t === "room");
  const code = room0.code;
  let started = false;
  const min = Game.MIN_PLAYERS || 0; // Codenames, Werwolf and others need more than two
  for (const bots of min > 2 ? [min - 1, min, min + 1] : [2, 1, 3]) {
    for (let k = 0; k < bots; k++) send({ t: "bot" });
    await new Promise((r) => setTimeout(r, 120));
    send({ t: "start" });
    await new Promise((r) => setTimeout(r, 200));
    if (rooms.get(code) && rooms.get(code).state) { started = true; break; }
    for (let i = rooms.get(code).members.length - 1; i > 0; i--) send({ t: "unbot", i }); // try another size
  }
  if (!started) throw new Error("could not start a game over the socket");
  const room = rooms.get(code), problems = [];
  const S = room.state, n = S.players.length;
  const note = (what, a, pi) => { if (problems.length < 5) problems.push(`${what}: pi=${String(pi)} a=${JSON.stringify(a, (k, v) => (v === undefined ? "__undef" : typeof v === "number" && !isFinite(v) ? String(v) : v)).slice(0, 160)}`); };
  const views = () => { for (let p = -1; p < n; p++) JSON.stringify(Game.view(room.state, p)); };
  let rejected = 0, accepted = 0; serverErrors = []; phase = "start";
  phase = "engine-loop";
  for (let i = 0; i < ITER && problems.length < 5; i++) {
    const st = room.state;
    if (rnd() < 0.3) { // a real computer move (or the next round) so the engine moves through its phases
      try {
        if (st.phase === "roundEnd") { if (rnd() < 0.5) Game.act(st, 0, { t: "next" }); }
        else if (Game.botMove && st.players[st.cur]) { const a = Game.botMove(st, st.cur); if (a) { const r = Game.act(st, st.cur, a); if (r.ok) accepted++; } }
        if (Game.tick && rnd() < 0.1) Game.tick(st);
      } catch (e) { note("a real move threw " + e.message, null, st.cur); }
      continue;
    }
    const a = rnd() < 0.15 ? pick(NASTY) : (() => { const o = { t: rnd() < 0.8 ? pick(vocab.types) : pick(NASTY) }; for (let k = rnd() * 4; k > 0; k--) o[pick(vocab.keys)] = pick(NASTY); if (rnd() < 0.1) o.__proto__ = pick(NASTY); return o; })();
    const pi = rnd() < 0.6 ? Math.floor(rnd() * n) : pick([-1, n, n + 3, NaN, "0", 1e9, null, undefined, 0.5, [0]]);
    const before = clone(st);
    let res;
    try { res = Game.act(st, pi, a); } catch (e) { note("act threw " + e.message.split("\n")[0], a, pi); continue; }
    if (!res || typeof res !== "object") { note("act returned " + String(res), a, pi); continue; }
    if (res.ok) {
      accepted++;
      // an accepted action with broken values must not leave a state the rest of the game cannot work with
      try { views(); } catch (e) { note("accepted action left a state whose view throws: " + e.message.split("\n")[0], a, pi); continue; }
      try { if (Game.botMove && room.state.phase !== "roundEnd" && room.state.players[room.state.cur]) Game.botMove(clone(room.state), room.state.cur); } catch (e) { note("accepted action left a state the computer cannot play on: " + e.message.split("\n")[0], a, pi); continue; }
    } else {
      rejected++;
      const after = clone(st);
      for (const k of BOOKKEEPING[id] || []) delete before[k], delete after[k];
      const d = changed(before, after);
      if (d) note("a rejected action changed the state at " + d, a, pi);
    }
    try { JSON.stringify(st); if (i % 25 === 0) views(); } catch (e) { note("state or view broke: " + e.message.split("\n")[0], a, pi); }
  }
  phase = "socket-garbage";
  // garbage over the socket: the server must live on and answer
  const types = ["create", "join", "resume", "sit", "ready", "lobby", "start", "act", "chat", "react", "settings", "bot", "unbot", "kick", "leave", "end", "close", "nudge", "rules", "goal", "botLevel", "x", "__proto__", "constructor"];
  // the room's own invariant: while a game exists, member i IS seat i (names line up, nobody was removed from the seats)
  const aligned = (rm) => !rm.state || rm.state.players.every((p, i) => rm.members[i] && (p.name === undefined || rm.members[i].name === p.name));
  for (let i = 0; i < 400; i++) {
    const m = { t: pick(types) }; for (let k = rnd() * 4; k > 0; k--) m[pick(["code", "name", "secret", "a", "i", "text", "on", "level", "watch", "avatar", "index", "to", "msg", "line", "rules", "goal"])] = pick(NASTY);
    try { ws.send(JSON.stringify(m)); } catch (e) { /* closed */ }
    await new Promise((r) => setTimeout(r, 2));
    const rm = rooms.get(code);
    if (rm && !aligned(rm)) { problems.push("seats and members out of line after the message " + JSON.stringify(m, (k, v) => (v === undefined ? "__undef" : v)).slice(0, 200)); break; }
  }
  ws.send("not json"); ws.send("[1,2]"); ws.send("null"); ws.send('{"t":5}');
  await new Promise((r) => setTimeout(r, 200));
  // what the garbage messages did to the room must still be playable
  try { const rs = rooms.get(code); if (rs && rs.state) { for (let p = -1; p < rs.state.players.length; p++) JSON.stringify(Game.view(rs.state, p)); if (Game.botMove && rs.state.phase !== "roundEnd" && rs.state.players[rs.state.cur]) Game.botMove(clone(rs.state), rs.state.cur); } } catch (e) { problems.push("after the garbage messages the state is broken: " + e.message.split("\n")[0]); }
  phase = "end"; for (const e of serverErrors.slice(0, 3)) problems.push("server timer error " + e);
  const probe = new WebSocket(`ws://127.0.0.1:${port}/ws`); const pong = await new Promise((r) => { probe.on("open", () => probe.send('{"t":"ping"}')); probe.on("message", (d) => { if (JSON.parse(d).t === "pong") r(true); }); setTimeout(() => r(false), 3000); });
  if (!pong) problems.push("the server stopped answering after garbage messages");
  probe.close(); ws.close();
  for (const w of wss.clients) w.terminate();
  server.close();
  return { id, n, accepted, rejected, problems };
}

(async () => {
  let bad = 0;
  for (const id of only.length ? only : games) {
    try {
      const r = await fuzzGame(id);
      console.log(`${r.problems.length ? "FAIL" : "ok  "} ${id.padEnd(16)} ${r.n} players, ${r.accepted} accepted, ${r.rejected} rejected${r.problems.length ? "\n      " + r.problems.join("\n      ") : ""}`);
      if (r.problems.length) bad++;
    } catch (e) { bad++; console.log(`FAIL ${id.padEnd(16)} ${e.message}`); }
  }
  process.exit(bad ? 1 : 0);
})();
