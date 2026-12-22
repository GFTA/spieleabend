// Runs inside the Playwright container (see scripts/e2e/playtest): plays every game through in a browser.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const T = (+process.env.T || 90) * 1000;
const only = process.env.GAMES ? new Set(process.env.GAMES.split(",")) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = []; let failed = 0, warned = 0;
// SKINS=1: every browser carries a fully equipped profile (level 60, hat, frame, plate, font, textured dice and cards), so the skin layer, the visiting card
// and the textures are exercised in every game, as host, watcher and alone.
const SKINS = !!process.env.SKINS;
const withSkins = async (ctx) => {
  if (SKINS) await ctx.addInitScript(() => {
    try {
      localStorage.setItem("spieleabend.look", JSON.stringify({ v: 1, u: Date.now() + 1e9, seed: "abcdef01", xp: 350 * 59, coins: 5000, rl: 60, sl: 60, day: 0, botDay: 0, botXp: 0, mig: 1, vis: "a",
        ds: { ti: "Tester", md: [{ i: "🏆", n: "Siegertyp", t: "g" }] }, picks: ["die:lava", "card:neon", "die:ice", "card:galaxy", "die:gold", "card:tiger"], bought: ["hat:crown", "frame:galaxy"], claimed: [],
        eq: { plate: "neon", font: "orbitron", nameColor: 5, nameFx: "glow", hat: "crown", frame: "galaxy", dieTex: "lava", cardTex: "neon", dieBody: 2, diePip: 3, cardBack: 4, cardMark: 5 } }));
    } catch (e) {}
  });
  return ctx;
};
const IGNORE = /Failed to load resource|favicon|net::ERR|Blocked call to navigator\.vibrate/i; // a missing icon, a blocked font or a vibration without a tap is not a game error

