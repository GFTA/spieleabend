"use strict";
// The service worker of the start page, with a small stand-in for the browser's cache: without a connection the newest page is shown.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function worker() {
  const origin = "https://x.test", stores = new Map(), on = {}, net = { up: true, body: "" };
  const abs = (k) => new URL(typeof k === "string" ? k : k.url, origin).href, bare = (u) => u.split("?")[0];
  const find = (m, k, o) => { for (const [u, v] of m) if (o && o.ignoreSearch ? bare(u) === bare(abs(k)) : u === abs(k)) return v; }; // first in, first found (like the browsers)
  const caches = {
    keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k),
    open: async (n) => { if (!stores.has(n)) stores.set(n, new Map()); const m = stores.get(n); return { put: async (k, v) => { m.delete(abs(k)); m.set(abs(k), v); } }; },
    match: async (k, o) => { for (const m of stores.values()) { const v = find(m, k, o); if (v) return v; } }
  };
  const fetch = async () => { if (!net.up) throw new TypeError("offline"); const body = net.body; return { ok: true, type: "basic", body, clone: () => ({ body }) }; };
  const self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8"), { self, caches, fetch, URL, Response: { error: () => ({ body: "error" }) }, location: { origin } });
  const get = async (p, mode = "navigate") => {
    let answer;
    on.fetch({ request: { url: origin + p, method: "GET", mode }, respondWith: (r) => { answer = r; } });
    if (!answer) return null; // left to the browser
    const r = await answer; await new Promise((ok) => setImmediate(ok)); return r.body;
  };
  return { net, stores, on, get };
}

test("offline: the newest start page, whatever party link was opened before", async () => {
  const w = worker();
  w.net.body = "alt"; await w.get("/?party=ABCDEF"); await w.get("/?party=GHIJKL");
  w.net.body = "neu"; assert.strictEqual(await w.get("/"), "neu");
  w.net.up = false;
  for (const p of ["/", "/?party=ABCDEF", "/?surprise=1", "/unbekannt"]) assert.strictEqual(await w.get(p), "neu", p);
  assert.strictEqual(await w.get("/unbekannt.svg", "no-cors"), "error");
  assert.strictEqual([...w.stores.values()].reduce((n, m) => n + m.size, 0), 1, "one copy of the page, not one per party");
});

test("the party stream, the games, the admin panel and the status are never touched; an old cache is thrown away", async () => {
  const w = worker();
  for (const p of ["/party/events?code=A", "/g/uno/", "/admin", "/admin/list", "/status.json"]) assert.strictEqual(await w.get(p, "cors"), null, p);
  w.stores.set("spieleabend-start-v1", new Map());
  let done; w.on.activate({ waitUntil: (x) => { done = x; } }); await done;
  assert.ok(!w.stores.has("spieleabend-start-v1"));
});
