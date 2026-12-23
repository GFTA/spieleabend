// Tutorial steps for Monopoly (engine: shared/tutorial.js)
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], undefined, undefined, 2],
  steps: [
    { title: "Monopoly in einer Minute", text: "Kaufe Grundstücke, kassiere Miete und ruiniere deine Gegner. Wer als <b>Letzter</b> noch zahlen kann, gewinnt. Gleich startet eine Übungspartie gegen einen Computer-Gegner." },
    { target: "#board", text: "Das <b>Brett</b> mit 40 Feldern. Du ziehst im Uhrzeigersinn. Straßen und Bahnhöfe kannst du kaufen. Wer darauf landet und sie nicht besitzt, zahlt dir Miete." },
    { target: "#dock", place: "top", text: "Unter dem Brett liegen dein <b>Geld</b> und deine <b>Karten</b>. Daneben steht, wer dran ist und was gerade passiert." },
    {
      target: ($) => $("#rollBtn:not([hidden])"), wait: "tap", idle: "Der Computer ist noch dran. Gleich bist du dran …", place: "top",
      text: "<b>Du bist dran!</b> Tippe in die <b>Mitte des Bretts</b> (oder drück die Leertaste). Deine Figur zieht automatisch."
    },
    { title: "Kaufen oder versteigern", text: "Landest du auf einem freien Grundstück, kannst du es <b>kaufen</b>. Wenn nicht, wird es <b>versteigert</b>. Gehören dir alle Straßen einer Farbe, verdoppelt sich die Miete, und unter deinen Karten erscheint der Knopf zum <b>Bauen</b>." },
    { title: "Weitere Möglichkeiten", text: "Tippe auf eine deiner <b>Karten</b>, um sie zu beleihen oder Häuser zu verkaufen, mit <b>Tauschen</b> handelst du mit Mitspielern. Ein <b>Pasch</b> gibt einen Extrazug, dreimal Pasch führt ins <b>Gefängnis</b>. Danach beendest du deinen Zug mit <b>Zug beenden</b>." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Spiel die Partie einfach zu Ende. Viel Spaß!" }
  ]
});
