#!/usr/bin/env node
// Soak test of the game rules: computer players play whole games on the real server of each game, on a clock that runs 100 times faster
// (timers, deadlines and Date.now all together), with a seeded Math.random so a failure can be repeated.
//   node scripts/sim-games.js [game ...]      RUNS=3 (games per game), SPEED=100, SEED=1, PLAYERS=3, LIMIT=60 (real seconds per game)
// A game fails when it: gets stuck (nothing changes although it is not over), ends without a valid winner, throws in a timer
// (a computer move or deadline), or never ends. Prints the length of the games, so a rule that makes games absurdly long shows up too.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const root = path.resolve(__dirname, "..");
const SPEED = +process.env.SPEED || 100, RUNS = +process.env.RUNS || 3, LIMIT = (+process.env.LIMIT || 60) * 1000, PLAYERS = +process.env.PLAYERS || 3;
// a seeded Math.random
let seed = +process.env.SEED || 1;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// a fast clock: timers wait SPEED times less, Date.now runs SPEED times faster
const realNow = Date.now.bind(Date), t0 = realNow();
Date.now = () => t0 + (realNow() - t0) * SPEED;
const realSetTimeout = global.setTimeout;
global.setTimeout = (fn, ms, ...a) => realSetTimeout(fn, ms > 5 ? ms / SPEED : ms, ...a);
process.env.PORT = "0"; process.env.BOT_MS = "1500"; process.env.RATE_PER_S = "100000"; process.env.NO_SIGNAL_HANDLERS = "1";
const logErrors = [];
const realError = console.error.bind(console);
console.error = (...a) => { const t = a.map((x) => (x && x.stack) || String(x)).join(" "); if (/fehlgeschlagen/.test(t)) logErrors.push(t.split("\n").slice(0, 3).join(" | ").slice(0, 300)); else realError(...a); };

// ---- rule invariants, checked after every accepted action of the computers
// cards / tiles / pieces are objects with a numeric id plus a face (c, v, suit, rank, ...): none may exist twice, and none may appear or vanish
const FACE = /^(c|v|suit|rank|color|kind|type|face|t|n|val|value)$/;
const SKIP = new Set(["log", "last", "history", "events", "lastShot", "marks", "undo", "snapshot"]);
function census(S) {
  const ids = new Map(), bad = [];
  const seen = new Set();
  (function walk(o, p, depth) {
    if (depth > 8 || !o || typeof o !== "object" || seen.has(o)) return;
    seen.add(o);
    if (Array.isArray(o)) { o.forEach((x, i) => walk(x, p + "[" + i + "]", depth + 1)); return; }
    if (Number.isInteger(o.id) && Object.keys(o).some((k) => FACE.test(k)) && Object.keys(o).length <= 8) { if (ids.has(o.id)) bad.push(`card ${o.id} exists twice (${ids.get(o.id)} and ${p})`); else ids.set(o.id, p); }
    for (const k of Object.keys(o)) { if (SKIP.has(k)) continue; const v = o[k]; if (typeof v === "number" && !isFinite(v)) bad.push(`${p}.${k} is ${v}`); else walk(v, p + "." + k, depth + 1); }
  })(S, "S", 0);
  return { count: ids.size, bad };
}

// ---- what must stay true in the games where there is something to count (checked after every accepted action)
const flat = (x, out = []) => { if (Array.isArray(x)) x.forEach((y) => flat(y, out)); else if (x && typeof x === "object") Object.values(x).forEach((y) => flat(y, out)); else if (typeof x === "number") out.push(x); return out; };
const RULES = {
  // chips are only moved around: what a player holds plus what he has put into the pot is the starting stack, summed over everybody
  poker: { init: (S) => S.players.length * S.startChips, check: (S, want) => { const settled = S.phase === "roundEnd"; /* the pot is paid out, `total` stays on the screen until the next hand */ const t = S.players.reduce((a, p) => a + p.chips + (settled ? 0 : p.total), 0); return t === want ? null : `chips: ${t} instead of ${want}`; } },
  // 106 tiles: on the racks, in the pool and on the table, each one exactly once
  rummikub: { init: (S) => flat([S.players.map((p) => p.rack), S.pool, S.table]).length, check: (S, want) => { const ids = flat([S.players.map((p) => p.rack), S.pool, S.table]); return ids.length !== want ? `tiles: ${ids.length} instead of ${want}` : new Set(ids).size !== ids.length ? "a tile exists twice" : null; } },
  // no resource can be more than 19 in the hands (the bank holds the rest) or negative; the pieces left cannot be negative
  catan: { init: () => 0, check: (S) => { for (const r of ["wood", "brick", "sheep", "wheat", "ore"]) { const sum = S.players.reduce((a, p) => a + p.hand[r], 0); if (S.players.some((p) => p.hand[r] < 0)) return `negative ${r}`; if (sum > 19) return `${sum} ${r} in the hands (only 19 exist)`; } return S.players.some((p) => p.left.road < 0 || p.left.settlement < 0 || p.left.city < 0) ? "more pieces built than exist" : null; } },
  monopoly: { init: () => 0, check: (S) => (S.houses < 0 || S.houses > 32 || S.hotels < 0 || S.hotels > 12 ? `houses ${S.houses} / hotels ${S.hotels} out of range` : S.players.some((p) => !isFinite(p.cash)) ? "cash is not a number" : null) },
  // every figure is either with its player or on a tile, and the 72 tiles are in the stack, on the board or thrown away
  carcassonne: { init: (S) => Object.keys(S.board).length + S.stack.length + (S.discarded ? S.discarded.length : 0) + (S.current ? 1 : 0), check: (S, want) => {
    for (let i = 0; i < S.players.length; i++) { const out = Object.values(S.board).filter((t) => t.m && t.m.p === i).length; if (S.players[i].meeples + out !== 7) return `player ${i}: ${S.players[i].meeples} figures at home and ${out} on the board`; }
    const tiles = Object.keys(S.board).length + S.stack.length + (S.discarded ? S.discarded.length : 0) + (S.current ? 1 : 0);
    return tiles === want ? null : `tiles: ${tiles} instead of ${want}`; } },
  // a card type is either in the market or with a player
  machikoro: { init: (S) => Object.fromEntries(Object.keys(S.market).map((c) => [c, S.market[c] + S.players.reduce((a, p) => a + (p.cards[c] || 0), 0)])), check: (S, want) => { for (const c of Object.keys(want)) { const now = S.market[c] + S.players.reduce((a, p) => a + (p.cards[c] || 0), 0); if (now !== want[c]) return `${c}: ${now} cards instead of ${want[c]}`; if (S.market[c] < 0) return `${c} is sold out below zero`; } return null; } }
};
const sleep = (ms) => new Promise((r) => realSetTimeout(r, ms));
const games = JSON.parse(fs.readFileSync(path.join(root, "start", "games.json"), "utf8")).map((g) => g.id);

