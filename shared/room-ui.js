// Shared browser part of every Spieleabend game: the waiting room and the in-game menu.
// Loaded right before the game's app.js. On load it builds the markup of both from one
// template (the game only fills a few <template data-slot> placeholders in index.html),
// then app.js calls RoomUI({...}) with its state accessors and gets the functions that
// render and run them:
//
//   <section id="lobby" class="screen" hidden aria-label="Warteraum">
//     <template data-slot="settings"> goal / computer strength / ... as pairs of .label and .seg (see StartView) </template>
//     <template data-slot="main"> optional: the one setting that is always in view </template>
//   </section>
//   <div class="overlay" id="menu" hidden [data-title="Siege"] [data-scores="ranking"] [data-rules-title="…"]>
//     <template data-slot="rules"> the game rules (shown in the menu and in the waiting room) </template>
//     <template data-slot="history"> optional, above the move log </template>
//     <template data-slot="settings"> optional toggles above "Töne und Vibration" </template>
//   </div>
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SVG = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"${extra || ""} aria-hidden="true">${d}</svg>`;
  const ICONS = {
    leave: SVG('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>', ' stroke-linejoin="round"'),
    close: SVG('<path d="M12 3v8"/><path d="M6.4 7a8 8 0 1 0 11.2 0"/>'),
    home: SVG('<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>', ' stroke-linejoin="round"'),
    bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6" /></svg>'
  };

  ICONS.sliders = SVG('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>');
  ICONS.chat = SVG('<path d="M4 5h16v11H9l-5 4z"/>', ' stroke-linejoin="round"');
  ICONS.share = SVG('<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 15V3"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/>', ' stroke-linejoin="round"');
  ICONS.bell = SVG('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>', ' stroke-linejoin="round"');
  ICONS.vol = SVG('<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>', ' stroke-linejoin="round"');
  const CHAT_FORM = `<form class="chatform" data-chat><input class="field" type="text" maxlength="200" placeholder="Nachricht …" autocomplete="off" enterkeyhint="send" aria-label="Chat-Nachricht"><button class="btn" type="submit">Senden</button></form>`;

  // ---------- markup ----------
  const slot = (root, name) => { const t = root.querySelector(`template[data-slot="${name}"]`); return t ? t.innerHTML : ""; };
  const lobby = $("#lobby"), menu = $("#menu"), homeEl = $("#home");
  const rulesHTML = slot(menu, "rules");

  // ---------- the view the start screen (home-ui.js) and the waiting room share ----------
  // picture, title, who plays, one big button, and one line that sums the settings up and opens them in a sheet.
  // Settings stay plain .seg button rows the game fills; two attributes on the row change how it looks and reads:
  //   data-as="slider" | "stepper"   a slider (times) or "- value +" (small numbers) that presses the row's buttons
  //   data-sum="{} Runden"           its words in the summary line ({} = the chosen button); "-" keeps it out
  window.StartView = (function () {
    const GEAR = SVG('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>');
    const scene = slot(homeEl, "scene");
    const titleHTML = homeEl ? homeEl.querySelector("h1").innerHTML : "";
    const title = `<h1 style="--w:${Math.max(...(homeEl ? homeEl.querySelector("h1").textContent : "").split(/\s+/).map((x) => x.length))}">${titleHTML}</h1>`;
    const slots = (root) => ({ main: slot(root, "main"), settings: slot(root, "settings") });
    const step = (id, label, plus) => `<button class="stround" id="${id}" type="button" aria-label="${label}" title="${label}">${SVG(plus ? '<path d="M5 12h14M12 5v14"/>' : '<path d="M5 12h14"/>')}</button>`;
    const sheet = (id, title, body, reset, done = "Fertig") => `<div class="overlay stsheet" id="${id}" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="${id}Title"><div class="sthead"><h2 id="${id}Title">${title}</h2>${reset ? `<button class="stlink" id="${id}Reset" type="button" hidden>Zurücksetzen</button>` : ""}</div>${body}<button class="btn btn-block" type="button" data-stclose>${done}</button></div></div>`;
    let from = null;
    const open = (id) => { from = document.activeElement; const o = $("#" + id); o.hidden = false; const b = o.querySelector("[data-stclose]"); if (b) b.focus({ preventScroll: true }); };
    const close = (o) => { o.hidden = true; if (from && from.isConnected) from.focus({ preventScroll: true }); from = null; };
    document.addEventListener("click", (e) => { const o = e.target.closest(".stsheet"); if (o && (e.target === o || e.target.closest("[data-stclose]"))) close(o); });
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const o = document.querySelector(".stsheet:not([hidden])"); if (o) { e.stopPropagation(); close(o); } }, true);

    // a person or computer as a seat: avatar (with their skins) in the ready ring, name below. Computers go by the last word of their name.
    const face = (m, extra) => {
      const SK = window.Spieleabend.skin, word = m.bot && !m.standIn ? String(m.name).split(" ").pop() : "";
      return `<span class="ring">${SK.avatar(m, { size: 64, crown: m.crown })}</span><span class="nm" title="${esc(m.name)}">${word ? esc(word) : SK.name(m)}</span>${extra || ""}`;
    };
    const crowd = (ul, n) => { ul.classList.toggle("many", n > 5); ul.classList.toggle("crowd", n > 10); };

    const chosen = (seg) => seg.querySelector('button[aria-pressed="true"]');
    const words = (b) => { if (!b) return ""; const t = [...b.childNodes].filter((n) => !(n.nodeType === 1 && n.tagName === "SMALL")).map((n) => n.textContent).join("").trim(); return t; };
    const set = (el, k, v) => { if (el[k] !== v) el[k] = v; }; // writing the same value again still wakes the observer below, for ever
    // draw the slider or stepper next to a row of buttons; the row itself stays the truth (hidden, still pressed by the control)
    function control(seg) {
      const btns = [...seg.querySelectorAll("button")]; if (!btns.length) return;
      const at = Math.max(0, btns.indexOf(chosen(seg))), off = btns[at].disabled;
      const long = (b) => { const sm = b.querySelector("small"); return seg.dataset.unit ? `${words(b)} ${seg.dataset.unit}` : sm ? sm.textContent : words(b); };
      const label = seg.getAttribute("aria-label") || "";
      let c = seg.nextElementSibling;
      if (!c || !c.classList.contains("stctl")) {
        c = document.createElement("div"); c.className = "stctl " + seg.dataset.as;
        c.innerHTML = seg.dataset.as === "slider"
          ? `<span class="stval"></span><input class="range" type="range" min="0" step="1" aria-label="${esc(label)}">`
          : `<button type="button" class="ststep" data-d="-1" aria-label="${esc(label)}: weniger">−</button><span class="stval" aria-live="polite"></span><button type="button" class="ststep" data-d="1" aria-label="${esc(label)}: mehr">+</button>`;
        seg.after(c); seg.hidden = true;
        const press = (i) => { const b = seg.querySelectorAll("button")[i]; if (b && !b.disabled && b !== chosen(seg)) b.click(); };
        const cur = () => [...seg.querySelectorAll("button")].indexOf(chosen(seg));
        const r = c.querySelector("input");
        if (r) {
          r.addEventListener("input", () => { r.dataset.drag = "1"; const b = seg.querySelectorAll("button")[+r.value]; if (b) { c.querySelector(".stval").textContent = r.ariaValueText = long(b); } });
          r.addEventListener("change", () => { delete r.dataset.drag; press(+r.value); });
        } else c.addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (b) press(cur() + +b.dataset.d); });
      }
      const r = c.querySelector("input"), v = c.querySelector(".stval");
      if (r) { if (r.dataset.drag) return; r.max = btns.length - 1; if (+r.value !== at) r.value = at; set(r, "disabled", off); r.ariaValueText = long(btns[at]); }
      else { const [l, m] = c.querySelectorAll("[data-d]"); set(l, "disabled", off || at === 0); set(m, "disabled", off || at === btns.length - 1); }
      if (v.textContent !== long(btns[at])) v.textContent = long(btns[at]);
    }
    // keeps the controls and the summary line in step with whatever the game draws into its rows
    function settings({ roots, out, button, sheet: box, skipLevel }) {
      let due = false;
      const segs = () => [...box.querySelectorAll(".seg")];
      const shown = (el) => { for (let p = el.parentElement; p && p !== box; p = p.parentElement) if (p.hidden) return false; return true; };
      function paint() {
        for (const r of roots) for (const s of r.querySelectorAll(".seg[data-as]")) control(s);
        const parts = [];
        for (const s of segs()) {
          const tpl = s.dataset.sum || "{}", w = words(chosen(s)), level = tpl === "level" || /^(level|lv)/.test(s.id);
          if (tpl === "-" || !w || !shown(s) || (level && skipLevel && skipLevel())) continue;
          parts.push(level ? `Computer ${w.toLowerCase()}` : tpl.replace("{}", w));
        }
        const on = [...box.querySelectorAll('.rules-list input[type="checkbox"], .setgrid input[type="checkbox"]')].filter((i) => i.checked).length;
        if (parts.length > 3) parts.length = 3; // the line names the most important ones, the sheet has them all
        if (on) parts.push(on === 1 ? "1 Hausregel" : `${on} Hausregeln`);
        const text = parts.join(" · ") || "Regeln";
        if (out.textContent !== text) out.textContent = text;
        set(button, "hidden", !box.querySelector(".stset").textContent.trim());
      }
      const soon = () => { if (due) return; due = true; queueMicrotask(() => { due = false; paint(); }); };
      const mo = new MutationObserver(soon);
      for (const r of roots) for (const el of r.querySelectorAll(".stset,.stmain")) mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-pressed", "hidden", "disabled"] });
      box.addEventListener("change", soon);
      return { paint };
    }
    return { GEAR, scene, title, slots, step, sheet, open, close, face, crowd, settings };
  })();
  const SV = window.StartView, lobbySlots = SV.slots(lobby);

  lobby.classList.add("startview");
  lobby.innerHTML = `
    <div class="stbar">
      <button class="stbtn" id="leaveLobby" type="button">‹ Verlassen</button>
      <button class="stbtn" id="closeLobby" type="button" hidden>‹ Schließen</button>
      <span class="stend"><button class="stbtn sq" id="lobbyChatBtn" type="button" aria-label="Chat" title="Chat">${ICONS.chat}<span class="badge" id="lobbyChatBadge" hidden></span></button><button class="stbtn sq" id="lobbyHelp" type="button" aria-label="Spielregeln" title="Spielregeln">?</button></span>
    </div>
    <div class="stscene">${SV.scene}</div>
    <div class="stbody">
      ${SV.title}
      <div class="stseats">${SV.step("lessBot", "Ein Computer-Gegner weniger", false)}<ul class="seats members" id="members" aria-label="Mitspieler"></ul>${SV.step("addBot", "Ein Computer-Gegner mehr", true)}</div>
      <p class="stnote" id="lobbyHint" role="status"></p>
      ${lobbySlots.main ? `<div class="stmain">${lobbySlots.main}</div>` : ""}
      <div class="stgo">
        <button class="btn btn-primary stbig" id="startOnline" type="button">Spielen</button>
        <button class="btn btn-primary stbig" id="sitBtn" type="button" hidden>Mitspielen</button>
        <button class="btn btn-primary stbig" id="readyBtn" type="button" hidden>Bereit</button>
        <button class="btn stbig" id="watchBtn" type="button" hidden>Zuschauen</button>
        <button class="btn stbig" id="inviteBtn" type="button">Einladen</button>
      </div>
      <button class="stsum" id="lobbyRulesBtn" type="button">${SV.GEAR}<span id="lobbySum"></span></button>
    </div>`;
  document.body.insertAdjacentHTML("beforeend",
    SV.sheet("lobbyRules", "Regeln", `<div class="stset">${lobbySlots.settings}
      <div class="houserules" id="rulesLobbyBox"><div class="label">Hausregeln</div><span id="rulesLobbySum" hidden></span><p class="hint" id="rulesLobbyHint" hidden></p><div class="rules-list" id="rulesLobby"></div></div></div>`, true) +
    SV.sheet("lobbyHelpSheet", "Spielregeln", `<div class="gamerules" id="rulesHelpLobby">${rulesHTML}</div>`) +
    `<div class="overlay stsheet" id="memberSheet" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="memberName"><div class="sthead"><h2 id="memberName"></h2><span class="ststate" id="memberState"></span></div><div class="stacts" id="memberActs"></div><button class="btn btn-block" type="button" data-stclose>Zurück</button></div></div>`);
  menu.innerHTML = `
  <div class="sheet">
    <h2>${menu.dataset.title || "Punktestand"}</h2>
    <div class="roominfo" id="roomInfo" hidden></div>
    <ol class="${menu.dataset.scores || "scores"}" id="menuScores"></ol>
    <div class="hint" id="menuRules"></div>
    <div class="rules"><details><summary>${menu.dataset.rulesTitle || "Spielregeln"}</summary>${rulesHTML}</details></div>
    <button class="btn btn-ghost btn-block tourbtn" id="menuTour" type="button">📖 Interaktives Tutorial</button>
    <div class="rules"><details><summary>Spielverlauf</summary>${slot(menu, "history")}<ol class="history" id="menuLog"></ol></details></div>
    ${slot(menu, "settings") ? `<div class="rules"><details><summary>Spiel-Einstellungen</summary>${slot(menu, "settings")}</details></div>` : ""}
    <div id="menuActions"></div>
    <div class="rules" id="hostBox" hidden><details><summary>Als Host</summary><div class="hostacts" id="hostActions"></div></details></div>
    <div class="menubar">
      <button class="btn btn-primary" id="menuClose" type="button">Weiterspielen</button>
      <button class="btn iconact" id="menuLeave" type="button" hidden aria-label="Raum verlassen" title="Raum verlassen">${ICONS.leave}<small>Verlassen</small></button>
      <a class="btn iconact" href="https://games.cool-kidz.net/" data-start-link aria-label="Zur Spieleabend-Startseite" title="Zur Spieleabend-Startseite">${ICONS.home}<small>Start</small></a>
    </div>
  </div>`;
  // chat during a game: a button in the top bar next to the menu, and a sheet with the whole log
  $("#menuBtn").insertAdjacentHTML("beforebegin", `<button class="iconbtn" id="nudgeBtn" type="button" aria-label="Anstupsen: Du bist dran" title="Anstupsen: Du bist dran" hidden>${ICONS.bell}</button>`);
  $("#menuBtn").insertAdjacentHTML("beforebegin", `<button class="iconbtn" id="chatBtn" type="button" aria-label="Chat" title="Chat" hidden>${ICONS.chat}<span class="badge" id="chatBadge" hidden></span></button>`);
  // settings (design, sound, accessibility): a button in the game's top bar, a floating one on the start and waiting screens
  $("#menuBtn").insertAdjacentHTML("beforebegin", `<button class="iconbtn" id="setBtn" type="button" aria-label="Einstellungen" title="Einstellungen">${ICONS.sliders}</button>`);
  document.body.insertAdjacentHTML("beforeend", `<button class="iconbtn setfab" id="setFab" type="button" aria-label="Einstellungen" title="Einstellungen">${ICONS.sliders}</button>
  <div class="overlay" id="settings" hidden><div class="sheet"><h2>Einstellungen</h2>
    <div id="lookWon" hidden><div class="label">Freigespieltes Design</div><div id="lookWonList" role="group" aria-label="Freigespieltes Design"></div></div>
    <div class="look" id="lookSettings"></div>
    <div class="setrow"><label class="toggle" for="soundOn"><input type="checkbox" id="soundOn" checked><span>Töne</span></label>
      <div class="volrow">${ICONS.vol}<input class="range" type="range" id="soundVol" min="0" max="100" step="5" value="100" aria-label="Lautstärke"></div></div>
    <label class="toggle" for="calmOn"><input type="checkbox" id="calmOn"><span>Weniger Bewegung<small>Keine Flug- und Wackel-Animationen</small></span></label>
    <label class="toggle" for="contrastOn"><input type="checkbox" id="contrastOn"><span>Hoher Kontrast<small>Kräftigere Schrift und Rahmen</small></span></label>
    <label class="toggle" for="cbOn"><input type="checkbox" id="cbOn"><span>Farbenblind-Modus<small>Andere Farben und Formen neben den Farben</small></span></label>
    <label class="toggle" id="hapticRow" for="hapticOn" hidden><input type="checkbox" id="hapticOn"><span>Vibration<small>Kurzes Brummen bei deinem Zug</small></span></label>
    <label class="toggle" id="notifyRow" for="notifyOn" hidden><input type="checkbox" id="notifyOn"><span>Benachrichtigungen<small>Dein Zug und neue Chat-Nachrichten, wenn dieser Tab im Hintergrund ist</small></span></label>
    <div class="setmore"><button class="btn btn-ghost" id="fsBtn" type="button" hidden>Vollbild</button><button class="btn btn-ghost" id="keysBtn" type="button" hidden>Tastenkürzel</button><button class="btn btn-ghost" id="prefsReset" type="button" data-label="Einstellungen zurücksetzen">Einstellungen zurücksetzen</button></div>
    <button class="btn btn-primary btn-block" id="settingsClose" type="button">Fertig</button></div></div>`);
  document.body.insertAdjacentHTML("beforeend", `<div class="overlay" id="chat" hidden><div class="sheet"><h2>Chat</h2><ol class="chatlog" id="chatLog"></ol>${CHAT_FORM}
    <button class="btn btn-primary btn-block" id="chatClose" type="button"><span class="onphone">Schließen</span><span class="ondesk">Chat einklappen</span></button></div></div>`);
  document.body.insertAdjacentHTML("beforeend", `<div class="overlay" id="leaveVote" hidden><div class="sheet leavevotesheet" role="dialog" aria-modal="true" aria-labelledby="leaveVoteTitle">
    <div class="lvwho"><span class="lvav av avc" id="leaveVoteAv" aria-hidden="true"></span><span class="lvdots" aria-hidden="true"><i></i><i></i><i></i></span></div>
    <h2 id="leaveVoteTitle"></h2>
    <p class="hint" id="leaveVoteHint"></p>
    <div class="lvtime"><div class="lvbar"><i id="leaveVoteBar"></i></div><span id="leaveVoteLeft"></span></div>
    <div class="leavevoteacts">
      <button class="lvchoice" id="leaveVoteBot" type="button"><span class="lvico" aria-hidden="true">🤖</span><span class="lvtxt"><b>Computer übernimmt</b><small id="leaveVoteBotSub"></small></span><span class="lvmine" aria-hidden="true">✓</span></button>
      <button class="lvchoice" id="leaveVoteWait" type="button"><span class="lvico" aria-hidden="true">⏳</span><span class="lvtxt"><b id="leaveVoteWaitTitle">Warten</b><small id="leaveVoteWaitSub"></small></span><span class="lvmine" aria-hidden="true">✓</span></button>
    </div>
    <div class="leavevotetally" id="leaveVoteTally"></div>
  </div></div>`);

  // ---------- behavior ----------
  // app: {
  //   room() -> R, view() -> V, mode() -> "online" | "local" | null, server() -> /info of this server
  //   watching(v?) get/set "watching the running game from the waiting room"
  //   toast(text), render(), maxPlayers, minPlayers (default 2)
  //   onlineKey: where the room code + secret are stored to rejoin after a reload
  //   on: { opened(), joined(m), room(m), react(m), error(m), left(), msg(m) }  what the game does with server messages
  //   bubble(pi, text, name) -> show a short text over a player (reactions; chat lines during a game)
  //   memberExtra(m, i) -> html after the name (colour dot, ...)
  //   renderSettings(host) -> fill the settings slot and the house rules
  //   memberInfo(i) -> optional short text for the player list of the hub's sidebar
  //   early(V) -> { part, score, low, show } how far the running game is (0..1) and how it stands (score per player, higher is better unless low;
  //       show(i) -> text for it), for "Beenden und werten": XP for the part that was played. Without score there is no ranking. null: nothing to count
  //   menu: { open(), local(box), player(box), skip(V) -> may the host skip the current player }
  // }
  // returns { look(seat), send, resume, update, renderLobby, roundEndFooter, armed, detectServer(path, flag), roomCode() }; update() runs on every render
  window.RoomUI = function (app) {
    const R = () => app.room(), V = () => app.view();
    // whom the table waits for: games where that is not always the one whose turn it is say so with view.actor (Catan, Monopoly)
    const turnOf = (v) => (Number.isInteger(v.actor) ? v.actor : v.cur);
    const store = window.Spieleabend.store, startUrl = window.Spieleabend.startUrl;
    // skins everywhere: the universal layer paints player bars, names, avatars and dice/card areas of this game for their owners.
    // A game only has to say more than the defaults when its markup is unusual: RoomUI({ skins: [{ root, name, avatar, plate, skin }] })
    if (window.Spieleabend.skins) {
      window.Spieleabend.skins.bind({
        color: colorOfSeat,
        look: (seat) => { const r = R(); return r && r.members && r.members[seat] ? r.members[seat].look || null : null; },
        me: () => { const r = R(); if (r && r.you >= 0) return r.you; const v = V(); return v && Number.isInteger(v.me) && v.me >= 0 ? v.me : null; },
        // the person at a seat for the profile card: a room member, else a player of a local game (no card, so the card says so)
        member: (seat) => { const r = R(); if (r && r.members && r.members[seat]) return r.members[seat]; const v = V(), p = v && v.players && v.players[seat]; return p ? { name: p.name, avatar: p.avatar, color: "" } : null; }
      });
      // a tap on a member in the waiting room or on a chat line opens their profile card
      document.addEventListener("click", (e) => {
        const el = e.target.closest && e.target.closest("[data-pc], [data-pcl]");
        if (!el || e.target.closest("button, a, input, textarea")) return;
        const SKS = window.SASkins; if (!SKS) return;
        const m = el.dataset.pc != null ? (R() && R().members[+el.dataset.pc]) : chatLine(el.dataset.pcl);
        if (m) SKS.profileCard.open(m);
      });
      window.Spieleabend.skins.map(); window.Spieleabend.skins.map(app.skins);
    }

    // ---------- party hand-off: the start page opens the game with ?pr=ROOM and ?pt=TICKET (or ?pw=NAME to watch) ----------
    // it lands in the same place a reload would: the stored room, which the game's own start code resumes
    // The hub shows this page in a frame and wants to know whether the seat worked: "in" (with the role we really got) or
    // "fail" (and why), so it can fetch a new place instead of leaving somebody sitting in an empty start screen.
    const inFrame = window.top !== window.self;
    const tellHub = (o) => { if (inFrame) try { window.parent.postMessage(Object.assign({ sa: "game" }, o), location.origin); } catch (e) { /* no hub around */ } };
    // the start page keeps the party's ranking of the evening: it is told how each online game ended for us
    // my own skins changed (here or in another tab) while I sit in a room: tell the table
    const lookNow = () => { const r = R(), me = r && app.mode() === "online" && r.you >= 0 && r.members[r.you], c = window.Spieleabend.profile.card && window.Spieleabend.profile.card(); if (me && JSON.stringify(me.look || null) !== JSON.stringify(c || null)) send({ t: "look", look: c }); };
    let lookT = null;
    const lookSoon = () => { clearTimeout(lookT); lookT = setTimeout(lookNow, 900); };
    window.Spieleabend.profile.onChange(lookSoon);
    addEventListener("sa:repaint", () => app.render());
    addEventListener("storage", (e) => { if (e.key === "spieleabend.look" || (e.key || "").startsWith("sa.gamelook.")) { if (window.Spieleabend.skins) window.Spieleabend.skins.refresh(); lookSoon(); } });
    { const P = window.Spieleabend.profile; if (inFrame && P.onResult) P.onResult((r) => { if (r.online && !r.early) tellHub({ ev: "result", game: r.game, won: r.won, draw: r.draw, key: r.key }); }); }
    let booting = null; // "play" | "watch" while the party's seat is still being taken
    (function partyBoot() {
      const q = new URLSearchParams(location.search), code = (q.get("pr") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
      if (!code || !(q.get("pw") || q.get("pt"))) return;
      booting = q.get("pt") ? "play" : "watch";
      // pt = the party's signed ticket (the game server checks it and gives a seat, or lets us watch when the room is full)
      store.set(app.onlineKey, q.get("pt") ? { code, token: q.get("pt").slice(0, 4000) } : { code, watch: q.get("pw").slice(0, 18) });
      for (const n of ["pr", "pw", "pt", "r"]) q.delete(n);
      history.replaceState(null, "", location.pathname + (q.toString() ? `?${q}` : ""));
    })();
    // the colour somebody picked for their avatar: from the room, alone at the table from the own profile
    function colorOfSeat(seat) {
      const r = R(), v = V();
      if (app.mode() === "online" && r) { const m = r.members[seat]; return m && !(m.bot && !m.standIn) ? m.color || "" : ""; }
      return v && v.players && v.players[seat] && !v.players[seat].bot ? window.Spieleabend.profile.get().col || "" : "";
    }
    function tintAvatars() {
      const r = R(), v = V(), list = app.mode() === "online" && r ? r.members : v && v.players ? v.players : [];
      window.SAAvatars.tint(list.map((m, i) => ({ avatar: m.avatar, color: colorOfSeat(i) })));
    }
    // "back to the party" links in the waiting room and the menu, only in rooms a party made
    const partyHref = () => startUrl(`?party=${R().party}`);

    // the start page offers "back to your game" for the room this browser sits in (cookie shared by all games)
    function trackRoom(code) { window.Spieleabend.gameId.then((id) => { if (id) window.SAProfile.setRoom(id, code || null); }); }

    // ---------- connection: one socket, reconnects on its own, rejoins with the stored secret ----------
    let pingAt = 0, rtt = 0;
    let ws = null, wantOnline = false, retry = 0, queue = [], giveUpT = null, netT = null, lastRx = 0, probeT = null, dropped = false;
    function connect() {
      if (ws && ws.readyState <= 1) return;
      // each socket only ever touches itself: a late close of an old socket must not wipe out the new one
      const sock = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + location.pathname.replace(/[^/]*$/, "") + "ws");
      ws = sock;
      sock.onopen = () => {
        if (ws !== sock) { sock.close(); return; }
        retry = 0; clearTimeout(giveUpT); lastRx = Date.now(); sock.wasOpen = true;
        if (dropped) { dropped = false; app.toast("Wieder verbunden."); }
        if (app.on.opened) app.on.opened();
        const s = store.get(app.onlineKey);
        if (s && !queue.some((m) => m.t === "create" || m.t === "join"))
          sock.send(JSON.stringify(s.token ? { t: "partyjoin", code: s.code, token: s.token } : s.watch ? { t: "join", code: s.code, name: s.watch, watch: true } : { t: "resume", code: s.code, secret: s.secret }));
        for (const m of queue.splice(0)) sock.send(JSON.stringify(m));
        app.render();
      };
      sock.onmessage = (e) => { if (ws !== sock) return; lastRx = Date.now(); try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
      sock.onclose = () => {
        if (ws !== sock) return;
        ws = null;
        if (wantOnline && sock.wasOpen) dropped = true;
        if (wantOnline) setTimeout(connect, Math.min(8000, 400 * 2 ** retry++));
        app.render();
      };
    }
    // send now, or for create/join: connect first and send as soon as the socket is open
    const SKIN = window.Spieleabend.skin; // markup of a player: avatar with hat and frame, name in their font, plate, level
    // the door button: once the server has let us go, on to the start page (in the hub's frame: close the frame)
    let leaving = false;
    function leaveRoom() { leaving = send({ t: "leave" }); }
    function goHome() {
      if (window.top !== window.self) window.parent.postMessage({ sa: "home" }, location.origin);
      else location.assign(startUrl(""));
    }
    function send(m) {
      rememberCfg(m);
      if ((m.t === "create" || m.t === "join") && m.color === undefined) m.color = window.Spieleabend.profile.get().col;
      if ((m.t === "create" || m.t === "join") && m.look === undefined && window.Spieleabend.profile.card) m.look = window.Spieleabend.profile.card(); // level and skins, for the others at the table
      if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; }
      if (m.t === "create" || m.t === "join") {
        queue.push(m); wantOnline = true; retry = 0; connect();
        clearTimeout(giveUpT);
        giveUpT = setTimeout(() => {
          if (ws && ws.readyState === 1) return;
          queue = []; wantOnline = false;
          if (ws) ws.close();
          app.toast("Der Spiel-Server antwortet nicht. Prüf die Adresse oder die Internetverbindung.");
          app.render();
        }, 8000);
        return true;
      }
      return false;
    }
    // after a reload: back into the room stored in onlineKey
    function resume() { wantOnline = true; connect(); }
    // a phone that slept or switched networks often keeps a socket that looks open but is dead:
    // ask it, and replace it when nothing comes back
    function probe() {
      if (!wantOnline || probeT) return;
      if (!(ws && ws.readyState <= 1)) { retry = 0; connect(); return; }
      const sock = ws;
      if (sock.readyState !== 1) return;
      const sent = Date.now();
      sock.send('{"t":"ping"}');
      probeT = setTimeout(() => {
        probeT = null;
        if (ws !== sock || lastRx >= sent) return;
        ws = null; sock.onclose = sock.onmessage = sock.onopen = null;
        try { sock.close(); } catch (e) {}
        dropped = true; retry = 0; connect(); app.render();
      }, 3000);
    }
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") probe(); });
    window.addEventListener("online", probe);
    window.addEventListener("pageshow", (e) => { if (e.persisted) probe(); });
    setInterval(() => { if (document.visibilityState === "visible" && Date.now() - lastRx > 25000) probe(); }, 10000);
    function onMsg(m) {
      if (m.t === "watching" || m.t === "joined") {
        const old = store.get(app.onlineKey);
        store.set(app.onlineKey, m.t === "watching" ? { code: m.code, watch: m.name, ...(old && old.code === m.code && old.token ? { token: old.token } : {}) } : { code: m.code, secret: m.secret });
        wantOnline = true; away = false; // the server starts over with "here" as well
        if (location.search) history.replaceState(null, "", location.pathname);
        app.on.joined(m);
        booting = null;
        lookSoon();
        tellHub({ ev: "in", role: m.t === "watching" ? "watch" : "play", code: m.code });
        if (m.t === "watching") app.toast("Du schaust zu.");
      } else if (m.t === "room") {
        app.on.room(m);
        replayCfg(m);
        if (window.Spieleabend.skins) window.Spieleabend.skins.refresh(); // someone joined or changed their look
        rememberPeople(m);
        tellRoom();
        presence(m); timerWarn(m);
        trackRoom(R() && R().code);
      } else if (m.t === "early") { // the host ended the game before its end: the room (or "gone") follows
        endEarly(V(), true, m.closing);
      } else if (m.t === "react") {
        app.on.react(m);
      } else if (m.t === "chatlog") {
        chat = m.list || []; unread = 0; renderChat();
      } else if (m.t === "chat") {
        addChat(m.line);
      } else if (m.t === "pong") {
        if (pingAt) { rtt = Date.now() - pingAt; pingAt = 0; paintRoomInfo(); }
      } else if (m.t === "nudge") {
        const K = window.Spieleabend;
        app.toast(`${m.name} stupst dich an: ${m.lobby ? "Bist du bereit?" : "Du bist dran!"}`);
        K.say(`${m.name} stupst dich an. ${m.lobby ? "Bist du bereit?" : "Du bist dran."}`);
        if (K.sounds) { K.sounds.sfx("turn"); K.sounds.buzz(220); }
        K.notify(`${m.name} wartet auf dich`, baseTitle);
      } else if (m.t === "nudged") {
        app.toast(`${m.name} wurde angestupst.`);
      } else if (m.t === "error") {
        if (booting) tellHub({ ev: "fail", why: "error", msg: String(m.msg || "").slice(0, 120) });
        if (app.on.error) app.on.error(m);
        app.toast(m.msg);
      } else if (m.t === "gone" || m.t === "left") {
        // keep the socket: a join or create sent a moment ago is answered on it
        store.del(app.onlineKey);
        trackRoom(null);
        if (booting) { booting = null; tellHub({ ev: "fail", why: m.t === "gone" ? "gone" : "left", reason: m.reason || "" }); }
        seenOn = null; clearTimeout(warnT);
        // the host closing the room sends everybody to the start page, like the door button does for one
        const home = (leaving && m.t === "left") || (m.t === "gone" && m.reason === "closed" && !booting); leaving = false;
        tellHub({ ev: "room", room: null });
        chat = []; unread = 0; renderChat();
        app.on.left();
        if (m.reason === "kicked") app.toast("Du wurdest aus dem Raum entfernt.");
        else if (m.reason === "full") app.toast("Das Spiel ist voll.");
        else if (m.reason === "name") app.toast("Dein Name ist im Spiel schon vergeben.");
        else if (m.t === "gone") app.toast(m.reason === "idle" ? "Raum wegen Inaktivität geschlossen." : m.reason === "closed" ? "Der Raum wurde geschlossen." : "Diesen Raum gibt es nicht mehr.");
        if (home) goHome();
        app.render();
      } else if (app.on.msg) {
        app.on.msg(m); // game-specific messages (Activity's drawing strokes)
      }
    }
    // someone else lost the connection or came back: say so (a phone that sleeps looks like a dropout to the others)
    let seenOn = null, warnT = 0;
    function presence(m) {
      const prev = seenOn;
      seenOn = { code: m.code, by: new Map(m.members.map((x) => [x.name, x.online])) };
      if (!prev || prev.code !== m.code) return;
      m.members.forEach((x, i) => {
        if (x.bot || i === m.you || !prev.by.has(x.name) || prev.by.get(x.name) === x.online) return;
        app.toast(x.online ? `${x.name} ist wieder da.` : `${x.name} hat die Verbindung verloren.`);
      });
    }
    // five seconds before my turn timer runs out: two beeps
    function timerWarn(m) {
      clearTimeout(warnT); warnT = 0;
      if (!(m.you >= 0 && m.turnPid === m.you && m.turnLeft > 5500)) return;
      warnT = setTimeout(() => {
        const K = window.Spieleabend;
        if (K.sounds) K.sounds.warn();
        K.say("Noch fünf Sekunden.");
      }, m.turnLeft - 5000);
    }

    // runs on every render: the connection pill (only after a short grace period, phones drop
    // sockets all the time) and the chat button
    function update() {
      tintAvatars();
      const online = app.mode() === "online", down = online && wantOnline && !(ws && ws.readyState === 1);
      if (!down) { clearTimeout(netT); netT = null; $("#net").hidden = true; }
      else if (!netT && $("#net").hidden) netT = setTimeout(() => { netT = null; if (app.mode() === "online" && !(ws && ws.readyState === 1)) $("#net").hidden = false; }, 2000);
      $("#chatBtn").hidden = !online || !R();
      if (!online) $("#chat").hidden = true;
      renderBadge();
      turnCue();
      renderLeaveVote();
      nudgeCheck();
    }

    // closing the tab in the middle of an online game starts a leave vote for the others: ask first (desktop browsers only show their own text)
    window.addEventListener("beforeunload", (e) => {
      const v = V(), r = R();
      if (app.mode() !== "online" || !v || !r || !(v.me >= 0) || v.phase === "roundEnd" || v.over || (r.members[r.you] && r.members[r.you].lobby)) return;
      if (!r.members.some((m, i) => i !== r.you && !m.bot && m.online)) return;
      e.preventDefault(); e.returnValue = "";
    });

    // ---------- nudge: after 20 s of waiting for a person, a bell in the top bar pokes them (the server checks again) ----------
    let nudgeKey = "", nudgeSince = 0, nudgeT = 0;
    function nudgeCheck() {
      const v = V(), r = R(), btn = $("#nudgeBtn");
      const ok = app.mode() === "online" && !!v && !!r && v.me >= 0 && Number.isInteger(turnOf(v)) && turnOf(v) !== v.me && v.phase !== "roundEnd" &&
        !!r.members[turnOf(v)] && !r.members[turnOf(v)].bot && !(r.members[r.you] && r.members[r.you].lobby);
      const key = ok ? `${turnOf(v)}|${v.phase}|${v.log ? v.log.length : 0}` : "";
      if (key !== nudgeKey) { nudgeKey = key; nudgeSince = Date.now(); }
      clearTimeout(nudgeT);
      const wait = nudgeSince + 20000 - Date.now();
      if (!ok || wait > 0) { btn.hidden = true; if (ok) nudgeT = setTimeout(nudgeCheck, wait + 50); return; }
      if (btn.hidden) { btn.hidden = false; btn.classList.remove("ring"); void btn.offsetWidth; btn.classList.add("ring"); }
      btn.title = `${r.members[turnOf(v)].name} anstupsen`; btn.setAttribute("aria-label", btn.title);
    }
    $("#nudgeBtn").addEventListener("click", () => {
      send({ t: "nudge" });
      $("#nudgeBtn").hidden = true; nudgeSince = Date.now(); clearTimeout(nudgeT); nudgeT = setTimeout(nudgeCheck, 20050);
    });

    // the tab title says when it is my turn while the tab is in the background (phones: the task switcher)
    const baseTitle = document.title;
    let wasMine = false;
    function turnCue() {
      const K = window.Spieleabend, hidden = document.visibilityState === "hidden";
      const v = V(), mine = app.mode() === "online" && !!v && v.me >= 0 && turnOf(v) === v.me && (v.phase === "play" || v.phase === "drawn");
      const want = mine && hidden ? `● Du bist dran · ${baseTitle}` : baseTitle;
      if (document.title !== want) document.title = want;
      K.badge(mine && hidden);
      if (mine && !wasMine) { K.say("Du bist dran."); if (hidden) K.notify("Du bist dran", baseTitle); }
      wasMine = mine;
    }
    document.addEventListener("visibilitychange", turnCue);

    // ---------- chat: one per room, in the waiting room and as a sheet during the game ----------
    // the people at this table go on the list "played with you lately" of the profile (this browser only)
    let metSig = "";
    function rememberPeople(m) {
      const P = window.Spieleabend.profile; if (!P || !P.seen || !m || !Array.isArray(m.members)) return;
      const others = m.members.filter((x, i) => i !== m.you && !x.bot), sig = others.map((x) => x.name + (x.look ? x.look.lv : "")).join("|");
      if (sig === metSig || !others.length) return; metSig = sig; P.seen.add(others);
    }
    let chat = [], unread = 0;
    const chatLine = (id) => chat.find((l) => String(l.id) === String(id)) || null;
    const mine = (line) => { const r = R(); if (!r) return false; const me = r.members[r.you], s = store.get(app.onlineKey); return line.name === (me ? me.name : s && s.watch); }; // by name (unique in a room): seats move between games
    const hhmm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
    function renderChat() {
      const html = chat.length ? chat.map((l) => `<li data-pcl="${l.id}" class="${mine(l) ? "me" : ""}">${SKIN.avatar(l, { size: 30 })}<div><b>${SKIN.name(l) || "?"}</b> <time>${hhmm(l.at)}</time><p>${esc(l.text)}</p></div></li>`).join("")
        : '<li class="empty">Noch keine Nachrichten.</li>';
      { const el = $("#chatLog"); el.innerHTML = html; el.scrollTop = el.scrollHeight; }
      renderBadge();
      tellHub({ ev: "chat", list: chat.slice(-60).map((l) => ({ id: l.id, name: l.name, avatar: l.avatar || "", color: l.color || "", look: l.look || null, text: l.text, me: mine(l) })) });
    }
    function renderBadge() {
      for (const id of ["#chatBadge", "#lobbyChatBadge"]) { const b = $(id); b.hidden = !unread; b.textContent = unread > 9 ? "9+" : String(unread); }
      $("#chatBtn").setAttribute("aria-label", unread ? `Chat, ${unread} neu` : "Chat");
    }
    function addChat(line) {
      if (chat.some((l) => l.id === line.id)) return;
      chat = chat.concat(line).slice(-100);
      const seen = !$("#chat").hidden;
      if (!mine(line)) {
        const K = window.Spieleabend, who = line.name || "?";
        K.say(`${who}: ${line.text}`);
        K.notify(`${who} im Chat`, line.text.slice(0, 120));
      }
      if (!mine(line) && !seen) {
        unread++;
        if (app.bubble && $("#lobby").hidden) app.bubble(line.pi, line.text.length > 30 ? line.text.slice(0, 29) + "…" : line.text, line.name);
      }
      renderChat();
    }
    // the server's limit (one line a second, five in ten seconds): a line over it is not sent and not kept for later
    let chatSent = [];
    function sendChat(text) {
      const now = Date.now();
      chatSent = chatSent.filter((t) => now - t < 10000);
      if (chatSent.length >= 5 || now - (chatSent[chatSent.length - 1] || 0) < 1100) { app.toast("Nicht so schnell, warte kurz."); return false; }
      chatSent.push(now);
      send({ t: "chat", text });
      return true;
    }
    // ---------- the hub (start page) shows the chat and the player list in its sidebars when it has them ----------
    // it says so ("mode"), reads the chat and the room from here and writes into the chat; the panels it replaces are hidden by css (.in-sidebars)
    function tellRoom() {
      const r = R();
      tellHub({ ev: "room", room: r ? { code: r.code, phase: r.view ? "game" : "lobby", you: r.you, host: r.host, members: r.members.map((x, i) => ({ name: x.name, online: !!x.online, bot: !!x.bot, ready: !!x.ready, lobby: !!x.lobby, loading: !!x.loading, info: typeof app.memberInfo === "function" && r.view ? String(app.memberInfo(i) || "").slice(0, 24) : "" })) } : null });
    }
    // the table size of this game (the start page's settings sidebar shows it next to the global settings)
    function tellLook() {
      const l = window.Spieleabend.lookApi;
      if (l) tellHub({ ev: "look", size: l.get().size, sizes: l.sizes });
    }
    if (inFrame) {
      window.addEventListener("message", (e) => {
        if (e.source !== window.parent || e.origin !== location.origin) return;
        const d = e.data;
        if (!d || d.sa !== "hub") return;
        if (d.cmd === "mode") document.documentElement.classList.toggle("in-sidebars", !!d.sidebars);
        else if (d.cmd === "sync") { renderChat(); tellRoom(); tellLook(); }
        else if (d.cmd === "size") { const l = window.Spieleabend.lookApi; if (l) { l.setSize(d.v); tellLook(); } }
        else if (d.cmd === "say") app.toast(String(d.text || "").slice(0, 160));
        else if (d.cmd === "keys") { const k = $("#keysBtn"); if (k) k.click(); }
        else if (d.cmd === "chat" && typeof d.text === "string") {
          const text = d.text.trim().slice(0, 200);
          if (!text) return;
          if (!(ws && ws.readyState === 1)) app.toast("Keine Verbindung, die Nachricht wurde nicht gesendet.");
          else if (!sendChat(text)) tellHub({ ev: "chatslow", text });
        }
      });
      tellHub({ ev: "hi" });
    }
    for (const f of document.querySelectorAll("form[data-chat]")) f.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = f.querySelector("input"), text = input.value.trim();
      if (!text) return;
      if (!(ws && ws.readyState === 1)) { app.toast("Keine Verbindung, die Nachricht wurde nicht gesendet."); return; }
      if (sendChat(text)) input.value = "";
    });
    renderChat();
    // on a wide screen the chat is a sidebar on the right that pushes the game aside, the button folds it in and out
    const wide = matchMedia("(min-width:1000px) and (min-height:560px)");
    const syncChat = () => { document.body.classList.toggle("chatopen", !$("#chat").hidden && wide.matches); window.dispatchEvent(new Event("resize")); };
    new MutationObserver(syncChat).observe($("#chat"), { attributes: true, attributeFilter: ["hidden"] });
    wide.addEventListener && wide.addEventListener("change", syncChat);
    $("#chatBtn").addEventListener("click", () => {
      // with the start page's sidebars there is one chat, in the right sidebar
      if (inFrame && document.documentElement.classList.contains("in-sidebars")) { tellHub({ ev: "openchat" }); unread = 0; renderChat(); return; }
      $("#chat").hidden = wide.matches ? !$("#chat").hidden : false; unread = 0; renderChat();
    });
    $("#chatClose").addEventListener("click", () => { $("#chat").hidden = true; });
    $("#chat").addEventListener("click", (e) => { if (e.target.id === "chat" && !wide.matches) $("#chat").hidden = true; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#chat").hidden) { $("#chat").hidden = true; e.stopPropagation(); } }, true);

    function drawQr(box, url) {
      if (box.dataset.url === url && box.firstChild) { box.hidden = false; return; }
      const paint = () => {
        try {
          const q = window.qrcode(0, "M"); q.addData(url); q.make();
          box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
          box.dataset.url = url; box.hidden = false;
        } catch (e) { box.hidden = true; }
      };
      if (window.qrcode) return paint();
      const s = document.createElement("script");
      s.src = "vendor/qrcode.js"; s.onload = paint; s.onerror = () => { box.hidden = true; };
      document.head.appendChild(s);
    }

    function renderLobby() {
      const r = R(), max = app.maxPlayers, host = r.you === r.host, watcher = r.you < 0, run = r.view;
      const over = !!(run && run.phase === "roundEnd" && run.last && run.last.over), running = !!run && !over;
      const subbed = !watcher && r.members[r.you].standIn && running; // the computer plays on for me
      const playing = (i) => running && i < run.players.length && !r.members[i].lobby;
      $("#closeLobby").hidden = !host;
      $("#leaveLobby").hidden = host && !!r.party; // the host's way out takes everybody along: one button
      if (r.party && host) $("#closeLobby").textContent = "‹ Zur Party";
      // who is here: a green ring is ready, a dashed one not yet, grey is away. The crown is the host.
      const ul = $("#members"), before = new Set([...ul.querySelectorAll(".nm")].map((e) => e.title));
      SV.crowd(ul, r.members.length);
      const seatsHTML = r.members.map((m, i) => {
        const st = seatState(r, m, i, playing(i));
        return `<li class="seat ${st.cls}${i === r.you ? " me" : ""}${before.size && !before.has(m.name) ? " join" : ""}">` +
          `<button type="button" class="seatbtn" data-member="${i}" aria-label="${esc(m.name)}: ${st.text}"${m.bot && !m.standIn ? " disabled" : ""}>${SV.face(Object.assign({}, m, { crown: i === r.host }), app.memberExtra ? `<span class="stextra">${app.memberExtra(m, i)}</span>` : "")}</button></li>`;
      }).join("");
      if (ul.seatsHTML !== seatsHTML) {
        const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.member : null;
        ul.innerHTML = ul.seatsHTML = seatsHTML;
        const b = f != null && ul.querySelector(`[data-member="${f}"]`); if (b) b.focus({ preventScroll: true });
      }
      const bots = r.members.some((m) => m.bot && !m.standIn);
      for (const id of ["#lessBot", "#addBot"]) { $(id).hidden = max <= 2; $(id).style.visibility = host && !run ? "" : "hidden"; }
      if (max <= 2) { $("#addBot").hidden = !host || !!run || r.members.length >= max; $("#lessBot").hidden = !host || !!run || !bots; }
      $("#lessBot").disabled = !bots; $("#addBot").disabled = r.members.length >= max;
      app.renderSettings(host);
      // a game without house rules leaves the box empty
      $("#rulesLobbyBox").hidden = !$("#rulesLobby").children.length;
      if (running) for (const el of document.querySelectorAll("#lobbyRules .seg button, #lobby .stmain .seg button, #lobbyRules .stset input:not(.range)")) el.disabled = true;
      lobbySum.paint();
      $("#lobbyRulesReset").hidden = !host || !!run || !store.get(cfgKey);
      // the buttons: one main thing to do, the rest beside it
      const me = r.members[r.you], ready = !!(me && me.ready);
      const go = r.members.filter((m, i) => m.bot || (m.online && (m.ready || i === r.host))), need = app.minPlayers || 2;
      const loading = r.members.filter((m) => m.loading && !m.bot);
      const start = $("#startOnline"), btn = $("#readyBtn");
      start.hidden = !host || running;
      start.disabled = go.length < need || loading.length > 0;
      start.innerHTML = `Spielen${start.disabled ? "" : `<span class="cnt"> (${go.length})</span>`}`;
      btn.hidden = !me || (me.bot && !me.standIn) || (host && !running) || subbed;
      btn.textContent = ready ? "Bereit ✓" : "Bereit";
      btn.classList.toggle("isready", ready); btn.classList.toggle("btn-primary", !ready && !running);
      btn.setAttribute("aria-pressed", String(ready));
      $("#sitBtn").hidden = !subbed && (!watcher || r.members.length >= max);
      $("#watchBtn").hidden = !running; $("#watchBtn").classList.toggle("btn-primary", running && !subbed);
      $("#inviteBtn").hidden = !r.party;
      const names = (l) => l.map((m) => m.name).join(", "), miss = need - go.length;
      $("#lobbyHint").textContent = subbed ? "Der Computer spielt gerade für dich weiter."
        : running ? `Gerade spielen: ${names(r.members.filter((m, i) => playing(i)))}`
        : loading.length ? `${names(loading)} ${loading.length > 1 ? "laden" : "lädt"} noch …`
        : watcher ? "Du schaust zu."
        : host && miss > 0 ? `Es ${miss > 1 ? `fehlen noch ${miss}` : "fehlt noch ein"} Spieler`
        : !host && !(r.members[r.host] || {}).online ? "Der Host ist gerade nicht da." : "";
      if (!$("#memberSheet").hidden) paintMember();
      paintBans();
    }
    // the sheets of the waiting room close with it (the host started, the room closed)
    new MutationObserver(() => { if ($("#lobby").hidden) for (const id of ["#lobbyRules", "#lobbyHelpSheet", "#memberSheet"]) $(id).hidden = true; }).observe($("#lobby"), { attributes: true, attributeFilter: ["hidden"] });
    // what a seat looks like and what it is called
    function seatState(r, m, i, plays) {
      if (m.bot && !m.standIn) return { cls: "ready bot", text: "Computer" };
      if (m.loading) return { cls: "wait", text: "lädt noch" };
      if (!m.online && !m.bot) return { cls: "gone", text: "nicht da" };
      if (plays) return { cls: "plays", text: "spielt gerade" };
      const ready = m.ready || (i === r.host && !r.view);
      return { cls: (ready ? "ready" : "wait") + (m.away ? " away" : ""), text: m.away ? "kurz weg" : ready ? "bereit" : "noch nicht bereit" };
    }

    // ---------- a tap on a person: profile and a nudge for everybody, the host can also hand over, kick and ban ----------
    let picked = null, sure = "";
    const pickedAt = () => { const r = R(); return r && picked ? r.members.findIndex((m) => m.name === picked) : -1; };
    function paintMember() {
      const r = R(), i = pickedAt(), m = r && r.members[i];
      if (!m) { $("#memberSheet").hidden = true; return; }
      const running = !!r.view && !(r.view.phase === "roundEnd" && r.view.last && r.view.last.over), plays = running && i < r.view.players.length && !m.lobby;
      const host = r.you === r.host, st = seatState(r, m, i, plays), acts = [];
      $("#memberName").textContent = m.name; $("#memberState").textContent = st.text;
      if (r.you >= 0 && m.online && !plays) acts.push(["poke", "Anstupsen"]);
      acts.push(["card", "Profil ansehen"]);
      if (host && m.online && !m.bot) acts.push(["host", "Zum Host machen"]);
      if (host && !plays && !m.bot) acts.push(["kick", "Kicken", 1], ["ban", "Bannen", 1]);
      const html = acts.map(([a, t, red]) => `<button class="btn btn-block${red ? " red" : ""}${sure === a ? " btn-danger" : ""}" type="button" data-act="${a}">${sure === a ? `Wirklich ${t.toLowerCase()}?` : t}</button>`).join("");
      if ($("#memberActs").innerHTML !== html) $("#memberActs").innerHTML = html;
    }
    $("#members").addEventListener("click", (e) => {
      const b = e.target.closest("[data-member]"), r = R(); if (!b || !r) return;
      const i = +b.dataset.member, m = r.members[i]; if (!m) return;
      if (i === r.you) { if (window.SASkins) window.SASkins.profileCard.open(m); return; }
      picked = m.name; sure = ""; paintMember(); SV.open("memberSheet");
    });
    $("#memberActs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"), i = pickedAt(), m = i >= 0 && R().members[i]; if (!b || !m) return;
      const a = b.dataset.act, done = () => { sure = ""; $("#memberSheet").hidden = true; };
      if (a === "card") { done(); if (window.SASkins) window.SASkins.profileCard.open(m); return; }
      if (a === "poke") { send({ t: "poke", i, name: m.name }); done(); return; }
      if (sure !== a) { sure = a; paintMember(); setTimeout(() => { if (sure === a) { sure = ""; if (!$("#memberSheet").hidden) paintMember(); } }, 3500); return; }
      // the name goes along: the list may have changed since it was drawn, the server checks that it is still the same person
      send(a === "host" ? { t: "host", i, name: m.name } : { t: "kick", i, name: m.name, ban: a === "ban" });
      done();
    });

    // ---------- the host's settings of the last party, per game: a fresh room starts with them ----------
    const cfgKey = app.onlineKey + ".cfg", CFG = ["settings", "rules", "goal", "botLevel"];
    let cfgRoom = null;
    function rememberCfg(m) {
      const r = R();
      if (!CFG.includes(m.t) || !r || r.you !== r.host || r.view) return;
      const all = store.get(cfgKey) || {};
      all[m.t] = Object.assign({}, all[m.t], m);
      store.set(cfgKey, all);
    }
    // only in a room that was just made for me: whoever takes a room over leaves the settings as they are
    function replayCfg(m) {
      if (cfgRoom === m.code) return;
      const known = store.get(cfgKey + ".room") === m.code;
      cfgRoom = m.code; store.set(cfgKey + ".room", m.code);
      if (known || m.you < 0 || m.you !== m.host || m.view || !m.fresh) return;
      const all = store.get(cfgKey) || {};
      for (const t of CFG) if (all[t]) ws.send(JSON.stringify(Object.assign({}, all[t], { t })));
    }
    $("#lobbyRulesReset").addEventListener("click", () => { store.del(cfgKey); send({ t: "defaults" }); $("#lobbyRulesReset").hidden = true; });
    const lobbySum = SV.settings({ roots: [lobby, $("#lobbyRules")], out: $("#lobbySum"), button: $("#lobbyRulesBtn"), sheet: $("#lobbyRules") });
    $("#lobbyRulesBtn").addEventListener("click", () => SV.open("lobbyRules"));
    $("#lobbyHelp").addEventListener("click", () => SV.open("lobbyHelpSheet"));
    $("#lobbyHelp").hidden = !rulesHTML;
    $("#lobbyChatBtn").addEventListener("click", () => $("#chatBtn").click());

    // ---------- AFK: nothing touched for five minutes (or the page in the background that long) greys the seat out for the others ----------
    const AFK_MS = 5 * 60 * 1000;
    let lastTouch = Date.now(), away = false;
    function setAway(on) { if (on === away) return; away = on; if (app.mode() === "online" && R() && R().you >= 0) send({ t: "away", on }); }
    for (const t of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) addEventListener(t, () => { lastTouch = Date.now(); if (away) setAway(false); }, { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { lastTouch = Date.now(); setAway(false); } });
    setInterval(() => { if (Date.now() - lastTouch > AFK_MS) setAway(true); }, 5000);

    // every game fills its own result list; the sheet around it looks the same everywhere: medals for the places (winners share first place),
    // and a line with your own record in this game below the list
    function dressResult(over) {
      const rows = [...document.querySelectorAll("#reScores > li")];
      let place = 0;
      rows.forEach((li, i) => {
        place = li.classList.contains("win") ? 1 : Math.max(place, i) + 1;
        li.dataset.place = place;
        li.dataset.medal = place === 1 ? "🥇" : place === 2 ? "🥈" : place === 3 ? "🥉" : place + ".";
      });
      const sheet = $("#reScores") && $("#reScores").closest(".sheet");
      if (!sheet) return;
      sheet.classList.toggle("final", !!over);
      let st = $("#reStats");
      if (!st) { st = document.createElement("p"); st.id = "reStats"; st.className = "restats"; $("#reScores").after(st); }
      const paint = () => window.Spieleabend.gameId.then((id) => {
        const s = id && window.SAProfile.get().stats[id];
        if (!s || !s.g) { st.hidden = true; return; }
        const bit = (n, t) => `<span><b>${n}</b>${t}</span>`;
        st.innerHTML = bit(s.g, s.g === 1 ? "Spiel" : "Spiele") + bit(s.w, s.w === 1 ? "Sieg" : "Siege") + bit(Math.round(100 * s.w / s.g) + " %", "Siegquote") + (s.cs > 1 ? bit(s.cs, "Siege in Folge") : s.bs > 1 ? bit(s.bs, "Rekordserie") : "");
        st.hidden = false;
      });
      paint(); setTimeout(paint, 120); // the game counts the result right after (or before) this call
    }
    // buttons of the round-end sheet: the next round (while the game goes on), back to the waiting room after the game (online: the
    // host starts the next game from there, there is no rematch vote), back to the start (against the computer: "Revanche" = start again)
    function roundEndFooter({ over, next, playOn, playOnLabel }) {
      const r = R(), v = V(), mode = app.mode(), online = mode === "online" && !!r;
      const btn = $("#reBtn"), votesEl = $("#reVotes"), back = $("#reBack");
      dressResult(over);
      btn.textContent = over ? "↻ Revanche" : next;
      votesEl.hidden = true; votesEl.innerHTML = "";
      btn.hidden = mode === "online" && (v.me < 0 || over);
      // online, after the game: "Revanche" is a vote of everybody who still looks at the result; with all votes in, the same players start again
      let rm = $("#reRematch");
      if (!rm) {
        rm = document.createElement("button");
        rm.id = "reRematch"; rm.type = "button"; rm.className = "btn btn-primary btn-block rematch";
        rm.addEventListener("click", () => { const rr = R(); if (rr) send({ t: "rematch", on: !(rr.members[rr.you] && rr.members[rr.you].rematch) }); });
        btn.after(rm);
      }
      let go = $("#reRematchGo");
      if (!go) {
        go = document.createElement("button");
        go.id = "reRematchGo"; go.type = "button"; go.className = "btn btn-ghost btn-block";
        go.addEventListener("click", () => send({ t: "rematchGo" }));
        rm.after(go);
      }
      // the first one is through, the others could still play out the places: online a vote, against the computer just a button
      let po = $("#rePlayOn");
      if (!po) {
        po = document.createElement("button");
        po.id = "rePlayOn"; po.type = "button"; po.className = "btn btn-primary btn-block rematch";
        po.addEventListener("click", () => {
          const rr = R();
          if (rr && app.mode() === "online") send({ t: "playon", on: !(rr.members[rr.you] && rr.members[rr.you].playon) });
          else if (po._playOn) po._playOn();
        });
        btn.after(po);
      }
      let pg = $("#rePlayOnGo");
      if (!pg) {
        pg = document.createElement("button");
        pg.id = "rePlayOnGo"; pg.type = "button"; pg.className = "btn btn-ghost btn-block";
        pg.addEventListener("click", () => send({ t: "playonGo" }));
        po.after(pg);
      }
      let pv = $("#rePlayVotes");
      if (!pv) { pv = document.createElement("p"); pv.id = "rePlayVotes"; pv.className = "hint revotes chips"; pg.after(pv); }
      const left = v.playOn ? Math.max(0, v.playOn) : 0;
      const can = !!left && over && (mode === "local" || (online && v.me >= 0));
      po._playOn = playOn; po.hidden = !can; pg.hidden = true; pv.hidden = true; pv.innerHTML = "";
      if (can) {
        const what = playOnLabel || "Weiterspielen bis zum letzten Platz";
        if (mode === "local") po.textContent = `${what} (${left} noch dabei)`;
        else {
          const here = r.members.map((m, i) => ({ m, i })).filter(({ i }) => (r.playOnVoters || []).includes(i)), voted = here.filter(({ m }) => m.playon), mine = !!(r.members[r.you] && r.members[r.you].playon);
          po.hidden = !here.some(({ i }) => i === r.you); // through already: only watch how the others vote
          po.textContent = mine ? `${what}: ${voted.length} von ${here.length} dafür, tippe zum Zurücknehmen` : `${what} (${left} noch dabei)`;
          po.classList.toggle("voted", mine);
          pv.hidden = false;
          pv.innerHTML = (po.hidden ? "<small>Die anderen stimmen übers Weiterspielen ab:</small>" : "") + here.map(({ m }) => `<span class="chip${m.playon ? " yes" : ""}">${esc(m.name)}<b>${m.playon ? "✓" : "…"}</b></span>`).join("");
          pg.hidden = !(r.host === v.me && voted.length > 0 && voted.length < here.length);
          pg.textContent = `Jetzt weiterspielen (${voted.length} dabei)`;
        }
      }
      const rematch = online && over && v.me >= 0;
      rm.hidden = !rematch; go.hidden = true;
      if (rematch) {
        const here = r.members.map((m, i) => ({ m, i })).filter(({ m, i }) => !m.bot && m.online && !m.lobby), voted = here.filter(({ m }) => m.rematch), mine = !!(r.members[r.you] && r.members[r.you].rematch);
        rm.textContent = mine ? `Revanche: ${voted.length} von ${here.length} dabei, tippe zum Zurücknehmen` : "Revanche!";
        rm.classList.toggle("voted", mine);
        votesEl.hidden = false;
        votesEl.className = "revotes chips";
        votesEl.innerHTML = here.map(({ m }) => `<span class="chip${m.rematch ? " yes" : ""}">${esc(m.name)}<b>${m.rematch ? "✓" : "…"}</b></span>`).join("");
        go.hidden = !(r.host === v.me && voted.length > 0 && voted.length < here.length && r.members.filter((m) => m.bot || (!m.lobby && m.rematch)).length >= (app.minPlayers || 2));
        go.textContent = `Jetzt starten (${voted.length} dabei)`;
      }
      if (mode === "local") { back.hidden = false; back.textContent = "Zurück zum Start"; }
      else { back.hidden = over ? !r.members[r.you] : r.host !== v.me; back.textContent = "Zurück in den Warteraum"; back.classList.remove("btn-primary"); }
    }

    // mid-game leave vote: remaining seated humans choose bot or wait
    // somebody dropped out in the middle of a game: the others decide between the computer and waiting (the countdown ends the vote:
    // the majority of the votes counts, without votes the game waits)
    let lvTick = null, lvEnds = 0, lvKey = "";
    function paintLvTime() {
      const r = R(), lv = r && r.leaveVote;
      if (!lv) return;
      const left = Math.max(0, lvEnds - Date.now()), total = lv.total || 45000;
      $("#leaveVoteBar").style.width = Math.round(100 * left / total) + "%";
      $("#leaveVoteLeft").textContent = left > 0 ? `Entscheidung in ${Math.ceil(left / 1000)} s` : "Wird entschieden …";
    }
    function renderLeaveVote() {
      const r = R(), lv = r && r.leaveVote, el = $("#leaveVote");
      const me = r && r.you >= 0 ? r.members[r.you] : null;
      const canVote = !!(lv && app.mode() === "online" && me && !me.bot && !me.lobby && r.you !== lv.seat);
      if (!canVote) { el.hidden = true; clearInterval(lvTick); lvTick = null; lvKey = ""; return; }
      const who = r.members[lv.seat] || {}, name = esc(lv.name);
      const key = `${r.code}:${lv.seat}:${lv.started}`;
      if (key !== lvKey) { lvKey = key; lvEnds = Date.now() + (lv.left == null ? 45000 : lv.left); if (window.Spieleabend.sounds) window.Spieleabend.sounds.sfx("turn"); }
      const av = $("#leaveVoteAv");
      av.textContent = who.avatar || "🙂"; av.style.cssText = `--avc:${/^#[0-9a-f]{6}$/i.test(who.color) ? who.color : "transparent"};${window.SAAvatars.tintCSS(who.color)}`;
      $("#leaveVoteTitle").textContent = `${lv.name} ist weg`;
      $("#leaveVoteHint").innerHTML = `Die Verbindung ist abgebrochen, vielleicht schläft das Handy oder das WLAN wackelt. Kommt ${name} zurück, geht es ganz normal weiter.`;
      $("#leaveVoteBotSub").textContent = `Das Spiel geht sofort weiter. ${lv.name} bekommt den Platz zurück, sobald ${lv.name} wieder da ist.`;
      $("#leaveVoteWaitTitle").textContent = `Auf ${lv.name} warten`;
      $("#leaveVoteWaitSub").textContent = `Das Spiel bleibt stehen, wenn ${lv.name} dran ist. Ohne Stimmen wird gewartet.`;
      const votes = lv.votes || {};
      const chips = r.members.map((m, i) => {
        if (i === lv.seat || m.bot || m.lobby || i >= (V() && V().players ? V().players.length : r.members.length)) return "";
        if (!m.online && votes[i] == null) return "";
        const c = votes[i];
        return `<span class="lvchip ${c || "pending"}"><i class="av avc" style="--avc:${esc(m.color || "transparent")};${window.SAAvatars.tintCSS(m.color)}" aria-hidden="true">${esc(m.avatar || "")}</i><b>${SKIN.name(m)}${i === r.you ? " (du)" : ""}</b><em>${c === "bot" ? "Computer" : c === "wait" ? "Warten" : "überlegt …"}</em></span>`;
      }).filter(Boolean);
      $("#leaveVoteTally").innerHTML = chips.join("");
      const mine = votes[r.you];
      $("#leaveVoteBot").classList.toggle("chosen", mine === "bot");
      $("#leaveVoteWait").classList.toggle("chosen", mine === "wait");
      $("#leaveVoteBot").setAttribute("aria-pressed", String(mine === "bot")); $("#leaveVoteWait").setAttribute("aria-pressed", String(mine === "wait"));
      el.hidden = false;
      paintLvTime();
      if (!lvTick) lvTick = setInterval(paintLvTime, 250);
    }
    $("#leaveVoteBot").addEventListener("click", () => send({ t: "leaveVote", choice: "bot" }));
    $("#leaveVoteWait").addEventListener("click", () => send({ t: "leaveVote", choice: "wait" }));

    // waiting room buttons
    $("#readyBtn").addEventListener("click", () => {
      const r = R(), me = r && r.members[r.you];
      if (me) send({ t: "ready", on: !me.ready });
    });
    $("#watchBtn").addEventListener("click", () => { app.watching(true); app.render(); });
    $("#startOnline").addEventListener("click", () => send({ t: "start" }));
    $("#leaveLobby").addEventListener("click", leaveRoom);
    // host closes the room for everyone; tap twice, like the menu actions
    let closeArm = null;
    $("#closeLobby").addEventListener("click", (e) => {
      const b = e.currentTarget, reset = () => { closeArm = null; b.classList.remove("btn-danger"); };
      if (closeArm) { clearTimeout(closeArm); reset(); send({ t: "close" }); return; }
      b.classList.add("btn-danger"); app.toast("Nochmal tippen, dann geht es für alle zurück zur Party.");
      closeArm = setTimeout(reset, 3500);
    });
    // invite sheet: QR code of the party link, below it the button for the system share menu
    const partyLink = () => startUrl(`?party=${R().party}`);
    function shareSheet() {
      const r = R(); if (!r || !r.party) return;
      let o = $("#shareSheet");
      if (!o) {
        o = document.createElement("div"); o.className = "overlay"; o.id = "shareSheet"; o.hidden = true;
        o.innerHTML = `<div class="sheet sharesheet" role="dialog" aria-modal="true" aria-labelledby="shareTitle"><h2 id="shareTitle">Zur Party einladen</h2>` +
          `<div class="qr big" id="shareQr" hidden></div><div class="sharecode" id="shareCode" aria-label="Party-Code"></div>` +
          `<p class="hint">Scannt den QR-Code oder öffnet den Link.</p><div class="stbans" id="shareBans"></div>` +
          `<button class="btn btn-primary btn-block" id="shareGo" type="button"></button><button class="btn btn-ghost btn-block" id="shareClose" type="button">Schließen</button></div>`;
        document.body.appendChild(o);
        const close = () => { o.hidden = true; };
        o.addEventListener("click", (e) => { if (e.target === o) close(); });
        $("#shareClose").addEventListener("click", close);
        document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !o.hidden) { close(); e.stopPropagation(); } }, true);
        $("#shareGo").addEventListener("click", async () => {
          const url = partyLink(), code = R().party;
          if (navigator.share) { navigator.share({ title: "Spieleabend", text: `Komm in meine Spieleabend-Party! Code: ${code}`, url }).catch(() => {}); return; }
          app.toast(await window.Spieleabend.copy(url) ? "Link kopiert." : "Kopieren geht hier nicht.");
        });
      }
      const url = partyLink();
      $("#shareCode").textContent = r.party;
      $("#shareGo").innerHTML = navigator.share ? `${ICONS.share}<span>Teilen</span>` : "<span>Link kopieren</span>";
      drawQr($("#shareQr"), url);
      paintBans();
      o.hidden = false;
    }
    // the host sees who is banned from this party and can let them back in
    function paintBans() {
      const box = $("#shareBans"), r = R(); if (!box) return;
      box.innerHTML = r && r.bans && r.bans.length ? r.bans.map((n) => `<div><span>${esc(n)} ist gebannt</span><button class="stlink" type="button" data-unban="${esc(n)}">Aufheben</button></div>`).join("") : "";
    }
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-unban]"); if (b) { send({ t: "unban", name: b.dataset.unban }); b.disabled = true; } });
    $("#inviteBtn").addEventListener("click", shareSheet);
    $("#addBot").addEventListener("click", () => send({ t: "bot" }));
    $("#sitBtn").addEventListener("click", () => send({ t: "sit" }));
    $("#lessBot").addEventListener("click", () => {
      const r = R(); if (!r) return;
      for (let i = r.members.length - 1; i >= 0; i--) if (r.members[i].bot && !r.members[i].standIn) return void send({ t: "unbot", i });
    });

    // ---------- settings sheet: design, sound, accessibility ----------
    (function settings() {
      const P = window.Spieleabend.profile;
      const K = window.Spieleabend;
      const syncPrefs = () => {
        $("#calmOn").checked = K.calm(); $("#contrastOn").checked = K.pref("contrast", false); $("#cbOn").checked = K.pref("cb", false);
        $("#notifyOn").checked = K.pref("notify", false) && "Notification" in window && Notification.permission === "granted";
        $("#hapticOn").checked = K.pref("haptic", K.sounds ? K.sounds.isOn() : true);
        $("#fsBtn").textContent = document.fullscreenElement ? "Vollbild beenden" : "Vollbild";
      };
      // in the hub's frame with sidebars the settings live in the hub's right sidebar, not in a window of their own
      function paintWon() {
        const l = window.Spieleabend.gameLooks ? window.Spieleabend.gameLooks() : { list: [], cur: "" };
        $("#lookWon").hidden = !l.list.length;
        $("#lookWonList").innerHTML = [["", "Standard"]].concat(l.list).map(([v, n]) => `<button type="button" data-won="${v}" aria-pressed="${v === l.cur}">${n}</button>`).join("");
      }
      const open = () => {
        if (inFrame && document.documentElement.classList.contains("in-sidebars") && !(K.gameLooks && K.gameLooks().list.length)) { tellHub({ ev: "settings" }); return; } // the sidebar does not know the designs won in this game
        syncPrefs(); paintWon(); $("#settings").hidden = false;
      };
      $("#calmOn").addEventListener("change", (e) => P.setPrefs({ motion: e.target.checked ? false : null }));
      $("#contrastOn").addEventListener("change", (e) => P.setPrefs({ contrast: e.target.checked }));
      $("#cbOn").addEventListener("change", (e) => P.setPrefs({ cb: e.target.checked }));
      if ("Notification" in window) $("#notifyRow").hidden = false;
      if (navigator.vibrate) { $("#hapticRow").hidden = false; $("#hapticOn").addEventListener("change", (e) => { P.setPrefs({ haptic: e.target.checked }); if (e.target.checked && K.sounds) K.sounds.buzz(60); }); }
      // two taps: all choices (design, sound, volume, motion, contrast, vibration, notifications) back to the start
      $("#prefsReset").addEventListener("click", (e) => {
        const b = e.currentTarget;
        if (!b.dataset.armed) {
          b.dataset.armed = "1"; b.textContent = "Sicher? Nochmal tippen";
          setTimeout(() => { if (b.isConnected && b.dataset.armed) { delete b.dataset.armed; b.textContent = b.dataset.label; } }, 3000);
          return;
        }
        P.setPrefs({ table: null, sound: true, vol: null, motion: null, contrast: null, cb: null, notify: null, haptic: null });
        location.reload();
      });
      $("#notifyOn").addEventListener("change", async (e) => {
        const box = e.target;
        if (!box.checked) { P.setPrefs({ notify: false }); return; }
        let perm = Notification.permission;
        if (perm === "default") { try { perm = await Notification.requestPermission(); } catch (err) { perm = "denied"; } }
        box.checked = perm === "granted";
        P.setPrefs({ notify: box.checked });
        if (!box.checked) app.toast("Benachrichtigungen sind im Browser blockiert. Erlaube sie in den Seiteneinstellungen.");
      });
      const fullscreen = () => {
        if (!document.fullscreenEnabled) return;
        (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => app.toast("Vollbild geht hier nicht."));
      };
      if (document.fullscreenEnabled) { $("#fsBtn").hidden = false; $("#fsBtn").addEventListener("click", fullscreen); document.addEventListener("fullscreenchange", syncPrefs); }
      if (matchMedia("(hover: hover) and (pointer: fine)").matches) $("#keysBtn").hidden = false;
      $("#keysBtn").addEventListener("click", () => { $("#settings").hidden = true; keysSheet(); });

      // ---------- keyboard: Alt plus a letter (the games use the plain letters), "?" for the list ----------
      function keysSheet() {
        let o = $("#keysSheet");
        if (!o) {
          o = document.createElement("div"); o.className = "overlay"; o.id = "keysSheet"; o.hidden = true;
          o.innerHTML = `<div class="sheet"><h2>Tastenkürzel</h2><dl class="keyslist">` +
            `<dt><kbd>Alt</kbd> + <kbd>M</kbd></dt><dd>Menü</dd><dt><kbd>Alt</kbd> + <kbd>O</kbd></dt><dd>Einstellungen</dd>` +
            `<dt><kbd>Alt</kbd> + <kbd>C</kbd></dt><dd>Chat (online)</dd><dt><kbd>Alt</kbd> + <kbd>K</kbd></dt><dd>Ton an oder aus</dd>` +
            `<dt><kbd>Alt</kbd> + <kbd>V</kbd></dt><dd>Vollbild</dd><dt><kbd>Alt</kbd> + <kbd>H</kbd> oder <kbd>?</kbd></dt><dd>Diese Liste</dd>` +
            `<dt><kbd>Esc</kbd></dt><dd>Schließt das offene Fenster</dd></dl>` +
            `<p class="hint">Welche Tasten das Spiel selbst kennt, steht in seinen Regeln.</p>` +
            `<button class="btn btn-primary btn-block" id="keysClose" type="button">Schließen</button></div>`;
          document.body.appendChild(o);
          const close = () => { o.hidden = true; };
          o.addEventListener("click", (e) => { if (e.target === o) close(); });
          $("#keysClose").addEventListener("click", close);
          document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !o.hidden) { close(); e.stopPropagation(); } }, true);
        }
        o.hidden = !o.hidden;
      }
      const usable = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
      const blocker = (id) => [...document.querySelectorAll(".overlay")].some((o) => !o.hidden && o.id !== "chat" && o.id !== id);
      document.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.isComposing) return;
        const typing = !!(e.target.closest && e.target.closest("input, textarea, select, [contenteditable]"));
        let run = null;
        if (e.altKey && !e.shiftKey) {
          run = {
            KeyM: () => { if (!$("#menu").hidden) $("#menuClose").click(); else if (usable($("#menuBtn")) && !blocker("menu")) $("#menuBtn").click(); },
            KeyO: () => { if (!$("#settings").hidden) $("#settingsClose").click(); else if (!blocker("settings")) (usable($("#setBtn")) ? $("#setBtn") : $("#setFab")).click(); },
            KeyC: () => { if (usable($("#chatBtn")) && !blocker("chat")) $("#chatBtn").click(); },
            KeyK: () => { const b = $("#soundOn"); b.checked = !b.checked; b.dispatchEvent(new Event("change", { bubbles: true })); app.toast(b.checked ? "Ton an" : "Ton aus"); },
            KeyV: fullscreen,
            KeyH: () => { if (!blocker("keysSheet")) keysSheet(); }
          }[e.code];
        } else if (e.key === "?" && !typing && !e.altKey) run = () => { if (!blocker("keysSheet")) keysSheet(); };
        if (!run) return;
        e.preventDefault(); e.stopImmediatePropagation();
        run();
      }, true);
      $("#setBtn").addEventListener("click", open);
      $("#setFab").addEventListener("click", open);
      $("#lookWonList").addEventListener("click", (e) => { const b = e.target.closest("[data-won]"); if (b) { window.Spieleabend.setLook(b.dataset.won); paintWon(); } });
      $("#settingsClose").addEventListener("click", () => { $("#settings").hidden = true; });
    })();

    // ---------- in-game menu ----------
    // a menu action with in-page two-step confirmation
    function armed(label, run) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn btn-ghost btn-block"; b.textContent = label;
      let t = null;
      b.addEventListener("click", () => {
        if (t) { clearTimeout(t); t = null; $("#menu").hidden = true; run(); return; }
        b.textContent = "Sicher? Nochmal tippen"; b.classList.add("btn-danger");
        t = setTimeout(() => { t = null; b.textContent = label; b.classList.remove("btn-danger"); }, 3500);
      });
      return b;
    }
    // alone at the table: the button that ends the game, whatever was played counts
    const endGame = (run) => armed("Jetzt beenden und werten", () => { const v = V(); run(); endEarly(v, false); });
    // the game ends before its end: XP for the part that was played, and how it stood
    function endEarly(v, online, closing) {
      if (!v || !app.early || !v.players) return;
      let e = null;
      try { e = app.early(v); } catch (x) { console.error(x); }
      if (!e) return;
      const me = online ? v.me : v.players.findIndex((p) => !p.bot), sc = (e.score || []).map((n) => (e.low ? -n : +n) || 0);
      const best = Math.max(...sc), lead = sc.filter((n) => n === best).length, ahead = me >= 0 && sc.length > 1 && lead < sc.length && sc[me] === best;
      const P = window.Spieleabend.profile;
      const info = me >= 0 ? P.early(app.id, v.rid, { part: e.part, won: ahead && lead === 1, draw: ahead && lead > 1, online }) : null;
      if (closing) { if (info) tellHub({ ev: "early", xp: info.xp }); return; } // the page goes away: the hub says it
      if (!sc.length || !(e.part > 0) || (me >= 0 && !info)) return; // nothing played yet, or it already had its result
      const order = sc.map((n, i) => i).sort((a, b) => sc[b] - sc[a]);
      let o = $("#earlyEnd");
      if (!o) {
        document.body.insertAdjacentHTML("beforeend", `<div class="overlay" id="earlyEnd" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="earlyTitle"><h2 id="earlyTitle">Endstand</h2><ol class="ranking" id="earlyList"></ol><button class="btn btn-primary btn-block" id="earlyOk" type="button">Fertig</button></div></div>`);
        o = $("#earlyEnd");
        $("#earlyOk").addEventListener("click", () => { o.hidden = true; });
      }
      $("#earlyList").innerHTML = order.map((i) => { const p = v.players[i];
        return `<li class="${sc[i] === best && lead < sc.length ? "win" : ""}"><span class="av">${esc(p.avatar || "")}</span><span class="nm">${esc(p.name)}</span><span class="w">${esc(e.show ? e.show(i) : e.score[i])}</span><span class="res">Platz ${1 + sc.filter((n) => n > sc[i]).length}</span></li>`; }).join("");
      o.hidden = false; $("#earlyOk").focus({ preventScroll: true });
    }
    function openMenu() {
      const v = V(), r = R(), mode = app.mode();
      $("#menuLog").innerHTML = v ? (v.log || []).slice().reverse().map((l) => `<li>${esc(l)}</li>`).join("") : "";
      app.menu.open(); // scores, the goal and house rules line, the look settings, ...
      const box = $("#menuActions"); box.innerHTML = "";
      const hb = $("#hostActions"); hb.innerHTML = ""; // host-only actions, folded away
      if (mode === "local") app.menu.local(box);
      else if (mode === "online" && r) {
        const host = r.you === r.host;
        if (r.members[r.you] && r.members[r.you].lobby) { // watching from the waiting room: no player actions
          const b = document.createElement("button");
          b.type = "button"; b.className = "btn btn-block"; b.textContent = "Zurück in den Warteraum";
          b.addEventListener("click", () => { app.watching(false); $("#menu").hidden = true; app.render(); });
          box.append(b);
        } else {
          if (host && v && app.menu.skip(v)) hb.append(armed(`${v.players[turnOf(v)].name} überspringen`, () => send({ t: "act", a: { t: "skip" } })));
          if (app.menu.player) app.menu.player(box);
          if (host && v) r.members.forEach((m, i) => {
            if (!m.bot && !m.online && !m.lobby && i < v.players.length && !(r.leaveVote && r.leaveVote.seat === i))
              hb.append(armed(`🤖 Computer spielt für ${m.name}`, () => send({ t: "standIn", seat: i })));
          });
          if (host && v) box.append(armed("Jetzt beenden und werten", () => send({ t: "end" })));
        }
        if (host && !r.party) hb.append(armed("Raum für alle schließen", () => send({ t: "close" }))); // in a party "Verlassen" does that
      }
      if (mode === "online" && r && r.party && r.you !== r.host) {
        const a = document.createElement("a");
        a.className = "btn btn-block"; a.textContent = "Zurück zur Party"; a.href = partyHref();
        box.append(a);
      }
      $("#hostBox").hidden = !hb.children.length;
      $("#hostBox details").open = !!(r && r.members.some((m) => !m.bot && !m.online)); // someone dropped out: show what the host can do
      $("#menuLeave").hidden = mode !== "online";
      paintRoomInfo();
      if (mode === "online" && ws && ws.readyState === 1) { pingAt = Date.now(); ws.send('{"t":"ping"}'); }
      $("#menu").hidden = false;
    }
    $("#menuBtn").addEventListener("click", openMenu);
    // ---------- interactive tutorial: tutorial.js and the game's tour.js are fetched only when someone asks for it ----------
    let tourReady = null;
    function startTutorial() {
      const meta = document.querySelector('meta[name$="-version"]'), v = meta ? "?v=" + meta.content : "";
      const css = (href) => new Promise((ok) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href + v; l.onload = l.onerror = ok; document.head.append(l); });
      const js = (src) => new Promise((ok, no) => { const e = document.createElement("script"); e.src = src + v; e.onload = ok; e.onerror = no; document.head.append(e); });
      if (!tourReady) tourReady = Promise.all([css("tutorial.css"), js("tutorial.js")]).then(() => js("tour.js")).catch((e) => { tourReady = null; throw e; });
      tourReady.then(() => Spieleabend.gameId).then((id) => { window.Tutorial.gameId = id || ""; return window.Tutorial.begin(); })
        .catch(() => app.toast("Das Tutorial lässt sich gerade nicht laden."));
    }
    $("#menuTour").addEventListener("click", () => { $("#menu").hidden = true; startTutorial(); });
    {
      $("#tourBtn").addEventListener("click", startTutorial);
      const tq = new URLSearchParams(location.search);
      if (tq.get("tutorial")) {
        tq.delete("tutorial"); history.replaceState(null, "", location.pathname + (tq.toString() ? `?${tq}` : ""));
        setTimeout(startTutorial, 700);
      }
    }
    // ?rules=1 (a link from the start page) opens the rules in a sheet of their own: the menu only exists once a game runs
    (function rulesSheet() {
      const q = new URLSearchParams(location.search);
      if (!q.get("rules") || !rulesHTML) return;
      q.delete("rules"); history.replaceState(null, "", location.pathname + (q.toString() ? `?${q}` : ""));
      const o = document.createElement("div");
      o.className = "overlay"; o.id = "rulesSheet";
      o.innerHTML = `<div class="sheet"><h2>${menu.dataset.rulesTitle || "Spielregeln"}</h2><div class="gamerules">${rulesHTML}</div>` +
        `<div class="menubar"><button class="btn btn-primary" type="button">Verstanden</button></div></div>`;
      o.addEventListener("click", (e) => { if (e.target === o || e.target.closest(".menubar button")) o.remove(); });
      document.body.append(o);
    })();
    // leave the room from the menu's bottom row: first tap turns it red, the second leaves
    let leaveArm = null;
    $("#menuLeave").addEventListener("click", () => {
      const b = $("#menuLeave");
      clearTimeout(leaveArm);
      if (b.classList.contains("btn-danger")) { b.classList.remove("btn-danger"); $("#menu").hidden = true; leaveRoom(); return; }
      b.classList.add("btn-danger"); app.toast(R() && R().party && R().you === R().host ? "Nochmal tippen, dann geht es für alle zurück zur Party." : "Nochmal tippen, dann verlässt du den Raum.");
      leaveArm = setTimeout(() => b.classList.remove("btn-danger"), 3500);
    });
    $("#menuClose").addEventListener("click", () => { $("#menu").hidden = true; });

    // ---------- room info at the top of the menu: code, link, spectators, connection ----------
    function paintRoomInfo() {
      const r = R(), box = $("#roomInfo");
      if (!r || app.mode() !== "online" || !r.code) { box.hidden = true; return; }
      const seen = r.watchers || [];
      box.innerHTML = `<span>${r.party ? "Party" : "Raum"}</span><span class="rc">${esc(r.party || r.code)}</span><button type="button" data-copy>Link kopieren</button>` +
        `<span class="meta">${seen.length ? `Zuschauer: ${seen.map(esc).join(", ")} · ` : ""}Verbindung: <span class="ping">${rtt ? `${rtt} ms` : "…"}</span></span>`;
      box.hidden = false;
    }
    $("#roomInfo").addEventListener("click", async (e) => {
      if (!e.target.closest("[data-copy]")) return;
      const url = R().party ? partyLink() : `${location.origin}${location.pathname}?r=${R().code}`;
      app.toast(await window.Spieleabend.copy(url) ? "Link kopiert." : "Kopieren geht hier nicht.");
    });

    // ---------- a new version of the game was deployed while this page was open ----------
    (function updateWatch() {
      const meta = document.querySelector('meta[name$="-version"]');
      if (!meta || !/^https?:$/.test(location.protocol)) return;
      let shown = false, dismissed = false, last = 0;
      async function check() {
        if (shown || dismissed || document.visibilityState !== "visible" || Date.now() - last < 60000) return;
        last = Date.now();
        try {
          const j = await (await fetch("info", { cache: "no-store" })).json();
          if (!j || !j.version || j.version === meta.content) return;
          shown = true;
          document.body.insertAdjacentHTML("beforeend", `<div id="updateBar" role="status"><span>Neue Version verfügbar</span><button type="button" data-reload>Jetzt laden</button><button type="button" class="x" data-close aria-label="Später">✕</button></div>`);
          $("#updateBar").addEventListener("click", (e) => {
            if (e.target.closest("[data-reload]")) location.reload();
            else if (e.target.closest("[data-close]")) { dismissed = true; $("#updateBar").remove(); }
          });
        } catch (err) {}
      }
      document.addEventListener("visibilitychange", check);
      setInterval(check, 5 * 60000);
      setTimeout(check, 30000);
    })();

    // ---------- boot: is there a game server behind this address, and was I sent a room code (?r=) ----------
    // Ask twice over HTTP (some ad blockers eat such requests), then simply try the WebSocket.
    // path: the game's own /xxx-server answer, flag: the key that answer carries ({uno: true, ...})
    async function getJson(path, flag, ms) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
      try {
        const r = await fetch(path.replace(/^\//, ""), { cache: "no-store", signal: ctl.signal });
        const j = await r.json();
        return j && j[flag] ? j : null;
      } catch (e) { return null; } finally { clearTimeout(t); }
    }
    function probeSocket(ms) {
      return new Promise((res) => {
        let w;
        try { w = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + location.pathname.replace(/[^/]*$/, "") + "ws"); } catch (e) { return res(false); }
        const t = setTimeout(() => { w.close(); res(false); }, ms);
        w.onopen = () => { clearTimeout(t); w.close(); res(true); };
        w.onerror = () => { clearTimeout(t); res(false); };
      });
    }
    async function detectServer(path, flag) {
      if (!/^https?:$/.test(location.protocol)) return null;
      return (await getJson(path, flag, 6000)) || (await getJson("info", flag, 4000)) || ((await probeSocket(6000)) ? {} : null);
    }
    function roomCode() {
      const code = new URLSearchParams(location.search).get("r");
      return code;
    }

    return { look: (seat) => { const r = R(); return r && r.members[seat] && r.members[seat].look || null; }, send, resume, update, renderLobby, roundEndFooter, armed, endGame, detectServer, roomCode };
  };
})();
