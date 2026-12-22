// The 3D scenes. One WebGL renderer draws every scene in turn and copies the result onto ordinary
// canvases, so the page can have many live candles without many graphics contexts.
// A scene is only drawn while it is on screen.
import { THREE, makeCandle, makeMatch, makeWater, shadow, lathe, scallop, once, metal, glass, wax, clamp, mix, smooth } from "./candles.js";

// Computers without a real graphics chip get still pictures of the lit candles instead of moving ones.
const weak = (() => {
  const get = (o) => {
    const x = document.createElement("canvas").getContext("webgl2", o); if (!x) return "";
    const info = x.getExtension("WEBGL_debug_renderer_info"), name = String(x.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : x.RENDERER) || "unknown");
    x.getExtension("WEBGL_lose_context")?.loseContext(); return name;
  };
  const strict = get({ failIfMajorPerformanceCaveat: true });
  return strict ? /swiftshader|llvmpipe|software|basic render/i.test(strict) : !!get({});
})();
const calmStart = weak || matchMedia("(prefers-reduced-motion: reduce)").matches;
let still = calmStart; // also turned on later if the device cannot keep up, see tune()
const touch = matchMedia("(hover: none)").matches;
const DPR = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2);
const MAX_PIXELS = weak ? 0.45e6 : touch ? 0.9e6 : 1.4e6; // large scenes are drawn a little softer to stay smooth
const V3 = THREE.Vector3;
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);

let R, env, bufW = 0, bufH = 0;
const views = new Set();
let raf = 0, last = 0;

function begin() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  R.setPixelRatio(1);
  R.toneMapping = THREE.NeutralToneMapping;
  R.toneMappingExposure = 1.05;
  R.setScissorTest(true);
  R.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); document.dispatchEvent(new Event("rk-3d-lost")); });
  // a small lit room, only seen as reflections in metal, glass and water
  const room = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: "#5a4744", side: THREE.BackSide })));
  for (const [x, y, z, sx, sy, sz, v] of [[-7, 6, 5, 0.4, 7, 5, 9], [8, 4, 3, 0.4, 5, 3, 5], [0, 11, 0, 9, 0.4, 6, 6], [2, 3, -10, 6, 2, 0.4, 2.4], [0, 2.5, 13, 10, 3, 0.4, 2.2]]) {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * 0.93, v * 0.84) }));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); room.add(m);
  }
  env = new THREE.PMREMGenerator(R).fromScene(room, 0.03).texture;
}

function newScene(bg, envPower) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(bg); s.environment = env; s.environmentIntensity = envPower;
  return s;
}
function draw(view) {
  const c = view.canvas, w = c.width, h = c.height;
  if (!w || !h) return;
  // The shared drawing area is as big as the largest scene on screen, no bigger: its whole size is paid for each time.
  let W = w, H = h;
  for (const v of views) if (v.on) { W = Math.max(W, v.canvas.width); H = Math.max(H, v.canvas.height); }
  if (W > bufW || H > bufH || W * H < bufW * bufH * 0.6) { bufW = W; bufH = H; R.setSize(bufW, bufH, false); }
  R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h);
  R.render(view.scene, view.camera);
  view.ctx.drawImage(R.domElement, 0, bufH - h, w, h, 0, 0, w, h);
}
// Flames look alive at 30 pictures a second; 60 is kept for what the visitor is moving. Only one scene
// is drawn per tick, so two scenes on screen never add up to a slow page.
let scrolled = 0, stamp = 0; // stamp: goes up when still pictures need drawing again
addEventListener("scroll", () => { scrolled = performance.now(); }, { passive: true });
function frame(now) {
  raf = 0;
  const modal = document.querySelector("dialog[open]");
  const active = [...views].filter((v) => v.on && v.ready !== false && v.canvas.width && (!modal || modal.contains(v.canvas)));
  if (still) {
    // one scene per tick, and only if something changed since it was last drawn
    const v = active.find((x) => x.stamp !== stamp);
    last = 0; if (!v) return;
    v.stamp = stamp; v.update(now / 1000, 0.016); draw(v); return wake(false);
  }
  tune(now); last = now;
  let next = null, most = 0;
  for (const v of active) {
    const gap = v.busy && v.busy(now) ? 1000 / 60 : now - scrolled < 150 ? 50 : 1000 / 30, due = (now - (v.drawn || 0)) / gap;
    if (due > 0.88 && due > most) { most = due; next = v; }
  }
  if (next) {
    const dt = Math.min(0.06, (now - (next.drawn || now - 16)) / 1000); next.drawn = now;
    const keep = next.update(now / 1000, dt); draw(next); if (keep === false) next.on = false;
  }
  if (active.length) wake(false); else last = 0;
}
// If a device cannot keep up, first draw a little softer, then stop the constant movement altogether.
let ticks = 0, since = 0, quiet = 0, strikes = 0;
document.addEventListener("visibilitychange", () => { last = 0; quiet = performance.now() + 1500; });
function tune(now) {
  if (!last || now - last > 2500 || now < quiet) { ticks = 0; since = now; return; }
  ticks++;
  const ms = (now - since) / ticks;
  if (ticks < 24 && !(ticks >= 8 && ms > 45)) return;
  ticks = 0; since = now;
  if (ms > 90) return calm();
  if (ms < 23) { strikes = 0; return; }
  let softer = false;
  for (const v of views) if (v.on && v.fit && v.q > 0.6) { v.q = ms > 45 ? 0.6 : Math.max(0.6, v.q * 0.8); v.fit(); softer = true; }
  if (softer) strikes = 0; else if (ms > 38 && ++strikes >= 2) calm();
}
function calm() {
  still = true;
  for (const [cv, v] of live) { views.delete(v); if (cv.isConnected) paint(cv); }
  live.clear(); wake();
}
const wake = (redraw = true) => { if (redraw) stamp++; if (!raf) raf = requestAnimationFrame(frame); };