// games whose pieces are created while playing (the number of ids may grow): only duplicates are checked
const GROWS = new Set((process.env.GROWS || "").split(",").filter(Boolean));
// "Jetzt beenden und werten": early(V) of the page (RoomUI option) has to give a sane progress and standing at any moment
function earlyOf(dir, Game) {
  const app = fs.readFileSync(path.join(dir, "public", "app.js"), "utf8"), m = app.match(/^    early: (\(V\) => .*),$/m);
  if (!m) return () => "app.js has no early(V)";
  const helpers = [/^  const VAL = .*$/m, /^  const gain = .*$/m, /^  const M = .*$/m].map((x) => (app.match(x) || [""])[0].trim());
  const f = new Function("G", "V", `${helpers.join("\n")}\nconst e = (${m[1]})(V);\nif (e && e.score) e.text = V.players.map((p, i) => (e.show ? e.show(i) : e.score[i]));\nreturn e;`);
  return (S) => {
    let e; try { e = f(Game, Game.view(S, 0)); } catch (x) { return "early(V) throws: " + x.message; }
    if (!Number.isFinite(e.part) || e.part < 0) return "early(V).part is " + e.part;
    if (e.score && (e.score.length !== S.players.length || !e.score.every(Number.isFinite))) return "early(V).score is " + JSON.stringify(e.score);
    if (e.text && e.text.some((t) => /undefined|NaN|null/.test(t))) return "early(V).show gives " + e.text.join(" / ");
    watch.parts.push(+e.part.toFixed(2)); watch.text = (e.text || []).join(" / ");
    return null;
  };
}
const watch = { parts: [], text: "", room: null, base: 0, violation: null, acts: 0, init: null, id: "" };
async function playOne(id, port, WebSocket, rooms, Game, runNo) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [];
  ws.on("message", (d) => inbox.push(JSON.parse(d))); ws.on("error", () => {});
  await new Promise((r) => ws.on("open", r));
  const send = (m) => ws.send(JSON.stringify(m));
  send({ t: "create", name: "Sim" });
  for (let i = 0; i < 100 && !inbox.some((m) => m.t === "room"); i++) await sleep(10);
  const code = inbox.find((m) => m.t === "room").code, room = rooms.get(code);
  let started = false;
  for (const n of [Math.max(PLAYERS, Game.MIN_PLAYERS || 0) - 1, 1, 2, 3]) { // Codenames, Werwolf and others need more than three
    while (room.members.length > 1) send({ t: "unbot", i: room.members.length - 1 }), await sleep(15);
    for (let i = 0; i < n; i++) send({ t: "bot" });
    await sleep(60); send({ t: "start" }); await sleep(120);
    if (room.state) { started = true; break; }
  }
  if (!started) { ws.close(); return { ok: false, why: "could not start" }; }
  // the human seat plays like a computer too: as if a computer stood in for him (the flags the server sets for a stand-in), then a
  // message that makes the server look at the room again so the computer is scheduled
  const S0 = room.state;
  S0.players[0].bot = true; room.members[0].bot = true; room.members[0].standIn = true;
  const watcher = new WebSocket(`ws://127.0.0.1:${port}/ws`); watcher.on("error", () => {}); // (resuming the seat would hand it back to the person)
  await new Promise((r) => watcher.on("open", r));
  watcher.send(JSON.stringify({ t: "join", code, name: "Zuschauer", watch: true }));
  await sleep(50);
  logErrors.length = 0;
  watch.init = RULES[id] ? RULES[id].init(room.state) : null;
  const base = census(room.state); watch.room = room; watch.base = base.count; watch.violation = base.bad[0] || null; watch.acts = 0; watch.parts = []; watch.text = "";
  const start = realNow(); let last = "", lastChange = realNow(), rounds = 0, result = null;
  while (realNow() - start < LIMIT) {
    await sleep(25);
    room.touched = Date.now(); // nobody is connected: keep the idle cleanup away
    const S = room.state;
    if (!S) { result = { ok: false, why: "the game vanished" }; break; }
    if (watch.violation) { result = { ok: false, why: "rule invariant: " + watch.violation }; break; }
    if (logErrors.length) { result = { ok: false, why: "timer error: " + logErrors[0] }; break; }
    if (S.phase === "roundEnd") {
      const l = S.last || {};
      if (l.over) {
        const w = Array.isArray(l.winners) ? l.winners : Number.isInteger(l.winner) ? [l.winner] : null;
        const valid = w === null ? "no winners field" : w.every((i) => Number.isInteger(i) && i >= 0 && i < S.players.length) ? null : "winners out of range " + JSON.stringify(w);
        result = valid ? { ok: false, why: valid } : { ok: true, rounds: rounds + 1, gameSeconds: Math.round((Date.now() - t0) / 1000), cards: watch.base, acts: watch.acts, parts: watch.parts, text: watch.text };
        break;
      }
      rounds++;
      // like a person tapping "next round": a message over the socket, so the server schedules the computers again
      inbox.length = 0; send({ t: "act", a: { t: "next" } });
      await sleep(40);
      const refused = inbox.find((m) => m.t === "error");
      if (refused) { result = { ok: false, why: "next after a round was refused: " + refused.msg }; break; }
      continue;
    }
    const h = JSON.stringify(S);
    if (h !== last) { last = h; lastChange = realNow(); }
    else if (realNow() - lastChange > 4000) { result = { ok: false, why: `stuck in phase "${S.phase}", cur=${S.cur}${S.need ? ", need=" + S.need : ""}` }; break; }
  }
  if (!result) result = { ok: false, why: `no end within ${LIMIT / 1000} s (${rounds} rounds played)` };
  ws.close(); watcher.close();
  return result;
}

