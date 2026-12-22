// Roulette server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "roulette",
  title: "Roulette",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ spins: Game.normSpins(msg.spins), bank: Game.normBank(msg.bank), time: Game.normTime(msg.time) }),
  roomFields: (room) => ({ spins: room.spins, bank: room.bank, time: room.time }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.spins != null) room.spins = Game.normSpins(msg.spins);
    if (msg.bank != null) room.bank = Game.normBank(msg.bank);
    if (msg.time != null) room.time = Game.normTime(msg.time);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room),

  // everybody bets at once: the engine paces the computers (the clock itself is Game.tick)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});
