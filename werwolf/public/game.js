// Werwolf engine. Pure state + rules, shared by the browser (single player) and the Node server
// (online). No DOM, no I/O. Hidden roles: at night the wolves pick a victim and the other roles use their
// skills, by day everybody talks and votes somebody out. The engine is the storyteller.
// What a player may know is decided here only: view() and redact() are the only ways out.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WerwolfGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 16, MIN_PLAYERS = 5;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno", "Clara Code", "Mini Max", "Diodo", "Kabel Kai", "Luna Loop", "Script Sepp", "Mega Mia", "Funk Fritz"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const MODES = { 1: "Einsteiger", 2: "Klassisch", 3: "Chaos" };
  const TEMPOS = { 1: "Schnell", 2: "Normal", 3: "Lang" };
  const SECS = { 1: { night: 25, day: 45, vote: 20 }, 2: { night: 35, day: 80, vote: 30 }, 3: { night: 50, day: 180, vote: 45 } };
  const ROLES_MS = 14000, NEWS_MS = 6500, LAST_CALL = 3000, MAX_DAY = 20;
  const MAX_MSGS = 160, SEND_MSGS = 70, SAY_MAX = 160, SAY_N = 5, SAY_WINDOW = 8000;

  // team: v village, w wolves, s alone. aura: what the aura seer finds out.
  const ROLES = {
    villager: { name: "Dorfbewohner", icon: "🧑‍🌾", team: "v", aura: "good", text: "Du hast keine Fähigkeit. Hör gut zu, rede mit und stimm klug ab." },
    seer: { name: "Seher", icon: "🔮", team: "v", aura: "good", text: "Jede Nacht erfährst du die genaue Rolle eines Spielers." },
    aura: { name: "Aura-Seher", icon: "👁️", team: "v", aura: "good", text: "Jede Nacht siehst du die Aura eines Spielers: gut, böse oder unbekannt." },
    doctor: { name: "Doktor", icon: "🩺", team: "v", aura: "good", text: "Jede Nacht schützt du einen anderen Spieler vor Angriffen." },
    guard: { name: "Leibwächter", icon: "🛡️", team: "v", aura: "good", text: "Du bewachst jede Nacht einen Spieler und dich selbst. Den ersten Angriff überlebst du, beim zweiten stirbst du." },
    witch: { name: "Hexe", icon: "🧪", team: "v", aura: "?", text: "Du hast zwei Tränke für das ganze Spiel: Einer schützt (und ist nur weg, wenn er gebraucht wurde), einer tötet (nicht in der ersten Nacht)." },
    gunner: { name: "Schütze", icon: "🔫", team: "v", aura: "?", text: "Du hast zwei Kugeln und darfst tagsüber schießen, höchstens einmal pro Tag. Der erste Schuss verrät dich." },
    jailer: { name: "Gefängniswärter", icon: "🔑", team: "v", aura: "?", text: "Wähle tagsüber, wen du nachts einsperrst. Der Gefangene ist sicher, kann nichts tun und nur mit dir reden. Einmal darfst du hinrichten." },
    priest: { name: "Priester", icon: "💧", team: "v", aura: "good", text: "Einmal darfst du tagsüber Weihwasser werfen. Trifft es einen Wolf, stirbt er. Sonst stirbst du." },
    medium: { name: "Medium", icon: "🕯️", team: "v", aura: "?", text: "Nachts redest du anonym mit den Toten. Einmal kannst du einen toten Dorfbewohner zurückholen." },
    mayor: { name: "Bürgermeister", icon: "🎖️", team: "v", aura: "good", text: "Zeigst du dich tagsüber, zählt deine Stimme ab dann doppelt." },
    wolf: { name: "Werwolf", icon: "🐺", team: "w", aura: "bad", text: "Jede Nacht wählt ihr Wölfe gemeinsam ein Opfer. Tagsüber: unauffällig bleiben." },
    alpha: { name: "Alphawolf", icon: "🐺", badge: "👑", team: "w", aura: "?", text: "Ein Werwolf, dessen Stimme nachts doppelt zählt. Seine Aura ist unbekannt." },
    junior: { name: "Jungwolf", icon: "🐺", badge: "🍼", team: "w", aura: "bad", text: "Ein Werwolf. Markiere einen Spieler: Stirbst du, stirbt er mit." },
    wseer: { name: "Wolfsseher", icon: "🐺", badge: "🔮", team: "w", aura: "bad", text: "Ein Werwolf, der jede Nacht die Rolle eines Spielers erfährt und seinem Rudel zeigt." },
    shaman: { name: "Wolfsschamane", icon: "🐺", badge: "🌀", team: "w", aura: "bad", text: "Ein Werwolf. Verhexe tagsüber einen Spieler: In der nächsten Nacht sieht er für Seher aus wie ein Werwolf." },
    fool: { name: "Narr", icon: "🤡", team: "s", aura: "?", text: "Du gewinnst allein, wenn das Dorf dich hinrichtet. Mach dich verdächtig, aber nicht zu sehr." },
    hunter: { name: "Kopfgeldjäger", icon: "🎯", team: "s", aura: "?", text: "Du gewinnst allein, wenn das Dorf dein Ziel hinrichtet, solange du lebst. Stirbt es anders, wirst du Dorfbewohner." },
    killer: { name: "Serienmörder", icon: "🔪", team: "s", aura: "?", text: "Jede Nacht tötest du jemanden. Wölfe können dich nicht töten. Du gewinnst, wenn du übrig bleibst." }
  };
  const TEAM_NAMES = { v: "Das Dorf", w: "Die Werwölfe", fool: "Der Narr", hunter: "Der Kopfgeldjäger", killer: "Der Serienmörder", x: "Niemand" };
  // skills: phase, what the button says, and what happens on a tap. "once": decided for good, the others may be changed until the phase ends.
  const SKILLS = {
    bite: { phase: "night", label: "Opfer wählen", icon: "🩸" }, see: { phase: "night", label: "Rolle ansehen", icon: "🔮", once: true }, wsee: { phase: "night", label: "Rolle ausspähen", icon: "🔮", once: true },
    auras: { phase: "night", label: "Aura lesen", icon: "👁️", once: true }, heal: { phase: "night", label: "Beschützen", icon: "🩺" }, guard: { phase: "night", label: "Bewachen", icon: "🛡️" },
    potion: { phase: "night", label: "Schutztrank", icon: "🧪" }, poison: { phase: "night", label: "Gifttrank", icon: "☠️" }, exec: { phase: "night", label: "Hinrichten", icon: "⚖️" },
    revive: { phase: "night", label: "Zurückholen", icon: "✨" }, stab: { phase: "night", label: "Töten", icon: "🔪" }, mark: { phase: "night", label: "Mitreißen", icon: "🎀" },
    shoot: { phase: "day", label: "Schießen", icon: "🔫", once: true, sure: true }, jail: { phase: "day", label: "Einsperren", icon: "🔑" }, water: { phase: "day", label: "Weihwasser werfen", icon: "💧", once: true, sure: true },
    crown: { phase: "day", label: "Als Bürgermeister zeigen", icon: "🎖️", once: true, sure: true, self: true }, hex: { phase: "day", label: "Verhexen", icon: "🌀" }, vote: { phase: "vote", label: "Hinrichten lassen", icon: "✋" }
  };

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const norm = (table, d) => (n) => ((typeof n === "number" || typeof n === "string") && own(table, n) ? +n : d);
  const normMode = norm(MODES, 2), normTempo = norm(TEMPOS, 2), normLevel = norm(LEVELS, 2);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const all = (S) => S.players.map((_, i) => i);
  const alive = (S) => all(S).filter((i) => !S.players[i].out);
  const team = (S, i) => ROLES[S.players[i].role].team;
  const isWolf = (S, i) => team(S, i) === "w";
  const wolves = (S) => alive(S).filter((i) => isWolf(S, i));
  const at = (S, i) => `Nr. ${i + 1} ${S.players[i].name}`;

  // ---------- the roles of a game ----------
  function deck(n, mode) {
    const w = n <= 6 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4, out = [];
    if (mode === 1) {
      for (let i = 0; i < w; i++) out.push("wolf");
      for (const r of ["seer", "doctor"]) if (out.length < n) out.push(r);
      if (n >= 7) out.push("witch");
      if (n >= 9) out.push("gunner");
      if (n >= 12) out.push("medium");
    } else if (mode === 2) {
      out.push(...["wolf", "junior", "wseer", "alpha"].slice(0, w));
      if (n >= 6) out.push(rand(2) ? "fool" : "hunter");
      if (n >= 13) out.push("killer");
      for (const r of ["seer", "doctor", "witch", "villager", "gunner", "medium", "aura", "jailer", "guard", "priest", "mayor"]) if (out.length < n) out.push(r);
    } else {
      out.push(...shuffle(["wolf", "wolf", "alpha", "junior", "wseer", "shaman"]).slice(0, w));
      const lone = shuffle(n >= 8 ? ["fool", "hunter", "killer"] : ["fool", "hunter"]);
      out.push(...lone.slice(0, n >= 10 ? 2 : n >= 6 ? 1 : 0));
      if (out.length < n) out.push(rand(2) ? "seer" : "aura");
      for (const r of shuffle(["seer", "aura", "doctor", "guard", "witch", "gunner", "jailer", "priest", "medium", "mayor"])) if (out.length < n && !out.includes(r)) out.push(r);
    }
    while (out.length < n) out.push("villager");
    return out.slice(0, n);
  }

  // ---------- setup ----------
  // players: [{ name, bot, avatar }]; opts: { mode, tempo, level, role } (role: only for the scripted tutorial, the role of seat 0)
  function newGame(players, opts) {
    opts = opts || {};
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      mode: normMode(opts.mode), tempo: normTempo(opts.tempo), level: normLevel(opts.level), round: 0, last: null, want: typeof opts.role === "string" && own(ROLES, opts.role) ? opts.role : null
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    startRound(S);
    return S;
  }
  function startRound(S) {
    S.round++; delete S.spare;
    S.last = null; S.day = 0; S.pn = 0; S.cur = -1; S.turn = 0;
    S.msgs = []; S.mn = 0; S.news = []; S.claims = []; S.log = []; S.said = {};
    S.jail = -1; S.hexed = -1; S.jailed = -1; S.sel = {};
    const cards = shuffle(deck(S.players.length, S.mode));
    if (S.want && cards.includes(S.want)) { const j = cards.indexOf(S.want); [cards[0], cards[j]] = [cards[j], cards[0]]; }
    S.deck = Object.keys(ROLES).filter((r) => cards.includes(r)).map((r) => [r, cards.filter((c) => c === r).length]);
    S.players.forEach((p, i) => { Object.assign(p, { role: cards[i], first: cards[i], out: false, ready: false, rev: false, know: {}, st: {} }); });
    const ws = all(S).filter((i) => isWolf(S, i));
    for (const i of ws) for (const j of ws) if (i !== j) S.players[i].know[j] = { role: S.players[j].role };
    for (const i of all(S)) {
      const p = S.players[i];
      if (p.role === "gunner") p.st.bullets = 2;
      if (p.role === "hunter") { const c = all(S).filter((j) => j !== i && team(S, j) === "v"); p.st.target = c.length ? c[rand(c.length)] : -1; }
    }
    phase(S, "roles", ROLES_MS);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch. Drawn last, so a seeded tutorial deals the same game
  }
  function phase(S, name, ms) {
    S.phase = name; S.pn++; S.turn = S.pn; S.t0 = Date.now(); S.total = ms; S.until = ms ? S.t0 + ms : 0; S.bc = {};
    S.players.forEach((p) => { p.ready = false; });
  }
  const secs = (S, k) => SECS[S.tempo][k] * 1000;

  // ---------- messages: every line carries who may read it (to: seats, or null = everybody) ----------
  function post(S, m) {
    S.msgs.push(Object.assign({ n: S.mn++, ch: "sys", pi: -1, to: null }, m));
    if (S.msgs.length > MAX_MSGS) S.msgs.shift();
  }
  const tell = (S, pi, text) => post(S, { ch: "me", text, to: Array.isArray(pi) ? pi : [pi] });
  function announce(S, text) { post(S, { text }); S.log.push(text); if (S.log.length > 40) S.log.shift(); }

  // where somebody may write right now
  function channels(S, pi) {
    const p = S.players[pi];
    if (!p || S.phase === "roundEnd" || S.phase === "roles") return [];
    if (p.out) return ["dead"];
    if (S.phase !== "night") return ["day"];
    if (S.jailed === pi) return ["jail"];
    const out = [];
    if (isWolf(S, pi)) out.push("wolf");
    if (p.role === "jailer" && S.jailed >= 0) out.push("jail");
    if (p.role === "medium" && all(S).some((i) => S.players[i].out)) out.push("dead");
    return out;
  }
  function audience(S, ch) {
    if (ch === "wolf") return wolves(S).filter((i) => i !== S.jailed);
    if (ch === "jail") return alive(S).filter((i) => i === S.jailed || S.players[i].role === "jailer");
    if (ch === "dead") return all(S).filter((i) => S.players[i].out || (S.phase === "night" && S.players[i].role === "medium" && i !== S.jailed));
    return null;
  }

  // ---------- skills ----------
  // what this player may do now: [{ k, targets, sel }]
  function skills(S, pi) {
    const p = S.players[pi], out = [];
    if (!p || p.out) return out;
    const others = alive(S).filter((i) => i !== pi), sel = (k) => (S.sel[k] && S.sel[k][pi] != null ? S.sel[k][pi] : -1);
    const add = (k, targets) => { if (targets.length) out.push({ k, targets, sel: sel(k) }); };
    if (S.phase === "vote") { add("vote", others); return out; }
    if (S.phase === "day") {
      if (p.role === "gunner" && p.st.bullets > 0 && p.st.shot !== S.day) add("shoot", others);
      if (p.role === "jailer") add("jail", others);
      if (p.role === "priest" && !p.st.water) add("water", others);
      if (p.role === "mayor" && !p.st.crown) add("crown", [pi]);
      if (p.role === "shaman") add("hex", others.filter((i) => !isWolf(S, i)));
      return out;
    }
    if (S.phase !== "night" || S.jailed === pi) return out;
    const prey = others.filter((i) => !isWolf(S, i));
    if (isWolf(S, pi)) add("bite", prey);
    if (p.role === "wseer" && p.st.seen !== S.day) add("wsee", prey.filter((i) => !p.know[i]));
    if (p.role === "junior") add("mark", prey);
    if (p.role === "seer" && p.st.seen !== S.day) add("see", others.filter((i) => !(S.players[i].rev)));
    if (p.role === "aura" && p.st.seen !== S.day) add("auras", others.filter((i) => !(S.players[i].rev)));
    if (p.role === "doctor") add("heal", others);
    if (p.role === "guard") add("guard", others);
    if (p.role === "witch") { if (!p.st.potion) add("potion", others); if (!p.st.poison && S.day > 1) add("poison", others); }
    if (p.role === "jailer" && S.jailed >= 0 && !p.st.exec) add("exec", [S.jailed]);
    if (p.role === "medium" && !p.st.revive) add("revive", all(S).filter((i) => S.players[i].out && team(S, i) === "v"));
    if (p.role === "killer") add("stab", others);
    return out;
  }
  function use(S, pi, k, i, events) {
    const p = S.players[pi], q = S.players[i], bag = S.sel[k] || (S.sel[k] = {});
    const look = (j) => (S.hexed === j && !isWolf(S, j) ? "wolf" : S.players[j].role);
    if (k === "see") {
      const r = look(i);
      p.st.seen = S.day; p.know[i] = { role: r }; delete S.sel[k];
      tell(S, pi, `${at(S, i)} ist: ${ROLES[r].name}.`);
      events.push({ t: "result", pi, i, to: [pi] });
    } else if (k === "wsee") {
      const pack = wolves(S);
      p.st.seen = S.day; for (const w of pack) S.players[w].know[i] = { role: q.role }; delete S.sel[k];
      tell(S, pack, `Der Wolfsseher meldet: ${at(S, i)} ist ${ROLES[q.role].name}.`);
      events.push({ t: "result", pi, i, to: pack });
    } else if (k === "auras") {
      const a = ROLES[look(i)].aura;
      p.st.seen = S.day; p.know[i] = { aura: a }; delete S.sel[k];
      tell(S, pi, `Die Aura von ${at(S, i)} ist ${a === "good" ? "gut" : a === "bad" ? "böse" : "unbekannt"}.`);
      events.push({ t: "result", pi, i, to: [pi] });
    } else if (k === "shoot") {
      p.st.bullets--; p.st.shot = S.day; p.rev = true;
      announce(S, `${at(S, pi)} zieht eine Waffe und erschießt ${at(S, i)}!`);
      events.push({ t: "shot", pi, i });
      kill(S, i, "shot", events);
      checkWin(S, events);
    } else if (k === "water") {
      p.st.water = true;
      announce(S, `${at(S, pi)} wirft Weihwasser auf ${at(S, i)}.`);
      events.push({ t: "water", pi, i });
      if (isWolf(S, i)) kill(S, i, "water", events); else kill(S, pi, "water", events);
      checkWin(S, events);
    } else if (k === "crown") {
      p.st.crown = true; p.rev = true;
      announce(S, `${at(S, pi)} ist der Bürgermeister! Diese Stimme zählt ab jetzt doppelt.`);
      events.push({ t: "crown", pi });
    } else { // changeable: a second tap on the same one takes it back
      if (bag[pi] === i) delete bag[pi]; else bag[pi] = i;
      if (k === "vote") {
        events.push({ t: "vote", pi, i: bag[pi] != null ? i : -1 });
        lastCall(S);
      } else events.push({ t: "sel", pi, k, to: k === "bite" ? wolves(S) : [pi] });
    }
  }
  // everybody has voted: a few more seconds to think again
  function lastCall(S) {
    const bag = S.sel.vote || {};
    if (alive(S).every((i) => bag[i] != null || S.players[i].ready) && S.until - Date.now() > LAST_CALL) { S.until = Date.now() + LAST_CALL; S.total = LAST_CALL; }
  }

  // ---------- dying and winning ----------
  function kill(S, i, how, events) {
    const p = S.players[i];
    if (p.out) return;
    p.out = true; p.rev = true; p.ready = false;
    S.news.push({ pi: i, role: p.role, how });
    events.push({ t: "death", pi: i, role: p.role, how });
    announce(S, `${at(S, i)} ist tot. Rolle: ${ROLES[p.role].name}.`);
    if (S.jail === i) S.jail = -1;
    if (how !== "vote") for (const j of alive(S)) { // the bounty hunter has lost the target
      const h = S.players[j];
      if (h.role === "hunter" && h.st.target === i) { h.role = "villager"; tell(S, j, "Dein Ziel ist tot, aber nicht durch das Dorf. Du bist jetzt Dorfbewohner."); }
    }
    if (p.role === "junior" && p.st.mark != null && !S.players[p.st.mark].out) {
      announce(S, `Der Jungwolf reißt ${at(S, p.st.mark)} mit in den Tod.`);
      kill(S, p.st.mark, "revenge", events);
    }
  }
  function finish(S, side, winners, events) {
    winners.forEach((i) => { S.players[i].wins++; });
    phase(S, "roundEnd", 0);
    S.last = { winners, team: side, over: true, day: S.day };
    announce(S, side === "x" ? "Niemand hat überlebt." : `${TEAM_NAMES[side]} ${side === "w" ? "gewinnen" : "gewinnt"}!`);
    events.push({ t: "end", team: side, winners });
  }
  function checkWin(S, events) {
    if (S.phase === "roundEnd") return true;
    const a = alive(S), w = wolves(S).length, k = a.filter((i) => S.players[i].role === "killer");
    const side = (t) => all(S).filter((i) => team(S, i) === t);
    if (!a.length) finish(S, "x", [], events);
    else if (k.length && a.length <= 2) finish(S, "killer", k, events);
    else if (!w && !k.length) finish(S, "v", side("v"), events);
    else if (!k.length && w >= a.length - w) finish(S, "w", side("w"), events);
    else return false;
    return true;
  }

  // ---------- the course of a game ----------
  function toNight(S, events) {
    if (S.day >= MAX_DAY) return finish(S, "x", [], events);
    S.day++;
    phase(S, "night", secs(S, "night"));
    S.news = []; S.sel = {}; S.claimsDay = S.claims.length;
    const j = alive(S).find((i) => S.players[i].role === "jailer");
    S.jailed = j != null && S.jail >= 0 && !S.players[S.jail].out ? S.jail : -1; S.jail = -1;
    announce(S, `Nacht ${S.day}. Das Dorf schläft ein.`);
    if (S.jailed >= 0) { tell(S, S.jailed, "Du sitzt im Gefängnis. Du bist sicher, kannst aber nichts tun. Nur der Wärter hört dich."); tell(S, j, `${at(S, S.jailed)} sitzt bei dir im Gefängnis. Ihr könnt reden.`); }
    events.push({ t: "night", day: S.day });
  }
  function dawn(S, events) {
    const sel = (k) => S.sel[k] || {}, by = (k) => Object.keys(sel(k)).map(Number).filter((i) => !S.players[i].out && i !== S.jailed);
    phase(S, "dawn", NEWS_MS);
    events.push({ t: "dawn", day: S.day });
    announce(S, `Tag ${S.day} bricht an.`);
    for (const i of by("mark")) S.players[i].st.mark = sel("mark")[i];
    const back = by("revive").map((i) => [i, sel("revive")[i]]);
    const dead = [];
    const safe = (v) => v === S.jailed;
    for (const i of by("exec")) { S.players[i].st.exec = true; dead.push([sel("exec")[i], "exec"]); }
    // the pack's victim: most votes, the alpha counts twice, a tie is decided by chance
    const attacks = [], count = {};
    for (const i of by("bite")) { const v = sel("bite")[i]; count[v] = (count[v] || 0) + (S.players[i].role === "alpha" ? 2 : 1); }
    const top = Math.max(0, ...Object.values(count)), best = Object.keys(count).map(Number).filter((v) => count[v] === top);
    if (best.length) {
      const v = best[rand(best.length)];
      if (S.players[v].role === "killer") tell(S, wolves(S), `${at(S, v)} hat euren Angriff überstanden.`); else attacks.push([v, "bite"]);
    }
    for (const i of by("stab")) attacks.push([sel("stab")[i], "stab"]);
    for (const [v, how] of attacks) {
      if (safe(v) || dead.some(([d]) => d === v)) continue;
      const doc = by("heal").find((i) => sel("heal")[i] === v), wit = by("potion").find((i) => sel("potion")[i] === v);
      const body = alive(S).find((i) => S.players[i].role === "guard" && i !== S.jailed && (i === v || sel("guard")[i] === v));
      if (doc != null) { tell(S, doc, `Dein Schutz hat ${at(S, v)} das Leben gerettet!`); continue; }
      if (body != null) {
        const g = S.players[body];
        if (!g.st.hit) { g.st.hit = true; tell(S, body, "Du wurdest angegriffen und hast es überstanden. Noch einmal schaffst du das nicht."); } else dead.push([body, how]);
        continue;
      }
      if (wit != null) { S.players[wit].st.potion = true; tell(S, wit, `Dein Schutztrank hat ${at(S, v)} das Leben gerettet. Er ist verbraucht.`); continue; }
      dead.push([v, how]);
    }
    for (const i of by("poison")) { const v = sel("poison")[i]; S.players[i].st.poison = true; if (safe(v)) tell(S, i, "Dein Gift kam nicht durch die Gefängnismauern."); else dead.push([v, "poison"]); }
    S.sel = {}; S.hexed = -1; S.jailed = -1;
    for (const [v, how] of dead) kill(S, v, how, events);
    for (const [m, v] of back) {
      const p = S.players[v];
      if (!p.out || S.players[m].out) continue;
      S.players[m].st.revive = true; p.out = false; p.ready = false;
      S.news.push({ pi: v, role: p.role, how: "back" });
      announce(S, `${at(S, v)} ist von den Toten zurück!`);
      events.push({ t: "back", pi: v });
    }
    if (!S.news.length) announce(S, "In dieser Nacht ist niemand gestorben.");
    checkWin(S, events);
  }
  function toDay(S, events) { phase(S, "day", secs(S, "day")); S.news = []; events.push({ t: "day", day: S.day }); }
  function toVote(S, events) { phase(S, "vote", secs(S, "vote")); S.jail = first(S, "jail", "jailer"); S.hexed = first(S, "hex", "shaman"); S.sel = {}; announce(S, "Das Dorf stimmt ab."); events.push({ t: "voting", day: S.day }); }
  function first(S, k, role) { const i = alive(S).find((j) => S.players[j].role === role && S.sel[k] && S.sel[k][j] != null); return i == null ? -1 : S.sel[k][i]; }
  const weight = (S, i) => (S.players[i].st.crown ? 2 : 1);
  function verdict(S, events) {
    const bag = S.sel.vote || {}, count = {};
    for (const i of alive(S)) if (bag[i] != null) count[bag[i]] = (count[bag[i]] || 0) + weight(S, i);
    phase(S, "verdict", NEWS_MS);
    S.news = []; S.tally = Object.keys(count).map((k) => [+k, count[k]]).sort((a, b) => b[1] - a[1]); S.sel = {};
    events.push({ t: "verdict" });
    const top = S.tally[0];
    if (!top || (S.tally[1] && S.tally[1][1] === top[1]) || (top[1] < 2 && alive(S).length > 3)) {
      announce(S, !top ? "Niemand hat eine Stimme bekommen." : S.tally[1] && S.tally[1][1] === top[1] ? "Gleichstand: Das Dorf konnte sich nicht einigen." : "Eine Stimme reicht nicht. Niemand wird hingerichtet.");
      return;
    }
    const v = top[0], hunters = alive(S).filter((i) => S.players[i].role === "hunter" && S.players[i].st.target === v), role = S.players[v].role;
    announce(S, `Das Dorf richtet ${at(S, v)} mit ${top[1]} Stimmen hin.`);
    kill(S, v, "vote", events);
    if (role === "fool") return finish(S, "fool", [v], events);
    const h = hunters.find((i) => !S.players[i].out);
    if (h != null) return finish(S, "hunter", [h], events);
    checkWin(S, events);
  }
  function advance(S, events) {
    if (S.phase === "roles") toNight(S, events);
    else if (S.phase === "night") dawn(S, events);
    else if (S.phase === "dawn") toDay(S, events);
    else if (S.phase === "day") toVote(S, events);
    else if (S.phase === "vote") verdict(S, events);
    else if (S.phase === "verdict") toNight(S, events);
  }
  const nextDeadline = (S) => (S && S.until && S.phase !== "roundEnd" ? Math.max(0, S.until - Date.now()) : -1);
  function tick(S) { const events = []; if (nextDeadline(S) === 0) advance(S, events); return events; }
  // a saved single player game goes on where it stopped
  function resume(S, now) { now = now || Date.now(); const away = Math.max(0, now - (S.savedAt || now)); if (S.until) S.until += away; S.t0 += away; S.savedAt = now; return S; }

  // ---------- actions ----------
  // {t:"use",k,i} {t:"abstain"} {t:"ready"} {t:"say",text,ch} {t:"skip",pi} {t:"next"}; {t:"pass"} only for computers
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = S.players[pi];
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Spiel läuft noch.");
      startRound(S);
      return ok();
    }
    if (S.phase === "roundEnd") return fail("Das Spiel ist vorbei.");
    if (P.bot && !P.out && a.t !== "skip") S.bc[pi] = (S.bc[pi] || 0) + 1; // this step of the computer's plan is done, whatever comes of it
    if (a.t === "pass") return P.bot ? ok() : fail("Unbekannte Aktion.");

    if (a.t === "say") {
      const list = channels(S, pi), ch = a.ch == null ? list[0] : a.ch;
      if (!list.length) return fail(S.phase === "night" ? "Pst, das Dorf schläft." : "Gerade kann niemand reden.");
      if (typeof ch !== "string" || !list.includes(ch)) return fail("Hier kannst du gerade nicht schreiben.");
      if (typeof a.text !== "string") return fail("Schreib etwas.");
      const text = a.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, SAY_MAX);
      if (!text) return fail("Schreib etwas.");
      const now = Date.now(), sent = (S.said[pi] || []).filter((t) => now - t < SAY_WINDOW);
      if (!P.bot && sent.length >= SAY_N) return fail("Nicht so schnell, warte kurz.");
      S.said[pi] = sent.concat(now);
      const as = ch === "dead" && !P.out ? "Medium" : ch === "jail" && P.role === "jailer" ? "Wärter" : null; // the medium and the jailer stay unknown
      post(S, { ch, pi, text, to: audience(S, ch), as });
      if (ch === "day") listen(S, pi, text);
      events.push({ t: "say", ch, pi: as ? -1 : pi, n: S.mn - 1, to: audience(S, ch) });
      return ok();
    }
    if (a.t === "skip") { // the host does not wait for this player any longer (the server lets only the host do this)
      if (!Number.isInteger(a.pi) || !S.players[a.pi] || S.players[a.pi].out || S.players[a.pi].ready) return fail("Auf diesen Spieler wartet niemand.");
      setReady(S, a.pi, events);
      return ok();
    }
    if (P.out) return fail("Du bist tot. Reden kannst du nur mit den anderen Toten.");
    if (a.t === "ready") {
      if (P.ready) return fail("Du bist schon fertig.");
      setReady(S, pi, events);
      return ok();
    }
    if (a.t === "abstain") {
      if (S.phase !== "vote") return fail("Gerade wird nicht abgestimmt.");
      if (S.sel.vote) delete S.sel.vote[pi];
      P.ready = true; events.push({ t: "vote", pi, i: -1 });
      lastCall(S);
      return ok();
    }
    if (a.t === "use") {
      const list = skills(S, pi), s = typeof a.k === "string" ? list.find((x) => x.k === a.k) : null;
      if (!s) return fail(S.phase === "night" && S.jailed === pi ? "Du sitzt im Gefängnis." : "Das geht gerade nicht.");
      if (!Number.isInteger(a.i) || !s.targets.includes(a.i)) return fail("Diesen Spieler kannst du nicht wählen.");
      if (a.k === "vote") P.ready = false;
      use(S, pi, a.k, a.i, events);
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }
  function setReady(S, pi, events) {
    S.players[pi].ready = true;
    if (S.phase === "vote") { lastCall(S); events.push({ t: "ready" }); return; }
    if (alive(S).every((i) => S.players[i].ready)) advance(S, events); else events.push({ t: "ready" });
  }

  // ---------- what the computers hear in the chat: who is accused, who is cleared (the same for people and computers) ----------
  const EVIL = /wolf|wölf|böse|verdächtig|verdacht|lynch|häng|hinricht|mörder|killer|töte|erschieß|wähl|stimm|lüg|raus/i;
  const GOOD = /unschuldig|sauber|gut\b|gute\b|vertrau|dorfbewohner|nicht der wolf|kein(e)? (wer)?wolf|nicht böse|ist kein|ist nicht/i;
  function mentions(S, pi, text) {
    const low = text.toLowerCase(), hit = new Set();
    for (const m of low.matchAll(/(?:^|[^\d])(\d{1,2})(?!\d)/g)) { const n = +m[1] - 1; if (S.players[n]) hit.add(n); }
    if (!hit.size) all(S).forEach((i) => { const n = S.players[i].name.toLowerCase(); if (n.length > 2 && low.includes(n)) hit.add(i); });
    hit.delete(pi);
    return [...hit];
  }
  function listen(S, pi, text) {
    const good = GOOD.test(text), evil = !good && EVIL.test(text);
    if (!good && !evil) return;
    const strong = /seher|aura/i.test(text) && /\bbin\b|gesehen|aura/i.test(text);
    for (const i of mentions(S, pi, text).slice(0, 3)) S.claims.push({ by: pi, i, w: (good ? -1 : 1) * (strong ? 3 : 1), day: S.day });
    if (S.claims.length > 120) S.claims.splice(0, S.claims.length - 120);
  }

  // ---------- computer players: they use only what their seat knows ----------
  const hash = (S, i, k) => { let h = (S.uid || 0) * 31 + S.pn * 977 + i * 7919 + k * 104729; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // the steps of a computer in this phase: when, and what kind
  function steps(S, i) {
    const h = (k) => hash(S, i, k), T = S.total;
    if (S.phase === "roles") return [{ at: 1500 + h(1) * 3000, k: "ready" }];
    if (S.phase === "night") return [{ at: 3000 + h(1) * 7000, k: "act" }, { at: 6000 + h(2) * 8000, k: "act" }, { at: 15000 + h(3) * 3000, k: "ready" }];
    if (S.phase === "day") return [{ at: T * (0.05 + h(1) * 0.3), k: "say" }, { at: T * (0.35 + h(2) * 0.2), k: "act" }, { at: T * (0.4 + h(3) * 0.25), k: "say" }, { at: T * (0.66 + h(4) * 0.06), k: "ready" }];
    if (S.phase === "vote") return [{ at: secs(S, "vote") * (0.12 + h(1) * 0.5), k: "vote" }];
    if (S.phase === "dawn" || S.phase === "verdict") return [{ at: 4500, k: "ready" }];
    return [];
  }
  function botPlan(S) {
    let best = null;
    if (S.phase === "roundEnd") return null;
    const quick = !alive(S).some((i) => !S.players[i].bot); // only computers left: nobody wants to wait for them
    for (const i of alive(S)) {
      if (!S.players[i].bot) continue;
      const n = S.bc[i] || 0, s = steps(S, i)[n];
      if (s && (!best || s.at < best.at)) best = { pi: i, at: s.at, n };
    }
    if (!best) return null;
    return { pi: best.pi, delay: Math.max(250, S.t0 + best.at * (quick ? 0.35 : 1) - Date.now()), key: `${S.uid}:${S.pn}:${best.pi}:${best.n}` };
  }
  // how much this computer wants somebody gone (from its own knowledge, the talk and the votes)
  function suspicion(S, me, i) {
    const p = S.players[me], k = p.know[i];
    if (isWolf(S, me) && isWolf(S, i)) return -1000;
    if (p.role === "hunter" && p.st.target === i) return 200;
    let s = 0;
    if (k && k.role) s += ROLES[k.role].team === "v" ? -80 : 100;
    if (k && k.aura) s += k.aura === "bad" ? 90 : k.aura === "good" ? -60 : 4;
    if (S.players[i].rev && team(S, i) === "v") s -= 200;
    for (const c of S.claims) {
      if (c.i !== i || c.by === me) continue;
      const by = S.players[c.by], kb = p.know[c.by];
      let trust = 5;
      if (by.out) trust = team(S, c.by) === "v" ? 9 : -5; // the role of the dead is known
      if (kb && kb.role && ROLES[kb.role].team === "w" && !isWolf(S, me)) trust = -6;
      s += c.w * trust * (c.day === S.day ? 1 : 0.6);
    }
    if (S.phase === "vote") for (const v of Object.values(S.sel.vote || {})) if (v === i) s += 3;
    return s;
  }
  const NOISE = { 1: 16, 2: 9, 3: 4 };
  function ranked(S, me, list) { return list.map((i) => ({ i, s: suspicion(S, me, i) + Math.random() * NOISE[lvOf(S, me)] })).sort((a, b) => b.s - a.s); }
  const pick = (a) => a[rand(a.length)];
  // the tutorial: on the first night and day the computers leave the person alone (S.spare, only set by tour.js), or it would be over before it began
  const HARM = ["bite", "stab", "poison", "exec", "shoot", "vote"];
  function spared(S, s) { if (S.spare == null || S.day > 1 || !HARM.includes(s.k)) return s; const targets = s.targets.filter((i) => i !== S.spare); return targets.length ? { ...s, targets } : s; }
  function botSkill(S, pi) {
    const p = S.players[pi];
    for (const s0 of skills(S, pi)) {
      const s = spared(S, s0);
      if (s.sel >= 0) continue;
      const go = (i) => ({ t: "use", k: s.k, i }), r = () => ranked(S, pi, s.targets);
      const claimed = s.targets.filter((i) => S.claims.some((c) => c.by === i && Math.abs(c.w) === 3)); // says to be a seer
      if (s.k === "bite") {
        const votes = Object.entries(S.sel.bite || {}).filter(([w]) => +w !== pi).map(([, v]) => v).filter((v) => s.targets.includes(v)); // follow the pack
        return go(votes.length ? votes[0] : claimed.length && lvOf(S, pi) > 1 ? pick(claimed) : pick(s.targets));
      }
      if (["see", "auras"].includes(s.k)) { const fresh = s.targets.filter((i) => !p.know[i]); return go(pick(fresh.length ? fresh : s.targets)); }
      if (["wsee", "mark", "hex", "stab"].includes(s.k)) return go(pick(s.targets));
      if (["heal", "guard"].includes(s.k)) return go(claimed.length && lvOf(S, pi) > 1 ? pick(claimed) : pick(s.targets));
      if (s.k === "potion") { if (Math.random() < 0.6) return go(claimed.length ? pick(claimed) : pick(s.targets)); continue; }
      if (s.k === "revive") return go(pick(s.targets));
      if (s.k === "jail") return go(r()[0].i);
      if (s.k === "crown") { if (S.day >= 2) return go(pi); continue; }
      const bar = { poison: 20, exec: 20, shoot: 22, water: 60 }[s.k], b = r()[0];
      if (bar && b && b.s >= bar) return go(b.i);
    }
    return { t: "pass" };
  }
  function botSay(S, pi) {
    const p = S.players[pi], others = alive(S).filter((i) => i !== pi), say = (text) => ({ t: "say", ch: "day", text }), nm = (i) => at(S, i);
    if (!channels(S, pi).includes("day")) return { t: "pass" };
    const told = (i) => S.claims.some((c) => c.by === pi && c.i === i);
    if (p.role === "seer" || p.role === "aura") {
      const bad = others.find((i) => p.know[i] && !told(i) && !S.players[i].rev && (p.know[i].role ? ROLES[p.know[i].role].team !== "v" : p.know[i].aura === "bad"));
      if (bad != null) return say(p.role === "seer" ? `Ich bin der Seher! ${nm(bad)} ist ${ROLES[p.know[bad].role].team === "w" ? "Werwolf" : "böse: " + ROLES[p.know[bad].role].name}!` : `Ich sehe Auren: ${nm(bad)} hat eine böse Aura!`);
      const good = others.find((i) => p.know[i] && !told(i) && (p.know[i].role ? ROLES[p.know[i].role].team === "v" : p.know[i].aura === "good"));
      if (good != null && Math.random() < 0.35) return say(`${nm(good)} ist sauber, vertraut mir.`);
    }
    const accused = S.claims.filter((c) => c.i === pi && c.w > 0 && c.day === S.day);
    if (accused.length && Math.random() < 0.7) return say(pick(["Ich war das nicht!", "Ihr macht einen Fehler, ich gehöre zum Dorf.", "Das ist doch Unsinn.", "Wer mich beschuldigt, lenkt nur von sich ab."]));
    if (p.role === "fool" && Math.random() < 0.6) return say(pick(["Vielleicht habe ich heute Nacht geheult …", "Mir ist egal, wen es trifft.", "Ich sage nichts. Aus Gründen."]));
    const top = ranked(S, pi, others)[0];
    if (top && Math.random() < (S.day === 1 ? 0.35 : 0.6)) return say(pick([`Ich finde ${nm(top.i)} verdächtig.`, `${nm(top.i)} ist mir viel zu still, das ist verdächtig.`, `Mein Verdacht: ${nm(top.i)}.`, `Ich würde heute ${nm(top.i)} wählen.`]));
    if (Math.random() < 0.55) return say(pick(["Hat jemand etwas gesehen?", "Wer hat Informationen?", "Ich habe leider nichts herausgefunden.", "Schlecht geschlafen heute.", "Lasst uns nicht vorschnell sein.", "Seher, sag was!", "Ruhig hier. Zu ruhig."]));
    return { t: "pass" };
  }
  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || p.out || S.phase === "roundEnd") return null;
    const s = steps(S, pi)[S.bc[pi] || 0];
    if (!s) return null;
    if (s.k === "ready") return p.ready ? { t: "pass" } : { t: "ready" };
    if (s.k === "say") return botSay(S, pi);
    if (s.k === "act") return botSkill(S, pi);
    const l0 = skills(S, pi)[0], list = l0 && spared(S, l0), b = list ? ranked(S, pi, list.targets)[0] : null;
    return b && (b.s >= 7 || (b.s > -50 && Math.random() < (S.day === 1 ? 0.35 : 0.65))) ? { t: "use", k: "vote", i: b.i } : { t: "abstain" };
  }

  // ---------- what a player sees ----------
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1, P = me >= 0 ? S.players[me] : null, over = S.phase === "roundEnd";
    const mayRead = (m) => !m.to || (me >= 0 && m.to.includes(me));
    const votes = S.phase === "vote" ? Object.entries(S.sel.vote || {}).map(([a, b]) => [+a, b]) : [];
    const pack = P && !P.out && isWolf(S, me) && S.phase === "night" && me !== S.jailed ? Object.entries(S.sel.bite || {}).map(([a, b]) => [+a, b]) : [];
    return {
      me, phase: S.phase, day: S.day, cur: -1, turn: S.turn, round: S.round, rid: S.uid, mode: S.mode, tempo: S.tempo, level: S.level,
      left: S.until && !over ? Math.max(0, S.until - Date.now()) : 0, total: S.total,
      players: S.players.map((p, i) => {
        const k = P && P.know[i], o = { name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, out: p.out };
        if (over || p.rev || i === me) o.role = p.role; else if (k && k.role) { o.role = k.role; o.secret = true; } else if (k && k.aura) o.aura = k.aura;
        if (over && p.first !== p.role) o.first = p.first;
        if (p.st.crown) o.crown = true;
        return o;
      }),
      my: P ? { role: P.role, ready: P.ready, jailed: S.phase === "night" && S.jailed === me, target: P.role === "hunter" ? P.st.target : -1, bullets: P.st.bullets || 0, mark: P.role === "junior" && P.st.mark != null ? P.st.mark : -1 } : null,
      skills: P ? skills(S, me) : [], channels: me >= 0 ? channels(S, me) : [], votes, pack,
      readyN: alive(S).filter((i) => S.players[i].ready).length, aliveN: alive(S).length,
      msgs: S.msgs.filter(mayRead).slice(-SEND_MSGS).map((m) => ({ n: m.n, ch: m.ch, pi: m.as && m.pi !== me ? -1 : m.pi, as: m.as || undefined, text: m.text })),
      deck: S.deck, news: S.news, tally: S.phase === "verdict" ? S.tally : [], log: S.log.slice(-12), last: S.last
    };
  }
  // events of secret things reach only those who may know
  function redact(e, pi) { if (!e.to) return e; if (!e.to.includes(pi)) return { t: "hidden" }; const { to, ...rest } = e; return rest; }

  return {
    MAX_PLAYERS, MIN_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, MODES, TEMPOS, SECS, ROLES, SKILLS, TEAM_NAMES,
    normMode, normTempo, normLevel, deck, newGame, startRound, act, tick, nextDeadline, resume, skills, channels, botPlan, botMove, view, redact
  };
});
