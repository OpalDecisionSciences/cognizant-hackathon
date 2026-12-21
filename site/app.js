// The Starred Table: a static site over MICHELIN Guide restaurants with photos.
// This module owns the page state and every operation the page and the assistant share.
// The assistant (site-actions.js) calls the same methods as the page's own buttons and
// forms, so one set of rules applies to both. Operations refuse bad input by returning
// {ok: false, reason, field} and change nothing; they throw only on unexpected failures.
import { HybridSearch, loadBrowserEmbedder } from "./search.js";

const AWARDS = ["3 Stars", "2 Stars", "1 Star", "Bib Gourmand", "Selected Restaurants"];
const STORAGE_KEY = "starred-table-staff-queue-v1";

function pad(n) { return String(n).padStart(2, "0"); }
function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function readable(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }); }
function clean(s) { return String(s ?? "").replace(/\s+/g, " ").trim(); }

export class Page {
  constructor(restaurants, index, search) {
    this.restaurants = restaurants;
    this.byId = new Map(restaurants.map((r) => [r.id, r]));
    this.index = index; // {fields, rows} for all 18,113 restaurants
    this.search = search;
    this.selectedId = null;
    this.lastSearch = null; // {query, filters, mode, results:[ids]}
    this.requests = []; // table requests made in this browser
    this.orders = []; // pickup orders made in this browser
    this.version = 0;
    this.listeners = new Set();
    this.loadQueue();
  }

