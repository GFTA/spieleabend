// Achievements of the player profile, worked out from the statistics (nothing extra is stored).
// Used by the start page (summary line, "new achievement" note) and by profile.html (the full list).
(function () {
  "use strict";
  const sum = (st, f) => Object.values(st).reduce((n, s) => n + f(s), 0);
  const count = (st, f) => Object.values(st).filter(f).length;
  const best = (st) => Math.max(0, ...Object.values(st).map((s) => s.bs));
  const mins = (a) => Object.values(a.play || {}).reduce((n, m) => n + m, 0);
  // Tiers decide the XP an achievement pays (once). The id is also what the profile remembers as "paid", so ids never change.
  const TIERS = { b: { n: "Bronze", xp: 50 }, s: { n: "Silber", xp: 150 }, g: { n: "Gold", xp: 400 }, p: { n: "Platin", xp: 1000 } };
  const lvl = (c) => (c.look && c.look.level) || 0;
  const ACH = [
    { id: "first", cat: "Spielen", t: "b", icon: "🎲", name: "Erste Partie", desc: "Spiel eine Partie zu Ende", goal: 1, val: (c) => sum(c.stats, (s) => s.g) },
    { id: "g10", cat: "Spielen", t: "b", icon: "🍻", name: "Stammgast", desc: "10 Partien gespielt", goal: 10, val: (c) => sum(c.stats, (s) => s.g) },
    { id: "g50", cat: "Spielen", t: "s", icon: "🎖️", name: "Spielefreak", desc: "50 Partien gespielt", goal: 50, val: (c) => sum(c.stats, (s) => s.g) },
    { id: "g100", cat: "Spielen", t: "g", icon: "👑", name: "Legende", desc: "100 Partien gespielt", goal: 100, val: (c) => sum(c.stats, (s) => s.g) },
    { id: "g250", cat: "Spielen", t: "p", icon: "💠", name: "Unsterblich", desc: "250 Partien gespielt", goal: 250, val: (c) => sum(c.stats, (s) => s.g) },
    { id: "win1", cat: "Siege", t: "b", icon: "🏆", name: "Erster Sieg", desc: "Gewinne eine Partie", goal: 1, val: (c) => sum(c.stats, (s) => s.w) },
    { id: "win10", cat: "Siege", t: "s", icon: "🥇", name: "Siegertyp", desc: "10 Siege", goal: 10, val: (c) => sum(c.stats, (s) => s.w) },
    { id: "win25", cat: "Siege", t: "g", icon: "💎", name: "Seriensieger", desc: "25 Siege", goal: 25, val: (c) => sum(c.stats, (s) => s.w) },
    { id: "win100", cat: "Siege", t: "p", icon: "🏅", name: "Champion", desc: "100 Siege", goal: 100, val: (c) => sum(c.stats, (s) => s.w) },
    { id: "run3", cat: "Siege", t: "b", icon: "🔥", name: "Auf Kurs", desc: "3 Siege in Folge", goal: 3, val: (c) => best(c.stats) },
    { id: "run6", cat: "Siege", t: "s", icon: "⚡", name: "Unaufhaltsam", desc: "6 Siege in Folge", goal: 6, val: (c) => best(c.stats) },
    { id: "days3", cat: "Dranbleiben", t: "b", icon: "📆", name: "Dranbleiben", desc: "3 Tage in Folge gespielt", goal: 3, val: (c) => c.activity.streak || 0 },
    { id: "days7", cat: "Dranbleiben", t: "s", icon: "🗓️", name: "Wochenserie", desc: "7 Tage in Folge gespielt", goal: 7, val: (c) => c.activity.streak || 0 },
    { id: "hours5", cat: "Dranbleiben", t: "s", icon: "⏳", name: "Marathon", desc: "5 Stunden gespielt", goal: 300, val: (c) => mins(c.activity), unit: "Min." },
    { id: "hours20", cat: "Dranbleiben", t: "g", icon: "🕰️", name: "Dauergast", desc: "20 Stunden gespielt", goal: 1200, val: (c) => mins(c.activity), unit: "Min." },
    { id: "explorer", cat: "Vielfalt", t: "b", icon: "🧭", name: "Entdecker", desc: "5 verschiedene Spiele gespielt", goal: 5, val: (c) => count(c.stats, (s) => s.g > 0) },
    { id: "versatile", cat: "Vielfalt", t: "s", icon: "🎯", name: "Vielseitig", desc: "In 5 verschiedenen Spielen gewonnen", goal: 5, val: (c) => count(c.stats, (s) => s.w > 0) },
    { id: "all", cat: "Vielfalt", t: "g", icon: "🌍", name: "Alle Spiele", desc: "Jedes Spiel mindestens einmal gespielt", goal: (c) => c.games.length || 1, val: (c) => (c.games.length ? c.games.filter((x) => c.stats[x.id] && c.stats[x.id].g > 0).length : 0) },
    { id: "online10", cat: "Online", t: "b", icon: "📡", name: "Online dabei", desc: "10 Online-Partien gespielt", goal: 10, val: (c) => sum(c.stats, (s) => s.og) },
    { id: "online5w", cat: "Online", t: "s", icon: "🛰️", name: "Online-Sieger", desc: "5 Online-Partien gewonnen", goal: 5, val: (c) => sum(c.stats, (s) => s.ow) },
    { id: "online50", cat: "Online", t: "g", icon: "🌐", name: "Immer online", desc: "50 Online-Partien gespielt", goal: 50, val: (c) => sum(c.stats, (s) => s.og) },
    { id: "lvl10", cat: "Level", t: "b", icon: "⭐", name: "Level 10", desc: "Erreiche Level 10", goal: 10, val: lvl },
    { id: "lvl25", cat: "Level", t: "s", icon: "🌟", name: "Level 25", desc: "Erreiche Level 25", goal: 25, val: lvl },
    { id: "lvl50", cat: "Level", t: "g", icon: "✨", name: "Level 50", desc: "Erreiche Level 50", goal: 50, val: lvl },
    { id: "lvl60", cat: "Level", t: "p", icon: "🚀", name: "Ganz oben", desc: "Erreiche Level 60", goal: 60, val: lvl },
    { id: "fkniffel", cat: "Meisterstücke", t: "b", icon: "🎲", name: "Kniffel!", desc: "Würfle beim Kniffel einen Kniffel · Design „Goldwürfel“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.kniffel ? 1 : 0) },
    { id: "fk300", cat: "Meisterstücke", t: "g", icon: "📈", name: "Über 300", desc: "Beende eine Kniffel-Partie mit 300 Punkten oder mehr · Design „Eisdiamant“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.k300 ? 1 : 0) },
    { id: "ffuenfling", cat: "Meisterstücke", t: "s", icon: "🖐️", name: "Fünfling", desc: "Gewinne eine Würfelpoker-Runde mit einem Fünfling · Design „Schwarzgold“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.fuenfling ? 1 : 0) },
    { id: "fblitzmatt", cat: "Meisterstücke", t: "g", icon: "♟️", name: "Blitzmatt", desc: "Setze beim Schach in höchstens 20 Zügen matt · Design „Marmorbrett“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.blitzmatt ? 1 : 0) },
    { id: "fdamefix", cat: "Meisterstücke", t: "s", icon: "⚫", name: "Kurzer Prozess", desc: "Gewinne Dame in höchstens 25 eigenen Zügen · Design „Ebenholz und Gold“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.damefix ? 1 : 0) },
    { id: "fvier6", cat: "Meisterstücke", t: "s", icon: "🔴", name: "Sparsam", desc: "Gewinne Vier gewinnt mit höchstens sechs Steinen · Design „Lavagitter“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.vier6 ? 1 : 0) },
    { id: "fskyjo0", cat: "Meisterstücke", t: "s", icon: "🧊", name: "Eiskalt", desc: "Beende eine Skyjo-Runde mit null Punkten oder weniger · Design „Gletscher“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.skyjo0 ? 1 : 0) },
    { id: "fwortriese", cat: "Meisterstücke", t: "g", icon: "🔤", name: "Wortriese", desc: "Erreiche beim Scrabble 250 Punkte · Design „Mahagoni“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.wortriese ? 1 : 0) },
    { id: "ftreffer", cat: "Meisterstücke", t: "s", icon: "🎯", name: "Volltreffer", desc: "Gewinne Schiffe versenken mit mindestens 50 % Treffern · Design „Nachtmeer“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.treffer ? 1 : 0) },
    { id: "fsudoku5", cat: "Meisterstücke", t: "s", icon: "⏱️", name: "Unter fünf Minuten", desc: "Löse ein Sudoku in weniger als fünf Minuten · Design „Tinte und Papier“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.sudoku5 ? 1 : 0) },
    { id: "fvolltisch", cat: "Meisterstücke", t: "g", icon: "👑", name: "Herr am Tisch", desc: "Gewinne Uno, Poker oder Mensch ärgere dich nicht gegen mindestens fünf andere · Design „Königstisch“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.volltisch ? 1 : 0) },
    { id: "fstrahne5", cat: "Meisterstücke", t: "g", icon: "🔥", name: "Heiße Strähne", desc: "Gewinne beim Roulette fünf Runden hintereinander · Design „Royal Blau“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.strahne5 ? 1 : 0) },
    { id: "fplein", cat: "Meisterstücke", t: "b", icon: "🎯", name: "Plein getroffen", desc: "Triff beim Roulette eine einzelne Zahl · Design „Schwarzes Gold“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.plein ? 1 : 0) },
    { id: "fdreifach", cat: "Meisterstücke", t: "s", icon: "💰", name: "Bank gesprengt", desc: "Verdreifache beim Roulette deine Startchips · Design „Neon Vegas“ inklusive", goal: 1, val: (c) => (c.feats && c.feats.dreifach ? 1 : 0) },
    { id: "shop1", cat: "Shop", t: "b", icon: "🛍️", name: "Erster Einkauf", desc: "Kaufe etwas im Shop", goal: 1, val: (c) => (c.look && c.look.bought) || 0 },
    { id: "shop10", cat: "Shop", t: "s", icon: "🎩", name: "Sammler", desc: "Kaufe 10 Dinge im Shop", goal: 10, val: (c) => (c.look && c.look.bought) || 0 },
    { id: "tex6", cat: "Shop", t: "s", icon: "🧊", name: "Texturen-Fan", desc: "Besitze 6 Texturen", goal: 6, val: (c) => (c.look && c.look.textures) || 0 }
  ];
  for (const a of ACH) if (!TIERS[a.t]) throw new Error("achievement without tier: " + a.id);
  // ctx: { stats, games: [{id}], activity: { streak, play }, look: { level, bought (items), textures (owned) } (look is optional) }
  function list(ctx) {
    return ACH.map((a) => {
      const goal = typeof a.goal === "function" ? a.goal(ctx) : a.goal, v = Math.min(goal, a.val(ctx));
      return { id: a.id, cat: a.cat, tier: a.t, tierName: TIERS[a.t].n, xp: TIERS[a.t].xp, icon: a.icon, name: a.name, desc: a.desc, goal, val: v, ok: v >= goal, unit: a.unit || "" };
    });
  }
  // everything list() needs, from the profile (P = SAProfile, games = games.json)
  function context(P, games) {
    const p = P.get(), L = P.level(), st = P.look();
    return { stats: p.stats, feats: p.feats, games, activity: P.activity(), look: { level: L.level, bought: st.bought.length, textures: Object.keys(L.owned.textures.die).length } };
  }
  // Pays out what was reached (each one once); the XP can lift the level, which can complete another one. The start page and the profile both do
  // this as soon as they open, so they show the same level.
  function pay(P, games) {
    const got = [];
    for (let i = 0; i < 3 && games.length; i++) {
      const claimed = P.look().claimed, fresh = list(context(P, games)).filter((a) => a.ok && !claimed.includes(a.id));
      if (!fresh.length || !P.claimAchievements(fresh.map((a) => ({ id: a.id, xp: a.xp }))).length) break;
      got.push(...fresh);
    }
    return got;
  }
  window.SAAch = { xpOf: (id) => { const a = ACH.find((x) => x.id === id); return a ? TIERS[a.t].xp : 0; }, list, context, pay, TIERS };
})();
