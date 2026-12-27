// The computer players of the single player mode think here, beside the page (see ponder() in app.js), so that no picture is dropped.
// In: { key, pi, S } with the engine's state, out: { key, pi, a } with the action.
"use strict";
importScripts("avatars.js", "course.js", "site.js", "bay.js", "trail.js", "wood.js", "temple.js", "free.js", "physics.js", "holes.js", "game.js");
self.onmessage = (e) => {
  const { key, pi, S } = e.data;
  let a = null; try { a = self.MinigolfGame.botMove(S, pi); } catch (err) {}
  self.postMessage({ key, pi, a });
};
