// What happens on a phone, as far as a browser can simulate it: touch device, a lost connection, a frozen tab (a locked phone),
// the back button, turning the device. Two phones in one party and one game.
"use strict";
const { chromium, devices } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:18000").replace(/\/$/, "");
const steps = [], errors = []; let failed = 0;
const ok = (n, c, x) => { steps.push((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 200) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ } if (Date.now() - t > ms) return null; await sleep(step); } }

// the game's own way home: a message from the frame that closes it (run inside the frame, the page's CSP allows no eval)
const goHome = async (p) => { const f = p.frames().find((x) => x.parentFrame() && /\/g\//.test(x.url())); if (f) await f.evaluate(() => { parent.postMessage({ sa: "home" }, location.origin); }); };

(async () => {
  const b = await chromium.launch();
  const mk = async (n, device) => {
    const ctx = await b.newContext({ ...devices[device] }), p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${n}: ${e.message}`));
    return { n, ctx, p, cdp: await ctx.newCDPSession(p) };
  };
  const A = await mk("Anna", "iPhone 13"), B = await mk("Ben", "Pixel 7");
  const fr = (u) => u.p.frames().find((f) => f !== u.p.mainFrame() && /\/g\//.test(f.url()));
  const fpath = (u) => { const f = fr(u); return f ? new URL(f.url()).pathname : null; };
  const tap = (u, sel) => u.p.tap(sel);
  const lobbyNames = async (u) => { const f = fr(u); return f ? f.evaluate(() => [...document.querySelectorAll("#members > li")].map((li) => ({ n: li.querySelector(".nm").textContent, on: !li.classList.contains("gone") }))).catch(() => []) : []; };
  const both = async () => { const l = await lobbyNames(A); return l.length === 2 && l.every((x) => x.on); };

  await A.p.goto(BASE + "/"); await A.p.fill("#myName", "Anna"); await A.p.press("#myName", "Enter"); await tap(A, '[data-p="create"]');
  const code = await until(() => A.p.$eval(".pcode", (e) => e.textContent.trim()).then((c) => /^[A-Z]{6}$/.test(c) && c));
  ok("a phone creates a party by touch", !!code);
  await B.p.goto(`${BASE}/?party=${code}`); await B.p.fill("#myName", "Ben"); await B.p.press("#myName", "Enter"); await B.p.fill("#partyCode", code); await B.p.press("#partyCode", "Enter");
  ok("a second phone joins with the invitation link", !!(await until(() => B.p.$(".pcode"))));
  await until(() => A.p.$$eval(".pmembers li", (l) => l.length === 2));
  await A.p.evaluate(() => document.querySelector('[data-launch="maedn"]').click());
  ok("both phones land in the game's waiting room", !!(await until(async () => fpath(A) === "/g/maedn/" && fpath(B) === "/g/maedn/" && (await both()), 20000)));

  // --- the connection is lost for a while (lift, tunnel, WLAN change) and comes back
  await B.ctx.setOffline(true); await sleep(12000); // (the emulation does not always cut an open socket, so only the recovery is checked)
  await B.ctx.setOffline(false);
  ok("when the connection is back Ben is in the same room again", !!(await until(both, 40000)), JSON.stringify(await lobbyNames(A)));
  ok("Ben's frame is still the game", fpath(B) === "/g/maedn/");

  // --- a locked phone: the tab is frozen for a while (timers and sockets stop) and wakes up again
  await B.cdp.send("Page.enable"); await B.cdp.send("Page.setWebLifecycleState", { state: "frozen" });
  await sleep(20000);
  await B.cdp.send("Page.setWebLifecycleState", { state: "active" });
  await B.p.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); }).catch(() => {});
  ok("after a frozen tab (locked phone) Ben is back in the room", !!(await until(both, 40000)), JSON.stringify(await lobbyNames(A)));
  ok("and the party page knows he is back", !!(await until(() => A.p.$$eval(".pmembers li .dot", (d) => d.length === 2 && d.every((x) => !x.classList.contains("off"))), 20000)));

  // --- the phone's back button closes the game view, not the party
  await B.p.goBack();
  ok("the back button closes the game and keeps the party", !!(await until(async () => !(await B.p.$("#gameFrame")) && !!(await B.p.$(".pcode")), 8000)));
  ok("the way back into the same game is offered", !!(await until(() => B.p.$('[data-p="resume"]'), 8000)));
  await tap(B, '[data-p="resume"]');
  ok("and brings Ben back into the same room", !!(await until(async () => fpath(B) === "/g/maedn/" && (await both()), 20000)));

  // --- turning the device
  await B.p.setViewportSize({ width: 844, height: 390 }); await sleep(800);
  await A.p.setViewportSize({ width: 844, height: 390 }); await sleep(800);
  ok("landscape: the waiting room is still there and usable", (await lobbyNames(A)).length === 2 && (await fr(B).evaluate(() => { const r = document.querySelector("#readyBtn"); if (!r) return false; const q = r.getBoundingClientRect(); return q.width > 0; })));
  await B.p.setViewportSize({ width: 390, height: 844 }); await A.p.setViewportSize({ width: 390, height: 844 });

  await goHome(A.p);
  await goHome(B.p);
  await A.p.click('[data-p="leave"]').catch(() => {}); await B.p.click('[data-p="leave"]').catch(() => {});
  ok("no browser errors", errors.length === 0, errors.slice(0, 4).join(" | "));
  console.log(steps.join("\n")); await b.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(steps.join("\n")); console.error("CRASH", e); process.exit(2); });