/** A scene tied to a canvas on the page: follows its size, runs only while visible. */
function addView(canvas, { scene, camera, update, resize, busy }) {
  const v = { canvas, ctx: canvas.getContext("2d", { alpha: false }), scene, camera, update, busy, on: false, w: 0, h: 0, q: 1 };
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    v.w = r.width; v.h = r.height;
    const k = Math.min(DPR, Math.max(weak ? 0.5 : 0.8, Math.sqrt(MAX_PIXELS / (r.width * r.height)))) * v.q, W = Math.round(r.width * k), H = Math.round(r.height * k);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    resize && resize(v); wake();
  };
  v.ro = new ResizeObserver(fit); v.ro.observe(canvas);
  v.io = new IntersectionObserver(([e]) => { v.on = e.isIntersecting && e.intersectionRect.height > 2; if (v.on) wake(false); }, { threshold: [0, 0.01, 0.03] }); v.io.observe(canvas);
  v.fit = fit;
  v.remove = () => { v.ro.disconnect(); v.io.disconnect(); views.delete(v); };
  views.add(v); fit();
  v.ready = false; quiet = performance.now() + 1800;
  R.compileAsync(scene, camera).catch(() => {}).then(() => { v.ready = true; quiet = performance.now() + 900; canvas.classList.add("ready"); wake(); });
  return v;
}

