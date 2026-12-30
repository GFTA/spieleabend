// Spieleabend start page: serves the game overview and a small status endpoint that asks
// every game server (inside the Docker network) whether it is up and how many rooms are open.
// It also runs the party groups (see party.js). Start with `node server.js`; PORT, HOST and
// GAMES_FILE are optional env vars, PARTY_SECRET lets parties open rooms on the game servers.
"use strict";

const http = require("http");
const zlib = require("zlib");
const net = require("net");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pipeline } = require("stream");
const { createParties, PartyError } = require("./party.js");
const { createSync, SyncError, MAX_DATA } = require("./sync.js");

const PORT = process.env.PORT ? +process.env.PORT : 8080;
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC = path.join(__dirname, "public");
const GAMES_FILE = process.env.GAMES_FILE || path.join(__dirname, "games.json");
// avatars.js and profile.js live only in ../shared (in the image: /app/shared); the page loads them from here
const SHARED_FILES = new Set(["/avatars.js", "/progress.js", "/profile.js", "/skins.js", "/skins.css", "/fonts.css"]);
const SHARED = [process.env.SHARED_DIR, path.join(__dirname, "shared"), path.join(__dirname, "..", "shared")].filter(Boolean).find((d) => fs.existsSync(path.join(d, "avatars.js")));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// the list is read again only when the file changed (every proxied request asks for it)
let gamesCache = { key: "", list: [] };
const games = () => {
  const st = fs.statSync(GAMES_FILE), key = st.mtimeMs + ":" + st.size;
  if (gamesCache.key !== key) gamesCache = { key, list: JSON.parse(fs.readFileSync(GAMES_FILE, "utf8")) };
  return gamesCache.list;
};

// status of all games, cached for a few seconds so a busy page does not hammer the servers
let cache = { at: 0, data: null };
async function status() {
  if (cache.data && Date.now() - cache.at < 5000) return cache.data;
  const list = games();
  const data = await Promise.all(list.map(async (g) => {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch(g.status, { signal: ctl.signal });
      clearTimeout(t);
      return { id: g.id, online: r.ok }; // no room counts: this is public
    } catch (e) { return { id: g.id, online: false }; }
  }));
  cache = { at: Date.now(), data };
  return data;
}

// PARTY_STORE (a file) keeps the parties over a restart; without it they live in memory only
const parties = createParties({ games, secret: process.env.PARTY_SECRET || "", store: process.env.PARTY_STORE || null });
// the client address behind the tunnel / proxy, only used for rate limits
const clientIp = (req) => String(req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket.remoteAddress || "").trim().slice(0, 64);

// the preview picture carries its version in the address: Discord and Cloudflare keep an address for a long time
let ogCache = { key: 0, v: "" };
function ogVersion() {
  try {
    const f = path.join(PUBLIC, "og.png"), key = fs.statSync(f).mtimeMs;
    if (ogCache.key !== key) ogCache = { key, v: crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 8) };
  } catch (e) { return ""; }
  return ogCache.v;
}

// link preview tags: a plain link says what Spieleabend is, a party link names the party
function embed(req, url) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  const proto = req.headers["x-forwarded-proto"] || (/^(localhost|[\d.]+)(:\d+)?$/.test(host) ? "http" : "https");
  const base = (process.env.PUBLIC_URL || `${proto}://${host}`).replace(/\/$/, "");
  const code = String(url.searchParams.get("party") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6);
  const p = code.length >= 4 ? parties.peek(code, clientIp(req)) : null;
  const title = p ? `${p.host} lädt dich zum Spieleabend ein` : "Spieleabend";
  const desc = p
    ? `Party ${p.code} · ${p.count} ${p.count === 1 ? "Person ist" : "Leute sind"} schon dabei${p.game ? ` · gerade: ${p.game}` : ""}. Tippen und mitspielen, ohne Anmeldung.`
    : `${games().length} Brett-, Karten- und Partyspiele für den Spieleabend: Catan, Monopoly, Uno, Poker, Kniffel, Schach und mehr. Online mit Freunden, direkt im Browser, ohne Anmeldung.`;
  const link = p ? `${base}/?party=${p.code}` : `${base}/`;
  return [
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="Spieleabend">`,
    `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(link)}">`, `<meta property="og:image" content="${esc(base)}/og.png?v=${ogVersion()}">`,
    `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="description" content="${esc(desc)}">`
  ].join("\n");
}