async function watcherRun(b, id) {
  const res = { id, errors: [], notes: [] };
  // 1) a room with the host and a computer; the test stack makes the computer play every seat
  const host = await (await withSkins(await b.newContext({ viewport: { width: 420, height: 900 } }))).newPage();
  host.on("pageerror", (e) => res.errors.push("host: " + e.message));
  await host.goto(`${BASE}/g/${id}/`, { waitUntil: "domcontentloaded" });
  const made = await host.evaluate((gid) => new Promise((resolve) => {
    const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/g/" + gid + "/ws"), errs = [];
    let code = null, started = false, bots = 0, tries = 0;
    const done = (v) => resolve(v); // the host stays connected until the result was seen: a finished game with nobody looking goes back to the waiting room
    const t = setTimeout(() => done({ error: "no game started: " + errs.join("; ") }), 20000);
    ws.onopen = () => ws.send(JSON.stringify({ t: "create", name: "Host" }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === "joined") { code = m.code; ws.send(JSON.stringify({ t: "bot" })); bots++; }
      else if (m.t === "room" && m.view) { clearTimeout(t); setTimeout(() => done({ code }), 400); }
      else if (m.t === "room" && !started && m.members.length >= 2) { started = true; ws.send(JSON.stringify({ t: "start" })); }
      else if (m.t === "error") { errs.push(m.msg); if (tries++ < 6) { ws.send(JSON.stringify({ t: "bot" })); setTimeout(() => ws.send(JSON.stringify({ t: "start" })), 150); } }
    };
  }), id);
  if (!made.code) { await host.context().close(); res.errors.push(made.error || "no room"); return res; }

  // 2) a watcher follows the whole game
  const ctx = await withSkins(await b.newContext({ viewport: { width: 420, height: 900 } })), p = await ctx.newPage();
  p.on("pageerror", (e) => res.errors.push("watcher: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text())) res.errors.push("console: " + m.text().slice(0, 160)); });
  await p.addInitScript(() => { window.__mut = 0; new MutationObserver((l) => { window.__mut += l.length; }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true }); });
  await p.goto(`${BASE}/g/${id}/?pr=${made.code}&pw=Zuschauer`, { waitUntil: "domcontentloaded" });
  await sleep(1500); // the host stays: a short game (Vier gewinnt) can be over before the watcher is in, and its result has to be there still
  const t0 = Date.now();
  let ended = false;
  while (Date.now() - t0 < T) {
    await sleep(500);
    ended = await p.evaluate(() => { const e = document.querySelector("#roundEnd"); return !!e && !e.hidden && getComputedStyle(e).display !== "none"; }).catch(() => false);
    if (ended) break;
  }
  res.secs = Math.round((Date.now() - t0) / 1000);
  res.mutations = await p.evaluate(() => window.__mut).catch(() => 0);
  res.ended = ended;
  if (ended) {
    res.endText = (await p.evaluate(() => document.querySelector("#roundEnd").innerText.replace(/\s+/g, " ").slice(0, 90)).catch(() => ""));
    const bk = await p.evaluate(() => { const b = document.querySelector("#reBack"); return !!b; }).catch(() => false);
    if (!bk) res.errors.push("the result sheet has no way back (#reBack)");
  }
  await p.screenshot({ path: `/out/${id}-watch.png` }).catch(() => {});
  if (ended) { await p.setViewportSize({ width: 1280, height: 800 }).catch(() => {}); await sleep(400); await p.screenshot({ path: `/out/${id}-end-wide.png` }).catch(() => {}); }
  await ctx.close(); await host.context().close();
  return res;
}

// alone at the table: the menu opens and closes, and after the round the button for the next one works
async function menuAndNextRound(p, res) {
  const visible = (sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== "none"; }, sel).catch(() => false);
  const errors = res.errors.length;
  if (!(await p.$("#menuBtn"))) res.errors.push("no menu button (#menuBtn)");
  else {
    await p.evaluate(() => document.querySelector("#menuBtn").click());
    await sleep(300);
    if (!(await visible("#menu"))) res.errors.push("the menu does not open");
    await p.evaluate(() => { document.querySelector("#menu").hidden = true; });
    if (await visible("#menu")) res.errors.push("the menu does not close");
  }
  if (res.errors.length > errors) return;
  // the computer plays every seat (also the human's) until the round is over
  const played = await p.evaluate(() => {
    const X = window.__play; if (!X || !X.state()) return "no way into the local game (doAct not found)";
    const G = X.G, S = X.state(), mine = S.players[0].bot, real = Date.now.bind(Date); let stuck = 0, n = 0, skew = 0;
    Date.now = () => real() + skew; // stays ahead for the rest of this page
    const move = (pi) => {
      const a = G.botMove ? G.botMove(S, pi) : G.suggest && G.botLevel ? G.suggest(G.view(S, pi), G.botLevel(S, pi, 2)) : null;
      if (a && G.act(S, pi, a).ok) return true;
      return ["draw", "keep", "check", "call", "fold"].some((t) => !G.botMove && G.act(S, pi, { t }).ok);
    };
    try {
      while (S.phase !== "roundEnd" && n++ < 60000 && stuck < 2000) {
        S.players[0].bot = true;
        const plan = G.botPlan ? G.botPlan(S) : null, seats = plan ? [plan.pi] : [S.cur, ...S.players.keys()].filter((i) => i >= 0 && i < S.players.length);
        if (seats.some(move)) { stuck = 0; continue; }
        stuck++;
        // nobody can move: the game waits for its clock (a pause between two turns, a drawing time)
        const ms = G.nextDeadline ? G.nextDeadline(S) : -1;
        if (!G.tick || ms < 0) continue;
        skew += ms + 50;
        G.tick(S);
      }
    } catch (e) { return "the computer cannot play this game here: " + e.message; } finally { S.players[0].bot = mine; }
    return S.phase === "roundEnd" ? "" : `not over after ${n} moves (phase ${S.phase})`;
  }).catch((e) => e.message.split("\n")[0]);
  if (played) { res.notes.push("next round not checked: " + played); return; }
  const before = await p.evaluate(() => { const S = window.__play.state(); window.__play.show(); return { uid: S.uid }; });
  // the button sits on the result sheet, or (poker between two hands) in the dock while the table stays open
  let btn = null;
  for (let i = 0; i < 40 && !btn; i++) {
    await sleep(250); // some games show the last move first
    if (await visible("#roundEnd")) btn = "#reBtn"; else if (await visible("#nextBtn")) btn = "#nextBtn";
  }
  if (!btn) { res.errors.push("the round is over, but no result sheet and no button for the next one"); return; }
  if (!(await visible(btn))) { res.errors.push("the result sheet has no button for the next round (#reBtn)"); return; }
  const label = await p.evaluate((q) => document.querySelector(q).innerText.trim(), btn);
  await p.evaluate((q) => document.querySelector(q).click(), btn);
  let after = null;
  for (let i = 0; i < 20; i++) { await sleep(250); after = await p.evaluate(() => { const S = window.__play.state(); return S && { phase: S.phase, uid: S.uid }; }); if (after && (after.phase !== "roundEnd" || after.uid !== before.uid)) break; } // (poker: uid counts games, not hands)
  if (!after || (after.phase === "roundEnd" && after.uid === before.uid)) res.errors.push(`"${label}" does not start a new round (phase ${after && after.phase})`);
  else if (await visible("#roundEnd")) res.errors.push(`"${label}" starts a round, but the result sheet stays open`);
  else res.again = label;
}

