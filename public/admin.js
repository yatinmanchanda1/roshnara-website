// Roshnara admin: log in, edit products, prices, offers and website text, then save.
// Changes stay on this page until "Save changes"; the server checks every value again.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const newId = (p) => p + "-" + Math.random().toString(16).slice(2, 10);
  const BADGES = ["", "NEW", "BEST SELLER", "LIMITED", "SALE"];
  const ICON = {
    up: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>',
    grip: '<svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor"><circle cx="4" cy="4" r="1.6"/><circle cx="10" cy="4" r="1.6"/><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="4" cy="16" r="1.6"/><circle cx="10" cy="16" r="1.6"/></svg>',
    del: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  };

  let saved = null, draft = null;
  const open = new Set();

  function toast(msg, bad) {
    const t = $("toast"); t.textContent = msg; t.classList.toggle("bad", !!bad); t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3200);
  }
  async function call(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store" });
    let data = {}; try { data = await r.json(); } catch {}
    if (r.status === 401 && url !== "/api/login") { showLogin("You were logged out. Please log in again; your unsaved changes are still here."); throw new Error("401"); }
    if (!r.ok) throw new Error(data.error || "Something went wrong.");
    return data;
  }
  function confirmBox(title, text, yes = "Delete") {
    return new Promise((resolve) => {
      $("cTitle").textContent = title; $("cText").textContent = text; $("cYes").textContent = yes; $("cYes").classList.toggle("danger", yes === "Delete");
      const d = $("confirm"); d.showModal();
      const done = (v) => { d.close(); $("cYes").onclick = $("cNo").onclick = null; resolve(v); };
      $("cYes").onclick = () => done(true); $("cNo").onclick = () => done(false);
      d.onclose = () => resolve(false);
    });
  }

  // ---------- login ----------
  function showLogin(msg) {
    $("login").hidden = false; $("app").hidden = true;
    $("loginErr").textContent = msg || "";
    $("pw").value = ""; $("pw").focus();
  }
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginBtn").disabled = true; $("loginErr").textContent = "";
    try {
      await call("POST", "/api/login", { password: $("pw").value });
      $("pw").value = "";
      $("login").hidden = true;
      await openApp();
    } catch (err) { $("loginErr").textContent = err.message; }
    finally { $("loginBtn").disabled = false; }
  });
  $("logout").addEventListener("click", async () => {
    if (dirty() && !(await confirmBox("Log out without saving?", "Your unsaved changes will be lost.", "Log out"))) return;
    try { await call("POST", "/api/logout", {}); } catch {}
    saved = draft = null; location.reload();
  });

  async function openApp() {
    if (!draft) { saved = await call("GET", "/api/store"); draft = copy(saved); draft.coupons ||= []; saved.coupons ||= []; }
    $("app").hidden = false;
    renderAll();
  }

  // ---------- dirty tracking ----------
  const strip = (s) => { const c = copy(s); delete c.updatedAt; return JSON.stringify(c); };
  const dirty = () => draft && saved && strip(draft) !== strip(saved);
  function mark() {
    const d = dirty();
    $("savebar").classList.toggle("dirty", d);
    $("saveState").textContent = d ? "You have unsaved changes" : "All changes saved";
    $("save").disabled = $("undo").disabled = !d;
  }
  addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- tabs ----------
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b));
    document.querySelectorAll(".tab").forEach((t) => (t.hidden = t.id !== "tab-" + b.dataset.tab));
  }));

  // ---------- products ----------
  const pic = (p) => (p.image ? `<img src="${esc(p.image)}" alt="">` : RArt.draw(p.art, p.color));
  function chips(p) {
    const c = [];
    c.push(`<span class="chip">${p.price ? (p.salePrice ? `<s>${rs(p.price)}</s> ${rs(p.salePrice)}` : rs(p.price)) : "Price on request"}</span>`);
    if (p.salePrice) c.push(`<span class="chip red">On sale</span>`);
    if (p.badge) c.push(`<span class="chip gold">${esc(p.badge)}</span>`);
    if (p.bestseller) c.push(`<span class="chip">Bestseller</span>`);
    if (p.soldOut) c.push(`<span class="chip grey">Sold out</span>`);
    if (p.hidden) c.push(`<span class="chip grey">Hidden</span>`);
    return c.join("");
  }
  function prodHtml(p, i, n) {
    const f = (k, label, attrs = "", hint = "") => `<div><label for="${k}-${p.id}">${label}</label><input id="${k}-${p.id}" data-p="${esc(p.id)}" data-k="${k}" value="${esc(p[k])}" ${attrs}>${hint}</div>`;
    const saleBad = p.salePrice && (!p.price || p.salePrice >= p.price);
    return `<details class="prod" data-id="${esc(p.id)}" ${open.has(p.id) ? "open" : ""}>
      <summary>${sumHtml(p)}</summary>
      <div class="pbody">
        <div class="pimg">
          <div class="big">${pic(p)}</div>
          <div>
            <label class="btn line sm" for="img-${p.id}" style="width:100%">${p.image ? "Change photo" : "Upload photo"}</label>
            <input id="img-${p.id}" class="sr" type="file" accept="image/jpeg,image/png,image/webp" data-upload="${esc(p.id)}">
            ${p.image ? `<button class="btn line sm" type="button" data-noimg="${esc(p.id)}" style="width:100%;margin-top:6px">Remove photo</button>` : ""}
            <label for="art-${p.id}">Candle shape ${p.image ? "(used if no photo)" : ""}</label>
            <select id="art-${p.id}" data-p="${esc(p.id)}" data-k="art">${RArt.kinds.map((k) => `<option value="${k}" ${k === p.art ? "selected" : ""}>${RArt.names[k]}</option>`).join("")}</select>
            <label for="color-${p.id}">Wax colour</label>
            <input id="color-${p.id}" type="color" data-p="${esc(p.id)}" data-k="color" value="${esc(p.color)}">
          </div>
        </div>
        <div>
          <div class="g2">
            <div class="span2">${f("name", "Name", 'maxlength="80" required')}</div>
            <div><label for="category-${p.id}">Category</label><input id="category-${p.id}" data-p="${esc(p.id)}" data-k="category" value="${esc(p.category)}" list="catlist" maxlength="40"></div>
            ${f("pack", "Pack or size", 'maxlength="40" placeholder="Pack of 10"')}
            ${f("price", "Price (₹)", 'type="number" min="0" step="1" inputmode="numeric"', '<p class="hint">0 shows "Price on request"</p>')}
            ${f("salePrice", "Sale price (₹)", 'type="number" min="0" step="1" inputmode="numeric" placeholder="Leave empty if not on sale"', `<p class="hint" ${saleBad ? 'style="color:var(--red)"' : ""}>${saleBad ? "Must be lower than the price, or it will be ignored" : "Shows the price crossed out"}</p>`)}
            <div><label for="badge-${p.id}">Label on the photo</label><select id="badge-${p.id}" data-p="${esc(p.id)}" data-k="badge">${BADGES.map((b) => `<option value="${b}" ${b === p.badge ? "selected" : ""}>${b || "None"}</option>`).join("")}</select></div>
            <div class="span2"><label for="description-${p.id}">Description</label><textarea id="description-${p.id}" data-p="${esc(p.id)}" data-k="description" rows="3" maxlength="500">${esc(p.description)}</textarea></div>
          </div>
          <div class="checks">
            <label><input type="checkbox" data-p="${esc(p.id)}" data-k="soldOut" ${p.soldOut ? "checked" : ""}> Sold out</label>
            <label><input type="checkbox" data-p="${esc(p.id)}" data-k="bestseller" ${p.bestseller ? "checked" : ""}> Show in bestsellers</label>
            <label><input type="checkbox" data-p="${esc(p.id)}" data-k="hidden" ${p.hidden ? "checked" : ""}> Hide from website</label>
          </div>
          <div class="prow">
            <div><button class="iconbtn" type="button" data-move="${esc(p.id)}" data-d="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>${ICON.up}</button><button class="iconbtn" type="button" data-move="${esc(p.id)}" data-d="1" aria-label="Move down" ${i === n - 1 ? "disabled" : ""}>${ICON.down}</button></div>
            <button class="btn line sm" type="button" data-dup="${esc(p.id)}">Duplicate</button>
            <button class="btn line sm" type="button" data-delp="${esc(p.id)}">${ICON.del} Delete product</button>
          </div>
        </div>
      </div>
    </details>`;
  }
  // Dragging is off while a search is typed, since only some products are showing.
  const gripHtml = (on = true) => `<span class="grip" data-grip title="Drag to move" aria-hidden="true"${on ? "" : ' style="visibility:hidden"'}>${ICON.grip}</span>`;
  function sumHtml(p) {
    return `${gripHtml(!$("filter").value.trim())}<span class="th">${pic(p)}</span><span><b>${esc(p.name) || "<i>New product</i>"}</b><small>${esc(p.category)}${p.pack ? " · " + esc(p.pack) : ""}</small></span><span class="chips">${chips(p)}</span>`;
  }
  function renderProducts() {
    const q = $("filter").value.trim().toLowerCase();
    const list = draft.products;
    const shown = list.filter((p) => !q || (p.name + " " + p.category).toLowerCase().includes(q));
    $("plist").innerHTML = (shown.length ? shown.map((p) => prodHtml(p, list.indexOf(p), list.length)).join("") : `<p class="muted">No products match.</p>`)
      + `<datalist id="catlist">${draft.settings.categories.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>`;
  }
  function refreshProduct(id) {
    const el = document.querySelector(`.prod[data-id="${CSS.escape(id)}"]`);
    const p = draft.products.find((x) => x.id === id);
    if (!el || !p) return;
    el.querySelector("summary").innerHTML = sumHtml(p);
    el.querySelector(".pimg .big").innerHTML = pic(p);
    const hint = el.querySelector(`[data-k="salePrice"]`).nextElementSibling;
    const bad = p.salePrice && (!p.price || p.salePrice >= p.price);
    hint.textContent = bad ? "Must be lower than the price, or it will be ignored" : "Shows the price crossed out";
    hint.style.color = bad ? "var(--red)" : "";
  }
  $("plist").addEventListener("toggle", (e) => { const d = e.target; if (d.classList?.contains("prod")) d.open ? open.add(d.dataset.id) : open.delete(d.dataset.id); }, true);
  $("plist").addEventListener("input", (e) => {
    const t = e.target, id = t.dataset.p, k = t.dataset.k;
    if (!id || !k) return;
    const p = draft.products.find((x) => x.id === id);
    if (t.type === "checkbox") p[k] = t.checked;
    else if (k === "price" || k === "salePrice") p[k] = Math.max(0, Math.round(Number(t.value) || 0));
    else p[k] = t.value;
    refreshProduct(id); renderSales(); mark();
  });
  $("plist").addEventListener("change", async (e) => {
    const t = e.target;
    if (!t.dataset.upload || !t.files[0]) return;
    const id = t.dataset.upload;
    try {
      toast("Uploading photo…");
      const url = await upload(t.files[0]);
      draft.products.find((x) => x.id === id).image = url;
      open.add(id); renderProducts(); mark(); toast("Photo added. Press Save changes to put it on the website.");
    } catch (err) { if (err.message !== "401") toast(err.message, true); }
  });
  $("plist").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const list = draft.products;
    if (b.dataset.move) {
      const i = list.findIndex((x) => x.id === b.dataset.move), j = i + Number(b.dataset.d);
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]]; renderProducts(); mark();
      document.querySelector(`.prod[data-id="${CSS.escape(b.dataset.move)}"] [data-move][data-d="${b.dataset.d}"]`)?.focus();
    }
    if (b.dataset.dup) {
      const i = list.findIndex((x) => x.id === b.dataset.dup), c = { ...copy(list[i]), id: newId("p") };
      c.name = (c.name + " copy").trim().slice(0, 80); c.hidden = true;
      list.splice(i + 1, 0, c); open.delete(b.dataset.dup); open.add(c.id); renderProducts(); renderSales(); mark();
      $("name-" + c.id).focus(); $("name-" + c.id).select(); toast("Copied. The copy is hidden until you untick Hide from website.");
    }
    if (b.dataset.noimg) { list.find((x) => x.id === b.dataset.noimg).image = ""; renderProducts(); mark(); }
    if (b.dataset.delp) {
      const p = list.find((x) => x.id === b.dataset.delp);
      if (await confirmBox(`Delete "${p.name || "this product"}"?`, "It goes off the website when you save. Until then you can press Undo changes.")) {
        draft.products = list.filter((x) => x !== p); renderProducts(); renderSales(); mark();
      }
    }
  });
  $("filter").addEventListener("input", renderProducts);
  $("addProduct").addEventListener("click", () => {
    const id = newId("p");
    draft.products.unshift({ id, name: "", category: draft.settings.categories[0] || "", pack: "", description: "", price: 0, salePrice: 0, badge: "NEW", soldOut: false, bestseller: false, hidden: false, image: "", art: "pillar", color: "#FFF6E4" });
    open.add(id); $("filter").value = ""; renderProducts(); mark();
    $("name-" + id).focus();
  });

  async function upload(file, max = 1200) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Please choose a JPG, PNG or WebP photo.");
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That photo could not be opened.")); i.src = URL.createObjectURL(file); });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    const data = c.toDataURL("image/jpeg", 0.82);
    return (await call("POST", "/api/upload", { data })).url;
  }

  // ---------- offer codes ----------
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const day = (d) => new Date(d + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const cutName = (c) => (c.kind === "percent" ? `${c.value}% off` : `${rs(c.value)} off`);
  const couponBad = (c) => !c.code ? "Type a code, like DIWALI20." : draft.coupons.some((o) => o !== c && o.code === c.code) ? "Another offer already uses this code."
    : !c.value ? "Fill in how much comes off." : c.kind === "percent" && c.value > 90 ? "The most you can take off is 90%." : "";
  function couponState(c) {
    const bad = couponBad(c);
    if (bad) return [bad, "red", "Not ready"];
    const what = `${cutName(c)}${c.min ? ` orders of ${rs(c.min)} or more` : " any order"}${c.ends ? `, until ${day(c.ends)}` : ", no end date"}.`;
    return !c.active ? [what, "grey", "Off"] : c.ends && c.ends < today() ? [what, "grey", "Ended"] : [what, "green", "Running"];
  }
  function renderCoupons() {
    $("couponList").innerHTML = draft.coupons.length ? draft.coupons.map((c) => `<div class="coupon" data-c="${esc(c.id)}">
      <div class="cgrid">
        <div class="ccode"><label for="cc-${c.id}">Code</label><input id="cc-${c.id}" data-k="code" value="${esc(c.code)}" maxlength="30" placeholder="DIWALI20" autocomplete="off"></div>
        <div><label for="ck-${c.id}">Discount</label><select id="ck-${c.id}" data-k="kind"><option value="percent" ${c.kind === "percent" ? "selected" : ""}>Percent (%)</option><option value="amount" ${c.kind === "amount" ? "selected" : ""}>Rupees (₹)</option></select></div>
        <div><label for="cv-${c.id}">How much</label><input id="cv-${c.id}" data-k="value" type="number" min="1" step="1" inputmode="numeric" value="${c.value || ""}" placeholder="20"></div>
        <div><label for="cm-${c.id}">Smallest order (₹)</label><input id="cm-${c.id}" data-k="min" type="number" min="0" step="1" inputmode="numeric" value="${c.min || ""}" placeholder="Any"></div>
        <div><label for="ce-${c.id}">Last day</label><input id="ce-${c.id}" data-k="ends" type="date" value="${esc(c.ends)}"></div>
      </div>
      <p class="cstate"></p>
      <div class="cact"><label class="switch"><input type="checkbox" data-k="active" ${c.active ? "checked" : ""}><span>Running</span></label>
        <button class="btn line sm" type="button" data-cbar>Show in offer bar</button><button class="btn line sm" type="button" data-cpop>Use in pop-up</button>
        <button class="iconbtn" type="button" data-cdel aria-label="Delete offer code">${ICON.del}</button></div></div>`).join("")
      : `<p class="muted">No offer codes yet.</p>`;
    couponStates();
  }
  function couponStates() {
    for (const el of $("couponList").querySelectorAll(".coupon")) {
      const c = draft.coupons.find((x) => x.id === el.dataset.c), [text, tone, word] = couponState(c);
      el.querySelector(".cstate").innerHTML = `<span class="chip ${tone}">${word}</span> ${esc(text)}`;
      el.querySelectorAll("[data-cbar],[data-cpop]").forEach((b) => (b.disabled = !!couponBad(c)));
    }
    popNote();
  }
  /** Warn when the pop-up promises a code that does nothing. */
  function popNote() {
    const code = draft.popup.code, c = draft.coupons.find((x) => x.code === code), ok = c && couponState(c)[2] === "Running";
    $("popCodeNote").textContent = !code ? "" : ok ? `This code gives ${cutName(c)}.` : c ? "This code is not running, so customers cannot use it. Turn it on under Offer codes." : "This code has no discount under Offer codes, so nothing comes off in the bag. Add it there, or take the discount off yourself when you confirm.";
    $("popCodeNote").className = "small " + (!code || ok ? "muted" : "warn");
  }
  $("couponList").addEventListener("input", (e) => {
    const t = e.target, row = t.closest(".coupon"), k = t.dataset.k; if (!row || !k) return;
    const c = draft.coupons.find((x) => x.id === row.dataset.c);
    if (k === "active") c.active = t.checked;
    else if (k === "value" || k === "min") c[k] = Math.max(0, Math.round(Number(t.value) || 0));
    else if (k === "code") { c.code = t.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""); if (t.value !== c.code) t.value = c.code; }
    else c[k] = t.value;
    couponStates(); mark();
  });
  $("couponList").addEventListener("click", async (e) => {
    const b = e.target.closest("button"), row = e.target.closest(".coupon"); if (!b || !row) return;
    const c = draft.coupons.find((x) => x.id === row.dataset.c);
    if (b.dataset.cbar !== undefined) {
      draft.announcements.unshift({ id: newId("a"), text: `${cutName(c)}${c.min ? ` orders of ${rs(c.min)} or more` : " your order"} with code ${c.code}${c.ends ? `, until ${day(c.ends)}` : ""}`.slice(0, 140), active: true });
      renderAnn(); mark(); toast("Added to the offer bar messages below.");
    }
    if (b.dataset.cpop !== undefined) {
      Object.assign(draft.popup, { active: true, eyebrow: draft.popup.eyebrow || "You've got", title: cutName(c).toUpperCase(), text: `${c.min ? `orders of ${rs(c.min)} or more` : "your order"}. The code is added to your bag for you.`, code: c.code, button: draft.popup.button || "Yes, I want it" });
      renderPopup(); mark(); toast("The welcome pop-up now shows this offer.");
    }
    if (b.dataset.cdel !== undefined && (await confirmBox(`Delete the code "${c.code || "new offer"}"?`, "Customers cannot use it after you save."))) { draft.coupons = draft.coupons.filter((x) => x !== c); renderCoupons(); mark(); }
  });
  $("addCoupon").addEventListener("click", () => {
    const c = { id: newId("c"), code: "", kind: "percent", value: 0, min: 0, ends: "", active: true };
    draft.coupons.unshift(c); renderCoupons(); mark(); $("cc-" + c.id).focus();
  });

  // ---------- sale on many candles ----------
  const inSale = () => draft.products.filter((p) => p.price && ($("saleCat").value === "*" || p.category === $("saleCat").value));
  $("saleGo").addEventListener("click", () => {
    const pct = Math.round(Number($("salePct").value));
    if (!(pct >= 1 && pct <= 90)) { $("salePct").focus(); return toast("Type a percent from 1 to 90.", true); }
    const list = inSale();
    if (!list.length) return toast("None of these candles has a price yet.", true);
    list.forEach((p) => { const s = Math.max(1, Math.round(p.price * (100 - pct) / 100)); p.salePrice = s < p.price ? s : 0; });
    renderProducts(); renderSales(); mark(); toast(`${list.length} ${list.length === 1 ? "candle is" : "candles are"} ${pct}% off. Press Save changes to put it on the website.`);
  });
  $("saleEnd").addEventListener("click", () => {
    const list = inSale().filter((p) => p.salePrice);
    if (!list.length) return toast("None of these candles is on sale.", true);
    list.forEach((p) => { p.salePrice = 0; });
    renderProducts(); renderSales(); mark(); toast(`Sale ended for ${list.length} ${list.length === 1 ? "candle" : "candles"}. Press Save changes.`);
  });

  // ---------- offer bar and pop-up ----------
  function renderAnn() {
    const list = draft.announcements;
    $("annList").innerHTML = list.length ? list.map((a, i) => `<div class="arow" data-i="${i}">
      ${gripHtml()}
      <input type="checkbox" data-a="${i}" data-k="active" ${a.active ? "checked" : ""} aria-label="Show this message">
      <input data-a="${i}" data-k="text" value="${esc(a.text)}" maxlength="140" aria-label="Message">
      <button class="iconbtn" type="button" data-amove="${i}" data-d="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>${ICON.up}</button>
      <button class="iconbtn" type="button" data-amove="${i}" data-d="1" aria-label="Move down" ${i === list.length - 1 ? "disabled" : ""}>${ICON.down}</button>
      <button class="iconbtn" type="button" data-adel="${i}" aria-label="Delete message">${ICON.del}</button></div>`).join("")
      : `<p class="muted">No messages. The offer bar is hidden.</p>`;
  }
  $("annList").addEventListener("input", (e) => {
    const t = e.target; if (t.dataset.a === undefined) return;
    draft.announcements[+t.dataset.a][t.dataset.k] = t.type === "checkbox" ? t.checked : t.value; mark();
  });
  $("annList").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const l = draft.announcements;
    if (b.dataset.amove !== undefined) { const i = +b.dataset.amove, j = i + +b.dataset.d; [l[i], l[j]] = [l[j], l[i]]; }
    if (b.dataset.adel !== undefined) l.splice(+b.dataset.adel, 1);
    renderAnn(); mark();
  });
  $("addAnn").addEventListener("click", () => {
    draft.announcements.push({ id: newId("a"), text: "", active: true }); renderAnn(); mark();
    const inputs = $("annList").querySelectorAll('[data-k="text"]'); inputs[inputs.length - 1].focus();
  });
  const POP = { popActive: "active", popEyebrow: "eyebrow", popTitle: "title", popText: "text", popCode: "code", popButton: "button" };
  function renderPopup() {
    for (const [id, k] of Object.entries(POP)) { const el = $(id); if (el.type === "checkbox") el.checked = draft.popup[k]; else el.value = draft.popup[k]; }
    popNote();
  }
  for (const [id, k] of Object.entries(POP)) $(id).addEventListener("input", (e) => {
    const t = e.target;
    draft.popup[k] = t.type === "checkbox" ? t.checked : k === "code" ? t.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") : t.value;
    if (k === "code" && t.value !== draft.popup.code) t.value = draft.popup.code;
    popNote(); mark();
  });
  function renderSales() {
    const cur = $("saleCat").value, cats = [...new Set(draft.products.map((p) => p.category).filter(Boolean))];
    $("saleCat").innerHTML = `<option value="*">All candles</option>` + cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $("saleCat").value = cats.includes(cur) ? cur : "*";
    const on = draft.products.filter((p) => p.salePrice && p.price && p.salePrice < p.price);
    $("saleList").innerHTML = on.length ? on.map((p) => `<p><span>${esc(p.name)}</span><span><s>${rs(p.price)}</s>${rs(p.salePrice)}</span></p>`).join("") : `<p class="muted">No candles are on sale right now.</p>`;
  }

  // ---------- website text ----------
  function renderSite() {
    document.querySelectorAll("[data-s]").forEach((el) => (el.value = draft.settings[el.dataset.s] ?? ""));
    $("s-categories").value = draft.settings.categories.join("\n");
    const img = draft.settings.heroImage;
    $("heroImg").innerHTML = `${img ? `<span class="th"><img src="${esc(img)}" alt=""></span>` : `<span class="muted small">Showing your candles</span>`}
      <label class="btn line sm" for="heroFile">${img ? "Change photo" : "Upload photo"}</label><input id="heroFile" class="sr" type="file" accept="image/jpeg,image/png,image/webp">
      ${img ? `<button class="btn line sm" type="button" id="heroNoImg">Remove</button>` : ""}`;
    renderShots();
    renderFaq();
  }
  // Photos for the banner slides, category tiles and the story. "story" is the story photo, the rest are categories.
  const shotOf = (k) => (k === "story" ? draft.settings.storyImage : (draft.settings.categoryPhotos || {})[k.slice(4)]) || "";
  function setShot(k, url) {
    if (k === "story") draft.settings.storyImage = url;
    else { const all = { ...draft.settings.categoryPhotos }; if (url) all[k.slice(4)] = url; else delete all[k.slice(4)]; draft.settings.categoryPhotos = all; }
    renderShots(); mark();
  }
  function shotRow(k, name, i) {
    const img = shotOf(k);
    return `<div class="imgrow shot"><span class="th">${img ? `<img src="${esc(img)}" alt="">` : ""}</span><b>${esc(name)}</b>
      <label class="btn line sm" for="shot-${i}">${img ? "Change photo" : "Upload photo"}</label><input id="shot-${i}" class="sr" type="file" accept="image/jpeg,image/png,image/webp" data-shot="${esc(k)}" aria-label="Photo for ${esc(name)}">
      ${img ? `<button class="btn line sm" type="button" data-noshot="${esc(k)}">Remove</button>` : ""}</div>`;
  }
  function renderShots() {
    $("catShots").innerHTML = draft.settings.categories.map((c, i) => shotRow("cat:" + c, c, i)).join("");
    $("storyShot").innerHTML = shotRow("story", "Story photo (optional)", "story");
  }
  $("tab-site").addEventListener("change", async (e) => {
    const k = e.target.dataset.shot, file = k && e.target.files[0];
    if (!file) return;
    try { toast("Uploading photo…"); setShot(k, await upload(file, 1800)); toast("Photo added. Press Save changes to put it on the website."); }
    catch (err) { if (err.message !== "401") toast(err.message, true); }
  });
  $("tab-site").addEventListener("click", (e) => { const b = e.target.closest("[data-noshot]"); if (b) setShot(b.dataset.noshot, ""); });
  document.querySelectorAll("[data-s]").forEach((el) => el.addEventListener("input", () => {
    let v = el.value;
    if (el.dataset.s === "whatsapp") { v = v.replace(/\D/g, ""); el.value = v; }
    if (el.dataset.s === "instagram") { v = v.replace(/^@/, "").replace(/[^\w.]/g, ""); el.value = v; }
    draft.settings[el.dataset.s] = v; mark();
  }));
  $("s-categories").addEventListener("input", (e) => {
    draft.settings.categories = [...new Set(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))].slice(0, 12); renderShots(); mark();
  });
  $("heroImg").addEventListener("change", async (e) => {
    if (e.target.id !== "heroFile" || !e.target.files[0]) return;
    try { toast("Uploading photo…"); draft.settings.heroImage = await upload(e.target.files[0], 2000); renderSite(); mark(); toast("Banner photo added. Press Save changes."); }
    catch (err) { if (err.message !== "401") toast(err.message, true); }
  });
  $("heroImg").addEventListener("click", (e) => { if (e.target.id === "heroNoImg") { draft.settings.heroImage = ""; renderSite(); mark(); } });
  function renderFaq() {
    const l = draft.faq;
    $("faqList").innerHTML = l.map((f, i) => `<div class="frow" data-i="${i}">
      <label for="fq-${i}">Question</label><input id="fq-${i}" data-f="${i}" data-k="q" value="${esc(f.q)}" maxlength="160">
      <label for="fa-${i}">Answer</label><textarea id="fa-${i}" data-f="${i}" data-k="a" rows="3" maxlength="700">${esc(f.a)}</textarea>
      <div class="crow">${gripHtml()}<button class="iconbtn" type="button" data-fmove="${i}" data-d="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>${ICON.up}</button><button class="iconbtn" type="button" data-fmove="${i}" data-d="1" aria-label="Move down" ${i === l.length - 1 ? "disabled" : ""}>${ICON.down}</button><button class="iconbtn" type="button" data-fdel="${i}" aria-label="Delete question">${ICON.del}</button></div></div>`).join("");
  }
  $("faqList").addEventListener("input", (e) => { const t = e.target; if (t.dataset.f === undefined) return; draft.faq[+t.dataset.f][t.dataset.k] = t.value; mark(); });
  $("faqList").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const l = draft.faq;
    if (b.dataset.fmove !== undefined) { const i = +b.dataset.fmove, j = i + +b.dataset.d; [l[i], l[j]] = [l[j], l[i]]; }
    if (b.dataset.fdel !== undefined) l.splice(+b.dataset.fdel, 1);
    renderFaq(); mark();
  });
  $("addFaq").addEventListener("click", () => { draft.faq.push({ q: "", a: "" }); renderFaq(); mark(); $("fq-" + (draft.faq.length - 1)).focus(); });

  // ---------- drag to reorder (mouse and touch) ----------
  // Hold the ⋮⋮ handle and move up or down; the list reorders as you go. The arrows still work too.
  function sortable(box, sel, key, done) {
    let drag = null;
    box.addEventListener("pointerdown", (e) => {
      const g = e.target.closest("[data-grip]");
      if (!g || e.button > 0 || g.style.visibility === "hidden") return;
      const item = g.closest(sel);
      if (!item) return;
      e.preventDefault();
      drag = { item, pid: e.pointerId, before: [...box.querySelectorAll(sel)].map(key).join("|") };
      g.setPointerCapture(e.pointerId);
      item.classList.add("dragging");
      document.body.classList.add("sorting");
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const y = e.clientY;
      const others = [...box.querySelectorAll(sel)].filter((x) => x !== drag.item);
      const next = others.find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
      if (next) { if (drag.item.nextElementSibling !== next) box.insertBefore(drag.item, next); }
      else if (others.length && others[others.length - 1].nextElementSibling !== drag.item) others[others.length - 1].after(drag.item);
      if (y < 90) scrollBy(0, -14); else if (y > innerHeight - 110) scrollBy(0, 14);
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      drag.item.classList.remove("dragging");
      document.body.classList.remove("sorting");
      const order = [...box.querySelectorAll(sel)].map(key);
      const changed = order.join("|") !== drag.before;
      drag = null;
      if (changed) done(order);
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    // a press on the handle must not open or close a product
    box.addEventListener("click", (e) => { if (e.target.closest("[data-grip]")) e.preventDefault(); }, true);
  }
  sortable($("plist"), ".prod", (el) => el.dataset.id, (ids) => {
    const byId = new Map(draft.products.map((p) => [p.id, p]));
    draft.products = ids.map((id) => byId.get(id)).filter(Boolean);
    renderProducts(); renderSales(); mark();
  });
  sortable($("annList"), ".arow", (el) => el.dataset.i, (idx) => {
    const old = draft.announcements; draft.announcements = idx.map((i) => old[+i]); renderAnn(); mark();
  });
  sortable($("faqList"), ".frow", (el) => el.dataset.i, (idx) => {
    const old = draft.faq; draft.faq = idx.map((i) => old[+i]); renderFaq(); mark();
  });

  // ---------- save / undo ----------
  function renderAll() { renderProducts(); renderCoupons(); renderAnn(); renderPopup(); renderSales(); renderSite(); mark(); }
  $("undo").addEventListener("click", async () => {
    if (!(await confirmBox("Undo all unsaved changes?", "Everything goes back to how it was at the last save.", "Undo changes"))) return;
    draft = copy(saved); renderAll(); toast("Changes undone.");
  });
  $("save").addEventListener("click", async () => {
    const unnamed = draft.products.find((p) => !p.name.trim());
    if (unnamed) { open.add(unnamed.id); document.querySelector('[data-tab="products"]').click(); $("filter").value = ""; renderProducts(); $("name-" + unnamed.id).focus(); toast("Give every product a name before saving.", true); return; }
    const badOffer = draft.coupons.find(couponBad);
    if (badOffer) { document.querySelector('[data-tab="offers"]').click(); $((couponBad(badOffer).includes("come") || couponBad(badOffer).includes("90%") ? "cv-" : "cc-") + badOffer.id).focus(); toast(couponBad(badOffer), true); return; }
    if (!draft.settings.whatsapp || draft.settings.whatsapp.length < 10) { document.querySelector('[data-tab="site"]').click(); $("s-whatsapp").focus(); toast("Please enter the WhatsApp number with country code, like 919873342241.", true); return; }
    $("save").disabled = true; $("saveState").textContent = "Saving…";
    try {
      saved = await call("PUT", "/api/store", draft);
      draft = copy(saved); renderAll(); toast("Saved. The website is updated.");
    } catch (err) { mark(); if (err.message !== "401") toast(err.message, true); }
  });
  addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (!$("save").disabled) $("save").click(); } });

  // ---------- start ----------
  (async () => {
    try {
      const me = await call("GET", "/api/me");
      if (me.admin) {
        await openApp();
        if (!me.canSave) toast("Saving is not set up yet: in Vercel, add Upstash Redis under Storage, connect it to this project and redeploy.", true);
      }
      else showLogin(me.passwordSet ? "" : "No admin password is set yet. On the computer running the website, run: npm run set-password");
    } catch { showLogin("Could not reach the website server."); }
  })();
})();
