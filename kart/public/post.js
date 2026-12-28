// What happens to the picture after it is drawn: it is drawn in high range (light may be brighter than white), then come soft shade in corners and under
// things (ao), glow around bright things (bloom), rays of the sun, blur when it goes fast, and the look of the colours. Everything can be switched by level.
window.KartPost = function (T, gl) {
  "use strict";
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new T.BufferGeometry(); tri.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new T.Mesh(tri), stage = new T.Scene(); quad.frustumCulled = false; stage.add(quad);
  const VERT = "varying vec2 q; void main(){ q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
  const pass = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: "varying vec2 q;\n" + f, depthTest: false, depthWrite: false, toneMapped: false });
  const tx = () => ({ value: null }), v2 = () => ({ value: new T.Vector2() });

  const down = pass({ t: tx(), px: v2(), first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 g(float x, float y){ vec3 c = min(texture2D(t, q + vec2(x, y) * px).rgb, vec3(40.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.15, 2.6, l); c /= 1. + .12 * l; } return c; }
    void main(){ vec3 c = g(0., 0.) * .125; c += (g(-2., -2.) + g(2., -2.) + g(-2., 2.) + g(2., 2.)) * .03125; c += (g(0., -2.) + g(-2., 0.) + g(2., 0.) + g(0., 2.)) * .0625; c += (g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) * .125; gl_FragColor = vec4(c, 1.); }`);
  const up = pass({ t: tx(), b: tx(), px: v2() }, `uniform sampler2D t, b; uniform vec2 px; vec3 g(float x, float y){ return texture2D(t, q + vec2(x, y) * px).rgb; }
    void main(){ vec3 c = g(0., 0.) * 4. + (g(-1., 0.) + g(1., 0.) + g(0., -1.) + g(0., 1.)) * 2. + g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.); gl_FragColor = vec4(texture2D(b, q).rgb + c / 16. * .82, 1.); }`);
  const DEPTH = "uniform sampler2D d; uniform vec4 lens; float far(vec2 p){ float z = texture2D(d, p).x; return lens.x * lens.y / (lens.y - z * (lens.y - lens.x)); } vec3 at(vec2 p){ float z = far(p); return vec3((p * 2. - 1.) * lens.zw * z, -z); }\n";
  const ao = pass({ d: tx(), lens: { value: new T.Vector4() }, px: v2() }, DEPTH + `uniform vec2 px; float r(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main(){ vec2 q0 = q + px * .5; vec3 p = at(q0); float z = -p.z; if (z > 150.) { gl_FragColor = vec4(1.); return; }
      vec3 a = at(q0 + vec2(px.x, 0.)) - p, b = p - at(q0 - vec2(px.x, 0.)), c = at(q0 + vec2(0., px.y)) - p, e = p - at(q0 - vec2(0., px.y)); vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
      float R = 1.5, s = R / (z * lens.w) * .5, o = 0., t = r(gl_FragCoord.xy) * 6.2832; s = s / (1. + s * 5.); for (int i = 0; i < 12; i++) { float f = (float(i) + .5) / 12., k = t + float(i) * 2.39996; vec2 u = q0 + vec2(cos(k), sin(k) * lens.z / lens.w) * s * f; vec3 v = at(u) - p; float l = dot(v, v); o += max(0., dot(v, n) - .05 - .009 * z) / (l + .08) * smoothstep(R * R * 1.6, 0., l); }
      o = clamp(1. - o * .3, 0., 1.); gl_FragColor = vec4(mix(o, 1., smoothstep(80., 150., z)), z / 400., 0., 1.); }`);
  const blur = pass({ t: tx(), px: v2() }, `uniform sampler2D t; uniform vec2 px; void main(){ vec2 c = texture2D(t, q).xy; float s = 0., w = 0.; for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 a = texture2D(t, q + vec2(float(x), float(y)) * px).xy; float k = max(0., 1. - abs(a.y - c.y) * 400. / (.15 + c.y * 16.)) + .0001; s += a.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0., 1.); }`);
  const rays = pass({ t: tx(), d: tx(), sun: v2(), asp: { value: 1.6 } }, `uniform sampler2D t, d; uniform vec2 sun; uniform float asp; void main(){ vec2 s = (sun - q) / 26. * .85, p = q; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); p += s * j; vec3 c = vec3(0.); float w = 1.; for (int i = 0; i < 26; i++) { vec2 u = clamp(p, .001, .999); float sky = step(.99999, texture2D(d, u).x); vec2 g = (u - sun) * vec2(asp, 1.); c += min(texture2D(t, u).rgb, vec3(6.)) * sky * smoothstep(.75, .0, length(g)) * w; w *= .955; p += s; } gl_FragColor = vec4(c / 26., 1.); }`);
  const last = pass({ t: tx(), b: tx(), a: tx(), r: tx(), on: { value: new T.Vector4() }, ex: { value: 1 }, sat: { value: 1.08 }, con: { value: 1.06 }, tint: { value: new T.Color(1, 1, 1) }, vig: { value: 0.28 }, rush: { value: 0 }, time: { value: 0 }, sharp: v2() }, `uniform sampler2D t, b, a, r; uniform vec4 on; uniform float ex, sat, con, vig, rush, time; uniform vec3 tint; uniform vec2 sharp;
    vec3 neutral(vec3 c){ const float S = .8 - .04, D = .15; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < S) return c; float d = 1. - S, n = 1. - d * d / (p + d - S); c *= n / p; float g = 1. - 1. / (D * (p - n) + 1.); return mix(c, vec3(n), g); }
    vec3 pic(vec2 p){ return min(texture2D(t, p).rgb, vec3(60.)); }
    void main(){ vec2 m = q - .5; float l = dot(m, m); vec3 c = pic(q);
      if (rush > .01) { float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), k = rush * smoothstep(.06, .5, l) * .07; vec3 s = c; for (int i = 1; i < 9; i++) s += pic(.5 + m * (1. - k * (float(i) + j) / 9.)); c = s / 9.; }
      else if (sharp.x > 0.) { vec3 n = pic(q + vec2(sharp.x, 0.)) + pic(q - vec2(sharp.x, 0.)) + pic(q + vec2(0., sharp.y)) + pic(q - vec2(0., sharp.y)); c = max(vec3(0.), c + clamp(c - n * .25, -.12, .12) * .5); }
      if (on.x > .5) { float o = texture2D(a, q).x; c *= mix(mix(vec3(.36, .33, .52), vec3(1.), o), vec3(1.), .12 + .5 * smoothstep(.6, 2., max(c.r, max(c.g, c.b)))); }
      if (on.y > 0.) c += texture2D(b, q).rgb * on.y; if (on.z > 0.) c += texture2D(r, q).rgb * on.z;
      c *= ex * tint; c = neutral(c); c = clamp(c, 0., 1.); c = mix(c, vec3(1.055) * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)) * 1.;
      float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y), c, sat); c = mix(vec3(.5), c, con); c *= 1. - vig * smoothstep(.12, .62, l); c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`);

  let W = 0, H = 0, main = null, half = null, half2 = null, ray = null, mips = [], ups = [], samples = -1; const V = { ao: false, bloom: 0, rays: 0, samples: 4 };
  const rt = (w, h, o) => new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: T.HalfFloatType, depthBuffer: false, ...o });
  function free() { for (const x of [main, half, half2, ray, ...mips, ...ups]) if (x) { if (x.depthTexture) x.depthTexture.dispose(); x.dispose(); } main = half = half2 = ray = null; mips = []; ups = []; }
  function size(w, h) { // in real pixels
    w = Math.floor(w); h = Math.floor(h); if (w === W && h === H && samples === V.samples && main && !!half === V.ao && !!ray === V.rays > 0) return; free(); W = w; H = h; samples = V.samples; main = rt(w, h, { depthBuffer: true, samples: V.samples, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) });
    if (V.ao) { half = rt(w >> 1, h >> 1); half2 = rt(w >> 1, h >> 1); } if (V.rays) ray = rt(w >> 2, h >> 2); if (V.bloom) { let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && Math.min(a, b) > 4; i++, a >>= 1, b >>= 1) { mips.push(rt(a, b)); ups.push(rt(a, b)); } }
  }
  function run(mat, to) { quad.material = mat; gl.setRenderTarget(to); gl.render(stage, cam); }
  // draw the scene and what follows. s: { sun: [x, y, how much it is in view], rush, exposure, look }
  function render(scene, view, s) {
    gl.setRenderTarget(main); gl.clear(); gl.render(scene, view); const auto = gl.autoClear; gl.autoClear = false; const u = last.uniforms, tan = Math.tan(view.fov * Math.PI / 360), lens = [view.near, view.far, tan * view.aspect, tan];
    if (half) { ao.uniforms.d.value = main.depthTexture; ao.uniforms.lens.value.set(...lens); ao.uniforms.px.value.set(1 / W, 1 / H); run(ao, half2); blur.uniforms.t.value = half2.texture; blur.uniforms.px.value.set(2 / W, 2 / H); run(blur, half); }
    if (mips.length) { let src = main.texture, w = W, h = H; mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / w, 1 / h); down.uniforms.first.value = i ? 0 : 1; run(down, m); src = m.texture; w = m.width; h = m.height; }); let low = mips[mips.length - 1]; for (let i = mips.length - 2; i >= 0; i--) { up.uniforms.t.value = low.texture; up.uniforms.b.value = mips[i].texture; up.uniforms.px.value.set(1 / low.width, 1 / low.height); run(up, ups[i]); low = ups[i]; } u.b.value = low.texture; }
    const sun = s.sun || [0, 0, 0], beam = ray && sun[2] > 0.02 ? sun[2] : 0; if (beam) { rays.uniforms.t.value = main.texture; rays.uniforms.d.value = main.depthTexture; rays.uniforms.sun.value.set(sun[0], sun[1]); rays.uniforms.asp.value = W / H; run(rays, ray); u.r.value = ray.texture; }
    u.t.value = main.texture; u.a.value = half ? half.texture : null; u.on.value.set(half ? 1 : 0, mips.length ? V.bloom : 0, beam * V.rays, 0); u.ex.value = s.exposure; const k = s.look || {}; u.sat.value = k.sat || 1.08; u.con.value = k.con || 1.06; u.vig.value = k.vig === undefined ? 0.28 : k.vig; u.tint.value.set(k.tint || "#ffffff"); u.rush.value = s.rush || 0; u.time.value = (u.time.value + 1.37) % 100; u.sharp.value.set(1 / W, 1 / H); run(last, null); gl.autoClear = auto;
  }
  return { V, size, render, free, get target() { return main; } };
};
