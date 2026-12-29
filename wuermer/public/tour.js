// Tutorial steps for Würmer (engine: shared/tutorial.js). Scripted: always the same meadow, two worms each, the computer is a beginner.
const fingers = matchMedia("(pointer:coarse)").matches;
Tutorial.define({
  seed: 5,
  opponents: 1,
  game: (a) => [a[0], "wiese", 2, 90, 1, 1],
  arrange: (S) => { // the human begins, nothing falls from the sky, plenty of time to read
    const W = WuermerSim.attach(S.W); if (S.cur !== 0) { W.team = S.players.length - 1; W.nx[0] = -1; WuermerSim.begin(W); } W.m = "go"; W.things = W.things.filter((o) => o.k !== "kiste"); W.wind = 0; W.hold = 30 * 50; S.W = WuermerSim.snapshot(W); S.cur = 0;
  },
  steps: [
    { title: "Würmer in einer Minute", text: "Deine Würmer gegen die anderen: Wer als Letzter noch Würmer hat, gewinnt. Gleich startet eine Übungsrunde gegen einen Computer-Gegner." },
    { target: "#table", text: fingers ? "Der Wurm mit dem <b>Pfeil</b> darüber gehört dir. Mit den Knöpfen unten <b>läufst</b> und <b>springst</b> du. Ziehen verschiebt das Bild, zwei Finger zoomen." : "Der Wurm mit dem <b>Pfeil</b> darüber gehört dir. <b>A</b> und <b>D</b> laufen, <b>W</b> springt, zweimal schnell für einen Salto rückwärts. Das Mausrad zoomt." },
    { target: "#roundInfo", text: "Links die <b>Zeit</b> für deinen Zug, daneben der <b>Wind</b>. Er schiebt Bazooka-Geschosse zur Seite, Granaten nicht." },
    { target: "#arsenal", text: "Hier steckt deine <b>Waffenkiste</b>. Manche Waffen hast du endlos, andere nur ein paar Mal. Das Seil und der Düsenrucksack beenden den Zug nicht." },
    {
      target: ($) => $("#dock.myturn") ? $("#table") : null, wait: { until: ($) => !$("#dock.myturn") }, idle: "Gleich bist du dran …",
      text: fingers ? "<b>Schieß!</b> Setz den Finger auf deinen Wurm, zieh nach <b>hinten</b> und lass los. Je weiter, desto kräftiger." : "<b>Schieß!</b> Ziel mit der Maus, <b>halte</b> die linke Taste, bis der Balken lang genug ist, und lass los."
    },
    { target: "#plates", text: "Nach dem Schuss hast du ein paar Sekunden, um in <b>Deckung</b> zu gehen. Hier oben siehst du, wie viel Leben alle noch haben. Wer ins <b>Wasser</b> fällt, ist sofort weg." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du alle Regeln und dieses Tutorial. Und jetzt: Spreng die Landschaft in Stücke. Viel Spaß!" }
  ]
});
