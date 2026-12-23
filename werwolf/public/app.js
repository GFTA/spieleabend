// Werwolf UI: single player (a village of computers) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.WerwolfGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS || !G.SKILLS) {
    let tried = false;
    try { tried = sessionStorage.getItem("werwolf.reloaded") === "1"; sessionStorage.setItem("werwolf.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("werwolf.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const K = { local: "werwolf.v1", online: "werwolf.online", me: "werwolf.me", mode: "werwolf.mode", tempo: "werwolf.tempo", level: "werwolf.level",
    sound: "werwolf.sound", avatar: "werwolf.avatar", look: "werwolf.look" };
  const store = Spieleabend.store;
  const ME = 0; // alone, the person is seat 0

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Größe" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  const LEVELS = Object.entries(G.LEVELS).map(([v, name]) => [+v, name]);
  const MODES = [[1, "Einsteiger", "wenige Rollen"], [2, "Klassisch", "gemischt"], [3, "Chaos", "alles möglich"]];
  const TEMPOS = Object.entries(G.TEMPOS).map(([v, name]) => [+v, name, `${G.SECS[v].day} s reden`]);

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // game over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  const webHost = /^https?:$/.test(location.protocol);
  if (!store.get("werwolf.opp")) store.set("werwolf.opp", 7); // a village needs some people: eight by default
  const HOME = window.HomeUI({ key: "werwolf.opp", max: G.MAX_PLAYERS, min: G.MIN_PLAYERS - 1, botNames: G.BOT_NAMES, onChange: () => renderHome() });
  let tab = HOME.single() || !webHost ? "local" : "online", tabTouched = HOME.single();
  let modeLocal = G.normMode(store.get(K.mode)), tempoLocal = G.normTempo(store.get(K.tempo)), levelLocal = G.normLevel(store.get(K.level));
  let confettiFor = null, endAt = 0, lastSec = -1, phaseKey = null;
  let skill = null, aim = -1;    // the skill in hand (tiles become targets) and, for the ones that need a second tap, who is aimed at
  let msgSeen = -1, sheetAt = 0, sheetT = null, channel = null;

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const role = (r) => G.ROLES[r];
  const icon = (r) => `<span class="ri t-${role(r).team}" title="${role(r).name}">${role(r).icon}${role(r).badge ? `<i>${role(r).badge}</i>` : ""}</span>`;
  const no = (i) => `Nr. ${i + 1} ${V.players[i].name}`;
  const iWon = (v) => v.last.winners.length > 0 && (v.me < 0 || v.last.winners.includes(v.me));
  const cur = () => (V && skill ? V.skills.find((s) => s.k === skill) || null : null);
  const { toast, confetti, showBubble } = Spieleabend;

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      say: () => tone(600, 0, 0.04, "sine", 0.05),
      sel: () => tone(520, 0, 0.06, "triangle", 0.1),
      howl: () => { tone(220, 0, 0.5, "sine", 0.12, 440); tone(440, 0.5, 0.9, "sine", 0.12, 300); },
      morning: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.12, 0.22, "triangle", 0.1)),
      voting: () => { tone(330, 0, 0.16, "square", 0.05); tone(330, 0.22, 0.16, "square", 0.05); tone(440, 0.44, 0.3, "square", 0.05); },
      death: () => { tone(196, 0, 0.4, "sawtooth", 0.09, 98); noise(0.3, 0.1, 0.05, 400); },
      shot: () => { noise(0.35, 0.3, 0, 2400); tone(90, 0, 0.3, "square", 0.12, 40); },
      magic: () => [880, 1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.2, "sine", 0.09)),
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.16))
    })
  });

  // ---------- events → feedback (everything that happens is shown, also what the computers and the others do) ----------
  const hits = new Map(); // seat -> class: animated once with the next render
  function handleEvents(events, v) {
    if (!v) return;
    for (const ev of events || []) {
      if (ev.t === "night") { sfx("howl"); title(`Nacht ${ev.day}`, "🌙"); }
      else if (ev.t === "dawn") { sfx("morning"); title(`Tag ${ev.day}`, "☀️"); }
      else if (ev.t === "day") { sfx("pop"); }
      else if (ev.t === "voting") { sfx("voting"); title("Abstimmung", "✋"); buzz([40, 60, 40]); }
      else if (ev.t === "verdict") sfx("sel");
      else if (ev.t === "death") { hits.set(ev.pi, "die"); setTimeout(() => sfx("death"), 350); if (ev.pi === v.me) buzz([80, 60, 160]); }
      else if (ev.t === "back") { hits.set(ev.pi, "rise"); sfx("magic"); }
      else if (ev.t === "shot") { hits.set(ev.pi, "act"); sfx("shot"); fly(ev.pi, ev.i, "💥"); }
      else if (ev.t === "water") { hits.set(ev.pi, "act"); sfx("magic"); fly(ev.pi, ev.i, "💧"); }
      else if (ev.t === "crown") { hits.set(ev.pi, "act"); sfx("magic"); }
      else if (ev.t === "result") { hits.set(ev.i, "glow"); sfx("magic"); }
      else if (ev.t === "vote") { if (ev.i >= 0) { hits.set(ev.i, "nudge"); fly(ev.pi, ev.i, "✋"); } sfx("sel"); }
      else if (ev.t === "sel") sfx("sel");
      else if (ev.t === "say") { const m = v.msgs.find((x) => x.n === ev.n); if (m && m.pi !== v.me) sfx("say"); if (m && ev.ch === "day" && m.pi >= 0) setTimeout(() => bubble(m.pi, m.text.length > 44 ? m.text.slice(0, 42) + " …" : m.text), 30); }
      else if (ev.t === "end") { sheetAt = Date.now() + 2600; setTimeout(() => sfx(iWon(v) ? "win" : "bad"), 900); }
      // "ready" and "hidden" (something secret happened, which nobody may notice) show nothing on purpose
    }
  }
  const tile = (i) => document.querySelector(`#plates [data-seat="${i}"]`);
  // the change between night, day and vote: a short title over the village
  function title(text, sign) {
    const old = $("#phaseTitle"); if (old) old.remove();
    const d = document.createElement("div");
    d.id = "phaseTitle"; d.className = "phasetitle"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = `<span>${sign}</span><b>${esc(text)}</b>`;
    $("#scene").append(d);
    setTimeout(() => d.remove(), 1700);
  }
  // something moves from one player to another (vote, shot, holy water)
  function fly(from, to, sign) {
    const a = tile(from), b = tile(to);
    if (!a || !b || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = a.getBoundingClientRect(), s = b.getBoundingClientRect(), d = document.createElement("span");
    d.className = "flysign"; d.textContent = sign; d.setAttribute("aria-hidden", "true");
    d.style.left = r.left + r.width / 2 + "px"; d.style.top = r.top + r.height / 2 + "px";
    document.body.append(d);
    d.animate([{ transform: "translate(-50%,-50%) scale(.5)", opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(calc(-50% + ${s.left + s.width / 2 - r.left - r.width / 2}px),calc(-50% + ${s.top + s.height / 2 - r.top - r.height / 2}px)) scale(1.2)`, opacity: 1, offset: 0.85 }, { transform: `translate(calc(-50% + ${s.left + s.width / 2 - r.left - r.width / 2}px),calc(-50% + ${s.top + s.height / 2 - r.top - r.height / 2}px)) scale(.6)`, opacity: 0 }], { duration: 650, easing: "cubic-bezier(.3,.6,.3,1)" }).onfinish = () => d.remove();
    setTimeout(() => d.remove(), 1200);
  }

  // the clock stands still while a single player game is closed (resume() in game.js shifts it by savedAt)
  function saveLocal() { L.savedAt = Date.now(); store.set(K.local, L); }
  window.addEventListener("pagehide", () => { if (mode === "local" && L) saveLocal(); });

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, ME, a);
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      handleEvents(res.events.map((e) => G.redact(e, ME)), G.view(L, ME));
      saveLocal(); render();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // the computers in single player (online the server moves them)
  let botT = null, botKey = null;
  function scheduleBot() {
    const p = mode === "local" && L ? G.botPlan(L) : null;
    if (!p) { clearTimeout(botT); botKey = null; return; }
    if (p.key === botKey) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botKey = null;
      if (mode !== "local" || !L) return;
      if (paused()) { scheduleBot(); return; }
      const q = G.botPlan(L);
      if (!q || q.key !== p.key) { scheduleBot(); return; }
      const a = G.botMove(L, q.pi), res = a ? G.act(L, q.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events.map((e) => G.redact(e, ME)), G.view(L, ME)); saveLocal(); render(); }
      else scheduleBot();
    }, p.delay);
  }
  function stopLocal() { clearTimeout(botT); botKey = null; store.del(K.local); L = null; mode = null; }
  // alone the village waits while the menu or an explaining card of the tutorial is open
  const paused = () => mode === "local" && (!$("#menu").hidden || !!(window.Tutorial && Tutorial.held()));
  let ticked = Date.now();
  setInterval(() => {
    const now = Date.now(), dt = now - ticked; ticked = now;
    if (mode === "local" && L) {
      if (paused()) { if (L.until) L.until += dt; L.t0 += dt; endAt += dt; clearTimeout(botT); botKey = null; }
      else {
        const ev = G.tick(L);
        if (ev.length) { handleEvents(ev.map((e) => G.redact(e, ME)), G.view(L, ME)); saveLocal(); render(); } else if (!botKey) scheduleBot();
      }
    }
    clock();
  }, 250);
  function clock() {
    if (!V || $("#game").hidden) return;
    const on = V.total > 0 && V.phase !== "roundEnd", ms = Math.max(0, endAt - Date.now()), sec = Math.ceil(ms / 1000);
    $("#timer").hidden = $("#secs").hidden = !on;
    if (!on) return;
    const low = ms <= 6000 && (V.phase === "night" || V.phase === "day" || V.phase === "vote");
    $("#timer").firstElementChild.style.transform = `scaleX(${Math.min(1, ms / V.total)})`;
    $("#timer").classList.toggle("low", low); $("#secs").classList.toggle("low", low);
    $("#secs").textContent = sec >= 100 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : sec + " s";
    if (sec !== lastSec && low && sec <= 5 && sec > 0 && V.my && !V.my.ready && V.skills.length) sfx("tick");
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
      if (!R.view || (waiting && !watching)) { V = null; showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = $("#roleSheet").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null;
      $("#roundEnd").hidden = $("#roleSheet").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }

  const AURA = { good: ["😇", "gute Aura"], bad: ["😈", "böse Aura"], "?": ["❔", "unbekannte Aura"] };
  function tileHTML(i, s) {
    const p = V.players[i], members = mode === "online" && R ? R.members : null;
    const away = members && members[i] && !members[i].online && !p.out;
    const got = V.votes.filter(([, v]) => v === i), mine = V.votes.find(([a]) => a === i), pack = V.pack.filter(([, v]) => v === i);
    const tally = V.tally.find(([v]) => v === i), my = V.my;
    const badge = p.role ? icon(p.role) : p.aura ? `<span class="ri aura" title="${AURA[p.aura][1]}">${AURA[p.aura][0]}</span>` : "";
    const marks = [p.crown ? "🎖️" : "", my && my.target === i ? "🎯" : "", my && my.mark === i ? "🎀" : "", my && i === V.me && my.jailed ? "⛓️" : "", ...pack.map(() => "🩸")].filter(Boolean).join("");
    const n = tally ? tally[1] : got.length;
    return `<span class="tname"><b>${i + 1}</b><span class="pname">${esc(p.name)}</span></span>` +
      `<span class="pav" aria-hidden="true">${p.avatar}</span>${p.out ? '<span class="grave" aria-hidden="true">🪦</span>' : ""}${badge}` +
      (marks ? `<span class="marks">${marks}</span>` : "") + (n ? `<span class="votes" title="Stimmen">${n}</span>` : "") +
      (mine ? `<span class="arrow">✋ ${mine[1] + 1}</span>` : away ? '<span class="arrow">offline</span>' : "") + (s && s.sel === i || aim === i ? `<span class="chosen">${s ? G.SKILLS[s.k].icon : ""}</span>` : "");
  }
  function renderTiles() {
    const box = $("#plates"), n = V.players.length, s = cur();
    if (box.children.length !== n) box.innerHTML = V.players.map((_, i) => `<button type="button" class="plate tile" data-seat="${i}"></button>`).join("");
    // as many columns as make the tiles biggest and least narrow in the room there is
    let cols = 4, best = 0;
    for (let c = 2; c <= 8 && c <= n; c++) { const size = Math.min(box.clientWidth / c, (box.clientHeight / Math.ceil(n / c)) * 0.88); if (size > best + 1) { best = size; cols = c; } }
    box.style.setProperty("--cols", cols); box.style.setProperty("--rows", Math.ceil(n / cols));
    V.players.forEach((p, i) => {
      const el = box.children[i], html = tileHTML(i, s);
      if (el._h !== html) { el._h = html; el.innerHTML = html; }
      const can = !!s && s.targets.includes(i);
      el.className = `plate tile${p.out ? " out" : ""}${i === V.me ? " me" : ""}${can ? " can" : s ? " no" : ""}${(s && s.sel === i) || aim === i ? " sel" : ""}${V.my && V.my.jailed && i === V.me ? " jailed" : ""}`;
      if (hits.has(i)) { void el.offsetWidth; el.classList.add(hits.get(i)); }
      el.setAttribute("aria-label", `Nummer ${i + 1}, ${p.name}${p.out ? ", tot" : ""}${p.role ? ", " + role(p.role).name : p.aura ? ", " + AURA[p.aura][1] : ""}`);
    });
    hits.clear();
  }

  const HOW = { vote: "Vom Dorf hingerichtet", revenge: "Mitgerissen", shot: "Erschossen", water: "Vom Weihwasser getroffen", back: "Zurück von den Toten" };
  function renderNews() {
    const box = $("#news"), show = V.phase === "dawn" || V.phase === "verdict";
    box.hidden = !show;
    if (!show) return;
    const html = V.news.length ? V.news.map((x) => `<div class="nw${x.how === "back" ? " back" : ""}"><span class="nav">${V.players[x.pi].avatar}</span><span><small>${HOW[x.how] || "In der Nacht gestorben"}</small><b>${esc(no(x.pi))}</b><em>${icon(x.role)} ${role(x.role).name}</em></span></div>`).join("")
      : `<div class="nw calm"><span class="nav">${V.phase === "dawn" ? "🌅" : "⚖️"}</span><span><b>${V.phase === "dawn" ? "Alle haben die Nacht überlebt" : "Niemand wird hingerichtet"}</b><small>${V.phase === "dawn" ? "Aber die Gefahr ist nicht vorbei." : esc(V.log[V.log.length - 1] || "")}</small></span></div>`;
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }

  function roleHTML(r, big) {
    const x = role(r), team = x.team === "v" ? "Team Dorf" : x.team === "w" ? "Team Werwölfe" : "Spielt allein";
    const target = V.my && V.my.target >= 0 ? `<p class="rt">Dein Ziel: <b>${esc(no(V.my.target))}</b></p>` : "";
    return `<div class="rolecard t-${x.team}${big ? " big" : ""}"><span class="ric" aria-hidden="true">${x.icon}${x.badge ? `<i>${x.badge}</i>` : ""}</span><div><small>Du bist</small><b>${x.name}</b><span class="tm">${team}</span></div><p>${x.text}</p>${target}</div>`;
  }
  // roles in this game: known to everybody, the dead ones are crossed out
  function deckHTML() {
    const gone = {};
    V.players.forEach((p) => { if (p.out && p.role) { const r = p.first || p.role; gone[r] = (gone[r] || 0) + 1; } });
    return `<div class="label">Rollen in dieser Partie</div><ul class="deck">` + V.deck.map(([r, n]) => `<li class="${(gone[r] || 0) >= n ? "gone" : ""}" title="${esc(role(r).text)}">${icon(r)}<span>${role(r).name}</span>${n > 1 ? `<b>×${n}</b>` : ""}</li>`).join("") + "</ul>";
  }

  const CH = { day: "Dorf", wolf: "Wölfe", dead: "Tote", jail: "Gefängnis" };
  const PLACE = { day: "Sag etwas zum Dorf …", wolf: "Nur die Wölfe lesen mit …", dead: "Nur die Toten lesen mit …", jail: "Nur ihr beide lest mit …" };
  function renderTalk() {
    const f = $("#feed"), near = f.scrollHeight - f.scrollTop - f.clientHeight < 60, last = V.msgs.length ? V.msgs[V.msgs.length - 1].n : -1;
    const key = `${V.rid}:${last}:${V.msgs.length}`;
    if (f.dataset.k !== key) {
      f.dataset.k = key;
      f.innerHTML = V.msgs.map((m) => {
        const cls = `m ${m.ch}${m.pi === V.me && m.pi >= 0 ? " mine" : ""}${m.n > msgSeen ? " fresh" : ""}`;
        if (m.ch === "sys" || m.ch === "me") return `<div class="${cls}">${m.ch === "me" ? "🔒 " : ""}${esc(m.text)}</div>`;
        const who = m.pi >= 0 ? `<b>${m.pi + 1} ${m.pi === V.me ? "Du" : esc(V.players[m.pi].name)}${m.as && m.pi === V.me ? ` (als ${m.as})` : ""}</b>` : `<b>${esc(m.as || "?")}</b>`;
        return `<div class="${cls}">${m.ch !== "day" ? `<i class="chn">${CH[m.ch]}</i>` : ""}${who} ${esc(m.text)}</div>`;
      }).join("");
      if (near || msgSeen < 0 || (V.msgs.length && V.msgs[V.msgs.length - 1].pi === V.me)) f.scrollTop = f.scrollHeight;
      msgSeen = Math.max(msgSeen, last);
    }
    const chs = V.channels;
    if (!chs.includes(channel)) channel = chs[0] || null;
    $("#sayForm").hidden = V.me < 0 || V.phase === "roundEnd";
    const inp = $("#sayInput");
    inp.disabled = $("#sayBtn").disabled = !chs.length;
    inp.placeholder = channel ? PLACE[channel] : V.phase === "roles" ? "Gleich geht es los …" : "Pst, das Dorf schläft …";
    const tabs = $("#chTabs"); tabs.hidden = chs.length < 2;
    tabs.innerHTML = chs.length > 1 ? chs.map((c) => `<button type="button" data-ch="${c}" aria-pressed="${c === channel}">${CH[c]}</button>`).join("") : "";
  }

  const HINT = {
    bite: "Tippe an, wen ihr fressen wollt. Die meisten Stimmen zählen.", see: "Tippe an, wessen Rolle du sehen willst.", wsee: "Tippe an, wen du ausspähen willst.", auras: "Tippe an, wessen Aura du lesen willst.",
    heal: "Tippe an, wen du heute Nacht schützt.", guard: "Tippe an, wen du bewachst.", potion: "Tippe an, wer den Schutztrank bekommt, oder heb ihn auf.", poison: "Tippe an, wen du vergiftest, oder heb das Gift auf.",
    exec: "Tippe den Gefangenen an, um ihn hinzurichten. Das geht nur einmal.", revive: "Tippe an, wen du zurückholst. Das geht nur einmal.", stab: "Tippe an, wen du tötest.", mark: "Tippe an, wen du mitreißt, falls du stirbst.",
    shoot: "Tippe an, auf wen du schießt.", jail: "Tippe an, wen du heute Nacht einsperrst.", water: "Tippe an, wen das Weihwasser trifft.", hex: "Tippe an, wen du verhext.", vote: "Tippe an, wen das Dorf hinrichten soll."
  };
  function renderDock() {
    const my = V.my, dead = my && V.players[V.me].out, s = cur(), over = V.phase === "roundEnd";
    let who = "", hint = "", av = my ? role(my.role).icon : "👀";
    if (over) { who = V.last.team === "x" ? "Niemand gewinnt" : `${G.TEAM_NAMES[V.last.team]} ${V.last.team === "w" ? "gewinnen" : "gewinnt"}`; hint = "Alle Rollen sind aufgedeckt."; av = "🏆"; }
    else if (!my) { who = "Du schaust zu"; hint = "Rollen siehst du erst, wenn jemand stirbt."; }
    else if (dead) { who = "Du bist tot"; hint = "Schau zu und rede mit den anderen Toten."; av = "👻"; }
    else if (V.phase === "roles") { who = `Du bist ${role(my.role).name}`; hint = "Merk dir deine Rolle, zeig sie niemandem."; }
    else if (my.jailed) { who = "Du sitzt im Gefängnis"; hint = "Du bist sicher. Rede mit dem Wärter."; av = "⛓️"; }
    else if (V.phase === "dawn") { who = "Das Dorf erwacht"; hint = "Wer hat die Nacht überlebt?"; }
    else if (V.phase === "verdict") { who = "Das Urteil"; hint = "Gleich wird es wieder Nacht."; }
    else if (s && G.SKILLS[s.k].sure && aim >= 0) { who = s.k === "crown" ? "Wirklich zeigen?" : `Auf ${no(aim)}?`; hint = "Das lässt sich nicht zurücknehmen."; }
    else if (s) { who = s.sel >= 0 ? `${G.SKILLS[s.k].icon} ${no(s.sel)}` : G.SKILLS[s.k].label; hint = s.sel >= 0 ? "Noch einmal antippen nimmt es zurück." : HINT[s.k] || ""; }
    else if (V.phase === "night") { who = "Es ist Nacht"; hint = my.ready ? "Warte, bis alle fertig sind." : V.skills.length ? "Wähle eine Fähigkeit." : "Du kannst gerade nichts tun."; }
    else if (V.phase === "day") { who = "Redet miteinander"; hint = "Wer lügt? Tippe jemanden an, um ihn im Chat zu nennen."; }
    else if (V.phase === "vote") { who = my.ready ? "Du enthältst dich" : "Abstimmung"; hint = "Die meisten Stimmen entscheiden, bei Gleichstand passiert nichts."; }
    $("#whoAv").textContent = av; $("#whoName").textContent = who; $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", !!my && !dead && !my.ready && V.skills.length > 0);

    // the skills: several of them, or one by day (where a tap on somebody means something else first)
    const show = V.skills.filter((x) => x.k !== "vote"), box = $("#skills");
    box.hidden = !show.length || (V.phase === "night" && show.length < 2);
    const html = box.hidden ? "" : show.map((x) => `<button type="button" class="btn sk" data-k="${x.k}" aria-pressed="${skill === x.k}"><span>${G.SKILLS[x.k].icon}</span> ${G.SKILLS[x.k].label}${x.k === "shoot" ? ` (${V.my.bullets})` : ""}${x.sel >= 0 ? `<b>${x.sel + 1}</b>` : ""}</button>`).join("");
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
    const sure = s && G.SKILLS[s.k].sure && aim >= 0;
    $("#sureBtn").hidden = !sure;
    if (sure) $("#sureBtn").textContent = s.k === "crown" ? "Ja, ich bin Bürgermeister" : `${G.SKILLS[s.k].icon} ${G.SKILLS[s.k].label}`;
    const rb = $("#readyBtn2"), canReady = my && !dead && ["roles", "night", "dawn", "day", "verdict", "vote"].includes(V.phase);
    rb.hidden = !canReady;
    rb.disabled = !!(my && my.ready);
    const wait = V.aliveN > 1 ? ` (${V.readyN}/${V.aliveN})` : "";
    rb.textContent = V.phase === "vote" ? "Enthalten" : my && my.ready ? `Bereit ✓${wait}` : V.phase === "day" ? `Zur Abstimmung${wait}` : V.phase === "night" ? `Fertig${wait}` : V.phase === "roles" ? "Verstanden" : "Weiter";
    rb.classList.toggle("btn-primary", V.phase === "roles" || (V.phase === "night" && !!my && (!V.skills.length || V.skills.every((x) => x.sel >= 0))));
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online" || !V.channels.includes("day");
    $("#roleBtn").hidden = !my;
    if (my) $("#roleBtn").innerHTML = icon(my.role);
  }

  const PHASE = { roles: "Rollen", night: "Nacht", dawn: "Morgen", day: "Diskussion", vote: "Abstimmung", verdict: "Urteil", roundEnd: "Spiel vorbei" };
  function renderGame() {
    const over = V.phase === "roundEnd";
    if (!over) peek = false;
    endAt = Date.now() + V.left;
    const pk = `${V.rid}:${V.turn}`;
    if (pk !== phaseKey) { // a new phase: put the skill in hand that is meant (by day none, there you talk first)
      if (!phaseKey || !phaseKey.startsWith(V.rid + ":")) { msgSeen = -1; $("#plates").innerHTML = ""; }
      phaseKey = pk; aim = -1; lastSec = -1;
      skill = (V.phase === "night" || V.phase === "vote") && V.skills.length ? V.skills[0].k : null;
      if (V.phase === "roles" && V.my) $("#roleSheet").hidden = false; else if (V.phase !== "roles") $("#roleSheet").hidden = true;
    }
    if (skill && !cur()) { skill = V.phase === "night" && V.skills.length ? (V.skills.find((x) => x.sel < 0) || V.skills[0]).k : null; aim = -1; }
    if (aim >= 0 && V.players[aim].out) aim = -1;
    const g = $("#game");
    g.dataset.time = V.phase === "night" || V.phase === "roles" ? "night" : V.phase === "vote" || V.phase === "verdict" ? "dusk" : "day";
    g.dataset.phase = V.phase;
    $("#phase").innerHTML = `<b>${PHASE[V.phase]}${V.phase === "night" ? " " + V.day : ""}</b>${V.day && V.phase !== "night" ? `<small>Tag ${V.day}</small>` : ""}`;
    renderTiles(); renderNews(); renderTalk(); renderDock();
    const rp = $("#rolePanel"), html = (V.my ? roleHTML(V.my.role) : "") + deckHTML();
    if (rp._h !== html) { rp._h = html; rp.innerHTML = html; }
    if (V.my) { const rs = $("#roleBig"), h = roleHTML(V.my.role, true) + deckHTML(); if (rs._h !== h) { rs._h = h; rs.innerHTML = h; } } else $("#roleSheet").hidden = true;
    clock();

    // the result sheet waits a moment, so that everybody sees how it ended
    const wait = over ? sheetAt - Date.now() : 0;
    clearTimeout(sheetT);
    if (wait > 0) sheetT = setTimeout(() => { if (V) render(); }, wait + 20);
    $("#roundEnd").hidden = !over || peek || wait > 0;
    if (over) {
      if (!$("#roundEnd").hidden) renderRoundEnd();
      const k = `${V.rid}:${V.last.team}:${V.last.winners.join(",")}`; // the game's own number first: the same key never comes twice
      if (confettiFor !== k) { confettiFor = k; record(k); if (iWon(V)) setTimeout(() => confetti(), Math.max(700, wait)); }
    }
  }

  $("#plates").addEventListener("click", (e) => {
    const b = e.target.closest("[data-seat]"); if (!b || !V || !V.my) return;
    const i = +b.dataset.seat, s = cur();
    if (s) {
      if (!s.targets.includes(i)) { if (V.players[V.me].out === false && i !== V.me) toast(V.players[i].out ? "Dieser Spieler ist tot." : "Hier geht das nicht."); return; }
      buzz(10);
      if (G.SKILLS[s.k].sure) { aim = aim === i ? -1 : i; sfx("sel"); render(); return; }
      doAct({ t: "use", k: s.k, i });
    } else if (V.phase === "day" && i !== V.me && V.channels.includes("day")) { // name somebody in the chat
      const inp = $("#sayInput"), t = `Nr. ${i + 1} ${V.players[i].name} `;
      if (!inp.value.includes(t.trim())) inp.value = (inp.value ? inp.value.replace(/\s*$/, " ") : "") + t;
      if (matchMedia("(hover:hover)").matches) inp.focus();
      sfx("sel");
    }
  });
  $("#skills").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    const k = b.dataset.k;
    skill = skill === k && V.phase === "day" ? null : k; aim = -1;
    if (skill === "crown") aim = V.me;
    sfx("sel"); render();
  });
  $("#sureBtn").addEventListener("click", () => { const s = cur(); if (s && aim >= 0) { const i = aim; aim = -1; skill = null; doAct({ t: "use", k: s.k, i }); } });
  $("#readyBtn2").addEventListener("click", () => doAct({ t: V.phase === "vote" ? "abstain" : "ready" }));
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });
  $("#roleBtn").addEventListener("click", () => { $("#roleSheet").hidden = false; });
  $("#roleClose").addEventListener("click", () => { $("#roleSheet").hidden = true; if (V && V.phase === "roles" && V.my && !V.my.ready) doAct({ t: "ready" }); });
  $("#roleSheet").addEventListener("click", (e) => { if (e.target.id === "roleSheet") $("#roleSheet").hidden = true; });
  $("#chTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-ch]"); if (b) { channel = b.dataset.ch; renderTalk(); $("#sayInput").focus(); } });
  $("#sayForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = $("#sayInput"), text = inp.value.trim();
    inp.focus({ preventScroll: true });
    if (!text || !V || !channel) return;
    if (doAct({ t: "say", ch: channel, text })) inp.value = "";
  });
  $("#sayBtn").addEventListener("pointerdown", (e) => e.preventDefault()); // the keyboard on a phone stays open

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { const open = ["#menu", "#reactBar", "#roleSheet"].find((s) => !$(s).hidden); if (open) $(open).hidden = true; return; }
    if (e.key === "Enter" && V && !$("#game").hidden && !$("#sayInput").disabled && !e.target.closest("input, textarea, button, a") && $("#menu").hidden && $("#roundEnd").hidden) { e.preventDefault(); $("#sayInput").focus(); }
  });
  window.addEventListener("resize", () => { if (V && !$("#game").hidden) renderTiles(); });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = pi >= 0 ? tile(pi) : $("#dock");
    if (!host || $("#game").hidden) return;
    const b = document.createElement("span"), text = e.length > 3;
    b.className = "bubble" + (text ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b);
    setTimeout(() => b.remove(), 2800);
    if (!text) sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("#reactBar").hidden = true; wsSend({ t: "react", e: b.dataset.e }); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  function scoreList(el, winners) {
    const over = V.phase === "roundEnd", order = V.players.map((_, i) => i).sort((a, b) => winners.includes(b) - winners.includes(a) || a - b);
    el.innerHTML = order.map((i) => {
      const p = V.players[i], what = [p.role ? role(p.role).name + (p.first ? ` (war ${role(p.first).name})` : "") : "", p.out ? "tot" : over ? "überlebt" : "lebt"].filter(Boolean).join(", ");
      return `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${i === V.me ? " (du)" : ""}<small>${p.role ? role(p.role).icon + " " : ""}${what}</small></span><b>${p.wins} ${p.wins === 1 ? "Sieg" : "Siege"}</b></li>`;
    }).join("");
  }
  function renderRoundEnd() {
    const l = V.last, won = V.me >= 0 && l.winners.includes(V.me);
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = l.team === "x" ? "Niemand hat gewonnen" : won ? "Du gewinnst!" : `${G.TEAM_NAMES[l.team]} ${l.team === "w" ? "gewinnen" : "gewinnt"}!`;
    $("#reText").textContent = { v: "Alle Bösewichte sind besiegt.", w: "Die Wölfe sind in der Überzahl.", fool: "Das Dorf hat den Narren hingerichtet. Genau das wollte er.", hunter: "Das Dorf hat sein Ziel hingerichtet.", killer: "Sonst ist fast niemand übrig.", x: "Das Dorf ist ausgestorben." }[l.team] + ` Tag ${l.day}.`;
    scoreList($("#reScores"), l.winners);
    UI.roundEndFooter({ over: true, next: "Neues Spiel" });
  }

  // Statistik lebt im Profil (shared/profile.js, gilt für alle Spiele)
  const profile = Spieleabend.profile;
  function record(key) {
    const i = mode === "online" ? V.me : ME;
    if (i < 0) return;
    profile.result("werwolf", key, { won: V.last.winners.includes(i), draw: !V.last.winners.length, online: mode === "online" });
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
    $("#modeLocal").innerHTML = segHTML(MODES, modeLocal);
    $("#tempoLocal").innerHTML = segHTML(TEMPOS, tempoLocal);
    $("#levelLocal").innerHTML = segHTML(LEVELS, levelLocal);
    const saved = store.get(K.local);
    $("#resumePanel").hidden = !(saved && saved.players);
    if (saved && saved.players) $("#resumeHint").textContent = `${saved.players.map((p) => p.name).join(", ")} · Tag ${saved.day}`;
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
      left() { R = null; mode = null; phaseKey = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS, minPlayers: G.MIN_PLAYERS,
    id: "werwolf",
    early: (V) => ({ part: Math.max(0, V.day - 1) / 6, score: null }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [id, list, cur] of [["#modeOnline", MODES, R.mode], ["#tempoOnline", TEMPOS, R.tempo], ["#levelOnline", LEVELS, R.level || 2]]) {
        const el = $(id), k = cur + ":" + host;
        if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = segHTML(list, cur); for (const b of el.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? `${G.MODES[V.mode]}, Tempo ${G.TEMPOS[V.tempo].toLowerCase()}.` : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { startLocal(G.newGame(L.players.map((p) => ({ name: p.name, bot: p.bot, avatar: p.avatar })), { mode: L.mode, tempo: L.tempo, level: L.level })); }),
          UI.endGame(() => { stopLocal(); render(); })
        );
      },
      skip: () => false
    }
  });
  function wsSend(m) { return UI.send(m); }

  // avatar picker on the start screen
  Spieleabend.avatarPicker();

  for (const key of ["mode", "tempo", "level"]) $(`#${key}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [key]: +b.dataset.v }); });
  $("#modeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; tabTouched = true; renderHome(); } });
  const localPick = (key, set) => $(`#${key}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { store.set(K[key], b.dataset.v); set(b.dataset.v); renderHome(); } });
  localPick("mode", (v) => { modeLocal = +v; });
  localPick("tempo", (v) => { tempoLocal = +v; });
  localPick("level", (v) => { levelLocal = +v; });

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
    wsSend({ t: "create", name: n, mode: modeLocal, tempo: tempoLocal, level: levelLocal, avatar: myAvatar });
  });

  function startLocal(state) { L = state; mode = "local"; peek = false; phaseKey = null; sheetAt = 0; saveLocal(); render(); wake(); }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster($("#myName").value);
    const list = names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar }));
    startLocal(G.newGame(list, { mode: modeLocal, tempo: tempoLocal, level: levelLocal }));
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
  UI.detectServer("werwolf-server", "werwolf").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") { serverState = "none"; if (!tabTouched && !code) tab = "local"; }
    render();
    if (serverState === "ok" && code && !$("#myName").value) $("#myName").focus();
  });
})();
