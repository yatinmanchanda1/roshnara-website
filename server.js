// Roshnara website server: serves the shop, keeps products and offers in data/store.json,
// and protects the admin page with a password. No packages to install: `node server.js`.
"use strict";
const http = require("http");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const PUB = path.join(ROOT, "public");
const DATA = path.join(ROOT, "data");
const UP = path.join(ROOT, "uploads");
const STORE = path.join(DATA, "store.json");
const SEED = path.join(DATA, "store.default.json");
const ADMIN = path.join(DATA, "admin.json");
const PORT = Number(process.env.PORT) || 3000;
const SECURE = process.env.COOKIE_SECURE === "1"; // set to 1 once the site runs on https
const TRUST_PROXY = process.env.TRUST_PROXY === "1"; // set to 1 behind a host's proxy
const SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

fs.mkdirSync(UP, { recursive: true });
if (!fs.existsSync(STORE)) fs.copyFileSync(SEED, STORE);

// ---------- password ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return { salt, hash };
}
function readAdmin() {
  try { return JSON.parse(fs.readFileSync(ADMIN, "utf8")); } catch { return null; }
}
if (!readAdmin() && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 8) { console.error("ADMIN_PASSWORD must be at least 8 characters."); process.exit(1); }
  fs.writeFileSync(ADMIN, JSON.stringify(hashPassword(process.env.ADMIN_PASSWORD)));
  console.log("Admin password saved from ADMIN_PASSWORD.");
}
function checkPassword(pw) {
  const a = readAdmin();
  if (!a || typeof pw !== "string" || !pw) return false;
  const got = crypto.scryptSync(pw, a.salt, 64);
  const want = Buffer.from(a.hash, "hex");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---------- sessions and lockout ----------
const sessions = new Map(); // sha256(token) -> expiry ms
const fails = new Map(); // ip -> { n, until }
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function isAdmin(req) {
  const t = cookies(req).rk_admin;
  if (!t) return false;
  const k = sha(t), exp = sessions.get(k);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(k); return false; }
  return true;
}
function ipOf(req) {
  if (TRUST_PROXY && req.headers["x-forwarded-for"]) return String(req.headers["x-forwarded-for"]).split(",")[0].trim();
  return req.socket.remoteAddress || "?";
}
function cookieLine(value, maxAge) {
  return `rk_admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${SECURE ? "; Secure" : ""}`;
}

// ---------- store cleaning (everything saved passes through here) ----------
const ARTS = ["pillar", "floral", "jar", "flower", "urli", "poker", "bubble", "daisy"];
const BADGES = ["", "NEW", "BEST SELLER", "LIMITED", "SALE"];
const S = (v, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const T = (v, max = 600) => (typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, max) : "");
const N = (v, max = 1e7) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const B = (v) => v === true;
const IMG = (v) => (typeof v === "string" && /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(v) ? v : "");
const arr = (a, n) => (Array.isArray(a) ? a.slice(0, n) : []);
function ids() {
  const seen = new Set();
  return (v) => {
    let id = typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v) ? v : "";
    if (!id || seen.has(id)) id = crypto.randomBytes(5).toString("hex");
    seen.add(id);
    return id;
  };
}
function clean(s) {
  s = s && typeof s === "object" ? s : {};
  const st = s.settings || {};
  const settings = {
    brand: S(st.brand, 60) || "Roshnara",
    tagline: S(st.tagline, 140),
    whatsapp: S(st.whatsapp, 20).replace(/\D/g, ""),
    instagram: S(st.instagram, 60).replace(/[^\w.]/g, ""),
    city: S(st.city, 80),
    heroEyebrow: S(st.heroEyebrow, 80),
    heroTitle: S(st.heroTitle, 80),
    heroText: S(st.heroText, 220),
    heroButton: S(st.heroButton, 30),
    heroImage: IMG(st.heroImage),
    storyTitle: S(st.storyTitle, 100),
    storyText: T(st.storyText, 900),
    categories: [...new Set(arr(st.categories, 12).map((c) => S(c, 40)).filter(Boolean))],
  };
  const aid = ids();
  const announcements = arr(s.announcements, 10)
    .map((a) => ({ id: aid(a && a.id), text: S(a && a.text, 140), active: B(a && a.active) }))
    .filter((a) => a.text);
  const p = s.popup || {};
  const popup = {
    active: B(p.active),
    eyebrow: S(p.eyebrow, 60),
    title: S(p.title, 40),
    text: S(p.text, 160),
    code: S(p.code, 30).toUpperCase().replace(/[^A-Z0-9-]/g, ""),
    button: S(p.button, 40),
  };
  const pid = ids();
  const products = arr(s.products, 300)
    .map((x) => {
      x = x || {};
      const price = N(x.price), sale = N(x.salePrice);
      return {
        id: pid(x.id),
        name: S(x.name, 80),
        category: S(x.category, 40),
        pack: S(x.pack, 40),
        description: T(x.description, 500),
        price,
        salePrice: sale && price && sale < price ? sale : 0,
        badge: BADGES.includes(x.badge) ? x.badge : "",
        soldOut: B(x.soldOut),
        bestseller: B(x.bestseller),
        hidden: B(x.hidden),
        image: IMG(x.image),
        art: ARTS.includes(x.art) ? x.art : "pillar",
        color: typeof x.color === "string" && /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color : "#FFF6E4",
      };
    })
    .filter((x) => x.name);
  const faq = arr(s.faq, 20).map((f) => ({ q: S(f && f.q, 160), a: T(f && f.a, 700) })).filter((f) => f.q && f.a);
  return { settings, announcements, popup, products, faq, updatedAt: new Date().toISOString() };
}

