// Imposter UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.ImposterGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS) {
    let tried = false;
    try { tried = sessionStorage.getItem("imposter.reloaded") === "1"; sessionStorage.setItem("imposter.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("imposter.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const K = { local: "imposter.v1", online: "imposter.online", me: "imposter.me", sound: "imposter.sound", avatar: "imposter.avatar", look: "imposter.look", opp: "imposter.opp" };
  const store = Spieleabend.store;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, check]; alone they are remembered in this browser, online the host picks them
  const list = (o) => Object.entries(o).map(([v, name]) => [+v, name]);
  const WHAT = { 1: "weiß gar nichts", 2: "kennt das Thema", 3: "hat ein anderes Wort" };
  const SETS = [["mode", list(G.MODES).map(([v, n]) => [v, n, WHAT[v]]), G.normMode], ["imps", list(G.IMPS), G.normImps], ["rounds", list(G.ROUNDS), G.normRounds], ["laps", list(G.LAPS), G.normLaps], ["time", list(G.TIMES), G.normTime]];
  const conf = {};
  for (const [k, , norm] of SETS) conf[k] = norm(store.get("imposter." + k));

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
  if (!store.get(K.opp)) store.set(K.opp, 4);
  const HOME = window.HomeUI({ key: K.opp, min: G.MIN_PLAYERS - 1, max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });

  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const { toast, confetti, showBubble } = Spieleabend;
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } }; // unchanged parts keep their elements (and their animations)

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      flip: () => { noise(0, 0.1, 0.22, 2800); tone(440, 0.04, 0.16, "triangle", 0.12, 660); },
      word: () => { tone(620, 0, 0.06, "triangle", 0.12); tone(820, 0.06, 0.08, "triangle", 0.1); },
      talk: () => { tone(392, 0, 0.12, "triangle", 0.12); tone(523, 0.12, 0.2, "triangle", 0.12); },
      voting: () => { tone(330, 0, 0.16, "square", 0.05); tone(330, 0.22, 0.16, "square", 0.05); tone(440, 0.44, 0.3, "square", 0.05); },
      vote: () => { noise(0, 0.05, 0.2, 1800); tone(300, 0, 0.08, "triangle", 0.12); },
      drum: () => { for (let i = 0; i < 14; i++) noise(i * 0.12, 0.07, 0.1 + i * 0.012, 420); },
      caught: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, "triangle", 0.15)),
      wrong: () => { tone(311, 0, 0.26, "sawtooth", 0.07); tone(233, 0.24, 0.5, "sawtooth", 0.07); },
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.3, "triangle", 0.15)),
      lose: () => { tone(330, 0, 0.18, "sine", 0.1, 220); tone(220, 0.18, 0.34, "sine", 0.1, 150); },
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); }
    })
  });
  const MASK = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#1b0a16" stroke="#fff" stroke-width="2.5" d="M5 22c12-8 42-8 54 0 3 15-5 25-15 25-6 0-9-5-12-9-3 4-6 9-12 9C10 47 2 37 5 22z"/><ellipse cx="20" cy="31" rx="6" ry="4" fill="#fff"/><ellipse cx="44" cy="31" rx="6" ry="4" fill="#fff"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';

  // ---------- events → feedback (everything that happens is shown, also what the computers and the others do) ----------
  let seenCard = false, cardOpen = false; // did I turn my card this round; is it open in the dock
  let sheetAt = 0, sheetT = null, revealKey = null;
  function handleEvents(events, v) {
    if (!v) return;
    const nm = (pi) => (pi === v.me ? "Du" : v.players[pi].name);
    for (const ev of events || []) {
      if (ev.t === "round") { seenCard = false; cardOpen = false; $("#wordInput").value = ""; sfx("flip"); }
      else if (ev.t === "go") { cardOpen = false; sfx("talk"); }
      else if (ev.t === "hint") { sfx("word"); if (ev.pi === v.me) $("#wordInput").value = ""; }
      else if (ev.t === "talk") setTimeout(() => sfx("talk"), 350);
      else if (ev.t === "voting") { sfx("voting"); buzz([40, 60, 40]); if (ev.again) toast("Gleichstand! Es gibt eine Stichwahl."); }
      else if (ev.t === "vote") sfx("vote");
      else if (ev.t === "ready") { if (ev.pi !== v.me) sfx("pop"); }
      else if (ev.t === "reveal") { sfx("drum"); setTimeout(() => { sfx(ev.imp ? "caught" : "wrong"); buzz(ev.imp ? [60, 40, 60] : 200); }, 2250); }
      else if (ev.t === "guess") sfx("turn");
      else if (ev.t === "timeout") toast(ev.pi === v.me ? "Zeit abgelaufen." : `${nm(ev.pi)} sagt nichts.`);
      else if (ev.t === "skip") toast(ev.pi === v.me ? "Du wurdest übersprungen." : `${nm(ev.pi)} wird übersprungen.`);
      else if (ev.t === "end") { sheetAt = Date.now() + 700; const won = v.me < 0 || v.last.imps.includes(v.me) === (ev.side === "imp"); setTimeout(() => sfx(won ? "win" : "lose"), 500); }
    }
  }
  function tidy() { clearTimeout(sheetT); seenCard = false; cardOpen = false; }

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

  const short = (p) => (p.bot ? p.name.split(" ").pop() : p.name); // computers go by the last word of their name, as in the waiting room
  const names = (l) => l.map((i) => (i === V.me ? "du" : short(V.players[i]))).join(" und ");
  const myHint = () => !!V && V.phase === "hint" && V.cur === V.me && V.me >= 0;
  const myGuess = () => !!V && V.phase === "guess" && V.cur === V.me && V.me >= 0;
  const canVote = (i) => V.phase === "vote" && V.me >= 0 && i !== V.me && (!V.tied || V.tied.includes(i));

  // my secret card, big at the start of the round
  function cardFace() {
    const c = V.card;
    if (c.imp && !c.word) return `${MASK}<b>Du bist der Imposter</b>${c.topic ? `<small>Thema: ${esc(c.topic)}</small>` : ""}<p>${c.mates.length ? `Mit dir: ${esc(names(c.mates))}` : "Bluffe, damit es niemand merkt."}</p>`;
    return `<small>${esc(c.topic)}</small><b>${esc(c.word)}</b><p>${V.mode === 3 ? "Jemand hat ein anderes Wort. Vielleicht du?" : "Verrate es nicht. Jemand hier kennt es nicht."}</p>`;
  }

  let known = -1, knownRid = null; // hints that were on screen already, so only a new one pops in
  function tileHTML(i) {
    const p = V.players[i], turn = (V.phase === "hint" || V.phase === "guess") && V.cur === i;
    const said = V.hints.map((h, k) => [h, k]).filter(([h]) => h.pi === i).map(([h, k]) => `<span${h.how === "text" ? "" : ` title="${h.how === "said" ? "Laut gesagt" : "Nichts gesagt"}"`} class="word${h.how === "text" ? "" : " mute"}${k > known ? " new" : ""}">${h.how === "text" ? esc(h.text) : h.how === "said" ? "🗣" : "…"}</span>`).join("");
    const voters = V.votes && V.phase !== "hint" ? V.votes.map((x, k) => [x, k]).filter(([x]) => x === i).map(([, k]) => k) : [];
    return `<span class="pav" aria-hidden="true">${p.avatar}</span><span class="tinfo"><span class="pname">${esc(i === V.me ? `${p.name}${p.name === "Du" ? "" : " (du)"}` : short(p))}</span><span class="words">${said}${turn ? '<span class="dots"><i></i><i></i><i></i></span>' : ""}</span></span>` +
      ((V.phase === "talk" || V.phase === "vote") && p.ready ? `<span class="ok" title="${V.phase === "vote" ? "Hat abgestimmt" : "Bereit"}">✓</span>` : "") +
      (voters.length ? `<span class="voters" title="Stimmen von ${esc(voters.map((k) => V.players[k].name).join(", "))}">${voters.map((k, j) => `<i style="--i:${j}">${V.players[k].avatar}</i>`).join("")}</span>` : "");
  }
  function renderPeople() {
    const n = V.players.length, box = $("#people"), key = `${V.rid}:${n}`;
    if (knownRid !== V.rid) { knownRid = V.rid; known = -1; }
    if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = V.players.map((_, i) => `<button type="button" class="plate tile" data-seat="${i}"></button>`).join(""); }
    box.classList.toggle("two", n > 5); box.classList.toggle("many", n > 6);
    box.style.setProperty("--cols", n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5);
    V.players.forEach((p, i) => {
      const el = box.children[i], can = canVote(i);
      const cls = `plate tile${(V.phase === "hint" || V.phase === "guess") && V.cur === i ? " now" : ""}${awayOf(i) ? " away" : ""}${can ? (V.myVote === i ? " mine-vote" : V.myVote < 0 ? " can" : "") : V.phase === "vote" && V.tied && !V.tied.includes(i) ? " no" : ""}${V.phase === "reveal" && V.out === i ? " out" : ""}`;
      if (el.className !== cls) el.className = cls;
      el.tabIndex = can ? 0 : -1;
      put(el, tileHTML(i));
    });
    known = V.hints.length - 1;
  }

  let clockKey = null, lowT = null, lastTurn = null;
  function renderClock() {
    const bar = $("#clock"), on = V.total > 0 && V.left > 0, key = `${V.rid}:${V.turn}`;
    bar.classList.toggle("off", !on);
    if (key === clockKey) return;
    clockKey = key; bar.classList.remove("low"); clearTimeout(lowT);
    const i = bar.firstElementChild;
    i.getAnimations().forEach((a) => a.cancel());
    if (!on) return;
    i.animate([{ transform: `scaleX(${Math.min(1, V.left / V.total)})` }, { transform: "scaleX(0)" }], { duration: V.left, fill: "forwards" });
    lowT = setTimeout(() => { if (clockKey !== key || !V) return; bar.classList.add("low"); if (myHint() || myGuess() || (V.phase === "vote" && V.myVote < 0)) sfx("tick"); }, Math.max(0, V.left - 6000));
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    const over = V.phase === "roundEnd", word = V.phase === "word", me = V.me >= 0 ? V.players[V.me] : null, turn = myHint() || myGuess();
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b>/${V.rounds}${V.nImps > 1 ? ` · ${V.nImps} Imposter` : ""}`;
    $("#den").classList.toggle("secret", word);
    $("#ask").textContent = word ? (me ? (seenCard ? "" : "Deine geheime Karte") : "Alle sehen sich ihr Wort an") : V.phase === "hint" ? (V.laps > 1 ? `Hinweise, Runde ${V.lap + 1} von ${V.laps}` : "Jeder gibt einen Hinweis") : V.phase === "talk" ? "Wer kennt das Wort nicht?" : V.phase === "vote" ? (V.tied ? "Stichwahl!" : "Wer ist der Imposter?") : V.phase === "guess" ? (myGuess() ? "Welches Wort war es?" : `${short(V.players[V.cur])} darf noch raten`) : "";

    // the card
    const big = $("#bigCard");
    big.hidden = !word || !me; $("#crowd").hidden = !word;
    if (word) {
      if (me) { put(big, `<span class="turn"><span class="face shut">${MASK}Antippen</span><span class="face show">${seenCard || cardOpen ? cardFace() : ""}</span></span>`); big.className = `bigcard${cardOpen ? " open" : ""}${V.card.imp && (seenCard || cardOpen) ? " imp" : ""}`; }
      put($("#crowd"), V.players.map((p) => `<span class="${p.ready ? "ok2" : ""}" title="${esc(p.name)}">${p.avatar}</span>`).join(""));
    }
    $("#people").hidden = word;
    if (!word) renderPeople();
    const mc = $("#myCard");
    mc.hidden = !me || word || over;
    if (!mc.hidden) {
      const c = V.card, imp = c.imp && !c.word;
      mc.className = `mycard${cardOpen ? " open" : ""}${imp && cardOpen ? " imp" : ""}`;
      put(mc, cardOpen ? (imp ? `${MASK}<span>Imposter${c.topic ? `<small>${esc(c.topic)}</small>` : ""}</span>` : `<span><small>${esc(c.topic)}</small>${esc(c.word)}</span>`) : `${EYE}<span>Deine Karte</span>`);
    }

    // who was voted out: first the votes, then the truth
    const ver = $("#verdict"), show = V.phase === "reveal";
    ver.hidden = !show;
    if (show) {
      const p = V.out >= 0 ? V.players[V.out] : null;
      ver.className = `verdict${V.caught ? " bad" : ""}`;
      if (revealKey !== V.rid) { revealKey = V.rid; ver._h = null; }
      put(ver, p ? `<div><span class="face" aria-hidden="true">${p.avatar}</span><b>${V.out === V.me ? "Du bist" : `${esc(p.name)} ist`} …</b><em>${V.caught ? "der Imposter!" : "unschuldig"}</em></div>`
        : "<div><b>Wieder Gleichstand</b><em>Niemand fliegt raus</em></div>");
    }

    renderClock(); renderDock(me, turn, over);
    const key = `${V.rid}:${V.turn}`, asked = turn || (V.phase === "vote" && !!me && V.myVote < 0);
    Spieleabend.mine(asked);
    if (asked && lastTurn !== key) { lastTurn = key; if (turn) { sfx("turn"); buzz([40, 60, 40]); if (matchMedia("(hover:hover)").matches) $("#wordInput").focus(); } }

    const wait = over ? sheetAt - Date.now() : 0;
    clearTimeout(sheetT);
    if (wait > 0) sheetT = setTimeout(() => { if (V) render(); }, wait + 20);
    $("#roundEnd").hidden = !over || peek || wait > 0;
    if (over) {
      if (!$("#roundEnd").hidden) renderRoundEnd();
      const k = `${V.rid}:${V.last.side}`; // the round's own number first: the same key never comes twice
      if (confettiFor !== k) {
        confettiFor = k; if (V.last.over) record(k);
        if (V.me < 0 || V.last.winners.includes(V.me)) setTimeout(() => confetti(), Math.max(700, wait));
      }
    }
  }

  function renderDock(me, turn, over) {
    const c = V.card, P = V.cur >= 0 ? V.players[V.cur] : null, ready = V.players.filter((p) => p.ready).length, count = `${ready}/${V.players.length}`;
    let who = "", hint = "";
    if (over) who = "Runde vorbei";
    else if (!me) { who = "Du schaust zu"; hint = P ? `${P.name} ist dran.` : ""; }
    else if (V.phase === "word") { who = me.ready ? "Warte auf die anderen" : seenCard ? "Merk dir deine Karte" : "Nur für dich!"; hint = me.ready ? "" : seenCard ? "" : "Pass auf, dass niemand mitliest."; }
    else if (myHint()) { who = "Du bist dran"; hint = c.word ? "Ein Wort, das passt, aber nicht zu viel verrät." : "Bluffe: Tu so, als kennst du das Wort."; }
    else if (V.phase === "hint") who = `${P.name} ist dran`;
    else if (V.phase === "talk") { who = "Redet miteinander"; hint = "Wessen Hinweis passt nicht?"; }
    else if (V.phase === "vote") { who = V.myVote >= 0 ? `Du stimmst für ${short(V.players[V.myVote])}` : "Tippe jemanden an"; hint = V.myVote >= 0 ? `${count} haben abgestimmt.` : ""; }
    else if (V.phase === "reveal") who = "Die Stimmen werden gezählt …";
    else if (myGuess()) { who = "Letzte Chance!"; hint = "Rate richtig und du gewinnst doch."; }
    else if (V.phase === "guess") { who = `${P.name} rät`; hint = ""; }
    $("#whoName").textContent = who; $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", turn || (V.phase === "vote" && !!me && V.myVote < 0));

    const typing = V.phase === "hint" || V.phase === "guess", go = V.phase === "word" || V.phase === "talk" || (over && peek);
    $("#wordForm").hidden = !me || !typing; $("#goRow").hidden = !me || !go;
    const inp = $("#wordInput");
    inp.disabled = $("#sendBtn").disabled = $("#saidBtn").disabled = !turn;
    inp.placeholder = myGuess() ? "Das Wort war …" : myHint() ? "Dein Hinweis" : V.phase === "guess" ? "" : "Gleich bist du dran";
    inp.maxLength = V.phase === "guess" ? 40 : G.HINT_MAX;
    $("#saidBtn").hidden = V.phase === "guess";
    const b = $("#goBtn");
    b.hidden = over; b.disabled = !me || me.ready || (V.phase === "word" && !seenCard);
    b.textContent = V.phase === "talk" ? `${me && me.ready ? "Bereit" : "Zur Abstimmung"} (${count})` : me && me.ready ? `Bereit (${count})` : "Verstanden";
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online";
  }

  // ---------- input ----------
  $("#bigCard").addEventListener("click", () => { if (!V || V.phase !== "word") return; cardOpen = !cardOpen; if (cardOpen) seenCard = true; sfx("flip"); buzz(10); render(); });
  $("#myCard").addEventListener("click", () => { cardOpen = !cardOpen; sfx("flip"); render(); });
  $("#goBtn").addEventListener("click", () => doAct({ t: "ready" }));
  $("#saidBtn").addEventListener("click", () => { if (myHint()) doAct({ t: "said" }); });
  $("#wordForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#wordInput").value.trim();
    if (myGuess()) { if (text) { doAct({ t: "guess", text }); $("#wordInput").value = ""; } return; }
    if (myHint()) doAct({ t: "hint", text }); // the field is emptied by the event, a refused hint stays to be changed
  });
  $("#people").addEventListener("click", (e) => {
    const b = e.target.closest("[data-seat]"); if (!b || !V) return;
    const i = +b.dataset.seat;
    if (canVote(i)) { if (V.myVote !== i) { buzz(15); doAct({ t: "vote", i }); } }
    else if (V.phase === "vote" && V.me >= 0) toast(i === V.me ? "Dich selbst kannst du nicht wählen." : "In der Stichwahl geht es nur um die anderen beiden.");
  });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (e.target.closest("input, textarea, button") || open || !V || $("#game").hidden || !$("#roundEnd").hidden) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (V.phase === "word" && !seenCard && V.me >= 0) $("#bigCard").click(); else if (!$("#goRow").hidden && !$("#goBtn").disabled) $("#goBtn").click(); }
  });

  // ---------- result ----------
  function scoreList(box, winners) {
    const last = V.phase === "roundEnd" ? V.last : null;
    box.innerHTML = V.players.map((p, i) => [p, i]).sort((a, b) => b[0].score - a[0].score).map(([p, i]) =>
      `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${i === V.me && p.name !== "Du" ? " (du)" : ""}<small>${last ? `${[last.imps.includes(i) ? "Imposter" : "", last.pts[i] ? `+${last.pts[i]}` : ""].filter(Boolean).join(" · ")}` : ""}</small></span><b>${p.score}</b></li>`).join("");
  }
  function renderRoundEnd() {
    const l = V.last, who = l.imps.map((i) => (i === V.me ? "Du" : V.players[i].name)).join(" und "), many = l.imps.length > 1, w = l.winners;
    $("#reLabel").textContent = `Das Wort war „${l.word}“`;
    $("#reTitle").textContent = l.over ? (w.length > 1 ? `${w.map((i) => (i === V.me ? "Du" : V.players[i].name)).join(" und ")} gewinnen!` : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`}!`)
      : l.side === "crew" ? "Imposter erwischt!" : l.right ? "Das Wort erraten!" : "Der Imposter kommt davon!";
    const role = `${who} ${who === "Du" ? "warst" : many ? "waren" : "war"} ${many ? "die" : "der"} Imposter${l.decoy ? ` mit dem Wort „${l.decoy}“` : ""}.`;
    $("#reText").textContent = role + (l.caught ? (l.right ? ` „${l.guess}“ war richtig geraten.` : l.guess ? ` „${l.guess}“ war falsch geraten.` : " Das Wort wurde nicht erraten.") : "");
    scoreList($("#reScores"), l.over ? w : []);
    UI.roundEndFooter({ over: l.over, next: "Nächste Runde" });
  }
  function record(key) {
    const i = mode === "online" ? V.me : 0;
    if (i >= 0) profile.result("imposter", key, { won: V.last.winners.includes(i), online: mode === "online" });
  }
  const menuLine = () => `Runde ${V.round} von ${V.rounds}. ${V.nImps === 1 ? "Ein Imposter" : `${V.nImps} Imposter`}: ${WHAT[V.mode]}.`;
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
    id: "imposter",
    // "Jetzt beenden und werten": how far the game is (0..1) and how it stands
    early: (V) => ({ part: (V.round - (V.phase === "roundEnd" ? 0 : 1)) / V.rounds, score: V.players.map((p) => p.score), show: (i) => V.players[i].score + " Punkte" }),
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
    if ($(`#${k}Local`)) $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { conf[k] = +b.dataset.v; store.set("imposter." + k, conf[k]); renderHome(); } });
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
  UI.detectServer("imposter-server", "imposter").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
