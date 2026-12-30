"use strict";
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");

// one game server that answers, one that is down
const up = http.createServer((req, res) => res.end(JSON.stringify({ uno: true, rooms: 3 }))).listen(0);
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "start-")), "games.json");
process.env.PORT = "0";
process.env.GAMES_FILE = file;
const legal = path.join(path.dirname(file), "legal.json");
process.env.LEGAL_FILE = legal;

test.after(() => { up.close(); setImmediate(() => process.exit()); });

test("lists games and reports which servers are up", async () => {
  await new Promise((r) => up.listening ? r() : up.on("listening", r));
  fs.writeFileSync(file, JSON.stringify([
    { id: "uno", name: "Uno", url: "https://uno.example/", status: `http://127.0.0.1:${up.address().port}/info` },
    { id: "gone", name: "Weg", url: "https://gone.example/", status: "http://127.0.0.1:9/info" }
  ]));
  const { server } = require("../server.js");
  await new Promise((r) => server.listening ? r() : server.on("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const games = await (await fetch(base + "/games.json")).json();
  assert.deepStrictEqual(games.map((g) => g.id), ["uno", "gone"]);
  assert.ok(games.every((g) => !("status" in g)), "internal addresses stay on the server");

  const st = await (await fetch(base + "/status.json")).json();
  assert.deepStrictEqual(st, [{ id: "uno", online: true }, { id: "gone", online: false }]);

  const page = await fetch(base + "/");
  assert.match(await page.text(), /Spieleabend/);
  assert.strictEqual(page.headers.get("cache-control"), "no-store");
  assert.strictEqual((await fetch(base + "/../server.js")).status, 404);

  for (const f of ["avatars.js", "profile.js"]) {
    const r = await fetch(base + "/" + f);
    assert.strictEqual(r.status, 200, f);
    assert.strictEqual(await r.text(), fs.readFileSync(path.join(__dirname, "..", "..", "shared", f), "utf8"), `${f} comes from shared/`);
  }

  // link previews (Discord): plain link and party link
  const plain = await (await fetch(base + "/", { headers: { "x-forwarded-host": "games.example", "x-forwarded-proto": "https" } })).text();
  assert.match(plain, /property="og:title" content="Spieleabend"/);
  assert.match(plain, /property="og:image" content="https:\/\/games\.example\/og\.png\?v=[0-9a-f]{8}"/);
  const made = await (await fetch(base + "/party/create", { method: "POST", body: JSON.stringify({ name: 'Anna <b>"x"' }) })).json();
  const inv = await (await fetch(base + "/?party=" + made.view.code.toLowerCase(), { headers: { "x-forwarded-host": "games.example", "x-forwarded-proto": "https" } })).text();
  assert.match(inv, /og:title" content="Anna &lt;b&gt;&quot;x&quot; lädt dich zum Spieleabend ein"/);
  assert.match(inv, new RegExp("og:url\" content=\"https://games.example/\\?party=" + made.view.code));
  assert.doesNotMatch(inv, /<b>"x"/);
  assert.match(await (await fetch(base + "/?party=ZZZZ")).text(), /og:title" content="Spieleabend"/);
  assert.strictEqual((await fetch(base + "/og.png")).headers.get("content-type"), "image/png");

  // text is compressed (brotli preferred) and decodes to the same bytes
  const raw = (enc) => new Promise((resolve, reject) => http.get(base + "/", { headers: { "accept-encoding": enc } }, (res) => {
    const parts = []; res.on("data", (c) => parts.push(c)); res.on("end", () => resolve({ enc: res.headers["content-encoding"], body: Buffer.concat(parts) }));
  }).on("error", reject));
  const zlib = require("zlib"), br = await raw("br, gzip"), none = await raw("identity");
  assert.strictEqual(br.enc, "br");
  assert.strictEqual(none.enc, undefined);
  assert.ok(zlib.brotliDecompressSync(br.body).equals(none.body));
  assert.ok(br.body.length < none.body.length / 2);
  // Impressum / Datenschutz: contact data from legal.json, escaped; a gap is visible when it is missing
  const imp = await (await fetch(base + "/impressum")).text();
  assert.ok(/fehlt in legal\.json/.test(imp) && !imp.includes("{{"), "a missing legal.json is visible, not silent");
  assert.ok((await (await fetch(base + "/datenschutz")).text()).includes("Datenschutzerklärung"));
  assert.strictEqual((await fetch(base + "/impressum.html")).status, 200);
  fs.writeFileSync(legal, JSON.stringify({ name: "Max <b>Muster</b>", anschrift: "Weg 1\n12345 Ort", email: "a@b.de" }));
  const ok = await (await fetch(base + "/impressum")).text();
  assert.ok(ok.includes("Max &lt;b&gt;Muster&lt;/b&gt;") && ok.includes("a@b.de") && !/fehlt/.test(ok) && !ok.includes("{{"));
  server.close();
});

test("status and static files are read-only", async () => {
  const { server } = require("../server.js");
  if (!server.listening) await new Promise((r) => server.listen(0, r));
  const base = "http://127.0.0.1:" + server.address().port;
  for (const method of ["POST", "PUT", "DELETE", "PATCH"]) assert.strictEqual((await fetch(base + "/status.json", { method })).status, 405, method);
  assert.match(await (await fetch(base + "/llms.txt")).text(), /No load tests/);
});

test("one address cannot hold hundreds of connections", async () => {
  const net = require("net");
  const { server } = require("../server.js");
  up.on("upgrade", (req, sock) => { sock.on("error", () => {}); sock.write("HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: upgrade\r\n\r\n"); });
  if (!server.listening) await new Promise((r) => server.listen(0, r));
  const open = [], connect = (ip) => new Promise((resolve) => {
    const s = net.connect(server.address().port, "127.0.0.1", () => s.write(`GET /g/uno/ws HTTP/1.1\r\nhost: x\r\nupgrade: websocket\r\nconnection: upgrade\r\ncf-connecting-ip: ${ip}\r\n\r\n`));
    s.once("data", (d) => resolve(String(d).split(" ")[1]));
    s.on("error", () => {});
    open.push(s);
  });
  const codes = [];
  for (let i = 0; i < 45; i++) codes.push(await connect("203.0.113.9"));
  assert.strictEqual(codes.filter((c) => c === "101").length, 40);
  assert.strictEqual(codes.filter((c) => c === "429").length, 5);
  assert.strictEqual(await connect("203.0.113.10"), "101", "other people are not affected");
  for (const s of open) s.destroy();
  await new Promise((r) => setTimeout(r, 200));
  assert.strictEqual(await connect("203.0.113.9"), "101", "closing makes room again");
  for (const s of open) s.destroy();
  server.close();
});

test("a broken address answers 400 instead of ending the server", async () => {
  const { server } = require("../server.js");
  if (!server.listening) await new Promise((r) => server.listen(0, r));
  const get = (path) => new Promise((res, rej) => http.get({ port: server.address().port, path }, (r) => { r.resume(); res(r.statusCode); }).on("error", rej));
  for (const p of ["//", "//[", "/%00", "/games.json%00"]) assert.strictEqual(await get(p), 400, p);
  assert.strictEqual(await get("/games.json"), 200);
});
