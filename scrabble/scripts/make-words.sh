#!/bin/sh
# Builds public/words.txt, the German word list Scrabble checks words against (one upper-case word per line, ß as SS, sorted).
# Source: Debian's hunspell-de-de (igerman98, GPL-2.0/GPL-3.0). The list is NOT committed (it stays out of this MIT repository):
# every machine that builds or runs the game makes it once with this script. Needs docker (or: apt install hunspell-de-de hunspell-tools).
set -e
cd "$(dirname "$0")/.."
docker run --rm -v "$PWD/scripts:/s:ro" debian:trixie-slim sh -c '
  apt-get update -qq >/dev/null && apt-get install -y -qq hunspell-de-de hunspell-tools nodejs >/dev/null 2>&1
  unmunch /usr/share/hunspell/de_DE.dic /usr/share/hunspell/de_DE.aff 2>/dev/null | node /s/make-words.js' > public/words.txt.tmp
mv public/words.txt.tmp public/words.txt
echo "public/words.txt: $(wc -l < public/words.txt) Wörter"
