// Roshnara website: the request handler, shared by `node server.js` (your computer or a server)
// and by Vercel (api/index.js). Products and offers live in storage (lib/storage.js);
// the admin page is protected by a password.
"use strict";
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const storage = require("./lib/storage");

const PUB = path.join(__dirname, "public");
const ON_VERCEL = !!process.env.VERCEL;
const SECURE = ON_VERCEL || process.env.COOKIE_SECURE === "1";
const TRUST_PROXY = ON_VERCEL || process.env.TRUST_PROXY === "1";
const SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

// ---------- password ----------
// Either data/admin.json (npm run set-password) or the ADMIN_PASSWORD setting (Vercel).
function adminSecret() {
  const file = storage.readAdminFile();
  if (file && file.hash) return { kind: "file", file, key: "file:" + file.salt + file.hash };
  const env = process.env.ADMIN_PASSWORD || "";
  if (env.length >= 8) return { kind: "env", env, key: "env:" + env };
  return null;
}
function checkPassword(pw) {
  const a = adminSecret();
  if (!a || typeof pw !== "string" || !pw || pw.length > 200) return false;
  if (a.kind === "file") {
    const got = crypto.scryptSync(pw, a.file.salt, 64), want = Buffer.from(a.file.hash, "hex");
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  const got = crypto.createHash("sha256").update(pw).digest(), want = crypto.createHash("sha256").update(a.env).digest();
  return crypto.timingSafeEqual(got, want);
}

// ---------- sessions ----------
// A signed token (expiry + random + HMAC), so any of Vercel's servers can check it.
// The signing key comes from SESSION_SECRET or the password itself: changing the password ends every login.
function signKey() {
  const a = adminSecret();
  return crypto.createHash("sha256").update("rk-session|" + (process.env.SESSION_SECRET || "") + "|" + (a ? a.key : "")).digest();
}
const hmac = (s) => crypto.createHmac("sha256", signKey()).update(s).digest("hex");
function newToken() {
  const body = (Date.now() + SESSION_HOURS * 3600000) + "." + crypto.randomBytes(16).toString("hex");
  return body + "." + hmac(body);
}
function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function isAdmin(req) {
  if (!adminSecret()) return false;
  const t = cookies(req).rk_admin || "";
  const m = /^(\d{13})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(t);
  if (!m || Number(m[1]) < Date.now()) return false;
  const want = Buffer.from(hmac(m[1] + "." + m[2]), "hex"), got = Buffer.from(m[3], "hex");
  return crypto.timingSafeEqual(want, got);
}
const cookieLine = (value, maxAge) => `rk_admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${SECURE ? "; Secure" : ""}`;
function ipOf(req) {
  const f = TRUST_PROXY && (req.headers["x-real-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim());
  return f || req.socket?.remoteAddress || "?";
}
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

// ---------- cleaning: everything saved passes through here ----------
const ARTS = ["pillar", "floral", "jar", "flower", "urli", "poker", "bubble", "daisy"];
const BADGES = ["", "NEW", "BEST SELLER", "LIMITED", "SALE"];
const S = (v, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const T = (v, max = 600) => (typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, max) : "");
const N = (v, max = 1e7) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const B = (v) => v === true;
const IMG = (v) => (typeof v === "string" && /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(v) ? v : "");
// The words on the moving banners, used until the owner writes their own. The third one is kept but
// not shown: its floating daisies are the opening of the front page now.
const BANNERS = [
  { title: "For pooja and Diwali", text: "Laxmi Ganesh jars and diya urlis, poured and finished by hand." },
  { title: "A gift that glows", text: "Bubble candles, and a glass candle with two red hearts." },
  { title: "For a bowl of water", text: "Scented red daisies that float and glow." },
];
// The shop has no bag any more. Answers saved before that still mention it, so they are read as the new ones.
const OLD_ANSWERS = [
  [/^Add candles to your bag and press Order on WhatsApp\. Your order is typed out for you\./, "Open a candle and press Buy now. WhatsApp opens with your order typed out."],
  [/Add them to your bag or message us, and we will share the price\./, "Press Ask the price and we will share it on WhatsApp."],
];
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
    whatsapp: S(st.whatsapp, 20).replace(/\D/g, "").replace(/^0?(\d{10})$/, "91$1"), // WhatsApp links need the 91
    instagram: S(st.instagram, 60).replace(/[^\w.]/g, ""),
    city: S(st.city, 80),
    heroEyebrow: S(st.heroEyebrow, 80),
    heroTitle: S(st.heroTitle, 80),
    heroText: S(st.heroText, 220),
    heroButton: S(st.heroButton, 30),
    heroImage: IMG(st.heroImage),
    heroStyle: ["festive", "plain", "none"].includes(st.heroStyle) ? st.heroStyle : "festive",
    storyTitle: S(st.storyTitle, 100),
    storyText: T(st.storyText, 900),
    storyImage: IMG(st.storyImage),
    banners: BANNERS.map((b, i) => { const x = Array.isArray(st.banners) && st.banners[i]; return x ? { title: S(x.title, 60), text: S(x.text, 160) } : b; }),
    categories: [...new Set(arr(st.categories, 12).map((c) => S(c, 40)).filter(Boolean))],
  };
  // one photo per category, for the banner slides and category tiles
  const shots = st.categoryPhotos && typeof st.categoryPhotos === "object" ? st.categoryPhotos : {};
  settings.categoryPhotos = Object.fromEntries(settings.categories.map((c) => [c, IMG(Object.hasOwn(shots, c) ? shots[c] : "")]).filter(([, u]) => u));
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
        image: IMG(x.image), // the candle burning
        imageOff: IMG(x.image) ? IMG(x.imageOff) : "", // the same photo before lighting, if there is one
        art: x.art === "" || ARTS.includes(x.art) ? x.art : "pillar", // the shop's own picture, when no photo is uploaded
        color: typeof x.color === "string" && /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color : "#FFF6E4",
      };
    })
    .filter((x) => x.name);
  const cid = ids(), codes = new Set();
  const coupons = arr(s.coupons, 30)
    .map((c) => {
      c = c || {};
      const kind = c.kind === "amount" ? "amount" : "percent";
      return {
        id: cid(c.id),
        code: S(c.code, 30).toUpperCase().replace(/[^A-Z0-9-]/g, ""),
        kind,
        value: N(c.value, kind === "percent" ? 90 : 1e6),
        min: N(c.min),
        ends: typeof c.ends === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.ends) ? c.ends : "",
        active: B(c.active),
      };
    })
    .filter((c) => c.code && c.value && !codes.has(c.code) && codes.add(c.code));
  const faq = arr(s.faq, 20).map((f) => ({ q: S(f && f.q, 160), a: OLD_ANSWERS.reduce((t, [was, now]) => t.replace(was, now), T(f && f.a, 700)) })).filter((f) => f.q && f.a);
  return { settings, announcements, popup, coupons, products, faq, updatedAt: new Date().toISOString() };
}

