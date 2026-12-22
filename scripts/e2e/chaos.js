// Restarts in the middle of a party: the game server, then the hub itself. Needs the host to answer the requests
// this script writes into /ctl (see chaos-driver in scripts/e2e/run-chaos).
"use strict";
const { chromium } = require("playwright"), fs = require("fs");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const steps = []; let failed = 0; const errors = [];
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) {} if (Date.now() - t > ms) return null; await sleep(200); } }
async function host(what) { fs.writeFileSync(`/ctl/${what}.req`, "1"); await until(() => fs.existsSync(`/ctl/${what}.done`), 120000); await sleep(500); }
// the game's own way home: a message from the frame that closes it (run inside the frame, the page's CSP allows no eval)
const goHome = async (p) => { const f = p.frames().find((x) => x.parentFrame() && /\/g\//.test(x.url())); if (f) await f.evaluate(() => { parent.postMessage({ sa: "home" }, location.origin); }); };

(async () => {
  const b = await chromium.launch();
  const mk = async (n) => { const p = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage(); p.on("pageerror", (e) => errors.push(n + ": " + e.message)); return p; };
  const A = await mk("A"), B = await mk("B");
  const fr = (p) => p.frames().find((f) => f !== p.mainFrame() && /\/g\//.test(f.url()));
  const txt = async (p) => { const f = fr(p); return f ? f.evaluate(() => document.body.innerText).catch(() => "") : ""; };
  await A.goto(BASE + "/"); await A.fill("#myName", "Anna"); await A.press("#myName", "Enter"); await A.click('[data-p="create"]');
  const code = await until(() => A.$eval(".pcode", (e) => e.textContent.trim()));
  await B.goto(`${BASE}/?party=${code}`); await B.fill("#myName", "Ben"); await B.press("#myName", "Enter"); await B.fill("#partyCode", code); await B.press("#partyCode", "Enter");
  await until(() => A.$$eval(".pmembers li", (l) => l.length === 2));
  await A.evaluate(() => document.querySelector('[data-launch="viergewinnt"]').click());
  ok("both in the game lobby", !!(await until(async () => /Anna/.test(await txt(A)) && /Ben/.test(await txt(B)) && /Anna/.test(await txt(B)))));

  await host("restart-game");
  ok("after a game server restart both are back in the same room", !!(await until(async () => { const a = await txt(A), c = await txt(B); return /Anna/.test(a) && /Ben/.test(a) && /Anna/.test(c) && /Ben/.test(c); }, 30000)));
  ok("party still intact", await A.$$eval(".pmembers li", (l) => l.length) === 2);

  await host("restart-hub");
  ok("after a hub restart the party is still there for both", !!(await until(async () => (await A.$$eval(".pmembers li", (l) => l.length)) === 2 && (await B.$$eval(".pmembers li", (l) => l.length)) === 2, 30000)));
  await goHome(A);
  await A.evaluate(() => document.querySelector('[data-launch="maedn"]').click());
  ok("the host can still launch after the restart; B follows", !!(await until(() => fr(B) && /\/g\/maedn\//.test(fr(B).url()), 20000)), fr(B) && fr(B).url());
  await goHome(A);
  await A.click('[data-p="leave"]').catch(() => {}); await B.click('[data-p="leave"]').catch(() => {});
  ok("no page errors", errors.length === 0, errors.slice(0, 4).join(" | "));
  console.log(steps.join("\n")); await b.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e); process.exit(2); });
