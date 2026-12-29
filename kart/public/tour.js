// While one drives nothing is dimmed: those steps point at the whole picture.
// Tutorial steps for Kart (engine: shared/tutorial.js). Scripted: always one calm lap in the bay against three easy computers. app.js notes on #game what
// has happened (data-go: the race runs, data-m: every 40 units driven, data-turbo, data-item, data-used).
const fingers = document.body.classList.contains("touch"), did = (k, n = 1) => ($) => +($("#game").dataset[k] || 0) >= n;
// Two tours: with "Zu zweit im Kart" picked (or sitting in the back already) the "?" explains the back seat, otherwise driving.
const duo = () => { const g = document.querySelector("#game"); if (g && !g.hidden) return g.classList.contains("duo"); try { return +JSON.parse(localStorage.getItem("kart.crew")) === 2; } catch (e) { return false; } };
const DRIVE = [
    { title: "Kart in einer Minute", text: "Fahr als <b>Erster</b> über die Linie. Gleich startet eine Übungsrunde gegen drei gemütliche Computer." },
    { target: "#karts", text: "Am Steuer sitzt dein <b>Avatar</b>. Such ihm ein <b>Kart</b> aus: Schwere sind schneller, leichte beschleunigen besser." },
    { target: "#goBtn", wait: "tap", text: "Dann <b>Los geht’s!</b>" },
    { target: ($) => $("#game").dataset.stage === "race" ? $("#table") : null, wait: { until: did("go") }, idle: "Gleich geht es los …", place: "top", text: fingers ? "Gleich zählt es <b>3, 2, 1</b>. Wer kurz nach der 2 auf <b>Drift</b> drückt, bekommt einen Raketenstart." : "Gleich zählt es <b>3, 2, 1</b>. Wer kurz nach der 2 Gas gibt (<b>↑</b> oder W), bekommt einen Raketenstart." },
    { target: "#table", place: "top", wait: { until: did("m", 3) }, text: fingers ? "<b>Lenke</b> mit dem Daumen auf der linken Seite. Gas geht von selbst." : "Fahr mit den <b>Pfeiltasten</b> oder WASD. Halte ↑ gedrückt und lenk in die Kurve." },
    { target: "#table", place: "top", wait: { until: did("turbo") }, text: fingers ? "<b>Driften:</b> in der Kurve lenken und <b>Drift</b> halten, bis blaue Funken kommen. Loslassen gibt einen <b>Turbo</b>." : "<b>Driften:</b> in der Kurve lenken und die <b>Leertaste</b> halten, bis blaue Funken kommen. Loslassen gibt einen <b>Turbo</b>." },
    { target: "#table", place: "top", wait: { until: did("item") }, text: `Fahr durch eine <b>bunte Kiste</b>. Dein Item erscheint ${fingers ? "rechts über Drift" : "oben links"}.` },
    { target: "#table", place: "top", wait: { until: did("used") }, text: fingers ? "<b>Tipp auf das Item</b>, um es zu benutzen. Nach oben wischen wirft nach vorne, nach unten nach hinten." : "Mit <b>E</b> benutzt du es, mit <b>Q</b> wirfst du es in die andere Richtung." },
    { target: "#map", text: "Die <b>Karte</b> zeigt alle Fahrer. An Kanten und Schanzen gibt ein Hüpfer im richtigen Moment einen Trick, das bringt bei der Landung Schub." },
    { target: "#menuBtn", text: "Im <b>Menü</b> findest du jederzeit alle Regeln, die Items und dieses Tutorial. Stellst du die Besatzung auf „Zu zweit“, erklärt dir das ? den Platz hinten. Fahr die Runde zu Ende. Viel Spaß!" }
];

