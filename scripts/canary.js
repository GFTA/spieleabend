#!/usr/bin/env node
// Health check of the whole Spieleabend path, meant to run every few minutes (cron): the hub answers, every game answers through
// the proxy, a party is created, joined, started, the members get their seats and can connect to the game, a latecomer is
// brought in once ready, and the old subdomain still redirects. Prints one JSON line; exit code 1 on any failure.
//   node scripts/canary.js                       HUB=http://127.0.0.1:8090  PUBLIC=https://games.cool-kidz.net  (PUBLIC= to skip)
"use strict";
const path = require("path");
let WebSocket;
try { WebSocket = require("ws"); } catch (e) { WebSocket = require(path.join(__dirname, "..", "maedn", "node_modules", "ws")); }
const HUB = (process.env.HUB || "http://127.0.0.1:8090").replace(/\/$/, "");
const PUBLIC = process.env.PUBLIC === undefined ? "https://games.cool-kidz.net" : process.env.PUBLIC.replace(/\/$/, "");
const GAME = process.env.GAME || "viergewinnt";
const t0 = Date.now(); let step = "start";
const fail = (m) => { throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, opt = {}) { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { return await fetch(url, { signal: c.signal, redirect: "manual", ...opt }); } finally { clearTimeout(t); } }
async function post(p, body) { const r = await get(HUB + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) fail(`${p}: ${r.status} ${j.error || ""}`); return j; }
async function until(fn, ms, what) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) fail("timeout: " + what); await sleep(150); } }

// the member's view of the party over the event stream; keeps the latest state
function watchParty(code, secret) {
  const st = { view: null, stop: null }, ctl = new AbortController();
  st.stop = () => ctl.abort();
  (async () => {
    try {
      const r = await fetch(`${HUB}/party/events?code=${code}&secret=${encodeURIComponent(secret)}`, { signal: ctl.signal });
      const rd = r.body.getReader(); let buf = "";
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += Buffer.from(value).toString(); let i; while ((i = buf.indexOf("\n\n")) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = ev.match(/^data: (.*)$/m); if (m) try { st.view = JSON.parse(m[1]); } catch (e) { /* partial */ } } }
    } catch (e) { /* closed */ }
  })();
  return st;
}
// connect to the game with the party's seat and wait for the room
function seat(params) {
  return new Promise((res, rej) => {
    const w = new WebSocket(`${HUB.replace(/^http/, "ws")}/g/${GAME}/ws`), t = setTimeout(() => { w.close(); rej(new Error("no room from the game")); }, 8000);
    w.on("open", () => w.send(JSON.stringify({ t: "resume", code: params.pr, secret: params.ps })));
    w.on("message", (d) => { const m = JSON.parse(d); if (m.t === "gone") { clearTimeout(t); w.close(); rej(new Error("seat refused (gone)")); } if (m.t === "room") { clearTimeout(t); res({ w, room: m }); } });
    w.on("error", (e) => { clearTimeout(t); rej(e); });
  });
}

(async () => {
  const cleanup = [];
  try {
    step = "hub";
    const idx = await get(HUB + "/"); if (idx.status !== 200 || !/Spieleabend/.test(await idx.text())) fail("hub page");
    const games = await (await get(HUB + "/games.json")).json();
    if (!Array.isArray(games) || games.length < 20) fail("games.json has " + (games && games.length) + " games");
    step = "games";
    const down = [];
    await Promise.all(games.map(async (g) => { try { const r = await get(`${HUB}${g.url}info`); const j = await r.json(); if (r.status !== 200 || j[g.id] !== true && !Object.values(j).includes(true)) down.push(g.id); } catch (e) { down.push(g.id); } }));
    if (down.length) fail("games not answering through the hub: " + down.join(","));
    if (PUBLIC) {
      step = "public";
      const p = await get(PUBLIC + "/g/uno/info"); if (p.status !== 200) fail("public /g/uno/info " + p.status);
      const old = await get("https://uno.cool-kidz.net/?canary=1"); if (old.status !== 301 || !/games\.cool-kidz\.net\/g\/uno\//.test(old.headers.get("location") || "")) fail("old subdomain redirect " + old.status);
    }
    step = "party";
    const a = await post("/party/create", { name: "Wächter", avatar: "🐺" }), code = a.view.code;
    cleanup.push(() => post("/party/act", { code, secret: a.secret, t: "leave" }));
    const b = await post("/party/join", { code, name: "Wächter2", avatar: "🦉" });
    cleanup.push(() => post("/party/act", { code, secret: b.secret, t: "leave" }));
    const wa = watchParty(code, a.secret), wb = watchParty(code, b.secret);
    await until(() => wa.view && wb.view, 5000, "party stream");
    await post("/party/act", { code, secret: b.secret, t: "ready", on: true });
    step = "launch";
    await post("/party/act", { code, secret: a.secret, t: "launch", game: GAME });
    const ga = await until(() => wa.view.game && wa.view.game.params && wa.view.game, 8000, "seat for the host");
    const gb = await until(() => wb.view.game && wb.view.game.params && wb.view.game, 8000, "seat for the member");
    if (ga.role !== "play" || gb.role !== "play") fail(`roles ${ga.role}/${gb.role}`);
    step = "seats";
    const sa = await seat(ga.params), sb = await seat(gb.params);
    cleanup.push(() => { sa.w.close(); sb.w.close(); });
    if (sa.room.members.length !== 2) fail("room has " + sa.room.members.length + " members");
    step = "latecomer";
    const c = await post("/party/join", { code, name: "Wächter3", avatar: "🦊" });
    cleanup.push(() => post("/party/act", { code, secret: c.secret, t: "leave" }));
    const wc = watchParty(code, c.secret);
    await until(() => wc.view && wc.view.game, 5000, "latecomer view");
    if (wc.view.game.role !== "idle") fail("a member who is not ready should wait, got " + wc.view.game.role);
    await post("/party/act", { code, secret: c.secret, t: "ready", on: true });
    const gc = await until(() => wc.view.game.params && wc.view.game, 8000, "seat for the latecomer");
    if (!["play", "watch"].includes(gc.role)) fail("latecomer role " + gc.role);
    for (const x of [wa, wb, wc]) x.stop();
    console.log(JSON.stringify({ ok: true, ms: Date.now() - t0, games: games.length, game: GAME }));
    for (const f of cleanup.reverse()) { try { await f(); } catch (e) { /* best effort */ } }
  } catch (e) {
    console.log(JSON.stringify({ ok: false, step, error: e.message, ms: Date.now() - t0 }));
    for (const f of cleanup.reverse()) { try { await f(); } catch (x) { /* best effort */ } }
    process.exit(1);
  }
  process.exit(0);
})();
