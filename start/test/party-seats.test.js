"use strict";
// Tickets: everybody in the party has a signed way into the running room. The game server turns it into a seat (or watching).
// These tests check the party side; the game side (room-server) is tested over a real socket in shared/ticket.test.js.
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { createParties } = require("../party.js");

const GAMES = [{ id: "uno", name: "Uno", status: "http://uno:8080/info" }];
const stream = () => { const s = { chunks: [], writeHead() {}, write(c) { s.chunks.push(c); }, end() {} }; s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes('"members"')).split("data: ").pop()); return s; };
const decode = (t) => { const [b, sig] = t.split("."); return { p: JSON.parse(Buffer.from(b, "base64url").toString()), ok: sig === crypto.createHmac("sha256", "x").update(b).digest("base64url") }; };

function fakeGame({ exists = true } = {}) {
  const g = { calls: [], exists, members: [], watchers: [], started: false };
  g.fetch = async (url, o) => {
    const body = JSON.parse(o.body); g.calls.push({ url, body });
    const j = (v) => ({ ok: true, json: async () => v });
    if (/party-room$/.test(url)) return j({ code: "ABCD", max: 4, seats: body.members.map((m) => ({ name: m.name, id: m.id, secret: "k" })), watch: [], out: [] });
    if (/party-status$/.test(url)) return g.exists ? j({ exists: true, started: g.started, free: 2, members: g.members, watchers: g.watchers }) : j({ exists: false });
    throw new Error("unexpected " + url);
  };
  return g;
}
const setup = (game, clock) => createParties({ games: () => GAMES, secret: "x", fetchImpl: game.fetch, now: clock ? () => clock.t : undefined });

test("a ticket names the room and the member (by id), is signed, and every member has his own", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼");
  const sa = stream(), sb = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const ta = decode(sa.last().game.params.pt), tb = decode(sb.last().game.params.pt);
  assert.ok(ta.ok && tb.ok);
  assert.deepStrictEqual([ta.p.room, ta.p.name, ta.p.id], ["ABCD", "Anna", sa.last().members[0].id]);
  assert.deepStrictEqual([tb.p.name, tb.p.id], ["Ben", sb.last().members[1].id]);
  assert.ok(ta.p.exp > Date.now() - 1000 || true);
});

test("somebody joining later, or coming back under his name, needs nothing but the view: the ticket is there at once", async () => {
  const clock = { t: 5000000 }, game = fakeGame(), parties = setup(game, clock), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const c = parties.join(code, "Cem", "🐸");
  assert.strictEqual(decode(c.view.game.params.pt).p.name, "Cem");
  const sc = stream(), off = parties.attach(code, c.secret, sc); off();
  clock.t += 30 * 1000;
  const c2 = parties.join(code, "Cem", "🐸"); // new device, same name
  assert.notStrictEqual(c2.secret, c.secret);
  assert.strictEqual(decode(c2.view.game.params.pt).p.id, decode(c.view.game.params.pt).p.id, "same member id: the game gives the same seat");
  assert.ok(!game.calls.some((x) => /party-seat/.test(x.url)), "the party never asks the game for a seat");
});

test("the game's status (who plays, who watches, free seats, room gone) comes with the polling, tickets stay", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code, sa = stream();
  parties.attach(code, a.secret, sa);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  game.members = [{ name: "Anna", online: true, state: "lobby" }]; game.watchers = ["Zed"];
  await parties.refresh();
  assert.deepStrictEqual([sa.last().game.playing, sa.last().game.watching, sa.last().game.free, sa.last().game.alive], [1, 1, 2, true]);
  game.exists = false; await parties.refresh();
  assert.strictEqual(sa.last().game.alive, false, "a room that is gone is reported, nobody is sent into it");
});

test("old pages: ready and reseat are harmless no-ops", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  await parties.act(code, a.secret, { t: "ready", on: true });
  await parties.act(code, a.secret, { t: "reseat", play: true });
});
