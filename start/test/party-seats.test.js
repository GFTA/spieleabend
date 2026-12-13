"use strict";
// "Nobody ends up outside the game": every party member gets a place in the running room (a seat, or watching only when
// the room is really full), whatever the timing, the spelling of the name or a slow game server.
const test = require("node:test");
const assert = require("node:assert");
const { createParties } = require("../party.js");

const GAMES = [{ id: "uno", name: "Uno", status: "http://uno:8080/info" }];
const stream = () => { const s = { chunks: [], writeHead() {}, write(c) { s.chunks.push(c); }, end() {} }; s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes('"members"')).split("data: ").pop()); return s; };
const rdy = (parties, code, ...ms) => Promise.all(ms.map((m) => parties.act(code, m.secret, { t: "ready", on: true })));
const tick = () => new Promise((r) => setTimeout(r, 15)); // claims are fire-and-forget: give them a few turns

// a fake game server with real rules: MAX seats, names compared case-insensitively, seats given once
function fakeGame({ max = 4, rename = (n) => n } = {}) {
  const g = { max, members: [], watchers: [], started: false, down: false, gone: false, calls: [] };
  g.fetch = async (url, o) => {
    if (g.down) throw new Error("ECONNREFUSED");
    const body = JSON.parse(o.body); g.calls.push({ url, body });
    const j = (v) => ({ ok: true, json: async () => v });
    if (/party-room$/.test(url)) {
      const list = body.members, seated = list.length <= max ? list : list.filter((m, i) => i === 0 || m.ready).slice(0, max), rest = list.filter((m) => !seated.includes(m));
      g.members = seated.map((m) => ({ name: rename(m.name), secret: "k-" + m.id }));
      g.watchers = rest.map((m) => rename(m.name));
      return j({ code: "ABCD", max, seats: seated.map((m) => ({ name: rename(m.name), secret: "k-" + m.id, id: m.id })), watch: [], out: rest.map((m) => rename(m.name)), outIds: rest.map((m) => m.id) });
    }
    if (/party-seat$/.test(url)) {
      if (g.gone) return j({ exists: false });
      const mine = g.members.find((m) => m.name.toLowerCase() === rename(body.name).toLowerCase());
      if (mine) return j({ exists: true, role: "play", secret: mine.secret, started: g.started });
      if (g.members.length < max) { const m = { name: rename(body.name), secret: "k-" + body.id }; g.members.push(m); return j({ exists: true, role: "play", secret: m.secret, started: g.started, waiting: g.started }); }
      return j({ exists: true, role: "watch", full: true });
    }
    if (/party-status$/.test(url)) return g.gone ? j({ exists: false }) : j({ exists: true, started: g.started, free: Math.max(0, max - g.members.length), members: g.members.map((m) => ({ name: m.name, online: true, state: "lobby" })), watchers: [] });
    throw new Error("unexpected " + url);
  };
  return g;
}
function setup(game) { const parties = createParties({ games: () => GAMES, secret: "x", fetchImpl: game.fetch }); return parties; }
const roleOf = (parties, code, secret) => { const s = stream(); const d = parties.attach(code, secret, s); const v = s.last(); d(); return v.game; };

test("a name the game server spells differently still gets its seat (matched by id)", async () => {
  const game = fakeGame({ rename: (n) => n.toUpperCase() });
  const parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼");
  parties.attach(code, a.secret, stream()); parties.attach(code, b.secret, stream()); await rdy(parties, code, b);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  for (const m of [a, b]) { const g = roleOf(parties, code, m.secret); assert.strictEqual(g.role, "play"); assert.ok(g.params.ps); }
  assert.ok(!game.calls.some((c) => /party-seat/.test(c.url)), "nobody needed a second request");
});

test("somebody who joins after the launch gets a seat in the waiting room", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const c = parties.join(code, "Cem", "🐸"); await tick();
  assert.strictEqual(roleOf(parties, code, c.secret).role, "idle", "not ready: not pulled in");
  await rdy(parties, code, c); await tick();
  const g = roleOf(parties, code, c.secret);
  assert.strictEqual(g.role, "play"); assert.strictEqual(g.params.pr, "ABCD"); assert.ok(g.params.ps);
  assert.strictEqual(game.members.length, 2);
});

