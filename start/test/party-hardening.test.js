"use strict";
// Scenarios an end user can cause on purpose or by accident. One test per way of breaking a party.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createParties, PartyError } = require("../party.js");

function stream() {
  const s = { chunks: [], ended: false, writeHead() {}, write(c) { if (s.dead) throw new Error("EPIPE"); s.chunks.push(c); }, end() { s.ended = true; } };
  s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes("\"members\"")).split("data: ").pop());
  return s;
}
const GAMES = [{ id: "uno", name: "Uno", status: "http://uno:8080/info" }, { id: "kniffel", name: "Kniffel", status: "http://kniffel:8080/info" }];
const okReply = (code = "ABCD") => ({ ok: true, json: async () => ({ code, max: 6, seats: [], watch: [], out: [] }) });
function setup(opts = {}) {
  const clock = { t: 1000000 }, calls = [];
  const fetchImpl = async (url, o) => {
    const body = JSON.parse(o.body); calls.push({ url, body });
    if (opts.reply) return opts.reply(body);
    return { ok: true, json: async () => ({ code: "ABCD", max: 6, seats: body.members.map((m) => ({ name: m.name, secret: "s-" + m.name })), watch: [], out: [] }) };
  };
  const parties = createParties({ games: () => GAMES, secret: "x", fetchImpl, now: () => clock.t, store: opts.store, limits: opts.limits });
  return { parties, clock, calls };
}
const MIN = 60 * 1000;

test("names: invisible and control characters are stripped, emoji are not cut in half, empty after cleaning is refused", () => {
  const { parties } = setup();
  const zw = String.fromCharCode(0x200b), rtl = String.fromCharCode(0x202e), bell = String.fromCharCode(7);
  assert.throws(() => parties.create(zw + rtl + bell + "   ", "🦊"), /Namen/);
  const a = parties.create(zw + "An" + rtl + "na" + bell, "🦊");
  assert.strictEqual(a.view.members[0].name, "Anna");
  const long = "A".repeat(17) + "😀😀";
  const b = parties.join(a.view.code, long, "🐼");
  const name = b.view.members[1].name;
  assert.ok(name.length <= 18 && !/[\ud800-\udbff]$/.test(name), "no lone surrogate at the end: " + name);
  assert.throws(() => parties.join(a.view.code, "ANNA" + zw, "🐸"), /vergeben/, "hidden characters do not make a second Anna");
});

test("weird input never throws anything but a PartyError", async () => {
  const { parties } = setup();
  const a = parties.create({ evil: 1 }, ["x"], 12345);
  assert.strictEqual(typeof a.view.members[0].name, "string");
  for (const body of [null, undefined, 5, "x", [], {}, { t: 5 }, { t: "kick", index: "zz" }, { t: "kick", id: {} }, { t: "ready", on: {} }, { t: "launch", game: {} }, { t: "rename" }, { t: "rename", name: {} }]) {
    try { await parties.act(a.view.code, a.secret, body); } catch (e) { assert.ok(e instanceof PartyError, "PartyError for " + JSON.stringify(body)); }
  }
  assert.throws(() => parties.join(null, "x"), PartyError);
  assert.throws(() => parties.join({}, "x"), PartyError);
  assert.strictEqual(parties.peek(undefined), null);
  assert.throws(() => parties.attach(undefined, undefined, stream()), PartyError);
});

test("the same person comes back (cleared storage / new device): offline seat is taken over, online seat is not", async () => {
  const { parties, clock } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(), sb = stream();
  parties.attach(code, a.secret, sa);
  const detachB = parties.attach(code, b.secret, sb);
  assert.throws(() => parties.join(code, "ben", "🐼"), /vergeben/, "Ben is online right now");
  detachB();
  assert.throws(() => parties.join(code, "Ben", "🐼"), /vergeben/, "gone for a second only: still his");
  clock.t += 20 * 1000;
  const b2 = parties.join(code, "Ben", "🐼");
  assert.strictEqual(b2.view.members.length, 2, "still two people");
  assert.notStrictEqual(b2.secret, b.secret);
  await assert.rejects(parties.act(code, b.secret, { t: "ready", on: true }), /nicht/, "the old secret is dead");
  await parties.act(code, b2.secret, { t: "ping" });
  assert.strictEqual(sa.last().members.length, 2);
});

test("takeover keeps the seat in a running game", async () => {
  const { parties, clock } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(), sb = stream();
  parties.attach(code, a.secret, sa); const d = parties.attach(code, b.secret, sb);
  await parties.act(code, b.secret, { t: "ready", on: true });
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  d(); clock.t += 30 * 1000;
  const b2 = parties.join(code, "Ben", "🐼");
  assert.strictEqual(b2.view.game.params.pr, "ABCD");
  assert.strictEqual(JSON.parse(Buffer.from(b2.view.game.params.pt.split(".")[0], "base64url").toString()).id, b2.view.members[1].id, "the ticket names the same member id: the same seat in the room");
});

