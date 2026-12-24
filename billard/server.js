// Billard server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "billard",
  title: "Billard",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ goal: Game.normGoal(msg.goal), kind: Game.normKind(msg.kind), aid: Game.normAid(msg.aid), level: Game.normLevel(msg.level) }),
  roomFields: (room) => ({ goal: room.goal, kind: room.kind, aid: room.aid, level: room.level }),
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.goal != null) room.goal = Game.normGoal(msg.goal);
    if (msg.kind != null) room.kind = Game.normKind(msg.kind);
    if (msg.aid != null) room.aid = Game.normAid(msg.aid);
    if (msg.level != null) room.level = Game.normLevel(msg.level);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.goal, room.kind, room.aid, room.level),

  // the computer waits until the balls lie still on everybody's screen (BOT_MS shortens that for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; },

  handlers: {
    // the cue of the player on turn, a few times a second: goes straight to everybody else, nothing is stored
    aim(room, msg, ctx) {
      const pi = ctx.ws.pid, v = room.state && pi != null && pi >= 0 ? Game.checkAim(room.state, pi, msg.v) : null;
      if (!v) return false;
      const out = JSON.stringify({ t: "aim", pi, v });
      for (const ws of ctx.sockets.get(room.code) || []) if (ws !== ctx.ws && ws.pid != null && ws.readyState === 1) ws.send(out);
      return false; // no state broadcast
    }
  }
});
