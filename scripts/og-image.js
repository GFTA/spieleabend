#!/usr/bin/env node
// Draws start/public/og.png, the picture of the link preview (Discord, WhatsApp): name, number of games and the icon of every game in
// start/games.json. Run it again after adding or removing a game; scripts/check-games warns when the picture is out of date.
//   node scripts/og-image.js      needs Chrome or Chromium (CHROME=/path/to/it)
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), { execFileSync } = require("child_process");
const root = path.resolve(__dirname, ".."), PUB = path.join(root, "start", "public"), OUT = path.join(PUB, "og.png");
const ids = JSON.parse(fs.readFileSync(path.join(root, "start", "games.json"), "utf8")).map((g) => g.id);
const chrome = [process.env.CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error("Chrome/Chromium nicht gefunden, Pfad mit CHROME=… angeben."); process.exit(1); }

const uri = (f, type) => `data:${type};base64,${fs.readFileSync(f).toString("base64")}`, svg = (n) => uri(path.join(PUB, n + ".svg"), "image/svg+xml");
const font = (name, w, f) => `@font-face{font-family:"${name}";font-weight:${w};src:url(${uri(path.join(root, "shared", "fonts", f), "font/woff2")})}`;
const GAP = 14, cols = Math.ceil(ids.length / 3), size = Math.min(88, Math.floor((1040 - GAP * (cols - 1)) / cols));
const html = `<!doctype html><meta charset="utf-8"><style>
${font("Bowlby One", 400, "bowlby-one-latin-400-normal.woff2")}${font("Figtree", 400, "figtree-latin-400-normal.woff2")}${font("Figtree", 800, "figtree-latin-800-normal.woff2")}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;padding:0 80px;display:flex;flex-direction:column;justify-content:center;background:radial-gradient(700px 420px at 0 0,#3b2a5c,transparent 75%),radial-gradient(700px 420px at 100% 100%,#2a1f47,transparent 75%),#1a1426;color:#f4effc;font-family:Figtree}
.site{font-weight:800;font-size:25px;letter-spacing:.16em;color:#b9a6dc}
h1{font:400 122px/1.1 "Bowlby One";margin-left:-4px}h1 b{font-weight:400;color:#f2c230}
p{font-size:33px;line-height:1.35;color:#cfc2ea;margin:8px 0 34px}
.mark{position:absolute;right:80px;top:52px;width:140px}
.grid{display:grid;grid-template-columns:repeat(${cols},${size}px);gap:${GAP}px;justify-content:space-between}
.grid img{display:block;width:${size}px;height:${size}px;border-radius:22%;box-shadow:0 6px 14px rgba(0,0,0,.35)}
</style><img class="mark" src="${svg("logo-mark")}"><div class="site">COOL-KIDZ.NET</div><h1>Spiele<b>abend</b></h1>
<p>${ids.length} Spiele zusammen spielen, direkt im Browser.<br>Keine Anmeldung, einfach Link antippen.</p>
<div class="grid">${ids.map((id) => `<img src="${svg(id)}">`).join("")}</div>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "og-"));
try {
  const page = path.join(tmp, "og.html"), shot = path.join(tmp, "og.png");
  fs.writeFileSync(page, html);
  execFileSync(chrome, ["--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${path.join(tmp, "profile")}`, "--window-size=1200,630", `--screenshot=${shot}`, "file://" + page], { stdio: "ignore", timeout: 60000 });
  // the games in the picture, as a text field inside the PNG right after its header: scripts/check-games compares it with games.json
  const png = fs.readFileSync(shot), body = Buffer.from("tEXtgames\0" + ids.join(" ") + ";", "latin1"), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  if (png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630) throw new Error("Bild ist nicht 1200×630");
  len.writeUInt32BE(body.length - 4); crc.writeUInt32BE(zlib.crc32(body));
  fs.writeFileSync(OUT, Buffer.concat([png.subarray(0, 33), len, body, crc, png.subarray(33)]));
  console.log(`start/public/og.png: ${ids.length} Spiele`);
} finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
