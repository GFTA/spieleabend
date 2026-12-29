// Cuts the sounds of a game out of recordings, for shared/audio.js. A game has tools/sounds.js with its list and calls build() at the end:
//   node <game>/tools/sounds.js <folder with the recordings> <ffmpeg> [fx|amb|mus]
// Nothing here is synthesised: every sound is one or more recordings, trimmed, pitched, layered. Results in <game>/public/sound: fx.mp3 + fx.json
// (short sounds and loops one after the other), amb-*.mp3, mus-*.mp3, music.json (length of the loops), and the version FILES in public/sound.js.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process"), [,, RAW, F = "ffmpeg", only = ""] = process.argv, SR = 44100;
const run = (a, input) => execFileSync(F, ["-v", "error", "-y", ...a], { input, maxBuffer: 1 << 30 }), cache = new Map(), at = (t) => Math.round(t * SR);
function load(f) { if (!cache.has(f)) { const b = run(["-i", path.join(RAW, f), "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"]); cache.set(f, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); } return cache.get(f); }

class Snd {
  constructor(d) { this.d = d; }
  static of(f, a = 0, b) { const x = load(f); return new Snd(x.slice(at(a), b === undefined ? x.length : at(b))); }
  get len() { return this.d.length / SR; }
  // faster and higher (r > 1), slower and lower; r2: glides there
  pitch(r, r2 = r) { const o = [], n = this.d.length; let p = 0; while (p < n - 2) { const i = Math.floor(p), f = p - i; o.push(this.d[i] * (1 - f) + this.d[i + 1] * f); p += r + (r2 - r) * (p / n); } this.d = Float32Array.from(o); return this; }
  gain(g) { this.d = this.d.map((v) => v * g); return this; }
  fade(a = 0.004, b = 0.06) { const n = this.d.length, i1 = at(a), i2 = at(b); for (let i = 0; i < n; i++) { let g = 1; if (i < i1) g = i / i1; if (i > n - i2) g *= ((n - i) / i2) ** 1.5; this.d[i] *= g; } return this; }
  // cut where it begins: everything before the first moment louder than -db under the peak
  start(db = 30, keep = 0.003) { let pk = 0; for (const v of this.d) pk = Math.max(pk, Math.abs(v)); const t = pk * 10 ** (-db / 20); let i = 0; while (i < this.d.length && Math.abs(this.d[i]) < t) i++; this.d = this.d.slice(Math.max(0, i - at(keep))); return this; }
  biquad(type, fr, q = 0.7) { const w = 2 * Math.PI * fr / SR, c = Math.cos(w), s = Math.sin(w) / (2 * q), a0 = 1 + s, b = type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2]; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < this.d.length; i++) { const x = this.d[i], y = (b[0] * x + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - s) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; this.d[i] = y; } return this; }
  lp(f, q) { return this.biquad("lp", f, q); }
  hp(f, q) { return this.biquad("hp", f, q); }
  // as loud as asked: the loudest 60 ms at `db`, tops rounded off
  loud(db = -15) { const w = at(0.06); let m = 1e-9; for (let i = 0; i < this.d.length; i += w >> 1) { let e = 0, n = 0; for (let j = i; j < Math.min(this.d.length, i + w); j++, n++) e += this.d[j] ** 2; m = Math.max(m, Math.sqrt(e / Math.max(n, w / 4))); } const g = 10 ** (db / 20) / m; this.d = this.d.map((v) => { const x = v * g; return Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((Math.abs(x) - 0.7) / 0.27)); }); return this; }
  // quiet parts louder (r < 1); tame: single crackles no higher than k times the rest
  comp(r = 0.6, w = 0.012) { const n = at(w), e = new Float32Array(this.d.length); let v = 0, m = 0; for (let i = 0; i < e.length; i++) { v += (this.d[i] ** 2 - v) / n; e[i] = Math.sqrt(v); m = Math.max(m, e[i]); } for (let i = 0; i < e.length; i++) { const q = Math.max(e[Math.min(e.length - 1, i + n)], m * 0.004) / m; this.d[i] *= q ** (r - 1); } return this; }
  tame(k = 4) { const n = at(0.4); let v = 0; for (let i = 0; i < Math.min(n, this.d.length); i++) v += this.d[i] ** 2 / n; for (let i = 0; i < this.d.length; i++) { const l = Math.sqrt(v) * k, x = this.d[i], y = l * Math.tanh(x / l); v += (y * y - v) / n; this.d[i] = y; } return this; }
  to(t) { this.d = this.d.slice(0, at(t)); return this; }
  // a piece of about `l` seconds that joins with itself: the best fitting length nearby, ends blended over x
  loop(a, l, x = 0.08) { const s = at(a), n0 = at(l), X = at(x), W = Math.min(X, 4000), sp = Math.min(at(0.12), n0 >> 2); let best = -9, n = n0; for (let k = n0 - sp; k <= n0 + sp; k++) { if (s + k + X >= this.d.length) break; let c = 0, e1 = 1e-9, e2 = 1e-9; for (let i = 0; i < W; i += 7) { const p = this.d[s + i], q = this.d[s + k + i]; c += p * q; e1 += p * p; e2 += q * q; } const v = c / Math.sqrt(e1 * e2); if (v > best) { best = v; n = k; } } if (s + n + X > this.d.length) throw new Error("recording too short for this loop"); const o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = this.d[s + i]; if (i < X) { const f = i / X, g = best > 0.5 ? 1 - f : Math.sqrt(1 - f), h = best > 0.5 ? f : Math.sqrt(f); o[i] = p * h + this.d[s + n + i] * g; } else o[i] = p; } this.d = o; this.isLoop = true; return this; }
}
// several on top of each other: [sound, from second, how loud]
function mix(...l) { const n = Math.max(...l.map(([s, t]) => s.d.length + at(t || 0))), o = new Float32Array(n); for (const [s, t = 0, g = 1] of l) { const k = at(t); for (let i = 0; i < s.d.length; i++) o[k + i] += s.d[i] * g; } return new Snd(o); }