// In the back everything that is needed comes by itself: the thing to throw, somebody's snowball, the heart. Never left to chance.
let state = null, engine = null, ball = 0;
const mine = () => { const R = state && engine && engine.live(state); return R ? [R, R.karts[Math.max(0, state.crews.findIndex((c) => c.d === 0 || c.g === 0))]] : [null, null]; };
const hand = (item, n) => () => { clearInterval(ball); const [R, k] = mine(); if (k) { k.item = item; k.cnt = n; k.roll = 0; k.item2 = ""; k.cnt2 = 0; } void R; };
const snowballs = () => { // every few seconds one comes from the front, slowly enough to swat it
  clearInterval(ball); ball = setInterval(() => { const [R, k] = mine(); if (!window.Tutorial.active || !k || !R.duo) { clearInterval(ball); return; } if (R.t < 0 || k.air || k.resc > 0 || k.r || window.Tutorial.held() || R.shots.some((x) => x.free)) return; k.imm = 0; R.shots.push({ id: R.nid++, c: "salve", r: 0, s: (k.s + 24) % R.len, d: k.d, h: 0.9, v: k.v - 13, vd: 0, by: (k.i + 1) % R.n, to: -1, life: 3, l0: 3, q: 0, wait: 0, free: true }); }, 900);
};
const BACK = [
  { title: "Zu zweit im Kart", text: "Einer <b>fährt</b>, der andere sitzt hinten und <b>zielt</b>. Gleich übst du den Platz hinten, der Computer fährt für dich." },
  { target: ".crew.mine .st[data-s='g']", wait: { until: ($) => !!$(".crew.mine .st[data-s='g'].me") }, text: "Jedes Kart hat zwei Plätze: <b>Lenkrad</b> und <b>Fadenkreuz</b>. Tippe auf das Fadenkreuz. Mit Freunden setzt du dich so zu jemandem dazu." },
  { target: "#goBtn", wait: "tap", text: "Dann <b>Los geht’s!</b>" },
  { target: ($) => $("#game").dataset.stage === "race" ? $("#table") : null, wait: { until: did("go") }, idle: "Gleich geht es los …", place: "top", text: "Um das Lenken kümmert sich der Computer. Halt dich fest!" },
  { target: "#table", place: "top", wait: { until: did("aim", 4) }, pre: hand("salve", 5), text: fingers ? "<b>Zielen:</b> Wisch links über den Bildschirm. Du kannst dich ganz herumdrehen, auch nach hinten." : "<b>Zielen:</b> Beweg die Maus nach links und rechts. Ganz am Rand schaust du nach hinten." },
  { target: "#table", place: "top", wait: { until: did("shot", 3) }, pre: hand("salve", 5), text: `Du hast <b>Schneebälle</b>. Die Punkte auf der Straße zeigen, wohin du wirfst. ${fingers ? "Tippe dreimal auf das Item" : "<b>Klick</b> dreimal"}.` },
  { target: "#table", place: "top", wait: { until: did("parry") }, pre: snowballs, text: `Jetzt werfen die anderen! ${fingers ? "Drück <b>Abwehr</b>" : "Drück die <b>Leertaste</b> oder die rechte Maustaste"}, kurz bevor der Schneeball ankommt. Danach braucht dein Arm zwei Sekunden Pause.` },
  { target: "#table", place: "top", wait: { until: did("heart") }, pre: hand("herz", 1), text: `Das <b>Doppelherz</b> geht nur zu zweit: Du hältst es hoch (${fingers ? "antippen" : "klicken"}), dein Fahrer muss im selben Moment hüpfen. Der Computer kann das schon.` },
  { target: "#swapBtn", pre: () => clearInterval(ball), text: `Mit <b>Tauschen</b>${fingers ? "" : " oder <b>T</b>"} wechselt ihr jederzeit die Plätze, auch mitten im Rennen. ${fingers ? "In Kurven lehnst du dich von selbst hinein" : "In Kurven lehnst du dich mit den <b>Pfeiltasten</b> hinein"}, dann lädt der Drift schneller.` },
  { target: "#menuBtn", text: "Im <b>Menü</b> stehen alle Items für zwei. Fahr das Rennen zu Ende. Viel Spaß!" }
];

Tutorial.define({
  seed: 1,
  opponents: 3,
  game: (a) => (duo() ? [a[0], "sonne", 1, 3, 1, 1, 2] : [a[0], "sonne", 1, 1, 1, 1, 1]),
  arrange: (S, G) => { state = S; engine = G; },
  get steps() { return duo() ? BACK : DRIVE; }
});
