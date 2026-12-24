// Wizard UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.WizardGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS) {
    let tried = false;
    try { tried = sessionStorage.getItem("wizard.reloaded") === "1"; sessionStorage.setItem("wizard.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("wizard.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const K = { local: "wizard.v1", online: "wizard.online", me: "wizard.me", sound: "wizard.sound", avatar: "wizard.avatar", look: "wizard.look", opp: "wizard.opp" };
  const store = Spieleabend.store;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Kartengröße" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, check]; alone they are remembered in this browser, online the host picks them
  const list = (o) => Object.entries(o).map(([v, name]) => [+v, name]);
  const SETS = [["rounds", list(G.ROUNDS), G.normRounds], ["rule", list(G.RULES), G.normRule], ["time", list(G.TIMES), G.normTime], ["level", list(G.LEVELS).sort((x, y) => (x[0] || 9) - (y[0] || 9)), G.normLevel]]; // "Zufällig" (0) last
  const conf = {};
  for (const [k, , norm] of SETS) conf[k] = norm(store.get("wizard." + k));

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // game over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  let confettiFor = null;
  const webHost = /^https?:$/.test(location.protocol);
  if (!store.get(K.opp)) store.set(K.opp, 3);
  const HOME = window.HomeUI({ key: K.opp, min: G.MIN_PLAYERS - 1, max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });

  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const { toast, confetti, showBubble } = Spieleabend;
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } }; // unchanged parts keep their elements (and their animations)

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      card: () => { noise(0, 0.07, 0.2, 2600); tone(560, 0, 0.06, "triangle", 0.1, 400); },
      deal: () => { for (let i = 0; i < 7; i++) noise(i * 0.08, 0.05, 0.15, 2600 + (i % 3) * 300); },
      flip: () => { noise(0, 0.09, 0.2, 3000); tone(440, 0.04, 0.16, "triangle", 0.12, 660); },
      bid: () => { tone(560, 0, 0.07, "triangle", 0.12); tone(740, 0.07, 0.09, "triangle", 0.1); },
      magic: () => [880, 1175, 1568, 2093].forEach((f, i) => tone(f, i * 0.06, 0.22, "sine", 0.09)),
      take: () => { tone(392, 0, 0.09, "triangle", 0.13); tone(523, 0.09, 0.16, "triangle", 0.13); },
      hit: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.2, "triangle", 0.14)),
      miss: () => { tone(330, 0, 0.18, "sine", 0.1, 220); tone(220, 0.18, 0.34, "sine", 0.1, 150); },
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.3, "triangle", 0.15)),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); }
    })
  });

  // ---------- cards: every suit has its own sign as well as its colour ----------
  const svg = (d, cls = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ""}>${d}</svg>`;
  const SIGN = [
    svg('<path d="M12 1.5c1 4.2 6.5 6.3 6.5 12.3a6.5 6.5 0 0 1-13 0c0-3 1.9-4.3 2.2-7.3 1.9 1 2.9 2.3 3 4.2 1.4-2.3 2-5.5 1.3-9.2z"/>'),
    svg('<path d="M12 2l3 6.6 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.2l1.5-7L2 9.4l7-.8z"/>'),
    svg('<path d="M3.5 21C3 10 9 4 21 3c.5 11-5 17.5-13.5 16.2C9 15 12 12 15.5 9.5 9.5 11.5 5.5 15 3.5 21z"/>'),
    svg('<path d="M12 1.8c4.3 5.9 7 9 7 12.9a7 7 0 0 1-14 0c0-3.9 2.7-7 7-12.900z"/>')
  ];
  const HAT = svg('<path fill="#ffd34f" d="M12.8 0c1.2 1.6 2.7 5.4 4.7 14H6.200C7.6 8.6 9.6 3 12.8 0zM1 16.500c5-3 17-3 22 0-1 3.6-21 3.6-22 0z"/><path fill="#e0393e" d="M5.8 14c4 1.5 8 1.5 11.8 0l.4 2c-4 1.5-9 1.5-12.6 0z"/>', "big");
  const CAP = svg('<path fill="#e0393e" d="M12 4L8 17H4L1.5 7z"/><path fill="#2f6fdd" d="M12 4l4 13h4l2.5-10z"/><path fill="#2fa35b" d="M12 3l4.5 14h-9z"/><path fill="#f2c230" d="M4 17h16v3.500H4z"/><g fill="#f2c230"><circle cx="1.9" cy="6.8" r="1.9"/><circle cx="22.1" cy="6.8" r="1.9"/><circle cx="12" cy="2.6" r="2"/></g>', "big");
  const BACK = '<span class="card back"></span>';
  function cardHTML(c, cls = "", tag = "span") {
    const s = G.suitOf(c), w = G.isWizard(c), j = G.isJester(c), corner = w ? "Z" : j ? "N" : G.rankOf(c) + SIGN[s];
    return `<${tag}${tag === "button" ? ' type="button"' : ""} class="card ${w ? "zz" : j ? "nn" : "q" + s}${cls ? " " + cls : ""}" data-id="${c}" aria-label="${G.cardName(c)}"><span class="tl">${corner}</span>${w ? HAT : j ? CAP : `<b>${G.rankOf(c)}</b>`}</${tag}>`;
  }
  const rectOr = (el) => (el ? Cards.rectOf(el) : null);
  const plateOf = (pi) => (V && pi === V.me ? $("#mePlate") : $(`#seats .plate[data-seat="${pi}"]`));
  // a small card at a player's plate: where their cards come from and go to
  const atPlate = (pi) => { const el = plateOf(pi); if (!el) return null; const r = el.getBoundingClientRect(), w = 26, h = 38, left = r.left + r.width / 2 - w / 2, top = r.top + r.height / 2 - h / 2; return { left, top, width: w, height: h, right: left + w, bottom: top + h }; };
  const fl = Cards.flights({
    resolve(d) {
      const el = d.k === "trick" ? $(`#trick [data-place="${d.pi}"] .card`) : d.k === "hand" ? $(`#hand [data-id="${d.id}"]`) : $("#trumpBox .slot .card:not(.back)");
      return el ? { rect: Cards.rectOf(el), hide: el } : null;
    },
    off: () => $("#game").hidden
  });

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  let myFrom = null; // where I let go of a dragged card
  const fresh = new Set(); // seats whose number just changed
  let dealT = 0; // while the cards are dealt nobody can act yet
  const dealing = () => performance.now() < dealT;
  function handleEvents(events, v) {
    if (!v) return;
    const nm = (pi) => (pi === v.me ? "Du" : v.players[pi].name);
    for (const ev of events || []) {
      if (ev.t === "deal") {
        sel = null; sfx("deal");
        if (Cards.reduced()) continue;
        const n = v.players.length, step = Math.min(90, 1100 / v.hand.length || 90);
        dealT = performance.now() + 900 + Math.min(v.round * n * 45, 1500);
        setTimeout(() => { if (V) render(); }, dealT - performance.now() + 20);
        const from = () => rectOr($("#trumpBox .slot")) || { left: innerWidth / 2 - 20, top: innerHeight / 2 - 29, width: 40, height: 58 };
        const src = from();
        sorted(v.hand).forEach((id, i) => fl.add({ src, dst: { k: "hand", id }, html: BACK, flipTo: cardHTML(id), delay: 150 + i * step, dur: 420 }));
        setTimeout(() => { // the others get theirs face down
          if (!V || $("#game").hidden) return;
          V.players.forEach((p, i) => { if (i !== V.me) for (let k = 0; k < Math.min(3, V.round); k++) Cards.fly({ rect: from(), to: atPlate(i), html: BACK, delay: k * 110 + i * 40, dur: 420 }); });
        }, 120);
        if (v.card != null) { fl.add({ src, dst: { k: "trump" }, html: BACK, flipTo: cardHTML(v.card), delay: 800, dur: 520 }); setTimeout(() => sfx(G.isWizard(v.card) ? "magic" : "flip"), 900); }
      }
      else if (ev.t === "trump") { toast(`${nm(ev.pi)} ${ev.pi === v.me ? "wählst" : "wählt"} ${G.SUITS[ev.suit]} als Trumpf.`); sfx("magic"); fresh.add("trump"); }
      else if (ev.t === "bid") { fresh.add(ev.pi); sfx("bid"); }
      else if (ev.t === "play") {
        const src = (ev.pi === v.me && (myFrom || rectOr($(`#hand [data-id="${ev.id}"]`)))) || atPlate(ev.pi);
        myFrom = null;
        fl.add({ src, dst: { k: "trick", pi: ev.pi }, html: ev.pi === v.me ? cardHTML(ev.id) : BACK, flipTo: ev.pi === v.me ? null : cardHTML(ev.id), delay: 0, dur: 420 });
        sfx("card"); if (G.isWizard(ev.id)) setTimeout(() => sfx("magic"), 260);
      }
      else if (ev.t === "taken") { fresh.add(ev.pi); setTimeout(() => { sfx("take"); if (ev.pi === v.me) buzz(30); }, 520); }
      else if (ev.t === "collect") {
        const to = atPlate(ev.pi);
        if (to) $$("#trick .hole .card").forEach((el, i) => Cards.fly({ rect: Cards.rectOf(el), to, html: el.outerHTML, delay: i * 40, dur: 420 }));
      }
      else if (ev.t === "score") { const m = v.me >= 0 ? ev.pts[v.me] : 1; setTimeout(() => sfx(m > 0 ? "hit" : "miss"), 450); }
      else if (ev.t === "ready") { if (ev.pi !== v.me) sfx("pop"); }
      else if (ev.t === "timeout") toast(ev.pi === v.me ? "Zeit abgelaufen, der Computer hat für dich gespielt." : `${nm(ev.pi)}: Zeit abgelaufen.`);
      else if (ev.t === "skip") toast(ev.pi === v.me ? "Du wurdest übersprungen." : `${nm(ev.pi)} wird übersprungen.`);
      else if (ev.t === "end") setTimeout(() => sfx(v.me < 0 || ev.winners.includes(v.me) ? "win" : "miss"), 500);
    }
  }
  function tidy() { fl.clear(); dealT = 0; fresh.clear(); sel = null; $("#pad").hidden = true; }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, 0, a); // alone, the person is seat 0
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      handleEvents(res.events, G.view(L, 0));
      store.set(K.local, L);
      render();
      scheduleBot();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // single player: the computers and the clock run in the browser (online the server does both)
  let botT = null, botKey = null;
  const held = () => !$("#menu").hidden || !!(window.Tutorial && Tutorial.held());
  function scheduleBot() {
    const p = mode === "local" && L ? G.botPlan(L) : null;
    if (!p) { clearTimeout(botT); botT = null; botKey = null; return; }
    if (p.key === botKey && botT) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botT = null;
      if (mode !== "local" || !L) return;
      if (held()) { botKey = null; scheduleBot(); return; } // paused while the menu or an explaining card of the tutorial is open
      const a = G.botMove(L, p.pi), res = a ? G.act(L, p.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, 0)); store.set(K.local, L); render(); }
      botKey = null;
      scheduleBot();
    }, p.delay);
  }
  function stopLocal() { clearTimeout(botT); botT = null; botKey = null; store.del(K.local); L = null; mode = null; }
  setInterval(() => {
    if (mode !== "local" || !L) return;
    if (held()) { if (L.until) L.until += 200; return; } // the clock waits too
    const ev = G.tick(L);
    if (ev.length) { handleEvents(ev, G.view(L, 0)); store.set(K.local, L); render(); }
    scheduleBot();
  }, 200);

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }
  function render() {
    if (mode === "local" && L) {
      V = G.view(L, 0);
      showScreen("game"); renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { V = null; tidy(); showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null; tidy();
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }
  const awayOf = (i) => { const m = mode === "online" && R ? R.members[i] : null; return !!m && !m.online; };

  // ---------- my hand: by suit, trump last, wizards and jesters at the ends ----------
  let sel = null; // the card that was lifted by the first tap
  const sorted = (h) => { const key = (c) => (G.isJester(c) ? -1 : G.isWizard(c) ? 999 : (V && V.trump === G.suitOf(c) ? 500 : G.suitOf(c) * 100) + G.rankOf(c)); return h.slice().sort((a, b) => key(a) - key(b)); };
  const myTurn = () => !!V && V.me >= 0 && V.cur === V.me && !dealing();
  const canPlay = () => myTurn() && V.phase === "play";
  function renderHand() {
    const box = $("#hand"), cards = V.me < 0 ? [] : sorted(V.hand);
    box.hidden = V.me < 0;
    box.classList.toggle("turn", canPlay());
    if (sel != null && !cards.includes(sel)) sel = null;
    const wide = matchMedia("(min-width:900px) and (min-height:600px)").matches, two = cards.length > (wide ? 14 : matchMedia("(orientation:landscape)").matches ? 99 : 9);
    const rows = two ? [cards.slice(0, Math.ceil(cards.length / 2)), cards.slice(Math.ceil(cards.length / 2))] : [cards];
    put(box, rows.map((r) => `<div class="hrow">${r.map((c) => cardHTML(c, (canPlay() && !V.legal.includes(c) ? "no" : "") + (c === sel ? " sel" : ""), "button")).join("")}</div>`).join(""));
    // as much overlap as the width asks for
    const cw = parseFloat(getComputedStyle(box).getPropertyValue("--hcw")) || (box.querySelector(".card") || { offsetWidth: 60 }).offsetWidth, el = box.querySelector(".card"), w = el ? el.offsetWidth : cw;
    const most = Math.max(...rows.map((r) => r.length));
    box.style.setProperty("--st", `${most > 1 ? Math.min(w + 6, (box.clientWidth - 4 - w) / (most - 1)) : w}px`);
  }

  function pill(i, cls = "") {
    const p = V.players[i];
    if (p.bid == null) return `<span class="bidpill none">0</span>`;
    const state = V.phase === "bid" || V.phase === "trump" ? "" : p.tricks === p.bid ? " hit" : p.tricks > p.bid ? " off" : "";
    return `<span class="bidpill${state}${fresh.has(i) ? " new" : ""}${cls}" title="${p.tricks} von ${p.bid} angesagten Stichen">${V.phase === "bid" ? p.bid : `${p.tricks}/${p.bid}`}</span>`;
  }
  const plateCls = (i) => `plate${V.cur === i && !dealing() ? " active" : ""}${awayOf(i) ? " away" : ""}`;
  const short = (p) => (p.bot ? p.name.split(" ").pop() : p.name); // computers go by the last word of their name, as in the waiting room
  const plateHTML = (i) => { const p = V.players[i]; return `<span class="pav" aria-hidden="true">${p.avatar}</span><span class="pinfo"><span class="pname">${esc(short(p))}</span><span class="pscore">${p.score}</span></span>${pill(i)}`; };

  let clockKey = null, lowT = null, lastTurn = null;
  function renderClock() {
    const bar = $("#clock"), on = V.total > 0 && V.left > 0, key = `${V.rid}:${V.round}:${V.phase}:${V.turn}`;
    bar.classList.toggle("off", !on);
    if (key === clockKey) return;
    clockKey = key; bar.classList.remove("low"); clearTimeout(lowT);
    const i = bar.firstElementChild;
    i.getAnimations().forEach((a) => a.cancel());
    if (!on) return;
    i.animate([{ transform: `scaleX(${Math.min(1, V.left / V.total)})` }, { transform: "scaleX(0)" }], { duration: V.left, fill: "forwards" });
    lowT = setTimeout(() => { if (clockKey !== key || !V) return; bar.classList.add("low"); if (myTurn()) sfx("tick"); }, Math.max(0, V.left - 6000));
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    if (dnd.defer()) return; // a card is under the finger: draw later (onEnd)
    const over = V.phase === "roundEnd", n = V.players.length, me = V.me >= 0 ? V.players[V.me] : null, turn = myTurn();
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b>/${V.rounds}`;

    const seats = V.players.map((_, k) => (Math.max(0, V.me) + k) % n).filter((i) => i !== V.me), box = $("#seats");
    if (box.dataset.k !== seats.join()) { box.dataset.k = seats.join(); box.innerHTML = seats.map((i) => `<div class="plate" data-seat="${i}"></div>`).join(""); }
    seats.forEach((i, j) => { const el = box.children[j]; if (el.className !== plateCls(i)) el.className = plateCls(i); put(el, plateHTML(i)); });
    $("#mePlate").hidden = !me;
    if (me) { $("#mePlate").dataset.seat = V.me; $("#mePlate").className = plateCls(V.me); put($("#mePlate"), plateHTML(V.me)); }

    // the middle: trump, how much was said, and the trick or a question or the points
    const name = V.trump >= 0 ? G.SUITS[V.trump] : V.phase === "trump" ? "Trumpf?" : "kein Trumpf";
    put($("#trumpBox"), `${V.card != null ? `<div class="slot">${BACK}${cardHTML(V.card)}</div>` : ""}<span class="tl2${V.trump >= 0 ? " q" + V.trump : ""}">${V.trump >= 0 ? SIGN[V.trump] : ""}${name}</span>`);
    const said = V.players.reduce((s, p) => s + (p.bid || 0), 0);
    put($("#said"), V.phase === "trump" || !V.players.some((p) => p.bid != null) ? "" : `<b>${said}/${V.round}</b>angesagt`);
    const asks = turn && (V.phase === "bid" || V.phase === "trump"), score = V.phase === "score";
    $("#trumpBox").hidden = $("#said").hidden = score; $("#trick").hidden = asks || score; $("#ask").hidden = !asks; $("#roundScore").hidden = !score;
    const order = Array.from({ length: n }, (_, k) => (V.leader + k) % n);
    put($("#trick"), V.phase === "play" || V.phase === "trick" ? order.map((i) => {
      const t = V.trick.find((x) => x.pi === i);
      return `<div class="place${V.phase === "play" && V.cur === i ? " now" : ""}${V.taker === i ? " won" : ""}" data-place="${i}"><div class="hole">${t ? cardHTML(t.id) : ""}</div><span class="tn">${i === V.me ? "Du" : esc(short(V.players[i]))}</span></div>`;
    }).join("") : "");
    if (asks) put($("#ask"), V.phase === "trump"
      ? `<h3>Welche Farbe wird Trumpf?</h3><div class="nums suits">${G.SUITS.map((s, i) => `<button type="button" class="q${i}" data-suit="${i}">${SIGN[i]}${s}</button>`).join("")}</div>`
      : `<h3>Wie viele Stiche machst du?</h3><div class="nums${V.round > 9 ? " many" : ""}">${Array.from({ length: V.round + 1 }, (_, i) => `<button type="button" data-bid="${i}"${i === V.no ? ' disabled title="Zusammen dürfen die Ansagen nicht aufgehen"' : ""}>${i}</button>`).join("")}</div>`);
    if (score) put($("#roundScore"), `<h3>Runde ${V.round}</h3>` + V.players.map((p, i) => [p, i]).sort((a, b) => b[0].score - a[0].score).map(([p, i]) => {
      const [b, t, pts] = p.hist[p.hist.length - 1];
      return `<div class="sline" data-seat="${i}"><span class="pav" aria-hidden="true">${p.avatar}</span><span class="pname">${esc(p.name)}</span><span class="bt">${t}/${b}</span><span class="pt${pts > 0 ? " good" : ""}">${pts > 0 ? "+" : "−"}${Math.abs(pts)}</span><span class="to">${p.score}</span></div>`;
    }).join("") + (me ? `<button class="btn btn-primary btn-block" id="goBtn" type="button"${me.ready ? " disabled" : ""}>${me.ready ? "Warte auf die anderen" : "Nächste Runde"}</button>` : ""));
    fresh.clear();

    renderHand(); renderClock(); renderSay(me, turn, over);
    if (!$("#pad").hidden) renderPad();
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online";

    const key = `${V.rid}:${V.turn}`;
    Spieleabend.mine(turn);
    if (turn && lastTurn !== key) { sfx("turn"); buzz([40, 60, 40]); lastTurn = key; }

    $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`; // the game's own number first: the same key never comes twice
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (V.me < 0 || V.last.winners.includes(V.me)) setTimeout(() => confetti(), 700);
      }
    }
    fl.run(); // the cards handleEvents sent on their way fly now, onto the freshly drawn table
  }

  function renderSay(me, turn, over) {
    let who = "", hint = "";
    const lead = G.leadSuit(V.trick.map((x) => x.id));
    if (over) who = "Spiel vorbei";
    else if (dealing()) who = `${V.players[V.dealer].name} ${V.dealer === V.me ? "gibst" : "gibt"}`;
    else if (V.phase === "score") who = me ? (me.hist[me.hist.length - 1][2] > 0 ? "Genau getroffen!" : "Knapp daneben") : "Runde vorbei";
    else if (V.phase === "trick") who = `${V.taker === V.me ? "Du machst" : `${V.players[V.taker].name} macht`} den Stich`;
    else if (turn) {
      who = "Du bist dran";
      if (V.phase === "play") { const open = me.bid - me.tricks; hint = open > 0 ? `Du brauchst noch ${open === 1 ? "einen Stich" : `${open} Stiche`}.` : open === 0 ? "Jetzt keinen Stich mehr!" : "Das sind schon zu viele."; if (lead >= 0 && V.hand.some((c) => G.suitOf(c) === lead)) hint = `${G.SUITS[lead]} bedienen.`; }
    } else { who = `${V.players[V.cur].name} ${V.phase === "bid" ? "sagt an" : V.phase === "trump" ? "wählt den Trumpf" : "ist dran"}`; if (!me) hint = "Du schaust zu."; }
    $("#whoName").textContent = who; $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", turn);
  }

  // ---------- input ----------
  $("#mid").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    buzz(10);
    if (b.dataset.bid != null) doAct({ t: "bid", n: +b.dataset.bid });
    else if (b.dataset.suit != null) doAct({ t: "trump", suit: +b.dataset.suit });
    else if (b.id === "goBtn") doAct({ t: "ready" });
  });
  function whyNot(id) {
    if (!V || V.me < 0) return "";
    if (V.cur !== V.me || dealing()) return V.cur >= 0 ? `Warte, ${V.players[V.cur].name} ist dran.` : "Einen Moment noch.";
    if (V.phase === "bid") return "Sag zuerst an, wie viele Stiche du machst.";
    if (V.phase === "trump") return "Wähle zuerst den Trumpf.";
    return V.legal.includes(id) ? "" : `Du musst ${G.SUITS[G.leadSuit(V.trick.map((x) => x.id))]} bedienen.`;
  }
  function play(id, from) {
    const no = whyNot(id);
    if (no || !canPlay()) { if (no) toast(no); Spieleabend.flash($(`#hand [data-id="${id}"]`), "wobble", 500); return false; }
    myFrom = from || null; sel = null;
    const ok = doAct({ t: "play", id });
    if (!ok) myFrom = null;
    return ok;
  }
  // a mouse plays with one click; a finger lifts the card first, the second tap plays it (cards overlap on a phone)
  let touch = false;
  function tapCard(id) {
    if (!canPlay() || !V.legal.includes(id)) { sel = null; play(id); return; }
    if (touch && sel !== id && V.hand.length > 1) { sel = id; sfx("pop"); renderHand(); return; }
    play(id);
  }
  Cards.autoFlip("#hand", ".card");
  const dnd = Cards.dnd({
    root: "#hand", tilt: true, strip: ["no", "sel", "wobble"],
    grab(e) { touch = e.pointerType !== "mouse"; const c = e.target.closest(".card"); return c ? { el: c, id: +c.dataset.id } : null; },
    target: (under) => (under && under.closest("#arena") ? { el: $("#felt"), ok: canPlay() } : null),
    drop(s, t, rect) { return play(s.id, rect); },
    onEnd(dirty, s, info) { s.el.classList.remove("cd-dragging"); if (dirty || info.dropped) render(); },
    tap(e) { const c = e.target.closest(".card"); if (c) tapCard(+c.dataset.id); }
  });
  addEventListener("resize", () => { if (V && !$("#game").hidden) { $("#hand")._h = null; renderHand(); } });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#pad", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (open || !V || $("#game").hidden || !$("#roundEnd").hidden) return;
    if (/^\d$/.test(e.key) && myTurn() && V.phase === "bid" && +e.key <= V.round && +e.key !== V.no) doAct({ t: "bid", n: +e.key });
    else if (e.key.toLowerCase() === "p") togglePad();
    else if ((e.key === " " || e.key === "Enter") && !e.target.closest("button") && $("#goBtn") && V.phase === "score") { e.preventDefault(); $("#goBtn").click(); }
  });

  // ---------- the score pad: one column per player, one row per round ----------
  document.body.insertAdjacentHTML("beforeend", '<div class="overlay" id="pad" hidden><div class="sheet" role="dialog" aria-modal="true" aria-label="Punkteblock"><h2>Punkteblock</h2><div class="padwrap"><table class="pad" id="padTable"></table></div><button class="btn btn-block" id="padClose" type="button">Schließen</button></div></div>');
  function renderPad() {
    const rows = V.players[0].hist.length, sums = V.players.map(() => 0);
    let html = `<tr><th></th>${V.players.map((p) => `<th title="${esc(p.name)}"><i>${p.avatar}</i>${esc(p.name.split(" ").pop())}</th>`).join("")}</tr>`;
    for (let r = 0; r < rows; r++) html += `<tr><td>${r + 1}</td>${V.players.map((p, i) => { const [b, t, pts] = p.hist[r]; sums[i] += pts; return `<td class="${pts > 0 ? "hit" : ""}">${sums[i]}<small>${t}/${b}</small></td>`; }).join("")}</tr>`;
    put($("#padTable"), html + (rows ? "" : `<tr><td colspan="${V.players.length + 1}">Noch keine Runde gespielt.</td></tr>`));
  }
  function togglePad() { $("#pad").hidden = !$("#pad").hidden; if (V && !$("#pad").hidden) renderPad(); }
  $("#padBtn").addEventListener("click", togglePad);
  $("#pad").addEventListener("click", (e) => { if (e.target.id === "pad" || e.target.id === "padClose") $("#pad").hidden = true; });

  // ---------- result ----------
  function scoreList(box, winners) {
    box.innerHTML = V.players.map((p, i) => [p, i]).sort((a, b) => b[0].score - a[0].score).map(([p, i]) => {
      const hits = p.hist.filter(([b, t]) => b === t).length;
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${mode === "online" && i === V.me ? " (du)" : ""}<small>${p.hist.length ? `${hits} von ${p.hist.length} getroffen` : ""}</small></span><b>${p.score}</b></li>`;
    }).join("");
  }
  function renderRoundEnd() {
    const w = V.last.winners;
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = w.length > 1 ? `${w.map((i) => (i === V.me ? "Du" : V.players[i].name)).join(" und ")} gewinnen!` : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`}!`;
    $("#reText").textContent = `Nach ${V.round} Runden zählen die Punkte.`;
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: true, next: "Nochmal" });
  }
  function record(key) {
    const i = mode === "online" ? V.me : 0;
    if (i >= 0) profile.result("wizard", key, { won: V.last.winners.includes(i), online: mode === "online" });
  }
  const menuLine = () => `Runde ${V.round} von ${V.rounds}. ${V.rule ? "Die Ansagen dürfen zusammen nicht aufgehen." : ""}`;
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = (pi >= 0 && $$(`.plate[data-seat="${pi}"]`).find((x) => x.offsetParent)) || $("#dock");
    const b = document.createElement("span");
    b.className = "bubble" + (e.length > 3 ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b);
    setTimeout(() => b.remove(), 2800);
    sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-e]"); if (!b) return;
    $("#reactBar").hidden = true;
    wsSend({ t: "react", e: b.dataset.e });
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  // ---------- start screen, waiting room and menu: shared (home-ui.js, room-ui.js), plus this game's own parts ----------
  const segHTML = (items, cur) => items.map(([v, a, b]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}${b ? `<small>${b}</small>` : ""}</button>`).join("");
  function renderHome() {
    LOOK.render();
    for (const [k, items] of SETS) if ($(`#${k}Local`)) $(`#${k}Local`).innerHTML = segHTML(items, conf[k]);
    const s = store.get(K.local);
    HOME.resume(s && s.players ? `${s.players.map((p) => p.name).join(", ")} · Runde ${s.round}` : "");
    HOME.render();
  }
  const profile = Spieleabend.profile;
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined() { mode = "online"; wake(); },
      room(m) { R = m; mode = "online"; if (m.view) handleEvents(m.events, m.view); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() { if (V) render(); },
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS, minPlayers: G.MIN_PLAYERS,
    id: "wizard",
    // "Jetzt beenden und werten": how far the game is (0..1) and how it stands
    early: (V) => ({ part: (V.round - 1) / V.rounds, score: V.players.map((p) => p.score), show: (i) => V.players[i].score + " Punkte" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [k, items] of SETS) {
        const box = $(`#${k}Online`), key = R[k] + ":" + host;
        if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = segHTML(items, R[k]); for (const b of box.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? menuLine() : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { tidy(); L = G.newGame(L.players, L); peek = false; store.set(K.local, L); render(); scheduleBot(); }),
          UI.endGame(() => { stopLocal(); render(); })
        );
      },
      player() {},
      skip: (v) => v.cur >= 0 && v.cur !== v.me && !v.players[v.cur].bot
    }
  });
  function wsSend(m) { return UI.send(m); }

  for (const [k] of SETS) {
    $(`#${k}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [k]: +b.dataset.v }); });
    if ($(`#${k}Local`)) $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { conf[k] = +b.dataset.v; store.set("wizard." + k, conf[k]); renderHome(); } });
  }
  function startLocal(state) {
    L = state; mode = "local"; peek = false;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster();
    startLocal(G.newGame(names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar })), { ...conf, time: 0 })); // alone nobody has to hurry
  });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (s) startLocal(s); else render(); });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { stopLocal(); render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  // keep the screen on while playing (needs HTTPS; silently skipped otherwise)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && mode) wake(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && store.get(K.online) && !code) UI.resume();
  UI.detectServer("wizard-server", "wizard").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