// ---------- helpers ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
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
  const host = req.headers["x-forwarded-host"] && TRUST_PROXY ? req.headers["x-forwarded-host"] : req.headers.host;
  try { return new URL(o).host === host; } catch { return false; }
}
function imageType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "webp";
  return null;
}
async function serveFile(res, file, cache, range) {
  try {
    const data = await fsp.readFile(file);
    // iPhones ask for films in pieces and will not play one without this
    const m = /^bytes=(\d*)-(\d*)$/.exec(range || "");
    if (m && (m[1] || m[2])) {
      const from = m[1] ? Number(m[1]) : Math.max(0, data.length - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1;
      if (from > to) return send(res, 416, "", "text/plain", { "Content-Range": `bytes */${data.length}` });
      return send(res, 206, data.subarray(from, to + 1), TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", { "Cache-Control": cache, "Accept-Ranges": "bytes", "Content-Range": `bytes ${from}-${to}/${data.length}` });
    }
    send(res, 200, data, TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", { "Cache-Control": cache });
  } catch { send(res, 404, "Not found", "text/plain; charset=utf-8"); }
}
const NO_SAVE = "Saving is not set up yet. In Vercel, open the project → Storage → add Upstash Redis, connect it to this project, then redeploy.";

// ---------- api ----------
async function api(req, res, route) {
  if (req.method !== "GET" && (!sameOrigin(req) || !String(req.headers["content-type"] || "").startsWith("application/json")))
    return json(res, 403, { error: "Request refused." });

  if (route === "/api/store" && req.method === "GET") {
    const store = clean(await storage.getStore());
    if (!isAdmin(req)) delete store.coupons; // customers have to know a code, they cannot list them
    return json(res, 200, store);
  }
  if (route === "/api/me" && req.method === "GET") return json(res, 200, { admin: isAdmin(req), passwordSet: !!adminSecret(), canSave: storage.canSave });

  if (route === "/api/login" && req.method === "POST") {
    const key = sha(ipOf(req));
    const f = await storage.failCount(key);
    if (f.n >= MAX_FAILS) return json(res, 429, { error: `Too many wrong tries. Try again in ${Math.max(1, Math.ceil(f.ttl / 60))} minutes.` });
    if (!adminSecret()) return json(res, 400, { error: ON_VERCEL ? "No admin password is set. In Vercel, add ADMIN_PASSWORD (at least 8 characters) under Settings → Environment Variables, then redeploy." : "No admin password is set yet. Run: npm run set-password" });
    let body; try { body = await readBody(req, 4096); } catch { return json(res, 400, { error: "Bad request." }); }
    if (!checkPassword(body.password)) {
      const n = await storage.failAdd(key, LOCK_MIN * 60);
      if (n >= MAX_FAILS) await storage.failLock(key, LOCK_MIN * 60);
      return json(res, 401, { error: n >= MAX_FAILS ? `Wrong password. Locked for ${LOCK_MIN} minutes.` : "Wrong password." });
    }
    await storage.failClear(key);
    return json(res, 200, { ok: true }, { "Set-Cookie": cookieLine(newToken(), SESSION_HOURS * 3600) });
  }

  if (route === "/api/logout" && req.method === "POST") return json(res, 200, { ok: true }, { "Set-Cookie": cookieLine("", 0) });

  // everything below needs the admin
  if (!isAdmin(req)) return json(res, 401, { error: "Please log in again." });
  if (!storage.canSave) return json(res, 503, { error: NO_SAVE });

  if (route === "/api/store" && req.method === "PUT") {
    let body; try { body = await readBody(req, 2 * 1024 * 1024); } catch { return json(res, 400, { error: "Could not read the changes." }); }
    const next = clean(body);
    await storage.putStore(next);
    return json(res, 200, next);
  }

  if (route === "/api/upload" && req.method === "POST") {
    let body; try { body = await readBody(req, 4 * 1024 * 1024); } catch { return json(res, 413, { error: "That photo is too large. Try a smaller one." }); }
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ""));
    if (!m) return json(res, 400, { error: "Please choose a JPG, PNG or WebP photo." });
    const buf = Buffer.from(m[2], "base64");
    const ext = imageType(buf);
    if (!ext) return json(res, 400, { error: "That file is not a photo we can use." });
    const name = crypto.randomBytes(16).toString("hex") + "." + ext;
    await storage.putUpload(name, buf);
    return json(res, 200, { url: "/uploads/" + name });
  }

  return json(res, 404, { error: "Not found." });
}

// ---------- handler ----------
async function handler(req, res) {
  try {
    const url = new URL(req.url, "http://x");
    // On Vercel, vercel.json sends /api/* and /uploads/* here as /api/index?__route=<original path>.
    let route = decodeURIComponent(url.pathname);
    if (route === "/api/index" && url.searchParams.get("__route")) route = url.searchParams.get("__route");
    if (route.startsWith("/api/")) return await api(req, res, route);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed", "text/plain");
    if (route.startsWith("/uploads/")) {
      const name = route.slice(9);
      if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(name)) return send(res, 404, "Not found", "text/plain");
      const buf = await storage.getUpload(name);
      if (!buf) return send(res, 404, "Not found", "text/plain");
      return send(res, 200, buf, TYPES["." + name.split(".").pop()], { "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" });
    }
    if (route === "/" || route === "/index.html" || route === "/shop" || route === "/help" || /^\/p\/[^/]+$/.test(route)) return serveFile(res, path.join(PUB, "index.html"), "no-cache");
    if (route === "/admin" || route === "/admin/" || route === "/admin.html") return serveFile(res, path.join(PUB, "admin.html"), "no-store");
    const file = path.resolve(PUB, route.slice(1));
    if (!file.startsWith(PUB + path.sep)) return send(res, 404, "Not found", "text/plain");
    return serveFile(res, file, /^\/(img|film)\//.test(route) ? "public, max-age=86400" : "no-cache", req.headers.range);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: e.message && e.message.startsWith("Database error") ? "The database did not answer. Please try again." : "Something went wrong." });
  }
}

module.exports = handler;
module.exports.adminSecret = adminSecret;
