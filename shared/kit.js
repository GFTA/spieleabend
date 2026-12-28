// Shared browser base of every Spieleabend game, loaded first (before room-ui.js, game.js
// and app.js): local storage, the table design and size (with the ?table= hand-off from the
// start page), name and avatar (?name=&av= hand-off, avatar picker), toast, confetti,
// reaction bubbles, sound/haptics/wake lock, the settings that follow the player into every game
// (profile prefs: table, sound, volume, less motion, high contrast, notifications), dialog focus
// handling and the link back to the start page. app.js uses it as window.Spieleabend.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  // drop hand-off parameters from the address bar without touching the others (?r=CODE)
  function dropParams(...names) {
    const q = new URLSearchParams(location.search);
    if (!names.some((n) => q.has(n))) return;
    for (const n of names) q.delete(n);
    history.replaceState(null, "", location.pathname + (q.toString() ? `?${q}` : ""));
  }

  // ---------- look: table design and size, applied before anything is drawn ----------
  const TABLES = [["night", "Nacht", "#1a1426"], ["schwarz", "Schwarz", "#050507"], ["felt", "Filz", "#15372a"], ["ocean", "Ozean", "#15243a"], ["light", "Hell", "#eceff5"], ["blossom", "Blüte", "#f7c6d9"], ["vulkan", "Vulkan", "#301c17"], ["mint", "Minze", "#dff3ea"], ["sunset", "Sonnenuntergang", "#3a1740", 7], ["aurora", "Nordlicht", "#0c2230", 17], ["desert", "Wüste", "#f3e3bf", 27], ["space", "Weltraum", "#0a0a1c", 37], ["arcade", "Arcade", "#120a33", 47], ["cherry", "Kirschnacht", "#2a1a33", 57]] // the 4th value: the level that unlocks it
    .concat(window.SAProgress && window.SAProgress.SHOP ? window.SAProgress.SHOP.table.map((t) => [t.id, t.n, t.c, 0, "buy"]) : []); // [id, name, colour, level that unlocks it, "buy" = from the shop]
  // may this player pick the design? The eight basic ones always, the others by level or once bought
  const usable = ([k, , , lv, buy]) => {
    if (!lv && !buy) return true;
    try { return window.SAProgress.owned(P.look()).tables.includes(k); } catch (e) { return false; }
  };
  const SIZES = [["0.85", "Klein"], ["1", "Normal"], ["1.15", "Groß"]];
  const follow = []; // what takes over a setting that was changed outside of this page (see "storage" below)
  // key: where the choice is stored; sizeLabel: "Größe", "Kartengröße", ... or null for a game that always fills its room (nothing in it reads --cs);
  // onChange: redraw after a change
  function look({ key, sizeLabel = "Größe", onChange }) {
    const saved = store.get(key) || {}, cur = Object.assign({ table: "night", size: "1" }, saved);
    const known = (t) => TABLES.some((x) => x[0] === t);
    // order: hand-off from the start page (?table=), the table chosen in any game or the start page
    // (profile), what this game stored before, the system's light/dark setting
    const qTable = new URLSearchParams(location.search).get("table"), pTable = P.prefs().table;
    if (qTable && known(qTable)) { cur.table = qTable; store.set(key, cur); P.setPrefs({ table: qTable }); }
    else if (pTable && known(pTable)) cur.table = pTable;
    else if (!saved.table && matchMedia("(prefers-color-scheme: light)").matches) cur.table = "light";
    dropParams("table");
    function apply() {
      const root = document.documentElement, t = TABLES.find((x) => x[0] === cur.table) || TABLES[0];
      if (t[0] === "night") delete root.dataset.table; else root.dataset.table = t[0];
      root.style.setProperty("--cs", (SIZES.find((x) => x[0] === cur.size) || SIZES[1])[0]);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim() || t[2]);
    }
    // the design buttons live in the settings menu (#lookSettings)
    function render() {
      const html = `<div class="label">Tisch</div><div class="seg tables">${TABLES.filter((x) => usable(x) || cur.table === x[0]).map(([k, n, c]) =>
        `<button type="button" data-table="${k}" aria-pressed="${cur.table === k}"><span class="swatch" style="background:${c}"></span>${n}</button>`).join("")}</div>` +
        (sizeLabel ? `<div class="label">${sizeLabel}</div><div class="seg three">${SIZES.map(([k, n]) =>
        `<button type="button" data-size="${k}" aria-pressed="${cur.size === k}">${n}</button>`).join("")}</div>` : "");
      const el = $("#lookSettings"); if (el && el.innerHTML !== html) el.innerHTML = html;
    }
    { const el = $("#lookSettings"); if (el) el.addEventListener("click", (e) => {
      const t = e.target.closest("[data-table]"), z = e.target.closest("[data-size]");
      if (!t && !z) return;
      if (t) cur.table = t.dataset.table;
      if (z) cur.size = z.dataset.size;
      store.set(key, cur); if (t) P.setPrefs({ table: cur.table }); apply(); render();
      if (onChange) onChange();
    }); }
    apply();
    const api = {
      render, apply, get: () => cur, sizes: sizeLabel ? SIZES : null,
      setSize(k) { if (!SIZES.some((x) => x[0] === String(k))) return; cur.size = String(k); store.set(key, cur); apply(); render(); if (onChange) onChange(); }
    };
    follow.push(() => { const t = P.prefs().table; if (!t || !known(t) || t === cur.table) return; cur.table = t; store.set(key, cur); apply(); render(); if (onChange) onChange(); });
    if (window.Spieleabend) window.Spieleabend.lookApi = api; // the start page's sidebar changes the size through this
    return api;
  }

  // ---------- name and avatar (the profile: shared/profile.js) ----------
  const P = window.SAProfile;

  // ---------- settings that follow the player (profile prefs) ----------
  const pref = (k, d) => { const v = P.prefs()[k]; return v === undefined ? d : v; };
  const calm = () => pref("motion", true) === false; // "less motion" chosen by hand, on top of the system setting
  const REDUCE = /prefers-reduced-motion:\s*reduce/;
  const nativeMatchMedia = window.matchMedia.bind(window);
  // every game asks matchMedia("(prefers-reduced-motion: reduce)") before it animates: say yes when the player chose less motion
  window.matchMedia = (q) => calm() && REDUCE.test(q)
    ? { matches: true, media: String(q), onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }
    : nativeMatchMedia(q);
  if (Element.prototype.animate) {
    const nativeAnimate = Element.prototype.animate;
    Element.prototype.animate = function (kf, opts) {
      if (calm()) opts = typeof opts === "number" ? 1 : Object.assign({}, opts, { duration: 1, delay: 0, endDelay: 0, iterations: 1 });
      return nativeAnimate.call(this, kf, opts);
    };
  }
  function applyPrefs() {
    const root = document.documentElement;
    if (calm()) root.dataset.motion = "off"; else delete root.dataset.motion;
    if (pref("contrast", nativeMatchMedia("(prefers-contrast: more)").matches)) root.dataset.contrast = "high"; else delete root.dataset.contrast;
    if (pref("cb", false)) root.dataset.cb = "on"; else delete root.dataset.cb;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { const bg = getComputedStyle(root).getPropertyValue("--bg").trim(); if (bg) meta.setAttribute("content", bg); }
  }
  applyPrefs();
  P.onChange(applyPrefs);

  // ---------- the player's own dice and cards (shared/skins.js, progress.js) ----------
  // The skin rides on the body as custom properties; a game's CSS reads them (see the contract in skins.css) and falls back to its own look.
  // Someone else's skin goes on that player's own tray or hand: Spieleabend.skin.apply(el, "die", theirEq).
  const SK = window.SASkins;
  const flat = () => document.documentElement.dataset.cb === "on" || document.documentElement.dataset.contrast === "high";
  const myEq = () => { const l = P.look && P.look(); return l ? Object.assign({}, l.eq, { won: P.worn ? P.worn() : [] }) : null; };
  const skin = {
    mine: myEq,
    attrs(kind, eq) { return SK ? (kind === "card" ? SK.cardAttrs(eq, { flat: flat() }) : SK.dieAttrs(eq, { flat: flat() })) : { cls: "", style: "" }; },
    // el gets the dice ("die") or card ("card") skin of the equipment eq; eq = null clears it
    apply(el, kind, eq) { if (!SK || !el) return; SK.apply(el, eq ? this.attrs(kind, eq) : null); },
    // ---- a player as others see them (m = { name, avatar, color, look }; look = the visiting card). Without one everything is as it was ----
    avatar(m, o) { return SK ? SK.member.avatar(m, o) : m ? `<span class="av avc${o && o.crown ? " crown" : ""}" style="--avc:${esc(m.color || "transparent")}" aria-hidden="true">${esc(m.avatar || "")}</span>` : ""; },
    name(m) { return SK ? SK.member.name(m) : esc((m && m.name) || ""); },
    // classes that turn a row into the player's plate ("" for the plain one, so rows stay as they were)
    plate(m) { return SK ? SK.member.plate(m) : ""; },
    level(m) { return SK ? SK.member.level(m) : ""; },
    // the same as an inline style string (for markup built as text); "" when the body's skin is the one that should show
    style(kind, who) {
      if (!SK) return "";
      if (who && who.me) return "";
      if (who && who.eq) return SK.resetStyle() + this.attrs(kind, who.eq).style;
      return SK.resetStyle();
    },
    // the skin of whoever owns this tray / hand: who = { me: true } (the body's skin flows in), { eq } (their equipment) or null (the game's own look)
    set(el, kind, who) {
      if (!SK || !el) return;
      if (who && who.me) SK.apply(el, null);
      else if (who && who.eq) SK.applyOwn(el, this.attrs(kind, who.eq));
      else SK.reset(el);
    }
  };
  function applySkin() {
    if (!SK) return;
    const eq = myEq(), b = document.body;
    if (!b) return;
    // the two kinds share one set of properties, so apply them together
    const d = SK.dieAttrs(eq, { flat: flat() }), c = SK.cardAttrs(eq, { flat: flat() });
    SK.apply(b, { cls: "", style: d.style + c.style });
  }
  if (document.body) applySkin(); else document.addEventListener("DOMContentLoaded", applySkin);
  P.onChange(applySkin);
  // the universal layer (skins.js): the own look and the accessibility switches come from here, the others' looks from the room UI
  // after a counted game: "+55 XP" a moment later (the round-end sheet is up by then), and on a level-up a button for the window with everything that is new
  if (SK && SK.rewardToast && P.onResult) {
    const showWindow = () => { const pend = P.pendingRewards && P.pendingRewards(); if (pend && pend.levels.length) SK.levelWindow.show(pend, { see: { label: "Im Profil ansehen", href: startUrl("profile.html#" + (pend.picks ? "level" : "anpassen")) } }); };
    P.onResult((info) => setTimeout(() => SK.rewardToast.show(info, { open: showWindow }), 1400));
  }
  // the settings were changed on the start page (its sidebar stands beside the running game) or in another tab: take them over at once
  addEventListener("storage", (e) => {
    if (e.key !== "spieleabend.profile") return;
    const cb = document.documentElement.dataset.cb;
    applyPrefs(); applySkin();
    for (const f of follow) try { f(); } catch (err) {}
    if (SK && SK.layer) SK.layer.refresh();
    if (cb !== document.documentElement.dataset.cb) dispatchEvent(new Event("sa:repaint")); // colours that the game sets itself (cbColor): room-ui.js draws the table again
  });
  if (SK && SK.layer) { SK.layer.bind({ mine: () => (P.card ? P.card() : null), flat }); P.onChange(() => SK.layer.refresh()); }

  // copy text: the clipboard API only exists on https/localhost, a LAN address needs the old way
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    const t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    t.remove();
    return ok;
  }

  // which game this page is (the id its server reports), for the activity log and the "back to your room" hint
  const gameId = !/^https?:$/.test(location.protocol) ? Promise.resolve(null)
    : fetch("info", { cache: "no-store" }).then((r) => r.json()).then((j) => Object.keys(j || {}).find((k) => j[k] === true && /^[a-z0-9]{2,20}$/.test(k)) || null).catch(() => null);

  // minutes spent on a game page (only while it is visible) go into the profile's activity log
  (function playtime() {
    let game = null, since = document.hidden ? 0 : Date.now(), acc = 0;
    gameId.then((g) => { game = g; });
    const flush = () => {
      if (since) { acc += Date.now() - since; since = document.hidden ? 0 : Date.now(); }
      if (!game || acc < 60000) return;
      const min = Math.floor(acc / 60000); acc -= min * 60000;
      try { P.addPlay(game, min); } catch (e) {}
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) { flush(); since = 0; } else since = Date.now(); });
    window.addEventListener("pagehide", flush);
    setInterval(flush, 60000);
  })();

  // screen reader announcements: a polite live region (toasts are one themselves)
  let liveEl = null;
  function say(text) {
    if (!text) return;
    if (!liveEl) {
      liveEl = document.createElement("div");
      liveEl.setAttribute("role", "status"); liveEl.setAttribute("aria-live", "polite");
      liveEl.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
      document.body.appendChild(liveEl);
    }
    liveEl.textContent = "";
    setTimeout(() => { liveEl.textContent = text; }, 40);
  }
  // The name and avatar to start with: a hand-off from the start page (?name=&av=), else the
  // profile, else what this game stored before (which the profile then adopts).
  function identity({ me, avatar, avatars }) {
    const q = new URLSearchParams(location.search), qn = (q.get("name") || "").trim().slice(0, 18), qa = q.get("av");
    const p = P.get(), A = window.SAAvatars;
    const name = qn || p.name || String(store.get(me) || "").trim().slice(0, 18);
    const kept = A.upgrade(store.get(avatar));
    let a = qa && avatars.includes(qa) ? qa : avatars.includes(p.av) ? p.av : avatars.includes(kept) ? kept : A.FREE[Math.floor(Math.random() * A.FREE.length)];
    if (name) store.set(me, name);
    dropParams("name", "av");
    store.set(avatar, a);
    if (name !== p.name || a !== p.av) P.set({ name, av: a });
    return a;
  }
  // A row of player plates that scrolls sideways: whenever another player gets the turn, bring them into view.
  // sels: selectors of the highlighted plate, the first one that exists wins
  function followTurn(box, sels) {
    box = typeof box === "string" ? $(box) : box;
    if (!box) return;
    sels = [].concat(sels);
    let last = null, left = 0, raf = 0;
    box.addEventListener("scroll", () => { left = box.scrollLeft; }, { passive: true });
    const find = () => { for (const s of sels) { const a = box.querySelector(s); if (a) return a; } return null; };
    const run = () => {
      raf = 0;
      const a = find();
      if (!a) { last = null; return; }
      if (!box.clientWidth) return;
      const key = [...a.parentNode.children].indexOf(a);
      if (key === last) { if (Math.abs(box.scrollLeft - left) > 1) box.scrollLeft = left; return; } // the row was redrawn: keep where it was
      last = key;
      const c = box.getBoundingClientRect(), r = a.getBoundingClientRect();
      if (r.left >= c.left + 4 && r.right <= c.right - 4) return;
      box.scrollTo({ left: box.scrollLeft + (r.left + r.width / 2) - (c.left + c.width / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(run); }).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    raf = requestAnimationFrame(run);
  }

  // ---------- feedback ----------
  let toastT = null;
  function toast(msg) {
    if (!msg) return;
    const t = $("#toast");
    if (!t.getAttribute("role")) { t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); }
    t.textContent = msg; t.classList.remove("off");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("off"), 2800);
  }
  function confetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = $("#confetti"), ctx = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cv.hidden = false;
    const cols = ["#e0393e", "#f2c230", "#2fa35b", "#2d6fd6", "#ffffff"];
    const ps = Array.from({ length: 140 }, () => ({
      x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.5, w: (6 + Math.random() * 6) * dpr, h: (10 + Math.random() * 8) * dpr,
      vx: (Math.random() - 0.5) * 3 * dpr, vy: (2 + Math.random() * 4) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: cols[(Math.random() * 5) | 0]
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05 * dpr; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (t - t0 < 3200) requestAnimationFrame(frame); else { ctx.clearRect(0, 0, cv.width, cv.height); cv.hidden = true; }
    })(t0);
  }
  // a reaction bubble as a fixed overlay above the player (below it near the top edge), kept on screen
  function showBubble(host, b) {
    const r = host.getBoundingClientRect(), down = r.top < 110;
    b.style.top = (down ? r.bottom + 6 : r.top - 6) + "px";
    if (down) b.classList.add("down");
    document.body.appendChild(b);
    const w = b.offsetWidth / 2 + 8;
    b.style.left = Math.min(innerWidth - w, Math.max(w, r.left + r.width / 2)) + "px";
  }

  // back to the Spieleabend start page: games.cool-kidz.net behind the tunnel, port 8090 of the
  // same box in the LAN (after all scripts ran, so the menu's link exists too)
  // the page lives under /g/<game>/ of the Spieleabend site: the start page is the site root
  const startUrl = (search = "") =>
    (/^\/g\//.test(location.pathname) ? "/"
      : /^https?:$/.test(location.protocol) && !/(^|\.)cool-kidz\.net$/.test(location.hostname)
      ? `${location.protocol}//${location.hostname}:8090/` : "https://games.cool-kidz.net/") + search;
  const underHub = () => /^\/g\//.test(location.pathname);
  document.addEventListener("DOMContentLoaded", () => {
    if (underHub() || (/^https?:$/.test(location.protocol) && !/(^|\.)cool-kidz\.net$/.test(location.hostname)))
      for (const a of document.querySelectorAll("[data-start-link]")) a.href = startUrl(a.dataset.startLink);
  });
  // The hub shows a running game in a frame on top of the party page. Links back to the Spieleabend site must not load the
  // site inside that frame: the start page ("back to the party") is just a message that makes the hub close the frame,
  // any other page of the site (profile) replaces the whole window.
  if (window.top !== window.self) {
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      let u; try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (u.origin !== location.origin || /^\/g\//.test(u.pathname)) return;
      e.preventDefault();
      if (u.pathname === "/" || u.pathname === "/index.html") { try { window.parent.postMessage({ sa: "home" }, location.origin); return; } catch (x) { /* fall through */ } }
      try { window.top.location.href = u.href; } catch (x) { location.href = u.href; }
    }, true);
  }

  // ---------- your turn: breathing screen edge, blinking tab title ----------
  const desktop = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
  function mine(on) { document.body.classList.toggle("myturn", !!on); }
  let titleT = 0;
  function attention() {
    if (titleT || (document.hasFocus() && document.visibilityState === "visible")) return;
    const base = document.title; let n = 0;
    const stop = () => { clearInterval(titleT); titleT = 0; document.title = base; removeEventListener("focus", stop); document.removeEventListener("visibilitychange", vis); };
    const vis = () => { if (document.visibilityState === "visible" && document.hasFocus()) stop(); };
    titleT = setInterval(() => { document.title = n++ % 2 ? base : "🔔 Du bist dran!"; }, 1000);
    document.title = "🔔 Du bist dran!";
    addEventListener("focus", stop); document.addEventListener("visibilitychange", vis);
  }
  // a desktop notification when it is my turn and the tab is in the background (only if the player allowed it in the settings)
  let note = null;
  function notify(title, body) {
    if (!pref("notify", false) || !("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    try {
      if (note) note.close();
      note = new Notification(title, { body, tag: "spieleabend-turn" });
      note.onclick = () => { window.focus(); note.close(); };
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && note) { try { note.close(); } catch (e) {} note = null; } });
  // a red dot on the tab icon while it is my turn
  let iconBase = null, iconType = "", iconDot = null, dotWanted = false;
  function badge(on) {
    dotWanted = !!on;
    const link = document.querySelector('link[rel~="icon"]');
    if (!link) return;
    if (iconBase === null) { iconBase = link.href; iconType = link.type; }
    const show = () => { link.type = "image/png"; link.href = iconDot; };
    if (!on) { if (link.href !== iconBase) { link.href = iconBase; link.type = iconType; } return; }
    if (iconDot) return show();
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement("canvas"); cv.width = cv.height = 64;
        const c = cv.getContext("2d");
        c.drawImage(img, 0, 0, 64, 64);
        c.beginPath(); c.arc(48, 16, 14, 0, 6.3); c.fillStyle = "#e0393e"; c.fill(); c.lineWidth = 4; c.strokeStyle = "#fff"; c.stroke();
        iconDot = cv.toDataURL("image/png");
        if (dotWanted) show();
      } catch (e) {}
    };
    img.src = iconBase;
  }
  // restart a one-shot CSS animation class on el: "trace" (soft ring for the last move of others), "wobble" (no, not like that)
  function flash(el, cls = "trace", ms = 2600) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }
  // a captured piece is thrown off the board: it flies away from the piece that took it, spinning, and is removed
  function toss(el, by, ms = 620) {
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) { el.remove(); return; }
    const v = el.getBoundingClientRect(), m = by ? by.getBoundingClientRect() : v;
    let dx = v.left - m.left, dy = v.top - m.top;
    const L = Math.hypot(dx, dy);
    if (L < 1) { dx = 1; dy = -1; } else { dx /= L; dy /= L; }
    const far = v.width * 2.6, spin = (dx >= 0 ? 1 : -1) * (200 + Math.random() * 160);
    el.style.zIndex = 8; el.style.pointerEvents = "none";
    const a = el.animate([
      { translate: "0 0", rotate: "0deg", scale: 1, opacity: 1 },
      { translate: `${dx * far * 0.5}px ${dy * far * 0.5 - v.width * 0.7}px`, rotate: `${spin * 0.5}deg`, scale: 1.3, opacity: 1, offset: 0.45 },
      { translate: `${dx * far}px ${dy * far + v.width * 0.5}px`, rotate: `${spin}deg`, scale: 0.55, opacity: 0 }
    ], { duration: ms, easing: "cubic-bezier(.3,.6,.4,1)", fill: "forwards" });
    a.onfinish = a.oncancel = () => el.remove();
    setTimeout(() => el.remove(), ms + 300);
  }

  // ---------- sound and haptics: synthesized effects (no files), the on/off switch, screen wake lock ----------
  // key: where on/off is stored; vol: default loudness of tone(); noiseFilter: "lowpass" | "bandpass";
  // effects: ({tone, noise}) => ({name: (...args) => ...}). Returns { sfx, buzz, isOn, loud, wake }; loud() = the slider as a factor, for games with sounds of their own.
  function sound({ key, vol: defVol = 0.18, noiseFilter = "lowpass", effects }) {
    let on = pref("sound", store.get(key) !== false), actx = null, noiseBuf = null, lock = null, volPos = pref("vol", 100) / 100;
    // the ear hears ratios: the square makes half way sound like half as loud (straight through it was three quarters, and the first steps jumped)
    const loud = () => volPos * volPos;
    function audio() {
      if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (actx.state === "suspended") actx.resume().catch(() => {});
      return actx;
    }
    // iOS only unlocks audio inside a touch
    document.addEventListener("pointerdown", () => { if (on) audio(); }, { once: true, capture: true });
    function tone(freq, start, dur, type = "sine", vol = defVol, to) {
      if (volPos < 0.01) return;
      const a = audio(); if (!a) return;
      vol *= loud();
      const t = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    function noise(start, dur, vol, freq) {
      if (volPos < 0.01) return;
      const a = audio(); if (!a) return;
      vol *= loud();
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = a.currentTime + start, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = noiseBuf; f.type = noiseFilter; f.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + 0.02);
    }
    const table = effects({ tone, noise });
    // "turn" = it is your move now. On a PC it is a clearer chime that also rings from a background tab, and the tab title blinks
    const sfx = (k, ...args) => {
      if (!on) return;
      if (k === "turn") {
        attention();
        if (document.visibilityState !== "visible" && !desktop()) return;
        try {
          if (!desktop()) return table.turn();
          const v = defVol * 1.25;
          tone(523, 0, 0.16, "sine", v); tone(659, 0.11, 0.16, "sine", v); tone(784, 0.22, 0.4, "triangle", v); tone(1568, 0.22, 0.3, "sine", v * 0.35);
        } catch (e) {}
        return;
      }
      if (document.visibilityState === "visible") try { table[k](...args); } catch (e) {}
    };
    // vibration follows the sound switch until the player chooses it on its own
    const buzz = (ms) => { const h = pref("haptic", null); if (h === null ? !on : !h) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
    // two short beeps: the turn timer is about to run out
    const warn = () => { if (!on) return; try { tone(880, 0, 0.09, "square", defVol * 0.8); tone(880, 0.17, 0.09, "square", defVol * 0.8); } catch (e) {} buzz(120); };
    // the checkbox and the volume slider are drawn by room-ui.js later in the same script run
    const sync = () => {
      const box = $("#soundOn"), vol = $("#soundVol");
      if (box) box.checked = on;
      if (vol) { vol.value = String(Math.round(volPos * 100)); vol.disabled = !on; }
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
    document.addEventListener("change", (e) => {
      if (!e.target) return;
      if (e.target.id === "soundOn") { on = e.target.checked; store.set(key, on); P.setPrefs({ sound: on }); sync(); if (on) { audio(); sfx("pop"); } }
      else if (e.target.id === "soundVol") sfx("pop");
    });
    document.addEventListener("input", (e) => {
      if (!e.target || e.target.id !== "soundVol") return;
      volPos = Math.min(100, Math.max(0, +e.target.value || 0)) / 100; P.setPrefs({ vol: Math.round(volPos * 100) });
    });
    async function wake() {
      try { if ("wakeLock" in navigator && !lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } } catch (e) {}
    }
    follow.push(() => { on = pref("sound", on); volPos = pref("vol", 100) / 100; sync(); });
    const api = { sfx, buzz, warn, isOn: () => on, loud, wake };
    window.Spieleabend.sounds = api; // room-ui.js rings it for a nudge
    return api;
  }

  // ---------- dialogs: every .overlay is a modal dialog for screen readers and the keyboard ----------
  // focus moves into it when it opens, Tab stays inside, and focus goes back to where it came from when it closes.
  // The chat overlay is a side bar on wide screens and stays out of that.
  function dialogs() {
    const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const shown = (o) => !o.hidden && o.isConnected;
    const modal = (o) => o.id !== "chat" && !o.dataset.nomodal;
    const watch = (o) => {
      if (o.dataset.dlg) return;
      o.dataset.dlg = "1";
      const box = o.querySelector(".sheet") || o;
      if (!box.getAttribute("role") && !o.getAttribute("role")) {
        box.setAttribute("role", "dialog");
        if (modal(o)) box.setAttribute("aria-modal", "true");
        const h = box.querySelector("h2");
        if (h) { if (!h.id) h.id = (o.id || "dlg" + Math.random().toString(36).slice(2, 7)) + "Title"; box.setAttribute("aria-labelledby", h.id); }
      }
      let back = null, was = shown(o);
      const run = () => {
        const now = shown(o);
        if (now === was) return;
        was = now;
        if (now && modal(o)) {
          back = document.activeElement;
          if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
          box.style.outline = "none";
          try { box.focus({ preventScroll: true }); } catch (e) {}
        } else if (!now && back) {
          const a = document.activeElement;
          if ((!a || a === document.body || o.contains(a)) && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {}
          back = null;
        }
      };
      new MutationObserver(run).observe(o, { attributes: true, attributeFilter: ["hidden"] });
      if (was && modal(o)) { was = false; run(); }
    };
    const scan = () => { for (const o of document.querySelectorAll(".overlay")) watch(o); };
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const open = [...document.querySelectorAll(".overlay")].filter((o) => shown(o) && modal(o)).pop();
      if (!open) return;
      const box = open.querySelector(".sheet") || open;
      const items = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.getClientRects().length);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1], a = document.activeElement;
      if (!box.contains(a) || a === box) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", dialogs); else dialogs();

  // holding Space/Enter must not spam actions (dice, draw, call ...): auto-repeat is dropped and presses are spaced out a little
  {
    let lastKey = 0;
    document.addEventListener("keydown", (e) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (typing) return;
      const now = Date.now();
      if (e.repeat || now - lastKey < 350) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      lastKey = now;
    }, true);
  }

  // a strip at the top while the device has no network (the games reconnect on their own afterwards)
  function netBar() {
    let bar = null;
    const sync = () => {
      if (navigator.onLine === false) {
        if (bar) return;
        bar = document.createElement("div"); bar.id = "offlineBar"; bar.setAttribute("role", "status");
        bar.textContent = "Kein Internet. Sobald das Netz zurück ist, geht es weiter.";
        document.body.appendChild(bar);
      } else if (bar) { bar.remove(); bar = null; }
    };
    addEventListener("online", sync); addEventListener("offline", sync); sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", netBar); else netBar();

  // Hand sort switch: "123" on one side, a rainbow circle on the other; the lit side is the current order.
  // mode: "value" (by number) or "color". Games keep the click handling and the stored choice themselves.
  const SORT_INNER = '<span class="st st-n">123</span><span class="st st-c"><i></i></span>';
  const sortLabel = (mode) => (mode === "value" ? "Sortiert nach Zahl, tippen für Farbe" : "Sortiert nach Farbe, tippen für Zahl");
  const sortToggleHTML = (mode, attrs = "") => `<button type="button" class="sorttoggle" data-mode="${mode}" aria-label="${sortLabel(mode)}" title="${sortLabel(mode)} (S)"${attrs ? " " + attrs : ""}>${SORT_INNER}</button>`;
  function sortToggle(el, mode) {
    el.classList.add("sorttoggle");
    el.dataset.mode = mode;
    el.setAttribute("aria-label", sortLabel(mode));
    el.title = sortLabel(mode) + " (S)";
    if (!el.firstElementChild) el.innerHTML = SORT_INNER;
  }
  // a dialog that opens gets the entrance (CSS .enter) and its whole-number scores count up from 0
  function openedOverlay(el) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.add("enter");
    setTimeout(() => el.classList.remove("enter"), 1000);
    [...el.querySelectorAll(".scores b, .ranking .w")].forEach((n, i) => {
      const txt = n.textContent.trim(), to = /^-?\d{1,6}$/.test(txt) ? +txt : NaN;
      if (!(Math.abs(to) >= 2) || !n.isConnected) return;
      const t0 = performance.now() + 150 + Math.min(i, 6) * 60, ms = 650;
      n.textContent = "0";
      const step = (t) => {
        if (n.textContent !== "0" && !/^-?\d+$/.test(n.textContent)) return;
        const f = Math.min(1, Math.max(0, (t - t0) / ms));
        n.textContent = String(Math.round(to * (1 - Math.pow(1 - f, 3))));
        if (f < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  function watchOverlays() {
    new MutationObserver((list) => {
      for (const m of list) { const t = m.target; if (t.classList && t.classList.contains("overlay") && !t.hidden && m.oldValue !== null) openedOverlay(t); }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchOverlays); else watchOverlays();
  // colour-blind mode: a game colour (a player's, a property group's) becomes the nearest colour of the safe palette (same palette as kit.css);
  // games call this where they paint with a colour they own; without the mode the colour stays as it is
  const CB = { red: "#b3201f", orange: "#ef8a17", yellow: "#ffe24a", green: "#9bd13f", cyan: "#4fd1d9", blue: "#17419a", purple: "#7d3fa8", pink: "#f4a6c8" };
  function cbColor(hex) {
    if (document.documentElement.dataset.cb !== "on" || !/^#[0-9a-f]{6}$/i.test(String(hex))) return hex;
    const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 0.12 || mx < 0.2) return hex; // white, grey and black keep their look
    const h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
    return h < 18 || h >= 345 ? CB.red : h < 42 ? CB.orange : h < 70 ? CB.yellow : h < 170 ? CB.green : h < 200 ? CB.cyan : h < 258 ? CB.blue : h < 322 ? CB.purple : CB.pink;
  }
  // players with a colour: the original stays in color0 so switching the mode off brings it back
  function cbPlayers(list) { for (const p of list || []) { if (p.color0 === undefined) p.color0 = p.color; p.color = cbColor(p.color0); } return list; }
  // a game reports something special (the list with descriptions is in start/public/achievements.js): said once, paid on the profile page
  const FEATS = { kniffel: "Kniffel!", k300: "Über 300", fuenfling: "Fünfling", blitzmatt: "Blitzmatt", damefix: "Kurzer Prozess", vier6: "Sparsam", skyjo0: "Eiskalt", wortriese: "Wortriese", treffer: "Volltreffer", sudoku5: "Unter fünf Minuten", volltisch: "Herr am Tisch", strahne5: "Heiße Strähne", plein: "Plein getroffen", dreifach: "Bank gesprengt" };
  const LOOKS = {
    kniffel: { games: ["kniffel"], n: "Goldwürfel" },
    k300: { games: ["kniffel"], n: "Eisdiamant" },
    fuenfling: { games: ["wuerfelpoker"], n: "Schwarzgold" },
    blitzmatt: { games: ["schach"], n: "Marmorbrett" },
    damefix: { games: ["dame"], n: "Ebenholz und Gold" },
    vier6: { games: ["viergewinnt"], n: "Lavagitter" },
    skyjo0: { games: ["skyjo"], n: "Gletscher" },
    wortriese: { games: ["scrabble"], n: "Mahagoni" },
    treffer: { games: ["schiffe"], n: "Nachtmeer" },
    sudoku5: { games: ["sudoku"], n: "Tinte und Papier" },
    volltisch: { games: ["uno", "poker", "maedn"], n: "Königstisch" },
    strahne5: { games: ["roulette"], n: "Royal Blau" },
    plein: { games: ["roulette"], n: "Schwarzes Gold" },
    dreifach: { games: ["roulette"], n: "Neon Vegas" },
  };
  // every feat brings a design for its game; it is worn once the player picks it in the settings, never by itself
  let lookGame = "";
  const gameLooks = () => {
    const won = (P.get().feats) || {};
    const list = Object.keys(won).filter((f) => LOOKS[f] && LOOKS[f].games.includes(lookGame));
    const pick = store.get("sa.gamelook." + lookGame);
    return { list: list.map((f) => [f, LOOKS[f].n]), cur: list.includes(pick) ? pick : "" };
  };
  function wearLook() {
    const cur = gameLooks().cur;
    if (cur) document.documentElement.dataset.look = cur; else delete document.documentElement.dataset.look;
    if (SK) { SK.setGame(lookGame); applySkin(); if (SK.layer) SK.layer.refresh(); }
  }
  const setLook = (f) => { store.set("sa.gamelook." + lookGame, f); wearLook(); };
  gameId.then((id) => { lookGame = id || ""; wearLook(); });
  function feat(cond, id) {
    if (cond && FEATS[id] && P.feat && P.feat(id)) setTimeout(function tell() { if (document.querySelector(".rwt")) setTimeout(tell, 400); else toast(`Meisterstück: ${FEATS[id]}. Neues Design in den Einstellungen.`); }, 2600); // (one note at a time: the XP come first)
  }
  window.Spieleabend = { gameLooks, setLook, feat, cbColor, cbPlayers, $, esc, store, sortToggle, sortToggleHTML, startUrl, TABLES, look, identity, followTurn, mine, flash, toss, profile: P, skin, skins: SK && SK.layer, toast, confetti, showBubble, sound, dropParams, pref, calm, say, copy, gameId, notify, badge, sounds: null };
})();
