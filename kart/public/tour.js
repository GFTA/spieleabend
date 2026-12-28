// While one drives nothing is dimmed: those steps point at the whole picture.
// Tutorial steps for Kart (engine: shared/tutorial.js). Scripted: always one calm lap in the bay against three easy computers. app.js notes on #game what
// has happened (data-go: the race runs, data-m: every 40 units driven, data-turbo, data-item, data-used).
const fingers = document.body.classList.contains("touch"), did = (k, n = 1) => ($) => +($("#game").dataset[k] || 0) >= n;
Tutorial.define({
  seed: 1,
  opponents: 3,
  game: (a) => [a[0], "sonne", 1, 1, 1, 1],
  steps: [
    { title: "Kart in einer Minute", text: "Fahr als <b>Erster</b> über die Linie. Gleich startet eine Übungsrunde gegen drei gemütliche Computer." },
    { target: "#drivers", text: "Such dir einen <b>Fahrer</b> aus. Darunter wählst du dein Kart: Schwere sind schneller, leichte beschleunigen besser." },
    { target: "#goBtn", wait: "tap", text: "Dann <b>Los geht’s!</b>" },
    { target: ($) => $("#game").dataset.stage === "race" ? $("#table") : null, wait: { until: did("go") }, idle: "Gleich geht es los …", place: "top", text: fingers ? "Gleich zählt es <b>3, 2, 1</b>. Wer kurz nach der 2 auf <b>Drift</b> drückt, bekommt einen Raketenstart." : "Gleich zählt es <b>3, 2, 1</b>. Wer kurz nach der 2 Gas gibt (<b>↑</b> oder W), bekommt einen Raketenstart." },
    { target: "#table", place: "top", wait: { until: did("m", 3) }, text: fingers ? "<b>Lenke</b> mit dem Daumen auf der linken Seite. Gas geht von selbst." : "Fahr mit den <b>Pfeiltasten</b> oder WASD. Halte ↑ gedrückt und lenk in die Kurve." },
    { target: "#table", place: "top", wait: { until: did("turbo") }, text: fingers ? "<b>Driften:</b> in der Kurve lenken und <b>Drift</b> halten, bis blaue Funken kommen. Loslassen gibt einen <b>Turbo</b>." : "<b>Driften:</b> in der Kurve lenken und die <b>Leertaste</b> halten, bis blaue Funken kommen. Loslassen gibt einen <b>Turbo</b>." },
    { target: "#table", place: "top", wait: { until: did("item") }, text: `Fahr durch eine <b>bunte Kiste</b>. Dein Item erscheint ${fingers ? "rechts über Drift" : "oben links"}.` },
    { target: "#table", place: "top", wait: { until: did("used") }, text: fingers ? "<b>Tipp auf das Item</b>, um es zu benutzen. Nach oben wischen wirft nach vorne, nach unten nach hinten." : "Mit <b>E</b> benutzt du es, mit <b>Q</b> wirfst du es in die andere Richtung." },
    { target: "#map", text: "Die <b>Karte</b> zeigt alle Fahrer. An Kanten und Schanzen gibt ein Hüpfer im richtigen Moment einen Trick, das bringt bei der Landung Schub." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit alle Regeln, die Items und dieses Tutorial. Fahr die Runde zu Ende. Viel Spaß!" }
  ]
});
