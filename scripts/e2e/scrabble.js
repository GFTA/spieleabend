// Scrabble online through the hub: two browsers, everybody gets ready, the host starts, the players take turns laying real words
// (found with the game's own move generator from what is on the table), the other side sees the tiles arrive.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const steps = [], errors = []; let failed = 0;
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 200) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

(async () => {
  const b = await chromium.launch();
  const mk = async (name) => { const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }), p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`)); return { name, p }; };
  const frameOf = (u) => u.p.frames().find((f) => f !== u.p.mainFrame() && /\/g\/scrabble\//.test(f.url()));
  const A = await mk("Anna"), B = await mk("Ben");
  await A.p.goto(BASE + "/"); await A.p.fill("#myName", "Anna"); await A.p.press("#myName", "Enter"); await A.p.click('[data-p="create"]');
  const code = await until(() => A.p.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{6}$/.test(c) && c));
  await B.p.goto(`${BASE}/?party=${code}`); await B.p.fill("#myName", "Ben"); await B.p.press("#myName", "Enter"); await B.p.fill("#partyCode", code); await B.p.press("#partyCode", "Enter");
  await until(() => A.p.$$eval(".pmembers li", (l) => l.length === 2));
  await A.p.evaluate(() => document.querySelector('[data-launch="scrabble"]').click());
  ok("both are in the game", !!(await until(() => frameOf(A) && frameOf(B), 20000)));
  await until(() => frameOf(B).evaluate(() => !!document.querySelector("#readyBtn") && !document.querySelector("#readyBtn").hidden).catch(() => false), 15000);
  await frameOf(B).click("#readyBtn");
  await until(() => frameOf(A).evaluate(() => { const s = document.querySelector("#startOnline"); return !!s && !s.disabled; }).catch(() => false), 15000);
  await frameOf(A).click("#startOnline");
  const users = [A, B];
  const onBoard = (u) => frameOf(u).evaluate(() => !!document.querySelector("#board .cell")).catch(() => false);
  ok("the table is there for both", !!(await until(async () => (await onBoard(A)) && (await onBoard(B)), 15000)));

  const myTurn = (u) => frameOf(u).evaluate(() => !!document.querySelector("#dock.myturn")).catch(() => false);
  let moves = 0;
  for (let turn = 0; turn < 4; turn++) {
    const who = await until(async () => ((await myTurn(A)) ? A : (await myTurn(B)) ? B : null), 15000);
    if (!who) { ok("turn " + turn + ": somebody is on turn", false); break; }
    const other = who === A ? B : A, f = frameOf(who);
    await sleep(500);
    const before = await f.evaluate(() => document.querySelectorAll("#board .t").length);
    const move = await f.evaluate(() => {
      const G = window.ScrabbleGame, board = new Array(225).fill(null);
      document.querySelectorAll("#board .cell:not(.pend) .t").forEach((t) => { board[+t.parentElement.dataset.i] = { l: t.querySelector("b").textContent, p: 1, b: false }; });
      const rack = [...document.querySelectorAll("#rack .t[data-r]")].map((e) => e.querySelector("b").textContent || "?");
      const ms = G.generate({ board }, rack).sort((a, c) => c.length - a.length);
      return { rack, m: ms[0] || null };
    });
    if (!move.m) { await f.click("#passBtn"); await sleep(800); continue; }
    for (const t of move.m) {
      const r = await f.evaluate((x) => { const e = [...document.querySelectorAll("#rack .t[data-r]")].find((el) => (el.querySelector("b").textContent || "?") === (x.b ? "?" : x.l)); return e && e.dataset.r; }, t);
      await f.click(`#rack .t[data-r="${r}"]`); await sleep(120);
      await f.click(`#board .cell[data-i="${t.y * 15 + t.x}"]`); await sleep(120);
      if (await f.$("#blank:not([hidden])")) await f.click("#blankPick [data-l]");
    }
    const preview = await f.textContent("#preview");
    await f.click("#playBtn");
    moves++;
    ok(`turn ${turn}: ${who.name} laid ${move.m.map((t) => t.l).join("")}`, /✓/.test(preview), preview);
    ok(`turn ${turn}: ${other.name} sees the tiles`, !!(await until(() => frameOf(other).evaluate((n) => document.querySelectorAll("#board .t").length >= n + 1, before).catch(() => false), 8000)));
    ok(`turn ${turn}: now ${other.name} is on turn`, !!(await until(() => myTurn(other), 8000)));
  }
  ok("some words were laid", moves >= 2, String(moves));
  const info = await frameOf(A).evaluate(() => document.querySelector("#plates").innerText.replace(/\s+/g, " "));
  ok("scores are on the plates", /\d/.test(info), info);
  console.log(steps.join("\n"));
  console.log(errors.length ? "page errors:\n" + errors.join("\n") : "no page errors");
  await b.close();
  process.exit(failed || errors.length ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e.message); process.exit(2); });