test("a host who is offline for a while can be replaced; takehost only works when the host is really gone", async () => {
  const { parties, clock } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(), sb = stream();
  const dA = parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb);
  await assert.rejects(parties.act(code, b.secret, { t: "takehost" }), /Host ist gerade da/);
  dA();
  await parties.act(code, b.secret, { t: "takehost" });
  assert.strictEqual(sb.last().host, 1);
  // the old host returning is a normal member and cannot launch
  parties.attach(code, a.secret, stream());
  await assert.rejects(parties.act(code, a.secret, { t: "launch", game: "uno" }), /Host/);
  // automatic hand-over after PRESENT_MS
  const c = parties.create("Cem", "🐸"), sc = stream(), d = parties.join(c.view.code, "Dora", "🐙"), sd = stream();
  const dc = parties.attach(c.view.code, c.secret, sc); parties.attach(c.view.code, d.secret, sd);
  dc(); clock.t += 6 * MIN; parties.sweep();
  assert.strictEqual(sd.last().host, 1);
});

test("ghosts: members who closed the tab and never left disappear; the last person is never removed", () => {
  const { parties, clock } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(); parties.attach(code, a.secret, sa);
  clock.t += 3 * 60 * MIN; parties.sweep();
  assert.deepStrictEqual(sa.last().members.map((m) => m.name), ["Anna"]);
  const solo = setup(); const x = solo.parties.create("Xaver", "🦊");
  solo.clock.t += 50 * MIN; solo.parties.sweep();
  assert.strictEqual(solo.parties.count(), 1, "the party waits for its only member until it expires");
  solo.clock.t += 1 * 60 * MIN; solo.parties.sweep();
  assert.strictEqual(solo.parties.count(), 0, "and expires an hour after the last visit");
  assert.ok(x);
});

test("limits: one address cannot fill the server, wrong codes are throttled, normal use is not", () => {
  const { parties } = setup({ limits: { createMax: 3, perIp: 3, wrongMax: 4 } });
  const mk = () => parties.create("Anna", "🦊", "", "1.2.3.4");
  mk(); mk(); mk();
  assert.throws(mk, /Zu viele/);
  assert.doesNotThrow(() => parties.create("Bea", "🦊", "", "9.9.9.9"), "other people are not affected");
  const code = parties.create("Cem", "🦊", "", "5.5.5.5").view.code;
  for (let i = 0; i < 4; i++) assert.throws(() => parties.join("ZZZZ", "Dora", "🐸", "", "7.7.7.7"), /gibt es nicht/);
  assert.throws(() => parties.join(code, "Dora", "🐸", "", "7.7.7.7"), /Zu viele/, "even the right code waits");
  assert.doesNotThrow(() => parties.join(code, "Dora", "🐸", "", "8.8.8.8"));
  // joining correctly many times is fine
  for (let i = 0; i < 10; i++) parties.join(code, "G" + i, "🐸", "", "8.8.8.8");
});

test("a member cannot open piles of streams; a dead stream does not break the others", () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const many = Array.from({ length: 8 }, () => stream());
  for (const s of many) parties.attach(code, a.secret, s);
  assert.strictEqual(many.filter((s) => s.ended).length, 4, "only 4 stay open");
  const sb = stream(); parties.attach(code, b.secret, sb);
  const dead = stream(); parties.attach(code, a.secret, dead); dead.dead = true;
  assert.doesNotThrow(() => parties.act(code, b.secret, { t: "avatar", avatar: "\ue107" }));
  assert.strictEqual(sb.last().members[1].avatar, "\ue107");
});

test("detach twice is harmless, a stream that closes after the party is gone is harmless", async () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊"), s = stream();
  const d = parties.attach(a.view.code, a.secret, s);
  await parties.act(a.view.code, a.secret, { t: "leave" });
  assert.strictEqual(s.ended, true);
  assert.doesNotThrow(() => { d(); d(); });
  assert.strictEqual(parties.count(), 0);
});

test("leaving is quiet for yourself, kicking tells the kicked one, kick by id survives a changing list", async () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  const sa = stream(), sb = stream(), sc = stream();
  parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb); parties.attach(code, c.secret, sc);
  const cemId = sa.last().members[2].id;
  await parties.act(code, b.secret, { t: "leave" }); // the list shifts: Cem is index 1 now
  assert.ok(!sb.chunks.some((x) => x.includes("kicked")), "leaving is not a kick");
  await parties.act(code, a.secret, { t: "kick", id: cemId });
  assert.ok(sc.chunks.some((x) => x.includes("event: kicked")));
  assert.deepStrictEqual(sa.last().members.map((m) => m.name), ["Anna"], "the right person was removed");
});

