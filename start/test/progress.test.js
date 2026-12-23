"use strict";
// Levels, XP, coins, unlocks, shop and storage (shared/progress.js + the look part of shared/profile.js)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const shared = path.join(__dirname, "..", "..", "shared");
const PR = require(path.join(shared, "progress.js"));
const C = PR.CONFIG;

// the pure engine -------------------------------------------------------------------------------------------
test("levels are flat: every level costs the same and level 1 starts at 0 XP", () => {
  assert.deepStrictEqual(PR.levelOf(0), { level: 1, into: 0, need: C.xpPerLevel, toNext: C.xpPerLevel, pct: 0 });
  assert.strictEqual(PR.levelOf(C.xpPerLevel - 1).level, 1);
  assert.strictEqual(PR.levelOf(C.xpPerLevel).level, 2);
  assert.strictEqual(PR.levelOf(C.xpPerLevel * 59).level, 60);
  assert.strictEqual(PR.levelOf(PR.xpFor(25)).level, 25);
  assert.strictEqual(PR.levelOf(-5).level, 1);
  assert.strictEqual(PR.levelOf(NaN).level, 1);
  assert.ok(PR.levelOf(1e9).level > 100, "levels continue past the reward schedule");
});

test("catalogue: unique ids, rarities known, prices set, schedule matches the plan", () => {
  for (const list of [PR.TEXTURES, PR.PLATES, PR.FONTS, PR.TABLES, ...Object.values(PR.SHOP)]) {
    assert.strictEqual(new Set(list.map((x) => x.id)).size, list.length);
  }
  for (const t of PR.TEXTURES) assert.ok(PR.RARITY[t.r], t.id);
  for (const list of Object.values(PR.SHOP)) for (const it of list) assert.ok(it.price > 0 && (PR.RARITY[it.r] || (list === PR.SHOP.shape && !it.r)), it.id);
  assert.strictEqual(PR.COLORS.length, 60);
  assert.ok(PR.COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c.h)));
  assert.deepStrictEqual(PR.randomLevels(), [5, 15, 25, 35, 45, 55]);
  assert.deepStrictEqual(PR.pickLevels(), [10, 20, 30, 40, 50, 60]);
  assert.strictEqual(PR.FONTS.length, 11);
  assert.strictEqual(PR.PLATES.filter((x) => x.lv).length, 11);
  assert.ok(PR.PLATES.every((x) => !x.lv !== !x.r), "a plate comes from a level or from the shop");
  assert.strictEqual(PR.TABLES.length, 6);
});

test("XP: a win online is 55, a lost online game 30, against the computer less", () => {
  const st = PR.blank("00000000");
  const win = PR.award(st, { online: true, won: true }, { day: 0 });
  assert.strictEqual(win.xp, C.xp.onlineGame + C.xp.onlineWin);
  assert.strictEqual(PR.award(st, { online: true }, { day: 0 }).xp, C.xp.onlineGame);
  assert.strictEqual(PR.award(st, { online: false, won: true }, { day: 0 }).xp, C.xp.botGame + C.xp.botWin);
  assert.strictEqual(PR.award(st, { online: true, draw: true }, { day: 0 }).xp, C.xp.onlineGame + C.xp.onlineDraw);
  assert.strictEqual(st.xp, 0, "award does not touch the state it is given");
});

test("XP: places count only where a game reports them", () => {
  const st = PR.blank("00000000"), f = (ev) => PR.award(st, Object.assign({ online: true }, ev), { day: 0 }).xp;
  assert.strictEqual(f({ place: 1, players: 4 }), C.xp.onlineGame + C.xp.onlineWin);
  assert.strictEqual(f({ place: 2, players: 4 }), C.xp.onlineGame + C.xp.place2);
  assert.strictEqual(f({ place: 3, players: 4 }), C.xp.onlineGame + C.xp.place3);
  assert.strictEqual(f({ place: 4, players: 4 }), C.xp.onlineGame);
  assert.strictEqual(f({ place: 2, players: 2 }), C.xp.onlineGame, "second of two is simply a loss");
  assert.strictEqual(f({}), C.xp.onlineGame);
});

test("XP: first game of the day and the streak count once per day", () => {
  let st = PR.blank("00000000");
  const a = PR.award(st, { online: true }, { day: 100, streak: 3 });
  assert.strictEqual(a.xp, C.xp.onlineGame + C.xp.firstOfDay + C.xp.streakPerDay * 2);
  const b = PR.award(a.st, { online: true }, { day: 100, streak: 3 });
  assert.strictEqual(b.xp, C.xp.onlineGame, "no second bonus on the same day");
  const c = PR.award(b.st, { online: true }, { day: 101, streak: 99 });
  assert.strictEqual(c.xp, C.xp.onlineGame + C.xp.firstOfDay + C.xp.streakPerDay * (C.xp.streakMaxDays - 1), "the streak bonus has a ceiling");
});

test("XP: playing the computer is capped per day, a new day starts fresh", () => {
  let st = PR.blank("00000000"), total = 0;
  for (let i = 0; i < 40; i++) { const r = PR.award(st, { online: false, won: true }, { day: 5 }); st = r.st; total += r.xp - (i === 0 ? C.xp.firstOfDay : 0); }
  assert.strictEqual(total, C.xp.botDayCap);
  const next = PR.award(st, { online: false, won: true }, { day: 6 });
  assert.ok(next.xp > C.xp.firstOfDay, "a new day pays again");
});

