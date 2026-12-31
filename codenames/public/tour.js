// Tutorial steps for Codenames (engine: shared/tutorial.js), one tour per role. Scripted: the person belongs to team fox, which begins.
(() => {
  const SEED = { guess: 0, chief: 41 }; // chief 41: Fackel, Blitz and Kerze are own words, the clue "Licht 3" fits
  let role = "guess";

  const GUESS = [
    { title: "Codenames in einer Minute", text: "Zwei Teams suchen ihre <b>Agenten</b> auf 25 Wortkarten. Nur die beiden <b>Chefs</b> wissen, welches Wort zu wem gehört. Du bist gleich <b>Ermittler</b>, ein Computer ist dein Chef." },
    { target: "#board", text: "Das sind die Wörter. Neun gehören dem Team, das beginnt, acht dem anderen. Sieben sind Zivilisten und eins ist der <b>Attentäter</b>: Wer ihn aufdeckt, verliert sofort." },
    { target: "#teams", text: "Hier siehst du beide Teams und wie viele Wörter ihnen noch <b>fehlen</b>." },
    { target: ($) => $("#dock.myturn") ? [$("#clueLine"), $("#board")] : null, wait: "tap", idle: "Dein Chef überlegt sich einen Hinweis …", text: "Der Hinweis ist <b>ein Wort und eine Zahl</b>: So viele Karten passen dazu. <b>Tippe die Karte an</b>, die am besten passt." },
    { target: ($) => $("#pickBtn:not([hidden]):not([disabled])"), wait: "tap", idle: "Tippe zuerst eine Karte an.", place: "top", text: "Dein Team sieht jetzt deinen Vorschlag. Erst mit <b>Aufdecken</b> gilt er." },
    { target: "#menuBtn", text: "Richtig? Dann darfst du weiterraten oder <b>aufhören</b>. Im <b>Menü</b> findest du jederzeit die Regeln und dieses Tutorial. Viel Spaß!" }
  ];

  // the three words that belong together in the scripted game; at any other table every own word will do
  const cards = () => [...document.querySelectorAll("#board .cw.can")];
  const trio = () => { const l = cards().filter((c) => /^(Fackel|Blitz|Kerze)$/.test(c.querySelector(".wd").textContent)); return l.length === 3 ? l : null; };
  const CHIEF = () => {
    const three = trio(), turn = ($) => $("#clueForm:not([hidden])");
    return [
      { title: "Du bist der Chef", text: "Nur die beiden Chefs sehen, welches Wort zu wem gehört. Dein Team sieht davon <b>nichts</b> und muss eure Wörter an deinen <b>Hinweisen</b> erkennen." },
      { target: "#board", text: "Die Siegel zeigen es dir: <b>Fuchs</b> und <b>Rabe</b> sind die Teams, der <b>Mond</b> ist ein Zivilist. Der <b>Totenkopf</b> ist der Attentäter. Deckt dein Team ihn auf, habt ihr verloren." },
      { target: ($) => turn($) ? three || cards() : null, wait: { until: ($) => document.querySelectorAll("#board .cw.plan").length >= (three ? 3 : 1) }, idle: "Gleich bist du mit einem Hinweis dran …",
        text: three ? "Such eigene Wörter, die etwas <b>gemeinsam</b> haben. Fackel, Blitz und Kerze machen alle Licht. <b>Tippe die drei an.</b> Das sieht nur du." : "Such eigene Wörter, die etwas <b>gemeinsam</b> haben, und <b>tippe sie an</b>. Das sieht nur du." },
      { target: ($) => turn($) && $("#ideas [data-idea]") ? $("#ideas") : null, wait: { tap: () => [...document.querySelectorAll("#ideas [data-idea]")] }, idle: "Dazu gibt es keinen Vorschlag. Schreib selbst einen Hinweis oder wähle andere Wörter.",
        text: "Computer verstehen nicht jedes Wort, deshalb gibt es hier <b>Vorschläge</b>. Mit Freunden denkst du dir den Hinweis selbst aus. <b>Tippe einen an.</b>" },
      { target: ($) => turn($) ? $("#numOut") : null, idle: "Dein Hinweis ist schon unterwegs.", text: "Die <b>Zahl</b> sagt deinem Team, wie viele Wörter du meinst. Tippst du darauf, kannst du sie ändern." },
      { target: ($) => turn($) ? $("#clueForm [type=submit]") : null, wait: { until: ($) => !turn($) }, idle: "Dein Hinweis ist unterwegs.", place: "top", text: "Ein Hinweis ist immer <b>ein einziges Wort</b> und darf nicht auf dem Tisch liegen. <b>Schick ihn los!</b>" },
      { target: "#clueLine", text: "Jetzt rät dein Team. Ab hier gilt <b>Pokerface</b>: nichts sagen, nicht nicken, nicht stöhnen. Es darf höchstens ein Wort mehr aufdecken als deine Zahl." },
      { target: "#board", wait: { until: ($) => !!$("#board .cw.open") }, text: "Schau zu, was dein Team aufdeckt. Ein <b>falsches</b> Wort beendet den Zug sofort." },
      { target: "#teams", text: "Oben steht, wie viele Wörter jedem Team noch <b>fehlen</b>. Wer zuerst alle hat, gewinnt. Im <b>Menü</b> findest du die Regeln und beide Tutorials. Viel Spaß!" }
    ];
  };

  // asked before the practice game starts; closing it leaves the start screen as it was
  function ask() {
    return new Promise((done) => {
      const o = document.createElement("div");
      o.className = "overlay enter tour-role";
      o.innerHTML = '<div class="sheet" role="dialog" aria-label="Rolle wählen" style="max-width:380px"><h2>Welche Rolle willst du üben?</h2>' +
        '<button class="btn btn-primary btn-block" type="button" data-role="guess">🔍 Ermittler: Wörter erraten</button>' +
        '<button class="btn btn-primary btn-block" type="button" data-role="chief">🕶️ Chef: Hinweise geben</button>' +
        '<button class="btn btn-ghost btn-block" type="button" data-role="">Abbrechen</button></div>';
      const close = (r) => { document.removeEventListener("keydown", key, true); o.remove(); if (r) { role = r; tour.seed = SEED[r]; done(); } else Tutorial.end(); };
      const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(""); } };
      o.addEventListener("click", (e) => { const b = e.target.closest("[data-role]"); if (b) close(b.dataset.role); else if (e.target === o) close(""); });
      document.addEventListener("keydown", key, true);
      document.body.append(o);
      o.querySelector("button").focus({ preventScroll: true });
    });
  }

  const tour = {
    seed: 0,
    opponents: 3,
    setup: ask,
    game: (a) => [a[0], { quick: true, role, time: 0, level: 3 }],
    // opened from the menu of a running game nobody is asked: the seat at the table decides
    get steps() { return document.querySelector("#game.spy") ? CHIEF() : GUESS; }
  };
  Tutorial.define(tour);
})();
