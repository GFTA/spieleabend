// Tutorial steps for Scrabble (engine: shared/tutorial.js)
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], 1, 1, 1],
  // a rack that makes an easy first word, TISCH
  arrange: (S) => { S.players[0].rack = ["T", "I", "S", "C", "H", "E", "A"]; },
  steps: [
    { title: "Scrabble in einer Minute", text: "Leg Wörter auf das Brett, wie beim Kreuzworträtsel, und sammle Punkte. Wer am Ende die meisten hat, gewinnt. Gleich startet eine Übungspartie gegen einen Computer-Gegner." },
    { target: "#board", text: "Das <b>Brett</b>. Das erste Wort muss über das <b>Stern-Feld</b> in der Mitte gehen. Farbige Felder bringen mehr Punkte: <b>B2/B3</b> verdoppeln oder verdreifachen den Buchstaben, <b>W2/W3</b> das ganze Wort." },
    { target: "#rack", text: "Das sind deine <b>Plättchen</b>. Die kleine Zahl ist der Wert des Buchstabens. Ein leeres Plättchen ist ein <b>Joker</b>: Er kann jeder Buchstabe sein und zählt 0 Punkte.", place: "top" },
    {
      target: ($) => $("#dock.myturn") ? $("#rack") : null,
      wait: { until: ($) => !!$("#preview.good") }, place: "top", idle: "Der Computer ist noch dran. Gleich bist du dran …",
      text: "<b>Du bist dran!</b> Bilde das Wort <b>TISCH</b>: Ziehe die Plättchen T, I, S, C, H nacheinander aufs Brett, das erste auf den Stern, die anderen rechts daneben in einer Reihe. Du kannst auch erst ein Plättchen und dann ein Feld antippen."
    },
    { target: "#preview", text: "Hier siehst du sofort, welche Wörter du gebildet hast und wie viele Punkte sie bringen. Steht das Wort nicht im Wörterbuch, wird es rot." },
    { target: "#playBtn", wait: "tap", place: "top", text: "Passt es? Dann tippe auf <b>Legen</b>. Mit <b>Zurück</b> nimmst du alle Plättchen wieder auf die Ablage." },
    {
      target: ($) => $("#dock.myturn") ? $("#board") : null, wait: { until: ($) => !!$("#dock.myturn") }, idle: "Der Computer legt sein Wort …",
      text: "Der Computer hat ein Wort <b>angelegt</b>: Neue Wörter müssen immer an Buchstaben auf dem Brett anschließen. Ein Wort darf auch quer zu den anderen liegen, dann zählen beide Wörter."
    },
    { target: "#swapBtn", text: "Kein gutes Wort? Mit <b>Tauschen</b> gibst du Plättchen in den Beutel zurück (nur solange noch mindestens sieben darin sind), mit <b>Aussetzen</b> überspringst du den Zug." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Leg alle sieben Plättchen auf einmal, das gibt <b>50 Punkte Bonus</b>. Spiel die Partie einfach zu Ende. Viel Spaß!" }
  ]
});
