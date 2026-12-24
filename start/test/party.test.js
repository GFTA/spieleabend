"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createParties, PartyError } = require("../party.js");

// the ticket the party hands a member: payload.sig, signed with the party secret (the game server checks it the same way)
const crypto = require("crypto");
const ticketOf = (t, secret = "geheim") => { const [b, sig] = String(t).split("."); return { payload: JSON.parse(Buffer.from(b, "base64url").toString()), valid: sig === crypto.createHmac("sha256", secret).update(b).digest("base64url") }; };

// a stream that just remembers what was written to it
function stream() {
  const s = { chunks: [], ended: false, writeHead() {}, write(c) { s.chunks.push(c); }, end() { s.ended = true; } };
  s.last = () => JSON.parse([...s.chunks].reverse().find((c) => c.includes("data: {\"code\"") || c.includes("\"members\"")).split("data: ").pop());
  return s;
}
const GAMES = [
  { id: "phase10", name: "Phase 10", status: "http://phase10:8080/info" },
  { id: "uno", name: "Uno", status: "http://uno:8080/info" }
];
function setup(reply) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return reply ? reply(calls.at(-1)) : { ok: true, json: async () => ({ code: "ABCD", max: 6, seats: calls.at(-1).body.members.map((m) => ({ name: m.name, secret: "s-" + m.name })), watch: [], out: [] }) };
  };
  return { calls, parties: createParties({ games: () => GAMES, secret: "geheim", fetchImpl }) };
}

test("create and join: names are unique, the code works, everyone sees the same list", () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊");
  assert.strictEqual(a.view.host, 0);
  assert.match(a.view.code, /^[A-Z]{6}$/);
  assert.throws(() => parties.create("  ", "🦊"), PartyError);
  const b = parties.join(a.view.code.toLowerCase(), "Ben", "🐼");
  assert.deepStrictEqual(b.view.members.map((m) => m.name), ["Anna", "Ben"]);
  assert.strictEqual(b.view.you, 1);
  assert.throws(() => parties.join(a.view.code, "anna", "🐸"), /vergeben/);
  assert.throws(() => parties.join("ZZZZ", "Cem", "🐸"), /nicht/);

  const sa = stream(), sb = stream();
  parties.attach(a.view.code, a.secret, sa);
  parties.attach(a.view.code, b.secret, sb);
  assert.strictEqual(sa.last().members.find((m) => m.name === "Ben").online, true);
  assert.strictEqual(sb.last().you, 1);
  assert.throws(() => parties.attach(a.view.code, "falsch", stream()), /nicht/);
});

test("only the host launches; the game server gets the members host first, each one gets a personal way in", async () => {
  const { parties, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼");
  const sa = stream(), sb = stream();
  parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb);
  await parties.act(code, b.secret, { t: "ready", on: true });
  await assert.rejects(parties.act(code, b.secret, { t: "launch", game: "phase10" }), /Host/);
  await assert.rejects(parties.act(code, a.secret, { t: "launch", game: "gibtsnicht" }), /gibt es nicht/);
  await parties.act(code, a.secret, { t: "launch", game: "phase10" });

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, "http://phase10:8080/party-room");
  assert.strictEqual(calls[0].opts.headers["x-party-secret"], "geheim");
  assert.deepStrictEqual(calls[0].body.members.map((m) => m.name), ["Anna", "Ben"]);
  const ga = sa.last().game, gb = sb.last().game;
  assert.strictEqual(ga.params.pr, "ABCD"); assert.strictEqual(gb.params.pr, "ABCD");
  const ta = ticketOf(ga.params.pt), tb = ticketOf(gb.params.pt);
  assert.ok(ta.valid && tb.valid, "both tickets are signed with the party secret");
  assert.deepStrictEqual([ta.payload.name, ta.payload.room, tb.payload.name], ["Anna", "ABCD", "Ben"]);
  assert.notStrictEqual(ga.params.pt, gb.params.pt, "every member has his own ticket");
  assert.ok(!JSON.stringify(sa.last()).includes(gb.params.pt), "nobody sees another member's ticket");
});

