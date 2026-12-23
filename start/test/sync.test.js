"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { createSync, SyncError } = require("../sync.js");

const shared = path.join(__dirname, "..", "..", "shared"), code = ["avatars.js", "progress.js", "profile.js"].map((f) => fs.readFileSync(path.join(shared, f), "utf8"));
const store = (o) => createSync(Object.assign({ dir: fs.mkdtempSync(path.join(os.tmpdir(), "sync-")) }, o));
const files = (d) => fs.readdirSync(d).filter((f) => f.endsWith(".json"));
const tick = () => new Promise((r) => setTimeout(r, 5));

// a device: profile.js in a fake browser whose fetch goes to the store. net.on = connected, net.drop = the answer gets lost on the way back
function device(srv, ua = "Windows", ls = {}) {
  const cookies = {}, net = { on: true, drop: false, calls: 0 };
  const win = {
    location: { hostname: "localhost", protocol: "http:" }, navigator: { userAgent: ua, maxTouchPoints: 0 }, console: { warn() {} }, setTimeout: () => 0, clearTimeout() {}, matchMedia: () => ({ matches: false }), addEventListener() {},
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    document: { addEventListener() {}, visibilityState: "visible", get cookie() { return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; "); }, set cookie(s) { const [kv] = s.split(";"), i = kv.indexOf("="); cookies[kv.slice(0, i)] = kv.slice(i + 1); } },
    fetch: async (url, o) => {
      net.calls++; await tick();
      if (!net.on) throw new Error("offline");
      let status = 200, body;
      try { body = srv.run(url.slice(6), JSON.parse(o.body), "1.1.1.1"); } catch (e) { if (!(e instanceof SyncError)) throw e; status = e.status; body = { error: e.message }; }
      if (net.drop) throw new Error("lost");
      const text = JSON.stringify(body); return { ok: status === 200, status, json: async () => JSON.parse(text) };
    }
  };
  win.window = win; win.self = win; vm.createContext(win); for (const c of code) vm.runInContext(c, win);
  const P = win.SAProfile; let n = 0;
  return { P, net, ls, win, play: (g = "uno", o = { won: true, online: true }) => P.result(g, "r" + Math.random() + n++, o), xp: () => P.look().xp, games: (g = "uno") => (P.get().stats[g] || { g: 0 }).g };
}
async function pair(srv) {
  const pc = device(srv), ph = device(srv, "iPhone Mobile");
  pc.P.set({ name: "Artur" }); pc.play(); pc.play("skyjo");
  const c = await pc.P.sync.code(), r = await ph.P.sync.join(c.code.toLowerCase());
  assert.strictEqual(r.there.name, "Artur"); assert.strictEqual(r.here, null, "nothing on the new device: nothing to ask");
  await ph.P.sync.keep(false);
  return { pc, ph };
}

test("a second device joins with a code and has everything; both see each other", async () => {
  const srv = store(), { pc, ph } = await pair(srv);
  assert.strictEqual(ph.P.get().name, "Artur"); assert.strictEqual(ph.xp(), pc.xp()); assert.strictEqual(ph.games(), 1);
  await pc.P.sync.now();
  assert.deepStrictEqual([...pc.P.sync.state().dev].map((d) => d.k), ["Computer", "Handy"]);
  const n = ph.net.calls; await ph.P.sync.now(); await pc.P.sync.now(); assert.strictEqual(ph.net.calls, n + 1, "nothing new: one question, no push back and forth");
});

test("played on both without a connection: added up once, choices of the newer one", async () => {
  const srv = store(), { pc, ph } = await pair(srv), x0 = pc.xp(), g0 = pc.games();
  pc.net.on = ph.net.on = false;
  pc.play(); ph.play(); ph.play("skyjo", { won: false, online: true }); pc.P.set({ name: "Artur W" });
  const gain = pc.xp() - x0 + ph.xp() - x0;
  await pc.P.sync.now(); await ph.P.sync.now(); assert.strictEqual(pc.games(), g0 + 1, "offline: goes on alone");
  pc.net.on = ph.net.on = true;
  await pc.P.sync.now(); await ph.P.sync.now(); await pc.P.sync.now(); await ph.P.sync.now();
  for (const d of [pc, ph]) { assert.strictEqual(d.games(), g0 + 2); assert.strictEqual(d.games("skyjo"), 2); assert.strictEqual(d.xp(), x0 + gain); assert.strictEqual(d.P.get().name, "Artur W"); assert.strictEqual(d.P.activity().history.length, pc.P.activity().history.length); }
});

test("an answer that got lost, a closed page: nothing counts twice", async () => {
  const srv = store(), { pc, ph } = await pair(srv);
  for (let i = 0; i < 5; i++) { pc.play(); pc.net.drop = i % 2 === 0; await pc.P.sync.now(); if (i % 3 === 0) { ph.play(); await ph.P.sync.now(); } }
  pc.net.drop = false; const again = device(srv, "Windows", pc.ls); // the page is opened anew
  await again.P.sync.now(); await ph.P.sync.now(); await again.P.sync.now();
  assert.strictEqual(again.games(), 1 + 5 + 2); assert.strictEqual(ph.games(), 8); assert.strictEqual(ph.xp(), again.xp());
});

test("two tabs of one browser at the same time", async () => {
  const srv = store(), { pc, ph } = await pair(srv), tab = device(srv, "Windows", pc.ls);
  pc.play(); ph.play(); await ph.P.sync.now();
  await Promise.all([pc.P.sync.now(), tab.P.sync.now(), pc.P.sync.now()]); await pc.P.sync.now(); await ph.P.sync.now();
  assert.strictEqual(ph.games(), 3); assert.strictEqual(tab.games(), 3); assert.strictEqual(ph.xp(), tab.xp());
});

test("a level or an achievement reached on both is paid once, purchases are joined", () => {
  const PR = require("../../shared/progress.js"), b = PR.blank("deadbeef"); b.xp = 340; b.coins = 1000;
  const go = (xp, buy) => { const s = JSON.parse(JSON.stringify(b)); s.xp += xp; PR.grant(s); return PR.buy(s, buy).st; };
  const l = go(20, "hat:" + PR.SHOP.hat.find((x) => x.r === "c").id), r = go(30, "plate:slate");
  const m = PR.mergeLook(b, l, r);
  assert.strictEqual(m.xp, 390); assert.strictEqual(m.bought.length, 2); assert.strictEqual(m.coins, 1000 + PR.coinsAt(2) - 200);
  const c1 = PR.claim(b, [{ id: "first", xp: 50 }]).st, c2 = PR.claim(b, [{ id: "first", xp: 50 }, { id: "win1", xp: 50 }]).st;
  assert.strictEqual(PR.mergeLook(b, c1, c2, () => 50).xp, 440);
  const up = PR.mergeLook(b, Object.assign({}, b, { xp: 345 }), Object.assign({}, b, { xp: 346 })); assert.strictEqual(up.rl, 2); assert.strictEqual(up.coins, 1000 + PR.coinsAt(2), "a level reached only together");
});

test("both devices have a saved game: one is chosen, for all", async () => {
  for (const here of [true, false]) {
    const srv = store(), { pc, ph } = await pair(srv), old = device(srv, "iPad");
    old.P.set({ name: "Alt" }); old.play("schach"); const own = old.xp(), theirs = pc.xp();
    const r = await old.P.sync.join((await pc.P.sync.code()).code); assert.strictEqual(r.here.name, "Alt"); assert.strictEqual(r.there.level, 1);
    await old.P.sync.keep(here); await ph.P.sync.now(); await pc.P.sync.now();
    for (const d of [pc, ph, old]) { assert.strictEqual(d.P.get().name, here ? "Alt" : "Artur"); assert.strictEqual(d.games("schach"), here ? 1 : 0); assert.strictEqual(d.games(), here ? 0 : 1); assert.strictEqual(d.xp(), here ? own : theirs); }
  }
});

test("leaving, being taken off, the last one deletes the copy", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-")), srv = createSync({ dir }), { pc, ph } = await pair(srv);
  await pc.P.sync.now(); const x = ph.xp();
  await pc.P.sync.leave([...pc.P.sync.state().dev].find((d) => !d.me).id);
  await ph.P.sync.now(); assert.strictEqual(ph.P.sync.state(), null); assert.strictEqual(ph.xp(), x, "the saved game stays on the device");
  assert.strictEqual(files(dir).length, 1); await pc.P.sync.leave(); assert.strictEqual(files(dir).length, 0); assert.strictEqual(pc.P.sync.state(), null);
});

test("the store: codes work once and run out, guessing is stopped, junk is refused, keys are not kept", () => {
  let t = 1e12; const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-")), s = createSync({ dir, now: () => t }), data = { p: { name: "A" } };
  const a = s.run("create", { data }, "1"), who = { id: a.id, key: a.key }, no = (op, b, status, ip = "9") => assert.throws(() => s.run(op, b, ip), (e) => e instanceof SyncError && e.status === status, op);
  assert.ok(!fs.readFileSync(path.join(dir, files(dir)[0]), "utf8").includes(a.key));
  const c1 = s.run("code", who).code, c2 = s.run("code", who).code; no("join", { code: c1 }, 404); s.run("join", { code: c2 }, "2"); no("join", { code: c2 }, 404);
  const c3 = s.run("code", who).code; t += 11 * 6e4; no("join", { code: c3 }, 404);
  for (let i = 0; i < 11; i++) no("join", { code: "AAAAAA" }, 404, "7"); no("join", { code: "AAAAAA" }, 404, "7"); no("join", { code: s.run("code", who).code }, 429, "7");
  no("pull", { id: a.id, key: "x" }, 410); no("pull", { id: "../../../etc/passwd", key: a.key }, 410); no("pull", {}, 410); no("constructor", {}, 404); no("create", { data: [] }, 400);
  no("push", Object.assign({ rev: 1, n: "a", data: { p: { x: "y".repeat(50000) } } }, who), 413); assert.strictEqual(s.run("pull", Object.assign({ rev: 0 }, who)).rev, 1);
  for (let i = 0; i < 6; i++) s.run("join", { code: s.run("code", who).code }, "2"); no("code", who, 400);
  for (let i = 0; i < 9; i++) s.run("create", { data }, "1"); t += 1; no("create", { data }, 429, "1".repeat(1) && "1");
});

test("over http: only JSON posts, 410 for a stranger", async () => {
  process.env.PORT = "0"; process.env.SYNC_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sync-"));
  const { server } = require("../server.js"); await new Promise((r) => (server.listening ? r() : server.on("listening", r)));
  const u = `http://127.0.0.1:${server.address().port}/sync/`, post = (op, b, type = "application/json") => fetch(u + op, { method: "POST", headers: { "content-type": type }, body: JSON.stringify(b) });
  assert.strictEqual((await fetch(u + "pull")).status, 405); assert.strictEqual((await post("create", { data: { p: {} } }, "text/plain")).status, 415);
  const r = await post("create", { data: { p: { name: "Ä".repeat(3000) } } }); assert.strictEqual(r.status, 200); const a = await r.json();
  assert.strictEqual((await (await post("pull", { id: a.id, key: a.key, rev: 0 })).json()).data.p.name.length, 3000);
  assert.strictEqual((await post("pull", { id: a.id, key: "no" })).status, 410);
});
test.after(() => setImmediate(() => process.exit()));
