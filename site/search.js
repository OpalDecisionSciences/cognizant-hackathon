// Hybrid retrieval in the browser: BM25 over the restaurant text plus dense cosine
// similarity over precomputed sentence embeddings, fused by reciprocal rank.
// This is a JavaScript port of the Python HybridRetriever in the Michelin RAG project
// (rag_service/src/retrieval/hybrid_retriever.py): alpha 0.7 dense / 0.3 sparse,
// BM25 k1 1.2, b 0.75, RRF k 60, dense_k and sparse_k 20. The query embedding is made
// in the visitor's browser by the same model that embedded the catalogue offline
// (Xenova/all-MiniLM-L6-v2), so no key and no server are needed for search.

const STOP = new Set(("a an and are as at be but by for from has have he her his i if in into is it its of on or " +
  "that the their there these they this to was we were what which who will with you your our us not no so than " +
  "then too very can could would should do does did about after before over under up down out more most some such").split(" "));

/** A compact Porter stemmer (steps 1a, 1b, 1c, 2, 3, 4, 5), enough to match the Python side. */
export function stem(word) {
  let w = word.toLowerCase();
  if (w.length < 3) return w;
  const c = "[^aeiou]", v = "[aeiouy]", C = c + "[^aeiouy]*", V = v + "[aeiou]*";
  const mgr0 = new RegExp("^(" + C + ")?" + V + C), meq1 = new RegExp("^(" + C + ")?" + V + C + "(" + V + ")?$");
  const mgr1 = new RegExp("^(" + C + ")?" + V + C + V + C), sV = new RegExp("^(" + C + ")?" + v);
  let re = /^(.+?)(ss|i)es$/, re2 = /^(.+?)([^s])s$/;
  if (re.test(w)) w = w.replace(re, "$1$2"); else if (re2.test(w)) w = w.replace(re2, "$1$2");
  re = /^(.+?)eed$/; re2 = /^(.+?)(ed|ing)$/;
  if (re.test(w)) { const fp = re.exec(w); if (mgr0.test(fp[1])) w = w.replace(/.$/, ""); }
  else if (re2.test(w)) {
    const fp = re2.exec(w); const s = fp[1];
    if (sV.test(s)) {
      w = s;
      if (/(at|bl|iz)$/.test(w)) w += "e";
      else if (/([^aeiouylsz])\1$/.test(w)) w = w.replace(/.$/, "");
      else if (new RegExp("^" + C + v + "[^aeiouwxy]$").test(w)) w += "e";
    }
  }
  re = /^(.+?)y$/; if (re.test(w)) { const s = re.exec(w)[1]; if (sV.test(s)) w = s + "i"; }
  const step2 = { ational: "ate", tional: "tion", enci: "ence", anci: "ance", izer: "ize", bli: "ble", alli: "al", entli: "ent", eli: "e", ousli: "ous", ization: "ize", ation: "ate", ator: "ate", alism: "al", iveness: "ive", fulness: "ful", ousness: "ous", aliti: "al", iviti: "ive", biliti: "ble", logi: "log" };
  re = /^(.+?)(ational|tional|enci|anci|izer|bli|alli|entli|eli|ousli|ization|ation|ator|alism|iveness|fulness|ousness|aliti|iviti|biliti|logi)$/;
  if (re.test(w)) { const fp = re.exec(w); if (mgr0.test(fp[1])) w = fp[1] + step2[fp[2]]; }
  const step3 = { icate: "ic", ative: "", alize: "al", iciti: "ic", ical: "ic", ful: "", ness: "" };
  re = /^(.+?)(icate|ative|alize|iciti|ical|ful|ness)$/;
  if (re.test(w)) { const fp = re.exec(w); if (mgr0.test(fp[1])) w = fp[1] + step3[fp[2]]; }
  re = /^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize)$/; re2 = /^(.+?)(s|t)(ion)$/;
  if (re.test(w)) { const fp = re.exec(w); if (mgr1.test(fp[1])) w = fp[1]; }
  else if (re2.test(w)) { const fp = re2.exec(w); const s = fp[1] + fp[2]; if (mgr1.test(s)) w = s; }
  re = /^(.+?)e$/;
  if (re.test(w)) { const s = re.exec(w)[1]; if (mgr1.test(s) || (meq1.test(s) && !new RegExp("^" + C + v + "[^aeiouwxy]$").test(s))) w = s; }
  if (/ll$/.test(w) && mgr1.test(w)) w = w.replace(/.$/, "");
  return w;
}

