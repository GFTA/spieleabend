// Tutorial steps for Imposter (engine: shared/tutorial.js). Scripted: the word is "Pinguin", the person knows it and begins, Käpt'n Chip is
// the imposter.
Tutorial.define({
  seed: 3,
  opponents: 3,
  game: (a) => [a[0], { mode: 2, rounds: 1, laps: 1, imps: 1, time: 0 }],
  arrange(S, G) {
    S.word = G.LIST.findIndex((x) => x.w === "Pinguin"); S.used = [S.word]; S.starter = 0; S.decoy = -1;
    S.players.forEach((p, i) => { p.imp = i === 2; });
  },
  steps: [
    { title: "Imposter in einer Minute", text: "Alle kennen dasselbe <b>geheime Wort</b>, nur einer nicht: der <b>Imposter</b>. Findet ihn, bevor er davonkommt! Gleich startet eine Übungsrunde." },
    { target: "#bigCard", wait: { until: ($) => !!$("#bigCard.open") }, text: "Das ist deine <b>geheime Karte</b>. Tippe sie an." },
    { target: "#goBtn", wait: { until: ($) => !$("#den.secret") || !!$("#goBtn[disabled]") }, place: "top", text: "Du kennst das Wort, also bist du nicht der Imposter. Merk es dir und tippe auf <b>Verstanden</b>." },
    { target: ($) => $("#dock.myturn #wordForm:not([hidden])"), wait: { until: ($) => !$("#den.secret") && !$("#dock.myturn") }, idle: "Gleich bist du dran …", place: "top", text: "Gib einen <b>Hinweis</b>, der zeigt, dass du das Wort kennst, zum Beispiel „Frack“. Verrate aber nicht zu viel. Sitzt ihr zusammen, sagst du ihn laut." },
    { target: "#people", wait: { until: ($) => !!$("#goRow:not([hidden])") }, text: "Jetzt geben die anderen ihre Hinweise. Einer davon <b>blufft</b>." },
    { target: "#goBtn", wait: { until: ($) => !!$("#people .can") || !!$("#goBtn[disabled]") }, place: "top", text: "Normalerweise redet ihr jetzt: Wessen Hinweis passt nicht zum Pinguin? Dann geht es zur <b>Abstimmung</b>." },
    { target: ($) => $("#people .can") && $("#people"), wait: { until: ($) => !!$("#people .mine-vote") || !!$("#verdict:not([hidden])") }, idle: "Gleich wird abgestimmt …", text: "<b>Tippe an</b>, wen du für den Imposter hältst." },
    { wait: { until: ($) => !!$("#roundEnd:not([hidden])") }, target: "#den", text: "Wer die meisten Stimmen hat, wird aufgedeckt. Ein erwischter Imposter darf das Wort noch <b>erraten</b>." },
    { text: "So läuft eine Runde. Es gibt Punkte fürs Erwischen und fürs Davonkommen. Alle Regeln stehen im <b>Menü</b>. Viel Spaß!" }
  ]
});
