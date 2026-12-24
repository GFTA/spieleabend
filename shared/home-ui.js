// The start screen of every game (loaded after room-ui.js, before app.js). It looks like the waiting room (both use StartView of
// room-ui.js): the game's picture, who plays, one big button, and the settings behind one line. index.html only holds what differs:
//
//   <section id="home" class="screen" aria-label="Start">
//     <h1>Uno</h1>
//     <template data-slot="scene"> <svg viewBox="0 0 1200 420">, what matters sits between x=370 and x=830 </template>
//     <template data-slot="main"> optional: the ONE setting that is always in view (Sudoku: how hard) </template>
//     <template data-slot="settings"> every other setting, as pairs of .label and .seg (see StartView for data-as and data-sum) </template>
//   </section>
//
// HomeUI({ key, max, botNames, min, start, onChange }) -> { opp(), setOpp(n), roster(), resume(text), render() }
//   min..max-1 computer opponents (min defaults to 1, a game that is fun alone passes 0) · start: how many the first time (defaults to min)
//   roster() -> { names, bots } for G.newGame, index 0 is the person · resume(text) a saved game: "Weiterspielen" becomes the main button
(function () {
  "use strict";
  const K = window.Spieleabend, $ = K.$, V = window.StartView, home = $("#home");
  const web = /^https?:$/.test(location.protocol); // a game opened as a file has no server and no friends
  const slot = V.slots(home);
  home.classList.add("startview");
  home.innerHTML = `
    <div class="stbar"><a class="stbtn" href="https://games.cool-kidz.net/" data-start-link>‹ Spieleabend</a><button class="stbtn sq" id="tourBtn" type="button" aria-label="Tutorial" title="Tutorial">?</button></div>
    <div class="stscene">${V.scene}</div>
    <div class="stbody">
      ${V.title}
      <div class="stseats" id="oppBox">${V.step("oppLess", "Ein Computer-Gegner weniger", false)}<ul class="seats" id="homeSeats" aria-label="Mitspieler"></ul>${V.step("oppMore", "Ein Computer-Gegner mehr", true)}</div>
      ${slot.main ? `<div class="stmain">${slot.main}</div>` : ""}
      <div class="stgo">
        <button class="btn btn-primary stbig" id="resumeBtn" type="button" hidden>Weiterspielen<small id="resumeHint"></small></button>
        <button class="btn btn-primary stbig" id="startLocal" type="button">Spielen</button>
        <button class="btn stbig" id="friendsBtn" type="button"${web ? "" : " hidden"}>Mit Freunden</button>
      </div>
      <button class="stsum" id="homeRulesBtn" type="button">${V.GEAR}<span id="homeSum"></span></button>
    </div>`;
  document.body.insertAdjacentHTML("beforeend", V.sheet("homeRules", "Regeln", `<div class="stset">${slot.settings || ""}</div>`, true) + V.sheet("friendsSheet", "Mit Freunden",
    `<button class="btn btn-primary btn-block" id="friendsNew" type="button">Party erstellen</button>
     <form class="stjoin" id="friendsJoin"><input class="field code" id="friendsCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="CODE" aria-label="Party-Code"><button class="btn" type="submit">Beitreten</button></form>`, false, "Zurück"));

  window.HomeUI = function ({ key, max, botNames, min = 1, start = min, onChange }) {
    K.dropParams("sp"); // older links
    const top = Math.max(min, max - 1);
    const clamp = (n) => Math.min(top, Math.max(min, n));
    const kept = K.store.get(key);
    let opp = clamp(kept == null || !Number.isFinite(+kept) ? start : +kept);
    const P = K.profile, myName = () => String(P.get().name || "").trim() || "Du";

    function seats() {
      const p = P.get();
      const me = { name: myName(), avatar: p.av || "", color: p.col || "", look: P.card ? P.card() : null };
      const list = [me, ...botNames.slice(0, opp).map((name) => ({ name, bot: true, avatar: window.SAAvatars.BOT }))];
      const ul = $("#homeSeats"), had = ul.children.length;
      V.crowd(ul, list.length);
      ul.innerHTML = list.map((m, i) => `<li class="seat${had && i >= had ? " join" : ""}">${V.face(m)}</li>`).join("");
      const fixed = top <= min;
      $("#oppLess").hidden = $("#oppMore").hidden = fixed;
      $("#oppLess").disabled = opp <= min; $("#oppMore").disabled = opp >= top;
    }
    const sum = V.settings({ roots: [home, $("#homeRules")], out: $("#homeSum"), button: $("#homeRulesBtn"), sheet: $("#homeRules"), skipLevel: () => opp === 0 });
    function render() { seats(); sum.paint(); }
    function setOpp(n) { n = clamp(n); if (n === opp) return; opp = n; K.store.set(key, opp); render(); if (onChange) onChange(); }
    $("#oppLess").addEventListener("click", () => setOpp(opp - 1));
    $("#oppMore").addEventListener("click", () => setOpp(opp + 1));
    P.onChange(() => { if (!home.hidden) seats(); });
    new MutationObserver(() => { if (home.hidden) $("#homeRules").hidden = $("#friendsSheet").hidden = true; }).observe(home, { attributes: true, attributeFilter: ["hidden"] });

    // "Zurücksetzen": the games keep their own settings, so remember which keys a tap in the settings wrote and forget exactly those
    const CK = key + ".touched", set0 = K.store.set.bind(K.store);
    let picking = false;
    K.store.set = (k, v) => { if (picking && k !== CK) { const t = K.store.get(CK) || []; if (!t.includes(k)) set0(CK, t.concat(k)); } return set0(k, v); };
    for (const type of ["click", "change"]) $("#homeRules").addEventListener(type, (e) => { if (e.target.closest(".stset")) { picking = true; setTimeout(() => { picking = false; canReset(); }, 0); } }, true);
    const canReset = () => { $("#homeRulesReset").hidden = !(K.store.get(CK) || []).length; };
    $("#homeRulesBtn").addEventListener("click", () => { canReset(); V.open("homeRules"); });
    $("#homeRulesReset").addEventListener("click", () => { for (const k of K.store.get(CK) || []) K.store.del(k); K.store.del(CK); location.reload(); });

    // friends: the party belongs to the start page. In its frame the page does it at once and comes back with this game's waiting room.
    const hub = window.top !== window.self, tell = (o) => window.parent.postMessage(Object.assign({ sa: "game", ev: "party" }, o), location.origin);
    $("#friendsBtn").addEventListener("click", () => V.open("friendsSheet"));
    $("#friendsNew").addEventListener("click", () => { if (hub) tell({ make: true }); else K.gameId.then((id) => location.assign(K.startUrl(id ? `?mit=${id}` : ""))); });
    $("#friendsCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
    $("#friendsJoin").addEventListener("submit", (e) => {
      e.preventDefault();
      const code = $("#friendsCode").value;
      if (code.length !== 4 && code.length !== 6) { $("#friendsCode").focus(); return; }
      if (hub) tell({ join: code }); else location.assign(K.startUrl(`?party=${code}`));
    });

    return window.HomeUI.now = {
      opp: () => opp, setOpp, render,
      // a saved game against the computer goes on with the big button, a new one is next to it
      resume(text) {
        $("#resumeBtn").hidden = !text; $("#resumeHint").textContent = text || "";
        $("#startLocal").textContent = text ? "Neues Spiel" : "Spielen";
        $("#startLocal").classList.toggle("btn-primary", !text);
      },
      roster() {
        const bots = botNames.slice(0, opp);
        return { names: [myName(), ...bots], bots: [false, ...bots.map(() => true)] };
      }
    };
  };
})();