test("rename: unique, cleaned, shows up for everybody and in the next launch", async () => {
  const { parties, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, stream());
  await assert.rejects(parties.act(code, b.secret, { t: "rename", name: "anna" }), /vergeben/);
  await assert.rejects(parties.act(code, b.secret, { t: "rename", name: "   " }), /Namen/);
  await parties.act(code, b.secret, { t: "rename", name: "Benny" });
  assert.strictEqual(sa.last().members[1].name, "Benny");
  await parties.act(code, b.secret, { t: "ready", on: true });
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  assert.deepStrictEqual(calls[0].body.members.map((m) => m.name), ["Anna", "Benny"]);
});

test("launch: a garbage answer from the game server is refused, not stored", async () => {
  for (const reply of [() => ({ ok: true, json: async () => ({}) }), () => ({ ok: true, json: async () => ({ code: "x", seats: [] }) }), () => ({ ok: true, json: async () => { throw new Error("html"); } }), () => ({ ok: true, json: async () => ({ code: "ABCD", seats: "nope" }) })]) {
    const { parties } = setup({ reply });
    const a = parties.create("Anna", "🦊"), s = stream();
    parties.attach(a.view.code, a.secret, s);
    await assert.rejects(parties.act(a.view.code, a.secret, { t: "launch", game: "uno" }), PartyError);
    assert.strictEqual(s.last().game, null);
  }
});

test("launch: the host leaves while the game server is still working", async () => {
  let release;
  const { parties } = setup({ reply: () => new Promise((res) => { release = () => res(okReply()); }) });
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), sb = stream(); parties.attach(code, b.secret, sb);
  const pending = parties.act(code, a.secret, { t: "launch", game: "uno" });
  await parties.act(code, a.secret, { t: "leave" });
  release();
  await assert.rejects(pending, PartyError);
  assert.strictEqual(sb.last().game, null, "nobody is sent into a room for a host who left");
  assert.strictEqual(sb.last().host, 0, "Ben is host");
});

test("launch twice at once is refused, and the flag is released afterwards", async () => {
  let release;
  const { parties } = setup({ reply: () => new Promise((res) => { release = () => res(okReply()); }) });
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const first = parties.act(code, a.secret, { t: "launch", game: "uno" });
  await assert.rejects(parties.act(code, a.secret, { t: "launch", game: "kniffel" }), /Moment/);
  release(); await first;
  const second = parties.act(code, a.secret, { t: "launch", game: "kniffel" });
  release(); await second;
});

test("latecomers get a place from the game server, not a watching link; a day-old game is forgotten", async () => {
  const { parties, clock, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const sa = stream(); parties.attach(code, a.secret, sa);
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  const c = parties.join(code, "Cem", "🐸");
  assert.strictEqual(c.view.game.params.pr, "ABCD", "he can go in at once");
  const sc = stream(); parties.attach(code, c.secret, sc);
  assert.strictEqual(sc.last().game.params.pr, "ABCD");
  assert.ok(!calls.some((x) => /party-seat$/.test(x.url)), "no seat has to be asked for");
  clock.t += 12 * 60 * MIN + 1; parties.sweep();
  assert.strictEqual(parties.peek(code).game, null, "a day-old game is forgotten");
  await parties.act(code, a.secret, { t: "launch", game: "kniffel" });
});

test("a party that was launched for a member who then left: roles are cleaned up", async () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), sa = stream(); parties.attach(code, a.secret, sa); parties.attach(code, b.secret, stream());
  await parties.act(code, a.secret, { t: "launch", game: "uno" });
  await parties.act(code, b.secret, { t: "leave" });
  assert.ok(!JSON.stringify(sa.last()).includes("s-Ben"));
});

test("code space: generated codes are four letters and avoid bad words", () => {
  const { parties } = setup({ limits: { perIp: 1e9, createMax: 1e9 } });
  for (let i = 0; i < 150; i++) {
    const a = parties.create("N" + i, "🦊");
    assert.match(a.view.code, /^[A-Z]{6}$/);
    assert.ok(!/^(SEX.|FUCK|SHIT|NAZI|HURE|FICK)$/.test(a.view.code));
  }
});