test("10 wins online and 0 XP before: the player is past level 2", () => {
  let st = PR.blank("00000000");
  for (let i = 0; i < 7; i++) st = PR.award(st, { online: true, won: true }, { day: 1 }).st;
  assert.ok(PR.levelOf(st.xp).level >= 2);
});

test("level up pays coins once and names what was unlocked", () => {
  const st = PR.blank("11111111");
  st.xp = C.xpPerLevel - 1;
  const r = PR.award(st, { online: true }, { day: 0 });
  assert.strictEqual(PR.levelOf(r.st.xp).level, 2);
  assert.strictEqual(r.levelUps.length, 1);
  assert.strictEqual(r.levelUps[0].level, 2);
  assert.strictEqual(PR.boxes(r.st), 1, "and a chest");
  assert.strictEqual(r.st.coins, C.coins.perLevel);
  assert.strictEqual(PR.grant(r.st).length, 0, "paying again does nothing");
  assert.strictEqual(r.st.coins, C.coins.perLevel);
});

test("one award can cross several levels and every level is paid", () => {
  const st = PR.blank("11111111");
  st.xp = PR.xpFor(10) - 5;
  const r = PR.award(st, { online: true, won: true }, { day: 1, streak: 7 });
  const lv = PR.levelOf(r.st.xp).level;
  assert.ok(lv >= 10);
  assert.strictEqual(r.levelUps.map((u) => u.level).join(), Array.from({ length: lv - 1 }, (_, i) => i + 2).join());
  const sum = r.levelUps.reduce((n, u) => n + u.coinsTotal, 0);
  assert.strictEqual(r.st.coins, sum);
  assert.strictEqual(PR.coinsAt(10), C.coins.perLevel + C.coins.everyTenth);
});

test("random textures: stable per seed, never twice, in the plan's levels", () => {
  for (const seed of ["00000000", "deadbeef", "12345678", "ffffffff", "0badf00d"]) {
    const d = PR.draws(seed, 60);
    assert.deepStrictEqual(d.map((x) => x.level), PR.randomLevels());
    assert.deepStrictEqual(PR.draws(seed, 60), d, "same seed, same draws");
    assert.strictEqual(new Set(d.map((x) => x.id)).size, d.length);
    assert.deepStrictEqual(PR.draws(seed, 24).map((x) => x.level), [5, 15]);
    assert.strictEqual(PR.draws(seed, 4).length, 0);
  }
  assert.notDeepStrictEqual(PR.draws("00000000", 60), PR.draws("deadbeef", 60), "different seeds differ");
});

test("random textures: rarity weights, every rarity can drop", () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) for (const d of PR.draws(PR.newSeed(), 60)) seen.add(PR.find(PR.TEXTURES, d.id).r);
  assert.deepStrictEqual([...seen].sort(), ["c", "e", "l", "m", "r"]);
});

test("free choice: a pick from level 10, not mythic, not owned, one per slot", () => {
  let st = PR.blank("22222222");
  assert.strictEqual(PR.pick(st, "die", "ice").ok, false, "no pick before level 10");
  st.xp = PR.xpFor(10); st.rl = 10; st.sl = 10;
  assert.strictEqual(PR.owned(st).picksLeft, 1);
  assert.strictEqual(PR.pick(st, "die", "void").ok, false, "mythic only drops");
  assert.strictEqual(PR.pick(st, "die", "nonsense").ok, false);
  assert.strictEqual(PR.pick(st, "x", "ice").ok, false);
  const r = PR.pick(st, "die", "lava");
  assert.ok(r.ok);
  assert.strictEqual(PR.owned(r.st).picksLeft, 0);
  assert.ok(PR.owned(r.st).textures.die.lava);
  assert.strictEqual(PR.pick(r.st, "card", "ice").ok, false, "second pick has to wait for level 20");
});

test("a drop that repeats a picked texture pays coins instead", () => {
  const seed = "deadbeef", drop = PR.draws(seed, 60)[1]; // the drop of level 15
  const st = PR.blank(seed);
  st.xp = PR.xpFor(15) - 1; st.rl = 14; st.sl = 14;
  st.picks.push("die:" + drop.id); // picked earlier with the free choice of level 10
  const r = PR.award(st, { online: true }, { day: 1 });
  const up = r.levelUps.find((u) => u.level === 15);
  assert.ok(up, "level 15 was reached");
  assert.strictEqual(up.duplicate, true);
  assert.strictEqual(up.coinsTotal, PR.coinsAt(15) + C.coins.duplicateTexture);
  const fresh = PR.blank(seed); fresh.xp = PR.xpFor(15) - 1; fresh.rl = 14; fresh.sl = 14;
  const f = PR.award(fresh, { online: true }, { day: 1 }).levelUps.find((u) => u.level === 15);
  assert.ok(!f.duplicate && f.drop.id === drop.id, "without the pick there is the drop and no extra coins");
});