const pcm = (d) => Buffer.from(d.buffer, d.byteOffset, d.byteLength), kb = (f) => Math.round(fs.statSync(f).size / 1024) + " KB";
const lufs = (f, a = []) => { const r = spawnSync(F, ["-hide_banner", ...a, "-i", f, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 }).stderr; return +/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(r.replace(/\n/g, " "))[1]; };
// dir: the game's folder. FX: { name: () => Snd }. AMB: { name: { l: seconds, db: loudness, of: [[file, from, dB more or less]], hp, lp } }. MUS: { name: [file, from second, seconds or 0 = all, fade out] }
function build({ dir, FX, AMB = {}, MUS = {} }) {
  const OUT = path.join(dir, "public", "sound"); fs.mkdirSync(OUT, { recursive: true });
  if (!only || only === "fx") { // one after the other with silence between. First a click: where is 0? Loops are written longer than they are, so where exactly the decoder begins does not matter
    const parts = [], map = {}; let t = at(0.5); const click = new Float32Array(at(0.5)); click[at(0.1)] = 0.9; click[at(0.1) + 1] = -0.9; parts.push(click);
    for (const [k, f] of Object.entries(FX)) { const s = f(); if (s.d.some((v) => v !== v)) throw new Error(k + " is broken"); if (s.isLoop) { const n = s.d.length, e = at(0.12), o = new Float32Array(n + 2 * e); for (let i = 0; i < o.length; i++) o[i] = s.d[(i - e + n * 2) % n]; map[k] = [+((t + e) / SR).toFixed(5), +(n / SR).toFixed(5), 1]; parts.push(o); t += o.length; } else { map[k] = [+(t / SR).toFixed(5), +s.len.toFixed(3)]; parts.push(s.d); t += s.d.length; } const g = new Float32Array(at(0.12)); parts.push(g); t += g.length; }
    const all = new Float32Array(parts.reduce((x, p) => x + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } const f = path.join(OUT, "fx.mp3");
    run(["-f", "f32le", "-ar", String(SR), "-ac", "1", "-i", "-", "-b:a", "112k", "-ac", "1", f], pcm(all)); fs.writeFileSync(path.join(OUT, "fx.json"), JSON.stringify({ click: 0.1, at: map })); console.log(Object.keys(map).length, "sounds,", (t / SR).toFixed(0), "s,", kb(f));
  }
  if (!only || only === "amb") {
    const map = {};
    for (const [k, m] of Object.entries(AMB)) { // blended into itself over 2 seconds, then once more its beginning
      const x = 2, l = m.l, f = path.join(OUT, `amb-${k}.mp3`), a = [], g = []; m.of.forEach(([src, from, db = 0], i) => { const s = path.join(RAW, src), v = m.db + db - lufs(s, ["-ss", String(from), "-t", String(l)]); a.push("-ss", String(from), "-t", String(l + x), "-i", s); g.push(`[${i}:a]aresample=${SR},aformat=channel_layouts=stereo,volume=${v.toFixed(1)}dB[s${i}]`); });
      run([...a, "-filter_complex", `${g.join(";")};${m.of.map((_, i) => `[s${i}]`).join("")}amix=inputs=${m.of.length}:normalize=0,asplit=2[p][q];[p]atrim=${l}:${l + x},asetpts=N/SR/TB,afade=t=out:d=${x}:curve=qsin[t];[q]atrim=0:${l},asetpts=N/SR/TB,afade=t=in:d=${x}:curve=qsin[h];[h][t]amix=inputs=2:normalize=0:duration=first,asplit=2[m1][m2];[m2]atrim=0:0.6[e];[m1][e]concat=n=2:v=0:a=1,highpass=f=${m.hp || 60}${m.lp ? `,lowpass=f=${m.lp}` : ""}`, "-ar", "32000", "-b:a", "72k", f]);
      // where the loop really meets its own beginning, to the sample
      const b = run(["-i", f, "-ac", "1", "-f", "f32le", "-"]), y = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), sr = 32000, p = Math.round(0.15 * sr), e = Math.round((0.15 + l) * sr); let best = -9, off = 0; for (let d = -900; d <= 900; d++) { let c = 0, u = 1e-9, w = 1e-9; for (let i = 0; i < 5000; i++) { const n = y[p + i], q = y[e + i + d] || 0; c += n * q; u += n * n; w += q * q; } const q = c / Math.sqrt(u * w); if (q > best) { best = q; off = d; } }
      map["amb-" + k] = +((e + off - p) / sr).toFixed(6); console.log("amb", k, l + " s", kb(f), best < 0.6 ? "DOES NOT JOIN " + best.toFixed(2) : "");
    }
    fs.writeFileSync(path.join(OUT, "music.json"), JSON.stringify(map));
  }
  if (!only || only === "mus") for (const [k, [src, from = 0, l = 0, fade = 3]] of Object.entries(MUS)) { // whole pieces, equally loud, they end by themselves or fade out
    const s = path.join(RAW, src), cut = l ? ["-t", String(l)] : [], out = path.join(OUT, `mus-${k}.mp3`), d = l || /Duration: (\d+):(\d+):([\d.]+)/.exec(spawnSync(F, ["-hide_banner", "-i", s], { encoding: "utf8" }).stderr).slice(1).reduce((x, y) => x * 60 + +y, 0) - from;
    run(["-ss", String(from), ...cut, "-i", s, "-af", `aformat=channel_layouts=stereo,volume=${(-18 - lufs(s, ["-ss", String(from), ...cut])).toFixed(1)}dB,alimiter=limit=0.95,afade=t=in:d=0.05,afade=t=out:st=${(d - fade).toFixed(2)}:d=${fade}`, "-ar", "32000", "-b:a", "80k", "-joint_stereo", "1", out]); console.log("mus", k, d.toFixed(0) + " s", kb(out));
  }
  // a new number in sound.js, so that nobody hears an old file with a new list
  const h = require("crypto").createHash("sha1"); for (const f of fs.readdirSync(OUT).sort()) if (/\.(mp3|json)$/.test(f)) h.update(f).update(fs.readFileSync(path.join(OUT, f)));
  const js = path.join(dir, "public", "sound.js"), v = h.digest("hex").slice(0, 8); fs.writeFileSync(js, fs.readFileSync(js, "utf8").replace(/const FILES = "\w+"/, `const FILES = "${v}"`)); console.log("version", v);
}
module.exports = { Snd, mix, build };
