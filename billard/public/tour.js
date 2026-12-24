// Tutorial steps for Billard (engine: shared/tutorial.js). Scripted: always the same rack, the human breaks.
Tutorial.define({
  seed: 1,
  opponents: 1,
  game: (a) => [a[0], 1, 8, 2, 1],
  steps: [
    { title: "Billard in einer Minute", text: "Versenke deine sieben Kugeln und zum Schluss die schwarze <b>8</b>. Gleich startet eine Übungspartie 8-Ball gegen einen Computer-Gegner." },
    { target: "#table", text: "Der <b>Tisch</b> von oben. Die Linie zeigt, wohin die Weiße läuft und welche Kugel sie trifft." },
    { target: ($) => [$("#table"), $("#dock")], text: "<b>Zielen:</b> am Handy über den Tisch wischen, fein mit dem Rädchen unten. Am PC einfach mit der Maus zeigen." },
    { target: "#spinBtn", text: "<b>Effet:</b> Hier wählst du, wo die Weiße getroffen wird. Oben läuft sie nach, unten kommt sie zurück. Für den Anfang lässt du den Punkt in der Mitte." },
    {
      target: ($) => $("#dock.myturn") ? $("#power") : null, wait: { until: ($) => !$("#dock.myturn") }, idle: "Der Computer ist noch dran. Gleich bist du dran …",
      text: "<b>Stoß an!</b> Zieh den Queue nach unten und lass los. Je weiter, desto fester. (Mit der Maus geht das auch direkt auf dem Tisch.)"
    },
    { target: "#plates", text: "Wer nach dem Anstoß zuerst versenkt, legt die Farben fest: <b>Volle</b> (1–7) oder <b>Halbe</b> (9–15). Hier siehst du, was noch fehlt. Wer versenkt, bleibt dran." },
    { title: "Foul", text: "Fällt die Weiße oder triffst du zuerst eine falsche Kugel, darf der andere die Weiße hinlegen, wo er will. Und die <b>8</b> erst ganz am Ende!" },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit Regeln und dieses Tutorial. Spiel die Partie einfach zu Ende. Viel Spaß!" }
  ]
});
