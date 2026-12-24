// Codenames server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "codenames",
  title: "Codenames",
  maxPlayers: Game.MAX_PLAYERS,
  minPlayers: Game.MIN_PLAYERS,
  watchers: 20,
  hostHandover: true,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ time: Game.normTime(msg.time), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ time: room.time, level: room.level == null ? 2 : room.level }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.time != null) room.time = Game.normTime(msg.time);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), { time: room.time, level: room.level }),

  // the pace of the computers comes from the engine (human pace unless BOT_MS is set for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});
