// Tutorial steps for Blackjack (engine: shared/tutorial.js). Scripted: alone against the dealer, the first cards are always 10 and 5
// against a 7, then a 4 comes; the dealer turns a 10 and has to stand on 17.
Tutorial.define({
  seed: 1,
  opponents: 0,
  game: (a) => [a[0], { rounds: 5, bank: 1000, time: 0, level: 3 }],
  arrange(S) { S.shoe.push(3, 48, 4, 45, 9); }, // from the end: my 10, the dealer's 7, my 5, the dealer's 10, then a 4
  steps: [
    { title: "Blackjack in einer Minute", text: "Du spielst gegen den <b>Dealer</b>. Wer näher an <b>21</b> kommt, gewinnt. Wer darüber kommt, verliert sofort. Gleich startet eine Übungsrunde." },
    { target: "#denoms", wait: "tap", place: "top", text: "Zuerst setzt du. <b>Tippe auf einen Chip</b> oder zieh ihn auf den Tisch." },
    { target: "#dealBtn", wait: "tap", place: "top", text: "Du kannst noch mehr Chips dazulegen. Mit <b>Geben</b> kommen die Karten." },
    { target: "#myBox", text: "Das sind deine Karten, darunter steht ihre <b>Summe</b>: 10 und 5 sind 15. Bildkarten zählen 10, ein Ass 11 oder 1." },
    { target: "#dealer", text: "Der Dealer zeigt nur <b>eine</b> Karte. Er zieht am Ende, bis er mindestens 17 hat." },
    { target: ($) => $("#playRow:not([hidden]) #hitBtn:not([disabled])"), wait: "tap", idle: "Gleich bist du dran …", place: "top", text: "15 ist wenig gegen eine 7. Nimm noch eine <b>Karte</b>." },
    { target: "#standBtn", wait: { until: ($) => !!$("#playRow[hidden]") || !!$("#standBtn[disabled]") }, place: "top", text: "19, sehr gut! Eine weitere Karte wäre riskant. Tippe auf <b>Bleiben</b>." },
    { wait: { until: ($) => !!$("#nextRow:not([hidden])") }, target: "#dealer", text: "Jetzt deckt der <b>Dealer</b> auf." },
    { target: "#menuBtn", text: "Gewonnen! <b>Verdoppeln</b> und <b>Teilen</b> geht mit den ersten beiden Karten, der Knopf <b>Tipp</b> hilft dir. Alle Regeln stehen im <b>Menü</b>. Viel Spaß!" }
  ]
});