test("a party larger than the game: everybody still gets a ticket (the game decides seat or watching)", async () => {
  const { parties } = setup(({ body }) => ({
    ok: true,
    json: async () => ({ code: "WXYZ", max: 2, seats: [{ name: "Anna", secret: "x1" }, { name: "Ben", secret: "x2" }], watch: ["Cem"], out: ["Dora"] })
  }));
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const others = ["Ben", "Cem", "Dora"].map((n) => parties.join(code, n, "🐼"));
  const streams = [a, ...others].map((m) => { const s = stream(); parties.attach(code, m.secret, s); return s; });
  for (const m of others) await parties.act(code, m.secret, { t: "ready", on: true });
  await parties.act(code, a.secret, { t: "launch", game: "phase10" });
  assert.ok(streams.every((s) => s.last().game.params.pr === "WXYZ" && ticketOf(s.last().game.params.pt).valid));
});

test("launch errors: game server down or refusing keeps the party unchanged", async () => {
  let mode = "down";
  const { parties } = setup(() => { if (mode === "down") throw new Error("ECONNREFUSED"); return { ok: false, json: async () => ({ error: "Der Server ist voll." }) }; });
  const a = parties.create("Anna", "🦊"), s = stream();
  parties.attach(a.view.code, a.secret, s);
  await assert.rejects(parties.act(a.view.code, a.secret, { t: "launch", game: "uno" }), /nicht erreichbar/);
  mode = "full";
  await assert.rejects(parties.act(a.view.code, a.secret, { t: "launch", game: "uno" }), /voll/);
  assert.strictEqual(s.last().game, null);
  mode = "ok"; // and it is not stuck in "launching"
  await assert.rejects(parties.act(a.view.code, a.secret, { t: "launch", game: "uno" }), /voll/);
});

test("ready flag, kick, leave and host hand-over", async () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code;
  const b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  const sa = stream(), sb = stream(), sc = stream();
  parties.attach(code, a.secret, sa); parties.attach(code, b.secret, sb); parties.attach(code, c.secret, sc);
  assert.strictEqual(sa.last().members[1].ready, undefined, "there is no ready in the menu any more");
  await parties.act(code, b.secret, { t: "ready", on: true }); // an old page may still send it: harmless
  await assert.rejects(parties.act(code, b.secret, { t: "kick", index: 2 }), /Host/);
  await parties.act(code, a.secret, { t: "kick", index: 2 });
  assert.strictEqual(sc.ended, true);
  assert.deepStrictEqual(sa.last().members.map((m) => m.name), ["Anna", "Ben"]);
  await assert.rejects(parties.act(code, c.secret, { t: "ready", on: true }), /nicht/);
  await parties.act(code, a.secret, { t: "leave" });
  assert.strictEqual(sb.last().host, 0, "Ben is host now");
  await parties.act(code, b.secret, { t: "leave" });
  assert.strictEqual(parties.count(), 0, "an empty party disappears");
});

test("peek gives a link preview without anything that lets you in", () => {
  const { parties } = setup();
  const a = parties.create("Anna", "🦊");
  parties.join(a.view.code, "Ben", "🐼");
  assert.deepStrictEqual(parties.peek(a.view.code.toLowerCase()), { code: a.view.code, host: "Anna", count: 2, game: null });
  assert.strictEqual(parties.peek("ZZZZ"), null);
});