// ---------- banner: a dark room the visitor lights ----------
function hero(canvas, { items, style, onOpen, onLit, tag }) {
  const room = style === "plain" ? { wall: "#6B5140", table: "#40302A", bg: "#17110E" } : { wall: "#5C2026", table: "#3A1618", bg: "#130809" };
  const scene = newScene(room.bg, 0.12);
  scene.fog = new THREE.Fog(room.bg, 15, 34);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  camera.position.set(0, 3.1, 15); camera.lookAt(0, 0.9, 0);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(70, 34), new THREE.MeshLambertMaterial({ color: room.wall }));
  wall.position.set(0, 8, -4.6);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(70, 26).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: room.table }));
  const moon = new THREE.DirectionalLight("#FFC9B8", 0.32); moon.position.set(-5, 8, 7);
  // the light of all the candles together, on the wall behind them
  const glowWall = new THREE.PointLight("#FFA878", 0, 40, 2); glowWall.position.set(0, 3.4, 0.5);
  scene.add(wall, table, moon, glowWall);
  const match = makeMatch(); scene.add(match.group);

  const list = items.map((p) => {
    const c = makeCandle(p.art, p.color, { halo: 4.4, light: false });
    c.product = p; c.pool = pool(); scene.add(c.pool); c.shade = shadow(2.9, 0.55); c.group.add(c.shade);
    c.group.rotation.y = Math.sin(list0++ * 2.3) * 0.35;
    if (c.spec.floats) { const d = dish(); c.group.add(d.group); c.dish = d; }
    scene.add(c.group); return c;
  });
  const ptr = { x: 0, y: 0, in: false, moved: 0 }, ray = new THREE.Raycaster(), goal = new V3(0, 3, 2.4), tmp = new V3();
  match.group.position.copy(goal);
  let V, born = 0, idle = 0, level = 0, auto = false, wasAll = null;

  const wickPx = (c) => { tmp.copy(c.u.uFlame.value).project(camera); return [(tmp.x + 1) / 2 * V.w, (1 - tmp.y) / 2 * V.h]; };
  const bodyPx = (c) => { c.group.getWorldPosition(tmp); tmp.y += c.spec.height * 0.45 * c.group.scale.x; tmp.project(camera); return [(tmp.x + 1) / 2 * V.w, (1 - tmp.y) / 2 * V.h]; };
  const under = (x, y) => { let best = null, bd = 1; for (const c of list) { const [bx, by] = bodyPx(c); const d = Math.hypot((x - bx) / (c.px * 0.56), (y - by) / (c.px * 0.72)); if (d < bd) { bd = d; best = c; } } return best; };
  const api = {
    lightAll(on) { auto = false; idle = -1e9; list.forEach((c, i) => setTimeout(() => { c.light(on); if (still) { c.set(on ? 1 : 0); wake(); } }, still ? 0 : i * 130)); },
    get allLit() { return list.every((c) => c.target); },
  };
  function layout(v) {
    V = v;
    const tall = v.w / v.h < 0.85, n = list.length;
    camera.clearViewOffset(); camera.updateMatrixWorld();
    const halfW = Math.tan((camera.fov / 2) * Math.PI / 180) * 15.2 * camera.aspect;
    const rows = tall && n > 3 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n];
    let i = 0;
    rows.forEach((count, r) => {
      const room = halfW * 2 * (tall ? 0.95 : 0.92), gap = room / count, s = Math.min(gap / (tall ? 2.3 : 2.12), tall ? 0.9 : 1.3);
      for (let k = 0; k < count; k++, i++) {
        const c = list[i], z = rows.length > 1 ? (r ? -2.3 : 0.9) : (k % 2 ? -0.7 : 0.7);
        c.group.position.set((k - (count - 1) / 2) * Math.min(gap, s * 3) * (z < 0 ? 1.06 : 1), 0, z);
        c.group.scale.setScalar(s * c.spec.size * (c.spec.floats ? 0.84 : 1));
        c.px = (s * 2.2 / (halfW * 2)) * v.w;
        c.pool.position.set(c.group.position.x, 0.012, z + 1.7 * s); c.pool.scale.set(2.7 * s, 1, 4.4 * s);
      }
    });
    // slide the picture so the candles stand near the bottom edge, whatever the screen shape
    tmp.set(0, 0, 0).project(camera);
    const y = ((1 - tmp.y) / 2) * v.h;
    camera.setViewOffset(v.w, v.h, 0, y - v.h * (tall ? 0.86 : 0.83), v.w, v.h);
  }
  function update(t, dt) {
    born = born || t; idle += dt;
    if (still) list.forEach((c) => c.set(c.target || !api.touched ? 1 : 0)), api.touched = true;
    // nobody has lit anything: the first candle lights itself, then the rest one by one
    if (!still && !auto && t - born > 0.7 && !list.some((c) => c.target) && idle > -1) { const mid = list[Math.floor(list.length / 2)]; mid.light(true); auto = true; idle = 0; }
    if (auto && idle > (ptr.in ? 5 : 2.6)) { const next = list.find((c) => !c.target); if (next) { next.light(true); idle -= 0.7; } else auto = false; }
    // the match follows the pointer on a plane just in front of the candles
    match.target = ptr.in && !touch && !still ? 1 : 0; if (still) match.lit = 0;
    if (ptr.in) {
      ray.setFromCamera({ x: (ptr.x / V.w) * 2 - 1, y: 1 - (ptr.y / V.h) * 2 }, camera);
      const k = (1.9 - ray.ray.origin.z) / ray.ray.direction.z;
      goal.copy(ray.ray.direction).multiplyScalar(k).add(ray.ray.origin);
    }
    const before = match.group.position.x;
    match.group.position.lerp(goal, 1 - Math.exp(-22 * dt));
    const lean = clamp((before - match.group.position.x) / Math.max(dt, 0.001) * 0.05, -0.6, 0.6);
    match.u.uLean.value += (lean - match.u.uLean.value) * 0.15;
    match.tick(t, dt);
    let lit = 0;
    for (const c of list) {
      c.tick(t, dt); lit += c.lit; c.pool.material.opacity = c.u.uLit.value * 0.24;
      if (c.dish) { c.dish.tick(t); }
      if (ptr.in && !touch && ptr.y > V.h * 0.25 && !c.target && c.out > 1.2) { const [x, y] = wickPx(c); if (Math.hypot(x - ptr.x, y - ptr.y) < 36) { c.light(true); idle = 0; } }
      // a match passing by makes the flame bend away
      const dx = c.u.uFlame.value.x - match.group.position.x, near = match.lit * Math.exp(-dx * dx * 1.2);
      c.u.uLean.value += (near * Math.sign(dx) * 0.22 - lean * near * 0.4 - c.u.uLean.value) * 0.1;
    }
    level += (lit / list.length - level) * 0.12; if (still) level = lit / list.length;
    scene.environmentIntensity = 0.12 + 0.34 * level; glowWall.intensity = 58 * level;
    onLit(level);
    const all = api.allLit; if (all !== wasAll) { wasAll = all; api.onAll && api.onAll(all); }
    if (ptr.in && !touch) { const c = under(ptr.x, ptr.y); showTag(c); } else showTag(null);
  }
  let tagged;
  function showTag(c) {
    if (c === tagged) return; tagged = c;
    canvas.classList.toggle("over", !!c);
    if (!c) return tag(null);
    const [x] = bodyPx(c); tag(c.product, x);
  }
  const at = (e) => { const r = canvas.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; };
  const zone = canvas.parentElement;
  zone.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; at(e); ptr.moved = performance.now(); ptr.in = !e.target.closest("a,button"); if (still) showTag(ptr.in ? under(ptr.x, ptr.y) : null); });
  zone.addEventListener("pointerleave", () => { ptr.in = false; if (still) showTag(null); });
  canvas.addEventListener("click", (e) => {
    at(e); const c = under(ptr.x, ptr.y); if (!c) return;
    if (!c.target && c.out > 1.2) { c.light(true); idle = 0; if (still) { c.set(1); wake(); } return; }
    onOpen(c.product.id);
  });
  addView(canvas, { scene, camera, update, resize: layout, busy: (now) => now - ptr.moved < 350 });
  return api;
}
let list0 = 0;
/** The warm patch a flame throws on the table. */
function pool() {
  const tex = once("pool", () => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, "#FFC48A"); g.addColorStop(0.3, "#C77A48"); g.addColorStop(0.65, "#46200F"); g.addColorStop(1, "#000");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  return new THREE.Mesh(once("pool-geo", () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
}

/** A clear bowl of water for the floating candles. */
function dish() {
  const group = new THREE.Group();
  const bowl = new THREE.Mesh(once("dish", () => lathe([[0, -0.02], [0.7, -0.02], [1.15, 0.12], [1.38, 0.42], [1.42, 0.6], [1.45, 0.62], [1.41, 0.63], [1.34, 0.44], [1.1, 0.18], [0.6, 0.06]])), glass({ opacity: 0.34 }));
  bowl.renderOrder = 6; bowl.position.y = -0.46;
  const water = new THREE.Mesh(once("dish-water", () => lathe([[0, 0], [1.33, 0], [1.24, -0.2], [0.8, -0.4], [0, -0.42]])), new THREE.MeshStandardMaterial({ color: "#5FB6C9", transparent: true, opacity: 0.62, roughness: 0.05 }));
  water.position.y = 0.06; water.renderOrder = 2;
  group.add(water, bowl);
  return { group, tick(t) { water.rotation.z = Math.sin(t * 1.3) * 0.012; water.rotation.x = Math.cos(t * 1.1) * 0.012; } };
}
/** Stand a candle on a surface: floating ones get their bowl under them. */
function placed(p, opts) {
  const c = makeCandle(p.art, p.color, opts), g = new THREE.Group();
  g.add(c.group); c.root = g;
  if (c.spec.floats) { const d = dish(); g.add(d.group); d.group.position.y = c.group.position.y = 0.48; c.dish = d; }
  const s = shadow(c.spec.floats ? 3.3 : 2.9); g.add(s); c.shade = s;
  return c;
}

// ---------- the new candle, on its own ----------
function spotlight(canvas, p, ground) {
  const water = p.art === "daisy";
  const scene = newScene(water ? "#0A1416" : ground, water ? 0.36 : 0.45);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight("#ffffff", "#40202a", water ? 0.3 : 0.6));
  const key = new THREE.DirectionalLight("#FFDCC0", water ? 0.75 : 1.3); key.position.set(-3, 6, 4); scene.add(key);
  const all = []; let pond;
  if (water) {
    scene.fog = new THREE.Fog("#0A1416", 9, 20);
    pond = makeWater(34, 26, "#13282C", touch ? 80 : 110); scene.add(pond.mesh);
    for (const [x, z, s, r] of [[0, 0, 1.25, 0], [-2.5, -2.5, 0.66, 1], [2.75, -1.7, 0.8, 2], [0.7, -4.4, 0.6, 3], [2.3, 1.75, 0.55, 4]]) {
      const c = makeCandle(p.art, p.color, { light: all.length < 2, halo: 3.8 });
      c.power = 4; c.at = [x, z, r]; c.group.scale.setScalar(s); c.group.rotation.y = r; scene.add(c.group); all.push(c);
    }
  } else {
    const c = placed(p, { halo: 4 }); c.power = 5; c.at = null; scene.add(c.root); all.push(c);
  }
  let seen = 0;
  addView(canvas, {
    scene, camera,
    resize(v) { const wide = v.w / v.h > 1; camera.position.set(0, water ? 4.6 : 3.2, wide ? 8.2 : 10.5); camera.lookAt(0, water ? 0.1 : 0.9, 0); if (wide) camera.setViewOffset(v.w, v.h, -v.w * 0.17, 0, v.w, v.h); else camera.clearViewOffset(); },
    update(t, dt) {
      const r = canvas.getBoundingClientRect(), inside = r.top < innerHeight * 0.7 && r.bottom > innerHeight * 0.2;
      seen = inside ? seen + dt : 0;
      pond && pond.tick(t);
      all.forEach((c, i) => {
        if (still) c.set(1); else { const want = seen > 0.25 + i * 0.35; if (!!c.target !== want && (want || !inside)) c.light(want); }
        if (c.at) { const [x, z, k] = c.at; c.group.position.set(x + Math.sin(t * 0.23 + k) * 0.18, 0.02 + Math.sin(t * 0.9 + k * 2) * 0.035, z + Math.cos(t * 0.19 + k) * 0.14); c.group.rotation.set(Math.sin(t * 0.8 + k) * 0.04, k + t * 0.05, Math.cos(t * 0.7 + k) * 0.04); }
        else c.group.rotation.y = t * 0.25;
        c.tick(t, dt);
      });
    },
  });
}

// ---------- bestsellers on a turning thali ----------
function thali(canvas, ground, { onFront, onOpen }) {
  const scene = newScene(ground, 0.85);
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight("#ffffff", "#A89A90", 0.7));
  const key = new THREE.DirectionalLight("#FFF1E2", 1.6); key.position.set(-4, 7, 5); scene.add(key);
  const plate = new THREE.Group(); scene.add(plate);
  const steel = metal("#6B625E", { roughness: 0.34, metalness: 1 });
  plate.add(new THREE.Mesh(scallop(lathe([[0, 0], [3.2, 0], [3.28, 0.03], [3.46, 0.3], [3.62, 0.36], [3.64, 0.32], [3.5, 0.24], [3.34, -0.06], [0, -0.08]], 300), 60, (y, r) => (r > 3.4 ? 0.008 : 0)), steel));
  for (const r of [0.75, 0.95, 3.0]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 160).rotateX(Math.PI / 2), steel); ring.position.y = 0.01; plate.add(ring); }
  const sh = shadow(9.6, 0.4, "58,40,34"); sh.position.set(0, -0.09, -0.3); sh.scale.set(9.6, 1, 8); scene.add(sh);
  const lamp = new THREE.PointLight("#FF9A4A", 0, 9, 2); scene.add(lamp);
  let items = [], ring = 2.25, rot = 0, goal = 0, vel = 0, drag = null, front = -1;
  const step = () => (Math.PI * 2) / Math.max(1, items.length);
  const wrap = (i) => ((i % items.length) + items.length) % items.length;
  function set(products) {
    items.forEach((c) => { plate.remove(c.root); c.dispose(); });
    const n = products.length;
    ring = n === 1 ? 0 : 2.15;
    const size = n < 5 ? 0.92 : clamp((Math.PI * ring) / n / 1.22, 0.3, 0.86);
    items = products.map((p, i) => {
      const c = placed(p, { light: false, halo: 3.2 });
      const a = i * ((Math.PI * 2) / n);
      c.root.position.set(Math.sin(a) * ring, 0.02, Math.cos(a) * ring); c.root.rotation.y = a;
      c.root.scale.setScalar(size * c.spec.size * (c.spec.floats ? 0.8 : 1)); c.size0 = c.root.scale.x;
      plate.add(c.root); return c;
    });
    rot = still ? 0 : -1.2; goal = 0; front = -1; wake();
  }
  /** Puts one candle at the front at once. */
  const to = (i) => { rot = goal = -i * step(); vel = 0; wake(); };
  const turn = (d) => { goal = Math.round(goal / step()) * step() - d * step(); if (still) rot = goal; wake(); };
  const v = addView(canvas, {
    scene, camera, busy: () => !!drag || Math.abs(vel) > 0.25 || Math.abs(goal - rot) > 0.004,
    resize(v) { const tall = v.w / v.h < 1.25; camera.position.set(0, tall ? 5.4 : 4.7, tall ? 12.7 / Math.min(1, v.w / v.h * 0.92) : 11.2); camera.lookAt(0, 0.62, 0); },
    update(t, dt) {
      if (!items.length) return;
      if (drag) { /* the hand is turning it */ } else if (Math.abs(vel) > 0.25) { rot += vel * dt; vel *= Math.exp(-2.6 * dt); goal = Math.round((rot + vel * 0.12) / step()) * step(); }
      else { vel = 0; rot += (goal - rot) * (1 - Math.exp(-(still ? 1e3 : 5.5) * dt)); }
      plate.rotation.y = rot;
      const f = wrap(Math.round(-rot / step()));
      if (f !== front) { front = f; onFront(f, items.length); }
      items.forEach((c, i) => {
        c.light(i === front); if (still) c.set(i === front ? 1 : 0);
        c.pop = mix(c.pop ?? 0, i === front && items.length > 1 ? 1 : 0, 1 - Math.exp(-6 * dt)); c.root.scale.setScalar(c.size0 * (1 + 0.16 * c.pop));
        c.u.uLean.value += (clamp((drag ? drag.v : vel) * 0.12, -0.5, 0.5) - c.u.uLean.value) * 0.12;
        c.dish && c.dish.tick(t); c.tick(t, dt);
      });
      const c = items[front]; lamp.position.copy(c.u.uFlame.value); lamp.position.y += 0.25; lamp.intensity = 2.2 * c.lit;
    },
  });
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, last: e.clientX, time: performance.now(), v: 0, moved: 0 }; vel = 0; canvas.setPointerCapture(e.pointerId); canvas.classList.add("held"); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const now = performance.now(), dx = e.clientX - drag.last, k = 5.2 / v.w;
    rot += dx * k; drag.moved += Math.abs(dx); drag.v = mix(drag.v, (dx * k) / Math.max(0.004, (now - drag.time) / 1000), 0.4);
    drag.last = e.clientX; drag.time = now; if (still) wake();
  });
  const up = (e) => {
    if (!drag) return; canvas.classList.remove("held");
    const d = drag; drag = null;
    if (d.moved < 7 && e.type === "pointerup") {
      // a tap: turn that candle to the front, or open it if it is already there
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, q = new V3(); let best = -1, bd = 1e9;
      items.forEach((c, i) => { c.root.getWorldPosition(q); q.y += c.spec.height * 0.4 * c.root.scale.x; const z = q.distanceTo(camera.position); q.project(camera); const dd = Math.hypot((q.x + 1) / 2 * v.w - x, (1 - q.y) / 2 * v.h - y) + z * 2; if (dd < bd && dd - z * 2 < v.w * 0.13) { bd = dd; best = i; } });
      goal = Math.round(rot / step()) * step();
      if (best === front) return onOpen(front);
      if (best >= 0) { let k = best - front; const n = items.length; if (k > n / 2) k -= n; if (k < -n / 2) k += n; turn(k); }
      return;
    }
    vel = performance.now() - d.time > 90 ? 0 : clamp(d.v, -7, 7); goal = Math.round(rot / step()) * step(); if (still) { rot = goal; vel = 0; wake(); }
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  return { set, turn, to };
}

