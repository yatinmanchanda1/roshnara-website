// The opening scene: five daisy candles floating on moving water, the whole screen, lit one after another as the page scrolls.
// Two photographs from the same spot (all out, all lit) and a film of the lit one. Each candle uncovers its own
// part of the lit picture, so its wax, the water and the reflection light up with it. A ring runs over the water
// from every candle that catches, and from the visitor's own finger or pointer.
"use strict";
(function () {
  const root = document.getElementById("scene");
  if (!root) return;
  // the front page opens dark, straight on the water, while the rest is still loading
  if (location.pathname === "/") { document.documentElement.classList.add("front"); document.getElementById("top").classList.add("over"); }
  const cv = root.querySelector("canvas"), still = matchMedia("(prefers-reduced-motion: reduce)");

  // Two shots of the same bowl: a wide one for laptops and a tall one for phones.
  // wick: where each wick stands, as a share of the picture, in the order they light. petal: half the size of a flower.
  const SHOTS = {
    wide: { name: "daisies", ar: 16 / 9, wick: [[0.403, 0.558], [0.578, 0.412], [0.755, 0.321], [0.879, 0.497], [0.676, 0.673]], petal: [0.142, 0.125], shore: [0.16, 0.5], film: "/film/daisies.mp4" },
    tall: { name: "tall", ar: 9 / 16, wick: [[0.222, 0.625], [0.435, 0.486], [0.677, 0.392], [0.855, 0.548], [0.646, 0.735]], petal: [0.25, 0.095], shore: [0.32, 0.5], film: "/film/tall.mp4" },
  };
  const N = 5, FIRST = 0.05, STEP = 0.17; // the scroll position where candle 1 lights, and the gap to the next
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);

  const lit = new Array(N).fill(0), speed = new Array(N).fill(0); // 0 out, 1 burning
  const RINGS = 9, ring = new Float32Array(RINGS * 3).fill(99); // x, y, age: one for each candle, then four for the finger
  let shot = null, W = 0, H = 0, p = 0, cam = null, seen = false, ready = false, raf = 0, last = 0, words = [];

  const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const FRAG = `precision highp float;
uniform sampler2D off,on; uniform vec2 size; uniform vec4 box; uniform float lit[5]; uniform vec2 wick[5]; uniform vec2 petal,shore; uniform vec3 ring[9]; uniform float t,mean,ar,photo;
void main(){
  vec2 s=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y), at=(s-box.xy)/box.zw, uv=vec2(abs(at.x),at.y); // left of the picture the water goes on, mirrored
  // how much of the lit picture shows here: each candle owns the water around it, and its light spreads out from the wick
  float sway=0.; float sum=0.,show=0.,flash=0.,water=1.; vec3 warm=vec3(0.);
  for(int i=0;i<5;i++){
    vec2 d=(uv-wick[i])*vec2(ar,1.); float l=clamp(lit[i],0.,1.), r=length(d);
    float w=exp(-(d.x*d.x+d.y*d.y*.2)/(.006+.06*smoothstep(.34,.0,uv.y)))+1e-7/(.01+r*r); w*=w;
    float flick=1.+.05*sin(t*10.3+float(i)*2.1)+.035*sin(t*24.4+float(i)*5.3);
    sum+=w; show+=w*smoothstep(0.,.4,l*2.1-r); flash+=max(0.,lit[i]-1.)*exp(-r*r*14.);
    warm+=l*flick*exp(-r*r*9.)*vec3(1.,.52,.2);
    // on the photograph the flames lean and stretch by themselves, most at the tip
    float up=clamp(-d.y/.085,0.,1.2); sway+=up*up*smoothstep(.034,.012,abs(d.x))*smoothstep(1.2,1.,up)*step(d.y,0.)*(sin(t*3.1+float(i)*1.7)+.6*sin(t*7.3+float(i)*4.1));
    water*=smoothstep(.75,1.15,length((uv-wick[i]-vec2(0.,petal.y*.24))/petal));
  }
  show/=sum;
  // the water keeps moving before anything is lit
  vec2 m=vec2(sin(uv.y*85.+t*1.1+sin(uv.x*17.+t*.5)*2.),sin(uv.x*46.-t*.8+uv.y*60.))*vec2(.0022,.0014)*water*smoothstep(shore.x,shore.y,uv.y);
  float crest=0.;
  for(int i=0;i<9;i++){
    vec3 g=ring[i]; if(g.z>3.) continue;
    vec2 d=(at-g.xy)*vec2(ar,2.3); float q=length(d)+.004*sin(atan(d.y,d.x)*3.+g.z*2.), e=(q-.01-g.z*.15)/(.03+g.z*.022), f=exp(-e*e*.7)*exp(-g.z*1.3)*smoothstep(0.,.25,g.z);
    m+=normalize(d+1e-5)*sin(e*4.2)*f*vec2(.011/ar,.0085)*water*smoothstep(shore.x,shore.y,uv.y); crest+=f*water*smoothstep(shore.x,shore.y,uv.y)*max(0.,cos(e*4.2));
  }
  vec3 a=texture2D(off,uv+m).rgb*mix(.8,.95,mean); a+=a*warm*.42;
  vec3 b=texture2D(on,uv+m*mix(.45,.8,photo)+photo*vec2(sway*.0042/ar,0.)).rgb*(1.+flash*.7)+flash*vec3(.16,.08,.02);
  vec3 c=mix(a,b,show); c+=crest*(vec3(.012,.008,.004)+c*.42);
  // the far edge of the bowl sinks into the dark, and the water behind the words stays quiet
  vec2 v=s/size; c=mix(vec3(.075,.047,.027),c,smoothstep(.02,.3,uv.y));
  c*=1.-.62*smoothstep(.62,.0,v.x)*smoothstep(.95,.2,v.y)*step(1.,size.x/size.y);
  gl_FragColor=vec4(c,1.);
}`;

  const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  let gl = null, U = {}, tex = {}, film = null, fresh = false, rolling = false;

  function setup() {
    gl = cv.getContext("webgl", { alpha: false, antialias: false }); if (!gl) return false;
    const pr = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["off", "on", "size", "box", "lit", "wick", "t", "mean", "ar", "photo", "petal", "shore", "ring"]) U[n] = gl.getUniformLocation(pr, n);
    gl.uniform1i(U.off, 0); gl.uniform1i(U.on, 1);
    ["off", "on"].forEach((n, i) => {
      tex[n] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[n]);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    return true;
  }
  const put = (unit, src) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); };

  /** The film takes over from the lit photograph as soon as it plays. If a phone refuses to play it, the photograph stays. */
  function roll() {
    if (still.matches || !gl || !shot.film) return;
    if (!film) {
      const f = film = document.createElement("video"); f.muted = f.loop = f.playsInline = true; f.preload = "auto"; f.src = shot.film;
      if (f.requestVideoFrameCallback) { const next = () => { if (f !== film) return; fresh = true; f.requestVideoFrameCallback(next); }; f.requestVideoFrameCallback(next); }
    }
    film.play().catch(() => {});
  }
  /** Puts up the shot that suits this window, and swaps it when a phone or window is turned. */
  function pick() {
    const want = W / H < 0.8 ? SHOTS.tall : SHOTS.wide; if (want === shot) return;
    shot = want; ready = false; if (film) { film.pause(); film = null; }
    Promise.all(["off", "on"].map((k) => load(`/img/${want.name}-${k}.webp`))).then(([off, on]) => {
      if (shot !== want || root.classList.contains("flat")) return;
      if (!gl && !setup()) return flat();
      put(0, off); put(1, on); rolling = false; gl.uniform2fv(U.wick, want.wick.flat()); gl.uniform1f(U.ar, want.ar); gl.uniform2fv(U.petal, want.petal); gl.uniform2fv(U.shore, want.shore);
      cam = null; ready = true; root.classList.add("ready"); if (seen) roll(); wake();
    }).catch(flat);
  }

  function size() {
    const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; cam = null;
    if (W && H) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); pick(); }
  }

  /** Where the picture stands. It reaches both sides and the bottom of the screen, leaves its dark top for the words,
      and starts a little closer, on the first candles, then steps back until all five are in. */
  function view() {
    const back = still.matches ? 1 : ease(clamp(p / 0.85)), z = lerp(1.16, 1, back);
    if (shot === SHOTS.tall) {
      const w = Math.max(W, H * 0.45) * z, h = w / shot.ar;
      return { w, h, x: lerp(0, (W - w) / 2, back), y: Math.max(H - h, H * 0.36 - h * 0.33) };
    }
    const w = Math.max(W * 0.88, H * 1.2) * z, h = w / shot.ar;
    return { w, h, x: W - w * lerp(0.94, 1, back), y: H - h * lerp(0.97, 1, back) };
  }

  function draw(t) {
    const v = view();
    // the camera follows a moment behind the scroll, so it glides
    cam = cam && !still.matches ? { w: lerp(cam.w, v.w, 0.14), h: lerp(cam.h, v.h, 0.14), x: lerp(cam.x, v.x, 0.14), y: lerp(cam.y, v.y, 0.14) } : v;
    if (film && film.readyState > 1 && !film.paused && (fresh || !film.requestVideoFrameCallback)) { put(1, film); fresh = false; rolling = true; }
    const d = cv.width / W;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U.size, cv.width, cv.height); gl.uniform4f(U.box, cam.x * d, cam.y * d, cam.w * d, cam.h * d);
    gl.uniform1fv(U.lit, lit); gl.uniform3fv(U.ring, ring); gl.uniform1f(U.t, still.matches ? 0 : (t / 1000) % 1000); gl.uniform1f(U.mean, lit.reduce((a, b) => a + clamp(b), 0) / N);
    gl.uniform1f(U.photo, rolling || still.matches ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(t) {
    raf = 0; if (!seen || !ready || !W || !H) return; // no size while a candle's own page is open
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    const r = root.getBoundingClientRect(), run = r.height - innerHeight * 2; // over the last screen the light of the first banner spreads over the water
    root.style.setProperty("--c", still.matches ? 0 : clamp((-r.top - run) / innerHeight).toFixed(4));
    p = still.matches ? 1 : run > 0 ? clamp(-r.top / run) : 1;
    for (let i = 0; i < N; i++) {
      const was = lit[i], want = p >= FIRST + STEP * i || still.matches ? 1 : 0;
      // catching fire overshoots a little and settles; going out is quick and plain
      if (still.matches) lit[i] = want;
      else if (want) { speed[i] += ((1 - lit[i]) * 34 - speed[i] * 7.5) * dt; lit[i] = Math.max(0, lit[i] + speed[i] * dt); }
      else { speed[i] = 0; lit[i] = Math.max(0, lit[i] - dt * 2.6); }
      if (want && was < 0.02) ring.set([shot.wick[i][0], shot.wick[i][1] + shot.petal[1] * 0.24, 0], i * 3);
    }
    for (let i = 2; i < RINGS * 3; i += 3) ring[i] += dt;
    words.forEach((el, i) => { const l = clamp(lit[Math.min(N - 1, Math.floor(i * N / words.length))]); if (el._l !== l) { el._l = l; el.style.setProperty("--l", l.toFixed(3)); } });
    root.classList.toggle("begun", p > 0.02);
    root.classList.toggle("done", p >= FIRST + STEP * (N - 1) + 0.03);
    if (gl) draw(t);
    raf = requestAnimationFrame(tick);
  }
  // a finger or pointer drawn over the water leaves rings behind it
  let turn = 0, px = -99, py = -99;
  const stir = (e) => {
    if (!cam || still.matches || Math.hypot(e.clientX - px, e.clientY - py) < 46) return;
    px = e.clientX; py = e.clientY; const r = cv.getBoundingClientRect();
    ring.set([(px - r.left - cam.x) / cam.w, (py - r.top - cam.y) / cam.h, 0], (N + turn) * 3); turn = (turn + 1) % (RINGS - N);
  };
  root.addEventListener("pointerdown", stir, { passive: true }); root.addEventListener("pointermove", stir, { passive: true });
  const wake = () => { if (!raf && seen && ready) raf = requestAnimationFrame(tick); };

  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { if (ready) roll(); wake(); } else if (film) film.pause(); }).observe(root);
  let tm; addEventListener("resize", () => { clearTimeout(tm); tm = setTimeout(() => { size(); wake(); }, 60); });
  // without WebGL the lit photograph stands there on its own (shop.css, .flat)
  const flat = () => { gl = null; ready = true; root.classList.add("flat"); wake(); };
  cv.addEventListener("webglcontextlost", flat);
  size();

  window.RScene = { words(list) { words = list; }, resize() { size(); wake(); } };
})();
