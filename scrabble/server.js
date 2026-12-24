// Scrabble server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const fs = require("fs");
const path = require("path");
const Game = require("./public/game.js");

// the word list (public/words.txt, made by scripts/make-words.sh; it is not in the repository): without it nothing is checked and the computer passes
try {
  Game.setWords(fs.readFileSync(path.join(__dirname, "public", "words.txt"), "utf8").split("\n").filter(Boolean));
  console.log(`Scrabble: ${Game.hasWords() ? "Wörterbuch geladen" : "Wörterbuch leer"}`);
} catch (e) { console.warn("Scrabble: public/words.txt fehlt (scripts/make-words.sh): Wörter werden nicht geprüft, der Computer setzt aus."); }

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "scrabble",
  title: "Scrabble",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ goal: Game.normGoal(msg.goal), check: Game.normCheck(msg.check), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ goal: room.goal, check: room.check == null ? 2 : room.check, level: room.level == null ? 2 : room.level, words: Game.hasWords() }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.goal != null) room.goal = Game.normGoal(msg.goal);
    if (msg.check != null) room.check = Game.normCheck(msg.check);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.goal, room.check, room.level),

  // Turn-based games need nothing more: the shared server lets the computer move after BOT_MS.
  // A game where everybody plays at once (like Sudoku) puts the pacing into the engine instead:
  //   Game.botPlan(state) -> { pi, delay, key } | null   (human pace, key changes only when the plan does)
  //   botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; },
  // The browser calls the same Game.botPlan for single player, so server and client never differ.
});
