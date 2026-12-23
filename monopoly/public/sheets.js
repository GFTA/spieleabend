// Monopoly: my cards under the board, the title deed pop-up (build, sell, mortgage on my own ones) and trade offers.
(() => {
  "use strict";
  const G = window.MonopolyGame, BOARD = G.BOARD, GROUPS = G.GROUPS;
  const $ = (s) => document.querySelector(s);
  const M = (n) => G.money(n);
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  let ctx = null, kind = null, popIdx = null, popAt = null, popW = 0, fresh = false; // fresh: the card flips in once, not on every redraw
  let T = null; // trade being put together { to, give, take, counter }

  const colorOf = (i) => (BOARD[i].k === "prop" ? Spieleabend.cbColor(GROUPS[BOARD[i].g].color) : BOARD[i].k === "station" ? "#64748b" : "#a3a3a3");
  const rank = (i) => (BOARD[i].k === "prop" ? BOARD[i].g : BOARD[i].k === "station" ? 8 : 9);
  const order = (a, b) => rank(a) - rank(b) || a - b;
  const ownable = (i) => ["prop", "station", "util"].includes(BOARD[i].k);
  const v = () => ctx.view();

  const answering = () => { const V = v(); return !!V.trade && V.trade.to === V.me && V.trade.from === T.to; };
  function open(k, a) {
    closeInfo();
    if (k === "counter") { // the trade sheet, filled with their offer turned around
      const O = v().trade; if (!O) return;
      T = { to: O.from, give: { ...O.take, props: [...O.take.props] }, take: { ...O.give, props: [...O.give.props] }, counter: true };
      kind = "trade"; $("#sheet").hidden = false; return draw();
    }
    kind = k; if (k === "trade") T = { to: a == null ? -1 : a, give: { cash: 0, props: [], card: 0 }, take: { cash: 0, props: [], card: 0 } }; draw(); $("#sheet").hidden = false; }
  function close() { closeInfo(); kind = null; $("#sheet").hidden = true; }
  const isOpen = () => kind !== null && !$("#sheet").hidden;
  function refresh() { if (isOpen() && kind === "trade" && T.counter && !answering()) close(); else if (isOpen()) draw(); if (popIdx !== null) drawInfo(); }

  // ---------- the own cards under the board: one cascade per colour, houses on the strip, "bauen" right there when it is possible ----------
  const mayBuild = (V) => canManage(V) && (V.step === "roll" || V.step === "after");
  const rentNow = (V, i) => {
    const f = BOARD[i], pr = V.props[i], n = G.ownedBy(V, pr.owner).filter((j) => BOARD[j].k === f.k).length;
    return pr.mort ? "keine" : f.k === "station" ? M(25 * 2 ** (n - 1)) : f.k === "util" ? (n > 1 ? "10 × Wurf" : "4 × Wurf") : M(pr.houses ? f.r[pr.houses] : f.r[0] * (G.ownsSet(V, pr.owner, f.g) ? 2 : 1));
  };
  // where the next house goes when somebody just wants to build in a colour: evenly, the dearest street first
  const nextHouse = (V, g) => GROUPS[g].m.filter((i) => !G.buildError(V, V.me, i)).pop();
  function handHTML(V) {
    if (V.me < 0) return "";
    const mine = G.ownedBy(V, V.me).sort(order), groups = [];
    for (const i of mine) { const k = rank(i), last = groups[groups.length - 1]; if (last && last.k === k) last.l.push(i); else groups.push({ k, l: [i] }); }
    return groups.map(({ k, l }) => {
      const full = k < 8 ? GROUPS[k].m.length : k === 8 ? 4 : 2, idx = k < 8 && mayBuild(V) ? nextHouse(V, k) : undefined, c = colorOf(l[0]);
      return `<div class="hgrp${l.length === full ? " full" : ""}" style="--bc:${c};--ink:${ink(c)}">` + l.map((i) => {
        const f = BOARD[i], pr = V.props[i], marks = pr.houses === 5 ? `<em class="hotel"></em>` : "<em></em>".repeat(pr.houses || 0);
        return `<button type="button" class="mdeed${pr.mort ? " mort" : ""}" data-info="${i}" aria-label="${esc(f.n)}"><span class="mh"><b>${f.k === "station" ? "🚂 " : f.k === "util" ? (i === 12 ? "💡 " : "🚰 ") : ""}${esc(f.n)}</b><i class="dm">${marks}</i></span>` +
          `<span class="mb">${pr.mort ? `<b class="mo">Beliehen</b>` : `<small>Miete</small><b>${rentNow(V, i)}</b>`}</span></button>`;
      }).join("") + (idx !== undefined ? `<button type="button" class="hbuild" data-build="${idx}" title="Auf ${esc(BOARD[idx].n)} bauen">${V.props[idx].houses === 4 ? "🏨" : "🏠"} +${M(BOARD[idx].h)}</button>` : "") + `</div>`;
    }).join("");
  }
  // what I can do with one of my cards, on the card itself
  function actionsHTML(i) {
    const V = v(), f = BOARD[i], pr = V.props[i], me = V.me;
    if (!pr || pr.owner !== me || !canManage(V)) return "";
    const buildOk = mayBuild(V), sellOk = ["roll", "after", "debt"].includes(V.step), out = [], no = [];
    const add = (a, label, err, main) => { if (err) no.push(err); else out.push(`<button type="button" class="btn${main ? " btn-primary" : ""}" data-pa="${a}" data-i="${i}">${label}</button>`); };
    if (f.k === "prop" && !pr.mort) {
      if (buildOk) add("build", `${pr.houses === 4 ? "🏨 Hotel" : "🏠 Haus"} bauen · ${M(f.h)}`, G.buildError(V, me, i), true);
      if (pr.houses && sellOk) add("sell", `${pr.houses === 5 ? "Hotel" : "Haus"} verkaufen · +${M(G.sellPlan(V, i).back)}`, G.sellError(V, me, i));
    }
    if (pr.mort) { if (buildOk) add("unmortgage", `Auslösen · ${M(G.unmortgageCost(i))}`, G.unmortError(V, me, i), true); }
    else if (!pr.houses && sellOk) add("mortgage", `Beleihen · +${M(G.mortgageValue(i))}`, G.mortError(V, me, i));
    return out.length || no.length ? `<div class="pact">${out.join("")}${no.length ? `<small>${esc(no[0])}</small>` : ""}</div>` : "";
  }

  // a small card next to the tapped field, not a dialog: the game goes on and a tap anywhere else puts it away
  function info(idx, anchor) {
    if (popIdx === idx) return closeInfo();
    popIdx = idx; popAt = anchor.getBoundingClientRect(); popW = innerWidth; fresh = true; drawInfo(); ctx.sfx("pop");
  }
  function closeInfo() { popIdx = null; $("#pop").hidden = true; }
  function drawInfo() {
    const el = $("#pop");
    el.innerHTML = infoHTML(popIdx); el.hidden = false; fresh = false;
    const r = popAt, w = el.offsetWidth, h = el.offsetHeight, W = innerWidth, H = innerHeight, gap = 8;
    const fit = (n, max) => Math.max(gap, Math.min(n, max - gap));
    const mid = r.left + r.width / 2, side = r.width > r.height * 1.1; // side columns and dock cards: beside, else above or below
    const beside = mid < W / 2 ? r.right + gap : r.left - gap - w;
    let x = beside, y = fit(r.top + r.height / 2 - h / 2, H - h);
    if (!side || beside < gap || beside + w > W - gap) { x = fit(mid - w / 2, W - w); y = fit(r.bottom + gap + h < H ? r.bottom + gap : r.top - gap - h, H - h); }
    el.style.left = `${x}px`; el.style.top = `${y}px`;
  }

  // ---------- property info: the field as its title deed card ----------
  const TEXT = (V, f) => ({ go: `Wer über Los zieht, bekommt ${M(G.GO_PAY)}.${V.rules.goDouble ? ` Wer genau darauf landet, bekommt ${M(G.GO_PAY * 2)}.` : ""}`,
    jail: `Nur zu Besuch, solange du nicht verhaftet wurdest. Raus kommst du mit Pasch, ${M(G.JAIL_FEE)} oder einer Freikarte.`,
    gojail: "Wer hier landet, geht direkt ins Gefängnis.",
    park: V.rules.parking ? "Steuern und Strafen landen im Jackpot. Wer hier landet, kassiert ihn." : "Hier passiert nichts. Du ruhst dich aus.",
    tax: `Zahle ${M(f.t)} an die Bank.`, chance: "Ziehe eine Ereigniskarte.", chest: "Ziehe eine Gemeinschaftskarte." }[f.k]);
  const BIG = { go: "➜", jail: "⛓️", gojail: "👮", park: "🅿️", tax: "💸", chance: "❓", chest: "🎁" };
  const row = (label, value, now, cls) => `<div class="tr${now ? " cur" : ""}${cls ? " " + cls : ""}"><span>${label}</span><b>${value}</b></div>`;
  function infoHTML(idx) {
    const V = v(), f = BOARD[idx], pr = V.props[idx];
    const count = pr ? G.ownedBy(V, pr.owner).filter((j) => BOARD[j].k === f.k).length : 0;
    let head, body;
    if (f.k === "prop") {
      const c = colorOf(idx);
      const level = !pr ? -1 : pr.houses ? pr.houses + 1 : G.ownsSet(V, pr.owner, f.g) ? 1 : 0;
      const labels = ["Miete Grundstück allein", "Miete mit ganzer Farbgruppe", "Mit 1 Haus", "Mit 2 Häusern", "Mit 3 Häusern", "Mit 4 Häusern", "Mit Hotel"];
      head = `<div class="th" style="--bc:${c};--ink:${ink(c)}"><small>Besitzrecht · ${GROUPS[f.g].city}</small><h2>${esc(f.n)}</h2></div>`;
      body = [f.r[0], f.r[0] * 2, f.r[1], f.r[2], f.r[3], f.r[4], f.r[5]].map((r, i) => row(labels[i], M(r), i === level)).join("") +
        `<hr>` + row("Kaufpreis", M(f.p)) + row("Hypothekenwert", M(G.mortgageValue(idx))) + row("1 Haus kostet", M(f.h)) + row("1 Hotel kostet", `${M(f.h)} + 4 Häuser`);
    } else if (f.k === "station") {
      head = `<div class="th plain"><span class="tic">🚂</span><h2>${esc(f.n)}</h2></div>`;
      body = [25, 50, 100, 200].map((r, i) => row(i ? `Mit ${i + 1} Bahnhöfen` : "Miete", M(r), count === i + 1)).join("") +
        `<hr>` + row("Kaufpreis", M(f.p)) + row("Hypothekenwert", M(G.mortgageValue(idx)));
    } else if (f.k === "util") {
      head = `<div class="th plain"><span class="tic">${idx === 12 ? "💡" : "🚰"}</span><h2>${esc(f.n)}</h2></div>`;
      body = row("Ein Werk: Miete", "4 × Augenzahl", count === 1) + row("Beide Werke: Miete", "10 × Augenzahl", count === 2) +
        `<hr>` + row("Kaufpreis", M(f.p)) + row("Hypothekenwert", M(G.mortgageValue(idx)));
    } else {
      head = `<div class="th plain"><span class="tic">${BIG[f.k]}</span><h2>${esc(f.n)}</h2></div>`;
      body = `<p>${TEXT(V, f)}</p>`;
    }
    let h = `<div class="title${fresh ? " fresh" : ""}${pr && pr.mort ? " mort" : ""}"><div class="tin">${head}<div class="tb">${body}</div></div>${pr && pr.mort ? `<span class="stamp">Beliehen</span>` : ""}</div>`;
    if (ownable(idx)) {
      h += pr ? `<p class="hint">Gehört <b>${esc(V.players[pr.owner].name)}</b>${pr.mort ? " (beliehen)" : ""}${pr.houses ? `, ${pr.houses === 5 ? "mit Hotel" : pr.houses === 1 ? "1 Haus" : pr.houses + " Häuser"}` : ""}.</p>` : `<p class="hint">Noch frei.</p>`;
    }
    return h + actionsHTML(idx);
  }

  const ink = (c) => { const n = parseInt(c.slice(1), 16), l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return l > 150 ? "#1a1426" : "#fff"; };
  function canManage(V) { return V.me >= 0 && V.phase === "play" && V.cur === V.me && !V.auction && !V.trade; }
  // ---------- trade ----------
  const sideOf = (s) => G.cleanSide(s);
  function chips(side, pi, list) {
    const V = v();
    return `<div class="chips">` + list.map((i) => `<button type="button" class="chip${V.props[i].mort ? " mort" : ""}" style="--bc:${colorOf(i)}" data-s="${side}" data-i="${i}" aria-pressed="${T[side].props.includes(i)}">${esc(BOARD[i].n)}</button>`).join("") +
      (V.players[pi].cards.length ? `<button type="button" class="chip" data-s="${side}" data-card aria-pressed="${!!T[side].card}">🔓 Freikarte</button>` : "") + `</div>`;
  }
  function cashStep(side, max) {
    return `<div class="step"><button data-s="${side}" data-d="-50">−50</button><button data-s="${side}" data-d="-10">−10</button><b>${M(T[side].cash)}</b><button data-s="${side}" data-d="10">+10</button><button data-s="${side}" data-d="50">+50</button></div><div class="hint">höchstens ${M(max)}</div>`;
  }
  const offerError = (V, give, take) => (!give || !take ? "Ungültiges Angebot." : T.counter ? G.counterError(V, V.me, give, take) : G.tradeError(V, V.me, T.to, give, take));
  function tradeHTML() {
    const V = v(), me = V.me, others = V.players.map((p, i) => i).filter((i) => i !== me && !V.players[i].out);
    let h = T.counter ? `<h2>Gegenangebot an ${esc(V.players[T.to].name)}</h2>`
      : `<h2>Tauschen</h2><div class="partner">` + others.map((i) => `<button type="button" data-p="${i}" aria-pressed="${T.to === i}">${V.players[i].avatar} ${esc(V.players[i].name)}</button>`).join("") + `</div>`;
    if (T.to < 0 || !V.players[T.to] || V.players[T.to].out) return h + `<p class="hint">Mit wem möchtest du tauschen?</p><button class="btn btn-block" data-close>Abbrechen</button>`;
    const mineP = G.ownedBy(V, me).sort(order), theirP = G.ownedBy(V, T.to).sort(order);
    T.give.cash = Math.min(T.give.cash, V.players[me].cash); T.take.cash = Math.min(T.take.cash, V.players[T.to].cash);
    const give = sideOf(T.give), take = sideOf(T.take), err = offerError(V, give, take);
    h += `<div class="twocol"><div><div class="gh">Du gibst</div>${cashStep("give", V.players[me].cash)}${chips("give", me, mineP)}</div>` +
      `<div><div class="gh">Du bekommst</div>${cashStep("take", V.players[T.to].cash)}${chips("take", T.to, theirP)}</div></div>`;
    h += err ? `<p class="hint" style="color:var(--red)">${esc(err)}</p>` : "";
    return h + `<div class="row"><button class="btn" data-close>Abbrechen</button><button class="btn btn-primary ${err ? "off" : ""}" data-send>${T.counter ? "Gegenangebot senden" : "Anbieten"}</button></div>`;
  }

  function draw() {
    const el = $("#sheetBody"), scroll = el.scrollTop;
    el.innerHTML = tradeHTML(); el.scrollTop = scroll;
  }

  function click(e) {
    if (e.target.id === "sheet") return close();
    const t = e.target.closest("button"); if (!t || !kind) return;
    if (t.hasAttribute("data-close")) return close();
    const V = v();
    if (kind === "trade") {
      if (t.dataset.p != null) { T = { to: +t.dataset.p, give: { cash: 0, props: [], card: 0 }, take: { cash: 0, props: [], card: 0 } }; }
      else if (t.dataset.d && t.dataset.s) T[t.dataset.s].cash = Math.max(0, T[t.dataset.s].cash + +t.dataset.d);
      else if (t.dataset.i && t.dataset.s) { const l = T[t.dataset.s].props, i = +t.dataset.i, k = l.indexOf(i); if (k >= 0) l.splice(k, 1); else l.push(i); }
      else if (t.hasAttribute("data-card")) T[t.dataset.s].card = T[t.dataset.s].card ? 0 : 1;
      else if (t.hasAttribute("data-send")) {
        const give = sideOf(T.give), take = sideOf(T.take), err = offerError(V, give, take);
        if (err) { ctx.toast(err); return; }
        if (ctx.act(T.counter ? { t: "counter", give, take } : { t: "trade", to: T.to, give, take })) close();
        return;
      }
      draw();
    }
  }

  function init(c) {
    ctx = c;
    $("#sheet").addEventListener("click", click);
    $("#pop").addEventListener("click", (e) => { const b = e.target.closest("[data-pa]"); if (b) ctx.act({ t: b.dataset.pa, idx: +b.dataset.i }); });
    document.addEventListener("pointerdown", (e) => { if (popIdx !== null && !e.target.closest("#pop, .cell, [data-info]")) closeInfo(); }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeInfo(); });
    addEventListener("resize", () => { if (innerWidth !== popW) closeInfo(); }); // (the page also fires resize by itself)
  }
  window.MonopolySheets = { init, open, info, close, refresh, isOpen, handHTML };
})();
