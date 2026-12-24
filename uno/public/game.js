// Uno game engine. Pure state + rules, shared by the browser (local mode)
// and the Node server (online mode). No DOM, no I/O.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.UnoGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const COLORS = ["r", "y", "g", "b"];
  const CNAME = { r: "Rot", y: "Gelb", g: "Grün", b: "Blau" };
  const VNAME = { skip: "Aussetzen", rev: "Richtungswechsel", d2: "+2", wild: "Farbwahl", d4: "+4 Farbwahl" };
  const UNO_MS = 3000;   // time to hit UNO after playing the second-to-last card
  const UNO_GRACE = 700; // extra slack for slow phones and networks

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Standard deck: 108 cards. Chaos mode doubles every action and wild card: 140.
  function buildDeck(chaos) {
    const d = [];
    const k = chaos ? 2 : 1;
    let id = 0;
    for (const c of COLORS) {
      d.push({ id: id++, c, v: "0" });
      for (const v of ["1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
        d.push({ id: id++, c, v });
        d.push({ id: id++, c, v });
      }
      for (const v of ["skip", "rev", "d2"]) for (let i = 0; i < 2 * k; i++) d.push({ id: id++, c, v });
    }
    for (let i = 0; i < 4 * k; i++) {
      d.push({ id: id++, c: "w", v: "wild" });
      d.push({ id: id++, c: "w", v: "d4" });
    }
    return shuffle(d);
  }

  // House rules. Shared with the UI, which renders one switch per entry.
  const RULES = [
    { k: "stack", name: "+2 und +4 stapeln", desc: "Auf eine +2 darfst du eine +2 oder +4 legen, auf eine +4 nur eine +4. Wer nicht kontern kann, zieht alles." },
    { k: "skipAfterDraw", name: "Nach +2/+4 aussetzen", desc: "Wer Strafkarten zieht, ist danach nicht dran. Aus: nach dem Ziehen ganz normal weiterspielen." },
    { k: "drawUntil", name: "Ziehen, bis es passt", desc: "Wer vom Stapel zieht, zieht so lange, bis eine passende Karte kommt." },
    { k: "sevenZero", name: "7 tauscht, 0 dreht", desc: "Mit einer 7 tauschst du deine Hand mit jemandem. Bei einer 0 geben alle ihre Hand in Spielrichtung weiter." },
    { k: "jumpIn", name: "Reinwerfen", desc: "Wer genau dieselbe Karte hat (Farbe und Wert), darf sie sofort legen, auch wenn er nicht dran ist." },
    { k: "challenge", name: "+4 anzweifeln", desc: "Wer eine +4 bekommt, darf sie anzweifeln. Hatte der Spieler noch die alte Farbe auf der Hand, zieht er selbst 4 Karten. Sonst zieht der Zweifler 6 und setzt aus." },
    { k: "chaos", name: "Chaos-Modus", desc: "Alle Sonderkarten doppelt im Stapel (140 statt 108 Karten)." },
    { k: "turnTimer", name: "Zugzeit 30 Sekunden", desc: "Wer zu lange überlegt, zieht automatisch eine Karte und ist fertig.", onlineOnly: true }
  ];
  const TURN_MS = 30000;
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_NAMES = ["Robo", "Pixel", "Byte", "Turbo", "Nova", "Blitz", "Chip", "Zappy", "Kiwi", "Rocket"];
  const BOT_LEVELS = { easy: "Leicht", normal: "Normal", hard: "Profi", random: "Zufällig" };
  // "random": every computer seat draws its own strength once per game
  const botLevel = (S, pi, level) => {
    if (level !== "random") return level;
    const a = S.botLvls || (S.botLvls = []);
    return a[pi] || (a[pi] = ["easy", "normal", "hard"][Math.floor(Math.random() * 3)]);
  };
  const normBotLevel = (l) => (typeof l === "string" && Object.prototype.hasOwnProperty.call(BOT_LEVELS, l) ? l : "normal");
  // how often a computer player remembers to call UNO
  const BOT_UNO = { easy: 0.6, normal: 0.9, hard: 1 };
  function normRules(r) {
    const o = {};
    for (const x of RULES) o[x.k] = !!(r && r[x.k]);
    return o;
  }
  // games saved before house rules existed kept chaos/stack flags and always skipped after drawing
  const rulesOf = (S) => S.rules || (S.rules = normRules({ chaos: S.chaos, stack: S.stack, skipAfterDraw: true }));

  const isNum = (c) => /^\d$/.test(c.v);
  const cardName = (c) => (c.c === "w" ? VNAME[c.v] : `${CNAME[c.c]} ${VNAME[c.v] || c.v}`);
  const points = (c) => (isNum(c) ? +c.v : c.c === "w" ? 50 : 20);
  const top = (S) => S.discard[S.discard.length - 1];

  // while +2/+4 cards are pending, only a +2 or +4 on a +2, or a +4 on a +4, can be added
  // (house rule "stack"; without it the pending cards have to be drawn)
  function stackable(S, c) {
    if (!S.pending) return true;
    if (!rulesOf(S).stack) return false;
    return top(S).v === "d2" ? c.v === "d2" || c.v === "d4" : c.v === "d4";
  }

  function canPlay(S, c) {
    if (!stackable(S, c)) return false;
    if (c.c === "w") return true;
    return c.c === S.color || c.v === top(S).v;
  }

  // same colour and value as the top card: may be thrown in out of turn with the jump-in rule
  function canJumpIn(S, c) {
    const t = top(S);
    return rulesOf(S).jumpIn && !S.pending && c.c !== "w" && c.c === t.c && c.v === t.v;
  }

  // the +4 on top is a single one (not stacked), was played on `pi`, and there was no move since
  function canChallenge(S, pi) {
    const d = S.d4;
    return !!(d && rulesOf(S).challenge && S.phase === "play" && S.cur === pi && S.pending === 4 && top(S).v === "d4" && d.turn === S.turn);
  }

  // next seat in play direction, skipping players who gave up this round
  function nextIdx(S, from, steps = 1) {
    const n = S.players.length;
    let i = from;
    for (let s = 0; s < steps; s++) {
      for (let k = 0; k < n; k++) {
        i = (((i + S.dir) % n) + n) % n;
        if (!S.players[i].out || i === from) break;
      }
    }
    return i;
  }
  const activeCount = (S) => S.players.filter((p) => !p.out).length;

  const stat = (p) => p.st || (p.st = { drew: 0, acts: 0, played: 0 });

  function draw(S, pi, n) {
    const got = [];
    for (let i = 0; i < n; i++) {
      if (!S.deck.length && S.discard.length > 1) {
        const keep = S.discard.pop();
        S.deck = shuffle(S.discard);
        S.discard = [keep];
      }
      if (!S.deck.length) break;
      const c = S.deck.pop();
      S.players[pi].hand.push(c);
      got.push(c);
    }
    const L = S.players[pi].lack;
    if (L) for (let k = 0; k < 4; k++) if (L[k] >= 0) L[k] += got.length;
    stat(S.players[pi]).drew += got.length;
    return got;
  }

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 40) S.log.shift();
  }

  function newGame(names, goal, rules) {
    const S = {
      players: names.map((name) => ({ name, hand: [], score: 0 })),
      deck: [], discard: [], cur: 0, dir: 1, color: "r",
      phase: "play", drawnId: null, unoWaits: [], pending: 0, rules: normRules(rules),
      goal: goal || 0, low: true, round: 0, turn: 0,
      starter: Math.floor(Math.random() * names.length),
      log: [], last: null
    };
    startRound(S);
    return S;
  }

  function startRound(S) {
    S.round++;
    S.deck = buildDeck(rulesOf(S).chaos);
    S.unoWaits = [];
    S.pending = 0;
    S.discard = [];
    S.dir = 1;
    S.log = [];
    S.last = null;
    S.places = []; S.quits = [];
    S.players.forEach((p) => { p.hand = []; p.out = false; delete p.fin; delete p.lack; });
    for (let k = 0; k < 7; k++) S.players.forEach((_, i) => draw(S, i, 1));
    S.players.forEach((p) => { p.st = { drew: 0, acts: 0, played: 0 }; });
    let c = S.deck.pop();
    while (!isNum(c)) {
      S.deck.splice(Math.floor(Math.random() * S.deck.length), 0, c);
      c = S.deck.pop();
    }
    S.discard.push(c);
    S.color = c.c;
    S.cur = S.starter % S.players.length;
    S.starter = (S.starter + 1) % S.players.length;
    log(S, `Runde ${S.round}: Die erste Karte ist ${cardName(c)}. ${S.players[S.cur].name} beginnt.`);
    beginTurn(S, S.cur, []);
    S.uid = S.uid == null ? Math.floor(Math.random() * 1e6) : S.uid + 1; // never repeats, not even after a rematch: key for confetti and statistics (drawn last, so a seeded tutorial deals the same)
  }

  // Start player pi's turn. Pending +2/+4 cards wait until that player draws them from
  // the pile on purpose (stacking on top is possible with the house rule).
  function beginTurn(S, pi, events) {
    S.cur = pi;
    S.phase = "play";
    S.drawnId = null;
    S.turn++;
    if (!S.pending) return;
    const p = S.players[pi];
    log(S, rulesOf(S).stack && p.hand.some((c) => stackable(S, c))
      ? `${p.name} muss ${S.pending} Karten ziehen oder stapeln.`
      : `${p.name} muss ${S.pending} Karten ziehen.`);
  }

  function takePending(S, pi, events) {
    const n = S.pending, p = S.players[pi];
    S.pending = 0;
    draw(S, pi, n);
    events.push({ t: "took", pi, n });
    if (rulesOf(S).skipAfterDraw) {
      log(S, `${p.name} zieht ${n} Karten und setzt aus.`);
      beginTurn(S, nextIdx(S, pi), events);
    } else {
      log(S, `${p.name} zieht ${n} Karten und ist jetzt dran.`);
    }
  }

  // small prizes for the round end: who drew the most, who played the most action cards, a clean win
  function awardsOf(S, wi) {
    const out = [];
    const best = (key, min) => {
      let bi = -1, bv = min - 1, tie = false;
      S.players.forEach((p, i) => {
        const v = stat(p)[key];
        if (v > bv) { bv = v; bi = i; tie = false; } else if (v === bv) tie = true;
      });
      return bi >= 0 && !tie ? { pi: bi, n: bv } : null;
    };
    const d = best("drew", 4), a = best("acts", 3);
    if (d) out.push({ pi: d.pi, icon: "🧲", title: "Kartensammler", text: `${d.n} Karten gezogen` });
    if (a) out.push({ pi: a.pi, icon: "⚡", title: "Sonderkarten-Fan", text: `${a.n} Sonderkarten gelegt` });
    const w = stat(S.players[wi]);
    if (w.played && w.drew <= 2) out.push({ pi: wi, icon: "🏎️", title: "Glatter Sieg", text: w.drew === 0 ? "kein einziges Mal gezogen" : `nur ${w.drew} Karte${w.drew === 1 ? "" : "n"} gezogen` });
    return out;
  }

  // Play on (only when one round is the whole game, otherwise the points already say who is where): the others play out the places. The winner stays first (the points stay as they were), the rest play until one is left.
  const handPts = (p) => p.hand.reduce((n, c) => n + points(c), 0);
  const canPlayOn = (S) => !S.goal && S.phase === "roundEnd" && !!S.last && !!S.last.over && !S.last.played && (S.places || []).length === 1 &&
    S.players.filter((p) => !p.out && !p.fin).length >= 2;
  function playOn(S) {
    if (!canPlayOn(S)) return { ok: false, error: "Weiterspielen geht gerade nicht.", events: [] };
    const events = [{ t: "playon" }], wi = S.places[0];
    S.players[wi].out = true; // out of the turn order, like somebody who gave up (but he keeps his place)
    S.pending = 0; S.d4 = null;
    log(S, "Es wird weitergespielt: Wer wird Zweiter?");
    beginTurn(S, nextIdx(S, wi), events);
    return { ok: true, events };
  }
  function placeOut(S, pi, events) {
    S.places.push(pi); S.players[pi].fin = S.places.length; S.players[pi].out = true;
    S.unoWaits = S.unoWaits.filter((w) => w.pi !== pi);
    log(S, `${S.players[pi].name} wird ${S.places.length}.`);
    events.push({ t: "fin", pi, place: S.places.length });
  }
  // the places are settled: the last ones playing by the points in the hand (fewest first), then those who gave up (the later the better)
  function endPlaces(S) {
    const rest = S.players.map((p, i) => i).filter((i) => !S.players[i].fin);
    const live = rest.filter((i) => !S.players[i].out).sort((x, y) => handPts(S.players[x]) - handPts(S.players[y]));
    const gone = rest.filter((i) => S.players[i].out).sort((x, y) => S.quits.lastIndexOf(y) - S.quits.lastIndexOf(x));
    for (const i of live.concat(gone)) { S.places.push(i); S.players[i].fin = S.places.length; }
    S.phase = "roundEnd"; S.unoWaits = []; S.pending = 0;
    S.last = Object.assign({}, S.last, { places: S.places.slice(), played: true });
    log(S, `${S.players[S.places[0]].name} bleibt Erster, die Plätze sind verteilt.`);
  }

  function endRound(S, wi, events) {
    if ((S.places || []).length) { endPlaces(S); return; } // everybody else gave up while the places are played out
    S.places = [wi]; S.players[wi].fin = 1;
    if (S.pending) { // a +2/+4 as the last card still has to be drawn
      const v = nextIdx(S, wi);
      draw(S, v, S.pending);
      if (events) events.push({ t: "took", pi: v, n: S.pending });
      log(S, `${S.players[v].name} zieht noch ${S.pending} Karten.`);
      S.pending = 0;
    }
    // Mattel's running tally: everybody writes down the cards left in the own hand. Once somebody has reached the goal the game is over,
    // and the fewest points win (a tie goes to the winner of the round, then to the one with the cheaper hand)
    const add = S.players.map((p, i) => (i === wi ? 0 : handPts(p)));
    S.players.forEach((p, i) => { p.score += add[i]; });
    const over = S.goal > 0 ? S.players.some((p) => p.score >= S.goal) : true;
    const winner = over && S.goal > 0 ? S.players.map((_, i) => i).sort((x, y) => S.players[x].score - S.players[y].score || (y === wi) - (x === wi) || add[x] - add[y])[0] : wi;
    S.last = { winner, first: wi, add, over, awards: awardsOf(S, wi) }; // winner: of the game when it is over, else of the round; first: who got rid of the cards
    (S.history = S.history || []).push({ round: S.round, winner: wi, add });
    S.phase = "roundEnd";
    S.unoWaits = [];
    log(S, over && S.goal > 0 ? `${S.players[winner].name} gewinnt das Spiel mit ${S.players[winner].score} Punkten!` : `${S.players[wi].name} gewinnt ${over ? "das Spiel" : "die Runde"}!`);
  }

  function unoPenalty(S, pi, events) {
    if (S.players[pi].hand.length !== 1) return; // hand changed meanwhile, nothing left to call
    draw(S, pi, 2);
    log(S, `${S.players[pi].name} hat nicht rechtzeitig „UNO!“ gerufen und zieht 2 Strafkarten.`);
    events.push({ t: "penalty", pi });
  }

  // Resolve UNO windows that ran out. Returns events; call it on a timer and before actions.
  function tick(S, now) {
    now = now || Date.now();
    const events = [];
    if (!S.unoWaits || !S.unoWaits.length) return events;
    if (S.phase === "roundEnd") { S.unoWaits = []; return events; }
    S.unoWaits = S.unoWaits.filter((w) => {
      if (now <= w.until + UNO_GRACE) return true;
      unoPenalty(S, w.pi, events);
      return false;
    });
    return events;
  }

  // Milliseconds until the next UNO window closes on the server side, or -1.
  function nextDeadline(S, now) {
    if (!S.unoWaits || !S.unoWaits.length) return -1;
    now = now || Date.now();
    return Math.max(0, Math.min(...S.unoWaits.map((w) => w.until + UNO_GRACE)) - now);
  }

  // Apply an action by player `pi`. Returns { ok, error?, events? }.
  // Actions: {t:"play", id, color?, target?} {t:"draw"} {t:"keep"} {t:"uno"} {t:"next"} {t:"skip"}
  function act(S, pi, a) {
    const fail = (error) => ({ ok: false, error, events });
    let events = [];
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");
    if (!Number.isInteger(pi) || !S.players[pi]) return fail("Unbekannter Spieler.");
    if (!S.unoWaits) S.unoWaits = [];
    const R = rulesOf(S);

    if (a.t === "uno") { // allowed any time during your own UNO window, even if it is not your turn
      const w = S.unoWaits.find((x) => x.pi === pi);
      if (!w || Date.now() > w.until + UNO_GRACE) return fail("Zu spät für UNO.");
      S.unoWaits = S.unoWaits.filter((x) => x !== w);
      log(S, `${S.players[pi].name} ruft UNO!`);
      return { ok: true, events: [{ t: "uno", pi }] };
    }
    if (!S.low) { S.low = true; S.history = []; S.players.forEach((p) => { p.score = 0; }); } // a game saved while the winner still collected the points: start counting anew
    events = tick(S);

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      if (S.last && S.last.over) { S.players.forEach((p) => { p.score = 0; }); S.round = 0; S.history = []; }
      startRound(S);
      return { ok: true, events };
    }
    if (a.t === "skip") { // host moves on when the current player is away
      if (S.phase !== "play" && S.phase !== "drawn") return fail("Gerade ist niemand dran.");
      log(S, `${S.players[S.cur].name} wird übersprungen.`);
      if (S.pending) { draw(S, S.cur, S.pending); events.push({ t: "took", pi: S.cur, n: S.pending }); S.pending = 0; }
      beginTurn(S, nextIdx(S, S.cur), events);
      return { ok: true, events };
    }

    if (a.t === "surrender") { // give up this round; the cards stay and count
      const q = S.players[pi];
      if (!q || q.out || S.phase === "roundEnd") return fail("Das geht gerade nicht.");
      q.out = true; (S.quits = S.quits || []).push(pi);
      S.unoWaits = S.unoWaits.filter((w) => w.pi !== pi);
      log(S, `${q.name} gibt diese Runde auf.`);
      events.push({ t: "surrender", pi });
      if (activeCount(S) === 1) { S.pending = 0; endRound(S, S.players.findIndex((x) => !x.out), events); return { ok: true, events }; }
      if (S.cur === pi) beginTurn(S, nextIdx(S, pi), events);
      return { ok: true, events };
    }

    if (S.phase !== "play" && S.phase !== "drawn") return fail("Gerade ist niemand dran.");
    const p = S.players[pi];
    if (!p) return fail("Unbekannter Spieler.");
    if (p.out) return fail("Du hast diese Runde aufgegeben.");

    if (a.t === "timeout") { // the server's turn clock ran out
      if (pi !== S.cur) return fail("Nicht dran.");
      log(S, `${p.name}: Zeit abgelaufen.`);
      events.push({ t: "timeout", pi });
      if (S.pending) { takePending(S, pi, events); if (S.cur !== pi) return { ok: true, events }; }
      else if (S.phase === "play") { const got = draw(S, pi, 1); if (got.length) events.push({ t: "drew", pi, id: got[0].id, n: 1 }); }
      beginTurn(S, nextIdx(S, pi), events);
      return { ok: true, events };
    }

    // a 7 with the house rule needs somebody else who is still playing to swap hands with
    const swaps = (c) => R.sevenZero && c.v === "7" && p.hand.length > 1;
    const badTarget = (c) => swaps(c) && !(Number.isInteger(a.target) && a.target !== pi && S.players[a.target] && !S.players[a.target].out);
    if (pi !== S.cur) {
      const c = a.t === "play" && p.hand.find((x) => x.id === a.id);
      if (!c || !canJumpIn(S, c)) return fail(`${S.players[S.cur].name} ist dran.`);
      if (badTarget(c)) return fail("Wähle, mit wem du die Hand tauschst."); // before the turn moves: a refused action changes nothing
      log(S, `${p.name} wirft rein!`);
      events.push({ t: "jump", pi });
      S.cur = pi; S.phase = "play"; S.drawnId = null; S.turn++;
    }

    if (a.t === "challenge") { // doubt the +4 that was just played on you
      if (!canChallenge(S, pi)) return fail("Hier gibt es nichts anzuzweifeln.");
      const d = S.d4, liar = S.players[d.pi];
      S.pending = 0; S.d4 = null;
      if (d.had) {
        draw(S, d.pi, 4);
        log(S, `${p.name} zweifelt an, und ${liar.name} hatte ${CNAME[d.color]}! ${liar.name} zieht 4 Karten, ${p.name} spielt normal weiter.`);
        events.push({ t: "challenge", pi, target: d.pi, won: true });
        events.push({ t: "took", pi: d.pi, n: 4 });
      } else {
        draw(S, pi, 6);
        log(S, `${p.name} zweifelt an, aber ${liar.name} hatte kein ${CNAME[d.color]}. ${p.name} zieht 6 Karten und setzt aus.`);
        events.push({ t: "challenge", pi, target: d.pi, won: false });
        events.push({ t: "took", pi, n: 6 });
        beginTurn(S, nextIdx(S, pi), events);
      }
      return { ok: true, events };
    }

    if (a.t === "draw") {
      if (S.phase !== "play") return fail("Du hast schon gezogen.");
      if (S.pending) { takePending(S, pi, events); return { ok: true, events }; }
      let last = null, n = 0;
      for (;;) {
        const got = draw(S, pi, 1);
        if (!got.length) break;
        n++; last = got[0];
        if (!R.drawUntil || canPlay(S, last)) break;
      }
      if (!last) {
        log(S, `${p.name} kann nicht ziehen, der Stapel ist leer.`);
        beginTurn(S, nextIdx(S, pi), events);
        return { ok: true, events };
      }
      // everybody saw it: nothing of this colour in the hand (lack: cards drawn since then per colour, -1 = nothing known)
      (p.lack = p.lack || [-1, -1, -1, -1])[COLORS.indexOf(S.color)] = canPlay(S, last) ? 1 : 0;
      const what = n === 1 ? "eine Karte" : `${n} Karten`;
      if (canPlay(S, last)) {
        S.phase = "drawn";
        S.drawnId = last.id;
        log(S, `${p.name} zieht ${what}.`);
      } else {
        log(S, `${p.name} zieht ${what} und ist fertig.`);
        beginTurn(S, nextIdx(S, pi), events);
      }
      events.push({ t: "drew", pi, id: last.id, n });
      return { ok: true, events };
    }

    if (a.t === "keep") {
      if (S.phase !== "drawn") return fail("Du hast noch nicht gezogen.");
      log(S, `${p.name} behält die gezogene Karte.`);
      beginTurn(S, nextIdx(S, pi), events);
      return { ok: true, events };
    }

    if (a.t === "play") {
      const i = p.hand.findIndex((x) => x.id === a.id);
      if (i < 0) return fail("Diese Karte hast du nicht.");
      const c = p.hand[i];
      if (S.phase === "drawn" && c.id !== S.drawnId) return fail("Nach dem Ziehen darfst du nur die gezogene Karte legen.");
      if (!canPlay(S, c)) {
        const t = top(S);
        if (S.pending) return fail(R.stack ? `Leg eine ${t.v === "d2" ? "+2 oder +4" : "+4"} drauf oder zieh ${S.pending} Karten.` : `Zieh ${S.pending} Karten vom Stapel.`);
        return fail(`Passt nicht. Gesucht: ${CNAME[S.color]} oder ${t.c === "w" ? "eine Farbwahl-Karte" : VNAME[t.v] || t.v}.`);
      }
      if (c.c === "w" && !COLORS.includes(a.color)) return fail("Bitte eine Farbe wählen.");
      if (badTarget(c)) return fail("Wähle, mit wem du die Hand tauschst.");
      const swap = swaps(c);

      // still waiting for your own UNO from earlier: you did not call it in time
      if (S.unoWaits.some((w) => w.pi === pi)) {
        S.unoWaits = S.unoWaits.filter((w) => w.pi !== pi);
        unoPenalty(S, pi, events);
      }

      const colorBefore = S.color, hadColor = p.hand.some((x) => x.c === colorBefore);
      p.hand.splice(i, 1);
      S.discard.push(c);
      S.color = c.c === "w" ? a.color : c.c;
      const st = stat(p); st.played++;
      if ((c.c !== "w" && !isNum(c)) || c.v === "d4") st.acts++;
      log(S, `${p.name} legt ${cardName(c)}${c.c === "w" ? ` und wünscht sich ${CNAME[a.color]}` : ""}.`);
      events.push({ t: "played", pi, id: c.id });

      if (p.hand.length && swap) {
        const o = S.players[a.target];
        [p.hand, o.hand] = [o.hand, p.hand]; [p.lack, o.lack] = [o.lack, p.lack];
        log(S, `${p.name} tauscht die Hand mit ${o.name}.`);
        events.push({ t: "swap", pi, with: a.target });
      }
      if (p.hand.length && R.sevenZero && c.v === "0") {
        const hands = S.players.map((x) => x.hand), lacks = S.players.map((x) => x.lack);
        S.players.forEach((x, k) => { if (!x.out) { const o = S.players[nextIdx(S, k)]; o.hand = hands[k]; o.lack = lacks[k]; } });
        log(S, "Alle geben ihre Hand in Spielrichtung weiter.");
        events.push({ t: "rotate" });
      }

      if (p.hand.length === 1) {
        S.unoWaits.push({ pi, until: Date.now() + UNO_MS, id: S.turn });
      }

      const n = activeCount(S);
      let steps = 1;
      if (c.v === "skip") { steps = 2; log(S, `${S.players[nextIdx(S, pi)].name} muss aussetzen.`); }
      if (c.v === "rev") {
        S.dir *= -1;
        if (n === 2) { steps = 2; log(S, `Richtungswechsel: ${S.players[nextIdx(S, pi)].name} setzt aus.`); }
        else log(S, "Die Spielrichtung dreht sich.");
      }
      if (c.v === "d2" || c.v === "d4") S.pending = (S.pending || 0) + (c.v === "d2" ? 2 : 4);

      if (p.hand.length === 0) {
        if ((S.places || []).length) { // somebody is through while the places are played out
          if (S.pending) { // a +2/+4 as the last card still has to be drawn by the next one
            const v = nextIdx(S, pi);
            draw(S, v, S.pending);
            events.push({ t: "took", pi: v, n: S.pending });
            log(S, `${S.players[v].name} zieht noch ${S.pending} Karten.`);
            S.pending = 0;
          }
          placeOut(S, pi, events);
          if (activeCount(S) <= 1) { S.pending = 0; endPlaces(S); return { ok: true, events }; }
          beginTurn(S, nextIdx(S, pi, steps), events);
          return { ok: true, events };
        }
        endRound(S, pi, events); return { ok: true, events };
      }
      beginTurn(S, nextIdx(S, pi, steps), events);
      S.d4 = c.v === "d4" && R.challenge && S.pending === 4 ? { pi, color: colorBefore, had: hadColor, turn: S.turn } : null;
      return { ok: true, events };
    }

    return fail("Unbekannte Aktion.");
  }

  // ---------- the profi: a rule of thumb ----------
  // Weights for two players and for a bigger table, found by many thousand rounds against the normal computer.
  // col: cards left in the colour, follow: something fits on it, tints: colours left in the hand, skip: keeps the turn (or skips
  // the next one), hunt/chase: the next one is nearly out, lack: the next one has nothing of the colour, rev: turns away from him.
  const PRO = {
    two: { col: 3.3, follow: 0.7, tints: 1.5, pts: 0.4, skip: 3.8, d2: -0.7, hunt: 18, rev: 0, wild: -33, d4: -34, chase: 34, lack: 3 },
    many: { col: 3.7, follow: 1, tints: 0.5, pts: 0.4, skip: 2.3, d2: 6, hunt: 25, rev: 1.3, wild: -31, d4: -38, chase: 27, lack: 3.3 }
  };
  // how surely somebody has nothing of a colour: it had to draw on it, and drew n cards since
  const sure = (p, c) => { const n = p && p.lack ? p.lack[COLORS.indexOf(c)] : -1; return n >= 0 ? Math.pow(0.75, n) : 0; };
  // Two players: skip and reverse (and +2/+4 when it costs the turn) keep the turn. Which card starts a way to empty the hand right now?
  function runOut(v, options) {
    const R = v.rules || {};
    if (v.players.filter((p) => !p.out).length !== 2 || v.hand.length > 6 || R.sevenZero || v.pending) return null;
    const again = (c) => c.v === "skip" || c.v === "rev" || (R.skipAfterDraw && !R.stack && !R.challenge && (c.v === "d2" || c.v === "d4"));
    const go = (hand, color, val) => !hand.length || hand.some((c) => (c.c === "w" || color === "w" || c.c === color || c.v === val) &&
      (hand.length === 1 || again(c)) && go(hand.filter((x) => x !== c), c.c, c.v));
    return options.find((c) => (v.hand.length === 1 || again(c)) && go(v.hand.filter((x) => x !== c), c.c, c.v)) || null;
  }
  // the best card and the colour to ask for
  function proPick(v, options) {
    const live = v.players.filter((p) => !p.out).length, w = live === 2 ? PRO.two : PRO.many, R = v.rules || {};
    const next = v.players[v.next], prev = v.players[nextIdx({ players: v.players, dir: -v.dir }, v.me)];
    const near = next.count <= 2 ? 1 : next.count === 3 ? 0.6 : 0, run = runOut(v, options);
    const tint = (hand, q) => w.col * hand.filter((x) => x.c === q).length + w.lack * sure(next, q);
    const best = (hand) => COLORS.map((q) => [tint(hand, q), q]).sort((x, y) => y[0] - x[0])[0];
    let pick = null, ps = -Infinity;
    for (const c of options) {
      const hand = v.hand.filter((x) => x !== c);
      let s;
      if (c === run) s = 1e6;
      else if (c.c === "w") s = best(hand)[0] + w.follow + (c.v === "d4" ? w.d4 : w.wild) + w.chase * near + (v.pending ? 40 : 0);
      else {
        s = tint(hand, c.c) + (hand.some((x) => x.c === c.c || x.v === c.v || x.c === "w") ? w.follow : 0);
        if (isNum(c)) s += w.pts * +c.v;
        else {
          const turn = c.v === "skip" || (c.v === "rev" && live === 2) || (c.v === "d2" && live === 2 && R.skipAfterDraw);
          if (turn) s += w.skip;
          if (c.v === "d2") s += w.d2;
          s += c.v === "rev" && live > 2 ? w.skip + w.rev * Math.max(-4, Math.min(4, prev.count - next.count)) : w.hunt * near;
        }
      }
      s -= w.tints * new Set(hand.filter((x) => x.c !== "w").map((x) => x.c)).size;
      if (s > ps) { ps = s; pick = c; }
    }
    return { c: pick, color: pick.c === "w" ? best(v.hand.filter((x) => x !== pick))[1] : null };
  }

  // ---------- the profi: tries its moves out ----------
  // Cards nobody showed it (the full deck without its own hand and the open cards) are dealt to the others at random, then every
  // move is played to the end of the round in the head, everybody playing sensibly. The move with the best average wins, a rule
  // of thumb (proPick) goes first and has to be beaten clearly. It works on the view, so it knows what a player at its seat can see.
  // Cards in here are numbers: colour * 16 + value (0-9, 10 skip, 11 reverse, 12 +2, 13 colour choice, 14 +4), colour 4 = wild.
  const SV = { skip: 10, rev: 11, d2: 12, wild: 13, d4: 14 };
  const small = (c) => (c.c === "w" ? 4 : COLORS.indexOf(c.c)) * 16 + (isNum(c) ? +c.v : SV[c.v]);
  const smallPts = (k) => { const v = k & 15; return v > 12 ? 50 : v > 9 ? 20 : v; };
  const MAX_STEPS = 24000, MAX_DEALS = 1200; // thinking time: a few milliseconds, always the same amount of work
  const M = { // the table the profi plays on in its head
    n: 0, hand: [], len: new Int32Array(10), deck: new Uint8Array(160), size: 0, mixed: 0, at: 0, cnt: new Int32Array(5), steps: 0
  };
  for (let i = 0; i < 10; i++) M.hand.push(new Uint8Array(200));
  function pull() { // the next card of the draw pile (mixed only as far as somebody looks), -1 = empty
    if (M.at >= M.size) return -1;
    if (M.at >= M.mixed) { const j = M.at + Math.floor(Math.random() * (M.size - M.at)), d = M.deck, t = d[M.at]; d[M.at] = d[j]; d[j] = t; M.mixed++; }
    return M.deck[M.at++];
  }
  function give(i, m) { for (; m > 0; m--) { const k = pull(); if (k < 0) return; M.hand[i][M.len[i]++] = k; } }

  // plays the round on from the table in M: returns the seat that wins, or -1 when it takes too long
  function playOut(R, cur, dir, color, topc, pending, k0, q0, limit) {
    const n = M.n, H = M.hand, L = M.len, cnt = M.cnt;
    let play = k0, q = q0;
    for (M.steps = 0; M.steps < limit; M.steps++) {
      const i = cur;
      if (play < 0) { // choose
        const h = H[i], next = (((i + dir) % n) + n) % n, nn = L[next], tv = topc & 15;
        let bs = -1e9;
        cnt[0] = cnt[1] = cnt[2] = cnt[3] = cnt[4] = 0;
        for (let x = 0; x < L[i]; x++) cnt[h[x] >> 4]++;
        for (let x = 0; x < L[i]; x++) {
          const k = h[x], c = k >> 4, v = k & 15;
          if (pending ? !(R.stack && (v === 14 || (v === 12 && tv === 12))) : !(c === 4 || c === color || v === tv)) continue;
          const s = c === 4 ? (v === 14 ? (nn <= 2 || pending ? 40 : -12) : nn <= 2 ? 20 : -8) : cnt[c] * 2 + (v > 9 ? (nn <= 3 ? 24 : 5) : v * 0.4) + 10;
          if (s > bs) { bs = s; play = k; }
        }
        if (play < 0 && pending) {
          give(i, pending); pending = 0;
          if (R.skipAfterDraw) cur = next;
          continue; // the same player goes on with the bigger hand
        }
        if (play < 0) {
          do {
            const k = pull();
            if (k < 0) break;
            h[L[i]++] = k; cnt[k >> 4]++;
            if (k >= 64 || k >> 4 === color || (k & 15) === tv) play = k;
          } while (play < 0 && R.drawUntil);
          if (play < 0) { cur = next; continue; }
        }
        if (play >= 64) { q = 0; for (let c = 1; c < 4; c++) if (cnt[c] > cnt[q]) q = c; }
      }
      // lay the card down
      const h = H[i], v = play & 15;
      let x = 0; while (h[x] !== play) x++;
      h[x] = h[--L[i]];
      topc = play; color = play >= 64 ? q : play >> 4; play = -1;
      if (L[i] && R.sevenZero && v === 7) {
        let o = -1;
        for (let j = 0; j < n; j++) if (j !== i && (o < 0 || L[j] < L[o])) o = j;
        const t = H[i], l = L[i]; H[i] = H[o]; L[i] = L[o]; H[o] = t; L[o] = l;
      } else if (L[i] && R.sevenZero && v === 0) {
        const oh = H.slice(0, n), ol = L.slice(0, n);
        for (let j = 0; j < n; j++) { const t = (((j + dir) % n) + n) % n; H[t] = oh[j]; L[t] = ol[j]; }
      }
      let far = 1;
      if (v === 10) far = 2;
      else if (v === 11) { dir = -dir; if (n === 2) far = 2; }
      else if (v === 12) pending += 2;
      else if (v === 14) pending += 4;
      if (!L[i]) { if (pending) give((((i + dir) % n) + n) % n, pending); return i; }
      cur = (((i + dir * far) % n) + n) % n;
    }
    return -1;
  }

  function proSuggest(v, options) {
    const seats = [];
    v.players.forEach((p, i) => { if (!p.out) seats.push(i); });
    const n = seats.length, me = seats.indexOf(v.me), R = v.rules || {}, first = proPick(v, options);
    const moves = [], seen = new Set();
    for (const c of [first.c].concat(options)) {
      const k = small(c);
      if (seen.has(k)) continue;
      seen.add(k);
      if (c.c !== "w") { moves.push({ c, k, q: k >> 4, color: null }); continue; }
      const own = COLORS.filter((q) => v.hand.some((x) => x.c === q));
      for (const q of own.length ? own : [first.color || "r"]) if (c !== first.c || q !== first.color) moves.push({ c, k, q: COLORS.indexOf(q), color: q });
      if (c === first.c) moves.unshift({ c, k, q: COLORS.indexOf(first.color), color: first.color });
    }
    if (v.phase === "drawn" || (!v.pending && !R.drawUntil)) moves.push(null); // keep the drawn card, or draw although something fits
    if (moves.length === 1 || n < 2) return first;
    const left = new Map();
    for (const c of buildDeck(!!R.chaos)) { const k = small(c); left.set(k, (left.get(k) || 0) + 1); }
    for (const c of v.hand.concat(v.top, v.recent || [])) { const k = small(c); left.set(k, (left.get(k) || 1) - 1); }
    M.size = 0; M.n = n;
    for (const [k, m] of left) for (let i = 0; i < m; i++) M.deck[M.size++] = k;
    const mine = v.hand.map(small), counts = seats.map((i) => v.players[i].count), lacks = seats.map((i) => v.players[i].lack);
    let live = moves.map((m, i) => i), steps = 0, deals = 0;
    // sum and sq: how much better than the rule of thumb (move 0) with the same cards
    const sum = moves.map(() => 0), sq = moves.map(() => 0), dealt = seats.map(() => new Uint8Array(200));
    while (steps < MAX_STEPS && deals < MAX_DEALS) {
      deals++;
      M.at = M.mixed = 0;
      for (let s = 0; s < n; s++) for (let x = 0; x < counts[s] && s !== me; x++) {
        let k = pull();
        const L = lacks[s];
        for (let t = 0; L && k >= 0 && k < 64 && L[k >> 4] >= 0 && x >= L[k >> 4] && t < 4; t++) { // it has shown that it has nothing of this colour: another card
          M.at--; const j = M.at + Math.floor(Math.random() * (M.size - M.at)), d = M.deck, o = d[M.at]; d[M.at] = d[j]; d[j] = o; k = d[M.at++];
        }
        dealt[s][x] = k < 0 ? 0 : k;
      }
      const start = M.at;
      let base = 0;
      for (const m of live) {
        const mv = moves[m];
        M.at = start;
        for (let s = 0; s < n; s++) {
          M.len[s] = counts[s];
          const h = M.hand[s], from = s === me ? mine : dealt[s];
          for (let x = 0; x < counts[s]; x++) h[x] = from[x];
        }
        if (!mv && v.phase !== "drawn") give(me, 1);
        const w = playOut(R, mv ? me : (((me + v.dir) % n) + n) % n, v.dir, COLORS.indexOf(v.color), small(v.top), v.pending || 0, mv ? mv.k : -1, mv ? mv.q : 0, 80 + 20 * n);
        steps += M.steps + 2;
        let u = w === me ? 1 : w < 0 ? 1 / n : 0;
        if (v.goal > 0) { // several rounds: only the points decide, the own cards against me, those of the others for me
          let mineP = 0, rest = 0;
          for (let s = 0; s < n; s++) { let p = 0; for (let x = 0; x < M.len[s]; x++) p += smallPts(M.hand[s][x]); if (s === me) mineP = p; else rest += p; }
          u = (Math.min(150, rest / (n - 1)) - Math.min(150, mineP)) / 100;
        }
        if (m === 0) base = u;
        sum[m] += u - base; sq[m] += (u - base) * (u - base);
      }
      if (deals % 100 === 0 && live.length > 1) { // give up on moves that are clearly behind the best one
        const err = (m) => Math.sqrt(sq[m] / deals) / Math.sqrt(deals), best = Math.max(...live.map((m) => sum[m] / deals));
        live = live.filter((m) => m === 0 || sum[m] / deals + 2 * err(m) > best);
        if (live.length === 1) break;
      }
    }
    let b = 0;
    for (const m of live) if (m && sum[m] / deals > (b ? sum[b] / deals : 0) && sum[m] / deals > Math.sqrt(sq[m]) / deals) b = m;
    return moves[b];
  }

  // The computer player, also used for the hint button. Works on a view, so it only
  // knows what that player could see.
  // level: "easy" plays any fitting card, "normal" plays by simple rules, "hard" tries its moves out
  // (and doubts a +4 mostly when it is close to winning itself: that is when people bluff)
  const fewest = (v) => { // who holds the fewest cards (to swap hands with)
    let t = -1;
    v.players.forEach((p, i) => { if (i !== v.me && !p.out && (t < 0 || p.count < v.players[t].count)) t = i; });
    return t;
  };
  function suggest(v, level) {
    if (!v || !v.hand) return null;
    if ((v.unoWaits || []).some((w) => w.pi === v.me)) return { t: "uno" };
    if ((v.phase !== "play" && v.phase !== "drawn") || v.cur !== v.me) return null;
    if (level && v.canChallenge && (level === "hard" ? v.hand.length <= 3 || Math.random() < 0.08 : level === "normal" && Math.random() < 0.2)) return { t: "challenge" };
    const stackOk = (c) => !v.pending || (v.rules && v.rules.stack && (v.top.v === "d2" ? c.v === "d2" || c.v === "d4" : c.v === "d4"));
    const fits = (c) => stackOk(c) && (c.c === "w" || c.c === v.color || c.v === v.top.v);
    let options = v.hand.filter(fits);
    if (v.phase === "drawn") options = options.filter((c) => c.id === v.drawnId);
    if (!options.length) return { t: v.phase === "drawn" ? "keep" : "draw" };
    const count = {};
    for (const c of v.hand) if (c.c !== "w") count[c.c] = (count[c.c] || 0) + 1;
    const nextCount = v.players[v.next] ? v.players[v.next].count : 7;
    if (level === "easy") {
      const c = options[Math.floor(Math.random() * options.length)];
      const a = { t: "play", id: c.id };
      if (c.c === "w") a.color = COLORS[Math.floor(Math.random() * 4)];
      if (c.v === "7" && v.rules && v.rules.sevenZero && v.hand.length > 1) a.target = v.players.findIndex((p, i) => i !== v.me && !p.out);
      return a;
    }
    if (level === "hard") {
      const m = proSuggest(v, options);
      if (!m) return { t: v.phase === "drawn" ? "keep" : "draw" };
      const a = { t: "play", id: m.c.id };
      if (m.color) a.color = m.color;
      if (m.c.v === "7" && v.rules && v.rules.sevenZero && v.hand.length > 1) a.target = fewest(v);
      return a;
    }
    const danger = nextCount <= 2;
    const score = (c) => {
      if (c.v === "d4") return danger || v.pending ? 40 : -12;
      if (c.v === "wild") return danger ? 20 : -8;
      let s = 10 + (count[c.c] || 0) * 2;
      if (c.v === "skip" || c.v === "rev" || c.v === "d2") s += nextCount <= 3 ? 24 : 5;
      if (isNum(c)) s += +c.v * 0.4; // get rid of expensive cards first
      return s;
    };
    const best = options.slice().sort((a, b) => score(b) - score(a))[0];
    const a = { t: "play", id: best.id };
    if (best.c === "w") {
      const left = v.hand.filter((c) => c.id !== best.id && c.c !== "w");
      const tally = {};
      for (const c of left) tally[c.c] = (tally[c.c] || 0) + 1;
      a.color = COLORS.slice().sort((x, y) => (tally[y] || 0) - (tally[x] || 0))[0];
    }
    if (best.v === "7" && v.rules && v.rules.sevenZero && v.hand.length > 1) {
      a.target = fewest(v);
    }
    return a;
  }

  // What player `pi` may see. pi = -1 shows no hand (spectator / hand-off screen).
  function view(S, pi) {
    const me = S.players[pi];
    return {
      players: S.players.map((p) => ({ name: p.name, count: p.hand.length, score: p.score, out: !!p.out, fin: p.fin || 0, bot: !!p.bot, avatar: p.avatar || "", lack: p.lack })),
      me: pi,
      hand: me ? me.hand.slice() : [],
      top: top(S),
      color: S.color, dir: S.dir, cur: S.cur,
      next: nextIdx(S, S.cur),
      phase: S.phase, drawnId: pi === S.cur ? S.drawnId : null,
      unoWaits: (S.unoWaits || []).map((w) => ({ pi: w.pi, id: w.id, ms: Math.max(0, w.until - Date.now()) })),
      rules: rulesOf(S), pending: S.pending || 0,
      deckCount: S.deck.length,
      recent: S.discard.slice(-6, -1).reverse(),
      canChallenge: pi >= 0 && canChallenge(S, pi),
      round: S.round, rid: S.uid, goal: S.goal, turn: S.turn,
      playOn: canPlayOn(S) ? S.players.filter((p) => !p.out && !p.fin).length : 0, log: S.log.slice(-40), last: S.last, history: S.history || []
    };
  }

  // events go to every phone: which card somebody drew is only for that player
  function redact(ev, viewer) {
    if (ev.t !== "drew" || ev.pi === viewer) return ev;
    const { id, ...rest } = ev;
    return rest;
  }

  return { redact, COLORS, CNAME, VNAME, UNO_MS, TURN_MS, AVATARS, BOT_NAMES, BOT_LEVELS, normBotLevel, botLevel, BOT_UNO, suggest, RULES, normRules, canJumpIn, newGame, startRound, act, tick, canPlayOn, playOn, nextDeadline, view, canPlay, cardName, isNum, points, nextIdx, buildDeck };
});
