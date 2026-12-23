// Würfelpoker UI: single player and online rooms share one table. All dice and holds are
// public, so everybody watches every roll.
(() => {
  "use strict";
  const G = window.DiceGame;
  // an old cached game.js next to a new app.js: reload once instead of breaking
  if (!G || !G.RULES || !G.evaluate) {
    let tried = false;
    try { tried = sessionStorage.getItem("wuerfelpoker.reloaded") === "1"; sessionStorage.setItem("wuerfelpoker.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    return;
  }
  try { sessionStorage.removeItem("wuerfelpoker.reloaded"); } catch (e) {}

  const $ = (s) => document.querySelector(s);
  const K = { local: "wuerfelpoker.v1",
    online: "wuerfelpoker.online", me: "wuerfelpoker.me", avatar: "wuerfelpoker.avatar", rules: "wuerfelpoker.rules",
    level: "wuerfelpoker.level", look: "wuerfelpoker.look", sound: "wuerfelpoker.sound" };
  const store = Spieleabend.store;
  const GOALS = [[3, "3 Siege"], [5, "5 Siege"], [7, "7 Siege"], [0, "Eine Runde"]];

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false; // in the waiting room, but watching the game that runs
  let V = null;           // view on screen
  let server = null, serverState = "checking";
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: "wuerfelpoker.opp", max: 8, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let goalLocal = 5;
  let localLevel = G.BOT_LEVELS[store.get(K.level)] ? store.get(K.level) : "normal";
  let localRules = G.normRules(store.get(K.rules) || {});
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const isBot = (i) => !!(V && V.players[i] && V.players[i].bot);
  const myTurn = () => !!V && V.phase === "play" && V.cur === V.me && !isBot(V.cur) && !hold;
  const who = (i) => (mode === "online" && V && i === V.me ? "Du" : V.players[i].name);

  // pips on a 3x3 grid (cells 1-9); the one is red like on classic dice
  const FACES = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const pips = (v) => (FACES[v] || []).map((c) => `<i${v === 1 ? ' class="one"' : ""} style="grid-area:${Math.ceil(c / 3)}/${((c - 1) % 3) + 1}"></i>`).join("");
  const dieHTML = (v, cls = "") => `<span class="die ${cls}" data-v="${v}">${pips(v)}</span>`;
  const miniDice = (dice) => (dice || []).slice().sort((a, b) => b - a).map((v) => dieHTML(v, "mini")).join("");

  const { toast, confetti, showBubble } = Spieleabend;
  Spieleabend.followTurn("#players", ".pcard.active"); // the player on turn scrolls into view

  // ---------- sound ----------
  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound, vol: 0.15,
    effects: ({ tone }) => ({
      rattle: (n) => { for (let i = 0; i < 5 + n * 2; i++) tone(160 + Math.random() * 260, i * 0.045 + Math.random() * 0.02, 0.03, "triangle", 0.12); },
      land: () => tone(220, 0, 0.06, "triangle", 0.18),
      hold: () => tone(760, 0, 0.05, "sine", 0.1),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      big: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.18, "square", 0.06)),
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16)),
      pop: () => tone(740, 0, 0.06, "sine", 0.12)
    })
  });

  // ---------- single player (with computers) ----------
  const lBot = (i) => !!(L && L.players[i] && L.players[i].bot);
  const localViewer = () => L.players.findIndex((p) => !p.bot);
  let botT = null, botKey = null;
  function scheduleLocalBot() {
    if (mode !== "local" || !L || L.phase !== "play" || !lBot(L.cur)) { clearTimeout(botT); botKey = null; return; }
    const key = `${L.round}:${L.turn}:${L.seq}`;
    if (key === botKey) return;
    clearTimeout(botT); botKey = key;
    const wait = Math.max(0, holdUntil - Date.now());
    botT = setTimeout(() => {
      botKey = null;
      if (mode !== "local" || !L || !lBot(L.cur)) return;
      if ((window.Tutorial && Tutorial.held())) { scheduleLocalBot(); return; }
      const a = G.suggest(G.view(L, L.cur), G.botLevel(L, L.cur, localLevel)) || { t: "stop" };
      if (!doAct(a, L.cur) && a.t !== "stop") doAct({ t: L.rolls ? "stop" : "roll" }, L.cur);
    }, wait + 750 + Math.random() * 650);
  }

  // ---------- actions ----------
  function doAct(a, actor) {
    if (mode === "local") {
      const pi = actor == null ? L.cur : actor;
      const res = G.act(L, pi, a);
      if (!res.ok) { if (!lBot(pi)) toast(res.error); return false; }
      handleEvents(res.events);
      store.set(K.local, L);
      render();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // events drive the animations: a roll tumbles the dice that were not held, and a
  // finished turn stays on the table for a moment so everybody sees the result
  let rollAnim = null;      // { which, dice } for the next tray render
  let hold = null, holdUntil = 0, holdT = null;
  function handleEvents(events, players) {
    for (const ev of events || []) {
      if (ev.t === "rolled") {
        // the next player already rolls: stop showing the previous result
        if (hold && hold.pi !== ev.pi) { hold = null; clearTimeout(holdT); }
        rollAnim = { which: ev.which, dice: ev.dice }; sfx("rattle", ev.which.length); buzz(20);
      }
      if (ev.t === "hold") sfx("hold");
      if (ev.t === "playoff") { toast(`Gleichstand! Stechen: ${ev.pis.map((i) => (players || L.players)[i].name).join(" und ")}`); sfx("big"); }
      if (ev.t === "done") {
        const ps = players || (L && L.players);
        const r = ev.result || (ps && ps[ev.pi] && ps[ev.pi].result);
        const rolled = events.find((e) => e.t === "rolled" && e.pi === ev.pi);
        const dice = rolled ? rolled.dice : r ? r.dice : null;
        if (dice) {
          hold = { pi: ev.pi, dice, keep: [false, false, false, false, false], rolls: r ? r.rolls : 0, label: r ? r.label : "" };
          const ms = (rolled ? 900 : 0) + 1500;
          holdUntil = Date.now() + ms;
          clearTimeout(holdT); holdT = setTimeout(() => { hold = null; render(); }, ms);
          if (r && r.cat >= 6) setTimeout(() => sfx("big"), rolled ? 800 : 0);
        }
      }
    }
  }

  function tryRoll() {
    if (!myTurn()) return;
    if (V.rolls >= V.maxRolls) return;
    if (V.rolls && V.hold.every(Boolean)) { toast("Du behältst alle Würfel. Tippe „Fertig“ oder lass einen los."); return; }
    doAct({ t: "roll" });
  }
  function tryStop() { if (myTurn() && V.rolls) doAct({ t: "stop" }); }
  let holdBefore = null; // the dice as the server knows them, while a tap is on its way
  function toggleHold(i) {
    if (!myTurn()) { if (V && V.phase === "play") toast(`${V.players[V.cur].name} ist dran.`); return; }
    if (!V.rolls) { toast("Erst würfeln, dann Würfel behalten."); return; }
    if (V.rolls >= V.maxRolls || rolling) return;
    // show it at once; the server confirms a moment later
    const before = V.hold.slice();
    V.hold[i] = !V.hold[i]; renderTray();
    if (!doAct({ t: "hold", i })) { V.hold = before; renderTray(); }
    else if (mode === "online") holdBefore = holdBefore || before;
  }
  function showHint() {
    if (!myTurn()) return;
    const a = G.suggest(V, "normal");
    if (!a) return;
    if (a.t === "roll" && !V.rolls) return toast("Tipp: Einfach würfeln.");
    if (a.t === "stop") return toast(`Tipp: Aufhören, ${V.hand ? V.hand.name : "das"} ist gut.`);
    const keep = a.t === "hold" ? a.keep : V.hold;
    const vals = V.dice.filter((_, i) => keep[i]);
    toast(vals.length ? `Tipp: Behalte ${vals.join(", ")} und würfle den Rest neu.` : "Tipp: Alles neu würfeln.");
    document.querySelectorAll("#dice .die").forEach((d, i) => { if (keep[i]) d.animate([{ transform: "translateY(-6px)" }, { transform: "translateY(0)" }], { duration: 300, iterations: 3 }); });
  }

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }

  function render() {
    renderRanks(mode === "local" && L ? L.rules : R && R.rules ? R.rules : localRules);
    if (mode === "local" && L) {
      V = G.view(L, localViewer());
      showScreen("game"); renderGame();
      scheduleLocalBot();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null; $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  let lastTurnKey = null;
  function renderGame() {
    const me = V.players[V.me];
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b>${V.playoff ? " · <b>Stechen</b>" : ""}${V.goal ? ` · bis ${V.goal} Siege` : " · eine Runde"}${me && mode === "online" ? ` · du: <b>${me.score}</b>` : ""}`;
    $("#reactBtn").hidden = mode !== "online";
    renderPlayers();
    renderTray();
    renderDock();
    const key = `${V.rid}:${V.round}:${V.turn}`;
    Spieleabend.mine(myTurn());
    if (key !== lastTurnKey && lastTurnKey !== null && myTurn()) { sfx("turn"); buzz([40, 60, 40]); }
    lastTurnKey = key;
    const showEnd = V.phase === "roundEnd" && !hold;
    $("#roundEnd").hidden = !showEnd;
    if (showEnd) renderRoundEnd();
  }

  function renderPlayers() {
    const members = mode === "online" && R ? R.members : null;
    const order = V.order && V.order.length ? V.order : V.players.map((_, i) => i);
    const winners = V.phase === "roundEnd" && V.last ? V.last.winners : [];
    const activePi = hold ? hold.pi : V.cur;
    $("#players").innerHTML = order.map((i) => {
      const p = V.players[i], active = V.phase === "play" && i === activePi;
      const away = members && members[i] && !members[i].online;
      let res = "", hand = "wartet";
      if (p.result) { res = miniDice(p.result.dice); hand = p.result.label; }
      else if (active) { hand = V.rolls ? `würfelt · Wurf ${V.rolls}/${V.maxRolls}` : "ist dran"; res = V.rolls ? miniDice(V.dice) : ""; }
      else if (V.phase === "roundEnd") hand = "hat nicht gewürfelt";
      return `<div class="pcard${active ? " active" : ""}${winners.includes(i) ? " win" : ""}" data-seat="${i}" style="${away ? "opacity:.5" : ""}">` +
        `<div class="who"><span class="av">${p.avatar || (p.bot ? window.SAAvatars.BOT : "")}</span><span class="nm">${esc(i === V.me && mode === "online" ? `${p.name} (du)` : p.name)}</span><span class="wins" title="Siege">${p.score}</span></div>` +
        `<div class="res">${res}</div><div class="hand">${esc(hand)}</div></div>`;
    }).join("");
  }

  // the five big dice; built once, then only faces and classes change so animations run
  let rolling = false;
  function renderTray() {
    const src = hold || { pi: V.cur, dice: V.dice, keep: V.hold, rolls: V.rolls };
    const box = $("#dice");
    if (box.children.length !== G.DICE) {
      box.innerHTML = Array.from({ length: G.DICE }, (_, i) => `<div class="slot" data-i="${i}">${dieHTML(1)}<span class="keep">BEHALTEN</span></div>`).join("");
    }
    const blank = !src.rolls && !hold;
    const p = V.players[src.pi];
    Spieleabend.skin.set(box, "die", src.pi === V.me ? { me: true } : UI.look(src.pi) ? { eq: UI.look(src.pi).eq } : null); // the roller's own dice, from the visiting card in the room
    $("#turnWho").innerHTML = V.phase === "roundEnd" && !hold ? "Runde vorbei"
      : `<span class="av">${p.avatar || (p.bot ? window.SAAvatars.BOT : "")}</span><span>${esc(src.pi === V.me && mode === "online" ? "Du" : p.name)}${hold ? "" : src.pi === V.me && mode === "online" ? " bist dran" : " ist dran"}</span>`;
    $("#pips").innerHTML = Array.from({ length: G.MAX_ROLLS }, (_, k) =>
      `<i class="${k < src.rolls ? "used" : ""}${k >= (hold ? G.MAX_ROLLS : V.maxRolls) ? " gone" : ""}"></i>`).join("");
    const can = myTurn() && V.rolls > 0 && V.rolls < V.maxRolls;
    const anim = rollAnim; rollAnim = null;
    [...box.children].forEach((slot, i) => {
      const d = slot.firstElementChild, v = src.dice[i];
      slot.classList.toggle("held", !!src.keep[i] && !blank);
      d.classList.toggle("held", !!src.keep[i] && !blank);
      d.classList.toggle("can", can);
      d.classList.toggle("blank", blank);
      if (anim && anim.which.includes(i) && !matchMedia("(prefers-reduced-motion: reduce)").matches) tumble(d, anim.dice[i], anim.which.indexOf(i));
      else if (!d.classList.contains("rolling") && d.dataset.v !== String(v)) { d.dataset.v = v; d.innerHTML = pips(v); }
      d.setAttribute("aria-label", blank ? "Würfel" : `${v}${src.keep[i] ? ", behalten" : ""}`);
    });
    // hand name, shown after the dice have landed
    const handNow = hold ? { label: hold.label } : V.hand;
    const setHand = () => {
      const hn = $("#handName");
      const name = V.phase === "roundEnd" && !hold ? "" : blank ? "" : handNow ? handNow.label.replace(/ \(.*\)$/, "") : "";
      if (hn.textContent !== name) { hn.textContent = name; hn.classList.remove("pop"); void hn.offsetWidth; hn.classList.add("pop"); }
      const detail = handNow && /\((.*)\)/.exec(handNow.label);
      $("#handSub").textContent = blank ? (V.phase === "play" ? "Noch nicht gewürfelt" : "") : detail ? detail[1] : "";
      renderOdds();
    };
    if (anim) { $("#handSub").textContent = ""; rolling = true; clearTimeout(renderTray.t); renderTray.t = setTimeout(() => { rolling = false; setHand(); sfx("land"); renderDock(); }, 760 + 60 * anim.which.length); }
    else if (!rolling) setHand();
  }
  // for whoever is on turn: the hand to beat and how likely the next roll gets there
  function renderOdds() {
    const el = $("#odds"), parts = [];
    if (myTurn() && !hold && V.phase === "play") {
      const t = V.target != null ? V.players[V.target] : null;
      if (t) parts.push(`Zu schlagen: ${t.result.label.replace(/ \(.*\)$/, "")} (${esc(t.name)})`);
      if (V.rolls && V.rolls < V.maxRolls) {
        const o = G.odds(V.dice, V.hold, V.rules, t ? t.result : null), pc = (p) => (p > 0 && p < 0.01 ? "<1" : Math.round(p * 100)) + " %";
        parts.push(`Nächster Wurf: ${pc(o.better)} besser${o.beat != null ? `, ${pc(o.beat)} schlägt ${esc(t.name)}` : ""}`);
      }
    }
    el.innerHTML = parts.join(" · ");
  }
  function tumble(d, finalV, k) {
    const dur = 650 + k * 60;
    d.style.setProperty("--rt", dur + "ms");
    d.classList.remove("rolling"); void d.offsetWidth; d.classList.add("rolling");
    clearInterval(d._flick);
    d._flick = setInterval(() => { const r = 1 + Math.floor(Math.random() * 6); d.innerHTML = pips(r); }, 70);
    setTimeout(() => { clearInterval(d._flick); d.classList.remove("rolling"); d.dataset.v = finalV; d.innerHTML = pips(finalV); }, dur);
  }

  function renderDock() {
    const mine = myTurn();
    $("#dock").classList.toggle("myturn", mine);
    const left = V.maxRolls - V.rolls;
    let who_, hint;
    if (V.phase === "roundEnd") { who_ = "Runde vorbei"; hint = ""; }
    else if (hold) { const p = V.players[hold.pi]; who_ = `${hold.pi === V.me && mode === "online" ? "Dein" : `${p.name}s`} Ergebnis`; hint = hold.label; }
    else if (mine) {
      who_ = mode === "local" ? `${V.players[V.cur].name}, du bist dran` : "Du bist dran";
      hint = !V.rolls ? "Tippe auf Würfeln." : left ? "Tippe Würfel an, die du behalten willst, dann würfle den Rest." : "";
    } else {
      who_ = `${V.players[V.cur].name} würfelt`;
      hint = mode === "online" && V.me < 0 ? "Du schaust zu." : V.rolls ? "Gelb markierte Würfel werden behalten." : "Gleich geht's los.";
    }
    $("#whoName").textContent = who_;
    $("#whoHint").textContent = hint;
    const rb = $("#rollBtn"), sb = $("#stopBtn");
    rb.hidden = sb.hidden = mode === "online" && V.me < 0;
    rb.disabled = !mine || left <= 0 || rolling;
    sb.disabled = !mine || !V.rolls || rolling;
    rb.textContent = !V.rolls || !mine ? "Würfeln" : left === 1 ? "Letzter Wurf" : `Würfeln (${left} übrig)`;
    $("#hintBtn").hidden = !mine || !V.rolls;
    renderClock();
  }

  // online house rule: 30 s per turn, shown as a shrinking bar
  let clockKey = null;
  function renderClock() {
    const bar = $("#turnBar"), left = mode === "online" && R ? R.turnLeft : 0;
    if (!left || !V || V.phase !== "play") { bar.hidden = true; clockKey = null; return; }
    const key = `${V.rid}:${V.round}:${V.turn}`;
    if (clockKey === key) return;
    clockKey = key; bar.hidden = false; bar.classList.remove("low");
    const i = bar.firstElementChild;
    i.getAnimations().forEach((a) => a.cancel());
    i.animate([{ transform: `scaleX(${left / G.TURN_MS})` }, { transform: "scaleX(0)" }], { duration: left, easing: "linear", fill: "forwards" });
    clearTimeout(renderClock.t);
    renderClock.t = setTimeout(() => { if (clockKey === key) { bar.classList.add("low"); if (myTurn()) { toast("Noch 10 Sekunden!"); buzz(80); } } }, Math.max(0, left - 10000));
  }

  function rankingHTML(withResults) {
    const idx = V.players.map((_, i) => i);
    idx.sort((a, b) => {
      const ra = V.players[a].result, rb = V.players[b].result;
      if (withResults) { if (ra && rb) return G.compare(rb, ra) || V.players[b].score - V.players[a].score; if (ra || rb) return ra ? -1 : 1; }
      return V.players[b].score - V.players[a].score;
    });
    const winners = V.last ? V.last.winners : [];
    return idx.map((i) => {
      const p = V.players[i], r = p.result;
      return `<li class="${withResults && winners.includes(i) ? "win" : ""}"><span class="av">${p.avatar || (p.bot ? window.SAAvatars.BOT : "")}</span><span class="nm">${esc(p.name)}${mode === "online" && i === V.me ? " (du)" : ""}</span>` +
        `<span class="w">${p.score} ${p.score === 1 ? "Sieg" : "Siege"}</span>` +
        `<span class="res">${withResults ? (r ? `${miniDice(r.dice)}<span class="lbl">${esc(r.label)}</span>` : "nicht gewürfelt") : ""}</span></li>`;
    }).join("");
  }
  function histHTML() {
    const h = (V.history || []).slice().reverse();
    if (!h.length) return "";
    return `<tr><th>Runde</th><th>Sieger</th><th>Hand</th></tr>` + h.map((r) =>
      `<tr><td>${r.round}</td><td>${r.winners.map((i) => `${V.players[i].avatar || ""} ${esc(V.players[i].name)}`).join(", ") || "–"}</td><td>${esc(r.label.replace(/ \(.*\)$/, ""))}</td></tr>`).join("");
  }
  let confettiFor = null;
  function renderRoundEnd() {
    const last = V.last || { winners: [] }, w = last.winners;
    const names_ = w.map((i) => (mode === "online" && i === V.me ? "Du" : V.players[i].name));
    const verb = w.length > 1 ? "gewinnen" : names_[0] === "Du" ? "gewinnst" : "gewinnt";
    $("#reLabel").textContent = last.over ? "Spiel vorbei" : `Runde ${V.round} vorbei`;
    // several can share the win (same round, both over the goal): all of them are champions
    const top = Math.max(...V.players.map((p) => p.score));
    const champs = last.over ? V.players.map((p, i) => i).filter((i) => V.players[i].score === top) : [];
    const champNames = champs.map((i) => (mode === "online" && i === V.me ? "Du" : V.players[i].name));
    $("#reTitle").textContent = last.over
      ? `${champNames.join(" und ")} ${champs.length > 1 ? "gewinnen" : champNames[0] === "Du" ? "gewinnst" : "gewinnt"} das Spiel!`
      : w.length ? `${names_.join(" und ")} ${verb} mit ${last.label.replace(/ \(.*\)$/, "").replace(/^Zwei Paare$/, "Zwei Paaren")}!` : "Niemand hat gewürfelt.";
    $("#reRanking").innerHTML = rankingHTML(true);
    $("#reHist").innerHTML = histHTML();
    $("#reHistWrap").hidden = (V.history || []).length < 2;
    UI.roundEndFooter({ over: last.over, next: "Nächste Runde" });
    { const i = (mode === "online" ? V.me : V.players.findIndex((p) => !p.bot)); Spieleabend.feat(V.last.winners.includes(i) && V.last.label.startsWith("Fünfling"), "fuenfling"); }
    const k = `${V.rid}:${V.round}:${w.join(",")}`;
    if (confettiFor !== k) { confettiFor = k; if (w.some((i) => mode === "online" ? V.me < 0 || i === V.me : !V.players[i].bot)) { confetti(); sfx("win"); } const me = mode === "online" ? V.me : V.players.findIndex((p) => !p.bot); if (last.over && me >= 0) Spieleabend.profile.result("wuerfelpoker", k, { won: champs.includes(me), online: mode === "online" }); }
  }

  // ---------- start screen ----------
  const levelButtons = (cur) => Object.entries(G.BOT_LEVELS).map(([k, n]) => `<button type="button" data-level="${k}" aria-pressed="${k === cur}">${n}</button>`).join("");
  const goalButtons = (cur) => GOALS.map(([g, n]) => `<button type="button" data-goal="${g}" aria-pressed="${g === cur}">${n}</button>`).join("");
  const activeNames = (r) => G.RULES.filter((x) => r && r[x.k]).map((x) => x.name);
  function rulesHTML(r, editable, local) {
    return G.RULES.filter((x) => !(local && x.onlineOnly)).map((x) =>
      `<label class="toggle" for="rule-${local ? "l" : "o"}-${x.k}"><input type="checkbox" id="rule-${local ? "l" : "o"}-${x.k}" data-rule="${x.k}"` +
      `${r[x.k] ? " checked" : ""}${editable ? "" : " disabled"}><span>${x.name}<small>${x.desc}</small></span></label>`).join("");
  }
  function renderHome() {
    for (const b of document.querySelectorAll("#modeTabs button")) b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    $("#onlinePanel").hidden = tab !== "online" || !webHost;
    $("#onlineOff").hidden = tab !== "online" || webHost;
    $("#localPanel").hidden = tab !== "local";
    const sh = $("#serverHint");
    sh.hidden = serverState === "ok";
    sh.textContent = serverState === "checking" ? "Suche den Spiel-Server …" : "Unter dieser Adresse antwortet kein Würfelpoker-Server. „Einzelspieler“ geht immer.";
    $("#goalLocal").innerHTML = goalButtons(goalLocal);
    $("#myAvatar").textContent = myAvatar;
    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(", ")} · Runde ${saved.round}`;
    HOME.render();
    $("#levelLocal").innerHTML = levelButtons(localLevel);
    const box = $("#rulesLocal");
    if (!box.firstChild) box.innerHTML = rulesHTML(localRules, true, true);
    const on = activeNames(localRules).filter((n) => !G.RULES.find((x) => x.name === n).onlineOnly);
    $("#rulesLocalSum").textContent = on.length ? on.join(", ") : "keine";
    LOOK.render();
    // the hero: five dice, two of them held
    if (!$("#heroDice").firstChild) $("#heroDice").innerHTML = [6, 6, 3, 6, 1].map((v, i) => dieHTML(v, i === 0 || i === 3 ? "held" : "")).join("");
  }

  // ---------- lobby ----------

  // ---------- look ----------
  // ---------- look: table design and size (shared, kit.js), applied before anything is drawn ----------
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Würfelgröße" });

  // ---------- confetti ----------

  // ---------- reactions ----------
  // reactions float above everything (fixed), so the top edge of the screen or a scrolling
  // player strip can't clip them; near the top they show up below the player instead
  function bubble(pi, e, who) {
    const host = pi < 0 || pi === (R && R.you) ? $("#dock") : document.querySelector(`#players .pcard[data-seat="${pi}"]`);
    if (!host) return;
    const b = document.createElement("span");
    b.className = e.length > 2 ? "bubble text" : "bubble"; b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b); setTimeout(() => b.remove(), 2800); sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  // ---------- online connection ----------
  function wsSend(m) { return UI.send(m); }

  // ---------- events ----------
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });
  $("#goalLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-goal]"); if (b) { goalLocal = +b.dataset.goal; renderHome(); } });
  // ---------- waiting room and menu: shared (room-ui.js), plus this game's own parts ----------
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined(m) { mode = "online"; wake(); },
      room(m) { R = m; mode = "online"; holdBefore = null; if (m.view) handleEvents(m.events, m.view.players); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() { if (V) { if (holdBefore) V.hold = holdBefore; holdBefore = null; render(); } }, // undo an optimistic hold
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: 8,
    id: "wuerfelpoker",
    early: (V) => ({ part: V.goal ? Math.max((V.round - (V.phase === "roundEnd" ? 0 : 1)) / (V.goal * V.players.length), ...V.players.map((p) => p.score / V.goal)) : V.done / V.players.length, score: V.players.map((p) => p.score), show: (i) => V.players[i].score + (V.players[i].score === 1 ? " Punkt" : " Punkte") }),
    // goal, computer strength and house rules; the host picks, everyone sees it
    renderSettings(host) {
      $("#levelLobbyBox").hidden = !R.members.some((m) => m.bot);
      $("#levelLobby").innerHTML = levelButtons(R.botLevel || "normal");
      $("#levelLobby").querySelectorAll("button").forEach((b) => { b.disabled = !host; });
      const rl = $("#rulesLobby"), key = JSON.stringify(R.rules) + host;
      if (rl.dataset.k !== key) { rl.dataset.k = key; rl.innerHTML = rulesHTML(R.rules || {}, host, false); }
      const onR = activeNames(R.rules || {});
      $("#rulesLobbySum").textContent = onR.length ? onR.join(", ") : "keine";
      $("#rulesLobbyHint").textContent = host ? "Tippe an, was gelten soll. Alle sehen deine Auswahl." : `${R.members[R.host].name} legt die Hausregeln fest.`;
      const gl = $("#goalLobby"), glk = `${R.goal}:${host}`;
      if (gl.dataset.k !== glk) {
        gl.dataset.k = glk;
        gl.innerHTML = goalButtons(R.goal);
        gl.querySelectorAll("button").forEach((b) => { b.disabled = !host; });
      }
    },
    menu: {
      open() {
        $("#menuScores").innerHTML = rankingHTML(false);
        const on = activeNames(V.rules);
        $("#menuRules").textContent = on.length ? `Hausregeln: ${on.join(", ")}.` : "Keine Hausregeln.";
        $("#menuHist").innerHTML = histHTML();
        LOOK.render();
      },
      local(box) {
        box.append(
          UI.armed("Runde neu starten", () => { L.round--; G.startRound(L); hold = null; store.set(K.local, L); render(); }),
          UI.endGame(() => { store.del(K.local); L = null; mode = null; render(); })
        );
      },
      player() {},
      skip: (v) => v.phase === "play" && v.cur !== v.me
    }
  });

  $("#goalLobby").addEventListener("click",(e) => { const b = e.target.closest("[data-goal]"); if (b && R && R.you === R.host) wsSend({ t: "goal", goal: +b.dataset.goal }); });
  $("#myName").value = store.get(K.me) || "";
  $("#myName").addEventListener("input", (e) => store.set(K.me, e.target.value));
  Spieleabend.avatarPicker();
  const myName = () => { const n = $("#myName").value.trim(); if (!n) { toast("Bitte gib zuerst deinen Namen ein."); $("#myName").focus(); } return n; };

  $("#levelLocal").addEventListener("click", (e) => { const b = e.target.closest("[data-level]"); if (!b) return; localLevel = b.dataset.level; store.set(K.level, localLevel); renderHome(); });
  $("#rulesLocal").addEventListener("change", (e) => {
    const k = e.target.dataset.rule; if (!k) return;
    localRules[k] = e.target.checked; store.set(K.rules, localRules); renderHome();
  });
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    L = G.newGame(names, goalLocal, Object.assign({}, localRules, { turnTimer: false }));
    L.players.forEach((p, i) => { p.bot = bots[i]; p.avatar = p.bot ? window.SAAvatars.BOT : myAvatar; });
    mode = "local"; hold = null; lastTurnKey = null;
    store.set(K.local, L); render(); wake();
  });
  $("#resumeBtn").addEventListener("click", () => {
    L = store.get(K.local); if (!L) return render();
    mode = "local"; hold = null; render(); wake();
  });

  // ---------- waiting room: ready up, or watch the game that runs ----------

  // host closes the room for everyone; tap twice, like the menu actions
  $("#levelLobby").addEventListener("click", (e) => { const b = e.target.closest("[data-level]"); if (b && R && R.you === R.host) wsSend({ t: "botLevel", level: b.dataset.level }); });
  $("#rulesLobby").addEventListener("change", (e) => {
    const k = e.target.dataset.rule; if (!k || !R || R.you !== R.host) return;
    const next = Object.assign({}, R.rules, { [k]: e.target.checked });
    store.set(K.rules, Object.assign(localRules, next));
    wsSend({ t: "rules", rules: next });
  });

  $("#dice").addEventListener("click", (e) => { const s = e.target.closest(".slot"); if (s) toggleHold(+s.dataset.i); });
  $("#rollBtn").addEventListener("click", tryRoll);
  $("#stopBtn").addEventListener("click", tryStop);
  $("#hintBtn").addEventListener("click", showHint);
  $("#reBtn").addEventListener("click", () => doAct({ t: "next" }));
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { store.del(K.local); L = null; mode = null; render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });
  // desktop: space rolls, enter stops, 1-5 hold dice, H hint
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey || $("#game").hidden) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (open || !$("#roundEnd").hidden) return;
    if (e.key === " " || e.key.toLowerCase() === "w") { e.preventDefault(); tryRoll(); }
    else if (e.key === "Enter" || e.key.toLowerCase() === "f") { e.preventDefault(); tryStop(); }
    else if (/^[1-5]$/.test(e.key)) toggleHold(+e.key - 1);
    else if (e.key.toLowerCase() === "h") showHint();
  });

  // leave the room from the menu's bottom row: first tap turns it red, the second leaves

  // best hand first, with an example throw
  const EXAMPLES = [[6, 6, 6, 6, 6], [4, 4, 4, 4, 2], [5, 5, 5, 3, 3], [2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [3, 3, 3, 6, 1], [6, 6, 2, 2, 4], [5, 5, 1, 3, 6], [1, 3, 4, 5, 6]];
  // with the odds of a single throw; the order follows the active house rules (straights vs. full house)
  const CHANCE = [480, 3600, 1800, 1200, 120, 120, 300, 150, 6];
  let ranksKey = null;
  function renderRanks(rules) {
    const key = JSON.stringify(rules || {});
    if (key === ranksKey) return;
    ranksKey = key;
    const cats = EXAMPLES.map((ex) => G.evaluate(ex, rules)).sort((a, b) => b.rank - a.rank);
    const html = cats.map((c) => `<li><b>${c.name}</b> <span class="res" style="display:inline-flex;gap:2px;vertical-align:middle">${EXAMPLES.find((ex) => G.evaluate(ex, rules).cat === c.cat).map((v) => dieHTML(v, "mini")).join("")}</span> <small style="color:var(--muted)">${(CHANCE[c.cat] / 77.76).toFixed(CHANCE[c.cat] < 100 ? 2 : 1).replace(".", ",")} %</small></li>`).join("");
    for (const ol of document.querySelectorAll(".ranklist")) ol.innerHTML = html;
  }
  renderRanks(null);

  // keep the screen on while playing (needs HTTPS)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (mode) wake();
  });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && store.get(K.online) && !code) UI.resume();
  UI.detectServer("wuerfelpoker-server", "wuerfelpoker").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
