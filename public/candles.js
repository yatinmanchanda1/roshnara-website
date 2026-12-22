// The candles, modelled in 3D. One builder per "art" kind from the admin page (floral, jar, urli…).
// Every candle has a wick, a flame, wax that glows from inside when lit, and smoke when it goes out.
import * as THREE from "./vendor/three.min.js";

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- geometry helpers ----------
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

function merge(list) {
  const pos = [], nor = [], idx = [];
  let base = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** Push the wall in and out around the axis: scalloped bowls and ribbed cups. */
function scallop(g, n, amount) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const k = 1 + amount(y, r) * Math.cos(Math.atan2(z, x) * n);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
/** One petal lying along +z, cupped across and curling up towards the tip. */
function petal(len, wid, lift, cup, point = 0.5) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const w = wid * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v * 0.93 + 0.05), 0.8)), point);
    p.setXYZ(i, u * w, lift * v * v + cup * u * u * w + 0.02 * Math.sin(v * 9) * u * u, v * len);
  }
  g.computeVertexNormals();
  return g;
}
function flower(n, len, wid, lift, cup, { inner = 0.12, tilt = 0, y = 0, turn = 0, point = 0.5 } = {}) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const g = petal(len, wid, lift, cup, point);
    const wob = Math.sin(k * 12.9898) * 0.5;
    g.rotateX(-tilt - wob * 0.08);
    g.translate(0, y + wob * 0.015, inner);
    g.rotateY((k / n) * TAU + turn + wob * 0.05);
    parts.push(g);
  }
  return merge(parts);
}
function heart(size, depth) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-0.35, -0.55, -1.05, -0.15, -1.0, 0.38);
  s.bezierCurveTo(-0.95, 0.85, -0.3, 0.98, 0, 0.45);
  s.bezierCurveTo(0.3, 0.98, 0.95, 0.85, 1.0, 0.38);
  s.bezierCurveTo(1.05, -0.15, 0.35, -0.55, 0, -0.9);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.16, bevelSegments: 8, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  g.scale(size, size, size);
  return g;
}

// ---------- materials ----------
const VS_VARY = "#include <common>\nvarying vec3 vWP;";
const VS_POS = `#include <project_vertex>
  vec4 wpG = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wpG = instanceMatrix * wpG;
  #endif
  vWP = (modelMatrix * wpG).xyz;`;
const FS_HEAD = "#include <common>\nvarying vec3 vWP;\nuniform vec3 uFlame;\nuniform float uLit;\nuniform float uReach;";
const FS_GLOW = `#include <emissivemap_fragment>
  float gd = distance(vWP, uFlame) / uReach;
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * uLit * (0.62 * exp(-gd * gd * 3.4) + 0.2 * exp(-gd * 1.5));`;
/** Light soaks into wax near the flame, so it glows instead of only catching light on top. */
function glow(mat, u) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlame = u.uFlame; sh.uniforms.uLit = u.uLit; sh.uniforms.uReach = u.uReach;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", VS_VARY).replace("#include <project_vertex>", VS_POS);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", FS_HEAD).replace("#include <emissivemap_fragment>", FS_GLOW);
  };
  mat.customProgramCacheKey = () => "rk-glow";
  return mat;
}
export const wax = (u, color, o = {}) => glow(new THREE.MeshPhysicalMaterial({ color, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide, ...o }), u);
const metal = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.95, roughness: 0.3, side: THREE.DoubleSide, ...o });
const glass = (o = {}) => new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8, ...o });

