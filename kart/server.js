// Kart server: the shared Spieleabend room server (../shared/room-server.js) with this game's engine.
// The race does not go through the normal state broadcast: every browser sends where its own kart is ({t:"k"}) and what it touches or uses ({t:"x"}),
// the engine works out computers, items and hits, and about 20 times a second everybody gets one small message with all karts ({t:"s"}).
// Start with `node server.js` (PORT, HOST and DATA_DIR are optional env vars).
"use strict";

process.env.RATE_PER_S = process.env.RATE_PER_S || "40"; // a kart reports 20 times a second, the shared default is made for card games

const Base = require("./public/game.js"), Race = require("./public/race.js");

const SETTINGS = { course: Base.normCourse, cls: Base.normCls, laps: Base.normLaps, items: Base.normItems, level: Base.normLevel, crew: Base.normCrew };
const EVERY = 42; // ms between two messages about the race
const roomOf = new WeakMap(); // state -> { room, at }
let ctx = null;               // what the room server lends its hooks

// one message for everybody in the room
function tell(room, msg) {
  const text = JSON.stringify(msg);
  for (const ws of ctx.sockets.get(room.code) || []) if (ws.pid != null && ws.readyState === 1 && ws.bufferedAmount < 65536) ws.send(text);
}
const kartOf = (W, k) => W.pack(k).concat(k.item ? Race.CODE.indexOf(k.item) + 1 : 0, k.cnt, W.duo ? W.packGun(k) : []);
const shotOf = (x) => [x.id, x.c, x.r, +x.s.toFixed(1), +x.d.toFixed(1), x.h, +x.v.toFixed(1), +x.vd.toFixed(1), x.by, x.to, +x.life.toFixed(2), ...(x.free ? [x.l0] : [])];
function report(S) {
  const e = roomOf.get(S), W = ctx && e ? Base.live(S) : null, now = Date.now();
  if (!W || now - e.at < EVERY) return;
  e.at = now;
  const n = W.out.filter((x) => Race.NET.has(x[0])); W.out.length = 0;
  tell(e.room, { t: "s", c: +W.t.toFixed(3), k: W.karts.map((k) => kartOf(W, k)), ...(W.shots.length ? { z: W.shots.map(shotOf) } : {}), ...(n.length ? { n } : {}) });
}
// the engine as the room server sees it: every look at the clock during a race also tells the room
const Game = Object.create(Base, { tick: { value(S) { const ev = Base.tick(S); if (S.stage === "race") report(S); return ev; } } });

const own = (room, S) => { if (S && !roomOf.has(S)) roomOf.set(S, { room, at: 0 }); };

module.exports = require("../shared/room-server.js")({
  dir: __dirname,
  Game,
  id: "kart",
  title: "Kart",
  maxPlayers: Base.MAX_PLAYERS,
  watchers: 20,
  reactions: ["👍", "😂", "😱", "😡", "🎉", "🙈", "Na warte!", "Glück gehabt!", "Aus dem Weg!", "Gut gefahren!"],

  newRoom: (msg) => Object.fromEntries(Object.entries(SETTINGS).map(([k, norm]) => [k, norm(msg[k])])),
  roomFields: (room) => Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, room[k]])),
  settings(room, msg) { for (const k of Object.keys(SETTINGS)) if (msg[k] != null) room[k] = SETTINGS[k](msg[k]); }, // the host changes these in the waiting room
  newGame: (room, players) => Base.newGame(players.map((m) => ({ name: m.name, bot: m.bot, avatar: m.avatar })), room.course, room.cls, room.laps, room.items, room.level, room.crew),

  // the computers drive inside the race; this hook is asked whenever the clocks are set and so tells which room a state belongs to
  botPlan(room, c) { ctx = c; own(room, room.state); return null; },

  handlers: {
    k(room, msg, c) { // where my kart is
      const S = room.state, pi = c.ws.pid; if (!S || !(pi >= 0) || !S.players[pi] || room.members[pi].lobby) return false;
      if (Base.heard(S, pi, msg.a, msg.c)) room.touched = Date.now();
      return false;
    },
    x(room, msg, c) { // my kart touched or used something
      const S = room.state, pi = c.ws.pid; if (S && pi >= 0 && S.players[pi] && !room.members[pi].lobby) Base.asked(S, pi, msg);
      return false;
    },
    hi(room, msg, c) { // somebody has just opened the race: everything that lies and flies
      const S = room.state, W = S && S.stage === "race" ? Base.live(S) : null; if (!W) return false;
      ctx = c; own(room, S);
      c.send(c.ws, { t: "full", c: +W.t.toFixed(3), k: W.karts.map((k) => kartOf(W, k)), z: W.shots.map(shotOf), d: W.drops.map((x) => [x.id, x.c, x.r, x.s, x.d, x.by]), b: W.boxT.map((t) => (t > W.t ? +(t - W.t).toFixed(1) : 0)), f: W.karts.map((k) => k.fin), ...(W.T.def.acts ? { a: W.actT } : {}), p: W.karts.map((k) => k.place), e: W.closeAt ? +(W.closeAt - W.t).toFixed(1) : 0 });
      return false;
    }
  }
});
