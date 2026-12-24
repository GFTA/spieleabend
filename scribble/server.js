// Scribble server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
// Strokes of the drawing do not go through the normal state broadcast: the person drawing sends small
// batches ({t:"draw"}), the server checks them and passes them on to everybody else in the room.
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "scribble",
  title: "Scribble",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ rounds: Game.normRounds(msg.rounds), time: Game.normTime(msg.time), words: Game.normWords(msg.words), hints: Game.normHints(msg.hints), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ rounds: room.rounds, time: room.time, words: room.words, hints: room.hints, level: room.level == null ? 2 : room.level }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.rounds != null) room.rounds = Game.normRounds(msg.rounds);
    if (msg.time != null) room.time = Game.normTime(msg.time);
    if (msg.words != null) room.words = Game.normWords(msg.words);
    if (msg.hints != null) room.hints = Game.normHints(msg.hints);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room),

  // the computers only guess; the engine plans when (human pace unless BOT_MS is set for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; },

  handlers: {
    draw(room, msg, ctx) {
      const S = room.state, pi = ctx.ws.pid;
      if (!S || pi == null || pi < 0) return false;
      if (S.phase === "reveal" && S.lastTurn && S.lastTurn.pi === pi) return false; // the last strokes were on their way when the turn ended
      const res = Game.draw(S, pi, msg.ops);
      if (!res.ok) { ctx.err(res.error); return false; }
      const out = JSON.stringify({ t: "draw", from: res.from, n: res.n, ops: res.ops });
      for (const ws of ctx.sockets.get(room.code) || []) if (ws !== ctx.ws && ws.pid != null && ws.readyState === 1) ws.send(out);
      return false; // no state broadcast for strokes
    },
    drawsync(room, msg, ctx) { // somebody missed a batch or joined late: send the whole page
      if (!room.state) return false;
      ctx.send(ctx.ws, Object.assign({ t: "draw", full: true }, Game.drawFull(room.state)));
      return false;
    }
  }
});
