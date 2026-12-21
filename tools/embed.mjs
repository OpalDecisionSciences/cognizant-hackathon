// Offline embedding of the featured restaurants with the same model the browser uses.
// Writes site/data/embeddings.bin (Float32, row-major, one 384-d unit vector per
// restaurant in restaurants.json order) and site/data/embeddings.json (model, dims, ids).
import { pipeline, env } from "@huggingface/transformers";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..", "site");
const MODEL = "Xenova/all-MiniLM-L6-v2";
env.allowLocalModels = false;

export function restaurantText(r) {
  const parts = [r.name, r.cuisine, r.location, r.award, r.price, r.description,
    (r.facilities || []).join(", "), (r.document || "").slice(0, 1200)];
  return parts.filter(Boolean).join(". ");
}

const restaurants = JSON.parse(readFileSync(join(site, "data", "restaurants.json"), "utf8"));
const extractor = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
const dims = 384;
const out = new Float32Array(restaurants.length * dims);
const started = Date.now();
for (let i = 0; i < restaurants.length; i += 16) {
  const batch = restaurants.slice(i, i + 16).map(restaurantText);
  const res = await extractor(batch, { pooling: "mean", normalize: true });
  out.set(res.data, i * dims);
  if (i % 64 === 0) console.log(`${i}/${restaurants.length}`);
}
writeFileSync(join(site, "data", "embeddings.bin"), Buffer.from(out.buffer));
writeFileSync(join(site, "data", "embeddings.json"), JSON.stringify({ model: MODEL, dtype: "q8", dims, pooling: "mean", normalize: true, count: restaurants.length, ids: restaurants.map((r) => r.id) }));
console.log(`done ${restaurants.length} vectors in ${((Date.now() - started) / 1000).toFixed(1)} s`);
