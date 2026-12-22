// Roshnara shop: reads products and offers from /api/store and draws the page.
// Everything that comes from the store is escaped before it touches the page.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // The admin shows this same page beside its forms (/?preview=1) and sends it the changes that are not saved yet: see preview.js.
  const PREVIEW = parent !== window && new URLSearchParams(location.search).has("preview");
  let preview = null;
  const store = PREVIEW ? { get: (k, d) => d, set() {} } : { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  let S = null; // the store from the server
  let products = [];
  let bag = store.get("rk_bag", {}); // id -> qty
  let shopCat = "All", query = "", bestCat = "All";

  const priceNow = (p) => (p.salePrice ? p.salePrice : p.price);
  const priceHtml = (p) => !p.price ? `<span>Price on request</span>`
    : p.salePrice ? `<s>${rs(p.price)}</s><span class="now">${rs(p.salePrice)}</span>` : `<span>${rs(p.price)}</span>`;
  let stage = null, no3d = false; // the 3D scenes (stage.js); if they cannot run, drawings are used instead
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pic = (p, o = {}) => p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`
    : no3d ? RArt.draw(p.art, p.color)
    : `<canvas data-art="${esc(p.art)}" data-color="${esc(p.color)}" data-ground="${o.ground || RArt.ground(p.art)}"${o.small ? ` data-size="s"` : ""}${o.live ? ` data-live="1"` : ""}${o.lit ? ` data-lit="1"` : ""} aria-hidden="true"></canvas>`;
  const mount = (el) => { if (stage) stage.mount(el); };
  const badgeHtml = (p) => {
    const b = [];
    if (p.soldOut) b.push(`<span class="badge out">Sold out</span>`);
    if (p.badge) b.push(`<span class="badge ${esc(p.badge.split(" ")[0].toLowerCase())}">${esc(p.badge)}</span>`);
    else if (p.salePrice) b.push(`<span class="badge sale">Sale</span>`);
    return b.length ? `<div class="badges">${b.join("")}</div>` : "";
  };
  const addBtn = (p, cls = "btn add") => `<button class="${cls}" type="button" data-add="${esc(p.id)}" ${p.soldOut ? "disabled" : ""}>${p.soldOut ? "Sold out" : "Add to bag"}</button>`;
  const card = (p) => `<article class="pc${p.soldOut ? " out" : ""}">
    <button class="ph" type="button" data-view="${esc(p.id)}" aria-label="View ${esc(p.name)}" style="background:${RArt.ground(p.art)}">${pic(p, { live: true, lit: !p.soldOut })}</button>
    ${badgeHtml(p)}
    <h3><button type="button" data-view="${esc(p.id)}">${esc(p.name)}</button></h3>
    ${p.pack ? `<p class="pack">${esc(p.pack)}</p>` : ""}
    <div class="pc-buy"><p class="price">${priceHtml(p)}</p>${addBtn(p)}</div>
  </article>`;

  const waNumber = () => S.settings.whatsapp;
  const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
  const igLink = () => `https://www.instagram.com/${S.settings.instagram}/`;

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- announcement bar ----------
  function announcements(at = 0) {
    const list = S.announcements.filter((a) => a.active);
    const bar = $("ann");
    clearInterval(announcements.t);
    if (!list.length) { bar.hidden = true; return; }
    bar.hidden = false;
    let i = Math.min(at, list.length - 1);
    const show = () => { $("annText").textContent = list[i].text; };
    const step = (d) => { i = (i + d + list.length) % list.length; show(); };
    show();
    $("annPrev").hidden = $("annNext").hidden = list.length < 2;
    $("annPrev").onclick = () => step(-1);
    $("annNext").onclick = () => step(1);
    if (!PREVIEW && list.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) announcements.t = setInterval(() => step(1), 5000);
  }

  // ---------- static texts ----------
  function texts() {
    const st = S.settings;
    $("brand").textContent = st.brand.toUpperCase();
    document.documentElement.classList.toggle("photo-hero", !!st.heroImage);
    const style = st.heroStyle || "festive"; // festive | plain | none (chosen in the admin)
    $("hero").hidden = style === "none";
    $("hero").classList.toggle("plain", style === "plain");
    headerLook();
    $("heroEyebrow").textContent = st.heroEyebrow;
    $("heroTitle").textContent = st.heroTitle || st.brand;
    $("heroText").textContent = st.heroText;
    $("heroBtn").textContent = st.heroButton || "Shop now";
    if (st.heroImage) {
      const art = $("heroArt"); art.classList.add("photo");
      art.innerHTML = `<img src="${esc(st.heroImage)}" alt="">`;
    }
    $("tagline").textContent = st.tagline;
    $("storyH").textContent = st.storyTitle;
    $("storyText").innerHTML = st.storyText.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join("");
    $("footTag").textContent = st.tagline;
    $("footCity").textContent = st.city;
    const phone = st.whatsapp.replace(/^91(?=\d{10}$)/, "").replace(/^(\d{5})(\d{5})$/, "$1 $2");
    $("footPhone").textContent = "WhatsApp " + phone;
    $("footIg2").textContent = "@" + st.instagram;
    $("contact").innerHTML = `<span>WhatsApp <b>${esc(phone)}</b></span> <span>Instagram <b>@${esc(st.instagram)}</b></span>`;
    $("vipWa").href = waLink(`Hello ${st.brand}! Please add me to your offers list.`);
    $("footWa2").href = waLink(`Hello ${st.brand}!`);
    $("vipIg").href = $("footIg2").href = igLink();
    $("year").textContent = new Date().getFullYear();
  }

  // ---------- categories ----------
  function cats() {
    const used = S.settings.categories.filter((c) => products.some((p) => p.category === c));
    const links = used.map((c) => `<a href="#shop" data-cat="${esc(c)}">${esc(c)}</a>`).join("");
    const hasNew = products.some((p) => p.badge === "NEW"), hasBest = products.some((p) => p.bestseller);
    const top = `${hasNew ? `<a href="#new">New</a>` : ""}${hasBest ? `<a href="#best">Bestsellers</a>` : ""}`;
    $("navCats").innerHTML = top + links;
    $("menuList").innerHTML = `<li><a href="#shop" data-cat="All">Shop all</a></li>${used.map((c) => `<li><a href="#shop" data-cat="${esc(c)}">${esc(c)}</a></li>`).join("")}${hasNew ? `<li><a href="#new">New</a></li>` : ""}${hasBest ? `<li><a href="#best">Bestsellers</a></li>` : ""}<li><a href="#order">How to order</a></li><li><a href="#faq">Questions</a></li>`;
    $("footCats").innerHTML = used.map((c) => `<li><a href="#shop" data-cat="${esc(c)}">${esc(c)}</a></li>`).join("");
    const tile = (c, list) => `<button type="button" data-shopcat="${esc(c)}" aria-pressed="${c === shopCat}">${esc(c === "All" ? "Everything" : c)}<small>${list.length}</small></button>`;
    $("shopTabs").innerHTML = products.length ? tile("All", products) + used.map((c) => tile(c, products.filter((p) => p.category === c))).join("") : "";
  }

  // ---------- grids ----------
  function newArrivals() {
    const list = products.filter((p) => p.badge === "NEW"), sec = $("new"), p = list[0];
    sec.hidden = !p;
    if (!p) return;
    sec.classList.toggle("water", p.art === "daisy" && !p.image);
    const g = RArt.ground(p.art), water = p.art === "daisy" && !p.image;
    const [cr, cg, cb] = [1, 3, 5].map((i) => parseInt(g.slice(i, i + 2), 16));
    sec.classList.toggle("pale", !water && cr * 0.3 + cg * 0.59 + cb * 0.11 > 150); // dark words on a light wall
    sec.style.setProperty("--ground", water ? "#0A1416" : g);
    sec.innerHTML = `<div class="new-pic">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}">` : no3d ? RArt.draw(p.art, p.color) : `<canvas id="new3d" aria-hidden="true"></canvas>`}</div>
      <div class="new-in"><p class="new-flag">New in ${esc(p.category || "the shop")}</p><h2 id="newH">${esc(p.name)}</h2><p>${esc(p.description)}</p>
      <p class="price big">${priceHtml(p)}${p.pack ? ` <small>${esc(p.pack)}</small>` : ""}</p>
      <div class="new-row">${addBtn(p, "btn light")}<button class="textbtn" type="button" data-view="${esc(p.id)}">See it closer</button></div></div>
      ${list.length > 1 ? `<div class="new-more pgrid">${list.slice(1, 5).map(card).join("")}</div>` : ""}`;
  }
  let bestList = [], bestAt = 0, turntable = null, onThali = "", turnFirst = 0;
  function best() {
    const all = products.filter((p) => p.bestseller);
    const sec = $("best");
    if (!all.length) { sec.hidden = true; return; }
    sec.hidden = false;
    const cs = ["All", ...S.settings.categories.filter((c) => all.some((p) => p.category === c))];
    if (!cs.includes(bestCat)) bestCat = "All";
    $("bestTabs").innerHTML = cs.map((c) => `<button type="button" data-bestcat="${esc(c)}" aria-pressed="${c === bestCat}">${esc(c)}</button>`).join("");
    bestList = all.filter((p) => bestCat === "All" || p.category === bestCat).slice(0, 12);
    const models = JSON.stringify(bestList.map((p) => [p.id, p.art, p.color])), same = models === onThali; // a new price or name does not need new models
    onThali = models; if (!same) bestAt = 0;
    $("railPrev").hidden = $("railNext").hidden = bestList.length < 2;
    $("bestGrid").hidden = !no3d; $("thali").hidden = $("bestFront").hidden = no3d;
    if (no3d) $("bestGrid").innerHTML = bestList.map(card).join("");
    else { bestFront(bestAt); if (turntable && !same) turntable.set(bestList); }
  }
  /** The words under the thali: whichever candle has turned to the front. */
  function bestFront(i) {
    bestAt = i;
    const p = bestList[i];
    if (!p) return;
    $("bestFront").innerHTML = `${badgeHtml(p)}<h3><button type="button" data-view="${esc(p.id)}">${esc(p.name)}</button></h3><p class="pack">${esc(p.pack)}</p><p class="price">${priceHtml(p)}</p>${addBtn(p, "btn")}`;
  }
  function shop() {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => (shopCat === "All" || p.category === shopCat)
      && (!q || [p.name, p.category, p.pack, p.description].join(" ").toLowerCase().includes(q)));
    $("shopGrid").innerHTML = list.length ? list.map(card).join("") : `<p class="empty">${q ? `No candles match "${esc(query.trim())}". Try another word, or message us on WhatsApp.` : "New candles are being poured. Message us on WhatsApp to ask what is ready."}</p>`;
    mount($("shopGrid"));
    $("shopCount").classList.toggle("sr", !q); // the filters already show their own numbers
    $("shopCount").textContent = `${list.length} ${list.length === 1 ? "candle" : "candles"}${q ? ` for "${query.trim()}"` : ""}${shopCat !== "All" ? ` in ${shopCat}` : ""}`;
    document.querySelectorAll("[data-shopcat]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.shopcat === shopCat));
  }
  function faq() {
    const sec = $("faq");
    sec.hidden = !S.faq.length;
    $("faqList").innerHTML = S.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
  }

  // ---------- bag ----------
  function cleanBag() {
    for (const id of Object.keys(bag)) {
      const p = products.find((x) => x.id === id);
      if (!p || p.soldOut || !(bag[id] > 0)) delete bag[id];
      else bag[id] = Math.min(99, Math.floor(bag[id]));
    }
    store.set("rk_bag", bag);
  }
  function drawBag() {
    cleanBag();
    const items = Object.entries(bag).map(([id, q]) => ({ p: products.find((x) => x.id === id), q }));
    const n = items.reduce((s, i) => s + i.q, 0);
    $("bagCount").hidden = !n; $("bagCount").textContent = n;
    $("bagItems").innerHTML = items.length ? items.map(({ p, q }) => `<div class="bi">
      <div class="th" style="background:${RArt.ground(p.art)}">${pic(p, { small: true, lit: true })}</div>
      <div><b>${esc(p.name)}</b><small>${esc(p.pack)}</small><small>${p.price ? rs(priceNow(p)) : "Price on request"}</small>
        <div class="qty"><button type="button" data-q="${esc(p.id)}" data-d="-1" aria-label="One less ${esc(p.name)}">−</button><output>${q}</output><button type="button" data-q="${esc(p.id)}" data-d="1" aria-label="One more ${esc(p.name)}">+</button></div></div>
      <button class="rm" type="button" data-rm="${esc(p.id)}">Remove</button></div>`).join("")
      : `<p class="bag-empty">Your bag is empty.<br>Add a candle to start your order.</p>`;
    $("bagFoot").hidden = !items.length;
    const sum = items.reduce((s, { p, q }) => s + priceNow(p) * q, 0);
    const ask = items.some(({ p }) => !p.price);
    $("subtotal").textContent = rs(sum) + (ask ? " +" : "");
    $("bagNote").textContent = ask ? "Some candles are priced on request. We confirm the final total and delivery charge on WhatsApp." : "We confirm the final total and delivery charge on WhatsApp.";
    mount($("bagItems"));
    const cut = offerCut(sum, items.length);
    $("subtotal").parentElement.classList.toggle("minor", cut > 0);
    $("offRow").hidden = $("totalRow").hidden = !cut;
    if (cut) { $("offName").textContent = `${offer.code}, ${offerName(offer)}`; $("offAmount").textContent = "−" + rs(cut); $("total").textContent = rs(sum - cut) + (ask ? " +" : ""); }
    const text = orderText(items, sum, cut);
    $("orderWa").href = waLink(text);
    // the same message, shown in the "how to order" section
    const sample = products.filter((p) => !p.soldOut).slice(0, 2).map((p, i) => ({ p, q: i + 1 }));
    $("chatText").textContent = (items.length ? text : orderText(sample, sample.reduce((s, { p, q }) => s + priceNow(p) * q, 0), 0, true)).trim();
    $("chatNote").textContent = items.length ? "This is your message, typed out and ready to send." : "An example. Your own order appears here as you fill your bag.";
    $("chatBag").hidden = !items.length;
  }
  // ---------- offer code ----------
  // The server says whether the typed code is running; the bag works out the money.
  let offer = null, askedCode = "";
  const offerName = (o) => (o.kind === "percent" ? `${o.value}% off` : `${rs(o.value)} off`);
  function codeSay(msg, bad) { const m = $("codeMsg"); m.hidden = !msg; m.textContent = msg; m.classList.toggle("bad", !!bad); }
  /** How much the code takes off this order, and the line under the code box. */
  function offerCut(sum, any) {
    if (!offer || !any) return 0;
    if (offer.kind === "manual") { codeSay("Code added. We take the offer off when we confirm your order."); return 0; }
    if (sum < offer.min) { codeSay(`Add ${rs(offer.min - sum)} more to use this code. It is for orders of ${rs(offer.min)} or more.`, true); return 0; }
    if (!sum) { codeSay("Code added. We work out the offer when we confirm your price."); return 0; }
    codeSay(`Code applied: ${offerName(offer)}.`);
    return offer.kind === "percent" ? Math.round(sum * offer.value / 100) : Math.min(sum, offer.value);
  }
  async function checkCode() {
    const code = $("code").value.trim().toUpperCase();
    if (code === askedCode) return;
    askedCode = code; offer = null; codeSay(""); drawBag();
    if (!code) return;
    let r;
    try {
      if (preview) r = preview.offer(code);
      else {
      const a = await fetch("/api/offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!a.ok) throw new Error(); r = await a.json();
      }
    } catch { if (askedCode === code) { askedCode = ""; codeSay("We could not check this code. Please try again.", true); } return; }
    if (askedCode !== code) return; // typed on since
    if (r.ok) { offer = r; drawBag(); }
    else codeSay(r.reason === "ended" ? "This offer has ended." : r.reason === "off" ? "This offer is not running right now." : "We do not know this code. Please check the spelling.", true);
  }
  function orderText(items, sum, cut, example) {
    let t = `Hello ${S.settings.brand}! I would like to order:\n`;
    for (const { p, q } of items) t += `• ${p.name}${p.pack ? ` (${p.pack})` : ""} × ${q}${p.price ? ` = ${rs(priceNow(p) * q)}` : " (price on request)"}\n`;
    if (sum) t += `Subtotal: ${rs(sum)}\n`;
    if (offer && !example) {
      if (cut) t += `Offer code: ${offer.code} (${offerName(offer)}, -${rs(cut)})\nTotal: ${rs(sum - cut)}\n`;
      else if (sum >= offer.min) t += `Offer code: ${offer.code}\n`;
    }
    return t;
  }
  /** A spark flies from the button to the bag. */
  function spark(from) {
    const a = from && from.getBoundingClientRect(), b = $("bagBtn").getBoundingClientRect();
    if (!a || still || !document.body.animate) return;
    const e = document.createElement("i"); e.className = "spark"; document.body.append(e);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = Math.max(30, b.top + b.height / 2), up = Math.min(y0, y1) - 60;
    const at = (t) => { const k = 1 - t; return `translate(${k * k * x0 + 2 * k * t * (x0 + x1) / 2 + t * t * x1}px,${k * k * y0 + 2 * k * t * up + t * t * y1}px) scale(${1.25 - 0.7 * t})`; };
    e.animate(Array.from({ length: 13 }, (_, i) => ({ transform: at(i / 12) })), { duration: 700, easing: "cubic-bezier(.45,.05,.55,1)" }).onfinish = () => { e.remove(); $("bagBtn").animate([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" }); };
  }
  function add(id, from) {
    const p = products.find((x) => x.id === id);
    if (!p || p.soldOut) return;
    bag[id] = (bag[id] || 0) + 1;
    drawBag();
    showHeader(); spark(from);
    toast(`${p.name} added to your bag`);
  }

  // ---------- drawers and dialogs ----------
  let lastFocus = null, closeUp = null;
  function openDrawer(id) {
    lastFocus = document.activeElement;
    clearTimeout(closeDrawers.t);
    for (const k of ["menu", "bag"]) { $(k).hidden = k !== id; $(k).classList.remove("closing"); }
    $("scrim").classList.remove("closing"); $("scrim").hidden = false;
    if (!PREVIEW) $(id).querySelector("[data-close]").focus(); // the preview must not take the cursor out of the admin's form
  }
  function closeDrawers() {
    const open = [$("scrim"), $("menu"), $("bag")].filter((e) => !e.hidden);
    if (!open.length) return;
    open.forEach((e) => e.classList.add("closing"));
    clearTimeout(closeDrawers.t);
    closeDrawers.t = setTimeout(() => open.forEach((e) => { e.hidden = true; e.classList.remove("closing"); }), still ? 0 : 230);
    if (lastFocus && !PREVIEW) lastFocus.focus({ preventScroll: true });
  }
  const showBox = (id) => { if (!PREVIEW) $(id).showModal(); else { $("qv").close(); $("pop").close(); $(id).setAttribute("open", ""); } };
  function quickView(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    const in3d = !!closeUp && !p.image;
    $("qvPic").style.background = RArt.ground(p.art);
    $("qv3d").hidden = $("qvLight").hidden = !in3d;
    $("qvStill").hidden = in3d; $("qvStill").innerHTML = in3d ? "" : p.image ? pic(p) : RArt.draw(p.art, p.color);
    $("qvLight").textContent = "Blow it out";
    $("qvCat").textContent = p.category;
    $("qvName").textContent = p.name;
    $("qvPack").textContent = p.pack;
    $("qvPrice").innerHTML = priceHtml(p);
    $("qvDesc").textContent = p.description;
    const b = $("qvAdd"); b.dataset.add = p.id; b.disabled = p.soldOut; b.textContent = p.soldOut ? "Sold out" : "Add to bag";
    showBox("qv");
    if (in3d) closeUp.show(p, RArt.ground(p.art));
  }
  function popup() {
    const o = S.popup;
    if (!PREVIEW && (!o.active || !o.title)) return;
    const key = "rk_pop_" + slug(o.title + o.code);
    if (store.get(key, false)) return;
    $("popCode").hidden = true;
    $("popEyebrow").textContent = o.eyebrow;
    $("popTitle").textContent = o.title;
    $("popText").textContent = o.text;
    $("popYes").textContent = o.button || "Yes, I want it";
    if (!PREVIEW) setTimeout(() => { if (!document.querySelector("dialog[open]")) $("pop").showModal(); }, 3500);
    $("popYes").onclick = async () => {
      store.set(key, true);
      if (o.code) {
        $("popCode").hidden = false; $("popCode").textContent = o.code;
        $("code").value = o.code; checkCode();
        if (PREVIEW) toast("Your code is added to your bag.");
        else try { await navigator.clipboard.writeText(o.code); toast("Code copied. It is also added to your bag."); } catch { toast("Your code is added to your bag."); }
        $("popYes").textContent = "Start shopping";
        $("popYes").onclick = () => $("pop").close();
      } else $("pop").close();
    };
    $("popNo").onclick = () => { store.set(key, true); $("pop").close(); };
  }

  // ---------- events ----------
  const goTo = (id) => { const el = $(id); if (el) scrollTo({ top: scrollY + el.getBoundingClientRect().top, behavior: still ? "auto" : "smooth" }); };
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button,a");
    if (!t) return;
    if (t.dataset.add) { add(t.dataset.add, t); if (t.id === "qvAdd") $("qv").close(); return; }
    if (t.dataset.view) return quickView(t.dataset.view);
    if (t.dataset.cat) { shopCat = t.dataset.cat; query = ""; $("q").value = ""; shop(); closeDrawers(); return; }
    if (t.dataset.shopcat) { shopCat = t.dataset.shopcat; shop(); return; }
    if (t.dataset.bestcat) { bestCat = t.dataset.bestcat; best(); return; }
    if (t.dataset.q) { bag[t.dataset.q] = (bag[t.dataset.q] || 0) + Number(t.dataset.d); drawBag(); return; }
    if (t.dataset.rm) { delete bag[t.dataset.rm]; drawBag(); return; }
    if (t.hasAttribute("data-close")) return closeDrawers();
    if (t.closest("#menu") && t.tagName === "A") closeDrawers();
  });
  $("scrim").addEventListener("click", closeDrawers);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (!$("menu").hidden || !$("bag").hidden)) closeDrawers(); });
  $("menuBtn").addEventListener("click", () => openDrawer("menu"));
  $("bagBtn").addEventListener("click", () => { drawBag(); openDrawer("bag"); });
  $("qvClose").addEventListener("click", () => $("qv").close());
  $("qv").addEventListener("click", (e) => { if (e.target === $("qv")) $("qv").close(); });
  $("code").addEventListener("input", () => { clearTimeout(checkCode.t); checkCode.t = setTimeout(checkCode, 450); });
  $("code").addEventListener("change", checkCode);
  $("searchBtn").addEventListener("click", () => { const f = $("searchForm"); f.hidden = !f.hidden; headerLook(); if (!f.hidden) $("q").focus(); });
  // The header is clear over the banner, solid below it. It steps aside while you scroll down
  // and comes back as soon as you scroll up.
  let lastY = 0;
  const bar = document.querySelector(".top");
  function showHeader() { bar.classList.remove("away"); }
  function headerLook() {
    const hero = $("hero"), y = Math.max(0, scrollY);
    bar.classList.toggle("clear", y < 20 && $("searchForm").hidden && hero && !hero.hidden);
    if (Math.abs(y - lastY) > 6) { bar.classList.toggle("away", y > lastY && y > 300 && $("searchForm").hidden && !bar.contains(document.activeElement)); lastY = y; }
  }
  // The story moves with the scroll.
  let storyP = 0;
  function onScroll() {
    headerLook();
    const box = $("story").querySelector(".pin").parentElement.getBoundingClientRect(), pin = document.querySelector(".pin"), run = $("story").classList.contains("run") ? innerHeight * 2.6 : 0;
    storyP = run ? Math.max(0, Math.min(1, (-box.top + innerHeight * 0.12) / (run + innerHeight * 0.05))) : 0;
    const at = storyP < 0.36 ? 0 : storyP < 0.62 ? 1 : 2;
    if (run) [...$("made").children].forEach((li, i) => li.classList.toggle("on", i === at));
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  headerLook();
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); query = $("q").value; shopCat = "All"; shop(); goTo("shop"); });
  $("q").addEventListener("input", () => { query = $("q").value; shop(); });
  $("railPrev").addEventListener("click", () => turntable && turntable.turn(-1));
  $("railNext").addEventListener("click", () => turntable && turntable.turn(1));
  $("thali").addEventListener("keydown", (e) => { if (turntable && e.key === "ArrowRight") turntable.turn(1); if (turntable && e.key === "ArrowLeft") turntable.turn(-1); });
  $("qvLight").addEventListener("click", () => { $("qvLight").textContent = closeUp.toggle() ? "Blow it out" : "Light it"; });
  $("chatBag").addEventListener("click", () => { drawBag(); openDrawer("bag"); });

  // ---------- 3D ----------
  function sceneStart() {
    const st = S.settings, hero = $("hero");
    if (!hero.hidden && !st.heroImage) {
      const items = products.filter((p) => !p.soldOut).slice(0, 7);
      if (items.length) {
        const touch = stage.touch;
        $("heroHint").textContent = touch ? "Tap a wick to light it" : "Touch a wick with your match";
        const api = stage.hero($("hero3d"), {
          items, style: st.heroStyle, onOpen: quickView,
          onLit: (v) => hero.style.setProperty("--lit", v.toFixed(3)),
          tag: (p, x) => { const t = $("heroTag"); t.classList.toggle("on", !!p); if (p) { p = products.find((x) => x.id === p.id) || p; t.innerHTML = `${esc(p.name)} <b>${p.price ? rs(priceNow(p)) : "Price on request"}</b>`; t.style.left = Math.max(110, Math.min(innerWidth - 110, x)) + "px"; } },
        });
        api.onAll = (all) => { $("lightAll").textContent = all ? "Blow them out" : "Light them all"; $("heroHint").hidden = all; };
        $("lightAll").onclick = () => api.lightAll(!api.allLit);
        $("heroFoot").hidden = false;
      }
    }
    const fresh = products.find((p) => p.badge === "NEW");
    if (fresh && $("new3d")) stage.whenNear($("new3d"), () => stage.spotlight($("new3d"), fresh, RArt.ground(fresh.art)));
    if (bestList.length) stage.whenNear($("thali3d"), () => { turntable = stage.thali($("thali3d"), "#E7DFD9", { onFront: bestFront, onOpen: (i) => quickView(bestList[i].id) }); turntable.set(bestList); if (turnFirst) turntable.to(turnFirst); });
    if (!stage.still) $("story").classList.add("run");
    onScroll();
    stage.whenNear($("story3d"), () => stage.story($("story3d"), "#240D0E", () => storyP));
    let view; const open3d = () => (view ||= stage.closeUp($("qv3d")));
    closeUp = { show: (...a) => open3d().show(...a), toggle: () => open3d().toggle() };
    mount(document);
  }
  function plainPictures() {
    no3d = true; stage = null; turntable = null; closeUp = null;
    document.documentElement.classList.add("no3d"); $("story").classList.remove("run"); $("heroFoot").hidden = true;
    cats(); newArrivals(); best(); shop(); drawBag(); onScroll();
  }
  document.addEventListener("rk-3d-lost", plainPictures);

  // ---------- start ----------
  async function start() {
    try {
      if (PREVIEW) { preview = await import("./preview.js"); S = await preview.connect(previewShop); }
      else {
        const r = await fetch("/api/store", { cache: "no-store" });
        if (!r.ok) throw new Error();
        S = await r.json();
      }
    } catch {
      document.querySelector("main").insertAdjacentHTML("afterbegin", `<p class="empty" style="padding:30px">The shop could not load. Please refresh the page.</p>`);
      return;
    }
    products = S.products.filter((p) => !p.hidden);
    texts(); announcements(); cats(); newArrivals(); best(); shop(); faq(); drawBag(); popup(); onScroll();
    if (location.hash.length > 1) goTo(location.hash.slice(1));
    // fade the header only on scroll, never on the first paint
    requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("anim")));
    try { stage = await import("./stage.js"); sceneStart(); } catch (e) { console.warn("3D is not available, showing drawings.", e); plainPictures(); }
    if (preview) preview.ready();
  }
  /** What preview.js may do with this page. */
  const previewShop = {
    update(next) {
      const canvas = $("new3d");
      S = next; products = S.products.filter((p) => !p.hidden);
      texts(); announcements(); cats(); newArrivals(); best(); shop(); faq(); popup(); drawBag();
      if (canvas && $("new3d")) $("new3d").replaceWith(canvas); // keep the running 3D scene
      if (stage) mount($("new"));
      if (stage) mount($("bestGrid"));
    },
    message: (i) => announcements(i),
    everything() { shopCat = bestCat = "All"; query = ""; best(); shop(); },
    turnTo(id) { const i = bestList.findIndex((p) => p.id === id); turnFirst = Math.max(0, i); if (turntable && i >= 0) turntable.to(i); else if (i >= 0 && !no3d) bestFront(i); },
    quickView, showBox, openDrawer, closeDrawers, toast,
    bagWith(items, code) { bag = items; $("code").value = code; askedCode = ""; offer = null; drawBag(); if (code) checkCode(); else codeSay(""); },
  };
  start();
})();
