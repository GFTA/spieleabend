# Shared by playtest, run and run-chaos (source it): the Playwright module and the local test stack (hub plus every game in one container).
# STACK_NAME, HUB_PORT and GAME_PORT (the first game's port, the others follow) let two runs live side by side.
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../.." && pwd); MOD=${E2E_MOD:-/tmp/pwt/mod}
STACK_NAME=${STACK_NAME:-sa-playtest}; HUB_PORT=${HUB_PORT:-18000}; GAME_PORT=${GAME_PORT:-18100}
PW_IMAGE=mcr.microsoft.com/playwright:v1.48.0-jammy
need_module() { [ -d "$MOD/node_modules/playwright" ] || { mkdir -p "$MOD" && docker run --rm -v "$MOD":/m -w /m node:22-alpine sh -c 'npm init -y >/dev/null && npm i playwright@1.48.0 >/dev/null 2>&1'; }; }
stack_down() { docker rm -f "$STACK_NAME" >/dev/null 2>&1; }
stack_up() { # $1: 1 = the computer plays every seat (playtest), empty = people play
  stack_down
  docker run -d --name "$STACK_NAME" --network host -e PLAYTEST_AUTOPLAY="$1" -e HUB_PORT="$HUB_PORT" -e GAME_PORT="$GAME_PORT" -v "$REPO":/r node:22-alpine sh /r/scripts/e2e/playtest-stack.sh >/dev/null || exit 2
  i=0; until curl -sf "http://127.0.0.1:$HUB_PORT/status.json" | grep -q '"online"' && ! curl -sf "http://127.0.0.1:$HUB_PORT/status.json" | grep -q '"online":false'; do
    i=$((i + 1)); [ $i -gt 150 ] && { echo "the test stack did not come up completely"; docker logs "$STACK_NAME" 2>&1 | tail -5; stack_down; exit 2; }; sleep 2
  done
}
