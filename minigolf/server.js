// Minigolf server: the shared Spieleabend room server (../shared/room-server.js) with this game's engine. Everybody plays at once; the hole's
// clock and the pause between two holes come from the engine (nextDeadline/tick).
// Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

const SETTINGS = { course: Game.normCourse, holes: Game.normHoles, limit: Game.normLimit, level: Game.normLevel, kind: Game.normKind };

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "minigolf",
  title: "Minigolf",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp vorbei!", "Gut gespielt!"],

  newRoom: (msg) => Object.fromEntries(Object.entries(SETTINGS).map(([k, norm]) => [k, norm(msg[k])])),
  roomFields: (room) => Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, room[k]])),
  settings(room, msg) { for (const k of Object.keys(SETTINGS)) if (msg[k] != null) room[k] = SETTINGS[k](msg[k]); }, // the host changes these in the waiting room
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.course, room.holes, room.limit, room.level, room.kind),

  // the engine picks which computer strikes next (BOT_MS shortens the pause for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});
