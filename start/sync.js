// One saved profile on several devices, without an account: a device creates a store and gets a secret key. A second device joins with a code
// that the first one shows (six characters, ten minutes, one use) and gets a key of its own, so a single device can be taken off again.
// The server only keeps the profile and hands it out; merging what two devices did is the browser's job (shared/profile.js, SAProfile.sync).
// One file per store: DIR/<id>.json = { v, rev, data, dev: [{ h (sha256 of the key), k (kind), n (number of its last accepted push), at }] }.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

class SyncError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE_MS = 10 * 60 * 1000, KEEP_MS = 400 * 864e5, DAY = 864e5;
const MAX_DATA = 40000, MAX_DEV = 8, KINDS = ["Computer", "Handy", "Tablet"];
const sha = (x) => crypto.createHash("sha256").update(String(x)).digest("base64url");

function createSync({ dir, maxStores = 3000, now = Date.now }) {
  const codes = new Map(); // code -> { id, until }: in memory only
  const hits = new Map(); // "what:address" -> { n, until }
  const file = (id) => path.join(dir, id + ".json");
  const isStore = (f) => /^[\w-]{22}\.json$/.test(f);
  const write = (id, s) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(id) + ".tmp", JSON.stringify(s), { mode: 0o600 }); fs.renameSync(file(id) + ".tmp", file(id)); };
  const count = () => { try { return fs.readdirSync(dir).filter(isStore).length; } catch (e) { return 0; } };

  function limit(what, ip, max, ms, add = 1) {
    const k = what + ":" + ip, t = now();
    if (hits.size > 5000) for (const [x, h] of hits) if (h.until < t) hits.delete(x);
    let h = hits.get(k);
    if (!h || h.until < t) hits.set(k, h = { n: 0, until: t + ms });
    if (h.n + add > max) throw new SyncError("Zu viele Versuche. Warte ein paar Minuten.", 429);
    h.n += add;
  }
  // stores nobody has opened for a good year are deleted
  function sweep() {
    let l = []; try { l = fs.readdirSync(dir).filter(isStore); } catch (e) { return; }
    for (const f of l) try { if (now() - fs.statSync(path.join(dir, f)).mtimeMs > KEEP_MS) fs.unlinkSync(path.join(dir, f)); } catch (e) { /* gone already */ }
  }
  sweep();
  const timer = setInterval(sweep, DAY); timer.unref();

  function open(b) {
    const gone = () => new SyncError("Dieses Gerät ist nicht mehr verbunden.", 410);
    if (typeof b.id !== "string" || !/^[\w-]{22}$/.test(b.id) || typeof b.key !== "string") throw gone();
    let s; try { s = JSON.parse(fs.readFileSync(file(b.id), "utf8")); } catch (e) { if (e.code === "ENOENT") throw gone(); throw e; }
    const h = sha(b.key), me = s.dev.find((d) => d.h === h);
    if (!me) throw gone();
    return { s, me };
  }
  const data = (d) => {
    if (!d || typeof d !== "object" || Array.isArray(d) || !d.p || typeof d.p !== "object") throw new SyncError("Kein Spielstand.");
    if (JSON.stringify(d).length > MAX_DATA) throw new SyncError("Der Spielstand ist zu groß.", 413);
    return d;
  };
  const devices = (s, me) => s.dev.map((d) => ({ id: d.h.slice(0, 10), k: d.k, at: d.at, me: d === me }));
  const device = (b, key) => ({ h: sha(key), k: KINDS.includes(b.kind) ? b.kind : KINDS[0], n: "", at: now() });
  const newKey = () => crypto.randomBytes(24).toString("base64url");
  const number = (n) => (typeof n === "string" && /^[\w-]{1,24}$/.test(n) ? n : "");

  const ops = {
    create(b, ip) {
      const d = data(b.data);
      limit("create", ip, 10, 36e5);
      if (count() >= maxStores) throw new SyncError("Gerade ist kein Platz mehr frei.", 503);
      const id = crypto.randomBytes(16).toString("base64url"), key = newKey(), me = device(b, key), s = { v: 1, rev: 1, data: d, dev: [me] };
      write(id, s);
      return { id, key, rev: 1, dev: devices(s, me) };
    },
    // a code for one more device; asking again replaces the old one
    code(b) {
      const { s } = open(b);
      if (s.dev.length >= MAX_DEV) throw new SyncError(`Mehr als ${MAX_DEV} Geräte gehen nicht. Entferne erst eins.`);
      for (const [c, x] of codes) if (x.id === b.id || x.until < now()) codes.delete(c);
      let c; do c = Array.from({ length: 6 }, () => ABC[crypto.randomInt(ABC.length)]).join(""); while (codes.has(c));
      codes.set(c, { id: b.id, until: now() + CODE_MS });
      return { code: c, ms: CODE_MS };
    },
    join(b, ip) {
      limit("join", ip, 12, CODE_MS); limit("join", "*", 400, CODE_MS); // guessing: 12 tries in ten minutes against a billion codes
      const c = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), x = codes.get(c);
      if (!x || x.until < now()) throw new SyncError("Der Code stimmt nicht oder ist abgelaufen.", 404);
      let s; try { s = JSON.parse(fs.readFileSync(file(x.id), "utf8")); } catch (e) { codes.delete(c); throw new SyncError("Der Code stimmt nicht oder ist abgelaufen.", 404); }
      if (s.dev.length >= MAX_DEV) throw new SyncError(`Mehr als ${MAX_DEV} Geräte gehen nicht. Entferne erst eins.`);
      codes.delete(c);
      const key = newKey(), me = device(b, key); s.dev.push(me);
      write(x.id, s);
      return { id: x.id, key, rev: s.rev, data: s.data, dev: devices(s, me) };
    },
    // what is new since rev; n = this device's last push that arrived (it may have closed the page before the answer came)
    pull(b) {
      const { s, me } = open(b);
      if (now() - me.at > 36e5) { me.at = now(); write(b.id, s); }
      return Object.assign({ rev: s.rev, n: me.n, dev: devices(s, me) }, s.rev !== b.rev ? { data: s.data } : null);
    },
    // only on top of the newest state; otherwise the newest state comes back and the browser merges and tries again
    push(b, ip) {
      limit("push", ip, 240, 6e4);
      const { s, me } = open(b), n = number(b.n);
      if (s.rev !== b.rev || !n) return Object.assign(ops.pull(b), { data: s.data, stale: true });
      s.data = data(b.data); s.rev++; me.n = n; me.at = now();
      write(b.id, s);
      return { rev: s.rev, n, dev: devices(s, me) };
    },
    // takes a device off (its own by default); with the last one the store is deleted
    leave(b) {
      const { s, me } = open(b), who = typeof b.dev === "string" ? s.dev.find((d) => d.h.slice(0, 10) === b.dev) : me;
      if (who) s.dev = s.dev.filter((d) => d !== who);
      if (s.dev.length) write(b.id, s); else fs.unlinkSync(file(b.id));
      return { dev: s.dev.includes(me) ? devices(s, me) : [] };
    }
  };
  return {
    run(op, b, ip) { if (!Object.prototype.hasOwnProperty.call(ops, op)) throw new SyncError("Nicht gefunden", 404); return ops[op](b, ip); },
    close() { clearInterval(timer); }
  };
}
module.exports = { createSync, SyncError, MAX_DATA };
