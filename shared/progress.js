// Levels, XP, CoolCoinz, unlocks and the catalogue of cosmetic items. Pure functions only: no DOM, no storage.
// The browser keeps the state in the cookie "sa_look" (see profile.js); the servers use the same file to check what
// a player may wear (Phase 5). Every balance number is in CONFIG, so the game can be tuned in one place.
//
// What comes from where:
//   level      -> a chest (openBox: a random colour plus coins or something from the shop, up to mythic), textures (random at 5, 15 ... / free choice at 10, 20 ...), plates, fonts, tables
//   coins      -> shop: hats and frames (never unlocked by level) and every texture the levels did not give
// A texture that is owned counts for dice and for cards.
// Everything that follows from the level is derived (not stored), so a reset of the statistics cannot take it away.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./avatars.js"));
  else root.SAProgress = factory(root.SAAvatars);
})(typeof self !== "undefined" ? self : this, function (AV) {
  "use strict";
  const AVS = (AV && AV.LIST) || [];

  const CONFIG = {
    xpPerLevel: 350, // a flat curve: every level costs the same
    rewardLevels: 60, // the schedule of rewards below runs to this level; later levels still count and still give coins
    xp: {
      onlineGame: 30, onlineWin: 25, onlineDraw: 10, // a game with other people: 30 for playing, +25 for the win
      botGame: 10, botWin: 8, botDraw: 3, // against the computer: less, and capped per day
      botDayCap: 150,
      place2: 12, place3: 6, // only for games that report a place (result(..., { place }))
      firstOfDay: 30, streakPerDay: 5, streakMaxDays: 7
    },
    coins: { perLevel: 150, everyTenth: 500, duplicateTexture: 150 },
    weights: { c: 40, r: 28, e: 18, l: 10, m: 4 }, // chance of a rarity in a random texture draw and in a chest
    box: { item: 40, coins: [[50, 60, "c"], [100, 30, "r"], [250, 10, "e"]] }, // a chest: percent for a shop item, otherwise coins [amount, weight, rarity]
    prices: { c: 100, r: 250, e: 500, l: 1000, m: 2000 },
    shapePrice: 250 // the outline of the avatar has no rarity: one price, and no chest holds one
  };

  const RARITY = { c: "Gewöhnlich", r: "Selten", e: "Episch", l: "Legendär", m: "Mythisch" };
  const int = (x) => Math.max(0, Math.floor(+x) || 0);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // 60 named colours: a new player starts with the first two, every chest brings a random one. Usable for dice, cards, names.
  const COLORS = [["Elfenbein", "#f3ecd9"], ["Tiefschwarz", "#14141a"], ["Feuerrot", "#e0393e"], ["Schneeweiß", "#fafafa"], ["Königsblau", "#2d6fd6"], ["Sonnengelb", "#f2c230"], ["Waldgrün", "#2fa35b"], ["Orange", "#f28a30"], ["Violett", "#7b5bd6"], ["Türkis", "#1fb5a8"], ["Pink", "#e05a9c"], ["Silber", "#b8bfcc"], ["Bordeaux", "#7a1f35"], ["Limette", "#a6e22e"], ["Marine", "#14305e"], ["Koralle", "#ff7f6e"], ["Mint", "#7fe0c0"], ["Gold", "#d4a017"], ["Lavendel", "#b9a6f0"], ["Petrol", "#0f6670"], ["Pfirsich", "#ffc4a0"], ["Anthrazit", "#3a3d48"], ["Magenta", "#c2189a"], ["Himmel", "#6ec1f2"], ["Oliv", "#7a8a2a"], ["Rosé", "#f4b6c8"], ["Indigo", "#3b2f94"], ["Senf", "#d9a520"], ["Smaragd", "#0f9d6b"], ["Rost", "#b3541e"], ["Eisblau", "#bfe9ff"], ["Beere", "#8e2a6b"], ["Neongrün", "#39ff88"], ["Kupfer", "#b87333"], ["Nachtblau", "#0b1b3f"], ["Zitrone", "#fff176"], ["Purpur", "#5e2a8c"], ["Lachs", "#fa8072"], ["Jade", "#2aa876"], ["Graphit", "#23252c"], ["Kirsche", "#b0122e"], ["Himbeere", "#d8336f"], ["Aqua", "#3de0e0"], ["Karamell", "#c68642"], ["Flieder", "#cdb4ff"], ["Tannengrün", "#14532d"], ["Sand", "#e6d3a3"], ["Neonpink", "#ff2fa0"], ["Stahl", "#5d7388"], ["Mandarine", "#ff9a1f"], ["Ozean", "#0a6ebd"], ["Pistazie", "#b7d98b"], ["Weinrot", "#5b0f1f"], ["Perlmutt", "#f1e9f5"], ["Blutorange", "#f2542d"], ["Tinte", "#1d1b4d"], ["Gletscher", "#8fd3e8"], ["Honig", "#f0b429"], ["Obsidian", "#0d0d12"], ["Prisma", "#ff5fa2"]].map(([n, h]) => ({ n, h }));

  // Textures for dice and cards (the pictures themselves come with skins.css in Phase 3). The mythic ones only drop at random.
  // x: only from the shop and the chests, never a level's random drop (the drops follow from the seed and must not move when textures are added)
  // dr: the rarity a level's random drop still counts with (it must stay as it was, for the same reason); m: the picture moves on dice (--tx-<id>-s is the still one)
  // c: one material, r: a simple pattern, e: a structure, l: rich, m: moves
  const TEXTURES = [
    { id: "kintsugi", n: "Kintsugi", r: "l", b: "#1a2338", g: "#ffd45f", x: 1 }, { id: "koi", n: "Koi-Teich", r: "l", b: "#1c7f94", x: 1 }, { id: "starry", n: "Sternennacht", r: "l", b: "#17408a", g: "#ffe58a", x: 1 }, { id: "jewels", n: "Kronjuwelen", r: "l", b: "#7a2a44", g: "#ffcf4a", x: 1 },
    { id: "borealis", n: "Nordlicht", r: "m", b: "#12505a", g: "#4dffb8", x: 1, m: 1 }, { id: "lavalamp", n: "Lavalampe", r: "m", b: "#c2407a", g: "#ff8a5f", x: 1, m: 1 }, { id: "storm", n: "Gewitter", r: "m", b: "#26345a", g: "#fff36b", x: 1, m: 1 }, { id: "tide", n: "Brandung", r: "m", b: "#2a86ae", g: "#8fe9ff", x: 1, m: 1 },
    { id: "paper", n: "Papier", r: "c", b: "#f6f0e2", x: 1 }, { id: "leather", n: "Leder", r: "c", b: "#8a5230", x: 1 }, { id: "chess", n: "Schachbrett", r: "r", b: "#dfc7a8", x: 1 }, { id: "stripes", n: "Streifen", r: "r", b: "#3f94dc", x: 1 },
    { id: "scales", n: "Schuppen", r: "e", b: "#1f9a6a", g: "#5fe0b0", x: 1 }, { id: "stained", n: "Buntglas", r: "l", b: "#7a5a9a", g: "#ffcf4a", x: 1 }, { id: "treasure", n: "Schatz", r: "l", b: "#e0a52e", g: "#ffe48a", x: 1 },
    { id: "nova", n: "Nova", r: "m", b: "#3a1c8a", g: "#b98aff", x: 1, m: 1 }, { id: "ember", n: "Glut", r: "m", b: "#7a1a0f", g: "#ff8a2a", x: 1, m: 1 }, { id: "opal", n: "Opal", r: "m", b: "#d9e6f2", g: "#ffc4f0", x: 1, m: 1 },
    { id: "hearts", n: "Herzchen", r: "r", dr: "c", b: "#ff9fc6", x: 1 }, { id: "glitter", n: "Glitzer", r: "r", b: "#e0479a", g: "#ff8fd0", x: 1 }, { id: "unicorn", n: "Einhorn", r: "e", b: "#d6c8f2", g: "#ffb3e6", x: 1 },
    { id: "wood", n: "Holz", r: "c", b: "#8b5a2b" }, { id: "grass", n: "Gras", r: "c", b: "#3fa34d" }, { id: "water", n: "Wasser", r: "c", b: "#2a9be0", g: "#4cc5ff" }, { id: "candy", n: "Zuckerstange", r: "r", dr: "c", b: "#ff7fa3", g: "#ff6fa3" },
    { id: "marble", n: "Marmor", r: "r", b: "#e5e6ec" }, { id: "carbon", n: "Carbon", r: "r", b: "#222222" }, { id: "ice", n: "Eis", r: "r", b: "#b7e3f5", g: "#7fdcff" }, { id: "sakura", n: "Sakura", r: "r", b: "#ffa8c9", g: "#ff9cc4" },
    { id: "galaxy", n: "Galaxis", r: "e", b: "#2a1259", g: "#a35bff" }, { id: "neon", n: "Neon", r: "e", b: "#0a0620", g: "#ff2fc8" }, { id: "crystal", n: "Kristall", r: "e", b: "#8a6bff", g: "#b79bff" }, { id: "lightning", n: "Blitz", r: "e", b: "#16318a", g: "#66ccff" },
    { id: "lava", n: "Lava", r: "l", b: "#3a0d05", g: "#ff6a00" }, { id: "inferno", n: "Inferno", r: "l", b: "#7a1a0a", g: "#ff7a1c" }, { id: "gold", n: "Gold", r: "e", dr: "l", b: "#c9961f", g: "#ffd84d" },
    { id: "void", n: "Leere", r: "m", b: "#12041f", g: "#9a4dff", m: 1 }, { id: "cloud", n: "Wolken", r: "c", b: "#7cc4f5" }, { id: "camo", n: "Tarnmuster", r: "r", dr: "c", b: "#5b6b2e" }, { id: "tiger", n: "Tiger", r: "r", b: "#e8821e", g: "#ffa64d" }, { id: "toxic", n: "Gift", r: "r", b: "#2a7a12", g: "#9dff3a" }, { id: "aurora", n: "Polarlicht", r: "e", b: "#0a2a3a", g: "#4dffb8" }, { id: "circuit", n: "Platine", r: "e", b: "#06352c", g: "#18f0b0" }, { id: "steampunk", n: "Zahnrad", r: "e", b: "#a8742a", g: "#ffc15a" }, { id: "diamond", n: "Diamant", r: "l", b: "#a8dcff", g: "#bfeaff" }, { id: "disco", n: "Disco", r: "l", b: "#b8bcc8", g: "#ff7ad9" }, { id: "rainbow", n: "Regenbogen", r: "l", dr: "m", b: "#a47bff", g: "#ff8ad8" }
  ];
  // textures a chosen colour shines over (materials and patterns); the others are pictures with colours of their own
  const TINTS = ["paper", "leather", "chess", "stripes", "scales", "hearts", "glitter", "wood", "grass", "water", "candy", "marble", "carbon", "ice", "sakura", "crystal", "gold", "cloud", "camo", "tiger", "toxic", "circuit", "steampunk", "diamond", "disco"];
  const PLATES = [ // name plates behind the player name; lv = level that unlocks it, r = from the shop and the chests
    { id: "plain", n: "Schlicht", lv: 1 }, { id: "velvet", n: "Samt", lv: 3 }, { id: "wood", n: "Holz", lv: 9 }, { id: "ice", n: "Eis", lv: 15 }, { id: "marble", n: "Marmor", lv: 21 },
    { id: "carbon", n: "Carbon", lv: 27 }, { id: "lava", n: "Lava", lv: 33 }, { id: "galaxy", n: "Galaxis", lv: 39 }, { id: "neon", n: "Neon", lv: 45 }, { id: "gold", n: "Gold", lv: 51 }, { id: "prism", n: "Prisma", lv: 57 },
    { id: "slate", n: "Schiefer", r: "c" }, { id: "denim", n: "Jeans", r: "c" }, { id: "pine", n: "Tannengrün", r: "c" }, { id: "berry", n: "Beere", r: "c" },
    { id: "argyle", n: "Rauten", r: "r" }, { id: "seigaiha", n: "Wellen", r: "r" }, { id: "honeycomb", n: "Honigwabe", r: "r" }, { id: "lovely", n: "Herzen", r: "r" }, { id: "paws", n: "Pfoten", r: "r" }, { id: "suits", n: "Kartenspiel", r: "r" },
    { id: "mountains", n: "Bergnacht", r: "e" }, { id: "skyline", n: "Skyline", r: "e" }, { id: "jungle", n: "Dschungel", r: "e" }, { id: "coral", n: "Korallenriff", r: "e" }, { id: "meadow", n: "Blumenwiese", r: "e" }, { id: "castle", n: "Burg", r: "e" },
    { id: "dragonscale", n: "Drachenauge", r: "l" }, { id: "royal", n: "Königlich", r: "l" }, { id: "greatwave", n: "Große Welle", r: "l" }, { id: "zodiac", n: "Sternbilder", r: "l" }, { id: "rosevine", n: "Rosenranke", r: "l" }, { id: "hoard", n: "Schatzkammer", r: "l" },
    { id: "northsky", n: "Polarlicht", r: "m" }, { id: "fireflies", n: "Glühwürmchen", r: "m" }, { id: "thunder", n: "Gewitter", r: "m" }, { id: "petalrain", n: "Blütenregen", r: "m" }, { id: "warp", n: "Lichtgeschwindigkeit", r: "m" }, { id: "lavaflow", n: "Lavastrom", r: "m" }
  ];
  const FONTS = [ // name fonts; "bowlby" is the standard
    { id: "bowlby", n: "Bowlby One", lv: 1 }, { id: "fredoka", n: "Fredoka", lv: 2 }, { id: "righteous", n: "Righteous", lv: 8 }, { id: "caveat", n: "Caveat", lv: 14 }, { id: "bungee", n: "Bungee", lv: 20 },
    { id: "orbitron", n: "Orbitron", lv: 26 }, { id: "cinzel", n: "Cinzel", lv: 32 }, { id: "pacifico", n: "Pacifico", lv: 38 }, { id: "elite", n: "Special Elite", lv: 44 }, { id: "pixel", n: "Press Start 2P", lv: 50 }, { id: "marker", n: "Permanent Marker", lv: 56 }
  ];
  const TABLES = [ // new table designs on top of the eight that everybody has
    { id: "sunset", n: "Sonnenuntergang", lv: 7 }, { id: "aurora", n: "Nordlicht", lv: 17 }, { id: "desert", n: "Wüste", lv: 27 }, { id: "space", n: "Weltraum", lv: 37 }, { id: "arcade", n: "Arcade", lv: 47 }, { id: "cherry", n: "Kirschnacht", lv: 57 }
  ];
  const NAME_EFFECTS = ["", "glow", "grad", "outline"];
  // shop items: only these cost coins. e = the emoji that sits on the avatar.
  const SHOP = {
    // c: plain, r: one idea, e: worked out, l: precious, m: precious and it moves (the same scale for frames)
    hat: [
      { id: "samurai", e: "⚔️", n: "Samuraihelm", r: "l" }, { id: "winged", e: "🪽", n: "Flügelhelm", r: "l" }, { id: "starhat", e: "🌙", n: "Sternenhut", r: "l" }, { id: "goldlaurel", e: "🏛️", n: "Goldlorbeer", r: "l" }, { id: "rosecrown", e: "🌹", n: "Rosenkrone", r: "l" },
      { id: "spiritcrown", e: "💙", n: "Geisterfeuer", r: "m" }, { id: "stormcrown", e: "⚡", n: "Blitzkrone", r: "m" }, { id: "butterflycrown", e: "🦋", n: "Schmetterlingskrone", r: "m" }, { id: "orbit", e: "🪐", n: "Planetenhut", r: "m" }, { id: "auroracrown", e: "🌌", n: "Nordlichtkrone", r: "m" },
      { id: "beret", e: "🎨", n: "Baskenmütze", r: "c" }, { id: "headband", e: "🎽", n: "Stirnband", r: "c" }, { id: "frog", e: "🐸", n: "Froschmütze", r: "r" }, { id: "papercrown", e: "👑", n: "Papierkrone", r: "r" }, { id: "jester", e: "🃏", n: "Narrenkappe", r: "e" },
      { id: "pharaoh", e: "🏺", n: "Pharaonenkrone", r: "l" }, { id: "dragonhelm", e: "🐲", n: "Drachenhelm", r: "l" }, { id: "icecrown", e: "❄️", n: "Eiskrone", r: "l" }, { id: "flamecrown", e: "🔥", n: "Flammenkrone", r: "m" }, { id: "starcrown", e: "🌟", n: "Sternenkrone", r: "m" },
      { id: "hearts", e: "💕", n: "Herzchen-Reif", r: "r" }, { id: "bunny", e: "🐰", n: "Hasenohren", r: "r" }, { id: "roses", e: "🌹", n: "Rosenkranz", r: "e" }, { id: "butterfly", e: "🦋", n: "Schmetterling", r: "e" }, { id: "unicorn", e: "🦄", n: "Einhorn-Reif", r: "e" },
      { id: "cap", e: "🧢", n: "Baseballkappe", r: "c" }, { id: "sunhat", e: "👒", n: "Sonnenhut", r: "c" }, { id: "grad", e: "🎓", n: "Doktorhut", r: "c" },
      { id: "top", e: "🎩", n: "Zylinder", r: "r" }, { id: "cowboy", e: "🤠", n: "Cowboyhut", r: "r" }, { id: "santa", e: "🎅", n: "Weihnachtsmütze", r: "r" },
      { id: "helmet", e: "🪖", n: "Ritterhelm", r: "e" }, { id: "horns", e: "😈", n: "Teufelshörner", r: "r" }, { id: "halo", e: "😇", n: "Heiligenschein", r: "r" }, { id: "wizard", e: "🧙", n: "Zaubererhut", r: "e" },
      { id: "crown", e: "👑", n: "Königskrone", r: "l" },
      { id: "beanie", e: "🧶", n: "Bommelmütze", r: "c" }, { id: "party", e: "🥳", n: "Partyhut", r: "c" }, { id: "bow", e: "🎀", n: "Schleife", r: "c" }, { id: "chef", e: "👨‍🍳", n: "Kochmütze", r: "c" },
      { id: "catears", e: "🐱", n: "Katzenohren", r: "r" }, { id: "headset", e: "🎧", n: "Kopfhörer", r: "r" }, { id: "flowers", e: "🌸", n: "Blumenkranz", r: "e" }, { id: "propeller", e: "🚁", n: "Propellerkappe", r: "r" }, { id: "mushroom", e: "🍄", n: "Pilzhut", r: "r" },
      { id: "pirate", e: "🏴‍☠️", n: "Piratenhut", r: "e" }, { id: "viking", e: "🛡️", n: "Wikingerhelm", r: "e" }, { id: "sombrero", e: "🌵", n: "Sombrero", r: "e" },
      { id: "tiara", e: "💎", n: "Diadem", r: "l" }, { id: "antlers", e: "🦌", n: "Kristallgeweih", r: "m" }
    ],
    frame: [
      { id: "rosegarden", n: "Rosengarten", r: "l" }, { id: "stainedglass", n: "Buntglas", r: "l" }, { id: "ocean", n: "Ozean", r: "l" }, { id: "sunburst", n: "Sonnenkranz", r: "l" }, { id: "moonphases", n: "Mondphasen", r: "l" },
      { id: "aurora", n: "Nordlicht", r: "m", anim: 1 }, { id: "spiritfire", n: "Geisterfeuer", r: "m", anim: 1 }, { id: "fairydust", n: "Feenstaub", r: "m", anim: 1 }, { id: "tempest", n: "Sturm", r: "m", anim: 1 },
      { id: "onyx", n: "Onyx", r: "c" }, { id: "rosegold", n: "Roségold", r: "c" }, { id: "chess", n: "Schachbrett", r: "r" }, { id: "notes", n: "Noten", r: "r" }, { id: "honey", n: "Honigwabe", r: "e" }, { id: "pirate", n: "Piratenschatz", r: "l" },
      { id: "phoenix", n: "Phönix", r: "m", anim: 1 }, { id: "cosmos", n: "Kosmos", r: "m", anim: 1 }, { id: "leviathan", n: "Leviathan", r: "m", anim: 1 },
      { id: "pearls", n: "Perlen", r: "r" }, { id: "ribbon", n: "Schleife", r: "e" }, { id: "butterflies", n: "Schmetterlinge", r: "e", anim: 1 }, { id: "unicorn", n: "Einhorn", r: "l", anim: 1 },
      { id: "silver", n: "Silber", r: "c" }, { id: "gold", n: "Gold", r: "c" }, { id: "flower", n: "Blumen", r: "e" },
      { id: "neon", n: "Neon", r: "r", anim: 1 }, { id: "fire", n: "Feuer", r: "e", anim: 1 }, { id: "ice", n: "Eis", r: "e" },
      { id: "galaxy", n: "Galaxis", r: "l", anim: 1 }, { id: "crystal", n: "Kristall", r: "l" }, { id: "royal", n: "Königlich", r: "l" },
      { id: "rainbow", n: "Regenbogen", r: "l", anim: 1 },
      { id: "wood", n: "Holz", r: "c" }, { id: "bronze", n: "Bronze", r: "c" }, { id: "rope", n: "Seil", r: "c" }, { id: "candy", n: "Zuckerstange", r: "r" }, { id: "pixel", n: "Pixel", r: "r" },
      { id: "vine", n: "Ranke", r: "e" }, { id: "bubbles", n: "Seifenblasen", r: "r" }, { id: "hearts", n: "Herzen", r: "r" }, { id: "sakura", n: "Kirschblüten", r: "e" },
      { id: "stars", n: "Sterne", r: "r" }, { id: "thorns", n: "Dornen", r: "e" }, { id: "toxic", n: "Giftschleim", r: "e", anim: 1 }, { id: "gears", n: "Zahnräder", r: "e" },
      { id: "lightning", n: "Gewitter", r: "l", anim: 1 }, { id: "laurel", n: "Lorbeer", r: "e" }, { id: "wings", n: "Schwingen", r: "l" }, { id: "dragon", n: "Drachenwächter", r: "m", anim: 1 }
    ],
    shape: [ // the outline of the avatar; round (the standard) and "square" belong to everybody (FREE_SHAPES)
      { id: "octagon", n: "Achteck" }, { id: "pentagon", n: "Fünfeck" }, { id: "hexagon", n: "Sechseck" }, { id: "diamond", n: "Raute" }, { id: "triangle", n: "Dreieck" },
      { id: "shield", n: "Schild" }, { id: "heart", n: "Herz" }, { id: "flower", n: "Blüte" }, { id: "star", n: "Stern" }
    ],
    // table designs that only the shop has; c = the colour of the swatch, the look is in skins.css. c: one calm colour, r: a simple pattern,
    // e: a scene, l: a rich scene, m: a rich scene that moves a little
    table: [
      { id: "lavender", n: "Lavendel", r: "c", c: "#4a3f78" }, { id: "peach", n: "Pfirsich", r: "c", c: "#ffd9c4" }, { id: "sky", n: "Himmelblau", r: "c", c: "#cfe6fb" }, { id: "coffee", n: "Kaffee", r: "c", c: "#4a3428" },
      { id: "jeans", n: "Jeans", r: "r", c: "#314a77" }, { id: "autumn", n: "Herbstlaub", r: "r", c: "#a8521f" }, { id: "board", n: "Brettspiel", r: "r", c: "#c99b5f" }, { id: "clean", n: "Clean Cards", r: "r", c: "#5865f2" },
      { id: "neongrid", n: "Arcade-Neon", r: "r", c: "#1c1250" }, { id: "casino", n: "Casino-Gold", r: "r", c: "#146043" }, { id: "picnic", n: "Picknick", r: "r", c: "#e88a8a" }, { id: "dots", n: "Konfetti", r: "r", c: "#2b586f" }, { id: "notebook", n: "Notizblock", r: "r", c: "#dfe9f7" },
      { id: "reef", n: "Korallenriff", r: "e", c: "#0f5270" }, { id: "candy", n: "Zuckerland", r: "e", c: "#ffa9c8" }, { id: "sakura", n: "Sakura", r: "e", c: "#ffc4da" }, { id: "forest", n: "Zauberwald", r: "e", c: "#1f5a4c" },
      { id: "ice", n: "Eispalast", r: "e", c: "#a9d4ee" }, { id: "lagoon", n: "Perlenlagune", r: "e", c: "#5a4fb8" }, { id: "oasis", n: "Wüstenoase", r: "e", c: "#f0bf74" }, { id: "village", n: "Winterdorf", r: "e", c: "#294179" },
      { id: "royal", n: "Königssaal", r: "l", c: "#8d1730" }, { id: "dragon", n: "Drachenhort", r: "l", c: "#c4461c" }, { id: "fairy", n: "Feengarten", r: "l", c: "#3b2678" }, { id: "unicorn", n: "Einhorntraum", r: "l", c: "#dcc8ff" }, { id: "pirate", n: "Piratenbucht", r: "l", c: "#1f4263" },
      { id: "crystal", n: "Kristallschloss", r: "l", c: "#c3d8f2" }, { id: "atlantis", n: "Atlantis", r: "l", c: "#1f8f9a" }, { id: "clockwork", n: "Uhrwerkstadt", r: "l", c: "#7a4a1f" }, { id: "pharaoh", n: "Pharaonengrab", r: "l", c: "#a8742c" },
      { id: "northern", n: "Polarlicht", r: "m", c: "#1c6a78" }, { id: "petalnight", n: "Blütenzauber", r: "m", c: "#8a3f86" }, { id: "deepsea", n: "Tiefseeleuchten", r: "m", c: "#0f4a86" }, { id: "wizard", n: "Zauberturm", r: "m", c: "#3f2a68" },
      { id: "cosmos", n: "Sternenmeer", r: "m", c: "#36206f" }, { id: "phoenix", n: "Phönixfeuer", r: "m", c: "#c4461c" }, { id: "lantern", n: "Laternenfest", r: "m", c: "#6b3a78" }
    ],
    avatar: AVS.filter((a) => a.r).map((a) => ({ id: a.id, n: a.n, r: a.r, c: a.c })),
    tex: TEXTURES.map((t) => ({ id: t.id, n: t.n, r: t.r }))
  };
  SHOP.plate = PLATES.filter((x) => x.r);
  for (const k of Object.keys(SHOP)) for (const it of SHOP[k]) it.price = it.r ? CONFIG.prices[it.r] : CONFIG.shapePrice;
  const SLOTS = Object.keys(SHOP);
  const FREE_SHAPES = [{ id: "square", n: "Eckig" }];

  const copy = (st) => JSON.parse(JSON.stringify(st));
  const find = (list, id) => list.find((x) => x.id === id) || null;

  // ---- level ----
  function levelOf(xp) {
    xp = int(xp);
    const per = CONFIG.xpPerLevel, level = Math.floor(xp / per) + 1, into = xp - (level - 1) * per;
    return { level, into, need: per, toNext: per - into, pct: Math.round(into / per * 100) };
  }
  const xpFor = (level) => (Math.max(1, int(level)) - 1) * CONFIG.xpPerLevel;
  const randomLevels = () => { const o = []; for (let l = 5; l <= CONFIG.rewardLevels; l += 10) o.push(l); return o; }; // 5, 15, 25 ...
  const pickLevels = () => { const o = []; for (let l = 10; l <= CONFIG.rewardLevels; l += 10) o.push(l); return o; }; // 10, 20, 30 ...
  const coinsAt = (level) => CONFIG.coins.perLevel + (level % 10 === 0 ? CONFIG.coins.everyTenth : 0);

  // ---- seeded random: the same seed always gives the same draws, so reloading or restoring a backup never rerolls ----
  function hashSeed(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; }; }
  function rng(seed) { let a = hashSeed(String(seed))(); return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const newSeed = (r = Math.random) => Array.from({ length: 8 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");

  // The random texture drops of a player up to a level: [{ level, id }]. A draw never repeats a texture; rarer ones are
  // less likely (CONFIG.weights).
  function draws(seed, level) {
    const r = rng("draw:" + seed), out = [], taken = new Set();
    for (const l of randomLevels()) {
      r(); // once chose dice or cards; still consumed so existing players keep their drops
      const pool = TEXTURES.filter((t) => !t.x && !taken.has(t.id));
      const total = pool.reduce((n, t) => n + CONFIG.weights[t.dr || t.r], 0);
      let x = r() * total, pick = pool[pool.length - 1];
      for (const t of pool) { x -= CONFIG.weights[t.dr || t.r]; if (x < 0) { pick = t; break; } }
      taken.add(pick.id);
      if (l <= level) out.push({ level: l, id: pick.id });
    }
    return out;
  }

  // ---- state ----
  // { v, u, seed, xp, coins, rl (rewards were paid up to this level), sl (level the player has been shown up to), day, botDay, botXp,
  //   cx (chests opened up to this level), cn (random colours drawn from chests), fl (colours 0..fl are owned from before the chests),
  //   vis (what others may see: a = everything, s = skins and level, h = nothing), ds (display text of the shown title and medals), mig (1 = XP was worked out from old statistics once), claimed (achievements already paid), picks: ["die:ice"], bought: ["hat:crown"], eq: {...} }
  const EQ0 = { title: "", medals: [], dieBody: -1, diePip: -1, dieTex: "", cardBack: -1, cardMark: -1, cardTex: "", plate: "plain", font: "bowlby", nameColor: -1, nameFx: "", hat: "", frame: "", shape: "" };
  function blank(seed) { return { v: 1, cr: 2, u: 0, seed: seed || newSeed(), xp: 0, coins: 0, rl: 1, sl: 1, cx: 1, cn: 0, fl: 1, day: 0, botDay: 0, botXp: 0, mig: 0, vis: "a", ds: { ti: "", md: [] }, picks: [], bought: [], claimed: [], eq: Object.assign({}, EQ0) }; }

  // the colours somebody owns, as indices: the fixed ones, then the ones from the chests. Their order follows from the seed, so only their number is stored.
  function colorOrder(st) {
    const rest = []; for (let i = st.fl + 1; i < COLORS.length; i++) rest.push(i);
    const rnd = rng("col:" + st.seed);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return rest;
  }
  const ownedColors = (st) => Array.from({ length: Math.min(COLORS.length, st.fl + 1) }, (_, i) => i).concat(colorOrder(st).slice(0, st.cn));
  // ---- chests: one per level, opened by hand, in order ----
  const boxes = (st) => Math.max(0, levelOf(st.xp).level - st.cx);
  // Opens the next one. What is inside follows from seed, level and what the player owns, so a reload does not reroll; nothing comes twice.
  // Returns { ok, st, level, color (or null), prize: { slot: "coins", n, r } | { slot, id, n (name), r, c (avatar) } }
  function openBox(st0) {
    if (boxes(st0) < 1) return { ok: false, st: st0, error: "none" };
    const st = copy(st0), level = st.cx + 1, rnd = rng(`box:${st.seed}:${level}`), B = CONFIG.box;
    const draw = (list, w) => { let x = rnd() * list.reduce((n, e) => n + w(e), 0); for (const e of list) { x -= w(e); if (x < 0) return e; } return list[list.length - 1]; };
    const ci = colorOrder(st)[st.cn];
    st.cx = level; if (ci !== undefined) st.cn++;
    const out = { ok: true, st, level, color: ci === undefined ? null : Object.assign({ i: ci }, COLORS[ci]) };
    if (rnd() * 100 < B.item) {
      const own = owned(st), coming = new Set(draws(st.seed, CONFIG.rewardLevels).map((d) => d.id)); // a texture that a level will give anyway is no prize
      const pool = [];
      for (const slot of SLOTS) for (const it of SHOP[slot]) if (!st.bought.includes(slot + ":" + it.id) && !(slot === "tex" && (own.textures.die[it.id] || coming.has(it.id)))) pool.push([slot, it]);
      const rar = Object.keys(CONFIG.weights).filter((k) => pool.some(([, it]) => it.r === k));
      if (rar.length) {
        const k = draw(rar, (x) => CONFIG.weights[x]), [slot, it] = draw(pool.filter(([, x]) => x.r === k), () => 1);
        st.bought.push(slot + ":" + it.id);
        out.prize = { slot, id: it.id, n: it.n, r: it.r, c: it.c };
        return out;
      }
    }
    const c = draw(B.coins, (x) => x[1]);
    st.coins += c[0]; out.prize = { slot: "coins", n: c[0], r: c[2] };
    return out;
  }

  function owned(st) {
    const level = levelOf(st.xp).level, tex = {};
    for (const d of draws(st.seed, level)) tex[d.id] = "drop";
    for (const p of st.picks) { const id = p.split(":")[1]; if (!tex[id]) tex[id] = "pick"; }
    const byLevel = (list) => list.filter((x) => x.lv <= level).map((x) => x.id);
    const boughtOf = (slot) => st.bought.filter((b) => b.startsWith(slot + ":")).map((b) => b.slice(slot.length + 1));
    for (const id of boughtOf("tex")) if (!tex[id]) tex[id] = "buy";
    return {
      level, colors: ownedColors(st), textures: { die: tex, card: tex }, plates: byLevel(PLATES).concat(boughtOf("plate")), fonts: byLevel(FONTS), tables: byLevel(TABLES).concat(boughtOf("table")),
      hats: boughtOf("hat"), frames: boughtOf("frame"), shapes: FREE_SHAPES.map((x) => x.id).concat(boughtOf("shape")),
      avatars: AVS.filter((a) => (a.r ? st.bought.includes("avatar:" + a.id) : !a.lv || a.lv <= level)).map((a) => a.c),
      picksLeft: Math.max(0, pickLevels().filter((l) => l <= level).length - st.picks.length)
    };
  }

  // What a title and the shown medals look like to others: plain text, so a game page needs no list of achievements. { ti, md: [{ i (icon), n (name), t (tier b/s/g/p) }] }
  const text = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, "").trim().slice(0, n) : "");
  function cleanDisplay(d) {
    d = d && typeof d === "object" && !Array.isArray(d) ? d : {};
    const md = (Array.isArray(d.md) ? d.md : []).map((m) => (m && typeof m === "object" ? { i: text(m.i, 8), n: text(m.n, 24), t: "bsgp".includes(m.t) && m.t ? m.t : "b" } : null)).filter((m) => m && m.i && m.n).slice(0, 3);
    return { ti: text(d.ti, 24), md };
  }
  // the numbers on the card: games and wins, and the three most played games [[id, games, wins]]
  function cleanStats(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    const t = (Array.isArray(s.t) ? s.t : []).map((r) => (Array.isArray(r) && typeof r[0] === "string" && /^[a-z0-9]{2,20}$/.test(r[0]) ? [r[0], Math.min(int(r[1]), 99999), Math.min(int(r[2]), 99999)] : null)).filter(Boolean).slice(0, 3);
    return { g: Math.min(int(s.g), 999999), w: Math.min(int(s.w), 999999), t };
  }

  // the bought things as one short string, by slot: "hat.crown.top~tex.ice" (also reads the older "hat.crown~hat.top")
  function packBought(list) {
    const by = {};
    for (const b of list) { const [slot, id] = b.split(":"); (by[slot] = by[slot] || []).push(id); }
    return Object.keys(by).map((s) => s + "." + by[s].join(".")).join("~");
  }
  const unpackBought = (str) => str.split("~").flatMap((part) => { const [slot, ...ids] = part.split("."); return ids.map((id) => slot + ":" + id); });

  // Validation of anything that came from a cookie, a backup code or a message. Equipped things the player does not own fall back to the default.
  function clean(x) {
    const st = blank(typeof (x && x.seed) === "string" && /^[0-9a-f]{8}$/.test(x.seed) ? x.seed : newSeed());
    if (!x || typeof x !== "object") return st;
    st.u = +x.u || 0; st.xp = int(x.xp); st.coins = int(x.coins); st.day = int(x.day); st.botDay = int(x.botDay); st.botXp = Math.min(int(x.botXp), CONFIG.xp.botDayCap); st.mig = x.mig ? 1 : 0;
    const lv = levelOf(st.xp).level;
    st.rl = Math.min(lv, Math.max(1, int(x.rl) || 1)); st.sl = Math.min(lv, Math.max(1, int(x.sl) || 1));
    // levels paid at the old coin rate (50, tenth 250) get the difference once
    if (x.cr !== 2) st.coins += (st.rl - 1) * 100 + Math.floor(st.rl / 10) * 250;
    // players from before the chests keep the colours of their levels and get one chest to start with
    if (x.cx === undefined || x.fl === undefined) { st.fl = Math.min(COLORS.length - 1, lv); st.cx = Math.max(1, lv - 1); }
    else { st.fl = Math.min(COLORS.length - 1, Math.max(1, int(x.fl))); st.cx = Math.min(lv, Math.max(1, int(x.cx))); st.cn = Math.min(int(x.cn), COLORS.length - 1 - st.fl); }
    const slots = pickLevels().filter((l) => l <= lv).length;
    const seen = new Set();
    for (const p of Array.isArray(x.picks) ? x.picks : []) {
      const [t, id] = String(p).split(":"), tx = find(TEXTURES, id);
      if ((t === "die" || t === "card") && tx && (tx.dr || tx.r) !== "m" && !seen.has(id) && st.picks.length < slots) { seen.add(id); st.picks.push(t + ":" + id); }
    }
    // in a full cookie the list is one short string (see profile.js saveLook)
    for (const b of Array.isArray(x.bought) ? x.bought : typeof x.bought === "string" ? unpackBought(x.bought) : []) {
      const [slot, id] = String(b).split(":");
      if (has(SHOP, slot) && find(SHOP[slot], id) && !st.bought.includes(b)) st.bought.push(b);
    }
    st.vis = x.vis === "s" || x.vis === "h" ? x.vis : "a";
    st.ds = cleanDisplay(x.ds);
    for (const c of Array.isArray(x.claimed) ? x.claimed : []) if (typeof c === "string" && /^[a-z0-9]{2,24}$/.test(c) && !st.claimed.includes(c) && st.claimed.length < 120) st.claimed.push(c);
    const own = owned(st), e = x.eq && typeof x.eq === "object" ? x.eq : {};
    const col = (v) => (own.colors.includes(v) ? v : -1);
    const tex = (v, type) => (typeof v === "string" && has(own.textures[type], v) ? v : "");
    Object.assign(st.eq, {
      title: typeof e.title === "string" && st.claimed.includes(e.title) ? e.title : "",
      medals: (Array.isArray(e.medals) ? e.medals : []).filter((m, i, a) => typeof m === "string" && st.claimed.includes(m) && a.indexOf(m) === i).slice(0, 3),
      dieBody: col(e.dieBody), diePip: col(e.diePip), dieTex: tex(e.dieTex, "die"), cardBack: col(e.cardBack), cardMark: col(e.cardMark), cardTex: tex(e.cardTex, "card"),
      plate: own.plates.includes(e.plate) ? e.plate : "plain", font: own.fonts.includes(e.font) ? e.font : "bowlby", nameColor: col(e.nameColor),
      nameFx: NAME_EFFECTS.includes(e.nameFx) ? e.nameFx : "", hat: own.hats.includes(e.hat) ? e.hat : "", frame: own.frames.includes(e.frame) ? e.frame : "", shape: own.shapes.includes(e.shape) ? e.shape : ""
    });
    return st;
  }

  // What a level gives (for the reward overview and the level-up window).
  function rewardsAt(level) {
    const r = { level, coins: coinsAt(level), box: level > 1, randomTexture: randomLevels().includes(level), pick: pickLevels().includes(level) };
    r.plate = PLATES.find((p) => p.lv === level) || null; r.font = FONTS.find((f) => f.lv === level) || null; r.table = TABLES.find((t) => t.lv === level) || null;
    r.avatar = AVS.find((a) => a.lv === level) || null;
    return r;
  }
  // The next level that gives a texture (random or free choice), from a level on.
  function nextTexture(level) { const all = randomLevels().concat(pickLevels()).sort((a, b) => a - b); const n = all.find((l) => l > level); return n ? { level: n, pick: pickLevels().includes(n) } : null; }

  // What one level gives this player, drops included (a drop that repeats a picked texture pays coins instead).
  function rewardsFor(st, l, dr) {
    const rw = rewardsAt(l);
    let coins = rw.coins;
    const drop = (dr || draws(st.seed, l)).find((d) => d.level === l);
    if (drop) { // already picked: compensation; already bought: the price comes back
      rw.drop = { id: drop.id };
      const bought = st.bought.includes("tex:" + drop.id);
      if (bought || st.picks.some((p) => p.split(":")[1] === drop.id)) { rw.duplicate = true; coins += bought ? find(SHOP.tex, drop.id).price : CONFIG.coins.duplicateTexture; }
    }
    rw.coinsTotal = coins;
    return rw;
  }
  // Pay out everything up to the level the XP says. Safe to call any number of times: rl remembers what was paid.
  function grant(st) {
    const lv = levelOf(st.xp).level, ups = [], dr = draws(st.seed, lv);
    for (let l = st.rl + 1; l <= lv; l++) { const rw = rewardsFor(st, l, dr); st.coins += rw.coinsTotal; ups.push(rw); }
    if (lv > st.rl) st.rl = lv;
    return ups;
  }
  // What the player has not been shown yet (levels sl+1 .. level), summed up for the level-up window.
  function pending(st) {
    const lv = levelOf(st.xp).level, out = { from: st.sl, to: lv, levels: [], coins: 0, drops: [], plates: [], fonts: [], tables: [], avatars: [], picks: 0 };
    if (lv <= st.sl) return out;
    const dr = draws(st.seed, lv);
    for (let l = st.sl + 1; l <= lv; l++) {
      const rw = rewardsFor(st, l, dr); out.levels.push(rw); out.coins += rw.coinsTotal;
      if (rw.drop) out.drops.push(rw.drop); if (rw.plate) out.plates.push(rw.plate);
      if (rw.font) out.fonts.push(rw.font); if (rw.table) out.tables.push(rw.table); if (rw.pick) out.picks++; if (rw.avatar) out.avatars.push(rw.avatar);
    }
    return out;
  }
  // Achievements that were reached and not paid yet: items = [{ id, xp }]. Each one is paid once.
  function claim(st0, items) {
    const st = copy(st0), got = [];
    for (const it of Array.isArray(items) ? items : []) {
      if (!it || typeof it.id !== "string" || !/^[a-z0-9]{2,24}$/.test(it.id) || st.claimed.includes(it.id) || st.claimed.length >= 120) continue;
      st.claimed.push(it.id); st.xp += Math.min(2000, int(it.xp)); got.push(it);
    }
    return { st, got, xp: got.reduce((n, g) => n + Math.min(2000, int(g.xp)), 0), levelUps: grant(st) };
  }

  // XP for one finished game. ev: { online, won, draw, place, players }, ctx: { day (days since 1970), streak (days in a row) }.
  // Returns { st, xp, parts: [{ why, xp }], levelUps } and does not change the state it was given.
  // ev.part (0..1): the game was ended early ("Beenden und werten"): that share of the XP. The bonus of the day needs a quarter of a game.
  function award(st0, ev, ctx) {
    const st = JSON.parse(JSON.stringify(st0)), X = CONFIG.xp, parts = [];
    ev = ev || {}; ctx = ctx || {};
    const online = !!ev.online, won = !!ev.won || ev.place === 1, draw = !!ev.draw && !won;
    let base = online ? X.onlineGame : X.botGame, extra = 0, extraWhy = "Sieg";
    if (won) extra = online ? X.onlineWin : X.botWin;
    else if (draw) { extra = online ? X.onlineDraw : X.botDraw; extraWhy = "Unentschieden"; }
    else if (online && ev.players >= 3 && ev.place === 2) { extra = X.place2; extraWhy = "Platz 2"; }
    else if (online && ev.players >= 4 && ev.place === 3) { extra = X.place3; extraWhy = "Platz 3"; }
    const cut = ev.part == null ? 1 : Math.min(1, Math.max(0, +ev.part || 0));
    base = Math.round(base * cut); extra = Math.round(extra * cut);
    if (cut < 1 && extraWhy === "Sieg") extraWhy = "Vorne";
    if (!online) { // against the computer: a daily cap, so grinding bots does not level you up
      if (st.botDay !== ctx.day) { st.botDay = int(ctx.day); st.botXp = 0; }
      const room = Math.max(0, X.botDayCap - st.botXp), got = Math.min(room, base + extra);
      base = Math.min(base, got); extra = got - base; st.botXp += got;
    }
    parts.push({ why: (online ? "Online-Partie" : "Gegen den Computer") + (cut < 1 ? ` (${Math.round(cut * 100)} %)` : ""), xp: base });
    if (extra) parts.push({ why: extraWhy, xp: extra });
    if (ctx.day && st.day !== ctx.day && cut >= 0.25) {
      st.day = int(ctx.day);
      const s = Math.min(Math.max(0, int(ctx.streak)), X.streakMaxDays);
      parts.push({ why: "Erste Partie des Tages", xp: X.firstOfDay });
      if (s > 1) parts.push({ why: s + " Tage in Folge", xp: X.streakPerDay * (s - 1) });
    }
    const xp = parts.reduce((n, p) => n + p.xp, 0);
    st.xp += xp;
    return { st, xp, parts, levelUps: grant(st) };
  }

  // XP for what was played before levels existed: worked out once from the old statistics. stats: { game: { g, w, d, og, ow } }
  function fromStats(stats) {
    const X = CONFIG.xp; let xp = 0;
    for (const s of Object.values(stats || {})) {
      const g = int(s.g), w = int(s.w), og = Math.min(g, int(s.og)), ow = Math.min(w, int(s.ow));
      xp += og * X.onlineGame + ow * X.onlineWin + (g - og) * X.botGame + (w - ow) * X.botWin + int(s.d) * X.botDraw;
    }
    return xp;
  }
  function migrate(stats, seed) {
    const st = blank(seed); st.xp = fromStats(stats); st.mig = 1;
    const lv = levelOf(st.xp).level; st.fl = Math.min(COLORS.length - 1, lv); st.cx = Math.max(1, lv - 1); // one chest, not one per old level
    grant(st); // a veteran gets the coins of the levels already reached; sl stays 1, so the level-up window shows everything once, summed up
    return st;
  }

  // Two devices went on from the same state (base) and are put together: l = this device, r = the other one's newest. Whatever was gained is
  // added up, lists are joined, a choice (what is worn) goes to whoever changed it, to the newer one when both did.
  // Levels and achievements that both reached on their own are only paid once. achXp(id) = the XP of an achievement.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const choose = (b, l, r, newer) => (same(l, b) ? r : same(r, b) ? l : newer ? l : r);
  function mergeLook(base, l, r, achXp) {
    const bare = (x) => Object.assign({}, x, { u: 0 });
    if (!base || same(bare(l), bare(base))) return copy(r);
    if (same(bare(r), bare(base))) return copy(l);
    if (l.seed !== base.seed || r.seed !== base.seed) return copy(l.xp > r.xp ? l : r); // one was replaced by a backup: nothing to add up
    const o = copy(r), newer = l.u > r.u, join = (k) => r[k].concat(l[k].filter((x) => !r[k].includes(x)));
    const twice = l.claimed.filter((c) => r.claimed.includes(c) && !base.claimed.includes(c)).reduce((n, c) => n + ((achXp && achXp(c)) || 0), 0);
    let paid = 0; for (let i = base.rl + 1; i <= Math.min(l.rl, r.rl); i++) paid += coinsAt(i);
    o.xp = Math.max(l.xp, r.xp, l.xp + r.xp - base.xp - twice);
    o.coins = Math.max(0, l.coins + r.coins - base.coins - paid);
    for (const k of ["rl", "sl", "cx", "cn", "day", "mig"]) o[k] = Math.max(l[k], r[k]);
    if (l.botDay === r.botDay) o.botXp = Math.max(l.botXp, r.botXp); else if (l.botDay > r.botDay) { o.botDay = l.botDay; o.botXp = l.botXp; }
    for (const k of ["claimed", "picks", "bought"]) o[k] = join(k);
    for (const k of Object.keys(EQ0)) o.eq[k] = choose(base.eq[k], l.eq[k], r.eq[k], newer);
    for (const k of ["vis", "ds"]) o[k] = choose(base[k], l[k], r[k], newer);
    grant(o); // together they may have reached another level
    return clean(o);
  }

  // ---- actions (each returns { ok, st, error? }; the state is copied) ----
  function pick(st0, type, id) {
    const st = copy(st0), own = owned(st0);
    if (type !== "die" && type !== "card") return { ok: false, st: st0, error: "type" };
    const tx = find(TEXTURES, id);
    if (!tx || tx.r === "m") return { ok: false, st: st0, error: "texture" };
    if (own.picksLeft < 1) return { ok: false, st: st0, error: "no pick" };
    if (own.textures[type][id]) return { ok: false, st: st0, error: "owned" };
    st.picks.push(type + ":" + id);
    return { ok: true, st };
  }
  // buy("hat:crown")
  function buy(st0, key) {
    const [slot, id] = String(key).split(":");
    if (!has(SHOP, slot)) return { ok: false, st: st0, error: "item" };
    const it = find(SHOP[slot], id);
    if (!it) return { ok: false, st: st0, error: "item" };
    if (st0.bought.includes(slot + ":" + id)) return { ok: false, st: st0, error: "owned" };
    if (st0.coins < it.price) return { ok: false, st: st0, error: "coins" };
    const st = copy(st0); st.coins -= it.price; st.bought.push(slot + ":" + id);
    return { ok: true, st, item: it };
  }
  // equip({ hat: "crown", plate: "ice" }): only what the player owns is taken, the rest is ignored
  function equip(st0, patch) {
    const st = copy(st0); Object.assign(st.eq, patch && typeof patch === "object" ? patch : {});
    const c = clean(st); c.u = st.u;
    return { ok: true, st: c };
  }

  // ---- the visiting card: what other players see of someone (level and equipment). A server cannot know what a player owns, so the card is
  // only checked for form: every id has to exist, numbers are clamped. Defaults are left out, which keeps it short (about 100 to 300 bytes).
  const COL = (v) => Number.isInteger(v) && v >= 0 && v < COLORS.length;
  const AID = (v) => typeof v === "string" && /^[a-z0-9]{2,24}$/.test(v);
  // dice and card parts of the designs won with a feat: they belong to their owner like any other skin (the table part is in skins.css).
  // eq.won = ["game:design", ...]: what somebody wears in which game
  const WON = {
    kniffel: { games: ["kniffel"], css: "--die-bg:#f6d866;--die-pip:#3a2600;--die-one:#8d1730;" },
    k300: { games: ["kniffel"], css: "--die-bg:#d8f1ff;--die-pip:#0d2a4a;--die-one:#2f6fdd;" },
    fuenfling: { games: ["wuerfelpoker"], css: "--die-bg:#17151c;--die-pip:#f6d866;--die-one:#f6d866;--die-ring:#c9961f;" },
    skyjo0: { games: ["skyjo"], css: "--back-bg:#1f7a99;--back-mark:#e8fbff;--face-frame:#9fdcf0;" },
    volltisch: { games: ["uno", "poker", "maedn"], css: "--back-bg:#4a0f1c;--back-mark:#f6d866;--face-frame:#c9961f;" }
  };
  const cleanWon = (l) => (Array.isArray(l) ? l : []).filter((x, i, a) => { const [g, w, more] = String(x).split(":"); return typeof x === "string" && more === undefined && has(WON, w) && WON[w].games.includes(g) && a.indexOf(x) === i; }).slice(0, 8);
  function cleanEq(e) {
    const o = {}; e = e && typeof e === "object" && !Array.isArray(e) ? e : {};
    if (typeof e.plate === "string" && e.plate !== "plain" && find(PLATES, e.plate)) o.plate = e.plate;
    if (typeof e.font === "string" && e.font !== "bowlby" && find(FONTS, e.font)) o.font = e.font;
    if (COL(e.nameColor)) o.nameColor = e.nameColor;
    if (typeof e.nameFx === "string" && e.nameFx && NAME_EFFECTS.includes(e.nameFx)) o.nameFx = e.nameFx;
    if (typeof e.hat === "string" && find(SHOP.hat, e.hat)) o.hat = e.hat;
    if (typeof e.frame === "string" && find(SHOP.frame, e.frame)) o.frame = e.frame;
    if (typeof e.shape === "string" && (find(SHOP.shape, e.shape) || find(FREE_SHAPES, e.shape))) o.shape = e.shape;
    for (const k of ["dieBody", "diePip", "cardBack", "cardMark"]) if (COL(e[k])) o[k] = e[k];
    for (const k of ["dieTex", "cardTex"]) if (typeof e[k] === "string" && find(TEXTURES, e[k])) o[k] = e[k];
    const won = cleanWon(e.won); if (won.length) o.won = won;
    return o;
  }
  // What others get to see depends on the player's choice: vis "a" everything (title, medals and the numbers in stats), "s" level and skins only, "h" no card at all.
  function card(st, stats) {
    if (st.vis === "h") return null;
    const c = { lv: levelOf(st.xp).level, eq: cleanEq(st.eq) };
    if (st.vis === "s") return c;
    const ds = cleanDisplay(st.ds);
    if (ds.ti) c.ti = ds.ti;
    if (ds.md.length) c.md = ds.md;
    const s = cleanStats(stats); if (s && s.g > 0) c.s = s;
    return c;
  }
  // anything that came over the wire: null when it is not an object
  function cleanCard(x) {
    if (!x || typeof x !== "object" || Array.isArray(x)) return null;
    const c = { lv: Math.min(999, Math.max(1, int(x.lv) || 1)), eq: cleanEq(x.eq) };
    const ds = cleanDisplay({ ti: x.ti, md: x.md }), s = cleanStats(x.s);
    if (ds.ti) c.ti = ds.ti;
    if (ds.md.length) c.md = ds.md;
    if (s && s.g > 0) c.s = s;
    return c;
  }

  return { mergeLook, choose, boxes, openBox, packBought, WON, cleanWon, cleanDisplay, card, cleanCard, CONFIG, RARITY, COLORS, TEXTURES, TINTS, PLATES, FONTS, TABLES, SHOP, SLOTS, NAME_EFFECTS, FREE_SHAPES, find, levelOf, xpFor, randomLevels, pickLevels, coinsAt, rewardsAt, pending, claim, nextTexture, draws, newSeed, rng, blank, clean, owned, grant, award, fromStats, migrate, pick, buy, equip };
});
