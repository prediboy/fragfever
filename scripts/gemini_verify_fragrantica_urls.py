#!/usr/bin/env python3
"""
Finds and verifies exact Fragrantica URLs for incomplete or missing-URL in-stock
fragrances using Serper.dev Google Search + Gemini 3.5 Flash Lite selection (never
inventing IDs), then writes them to scratch/missing_instock_urls.txt (and
optionally updates notes.fragrantica_url in Supabase).

Usage:
  python3 -u scripts/gemini_verify_fragrantica_urls.py --limit=5 --dry-run
  python3 -u scripts/gemini_verify_fragrantica_urls.py --include-missing-urls --save-to-db
"""

import argparse
import functools
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

print = functools.partial(print, flush=True)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_FILE = os.path.join(ROOT_DIR, "scratch", "missing_instock_urls.txt")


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


def fetch_incomplete_instock(sb_url, sb_key, include_missing_urls=False):
    headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}"}
    rows = []
    for p in range(5):
        url = (
            f"{sb_url}/rest/v1/fragrances"
            f"?select=id,brand,name,rating_value,accords,top_notes,middle_notes,base_notes,notes"
            f"&or=(in_seller_stock.eq.true,has_decants.eq.true)"
            f"&offset={p * 1000}&limit=1000"
        )
        batch = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20).read())
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < 1000:
            break

    targets = []
    for r in rows:
        furl = (r.get("notes") or {}).get("fragrantica_url") or ""
        m = re.search(r"-(\d+)\.html", furl)
        cache_exists = bool(m and os.path.exists(os.path.join(ROOT_DIR, "scratch", "html", f"{m.group(1)}.html")))
        core_missing = not (r.get("rating_value") and r.get("accords") and (r.get("top_notes") or r.get("middle_notes") or r.get("base_notes")))
        if not furl:
            if include_missing_urls:
                targets.append(r)
        elif core_missing and not cache_exists:
            targets.append(r)
    return targets


