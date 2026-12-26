#!/usr/bin/env python3
"""
Disciplined Fragrantica Scraper for In-Stock Fragrances Missing Fragrantica Info.

- Fetches real data directly from Fragrantica.com (no LLM guessing).
- Pacing: 4.0s - 6.5s randomized jitter + 25s pause every 20 requests.
- Aborts cleanly on HTTP 403 / 429 or Cloudflare challenge.
- Resumable via scripts/missing_instock_fragrantica_checkpoint.json.

Usage:
  python3 scripts/scrape_missing_instock_fragrantica.py --dry-run
  python3 scripts/scrape_missing_instock_fragrantica.py --apply --limit=30
"""

import argparse
import html as html_lib
import json
import os
import random
import re
import time
import urllib.error
import urllib.parse
import urllib.request

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CHECKPOINT_FILE = os.path.join(SCRIPT_DIR, "missing_instock_fragrantica_checkpoint.json")

USER_AGENTS = [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
]


def load_env(path):
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            env[k.strip()] = v.strip().strip("\"'")
    return env


def fetch_html(url):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": random.choice(USER_AGENTS),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = resp.read().decode("utf-8", errors="ignore")
            if "Just a moment..." in body or "cf-browser-verification" in body:
                raise RuntimeError("Cloudflare challenge detected — aborting.")
            return body
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise RuntimeError(f"HTTP {e.code} from Fragrantica — aborting to protect IP.")
        return None


def find_fragrantica_url(brand, name):
    q = urllib.parse.quote(f"{brand or ''} {name or ''}".strip())
    html = fetch_html(f"https://www.fragrantica.com/search/?query={q}")
    if not html:
        return None
    m = re.search(r'href="(https://www\.fragrantica\.com/perfume/[^"]+\.html|/perfume/[^"]+\.html)"', html)
    if not m:
        return None
    href = m.group(1)
    return href if href.startswith("http") else f"https://www.fragrantica.com{href}"


def extract_notes_section(html, label):
    pattern = rf"{label}\s*Notes.*?(?=(?:Middle\s*Notes|Base\s*Notes|perfume-vote|review|</div>\s*</div>\s*</div>))"
    sec = re.search(pattern, html, re.IGNORECASE | re.DOTALL)
    if not sec:
        return []
    links = re.findall(r'href="/notes/[^"]+"[^>]*>(?:<[^>]+>)*([^<]+)<', sec.group(0), re.IGNORECASE)
    cleaned = [html_lib.unescape(x).strip() for x in links if x.strip()]
    return list(dict.fromkeys(cleaned))[:8]


def parse_fragrantica_page(html):
    rating_m = re.search(r'itemprop="ratingValue"[^>]*>\s*([\d.]+)', html, re.IGNORECASE)
    count_m = re.search(r'itemprop="ratingCount"[^>]*>\s*([\d,]+)', html, re.IGNORECASE)
    accords = [
        html_lib.unescape(x).strip().lower()
        for x in re.findall(r'class="accord-bar"[^>]*>([^<]+)<', html, re.IGNORECASE)
        if x.strip()
    ]
    img_m = re.search(r'itemprop="image"\s+src="([^"]+)"', html, re.IGNORECASE) or re.search(
        r'<meta\s+property="og:image"\s+content="([^"]+)"', html, re.IGNORECASE
    )

    return {
        "rating_value": float(rating_m.group(1)) if rating_m else None,
        "rating_count": int(count_m.group(1).replace(",", "")) if count_m else None,
        "accords": list(dict.fromkeys(accords))[:8],
        "top_notes": extract_notes_section(html, "Top"),
        "middle_notes": extract_notes_section(html, "Middle"),
        "base_notes": extract_notes_section(html, "Base"),
        "image_url": img_m.group(1) if img_m else None,
    }


def load_checkpoint():
    if os.path.exists(CHECKPOINT_FILE):
        try:
            with open(CHECKPOINT_FILE, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"completed_ids": []}


def save_checkpoint(cp):
    with open(CHECKPOINT_FILE, "w", encoding="utf-8") as f:
        json.dump(cp, f, indent=2)


