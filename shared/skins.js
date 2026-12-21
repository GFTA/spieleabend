// Markup for what players wear: avatar with hat and frame, name plate, name styling, texture samples. Needs progress.js (the catalogue)
// and skins.css. Everything returns an HTML string; names are escaped here. The hats are drawn as small SVGs (no image files).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./progress.js"));
  else root.SASkins = factory(root.SAProgress);
})(typeof self !== "undefined" ? self : this, function (PR) {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // 48 x 30 boxes, the lower edge sits on the head
  const HATS = {
    crown: '<path d="M4 27 6 7l10 9 8-13 8 13 10-9 2 20z" fill="#f2c230" stroke="#9a6f00" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="21" r="2.4" fill="#e0393e"/><circle cx="12" cy="22" r="1.7" fill="#2d6fd6"/><circle cx="36" cy="22" r="1.7" fill="#2fa35b"/>',
    top: '<ellipse cx="24" cy="26" rx="21" ry="3.6" fill="#1d1d24"/><rect x="12" y="3" width="24" height="23" rx="2.5" fill="#2b2b35"/><rect x="12" y="17" width="24" height="5" fill="#c0392b"/>',
    cap: '<path d="M7 26C7 12 15 7 26 7c10 0 15 7 15 19z" fill="#2d6fd6"/><path d="M28 21h18c0 4-5 6-18 6z" fill="#1f4fa0"/><circle cx="26" cy="7" r="2" fill="#f4effb"/>',
    grad: '<path d="M24 3 46 12 24 21 2 12z" fill="#23232b"/><path d="M13 17v6c3 3 19 3 22 0v-6l-11 4.5z" fill="#34343f"/><path d="M40 13v11" stroke="#f2c230" stroke-width="2"/><circle cx="40" cy="25" r="2" fill="#f2c230"/>',
    sunhat: '<ellipse cx="24" cy="25" rx="23" ry="4.5" fill="#e8c26a"/><path d="M11 25C11 10 17 6 24 6s13 4 13 19z" fill="#f3d484"/><path d="M11 21h26v4H11z" fill="#e0393e"/>',
    santa: '<path d="M6 27C6 11 16 5 33 8l9 4-2 15z" fill="#d12a2a"/><rect x="5" y="22" width="38" height="6" rx="3" fill="#fff"/><circle cx="43" cy="11" r="4" fill="#fff"/>',
    cowboy: '<path d="M2 20c5 6 12 6 22 1 10 5 17 5 22-1-3 8-10 9-22 7C12 29 5 28 2 20z" fill="#8b5a2b"/><path d="M12 22C12 9 16 4 24 6c8-2 12 3 12 16-8 3-16 3-24 0z" fill="#a8703a"/><path d="M12 19h24v3H12z" fill="#5a3a18"/>',
    helmet: '<path d="M8 28V15C8 7 15 3 24 3s16 4 16 12v13z" fill="#aab2c0" stroke="#6b7384" stroke-width="1.5"/><path d="M22 3h4v25h-4z" fill="#8892a3"/><path d="M12 17h24v3H12z" fill="#4c5364"/><path d="M24 3c-3-3-1-2 0-3 3 1 4 2 0 3z" fill="#e0393e"/>',
    horns: '<path d="M7 28C1 18 3 8 12 3c-1 8 1 14 8 22z" fill="#c0392b"/><path d="M41 28c6-10 4-20-5-25 1 8-1 14-8 22z" fill="#c0392b"/>',
    halo: '<ellipse cx="24" cy="15" rx="16" ry="5.5" fill="none" stroke="#f6d866" stroke-width="4"/><ellipse cx="24" cy="15" rx="16" ry="5.5" fill="none" stroke="#fff6c0" stroke-width="1.2"/>',
    wizard: '<path d="M2 28c14-1 30-1 44 0-6-3-9-8-10-12L26 1c-1 8-4 18-10 22C11 25 6 27 2 28z" fill="#5e2a8c"/><path d="M3 27c14-1 30-1 42 0v2c-14-1-28-1-42 0z" fill="#46206b"/><path d="m23 14 1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z" fill="#f6d866"/>'
  };
  const hatSVG = (id) => (has(HATS, id) ? `<svg class="sk-hat${id === "halo" ? " sk-halo" : ""}" viewBox="0 0 48 30" aria-hidden="true">${HATS[id]}</svg>` : "");
  const colorHex = (i) => (Number.isInteger(i) && i >= 0 && i < PR.COLORS.length ? PR.COLORS[i].h : "");
  const hasItem = (list, id) => !!id && list.some((x) => x.id === id);

  // the avatar: emoji on a colour, optional frame, hat, and the crown of a host
  // o: { av, col, size (px), hat, frame, crown }
  function avatar(o) {
    o = o || {};
    const cls = ["sk-av", hasItem(PR.SHOP.frame, o.frame) ? "fr-" + o.frame : ""].filter(Boolean).join(" ");
    const style = `--sz:${Math.max(16, Math.min(160, +o.size || 40))}px;${o.col ? `--avc:${esc(o.col)};` : ""}`;
    return `<span class="${cls}" style="${style}"><span class="sk-face">${esc(o.av || "")}</span>${hasItem(PR.SHOP.hat, o.hat) ? hatSVG(o.hat) : o.crown ? '<i class="sk-crown">👑</i>' : ""}</span>`;
  }
  // class and inline style that put a texture on an element: texture("ice") -> { cls: "tx tx-ice" }
  const texture = (id) => (PR.find(PR.TEXTURES, id) ? { cls: "tx tx-" + id } : { cls: "" });
  const sample = (id) => (PR.find(PR.TEXTURES, id) ? `<span class="tx-sample tx-${id}"></span>` : "");

  // the name with its font, colour and effect (a span)
  // o: { name, font, color (index into COLORS), fx }
  function name(o) {
    const f = hasItem(PR.FONTS, o.font) ? o.font : "bowlby", hex = colorHex(o.color);
    const fx = PR.NAME_EFFECTS.includes(o.fx) && o.fx ? " nfx-" + o.fx : "";
    return `<span class="sk-pname fn-${f}${fx}"${hex ? ` style="color:${hex};--nc:${hex}"` : ""}>${esc(o.name || "")}</span>`;
  }
  // the classes of a plate (also for a banner): "pl-ice tx-ice shine"
  function plateClass(id) {
    const pl = hasItem(PR.PLATES, id) ? id : "plain", txId = pl === "prism" ? "rainbow" : pl;
    return "pl-" + pl + (PR.find(PR.TEXTURES, txId) ? " tx-" + txId : "") + (["lava", "galaxy", "neon", "gold", "prism"].includes(pl) ? " shine" : "");
  }
  // the whole plate: avatar, name, level. o: avatar fields + { name, plate, font, color, fx, level, small }
  function plate(o) {
    const sz = o.small ? 26 : 40;
    return `<div class="sk-plate ${plateClass(o.plate)}${o.small ? " sm" : ""}">${avatar({ av: o.av, col: o.col, size: sz, hat: o.hat, frame: o.frame })}${name(o)}${(+o.level | 0) > 0 ? `<span class="sk-lv">Lv ${+o.level | 0}</span>` : ""}</div>`;
  }
  // dice and cards. o: { body (hex), pip / mark (hex), tex (texture id) }. Without values the standard look.
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const vars = (o, extra) => { const t = o.tex && PR.find(PR.TEXTURES, o.tex) ? o.tex : ""; return { cls: t ? " tx tx-" + t : "", style: (o.body ? `--body:${esc(o.body)};` : "") + (o.pip ? `--pip:${esc(o.pip)};` : "") + (o.mark ? `--mark:${esc(o.mark)};` : "") + (extra || "") }; };
  function die(n, o) {
    o = o || {}; const v = vars(o, o.size ? `--s:${+o.size | 0}px;` : ""), k = has(PIPS, n) ? n : 1;
    return `<span class="sk-die${v.cls}" style="${v.style}" role="img" aria-label="Würfel ${k}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[k].includes(i) ? "" : "off"}"></i>`).join("")}</span>`;
  }
  function cardBack(o) { o = o || {}; const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card back${v.cls}" style="${v.style}" role="img" aria-label="Kartenrücken"></span>`; }
  function cardFace(rank, suit, o) { o = o || {}; const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card face${suit === "♥" || suit === "♦" ? " red" : ""}${v.cls}" style="${v.style}" role="img" aria-label="Karte ${esc(rank)}"><span class="in"><span class="rk">${esc(rank)}</span><span class="st">${esc(suit)}</span></span></span>`; }

  // ---- what the games use: custom properties on a container (a player's dice tray, the body for "mine") ----
  // The contract (also in skins.css): --die-bg, --die-pip, --die-one, --die-ring for dice; --back-bg, --back-mark, --face-frame for cards.
  // A game's own CSS reads them with its old look as the fallback: background: var(--die-bg, var(--ivory)). Nothing set = the game as it was.
  const lum = (h) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const readable = (bg) => (ratio(bg, "#14141a") >= ratio(bg, "#fafafa") ? "#14141a" : "#fafafa"); // black or white, whichever contrasts more
  const GAME_DIE = "#f3ecd9"; // about the body of the games' own dice: a pip colour is checked against it when only the pip was chosen
  // eq: the equipped part of a player's look (progress.js eq); o.flat = no textures (colour-blind mode, high contrast)
  function dieAttrs(eq, o) {
    eq = eq || {}; o = o || {};
    const body = colorHex(eq.dieBody), pip0 = colorHex(eq.diePip), t = !o.flat && eq.dieTex && PR.find(PR.TEXTURES, eq.dieTex);
    if (!body && !pip0 && !t) return { cls: "", style: "" };
    const base = t ? t.b : body || GAME_DIE;
    const pip = pip0 && ratio(base, pip0) >= 2.2 ? pip0 : pip0 || t || body ? readable(base) : "";
    const st = [];
    if (t) st.push("--die-bg:var(--tx-" + t.id + ")"); else if (body) st.push("--die-bg:" + body);
    if (pip) st.push("--die-pip:" + pip, "--die-one:" + pip);
    if (t) st.push("--die-ring:rgba(0,0,0,.4)");
    if (t && t.g) st.push("--die-glow:" + t.g);
    return { cls: "", style: st.join(";") + ";" };
  }
  function cardAttrs(eq, o) {
    eq = eq || {}; o = o || {};
    const back = colorHex(eq.cardBack), mark = colorHex(eq.cardMark), t = !o.flat && eq.cardTex && PR.find(PR.TEXTURES, eq.cardTex);
    if (!back && !mark && !t) return { cls: "", style: "" };
    const base = t ? t.b : back || "#2d6fd6", st = [];
    if (t && t.g) st.push("--back-glow:" + t.g);
    if (t) st.push("--back-bg:var(--tx-" + t.id + ")", "--face-frame:var(--tx-" + t.id + ")"); else if (back) st.push("--back-bg:" + back, "--face-frame:" + back);
    const m = mark || (t || back ? readable(base) : "");
    if (m) st.push("--back-mark:" + m);
    return { cls: "", style: st.join(";") + ";" };
  }
  // put attributes on an element and take the old ones away (so a change of skin leaves nothing behind)
  const KEYS = ["--die-bg", "--die-pip", "--die-one", "--die-ring", "--die-glow", "--back-bg", "--back-mark", "--back-glow", "--face-frame"];
  function apply(el, a) {
    if (!el) return;
    for (const c of Array.from(el.classList)) if (c.startsWith("tx-")) el.classList.remove(c);
    for (const k of KEYS) el.style.removeProperty(k);
    if (!a) return;
    if (a.cls) el.classList.add(a.cls);
    for (const part of String(a.style || "").split(";")) { const i = part.indexOf(":"); if (i > 0) el.style.setProperty(part.slice(0, i).trim(), part.slice(i + 1).trim()); }
  }
  // the defaults of the game on an element, whatever its parents carry (another player without a skin of their own)
  // the same as a style string: every property back to "nothing set"
  const resetStyle = () => KEYS.map((k) => k + ":initial").join(";") + ";";
  function reset(el) { if (!el) return; apply(el, null); for (const k of KEYS) el.style.setProperty(k, "initial"); }
  // ---- a player as others see them (m = { name, avatar, color, look }; look = the visiting card, see progress.js cleanCard) ----
  // Without a card everything is as it was: the plain round avatar, the plain name. Only catalogue ids and a level number are ever used.
  const eqOf = (m) => (m && m.look && typeof m.look === "object" && m.look.eq && typeof m.look.eq === "object" ? m.look.eq : null);
  const member = {
    avatar(m, o) {
      o = o || {}; const e = eqOf(m);
      if (!m) return "";
      if (!e || (!hasItem(PR.SHOP.hat, e.hat) && !hasItem(PR.SHOP.frame, e.frame))) return `<span class="av avc${o.crown ? " crown" : ""}" style="--avc:${esc(/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "transparent")}" aria-hidden="true">${esc(m.avatar || "")}</span>`;
      return avatar({ av: m.avatar, col: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "", size: o.size || 34, hat: e.hat, frame: e.frame, crown: o.crown });
    },
    name(m) { const e = eqOf(m); return e && (e.font || e.nameColor != null || e.nameFx) ? name({ name: m.name, font: e.font, color: e.nameColor, fx: e.nameFx }) : esc((m && m.name) || ""); },
    plate(m) { const e = eqOf(m); return e && hasItem(PR.PLATES, e.plate) && e.plate !== "plain" ? "sk-plate " + plateClass(e.plate) : ""; },
    level(m) { const n = m && m.look ? +m.look.lv | 0 : 0; return n > 0 ? `<span class="sk-lv">Lv ${Math.min(n, 999)}</span>` : ""; }
  };
  return { resetStyle, member, dieAttrs, cardAttrs, apply, reset, readable, ratio, HATS, hatSVG, die, cardBack, cardFace, plateClass, avatar, texture, sample, name, plate, colorHex, esc };
});
