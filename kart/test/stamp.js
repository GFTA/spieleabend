// The mark of the files both sides must have alike (public/game.js, TRACKS). `node test/stamp.js` writes it anew; a test compares it
"use strict";
const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "../public"), file = path.join(dir, "game.js");
const mark = () => { const h = require("crypto").createHash("sha1"); for (const f of ["track.js", "tracks.js", "builder.js", "tracks2.js", "race.js"]) h.update(fs.readFileSync(path.join(dir, f))); return h.digest("hex").slice(0, 8); };
module.exports = { mark };
if (require.main === module) { fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/const TRACKS = "\w+"/, `const TRACKS = "${mark()}"`)); console.log(mark()); }
