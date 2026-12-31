"use strict";
const test = require("node:test"), assert = require("node:assert"), os = require("os"), path = require("path"), fs = require("fs"), WebSocket = require("ws");

process.env.PORT = "0";
process.env.BOT_MS = "20";
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "kart-"));
const { server, wss, rooms } = require("../server.js");
const Game = require("../public/game.js"), Rc = require("../public/race.js");
const timers = []; // a test that fails leaves its timers running: without this the process never ended and the job at GitHub hung for hours
const every = (f, ms) => { const t = setInterval(f, ms); timers.push(t); return t; };
test.after(() => { for (const t of timers) clearInterval(t); for (const ws of wss.clients) ws.terminate(); server.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 5000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await sleep(25); return f(); }; // slow machines need longer

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [], on = {}; let waiter = null;
  ws.on("message", (d) => { const m = JSON.parse(d); if (on[m.t]) return on[m.t](m); inbox.push(m); if (waiter) waiter(); });
  const next = (pred, ms = 4000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout")), ms), check = () => { const i = inbox.findIndex(pred); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(0, i + 1).pop()); } }; waiter = check; check(); });
  return { ws, next, on, send: (m) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)) };
}
// a browser without pictures: drives its own kart, tells the server, shows the others. lag: ms each way
function driver(c, lag) {
  const D = { race: null, me: -1, base: null, errors: 0 };
  const begin = (v, me) => { D.me = me; D.race = Rc.create((v.crews || v.players).map((p, i) => ({ kart: p.kart, lv: 2, bot: i === me || p.bot, own: i === me })), { duo: !!v.crews, track: v.track, cls: v.cls, laps: v.laps, items: v.items, auth: false, seed: v.seed, grid: v.grid }); D.race.me = me; D.race.ask = (k, i) => later(() => c.send({ t: "x", k, i })); D.race.t = v.clock / 1000; };
  const later = (f) => setTimeout(f, lag), hear = (m) => later(() => {
    const R = D.race; if (!R || m.k.length !== R.n) return; const b = m.c * 1000 - performance.now(); D.base = D.base === null ? b : Math.max(D.base, b);
    m.k.forEach((a, i) => { const k = R.karts[i]; if (i !== D.me) R.read(k, a, Math.max(0, Math.min(0.4, R.t - m.c)), true); else { if (R.duo) R.readGun(k, a.slice(12), false); k.item = a[10] ? Rc.CODE[a[10] - 1] : ""; k.cnt = a[11]; } }); R.fly(m.z || [], 0); for (const e of m.n || []) R.hear(e);
  });
  c.on.s = hear; c.on.full = (m) => { if (D.race) D.race.lay(m.d); hear(m); };
  let sent = 0, used = 0; D.timer = every(() => {
    const R = D.race; if (!R || D.base === null) return; const want = (performance.now() + D.base) / 1000; for (let n = 0; R.t + Rc.DT <= want && n < 60; n++) R.step({}); R.out.length = 0;
    const k = R.karts[D.me]; if (!R.duo && k.item && k.roll <= 0 && R.t - used > 1 && !k.air && R.use(k)) { used = R.t; later(() => c.send({ t: "x", k: "use" })); D.used = (D.used || 0) + 1; }
    if (R.t > 0 && performance.now() - sent > 48) { sent = performance.now(); const a = R.pack(k), t = R.t; later(() => c.send({ t: "k", a, c: t })); }
  }, 8);
  return Object.assign(D, { begin });
}

