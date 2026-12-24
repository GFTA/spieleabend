// Imposter engine. Pure state + rules, shared by the browser (single player) and the Node server (online). No DOM, no I/O.
// Everybody gets the same secret word, only the imposters do not. In turn each one gives a short hint, then all talk and vote.
// Caught imposters may still save themselves by guessing the word. What is secret leaves the engine only through view().
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ImposterGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 10, MIN_PLAYERS = 3;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno", "Mega Mia", "Data Dirk"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = ""; // the robot (avatars.js BOT)
  const MODES = { 1: "Ahnungslos", 2: "Mit Thema", 3: "Undercover" }; // what the imposter gets: nothing, the topic, or a similar word without being told
  const ROUNDS = { 1: "1 Runde", 3: "3 Runden", 5: "5 Runden", 8: "8 Runden" };
  const LAPS = { 1: "1", 2: "2", 3: "3" }; // hints per person
  const IMPS = { 1: "1", 2: "2", 3: "3" };
  const TIMES = { 0: "Ohne", 30: "30 s", 60: "60 s", 90: "90 s" };
  // where the group sits. At the table everybody still has an own phone, but hints, talk and the last guess are spoken: nothing is typed
  // and only the talk has a clock, a longer one (the same setting, in seconds). A locked phone never costs anybody a turn.
  const PLACES = { 1: "Online", 2: "Am Tisch" }, TALKS = { 0: 0, 30: 120, 60: 180, 90: 300 };
  const REVEAL_MS = 5200, HINT_MAX = 24;

  // The secret words with what comes to mind: the hints the computers give and understand. One word per line, topics start with #.
  const WORDS = `
#Tiere
Pinguin: Eis,Frack,watscheln,Südpol,Fisch,Kälte,schwimmen,Kolonie
Eisbär: Eis,weiß,Nordpol,Kälte,Robbe,Pelz,Jäger,groß
Elefant: Rüssel,grau,groß,Afrika,Stoßzahn,Gedächtnis,Zoo,Herde
Giraffe: Hals,groß,Afrika,Flecken,Zoo,Savanne,Blätter
Löwe: Mähne,König,Afrika,Raubtier,Savanne,brüllen,Rudel,Zoo
Tiger: Streifen,Raubtier,Asien,Dschungel,brüllen,Zoo,Katze
Känguru: Beutel,Australien,springen,boxen,Schwanz
Hund: bellen,Leine,treu,Knochen,Haustier,Pfote,Gassi
Katze: Maus,schnurren,Kratzbaum,Haustier,Pfote,Milch,Schnurrhaare
Hai: Flosse,Zähne,Meer,Raubtier,Surfer,Film,gefährlich
Delfin: Meer,schlau,springen,Flosse,Show,Schnauze
Biene: Honig,Stachel,summen,Blüte,gelb,Königin,fleißig
Frosch: grün,quaken,Teich,springen,Zunge,König,Prinz
Eule: Nacht,Wald,weise,Federn,Augen,lautlos,Mäuse
Papagei: bunt,sprechen,Federn,Pirat,Käfig,Schnabel,Dschungel
Schildkröte: Panzer,langsam,alt,Meer,Eier,Salat
Krokodil: Zähne,Fluss,grün,Afrika,gefährlich,Leder,Raubtier
Igel: Stachel,Garten,Herbst,Laub,Winterschlaf,Nacht
#Essen
Pizza: Italien,Käse,Ofen,rund,Belag,Teig,Lieferdienst
Spaghetti: Italien,lang,Tomate,Gabel,Topf,wickeln,Käse
Schnitzel: Panade,Wien,Pfanne,Zitrone,Pommes,klopfen
Pommes: Salz,Ketchup,Fett,Kartoffel,Freibad,knusprig
Burger: Brötchen,Fleisch,Amerika,Käse,Pommes,Fastfood
Döner: Fladenbrot,Spieß,Zwiebel,Soße,Imbiss,scharf,Fleisch
Sushi: Japan,Reis,Fisch,roh,Stäbchen,Algen,Soja
Käse: Löcher,Milch,Schweiz,Maus,Brot,stinken
Brot: Bäcker,Kruste,Teig,Scheibe,Butter,Frühstück
Ei: Huhn,Schale,Frühstück,Pfanne,Ostern,kochen,rund
Suppe: Löffel,heiß,Topf,Teller,flüssig,Nudeln
Popcorn: Kino,Mais,Tüte,süß,knallen,Salz
Eis: kalt,Kugel,Sommer,Waffel,süß,schmelzen,Vanille
Schokolade: süß,Kakao,braun,Tafel,schmelzen,Schweiz,Nervennahrung
Torte: Geburtstag,Sahne,Kerzen,süß,Hochzeit,Stück,Konditor
Gulasch: Ungarn,Paprika,Topf,Fleisch,Knödel,schmoren
Apfelstrudel: Wien,Teig,Rosinen,Zimt,süß,Vanille,Ofen
Marmelade: süß,Glas,Brot,Frühstück,Erdbeere,kochen
#Orte
Strand: Sand,Meer,Handtuch,Sonne,Urlaub,Wellen,Muschel
Freibad: Sommer,Rutsche,schwimmen,Chlor,Pommes,Sprungturm,Handtuch
Schule: Lehrer,Pause,Tafel,Noten,Hausaufgaben,lernen,Klasse
Krankenhaus: Arzt,Bett,Operation,krank,Besuch,Spritze,weiß
Flughafen: Koffer,Reise,Pass,Gate,warten,Urlaub,Sicherheit
Bahnhof: Zug,Gleis,warten,Verspätung,Koffer,Reise,Durchsage
Supermarkt: Einkaufswagen,Kasse,Regal,Angebot,Schlange,Liste
Kino: Leinwand,Popcorn,dunkel,Film,Sitzplatz,Werbung,Karte
Friedhof: Grab,still,Blumen,Kreuz,Kerze,traurig
Gefängnis: Gitter,Zelle,Wärter,Strafe,Ausbruch,Hof
Zoo: Tiere,Gehege,Familie,Käfig,füttern,Ausflug
Museum: Kunst,alt,Führung,leise,Bilder,Ausstellung
Kirche: Glocke,Turm,Hochzeit,beten,Orgel,Sonntag,Kerze
Campingplatz: Zelt,Natur,Schlafsack,Urlaub,Grill,Mücken,Wohnwagen
Bauernhof: Kuh,Traktor,Stall,Milch,Feld,Hahn,Heu
Restaurant: Kellner,Speisekarte,Trinkgeld,Tisch,Essen,Koch,Rechnung
Achterbahn: schnell,Looping,Schreien,Kirmes,Schlange,Bauch,Bügel
Tankstelle: Benzin,Auto,Preis,Zapfsäule,Autobahn,Kaffee
#Berufe
Feuerwehrmann: Schlauch,Helm,rot,Leiter,Sirene,Mut,löschen
Polizist: Uniform,Sirene,Handschellen,Streife,Verbrecher,Auto
Arzt: Kittel,Spritze,Praxis,Rezept,Patient,weiß
Zahnarzt: Bohrer,Angst,Praxis,Stuhl,Schmerz,Mund
Koch: Mütze,Küche,Topf,Messer,Rezept,heiß
Bäcker: Mehl,früh,Ofen,Brötchen,Teig,Nacht
Friseur: Schere,Haare,Spiegel,Föhn,waschen,plaudern
Pilot: Uniform,Himmel,Cockpit,Mütze,Reise,Funk
Astronaut: Weltall,Helm,schweben,Rakete,Mond,Anzug
Clown: Nase,Zirkus,rot,lustig,Perücke,schminken,Angst
Zauberer: Hut,Hase,Trick,Karten,Stab,Show,Umhang
Detektiv: Lupe,Spur,Fall,Hut,Täter,heimlich
Gärtner: Schaufel,Erde,Blumen,gießen,Hecke,Handschuhe
Kellner: Tablett,Bestellung,Trinkgeld,Restaurant,Rechnung,laufen
Pirat: Schatz,Schiff,Säbel,Augenklappe,Papagei,Meer,Rum
Ritter: Burg,Rüstung,Schwert,Pferd,Mittelalter,Turnier
#Zu Hause
Kühlschrank: kalt,Küche,Milch,Licht,Magnet,brummen,offen
Waschmaschine: drehen,Trommel,Socken,Wasser,schleudern,laut,sauber
Staubsauger: laut,Teppich,Beutel,Kabel,sauber,Schlauch
Fernseher: Bildschirm,Sofa,Serie,Kabel,Abend,Werbung,umschalten
Sofa: weich,Kissen,Wohnzimmer,gemütlich,liegen,Serie
Bett: schlafen,Kissen,Decke,Matratze,Nacht,weich,Traum
Badewanne: Wasser,Schaum,Ente,heiß,entspannen,liegen
Dusche: Wasser,singen,nass,Shampoo,morgens,Vorhang
Toilette: Papier,Spülung,sitzen,Brille,besetzt,lesen
Spiegel: Glas,sehen,Bad,Gesicht,Unglück,Märchen
Lampe: Licht,hell,Birne,Schalter,Decke,Strom
Wecker: klingeln,morgens,Zeit,nervig,Nacht,früh
Toaster: Brot,heiß,Frühstück,springen,Krümel,Küche
Schere: schneiden,Papier,scharf,Basteln,Stein,Haare
Besen: kehren,Hexe,Stiel,sauber,Borsten,fliegen
Regenschirm: nass,Wetter,Wind,aufspannen,vergessen,Griff
Schlüssel: Schloss,Tür,verlieren,Bund,Auto,Metall
Teppich: Boden,weich,fliegen,Muster,Orient,Wohnzimmer
#Draußen
Fahrrad: Kette,Klingel,treten,Helm,Sattel,Schloss,Räder
Auto: Lenkrad,Räder,Straße,Benzin,Motor,hupen,Stau
Bus: Haltestelle,Fahrer,gelb,Fahrkarte,Schule,Räder
Flugzeug: Flügel,Himmel,Reise,Pilot,Wolken,Start,Urlaub
Hubschrauber: Rotor,Himmel,laut,Rettung,Pilot,schweben
Schiff: Meer,Kapitän,Anker,Hafen,Wellen,Reise
Rakete: Weltall,Start,Mond,schnell,Feuer,Countdown
Vulkan: Lava,heiß,Berg,Ausbruch,Asche,gefährlich
Regenbogen: bunt,Himmel,Sonne,Farben,Gold,nass
Schneemann: Karotte,Winter,kalt,weiß,schmelzen,Kinder,Hut
Lagerfeuer: Holz,heiß,Gitarre,Funken,Nacht,Marshmallow,Rauch
Zelt: Camping,Urlaub,Heringe,schlafen,Natur,Regen
Baum: Blätter,Wurzel,Holz,Wald,klettern,grün,Schatten
Kaktus: Stachel,Wüste,grün,trocken,Topf,Wasser
Pilz: Wald,giftig,Hut,Herbst,sammeln,Korb
Gewitter: Blitz,Donner,Regen,laut,Angst,Himmel,Wolken
Wüste: Sand,heiß,trocken,Kamel,Oase,Durst
Insel: Meer,Palme,einsam,Strand,Urlaub,Schatz
#Freizeit
Fußball: Tor,rund,Rasen,Elfmeter,Schiedsrichter,Stadion,Trikot
Tennis: Schläger,Netz,gelb,Aufschlag,Satz,Platz
Basketball: Korb,groß,werfen,dribbeln,Amerika,Halle
Skifahren: Schnee,Piste,Berg,Winter,Stöcke,Lift,Alpen
Schwimmen: Wasser,Becken,nass,Brille,tauchen,Bahn
Boxen: Handschuhe,Ring,schlagen,Runde,blau,Gong
Yoga: Matte,atmen,dehnen,ruhig,Lehrer,Baum
Schach: König,Brett,denken,schwarz,Bauer,Uhr,matt
Angeln: Fisch,Haken,warten,Wurm,See,ruhig,Rute
Bowling: Kugel,rollen,Kegel,Schuhe,Bahn,Abend
Karaoke: singen,Mikrofon,peinlich,Text,Bar,Party
Tanzen: Musik,Partner,Schritte,Party,Füße,Hochzeit
Wandern: Berg,Schuhe,Rucksack,Natur,Weg,Hütte,Blasen
Verstecken: Kinder,zählen,suchen,leise,Baum,Schrank
Grillen: Kohle,Wurst,Sommer,Garten,Feuer,Bier,Rauch
Poker: Karten,Chips,bluffen,Geld,Gesicht,Einsatz
#Dinge
Handy: Akku,klingeln,Bildschirm,Tasche,Nachricht,Ladekabel,süchtig
Laptop: Tastatur,Bildschirm,Arbeit,Akku,klappen,Maus
Kamera: Foto,Linse,Blitz,Urlaub,lächeln,Bilder
Gitarre: Saiten,Musik,Lagerfeuer,Holz,zupfen,Band
Klavier: Tasten,schwarz,Musik,Hocker,schwer,Konzert
Trommel: laut,Stöcke,Musik,Takt,Band,schlagen
Brille: sehen,Nase,Gläser,Optiker,lesen,putzen
Uhr: Zeit,Zeiger,ticken,Armband,Batterie,pünktlich
Koffer: Reise,packen,Rollen,schwer,Urlaub,Flughafen
Rucksack: tragen,Schule,wandern,Riemen,packen,Schultern
Geldbeutel: Karten,Tasche,Münzen,verlieren,Leder,leer
Zahnbürste: Mund,morgens,Bad,Borsten,Schaum,putzen
Luftballon: Party,platzen,bunt,aufblasen,schweben,Geburtstag
Kerze: Wachs,Licht,Docht,Geburtstag,romantisch,Feuer
Ring: Finger,Hochzeit,Gold,Schmuck,rund,Liebe
Krone: König,Gold,Kopf,Schmuck,schwer,Königin
Schatzkarte: Pirat,Kreuz,alt,suchen,Insel,Gold
Würfel: Augen,sechs,rollen,Glück,Spiel,Becher
#Feste und Fantasie
Weihnachten: Baum,Geschenke,Winter,Familie,Kerze,Kekse,Lieder
Ostern: Hase,Eier,suchen,Nest,Frühling,bunt
Halloween: Kürbis,Süßes,verkleiden,Oktober,gruselig,Hexe
Silvester: Feuerwerk,Mitternacht,Sekt,laut,Countdown,Vorsätze
Hochzeit: Ring,Kleid,weiß,Kirche,Torte,Liebe,tanzen
Geburtstag: Torte,Kerzen,Geschenke,Party,älter,Gäste
Weihnachtsmann: Bart,rot,Sack,Schlitten,Geschenke,Winter,Schornstein
Osterhase: Eier,Korb,hüpfen,Frühling,Ohren,verstecken
Vampir: Blut,Zähne,Nacht,Umhang,Knoblauch,Sarg,blass
Gespenst: weiß,Schloss,Nacht,spuken,Laken,gruselig
Hexe: Besen,Nase,Zauber,Katze,Kessel,Wald
Drache: Feuer,Flügel,Ritter,Schatz,Höhle,Schuppen
Einhorn: Horn,Pferd,weiß,Glitzer,Märchen,Regenbogen
Meerjungfrau: Flosse,Meer,Haare,Muschel,singen,Prinz
Zombie: Gehirn,langsam,tot,Film,gruselig,Biss
Roboter: Metall,Zukunft,Strom,piepen,Maschine,Arbeit
Prinzessin: Krone,Kleid,Schloss,Frosch,Märchen,rosa
Superheld: Umhang,fliegen,retten,stark,Maske,Film,Kräfte
`;
  // every way to write the same: lower case, no accents, no spaces
  const plain = (s) => String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[^a-z0-9]/g, "");
  const LIST = []; // { w: word, cat, hints: [...], keys: Set of plain hints }
  const BY_CAT = new Map();
  {
    let cat = "";
    for (const line of WORDS.trim().split("\n")) {
      if (line[0] === "#") { cat = line.slice(1); BY_CAT.set(cat, []); continue; }
      const at = line.indexOf(":"), hints = line.slice(at + 1).split(",").map((x) => x.trim());
      BY_CAT.get(cat).push(LIST.length);
      LIST.push({ w: line.slice(0, at), cat, hints, keys: new Set(hints.map(plain)) });
    }
  }
  const KNOWN = new Set(LIST.flatMap((x) => [...x.keys, plain(x.w)]));
  // the word an undercover imposter gets: from the same topic, with as much in common as possible (one of the three closest)
  function twin(wi) {
    const A = LIST[wi], near = BY_CAT.get(A.cat).filter((i) => i !== wi).map((i) => [[...LIST[i].keys].filter((k) => A.keys.has(k)).length + Math.random() * 0.5, i]).sort((a, b) => b[0] - a[0]);
    return near[rand(3)][1];
  }

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const normMode = (n) => (own(MODES, n) ? +n : 2);
  const normRounds = (n) => (own(ROUNDS, n) ? +n : 3);
  const normLaps = (n) => (own(LAPS, n) ? +n : 2);
  const normImps = (n) => (own(IMPS, n) ? +n : 1);
  const normTime = (n) => (own(TIMES, n) ? +n : 60);
  const normPlace = (n) => (own(PLACES, n) ? +n : 1);
  const impsFor = (n, want) => Math.min(want, n < 5 ? 1 : n < 8 ? 2 : 3); // the others always have to be clearly more
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (list) => list[rand(list.length)];

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // players: [{ name, bot, avatar }]; opts: { mode, rounds, laps, imps, time, place }
  function newGame(players, opts = {}) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      mode: normMode(opts.mode), rounds: normRounds(opts.rounds), laps: normLaps(opts.laps), imps: normImps(opts.imps), time: normTime(opts.time), place: normPlace(opts.place), used: []
    };
    startGame(S, []);
    return S;
  }
  function startGame(S, events) {
    S.round = 0; S.turn = 0; S.log = [];
    for (const p of S.players) p.score = 0;
    startRound(S, events);
  }

  function startRound(S, events) {
    const n = S.players.length;
    S.round++;
    if (S.used.length > LIST.length - 20) S.used = [];
    const free = LIST.map((_, i) => i).filter((i) => !S.used.includes(i));
    S.word = pick(free); S.used.push(S.word);
    S.decoy = S.mode === 3 ? twin(S.word) : -1;
    const seats = S.players.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [seats[i], seats[j]] = [seats[j], seats[i]]; }
    const imps = new Set(seats.slice(0, impsFor(n, S.imps)));
    S.players.forEach((p, i) => Object.assign(p, { imp: imps.has(i), ready: false, vote: null }));
    S.starter = rand(n); S.lap = 0; S.hints = []; S.tied = null; S.out = -1; S.votes = null; S.last = null;
    log(S, `Runde ${S.round}: ${S.players[S.starter].name} beginnt.`);
    events.push({ t: "round", round: S.round });
    phase(S, "word", S.time && !spoken(S) ? 30 : 0);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch. Drawn last, so a seeded tutorial plays the same game
  }

  // a new phase that lasts `secs` seconds (0: until everybody is through)
  function phase(S, name, secs, cur = -1) {
    S.phase = name; S.cur = cur; S.turn++;
    S.total = secs * 1000;
    S.until = secs ? Date.now() + secs * 1000 : 0;
  }
  const everybody = (S, on) => { for (const p of S.players) p.ready = !on; };
  const wordOf = (S, pi) => (S.players[pi].imp ? S.decoy : S.word); // -1: has none
  const knows = (S, pi) => S.mode !== 3; // does an imposter know that he is one?
  const spoken = (S) => S.place === 2;
  const time = (S, f = 1) => (spoken(S) ? 0 : S.time * f);

  function hintTurn(S, pi) { phase(S, "hint", time(S), pi); }
  function addHint(S, how, text, events) {
    const pi = S.cur;
    S.hints.push({ pi, lap: S.lap, how, text });
    log(S, how === "text" ? `${S.players[pi].name}: ${text}` : how === "said" ? `${S.players[pi].name} hat es laut gesagt.` : `${S.players[pi].name} sagt nichts.`);
    events.push({ t: "hint", pi, how, text });
    const next = (pi + 1) % S.players.length;
    if (next === S.starter) S.lap++;
    if (S.lap < S.laps) { hintTurn(S, next); return; }
    everybody(S, true);
    phase(S, "talk", spoken(S) ? TALKS[S.time] : time(S, 2));
    events.push({ t: "talk" });
  }
  function startVote(S, events) {
    everybody(S, true);
    for (const p of S.players) p.vote = null;
    phase(S, "vote", time(S));
    events.push({ t: "voting", again: !!S.tied });
  }
  function countVotes(S, events) {
    const n = S.players.map(() => 0);
    for (const p of S.players) if (p.vote >= 0 && p.vote != null) n[p.vote]++;
    const top = Math.max(...n), first = n.map((x, i) => i).filter((i) => n[i] === top && top > 0);
    S.votes = S.players.map((p) => (p.vote == null ? -1 : p.vote));
    if (first.length > 1 && !S.tied) { // a draw: one more vote between those
      S.tied = first;
      log(S, `Gleichstand: Stichwahl zwischen ${first.map((i) => S.players[i].name).join(" und ")}.`);
      startVote(S, events);
      return;
    }
    S.out = first.length === 1 ? first[0] : -1;
    log(S, S.out < 0 ? "Die Abstimmung ist unentschieden." : `${S.players[S.out].name} hat die meisten Stimmen.`);
    everybody(S, false);
    phase(S, "reveal", REVEAL_MS / 1000);
    events.push({ t: "reveal", pi: S.out, imp: S.out >= 0 && S.players[S.out].imp });
  }

  // at the table: the word is on every phone now, the others say whether that is what they heard. Ready: has nothing to decide
  function checkGuess(S, events) {
    S.players.forEach((p, i) => { p.ready = p.bot || i === S.out; });
    if (S.players.every((p) => p.ready)) S.players[S.out].ready = false; // only computers around: a matter of honour
    phase(S, "check", 0);
    events.push({ t: "check", pi: S.out });
  }

  // guess: what was typed, or null; heard: said aloud and judged by the others
  function finish(S, guess, events, heard = false) {
    const caught = S.out >= 0 && S.players[S.out].imp, right = caught && (heard || (guess != null && matches(guess, S.word))), side = caught && !right ? "crew" : "imp";
    const pts = S.players.map((p, i) => (p.imp ? (caught ? (right ? 2 : 0) : 3) : (caught && !right ? 2 : 0) + (S.votes[i] >= 0 && S.players[S.votes[i]].imp ? 1 : 0)));
    S.players.forEach((p, i) => { p.score += pts[i]; });
    const over = S.round >= S.rounds, top = Math.max(...S.players.map((p) => p.score));
    const winners = S.players.map((_, i) => i).filter((i) => (over ? S.players[i].score === top : S.players[i].imp === (side === "imp")));
    if (over) for (const i of winners) S.players[i].wins++;
    S.phase = "roundEnd"; S.cur = -1; S.until = 0; S.total = 0; S.turn++;
    S.last = { over, winners, side, out: S.out, caught, guess: guess || "", right, word: LIST[S.word].w, decoy: S.decoy >= 0 ? LIST[S.decoy].w : "", imps: S.players.map((_, i) => i).filter((i) => S.players[i].imp), votes: S.votes, pts };
    log(S, `Das Wort war „${S.last.word}“. ${side === "crew" ? "Der Imposter ist aufgeflogen." : right ? "Der Imposter hat das Wort erraten." : "Der Imposter kommt davon."}`);
    events.push({ t: "end", side });
  }

  // a guess counts with small typing mistakes
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  function matches(guess, wi) {
    const g = plain(guess), w = plain(LIST[wi].w);
    return !!g && (g === w || distance(g, w) <= (w.length >= 9 ? 2 : w.length >= 5 ? 1 : 0));
  }

  const nextDeadline = (S) => (S && S.until ? Math.max(0, S.until - Date.now()) : -1);
  // the clock: called by the server and by the browser in single player
  function tick(S) {
    const events = [];
    if (!S || !S.until || Date.now() < S.until) return events;
    if (S.phase === "word") hintTurn(S, S.starter), events.push({ t: "go" });
    else if (S.phase === "hint") { events.push({ t: "timeout", pi: S.cur }); addHint(S, "none", null, events); }
    else if (S.phase === "talk") startVote(S, events);
    else if (S.phase === "vote") countVotes(S, events);
    else if (S.phase === "reveal") { if (S.out >= 0 && S.players[S.out].imp) { phase(S, "guess", time(S), S.out); events.push({ t: "guess", pi: S.out }); } else finish(S, null, events); }
    else if (S.phase === "guess") finish(S, null, events);
    return events;
  }

  // control and invisible characters out (they would hide a word that is not allowed)
  const JUNK = new RegExp("[" + [[0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");
  const clean = (t) => t.replace(JUNK, " ").replace(/\s+/g, " ").trim();
  // what is wrong with a hint (null: fine). Only a player's own word is forbidden, anything else would tell an imposter something.
  function hintError(S, pi, text) {
    const k = plain(text), wi = wordOf(S, pi);
    if (k.length < 2) return "Schreib ein Wort als Hinweis.";
    if (text.length > HINT_MAX) return `Höchstens ${HINT_MAX} Zeichen.`;
    if (wi >= 0 && (k.includes(plain(LIST[wi].w)) || (k.length > 3 && plain(LIST[wi].w).includes(k)))) return "Das verrät das geheime Wort.";
    if (S.hints.some((h) => h.how === "text" && plain(h.text) === k)) return "Diesen Hinweis gab es schon.";
    return null;
  }

  // Actions: {t:"ready"} {t:"hint",text} {t:"said"} {t:"vote",i} {t:"guess",text} {t:"skip",pi} {t:"next"}
  // at the table also {t:"said"} for the last guess, {t:"judge",ok} by the others and {t:"skip"} without a player: on without all who are missing
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = Number.isInteger(pi) ? S.players[pi] : null;
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    const goOn = () => {
      if (!S.players.every((p) => p.ready)) return;
      if (S.phase === "word") { hintTurn(S, S.starter); events.push({ t: "go" }); }
      else if (S.phase === "talk") startVote(S, events);
      else if (S.phase === "vote") countVotes(S, events);
      else if (S.phase === "check") finish(S, null, events);
    };

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      if (S.last.over) startGame(S, events); else startRound(S, events);
      return ok();
    }
    if (S.phase === "roundEnd") return fail("Die Runde ist vorbei.");
    if (a.t === "ready") {
      if (S.phase !== "word" && S.phase !== "talk") return fail("Gerade nicht.");
      if (P.ready) return fail("Du bist schon bereit.");
      P.ready = true;
      events.push({ t: "ready", pi });
      goOn();
      return ok();
    }
    if (spoken(S) && !P.bot && (a.t === "hint" || a.t === "guess")) return fail("Ihr sitzt am Tisch: Sag es laut.");
    if (spoken(S) && a.t === "said" && S.phase === "guess") {
      if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
      checkGuess(S, events);
      return ok();
    }
    if (a.t === "judge") {
      if (S.phase !== "check") return fail("Gerade gibt es nichts zu entscheiden.");
      if (P.ready) return fail("Das entscheiden die anderen.");
      if (typeof a.ok !== "boolean") return fail("Ja oder Nein?");
      finish(S, null, events, a.ok);
      return ok();
    }
    if (a.t === "hint" || a.t === "said") {
      if (S.phase !== "hint") return fail("Gerade gibt niemand Hinweise.");
      if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);
      if (a.t === "said") { addHint(S, "said", null, events); return ok(); }
      if (typeof a.text !== "string") return fail("Schreib ein Wort als Hinweis.");
      const text = clean(a.text.slice(0, 200)), bad = hintError(S, pi, text);
      if (bad) return fail(bad);
      addHint(S, "text", text, events);
      return ok();
    }
    if (a.t === "vote") {
      if (S.phase !== "vote") return fail("Gerade wird nicht abgestimmt.");
      if (!Number.isInteger(a.i) || !S.players[a.i]) return fail("Diesen Spieler gibt es nicht.");
      if (a.i === pi) return fail("Dich selbst kannst du nicht wählen.");
      if (S.tied && !S.tied.includes(a.i)) return fail("In der Stichwahl geht es nur um die mit den meisten Stimmen.");
      P.vote = a.i; P.ready = true;
      events.push({ t: "vote", pi });
      goOn();
      return ok();
    }
    if (a.t === "guess") {
      if (S.phase !== "guess" || S.cur !== pi) return fail("Du kannst gerade nicht raten.");
      if (typeof a.text !== "string") return fail("Schreib das Wort auf.");
      const text = clean(a.text.slice(0, 200)).slice(0, 40);
      if (!plain(text)) return fail("Schreib das Wort auf.");
      finish(S, text, events);
      return ok();
    }
    if (a.t === "skip") { // the host (or the admin) moves on without somebody who is away
      if (spoken(S) && a.pi === undefined && (S.phase === "word" || S.phase === "talk" || S.phase === "vote")) {
        events.push({ t: "skip", pi: -1 });
        everybody(S, false);
        goOn();
        return ok();
      }
      const ti = a.pi === undefined ? S.cur : a.pi, T = Number.isInteger(ti) ? S.players[ti] : null;
      if (S.cur >= 0 ? ti !== S.cur : !T || T.ready || S.phase === "reveal") return fail("Auf den Spieler wartet niemand.");
      events.push({ t: "skip", pi: ti });
      if (S.phase === "hint") addHint(S, spoken(S) ? "said" : "none", null, events); // at the table the phone was away, not the voice
      else if (S.phase === "guess" && spoken(S) && !T.bot) checkGuess(S, events);
      else if (S.phase === "guess") finish(S, null, events);
      else { T.ready = true; goOn(); }
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- computer players: they only use what their seat knows (own word, topic, the hints so far) ----------
  const taken = (S) => new Set(S.hints.filter((h) => h.how === "text").map((h) => plain(h.text)));
  const VAGUE = ["bekannt", "praktisch", "beliebt", "Alltag", "Kindheit", "Gefühl", "Farbe", "teuer", "Familie", "Freude", "früher", "Größe", "Bild", "typisch", "wichtig", "Foto", "Wochenende", "anfassen", "Geräusch", "Material", "Geschichte", "selten"];
  // words that fit the hints given so far, best first: what an imposter without a word can work out
  function candidates(S) {
    const said = [...taken(S)], pool = S.mode >= 2 ? BY_CAT.get(LIST[S.word].cat) : LIST.map((_, i) => i);
    const rated = pool.map((i) => [said.filter((k) => LIST[i].keys.has(k)).length - (said.includes(plain(LIST[i].w)) ? 5 : 0) + Math.random() * 0.4, i]);
    return rated.sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, i]) => i);
  }
  function botHint(S, pi) {
    const wi = wordOf(S, pi), used = taken(S), fits = (t) => !hintError(S, pi, t) && !used.has(plain(t));
    if (wi >= 0) {
      const mine = LIST[wi].hints.filter(fits);
      if (mine.length) return pick(mine);
      // everything obvious was said: something very similar from the same topic, or something vague
      const near = BY_CAT.get(LIST[wi].cat).filter((i) => i !== wi && [...LIST[i].keys].filter((k) => LIST[wi].keys.has(k)).length > 1).map((i) => LIST[i].w).concat(VAGUE).filter(fits);
      return near.length ? pick(near) : null;
    }
    if (S.mode === 1 && !used.size) return pick(VAGUE);
    for (const i of candidates(S)) { const l = LIST[i].hints.filter(fits); if (l.length) return pick(l); }
    return pick(VAGUE.filter(fits)) || null;
  }
  function botVote(S, pi) {
    const wi = wordOf(S, pi), me = S.players[pi], imp = me.imp && knows(S, pi);
    let best = -1, top = -1e9;
    S.players.forEach((p, i) => {
      if (i === pi || (S.tied && !S.tied.includes(i))) return;
      let x = Math.random() * (S.mode === 3 ? 6 : 1.6); // undercover the strange hint is not so clear: a wider guess
      if (imp) x -= p.imp ? 50 : 0; // imposters who know each other do not give each other away
      for (const h of S.hints) {
        if (h.pi !== i || h.how !== "text") continue;
        const k = plain(h.text);
        if (wi >= 0) x += LIST[wi].keys.has(k) ? -1.5 : KNOWN.has(k) ? 1.6 : 0.6;
      }
      if (x > top) { top = x; best = i; }
    });
    return best >= 0 ? best : (pi + 1) % S.players.length;
  }
  function botMove(S, pi) {
    const p = S.players[pi];
    if (!p || !p.bot) return null;
    if ((S.phase === "word" || S.phase === "talk") && !p.ready) return { t: "ready" };
    if (S.phase === "vote" && !p.ready) return { t: "vote", i: botVote(S, pi) };
    if (S.cur !== pi) return null;
    if (S.phase === "hint") { const text = botHint(S, pi); return text ? { t: "hint", text } : { t: "said" }; }
    if (S.phase === "guess") {
      const list = candidates(S).filter((i) => i !== S.decoy), x = rand(10); // a hunch, not a calculation: the best fit is not always the first idea
      return { t: "guess", text: LIST[list[Math.min(list.length - 1, x < 4 ? 0 : x < 7 ? 1 : x < 9 ? 2 : 3)]].w };
    }
    return null;
  }
  const PACE = { word: [900, 900], hint: [2600, 2400], talk: [2500, 2500], vote: [1800, 2200], guess: [3500, 2000] };
  function botPlan(S) {
    if (!S || !own(PACE, S.phase)) return null;
    const pi = S.cur >= 0 ? (S.players[S.cur].bot ? S.cur : -1) : S.players.findIndex((p) => p.bot && !p.ready);
    if (pi < 0) return null;
    const [base, more] = PACE[S.phase], open = S.cur >= 0 ? 1 : S.players.filter((p) => p.bot && !p.ready).length;
    return { pi, delay: Math.round((base + rand(more)) / Math.max(1, open)), key: `${S.uid}:${S.turn}:${pi}` };
  }

  // Who has which word and role leaves the engine here and nowhere else: my own card, the one who was voted out, everything after the round.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1, P = me >= 0 ? S.players[me] : null, over = S.phase === "roundEnd", shown = S.phase === "reveal" || S.phase === "guess" || S.phase === "check";
    const aware = !!P && P.imp && (knows(S, me) || (shown && S.out === me)), wi = me >= 0 ? wordOf(S, me) : -1;
    return {
      me, phase: S.phase, cur: S.cur, turn: S.turn, rid: S.uid, round: S.round, rounds: S.rounds, laps: S.laps, lap: S.lap, mode: S.mode, time: S.time, nImps: impsFor(S.players.length, S.imps), starter: S.starter, place: S.place || 1,
      left: S.until ? Math.max(0, S.until - Date.now()) : 0, total: S.phase === "reveal" ? 0 : S.total,
      card: P ? { word: wi >= 0 ? LIST[wi].w : "", imp: aware, topic: S.mode === 1 && P.imp ? "" : LIST[S.word].cat, mates: aware && S.mode !== 3 ? S.players.map((_, i) => i).filter((i) => i !== me && S.players[i].imp) : [] } : null,
      hints: S.hints.map((h) => ({ pi: h.pi, lap: h.lap, how: h.how, text: h.text })),
      myVote: P && P.vote != null ? P.vote : -1, tied: S.tied, out: shown || over ? S.out : -1, caught: (shown || over) && S.out >= 0 && S.players[S.out].imp, votes: shown || over ? S.votes : null,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, score: p.score, ready: p.ready })),
      ...(S.phase === "check" ? { answer: LIST[S.word].w } : {}),
      log: S.log.slice(), last: S.last
    };
  }

  return { MAX_PLAYERS, MIN_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, MODES, ROUNDS, LAPS, IMPS, TIMES, PLACES, TALKS, HINT_MAX, REVEAL_MS, LIST, BY_CAT,
    normMode, normRounds, normLaps, normImps, normTime, normPlace, impsFor, plain, matches, hintError, newGame, nextDeadline, tick, act, botMove, botPlan, view };
});
