// Würmer engine: whose turn it is, how long, who wins. Pure state + rules, shared by the browser (single player) and the Node server. No DOM, no I/O.
// What happens in the world is in sim.js, the land in land.js, the computer players in brain.js.
//
// A turn is its beginning S.W (a snapshot of the world) and what was pressed since (S.runs). The one who plays sends runs a few times a second
// ({t:"i"}), the others play them back. When the shot is out and the time to run is over nothing is pressed any more: the engine works out the rest at
// once, S.stage becomes "film" until everybody has seen it (S.nextAt), then the next turn opens. Computers send their whole turn in one piece.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./land.js"), require("./sim.js"), require("./brain.js"), require("../../shared/avatars.js"));
  else root.WuermerGame = factory(root.WuermerLand, root.WuermerSim, root.WuermerBrain, root.SAAvatars);
})(typeof self !== "undefined" ? self : this, function (L, Sim, Brain, AV) {
  "use strict";
  const MAX_PLAYERS = 6, BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina"], AVATARS = AV.AVATARS, BOT_AVATAR = AV.BOT;
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const LANDS = Object.assign({ mix: "Überraschung" }, Object.fromEntries(L.LIST.map((k) => [k, L.WORLDS[k].n])));
  const EACH = [1, 2, 3, 4, 5, 6], SECS = [20, 30, 45, 60, 90], ARMS = { 0: "Normal", 1: "Viele", 2: "Alle ohne Ende" }, HP = 100, FLOOD = 8, STEP = 1000 / Sim.HZ;
  // names of the worms, one list per team
  const NAMES = [["Kringel", "Schlurf", "Bodo", "Matsch", "Zottel", "Knolle"], ["Wanda", "Flitz", "Brösel", "Ringo", "Trudi", "Pfütze"], ["Käse", "Rambo", "Spagetti", "Nudel", "Horst", "Gurke"], ["Socke", "Blitz", "Mampf", "Paula", "Schnecke", "Bert"], ["Krümel", "Tornado", "Lakritz", "Uschi", "Wurzel", "Pudding"], ["Schnur", "Rakete", "Mops", "Gisela", "Keks", "Zappel"]];

  const has = (o, k) => (typeof k === "number" || typeof k === "string") && k !== "" && Object.prototype.hasOwnProperty.call(o, k);
  const normLand = (n) => (typeof n === "string" && has(LANDS, n) ? n : "mix"), normEach = (n) => (n != null && EACH.includes(+n) ? +n : 3), normSecs = (n) => (n != null && SECS.includes(+n) ? +n : 45), normArms = (n) => (has(ARMS, n) ? +n : 0), normLevel = (n) => (has(LEVELS, n) ? +n : 2);
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]), rand = (n) => Math.floor(Math.random() * n);
  const lvOf = (S, pi) => S.level || S.players[pi].lvl || 2; // 0 = random: every computer got its own strength
  const nameOf = (t, i) => NAMES[t % NAMES.length][i % 6];
  function log(S, msg) { S.log.push(msg); if (S.log.length > 60) S.log.shift(); }

  // ---------- the running world of a state (not part of it, made again when needed) ----------
  const worlds = new WeakMap();
  function live(S) { let W = worlds.get(S); if (!W || W.of !== `${S.uid}:${S.n}`) { W = Sim.attach(JSON.parse(JSON.stringify(S.W))); Object.defineProperty(W, "of", { value: `${S.uid}:${S.n}`, enumerable: false }); Object.defineProperty(W, "steps", { value: Sim.feed(W, S.runs), writable: true, enumerable: false }); W.ev.length = 0; worlds.set(S, W); } return W; }

  // ---------- game flow ----------
  function newGame(players, land, each, secs, arms, level) {
    const S = { players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, lvl: 1 + rand(3) })), land: normLand(land), each: normEach(each), secs: normSecs(secs), arms: normArms(arms), level: normLevel(level), round: 0, log: [], last: null };
    startRound(S); return S;
  }
  function startRound(S) {
    S.round++; S.phase = "play"; S.last = null; S.log = []; S.fell = []; S.n = 0; S.runs = []; for (const p of S.players) Object.assign(p, { out: false, dmg: 0, kills: 0, shots: 0 });
    const world = S.land === "mix" ? L.LIST[rand(L.LIST.length)] : S.land, seed = rand(2 ** 31 - 1); S.uid = S.uid == null ? rand(1e6) : S.uid + 1; S.world = world;
    const W = Sim.create({ teams: S.players.length, each: Math.min(S.each, Math.floor(24 / S.players.length)), hp: HP, world, seed, arms: S.arms, flood: FLOOD, secs: S.secs }); W.team = rand(S.players.length) - 1; if (W.team < 0) W.team = S.players.length - 1;
    log(S, `${L.WORLDS[world].n}, ${W.worms.length / S.players.length} Würmer je Spieler.`); openTurn(S, W, []);
  }
  function openTurn(S, W, events) {
    for (const w of W.worms) if (S.players[w.t].out && !w.gone) { w.gone = 1; w.hp = 0; }
    fallen(S, W); if (!Sim.begin(W)) { endRound(S, W, events); return; }
    S.n++; S.W = Sim.snapshot(W); S.runs = []; S.stage = "turn"; S.cur = W.team; S.t0 = Date.now(); S.nextAt = S.t0 + (S.secs + 48) * 1000; worlds.delete(S); if (W.round === FLOOD && W.turns && !S.wet) { S.wet = true; log(S, "Das Wasser steigt!"); } events.push({ t: "turn", n: S.n });
  }
  function fallen(S, W) { for (let t = 0; t < S.players.length; t++) if (!S.fell.some((l) => l.includes(t)) && !Sim.teamAlive(W, t)) (S.now = S.now || []).push(t); if (S.now && S.now.length) { S.fell.push(S.now); for (const t of S.now) if (!S.players[t].out) log(S, `${S.players[t].name} hat keine Würmer mehr.`); } S.now = null; }
  // nothing is pressed any more: the rest of the turn, and how long it takes to watch it
  function closeTurn(S, W, more, events) {
    const f = more + Sim.finish(W), p = S.players[S.cur], used = W.used; let dmg = 0, kills = 0, own = 0; S.W.worms.forEach((a, i) => { const b = W.worms[i], n = Math.max(0, a.hp - (b.gone ? 0 : b.hp)); if (a.t === S.cur) own += n; else { dmg += n; if (!a.gone && b.gone) kills++; } });
    p.dmg += dmg; p.kills += kills; if (used) p.shots++; S.stage = "film"; S.nextAt = Date.now() + Math.round(f * STEP) + 700;
    if (used || dmg || own) log(S, `${p.name}: ${used ? Sim.WEAPONS[used].n : "ohne Schuss"}${dmg ? `, ${dmg} Schaden` : ""}${kills ? `, ${kills} erledigt` : ""}${own ? `, ${own} an sich selbst` : ""}.`); events.push({ t: "film", n: S.n });
  }
  function endRound(S, W, events) {
    const left = S.players.map((_, i) => i).filter((i) => Sim.teamAlive(W, i)); S.phase = "roundEnd"; S.stage = "end"; S.nextAt = 0; S.cur = -1; S.W = Sim.snapshot(W); S.runs = []; S.n++; worlds.delete(S);
    const places = new Array(S.players.length).fill(1); let k = left.length; for (let i = S.fell.length - 1; i >= 0; i--) { for (const t of S.fell[i]) places[t] = k + 1; k += S.fell[i].length; } if (!left.length && S.fell.length) for (const t of S.fell[S.fell.length - 1]) places[t] = 1;
    for (const i of left) S.players[i].wins++; S.last = { winners: left, over: true, places, draw: !left.length }; log(S, left.length ? `${left.map((i) => S.players[i].name).join(" und ")} gewinnt.` : "Niemand hat überlebt."); events.push({ t: "end", winners: left });
  }

  // ---------- the clock ----------
  const nextDeadline = (S) => (S.phase === "play" && S.nextAt ? Math.max(0, S.nextAt - Date.now()) : -1);
  function tick(S) {
    const events = []; if (S.phase !== "play" || Date.now() < S.nextAt) return events;
    if (S.stage === "turn") { closeTurn(S, live(S), 0, events); S.nextAt = Date.now() + 1200; } // nobody has pressed anything for far too long
    else openTurn(S, live(S), events); return events;
  }
  function shift(S, ms) { S.t0 += ms; if (S.nextAt) S.nextAt += ms; } // single player: the menu was open

  // Actions: {t:"i", n, f, r} (turn, steps played before, runs), {t:"giveup"}, {t:"skip", pi?} (host: end the turn of somebody who is away), {t:"next"}
  function act(S, pi, a) {
    const events = [], fail = (error) => ({ ok: false, error, events: [] }), ok = () => ({ ok: true, events }), p = Number.isInteger(pi) ? S.players[pi] : null;
    if (!p) return fail("Unbekannter Spieler."); if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (a.t === "next") { if (S.phase !== "roundEnd") return fail("Die Runde läuft noch."); startRound(S); events.push({ t: "turn", n: S.n }); return ok(); }
    if (S.phase !== "play") return fail("Die Runde ist vorbei.");
    if (a.t === "giveup") {
      if (p.out) return fail("Du bist schon raus."); p.out = true; log(S, `${p.name} gibt auf.`); events.push({ t: "giveup", pi }); const n = S.players.filter((q, i) => !q.out && Sim.teamAlive(S.W, i)).length;
      if (S.stage === "turn" && (S.cur === pi || n < 2)) { closeTurn(S, live(S), 0, events); S.nextAt = Date.now() + 900; } return ok();
    }
    if (a.t === "skip") { if (a.pi != null && a.pi !== S.cur) return fail("Dieser Spieler ist nicht dran."); if (S.stage !== "turn") return fail("Gerade ist niemand dran."); if (S.cur === pi) return fail("Du bist selbst dran."); log(S, `${S.players[S.cur].name} wird übersprungen.`); events.push({ t: "skip", pi: S.cur }); closeTurn(S, live(S), 0, events); S.nextAt = Date.now() + 1200; return ok(); }
    if (a.t === "i") {
      if (S.stage !== "turn" || S.cur !== pi || p.out) return fail("Du bist nicht dran."); if (a.n !== S.n) return fail("Dieser Zug ist vorbei."); const most = p.bot ? 6000 : 600; if (!Sim.valid(a.r, most)) return fail("Ungültige Eingabe.");
      const W = live(S); if (a.f !== W.steps) return fail("Aus dem Takt."); let add = 0; for (const r of a.r) if (r[0]) add += r[0]; if (!p.bot && (W.steps + add) * STEP > Date.now() - S.t0 + 6000) return fail("Zu schnell."); if (S.runs.length + a.r.length > 6000) return fail("Zu viele Eingaben.");
      const did = Sim.feed(W, a.r); W.steps += did; W.ev.length = 0; for (const r of a.r) S.runs.push(r.slice()); events.push({ t: "runs", n: S.n, f: a.f });
      if (W.m !== "go" && W.m !== "back" && W.m !== "drop") closeTurn(S, W, p.bot ? did : 0, events); return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- computer players ----------
  function botPlan(S) { if (S.phase !== "play" || S.stage !== "turn" || !S.players[S.cur].bot) return null; return { pi: S.cur, delay: 500, key: `${S.uid}:${S.n}` }; }
  function botMove(S, pi) { if (S.phase !== "play" || S.stage !== "turn" || S.cur !== pi) return null; const W = live(S); if (W.m !== "go" && W.m !== "drop") return { t: "i", n: S.n, f: W.steps, r: [[600, 0, null]] }; return { t: "i", n: S.n, f: W.steps, r: Brain.think(W, lvOf(S, pi)).runs }; }

  function view(S, pi) {
    return { phase: S.phase, stage: S.stage, cur: S.cur, me: Number.isInteger(pi) && S.players[pi] ? pi : -1, rid: S.uid, n: S.n, W: S.W, runs: S.runs, left: S.nextAt ? Math.max(0, S.nextAt - Date.now()) : 0, world: S.world, secs: S.secs, each: S.each, arms: S.arms, land: S.land, round: S.round, last: S.last, log: S.log.slice(-30),
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: p.avatar, wins: p.wins, out: p.out, dmg: p.dmg, kills: p.kills, hp: S.W.worms.reduce((n, w) => n + (w.t === i && !w.gone ? w.hp : 0), 0) })) };
  }
  // a saved game from another version of the rules cannot go on
  const playable = (S) => !!S && !!S.W && Array.isArray(S.W.worms) && has(L.WORLDS, S.W.world) && Array.isArray(S.W.ammo) && S.W.ammo.every((l) => l.length === Sim.IDS.length);

  return { MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, LANDS, EACH, SECS, ARMS, HP, FLOOD, normLand, normEach, normSecs, normArms, normLevel, nameOf, newGame, startRound, act, tick, nextDeadline, shift, botMove, botPlan, view, playable, live };
});
