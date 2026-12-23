// Skyjo UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.SkyjoGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS) {
    let tried = false;
    try { tried = sessionStorage.getItem("skyjo.reloaded") === "1"; sessionStorage.setItem("skyjo.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("skyjo.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "skyjo.v1", online: "skyjo.online", me: "skyjo.me", target: "skyjo.target", level: "skyjo.level",
    sound: "skyjo.sound", stats: "skyjo.stats", avatar: "skyjo.avatar", look: "skyjo.look" };
  const store = Spieleabend.store;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });

  let myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const TARGETS = Object.entries(G.TARGETS).map(([v, name]) => [+v, name]);
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]);

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let pulse = null;       // { pi } whose cards just changed
  let selfSrc = null;     // where a card I dragged was let go (the flight starts there)
  let peek = false;       // round over, looking at the table
  let inflight = false;
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "skyjo.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let targetLocal = G.normTarget(store.get(K.target) || 100);
  let levelLocal = G.normLevel(store.get(K.level) || 2);
  let lastTurn = null, confettiFor = null;

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  // the human sits at index 0 when playing alone, online it is your seat
  const canPlay = () => !!V && V.phase === "play" && V.cur >= 0 && V.cur === V.me;
  const pname = (i) => (i === V.me ? "Du" : V.players[i].name);
  const { toast, confetti, showBubble } = Spieleabend;
  const $$ = (s) => [...document.querySelectorAll(s)];
  const { rectOf } = Cards;

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      flip: () => { noise(0, 0.06, 0.2, 2600); tone(620, 0, 0.06, "triangle", 0.08, 460); },
      place: () => { noise(0, 0.07, 0.22, 2400); tone(520, 0, 0.07, "triangle", 0.1, 380); },
      deal: () => { noise(0, 0.12, 0.16, 3200); tone(700, 0.02, 0.06, "sine", 0.06, 500); },
      shuffle: () => { for (let i = 0; i < 6; i++) noise(i * 0.06, 0.06, 0.16, 1800 + i * 200); },
      clear: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.18, "triangle", 0.13)),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- cards ----------
  const tone = (v) => (v < 0 ? "cn" : v === 0 ? "cz" : v <= 4 ? "cl" : v <= 8 ? "cm" : "ch");
  const cardHTML = (v, o = {}) => `<div class="card ${tone(v)}${o.cls ? " " + o.cls : ""}" data-n="${v}" data-v="${v}"${o.attrs ? " " + o.attrs : ""}><b>${v}</b></div>`;
  const backHTML = (o = {}) => `<div class="card back${o.cls ? " " + o.cls : ""}"${o.attrs ? " " + o.attrs : ""}></div>`;
  const goneHTML = (o = {}) => `<div class="card gone"${o.attrs ? " " + o.attrs : ""}></div>`;

  // one player's grid: 4 columns of 3 cards below each other (slot i = column * 3 + row)
  function gridHTML(p, o = {}) {
    let out = "";
    for (let c = 0; c < G.COLS; c++) {
      let col = "";
      for (let r = 0; r < G.ROWS; r++) {
        const i = c * G.ROWS + r, s = p.st[i], attrs = `data-i="${i}"`;
        const can = o.can && o.can(i, s) ? " can" : "";
        col += s === "x" ? goneHTML({ attrs }) : s === "u" ? cardHTML(p.cards[i], { cls: can.trim(), attrs }) : backHTML({ cls: can.trim(), attrs });
      }
      const out3 = [...p.st.slice(c * G.ROWS, c * G.ROWS + G.ROWS)].every((x) => x === "x"); // cleared: the other columns move together
      out += `<div class="col${out3 ? " out" + (o.fresh && o.fresh(c) ? " now" : "") : ""}">${col}</div>`;
    }
    return out;
  }

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  const slotEl = (pi, i) => (V && pi === V.me ? $(`#myGrid [data-i="${i}"]`) : $(`#opps [data-seat="${pi}"] [data-i="${i}"]`));
  const slotRect = (pi, i) => { const e = slotEl(pi, i); return e ? rectOf(e) : null; };
  const topCard = (sel) => { const l = $$(sel + " .card"); return l[l.length - 1] || null; };
  const rectOr = (el) => (el ? rectOf(el) : null);

  const fl = Cards.flights({
    resolve(d) {
      if (d.k === "held") { const e = topCard("#held"); return e ? { rect: rectOf(e), hide: e } : null; }
      if (d.k === "disc") { const e = topCard("#disc"); return e ? { rect: rectOf(e), hide: e } : null; }
      if (d.k === "slot") { const e = slotEl(d.pi, d.i); return e ? { rect: rectOf(e), hide: e } : null; }
      return null;
    },
    off: () => $("#game").hidden,
    onLand(f) {
      if (f.dst.k !== "slot") return;
      const e = f.dst.pi === V.me ? null : $(`#opps [data-seat="${f.dst.pi}"]`);
      if (e) { e.classList.remove("pulse"); void e.offsetWidth; e.classList.add("pulse"); }
    }
  });

  function handleEvents(events, v) {
    if (!v || !events || !events.length) return;
    const me = v.me, nm = (pi) => (pi === me ? "Du" : v.players[pi].name);
    let t = 0;
    const later = (fn, ms) => (ms > 0 ? setTimeout(fn, ms) : fn());
    for (const ev of events) {
      if (ev.t === "draw") {
        fl.add({ src: rectOr(topCard("#deck")), html: backHTML(), flipTo: cardHTML(ev.v), dst: { k: "held" }, delay: t, dur: 440 });
        later(() => sfx("deal"), t); t += 450;
      } else if (ev.t === "take") {
        fl.add({ src: rectOr(topCard("#disc")), html: cardHTML(ev.v), dst: { k: "held" }, delay: t, dur: 380 });
        later(() => sfx("place"), t); t += 400;
      } else if (ev.t === "swap") {
        const src = (ev.pi === me && selfSrc) || rectOr(topCard("#held"));
        selfSrc = null;
        fl.add({ src, html: cardHTML(ev.v), dst: { k: "slot", pi: ev.pi, i: ev.i }, delay: t, dur: 400 });
        fl.add({ src: slotRect(ev.pi, ev.i), html: ev.wasUp ? cardHTML(ev.old) : backHTML(), flipTo: ev.wasUp ? null : cardHTML(ev.old), dst: { k: "disc" }, delay: t, dur: 460 });
        pulse = { pi: ev.pi };
        later(() => sfx("place"), t); t += 440;
      } else if (ev.t === "discard") {
        const src = (ev.pi === me && selfSrc) || rectOr(topCard("#held"));
        selfSrc = null;
        fl.add({ src, html: cardHTML(ev.v), dst: { k: "disc" }, delay: t, dur: 400 });
        later(() => sfx("place"), t); t += 420;
      } else if (ev.t === "flip") {
        fl.add({ src: slotRect(ev.pi, ev.i), html: backHTML(), flipTo: cardHTML(ev.v), dst: { k: "slot", pi: ev.pi, i: ev.i }, delay: t, dur: 460 });
        pulse = { pi: ev.pi };
        later(() => sfx("flip"), t); t += ev.setup ? 120 : 440;
      } else if (ev.t === "clear") {
        for (let r = 0; r < G.ROWS; r++) fl.add({ src: slotRect(ev.pi, ev.col * G.ROWS + r), html: cardHTML(ev.v), dst: { k: "disc" }, delay: t + r * 110, dur: 520 });
        later(() => { sfx("clear"); buzz(30); }, t + 300);
        toast(`${nm(ev.pi)} ${ev.pi === me ? "räumst" : "räumt"} eine Spalte mit drei ${ev.v} ab!`);
        t += 560;
      } else if (ev.t === "reveal") {
        ev.cards.forEach(([i, val], k) => fl.add({ src: slotRect(ev.pi, i), html: backHTML(), flipTo: cardHTML(val), dst: { k: "slot", pi: ev.pi, i }, delay: t + k * 70, dur: 480 }));
        later(() => sfx("flip"), t);
        t += Math.min(600, ev.cards.length * 70);
      } else if (ev.t === "reshuffle") {
        toast("Der Ziehstapel ist leer und wird neu gemischt.");
        later(() => { const e = topCard("#deck"); if (e) Cards.shuffle(rectOf(e), { html: backHTML() }); sfx("shuffle"); }, t);
      } else if (ev.t === "last") {
        toast(`${nm(ev.pi)} ${ev.pi === me ? "hast" : "hat"} alle Karten offen. Jeder andere ist noch einmal dran!`);
      } else if (ev.t === "skip") {
        toast(ev.pi === me ? "Du wurdest übersprungen." : `${v.players[ev.pi].name} wird übersprungen.`);
      } else if (ev.t === "giveup") {
        toast(ev.pi === me ? "Du hast aufgegeben." : `${v.players[ev.pi].name} gibt auf.`);
      } else if (ev.t === "end") {
        setTimeout(() => sfx("win"), 700);
      }
    }
  }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, L.cur >= 0 ? L.cur : 0, a); // nobody is on turn at the round end ("next")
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
  function play(a) {
    if (!V || V.phase !== "play") return false;
    if (!canPlay()) { toast(V.me < 0 ? "Du schaust zu." : `Warte, ${V.players[V.cur].name} ist dran.`); return false; }
    if (inflight) return false;
    const p = V.players[V.me];
    if ((a.t === "draw" || a.t === "take") && V.step !== "pick") { toast("Du hast schon eine Karte."); sfx("bad"); return false; }
    if (a.t === "take" && !V.discN) return false;
    if (a.t === "swap" && (V.step !== "place" || p.st[a.i] === "x")) return false;
    if (a.t === "discard" && !(V.step === "place" && V.held && V.held.from === "deck")) { if (V.step === "place") toast("Die Karte vom Ablagestapel musst du ins Raster legen."); return false; }
    if (a.t === "flip" && ((V.step !== "flip" && V.step !== "setup") || p.st[a.i] !== "d")) {
      if (V.step === "place") toast("Tausche die Karte oder lege sie ab.");
      else if (V.step === "pick") toast("Nimm zuerst eine Karte vom Stapel.");
      else if (p.st[a.i] === "u") toast("Diese Karte ist schon offen.");
      return false;
    }
    if (mode === "online") { inflight = true; setTimeout(() => { inflight = false; }, 3000); }
    buzz(10);
    return doAct(a);
  }

  // the computer in single player (online the server moves it); the pause per step comes from the engine
  let botT = null;
  function scheduleBot() {
    clearTimeout(botT);
    const plan = mode === "local" && L ? G.botPlan(L) : null;
    if (!plan) return;
    botT = setTimeout(() => {
      if (mode !== "local" || !L || L.phase !== "play" || !L.players[L.cur].bot) return;
      if (!$("#menu").hidden || dnd.busy || (window.Tutorial && Tutorial.held())) { scheduleBot(); return; } // paused while the menu is open
      const pi = L.cur, a = G.botMove(L, pi);
      const res = a ? G.act(L, pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, 0)); store.set(K.local, L); render(); }
      scheduleBot();
    }, plan.delay);
  }

  // ---------- rendering ----------
  function showScreen(id) {
    for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id;
  }

  function render() {
    if (mode === "local" && L) {
      V = G.view(L, 0);
      showScreen("game");
      renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null;
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  // a column that was just cleared closes once, later renders show it closed
  let shut = new Set();
  const closing = (i) => (c) => { const k = `${V.rid}:${V.round}:${i}:${c}`; if (shut.has(k)) return false; shut.add(k); return true; };
  const anyTotal = () => V.players.some((p) => p.total);

  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const cls = ["plate", V.phase === "play" && V.cur === i ? "active" : "", away ? "away" : "", pulse && pulse.pi === i ? "pulse" : ""].join(" ");
    const tag = p.bot ? "" : away ? "offline" : i === V.me ? "du" : "";
    return `<div class="${cls}" data-seat="${i}"><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${V.ender === i ? "🏁 beendet" : tag || ""}</span></span>` +
      `<span class="pscore">${p.total}<small>/${V.target}</small></span></div>`;
  }

  function oppHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const cls = ["opp", V.phase === "play" && V.cur === i ? "active" : "", away ? "away" : "", pulse && pulse.pi === i ? "pulse" : ""].join(" ");
    return `<div class="${cls}" data-seat="${i}"><div class="oname"><i class="av-i" aria-hidden="true">${p.avatar}</i><span>${V.ender === i ? "🏁 " : ""}${esc(p.name)}</span></div>` +
      `<div class="grid mgrid mini">${gridHTML(p, { fresh: closing(i) })}</div><div class="osum">offen <b>${p.open}</b>${anyTotal() ? ` · gesamt <b>${p.total}</b>` : ""}</div></div>`;
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    if (dnd.defer()) return; // a card is in the air: draw later (onEnd)
    const play = canPlay(), me = V.me, myP = me >= 0 ? V.players[me] : null;
    const step = V.step;

    $("#plates").innerHTML = V.players.map((_, i) => plateHTML(i)).join("");
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b> · bis ${V.target} Punkte`;

    // opponents (everybody when watching) and my grid
    $("#opps").classList.toggle("many", V.players.length > 4);
    $("#opps").innerHTML = V.players.map((_, i) => (i === me ? "" : oppHTML(i))).join("");
    const myCan = (i, s) => play && ((step === "place" && s !== "x") || ((step === "flip" || step === "setup") && s === "d"));
    $("#myGrid").hidden = !myP;
    if (myP) $("#myGrid").innerHTML = gridHTML(myP, { can: myCan, fresh: closing(me) });

    // the table: draw pile, discard pile, the card in hand
    const canDeck = play && step === "pick" && V.deckN + Math.max(0, V.discN - 1) > 0;
    const canDisc = play && ((step === "pick" && V.discN > 0) || (step === "place" && V.held && V.held.from === "deck"));
    $("#deck").className = "pile" + (V.deckN ? "" : " empty") + (canDeck ? " can" : "");
    $("#deck").innerHTML = V.deckN ? `${V.deckN > 1 ? backHTML({ cls: "under" }) : ""}${backHTML()}<span class="cnt">${V.deckN}</span>` : "";
    $("#disc").className = "pile" + (V.discN ? "" : " empty") + (canDisc ? " can" : "");
    $("#disc").innerHTML = V.discN ? V.disc.slice(-3).map((c, i, l) => cardHTML(c, i === l.length - 1 ? {} : { cls: "fan-" + (l.length - 1 - i) })).join("") : "";
    $("#held").className = "pile" + (V.held ? "" : " empty");
    $("#held").innerHTML = V.held ? cardHTML(V.held.v) : "";
    pulse = null;

    // log
    const lmEl = $("#lastMove"), lines = V.log.slice(-2), lmKey = lines.join("\n");
    if (lmEl.dataset.k !== lmKey) {
      lmEl.dataset.k = lmKey;
      lmEl.innerHTML = lines.map((l, i) => `<div${i < lines.length - 1 ? ' class="old"' : ""}>${esc(l)}</div>`).join("");
      lmEl.classList.remove("fresh"); void lmEl.offsetWidth; lmEl.classList.add("fresh");
    }

    // dock
    let who = "", hint = "", av = "";
    if (V.phase === "roundEnd") {
      const w = V.last.winners;
      who = w.length > 1 ? "Unentschieden" : `${pname(w[0])} ${w[0] === V.me ? "gewinnst" : "gewinnt"}`;
      av = V.players[w[0]].avatar;
      hint = V.last.over ? "Spiel vorbei." : "Runde vorbei.";
    } else {
      const P = V.players[V.cur];
      av = P.avatar;
      const last = V.ender >= 0 ? " Letzte Runde!" : "";
      if (play) {
        who = "Du bist dran";
        hint = step === "setup" ? `Decke eine verdeckte Karte auf (noch ${2 - myP.flips}).`
          : step === "pick" ? "Nimm eine Karte vom Stapel oder von der Ablage." + last
          : step === "place" ? (V.held.from === "deck" ? "Tausche sie, oder leg sie auf die Ablage." : "Tausche sie gegen eine deiner Karten.")
          : "Decke eine verdeckte Karte auf.";
      } else {
        who = `${P.name} ist dran`;
        hint = P.bot ? "Der Computer überlegt …" : V.me < 0 ? "Du schaust zu." : "Warte auf den nächsten Zug." + last;
      }
    }
    $("#whoAv").textContent = av;
    $("#whoName").textContent = who;
    $("#whoHint").textContent = hint;
    $("#myTotal").innerHTML = myP ? `<b>${myP.total}</b><small>/${V.target}</small>` : "";
    $("#dock").classList.toggle("myturn", play);
    $("#discardBtn").hidden = !(play && step === "place" && V.held && V.held.from === "deck");
    $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = play ? "<kbd>D</kbd> ziehen · <kbd>A</kbd> Ablage" : "";

    // turn change feedback
    const key = `${V.round}:${V.turn}:${V.cur}`;
    Spieleabend.mine(play && (mode === "online" || V.players.some((p) => p.bot)));
    if (play && step !== "setup" && lastTurn !== key && lastTurn !== null && (mode === "online" || V.players.some((p) => p.bot))) { buzz([40, 60, 40]); sfx("turn"); }
    lastTurn = key;

    $("#roundEnd").hidden = V.phase !== "roundEnd" || peek;
    if (V.phase === "roundEnd") {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.round}`;
      if (confettiFor !== k) {
        confettiFor = k;
        const meI = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
        if (V.last.over) { record(k); if (meI >= 0 ? V.last.winners.includes(meI) : false) setTimeout(() => confetti(), 900); }
      }
    }
    fl.run(); // the moves handleEvents queued fly now, onto the freshly drawn table
  }

  // ---------- input: tap and drag ----------
  const mySlot = (e) => { const c = e.target.closest("#myGrid .card[data-i]"); return c && !c.classList.contains("gone") ? c : null; };
  function tap(e) {
    if (!V || $("#game").hidden) return;
    const slot = mySlot(e);
    if (slot) {
      const i = +slot.dataset.i;
      if (V.step === "place") play({ t: "swap", i });
      else play({ t: "flip", i });
      return;
    }
    if (e.target.closest("#deck")) { play({ t: "draw" }); return; }
    if (e.target.closest("#disc")) { play({ t: V.step === "place" ? "discard" : "take" }); return; }
  }
  const dnd = Cards.dnd({
    root: "#game", tilt: true,
    grab(e) {
      if (!canPlay() || inflight || (window.Tutorial && Tutorial.held())) return null;
      if (V.step === "pick") {
        const d = e.target.closest("#deck .card:not(.under)"), s = e.target.closest("#disc .card:last-child");
        if (d) return { el: d, kind: "draw" };
        if (s) return { el: s, kind: "take" };
      }
      if (V.step === "place") { const h = e.target.closest("#held .card"); if (h) return { el: h, kind: "held" }; }
      return null;
    },
    target(under, s) {
      if (!under) return null;
      if (s.kind === "held") {
        const c = under.closest("#myGrid .card[data-i]");
        if (c && !c.classList.contains("gone")) return { el: c, ok: true, i: +c.dataset.i };
        const d = under.closest("#disc");
        if (d) return { el: d, ok: V.held.from === "deck", discard: true };
        return null;
      }
      const h = under.closest("#held");
      return h ? { el: h, ok: true } : null;
    },
    zones(s) {
      if (s.kind === "held") return $$("#myGrid .card[data-i]:not(.gone)").map((el) => ({ el, ok: true })).concat([{ el: $("#disc"), ok: V.held.from === "deck" }]);
      return [{ el: $("#held"), ok: true }];
    },
    drop(s, t, rect) {
      if (!t.ok) return false;
      if (s.kind === "draw") return play({ t: "draw" });
      if (s.kind === "take") return play({ t: "take" });
      selfSrc = rect;
      const ok = play(t.discard ? { t: "discard" } : { t: "swap", i: t.i });
      if (!ok) selfSrc = null;
      return ok;
    },
    tap,
    onEnd(dirty) { if (dirty) render(); }
  });
  $("#discardBtn").addEventListener("click", () => play({ t: "discard" }));
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // keys: D draws, A takes the discard card (or throws the card in hand away), Esc closes
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, button") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (open || $("#game").hidden || !$("#roundEnd").hidden || !canPlay()) return;
    const k = e.key.toLowerCase();
    if (k === "d") { e.preventDefault(); play({ t: "draw" }); }
    else if (k === "a") { e.preventDefault(); play({ t: V.step === "place" ? "discard" : "take" }); }
  });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    // phones have no player bar: the others are at their grids, I am in the dock
    const host = (pi >= 0 && $$(`#plates [data-seat="${pi}"], #opps [data-seat="${pi}"]`).find((x) => x.offsetParent)) || $("#dock");
    if (!host) return;
    const b = document.createElement("span");
    const text = e.length > 3;
    b.className = "bubble" + (text ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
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

  function scoreList(el, winners) {
    const last = V.last, order = V.players.map((p, i) => i).sort((x, y) => V.players[x].total - V.players[y].total);
    el.innerHTML = order.map((i) => {
      const p = V.players[i], you = i === V.me ? " (du)" : "";
      const round = last && V.phase === "roundEnd" ? `${p.score >= 0 ? "+" : ""}${p.score} in dieser Runde${last.doubled && last.ender === i ? " (doppelt!)" : ""}` : "";
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${you}<small>${round}</small></span><b>${p.total} ${p.total === 1 || p.total === -1 ? "Punkt" : "Punkte"}</b></li>`;
    }).join("");
  }

  function renderRoundEnd() {
    const last = V.last, w = last.winners;
    const names = w.map((i) => (i === V.me ? "Du" : V.players[i].name));
    $("#reLabel").textContent = last.over ? "Spiel vorbei" : `Runde ${V.round} vorbei`;
    $("#reTitle").textContent = last.over
      ? (w.length > 1 ? `${names.join(" und ")} gewinnen!` : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`} das Spiel!`)
      : `${w.length > 1 ? names.join(" und ") + " haben" : (w[0] === V.me ? "Du hast" : V.players[w[0]].name + " hat")} die Runde gewonnen`;
    const quit = last.quit != null ? `${V.players[last.quit].name} hat aufgegeben.` : "";
    $("#reText").textContent = quit || (last.over
      ? `Die Punktegrenze von ${V.target} ist erreicht. Wer am wenigsten Punkte hat, gewinnt.`
      : `${last.ender >= 0 ? `${last.ender === V.me ? "Du hast" : V.players[last.ender].name + " hat"} die Runde beendet${last.doubled ? " und bekommt die Punkte doppelt" : ""}. ` : ""}Gespielt wird bis ${V.target} Punkte, als Nächstes beginnt ${V.players[V.nextStarter].name}.`);
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: last.over, next: "Nächste Runde" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele); die alte Bilanz dieses Browsers wird einmal übernommen
  const profile = Spieleabend.profile;
  { const old = (store.get(K.stats) || {})[profile.get().name]; if (old) profile.importLegacy("skyjo", { rounds: old.rounds || old.games, wins: old.wins }); }
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("skyjo", key, { won: V.last.winners.includes(i), draw: !V.last.winners.length, online: mode === "online" });
    Spieleabend.feat(V.last.scores[i] <= 0, "skyjo0");
  }

  function segHTML(list, cur) {
    return list.map(([v, a, b]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}${b ? `<small>${b}</small>` : ""}</button>`).join("");
  }

  function renderHome() {
    LOOK.render();
    $("#myAvatar").textContent = myAvatar;
    for (const b of document.querySelectorAll("#modeTabs button")) b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    // never hide the online form on a web address: a failed check (ad blocker, slow
    // network) must not lock people out; connecting will tell if there really is no server
    $("#onlinePanel").hidden = tab !== "online" || !webHost;
    $("#onlineOff").hidden = tab !== "online" || webHost;
    const sh = $("#serverHint");
    sh.hidden = serverState === "ok";
    sh.textContent = serverState === "checking" ? "Suche den Spiel-Server …"
      : "Unter dieser Adresse antwortet kein Spiel-Server. Du kannst es trotzdem versuchen, „Einzelspieler“ geht immer.";
    $("#localPanel").hidden = tab !== "local";
    $("#targetLocal").innerHTML = segHTML(TARGETS, targetLocal);
    $("#levelLocal").innerHTML = segHTML(LEVELS, levelLocal);

    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(" gegen ")} · Runde ${saved.round}`;
    HOME.render();
  }

  // ---------- waiting room and menu: shared (room-ui.js), plus this game's own parts ----------
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined(m) { mode = "online"; wake(); },
      room(m) { R = m; mode = "online"; inflight = false; if (m.view) handleEvents(m.events, m.view); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error(m) { inflight = false; },
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "skyjo",
    early: (V) => ({ part: Math.max((V.round - (V.phase === "roundEnd" ? 0 : 1)) * 0.1, ...V.players.map((p) => p.total / V.target)) + (V.phase === "play" ? Math.min(0.08, V.turn / V.players.length / 100) : 0), score: V.players.map((p) => p.total + (V.phase === "play" ? p.open : 0)), low: true, show: (i) => V.players[i].total + (V.phase === "play" ? V.players[i].open : 0) + " Punkte" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, list, cur] of [["#targetOnline", TARGETS, R.target], ["#levelOnline", LEVELS, R.level || 2]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(list, cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `Das Spiel endet bei ${V.target} Punkten, wer dann die wenigsten hat, gewinnt.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Runde neu starten", () => { L.round--; G.startRound(L); peek = false; store.set(K.local, L); render(); scheduleBot(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; clearTimeout(botT); render(); })
        );
      },
      player(box) {
        if (V && V.phase === "play" && V.me >= 0) box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: (v) => v.phase === "play" && v.cur !== v.me && !v.players[v.cur].bot
    }
  });
  function wsSend(m) { return UI.send(m); }

  // avatar picker on the start screen
  Spieleabend.avatarPicker();

  // ---------- start screen ----------
  for (const [id, key] of [["target", "target"], ["level", "level"]]) {
    $(`#${id}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
  }
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });
  $("#targetLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { targetLocal = +b.dataset.v; store.set(K.target, targetLocal); renderHome(); } });
  $("#levelLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { levelLocal = +b.dataset.v; store.set(K.level, levelLocal); renderHome(); } });

  $("#myName").value = store.get(K.me) || "";
  $("#myName").addEventListener("input", (e) => store.set(K.me, e.target.value));
  $("#joinCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
  const myName = () => {
    const n = $("#myName").value.trim();
    if (!n) { toast("Bitte gib zuerst deinen Namen ein."); $("#myName").focus(); }
    return n;
  };
  function join() {
    const n = myName(); if (!n) return;
    const code = $("#joinCode").value.trim();
    if (code.length !== 4) { toast("Der Raum-Code hat 4 Buchstaben."); $("#joinCode").focus(); return; }
    store.del(K.online);
    wsSend({ t: "join", code, name: n, avatar: myAvatar });
  }
  $("#joinBtn").addEventListener("click", join);
  $("#joinCode").addEventListener("keydown", (e) => { if (e.key === "Enter") join(); });
  $("#createBtn").addEventListener("click", () => {
    const n = myName(); if (!n) return;
    store.del(K.online);
    wsSend({ t: "create", name: n, target: targetLocal, level: levelLocal, avatar: myAvatar });
  });

  function startLocal(state) {
    L = state; mode = "local"; peek = false;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, targetLocal, levelLocal));
  });
  $("#resumeBtn").addEventListener("click", () => {
    const s = store.get(K.local); if (!s) return render();
    startLocal(s);
  });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { store.del(K.local); L = null; mode = null; clearTimeout(botT); render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  // keep the screen on while playing (needs HTTPS; silently skipped otherwise)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (mode) wake();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("skyjo-server", "skyjo").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
