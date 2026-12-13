// Sidebars: a reusable side panel that slides in and out like the chat.
//   <aside class="sidebar sb-left" id="sbParty"> ... </aside>  <button class="sbtab sb-left" id="tabParty"> ... </button>
//   const party = Sidebars.add(document.getElementById("sbParty"), { key: "party", tab: document.getElementById("tabParty") });
//   party.toggle(); party.open(); party.close(); party.badge("3");
// Phones (< 900 px): nothing happens, the panels are ordinary blocks in the page.
// Wide screens: a panel is either docked next to the content (>= 1350 px) or slides over it with a backdrop (900-1349 px).
// The choice of the person (open / closed) is remembered per context ("home" for the overview, "game" while a game is open);
// without a choice the panels are open on the overview when there is room and closed in a game, so the game keeps its space.
window.Sidebars = (function () {
  "use strict";
  const wide = matchMedia("(min-width:900px)"), pin = matchMedia("(min-width:1350px)");
  const KEY = "spieleabend.sb", all = [];
  let ctx = "home", back = null;

  const read = (k) => { try { return JSON.parse(localStorage.getItem(`${KEY}.${k}.${ctx}`)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(`${KEY}.${k}.${ctx}`, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const overlay = () => wide.matches && !pin.matches;

  function add(el, opts) {
    const o = Object.assign({ key: el.id, tab: null, home: "auto", game: false, onChange: null }, opts);
    const sb = {
      el, key: o.key, tab: o.tab, shown: null, onChange: o.onChange,
      isOpen() {
        if (!wide.matches) return true; // phones: always part of the page
        const saved = read(o.key);
        if (typeof saved === "boolean") return saved;
        return ctx === "game" ? !!o.game : o.home === "auto" ? pin.matches : !!o.home;
      },
      open(user) { set(true, user !== false); },
      close(user) { set(false, user !== false); },
      toggle() { set(!sb.isOpen(), true); },
      badge(text) {
        const b = o.tab && o.tab.querySelector(".bdg");
        if (!b) return;
        b.textContent = text || ""; b.hidden = !text;
      }
    };
    function set(v, user) {
      if (user) write(o.key, v);
      render();
      if (v && overlay() && user) { const x = el.querySelector("[data-sb-close]"); if (x) x.focus(); }
      else if (!v && user && o.tab && wide.matches) o.tab.focus();
    }
    el.addEventListener("click", (e) => { if (e.target.closest("[data-sb-close]")) sb.close(); });
    if (o.tab) o.tab.addEventListener("click", () => sb.toggle());
    all.push(sb);
    render();
    return sb;
  }

  function render() {
    const ov = overlay();
    let anyOverlay = false;
    for (const sb of all) {
      const open = sb.isOpen();
      sb.el.classList.toggle("is-open", open);
      if (sb.shown !== open) { const first = sb.shown === null; sb.shown = open; if (!first && sb.onChange) sb.onChange(open); }
      // a closed panel that slides over the page must not take focus
      sb.el.inert = wide.matches && !open;
      sb.el.setAttribute("aria-hidden", wide.matches && !open ? "true" : "false");
      if (sb.tab) { sb.tab.hidden = !wide.matches || open; sb.tab.setAttribute("aria-expanded", String(open)); }
      if (ov && open) anyOverlay = true;
    }
    document.body.classList.toggle("sb-overlay", ov);
    if (!back) { back = document.getElementById("sbBack"); if (back) back.addEventListener("click", () => { for (const sb of all) if (overlay() && sb.isOpen()) sb.close(); }); }
    if (back) back.hidden = !anyOverlay;
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !overlay()) return;
    const open = all.filter((sb) => sb.isOpen());
    if (!open.length) return;
    // another dialog on top of the panel (share sheet, ...) handles Escape first
    if (document.querySelector(".shareback:popover-open")) return;
    for (const sb of open) sb.close();
  });
  for (const m of [wide, pin]) (m.addEventListener ? m.addEventListener.bind(m, "change") : m.addListener.bind(m))(render);

  return { add, render, context(c) { if (c !== ctx) { ctx = c; render(); } }, get overlay() { return overlay(); } };
})();