// gzip/brotli for text, once per file version (the key is the file, not the address: a query makes no new entry)
const squeezed = new Map();
function sendBody(req, res, code, headers, buf, key) {
  const ae = String(req.headers["accept-encoding"] || ""), type = headers["content-type"] || "";
  if (buf.length > 1024 && /^(text\/|application\/(json|manifest)|image\/svg)/.test(type) && /\b(br|gzip)\b/.test(ae)) {
    const enc = /\bbr\b/.test(ae) ? "br" : "gzip", k = enc + ":" + key;
    let c = key ? squeezed.get(k) : null;
    if (!c || !c.raw.equals(buf)) {
      c = { raw: buf, out: enc === "br" ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : zlib.gzipSync(buf, { level: 9 }) };
      if (key) squeezed.set(k, c);
    }
    res.writeHead(code, Object.assign({}, headers, { "content-encoding": enc, vary: "accept-encoding" }));
    return res.end(c.out);
  }
  res.writeHead(code, headers);
  res.end(buf);
}
const json = (res, code, obj) => { res.writeHead(code, { "content-type": TYPES[".json"], "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };
function readJson(req, max = 4096) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8"); // a character may be split over two chunks
    req.on("data", (c) => { raw += c; if (raw.length > max) { reject(new PartyError("Zu viele Daten.")); req.destroy(); } });
    req.on("end", () => { try { const o = JSON.parse(raw || "{}"); resolve(o && typeof o === "object" && !Array.isArray(o) ? o : {}); } catch (e) { reject(new PartyError("Kein JSON.")); } });
    req.on("error", reject);
  });
}
// long-lived connections (party streams, game sockets) of one address; returns the release, or null when full
const MAX_PER_IP = +process.env.MAX_PER_IP || 40, held = new Map();
function slot(req) {
  const ip = clientIp(req);
  if (/^(::1|(::ffff:)?127\.0\.0\.1)$/.test(ip)) return () => {}; // the machine itself (tests, health checks)
  const n = held.get(ip) || 0;
  if (n >= MAX_PER_IP) return null;
  held.set(ip, n + 1);
  let done = false;
  return () => { if (done) return; done = true; const left = held.get(ip) - 1; if (left > 0) held.set(ip, left); else held.delete(ip); };
}
async function partyRoute(req, res, url) {
  try {
    if (url.pathname === "/party/events" && req.method === "GET") {
      const release = slot(req);
      if (!release) return json(res, 429, { error: "Zu viele Verbindungen von deinem Anschluss." });
      res.on("close", release);
      const detach = parties.attach(url.searchParams.get("code"), url.searchParams.get("secret"), res, clientIp(req), url.searchParams.get("at"));
      const beat = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) { /* closed */ } }, 20000);
      req.on("close", () => { clearInterval(beat); detach(); });
      return;
    }
    if (url.pathname === "/party/room" && req.method === "GET") return json(res, 200, await parties.roomExists(url.searchParams.get("game"), url.searchParams.get("code"), clientIp(req)));
    if (req.method !== "POST") return json(res, 405, { error: "POST" });
    const b = await readJson(req);
    if (url.pathname === "/party/create") return json(res, 200, parties.create(b.name, b.avatar, b.color, clientIp(req), b.look));
    if (url.pathname === "/party/join") return json(res, 200, parties.join(b.code, b.name, b.avatar, b.color, clientIp(req), b.look));
    if (url.pathname === "/party/act") return json(res, 200, await parties.act(b.code, b.secret, b));
    return json(res, 404, { error: "Nicht gefunden" });
  } catch (e) {
    if (e instanceof PartyError) return json(res, e.status, { error: e.message });
    console.error(e); json(res, 500, { error: "Serverfehler" });
  }
}