// ---------- the story: shaped, coloured, packed ----------
function story(canvas, bg, getProgress) {
  const scene = newScene(bg, 0.5);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight("#FFE6DC", "#5A0F1C", 0.9));
  const key = new THREE.DirectionalLight("#FFE3CC", 2.4); key.position.set(-4, 7, 5); scene.add(key);
  const rim = new THREE.PointLight("#FF5A4A", 60, 20, 2); rim.position.set(4, 3, -4); scene.add(rim);
  const all = new THREE.Group(); scene.add(all);
  const sh = shadow(4.4, 0.75, "20,0,4"); all.add(sh);
  const u = { uFlame: { value: new V3(0, 99, 0) }, uLit: { value: 0 }, uReach: { value: 1 } };
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.36, 28, 18), wax(u, "#ffffff"), 27);
  balls.frustumCulled = false;
  const candle = new THREE.Group(); candle.add(balls); all.add(candle);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.34, 8), new THREE.MeshStandardMaterial({ color: "#EFE4D2", roughness: 1 })); candle.add(wick);
  const white = new THREE.Color("#FFF9F1"), yellow = new THREE.Color("#F7CF2E"), col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new V3(), scl = new V3();
  const spots = [];
  for (let y = 0; y < 3; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    const i = spots.length, a = i * 2.39996, r = 2.0 + ((i * 7) % 5) * 0.34;
    spots.push({ to: new V3(x * 0.55, 0.36 + y * 0.55, z * 0.55), from: new V3(Math.cos(a) * r, 0.2 + ((i * 11) % 27) / 27 * 4.2, Math.sin(a) * r * 0.7), y, d: (y * 9 + ((x + 1) * 3 + z + 1)) / 27, s: 0.35 + ((i * 5) % 7) / 10 });
  }
  // gift box: porcelain sides, wine lid and ribbon
  const pink = new THREE.MeshStandardMaterial({ color: "#E6DAD0", roughness: 0.75, side: THREE.DoubleSide }), red = new THREE.MeshStandardMaterial({ color: "#4F151D", roughness: 0.6 }), rib = new THREE.MeshStandardMaterial({ color: "#96323E", roughness: 0.4, side: THREE.DoubleSide });
  const B = 2.1, H = 2.05, box = new THREE.Group(), lid = new THREE.Group(); all.add(box, lid);
  const slab = (g, w, h, d, x, y, z, m) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); g.add(k); };
  slab(box, B, 0.05, B, 0, 0.03, 0, pink);
  for (const s of [-1, 1]) { slab(box, B, H, 0.05, 0, H / 2, s * B / 2, pink); slab(box, 0.05, H, B, s * B / 2, H / 2, 0, pink); slab(box, 0.3, H, 0.02, 0, H / 2, s * (B / 2 + 0.035), rib); slab(box, 0.02, H, 0.3, s * (B / 2 + 0.035), H / 2, 0, rib); }
  slab(lid, B + 0.18, 0.42, B + 0.18, 0, 0, 0, red); slab(lid, 0.3, 0.44, B + 0.22, 0, 0, 0, rib); slab(lid, B + 0.22, 0.44, 0.3, 0, 0, 0, rib);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.15, 14, 40).scale(1.25, 0.8, 1), rib); loop.position.set(s * 0.42, 0.42, 0); loop.rotation.z = s * 0.35; loop.scale.z = 0.75; lid.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), rib); knot.position.y = 0.3; lid.add(knot);

  let p = 0;
  addEventListener("scroll", () => { if (still && !calmStart && view.on) { view.stamp = -1; wake(false); } }, { passive: true });
  const view = addView(canvas, {
    scene, camera, busy: () => Math.abs(getProgress() - p) > 0.002,
    resize(v) { const tall = v.w / v.h < 0.95; camera.position.set(0, 3.7, tall ? 14 : 11.8); camera.lookAt(0, 1.75, 0); },
    update(t, dt) {
      p = calmStart ? 0.62 : still ? getProgress() : mix(p, getProgress(), 1 - Math.exp(-9 * dt));
      const sway = Math.sin(t * 0.5) * 0.06;
      all.rotation.y = 0.55 + p * 2.2 + sway;
      spots.forEach((s, i) => {
        const k = ease((p / 0.34 - s.d * 0.62) / 0.38), fl = (1 - k) * 0.12 * Math.sin(t * 1.1 + i);
        pos.lerpVectors(s.from, s.to, k); pos.y += fl + Math.sin(Math.PI * k) * 0.5; scl.setScalar(mix(s.s, 1, k));
        balls.setMatrixAt(i, m4.compose(pos, q, scl));
        // the colour soaks up from below
        const c = smooth(0, 1, (p - 0.38 - (s.y ? 9 : 0) - s.d * 0.3) / 0.12);
        balls.setColorAt(i, col.copy(white).lerp(yellow, c));
      });
      balls.instanceMatrix.needsUpdate = true; balls.instanceColor.needsUpdate = true;
      const wk = smooth(0.3, 0.38, p); wick.position.y = mix(4.6, 1.94, wk); wick.visible = p > 0.28;
      const up = smooth(0.62, 0.71, p) - smooth(0.77, 0.86, p); candle.position.y = up * 2.7 + smooth(0.8, 0.86, p) * 0.06;
      const come = smooth(0.62, 0.75, p); box.visible = come > 0.001; box.position.set(0, mix(-5.2, 0, come), 0);
      candle.visible = p < 0.965;
      wick.scale.y = mix(1, 0.4, smooth(0.8, 0.86, p));
      const l = smooth(0.84, 0.95, p); lid.visible = l > 0.001; lid.position.y = mix(6.4, H + 0.0, l * l); lid.rotation.y = (1 - l) * 0.9;
      sh.scale.setScalar(mix(2.6, 4.4, Math.max(smooth(0.1, 0.34, p) * 0.7, come))); sh.material.opacity = 0.7 * smooth(0.05, 0.34, p);
    },
  });
}

