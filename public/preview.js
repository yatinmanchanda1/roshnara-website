// Runs only inside the admin's preview (/?preview=1 in a frame). It takes the unsaved shop from the admin,
// draws it with the real shop page, then scrolls to and outlines the place being edited. Nothing here is saved or sent.
const $ = (id) => document.getElementById(id);
const home = location.origin;
const tell = (type, more) => parent.postMessage({ rk: type, ...more }, home);
let shop, raw = null, spot = null, models = "", started = false, lastSpot = "";

/** What the server does to a shop when it is saved (clean() in app.js), as far as customers can see it. */
function tidy(d) {
  const s = JSON.parse(JSON.stringify(d));
  s.settings.brand = s.settings.brand.trim() || "Roshnara";
  s.announcements.forEach((a, i) => { a.at = i; a.text = a.text.trim(); });
  s.announcements = s.announcements.filter((a) => a.text);
  s.faq.forEach((f, i) => { f.at = i; });
  s.faq = s.faq.filter((f) => f.q.trim() && f.a.trim());
  for (const p of s.products) {
    p.name = p.name.trim() || "New product";
    if (!p.price || p.salePrice >= p.price) p.salePrice = 0;
  }
  return s;
}
let S = null;
/** The 3D banner and the new candle are built once per page load: when their candles change, the page loads again. */
function modelKey(s) {
  const on = s.products.filter((p) => !p.hidden), fresh = on.find((p) => p.badge === "NEW"), st = s.settings;
  const hero = st.heroStyle === "none" || st.heroImage ? [] : on.filter((p) => !p.soldOut).slice(0, 7);
  return JSON.stringify([st.heroStyle, st.heroImage, hero.map((p) => [p.id, p.art, p.color]), fresh && [fresh.id, fresh.art, fresh.color, fresh.image]]);
}

export function connect(api) {
  shop = api;
  return new Promise((resolve) => {
    addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== home || !e.data || e.data.rk !== "shop") return;
      raw = e.data.shop; spot = e.data.spot;
      const next = tidy(raw), key = modelKey(next);
      if (!S) { S = next; models = key; return resolve(S); }
      S = next;
      if (!started) return; // ready() draws the newest one
      if (key !== models) { clearTimeout(connect.t); connect.t = setTimeout(() => location.reload(), 500); return; }
      clearTimeout(connect.t);
      if (e.data.drawn) shop.update(S);
      show();
    });
    tell("hello");
  });
}
export function ready() {
  started = true;
  if (modelKey(S) !== models) return location.reload();
  shop.update(S); show();
  // the admin's page keeps the place in view while pictures and fonts are still arriving
  setTimeout(() => { lastSpot = ""; show(); }, 700);
}

/** The same answers as /api/offer, from the unsaved codes. */
export function offer(code) {
  const c = S.coupons.find((x) => x.code === code), today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  if (c && c.value && c.active && (!c.ends || c.ends >= today)) return { ok: true, code, kind: c.kind, value: c.kind === "percent" ? Math.min(90, c.value) : c.value, min: c.min };
  if (c) return { ok: false, reason: c.active && c.value ? "ended" : "off" };
  if (S.popup.active && S.popup.code === code) return { ok: true, code, kind: "manual", value: 0, min: 0 };
  return { ok: false, reason: "unknown" };
}

const card = (id) => $("shopGrid").querySelector(`[data-view="${CSS.escape(id)}"]`)?.closest(".pc");
/** A bag big enough for the offer code being edited. */
function sampleBag(min) {
  const p = S.products.find((x) => !x.hidden && !x.soldOut && x.price);
  return p ? { [p.id]: Math.min(99, Math.max(1, Math.ceil((min || 0) / (p.salePrice || p.price)))) } : {};
}
/** Opens and finds the place on the page. */
function find({ place, id }, fresh) {
  if (place !== "view") $("qv").close();
  if (place !== "popup") $("pop").close();
  if (place !== "bag" && !$("bag").hidden) shop.closeDrawers();
  switch (place) {
    case "card": if (fresh) shop.everything(); return id ? card(id) : $("shopGrid");
    case "best": if (fresh) shop.everything(); if (id) shop.turnTo(id); return id && !$("bestGrid").hidden ? $("bestGrid").querySelector(`[data-view="${CSS.escape(id)}"]`)?.closest(".pc") : $("best");
    case "new": return (id && $("new").querySelector(`.new-more [data-view="${CSS.escape(id)}"]`)?.closest(".pc")) || $("new");
    case "view": if (!S.products.some((p) => p.id === id && !p.hidden)) { $("qv").close(); return null; } shop.quickView(id); return $("qv").querySelector(".qv-txt");
    case "bar": { const i = S.announcements.filter((a) => a.active).findIndex((a) => a.at === id); if (i >= 0) shop.message(i); return $("ann"); }
    case "popup": shop.showBox("pop"); return $("pop");
    case "bag": { const c = S.coupons.find((x) => x.id === id); shop.bagWith(sampleBag(c && c.min), c ? c.code : ""); if ($("bag").hidden || $("bag").classList.contains("closing")) shop.openDrawer("bag"); return $("bagFoot"); }
    case "header": return $("top");
    case "hero": return $("hero");
    case "contact": return $("contact");
    case "footer": return document.querySelector(".foot-in");
    case "tagline": return $("tagline");
    case "cats": return $("shopTabs");
    case "story": return $("storyH");
    case "storyText": return $("storyText");
    case "faq": { const i = S.faq.findIndex((f) => f.at === id), d = $("faqList").children[i]; if (d) d.open = true; return d || $("faq"); }
  }
}
function show() {
  if (!spot) return;
  const now = JSON.stringify(spot), fresh = now !== lastSpot; lastSpot = now;
  const el = find(spot, fresh);
  document.querySelectorAll(".pv-hit").forEach((x) => x !== el && x.classList.remove("pv-hit"));
  if (!el || el.hidden) return;
  el.classList.add("pv-hit");
  if (el.closest("dialog,.drawer")) return;
  if (spot.place === "bar" || spot.place === "header") { if (fresh) scrollTo({ top: 0, behavior: "instant" }); return; }
  const r = el.getBoundingClientRect(), seen = r.top < innerHeight * 0.7 && r.bottom > innerHeight * 0.3;
  if (fresh || !seen) scrollTo({ top: scrollY + r.top - (r.height > innerHeight * 0.8 ? 0 : (innerHeight - r.height) / 2), behavior: "instant" }); // scrollIntoView would move the admin page too
}

const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "/preview.css"; document.head.append(css);
// Links that leave the shop stay put, so a test order is never sent by mistake.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a"); if (!a) return;
  const to = a.getAttribute("href") || "";
  if (to.startsWith("#") && to.length > 1) return;
  e.preventDefault();
  if (to === "/") scrollTo({ top: 0 });
  else shop.toast(`Preview: on the website this opens ${to.includes("wa.me") ? "WhatsApp" : "Instagram"}.`);
}, true);