// one profile on several devices (see sync.js); SYNC_DIR holds one file per profile
const sync = createSync({ dir: process.env.SYNC_DIR || path.join(__dirname, "data", "sync") });
async function syncRoute(req, res, url) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "POST" });
    // only pages of this address: a foreign page can send such a request, but not with this type and never without its own origin
    if (!/^application\/json\b/.test(String(req.headers["content-type"] || ""))) return json(res, 415, { error: "JSON" });
    const b = await readJson(req, MAX_DATA + 2000);
    return json(res, 200, sync.run(url.pathname.slice(6), b, clientIp(req)));
  } catch (e) {
    if (e instanceof SyncError || e instanceof PartyError) return json(res, e.status, { error: e.message });
    console.error(e); json(res, 500, { error: "Serverfehler" });
  }
}

// ---------- admin panel (/admin): opened with a passkey only ----------
// The private key never leaves the admin's device; it signs a fresh challenge after a fingerprint, a face or the device PIN. The server
// keeps the public key only (data/admin.json), so there is nothing here that would open the panel if somebody read it.
// A device is registered with `node server.js admin-link` ON THE SERVER: it prints a link that works once, for ten minutes.
// The session lives in the memory of the open page and is sent as a header: no cookie, so no other page of this address (the games) can use it.
const ADMIN_DIR = process.env.ADMIN_DIR || path.join(__dirname, "data");
const ADMIN_FILE = path.join(ADMIN_DIR, "admin.json"), ENROLL_FILE = path.join(ADMIN_DIR, "admin-enroll.json");
const ENROLL_MS = 10 * 60 * 1000, CHALLENGE_MS = 2 * 60 * 1000, SESSION_MS = 2 * 60 * 60 * 1000;
const sha = (x) => crypto.createHash("sha256").update(x).digest();
const readFileJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
function writePrivate(f, obj) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(obj), { mode: 0o600 }); fs.renameSync(f + ".tmp", f); }
const adminKeys = () => { const k = readFileJson(ADMIN_FILE); return Array.isArray(k) ? k : []; };
function adminLink() {
  const code = crypto.randomBytes(24).toString("base64url");
  writePrivate(ENROLL_FILE, { hash: sha(code).toString("base64url"), until: Date.now() + ENROLL_MS });
  return `/admin#${code}`;
}
const sessions = new Map(); // sha256 of the session secret -> end
const usedChallenges = new Map(); // -> end; only a valid answer gets in here, so strangers cannot fill it
const challengeKey = crypto.randomBytes(32);
const challengeSig = (b) => crypto.createHmac("sha256", challengeKey).update(b).digest();
function newChallenge() { // signed instead of remembered: asking for many costs nothing and pushes nobody out
  const b = Buffer.alloc(24); crypto.randomFillSync(b, 0, 16); b.writeDoubleBE(Date.now() + CHALLENGE_MS, 16);
  return Buffer.concat([b, challengeSig(b)]).toString("base64url");
}
function goodChallenge(c) {
  const b = Buffer.from(String(c || ""), "base64url");
  return b.length === 56 && crypto.timingSafeEqual(b.subarray(24), challengeSig(b.subarray(0, 24))) && b.readDoubleBE(16) > Date.now() && !usedChallenges.has(b.toString("base64url"));
}
const useChallenge = (c) => { for (const [k, end] of usedChallenges) if (end < Date.now()) usedChallenges.delete(k); usedChallenges.set(Buffer.from(c, "base64url").toString("base64url"), Date.now() + CHALLENGE_MS); };
const denied = () => new PartyError("Kein Zugang.", 403);
const bytes = (x) => { if (typeof x !== "string" || !x) throw denied(); return Buffer.from(x, "base64url"); };
// what the browser signed: the right kind of answer to our challenge, given on our own address
function readClientData(raw, type) {
  let d;
  try { d = JSON.parse(raw.toString("utf8")); } catch (e) { throw denied(); }
  if (!d || d.type !== type || d.crossOrigin === true || typeof d.origin !== "string" || !goodChallenge(d.challenge)) throw denied();
  return d;
}
// authenticator data: hash of the address, flags (person present AND verified), signature counter
function readAuthData(a, rpId) {
  if (a.length < 37 || !crypto.timingSafeEqual(a.subarray(0, 32), sha(rpId)) || (a[32] & 0x05) !== 0x05) throw denied();
  return { count: a.readUInt32BE(33) };
}
function publicKey(alg, spki) {
  let k;
  try { k = crypto.createPublicKey({ key: spki, format: "der", type: "spki" }); } catch (e) { throw denied(); }
  const ok = alg === -7 ? k.asymmetricKeyType === "ec" && k.asymmetricKeyDetails.namedCurve === "prime256v1" : alg === -257 && k.asymmetricKeyType === "rsa" && k.asymmetricKeyDetails.modulusLength >= 2048;
  if (!ok) throw denied();
  return k;
}
function newSession() {
  const s = crypto.randomBytes(32).toString("base64url"), now = Date.now();
  for (const [k, end] of sessions) if (end < now) sessions.delete(k);
  sessions.set(sha(s).toString("base64url"), now + SESSION_MS);
  return { session: s, ms: SESSION_MS };
}
function adminEnroll(b, host) {
  const open = readFileJson(ENROLL_FILE);
  if (!open || !(open.until > Date.now()) || typeof open.hash !== "string") throw new PartyError("Dieser Einrichtungslink gilt nicht mehr.", 403);
  if (typeof b.code !== "string" || !crypto.timingSafeEqual(sha(b.code), sha32(open.hash))) throw new PartyError("Dieser Einrichtungslink gilt nicht mehr.", 403);
  const d = readClientData(bytes(b.clientData), "webauthn.create");
  let o;
  try { o = new URL(d.origin); } catch (e) { throw denied(); }
  if (o.host !== host || (o.protocol !== "https:" && o.hostname !== "localhost")) throw denied();
  const { count } = readAuthData(bytes(b.authData), o.hostname), spki = bytes(b.spki), id = bytes(b.id).toString("base64url");
  publicKey(b.alg, spki);
  useChallenge(d.challenge);
  fs.unlinkSync(ENROLL_FILE); // used up before it counts
  writePrivate(ADMIN_FILE, adminKeys().filter((k) => k.id !== id).concat({ id, alg: b.alg, spki: spki.toString("base64url"), count, origin: d.origin, rpId: o.hostname, at: Date.now() }));
  console.log("Admin: neues Gerät eingerichtet");
  return newSession();
}
const sha32 = (h) => { const b = Buffer.from(h, "base64url"); return b.length === 32 ? b : Buffer.alloc(32); };
function adminLogin(b) {
  const keys = adminKeys(), id = bytes(b.id).toString("base64url"), key = keys.find((k) => k.id === id);
  if (!key) throw denied();
  const rawClient = bytes(b.clientData), auth = bytes(b.authData), d = readClientData(rawClient, "webauthn.get");
  if (d.origin !== key.origin) throw denied();
  const { count } = readAuthData(auth, key.rpId);
  if (!crypto.verify("sha256", Buffer.concat([auth, sha(rawClient)]), publicKey(key.alg, bytes(key.spki)), bytes(b.sig))) throw denied();
  if ((count || key.count) && count <= key.count) throw denied(); // a copied authenticator; synced passkeys always say 0
  useChallenge(d.challenge);
  if (count !== key.count) { key.count = count; writePrivate(ADMIN_FILE, keys); }
  return newSession();
}
async function adminRoute(req, res, url) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "POST" });
    const b = await readJson(req), host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    if (url.pathname === "/admin/challenge") return json(res, 200, { challenge: newChallenge() });
    if (url.pathname === "/admin/enroll") return json(res, 200, adminEnroll(b, host));
    if (url.pathname === "/admin/login") return json(res, 200, adminLogin(b));
    const s = sha(String(req.headers["x-admin"] || "")).toString("base64url");
    if (!(sessions.get(s) > Date.now())) return json(res, 401, { error: "Bitte neu anmelden." });
    if (url.pathname === "/admin/logout") { sessions.delete(s); return json(res, 200, {}); }
    if (url.pathname === "/admin/list") return json(res, 200, await parties.adminList());
    if (url.pathname === "/admin/act") return json(res, 200, await parties.adminAct(b, clientIp(req)));
    return json(res, 404, { error: "Nicht gefunden" });
  } catch (e) {
    if (e instanceof PartyError) return json(res, e.status, { error: e.message });
    console.error(e); json(res, 500, { error: "Serverfehler" });
  }
}

