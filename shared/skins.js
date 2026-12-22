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
    const h = hex ? halo(hex) : "";
    return `<span class="sk-pname fn-${f}${fx}${h ? " nh" : ""}"${hex ? ` style="color:${hex};--nc:${hex}${h ? ";--nh:" + h : ""}"` : ""}>${esc(o.name || "")}</span>`;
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
  // a texture or body colour without a pip / mark colour gets black or white, whichever reads better (the same rule as dieAttrs)
  const baseOf = (o) => { const t = o.tex && PR.find(PR.TEXTURES, o.tex); return t ? t.b : /^#[0-9a-f]{6}$/i.test(o.body || "") ? o.body : ""; };
  function die(n, o) {
    o = Object.assign({}, o); if (!o.pip && baseOf(o)) o.pip = readable(baseOf(o));
    const v = vars(o, o.size ? `--s:${+o.size | 0}px;` : ""), k = has(PIPS, n) ? n : 1;
    return `<span class="sk-die${v.cls}" style="${v.style}" role="img" aria-label="Würfel ${k}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[k].includes(i) ? "" : "off"}"></i>`).join("")}</span>`;
  }
  function cardBack(o) { o = Object.assign({}, o); if (!o.mark && baseOf(o)) o.mark = readable(baseOf(o)); const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card back${v.cls}" style="${v.style}" role="img" aria-label="Kartenrücken"></span>`; }
  function cardFace(rank, suit, o) { o = o || {}; const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card face${suit === "♥" || suit === "♦" ? " red" : ""}${v.cls}" style="${v.style}" role="img" aria-label="Karte ${esc(rank)}"><span class="in"><span class="rk">${esc(rank)}</span><span class="st">${esc(suit)}</span></span></span>`; }

  // ---- what the games use: custom properties on a container (a player's dice tray, the body for "mine") ----
  // The contract (also in skins.css): --die-bg, --die-pip, --die-one, --die-ring for dice; --back-bg, --back-mark, --face-frame for cards.
  // A game's own CSS reads them with its old look as the fallback: background: var(--die-bg, var(--ivory)). Nothing set = the game as it was.
  const lum = (h) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const readable = (bg) => (ratio(bg, "#14141a") >= ratio(bg, "#fafafa") ? "#14141a" : "#fafafa"); // black or white, whichever contrasts more
  // a name colour can sit on any table: very light ones get a dark edge, very dark ones a light edge
  const halo = (hex) => (ratio(hex, "#fafafa") < 3 ? "rgba(0,0,0,.75)" : ratio(hex, "#14141a") < 3 ? "rgba(255,255,255,.75)" : "");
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

  // ===================================================================================================================
  // The universal layer. A game does not build skins into its markup: it (or the shared room UI) says once where its player
  // bars, names, avatars and dice/card areas are, and this layer paints whatever is there for the seat's owner and keeps doing
  // so when the game redraws. Rules: { root, seat?, name?, avatar?, plate?, skin?, level? } (selectors; root = one element per
  // player, e.g. ".plate[data-seat]"). The seat comes from data-seat (or data-i) or rule.seat(el). A seat's card is looked up
  // through bind({ look(seat), me(), mine(), flat() }); the own seat shows the own look, a computer player the game as it is.
  //   name:   font, colour and effect on the name element          avatar: frame ring and hat on the avatar element
  //   plate:  the plate as background of the root                  skin:   the owner's dice and card properties on the root
  //   level:  a small "Lv n" chip after the name
  // Nothing is replaced: the game's markup stays, classes and one child (the hat) are added and taken off again.
  // ===================================================================================================================
  const layer = (() => {
    const RULES = []; let S = { look: () => null, me: () => null, mine: () => null, flat: () => false, member: () => null }, queued = 0, obs = null, done = new WeakMap(), mineCard, mineOk = false;
    const DEFAULT = [
      { root: ".plate[data-seat], .plate[data-i]", name: ".pname", avatar: ".pav", plate: true, skin: true },
      { root: ".pcard[data-seat]", name: ".nm", avatar: ".av", plate: true, skin: true },
      { root: "th[data-seat]", name: ".nm", avatar: ".av", skin: true },
      { root: ".opp[data-seat]", name: ".oname > span", avatar: ".av-i", skin: true },
      { root: ".obox[data-seat]", name: ".pname", avatar: ".pav", plate: true, skin: true },
      { root: ".foe[data-seat]", name: ".oname" },
      { root: "li[data-seat]", avatar: ".av-i, .av" }, // the result lists at the end of a round: the avatars wear their hat and frame
      { root: "[data-seat]", name: ".sname", skin: true } // every seat element carries its owner's dice and card properties for whatever sits inside
    ];
    const cardOf = (seat) => {
      const me = S.me();
      if (seat === "me" || (me != null && seat === me)) { if (!mineOk) { mineCard = S.mine(); mineOk = true; } return mineCard; }
      return S.look(seat) || null;
    };
    const seatOf = (el, r) => { const v = r.seat ? r.seat(el) : el.dataset.seat != null ? el.dataset.seat : el.dataset.i; if (v == null || v === "") return null; if (v === "me") return "me"; return Number.isInteger(+v) ? +v : null; };
    const dropClasses = (el, test) => { for (const c of Array.from(el.classList)) if (test(c)) el.classList.remove(c); };
    const px = (el) => { const w = Math.max(el.offsetWidth, el.offsetHeight); return w > 0 ? w : Math.round((parseFloat(getComputedStyle(el).fontSize) || 16) * 1.7); };

    function paintName(n, eq) {
      dropClasses(n, (c) => c === "sk-nm" || c === "nh" || c.startsWith("fn-") || c.startsWith("nfx-")); n.style.removeProperty("color"); n.style.removeProperty("--nc"); n.style.removeProperty("--nh");
      if (!eq) return;
      const hex = colorHex(eq.nameColor), f = hasItem(PR.FONTS, eq.font) ? eq.font : "", fx = eq.nameFx && PR.NAME_EFFECTS.includes(eq.nameFx) ? eq.nameFx : "";
      if (!f && !hex && !fx) return;
      n.classList.add("sk-nm"); if (f) n.classList.add("fn-" + f); if (fx) n.classList.add("nfx-" + fx);
      if (hex) { n.style.color = hex; n.style.setProperty("--nc", hex); const h = halo(hex); if (h) { n.classList.add("nh"); n.style.setProperty("--nh", h); } }
    }
    function paintAvatar(a, eq) {
      dropClasses(a, (c) => c === "sk-ring" || c === "sk-sq" || c.startsWith("fr-")); Array.from(a.children).forEach((x) => { if (x.classList && x.classList.contains("sk-hat")) x.remove(); }); a.style.removeProperty("--sz");
      if (!eq) return;
      const hat = hasItem(PR.SHOP.hat, eq.hat) ? eq.hat : "", fr = hasItem(PR.SHOP.frame, eq.frame) ? eq.frame : "";
      if (!hat && !fr) return;
      // an avatar written as a block over the whole column would take the column's width as its size: make it a square first
      const stretched = a.offsetWidth > a.offsetHeight * 1.6 && a.offsetHeight > 0;
      if (stretched) a.classList.add("sk-sq");
      a.classList.add("sk-ring"); a.style.setProperty("--sz", (stretched ? Math.round((parseFloat(getComputedStyle(a).fontSize) || 16) * 1.5) : px(a)) + "px");
      if (fr) a.classList.add("fr-" + fr);
      if (hat) a.insertAdjacentHTML("beforeend", hatSVG(hat));
    }
    function paintPlate(r, eq) {
      dropClasses(r, (c) => c === "sk-pbg" || c === "shine" || c.startsWith("pl-") || c.startsWith("tx-"));
      if (!eq || !hasItem(PR.PLATES, eq.plate) || eq.plate === "plain") return;
      r.classList.add("sk-pbg"); for (const c of plateClass(eq.plate).split(" ")) r.classList.add(c);
    }
    function paintLevel(r, rule, card) {
      r.querySelectorAll(".sk-lv[data-sk]").forEach((x) => x.remove());
      const n = card ? +card.lv | 0 : 0, anchor = rule.name && r.querySelector(rule.name);
      if (n > 0 && anchor && rule.level !== false) anchor.insertAdjacentHTML("afterend", `<span class="sk-lv" data-sk>Lv ${Math.min(n, 999)}</span>`);
    }
    function paintOne(el, rule) {
      const seat = seatOf(el, rule); if (seat == null) return;
      const card = cardOf(seat), flat = !!S.flat(), sig = JSON.stringify([seat, card, flat, el.isConnected]);
      let m = done.get(el); if (!m) done.set(el, (m = new Map()));
      if (m.get(rule) === sig) return;
      m.set(rule, sig);
      const eq = card && card.eq && typeof card.eq === "object" ? card.eq : null;
      if (rule.plate) paintPlate(el, eq);
      if (rule.skin) { if (eq) apply(el, { cls: "", style: dieAttrs(eq, { flat }).style + cardAttrs(eq, { flat }).style }); else reset(el); }
      if (rule.name) el.querySelectorAll(rule.name).forEach((n) => paintName(n, eq));
      if (rule.avatar) el.querySelectorAll(rule.avatar).forEach((a) => paintAvatar(a, eq));
      if (rule.level) paintLevel(el, rule, card);
    }
    // a long press (or a right click) on a player's bar opens their profile card; a plain tap stays the game's own
    let press = null, suppress = 0, wired = false;
    function rootAt(t) { for (const r of RULES) { const el = t.closest && t.closest(r.root); if (el) return { el, r }; } return null; }
    function wire() {
      if (wired || typeof document === "undefined") return; wired = true;
      const cancel = () => { if (press) { clearTimeout(press.t); press = null; } };
      document.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || profileCard.isOpen()) return;
        const hit = rootAt(e.target); if (!hit) return;
        const seat = seatOf(hit.el, hit.r); if (seat == null) return;
        const x = e.clientX, y = e.clientY;
        cancel();
        press = { x, y, t: setTimeout(() => { press = null; const m = S.member(seat); if (m) { suppress = Date.now() + 700; profileCard.open(m); } }, 520) };
      }, true);
      document.addEventListener("pointermove", (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel(); }, true);
      for (const t of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(t, cancel, true);
      document.addEventListener("click", (e) => { if (Date.now() < suppress) { e.preventDefault(); e.stopPropagation(); suppress = 0; } }, true); // the press that opened a card is not a tap
      document.addEventListener("contextmenu", (e) => { const hit = rootAt(e.target); if (!hit) return; const seat = seatOf(hit.el, hit.r), m = seat == null ? null : S.member(seat); if (m) { e.preventDefault(); profileCard.open(m); } });
    }
    function run() { mineOk = false; for (const r of RULES) document.querySelectorAll(r.root).forEach((el) => { try { paintOne(el, r); } catch (e) { if (typeof console !== "undefined" && layer.debug) console.error(e); } }); }
    function schedule() { if (queued || typeof requestAnimationFrame !== "function") return; queued = requestAnimationFrame(() => { queued = 0; run(); }); }
    return {
      // where the data comes from (the shared room UI and kit.js set this up)
      bind(o) { S = Object.assign(S, o); },
      // add rules; the first call also starts watching the page. Without arguments the defaults that fit most games are used.
      map(rules) {
        if (typeof document === "undefined") return;
        for (const r of Array.isArray(rules) ? rules : DEFAULT) {
          if (!r || !r.root) continue;
          const i = RULES.findIndex((x) => x.root === r.root); // a game's own rule for the same root replaces the default one
          if (i >= 0) { if (rules) RULES[i] = r; } else RULES.push(r);
        }
        wire();
        if (!obs && document.body && typeof MutationObserver === "function") { obs = new MutationObserver(schedule); obs.observe(document.body, { childList: true, subtree: true }); }
        schedule();
      },
      // something changed that the markup does not show (a new card arrived, the profile changed): paint everything again
      refresh() { done = new WeakMap(); schedule(); },
      rules: () => RULES.slice(), defaults: () => DEFAULT.slice()
    };
  })();


  // ===================================================================================================================
  // The profile card of another player: open(member) with member = { name, avatar, color, look } (look = the visiting card).
  // Shows plate, avatar with hat and frame, name in their font, level, title, medals, their dice and cards, and the numbers they chose to share.
  // ===================================================================================================================
  const GAME_NAMES = { roulette: "Roulette", uno: "Uno", schiffe: "Schiffe versenken", viergewinnt: "Vier gewinnt", wuerfelpoker: "Würfelpoker", kniffel: "Kniffel", poker: "Poker", maedn: "Mensch ärgere dich nicht", hangman: "Galgenmännchen", phase10: "Phase 10", sudoku: "Sudoku", machikoro: "Machi Koro", carcassonne: "Carcassonne", dame: "Dame", schach: "Schach", monopoly: "Monopoly", skipbo: "Skip-Bo", rummikub: "Rummikub", explodingkittens: "Exploding Kittens", activity: "Activity", catan: "Catan", scrabble: "Scrabble", skyjo: "Skyjo", scribble: "Scribble" };
  const profileCard = (() => {
    let box = null, prevFocus = null, onKey = null;
    function close() {
      if (!box) return;
      box.remove(); box = null;
      if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; }
      try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
    }
    function html(m) {
      const L = m.look && typeof m.look === "object" ? m.look : null, eq = L && L.eq && typeof L.eq === "object" ? L.eq : {};
      const col = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "";
      const dv = { body: colorHex(eq.dieBody), pip: colorHex(eq.diePip), tex: eq.dieTex }, cv = { body: colorHex(eq.cardBack), mark: colorHex(eq.cardMark), tex: eq.cardTex };
      const hasGear = L && (eq.dieBody != null || eq.diePip != null || eq.dieTex || eq.cardBack != null || eq.cardMark != null || eq.cardTex);
      let h = `<div class="sk-plate pcban ${plateClass(eq.plate)}" aria-hidden="true"></div><button type="button" class="pcx" aria-label="Schließen">✕</button><div class="pcbody">`;
      h += `<div class="pcav">${avatar({ av: m.avatar, col, size: 84, hat: eq.hat, frame: eq.frame })}${L ? `<span class="pclv">Lv ${Math.min(+L.lv | 0, 999)}</span>` : ""}</div>`;
      h += `<div class="pcname" id="pcTitle">${name({ name: m.name, font: eq.font, color: eq.nameColor, fx: eq.nameFx })}</div>`;
      if (L && L.ti) h += `<span class="pcti">${esc(L.ti)}</span>`;
      if (L && Array.isArray(L.md) && L.md.length) h += `<div class="pcmed">${L.md.map((x) => `<div class="pcm t-${"bsgp".includes(x.t) ? x.t : "b"}" title="${esc(x.n)}"><i>${esc(x.i)}</i><span>${esc(x.n)}</span></div>`).join("")}</div>`;
      if (hasGear) h += `<div class="pclbl">Ausrüstung</div><div class="pcgear">${[2, 5, 6].map((n) => die(n, Object.assign({ size: 40 }, dv))).join("")}${cardBack(Object.assign({ size: 48 }, cv))}${cardFace("K", "♥", Object.assign({ size: 48 }, cv))}</div>`;
      if (L && L.s && L.s.g > 0) {
        const pct = (w, g) => (g ? Math.round((w / g) * 100) : 0);
        h += `<div class="pclbl">Statistik</div><div class="pcstats"><div><b>${L.s.g}</b><span>Partien</span></div><div><b>${L.s.w}</b><span>Siege</span></div><div><b>${pct(L.s.w, L.s.g)} %</b><span>Siegquote</span></div></div>`;
        if (Array.isArray(L.s.t) && L.s.t.length) h += `<div class="pctop">${L.s.t.map(([id, g, w]) => `<div><span>${esc(has(GAME_NAMES, id) ? GAME_NAMES[id] : id)}</span><i><u style="width:${pct(w, g)}%"></u></i><em>${pct(w, g)} %</em></div>`).join("")}</div>`;
      }
      if (!L) h += `<p class="pchint">${esc(m.name)} teilt kein Profil. Das kann ein Computer-Spieler sein oder jemand, der es versteckt hat.</p>`;
      else if (!L.s && !L.ti && !(L.md && L.md.length)) h += `<p class="pchint">Mehr zeigt ${esc(m.name)} nicht.</p>`;
      return h + `</div>`;
    }
    function open(m) {
      if (!m || typeof m.name !== "string" || typeof document === "undefined") return;
      close();
      prevFocus = document.activeElement;
      box = document.createElement("div"); box.className = "pcw"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "pcTitle");
      box.innerHTML = `<div class="pcbox">${html(m)}</div>`;
      box.addEventListener("click", (e) => { if (e.target === box || (e.target.closest && e.target.closest(".pcx"))) close(); });
      onKey = (e) => { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", onKey);
      document.body.appendChild(box);
      const x = box.querySelector(".pcx"); if (x && x.focus) x.focus();
    }
    return { open, close, html, isOpen: () => !!box };
  })();


  // ===================================================================================================================
  // What a finished game earns: a small "+55 XP" note after the game and, on a level-up, the level-up window with everything that is new.
  // ===================================================================================================================
  const RAR_COLOR = { c: "#9aa4b8", r: "#4aa3ff", e: "#b36bff", l: "#ffae42", m: "#ff5470" };
  const levelWindow = (() => {
    let el = null, onKey = null;
    function lines(pend) {
      const it = [`<li>🪙 <span><b>+${pend.coins | 0}</b> CoolCoinz</span></li>`];
      if (pend.colors.length) it.push(`<li>🎨 <span>${pend.colors.length === 1 ? "Neue Farbe: " : pend.colors.length + " neue Farben: "}${pend.colors.slice(-6).map((c) => `<i class="lvdot" style="background:${esc(c.h)}"></i>`).join(" ")} ${pend.colors.length === 1 ? esc(pend.colors[0].n) : ""}</span></li>`);
      for (const d of pend.drops) { const t = PR.find(PR.TEXTURES, d.id); if (t) it.push(`<li>🎲 <span>Neue Textur: <b style="color:${RAR_COLOR[t.r]}">${esc(t.n)}</b> <small>(${PR.RARITY[t.r]})</small></span></li>`); }
      if (pend.picks) it.push(`<li>⭐ <span>${pend.picks === 1 ? "Eine Textur zum Aussuchen" : pend.picks + " Texturen zum Aussuchen"}</span></li>`);
      if (pend.plates.length) it.push(`<li>🏷️ <span>Schild: ${pend.plates.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if (pend.fonts.length) it.push(`<li>🔤 <span>Schrift: ${pend.fonts.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if ((pend.avatars || []).length) it.push(`<li>${pend.avatars.map((x) => x.c).join(" ")} <span>Neuer Avatar: ${pend.avatars.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if (pend.tables.length) it.push(`<li>🎨 <span>Tisch-Design: ${pend.tables.map((x) => esc(x.n)).join(", ")}</span></li>`);
      return it.join("");
    }
    function confetti(box) {
      if (document.documentElement.dataset.motion === "off" || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      const cols = ["#f2c230", "#e0393e", "#2d9fd6", "#2fa35b", "#b04fd0", "#f28a30"];
      for (let i = 0; i < 28; i++) { const s = document.createElement("i"); s.className = "lvconf"; s.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * 0.7).toFixed(2)}s`; box.appendChild(s); }
    }
    function close(o) {
      if (!el) return;
      el.remove(); el = null;
      if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; }
      if (typeof window !== "undefined" && window.SAProfile && window.SAProfile.ackLevel) window.SAProfile.ackLevel();
      if (o && o.onClose) o.onClose();
    }
    // pend = SAProfile.pendingRewards(); o = { see: { label, href? | fn }, onClose }
    function show(pend, o) {
      o = o || {};
      if (el || !pend || !pend.levels || !pend.levels.length || typeof document === "undefined") return false;
      const welcome = pend.from <= 1 && pend.levels.length > 3;
      el = document.createElement("div"); el.className = "lvwin"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "lvTitle");
      const see = o.see ? (o.see.href ? `<a class="lvb" href="${esc(o.see.href)}" data-lvsee>${esc(o.see.label || "Ansehen")}</a>` : `<button type="button" class="lvb" data-lvsee>${esc(o.see.label || "Ansehen")}</button>`) : "";
      el.innerHTML = `<div class="lvbox"><div class="lvup" id="lvTitle">${welcome ? "WILLKOMMEN" : "LEVEL UP!"}</div><div class="lvbig">${pend.to | 0}</div>` +
        `<p class="lvhint">${welcome ? "Aus deinen bisherigen Partien hast du schon Level " + (pend.to | 0) + ". Das ist alles, was dir bisher zusteht:" : pend.levels.length > 1 ? "Du bist ein paar Level aufgestiegen:" : "Neues Level erreicht!"}</p><ul>${lines(pend)}</ul>` +
        `<div class="lvbtns">${see}<button type="button" class="lvb lvok" data-lvok>Weiter</button></div></div>`;
      el.addEventListener("click", (e) => {
        const t = e.target;
        if (t.closest && t.closest("[data-lvsee]")) { const f = o.see && o.see.fn; if (o.see && o.see.href) { return; } close(); if (f) f(); return; }
        if ((t.closest && t.closest("[data-lvok]")) || t === el) close(o);
      });
      onKey = (e) => { if (e.key === "Escape") close(o); };
      document.addEventListener("keydown", onKey);
      document.body.appendChild(el); confetti(el.firstChild);
      const ok = el.querySelector("[data-lvok]"); if (ok && ok.focus) ok.focus();
      return true;
    }
    return { show, close, isOpen: () => !!el };
  })();
  const rewardToast = (() => {
    let el = null, timer = 0;
    function hide() { clearTimeout(timer); if (el) { el.remove(); el = null; } }
    // info = what SAProfile.onResult hands over; o.open() shows the level-up window
    function show(info, o) {
      if (!info || !(info.xp > 0) || typeof document === "undefined") return;
      hide(); o = o || {};
      const up = info.levelUps && info.levelUps.length;
      el = document.createElement("div"); el.className = "rwt"; el.setAttribute("role", "status");
      el.innerHTML = `<b>+${info.xp | 0} XP</b><span>${info.parts.map((p) => esc(p.why) + " " + (p.xp | 0)).join(" · ")}</span>` + (up ? `<button type="button" data-rwt>⭐ Level ${info.level.level | 0}: Belohnungen ansehen</button>` : "");
      el.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-rwt]")) { hide(); if (o.open) o.open(); } });
      document.body.appendChild(el);
      timer = setTimeout(hide, up ? 14000 : 6000);
    }
    return { show, hide };
  })();

  return { levelWindow, rewardToast, profileCard, GAME_NAMES, layer, resetStyle, member, dieAttrs, cardAttrs, apply, reset, readable, ratio, HATS, hatSVG, die, cardBack, cardFace, plateClass, avatar, texture, sample, name, plate, colorHex, esc };
});
