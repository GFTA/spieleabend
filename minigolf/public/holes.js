// Minigolf: the six worlds with their built holes, and the generator for rolled ones. Both write the same building blocks (course.js).
// Pars are measured, not guessed: scripts in test/par.js let the strong computer play every hole.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"));
  else root.MinigolfHoles = factory(root.MinigolfCourse);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  const WORLDS = {
    wiese: "Mühlenwiese", pirat: "Piratenbucht", winter: "Winterwald", burg: "Drachenburg", weltraum: "Weltraum", zucker: "Zuckerland"
  };

  // [name, blocks, par], easy ones first
  const BUILT = {
    wiese: [
      ["Zum Warmwerden", "T S2 C", 2],
      ["Um die Ecke", "T S L S C", 2],
      ["Maulwurfshügel", "T S H S2 C", 2],
      ["Alte Mühle", "T S S:mill S R S C", 3],
      ["Blumenbeet", "T S A3x3:post@-0.9,-1:post@0.9,0.2:post@-0.2,1.3 S C", 2],
      ["Auf die Alm", "T S U R S:sand@0.4,0,0.45,0.45 L D S C", 3],
      ["Heuballen", "T S A3x3>r:block@-0.6,0,0.9,0.2,0.125:bump@1.6,-1.5 S L S C", 3],
      ["Zwei Mühlen", "T U S:mill S L S S:mill@0,0,0.26 D E3x3", 4],
      ["Looping auf dem Land", "T S2 Q S R S W S E3x3^-0.35", 4]
    ],
    pirat: [
      ["Strandspaziergang", "T S S:sand@0.5,0,0.45,0.7 S C", 2],
      ["Über die Planke", "T S N S C", 2],
      ["Muschelbucht", "T S L S:pond@-0.55,0,0.42,0.55 S R S C", 3],
      ["Klar zum Feuern", "T S F3 A3x3>r:sand@0,-0.6,1.8,1.1 S L S C", 3],
      ["Haifischbecken", "T S A3x5:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1.2,1.1,0.8 S C", 3],
      ["Zwei Planken", "T S N S L N2 S C", 3],
      ["Fässer an Deck", "T S S:post@-0.4,0:post@0.45,0.3 S R S:slide S C", 3],
      ["Durchs Wrack", "T S I3-0.9 S A3x3>1:post@-0.5,-0.6:post@0.9,0.4 S C", 3],
      ["Kapitänsprüfung", "T U S:spin S J1 S R S F3 A3x3:sand@0,-0.6,1.8,1.1 E3x3^-0.3", 5]
    ],
    winter: [
      ["Erster Schnee", "T S S:ice S C", 2],
      ["Zugefrorener See", "T S A3x3:ice@0,0,3,3 S C", 2],
      ["Rodelhang", "T U1 S L D1 S2 C", 3],
      ["Schneemann", "T S A3x3:bump@0,0,0.45 S C", 2],
      ["Pinguinparade", "T S S:slide S S:slide@0,0,0.55,0.4 R S C", 3],
      ["Buckelpiste", "T S W H S L W S C", 3],
      ["Schräglage", "T S B0.6 S R S B-0.6 S C", 3],
      ["Eisschollen", "T S J1 S:ice R S J1 S S:ice C", 4],
      ["Gipfelsturm", "T U S U L S:pend S D1.4 S2 E3x3^-0.3", 4]
    ],
    burg: [
      ["Schmales Tor", "T S S:gate S C", 2],
      ["Fallgitter", "T S S:press S C", 2],
      ["Wehrgang", "T U S P0.5 S L P0.5 S C", 3],
      ["Drachenhort", "T S A3x3^0.6 S R S C", 3],
      ["Pendelgang", "T S S:pend S S:pend@0,0,0.8,0.45 S C", 3],
      ["Lavaspalt", "T S2 J1 S2 R S C", 3],
      ["Am Burggraben", "T S L N2 S R S:press S C", 4],
      ["Katapult", "T S F4 A3x3>l:sand@0,-0.8,1.8,1.1 S S:gate C", 3],
      ["Drachenturm", "T U S R U S R S:press S J1 S2 L P0.9 S E3x3^0.3", 5]
    ],
    weltraum: [
      ["Startrampe", "T S J1 S2 C", 2],
      ["Schwerelos", "T S J2 S2 C", 3],
      ["Wurmloch", "T S X2,2 S R S C", 3],
      ["Krater", "T S E3x3^-0.5", 2],
      ["Asteroidenfeld", "T S A3x5:bump@-1,-2.4:bump@1,-0.6:bump@-0.6,1.2:bump@1.1,2.8 S C", 3],
      ["Doppelter Looping", "T S2 Q S Q S2 C", 4],
      ["Satelliten", "T S S:spin S L S:spin@0,0,0.8,-0.3 S C", 4],
      ["Schwarzes Loch", "T S X3,-2,1 S D L S X1,0 E3x3^-0.5", 3],
      ["Milchstraße", "T S J2 S X2,3 S Q S L S J1 E3x3^-0.3", 5]
    ],
    zucker: [
      ["Zuckerguss", "T S L S R S C", 3],
      ["Wackelpudding", "T S S:pad S2 L S C", 2],
      ["Karussell", "T S A3x3:spin@0,0,1.5,0.16 S C", 3],
      ["Gummibären", "T S A3x3:bump@-1,-0.8:bump@1,-0.8:bump@0,1 S C", 3],
      ["Zuckerstangen", "T S S:post@-0.5,0:post@0.5,0 S S:post S C", 2],
      ["Schokofluss", "T S A3x5:pond@-1.7,0,1.5,0.7 S C", 3],
      ["Turbobonbon", "T S:boost S Q S L S:boost U1 S C", 3],
      ["Tortenschichten", "T U0.5 S L U0.5 S L U0.5 S E3x3", 4],
      ["Zuckerschock", "T S:boost J2 S A3x3>l:spin@0,0,1.4,0.2 S W S I2-0.8 S E3x3^0.35", 4]
    ]
  };

  // ---------- rolled holes ----------
  // what each world likes: [weight, how hard, blocks]
  const COMMON = [[5, 0, "S"], [3, 0, "S2"], [4, 0, "L"], [4, 0, "R"], [2, 0.1, "H"], [2, 0.1, "W"], [2, 0.2, "B0.5"], [2, 0.2, "B-0.5"], [2, 0.2, "U"], [2, 0.2, "D"], [1, 0.1, "S P0.5"], [1, 0.2, "M"]];
  const SPECIAL = {
    wiese: [[4, 0.2, "S:mill S"], [3, 0.1, "A3x3:post@$,-1:post@$,0.6"], [2, 0.3, "A3x3>l:bump@$,0"], [2, 0.1, "S:sand@0.45,0,0.45,0.6"], [2, 0.6, "Q S"], [1, 0.4, "A3x3^0.5"]],
    pirat: [[4, 0.1, "N"], [3, 0.4, "N2"], [3, 0.2, "F3 A3x3:sand@0,-0.6,1.8,1.1"], [3, 0.3, "A3x5:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1.2,1.1,0.8"], [2, 0.2, "I3-0.6 S"], [2, 0.1, "S:pond@0.55,0,0.42,0.55"], [2, 0.5, "S J1 S"]],
    winter: [[4, 0.1, "S:ice"], [3, 0.1, "A3x3:ice@0,0,3,3"], [3, 0.2, "S:slide S"], [2, 0.4, "S:pend S"], [2, 0.2, "A3x3:bump@$,0,0.4"], [2, 0.1, "W H"], [1, 0.5, "S J1 S"]],
    burg: [[4, 0.1, "S:gate"], [4, 0.2, "S:press S"], [3, 0.3, "S:pend S"], [2, 0.5, "S J1 S"], [2, 0.3, "F3 A3x3>r:sand@0,-0.6,1.8,1.1"], [2, 0.3, "A3x3^0.55"], [2, 0.4, "N2"]],
    weltraum: [[4, 0.1, "S J1 S"], [3, 0.4, "S J2 S"], [4, 0.1, "X2,2 S"], [3, 0.1, "X2,-2 S"], [3, 0.2, "A3x3:bump@$,-0.9:bump@$,0.9"], [2, 0.4, "Q S"], [2, 0.3, "S:spin S"]],
    zucker: [[4, 0.1, "S:pad S2"], [3, 0.2, "A3x3:spin@0,0,1.5,0.16"], [3, 0.1, "A3x3:bump@$,-0.9:bump@$,0.9"], [3, 0.2, "S:boost"], [2, 0.4, "S:boost Q S"], [2, 0.1, "S:post@$2,0 S"], [2, 0.3, "S:slide S"]]
  };
  const ENDS = [[4, 0, "C"], [3, 0, "C^-0.35"], [3, 0.1, "E3x3"], [3, 0.1, "E3x3^-0.35"], [1, 0.5, "C^0.22"], [2, 0.6, "E3x3^0.35"]];
  const WORDS = {
    wiese: ["Gänseblümchen", "Maulwurfs", "Heuschrecken", "Kuhfladen", "Bienen", "Traktor"], pirat: ["Papageien", "Schatzkisten", "Säbel", "Kokosnuss", "Kraken", "Enterhaken"],
    winter: ["Eiszapfen", "Pinguin", "Schlitten", "Lawinen", "Bommelmützen", "Rentier"], burg: ["Ritter", "Drachen", "Fackel", "Kerker", "Zugbrücken", "Schwert"],
    weltraum: ["Kometen", "Raketen", "Alien", "Mond", "Laser", "Satelliten"], zucker: ["Lakritz", "Marzipan", "Brause", "Waffel", "Kaugummi", "Streusel"]
  };
  const PLACES = ["pfad", "kurve", "sprint", "schleife", "gasse", "runde", "rennen", "parcours"];

  // hard: 0 (first hole) .. 1 (last hole). A line that crosses itself is thrown away and rolled again (a few microseconds each).
  function roll(world, hard, rnd) {
    rnd = rnd || Math.random;
    const pick = (list) => { const l = list.filter((x) => x[1] <= hard + 0.15); let r = rnd() * l.reduce((n, x) => n + x[0], 0); for (const x of l) if ((r -= x[0]) < 0) return x[2]; return l[0][2]; };
    const spots = (s) => s.replace(/\$2/g, () => (rnd() * 0.8 - 0.4).toFixed(1)).replace(/\$/g, () => (rnd() * 2.6 - 1.3).toFixed(1));
    let code = "T S L S C";
    for (let t = 0; t < 120; t++) {
      const want = 2 + Math.round(hard * 4 + rnd() * 1.5), parts = ["T", "S"];
      let special = 0, turn = "", high = 0;
      for (let i = 0; i < want; i++) {
        let p = special < 1 && i >= want - 2 || rnd() < 0.42 ? pick(SPECIAL[world]) : pick(COMMON);
        if (p === parts[parts.length - 1] && p !== "S") p = "S";
        if (p === "L" || p === "R") { if (turn === p && rnd() < 0.6) p = p === "L" ? "R" : "L"; turn = p; p += " S"; }
        if (p === "U") { if (high > 1) p = "D"; else high++; }
        if (p === "D") { if (high < 1) p = "S"; else high--; }
        if (p.length > 3) special++;
        parts.push(spots(p));
      }
      parts.push(pick(ENDS));
      const c = parts.join(" "), L = C.compile(c, world);
      if (L.ok && L.box.x1 - L.box.x0 <= 26 && L.box.z1 - L.box.z0 <= 30) { code = c; break; }
    }
    const L = C.compile(code, world);
    return { w: world, n: WORDS[world][Math.floor(rnd() * WORDS[world].length)] + PLACES[Math.floor(rnd() * PLACES.length)], c: code, p: parOf(L) };
  }

  // a fair par for a rolled hole: its length and what stands in the way (compared with measured holes in test/par.js)
  const WEIGHT = { mill: 0.5, spin: 0.55, slide: 0.35, press: 0.35, pend: 0.35, sand: 0.3, pond: 0.4, gate: 0.4, post: 0.12, bump: 0.12 };
  const PIECE = { L: 0.45, R: 0.45, U: 0.1, N: 0.3, J: 0.45, Q: 0.35, F: 0.6, I: 0.2, X: 0.3, B: 0.15, M: 0.2, A: 0.25, W: 0.05, H: 0.05 };
  function parOf(L) {
    let s = 1.3 + L.length / 40;
    for (const p of L.pieces) s += PIECE[p.t] || 0;
    for (const i of L.items) s += WEIGHT[i.k] || 0;
    if (L.cup.c.ty === 6 && L.cup.c.a > 0) s += 0.5;
    return Math.max(2, Math.min(7, Math.round(s)));
  }

  return { WORLDS, BUILT, roll, parOf };
});
