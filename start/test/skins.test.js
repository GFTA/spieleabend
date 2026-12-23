"use strict";
// Markup of what players wear (shared/skins.js), the page that uses it (profile.html) and the files the start server hands out
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const shared = path.join(__dirname, "..", "..", "shared"), pub = path.join(__dirname, "..", "public");
const PR = require(path.join(shared, "progress.js"));
const SK = require(path.join(shared, "skins.js"));

test("avatar: escapes text, knows only catalogue items, a host crown only without a hat", () => {
  const h = SK.avatar({ av: "<img src=x onerror=alert(1)>", col: '"><script>', size: 50, hat: "crown", frame: "gold" });
  assert.ok(!h.includes("<img") && !h.includes("<script"));
  assert.match(h, /fr-gold/);
  assert.match(h, /sk-hat/);
  assert.ok(!SK.avatar({ av: "\ue100", hat: "nonsense", frame: "__proto__" }).includes("sk-hat"));
  assert.ok(!/fr-__proto__/.test(SK.avatar({ av: "\ue100", frame: "__proto__" })));
  assert.match(SK.avatar({ av: "\ue100", crown: true }), /sk-crown/);
  assert.ok(!SK.avatar({ av: "\ue100", crown: true, hat: "top" }).includes("sk-crown"));
  assert.match(SK.avatar({ av: "x", size: 9999 }), /--sz:160px/);
});

test("every hat in the shop has a drawing, every frame and texture a style in skins.css", () => {
  const css = fs.readFileSync(path.join(shared, "skins.css"), "utf8");
  for (const h of PR.SHOP.hat) assert.ok(SK.hatSVG(h.id).startsWith("<svg"), "hat " + h.id);
  for (const f of PR.SHOP.frame) for (const s of Object.keys(SK.SHAPES)) assert.ok(SK.ring(s, f.id).startsWith("url("), `frame ${f.id} on ${s}`);
  for (const s of PR.SHOP.shape.concat(PR.FREE_SHAPES)) assert.ok(SK.SHAPES[s.id], "shape " + s.id);
  for (const t of PR.TEXTURES) assert.ok(css.includes(".tx-" + t.id + "{"), "texture " + t.id);
  for (const f of PR.FONTS) assert.ok(css.includes(".fn-" + f.id + "{"), "font " + f.id);
  for (const p of PR.PLATES) assert.ok(css.includes(".pl-" + p.id), "plate " + p.id);
});

test("fonts: every face in fonts.css has its file and licence next to it", () => {
  const css = fs.readFileSync(path.join(shared, "fonts.css"), "utf8");
  const files = [...css.matchAll(/url\(fonts\/([\w-]+\.woff2)\)/g)].map((m) => m[1]);
  assert.ok(files.length >= 14);
  for (const f of files) assert.ok(fs.existsSync(path.join(shared, "fonts", f)), f);
  assert.ok(fs.readdirSync(path.join(shared, "fonts")).filter((f) => f.startsWith("LICENSE-")).length >= 12);
  for (const f of PR.FONTS.filter((x) => x.id !== "bowlby")) assert.ok(css.includes(`font-family:"${f.n}"`), f.n);
});

test("name and plate: font, colour and effect come only from the catalogue", () => {
  const n = SK.name({ name: "<b>Max</b>", font: "pacifico", color: 5, fx: "glow" });
  assert.ok(!n.includes("<b>"));
  assert.match(n, /fn-pacifico/);
  assert.match(n, /nfx-glow/);
  assert.match(n, new RegExp(PR.COLORS[5].h));
  const bad = SK.name({ name: "x", font: "evil", color: 999, fx: "x\" onload=\"" });
  assert.match(bad, /fn-bowlby/);
  assert.ok(!bad.includes("onload") && !bad.includes("style="));
  assert.match(SK.plate({ name: "A", plate: "prism", level: 7 }), /pl-prism tx-rainbow shine/);
  assert.match(SK.plate({ name: "A", plate: "zzz" }), /pl-plain/);
  assert.match(SK.plate({ name: "A", level: "9" }), /Lv 9</);
  assert.ok(!SK.plate({ name: "A", level: "9<script>" }).includes("sk-lv"), "a level that is not a number is not shown");
});

