// The code library in docs/notes: one hand-written note per game and per shared system, so nobody has to read the whole code again
// before a change. This script prints a note together with an index made fresh from the code (functions, actions, events, all with
// line numbers) and says which files changed since the note was last checked.
//
//   scripts/notes                 list of all notes, "!" = the code changed since the note was checked
//   scripts/notes uno             the note, what changed since, and the index of the code
//   scripts/notes uno --index     only the index            (--note: only the note)
//   scripts/notes uno --stamp     the note is right again: remember the current state of its files (after updating the text)
//   scripts/notes --check         exit 1 when a game or system has no note, or a note names something in `code` that no file it covers contains
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, ".."), DIR = path.join(ROOT, "docs", "notes");
const STAMPS = path.join(DIR, "stamps.json");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const exists = (f) => fs.existsSync(path.join(ROOT, f));

// the systems beside the games and the files each note covers
const SYSTEMS = {
  "room-server": ["shared/room-server.js"],
  "room-ui": ["shared/room-ui.js", "shared/room-ui.css", "shared/home-ui.js"],
  kit: ["shared/kit.js", "shared/kit.css"],
  cards: ["shared/cards.js", "shared/cards.css"],
  audio: ["shared/audio.js", "scripts/sounds.js"],
  profile: ["shared/profile.js", "shared/progress.js", "shared/avatars.js"],
  skins: ["shared/skins.js", "shared/skins.css"],
  tutorial: ["shared/tutorial.js", "shared/tutorial.css"],
  hub: ["start/server.js", "start/party.js", "start/sync.js", "start/public/index.html", "start/public/sidebar.js", "start/public/sw.js"],
  "profile-page": ["start/public/profile.html", "start/public/achievements.js", "start/public/sync-ui.js"],
  admin: ["start/public/admin.html"],
  scripts: ["scripts/check-games.js", "scripts/new-game.js", "scripts/sim-games.js", "scripts/fuzz-engines.js", "scripts/fuzz-rooms.js", "scripts/canary.js", "scripts/tour-seed.js", "scripts/build-single.js", "scripts/deploy-all", "scripts/e2e/playtest.js", "scripts/e2e/lib.sh"]
};
const GAMES = JSON.parse(read("start/games.json")).map((g) => g.id).filter((id) => exists(`${id}/public/game.js`)).sort();
function filesOf(id) {
  if (Object.prototype.hasOwnProperty.call(SYSTEMS, id)) return SYSTEMS[id].filter(exists);
  const pub = fs.readdirSync(path.join(ROOT, id, "public")).filter((f) => /\.(js|html)$/.test(f) && f !== "sw.js").sort();
  return [`${id}/server.js`, ...pub.map((f) => `${id}/public/${f}`)];
}
const hashOf = (f) => crypto.createHash("sha1").update(read(f)).digest("hex").slice(0, 12);
const stamps = () => { try { return JSON.parse(fs.readFileSync(STAMPS, "utf8")); } catch (e) { return {}; } };
function changed(id) { // null: never stamped
  const s = stamps()[id];
  if (!s) return null;
  const now = filesOf(id);
  return now.filter((f) => s[f] !== hashOf(f)).concat(Object.keys(s).filter((f) => !now.includes(f)).map((f) => f + " (weg)"));
}

