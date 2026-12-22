// The preview beside the admin forms: the real shop page in a frame, showing the changes before they are saved.
// Click into any field and the preview goes to the place on the website where it shows.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const frame = $("pvFrame"), wide = matchMedia("(min-width:1180px)");
  const WIDTH = { phone: 390, computer: 1280 };
  let size = "phone", ready = false, timer = 0;
  // the last place looked at in each tab
  const at = { products: { place: "card", id: null }, offers: { place: "bar", id: null }, site: { place: "hero", id: null } };
  const draft = () => window.RAdmin.draft;
  const tab = () => document.querySelector('[data-tab][aria-selected="true"]').dataset.tab;
  const isOpen = () => !$("app").hidden && (wide.matches || $("pv").classList.contains("open"));

  // ---------- where things show ----------
  const PLACES = {
    products: [["card", "All candles"], ["best", "Bestsellers"], ["new", "New candle"], ["view", "Close-up"], ["hero", "Top banner"]],
    offers: [["bar", "Offer bar"], ["popup", "Pop-up"], ["bag", "Code in the bag"], ["card", "Sale prices"]],
    site: [["hero", "Top banner"], ["header", "Shop name"], ["cats", "Categories"], ["tagline", "Tagline"], ["story", "Our story"], ["contact", "Contact"], ["faq", "Questions"], ["footer", "Bottom of page"]],
  };
  const FIELDS = { heroStyle: "hero", heroEyebrow: "hero", heroTitle: "hero", heroText: "hero", heroButton: "hero", whatsapp: "contact", instagram: "contact", city: "footer", brand: "header", tagline: "tagline", storyTitle: "story", storyText: "storyText" };
  const live = () => draft().products.filter((p) => !p.hidden);
  const onSale = (p) => p.price && p.salePrice && p.salePrice < p.price;

  /** Why a candle is not in a place, or "" if it is. */
  function whyNot(p, place) {
    if (p.hidden) return "This candle is hidden, so customers do not see it. Untick Hide from website to show it.";
    if (place === "best") {
      if (!p.bestseller) return "Not in Bestsellers. Tick Show in bestsellers to add it.";
      if (live().filter((x) => x.bestseller).indexOf(p) >= 12) return "Bestsellers shows the first 12. Move this candle up the list to include it.";
    }
    if (place === "new") {
      if (p.badge !== "NEW") return "Not in the New section. Choose the label NEW to add it.";
      if (live().filter((x) => x.badge === "NEW").indexOf(p) >= 5) return "The New section shows the first 5. Move this candle up the list to include it.";
    }
    if (place === "hero") {
      const st = draft().settings;
      if (st.heroStyle === "none") return "The banner is switched off under Website text.";
      if (st.heroImage) return "The banner shows your photo instead of candles. Change it under Website text.";
      if (p.soldOut) return "Sold out candles are not in the banner.";
      if (live().filter((x) => !x.soldOut).indexOf(p) >= 7) return "The banner shows the first 7 candles. Move this one up the list to include it.";
    }
    return "";
  }
  function look() {
    const t = tab(), d = draft(), spot = { ...at[t] };
    let what = "", note = "";
    if (t === "products") {
      const p = d.products.find((x) => x.id === spot.id) || live()[0] || d.products[0];
      if (!p) return { spot: { place: "card", id: null }, what: "No products yet", note: "" };
      spot.id = p.id; what = p.name || "New product"; note = whyNot(p, spot.place);
    } else if (t === "offers") {
      if (spot.place === "bar") {
        const a = d.announcements[spot.id];
        what = "Offer bar, at the very top";
        note = !d.announcements.some((x) => x.active && x.text.trim()) ? "No message is switched on, so the bar is hidden." : a && !a.active ? "This message is switched off. Tick it to show it." : a && !a.text.trim() ? "Type the message to see it here." : "";
      } else if (spot.place === "popup") {
        what = "Welcome pop-up, a few seconds after a visitor arrives";
        note = !d.popup.active ? "The pop-up is switched off, so customers do not see it." : !d.popup.title.trim() ? "Fill in the big text. Without it the pop-up does not show." : "";
      } else if (spot.place === "bag") {
        const c = d.coupons.find((x) => x.id === spot.id) || d.coupons[0];
        spot.id = c ? c.id : null; what = c && c.code ? `${c.code} in a customer's bag` : "An offer code in a customer's bag";
        note = !c ? "Add an offer code to see it here." : !c.code || !c.value ? "Fill in the code and how much comes off." : "";
      } else {
        const p = live().find((x) => x.id === spot.id && onSale(x)) || live().find(onSale);
        spot.id = p ? p.id : null; what = p ? `Sale price of ${p.name}` : "Sale prices"; note = p ? "" : "No candle on the website is on sale right now.";
      }
    } else {
      what = (PLACES.site.find(([k]) => k === (spot.place === "storyText" ? "story" : spot.place)) || ["", ""])[1];
      if (spot.place === "hero" && d.settings.heroStyle === "none") note = "The banner is hidden. Choose another banner style to show it.";
      if (spot.place === "faq") { const f = d.faq[spot.id]; if (f && !(f.q.trim() && f.a.trim())) note = "Fill in both the question and the answer to show it."; else if (!d.faq.length) note = "No questions yet, so this part is hidden."; }
      if (spot.place === "cats") { const empty = d.settings.categories.filter((c) => !live().some((p) => p.category === c)); if (empty.length) note = `Not shown until a candle uses it: ${empty.join(", ")}.`; }
    }
    return { spot, what, note };
  }

  // ---------- draw ----------
  function send(drawn) {
    if (!isOpen() || !draft()) return;
    if (!frame.getAttribute("src")) { frame.src = "/?preview=1"; fit(); }
    const { spot, what, note } = look(), t = tab(), p = t === "products" && draft().products.find((x) => x.id === spot.id);
    $("pvWhat").textContent = what; $("pvNote").textContent = note; $("pvNote").hidden = !note;
    const now = spot.place === "storyText" ? "story" : spot.place, key = t + JSON.stringify(PLACES[t].map(([k]) => [k === now, !!(p && whyNot(p, k))]));
    if (send.key !== key) {
      send.key = key;
      const focus = document.activeElement && document.activeElement.dataset.place;
      $("pvPlaces").innerHTML = PLACES[t].map(([k, name]) => `<button type="button" data-place="${k}" aria-pressed="${k === now}" class="${p && whyNot(p, k) ? "no" : ""}">${name}</button>`).join("");
      if (focus) $("pvPlaces").querySelector(`[data-place="${focus}"]`)?.focus();
    }
    if (ready) frame.contentWindow.postMessage({ rk: "shop", shop: draft(), spot, drawn }, location.origin);
  }
  let redraw = false;
  function soon(drawn) { redraw ||= drawn; clearTimeout(timer); timer = setTimeout(() => { const d = redraw; redraw = false; send(d); }, 180); }
  function go(t, place, id = null) { at[t] = { place, id }; soon(false); }

  addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin || !e.data || e.data.rk !== "hello") return;
    ready = true; send(true);
  });
  document.addEventListener("rk-draft", () => soon(true));

  // ---------- follow what is being edited ----------
  function follow(el) {
    const prod = el.closest(".prod"), coupon = el.closest(".coupon"), row = el.closest("#annList .arow"), q = el.closest("#faqList .frow"), k = el.dataset.k;
    if (prod) {
      const same = at.products.id === prod.dataset.id;
      return go("products", k === "description" ? "view" : k === "bestseller" ? "best" : k === "badge" && el.value === "NEW" ? "new" : k && at.products.place !== "hero" ? "card" : same ? at.products.place : "card", prod.dataset.id);
    }
    if (coupon && !el.closest("[data-cbar],[data-cpop],[data-cdel]")) return go("offers", "bag", coupon.dataset.c);
    if (row && !el.closest("button")) return go("offers", "bar", +row.dataset.i);
    if (q && !el.closest("button")) return go("site", "faq", +q.dataset.i);
    if (/^pop[A-Z]/.test(el.id)) return go("offers", "popup");
    if (el.closest(".salebar")) return go("offers", "card");
    if (el.dataset.s) return go("site", FIELDS[el.dataset.s]);
    if (el.id === "s-categories") return go("site", "cats");
    if (el.closest("#heroImg")) return go("site", "hero");
  }
  $("app").addEventListener("focusin", (e) => { if (!e.target.closest(".pv")) follow(e.target); });
  $("app").addEventListener("input", (e) => { if (!e.target.closest(".pv")) follow(e.target); });
  $("app").addEventListener("click", (e) => {
    if (e.target.closest(".pv")) return;
    const s = e.target.closest(".prod summary"), b = e.target.closest("button");
    if (s) return follow(s);
    if (!b) return;
    if (b.dataset.tab) return soon(false);
    if (b.id.startsWith("add") || b.dataset.dup) return follow(document.activeElement); // the new row's first field has the cursor
    if (b.dataset.cbar !== undefined) go("offers", "bar", 0);
    if (b.dataset.cpop !== undefined) go("offers", "popup");
    // rows move or go away: the numbers in the list have changed
    if (b.closest("#annList")) go("offers", "bar");
    if (b.closest("#faqList")) go("site", "faq");
  });
  $("pvPlaces").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const t = tab(), keep = t === "products" || at[t].place === b.dataset.place; go(t, b.dataset.place, keep ? look().spot.id : null);
  });

  // ---------- size ----------
  /** The shop is laid out at its real width and made smaller to fit. */
  function fit() {
    const box = $("pvBox"), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    const W = WIDTH[size], k = size === "phone" ? Math.min(1, w / W, h / 640) : w / W;
    frame.style.width = W + "px"; frame.style.height = h / k + "px";
    frame.style.transform = `scale(${k})`; frame.style.left = Math.max(0, (w - W * k) / 2) + "px";
  }
  new ResizeObserver(fit).observe($("pvBox"));
  document.querySelector(".pv-size").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    size = b.dataset.size; document.querySelectorAll(".pv-size button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    $("pv").classList.toggle("computer", size === "computer"); fit();
    if (ready) { ready = false; frame.contentWindow.location.reload(); } // 3D scenes and phone layout start again at the new size
  });

  // ---------- small screens: the preview opens over the forms ----------
  const over = (on) => { $("pv").classList.toggle("open", on); document.body.classList.toggle("pv-over", on); if (on) { fit(); send(true); $("pvClose").focus(); } else $("pvOpen").focus(); };
  $("pvOpen").addEventListener("click", () => over(true));
  $("pvClose").addEventListener("click", () => over(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && $("pv").classList.contains("open") && !document.querySelector("dialog[open]")) over(false); });
  wide.addEventListener("change", () => { $("pv").classList.remove("open"); document.body.classList.remove("pv-over"); send(true); });
})();