test("dice and cards: pips follow the number, unknown textures are dropped", () => {
  const pips = (n) => (SK.die(n).match(/<i class="">/g) || []).length;
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(pips), [1, 2, 3, 4, 5, 6]);
  assert.strictEqual(pips(99), 1);
  assert.match(SK.die(3, { tex: "ice", body: "#fff" }), /tx tx-ice/);
  assert.ok(!SK.die(3, { tex: "bad<script>" }).includes("tx-"));
  assert.match(SK.cardFace("K", "♥", {}), /red/);
  assert.ok(!SK.cardFace('<i>', "♠", {}).includes("<i>"));
});

test("every design in the shop has its colours and its picture, for the page and for the shop tile", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "..", "shared", "skins.css"), "utf8");
  for (const t of require("../../shared/progress.js").SHOP.table) assert.match(css, new RegExp(`:root\\[data-table="${t.id}"\\],\\.tb-${t.id}\\{[^}]*--backdrop:`), t.id);
});

test("profile.html: three tabs, loads the scripts in order, no inline handlers", () => {
  const h = fs.readFileSync(path.join(pub, "profile.html"), "utf8");
  assert.strictEqual((h.match(/role="tab"/g) || []).length, 3);
  assert.ok(["avatars.js", "progress.js", "profile.js", "skins.js", "achievements.js"].every((f, i, a) => !i || h.indexOf(`src="${f}"`) > h.indexOf(`src="${a[i - 1]}"`)));
  assert.ok(h.includes('href="skins.css"'));
  assert.ok(!/\son(click|load|error)=/i.test(h));
  for (const id of ["hero", "syncCard", "wear", "name", "avs", "sec-table", "sec-hat", "sec-frame", "sec-tex", "path", "near", "achs", "feats", "toast"]) assert.ok(h.includes(`id="${id}"`), id);
});

