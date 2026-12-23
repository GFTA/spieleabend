"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createParties } = require("../party.js");

function stream() {
  const s = { chunks: [], writeHead() {}, write(c) { s.chunks.push(c); }, end() {} };
  s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes("\"members\"")).split("data: ").pop());
  return s;
}
const GAMES = [{ id: "uno", name: "Uno", status: "http://uno:8080/info" }];
function setup() {
  const room = { status: null };
  const fetchImpl = async (url, o) => {
    if (url.endsWith("/party-room")) { const b = JSON.parse(o.body); return { ok: true, json: async () => ({ code: "ABCD", max: 6, seats: b.members.map((m) => ({ name: m.name, secret: "s-" + m.name })), watch: [], out: [] }) }; }
    if (url.endsWith("/party-status")) { if (room.down) throw new Error("down"); return { ok: true, json: async () => room.status }; }
    throw new Error("unexpected " + url);
  };
  return { room, parties: createParties({ games: () => GAMES, secret: "x", fetchImpl }) };
}

test("where everybody is: menu, lobby, in the game, watching, away", async () => {
  const { parties, room } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸"), d = parties.join(code, "Dora", "🐙");
  const sa = stream(), sb = stream(), sc = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb); parties.attach(code, c.secret, sc);
  const locs = () => Object.fromEntries(sa.last().members.map((m) => [m.name, m.loc]));
  assert.deepStrictEqual(locs(), { Anna: "menu", Ben: "menu", Cem: "menu", Dora: "away" }, "no game yet: menu or away");
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  await parties.act(code, a.secret, { t: "where", where: "game" });
  assert.strictEqual(locs().Anna, "game", "frame open, game has not reported yet: in game");
  room.status = { exists: true, started: false, members: [{ name: "Anna", online: true, state: "lobby" }, { name: "Ben", online: true, state: "game" }, { name: "Cem", online: false, state: "lobby" }], watchers: ["Dora"] };
  await parties.refresh();
  assert.deepStrictEqual(locs(), { Anna: "lobby", Ben: "game", Cem: "menu", Dora: "watch" }, "game server says where they are; Cem is only on the menu");
  room.status = { exists: false };
  await parties.refresh();
  assert.strictEqual(locs().Ben, "menu", "room gone: back to the menu");
  assert.strictEqual(locs().Anna, "game", "but Anna's frame is still open");
  room.down = true; room.status = { exists: true, members: [], watchers: [] };
  await parties.refresh(); // game server unreachable: nothing breaks
  await parties.act(code, a.secret, { t: "where", where: "menu" });
  assert.strictEqual(locs().Anna, "menu");
});

test("a member in the game room whose start page is closed is not 'away'", async () => {
  const { parties, room } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), sa = stream(); parties.attach(code, a.secret, sa);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  room.status = { exists: true, members: [{ name: "Ben", online: true, state: "game" }], watchers: [] };
  await parties.refresh();
  assert.strictEqual(sa.last().members[1].loc, "game");
});

test("a new name does not lose the seat: the game's seat is found by id and its name is passed on", async () => {
  const { parties, room } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼"), id = b.view.members[1].id;
  const sa = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  await parties.act(code, b.secret, { t: "rename", name: "Benni" });
  room.status = { exists: true, members: [{ pid: id, name: "Ben", online: true, state: "lobby" }], watchers: [] };
  await parties.refresh();
  const m = sa.last().members[1];
  assert.deepStrictEqual([m.name, m.as, m.loc], ["Benni", "Ben", "lobby"]);
  room.status = { exists: true, members: [{ pid: "other", name: "Benni", online: true, state: "game" }], watchers: [] };
  await parties.refresh();
  assert.strictEqual(sa.last().members[1].loc, "menu", "somebody else's seat with the same name is not mine");
});

test("somebody on the shop or profile page is shown there, not away; the page opened last counts", () => {
  const { createParties } = require("../party.js");
  const mk = () => { const s = { chunks: [], writeHead() {}, write(c) { s.chunks.push(c); }, end() {} }; s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes('"members"')).split("data: ")[1]); return s; };
  const parties = createParties({ games: () => [], secret: "x", fetchImpl: async () => { throw new Error("no"); } });
  const a = parties.create("Anna", "x"), code = a.view.code, b = parties.join(code, "Ben", "x"), sa = mk();
  parties.attach(code, a.secret, sa);
  const loc = () => sa.last().members[1].loc;
  assert.strictEqual(loc(), "away");
  const home = parties.attach(code, b.secret, mk()); assert.strictEqual(loc(), "menu");
  const shop = parties.attach(code, b.secret, mk(), undefined, "shop"); home(); assert.strictEqual(loc(), "shop");
  const prof = parties.attach(code, b.secret, mk(), undefined, "profile"); shop(); assert.strictEqual(loc(), "profile");
  parties.attach(code, b.secret, mk(), undefined, "constructor"); prof(); assert.strictEqual(loc(), "menu", "only known pages");
  parties.close && parties.close();
});

test("the host leaves the game: the room is closed for everybody, nobody else can do that", async () => {
  const { createParties } = require("../party.js");
  const calls = [];
  const fetchImpl = async (url, o) => { const body = JSON.parse(o.body); calls.push([url.replace(/.*\//, ""), body.t, body.code]); return { ok: true, json: async () => (/party-room$/.test(url) ? { code: "ABCD", max: 4, seats: [], watch: [], out: [] } : { ok: true }) }; };
  const parties = createParties({ games: () => [{ id: "uno", name: "Uno", status: "http://uno:8080/info" }], secret: "x", fetchImpl });
  const a = parties.create("Anna", "x"), code = a.view.code, b = parties.join(code, "Ben", "x"), sb = stream();
  parties.attach(code, b.secret, sb);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const closed = () => calls.filter((c) => c[1] === "close");
  await parties.act(code, b.secret, { t: "closeGame", room: "ABCD" });
  await parties.act(code, a.secret, { t: "closeGame", room: "XXXX" });
  assert.strictEqual(closed().length, 0);
  await parties.act(code, a.secret, { t: "closeGame", room: "ABCD" });
  assert.deepStrictEqual(closed(), [["party-admin", "close", "ABCD"]]);
  assert.strictEqual(sb.last().game.alive, false);
  parties.close && parties.close();
});

test("the party follows its waiting room: another host, a ban, and the ban lifted again", async () => {
  const { parties, room } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  const sa = stream(), sb = stream(), sc = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb); parties.attach(code, c.secret, sc);
  const ids = Object.fromEntries(sa.last().members.map((m) => [m.name, m.id])), host = () => sa.last().members[sa.last().host].name;
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const st = (o) => (room.status = Object.assign({ exists: true, members: [], watchers: [], host: ids.Anna, bans: [] }, o));
  st({}); await parties.refresh(); assert.strictEqual(host(), "Anna");
  st({ host: ids.Ben }); await parties.refresh(); assert.strictEqual(host(), "Ben");
  st({ host: "nobody" }); await parties.refresh(); assert.strictEqual(host(), "Ben", "an unknown id changes nothing");
  st({ host: ids.Ben, bans: [{ id: ids.Cem, name: "Cem" }] }); await parties.refresh();
  assert.deepStrictEqual(sa.last().members.map((m) => m.name), ["Anna", "Ben"]);
  assert.ok(sc.chunks.some((x) => x.includes("kicked")));
  assert.throws(() => parties.join(code, "cem", "🐸"), /ausgeschlossen/);
  st({ host: ids.Ben, bans: [] }); await parties.refresh();
  assert.ok(parties.join(code, "Cem", "🐸").secret, "lifted");
});