test("a room, the garage, a race of two people and two computers with a slow net, a watcher, back to the waiting room", { timeout: 120000 }, async () => {
  await new Promise((r) => (server.listening ? r() : server.on("listening", r))); const port = server.address().port;
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json(); assert.strictEqual(info.kart, true); assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Kart/); assert.strictEqual((await fetch(`http://127.0.0.1:${port}/../server.js`)).status, 404);
  const a = client(port), b = client(port), w = client(port); await a.open; await b.open; await w.open;
  a.send({ t: "create", name: "Anna", course: "sonne", laps: 1, cls: 3, avatar: Game.AVATARS[3] }); const joined = await a.next((m) => m.t === "joined");
  b.send({ t: "join", code: joined.code.toLowerCase(), name: "Ben" }); await b.next((m) => m.t === "joined"); const lobby = await a.next((m) => m.t === "room" && m.members.length === 2); assert.strictEqual(lobby.course, "sonne"); assert.strictEqual(lobby.laps, 1);
  b.send({ t: "settings", laps: 5 }); a.send({ t: "settings", level: 1 }); const set = await a.next((m) => m.t === "room" && m.level === 1); assert.strictEqual(set.laps, 1, "only the host changes the settings");
  a.send({ t: "bot" }); a.send({ t: "bot" }); b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members.length === 4 && m.members[1].ready); a.send({ t: "start" });
  const v = (await a.next((m) => m.t === "room" && m.view)).view; assert.strictEqual(v.stage, "garage"); w.send({ t: "join", code: joined.code, name: "Zoe", watch: true });
  a.send({ t: "act", a: { t: "pick", kart: "constructor" } }); assert.match((await a.next((m) => m.t === "error")).msg, /Auswahl/); a.send({ t: "act", a: { t: "pick", kart: "brummer" } }); await b.next((m) => m.t === "room" && m.view && m.view.players[0].kart === "brummer");
  const A = driver(a, 40), B = driver(b, 25); a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } });
  const ra = await a.next((m) => m.t === "room" && m.view && m.view.stage === "race"), rb = await b.next((m) => m.t === "room" && m.view && m.view.stage === "race"); A.begin(ra.view, 0); B.begin(rb.view, 1);
  const S = rooms.get(joined.code).state; S.t0 -= 7200; a.send({ t: "hi" }); b.send({ t: "hi" }); // nobody waits for the look at the track
  let seen = 0, got = 0; w.on.s = (m) => { seen++; for (const e of m.n || []) if (e[0] === "item" || e[0] === "use") got++; };
  // what one sees of the other must be where the other thinks he is
  const off = [], bots = []; const probe = every(() => { const x = A.race, y = B.race; if (!x || x.t < 4 || S.stage !== "race" || x.karts[0].done || y.karts[1].done || x.karts[1].resc || y.karts[1].resc) return; off.push(Math.abs(Rc.wrap(x.karts[1].prog - y.karts[1].prog - (x.t - y.t) * y.karts[1].v, x.len))); bots.push(Math.abs(x.karts[2].prog - y.karts[2].prog - (x.t - y.t) * y.karts[2].v)); }, 50);
  const end = await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd", 90000); clearInterval(probe); clearInterval(A.timer); clearInterval(B.timer);
  const mid = (l) => l.sort((p, q) => p - q)[l.length >> 1]; assert.ok(off.length > 100 && mid(off) < 1.5, `the other one is ${mid(off).toFixed(2)} off (half a kart length)`); assert.ok(mid(bots) < 1.5, `computers ${mid(bots).toFixed(2)}`); assert.ok(seen > 200, "the watcher sees the race");
  const res = end.view.results[0].list; assert.strictEqual(res.length, 4); assert.ok(res.filter((r) => r.i < 2).every((r) => r.fin && r.t > 20 && r.t < 80), JSON.stringify(res)); assert.ok(got > 3, `items were picked up and used: ${got}`); assert.ok(end.view.last.over);
  a.send({ t: "lobby" }); await a.next((m) => m.t === "room" && m.members[0].lobby);
  for (const c of [a, b, w]) c.ws.close();
});