// ---------- the index ----------
const uniq = (l) => [...new Set(l)];
const all = (src, re) => [...src.matchAll(re)].map((m) => m[1]);
function outline(f) {
  const out = [], lines = read(f).split("\n");
  let section = "", row = [];
  const flush = () => { if (row.length) out.push(`  ${section ? `[${section}] ` : ""}${row.join(" · ")}`); row = []; };
  lines.forEach((l, i) => {
    const sec = l.match(/^\s*(?:\/\/|\/\*|<!--)\s*-{4,}\s*(.+?)\s*-{4,}/);
    if (sec) { flush(); section = sec[1].slice(0, 60); return; }
    const m = l.match(/^ {0,4}(?:async )?function\*? (\w+)\s*\(/) || l.match(/^ {0,4}(?:const|let) (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>/) || l.match(/^ {0,4}(?:const|let) (\w+) = function/) || l.match(/^(?:window|root|self)\.(\w+) = /);
    if (m) row.push(`${m[1]}:${i + 1}`);
  });
  flush();
  return out;
}
// what every game has, read from its files: container, port, engine global, storage key, server hooks
function card(id) {
  const has = (f, re) => { const m = exists(f) && read(f).match(re); return m ? m[1] : "-"; };
  const app = read(`${id}/public/app.js`), srv = read(`${id}/server.js`), g = `${id}/public/game.js`;
  const hooks = ["minPlayers", "watchers", "hostHandover", "botPlan", "botMove", "turnClock", "chatBlock", "handlers", "legacyPath", "metaName"].filter((h) => new RegExp(`^ {2}${h}\\b`, "m").test(srv));
  return `Container ${has(`${id}/docker-compose.yml`, /container_name:\s*(\S+)/)} · Port ${has(`${id}/docker-compose.yml`, /:-(\d+)\}:8080/)} · Global ${has(g, /root\.(\w+) = factory/)} · ` +
    `max. ${has(g, /MAX_PLAYERS = (\d+)/)} · Speicher ${(app.match(/\blocal: "([^"]+)"/) || ["", "-"])[1]} · Ergebnis-ID ${(app.match(/profile\.result\("([\w-]+)"/) || ["", "-"])[1]} · Haken: ${hooks.join(", ") || "-"}`;
}
function index(id) {
  const out = GAMES.includes(id) ? [card(id)] : [];
  for (const f of filesOf(id)) {
    const src = read(f);
    out.push(`${f} (${src.split("\n").length} Zeilen)`);
    if (/\.css$/.test(f)) continue;
    if (f.endsWith("/public/game.js")) {
      out.push(`  Aktionen: ${uniq(all(src, /\ba\.t === "([\w-]+)"/g).concat(all(src, /^ {4,6}case "([\w-]+)":/gm), all(src, /^ {4}(\w+)\(S, pi, a/gm))).join(", ") || "-"}`);
      out.push(`  Events:   ${uniq(all(src, /(?:events|ev|out|E)\.push\(\{ t: "([\w-]+)"/g)).join(", ") || "-"}`);
      out.push(`  Exporte:  ${(src.match(/^ {2}return \{([\s\S]*?)\};?\s*\n\}\);?/m) || ["", "-"])[1].replace(/\s+/g, " ").trim()}`);
    }
    if (f.endsWith("/public/index.html") && !f.startsWith("start/")) out.push(`  IDs:      ${uniq(all(src, /\bid="([\w-]+)"/g)).join(" ")}`);
    if (f === "shared/room-server.js") out.push(`  Nachrichten: ${uniq(all(src, /^\s*case "([\w-]+)":/gm)).join(", ")}`);
    out.push(...outline(f));
  }
  return out.join("\n");
}

// every name a note puts in `backticks` has to exist in the files it covers (or in shared/, scripts/, start/): a renamed function shows up here
let common = null;
function unknownNames(id) {
  if (!common) {
    const list = ["AGENTS.md", "ARCHITECTURE.md", "start/games.json"];
    for (const d of ["shared", "scripts", "scripts/e2e", "scripts/game-template/public", "start", "start/public", "start/test"]) for (const f of fs.readdirSync(path.join(ROOT, d))) if (/^[\w-]+(\.(js|css|html|sh))?$/.test(f) && fs.statSync(path.join(ROOT, d, f)).isFile()) list.push(`${d}/${f}`);
    common = list.map((f) => f + "\n" + read(f)).join("\n");
  }
  const dir = GAMES.includes(id) ? id : null;
  const own = filesOf(id).concat(dir ? ["README.md", "docker-compose.yml"].map((f) => `${dir}/${f}`).filter(exists) : []).map((f) => f + "\n" + read(f)).join("\n");
  const out = new Set();
  for (const [, code] of fs.readFileSync(noteOf(id), "utf8").matchAll(/`([^`\n]+)`/g))
    for (const w of code.match(/[A-Za-z_$][\w$]{3,}/g) || []) {
      const re = new RegExp(`(^|[^\\w$])${w.replace(/\$/g, "\\$")}($|[^\\w$])`);
      if (!re.test(own) && !re.test(common) && !exists(w) && !GAMES.includes(w)) out.add(w);
    }
  return [...out];
}

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith("--")), ids = args.filter((a) => !a.startsWith("--"));
const known = [...Object.keys(SYSTEMS), ...GAMES], noteOf = (id) => path.join(DIR, `${id}.md`);
const state = (id) => { const c = changed(id); return !fs.existsSync(noteOf(id)) ? "FEHLT" : c == null ? "nie geprüft" : c.length ? `! geändert: ${c.join(", ")}` : "aktuell"; };
if (flags.includes("--check")) {
  const bad = known.filter((id) => !fs.existsSync(noteOf(id)));
  for (const id of bad) console.log(`FEHLT docs/notes/${id}.md`);
  const old = known.filter((id) => !bad.includes(id) && state(id) !== "aktuell");
  if (old.length) console.log(`Zu prüfen (Code seit der Notiz geändert): ${old.join(", ")}`);
  let wrong = 0;
  for (const id of known) if (!bad.includes(id)) { const u = unknownNames(id); if (u.length) { wrong++; console.log(`docs/notes/${id}.md nennt, was es im Code nicht gibt: ${u.join(", ")}`); } }
  if (!bad.length) console.log(`${known.length} Notizen da, ${known.length - old.length} aktuell.`);
  process.exit(bad.length || wrong ? 1 : 0);
}
if (!ids.length) { for (const id of known) console.log(`${id.padEnd(18)} ${state(id)}`); process.exit(0); }
for (const id of ids) {
  if (!known.includes(id)) { console.error(`Unbekannt: ${id}. Es gibt: ${known.join(", ")}`); process.exit(1); }
  if (flags.includes("--stamp")) {
    if (!fs.existsSync(noteOf(id))) { console.error(`docs/notes/${id}.md fehlt noch.`); process.exit(1); }
    const s = stamps(); s[id] = Object.fromEntries(filesOf(id).map((f) => [f, hashOf(f)]));
    fs.writeFileSync(STAMPS, JSON.stringify(Object.fromEntries(Object.keys(s).sort().map((k) => [k, s[k]])), null, 1) + "\n");
    console.log(`${id}: Stand gemerkt (${filesOf(id).length} Dateien).`);
    continue;
  }
  if (!flags.includes("--index")) { console.log(fs.existsSync(noteOf(id)) ? fs.readFileSync(noteOf(id), "utf8").trimEnd() : `docs/notes/${id}.md fehlt.`); console.log(`\nStand der Notiz: ${state(id)}`); }
  if (!flags.includes("--note")) console.log(`\n--- Index (frisch aus dem Code) ---\n${index(id)}`);
}
