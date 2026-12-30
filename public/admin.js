// Roshnara admin: log in, add and edit products, change the shop details, then save.
// Changes stay on this page until "Save changes"; the server checks every value again.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const newId = (p) => p + "-" + Math.random().toString(16).slice(2, 10);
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
    if (!draft) { saved = await call("GET", "/api/store"); draft = copy(saved); }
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
    scrollTo(0, 0);
  }));

  // ---------- products ----------
  // The shop has its own pictures for the candles it started with. Everything else needs a photo.
  const KINDS = ["floral", "jar", "flower", "urli", "poker", "bubble", "daisy"];
  const picOf = (p, off) => (p.image ? (off ? p.imageOff : p.image) : KINDS.includes(p.art) ? `/img/glow/${p.art}-${off ? "off" : "on"}.webp` : "") || "";
  const img = (src) => (src ? `<img src="${esc(src)}" alt="">` : "");
  function chips(p) {
    const c = [`<span class="price">${p.price ? (p.salePrice && p.salePrice < p.price ? `<s>${rs(p.price)}</s> ${rs(p.salePrice)}` : rs(p.price)) : "Price on request"}</span>`];
    if (!picOf(p)) c.push(`<span class="chip red">Needs a photo</span>`);
    if (p.soldOut) c.push(`<span class="chip">Sold out</span>`);
    if (p.hidden) c.push(`<span class="chip">Hidden</span>`);
    return c.join("");
  }
  const cats = () => [...new Set([...draft.settings.categories, ...draft.products.map((p) => p.category)].filter(Boolean))];
  const catHtml = (p) => `<label for="category-${p.id}">Category</label><select id="category-${p.id}" data-p="${esc(p.id)}" data-k="category">${cats().map((c) => `<option ${c === p.category ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="+">Add a new category</option></select>`;
  function shotHtml(p, off) {
    const src = picOf(p, off), k = off ? "imageOff" : "image";
    return `<div><b>${off ? "Before lighting" : "Photo, candle lit"}</b><div class="big">${img(src)}</div>
      <label class="btn line sm" for="${k}-${p.id}">${p[k] ? "Change photo" : "Upload photo"}</label>
      <input id="${k}-${p.id}" class="sr" type="file" accept="image/jpeg,image/png,image/webp" data-upload="${esc(p.id)}" data-slot="${k}" ${off && !p.image ? "disabled" : ""}>
      ${p[k] ? `<button class="btn line sm" type="button" data-noimg="${esc(p.id)}" data-slot="${k}">Remove</button>` : ""}</div>`;
  }
  const shotsHtml = (p) => `${shotHtml(p)}${p.image ? shotHtml(p, true) : ""}
          <p class="hint">${p.image ? "Take the second photo from the same spot with the candle not lit. The website then lights it as people scroll. You can leave it empty." : picOf(p) ? "This is a sample picture. Upload your own photo of this candle." : "One clear photo, with the candle in the middle."}</p>`;
  function prodHtml(p, i, n) {
    const f = (k, label, attrs = "", hint = "") => `<div><label for="${k}-${p.id}">${label}</label><input id="${k}-${p.id}" data-p="${esc(p.id)}" data-k="${k}" value="${esc((k === "price" || k === "salePrice") && !p[k] ? "" : p[k])}" ${attrs}>${hint}</div>`;
    const saleBad = p.salePrice && (!p.price || p.salePrice >= p.price);
    return `<details class="prod" data-id="${esc(p.id)}" ${open.has(p.id) ? "open" : ""}>
      <summary>${sumHtml(p)}</summary>
      <div class="pbody">
        <div class="pimg">${shotsHtml(p)}</div>
        <div>
          <div class="g2">
            <div class="span2">${f("name", "Name", 'maxlength="80" required')}</div>
            ${f("price", "Price (₹)", 'type="number" min="0" step="1" inputmode="numeric"', '<p class="hint">Empty shows "Price on request"</p>')}
            ${f("salePrice", "Sale price (₹)", 'type="number" min="0" step="1" inputmode="numeric" placeholder="Not on sale"', `<p class="hint" ${saleBad ? 'style="color:var(--red)"' : ""}>${saleBad ? SALE_BAD : SALE_OK}</p>`)}
            ${f("pack", "Pack or size", 'maxlength="40" placeholder="Pack of 10"')}
            <div class="cat">${catHtml(p)}</div>
            <div class="span2"><label for="description-${p.id}">Description</label><textarea id="description-${p.id}" data-p="${esc(p.id)}" data-k="description" rows="3" maxlength="500">${esc(p.description)}</textarea></div>
          </div>
          <div class="checks">
            <label><input type="checkbox" data-p="${esc(p.id)}" data-k="soldOut" ${p.soldOut ? "checked" : ""}> Sold out</label>
            <label><input type="checkbox" data-p="${esc(p.id)}" data-k="hidden" ${p.hidden ? "checked" : ""}> Hide from website</label>
          </div>
          <div class="prow">
            <div><button class="iconbtn" type="button" data-move="${esc(p.id)}" data-d="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>${ICON.up}</button><button class="iconbtn" type="button" data-move="${esc(p.id)}" data-d="1" aria-label="Move down" ${i === n - 1 ? "disabled" : ""}>${ICON.down}</button></div>
            <button class="btn line sm" type="button" data-dup="${esc(p.id)}">Duplicate</button>
            <button class="btn line sm" type="button" data-delp="${esc(p.id)}">${ICON.del} Delete</button>
          </div>
        </div>
      </div>
    </details>`;
  }
  const SALE_OK = "Shows the old price crossed out", SALE_BAD = "Must be lower than the price, or it will be ignored";
  // Dragging is off while a search is typed, since only some products are showing.
  const gripHtml = (on = true) => `<span class="grip" data-grip title="Drag to move" aria-hidden="true"${on ? "" : ' style="visibility:hidden"'}>${ICON.grip}</span>`;
  function sumHtml(p) {
    return `${gripHtml(!$("filter").value.trim())}<span class="th">${img(picOf(p))}</span><span><b>${esc(p.name) || "<i>New product</i>"}</b><small>${esc(p.category)}${p.pack ? " · " + esc(p.pack) : ""}</small></span><span class="chips">${chips(p)}</span>`;
  }
  function renderProducts() {
    const q = $("filter").value.trim().toLowerCase();
    const list = draft.products;
    const shown = list.filter((p) => !q || (p.name + " " + p.category).toLowerCase().includes(q));
    $("plist").innerHTML = shown.length ? shown.map((p) => prodHtml(p, list.indexOf(p), list.length)).join("") : `<p class="muted">${q ? "No products match." : "No products yet. Press Add product."}</p>`;
  }
  function refreshProduct(id, photos) {
    const el = document.querySelector(`.prod[data-id="${CSS.escape(id)}"]`);
    const p = draft.products.find((x) => x.id === id);
    if (!el || !p) return;
    el.querySelector("summary").innerHTML = sumHtml(p);
    if (photos) el.querySelector(".pimg").innerHTML = shotsHtml(p); // only the photos, so nobody loses the box they are typing in
    const hint = el.querySelector(`[data-k="salePrice"]`).nextElementSibling;
    const bad = p.salePrice && (!p.price || p.salePrice >= p.price);
    hint.textContent = bad ? SALE_BAD : SALE_OK;
    hint.style.color = bad ? "var(--red)" : "";
  }
  $("plist").addEventListener("toggle", (e) => { const d = e.target; if (d.classList?.contains("prod")) d.open ? open.add(d.dataset.id) : open.delete(d.dataset.id); }, true);
  $("plist").addEventListener("input", (e) => {
    const t = e.target, id = t.dataset.p, k = t.dataset.k;
    if (!id || !k) return;
    const p = draft.products.find((x) => x.id === id);
    if (k === "category" && t.value === "+") { // type the new one right here
      const box = t.closest(".cat"); p.category = "";
      box.innerHTML = `<label for="category-${p.id}">New category name</label><input id="category-${p.id}" data-p="${esc(p.id)}" data-k="category" maxlength="40">`;
      $("category-" + p.id).focus(); refreshProduct(id); return mark();
    }
    if (t.type === "checkbox") p[k] = t.checked;
    else if (k === "price" || k === "salePrice") p[k] = Math.max(0, Math.round(Number(t.value) || 0));
    else p[k] = t.value;
    refreshProduct(id); mark();
  });
  $("plist").addEventListener("change", async (e) => {
    const t = e.target;
    if (!t.dataset.upload || !t.files[0]) return;
    const id = t.dataset.upload;
    try {
      toast("Uploading photo…");
      const url = await upload(t.files[0]);
      draft.products.find((x) => x.id === id)[t.dataset.slot] = url;
      refreshProduct(id, true); mark(); toast("Photo added. Press Save changes to put it on the website.");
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
      list.splice(i + 1, 0, c); open.delete(b.dataset.dup); open.add(c.id); renderProducts(); mark();
      $("name-" + c.id).focus(); $("name-" + c.id).select(); toast("Copied. The copy is hidden until you untick Hide from website.");
    }
    if (b.dataset.noimg) { const p = list.find((x) => x.id === b.dataset.noimg); p[b.dataset.slot] = ""; if (b.dataset.slot === "image") p.imageOff = ""; refreshProduct(p.id, true); mark(); }
    if (b.dataset.delp) {
      const p = list.find((x) => x.id === b.dataset.delp);
      if (await confirmBox(`Delete "${p.name || "this product"}"?`, "It goes off the website when you save. Until then you can press Undo changes.")) {
        draft.products = list.filter((x) => x !== p); renderProducts(); mark();
      }
    }
  });
  $("filter").addEventListener("input", renderProducts);
  $("addProduct").addEventListener("click", () => {
    const id = newId("p");
    draft.products.unshift({ id, name: "", category: cats()[0] || "", pack: "", description: "", price: 0, salePrice: 0, badge: "", soldOut: false, bestseller: false, hidden: false, image: "", imageOff: "", art: "", color: "#FFF6E4" });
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

  // ---------- shop details ----------
  const BANS = [["diwali", "Laxmi Ganesh jars and diya"], ["gift", "Gift box"]];
  function renderSite() {
    document.querySelectorAll("[data-s]").forEach((el) => (el.value = draft.settings[el.dataset.s] ?? ""));
    $("banList").innerHTML = BANS.map(([k, name], i) => { const b = draft.settings.banners[i]; return `<div class="ban"><img src="/img/b-${k}.webp" alt="${name}"><div>
      <label for="bt-${i}">Title</label><input id="bt-${i}" data-b="${i}" data-k="title" value="${esc(b.title)}" maxlength="60">
      <label for="bx-${i}">Line below</label><input id="bx-${i}" data-b="${i}" data-k="text" value="${esc(b.text)}" maxlength="160"></div></div>`; }).join("");
    renderStory(); renderFaq();
  }
  $("banList").addEventListener("input", (e) => { const t = e.target; if (t.dataset.b === undefined) return; draft.settings.banners[+t.dataset.b][t.dataset.k] = t.value; mark(); });
  function renderStory() {
    const src = draft.settings.storyImage;
    $("storyShot").innerHTML = `<div class="imgrow shot">${src ? `<span class="th">${img(src)}</span>` : ""}<b>Story photo (optional)</b>
      <label class="btn line sm" for="storyFile">${src ? "Change photo" : "Upload photo"}</label><input id="storyFile" class="sr" type="file" accept="image/jpeg,image/png,image/webp">
      ${src ? `<button class="btn line sm" type="button" id="storyNo">Remove</button>` : ""}</div>`;
  }
  $("storyShot").addEventListener("change", async (e) => {
    if (!e.target.files?.[0]) return;
    try { toast("Uploading photo…"); draft.settings.storyImage = await upload(e.target.files[0], 1800); renderStory(); mark(); toast("Photo added. Press Save changes to put it on the website."); }
    catch (err) { if (err.message !== "401") toast(err.message, true); }
  });
  $("storyShot").addEventListener("click", (e) => { if (e.target.id === "storyNo") { draft.settings.storyImage = ""; renderStory(); mark(); } });
  document.querySelectorAll("[data-s]").forEach((el) => el.addEventListener("input", () => {
    let v = el.value;
    if (el.dataset.s === "whatsapp") { v = v.replace(/\D/g, ""); el.value = v; }
    if (el.dataset.s === "instagram") { v = v.replace(/^@/, "").replace(/[^\w.]/g, ""); el.value = v; }
    draft.settings[el.dataset.s] = v; mark();
  }));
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
    renderProducts(); mark();
  });
  sortable($("faqList"), ".frow", (el) => el.dataset.i, (idx) => {
    const old = draft.faq; draft.faq = idx.map((i) => old[+i]); renderFaq(); mark();
  });

  // ---------- save / undo ----------
  function renderAll() { renderProducts(); renderSite(); mark(); }
  $("undo").addEventListener("click", async () => {
    if (!(await confirmBox("Undo all unsaved changes?", "Everything goes back to how it was at the last save.", "Undo changes"))) return;
    draft = copy(saved); renderAll(); toast("Changes undone.");
  });
  $("save").addEventListener("click", async () => {
    const stop = (p, field, why) => { open.add(p.id); document.querySelector('[data-tab="products"]').click(); $("filter").value = ""; renderProducts(); $(field + "-" + p.id).focus(); toast(why, true); };
    const unnamed = draft.products.find((p) => !p.name.trim()), bare = draft.products.find((p) => !p.hidden && !picOf(p));
    if (unnamed) return stop(unnamed, "name", "Give every product a name before saving.");
    if (bare) return stop(bare, "image", `Add a photo of "${bare.name}" before saving, or tick Hide from website.`);
    // a category typed in a product joins the list; the ones no product uses go first when it is full
    const used = new Set(draft.products.map((p) => p.category).filter(Boolean)), all = cats();
    draft.settings.categories = all.length > 12 ? all.filter((c) => used.has(c)).slice(0, 12) : all;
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
