// Renders the page from the Page object's state. Handlers call the page's operations;
// the operations never move focus or reset forms, the handlers do.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel) => document.querySelector(sel);

export class UI {
  static mount(page) {
    UI.page = page;
    UI.fillFilters();
    page.onChange(() => UI.render());
    $("#search-form").addEventListener("submit", UI.onSearch);
    $("#results").addEventListener("click", UI.onResultClick);
    $("#detail").addEventListener("click", UI.onDetailClick);
    $("#request-form").addEventListener("submit", UI.onRequest);
    $("#order-form").addEventListener("submit", UI.onOrder);
    $("#staff-queue").addEventListener("click", UI.onStaffClick);
    setInterval(UI.renderStaff, 15000);
    UI.render();
    UI.searchFor("tasting menu with a view", {});
  }
  static fillFilters() {
    const aw = $("#f-award"); for (const a of UI.page.awards()) aw.insertAdjacentHTML("beforeend", `<option value="${esc(a.name)}">${esc(a.name)} (${a.count})</option>`);
    const co = $("#f-country"); for (const c of UI.page.countries()) co.insertAdjacentHTML("beforeend", `<option value="${esc(c.name)}">${esc(c.name)} (${c.count})</option>`);
  }
  static render() {
    const s = UI.page.getState();
    $("#mode").textContent = s.catalogue.search_mode;
    $("#counts").textContent = `${s.catalogue.featured_with_photos} restaurants with photos · ${s.catalogue.in_full_index.toLocaleString()} in the name index`;
    UI.renderResults(); UI.renderDetail(); UI.renderStaff();
  }
  static renderResults() {
    const ls = UI.page.lastSearch; const box = $("#results"); const head = $("#results-head");
    if (!ls) { head.textContent = ""; box.innerHTML = ""; return; }
    head.textContent = `${ls.results.length} result${ls.results.length === 1 ? "" : "s"} for “${ls.query}” · ${ls.mode}`;
    box.innerHTML = ls.results.map((id) => { const r = UI.page.byId.get(id); return `
      <button class="card" data-id="${esc(r.id)}" aria-pressed="${r.id === UI.page.selectedId}">
        <img src="${esc(r.images[0].src)}" alt="" loading="lazy" width="${r.images[0].w}" height="${r.images[0].h}">
        <span class="card-body"><strong>${esc(r.name)}</strong><span>${esc(r.location)}</span><span class="pill">${esc(r.award)}${r.green_star ? " · Green Star" : ""}</span><span class="muted">${esc(r.cuisine)} · ${esc(r.price)}</span></span>
      </button>`; }).join("");
  }
  static renderDetail() {
    const r = UI.page.selectedId ? UI.page.byId.get(UI.page.selectedId) : null; const d = $("#detail");
    if (!r) { d.hidden = true; return; }
    d.hidden = false;
    $("#d-name").textContent = r.name; $("#d-meta").textContent = `${r.award}${r.green_star ? " · Green Star" : ""} · ${r.cuisine} · ${r.price} · ${r.location}`;
    $("#d-desc").textContent = r.description;
    $("#d-address").textContent = r.address; $("#d-phone").textContent = r.phone || "not listed";
    const site = $("#d-site"); if (r.website) { site.href = r.website; site.textContent = r.website.replace(/^https?:\/\//, ""); site.hidden = false; } else site.hidden = true;
    $("#d-guide").href = r.guide_url;
    $("#d-facilities").innerHTML = r.facilities.map((f) => `<li>${esc(f)}</li>`).join("");
    $("#d-gallery").innerHTML = r.images.map((i) => `<img src="${esc(i.src)}" alt="Photo from ${esc(r.name)}'s own website" loading="lazy" width="${i.w}" height="${i.h}">`).join("");
    $("#d-credit").innerHTML = `Photos were published by the restaurant on <a href="${esc(r.photo_credit)}" rel="noopener">its own website</a> and are shown here, reduced, for identification.`;
    $("#d-doc").textContent = r.document || "No saved notes for this restaurant.";
    $("#rq-id").value = r.id; $("#od-id").value = r.id;
    const today = UI.page.getState().today.date; const rd = $("#rq-date"); rd.min = today; if (!rd.value) rd.value = today;
    d.querySelector("h2").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  static renderStaff() {
    const q = UI.page.getStaffQueue(); const box = $("#staff-queue");
    const items = [...q.orders, ...q.requests].sort((a, b) => (a.done - b.done) || new Date(a.due) - new Date(b.due));
    $("#staff-count").textContent = `${items.filter((x) => !x.done).length} open`;
    if (!items.length) { box.innerHTML = `<p class="muted">Nothing waiting. A table request or a pickup order placed on this page, by you or by the assistant, appears here with its deadline.</p>`; return; }
    box.innerHTML = items.map((x) => {
      const left = x.minutes_left; const state = x.done ? "done" : x.overdue ? "overdue" : left !== null && left <= 10 ? "soon" : "open";
      const when = x.kind === "order" ? (x.done ? "fulfilled" : x.overdue ? `${-left} min overdue` : `${left} min left`) : `${x.date} ${x.time}`;
      return `<li class="ticket ${state}"><span class="ticket-code">${esc(x.code)}</span><span class="ticket-main"><strong>${x.kind === "order" ? "Pickup order" : "Table request"} · ${esc(x.restaurant)}</strong><span>${x.kind === "order" ? esc(x.items) : `${x.party} guests${x.note ? " · " + esc(x.note) : ""}`}</span><span class="muted">${esc(x.name)}${x.phone || x.contact ? " · " + esc(x.phone || x.contact) : ""}</span></span><span class="ticket-when">${when}</span>${x.done ? "" : `<button data-done="${esc(x.kind)}:${esc(x.code)}">Mark ${x.kind === "order" ? "fulfilled" : "handled"}</button>`}</li>`;
    }).join("");
  }
  static async searchFor(query, filters) {
    const res = await UI.page.searchRestaurants(query, filters, 12);
    UI.showMessage("#search-msg", res.ok ? "" : res.reason);
  }
  static onSearch(e) {
    e.preventDefault();
    const f = e.target; UI.searchFor(f.query.value, { award: f.award.value || undefined, country: f.country.value || undefined, cuisine: f.cuisine.value.trim() || undefined });
  }
  static onResultClick(e) { const b = e.target.closest("[data-id]"); if (b) UI.page.showRestaurant(b.dataset.id); }
  static onDetailClick(e) { if (e.target.id === "d-close") { UI.page.selectedId = null; UI.page.changed(); } }
  static onRequest(e) {
    e.preventDefault(); const f = e.target;
    const args = { id: f.id.value, name: f.name.value, date: f.date.value, time: f.time.value, party: Number(f.party.value), contact: f.contact.value, note: f.note.value };
    const check = UI.page.checkTableRequest(args);
    if (!check.ok) { UI.showMessage("#request-msg", check.reason, f.elements[check.field]); return; }
    if (!confirm(`Send a table request to ${check.restaurant.name} for ${check.party} on ${check.readableDate} at ${check.time}? This is a demonstration and reaches no restaurant.`)) return;
    const res = UI.page.requestTable(args);
    UI.showMessage("#request-msg", res.ok ? `Request ${res.code} is on the staff panel.` : res.reason, null, res.ok);
    if (res.ok) { f.reset(); f.id.value = args.id; }
  }
  static onOrder(e) {
    e.preventDefault(); const f = e.target;
    const args = { id: f.id.value, name: f.name.value, items: f.items.value, ready_in_minutes: Number(f.ready_in_minutes.value), phone: f.phone.value };
    const check = UI.page.checkPickupOrder(args);
    if (!check.ok) { UI.showMessage("#order-msg", check.reason, f.elements[check.field]); return; }
    if (!confirm(`Place a pickup order at ${check.restaurant.name}, ready by ${check.readableDue}? This is a demonstration and reaches no restaurant.`)) return;
    const res = UI.page.placePickupOrder(args);
    UI.showMessage("#order-msg", res.ok ? `Order ${res.code} is on the staff panel, ready by ${res.ready_by}.` : res.reason, null, res.ok);
    if (res.ok) { f.reset(); f.id.value = args.id; }
  }
  static onStaffClick(e) { const b = e.target.closest("[data-done]"); if (!b) return; const [kind, code] = b.dataset.done.split(":"); UI.page.markDone(kind, code); }
  static showMessage(sel, text, field, good = false) {
    const el = $(sel); el.textContent = text; el.className = good ? "msg good" : text ? "msg bad" : "msg";
    if (field && field.focus) field.focus();
  }
}
