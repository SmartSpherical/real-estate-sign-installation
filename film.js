/* Plays the pre-rendered installation films behind the page, scrubbed by scroll.
   Every frame is a finished picture (see tools/film). Between two frames the nearest picture is
   shifted along the real camera path, each part by its true depth, so scrolling glides while the
   screen only ever shows one sharp picture. Two pictures are never mixed: that looks like blur.
   Files: film/<hero|process>-<l|p>/000.webp ...  l = landscape, p = portrait; film/motion.json. */
(() => {
  "use strict";
  const VERSION = "3";                       // bump after re-rendering frames
  const COUNT = { hero: 299, process: 119 };
  const SIZE = { l: [1600, 900], p: [800, 1600] };
  const canvas = document.getElementById("scene");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lite = !!navigator.connection?.saveData || /(^|-)[23]g$/.test(navigator.connection?.effectiveType || "");
  const touch = matchMedia("(pointer: coarse)").matches;
  const [AHEAD, BEHIND] = touch ? [6, 3] : [12, 5];   // decoded frames kept either side of the playhead
  const NEARBY = touch ? 48 : Infinity;               // phones download the finest frames only around the playhead
  const phone = matchMedia("(max-width: 860px)");     // here the vignette is painted into the film: one less full-screen layer
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sc = window.SCROLL;
  const films = {};
  let shape = "", W = 0, H = 0, film = null, cur = 0, dir = 1, last = 0, raf = 0, drawn = "", announced = false, stride = 1, poster = true, moved = 0, rest = 0, motion = null;

  /* ---------------- painting ---------------- */
  const FRAGMENT = `
    precision highp float;
    uniform sampler2D pic; uniform vec2 size, half_; uniform float unit, shade, still;
    uniform vec3 c0, f0, r0, u0, l0, c1, f1, r1, u1, l1;   // camera now, camera of the picture: place, axes, (zoom, shift x, shift y)
    uniform float lean, lift, arm, hung, laser;            // where the post, arm, sign and laser level are (see motion.py)
    float hit(float t, float best) { return t > 0. && t < best ? t : best; }
    float box(vec2 p, vec2 a, vec2 b) { vec2 q = max(a - p, p - b); return length(max(q, 0.)); }   // distance outside a rectangle
    // near objects ease into the background over a hand's width, so no edge ever shows twice
    float near(float t, float s, float gap) { return s > 0. && s < t ? 1. / mix(1. / t, 1. / s, 1. - smoothstep(0., .2, gap)) : t; }
    void main() {
      vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), g = (px - size * .5) / unit;
      if (still < .5) {
        vec3 d = f0 + r0 * ((g.x + l0.y) / l0.x) + u0 * ((l0.z - g.y) / l0.x);
        float t = 90., s; vec3 p;
        t = hit(-c0.z / d.z, t);                                                         // lawn
        s = (24. - c0.y) / d.y; t = hit(s, t);                                           // fence and trees
        s = (12.4 - c0.y) / d.y; p = c0 + d * s; if (p.x > -8.5 && p.x < 7.6 && p.z < 3.64) t = hit(s, t);
        s = (11. - c0.y) / d.y; p = c0 + d * s; if (p.x > -3.5 && p.x < 9. && p.z > 3.4 && p.z < 6.9) t = hit(s, t);
        if (lift < 5.) {
          s = -c0.y / d.y; p = c0 + d * s; p.z -= lift; p.x += p.z * lean;
          float gap = box(p.xz, vec2(-.07, -.9), vec2(.07, 1.97));
          if (arm < 5.) gap = min(gap, box(p.xz, vec2(arm, 1.64), vec2(arm + 1.24, 1.77)));
          if (hung > .5) gap = min(gap, box(p.xz, vec2(0., .78), vec2(1.13, 1.7)));
          if (hung > 1.5) gap = min(gap, box(p.xz, vec2(-.14, .84), vec2(.14, 1.23)));
          t = near(t, s, gap);
        }
        if (laser < 5.) { s = (-.72 - c0.y) / d.y; p = c0 + d * s; p.z -= laser; t = near(t, s, box(p.xz, vec2(-1.45 - max(0., .9 - p.z) * .3, 0.), vec2(-1.25 + max(0., .9 - p.z) * .3, 1.24))); }
        vec3 v = c0 + d * t - c1; float z = dot(v, f1);
        g = vec2(dot(v, r1) / z * l1.x - l1.y, l1.z - dot(v, u1) / z * l1.x);
      }
      vec3 c = texture2D(pic, clamp(g / half_ * .5 + .5, .001, .999)).rgb;
      vec2 q = (px - size * vec2(.5, .35)) / (size * vec2(1.2, .8));                     // same shape as .vignette in styles.css
      c = mix(c, vec3(.012, .02, .039), shade * .6 * clamp((length(q) - .45) / .45, 0., 1.));
      gl_FragColor = vec4(c, 1.);
    }`;
  let gl = null, at = null, ctx = null, held = null, heldSize = "";
  function startGL() {
    const opt = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" };
    gl = canvas.getContext("webgl", opt); if (!gl) return false;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }")); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog); at = new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(prog, k)) });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    held = null; heldSize = "";
    return true;
  }
  const N = 14;                              // numbers per frame in motion.json: camera xyz, target xyz, lens mm, shift xy, then the five below
  const PARTS = ["lean", "lift", "arm", "hung", "laser"];
  function camera(row, slot) {
    const [x, y, z, a, b, c, lens, sx, sy] = row;
    let f = [a - x, b - y, c - z], m = Math.hypot(...f); f = f.map((v) => v / m);
    m = Math.hypot(f[0], f[1]); const r = [f[1] / m, -f[0] / m, 0], u = [r[1] * f[2], -r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    gl.uniform3f(at["c" + slot], x, y, z); gl.uniform3f(at["f" + slot], ...f); gl.uniform3f(at["r" + slot], ...r); gl.uniform3f(at["u" + slot], ...u); gl.uniform3f(at["l" + slot], lens / 36, sx, sy);
  }
  function paint(b, i, pos) {
    const s = Math.max(W / b.width, H / b.height);
    if (ctx) { ctx.drawImage(b, (W - b.width * s) / 2, (H - b.height * s) / 2, b.width * s, b.height * s); return; }
    if (held !== b) {
      const z = b.width + "x" + b.height;
      if (z === heldSize) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGB, gl.UNSIGNED_BYTE, b); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, b);
      held = b; heldSize = z;
    }
    const long = Math.max(b.width, b.height), rows = motion?.[`${film.name}-${shape}`], moving = rows && Math.abs(pos - i) > 0.004;
    gl.uniform2f(at.size, W, H); gl.uniform2f(at.half_, b.width / long / 2, b.height / long / 2); gl.uniform1f(at.unit, s * long);
    gl.uniform1f(at.shade, phone.matches ? 1 : 0); gl.uniform1f(at.still, moving ? 0 : 1);
    if (moving) {
      const row = (k) => rows.slice(k * N, k * N + N), k = clamp(Math.floor(pos), 0, film.n - 2), a = row(k), c = row(k + 1), t = pos - k, own = row(i);
      camera(a.map((v, j) => v + (c[j] - v) * t), 0); camera(own, 1); PARTS.forEach((n, j) => gl.uniform1f(at[n], own[9 + j]));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------------- loading ---------------- */
  class Film {
    constructor(name, shape) {
      this.name = name; this.n = COUNT[name]; this.dir = `film/${name}-${shape}/`;
      this.blobs = new Array(this.n); this.bmp = new Map(); this.decoding = new Set(); this.tries = {}; this.stopped = false; this.asked = new Set(); this.lanes = 0; this.max = 0;
      // coarse to fine: the whole film is scrubbable after an eighth of the download
      const seen = new Set(); this.levels = [];
      for (const step of lite ? [8, 4] : [8, 4, 2, 1]) { const l = []; for (let i = 0; i < this.n; i++) if ((i % step === 0 || i === this.n - 1) && !seen.has(i)) { seen.add(i); l.push(i); } this.levels.push(l); }
    }
    start(lanes = 6) { this.max = Math.max(this.max, lanes); this.pump(); }
    pump() { while (this.lanes < this.max && !this.stopped) { const i = this.next(); if (i < 0) break; this.lane(i); } }
    // within each pass, whatever is closest to the playhead comes first
    next() {
      const here = film === this ? cur : 0;
      for (const [k, level] of this.levels.entries()) {
        let best = -1, cost = k === 3 ? NEARBY : Infinity;
        for (const i of level) { if (this.asked.has(i)) continue; const d = (i - here) * dir, c = d < 0 ? -d * 2 : d; if (c < cost) { cost = c; best = i; } }
        if (best >= 0) return best;
      }
      return -1;
    }
    async lane(i) {
      this.lanes++; this.asked.add(i);
      try {
        const r = await fetch(`${this.dir}${String(i).padStart(3, "0")}.webp?v=${VERSION}`);
        if (!r.ok) throw new Error(r.status);
        const b = await r.blob(); if (this.stopped) return;
        this.blobs[i] = b; if (film === this) wake();
      } catch { if ((this.tries[i] = (this.tries[i] || 0) + 1) < 4) { await new Promise((r) => setTimeout(r, 600 * this.tries[i])); this.asked.delete(i); } }
      finally { this.lanes--; this.pump(); }
    }
    // keep a small moving window decoded; everything else stays compressed
    // (when scrolling fast it reaches further, using every 2nd or 4th frame)
    window(at) {
      const lo = Math.floor(at) - (dir > 0 ? BEHIND : AHEAD) * stride, hi = Math.ceil(at) + (dir > 0 ? AHEAD : BEHIND) * stride, keep = this.near(at);
      for (const [i, b] of this.bmp) if ((i < lo || i > hi) && this.bmp.size > 3 && i !== keep) { b.close?.(); this.bmp.delete(i); }
      const want = [];
      for (let i = Math.max(0, lo); i <= Math.min(this.n - 1, hi); i++) if (i % stride === 0 && this.blobs[i] && !this.bmp.has(i) && !this.decoding.has(i)) want.push(i);
      want.sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
      if (!want.length && !this.bmp.size && !this.decoding.size) { const i = this.nearIn(at, (k) => this.blobs[k]); if (i >= 0) want.push(i); }
      for (const i of want) {
        if (this.decoding.size >= 4) break;
        this.decoding.add(i);
        createImageBitmap(this.blobs[i]).then((b) => { this.stopped ? b.close() : this.bmp.set(i, b); }, () => { this.blobs[i] = undefined; })
          .finally(() => { this.decoding.delete(i); wake(); });
      }
      this.pump();
    }
    nearIn(at, has) { const c = Math.round(at); for (let d = 0; d < this.n; d++) { if (has(c - d)) return c - d; if (has(c + d)) return c + d; } return -1; }
    near(at) { return this.nearIn(at, (k) => this.bmp.has(k)); }
    free() { for (const b of this.bmp.values()) b.close?.(); this.bmp.clear(); held = null; }
    stop() { this.stopped = true; this.free(); }
  }

  /* ---------------- playing ---------------- */
  function resize(force) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const next = w / h < 0.85 ? "p" : "l";
    if (next !== shape) { shape = next; for (const k in films) { films[k].stop(); delete films[k]; } film = null; showPoster(true); }
    // never many more pixels than the frames contain
    const src = SIZE[shape], k = Math.min(devicePixelRatio || 1, 2, 1.25 / Math.max(w / src[0], h / src[1]));
    const nw = Math.round(w * k), nh = Math.round(h * k);
    if (force || nw !== W || nh !== H) { W = canvas.width = nw; H = canvas.height = nh; gl?.viewport(0, 0, W, H); if (ctx) ctx.imageSmoothingQuality = "high"; drawn = ""; if (film) draw(); wake(); }
  }
  function showPoster(on) { if (poster !== on) { poster = on; canvas.style.backgroundImage = on ? "" : "none"; } }   // once hidden, its layer is freed
  const get = (name) => (films[name] ||= new Film(name, shape));
  function draw() {
    const i = film.near(cur); if (i < 0 || gl?.isContextLost()) return;
    // a picture further off than this (still downloading) is only shifted part of the way
    const pos = clamp(cur, i - 2.5, i + 2.5), key = `${film.name}${i}@${pos.toFixed(3)}${motion ? "m" : ""}`;
    if (key !== drawn) { paint(film.bmp.get(i), i, pos); drawn = key; showPoster(false); }
    if (!announced) { announced = true; dispatchEvent(new Event("film-ready")); setTimeout(() => get("process").start(2), 6000); }
  }
  function tick(now) {
    raf = 0;
    const name = sc.processVisible ? "process" : "hero", next = get(name);
    // follow the scroll exactly while it moves, then settle on a whole frame: an untouched picture is the sharpest
    const exact = (name === "hero" ? sc.hero : sc.process) * (next.n - 1), target = now - moved > 140 ? Math.round(exact) : exact;
    if (next !== film) { film?.free(); film = next; cur = target; film.start(); drawn = ""; }
    if (!sc.anyVisible && announced) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60, gap = target - cur; last = now;
    if (gap) dir = Math.sign(gap);
    stride = Math.abs(gap) > 24 ? 4 : Math.abs(gap) > 10 ? 2 : 1;
    cur = reduced || Math.abs(gap) < 0.004 ? target : cur + gap * (1 - Math.exp(-dt * 14));
    film.window(cur); draw();
    if (cur !== target) wake(); else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  if (!startGL()) { gl = null; ctx = canvas.getContext("2d", { alpha: false }); if (!ctx) return; }   // no WebGL: whole frames only
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); showPoster(true); });
  canvas.addEventListener("webglcontextrestored", () => { startGL(); gl.viewport(0, 0, W, H); drawn = ""; wake(); });
  fetch(`film/motion.json?v=${VERSION}`).then((r) => (r.ok ? r.json() : null)).then((m) => { motion = m; wake(); }, () => {});
  // the canvas is sized in lvh, so a phone's address bar sliding away never resizes it
  new ResizeObserver(() => resize()).observe(canvas);
  addEventListener("site-scroll", () => { moved = performance.now(); clearTimeout(rest); rest = setTimeout(wake, 160); wake(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { drawn = ""; wake(); } });
  resize(true); get("hero").start(); wake();
})();