test("a colour lies over materials and patterns, a picture keeps its own; the pips stay readable on the mix", () => {
  for (const id of PR.TINTS) assert.ok(PR.find(PR.TEXTURES, id), id);
  assert.match(SK.dieAttrs({ dieBody: 4, dieTex: "wood" }).style, /--die-bg:linear-gradient\((#[0-9a-f]{8}),\1\),var\(--tx-wood\);/);
  assert.match(SK.dieAttrs({ dieBody: 4, dieTex: "koi" }).style, /--die-bg:var\(--tx-koi\)/);
  assert.match(SK.cardAttrs({ cardBack: 2, cardTex: "paper" }).style, /--back-bg:linear-gradient.*--face-frame:linear-gradient/);
  assert.match(SK.dieAttrs({ dieBody: 1, dieTex: "paper" }).style, /--die-pip:#fafafa/); // black over white paper
  assert.match(SK.die(5, { tex: "wood", body: "#2d6fd6" }), /--sk-tint:#2d6fd6[0-9a-f]{2};/);
});

test("dieAttrs: nothing chosen changes nothing; textures bring a readable pip colour and a ring", () => {
  assert.deepStrictEqual(SK.dieAttrs({}), { cls: "", style: "" });
  assert.deepStrictEqual(SK.dieAttrs(null), { cls: "", style: "" });
  const a = SK.dieAttrs({ dieBody: 2, diePip: 3, dieTex: "lava" });
  assert.match(a.style, /--die-bg:var\(--tx-lava\)/);
  assert.match(a.style, /--die-pip:#fafafa/);
  assert.match(a.style, /--die-ring/);
  assert.ok(!SK.dieAttrs({ dieTex: "lava" }, { flat: true }).style.includes("--tx-"), "colour-blind mode and high contrast drop the texture");
  // a pip colour that vanishes on the body is replaced by black or white
  const same = SK.dieAttrs({ dieBody: 0, diePip: 0 });
  assert.ok(SK.ratio("#f3ecd9", same.style.match(/--die-pip:(#\w+)/)[1]) >= 3);
  for (const t of PR.TEXTURES) { const s = SK.dieAttrs({ dieTex: t.id }).style; assert.ok(SK.ratio(t.b, s.match(/--die-pip:(#\w+)/)[1]) >= 3, "pips readable on " + t.id); }
  assert.ok(!SK.dieAttrs({ dieTex: "nonsense", dieBody: 999 }).style.includes("nonsense"));
});

test("cardAttrs: back, mark and frame", () => {
  assert.deepStrictEqual(SK.cardAttrs({}), { cls: "", style: "" });
  const c = SK.cardAttrs({ cardBack: 4, cardMark: 5 });
  assert.match(c.style, /--back-bg:#2d6fd6/);
  assert.match(c.style, /--face-frame:#2d6fd6/);
  assert.match(c.style, /--back-mark:#f2c230/);
  const g = SK.cardAttrs({ cardTex: "galaxy" });
  assert.match(g.style, /--back-bg:var\(--tx-galaxy\)/);
  assert.ok(SK.ratio("#2a1259", g.style.match(/--back-mark:(#\w+)/)[1]) >= 3, "the mark shows on the texture");
  assert.ok(!SK.cardAttrs({ cardTex: "galaxy" }, { flat: true }).style.includes("--tx-"));
});

test("every texture is a custom property on :root, so any element can use any of them", () => {
  const css = fs.readFileSync(path.join(shared, "skins.css"), "utf8"), root = css.slice(css.indexOf(":root{"), css.indexOf("}", css.indexOf(":root{")));
  for (const t of PR.TEXTURES) assert.ok(root.includes(`--tx-${t.id}:`), t.id);
});

test("games: dice and card backs read the skin variables and fall back to their own look", () => {
  const repo = path.join(__dirname, "..", "..");
  const html = (g) => fs.readFileSync(path.join(repo, g, "public", "index.html"), "utf8");
  for (const g of ["kniffel", "wuerfelpoker", "catan", "monopoly"]) assert.match(html(g), /\.die\{[^}]*var\(--die-bg,/, g);
  assert.match(html("uno"), /\.sfan i\{[^}]*var\(--back-bg,/, "the small cards of the others in Uno");
  for (const g of ["uno", "phase10", "skipbo", "skyjo", "poker", "explodingkittens", "rummikub"]) assert.match(html(g), /var\(--back-bg,/, g);
  assert.match(fs.readFileSync(path.join(shared, "kit.css"), "utf8"), /\.d6\{[^}]*var\(--die-bg,/, "the shared .d6 die (Mensch ärgere dich nicht, Machi Koro)");
  for (const g of fs.readdirSync(repo).filter((d) => fs.existsSync(path.join(repo, d, "public", "index.html")) && d !== "start")) {
    const h = html(g);
    assert.ok(h.includes('href="skins.css"') && h.includes('src="skins.js"'), g + " loads the skins");
  }
});

// ---- the universal layer, with a tiny fake DOM ----
const listeners = {};
const fakeDocument = (query) => ({
  body: { appended: [], appendChild(x) { this.appended.push(x); } }, activeElement: null, querySelectorAll: query,
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); }, removeEventListener(t, f) { listeners[t] = (listeners[t] || []).filter((x) => x !== f); },
  createElement() { return { setAttribute() {}, addEventListener() {}, querySelector() { return null; }, remove() { this.removed = true; }, innerHTML: "", className: "" }; }
});
function fakeDom() {
  const mk = (cls = "", data = {}) => {
    const el = { dataset: data, children: [], parts: {}, offsetWidth: 30, offsetHeight: 30, isConnected: true, html: [],
      classList: { _s: new Set(cls.split(" ").filter(Boolean)), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, [Symbol.iterator]() { return this._s[Symbol.iterator](); } },
      _style: {}, style: null, querySelectorAll(sel) { return el.parts[sel] || []; }, querySelector(sel) { return (el.parts[sel] || [])[0] || null; },
      insertAdjacentHTML(pos, h) { const c = mk(/sk-hat/.test(h) ? "sk-hat" : "sk-lv", /data-sk/.test(h) ? { sk: "" } : {}); c.html = [h]; c.remove = () => { el.children = el.children.filter((x) => x !== c); if (el._after) el._after = null; }; el.children.push(c); } };
    el.classList.toArray = () => Array.from(el.classList._s);
    el.style = { setProperty(k, v) { el._style[k] = v; }, removeProperty(k) { delete el._style[k]; }, set color(v) { el._style.color = v; }, get color() { return el._style.color; } };
    el.remove = () => {};
    return el;
  };
  return mk;
}
test("layer: paints name, avatar, plate and skin for a seat, takes it all off when the look goes", () => {
  const mk = fakeDom(), SKl = SK.layer;
  const row = mk("plate", { seat: "1" }), nm = mk("pname"), av = mk("pav");
  row.parts[".pname"] = [nm]; row.parts[".pav"] = [av];
  const looks = { 1: { lv: 12, eq: { plate: "lava", font: "bungee", nameColor: 2, nameFx: "glow", hat: "top", frame: "gold", dieTex: "ice", cardBack: 4 } } };
  const g = global; g.requestAnimationFrame = (f) => { f(); return 0; }; g.MutationObserver = class { observe() {} };
  g.getComputedStyle = () => ({ fontSize: "16px" });
  g.document = fakeDocument((sel) => (sel.includes(".plate[data-seat]") ? [row] : []));
  SKl.bind({ look: (s) => looks[s] || null, me: () => 0, mine: () => null, flat: () => false });
  SKl.map();
  assert.ok(row.classList.contains("sk-pbg") && row.classList.contains("pl-lava") && row.classList.contains("tx-lava"), "plate");
  assert.ok(nm.classList.contains("fn-bungee") && nm.classList.contains("nfx-glow") && nm._style.color === PR.COLORS[2].h, "name");
  assert.ok(av.classList.contains("sk-ring") && av.classList.contains("fr-gold") && av.children.some((c) => c.classList.contains("sk-hat")), "avatar");
  assert.match(row._style["--die-bg"], /tx-ice/);
  assert.match(row._style["--back-bg"], /#2d6fd6/);
  // the player leaves or has no card: everything is taken off again and the dice go back to the game's own look
  delete looks[1]; SKl.refresh();
  assert.ok(!row.classList.contains("sk-pbg") && !row.classList.contains("pl-lava"));
  assert.ok(!nm.classList.contains("fn-bungee") && nm._style.color === undefined);
  assert.ok(!av.classList.contains("fr-gold") && !av.children.some((c) => c.classList.contains("sk-hat")));
  assert.strictEqual(row._style["--die-bg"], "initial", "a computer player gets the game's own dice, whatever the body wears");
});

test("layer: the own seat shows the own look, hostile cards paint nothing odd", () => {
  const mk = fakeDom(), SKl = SK.layer;
  const row = mk("plate", { seat: "0" }), nm = mk("pname"), bad = mk("plate", { seat: "2" }), nm2 = mk("pname");
  row.parts[".pname"] = [nm]; bad.parts[".pname"] = [nm2];
  const mine = { lv: 3, eq: { font: "orbitron" } };
  global.document = fakeDocument((sel) => (sel.includes(".plate[data-seat]") ? [row, bad] : []));
  SKl.bind({ look: (s) => (s === 2 ? { lv: 1, eq: { font: "<script>", nameColor: 9999, plate: "__proto__", hat: "x" } } : null), me: () => 0, mine: () => mine, flat: () => false });
  SKl.refresh();
  assert.ok(nm.classList.contains("fn-orbitron"));
  assert.deepStrictEqual(nm2.classList.toArray(), ["pname"], "nothing known, nothing painted");
  assert.deepStrictEqual(Object.keys(bad._style).filter((k) => !k.startsWith("--")), []);
});

test("layer: a long press on a player's bar opens their card, a short tap does not, a moved finger cancels", async () => {
  const mk = fakeDom(), SKl = SK.layer, opened = [];
  const row = mk("plate", { seat: "1" });
  row.closest = (sel) => (sel.includes(".plate[data-seat]") ? row : null);
  const doc = global.document = fakeDocument((sel) => (sel.includes(".plate[data-seat]") ? [row] : []));
  global.requestAnimationFrame = (f) => { f(); return 0; }; global.MutationObserver = class { observe() {} };
  SKl.bind({ look: () => null, me: () => 0, mine: () => null, flat: () => false, member: (seat) => { opened.push(seat); return { name: "Mara", avatar: "\ue104", color: "", look: { lv: 4, eq: {} } }; } });
  SKl.map();
  const fire = (t, e) => (listeners[t] || []).forEach((f) => f(e));
  const down = () => fire("pointerdown", { target: row, button: 0, clientX: 5, clientY: 5 });
  down(); fire("pointerup", {});
  await new Promise((r) => setTimeout(r, 650));
  assert.deepStrictEqual(opened, [], "a tap is not a long press");
  down(); fire("pointermove", { clientX: 60, clientY: 5 });
  await new Promise((r) => setTimeout(r, 650));
  assert.deepStrictEqual(opened, [], "moving away cancels");
  down();
  await new Promise((r) => setTimeout(r, 650));
  assert.deepStrictEqual(opened, [1], "held: the card of seat 1");
  assert.strictEqual(doc.body.appended.length, 1, "the card is on the page");
  let stopped = false; fire("click", { preventDefault() {}, stopPropagation() { stopped = true; } });
  assert.ok(stopped, "the click that ends the press is swallowed");
  SK.profileCard.close();
});

test("profile card: names and texts are escaped, no card says so, every game has a name", () => {
  const h = SK.profileCard.html({ name: "<b onclick=1>Max</b>", avatar: "<i>", color: "red", look: { lv: 7, eq: {}, ti: "<u>x</u>", md: [{ i: "<", n: "<s>", t: "b" }], s: { g: 4, w: 2, t: [["nogame<", 1, 1]] } } });
  assert.ok(!h.includes("<b onclick") && !h.includes("<u>x") && !h.includes("<s>") && !h.includes("nogame<"));
  assert.match(SK.profileCard.html({ name: "Robo", avatar: "\ue112", color: "" }), /teilt kein Profil/);
  const games = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "games.json"), "utf8"));
  for (const g of games) assert.strictEqual(SK.GAME_NAMES[g.id], g.name, g.id);
});

test("reward note and level window: text is escaped, a window only opens when there is something new", () => {
  const made = [];
  global.document = Object.assign(fakeDocument(() => []), { documentElement: { dataset: {} }, createElement() { const e = { firstChild: { appendChild() {} }, setAttribute() {}, addEventListener() {}, querySelector() { return null; }, appendChild() {}, remove() { e.removed = true; }, innerHTML: "", className: "", style: {} }; made.push(e); return e; } });
  global.matchMedia = () => ({ matches: false });
  SK.rewardToast.show({ xp: 0, parts: [], level: { level: 1 }, levelUps: [] });
  assert.strictEqual(made.length, 0, "nothing earned, no note");
  SK.rewardToast.show({ xp: 55, parts: [{ why: "<b>Sieg</b>", xp: 25 }, { why: "Online-Partie", xp: 30 }], level: { level: 4 }, levelUps: [{}] });
  const note = made.find((e) => e.className === "rwt").innerHTML;
  assert.match(note, /\+55 XP/); assert.ok(!note.includes("<b>Sieg"), "escaped"); assert.match(note, /Level 4/);
  SK.rewardToast.hide();
  assert.strictEqual(SK.levelWindow.show({ levels: [], coins: 0, drops: [], plates: [], fonts: [], tables: [], picks: 0, from: 1, to: 1 }), false, "no levels, no window");
  const pend = PR.pending(Object.assign(PR.blank("12121212"), { xp: PR.xpFor(8), sl: 1 }));
  assert.strictEqual(SK.levelWindow.show(pend, { see: { label: "<i>Ansehen", href: "javascript:alert(1)" } }), true);
  const w = made.find((e) => e.className === "lvwin").innerHTML;
  assert.match(w, /WILLKOMMEN/); assert.match(w, /CoolCoinz/); assert.ok(!w.includes("<i>Ansehen"));
  assert.strictEqual(SK.levelWindow.show(pend), false, "only one window at a time");
  SK.levelWindow.close();
});
