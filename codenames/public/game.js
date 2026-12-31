// Codenames engine. Pure state + rules, shared by the browser (single player) and the Node server
// (online). No DOM, no I/O. Two teams, 25 words: each team's chief knows which words belong to whom and gives
// a clue of one word and a number, the team uncovers words. Uncovering the assassin loses at once.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CodenamesGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 10, MIN_PLAYERS = 4;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno", "Clara Code", "Mini Max"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const TIMES = [0, 60, 90, 120, 180]; // seconds per clue and per guessing turn, 0 = no clock
  const ROLES = { guess: "Ermittler", chief: "Chef" };
  const TEAMS = ["Fuchs", "Rabe"];
  const NEUTRAL = 2, KILLER = 3, SIZE = 25;
  const MAX_LOG = 60;

  // What belongs together: "clue: words". The words of all lines are the words of the game, and the same table is what the computers
  // know: a computer chief picks a clue that fits several of its own words, a computer guesser looks up which words fit a clue.
  const LINKS = `
Tier: Hund,Katze,Pferd,Löwe,Bär,Wolf,Fuchs,Hase,Maus,Schlange,Adler,Eule,Wal,Hai,Krebs,Biene,Spinne,Elefant,Affe,Pinguin,Krake,Drache,Hahn,Ente,Frosch,Käfer,Schnecke,Igel,Kamel,Skorpion
Vogel: Adler,Eule,Pinguin,Hahn,Ente,Feder,Nest,Flügel,Schnabel
Meer: Wal,Hai,Krebs,Krake,Welle,Strand,Anker,Pirat,Muschel,Insel,Hafen,Perle,Boot,Taucher,Salz,Ebbe
Wasser: Welle,Quelle,Fluss,Brunnen,Regen,Boot,Taucher,Flasche,Frosch,Ente,Bad,Eis,Brücke,Dampf,Tropfen
Schiff: Anker,Pirat,Hafen,Kapitän,Boot,Mast,Welle,Titanic,Brücke,Ladung
Wald: Bär,Wolf,Fuchs,Eule,Igel,Pilz,Baum,Jäger,Blatt,Hütte,Käfer,Beere
Garten: Schnecke,Blume,Zaun,Rose,Biene,Igel,Käfer,Brunnen,Erde,Schlauch,Blatt,Beere,Zwerg
Bauernhof: Pferd,Hahn,Ente,Hund,Ei,Milch,Traktor,Zaun,Korn,Mühle
Pflanze: Rose,Blume,Baum,Blatt,Pilz,Kaktus,Wurzel,Korn,Beere,Palme
Obst: Apfel,Birne,Kirsche,Banane,Beere,Orange,Kern,Zitrone
Essen: Pizza,Brot,Ei,Käse,Suppe,Nudel,Wurst,Pilz,Honig,Salz,Kuchen,Gabel,Teller,Nuss
Süß: Honig,Kuchen,Schokolade,Zucker,Apfel,Kirsche,Banane,Eis
Küche: Gabel,Messer,Löffel,Teller,Koch,Herd,Topf,Salz,Pfanne,Tasse,Ei
Getränk: Milch,Kaffee,Wein,Bier,Tee,Flasche,Tasse,Glas,Cocktail,Korken
Winter: Eis,Schnee,Schlitten,Pinguin,Mütze,Schal,Lawine,Ski,Handschuh
Kalt: Eis,Schnee,Pinguin,Lawine,Nordpol,Gletscher
Weihnachten: Schlitten,Engel,Stern,Geschenk,Kerze,Kugel,Baum,Nuss,Glocke,Krippe
Sommer: Strand,Sonne,Eis,Palme,Zelt,Mücke,Bikini,Grill
Heiß: Feuer,Sonne,Vulkan,Herd,Kaffee,Lava,Wüste,Dampf,Grill,Ofen
Feuer: Vulkan,Kerze,Drache,Rauch,Streichholz,Ofen,Lava,Grill,Rakete,Asche,Fackel
Himmel: Sonne,Mond,Stern,Wolke,Adler,Engel,Blitz,Flugzeug,Drache,Regen
Weltraum: Mond,Stern,Rakete,Alien,Planet,Satellit,Komet,Astronaut,Sonne,Erde
Wetter: Regen,Blitz,Wolke,Schnee,Nebel,Sturm,Wind,Sonne
Fliegen: Flugzeug,Adler,Rakete,Pilot,Flügel,Hexe,Biene,Mücke,Ballon,Feder,Fallschirm,Hubschrauber
Berg: Vulkan,Lawine,Ski,Gipfel,Hütte,Seil,Gletscher,Alpen,Höhle,Echo
Wüste: Kamel,Kaktus,Sand,Pyramide,Oase,Skorpion,Cowboy
Ägypten: Pyramide,Mumie,Pharao,Kamel,Sand
Amerika: Cowboy,Hollywood,Adler,Dollar,Freiheit,Texas
Italien: Pizza,Nudel,Rom,Gondel,Vatikan,Mafia,Vulkan
Frankreich: Paris,Wein,Käse,Turm,Schnecke,Mode
Österreich: Alpen,Walzer,Schnitzel,Mozart,Ski,Wien
Stadt: Rom,Paris,Wien,Berlin,Ampel,Turm,Markt,Taxi,Brücke,Park
Verkehr: Ampel,Taxi,Bus,Stau,Straße,Rad,Brücke,Zug,Kreuzung
Fahrzeug: Taxi,Bus,Traktor,Zug,Rad,Schlitten,Boot,Panzer,Flugzeug,Hubschrauber
Auto: Taxi,Motor,Reifen,Stau,Straße,Bremse,Hupe,Batterie
Reise: Koffer,Zug,Flugzeug,Hotel,Zelt,Karte,Strand,Pass,Kompass
Haus: Dach,Tür,Fenster,Treppe,Keller,Schlüssel,Hütte,Ofen,Bad,Wand
Schlafen: Bett,Kissen,Traum,Decke,Wecker,Hotel,Zelt
Nacht: Mond,Stern,Eule,Vampir,Traum,Geist,Taschenlampe,Fledermaus,Wecker
Licht: Kerze,Taschenlampe,Sonne,Blitz,Ampel,Fackel,Laser,Schatten,Fenster
Körper: Hand,Fuß,Auge,Nase,Ohr,Zahn,Herz,Knochen,Bauch,Finger,Rücken,Zunge
Gesicht: Auge,Nase,Bart,Maske,Brille,Zunge,Zahn
Arzt: Zahn,Herz,Spritze,Pille,Virus,Knochen,Pflaster,Narbe,Rezept
Kleidung: Hose,Hut,Mütze,Schal,Mantel,Schuh,Knopf,Handschuh,Socke,Bikini,Kleid,Kragen
Schmuck: Ring,Perle,Kette,Diamant,Gold,Krone,Uhr
König: Krone,Thron,Schloss,Ritter,Schach,Löwe,Pharao,Prinzessin
Mittelalter: Ritter,Schwert,Burg,Schild,Pest,Pranger,Lanze,Bogen,Schmied
Märchen: Hexe,Prinzessin,Wolf,Zwerg,Drache,Frosch,Riese,Schloss,Einhorn,Fee,Spiegel
Zauber: Hexe,Fee,Einhorn,Hut,Karte,Trank,Stab,Kugel
Gruselig: Vampir,Geist,Mumie,Spinne,Zombie,Friedhof,Fledermaus,Maske,Skelett,Hexe
Tod: Friedhof,Gift,Skelett,Sarg,Zombie,Sense,Pest,Mumie,Mord
Kirche: Engel,Glocke,Orgel,Kreuz,Vatikan,Bibel,Hochzeit,Teufel,Turm
Hochzeit: Ring,Torte,Kleid,Tanz,Braut,Schleier,Rose
Liebe: Herz,Rose,Kuss,Ring,Brief,Braut,Paris
Krieg: Panzer,Bombe,Soldat,Schild,Schwert,Helm,Kanone,Frieden,General
Waffe: Schwert,Pistole,Bogen,Messer,Lanze,Bombe,Kanone,Speer
Verbrechen: Dieb,Mafia,Mord,Gift,Pistole,Maske,Detektiv,Handschellen,Tresor,Pirat
Polizei: Handschellen,Detektiv,Dieb,Pistole,Hubschrauber,Hund,Falle
Geheim: Agent,Code,Tresor,Maske,Schatz,Spion,Tunnel
Geld: Bank,Münze,Dollar,Tresor,Börse,Gold,Schatz,Markt,Steuer
Computer: Maus,Virus,Code,Tastatur,Netz,Fenster,Roboter,Drucker,Pixel
Technik: Roboter,Batterie,Motor,Laser,Satellit,Radio,Kabel,Drucker,Schalter
Strom: Batterie,Kabel,Blitz,Schalter,Mast,Stecker
Werkzeug: Hammer,Säge,Nagel,Schraube,Zange,Leiter,Seil,Schere
Metall: Gold,Eisen,Nagel,Kette,Münze,Schraube,Magnet,Rost,Schmied
Holz: Baum,Säge,Streichholz,Brett,Geige,Leiter,Stuhl,Specht
Glas: Fenster,Flasche,Brille,Spiegel,Linse,Vase
Musik: Geige,Gitarre,Trommel,Klavier,Orgel,Flöte,Radio,Konzert,Mozart,Note,Oper,Walzer
Tanz: Walzer,Ballett,Disko,Tango,Konzert
Theater: Oper,Maske,Bühne,Vorhang,Ballett,Clown,Loge
Film: Kino,Hollywood,Kamera,Star,Popcorn,Regisseur,Oscar,Alien,Zombie
Buch: Bibel,Seite,Roman,Brille,Lexikon,Krimi,Märchen
Schule: Tafel,Heft,Note,Lehrer,Kreide,Pause,Zeugnis,Klasse,Schwamm
Schreiben: Brief,Feder,Heft,Kreide,Tinte,Tastatur,Roman,Stift
Kunst: Pinsel,Farbe,Galerie,Rahmen,Statue,Museum,Stift
Bunt: Regenbogen,Farbe,Pinsel,Ballon,Clown,Papagei,Konfetti
Sport: Ball,Tor,Ski,Boxer,Netz,Trikot,Pokal,Trainer,Schläger,Rad,Golf
Fußball: Tor,Ball,Netz,Trikot,Trainer,Pfeife,Elfmeter,Rasen
Spiel: Würfel,Karte,Schach,Puzzle,Ball,Puppe,Poker,Joker,Domino
Zirkus: Clown,Löwe,Elefant,Seil,Zelt,Affe,Akrobat
Party: Ballon,Konfetti,Disko,Kuchen,Bier,Cocktail,Geschenk,Korken,Kater
Rund: Ball,Kugel,Rad,Planet,Münze,Ring,Pizza,Reifen,Knopf,Teller
Spitz: Nadel,Nagel,Igel,Kaktus,Speer,Zahn,Messer,Krallen,Turm,Lanze
Schnell: Rakete,Blitz,Pferd,Laser,Hase,Pfeil,Zug
Langsam: Schnecke,Stau,Schildkröte,Faultier,Traktor
Klein: Maus,Zwerg,Käfer,Floh,Pixel,Mücke,Atom,Knopf
Groß: Riese,Elefant,Wal,Turm,Planet,Titanic,Gipfel
Zeit: Uhr,Wecker,Kalender,Pause,Sanduhr,Zeiger
Baby: Windel,Schnuller,Puppe,Milch,Storch,Rassel
Sauber: Seife,Schwamm,Besen,Bad,Bürste,Zahnpasta
Giftig: Schlange,Skorpion,Pilz,Spinne,Qualle
Rot: Kirsche,Rose,Blut,Tomate,Herz,Ampel,Teufel,Rost
Grün: Frosch,Kaktus,Gurke,Krokodil,Rasen,Blatt,Alien
Weiß: Schnee,Milch,Zucker,Schwan,Zahn,Wolke,Kreide,Papier
Schwarz: Rabe,Schatten,Kohle,Kaffee,Tinte,Kater,Teer
Papier: Brief,Heft,Karte,Buch,Tüte,Pass,Zeitung,Schere
Post: Brief,Paket,Marke,Taube,Karte
Abenteuer: Schatz,Peitsche,Hut,Museum,Höhle
Labor: Atom,Virus,Säure,Professor,Mikroskop,Ratte
Jagd: Jäger,Bogen,Falle,Hund,Hase,Fuchs,Pfeil
`;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const norm = (s) => String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[^a-z0-9]/g, "");
  const TAGS = new Map();  // clue -> Set of words
  const OF = new Map();    // word -> Set of clues
  for (const line of LINKS.trim().split("\n")) {
    const at = line.indexOf(":"), tag = line.slice(0, at).trim(), words = line.slice(at + 1).split(",").map((w) => w.trim()).filter(Boolean);
    TAGS.set(tag, new Set(words));
    words.forEach((w) => OF.set(w, (OF.get(w) || new Set()).add(tag)));
  }
  const WORDS = [...OF.keys()];
  const TAG_BY_NORM = new Map([...TAGS.keys()].map((t) => [norm(t), t]));
  const WORD_BY_NORM = new Map(WORDS.map((w) => [norm(w), w]));

  const normTime = (n) => (n != null && n !== "" && TIMES.includes(+n) ? +n : 0);
  const normLevel = (n) => (own(LEVELS, n) ? +n : 2);
  const normRole = (r) => (r === "chief" ? "chief" : "guess");
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const seats = (S, team) => S.players.map((_, i) => i).filter((i) => S.players[i].team === team);
  const chiefOf = (S, team) => S.players.findIndex((p) => p.team === team && p.chief);
  const guessersOf = (S, team) => seats(S, team).filter((i) => !S.players[i].chief);
  const left = (S, team) => S.key.filter((k, i) => k === team && !S.open[i]).length;

  // ---------- setup ----------
  // players: [{ name, bot, avatar }]; opts: { time, level, quick, role }. quick (single player): no choosing of teams, the person gets `role`.
  function newGame(players, opts) {
    opts = opts || {};
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, team: i % 2, chief: false })),
      time: normTime(opts.time), level: normLevel(opts.level), quick: !!opts.quick, role: normRole(opts.role), round: 0, used: [], last: null, log: []
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    split(S);
    startRound(S);
    return S;
  }
  // people and computers spread evenly over the teams; a computer is the chief when the team has one (it gives good clues, but it understands ours less well)
  function split(S) {
    const order = S.quick ? S.players.map((_, i) => i) : shuffle(S.players.map((_, i) => i)).sort((a, b) => S.players[a].bot - S.players[b].bot);
    order.forEach((i, k) => { S.players[i].team = k % 2; S.players[i].chief = false; });
    for (const t of [0, 1]) {
      const list = seats(S, t);
      if (!list.length) continue;
      const bot = list.find((i) => S.players[i].bot), human = list.find((i) => !S.players[i].bot);
      const pick = S.quick && t === S.players[0].team && S.role === "chief" ? 0 : bot != null ? bot : human;
      S.players[pick].chief = true;
    }
  }
  function startRound(S) {
    S.round++;
    S.last = null; S.log = []; S.clue = null; S.marks = {}; S.clues = []; S.seq = 0; S.until = 0; S.total = 0;
    deal(S);
    S.phase = "setup"; S.cur = -1;
    if (S.quick) begin(S, []);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // drawn last, so a seeded tutorial deals the same game
  }
  function deal(S) {
    let pool = WORDS.filter((w) => !S.used.includes(w));
    if (pool.length < SIZE) { S.used = []; pool = WORDS.slice(); }
    S.words = shuffle(pool.slice()).slice(0, SIZE);
    S.used = S.used.concat(S.words);
    S.first = rand(2);
    S.key = shuffle([].concat(Array(9).fill(S.first), Array(8).fill(1 - S.first), Array(7).fill(NEUTRAL), [KILLER]));
    S.open = Array(SIZE).fill(false);
  }
  const ready = (S) => [0, 1].every((t) => chiefOf(S, t) >= 0 && guessersOf(S, t).length > 0);
  function begin(S, events) { S.turn = 0; events.push({ t: "begin", team: S.first }); toClue(S, S.first, events); }

  function clock(S) { S.total = S.time * 1000; S.until = S.time ? Date.now() + S.total : 0; }
  function toClue(S, team, events) {
    S.phase = "clue"; S.team = team; S.turn++; S.cur = chiefOf(S, team); S.clue = null; S.marks = {}; S.picked = 0; S.seq++;
    clock(S);
    events.push({ t: "turn", team });
  }
  const say = (S, x) => { S.log.push(x); if (S.log.length > MAX_LOG) S.log.shift(); };

  function finish(S, team, reason, events) {
    const winners = seats(S, team);
    winners.forEach((i) => { S.players[i].wins++; });
    S.phase = "roundEnd"; S.cur = -1; S.until = 0; S.marks = {};
    S.last = { winners, team, reason, over: true, turns: S.turn };
    events.push({ t: "end", team, reason, winners });
  }

  // ---------- the clue ----------
  // one word that is not on the table (nor part of an uncovered word, nor the other way round). Returns an error text or null.
  function clueError(S, text) {
    if (typeof text !== "string") return "Schreib einen Hinweis.";
    const w = text.trim();
    if (!w) return "Schreib einen Hinweis.";
    if (w.length > 24) return "Der Hinweis ist zu lang.";
    if (!/^[\p{L}\p{N}]+(-[\p{L}\p{N}]+)*$/u.test(w)) return "Nur ein einzelnes Wort, ohne Leerzeichen.";
    const c = norm(w);
    if (!c) return "Schreib einen Hinweis aus Buchstaben.";
    const hit = S.words.find((x, i) => { if (S.open[i]) return false; const n = norm(x); return n === c || (c.length > 2 && n.includes(c)) || (n.length > 2 && c.includes(n)); });
    return hit ? `„${hit}“ liegt auf dem Tisch, das ist zu nah dran.` : null;
  }

  // ---------- actions ----------
  // {t:"side",team,chief} {t:"shuffle"} {t:"go"} {t:"clue",text,n} (n 0-9, -1 = any number) {t:"mark",i} {t:"pick",i} {t:"stop"} {t:"skip"} {t:"giveup"} {t:"next"}
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = S.players[pi];
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Das Spiel läuft noch.");
      rotate(S); startRound(S);
      return ok();
    }
    if (S.phase === "roundEnd") return fail("Das Spiel ist vorbei.");

    if (S.phase === "setup") {
      if (a.t === "side") {
        if ((a.team !== 0 && a.team !== 1) || typeof a.chief !== "boolean") return fail("Diesen Platz gibt es nicht.");
        if (P.team === a.team && P.chief === a.chief) return ok();
        if (a.chief) {
          const c = chiefOf(S, a.team);
          if (c >= 0 && !S.players[c].bot) return fail(`${S.players[c].name} ist schon Chef.`);
          if (c >= 0) S.players[c].chief = false;
        }
        P.team = a.team; P.chief = a.chief;
        fillUp(S);
        events.push({ t: "side", pi });
        return ok();
      }
      if (a.t === "shuffle") { split(S); events.push({ t: "shuffle" }); return ok(); }
      if (a.t === "go") {
        if (!ready(S)) return fail("Jedes Team braucht einen Chef und mindestens einen Ermittler.");
        begin(S, events);
        return ok();
      }
      return fail("Erst die Teams festlegen.");
    }

    if (a.t === "giveup") { events.push({ t: "giveup", pi }); finish(S, 1 - P.team, "giveup", events); return ok(); }
    if (a.t === "skip") { endTurn(S, events, "skip"); return ok(); } // the server lets only the host do this

    if (P.team !== S.team) return fail(`Team ${TEAMS[S.team]} ist dran.`);
    if (a.t === "clue") {
      if (S.phase !== "clue") return fail("Der Hinweis steht schon.");
      if (!P.chief) return fail("Nur der Chef gibt Hinweise.");
      if (!Number.isInteger(a.n) || a.n < -1 || a.n > 9) return fail("Wähle eine Zahl.");
      const e = clueError(S, a.text);
      if (e) return fail(e);
      S.clue = { text: a.text.trim(), n: a.n, team: S.team, pi };
      S.clues.push(Object.assign({ hits: [] }, S.clue));
      S.phase = "guess"; S.picked = 0; S.marks = {}; S.seq++;
      S.cur = guessersOf(S, S.team)[0];
      clock(S);
      say(S, { k: "clue", team: S.team, pi, text: S.clue.text, n: a.n });
      events.push({ t: "clue", team: S.team, text: S.clue.text, n: a.n });
      return ok();
    }
    if (S.phase !== "guess") return fail("Warte auf den Hinweis.");
    if (P.chief) return fail("Der Chef rät nicht mit. Pokerface!");
    if (a.t === "stop") {
      if (!S.picked) return fail("Mindestens ein Wort müsst ihr aufdecken.");
      endTurn(S, events, "stop");
      return ok();
    }
    if (a.t !== "mark" && a.t !== "pick") return fail("Unbekannte Aktion.");
    if (!Number.isInteger(a.i) || a.i < 0 || a.i >= SIZE) return fail("Dieses Wort gibt es nicht.");
    if (S.open[a.i]) return fail("Dieses Wort ist schon aufgedeckt.");
    if (a.t === "mark") { // a tip for the others of the team, everybody sees it
      if (S.marks[pi] === a.i) delete S.marks[pi]; else S.marks[pi] = a.i;
      S.seq++;
      events.push({ t: "mark", pi, i: a.i, on: S.marks[pi] === a.i });
      return ok();
    }
    const kind = S.key[a.i], mine = kind === S.team;
    S.open[a.i] = true; S.picked++; S.seq++;
    for (const k of Object.keys(S.marks)) if (S.marks[k] === a.i) delete S.marks[k];
    S.clues[S.clues.length - 1].hits.push({ i: a.i, kind });
    say(S, { k: "pick", team: S.team, pi, i: a.i, kind });
    events.push({ t: "pick", pi, i: a.i, kind, team: S.team });
    if (kind === KILLER) { finish(S, 1 - S.team, "killer", events); return ok(); }
    for (const t of [S.team, 1 - S.team]) if (!left(S, t)) { finish(S, t, "all", events); return ok(); }
    if (!mine) endTurn(S, events, "wrong");
    else if (S.clue.n > 0 && S.picked > S.clue.n) endTurn(S, events, "max");
    else clock(S); // a right word: the clock starts again
    return ok();
  }
  function endTurn(S, events, why) {
    if (why === "time" || why === "skip") say(S, { k: why, team: S.team });
    events.push({ t: "endturn", team: S.team, why });
    toClue(S, 1 - S.team, events);
  }
  // somebody took the seat of a chief or left one: computers fill the gaps, a person only when there is no computer
  function fillUp(S) {
    for (const t of [0, 1]) if (chiefOf(S, t) < 0) { const b = seats(S, t).find((i) => S.players[i].bot); if (b != null) S.players[b].chief = true; }
  }
  // a new game with the same teams: the chair of the chief moves on (alone the person keeps the chosen role)
  function rotate(S) {
    if (S.quick) return;
    for (const t of [0, 1]) {
      const list = seats(S, t), c = chiefOf(S, t);
      if (list.length < 2 || c < 0) continue;
      S.players[c].chief = false; S.players[list[(list.indexOf(c) + 1) % list.length]].chief = true;
    }
  }

  // ---------- time ----------
  const nextDeadline = (S) => (S && S.until && (S.phase === "clue" || S.phase === "guess") ? Math.max(0, S.until - Date.now()) : -1);
  function tick(S) {
    const events = [];
    if (nextDeadline(S) !== 0) return events;
    endTurn(S, events, "time");
    return events;
  }
  function resume(S, now) { now = now || Date.now(); if (S.until) S.until += Math.max(0, now - (S.savedAt || now)); S.savedAt = now; return S; }

  // ---------- computer players ----------
  // how well a clue fits a word: 1 = it is one of the word's own clues; clues that are words of the game fit through their shared clues
  function fit(text, word) {
    const c = norm(text), tags = OF.get(word) || new Set(), w = norm(word);
    const stem = c.length > 4 ? [c, c.replace(/(en|er|es|e|n|s)$/, "")] : [c];
    for (const s of stem) { const tag = TAG_BY_NORM.get(s); if (tag) return tags.has(tag) ? 1 : 0; }
    const known = WORD_BY_NORM.get(c) || WORD_BY_NORM.get(stem[stem.length - 1]);
    if (known) { let n = 0; for (const t of OF.get(known)) if (tags.has(t)) n++; if (n) return Math.min(0.95, 0.5 + 0.2 * n); }
    let best = 0;
    for (const t of tags) { const n = norm(t); if (n.length > 2 && c.length > 2 && (c.includes(n) || n.includes(c))) best = Math.max(best, 0.7); }
    if (c.length > 3 && w.length > 3 && c.slice(0, 4) === w.slice(0, 4)) best = Math.max(best, 0.4);
    return best;
  }
  // the clues a chief of this team could give, best first: { text, own: [indexes], n }
  function clueIdeas(S, team, wanted) {
    const out = [], given = new Set(S.clues.filter((c) => c.team === team).map((c) => c.text));
    for (const [tag, words] of TAGS) {
      if (clueError(S, tag)) continue;
      const own = [], bad = { foe: 0, neutral: 0, killer: 0 };
      S.words.forEach((w, i) => {
        if (S.open[i] || !words.has(w)) return;
        const k = S.key[i];
        if (k === team) own.push(i); else if (k === KILLER) bad.killer++; else if (k === NEUTRAL) bad.neutral++; else bad.foe++;
      });
      if (!own.length || bad.killer) continue;
      if (wanted && !wanted.every((i) => own.includes(i))) continue;
      out.push({ text: tag, own, n: own.length, score: own.length - bad.foe * 1.6 - bad.neutral * 0.8 - (given.has(tag) ? 1.5 : 0) });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  function botClue(S, pi) {
    const team = S.players[pi].team, level = lvOf(S, pi), ideas = clueIdeas(S, team), max = { 1: 2, 2: 3, 3: 4 }[level];
    if (ideas.length) {
      const top = level === 1 ? ideas[rand(Math.min(4, ideas.length))] : ideas[0];
      return { t: "clue", text: top.text, n: Math.min(max, top.n) };
    }
    // nothing safe is left: any clue of an own word, else a word that says nothing
    for (let i = 0; i < SIZE; i++) if (!S.open[i] && S.key[i] === team) for (const t of OF.get(S.words[i])) if (!clueError(S, t)) return { t: "clue", text: t, n: 1 };
    const t = ["Rätsel", "Irgendwas", "Zufall"].find((x) => !clueError(S, x));
    return { t: "clue", text: t, n: 1 };
  }
  // the covered words the guesser pi would take for the clue, best first
  function ranking(S, pi) {
    const miss = { 1: 0.35, 2: 0.12, 3: 0 }[lvOf(S, pi)];
    return S.words.map((w, i) => ({ i, f: S.open[i] ? -1 : fit(S.clue.text, w) }))
      .filter((x) => x.f >= 0).map((x) => ({ i: x.i, f: x.f, s: x.f + Math.random() * 0.05 - (Math.random() < miss ? 0.6 : 0) })).sort((a, b) => b.s - a.s);
  }
  const people = (S, team) => guessersOf(S, team).filter((i) => !S.players[i].bot);
  // The next computer move { pi, delay, key } or null; the server and the browser both ask this.
  function botPlan(S) {
    const bot = (i) => i >= 0 && S.players[i] && S.players[i].bot;
    if (S.phase === "setup") return S.players.every((p) => p.bot) ? { pi: 0, delay: 1500, key: `go:${S.uid}` } : null;
    if (S.phase === "clue") return bot(S.cur) ? { pi: S.cur, delay: 4500 + (S.uid + S.turn * 7) % 3500, key: `c:${S.uid}:${S.turn}` } : null;
    if (S.phase !== "guess") return null;
    const list = guessersOf(S, S.team), bots = list.filter(bot);
    if (!bots.length) return null;
    if (!people(S, S.team).length) return { pi: bots[S.picked % bots.length], delay: S.picked ? 2600 : 3800, key: `g:${S.uid}:${S.turn}:${S.picked}` };
    // together with people the computer only marks what it would take, the people decide
    const pi = bots.find((i) => S.marks[i] === undefined);
    return pi != null && ranking(S, pi).some((x) => x.f >= 0.4) ? { pi, delay: 3200, key: `m:${S.uid}:${S.turn}:${S.picked}:${pi}` } : null;
  }
  function botMove(S, pi) {
    const P = S.players[pi];
    if (!P) return null;
    if (S.phase === "setup") return { t: ready(S) ? "go" : "shuffle" };
    if (P.team !== S.team) return null;
    if (S.phase === "clue") return P.chief ? botClue(S, pi) : null;
    if (S.phase !== "guess" || P.chief) return null;
    const r = ranking(S, pi);
    if (people(S, S.team).some((i) => i !== pi)) return S.marks[pi] === undefined && r[0] && r[0].f >= 0.4 ? { t: "mark", i: r[0].i } : null;
    const enough = S.clue.n > 0 && S.picked >= S.clue.n;
    if (S.picked && (enough || !r[0] || r[0].f < 0.4)) return { t: "stop" };
    return r[0] ? { t: "pick", i: r[0].i } : { t: "stop" };
  }
  const waitingFor = (S) => (S.phase === "clue" ? S.cur : S.phase === "guess" ? (people(S, S.team)[0] != null ? people(S, S.team)[0] : S.cur) : -1);

  // ---------- what a player sees ----------
  // The colours of covered words go only to the chiefs (and to everybody once the game is over).
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1, over = S.phase === "roundEnd", chief = me >= 0 && S.players[me].chief && S.phase !== "setup";
    const show = over || chief, table = S.phase !== "setup";
    const text = (l) => {
      const who = l.pi != null && S.players[l.pi] ? S.players[l.pi].name : "";
      if (l.k === "clue") return `${who}: „${l.text}“ ${l.n < 0 ? "∞" : l.n}`;
      if (l.k === "pick") return `${who} deckt „${S.words[l.i]}“ auf: ${l.kind === l.team ? "richtig" : l.kind === KILLER ? "der Attentäter!" : l.kind === NEUTRAL ? "Zivilist" : `Team ${TEAMS[l.kind]}`}`;
      return l.k === "time" ? `Team ${TEAMS[l.team]}: Zeit abgelaufen` : `Team ${TEAMS[l.team]} wurde übersprungen`;
    };
    return {
      me, phase: S.phase, cur: S.cur, team: S.phase === "setup" ? S.first : S.team, first: S.first, turn: S.turn || 0, round: S.round, rid: S.uid, seq: S.seq, level: S.level, time: S.time, quick: S.quick,
      left: S.until ? Math.max(0, S.until - Date.now()) : 0, total: S.total,
      words: table ? S.words : [], open: table ? S.open.map((o, i) => (o ? S.key[i] : -1)) : [], key: show ? S.key : null,
      remain: [left(S, 0), left(S, 1)], ready: ready(S), clue: S.clue, picked: S.picked || 0, marks: Object.keys(S.marks).map((k) => [+k, S.marks[k]]),
      clues: S.clues.map((c) => ({ team: c.team, text: c.text, n: c.n, hits: c.hits })),
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, team: p.team, chief: p.chief })),
      log: S.log.map(text), last: S.last
    };
  }

  return {
    MAX_PLAYERS, MIN_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, TIMES, ROLES, TEAMS, NEUTRAL, KILLER, SIZE, WORDS, TAGS,
    normTime, normLevel, normRole, norm, newGame, startRound, act, tick, nextDeadline, resume, botPlan, botMove, waitingFor, clueError, clueIdeas, fit, view
  };
});
