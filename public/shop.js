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

  const priceNow = (p) => (p.salePrice ? p.salePrice : p.price);
  const priceHtml = (p) => !p.price ? `<span>Price on request</span>`
    : p.salePrice ? `<span class="now">${rs(p.salePrice)}</span> <s>${rs(p.price)}</s>` : `<span>${rs(p.price)}</span>`;
  const url = (p) => "/p/" + encodeURIComponent(p.id);
  const catUrl = (c) => "/shop?c=" + slug(c);
  let stage = null, no3d = false; // the 3D candles (stage.js); if they cannot run, drawings are used instead
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A product's picture: its photo, or its candle drawn in 3D until there is one.
  const pic = (p, o = {}) => p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`
    : no3d ? RArt.draw(p.art, p.color)
    : `<canvas data-art="${esc(p.art)}" data-color="${esc(p.color)}" data-ground="${RArt.ground(p.art)}"${o.size ? ` data-size="${o.size}"` : ""}${o.live ? ` data-live="1"` : ""} data-lit="1" aria-hidden="true"></canvas>`;
  const mount = (el) => { if (stage) stage.mount(el); };
  const flag = (p) => p.soldOut ? "Sold out" : p.badge ? p.badge.charAt(0) + p.badge.slice(1).toLowerCase() : p.salePrice ? "Sale" : "";
  const plus = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>';
  const card = (p) => `<article class="pc${p.soldOut ? " out" : ""}">
    <a class="ph" href="${url(p)}" tabindex="-1" aria-hidden="true" style="background:${RArt.ground(p.art)}">${pic(p, { live: true })}</a>
    ${flag(p) ? `<span class="flag">${esc(flag(p))}</span>` : ""}
    <div class="pc-in"><h3><a href="${url(p)}">${esc(p.name)}</a></h3>${p.soldOut ? "" : `<button class="plus" type="button" data-add="${esc(p.id)}" aria-label="Add ${esc(p.name)} to bag">${plus}</button>`}</div>
    <p class="price">${priceHtml(p)}${p.pack ? ` <small>${esc(p.pack)}</small>` : ""}</p>
  </article>`;
  const usedCats = () => S.settings.categories.filter((c) => products.some((p) => p.category === c));
  const inCat = (c) => products.filter((p) => p.category === c);
  const catShot = (c) => (S.settings.categoryPhotos || {})[c] || "";
  /** The picture that stands for a category: its own photo, else a product photo, else a candle. */
  const catPic = (c, size) => {
    const shot = catShot(c), list = inCat(c), p = list.find((x) => x.image) || list[0];
    return shot ? `<img src="${esc(shot)}" alt="" loading="lazy">` : pic(p, { size });
  };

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
    const st = S.settings, paras = st.storyText.split(/\n\s*\n/).filter(Boolean);
    $("brand").textContent = st.brand.toUpperCase();
    $("homeH").textContent = `${st.brand}: ${st.tagline}`;
    $("storyH").textContent = $("helpStoryH").textContent = st.storyTitle;
    $("storyLead").textContent = paras[0] || st.tagline;
    $("storyText").innerHTML = paras.map((p) => `<p>${esc(p)}</p>`).join("");
    $("footTag").textContent = st.tagline;
    $("footCity").textContent = st.city;
    const phone = st.whatsapp.replace(/^91(?=\d{10}$)/, "").replace(/^(\d{5})(\d{5})$/, "$1 $2");
    $("footPhone").innerHTML = `<a href="${esc(waLink(`Hello ${st.brand}!`))}" target="_blank" rel="noopener">WhatsApp ${esc(phone)}</a>`;
    $("footIg2").textContent = "@" + st.instagram;
    $("contact").innerHTML = `<span>WhatsApp <b>${esc(phone)}</b></span> <span>Instagram <b>@${esc(st.instagram)}</b></span>`;
    $("vipWa").href = waLink(`Hello ${st.brand}! Please add me to your offers list.`);
    $("footWa2").href = waLink(`Hello ${st.brand}!`);
    $("footIg2").href = igLink();
    $("year").textContent = new Date().getFullYear();
    $("faq").hidden = !S.faq.length;
    $("faqList").innerHTML = S.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
  }
  function menus() {
    const used = usedCats(), hasBest = products.some((p) => p.bestseller), hasNew = products.some((p) => p.badge === "NEW");
    const a = (h, t) => `<a href="${h}">${esc(t)}</a>`;
    const extra = [hasNew && ["/shop?tag=new", "New in"], hasBest && ["/shop?tag=best", "Best sellers"]].filter(Boolean);
    $("navCats").innerHTML = [...(hasNew ? [extra[0]] : []), ...used.slice(0, 3).map((c) => [catUrl(c), c])].map((x) => a(...x)).join("") + a("/shop", "Shop all");
    const li = (list) => list.map((x) => `<li>${a(...x)}</li>`).join("");
    $("menuList").innerHTML = li([["/shop", "Shop all"], ...extra, ...used.map((c) => [catUrl(c), c]), ["/help", "How to order"], ["/help#faq", "Questions"], ["/help#story", "Our story"]]);
    $("footCats").innerHTML = li([...extra, ...used.map((c) => [catUrl(c), c]), ["/shop", "Shop all"]]);
  }

  // ---------- home ----------
  const ROOMS = [{ wall: "#24484B", table: "#17292B", bg: "#0A1314" }, { wall: "#6A4A2C", table: "#3A2818", bg: "#160E08" }, { wall: "#54304F", table: "#2D1A2B", bg: "#120A12" }, { wall: "#47502F", table: "#262B1A", bg: "#0F110A" }, { wall: "#2F4260", table: "#1A2434", bg: "#0A0E15" }];
  let slides = [], at = 0;
  const from = (list) => { const n = list.filter((p) => p.price).map(priceNow); return n.length ? `From ${rs(Math.min(...n))}` : ""; };
  function hero() {
    const st = S.settings, ready = products.filter((p) => !p.soldOut);
    slides = [];
    if (st.heroStyle !== "none") {
      slides.push({ title: st.heroTitle || st.brand, sub: st.heroText || st.heroEyebrow, cta: st.heroButton || "Shop now", href: "/shop", img: st.heroImage, items: ready.slice(0, 7), style: st.heroStyle });
      usedCats().slice(0, 6).forEach((c, i) => {
        const list = inCat(c).filter((p) => !p.soldOut), photo = catShot(c) || (list.find((p) => p.image) || {}).image;
        if (!list.length) return;
        let items = list.slice(0, 5); while (items.length < 3) items = items.concat(list).slice(0, 3);
        slides.push({ title: c, sub: from(list), cta: "Shop now", href: catUrl(c), img: photo, items, room: ROOMS[i % ROOMS.length] });
      });
    }
    $("hero").hidden = !slides.length;
    $("slides").innerHTML = slides.map((x, i) => `<div class="slide" data-i="${i}" role="group" aria-label="${i + 1} of ${slides.length}"${x.room ? ` style="background:${x.room.bg}"` : ""}>
      ${x.img ? `<img src="${esc(x.img)}" alt="" ${i ? 'loading="lazy"' : ""}>` : no3d ? "" : `<canvas aria-hidden="true"></canvas>`}
      <div class="stxt"><h2>${esc(x.title)}</h2>${x.sub ? `<p>${esc(x.sub)}</p>` : ""}<a class="ulink" href="${x.href}">${esc(x.cta)}</a></div></div>`).join("");
    $("dots").innerHTML = slides.length > 1 ? slides.map((x, i) => `<button type="button" data-dot="${i}" aria-label="Slide ${i + 1}: ${esc(x.title)}"><i></i></button>`).join("") : "";
    $("heroPrev").hidden = $("heroNext").hidden = slides.length < 2;
    at = 0; seen(0);
  }
  function buildSlide(i) {
    const x = slides[i];
    if (!stage || !x || x.img || x.built || !x.items.length) return;
    x.built = true;
    stage.hero($("slides").children[i].querySelector("canvas"), { items: x.items, style: x.style, room: x.room, onOpen: (id) => go("/p/" + encodeURIComponent(id)), onLit() {}, tag() {} });
  }
  function seen(i) {
    at = i;
    document.querySelectorAll("[data-dot]").forEach((d, k) => { d.classList.toggle("on", k === i); d.setAttribute("aria-current", k === i); });
    buildSlide(i); setTimeout(() => buildSlide((i + 1) % slides.length), 900);
    restart();
  }
  const slideTo = (i) => { const box = $("slides"); if (slides.length) box.scrollTo({ left: ((i + slides.length) % slides.length) * box.clientWidth, behavior: still ? "auto" : "smooth" }); };
  // Slides move on by themselves, but never while someone is pointing at or tabbing through them.
  let held = false;
  function restart() {
    clearTimeout(restart.t); $("hero").classList.toggle("held", held || still);
    if (!still && !held && slides.length > 1) restart.t = setTimeout(() => { if (!document.hidden && !$("v-home").hidden && scrollY < innerHeight * 0.6 && !document.querySelector("dialog[open]")) slideTo(at + 1); else restart(); }, 7000);
  }
  const seeAll = (n, href) => `<a class="ulink" href="${href}">See all ${n} candles</a>`;
  function home() {
    const fresh = products.filter((p) => p.badge === "NEW"), isNew = fresh.length > 2;
    $("newH").textContent = isNew ? "New in" : "Our candles";
    const first = isNew ? fresh : [...fresh, ...products.filter((p) => p.badge !== "NEW")];
    $("newRail").innerHTML = first.slice(0, 12).map(card).join("");
    $("new").hidden = !first.length;
    $("newMore").innerHTML = seeAll(products.length, "/shop");
    const used = usedCats();
    $("cats").hidden = used.length < 2;
    $("catRail").innerHTML = used.map((c) => `<a class="tile" href="${catUrl(c)}">${catPic(c, "600x760")}<b>${esc(c)}</b></a>`).join("");
    const best = products.filter((p) => p.bestseller);
    $("best").hidden = !best.length;
    $("bestRail").innerHTML = best.slice(0, 12).map(card).join("");
    $("bestMore").innerHTML = best.length > 4 ? seeAll(best.length, "/shop?tag=best") : "";
    const sideList = products.filter((p) => !p.soldOut && !(p.badge === "NEW")).slice(-4), mini = (p) => `<a class="mini" href="${url(p)}"><span class="ph" style="background:${RArt.ground(p.art)}">${pic(p)}</span><b>${esc(p.name)}</b><span>${priceHtml(p)}</span></a>`;
    $("featL").innerHTML = sideList.slice(0, 2).map(mini).join(""); $("featR").innerHTML = sideList.slice(2, 4).map(mini).join("");
    $("story").classList.toggle("alone", sideList.length < 4);
    const shot = S.settings.storyImage;
    $("storyPic").innerHTML = shot ? `<img src="${esc(shot)}" alt="" loading="lazy">` : no3d ? "" : `<canvas id="story3d" aria-hidden="true"></canvas>`;
    $("storyPic").hidden = !shot && no3d;
    $("splits").innerHTML = used.filter((c) => inCat(c).length > 1).slice(0, 3).map((c) => { const l = inCat(c); return `<section class="split" aria-label="${esc(c)}"><a class="big" href="${catUrl(c)}">${catPic(c, "820x900")}<span><b>${esc(c)}</b><i>${esc(from(l))}</i></span></a><div><div class="grid ${l.length < 5 ? "two" : "three"}">${l.slice(0, 6).map(card).join("")}</div><p class="more left"><a class="ulink" href="${catUrl(c)}">See all ${l.length}</a></p></div></section>`; }).join("");
    document.querySelectorAll("#v-home .rail").forEach(railButtons);
  }
  /** Round arrow buttons for a sideways row; they hide at each end and when everything fits. */
  function railButtons(rail) {
    let box = rail.parentElement;
    if (!box.classList.contains("rbox")) {
      box = document.createElement("div"); box.className = "rbox"; rail.before(box); box.append(rail);
      for (const d of [-1, 1]) {
        const b = document.createElement("button"); b.type = "button"; b.className = "rgo " + (d < 0 ? "l" : "r"); b.setAttribute("aria-label", d < 0 ? "Show previous" : "Show more");
        b.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;
        b.onclick = () => rail.scrollBy({ left: d * rail.clientWidth * 0.8, behavior: still ? "auto" : "smooth" }); box.append(b);
      }
      const look = () => { box.classList.toggle("start", rail.scrollLeft < 8); box.classList.toggle("end", rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8); };
      rail.addEventListener("scroll", look, { passive: true }); new ResizeObserver(look).observe(rail); rail.look = look;
    }
    requestAnimationFrame(rail.look);
  }

  // ---------- shop ----------
  function shopPage(params) {
    const c = usedCats().find((x) => slug(x) === params.get("c")), tag = params.get("tag"), q = (params.get("q") || "").trim(), low = q.toLowerCase();
    let list = c ? inCat(c) : products;
    if (tag === "new") list = list.filter((p) => p.badge === "NEW");
    if (tag === "best") list = list.filter((p) => p.bestseller);
    if (low) list = list.filter((p) => [p.name, p.category, p.pack, p.description].join(" ").toLowerCase().includes(low));
    const title = q ? `Results for “${q}”` : c || (tag === "new" ? "New in" : tag === "best" ? "Best sellers" : "All candles");
    const crumbs = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>${esc(q ? "Search" : title)}</span></nav>`;
    $("band").className = "band" + (c ? "" : " plain");
    $("band").innerHTML = c ? `${catPic(c, "1500x560")}${crumbs}<div><h1>${esc(c)}</h1><p>${esc(from(list))}</p></div>` : `${crumbs}<h1>${esc(title)}</h1>`;
    $("thumbs").innerHTML = [["", "All candles", products], ...usedCats().map((x) => [x, x, inCat(x)])].map(([x, name, l]) => { const on = !q && !tag && (x ? x === c : !c); return `<a href="${x ? catUrl(x) : "/shop"}"${on ? ' aria-current="page"' : ""}><span>${x ? catPic(x, "240x300") : pic(l[0] || {}, { size: "240x300" })}</span><b>${esc(name)} <small>${l.length}</small></b></a>`; }).join("");
    $("shopCount").textContent = `${list.length} ${list.length === 1 ? "candle" : "candles"}`;
    $("shopGrid").innerHTML = list.length ? list.map(card).join("") : `<p class="empty">${q ? `No candles match “${esc(q)}”. Try another word, or message us on WhatsApp.` : "New candles are being poured. Message us on WhatsApp to ask what is ready."}</p>`;
    mount($("v-shop"));
    return title;
  }

  // ---------- one candle ----------
  let closeUp = null;
  function productPage(p) {
    const in3d = !!stage && !p.image;
    $("pPic").style.background = RArt.ground(p.art);
    $("p3d").hidden = $("pLight").hidden = !in3d;
    $("pStill").hidden = in3d; $("pStill").innerHTML = in3d ? "" : p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}">` : RArt.draw(p.art, p.color);
    $("pLight").textContent = "Blow it out";
    $("pCrumbs").innerHTML = `<a href="/shop">Shop</a>${p.category ? `<a href="${catUrl(p.category)}">${esc(p.category)}</a>` : ""}`;
    $("pName").textContent = p.name;
    $("pPrice").innerHTML = priceHtml(p) + (flag(p) ? ` <small>${esc(flag(p))}</small>` : "");
    $("pDesc").textContent = p.description; $("pDesc").hidden = !p.description;
    $("pPack").innerHTML = p.pack ? `Pack: <b>${esc(p.pack)}</b>` : ""; $("pPack").hidden = !p.pack;
    const b = $("pAdd"); b.dataset.add = p.id; b.disabled = p.soldOut; b.textContent = p.soldOut ? "Sold out" : "Add to bag";
    $("pAsk").href = waLink(`Hello ${S.settings.brand}! I have a question about ${p.name}.`);
    const others = products.filter((x) => x !== p && !x.soldOut), mix = [...others.filter((x) => x.category === p.category), ...others.filter((x) => x.category !== p.category)];
    $("withSec").hidden = !mix.length; $("withRail").innerHTML = mix.slice(0, 10).map(card).join(""); railButtons($("withRail")); $("withRail").scrollLeft = 0;
    mount($("withSec"));
    if (in3d) { closeUp ||= stage.closeUp($("p3d")); closeUp.show(p, RArt.ground(p.art)); }
  }

  // ---------- pages ----------
  function route(y = 0) {
    const old = { "#shop": "/shop", "#new": "/shop?tag=new", "#best": "/shop?tag=best", "#order": "/help", "#faq": "/help#faq" }[location.pathname === "/" ? location.hash : ""];
    if (old) history.replaceState(null, "", old); // links from the earlier one-page shop
    const path = location.pathname.replace(/(.)\/$/, "$1"), params = new URLSearchParams(location.search);
    let view = { "/shop": "shop", "/help": "help" }[path] || "home", title = "", p;
    if (path.startsWith("/p/")) {
      let id = ""; try { id = decodeURIComponent(path.slice(3)); } catch {}
      p = products.find((x) => x.id === id);
      if (p) view = "product"; else { history.replaceState(null, "", "/shop"); view = "shop"; toast("That candle is not in the shop any more."); }
    }
    for (const v of ["home", "shop", "product", "help"]) $("v-" + v).hidden = v !== view;
    if (view === "shop") title = shopPage(p === undefined && path.startsWith("/p/") ? new URLSearchParams() : params);
    if (view === "product") { productPage(p); title = p.name; }
    if (view === "help") title = "How to order";
    $("q").value = view === "shop" ? params.get("q") || "" : "";
    document.title = title ? `${title} | ${S.settings.brand}` : `${S.settings.brand} | Hand Crafted Candles, Faridabad`;
    document.querySelectorAll(".cats a").forEach((a) => a.getAttribute("href") === location.pathname + location.search ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    const spot = view === "help" && { "#faq": "faq", "#story": "our-story" }[location.hash];
    if (spot) $(spot).scrollIntoView(); else scrollTo({ top: y, behavior: "instant" });
    if (view === "home") { onScroll(); restart(); }
    headerLook();
  }
  function go(to) {
    history.replaceState({ y: scrollY }, "");
    history.pushState(null, "", to); route();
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
      <div class="th" style="background:${RArt.ground(p.art)}">${pic(p, { size: "220x260" })}</div>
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
      const a = await fetch("/api/offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!a.ok) throw new Error(); r = await a.json();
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
    spark(from);
    toast(`${p.name} added to your bag`);
  }

  // ---------- drawers and dialogs ----------
  let lastFocus = null;
  function openDrawer(id) {
    lastFocus = document.activeElement;
    clearTimeout(closeDrawers.t);
    for (const k of ["menu", "bag"]) { $(k).hidden = k !== id; $(k).classList.remove("closing"); }
    $("scrim").classList.remove("closing"); $("scrim").hidden = false;
    $(id).querySelector("[data-close]").focus();
  }
  function closeDrawers() {
    const open = [$("scrim"), $("menu"), $("bag")].filter((e) => !e.hidden);
    if (!open.length) return;
    open.forEach((e) => e.classList.add("closing"));
    clearTimeout(closeDrawers.t);
    closeDrawers.t = setTimeout(() => open.forEach((e) => { e.hidden = true; e.classList.remove("closing"); }), still ? 0 : 230);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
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
        $("code").value = o.code; checkCode();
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
    if (t.tagName === "A") {
      const h = t.getAttribute("href") || "";
      if (h.startsWith("/") && !t.target && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); closeDrawers(); go(h); }
      return;
    }
    if (t.dataset.add) return add(t.dataset.add, t);
    if (t.dataset.dot) return slideTo(+t.dataset.dot);
    if (t.dataset.q) { bag[t.dataset.q] = (bag[t.dataset.q] || 0) + Number(t.dataset.d); drawBag(); return; }
    if (t.dataset.rm) { delete bag[t.dataset.rm]; drawBag(); return; }
    if (t.hasAttribute("data-close")) return closeDrawers();
  });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  addEventListener("popstate", (e) => { if (S) { closeDrawers(); route(e.state?.y || 0); } });
  $("scrim").addEventListener("click", closeDrawers);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (!$("menu").hidden || !$("bag").hidden)) closeDrawers(); });
  $("menuBtn").addEventListener("click", () => openDrawer("menu"));
  $("bagBtn").addEventListener("click", () => { drawBag(); openDrawer("bag"); });
  $("chatBag").addEventListener("click", () => { drawBag(); openDrawer("bag"); });
  $("pLight").addEventListener("click", () => { $("pLight").textContent = closeUp.toggle() ? "Blow it out" : "Light it"; });
  $("code").addEventListener("input", () => { clearTimeout(checkCode.t); checkCode.t = setTimeout(checkCode, 450); });
  $("code").addEventListener("change", checkCode);
  // search: on a phone the magnifier opens the box
  $("searchBtn").addEventListener("click", () => { const on = $("top").classList.toggle("finding"); headerLook(); if (on) $("q").focus(); });
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); const q = $("q").value.trim(); $("top").classList.remove("finding"); $("q").blur(); if (S) go(q ? "/shop?q=" + encodeURIComponent(q) : "/shop"); });
  // the banner
  $("heroPrev").addEventListener("click", () => slideTo(at - 1));
  $("heroNext").addEventListener("click", () => slideTo(at + 1));
  $("slides").addEventListener("scroll", () => { const i = Math.round($("slides").scrollLeft / ($("slides").clientWidth || 1)); if (i !== at && slides[i]) seen(i); }, { passive: true });
  addEventListener("resize", () => { const b = $("slides"); if (b.clientWidth) b.scrollTo({ left: at * b.clientWidth, behavior: "instant" }); });
  for (const [n, v] of [["pointerenter", true], ["pointerleave", false], ["focusin", true], ["focusout", false]]) $("hero").addEventListener(n, (e) => { if (e.pointerType === "touch") return; held = v; restart(); });
  // The header is clear over the banner and white everywhere else.
  function headerLook() { $("top").classList.toggle("clear", scrollY < 20 && !$("v-home").hidden && !$("hero").hidden && !$("top").classList.contains("finding")); }
  // The gift box beside the story is packed as it scrolls through the screen.
  let storyP = 0;
  function onScroll() {
    headerLook();
    const r = $("storyPic").getBoundingClientRect();
    if (r.height) storyP = Math.max(0, Math.min(1, (innerHeight - r.top - r.height * 0.35) / (innerHeight * 0.95)));
  }
  addEventListener("scroll", onScroll, { passive: true });

  // ---------- 3D ----------
  function sceneStart() {
    seen(at);
    if ($("story3d")) stage.whenNear($("story3d"), () => stage.story($("story3d"), "#2A1214", () => storyP));
    mount(document);
    if (!$("v-product").hidden) route(scrollY);
  }
  function plainPictures() {
    no3d = true; stage = null; closeUp = null;
    document.documentElement.classList.add("no3d");
    hero(); home(); drawBag(); route(scrollY);
  }
  document.addEventListener("rk-3d-lost", plainPictures);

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
    texts(); announcements(); menus(); hero(); home(); drawBag(); route(); popup();
    // fade the header only on scroll, never on the first paint
    requestAnimationFrame(() => requestAnimationFrame(() => $("top").classList.add("anim")));
    try { stage = await import("/stage.js"); sceneStart(); } catch (e) { console.warn("3D is not available, showing drawings.", e); plainPictures(); }
  }
  start();
})();
