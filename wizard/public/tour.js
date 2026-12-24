// Tutorial steps for Wizard (engine: shared/tutorial.js). Scripted: the first round with one card each. The person holds the red 12,
// red is trump, and the two computers have nothing that beats it.
Tutorial.define({
  seed: 1,
  opponents: 2,
  game: (a) => [a[0], { rounds: 5, rule: 0, time: 0, level: 3 }],
  arrange(S) {
    Object.assign(S, { first: 2, dealer: 2, leader: 0, phase: "bid", cur: 0, card: 3, trump: 0, seen: [3], trick: [], until: 0, log: ["Runde 1: Trumpf ist Rot."] });
    [[11], [17], [47]].forEach((h, i) => { S.players[i].hand = h; });
  },
  steps: [
    { title: "Wizard in einer Minute", text: "Sag voraus, wie viele <b>Stiche</b> du machst, und triff die Zahl <b>genau</b>. Gleich startet eine Übungspartie gegen zwei Computer." },
    { target: "#hand", place: "top", text: "Das ist deine <b>Karte</b>. In Runde 1 bekommt jeder nur eine, dann wird es jede Runde eine mehr." },
    { target: "#trumpBox", text: "Hier siehst du den <b>Trumpf</b>: Rot sticht in dieser Runde jede andere Farbe." },
    { target: ($) => $("#ask:not([hidden]) .nums"), wait: { until: ($) => !$("#ask:not([hidden]) .nums") }, idle: "Gleich bist du dran …", text: "Eine rote 12 ist fast unschlagbar. Sag <b>1</b> Stich an." },
    { target: "#seats", text: "Auch die anderen sagen an. Neben jedem Namen steht, wie viele Stiche er <b>hat</b> und wie viele er <b>angesagt</b> hat." },
    { target: ($) => $("#hand.turn"), wait: { until: ($) => !$("#hand .card") }, idle: "Die anderen sagen noch an …", place: "top", text: "<b>Du bist dran!</b> Zieh deine Karte auf den Tisch oder tippe sie an." },
    { target: ($) => $("#roundScore:not([hidden])"), wait: { until: ($) => !!$("#roundScore:not([hidden])") }, idle: "Der Stich läuft …", text: "Der höchste Trumpf gewinnt den Stich." },
    { target: "#roundScore", text: "Genau getroffen: <b>20 Punkte</b> und 10 pro Stich. Wer danebenliegt, verliert 10 pro Stich Unterschied." },
    { target: "#menuBtn", text: "<b>Zauberer (Z)</b> gewinnen immer, <b>Narren (N)</b> nie. Alle Regeln stehen im <b>Menü</b>. Viel Spaß!" }
  ]
});
