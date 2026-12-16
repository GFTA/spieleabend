// "Nobody ends up outside the game": every way a member can arrive (late, mid-game, full room, broken seat, reload,
// closed on purpose) must end in a seat or in an honest explanation, never in an empty start screen.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "https://games.cool-kidz.net").replace(/\/$/, "");
const steps = [], errors = []; let failed = 0;
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 200) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

(async () => {
  const b = await chromium.launch(), users = [];
  const mk = async (name, setup) => {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }), p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    const u = { name, p, ctx };
    users.push(u);
    return u;
  };
  const frameOf = (u) => u.p.frames().find((f) => f !== u.p.mainFrame() && /\/g\//.test(f.url()));
  const fpath = (u) => { const f = frameOf(u); return f ? new URL(f.url()).pathname : null; };
  const ftext = async (u) => { const f = frameOf(u); return f ? await f.evaluate(() => document.body.innerText).catch(() => "") : ""; };
  const members = (u) => u.p.$$eval(".pmembers li", (l) => l.length).catch(() => 0);
  const create = async (u) => { await u.p.goto(BASE + "/"); await u.p.fill("#myName", u.name); await u.p.click('[data-p="create"]'); return until(() => u.p.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{4}$/.test(c) && c)); };
  const join = async (u, code) => { await u.p.goto(`${BASE}/?party=${code}`); await u.p.fill("#myName", u.name); await u.p.fill("#partyCode", code); await u.p.press("#partyCode", "Enter"); return until(() => u.p.$(".pcode")); };
  const launch = (u, id) => u.p.evaluate((i) => document.querySelector(`[data-launch="${i}"]`).click(), id);
  const closeFrame = (u) => u.p.evaluate(() => document.querySelector("#gameBack") && document.querySelector("#gameBack").click());
  const leave = async (u) => { await closeFrame(u).catch(() => {}); await u.p.click('[data-p="leave"]').catch(() => {}); };

  // ===== 1. somebody joins right after the launch, before the game has started: seat, not "watching"
  const A = await mk("Anna"), B = await mk("Ben"), C = await mk("Cem");
  const code = await create(A); await join(B, code);
  await A.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}); await B.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});
  await until(async () => (await members(A)) === 2);
  await launch(A, "maedn");
  await until(() => fpath(A) === "/g/maedn/" && fpath(B) === "/g/maedn/", 15000);
  await join(C, code);
  await sleep(3500);
  ok("1: a late member is brought into the game by himself (no menu step)", !!(await until(() => fpath(C) === "/g/maedn/", 20000)), String(fpath(C)));
  ok("1: the waiting room lists all three", !!(await until(async () => { const t = await ftext(A); return /Anna/.test(t) && /Ben/.test(t) && /Cem/.test(t); }, 15000)));
  const ct = await ftext(C);
  ok("1: the late member is a player, not a spectator", !/schaust zu|Zuschauer/i.test(ct), ct.replace(/\s+/g, " ").slice(0, 120));
  ok("1: the hub explains nothing is missing (no 'Platz wird geholt' left)", !!(await until(async () => !/Platz im Spiel wird geholt/.test(await C.p.innerText("#party").catch(() => "")), 8000)));

  // ===== 2. somebody joins while the game is running: a seat for the next round, honest text, still in the frame
  await frameOf(A).evaluate(() => document.querySelector("#startOnline") && document.querySelector("#startOnline").click());
  await sleep(2000);
  const D = await mk("Dora");
  await join(D, code); await D.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});
  ok("2: a member joining a running game and getting ready is pulled in", !!(await until(() => fpath(D) === "/g/maedn/", 20000)), String(fpath(D)));
  const dtxt = await D.p.innerText("#party").catch(() => "");
  ok("2: and the party page says what happens (next round / playing)", !!(await until(async () => /nächsten Runde|Zurück ins Spiel|Läuft gerade/.test(await D.p.innerText("#party").catch(() => "")), 8000)), dtxt.slice(0, 100));

  // ===== 3. a seat that does not work is repaired: the first load gets a wrong secret, the hub fetches a fresh one
  const E = await mk("Emil"); let broke = 0;
  // the first time a game page opens with a seat secret, the secret is spoiled before the page reads it (a stale/wrong seat)
  await E.ctx.addInitScript(() => { try { if (/^\/g\//.test(location.pathname) && /[?&]ps=/.test(location.search) && !localStorage.getItem("t.broke")) { localStorage.setItem("t.broke", "1"); history.replaceState(null, "", location.pathname + location.search.replace(/ps=[^&]*/, "ps=kaputt-kaputt")); } } catch (e) { /* frames without storage */ } });
  E.p.on("framenavigated", (f) => { if (f.parentFrame() && /\/g\/maedn\/\?.*ps=/.test(f.url())) broke++; });
  await join(E, code); await E.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});
  const inRoom = (u, who) => u.p.$$eval(".pmembers li", (l, n) => l.some((li) => li.textContent.includes(n) && li.querySelector(".tag.loc-lobby, .tag.loc-game")), who).catch(() => false);
  const fixed = await until(async () => fpath(E) === "/g/maedn/" && (await inRoom(A, "Emil")), 30000);
  ok("3: a broken seat is repaired automatically (the game server sees Emil in the room)", !!fixed, String(fpath(E)) + " loads=" + broke + " frame=" + (await ftext(E)).replace(/\s+/g, " ").slice(0, 100));
  ok("3: the repair needed a second load of the game", broke >= 2, "loads=" + broke);

  // ===== 4. a reload of the hub tab goes straight back into the game
  await D.p.reload();
  ok("4: reload returns into the game frame by itself", !!(await until(() => fpath(D) === "/g/maedn/", 20000)), String(fpath(D)));

  // ===== 5. leaving the game on purpose is respected: no dragging back by the next update
  await closeFrame(D);
  await sleep(500);
  await B.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}).catch(() => {}); await sleep(1500);
  ok("5: a frame closed on purpose stays closed after the next party update", !(await D.p.$("#gameFrame")));

  for (const u of users) await leave(u).catch(() => {});
  await sleep(500);

  // ===== 6. a full room: the member without a seat watches (or waits) and is told why; the room is never entered by name clash
  const F = await mk("Finn"), G = await mk("Gita"), H = await mk("Hugo");
  const code2 = await create(F); await join(G, code2); await join(H, code2);
  await F.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}); await G.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}); await H.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});
  await until(async () => (await members(F)) === 3);
  await launch(F, "viergewinnt"); // two seats
  ok("6: the two seated players are in the game", !!(await until(() => fpath(F) === "/g/viergewinnt/" && fpath(G) === "/g/viergewinnt/", 20000)));
  const ht = await until(async () => { const t = await H.p.innerText("#party").catch(() => ""); return /voll|schaust zu|Zuschauen|ohne Platz/.test(t) && t; }, 15000);
  ok("6: the third member is told the room is full (not 'unknown')", !!ht, String(ht).replace(/\s+/g, " ").slice(0, 160));
  await leave(F); await leave(G); await leave(H);


  // ===== 7. nothing starts by itself when everybody is ready: only the host's "Starten" does, with the ready players
  const I = await mk("Ida"), J = await mk("Jan"), K = await mk("Kai");
  const code3 = await create(I); await join(J, code3); await join(K, code3);
  await until(async () => (await members(I)) === 3);
  ok("7: the start button counts who comes along", !!(await until(async () => /\(3\)/.test(await I.p.$eval('[data-launch="maedn"]', (e) => e.textContent).catch(() => "")), 8000)));
  await launch(I, "maedn");
  ok("7: all three are pulled in", !!(await until(() => fpath(I) === "/g/maedn/" && fpath(J) === "/g/maedn/" && fpath(K) === "/g/maedn/", 20000)));
  await sleep(2500);
  const lobbyShown = (u) => frameOf(u).evaluate(() => { const l = document.querySelector("#lobby"); return !!l && !l.hidden && getComputedStyle(l).display !== "none"; }).catch(() => false);
  await frameOf(J).evaluate(() => { const b = document.querySelector("#readyBtn"); if (b && !/✓/.test(b.textContent)) b.click(); });
  await sleep(4000);
  ok("7: everybody in the room is ready and the game does NOT start by itself", await lobbyShown(I), "lobby visible=" + (await lobbyShown(I)));
  await frameOf(I).evaluate(() => document.querySelector("#startOnline").click());
  ok("7: the host's Starten starts it", !!(await until(async () => !(await lobbyShown(I)) && !(await lobbyShown(J)), 10000)));
  ok("7: a non-host cannot start", await frameOf(J).evaluate(() => { const s = document.querySelector("#startOnline"); return !s || s.hidden || s.offsetParent === null; }).catch(() => true));
  ok("7: Kai (not ready) waits in the room and can get ready for the next round", await frameOf(K).evaluate(() => { const b = document.querySelector("#readyBtn"); return !!b && !b.hidden; }).catch(() => false));
  await leave(I); await leave(J); await leave(K);


  // ===== 8. after a game everybody goes back to the waiting room; no rematch vote; the host starts again from there
  const L = await mk("Lea"), M = await mk("Max");
  const code4 = await create(L); await join(M, code4);
  await L.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}); await M.p.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});
  await until(async () => (await members(L)) === 2);
  await launch(L, "maedn");
  await until(() => fpath(L) === "/g/maedn/" && fpath(M) === "/g/maedn/", 20000);
  await until(async () => /Max/.test(await ftext(L)), 10000);
  await frameOf(M).evaluate(() => { const b = document.querySelector("#readyBtn"); if (b && !/✓/.test(b.textContent)) b.click(); });
  await until(async () => (await frameOf(L).evaluate(() => { const s = document.querySelector("#startOnline"); return !!s && !s.disabled; }).catch(() => false)), 10000);
  await frameOf(L).evaluate(() => document.querySelector("#startOnline").click());
  await until(async () => !(await frameOf(L).evaluate(() => { const l = document.querySelector("#lobby"); return !!l && !l.hidden && getComputedStyle(l).display !== "none"; })), 10000);
  // Max gives up (through a second connection of his own), which ends the game
  await frameOf(M).evaluate(() => new Promise((res) => {
    const st = JSON.parse(localStorage.getItem("maedn.online") || "null"); if (!st) return res(false);
    const w = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + location.pathname + "ws");
    w.onopen = () => { w.send(JSON.stringify({ t: "resume", code: st.code, secret: st.secret })); setTimeout(() => { w.send(JSON.stringify({ t: "act", a: { t: "giveup" } })); setTimeout(() => { w.close(); res(true); }, 500); }, 400); };
  }));
  const vis = (u, sel) => frameOf(u).evaluate((q) => { const e = document.querySelector(q); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; }, sel).catch(() => false);
  ok("8: the result shows the way back to the waiting room", !!(await until(() => vis(L, "#reBack"), 15000)));
  ok("8: and offers no rematch", !(await vis(L, "#reBtn")) && !(await vis(M, "#reBtn")));
  await frameOf(L).evaluate(() => document.querySelector("#reBack").click());
  await frameOf(M).evaluate(() => document.querySelector("#reBack").click());
  const lobbyBack = (u) => frameOf(u).evaluate(() => { const l = document.querySelector("#lobby"); return !!l && !l.hidden && getComputedStyle(l).display !== "none"; }).catch(() => false);
  ok("8: both are in the waiting room again", !!(await until(async () => (await lobbyBack(L)) && (await lobbyBack(M)), 10000)));
  await frameOf(M).evaluate(() => { const b = document.querySelector("#readyBtn"); if (b && !/✓/.test(b.textContent)) b.click(); });
  await sleep(1500);
  ok("8: nothing started by itself", await lobbyBack(L));
  await frameOf(L).evaluate(() => document.querySelector("#startOnline").click());
  ok("8: the host starts the next game from the waiting room", !!(await until(async () => !(await lobbyBack(L)) && !(await lobbyBack(M)), 10000)));
  await leave(L); await leave(M);

  ok("no browser errors", errors.length === 0, errors.slice(0, 4).join(" | "));
  console.log(steps.join("\n")); await b.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e); process.exit(2); });