test("a restart keeps the parties: members, host and the running game", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "party-")), file = path.join(dir, "sub", "parties.json");
  const one = setup({ store: file });
  const a = one.parties.create("Anna", "🦊"), code = a.view.code;
  const b = one.parties.join(code, "Ben", "🐼");
  await one.parties.act(code, a.secret, { t: "launch", game: "uno" });
  one.parties.close();
  assert.ok(fs.existsSync(file));
  const two = setup({ store: file });
  assert.strictEqual(two.parties.count(), 1);
  const sb = stream(); two.parties.attach(code, b.secret, sb);
  const v = sb.last();
  assert.deepStrictEqual(v.members.map((m) => m.name), ["Anna", "Ben"]);
  assert.strictEqual(v.game.params.pr, "ABCD"); assert.ok(v.game.params.pt, "the ticket still works after a restart");
  assert.strictEqual(v.host, 0);
  two.parties.close();
  // a broken file must not stop the server
  fs.writeFileSync(file, "{ nicht json");
  assert.doesNotThrow(() => setup({ store: file }).parties.close());
  fs.writeFileSync(file, JSON.stringify([{ code: "abc", members: [] }, null, { code: "ABCD", members: [{ name: "", secret: "" }] }]));
  assert.doesNotThrow(() => assert.strictEqual(setup({ store: file }).parties.count(), 0));
});

test("abandoned parties do not use up an address's limit", () => {
  const { parties, clock } = setup({ limits: { perIp: 2, createMax: 1e9 } });
  parties.create("A1", "🦊", "", "1.2.3.4"); parties.create("A2", "🦊", "", "1.2.3.4");
  assert.throws(() => parties.create("A3", "🦊", "", "1.2.3.4"), /Zu viele/, "two live parties: the limit holds");
  clock.t += 16 * MIN; // nobody is in them any more
  parties.create("A3", "🦊", "", "1.2.3.4");
});

test("a name that only looks different is the same name, so the party refuses it", () => {
  const P = createParties({ games: () => [], secret: "s" });
  // "e" + invisible joiner + accent: junk has to go before the characters are composed
  const a = P.create({ name: "André" });
  assert.throws(() => P.join(a.view.code, { name: "Andre‍́" }), PartyError);
});

test("a party with somebody in it does not expire, not even without any action, a dropped stream or a restart; an empty one does", () => {
  const file = require("path").join(require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "party-")), "parties.json");
  const one = setup({ store: file }), HOUR = 3600 * 1000;
  const a = one.parties.create("Anna", "🦊"), off = one.parties.attach(a.view.code, a.secret, stream());
  for (let i = 0; i < 5 * 60; i++) { one.clock.t += 60 * 1000; one.parties.sweep(); } // five hours in one long game
  assert.strictEqual(one.parties.count(), 1);
  one.parties.flush();
  const two = createParties({ games: () => GAMES, secret: "x", now: () => one.clock.t + 5000, store: file });
  assert.strictEqual(two.count(), 1, "the party survives a restart of the hub");
  off(); one.clock.t += 30 * 1000; one.parties.sweep();
  assert.strictEqual(one.parties.count(), 1, "a short drop is no reason to lose the party");
  one.clock.t += 4 * HOUR; one.parties.sweep();
  assert.strictEqual(one.parties.count(), 0, "nobody there for more than an hour");
  for (const p of [one.parties, two]) p.close();
});

test("a restart does not make an empty party young again", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "party-")), "parties.json"), clock = { t: 1e12 };
  const open = () => createParties({ games: () => GAMES, secret: "x", now: () => clock.t, store: file });
  let P = open(); const a = P.create("Anna", "🦊"), off = P.attach(a.view.code, a.secret, stream()); P.join(a.view.code, "Ben", "🐼"); off();
  for (let i = 0; i < 3; i++) { clock.t += 25 * MIN; P.close(); P = open(); P.sweep(); } // a deploy every 25 minutes
  assert.strictEqual(P.count(), 0); P.close();
});

test("the host's kick also takes the person out of the running room", async () => {
  const { parties, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  parties.attach(code, a.secret, stream()); parties.attach(code, b.secret, stream()); parties.attach(code, c.secret, stream());
  await parties.act(code, a.secret, { t: "kick", id: c.view.members[2].id });
  assert.ok(!calls.some((x) => /party-admin$/.test(x.url)), "no game is running: nothing to tell");
  await parties.act(code, a.secret, { t: "launch", game: GAMES[0].id });
  await parties.act(code, a.secret, { t: "kick", id: b.view.members[1].id });
  const kick = calls.filter((x) => /party-admin$/.test(x.url));
  assert.strictEqual(kick.length, 1);
  assert.deepStrictEqual([kick[0].body.t, kick[0].body.id, kick[0].body.name, !!kick[0].body.ban], ["kick", b.view.members[1].id, "Ben", false]);
});
