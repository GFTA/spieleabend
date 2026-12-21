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
  assert.ok(!SK.avatar({ av: "🦊", hat: "nonsense", frame: "__proto__" }).includes("sk-hat"));
  assert.ok(!/fr-__proto__/.test(SK.avatar({ av: "🦊", frame: "__proto__" })));
  assert.match(SK.avatar({ av: "🦊", crown: true }), /sk-crown/);
  assert.ok(!SK.avatar({ av: "🦊", crown: true, hat: "top" }).includes("sk-crown"));
  assert.match(SK.avatar({ av: "x", size: 9999 }), /--sz:160px/);
});

test("every hat in the shop has a drawing, every frame and texture a style in skins.css", () => {
  const css = fs.readFileSync(path.join(shared, "skins.css"), "utf8");
  for (const h of PR.SHOP.hat) assert.ok(SK.hatSVG(h.id).startsWith("<svg"), "hat " + h.id);
  for (const f of PR.SHOP.frame) assert.ok(css.includes(".fr-" + f.id + "{"), "frame " + f.id);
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

test("profile.html: five tabs, loads the scripts in order, no inline handlers", () => {
  const h = fs.readFileSync(path.join(pub, "profile.html"), "utf8");
  assert.strictEqual((h.match(/role="tab"/g) || []).length, 5);
  assert.ok(["avatars.js", "progress.js", "profile.js", "skins.js", "achievements.js"].every((f, i, a) => !i || h.indexOf(`src="${f}"`) > h.indexOf(`src="${a[i - 1]}"`)));
  assert.ok(h.includes('href="skins.css"'));
  assert.ok(!/\son(click|load|error)=/i.test(h));
  for (const id of ["hero", "next", "wear", "dieEd", "cardEd", "shopGrid", "path", "achs", "lvwin", "toast"]) assert.ok(h.includes(`id="${id}"`), id);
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
  for (const g of ["uno", "skipbo", "skyjo", "poker", "explodingkittens", "rummikub"]) assert.match(html(g), /var\(--back-bg,/, g);
  assert.match(fs.readFileSync(path.join(shared, "kit.css"), "utf8"), /\.d6\{[^}]*var\(--die-bg,/, "the shared .d6 die (Mensch ärgere dich nicht, Machi Koro)");
  for (const g of fs.readdirSync(repo).filter((d) => fs.existsSync(path.join(repo, d, "public", "index.html")) && d !== "start")) {
    const h = html(g);
    assert.ok(h.includes('href="skins.css"') && h.includes('src="skins.js"'), g + " loads the skins");
  }
});
