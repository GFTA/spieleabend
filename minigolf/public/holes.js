// Minigolf: the eight worlds with their built holes, and the generator for rolled ones. Both write the same building blocks (course.js).
// Pars are measured, not guessed: scripts in test/par.js let the strong computer play every hole.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"));
  else root.MinigolfHoles = factory(root.MinigolfCourse);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  const WORLDS = {
    wiese: "Mühlenwiese", pirat: "Piratenbucht", winter: "Winterwald", burg: "Drachenburg", weltraum: "Weltraum", zucker: "Zuckerland", museum: "Museum", wueste: "Wüste"
  };

  // [name, blocks, par], easy ones first
  const BUILT = {
    wiese: [
      ["Zum Warmwerden", "T S C", 2],
      ["Um die Ecke", "T S L C", 2],
      ["Maulwurfshügel", "T H~ S C", 2],
      ["Alte Mühle", "T S:mill S C", 2],
      ["Blumenbeet", "T A3x3:post@-0.9,-1:post@0.9,0.2:post@-0.2,1.3 C", 2],
      ["Auf die Alm", "T U L:pipe@0.3,0.1 D~ S C", 3],
      ["Heuballen", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 L C^-0.35", 2],
      ["Zwei Mühlen", "T S:mill L:pipe@0.3,0.1 S:mill@0,0,0.26 E3x3~e", 3],
      ["Looping auf dem Land", "T S Q R:pipe@-0.3,0.1 W~ E3x3^-0.35", 3]
    ],
    pirat: [
      ["Strandspaziergang", "T S~r:sand@0.5,0,0.45,0.7 C", 2],
      ["Über die Planke", "T N S~ C", 2],
      ["Muschelbucht", "T L:pipe@0.3,0.1 S~r:pond@-0.55,0,0.42,0.55 S C", 2],
      ["Klar zum Feuern", "T F2 A3x3>r:sand@0,-1.7,1.6,1.1 L C~e", 3],
      ["Haifischbecken", "T A3x5:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1.2,1.1,0.8 C", 3],
      ["Zwei Planken", "T N L:pipe@0.3,0.1 N C~", 3],
      ["Fässer an Deck", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 R S:tnt@0.4,0 C^-0.35", 3],
      ["Durchs Wrack", "T I3-0.9 A3x3>1:post@-0.5,-0.6:post@0.9,0.4 C", 3],
      ["Kapitänsprüfung", "T S:spin J1 S R:pipe@-0.3,0.1 F2 A3x3:sand@0,-1.7,1.6,1.1 E3x3^-0.3~", 4]
    ],
    winter: [
      ["Erster Schnee", "T S:ice C~e", 2],
      ["Zugefrorener See", "T A3x3:ice@0,0,3,3 C", 2],
      ["Rodelhang", "T U L:pipe@0.3,0.1 D S~ C", 3],
      ["Schneemann", "T A3x3:bump@0,0,0.45 C", 2],
      ["Pinguinparade", "T S~:slide S:slide@0,0,0.55,0.4 C", 3],
      ["Buckelpiste", "T W~ L H W C^-0.3", 2],
      ["Schräglage", "T B0.6~l R:pipe@-0.3,0.1 B-0.6~r S C", 3],
      ["Eisschollen", "T J1 S~:ice R:pipe@-0.3,0.1 J1 S:ice C^-0.35", 3],
      ["Gipfelsturm", "T U U L S~:pend D1.4 E3x3^-0.3", 3]
    ],
    burg: [
      ["Schmales Tor", "T S:gate C", 2],
      ["Fallgitter", "T S:press S C", 2],
      ["Wehrgang", "T U P0.5 S~ L:pipe@0.3,0.1 P0.5 S C", 3],
      ["Drachenhort", "T A3x3^0.5~l R C", 3],
      ["Pendelgang", "T S~:pend S~:pend@0,0,0.8,0.45 C", 2],
      ["Lavaspalt", "T S J1 S~ R C^-0.35", 2],
      ["Über die Mauer", "T:hop@0.5,0.1,1 S~l R~ R S C^-0.35", 2],
      ["Katapult", "T F3 A3x3>l:sand@0,-1.7,1.6,1.1 S:gate C", 3],
      ["Drachenturm", "T U R S:press S~ R:pipe@-0.3,0.1 J1 S L P0.7 E3x3^0.3", 5]
    ],
    weltraum: [
      ["Startrampe", "T J1 S~ C", 2],
      ["Schwerelos", "T J2 S C", 3],
      ["Wurmloch", "T X2,2 R:pipe@-0.3,0.1 S C", 2],
      ["Krater", "T E3x3^-0.5~", 2],
      ["Asteroidenfeld", "T A3x5~lr:bump@-1,-2.4:bump@1,-0.6:bump@-0.6,1.2:bump@1.1,2.8 C", 2],
      ["Doppelter Looping", "T S Q S Q- C", 3],
      ["Satelliten", "T S~:spin L:pipe@0.3,0.1 S:spin@0,0,0.8,-0.3 C", 3],
      ["Schwarzes Loch", "T X3,-2,1 D~ L X1,0 E3x3^-0.5", 3],
      ["Milchstraße", "T J2 S X2,3 Q R:pipe@-0.3,0.1 S J1 E3x3^-0.3", 5]
    ],
    zucker: [
      ["Zuckerguss", "T:hop@-0.5,0.1,3 L L C^-0.35", 2],
      ["Wackelpudding", "T S:pad@0,0.3,4.4,0.88,0.6 P-0.6 S C", 2],
      ["Karussell", "T A3x3~:spin@0,0,1.5,0.16 C", 2],
      ["Gummibären", "T A3x3~lr:bump@-1,-0.8:bump@1,-0.8:bump@0,1 C", 3],
      ["Zuckerstangen", "T S:post@-0.5,0:post@0.5,0 S:post C", 2],
      ["Schokofluss", "T A3x5:pond@-1.7,0,1.5,0.7 C", 2],
      ["Turbobonbon", "T S:boost Q L:pipe@0.3,0.1 S U1~ C", 3],
      ["Tortenschichten", "T S~r R~ P0.5 R S C", 2],
      ["Zuckerschock", "T S:boost J2 A3x3>l:spin@0,0,1.4,0.2 W I2-0.8 E3x3^0.35", 4]
    ],
    museum: [
      ["Eingangshalle", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S C", 2],
      ["Dinorücken", "T N2 S C", 2],
      ["Erster Stock", "T J1+0.5 S C", 2],
      ["Vasensammlung", "T A3x3:post@-0.9,-1:post@0.9,-1:post@0,0.2:post@-1.1,1.4:post@1.1,1.4 C", 3],
      ["Vitrinenhüpfer", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S C", 2],
      ["Der große Sprung", "T S J2^0.8 A3x3 C", 2],
      ["Mumiengang", "T S:press L:pipe@0.3,0.1 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S C", 3],
      ["Treppenhaus", "T S:pad@0,0.3,4.8,0.88,0.6 P-0.8 S L S:pad@0,0.3,4.8,0.88,0.6 P-0.8 E3x3^-0.35", 3],
      ["Nachts im Museum", "T J1+0.5 S R:pipe@-0.3,0.1 J1^0.8 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 E3x3", 4]
    ],
    wueste: [
      ["Dünenhüpfer", "T H H0.5 S C", 2],
      ["Kaktusreihe", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S~ C", 2],
      ["Pyramidenstufen", "T J1+0.4 S J1+0.4 S C", 3],
      ["Oase", "T A3x3:hop@0,-2.4,0,0.62,0.85:pond@0,-0.4,1.4,1 C", 3],
      ["Pulverfass", "T A3x3:tnt@-0.8,-0.4:tnt@0.8,-0.4:tnt@0,1.3 C", 3],
      ["Canyon", "T S J3^0.9 A3x3 C^-0.35", 3],
      ["Tal der Könige", "T W~ L:pipe@0.3,0.1 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S~ C", 3],
      ["Skorpionstachel", "T S J1+0.5 R J1-0.5 S~:tnt@0.45,0 C^-0.35", 4],
      ["Fluch des Pharao", "T S:press J1^0.7+0.5 S L:pipe@0.3,0.1 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 J1 E3x3^-0.35", 4]
    ]
  };

  // ---------- rolled holes ----------
  // what each world likes: [weight, how hard, blocks]
  const COMMON = [[5, 0, "S"], [3, 0, "S2"], [4, 0, "L"], [4, 0, "R"], [2, 0.1, "H"], [2, 0.1, "W"], [2, 0.2, "B0.5"], [2, 0.2, "B-0.5"], [2, 0.2, "U"], [2, 0.2, "D"], [1, 0.1, "S P0.5"], [1, 0.2, "M"]];
  const SPECIAL = {
    wiese: [[4, 0.2, "S:mill S"], [3, 0.1, "A3x3:post@$,-1:post@$,0.6"], [2, 0.3, "A3x3>l:bump@$,0"], [2, 0.1, "S:sand@0.45,0,0.45,0.6"], [2, 0.6, "Q S"], [1, 0.4, "A3x3^0.5"]],
    pirat: [[4, 0.1, "N"], [3, 0.4, "N2"], [3, 0.2, "F3 A3x3:sand@0,-1.7,1.6,1.1"], [3, 0.3, "A3x5:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1.2,1.1,0.8"], [2, 0.2, "I3-0.6 S"], [2, 0.1, "S:pond@0.55,0,0.42,0.55"], [2, 0.5, "S J1 S"]],
    winter: [[4, 0.1, "S:ice"], [3, 0.1, "A3x3:ice@0,0,3,3"], [3, 0.2, "S:slide S"], [2, 0.4, "S:pend S"], [2, 0.2, "A3x3:bump@$,0,0.4"], [2, 0.1, "W H"], [1, 0.5, "S J1 S"]],
    burg: [[4, 0.1, "S:gate"], [4, 0.2, "S:press S"], [3, 0.3, "S:pend S"], [2, 0.5, "S J1 S"], [2, 0.3, "F3 A3x3>r:sand@0,-1.7,1.6,1.1"], [2, 0.3, "A3x3^0.55"], [2, 0.4, "N2"]],
    weltraum: [[4, 0.1, "S J1 S"], [3, 0.4, "S J2 S"], [4, 0.1, "X2,2 S"], [3, 0.1, "X2,-2 S"], [3, 0.2, "A3x3:bump@$,-0.9:bump@$,0.9"], [2, 0.4, "Q S"], [2, 0.3, "S:spin S"]],
    zucker: [[4, 0.1, "S:pad S2"], [3, 0.2, "A3x3:spin@0,0,1.5,0.16"], [3, 0.1, "A3x3:bump@$,-0.9:bump@$,0.9"], [3, 0.2, "S:boost"], [2, 0.4, "S:boost Q S"], [2, 0.1, "S:post@$2,0 S"], [2, 0.3, "S:slide S"]]
  };
  const JUMPS = [[4, 0.1, "S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S"], [3, 0.2, "J1+0.5 S"], [2, 0.3, "J1-0.6 S"], [2, 0.4, "J2^0.8 A3x3"], [3, 0.2, "S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S"], [2, 0.2, "S:tnt@$2,0.2 S"]];
  for (const w of ["wiese", "pirat", "winter", "burg", "weltraum", "zucker"]) SPECIAL[w].push(...JUMPS.map(([n, h, c]) => [n * 0.55, h, c]));
  SPECIAL.museum = [[4, 0.1, "S:press S"], [3, 0.1, "N2"], [3, 0.1, "A3x3:post@$,-1:post@$,0.2:post@$,1.4"], ...JUMPS.map(([n, h, c]) => [n * 1.5, h, c])];
  SPECIAL.wueste = [[3, 0.1, "S:sand@0.4,0,0.5,0.6"], [3, 0.1, "H H0.5"], [3, 0.2, "A3x3:tnt@$,-0.6:tnt@$,0.9"], [2, 0.5, "J3^0.9 A3x3"], ...JUMPS.map(([n, h, c]) => [n * 1.5, h, c])];
  const ENDS = [[4, 0, "C"], [3, 0, "C^-0.35"], [3, 0.1, "E3x3"], [3, 0.1, "E3x3^-0.35"], [1, 0.5, "C^0.22"], [2, 0.6, "E3x3^0.35"]];
  const WORDS = {
    wiese: ["Gänseblümchen", "Maulwurfs", "Heuschrecken", "Kuhfladen", "Bienen", "Traktor"], pirat: ["Papageien", "Schatzkisten", "Säbel", "Kokosnuss", "Kraken", "Enterhaken"],
    winter: ["Eiszapfen", "Pinguin", "Schlitten", "Lawinen", "Bommelmützen", "Rentier"], burg: ["Ritter", "Drachen", "Fackel", "Kerker", "Zugbrücken", "Schwert"],
    weltraum: ["Kometen", "Raketen", "Alien", "Mond", "Laser", "Satelliten"], zucker: ["Lakritz", "Marzipan", "Brause", "Waffel", "Kaugummi", "Streusel"],
    museum: ["Mumien", "Dino", "Vasen", "Wächter", "Gemälde", "Fossilien"], wueste: ["Kaktus", "Pharaonen", "Skorpion", "Kamel", "Sandsturm", "Pyramiden"]
  };
  const PLACES = ["pfad", "kurve", "sprint", "schleife", "gasse", "runde", "rennen", "parcours"];

  // hard: 0 (first hole) .. 1 (last hole). A line that crosses itself is thrown away and rolled again (a few microseconds each).
  function roll(world, hard, rnd) {
    rnd = rnd || Math.random;
    const pick = (list) => { const l = list.filter((x) => x[1] <= hard + 0.15); let r = rnd() * l.reduce((n, x) => n + x[0], 0); for (const x of l) if ((r -= x[0]) < 0) return x[2]; return l[0][2]; };
    const spots = (s) => s.replace(/\$2/g, () => (rnd() * 0.8 - 0.4).toFixed(1)).replace(/\$/g, () => (rnd() * 2.6 - 1.3).toFixed(1));
    let code = "T S L S C";
    for (let t = 0; t < 120; t++) {
      const want = 1 + Math.round(hard * 3 + rnd() * 1.2), parts = rnd() < 0.35 ? ["T", "S"] : ["T"];
      let special = 0, turn = "", high = 0, pipe = rnd() < 0.6;
      for (let i = 0; i < want; i++) {
        let p = special < 1 && i >= want - 2 || rnd() < 0.42 ? pick(SPECIAL[world]) : pick(COMMON);
        if (p === parts[parts.length - 1] && p !== "S") p = "S";
        if (p === "L" || p === "R") { if (turn === p && rnd() < 0.6) p = p === "L" ? "R" : "L"; turn = p; if (pipe) { p += p === "L" ? ":pipe@0.3,0.1" : ":pipe@-0.3,0.1"; pipe = false; } if (rnd() < 0.4) p += " S"; }
        if (p === "U") { if (high > 1) p = "D"; else high++; }
        if (p === "D") { if (high < 1) p = "S"; else high--; }
        if (p.length > 3 && !/^[LR]/.test(p)) special++;
        if (/^(S\d?|H|W|U|D|M|S:(ice|slide|pend|spin|post@\$2,0)( S)?)$/.test(p) && i && rnd() < 0.18 + hard * 0.3) p = p.replace(/^[A-Z]\d?/, (x) => x + ["~", "~", "~l", "~r"][Math.floor(rnd() * 4)]);
        else if (/^B/.test(p) && rnd() < 0.5) p += p[1] === "-" ? "~r" : "~l"; // too slow: it slides off the low side
        parts.push(spots(p));
      }
      parts.push(pick(ENDS) + (!/pad|J|hop|F\d/.test(parts[parts.length - 1]) && rnd() < 0.12 + hard * 0.3 ? ["~", "~e"][Math.floor(rnd() * 2)] : ""));
      const c = parts.join(" "), L = C.compile(c, world);
      if (L.ok && L.box.x1 - L.box.x0 <= 26 && L.box.z1 - L.box.z0 <= 30) { code = c; break; }
    }
    const L = C.compile(code, world);
    return { w: world, n: WORDS[world][Math.floor(rnd() * WORDS[world].length)] + PLACES[Math.floor(rnd() * PLACES.length)], c: code, p: parOf(L) };
  }

  // a fair par for a rolled hole: its length and what stands in the way (compared with measured holes in test/par.js)
  const WEIGHT = { mill: 0.5, spin: 0.55, slide: 0.35, press: 0.35, pend: 0.35, sand: 0.3, pond: 0.4, gate: 0.4, post: 0.12, bump: 0.12, wall: 0.3, tnt: 0.25, pad: 0.2 };
  const PIECE = { L: 0.45, R: 0.45, U: 0.1, N: 0.3, J: 0.45, Q: 0.35, F: 0.6, I: 0.2, X: 0.3, B: 0.15, M: 0.2, A: 0.25, W: 0.05, H: 0.05 };
  function parOf(L) {
    let s = 1.3 + L.length / 40;
    for (const p of L.pieces) s += PIECE[p.t] || 0;
    for (const i of L.items) s += WEIGHT[i.k] || 0;
    if (L.cup.c.ty === 6 && L.cup.c.a > 0) s += 0.5;
    s += Math.min(0.9, L.faces.filter((f) => f.bare).length * 0.1);
    return Math.max(2, Math.min(7, Math.round(s)));
  }

  return { WORLDS, BUILT, roll, parOf };
});
