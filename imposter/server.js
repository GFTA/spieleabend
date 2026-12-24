// Imposter server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "imposter",
  title: "Imposter",
  maxPlayers: Game.MAX_PLAYERS,
  minPlayers: Game.MIN_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ mode: Game.normMode(msg.mode), imps: Game.normImps(msg.imps), rounds: Game.normRounds(msg.rounds), laps: Game.normLaps(msg.laps), time: Game.normTime(msg.time) }),
  roomFields: (room) => ({ mode: room.mode, imps: room.imps, rounds: room.rounds, laps: room.laps, time: room.time }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.mode != null) room.mode = Game.normMode(msg.mode);
    if (msg.imps != null) room.imps = Game.normImps(msg.imps);
    if (msg.rounds != null) room.rounds = Game.normRounds(msg.rounds);
    if (msg.laps != null) room.laps = Game.normLaps(msg.laps);
    if (msg.time != null) room.time = Game.normTime(msg.time);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), { mode: room.mode, imps: room.imps, rounds: room.rounds, laps: room.laps, time: room.time }),

  // the engine paces the computers (human pace unless BOT_MS is set for tests) and runs the clock (Game.tick)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});
