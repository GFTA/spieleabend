"use strict";
// Small fixes in shared/: resetting one game keeps the Meisterstücke, avatar names never reach Object.prototype
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const shared = path.join(__dirname, "..", "..", "shared");
const A = require(path.join(shared, "avatars.js"));

function profile() {
  const ls = {};
  const win = { location: { hostname: "x.test", protocol: "http:" }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; } }, document: { get cookie() { return ""; }, set cookie(s) {} } };
  win.window = win; win.self = win;
  vm.createContext(win);
  for (const f of ["avatars.js", "progress.js", "profile.js"]) vm.runInContext(fs.readFileSync(path.join(shared, f), "utf8"), win);
  return win.SAProfile;
}

test("resetting one game keeps the Meisterstücke, a full reset takes them", () => {
  const P = profile();
  P.feat("kniffel"); P.feat("blitzmatt");
  P.result("uno", "a", { won: true }); P.result("dame", "b", { won: true });
  P.reset("uno");
  assert.deepStrictEqual(Object.keys(P.get().stats), ["dame"]);
  assert.deepStrictEqual(Object.keys(P.get().feats).sort(), ["blitzmatt", "kniffel"]);
  P.reset();
  assert.deepStrictEqual(Object.keys(P.get().stats), []);
  assert.strictEqual(P.get().feats, undefined);
});

test("an avatar called like something on Object.prototype is no avatar and throws nothing", () => {
  for (const k of ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"]) assert.strictEqual(A.upgrade(k), "");
  assert.strictEqual(A.upgrade("🦊"), A.LIST.find((a) => a.n === "Fuchs").c);
  const P = profile();
  assert.strictEqual(P.importAll({ name: "Anna", av: "constructor" }).av, "");
});