test("a person leaves in the middle: the computer drives on; rubbish does no harm", { timeout: 60000 }, async () => {
  const port = server.address().port, a = client(port), b = client(port); await a.open; await b.open; let got = null; a.on.s = (m) => { got = m; };
  a.send({ t: "create", name: "Anna", course: "rummel", laps: 1, items: 1 }); const j = await a.next((m) => m.t === "joined"); b.send({ t: "join", code: j.code, name: "Ben" }); await b.next((m) => m.t === "joined"); b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members[1] && m.members[1].ready); a.send({ t: "start" }); await a.next((m) => m.t === "room" && m.view);
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } }); await a.next((m) => m.t === "room" && m.view && m.view.stage === "race"); const S = rooms.get(j.code).state; S.t0 -= 7900; await sleep(500); assert.ok(got && got.k.length === 2, "the race is told without asking");
  for (const m of [{ t: "k" }, { t: "k", a: "x", c: 1 }, { t: "k", a: [0, 0, 0, 0, 0, 0, 0, 0, 0], c: 0 }, { t: "k", a: [1e9, 1, 1, 1, 1, 1, 1, 1, 1, 1], c: 1 }, { t: "x" }, { t: "x", k: "box", i: "__proto__" }, { t: "x", k: "use", b: {} }, { t: "hi", x: 1 }]) a.send(m);
  const before = got.k[1][9]; b.send({ t: "leave" }); await a.next((m) => m.t === "room" && m.leaveVote); a.send({ t: "leaveVote", choice: "bot" }); await a.next((m) => m.t === "room" && m.members[1].standIn); await sleep(2500); assert.ok(got.k[1][9] > before + 15, `the computer drives: ${before} -> ${got.k[1][9]}`);
  a.send({ t: "ping" }); await a.next((m) => m.t === "pong"); a.ws.close(); b.ws.close();
});

test("one goes to the waiting room, the other one takes a rematch and leaves it: the room is free again", { timeout: 30000 }, async () => {
  const port = server.address().port, a = client(port), b = client(port); await a.open; await b.open; const free = (m) => m.t === "room" && !m.view;
  a.send({ t: "create", name: "Anna", course: "sonne", laps: 1 }); const j = await a.next((m) => m.t === "joined"); b.send({ t: "join", code: j.code, name: "Ben" }); await b.next((m) => m.t === "joined"); a.send({ t: "bot" }); b.send({ t: "ready", on: true });
  await a.next((m) => m.t === "room" && m.members.length === 3 && m.members.some((x) => x.ready)); a.send({ t: "start" }); await b.next((m) => m.t === "room" && m.view);
  a.send({ t: "act", a: { t: "giveup" } }); b.send({ t: "act", a: { t: "giveup" } }); await a.next((m) => m.t === "room" && m.view && m.view.phase === "roundEnd"); a.send({ t: "lobby" }); await b.next((m) => m.t === "room" && m.members.some((x) => x.lobby));
  b.send({ t: "rematch", on: true }); await a.next((m) => m.t === "room" && m.view && m.view.stage === "garage"); b.send({ t: "leave" }); await b.next((m) => m.t === "left");
  await a.next(free); a.send({ t: "start" }); const r = await a.next((m) => m.t === "room" && m.view); assert.strictEqual(r.view.stage, "garage"); assert.strictEqual(r.members[r.you].lobby, false); a.ws.close(); b.ws.close();
});

test("a disaster online: the server says when, both browsers know the same moment, also somebody who comes back", { timeout: 60000 }, async () => {
  const port = server.address().port, a = client(port), b = client(port); await a.open; await b.open;
  a.send({ t: "create", name: "Anna", course: "ausbruch", laps: 1, cls: 3 }); const joined = await a.next((m) => m.t === "joined"); b.send({ t: "join", code: joined.code, name: "Ben" }); await b.next((m) => m.t === "joined"); b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].ready); a.send({ t: "start" });
  await a.next((m) => m.t === "room" && m.view); a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } }); await a.next((m) => m.t === "room" && m.view && m.view.stage === "race");
  const S = rooms.get(joined.code).state; S.t0 -= 8200; const at = [[], []]; [a, b].forEach((c, i) => { c.on.s = (m) => { for (const e of m.n || []) if (e[0] === "act") at[i].push(e); }; });
  a.send({ t: "hi" }); const W = Game.live(S), k = W.karts[0]; await sleep(300); k.prog = W.len * 0.34; await sleep(300); assert.strictEqual(at[0].length, 1); assert.deepStrictEqual(at[0], at[1]); assert.strictEqual(at[0][0][1], 1);
  let full = null; a.on.full = (m) => { full = m; }; a.send({ t: "hi" }); await sleep(200); assert.ok(full && Math.abs(full.a[1] - at[0][0][2]) < 0.02 && full.a[2] > 1e8); for (const c of [a, b]) c.ws.close();
});

