// Sudoku engine. Pure state + rules, shared by the browser (solo / vs computer) and the Node
// server (online race). No DOM, no I/O. Everybody gets the same puzzle; each fills their own
// grid privately; first correct finish wins the round.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SudokuGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 8;
  const N = 9, CELLS = 81;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = "\ue112"; // the robot (avatars.js BOT)
  // difficulty = puzzle hardness and how fast computer opponents fill cells
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Schwer" };
  const CLUES = { 1: 42, 2: 32, 3: 26 }; // how many given digits (more = easier)
  // a computer opponent needs about this long for the whole puzzle (a person needs minutes, not seconds)
  const BOT_TOTAL_MS = { 1: 8 * 60000, 2: 12 * 60000, 3: 18 * 60000 };

  const normGoal = (n) => ([1, 2, 3].includes(+n) ? +n : 1);
  const normLevel = (n) => (LEVELS[+n] ? +n : 2);
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const bit = (n) => 1 << (n - 1);
  const filledCount = (grid, givens) => {
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (!givens[i] && grid[i]) n++;
    return n;
  };
  const emptyCount = (grid, givens) => {
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (!givens[i] && !grid[i]) n++;
    return n;
  };
  const isFull = (grid) => grid.every((v) => v >= 1 && v <= 9);
  const matches = (a, b) => a.every((v, i) => v === b[i]);

  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }

  // ---------- generator: full valid board, then dig holes keeping a unique solution ----------
  const ROW = [], COL = [], BOX = [], POP = [0];
  for (let i = 0; i < CELLS; i++) { ROW[i] = i / N | 0; COL[i] = i % N; BOX[i] = (ROW[i] / 3 | 0) * 3 + (COL[i] / 3 | 0); }
  for (let m = 1; m < 512; m++) POP[m] = POP[m >> 1] + (m & 1);

  // Backtracking with row/column/box bitmasks, always continuing at the cell with the fewest candidates.
  // Counts solutions up to `limit` (2 proves uniqueness). With `randomize` digits are tried in random
  // order and the first solution is left on the board (used to draw a full grid). Without it the board is
  // scratch space: pass a copy.
  function solve(board, limit, randomize) {
    const row = new Array(N).fill(0), col = new Array(N).fill(0), box = new Array(N).fill(0);
    for (let i = 0; i < CELLS; i++) if (board[i]) { const b = bit(board[i]); row[ROW[i]] |= b; col[COL[i]] |= b; box[BOX[i]] |= b; }
    let found = 0;
    function dfs() {
      let best = -1, bestMask = 0, bestN = 10;
      for (let i = 0; i < CELLS; i++) {
        if (board[i]) continue;
        const m = ~(row[ROW[i]] | col[COL[i]] | box[BOX[i]]) & 511, n = POP[m];
        if (n < bestN) { best = i; bestMask = m; bestN = n; if (n <= 1) break; }
      }
      if (best < 0) { found++; return; }
      if (!bestN) return;
      const digits = [];
      for (let d = 1; d <= N; d++) if (bestMask & bit(d)) digits.push(d);
      if (randomize) shuffle(digits);
      for (const d of digits) {
        const b = bit(d);
        board[best] = d; row[ROW[best]] |= b; col[COL[best]] |= b; box[BOX[best]] |= b;
        dfs();
        if (found >= limit) return;
        board[best] = 0; row[ROW[best]] &= ~b; col[COL[best]] &= ~b; box[BOX[best]] &= ~b;
      }
    }
    dfs();
    return found;
  }
  const countSolutions = (board, limit) => solve(board.slice(), limit, false);

  function generate(level) {
    const solution = new Array(CELLS).fill(0);
    solve(solution, 1, true);
    const puzzle = solution.slice();
    const target = CLUES[level] || CLUES[2];
    let left = CELLS;
    for (const i of shuffle([...Array(CELLS).keys()])) {
      if (left <= target) break;
      const keep = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle, 2) !== 1) puzzle[i] = keep;
      else left--;
    }
    return { puzzle, solution };
  }

  function playerState(p, i, givens) {
    return {
      name: p.name, bot: !!p.bot, avatar: avatarOf(p, i),
      wins: 0, grid: givens.slice(), notes: new Array(CELLS).fill(0),
      filled: 0, mistakes: 0, done: false, out: false, timeMs: 0
    };
  }

  // players: [{ name, bot, avatar }]; goal: rounds to win; level: difficulty + bot speed
  function newGame(players, goal, level) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0 })),
      goal: normGoal(goal), level: normLevel(level),
      round: 0, log: [], last: null, puzzle: null, solution: null, startedAt: 0
    };
    startRound(S);
    return S;
  }

  function startRound(S) {
    S.round++;
    S.uid = S.uid == null ? Math.floor(Math.random() * 1e6) : S.uid + 1; // never repeats, not even after a rematch (the round counter does): key for confetti and statistics
    S.phase = "play";
    S.last = null;
    S.places = []; S.playedOn = false;
    S.log = [];
    S.cur = -1; // everybody plays at once (race)
    const gen = generate(S.level);
    S.puzzle = gen.puzzle;
    S.solution = gen.solution;
    S.startedAt = Date.now();
    S.players = S.players.map((p, i) => Object.assign(playerState(p, i, S.puzzle), { wins: p.wins || 0 }));
    log(S, `Runde ${S.round}: ${LEVELS[S.level]} · ${S.players.length === 1 ? "Löse das Rätsel." : "Gleiches Rätsel für alle — wer zuerst fertig ist, gewinnt."}`);
  }

  function elapsed(S) {
    return Math.max(0, Date.now() - (S.startedAt || Date.now()));
  }

  // Play on: after the first one is done the others keep solving (their own grids stay hidden until the places are settled),
  // so the places 2, 3, … are the order they finish in. The winner keeps the win.
  const racing = (S) => S.players.map((p, i) => i).filter((i) => !S.players[i].done && !S.players[i].out);
  const canPlayOn = (S) => S.phase === "roundEnd" && !!S.last && !!S.last.over && !S.playedOn && S.places.length === 1 && racing(S).length >= 2;
  function playOn(S) {
    if (!canPlayOn(S)) return { ok: false, error: "Weiterspielen geht gerade nicht.", events: [] };
    S.playedOn = true; S.phase = "play"; S.last = null;
    S.startedAt += Date.now() - (S.endedAt || Date.now()); // the time at the result card does not count
    log(S, "Es wird weitergespielt: Wer wird Zweiter?");
    return { ok: true, events: [{ t: "playon" }] };
  }
  // the places are settled: the ones who finished in their order, then those who gave up, the most filled in first
  function endPlaces(S, events) {
    const rest = S.players.map((p, i) => i).filter((i) => !S.places.includes(i)).sort((a, b) => S.players[b].filled - S.players[a].filled);
    const places = S.places.concat(rest);
    places.forEach((i, n) => { S.players[i].place = n + 1; });
    S.phase = "roundEnd"; S.cur = -1; S.endedAt = Date.now();
    S.last = { winners: [S.places[0]], over: true, timeMs: S.players[S.places[0]].timeMs, times: S.players.map((p) => (p.done ? p.timeMs : null)), solution: S.solution.slice(), places, played: true };
    log(S, `${S.players[S.places[0]].name} bleibt Erster, die Plätze sind verteilt.`);
    events.push({ t: "end", winners: [S.places[0]], timeMs: S.last.timeMs, over: true });
  }

  function finish(S, pi, events) {
    const P = S.players[pi];
    P.done = true;
    P.timeMs = elapsed(S);
    P.grid = S.solution.slice();
    P.filled = filledCount(P.grid, S.puzzle);
    if (S.playedOn) { // somebody is done while the places are played out
      S.places.push(pi); P.place = S.places.length;
      log(S, `${P.name} ist fertig in ${fmtTime(P.timeMs)}: Platz ${P.place}.`);
      events.push({ t: "fin", pi, place: P.place, timeMs: P.timeMs });
      if (!stillRacing(S)) endPlaces(S, events);
      return;
    }
    S.places = [pi]; P.place = 1; S.endedAt = Date.now();
    P.wins++;
    const over = P.wins >= S.goal;
    S.phase = "roundEnd";
    S.cur = -1;
    S.last = {
      winners: [pi], over, timeMs: P.timeMs,
      times: S.players.map((p) => (p.done ? p.timeMs : null)),
      solution: S.solution.slice()
    };
    log(S, `${P.name} ist fertig in ${fmtTime(P.timeMs)}${over ? " und gewinnt das Spiel" : ""}!`);
    events.push({ t: "end", winners: [pi], timeMs: P.timeMs, over });
  }

  function fmtTime(ms) {
    const s = Math.floor(ms / 1000), m = Math.floor(s / 60), r = s % 60;
    return m ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
  }

  function stillRacing(S) {
    return S.players.some((p) => !p.done && !p.out);
  }

  function endNobody(S, events) {
    if (S.playedOn) { endPlaces(S, events); return; } // the rest gave up while the places are played out
    S.phase = "roundEnd";
    S.cur = -1;
    S.last = { winners: [], over: false, timeMs: elapsed(S), times: S.players.map(() => null), solution: S.solution.slice() };
    log(S, "Niemand hat das Rätsel gelöst.");
    events.push({ t: "end", winners: [], over: false });
  }

  // Apply an action by player `pi`. Returns { ok, error?, events }.
  // Actions: {t:"set",i,n} {t:"clear",i} {t:"note",i,n} {t:"submit"} {t:"giveup"} {t:"skip"} {t:"next"}
  function act(S, pi, a) {
    const events = [];
    const fail = (error) => ({ ok: false, error, events });
    const ok = () => ({ ok: true, events });
    const P = S.players[pi];
    if (!P) return fail("Unbekannter Spieler.");
    if (!a || typeof a.t !== "string") return fail("Unbekannte Aktion.");

    if (a.t === "next") {
      if (S.phase !== "roundEnd") return fail("Die Runde läuft noch.");
      if (S.last && S.last.over) { S.players.forEach((p) => { p.wins = 0; }); S.round = 0; }
      startRound(S);
      return ok();
    }
    if (S.phase !== "play") return fail("Die Runde ist vorbei.");

    if (a.t === "skip") { // host marks an away player as out of this race
      const ti = Number.isInteger(a.pi) ? a.pi : -1;
      const T = S.players[ti];
      if (!T || T.done || T.out) return fail("Den Spieler gibt es nicht oder er ist schon fertig.");
      T.out = true;
      log(S, `${T.name} wird übersprungen.`);
      events.push({ t: "skip", pi: ti });
      if (!stillRacing(S)) endNobody(S, events);
      return ok();
    }

    if (a.t === "giveup") {
      if (P.done) return fail("Du bist schon fertig.");
      if (P.out) return fail("Du bist schon raus.");
      P.out = true;
      log(S, `${P.name} gibt auf.`);
      events.push({ t: "giveup", pi });
      if (!stillRacing(S)) endNobody(S, events);
      return ok();
    }

    if (P.out) return fail("Du bist in dieser Runde raus.");
    if (P.done) return fail("Du bist schon fertig.");

    if (a.t === "set") {
      const i = a.i, n = a.n;
      if (!(Number.isInteger(i) && i >= 0 && i < CELLS)) return fail("Ungültiges Feld.");
      if (!(Number.isInteger(n) && n >= 1 && n <= 9)) return fail("Nur Zahlen von 1 bis 9.");
      if (S.puzzle[i]) return fail("Diese Zahl ist vorgegeben.");
      P.grid[i] = n;
      P.notes[i] = 0;
      P.filled = filledCount(P.grid, S.puzzle);
      events.push({ t: "set", pi, i, n });
      if (isFull(P.grid)) {
        if (matches(P.grid, S.solution)) { finish(S, pi, events); return ok(); }
        // full but wrong: leave it, player can still edit / submit
      }
      return ok();
    }

    if (a.t === "clear") {
      const i = a.i;
      if (!(Number.isInteger(i) && i >= 0 && i < CELLS)) return fail("Ungültiges Feld.");
      if (S.puzzle[i]) return fail("Diese Zahl ist vorgegeben.");
      P.grid[i] = 0;
      P.notes[i] = 0;
      P.filled = filledCount(P.grid, S.puzzle);
      events.push({ t: "clear", pi, i });
      return ok();
    }

    if (a.t === "note") {
      const i = a.i, n = a.n;
      if (!(Number.isInteger(i) && i >= 0 && i < CELLS)) return fail("Ungültiges Feld.");
      if (!(Number.isInteger(n) && n >= 1 && n <= 9)) return fail("Nur Zahlen von 1 bis 9.");
      if (S.puzzle[i]) return fail("Diese Zahl ist vorgegeben.");
      if (P.grid[i]) return fail("Feld ist schon belegt.");
      P.notes[i] ^= bit(n);
      events.push({ t: "note", pi, i, n, notes: P.notes[i] });
      return ok();
    }

    if (a.t === "submit") {
      if (!isFull(P.grid)) return fail("Noch nicht alle Felder ausgefüllt.");
      if (matches(P.grid, S.solution)) { finish(S, pi, events); return ok(); }
      P.mistakes++;
      events.push({ t: "wrong", pi, mistakes: P.mistakes });
      log(S, `${P.name} hat eine falsche Lösung abgegeben (${P.mistakes}. Fehlversuch).`);
      return ok();
    }

    return fail("Unbekannte Aktion.");
  }

  // Computer: fills one correct empty cell, or submits when the grid is complete.
  function botMove(S, pi) {
    const P = S.players[pi];
    if (S.phase !== "play" || !P || !P.bot || P.done || P.out) return null;
    if (isFull(P.grid)) return { t: "submit" };
    const open = [];
    for (let i = 0; i < CELLS; i++) if (!S.puzzle[i] && !P.grid[i]) open.push(i);
    if (!open.length) return { t: "submit" };
    const i = open[rand(open.length)];
    return { t: "set", i, n: S.solution[i] };
  }

  // Which computer opponent moves next and after how long. Shared by the server (online) and the browser
  // (single player), so both pace the computers the same way. The slowest one moves first, and the pause is
  // split between the active computers so each of them needs about BOT_TOTAL_MS for the whole puzzle.
  function botPlan(S) {
    if (!S || S.phase !== "play") return null;
    const bots = [];
    S.players.forEach((p, i) => { if (p.bot && !p.done && !p.out) bots.push(i); });
    if (!bots.length) return null;
    bots.sort((a, b) => S.players[a].filled - S.players[b].filled || a - b);
    const empty = Math.max(1, S.puzzle.filter((n) => !n).length);
    const perCell = BOT_TOTAL_MS[S.level] / empty / bots.length;
    return { pi: bots[0], delay: Math.round(perCell * (0.6 + Math.random() * 0.8)), key: `bot:${bots[0]}:${S.players[bots[0]].filled}:${S.round}` };
  }

  // Privacy: each player sees only their own grid/notes; others show progress only.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    const reveal = S.phase === "roundEnd" && !canPlayOn(S); // the solution stays hidden while the others may still play on
    const now = elapsed(S);
    const total = CELLS - S.puzzle.filter(Boolean).length;
    return {
      me, phase: S.phase, cur: S.cur, round: S.round, rid: S.uid, goal: S.goal, level: S.level || 2,
      puzzle: S.puzzle.slice(),
      solution: reveal ? S.solution.slice() : null,
      startedAt: S.startedAt, elapsed: S.phase === "play" ? now : (S.last && S.last.timeMs) || now,
      players: S.players.map((p, i) => {
        const mine = i === me;
        const showGrid = mine || reveal;
        return {
          name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins,
          filled: p.filled, empty: emptyCount(p.grid, S.puzzle), mistakes: p.mistakes,
          done: !!p.done, out: !!p.out, place: p.place || 0, timeMs: p.done ? p.timeMs : (mine && S.phase === "play" ? now : 0),
          grid: showGrid ? p.grid.slice() : null,
          notes: mine ? p.notes.slice() : null,
          progress: total ? Math.min(100, Math.round(p.filled / total * 100)) : 100
        };
      }),
      playOn: canPlayOn(S) ? racing(S).length : 0, places: (S.places || []).slice(), log: S.log.slice(), last: S.last ? Object.assign({}, S.last, S.last.solution && !reveal ? { solution: null } : {}) : null
    };
  }

  // events go to every phone: in a race nobody may read the others' cells and digits
  function redact(ev, viewer) {
    if ((ev.t !== "set" && ev.t !== "clear" && ev.t !== "note") || ev.pi === viewer) return ev;
    return { t: ev.t, pi: ev.pi };
  }

  return {
    redact,
    MAX_PLAYERS, N, CELLS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, CLUES, BOT_TOTAL_MS,
    normGoal, normLevel, generate, countSolutions, fmtTime,
    newGame, startRound, canPlayOn, playOn, act, botMove, botPlan, view
  };
});
