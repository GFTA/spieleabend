// Every game of the hub: loads under /g/<id>/, no script errors, assets and /info relative to the game, WebSocket connects.
"use strict";
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "https://games.cool-kidz.net").replace(/\/$/, "");
(async () => {
  const games = await (await fetch(BASE + "/games.json")).json();
  const b = await chromium.launch(); let bad = 0;
  for (const g of games) {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }), p = await ctx.newPage(), errs = [];
    p.on("pageerror", (e) => errs.push("pageerror " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|favicon/.test(m.text())) errs.push("console " + m.text().slice(0, 120)); });
    p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(BASE) && !/favicon/.test(r.url())) errs.push(`${r.status()} ${r.url().replace(BASE, "")}`); });
    try {
      await p.goto(BASE + g.url + "?sp=1&name=Smoke", { waitUntil: "load", timeout: 20000 }); await p.waitForTimeout(800);
      const info = await p.evaluate(async () => { const j = await (await fetch("info")).json(); return Object.keys(j).find((k) => j[k] === true); });
      const ws = await p.evaluate(() => new Promise((r) => { const w = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + location.pathname + "ws"); w.onopen = () => { w.close(); r(true); }; w.onerror = () => r(false); setTimeout(() => r(false), 5000); }));
      const home = await p.$$eval("[data-start-link]", (l) => l.map((a) => new URL(a.href).pathname));
      const sw = await p.evaluate(() => navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then((r) => r.map((x) => new URL(x.scope).pathname)) : []);
      const fine = info && ws && !errs.length && home.every((h) => h === "/" || h === "/profile.html") && sw.every((s) => s === g.url);
      if (!fine) bad++;
      console.log((fine ? "ok   " : "FAIL ") + g.id.padEnd(18) + (fine ? "" : JSON.stringify({ info, ws, errs: errs.slice(0, 3), home, sw })));
    } catch (e) { bad++; console.log("FAIL " + g.id + " " + e.message.split("\n")[0]); }
    await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