async function simGame(id) {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sim-" + id + "-"));
  const dir = path.join(root, id), Game = require(path.join(dir, "public", "game.js"));
  const { server, wss, rooms } = require(path.join(dir, "server.js"));
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port, WebSocket = require(require.resolve("ws", { paths: [dir, root, path.join(root, "maedn")] }));
  const out = [], realAct = Game.act, early = earlyOf(dir, Game);
  Game.act = (S, pi, a) => {
    const r = realAct(S, pi, a);
    if (r && r.ok && watch.room && S === watch.room.state && !watch.violation) {
      watch.acts++;
      const c = census(S), rule = RULES[id] ? RULES[id].check(S, watch.init) : null;
      const bad = S.phase !== "roundEnd" || (S.last && S.last.over === false) ? early(S) : null;
      if (bad) watch.violation = bad + " after " + JSON.stringify(a).slice(0, 80);
      else if (rule) watch.violation = rule + " after " + JSON.stringify(a).slice(0, 80);
      else if (c.bad.length) watch.violation = c.bad[0] + " after " + JSON.stringify(a).slice(0, 80);
      else if (watch.base && c.count !== watch.base && !GROWS.has(id)) watch.violation = `the number of cards changed from ${watch.base} to ${c.count} after ${JSON.stringify(a).slice(0, 80)}`;
    }
    return r;
  };
  for (let i = 0; i < RUNS; i++) out.push(await playOne(id, port, WebSocket, rooms, Game, i));
  Game.act = realAct;
  for (const w of wss.clients) w.terminate();
  server.close();
  return out;
}

(async () => {
  let bad = 0;
  const only = process.argv.slice(2);
  for (const id of only.length ? only : games) {
    let res;
    try { res = await simGame(id); } catch (e) { res = [{ ok: false, why: "harness: " + e.message }]; }
    const fails = res.filter((r) => !r.ok), oks = res.filter((r) => r.ok);
    if (fails.length) bad++;
    console.log(`${fails.length ? "FAIL" : "ok  "} ${id.padEnd(16)} ${oks.length}/${res.length} finished` + (oks.length ? `, ${oks.map((r) => r.rounds + "r/" + r.acts + " moves").join(" ")}, ${oks[0].cards} tracked pieces, early ${[0.25, 0.5, 0.75, 1].map((q) => oks[0].parts[Math.ceil(oks[0].parts.length * q) - 1]).join(" ")}${process.env.SHOW ? " [" + oks[0].text + "]" : ""}` : "") + (fails.length ? "\n      " + [...new Set(fails.map((f) => f.why))].join("\n      ") : ""));
  }
  process.exit(bad ? 1 : 0);
})();