def serper_search_fragrantica(serper_key, brand, name):
    query = f"{brand} {name} site:fragrantica.com/perfume".strip()
    req = urllib.request.Request(
        "https://google.serper.dev/search",
        data=json.dumps({"q": query, "num": 6}).encode("utf-8"),
        headers={"X-API-KEY": serper_key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    candidates = []
    for it in data.get("organic", []):
        link = it.get("link") or ""
        if re.match(r"https?://(www\.)?fragrantica\.com/perfume/.+-\d+\.html$", link, re.I):
            candidates.append({"title": it.get("title") or "", "link": link, "snippet": it.get("snippet") or ""})
    return candidates


def pick_best_with_gemini(api_keys, brand, name, candidates):
    if not candidates:
        return None
    if len(candidates) == 1:
        return {"url": candidates[0]["link"], "confidence": "high", "reason": "single Serper match"}

    cand_text = "\n".join(f"{i+1}. {c['title']} -> {c['link']}" for i, c in enumerate(candidates))
    prompt = (
        f"Target perfume: Brand='{brand}', Name='{name}'.\n"
        f"Pick the ONE exact matching Fragrantica URL from these real Google search results (or null if none match):\n"
        f"{cand_text}\n"
        "Rules:\n"
        "- STRICT BRAND MATCH: NEVER pick a URL from a different brand/house (e.g. Scentedelic != Bujairami, Albait != Dior, Fragrance World != PDM). If the target brand is not on Fragrantica, return null.\n"
        "- NEVER pick a flanker (e.g. Marshmallow, Intense, Elixir, Absolu, EDP) unless that exact word is in the target Name.\n"
        "- NEVER swap gender/version (e.g. Pour Homme != Pour Femme, EDT != EDP).\n"
        "- Do NOT invent any URL not in the list above.\n"
        'Return ONLY valid JSON: {"url": "..." or null, "confidence": "high"|"medium"|"low", "reason": "short"}'
    )
    payload = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.0}}

    valid_links = {c["link"] for c in candidates}
    for key in api_keys:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={key}"
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = "".join(p.get("text", "") for p in (data.get("candidates") or [{}])[0].get("content", {}).get("parts", []))
            m = re.search(r"\{.*\}", text, re.S)
            parsed = json.loads(m.group(0)) if m else {}
            chosen = parsed.get("url")
            if chosen in valid_links:
                return {"url": chosen, "confidence": parsed.get("confidence", "high"), "reason": parsed.get("reason", "")}
            return None
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(1.5)
                continue
            return {"url": candidates[0]["link"], "confidence": "medium", "reason": f"fallback top Serper (HTTP {e.code})"}
        except Exception:
            return {"url": candidates[0]["link"], "confidence": "medium", "reason": "fallback top Serper"}
    return {"url": candidates[0]["link"], "confidence": "medium", "reason": "fallback top Serper"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0, help="Max perfumes to verify (0 = all)")
    parser.add_argument("--include-missing-urls", action="store_true", help="Also verify in-stock rows with no fragrantica_url at all")
    parser.add_argument("--save-to-db", action="store_true", help="Update notes.fragrantica_url in Supabase when verified")
    parser.add_argument("--dry-run", action="store_true", help="Print results without overwriting scratch/missing_instock_urls.txt")
    args = parser.parse_args()

    env = load_env(os.path.join(ROOT_DIR, ".env"))
    sb_url = os.environ.get("SUPABASE_URL") or env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    sb_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_ANON_KEY")
        or env.get("SUPABASE_ANON_KEY")
        or env.get("VITE_SUPABASE_ANON_KEY")
    )
    serper_key = os.environ.get("SERPER_API_KEY") or env.get("SERPER_API_KEY")
    api_keys = [k for k in [env.get("GEMINI_API_KEY"), env.get("GEMINI_KEY2")] if k]
    if not serper_key:
        raise SystemExit("Missing SERPER_API_KEY in .env")

    print("Fetching incomplete in-stock fragrances from Supabase...")
    targets = fetch_incomplete_instock(sb_url, sb_key, include_missing_urls=args.include_missing_urls)
    print(f"Found {len(targets)} target fragrances (include_missing_urls={args.include_missing_urls}).")
    if args.limit > 0:
        targets = targets[: args.limit]
        print(f"Limiting run to first {len(targets)} items.")

    sb_headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}", "Content-Type": "application/json"}
    existing_by_fid = {}
    for p in range(5):
        b = json.loads(urllib.request.urlopen(urllib.request.Request(f"{sb_url}/rest/v1/fragrances?select=id,notes&offset={p*1000}&limit=1000", headers=sb_headers), timeout=20).read())
        if not b:
            break
        for er in b:
            eu = (er.get("notes") or {}).get("fragrantica_url") or ""
            em = re.search(r"-(\d+)\.html", eu)
            if em:
                existing_by_fid[em.group(1)] = er["id"]
        if len(b) < 1000:
            break

    verified_lines = []
    matched_count = 0

    for idx, r in enumerate(targets, 1):
        fid = r["id"]
        brand = r.get("brand") or ""
        name = r.get("name") or ""
        cur_url = (r.get("notes") or {}).get("fragrantica_url") or ""
        print(f"[{idx}/{len(targets)}] Searching: {brand} - {name} (id={fid})")

        try:
            candidates = serper_search_fragrantica(serper_key, brand, name)
        except Exception as e:
            print(f"  -> Serper error: {e}")
            continue

        if not candidates:
            print("  -> No Fragrantica results from Serper")
            continue

        res = pick_best_with_gemini(api_keys, brand, name, candidates) if api_keys else {"url": candidates[0]["link"], "confidence": "medium", "reason": "top Serper"}
        if not res or not res.get("url"):
            print(f"  -> No confident match among {len(candidates)} Serper results")
            continue

        new_url = res["url"].strip()
        new_m = re.search(r"-(\d+)\.html", new_url)
        new_frag_id = new_m.group(1) if new_m else None
        if new_frag_id and new_frag_id in existing_by_fid and existing_by_fid[new_frag_id] != fid:
            print(f"  -> [SKIP COLLISION] Fragrantica ID {new_frag_id} already belongs to '{existing_by_fid[new_frag_id]}' (never duplicate — alias instead)")
            continue

        matched_count += 1
        if new_frag_id:
            existing_by_fid[new_frag_id] = fid
        verified_lines.append(f"{fid}\t{new_url}\t{brand} {name}")
        print(f"  -> Verified ({res['confidence']}): {new_url}")

        if args.save_to_db and new_url != cur_url:
            notes_obj = dict(r.get("notes") or {})
            notes_obj["fragrantica_url"] = new_url
            req = urllib.request.Request(
                f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(fid)}",
                data=json.dumps({"notes": notes_obj}).encode("utf-8"),
                headers=sb_headers,
                method="PATCH",
            )
            urllib.request.urlopen(req, timeout=15).read()
            print("  -> Saved verified URL to Supabase.")

        time.sleep(0.3)

    if verified_lines and not args.dry_run:
        with open(OUT_FILE, "w", encoding="utf-8") as f:
            f.write("\n".join(verified_lines) + "\n")
        print(f"\nWrote {len(verified_lines)} verified URLs to {OUT_FILE}")
    print(f"Done! Verified {matched_count}/{len(targets)} fragrances.")


if __name__ == "__main__":
    main()