async function soloRun(b, id) {
  const res = { id, errors: [], notes: [] };
  const ctx = await withSkins(await b.newContext({ viewport: { width: 420, height: 900 } })), p = await ctx.newPage();
  p.on("pageerror", (e) => res.errors.push("solo: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text())) res.errors.push("console: " + m.text().slice(0, 160)); });
  // the engine and the local state of the game live inside app.js: a small door in front of doAct lets the test play for everybody
  await p.route(/\/app\.js(\?|$)/, async (r) => {
    const x = await r.fetch(), t = (await x.text()).replace(/\n  function doAct\(/, "\n  window.__play = { G, state: () => L, show: () => render() };\n  function doAct(");
    r.fulfill({ status: x.status(), contentType: "text/javascript; charset=utf-8", body: t });
  });
  await p.goto(`${BASE}/g/${id}/?sp=1`, { waitUntil: "domcontentloaded" });
  await p.fill("#myName", "Tester", { timeout: 3000 }).catch(() => {}); await p.press("#myName", "Enter", { timeout: 3000 }).catch(() => {});
  await p.click('#modeTabs [data-tab="local"]', { timeout: 4000 }).catch(() => {});
  const start = await p.$("#startLocal");
  if (!start) { res.notes.push("no single-player start button"); await ctx.close(); return res; }
  await sleep(1500); // some games load their word list first
  await start.click().catch((e) => res.errors.push("start: " + e.message.split("\n")[0]));
  let shown = false; // (asked in a loop: waitForFunction needs eval, which the page's CSP blocks)
  for (let i = 0; i < 60 && !shown; i++) { shown = await p.evaluate(() => { const g = document.querySelector("#game"); return !!g && !g.hidden; }).catch(() => false); if (!shown) await sleep(250); }
  if (!shown) res.errors.push("the table did not appear after Neues Spiel starten");
  await sleep(6000); // the computer takes its turns
  res.alive = await p.evaluate(() => !!document.querySelector("#dock, #game")).catch(() => false);
  await p.screenshot({ path: `/out/${id}-solo.png` }).catch(() => {});
  if (shown) await menuAndNextRound(p, res);
  await ctx.close();
  return res;
}

(async () => {
  const b = await chromium.launch();
  const ids = (await (await fetch(BASE + "/games.json")).json()).map((g) => g.id).filter((id) => !only || only.has(id));
  const queue = ids.slice();
  async function worker() {
    for (let id; (id = queue.shift()); ) {
      let w, s;
      try { w = await watcherRun(b, id); } catch (e) { w = { id, errors: ["watch run crashed: " + e.message.split("\n")[0]] }; }
      try { s = await soloRun(b, id); } catch (e) { s = { id, errors: ["solo run crashed: " + e.message.split("\n")[0]] }; }
      const errors = w.errors.concat(s.errors);
      const warn = !w.ended && !errors.length;
      rows.push({ id, errors, warn, w, s });
      if (errors.length) failed++; else if (warn) warned++;
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  rows.sort((a, c) => ids.indexOf(a.id) - ids.indexOf(c.id));
  for (const r of rows) {
    const w = r.w, tag = r.errors.length ? "FAIL" : r.warn ? "WARN" : "ok  ";
    const info = w.ended ? `round ended after ${w.secs}s (${w.mutations} changes): ${w.endText}` : `no result sheet within ${T / 1000}s (${w.mutations || 0} changes)`;
    console.log(`${tag} ${r.id.padEnd(17)} ${info}${r.s && r.s.again ? ` | menu ok, "${r.s.again}" ok` : ""}${r.s && r.s.notes && r.s.notes.length ? " | NOTE " + r.s.notes.join(", ") : ""}${r.errors.length ? "\n       " + r.errors.slice(0, 4).join("\n       ") : ""}`);
  }
  console.log(`\n${rows.length} games: ${rows.length - failed - warned} ok, ${warned} without a result sheet in time, ${failed} with errors`);
  await b.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
