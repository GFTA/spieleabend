// Tutorial steps for Scribble (engine: shared/tutorial.js)
Tutorial.define({
  seed: 0,
  opponents: 1,
  game: (a) => [a[0], { rounds: 1, time: 60, words: 3, hints: 2, level: 2 }],
  steps: [
    { title: "Scribble in einer Minute", text: "Reihum bekommt jeder <b>Wörter zur Auswahl</b> und zeichnet eines davon. Die anderen tippen, was es ist. Gleich startet eine Übungsrunde. Im Einzelspiel zeichnest du selbst, die Computer-Gegner raten mit." },
    { target: ($) => $("#picks:not([hidden])") || $("#wordLine"), idle: "Gleich geht es los …", wait: "tap", place: "top", text: "Such dir eins von den <b>Wörtern</b> aus. Je schwerer das Wort, desto schwerer wird das Zeichnen, aber es gibt für alle gleich viele Punkte." },
    { target: ($) => $("#tools:not([hidden])") ? [$("#canvasWrap"), $("#tools")] : $("#wordLine"), idle: "Gerade ist niemand am Zeichnen.", text: "<b>Zeichne</b> mit dem Finger oder der Maus. Unten wechselst du Farbe und Stärke, mit dem Eimer füllst du Flächen, <b>Zurück</b> nimmt den letzten Strich weg." },
    { target: "#wordLine", text: "Oben steht, wie viele <b>Buchstaben</b> das Wort hat. Mit der Zeit werden einzelne Buchstaben verraten." },
    { target: "#feed", idle: "Noch hat niemand getippt.", text: "Hier erscheinen die <b>Tipps</b> der anderen. Wer richtig rät, bekommt Punkte, je schneller desto mehr. Du bekommst im Schnitt, was die Rater bekommen." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Spiel die Runde einfach zu Ende. Viel Spaß!" }
  ]
});
