// Scrabble UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.ScrabbleGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !G.evaluate) {
    let tried = false;
    try { tried = sessionStorage.getItem("scrabble.reloaded") === "1"; sessionStorage.setItem("scrabble.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("scrabble.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "scrabble.v1", online: "scrabble.online", me: "scrabble.me", goal: "scrabble.goal", check: "scrabble.check", level: "scrabble.level",
    sound: "scrabble.sound", stats: "scrabble.stats", avatar: "scrabble.avatar", look: "scrabble.look" };
  const store = Spieleabend.store;
  const BOT_MS = 1400;
  const N = G.N;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });

  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const CHECKS = [[2, "Mit Zusammensetzungen"], [1, "Streng"], [0, "Aus"]];
  const CHECK_HINT = { 2: "Wörter aus dem Wörterbuch und zusammengesetzte Wörter (Arbeitszimmer).", 1: "Nur Wörter, die im Wörterbuch stehen.", 0: "Alles ist erlaubt, nichts wird geprüft." };
  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]);
  const GOALS = [[1, "Eine Runde"], [2, "Bis 2 Siege"], [3, "Bis 3 Siege"]];

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let flights = [];       // tiles of other players' moves that fly onto the board after the next draw
  let landed = null;      // cells that pop in (my own move)
  let pulse = null;       // { pi } who just scored
  let peek = false;       // round over, looking at the table
  let inflight = false;
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "scrabble.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let goalLocal = G.normGoal(store.get(K.goal) || 1), checkLocal = G.normCheck(store.get(K.check) == null ? 2 : store.get(K.check));
  let levelLocal = G.normLevel(store.get(K.level) || 2);
  let lastTurn = null, confettiFor = null;

  // my move on the table, not sent yet: tiles taken from the rack and laid on cells
  let pend = [];          // [{ idx, l, b, ri }]  ri = index in V.rack
  let sel = null;         // selected rack index
  let order = [], rackSig = "", turnSig = "";

  // ---------- word list (the browser needs it for the computer in single player and to show the preview) ----------
  let wordsP = null;
  function loadWords() {
    if (G.hasWords()) return Promise.resolve(true);
    if (!wordsP) wordsP = fetch("words.txt").then((r) => { if (!r.ok) throw new Error("no list"); return r.text(); })
      .then((t) => { G.setWords(t.split("\n").filter(Boolean)); return true; }).catch(() => { wordsP = null; return false; });
    return wordsP;
  }

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const canPlay = () => !!V && V.phase === "play" && V.cur >= 0 && V.cur === V.me;
  const pname = (i) => (i === V.me ? "Du" : V.players[i].name);
  const { toast, confetti, showBubble } = Spieleabend;
  const tileHTML = (l, p, b) => `<div class="t${b ? " blank" : ""}"><b>${l}</b><i>${p}</i></div>`;
  const LABEL = { TW: "W3", DW: "W2", TL: "B3", DL: "B2" };

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      place: () => { noise(0.05, 0.06, 0.2, 2400); tone(520, 0, 0.05, "triangle", 0.1); },
      play: () => { tone(523, 0, 0.1, "triangle", 0.12); tone(659, 0.09, 0.12, "triangle", 0.12); },
      bingo: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.2, "triangle", 0.14)),
      swap: () => { noise(0.2, 0.08, 0.2, 1500); tone(330, 0.05, 0.1, "sine", 0.08); },
      pass: () => tone(300, 0, 0.12, "sine", 0.08),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  function handleEvents(events, v) {
    if (!v) return;
    for (const ev of events || []) {
      if (ev.t === "play") {
        pulse = { pi: ev.pi, score: ev.score };
        if (ev.pi === v.me) landed = ev.tiles.map((t) => t.y * N + t.x);
        else flights = flights.concat(ev.tiles.map((t, i) => ({ pi: ev.pi, idx: t.y * N + t.x, l: t.l, b: t.b, p: t.b ? 0 : G.POINTS[t.l], i })));
        sfx(ev.bingo ? "bingo" : "play");
        const main = ev.words.slice().sort((x, y) => y[0].length - x[0].length)[0];
        if (ev.pi !== v.me) toast(`${v.players[ev.pi].name}: ${main[0]} (+${ev.score})`);
      }
      if (ev.t === "exchange") { pulse = { pi: ev.pi }; sfx("swap"); toast(ev.pi === v.me ? `Du tauschst ${ev.n} Plättchen.` : `${v.players[ev.pi].name} tauscht ${ev.n} Plättchen.`); }
      if (ev.t === "pass") { sfx("pass"); toast(ev.pi === v.me ? "Du setzt aus." : `${v.players[ev.pi].name} setzt aus.`); }
      if (ev.t === "giveup") toast(ev.pi === v.me ? "Du hast aufgegeben." : `${v.players[ev.pi].name} gibt auf.`);
      if (ev.t === "end") setTimeout(() => sfx(v.me < 0 || v.last.winners.includes(v.me) ? "win" : "pass"), 500);
    }
  }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, L.cur >= 0 ? L.cur : 0, a); // between rounds nobody is current: the human (seat 0) starts the next one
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
  function turnGuard() {
    if (!V || V.phase !== "play") return false;
    if (!canPlay()) { toast(V.me < 0 ? "Du schaust zu." : `Warte, ${V.players[V.cur].name} ist dran.`); return false; }
    if (inflight) return false;
    return true;
  }
  function sendPlay() {
    if (!turnGuard()) return;
    if (!pend.length) { toast("Leg erst Plättchen aufs Brett."); sfx("bad"); return; }
    const ev = preview();
    if (!ev.ok) { toast(ev.error); sfx("bad"); return; }
    if (ev.bad.length && G.hasWords()) { toast(`„${ev.bad[0]}“ steht nicht im Wörterbuch.`); sfx("bad"); return; }
    if (mode === "online") { inflight = true; setTimeout(() => { inflight = false; }, 3000); }
    buzz(10);
    doAct({ t: "play", tiles: pend.map((p) => ({ x: p.idx % N, y: Math.floor(p.idx / N), l: p.l, b: p.b })) });
  }

  // the computer in single player (online the server moves it)
  let botT = null, thinking = false;
  function scheduleBot() {
    clearTimeout(botT);
    if (mode !== "local" || !L || L.phase !== "play" || !L.players[L.cur].bot) return;
    botT = setTimeout(async () => {
      if (mode !== "local" || !L || L.phase !== "play" || !L.players[L.cur].bot) return;
      if (!$("#menu").hidden || (window.Tutorial && Tutorial.held())) { scheduleBot(); return; } // paused while the menu is open
      if (thinking) return;
      thinking = true;
      try { await loadWords(); } finally { thinking = false; }
      if (mode !== "local" || !L || L.phase !== "play" || !L.players[L.cur].bot) return;
      const pi = L.cur, a = G.botMove(L, pi);
      const res = a ? G.act(L, pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, 0)); store.set(K.local, L); render(); }
      scheduleBot();
    }, BOT_MS);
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

  const boardOf = () => { const b = new Array(N * N).fill(null); for (const [i, l, p, bl] of V.tiles) b[i] = { l, p, b: !!bl }; return b; };
  // what the tiles on the table would be worth (and whether the words are in the list)
  function preview() {
    if (!pend.length) return { ok: false, error: "" };
    return G.evaluate(boardOf(), pend.map((p) => ({ x: p.idx % N, y: Math.floor(p.idx / N), l: p.l, b: p.b })), V.check);
  }

  // my rack in my own order, without what lies on the board right now
  function rackTiles() {
    const sig = V.rack.join("");
    if (sig !== rackSig) { // the rack changed (a move was made, tiles drawn): start from the order the server gave
      order = V.rack.map((_, i) => i);
      rackSig = sig;
    }
    const used = new Set(pend.map((p) => p.ri));
    return order.filter((ri) => !used.has(ri));
  }

  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const pl = pulse && pulse.pi === i;
    const cls = ["plate", V.phase === "play" && V.cur === i ? "active" : "", away ? "away" : "", pl ? "pulse" : ""].join(" ");
    const tag = p.bot ? "" : away ? "offline" : i === V.me ? "du" : "";
    return `<div class="${cls}" data-seat="${i}"><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${tag ? tag + " · " : ""}${p.tiles} Plättchen</span></span>` +
      `<span class="pscore">${p.score}</span>` +
      `${p.wins ? `<span class="pwins" title="Siege">${p.wins}</span>` : ""}</div>`;
  }

  function boardHTML() {
    const tiles = new Map(V.tiles.map((t) => [t[0], t]));
    const pendAt = new Map(pend.map((p) => [p.idx, p]));
    const last = new Set(V.lastMove ? V.lastMove.cells : []);
    let h = "";
    for (let i = 0; i < N * N; i++) {
      const pr = G.PREMIUM[i], t = tiles.get(i), pd = pendAt.get(i);
      const cls = ["cell", pr, i === G.MID * N + G.MID ? "mid" : "", t && last.has(i) ? "last" : "", pd ? "pend" : "", landed && landed.includes(i) ? "land" : ""].join(" ");
      let inner = "";
      if (t) inner = tileHTML(t[1], t[2], t[3]);
      else if (pd) inner = tileHTML(pd.l, pd.b ? 0 : G.POINTS[pd.l], pd.b);
      else inner = i === G.MID * N + G.MID ? "★" : LABEL[pr] || "";
      h += `<div class="${cls}" data-i="${i}" role="gridcell">${inner}</div>`;
    }
    return h;
  }

  function renderGame() {
    if (dnd.defer()) return;
    if (V.phase !== "roundEnd") peek = false;
    // a new turn (or a changed table) clears the tiles that were laid but not sent
    const ts = `${V.rid}:${V.turn}:${V.tiles.length}`;
    if (ts !== turnSig) { pend = []; sel = null; turnSig = ts; }
    if (!canPlay()) { pend = []; sel = null; }
    $("#plates").innerHTML = V.players.map((_, i) => plateHTML(i)).join("");
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b> · ${V.goal === 1 ? "eine Runde" : `bis ${V.goal} Siege`}`;

    const play = canPlay();
    $("#board").innerHTML = boardHTML();
    const rt = rackTiles();
    const rack = $("#rack");
    rack.classList.toggle("empty", !rt.length);
    rack.innerHTML = V.me < 0 ? "" : rt.map((ri) => {
      const l = V.rack[ri];
      return `<div class="t${l === "?" ? " blank" : ""}${sel === ri ? " sel" : ""}" data-r="${ri}" role="button" tabindex="0" aria-label="${l === "?" ? "Joker" : l + ", " + G.POINTS[l] + " Punkte"}"><b>${l === "?" ? "" : l}</b>${l === "?" ? "" : `<i>${G.POINTS[l]}</i>`}</div>`;
    }).join("");
    rack.hidden = V.me < 0;
    $("#boardInfo").innerHTML = V.phase === "play" ? `Beutel: <b>${V.bag}</b> Plättchen` : "";

    // preview of what is on the table now
    const pv = $("#preview");
    let ok = false, score = 0;
    if (play && pend.length) {
      const ev = preview();
      if (ev.ok) {
        const bad = G.hasWords() && ev.bad.length;
        ok = !bad; score = ev.score;
        pv.className = "preview " + (bad ? "bad" : "good");
        pv.textContent = bad ? `„${ev.bad[0]}“ steht nicht im Wörterbuch.` : `✓ ${ev.words.map((w) => w.word).join(", ")}: ${ev.score} Punkte${ev.bingo ? " (Bingo!)" : ""}`;
      } else { pv.className = "preview"; pv.textContent = ev.error; }
    } else { pv.className = "preview"; pv.textContent = ""; }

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
      hint = "Runde vorbei.";
    } else {
      const P = V.players[V.cur];
      av = P.avatar;
      if (play) { who = "Du bist dran"; hint = pend.length ? "Legen oder Plättchen zurücknehmen?" : "Zieh Plättchen aufs Brett oder tippe Plättchen und Feld."; }
      else {
        who = `${P.name} ist dran`;
        hint = P.bot ? "Der Computer überlegt …" : V.me < 0 ? "Du schaust zu." : "Warte auf den nächsten Zug.";
      }
    }
    $("#whoAv").textContent = av;
    $("#whoName").textContent = who;
    $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", play);
    const inPlay = V.phase === "play" && V.me >= 0;
    for (const id of ["#playBtn", "#recallBtn", "#shuffleBtn", "#swapBtn", "#passBtn"]) $(id).hidden = !inPlay;
    $("#playBtn").disabled = !play || !ok;
    $("#playBtn").textContent = ok ? `Legen (+${score})` : "Legen";
    $("#recallBtn").disabled = !play || !pend.length;
    $("#shuffleBtn").disabled = rt.length < 2;
    $("#swapBtn").disabled = !play || V.bag < G.RACK || pend.length > 0;
    $("#passBtn").disabled = !play;
    $("#resultBtn").hidden = !(V.phase === "roundEnd" && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = play ? "<kbd>Eingabe</kbd> legen · <kbd>Esc</kbd> zurücknehmen" : "";

    // turn change feedback
    const key = `${V.rid}:${V.turn}:${V.cur}`;
    Spieleabend.mine(play && (mode === "online" || V.players.some((p) => p.bot)));
    if (play && lastTurn !== key && lastTurn !== null && (mode === "online" || V.players.some((p) => p.bot))) { buzz([40, 60, 40]); sfx("turn"); }
    lastTurn = key;

    startFlights();
    landed = null; pulse = null;

    $("#roundEnd").hidden = V.phase !== "roundEnd" || peek;
    if (V.phase === "roundEnd") {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.round}:${V.last.winners.join(",")}`;
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (V.last.winners.some((w) => mode === "online" ? V.me < 0 || w === V.me : !V.players[w].bot)) setTimeout(() => confetti(), 700);
      }
    }
    if (mode === "online" && !G.hasWords()) loadWords();
  }

  // the tiles another player laid fly from their name plate onto the board, one after the other
  function startFlights() {
    const list = flights; flights = [];
    for (const f of list) {
      const cell = document.querySelector(`#board [data-i="${f.idx}"]`);
      if (!cell) continue;
      const to = Cards.rectOf(cell), plate = document.querySelector(`#plates [data-seat="${f.pi}"]`) || $("#dock");
      const from = Cards.rectOf(plate.querySelector(".pav") || plate), size = to.width;
      const t = cell.querySelector(".t");
      Cards.fly({
        rect: { left: from.left + from.width / 2 - size / 2, top: from.top + from.height / 2 - size / 2, width: size, height: size, right: 0, bottom: 0 },
        html: tileHTML(f.l, f.p, f.b), to, delay: f.i * 110, dur: 520, hide: t, hideBy: "visibility",
        onEnd: () => { cell.classList.remove("land"); void cell.offsetWidth; cell.classList.add("land"); sfx("pop"); }
      });
    }
  }

  // ---------- laying tiles: drag and drop, or tap a tile and then a cell ----------
  const cellOf = (el) => (el && el.closest ? el.closest("#board .cell") : null);
  function placeTile(ri, idx) {
    if (!turnGuard()) return false;
    const l = V.rack[ri];
    if (l == null || pend.some((p) => p.ri === ri || p.idx === idx) || V.tiles.some((t) => t[0] === idx)) return false;
    if (l === "?") { askBlank((letter) => { pend.push({ idx, l: letter, b: true, ri }); sel = null; sfx("place"); render(); }); return true; }
    pend.push({ idx, l, b: false, ri }); sel = null; sfx("place"); render();
    return true;
  }
  const dnd = Cards.dnd({
    root: "#game",
    grab(e) {
      if (!canPlay()) return null;
      const r = e.target.closest("#rack .t[data-r]");
      if (r) return { el: r, kind: "rack", ri: +r.dataset.r };
      const c = e.target.closest("#board .cell.pend");
      if (c) { const p = pend.find((x) => x.idx === +c.dataset.i); return p ? { el: c.querySelector(".t"), kind: "pend", idx: p.idx, ri: p.ri } : null; }
      return null;
    },
    target(under, s) {
      const c = cellOf(under);
      if (c) { const idx = +c.dataset.i; return V.tiles.some((t) => t[0] === idx) || (pend.some((p) => p.idx === idx) && !(s.kind === "pend" && s.idx === idx)) ? null : { el: c, ok: true, idx }; }
      const rk = under && under.closest ? under.closest("#rack") : null;
      return rk ? { el: rk, ok: true, rack: true } : null;
    },
    drop(s, t) {
      if (t.rack) { if (s.kind === "pend") { pend = pend.filter((p) => p.idx !== s.idx); sfx("pop"); render(); } return true; }
      if (s.kind === "pend") { const p = pend.find((x) => x.idx === s.idx); if (p) { p.idx = t.idx; sfx("place"); } render(); return true; }
      return placeTile(s.ri, t.idx);
    },
    onStart() { sel = null; },
    onEnd(dirty) { if (dirty) render(); },
    tap(e) {
      if (!canPlay()) return;
      const r = e.target.closest("#rack .t[data-r]");
      if (r) { const ri = +r.dataset.r; sel = sel === ri ? null : ri; render(); return; }
      const c = cellOf(e.target);
      if (!c) return;
      const idx = +c.dataset.i, p = pend.find((x) => x.idx === idx);
      if (p) { pend = pend.filter((x) => x !== p); sfx("pop"); render(); return; }
      if (sel != null) placeTile(sel, idx);
    }
  });

  function askBlank(done) {
    const box = $("#blankPick");
    box.innerHTML = G.LETTERS.map((l) => `<button class="t" type="button" data-l="${l}"><b>${l}</b></button>`).join("");
    $("#blank").hidden = false;
    const close = () => { $("#blank").hidden = true; box.onclick = null; $("#blankNo").onclick = null; };
    box.onclick = (e) => { const b = e.target.closest("[data-l]"); if (b) { close(); done(b.dataset.l); } };
    $("#blankNo").onclick = close;
  }

  function recall() { if (!pend.length) return; pend = []; sel = null; sfx("pop"); render(); }
  $("#playBtn").addEventListener("click", sendPlay);
  $("#recallBtn").addEventListener("click", recall);
  $("#shuffleBtn").addEventListener("click", () => {
    const used = new Set(pend.map((p) => p.ri)), free = order.filter((ri) => !used.has(ri));
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    let k = 0; order = order.map((ri) => (used.has(ri) ? ri : free[k++]));
    sfx("swap"); render();
  });
  $("#passBtn").addEventListener("click", () => { if (turnGuard()) { pend = []; buzz(10); doAct({ t: "pass" }); } });
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // swap tiles
  let swapSel = new Set();
  $("#swapBtn").addEventListener("click", () => {
    if (!turnGuard()) return;
    if (V.bag < G.RACK) { toast(`Getauscht wird erst, wenn mindestens ${G.RACK} Plättchen im Beutel sind.`); return; }
    swapSel = new Set();
    paintSwap();
    $("#swap").hidden = false;
  });
  function paintSwap() {
    $("#swapRack").innerHTML = V.rack.map((l, i) => `<button class="t${l === "?" ? " blank" : ""}${swapSel.has(i) ? " sel" : ""}" type="button" data-i="${i}"><b>${l === "?" ? "" : l}</b>${l === "?" ? "" : `<i>${G.POINTS[l]}</i>`}</button>`).join("");
    $("#swapGo").disabled = !swapSel.size;
    $("#swapGo").textContent = swapSel.size ? `${swapSel.size} tauschen` : "Tauschen";
  }
  $("#swapRack").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const i = +b.dataset.i; if (swapSel.has(i)) swapSel.delete(i); else swapSel.add(i); paintSwap(); });
  $("#swapNo").addEventListener("click", () => { $("#swap").hidden = true; });
  $("#swapGo").addEventListener("click", () => {
    if (!swapSel.size || !turnGuard()) return;
    const letters = [...swapSel].map((i) => V.rack[i]);
    $("#swap").hidden = true;
    doAct({ t: "exchange", letters });
  });

  // keys: Enter lays, Esc takes the tiles back, closes windows
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar", "#swap", "#blank"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; else recall(); return; }
    if (open || $("#game").hidden || !$("#roundEnd").hidden || !canPlay()) return;
    if (e.key === "Enter" && !e.target.closest("button")) { e.preventDefault(); sendPlay(); }
  });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = pi >= 0 ? document.querySelector(`#plates [data-seat="${pi}"]`) : $("#dock");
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
    el.innerHTML = V.players.map((p, i) => {
      const you = i === V.me ? " (du)" : "";
      const left = V.last && V.last.left && V.last.left[i] && V.last.left[i].length ? ` · übrig: ${V.last.left[i].map((l) => (l === "?" ? "Joker" : l)).join(" ")}` : "";
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${you}<small>${p.score} Punkte${left}</small></span>` +
        `<b>${p.wins} ${p.wins === 1 ? "Sieg" : "Siege"}</b></li>`;
    }).join("");
  }

  function renderRoundEnd() {
    const last = V.last, w = last.winners;
    $("#reLabel").textContent = last.over ? "Spiel vorbei" : `Runde ${V.round} vorbei`;
    $("#reTitle").textContent = w.length > 1 ? "Unentschieden!" : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`} ${last.over ? "das Spiel" : "die Runde"}!`;
    const why = last.why === "out" ? "Alle Plättchen sind gelegt, die Restpunkte sind verrechnet." : last.why === "stuck" ? "Sechs Züge ohne Punkte, übrige Plättchen zählen minus." : last.why === "giveup" ? "Jemand hat aufgegeben." : "";
    $("#reText").textContent = `${why} ${last.moves} Züge.` + (last.over ? "" : ` Gespielt wird bis ${V.goal} Siege, als Nächstes beginnt ${V.players[V.nextStarter].name}.`);
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: last.over, next: "Nächste Runde" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele); die alte Bilanz dieses Browsers wird einmal übernommen
  const profile = Spieleabend.profile;
  { const old = (store.get(K.stats) || {})[profile.get().name]; if (old) profile.importLegacy("scrabble", { rounds: old.rounds || old.games, wins: old.wins }); }
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("scrabble", key, { won: V.last.winners.includes(i), draw: V.last.winners.length > 1, online: mode === "online" });
    Spieleabend.feat(V.players[i].score >= 250, "wortriese");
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
    $("#checkLocal").innerHTML = segHTML(CHECKS, checkLocal);
    $("#checkHint").textContent = CHECK_HINT[checkLocal];
    $("#goalLocal").innerHTML = segHTML(GOALS, goalLocal);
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
    id: "scrabble",
    early: (V) => ({ part: V.tiles.length / (V.tiles.length + V.bag + V.players.reduce((n, p) => n + p.tiles, 0)), score: V.players.map((p) => p.score), show: (i) => V.players[i].score + " Punkte" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, list, cur] of [["#checkOnline", CHECKS, R.check == null ? 2 : R.check], ["#goalOnline", GOALS, R.goal], ["#levelOnline", LEVELS, R.level || 2]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(list, cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `Wörterbuch: ${G.CHECKS[V.check]}. ${V.goal === 1 ? "Eine Runde" : `Bis ${V.goal} Siege`}.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Runde neu starten", () => { L.round--; L.starter = (L.starter + L.players.length - 1) % L.players.length; G.startRound(L); peek = false; pend = []; store.set(K.local, L); render(); scheduleBot(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; pend = []; clearTimeout(botT); render(); })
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
  for (const [id, key] of [["check", "check"], ["goal", "goal"], ["level", "level"]]) {
    $(`#${id}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
  }
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); if (tab === "local") loadWords(); } });
  $("#checkLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { checkLocal = +b.dataset.v; store.set(K.check, checkLocal); renderHome(); } });
  $("#goalLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { goalLocal = +b.dataset.v; store.set(K.goal, goalLocal); renderHome(); } });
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
    wsSend({ t: "create", name: n, goal: goalLocal, check: checkLocal, level: levelLocal, avatar: myAvatar });
  });

  function startLocal(state) {
    L = state; mode = "local"; peek = false; pend = []; sel = null;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", async () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    const got = await loadWords();
    if (!got) toast("Das Wörterbuch konnte nicht geladen werden: Wörter werden nicht geprüft, der Computer setzt aus.");
    startLocal(G.newGame(list, goalLocal, got ? checkLocal : 0, levelLocal));
  });
  $("#resumeBtn").addEventListener("click", async () => {
    const s = store.get(K.local); if (!s) return render();
    await loadWords();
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
  if (tab === "local" || new URLSearchParams(location.search).has("tutorial")) loadWords();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("scrabble-server", "scrabble").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