test("start brings in everybody who is here, host first; nobody has to press anything in the menu", async () => {
  const { parties, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code, b = parties.join(code, "Ben", "🐼"), c = parties.join(code, "Cem", "🐸");
  const ss = [a, b, c].map((m) => { const s = stream(); parties.attach(code, m.secret, s); return s; });
  await parties.act(code, a.secret, { t: "launch", game: "phase10" });
  assert.deepStrictEqual(calls[0].body.members.map((m) => m.name), ["Anna", "Ben", "Cem"], "everybody is sent to the game");
  assert.ok(ss.every((s) => s.last().game.params.pr === "ABCD"));
  assert.strictEqual(ticketOf(ss[2].last().game.params.pt).payload.name, "Cem");
  assert.ok(calls[0].body.members.every((m) => m.ready === undefined), "the game starts everybody as not ready: ready is pressed in its waiting room");
});

test("a member joining the party after the start has a ticket at once", async () => {
  const { parties, calls } = setup();
  const a = parties.create("Anna", "🦊"), code = a.view.code, sa = stream(); parties.attach(code, a.secret, sa);
  await parties.act(code, a.secret, { t: "launch", game: "phase10" });
  const d = parties.join(code, "Dora", "🐙"), sd = stream(); parties.attach(code, d.secret, sd);
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(sd.last().game.params.pr, "ABCD");
  assert.strictEqual(ticketOf(sd.last().game.params.pt).payload.name, "Dora");
  assert.strictEqual(calls.filter((x) => /party-seat/.test(x.url)).length, 0, "nobody is asked for a seat: the ticket is the way in");
});

test("visiting card (level and skins): travels with the member, ticket and list; hostile cards are cleaned", () => {
  const { parties } = setup();
  const card = { lv: 24, eq: { plate: "ice", font: "caveat", hat: "crown", dieTex: "lava" } };
  const a = parties.create("Anna", "🦊", "#e0393e", "1.1.1.1", card);
  assert.deepStrictEqual(a.view.members[0].look, card);
  const b = parties.join(a.view.code, "Ben", "🐼", undefined, "1.1.1.2", { lv: 1e9, eq: { hat: "__proto__", plate: "<b>", frame: "gold", medals: "x" } });
  assert.deepStrictEqual(b.view.members[1].look, { lv: 999, eq: { frame: "gold" } });
  assert.strictEqual(parties.join(a.view.code, "Cem", "🐸").view.members[2].look, null, "nobody has to send one");
  // the list everybody gets carries it too
  assert.deepStrictEqual(b.view.members[0].look, card);
});

test("visiting card in the room ticket and in the launch request", async () => {
  const { parties, calls } = setup();
  const card = { lv: 5, eq: { nameColor: 3 } };
  const sa = stream(), sb = stream();
  const a = parties.create("Anna", "🦊", "", "1.1.1.1", card);
  const b = parties.join(a.view.code, "Ben", "🐼");
  parties.attach(a.view.code, a.secret, sa); parties.attach(a.view.code, b.secret, sb); await parties.act(a.view.code, b.secret, { t: "ready", on: true });
  await parties.act(a.view.code, a.secret, { t: "launch", game: "phase10" });
  const req = calls.find((c) => /party-room$/.test(c.url));
  assert.deepStrictEqual(req.body.members.find((m) => m.name === "Anna").look, card);
  assert.strictEqual(req.body.members.find((m) => m.name === "Ben").look, undefined, "no card, nothing sent");
  const ta = ticketOf(sa.last().game.params.pt), tb = ticketOf(sb.last().game.params.pt);
  assert.ok(ta.valid && tb.valid);
  assert.deepStrictEqual(ta.payload.look, card, "the signed ticket carries the card");
  assert.strictEqual(tb.payload.look, undefined);
});

test("roomExists: open, closed and unknown rooms, and misses are limited per address", async () => {
  const { parties, calls } = setup((c) => {
    if (c.body.code === "DOWN") throw new Error("not reachable");
    if (c.body.code === "BUSY") return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ exists: c.body.code === "OPEN", members: [{ name: "Anna" }] }) };
  });
  assert.deepStrictEqual(await parties.roomExists("uno", "OPEN", "1.2.3.4"), { exists: true }, "nothing but the yes gets out");
  assert.strictEqual(calls[0].url, "http://uno:8080/party-status");
  assert.deepStrictEqual(await parties.roomExists("uno", "GONE", "1.2.3.4"), { exists: false });
  assert.deepStrictEqual(await parties.roomExists("uno", "DOWN", "1.2.3.4"), { exists: null }, "a restarting game server does not make the room gone");
  assert.deepStrictEqual(await parties.roomExists("uno", "BUSY", "1.2.3.4"), { exists: null });
  const n = calls.length;
  assert.deepStrictEqual(await parties.roomExists("nope", "OPEN", "1.2.3.4"), { exists: false });
  assert.deepStrictEqual(await parties.roomExists("uno", "../x", "1.2.3.4"), { exists: false });
  assert.strictEqual(calls.length, n, "nonsense never reaches a game server");
  for (let i = 0; i < 60; i++) await parties.roomExists("uno", "GONE", "1.2.3.4");
  assert.deepStrictEqual(await parties.roomExists("uno", "OPEN", "1.2.3.4"), { exists: null }, "too many misses: no more answers");
  assert.deepStrictEqual(await parties.roomExists("uno", "OPEN", "5.6.7.8"), { exists: true });
  parties.close();
});