def main():
    parser = argparse.ArgumentParser(description="Scrape Fragrantica.com for in-stock perfumes that already have fragrantica_url but missing partial info.")
    parser.add_argument("--apply", action="store_true", help="Scrape and PATCH Supabase (default is dry-run)")
    parser.add_argument("--dry-run", action="store_true", help="Preview targets without scraping")
    parser.add_argument("--limit", type=int, default=0, help="Max perfumes to process this run")
    parser.add_argument("--include-no-url", action="store_true", help="Also search Fragrantica for rows without fragrantica_url")
    args = parser.parse_args()
    do_apply = args.apply and not args.dry_run

    env = load_env(os.path.join(ROOT_DIR, ".env"))
    sb_url = os.environ.get("SUPABASE_URL") or env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    sb_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_ANON_KEY")
        or env.get("SUPABASE_ANON_KEY")
        or env.get("VITE_SUPABASE_ANON_KEY")
    )
    if not sb_url or not sb_key:
        raise SystemExit("Missing SUPABASE_URL / SUPABASE_KEY in .env")

    sb_headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}", "Content-Type": "application/json"}

    all_rows = []
    for p in range(5):
        req = urllib.request.Request(
            f"{sb_url}/rest/v1/fragrances?select=id,name,brand,rating_value,rating_count,accords,top_notes,middle_notes,base_notes,notes&or=(in_seller_stock.eq.true,has_decants.eq.true)&offset={p * 1000}&limit=1000",
            headers=sb_headers,
        )
        batch = json.loads(urllib.request.urlopen(req).read().decode("utf-8"))
        if not batch:
            break
        all_rows.extend(batch)
        if len(batch) < 1000:
            break

    cp = load_checkpoint()
    done_set = set(cp.get("completed_ids", []))
    targets = [
        f
        for f in all_rows
        if f["id"] not in done_set
        and (args.include_no_url or bool((f.get("notes") or {}).get("fragrantica_url")))
        and (
            not (f.get("rating_value") or 0) > 0
            or not (f.get("top_notes") or [])
            or not (f.get("middle_notes") or [])
            or not (f.get("base_notes") or [])
            or not (f.get("accords") or [])
        )
    ]
    if args.limit > 0:
        targets = targets[: args.limit]

    print(f"In-stock total: {len(all_rows)} | Remaining missing Fragrantica info: {len(targets)}")
    if not do_apply:
        print("Dry-run complete. Run with --apply (e.g. --limit=30) to scrape from Fragrantica.")
        return

    updated = 0
    for idx, f in enumerate(targets):
        if idx > 0:
            if idx % 20 == 0:
                print("Pausing 25s after 20 requests...")
                time.sleep(25)
            else:
                time.sleep(random.uniform(4.0, 6.5))

        notes_obj = dict(f.get("notes") or {})
        frag_url = notes_obj.get("fragrantica_url")
        if not frag_url:
            frag_url = find_fragrantica_url(f.get("brand"), f.get("name"))
            if not frag_url:
                done_set.add(f["id"])
                cp["completed_ids"] = list(done_set)
                save_checkpoint(cp)
                continue
            time.sleep(random.uniform(2.5, 4.0))

        html = fetch_html(frag_url)
        if not html:
            continue

        parsed = parse_fragrantica_page(html)
        patch = {}
        if not notes_obj.get("fragrantica_url"):
            notes_obj["fragrantica_url"] = frag_url
        if not notes_obj.get("image_url") and parsed.get("image_url"):
            notes_obj["image_url"] = parsed["image_url"]
        if notes_obj != (f.get("notes") or {}):
            patch["notes"] = notes_obj

        if not (f.get("rating_value") or 0) > 0 and parsed.get("rating_value"):
            patch["rating_value"] = parsed["rating_value"]
        if not (f.get("rating_count") or 0) > 0 and parsed.get("rating_count"):
            patch["rating_count"] = parsed["rating_count"]
        if not (f.get("accords") or []) and parsed.get("accords"):
            patch["accords"] = parsed["accords"]
        if not (f.get("top_notes") or []) and parsed.get("top_notes"):
            patch["top_notes"] = parsed["top_notes"]
        if not (f.get("middle_notes") or []) and parsed.get("middle_notes"):
            patch["middle_notes"] = parsed["middle_notes"]
        if not (f.get("base_notes") or []) and parsed.get("base_notes"):
            patch["base_notes"] = parsed["base_notes"]

        if patch:
            req = urllib.request.Request(
                f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(str(f['id']))}",
                data=json.dumps(patch).encode("utf-8"),
                headers=sb_headers,
                method="PATCH",
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                if 200 <= resp.status < 300:
                    updated += 1
                    print(f"  [{idx + 1}/{len(targets)}] Updated {f.get('brand')} - {f.get('name')}")

        done_set.add(f["id"])
        cp["completed_ids"] = list(done_set)
        save_checkpoint(cp)

    print(f"Done! Updated {updated}/{len(targets)} from Fragrantica.")


if __name__ == "__main__":
    main()
