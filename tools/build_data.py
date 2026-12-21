#!/usr/bin/env python3
"""Compile the hackathon site's data from the Michelin project copy.

Inputs (read only): the Michelin My Maps CSV, the scraped image folders and the 802
restaurant documents in the project copy. Outputs: site/data/restaurants.json (the
restaurants with photos, full records), site/data/index.json (every restaurant, light),
and resized photos under site/img/<id>/. Nothing here calls a model.
"""
import csv, json, re, sys, unicodedata, hashlib, math
from pathlib import Path
from PIL import Image

SRC = Path.home() / "Projects/opaldecisionsciences-site/projects/michelin-restaurant-rag"
CSV = SRC / "data_pipeline/src/ingestion/michelin_my_maps.csv"
IMG = SRC / "comprehensive_scraped_images"
DOCS = SRC / "data_pipeline/src/scrapers/restaurant_docs"
OUT = Path(__file__).resolve().parent.parent / "site"
MAX_IMAGES = 8
MAX_SIDE = 960
DOC_CHARS = 1800
MIN_ENTROPY = 4.0  # grayscale entropy (bits) of a 96 px thumbnail; logos, plaques and placeholders sit below

def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "", s.lower())

def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60]

def entropy(im: Image.Image) -> float:
    small = im.copy(); small.thumbnail((96, 96)); h = small.convert("L").histogram(); n = sum(h)
    return -sum((c / n) * math.log2(c / n) for c in h if c)

def main() -> None:
    rows = list(csv.DictReader(CSV.open(encoding="utf-8")))
    by_norm = {}
    seen = {}
    records = []
    for r in rows:
        base = slug(r["Name"]) or "restaurant"
        loc = slug(r["Location"].split(",")[0]) if r["Location"] else ""
        rid = f"{base}--{loc}" if loc else base
        n = seen.get(rid, 0); seen[rid] = n + 1
        if n: rid = f"{rid}-{n+1}"
        rec = {
            "id": rid, "name": r["Name"].strip(), "address": r["Address"].strip(),
            "location": r["Location"].strip(), "price": r["Price"].strip(),
            "cuisine": r["Cuisine"].strip(), "lat": float(r["Latitude"]) if r["Latitude"] else None,
            "lon": float(r["Longitude"]) if r["Longitude"] else None,
            "phone": r["PhoneNumber"].strip(), "guide_url": r["Url"].strip(),
            "website": r["WebsiteUrl"].strip(), "award": r["Award"].strip(),
            "green_star": r["GreenStar"].strip() in ("1", "True", "true"),
            "facilities": [f.strip() for f in r["FacilitiesAndServices"].split(",") if f.strip()],
            "description": r["Description"].strip(),
        }
        records.append(rec)
        by_norm.setdefault(norm(rec["name"]), []).append(rec)

    def match(folder: str):
        key = norm(folder)
        if not key: return None
        if key in by_norm: return by_norm[key][0]
        if len(key) >= 6:
            hits = [recs[0] for k, recs in by_norm.items() if key in k or (len(k) >= 6 and k in key)]
            if len(hits) == 1: return hits[0]
        return None

    matched, unmatched = {}, []
    for folder in sorted(p for p in IMG.iterdir() if p.is_dir()):
        rec = match(folder.name)
        if rec is None: unmatched.append(folder.name); continue
        matched.setdefault(rec["id"], []).append(folder)

    docs = {}
    for d in DOCS.glob("*_document.txt"):
        rec = match(d.name[:-len("_document.txt")])
        if rec is not None: docs.setdefault(rec["id"], d)

    (OUT / "img").mkdir(parents=True, exist_ok=True)
    (OUT / "data").mkdir(parents=True, exist_ok=True)
    featured = []
    total_imgs = 0
    for rid, folders in matched.items():
        rec = next(x for x in records if x["id"] == rid)
        hashes, sizes, out_imgs = set(), set(), []
        files = sorted(f for folder in folders for f in folder.iterdir()
                       if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
        dest = OUT / "img" / rid; dest.mkdir(exist_ok=True)
        for f in files:
            if len(out_imgs) >= MAX_IMAGES: break
            data = f.read_bytes(); h = hashlib.sha1(data).hexdigest()
            if h in hashes: continue
            hashes.add(h)
            try:
                im = Image.open(f); im.load()
            except Exception:
                continue
            if im.width < 200 or im.height < 200: continue
            if (im.width, im.height, len(data)) in sizes: continue
            sizes.add((im.width, im.height, len(data)))
            im = im.convert("RGB")
            ent = entropy(im)
            if ent < MIN_ENTROPY: continue  # logos, award plaques, placeholders, icons
            im.thumbnail((MAX_SIDE, MAX_SIDE))
            out_imgs.append({"im": im, "ent": ent})
        # The cover is the richest photo; the rest keep their source order.
        if out_imgs:
            cover = max(range(len(out_imgs)), key=lambda i: out_imgs[i]["ent"])
            out_imgs.insert(0, out_imgs.pop(cover))
        for f in dest.glob("*.jpg"): f.unlink()
        saved = []
        for k, item in enumerate(out_imgs, 1):
            name = f"{k:02d}.jpg"; item["im"].save(dest / name, "JPEG", quality=78, optimize=True, progressive=True)
            saved.append({"src": f"img/{rid}/{name}", "w": item["im"].width, "h": item["im"].height})
        out_imgs = saved
        if not out_imgs:
            dest.rmdir(); continue
        total_imgs += len(out_imgs)
        doc = ""
        if rid in docs:
            text = docs[rid].read_text(encoding="utf-8", errors="ignore")
            text = re.sub(r"\n{3,}", "\n\n", text).strip()
            doc = text[:DOC_CHARS]
        featured.append({**rec, "images": out_imgs, "document": doc, "photo_credit": rec["website"] or rec["guide_url"]})

    featured.sort(key=lambda x: (-["Selected Restaurants","Bib Gourmand","1 Star","2 Stars","3 Stars"].index(x["award"]) if x["award"] in ["Selected Restaurants","Bib Gourmand","1 Star","2 Stars","3 Stars"] else 0, x["name"]))
    (OUT / "data/restaurants.json").write_text(json.dumps(featured, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    light = [[x["id"], x["name"], x["location"], x["award"], x["cuisine"]] for x in records]
    (OUT / "data/index.json").write_text(json.dumps({"fields": ["id","name","location","award","cuisine"], "rows": light}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT.parent / "tools/unmatched_folders.txt").write_text("\n".join(unmatched) + "\n")
    print(f"rows {len(records)}; featured {len(featured)} restaurants, {total_imgs} photos; docs attached {sum(1 for x in featured if x['document'])}; unmatched folders {len(unmatched)}")
    awards = {}
    for x in featured: awards[x["award"]] = awards.get(x["award"], 0) + 1
    print("featured by award:", awards)

if __name__ == "__main__":
    main()
