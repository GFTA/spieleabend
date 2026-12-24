// Werwolf server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "werwolf",
  title: "Werwolf",
  maxPlayers: Game.MAX_PLAYERS,
  minPlayers: Game.MIN_PLAYERS,
  watchers: 20,
  hostHandover: true,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ mode: Game.normMode(msg.mode), tempo: Game.normTempo(msg.tempo), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ mode: room.mode, tempo: room.tempo, level: room.level == null ? 2 : room.level }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.mode != null) room.mode = Game.normMode(msg.mode);
    if (msg.tempo != null) room.tempo = Game.normTempo(msg.tempo);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), { mode: room.mode, tempo: room.tempo, level: room.level }),

  // The room's own chat would let the dead and the sleeping talk to everybody: while a game runs all talk goes through the game ({t:"say"}),
  // where the engine decides who hears it. Reactions are for the living, by day.
  chatBlock(room, pid, what) {
    const S = room.state;
    if (S.phase === "roundEnd") return null;
    if (what === "react") return pid >= 0 && Game.channels(S, pid).includes("day") ? null : "Gerade nicht.";
    return "Während der Partie schreibst du im Spiel-Chat.";
  },

  // the pace of the computers comes from the engine (human pace unless BOT_MS is set for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});