test("textures count for dice and cards, can be bought, and everything is reachable", () => {
  const st = Object.assign(PR.blank("22222222"), { coins: 1000000 });
  const r = PR.buy(st, "tex:void");
  assert.ok(r.ok, "even mythic textures are for sale");
  const own = PR.owned(r.st);
  assert.ok(own.textures.die.void && own.textures.card.void);
  assert.strictEqual(PR.equip(r.st, { dieTex: "void", cardTex: "void" }).st.eq.cardTex, "void");
  assert.strictEqual(PR.buy(r.st, "tex:void").error, "owned");
  let all = r.st;
  for (const slot of PR.SLOTS) for (const it of PR.SHOP[slot]) { const b = PR.buy(all, slot + ":" + it.id); if (b.ok) all = b.st; }
  assert.strictEqual(Object.keys(PR.clean(all).bought).length, PR.SLOTS.reduce((n, s) => n + PR.SHOP[s].length, 0));
  assert.strictEqual(Object.keys(PR.owned(all).textures.die).length, PR.TEXTURES.length);
  const twice = PR.clean({ xp: PR.xpFor(20), picks: ["die:ice", "card:ice"] });
  assert.strictEqual(PR.owned(twice).picksLeft, 1, "the same texture twice gives the second choice back");
});

test("a drop that was bought before pays the price back", () => {
  const seed = "deadbeef", drop = PR.draws(seed, 60)[1];
  const st = Object.assign(PR.blank(seed), { xp: PR.xpFor(15) - 1, rl: 14, sl: 14, bought: ["tex:" + drop.id] });
  const up = PR.award(st, { online: true }, { day: 1 }).levelUps.find((u) => u.level === 15);
  assert.strictEqual(up.coinsTotal, PR.coinsAt(15) + PR.find(PR.SHOP.tex, drop.id).price);
});

test("coins of levels paid at the old rate are topped up once", () => {
  const old = { seed: "22222222", xp: PR.xpFor(20), rl: 20, sl: 20, coins: 19 * 50 + 2 * 250 };
  const st = PR.clean(old);
  assert.strictEqual(st.coins, 19 * PR.CONFIG.coins.perLevel + 2 * PR.CONFIG.coins.everyTenth);
  assert.strictEqual(PR.clean(st).coins, st.coins);
});

test("migration: old statistics become XP once, with the coins of the levels reached", () => {
  const st = PR.migrate({ kniffel: { g: 100, w: 40, d: 0, og: 60, ow: 25 }, uno: { g: 20, w: 5, d: 2, og: 0, ow: 0 } }, "33333333");
  const xp = 60 * C.xp.onlineGame + 25 * C.xp.onlineWin + 40 * C.xp.botGame + 15 * C.xp.botWin + 20 * C.xp.botGame + 5 * C.xp.botWin + 2 * C.xp.botDraw;
  assert.strictEqual(st.xp, xp);
  assert.strictEqual(st.mig, 1);
  const lv = PR.levelOf(xp).level;
  assert.strictEqual(st.rl, lv);
  assert.strictEqual(st.sl, 1, "the window has not shown anything yet");
  const pen = PR.pending(st);
  assert.strictEqual(pen.to, lv);
  assert.strictEqual(pen.levels.length, lv - 1);
  assert.strictEqual(PR.boxes(st), 1, "one chest, not one for every old level");
  assert.strictEqual(PR.owned(st).colors.length, lv + 1, "the colours of the old levels stay");
  assert.strictEqual(pen.picks, PR.pickLevels().filter((l) => l <= lv).length);
  assert.strictEqual(pen.coins, st.coins, "the window adds up to what was paid");
  assert.strictEqual(st.coins, Array.from({ length: lv - 1 }, (_, i) => PR.coinsAt(i + 2)).reduce((a, b) => a + b, 0));
  assert.strictEqual(PR.migrate({}, "33333333").xp, 0);
  assert.strictEqual(PR.fromStats({ x: { g: "abc", w: -4 } }), 0);
});

test("balance: the profile used in the plan (212 games, 96 wins) lands in the middle, level 60 is a few months away", () => {
  const lv = PR.levelOf(PR.fromStats({ all: { g: 212, w: 96, d: 0, og: 212, ow: 96 } })).level;
  assert.ok(lv >= 20 && lv <= 32, "veteran level " + lv);
  const evening = 6 * C.xp.onlineGame + 3 * C.xp.onlineWin + C.xp.firstOfDay;
  const evenings = (PR.xpFor(60)) / evening;
  assert.ok(evenings > 40 && evenings < 120, "evenings to level 60: " + evenings);
});

test("shop: a purchase needs the coins, takes exactly the price, and only once", () => {
  let st = PR.blank("44444444");
  assert.strictEqual(PR.buy(st, "hat:crown").error, "coins");
  assert.strictEqual(PR.buy(st, "hat:nothing").error, "item");
  assert.strictEqual(PR.buy(st, "toString:x").error, "item");
  assert.strictEqual(PR.buy(st, "__proto__:cap").error, "item");
  st.coins = 1000;
  const r = PR.buy(st, "hat:crown");
  assert.ok(r.ok);
  assert.strictEqual(r.st.coins, 1000 - PR.find(PR.SHOP.hat, "crown").price);
  assert.ok(PR.owned(r.st).hats.includes("crown"));
  assert.strictEqual(PR.buy(r.st, "hat:crown").error, "owned");
  assert.strictEqual(st.coins, 1000, "the old state is untouched");
  let s2 = PR.buy(PR.buy(Object.assign(PR.blank("44444444"), { coins: 150 }), "hat:cap").st, "hat:sunhat");
  assert.strictEqual(s2.ok, false, "150 coins do not cover two 100-coin hats");
  assert.ok(s2.st.coins >= 0);
});

