// Tutorial steps for Skyjo (engine: shared/tutorial.js)
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], 50, 1],
  steps: [
    { title: "Skyjo in einer Minute", text: "Ziel: Am Ende die <b>wenigsten Punkte</b> haben. Gleich startet eine Übungsrunde gegen einen Computer-Gegner. Ich zeige dir den Tisch." },
    { target: "#myGrid", place: "top", text: "Das ist dein <b>Raster</b>: 12 Karten, <b>vier Spalten mit je drei Karten</b>. Fast alle liegen verdeckt. Jede Zahl zählt als Minuspunkt oder Pluspunkt, von −2 bis 12." },
    {
      target: ($) => $("#dock.myturn") ? $("#myGrid") : null, wait: "tap", idle: "Gleich bist du dran …", place: "top",
      text: "Zuerst deckst du <b>zwei Karten</b> auf. Tippe eine verdeckte Karte an."
    },
    {
      target: ($) => $("#dock.myturn") ? $("#myGrid") : null, wait: "tap", idle: "Gleich bist du dran …", place: "top",
      text: "Noch <b>eine</b> zweite Karte, am besten aus einer anderen Spalte."
    },
    { target: "#deck", text: "Auf dem <b>Ziehstapel</b> liegen die verdeckten Karten, daneben die <b>Ablage</b>. Auf die Ablage kommt, was niemand mehr braucht." },
    {
      target: ($) => $("#deck.can") ? $("#deck") : null, wait: "tap", idle: "Der Computer deckt noch seine Karten auf. Gleich bist du dran …", place: "bottom",
      text: "<b>Du bist dran!</b> Nimm die oberste Karte vom <b>Ziehstapel</b> (oder die offene Karte der Ablage, wenn sie dir gefällt). Tippe auf den Stapel."
    },
    {
      target: ($) => $("#dock.myturn") ? $("#myGrid") : null, wait: "tap", idle: "Gleich bist du dran …", place: "top",
      text: "Die Karte liegt jetzt in deiner Hand. <b>Tippe eine Karte im Raster an</b>, um sie dagegen zu tauschen, auch verdeckte. Oder lege sie auf die <b>Ablage</b> und decke dafür eine verdeckte Karte auf."
    },
    { title: "Spalten räumen", text: "Liegen <b>drei gleiche Zahlen offen in einer Spalte</b>, wird die ganze Spalte abgeräumt. Das spart viele Punkte." },
    { title: "Ende der Runde", text: "Sobald jemand <b>alle Karten offen</b> hat, ist jeder andere noch einmal dran. Dann werden die Punkte gezählt. Wer die Runde beendet, aber nicht die wenigsten Punkte hat, bekommt sie <b>doppelt</b>." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Spiel die Runde einfach zu Ende. Viel Spaß!" }
  ]
});
