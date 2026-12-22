#!/bin/sh
# Local test stack for scripts/e2e (runs inside a node:22 container with the repo at /r, see lib.sh): the hub on HUB_PORT and every game on
# GAME_PORT and up, rooms can be created over the socket (NODE_ENV=test), the computer is fast (BOT_MS). With PLAYTEST_AUTOPLAY=1 it plays for everybody.
cd /r || exit 1
export PARTY_SECRET=test NODE_ENV=test BOT_MS="${BOT_MS:-60}" DROP_GRACE_MS=0
[ -n "$PLAYTEST_AUTOPLAY" ] || unset PLAYTEST_AUTOPLAY
HUB_PORT=${HUB_PORT:-18000}; GAME_PORT=${GAME_PORT:-18100}
LIST=$(node -e 'console.log(require("./start/games.json").map((g) => g.id).join(" "))')
P0=$GAME_PORT node -e '
  const games = require("/r/start/games.json"); let port = +process.env.P0;
  require("fs").writeFileSync("/tmp/pt-games.json", JSON.stringify(games.map((g) => Object.assign({}, g, { status: `http://127.0.0.1:${port++}/info` }))));'
port=$GAME_PORT
for g in $LIST; do
  [ -d "$g/node_modules/ws" ] || (cd "$g" && npm ci --omit=dev --silent >/dev/null 2>&1)
  (cd "$g" && DATA_DIR=/tmp/data-$g PORT=$port node server.js >/tmp/$g.log 2>&1 &)
  port=$((port + 1))
done
cd start && GAMES_FILE=/tmp/pt-games.json PORT=$HUB_PORT PUBLIC_URL=http://127.0.0.1:$HUB_PORT exec node server.js