test("equip: only owned things stick, nothing breaks on garbage", () => {
  let st = PR.blank("55555555");
  st.coins = 5000; st.xp = PR.xpFor(16); st.rl = 16; st.sl = 16; st.fl = 16;
  st = PR.buy(st, "frame:gold").st;
  const r = PR.equip(st, { frame: "gold", hat: "crown", plate: "ice", font: "caveat", dieBody: 4, diePip: 99, nameFx: "glow", dieTex: "void" });
  assert.strictEqual(r.st.eq.frame, "gold");
  assert.strictEqual(r.st.eq.hat, "", "crown was not bought");
  assert.strictEqual(r.st.eq.plate, "ice");
  assert.strictEqual(r.st.eq.font, "caveat");
  assert.strictEqual(r.st.eq.dieBody, 4);
  assert.strictEqual(r.st.eq.diePip, -1, "colour 99 does not exist");
  assert.strictEqual(r.st.eq.nameFx, "glow");
  assert.strictEqual(r.st.eq.dieTex, "");
  const g = PR.equip(r.st, { plate: { x: 1 }, font: null, dieBody: "7", frame: ["gold"], nameFx: "rm -rf" });
  assert.strictEqual(g.st.eq.plate, "plain");
  assert.strictEqual(g.st.eq.dieBody, -1);
  assert.strictEqual(g.st.eq.nameFx, "");
});

test("clean: hostile state from a cookie or a message comes out valid", () => {
  const bad = [null, 5, "x", [], { xp: "NaN", coins: -50, picks: "x", bought: {}, eq: [], seed: "zz" }, { xp: 1e30, coins: 1e30, picks: new Array(1000).fill("die:ice"), bought: ["hat:crown", "hat:crown", "constructor:x", "hat:__proto__"] }];
  for (const x of bad) {
    const s = PR.clean(x);
    assert.ok(Number.isInteger(s.xp) && s.xp >= 0 && Number.isInteger(s.coins) && s.coins >= 0);
    assert.match(s.seed, /^[0-9a-f]{8}$/);
    assert.ok(s.picks.length <= 6 && new Set(s.bought).size === s.bought.length);
    assert.ok(!s.bought.some((b) => !/^(hat|frame):[a-z]+$/.test(b)));
    assert.ok(s.rl >= 1 && s.rl <= PR.levelOf(s.xp).level);
  }
  assert.ok(PR.clean({ xp: 0, picks: ["die:ice"] }).picks.length === 0, "no pick slot at level 1");
});

test("rewards preview and next texture", () => {
  assert.strictEqual(PR.rewardsAt(10).pick, true);
  assert.strictEqual(PR.rewardsAt(15).randomTexture, true);
  assert.strictEqual(PR.rewardsAt(15).plate.id, "ice");
  assert.strictEqual(PR.rewardsAt(2).font.id, "fredoka");
  assert.strictEqual(PR.rewardsAt(7).table.id, "sunset");
  assert.deepStrictEqual(PR.nextTexture(0), { level: 5, pick: false });
  assert.deepStrictEqual(PR.nextTexture(27), { level: 30, pick: true });
  assert.strictEqual(PR.nextTexture(60), null);
  assert.strictEqual(PR.rewardsAt(61).box, true);
});