  // ---------- state ----------
  onChange(fn) { this.listeners.add(fn); }
  changed() { this.version += 1; this.saveQueue(); for (const fn of this.listeners) fn(); }
  loadQueue() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) { const d = JSON.parse(raw); this.requests = d.requests || []; this.orders = d.orders || []; }
    } catch (_e) { /* storage may be unavailable; the page works without it */ }
  }
  saveQueue() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ requests: this.requests, orders: this.orders })); } catch (_e) { /* ignore */ }
  }
  catalogIds() { return this.restaurants.map((r) => r.id); }
  countries() {
    const c = new Map();
    for (const r of this.restaurants) { const k = r.location.split(",").pop().trim(); if (k) c.set(k, (c.get(k) || 0) + 1); }
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  }
  awards() { const c = {}; for (const r of this.restaurants) c[r.award] = (c[r.award] || 0) + 1; return AWARDS.filter((a) => c[a]).map((a) => ({ name: a, count: c[a] })); }
  summary(r) {
    return { id: r.id, name: r.name, location: r.location, award: r.award, green_star: r.green_star, cuisine: r.cuisine, price: r.price, photos: r.images.length };
  }
  /** Plain JSON copy of what the page knows and shows. No other visitor's records exist on this static site. */
  getState() {
    const now = new Date();
    const selected = this.selectedId ? this.byId.get(this.selectedId) : null;
    return {
      site: "The Starred Table",
      today: { date: isoDate(now), readable: readable(now), time: `${pad(now.getHours())}:${pad(now.getMinutes())}` },
      catalogue: {
        featured_with_photos: this.restaurants.length,
        in_full_index: this.index.rows.length,
        awards: this.awards(),
        countries_top: this.countries().slice(0, 12),
        search_mode: this.search.embedQuery ? "hybrid (dense + BM25)" : `BM25 only (dense model ${this.search.denseStatus})`,
      },
      selected: selected ? this.summary(selected) : null,
      last_search: this.lastSearch ? { query: this.lastSearch.query, filters: this.lastSearch.filters, mode: this.lastSearch.mode, results: this.lastSearch.results.map((id) => this.summary(this.byId.get(id))) } : null,
      staff_queue: { open_requests: this.requests.filter((x) => !x.done).length, open_orders: this.orders.filter((x) => !x.done).length },
      version: this.version,
      cannot_do: this.cannotDo(),
    };
  }
  cannotDo() {
    return ["confirm a real reservation (requests here are a demonstration and reach no restaurant)", "take payment or card details", "show menus or prices beyond the guide's price band and the saved description", "contact a restaurant or the MICHELIN Guide", "show restaurants without photos in detail (they are in the name index only)"];
  }

  // ---------- reads ----------
  async searchRestaurants(query, filters = {}, limit = 10) {
    const q = clean(query);
    if (!q && !filters.award && !filters.country && !filters.cuisine) return { ok: false, reason: "Give a search phrase or at least one filter.", field: "query" };
    const lim = Math.min(Math.max(Number(limit) || 10, 1), 25);
    const out = await this.search.search(q || "restaurant", filters, lim);
    const results = out.results.map(({ index, score, dense, sparse }) => ({ ...this.summary(this.restaurants[index]), score: Number(score.toFixed(5)), matched_by: dense && sparse ? "both" : dense ? "dense" : "keywords", description: this.restaurants[index].description.slice(0, 220) }));
    this.lastSearch = { query: q, filters, mode: out.mode, results: results.map((r) => r.id) };
    this.changed();
    return { ok: true, query: q, filters, mode: out.mode, count: results.length, results };
  }
  lookupRestaurant(name, location = "", limit = 10) {
    const n = clean(name).toLowerCase();
    if (n.length < 2) return { ok: false, reason: "Give at least two characters of the name.", field: "name" };
    const loc = clean(location).toLowerCase();
    const lim = Math.min(Math.max(Number(limit) || 10, 1), 25);
    const [fi, fn, fl, fa, fc] = [0, 1, 2, 3, 4];
    const hits = [];
    for (const row of this.index.rows) {
      if (!row[fn].toLowerCase().includes(n)) continue;
      if (loc && !row[fl].toLowerCase().includes(loc)) continue;
      hits.push({ id: row[fi], name: row[fn], location: row[fl], award: row[fa], cuisine: row[fc], has_photos: this.byId.has(row[fi]) });
      if (hits.length >= lim) break;
    }
    return { ok: true, count: hits.length, results: hits, note: hits.length >= lim ? `Only the first ${lim} matches are shown; add a location to narrow.` : undefined };
  }
  getRestaurant(id) {
    const r = this.byId.get(id);
    if (!r) return { ok: false, reason: "No featured restaurant has that id. Use website_search_restaurants or website_lookup_restaurant first.", field: "id" };
    return { ok: true, ...r, document: r.document ? r.document.slice(0, 1800) : "", images: r.images.map((i) => i.src) };
  }
  getStaffQueue() {
    const now = Date.now();
    const item = (x) => ({ ...x, minutes_left: x.due ? Math.round((new Date(x.due).getTime() - now) / 60000) : null, overdue: x.due ? new Date(x.due).getTime() < now && !x.done : false });
    return { ok: true, requests: this.requests.map(item), orders: this.orders.map(item), note: "This queue exists only in this browser. It demonstrates the staff notification; no restaurant receives it." };
  }

  // ---------- writes ----------
  showRestaurant(id) {
    const r = this.byId.get(id);
    if (!r) return { ok: false, reason: "No featured restaurant has that id.", field: "id" };
    this.selectedId = id; this.changed();
    return { ok: true, selected: this.summary(r) };
  }
  markDone(kind, code) {
    const list = kind === "order" ? this.orders : this.requests;
    const x = list.find((i) => i.code === code);
    if (!x) return { ok: false, reason: "No such item in the queue.", field: "code" };
    x.done = true; x.done_at = new Date().toISOString(); this.changed();
    return { ok: true, code };
  }

  // ---------- checks (read-only) for the irreversible operations ----------
  checkTableRequest(args) {
    const r = this.byId.get(args.id);
    if (!r) return { ok: false, reason: "No featured restaurant has that id.", field: "id" };
    const name = clean(args.name); if (name.length < 2) return { ok: false, reason: "Give the name the table is for.", field: "name" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date || "")) return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
    const d = new Date(args.date + "T00:00:00"); const today = new Date(isoDate(new Date()) + "T00:00:00");
    if (Number.isNaN(d.getTime())) return { ok: false, reason: "That date does not exist.", field: "date" };
    if (d < today) return { ok: false, reason: "The date is in the past.", field: "date" };
    if (d - today > 180 * 86400000) return { ok: false, reason: "Requests are taken up to 180 days ahead.", field: "date" };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(args.time || "")) return { ok: false, reason: "Give the time as HH:MM, 24-hour.", field: "time" };
    const party = Number(args.party);
    if (!Number.isInteger(party) || party < 1 || party > 12) return { ok: false, reason: "Party size is 1 to 12.", field: "party" };
    const contact = clean(args.contact || "");
    if (contact && contact.length < 5) return { ok: false, reason: "The contact is too short to be a phone number or e-mail.", field: "contact" };
    const note = clean(args.note || ""); if (note.length > 300) return { ok: false, reason: "Keep the note under 300 characters.", field: "note" };
    return { ok: true, restaurant: r, name, date: args.date, readableDate: readable(d), time: args.time, party, contact, note };
  }
  checkPickupOrder(args) {
    const r = this.byId.get(args.id);
    if (!r) return { ok: false, reason: "No featured restaurant has that id.", field: "id" };
    const name = clean(args.name); if (name.length < 2) return { ok: false, reason: "Give the name for the order.", field: "name" };
    const items = clean(args.items); if (items.length < 3) return { ok: false, reason: "Say what to order.", field: "items" };
    if (items.length > 400) return { ok: false, reason: "Keep the order under 400 characters.", field: "items" };
    const minutes = Number(args.ready_in_minutes);
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240) return { ok: false, reason: "Ready-in time is 15 to 240 minutes.", field: "ready_in_minutes" };
    const phone = clean(args.phone || ""); if (phone && phone.replace(/\D/g, "").length < 7) return { ok: false, reason: "The phone number needs at least 7 digits.", field: "phone" };
    const due = new Date(Date.now() + minutes * 60000);
    return { ok: true, restaurant: r, name, items, minutes, phone, due, readableDue: `${pad(due.getHours())}:${pad(due.getMinutes())} today` };
  }

  // ---------- irreversible operations ----------
  requestTable(args) {
    const c = this.checkTableRequest(args); if (!c.ok) return c;
    const code = "T" + String(1000 + this.requests.length + 1);
    const rec = { code, kind: "request", restaurant_id: c.restaurant.id, restaurant: c.restaurant.name, location: c.restaurant.location, name: c.name, date: c.date, time: c.time, party: c.party, contact: c.contact, note: c.note, placed_at: new Date().toISOString(), due: `${c.date}T${c.time}:00`, done: false };
    this.requests.push(rec); this.selectedId = c.restaurant.id; this.changed();
    return { ok: true, code, receipt: { ...rec }, staff_notified: true, note: "Demonstration only: the request is shown on this site's staff panel and reaches no restaurant." };
  }
  placePickupOrder(args) {
    const c = this.checkPickupOrder(args); if (!c.ok) return c;
    const code = "P" + String(5000 + this.orders.length + 1);
    const rec = { code, kind: "order", restaurant_id: c.restaurant.id, restaurant: c.restaurant.name, location: c.restaurant.location, name: c.name, items: c.items, phone: c.phone, ready_in_minutes: c.minutes, placed_at: new Date().toISOString(), due: c.due.toISOString(), done: false };
    this.orders.push(rec); this.selectedId = c.restaurant.id; this.changed();
    return { ok: true, code, receipt: { ...rec }, ready_by: c.readableDue, staff_notified: true, note: "Demonstration only: the order appears on this site's staff panel with a countdown and reaches no restaurant." };
  }
}