export function tokenize(text) {
  const out = [];
  for (const raw of String(text).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOP.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

export class BM25 {
  constructor(docs, k1 = 1.2, b = 0.75) {
    this.k1 = k1; this.b = b; this.docs = docs.map(tokenize);
    this.df = new Map(); this.len = this.docs.map((d) => d.length);
    this.avg = this.len.reduce((a, x) => a + x, 0) / Math.max(1, this.len.length);
    this.tf = this.docs.map((d) => { const m = new Map(); for (const t of d) m.set(t, (m.get(t) || 0) + 1); for (const t of m.keys()) this.df.set(t, (this.df.get(t) || 0) + 1); return m; });
    this.n = docs.length;
  }
  score(query) {
    const q = tokenize(query); const scores = new Float64Array(this.n);
    for (const t of new Set(q)) {
      const df = this.df.get(t); if (!df) continue;
      const idf = Math.log(1 + (this.n - df + 0.5) / (df + 0.5));
      for (let i = 0; i < this.n; i++) {
        const f = this.tf[i].get(t); if (!f) continue;
        scores[i] += idf * (f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + this.b * this.len[i] / this.avg));
      }
    }
    return scores;
  }
}

export function reciprocalRankFusion(denseRanked, sparseRanked, alpha = 0.7, rrfK = 60) {
  const scores = new Map();
  denseRanked.forEach((i, rank) => scores.set(i, (scores.get(i) || 0) + alpha / (rrfK + rank + 1)));
  sparseRanked.forEach((i, rank) => scores.set(i, (scores.get(i) || 0) + (1 - alpha) / (rrfK + rank + 1)));
  return [...scores.entries()].sort((a, b) => b[1] - a[1]);
}

export function restaurantText(r) {
  return [r.name, r.cuisine, r.location, r.award, r.price, r.description, (r.facilities || []).join(", "), (r.document || "").slice(0, 1200)].filter(Boolean).join(". ");
}

/**
 * The search engine over the featured restaurants. Dense search switches on once the
 * browser model has loaded; until then, and whenever it cannot load, BM25 answers alone
 * and every result says which mode produced it.
 */
export class HybridSearch {
  constructor(restaurants, embeddings, meta, options = {}) {
    this.restaurants = restaurants; this.alpha = options.alpha ?? 0.7; this.rrfK = 60;
    this.denseK = 20; this.sparseK = 20;
    this.bm25 = new BM25(restaurants.map(restaurantText), 1.2, 0.75);
    this.embeddings = embeddings; this.dims = meta ? meta.dims : 0; this.model = meta ? meta.model : null;
    this.embedQuery = null; this.denseStatus = "not loaded";
  }
  /** Load the sentence-embedding model in the browser, from the CDN, once. */
  async enableDense(loader) {
    if (this.embedQuery || !this.embeddings) return this.denseStatus;
    this.denseStatus = "loading";
    try {
      this.embedQuery = await loader(this.model);
      this.denseStatus = "ready";
    } catch (error) {
      this.denseStatus = "unavailable: " + (error && error.message ? error.message : String(error));
      this.embedQuery = null;
    }
    return this.denseStatus;
  }
  denseScores(vector) {
    const n = this.restaurants.length, d = this.dims, out = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; const base = i * d; for (let j = 0; j < d; j++) s += vector[j] * this.embeddings[base + j]; out[i] = s; }
    return out;
  }
  static topK(scores, k, allowed) {
    const idx = []; for (let i = 0; i < scores.length; i++) if (scores[i] > 0 && (!allowed || allowed.has(i))) idx.push(i);
    idx.sort((a, b) => scores[b] - scores[a]); return idx.slice(0, k);
  }
  /**
   * Search. filters: {award, country, cuisine}. Returns {mode, results:[{index, score, dense, sparse}]}.
   */
  async search(query, filters = {}, limit = 10) {
    const allowed = this.filterSet(filters);
    const sparse = this.bm25.score(query);
    const sparseRanked = HybridSearch.topK(sparse, this.sparseK, allowed);
    let denseRanked = [], mode = "bm25";
    if (this.embedQuery) {
      try {
        const vec = await this.embedQuery(query);
        denseRanked = HybridSearch.topK(this.denseScores(vec), this.denseK, allowed); mode = "hybrid";
      } catch (error) { mode = "bm25 (dense failed: " + (error.message || error) + ")"; }
    }
    let fused;
    if (mode === "hybrid") fused = reciprocalRankFusion(denseRanked, sparseRanked, this.alpha, this.rrfK);
    else fused = sparseRanked.map((i, rank) => [i, 1 / (this.rrfK + rank + 1)]);
    if (fused.length === 0 && allowed) fused = [...allowed].slice(0, limit).map((i) => [i, 0]);
    return { mode, results: fused.slice(0, limit).map(([index, score]) => ({ index, score, dense: denseRanked.includes(index), sparse: sparseRanked.includes(index) })) };
  }
  filterSet(filters) {
    const { award, country, cuisine } = filters; if (!award && !country && !cuisine) return null;
    const set = new Set();
    this.restaurants.forEach((r, i) => {
      if (award && r.award !== award) return;
      if (country && !r.location.toLowerCase().endsWith(country.toLowerCase())) return;
      if (cuisine && !r.cuisine.toLowerCase().includes(cuisine.toLowerCase())) return;
      set.add(i);
    });
    return set;
  }
}

/** Build the browser query embedder from the copy of @huggingface/transformers served by this site. */
export async function loadBrowserEmbedder(model) {
  const base = new URL("./", import.meta.url);
  const { pipeline, env } = await import(new URL("vendor/transformers/transformers.min.js", base).href);
  // Everything comes from this site: no CDN, no model hub, so it works wherever the page does.
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = new URL("models/", base).href;
  env.backends.onnx.wasm.wasmPaths = new URL("vendor/transformers/", base).href;
  env.backends.onnx.wasm.numThreads = 1;
  const extractor = await pipeline("feature-extraction", model, { dtype: "q8" });
  return async (text) => { const r = await extractor([text], { pooling: "mean", normalize: true }); return r.data; };
}