// ---------- one address for everything: /g/<game>/... goes to that game's container ----------
// The browser only ever talks to this server (same origin: one profile, one set of settings, no redirects).
// The game server keeps running as before; it just sees the path without the /g/<id> prefix.
const GAME_PATH = /^\/g\/([a-z0-9]{2,24})(\/.*)?$/;
function gameTarget(id) {
  try {
    const g = games().find((x) => x.id === id);
    if (!g || !g.status) return null;
    const u = new URL(g.status);
    return { host: u.hostname, port: +u.port || 80 };
  } catch (e) { return null; }
}
const hubHeaders = (req) => Object.assign({}, req.headers, { "x-forwarded-for": req.headers["x-forwarded-for"] || req.socket.remoteAddress || "", "x-hub": "1", "x-forwarded-host": req.headers["x-forwarded-host"] || req.headers.host || "" });
function proxyHttp(req, res, url, m) {
  const t = gameTarget(m[1]);
  if (!t) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("Dieses Spiel gibt es nicht."); }
  if (!m[2]) { res.writeHead(301, { location: `/g/${m[1]}/${url.search}` }); return res.end(); }
  // the game-internal party endpoints are not for the outside world
  if (/^\/party-/.test(m[2])) { res.writeHead(404); return res.end(); }
  const up = http.request({ host: t.host, port: t.port, method: req.method, path: m[2] + url.search, headers: hubHeaders(req) }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    pipeline(r, res, () => {}); // a game server that dies halfway ends the answer to the browser too, instead of leaving it waiting
  });
  up.setTimeout(30000, () => up.destroy(new Error("timeout")));
  up.on("error", () => { if (!res.headersSent) { res.writeHead(502, { "content-type": "text/plain; charset=utf-8" }); res.end("Das Spiel ist gerade nicht erreichbar."); } else res.destroy(); });
  req.on("aborted", () => up.destroy());
  req.pipe(up);
}
// req.url like "//" is no URL: null instead of a throw, which would end the whole process
const reqUrl = (req) => { try { return new URL(req.url, "http://x"); } catch (e) { return null; } };
function proxyUpgrade(req, socket, head) {
  const url = reqUrl(req);
  if (!url) return socket.destroy();
  const m = GAME_PATH.exec(url.pathname), t = m && m[2] === "/ws" && gameTarget(m[1]);
  if (!t || parties.isBanned(clientIp(req))) return socket.destroy();
  const release = slot(req);
  if (!release) return socket.end("HTTP/1.1 429 Too Many Requests\r\nconnection: close\r\n\r\n");
  socket.on("close", release);
  const up = net.connect(t.port, t.host, () => {
    const h = hubHeaders(req);
    let raw = `${req.method} /ws${url.search} HTTP/1.1\r\n`;
    for (const [k, v] of Object.entries(h)) raw += `${k}: ${Array.isArray(v) ? v.join(", ") : v}\r\n`;
    up.write(raw + "\r\n");
    if (head && head.length) up.write(head);
    socket.pipe(up); up.pipe(socket);
  });
  const end = () => { socket.destroy(); up.destroy(); };
  up.on("error", end); socket.on("error", end); socket.on("end", end); up.on("close", end); socket.on("close", end);
}