// ---------- product pictures, and the live candle inside a card ----------
const pics = new Map();
let studio;
/** Soft light from one side, a warm patch on the wall behind, and the table it stands on. */
function corner(scene) {
  scene.add(new THREE.HemisphereLight("#FFE7D6", "#3A1A18", 0.55));
  const key = new THREE.DirectionalLight("#FFE6CF", 1.25); key.position.set(-4, 5, 4); scene.add(key);
  const wall = pool(); wall.material.opacity = 0.2; wall.rotation.x = Math.PI / 2; wall.position.set(0, 1.7, -2.4); wall.scale.set(9, 1, 7.5); scene.add(wall);
  const table = pool(); table.material.opacity = 0.26; table.position.set(0, 0.004, 0.5); table.scale.set(5.6, 1, 4.6); scene.add(table);
}
function getStudio() {
  if (studio) return studio;
  const scene = newScene("#ffffff", 0.5); corner(scene);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  const sets = new Map();
  studio = {
    scene, camera,
    pick(art, color, ground) {
      const id = art + color;
      if (!sets.has(id)) { const c = placed({ art, color }, { halo: 3.6 }); c.power = 4; scene.add(c.root); sets.set(id, c); }
      const c = sets.get(id);
      sets.forEach((o) => { o.root.visible = o === c; });
      scene.background.set(ground);
      return c;
    },
    frame(c, yaw, aspect) {
      const h = c.spec.height + (c.spec.floats ? 0.3 : 0), d = (6.7 + h * 1.15) / aspect;
      const mid = h * 0.5 + (aspect < 1 ? 0.62 : 0.22); camera.aspect = aspect; camera.position.set(0, mid + d * 0.36, d * 0.93); camera.lookAt(0, mid, 0); camera.updateProjectionMatrix();
      c.group.rotation.y = yaw;
    },
  };
  return studio;
}
function paint(cv) {
  const { art, color, ground, lit } = cv.dataset, st = getStudio();
  const id = [art, color, ground, cv.width, lit].join();
  const ctx = cv.getContext("2d");
  if (!pics.has(id)) {
    const c = st.pick(art, color, ground); st.frame(c, 0.45, cv.width / cv.height);
    const was = c.lit, wt = c.target; c.set(lit || calmStart ? 1 : 0); c.root.updateMatrixWorld(true); c.tick(1.7, 0);
    const keep = document.createElement("canvas"); keep.width = cv.width; keep.height = cv.height;
    draw({ canvas: keep, ctx: keep.getContext("2d"), scene: st.scene, camera: st.camera });
    pics.set(id, keep); c.set(was); c.target = wt;
  }
  ctx.drawImage(pics.get(id), 0, 0, cv.width, cv.height);
}
// Pictures are drawn when they come near the screen, one per frame, so nothing freezes the page.
const queue = [];
function nextPicture() { const cv = queue.shift(); if (cv && cv.isConnected && !live.has(cv)) paint(cv); if (queue.length) requestAnimationFrame(nextPicture); }
const near = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); if (queue.push(e.target) === 1) requestAnimationFrame(nextPicture); } }, { rootMargin: "900px 200px" });
const live = new Map(); // canvas -> its own lit amount
function mount(root) {
  root.querySelectorAll("canvas[data-art]").forEach((cv) => {
    if (cv.done) return; cv.done = true;
    if (cv.dataset.size === "s") cv.width = cv.height = 220; else { cv.width = 480; cv.height = 576; }
    near.observe(cv);
    if (!cv.dataset.live || still) return;
    const card = cv.closest(".pc");
    const go = (on) => {
      if (still) return;
      let v = live.get(cv);
      if (!v) {
        if (!on) return;
        const { art, color, ground } = cv.dataset, st = getStudio(); const kept = !!cv.dataset.lit; let lit = kept ? 1 : 0, out = 9, yaw = 0.45;
        v = { canvas: cv, ctx: cv.getContext("2d"), scene: st.scene, camera: st.camera, on: true, want: true, update(t, dt) {
          const c = st.pick(art, color, ground);
          if (!v.want && v.had && !kept) { out = 0; v.had = false; } if (v.want) v.had = true;
          c.lit = lit; c.target = v.want || kept ? 1 : 0; c.out = out; yaw += ((v.want ? 0.95 : 0.45) - yaw) * (1 - Math.exp(-2.5 * dt)); st.frame(c, yaw, cv.width / cv.height);
          c.dish && c.dish.tick(t); c.root.updateMatrixWorld(true); c.tick(t, dt); lit = c.lit; out = c.out; c.lit = 0; c.target = 0; c.out = 9;
          if (!v.want && (kept || (lit < 0.004 && out > 3.2)) && Math.abs(yaw - 0.45) < 0.004 || !cv.isConnected) { live.delete(cv); views.delete(v); if (cv.isConnected) queueMicrotask(() => paint(cv)); return false; }
        } };
        live.set(cv, v); views.add(v);
      }
      v.want = on; v.on = true; wake();
    };
    if (touch) new IntersectionObserver(([e]) => go(e.isIntersecting), { rootMargin: "-40% 0px -40% 0px" }).observe(cv);
    else { card.addEventListener("pointerenter", () => go(true)); card.addEventListener("pointerleave", () => go(false)); card.addEventListener("focusin", () => go(true)); card.addEventListener("focusout", () => go(false)); }
  });
}

