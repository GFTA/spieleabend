// Recorded sounds and music for games that want more than the small tones of kit.js: one file of short sounds and loops (fx.mp3, fx.json says where
// each one is), long loops of the surroundings (amb-*.mp3), and music (mus-*.mp3) that plays like a quiet radio: a piece, a pause, another piece.
// The files are cut by scripts/sounds.js. Only games that load this script use it (Kart has its own, with engines).
window.GameAudio = function (o) { // o: { files: version of the files, cache: name on this device, on() sound allowed, vol() 0..1, music() wanted, level, same: { name: [variants] } }
  "use strict";
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);
  const HEAD = 0.15; // a loop begins a little after the beginning of its file: where exactly a decoder begins does not matter then
  let a = null, out = null, B = {}, fx = null, len = null, shift = 0, fxLoad = null, was = "";

  // ---------- the desk: music, sounds and surroundings each have a slider, then a limiter, last the volume ----------
  const LEVEL = Object.assign({ mus: 0.4, fx: 0.85, amb: 0.7 }, o.level);
  function open() {
    if (a) return a; const touched = window.navigator && window.navigator.userActivation; if (touched && !touched.hasBeenActive) return null; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { a = new AC({ latencyHint: "interactive" }); } catch (e) { try { a = new AC(); } catch (e2) { return null; } }
    const c = a.createDynamicsCompressor(); c.threshold.value = -12; c.knee.value = 10; c.ratio.value = 6; c.attack.value = 0.004; c.release.value = 0.2;
    const end = a.createGain(), top = a.createWaveShaper(), l = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, y = Math.abs(x); l[i] = y < 0.7 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh((y - 0.7) / 0.26)); }
    top.curve = l; end.gain.value = 0.8; out = a.createGain(); out.gain.value = 0; c.connect(end).connect(top).connect(out).connect(a.destination);
    for (const k in LEVEL) { B[k] = a.createGain(); B[k].gain.value = LEVEL[k]; B[k].connect(c); }
    a.onstatechange = () => check(); was = ""; check(); return a;
  }
  // browsers allow sound only after a touch; a hidden page is silent
  const wake = () => { if (!o.on() || document.hidden) return; if (open() && a.state !== "running") a.resume().catch(() => {}); load(); };
  for (const t of ["pointerdown", "pointerup", "touchend", "keydown"]) document.addEventListener(t, wake, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!a) return; if (document.hidden) a.suspend().catch(() => {}); else wake(); });
  const live = () => !!a && a.state === "running" && o.on();
  function check() { // switches in the menu work at once
    const on = o.on(), key = `${on}|${o.vol()}|${o.music()}|${a && a.state}`; if (key === was) return; was = key; if (!a) { if (on) wake(); return; }
    out.gain.setTargetAtTime(on ? o.vol() : 0, a.currentTime, 0.05); if (!on) return; wake(); if (o.music()) spin(0.3); else silence(0.5); around(wantAmb);
  }
  setInterval(check, 400); document.addEventListener("input", () => setTimeout(check)); // the slider is heard while it moves

  // ---------- fetching: every file once per device ----------
  async function bytes(f) {
    const u = `sound/${f}?v=${o.files}`; let c = null; try { c = await window.caches.open(o.cache); const h = await c.match(u); if (h) return h.arrayBuffer(); } catch (e) { c = null; }
    const r = await fetch(u); if (!r.ok) throw new Error(f + " " + r.status); if (c) c.put(u, r.clone()).catch(() => {}); return r.arrayBuffer();
  }
  if (window.caches) window.caches.open(o.cache).then(async (c) => { for (const k of await c.keys()) if (!k.url.endsWith("?v=" + o.files)) await c.delete(k); }).catch(() => {});
  async function decode(b, ch) { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; try { return await new O(ch, 1, 32000).decodeAudioData(b.slice(0)); } catch (e) { return a.decodeAudioData(b); } } // 32 kHz: a third less memory
  function load() { return fxLoad = fxLoad || Promise.all([bytes("fx.json"), bytes("music.json"), bytes("fx.mp3")]).then(async ([j, m, b]) => {
    const at = JSON.parse(new TextDecoder().decode(j)), buf = await decode(b, 1), d = buf.getChannelData(0); len = JSON.parse(new TextDecoder().decode(m));
    let p = 0, q = 0; for (let i = 0; i < buf.sampleRate * 0.4; i++) if (Math.abs(d[i]) > p) { p = Math.abs(d[i]); q = i; } shift = q / buf.sampleRate - at.click; fx = { buf, at: at.at }; // the click at the beginning tells by how much this decoder is off
  }).catch(() => { fxLoad = null; }); }

  // ---------- one sound ----------
  const SAME = o.same || {}, last = {};
  // v: how loud, rate: how fast, pan: -1 left .. 1 right, wait: seconds, own: always at the same pitch, cut: treble up to
  function play(name, q = {}) {
    if (!live() || !fx) return null; const l = SAME[name], n = l ? l[(last[name] = ((last[name] || 0) + 1) % l.length)] : name, e = fx.at[n]; if (!e || (q.v !== undefined && q.v < 0.02)) return null;
    const s = a.createBufferSource(), g = a.createGain(), t = a.currentTime + (q.wait || 0); s.buffer = fx.buf; s.playbackRate.value = (q.rate || 1) * (q.own ? 1 : rnd(0.95, 1.05)); g.gain.value = q.v === undefined ? 1 : q.v;
    let end = s; if (q.cut) { const f = a.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.4; f.frequency.value = q.cut; end = end.connect(f); } end = end.connect(g);
    if (q.pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = clamp(q.pan, -1, 1); end = end.connect(p); } end.connect(B.fx); s.start(t, e[0] + shift, e[1]); return { s, g };
  }
  // ---------- sounds that go on: key = which voice, name = which recording, g = how loud now ----------
  const LOOPS = {};
  function hold(key, name, g, rate = 1, pan = 0, cut = 0) {
    let v = LOOPS[key]; if (v && name && v.name !== name) { v.s.stop(a.currentTime + 0.25); v.g.gain.setTargetAtTime(0, a.currentTime, 0.06); delete LOOPS[key]; v = null; }
    if (!v) { if (g < 0.004 || !live() || !fx) return; const e = fx.at[name]; if (!e) return;
      v = LOOPS[key] = { name, s: a.createBufferSource(), g: a.createGain(), f: cut ? a.createBiquadFilter() : null, p: a.createStereoPanner ? a.createStereoPanner() : null, idle: 0 }; const s = v.s; s.buffer = fx.buf; s.loop = true; s.loopStart = e[0] + shift; s.loopEnd = e[0] + shift + e[1]; v.g.gain.value = 0;
      let n = s; if (v.f) { v.f.type = "lowpass"; v.f.Q.value = 0.4; v.f.frequency.value = cut; n = n.connect(v.f); } n = n.connect(v.g); if (v.p) n = n.connect(v.p); n.connect(B.fx); s.playbackRate.value = rate; s.start(0, s.loopStart + Math.random() * e[1]); }
    const t = a.currentTime; v.g.gain.setTargetAtTime(g, t, g > 0.004 ? 0.06 : 0.12); if (g > 0.004) { v.idle = 0; v.s.playbackRate.setTargetAtTime(rate, t, 0.05); if (v.f && cut) v.f.frequency.setTargetAtTime(cut, t, 0.06); if (v.p) v.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.08); } else if (++v.idle > 60) { v.s.stop(); v.g.disconnect(); delete LOOPS[key]; }
  }
  const quiet = () => { for (const k in LOOPS) hold(k, "", 0); };

  // ---------- the radio: calm music, never the same piece twice in a row, with a pause in which one hears the place ----------
  let list = [], cur = null, no = 0, due = false; const heard = [];
  const gap = o.gap || [14, 28];
  function silence(t = 1.2) { no++; due = false; if (!cur) return; const c = cur; cur = null; c.g.gain.cancelScheduledValues(a.currentTime); c.g.gain.setTargetAtTime(0, a.currentTime, t / 3); c.s.stop(a.currentTime + t * 2); }
  function spin(wait) { // starts the next piece in so many seconds, if none plays or waits
    if (cur || due || !list.length || !o.on() || !o.music() || !a) return; due = true; const id = ++no;
    setTimeout(async () => { // it is only fetched and unpacked shortly before
      if (id !== no) return; const fresh = list.filter((n) => !heard.includes(n)), from = fresh.length ? fresh : list.filter((n) => n !== heard[heard.length - 1]), name = (from.length ? from : list)[Math.floor(Math.random() * (from.length || list.length))];
      const b = await bytes(`mus-${name}.mp3`).then((x) => decode(x, 2)).catch(() => null); if (id !== no) return; due = false; if (!b) { setTimeout(() => spin(1), 20000); return; } if (!o.on() || !o.music() || !list.length) return;
      heard.push(name); while (heard.length > Math.min(8, Math.max(1, list.length - 1))) heard.shift();
      const s = a.createBufferSource(), g = a.createGain(), me = cur = { s, g, name }; s.buffer = b; s.connect(g).connect(B.mus); s.start(a.currentTime + 0.05); s.onended = () => { if (cur !== me) return; cur = null; spin(rnd(gap[0], gap[1])); };
    }, wait * 1000);
  }
  // names: what suits the place. A piece that plays is played to its end, even when the place changes; none: silence
  function radio(names) { list = names || []; if (!list.length) { heard.length = 0; if (a) silence(); return; } if (o.on() && o.music()) { if (open()) spin(1.2); } }
  // a short piece of its own (the end of a game): the radio waits so long
  async function jingle(name) { if (!live() || !o.music()) return false; silence(0.8); const id = no; due = true; const b = await bytes(`mus-${name}.mp3`).then((x) => decode(x, 2)).catch(() => null); if (id !== no) return false; due = false; if (!b || !live()) { spin(4); return false; } const s = a.createBufferSource(), g = a.createGain(), me = cur = { s, g, name }; s.buffer = b; s.connect(g).connect(B.mus); s.start(); s.onended = () => { if (cur !== me) return; cur = null; spin(6); }; return true; }

  // ---------- the surroundings: one long loop, the next one fades in ----------
  let amb = null, wantAmb = "", isAmb = "", ano = 0;
  async function around(name) {
    wantAmb = name || ""; if (isAmb === wantAmb || (wantAmb && (!o.on() || !a))) return; isAmb = wantAmb; const id = ++ano; if (amb) { const x = amb; amb = null; x.g.gain.setTargetAtTime(0, a.currentTime, 0.6); x.s.stop(a.currentTime + 3); } if (!isAmb) return;
    await load(); const b = await bytes(`amb-${isAmb}.mp3`).then((x) => decode(x, 2)).catch(() => null); if (id !== ano) return; if (!b || !len) { isAmb = ""; return; }
    const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.loop = true; s.loopStart = HEAD; s.loopEnd = HEAD + (len["amb-" + name] || b.duration - 0.5); g.gain.value = 0; g.gain.setTargetAtTime(1, a.currentTime, 0.9); s.connect(g).connect(B.amb); s.start(0, HEAD + Math.random() * 5); amb = { s, g };
  }
  return { play, hold, quiet, radio, jingle, around, live, load: () => { if (o.on()) load(); }, get state() { return { ctx: a && a.state, fx: !!fx, shift, loops: Object.keys(LOOPS), tune: cur && cur.name, due, list, amb: isAmb, desk: B, out, a }; } };
};