const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;
const BILL = (body) => `uniform float uT, uLit, uSeed, uW, uH, uLean; varying vec2 vUv; varying float vS;
  void main(){ vUv = uv;
    vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 r = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float s = length(modelMatrix[0].xyz); vS = s; float h = uv.y; vec3 p;
    ${body}
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false };

function flameMesh(u, w, h) {
  const geo = once("plane", () => new THREE.PlaneGeometry(1, 1, 1, 12));
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    ...blend, uniforms: { ...u, uW: { value: w }, uH: { value: h } },
    vertexShader: BILL(`float sway = (sin(uT*2.1+uSeed) + 0.5*sin(uT*5.3+uSeed*2.0)) * 0.05*h*h + uLean*h*h;
      p = c + r * (position.x * uW + sway * uH) * s + vec3(0.0,1.0,0.0) * (h * uH * s * mix(0.15, 1.0 + 0.05*sin(uT*7.0+uSeed), uLit));`),
    fragmentShader: `uniform float uT, uLit, uSeed; varying vec2 vUv; ${NOISE}
      void main(){
        float y = vUv.y, x = (vUv.x - 0.5) * 2.0;
        x += (ns(vec2(y*2.6 - uT*2.0, uSeed)) - 0.5) * 0.42 * y * y;
        float w = 0.62 * sqrt(clamp(y/0.24, 0.0, 1.0)) * pow(clamp(1.0-(y-0.16)/0.84, 0.0, 1.0), 0.95);
        w = min(w, 0.62 * sqrt(clamp(y/0.24, 0.0, 1.0)));
        float d = abs(x) / max(w, 0.001);
        float a = smoothstep(1.0, 0.62, d) * smoothstep(1.0, 0.86, y);
        vec3 col = mix(vec3(1.0,0.36,0.06), vec3(1.0,0.72,0.26), smoothstep(1.0,0.5,d));
        col = mix(col, vec3(1.0,0.95,0.80), smoothstep(0.72,0.12,d) * smoothstep(0.08,0.34,y) * smoothstep(1.0,0.5,y));
        col = mix(vec3(0.22,0.34,1.0)*0.8, col, smoothstep(0.02,0.24,y));
        a *= mix(0.35, 1.0, smoothstep(0.0,0.26,y)) * smoothstep(0.0,0.25,uLit);
        gl_FragColor = vec4(col * a, a * 0.92);
      }`,
  }));
  m.renderOrder = 20; m.frustumCulled = false;
  return m;
}
function haloMesh(u, size) {
  const m = new THREE.Mesh(once("plane", () => new THREE.PlaneGeometry(1, 1, 1, 12)), new THREE.ShaderMaterial({
    ...blend, depthTest: false, uniforms: { ...u, uW: { value: size }, uH: { value: size } },
    vertexShader: BILL("p = c + r * position.x * uW * s + up * position.y * uH * s + vec3(0.0, 0.2, 0.0) * s;"),
    fragmentShader: `uniform float uLit, uT, uSeed; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float k = 1.0 + 0.06*sin(uT*9.0+uSeed) + 0.04*sin(uT*3.7+uSeed);
        float a = (0.34*exp(-d*d*16.0) + 0.17*exp(-d*3.6)) * smoothstep(1.0,0.35,d) * uLit * k;
        gl_FragColor = vec4(vec3(1.0,0.50,0.17) * a, 0.0); }`,
  }));
  m.renderOrder = 19; m.frustumCulled = false;
  return m;
}
function smokeMesh(u) {
  const m = new THREE.Mesh(once("plane", () => new THREE.PlaneGeometry(1, 1, 1, 12)), new THREE.ShaderMaterial({
    ...blend, uniforms: { ...u, uW: { value: 0.7 }, uH: { value: 2.2 } },
    vertexShader: BILL("p = c + r * position.x * uW * s + vec3(0.0,1.0,0.0) * h * uH * s;"),
    fragmentShader: `uniform float uT, uSmoke, uSeed; varying vec2 vUv; ${NOISE}
      void main(){ float y = vUv.y; float x = (vUv.x-0.5)*2.0;
        x += (ns(vec2(y*2.4 - uT*0.9, uSeed)) - 0.5) * 1.5 * y;
        float a = smoothstep(0.10+0.42*y, 0.0, abs(x)) * (0.45+0.55*ns(vec2(x*5.0, y*5.0-uT*1.3)));
        a *= smoothstep(uSmoke*1.7, uSmoke*1.7-0.5, y) * smoothstep(1.0,0.25,y) * smoothstep(1.0,0.45,uSmoke) * step(0.001,uSmoke) * smoothstep(0.0,0.06,y);
        gl_FragColor = vec4(vec3(0.80,0.76,0.75)*a*0.34, a*0.34); }`,
  }));
  m.renderOrder = 21; m.frustumCulled = false; m.visible = false;
  return m;
}

// ---------- the candles ----------
// Each returns { parts, wick: [x, y, z], flame, reach, height, size }. Units: a tea light is about 2 wide.
const add = (g, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.set(...at); g.add(m); return m; };
const LEAF = "#2F7A46";

const BUILD = {
  floral(g, u, c) {
    const cup = once("floral-cup", () => scallop(lathe([[0, 0], [0.8, 0], [0.86, 0.04], [0.96, 0.44], [1, 0.47], [0.96, 0.49], [0.92, 0.45], [0.9, 0.36]], 192), 44, (y) => (y > 0.03 && y < 0.45 ? 0.014 : 0.004)));
    add(g, cup, metal("#EFC777", { roughness: 0.26 }));
    add(g, once("floral-wax", () => lathe([[0, 0.43], [0.6, 0.42], [0.92, 0.38]])), wax(u, c));
    add(g, once("floral-p1", () => flower(15, 0.68, 0.125, 0.05, 0.25, { y: 0.45, inner: 0.13 })), wax(u, "#FFFDF6"));
    add(g, once("floral-p2", () => flower(12, 0.5, 0.11, 0.12, 0.3, { y: 0.49, inner: 0.1, turn: 0.2, tilt: 0.12 })), wax(u, "#FFFDF6"));
    add(g, once("floral-c", () => new THREE.SphereGeometry(0.2, 32, 20).scale(1, 0.5, 1)), wax(u, "#F5B21B", { roughness: 0.7 }), [0, 0.52, 0]);
    return { wick: [0, 0.6, 0], flame: [0.44, 0.92], reach: 1.05, height: 0.75, size: 0.92 };
  },
  jar(g, u, c) {
    const wall = once("jar", () => lathe([[0, 0], [0.76, 0], [0.84, 0.05], [0.86, 0.14], [0.86, 1.72], [0.84, 1.79], [0.8, 1.79], [0.78, 1.72], [0.78, 0.3]]));
    add(g, wall, glow(metal("#E2B25C", { metalness: 0.9, roughness: 0.22 }), u));
    add(g, once("jar-wax", () => lathe([[0, 1.4], [0.5, 1.4], [0.72, 1.42], [0.78, 1.46]])), wax(u, c));
    // the raised pattern round the glass: a lotus arcade between two beaded rings
    const band = once("jar-band", () => {
      const parts = [];
      for (let k = 0; k < 12; k++) for (const [len, wid, y, off] of [[0.62, 0.15, 0.56, 0], [0.4, 0.09, 0.6, 0.5]]) {
        const p = petal(len, wid, 0, 0.2, 0.6);
        p.rotateX(-Math.PI / 2); p.translate(0, y, 0.876); p.rotateY(((k + off) / 12) * TAU); parts.push(p);
      }
      for (const y of [0.44, 1.3]) for (let k = 0; k < 44; k++) parts.push(new THREE.SphereGeometry(0.034, 10, 8).translate(Math.cos((k / 44) * TAU) * 0.87, y, Math.sin((k / 44) * TAU) * 0.87));
      return merge(parts);
    });
    add(g, band, metal("#FFE3A6", { roughness: 0.36, metalness: 0.7 }));
    return { wick: [0, 1.4, 0], flame: [0.44, 0.96], reach: 1.35, height: 1.9, size: 1 };
  },
  flower(g, u, c) {
    add(g, once("cup", () => lathe([[0, 0.02], [0.86, 0.02], [0.92, 0.06], [0.99, 0.6], [1.01, 0.63], [0.98, 0.64], [0.95, 0.6], [0.89, 0.1]])), glass({ opacity: 0.3 })).renderOrder = 6;
    add(g, once("cup-wax", () => lathe([[0, 0.05], [0.84, 0.06], [0.88, 0.12], [0.93, 0.46], [0.6, 0.43], [0, 0.43]])), wax(u, c, { transparent: true, opacity: 0.9, roughness: 0.2 }));
    add(g, once("fl-1", () => flower(13, 0.44, 0.105, 0.07, 0.35, { y: 0.46, inner: 0.08 })), wax(u, "#F0622D"), [-0.2, 0, 0.12]);
    add(g, once("fl-2", () => flower(10, 0.3, 0.09, 0.11, 0.35, { y: 0.5, inner: 0.06, turn: 0.3, tilt: 0.2 })), wax(u, "#F78A3C"), [-0.2, 0, 0.12]);
    add(g, once("fl-c", () => new THREE.SphereGeometry(0.11, 24, 14).scale(1, 0.6, 1)), wax(u, "#F7C948"), [-0.2, 0.52, 0.12]);
    add(g, once("fl-3", () => flower(10, 0.25, 0.07, 0.05, 0.35, { y: 0.46, inner: 0.05 })), wax(u, "#D5203B"), [0.5, 0, -0.1]);
    add(g, once("fl-c2", () => new THREE.SphereGeometry(0.065, 18, 12).scale(1, 0.6, 1)), wax(u, "#F7C948"), [0.5, 0.5, -0.1]);
    const leaf = once("leaf", () => petal(0.42, 0.12, 0.03, 0.4, 0.8));
    for (const [x, z, r] of [[0.1, 0.55, 0.5], [-0.62, -0.25, 3.9], [0.35, 0.35, 1.3]]) add(g, leaf, wax(u, LEAF), [x, 0.46, z]).rotation.y = r;
    return { wick: [0.14, 0.44, -0.3], flame: [0.42, 0.9], reach: 1.1, height: 0.7, size: 0.92 };
  },
  urli(g, u, c) {
    const bowl = once("urli", () => scallop(lathe([[0, 0.06], [0.4, 0.06], [0.46, 0], [0.5, 0.07], [0.86, 0.22], [1.08, 0.46], [1.2, 0.62], [1.24, 0.64], [1.2, 0.66], [1.12, 0.6], [1.0, 0.46], [0.9, 0.36]], 240), 14, (y) => 0.055 * smooth(0.18, 0.62, y)));
    add(g, bowl, metal("#DDB06A", { roughness: 0.32 }));
    add(g, once("urli-wax", () => lathe([[0, 0.5], [0.9, 0.5], [1.03, 0.47]])), wax(u, c));
    const leaf = once("urli-leaf", () => petal(0.62, 0.17, 0.05, 0.4, 0.8));
    for (const r of [0.5, 2.3, 3.6, 5.4]) add(g, leaf, wax(u, LEAF), [Math.sin(r) * 0.32, 0.52, Math.cos(r) * 0.32]).rotation.y = r;
    add(g, once("urli-p1", () => flower(12, 0.46, 0.125, 0.1, 0.4, { y: 0.55, inner: 0.08, tilt: 0.1 })), wax(u, "#E8648A"));
    add(g, once("urli-p2", () => flower(9, 0.32, 0.11, 0.16, 0.4, { y: 0.58, inner: 0.05, tilt: 0.45, turn: 0.2 })), wax(u, "#F28BA8"));
    add(g, once("urli-c", () => new THREE.SphereGeometry(0.1, 20, 14)), wax(u, "#F7C948"), [0, 0.62, 0]);
    return { wick: [0, 0.68, 0], flame: [0.42, 0.9], reach: 1.2, height: 0.9, size: 0.92 };
  },
  poker(g, u, c) {
    add(g, once("tumbler", () => lathe([[0, 0], [0.68, 0], [0.73, 0.04], [0.9, 1.76], [0.905, 1.79], [0.87, 1.79], [0.72, 0.16], [0, 0.14]])), glass({ opacity: 0.24 })).renderOrder = 6;
    add(g, once("tumbler-wax", () => lathe([[0, 0.17], [0.69, 0.17], [0.715, 0.2], [0.815, 1.2], [0.78, 1.24], [0, 1.24]])), wax(u, c));
    const h = once("heart", () => heart(0.33, 0.34));
    const a = add(g, h, wax(u, "#C8102E", { roughness: 0.3 }), [-0.33, 1.33, 0.3]); a.rotation.set(-1.05, 0.1, 0.35);
    const b = add(g, h, wax(u, "#DB2338", { roughness: 0.3 }), [0.36, 1.34, 0.22]); b.rotation.set(-1.0, -0.1, -0.4);
    return { wick: [0, 1.22, -0.26], flame: [0.44, 0.98], reach: 1.3, height: 1.95, size: 1 };
  },
  bubble(g, u, c) {
    const ball = once("ball", () => new THREE.SphereGeometry(0.36, 40, 28));
    const top = wax(u, "#FFFDF8"), low = wax(u, c);
    for (let y = 0; y < 3; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
      if (y === 1 && !x && !z) continue;
      add(g, ball, y === 0 ? low : top, [x * 0.55, 0.36 + y * 0.55, z * 0.55]);
    }
    add(g, once("bcore", () => new THREE.BoxGeometry(1.1, 1.1, 1.1)), top, [0, 0.95, 0]);
    return { wick: [0, 1.8, 0], flame: [0.44, 0.98], reach: 1.35, height: 1.85, size: 0.98 };
  },
  daisy(g, u, c) {
    const deep = new THREE.Color(c).multiplyScalar(0.82);
    add(g, once("dz-1", () => flower(14, 0.86, 0.17, 0.12, 0.3, { y: 0.1, inner: 0.12, tilt: 0.02 })), wax(u, deep));
    add(g, once("dz-2", () => flower(13, 0.7, 0.155, 0.16, 0.32, { y: 0.16, inner: 0.1, tilt: 0.22, turn: 0.24 })), wax(u, c));
    add(g, once("dz-3", () => flower(10, 0.48, 0.13, 0.14, 0.34, { y: 0.2, inner: 0.08, tilt: 0.5, turn: 0.1 })), wax(u, c));
    add(g, once("dz-c", () => lathe([[0, 0.34], [0.14, 0.33], [0.22, 0.28], [0.24, 0.16], [0.1, 0.02], [0, 0]])), wax(u, "#FFF6E6"));
    return { wick: [0, 0.33, 0], flame: [0.42, 0.88], reach: 1.15, height: 0.5, size: 1, floats: true };
  },
  pillar(g, u, c) {
    const body = once("pillar", () => scallop(lathe([[0, 0], [0.7, 0], [0.74, 0.05], [0.74, 1.78], [0.71, 1.86], [0.64, 1.84], [0.52, 1.74], [0, 1.7]]), 5, (y) => 0.012 * smooth(1.4, 1.86, y)));
    add(g, body, wax(u, c));
    add(g, once("band", () => lathe([[0.755, 0.5], [0.76, 0.5], [0.76, 1.0], [0.755, 1.0]])), new THREE.MeshStandardMaterial({ color: "#B3122B", roughness: 0.8, side: THREE.DoubleSide }));
    return { wick: [0, 1.7, 0], flame: [0.44, 0.98], reach: 1.4, height: 1.95, size: 1 };
  },
};

let seed = 1;
/** A finished candle. `light` adds a real light at the flame. */
export function makeCandle(kind, color, { light = true, halo = 3.4 } = {}) {
  const group = new THREE.Group();
  const u = { uFlame: { value: new V3() }, uLit: { value: 0 }, uReach: { value: 1 }, uT: { value: 0 }, uSeed: { value: (seed++ * 7.31) % 50 }, uLean: { value: 0 }, uSmoke: { value: 0 } };
  const spec = (BUILD[kind] || BUILD.pillar)(group, u, color);
  const [wx, wy, wz] = spec.wick;
  const wickMat = new THREE.MeshStandardMaterial({ color: "#2B1B14", roughness: 1, emissive: "#FF4A10", emissiveIntensity: 0 });
  const wickMesh = new THREE.Mesh(once("wick", () => new THREE.CylinderGeometry(0.022, 0.026, 0.26, 8).translate(0, 0.09, 0)), wickMat);
  wickMesh.position.set(wx, wy, wz);
  group.add(wickMesh);
  const tip = new THREE.Object3D(); tip.position.set(wx, wy + 0.13, wz); group.add(tip);
  const fl = flameMesh(u, ...spec.flame), ha = haloMesh(u, halo), sm = smokeMesh(u);
  tip.add(fl, ha, sm);
  let lamp = null;
  if (light) { lamp = new THREE.PointLight("#FF9A4A", 0, 14, 2); lamp.position.y = 0.72; tip.add(lamp); }

  const c = {
    group, kind, spec, tip, lamp, u, target: 0, lit: 0, power: 5, out: 9,
    light(on) { if (c.target && !on) c.out = 0; c.target = on ? 1 : 0; },
    /** Jump straight to a state, for still pictures. */
    set(v) { c.target = v; c.lit = v; c.out = 9; },
    tick(t, dt) {
      const k = c.target > c.lit ? 4.5 : 9;
      c.lit += (c.target - c.lit) * (1 - Math.exp(-k * dt));
      if (c.lit < 0.002 && !c.target) c.lit = 0;
      c.out += dt;
      const flick = 1 + 0.07 * Math.sin(t * 11 + u.uSeed.value) + 0.05 * Math.sin(t * 6.3 + u.uSeed.value * 2);
      const s = group.getWorldScale(tmp).x;
      u.uT.value = t; u.uLit.value = c.lit * (0.96 + 0.04 * flick);
      u.uReach.value = spec.reach * s;
      tip.getWorldPosition(u.uFlame.value); u.uFlame.value.y += 0.12 * s;
      u.uSmoke.value = c.out < 3.2 ? c.out / 3.2 : 0;
      fl.visible = ha.visible = c.lit > 0.004; sm.visible = c.out < 3.2;
      wickMat.emissiveIntensity = c.lit * 1.6 + (c.out < 1.4 ? 1.4 - c.out : 0);
      if (lamp) lamp.intensity = c.power * c.lit * flick * s * s;
    },
    dispose() { group.traverse((o) => { if (o.material) o.material.dispose(); }); group.removeFromParent(); },
  };
  return c;
}
const tmp = new V3();

/** The matchstick that follows the pointer in the banner. */
export function makeMatch() {
  const m = makeCandleless();
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.5, 0.055).translate(0, -0.78, 0), new THREE.MeshStandardMaterial({ color: "#D9B48A", roughness: 0.9 }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12).scale(1, 1.35, 1), new THREE.MeshStandardMaterial({ color: "#3A1512", roughness: 1 }));
  const arm = new THREE.Group(); arm.add(stick, head); arm.rotation.z = 0.62; arm.rotation.x = -0.25;
  m.group.add(arm);
  return m;
}
function makeCandleless() {
  const group = new THREE.Group();
  const u = { uFlame: { value: new V3() }, uLit: { value: 0 }, uReach: { value: 1 }, uT: { value: 0 }, uSeed: { value: 3.3 }, uLean: { value: 0 }, uSmoke: { value: 0 } };
  const fl = flameMesh(u, 0.36, 0.78), ha = haloMesh(u, 3.6);
  const lamp = new THREE.PointLight("#FF9A4A", 0, 12, 2); lamp.position.set(0, 0.45, 0.35);
  group.add(fl, ha, lamp);
  const m = {
    group, u, target: 0, lit: 0,
    tick(t, dt) {
      m.lit += (m.target - m.lit) * (1 - Math.exp(-7 * dt));
      u.uT.value = t; u.uLit.value = m.lit; group.visible = m.lit > 0.01;
      lamp.intensity = 6 * m.lit * (1 + 0.08 * Math.sin(t * 12));
    },
  };
  return m;
}

/** Soft contact shadow under anything standing on a surface. */
export function shadow(size, strength = 0.42, color = "20,4,8") {
  const tex = once("shadow" + color, () => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 10, 64, 64, 64);
    g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.45, `rgba(${color},.62)`); g.addColorStop(1, `rgba(${color},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  const m = new THREE.Mesh(once("shadow-geo", () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: strength, depthWrite: false, toneMapped: false }));
  m.scale.setScalar(size); m.position.y = 0.006; m.renderOrder = 1;
  return m;
}