let store = clean(JSON.parse(fs.readFileSync(STORE, "utf8")));
let writing = Promise.resolve();
function saveStore(next) {
  writing = writing.then(async () => {
    try { await fsp.copyFile(STORE, path.join(DATA, "store.backup.json")); } catch {}
    const tmp = STORE + ".tmp";
    await fsp.writeFile(tmp, JSON.stringify(next, null, 2));
    await fsp.rename(tmp, STORE);
    store = next;
  });
  return writing;
}

// ---------- helpers ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
function send(res, code, body, type = "application/json", extra = {}) {
  res.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "Content-Security-Policy": CSP, ...extra });
  res.end(body);
}
const json = (res, code, obj, extra) => send(res, code, JSON.stringify(obj), "application/json", { "Cache-Control": "no-store", ...extra });
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too_big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_json")); } });
    req.on("error", reject);
  });
}
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}
function imageType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "webp";
  return null;
}
async function serveFile(res, file, cache) {
  try {
    const data = await fsp.readFile(file);
    send(res, 200, data, TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", { "Cache-Control": cache });
  } catch { send(res, 404, "Not found", "text/plain; charset=utf-8"); }
}

// ---------- routes ----------
async function api(req, res, route) {
  if (req.method !== "GET" && (!sameOrigin(req) || !String(req.headers["content-type"] || "").startsWith("application/json")))
    return json(res, 403, { error: "Request refused." });

  if (route === "/api/store" && req.method === "GET") return json(res, 200, store);
  if (route === "/api/me" && req.method === "GET") return json(res, 200, { admin: isAdmin(req), passwordSet: !!readAdmin() });

  if (route === "/api/login" && req.method === "POST") {
    const ip = ipOf(req), f = fails.get(ip);
    if (f && f.until > Date.now()) return json(res, 429, { error: `Too many wrong tries. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minutes.` });
    if (!readAdmin()) return json(res, 400, { error: "No admin password is set yet. Run: npm run set-password" });
    let body; try { body = await readBody(req, 4096); } catch { return json(res, 400, { error: "Bad request." }); }
    if (!checkPassword(body.password)) {
      const expired = f && f.until && f.until <= Date.now(); // an old lock has run out: start counting again
      const n = (f && !expired ? f.n : 0) + 1;
      fails.set(ip, { n, until: n >= MAX_FAILS ? Date.now() + LOCK_MIN * 60000 : 0 });
      return json(res, 401, { error: n >= MAX_FAILS ? `Wrong password. Locked for ${LOCK_MIN} minutes.` : "Wrong password." });
    }
    fails.delete(ip);
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(sha(token), Date.now() + SESSION_HOURS * 3600000);
    return json(res, 200, { ok: true }, { "Set-Cookie": cookieLine(token, SESSION_HOURS * 3600) });
  }

  if (route === "/api/logout" && req.method === "POST") {
    const t = cookies(req).rk_admin;
    if (t) sessions.delete(sha(t));
    return json(res, 200, { ok: true }, { "Set-Cookie": cookieLine("", 0) });
  }

  // everything below needs the admin
  if (!isAdmin(req)) return json(res, 401, { error: "Please log in again." });

  if (route === "/api/store" && req.method === "PUT") {
    let body; try { body = await readBody(req, 2 * 1024 * 1024); } catch { return json(res, 400, { error: "Could not read the changes." }); }
    const next = clean(body);
    await saveStore(next);
    return json(res, 200, next);
  }

  if (route === "/api/upload" && req.method === "POST") {
    let body; try { body = await readBody(req, 8 * 1024 * 1024); } catch { return json(res, 413, { error: "That photo is too large. Use one under 5 MB." }); }
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ""));
    if (!m) return json(res, 400, { error: "Please choose a JPG, PNG or WebP photo." });
    const buf = Buffer.from(m[2], "base64");
    const ext = imageType(buf);
    if (!ext) return json(res, 400, { error: "That file is not a photo we can use." });
    const name = crypto.randomBytes(16).toString("hex") + "." + ext;
    await fsp.writeFile(path.join(UP, name), buf);
    return json(res, 200, { url: "/uploads/" + name });
  }

  return json(res, 404, { error: "Not found." });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    const route = decodeURIComponent(url.pathname);
    if (route.startsWith("/api/")) return await api(req, res, route);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed", "text/plain");
    if (route === "/" || route === "/index.html") return serveFile(res, path.join(PUB, "index.html"), "no-cache");
    if (route === "/admin" || route === "/admin/" || route === "/admin.html") return serveFile(res, path.join(PUB, "admin.html"), "no-store");
    const base = route.startsWith("/uploads/") ? UP : PUB;
    const rel = route.startsWith("/uploads/") ? route.slice(9) : route.slice(1);
    const file = path.resolve(base, rel);
    if (!file.startsWith(base + path.sep)) return send(res, 404, "Not found", "text/plain");
    return serveFile(res, file, base === UP ? "public, max-age=31536000, immutable" : "no-cache");
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: "Something went wrong." });
  }
});
server.listen(PORT, () => {
  console.log(`Roshnara website: http://localhost:${PORT}   admin: http://localhost:${PORT}/admin`);
  if (!readAdmin()) console.log("No admin password yet. Run: npm run set-password");
});
