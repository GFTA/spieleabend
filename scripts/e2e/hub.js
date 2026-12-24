// End-to-end check of the hub flow against a running Spieleabend of your own (default: the local test stack, see scripts/e2e/run).
//   BASE=http://127.0.0.1:18000 node hub.js     (needs the `playwright` module; see scripts/e2e/run)
// Two browsers play one party: create, join, launch, game in the frame, back, another game, reload, leave.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const errors = [], steps = [];
let failed = 0;
const ok = (name, cond, extra) => { steps.push((cond ? "ok   " : "FAIL ") + name + (cond || !extra ? "" : "  -> " + extra)); if (!cond) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000, step = 150) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

// the game's own way home: a message from the frame that closes it (run inside the frame, the page's CSP allows no eval)
const goHome = async (p) => { const f = p.frames().find((x) => x.parentFrame() && /\/g\//.test(x.url())); if (f) await f.evaluate(() => { parent.postMessage({ sa: "home" }, location.origin); }); };

(async () => {
  const b = await chromium.launch();
  const mk = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }), p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${name} pageerror: ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error" && !/favicon|fonts\.g/.test(m.text())) errors.push(`${name} console: ${m.text().slice(0, 160)}`); });
    p.on("framenavigated", (f) => { if (f.parentFrame() && /\/g\/[^/]+\/.*\/g\//.test(f.url())) errors.push(`${name}: frame nested ${f.url()}`); });
    return { ctx, p, name };
  };
  const A = await mk("A"), B = await mk("B");
  const frameOf = (u) => u.p.frames().find((f) => f !== u.p.mainFrame() && /\/g\//.test(f.url()));
  const frameUrl = (u) => { const f = frameOf(u); return f ? new URL(f.url()).pathname : null; };

  // --- party
  await A.p.goto(BASE + "/"); await A.p.fill("#myName", "Anna"); await A.p.press("#myName", "Enter"); await A.p.click('[data-p="create"]');
  const code = await until(() => A.p.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{6}$/.test(c) && c));
  ok("A creates a party", !!code, code);
  await B.p.goto(`${BASE}/?party=${code}`); await B.p.fill("#myName", "Ben"); await B.p.press("#myName", "Enter"); await B.p.fill("#partyCode", code); await B.p.press("#partyCode", "Enter");
  ok("B joins by link + name", !!(await until(() => B.p.$$eval(".pmembers li", (l) => l.length === 2))));
  ok("A sees both members", !!(await until(() => A.p.$$eval(".pmembers li", (l) => l.length === 2))));
  ok("both in the party list", !!(await until(() => A.p.$$eval(".pmembers li", (l) => l.length === 2))));

  // --- launch a game: both land in the frame at /g/<id>/
  const launch = async (id) => { await A.p.evaluate((i) => document.querySelector(`[data-launch="${i}"]`).click(), id); };
  await launch("maedn");
  ok("A frame opens /g/maedn/", !!(await until(() => frameUrl(A) === "/g/maedn/", 15000)), String(frameUrl(A)));
  ok("B is pulled into /g/maedn/", !!(await until(() => frameUrl(B) === "/g/maedn/", 15000)), String(frameUrl(B)));
  const lobbyText = async (u) => { const f = frameOf(u); return f ? await f.evaluate(() => document.body.innerText) : ""; };
  ok("game lobby lists both players", !!(await until(async () => { const t1 = await lobbyText(A); return /Anna/.test(t1) && /Ben/.test(t1); }, 15000)));
  ok("party reports both in the game", !!(await until(() => A.p.$$eval(".pmembers .tag.loc-lobby, .pmembers .tag.loc-game", (l) => l.length === 2), 15000)));

  // --- the way back: the game's own home link and the hub's back button close the frame, nothing nests
  const homeLink = frameOf(A) && (await frameOf(A).$("[data-start-link]"));
  if (homeLink) { await homeLink.evaluate((a) => a.click()); ok("home link in the game closes the frame", !!(await until(() => !frameOf(A) && A.p.$("#gameFrame").then((x) => !x), 8000)), String(frameUrl(A))); }
  else ok("home link exists in the game", false);
  ok("A still in the party after leaving the frame", !!(await A.p.$(".pcode")));
  // the host left, so the room is closed and everybody comes back along; a guest who leaves can go back in
  ok("the host left: Ben comes back along", !!(await until(() => !frameOf(B), 10000)), String(frameUrl(B)));
  await launch("maedn");
  ok("a new round: Ben is pulled in again", !!(await until(() => frameUrl(B) === "/g/maedn/", 15000)), String(frameUrl(B)));
  await until(() => frameUrl(A) === "/g/maedn/", 15000);
  await goHome(B.p);
  ok("a guest who left sees 'Zurück ins Spiel'", !!(await until(() => B.p.$('[data-p="resume"]'), 8000)));
  await B.p.click('[data-p="resume"]');
  ok("resume reopens the same room", !!(await until(() => frameUrl(B) === "/g/maedn/", 10000)));
  await goHome(A.p);
  ok("the game's way home closes the frame", !!(await until(() => A.p.$("#gameFrame").then((x) => !x), 5000)));

  // --- the host moves everybody on to another game
  await launch("viergewinnt");
  ok("B follows the host to /g/viergewinnt/", !!(await until(() => frameUrl(B) === "/g/viergewinnt/", 15000)), String(frameUrl(B)));

  // --- a reload keeps the party; the game can be resumed
  await B.p.reload();
  ok("B reload keeps the party", !!(await until(() => B.p.$(".pcode"), 8000)));
  ok("B offered the running room", !!(await until(async () => (await B.p.$('[data-p="resume"]')) || frameUrl(B), 10000)));

  // --- a direct game URL (bookmark, old link) works on its own and knows the way back
  const solo = await mk("S");
  await solo.p.goto(`${BASE}/g/uno/?sp=1&name=Solo`); await solo.p.waitForSelector("#startLocal", { timeout: 10000 }).catch(() => {});
  ok("direct /g/uno/ loads", !!(await solo.p.$("#startLocal")));
  ok("direct game: start link points at the hub", (await solo.p.$$eval("[data-start-link]", (l) => l.map((a) => a.getAttribute("href")))).every((h) => /^(\/|https?:\/\/[^/]+\/)/.test(h)) );
  const redir = await solo.p.evaluate(async () => (await fetch("/g/uno")).redirected);
  ok("/g/uno redirects to /g/uno/", redir);

  // --- leaving
  ok("B's reload took him straight back into the game", !!(await until(() => frameUrl(B), 15000)));
  await goHome(B.p);
  await B.p.click('[data-p="leave"]').catch(() => {});
  ok("B leaves; A sees one member", !!(await until(() => A.p.$$eval(".pmembers li", (l) => l.length === 1), 8000)));

  await A.p.click('[data-p="leave"]').catch(() => {}); // leave no ghost party behind (the server limits parties per address)
  ok("no browser errors", errors.length === 0, errors.slice(0, 5).join(" | "));
  console.log(steps.join("\n"));
  if (errors.length) console.log("errors:\n  " + errors.join("\n  "));
  await b.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e); process.exit(2); });
