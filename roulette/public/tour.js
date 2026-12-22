// Tutorial steps for Roulette (engine: shared/tutorial.js)
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], { spins: 5, bank: 1000, time: 60 }],
  steps: [
    { title: "Roulette in einer Minute", text: "Alle setzen gleichzeitig <b>Spielchips</b> auf den Tisch, dann dreht sich der Kessel. Wer nach der letzten Runde die meisten Chips hat, gewinnt. Gleich startet eine Übungsrunde gegen einen Computer-Gegner." },
    { target: "#denoms", place: "top", text: "Hier wählst du den <b>Wert deines Chips</b>." },
    { target: "#tableWrap", place: "top", text: "Tippe auf eine <b>Zahl</b> (zahlt 35:1), auf eine <b>Linie</b> oder <b>Ecke</b> zwischen Zahlen oder auf die Felder am Rand wie <b>Rot</b> und <b>Schwarz</b> (1:1)." },
    { target: "#quick", place: "top", text: "Verklickt? <b>Zurück</b> nimmt den letzten Chip weg. Ab der zweiten Runde setzt <b>Wiederholen</b> deine letzten Einsätze noch einmal, <b>Verdoppeln</b> legt alles doppelt." },
    { target: "#spinBtn", place: "top", text: "Bist du fertig, tippe auf <b>Drehen</b>. Sonst dreht sich der Kessel, wenn die Zeit abläuft." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Wer fünf Runden hintereinander mit Gewinn tippt, schaltet ein neues Tisch-Design frei. Viel Glück!" }
  ]
});
