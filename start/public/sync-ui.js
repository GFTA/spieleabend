// The windows for "the same saved game on several devices" (SAProfile.sync): show a code, enter a code, choose between two saved games.
// Used by the profile page and by the first visit on the start page. A QR code leads to profile.html#verbinden=CODE.
(function () {
  "use strict";
  const P = window.SAProfile, esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const st = document.createElement("style");
  st.textContent = `.syd{border:0;padding:0;margin:auto;width:min(400px,calc(100vw - 32px));max-height:calc(100dvh - 32px);border-radius:24px;background:var(--bg2);color:var(--text);box-shadow:0 20px 60px rgba(0,0,0,.5),inset 0 0 0 1.5px var(--line);font-family:var(--ui)}
.syd::backdrop{background:rgba(10,8,20,.62)}
.sybox{display:flex;flex-direction:column;gap:14px;padding:22px 20px 20px;text-align:center}
.sybox h2{margin:0;font:400 22px/1.15 var(--display)}.sybox p{margin:0;color:var(--muted);font-size:14.5px;line-height:1.4}
.syqr{align-self:center;width:200px;height:200px;padding:12px;border-radius:18px;background:#fff}.syqr svg{width:100%;height:100%;display:block}
.sycode{font:800 34px/1 var(--ui);letter-spacing:.16em;margin-right:-.16em;color:var(--text)}
.sybox input{width:100%;box-sizing:border-box;border:0;border-radius:16px;padding:14px;text-align:center;text-transform:uppercase;font:800 28px/1 var(--ui);letter-spacing:.16em;background:var(--bg);color:var(--text);box-shadow:inset 0 0 0 1.5px var(--line)}
.sybox input::placeholder{color:var(--muted);opacity:.45}
.sybtn{border:0;border-radius:16px;padding:14px;font:800 15.5px/1.2 var(--ui);cursor:pointer;background:var(--bg);color:var(--text);box-shadow:inset 0 0 0 1.5px var(--line)}
.sybtn.go{background:var(--accent);color:#1b1500;box-shadow:none}.sybtn:disabled{opacity:.5}
.sybtn:focus-visible,.sybox input:focus-visible,.sypick:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.syerr{color:var(--red,#e0393e)!important;font-weight:700}.syerr:empty{display:none}
.sypick{display:flex;align-items:center;gap:14px;text-align:left;border:0;border-radius:18px;padding:12px 14px;background:var(--bg);color:var(--text);box-shadow:inset 0 0 0 1.5px var(--line);cursor:pointer;font-family:var(--ui)}
.sypick b{display:block;font-size:17px}.sypick small{display:block;color:var(--muted);font-size:13px;margin-top:2px}.sypick em{display:block;font:800 11px/1 var(--ui);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:5px}
@media (hover:hover){.sypick:hover{box-shadow:inset 0 0 0 2.5px var(--accent)}}`;
  document.head.appendChild(st);

  let dlg = null;
  function open(html, onClose) {
    if (dlg) dlg.remove();
    const d = dlg = document.createElement("dialog"); d.className = "syd"; d.innerHTML = `<div class="sybox">${html}</div>`;
    d.addEventListener("close", () => { if (dlg === d) dlg = null; d.remove(); if (onClose) onClose(); });
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-syx]")) d.close(); });
    document.body.appendChild(d); d.showModal();
    return d;
  }
  let qrLoad = null;
  const loadQr = () => (window.qrcode ? Promise.resolve() : qrLoad || (qrLoad = new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/qrcode.js"; s.onload = ok; s.onerror = () => { qrLoad = null; no(); }; document.head.appendChild(s); })));
  const busy = (d, on) => d.querySelectorAll("button:not([data-syx])").forEach((b) => { b.disabled = on; });

  // this device shows a code; done() when another one came in
  async function show(done) {
    let timer = 0, over = false;
    const d = open(`<h2>Anderes Gerät verbinden</h2><p>Einen Moment …</p><button type="button" class="sybtn" data-syx>Abbrechen</button>`, () => { over = true; clearInterval(timer); if (done) done(); });
    const box = d.firstChild;
    try {
      const c = await P.sync.code(); if (over) return;
      const n = P.sync.state().dev.length;
      box.innerHTML = `<h2>Anderes Gerät verbinden</h2><p>Scanne das mit der Kamera vom anderen Gerät.</p><div class="syqr" hidden></div><p>Oder gib dort diesen Code ein. Du findest das Feld im Profil unter <b>Deine Geräte</b>, beim ersten Besuch gleich auf der Startseite.</p><div class="sycode">${esc(c.code)}</div><button type="button" class="sybtn" data-syx>Fertig</button>`;
      loadQr().then(() => { const q = window.qrcode(0, "M"); q.addData(`${location.origin}/profile.html#verbinden=${c.code}`); q.make(); const e = box.querySelector(".syqr"); e.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); e.hidden = false; }).catch(() => {});
      const end = Date.now() + c.ms;
      timer = setInterval(async () => {
        if (Date.now() > end) { clearInterval(timer); box.innerHTML = `<h2>Der Code ist abgelaufen</h2><button type="button" class="sybtn go" data-syagain>Neuer Code</button><button type="button" class="sybtn" data-syx>Schließen</button>`; box.querySelector("[data-syagain]").onclick = () => show(done); return; }
        await P.sync.now(); const s = P.sync.state();
        if (!over && s && s.dev.length > n) { clearInterval(timer); box.innerHTML = `<h2>Verbunden ✓</h2><p>Beide Geräte haben ab jetzt denselben Spielstand.</p><button type="button" class="sybtn go" data-syx>Super</button>`; }
      }, 2500);
    } catch (e) { if (!over) box.innerHTML = `<h2>Das klappt gerade nicht</h2><p>${esc(e.message)}</p><button type="button" class="sybtn" data-syx>Schließen</button>`; }
  }

  const card = (b, where, keep) => `<button type="button" class="sypick" data-keep="${keep}"><span aria-hidden="true">${window.SASkins.avatar({ av: b.av, col: b.col, size: 52 })}</span><span><em>${where}</em><b>${esc(b.name || "Ohne Namen")} · Level ${b.level}</b><small>${b.games} ${b.games === 1 ? "Partie" : "Partien"} · 🪙 ${b.coins}</small></span></button>`;
  // this device enters a code (or got it from the QR code). done(true) = connected, done(false) = closed without
  function join(done, code) {
    let ok = false, asked = false;
    const d = open(`<h2>Spielstand holen</h2><p>${code ? "Dieses Gerät bekommt den Spielstand von dem Gerät, das den Code zeigt." : "Öffne auf dem anderen Gerät dein <b>Profil</b> und tippe auf <b>Gerät verbinden</b>. Dort steht ein Code."}</p>
      <form style="display:contents"><input maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC123" aria-label="Code" value="${esc(code || "")}"><p class="syerr" role="alert"></p><button class="sybtn go">Verbinden</button></form><button type="button" class="sybtn" data-syx>Abbrechen</button>`,
    () => { if (asked && !ok) P.sync.keep(null); if (done) done(ok); });
    const box = d.firstChild, err = box.querySelector(".syerr"), inp = box.querySelector("input");
    if (!code) inp.focus(); else box.querySelector(".go").focus();
    const finish = async (here) => { ok = true; await P.sync.keep(here); d.close(); };
    box.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (inp.value.replace(/[^a-z0-9]/gi, "").length !== 6) { err.textContent = "Der Code hat sechs Zeichen."; inp.focus(); return; }
      busy(d, true); err.textContent = "";
      try {
        const r = await P.sync.join(inp.value);
        asked = true;
        if (!d.open) { P.sync.keep(null); return; }
        if (!r.here) { await finish(false); return; }
        const more = r.here.level > r.there.level || (r.here.level === r.there.level && r.here.games > r.there.games);
        const two = [card(r.there, "Anderes Gerät", 0), card(r.here, "Dieses Gerät", 1)];
        box.innerHTML = `<h2>Welchen Spielstand behalten?</h2><p>Er gilt danach auf allen verbundenen Geräten. Der andere wird ersetzt.</p>${(more ? two.reverse() : two).join("")}<button type="button" class="sybtn" data-syx>Abbrechen</button>`;
        box.addEventListener("click", (ev) => { const b = ev.target.closest("[data-keep]"); if (b && !ok) finish(b.dataset.keep === "1"); });
      } catch (x) { err.textContent = x.message; busy(d, false); inp.select(); }
    });
  }
  window.SyncUI = { show, join };
})();
