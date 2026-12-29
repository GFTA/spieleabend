// Würmer server: the shared Spieleabend room server (../shared/room-server.js) with this game's engine. What somebody presses during a turn does not go
// through the normal state broadcast: {t:"i"} is played into the world here and handed on as it is, everybody else plays it back. Only when a turn
// ends or begins everybody gets the state. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");
const SETTINGS = { land: Game.normLand, each: Game.normEach, secs: Game.normSecs, arms: Game.normArms, level: Game.normLevel };

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "wuermer",
  title: "Würmer",
  maxPlayers: Game.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => Object.fromEntries(Object.entries(SETTINGS).map(([k, norm]) => [k, norm(msg[k])])),
  roomFields: (room) => Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, room[k]])),
  settings(room, msg) { for (const k of Object.keys(SETTINGS)) if (msg[k] != null) room[k] = SETTINGS[k](msg[k]); }, // the host changes these in the waiting room
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.land, room.each, room.secs, room.arms, room.level),

  // the engine picks which computer plays next (BOT_MS shortens the pause for tests)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; },

  handlers: {
    i(room, msg, c) {
      const S = room.state, pi = c.ws.pid; if (!S || !(pi >= 0) || !S.players[pi] || room.members[pi].lobby) return false; const a = { t: "i", n: msg.n, f: msg.f, r: msg.r }, stage = S.stage, res = Game.act(S, pi, a);
      if (!res.ok) { c.send(c.ws, { t: "off", n: S.n }); return false; } room.touched = Date.now(); const text = JSON.stringify(a); // the one who played it knows it already
      for (const ws of c.sockets.get(room.code) || []) if (ws !== c.ws && ws.pid != null && ws.readyState === 1 && ws.bufferedAmount < 262144) ws.send(text);
      return S.stage !== stage; // the turn is over: now everybody gets the state, and the clock for the next one starts
    }
  }
});