// Impressum / Datenschutz: the contact details are not in the repo, they come from data/legal.json
// ({ "name", "anschrift", "email", "telefon" }) or LEGAL_FILE; a missing one shows up as a visible gap
const LEGAL_FILE = process.env.LEGAL_FILE || path.join(__dirname, "data", "legal.json");
function legalFill(html) {
  let d = {};
  try { d = JSON.parse(fs.readFileSync(LEGAL_FILE, "utf8")) || {}; } catch (e) { /* not set up yet */ }
  const v = (k) => (typeof d[k] === "string" && d[k].trim() ? esc(d[k].trim()) : "");
  const gap = (k) => v(k) || "[" + k + " fehlt in legal.json]";
  return html.replace("{{name}}", () => gap("name")).replace("{{anschrift}}", () => gap("anschrift")).replace("{{email}}", () => gap("email"))
    .replace("{{telefon}}", () => (v("telefon") ? "<br>Telefon: " + v("telefon") : ""));
}

// everything comes from this origin ('unsafe-inline': the pages' own styles and the bot check Cloudflare injects)
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ";
const HSTS = "max-age=15552000"; // browsers ignore it over plain http (local network, tests)
const server = http.createServer(async (req, res) => {
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "same-origin");
  res.setHeader("x-frame-options", "SAMEORIGIN"); // the party frame is same-origin, foreign pages may not embed the hub
  res.setHeader("content-security-policy", CSP + "'self'");
  res.setHeader("strict-transport-security", HSTS);
  const url = reqUrl(req);
  if (!url) { res.writeHead(400); return res.end(); }
  const gm = GAME_PATH.exec(url.pathname);
  if (gm) return proxyHttp(req, res, url, gm);
  if (url.pathname.startsWith("/party/")) return partyRoute(req, res, url);
  if (url.pathname.startsWith("/sync/")) return syncRoute(req, res, url);
  if (url.pathname.startsWith("/admin/")) return adminRoute(req, res, url);
  // everything below is read-only: status.json and friends are computed or served, never written from outside
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { allow: "GET, HEAD", "content-type": "text/plain; charset=utf-8" }); return res.end("Nur lesen"); }
  if (url.pathname === "/status.json") {
    res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
    return res.end(JSON.stringify(await status()));
  }
  if (url.pathname === "/games.json") {
    res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
    // the internal status URLs stay on the server
    return res.end(JSON.stringify(games().map(({ status: _, ...g }) => g)));
  }
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p.includes("\0")) { res.writeHead(400); return res.end(); } // fs.readFile throws on a null byte
  if (p === "/") p = "/index.html";
  if (p === "/admin") p = "/admin.html"; // the page itself is empty: everything on it comes from /admin/list
  if (p === "/admin.html") { res.setHeader("content-security-policy", CSP + "'none'"); res.setHeader("x-frame-options", "DENY"); res.setHeader("x-robots-tag", "noindex"); }
  if (p === "/impressum" || p === "/datenschutz") p += ".html";
  const font = /^\/fonts\/[\w-]+\.woff2$/.test(p) && SHARED; // self-hosted fonts, see shared/fonts.css
  const shared = (SHARED_FILES.has(p) || font) && SHARED;
  const file = shared ? path.join(SHARED, p) : path.normalize(path.join(PUBLIC, p));
  if (!shared && !file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, body) => {
    if (e) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("Nicht gefunden"); }
    const ext = path.extname(file);
    if (p === "/impressum.html" || p === "/datenschutz.html") body = Buffer.from(legalFill(String(body)));
    let key = file;
    if (p === "/index.html") {
      const tags = embed(req, url);
      if (tags.includes("/?party=")) key = ""; // the preview of one party: compressed, but not kept
      body = Buffer.from(String(body).replace("<!--embed-->", () => tags));
    }
    sendBody(req, res, 200, { "content-type": TYPES[ext] || "application/octet-stream", "cache-control": ext === ".html" || ext === ".js" || ext === ".css" ? "no-store" : "public, max-age=86400" }, body, key);
  });
});

server.on("upgrade", proxyUpgrade);
if (require.main === module && process.argv[2] === "admin-link") { // on the server only: lets one more device open the admin panel
  console.log(`Diesen Link einmal öffnen (gilt 10 Minuten), Adresse der Seite davor:\n${(process.env.PUBLIC_URL || "").replace(/\/$/, "")}${adminLink()}`);
  process.exit(0);
}
server.listen(PORT, HOST, () => console.log(`Spieleabend-Startseite läuft auf Port ${server.address().port}`));
// a deploy (docker stop) must not lose the parties: write them out, then leave
if (require.main === module) for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { try { parties.close(); } catch (e) { /* leaving anyway */ } process.exit(0); });
module.exports = { server, parties, adminLink };
