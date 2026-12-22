// The end of a game in every game that can be ended quickly (somebody gives up): the result shows the way back to the waiting room
// (no rematch), both go back, nothing starts by itself, the host starts the next game from the waiting room.
// One party plays all of them one after the other. GAMES=a,b limits the list.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "https://games.cool-kidz.net").replace(/\/$/, "");
// games where giving up ends the whole game at once. Not in the list: hangman and sudoku (giving up only leaves the round, the others
// play on), schiffe and activity (a placing / preparation phase comes first), and the games without a give-up (catan, kniffel, uno, ...);
// they share the round-end code (RoomUI.roundEndFooter, checked by scripts/check-games) and the server's tests.
const ALL = ["maedn", "viergewinnt", "dame", "schach", "skipbo", "rummikub", "carcassonne", "machikoro"];
const LIST = process.env.GAMES ? process.env.GAMES.split(",") : ALL;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 200) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }
const errors = []; let bad = 0;

(async () => {
  const b = await chromium.launch();
  const mk = async (n) => { const p = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage(); p.on("pageerror", (e) => errors.push(`${n}: ${e.message}`)); return p; };
  const A = await mk("A"), B = await mk("B");
  const frame = (p) => p.frames().find((f) => f !== p.mainFrame() && /\/g\//.test(f.url()));
  await A.goto(BASE + "/"); await A.fill("#myName", "Anna"); await A.press("#myName", "Enter"); await A.click('[data-p="create"]');
  const code = await until(() => A.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{6}$/.test(c) && c));
  await B.goto(`${BASE}/?party=${code}`); await B.fill("#myName", "Ben"); await B.press("#myName", "Enter"); await B.fill("#partyCode", code); await B.press("#partyCode", "Enter");
  await until(() => A.$$eval(".pmembers li", (l) => l.length === 2));
  await A.click('[data-p="ready"]', { timeout: 200 }).catch(() => {}); await B.click('[data-p="ready"]', { timeout: 200 }).catch(() => {});

  const lobbyOn = (p) => { const f = frame(p); return f ? f.evaluate(() => { const l = document.querySelector("#lobby"); return !!l && !l.hidden && getComputedStyle(l).display !== "none"; }).catch(() => false) : false; };
  const vis = (p, sel) => { const f = frame(p); return f ? f.evaluate((q) => { const e = document.querySelector(q); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; }, sel).catch(() => false) : false; };
  const click = (p, sel) => frame(p).evaluate((q) => document.querySelector(q) && document.querySelector(q).click(), sel);

  for (const id of LIST) {
    const why = [];
    try {
      await A.evaluate(() => document.querySelector("#gameFrame") && document.querySelector("#gameFrame").contentWindow.eval("parent.postMessage({ sa: 'home' }, location.origin)"));
      await B.evaluate(() => document.querySelector("#gameFrame") && document.querySelector("#gameFrame").contentWindow.eval("parent.postMessage({ sa: 'home' }, location.origin)"));
      await sleep(300);
      await A.evaluate((i) => document.querySelector(`[data-launch="${i}"]`).click(), id);
      if (!(await until(() => frame(A) && frame(B) && /\/g\/[a-z0-9]+\//.test(frame(B).url()), 20000))) throw new Error("not in the game frame");
      if (!(await until(async () => (await lobbyOn(A)) && (await lobbyOn(B)), 15000))) throw new Error("no waiting room");
      await until(() => frame(A).evaluate(() => document.querySelectorAll("#members > li").length >= 2), 10000);
      await frame(B).evaluate(() => { const r = document.querySelector("#readyBtn"); if (r && !/✓/.test(r.textContent)) r.click(); });
      await until(() => frame(A).evaluate(() => { const s = document.querySelector("#startOnline"); return !!s && !s.disabled; }), 10000);
      await click(A, "#startOnline");
      if (!(await until(async () => !(await lobbyOn(A)) && !(await lobbyOn(B)), 15000))) throw new Error("game did not start");
      // Ben gives up through a second connection of his own
      const sent = await frame(B).evaluate(() => new Promise((res) => {
        const gid = location.pathname.split("/")[2], key = ({ uno: "passuno.online", viergewinnt: "vier.online" })[gid] || gid + ".online", st = key && JSON.parse(localStorage.getItem(key) || "null");
        if (!st || !st.secret) return res(false);
        const w = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + location.pathname + "ws");
        w.onopen = () => { w.send(JSON.stringify({ t: "resume", code: st.code, secret: st.secret })); setTimeout(() => { w.send(JSON.stringify({ t: "act", a: { t: "giveup" } })); setTimeout(() => { w.close(); res(true); }, 600); }, 500); };
      }));
      if (!sent) throw new Error("could not send giveup");
      if (!(await until(() => vis(A, "#reBack"), 15000))) { why.push("no way back on the result"); throw new Error("no way back on the result"); }
      if ((await vis(A, "#reBtn")) || (await vis(B, "#reBtn"))) why.push("a rematch button is shown");
      await click(A, "#reBack"); await click(B, "#reBack");
      if (!(await until(async () => (await lobbyOn(A)) && (await lobbyOn(B)), 10000))) throw new Error("not back in the waiting room");
      await frame(B).evaluate(() => { const r = document.querySelector("#readyBtn"); if (r && !/✓/.test(r.textContent)) r.click(); });
      await sleep(1500);
      if (!(await lobbyOn(A))) why.push("started by itself");
      await click(A, "#startOnline");
      if (!(await until(async () => !(await lobbyOn(A)) && !(await lobbyOn(B)), 10000))) why.push("host start from the waiting room did not start the game");
    } catch (e) { why.push(e.message); }
    if (why.length) bad++;
    console.log((why.length ? "FAIL " : "ok   ") + id.padEnd(14) + why.join("; "));
  }
  await A.evaluate(() => document.querySelector("#gameFrame") && document.querySelector("#gameFrame").contentWindow.eval("parent.postMessage({ sa: 'home' }, location.origin)"));
  await B.evaluate(() => document.querySelector("#gameFrame") && document.querySelector("#gameFrame").contentWindow.eval("parent.postMessage({ sa: 'home' }, location.origin)"));
  await A.click('[data-p="leave"]').catch(() => {}); await B.click('[data-p="leave"]').catch(() => {});
  if (errors.length) { bad++; console.log("FAIL browser errors: " + errors.slice(0, 4).join(" | ")); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
