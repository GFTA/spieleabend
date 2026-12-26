// Minigolf: the twelve worlds with their built holes, and the generator for rolled ones. Both write the same building blocks (course.js).
// Pars are measured, not guessed: scripts in test/par.js let the strong computer play every hole.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"), require("./free.js"));
  else root.MinigolfHoles = factory(root.MinigolfCourse, root.MinigolfFree);
})(typeof self !== "undefined" ? self : this, function (C, F) {
  "use strict";

  const WORLDS = {
    muehltal: "Mühltal (neu, 3 Bahnen)", wiese: "Mühlenwiese", pirat: "Piratenbucht", winter: "Winterwald", burg: "Drachenburg", weltraum: "Weltraum", zucker: "Zuckerland", museum: "Museum", wueste: "Wüste",
    tiefsee: "Tiefsee", olymp: "Olymp", huepf: "Hüpfburg", geister: "Geisterwald"
  };

  // [name, blocks, par], 18 per world, easy ones first. No idea twice in a world; every hole has a way to hole-in-one
  // (test/ace.js looks for it); the par counts without the secret ways.
  const BUILT = {
    // drawn holes in one landscape (free.js), a trial with three of them; "@0" is the first one
    muehltal: F.SITE.holes.map((h, i) => [h.name, "@" + i, h.par]),
    // Rebuilt twice on 2026-12-25, now after a look at pictures of every hole of Golf With Your Friends and at the classic lanes of real minigolf
    // (zigzag, maze, loop, bridge, volcano): corners at 45 degrees with rubber cushions, octagons, two ways, moving floors, traps. No mouths,
    // catapults or trampolines. A hole-in-one is a stroke one has to see and to hit; test/ace.js measures how often that works.
    wiese: [
      ["Blitz", "T S Zr2 S2 Zl1 S:mill S C", 3],
      ["Zwei Wege", "T S A3x3k>0:post@-1.3,0.2,0.16 U1.8x2 S Rk S C | @2r S Lk U0.9x2 Lk U0.9x1 S", 3],
      ["Looping", "T S:boost Q S Rk S J1^0.6 S Lk S:pend S C", 3],
      ["Karussell", "T S2 A5x5k:disc@0,0,3.6,0.22:post@0,0,0.35>r S Lk S C", 3],
      ["Heuförderer", "T S Rk S Lk S5w3~lr:belt@0,-3,1,4,0.9,2.9:belt@0,0,3,4,0.9,2.9:belt@0,3,1,4,0.9,2.9 E3x3k^-0.12", 3],
      ["Labyrinth", "T S2 A5x5k:fence@1.3,-2.6,3.6,-1.3,0.3:fence@-1.3,0,3.6,1.3,0.3:fence@1.3,2.6,3.6,-1.3,0.3>0 S Rk S C", 3],
      ["Zugpresse", "T S:belt@0,0,0,5,0.95,0.95 S:press@0,0,0.3 Rk S:belt@0,0,0,5,0.95,0.95 Lk S:spin S:press@0,0,0.3 S C", 3],
      ["Mauselöcher", "T S2 Rk S:out@0,0,2,1.5,1 S Lk S E7x7kk:pit@-1.5,0,1,0.25:pit@1.5,0,1,0.25:pit@0,-1.5,1,0.25:pit@-1.1,2.4,1,0.25:pit@1.1,2.4,1,0.25:pit@-3,3,1,0.25:pit@3,-2.6,1,0.25:cup@0,3.6", 3],
      ["Abfluss", "T:out@0.5,0.4,0,1.5,1 S Zl1 U1.2x2 S A5x5k^-0.9:pit@0,0,1,0.5>r S Lk S C", 3],
      ["Rollende Ballen", "T S A5x5k:x_hay@-2.4,0.4,1.1,0.45,0.9:x_hay@2.2,-1.2,1.1,0.45,0.9>0 U1.2x3:log@0,0,2.6,0.16,0.5 S2 Lk C^-0.3 | @2r S Lk U1.2x3 Lk S3", 3],
      ["Storchennest", "T U1.8x3 S3~r Lk S Lk D1.8x2 Lk S3 E5x5k:cup@0,2:post@-1.4,-0.6,0.18:post@1.4,-0.6,0.18:x_hay@-2.4,2.6,1.1,0.45,0.9:x_rock@2.6,2.2,1.7,0.6,0.5", 3],
      ["Maulwurfshügel", "T S:out@0,0.5,0,1.5,1 Zr1 S A5x5k:fence@0,4.6,4.9,0,0:pit@-2.4,1.8,1,0.3:pit@0,2.4,2,0.15:pit@2.4,1.8,3,0.3:slide@0,1.2,0.7,0.5,0.45,0.12:post@-1.2,-1.5,0.16:post@1.2,-1.5,0.16>0 S2:out@0,0,0,2,3 Lk S2 S:out@0,0,0,2.8,2 S C^-0.35", 3],
      ["Rautenfeld", "T S2 E7x7kk:block@-1.6,-2,0.6,0.6,0.125:block@1.6,-2,0.6,0.6,0.125:block@-3.2,1,0.6,0.6,0.125:block@3.2,1,0.6,0.6,0.125:block@0,1.6,0.6,0.6,0.125:spin@0,-0.6,0.9,0.25:cup@0,4.3", 3],
      ["Rolltreppe", "T S Rk S Lk S2w3 U1.5x3w3:belt@-2.2,0,0,6,0.7,2.9:belt@2.2,0,0,6,0.7,2.9:belt@0,0,2,3,0.5,2.9 E3x5k^-0.2:post@0,-2.6,0.4", 3],
      ["Klippe", "T U1.8x3 S2 Lk~ S2 Rk D1.8x4 Rk S2 E5x5kk:post@-2,0,0.2:post@2,0,0.2:cup@0,0", 4],
      ["Pachinko", "T S:out@0,0,0,2.5,1 U2.2x3 Lk S3 Lk S D3.2x5w5:pegs@0,0.3,4.6,3.6,0.9,0.9,0.12 S3w5:fence@-1,0.6,1.6,-9,0,0.25,0.4:fence@1,0.6,1.6,-9,0,0.25,0.4:fence@-3,0.6,1.6,-9,0,0.25,0.4:fence@3,0.6,1.6,-9,0,0.25,0.4:pit@-4,2,1,0.5:pit@4,2,1,0.5:pit@-2,2,2,0.5:pit@2,2,2,0.5 S:out@0,0,0,1,2 C^-0.3", 4],
      ["Vogelscheuche", "T S2 Rk S J0^0.6w3 S2w3:skull@0,0.2,1,2,3 S:out@0,0,0,3,3 Lk S2 Rk S2 Rk:out@0,0,1,3,2 S2 Lk S:out@0,0,0,3.4,1 S C^-0.35", 4],
      ["Großes Finale", "T S S:boost J2^0.6-0.4 A5x5k:pit@-2,2,1,0.4:pit@2,2,1,0.4:disc@0,-0.6,1.6,0.3>0 S:out@0,0,1,1,1 Rk S:pend S:boost Lk S3w3:belt@0,-1.5,1,4,0.9,2.9:belt@0,1.2,3,4,0.9,2.9 E5x5k^-0.3", 4]
    ],
    pirat: [
      ["Kielholen", "T S2 S:pend I3-0.8 S2 L S:boost I2-0.6 S:boost S:pond@-0.5,0,0.45,0.6 S2 E3x3^0.3", 2],
      ["Zielübung", "T S2 S:hop@0,-0.3,0,0.75,0.85 S~ L S2 S:pend R S3 R S2 E3x3^-0.35:board@1.3,1,1,1.2,2", 3],
      ["Deck schrubben", "T S2 S:slide S S:pond@-0.5,0,0.45,0.6:hop@0.18,0.33,3.99,0.79,0.42 U1x2 N D1x2 S E3x3^-0.4:board@-0.01,1.25,3.99,0.9,1.7", 3],
      ["Pulverkammer", "T S A5x5:tnt@-1.96,-0.72:tnt@-0.62,1.01:tnt@-2.51,1.38:tnt@-0.15,-2.83:tnt@2.27,-1.67>l:hop@-1.87,4.06,3.75,0.64,0.42 S3 S:spin L S2 C^-0.35:board@1.15,0.48,0.75,0.9,1.7", 3],
      ["Unter Deck", "T S2w3 P0.45 S2w3:x_barrel@-1.88,-0.73,1.8,0.44,1.1:in@2.76,0.55,1,0.24 P0.45 S2w3:x_barrel@0.22,-0.02,1.8,0.44,1.1 P0.45 S2w3:x_rock@-1.21,-0.05,1.8,0.65,0.5 P0.45 A3x3>r S2 S:pond@-0.5,0,0.45,0.6 S C", 4],
      ["Riffdurchfahrt", "T S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12 S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12:in@-2.76,-1.92,3,0.24 A3x3>r S3 S:slide C", 4],
      ["Enterhaken", "T S2w3 U1.4x3w3 J2^0.8-1.2w3 S2w3:x_barrel@1.35,-0.87,1.4,0.34,0.8:x_rock@0.37,0.74,1.8,0.65,0.5 A3x3>l:spring@2.42,-0.21,2.78,7.8,5.7 S:pond@-0.5,0,0.45,0.6 S L S2 C^-0.35", 4],
      ["Inselhüpfen", "T S J1^0.6-0.3 S~ R S J1^0.6-0.4 N L S~ J1^0.6-0.4 S L S2 J1^0.6-0.3 E3x3^-0.4", 4],
      ["Krähennest", "T U2x4 S:in@0.76,0.22,1,0.24 L U1x2 S2~ L S:in@0,0.75,0,0.22,1 R~ D1.6x3 S S:slide D1.4x3 S2:out@0,-1,0,6,1 S2 C", 4],
      ["Über die Planke", "T S2 N3 S:pend L:spring@-0.4,-0.51,3.33,8.5,6.4 N2 S:pend N2 R S2 C~e", 4],
      ["Schmugglerhöhle", "T S A3x5:x_barrel@-1.07,1.27,1.8,0.44,1.1:x_rock@-0.13,-0.84,1.8,0.65,0.5:in@-2,4.75,0,0.26>r S2 U1x2 S:spin S R D1x2 S2 C", 4],
      ["Takelage", "T S4 R S2 R S R:spring@0.11,-0.26,0.46,8.5,8.5 U1.6x2 S~ S2 L N D1.6x3 S E3x3^-0.3", 4],
      ["Breitseite", "T S2 S:pond@-0.5,0,0.45,0.6 S:in@-0.76,-0.16,3,0.24 F3 A3x3:sand@0,-1.7,1.6,1.1>l S2 R S F3 E5x5^-0.5:sand@0,-3.7,1.6,1", 5],
      ["Rumfässer", "T S U1.4x4:log@0,0,3.6,0.12,0.5 L S L:spring@0.58,0.13,3.6,8.1,9.2 S~ U1.4x4:log@0,0,3.6,0.13,0.5 R S2 J1^0.6-1.2 S2 C^-0.4", 5],
      ["Sog der Sirenen", "T S3 A5x5:whirl@0,0,3.1,2.8:pond@0,0,0.7,0.7>r:spring@-2.51,-2.23,3.67,8.5,7.6 S3 S:pond@-0.5,0,0.45,0.6 L S2 J1 E3x3:whirl@0,0,1.1,2.5:cup@0,0", 5],
      ["Falsche Fährte", "T:in@0.62,-0.8,2,0.16,1 S2 S:spin S L S3:spring@0.1,2.56,3.53,4.8,12.7 S:spin L S3 S:spin R S:out@0,-0.6,0,6,1 S3 C", 5],
      ["Klar zum Feuern", "T S2 S:slide L S:in@-0.76,0.45,3,0.24 F3 A5x5:sand@0,-3.7,1.8,1.2:x_barrel@0.98,-0.44,1.4,0.34,0.8:x_barrel@-0.1,-1.21,1.4,0.34,0.8:x_barrel@1.69,0.9,1.4,0.34,0.8>l S2 S:slide S C", 5],
      ["Raue See", "T S2w3 S4w3~r:wind@0,0,1,3.0,3,3.6:x_rock@0.34,-2.07,1.8,0.65,0.5:x_rock@-0.89,1.85,1.8,0.65,0.5 S3w3~l:wind@0,0,3,2.8,3,2.6:spring@0.41,-2.16,0.51,4.7,12.7 A3x3>r S2 S:slide C", 6]
    ],
    winter: [
      ["Skischanze", "T S W0.2 R S2:in@0.76,1.29,1,0.24 U1.5x4 J4^0.8-2.2 E5x7^-0.8", 2],
      ["Gletschertal", "T S D1.8x3 S:pond@0.5,0,0.45,0.7 U1.8x3 S L D1.4x3 S:ice U1.4x3 C^-0.4", 2],
      ["Pinguinparade", "T S S:ice S S:slide@0,0,0.55,0.4 S:hop@-0.43,0.51,0.03,0.87,0.42 S:pend S S:slide@0,0,0.55,0.4 S C:board@0.06,1.4,0.03,0.9,1.7", 3],
      ["Bobbahn", "T U1.4x2 S R S:in@-0.76,0.47,3,0.24 D0.8x2 Lb0.9 D0.7x2 Rb0.9 D0.7x2 Rb0.9 S2 S:ice S2 Lb0.8 S E3x3^-0.3", 3],
      ["Buckelpiste", "T S W0.24w3 W0.28w3 Sw3:x_snowman@1.39,0.1,1,0.42,1.7:x_igloo@-0.54,-0.05,0.8,0.85,0.8 W0.25w3 A3x3>R:in@-2.76,0.23,3,0.24 Sw3 H0.8w3 S2w3 E3x3^-0.3", 3],
      ["Schneeballschleuder", "T S3 L S2:in@-0.76,0.6,3,0.24 R S2 W0.2 S R S2 L S E3x5^-0.4:board@0,4.6,0,2,2", 3],
      ["Passstraße", "T U1.4x2 S3~l:in@0.76,-0.19,1,0.24 L P0.5 L S2 S:slide S~r R P0.6 R S3 L S C^-0.35", 3],
      ["Eisschollen", "T S3 J1^0.7+0.6 S2:spring@0.03,-0.97,0.48,5.4,12.1 R S S:slide J1^0.7+0.6 S2 L S J1^0.6-1.4 E3x3^-0.4", 3],
      ["Rodelachter", "T S:boost Q S U1.4x3 S:spring@-0.32,0.3,0.35,5.6,12.2 D1.4x3 S:boost U0.9x2 D0.9x2 Rb0.8 S2 W0.2 S E3x3^-0.3", 3],
      ["Sprung ins Weiße", "T S2:hop@0,1.55,0,0.52,0.7 L S:ice S R S W0.2 S2 R S2 L S C^-0.35:board@0,0.95,0,0.9,1.5", 3],
      ["Halfpipe", "T Sw3 K7^1.3w3:x_igloo@-0.18,-3.69,0.8,0.85,0.8:x_snowman@0.34,-0.17,1,0.42,1.7 Sw3 A3x3>r:in@-2.05,2.76,0,0.24 W0.2 S2 C", 3],
      ["Eisbrücke", "T U1.6x3 S3~l R S:in@-0.76,0.45,3,0.24 R D1.6x2 R S4 L S W0.2 S C", 4],
      ["Gipfelsturm", "T S2w3 P0.45 S2w3:x_ice@-0.29,0.52,1.4,0.45,0.9:spring@-0.54,1.41,0.48,6,11.1 P0.45 S2w3:x_snowman@-1.82,0.29,1,0.42,1.7 P0.45 S2w3:x_igloo@0.02,0.69,0.8,0.85,0.8 P0.45 A3x3>r S2 S:pend S C", 4],
      ["Schneekuppe", "T S2 A5x5^0.9>r:spring@2.53,-4.4,0.91,6.9,7.1 S2 S:ice R S E3x3^0.35", 4],
      ["Zugefrorener See", "T S A5x7:x_igloo@3.68,-4.96,0.8,0.85,0.8:x_ice@-1.28,-0.75,1.4,0.45,0.9:x_igloo@-2.3,-3.64,0.8,0.85,0.8:x_snowman@-3.79,-4.89,1,0.42,1.7:x_igloo@0,-4.64,0.8,0.85,0.8:x_snowman@-1.31,3.74,1,0.42,1.7>r:in@4.76,0.4,1,0.24 S2 S:pend S L S2 C", 4],
      ["Eisschlucht", "T U1.4x2 S K4^0.9~ Rb0.8 K3^0.9~:spring@0.21,2.11,3.99,6.9,9.8 S J2^0.8-1.2 A3x3:x_snowman@-0.65,-0.36,1,0.42,1.7>l S C", 4],
      ["Lawine", "T U1.7x3 S:slide S L S2~r D1.9x4:spring@0.21,-4.43,0.29,7,9.4 W0.2 S A3x3^-0.30>r S2 C", 4],
      ["Durch den Iglu", "T S W0.2 S:in@0,0.72,0,0.2,0,0.25 R S S:slide L S7 L S S:slide S3 R C", 4]
    ],
    burg: [
      ["Über die Mauern", "T S2 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2:boost S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2:boost R S2:boost S:pend S2 C^-0.35", 2],
      ["Belagerung", "T S A5x5:tnt@1.15,-0.2:tnt@-2.89,-2.89:tnt@-1.16,-2.53:tnt@-0.28,-0.26:tnt@1.21,-1.57>r:spring@4.53,-1.44,0.05,6.6,10.5 S3 S:press R S2 C^-0.35", 2],
      ["Speerhagel", "T U2.4x4 L S:spring@-0.48,-0.15,3.03,6.4,9.6 L D2.4x4 E3x5:post@-0.04,1.23:post@-1.62,2.25:post@1.18,-2.26:post@-1.41,-1.16:post@-0.37,0.16:post@0.18,-1.64:post@0.37,0.28:cup@0,4", 3],
      ["Burgtor", "T U1.6x3 S3~r L S L D1.6x2 L S4:spring@0.51,-2.79,0.42,3.6,9 R S S:pend S C", 3],
      ["Folterkammer", "T S2 S:press S:in@0.76,-0.12,1,0.24 S:pend U1x2 S:pend D1x2 S E3x3^0.25", 3],
      ["Drachenrutsche", "T U1.7x3 S R S2:in@-0.76,-1.21,3,0.24 L D1.7x4 Lb0.8 S2 Rb0.8 S S:pend S2 E3x3^-0.3", 3],
      ["Drachenhort", "T S A3x3^-0.45:spring@-2.35,-2.5,0.59,6.6,11.6 S U0.7 A3x3^-0.45>r S:press J1^0.6-0.7 E5x5^-0.6", 3],
      ["Thronsaal", "T S A5x7:x_crag@0.12,3.32,0.5,0.4,0.8:x_crag@1.81,3,0.7,0.55,1:x_crag@2.95,0.13,0.7,0.55,1:x_crag@0.63,-0.48,0.7,0.55,1:x_crag@-1.16,2.93,0.5,0.4,0.8:x_torch@-1.09,-0.47,1,0.12,1.6>l:in@-4.09,6.76,0,0.24 S2 S:spin S R S2 C", 4],
      ["Geheimgang", "T S A5x7:block@0,0,0.3,3.2:x_torch@-2.4,-1.5,1,0.12,1.6:x_crag@-2.2,1.6,0.7,0.55,1:pond@2.9,0,1.24,2:in@2.5,6.75,0,0.26>l S2 S:press S R S2 C", 4],
      ["Katapult", "T S2 S:gate L S:in@0.76,0.46,1,0.24 F4 A5x5:sand@0,-3.7,1.8,1.2:x_crag@-0.49,0.8,0.5,0.4,0.8:x_torch@1.87,-1.9,1,0.12,1.6:x_crag@-2.95,0.59,0.5,0.4,0.8>l S2 S:gate S C", 4],
      ["Siedendes Öl", "T S U1.4x4:log@0,0,3.6,0.12,0.5 L S:in@-0.76,0.24,3,0.24 L S~ U1.4x4:log@0,0,3.6,0.13,0.5 R S2 J1^0.6-1.2 S2 C^-0.4", 4],
      ["Drachenmaul", "T S3:in@0,2.75,0,0.3,0,0.38 L S:gate S2:spring@-0.24,-1.29,1.53,7.7,6.9 R S3 S:spin R S2 J1 S2 E3x3^0.25", 5],
      ["Bergfried", "T U2x4 S L U1x2 S2~:spring@0.4,0.78,3.9,7.5,13.2 L S:in@0,0.75,0,0.22,1 R~ D1.6x3 S S:spin D1.4x3 S2:out@0,-1,0,6,1 S2 C", 5],
      ["Lavaspalten", "T S J1^0.6-0.3 S~ L S J1^0.6-0.4 S:spin R S~ J1^0.6-0.4 S R S2 J1^0.6-0.3 E3x3^-0.4", 5],
      ["Wendeltreppe", "T S2 R U0.45 R U0.45 R:spring@-0.12,-0.45,1.89,8.9,6.8 U0.45 R U0.45 S:pend S J1^0.6-1 A3x3:x_torch@-0.4,-0.03,1,0.12,1.6>l S2 C", 5],
      ["Zugbrücke", "T S4 L S2:in@-0.76,0.78,3,0.24 L U1.6x3 L S2 S~r S S:pend R S J1^0.6-1 A3x3^-0.35>r S C", 5],
      ["Hängebrücke", "T S2 N3 S:pend L:spring@0.53,0.11,3.29,8.1,7 N2 S:pend N2 R S2 C~e", 6],
      ["Wehrgang", "T S3 R S3 R S:in@0.76,-0.34,1,0.24 R U1.6x2 S~ S~ S R S:press S R D1.6x2 S C~e", 6]
    ],
    weltraum: [
      ["Planet X", "T S2 A5x5^0.8>0:hop@1.67,4.29,0.33,0.85,0.42 S2 S:slide R S E3x3^-0.4:board@-1.09,0.61,3.33,0.9,1.7", 2],
      ["Asteroidengürtel", "T S J1^0.6-0.3 S~ L S J1^0.6-0.4 S:spin R S~ J1^0.6-0.4 S R S2 J1^0.6-0.3 E3x3^-0.4", 2],
      ["Satellitenflipper", "T U1.2x2 S A5x5:bump@1.08,1.59:bump@1.55,0.85:bump@-2.55,0.94:bump@-2.11,2.1:bump@3.11,-1.74:bump@-1,-2.01>-1:in@-2.18,4.76,0,0.24 S D1.2x3 A3x3:bump@1.31,0.91:bump@-0.18,-0.99>r S C", 3],
      ["Raketenstart", "T S A5x5:x_rocket@-2.04,-0.79,0.8,0.34,2.2:x_crystal@-0.34,-1.97,1.1,0.3,0.6:x_crystal@2.74,-1.18,1.5,0.42,0.8>r:in@-4.76,-0.26,3,0.24 S2 R S:gate S3 C^-0.4", 3],
      ["Milchstraße", "T Sw3 K6^1.2w3:x_rocket@-0.04,0.05,0.8,0.34,2.2:x_crystal@0.21,2.72,1.1,0.3,0.6 Sw3 A3x3>l:in@1.88,2.76,0,0.24 S:slide S2 C", 3],
      ["Startrampe", "T S S:slide L S2:in@-0.76,1.13,3,0.24 U1.5x4 J3^0.8-2.2 E5x7^-0.7", 3],
      ["Mondkrater", "T S A3x3^-0.45 S:in@0.76,-0.36,1,0.24 U0.7 A3x3^-0.45>l S:grav@0,0,1,6 J1^0.6-0.7 E5x5^-0.6", 3],
      ["Spiralgalaxie", "T U1.2x2 U1.2x2 S3 L D0.5~l L D0.5~l L D0.5~l L D0.5~l S S:spin R S2 C^-0.35", 3],
      ["Raumstation", "T S2 S:grav@0,0,1,6 I3-0.8 S2 R S:spring@-0.41,0.03,0.01,5.9,6.3 I2-0.6 S S:gate S2 E3x3^0.3", 3],
      ["Doppelter Looping", "T S2:boost Q S:boost Q- S Lb0.8 S2:in@-0.76,-0.79,3,0.24 U1x2 J1^0.6-1 S2 S:gate C^-0.35", 4],
      ["Kometenbahn", "T S:boost Q S U1.4x3:spring@-0.48,2.46,0.37,7,7.9 S D1.4x3 S:boost U0.9x2 D0.9x2 Rb0.8 S2 S:slide S E3x3^-0.3", 4],
      ["Wurmloch", "T S2 X1,3 S2 S:spin L S:spring@-0.14,0.07,0.32,7.2,6.6 X2,-3,1 S2 R S:slide D1x2 S E3x3^-0.3", 4],
      ["Umlaufbahn", "T S4 L S2 L S:spring@-0.34,0.13,3.63,5.1,11.7 L U1.6x2 S~ S2 R S:spin D1.6x3 S E3x3^-0.3", 4],
      ["Schwerelos", "T S2w3 U1.4x3w3 J3^0.8-1.2w3 S2w3:x_crystal@1.18,-0.16,1.1,0.3,0.6:x_rocket@0.14,0.44,0.8,0.34,2.2 A3x3>r:spring@-2.48,2.15,0.67,6.4,5.1 S:gate S L S2 C^-0.35", 4],
      ["Zeitumkehr", "T:in@-0.62,-0.8,2,0.16,1 S2 S:gate S L S3:in@-0.76,-2.27,3,0.24 S:gate L S3 S:spin R S:out@0,-0.6,0,5,1 S3 C", 4],
      ["Schwarze Löcher", "T S2w3 S4w3:grav@-0.75,-1.22,1.7,8.28:grav@0.94,2.68,1.7,7.87 S3w3:spring@2.26,1.49,0.69,7.3,4.6 A3x3>r S S:grav@0,0,1,6 J2 S C", 4],
      ["Andockmanöver", "T S3 J1^0.7+0.6 S2 R S:in@-0.76,-0.42,3,0.24 S:gate J1^0.7+0.6 S2 R S J1^0.6-1.4 E3x3^-0.4", 5],
      ["Ereignishorizont", "T S3 A5x5:whirl@0,0,3.0,2.9:pond@0,0,0.7,0.7>r:spring@-2.41,-2.11,3.68,4.3,10.4 S3 S:gate L S2 J1 E3x3:whirl@0,0,1.1,2.5:cup@0,0", 5]
    ],
    zucker: [
      ["Streuselhang", "T U2.4x4 L S:in@0.76,-0.42,1,0.24 L D2.4x4 E3x5:post@-0.01,-0.1:post@1.26,-0.23:post@1.01,2.19:post@-1.7,-2.11:post@-0.01,1.11:post@-0.25,-1.72:post@-2.03,0.51:cup@0,4", 2],
      ["Kaugummiautomat", "T U1.2x2 S A5x5:bump@2.04,-1.77:bump@-1.34,2.07:bump@2.81,-1.14:bump@-0.81,-1.76:bump@1.24,0.18:bump@-3.42,-1.86>1:spring@-3.77,4.03,0.13,7.6,9.2 S D1.2x3 A3x3:bump@-0.07,-0.19:bump@-1.02,-0.28>r S C", 3],
      ["Kekssprung", "T S2:hop@0,1.55,0,0.78,0.7 L S:pend S:in@0.76,-0.34,1,0.24 R S S:pend S R S2 L S C^-0.35:board@0,0.95,0,0.9,1.5", 3],
      ["Zuckerguss", "T S W0.24w3 W0.27w3 Sw3:x_cupcake@-1.5,0.3,0.7,0.5,1.3:x_cupcake@0.78,0.23,0.7,0.5,1.3 W0.25w3 A3x3>R Sw3 H0.8w3 S2w3 E3x3^-0.3", 3],
      ["Schokolinsen", "T S2 D2.6x7w3:x_lolly@1,3.77,0.9,0.12,1.9:x_cupcake@-1.46,4.38,0.7,0.5,1.3:x_gum@2.13,4.26,1.5,0.6,0.8:x_gum@1.66,1.36,1.5,0.6,0.8:x_gum@1.55,-1.4,1.5,0.6,0.8 S2w3 A3x3>l:spring@1.7,2.56,3.02,8.9,3.6 S2 S:slide S C", 3],
      ["Brausepulver", "T S A5x5:x_cupcake@0.23,-0.17,0.7,0.5,1.3:x_cupcake@2.62,-1.83,0.7,0.5,1.3:x_cupcake@-0.04,-1.61,0.7,0.5,1.3>l:in@4.76,3.78,1,0.24 S2 L S:slide S3 C^-0.4", 3],
      ["Lakritzschleife", "T S2:boost Q S:boost Q- S Lb0.8 S2:spring@0.22,-1.25,3.99,7.6,10.4 U1x2 J1^0.6-1 S2 S:slide C^-0.35", 3],
      ["Tortenschichten", "T S2w3:boost P0.45 S2w3:x_cupcake@0.95,0.63,0.7,0.5,1.3 P0.45 S2w3:x_lolly@1.17,-0.63,0.9,0.12,1.9 P0.45 S2w3:x_cupcake@1.08,0.04,0.7,0.5,1.3 P0.45 A3x3>l S2:boost S:post@0,0,0.2 S:boost C", 3],
      ["Karussell", "T S A5x7:x_lolly@-1.04,-1.96,0.9,0.12,1.9:x_cupcake@-2.67,-2.19,0.7,0.5,1.3:x_lolly@1.49,1.85,0.9,0.12,1.9:x_gum@-0.48,2.43,1.5,0.6,0.8>r:spring@1.77,-6.29,3.78,8.2,11.8 S2 S:spin S L S2 C", 4],
      ["Karamellfluss", "T S2w3 S4w3~r:wind@0,0,1,3.3,3,3.6:x_cupcake@0.2,-1.94,0.7,0.5,1.3:x_lolly@1.4,-1.39,0.9,0.12,1.9 S3w3~l:wind@0,0,3,2.8,3,2.6:in@2.76,-2.18,1,0.24 A3x3>l S2 S:pend C", 4],
      ["Etagere", "T S3 J1^0.7+0.6 S2 L S:in@0.76,0.4,1,0.24 S:post@0,0,0.2 J1^0.7+0.6 S2 R S J1^0.6-1.4 E3x3^-0.4", 4],
      ["Wackelpudding", "T S S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S2 R S:in@0.76,0.28,1,0.24 S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S L S~ S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S H0.5 J1^0.6-1.6 E3x3^-0.5", 4],
      ["Softeis", "T U1.2x2 U1.2x2 S3 R D0.55~r R:spring@0.01,0.15,2.27,7.6,4.1 D0.55~r R D0.55~r R D0.55~r S H0.5 L S2 C^-0.35", 4],
      ["Turbobonbon", "T S:boost Q S U1.4x3 S:spring@-0.51,-0.14,0.36,5.2,13 D1.4x3 S:boost U0.9x2 D0.9x2 Rb0.8 S2 S:slide S E3x3^-0.3", 4],
      ["Zuckerstangen", "T S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12 S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12:in@-2.76,-2.35,3,0.24 A3x3>r S3 S:slide C", 4],
      ["Sahnehang", "T U1.7x3 S:pend S:in@0.76,0.29,1,0.24 L S2~r D2.3x4 S:post@0,0,0.2 S A3x3^-0.29>r S2 C", 4],
      ["Lebkuchenhaus", "T S S:spin S:in@0,0.72,0,0.2,0,0.33 L S S:post@0,0,0.2 R S7 R S S:spin S3 L C", 4],
      ["Schokofluss", "T S3 A5x5:whirl@0,0,3.1,3.0:pond@0,0,0.7,0.7>r:spring@2.03,-0.07,0.41,8.7,7.2 S3 S:pend R S2 J1 E3x3:whirl@0,0,1.1,2.5:cup@0,0", 5]
    ],
    museum: [
      ["Kuppelsaal", "T S2:hop@-0.21,-1.1,0.7,0.70,0.42 A5x5^0.7>r S2 S:slide R S E3x3^-0.4:board@-1.12,-0.56,2.7,0.9,1.7", 2],
      ["Vitrinenlauf", "T S2 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2:spring@-0.5,1.09,0.57,6.3,7.4 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2 R S2 N S2 C^-0.35", 3],
      ["Römisches Katapult", "T S3 L S2 R S2:spring@-0.3,0.72,0.25,5.3,10.8 S:slide S R S2 L S E3x5^-0.4:board@0,4.6,0,2,2", 3],
      ["Geheimtür", "T S2 X1,3 S2 S:spin:in@-0.76,0.47,3,0.24 L S X2,-3,1 S2 L S:slide D1x2 S E3x3^-0.3", 3],
      ["Rollende Exponate", "T S2 D2.6x7w3:x_vase@0.68,-0.26,1,0.36,1.7:x_mummy@-1.82,-4.48,0.9,0.45,2.3:x_mummy@-0.37,-4.57,0.9,0.45,2.3:x_vase@0.24,1.79,1,0.36,1.7:x_mummy@-2.15,5.37,0.9,0.45,2.3 S2w3 A3x3>l:in@-2.47,2.76,0,0.24 S2 S:slide S C", 3],
      ["Meisterwerk", "T S2 S:hop@0,-0.3,0,0.79,0.85 S~ L S2:hop@0.57,-0.82,1.18,0.75,0.42 S:slide R S3 R S2 E3x3^-0.35:board@1.3,1,1,1.2,2:board@-1.2,0.35,3.18,0.9,1.7", 3],
      ["Vasensammlung", "T S A5x7:x_mummy@-2.06,4.91,0.9,0.45,2.3:x_vase@0.98,-1.45,1,0.36,1.7:x_mummy@2.94,-1.75,0.9,0.45,2.3:x_vase@0.41,2.15,1,0.36,1.7:x_vase@-2.37,2.8,1,0.36,1.7>r:spring@1.44,5.99,3.64,3.9,12.8 S2 S:spin S L S2 C", 3],
      ["Alarmanlage", "T S S:slide S S:slide S S:spin:in@0.76,0.4,1,0.24 S S:spin S C", 3],
      ["Erster Stock", "T S3 J1^0.7+0.6 S2 L S:in@-0.76,-0.18,3,0.24 S:press J1^0.7+0.6 S2 L S J1^0.6-1.4 E3x3^-0.4", 4],
      ["Dinomaul", "T S A3x5:x_bust@-0.17,0.23,1,0.4,1.8:x_mummy@1.65,-0.06,0.9,0.45,2.3:in@0,4.75,0,0.26>r S2 U1x2 S:slide S R D1x2 S2 C", 4],
      ["Der große Sprung", "T S2:hop@0,1.55,0,0.52,0.7 L S:press S:spring@0.13,0.43,1.14,4.6,10.2 R S S:slide S2 R S2 L S C^-0.35:board@0,0.95,0,0.9,1.5", 4],
      ["Zwei Flügel", "T S A5x7:block@0,0,0.3,3.2:x_bust@2.4,-1.5,1,0.4,1.8:x_vase@2.2,1.6,1,0.36,1.7:pond@-2.9,0,0.96,2:in@-2.5,6.75,0,0.26>r S2 S:slide S L S2 C", 4],
      ["Bitte nicht berühren", "T S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12 S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12:in@-2.76,-2.28,3,0.24 A3x3>l S3 S:slide C", 4],
      ["Kellergewölbe", "T U1.6x3 S3~l R S R D1.6x2 R:spring@0.47,-0.12,0.54,6.6,7.8 S4 L S N S C", 4],
      ["Dinorücken", "T S2 N3 S:pend L:spring@0.55,0.23,3.29,8.8,6.5 N2 N N2 R S2 C~e", 4],
      ["Hintereingang", "T:in@-0.62,-0.8,2,0.16,1 S2 S:press S L S3:spring@-0.54,2.39,3.62,8,8.6 S:spin L S3 S:press R S:out@0,-0.6,0,6,1 S3 C", 5],
      ["Treppenhaus", "T S2 L U0.5 L U0.5 L:spring@0.22,0.34,2.11,6.9,9.1 U0.5 L U0.5 S:slide S J1^0.6-1 A3x3:x_mummy@-0.04,0.36,0.9,0.45,2.3>r S2 C", 5],
      ["Galerie", "T S4 L S2:in@-0.76,1.02,3,0.24 L U1.6x3 L S2 S~ S N R S J1^0.6-1 A3x3^-0.35>r S C", 6]
    ],
    wueste: [
      ["Wadi", "T S D1.8x3 S:pond@0.5,0,0.45,0.7 U1.8x3 S:spring@0.56,0.59,0.95,8,6.6 R D1.4x3 S:press U1.4x3 C^-0.4", 2],
      ["Dünensprung", "T S S:sand@0,0,0.7,0.6 L S2:in@-0.76,0.63,3,0.24 U1.5x4 J2^0.7-2.3 E5x7^-0.7", 2],
      ["Kaktuslauf", "T S2 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2:spring@-0.59,-1.43,3.45,8.4,7.6 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S2 L S2 S:sand@0,0,0.7,0.6 S2 C^-0.35", 3],
      ["Karawanenweg", "T S4~r R P0.5 R S3~l L P0.5 L S3~r:spring@-0.42,1.84,1.81,7.1,2.5 R P0.5 R S:spin S2 C", 3],
      ["Dünen", "T S W0.27w3 W0.20w3 Sw3:x_obelisk@-1.66,-0.3,0.8,0.45,3:x_obelisk@0.8,-0.28,0.8,0.45,3 W0.25w3 A3x3>R Sw3 H0.6w3 S2w3 E3x3^-0.3", 3],
      ["Pulverfass", "T S A5x5:tnt@2.6,1.23:tnt@2.42,-0.25:tnt@2.5,2.64:tnt@-1.58,-1.31:tnt@-0.12,1.2>l:in@-3.62,4.76,0,0.24 S3 H0.5 L S2 C^-0.35", 3],
      ["Schlangenkorb", "T S A5x5:x_obelisk@1.39,0.34,0.8,0.45,3:x_cactus@0.09,1.97,1.1,0.24,1.6:x_obelisk@-2.04,0.87,0.8,0.45,3>r:in@-4.76,-0.28,3,0.24 S2 L S:gate S3 C^-0.4", 3],
      ["Grabkammer", "T S2 S:spin I3-0.8 S2 R S:boost I2-0.6 S:boost H0.5 S2:boost E3x3^0.3", 3],
      ["Fata Morgana", "T S2 S:hop@0,-0.3,0,0.80,0.85 S~ L S2 S:press R S3 R S2 E3x3^-0.35:board@1.3,1,1,1.2,2", 3],
      ["Pyramidenstufen", "T S2w3 P0.45 S2w3:x_skull@-0.92,-0.12,1.8,0.4,0.4 P0.45 S2w3:x_obelisk@0.78,0.48,0.8,0.45,3:in@2.76,-0.76,1,0.24 P0.45 S2w3:x_skull@-1.83,0.75,1.8,0.4,0.4 P0.45 A3x3>l S2 S:spin S C", 3],
      ["Sandsturm", "T S2w3 S4w3~r:wind@0,0,1,3.1,3,3.6:x_obelisk@1.74,-1.69,0.8,0.45,3:x_cactus@0.14,1.21,1.1,0.24,1.6 S3w3~l:wind@0,0,3,3.3,3,2.6 A3x3>l:in@-2.76,-2.34,3,0.24 S2 H0.5 C", 3],
      ["Canyon", "T U1.4x2 S K4^0.9~ Lb0.8 K3^0.9~:spring@0.32,-2.31,3.99,7.5,7.8 S J2^0.8-1.2 A3x3:x_obelisk@-0.9,0.08,0.8,0.45,3>l S C", 3],
      ["Fluch des Pharao", "T S2 S:spin S S:gate:spring@0.58,0.49,3.98,8.7,4.8 U1x2 S:sand@0,0,0.7,0.6 D1x2 S E3x3^0.25", 4],
      ["Durch die Pyramide", "T S S:gate S:in@0,0.72,0,0.2,0,0.35 R S S:spin L S7 L S S:gate S3 R C", 4],
      ["Rollende Steine", "T S U1.4x4:log@0,0,3.6,0.12,0.5 R S R:spring@0.31,0.17,0.45,7.4,9.9 S~ U1.4x4:log@0,0,3.6,0.13,0.5 L S2 J1^0.6-1.2 S2 C^-0.4", 4],
      ["Treibsand", "T S2w3 S4w3:grav@-0.98,-1.48,1.7,8.15:grav@1.74,2.63,1.7,8.34 S3w3 A3x3>l:spring@0.07,1.55,2.98,4.9,7.5 S S:sand@0,0,0.7,0.6 J2 S C", 5],
      ["Maul der Sphinx", "T S3:in@0,2.75,0,0.3,0,0.33 L S:press S2:spring@-0.1,1.28,1.61,8.8,8.2 R S3 S:spin R S2 J1 S2 E3x3^0.25", 6],
      ["Tempelpfad", "T S3 R S3 R S:spring@0.29,0.34,1.57,8.3,2.8 R U1.6x2 S~ S~ S R S:spin S R D1.6x2 S C~e", 6]
    ],
    tiefsee: [
      ["Walmaul", "T S A3x5:x_reef@1.4,-0.76,0.9,0.6,0.8:x_reef@-1.05,-1.36,0.9,0.6,0.8:in@2,4.75,0,0.26>r S2 U1x2 S:pend S L D1x2 S2 C", 3],
      ["U-Boot", "T S2 S:wind@0,0,2,4,0.9,0.9,0.3 I3-0.8 S2 R S:boost I2-0.6 S:boost S:slide S2 E3x3^0.3", 3],
      ["Haigebiss", "T S S:pend S S:press S S:wind@0,0,2,4,0.9,0.9,0.3 S S:slide S C", 3],
      ["Luftblasen", "T S S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S2 R S:in@0.76,-0.27,1,0.24 S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S L S~ S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S S:pend J1^0.6-1.6 E3x3^-0.5", 3],
      ["Seeschnecke", "T U1.2x2 U1.2x2 S3 L D0.55~l L D0.55~l L:spring@0.06,0.09,2.5,5.1,9.1 D0.55~l L D0.55~l S S:press R S2 C^-0.35", 3],
      ["Seeschlange", "T U1.4x2 S3~l L P0.5 L S2 S:wind@0,0,2,4,0.9,0.9,0.3:hop@0.07,-0.59,1.33,0.84,0.42 S~r R P0.6 R S3 L S C^-0.35:board@0.62,1.08,0.33,0.9,1.7", 3],
      ["Muschelrinne", "T Sw3 K7^1.1w3:x_reef@-0.21,-0.23,0.9,0.6,0.8:x_clam@-0.49,2,1.3,0.7,0.5 Sw3:spring@2.39,0.23,0.59,8,5 A3x3>r S:slide S2 C", 3],
      ["Golfstrom", "T S2w3 S4w3~r:wind@0,0,1,3.2,3,3.6:x_reef@0.01,-0.5,0.9,0.6,0.8:x_reef@-0.37,1.45,0.9,0.6,0.8 S3w3~l:wind@0,0,3,2.7,3,2.6:spring@0.37,-1.53,0.54,8.8,6.7 A3x3>r S2 S:slide C", 3],
      ["Abtauchen", "T U1.7x3 S R S2:in@0.76,-1.45,1,0.24 L D1.7x4 Lb0.8 S2 Rb0.8 S S:press S2 E3x3^-0.3", 4],
      ["Das Wrack", "T U1.6x3 S3~r L S:in@-0.76,-0.26,3,0.24 L D1.6x2 L S4 R S S:slide S C", 4],
      ["Perlenbecken", "T S A3x3^-0.45 S:in@0.76,-0.09,1,0.24 U0.7 A3x3^-0.45>r S:pend J1^0.6-0.7 E5x5^-0.6", 4],
      ["Quallentanz", "T U1.2x2 S A5x5:bump@0.06,1.36:bump@-0.37,-2.03:bump@-1.63,0.73:bump@3.34,-2.23:bump@2.79,-1.33:bump@1.37,-2.81>1:spring@4.12,-3.85,3.9,6.3,10.5 S D1.2x3 A3x3:bump@-0.39,0.5:bump@0.34,-0.08>l S C", 4],
      ["Tiefseegraben", "T U1.7x3 S:slide S L S~r:spring@0.13,0.12,0.27,8.3,8.6 D2.2x4 S:pend S A3x3^-0.29>r S2 C", 4],
      ["Zwei Strömungen", "T S A5x7:block@0,0,0.3,3.2:x_clam@-2.4,-1.5,1.3,0.7,0.5:x_coral@-2.2,1.6,1.2,0.25,1:pond@2.9,0,1.18,2:in@2.5,6.75,0,0.26>l S2 S:pend S R S2 C", 4],
      ["Blasloch", "T S3 L S2:in@-0.76,0.75,3,0.24 R S2 S:press S R S2 L S E3x5^-0.4:board@0,4.6,0,2,2", 4],
      ["Torpedos", "T S2 S:slide S:in@0.76,0.31,1,0.24 F3 A3x3:sand@0,-1.7,1.6,1.1>r S2 L S F3 E5x5^-0.5:sand@0,-3.7,1.6,1", 4],
      ["Mahlstrom", "T S3 A5x5:whirl@0,0,3.1,2.8:pond@0,0,0.7,0.7>l:spring@1.9,0.46,0.44,9,9.4 S3 S:pend R S2 J1 E3x3:whirl@0,0,1.1,2.5:cup@0,0", 5],
      ["Riffhüpfen", "T S J1^0.6-0.3 S~ R S J1^0.6-0.4 S:press L S~ J1^0.6-0.4 S L S2 J1^0.6-0.3 E3x3^-0.4", 6]
    ],
    olymp: [
      ["Styx", "T S D1.8x3 S:pond@-0.5,0,0.45,0.7 U1.8x3 S:in@0.76,0.5,1,0.24 R D1.4x3 S:press U1.4x3 C^-0.4", 2],
      ["Orakel", "T S4~r R P0.5 R S3~l L P0.5 L S3~r R P0.5 R S:gate S2 C", 3],
      ["Goldenes Tor", "T S2 X1,3 S2 S:press L S:spring@-0.24,-0.08,3.42,6.9,12.4 X2,-3,1 S2 L S:pend D1x2 S E3x3^-0.3", 3],
      ["Bogen der Artemis", "T S2 S:hop@0,-0.3,0,0.85,0.85 S~ L S2 S:gate R S3 R S2 E3x3^-0.35:board@1.3,1,1,1.2,2", 3],
      ["Säulensturz", "T U2.4x4 L S:in@-0.76,-0.48,3,0.24 L D2.4x4 E3x5:post@-0.52,1.78:post@0.37,1.95:post@-1.66,2.01:post@-1.5,0.4:post@0.47,-0.36:post@-0.57,-0.33:post@0.54,0.5:cup@0,4", 3],
      ["Zwölf Aufgaben", "T S2:boost S:press S:boost S:press U1x2 S:press D1x2 S:boost E3x3^0.25", 3],
      ["Himmelsleiter", "T S3 J1^0.7+0.6 S2 R S:spring@0.39,0.54,3.47,8.1,6.8 S:pend J1^0.7+0.6 S2 L S J1^0.6-1.4 E3x3^-0.4", 3],
      ["Wagenrennen", "T Sw3 K5^1.0w3:x_godhead@0.38,-3.91,0.8,0.62,2:x_pillar@0.39,-1.67,1,0.3,1.6 Sw3 A3x3>r:in@-2.36,2.76,0,0.24 S:gate S2 C", 3],
      ["Wasserfall", "T U1.7x3 S R S2:in@0.76,-1.4,1,0.24 L D1.7x4 Lb0.8 S2 Rb0.8 S S:gate S2 E3x3^-0.3", 4],
      ["Irrgarten", "T S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12 S3w3:block@-1.5,-1.5,1.3,0.12:block@1.5,1.5,1.3,0.12:in@-2.76,-2.39,3,0.24 A3x3>l S3 S:pend C", 4],
      ["Sisyphos", "T U1.9x3 S:gate:spring@0.55,0.54,3.33,8.5,10.4 S L S~r D1.8x4 S:gate S A3x3^-0.44>r S2 C", 4],
      ["Flug des Ikarus", "T S2w3 U1.4x3w3 J3^0.8-1.2w3 S2w3:x_amphora@0.47,-0.89,1.1,0.3,1.4:x_amphora@-1.8,0.42,1.1,0.3,1.4 A3x3>r:spring@2.2,1.69,0.47,6,6.1 S:pend S L S2 C^-0.35", 4],
      ["Schlucht der Titanen", "T U1.4x2 S:in@-0.76,0.14,3,0.24 K4^0.9~ Lb0.8 K3^0.9~ S J2^0.8-1.2 A3x3:x_pillar@0.09,-0.2,1,0.3,1.6>r S C", 4],
      ["Blick des Zeus", "T U2x4 S:in@0.76,-0.15,1,0.24 L U1x2 S2~ L S:in@0,0.75,0,0.22,1 R~ D1.6x3 S S:gate D1.4x3 S2:out@0,-1,0,6,1 S2 C", 5],
      ["Band des Hermes", "T S3 R S3 R S:spring@0.38,-0.05,1.54,5.5,3.9 R U1.6x2 S~ S~ S R S:gate S R D1.6x2 S C~e", 6],
      ["Wolkenbrücke", "T S3 L S2:in@-0.76,0.5,3,0.24 L U1.6x3 L S2 S~ S S:pend R S J1^0.6-1 A3x3^-0.35>r S C", 6],
      ["Aufstieg zum Olymp", "T S2 L U0.5 L U0.5 L:spring@-0.44,0.31,2.1,8,11.6 U0.5 L U0.5 S:post@-0.4,0:post@0.4,0 S J1^0.6-1 A3x3:x_godhead@0.27,0.13,0.8,0.62,2>r S2 C", 6],
      ["Faden der Ariadne", "T S2 N3 S:pend L:spring@0.47,0.29,3.28,8.5,6.6 N2 S:press N2 R S2 C~e", 6]
    ],
    huepf: [
      ["Flummi", "T U1.2x2 S A5x5:bump@0.82,-2.04:bump@-2.3,0.51:bump@-3.3,0.46:bump@-2.8,3.12:bump@2.79,-3.13:bump@-0.91,0.26>1:spring@1.53,-0.35,3.92,4.8,12.8 S D1.2x3 A3x3:bump@1.37,-0.07:bump@-0.65,0.58>l S C", 2],
      ["Luftbrücke", "T S4 L S2 L S L:spring@0.12,0.54,3.48,7.5,8 U1.6x2 S~ S2 R S:wind@0,0,1,4,0.9,0.9,0.4 D1.6x3 S E3x3^-0.3", 3],
      ["Katapultkissen", "T S3 L S2 R S2:in@0.76,0.83,1,0.24 S:pend S R S2 L S E3x5^-0.4:board@0,4.6,0,2,2", 3],
      ["Luftschlange", "T U1.4x2 S3~l L P0.5 L S2 S:pend:in@0.76,-0.46,1,0.24 S~r R P0.6 R S3 L S C^-0.35", 3],
      ["Hammerwerk", "T S S:pend S H0.6 S:in@-0.76,-0.24,3,0.24 S:wind@0,0,1,4,0.9,0.9,0.4 S S:bump@0,0,0.28 S C", 3],
      ["Hüpfwellen", "T S W0.24w3 W0.24w3 Sw3:x_dancer@0.32,-0.18,0.8,0.28,2.4:x_dancer@-1.78,-0.16,0.8,0.28,2.4:in@-2.76,-0.17,3,0.24 W0.25w3 A3x3>R Sw3 H0.6w3 S2w3 E3x3^-0.3", 3],
      ["Absprung", "T S S:spin R S2:in@0.76,-0.82,1,0.24 U1.6x4 J2^0.9-1.7 E5x7^-0.8", 3],
      ["Kegelhang", "T S2 D2.6x7w3:x_beach@-1.03,-1.94,1.2,0.5,1:x_hoops@-0.77,4.8,1,0.4,1.3:x_dancer@1.43,-2.61,0.8,0.28,2.4:x_dancer@1.56,-4.25,0.8,0.28,2.4:x_beach@-0.62,0.63,1.2,0.5,1:x_dancer@-2.01,-3.61,0.8,0.28,2.4 S2w3 A3x3>l:spring@-2.03,2.28,2.93,3.5,13.3 S2 S:pend S C", 4],
      ["Tobehalle", "T S A5x7:x_dancer@0.11,1.81,0.8,0.28,2.4:x_dancer@3.71,-1.42,0.8,0.28,2.4:x_dancer@3.04,0.94,0.8,0.28,2.4:x_hoops@1.12,-3.58,1,0.4,1.3:x_beach@0.08,-0.8,1.2,0.5,1>l:spring@1.4,3.44,0.23,7.1,7.7 S2 S:wind@0,0,1,4,0.9,0.9,0.4 S R S2 C", 4],
      ["Gebläsehalle", "T S2w3 S4w3~r:wind@0,0,1,3.0,3,3.6:x_hoops@0.75,1.08,1,0.4,1.3:x_hoops@-0.72,-1.8,1,0.4,1.3 S3w3~l:wind@0,0,3,3.2,3,2.6:in@2.76,-2.32,1,0.24 A3x3>r S2 S:pend C", 4],
      ["Riesenrutsche", "T U1.4x2 S L S D0.8x2 Lb0.9 D0.7x2:spring@0.28,-2.55,1.41,5.9,7.4 Rb0.9 D0.7x2 Rb0.9 S2 H0.6 S2 Lb0.8 S E3x3^-0.3", 4],
      ["Sprungturm", "T S A5x5:x_hoops@2.81,-1.53,1,0.4,1.3:x_hoops@1.9,-0.17,1,0.4,1.3:x_hoops@0.11,-1.67,1,0.4,1.3>l:in@-3.91,-4.76,2,0.24 S2 R H0.6 S3 C^-0.4", 4],
      ["Bällebad", "T S A3x3^-0.45 S:in@0.76,0.05,1,0.24 U0.7 A3x3^-0.45>l S:spin J1^0.6-0.7 E5x5^-0.6", 4],
      ["Drehwurm", "T U1.2x2 U1.2x2 S3 R D0.55~r R:spring@0.44,-0.23,2.27,5.4,6.4 D0.55~r R D0.55~r R D0.55~r S S:bump@0,0,0.28 L S2 C^-0.35", 4],
      ["Clownskanone", "T S2 H0.6 L S:in@0.76,-0.17,1,0.24 F3 A5x5:sand@0,-3.7,1.8,1.2:x_beach@0.72,1.7,1.2,0.5,1:x_dancer@2.36,0.47,0.8,0.28,2.4:x_beach@-1,1.04,1.2,0.5,1>r S2 S:pend S C", 4],
      ["Weitsprung", "T S2w3 U1.4x3w3 J2^0.8-1.2w3 S2w3:x_dancer@-0.57,-0.31,0.8,0.28,2.4:x_dancer@1.45,0.15,0.8,0.28,2.4 A3x3>r:spring@-1.91,-2.08,0.55,7.3,4.5 S:bump@0,0,0.28 S L S2 C^-0.35", 4],
      ["Trampolintreppe", "T S S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S2 L S S:pad@0,0.3,4.6,0.88,0.6:spring@0.57,-0.22,0.86,8.4,6.6 P-0.7 S R S~ S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S S:wind@0,0,1,4,0.9,0.9,0.4 J1^0.6-1.6 E3x3^-0.5", 5],
      ["Salto", "T S2:boost Q S:boost Q- S:spring@0.4,-0.33,3.07,8.4,9.7 Lb0.8 S2 U1x2 J1^0.6-1 S2 S:spin C^-0.35", 5]
    ],
    geister: [
      ["Friedhofshang", "T U2.4x4 L S:in@0.76,0.13,1,0.24 L D2.4x4 E3x5:post@1.4,-0.43:post@0.86,2.16:post@-0.55,-0.76:post@-2.2,-2.36:post@-1.93,-0.97:post@1.83,-1.41:post@-1.61,1.61:cup@0,4", 3],
      ["Kürbisschießen", "T S2 S:hop@0,-0.3,0,0.82,0.85 S~ L S2 S:slide R S3 R S2 E3x3^-0.35:board@1.3,1,1,1.2,2", 3],
      ["Andere Seite", "T S2:boost X1,3 S2 S:pend L S:boost X2,-3,1 S2:boost R S:mill@0,0,0.28 D1x2 S E3x3^-0.3", 3],
      ["Hexenbesen", "T S2:hop@0,1.55,0,0.70,0.7 L S:mill@0,0,0.28 R S S:slide S R S L S C^-0.35:board@0,0.95,0,0.9,1.5", 3],
      ["Irrlichterweg", "T S4 L S2 L S:in@-0.76,-0.37,3,0.24 L U1.6x2 S~ S2 R S:slide D1.6x3 S E3x3^-0.3", 3],
      ["Hexenkessel", "T S A3x3^-0.45 S:in@0.76,-0.49,1,0.24 U0.7 A3x3^-0.45>r S:slide@0,0,0.5,0.45 J1^0.6-0.7 E5x5^-0.6", 4],
      ["Höllenfahrt", "T U1.4x2 S R S D0.8x2 Lb0.9 D0.7x2:spring@-0.54,-2.52,1.27,6.3,7.2 Rb0.9 D0.7x2 Rb0.9 S2 S:slide@0,0,0.5,0.45 S2 Lb0.8 S E3x3^-0.3", 4],
      ["Spuk im Flur", "T S2 S:slide S S:mill@0,0,0.28:spring@0.6,0.57,3.92,7.8,6.5 U1x2 S:slide D1x2 S E3x3^0.25", 4],
      ["Verkehrte Welt", "T:in@0.62,-0.8,2,0.16,1 S2 S:slide@0,0,0.5,0.45 S L S3:in@-0.76,-1.74,3,0.24 S:slide L S3 S:slide R S:out@0,-0.6,0,5,1 S3 C", 4],
      ["Gruft", "T S2 S:slide I3-0.8 S2 L S:spring@-0.6,0.55,0.07,8.1,6.5 I2-0.6 S S:slide@0,0,0.5,0.45 S2 E3x3^0.3", 4],
      ["Spukturm", "T U2x4 S:in@0.76,-0.23,1,0.24 L U1x2 S2~ L S:in@0,0.75,0,0.22,1 R~ D1.6x3 S S:pend D1.4x3 S2:out@0,-1,0,6,1 S2 C", 4],
      ["Schlucht der Schatten", "T U1.4x2 S K4^0.9~ Lb0.8 K3^0.9~:spring@0.01,-0.46,4,7.8,10.1 S J2^0.8-1.2 A3x3:x_deadtree@-0.05,0.8,0.8,0.2,2>l S C", 4],
      ["Kürbiskanone", "T S2 S:slide@0,0,0.5,0.45 S:in@-0.76,-0.39,3,0.24 F3 A3x3:sand@0,-1.7,1.6,1.1>l S2 R S F3 E5x5^-0.5:sand@0,-3.7,1.6,1", 5],
      ["Schwebende Inseln", "T S J1^0.6-0.3 S~ R S J1^0.6-0.4 S:pend L S~ J1^0.6-0.4 S L S2 J1^0.6-0.3 E3x3^-0.4", 5],
      ["Geistermaul", "T S3:in@0,2.75,0,0.3,0,0.33 L S:slide S2:spring@-0.27,1.38,1.64,6.1,13 R S3 S:mill@0,0,0.28 R S2 J1 S2 E3x3^0.25", 5],
      ["Seelenfänger", "T S2w3 S4w3:grav@-0.65,-1.45,1.7,5.75:grav@1.08,1.63,1.7,5.14 S3w3 A3x3>r:spring@2.53,0.56,0.94,8.1,6.8 S S:slide J2 S C", 5],
      ["Geisterbahn", "T S3 R S3 R S:spring@-0.18,0.36,1.53,8.3,1.8 R U1.6x2 S~ S~ S R S:slide@0,0,0.5,0.45 S R D1.6x2 S C~e", 6],
      ["Knochenbrücke", "T S3 L S2:in@-0.76,0.6,3,0.24 L U1.6x3 L S2 S~r S S:slide R S J1^0.6-1 A3x3^-0.35>r S C", 6]
    ]
  };

  // ---------- rolled holes ----------
  // what each world likes: [weight, how hard, blocks]
  const TRIAL = new Set(["muehltal"]); // few holes so far: not in a mixed round, never rolled
  const FAIR = new Set(["wiese", "muehltal"]); // worlds without secret ways and things that throw the ball by themselves (Artur, 2026-12-25: first this one, the others when it feels right)
  const COMMON = [[5, 0, "S"], [3, 0, "S2"], [4, 0, "L"], [4, 0, "R"], [2, 0.1, "H"], [2, 0.1, "W"], [2, 0.2, "B0.5"], [2, 0.2, "B-0.5"], [3, 0.1, "U"], [3, 0.1, "D"], [2, 0.3, "U1.2x2"], [3, 0.2, "D1.2x2"], [2, 0.2, "K2^0.7"], [1, 0.4, "K3^0.9"], [2, 0.1, "S P0.7"], [1, 0.2, "M"], [2, 0.1, "S2w3:post@$,0.4"], [2, 0.2, "A3x3>L Sw3"], [2, 0.2, "A3x3>R Sw3"], [2, 0.2, "D1.8x3"], [2, 0.3, "U1.6x3"], [2, 0.2, "S P0.5 S"]];
  const SPECIAL = {
    wiese: [[4, 0.2, "S:mill S"], [4, 0, "Rk S Lk"], [4, 0, "Lk S Rk"], [3, 0, "Zr2"], [3, 0, "Zl2"], [3, 0.1, "A5x5k>0:post@$,-1:post@$,0.6"], [3, 0.2, "A5x5k:disc@0,0,3.4,0.2:post@0,0,0.35>r S"], [2, 0.2, "S2:belt@0,0,0,5,0.9,1.9"], [2, 0.3, "S S2w3:belt@0,0,1,4,0.9,2.9"], [2, 0.3, "A5x5k:fence@0.8,0,3.1,-0.8,0.3>l"], [2, 0.3, "A3x3>l:bump@$,0"], [2, 0.1, "S:sand@0.45,0,0.45,0.6"], [2, 0.6, "Q S"], [1, 0.4, "A3x3^0.5"]],
    pirat: [[4, 0.1, "N"], [3, 0.4, "N2"], [3, 0.2, "F3 A3x3:sand@0,-1.7,1.6,1.1"], [3, 0.3, "A3x5:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1.2,1.1,0.8"], [2, 0.2, "I3-0.6 S"], [2, 0.1, "S:pond@0.55,0,0.42,0.55"], [2, 0.5, "S J1 S"]],
    winter: [[4, 0.1, "S:ice"], [3, 0.1, "A3x3:ice@0,0,3,3"], [3, 0.2, "S:slide S"], [2, 0.4, "S:pend S"], [2, 0.2, "A3x3:bump@$,0,0.4"], [2, 0.1, "W H"], [1, 0.5, "S J1 S"]],
    burg: [[4, 0.1, "S:gate"], [4, 0.2, "S:press S"], [3, 0.3, "S:pend S"], [2, 0.5, "S J1 S"], [2, 0.3, "F3 A3x3>r:sand@0,-1.7,1.6,1.1"], [2, 0.3, "A3x3^0.55"], [2, 0.4, "N2"]],
    weltraum: [[4, 0.1, "S J1 S"], [3, 0.4, "S J2 S"], [4, 0.1, "X2,2 S"], [3, 0.1, "X2,-2 S"], [3, 0.2, "A3x3:bump@$,-0.9:bump@$,0.9"], [2, 0.4, "Q S"], [2, 0.3, "S:spin S"]],
    zucker: [[4, 0.1, "S:pad S2"], [3, 0.2, "A3x3:spin@0,0,1.5,0.16"], [3, 0.1, "A3x3:bump@$,-0.9:bump@$,0.9"], [3, 0.2, "S:boost"], [2, 0.4, "S:boost Q S"], [2, 0.1, "S:post@$2,0 S"], [2, 0.3, "S:slide S"]]
  };
  const JUMPS = [[4, 0.1, "S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S"], [3, 0.2, "J1+0.5 S"], [4, 0.2, "J1^0.6-1 S"], [2, 0.4, "U1.2x2 J1^0.6-1.2 S"], [2, 0.4, "J2^0.8 A3x3"], [3, 0.2, "S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S"], [2, 0.2, "S:tnt@$2,0.2 S"]];
  for (const w of ["wiese", "pirat", "winter", "burg", "weltraum", "zucker"]) SPECIAL[w].push(...JUMPS.map(([n, h, c]) => [n * 0.55, h, c]));
  SPECIAL.museum = [[4, 0.1, "S:press S"], [3, 0.1, "N2"], [3, 0.1, "A3x3:post@$,-1:post@$,0.2:post@$,1.4"], ...JUMPS.map(([n, h, c]) => [n * 1.5, h, c])];
  SPECIAL.wueste = [[3, 0.1, "S:sand@0.4,0,0.5,0.6"], [3, 0.1, "H H0.5"], [3, 0.2, "A3x3:tnt@$,-0.6:tnt@$,0.9"], [2, 0.5, "J3^0.9 A3x3"], ...JUMPS.map(([n, h, c]) => [n * 1.5, h, c])];
  SPECIAL.tiefsee = [[4, 0.1, "S~r:wind@0,0,1,3,1,1 S"], [3, 0.1, "S:wind@0,0,0,4,0.9,0.9"], [3, 0.2, "S:press S"], [2, 0.3, "S:slide S"], [2, 0.3, "A3x3:whirl@0,0,1.4,3:pond@0,0,0.4,0.4"], [2, 0.1, "A3x3:post@$,-1:post@$,0.2:post@$,1.4"], [2, 0.4, "Q S"], ...JUMPS.map(([n, h, c]) => [n * 0.5, h, c])];
  SPECIAL.olymp = [[4, 0.1, "N"], [3, 0.4, "N2"], [3, 0.1, "S P0.5 S"], [3, 0.2, "X2,-2,1 S"], [3, 0.3, "S~l:wind@0,0,3,4,1,1,0.3 S"], [2, 0.2, "A3x3:post@$,-1:post@$,0.6"], [2, 0.4, "D1.8x3"], ...JUMPS.map(([n, h, c]) => [n * 0.8, h, c])];
  SPECIAL.huepf = [[4, 0.1, "S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S"], [4, 0.1, "A3x3:bump@$,-0.9:bump@$,0.9"], [3, 0.2, "S:pend S"], [3, 0.2, "A3x3:spin@0,0,1.5,0.16"], [3, 0.2, "S:wind@0,0,0,8,0.9,0.9 U1.2x2"], [2, 0.3, "S~r:wind@0,0,1,4,1,1,0.3 S"], ...JUMPS.map(([n, h, c]) => [n * 0.5, h, c])];
  SPECIAL.geister = [[4, 0.1, "S:slide S"], [3, 0.2, "S:pend S"], [3, 0.1, "X2,2 S"], [2, 0.1, "X2,-2 S"], [3, 0.1, "A3x3:block@$,-0.8,0.35,0.1:block@$,0.6,0.35,0.1"], [2, 0.2, "S:mill S"], [2, 0.3, "A3x3^-0.45"], ...JUMPS.map(([n, h, c]) => [n * 0.7, h, c])];
  const ENDS = [[4, 0, "C"], [3, 0, "C^-0.35"], [3, 0.1, "E3x3"], [3, 0.1, "E3x3^-0.35"], [1, 0.5, "C^0.22"], [2, 0.6, "E3x3^0.35"]];
  const WORDS = {
    wiese: ["Gänseblümchen", "Maulwurfs", "Heuschrecken", "Kuhfladen", "Bienen", "Traktor"], pirat: ["Papageien", "Schatzkisten", "Säbel", "Kokosnuss", "Kraken", "Enterhaken"],
    winter: ["Eiszapfen", "Pinguin", "Schlitten", "Lawinen", "Bommelmützen", "Rentier"], burg: ["Ritter", "Drachen", "Fackel", "Kerker", "Zugbrücken", "Schwert"],
    weltraum: ["Kometen", "Raketen", "Alien", "Mond", "Laser", "Satelliten"], zucker: ["Lakritz", "Marzipan", "Brause", "Waffel", "Kaugummi", "Streusel"],
    museum: ["Mumien", "Dino", "Vasen", "Wächter", "Gemälde", "Fossilien"], wueste: ["Kaktus", "Pharaonen", "Skorpion", "Kamel", "Sandsturm", "Pyramiden"],
    tiefsee: ["Kraken", "Quallen", "Muschel", "Korallen", "Tiefsee", "Taucher"], olymp: ["Götter", "Säulen", "Blitz", "Wolken", "Lorbeer", "Titanen"],
    huepf: ["Flummi", "Ballon", "Gummi", "Trampolin", "Purzelbaum", "Konfetti"], geister: ["Kürbis", "Hexen", "Geister", "Nebel", "Fledermaus", "Irrlicht"]
  };
  const PLACES = ["pfad", "kurve", "sprint", "schleife", "gasse", "runde", "rennen", "parcours"];

  // hard: 0 (first hole) .. 1 (last hole). A line that crosses itself is thrown away and rolled again (a few microseconds each).
  function roll(world, hard, rnd) {
    rnd = rnd || Math.random;
    const fair = FAIR.has(world), own = fair ? SPECIAL[world].filter((x) => !/:(pad|hop|in|spring|pipe)/.test(x[2])) : SPECIAL[world];
    const pick = (list) => { const l = list.filter((x) => x[1] <= hard + 0.15); let r = rnd() * l.reduce((n, x) => n + x[0], 0); for (const x of l) if ((r -= x[0]) < 0) return x[2]; return l[0][2]; };
    const spots = (s) => s.replace(/\$2/g, () => (rnd() * 0.8 - 0.4).toFixed(1)).replace(/\$/g, () => (rnd() * 2.6 - 1.3).toFixed(1));
    let code = "T S L S C";
    for (let t = 0; t < 400; t++) {
      const want = 3 + Math.round(hard * 4.5 + rnd() * 1.5), parts = rnd() < 0.35 ? ["T", "S"] : ["T"];
      let special = 0, turn = "", high = 0, pipe = !fair && rnd() < 0.12;
      for (let i = 0; i < want; i++) {
        let p = special < 1 && i >= want - 2 || rnd() < 0.42 ? pick(own) : pick(COMMON);
        if (p === parts[parts.length - 1] && p !== "S") p = "S";
        if (p === "L" || p === "R") { if (turn === p && rnd() < 0.6) p = p === "L" ? "R" : "L"; turn = p; if (pipe) { p += p === "L" ? ":pipe@0.3,0.1" : ":pipe@-0.3,0.1"; pipe = false; } else if (rnd() < 0.45) p += "b"; if (rnd() < 0.35) p += " S"; }
        if (p[0] === "U") { if (high > 2) p = p.replace("U", "D"); else high++; }
        if (p[0] === "D") { if (high < 1) p = p.replace("D", "U"); else high--; }
        if (p.length > 3 && !/^[LRUDK]/.test(p)) special++;
        if (/^(S\d?|H|W|[UD](1\.2x2)?|K\d\^0\.\d|M|S:(ice|slide|pend|spin|post@\$2,0)( S)?)$/.test(p) && i && rnd() < 0.18 + hard * 0.3) p = p.replace(/^S\d?(?=:|$| )|^[^S].*$|^S(?=:)/, (x) => x + ["~", "~", "~l", "~r"][Math.floor(rnd() * 4)]);
        else if (/^B/.test(p) && rnd() < 0.5) p += p[1] === "-" ? "~r" : "~l"; // too slow: it slides off the low side
        parts.push(spots(p));
      }
      parts.push(pick(ENDS) + (!/pad|J|hop|F\d/.test(parts[parts.length - 1]) && rnd() < 0.12 + hard * 0.3 ? ["~", "~e"][Math.floor(rnd() * 2)] : ""));
      // most of them have a secret way to the cup: a mouth in the side of a straight lane
      const spots1 = parts.map((p, i) => i).filter((i) => i && i < parts.length * 0.7 && parts[i] === "S" && !/pad|spring|^P-/.test(parts[i - 1]));
      if (!fair && spots1.length && rnd() < 0.85) { const i = spots1[Math.floor(rnd() * spots1.length)], s = rnd() < 0.5 ? 1 : -1; parts[i] = `S:in@${0.76 * s},${(rnd() * 0.8 - 0.4).toFixed(2)},${s > 0 ? 1 : 3},0.24`; }
      const c = parts.join(" "), L = C.compile(c, world);
      const turns = (c.match(/ [LR](?=[ b:~])|>[lr]/g) || []).length; // the further the round, the more corners
      if (L.ok && turns >= Math.min(4, Math.floor(hard * 3.4 + 0.4)) && L.box.x1 - L.box.x0 <= 44 && L.box.z1 - L.box.z0 <= 50) { code = c; break; }
    }
    const L = C.compile(code, world);
    return { w: world, n: WORDS[world][Math.floor(rnd() * WORDS[world].length)] + PLACES[Math.floor(rnd() * PLACES.length)], c: code, p: parOf(L) };
  }

  // a fair par for a rolled hole: its length and what stands in the way (compared with measured holes in test/par.js)
  const WEIGHT = { mill: 0.5, spin: 0.55, slide: 0.35, press: 0.35, pend: 0.35, sand: 0.3, pond: 0.4, gate: 0.4, post: 0.12, bump: 0.12, wall: 0.3, tnt: 0.25, pad: 0.2, wind: 0.2, whirl: 0.2, block: 0.15, log: 0.3, grav: 0.3, belt: 0.15, disc: 0.4, pit: 0.12, fence: 0.2, pegs: 0.4, skull: 0.8, prop: 0.08 };
  const PIECE = { K: 0.2, L: 0.45, R: 0.45, U: 0.1, N: 0.3, J: 0.45, Q: 0.35, F: 0.6, I: 0.2, X: 0.3, B: 0.15, M: 0.2, A: 0.25, W: 0.05, H: 0.05 };
  function parOf(L) {
    let s = 1.3 + L.length / 40;
    for (const p of L.pieces) s += PIECE[p.t] || 0;
    for (const i of L.items) s += WEIGHT[i.k] || 0;
    if (L.cup.c.ty === 6 && L.cup.c.a > 0) s += 0.5;
    s += Math.min(0.9, L.faces.filter((f) => f.bare).length * 0.1);
    return Math.max(2, Math.min(7, Math.round(s)));
  }

  return { WORLDS, BUILT, FAIR, TRIAL, roll, parOf };
});
