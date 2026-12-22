"use strict";
// Admin panel: passkey login (with a software key), what strangers get, and what the actions do to parties and rooms.
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "admin-"));
const asked = [];
const game = http.createServer((req, res) => {
  let s = ""; req.on("data", (d) => { s += d; }); req.on("end", () => {
    if (req.url !== "/party-admin") return res.end("{}");
    const b = JSON.parse(s);
    asked.push([req.headers["x-party-secret"], b]);
    res.end(JSON.stringify(b.t === "list" ? { rooms: [{ code: "AAAA", party: "", started: true, over: false, idle: 0, max: 4, watchers: [], members: [] }] } : { ok: true }));
  });
});
Object.assign(process.env, { PORT: "0", HOST: "127.0.0.1", ADMIN_DIR: dir, PARTY_SECRET: "s3cret", PARTY_STORE: path.join(dir, "parties.json"), GAMES_FILE: path.join(dir, "games.json"), PUBLIC_URL: "" });
let base, origin, mod;
test.before(async () => {
  await new Promise((r) => game.listen(0, "127.0.0.1", r));
  fs.writeFileSync(process.env.GAMES_FILE, JSON.stringify([{ id: "uno", name: "Uno", url: "/g/uno/", max: 10, status: `http://127.0.0.1:${game.address().port}/info` }]));
  mod = require("../server.js");
  await new Promise((r) => mod.server.listening ? r() : mod.server.on("listening", r));
  base = `http://127.0.0.1:${mod.server.address().port}`; origin = `http://localhost:${mod.server.address().port}`;
});
test.after(() => { game.close(); setImmediate(() => process.exit()); });

const sha = (x) => crypto.createHash("sha256").update(x).digest(), b64 = (x) => Buffer.from(x).toString("base64url");
// node's fetch does not let us set Host, and the origin check needs "localhost"
const post = (p, body, headers = {}) => new Promise((ok, bad) => {
  const r = http.request(base + p, { method: "POST", headers: Object.assign({ host: origin.slice(7), "content-type": "application/json" }, headers) }, (res) => { let s = ""; res.on("data", (d) => { s += d; }); res.on("end", () => ok({ status: res.statusCode, body: JSON.parse(s) })); });
  r.on("error", bad); r.end(JSON.stringify(body || {}));
});
const from = (ip) => ({ "cf-connecting-ip": ip });
function device() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const id = b64(crypto.randomBytes(16));
  const auth = (count, flags = 5, rp = "localhost") => { const a = Buffer.concat([sha(rp), Buffer.from([flags]), Buffer.alloc(4)]); a.writeUInt32BE(count, 33); return a; };
  const client = (type, challenge, o = origin) => Buffer.from(JSON.stringify({ type, challenge, origin: o }));
  return {
    enroll: async (code, o) => post("/admin/enroll", { code, id, alg: -7, spki: b64(publicKey.export({ format: "der", type: "spki" })), clientData: b64(client("webauthn.create", (await post("/admin/challenge")).body.challenge, o)), authData: b64(auth(0)) }),
    answer: (challenge, { count = 0, flags, rp, o, type = "webauthn.get", key = privateKey } = {}) => { const c = client(type, challenge, o), a = auth(count, flags, rp); return { id, clientData: b64(c), authData: b64(a), sig: b64(crypto.sign("sha256", Buffer.concat([a, sha(c)]), key)) }; }
  };
}
const challenge = async () => (await post("/admin/challenge")).body.challenge;
const linkCode = () => mod.adminLink().split("#")[1];
const me = device();

test("without a passkey nobody gets in", async () => {
  assert.strictEqual((await fetch(base + "/admin")).status, 200);
  for (const p of ["/admin/list", "/admin/act"]) {
    assert.strictEqual((await post(p)).status, 401);
    assert.strictEqual((await post(p, {}, { "x-admin": "geraten" })).status, 401);
  }
  assert.strictEqual((await fetch(base + "/admin/list")).status, 405);
  assert.strictEqual((await me.enroll("geraten")).status, 403, "no link was made");
  linkCode();
  assert.strictEqual((await me.enroll("geraten")).status, 403, "wrong code");
  for (const bad of [null, [], { id: 5 }, { id: "x", clientData: {}, authData: 1, sig: null }]) assert.ok((await post("/admin/login", bad)).status < 500);
  assert.ok((await post("/admin/enroll", { code: ["x"] })).status < 500);
});

