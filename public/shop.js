// The shop: the candle cards, moving banners, a page for each candle,
// and "Buy now", which opens WhatsApp with the order typed out.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let S = null, products = [], cat = "", qty = 1;

  // ---------- one candle ----------
  const KINDS = ["floral", "jar", "flower", "urli", "poker", "bubble", "daisy"]; // pictures in /img/glow
  /** Its two pictures: unlit and lit. Without an uploaded photo, the shop's own picture for that kind of candle. */
  function pics(p) {
    if (p.image) return { on: p.image, off: p.imageOff || "" };
    return KINDS.includes(p.art) ? { on: `/img/glow/${p.art}-on.webp`, off: `/img/glow/${p.art}-off.webp` } : { on: "", off: "" };
  }
  const cost = (p) => p.salePrice || p.price;
  const price = (p) => (!p.price ? "Price on request" : p.salePrice ? `<s>${rs(p.price)}</s> ${rs(p.salePrice)}` : rs(p.price));
  const url = (p) => "/p/" + encodeURIComponent(p.id);
  const wa = (text) => `https://wa.me/${S.settings.whatsapp}?text=${encodeURIComponent(text)}`;
  const hello = () => wa(`Hello ${S.settings.brand}!`);
  function buyLink(p, n = 1) {
    const name = p.name + (p.pack ? ` (${p.pack})` : ""), link = location.origin + url(p);
    if (p.soldOut) return wa(`Hello ${S.settings.brand}! Please tell me when this candle is back:\n\n${name}\n${link}`);
    const c = cost(p);
    return wa(`Hello ${S.settings.brand}! I want to buy:\n\n${name}\nQuantity: ${n}\n${c ? `Price: ${n > 1 ? `${rs(c)} x ${n} = ` : ""}${rs(c * n)}` : "Please tell me the price."}\n${link}`);
  }
  const LOGO = document.querySelector("#topWa svg").outerHTML, MARK = document.querySelector("#top .mark").outerHTML;
  const buyWord = (p) => (p.soldOut ? "Ask when it is back" : p.price ? "Buy now" : "Ask the price");

  function picture(p, big) {
    const s = pics(p), load = big ? "" : 'loading="lazy" ';
    return `<span class="pic ${s.off ? "" : "solo"} ${p.soldOut ? "out" : ""}">${s.off ? `<img ${load}src="${esc(s.off)}" alt="" width="1200" height="1600">` : ""}${s.on ? `<img ${load}class="lit" src="${esc(s.on)}" alt="${esc(p.name)}" width="1200" height="1600">` : ""}${s.on ? "" : MARK}<i class="halo"></i></span>`;
  }
  /** Splits a heading into words that rise one after another (shop.css, .rise). */
  const rise = (text) => String(text).trim().split(/\s+/).map((w, i) => `<span class="w"><span style="--i:${i}">${esc(w)}</span></span>`).join(" ");
  const tag = (p) => (p.soldOut ? "Sold out" : p.salePrice ? "On sale" : p.bestseller ? "Best seller" : "");
  /** One panel: the photograph, the name, a line about it, and at the foot the price with its button. */
  const card = (p) => `<article class="card" data-id="${esc(p.id)}">
      <a class="shot" href="${url(p)}" tabindex="-1" aria-hidden="true">${picture(p)}${tag(p) ? `<span class="tag">${tag(p)}</span>` : ""}</a>
      <h3><a href="${url(p)}">${esc(p.name)}</a></h3>
      <p class="about">${esc(p.description)}</p>
      <div class="end"><p class="cost"><b>${price(p)}</b><span>${esc(p.pack)}</span></p>
        <a class="btn buy" href="${esc(buyLink(p))}" target="_blank" rel="noopener">${buyWord(p)}</a></div></article>`;
  /** Fills the last empty places in the rows. */
  const askCard = (left, odd) => `<article class="card many ${left ? "" : "no3"} ${odd ? "" : "no2"}" style="--span:${left || 1}">${MARK}<h3>Need many, for gifts or a function?</h3>
      <p>Tell us how many and the date. We will tell you what is possible.</p>
      <a class="btn" href="${esc(wa(`Hello ${S.settings.brand}! I need candles for gifts or a function.\n\nHow many: \nDate: \nCity: `))}" target="_blank" rel="noopener">Message us</a></article>`;
  /** Three side by side, two on a phone. In the shop the last empty places are filled by the "need many" card; elsewhere an odd one leads, large. */
  function rows(list, extra) {
    const n = list.length, left = (3 - (n % 3)) % 3;
    return `<div class="row ${n % 2 && !extra ? "odd" : ""}">${list.map(card).join("")}${extra && (left || n % 2) ? askCard(left, n % 2) : ""}</div>`;
  }

  // ---------- the page ----------
  function fixed() {
    const st = S.settings, phone = st.whatsapp.replace(/^91(\d{5})(\d{5})$/, "$1 $2");
    $("brand").textContent = $("footBrand").textContent = st.brand;
    $("topWa").href = $("footWa").href = hello();
    $("footWa").innerHTML = LOGO + esc(phone);
    $("footIg").href = `https://www.instagram.com/${encodeURIComponent(st.instagram)}/`; $("footIg").textContent = "@" + st.instagram; $("footIg").hidden = !st.instagram;
    $("city").textContent = st.city;
    const words = (st.tagline || "Hand crafted candles").split(/\s+/);
    $("line").innerHTML = words.map((w) => `<span>${esc(w)}</span>`).join(" ");
    $("line").classList.toggle("long", words.join(" ").length > 26);
    window.RScene?.words([...$("line").children]);
    $("bloom").innerHTML = MARK; $("handTitle").textContent = st.storyTitle; $("hand").hidden = !st.storyTitle;
    $("handText").textContent = (/^[^\n]*?[.!?](?=\s|$)/.exec(st.storyText.trim()) || [st.storyText.trim().split("\n")[0]])[0]; $("handText").hidden = !$("handText").textContent; // only the first sentence: this is a picture, not a page to read
    const p = products.find((x) => x.art === "jar" && !x.soldOut) || products.find((x) => pics(x).on);
    $("stepPic").innerHTML = p ? `<img loading="lazy" src="${esc(pics(p).on || "")}" alt="">` : MARK;
    $("stepSent").innerHTML = p ? `Hello ${esc(S.settings.brand)}! I want to buy:<br><b>${esc(p.name)}</b><br>Quantity: 1${cost(p) ? `<br>Price: ${rs(cost(p))}` : ""}` : `Hello ${esc(S.settings.brand)}!`;
    $("faq").innerHTML = S.faq.map((f, i) => `<div class="qa ${i ? "" : "told"}"><h3><button type="button" id="q${i}" aria-expanded="${!i}" aria-controls="a${i}"><span>${esc(f.q)}</span><i aria-hidden="true"></i></button></h3>
      <div class="ans" id="a${i}" role="region" aria-labelledby="q${i}" ${i ? "inert" : ""}><div><p>${esc(f.a)}</p></div></div></div>`).join("");
    $("ask").hidden = !S.faq.length;
  }
  function shop() {
    const has = new Set(products.map((p) => p.category).filter(Boolean)), used = [...new Set([...S.settings.categories.filter((c) => has.has(c)), ...has])];
    if (cat && !used.includes(cat)) cat = "";
    $("cats").innerHTML = used.length > 1 ? ["", ...used].map((c) => `<button type="button" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c || "All")}</button>`).join("") : "";
    const list = products.filter((p) => !cat || p.category === cat);
    $("rows").innerHTML = list.length ? rows(list, true) : `<p class="none">New candles are being poured. Message us on WhatsApp to ask what is ready.</p>`;
    watch();
  }
  /** One question open at a time: opening one folds the other away. */
  function ask(qa) {
    for (const x of $("faq").children) {
      const open = x === qa && !x.classList.contains("told");
      x.classList.toggle("told", open); x.querySelector("button").setAttribute("aria-expanded", open); x.querySelector(".ans").inert = !open;
    }
  }
  const FILMS = [["diwali", ["jar", "urli"]], ["gift", ["poker", "bubble"]]];
  /** Two full-screen banners. The first one comes before the candles, the other one after them. */
  function films() {
    const made = FILMS.map(([name, kinds], i) => {
      const b = S.settings.banners[i] || {}; if (!b.title) return "";
      const p = kinds.map((k) => products.find((x) => x.art === k)).find(Boolean);
      const video = `<video muted loop playsinline preload="none" poster="/img/b-${name}.webp" data-src="/film/${name}.mp4" aria-hidden="true" tabindex="-1"></video>`, link = `<a class="btn" href="${p ? url(p) : "/shop"}">${p ? "See " + esc(p.name) : "See the candles"}</a>`;
      return `<section class="film ${name}"><div class="hold"><div class="frame">${video}</div>
        <div class="say"><h2 class="rise">${rise(b.title)}</h2><p>${esc(b.text)}</p>${link}</div></div></section>`;
    });
    $("first").innerHTML = made[0]; $("films").innerHTML = made.slice(1).join("");
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      const v = e.target; if (still.matches) return;
      if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src || (innerWidth < 760 ? "/film/tall.mp4" : "/film/daisies.mp4"); v.play().catch(() => {}); } else if (v.src) v.pause();
    }), { rootMargin: "200px 0px" });
    document.querySelectorAll(".film video, .foot video").forEach((v) => io.observe(v));
  }

  // ---------- everything that moves with the scroll ----------
  // The candles light left to right as they climb the screen, like in the first scene. The scroll
  // itself is never touched, things only answer to where they are on the screen.
  let cards = [], frames = [], heads = [], asks = [], queued = false;
  document.querySelectorAll(".rise").forEach((h) => { h.innerHTML = rise(h.textContent); });
  function watch() {
    cards = [...document.querySelectorAll(".card, .steps li")];
    frames = [...document.querySelectorAll(".film")];
    heads = [...document.querySelectorAll(".rise, #foot")];
    asks = [...$("faq").children];
    light();
  }
  const set = (el, k, v) => { v = v.toFixed(4); if (el[k] !== v) { el[k] = v; el.style.setProperty(k, v); } };
  function light() {
    queued = false;
    const vh = innerHeight, calm = still.matches;
    // cards and steps come up a whole row at a time, always level: they grow to full size, then the candles light.
    // Measured where they will stand, not where the movement has them now.
    for (const c of cards) {
      const home = c.offsetParent; if (!home) continue;
      const top = home.getBoundingClientRect().top + c.offsetTop; if (top > vh * 1.5 || top + c.offsetHeight < -vh) continue;
      const go = calm ? 1 : clamp((vh * 1.02 - top) / (vh * 0.5));
      set(c, "--go", 1 - (1 - go) * (1 - go)); c.classList.toggle("on", calm || top < vh * 0.62);
    }
    if (!$("hand").hidden) { const r = $("hand").getBoundingClientRect(); if (r.top < vh * 1.2 && r.bottom > -vh) set($("leaf"), "--go", calm ? 1 : clamp((vh * 0.92 - r.top) / (vh * 0.8))); }
    // the light of a banner starts at its flames and spreads over the dark room
    for (const f of frames) {
      const r = f.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) continue;
      const k = calm ? 1 : clamp((vh * 0.5 - r.top) / (vh * 0.87)), full = k > 0.72;
      set(f, "--k", k * k * (3 - 2 * k)); f.classList.toggle("lit", k > 0); f.classList.toggle("full", k === 1); f.classList.toggle("ripe", full); f.querySelector(".rise").classList.toggle("in", full);
    }
    for (const h of heads) if (!h.closest(".film") && (calm || h.getBoundingClientRect().top < vh * 0.9)) h.classList.add("in");
    asks.forEach((q, i) => { if (calm || q.getBoundingClientRect().top < vh * 0.9) q.classList.add("in"); });
    // the last scene is dark until you reach it, then the light spreads over the water
    { const f = $("foot"), r = f.getBoundingClientRect(); if (r.top < vh) { const k = calm ? 1 : clamp((vh * 0.72 - r.top) / (r.height - vh * 0.34)); set(f, "--k", k * k * (3 - 2 * k)); f.classList.toggle("lit", k > 0); f.classList.toggle("full", k === 1); } }
    // the menu lies clear over the water, and steps aside only further down
    const y = scrollY, top = $("top"), home = !$("home").hidden, next = home ? $("scene").getBoundingClientRect().bottom : 0, past = home ? $("scene").offsetHeight - vh * 0.9 : 120;
    top.classList.toggle("over", home && next > top.offsetHeight * 0.6);
    if (Math.abs(y - light.y) > 6) { top.classList.toggle("away", y > light.y && y > past); light.y = y; }
  }
  light.y = 0;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(light); } };
  addEventListener("scroll", queue, { passive: true }); addEventListener("resize", queue);

  // ---------- a candle's own page ----------
  function one(p) {
    qty = 1;
    $("one").innerHTML = `<div class="stand" id="stand">${picture(p, true)}</div>
      <div class="tell"><a class="back" href="/shop">All candles</a><h1>${esc(p.name)}</h1>
        <p class="pack">${esc(p.pack)}</p><p class="price">${price(p)}</p><p class="desc">${esc(p.description)}</p>
        ${p.soldOut ? `<p class="gone">Sold out right now.</p>` : `<div class="qty"><span id="qtyL">Quantity</span><button type="button" data-q="-1" aria-label="One less">−</button><output id="qty" aria-labelledby="qtyL">1</output><button type="button" data-q="1" aria-label="One more">+</button><b id="sum"></b></div>`}
        <a class="btn big" id="buy" target="_blank" rel="noopener">${LOGO}${buyWord(p)}</a>
        <p class="note">Opens WhatsApp with your message typed out. Nothing is paid here.</p></div>`;
    const set = () => {
      $("buy").href = buyLink(p, qty);
      if (!$("qty")) return;
      $("qty").textContent = qty; $("sum").textContent = p.price && qty > 1 ? rs(cost(p) * qty) : "";
      $("one").querySelector('[data-q="-1"]').disabled = qty < 2; $("one").querySelector('[data-q="1"]').disabled = qty > 98;
    };
    $("one").onclick = (e) => { const b = e.target.closest("[data-q]"); if (b) { qty = Math.min(99, Math.max(1, qty + Number(b.dataset.q))); set(); } };
    set();
    if (!p.soldOut) setTimeout(() => $("stand")?.classList.add("on"), still.matches ? 0 : 650);
    const rest = products.filter((x) => x !== p && !x.soldOut), mix = [...rest.filter((x) => x.category === p.category), ...rest.filter((x) => x.category !== p.category)].slice(0, 3);
    $("more").hidden = !mix.length; $("moreRows").innerHTML = rows(mix);
  }

  // ---------- moving between pages ----------
  const spots = new Map();
  let key = history.state?.key || "0";
  function show(path, spot) {
    const m = /^\/p\/([^/]+)$/.exec(path), p = m && products.find((x) => x.id === decodeURIComponent(m[1]));
    $("home").hidden = !!p; $("one").hidden = !p; $("more").hidden = true;
    document.title = (p ? p.name + " | " : "") + `${S.settings.brand} | Hand Crafted Candles, Faridabad`;
    if (p) one(p); else window.RScene?.resize();
    watch();
    const at = p ? null : path === "/shop" || m ? $("candles") : path === "/help" ? $("order") : null;
    scrollTo({ top: spot ?? (at ? at.getBoundingClientRect().top + scrollY : 0), behavior: "instant" });
    $("top").classList.remove("away"); light.y = scrollY; light();
  }
  function go(href) {
    const u = new URL(href, location.href), here = $("one").hidden;
    spots.set(key, scrollY);
    // on the front page, "Candles" and "How to order" are places on the same page
    if (here && (u.pathname === "/shop" || u.pathname === "/help" || u.pathname === "/")) {
      const el = u.pathname === "/shop" ? $("candles") : u.pathname === "/help" ? $("order") : null;
      const land = (how) => scrollTo({ top: el ? el.getBoundingClientRect().top + scrollY : 0, behavior: how });
      land(still.matches ? "instant" : "smooth");
      // pictures that load on the way can move the place it was heading for
      if (el) addEventListener("scrollend", () => { const off = Math.abs(el.getBoundingClientRect().top); if (off > 8 && off < innerHeight * 1.5) land("smooth"); }, { once: true });
      if (u.pathname !== location.pathname) { key = String(Date.now()); history.pushState({ key }, "", u.pathname); }
      return;
    }
    key = String(Date.now()); history.pushState({ key }, "", u.pathname);
    turn(() => show(u.pathname));
  }
  function turn(f) {
    const m = $("main"); if (still.matches) return f();
    m.classList.add("turn"); setTimeout(() => { f(); m.classList.remove("turn"); }, 180);
  }
  history.scrollRestoration = "manual";
  addEventListener("popstate", (e) => { spots.set(key, scrollY); key = e.state?.key || "0"; show(location.pathname, spots.get(key)); });
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cat]");
    if (c) { cat = c.dataset.cat; shop(); $("cats").querySelector(`[data-cat="${CSS.escape(cat)}"]`)?.focus({ preventScroll: true }); return; }
    const q = e.target.closest(".qa button"); if (q) return ask(q.closest(".qa"));
    const a = e.target.closest("a[href]");
    if (!a || a.target || a.origin !== location.origin || e.metaKey || e.ctrlKey || e.shiftKey || e.button || a.getAttribute("href")[0] === "#") return;
    if (/^\/(shop|help|p\/[^/]+)?$/.test(a.pathname)) { e.preventDefault(); go(a.href); }
  });

  fetch("/api/store", { cache: "no-store" }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((data) => {
    S = data; products = S.products.filter((p) => !p.hidden);
    products.sort((a, b) => !pics(a).on - !pics(b).on); // no photo yet: shown with the logo, after the others
    fixed(); shop(); films(); show(location.pathname);
    document.documentElement.classList.add("up");
  }).catch(() => {
    $("rows").innerHTML = `<p class="none">The candles could not load. Please check your internet and open the page again.</p>`;
    document.documentElement.classList.add("up");
  });
})();
