// Imposter server: the shared Spieleabend room server (../shared/room-server.js) with this game's
// engine. Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

const Game = require("./public/game.js");
const atTable = (room) => !!room.state && room.state.place === 2;

const app = module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "imposter",
  title: "Imposter",
  maxPlayers: Game.MAX_PLAYERS,
  minPlayers: Game.MIN_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Knapp daneben!", "Gut gespielt!"],

  newRoom: (msg) => ({ mode: Game.normMode(msg.mode), imps: Game.normImps(msg.imps), rounds: Game.normRounds(msg.rounds), laps: Game.normLaps(msg.laps), time: Game.normTime(msg.time), place: Game.normPlace(msg.place) }),
  roomFields(room) {
    // At the table a phone that locks itself drops out all the time while its person sits right there: nobody is asked whether the computer
    // should take over (the same as when they vote "warten"). The host can still move on for them or put a computer on the seat.
    if (atTable(room) && room.leaveVote) { room.members[room.leaveVote.seat].waited = true; delete room.leaveVote; }
    return { mode: room.mode, imps: room.imps, rounds: room.rounds, laps: room.laps, time: room.time, place: Game.normPlace(room.place) };
  },
  settings(room, msg) { // the host changes these in the waiting room
    if (msg.mode != null) room.mode = Game.normMode(msg.mode);
    if (msg.imps != null) room.imps = Game.normImps(msg.imps);
    if (msg.rounds != null) room.rounds = Game.normRounds(msg.rounds);
    if (msg.laps != null) room.laps = Game.normLaps(msg.laps);
    if (msg.time != null) room.time = Game.normTime(msg.time);
    if (msg.place != null) room.place = Game.normPlace(msg.place);
  },
  newGame: (room, players) => Game.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), { mode: room.mode, imps: room.imps, rounds: room.rounds, laps: room.laps, time: room.time, place: room.place }),

  // the engine paces the computers (human pace unless BOT_MS is set for tests) and runs the clock (Game.tick)
  botPlan(room, ctx) { const p = Game.botPlan(room.state); if (p && process.env.BOT_MS) p.delay = ctx.BOT_MS; return p; }
});

// A table that talks touches no phone: the room must not count as abandoned after a few minutes. It is kept for up to TALK_MS after the last
// tap of a person (the computers and the clock do not count).
const TALK_MS = 30 * 60 * 1000, kept = new WeakMap(); // room -> { at: the time written here, tap: the last real one }
app.keepTables = (now = Date.now()) => {
  for (const room of app.rooms.values()) {
    if (!atTable(room)) continue;
    const k = kept.get(room), tap = k && k.at === room.touched ? k.tap : room.touched;
    if (now - tap < TALK_MS) { room.touched = now; kept.set(room, { at: now, tap }); }
  }
};
setInterval(() => app.keepTables(), 60 * 1000).unref();