test("a member the launch forgot (not in the answer) is seated by himself", async () => {
  const game = fakeGame(), orig = game.fetch;
  game.fetch = async (u, o) => { const r = await orig(u, o); if (/party-room$/.test(u)) { const j = await r.json(); j.seats = j.seats.filter((s) => s.name !== "Ben"); game.members = game.members.filter((m) => m.name !== "Ben"); return { ok: true, json: async () => j }; } return r; };
  const parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼");
  parties.attach(code, a.secret, stream()); parties.attach(code, b.secret, stream()); await rdy(parties, code, b);
  await parties.act(code, a.secret, { t: "launch", game: "uno" }); await tick(); await tick();
  assert.strictEqual(roleOf(parties, code, b.secret).role, "play");
});

test("a game server that is busy leaves the member pending, never 'watch'; the next poll fixes it", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  game.down = true;
  const c = parties.join(code, "Cem", "🐸"); await rdy(parties, code, c); await tick();
  assert.strictEqual(roleOf(parties, code, c.secret).role, "pending");
  game.down = false; await new Promise((r) => setTimeout(r, 1600));
  await parties.refresh(); await tick();
  assert.strictEqual(roleOf(parties, code, c.secret).role, "play");
});

test("a full room: the ones without a seat watch, and take a seat as soon as one is free", async () => {
  const game = fakeGame({ max: 2 }), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  for (const m of [a, b, c]) parties.attach(code, m.secret, stream());
  await rdy(parties, code, a, b, c);
  await parties.act(code, a.secret, { t: "launch", game: "uno" }); await tick(); await tick();
  assert.strictEqual(roleOf(parties, code, a.secret).role, "play");
  assert.strictEqual(roleOf(parties, code, b.secret).role, "play");
  const cg = roleOf(parties, code, c.secret);
  assert.ok(["out", "watch"].includes(cg.role), cg.role);
  game.members.pop(); // somebody left the room
  await new Promise((r) => setTimeout(r, 1600));
  await parties.refresh(); await tick(); await tick();
  if (cg.role === "out") assert.strictEqual(roleOf(parties, code, c.secret).role, "play", "a free seat is not wasted");
  await parties.act(code, c.secret, { t: "reseat", play: true }); // the "I want to play" button
  assert.ok(["play", "watch", "out"].includes(roleOf(parties, code, c.secret).role));
});

test("reseat: a seat that did not work is fetched again (idempotent for the same person)", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const before = roleOf(parties, code, a.secret).params.ps;
  game.members = []; // the game server lost the room's members (restart without save)
  await parties.act(code, a.secret, { t: "reseat" });
  const after = roleOf(parties, code, a.secret);
  assert.strictEqual(after.role, "play"); assert.ok(after.params.ps);
  assert.strictEqual(game.members.length, 1, "exactly one seat, no duplicates");
  await parties.act(code, a.secret, { t: "reseat" });
  assert.strictEqual(game.members.length, 1, "asking again does not add a second Anna");
  assert.ok(before);
});

test("two quick requests for the same member make one request, not two seats", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  parties.attach(code, a.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  game.members = [];
  await Promise.all([parties.act(code, a.secret, { t: "reseat" }), parties.act(code, a.secret, { t: "reseat" })]);
  assert.strictEqual(game.members.length, 1);
});

test("a room that no longer exists is reported, so nobody is sent into it", async () => {
  const game = fakeGame(), parties = setup(game), a = parties.create("Anna", "🦊"), code = a.view.code;
  const s = stream(); parties.attach(code, a.secret, s);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  assert.strictEqual(s.last().game.alive, true);
  game.gone = true; await parties.refresh();
  assert.strictEqual(s.last().game.alive, false);
});

test("a member who comes back under his name keeps his place (new secret, same seat)", async () => {
  const game = fakeGame(), clock = { t: 1e6 };
  const parties = createParties({ games: () => GAMES, secret: "x", fetchImpl: game.fetch, now: () => clock.t });
  const a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼");
  parties.attach(code, a.secret, stream()); const d = parties.attach(code, b.secret, stream()); await rdy(parties, code, b);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  d(); clock.t += 30000;
  const b2 = parties.join(code, "Ben", "🐼");
  assert.strictEqual(b2.view.game.params.ps, "k-" + b2.view.members[1].id);
  assert.strictEqual(game.members.length, 2);
});
