// Scribble engine. Pure state + rules, shared by the browser (single player) and the Node server
// (online). No DOM, no I/O. Like skribbl.io: each player in turn picks one of a few words and
// draws it; everybody else types guesses. The sooner a guess is right, the more points. The
// number of letters is shown on top and letters are revealed step by step. The computers only
// guess, they never draw.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ScribbleGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 10;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno", "Clara Code", "Mini Max"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = "\ue112"; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  // settings: rounds (everybody draws once per round), seconds to guess, words to pick from, letters revealed
  const ROUNDS = [1, 2, 3, 4, 5, 6, 8, 10];
  const TIMES = [30, 45, 60, 80, 100, 120, 150, 180];
  const WORD_CHOICES = [1, 2, 3, 4, 5];
  const HINTS = [0, 1, 2, 3, 4, 5];
  const DEFAULTS = { rounds: 3, time: 80, words: 3, hints: 2, level: 2 };
  const PICK_MS = 15000, REVEAL_MS = 6000;
  const CANVAS_W = 1000, CANVAS_H = 750;
  // the last colour is white: it is the eraser
  const PALETTE = ["#1a1426", "#6b6b78", "#b8b8c4", "#e0393e", "#f08a24", "#f4a31b", "#f2d13a", "#9fd33b", "#3fb86b", "#1fb5a8", "#2f8fe0", "#2b4fc4", "#7a4fd0", "#d94fb0", "#f2a6c4", "#c98a5b", "#7a4a2a", "#ffffff"];
  const WIDTHS = [4, 9, 18, 34];
  const MAX_OPS = 80, MAX_NUMS = 600, MAX_STROKES = 400, MAX_POINTS = 8000;
  const MAX_FEED = 40;

  // Words by difficulty (easy, medium, hard). "A|B" gives alternatives that also count.
  const split = (s) => s.split(",").map((w) => w.trim()).filter(Boolean);
  const WORDS = [
    split("Haus,Sonne,Baum,Katze,Hund,Fisch,Blume,Auto,Apfel,Mond,Stern,Herz,Schlange,Vogel,Schmetterling,Fahrrad,Brille,Schuh,Tisch,Stuhl,Eis,Banane,Pizza,Ball,Boot,Regenschirm,Uhr,Schlüssel,Krone,Wolke,Pilz,Kuh,Ente,Torte,Zug,Flugzeug,Lampe,Telefon,Buch,Zahnbürste,Birne,Erdbeere,Kirsche,Tomate,Karotte,Zwiebel,Käse,Brot,Ei,Kerze,Geschenk,Luftballon,Hut,Mütze,Socke,Hose,Jacke,Handschuh,Schaf,Schwein,Pferd,Hase,Maus,Frosch,Biene,Marienkäfer,Ameise,Spinne,Elefant,Giraffe,Löwe,Affe,Bär,Wal,Hai,Krebs,Muschel,Insel,Berg,Wald,Fluss,Brücke,Turm,Tür,Fenster,Dach,Treppe,Bett,Sofa,Spiegel,Besen,Eimer,Löffel,Gabel,Messer,Teller,Tasse,Flasche,Glas,Kamm,Seife,Zahn,Nase,Auge,Ohr,Hand,Fuß,Daumen,Bauch,Haar,Schiff,Bus,Rakete,Rad,Anker,Flagge,Pfeil,Kreuz,Blitz,Regen,Schnee,Feuer,Tropfen,Welle,Sand,Stein,Blatt,Ast,Nest,Kuchen,Keks,Bonbon,Lolli,Honig,Milch,Wurst"),
    split("Leuchtturm,Schaukel,Regenbogen,Vulkan,Roboter,Fernseher,Gitarre,Schneemann,Nashorn,Wasserfall,Hängematte,Kaktus,Skateboard,Pinguin,Hubschrauber,Burg,Zelt,Fallschirm,Eisbär,Piratenschiff,Kühlschrank,Staubsauger,Schildkröte,Känguru,Fernglas,Waschmaschine,Raumschiff,Dinosaurier,Hamburger,Windmühle,Wecker,Briefkasten,Zirkus,Krokodil,Feuerwehr,Sanduhr,Trampolin,Kürbis,Schatzkarte,Taschenlampe,Bügeleisen,Mülleimer,Lagerfeuer,Zahnarzt,Friseur,Geburtstagstorte,Weihnachtsbaum,Osterhase,Nikolaus,Vogelscheuche,Wohnwagen,Traktor,Bagger,Kran,Krankenwagen,Polizeiauto,Seilbahn,Achterbahn,Riesenrad,Karussell,Zauberer,Hexe,Drache,Einhorn,Meerjungfrau,Vampir,Gespenst,Ritter,Prinzessin,Pirat,Cowboy,Astronaut,Taucher,Clown,Koch,Angler,Gärtner,Maler,Briefträger,Trommel,Klavier,Geige,Trompete,Mikrofon,Kopfhörer,Kamera,Laptop,Tastatur,Drucker,Steckdose,Glühbirne,Batterie,Magnet,Kompass,Lupe,Schere,Hammer,Säge,Schraube,Leiter,Schubkarre,Gießkanne,Sonnenblume,Tannenzapfen,Eichhörnchen,Igel,Fledermaus,Flamingo,Papagei,Pfau,Eule,Seepferdchen,Qualle,Tintenfisch,Delfin,Walross,Faultier,Zebra,Nilpferd,Stachelschwein,Hängebrücke,Wasserhahn,Badewanne,Toilette,Dusche,Kleiderschrank,Bücherregal,Kronleuchter,Kamin,Schornstein,Wetterhahn,Windrad,Solaranlage,Rollstuhl,Schaukelpferd,Puppenhaus,Sandburg,Eistüte,Popcorn,Brezel,Spaghetti,Spiegelei,Pfannkuchen,Lebkuchenhaus,Zahnspange,Hufeisen,Wünschelrute,Kuckucksuhr,Marionette,Litfaßsäule,Parkuhr,Rasenmäher,Sprungturm,Surfbrett,Schnorchel,Boxhandschuh,Goldfischglas,Vogelhaus,Hundehütte,Spinnennetz,Bienenstock,Maulwurfshügel,Ameisenhaufen,Zapfsäule,Ampel,Wegweiser,Gartenzwerg,Liegestuhl,Sonnenschirm,Grillzange,Nussknacker,Korkenzieher,Dosenöffner,Schneebesen,Nudelholz,Sparschwein,Mausefalle,Reißverschluss,Sicherheitsnadel,Büroklammer,Wäscheklammer,Kleiderbügel,Stethoskop,Krücke"),
    split("Sonnenfinsternis,Zeitmaschine,Hochzeit,Erdbeben,Wettervorhersage,Stau,Langeweile,Mülltrennung,Fußgängerzone,Schlafwandler,Sprachassistent,Gänsehaut,Heimweh,Schnitzeljagd,Sackgasse,Zebrastreifen,Wasserrutsche,Flaschenpost,Gewitter,Detektiv,Kettenreaktion,Wanderdüne,Mitternacht,Schiffbruch,Lampenfieber,Bermudadreieck,Schlaraffenland,Jetlag,Liebeskummer,Mondfinsternis,Vulkanausbruch,Schneeballschlacht,Weltraumspaziergang,Zauberlehrling,Geisterbahn,Schwarzes Loch,Fata Morgana,Perpetuum mobile,Dornröschen,Aschenputtel,Rotkäppchen,Hängebauchschwein,Wetterfrosch,Nachtschwärmer,Glückspilz,Schnarchen,Sonnenbrand,Gummistiefel,Schneeschaufel,Waschbär,Nebelhorn,Schadenfreude,Fernweh,Muskelkater,Ohrwurm,Zeitdruck,Frühjahrsputz,Kindergeburtstag,Klassentreffen,Führerschein,Steuererklärung,Stromausfall,Verspätung,Feierabend,Morgenmuffel,Nachbarschaftsstreit,Schluckauf,Platzangst,Höhenangst,Gedankenblitz,Geheimnis,Überraschung,Versteigerung,Warteschlange,Umzug,Flohmarkt,Schatzsuche,Zeugnisvergabe,Elternabend,Betriebsausflug,Junggesellenabschied,Silvester,Aprilscherz,Sternschnuppe,Polarlicht,Lawine,Treibsand,Gezeiten,Echo,Schatten,Spiegelbild,Schwerkraft,Stille,Gleichgewicht,Windstille,Sauerstoff,Recycling,Klimawandel,Homeoffice,Videokonferenz,Selfie,Passwort,Funkloch,Ladekabelsalat,Navigationsgerät,Selbstbedienungskasse,Autowaschanlage,Rolltreppe,Drehtür,Notausgang,Fundbüro,Geisterfahrer,Schwarzfahrer,Maulwurf im Garten,Katzenwäsche,Bärenhunger,Eselsbrücke,Pechvogel,Angsthase,Bücherwurm,Stubenhocker,Sündenbock,Lackaffe,Rabeneltern,Krokodilstränen,Schneckentempo,Elefantengedächtnis,Froschperspektive,Vogelperspektive,Luftschloss,Seifenblase,Teufelskreis,Zwickmühle,Tapetenwechsel,Blitzableiter,Ampelmännchen,Zungenbrecher,Purzelbaum,Handstand,Seiltänzer,Bauchredner,Schlangenbeschwörer,Feuerschlucker,Taschendieb,Leibwächter,Nachtwächter,Dirigent,Schiedsrichter,Fluglotse,Schornsteinfeger,Tierpräparator,Wahrsagerin,Trauzeuge,Babysitter,Atlantis,Freiheitsstatue,Eiffelturm,Pyramide,Kolosseum,Trojanisches Pferd,Rattenfänger,Froschkönig,Rumpelstilzchen,Schneewittchen,Frankenstein,Sherlock Holmes")
  ];

  const normRounds = (n) => (ROUNDS.includes(+n) ? +n : DEFAULTS.rounds);
  const normTime = (n) => (TIMES.includes(+n) ? +n : DEFAULTS.time);
  const normWords = (n) => (WORD_CHOICES.includes(+n) ? +n : DEFAULTS.words);
  const normHints = (n) => (n != null && n !== "" && HINTS.includes(+n) ? +n : DEFAULTS.hints);
  const normLevel = (n) => (Object.prototype.hasOwnProperty.call(LEVELS, n) ? +n : DEFAULTS.level);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- guessing ----------
  const ARTICLES = ["der", "die", "das", "ein", "eine", "einen", "dem", "den"];
  const norm = (s) => {
    const words = String(s).toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length > 1 && ARTICLES.includes(words[0])) words.shift();
    return words.join("").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  };
  function lev(a, b) {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // "ok" = counts as the word (typos and a plural ending are fine), "close" = nearly, "no"
  function match(alias, text) {
    const g = norm(text);
    if (!g) return "no";
    let res = "no";
    for (const a of alias.map(norm)) {
      if (!a) continue;
      if (g === a) return "ok";
      if (a.length >= 4 && ["n", "e", "s", "en", "er", "es"].includes(g.slice(a.length)) && g.startsWith(a)) return "ok";
      const d = lev(g, a);
      if (a.length >= 11 ? d <= 2 : a.length >= 6 ? d <= 1 : false) return "ok";
      if ((a.length >= 6 && d <= 2) || (a.length >= 4 && d <= 1) || (a.length >= 5 && g.length >= 4 && (g.includes(a) || a.includes(g)))) res = "close";
    }
    return res;
  }

  // a few different words: mixed difficulty, none played in this game yet
  function wordChoices(S) {
    const out = [];
    const taken = (w) => out.some((o) => o.text === w.text);
    const draw = (level) => {
      for (let tries = 0; tries < 3; tries++) {
        const pool = WORDS[level - 1].filter((w) => !S.used.includes(w));
        if (!pool.length) { S.used = S.used.filter((w) => !WORDS[level - 1].includes(w)); continue; }
        const raw = pool[rand(pool.length)], alias = raw.split("|").map((x) => x.trim());
        const w = { raw, text: alias[0], alias, d: level };
        if (!taken(w)) return w;
      }
      return null;
    };
    // with three or more to pick from there is always a hard one and at most one easy one; with fewer the hard ones are just likely
    const slots = S.words >= 3 ? [Math.random() < 0.5 ? 1 : 2, 2, 3] : [];
    for (let k = 0; out.length < S.words && k < S.words * 6; k++) {
      const r = Math.random(), level = k < slots.length ? slots[k] : r < 0.15 ? 1 : r < 0.55 ? 2 : 3;
      const w = draw(level);
      if (w) out.push(w);
    }
    return out;
  }

  const isLetter = (ch) => /[\p{L}\p{N}]/u.test(ch);
  const letterCount = (text) => Array.from(text).filter(isLetter).length;
  // "_ _ a _ _": revealed letters stay, the rest becomes "_", spaces and dashes show
  function pattern(S) {
    const shown = S.hintOrder.slice(0, S.hints);
    return Array.from(S.word.text).map((ch, i) => (!isLetter(ch) || shown.includes(i) ? ch : "_")).join("");
  }

  // ---------- setup ----------
  // players: [{ name, bot, avatar }]; opts: { rounds, time, words, hints, level }
  function newGame(players, opts) {
    opts = opts || {};
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, score: 0 })),
      rounds: normRounds(opts.rounds), time: normTime(opts.time), words: normWords(opts.words), hintCount: normHints(opts.hints), level: normLevel(opts.level),
      round: 0, starter: 0, last: null, used: []
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    S.starter = rand(S.players.length);
    startRound(S);
    return S;
  }

  // a new game: everybody's score starts again, wins stay
  function startRound(S) {
    S.round++;
    S.last = null;
    S.hist = [];
    S.turn = 0;
    S.idx = -1;
    S.players.forEach((p) => { p.score = 0; });
    const humans = S.players.map((p, i) => i).filter((i) => !S.players[i].bot);
    const start = humans.length ? S.starter % humans.length : 0;
    S.order = [];
    for (let r = 0; r < S.rounds; r++) for (let k = 0; k < humans.length; k++) S.order.push(humans[(start + k) % humans.length]);
    S.starter = (S.starter + 1) % S.players.length;
    S.turns = S.order.length;
    S.perRound = humans.length || 1;
    nextTurn(S, []);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch: key for confetti, statistics and the clocks. Drawn last, so a seeded tutorial deals the same game
  }

  function nextTurn(S, events) {
    do S.idx++; while (S.idx < S.order.length && S.players[S.order[S.idx]].bot); // computers that took over a seat never draw
    if (S.idx >= S.order.length) return endRound(S, events);
    const pi = S.order[S.idx];
    S.turn++;
    S.cur = pi;
    S.cands = wordChoices(S);
    S.word = null;
    S.solved = {}; S.feed = []; S.fn = 0; S.draw = []; S.dn = 0; S.hints = 0; S.hintOrder = []; S.bots = {}; S.lastTurn = null;
    S.sumPts = 0;
    events.push({ t: "turn", pi });
    if (S.cands.length <= 1) { chooseWord(S, 0, events); return; }
    S.phase = "choose";
    S.until = Date.now() + PICK_MS;
  }

  function chooseWord(S, i, events) {
    S.word = S.cands[i] || S.cands[0];
    S.used.push(S.word.raw);
    if (S.used.length > 400) S.used.shift();
    S.cands = [];
    const now = Date.now(), total = S.time * 1000;
    S.phase = "play";
    S.startedAt = now;
    S.total = total;
    S.until = now + total;
    S.hints = 0;
    const idx = Array.from(S.word.text).map((ch, k) => (isLetter(ch) ? k : -1)).filter((k) => k >= 0);
    S.hintOrder = shuffle(idx);
    S.maxHints = Math.min(S.hintCount, Math.floor(idx.length / 2));
    // when the computers guess: a plan made now, played by botPlan/botMove
    const ease = 1.08 - 0.13 * S.word.d;
    S.bots = {};
    const shape = (w) => Array.from(w, (ch) => (isLetter(ch) ? "_" : ch)).join("");
    const pool = WORDS.flat().map((w) => w.split("|")[0]).filter((w) => w !== S.word.text && shape(w) === shape(S.word.text));
    S.players.forEach((p, i) => {
      if (!p.bot || i === S.cur) return;
      const lv = lvOf(S, i), base = { 1: 0.5, 2: 0.78, 3: 0.95 }[lv] * ease, early = { 1: 0.35, 2: 0.22, 3: 0.12 }[lv];
      const q = [];
      const wrongs = pool.length && Math.random() < 0.55 ? 1 + rand(3) : 0;
      for (let k = 0; k < wrongs; k++) q.push({ at: Math.round(total * (0.08 + Math.random() * 0.6)), text: pool[rand(pool.length)], ok: false });
      if (Math.random() < base) q.push({ at: Math.round(total * (early + Math.random() * 0.62)), text: S.word.text, ok: true });
      S.bots[i] = q.sort((x, y) => x.at - y.at);
    });
    events.push({ t: "go" });
  }

  const guessers = (S) => S.players.map((p, i) => i).filter((i) => i !== S.cur);

  function endTurn(S, reason, events) {
    const solvers = Object.keys(S.solved).map(Number);
    const g = guessers(S).length || 1;
    const drawerPts = solvers.length ? Math.round(S.sumPts / g) : 0; // like skribbl: the average of what the guessers got
    S.players[S.cur].score += drawerPts;
    S.lastTurn = { pi: S.cur, word: S.word.text, solvers, got: Object.assign({}, S.solved), drawerPts, reason };
    S.hist.push({ turn: S.turn, pi: S.cur, word: S.word.text, solvers });
    if (S.hist.length > 60) S.hist.shift();
    S.phase = "reveal";
    S.until = Date.now() + REVEAL_MS;
    events.push({ t: "reveal", pi: S.cur, word: S.word.text, solvers, reason });
  }

  function endRound(S, events) {
    const top = Math.max(...S.players.map((p) => p.score));
    const winners = top > 0 ? S.players.map((p, i) => i).filter((i) => S.players[i].score === top) : [];
    winners.forEach((i) => { S.players[i].wins++; });
    S.phase = "roundEnd";
    S.cur = -1;
    S.word = null;
    S.last = { winners, over: true, turns: S.turn, top };
    events.push({ t: "end", winners });
  }

  // ---------- time ----------
  // the k-th hint (1-based) comes at k/(hints+1) of the time
  const hintAt = (S, k) => S.startedAt + S.total * (k / ((S.hintCount || 0) + 1));
  function nextDeadline(S) {
    if (!S || !S.until) return -1;
    let at = S.until;
    if (S.phase === "play") {
      if (S.hints < (S.maxHints || 0)) at = Math.min(at, hintAt(S, S.hints + 1));
    } else if (S.phase !== "choose" && S.phase !== "reveal") return -1;
    return Math.max(0, at - Date.now());
  }

  // Advance whatever has run out (hint, choosing time, drawing time, reveal time). Returns events.
  function tick(S) {
    const events = [], now = Date.now();
    if (!S || !S.until) return events;
    if (S.phase === "choose" && now >= S.until) chooseWord(S, rand(S.cands.length), events);
    else if (S.phase === "play") {
      if (now >= S.until) endTurn(S, "time", events);
      else if (S.hints < (S.maxHints || 0) && now >= hintAt(S, S.hints + 1)) { S.hints++; events.push({ t: "hint", n: S.hints }); }
    } else if (S.phase === "reveal" && now >= S.until) nextTurn(S, events);
    return events;
  }

  // A saved single player game goes on where it stopped: the clocks stood still while it was closed. (Older saves have no savedAt.)
  function resume(S, now) {
    now = now || Date.now();
    const away = Math.max(0, now - (S.savedAt || (S.phase === "play" ? S.startedAt : now)));
    if (S.until) S.until += away;
    if (S.startedAt) S.startedAt += away;
    S.savedAt = now;
    return S;
  }

  // ---------- actions ----------
  // Actions: {t:"pick",i} {t:"giveup"} {t:"guess",text} {t:"skip"} {t:"next"}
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
    if (S.phase === "roundEnd") return fail("Gerade spielt niemand.");
    if (a.t === "skip") { // a computer holds the seat of whoever is on: nothing to draw
      if (!S.players[S.cur] || !S.players[S.cur].bot || (S.phase !== "choose" && S.phase !== "play")) return fail("Niemand muss übersprungen werden.");
      nextTurn(S, events);
      return ok();
    }
    if (a.t === "guess") {
      if (S.phase !== "play") return fail("Gerade wird nicht geraten.");
      if (typeof a.text !== "string") return fail("Schreib einen Begriff.");
      const text = a.text.replace(/\s+/g, " ").trim().slice(0, 40);
      if (!text) return fail("Schreib einen Begriff.");
      const q = S.bots && S.bots[pi];
      if (P.bot && q && q.length) q.shift();
      const push = (f) => { S.feed.push(Object.assign({ n: S.fn++ }, f)); if (S.feed.length > MAX_FEED) S.feed.shift(); };
      if (pi === S.cur || S.solved[pi] != null) { // the one who draws and those who have it right talk among themselves
        if (match(S.word.alias, text) !== "no") return fail("Nicht verraten!");
        push({ pi, text, priv: true });
        events.push({ t: "chat", pi });
        return ok();
      }
      const res = match(S.word.alias, text);
      if (res !== "ok") {
        push({ pi, text, close: res === "close" });
        events.push({ t: "guess", pi, close: res === "close" });
        return ok();
      }
      const left = Math.max(0, S.until - Date.now()), done = Object.keys(S.solved).length;
      const pts = Math.max(40, Math.round(100 + 400 * (left / S.total)) - done * 25);
      S.solved[pi] = pts;
      S.sumPts += pts;
      P.score += pts;
      push({ pi, solved: true, pts });
      events.push({ t: "solve", pi, pts, first: done === 0 });
      if (guessers(S).every((i) => S.solved[i] != null)) endTurn(S, "all", events);
      return ok();
    }
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
    if (a.t === "pick") {
      if (S.phase !== "choose") return fail("Du hast schon gewählt.");
      if (!Number.isInteger(a.i) || a.i < 0 || a.i >= S.cands.length) return fail("Dieses Wort gibt es nicht.");
      chooseWord(S, a.i, events);
      return ok();
    }
    if (a.t === "giveup") {
      if (S.phase === "choose") { events.push({ t: "giveup", pi }); nextTurn(S, events); return ok(); }
      if (S.phase !== "play") return fail("Gerade läuft nichts.");
      events.push({ t: "giveup", pi });
      endTurn(S, "giveup", events);
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- drawing ----------
  // ops: ["b", colour, width, x, y] begins a stroke, ["m", x, y, x, y, ...] extends it, ["f", colour, x, y] fills an area,
  // ["u"] takes the last stroke or fill back, ["x"] clears the page. Strokes live in S.draw ({c,w,p} or {f:1,c,p:[x,y]}).
  // S.dn counts accepted batches so a viewer can tell it missed one.
  function draw(S, pi, ops) {
    const fail = (error) => ({ ok: false, error });
    if (S.phase !== "play" || pi !== S.cur) return fail("Gerade wird nicht gezeichnet.");
    if (!Array.isArray(ops) || !ops.length || ops.length > MAX_OPS) return fail("Ungültige Zeichnung.");
    const strokes = S.draw.slice(), clean = [];
    let nums = 0, points = strokes.reduce((n, s) => n + s.p.length / 2, 0);
    const coord = (v, max) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null);
    const colour = (c) => Number.isInteger(c) && c >= 0 && c < PALETTE.length;
    for (const op of ops) {
      if (!Array.isArray(op) || typeof op[0] !== "string") return fail("Ungültige Zeichnung.");
      nums += op.length;
      if (nums > MAX_NUMS) return fail("Ungültige Zeichnung.");
      if (op[0] === "b") {
        const c = op[1], w = op[2], x = coord(op[3], CANVAS_W), y = coord(op[4], CANVAS_H);
        if (op.length !== 5 || !colour(c) || !Number.isInteger(w) || w < 0 || w >= WIDTHS.length || x == null || y == null) return fail("Ungültige Zeichnung.");
        if (strokes.length >= MAX_STROKES || points + 1 > MAX_POINTS) return fail("Die Zeichenfläche ist voll. Lösche etwas.");
        strokes.push({ c, w, p: [x, y] }); points++;
        clean.push(["b", c, w, x, y]);
      } else if (op[0] === "f") {
        const c = op[1], x = coord(op[2], CANVAS_W), y = coord(op[3], CANVAS_H);
        if (op.length !== 4 || !colour(c) || x == null || y == null) return fail("Ungültige Zeichnung.");
        if (strokes.length >= MAX_STROKES || points + 1 > MAX_POINTS) return fail("Die Zeichenfläche ist voll. Lösche etwas.");
        strokes.push({ f: 1, c, w: 0, p: [x, y] }); points++;
        clean.push(["f", c, x, y]);
      } else if (op[0] === "m") {
        if (op.length < 3 || op.length % 2 === 0 || !strokes.length || strokes[strokes.length - 1].f) return fail("Ungültige Zeichnung.");
        const add = [];
        for (let i = 1; i < op.length; i += 2) {
          const x = coord(op[i], CANVAS_W), y = coord(op[i + 1], CANVAS_H);
          if (x == null || y == null) return fail("Ungültige Zeichnung.");
          add.push(x, y);
        }
        if (points + add.length / 2 > MAX_POINTS) return fail("Die Zeichenfläche ist voll. Lösche etwas.");
        const last = strokes[strokes.length - 1];
        strokes[strokes.length - 1] = { c: last.c, w: last.w, p: last.p.concat(add) };
        points += add.length / 2;
        clean.push(["m"].concat(add));
      } else if (op[0] === "u") { strokes.pop(); points = strokes.reduce((n, s) => n + s.p.length / 2, 0); clean.push(["u"]); }
      else if (op[0] === "x") { strokes.length = 0; points = 0; clean.push(["x"]); }
      else return fail("Ungültige Zeichnung.");
    }
    S.draw = strokes;
    S.dn++;
    return { ok: true, ops: clean, from: S.dn - 1, n: S.dn };
  }
  const drawFull = (S) => ({ n: S.dn || 0, strokes: S.draw || [] });

  // ---------- computer players ----------
  // The next computer guess: { pi, delay, key } or null. The server and the browser both ask this.
  function botPlan(S) {
    if (S.phase === "choose" || S.phase === "play") {
      if (S.players[S.cur] && S.players[S.cur].bot) return { pi: S.cur, delay: 1200, key: `skip:${S.round}:${S.turn}` };
    }
    if (S.phase !== "play") return null;
    let best = null;
    for (const [k, q] of Object.entries(S.bots || {})) {
      const pi = +k;
      if (!q.length || S.solved[pi] != null || !S.players[pi] || !S.players[pi].bot) continue;
      if (!best || q[0].at < best.at) best = { pi, at: q[0].at, n: q.length };
    }
    if (!best) return null;
    return { pi: best.pi, delay: Math.max(250, S.startedAt + best.at - Date.now()), key: `g:${S.round}:${S.turn}:${best.pi}:${best.n}` };
  }
  function botMove(S, pi) {
    if (S.phase !== "play" && S.phase !== "choose") return null;
    if (pi === S.cur) return S.players[pi].bot ? { t: "skip" } : null;
    const q = S.bots && S.bots[pi];
    if (S.phase !== "play" || !q || !q.length || S.solved[pi] != null) return null;
    return { t: "guess", text: q[0].text };
  }

  // ---------- what a player sees ----------
  // Only whoever draws sees the word before it is solved; pi only marks who "me" is.
  // Close guesses are only shown to who made them; talk of the drawer and the solvers only to them.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    const playing = S.phase === "choose" || S.phase === "play";
    const inCircle = me >= 0 && (me === S.cur || (S.solved && S.solved[me] != null));
    const showWord = S.phase === "play" && S.word && inCircle;
    const feed = playing || S.phase === "reveal" ? (S.feed || []).filter((f) => (f.priv ? inCircle || S.phase === "reveal" : f.close ? f.pi === me : true)): [];
    return {
      me, phase: S.phase, cur: S.cur, turn: S.turn, turns: S.turns, rid: S.uid, round: S.round,
      cycle: S.turns ? Math.min(S.rounds, Math.floor(Math.max(0, S.turn - 1) / S.perRound) + 1) : 1, rounds: S.rounds, time: S.time, words: S.words, hints: S.hintCount, level: S.level == null ? 2 : S.level,
      left: S.until && S.phase !== "roundEnd" ? Math.max(0, S.until - Date.now()) : 0, total: S.phase === "play" ? S.total : S.phase === "choose" ? PICK_MS : REVEAL_MS,
      cands: S.phase === "choose" && me === S.cur ? S.cands.map((w) => ({ text: w.text, d: w.d })) : null,
      word: showWord ? S.word.text : null,
      pattern: S.phase === "play" && S.word ? pattern(S) : null, count: S.phase === "play" && S.word ? letterCount(S.word.text) : 0, shown: S.hints || 0,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, score: p.score, solved: playing && S.solved[i] != null ? S.solved[i] : null })),
      feed, dn: S.dn || 0,
      log: S.hist.slice(-12).map((h) => `${S.players[h.pi].name}: ${h.word} (${h.solvers.length} von ${S.players.length - 1} erraten)`),
      lastTurn: S.phase === "reveal" ? S.lastTurn : null, hist: S.hist.slice(), last: S.last
    };
  }

  // what an event tells viewer pi: that a guess was close is only for the one who made it
  const redact = (e, pi) => (e.t === "guess" && e.pi !== pi ? { t: e.t, pi: e.pi } : e);

  return {
    MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, ROUNDS, TIMES, WORD_CHOICES, HINTS, WORDS, PALETTE, WIDTHS,
    CANVAS_W, CANVAS_H, normRounds, normTime, normWords, normHints, normLevel, norm, match, letterCount,
    newGame, resume, act, tick, nextDeadline, draw, drawFull, botPlan, botMove, view, redact
  };
});