// profile.js in a fake browser -------------------------------------------------------------------------------
function browser(host = "kniffel.cool-kidz.net", cookies = {}, ls = {}) {
  const win = {
    location: { hostname: host, protocol: "https:" },
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    document: {
      get cookie() { return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; "); },
      set cookie(s) { const [kv] = s.split(";"); const i = kv.indexOf("="); cookies[kv.slice(0, i)] = kv.slice(i + 1); win.cookieWrites = (win.cookieWrites || []).concat(s); }
    }
  };
  win.window = win;
  vm.createContext(win);
  for (const f of ["avatars.js", "progress.js"]) vm.runInContext(fs.readFileSync(path.join(shared, f), "utf8"), win);
  vm.runInContext("window.SAAvatars = SAAvatars; window.SAProgress = SAProgress;", win);
  vm.runInContext(fs.readFileSync(path.join(shared, "profile.js"), "utf8"), win);
  return { P: vm.runInContext("SAProfile", win), win, cookies, ls };
}

test("profile: a finished game gives XP, the same game again does not", () => {
  const { P } = browser();
  assert.strictEqual(P.level().level, 1);
  assert.ok(P.result("kniffel", "r1", { won: true, online: true }));
  const xp = P.level().xp;
  assert.ok(xp >= C.xp.onlineGame + C.xp.onlineWin, "game + win (+ first of the day)");
  assert.ok(!P.result("kniffel", "r1", { won: true, online: true }));
  assert.strictEqual(P.level().xp, xp, "no second payout for the same game");
});

test("profile: old statistics turn into a level the first time, and are not counted twice", () => {
  const cookies = { sa_profile: encodeURIComponent(JSON.stringify({ v: 1, name: "Ben", u: 5, stats: { uno: { g: 30, w: 10, d: 0, cs: 0, bs: 2, og: 30, ow: 10, k: "x" } } })) };
  const { P } = browser("uno.cool-kidz.net", cookies);
  const want = 30 * C.xp.onlineGame + 10 * C.xp.onlineWin;
  assert.strictEqual(P.level().xp, want);
  assert.strictEqual(P.look().mig, 1);
  P.result("uno", "z", { won: false, online: true });
  assert.strictEqual(P.level().xp, want + C.xp.onlineGame + C.xp.firstOfDay);
  assert.strictEqual(browser("uno.cool-kidz.net", cookies).P.level().xp, P.level().xp, "another game page reads the same state");
});

test("profile: a new player starts at level 1 with nothing, the first result does not migrate twice", () => {
  const { P } = browser();
  const l = P.level();
  assert.deepStrictEqual([l.level, l.xp, l.coins], [1, 0, 0]);
  assert.strictEqual(P.look().mig, 1, "marked as worked out, so the statistics are never counted again");
  assert.strictEqual(P.pendingLevel(), 0);
});

test("profile: levelling up shows a pending level until it is acknowledged", () => {
  const { P } = browser();
  const st = P.look(); // level 1
  for (let i = 0; i < 12; i++) P.result("kniffel", "w" + i, { won: true, online: true });
  assert.ok(P.level().level >= 2);
  assert.strictEqual(P.pendingLevel(), P.level().level);
  assert.ok(P.level().coins >= C.coins.perLevel);
  P.ackLevel();
  assert.strictEqual(P.pendingLevel(), 0);
  assert.ok(st);
});

test("profile: the shop and the equipment survive a reload on another game page", () => {
  const a = browser();
  for (let i = 0; i < 40; i++) a.P.result("kniffel", "g" + i, { won: true, online: true });
  const coins = a.P.level().coins;
  assert.ok(coins >= 100, "coins " + coins);
  assert.ok(a.P.buy("hat:cap").ok);
  assert.strictEqual(a.P.level().coins, coins - 100);
  assert.ok(a.P.equip({ hat: "cap" }).ok);
  const b = browser("uno.cool-kidz.net", a.cookies);
  assert.strictEqual(b.P.look().eq.hat, "cap");
  assert.strictEqual(b.P.level().coins, coins - 100);
  assert.strictEqual(b.P.buy("hat:cap").ok, false);
  assert.strictEqual(b.P.buy("hat:crown").ok, false, "not enough coins");
});

test("profile: the look cookie is its own and stays small, also at the top level with every item", () => {
  const { P, cookies } = browser();
  const st = PR.blank("abcdef01");
  Object.assign(st, { xp: PR.xpFor(60), coins: 99999, rl: 60, sl: 60 });
  st.picks = ["die:wood", "card:grass", "die:ice", "card:sakura", "die:marble", "card:candy"];
  st.bought = PR.SHOP.hat.map((h) => "hat:" + h.id).concat(PR.SHOP.frame.map((f) => "frame:" + f.id));
  st.eq = Object.assign({}, st.eq, { dieBody: 40, diePip: 41, dieTex: "wood", cardBack: 30, cardMark: 31, cardTex: "grass", plate: "prism", font: "marker", nameColor: 55, nameFx: "outline", hat: "crown", frame: "rainbow" });
  assert.ok(P.importAll({ v: 1, name: "Max", lk: st }), "restored through a backup, so it takes the real path through clean() and the cookie");
  assert.ok(cookies.sa_look, "the look has its own cookie");
  assert.ok(cookies.sa_look.length < 3300, "cookie value is " + cookies.sa_look.length + " bytes");
  const l = P.look();
  assert.deepStrictEqual([l.eq.hat, l.eq.frame, l.eq.plate, l.eq.font, l.eq.dieTex, l.eq.cardTex], ["crown", "rainbow", "prism", "marker", "wood", "grass"]);
  assert.strictEqual(l.picks.length, 6);
  assert.strictEqual(l.bought.length, PR.SHOP.hat.length + PR.SHOP.frame.length);
  assert.strictEqual(browser("uno.cool-kidz.net", cookies).P.look().eq.hat, "crown", "another game page reads it from the cookie");
});

test("profile: a backup code carries the look, and a restore never lowers the level", () => {
  const a = browser();
  for (let i = 0; i < 30; i++) a.P.result("kniffel", "g" + i, { won: true, online: true });
  const exp = JSON.parse(JSON.stringify(a.P.exportAll()));
  exp.name = "Mara";
  assert.ok(exp.lk && exp.lk.xp === a.P.level().xp);
  const b = browser();
  assert.ok(b.P.importAll(exp));
  assert.strictEqual(b.P.level().xp, a.P.level().xp);
  assert.strictEqual(b.P.look().seed, a.P.look().seed, "the seed travels, so the random textures are the same");
  // a weaker backup does not overwrite a stronger device
  const weak = JSON.parse(JSON.stringify(exp)); weak.lk.xp = 10;
  assert.ok(a.P.importAll(weak));
  assert.strictEqual(a.P.level().xp, exp.lk.xp);
  // a backup from before levels existed: still works, no look in it
  const old = browser();
  assert.ok(old.P.importAll({ v: 1, name: "Alt", stats: { uno: { g: 5, w: 1 } } }));
  assert.ok(old.P.level().level >= 1);
});

test("profile: reset of the statistics keeps level, coins and items", () => {
  const { P } = browser();
  for (let i = 0; i < 20; i++) P.result("kniffel", "g" + i, { won: true, online: true });
  const xp = P.level().xp;
  P.resetAll();
  assert.strictEqual(P.level().xp, xp);
  P.reset("kniffel");
  assert.strictEqual(P.level().xp, xp);
});

test("profile: without progress.js the profile still works", () => {
  const ls = {}, cookies = {};
  const win = { location: { hostname: "x.test", protocol: "http:" }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; } }, document: { get cookie() { return ""; }, set cookie(s) {} } };
  win.window = win; vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(shared, "avatars.js"), "utf8"), win);
  vm.runInContext("window.SAAvatars = SAAvatars;", win);
  vm.runInContext(fs.readFileSync(path.join(shared, "profile.js"), "utf8"), win);
  const P = vm.runInContext("SAProfile", win);
  assert.ok(P.result("uno", "a", { won: true }));
  assert.strictEqual(P.level(), null);
  assert.strictEqual(P.pendingLevel(), 0);
  assert.strictEqual(P.buy("hat:cap").ok, false);
  assert.ok(P.exportAll());
  assert.ok(cookies);
});