test("a link registers one device, once, and only for this address", async () => {
  const code = linkCode();
  assert.strictEqual((await me.enroll(code, "http://boese.example")).status, 403);
  assert.strictEqual((await me.enroll(code)).status, 200);
  assert.strictEqual((await device().enroll(code)).status, 403, "used up");
  const old = linkCode(), f = path.join(dir, "admin-enroll.json"), j = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.ok(!JSON.stringify(j).includes(old), "only a hash is stored");
  fs.writeFileSync(f, JSON.stringify(Object.assign(j, { until: Date.now() - 1 })));
  assert.strictEqual((await device().enroll(old)).status, 403, "too old");
  assert.strictEqual(fs.statSync(path.join(dir, "admin.json")).mode & 0o077, 0);
});

test("login needs a fresh, correctly signed answer from a verified person", async () => {
  const no = async (opts, c) => assert.strictEqual((await post("/admin/login", me.answer(c || await challenge(), opts))).status, 403, JSON.stringify(opts));
  await no({ key: crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey });
  await no({ flags: 1 }); // present, not verified
  await no({ rp: "boese.example" });
  await no({ o: "http://boese.example" });
  await no({ type: "webauthn.create" });
  await no({}, b64(crypto.randomBytes(56)));
  assert.strictEqual((await post("/admin/login", device().answer(await challenge()))).status, 403, "unknown device");
  const good = me.answer(await challenge(), { count: 3 });
  assert.strictEqual((await post("/admin/login", good)).status, 200);
  assert.strictEqual((await post("/admin/login", good)).status, 403, "replayed");
  await no({ count: 3 }); // the counter has to go up
});

test("the list has parties and rooms but no addresses; kick, ban and lift", async () => {
  const s = (await post("/admin/login", me.answer(await challenge(), { count: 4 }))).body.session, admin = Object.assign({ "x-admin": s }, from("198.51.100.1"));
  const { parties } = mod;
  const a = parties.create("Anna", "🦊", "", "198.51.100.1"), code = a.view.code;
  parties.join(code, "Ben", "🐸", "", "203.0.113.7");
  parties.join(code, "Cleo", "🐼", "", "198.51.100.1");
  let l = (await post("/admin/list", {}, admin)).body;
  assert.deepStrictEqual(l.parties[0].members.map((m) => m.name), ["Anna", "Ben", "Cleo"]);
  assert.strictEqual(l.rooms[0].gameName, "Uno");
  assert.ok(!/203\.0\.113|198\.51\.100|secret/.test(JSON.stringify(l)));
  assert.strictEqual(asked[0][0], "s3cret");
  const id = (n) => l.parties[0].members.find((m) => m.name === n).id;

  // same address as the admin: out, but no ban on the address
  const c = await post("/admin/act", { t: "ban", party: code, id: id("Cleo"), name: "Cleo" }, admin);
  assert.match(c.body.note, /denselben Anschluss/);
  // with a room given, the game throws the person out too
  assert.deepStrictEqual((await post("/admin/act", { t: "ban", party: code, id: id("Ben"), name: "Ben", game: "uno", room: "AAAA" }, admin)).body, {});
  assert.deepStrictEqual(asked.at(-1)[1], { t: "kick", code: "AAAA", id: id("Ben"), name: "Ben", ban: true });
  l = (await post("/admin/list", {}, admin)).body;
  assert.deepStrictEqual(l.parties[0].members.map((m) => m.name), ["Anna"]);
  assert.deepStrictEqual(l.bans.map((b) => b.name), ["Ben"]);
  assert.throws(() => parties.join(code, "Ben2", "🐸", "", "203.0.113.7"), { status: 403 });
  assert.throws(() => parties.create("Ben2", "🐸", "", "203.0.113.7"), { status: 403 });
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, "bans.json"), "utf8")).length === 1, "kept over a restart");
  await post("/admin/act", { t: "unban", id: l.bans[0].id }, admin);
  parties.join(code, "Ben", "🐸", "", "203.0.113.7");

  await post("/admin/act", { t: "skip", game: "uno", room: "AAAA", name: "Ben" }, admin);
  assert.deepStrictEqual(asked.at(-1)[1], { t: "skip", code: "AAAA", name: "Ben" });
  for (const bad of [{ t: "x" }, { t: "skip", game: "__proto__", room: "A" }, { t: "kick" }, { t: "closeParty", party: "ZZZZ" }, { t: ["kick"], party: {} }]) {
    const r = await post("/admin/act", bad, admin);
    assert.ok(r.status >= 400 && r.status < 500, JSON.stringify(bad));
  }
  assert.deepStrictEqual((await post("/admin/act", { t: "closeParty", party: code }, admin)).body, {});
  assert.deepStrictEqual((await post("/admin/list", {}, admin)).body.parties, []);
  await post("/admin/logout", {}, admin);
  assert.strictEqual((await post("/admin/list", {}, admin)).status, 401);
});
