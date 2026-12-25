// Minigolf: the twelve worlds with their built holes, and the generator for rolled ones. Both write the same building blocks (course.js).
// Pars are measured, not guessed: scripts in test/par.js let the strong computer play every hole.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./course.js"));
  else root.MinigolfHoles = factory(root.MinigolfCourse);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  const WORLDS = {
    wiese: "Mühlenwiese", pirat: "Piratenbucht", winter: "Winterwald", burg: "Drachenburg", weltraum: "Weltraum", zucker: "Zuckerland", museum: "Museum", wueste: "Wüste",
    tiefsee: "Tiefsee", olymp: "Olymp", huepf: "Hüpfburg", geister: "Geisterwald"
  };

  // [name, blocks, par], 18 per world, easy ones first (sorted by how many strokes the computer needs, test/par.js)
  const BUILT = {
    wiese: [
      ["Maulwurfshügel", "T H R S C^-0.35", 2],
      ["Zum Warmwerden", "T S C", 2],
      ["Um die Ecke", "T S Lb C", 2],
      ["Heuballen", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 Lb S~ R C^-0.35", 2],
      ["Kuhweide", "T A3x3>l:bump@-0.7,-0.3:bump@0.8,0.5 C", 2],
      ["Alte Mühle", "T S:mill L S R C", 2],
      ["Traktorspur", "T K2^0.7 R K2^0.7 L C", 2],
      ["Bachlauf", "T S:pond@-0.55,0,0.42,0.6 R S:pond@0.55,0,0.42,0.6 L C", 2],
      ["Schneckenhaus", "T U1 R S~r R D1~r R R C", 3],
      ["Hügelkette", "T H L H0.5 R C", 3],
      ["Froschteich", "T L A3x3>r:pond@0,0,0.9,0.8 S C", 3],
      ["Mühlenberg", "T U1 S:mill R D1x2~ L C", 3],
      ["Zwei Mühlen", "T S:mill L:pipe@0.3,0.1 U~ S:mill@0,0,0.26 R D E3x3~e", 3],
      ["Heuboden", "T J1+0.5 L S~ L P0.5 S C", 3],
      ["Auf die Alm", "T U1.2x2 Lb S Lb D1.2x2~ C", 3],
      ["Bienenstock", "T S Lb A3x5>r:bump@0,-2.4:bump@-0.9,-0.6:bump@0.9,-0.6:bump@0,1.2 S~ C", 3],
      ["Looping auf dem Land", "T S Q Rb W~ L J1^0.6-0.8 S R E3x3", 5],
      ["Erntefest", "T S:mill@0,0,0.28 Rb U1.2x2 J1^0.6-1 S L S E3x3^0.3", 5]
    ],
    pirat: [
      ["Strandspaziergang", "T S~r:sand@0.5,0,0.45,0.7 C", 2],
      ["Fässer an Deck", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 Rb S:tnt@0.4,0 L C^-0.35", 2],
      ["Über die Planke", "T N L C", 2],
      ["Säbelrasseln", "T S:spin L S C", 2],
      ["Ankerplatz", "T S:pend R S~ C", 2],
      ["Muschelbucht", "T Lb S~r:pond@-0.55,0,0.42,0.55 R C", 2],
      ["Schatzinsel", "T L S E3x3:post@-0.9,-0.6:post@0.9,-0.6:post@0,0.6:cup@0,2", 2],
      ["Schwerer Seegang", "T B0.5~l L B-0.5~r R C", 2],
      ["Vom Krähennest", "T U1.4x2 Rb J1^0.6-1.4 S~ S L C^-0.35", 2],
      ["Unter Deck", "T U1 S~r R P0.8 R S L C", 3],
      ["Zwei Planken", "T N L N R S C~", 3],
      ["Klar zum Feuern", "T F2 A3x3>r:sand@0,-1.7,1.6,1.1 L C~e", 3],
      ["Papageienschaukel", "T S:slide L N2 C~", 3],
      ["Sog der Sirenen", "T L A3x5>r:whirl@0,0,1.8,3:pond@0,0,0.5,0.5 S~ C", 3],
      ["Haifischbecken", "T R A3x5>l:pond@-1.2,-1.8,1.1,0.8:pond@1.2,1,1.1,0.8 S~ L C", 4],
      ["Breitseite", "T S L F2 A3x3>l:sand@0,-1.7,1.6,1.1 S~ C", 4],
      ["Kaperfahrt", "T U1x2 J2^0.8-1 A3x3>l:pond@0,1.9,0.8,0.4 S:spin R C~e", 5],
      ["Kapitänsprüfung", "T S:spin J1 Rb U1x2 F2 A3x3>r:sand@0,-1.7,1.6,1.1 L~ D1x2 E3x3^-0.3~", 5]
    ],
    winter: [
      ["Erster Schnee", "T S:ice C", 2],
      ["Zugefrorener See", "T S R S:ice C~e", 2],
      ["Eisbrücke", "T S N2 L S:ice C", 2],
      ["Schneemann", "T A3x3>l:bump@0,0,0.45 S C", 2],
      ["Schneeballschlacht", "T A3x3>r:bump@-0.6,-0.6:bump@0.7,0.2 S C", 2],
      ["Rodelhang", "T U1.4x2 Lb D1.4x3 Rb C", 2],
      ["Schlittenfahrt", "T U1.2x2 R D1.2x3 L C~e", 2],
      ["Halfpipe", "T K3^0.9 L K2^0.9 R C", 2],
      ["Buckelpiste", "T W~ L H R W C^-0.3", 2],
      ["Bobbahn", "T U0.8 K3^0.8 Rb0.7 K2^0.8 Lb0.7 D0.8 C", 2],
      ["Iglu", "T S R S E3x3^0.3", 2],
      ["Spiegelglatt", "T R A3x5>l:ice@0,-0.5,2.9,2.2:post@-1,-1.5:post@1,0:post@-0.6,1.8 S C", 3],
      ["Lawine", "T U1.8x2 Lb0.7 S~ D1.8x3 R S C", 3],
      ["Gipfelsturm", "T U1.2x2 L U1x2 R S~:pend Lb D2.2x3 R E3x3^-0.3", 3],
      ["Pinguinparade", "T R S~:slide L S~:slide@0,0,0.55,0.4 C", 3],
      ["Eisschollen", "T J1 S~:ice R J1 S:ice L J1 S C^-0.35", 4],
      ["Schneesturm", "T U1 S~:wind@0,0,1,3,1,1,0.3 L S:slide J1^0.6-1 S R S:ice C", 4],
      ["Skischanze", "T U1.4x2 J2^0.8-1.6 A3x3>l S~ C", 4]
    ],
    burg: [
      ["Schmales Tor", "T S:gate C", 2],
      ["Zugbrücke", "T S N L S C", 2],
      ["Über die Mauer", "T:hop@0.5,0.1,1 S~l R~ R S C^-0.35", 2],
      ["Fallgitter", "T S:press L C", 2],
      ["Ritterschlag", "T S:pend L S:press C", 2],
      ["Thronsaal", "T A3x5>r:post@-0.9,-2:post@0.9,-2:post@-0.9,0:post@0.9,0:post@-0.9,2:post@0.9,2 S C", 2],
      ["Lavaspalt", "T S J1 S~ R S:gate C", 2],
      ["Geheimgang", "T S L:pipe@0.3,0.1 S R S~ R C", 3],
      ["Zinnen", "T U1 S~ R S~ R D1 S C", 3],
      ["Wendeltreppe", "T U1.2 R S~r R P0.4 S~r R P0.4 R P0.4 C", 3],
      ["Drachenhort", "T R A3x3^0.5~l L S C", 3],
      ["Folterkammer", "T S:press R S:pend S L S:spin C", 3],
      ["Drachenrutsche", "T U1.6x2 L D1.6x3 Rb S~ C", 3],
      ["Belagerung", "T L F3 A3x3>r:sand@0,-1.7,1.6,1.1 S:gate L C~e", 4],
      ["Wehrgang", "T U1x2 S~ L S:press P1 R~ S C", 4],
      ["Katapult", "T S R F3 A3x3>l:sand@0,-1.7,1.6,1.1 S:gate R S:press C", 4],
      ["Feuerprobe", "T U1.2x2 R J2^0.8-0.8 A3x3>l:spin@0,0,1.2,0.2 S:gate C", 5],
      ["Drachenturm", "T U R S:press U S~ R:pipe@-0.3,0.1 J1^0.6-0.7 S L S:pend P0.7 R E3x3^0.3", 5]
    ],
    weltraum: [
      ["Krater", "T E3x3^-0.5~", 2],
      ["Startrampe", "T J1 S~ L C", 2],
      ["Umlaufbahn", "T S L J1 E3x3:whirl@0,0,1.2,2.5:cup@0,0", 2],
      ["Wurmloch", "T X2,2 Rb S C", 2],
      ["Parallelwelt", "T X1,2 L X1,-2 C", 2],
      ["Sternschnuppe", "T U1x2 R D1x2~ C", 2],
      ["Andockmanöver", "T J2 S L S:gate C", 2],
      ["Asteroidenfeld", "T A3x5>r~l:bump@-1,-2.4:bump@1,-0.6:bump@-0.6,1.2 S C", 2],
      ["Schwarzes Loch", "T X3,-2,1 D1x2~ Lb S~ X1,0 R E3x3^-0.5~", 3],
      ["Schwerelos", "T J2 S R J1^0.6-1 S C^-0.35", 3],
      ["Sonnenwind", "T S~:wind@0,0,1,2.6,1,1 R J1 S~:wind@0,0,3,2.6,1,1,0.3 L C", 3],
      ["Doppelter Looping", "T S Q S Q- Rb S~ L C", 3],
      ["Kometenbahn", "T K3^0.9~ Rb0.7 D1.2x2 J1^0.7 S C^-0.35", 3],
      ["Zwillingsmonde", "T A3x5>r:bump@0,-1.4,0.4:bump@0,1.2,0.4 S~ C", 3],
      ["Zeitschleife", "T S Q Rb S Q- L C", 3],
      ["Raumstation", "T U1x2 X1,2,-1 S~ R J2^0.6 S C", 4],
      ["Galaxie", "T J1^0.6+0.5 S L X2,2,-0.5 S:spin R J2 E3x3^-0.4", 4],
      ["Milchstraße", "T J2 S X2,3,1 Q R S~ L J1^0.6-1 S~ R E3x3^-0.3", 5]
    ],
    zucker: [
      ["Zuckerguss", "T:hop@-0.5,0.1,3 L L C^-0.35", 2],
      ["Wackelpudding", "T S:pad@0,0.3,4.6,0.88,0.6 P-0.6 S C", 2],
      ["Zuckerwatte", "T U1x2 Lb D1x2 Rb C", 2],
      ["Zuckerstangen", "T S:post@-0.5,0:post@0.5,0 L S:post C", 2],
      ["Lutscherwald", "T A3x3>l:post@-0.8,-0.9:post@0.6,-0.5:post@-0.3,0.5:post@1,1 S C", 2],
      ["Karussell", "T A3x3>r~l:spin@0,0,1.5,0.16 S C", 2],
      ["Brausepulver", "T S:boost U1.4x2 R S D1.4x2 C", 2],
      ["Kaugummi", "T S:slide L S:slide R C^0.22", 2],
      ["Tortenschichten", "T S~r R~ P0.5 R S L C", 2],
      ["Sahnehaube", "T U1 L S~l L D1~l L L C", 3],
      ["Naschkatze", "T S:spin R H L W C", 3],
      ["Schokofluss", "T L A3x5>r:pond@-1.7,0,1.5,0.7 S~ L D1x2 C", 3],
      ["Marshmallow", "T S:pad@0,0.3,4.6,0.88,0.6 P-0.7 L J1^0.5-0.7 S R C", 3],
      ["Turbobonbon", "T S:boost Q Lb U1x2~ R D1x2 C", 3],
      ["Karamellkatapult", "T S F2 A3x3>r:sand@0,-1.7,1.6,1.1 S:boost U1.2x2 L C~e", 3],
      ["Götterspeise", "T A3x3^-0.4>r S~ L A3x3^0.4>l C", 4],
      ["Schokobrunnen", "T S E3x5:pond@-1.4,-1.6,1.5,0.5:pond@1.4,1.2,1.5,0.5:cup@0,4", 4],
      ["Zuckerschock", "T S:boost J2 A3x3>l:spin@0,0,1.4,0.2 W Rb~ I2-0.8 L E3x3^0.3", 5]
    ],
    museum: [
      ["Eingangshalle", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 C", 2],
      ["Dinorücken", "T N2 L C", 2],
      ["Erster Stock", "T J1+0.5 S R C", 2],
      ["Garderobe", "T L S:post R C", 2],
      ["Rolltreppe", "T S U1.4x2:wind@0,0,0,5,0.9,1.8 L S D1 C", 2],
      ["Skulpturengarten", "T A3x5>r:post@-0.9,-2.2:post@0.5,-1.4:post@-0.4,0:post@1.1,0.8:post@-1,1.8 S C", 2],
      ["Alarmanlage", "T S:press R S:spin L C", 3],
      ["Saurierschwanz", "T N L N2 C", 3],
      ["Galerie", "T U1.4x2 L S~l L P0.7 S~l L P0.7 C", 3],
      ["Vasensammlung", "T R A3x3>l:post@-0.9,-1:post@0.9,-1:post@0,0.2:post@-1.1,1.4 S C", 3],
      ["Kuppelsaal", "T A3x3^0.5>l S~ L C", 3],
      ["Vitrinenhüpfer", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 Lb S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S C", 3],
      ["Dachboden", "T J1+0.4 S L J1+0.4 S C", 3],
      ["Der große Sprung", "T U1.2x2 J2^0.8-1.2 A3x3>r S~ L C", 4],
      ["Mumiengang", "T S:press Lb S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 R S~ C", 4],
      ["Nachts im Museum", "T J1+0.5 S R:pipe@-0.3,0.1 J1^0.8 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 L S:press R N E3x3", 4],
      ["Meisterdieb", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 L J1^0.6-0.8 S R S:press C", 4],
      ["Schatzkammer", "T U1.2x2 L J2^0.8-1.2 A3x3>r:post@-0.6,0.4:post@0.7,0.6 S:gate R C", 5]
    ],
    wueste: [
      ["Kaktusreihe", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S~ L C", 2],
      ["Über die Pyramide", "T U1.8x2 S~ D1.8x2~ Lb C^-0.35", 2],
      ["Dünenhüpfer", "T H H0.5 C", 2],
      ["Treibsand", "T A3x3>r:sand@0,0,1.2,0.9 S C", 2],
      ["Sandsturm", "T S2~:wind@0,0,1,3,1,1.4,0.3 R S~:wind@0,0,3,3,1,1,0.3 L C", 2],
      ["Grabkammer", "T S:gate L S:press R C", 2],
      ["Oase", "T A3x3>r:hop@0,-2.4,0,0.62,0.85:pond@0,-0.4,1.4,1 S C", 2],
      ["Karawane", "T H R H C", 2],
      ["Sandrinne", "T U1 K3^0.9~ Lb0.7 D1x2 W~ Rb S C", 2],
      ["Sprengmeister", "T S:tnt@0.4,0.2 L A3x3>r:tnt@-0.6,-0.5:tnt@0.7,0.5 C", 3],
      ["Wadi", "T K3^0.9 L J1 S C", 3],
      ["Pyramidenstufen", "T J1+0.4 S L J1+0.4 S C", 3],
      ["Canyon", "T U1x2 J2^0.8-1 A3x3>l S~ R C^-0.35", 3],
      ["Pulverfass", "T R A3x3>l:tnt@-0.8,-0.4:tnt@0.8,-0.4:tnt@0,1.3 S~ C", 3],
      ["Fluch des Pharao", "T S:press J1^0.7+0.5 S Lb S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 R~ S L E3x3^-0.35", 3],
      ["Kamelrennen", "T S:boost H L H0.5 S~ C", 3],
      ["Tempel der Sonne", "T U1x2 L U1x2 J1^0.6-1.6 S R C", 4],
      ["Goldgräber", "T J1+0.4 S R J2^0.8-0.4 A3x3>l:tnt@0,0.8 S~ R C^-0.3", 5]
    ],
    tiefsee: [
      ["Seitenströmung", "T S2~r:wind@0,0,1,3,1,1.4 L C", 2],
      ["Abtauchen", "T S D0.8x2 L C", 2],
      ["Ebbe und Flut", "T S:wind@0,0,2,5,0.9,0.9,0.3 R S:wind@0,0,0,4,0.9,0.9,0.3 L C", 2],
      ["Haigebiss", "T S:press L S C", 2],
      ["Korallenriff", "T A3x3>r:post@-0.8,-0.6,0.2:post@0.7,-0.2,0.2:post@-0.2,0.9,0.2 S C", 2],
      ["Fischschwarm", "T S:slide R S:slide@0,0,0.55,0.4 L C", 2],
      ["Aufstieg", "T U1.6x2:wind@0,0,0,8,0.9,1.9 R D0.8 S C~e", 2],
      ["Quallentanz", "T A3x5>l:bump@-0.8,-2:bump@0.8,-1:bump@-0.6,0.4:bump@0.9,1.6 S C", 2],
      ["Seeschlange", "T Lb W Rb0.6 W L C", 2],
      ["Das Wrack", "T S~r R~ P0.6 R S L P0.6 C", 3],
      ["Golfstrom", "T U1 K3^0.8~:wind@0,0,0,4,0.9,2.6 Rb0.7 D1x2 S C~e", 3],
      ["Gegenströmung", "T U1x2 S:wind@0,0,2,5,0.9,0.9,0.3 L J1^0.6-1 S R C^-0.35", 3],
      ["Mahlstrom", "T S L E3x5:whirl@0,-0.6,1.9,3:pond@0,-0.6,0.5,0.5:cup@0,4", 3],
      ["Versunkener Schatz", "T S~l L~ P0.6 S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 R C^-0.35", 3],
      ["Riffkante", "T U1 S~r:wind@0,0,1,3,1,1 L S J1^0.6-1 S R C", 3],
      ["Reich des Kraken", "T S:boost Q R S:press S J1^0.6-1 S L S:wind@0,0,1,3,1,1 E3x3:whirl@0,0,1.2,3:cup@0,0", 4],
      ["Bermudadreieck", "T S L A3x3>l:whirl@0,0,1.4,3:pond@0,0,0.4,0.4 S J1^0.6-0.6 S L C", 4],
      ["Tiefseegraben", "T L D1.4x3 J2^0.8-1 A3x3>r S~ C", 4]
    ],
    olymp: [
      ["Tempelstufen", "T S P0.5 S P0.5 L C", 2],
      ["Lorbeerkranz", "T S~ L J1^0.5-0.4 E3x3:whirl@0,0,1.1,2.5:cup@0,0", 2],
      ["Goldenes Tor", "T S X2,-3,1 S~ R D1x2 C", 2],
      ["Wolkenbrücke", "T S N2 R C~", 2],
      ["Blick der Medusa", "T S:press R S:slide L C", 2],
      ["Pegasus", "T J1^0.6 S R S~ C", 2],
      ["Eilpost des Hermes", "T S:boost U1.4x2 L S~ D1.4x2 R C", 2],
      ["Sisyphos", "T S U1.8x2 L S C^0.22", 2],
      ["Wasserfall", "T U1x2 L S D1.8x3 R C~e", 3],
      ["Säulenhalle", "T A3x5>l:post@-1,-2.4:post@1,-2.4:post@0,-0.8:post@-1,0.8:post@1,0.8 S C", 3],
      ["Orakel", "T L U1 S~l L P0.5 S~l L P0.5 S C", 3],
      ["Himmelsleiter", "T J1+0.4 S L J1+0.4 S R C", 3],
      ["Trojanisches Pferd", "T S:gate L U1x2 R J1^0.6-1 S C", 3],
      ["Flug des Ikarus", "T U1.2x2 J3^0.9-1.6 A3x3>r:sand@0,0.4,1,0.8 S C", 3],
      ["Zorn des Zeus", "T U1x2 S~r:wind@0,0,1,4,1,1,0.3 L S~l:wind@0,0,3,4,1,1,0.3 J1^0.6-1 S R C^-0.35", 4],
      ["Irrgarten", "T E3x5:block@-0.8,-1.8,2.2,0.1:block@0.8,1.6,2.2,0.1:hop@-1.6,-2.5,0,0.7,0.6:cup@0,4", 4],
      ["Zwölf Aufgaben", "T U1x2 S:spin L J2^0.8-0.8 S R S:pend E3x3", 4],
      ["Gipfel der Götter", "T U1x2 R S:pend U1x2 R J2^0.8+0.3 S R E3x3^0.3", 5]
    ],
    huepf: [
      ["Flummi", "T A3x3>r S C", 2],
      ["Hammerwerk", "T S:pend L S:pend@0,0,0.8,0.45 R C", 2],
      ["Kegelbahn", "T S L E3x3:post@0,-1.2:post@-0.5,-0.4:post@0.5,-0.4:post@-1,0.4:post@0,0.4:post@1,0.4", 2],
      ["Flipper", "T U0.8x2 L E3x5:bump@-1,-2.5:bump@1,-2.5:bump@0,-1:bump@-1.1,0.6:bump@1.1,0.6:cup@0,2", 2],
      ["Windkanal", "T S:wind@0,0,0,9,0.9,0.9 U1.6x2 R S~ D1.6x3 L C", 2],
      ["Bällebad", "T L E3x3:bump@-1,-1.2:bump@1,-1.2:bump@0,-0.2:bump@-1,0.8:bump@1,0.8:cup@0,2", 3],
      ["Rutschenparadies", "T U1.4x2 Lb S Lb D1.4x3 K2^0.8 C", 3],
      ["Luftschloss", "T U1 L S~ L D1 S C", 3],
      ["Doppelwippe", "T H0.6 L H0.6 R C", 3],
      ["Drehwurm", "T A3x3>l:spin@0,0,1.5,0.2 S R A3x3:spin@0,0,1.5,0.16 C", 3],
      ["Trampolintreppe", "T S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S L S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S C", 3],
      ["Hindernislauf", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 R S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 S C", 3],
      ["Doppeldreher", "T S Q Rb S:spin L C~e", 3],
      ["Kissenschlacht", "T L A3x5>r:block@-1.4,-1.6,1.2,0.12:block@1.4,0.6,1.2,0.12:bump@0,-0.6 S C", 3],
      ["Gebläsehalle", "T S~:wind@0,0,1,4,1,1,0.3 J1^0.6-0.5 S~:wind@0,0,3,4,1,1,0.3 L S:pend C", 4],
      ["Salto", "T S:boost Q L S:pad@0,0.3,4.6,0.88,0.6 P-0.7 S:pend R S J1^0.6-0.7 S E3x3^0.3", 4],
      ["Sprungkissen", "T S:pad@0,0.3,4.6,0.88,0.6 P-0.7 L J1^0.5-0.7 S C", 4],
      ["Große Pause", "T S:wind@0,0,0,9,0.9,0.9 U1.2x2 J1^0.7-1.2 A3x3>l:bump@-0.6,0.6 S:pend R S E3x3^0.22", 4]
    ],
    geister: [
      ["Kürbisfeld", "T S:hop@0,-0.55,0,0.7,0.85:wall@0,0.55 L S C^-0.35", 2],
      ["Moorloch", "T A3x3>r:sand@0,0,1.3,1.1 S L C", 2],
      ["Spuk im Flur", "T S:slide S R S:slide@0,0,0.55,0.42 C", 2],
      ["Geisterstunde", "T S:press L S:pend R C", 2],
      ["Geisterbahn", "T U1x2 L S:slide D1x2 R C", 2],
      ["Knochenbrücke", "T S N L N C", 2],
      ["Falltür", "T S P0.8 L S~ P0.6 R C", 2],
      ["Friedhof", "T A3x3>l:block@-1.2,-0.9,0.35,0.1:block@0.2,-0.4,0.35,0.1:block@1.4,0.2,0.35,0.1:block@-0.7,0.8,0.35,0.1 S C", 2],
      ["Spiegelkabinett", "T X1,2 R X1,-2 L C", 2],
      ["Andere Seite", "T S X1,3 S~ L S X1,-2 C", 3],
      ["Tentakel", "T S:pend S~r R~ P0.6 R S:pend@0,0,0.8,0.45 C", 3],
      ["Hexenkessel", "T U0.8x2 R~ J1^0.6-0.5 E3x3^-0.4:whirl@0,0,1.2,2.5", 3],
      ["Verfluchte Mühle", "T S:mill@0,0,0.3 Lb0.7 W~ R S:mill@0,0,0.24 S C^-0.35", 3],
      ["Meteorkrater", "T U1.2x2 J1^0.6-1 A5x5^-0.5>l S~ C", 3],
      ["Unterwelt", "T U1.2x2 L J1^0.6-1.2 S:mill S R X1,1,-0.5 E3x3^-0.35", 4],
      ["Hexenbesen", "T U1.2x2 J2^0.8-1.2 A3x3>l:spin@0,0,1.3,0.2 S~ C", 4],
      ["Schwebende Inseln", "T J1^0.5-0.4 S~ L J1^0.5-0.4 S~ R J1^0.5-0.4 C^-0.3", 4],
      ["Herz der Finsternis", "T S X2,-2,1.2 S:spin R~ J1^0.6-1 S L S:slide S~ R E3x3^-0.3:whirl@0,0,1.2,2.5", 4]
    ]
  };

  // ---------- rolled holes ----------
  // what each world likes: [weight, how hard, blocks]
  const COMMON = [[5, 0, "S"], [3, 0, "S2"], [4, 0, "L"], [4, 0, "R"], [2, 0.1, "H"], [2, 0.1, "W"], [2, 0.2, "B0.5"], [2, 0.2, "B-0.5"], [3, 0.1, "U"], [3, 0.1, "D"], [2, 0.3, "U1.2x2"], [3, 0.2, "D1.2x2"], [2, 0.2, "K2^0.7"], [1, 0.4, "K3^0.9"], [2, 0.1, "S P0.7"], [1, 0.2, "M"], [2, 0.1, "S2w3:post@$,0.4"], [2, 0.2, "A3x3>L Sw3"], [2, 0.2, "A3x3>R Sw3"], [2, 0.2, "D1.8x3"], [2, 0.3, "U1.6x3"], [2, 0.2, "S P0.5 S"]];
  const SPECIAL = {
    wiese: [[4, 0.2, "S:mill S"], [3, 0.1, "A3x3:post@$,-1:post@$,0.6"], [2, 0.3, "A3x3>l:bump@$,0"], [2, 0.1, "S:sand@0.45,0,0.45,0.6"], [2, 0.6, "Q S"], [1, 0.4, "A3x3^0.5"]],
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
    const pick = (list) => { const l = list.filter((x) => x[1] <= hard + 0.15); let r = rnd() * l.reduce((n, x) => n + x[0], 0); for (const x of l) if ((r -= x[0]) < 0) return x[2]; return l[0][2]; };
    const spots = (s) => s.replace(/\$2/g, () => (rnd() * 0.8 - 0.4).toFixed(1)).replace(/\$/g, () => (rnd() * 2.6 - 1.3).toFixed(1));
    let code = "T S L S C";
    for (let t = 0; t < 400; t++) {
      const want = 3 + Math.round(hard * 4.5 + rnd() * 1.5), parts = rnd() < 0.35 ? ["T", "S"] : ["T"];
      let special = 0, turn = "", high = 0, pipe = rnd() < 0.12;
      for (let i = 0; i < want; i++) {
        let p = special < 1 && i >= want - 2 || rnd() < 0.42 ? pick(SPECIAL[world]) : pick(COMMON);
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
      if (spots1.length && rnd() < 0.85) { const i = spots1[Math.floor(rnd() * spots1.length)], s = rnd() < 0.5 ? 1 : -1; parts[i] = `S:in@${0.76 * s},${(rnd() * 0.8 - 0.4).toFixed(2)},${s > 0 ? 1 : 3},0.24`; }
      const c = parts.join(" "), L = C.compile(c, world);
      const turns = (c.match(/ [LR](?=[ b:~])|>[lr]/g) || []).length; // the further the round, the more corners
      if (L.ok && turns >= Math.min(4, Math.floor(hard * 3.4 + 0.4)) && L.box.x1 - L.box.x0 <= 44 && L.box.z1 - L.box.z0 <= 50) { code = c; break; }
    }
    const L = C.compile(code, world);
    return { w: world, n: WORDS[world][Math.floor(rnd() * WORDS[world].length)] + PLACES[Math.floor(rnd() * PLACES.length)], c: code, p: parOf(L) };
  }

  // a fair par for a rolled hole: its length and what stands in the way (compared with measured holes in test/par.js)
  const WEIGHT = { mill: 0.5, spin: 0.55, slide: 0.35, press: 0.35, pend: 0.35, sand: 0.3, pond: 0.4, gate: 0.4, post: 0.12, bump: 0.12, wall: 0.3, tnt: 0.25, pad: 0.2, wind: 0.2, whirl: 0.2, block: 0.15, log: 0.3, grav: 0.3, prop: 0.08 };
  const PIECE = { K: 0.2, L: 0.45, R: 0.45, U: 0.1, N: 0.3, J: 0.45, Q: 0.35, F: 0.6, I: 0.2, X: 0.3, B: 0.15, M: 0.2, A: 0.25, W: 0.05, H: 0.05 };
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
