// Scrabble engine. Pure state + rules, shared by the browser (single player) and the Node server (online).
// No DOM, no I/O. The word list is injected with setWords() (the server reads public/words.txt, the browser fetches it):
// without a list nothing can be checked, so the check is off and the computer can only pass or exchange.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ScrabbleGame = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PLAYERS = 4;
  const BOT_NAMES = ["Robo Rudi", "Käpt'n Chip", "Pixel Paula", "Byte Ben", "Turbo Tina", "Nano Nick", "Zack Zora", "Bit Bruno"];
  const AVATARS = (typeof module === "object" && module.exports ? require("../../shared/avatars.js") : self.SAAvatars).AVATARS;
  const BOT_AVATAR = "\ue112"; // the robot (avatars.js BOT)
  const LEVELS = { 1: "Leicht", 2: "Normal", 3: "Profi", 0: "Zufällig" };
  const CHECKS = { 2: "Mit Zusammensetzungen", 1: "Streng", 0: "Aus" };
  const N = 15, MID = 7, RACK = 7, BINGO = 50, SCORELESS_END = 6;

  // German tile set: letter -> [count, points]; "?" is the blank (102 tiles)
  const SET = {
    A: [5, 1], B: [2, 3], C: [2, 4], D: [4, 1], E: [15, 1], F: [2, 4], G: [3, 2], H: [4, 2], I: [6, 1], J: [1, 6], K: [2, 4], L: [3, 2], M: [4, 3],
    N: [9, 1], O: [3, 2], P: [1, 4], Q: [1, 10], R: [6, 1], S: [7, 1], T: [6, 1], U: [6, 1], V: [1, 6], W: [1, 3], X: [1, 8], Y: [1, 10], Z: [1, 3],
    "Ä": [1, 6], "Ö": [1, 8], "Ü": [1, 6], "?": [2, 0]
  };
  const LETTERS = Object.keys(SET).filter((l) => l !== "?");
  const own = (t, k) => Object.prototype.hasOwnProperty.call(t, k);
  const POINTS = {}; for (const l of LETTERS) POINTS[l] = SET[l][1]; POINTS["?"] = 0;
  const TILE_COUNT = Object.values(SET).reduce((n, v) => n + v[0], 0);

  // premium squares: "DL" double letter, "TL" triple letter, "DW" double word, "TW" triple word (the centre star counts as DW)
  const PREMIUM = new Array(N * N).fill("");
  {
    const put = (kind, list) => {
      for (const [r, c] of list) {
        for (const [y, x] of [[r, c], [r, N - 1 - c], [N - 1 - r, c], [N - 1 - r, N - 1 - c], [c, r], [c, N - 1 - r], [N - 1 - c, r], [N - 1 - c, N - 1 - r]]) PREMIUM[y * N + x] = kind;
      }
    };
    put("TW", [[0, 0], [0, 7]]);
    put("DW", [[1, 1], [2, 2], [3, 3], [4, 4], [7, 7]]);
    put("TL", [[1, 5], [5, 5], [5, 1]]);
    put("DL", [[0, 3], [2, 6], [3, 7], [6, 6], [6, 2], [7, 3]]);
  }

  const normGoal = (n) => ([1, 2, 3].includes(+n) ? +n : 1);
  const normCheck = (n) => (own(CHECKS, String(n)) ? +n : 2);
  const normLevel = (n) => (own(LEVELS, String(n)) ? +n : 2);
  const lvOf = (S, pi) => S.level || (S.players[pi] && S.players[pi].lvl) || 2; // 0 = random: every seat got its own strength
  const avatarOf = (p, i) => (p.bot ? BOT_AVATAR : AVATARS.includes(p.avatar) ? p.avatar : AVATARS[i % AVATARS.length]);
  const rand = (n) => Math.floor(Math.random() * n);

  // ---------- the word list: a sorted array of upper-case words (ß written SS) ----------
  let DICT = null;
  function setWords(list) { DICT = Array.isArray(list) && list.length ? list : null; }
  const hasWords = () => !!DICT;
  // first index in [lo, hi) whose word is >= w
  function lower(w, lo, hi) {
    while (lo < hi) { const m = (lo + hi) >> 1; if (DICT[m] < w) lo = m + 1; else hi = m; }
    return lo;
  }
  function has(w) { const i = lower(w, 0, DICT.length); return i < DICT.length && DICT[i] === w; }
  // the words of [lo, hi) (they share a prefix of length d) that go on with letter ch
  function narrow(lo, hi, ch, d) {
    let a = lo, b = hi;
    while (a < b) { const m = (a + b) >> 1; if ((DICT[m][d] || "") < ch) a = m + 1; else b = m; }
    const from = a;
    b = hi;
    while (a < b) { const m = (a + b) >> 1; if ((DICT[m][d] || "") <= ch) a = m + 1; else b = m; }
    return [from, a];
  }
  // Fugenelemente between the parts of a compound: Arbeit+s+Zimmer, Hund+e+Hütte, Kind+er+Zimmer …
  const FUGEN = ["", "S", "ES", "N", "EN", "E", "ER", "ENS"];
  function compound(w, depth) {
    if (w.length < 6 || depth > 2) return false;
    for (let i = 3; i <= w.length - 3; i++) {
      const left = w.slice(0, i), right = w.slice(i);
      if (!(has(right) || compound(right, depth + 1))) continue;
      for (const f of FUGEN) if (left.length - f.length >= 3 && left.endsWith(f) && has(left.slice(0, left.length - f.length))) return true;
    }
    return false;
  }
  // mode 2: word list or compound of words, 1: word list only, 0 (or no list): everything goes
  function isWord(w, mode) {
    if (!DICT || !mode) return true;
    return has(w) || (mode === 2 && compound(w, 0));
  }

  // ---------- placing tiles: finding and scoring the words ----------
  // placed: [{ x, y, l, b }] (column, row, letter, b = a blank used as l). Returns { ok:false, error } or
  // { ok:true, words:[{ word, score, cells }], score, bingo, bad:[word…] }.
  function evaluate(board, placed, mode) {
    const fail = (error) => ({ ok: false, error });
    if (!Array.isArray(placed) || !placed.length) return fail("Leg mindestens einen Buchstaben.");
    if (placed.length > RACK) return fail("Zu viele Buchstaben.");
    const put = new Map();
    for (const t of placed) {
      if (!t || !Number.isInteger(t.x) || !Number.isInteger(t.y) || t.x < 0 || t.y < 0 || t.x >= N || t.y >= N) return fail("Ungültiges Feld.");
      if (typeof t.l !== "string" || !own(POINTS, t.l) || t.l === "?") return fail("Ungültiger Buchstabe.");
      const i = t.y * N + t.x;
      if (board[i]) return fail("Das Feld ist schon belegt.");
      if (put.has(i)) return fail("Ein Feld doppelt belegt.");
      put.set(i, { l: t.l, p: t.b ? 0 : POINTS[t.l], b: !!t.b, nu: true });
    }
    const cell = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : put.get(y * N + x) || board[y * N + x] || null);
    const xs = new Set(placed.map((t) => t.x)), ys = new Set(placed.map((t) => t.y));
    if (xs.size > 1 && ys.size > 1) return fail("Die Buchstaben müssen in einer Reihe liegen.");
    if (placed.length > 1) { // no gaps between the new tiles
      const horiz = ys.size === 1, lo = Math.min(...placed.map((t) => (horiz ? t.x : t.y))), hi = Math.max(...placed.map((t) => (horiz ? t.x : t.y)));
      for (let k = lo; k <= hi; k++) if (!(horiz ? cell(k, placed[0].y) : cell(placed[0].x, k))) return fail("Zwischen den Buchstaben darf keine Lücke sein.");
    }
    const empty = !board.some(Boolean);
    if (empty && !put.has(MID * N + MID)) return fail("Das erste Wort muss über das Stern-Feld in der Mitte gehen.");
    const words = [], seen = new Set();
    let touches = false;
    const run = (x, y, dx, dy) => { // the maximal word through (x, y) along (dx, dy)
      while (cell(x - dx, y - dy)) { x -= dx; y -= dy; }
      const cells = [];
      for (; cell(x, y); x += dx, y += dy) cells.push([x, y]);
      return cells;
    };
    for (const t of placed) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const cells = run(t.x, t.y, dx, dy);
        if (cells.length < 2) continue;
        const key = cells[0][0] + "," + cells[0][1] + "," + dx;
        if (seen.has(key)) continue;
        seen.add(key);
        let sum = 0, mul = 1, word = "";
        for (const [x, y] of cells) {
          const c = cell(x, y); word += c.l;
          if (c.nu) {
            const pr = PREMIUM[y * N + x];
            sum += c.p * (pr === "DL" ? 2 : pr === "TL" ? 3 : 1);
            if (pr === "DW") mul *= 2; else if (pr === "TW") mul *= 3;
          } else { sum += c.p; touches = true; }
        }
        words.push({ word, score: sum * mul, cells: cells.map(([x, y]) => y * N + x) });
      }
    }
    if (!words.length) return fail("Ein Wort hat mindestens zwei Buchstaben.");
    if (!empty && !touches) return fail("Das Wort muss an die Buchstaben auf dem Brett anschließen.");
    const bingo = placed.length === RACK;
    const score = words.reduce((n, w) => n + w.score, 0) + (bingo ? BINGO : 0);
    return { ok: true, words, score, bingo, bad: mode ? words.filter((w) => !isWord(w.word, mode)).map((w) => w.word) : [] };
  }

  // ---------- game state ----------
  function log(S, msg) {
    S.log.push(msg);
    if (S.log.length > 60) S.log.shift();
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // players: [{ name, bot, avatar }]; goal: rounds to win; check: word check (2/1/0); level: computer strength
  function newGame(players, goal, check, level) {
    const S = {
      players: players.slice(0, MAX_PLAYERS).map((p, i) => ({ name: p.name, bot: !!p.bot, avatar: avatarOf(p, i), wins: 0, score: 0, moves: 0, rack: [] })),
      goal: normGoal(goal), check: normCheck(check), level: normLevel(level),
      round: 0, starter: 0, log: [], last: null
    };
    if (S.level === 0) for (const p of S.players) p.lvl = 1 + rand(3); // only then: a scripted tutorial must not see another draw
    S.starter = rand(S.players.length);
    startRound(S);
    return S;
  }

  function startRound(S) {
    S.round++;
    S.phase = "play";
    S.last = null;
    S.log = [];
    S.turn = 0;
    S.scoreless = 0;
    S.board = new Array(N * N).fill(null);
    S.bag = [];
    for (const l of Object.keys(SET)) for (let k = 0; k < SET[l][0]; k++) S.bag.push(l);
    shuffle(S.bag);
    S.players.forEach((p) => { p.score = 0; p.moves = 0; p.rack = []; draw(S, p); });
    S.lastMove = null;
    const first = S.starter % S.players.length;
    S.starter = (S.starter + 1) % S.players.length;
    log(S, `Runde ${S.round}: ${S.players[first].name} beginnt.`);
    beginTurn(S, first);
    S.uid = S.uid == null ? rand(1e6) : S.uid + 1; // never repeats, not even after a rematch: key for confetti, statistics and the clocks. Drawn last, so a seeded tutorial deals the same game
  }

  function draw(S, p) { while (p.rack.length < RACK && S.bag.length) p.rack.push(S.bag.pop()); }
  const rackValue = (p) => p.rack.reduce((n, l) => n + POINTS[l], 0);
  function beginTurn(S, pi) { S.cur = pi; S.turn++; }

  function endRound(S, events, why, forcedWinners) {
    let winners;
    if (forcedWinners) winners = forcedWinners;
    else {
      const out = S.players.findIndex((p) => !p.rack.length);
      if (why === "out" && out >= 0) { // the one who is out gets what the others still hold, they lose it
        let total = 0;
        S.players.forEach((p, i) => { if (i !== out) { const v = rackValue(p); p.score -= v; total += v; } });
        S.players[out].score += total;
      } else S.players.forEach((p) => { p.score -= rackValue(p); });
      const best = Math.max(...S.players.map((p) => p.score));
      winners = S.players.map((p, i) => i).filter((i) => S.players[i].score === best);
    }
    winners.forEach((i) => { S.players[i].wins++; });
    const over = winners.some((i) => S.players[i].wins >= S.goal);
    S.phase = "roundEnd";
    S.cur = -1;
    S.last = { winners, over, why, moves: S.players.reduce((n, p) => n + p.moves, 0), left: S.players.map((p) => p.rack.slice()) };
    log(S, winners.length > 1 ? `Unentschieden: ${winners.map((i) => S.players[i].name).join(" und ")}.` : `${S.players[winners[0]].name} ${over ? "gewinnt das Spiel" : "gewinnt die Runde"}!`);
    events.push({ t: "end", winners });
  }

  function afterTurn(S, pi, events) {
    if (S.scoreless >= SCORELESS_END) { log(S, "Sechs Züge ohne Punkte: Das Spiel ist zu Ende."); endRound(S, events, "stuck"); return; }
    beginTurn(S, (pi + 1) % S.players.length);
  }

  // Apply an action by player `pi`. Returns { ok, error?, events }.
  // Actions: {t:"play", tiles:[{x,y,l,b?}]} {t:"exchange", letters:[…]} {t:"pass"} {t:"giveup"} {t:"skip"} {t:"next"}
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
    if (S.phase !== "play") return fail("Gerade ist niemand dran.");
    if (a.t === "skip") { // the host moves on when the current player is away
      log(S, `${S.players[S.cur].name} wird übersprungen.`);
      S.scoreless++;
      events.push({ t: "pass", pi: S.cur, skipped: true });
      afterTurn(S, S.cur, events);
      return ok();
    }
    if (a.t === "giveup") { // the best of the others wins the round
      log(S, `${P.name} gibt auf.`);
      events.push({ t: "giveup", pi });
      const rest = S.players.map((p, i) => i).filter((i) => i !== pi).sort((x, y) => S.players[y].score - S.players[x].score);
      endRound(S, events, "giveup", [rest[0]]);
      return ok();
    }
    if (S.cur !== pi) return fail(`${S.players[S.cur].name} ist dran.`);

    if (a.t === "pass") {
      P.moves++; S.scoreless++;
      log(S, `${P.name} setzt aus.`);
      events.push({ t: "pass", pi });
      afterTurn(S, pi, events);
      return ok();
    }
    if (a.t === "exchange") {
      if (S.bag.length < RACK) return fail(`Getauscht wird erst, wenn mindestens ${RACK} Plättchen im Beutel sind.`);
      if (!Array.isArray(a.letters) || !a.letters.length || a.letters.length > RACK) return fail("Wähle die Plättchen, die du tauschen willst.");
      const rack = P.rack.slice(), give = [];
      for (const l of a.letters) {
        const i = typeof l === "string" ? rack.indexOf(l) : -1;
        if (i < 0) return fail("Dieses Plättchen hast du nicht.");
        give.push(rack.splice(i, 1)[0]);
      }
      P.rack = rack; draw(S, P);
      S.bag.push(...give); shuffle(S.bag);
      P.moves++; S.scoreless++;
      log(S, `${P.name} tauscht ${give.length} Plättchen.`);
      events.push({ t: "exchange", pi, n: give.length });
      afterTurn(S, pi, events);
      return ok();
    }
    if (a.t === "play") {
      const tiles = Array.isArray(a.tiles) ? a.tiles.slice(0, RACK + 1) : [];
      const placed = tiles.map((t) => ({ x: t && t.x, y: t && t.y, l: t && t.l, b: !!(t && t.b) }));
      const ev = evaluate(S.board, placed, S.check);
      if (!ev.ok) return fail(ev.error);
      const rack = P.rack.slice(); // does the rack have those tiles?
      for (const t of placed) {
        const i = rack.indexOf(t.b ? "?" : t.l);
        if (i < 0) return fail("Diese Plättchen hast du nicht.");
        rack.splice(i, 1);
      }
      if (ev.bad.length) return fail(`„${ev.bad[0]}“ steht nicht im Wörterbuch.`);
      P.rack = rack;
      for (const t of placed) S.board[t.y * N + t.x] = { l: t.l, p: t.b ? 0 : POINTS[t.l], b: t.b };
      P.score += ev.score; P.moves++; S.scoreless = 0;
      const drawn = Math.min(S.bag.length, RACK - P.rack.length);
      draw(S, P);
      S.lastMove = { pi, cells: placed.map((t) => t.y * N + t.x), words: ev.words.map((w) => [w.word, w.score]), score: ev.score, bingo: ev.bingo };
      const main = ev.words.slice().sort((x, y) => y.word.length - x.word.length)[0];
      log(S, `${P.name} legt ${main.word}${ev.words.length > 1 ? ` (+${ev.words.length - 1})` : ""} für ${ev.score} Punkte${ev.bingo ? " (Bingo!)" : ""}.`);
      events.push({ t: "play", pi, tiles: placed, words: S.lastMove.words, score: ev.score, bingo: ev.bingo, drawn });
      if (!P.rack.length && !S.bag.length) { endRound(S, events, "out"); return ok(); }
      afterTurn(S, pi, events);
      return ok();
    }
    return fail("Unbekannte Aktion.");
  }

  // ---------- computer player ----------
  // Every legal move for the rack (Appel & Jacobson): anchors, cross-checks, and the word list as a sorted array that is narrowed
  // letter by letter, so a prefix that starts no word is dropped at once. Returns lists of placed tiles.
  function generate(S, rackLetters) {
    if (!DICT) return [];
    const board = S.board, empty = !board.some(Boolean);
    const counts = {}; let blanks = 0;
    for (const l of rackLetters) { if (l === "?") blanks++; else counts[l] = (counts[l] || 0) + 1; }
    const distinct = Object.keys(counts);
    const moves = [];
    for (const dir of empty ? [0] : [0, 1]) {
      // (a, b): a = the line (a row for dir 0, a column for dir 1), b = the position along it
      const get = (a, b) => (a < 0 || b < 0 || a >= N || b >= N ? null : dir === 0 ? board[a * N + b] : board[b * N + a]);
      const checks = new Map();
      const cross = (a, b) => { // letters the words crossing the line allow at the empty cell (a, b); null = any
        const key = a * N + b;
        if (checks.has(key)) return checks.get(key);
        let before = "", after = "";
        for (let k = a - 1; get(k, b); k--) before = get(k, b).l + before;
        for (let k = a + 1; get(k, b); k++) after += get(k, b).l;
        let res = null;
        if (before || after) { res = new Set(); for (const l of LETTERS) if (has(before + l + after)) res.add(l); }
        checks.set(key, res);
        return res;
      };
      const anchorAt = (a, b) => !get(a, b) && (empty ? a === MID && b === MID : !!(get(a - 1, b) || get(a + 1, b) || get(a, b - 1) || get(a, b + 1)));
      const tileAt = (a, b, l, blank) => (dir === 0 ? { x: b, y: a, l, b: blank } : { x: a, y: b, l, b: blank });
      const placed = [];
      for (let a = 0; a < N; a++) {
        let prevAnchor = -1;
        for (let b = 0; b < N; b++) {
          if (!anchorAt(a, b)) continue;
          const anchor = b, from = prevAnchor;
          prevAnchor = b;
          // go right from col: partial = the word so far, [lo, hi) the words that start with it
          const right = (col, partial, lo, hi, used) => {
            if (col >= N || !get(a, col)) {
              if (col > anchor && used > 0 && DICT[lo].length === partial.length) moves.push(placed.slice());
              if (col >= N) return;
              const ok = cross(a, col), d = partial.length;
              for (const l of distinct) {
                if (counts[l] < 1 || (ok && !ok.has(l))) continue;
                const [nl, nh] = narrow(lo, hi, l, d);
                if (nl >= nh) continue;
                counts[l]--; placed.push(tileAt(a, col, l, false));
                right(col + 1, partial + l, nl, nh, used + 1);
                placed.pop(); counts[l]++;
              }
              if (blanks > 0) for (const l of LETTERS) {
                if (ok && !ok.has(l)) continue;
                const [nl, nh] = narrow(lo, hi, l, d);
                if (nl >= nh) continue;
                blanks--; placed.push(tileAt(a, col, l, true));
                right(col + 1, partial + l, nl, nh, used + 1);
                placed.pop(); blanks++;
              }
            } else {
              const l = get(a, col).l, [nl, nh] = narrow(lo, hi, l, partial.length);
              if (nl < nh) right(col + 1, partial + l, nl, nh, used);
            }
          };
          if (b > 0 && get(a, b - 1)) { // the word already starts left of the anchor with tiles that lie there
            let s = b - 1; while (s > 0 && get(a, s - 1)) s--;
            let partial = "", lo = 0, hi = DICT.length;
            for (let k = s; k < b && lo < hi; k++) { const l = get(a, k).l; [lo, hi] = narrow(lo, hi, l, partial.length); partial += l; }
            if (lo < hi) right(b, partial, lo, hi, 0);
          } else {
            // own tiles to the left of the anchor (cells that touch nothing, so no cross-checks): every prefix the rack can make
            let room = 0;
            for (let k = b - 1; k >= 0 && k > from && !get(a, k); k--) room++;
            room = Math.min(room, rackLetters.length - 1);
            const pre = [];
            const left = (partial, lo, hi) => {
              const k = pre.length;
              for (let j = 0; j < k; j++) placed.push(tileAt(a, b - k + j, pre[j][0], pre[j][1]));
              right(b, partial, lo, hi, k);
              placed.length -= k;
              if (k >= room) return;
              const d = partial.length;
              for (const l of distinct) {
                if (counts[l] < 1) continue;
                const [nl, nh] = narrow(lo, hi, l, d);
                if (nl >= nh) continue;
                counts[l]--; pre.push([l, false]);
                left(partial + l, nl, nh);
                pre.pop(); counts[l]++;
              }
              if (blanks > 0) for (const l of LETTERS) {
                const [nl, nh] = narrow(lo, hi, l, d);
                if (nl >= nh) continue;
                blanks--; pre.push([l, true]);
                left(partial + l, nl, nh);
                pre.pop(); blanks++;
              }
            };
            left("", 0, DICT.length);
          }
        }
      }
    }
    return moves;
  }

  // The computer's choice: level 1 plays short words, level 2 a good one, level 3 the best. Nothing to play: swap tiles, else pass.
  function botMove(S, pi) {
    if (S.phase !== "play" || S.cur !== pi) return null;
    const P = S.players[pi], level = lvOf(S, pi);
    const cands = [];
    for (const placed of generate(S, P.rack)) {
      const ev = evaluate(S.board, placed, 0);
      if (ev.ok) cands.push({ placed, score: ev.score, n: placed.length });
    }
    if (cands.length) {
      cands.sort((x, y) => y.score - x.score);
      let pick;
      if (level === 3) pick = cands[0];
      else if (level === 2) pick = cands[rand(Math.max(1, Math.ceil(cands.length * 0.12)))];
      else { const small = cands.filter((c) => c.n <= 4), pool = small.length ? small : cands; pick = pool[Math.min(pool.length - 1, Math.floor(pool.length * (0.4 + Math.random() * 0.6)))]; }
      return { t: "play", tiles: pick.placed };
    }
    if (S.bag.length >= RACK) {
      const give = P.rack.filter((l) => l !== "?").slice(0, Math.max(1, Math.min(P.rack.length, 5)));
      if (give.length) return { t: "exchange", letters: give };
    }
    return { t: "pass" };
  }

  // Everything on the table is public except the other racks; pi only marks who "me" is.
  function view(S, pi) {
    const me = S.players[pi] ? pi : -1;
    const tiles = [];
    S.board.forEach((c, i) => { if (c) tiles.push([i, c.l, c.p, c.b ? 1 : 0]); });
    return {
      me, phase: S.phase, cur: S.cur, turn: S.turn, rid: S.uid, round: S.round, goal: S.goal, check: S.check, level: S.level == null ? 2 : S.level,
      bag: S.bag.length, tiles, rack: me >= 0 ? S.players[me].rack.slice() : [], lastMove: S.lastMove || null,
      players: S.players.map((p, i) => ({ name: p.name, bot: p.bot, avatar: avatarOf(p, i), wins: p.wins, score: p.score, moves: p.moves || 0, tiles: p.rack.length })),
      log: S.log.slice(), last: S.last, nextStarter: S.starter % S.players.length
    };
  }

  return {
    MAX_PLAYERS, BOT_NAMES, AVATARS, BOT_AVATAR, LEVELS, CHECKS, N, MID, RACK, POINTS, SET, LETTERS, PREMIUM, TILE_COUNT,
    normGoal, normCheck, normLevel, setWords, hasWords, isWord, evaluate, generate, newGame, startRound, act, botMove, view
  };
});
