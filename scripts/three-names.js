// A 3D game brings its own small three.min.js with only the names it needs. A name that is missing there is just `undefined` in the browser: this finds it.
// Used by the tests of the 3D games: require("../../scripts/three-names.js")(folder of the game) -> ["world.js: NormalBlending", …]
const fs = require("fs"), path = require("path"), vm = require("vm");
module.exports = (game) => {
  const dir = path.join(game, "public"), box = { console, performance, TextDecoder, setTimeout, document: { createElementNS: () => ({}) } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(dir, "three.min.js"), "utf8") + "\n;globalThis.NAMES = THREE;", box);
  const out = new Set();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".js") || f === "three.min.js") continue;
    for (const m of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/\b(?:T|THREE)\.([A-Z][a-z]\w+)/g)) if (!(m[1] in box.NAMES)) out.add(`${f}: ${m[1]}`);
  }
  return [...out];
};