/** The big candle in quick view: drag to turn it, light it, blow it out. */
function closeUp(canvas) {
  const scene = newScene("#ffffff", 0.5); corner(scene);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  let c = null, yaw = 0.45, vel = 0, hold = null;
  const v = addView(canvas, { scene, camera, resize: aim, busy: () => hold !== null || Math.abs(vel) > 0.05, update(t, dt) { if (!c) return; if (hold === null) { yaw += (vel + 0.18) * dt; vel *= Math.exp(-2.5 * dt); } if (still && hold === null) yaw = yaw; c.group.rotation.y = yaw; c.dish && c.dish.tick(t); c.tick(t, still ? 9 : dt); } });
  function aim(vw) { if (!c) return; const h = c.spec.height + (c.spec.floats ? 0.3 : 0), d = (7.2 + h * 1.2) / Math.min(1, vw.w / vw.h), mid = h * 0.5 + 0.28; camera.position.set(0, mid + d * 0.34, d * 0.94); camera.lookAt(0, mid, 0); }
  canvas.addEventListener("pointerdown", (e) => { hold = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (hold === null) return; const dx = e.clientX - hold; hold = e.clientX; yaw += dx * 0.012; vel = dx * 0.5; if (still) wake(); });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { hold = null; });
  return {
    show(p, ground) { if (c) { scene.remove(c.root); c.dispose(); } c = placed(p, { halo: 4 }); c.power = 4.5; scene.background.set(ground); scene.add(c.root); yaw = 0.45; vel = 0; v.on = true; v.fit(); aim(v); wake(); setTimeout(() => { c.light(true); wake(); }, still ? 0 : 450); },
    toggle() { if (!c) return false; c.light(!c.target); wake(); return !!c.target; },
  };
}

/** Build a scene only when its place on the page is getting close. */
function whenNear(el, build) {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); build(); } }, { rootMargin: "120% 0px" });
  io.observe(el);
}

begin();
export { hero, spotlight, thali, story, mount, closeUp, whenNear, still, touch };