/** Load data and build the page object. Exported as App.page for site.js and site-actions.js. */
export class App {
  static page = null;
  static ready = null;
  static async load(base = new URL("./", import.meta.url)) {
    if (App.ready) return App.ready;
    App.ready = (async () => {
      const read = async (name, binary = false) => {
        const url = new URL("data/" + name, base);
        if (url.protocol === "file:") {
          // Node tests import this module from disk, where fetch has no file: support.
          const fs = await import("node:fs/promises");
          const buf = await fs.readFile(url);
          return binary ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : JSON.parse(buf.toString("utf8"));
        }
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Could not load ${name}: ${res.status}`);
        return binary ? res.arrayBuffer() : res.json();
      };
      const [restaurants, index, meta, bin] = await Promise.all([
        read("restaurants.json"), read("index.json"), read("embeddings.json"), read("embeddings.bin", true),
      ]);
      const search = new HybridSearch(restaurants, new Float32Array(bin), meta);
      App.page = new Page(restaurants, index, search);
      return App.page;
    })();
    return App.ready;
  }
  /** Start the dense model in the background; the page works on BM25 until it is ready. */
  static enableDense() { return App.page.search.enableDense(loadBrowserEmbedder).then((s) => { App.page.changed(); return s; }); }
}

// Rendering: only in a browser with the page's elements present.
if (typeof window !== "undefined" && document.querySelector("#results")) {
  const { UI } = await import("./ui.js");
  await App.load();
  UI.mount(App.page);
  App.enableDense();
}
