// Scribble UI: single player (against the computer) and online rooms share one table renderer.
// The drawing is not part of the room state: the person on sends small batches of strokes, everybody else paints them.
(() => {
  "use strict";
  const G = window.ScribbleGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !G.PALETTE) {
    let tried = false;
    try { tried = sessionStorage.getItem("scribble.reloaded") === "1"; sessionStorage.setItem("scribble.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("scribble.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "scribble.v1", online: "scribble.online", me: "scribble.me", rounds: "scribble.rounds", time: "scribble.time", words: "scribble.words", hints: "scribble.hints", level: "scribble.level",
    sound: "scribble.sound", avatar: "scribble.avatar", look: "scribble.look" };
  const store = Spieleabend.store;
  const ME = 0; // alone, the person is seat 0

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });

  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]);
  const list = (arr, unit) => arr.map((v) => [v, String(v), unit || ""]);
  const ROUNDS = list(G.ROUNDS), TIMES = list(G.TIMES), WORDS = list(G.WORD_CHOICES), HINTS = list(G.HINTS);

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let pulse = null;       // seat that just solved
  let peek = false;       // game over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "scribble.opp", max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let roundsLocal = G.normRounds(store.get(K.rounds)), timeLocal = G.normTime(store.get(K.time)), wordsLocal = G.normWords(store.get(K.words)), hintsLocal = G.normHints(store.get(K.hints));
  let levelLocal = G.normLevel(store.get(K.level));
  let confettiFor = null;
  let turnKey = null, feedSeen = -1, prevPat = "", endAt = 0, lastSec = -1;

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const pname = (i) => (i === V.me ? "Du" : V.players[i].name);
  const isActor = () => !!V && V.me >= 0 && V.cur === V.me && (V.phase === "choose" || V.phase === "play");
  const canDraw = () => !!V && isActor() && V.phase === "play";
  const canChat = () => !!V && V.me >= 0 && V.phase === "play" && V.cur !== V.me; // guessing, or talking with the others who have it
  // a win of mine (watchers celebrate whoever won)
  const iWon = (v) => v.last.winners.length > 0 && (v.me < 0 || v.last.winners.includes(v.me));
  const { toast, confetti, showBubble } = Spieleabend;

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone }) => ({
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      guess: () => tone(520, 0, 0.05, "sine", 0.07),
      close: () => { tone(560, 0, 0.08, "triangle", 0.1); tone(640, 0.08, 0.1, "triangle", 0.1); },
      solve: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.16, "triangle", 0.14)),
      hint: () => tone(900, 0, 0.12, "sine", 0.1),
      go: () => { tone(440, 0, 0.1, "triangle", 0.12); tone(660, 0.1, 0.16, "triangle", 0.12); },
      chat: () => tone(600, 0, 0.04, "sine", 0.05),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      reveal: () => { tone(392, 0, 0.12, "triangle", 0.12); tone(330, 0.12, 0.2, "triangle", 0.12); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  function handleEvents(events, v) {
    if (!v) return;
    for (const ev of events || []) {
      if (ev.t === "turn") { if (ev.pi === v.me) { toast(v.phase === "play" ? "Du bist dran! Zeichne dein Wort." : "Du bist dran! Such dir ein Wort aus."); buzz([40, 60, 40]); sfx("turn"); } }
      else if (ev.t === "go") sfx("go");
      else if (ev.t === "guess") sfx(ev.close ? "close" : "guess");
      else if (ev.t === "solve") { pulse = ev.pi; sfx("solve"); if (ev.pi === v.me) buzz(30); }
      else if (ev.t === "hint") sfx("hint");
      else if (ev.t === "reveal") sfx("reveal");
      else if (ev.t === "chat") sfx("chat");
      else if (ev.t === "giveup") toast(ev.pi === v.me ? "Du hast aufgegeben." : `${v.players[ev.pi].name} gibt auf.`);
      else if (ev.t === "end") setTimeout(() => sfx(iWon(v) ? "win" : "reveal"), 500);
    }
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
      saveLocal();
      render();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // the computer in single player (online the server moves it); it only guesses
  let botT = null, botKey = null;
  function scheduleBot() {
    if (mode !== "local" || !L) { clearTimeout(botT); botKey = null; return; }
    const p = G.botPlan(L);
    if (!p) { clearTimeout(botT); botKey = null; return; }
    if (p.key === botKey) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botKey = null;
      if (mode !== "local" || !L) return;
      if ((window.Tutorial && Tutorial.held())) { scheduleBot(); return; }
      const q = G.botPlan(L);
      if (!q || q.key !== p.key) { scheduleBot(); return; }
      const a = G.botMove(L, q.pi), res = a ? G.act(L, q.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events.map((e) => G.redact(e, ME)), G.view(L, ME)); saveLocal(); render(); }
      else scheduleBot();
    }, p.delay);
  }
  function stopLocal() { clearTimeout(botT); botKey = null; store.del(K.local); L = null; mode = null; }

  // time in single player: hints, running out, next turn
  setInterval(() => {
    if (mode === "local" && L) {
      const ev = G.tick(L);
      if (ev.length) { handleEvents(ev, G.view(L, ME)); saveLocal(); render(); }
    }
    clock();
  }, 250);

  function clock() {
    if (!V || $("#game").hidden) return;
    const left = Math.max(0, endAt - Date.now()), timed = V.phase === "play" || V.phase === "choose";
    const bar = $("#timer");
    bar.hidden = !timed && V.phase !== "reveal";
    bar.firstElementChild.style.transform = `scaleX(${V.total ? Math.min(1, left / V.total) : 0})`;
    const low = V.phase === "play" && left <= 10000, warn = !low && V.phase === "play" && V.total > 0 && left <= V.total * 0.4;
    bar.classList.toggle("low", low); bar.classList.toggle("warn", warn);
    const sec = Math.ceil(left / 1000);
    $("#secs").textContent = timed ? sec + " s" : "";
    $("#secs").classList.toggle("low", low && timed); $("#secs").classList.toggle("warn", warn && timed);
    if (V.phase === "play" && sec !== lastSec && sec <= 5 && sec > 0) sfx("tick");
    lastSec = sec;
  }

  // ---------- rendering ----------
  function showScreen(id) {
    for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id;
  }

  function render() {
    if (mode === "local" && L) {
      V = G.view(L, ME);
      showScreen("game");
      renderGame();
      scheduleBot();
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
    const playing = V.phase === "choose" || V.phase === "play";
    const on = playing && V.cur === i;
    const cls = ["plate", on ? "active" : "", away ? "away" : "", pulse === i ? "pulse" : ""].join(" ");
    let tag = p.bot ? "" : away ? "offline" : i === V.me ? "du" : "";
    if (on) tag = V.phase === "choose" ? "wählt ein Wort" : "zeichnet";
    else if (playing && p.solved != null) tag = `+${p.solved}`;
    const rank = 1 + V.players.filter((q) => q.score > p.score).length;
    return `<div class="${cls}" data-seat="${i}">${playing && p.solved != null ? '<span class="tick">✓</span>' : ""}<span class="rank">#${rank}</span><span class="pav" aria-hidden="true">${p.avatar}</span>` +
      `<span class="pinfo"><span class="pname">${esc(p.name)}</span><span class="pmeta">${esc(tag) || ""}</span></span>` +
      `<span class="pscore">${p.score}</span>` +
      `${p.wins ? `<span class="pwins" title="Siege">${p.wins}</span>` : ""}</div>`;
  }

  // the word as boxes; for the guessers "_" is an empty box, revealed letters are filled (fresh ones flip in)
  function wordHTML(text, fresh, pat) {
    return Array.from(text).map((ch, i) => {
      if (ch === " ") return '<span class="gap"></span>';
      const known = !pat || ch !== "_";
      return `<span class="l${known ? " known" : ""}${fresh && fresh.includes(i) ? " rev" : ""}">${known ? esc(ch) : "_"}</span>`;
    }).join("");
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    const key = `${V.rid}:${V.turn}`;
    if (key !== turnKey) newTurn(key);
    endAt = Date.now() + V.left;
    $("#plates").innerHTML = V.players.map((_, i) => plateHTML(i)).join("");
    pulse = null;
    $("#roundInfo").innerHTML = `Runde <b>${V.cycle}</b> von ${V.rounds}`;

    const act = isActor(), play = V.phase === "play", choose = V.phase === "choose", reveal = V.phase === "reveal", over = V.phase === "roundEnd";
    const lt = V.lastTurn;
    $("#modeChip").textContent = over ? "" : `Runde ${V.cycle}/${V.rounds}`;
    $("#modeChip").hidden = over;

    // the word: the letters for the one who draws, boxes with the number of letters for the others
    const wl = $("#wordLine"), ws = $("#wordSub");
    wl.classList.remove("pat", "got", "x");
    if (reveal && lt) {
      wl.innerHTML = wordHTML(lt.word); wl.classList.add(lt.solvers.length ? "got" : "x");
      ws.textContent = lt.solvers.length ? `Erraten von ${lt.solvers.map((i) => (i === V.me ? "dir" : V.players[i].name)).join(", ")}` : lt.reason === "giveup" ? "Aufgegeben" : "Niemand hat es erraten";
    } else if (play && V.word) {
      wl.innerHTML = wordHTML(V.word) + `<span class="cnt">${V.count}</span>`;
      if (!act) wl.classList.add("got");
      ws.textContent = act ? "Dein Wort. Zeichne es!" : "Erraten! Jetzt kannst du nur noch mit den anderen Ratern schreiben.";
      prevPat = "";
    } else if (play && V.pattern) {
      const fresh = prevPat && prevPat.length === V.pattern.length ? Array.from(V.pattern).map((c, i) => (c !== prevPat[i] ? i : -1)).filter((i) => i >= 0) : [];
      wl.innerHTML = wordHTML(V.pattern, fresh, true) + `<span class="cnt">${V.count}</span>`; wl.classList.add("pat");
      wl.setAttribute("aria-label", `${V.count} Buchstaben, ${V.shown} verraten`);
      ws.textContent = `${V.count} Buchstaben${V.shown ? `, ${V.shown} verraten` : V.hints ? ", bald gibt es Hinweise" : ""}`;
      prevPat = V.pattern;
    } else if (choose) {
      wl.textContent = act ? "" : `${V.players[V.cur].name} wählt ein Wort`; ws.textContent = "";
    } else { wl.textContent = ""; ws.textContent = ""; }
    if (!play) prevPat = "";

    // the picture, the choice of words, or a card
    const showCanvas = play || reveal;
    $("#canvasWrap").hidden = !showCanvas;
    const picks = $("#picks");
    picks.hidden = !(choose && act);
    if (choose && act) {
      const k = `${V.rid}:${V.turn}`;
      if (picks.dataset.k !== k) {
        picks.dataset.k = k;
        picks.innerHTML = '<div class="pickhead">Dein Wort:</div>' + V.cands.map((c, i) => `<button type="button" data-i="${i}">${esc(c.text)}<small>${G.letterCount(c.text)} Buchstaben ${"★".repeat(c.d)}</small></button>`).join("");
      }
    } else picks.dataset.k = "";
    const card = $("#card");
    card.hidden = showCanvas || over || (choose && act);
    card.classList.toggle("go", choose);
    if (!card.hidden) {
      const who = V.players[V.cur] ? V.players[V.cur].name : "";
      $("#cardBig").textContent = "✏️";
      $("#cardTitle").textContent = `${who} wählt ein Wort`;
      $("#cardHelp").textContent = V.me >= 0 ? "Gleich kannst du raten." : "Du schaust zu.";
    }
    if (showCanvas) { sizeCanvas(); $("#canvasWrap").classList.toggle("watch", !canDraw()); }
    if (mode === "online" && !act && (play || reveal) && V.dn !== dn) requestSync();

    // the chat: guesses (fresh lines pop in); what only some may see is already filtered by the server
    const fe = $("#feed");
    fe.innerHTML = V.feed.map((f) => {
      const cls = [f.solved ? "ok" : "", f.priv ? "priv" : "", f.close ? "close" : "", f.n > feedSeen ? "fresh" : ""].join(" ").trim();
      const name = f.pi === V.me ? "Du" : V.players[f.pi].name;
      return f.solved ? `<div class="${cls}"><span class="who2">${esc(name)}</span><span class="txt">${f.pi === V.me ? "hast" : "hat"} es erraten!</span><span class="near">+${f.pts}</span></div>`
        : `<div class="${cls}"><span class="who2">${esc(name)}:</span><span class="txt">${esc(f.text)}</span>${f.close ? '<span class="near">nah dran!</span>' : ""}</div>`;
    }).join("");
    if (V.feed.length) feedSeen = Math.max(feedSeen, V.feed[V.feed.length - 1].n);
    fe.scrollTop = fe.scrollHeight;

    // dock
    let who = "", hint = "", av = "";
    if (over) {
      const w = V.last.winners;
      who = !w.length ? "Keiner hat gepunktet" : w.length > 1 ? "Unentschieden" : w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`;
      av = w.length ? V.players[w[0]].avatar : "🤷";
      hint = "Spiel vorbei.";
    } else if (reveal && lt) {
      av = V.players[lt.pi].avatar;
      who = lt.solvers.length ? "Erraten!" : "Nicht erraten";
      hint = lt.solvers.length ? `${lt.pi === V.me ? "Du bekommst" : V.players[lt.pi].name + " bekommt"} ${lt.drawerPts} Punkte fürs Zeichnen.` : "Gleich geht's weiter.";
    } else {
      const P = V.players[V.cur];
      av = P.avatar;
      if (act && choose) { who = "Wähle ein Wort"; hint = "Tippe eins an. Sonst nehme ich nach 15 Sekunden eins."; }
      else if (act) { who = "Du zeichnest"; hint = "Zeichne mit dem Finger oder der Maus. Nicht schreiben!"; }
      else if (canChat() && V.players[V.me].solved == null) { who = "Rate mit!"; hint = `${P.name} zeichnet.`; }
      else if (play && V.me >= 0) { who = "Erraten!"; hint = "Schreib nur mit den anderen Ratern."; }
      else { who = choose ? `${P.name} wählt ein Wort` : `${P.name} zeichnet`; hint = V.me < 0 ? "Du schaust zu." : "Gleich geht's los."; }
    }
    $("#whoAv").textContent = av;
    $("#whoName").textContent = who;
    $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", act);

    $("#tools").hidden = !canDraw();
    const gf = $("#guessForm"), showForm = canChat();
    const inp = $("#guessInput");
    inp.placeholder = V.me >= 0 && V.players[V.me].solved != null ? "Nur für Erratende …" : "Dein Tipp …";
    // the field stays where it is and keeps the focus: the keyboard on a phone stays open between guesses
    if (gf.hidden && showForm && matchMedia("(hover:hover)").matches) setTimeout(() => inp.focus(), 0);
    gf.hidden = !showForm;
    $("#giveBtn").hidden = !act;
    $("#giveBtn").textContent = choose ? "Überspringen" : "Aufgeben";
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = "";
    clock();

    $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.round}:${V.last.winners.join(",")}`;
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (iWon(V)) setTimeout(() => confetti(), 700);
      }
    }
  }

  function newTurn(key) {
    turnKey = key; prevPat = ""; lastSec = -1;
    feedSeen = V.feed.length ? V.feed[V.feed.length - 1].n : -1;
    $("#guessInput").value = "";
    strokes = []; dn = 0; pend = []; drawing = false;
    if (mode === "local" && L && L.draw && L.draw.length) { strokes = L.draw.map((s) => (s.f ? { f: 1, c: s.c, w: 0, p: s.p.slice() } : { c: s.c, w: s.w, p: s.p.slice() })); dn = L.dn || 0; }
    else if (mode === "online" && V.dn > 0) { requestSync(true); if (isActor()) waitSync = Date.now() + 2000; }
    paintSoon();
  }

  $("#giveBtn").addEventListener("click", () => doAct({ t: "giveup" }));
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });
  $("#guessForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = $("#guessInput"), text = inp.value.trim();
    inp.focus({ preventScroll: true }); // after sending, the cursor is back in the field: type the next guess right away
    if (!text || !canChat()) return;
    inp.value = "";
    buzz(8);
    doAct({ t: "guess", text });
  });
  // tapping "Senden" must not take the focus (and close the keyboard on a phone)
  $("#sendBtn").addEventListener("pointerdown", (e) => e.preventDefault());
  $("#picks").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) doAct({ t: "pick", i: +b.dataset.i }); });

  // ---------- the drawing ----------
  const PAL = G.PALETTE, WID = G.WIDTHS, cv = $("#board"), cx = cv.getContext("2d");
  let strokes = [], dn = 0, pend = [], drawing = false, penId = null, syncAt = 0, waitSync = 0, flushT = null, paintQ = false;
  let pen = { c: 0, w: 1, fill: false };
  const points = () => strokes.reduce((n, s) => n + s.p.length / 2, 0);

  // bucket: fills the area around (x, y) with the colour; nearly-equal pixels count as the same area (soft edges)
  function floodFill(x, y, colour) {
    const W = cv.width, H = cv.height, sc = W / G.CANVAS_W;
    const sx = Math.max(0, Math.min(W - 1, Math.round(x * sc))), sy = Math.max(0, Math.min(H - 1, Math.round(y * sc)));
    const img = cx.getImageData(0, 0, W, H), d = img.data;
    const f = parseInt(colour.slice(1), 16), fr = f >> 16, fg = (f >> 8) & 255, fb = f & 255;
    const o = (sy * W + sx) * 4, tr = d[o], tg = d[o + 1], tb = d[o + 2];
    if (Math.abs(tr - fr) + Math.abs(tg - fg) + Math.abs(tb - fb) < 12) return;
    const diff = (i) => Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb);
    const same = (i) => diff(i) < 40; // strict: the soft edge of a stroke must not be eaten
    const seen = new Uint8Array(W * H), stack = [sx, sy];
    const put = (px, py) => { const i = (py * W + px) * 4; d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = 255; seen[py * W + px] = 1; };
    while (stack.length) {
      const py = stack.pop(); let px = stack.pop();
      while (px >= 0 && !seen[py * W + px] && same((py * W + px) * 4)) px--;
      px++;
      let up = false, down = false;
      while (px < W && !seen[py * W + px] && same((py * W + px) * 4)) {
        put(px, py);
        if (py > 0) { const ok = !seen[(py - 1) * W + px] && same(((py - 1) * W + px) * 4); if (ok && !up) { stack.push(px, py - 1); up = true; } else if (!ok) up = false; }
        if (py < H - 1) { const ok = !seen[(py + 1) * W + px] && same(((py + 1) * W + px) * 4); if (ok && !down) { stack.push(px, py + 1); down = true; } else if (!ok) down = false; }
        px++;
      }
    }
    // the soft fringe of a stroke (between its colour and the area) gets the new colour too, so no light halo stays; the dark core of the stroke stays
    for (let pass = 0; pass < 2; pass++) {
      const add = [];
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const k = py * W + px;
        if (seen[k]) continue;
        if ((px > 0 && seen[k - 1]) || (px < W - 1 && seen[k + 1]) || (py > 0 && seen[k - W]) || (py < H - 1 && seen[k + W])) { if (diff(k * 4) < 400) add.push(px, py); }
      }
      for (let i = 0; i < add.length; i += 2) put(add[i], add[i + 1]);
    }
    cx.putImageData(img, 0, 0);
  }
  function strokePath(s, sc) {
    if (s.f) { floodFill(s.p[0], s.p[1], PAL[s.c]); return; }
    cx.strokeStyle = PAL[s.c]; cx.lineWidth = WID[s.w] * sc; cx.lineCap = cx.lineJoin = "round";
    cx.beginPath(); cx.moveTo(s.p[0] * sc, s.p[1] * sc);
    if (s.p.length < 4) cx.lineTo(s.p[0] * sc + 0.01, s.p[1] * sc);
    for (let i = 2; i < s.p.length; i += 2) cx.lineTo(s.p[i] * sc, s.p[i + 1] * sc);
    cx.stroke();
  }
  function paint() {
    paintQ = false;
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
    const sc = cv.width / G.CANVAS_W;
    for (const s of strokes) strokePath(s, sc);
  }
  function paintSoon() { if (!paintQ) { paintQ = true; requestAnimationFrame(paint); } }
  function sizeCanvas() {
    const w = Math.min(1400, Math.round(cv.clientWidth * (window.devicePixelRatio || 1)));
    if (w && Math.abs(cv.width - w) > 1) { cv.width = w; cv.height = Math.round(w * G.CANVAS_H / G.CANVAS_W); paintSoon(); }
  }
  if (window.ResizeObserver) new ResizeObserver(() => { if (!$("#canvasWrap").hidden) sizeCanvas(); }).observe($("#canvasWrap"));

  // the same bookkeeping as the server (game.js draw)
  function applyOps(ops) {
    for (const op of ops) {
      if (op[0] === "b") strokes.push({ c: op[1], w: op[2], p: [op[3], op[4]] });
      else if (op[0] === "f") strokes.push({ f: 1, c: op[1], w: 0, p: [op[2], op[3]] });
      else if (op[0] === "m" && strokes.length) { const s = strokes[strokes.length - 1]; for (let i = 1; i < op.length; i++) s.p.push(op[i]); }
      else if (op[0] === "u") strokes.pop();
      else if (op[0] === "x") strokes.length = 0;
    }
  }
  function requestSync(force) {
    const now = Date.now();
    if (!force && now - syncAt < 800) return;
    syncAt = now; wsSend({ t: "drawsync" });
  }
  function onDraw(m) {
    if (!V || (isActor() && !(m.full && waitSync))) return; // my own page already shows what I drew; after a reload it comes from the server
    if (m.full) { waitSync = 0; strokes = (m.strokes || []).map((s) => (s.f ? { f: 1, c: s.c, w: 0, p: s.p.slice() } : { c: s.c, w: s.w, p: s.p.slice() })); dn = m.n; }
    else if (m.from === dn) { applyOps(m.ops); dn = m.n; }
    else { requestSync(); return; }
    paintSoon();
  }

  // send what was drawn in small batches (about 10 per second, well below the server's limit)
  function flush() {
    clearTimeout(flushT); flushT = null;
    if (!pend.length) return;
    const ops = pend; pend = [];
    let chunk = [], nums = 0;
    const out = () => {
      if (!chunk.length) return;
      if (mode === "local") G.draw(L, ME, chunk); else wsSend({ t: "draw", ops: chunk });
      chunk = []; nums = 0;
    };
    for (const op of ops) {
      if (chunk.length >= 60 || nums + op.length > 500) out();
      chunk.push(op); nums += op.length;
    }
    out();
  }
  const queue = (op) => { pend.push(op); if (!flushT) flushT = setTimeout(flush, 100); };
  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    return [Math.max(0, Math.min(G.CANVAS_W, Math.round((e.clientX - r.left) / r.width * G.CANVAS_W))), Math.max(0, Math.min(G.CANVAS_H, Math.round((e.clientY - r.top) / r.height * G.CANVAS_H)))];
  };
  cv.addEventListener("pointerdown", (e) => {
    if (!canDraw() || drawing || (e.pointerType === "mouse" && e.button !== 0)) return; // one finger draws, a second one (or the palm) does not
    e.preventDefault();
    if (Date.now() < waitSync) return; // the page is still being fetched after a reload
    if (strokes.length >= 400 || points() >= 7990) { toast("Die Zeichenfläche ist voll. Lösche etwas."); sfx("bad"); return; }
    if (pen.fill) { // bucket: one tap fills an area
      const [fx, fy] = pos(e), fs = { f: 1, c: pen.c, w: 0, p: [fx, fy] };
      strokes.push(fs); queue(["f", fs.c, fx, fy]); strokePath(fs, 1); flush();
      return;
    }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    drawing = true; penId = e.pointerId;
    const [x, y] = pos(e), s = { c: pen.c, w: pen.w, p: [x, y] };
    strokes.push(s); queue(["b", s.c, s.w, x, y]);
    strokePath(s, cv.width / G.CANVAS_W);
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drawing || e.pointerId !== penId || !canDraw() || !strokes.length) return;
    e.preventDefault();
    const s = strokes[strokes.length - 1], sc = cv.width / G.CANVAS_W;
    for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : null) || [e]) {
      if (points() >= 8000) break;
      const [x, y] = pos(ev), lx = s.p[s.p.length - 2], ly = s.p[s.p.length - 1];
      if (Math.abs(x - lx) + Math.abs(y - ly) < 2) continue;
      s.p.push(x, y);
      cx.strokeStyle = PAL[s.c]; cx.lineWidth = WID[s.w] * sc; cx.lineCap = cx.lineJoin = "round";
      cx.beginPath(); cx.moveTo(lx * sc, ly * sc); cx.lineTo(x * sc, y * sc); cx.stroke();
      const last = pend[pend.length - 1];
      if (last && last[0] === "m" && last.length < 200) last.push(x, y); else queue(["m", x, y]);
    }
  });
  const up = (e) => { if (!drawing || e.pointerId !== penId) return; drawing = false; flush(); };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("contextmenu", (e) => e.preventDefault());


  function buildTools() {
    const t = $("#tools");
    t.innerHTML = `<div class="swgrid">${PAL.map((c, i) => `<button type="button" class="sw${i === PAL.length - 1 ? " erase" : ""}" data-c="${i}" style="background:${c}" aria-label="${i === PAL.length - 1 ? "Radierer" : "Farbe " + (i + 1)}" aria-pressed="${i === pen.c}">${i === PAL.length - 1 ? "⌫" : ""}</button>`).join("")}</div>` +
      `<div class="toolgrp">${WID.map((w, i) => `<button type="button" class="wd" data-w="${i}" aria-label="Dicke ${i + 1}" aria-pressed="${!pen.fill && i === pen.w}"><i style="width:${4 + i * 4}px;height:${4 + i * 4}px"></i></button>`).join("")}</div>` +
      `<div class="toolgrp"><button type="button" class="tool${pen.fill ? " active" : ""}" data-fill="1" aria-pressed="${pen.fill}" aria-label="Farbeimer">🪣<span class="lbl"> Füllen</span></button>` +
      '<button type="button" class="tool" data-u="1" aria-label="Rückgängig">↶ Zurück</button><button type="button" class="tool" data-x="1" aria-label="Alles löschen">Löschen</button></div>';
  }
  buildTools();
  $("#tools").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || !canDraw()) return;
    if (b.dataset.c != null) pen.c = +b.dataset.c;
    else if (b.dataset.w != null) { pen.w = +b.dataset.w; pen.fill = false; }
    else if (b.dataset.fill) pen.fill = !pen.fill;
    else if (b.dataset.u) { drawing = false; flush(); if (strokes.length) { strokes.pop(); queue(["u"]); paintSoon(); flush(); } }
    else if (b.dataset.x) { drawing = false; flush(); if (strokes.length) { strokes.length = 0; queue(["x"]); paintSoon(); flush(); } }
    for (const x of $("#tools").querySelectorAll("[data-c]")) x.setAttribute("aria-pressed", String(+x.dataset.c === pen.c));
    for (const x of $("#tools").querySelectorAll("[data-w]")) x.setAttribute("aria-pressed", String(!pen.fill && +x.dataset.w === pen.w));
    const fb = $("#tools").querySelector("[data-fill]"); fb.setAttribute("aria-pressed", String(pen.fill)); fb.classList.toggle("active", pen.fill);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (open) $(open).hidden = true;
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
    const order = V.players.map((p, i) => i).sort((a, b) => V.players[b].score - V.players[a].score);
    el.innerHTML = order.map((i) => {
      const p = V.players[i], you = i === V.me ? " (du)" : "";
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${you}<small>${p.score} Punkte</small></span>` +
        `<b>${p.wins} ${p.wins === 1 ? "Sieg" : "Siege"}</b></li>`;
    }).join("");
  }

  function renderRoundEnd() {
    const last = V.last, w = last.winners;
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = !w.length ? "Keiner hat gepunktet" : w.length > 1 ? "Unentschieden!" : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`}!`;
    $("#reText").textContent = `${last.top} Punkte nach ${last.turns} ${last.turns === 1 ? "Zug" : "Zügen"}.`;
    scoreList($("#reScores"), w);
    $("#reHist").innerHTML = V.hist.map((h) => {
      const n = V.players.length - 1;
      return `<li><span><b>${esc(h.word)}</b></span><span>${esc(V.players[h.pi].name)} · ${h.solvers.length}/${n} erraten</span></li>`;
    }).join("");
    UI.roundEndFooter({ over: true, next: "Neues Spiel" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot);
    if (i < 0) return;
    profile.result("scribble", key, { won: V.last.winners.includes(i), draw: !V.last.winners.length, online: mode === "online" });
  }

  // ---------- start screen ----------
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
    $("#roundsLocal").innerHTML = segHTML(ROUNDS, roundsLocal);
    $("#timeLocal").innerHTML = segHTML(TIMES, timeLocal);
    $("#wordsLocal").innerHTML = segHTML(WORDS, wordsLocal);
    $("#hintsLocal").innerHTML = segHTML(HINTS, hintsLocal);
    $("#levelLocal").innerHTML = segHTML(LEVELS, levelLocal);

    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(", ")} · Zug ${saved.turn} von ${saved.turns}`;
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
      msg(m) { if (m.t === "draw") onDraw(m); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error(m) {},
      left() { R = null; mode = null; turnKey = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "scribble",
    early: (V) => ({ part: (V.turn - 1) / V.turns, score: V.players.map((p) => p.score), show: (i) => V.players[i].score + " Punkte" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, html, cur] of [["#roundsOnline", (c) => segHTML(ROUNDS, c), R.rounds], ["#timeOnline", (c) => segHTML(TIMES, c), R.time], ["#wordsOnline", (c) => segHTML(WORDS, c), R.words], ["#hintsOnline", (c) => segHTML(HINTS, c), R.hints], ["#levelOnline", (c) => segHTML(LEVELS, c), R.level || 2]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = html(cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V && $("#menuScores")) scoreList($("#menuScores"), []);
        if ($("#menuRules")) $("#menuRules").textContent = V ? `${V.rounds} Runden · ${V.time} s · ${V.words} ${V.words === 1 ? "Wort" : "Wörter"} · ${V.hints} Hinweise` : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { L = G.newGame(L.players.map((p) => ({ name: p.name, bot: p.bot, avatar: p.avatar })), { rounds: L.rounds, time: L.time, words: L.words, hints: L.hintCount, level: L.level }); turnKey = null; peek = false; saveLocal(); render(); }),
          UI.endGame(() => { stopLocal(); render(); })
        );
      },
      player(box) {
        if (V && isActor()) box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: () => false
    }
  });
  function wsSend(m) { return UI.send(m); }

  // avatar picker on the start screen
  Spieleabend.avatarPicker();

  const hostSet = (key, v) => { if (R && R.you === R.host) wsSend({ t: "settings", [key]: v }); };
  for (const [id, key] of [["rounds", "rounds"], ["time", "time"], ["words", "words"], ["hints", "hints"], ["level", "level"]]) {
    $(`#${id}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) hostSet(key, +b.dataset.v); });
  }
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });
  const localPick = (id, key, set) => $(id).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { set(+b.dataset.v); store.set(K[key], +b.dataset.v); renderHome(); } });
  localPick("#roundsLocal", "rounds", (v) => { roundsLocal = v; });
  localPick("#timeLocal", "time", (v) => { timeLocal = v; });
  localPick("#wordsLocal", "words", (v) => { wordsLocal = v; });
  localPick("#hintsLocal", "hints", (v) => { hintsLocal = v; });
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
    wsSend({ t: "create", name: n, rounds: roundsLocal, time: timeLocal, words: wordsLocal, hints: hintsLocal, level: levelLocal, avatar: myAvatar });
  });

  function startLocal(state) {
    L = state; mode = "local"; peek = false; turnKey = null;
    saveLocal(); render(); wake();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, { rounds: roundsLocal, time: timeLocal, words: wordsLocal, hints: hintsLocal, level: levelLocal }));
  });
  $("#resumeBtn").addEventListener("click", () => {
    const s = store.get(K.local); if (!s) return render();
    startLocal(G.resume(s));
  });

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
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (mode) wake();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && (store.get(K.online) && !code)) UI.resume();
  UI.detectServer("scribble-server", "scribble").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
