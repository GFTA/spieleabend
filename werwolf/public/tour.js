// Tutorial steps for Werwolf (engine: shared/tutorial.js). Scripted: the person is the seer in a small village of computers.
Tutorial.define({
  seed: 0,
  opponents: 6,
  game: (a) => [a[0], { mode: 1, tempo: 3, level: 2, role: "seer" }],
  arrange: (S) => { S.spare = 0; }, // nobody dies in the first minute of the tutorial, however the person plays
  steps: [
    { title: "Werwolf in einer Minute", text: "Im Dorf verstecken sich <b>Werwölfe</b>. Nachts fressen sie jemanden, tagsüber redet das Dorf und stimmt ab, wen es hinrichtet. Gleich startet eine Übungspartie mit Computern." },
    { target: ($) => $("#roleSheet:not([hidden])") ? $("#roleClose") : null, wait: "tap", idle: "Gleich bekommst du deine Rolle …", place: "top", text: "Das ist deine <b>geheime Rolle</b>: Du bist der <b>Seher</b>. Darunter stehen alle Rollen dieser Partie. Tippe auf <b>Verstanden</b>." },
    { target: "#scene", text: "Das ist das <b>Dorf</b>. Jeder hat eine Nummer. Wie der Himmel aussieht, sagt dir, ob Tag oder Nacht ist." },
    { target: ($) => $("#game[data-phase='night'] #dock.myturn") ? $("#plates") : null, wait: "tap", idle: "Gleich wird es Nacht …", text: "Es ist <b>Nacht</b>. Als Seher erfährst du jetzt eine Rolle: <b>Tippe jemanden an</b>." },
    { target: "#feed", text: "Hier steht alles, was passiert. Zeilen mit <b>🔒</b> siehst nur du. Tagsüber schreibst du hier mit dem Dorf." },
    { target: ($) => $("#game[data-phase='night'] #readyBtn2:not([disabled]):not([hidden])"), wait: "tap", idle: "Gleich geht es weiter …", place: "top", text: "Oben im Dorf siehst du, was du herausgefunden hast. Wer nichts mehr tun will, tippt auf <b>Fertig</b>. Sind alle fertig, wird es Tag." },
    { wait: { until: ($) => !!$("#game[data-phase='day']") }, target: "#phase", text: "Jetzt sind die anderen dran. Warte kurz, bis es <b>Tag</b> wird. Ist in der Nacht jemand gestorben, siehst du gleich auch die Rolle." },
    { target: "#talk", text: "Am <b>Tag</b> wird geredet: Beschuldige jemanden, zum Beispiel „Nr. 3 ist ein Wolf“. Die Computer hören zu. Danach stimmt das Dorf ab, dafür tippst du jemanden an." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit die Regeln und dieses Tutorial. Spiel die Partie einfach zu Ende. Viel Spaß!" }
  ]
});
