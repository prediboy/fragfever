#!/usr/bin/env python3
"""
Push FragFever in-stock perfumes from Supabase into Shopify (71zrbc-w0.myshopify.com)
and write src/data/shopify_variants.json for instant Storefront API Cart/Checkout.
"""

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(ROOT_DIR, ".env")
OUT_MAP_PATH = os.path.join(ROOT_DIR, "src", "data", "shopify_variants.json")


def load_env(path):
    env = {}
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip().strip("\"'")
    return env


def shopify_admin(domain, token, path, method="GET", body=None):
    url = f"https://{domain}/admin/api/2025-01/{path}"
    headers = {
        "X-Shopify-Access-Token": token,
        "Content-Type": "application/json",
    }
    data = json.dumps(body).encode("utf-8") if body is not None else None
    for attempt in range(5):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                limit_hdr = resp.headers.get("X-Shopify-Shop-Api-Call-Limit", "")
                if "/" in limit_hdr:
                    used, cap = [int(x) for x in limit_hdr.split("/")]
                    if used >= cap - 4:
                        time.sleep(1.5)
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = float(e.headers.get("Retry-After") or 2.5)
                time.sleep(wait)
                continue
            err_body = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"HTTP {e.code} on {path}: {err_body[:300]}")
    raise RuntimeError(f"Exceeded retries on {path}")


def fetch_fragfever_from_supabase(sb_url, sb_key):
    headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}"}
    rows = []
    offset = 0
    while True:
        q = (
            f"{sb_url}/rest/v1/fragrances"
            f"?select=id,name,brand,concentration,gender,description,accords,top_notes,middle_notes,base_notes,in_seller_stock,community_sellers,notes"
            f"&in_seller_stock=eq.true&order=id.asc&limit=1000&offset={offset}"
        )
        req = urllib.request.Request(q, headers=headers)
        batch = json.loads(urllib.request.urlopen(req, timeout=30).read().decode())
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < 1000:
            break
        offset += 1000

    ff_rows = []
    for r in rows:
        quotes = [
            s for s in (r.get("community_sellers") or [])
            if isinstance(s, dict) and s.get("seller_id") == "fragfever" and float(s.get("price") or 0) > 0
        ]
        if quotes:
            ff_rows.append((r, quotes))
    return ff_rows


def fetch_existing_shopify_products(domain, token):
    by_handle = {}
    since_id = 0
    while True:
        res = shopify_admin(domain, token, f"products.json?limit=250&since_id={since_id}&fields=id,handle,title,variants")
        prods = res.get("products") or []
        if not prods:
            break
        for p in prods:
            by_handle[p["handle"]] = p
            since_id = max(since_id, int(p["id"]))
        if len(prods) < 250:
            break
    return by_handle


def build_product_payload(r, quotes):
    rid = r["id"]
    brand = (r.get("brand") or "FragFever").strip()
    name = (r.get("name") or rid).strip()
    title = f"{brand} — {name}" if not name.lower().startswith(brand.lower()) else name

    variants = []
    seen_opts = set()
    for q in quotes:
        opt = (q.get("size") or "100ml Retail Bottle").strip()
        if opt.lower() in seen_opts:
            continue
        seen_opts.add(opt.lower())
        variants.append({
            "option1": opt[:255],
            "price": f"{float(q['price']):.2f}",
            "sku": f"{rid}-{len(variants)+1}",
            "requires_shipping": True,
        })

    notes = r.get("notes") or {}
    if not isinstance(notes, dict):
        notes = {}
    img_url = notes.get("picture") or notes.get("image_url") or notes.get("thumbnail")
    images = [{"src": img_url}] if isinstance(img_url, str) and img_url.startswith("https://") else []

    desc_parts = []
    if r.get("description"):
        desc_parts.append(f"<p>{r['description']}</p>")
    if r.get("top_notes"):
        desc_parts.append(f"<p><strong>Top Notes:</strong> {', '.join(r['top_notes'])}</p>")
    if r.get("middle_notes"):
        desc_parts.append(f"<p><strong>Middle Notes:</strong> {', '.join(r['middle_notes'])}</p>")
    if r.get("base_notes"):
        desc_parts.append(f"<p><strong>Base Notes:</strong> {', '.join(r['base_notes'])}</p>")

    tags = [t for t in [brand, r.get("gender"), r.get("concentration")] if t]

    return {
        "product": {
            "title": title[:255],
            "handle": rid,
            "body_html": "\n".join(desc_parts) or f"<p>{title} — Authentic Perfume by FragFever</p>",
            "vendor": brand[:255],
            "product_type": "Perfume",
            "status": "active",
            "tags": ", ".join(tags),
            "options": [{"name": "Size"}],
            "variants": variants,
            "images": images,
        }
    }


def main():
    env = load_env(ENV_PATH)
    domain = env.get("VITE_SHOPIFY_STORE_DOMAIN")
    admin_token = env.get("SHOPIFY_ADMIN_TOKEN")
    sb_url = env.get("VITE_SUPABASE_URL") or env.get("SUPABASE_URL")
    sb_key = env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("VITE_SUPABASE_ANON_KEY")

    if not all([domain, admin_token, sb_url, sb_key]):
        print("Missing env vars", file=sys.stderr)
        sys.exit(1)

    print("Fetching FragFever stock from Supabase...", flush=True)
    ff_rows = fetch_fragfever_from_supabase(sb_url, sb_key)
    print(f"Found {len(ff_rows)} FragFever in-stock perfumes.", flush=True)

    existing = fetch_existing_shopify_products(domain, admin_token)
    print(f"Existing Shopify products: {len(existing)}", flush=True)

    os.makedirs(os.path.dirname(OUT_MAP_PATH), exist_ok=True)
    variant_map = {}

    created = 0
    skipped = 0
    errors = 0

    for idx, (r, quotes) in enumerate(ff_rows, 1):
        rid = r["id"]
        if rid in existing:
            p = existing[rid]
            skipped += 1
        else:
            payload = build_product_payload(r, quotes)
            try:
                res = shopify_admin(domain, admin_token, "products.json", method="POST", body=payload)
                p = res["product"]
                created += 1
            except Exception as exc:
                errors += 1
                print(f"  Error on {rid}: {exc}", flush=True)
                continue
            time.sleep(0.45)

        variant_map[rid] = {
            "handle": p["handle"],
            "productId": p["id"],
            "variants": [
                {
                    "title": v.get("title") or v.get("option1") or "Default",
                    "variantId": v["id"],
                    "gid": f"gid://shopify/ProductVariant/{v['id']}",
                    "price": float(v["price"]),
                }
                for v in (p.get("variants") or [])
            ],
        }

        if idx % 25 == 0 or idx == len(ff_rows):
            with open(OUT_MAP_PATH, "w", encoding="utf-8") as mf:
                json.dump(variant_map, mf, indent=2)
            print(f"Progress: {idx}/{len(ff_rows)} created={created} existing={skipped} errors={errors}", flush=True)

    with open(OUT_MAP_PATH, "w", encoding="utf-8") as mf:
        json.dump(variant_map, mf, indent=2)
    print(f"DONE: total={len(variant_map)}, created={created}, existing={skipped}, errors={errors}", flush=True)


if __name__ == "__main__":
    main()