/** Water that ripples and catches the flame. */
export function makeWater(w, d, color, seg = 150) {
  const u = { uT: { value: 0 } };
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = u.uT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uT;
        vec3 wv(vec2 p){ vec3 r = vec3(0.0);
          float a = p.x*1.7 + p.y*1.1 + uT*0.9; r += vec3(1.7,1.1,0.0)*cos(a)*0.020; r.z += sin(a)*0.020;
          a = p.x*-2.3 + p.y*2.9 + uT*1.3; r += vec3(-2.3,2.9,0.0)*cos(a)*0.012; r.z += sin(a)*0.012;
          a = p.x*5.1 + p.y*-4.3 + uT*2.1; r += vec3(5.1,-4.3,0.0)*cos(a)*0.0045; r.z += sin(a)*0.0045; return r; }`)
      .replace("#include <beginnormal_vertex>", "vec3 wvv = wv(position.xy); vec3 objectNormal = normalize(vec3(-wvv.x, -wvv.y, 1.0));")
      .replace("#include <begin_vertex>", "vec3 transformed = position + vec3(0.0, 0.0, wvv.z);");
  };
  mat.customProgramCacheKey = () => "rk-water";
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, seg, seg), mat);
  m.rotation.x = -Math.PI / 2;
  return { mesh: m, tick(t) { u.uT.value = t; } };
}
export { THREE, lathe, scallop, once, metal, glass, glow };
