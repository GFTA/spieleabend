// Tutorial steps for Minigolf (engine: shared/tutorial.js). Scripted: always the same three easy holes against one computer.
const mouse = matchMedia("(hover:hover) and (pointer:fine)").matches; // with a mouse it plays like a third person game
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], "wiese", 3, 0, 1, 0],
  arrange: (S, G) => { // the first hole is always the plain straight one
    if (S.holes) S.holes[0] = { w: "wiese", n: "Zum Warmwerden", c: "T S2 C", p: 2 };
    if (S.holes) { const L = MinigolfCourse.compile("T S2 C", "wiese"); for (const p of S.players) p.at = [L.tee.x, L.tee.y + MinigolfCourse.R, L.tee.z]; }
  },
  steps: [
    { title: "Minigolf in einer Minute", text: "Bring deinen Ball mit möglichst <b>wenigen Schlägen</b> ins Loch. Gleich startet eine Übungsrunde gegen einen Computer-Gegner." },
    { target: "#table", text: mouse ? "Das ist die <b>Bahn</b>. Klick gleich ins Bild, dann drehst du mit der <b>Maus</b> die Kamera um den Ball. Das Mausrad zoomt, <b>Esc</b> gibt die Maus wieder frei." : "Das ist die <b>Bahn</b>. Neben dem Ball ziehen dreht die Kamera, zwei Finger zoomen." },
    { target: "#viewBtn", text: "Hier siehst du die <b>ganze Bahn</b> von oben. Noch einmal tippen bringt dich zurück zum Ball." },
    {
      target: ($) => $("#dock.myturn") ? $("#table") : null, wait: { until: ($) => !$("#dock.myturn") }, idle: "Gleich geht es los …",
      text: mouse ? "<b>Schlag ab!</b> Ins Bild klicken, dann die linke Taste halten, die Maus <b>nach vorne</b> schieben und loslassen. Der Ball fliegt immer geradeaus." : "<b>Schlag ab!</b> Setz den Finger auf den Ball, zieh nach hinten und lass los. Je weiter, desto fester."
    },
    { target: "#plates", text: "Alle spielen <b>gleichzeitig</b>. Hier stehen Schläge und Abstand zum Par. Tippe auf einen Spieler, um seinem Ball zuzusehen." },
    { target: "#roundInfo", text: "<b>Par</b> ist die Zahl der Schläge, die eine gute Runde braucht. Fällt der Ball von der Bahn, liegt er wieder am alten Platz, der Schlag zählt aber." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Und noch ein Tipp: Fast jede Bahn hat einen Weg zum <b>Hole-in-one</b>. Such die richtige Bande, die passende Kraft oder den richtigen Moment. Viel Spaß!" }
  ]
});
