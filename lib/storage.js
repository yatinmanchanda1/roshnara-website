// Where the website keeps its data.
// - On your computer (or any server with a disk): files in data/ and uploads/.
// - On Vercel: an Upstash Redis database (Vercel → Storage → Upstash Redis), because Vercel
//   cannot write files. Without one, Vercel shows the shop from data/store.default.json and
//   the admin page can log in but cannot save.
"use strict";
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const UP = path.join(ROOT, "uploads");
const STORE = path.join(DATA, "store.json");
const SEED = path.join(DATA, "store.default.json");
const ADMIN = path.join(DATA, "admin.json");

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const MODE = KV_URL && KV_TOKEN ? "redis" : process.env.VERCEL ? "readonly" : "files";

async function redis(...cmd) {
  const r = await fetch(KV_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok || j.error) throw new Error("Database error: " + (j.error || r.status));
  return j.result;
}

const seed = () => JSON.parse(fs.readFileSync(SEED, "utf8"));

async function getStore() {
  if (MODE === "redis") {
    const v = await redis("GET", "rk:store");
    return v ? JSON.parse(v) : seed();
  }
  if (MODE === "files") {
    try { return JSON.parse(await fsp.readFile(STORE, "utf8")); } catch { return seed(); }
  }
  return seed();
}

async function putStore(obj) {
  const text = JSON.stringify(obj, null, 2);
  if (MODE === "redis") {
    const old = await redis("GET", "rk:store");
    if (old) await redis("SET", "rk:store:backup", old);
    await redis("SET", "rk:store", text);
    return;
  }
  if (MODE === "files") {
    await fsp.mkdir(DATA, { recursive: true });
    try { await fsp.copyFile(STORE, path.join(DATA, "store.backup.json")); } catch {}
    const tmp = STORE + ".tmp";
    await fsp.writeFile(tmp, text);
    await fsp.rename(tmp, STORE);
    return;
  }
  throw new Error("NO_STORAGE");
}

async function putUpload(name, buf) {
  if (MODE === "redis") return redis("SET", "rk:img:" + name, buf.toString("base64"));
  if (MODE === "files") {
    await fsp.mkdir(UP, { recursive: true });
    return fsp.writeFile(path.join(UP, name), buf);
  }
  throw new Error("NO_STORAGE");
}

async function getUpload(name) {
  if (MODE === "redis") {
    const v = await redis("GET", "rk:img:" + name);
    return v ? Buffer.from(v, "base64") : null;
  }
  if (MODE === "files") {
    try { return await fsp.readFile(path.join(UP, name)); } catch { return null; }
  }
  return null;
}

// Wrong-password counter. Redis keeps it across Vercel's servers; elsewhere memory is enough.
const memFails = new Map();
async function failCount(key) {
  if (MODE === "redis") {
    const [n, ttl] = await Promise.all([redis("GET", "rk:fail:" + key), redis("TTL", "rk:fail:" + key)]);
    return { n: Number(n) || 0, ttl: Math.max(0, Number(ttl) || 0) };
  }
  const f = memFails.get(key);
  if (!f || f.until <= Date.now()) return { n: 0, ttl: 0 };
  return { n: f.n, ttl: Math.ceil((f.until - Date.now()) / 1000) };
}
async function failAdd(key, windowSec) {
  if (MODE === "redis") {
    const n = await redis("INCR", "rk:fail:" + key);
    if (n === 1) await redis("EXPIRE", "rk:fail:" + key, windowSec);
    return n;
  }
  const f = memFails.get(key);
  const live = f && f.until > Date.now();
  const n = (live ? f.n : 0) + 1;
  memFails.set(key, { n, until: live ? f.until : Date.now() + windowSec * 1000 });
  return n;
}
async function failLock(key, lockSec) {
  if (MODE === "redis") return redis("EXPIRE", "rk:fail:" + key, lockSec);
  const f = memFails.get(key);
  if (f) f.until = Date.now() + lockSec * 1000;
}
async function failClear(key) {
  if (MODE === "redis") return redis("DEL", "rk:fail:" + key);
  memFails.delete(key);
}

// The admin password: data/admin.json (set with `npm run set-password`) or ADMIN_PASSWORD.
function readAdminFile() {
  if (MODE !== "files") return null;
  try { return JSON.parse(fs.readFileSync(ADMIN, "utf8")); } catch { return null; }
}

module.exports = { MODE, canSave: MODE !== "readonly", getStore, putStore, putUpload, getUpload, failCount, failAdd, failLock, failClear, readAdminFile };