test("pending: the window sums up the levels not shown yet and is empty when nothing is new", () => {
  const st = PR.blank("66666666");
  assert.strictEqual(PR.pending(st).levels.length, 0);
  st.xp = PR.xpFor(16); st.rl = 16; st.sl = 9;
  const p = PR.pending(st);
  assert.deepStrictEqual(p.levels.map((l) => l.level), [10, 11, 12, 13, 14, 15, 16]);
  assert.strictEqual(p.picks, 1);
  assert.strictEqual(p.drops.length, 1, "level 15 has a drop");
  assert.deepStrictEqual(p.plates.map((x) => x.id), ["ice"]);
  assert.deepStrictEqual(p.fonts.map((x) => x.id), ["caveat"]);
  assert.deepStrictEqual(p.tables.map((x) => x.id), []);
  assert.strictEqual(p.coins, [10, 11, 12, 13, 14, 15, 16].reduce((n, l) => n + PR.coinsAt(l), 0));
});

test("achievements: each one is paid once, XP can level up, bad ids are ignored", () => {
  const st = PR.blank("77777777");
  const r = PR.claim(st, [{ id: "first", xp: 50 }, { id: "win1", xp: 50 }, { id: "first", xp: 50 }, { id: "__proto__", xp: 9 }, { id: "Bad Id", xp: 9 }, null, { id: "big", xp: 99999 }]);
  assert.deepStrictEqual(r.got.map((g) => g.id), ["first", "win1", "big"]);
  assert.strictEqual(r.xp, 50 + 50 + 2000, "a single achievement is capped");
  assert.ok(PR.levelOf(r.st.xp).level > 1 && r.levelUps.length > 0, "the XP is paid out as levels");
  assert.strictEqual(PR.claim(r.st, [{ id: "first", xp: 50 }]).got.length, 0);
  assert.strictEqual(st.xp, 0);
  assert.strictEqual(PR.claim(st, "x").got.length, 0);
});

test("title and medals only come from claimed achievements", () => {
  let st = PR.blank("88888888");
  st.claimed = ["first", "win1", "g10", "g50"];
  const r = PR.equip(st, { title: "win1", medals: ["first", "nope", "first", "g10", "g50", "win1"] });
  assert.strictEqual(r.st.eq.title, "win1");
  assert.deepStrictEqual(r.st.eq.medals, ["first", "g10", "g50"]);
  assert.strictEqual(PR.equip(st, { title: "legend" }).st.eq.title, "");
  assert.deepStrictEqual(PR.equip(st, { medals: "first" }).st.eq.medals, []);
  assert.deepStrictEqual(PR.clean({ claimed: ["a1", "a1", "X", 5, "ok-no"] }).claimed, ["a1"]);
});

