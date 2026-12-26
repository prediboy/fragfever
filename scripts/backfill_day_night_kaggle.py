#!/usr/bin/env python3
"""
Backfill fragrances.day_night (as JSON string '{"day": <int>, "night": <int>}')
from ~/Downloads/archive.zip (perfumes.jsonl daypart) and notes.community_votes.
"""

import json
import os
import re
import sys
import urllib.parse
import urllib.request
import zipfile

ZIP_PATH = os.path.expanduser("~/Downloads/archive.zip")
ENV_PATH = "/Users/umeshchug/.gemini/antigravity/scratch/fragrance-hub/.env"
FRAG_ID_RE = re.compile(r"-(\d+)\.html(?:\?.*)?$", re.I)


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


def supabase_request(url, key, method="GET", body=None, extra_headers=None):
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else None


def fetch_all_fragrances(sb_url, sb_key):
    rows = []
    offset = 0
    page_size = 1000
    while True:
        q = f"{sb_url}/rest/v1/fragrances?select=id,day_night,notes&order=id.asc&limit={page_size}&offset={offset}"
        batch = supabase_request(q, sb_key)
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def main():
    env = load_env(ENV_PATH)
    sb_url = os.environ.get("SUPABASE_URL") or env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    sb_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_ANON_KEY")
        or env.get("SUPABASE_ANON_KEY")
        or env.get("VITE_SUPABASE_ANON_KEY")
    )
    if not sb_url or not sb_key:
        print("Missing Supabase credentials", file=sys.stderr)
        sys.exit(1)

    print("Fetching fragrances from Supabase...", flush=True)
    rows = fetch_all_fragrances(sb_url, sb_key)
    print(f"Loaded {len(rows)} fragrances.", flush=True)

    target_by_fid = {}
    updates = []

    for row in rows:
        if (row.get("day_night") or "").strip():
            continue
        notes = row.get("notes") or {}
        if not isinstance(notes, dict):
            notes = {}
        cv = notes.get("community_votes") or {}
        if isinstance(cv, dict) and (cv.get("day") is not None or cv.get("night") is not None):
            d = int(cv.get("day") or 0)
            n = int(cv.get("night") or 0)
            if d + n > 0:
                updates.append((row["id"], json.dumps({"day": d, "night": n})))
                continue

        fid = notes.get("fragrantica_id")
        if not fid:
            furl = notes.get("fragrantica_url") or notes.get("url") or ""
            m = FRAG_ID_RE.search(str(furl))
            if m:
                fid = m.group(1)
        if fid:
            target_by_fid.setdefault(str(fid), []).append(row["id"])

    print(f"From notes.community_votes: {len(updates)} | Need Kaggle lookup: {len(target_by_fid)} unique IDs", flush=True)

    if target_by_fid and os.path.exists(ZIP_PATH):
        matched = 0
        with zipfile.ZipFile(ZIP_PATH) as zf:
            with zf.open("perfumes.jsonl") as fh:
                for i, raw_line in enumerate(fh, 1):
                    if i % 35000 == 0:
                        print(f"  Scanned {i} Kaggle rows (matched {matched}/{len(target_by_fid)})...", flush=True)
                    obj = json.loads(raw_line.decode("utf-8", errors="ignore"))
                    fid = str(obj.get("id") or "")
                    if fid not in target_by_fid:
                        m = FRAG_ID_RE.search(obj.get("url") or "")
                        fid = m.group(1) if m else ""
                    if fid not in target_by_fid:
                        continue
                    dp = obj.get("daypart")
                    if isinstance(dp, dict):
                        d = int(dp.get("day") or 0)
                        n = int(dp.get("night") or 0)
                        if d + n > 0:
                            matched += 1
                            val = json.dumps({"day": d, "night": n})
                            for rid in target_by_fid[fid]:
                                updates.append((rid, val))

    print(f"Total day_night updates to apply: {len(updates)}", flush=True)
    updated = 0
    errors = 0
    for idx, (rid, val) in enumerate(updates, 1):
        patch_url = f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(rid)}"
        try:
            supabase_request(
                patch_url,
                sb_key,
                method="PATCH",
                body={"day_night": val},
                extra_headers={"Prefer": "return=minimal"},
            )
            updated += 1
        except Exception as exc:
            errors += 1
            if errors <= 5:
                print(f"  Error {rid}: {exc}", flush=True)
        if idx % 200 == 0 or idx == len(updates):
            print(f"  Progress: {idx}/{len(updates)} updated={updated} errors={errors}", flush=True)

    print(f"DONE: updated={updated}, errors={errors}", flush=True)


if __name__ == "__main__":
    main()
