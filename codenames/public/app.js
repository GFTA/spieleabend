// Codenames UI: single player (with computers in both teams) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.CodenamesGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !G.clueIdeas) {
    let tried = false;
    try { tried = sessionStorage.getItem("codenames.reloaded") === "1"; sessionStorage.setItem("codenames.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("codenames.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "codenames.v1", online: "codenames.online", me: "codenames.me", time: "codenames.time", level: "codenames.level", role: "codenames.role",
    sound: "codenames.sound", avatar: "codenames.avatar", look: "codenames.look" };
  const store = Spieleabend.store;
  const ME = 0; // alone, the person is seat 0

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]);
  const TIMES = G.TIMES.map((t) => [t, t ? t + " s" : "Ohne"]);
  const ROLES = [["guess", "Ermittler", "du rätst"], ["chief", "Chef", "du gibst Hinweise"]];
  const SIGN = ["◆", "●", "", "☠"]; // team red, team blue, bystander, assassin: never colour alone

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // game over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "codenames.opp", max: G.MAX_PLAYERS, min: G.MIN_PLAYERS - 1, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let timeLocal = G.normTime(store.get(K.time)), levelLocal = G.normLevel(store.get(K.level)), roleLocal = G.normRole(store.get(K.role));
  let confettiFor = null, endAt = 0, lastSec = -1, boardKey = null, turnKey = null;
  let plan = new Set(), num = 1, numTouched = false; // the chief's own preparation: words in mind and the number
  let flips = new Map();  // word -> true: uncovered just now, turned over in the next render

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const meP = () => (V && V.me >= 0 ? V.players[V.me] : null);
  const myTurn = () => { const p = meP(); return !!p && (V.phase === "clue" || V.phase === "guess") && p.team === V.team && p.chief === (V.phase === "clue"); };
  const canClue = () => myTurn() && V.phase === "clue";
  const canGuess = () => myTurn() && V.phase === "guess";
  const numText = (n) => (n < 0 ? "∞" : String(n));
  const iWon = (v) => v.me < 0 || v.last.winners.includes(v.me);
  const { toast, confetti, showBubble } = Spieleabend;

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      mark: () => tone(520, 0, 0.05, "sine", 0.08),
      clue: () => { tone(440, 0, 0.1, "triangle", 0.12); tone(660, 0.1, 0.18, "triangle", 0.12); },
      good: () => { tone(587, 0, 0.12, "triangle", 0.14); tone(880, 0.1, 0.2, "triangle", 0.14); },
      meh: () => tone(330, 0, 0.2, "triangle", 0.12),
      foe: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(220, 0.14, 0.24, "sawtooth", 0.08); },
      killer: () => { noise(0.5, 0.2, 0, 500); tone(130, 0, 0.7, "sawtooth", 0.14, 50); },
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  function handleEvents(events, v) {
    if (!v) return;
    const mine = v.me >= 0 ? v.players[v.me] : null;
    for (const ev of events || []) {
      if (ev.t === "pick") {
        flips.set(ev.i, true);
        sfx(ev.kind === G.KILLER ? "killer" : ev.kind === ev.team ? "good" : ev.kind === G.NEUTRAL ? "meh" : "foe");
        if (ev.kind === G.KILLER) { const g = $("#board"); g.classList.remove("quake"); void g.offsetWidth; g.classList.add("quake"); buzz([80, 60, 160]); }
      } else if (ev.t === "clue") { sfx("clue"); banner(ev.text, numText(ev.n), ev.team); if (mine && mine.team === ev.team && !mine.chief) buzz([40, 60, 40]); }
      else if (ev.t === "mark") { if (ev.on) sfx("mark"); }
      else if (ev.t === "turn") { if (mine && mine.team === ev.team && mine.chief) { sfx("turn"); buzz([40, 60, 40]); } }
      else if (ev.t === "endturn") {
        if (ev.why === "time") toast(`Team ${G.TEAMS[ev.team]}: Die Zeit ist um.`);
        else if (ev.why === "stop") toast(`Team ${G.TEAMS[ev.team]} hört auf.`);
        else if (ev.why === "skip") toast(`Team ${G.TEAMS[ev.team]} wird übersprungen.`);
        else if (ev.why === "max") toast("Alle Versuche verbraucht.");
      } else if (ev.t === "side") sfx("pop");
      else if (ev.t === "shuffle") { sfx("clue"); toast("Die Teams sind neu gemischt."); }
      else if (ev.t === "begin") toast(`Team ${G.TEAMS[ev.team]} beginnt und muss 9 Wörter finden.`);
      else if (ev.t === "giveup") toast(ev.pi === v.me ? "Du hast aufgegeben." : `${v.players[ev.pi].name} gibt auf.`);
      else if (ev.t === "end") setTimeout(() => sfx(iWon(v) ? "win" : "bad"), 700);
    }
  }
  // the new clue flies in over the board for a moment
  function banner(text, n, team) {
    const old = $("#bigClue"); if (old) old.remove();
    const d = document.createElement("div");
    d.id = "bigClue"; d.className = "bigclue t" + team; d.setAttribute("aria-hidden", "true");
    d.innerHTML = `<b>${esc(text)}</b><span>${esc(n)}</span>`;
    $("#arena").append(d);
    setTimeout(() => d.remove(), 1900);
  }

  // the clock stands still while a single player game is closed (resume() in game.js shifts it by savedAt)
  function saveLocal() { L.savedAt = Date.now(); store.set(K.local, L); }
  window.addEventListener("pagehide", () => { if (mode === "local" && L) saveLocal(); });

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, ME, a);
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      handleEvents(res.events, G.view(L, ME));
      saveLocal(); render();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // the computer in single player (online the server moves it)
  let botT = null, botKey = null;
  function scheduleBot() {
    const p = mode === "local" && L ? G.botPlan(L) : null;
    if (!p) { clearTimeout(botT); botKey = null; return; }
    if (p.key === botKey) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botKey = null;
      if (mode !== "local" || !L) return;
      if (!$("#menu").hidden || (window.Tutorial && Tutorial.held())) { scheduleBot(); return; } // paused while the menu or an explaining card of the tutorial is open
      const q = G.botPlan(L);
      if (!q || q.key !== p.key) { scheduleBot(); return; }
      const a = G.botMove(L, q.pi), res = a ? G.act(L, q.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, ME)); saveLocal(); render(); }
      else scheduleBot();
    }, p.delay);
  }
  function stopLocal() { clearTimeout(botT); botKey = null; store.del(K.local); L = null; mode = null; }

  setInterval(() => {
    if (mode === "local" && L) { const ev = G.tick(L); if (ev.length) { handleEvents(ev, G.view(L, ME)); saveLocal(); render(); } }
    clock();
  }, 250);
  function clock() {
    if (!V || $("#game").hidden) return;
    const on = V.total > 0 && (V.phase === "clue" || V.phase === "guess"), bar = $("#timer");
    bar.hidden = $("#secs").hidden = !on;
    if (!on) return;
    const ms = Math.max(0, endAt - Date.now()), sec = Math.ceil(ms / 1000), low = ms <= 10000;
    bar.firstElementChild.style.transform = `scaleX(${Math.min(1, ms / V.total)})`;
    bar.classList.toggle("low", low); $("#secs").classList.toggle("low", low);
    $("#secs").textContent = sec + " s";
    if (sec !== lastSec && sec <= 5 && sec > 0 && myTurn()) sfx("tick");
    lastSec = sec;
  }

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }

  function render() {
    if (mode === "local" && L) {
      V = G.view(L, ME);
      showScreen("game"); renderGame(); scheduleBot();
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

  function plateHTML(i) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online;
    const on = (V.phase === "clue" || V.phase === "guess") && p.team === V.team && p.chief === (V.phase === "clue");
    const tag = [p.chief ? "Chef" : "Ermittler", i === V.me ? "du" : p.bot ? "" : away ? "offline" : ""].filter(Boolean).join(" · ");
    return `<div class="plate${on ? " active" : ""}${away ? " away" : ""}${p.chief ? " chief" : ""}" data-seat="${i}"><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${p.chief ? "🕶️ " : "🔍 "}${tag}</span></span>${p.wins ? `<span class="pwins" title="Siege">${p.wins}</span>` : ""}</div>`;
  }
  function teamHTML(t) {
    const setup = V.phase === "setup", list = V.players.map((_, i) => i).filter((i) => V.players[i].team === t).sort((a, b) => V.players[b].chief - V.players[a].chief);
    const me = meP(), here = me && me.team === t;
    const clues = V.clues.filter((c) => c.team === t);
    return `<div class="thead"><span class="tname"><i>${SIGN[t]}</i> Team ${G.TEAMS[t]}</span>${setup ? "" : `<b class="tleft" title="noch zu finden">${V.remain[t]}</b>`}</div>` +
      `<div class="tplates">${list.map(plateHTML).join("")}</div>` +
      (setup && me ? `<div class="tjoin"><button type="button" class="btn" data-side="${t}" data-chief="0" ${here && !me.chief ? "disabled" : ""}>🔍 Ermittler werden</button><button type="button" class="btn" data-side="${t}" data-chief="1" ${here && me.chief ? "disabled" : ""}>🕶️ Chef werden</button></div>` : "") +
      (setup ? "" : `<ol class="clues" aria-label="Hinweise von Team ${G.TEAMS[t]}">${clues.map((c) => `<li><span class="ct">${esc(c.text)} <b>${numText(c.n)}</b></span>${c.hits.length ? `<span class="ch">${c.hits.map((h) => `<i class="h${h.kind}">${SIGN[h.kind] || "○"} ${esc(V.words[h.i])}</i>`).join("")}</span>` : ""}</li>`).join("")}</ol>`);
  }

  function buildBoard() {
    $("#board").innerHTML = V.words.map((w, i) => {
      const n = w.length;
      return `<button type="button" class="cw${n > 9 ? " long" : n > 7 ? " mid" : ""}" data-i="${i}"><span class="sg" aria-hidden="true"></span><span class="wd">${esc(w)}</span><span class="mk" aria-hidden="true"></span></button>`;
    }).join("");
  }
  const KIND = ["Team Rot", "Team Blau", "Zivilist", "Attentäter"];
  function renderBoard() {
    const key = V.rid + ":" + V.words.length;
    if (boardKey !== key) { boardKey = key; buildBoard(); flips.clear(); plan.clear(); if (V.words.length) { $("#board").classList.remove("deal"); void $("#board").offsetWidth; $("#board").classList.add("deal"); } }
    const guess = canGuess(), clue = canClue();
    const myMark = V.marks.find(([p]) => p === V.me);
    [...$("#board").children].forEach((el, i) => {
      const o = V.open[i], k = V.key ? V.key[i] : -1, kind = o >= 0 ? o : k;
      const own = clue && k === V.team && o < 0;
      el.className = el.className.replace(/ (open|key|k\d|mine|plan|can|flip)\b/g, "") + (o >= 0 ? " open" : k >= 0 ? " key" : "") + (kind >= 0 ? " k" + kind : "") +
        (myMark && myMark[1] === i ? " mine" : "") + (own && plan.has(i) ? " plan" : "") + ((guess && o < 0) || own ? " can" : "");
      if (flips.has(i)) { void el.offsetWidth; el.classList.add("flip"); }
      el.querySelector(".sg").textContent = kind >= 0 ? SIGN[kind] : "";
      const mk = V.marks.filter(([, w]) => w === i).map(([p]) => `<i class="av-i">${V.players[p].avatar}</i>`).join("");
      const m = el.querySelector(".mk"); if (m.innerHTML !== mk) m.innerHTML = mk;
      el.setAttribute("aria-label", V.words[i] + (kind >= 0 ? `, ${KIND[kind]}${o >= 0 ? ", aufgedeckt" : ""}` : ""));
    });
    flips.clear();
  }

  function renderGame() {
    const over = V.phase === "roundEnd", setup = V.phase === "setup", clue = V.phase === "clue", guess = V.phase === "guess";
    if (!over) peek = false;
    endAt = Date.now() + V.left;
    const tk = `${V.rid}:${V.turn}:${V.phase}`;
    if (tk !== turnKey) { turnKey = tk; plan.clear(); num = 1; numTouched = false; $("#clueInput").value = ""; lastSec = -1; if (canClue() && matchMedia("(hover:hover)").matches) setTimeout(() => $("#clueInput").focus(), 0); }
    const g = $("#game");
    g.classList.toggle("setup", setup); g.dataset.team = over ? V.last.team : V.team;
    g.classList.toggle("spy", !!V.key && !over);
    for (const t of [0, 1]) {
      const el = $("#team" + t), html = teamHTML(t);
      if (el._h !== html) { el._h = html; el.innerHTML = html; const c = el.querySelector(".clues"); if (c) c.scrollTop = c.scrollHeight; }
      el.classList.toggle("active", !setup && !over && V.team === t);
    }
    $("#board").hidden = setup;
    $("#setupCard").hidden = !setup;
    if (!setup) renderBoard(); else boardKey = null;

    const me = meP(), T = G.TEAMS[V.team];
    // the clue line above the board
    const cl = $("#clueLine");
    cl.hidden = setup;
    if (over) cl.innerHTML = `<span class="cwait">Team ${G.TEAMS[V.last.team]} gewinnt</span>`;
    else if (guess && V.clue) {
      const max = V.clue.n > 0 ? V.clue.n + 1 - V.picked : 0;
      cl.innerHTML = `<span class="cword">${esc(V.clue.text)}</span><span class="cnum">${numText(V.clue.n)}</span><small>${max ? `noch ${max} ${max === 1 ? "Versuch" : "Versuche"}` : "beliebig viele Versuche"}</small>`;
    } else if (clue) cl.innerHTML = canClue() ? '<span class="cwait">Du bist dran: Gib deinem Team einen Hinweis</span>' : `<span class="cwait">Chef ${esc(V.players[V.cur].name)} überlegt einen Hinweis …</span>`;

    // dock
    let who, hint, av = "";
    if (setup) { who = "Teams wählen"; hint = !me ? "Du schaust zu." : V.ready ? "Such dir Team und Rolle aus, dann „Los geht's“." : "Jedes Team braucht einen Chef und mindestens einen Ermittler."; av = "🕵️"; }
    else if (over) { who = `Team ${G.TEAMS[V.last.team]} gewinnt`; hint = "Alle Karten liegen offen."; av = "🏆"; }
    else if (canClue()) { who = "Dein Hinweis"; hint = "Ein Wort und wie viele Karten dazu passen. Tippe deine Karten an, um zu zählen."; av = me.avatar; }
    else if (canGuess()) { const mk = V.marks.find(([p]) => p === V.me); who = mk ? `„${V.words[mk[1]]}“ gewählt` : "Welches Wort passt?"; hint = mk ? "Dein Team sieht deinen Tipp. Aufdecken gilt sofort." : V.picked ? "Weiterraten oder aufhören?" : "Tippe eine Karte an."; av = me.avatar; }
    else { const P = V.players[V.cur]; av = P ? P.avatar : ""; who = `Team ${T} ist dran`; hint = clue ? "Der Chef sucht einen Hinweis." : me && me.chief && me.team === V.team ? "Pokerface! Dein Team rät." : me ? `Sie raten zu „${V.clue ? V.clue.text : ""}“.` : "Du schaust zu."; }
    $("#whoAv").textContent = av; $("#whoName").textContent = who; $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", myTurn());
    $("#clueForm").hidden = !canClue();
    if (canClue()) renderClueForm();
    const mk = V.marks.find(([p]) => p === V.me), pb = $("#pickBtn");
    pb.hidden = !canGuess(); pb.disabled = !mk; pb.textContent = mk ? `„${V.words[mk[1]]}“ aufdecken` : "Aufdecken";
    $("#stopBtn").hidden = !canGuess(); $("#stopBtn").disabled = !V.picked;
    $("#goBtn").hidden = $("#mixBtn").hidden = !(setup && me);
    $("#goBtn").disabled = !V.ready;
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = canGuess() ? "<kbd>Enter</kbd> deckt das gewählte Wort auf" : canClue() ? "<kbd>Enter</kbd> schickt den Hinweis ab" : "";
    clock();

    $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.team}:${V.last.reason}`; // the game's own number first: the same key never comes twice
      if (confettiFor !== k) { confettiFor = k; record(k); if (iWon(V)) setTimeout(() => confetti(), 700); }
    }
  }

  // the chief: number, and clues the computers of the team understand
  function renderClueForm() {
    for (const i of [...plan]) if (V.open[i] >= 0) plan.delete(i);
    if (!numTouched) num = Math.max(1, plan.size);
    $("#numOut").textContent = numText(num);
    const bots = V.players.some((p) => p.team === V.team && !p.chief && p.bot), box = $("#ideas");
    box.hidden = !bots;
    if (!bots) return;
    const S = { words: V.words, key: V.key, open: V.open.map((o) => o >= 0), clues: V.clues };
    const ideas = G.clueIdeas(S, V.team, [...plan]).slice(0, 5);
    box.innerHTML = `<small>${ideas.length ? plan.size ? "Passt zu deiner Auswahl:" : "Das versteht der Computer gut:" : "Dazu kennt der Computer nichts. Schreib etwas Eigenes."}</small>` + ideas.map((x) => `<button type="button" class="chipb" data-idea="${esc(x.text)}" data-n="${x.n}">${esc(x.text)} <b>${x.n}</b></button>`).join("");
  }
  $("#ideas").addEventListener("click", (e) => { const b = e.target.closest("[data-idea]"); if (!b) return; $("#clueInput").value = b.dataset.idea; num = +b.dataset.n; numTouched = true; $("#numOut").textContent = numText(num); });
  const NUMS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, -1];
  $("#clueForm").addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (!b) return; num = NUMS[Math.max(0, Math.min(NUMS.length - 1, NUMS.indexOf(num) + +b.dataset.d))]; numTouched = true; $("#numOut").textContent = numText(num); });
  $("#clueForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!canClue()) return;
    const text = $("#clueInput").value.trim(), err = G.clueError({ words: V.words, open: V.open.map((o) => o >= 0) }, text);
    if (err) { toast(err); sfx("bad"); $("#clueInput").focus(); return; }
    doAct({ t: "clue", text, n: num });
  });
  $("#board").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]"); if (!b || !V) return;
    const i = +b.dataset.i;
    if (V.open[i] >= 0) return;
    if (canGuess()) { buzz(10); doAct({ t: "mark", i }); }
    else if (canClue() && V.key && V.key[i] === V.team) { if (plan.has(i)) plan.delete(i); else plan.add(i); numTouched = false; sfx("mark"); renderBoard(); renderClueForm(); }
  });
  const pick = () => { const mk = canGuess() && V.marks.find(([p]) => p === V.me); if (mk) doAct({ t: "pick", i: mk[1] }); };
  $("#pickBtn").addEventListener("click", pick);
  $("#stopBtn").addEventListener("click", () => doAct({ t: "stop" }));
  $("#goBtn").addEventListener("click", () => doAct({ t: "go" }));
  $("#mixBtn").addEventListener("click", () => doAct({ t: "shuffle" }));
  $("#teams").addEventListener("click", (e) => { const b = e.target.closest("[data-side]"); if (b) doAct({ t: "side", team: +b.dataset.side, chief: b.dataset.chief === "1" }); });
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden); if (open) $(open).hidden = true; return; }
    if (e.key !== "Enter" || e.target.closest("input, textarea, button") && !e.target.closest("#board") || !$("#menu").hidden || $("#game").hidden) return;
    if (canGuess() && V.marks.some(([p]) => p === V.me)) { e.preventDefault(); pick(); }
  });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = pi >= 0 ? document.querySelector(`#teams [data-seat="${pi}"]`) : $("#dock");
    if (!host) return;
    const b = document.createElement("span"), text = e.length > 3;
    b.className = "bubble" + (text ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b);
    setTimeout(() => b.remove(), 2800);
    sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  function scoreList(el, winners) {
    const order = V.players.map((_, i) => i).sort((a, b) => winners.includes(b) - winners.includes(a) || V.players[a].team - V.players[b].team || V.players[b].chief - V.players[a].chief);
    el.innerHTML = order.map((i) => {
      const p = V.players[i];
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${i === V.me ? " (du)" : ""}<small>Team ${G.TEAMS[p.team]}${p.chief ? ", Chef" : ""}</small></span><b>${p.wins} ${p.wins === 1 ? "Sieg" : "Siege"}</b></li>`;
    }).join("");
  }
  function renderRoundEnd() {
    const l = V.last, name = G.TEAMS[l.team], foe = G.TEAMS[1 - l.team], me = meP();
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = me && me.team === l.team ? "Dein Team gewinnt!" : `Team ${name} gewinnt!`;
    $("#reText").textContent = l.reason === "killer" ? `Team ${foe} hat den Attentäter erwischt.` : l.reason === "giveup" ? `Team ${foe} hat aufgegeben.` : `Alle Agenten von Team ${name} sind gefunden, nach ${l.turns} ${l.turns === 1 ? "Zug" : "Zügen"}.`;
    scoreList($("#reScores"), l.winners);
    UI.roundEndFooter({ over: true, next: "Neues Spiel" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : ME;
    if (i < 0) return;
    profile.result("codenames", key, { won: V.last.winners.includes(i), draw: false, online: mode === "online" });
  }

  // ---------- start screen ----------
  const segHTML = (list, cur) => list.map(([v, a, b]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}${b ? `<small>${b}</small>` : ""}</button>`).join("");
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
    sh.textContent = serverState === "checking" ? "Suche den Spiel-Server …" : "Unter dieser Adresse antwortet kein Spiel-Server. Du kannst es trotzdem versuchen, „Einzelspieler“ geht immer.";
    $("#localPanel").hidden = tab !== "local";
    $("#roleLocal").innerHTML = segHTML(ROLES, roleLocal);
    $("#timeLocal").innerHTML = segHTML(TIMES, timeLocal);
    $("#levelLocal").innerHTML = segHTML(LEVELS, levelLocal);
    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(", ")} · Zug ${saved.turn}`;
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
      room(m) { R = m; mode = "online"; if (m.view) handleEvents(m.events, m.view); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error(m) {},
      left() { R = null; mode = null; turnKey = boardKey = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS, minPlayers: G.MIN_PLAYERS,
    id: "codenames",
    early: (V) => ({ part: V.words.length ? V.open.filter((o) => o >= 0).length / 18 : 0, score: V.words.length ? V.players.map((p) => V.remain[p.team]) : null, low: true, show: (i) => `noch ${V.remain[V.players[i].team]}` }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, list, cur] of [["#timeOnline", TIMES, R.time], ["#levelOnline", LEVELS, R.level || 2]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(list, cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `${V.time ? `${V.time} Sekunden pro Zug` : "Ohne Zeitlimit"}.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { startLocal(G.newGame(L.players.map((p) => ({ name: p.name, bot: p.bot, avatar: p.avatar })), { time: L.time, level: L.level, quick: true, role: L.role })); }),
          UI.endGame(() => { stopLocal(); render(); })
        );
      },
      player(box) { if (V && V.me >= 0 && (V.phase === "clue" || V.phase === "guess")) box.append(UI.armed("Für das Team aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } }))); },
      skip: (v) => (v.phase === "clue" || v.phase === "guess") && !v.players[v.cur].bot && v.cur !== v.me
    }
  });
  function wsSend(m) { return UI.send(m); }

  // avatar picker on the start screen
  Spieleabend.avatarPicker();

  for (const key of ["time", "level"]) $(`#${key}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });
  const localPick = (key, set) => $(`#${key}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { store.set(K[key], b.dataset.v); set(b.dataset.v); renderHome(); } });
  localPick("time", (v) => { timeLocal = +v; });
  localPick("level", (v) => { levelLocal = +v; });
  localPick("role", (v) => { roleLocal = v; });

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
    wsSend({ t: "create", name: n, time: timeLocal, level: levelLocal, avatar: myAvatar });
  });

  function startLocal(state) { L = state; mode = "local"; peek = false; turnKey = boardKey = null; saveLocal(); render(); wake(); }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, { time: timeLocal, level: levelLocal, quick: true, role: roleLocal }));
  });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (!s) return render(); startLocal(G.resume(s)); });

  // ---------- game over ----------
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
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("codenames-server", "codenames").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
