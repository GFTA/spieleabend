// stdin: one word per line (hunspell unmunch). stdout: the Scrabble list: upper case, ß as SS, only letters A-Z ÄÖÜ, 2-15 letters, sorted, unique.
"use strict";
const lines = require("fs").readFileSync(0, "utf8").split("\n");
const set = new Set();
for (const raw of lines) {
  const w = raw.trim().toUpperCase();
  if (w.length >= 2 && w.length <= 15 && /^[A-ZÄÖÜ]+$/.test(w)) set.add(w);
}
process.stdout.write([...set].sort().join("\n") + "\n");
