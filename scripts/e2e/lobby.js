// "Lobby and rejoin": no ready button in the menu, everybody comes along into the game's waiting room, everybody can press
// "Bereit" there (also latecomers), the host waits for people whose page is still loading, rejoining (closed tab, cleared
// storage) lands in the game again.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const GAME = process.env.G || "maedn";
const steps = [], errors = []; let failed = 0;
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 200) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

(async () => {
  const b = await chromium.launch(), users = [];
  const mk = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }), p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    const u = { name, p, ctx }; users.push(u); return u;
  };
  const frameOf = (u) => u.p.frames().find((f) => f !== u.p.mainFrame() && /\/g\//.test(f.url()));
  const inGame = (u) => !!frameOf(u);
  const fq = async (u, sel, fn) => { const f = frameOf(u); return f ? f.evaluate(([s, src]) => { const e = document.querySelector(s); return new Function("e", "return " + src)(e); }, [sel, fn]).catch(() => null) : null; };
  const create = async (u) => { await u.p.goto(BASE + "/"); await u.p.fill("#myName", u.name); await u.p.press("#myName", "Enter"); await u.p.click('[data-p="create"]'); return until(() => u.p.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{6}$/.test(c) && c)); };
  const join = async (u, code) => { await u.p.goto(`${BASE}/?party=${code}`); await u.p.fill("#myName", u.name); await u.p.press("#myName", "Enter"); await u.p.fill("#partyCode", code); await u.p.press("#partyCode", "Enter"); return until(() => u.p.$(".pcode")); };
  const launch = (u, id) => u.p.evaluate((i) => document.querySelector(`[data-launch="${i}"]`).click(), id);
  const readyVisible = (u) => fq(u, "#readyBtn", "!!e && !e.hidden && e.offsetParent !== null");
  const startState = (u) => fq(u, "#startOnline", "e && !e.hidden ? (e.disabled ? 'disabled' : 'enabled') : 'hidden'");

  const A = await mk("Anna"), B = await mk("Ben"), C = await mk("Cem");
  const code = await create(A); await join(B, code); await join(C, code);
  await until(async () => (await A.p.$$eval(".pmembers li", (l) => l.length)) === 3);
  ok("1: no 'Bereit' button in the party menu", !(await A.p.$('[data-p="ready"]')) && !(await B.p.$('[data-p="ready"]')));
  ok("1: the party text does not mention being ready for the start", !/Host und wer/.test(await B.p.innerText("#party")));

  // C closes the hub page right after joining (phone locked): still counts as there for the launch, but is not loaded
  const cSecret = await C.p.evaluate(() => localStorage.getItem("spieleabend.party"));
  await C.p.close();
  await launch(A, GAME);
  ok("2: everybody who is here comes along into the game (host and Ben in the frame)", !!(await until(() => inGame(A) && inGame(B), 20000)));
  ok("2: Ben has a Bereit button without any menu step", !!(await until(() => readyVisible(B), 15000)));
  ok("2: Anna (host) has one too", !!(await until(() => readyVisible(A), 5000)));
  const st = await until(() => startState(A), 5000);
  const hold = await fq(A, "#startOnline", "e.disabled");
  ok("2: Start waits while Cem's page is still loading", hold === true, String(hold) + " " + st);
  const members = await fq(A, "#members", "e.innerText.replace(/\\s+/g,' ')");
  ok("2: and says so in the list", /Cem[^|]*lädt/i.test(members || ""), members);
  await A.p.waitForTimeout(300);
  await frameOf(A).click("#readyBtn"); await frameOf(B).click("#readyBtn");
  ok("2: both can press Bereit", !!(await until(async () => /Bereit ✓/.test((await fq(B, "#readyBtn", "e.textContent")) || ""), 8000)));

  // Cem comes back to the hub: rejoins by himself and ends up in the game, a place and Bereit
  const C2 = await mk("Cem");
  await C2.ctx.addInitScript((s) => { try { if (!localStorage.getItem("spieleabend.party")) localStorage.setItem("spieleabend.party", s); } catch (e) { /* */ } }, cSecret);
  await C2.p.goto(BASE + "/"); await C2.p.fill("#myName", "Cem"); await C2.p.press("#myName", "Enter"); // a new browser: the profile comes first
  ok("3: reopening the hub goes straight into the game", !!(await until(() => inGame(C2), 25000)), "no frame");
  ok("3: Cem sees the Bereit button", !!(await until(() => readyVisible(C2), 15000)));
  await frameOf(C2).click("#readyBtn");
  ok("3: now the host can start (nobody loading any more) with all three", !!(await until(async () => (await startState(A)) === "enabled", 10000)), String(await startState(A)));
  const hint = await until(async () => { const h = await fq(A, "#startOnline", "e.textContent"); return /\(3\)/.test(h || "") && h; }, 8000);
  ok("3: the count is 3", !!hint, String(await fq(A, "#startOnline", "e.textContent")));

  // 4: a tab closed in the game, the same person opens a fresh browser (cleared storage) a little later: takes the seat back
  await B.p.close();
  await sleep(16000);
  const B2 = await mk("Ben");
  await join(B2, code);
  ok("4: the same name, cleared storage: back in the game", !!(await until(() => inGame(B2), 25000)));
  ok("4: with a Bereit button", !!(await until(() => readyVisible(B2), 15000)));

  // 5: start, then somebody new joins the party while the game runs: gets a place, Bereit for the next round, and can watch
  await frameOf(B2).click("#readyBtn").catch(() => {});
  await until(async () => (await startState(A)) === "enabled", 8000);
  await frameOf(A).click("#startOnline");
  await sleep(2500);
  const D = await mk("Dora");
  await join(D, code);
  ok("5: a latecomer is brought into the running room by himself", !!(await until(() => inGame(D), 25000)));
  ok("5: he can press Bereit for the next round", !!(await until(() => readyVisible(D), 15000)));
  const watch = await fq(D, "#watchBtn", "!!e && !e.hidden");
  ok("5: and also watch", watch === true, String(watch));

  console.log(steps.join("\n"));
  if (errors.length) console.log("page errors:\n" + errors.join("\n"));
  await b.close();
  process.exit(failed || errors.length ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error(e); process.exit(2); });
