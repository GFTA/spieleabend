// Music and the sounds that never stop (engine, tyres, wind). Everything is worked out in the browser, there are no files.
// A tune is written as eighth notes: "g5:2" = the g for two eighths, "-:1" = rest, | between bars. Chords per bar, drums and backing by style.
window.KartMusic = function (o) { // o: { on() -> sound allowed, vol() 0..1, music() -> music wanted }
  "use strict";
  let a = null, out = null, mus = null, noiseBuf = null, tune = null, step = 0, next = 0, timer = 0, fast = false, eng = null;
  const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const midi = (n) => { const m = /^([a-g])(#|b)?(\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0); }, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const TUNES = {
    sonne: { bpm: 136, lead: "steel", style: "sun", chords: "C G Am F C G F G F G Em Am F G C C", melody: "g5:1 e5:1 g5:1 c6:2 b5:1 a5:1 g5:1|b5:2 g5:1 d5:2 e5:1 f5:1 g5:1|a5:1 c6:1 a5:1 e5:2 -:1 a5:1 b5:1|c6:2 a5:1 f5:2 g5:1 a5:2|g5:1 e5:1 g5:1 c6:2 d6:1 e6:2|d6:2 b5:1 g5:2 a5:1 b5:2|a5:1 a5:1 c6:1 f6:2 e6:1 d6:1 c6:1|b5:2 d6:1 g5:3 -:2|a5:3 c6:1 a5:2 f5:2|b5:3 d6:1 b5:2 g5:2|g5:1 b5:1 e6:3 d6:1 b5:2|c6:3 b5:1 a5:4|f5:1 a5:1 c6:1 f6:2 e6:1 d6:1 c6:1|b5:1 d6:1 g6:3 f6:1 d6:2|e6:2 c6:1 g5:1 e6:2 d6:2|c6:4 -:4" },
    rummel: { bpm: 146, lead: "square", style: "drive", chords: "Am F C G Am F G E Dm Am E Am Dm F E E", melody: "a5:1 -:1 e5:1 a5:1 c6:2 b5:1 a5:1|a5:1 -:1 f5:1 a5:1 c6:2 d6:1 c6:1|g5:1 -:1 e5:1 g5:1 c6:2 e6:1 d6:1|b5:3 d6:3 b5:2|e6:2 c6:1 a5:1 e6:2 d6:1 c6:1|d6:2 c6:1 a5:1 f5:2 a5:2|b5:1 b5:1 d6:1 g6:2 f6:1 e6:1 d6:1|e6:3 b5:1 g#5:2 b5:2|f6:3 e6:1 d6:2 a5:2|e6:3 d6:1 c6:2 a5:2|d6:2 b5:1 g#5:1 e5:2 g#5:1 b5:1|c6:3 a5:1 e5:4|d6:1 f6:1 a6:2 g6:1 f6:1 d6:2|c6:1 f6:1 a6:2 g6:1 f6:1 c6:2|b5:2 e6:2 g#6:2 b6:2|a6:1 g#6:1 e6:2 -:4" },
    frost: { bpm: 130, lead: "bell", style: "sun", chords: "D Bm G A D F#m G A G A F#m Bm G A D D", melody: "f#5:1 a5:1 d6:2 c#6:1 d6:1 a5:2|b5:2 f#5:1 b5:1 d6:2 c#6:2|b5:1 d6:1 g6:2 f#6:1 d6:1 b5:2|c#6:2 e6:1 a5:3 -:2|f#6:2 e6:1 d6:1 a5:2 d6:2|c#6:2 a5:1 f#5:1 a5:2 c#6:2|d6:1 b5:1 g5:2 b5:1 d6:1 e6:2|f#6:1 e6:1 c#6:2 a5:4|g6:3 f#6:1 e6:2 d6:2|e6:3 c#6:1 a5:2 c#6:2|f#6:2 a6:2 f#6:1 e6:1 c#6:2|d6:3 c#6:1 b5:4|g5:1 b5:1 d6:1 g6:2 f#6:1 e6:1 d6:1|c#6:1 e6:1 a6:3 g6:1 e6:2|f#6:2 d6:1 a5:1 f#6:2 e6:2|d6:4 -:4" },
    stern: { bpm: 142, lead: "saw", style: "drive", chords: "Em C G D Em C G D C D Em G C D Em Em", melody: "b5:3 e6:3 g6:2|f#6:1 e6:1 c6:2 g5:4|b5:3 d6:3 g6:2|f#6:3 d6:1 a5:4|g6:2 f#6:1 e6:1 b5:2 e6:2|e6:3 d6:1 c6:2 e6:2|d6:1 b5:1 g5:2 d6:2 b5:2|a5:2 d6:2 f#6:2 a6:2|g6:3 e6:1 c6:2 e6:2|f#6:3 d6:1 a5:2 d6:2|e6:1 g6:1 b6:3 a6:1 g6:2|d6:3 g6:1 b5:4|c6:1 e6:1 g6:2 f#6:1 e6:1 c6:2|d6:1 f#6:1 a6:2 g6:1 f#6:1 d6:2|e6:3 b5:1 g5:2 b5:2|e6:4 -:4" },
    dschungel: { bpm: 132, lead: "steel", style: "funk", chords: "G C G D Em C D G", melody: "d5:1 g5:1 b5:2 a5:1 g5:1 e5:2|e5:1 g5:1 c6:2 b5:1 g5:1 e5:2|d5:1 g5:1 b5:1 d6:2 b5:1 g5:2|a5:3 f#5:1 d5:4|g5:1 b5:1 e6:2 d6:1 b5:1 g5:2|c6:1 c6:1 b5:1 a5:2 g5:1 e5:2|f#5:1 a5:1 d6:2 c6:1 a5:1 f#5:2|g5:4 -:4" },
    spuk: { bpm: 118, lead: "bell", style: "funk", chords: "Am E Am E F C E Am", melody: "a5:1 -:1 c6:1 -:1 b5:1 a5:1 e5:2|g#5:1 -:1 b5:1 -:1 a5:1 g#5:1 e5:2|a5:1 c6:1 e6:1 d#6:1 e6:2 c6:2|b5:3 g#5:1 e5:4|f5:1 a5:1 c6:2 b5:1 a5:1 f5:2|e5:1 g5:1 c6:2 b5:1 a5:1 g5:2|g#5:1 b5:1 d6:1 f6:1 e6:2 d6:2|c6:1 b5:1 a5:2 -:4" },
    werk: { bpm: 128, lead: "square", style: "drive", chords: "Dm Dm Bb C Dm F C Dm", melody: "d5:1 d5:1 a5:1 d5:1 f5:1 d5:1 g5:1 f5:1|d5:1 d5:1 a5:1 d5:1 c6:2 a5:2|bb5:1 bb5:1 a5:1 f5:1 d5:2 f5:2|g5:1 g5:1 e5:1 c5:1 e5:2 g5:2|a5:1 d6:1 a5:1 f5:1 a5:2 d6:2|c6:1 a5:1 f5:1 a5:1 c6:2 f6:2|e6:1 c6:1 g5:1 c6:1 e6:2 g6:2|f6:1 e6:1 d6:2 -:4" },
    pixel: { bpm: 150, lead: "square", style: "sun", chords: "C F G C Am F G C", melody: "c5:1 e5:1 g5:1 c6:1 g5:1 e5:1 c5:2|f5:1 a5:1 c6:1 f6:1 c6:1 a5:1 f5:2|g5:1 b5:1 d6:1 g6:1 d6:1 b5:1 g5:2|e6:2 c6:2 g5:4|a5:1 c6:1 e6:1 a6:1 e6:1 c6:1 a5:2|f6:1 e6:1 d6:1 c6:1 a5:2 c6:2|b5:1 d6:1 g6:2 f6:1 d6:1 b5:2|c6:2 g5:2 c6:4" },
    neon: { bpm: 126, lead: "saw", style: "drive", chords: "Fm Db Ab Eb Fm Db Eb Fm", melody: "c6:3 ab5:1 f5:2 ab5:2|f6:3 db6:1 ab5:4|eb6:3 c6:1 ab5:2 c6:2|bb5:3 g5:1 eb5:4|f5:1 ab5:1 c6:2 eb6:2 c6:2|db6:1 f6:1 ab6:2 f6:2 db6:2|eb6:2 bb5:2 g5:2 bb5:2|c6:4 -:4" },
    wolken: { bpm: 124, lead: "bell", style: "sun", chords: "F Bb C F Dm Bb C F", melody: "c6:2 a5:1 f5:1 a5:2 c6:2|d6:2 bb5:1 f5:1 bb5:2 d6:2|e6:2 c6:1 g5:1 c6:2 e6:2|f6:3 c6:1 a5:4|d6:1 f6:1 a6:2 f6:1 d6:1 a5:2|bb5:1 d6:1 f6:2 d6:1 bb5:1 f5:2|g5:1 c6:1 e6:2 g6:2 e6:2|f6:4 -:4" },
    tempel: { bpm: 120, lead: "bell", style: "funk", chords: "Am Am G Em Am C G Am", melody: "a5:2 c6:1 d6:1 e6:2 d6:1 c6:1|a5:2 g5:1 a5:1 c6:4|d6:2 b5:1 g5:1 a5:2 b5:2|e5:1 g5:1 a5:1 b5:1 g5:4|e6:2 g6:1 e6:1 d6:2 c6:2|c6:1 d6:1 e6:2 d6:1 c6:1 g5:2|d6:1 c6:1 b5:1 g5:1 a5:2 b5:2|a5:4 -:4" },
    vulkan: { bpm: 140, lead: "square", style: "drive", chords: "Em Em F Em G F B Em", melody: "e5:1 b5:1 e6:2 d#6:1 e6:1 b5:2|e5:1 b5:1 g6:2 f#6:1 e6:1 b5:2|f5:1 c6:1 f6:2 e6:1 c6:1 a5:2|e6:3 b5:1 g5:4|g5:1 b5:1 d6:2 g6:2 d6:2|f6:2 c6:1 a5:1 c6:2 f6:2|d#6:1 b5:1 f#5:2 b5:2 d#6:2|e6:4 -:4" },
    retro: { bpm: 112, lead: "saw", style: "wave", chords: "Am F C G Am F G Am", melody: "e6:3 c6:1 a5:4|f5:1 a5:1 c6:2 e6:2 c6:2|g5:3 c6:1 e6:4|d6:3 b5:1 g5:4|a5:1 c6:1 e6:2 a6:2 g6:2|f6:3 e6:1 c6:2 a5:2|b5:1 d6:1 g6:2 f6:2 d6:2|e6:3 d6:1 c6:1 b5:1 a5:2" },
    lawine: { bpm: 152, lead: "saw", style: "drive", chords: "D A Bm G D A G A", melody: "d6:1 a5:1 f#5:1 a5:1 d6:2 f#6:2|e6:1 c#6:1 a5:1 c#6:1 e6:2 a6:2|f#6:1 d6:1 b5:1 d6:1 f#6:2 b6:2|g6:3 d6:1 b5:4|a5:1 d6:1 f#6:1 a6:2 f#6:1 d6:2|c#6:1 e6:1 a6:1 g6:2 e6:1 c#6:2|b5:1 d6:1 g6:2 f#6:1 e6:1 d6:2|e6:4 a5:4" },
    hyper: { bpm: 158, lead: "square", style: "drive", chords: "Bm G D A Bm G A Bm", melody: "b5:1 d6:1 f#6:1 b6:1 f#6:1 d6:1 b5:2|g5:1 b5:1 d6:1 g6:1 d6:1 b5:1 g5:2|a5:1 d6:1 f#6:1 a6:1 f#6:1 d6:1 a5:2|c#6:1 e6:1 a6:2 g6:1 e6:1 c#6:2|f#6:3 d6:1 b5:2 d6:2|g6:3 d6:1 b5:2 g5:2|e6:1 c#6:1 a5:1 c#6:1 e6:2 a6:2|f#6:2 b6:2 -:4" },
    sturm: { bpm: 144, lead: "saw", style: "drive", chords: "Cm Ab Eb Bb Cm Ab G Cm", melody: "g5:1 c6:1 eb6:2 d6:1 c6:1 g5:2|ab5:1 c6:1 eb6:2 f6:1 eb6:1 c6:2|g5:1 bb5:1 eb6:2 g6:2 eb6:2|f6:3 d6:1 bb5:4|c6:1 eb6:1 g6:2 f6:1 eb6:1 d6:2|eb6:1 c6:1 ab5:2 c6:2 eb6:2|d6:1 b5:1 g5:2 b5:2 d6:2|c6:4 -:4" },
    garage: { bpm: 112, lead: "steel", style: "funk", chords: "F C Dm Bb F C Bb C", melody: "a5:1 -:1 c6:1 a5:1 f5:2 g5:1 a5:1|g5:3 e5:1 c5:2 -:2|f5:1 a5:1 d6:2 c6:1 a5:1 f5:2|g5:1 a5:1 bb5:2 a5:1 g5:1 f5:2|c6:1 -:1 c6:1 d6:1 c6:2 a5:2|g5:1 c6:1 e6:2 d6:1 c6:1 g5:2|bb5:2 a5:1 g5:1 f5:2 d5:2|e5:1 f5:1 g5:2 c5:2 -:2" }
  };
  const chord = (c) => { const m = /^([A-G])(#|b)?(m)?$/.exec(c), r = midi(m[1].toLowerCase() + (m[2] || "") + "3"); return [r, r + (m[3] ? 3 : 4), r + 7]; };
  for (const t of Object.values(TUNES)) { t.ch = t.chords.split(" ").map(chord); t.n = t.ch.length * 16; t.at = new Map(); let s = 0; for (const x of t.melody.replace(/\|/g, " ").split(" ")) { const [n, l] = x.split(":"); if (n !== "-") t.at.set(s, [midi(n), +l * 2]); s += +l * 2; } }

  function ready() {
    if (!o.on()) return null;
    if (!a) { try { a = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      out = a.createDynamicsCompressor(); out.connect(a.destination); mus = a.createGain(); mus.gain.value = 0; mus.connect(out); noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (a.state === "suspended") a.resume().catch(() => {});
    return a.state === "running" ? a : null;
  }
  function env(g, t, v, at, len, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.setValueAtTime(v, t + Math.max(at, len - rel)); g.gain.linearRampToValueAtTime(0.0001, t + len); }
  function osc(type, f, t, len, v, o2 = {}) { const x = a.createOscillator(), g = a.createGain(); x.type = type; x.frequency.setValueAtTime(f, t); if (o2.to) x.frequency.exponentialRampToValueAtTime(o2.to, t + len); if (o2.det) x.detune.value = o2.det; if (o2.pluck) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); } else env(g, t, v, 0.012, len, Math.min(0.06, len / 2)); let n = x; if (o2.cut) { const f2 = a.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.setValueAtTime(o2.cut, t); if (o2.cutTo) f2.frequency.exponentialRampToValueAtTime(o2.cutTo, t + len); f2.Q.value = o2.q || 1; n.connect(f2); n = f2; } n.connect(g).connect(mus); x.start(t); x.stop(t + len + 0.03); }
  function hit(t, len, v, type, f) { const s = a.createBufferSource(), q = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(q).connect(g).connect(mus); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02); }
  const LEAD = {
    steel(f, t, l) { osc("triangle", f, t, Math.max(0.28, l * 1.1), 0.2, { pluck: 1 }); osc("sine", f * 2, t, 0.3, 0.09, { pluck: 1 }); osc("sine", f * 3.01, t, 0.12, 0.05, { pluck: 1 }); },
    square(f, t, l) { osc("square", f, t, l * 0.92, 0.07, { cut: 3200 }); osc("square", f, t, l * 0.92, 0.045, { det: 9, cut: 2600 }); },
    bell(f, t, l) { osc("sine", f, t, Math.max(0.5, l * 1.6), 0.17, { pluck: 1 }); osc("sine", f * 2.76, t, 0.4, 0.05, { pluck: 1 }); osc("triangle", f * 2, t, 0.25, 0.05, { pluck: 1 }); },
    saw(f, t, l) { for (const d of [-12, 0, 11]) osc("sawtooth", f, t, l * 0.95, 0.042, { det: d, cut: 3600 }); }
  };
  function play(t, s, L) { // one sixteenth
    const T1 = tune, bar = Math.floor(s / 16) % T1.ch.length, q = s % 16, c = T1.ch[bar], up = fast ? 1 : 0, m = T1.at.get(s); if (m) LEAD[T1.lead](hz(m[0] + up), t, m[1] * L);
    const base = c[0] - 12 + up;
    if (T1.style === "drive") {
      if (q % 2 === 0) osc("sawtooth", hz(base + (q % 8 === 6 ? 12 : 0)), t, L * 1.7, 0.13, { cut: 700, cutTo: 260, q: 4 });
      osc("triangle", hz(c[[0, 1, 2, 1][q % 4]] + 12 + (q % 8 > 3 ? 12 : 0) + up), t, L * 1.3, 0.045, { pluck: 1 });
      if (q % 4 === 0) { osc("sine", 150, t, 0.16, 0.5, { to: 42, pluck: 1 }); } if (q % 8 === 4) { hit(t, 0.16, 0.24, "bandpass", 1900); hit(t, 0.09, 0.12, "highpass", 5000); } if (q % 4 === 2) hit(t, 0.05, 0.1, "highpass", 8500); else if (q % 2) hit(t, 0.025, 0.035, "highpass", 9500);
    } else if (T1.style === "wave") { // eighties: a bass that pumps, wide chords, a big snare
      if (q % 2 === 0) osc("sawtooth", hz(base + (q % 4 === 2 ? 12 : 0)), t, L * 1.6, q % 8 === 0 ? 0.08 : 0.16, { cut: 900, cutTo: 240, q: 6 }); if (q === 0) for (const n of c) for (const d of [-9, 9]) osc("sawtooth", hz(n + 12 + up), t, L * 15.5, 0.017, { det: d, cut: 1500, cutTo: 2600 });
      osc("square", hz(c[[0, 2, 1, 2][q % 4]] + 24 + up), t, L * 0.9, 0.013, { cut: 2600 }); if (q % 8 === 0) osc("sine", 160, t, 0.2, 0.55, { to: 40, pluck: 1 }); if (q % 8 === 4) { hit(t, 0.3, 0.26, "bandpass", 1500); hit(t, 0.2, 0.14, "highpass", 4000); } if (q % 2 === 0) hit(t, 0.03, 0.05, "highpass", 9000);
    } else if (T1.style === "funk") {
      if ([0, 3, 6, 10, 13].includes(q)) osc("triangle", hz(base + (q === 6 || q === 13 ? 7 : q === 10 ? 12 : 0)), t, L * 1.6, 0.26, { cut: 900 });
      if (q === 4 || q === 12 || q === 7) for (const n of c) osc("square", hz(n + 12), t, L * 0.9, 0.022, { cut: 2400 });
      if (q === 0 || q === 10) osc("sine", 140, t, 0.16, 0.42, { to: 44, pluck: 1 }); if (q === 4 || q === 12) hit(t, 0.14, 0.17, "bandpass", 1800); if (q % 2 === 0) hit(t, 0.035, 0.05, "highpass", 9000);
    } else {
      if (q % 4 === 0) osc("triangle", hz(base + (q === 8 ? 7 : q === 12 ? 12 : 0)), t, L * 3, 0.3, { cut: 800 });
      if (q % 4 === 2) for (const n of c) osc("triangle", hz(n + 12 + up), t, L * 1.5, 0.05, { pluck: 1 });
      if (q === 0 || q === 6 || q === 8) osc("sine", 140, t, 0.15, 0.4, { to: 45, pluck: 1 }); if (q === 4 || q === 12) { hit(t, 0.12, 0.17, "bandpass", 2100); } hit(t, 0.03, q % 4 === 2 ? 0.075 : 0.032, "highpass", 8000);
    }
  }
  function pump() {
    if (!tune || !ready()) return;
    const want = o.music() && !document.hidden ? o.vol() * (tune.quiet || 0.42) : 0; if (Math.abs(mus.gain.value - want) > 0.003) mus.gain.setTargetAtTime(want, a.currentTime, 0.12);
    const L = 60 / (tune.bpm * (fast ? 1.13 : 1)) / 4; if (next < a.currentTime) next = a.currentTime + 0.06; while (next < a.currentTime + 0.24) { if (want > 0) play(next, step, L); next += L; step = (step + 1) % tune.n; }
  }
  // the engine of my kart, its tyres, the wind
  function engine(on, v, boost, drift, glide, rough) {
    if (!on || !o.on() || o.vol() < 0.01) { if (eng) { eng.g.gain.setTargetAtTime(0, a.currentTime, 0.05); eng.t.gain.setTargetAtTime(0, a.currentTime, 0.05); eng.w.gain.setTargetAtTime(0, a.currentTime, 0.05); } return; }
    if (!ready()) return;
    if (!eng) {
      const g = a.createGain(), f = a.createBiquadFilter(), x = a.createOscillator(), y = a.createOscillator(), loop = (type, fr, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), h = a.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = fr; b.Q.value = q; h.gain.value = 0; s.connect(b).connect(h).connect(out); s.start(); return h; };
      x.type = "sawtooth"; y.type = "square"; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0; x.connect(f); y.connect(f); f.connect(g).connect(out); x.start(); y.start(); eng = { g, f, x, y, t: loop("bandpass", 2300, 5), w: loop("lowpass", 700, 0.6) };
    }
    const t = a.currentTime, vol = o.vol(), s = Math.max(0, Math.min(1.4, v)), gear = Math.min(3, Math.floor(s * 3.2)), rev = s * 3.2 - gear, f = 52 + gear * 13 + rev * 46 + (boost ? 26 : 0);
    eng.x.frequency.setTargetAtTime(f, t, 0.05); eng.y.frequency.setTargetAtTime(f * 0.502, t, 0.05); eng.f.frequency.setTargetAtTime(320 + s * 900 + (boost ? 900 : 0), t, 0.06); eng.g.gain.setTargetAtTime(vol * (glide ? 0.018 : 0.05 + s * 0.028), t, 0.06);
    eng.t.gain.setTargetAtTime(vol * (drift ? 0.045 : 0), t, 0.04); eng.w.gain.setTargetAtTime(vol * (glide ? 0.12 : boost ? 0.09 : rough ? 0.1 : 0), t, 0.1);
  }
  // phones only let a page make sound that was started by a finger
  for (const t of ["pointerdown", "touchend", "keydown"]) addEventListener(t, () => { if (o.on()) ready(); }, { capture: true, passive: true });
  return {
    play(name) { const t = TUNES[name] || null; if (t === tune) return; tune = t; step = 0; next = 0; fast = false; clearInterval(timer); if (t) timer = setInterval(pump, 60); else if (mus) mus.gain.setTargetAtTime(0, a.currentTime, 0.15); },
    fast(v) { fast = v; }, engine, get name() { return tune; }
  };
};
