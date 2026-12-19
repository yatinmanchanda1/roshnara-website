// Roshnara shop: reads products and offers from /api/store and draws the page.
// Everything that comes from the store is escaped before it touches the page.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  let S = null; // the store from the server
  let products = [];
  let bag = store.get("rk_bag", {}); // id -> qty
  let shopCat = "All", query = "", bestCat = "All";

  const priceNow = (p) => (p.salePrice ? p.salePrice : p.price);
  const priceHtml = (p) => !p.price ? `<span>Price on request</span>`
    : p.salePrice ? `<s>${rs(p.price)}</s><span class="now">${rs(p.salePrice)}</span>` : `<span>${rs(p.price)}</span>`;
  const pic = (p) => p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">` : RArt.draw(p.art, p.color);
  const badgeHtml = (p) => {
    const b = [];
    if (p.soldOut) b.push(`<span class="badge out">Sold out</span>`);
    if (p.badge) b.push(`<span class="badge ${esc(p.badge.split(" ")[0].toLowerCase())}">${esc(p.badge)}</span>`);
    else if (p.salePrice) b.push(`<span class="badge sale">Sale</span>`);
    return b.length ? `<div class="badges">${b.join("")}</div>` : "";
  };
  const card = (p) => `<article class="pc${p.soldOut ? " out" : ""}">
    <button class="ph" type="button" data-view="${esc(p.id)}" aria-label="View ${esc(p.name)}">${badgeHtml(p)}${pic(p)}</button>
    <h3><button type="button" data-view="${esc(p.id)}">${esc(p.name)}</button></h3>
    ${p.pack ? `<p class="pack">${esc(p.pack)}</p>` : ""}
    <p class="price">${priceHtml(p)}</p>
    <button class="btn add" type="button" data-add="${esc(p.id)}" ${p.soldOut ? "disabled" : ""}>${p.soldOut ? "Sold out" : "Add to bag"}</button>
  </article>`;

  const waNumber = () => S.settings.whatsapp;
  const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
  const igLink = () => `https://www.instagram.com/${S.settings.instagram}/`;

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- announcement bar ----------
  function announcements() {
    const list = S.announcements.filter((a) => a.active);
    const bar = $("ann");
    if (!list.length) { bar.hidden = true; return; }
    bar.hidden = false;
    let i = 0;
    const show = () => { $("annText").textContent = list[i].text; };
    const step = (d) => { i = (i + d + list.length) % list.length; show(); };
    show();
    $("annPrev").hidden = $("annNext").hidden = list.length < 2;
    $("annPrev").onclick = () => step(-1);
    $("annNext").onclick = () => step(1);
    clearInterval(announcements.t);
    if (list.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) announcements.t = setInterval(() => step(1), 5000);
  }

  // ---------- static texts ----------
  function texts() {
    const st = S.settings;
    $("brand").textContent = st.brand.toUpperCase();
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
    $("contact").innerHTML = `WhatsApp <b>${esc(phone)}</b> · Instagram <b>@${esc(st.instagram)}</b>${st.city ? ` · ${esc(st.city)}` : ""}`;
    $("vipWa").href = $("footJoin").href = waLink(`Hello ${st.brand}! Please add me to your offers list.`);
    $("footWa").href = $("footWa2").href = waLink(`Hello ${st.brand}!`);
    $("vipIg").href = $("footIg").href = $("footIg2").href = igLink();
    $("year").textContent = new Date().getFullYear();
  }

  // ---------- categories ----------
  function cats() {
    const used = S.settings.categories.filter((c) => products.some((p) => p.category === c));
    const links = used.map((c) => `<a href="#shop" data-cat="${esc(c)}">${esc(c)}</a>`).join("");
    $("navCats").innerHTML = `<a class="hl" href="#new">New</a><a href="#best">Bestsellers</a>${links}`;
    $("menuList").innerHTML = `<li><a href="#shop" data-cat="All">Shop all</a></li>${used.map((c) => `<li><a href="#shop" data-cat="${esc(c)}">${esc(c)}</a></li>`).join("")}<li><a href="#best">Bestsellers</a></li><li><a href="#order">How to order</a></li><li><a href="#faq">FAQ</a></li>`;
    $("footCats").innerHTML = used.map((c) => `<li><a href="#shop" data-cat="${esc(c)}">${esc(c)}</a></li>`).join("");
    $("catTiles").innerHTML = used.map((c) => {
      const list = products.filter((p) => p.category === c);
      const first = list.find((p) => p.image) || list[0];
      return `<a class="ctile" href="#shop" data-cat="${esc(c)}">${pic(first)}<b>${esc(c)}</b><small>${list.length} ${list.length === 1 ? "candle" : "candles"}</small></a>`;
    }).join("");
    $("shopTabs").innerHTML = ["All", ...used].map((c) => `<button type="button" data-shopcat="${esc(c)}" aria-pressed="${c === shopCat}">${esc(c)}</button>`).join("");
  }

  // ---------- grids ----------
  function newArrivals() {
    let list = products.filter((p) => p.badge === "NEW");
    if (list.length < 4) list = list.concat(products.filter((p) => !list.includes(p))).slice(0, 4);
    $("newGrid").innerHTML = list.slice(0, 8).map(card).join("");
  }
  function best() {
    const all = products.filter((p) => p.bestseller);
    const sec = $("best");
    if (!all.length) { sec.hidden = true; return; }
    sec.hidden = false;
    const cs = ["All", ...S.settings.categories.filter((c) => all.some((p) => p.category === c))];
    if (!cs.includes(bestCat)) bestCat = "All";
    $("bestTabs").innerHTML = cs.map((c) => `<button type="button" role="tab" data-bestcat="${esc(c)}" aria-selected="${c === bestCat}">${esc(c)}</button>`).join("");
    $("bestRail").innerHTML = all.filter((p) => bestCat === "All" || p.category === bestCat).map(card).join("");
    $("bestRail").scrollLeft = 0;
  }
  function shop() {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => (shopCat === "All" || p.category === shopCat)
      && (!q || [p.name, p.category, p.pack, p.description].join(" ").toLowerCase().includes(q)));
    $("shopGrid").innerHTML = list.length ? list.map(card).join("") : `<p class="empty">No candles match "${esc(query)}". Try another word, or message us on WhatsApp.</p>`;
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
      <div class="th">${pic(p)}</div>
      <div><b>${esc(p.name)}</b><small>${esc(p.pack)}</small><small>${p.price ? rs(priceNow(p)) : "Price on request"}</small>
        <div class="qty"><button type="button" data-q="${esc(p.id)}" data-d="-1" aria-label="One less ${esc(p.name)}">−</button><output>${q}</output><button type="button" data-q="${esc(p.id)}" data-d="1" aria-label="One more ${esc(p.name)}">+</button></div></div>
      <button class="rm" type="button" data-rm="${esc(p.id)}">Remove</button></div>`).join("")
      : `<p class="bag-empty">Your bag is empty.<br>Add a candle to start your order.</p>`;
    $("bagFoot").hidden = !items.length;
    const sum = items.reduce((s, { p, q }) => s + priceNow(p) * q, 0);
    const ask = items.some(({ p }) => !p.price);
    $("subtotal").textContent = rs(sum) + (ask ? " +" : "");
    $("bagNote").textContent = ask ? "Some candles are priced on request. We confirm the final total and delivery charge on WhatsApp." : "We confirm the final total and delivery charge on WhatsApp.";
    let t = `Hello ${S.settings.brand}! I would like to order:\n`;
    for (const { p, q } of items) t += `• ${p.name}${p.pack ? ` (${p.pack})` : ""} × ${q}${p.price ? ` = ${rs(priceNow(p) * q)}` : " (price on request)"}\n`;
    if (sum) t += `Subtotal: ${rs(sum)}\n`;
    const code = $("code").value.trim().toUpperCase();
    if (code) t += `Offer code: ${code}\n`;
    $("orderWa").href = waLink(t);
  }
  function add(id) {
    const p = products.find((x) => x.id === id);
    if (!p || p.soldOut) return;
    bag[id] = (bag[id] || 0) + 1;
    drawBag();
    toast(`${p.name} added to your bag`);
  }

  // ---------- drawers and dialogs ----------
  let lastFocus = null;
  function openDrawer(id) {
    lastFocus = document.activeElement;
    $("scrim").hidden = false; $(id).hidden = false;
    $(id).querySelector("[data-close]").focus();
  }
  function closeDrawers() {
    $("scrim").hidden = true; $("menu").hidden = true; $("bag").hidden = true;
    if (lastFocus) lastFocus.focus();
  }
  function quickView(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    $("qvPic").innerHTML = pic(p);
    $("qvCat").textContent = p.category;
    $("qvName").textContent = p.name;
    $("qvPack").textContent = p.pack;
    $("qvPrice").innerHTML = priceHtml(p);
    $("qvDesc").textContent = p.description;
    const b = $("qvAdd"); b.dataset.add = p.id; b.disabled = p.soldOut; b.textContent = p.soldOut ? "Sold out" : "Add to bag";
    $("qv").showModal();
  }
  function popup() {
    const o = S.popup;
    if (!o.active || !o.title) return;
    const key = "rk_pop_" + slug(o.title + o.code);
    if (store.get(key, false)) return;
    $("popEyebrow").textContent = o.eyebrow;
    $("popTitle").textContent = o.title;
    $("popText").textContent = o.text;
    $("popYes").textContent = o.button || "Yes, I want it";
    setTimeout(() => { if (!document.querySelector("dialog[open]")) $("pop").showModal(); }, 3500);
    $("popYes").onclick = async () => {
      store.set(key, true);
      if (o.code) {
        $("popCode").hidden = false; $("popCode").textContent = o.code;
        $("code").value = o.code; drawBag();
        try { await navigator.clipboard.writeText(o.code); toast("Code copied. It is also added to your bag."); } catch { toast("Your code is added to your bag."); }
        $("popYes").textContent = "Start shopping";
        $("popYes").onclick = () => $("pop").close();
      } else $("pop").close();
    };
    $("popNo").onclick = () => { store.set(key, true); $("pop").close(); };
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button,a");
    if (!t) return;
    if (t.dataset.add) { add(t.dataset.add); if (t.id === "qvAdd") $("qv").close(); return; }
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
  $("code").addEventListener("input", drawBag);
  $("searchBtn").addEventListener("click", () => { const f = $("searchForm"); f.hidden = !f.hidden; headerLook(); if (!f.hidden) $("q").focus(); });
  // Like the reference site: the header sits clear over the banner, then turns white once you scroll.
  function headerLook() {
    const hero = $("hero");
    const over = window.scrollY < 20 && $("searchForm").hidden && hero && !hero.hidden;
    document.querySelector(".top").classList.toggle("clear", over);
  }
  addEventListener("scroll", headerLook, { passive: true });
  headerLook();
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); query = $("q").value; shopCat = "All"; shop(); $("shop").scrollIntoView(); });
  $("q").addEventListener("input", () => { query = $("q").value; shop(); });
  const rail = $("bestRail");
  const railStep = (d) => rail.scrollBy({ left: d * Math.max(220, rail.clientWidth * 0.8), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $("railPrev").addEventListener("click", () => railStep(-1));
  $("railNext").addEventListener("click", () => railStep(1));
  rail.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") railStep(1); if (e.key === "ArrowLeft") railStep(-1); });

  // ---------- start ----------
  async function start() {
    try {
      const r = await fetch("/api/store", { cache: "no-store" });
      if (!r.ok) throw new Error();
      S = await r.json();
    } catch {
      document.querySelector("main").insertAdjacentHTML("afterbegin", `<p class="empty" style="padding:30px">The shop could not load. Please refresh the page.</p>`);
      return;
    }
    products = S.products.filter((p) => !p.hidden);
    texts(); announcements(); cats(); newArrivals(); best(); shop(); faq(); drawBag(); popup();
    // fade the header only on scroll, never on the first paint
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(".top").classList.add("anim")));
  }
  start();
})();
