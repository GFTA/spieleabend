#!/usr/bin/env node
// Conformance check: does every game follow the shared Spieleabend conventions (ARCHITECTURE.md)?
//   scripts/check-games            check all games listed in start/games.json
//   scripts/check-games <id> ...   check only these games
// Exits 1 with one line per problem. No dependencies, runs in CI and after scripts/new-game.
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const read = (...p) => { try { return fs.readFileSync(path.join(root, ...p), "utf8"); } catch { return null; } };
const exists = (...p) => fs.existsSync(path.join(root, ...p));

const games = JSON.parse(read("start", "games.json"));
const strict = process.argv.includes("--strict"); // new games: warnings count as problems
const only = process.argv.slice(2).filter((a) => a !== "--strict");
const ids = only.length ? only : games.map((g) => g.id);
const problems = [];
const bad = (id, msg) => problems.push(`${id}: ${msg}`);
const warnings = []; // older games may lack these; they are reported but do not fail the CI
const warn = (id, msg) => (strict ? bad : (i, m) => warnings.push(`warning ` + i + `: ` + m))(id, msg);

const PAGE_ORDER = ["kit.css", "skins.css", "room-ui.css", "avatars.js", "progress.js", "profile.js", "skins.js", "kit.js", "room-ui.js", "home-ui.js", "game.js", "app.js"];
const REQUIRED_FILES = [
  "server.js", "Dockerfile", "docker-compose.yml", "docker-compose.tunnel.yml", "package.json", "package-lock.json", "README.md",
  "public/index.html", "public/app.js", "public/game.js", "public/sw.js", "public/tour.js", "public/manifest.webmanifest", "public/icon.svg",
  "test/game.test.js", "test/server.test.js",
];

const dockerfiles = new Set(ids.map((id) => read(id, "Dockerfile")).filter(Boolean));
const reference = (read("scripts", "game-template", "Dockerfile") || "");
const ports = new Map();
const readme = read("README.md") || "";
// the colour of every card on the start page; the game itself wears the same one (--game-tint)
const tint = {};
{ const m = /const TINT = \{([\s\S]*?)\};/.exec(read("start/public/index.html") || ""); if (m) for (const x of m[1].matchAll(/(\w+):\s*"(#[0-9a-fA-F]{6})"/g)) tint[x[1]] = x[2].toLowerCase(); }

