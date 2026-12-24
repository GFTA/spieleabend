// Blackjack UI: single player (against the computer) and online rooms share one table renderer.
(() => {
  "use strict";
  const G = window.BlackjackGame;
  // An old cached game.js next to a new app.js: reload once without cache instead of breaking.
  if (!G || !G.botMove || !G.AVATARS) {
    let tried = false;
    try { tried = sessionStorage.getItem("blackjack.reloaded") === "1"; sessionStorage.setItem("blackjack.reloaded", "1"); } catch (e) {}
    if (!tried) { const u = new URL(location.href); u.searchParams.set("fresh", Date.now()); location.replace(u.toString()); }
    else document.body.insertAdjacentHTML("afterbegin", '<p style="padding:16px;margin:0;background:#e0393e;color:#fff;font-weight:700">Alte Version im Speicher. Bitte die Seite neu laden (oder den Browser-Cache leeren).</p>');
    return;
  }
  try { sessionStorage.removeItem("blackjack.reloaded"); } catch (e) {}
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const K = { local: "blackjack.v1", online: "blackjack.online", me: "blackjack.me", sound: "blackjack.sound", avatar: "blackjack.avatar", look: "blackjack.look", opp: "blackjack.opp" };
  const store = Spieleabend.store;

  // table design and size (shared, kit.js), applied before anything is drawn
  const LOOK = Spieleabend.look({ key: K.look, sizeLabel: "Kartengröße" });
  const myAvatar = Spieleabend.identity({ me: K.me, avatar: K.avatar, avatars: G.AVATARS });
  const avi = (a) => (a ? `<i class="av-i" aria-hidden="true">${a}</i>` : "");

  // the settings: [key, choices, check]; alone they are remembered in this browser, online the host picks them
  const list = (o) => Object.entries(o).map(([v, name]) => [+v, name]);
  const SETS = [["rounds", list(G.ROUNDS), G.normRounds], ["bank", list(G.BANKS), G.normBank], ["time", list(G.TIMES), G.normTime], ["level", list(G.LEVELS).sort((x, y) => (x[0] || 9) - (y[0] || 9)), G.normLevel]]; // "Zufällig" (0) last
  const conf = {};
  for (const [k, , norm] of SETS) conf[k] = norm(store.get("blackjack." + k));

  let mode = null;        // "local" | "online" | null
  let L = null;           // local engine state
  let R = null;           // last online room message
  let watching = false;   // in the waiting room, but watching the game that runs
  let V = null;           // view currently on screen
  let peek = false;       // game over, looking at the table
  let server = null;      // server info once found ({} when only the WebSocket answered)
  let serverState = "checking"; // "checking" | "ok" | "none"
  let confettiFor = null;
  const webHost = /^https?:$/.test(location.protocol);
  const HOME = window.HomeUI({ key: K.opp, min: 0, max: G.MAX_PLAYERS, botNames: G.BOT_NAMES, onChange: () => renderHome() });

  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const { toast, confetti, showBubble } = Spieleabend;
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } }; // unchanged parts keep their elements (and their animations)
  const DCOL = { 10: "#2f6fdd", 20: "#2fa35b", 50: "#d63c3c", 100: "#25252d", 500: "#8a46c9" };

  const { sfx, buzz, wake } = Spieleabend.sound({
    key: K.sound,
    effects: ({ tone, noise }) => ({
      card: () => { noise(0, 0.07, 0.2, 2600); tone(560, 0, 0.06, "triangle", 0.08, 400); },
      flip: () => { noise(0, 0.09, 0.22, 3000); tone(440, 0.04, 0.12, "triangle", 0.12, 660); },
      chip: () => { tone(2600, 0, 0.035, "triangle", 0.14); tone(3400, 0.028, 0.045, "triangle", 0.1); },
      chips: () => [0, 0.05, 0.1, 0.16].forEach((d, i) => tone(2400 + i * 260, d, 0.04, "triangle", 0.11)),
      back: () => tone(520, 0, 0.09, "triangle", 0.12, 340),
      knock: () => { tone(200, 0, 0.05, "triangle", 0.2); tone(200, 0.09, 0.05, "triangle", 0.2); },
      shuffle: () => { for (let i = 0; i < 6; i++) noise(i * 0.06, 0.06, 0.16, 1800 + i * 200); },
      bust: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(190, 0.14, 0.28, "sawtooth", 0.08); },
      natural: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.08, 0.22, "triangle", 0.15)),
      good: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.2, "triangle", 0.14)),
      lose: () => { tone(330, 0, 0.18, "sine", 0.1, 220); tone(220, 0.18, 0.34, "sine", 0.1, 150); },
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle", 0.15)),
      pop: () => tone(740, 0, 0.06, "sine", 0.12),
      tick: () => tone(1200, 0, 0.04, "square", 0.05),
      turn: () => { tone(660, 0, 0.12); tone(880, 0.12, 0.18); },
      bad: () => { tone(300, 0, 0.14, "sawtooth", 0.08); tone(200, 0.14, 0.24, "sawtooth", 0.08); }
    })
  });

  // ---------- cards and chips. Every card on the table has a key: "seat:hand:place", the dealer is seat "d" ----------
  const RANKS = { 1: "A", 11: "B", 12: "D", 13: "K" }, SUITS = ["♥︎", "♦︎", "♠︎", "♣︎"], NAMES = ["Herz", "Karo", "Pik", "Kreuz"];
  const BACK = '<span class="card back"></span>';
  const cardHTML = (id, k) => (id == null ? `<span class="card back"${k ? ` data-k="${k}"` : ""}></span>`
    : `<span class="card s${G.suitOf(id)}"${k ? ` data-k="${k}"` : ""} role="img" aria-label="${NAMES[G.suitOf(id)]} ${RANKS[G.rankOf(id)] || G.rankOf(id)}"><b>${RANKS[G.rankOf(id)] || G.rankOf(id)}</b><i>${SUITS[G.suitOf(id)]}</i></span>`);
  const cardEl = (k) => $(`#felt [data-k="${k}"]`);
  const rectOr = (el) => (el ? Cards.rectOf(el) : null);
  // an amount as little stacks, the big chips on the left
  function chipsHTML(amount) {
    const cols = []; let rest = amount;
    for (const d of G.DENOMS.slice().reverse()) { const n = Math.floor(rest / d); rest -= n * d; if (n) cols.push([d, n]); }
    if (!cols.length && amount > 0) cols.push([10, 1]);
    return `<span class="chips" aria-hidden="true">${cols.slice(0, 3).map(([d, n]) => `<span class="chipcol">${`<i class="ch c${d}"></i>`.repeat(Math.min(5, n))}</span>`).join("")}</span>`;
  }

  // cards in the air: a hand only counts what has landed
  const air = new Map();
  const landed = (k) => !((air.get(k) || 0) > performance.now());
  const fl = Cards.flights({
    resolve(d) { const el = cardEl(d.k); return el ? { rect: Cards.rectOf(el), hide: el } : null; },
    off: () => $("#game").hidden,
    onLand(f) { air.delete(f.dst.k); if (V) renderSums(); }
  });
  function send(k, o) {
    if (!o.src || Cards.reduced()) return;
    air.set(k, performance.now() + (o.delay || 0) + o.dur + 60);
    fl.add({ dst: { k }, delay: 0, ...o });
  }
  const fromShoe = (k, id, delay, dur = 430) => { send(k, { src: rectOr($("#shoe .card:last-child")), html: BACK, flipTo: id == null ? null : cardHTML(id), delay, dur }); setTimeout(() => sfx("card"), delay); };
  // chips on the move: round tokens from one place to another
  const spotRect = (el, s = 26) => { if (!el) return null; const r = el.getBoundingClientRect(), left = r.left + r.width / 2 - s / 2, top = r.top + r.height / 2 - s / 2; return r.width ? { left, top, width: s, height: s, right: left + s, bottom: top + s } : null; };
  function tokens(from, to, n, amt, delay = 0) {
    if (!from || !to) return;
    const c = DCOL[G.DENOMS.slice().reverse().find((d) => d <= amt) || 10];
    for (let i = 0; i < n; i++) Cards.fly({ rect: { ...from, left: from.left + (i % 3 - 1) * 9 }, to, html: `<span class="token" style="--dc:${c}"></span>`, delay: delay + i * 60, dur: 460 });
  }
  const plateOf = (pi) => (V && pi === V.me ? $("#mePlate") : $(`#seats .plate[data-seat="${pi}"]`));
  const boxOf = (pi) => (V && pi === V.me ? $("#myBox") : $(`#seats [data-box="${pi}"]`));

  // ---------- events → feedback (every move is animated, also the computer's and other people's) ----------
  let flyups = {}, flyT = null, betFrom = null;
  function handleEvents(events, v) {
    if (!v) return;
    const nm = (pi) => (pi === v.me ? "Du" : v.players[pi].name);
    for (const ev of events || []) {
      if (ev.t === "bet") { tokens(ev.pi === v.me && betFrom ? betFrom : spotRect(plateOf(ev.pi)), spotRect(boxOf(ev.pi)), 1, ev.amt); betFrom = null; sfx("chip"); }
      else if (ev.t === "undo") { tokens(spotRect(boxOf(ev.pi)), spotRect(plateOf(ev.pi)), 1, ev.amt); sfx("back"); }
      else if (ev.t === "ready") { if (ev.pi !== v.me) sfx("pop"); }
      else if (ev.t === "deal") {
        air.clear();
        if (!Cards.reduced()) { dealT = performance.now() + (ev.seats.length * 2 + 2) * G.DEAL_MS + 350; setTimeout(() => { if (V) render(); }, dealT - performance.now() + 20); }
        const order = [...ev.seats, "d"];
        for (let c = 0; c < 2; c++) order.forEach((s, i) => fromShoe(`${s}:0:${c}`, s === "d" ? v.dealer[c] : v.players[s].hands[0].cards[c], (c * order.length + i) * G.DEAL_MS));
        setTimeout(() => { if (V && V.rid === v.rid && V.round === v.round && V.players.some((p) => p.hands.some((h) => h.st === "bj"))) sfx("natural"); }, order.length * 2 * G.DEAL_MS + 450);
      }
      else if (ev.t === "peek") toast("Der Dealer hat keinen Blackjack.");
      else if (ev.t === "insure") { if (ev.on) { tokens(spotRect(plateOf(ev.pi)), spotRect(boxOf(ev.pi)), 1, v.players[ev.pi].ins); sfx("chip"); } else sfx("pop"); }
      else if (ev.t === "card") {
        if (ev.dbl) { tokens(spotRect(plateOf(ev.pi)), spotRect(boxOf(ev.pi)), 2, v.players[ev.pi].hands[ev.h].bet / 2); sfx("chips"); }
        fromShoe(`${ev.pi}:${ev.h}:${v.players[ev.pi].hands[ev.h].cards.length - 1}`, ev.id, ev.dbl ? 260 : 0);
        if (ev.bust) setTimeout(() => { sfx("bust"); if (ev.pi === v.me) buzz([60, 40, 90]); }, ev.dbl ? 700 : 440);
      }
      else if (ev.t === "stand") sfx("knock");
      else if (ev.t === "split") {
        const hs = v.players[ev.pi].hands;
        send(`${ev.pi}:${ev.h + 1}:0`, { src: rectOr(cardEl(`${ev.pi}:${ev.h}:1`)), html: cardHTML(hs[ev.h + 1].cards[0]), dur: 360 });
        tokens(spotRect(plateOf(ev.pi)), spotRect(boxOf(ev.pi)), 2, hs[ev.h].bet); sfx("chips");
        ev.ids.forEach((id, i) => fromShoe(`${ev.pi}:${ev.h + i}:1`, id, 380 + i * 240));
      }
      else if (ev.t === "hole") {
        send("d:0:1", { src: rectOr(cardEl("d:0:1")), html: BACK, flipTo: cardHTML(ev.id), dur: 520 });
        sfx("flip"); if (ev.bj) setTimeout(() => sfx("lose"), 600);
      }
      else if (ev.t === "dcard") { fromShoe(`d:0:${v.dealer.length - 1}`, ev.id, 0, 480); if (ev.bust) setTimeout(() => sfx("good"), 560); }
      else if (ev.t === "pay") {
        flyups = {};
        for (const w of ev.wins) {
          const net = w.back - w.stake; flyups[w.pi] = net;
          if (net > 0) tokens(spotRect($("#dealer")), spotRect(plateOf(w.pi)), Math.min(6, 2 + Math.round(net / 60)), net, 150);
          else if (net < 0) tokens(spotRect(boxOf(w.pi)), spotRect($("#dealer")), 3, -net, 150);
        }
        clearTimeout(flyT); flyT = setTimeout(() => { flyups = {}; }, 2900);
        const m = ev.wins.find((w) => w.pi === v.me), net = m ? m.back - m.stake : 0;
        sfx(net > 0 ? "win" : net < 0 ? "lose" : "chips"); if (net > 0) buzz([40, 60, 40]);
      }
      else if (ev.t === "open") { // the used cards go away before the new round
        const to = rectOr($("#tray"));
        if (to) $$("#felt [data-k]").forEach((el, i) => Cards.fly({ rect: Cards.rectOf(el), html: el.outerHTML.replace(/data-k="[^"]*"/, ""), frames: [{ transform: "none", opacity: 1 }, { transform: `translate(${to.left - el.getBoundingClientRect().left}px,${to.top - el.getBoundingClientRect().top}px) rotate(-30deg) scale(.7)`, opacity: 0 }], delay: i * 14, dur: 420 }));
        sfx("card");
      }
      else if (ev.t === "shuffle") { toast("Der Dealer mischt neu."); sfx("shuffle"); setTimeout(() => { const r = rectOr($("#shoe .card:last-child")); if (r) Cards.shuffle(r, { html: BACK }); }, 60); }
      else if (ev.t === "timeout") toast(ev.pi === v.me ? "Zeit abgelaufen, du bleibst." : `${nm(ev.pi)}: Zeit abgelaufen.`);
      else if (ev.t === "skip") toast(ev.pi === v.me ? "Du wurdest übersprungen." : `${nm(ev.pi)} wird übersprungen.`);
      else if (ev.t === "giveup") toast(ev.pi === v.me ? "Du hast den Tisch verlassen." : `${nm(ev.pi)} verlässt den Tisch.`);
      else if (ev.t === "end") setTimeout(() => sfx(!ev.winners.length ? "lose" : "win"), 400);
    }
  }
  // while the round is dealt nobody can act yet, also when the first card already lies there
  let dealT = 0;
  const dealing = () => performance.now() < dealT;
  function tidy() { dealT = 0; fl.clear(); air.clear(); flyups = {}; }

  // ---------- actions ----------
  function doAct(a) {
    if (mode === "local") {
      const res = G.act(L, 0, a); // alone, the person is seat 0
      if (!res.ok) { toast(res.error); sfx("bad"); return false; }
      handleEvents(res.events, G.view(L, 0));
      store.set(K.local, L);
      render();
      scheduleBot();
      return true;
    }
    if (mode === "online") {
      if (!wsSend({ t: "act", a })) { toast("Keine Verbindung zum Server."); return false; }
      return true;
    }
    return false;
  }

  // single player: the computers and the clock run in the browser (online the server does both)
  let botT = null, botKey = null;
  const held = () => !$("#menu").hidden || !!(window.Tutorial && Tutorial.held());
  function scheduleBot() {
    const p = mode === "local" && L ? G.botPlan(L) : null;
    if (!p) { clearTimeout(botT); botT = null; botKey = null; return; }
    if (p.key === botKey && botT) return;
    clearTimeout(botT); botKey = p.key;
    botT = setTimeout(() => {
      botT = null;
      if (mode !== "local" || !L) return;
      if (held()) { botKey = null; scheduleBot(); return; } // paused while the menu or an explaining card of the tutorial is open
      const a = G.botMove(L, p.pi), res = a ? G.act(L, p.pi, a) : null;
      if (res && res.ok) { handleEvents(res.events, G.view(L, 0)); store.set(K.local, L); render(); }
      botKey = null;
      scheduleBot();
    }, p.delay);
  }
  function stopLocal() { clearTimeout(botT); botT = null; botKey = null; store.del(K.local); L = null; mode = null; }
  setInterval(() => {
    if (mode !== "local" || !L) return;
    if (held()) { if (L.until) L.until += 200; return; } // the clock waits too
    const ev = G.tick(L);
    if (ev.length) { handleEvents(ev, G.view(L, 0)); store.set(K.local, L); render(); }
    scheduleBot();
  }, 200);

  // ---------- rendering ----------
  function showScreen(id) { for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id; }
  function render() {
    if (mode === "local" && L) {
      V = G.view(L, 0);
      showScreen("game"); renderGame();
    } else if (mode === "online" && R) {
      const meM = R.members[R.you], waiting = !!(R.view && meM && meM.lobby);
      if (!waiting) watching = false;
      if (!R.view || (waiting && !watching)) { V = null; tidy(); showScreen("lobby"); UI.renderLobby(); $("#roundEnd").hidden = true; }
      else { V = R.view; showScreen("game"); renderGame(); }
    } else {
      V = null; tidy();
      $("#roundEnd").hidden = true;
      showScreen("home"); renderHome();
    }
    UI.update();
  }
  const awayOf = (i) => { const m = mode === "online" && R ? R.members[i] : null; return !!m && !m.online; };

  // what a hand is worth right now, as far as its cards lie on the table
  function sumOf(cards, k, h) {
    const seen = cards.filter((c, i) => c != null && landed(`${k}:${i}`)), all = seen.length === cards.length;
    if (!seen.length) return ["", ""];
    const t = G.total(seen);
    if (h && all) {
      const net = h.res ? (h.res === "bj" ? h.bet * 1.5 : h.res === "win" ? h.bet : h.res === "push" ? 0 : -h.bet) : null;
      if (h.st === "bj") return [`Blackjack${net == null ? "" : net ? ` +${net}` : " ±0"}`, "bj"];
      if (net != null && h.st !== "bust") return [net > 0 ? `${t.sum} · +${net}` : net < 0 ? `${t.sum} · −${-net}` : `${t.sum} · ±0`, net > 0 ? "win" : net < 0 ? "lose" : ""];
      if (t.sum > 21) return [`${t.sum} überkauft`, "lose"];
    }
    if (!h && all && G.isBJ(cards)) return ["Blackjack", "bj"];
    if (!h && t.sum > 21) return [`${t.sum} überkauft`, "win"];
    return [t.soft && t.sum < 21 && (!h || h.st === "play") && !V.open ? `${t.sum - 10}/${t.sum}` : String(t.sum), ""];
  }
  function renderSums() {
    for (const el of $$("#felt .sum")) {
      const [s, h] = el.dataset.s.split(":"), hand = s === "d" ? null : V.players[+s] && V.players[+s].hands[+h];
      const [text, cls] = s === "d" ? sumOf(V.dealer, "d:0", null) : hand ? sumOf(hand.cards, `${s}:${h}`, hand) : ["", ""];
      if (el.textContent !== text) el.textContent = text;
      if (el.className !== "sum " + cls) el.className = "sum " + cls;
    }
  }

  const canBet = () => !!V && V.phase === "bet" && V.me >= 0 && !V.players[V.me].out;
  const myTurn = () => !!V && V.phase === "play" && V.cur === V.me && V.me >= 0 && !dealing();
  function boxHTML(i) {
    const p = V.players[i], mine = i === V.me;
    if (!p.hands.length) {
      const can = mine && canBet() && !p.ready && !p.bet;
      const inner = p.bet ? `${chipsHTML(p.bet)}<span>${p.bet}</span>` : "";
      return mine ? `<button type="button" class="spot${can ? " can" : ""}" id="mySpot" aria-label="Dein Einsatz: ${p.bet}">${inner}</button>` : `<span class="spot">${inner}</span>`;
    }
    const turn = V.phase === "play" && V.cur === i && !dealing();
    return p.hands.map((h, k) => `<div class="hand${turn && V.hi === k ? " on" : turn && p.hands.length > 1 ? " idle" : ""}"><div class="cards">${h.cards.map((c, j) => cardHTML(c, `${i}:${k}:${j}`)).join("")}</div><span class="sum" data-s="${i}:${k}"></span>` +
      `<span class="stake">${chipsHTML(h.bet)}<span>${h.bet}${p.ins && !k ? ` +${p.ins}` : ""}</span></span></div>`).join("");
  }
  const short = (p) => (p.bot ? p.name.split(" ").pop() : p.name); // computers go by the last word of their name, as in the waiting room
  function plateHTML(i) {
    const p = V.players[i], fly = flyups[i];
    return `<span class="pav" aria-hidden="true">${p.avatar}</span><span class="pinfo"><span class="pname">${esc(short(p))}</span><span class="pchips">${p.out ? "weg" : `<i class="coin"></i>${p.chips}`}</span></span>` +
      ((V.phase === "bet" || V.phase === "insure") && p.ready && !p.out && !p.broke ? '<span class="ok" title="Fertig">✓</span>' : "") + (fly ? `<span class="flyup${fly < 0 ? " neg" : ""}">${fly > 0 ? "+" : "−"}${Math.abs(fly)}</span>` : "");
  }
  const plateCls = (i) => `plate${V.phase === "play" && V.cur === i && !dealing() ? " active" : ""}${awayOf(i) ? " away" : ""}`;

  let clockKey = null, lowT = null, lastTurn = null;
  function renderClock() {
    const bar = $("#clock"), on = V.total > 0 && V.left > 0, key = `${V.rid}:${V.round}:${V.phase}:${V.seq}`;
    bar.classList.toggle("off", !on);
    if (key === clockKey) return;
    clockKey = key; bar.classList.remove("low"); clearTimeout(lowT);
    const i = bar.firstElementChild;
    i.getAnimations().forEach((a) => a.cancel());
    if (!on) return;
    i.animate([{ transform: `scaleX(${Math.min(1, V.left / V.total)})` }, { transform: "scaleX(0)" }], { duration: V.left, fill: "forwards" });
    lowT = setTimeout(() => { if (clockKey !== key || !V) return; bar.classList.add("low"); if (myTurn() || (canBet() && !V.players[V.me].ready)) sfx("tick"); }, Math.max(0, V.left - 6000));
  }

  function renderGame() {
    if (V.phase !== "roundEnd") peek = false;
    const me = V.me >= 0 ? V.players[V.me] : null, over = V.phase === "roundEnd";
    $("#roundInfo").innerHTML = `Runde <b>${V.round}</b>/${V.rounds}`;
    put($("#dealer"), `<div class="cards">${V.dealer.map((c, i) => cardHTML(c, `d:0:${i}`)).join("")}</div><span class="sum" data-s="d:0"></span>`);

    // the others around the table, starting with whoever sits after me
    const n = V.players.length, seats = V.players.map((_, k) => (Math.max(0, V.me) + k) % n).filter((i) => i !== V.me);
    const box = $("#seats");
    if (box.dataset.k !== seats.join()) { box.dataset.k = seats.join(); box._h = null; box.innerHTML = seats.map((i, j) => `<div class="oseat" data-i="${i}" style="--a:${seats.length > 1 ? (((j * 2) / (seats.length - 1) - 1) ** 2).toFixed(2) : 0}"><div class="plate" data-seat="${i}"></div><div class="box" data-box="${i}"></div></div>`).join(""); }
    for (const i of seats) {
      const s = box.querySelector(`[data-i="${i}"]`), pl = s.firstElementChild, bx = s.lastElementChild;
      s.classList.toggle("gone", V.players[i].out || V.players[i].broke);
      if (pl.className !== plateCls(i)) pl.className = plateCls(i);
      put(pl, plateHTML(i));
      bx.className = "box n" + V.players[i].hands.length; put(bx, boxHTML(i));
    }
    $("#myBox").hidden = !me; $("#mePlate").hidden = !me;
    if (me) {
      put($("#myBox"), `<div class="box n${me.hands.length}">${boxHTML(V.me)}</div>`);
      $("#mePlate").dataset.seat = V.me; $("#mePlate").className = plateCls(V.me); put($("#mePlate"), plateHTML(V.me));
    }
    renderSums(); renderClock(); renderDock(me, over);

    const turn = myTurn(), key = `${V.rid}:${V.turn}`;
    Spieleabend.mine(turn && V.players.length > 1);
    if (turn && lastTurn !== key && V.players.length > 1) { sfx("turn"); buzz([40, 60, 40]); }
    if (turn) lastTurn = key;

    $("#roundEnd").hidden = !over || peek;
    if (over) {
      if (!peek) renderRoundEnd();
      const k = `${V.rid}:${V.last.winners.join(",")}`; // the game's own number first: the same key never comes twice
      if (confettiFor !== k) {
        confettiFor = k; record(k);
        if (V.last.winners.length && (V.me < 0 || V.last.winners.includes(V.me))) setTimeout(() => confetti(), 700);
      }
    }
    fl.run(); // the cards handleEvents sent on their way fly now, onto the freshly drawn table
  }

  function renderDock(me, over) {
    const turn = myTurn(), ins = V.phase === "insure" && !!me && !me.ready && !dealing(), bet = canBet() && !me.broke, pay = V.phase === "pay";
    let who = "", hint = "";
    const last = V.log[V.log.length - 1] || "";
    if (over) who = "Spiel vorbei";
    else if (dealing()) who = "Der Dealer gibt";
    else if (V.phase === "bet") {
      who = !me ? "Du schaust zu" : me.out || me.broke ? "Keine Chips mehr" : me.ready ? "Warte auf die anderen" : me.bet ? `Einsatz ${me.bet}` : "Bitte setzen";
      hint = !me || me.ready ? "" : me.bet ? "" : "Tippe auf einen Chip.";
    } else if (ins) { who = "Versicherung?"; hint = `Kostet ${me.hands[0].bet / 2}, zahlt bei einem Blackjack ${me.hands[0].bet}.`; }
    else if (V.phase === "insure") who = "Der Dealer hat ein Ass";
    else if (turn) { who = me.hands.length > 1 ? `Du bist dran, Hand ${V.hi + 1}` : "Du bist dran"; }
    else if (V.phase === "play") { who = `${V.players[V.cur].name} ist dran`; hint = last; }
    else if (V.phase === "dealer") { who = "Der Dealer ist dran"; hint = V.open ? last : ""; }
    else if (pay) { const r = me && me.result; who = !r ? "Ausgezahlt" : r.net > 0 ? `Gewonnen: +${r.net}` : r.net < 0 ? `Verloren: −${-r.net}` : "Einsatz zurück"; }
    $("#whoName").textContent = who; $("#whoHint").textContent = hint;
    $("#dock").classList.toggle("myturn", turn || ins || (bet && !me.ready));

    const row = turn ? "playRow" : ins ? "insRow" : pay || over ? "nextRow" : V.phase === "bet" ? "betRow" : V.phase === "insure" ? "insRow" : "playRow";
    for (const id of ["betRow", "insRow", "playRow", "nextRow"]) $("#" + id).hidden = id !== row || !me;
    put($("#denoms"), G.DENOMS.map((d) => `<button type="button" class="denom" data-chip="${d}" style="--dc:${DCOL[d]}" aria-label="Chip ${d}"${bet && me.chips >= d ? "" : " disabled"}>${d}</button>`).join(""));
    $("#undoBtn").disabled = !bet || !me.bet;
    $("#rebetBtn").disabled = !bet || !!me.bet || !me.prev || me.prev > me.chips;
    $("#dealBtn").disabled = !bet || me.ready;
    $("#dealBtn").textContent = !me || me.bet || !bet ? "Geben" : "Aussetzen";
    $("#dealBtn").classList.toggle("btn-primary", !!me && me.bet > 0);
    $("#insYes").disabled = $("#insNo").disabled = !ins;
    const o = turn ? V.opts : null;
    $("#hitBtn").disabled = $("#standBtn").disabled = !o;
    $("#doubleBtn").disabled = !o || !o.double; $("#splitBtn").disabled = !o || !o.split;
    $("#hintBtn").hidden = !turn;
    $("#goBtn").hidden = over; $("#goBtn").disabled = !pay || !me || me.ready;
    $("#resultBtn").hidden = !(over && peek);
    $("#reactBtn").hidden = mode !== "online";
    $("#keys").innerHTML = turn ? "<kbd>K</kbd> Karte · <kbd>B</kbd> bleiben · <kbd>V</kbd> verdoppeln · <kbd>T</kbd> teilen · <kbd>H</kbd> Tipp" : bet && !me.ready ? "<kbd>1</kbd> bis <kbd>5</kbd> Chip · <kbd>R</kbd> wie zuletzt · <kbd>Z</kbd> zurück · <kbd>Leertaste</kbd> geben" : "";
  }

  // ---------- input ----------
  const MOVES = { hitBtn: "hit", standBtn: "stand", doubleBtn: "double", splitBtn: "split" };
  for (const id in MOVES) $("#" + id).addEventListener("click", () => { if (myTurn()) { buzz(10); doAct({ t: MOVES[id] }); } });
  function chip(amt, from) {
    if (!canBet()) return;
    if (V.players[V.me].chips < amt) { toast("Dafür reichen deine Chips nicht."); return; }
    betFrom = from; buzz(8);
    if (!doAct({ t: "bet", amt })) betFrom = null;
  }
  $("#undoBtn").addEventListener("click", () => doAct({ t: "undo" }));
  $("#rebetBtn").addEventListener("click", () => doAct({ t: "rebet" }));
  $("#dealBtn").addEventListener("click", () => doAct({ t: "ready" }));
  $("#goBtn").addEventListener("click", () => doAct({ t: "ready" }));
  $("#insYes").addEventListener("click", () => doAct({ t: "insure", on: true }));
  $("#insNo").addEventListener("click", () => doAct({ t: "insure", on: false }));
  $("#myBox").addEventListener("click", (e) => { if (e.target.closest("#mySpot") && canBet() && V.players[V.me].bet) doAct({ t: "undo" }); }); // a tap on my stack takes the last chip back
  // a chip is tapped or pulled onto the table
  Cards.dnd({
    root: "#denoms",
    grab(e) { const b = e.target.closest(".denom"); return b && !b.disabled ? { el: b, amt: +b.dataset.chip } : null; },
    target: (under) => (under && under.closest("#felt") ? { el: $("#mySpot"), ok: true } : null),
    zones: () => ($("#mySpot") ? [{ el: $("#mySpot"), ok: true }] : []),
    drop(s, t, rect) { chip(s.amt, rect); return true; },
    onEnd(dirty, s) { s.el.classList.remove("cd-dragging"); },
    tap(e) { const b = e.target.closest(".denom"); if (b && !b.disabled) chip(+b.dataset.chip, spotRect(b, 40)); }
  });
  const ADVICE = { hit: "Noch eine Karte.", stand: "Bleiben.", double: "Verdoppeln.", split: "Teilen." };
  function hint() { if (myTurn()) { const h = V.players[V.me].hands[V.hi]; toast("Tipp: " + ADVICE[G.advise(h.cards, V.dealer[0], V.opts)]); } }
  $("#hintBtn").addEventListener("click", hint);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const open = ["#menu", "#reactBar"].find((s) => !$(s).hidden);
    if (e.key === "Escape") { if (open) $(open).hidden = true; return; }
    if (open || !V || $("#game").hidden || !$("#roundEnd").hidden) return;
    const k = e.key.toLowerCase(), press = (id) => { const b = $("#" + id); if (!b.hidden && !b.disabled && !b.closest(".row[hidden]")) { e.preventDefault(); b.click(); } };
    if (k === " " || k === "enter") { if (e.target.closest("button")) return; press(V.phase === "bet" ? "dealBtn" : "goBtn"); }
    else if (myTurn()) { const id = { k: "hitBtn", b: "standBtn", v: "doubleBtn", t: "splitBtn", h: "hintBtn" }[k]; if (id) press(id); }
    else if (canBet()) { if (/^[1-5]$/.test(k)) { const b = $$("#denoms .denom")[k - 1]; if (b && !b.disabled) chip(+b.dataset.chip, spotRect(b, 40)); } else if (k === "r") press("rebetBtn"); else if (k === "z") press("undoBtn"); }
  });

  // ---------- result ----------
  function scoreList(box, winners) {
    box.innerHTML = V.players.map((p, i) => [G.worth(p, V.phase), p, i]).sort((a, b) => b[0] - a[0]).map(([chips, p, i]) =>
      `<li data-seat="${i}" class="${winners.includes(i) ? "win" : ""}"><span>${avi(p.avatar)}${esc(p.name)}${mode === "online" && i === V.me ? " (du)" : ""}<small>${p.naturals ? `${p.naturals}× Blackjack` : ""}</small></span><b>${chips}</b></li>`).join("");
  }
  function renderRoundEnd() {
    const w = V.last.winners, solo = V.players.length === 1;
    $("#reLabel").textContent = "Spiel vorbei";
    $("#reTitle").textContent = !w.length ? "Die Bank gewinnt!" : w.length > 1 ? `${w.map((i) => (i === V.me ? "Du" : V.players[i].name)).join(" und ")} gewinnen!` : `${w[0] === V.me ? "Du gewinnst" : `${V.players[w[0]].name} gewinnt`}!`;
    $("#reText").textContent = solo ? `Gestartet mit ${V.bank} Chips, nach ${V.round} Runden sind es ${V.last.chips[0]}.` : `Nach ${V.round} Runden zählen die Chips.`;
    scoreList($("#reScores"), w);
    UI.roundEndFooter({ over: true, next: "Nochmal" });
  }
  function record(key) {
    const i = mode === "online" ? V.me : 0;
    if (i >= 0) profile.result("blackjack", key, { won: V.last.winners.includes(i), online: mode === "online" });
  }
  const menuLine = () => `Runde ${V.round} von ${V.rounds}. Wer am Ende die meisten Chips hat, gewinnt.`;
  $("#resultBtn").addEventListener("click", () => { peek = false; render(); });

  // ---------- reactions (online) ----------
  function bubble(pi, e, who) {
    const host = (pi >= 0 && $$(`.plate[data-seat="${pi}"]`).find((x) => x.offsetParent)) || $("#dock");
    const b = document.createElement("span");
    b.className = "bubble" + (e.length > 3 ? " say" : ""); b.textContent = pi < 0 && who ? `${who}: ${e}` : e;
    showBubble(host, b);
    setTimeout(() => b.remove(), 2800);
    sfx("pop");
  }
  $("#reactBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#reactBar").hidden = !$("#reactBar").hidden; });
  $("#reactBar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-e]"); if (!b) return;
    $("#reactBar").hidden = true;
    wsSend({ t: "react", e: b.dataset.e });
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactBar, #reactBtn")) $("#reactBar").hidden = true; });

  // ---------- start screen, waiting room and menu: shared (home-ui.js, room-ui.js), plus this game's own parts ----------
  const segHTML = (items, cur) => items.map(([v, a, b]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${a}${b ? `<small>${b}</small>` : ""}</button>`).join("");
  function renderHome() {
    LOOK.render();
    for (const [k, items] of SETS) if ($(`#${k}Local`)) $(`#${k}Local`).innerHTML = segHTML(items, conf[k]);
    const s = store.get(K.local);
    HOME.resume(s && s.players ? `${s.players.map((p) => p.name).join(", ")} · Runde ${s.round}` : "");
    HOME.render();
  }
  const profile = Spieleabend.profile;
  const UI = window.RoomUI({
    room: () => R, view: () => V, mode: () => mode, server: () => server,
    watching: (v) => (v === undefined ? watching : (watching = v)),
    onlineKey: K.online,
    on: {
      opened() { if (serverState !== "ok") { serverState = "ok"; server = server || {}; } },
      joined() { mode = "online"; wake(); },
      room(m) { R = m; mode = "online"; if (m.view) handleEvents(m.events, m.view); render(); },
      react(m) { bubble(m.pi, m.e, m.name); },
      error() { if (V) render(); },
      left() { R = null; mode = null; }
    },
    bubble: (pi, text, name) => bubble(pi, text, name),
    toast, render: () => render(), maxPlayers: G.MAX_PLAYERS,
    id: "blackjack",
    // "Jetzt beenden und werten": how far the game is (0..1) and how it stands
    early: (V) => ({ part: (V.round - (V.phase === "bet" ? 1 : 0)) / V.rounds, score: V.players.map((p) => G.worth(p, V.phase)), show: (i) => G.worth(V.players[i], V.phase) + " Chips" }),
    // the settings the host picks in the waiting room; everyone sees them
    renderSettings(host) {
      for (const [k, items] of SETS) {
        const box = $(`#${k}Online`), key = R[k] + ":" + host;
        if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = segHTML(items, R[k]); for (const b of box.children) b.disabled = !host; }
      }
    },
    menu: {
      open() {
        LOOK.render();
        if (V) scoreList($("#menuScores"), []);
        $("#menuRules").textContent = V ? menuLine() : "";
      },
      local(box) {
        box.append(
          UI.armed("Spiel neu starten", () => { tidy(); L = G.newGame(L.players, L); peek = false; store.set(K.local, L); render(); scheduleBot(); }),
          UI.endGame(() => { stopLocal(); render(); })
        );
      },
      player(box) {
        if (V && V.phase !== "roundEnd" && V.me >= 0 && !V.players[V.me].out) box.append(UI.armed("Aufgeben", () => wsSend({ t: "act", a: { t: "giveup" } })));
      },
      skip: (v) => v.phase === "play" && v.cur !== v.me && !v.players[v.cur].bot
    }
  });
  function wsSend(m) { return UI.send(m); }

  for (const [k] of SETS) {
    $(`#${k}Online`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && R && R.you === R.host) wsSend({ t: "settings", [k]: +b.dataset.v }); });
    if ($(`#${k}Local`)) $(`#${k}Local`).addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { conf[k] = +b.dataset.v; store.set("blackjack." + k, conf[k]); renderHome(); } });
  }
  function startLocal(state) {
    L = state; mode = "local"; peek = false;
    store.set(K.local, L); render(); wake(); scheduleBot();
  }
  $("#startLocal").addEventListener("click", () => {
    const { names, bots } = HOME.roster();
    startLocal(G.newGame(names.map((name, i) => ({ name, bot: bots[i], avatar: bots[i] ? G.BOT_AVATAR : myAvatar })), { ...conf, time: 0 })); // alone nobody has to hurry
  });
  $("#resumeBtn").addEventListener("click", () => { const s = store.get(K.local); if (s) startLocal(s); else render(); });

  // ---------- round end ----------
  $("#reBtn").addEventListener("click", () => { peek = false; doAct({ t: "next" }); });
  $("#reLook").addEventListener("click", () => { peek = true; render(); });
  $("#reBack").addEventListener("click", () => {
    if (mode === "local") { stopLocal(); render(); }
    else if (R && R.members[R.you] && R.members[R.you].lobby) { watching = false; render(); }
    else if (V && V.phase === "roundEnd" && V.last && V.last.over) wsSend({ t: "lobby" });
    else wsSend({ t: "end" });
  });

  // keep the screen on while playing (needs HTTPS; silently skipped otherwise)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && mode) wake(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- boot ----------
  const code = UI.roomCode();
  render();
  if (webHost && store.get(K.online) && !code) UI.resume();
  UI.detectServer("blackjack-server", "blackjack").then((info) => {
    if (info) { server = Object.assign(server || {}, info); serverState = "ok"; }
    else if (serverState !== "ok") serverState = "none";
    render();
  });
})();
