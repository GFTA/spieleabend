// The sidebars of the start page (start/public/sidebar.js): docked on wide screens, sliding over the page on medium ones, plain blocks on a
// phone; closed by default while a game runs and opened with their tabs; the game frame takes the middle and shrinks and grows with them.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const steps = [], errors = []; let failed = 0;
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000, step = 150) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

// the game's own way home: a message from the frame that closes it (run inside the frame, the page's CSP allows no eval)
const goHome = async (p) => { const f = p.frames().find((x) => x.parentFrame() && /\/g\//.test(x.url())); if (f) await f.evaluate(() => { parent.postMessage({ sa: "home" }, location.origin); }); };

(async () => {
  const b = await chromium.launch();
  const mk = async (w, h, name) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`)); return p; };
  const box = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), vis: !e.hidden && r.width > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none" }; }, sel);

  // ===== wide screen: both sidebars docked and open, the games in the middle
  const A = await mk(2000, 1100, "wide");
  await A.goto(BASE + "/"); await A.waitForTimeout(1200);
  let l = await box(A, "#sbParty"), r = await box(A, "#sbMe"), c = await box(A, "#browse");
  ok("wide: both sidebars are open and docked", l.vis && r.vis && l.x < 40 && r.x > 1600, JSON.stringify({ l, r }));
  ok("wide: the games sit in the middle between them", c.x > l.x + l.w && c.x + c.w < r.x + 40 && Math.abs((c.x + c.w / 2) - 1000) < 40, JSON.stringify(c));
  ok("wide: no tabs while the panels are open", (await box(A, "#tabParty")).vis === false && (await box(A, "#tabMe")).vis === false);
  await A.fill("#myName", "Anna"); await A.press("#myName", "Enter");
  await A.click('[data-p="create"]');
  const code = await until(() => A.$eval(".pcode", (e) => e.textContent.trim()).then((x) => /^[A-Z]{6}$/.test(x) && x));
  ok("wide: the party is created in the left sidebar", !!code && (await A.evaluate(() => !!document.querySelector("#sbParty .pcode"))));
  // closing and opening
  await A.click('#sbParty [data-sb-close]');
  ok("wide: closing the party sidebar makes room (more game columns or wider) and shows its tab", !(await box(A, "#sbParty")).vis && (await box(A, "#tabParty")).vis);
  await A.reload(); await A.waitForTimeout(1000);
  ok("wide: the choice is remembered after a reload", !(await box(A, "#sbParty")).vis && (await box(A, "#sbMe")).vis);
  await A.click("#tabParty");
  ok("wide: the tab opens it again", (await box(A, "#sbParty")).vis);

  // ===== a second person joins, the host starts a game: the frame is in the middle, the sidebars are closed with tabs and a badge
  const B = await mk(420, 860, "phone");
  await B.goto(`${BASE}/?party=${code}`); await B.fill("#myName", "Ben"); await B.press("#myName", "Enter"); await B.fill("#partyCode", code); await B.press("#partyCode", "Enter");
  ok("a phone sees party and games as blocks, no tabs, no backdrop", await until(async () => (await B.$(".pcode")) && (await box(B, "#sbParty")).vis && (await box(B, "#tabParty")).vis === false && (await box(B, "#sbBack")).vis === false));
  await until(() => A.$$eval(".pmembers .tag.ok", (x) => x.length === 2));
  await A.evaluate(() => document.querySelector('[data-launch="viergewinnt"]').click());
  const fr = await until(() => A.evaluate(() => { const f = document.querySelector("#gameFrame"); return f && /\/g\/viergewinnt\//.test(f.src) ? f.src : null; }), 20000);
  ok("a launched game opens in the frame", !!fr);
  await sleep(1500);
  let st = await box(A, "#stage"), fb = await box(A, "#gameFrame");
  ok("in a game both sidebars are closed (the game gets the room) and their tabs show", !(await box(A, "#sbParty")).vis && !(await box(A, "#sbMe")).vis && (await box(A, "#tabParty")).vis && (await box(A, "#tabMe")).vis);
  ok("the frame fills the whole width then", fb.w >= 1990 && fb.h >= 1090, JSON.stringify(fb));
  ok("the party tab shows how many are in the party", (await A.$eval("#tabParty .bdg", (e) => e.textContent.trim())) === "2");
  await A.click("#tabParty"); await sleep(400);
  const open1 = await box(A, "#sbParty"), fb2 = await box(A, "#gameFrame");
  ok("opening the party sidebar in a game slides it over the game: the game does not move or shrink", open1.vis && fb2.w === fb.w && fb2.x === fb.x, JSON.stringify({ open1, fb2 }));
  ok("the party sidebar shows who is in the game lobby", await until(async () => /Lobby|Im Spiel/.test(await A.innerText("#sbParty")), 8000));
  // ===== in the game room: no "back into the game", no second list of people, the chat in the right sidebar, ready marks from the room
  const partyText = await A.innerText("#sbParty");
  ok("the party sidebar does not offer 'Zurück ins Spiel' while you are in that game", !/Zurück ins Spiel/.test(partyText) && /Du bist in diesem Spiel/.test(partyText), partyText.slice(0, 200));
  const af = A.frames().find((f) => /\/g\/viergewinnt\//.test(f.url())), bf = B.frames().find((f) => /\/g\/viergewinnt\//.test(f.url()));
  const shown = (f, q) => f.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null).length, q);
  ok("the waiting room shows the people, its chat button only where there is no sidebar for it", (await shown(af, "#members > li")) >= 2 && (await shown(af, "#lobbyChatBtn")) === 0 && (await shown(bf, "#lobbyChatBtn")) === 1);
  ok("the right edge tab turned into the chat", (await A.$eval("#tabMe .lbl", (e) => e.textContent)) === "Chat");
  await A.click('#sbParty [data-sb-close]'); await sleep(300);
  await A.click("#tabMe"); await sleep(400);
  ok("the right sidebar shows Chat and Du, the chat first", (await box(A, "#meTabs")).vis && (await box(A, "#chatBox")).vis && !(await box(A, "#meBox")).vis);
  await A.fill("#hubChatInput", "Hallo vom Hub"); await A.press("#hubChatInput", "Enter");
  ok("a message typed in the sidebar reaches the other player's game chat", !!(await until(async () => /Hallo vom Hub/.test(await bf.evaluate(() => document.querySelector("#chatLog").textContent).catch(() => "")), 8000)));
  ok("and shows up in the sidebar itself", !!(await until(async () => /Hallo vom Hub/.test(await A.innerText("#hubChat")), 8000)));
  await bf.evaluate(() => { const f = document.querySelector("#chat form[data-chat]"); f.querySelector("input").value = "Antwort vom Handy"; f.dispatchEvent(new Event("submit", { cancelable: true })); });
  ok("a message from the other player arrives in the sidebar chat", !!(await until(async () => /Antwort vom Handy/.test(await A.innerText("#hubChat")), 8000)));
  await A.click('#sbMe [data-sb-close]'); await sleep(1300); // the chat takes one message a second
  await bf.evaluate(() => { const f = document.querySelector("#chat form[data-chat]"); f.querySelector("input").value = "Noch eine"; f.dispatchEvent(new Event("submit", { cancelable: true })); });
  ok("with the sidebar closed the tab counts the new message", !!(await until(async () => (await A.$eval("#tabMe .bdg", (e) => (e.hidden ? "" : e.textContent))) === "1", 8000)));
  await A.click("#tabMe"); await sleep(300);
  ok("opening it reads the message (the count goes)", await A.$eval("#tabMe", (e) => e.hidden) && (await A.$eval("#tabMe .bdg", (e) => e.hidden)));
  await A.click('#meTabs [data-v="me"]'); await sleep(200);
  ok("the Du tab switches back to the profile and the settings", (await box(A, "#meBox")).vis && !(await box(A, "#chatBox")).vis);
  // what is changed in the sidebar has to reach the running game at once
  const root = () => af.evaluate(() => ({ t: document.documentElement.dataset.table, k: document.documentElement.dataset.contrast, cb: document.documentElement.dataset.cb, m: document.documentElement.dataset.motion, s: window.Spieleabend.sounds.isOn() }));
  const flip = (id) => A.evaluate((i) => document.querySelector(i).click(), id);
  await A.click('#tables [data-t="ocean"]'); ok("a design chosen in the sidebar shows in the running game", !!(await until(async () => (await root()).t === "ocean", 3000)), JSON.stringify(await root()));
  await A.click('#tables [data-t="light"]'); ok("and the next one too", !!(await until(async () => (await root()).t === "light", 3000)));
  for (const i of ["#pfContrast", "#pfCb", "#pfCalm", "#pfSound"]) await flip(i);
  ok("contrast, colour-blind mode, less motion and sound as well", !!(await until(async () => { const r = await root(); return r.k === "high" && r.cb === "on" && r.m === "off" && r.s === false; }, 3000)), JSON.stringify(await root()));
  for (const i of ["#pfContrast", "#pfCb", "#pfCalm", "#pfSound"]) await flip(i);
  ok("and back", !!(await until(async () => { const r = await root(); return !r.k && !r.cb && !r.m && r.s === true; }, 3000)), JSON.stringify(await root()));
  await A.click('#meTabs [data-v="chat"]'); await A.click('#sbMe [data-sb-close]'); await sleep(200);
  // ready in the waiting room shows up in the party list
  const tick = () => A.$$eval("#sbParty .pmembers li.you .tag.ok", (x) => x.length);
  await A.click("#tabParty"); await sleep(300);
  const t0 = await tick();
  await af.evaluate(() => document.querySelector("#readyBtn").click());
  ok("'Bereit' in the waiting room changes the mark in the party list", !!(await until(async () => (await tick()) !== t0, 6000)), String(t0));
  await af.evaluate(() => document.querySelector("#readyBtn").click());
  ok("and back", !!(await until(async () => (await tick()) === t0, 6000)));
  await A.click('#sbParty [data-sb-close]'); await sleep(400);
  ok("closing it gives the width back", (await box(A, "#gameFrame")).w >= 1990);
  ok("the game inside the frame still runs after resizing", !!(await A.frames().find((f) => /\/g\/viergewinnt\//.test(f.url()))));
  await goHome(A); await sleep(500);
  ok("back to the overview the sidebars come back as the person had them (party open, there was a choice)", !(await A.$("#gameFrame")) && (await box(A, "#browse")).vis && (await box(A, "#sbMe")).vis);

  // ===== medium screen: the sidebars slide over the page
  const M = await mk(1100, 800, "medium");
  await M.goto(BASE + "/"); await M.fill("#myName", "Mia"); await M.press("#myName", "Enter"); await M.waitForTimeout(1200);
  ok("medium: both are closed, their tabs are at the edges", !(await box(M, "#sbParty")).vis && (await box(M, "#tabParty")).vis && (await box(M, "#tabMe")).vis);
  await M.click("#tabMe"); await sleep(500);
  ok("medium: a sidebar slides in over the page with a backdrop", (await box(M, "#sbMe")).vis && (await box(M, "#sbBack")).vis);
  await M.keyboard.press("Escape"); await sleep(500);
  ok("medium: Escape closes it", !(await box(M, "#sbMe")).vis && !(await box(M, "#sbBack")).vis);
  await M.click("#tabParty"); await sleep(400); await M.mouse.click(700, 400); await sleep(500);
  ok("medium: a click on the backdrop closes it", !(await box(M, "#sbParty")).vis);

  await A.click('[data-p="leave"]').catch(() => {}); await B.click('[data-p="leave"]').catch(() => {});
  ok("no browser errors", errors.length === 0, errors.slice(0, 4).join(" | "));
  console.log(steps.join("\n")); await b.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e); process.exit(2); });
