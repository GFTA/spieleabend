"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const win = {};
win.window = win;
vm.createContext(win);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "public", "achievements.js"), "utf8"), win);
const list = (ctx) => win.SAAch.list(Object.assign({ stats: {}, games: [{ id: "a" }, { id: "b" }], activity: { streak: 0, play: {} } }, ctx));
const get = (l, id) => l.find((a) => a.id === id);
const st = (o) => Object.assign({ g: 0, w: 0, d: 0, cs: 0, bs: 0, og: 0, ow: 0 }, o);

test("ids are unique and stable, nothing is unlocked for an empty profile", () => {
  const l = list();
  assert.strictEqual(new Set(l.map((a) => a.id)).size, l.length);
  assert.ok(l.length >= 28);
  assert.ok(l.every((a) => !a.ok && a.val === 0 && a.goal > 0));
  assert.ok(["first", "win1", "run3", "days7", "hours5", "all"].every((id) => get(l, id)));
});

test("games, wins and streak unlock the matching achievements", () => {
  const l = list({ stats: { a: st({ g: 12, w: 11, bs: 6 }), b: st({ g: 1, w: 0 }) }, activity: { streak: 3, play: { a: 40 } } });
  for (const id of ["first", "win1", "g10", "win10", "run3", "run6", "days3"]) assert.ok(get(l, id).ok, id);
  for (const id of ["g50", "win25", "days7", "hours5", "explorer"]) assert.ok(!get(l, id).ok, id);
  assert.strictEqual(get(l, "g50").val, 13);
  assert.ok(get(l, "all").ok, "both games played");
});

test("playing time counts in minutes and the value never exceeds the goal", () => {
  const l = list({ activity: { streak: 20, play: { a: 200, b: 400 } } });
  assert.ok(get(l, "hours5").ok);
  assert.strictEqual(get(l, "hours5").val, 300);
  assert.strictEqual(get(l, "days7").val, 7);
});

test("'all games' follows the length of the list and never unlocks without games", () => {
  assert.strictEqual(get(list({ games: [] }), "all").ok, false);
  assert.strictEqual(get(list({ games: [{ id: "a" }, { id: "b" }, { id: "c" }], stats: { a: st({ g: 1 }), b: st({ g: 1 }) } }), "all").goal, 3);
});

test("every achievement has a tier, a category and the XP of its tier", () => {
  const l = list();
  for (const a of l) { assert.ok(["b", "s", "g", "p"].includes(a.tier), a.id); assert.ok(a.cat && a.tierName, a.id); assert.strictEqual(a.xp, win.SAAch.TIERS[a.tier].xp); }
  assert.ok(l.every((a) => /^[a-z0-9]{2,24}$/.test(a.id)), "ids fit what the profile stores");
  assert.deepStrictEqual(["b", "s", "g", "p"].map((t) => win.SAAch.TIERS[t].xp), [50, 150, 400, 1000]);
});

test("level and shop achievements read the look and are simply open without it", () => {
  assert.ok(!get(list(), "lvl10").ok);
  const l = list({ look: { level: 26, bought: 1, textures: 7 } });
  for (const id of ["lvl10", "lvl25", "shop1", "tex6"]) assert.ok(get(l, id).ok, id);
  for (const id of ["lvl50", "shop10"]) assert.ok(!get(l, id).ok, id);
  assert.strictEqual(get(l, "lvl50").val, 26);
});
