// Tutorial steps for Codenames (engine: shared/tutorial.js). Scripted: the person is an investigator of team red, which begins.
Tutorial.define({
  seed: 0,
  opponents: 3,
  game: (a) => [a[0], { quick: true, role: "guess", time: 0, level: 3 }],
  steps: [
    { title: "Codenames in einer Minute", text: "Zwei Teams suchen ihre <b>Agenten</b> auf 25 Wortkarten. Nur die beiden <b>Chefs</b> wissen, welches Wort zu wem gehört. Du bist gleich <b>Ermittler</b>, ein Computer ist dein Chef." },
    { target: "#board", text: "Das sind die Wörter. Neun gehören dem Team, das beginnt, acht dem anderen. Sieben sind Zivilisten und eins ist der <b>Attentäter</b>: Wer ihn aufdeckt, verliert sofort." },
    { target: "#teams", text: "Hier siehst du beide Teams und wie viele Wörter ihnen noch <b>fehlen</b>." },
    { target: ($) => $("#dock.myturn") ? [$("#clueLine"), $("#board")] : null, wait: "tap", idle: "Dein Chef überlegt sich einen Hinweis …", text: "Der Hinweis ist <b>ein Wort und eine Zahl</b>: So viele Karten passen dazu. <b>Tippe die Karte an</b>, die am besten passt." },
    { target: ($) => $("#pickBtn:not([hidden]):not([disabled])"), wait: "tap", idle: "Tippe zuerst eine Karte an.", place: "top", text: "Dein Team sieht jetzt deinen Vorschlag. Erst mit <b>Aufdecken</b> gilt er." },
    { target: "#menuBtn", text: "Richtig? Dann darfst du weiterraten oder <b>aufhören</b>. Im <b>Menü</b> findest du jederzeit die Regeln und dieses Tutorial. Viel Spaß!" }
  ]
});