for (const id of ids) {
  if (!exists(id)) { bad(id, "folder does not exist"); continue; }
  const entry = games.find((g) => g.id === id);
  if (!entry) bad(id, "missing in start/games.json (id, name, title, desc, players, url, max, status)");
  else for (const k of ["name", "title", "desc", "players", "url", "max", "status"]) if (entry[k] == null) bad(id, `start/games.json entry has no "${k}"`);
  if (!exists("start", "public", `${id}.svg`)) bad(id, `start/public/${id}.svg (tile icon) is missing`);
  if (!readme.includes(`[\`${id}/\`](${id}/)`)) bad(id, "no row in the table of the root README.md");

  for (const f of REQUIRED_FILES) if (!exists(id, f)) bad(id, `${f} is missing`);

  const server = read(id, "server.js") || "";
  if (!server.includes("../shared/room-server.js")) bad(id, "server.js must use ../shared/room-server.js (no own socket/room code)");
  if (!/\bdir:\s*__dirname\b/.test(server) || !/\bGame\b/.test(server) || !/\bmaxPlayers:/.test(server)) bad(id, "server.js adapter needs dir, Game and maxPlayers");
  if (/require\(["'](ws|express|socket\.io)["']\)/.test(server)) bad(id, "server.js must not require ws/express/socket.io itself, the shared server does");

  const engine = read(id, "public", "game.js") || "";
  const code = engine.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  if (/\b(document|window|navigator)\.|\blocalStorage\b|\balert\(/.test(code)) bad(id, "public/game.js must be a pure engine: no document/window/localStorage (it also runs on the server)");
  if (!/module\.exports|typeof module/.test(engine)) bad(id, "public/game.js must export for node (UMD: module.exports + global)");

  const page = read(id, "public", "index.html") || "";
  let last = -1;
  for (const f of PAGE_ORDER) {
    const at = page.search(new RegExp(`(src|href)="[^"]*${f.replace(".", "\\.")}[^"]*"`));
    if (at < 0) { bad(id, `public/index.html does not load ${f}`); continue; }
    if (at < last) bad(id, `public/index.html loads ${f} too early (order: ${PAGE_ORDER.join(", ")})`);
    last = Math.max(last, at);
  }
  // card games: cards.css/cards.js sit between room-ui.css and game.js, and replace hand-made drag/flight code
  if (/cards\.js/.test(page)) {
    const cj = page.search(/src="[^"]*cards\.js/), hj = page.search(/src="[^"]*home-ui\.js/), gj = page.search(/src="[^"]*game\.js/);
    if (cj < hj || cj > gj) bad(id, "public/index.html: cards.js belongs between home-ui.js and game.js");
    if (!/cards\.css/.test(page)) bad(id, "public/index.html loads cards.js but not cards.css");
  }
  if (!/<meta name="viewport"[^>]*viewport-fit=cover/.test(page)) bad(id, "index.html needs the viewport meta with viewport-fit=cover");
  if (!/manifest\.webmanifest/.test(page)) bad(id, "index.html does not link manifest.webmanifest");

  const app = read(id, "public", "app.js") || "";
  if (!/\bRoomUI\s*\(/.test(app)) bad(id, "app.js must create the room client with RoomUI(...), not its own WebSocket code");
  if (/new WebSocket/.test(app)) bad(id, "app.js opens its own WebSocket; RoomUI owns the connection");
  if (!/id="game"[^>]*data-land="(side|own)"/.test(page) && !/orientation:\s*landscape/.test(page)) warn(id, "index.html has no layout for a phone on its side: <section id=\"game\" data-land=\"side\"> (shared/kit.css) , data-land=\"own\" when the normal layout already fits, or an own landscape media query");
  if (!/\bHomeUI\s*\(/.test(app)) bad(id, "app.js must build the single-player line-up with HomeUI(...)");
  if (!/roundEndFooter/.test(app)) bad(id, "app.js: the round/game end screen must use UI.roundEndFooter(...) (back to the waiting room, back to start, look at result)");
  if (!/^\s+early: \(V\) =>/m.test(app) || !/UI\.endGame\(/.test(app) || !new RegExp(`^\\s+id: "${id}",`, "m").test(app)) bad(id, "app.js: RoomUI needs `id` and `early(V)`, and the local menu UI.endGame(...): every game can be ended at any time and what was played counts");
  if (/rematchStatus\(/.test(app) && !/roundEndFooter/.test(app)) bad(id, "app.js: use UI.roundEndFooter instead of hand-made round-end buttons");
  if (!/profile\.result|\.profile\.|Profile\./.test(app) && !/profile/.test(app)) bad(id, "app.js never records a result in the profile (profile.result at the end of a round)");
  if (/sizeLabel:\s*"/.test(app) && !/--cs\b/.test(page + app + (read(id, "public", "board.js") || ""))) warn(id, "the size setting does nothing: no --cs in the page. Use it, or pass sizeLabel: null to Spieleabend.look");
  if (!/Spieleabend\.look|\bK\.look\(|\.look\(/.test(app)) bad(id, "app.js must call Spieleabend.look() (table design + avatar)");

  const cardGame = /class="card\b|\.card\b|cardHTML/.test(app);
  // one address for everything (ARCHITECTURE.md "Eine Adresse"): the game lives under /g/<id>/, so no absolute paths in the client
  { const files = ["public/app.js", "public/game.js", "public/sw.js", "public/tour.js", "public/index.html", "public/manifest.webmanifest"];
    for (const f of files) {
      const src = (read(id, f) || "").split("\n");
      src.forEach((line, i) => { if (/(["'`(])\/(info|ws|vendor\/|party-|[a-z0-9]+-server|sw\.js|manifest)/.test(line.replace(/^\s*\/\/.*$/, ""))) bad(id, `${f}:${i + 1} absolute path: the game runs under /g/${id}/, use a relative one ("info", "ws", "vendor/qrcode.js")`); });
    }
    if (entry && !/^\/g\/[a-z0-9]+\/$/.test(entry.url)) bad(id, `start/games.json url must be "/g/${id}/" (one address for everything), is "${entry.url}"`);
    if (!/HUB_URL/.test(read(id, "docker-compose.yml") || "")) bad(id, "docker-compose.yml: environment HUB_URL is missing (old subdomain redirect)"); }
  // after a game everybody goes back to the waiting room (no rematch vote): the "back" button must send {t:"lobby"} when the game is over
  if (!/(wsSend|send)\(\{ t: "lobby" \}\)/.test(app)) bad(id, 'app.js: the round-end "Zurück in den Warteraum" button must send { t: "lobby" } after the game is over (see viergewinnt/public/app.js)');
  // start screen and waiting room are one shared view: the game brings its picture and its settings, nothing else
  const home = (/<section id="home"[\s\S]*?<\/section>/.exec(page) || [""])[0];
  if (!/<template data-slot="scene"><svg viewBox="0 0 1200 420"[\s\S]{200,}?<\/svg><\/template>/.test(home)) bad(id, 'public/index.html: #home needs its own picture: <template data-slot="scene"><svg viewBox="0 0 1200 420">…</svg></template>');
  if (!/<template data-slot="settings">/.test(home) || /class="(hero|tagline|homebar)"|id="(myName|modeTabs|oppBox)"/.test(home)) bad(id, "public/index.html: #home only holds h1 and the scene/main/settings templates, home-ui.js builds the rest (see ARCHITECTURE.md)");
  // every game has its colour (the one of its card on the start page): a glow at the top and behind the picture of its start screen
  const own = (/--game-tint\s*:\s*(#[0-9a-fA-F]{6})/.exec(page) || [])[1];
  if (!own) bad(id, "public/index.html: :root needs --game-tint:#rrggbb (the colour of the game, see start/public/index.html TINT)");
  if (!tint[id]) bad(id, "start/public/index.html: TINT has no colour for this game");
  else if (own && own.toLowerCase() !== tint[id]) bad(id, `the colour of the card (start/public/index.html TINT ${tint[id]}) and --game-tint (${own}) must be the same`);
  if (!new RegExp(`\\b${id}: "`).test((/const GAME_NAMES = \{[\s\S]*?\};/.exec(read("shared", "skins.js") || "") || [""])[0])) bad(id, "shared/skins.js: GAME_NAMES has no name for this game (profile card)");

  // every round has its own number: the engine counts S.uid up once per newGame/startRound, view() sends it as rid, and the key for
  // confetti and statistics starts with it. A key made of the round counter repeats after a rematch, and then a game is not counted.
  if (!/`\$\{\s*\w+\.rid\s*\}:/.test(app)) bad(id, "app.js: the result key (profile.result, confetti) must start with the round's own number: `${V.rid}:…`");
  try {
    const G = require(path.join(root, id, "public", "game.js")), make = () => G.newGame([{ name: "A" }, { name: "B" }]);
    const views = [make(), make(), make()].map((S) => G.view(S, 0));
    if (!views.every((v) => Number.isInteger(v.rid))) bad(id, "game.js: view() must send rid: S.uid (a whole number, set once per newGame/startRound)");
    else if (new Set(views.map((v) => v.rid)).size === 1) bad(id, "game.js: S.uid must differ from game to game (random start, then +1 per round)");
    if (!views.every((v) => Array.isArray(v.log))) bad(id, "game.js: view() must always have log (an array)");
  } catch (e) { bad(id, `game.js: newGame([{ name }, { name }]) and view(S, 0) must work with the default settings (${e.message})`); }
  // between rounds nobody is on turn (cur is -1 or somebody else): the human at seat 0 asks for the next round
  if (/G\.act\(\s*L\s*,\s*L\.cur\s*,\s*(a\s*\)|\{\s*t:\s*"next")/.test(app)) bad(id, 'app.js: single player must send { t: "next" } for seat 0, not for L.cur (-1 at the end of a round): G.act(L, a.t === "next" ? 0 : L.cur, a)');
  // options RoomUI does not have (any more)
  { const at = app.search(/\bRoomUI\s*\(/), opts = at < 0 ? "" : app.slice(at, at + app.slice(at).search(/\n  \}\);/)), left = ["avatars", "setAvatar", "watchers", "standIn"].filter((k) => new RegExp(`(^|[\\s,{])${k}\\s*[:(]`, "m").test(opts));
    if (left.length) bad(id, `app.js: RoomUI has no option ${left.join(", ")} (any more)`); }
  if (cardGame && /pointerdown/.test(app) && /(^|[^-\w])ghost\b/i.test(app) && !/\bCards\.dnd\s*\(/.test(app)) warn(id, "app.js drags cards by hand (pointerdown + ghost): use Cards.dnd(...) from shared/cards.js");
  if (cardGame && /\.animate\(/.test(app) && /(^|[^-\w])ghost\b/i.test(app) && !/\bCards\.(flights|fly)\s*\(/.test(app)) warn(id, "app.js flies cards by hand (ghost + animate): use Cards.flights(...) or Cards.fly(...) from shared/cards.js");

  const docker = read(id, "Dockerfile");
  if (docker && reference && docker !== reference) bad(id, "Dockerfile differs from scripts/game-template/Dockerfile (must be identical in every game)");
  const compose = read(id, "docker-compose.yml") || "";
  const port = compose.match(/\$\{[A-Z0-9_]+:-(\d+)\}:8080/);
  if (!port) bad(id, 'docker-compose.yml needs ports: "${…_PORT:-N}:8080"');
  else if (ports.has(port[1])) bad(id, `default host port ${port[1]} is already used by ${ports.get(port[1])}`);
  else ports.set(port[1], id);
  if (!/context:\s*\.\./.test(compose) || !/GAME:\s*\S+/.test(compose)) bad(id, "docker-compose.yml must build from the repo root (context: .., args GAME)");
  const name = compose.match(/container_name:\s*(\S+)/);
  if (entry && name && !entry.status.startsWith(`http://${name[1]}:8080/`)) bad(id, `games.json status ${entry.status} does not point at container_name ${name[1]}`);
  if (!/PARTY_SECRET/.test(compose)) bad(id, "docker-compose.yml must pass PARTY_SECRET through");

  // skins (shared/skins.css contract): dice and card backs of a game take the player's look and fall back to the game's own
  if (/^\.die\{/m.test(page) && !/\.die\{[^}]*var\(--die-bg/.test(page)) bad(id, "public/index.html: .die must read the skin: background:var(--die-bg,<own colour>) (see the contract in shared/skins.css)");
  if (/^\.(card\.back|card-back|tile\.back)\s*\{/m.test(page) && !/var\(--back-bg/.test(page)) bad(id, "public/index.html: the card back must read the skin: background:var(--back-bg,<own look>) (see the contract in shared/skins.css)");

  const sw = read(id, "public", "sw.js") || "";
  if (sw && !/\bSHELL\b|\bASSETS\b|addAll/.test(sw)) bad(id, "public/sw.js has no precache list");

  // tutorial: steps for shared/tutorial.js, and every #id it points at must exist in the page or be built by app.js
  const tour = read(id, "public", "tour.js");
  if (tour != null) {
    if (!/Tutorial\.define\(/.test(tour)) bad(id, "public/tour.js must call Tutorial.define({ steps })");
    const nSteps = (tour.match(/\btext:/g) || []).length;
    if (nSteps < 4) bad(id, `public/tour.js has only ${nSteps} steps with text (at least 4)`);
    const appJs = read(id, "public", "app.js") || "";
    if (!/\bseed:\s*\d+/.test(tour) || !/\bgame:\s*\(/.test(tour)) bad(id, "public/tour.js must be scripted: seed: <n> and game: (args) => fixed newGame args (find the seed with scripts/tour-seed.js)");
    if (!/Tutorial\.held\(\)/.test(appJs)) bad(id, "public/app.js: the computer's timer must wait while Tutorial.held() is true");
    const missing = new Set();
    for (const m of tour.replace(/\/\/.*$/gm, "").matchAll(/#([A-Za-z][\w-]*)/g)) {
      if (!page.includes(`id="${m[1]}"`) && !appJs.includes(m[1])) missing.add("#" + m[1]);
    }
    if (missing.size) bad(id, `public/tour.js points at elements that do not exist: ${[...missing].join(", ")}`);
  }

  const tests = exists(id, "test") ? fs.readdirSync(path.join(root, id, "test")) : [];
  if (!tests.some((f) => /server/.test(f))) bad(id, "test/ needs a server test (a real websocket round through the shared server)");
  const gt = read(id, "test", "game.test.js") || "";
  if ((gt.match(/\btest\(|\bit\(/g) || []).length < 5) bad(id, "test/game.test.js has fewer than 5 tests");
  const all = tests.map((f) => read(id, "test", f) || "").join("\n");
  if (!/botMove|botPlan|botLevel/.test(all)) warn(id, "no test lets the computer play (botMove/botPlan/botLevel must make legal moves and finish a round)");
  if (!/Date\.now\(\)|performance\.now|hrtime/.test(all)) warn(id, "no timing test: the engine runs on the server's only thread, bound generation/bot time in a test");
  if (!/constructor|__proto__/.test(all)) warn(id, "no hostile-input test: act() must reject messages like {t:\"buy\", id:\"constructor\"} without changing the state");
  if (!/roundEnd|over/.test(all)) warn(id, "no test reaches the round end");
}

// private details must never end up in the public repo
if (!only.length) {
  if (!/^\.env$/m.test(read(".gitignore") || "")) problems.push(".gitignore: must ignore .env (PARTY_SECRET lives there)");
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if ([".git", "node_modules", "data", ".env"].includes(e.name)) continue;
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) walk(rel); else files.push(rel);
    }
  })("");
  const SECRET = /192\.168\.178\.|\bhp[ -]?mini\b|debian-main|\.cfargotunnel\.com|PARTY_SECRET\s*=\s*[A-Za-z0-9]{8,}/i;
  for (const f of files) {
    if (f === "scripts/check-games.js" || /\.(png|ico|lock)$|package-lock/.test(f)) continue;
    const text = read(f);
    if (text && SECRET.test(text)) problems.push(`${f}: contains home-network or secret details, keep them out of the repo`);
  }
}

// neighbours on the start page must not look alike: the card colours of games that follow each other in games.json differ by 30 degrees of hue or more
{
  const hue = (h) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1; const k = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return k * 60; };
  const order = JSON.parse(read("start/games.json") || "[]").map((g) => g.id);
  for (let i = 1; i < order.length; i++) {
    const a = tint[order[i - 1]], b = tint[order[i]];
    if (!a || !b) continue;
    const ha = hue(a), hb = hue(b), d = Math.abs(ha - hb), dist = Math.min(d, 360 - d);
    if (ha >= 0 && hb >= 0 && dist < 30) warnings.push(`warning start/public/index.html TINT: ${order[i - 1]} (${a}) and ${order[i]} (${b}) are neighbours with nearly the same colour (${Math.round(dist)} degrees apart)`);
  }
}
// the picture of the link preview shows every game (scripts/og-image.js writes the list of games into the PNG)
{
  const list = ((read("start/public/og.png") || "").slice(0, 4000).match(/tEXtgames\0([a-z0-9 ]+);/) || [])[1], now = JSON.parse(read("start/games.json") || "[]").map((g) => g.id).join(" ");
  if (list !== now) warnings.push("warning start/public/og.png: the link preview shows other games than start/games.json, run node scripts/og-image.js");
}
if (warnings.length) console.warn(warnings.join("\n") + "\n");
if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s). The rules are explained in ARCHITECTURE.md and AGENTS.md.`);
  process.exit(1);
}
console.log(`ok: ${ids.length} game(s) follow the shared conventions`);
