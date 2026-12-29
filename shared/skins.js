// Markup for what players wear: avatar with hat and frame, name plate, name styling, texture samples. Needs progress.js (the catalogue)
// and skins.css. Everything returns an HTML string; names are escaped here. The hats are drawn as small SVGs (no image files).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./progress.js"));
  else root.SASkins = factory(root.SAProgress);
})(typeof self !== "undefined" ? self : this, function (PR) {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // 48 x 30 boxes, the lower edge sits on the head
  const HATS = {
    samurai: '<g transform="translate(4.300 6) scale(.82)"><path d="M8 26C7 10 15 4 24 4s17 6 16 22z" fill="#23304f"/><path d="M15 8q-3 8-3 17M20 5q-2 9-2 19M28 5q2 9 2 19M33 8q3 8 3 17" stroke="#4f6496" stroke-width="1.400" fill="none"/><path d="M2 27q22-10 44 0l-3 4q-19-8-38 0z" fill="#c62f3a" stroke="#ffd98a" stroke-width="1"/><path d="M22 14C14 12 7 5 6-6c5 8 11 10 17 13zM26 14c8-2 15-9 16-20-5 8-11 10-17 13z" fill="#ffd45f" stroke="#8a5a0a" stroke-width=".900"/><circle cx="24" cy="15" r="4.600" fill="#c62f3a" stroke="#ffe48a" stroke-width="1.500"/><circle cx="24" cy="15" r="1.500" fill="#ffe48a"/></g>',
    winged: '<g transform="translate(4.300 6) scale(.82)"><path d="M9 28C8 12 15 5 24 5s16 7 15 23z" fill="#e0b23c" stroke="#8a5a0a"/><path d="M22 5h4l2 23h-8z" fill="#fff0b0" stroke="#8a5a0a" stroke-width=".800"/><path d="M12 22C2 22-3 14-4 3c5 5 9 5 12 6-2-4-3-7-3-11 6 5 11 11 12 18zM36 22c10 0 15-8 16-19-5 5-9 5-12 6 2-4 3-7 3-11-6 5-11 11-12 18z" fill="#fff" stroke="#8a9ac4"/><path d="M11 18C5 16 1 11-1 7M37 18c6-2 10-7 12-11" stroke="#8a9ac4" fill="none"/><path d="M24 12l3 5-3 6-3-6z" fill="#4fc3ff" stroke="#fff"/><path d="M7 25h34v4H7z" fill="#c08a1e" stroke="#8a5a0a"/></g>',
    starhat: '<g transform="translate(4.300 6) scale(.82)"><path d="M2 28c14-2 30-2 44 0-6-3-9-8-10-12C34 8 38 2 32-4c-9 2-15 12-19 21C11 24 6 27 2 28z" fill="#232a78"/><path d="M32-4c-5 4-9 12-11 20" stroke="#4f5cc4" stroke-width="2" fill="none"/><path d="M3 27c14-3 28-3 42 0v3c-14-2-28-2-42 0z" fill="#ffd45f" stroke="#8a5a0a" stroke-width=".700"/><path d="M27 6a4.500 4.500 0 1 0 3 7.500 5 5 0 0 1-3-7.500z" fill="#ffe48a"/><g fill="#fff3b0"><path d="m18 19 .8 1.800 2 .2-1.500 1.300.4 2-1.700-1-1.700 1 .4-2-1.500-1.300 2-.2zM33 18l.7 1.500 1.700.2-1.300 1.100.4 1.700-1.500-.9-1.500.9.4-1.700-1.300-1.100 1.700-.2z"/></g><circle cx="32" cy="-4" r="2.600" fill="#8fe9ff" stroke="#fff"/></g>',
    goldlaurel: '<g transform="translate(4.300 6) scale(.82)"><path d="M4 28Q6 12 20 8M44 28Q42 12 28 8" fill="none" stroke="#b5842a" stroke-width="2.500"/><g transform="translate(5 23) rotate(-62)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(6.5 25) rotate(26)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(5 23) rotate(-62)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(6.5 25) rotate(26)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(7 17) rotate(-46)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(8.5 19) rotate(42)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(7 17) rotate(-46)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(8.5 19) rotate(42)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(11 12) rotate(-30)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(12.5 14) rotate(58)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(11 12) rotate(-30)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(12.5 14) rotate(58)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(16 8.5) rotate(-12)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(17.5 10.5) rotate(76)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(16 8.5) rotate(-12)"><path d="M0 0C-5-3-5-9 0-13 5-9 5-3 0 0z" fill="#ffe08a" stroke="#a8741a" stroke-width=".800"/></g><g transform="translate(48 0) scale(-1 1) translate(17.5 10.5) rotate(76)"><path d="M0 0C-4-3-4-7 0-10 4-7 4-3 0 0z" fill="#f2c230" stroke="#a8741a" stroke-width=".800"/></g><path d="M24 1l4 6-4 7-4-7z" fill="#e0394e" stroke="#ffe48a" stroke-width="1.200"/></g>',
    rosecrown: '<path d="M4 28 7 9l8 9 9-15 9 15 8-9 3 19q-20-7-40 0z" fill="#ffd98a" stroke="#9a6a14" stroke-width="1.200" stroke-linejoin="round"/><circle cx="8" cy="25" r="4.6" fill="#ff7f9f" stroke="#a81c44" stroke-width=".8"/><path d="M5.2 25a2.8 2.8 0 1 1 4.1 2.3M7.1 25a1.4 1.4 0 1 1 1.8 0.9" fill="none" stroke="#a81c44" stroke-width="1"/><circle cx="16" cy="22" r="5" fill="#ffd0dc" stroke="#c2456c" stroke-width=".8"/><path d="M13 22a3 3 0 1 1 4.5 2.5M15 22a1.5 1.5 0 1 1 2 1" fill="none" stroke="#c2456c" stroke-width="1"/><circle cx="24" cy="20.5" r="5.8" fill="#e0294e" stroke="#7a0f2a" stroke-width=".8"/><path d="M20.5 20.5a3.5 3.5 0 1 1 5.2 2.9M22.8 20.5a1.7 1.7 0 1 1 2.3 1.2" fill="none" stroke="#7a0f2a" stroke-width="1"/><circle cx="32" cy="22" r="5" fill="#ffd0dc" stroke="#c2456c" stroke-width=".8"/><path d="M29 22a3 3 0 1 1 4.5 2.5M31 22a1.5 1.5 0 1 1 2 1" fill="none" stroke="#c2456c" stroke-width="1"/><circle cx="40" cy="25" r="4.6" fill="#ff7f9f" stroke="#a81c44" stroke-width=".8"/><path d="M37.2 25a2.8 2.8 0 1 1 4.1 2.3M39.1 25a1.4 1.4 0 1 1 1.8 0.9" fill="none" stroke="#a81c44" stroke-width="1"/><circle cx="24" cy="4" r="2.200" fill="#ff7f9f" stroke="#fff"/><circle cx="7" cy="9" r="1.700" fill="#fff"/><circle cx="41" cy="9" r="1.700" fill="#fff"/>',
    spiritcrown: '<g transform="translate(4.300 6) scale(.82)"><g class="hx-fl"><path d="M5 24C1 14 7 12 6 4c6 4 7 8 8 13C14 8 19 5 18-5c8 6 8 13 8 19 1-6 6-9 6-16 6 6 5 13 4 19 2-4 6-6 6-11 4 7 3 13 1 18z" fill="#2a5fe0"/></g><g class="hx-fl hx-b"><path d="M9 25c-2-7 2-9 2-14 4 4 4 8 5 11 0-7 4-10 4-17 5 5 5 11 5 17 1-5 5-7 5-12 4 5 3 10 3 14 1-3 4-4 4-8 3 4 2 7 1 10z" fill="#4fc8ff"/><path d="M14 25c0-5 3-6 3-10 3 3 3 7 7 10 1-4 4-6 4-10 4 4 3 7 5 10z" fill="#e6fcff"/></g><path d="M4 23q20-6 40 0v6q-20-6-40 0z" fill="#c9d4ee" stroke="#4a5a8a"/><circle cx="24" cy="23.500" r="2.400" fill="#7a4dff" stroke="#fff" stroke-width=".800"/><circle cx="13" cy="24.300" r="1.700" fill="#4fc8ff"/><circle cx="35" cy="24.300" r="1.700" fill="#4fc8ff"/></g>',
    stormcrown: '<g transform="translate(4.300 6) scale(.82)"><path d="M4 28 6 13l8 6 10-13 10 13 8-6 2 15q-20-6-40 0z" fill="#3b4a86" stroke="#a8c0ff" stroke-width="1.200" stroke-linejoin="round"/><g fill="#fff36b" stroke="#fff" stroke-width=".700" stroke-linejoin="round"><path class="hx-fz" d="M26-8 18 5h5l-4 10L31 0h-5l4-8z"/><path class="hx-fz hx-b" d="M9-2 4 7h3l-2 7 8-10H9l3-6z"/><path class="hx-fz hx-c" d="M41-2 36 7h3l-2 7 8-10h-4l3-6z"/></g><circle cx="24" cy="22" r="2.800" fill="#8fe9ff" stroke="#fff"/><circle cx="13" cy="24" r="1.700" fill="#fff36b"/><circle cx="35" cy="24" r="1.700" fill="#fff36b"/></g>',
    butterflycrown: '<g transform="translate(4.300 6) scale(.82)"><path d="M4 28Q24 14 44 28" fill="none" stroke="#ffd98a" stroke-width="3.500"/><path d="M4 28Q24 14 44 28" fill="none" stroke="#fff" stroke-width="1"/><g transform="translate(24 9) scale(1.25)"><g class="hx-wg "><path d="M0 0C-3-12-15-11-12-2c1 4 7 5 12 2zM0 0C3-12 15-11 12-2 11 2 5 3 0 0z" fill="#c04fe0" stroke="#fff" stroke-width=".800"/><path d="M0 0C-8 0-10 8-5 9-1 9 0 4 0 0zM0 0c8 0 10 8 5 9C1 9 0 4 0 0z" fill="#ff9fe6" stroke="#fff" stroke-width=".700"/><circle cx="-8" cy="-4" r="1.400" fill="#fff3b0"/><circle cx="8" cy="-4" r="1.400" fill="#fff3b0"/></g><path d="M0-6V8M0-6l-3-4M0-6l3-4" stroke="#2a1440" stroke-width="1.500" stroke-linecap="round"/></g><g transform="translate(9 17) scale(0.85)"><g class="hx-wg hx-b"><path d="M0 0C-3-12-15-11-12-2c1 4 7 5 12 2zM0 0C3-12 15-11 12-2 11 2 5 3 0 0z" fill="#3f8fe6" stroke="#fff" stroke-width=".800"/><path d="M0 0C-8 0-10 8-5 9-1 9 0 4 0 0zM0 0c8 0 10 8 5 9C1 9 0 4 0 0z" fill="#9fe0ff" stroke="#fff" stroke-width=".700"/><circle cx="-8" cy="-4" r="1.400" fill="#fff3b0"/><circle cx="8" cy="-4" r="1.400" fill="#fff3b0"/></g><path d="M0-6V8M0-6l-3-4M0-6l3-4" stroke="#2a1440" stroke-width="1.500" stroke-linecap="round"/></g><g transform="translate(39 17) scale(0.85)"><g class="hx-wg hx-c"><path d="M0 0C-3-12-15-11-12-2c1 4 7 5 12 2zM0 0C3-12 15-11 12-2 11 2 5 3 0 0z" fill="#e0559a" stroke="#fff" stroke-width=".800"/><path d="M0 0C-8 0-10 8-5 9-1 9 0 4 0 0zM0 0c8 0 10 8 5 9C1 9 0 4 0 0z" fill="#ffd0a8" stroke="#fff" stroke-width=".700"/><circle cx="-8" cy="-4" r="1.400" fill="#fff3b0"/><circle cx="8" cy="-4" r="1.400" fill="#fff3b0"/></g><path d="M0-6V8M0-6l-3-4M0-6l3-4" stroke="#2a1440" stroke-width="1.500" stroke-linecap="round"/></g><circle cx="16" cy="21.500" r="1.500" fill="#fff"/><circle cx="32" cy="21.500" r="1.500" fill="#fff"/><circle cx="24" cy="20.500" r="1.800" fill="#ff9fe6"/></g>',
    orbit: '<g transform="translate(4.300 6) scale(.82)"><path d="M7 28C7 13 14 6 24 6s17 7 17 22z" fill="#4634a8" stroke="#a99bff"/><g fill="#fff"><circle cx="16" cy="16" r="1"/><circle cx="29" cy="12" r="1.200"/><circle cx="34" cy="21" r=".9"/><circle cx="21" cy="23" r="1"/></g><ellipse cx="24" cy="15" rx="24" ry="6.500" fill="none" stroke="#c9b3ff" stroke-width="1.200" transform="rotate(-9 24 15)"/><g transform="rotate(-9 24 15)"><g class="hx-ob"><circle r="4" fill="#ffb35f" stroke="#fff3c4" stroke-width=".700"/><path d="M-6 1.500Q0-2 6-1.500" stroke="#ffe9c4" stroke-width="1.200" fill="none"/></g><g class="hx-ob hx-b"><circle r="2.600" fill="#5fd3ff" stroke="#fff" stroke-width=".700"/></g></g><path d="M5 25h38v4H5z" fill="#ffd45f" stroke="#8a5a0a" stroke-width=".800"/></g>',
    auroracrown: '<g transform="translate(4.300 6) scale(.82)"><defs><linearGradient id="hxau" x2="1"><stop stop-color="#4dffb8"/><stop offset=".5" stop-color="#5fc8ff"/><stop offset="1" stop-color="#d98aff"/></linearGradient></defs><g class="hx-hue"><path d="M4 26 1 9l9 6 1-17 9 13 4-19 4 19 9-13 1 17 9-6-3 17q-20-7-40 0z" fill="url(#hxau)" stroke="#fff" stroke-width="1.200" stroke-linejoin="round"/><path d="M11 1l3 18M24-4v20M37 1l-3 18" stroke="#fff" stroke-width="1.200" opacity=".7"/></g><path d="M3 24q21-7 42 0v5q-21-7-42 0z" fill="#e6f0ff" stroke="#6a7fb8" stroke-width=".800"/><path class="hx-tw" d="M24 13q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5z" fill="#fff"/></g>',
    beret: '<path d="M5 24C2 12 14 6 27 7c14 1 20 9 16 16-10 5-28 6-38 1z" fill="#c22f45"/><path d="M8 24q16 5 33 0l-1 4q-15 4-31 0z" fill="#8f1f32"/><path d="M25 8q1-4 4-5" stroke="#8f1f32" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M12 14q6-4 14-3" stroke="#ec7f90" stroke-width="2" fill="none" stroke-linecap="round"/>',
    headband: '<path d="M4 21q20-9 40 0v7q-20-9-40 0z" fill="#e0393e"/><path d="M4 24.500q20-9 40 0" stroke="#fff" stroke-width="2" fill="none"/><path d="M43 22l5-5-1 8 1 6-6-3z" fill="#b3242c"/>',
    frog: '<path d="M6 28C6 15 14 9 24 9s18 6 18 19z" fill="#5cc63c"/><circle cx="13" cy="9" r="7" fill="#5cc63c"/><circle cx="35" cy="9" r="7" fill="#5cc63c"/><circle cx="13" cy="8" r="4.400" fill="#fff"/><circle cx="35" cy="8" r="4.400" fill="#fff"/><circle cx="14" cy="8.500" r="2.200" fill="#1b1b2b"/><circle cx="34" cy="8.500" r="2.200" fill="#1b1b2b"/><path d="M15 19q9 6 18 0" stroke="#1f5c17" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="11" cy="20" rx="2.600" ry="1.700" fill="#ff8fa3"/><ellipse cx="37" cy="20" rx="2.600" ry="1.700" fill="#ff8fa3"/>',
    papercrown: '<path d="M5 28V9l9 9L24 5l10 13 9-9v19z" fill="#fff" stroke="#9db7e0" stroke-width="1.400" stroke-linejoin="round"/><path d="M7 24h34" stroke="#ff7f9f" stroke-width="2.200" stroke-dasharray="4 3"/><path d="m24 13 1.300 2.700 3 .4-2.200 2 .6 3-2.700-1.500-2.700 1.500.6-3-2.200-2 3-.4z" fill="#ffcf4a"/>',
    jester: '<path d="M24 26C20 12 10 6 3 12c-3 3-2 8 0 9 3-4 8-3 9 7z" fill="#a34fd0"/><path d="M24 26C28 12 38 6 45 12c3 3 2 8 0 9-3-4-8-3-9 7z" fill="#2fa35b"/><path d="M12 28C14 14 19 6 24 3c5 3 10 11 12 25z" fill="#f2c230"/><path d="M24 3c5 3 10 11 12 25H24z" fill="#e0393e"/><path d="M8 24l5 5 5-5 6 5 6-5 5 5 5-5v6H8z" fill="#fff3d0" stroke="#b5842a"/><g fill="#ffd45f" stroke="#9a6f00"><circle cx="3" cy="22" r="2.800"/><circle cx="45" cy="22" r="2.800"/><circle cx="24" cy="3" r="2.800"/></g>',
    pharaoh: '<path d="M4 29C3 13 12 4 24 4s21 9 20 25z" fill="#f2c230"/><path d="M6 24q-1-9 5-14M11 27Q9 14 17 7M37 27Q39 14 31 7M42 24q1-9-5-14M24 4v9" stroke="#1d5fb0" stroke-width="3" fill="none"/><path d="M3 25q21-8 42 0v5q-21-8-42 0z" fill="#ffe48a" stroke="#9a6f00"/><path d="M24 25c-5-5-5-10 0-12-4-3-3-10 1-10 5 0 4 6 2 8 4 4 3 10-3 14z" fill="#ffe48a" stroke="#8a5a0a"/><circle cx="23.500" cy="6.500" r="1.200" fill="#d62f2f"/><circle cx="12" cy="25.500" r="1.700" fill="#e0393e"/><circle cx="36" cy="25.500" r="1.700" fill="#e0393e"/>',
    dragonhelm: '<g transform="translate(3.400 5) scale(.86)"><path d="M8 29C6 14 14 6 24 6s18 8 16 23l-7-4H15z" fill="#5a1f2a" stroke="#2a0a10"/><path d="M12 13C4 12 0 6 1-1c5 5 11 5 16 8zM36 13c8-1 12-7 11-14-5 5-11 5-16 8z" fill="#ffe08a" stroke="#8a5a0a"/><path d="M24 2l4 9-4 12-4-12z" fill="#e0483a" stroke="#ffd98a"/><path d="M12 20l9 3-7 3zM36 20l-9 3 7 3z" fill="#ffcf4a"/><path d="M14 27l3 4 2-4M29 27l2 4 3-4" fill="#fff6dc"/><path d="M15 11q-3 4-3 8M33 11q3 4 3 8" stroke="#c2505a" stroke-width="1.600" fill="none"/></g>',
    icecrown: '<g transform="translate(3.400 5) scale(.86)"><path d="M5 28 2 11l8 7 2-15 8 12 4-17 4 17 8-12 2 15 8-7-3 17q-19-6-38 0z" fill="#d9f4ff" stroke="#4f9bd0" stroke-width="1.300" stroke-linejoin="round"/><path d="M12 5l3 13M24 0v18M36 5l-3 13" stroke="#fff" stroke-width="1.600"/><path d="m24 14 3.500 5-3.500 5-3.500-5z" fill="#5fc8ff" stroke="#fff"/><circle cx="13" cy="22" r="1.800" fill="#5fc8ff"/><circle cx="35" cy="22" r="1.800" fill="#5fc8ff"/></g>',
    flamecrown: '<g transform="translate(3.400 5) scale(.86)"><g class="hx-fl"><path d="M5 24C1 14 7 12 6 4c6 4 7 8 8 13C14 8 19 5 18-5c8 6 8 13 8 19 1-6 6-9 6-16 6 6 5 13 4 19 2-4 6-6 6-11 4 7 3 13 1 18z" fill="#e0431c"/></g><g class="hx-fl hx-b"><path d="M9 25c-2-7 2-9 2-14 4 4 4 8 5 11 0-7 4-10 4-17 5 5 5 11 5 17 1-5 5-7 5-12 4 5 3 10 3 14 1-3 4-4 4-8 3 4 2 7 1 10z" fill="#ff9a24"/><path d="M14 25c0-5 3-6 3-10 3 3 3 7 7 10 1-4 4-6 4-10 4 4 3 7 5 10z" fill="#ffe48a"/></g><path d="M4 23q20-6 40 0v6q-20-6-40 0z" fill="#f2c230" stroke="#8a5a0a"/><circle cx="24" cy="23.500" r="2.400" fill="#e0393e" stroke="#fff3c4" stroke-width=".8"/><circle cx="13" cy="24.300" r="1.700" fill="#5fc8ff"/><circle cx="35" cy="24.300" r="1.700" fill="#5fc8ff"/></g>',
    starcrown: '<g transform="translate(3.400 5) scale(.86)"><path d="M3 28q21-10 42 0" fill="none" stroke="#c9b3ff" stroke-width="4"/><path d="M3 28q21-10 42 0" fill="none" stroke="#fff" stroke-width="1.200"/><path d="M6 21.6V25" stroke="#c9b3ff" stroke-width="1"/><path class="hx-tw hx-a" d="M6 12.4l1.4 3.1 3.3 0.4-2.4 2.3 0.6 3.4-2.9-1.7-2.9 1.7 0.6-3.4-2.4-2.3 3.3-0.4z" fill="#fff0a8" stroke="#c98a16" stroke-width=".700" stroke-linejoin="round"/><path d="M15 13.4V25" stroke="#c9b3ff" stroke-width="1"/><path class="hx-tw hx-b" d="M15 2.5999999999999996l1.6 3.7 3.9 0.4-2.8 2.7 0.8 4-3.5-1.9-3.5 1.9 0.8-4-2.8-2.7 3.9-0.4z" fill="#fff0a8" stroke="#c98a16" stroke-width=".700" stroke-linejoin="round"/><path d="M24 8V25" stroke="#c9b3ff" stroke-width="1"/><path class="hx-tw hx-c" d="M24 -6l2.1 4.8 5 0.6-3.6 3.5 1 5.2-4.5-2.5-4.5 2.5 1-5.2-3.6-3.5 5-0.6z" fill="#ffd45f" stroke="#c98a16" stroke-width=".700" stroke-linejoin="round"/><path d="M33 13.4V25" stroke="#c9b3ff" stroke-width="1"/><path class="hx-tw hx-d" d="M33 2.5999999999999996l1.6 3.7 3.9 0.4-2.8 2.7 0.8 4-3.5-1.9-3.5 1.9 0.8-4-2.8-2.7 3.9-0.4z" fill="#fff0a8" stroke="#c98a16" stroke-width=".700" stroke-linejoin="round"/><path d="M42 21.6V25" stroke="#c9b3ff" stroke-width="1"/><path class="hx-tw hx-b" d="M42 12.4l1.4 3.1 3.3 0.4-2.4 2.3 0.6 3.4-2.9-1.7-2.9 1.7 0.6-3.4-2.4-2.3 3.3-0.4z" fill="#fff0a8" stroke="#c98a16" stroke-width=".700" stroke-linejoin="round"/><circle cx="24" cy="21" r="2.600" fill="#8fd8ff" stroke="#fff"/></g>',
    unicorn: '<g transform="translate(5.3 6.4) scale(.78)"><path d="M3 29C6 17 14 12 24 12s18 5 21 17" fill="none" stroke="#ff9fd0" stroke-width="4"/><path d="M8 25 5 11l12 6zM40 25l3-14-12 6z" fill="#fff" stroke="#d9b8f2" stroke-width="1.2" stroke-linejoin="round"/><path d="m9 20-1-5 5 3zM39 20l1-5-5 3z" fill="#ffb3d1"/><path d="M24-8 30 17H18z" fill="#ffd45f" stroke="#c98a16" stroke-width="1" stroke-linejoin="round"/><path d="m20.500 8 7-2.500M19 13.500l9.500-3M22 2l4-1.500" stroke="#e09a1c" stroke-width="1.6"/><circle cx="15" cy="17" r="4" fill="#ff8fc7"/><path d="M12.6 17a2.4 2.4 0 1 1 3.6 2M14.2 17a1.2 1.2 0 1 1 1.6 0.8" fill="none" stroke="#d9487f" stroke-width="1"/><circle cx="33" cy="17" r="4" fill="#c79bff"/><path d="M30.6 17a2.4 2.4 0 1 1 3.6 2M32.2 17a1.2 1.2 0 1 1 1.6 0.8" fill="none" stroke="#8a5cd0" stroke-width="1"/><circle cx="24" cy="18" r="4.6" fill="#8fd8ff"/><path d="M21.240000000000002 18a2.76 2.76 0 1 1 4.14 2.3M23.08 18a1.38 1.38 0 1 1 1.8399999999999999 0.9199999999999999" fill="none" stroke="#3f95c9" stroke-width="1"/></g>',
    bunny: '<g transform="translate(5.3 6.4) scale(.78)"><path d="M4 29C8 21 15 18 24 18s16 3 20 11" fill="none" stroke="#ff9fc3" stroke-width="3.500"/><path d="M15 21C5 8 7-9 13-9s9 14 7 28zM33 21C43 8 41-9 35-9s-9 14-7 28z" fill="#fff" stroke="#d6c4d2" stroke-width="1.200"/><path d="M15 16C10 6 10-4 13-4s5 9 4 19zM33 16C38 6 38-4 35-4s-5 9-4 19z" fill="#ffb3d1"/><path d="M36 21l-9-5v10zM36 21l9-5v10z" fill="#ff5fa2" stroke="#c2306f" stroke-linejoin="round"/><circle cx="36" cy="21" r="2.600" fill="#ffd0e4"/></g>',
    roses: '<path d="M4 27Q24 13 44 27" fill="none" stroke="#3fa35a" stroke-width="3.500"/><path d="M10 20q-6-2-6-8 7 1 7 7zM38 20q6-2 6-8-7 1-7 7zM19 15q-3-5 0-9 4 4 2 9zM29 15q3-5 0-9-4 4-2 9z" fill="#5fc27a"/><circle cx="6" cy="25" r="5" fill="#ff9fc3"/><path d="M3 25a3 3 0 1 1 4.5 2.5M5 25a1.5 1.5 0 1 1 2 1" fill="none" stroke="#d9487f" stroke-width="1"/><circle cx="15" cy="20" r="5.6" fill="#ff5f93"/><path d="M11.64 20a3.36 3.36 0 1 1 5.04 2.8M13.88 20a1.68 1.68 0 1 1 2.2399999999999998 1.1199999999999999" fill="none" stroke="#b3235c" stroke-width="1"/><circle cx="25" cy="17" r="6.4" fill="#ffc4da"/><path d="M21.16 17a3.84 3.84 0 1 1 5.760000000000001 3.2M23.72 17a1.92 1.92 0 1 1 2.5600000000000005 1.2800000000000002" fill="none" stroke="#e0659c" stroke-width="1"/><circle cx="35" cy="20" r="5.6" fill="#ff5f93"/><path d="M31.64 20a3.36 3.36 0 1 1 5.04 2.8M33.88 20a1.68 1.68 0 1 1 2.2399999999999998 1.1199999999999999" fill="none" stroke="#b3235c" stroke-width="1"/><circle cx="43" cy="25" r="5" fill="#ff9fc3"/><path d="M40 25a3 3 0 1 1 4.5 2.5M42 25a1.5 1.5 0 1 1 2 1" fill="none" stroke="#d9487f" stroke-width="1"/>',
    butterfly: '<g transform="translate(3 6.4) scale(.78)"><g transform="rotate(-10 34 14)"><path d="M34 16C30 0 14-6 13 5c-1 8 9 13 21 12zM34 16C38 0 54-6 55 5c1 8-9 13-21 12z" fill="#b04fd0" stroke="#6b2a8c" stroke-width="1.200"/><path d="M34 16C22 16 16 23 20 28c5 4 12-3 14-11zM34 16c12 0 18 7 14 12-5 4-12-3-14-11z" fill="#ff8fd0" stroke="#b3408c" stroke-width="1.200"/><circle cx="20" cy="6" r="2.600" fill="#ffe58a"/><circle cx="48" cy="6" r="2.600" fill="#ffe58a"/><path d="M34 9v17M34 10l-4-8M34 10l4-8" stroke="#3b1d63" stroke-width="2.200" stroke-linecap="round"/></g></g>',
    hearts: '<g transform="translate(5.3 6.4) scale(.78)"><path d="M4 29C8 21 15 18 24 18s16 3 20 11" fill="none" stroke="#e0397f" stroke-width="3.500"/><path d="M14 20 10 6M34 20l4-14" stroke="#c9ced8" stroke-width="1.800"/><path d="M10 10C-2 2 3-8 10-1c7-7 12 3 0 11zM38 10C26 2 31-8 38-1c7-7 12 3 0 11z" fill="#ff4f93" stroke="#c2306f" stroke-width="1.200"/><path d="M6 1q1-3 3-2M34 1q1-3 3-2" stroke="#fff" stroke-width="1.400" fill="none" stroke-linecap="round"/></g>',
    crown: '<path d="M4 27 6 7l10 9 8-13 8 13 10-9 2 20z" fill="#f2c230" stroke="#9a6f00" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="21" r="2.4" fill="#e0393e"/><circle cx="12" cy="22" r="1.7" fill="#2d6fd6"/><circle cx="36" cy="22" r="1.7" fill="#2fa35b"/>',
    top: '<ellipse cx="24" cy="26" rx="21" ry="3.6" fill="#1d1d24"/><rect x="12" y="3" width="24" height="23" rx="2.5" fill="#2b2b35"/><rect x="12" y="17" width="24" height="5" fill="#c0392b"/>',
    cap: '<path d="M7 26C7 12 15 7 26 7c10 0 15 7 15 19z" fill="#2d6fd6"/><path d="M28 21h18c0 4-5 6-18 6z" fill="#1f4fa0"/><circle cx="26" cy="7" r="2" fill="#f4effb"/>',
    grad: '<path d="M24 3 46 12 24 21 2 12z" fill="#23232b"/><path d="M13 17v6c3 3 19 3 22 0v-6l-11 4.5z" fill="#34343f"/><path d="M40 13v11" stroke="#f2c230" stroke-width="2"/><circle cx="40" cy="25" r="2" fill="#f2c230"/>',
    sunhat: '<ellipse cx="24" cy="25" rx="23" ry="4.5" fill="#e8c26a"/><path d="M11 25C11 10 17 6 24 6s13 4 13 19z" fill="#f3d484"/><path d="M11 21h26v4H11z" fill="#e0393e"/>',
    santa: '<path d="M6 27C6 11 16 5 33 8l9 4-2 15z" fill="#d12a2a"/><rect x="5" y="22" width="38" height="6" rx="3" fill="#fff"/><circle cx="43" cy="11" r="4" fill="#fff"/>',
    cowboy: '<path d="M2 20c5 6 12 6 22 1 10 5 17 5 22-1-3 8-10 9-22 7C12 29 5 28 2 20z" fill="#8b5a2b"/><path d="M12 22C12 9 16 4 24 6c8-2 12 3 12 16-8 3-16 3-24 0z" fill="#a8703a"/><path d="M12 19h24v3H12z" fill="#5a3a18"/>',
    helmet: '<path d="M8 28V15C8 7 15 3 24 3s16 4 16 12v13z" fill="#aab2c0" stroke="#6b7384" stroke-width="1.5"/><path d="M22 3h4v25h-4z" fill="#8892a3"/><path d="M12 17h24v3H12z" fill="#4c5364"/><path d="M24 3c-3-3-1-2 0-3 3 1 4 2 0 3z" fill="#e0393e"/>',
    horns: '<path d="M7 28C1 18 3 8 12 3c-1 8 1 14 8 22z" fill="#c0392b"/><path d="M41 28c6-10 4-20-5-25 1 8-1 14-8 22z" fill="#c0392b"/>',
    halo: '<ellipse cx="24" cy="15" rx="16" ry="5.5" fill="none" stroke="#f6d866" stroke-width="4"/><ellipse cx="24" cy="15" rx="16" ry="5.5" fill="none" stroke="#fff6c0" stroke-width="1.2"/>',
    wizard: '<path d="M2 28c14-1 30-1 44 0-6-3-9-8-10-12L26 1c-1 8-4 18-10 22C11 25 6 27 2 28z" fill="#5e2a8c"/><path d="M3 27c14-1 30-1 42 0v2c-14-1-28-1-42 0z" fill="#46206b"/><path d="m23 14 1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z" fill="#f6d866"/>',
    beanie: '<path d="M8 27C7 12 14 7 24 7s17 5 16 20z" fill="#2fa35b"/><path d="M14 25V10M24 25V7M34 25V10" stroke="#23804a" stroke-width="2"/><rect x="6" y="22" width="36" height="7" rx="3" fill="#f4effb"/><circle cx="24" cy="5" r="5" fill="#f4effb"/>',
    party: '<path d="M11 28 24 2l13 26z" fill="#e05a9c"/><path d="m16 18 17 5M20 10l9 3" stroke="#ffd45f" stroke-width="3"/><circle cx="24" cy="3" r="3.5" fill="#5fc8ff"/><path d="M10 27q14 4 28 0" stroke="#ffd45f" stroke-width="3" fill="none"/>',
    bow: '<path d="M24 22 6 11q-3 10 0 18zM24 22l18-11q3 10 0 18z" fill="#e0393e" stroke="#9c1f26" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="22" r="5.5" fill="#ff6b70" stroke="#9c1f26" stroke-width="1.5"/>',
    chef: '<path d="M12 22C2 20 4 6 15 9c2-9 16-9 18 0 11-3 13 11 3 13z" fill="#fff" stroke="#c9ced8" stroke-width="1.2"/><rect x="12" y="19" width="24" height="10" rx="2" fill="#eef1f6" stroke="#c9ced8" stroke-width="1.2"/><path d="M19 20v8M29 20v8" stroke="#c9ced8"/>',
    catears: '<path d="M5 29 8 4l15 17zM43 29 40 4 25 21z" fill="#3b3f55" stroke="#20222e" stroke-width="1.5" stroke-linejoin="round"/><path d="m9 23 1-13 8 9zM39 23l-1-13-8 9z" fill="#ff9fb2"/>',
    headset: '<path d="M7 27C5 -1 43 -1 41 27" stroke="#2b2b35" stroke-width="4.5" fill="none"/><rect x="1" y="17" width="10" height="13" rx="4.5" fill="#e0393e"/><rect x="37" y="17" width="10" height="13" rx="4.5" fill="#e0393e"/>',
    flowers: '<path d="M4 27q20-12 40 0" stroke="#3fa34d" stroke-width="3.5" fill="none"/>' + [[7, 25, "#ff8fb8"], [15, 20, "#ffd45f"], [24, 18, "#fff"], [33, 20, "#a47bff"], [41, 25, "#ff8a5c"]].map(([x, y, c]) => [0, 72, 144, 216, 288].map((d) => `<circle cx="${x}" cy="${y - 3.2}" r="2.6" fill="${c}" transform="rotate(${d} ${x} ${y})"/>`).join("") + `<circle cx="${x}" cy="${y}" r="2" fill="#f2a20c"/>`).join(""),
    propeller: '<path d="M9 28C9 15 15 10 24 10s15 5 15 18z" fill="#e0393e"/><path d="M24 10c-6 3-7 10-7 18h14c0-8-1-15-7-18z" fill="#f2c230"/><path d="M24 11V5" stroke="#444" stroke-width="2"/><ellipse cx="15" cy="4.5" rx="9" ry="3" fill="#2d6fd6"/><ellipse cx="33" cy="4.5" rx="9" ry="3" fill="#2fa35b"/><circle cx="24" cy="4.5" r="2.4" fill="#444"/>',
    mushroom: '<path d="M2 26C2 9 12 2 24 2s22 7 22 24q-22 7-44 0z" fill="#d8332f"/><circle cx="13" cy="13" r="4" fill="#fff"/><circle cx="28" cy="8" r="3" fill="#fff"/><circle cx="37" cy="18" r="4" fill="#fff"/><circle cx="23" cy="21" r="2.6" fill="#fff"/>',
    pirate: '<path d="M1 25C8 22 9 6 24 4c15 2 16 18 23 21-12 6-34 6-46 0z" fill="#1d1d24" stroke="#f2c230" stroke-width="1.5"/><circle cx="24" cy="15" r="4.5" fill="#fff"/><rect x="21.5" y="18" width="5" height="3.5" fill="#fff"/><circle cx="22.3" cy="15" r="1.2" fill="#1d1d24"/><circle cx="25.7" cy="15" r="1.2" fill="#1d1d24"/><path d="m16 23 16-3M16 20l16 3" stroke="#fff" stroke-width="1.6"/>',
    viking: '<path d="M11 21C0 19 0 8 3 1c2 7 7 9 12 11zM37 21c11-2 11-13 8-20-2 7-7 9-12 11z" fill="#f3e6c8" stroke="#a8905e" stroke-width="1.2"/><path d="M9 28C9 13 15 7 24 7s15 6 15 21z" fill="#9aa4b5"/><rect x="8" y="22" width="32" height="6" rx="2" fill="#7a5a2b"/><path d="M22 7h4v17h-4z" fill="#7a5a2b"/><circle cx="14" cy="25" r="1.4" fill="#f2c230"/><circle cx="24" cy="25" r="1.4" fill="#f2c230"/><circle cx="34" cy="25" r="1.4" fill="#f2c230"/>',
    sombrero: '<ellipse cx="24" cy="23" rx="24" ry="6.5" fill="#c98a2e"/><ellipse cx="24" cy="21.5" rx="21" ry="4.6" fill="#e8b04a"/><path d="M14 22C15 7 19 2 24 2s9 5 10 20z" fill="#e8b04a"/><path d="m14 19 4-4 3 4 3-4 3 4 3-4 4 4" stroke="#d12a2a" stroke-width="2.4" fill="none"/><path d="m5 24 4-2 4 4 5-3 6 4 6-4 5 3 4-4 4 2" stroke="#2fa35b" stroke-width="1.6" fill="none"/>',
    tiara: '<path d="M6 28q1-9 6-13l4 7 8-18 8 18 4-7q5 4 6 13-18-7-36 0z" fill="#e8ecf6" stroke="#8a94a6" stroke-width="1.4" stroke-linejoin="round"/><path d="m24 11 4 6-4 6-4-6z" fill="#5fc8ff" stroke="#2d6fd6"/><circle cx="12" cy="21" r="2" fill="#ff5fa2"/><circle cx="36" cy="21" r="2" fill="#ff5fa2"/><circle cx="24" cy="4" r="1.8" fill="#fff"/>',
    antlers: '<g stroke="#8fe9ff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 29C14 20 6 20 5 4M9 17 1 12M11 11l6-8M34 29c4-9 12-9 13-25M39 17l8-5M37 11l-6-8"/></g><g stroke="#fff" stroke-width="1" fill="none"><path d="M18 29C14 20 6 20 5 4M34 29c4-9 12-9 13-25"/></g><circle cx="5" cy="3" r="2" fill="#fff"/><circle cx="43" cy="3" r="2" fill="#fff"/>'
  };

  // ---- shapes: a closed outline in a 100 x 100 box, as points. Frames are drawn along these points, so each fits every shape. ----
  // fg: how big the figure is inside, hat: how far down the hat sits (of the size), so both fit the outline
  const poly = (n, r, cy, turn) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2 + (turn || 0); return [50 + r * Math.cos(a), (cy || 50) + r * Math.sin(a)]; });
  const curve = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI));
  const roundSquare = [[78, 2], [88, 3], [95, 7], [98, 14], [98, 86], [95, 93], [88, 97], [78, 98], [22, 98], [12, 97], [5, 93], [2, 86], [2, 14], [5, 7], [12, 3], [22, 2]];
  const SHAPES = {
    round: { p: curve(72, (t) => [50 + 49 * Math.sin(t), 50 - 49 * Math.cos(t)]), fg: 96, hat: 0 },
    square: { p: roundSquare, fg: 100, hat: 0 },
    octagon: { p: poly(8, 52, 50, Math.PI / 8), fg: 94, hat: 0 },
    pentagon: { p: poly(5, 53, 53), fg: 84, hat: .05 },
    hexagon: { p: poly(6, 53, 50), fg: 90, hat: .02 },
    diamond: { p: [[50, 0], [100, 50], [50, 100], [0, 50]], fg: 70, hat: .1, y: 72 },
    triangle: { p: [[50, 0], [101, 94], [-1, 94]], fg: 66, hat: .2, y: 94 },
    shield: { p: [[50, 1], [95, 10], [94, 52], [87, 70], [74, 85], [50, 99], [26, 85], [13, 70], [6, 52], [5, 10]], fg: 86, hat: 0 },
    heart: { p: curve(72, (t) => [50 + 50 * Math.pow(Math.sin(t), 3), 44 - 3.1 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]), fg: 76, hat: .1, y: 70 },
    flower: { p: curve(96, (t) => { const r = 46 + 5 * Math.cos(8 * t); return [50 + r * Math.sin(t), 50 - r * Math.cos(t)]; }), fg: 90, hat: .02 },
    star: { p: poly(10, 56, 53).map(([x, y], i) => (i % 2 ? [50 + (x - 50) * .66, 53 + (y - 53) * .66] : [x, y])), fg: 66, hat: .14, y: 76 }
  };
  const shapeOf = (id) => (has(SHAPES, id) ? id : "round");
  const f1 = (n) => Math.round(n * 10) / 10;
  const pathOf = (p) => "M" + p.map(([x, y]) => f1(x) + " " + f1(y)).join("L") + "Z";
  const uri = (s) => "url(\x27data:image/svg+xml," + encodeURIComponent(s).replace(/\x27/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29") + "\x27)";
  // n places evenly along the outline: [x, y, angle of the outward normal in degrees (0 = up)]
  function along(p, n, shift) {
    const seg = p.map((a, i) => { const b = p[(i + 1) % p.length]; return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
    const total = seg.reduce((s, x) => s + x.l, 0), out = [];
    for (let i = 0; i < n; i++) {
      let d = ((i + (shift || 0)) / n) * total, k = 0;
      while (d > seg[k].l && k < seg.length - 1) d -= seg[k++].l;
      const { a, b, l } = seg[k], t = l ? d / l : 0;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI]);
    }
    return out;
  }
  // things to string along a frame, drawn pointing outwards (up = away from the avatar)
  const deco = (p, n, fn, shift) => along(p, n, shift).map(([x, y, a], i) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})">${fn(i)}</g>`).join("");
  const grad = (cols) => `<defs><linearGradient id="g" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">${cols.map((c, i) => `<stop offset="${f1(i / (cols.length - 1))}" stop-color="${c}"/>`).join("")}</linearGradient></defs>`;
  const line = (d, c, w, x) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"${/linecap/.test(x || "") ? "" : ' stroke-linecap="round"'} ${x || ""}/>`;
  const band = (d, cols, w) => grad(cols) + line(d, "#0006", (w || 7) + 2) + line(d, "url(#g)", w || 7) + line(d, "#fff8", 1.2);
  const dot = (x, y, r, c, e) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${e || ""}/>`;
  const shape = (d, c, e) => `<path d="${d}" fill="${c}" ${e || ""}/>`;
  const blossom = (c, core, r) => [0, 72, 144, 216, 288].map((a) => dot(0, -r, r * .85, c, `transform="rotate(${a})"`)).join("") + dot(0, 0, r * .6, core);
  const STAR = "M0-7 2-2 7-2 3 1 4 6 0 3-4 6-3 1-7-2-2-2Z";
  const leaf = (c) => shape("M0 0C-6-3-6-10 0-13C6-10 6-3 0 0Z", c, 'stroke="#0005" stroke-width=".8"');
  const NOTE = "M-2 4a3.200 2.600 0 1 0 2.400 2.500V-5l5-1.500v7a3.200 2.600 0 1 0 2.400 2.500V-11L-2-7.500Z";
  const ROSE = (r, k, d) => dot(0, 0, r, k, 'stroke="' + d + '" stroke-width="1"') + '<path d="M' + f1(-r * .6) + ' 0a' + f1(r * .6) + " " + f1(r * .6) + " 0 1 1 " + f1(r * .9) + " " + f1(r * .5) + "M" + f1(-r * .2) + " 0a" + f1(r * .3) + " " + f1(r * .3) + " 0 1 1 " + f1(r * .4) + " " + f1(r * .2) + '" fill="none" stroke="' + d + '" stroke-width="1.100"/>';
  const FLAME = (h, a, b, cc) => shape("M-7 2C-9-7-2-10 0-" + h + "C5-10 9-7 7 2Z", a) + shape("M-4 1C-5-5-1-7 1-" + f1(h * .7) + "C4-7 5-5 4 1Z", b) + shape("M-2 0C-2-3 0-4 1-" + f1(h * .4) + "C2-4 2-3 2 0Z", cc);
  const FRAMES = {
    rosegarden: (d, p) => line(d, "#2f7a3a", 5) + line(d, "#ffd98a", 1.6) + deco(p, 24, (i) => '<g transform="rotate(' + (i % 2 ? 45 : -45) + ') scale(.85)">' + leaf(i % 3 ? "#4cae5c" : "#2f8f4a") + "</g>") + deco(p, 9, (i) => ROSE(i % 3 ? 6 : 7.500, ["#e0294e", "#ff9fb8", "#fff0f4"][i % 3], ["#7a0f2a", "#b3315c", "#d98aa4"][i % 3])),
    stainedglass: (d, p) => line(d, "#17121f", 15) + deco(p, 26, (i) => shape("M-4.800-5H4.800L4 5H-4Z", ["#e0394e", "#ffcf4a", "#2fa35b", "#37b6d9", "#a34fd0", "#ff8a3c"][i % 6], 'stroke="#17121f" stroke-width="1.600"') + shape("M-3.500-4H0L-3 1Z", "#fff", 'opacity=".35"')) + deco(p, 4, () => dot(0, 0, 5, "#ffe9a8", 'stroke="#17121f" stroke-width="2"') + dot(-1.500, -1.500, 1.400, "#fff")),
    ocean: (d, p) => band(d, ["#bff3ff", "#2f9fd0", "#0f5f9a", "#5fd3e6"], 9) + deco(p, 20, (i) => '<path d="M-8 0C-6-8 2-11 7-6C3-7 1-4 3-1C0-1-4-1-8 0Z" fill="' + (i % 2 ? "#5fc8ee" : "#2f8fcc") + '" stroke="#fff" stroke-width="1.100"/>') + deco(p, 4, (i) => (i % 2 ? shape("M0-9 3-3 9-2 4 2 6 9 0 5-6 9-4 2-9-2-3-3Z", "#ff9f5f", 'stroke="#fff" stroke-width="1"') : shape("M0 6C-8 6-11-1-7-6-5-9 5-9 7-6 11-1 8 6 0 6Z", "#ffc0dc", 'stroke="#d9568c" stroke-width="1.100"') + line("M0 5V-7M-2 5-5-6M2 5 5-6", "#d9568c", 1)), .5),
    sunburst: (d, p) => deco(p, 24, (i) => shape(i % 2 ? "M-3.500 0 0-10 3.500 0Z" : "M-5 0C-4-7 2-9 0-18C6-12 6-5 5 0Z", i % 2 ? "#ffe48a" : "#f2a52e", 'stroke="#a8650a" stroke-width=".9"')) + band(d, ["#fff3b0", "#e09a1c", "#ffe48a", "#b5700f"], 9) + deco(p, 8, () => shape("M0-4 3 0 0 4-3 0Z", "#e0483a", 'stroke="#fff3b0" stroke-width="1"')),
    moonphases: (d, p) => band(d, ["#c9d4ff", "#2a2f6b", "#8f9ae0", "#1a1d4a"], 8) + deco(p, 8, (i) => dot(0, 0, 7, "#fff3d0", 'stroke="#8a8fc4" stroke-width="1.100"') + (i === 0 ? dot(-2, -1.500, 1.300, "#e0cda0") + dot(2, 2, 1.700, "#e0cda0") : i === 4 ? dot(0, 0, 6, "#23285a") : dot(i < 4 ? i * 1.900 : (i - 8) * 1.900, 0, 6.200, "#23285a"))) + deco(p, 8, () => shape("M0-5Q0 0 5 0Q0 0 0 5Q0 0-5 0Q0 0 0-5Z", "#fff"), .5),
    aurora: (d, p) => line(d, "#5fffc4", 15, 'opacity=".25"') + deco(p, 34, (i) => shape("M-5 1C-5-6-2-9 0-" + (10 + ((i * 5) % 4) * 4) + "C2-9 5-6 5 1Z", ["#4dffb8", "#5fc8ff", "#b98aff", "#ff8fe0"][i % 4], 'opacity=".7"')) + band(d, ["#4dffb8", "#5fc8ff", "#d98aff", "#4dffb8"], 7) + deco(p, 9, (i) => dot(0, -8 - (i % 3) * 3, 1.300, "#fff")),
    spiritfire: (d, p) => deco(p, 26, (i) => FLAME(17 + (i % 3) * 4, ["#1c2f9a", "#2a5fe0", "#4a2fc0"][i % 3], "#4fc8ff", "#f0feff")) + band(d, ["#e6fcff", "#2a5fe0", "#8fe9ff", "#241a7a"], 7) + deco(p, 4, () => dot(0, 0, 4, "#7a4dff", 'stroke="#fff" stroke-width="1.400"'), .5),
    fairydust: (d, p) => [1, -1].map((s) => '<g transform="translate(50 52) scale(' + s + ' 1)" opacity=".92"><path d="M38 6C46-26 62-40 69-30C74-18 62 0 42 10Z" fill="#e6fbff" stroke="#8fd8ff" stroke-width="1.500"/><path d="M40 14C56 10 70 18 68 30C62 40 46 32 38 22Z" fill="#ffe3f6" stroke="#ff9fd6" stroke-width="1.500"/><path d="M42 6C52-10 60-22 66-26M42 17C52 18 60 24 64 28" stroke="#fff" stroke-width="1.200" fill="none"/></g>').join("") + band(d, ["#ffe9a8", "#ff9fe0", "#c79bff", "#9ff0d8", "#ffe9a8"], 7) + deco(p, 12, (i) => (i % 2 ? shape("M0-6Q0 0 6 0Q0 0 0 6Q0 0-6 0Q0 0 0-6Z", "#fff") : blossom(["#ffb3d9", "#d9c4ff", "#fff"][(i / 2) % 3], "#ffd45f", 3.200))),
    tempest: (d, p) => line(d, "#6f8fff", 15, 'opacity=".25"') + deco(p, 13, (i) => '<g fill="' + ["#5a6c94", "#7f92bc", "#46567c"][i % 3] + '"><circle r="6.500"/><circle cx="6" cy="1" r="5"/><circle cx="-6" cy="1" r="5"/></g>') + deco(p, 7, (i) => shape("M2-2-5-11H0L-3-20 7-9H2L6-2Z", "#fff36b", 'stroke="#fff" stroke-width="1" stroke-linejoin="round"')) + band(d, ["#c9d8ff", "#2a3560", "#8fa8ff", "#1c2444"], 6),
    onyx: (d) => band(d, ["#5a5f70", "#14141a", "#4a4e5e", "#0a0a0e"], 8),
    rosegold: (d) => band(d, ["#ffe0d4", "#d98a7a", "#ffc9b8", "#b8685a"], 8),
    chess: (d) => line(d, "#2a1a12", 11) + line(d, "#f2e6cc", 8.5) + line(d, "#5a3a28", 8.5, 'stroke-dasharray="8 8" stroke-linecap="butt"'),
    notes: (d, p) => line(d, "#4338ca", 6) + line(d, "#c7d2fe", 1.2) + deco(p, 11, (i) => shape(NOTE, ["#fff", "#fde68a", "#a5f3fc", "#fbcfe8"][i % 4], 'stroke="#1e1b4b" stroke-width="1" transform="translate(-1 -1) scale(.95)"')),
    honey: (d, p) => band(d, ["#ffe08a", "#e09a1c", "#ffcf4a"], 7) + deco(p, 16, (i) => shape("M0-7 6-3.500V3.500L0 7-6 3.500V-3.500Z", i % 3 ? "#ffb52e" : "#ffe08a", 'stroke="#8a5210" stroke-width="1.300"')) + deco(p, 4, () => '<g transform="translate(0 -9)">' + shape("M-1-3C-8-10-10-1-2 0ZM1-3C8-10 10-1 2 0Z", "#e6f7ff", 'stroke="#8ab" stroke-width=".7"') + '<ellipse rx="4.600" ry="3.600" fill="#ffd45f" stroke="#3b2410" stroke-width="1"/><path d="M-1.500-3.200v6.400M1.500-3.200v6.400" stroke="#3b2410" stroke-width="1.500"/></g>', .4),
    pirate: (d, p) => line(d, "#5a3a1a", 10) + line(d, "#c99a5a", 7.5, 'stroke-dasharray="5 3" stroke-linecap="butt"') + deco(p, 12, (i) => (i % 3 ? dot(0, 0, 5, "#ffcf4a", 'stroke="#8a5a0a" stroke-width="1.300"') + dot(0, 0, 2.6, "none", 'stroke="#b5842a" stroke-width="1"') : shape("M-6-2-3-6H3L6-2 0 7Z", ["#ff4f6b", "#4fc3ff", "#5fe08a", "#c27bff"][i / 3], 'stroke="#fff" stroke-width="1"'))) + '<g transform="translate(50 101)"><path d="M-17-7 17 9M17-7-17 9" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M-17-7 17 9M17-7-17 9" stroke="#2a1a12" stroke-width="1" opacity=".3"/><circle cy="-3" r="10.500" fill="#fff" stroke="#2a1a12" stroke-width="1.400"/><rect x="-5" y="4" width="10" height="7" rx="2" fill="#fff" stroke="#2a1a12" stroke-width="1.200"/><circle cx="-4" cy="-3" r="2.800" fill="#2a1a12"/><circle cx="4" cy="-3" r="2.800" fill="#2a1a12"/><path d="M0 0l-1.500 3h3zM-1.700 6v4M1.700 6v4" fill="#2a1a12" stroke="#2a1a12" stroke-width=".8"/></g>',
    phoenix: (d, p) => deco(p, 26, (i) => shape("M-7 2C-9-7-2-10 0-" + (17 + (i % 3) * 4) + "C5-10 9-7 7 2Z", ["#b3241a", "#e0431c", "#d9361c"][i % 3]) + shape("M-4 1C-5-5-1-7 1-" + (12 + (i % 3) * 3) + "C4-7 5-5 4 1Z", "#ff9a24") + shape("M-2 0C-2-3 0-4 1-7C2-4 2-3 2 0Z", "#fff0b0")) + band(d, ["#ffe48a", "#c2380f", "#ffcf4a", "#8a1a10"], 7) + [1, -1].map((s) => '<g transform="translate(50 50) scale(' + s + ' 1)">' + [0, 1, 2, 3].map((i) => shape("M40 " + (2 + i * 8) + "C54 " + (-16 + i * 7) + " 62 " + (-26 + i * 9) + " " + (68 - i * 4) + " " + (-30 + i * 11) + "C66 " + (-10 + i * 10) + " 56 " + (6 + i * 9) + " 40 " + (12 + i * 8) + "Z", ["#ffcf4a", "#ff9a24", "#ea5a1c", "#b3241a"][i], 'stroke="#fff0b0" stroke-width="1"')).join("") + "</g>").join("") + '<g transform="translate(50 1)">' + shape("M-9 6C-11-6-4-12 0-19C4-12 11-6 9 6Z", "#e0431c", 'stroke="#ffe48a" stroke-width="1.400"') + shape("M-4 5C-5-2-1-5 0-10C2-5 5-2 4 5Z", "#ffe48a") + "</g>",
    cosmos: (d, p) => band(d, ["#6a4fe0", "#120a3a", "#e05ad0", "#1a0f52", "#4fc3ff", "#120a3a"], 11) + deco(p, 23, (i) => dot(0, (i % 5) - 2, i % 4 ? .8 : 1.7, "#fff")) + deco(p, 4, (i) => shape("M0-9Q0 0 9 0Q0 0 0 9Q0 0-9 0Q0 0 0-9Z", "#fff"), .5),
    leviathan: (d, p) => deco(p, 30, (i) => shape("M-6 1C-6-6-2-9 0-" + (11 + (i % 2) * 5) + "C2-9 6-6 6 1Z", i % 2 ? "#0b6a8a" : "#1aa39a", 'stroke="#bff7ee" stroke-width="1"')) + band(d, ["#8ff0e4", "#0b4f7a", "#38d6c4", "#0b4f7a"], 9) + deco(p, 22, () => line("M-3-1a3 3 0 0 0 6 0", "#c9fff0", 1)) + '<g transform="translate(50 100)"><path d="M-21-7C-14-17 14-17 21-7C25 1 14 9 9 13C5 17-5 17-9 13C-14 9-25 1-21-7Z" fill="#14808a" stroke="#c9fff0" stroke-width="1.500"/><path d="M-19-9C-29-13-31-21-27-27C-23-19-17-17-9-15ZM19-9C29-13 31-21 27-27C23-19 17-17 9-15Z" fill="#c9fff0" stroke="#0b4f7a"/><ellipse cx="-9" cy="-3" rx="4.600" ry="3.800" fill="#fff36b"/><ellipse cx="9" cy="-3" rx="4.600" ry="3.800" fill="#fff36b"/><path d="M-9-6.500V.5M9-6.500V.5" stroke="#06283a" stroke-width="1.800"/><path d="M-9 9Q0 14 9 9M-3 5v1.500M3 5v1.500" stroke="#06283a" stroke-width="1.600" fill="none" stroke-linecap="round"/></g>',
    pearls: (d, p) => line(d, "#e7b7d6", 4) + deco(p, 26, (i) => dot(0, 0, i % 5 ? 4.2 : 5.8, i % 5 ? "#fff3fa" : "#ffd9ec", 'stroke="#c99ab8" stroke-width=".9"') + dot(-1.4, -1.5, 1.3, "#fff")),
    ribbon: (d, p) => line(d, "#b3235c", 10) + line(d, "#ff8fbd", 8) + line(d, "#ffd3e6", 1.8, 'stroke-dasharray="3 6"') + '<g transform="translate(50 101)"><path d="M0 0C-10-16-28-16-28-3S-12 12 0 0ZM0 0C10-16 28-16 28-3S12 12 0 0Z" fill="#ff5fa2" stroke="#b3235c" stroke-width="1.6"/><path d="M-3 3-14 17-7 15-4 19 0 5 4 19 7 15 14 17 3 3Z" fill="#ff8fbd" stroke="#b3235c" stroke-width="1.4" stroke-linejoin="round"/></g>' + dot(50, 101, 5, "#ffc4da", 'stroke="#b3235c" stroke-width="1.6"'),
    butterflies: (d, p) => band(d, ["#ffc4e6", "#c79bff", "#9ad8ff", "#ffc4e6"], 6) + deco(p, 8, (i) => '<g transform="translate(0 -3) rotate(' + (i % 2 ? 24 : -24) + ') scale(' + (i % 2 ? .8 : 1.05) + ')">' + shape("M0 0C-4-13-16-12-13-3C-12 2-5 2 0 0ZM0 0C4-13 16-12 13-3C12 2 5 2 0 0Z", ["#ff7fc0", "#a67bff", "#5fc8ff", "#ffb347"][i % 4], 'stroke="#fff" stroke-width="1"') + shape("M0 0C-9 1-10 9-5 9C-1 8 0 4 0 0ZM0 0C9 1 10 9 5 9C1 8 0 4 0 0Z", ["#ffc4e6", "#d9c4ff", "#c4ecff", "#ffe0a8"][i % 4], 'stroke="#fff" stroke-width=".8"') + line("M0-6V7", "#4a2a6b", 1.8) + "</g>"),
    unicorn: (d, p) => band(d, ["#ff9fd0", "#ffd9a0", "#fff3a8", "#a8f0c8", "#9ad0ff", "#c9aaff", "#ff9fd0"], 11) + deco(p, 14, (i) => shape(i % 2 ? STAR : "M0-7Q0 0 7 0Q0 0 0 7Q0 0-7 0Q0 0 0-7Z", "#fff", 'transform="scale(' + (i % 2 ? .8 : 1) + ')"')) + '<g transform="translate(50 -2)"><path d="M0-19 6 5H-6Z" fill="#ffd45f" stroke="#c98a16" stroke-width="1.4" stroke-linejoin="round"/><path d="M-3-5 3-8M-4 1 5-3" stroke="#e09a1c" stroke-width="1.6"/></g>',
    silver: (d) => band(d, ["#f4f6fa", "#8f98a8", "#e8ecf3", "#7c8595"]),
    gold: (d) => band(d, ["#7a5a10", "#f6d866", "#c9961f", "#fff0a0", "#9b6f12"], 8),
    bronze: (d) => band(d, ["#6b3f1d", "#e0a06a", "#8a5128", "#f0c090"]),
    wood: (d, p) => band(d, ["#a8703a", "#5a3a18", "#a8703a"], 9) + line(d, "#3b2410", 1, 'stroke-dasharray="9 4"') + deco(p, 4, () => dot(0, 0, 2.2, "#d9d2c5"), .5),
    rope: (d) => line(d, "#7a5a2b", 9) + line(d, "#e3c488", 6.5, 'stroke-dasharray="4 3" stroke-linecap="butt"'),
    candy: (d) => line(d, "#9c1f26", 10) + line(d, "#fff", 8) + line(d, "#e0393e", 8, 'stroke-dasharray="7 7" stroke-linecap="butt"') + line(d, "#fff9", 1.4),
    pixel: (d, p) => deco(p, 36, (i) => `<rect x="-4" y="-4" width="8" height="8" fill="${["#ff5fa2", "#ffd45f", "#6fe38a", "#5fc8ff"][i % 4]}"/>`),
    flower: (d, p) => line(d, "#3f9a4c", 5) + deco(p, 11, (i) => blossom(["#ff8fb8", "#ffd45f", "#fff", "#c79bff"][i % 4], "#f2a20c", 4.2)),
    neon: (d) => line(d, "#00ffe6", 13, 'opacity=".18"') + line(d, "#00ffe6", 8, 'opacity=".4"') + line(d, "#00ffe6", 4) + line(d, "#fff", 1.4) + line(d, "#ff2fc8", 3, 'stroke-dasharray="26 40"'),
    fire: (d, p) => deco(p, 22, (i) => shape("M-6 0C-8-8 0-9 -1-" + (15 + (i % 3) * 4) + "C3-9 9-8 6 0Z", i % 2 ? "#ff7a18" : "#e0261a") + shape("M-3 0C-4-5 1-6 1-10C4-5 4-3 3 0Z", "#ffd24d")) + band(d, ["#ffd24d", "#ff7a18", "#c0180d"], 6),
    ice: (d, p) => deco(p, 16, (i) => shape("M-4 0 0-" + (9 + (i % 3) * 4) + " 4 0Z", "#d9f2ff", 'stroke="#5aa9d6" stroke-width="1"')) + band(d, ["#fff", "#7ec0e6", "#d9f2ff", "#5aa9d6"]),
    galaxy: (d, p) => band(d, ["#7a3fd6", "#1a0b3d", "#b388ff", "#1a0b3d", "#e05ad0"], 10) + deco(p, 17, (i) => dot(0, (i % 3) - 1, i % 4 ? .9 : 1.8, "#fff")),
    crystal: (d, p) => band(d, ["#b388ff", "#7c4dff", "#e1bee7", "#5e35b1"], 6) + deco(p, 12, (i) => shape("M-5 0-3-" + (7 + (i % 2) * 5) + " 0-" + (10 + (i % 2) * 5) + " 3-" + (7 + (i % 2) * 5) + " 5 0 0 3Z", i % 2 ? "#d1b3ff" : "#8a5cff", 'stroke="#fff" stroke-width=".8"')),
    royal: (d, p) => band(d, ["#f6d866", "#c9961f", "#fff0a0", "#c9961f"], 9) + line(d, "#7a1f35", 3) + deco(p, 8, (i) => shape("M0-6 5 0 0 6-5 0Z", i % 2 ? "#e0393e" : "#2d6fd6", 'stroke="#fff0a0" stroke-width="1.4"')),
    rainbow: (d, p) => band(d, ["#ff5fa2", "#ffd45f", "#6fe38a", "#5fc8ff", "#a47bff", "#ff5fa2"], 9) + deco(p, 10, () => shape("M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z", "#fff"), .5),
    vine: (d, p) => line(d, "#2f7a3a", 4) + deco(p, 20, (i) => `<g transform="rotate(${i % 2 ? 40 : -40})">${leaf(i % 3 ? "#4cbf5c" : "#8fd44a")}</g>`),
    bubbles: (d, p) => line(d, "#9fdcff", 3) + deco(p, 17, (i) => { const r = 3 + ((i * 7) % 4); return dot(0, -(i % 3), r, "#bfeaff55", 'stroke="#d8f4ff" stroke-width="1.2"') + dot(-r / 3, -(i % 3) - r / 3, r / 4, "#fff"); }),
    hearts: (d, p) => line(d, "#ff8fb8", 4) + deco(p, 13, (i) => shape("M0 4C-9-2-6-10 0-5C6-10 9-2 0 4Z", i % 2 ? "#ff5fa2" : "#e0393e", 'stroke="#fff" stroke-width="1"')),
    sakura: (d, p) => line(d, "#6b3f3f", 4) + deco(p, 9, (i) => blossom(i % 2 ? "#ffc4da" : "#ff9cc4", "#fff0a0", 4.8)) + deco(p, 9, () => shape("M0-2C-3-5-2-8 0-9C2-8 3-5 0-2Z", "#ffd6e6"), .5),
    stars: (d, p) => band(d, ["#2a1a6b", "#4b2fb0", "#2a1a6b"], 6) + deco(p, 12, (i) => shape(STAR, i % 2 ? "#ffd45f" : "#fff6c0", `stroke="#9a6f00" stroke-width=".7" transform="scale(${i % 2 ? 1.1 : .75})"`)),
    thorns: (d, p) => line(d, "#2b1a22", 6) + deco(p, 22, (i) => `<g transform="rotate(${i % 2 ? 35 : -35})">${shape("M-3 0 0-11 3 0Z", "#4a2a36", 'stroke="#b0566a" stroke-width=".7"')}</g>`) + deco(p, 4, () => blossom("#c2182f", "#5a0a14", 3.6), .25),
    toxic: (d, p) => deco(p, 18, (i) => dot(0, -2, 3 + (i % 3), "#8cf03c") + (i % 3 ? "" : dot(0, -10, 2, "#c8ff7a"))) + band(d, ["#c8ff7a", "#4bbf1d", "#c8ff7a"], 8),
    gears: (d, p) => band(d, ["#8a7a5a", "#d9c28a", "#6b5a3a"], 7) + deco(p, 7, (i) => [0, 45, 90, 135].map((a) => `<rect x="-2" y="-8" width="4" height="16" fill="${i % 2 ? "#c9a64a" : "#a9b2c2"}" transform="rotate(${a})"/>`).join("") + dot(0, 0, 5.5, i % 2 ? "#c9a64a" : "#a9b2c2") + dot(0, 0, 2, "#3b3220")),
    lightning: (d, p) => line(d, "#3b5bff", 11, 'opacity=".3"') + band(d, ["#5f7bff", "#1b1f6b", "#5f7bff"], 6) + deco(p, 12, (i) => line("M-5 0-1-7-4-8 3-" + (15 + (i % 3) * 3), "#fff36b", 2.4) + dot(0, 0, 1.6, "#fff")),
    laurel: (d, p) => band(d, ["#c9961f", "#fff0a0", "#9b6f12"], 4) + deco(p, 24, (i) => `<g transform="rotate(${p.length && i % 2 ? 60 : 25}) scale(.95)">${leaf(i % 2 ? "#f6d866" : "#d4a92c")}</g>`) + deco(p, 2, () => dot(0, 0, 4, "#e0393e", 'stroke="#fff0a0" stroke-width="1.5"'), .5),
    wings: (d) => band(d, ["#fff", "#c9d4ff", "#fff"], 6) + [1, -1].map((s) => `<g transform="translate(50 50) scale(${s} 1)">` + [0, 1, 2, 3].map((i) => shape(`M40 ${-6 + i * 8}C52 ${-20 + i * 7} 62 ${-30 + i * 9} ${66 - i * 4} ${-34 + i * 11}C64 ${-14 + i * 10} 56 ${-2 + i * 9} 40 ${4 + i * 8}Z`, i % 2 ? "#dfe6ff" : "#fff", 'stroke="#8a9ad6" stroke-width="1"')).join("") + "</g>").join(""),
    dragon: (d, p) => deco(p, 26, (i) => shape("M-6 1C-6-6-2-9 0-" + (11 + (i % 2) * 3) + "C2-9 6-6 6 1Z", i % 2 ? "#b3261e" : "#7a1410", 'stroke="#f6b545" stroke-width="1"')) + band(d, ["#f6b545", "#8a2a10", "#f6b545"], 7) + '<g transform="translate(50 3) scale(.86)"><path d="M-15 7C-19-5-10-13 0-13S19-5 15 7C10 13-10 13-15 7Z" fill="#93291f" stroke="#f6b545" stroke-width="1.500"/><path d="M-11-9C-19-13-21-19-19-25C-14-18-8-17-3-13ZM11-9C19-13 21-19 19-25C14-18 8-17 3-13Z" fill="#ffe08a" stroke="#8a5a0a"/><path d="M-11-2-3 1-10 4ZM11-2 3 1 10 4Z" fill="#ffe45a"/><path d="M-6 9l2 4 2-3M6 9l-2 4-2-3" fill="#fff6dc"/></g>' + deco(p, 4, () => dot(0, 0, 3.4, "#ffe36a", 'stroke="#5a1a05" stroke-width="1.2"'), .5)
  };
  const frameCache = {};
  // the ring around an avatar: a frame, or without one a plain line in the player's colour
  function ring(shapeId, frame, col) {
    const sh = SHAPES[shapeOf(shapeId)], d = pathOf(sh.p), key = shapeOf(shapeId) + "|" + (has(FRAMES, frame) ? frame : /^#[0-9a-f]{6}$/i.test(col || "") ? col : "");
    if (key.endsWith("|")) return "";
    if (!frameCache[key]) frameCache[key] = uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 140 140">${has(FRAMES, frame) ? FRAMES[frame](d, sh.p) : line(d, col, 6)}</svg>`);
    return frameCache[key];
  }
  // the custom properties that make the picture inside follow the outline
  function shapeVars(shapeId) {
    const sh = SHAPES[shapeOf(shapeId)];
    return { "--sk-mask": uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${pathOf(sh.p)}"/></svg>`), "--fg-s": sh.fg + "%", "--fg-y": (sh.y || 100) + "%", "--hat-dy": String(sh.hat), "--hat-w": String(Math.max(.8, sh.fg / 100)) };
  }
  const ringHTML = (shapeId, frame, col) => { const r = ring(shapeId, frame, col); return r ? `<i class="sk-fr" style="background-image:${r}" aria-hidden="true"></i>` : ""; };
  const hatSVG = (id) => (has(HATS, id) ? `<svg class="sk-hat${id === "halo" ? " sk-halo" : id === "headset" ? " sk-phones" : id === "antlers" ? " sk-glow" : ""}" viewBox="0 0 48 30" aria-hidden="true">${HATS[id]}</svg>` : "");
  const colorHex = (i) => (Number.isInteger(i) && i >= 0 && i < PR.COLORS.length ? PR.COLORS[i].h : "");
  const hasItem = (list, id) => !!id && list.some((x) => x.id === id);

  // the avatar: picture in its shape, the frame (or the player's colour) along the outline, hat, and the crown of a host
  // o: { av, col, size (px), shape, hat, frame, crown }
  const tintCSS = (c) => { const A = typeof window !== "undefined" ? window.SAAvatars : null; return A && A.tintCSS ? A.tintCSS(c) : ""; };
  function avatar(o) {
    o = o || {};
    const fr = hasItem(PR.SHOP.frame, o.frame) ? o.frame : "", col = /^#[0-9a-f]{6}$/i.test(o.col || "") ? o.col : "";
    const cls = ["sk-av", fr ? "fr-" + fr : ""].filter(Boolean).join(" ");
    const sv = shapeVars(o.shape), style = `--sz:${Math.max(16, Math.min(160, +o.size || 40))}px;${tintCSS(col)}` + Object.keys(sv).map((k) => `${k}:${sv[k]};`).join("");
    return `<span class="${cls}" style="${style}"><span class="sk-face">${esc(o.av || "")}</span>${ringHTML(o.shape, fr, col)}${hasItem(PR.SHOP.hat, o.hat) ? hatSVG(o.hat) : o.crown ? '<i class="sk-crown">👑</i>' : ""}</span>`;
  }
  const sample = (id) => (PR.find(PR.TEXTURES, id) ? `<span class="tx-sample tx-${id}"></span>` : "");

  // the name with its font, colour and effect (a span)
  // o: { name, font, color (index into COLORS), fx }
  function name(o) {
    const f = hasItem(PR.FONTS, o.font) ? o.font : "bowlby", hex = colorHex(o.color);
    const fx = PR.NAME_EFFECTS.includes(o.fx) && o.fx ? " nfx-" + o.fx : "";
    const h = hex ? halo(hex) : "";
    return `<span class="sk-pname fn-${f}${fx}${h ? " nh" : ""}"${hex ? ` style="color:${hex};--nc:${hex}${h ? ";--nh:" + h : ""}"` : ""}>${esc(o.name || "")}</span>`;
  }
  // the classes of a plate (also for a banner): "pl-ice tx-ice shine"
  function plateClass(id) {
    const pl = hasItem(PR.PLATES, id) ? id : "plain", txId = pl === "prism" ? "rainbow" : pl;
    return "pl-" + pl + (PR.find(PR.TEXTURES, txId) ? " tx-" + txId : "") + (["lava", "galaxy", "neon", "gold", "prism"].includes(pl) ? " shine" : "");
  }
  // the whole plate: avatar, name, level. o: avatar fields + { name, plate, font, color, fx, level, small }
  function plate(o) {
    const sz = o.small ? 26 : 40;
    return `<div class="sk-plate ${plateClass(o.plate)}${o.small ? " sm" : ""}">${avatar({ av: o.av, col: o.col, size: sz, shape: o.shape, hat: o.hat, frame: o.frame })}${name(o)}${(+o.level | 0) > 0 ? `<span class="sk-lv">Lv ${+o.level | 0}</span>` : ""}</div>`;
  }
  // dice and cards. o: { body (hex), pip / mark (hex), tex (texture id) }. Without values the standard look.
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  // A chosen colour lies over a texture like stained glass, where that makes sense (PR.TINTS: materials and patterns, not scenes). TINT = how strong.
  const TINT = 0.6, tintOf = (t, hex) => (t && /^#[0-9a-f]{6}$/i.test(hex || "") && PR.TINTS.includes(t.id) ? hex + Math.round(TINT * 255).toString(16) : "");
  const mixed = (a, b) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - TINT) + parseInt(b.slice(i, i + 2), 16) * TINT).toString(16).padStart(2, "0")).join("");
  const under = (t, hex) => (tintOf(t, hex) ? mixed(t.b, hex) : t.b); // about the colour the pips and marks stand on
  const vars = (o, extra) => { const tx = o.tex && PR.find(PR.TEXTURES, o.tex), t = tx ? o.tex : "", ti = tintOf(tx, o.body); return { cls: t ? " tx tx-" + t : "", style: (o.body ? `--body:${esc(o.body)};` : "") + (ti ? `--sk-tint:${ti};` : "") + (o.pip ? `--pip:${esc(o.pip)};` : "") + (o.mark ? `--mark:${esc(o.mark)};` : "") + (extra || "") }; };
  // a texture or body colour without a pip / mark colour gets black or white, whichever reads better (the same rule as dieAttrs)
  const baseOf = (o) => { const t = o.tex && PR.find(PR.TEXTURES, o.tex); return t ? under(t, o.body) : /^#[0-9a-f]{6}$/i.test(o.body || "") ? o.body : ""; };
  function die(n, o) {
    o = Object.assign({}, o); if (!o.pip && baseOf(o)) o.pip = readable(baseOf(o));
    const v = vars(o, o.size ? `--s:${+o.size | 0}px;` : ""), k = has(PIPS, n) ? n : 1;
    return `<span class="sk-die${v.cls}" style="${v.style}" role="img" aria-label="Würfel ${k}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[k].includes(i) ? "" : "off"}"></i>`).join("")}</span>`;
  }
  function cardBack(o) { o = Object.assign({}, o); if (!o.mark && baseOf(o)) o.mark = readable(baseOf(o)); const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card back${v.cls}" style="${v.style}" role="img" aria-label="Kartenrücken"></span>`; }
  function cardFace(rank, suit, o) { o = o || {}; const v = vars(o, o.size ? `--cw:${+o.size | 0}px;` : ""); return `<span class="sk-card face${suit === "♥" || suit === "♦" ? " red" : ""}${v.cls}" style="${v.style}" role="img" aria-label="Karte ${esc(rank)}"><span class="in"><span class="rk">${esc(rank)}</span><span class="st">${esc(suit)}</span></span></span>`; }

  // ---- what the games use: custom properties on a container (a player's dice tray, the body for "mine") ----
  // The contract (also in skins.css): --die-bg, --die-pip, --die-one, --die-ring for dice; --back-bg, --back-mark, --face-frame for cards.
  // A game's own CSS reads them with its old look as the fallback: background: var(--die-bg, var(--ivory)). Nothing set = the game as it was.
  const lum = (h) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const readable = (bg) => (ratio(bg, "#14141a") >= ratio(bg, "#fafafa") ? "#14141a" : "#fafafa"); // black or white, whichever contrasts more
  // a name colour can sit on any table: very light ones get a dark edge, very dark ones a light edge
  const halo = (hex) => (ratio(hex, "#fafafa") < 3 ? "rgba(0,0,0,.75)" : ratio(hex, "#14141a") < 3 ? "rgba(255,255,255,.75)" : "");
  const GAME_DIE = "#f3ecd9"; // about the body of the games' own dice: a pip colour is checked against it when only the pip was chosen
  // eq: the equipped part of a player's look (progress.js eq); o.flat = no textures (colour-blind mode, high contrast)
  // the design won with a feat goes first: it was switched on for exactly this game
  let game = "";
  const setGame = (id) => { game = String(id || ""); };
  function wonCSS(eq, o, part) {
    if (!game || o.flat || !Array.isArray(eq.won)) return "";
    const x = PR.cleanWon(eq.won).find((w) => w.startsWith(game + ":")), css = x ? PR.WON[x.split(":")[1]].css : "";
    return css.includes("--" + part + "-bg") ? css : "";
  }
  const glass = (t, hex) => { const c = tintOf(t, hex); return c ? `linear-gradient(${c},${c}),` : ""; };
  function dieAttrs(eq, o) {
    eq = eq || {}; o = o || {};
    const won = wonCSS(eq, o, "die"); if (won) return { cls: "", style: won };
    const body = colorHex(eq.dieBody), pip0 = colorHex(eq.diePip), t = !o.flat && eq.dieTex && PR.find(PR.TEXTURES, eq.dieTex);
    if (!body && !pip0 && !t) return { cls: "", style: "" };
    const base = t ? under(t, body) : body || GAME_DIE;
    const pip = pip0 && ratio(base, pip0) >= 2.2 ? pip0 : pip0 || t || body ? readable(base) : "";
    const st = [];
    if (t) st.push("--die-bg:" + glass(t, body) + "var(--tx-" + t.id + ")"); else if (body) st.push("--die-bg:" + body);
    if (pip) st.push("--die-pip:" + pip, "--die-one:" + pip);
    if (t) st.push("--die-ring:rgba(0,0,0,.4)");
    if (t && t.g) st.push("--die-glow:" + t.g);
    return { cls: "", style: st.join(";") + ";" };
  }
  // a moving texture stays still on card backs (a whole hand of them would be restless and costly)
  const cardTexVar = (t) => "var(--tx-" + t.id + (t.m ? "-s" : "") + ")";
  function cardAttrs(eq, o) {
    eq = eq || {}; o = o || {};
    const won = wonCSS(eq, o, "back"); if (won) return { cls: "", style: won };
    const back = colorHex(eq.cardBack), mark = colorHex(eq.cardMark), t = !o.flat && eq.cardTex && PR.find(PR.TEXTURES, eq.cardTex);
    if (!back && !mark && !t) return { cls: "", style: "" };
    const base = t ? under(t, back) : back || "#2d6fd6", st = [];
    if (t && t.g) st.push("--back-glow:" + t.g);
    if (t) st.push("--back-bg:" + glass(t, back) + cardTexVar(t), "--face-frame:" + glass(t, back) + cardTexVar(t)); else if (back) st.push("--back-bg:" + back, "--face-frame:" + back);
    const m = mark || (t || back ? readable(base) : "");
    if (m) st.push("--back-mark:" + m);
    return { cls: "", style: st.join(";") + ";" };
  }
  // put attributes on an element and take the old ones away (so a change of skin leaves nothing behind)
  const KEYS = ["--die-bg", "--die-pip", "--die-one", "--die-ring", "--die-glow", "--back-bg", "--back-mark", "--back-glow", "--face-frame"];
  function apply(el, a) {
    if (!el) return;
    for (const k of KEYS) el.style.removeProperty(k);
    if (!a) return;
    if (a.cls) el.classList.add(a.cls);
    for (const part of String(a.style || "").split(";")) { const i = part.indexOf(":"); if (i > 0) el.style.setProperty(part.slice(0, i).trim(), part.slice(i + 1).trim()); }
  }
  // the defaults of the game on an element, whatever its parents carry (another player without a skin of their own)
  // the same as a style string: every property back to "nothing set"
  const resetStyle = () => KEYS.map((k) => k + ":initial").join(";") + ";";
  function reset(el) { if (!el) return; apply(el, null); for (const k of KEYS) el.style.setProperty(k, "initial"); }
  // somebody's skin on their own area: whatever they did not choose is the game's own look, never the skin of the person at the screen
  const applyOwn = (el, a) => { if (!el) return; const st = resetStyle() + ((a && a.style) || ""); apply(el, { cls: a && a.cls, style: st }); };
  // ---- a player as others see them (m = { name, avatar, color, look }; look = the visiting card, see progress.js cleanCard) ----
  // Without a card everything is as it was: the plain round avatar, the plain name. Only catalogue ids and a level number are ever used.
  const eqOf = (m) => (m && m.look && typeof m.look === "object" && m.look.eq && typeof m.look.eq === "object" ? m.look.eq : null);
  const member = {
    avatar(m, o) {
      o = o || {}; const e = eqOf(m);
      if (!m) return "";
      if (!e || (!hasItem(PR.SHOP.hat, e.hat) && !hasItem(PR.SHOP.frame, e.frame) && !has(SHAPES, e.shape))) return `<span class="av avc${o.crown ? " crown" : ""}" style="--avc:${esc(/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "transparent")};${tintCSS(m.color)}" aria-hidden="true">${esc(m.avatar || "")}</span>`;
      return avatar({ av: m.avatar, col: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "", size: o.size || 34, shape: e.shape, hat: e.hat, frame: e.frame, crown: o.crown });
    },
    name(m) { const e = eqOf(m); return e && (e.font || e.nameColor != null || e.nameFx) ? name({ name: m.name, font: e.font, color: e.nameColor, fx: e.nameFx }) : esc((m && m.name) || ""); },
    plate(m) { const e = eqOf(m); return e && hasItem(PR.PLATES, e.plate) && e.plate !== "plain" ? "sk-plate " + plateClass(e.plate) : ""; },
    level(m) { const n = m && m.look ? +m.look.lv | 0 : 0; return n > 0 ? `<span class="sk-lv">Lv ${Math.min(n, 999)}</span>` : ""; }
  };

  // ===================================================================================================================
  // The universal layer. A game does not build skins into its markup: it (or the shared room UI) says once where its player
  // bars, names, avatars and dice/card areas are, and this layer paints whatever is there for the seat's owner and keeps doing
  // so when the game redraws. Rules: { root, seat?, name?, avatar?, plate?, skin? } (selectors; root = one element per
  // player, e.g. ".plate[data-seat]"). The seat comes from data-seat (or data-i) or rule.seat(el). A seat's card is looked up
  // through bind({ look(seat), me(), mine(), flat() }); the own seat shows the own look, a computer player the game as it is.
  //   name:   font, colour and effect on the name element          avatar: frame ring and hat on the avatar element
  //   plate:  the plate as background of the root                  skin:   the owner's dice and card properties on the root
  // Nothing is replaced: the game's markup stays, classes and one child (the hat) are added and taken off again.
  // ===================================================================================================================
  const layer = (() => {
    const RULES = []; let S = { look: () => null, me: () => null, mine: () => null, flat: () => false, member: () => null, color: () => "" }, queued = 0, obs = null, done = new WeakMap(), mineCard, mineOk = false;
    const DEFAULT = [
      { root: ".plate[data-seat], .plate[data-i]", name: ".pname", avatar: ".pav", plate: true, skin: true },
      { root: ".pcard[data-seat]", name: ".nm", avatar: ".av", plate: true, skin: true },
      { root: "th[data-seat]", name: ".nm", avatar: ".av", skin: true },
      { root: ".opp[data-seat]", name: ".oname > span", avatar: ".av-i", skin: true },
      { root: ".obox[data-seat]", name: ".pname", avatar: ".pav", plate: true, skin: true },
      { root: ".foe[data-seat]", name: ".oname" },
      { root: "li[data-seat]", avatar: ".av-i, .av" }, // the result lists at the end of a round: the avatars wear their hat and frame
      { root: "[data-seat]", name: ".sname", skin: true } // every seat element carries its owner's dice and card properties for whatever sits inside
    ];
    const cardOf = (seat) => {
      const me = S.me();
      if (seat === "me" || (me != null && seat === me)) { if (!mineOk) { mineCard = S.mine(); mineOk = true; } return mineCard; }
      return S.look(seat) || null;
    };
    const seatOf = (el, r) => { const v = r.seat ? r.seat(el) : el.dataset.seat != null ? el.dataset.seat : el.dataset.i; if (v == null || v === "") return null; if (v === "me") return "me"; return Number.isInteger(+v) ? +v : null; };
    const dropClasses = (el, test) => { for (const c of Array.from(el.classList)) if (test(c)) el.classList.remove(c); };
    const px = (el) => { const w = Math.max(el.offsetWidth, el.offsetHeight); return w > 0 ? w : Math.round((parseFloat(getComputedStyle(el).fontSize) || 16) * 1.7); };

    function paintName(n, eq) {
      dropClasses(n, (c) => c === "sk-nm" || c === "nh" || c.startsWith("fn-") || c.startsWith("nfx-")); n.style.removeProperty("color"); n.style.removeProperty("--nc"); n.style.removeProperty("--nh");
      if (!eq) return;
      const hex = colorHex(eq.nameColor), f = hasItem(PR.FONTS, eq.font) ? eq.font : "", fx = eq.nameFx && PR.NAME_EFFECTS.includes(eq.nameFx) ? eq.nameFx : "";
      if (!f && !hex && !fx) return;
      n.classList.add("sk-nm"); if (f) n.classList.add("fn-" + f); if (fx) n.classList.add("nfx-" + fx);
      if (hex) { n.style.color = hex; n.style.setProperty("--nc", hex); const h = halo(hex); if (h) { n.classList.add("nh"); n.style.setProperty("--nh", h); } }
    }
    function paintAvatar(a, eq) {
      dropClasses(a, (c) => c === "sk-ring" || c === "sk-sq" || c.startsWith("fr-")); Array.from(a.children).forEach((x) => { if (x.classList && (x.classList.contains("sk-hat") || x.classList.contains("sk-fr"))) x.remove(); }); a.style.removeProperty("--sz");
      for (const k of ["--sk-mask", "--fg-s", "--fg-y", "--hat-dy", "--hat-w"]) a.style.removeProperty(k);
      if (!eq) return;
      const hat = hasItem(PR.SHOP.hat, eq.hat) ? eq.hat : "", fr = hasItem(PR.SHOP.frame, eq.frame) ? eq.frame : "", sh = has(SHAPES, eq.shape) ? eq.shape : "";
      if (!hat && !fr && !sh) return;
      // an avatar written as a block over the whole column would take the column's width as its size: make it a square first
      const stretched = a.offsetWidth > a.offsetHeight * 1.6 && a.offsetHeight > 0;
      if (stretched) a.classList.add("sk-sq");
      a.classList.add("sk-ring"); a.style.setProperty("--sz", (stretched ? Math.round((parseFloat(getComputedStyle(a).fontSize) || 16) * 1.5) : px(a)) + "px");
      const sv = shapeVars(sh); for (const k of Object.keys(sv)) a.style.setProperty(k, sv[k]);
      if (fr) a.classList.add("fr-" + fr);
      const r = ringHTML(sh, fr, ""); if (r) a.insertAdjacentHTML("beforeend", r);
      if (hat) a.insertAdjacentHTML("beforeend", hatSVG(hat));
    }
    function paintPlate(r, eq) {
      dropClasses(r, (c) => c === "sk-pbg" || c === "shine" || c.startsWith("pl-") || c.startsWith("tx-"));
      if (!eq || !hasItem(PR.PLATES, eq.plate) || eq.plate === "plain") return;
      r.classList.add("sk-pbg"); for (const c of plateClass(eq.plate).split(" ")) r.classList.add(c);
    }
    function paintOne(el, rule) {
      const seat = seatOf(el, rule); if (seat == null) return;
      const card = cardOf(seat), flat = !!S.flat(), col = S.color(seat === "me" ? S.me() : seat) || "", sig = JSON.stringify([seat, card, flat, col, el.isConnected]);
      let m = done.get(el); if (!m) done.set(el, (m = new Map()));
      if (m.get(rule) === sig) return;
      m.set(rule, sig);
      const eq = card && card.eq && typeof card.eq === "object" ? card.eq : null;
      for (const d of ["--av-bg", "--av-bgd"]) el.style.removeProperty(d);
      for (const d of tintCSS(col).split(/;(?=--|$)/)) { const k = d.indexOf(":"); if (k > 0) el.style.setProperty(d.slice(0, k), d.slice(k + 1)); } // the avatars of this seat stand on its owner's colour
      if (rule.plate) paintPlate(el, eq);
      if (rule.skin) { if (eq) applyOwn(el, { cls: "", style: dieAttrs(eq, { flat }).style + cardAttrs(eq, { flat }).style }); else reset(el); }
      if (rule.name) el.querySelectorAll(rule.name).forEach((n) => paintName(n, eq));
      if (rule.avatar) el.querySelectorAll(rule.avatar).forEach((a) => paintAvatar(a, eq));
    }
    // a long press (or a right click) on a player's bar opens their profile card; a plain tap stays the game's own
    let press = null, suppress = 0, wired = false;
    function rootAt(t) { for (const r of RULES) { const el = t.closest && t.closest(r.root); if (el) return { el, r }; } return null; }
    function wire() {
      if (wired || typeof document === "undefined") return; wired = true;
      const cancel = () => { if (press) { clearTimeout(press.t); press = null; } };
      document.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || profileCard.isOpen()) return;
        const hit = rootAt(e.target); if (!hit) return;
        const seat = seatOf(hit.el, hit.r); if (seat == null) return;
        const x = e.clientX, y = e.clientY;
        cancel();
        press = { x, y, t: setTimeout(() => { press = null; const m = S.member(seat); if (m) { suppress = Date.now() + 700; profileCard.open(m); } }, 520) };
      }, true);
      document.addEventListener("pointermove", (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel(); }, true);
      for (const t of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(t, cancel, true);
      document.addEventListener("click", (e) => { if (Date.now() < suppress) { e.preventDefault(); e.stopPropagation(); suppress = 0; } }, true); // the press that opened a card is not a tap
      document.addEventListener("contextmenu", (e) => { const hit = rootAt(e.target); if (!hit) return; const seat = seatOf(hit.el, hit.r), m = seat == null ? null : S.member(seat); if (m) { e.preventDefault(); profileCard.open(m); } });
    }
    function run() { mineOk = false; for (const r of RULES) document.querySelectorAll(r.root).forEach((el) => { try { paintOne(el, r); } catch (e) { /* a broken row never stops the others */ } }); }
    function schedule() { if (queued || typeof requestAnimationFrame !== "function") return; queued = requestAnimationFrame(() => { queued = 0; run(); }); }
    return {
      // where the data comes from (the shared room UI and kit.js set this up)
      bind(o) { S = Object.assign(S, o); },
      // add rules; the first call also starts watching the page. Without arguments the defaults that fit most games are used.
      map(rules) {
        if (typeof document === "undefined") return;
        for (const r of Array.isArray(rules) ? rules : DEFAULT) {
          if (!r || !r.root) continue;
          const i = RULES.findIndex((x) => x.root === r.root); // a game's own rule for the same root replaces the default one
          if (i >= 0) { if (rules) RULES[i] = r; } else RULES.push(r);
        }
        wire();
        if (!obs && document.body && typeof MutationObserver === "function") { obs = new MutationObserver(schedule); obs.observe(document.body, { childList: true, subtree: true }); }
        schedule();
      },
      // something changed that the markup does not show (a new card arrived, the profile changed): paint everything again
      refresh() { done = new WeakMap(); schedule(); }
    };
  })();


  // ===================================================================================================================
  // The profile card of another player: open(member) with member = { name, avatar, color, look } (look = the visiting card).
  // Shows plate, avatar with hat and frame, name in their font, level, title, medals, their dice and cards, and the numbers they chose to share.
  // ===================================================================================================================
  const GAME_NAMES = { roulette: "Roulette", uno: "Uno", schiffe: "Schiffe versenken", viergewinnt: "Vier gewinnt", wuerfelpoker: "Würfelpoker", kniffel: "Kniffel", poker: "Poker", maedn: "Mensch ärgere dich nicht", hangman: "Galgenmännchen", phase10: "Phase 10", sudoku: "Sudoku", machikoro: "Machi Koro", carcassonne: "Carcassonne", dame: "Dame", schach: "Schach", monopoly: "Monopoly", skipbo: "Skip-Bo", rummikub: "Rummikub", explodingkittens: "Exploding Kittens", activity: "Activity", catan: "Catan", scrabble: "Scrabble", skyjo: "Skyjo", scribble: "Scribble", codenames: "Codenames", werwolf: "Werwolf", billard: "Billard", blackjack: "Blackjack", wizard: "Wizard", imposter: "Imposter", minigolf: "Minigolf", kart: "Kart", wuermer: "Würmer" };
  const profileCard = (() => {
    let box = null, prevFocus = null, onKey = null;
    function close() {
      if (!box) return;
      box.remove(); box = null;
      if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; }
      try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
    }
    function html(m) {
      const L = m.look && typeof m.look === "object" ? m.look : null, eq = L && L.eq && typeof L.eq === "object" ? L.eq : {};
      const col = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "";
      const dv = { body: colorHex(eq.dieBody), pip: colorHex(eq.diePip), tex: eq.dieTex }, cv = { body: colorHex(eq.cardBack), mark: colorHex(eq.cardMark), tex: eq.cardTex };
      const hasGear = L && (eq.dieBody != null || eq.diePip != null || eq.dieTex || eq.cardBack != null || eq.cardMark != null || eq.cardTex);
      let h = `<div class="sk-plate pcban ${plateClass(eq.plate)}" aria-hidden="true"></div><button type="button" class="pcx" aria-label="Schließen">✕</button><div class="pcbody">`;
      h += `<div class="pcav">${avatar({ av: m.avatar, col, size: 84, shape: eq.shape, hat: eq.hat, frame: eq.frame })}${L ? `<span class="pclv">Lv ${Math.min(+L.lv | 0, 999)}</span>` : ""}</div>`;
      h += `<div class="pcname" id="pcTitle">${name({ name: m.name, font: eq.font, color: eq.nameColor, fx: eq.nameFx })}</div>`;
      if (L && L.ti) h += `<span class="pcti">${esc(L.ti)}</span>`;
      if (L && Array.isArray(L.md) && L.md.length) h += `<div class="pcmed">${L.md.map((x) => `<div class="pcm t-${"bsgp".includes(x.t) ? x.t : "b"}" title="${esc(x.n)}"><i>${esc(x.i)}</i><span>${esc(x.n)}</span></div>`).join("")}</div>`;
      if (hasGear) h += `<div class="pclbl">Ausrüstung</div><div class="pcgear">${[2, 5, 6].map((n) => die(n, Object.assign({ size: 40 }, dv))).join("")}${cardBack(Object.assign({ size: 48 }, cv))}${cardFace("K", "♥", Object.assign({ size: 48 }, cv))}</div>`;
      if (L && L.s && L.s.g > 0) {
        const pct = (w, g) => (g ? Math.round((w / g) * 100) : 0);
        h += `<div class="pclbl">Statistik</div><div class="pcstats"><div><b>${L.s.g}</b><span>Partien</span></div><div><b>${L.s.w}</b><span>Siege</span></div><div><b>${pct(L.s.w, L.s.g)} %</b><span>Siegquote</span></div></div>`;
        if (Array.isArray(L.s.t) && L.s.t.length) h += `<div class="pctop">${L.s.t.map(([id, g, w]) => `<div><span>${esc(has(GAME_NAMES, id) ? GAME_NAMES[id] : id)}</span><i><u style="width:${pct(w, g)}%"></u></i><em>${pct(w, g)} %</em></div>`).join("")}</div>`;
      }
      if (!L) h += `<p class="pchint">${esc(m.name)} teilt kein Profil. Das kann ein Computer-Spieler sein oder jemand, der es versteckt hat.</p>`;
      else if (!L.s && !L.ti && !(L.md && L.md.length)) h += `<p class="pchint">Mehr zeigt ${esc(m.name)} nicht.</p>`;
      return h + `</div>`;
    }
    function open(m) {
      if (!m || typeof m.name !== "string" || typeof document === "undefined") return;
      close();
      prevFocus = document.activeElement;
      box = document.createElement("div"); box.className = "pcw"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "pcTitle");
      box.innerHTML = `<div class="pcbox">${html(m)}</div>`;
      box.addEventListener("click", (e) => { if (e.target === box || (e.target.closest && e.target.closest(".pcx"))) close(); });
      onKey = (e) => { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", onKey);
      document.body.appendChild(box);
      const x = box.querySelector(".pcx"); if (x && x.focus) x.focus();
    }
    return { open, close, html, isOpen: () => !!box };
  })();


  // ===================================================================================================================
  // What a finished game earns: a small "+55 XP" note after the game and, on a level-up, the level-up window with everything that is new.
  // ===================================================================================================================
  const RAR_COLOR = { c: "#9aa4b8", r: "#4aa3ff", e: "#b36bff", l: "#ffae42", m: "#ff5470" };
  const levelWindow = (() => {
    let el = null, onKey = null;
    function lines(pend) {
      const it = [`<li>🪙 <span><b>+${pend.coins | 0}</b> CoolCoinz</span></li>`];
      for (const d of pend.drops) { const t = PR.find(PR.TEXTURES, d.id); if (t) it.push(`<li>🎲 <span>Neue Textur: <b style="color:${RAR_COLOR[t.r]}">${esc(t.n)}</b> <small>(${PR.RARITY[t.r]})</small></span></li>`); }
      if (pend.picks) it.push(`<li>⭐ <span>${pend.picks === 1 ? "Eine Textur zum Aussuchen" : pend.picks + " Texturen zum Aussuchen"}</span></li>`);
      if (pend.plates.length) it.push(`<li>🏷️ <span>Schild: ${pend.plates.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if (pend.fonts.length) it.push(`<li>🔤 <span>Schrift: ${pend.fonts.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if ((pend.avatars || []).length) it.push(`<li>${pend.avatars.map((x) => x.c).join(" ")} <span>Neuer Avatar: ${pend.avatars.map((x) => esc(x.n)).join(", ")}</span></li>`);
      if (pend.tables.length) it.push(`<li>🎨 <span>Tisch-Design: ${pend.tables.map((x) => esc(x.n)).join(", ")}</span></li>`);
      return it.join("");
    }
    function confetti(box) {
      if (document.documentElement.dataset.motion === "off" || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      const cols = ["#f2c230", "#e0393e", "#2d9fd6", "#2fa35b", "#b04fd0", "#f28a30"];
      for (let i = 0; i < 28; i++) { const s = document.createElement("i"); s.className = "lvconf"; s.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * 0.7).toFixed(2)}s`; box.appendChild(s); }
    }
    function close(o) {
      if (!el) return;
      el.remove(); el = null;
      if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; }
      if (typeof window !== "undefined" && window.SAProfile && window.SAProfile.ackLevel) window.SAProfile.ackLevel();
      if (o && o.onClose) o.onClose();
    }
    const CHEST = `<svg viewBox="0 0 120 104" aria-hidden="true"><g class="cbody"><path d="M12 46h96v44a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9z" fill="#8a4b22"/><path d="M12 46h96v10H12z" fill="#5f3115"/><path d="M12 72h96" stroke="#6f3a18" stroke-width="3"/><path d="M24 46h11v53H24zM85 46h11v53H85z" fill="#f2c230"/><path d="M24 46h4v53h-4zM85 46h4v53h-4z" fill="#ffe28a"/></g>` +
      `<path class="cglow" d="M16 47h88l-8-11H24z" fill="var(--rc,#ffe9a0)"/><g class="clid"><path d="M12 46V36C12 19 25 8 42 8h36c17 0 30 11 30 28v10z" fill="#a65c2c"/><path d="M12 46V39h96v7z" fill="#6f3a18"/><path d="M24 46V17c3-4 7-6 11-8v37zM85 46V9c4 2 8 4 11 8v29z" fill="#f2c230"/><path d="M24 46V17l4-4v33zM85 46V9l4 2v35z" fill="#ffe28a"/><path d="M50 38h20v14a10 10 0 0 1-20 0z" fill="#f2c230"/><circle cx="60" cy="47" r="3.4" fill="#5f3115"/><path d="M60 48v7" stroke="#5f3115" stroke-width="3" stroke-linecap="round"/></g></svg>`;
    // the waiting chest as a button for a page (start page, profile): n = how many
    const waiting = (n) => `<span class="lvwait">${CHEST}${n > 1 ? `<b>${n | 0}</b>` : ""}</span>`;
    const PF = () => (typeof window !== "undefined" && window.SAProfile) || null;
    const calm = () => document.documentElement.dataset.motion === "off" || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const sfx = (n) => { const K = window.Spieleabend; if (K && K.sounds) try { K.sounds.sfx(n); } catch (e) { /* no sound */ } };
    // a prize as a picture: things for the avatar on the own avatar, a design as its swatch
    function prizeHTML(z) {
      const me = PF() ? PF().get() : {}, eq = (PF() && PF().look() || {}).eq || {}, av = { av: me.av, col: me.col, size: 104 };
      if (z.slot === "coins") return `<span class="lvcoin">🪙<b>+${z.n | 0}</b></span>`;
      if (z.slot === "tex") return `<span class="lvtex">${die(5, { size: 78, tex: z.id })}${cardBack({ size: 66, tex: z.id })}</span>`;
      if (z.slot === "table") return `<span class="lvtable tb-${esc(z.id)}"><b>Aa</b><i></i></span>`;
      if (z.slot === "avatar") return avatar(Object.assign(av, { av: z.c }));
      if (z.slot === "plate") return `<span class="lvplate">${plate({ name: me.name || "Dein Name", av: me.av, col: me.col, plate: z.id, font: eq.font, color: eq.nameColor, fx: eq.nameFx, shape: eq.shape, hat: eq.hat, frame: eq.frame })}</span>`;
      return avatar(Object.assign(av, { shape: eq.shape, [z.slot]: z.id }));
    }
    const KIND = { hat: "Hut", frame: "Rahmen", shape: "Form", table: "Design", avatar: "Avatar", tex: "Textur", plate: "Namensschild" };
    function wear(z) {
      const P = PF();
      if (z.slot === "table") { if (P.setPrefs) P.setPrefs({ table: z.id }); document.documentElement.dataset.table = z.id; try { localStorage.setItem("spieleabend.table", JSON.stringify(z.id)); } catch (e) { /* storage may be blocked */ } }
      else if (z.slot === "avatar") P.set({ av: z.c });
      else P.equip(z.slot === "tex" ? { dieTex: z.id, cardTex: z.id } : { [z.slot]: z.id });
    }
    // pend = SAProfile.pendingRewards(); o = { see: { label, href? | fn }, onClose }. First the chests (tap to open), then what the levels gave for sure.
    function show(pend, o) {
      o = o || {};
      const count = () => (PF() && PF().boxes ? PF().boxes() : 0), levels = !!(pend && pend.levels && pend.levels.length);
      if (el || (!levels && !count()) || typeof document === "undefined") return false;
      const welcome = levels && pend.from <= 1 && pend.levels.length > 3;
      el = document.createElement("div"); el.className = "lvwin"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "lvTitle");
      const win = el;
      const see = o.see ? (o.see.href ? `<a class="lvb" href="${esc(o.see.href)}" data-lvsee>${esc(o.see.label || "Ansehen")}</a>` : `<button type="button" class="lvb" data-lvsee>${esc(o.see.label || "Ansehen")}</button>`) : "";
      const head = levels ? `<div class="lvup" id="lvTitle">${welcome ? "WILLKOMMEN" : "LEVEL UP!"}</div><div class="lvbig">${pend.to | 0}</div>` : `<div class="lvup" id="lvTitle">DEINE KISTE</div>`;
      const sure = () => (levels ? `<ul>${lines(pend)}</ul>` : "");
      const focus = (q) => { const b = win.querySelector(q); if (b && b.focus) b.focus(); };
      let prize = null, busy = false;
      function chest() {
        const n = count(); prize = null;
        win.innerHTML = `<div class="lvbox">${head}<div class="lvstage"><button type="button" class="lvchest" data-lvopen aria-label="Kiste öffnen">${CHEST}</button></div>` +
          `<p class="lvhint" aria-live="polite">${n > 1 ? `${n} Kisten warten. ` : ""}Tippe auf die Kiste!</p><div class="lvbtns"><button type="button" class="lvb" data-lvok>Später</button></div></div>`;
        focus("[data-lvopen]");
      }
      // The suspense: the chest starts grey and climbs, colour by colour, to the rarity inside; each step shakes harder. A tap on the way skips to the end.
      let skip = null;
      function open() {
        const got = !busy && PF().openBox(); if (!got || !got.ok) return;
        busy = true; prize = got.prize;
        const box = win.querySelector(".lvbox"), btn = win.querySelector("[data-lvopen]"), hint = win.querySelector(".lvhint"), RAR = ["c", "r", "e", "l", "m"], top = RAR.indexOf(prize.r);
        let t = 0;
        const later = (fn, ms) => { t = setTimeout(() => { if (el === win) fn(); }, ms); };
        const step = (k) => {
          const c = RAR[k];
          box.style.setProperty("--rc", RAR_COLOR[c]); btn.style.setProperty("--k", k);
          hint.className = "lvhint lvrar"; hint.textContent = PR.RARITY[c] + (k ? "!".repeat(Math.min(3, k)) : "");
          const ring = document.createElement("span"); ring.className = "lvring"; btn.parentNode.appendChild(ring); setTimeout(() => ring.remove(), 700);
          btn.classList.remove("shake", "up"); void btn.offsetWidth; btn.classList.add(k ? "up" : "shake");
          if (k) setTimeout(() => btn.classList.add("shake"), 240);
          sfx(k ? "turn" : "rattle");
          if (k < top) later(() => step(k + 1), 800 + k * 170); else later(lift, 950 + k * 110); // the longer it holds, the more it could still climb
        };
        const lift = () => { skip = null; btn.classList.remove("shake", "up"); btn.classList.add("open"); sfx(prize.slot === "coins" ? "pop" : "win"); later(() => { busy = false; result(got); }, calm() ? 0 : 520); };
        win.querySelector(".lvbtns").style.visibility = "hidden"; box.classList.add("climb");
        if (calm()) { box.style.setProperty("--rc", RAR_COLOR[prize.r]); lift(); return; }
        skip = () => { clearTimeout(t); box.style.setProperty("--rc", RAR_COLOR[prize.r]); hint.textContent = PR.RARITY[prize.r]; lift(); };
        step(0);
      }
      function result(got) {
        const z = got.prize, left = count(), item = z.slot !== "coins", c = got.color;
        win.innerHTML = `<div class="lvbox r-${z.r}" style="--rc:${RAR_COLOR[z.r]}"><div class="lvup" id="lvTitle">LEVEL ${got.level | 0}</div><div class="lvstage"><span class="lvrays" aria-hidden="true"></span><span class="lvprize">${prizeHTML(z)}</span></div>` +
          `<div class="lvwon" aria-live="polite"><b>${item ? esc(z.n) : z.n + " CoolCoinz"}</b><span>${item ? `${KIND[z.slot]} · ${PR.RARITY[z.r]}` : "extra"}</span></div>` +
          (c ? `<div class="lvcol"><i style="background:${esc(c.h)}"></i><span>Neue Farbe: <b>${esc(c.n)}</b></span></div>` : "") + (left ? "" : sure()) +
          `<div class="lvbtns">${item ? `<button type="button" class="lvb" data-lvwear>Anlegen</button>` : left ? "" : see}` +
          (left ? `<button type="button" class="lvb lvok" data-lvnext>Nächste Kiste (${left})</button>` : `<button type="button" class="lvb lvok" data-lvok>Weiter</button>`) + `</div></div>`;
        if (z.r === "e" || z.r === "l" || z.r === "m") confetti(win.firstChild);
        focus(left ? "[data-lvnext]" : "[data-lvok]");
      }
      function plain() { // no chest: only what the levels gave
        win.innerHTML = `<div class="lvbox">${head}<p class="lvhint">${welcome ? "Das steht dir aus deinen bisherigen Partien zu:" : pend.levels.length > 1 ? "Du bist ein paar Level aufgestiegen:" : "Neues Level erreicht!"}</p>${sure()}<div class="lvbtns">${see}<button type="button" class="lvb lvok" data-lvok>Weiter</button></div></div>`;
        confetti(win.firstChild); focus("[data-lvok]");
      }
      el.addEventListener("click", (e) => {
        const t = e.target, on = (q) => t.closest && t.closest(q);
        if (busy) { if (skip) skip(); return; }
        if (on("[data-lvopen]")) { open(); return; }
        if (on("[data-lvnext]")) { chest(); return; }
        if (on("[data-lvwear]")) { const b = on("[data-lvwear]"); wear(prize); b.textContent = "Angelegt ✓"; b.disabled = true; return; }
        if (on("[data-lvsee]")) { const f = o.see && o.see.fn; if (o.see && o.see.href) { return; } close(); if (f) f(); return; }
        if (on("[data-lvok]") || t === el) close(o);
      });
      onKey = (e) => { if (e.key === "Escape" && !busy) close(o); };
      document.addEventListener("keydown", onKey);
      if (count()) chest(); else plain();
      document.body.appendChild(el);
      focus(count() ? "[data-lvopen]" : "[data-lvok]");
      return true;
    }
    return { show, close, waiting, isOpen: () => !!el };
  })();
  const rewardToast = (() => {
    let el = null, timer = 0;
    function hide() { clearTimeout(timer); if (el) { el.remove(); el = null; } }
    // info = what SAProfile.onResult hands over; o.open() shows the level-up window
    function show(info, o) {
      if (!info || !(info.xp > 0) || typeof document === "undefined") return;
      hide(); o = o || {};
      const up = info.levelUps && info.levelUps.length;
      el = document.createElement("div"); el.className = "rwt"; el.setAttribute("role", "status");
      el.innerHTML = `<b>+${info.xp | 0} XP</b><span>${info.parts.map((p) => esc(p.why) + " " + (p.xp | 0)).join(" · ")}</span>` + (up ? `<button type="button" data-rwt>🎁 Level ${info.level.level | 0}: Kiste öffnen</button>` : "");
      el.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-rwt]")) { hide(); if (o.open) o.open(); } });
      document.body.appendChild(el);
      timer = setTimeout(hide, up ? 14000 : 6000);
    }
    return { show, hide };
  })();

  return { SHAPES, ring, levelWindow, rewardToast, profileCard, GAME_NAMES, layer, resetStyle, member, dieAttrs, cardAttrs, setGame, apply, applyOwn, reset, ratio, hatSVG, die, cardBack, cardFace, plateClass, avatar, sample, name, plate, esc };
});