test("visiting card: only catalogue ids and small numbers get through, defaults are left out", () => {
  const st = PR.blank("99999999");
  st.xp = PR.xpFor(30); st.rl = 30; st.sl = 30; st.fl = 30; st.bought = ["hat:crown", "frame:gold"]; st.claimed = ["first", "win1"]; st.picks = ["die:lava"];
  st.eq = Object.assign(st.eq, { hat: "crown", frame: "gold", plate: "ice", font: "caveat", nameColor: 4, nameFx: "glow", dieTex: "lava", dieBody: 2, title: "win1", medals: ["first", "win1"] });
  const c = PR.card(PR.clean(st));
  assert.strictEqual(c.lv, 30);
  assert.deepStrictEqual(Object.keys(c.eq).sort(), ["dieBody", "dieTex", "font", "frame", "hat", "nameColor", "nameFx", "plate"]);
  assert.ok(JSON.stringify(c).length < 330, "a normal card is small: " + JSON.stringify(c).length);
  assert.deepStrictEqual(PR.card(PR.blank("99999999")), { lv: 1, eq: {} }, "a new player sends next to nothing");
  assert.deepStrictEqual(PR.cleanCard(c), c, "cleaning a clean card changes nothing");
  assert.deepStrictEqual(PR.cleanCard(c), c, "cleaning a clean card changes nothing");
});

test("visiting card: hostile input from the wire", () => {
  for (const x of [null, undefined, 5, "x", [], true]) assert.strictEqual(PR.cleanCard(x), null);
  const c = PR.cleanCard({ lv: 1e12, eq: { hat: "__proto__", frame: "constructor", plate: "x", font: { a: 1 }, nameColor: 999, nameFx: "<script>", dieTex: "nope", cardTex: ["lava"], dieBody: "3", cardBack: -4, extra: "x", __proto__: { evil: 1 } } });
  assert.deepStrictEqual(c, { lv: 999, eq: {} });
  assert.deepStrictEqual(PR.cleanCard({ lv: -5, eq: "x" }), { lv: 1, eq: {} });
  assert.ok(!("evil" in PR.cleanCard({ eq: JSON.parse('{"__proto__":{"evil":1}}') }).eq));
});

test("visiting card: title, medals and numbers only with full visibility; hidden means no card", () => {
  const st = PR.blank("55555555"); st.xp = PR.xpFor(12);
  st.ds = { ti: "Seriensieger", md: [{ i: "🏆", n: "Siegertyp", t: "g" }, { i: "🔥", n: "Auf Kurs", t: "s" }] };
  const stats = { g: 212, w: 96, t: [["kniffel", 90, 55], ["uno", 70, 30], ["skyjo", 40, 11], ["x1", 1, 0]] };
  const full = PR.card(st, stats);
  assert.strictEqual(full.ti, "Seriensieger");
  assert.deepStrictEqual(full.md.map((m) => m.n), ["Siegertyp", "Auf Kurs"]);
  assert.deepStrictEqual(full.s, { g: 212, w: 96, t: [["kniffel", 90, 55], ["uno", 70, 30], ["skyjo", 40, 11]] });
  assert.ok(JSON.stringify(full).length < 700, "size " + JSON.stringify(full).length);
  assert.deepStrictEqual(PR.cleanCard(full), full);
  st.vis = "s";
  assert.deepStrictEqual(PR.card(st, stats), { lv: 12, eq: {} }, "skins and level only");
  st.vis = "h";
  assert.strictEqual(PR.card(st, stats), null, "nothing at all");
  assert.strictEqual(PR.clean({ vis: "x" }).vis, "a");
  assert.strictEqual(PR.clean({ vis: "h" }).vis, "h");
});

test("visiting card: hostile title, medal text and numbers are plain and small", () => {
  const c = PR.cleanCard({ lv: 3, ti: "<img src=x onerror=1>" + "x".repeat(80), md: [{ i: "🏆", n: "A\u202eB<script>", t: "z" }, { i: "", n: "x" }, null, { i: "🔥", n: "ok", t: "p" }, 5], s: { g: "abc", w: -4, t: [["__proto__", 1, 1], ["uno", 1e12, "x"], 7, ["ok", 3, 2]] } });
  assert.ok(!/[<>]/.test(c.ti) && c.ti.length <= 24);
  assert.deepStrictEqual(c.md.map((m) => [m.i, m.t]), [["🏆", "b"], ["🔥", "p"]]);
  assert.ok(!/[<>]/.test(c.md[0].n) && !c.md[0].n.includes("\u202e"));
  assert.strictEqual(c.s, undefined, "no games, no numbers");
  const d = PR.cleanCard({ s: { g: 5, w: 2, t: [["uno", 1e12, "x"], ["ok", 3, 2], ["__proto__", 1, 1]] } });
  assert.deepStrictEqual(d.s, { g: 5, w: 2, t: [["uno", 99999, 0], ["ok", 3, 2]] });
});

test("profile: a counted game tells the listeners what it earned, a repeat does not", () => {
  const { P } = browser();
  const got = [];
  P.onResult((i) => got.push(i));
  P.result("kniffel", "x1", { won: true, online: true });
  P.result("kniffel", "x1", { won: true, online: true });
  assert.strictEqual(got.length, 1);
  assert.strictEqual(got[0].game, "kniffel");
  assert.ok(got[0].xp >= C.xp.onlineGame + C.xp.onlineWin);
  assert.ok(got[0].parts.length >= 2 && got[0].parts.every((p) => typeof p.why === "string" && p.xp > 0));
  assert.strictEqual(got[0].level.level, P.level().level);
  assert.ok(Array.isArray(got[0].levelUps));
  P.onResult(() => { throw new Error("a broken listener must not break the game"); });
  assert.ok(P.result("kniffel", "x2", { online: true }));
});

