// Skyjo server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "skyjo",
  title: "Skyjo",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ target: Game.normTarget(msg.target), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ target: room.target, level: room.level == null ? 2 : room.level }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.target != null) room.target = Game.normTarget(msg.target);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.target, room.level),

  // the computer paces itself in human time, per step of a turn (tests shorten the pause with BOT_MS)
  botPlan(room, ctx) {
    const plan = Game.botPlan(room.state);
    if (plan && process.env.BOT_MS) plan.delay = ctx.BOT_MS;
    return plan;
  }
});