test("two in one kart online: one drives, the other one throws, both see it, and they change places while driving", { timeout: 60000 }, async () => {
  const port = server.address().port, a = client(port), b = client(port); await a.open; await b.open;
  a.send({ t: "create", name: "Anna", course: "sonne", laps: 2, cls: 2, crew: 2, level: 3 }); const joined = await a.next((m) => m.t === "joined"); b.send({ t: "join", code: joined.code, name: "Ben" }); await b.next((m) => m.t === "joined"); b.send({ t: "ready", on: true }); await a.next((m) => m.t === "room" && m.members.length === 2 && m.members[1].ready); a.send({ t: "start" });
  const v0 = (await a.next((m) => m.t === "room" && m.view)).view; assert.strictEqual(v0.crews.length, 4); b.send({ t: "act", a: { t: "sit", c: 0, s: "g" } }); await a.next((m) => m.t === "room" && m.view && m.view.crews[0].g === 1);
  a.send({ t: "act", a: { t: "ready" } }); b.send({ t: "act", a: { t: "ready" } }); const v = (await a.next((m) => m.t === "room" && m.view && m.view.stage === "race")).view, S = rooms.get(joined.code).state; S.t0 -= 8200;
  const A = driver(a, 20); A.begin(v, 0); a.send({ t: "hi" }); const seen = [], fx = []; b.on.s = (m) => { seen.push(m); for (const e of m.n || []) fx.push(e); }; b.on.full = () => {};
  const W = Game.live(S), k = W.karts[0]; await sleep(2500); assert.ok(k.prog > 10, `Anna drives (${k.prog.toFixed(0)})`); W.give(k, "salve"); k.roll = 0;
  a.send({ t: "x", k: "use", a: 0 }); await sleep(200); assert.strictEqual(k.cnt, 5, "the driver cannot throw"); b.send({ t: "x", k: "gun", a: 1.2, l: -1 }); await sleep(200); assert.deepStrictEqual([k.aim, k.lean], [1.2, -1]); assert.strictEqual(A.race.karts[0].lean, -1, "Anna's browser knows how Ben leans"); assert.ok(seen.at(-1).k[0].length === 18 && seen.at(-1).k[0][14] === 1.2);
  // A snowball can hit something before the next message shows it in the air (a slow machine has more time between two of them): then Ben throws another one.
  b.send({ t: "x", k: "swat" }); let left = 5; const flies = () => seen.some((m) => m.z && m.z.some((x) => x.length === 12)); // not only the first one: a computer may throw something, too
  while (left > 2 && !flies()) { b.send({ t: "x", k: "gun", a: [0.1, 2.9, -1.5][5 - left], l: 0 }); await sleep(60); b.send({ t: "x", k: "use" }); left--; assert.ok(await until(() => k.cnt === left), `Ben throws: ${k.cnt}, not ${left}`); await until(flies, 700); }
  assert.ok(flies(), "Ben sees his snowball"); assert.ok(await until(() => fx.some((e) => e[0] === "use" && e[2] === "salve") && fx.some((e) => e[0] === "swing")), "and what he did");
  a.send({ t: "act", a: { t: "swap" } }); await b.next((m) => m.t === "room" && m.events && m.events.some((e) => e.t === "ask")); b.send({ t: "act", a: { t: "swap" } }); await sleep(300); clearInterval(A.timer); assert.deepStrictEqual([S.crews[0].d, S.crews[0].g], [1, 0]); const was = k.prog; b.send({ t: "k", a: W.pack(k).map((x, i) => (i === 1 ? x + 5 : i === 9 ? x + 5 : x)), c: W.t }); await sleep(150); assert.ok(k.prog > was + 1, "now Ben's messages count"); a.send({ t: "x", k: "use", a: 0 }); assert.ok(await until(() => k.cnt === left - 1), "and Anna throws");
  for (const c of [a, b]) c.ws.close();
});