test("XP: a game that was ended early gives its share, the day bonus needs a quarter of a game", () => {
  const st = PR.blank("00000000");
  const half = PR.award(st, { online: true, won: true, part: 0.5 }, { day: 5 });
  assert.strictEqual(half.xp, Math.round(C.xp.onlineGame / 2) + Math.round(C.xp.onlineWin / 2) + C.xp.firstOfDay);
  assert.match(half.parts[0].why, /50 %/);
  const bit = PR.award(st, { online: true, part: 0.1 }, { day: 5 });
  assert.strictEqual(bit.xp, Math.round(C.xp.onlineGame / 10));
  assert.strictEqual(bit.st.day, 0, "the bonus of the day is still open");
  assert.strictEqual(PR.award(st, { online: true, part: -3 }, { day: 5 }).xp, 0);
});

test("visiting card: won dice designs only for the games they belong to", () => {
  assert.deepStrictEqual(PR.cleanCard({ lv: 3, eq: { won: ["wuerfelpoker:fuenfling", "uno:fuenfling", "x:y", 7, "wuerfelpoker:fuenfling"] } }).eq.won, ["wuerfelpoker:fuenfling"]);
  assert.strictEqual(PR.cleanCard({ lv: 3, eq: { won: "nope" } }).eq.won, undefined);
});

test("chests: one per level, random colour, coins or a shop item, nothing twice, a reload does not reroll", () => {
  const open = (seed, lv) => { let st = Object.assign(PR.blank(seed), { xp: PR.xpFor(lv) }); const got = []; while (PR.boxes(st)) { const r = PR.openBox(st); assert.ok(r.ok); assert.deepStrictEqual(PR.openBox(PR.clean(st)).prize, r.prize, "same again after a reload"); st = PR.clean(r.st); got.push(r); } return { st, got }; };
  const { st, got } = open("0badcafe", 70);
  assert.strictEqual(got.length, 69);
  assert.strictEqual(PR.openBox(st).ok, false, "no more chests");
  const cols = got.map((g) => g.color).filter(Boolean).map((c) => c.i);
  assert.strictEqual(new Set(cols).size, 58, "every colour once, then none are left");
  assert.strictEqual(PR.owned(st).colors.length, PR.COLORS.length);
  const items = got.filter((g) => g.prize.slot !== "coins").map((g) => g.prize.slot + ":" + g.prize.id);
  assert.strictEqual(new Set(items).size, items.length); assert.ok(items.every((k) => st.bought.includes(k)));
  assert.strictEqual(st.coins, got.filter((g) => g.prize.slot === "coins").reduce((n, g) => n + g.prize.n, 0));
  assert.notDeepStrictEqual(open("11111111", 12).got.map((g) => g.color.i), open("22222222", 12).got.map((g) => g.color.i), "others get other colours");
});

test("chests: about four in ten hold an item, all rarities turn up", () => {
  const by = {}; let n = 0, items = 0;
  for (let i = 0; i < 3000; i++) { const r = PR.openBox(Object.assign(PR.blank(), { xp: PR.xpFor(2) })); n++; if (r.prize.slot !== "coins") { items++; by[r.prize.r] = (by[r.prize.r] || 0) + 1; } }
  assert.ok(items / n > 0.35 && items / n < 0.45, items / n);
  for (const k of ["c", "r", "e", "l", "m"]) assert.ok(by[k] > 0, k);
  assert.ok(by.c > by.e && by.e > by.m);
});

test("chests: players from before keep their colours, junk in the state is harmless, a full shelf gives coins", () => {
  const old = PR.clean({ seed: "deadbeef", xp: PR.xpFor(9), rl: 9, sl: 9, cr: 2, eq: { nameColor: 9 } });
  assert.strictEqual(old.eq.nameColor, 9); assert.strictEqual(PR.boxes(old), 1);
  const r = PR.openBox(old); assert.ok(r.color.i > 9); assert.strictEqual(PR.boxes(PR.clean(r.st)), 0);
  assert.strictEqual(PR.equip(r.st, { nameColor: r.color.i }).st.eq.nameColor, r.color.i);
  const bad = PR.clean({ seed: "deadbeef", xp: 400, cx: -5, cn: 999, fl: "x" }); assert.ok(PR.boxes(bad) <= 1 && PR.owned(bad).colors.length <= 60);
  const all = []; for (const s of PR.SLOTS) for (const it of PR.SHOP[s]) all.push(s + ":" + it.id);
  for (let i = 0; i < 40; i++) assert.strictEqual(PR.openBox(Object.assign(PR.blank(), { xp: PR.xpFor(2), bought: all.slice() })).prize.slot, "coins");
  const st = Object.assign(PR.blank("deadbeef"), { bought: all });
  assert.deepStrictEqual(PR.clean(Object.assign({}, st, { bought: PR.packBought(all) })).bought, all, "the short spelling of the cookie");
  assert.deepStrictEqual(PR.clean(Object.assign({}, st, { bought: all.join("~").replace(/:/g, ".") })).bought, all, "the older short spelling");
  assert.ok(encodeURIComponent(JSON.stringify(Object.assign({}, st, { bought: PR.packBought(all) }))).length < 3700, "everything still fits into the cookie");
});
