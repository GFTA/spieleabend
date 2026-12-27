// Minigolf: which worlds there are and their holes. All of them are drawn (site.js, bay.js, wood.js, temple.js), free.js builds them. "@0" is the first hole of a world.
// Pars are measured, not guessed: test/par.js lets the computer play every hole.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./free.js"));
  else root.MinigolfHoles = factory(root.MinigolfFree);
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  const WORLDS = { muehltal: "Mühltal", pirat: "Piratenbucht", zauber: "Zauberwald", tempel: "Vergessener Tempel" }; // from easy to hard
  const BUILT = Object.fromEntries(Object.keys(WORLDS).map((w) => [w, F.SITES[w].holes.map((h, i) => [h.name, "@" + i, h.par])])); // [name, code, par], 18 per world
  return { WORLDS, BUILT };
});
