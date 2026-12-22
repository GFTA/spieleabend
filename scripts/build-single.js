// Builds <game>/dist/<game>.html: the single player mode as one self-contained file that opens straight from a phone's
// downloads, without a server. Every local stylesheet, script and font the page links is put into it; only the tutorial needs the server.
//   node scripts/build-single.js <game>     (or in the game's folder: npm run build:single)
"use strict";
const fs = require("fs"), path = require("path");

const id = process.argv[2] || "", root = path.join(__dirname, ".."), pub = path.join(root, id, "public"), shared = path.join(root, "shared");
if (!/^[a-z0-9]+$/.test(id) || !fs.existsSync(path.join(pub, "index.html"))) { console.error("Aufruf: node scripts/build-single.js <spiel>"); process.exit(1); }
const find = (f) => {
  const file = [path.join(pub, f), path.join(shared, f)].find((p) => fs.existsSync(p));
  if (!file) { console.error(`${id}/public/index.html: ${f} gibt es nicht`); process.exit(1); }
  return file;
};
const fonts = (css) => css.replace(/url\((fonts\/[\w.-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(find(f)).toString("base64")})`);

const html = fs.readFileSync(path.join(pub, "index.html"), "utf8")
  .replace(/<link rel="stylesheet" href="([\w.-]+)">/g, (_, f) => `<style>\n${fonts(fs.readFileSync(find(f), "utf8"))}</style>`)
  .replace(/<script src="([\w.-]+)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(find(f), "utf8").replace(/<\/script/gi, "<\\/script")}\n</script>`)
  .replace(/^<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/gm, ""); // files that only exist on the server
const out = path.join(root, id, "dist", `${id}.html`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`geschrieben: ${out} (${Math.round(html.length / 1024)} KB)`);
