#!/bin/sh
# Test stack for scripts/e2e/playtest (runs inside a node:22 container with the repo at /r): the hub on 18000 and every game on 18100+,
# rooms can be created over the socket (NODE_ENV=test), the computer is fast (BOT_MS) and plays for everybody (PLAYTEST_AUTOPLAY).
cd /r || exit 1
export PARTY_SECRET=testsecret NODE_ENV=test BOT_MS="${BOT_MS:-60}" DROP_GRACE_MS=0 PLAYTEST_AUTOPLAY=1
LIST=$(node -e 'console.log(require("./start/games.json").map((g) => g.id).join(" "))')
node -e '
  const games = require("/r/start/games.json"); let port = 18100;
  require("fs").writeFileSync("/tmp/pt-games.json", JSON.stringify(games.map((g) => Object.assign({}, g, { status: `http://127.0.0.1:${port++}/info` }))));'
port=18100
for g in $LIST; do
  [ -d "$g/node_modules/ws" ] || (cd "$g" && npm ci --omit=dev --silent >/dev/null 2>&1)
  (cd "$g" && DATA_DIR=/tmp/data-$g PORT=$port node server.js >/tmp/$g.log 2>&1 &)
  port=$((port + 1))
done
cd start && GAMES_FILE=/tmp/pt-games.json PORT=18000 PUBLIC_URL=http://127.0.0.1:18000 exec node server.js
