/* Plays the pre-rendered installation films behind the page, scrubbed by scroll.
   Every frame is a finished picture (see tools/film), so a phone only has to
   draw one or two images per tick: no live 3D, no shaders, no layout reads.
   Files: film/<hero|process>-<l|p>/000.webp ...  l = landscape, p = portrait. */
(() => {
  "use strict";
  const VERSION = "2";                       // bump after re-rendering frames
  const COUNT = { hero: 299, process: 119 };
  const canvas = document.getElementById("scene"), ctx = canvas.getContext("2d", { alpha: false });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lite = !!navigator.connection?.saveData;
  const touch = matchMedia("(pointer: coarse)").matches;
  const [AHEAD, BEHIND] = touch ? [8, 3] : [14, 6];   // decoded frames kept either side of the playhead
  const phone = matchMedia("(max-width: 860px)");     // here the vignette is painted into the film: one less full-screen layer
  const sc = window.SCROLL;
  const films = {};
  let shape = "", W = 0, H = 0, film = null, cur = 0, dir = 1, last = 0, raf = 0, drawn = "", announced = false, stride = 1, shade = null, poster = true, moved = 0, rest = 0;

  class Film {
    constructor(name, shape) {
      this.name = name; this.n = COUNT[name]; this.dir = `film/${name}-${shape}/`;
      this.blobs = new Array(this.n); this.bmp = new Map(); this.decoding = new Set(); this.tries = {}; this.stopped = false;
      // coarse to fine: the whole film is scrubbable after an eighth of the download
      const seen = new Set([0, this.n - 1]);
      for (const step of lite ? [8, 4] : [8, 4, 2, 1]) for (let i = 0; i < this.n; i += step) seen.add(i);
      this.queue = [...seen];
    }
    start(lanes = 6) { if (this.started) return; this.started = true; for (let i = 0; i < lanes; i++) this.lane(); }
    async lane() {
      while (this.queue.length && !this.stopped) {
        const i = this.queue.shift();
        try {
          const r = await fetch(`${this.dir}${String(i).padStart(3, "0")}.webp?v=${VERSION}`);
          if (!r.ok) throw new Error(r.status);
          this.blobs[i] = await r.blob(); this.window(film === this ? cur : 0); wake();
        } catch { if ((this.tries[i] = (this.tries[i] || 0) + 1) < 3) { this.queue.push(i); await new Promise((r) => setTimeout(r, 600)); } }
      }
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
    }
    nearIn(at, has) { const c = Math.round(at); for (let d = 0; d < this.n; d++) { if (has(c - d)) return c - d; if (has(c + d)) return c + d; } return -1; }
    near(at) { return this.nearIn(at, (k) => this.bmp.has(k)); }
    free() { for (const b of this.bmp.values()) b.close?.(); this.bmp.clear(); }
    stop() { this.stopped = true; this.free(); }
  }

  function resize(force) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const next = w / h < 0.85 ? "p" : "l";
    if (next !== shape) { shape = next; for (const k in films) { films[k].stop(); delete films[k]; } film = null; poster = true; canvas.style.backgroundImage = ""; }
    // never more pixels than the frames contain
    const src = shape === "p" ? [640, 1280] : [1280, 720], k = Math.min(devicePixelRatio || 1, 2, 1.25 / Math.max(w / src[0], h / src[1]));
    const nw = Math.round(w * k), nh = Math.round(h * k);
    if (force || nw !== W || nh !== H) { W = canvas.width = nw; H = canvas.height = nh; ctx.imageSmoothingQuality = touch ? "medium" : "high"; shade = phone.matches ? vignette() : null; drawn = ""; if (film) draw(); wake(); }
  }
  const get = (name) => (films[name] ||= new Film(name, shape));
  function paint(b, alpha) {
    const s = Math.max(W / b.width, H / b.height), w = b.width * s, h = b.height * s;
    ctx.globalAlpha = alpha; ctx.drawImage(b, (W - w) / 2, (H - h) / 2, w, h);
  }
  // same shape as .vignette in styles.css
  function vignette() {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0.45, "rgba(3,5,10,0)"); g.addColorStop(0.9, "rgba(3,5,10,.6)");
    return g;
  }
  function finish() {
    if (!shade) return;
    const rx = W * 1.2, ry = H * 0.8, x = W * 0.5, y = H * 0.35;
    ctx.globalAlpha = 1; ctx.setTransform(rx, 0, 0, ry, x, y); ctx.fillStyle = shade;
    ctx.fillRect(-x / rx, -y / ry, W / rx, H / ry); ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function draw() {
    // blend the closest decoded frames on either side, so slow scrolling glides
    let lo = Math.floor(cur), hi = lo + 1;
    if (!film.bmp.has(lo) && film.bmp.has(lo - 1)) lo--;
    if (!film.bmp.has(hi) && film.bmp.has(hi + 1)) hi++;
    const f = (cur - lo) / (hi - lo), a = film.bmp.get(lo), b = film.bmp.get(hi);
    let key;
    if (a && b && f > 0.02 && f < 0.98) { key = `${film.name}${lo}-${hi}+${f.toFixed(2)}`; if (key !== drawn) { paint(a, 1); paint(b, f); finish(); } }
    else {
      const n = film.near(cur); if (n < 0) return;
      key = film.name + n; if (key !== drawn) { paint(film.bmp.get(n), 1); finish(); }
    }
    drawn = key;
    if (poster) { poster = false; canvas.style.backgroundImage = "none"; }   // the still is hidden now: free its layer
    if (!announced) { announced = true; dispatchEvent(new Event("film-ready")); setTimeout(() => get("process").start(2), 6000); }
  }
  function tick(now) {
    raf = 0;
    const name = sc.processVisible ? "process" : "hero", next = get(name);
    // follow the scroll exactly while it moves, then settle on a whole frame so the picture at rest is sharp
    const exact = (name === "hero" ? sc.hero : sc.process) * (next.n - 1), target = now - moved > 140 ? Math.round(exact) : exact;
    if (next !== film) { film?.free(); film = next; film.start(); cur = target; drawn = ""; }
    if (!sc.anyVisible && announced) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60, gap = target - cur; last = now;
    if (gap) dir = Math.sign(gap);
    stride = Math.abs(gap) > 24 ? 4 : Math.abs(gap) > 10 ? 2 : 1;
    cur = reduced || Math.abs(gap) < 0.02 ? target : cur + gap * (1 - Math.exp(-dt * 14));
    film.window(cur); draw();
    if (cur !== target) wake(); else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  // the canvas is sized in lvh, so a phone's address bar sliding away never resizes it
  new ResizeObserver(() => resize()).observe(canvas);
  addEventListener("site-scroll", () => { moved = performance.now(); clearTimeout(rest); rest = setTimeout(wake, 160); wake(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { drawn = ""; wake(); } });
  resize(true); get("hero").start(); wake();
})();
