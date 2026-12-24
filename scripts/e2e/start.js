// The start screen and the waiting room of the games (one view, StartView in shared/room-ui.js): friends button -> party -> waiting room, ready
// rings, away, a nudge, handing the host over, settings that come back in the next party, kick (may return) and ban (stays out).
//   scripts/e2e/run start.js      SHOTS=<folder> keeps screenshots
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:18000", SHOTS = process.env.SHOTS || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000) { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch (e) { /* not yet */ } await sleep(150); } return v; }
let bad = 0; const ok = (name, v, extra) => { if (!v) bad++; console.log(`${v ? "ok  " : "FAIL"} ${name}${v || !extra ? "" : "  " + extra}`); };
(async () => {
  const browser = await chromium.launch(), errs = [];
  const user = async (name, w, h) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }), p = await c.newPage();
    p.on("pageerror", (e) => errs.push(name + ": " + e.message));
    return { name, p, c };
  };
  const fr = (u, id) => u.p.frames().find((f) => new RegExp(`/g/${id || "[a-z0-9]+"}/`).test(f.url()));
  const q = (u, sel, js) => fr(u).evaluate(([s, j]) => { const e = document.querySelector(s); return new Function("e", "return " + j)(e); }, [sel, js]);
  const shot = async (u, n) => { if (SHOTS) { await sleep(500); await u.p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const A = await user("Anna", 2000, 1020), B = await user("Ben", 390, 844), C = await user("Cleo", 390, 844);
  const seat = (u, name) => q(u, "#members", `[...e.children].map((l) => [l.querySelector(".nm").title, l.className, l.querySelector(".sk-crown,.crown") ? 1 : 0]).find((x) => x[0] === "${name}")`);
  const seatIs = (u, name, rx) => until(async () => { const s = await seat(u, name); return s && rx.test(s[1]); });
  const tap = async (u, name) => { await fr(u).click(`#members .nm[title="${name}"]`); await sleep(250); };

  // ===== alone on a game's start screen, then "Mit Freunden": party and waiting room in one go
  await A.p.goto(BASE); await A.p.fill("#myName", "Anna"); await A.p.press("#myName", "Enter"); await sleep(400);
  await A.p.evaluate(() => { const a = document.querySelector('a[href*="/g/scribble/"], [data-solo="scribble"]'); if (a) a.click(); });
  ok("the game opens on its start screen", !!(await until(() => q(A, "#startLocal", "!!e && e.offsetParent !== null"))));
  await fr(A).click("#oppMore"); await fr(A).click("#oppMore");
  ok("+ adds computers with their names", (await q(A, "#homeSeats", "e.innerText")).includes("Rudi") && (await q(A, "#homeSeats", "e.children.length")) === 4);
  await shot(A, "home-pc");
  await fr(A).click("#friendsBtn"); await shot(A, "friends-pc"); await fr(A).click("#friendsNew");
  ok("'Party erstellen' leads into this game's waiting room", !!(await until(() => q(A, "#startOnline", "!!e && e.offsetParent !== null"), 20000)));
  const code = await until(() => A.p.evaluate(() => { const c = document.querySelector(".pcode"); return c && c.textContent.trim(); }));
  ok("the party has a code", /^[A-Z]{6}$/.test(code || ""));
  const join = async (u) => { await u.p.goto(`${BASE}/?party=${code}`); await u.p.fill("#myName", u.name); await u.p.press("#myName", "Enter"); await u.p.fill("#partyCode", code); await u.p.press("#partyCode", "Enter"); };
  await join(B); await join(C);
  ok("everybody sees everybody", !!(await until(async () => (await q(C, "#members", "e.children.length")) === 3 && (await q(A, "#members", "e.children.length")) === 3, 20000)));
  ok("the host wears the crown", ((await seat(B, "Anna")) || [])[2] === 1);

  // ===== ready, not ready
  ok("not ready: dashed ring", await seatIs(A, "Ben", /wait/));
  await fr(B).click("#readyBtn");
  ok("ready: green ring for everybody", (await seatIs(A, "Ben", /ready/)) && (await seatIs(C, "Ben", /ready/)));
  await fr(A).click("#addBot"); ok("the host adds a computer", !!(await until(async () => (await q(B, "#members", "e.children.length")) === 4)));
  await fr(A).click("#lessBot"); ok("and takes it out again", !!(await until(async () => (await q(B, "#members", "e.children.length")) === 3)));
  ok("a guest has no - and +", (await q(B, "#addBot", 'getComputedStyle(e).visibility')) === "hidden");

  // ===== away
  await fr(C).evaluate(() => { const t = Date.now; Date.now = () => t() + 6 * 60000; });
  ok("nothing touched for five minutes: grey for the others", await seatIs(A, "Cleo", /away/));
  await shot(A, "lobby-pc"); await shot(B, "lobby-guest");
  await C.p.mouse.move(100, 300); await C.p.mouse.move(120, 320);
  ok("back at the first touch", !!(await until(async () => !/away/.test((await seat(A, "Cleo"))[1]))));

  // ===== a tap on a person
  await tap(B, "Cleo"); ok("a guest may nudge, not kick", /Anstupsen/.test(await q(B, "#memberActs", "e.innerText")) && !/Kicken/.test(await q(B, "#memberActs", "e.innerText")));
  await fr(B).click('[data-act="poke"]');
  ok("the nudge arrives", !!(await until(() => fr(C).evaluate(() => /Ben stupst dich an/.test(document.body.innerText)), 5000)));
  await tap(A, "Ben"); await shot(A, "member-pc");
  ok("the host has all actions", /Anstupsen[\s\S]*Profil[\s\S]*Host[\s\S]*Kicken[\s\S]*Bannen/.test(await q(A, "#memberActs", "e.innerText")));
  await fr(A).click("#memberSheet [data-stclose]");

  // ===== settings: a slider, remembered for the next party of this host
  await fr(A).click("#lobbyRulesBtn"); await sleep(300);
  await fr(A).evaluate(() => { const r = document.querySelector("#timeOnline + .stctl input"); r.value = 5; r.dispatchEvent(new Event("input")); r.dispatchEvent(new Event("change")); });
  await fr(A).click('#roundsOnline + .stctl [data-d="1"]');
  ok("a slider and a stepper change the settings for everybody", !!(await until(async () => /4 Runden · 120 s/.test(await q(B, "#lobbySum", "e.textContent")))), await q(B, "#lobbySum", "e.textContent"));
  await shot(A, "rules-pc"); await fr(A).click("#lobbyRules [data-stclose]");
  await fr(B).click("#lobbyRulesBtn"); await sleep(300); ok("a guest reads them but cannot change them", await fr(B).evaluate(() => [...document.querySelectorAll("#lobbyRules .stset button:not([hidden]), #lobbyRules input")].every((x) => x.disabled)));
  await shot(B, "rules-guest"); await fr(B).click("#lobbyRules [data-stclose]");

  // ===== start, watch, back
  await fr(A).click("#startOnline");
  ok("the game starts with who is ready", !!(await until(() => q(B, "#game", "!e.hidden"))));
  ok("who was not ready can watch", !!(await until(() => q(C, "#watchBtn", "e.offsetParent !== null"))));
  ok("and sees who plays", /Gerade spielen: Anna, Ben/.test(await q(C, "#lobbyHint", "e.textContent"))); await shot(C, "lobby-running");
  await fr(A).evaluate(() => { document.querySelector("#menuBtn").click(); const b = [...document.querySelectorAll("#menuActions button")].find((x) => /beenden/.test(x.textContent)); b.click(); b.click(); });
  await until(() => q(A, "#lobby", "!e.hidden")); await fr(A).evaluate(() => { const o = document.querySelector("#earlyOk"); if (o) o.click(); });

  // ===== hand the host over: the whole party follows
  await tap(A, "Ben"); await fr(A).click('[data-act="host"]'); await sleep(200); await fr(A).click('[data-act="host"]');
  ok("Ben is the host now", !!(await until(async () => (await seat(C, "Ben"))[2] === 1 && await q(B, "#startOnline", "e.offsetParent !== null"))));
  ok("also in the party", !!(await until(() => B.p.evaluate(() => !!document.querySelector("[data-launch]")), 15000)));
  await tap(B, "Anna"); await fr(B).click('[data-act="host"]'); await sleep(200); await fr(B).click('[data-act="host"]');
  ok("and hands it back", !!(await until(() => A.p.evaluate(() => !!document.querySelector("[data-launch]")), 15000)));
  await sleep(4500);

  // ===== a new room: the settings are still there
  await A.p.evaluate(() => document.querySelector('[data-launch="uno"]').click());
  await until(() => fr(A, "uno") && fr(A, "uno").evaluate(() => !!document.querySelector("#members li")), 15000); await sleep(1500);
  await A.p.evaluate(() => document.querySelector('[data-launch="scribble"]').click());
  await until(() => fr(A, "scribble") && fr(A, "scribble").evaluate(() => !!document.querySelector("#members li")), 15000);
  ok("the next room starts with the last settings", !!(await until(async () => /4 Runden · 120 s/.test(await q(A, "#lobbySum", "e.textContent")))), await q(A, "#lobbySum", "e.textContent"));
  await fr(A).click("#lobbyRulesBtn"); await fr(A).click("#lobbyRulesReset"); await fr(A).click("#lobbyRules [data-stclose]");
  ok("'Zurücksetzen' brings the normal ones back", !!(await until(async () => /3 Runden · 80 s/.test(await q(A, "#lobbySum", "e.textContent")))));

  // ===== kick: may come back; ban: may not, until it is lifted
  await until(async () => (await q(A, "#members", "e.children.length")) === 3, 15000);
  await tap(A, "Ben"); await fr(A).click('[data-act="kick"]'); await sleep(200); await fr(A).click('[data-act="kick"]');
  ok("kicked", !!(await until(async () => (await q(A, "#members", "e.children.length")) === 2)));
  await until(() => B.p.$('#gameFail [data-f="retry"]')).then((b) => b && b.click()).catch(() => {});
  if (!(await until(async () => (await q(A, "#members", "e.children.length")) === 3, 6000))) await B.p.reload();
  ok("a kicked person may come back at once", !!(await until(async () => (await q(A, "#members", "e.children.length")) === 3, 15000)));
  await tap(A, "Cleo"); await fr(A).click('[data-act="ban"]'); await sleep(200); await fr(A).click('[data-act="ban"]');
  ok("banned: out of the room and the party", !!(await until(() => C.p.evaluate(() => !document.querySelector(".pcode")), 15000)));
  await C.p.goto(`${BASE}/?party=${code}`); await sleep(400); await C.p.fill("#partyCode", code); await C.p.press("#partyCode", "Enter");
  ok("and cannot join again", !!(await until(() => C.p.evaluate(() => /ausgeschlossen/.test(document.querySelector("#partyErr").textContent)))));
  await fr(A).click("#inviteBtn"); await sleep(500); await shot(A, "invite-pc"); await fr(A).click("[data-unban]"); await sleep(5500);
  await fr(A).click("#shareClose"); await C.p.fill("#partyCode", code); await C.p.press("#partyCode", "Enter");
  ok("lifted: Cleo is back", !!(await until(async () => (await q(A, "#members", "e.children.length")) === 3, 15000)));
  ok("no script errors", !errs.length, errs.join(" | "));
  for (const u of [C, B, A]) await u.p.evaluate(() => { const b = document.querySelector('[data-p="leave"]'); if (b) b.click(); }).catch(() => {});
  await sleep(500); await browser.close(); console.log(bad ? `${bad} failed` : "all good"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
