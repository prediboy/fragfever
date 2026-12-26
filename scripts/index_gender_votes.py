#!/usr/bin/env python3
"""
Parse female / more female / unisex / more male / male community vote counts
from all cached Fragrantica HTML files and index them into Supabase
(`fragrances.notes.gender_votes`, plus filling `fragrances.gender` when empty).
"""

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

HTML_DIRS = [
    "/Users/umeshchug/.gemini/antigravity/scratch/fragrance-hub/scratch/html",
    "/Users/umeshchug/.gemini/antigravity/brain/34bdc123-503f-4620-b711-97333fcb7b1a/scratch/html",
]

ENV_PATH = "/Users/umeshchug/.gemini/antigravity/scratch/fragrance-hub/.env"

BAR_PAIR_RE = re.compile(
    r">(female|more female|unisex|more male|male)</span></div>"
    r"<div[^>]*><span[^>]*>([^<]+)</span>",
    re.I,
)
CANONICAL_RE = re.compile(r'rel="canonical"\s+href="([^"]+)"', re.I)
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


def parse_vote_count(raw):
    s = raw.strip().lower().replace(",", "")
    if not s:
        return 0
    mult = 1
    if s.endswith("k"):
        mult = 1000
        s = s[:-1]
    elif s.endswith("m"):
        mult = 1_000_000
        s = s[:-1]
    try:
        return int(round(float(s) * mult))
    except ValueError:
        return 0


def parse_html_file(filepath):
    with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
        html = f.read()

    idx = html.find(">female</span>")
    if idx == -1:
        return None

    chunk = html[idx : idx + 4500]
    pairs = BAR_PAIR_RE.findall(chunk)
    if not pairs:
        return None

    votes = {
        "female": 0,
        "more_female": 0,
        "unisex": 0,
        "more_male": 0,
        "male": 0,
    }
    matched_labels = set()
    for label, raw_val in pairs:
        key = label.strip().lower().replace(" ", "_")
        if key in votes and key not in matched_labels:
            votes[key] = parse_vote_count(raw_val)
            matched_labels.add(key)

    if len(matched_labels) < 3:
        return None

    votes["total"] = (
        votes["female"]
        + votes["more_female"]
        + votes["unisex"]
        + votes["more_male"]
        + votes["male"]
    )

    canonical_url = None
    frag_id = None
    cm = CANONICAL_RE.search(html)
    if cm:
        canonical_url = cm.group(1)
        fm = FRAG_ID_RE.search(canonical_url)
        if fm:
            frag_id = fm.group(1)

    return {
        "votes": votes,
        "canonical_url": canonical_url,
        "frag_id": frag_id,
    }


def infer_gender(votes):
    if votes["total"] <= 0:
        return None
    f_side = votes["female"] + votes["more_female"]
    m_side = votes["male"] + votes["more_male"]
    u_side = votes["unisex"]
    if f_side > m_side and f_side > u_side:
        return "female"
    if m_side > f_side and m_side > u_side:
        return "male"
    return "unisex"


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
        q = f"{sb_url}/rest/v1/fragrances?select=id,gender,notes&order=id.asc&limit={page_size}&offset={offset}"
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
        print("Missing Supabase URL or key", file=sys.stderr)
        sys.exit(1)

    print("Fetching fragrances from Supabase...", flush=True)
    rows = fetch_all_fragrances(sb_url, sb_key)
    print(f"Loaded {len(rows)} fragrances from DB.", flush=True)

    by_id = {}
    by_fid = {}
    for row in rows:
        by_id[row["id"]] = row
        notes = row.get("notes") or {}
        if isinstance(notes, dict):
            fid = notes.get("fragrantica_id")
            if fid:
                by_fid[str(fid)] = row
            furl = notes.get("fragrantica_url") or notes.get("url") or ""
            m = FRAG_ID_RE.search(str(furl))
            if m:
                by_fid[m.group(1)] = row

    total_files = 0
    parsed_files = 0
    matched_rows = {}  # id -> (row, parsed)
    unmatched_samples = []

    for d in HTML_DIRS:
        if not os.path.isdir(d):
            continue
        files = sorted(f for f in os.listdir(d) if f.endswith(".html"))
        print(f"Scanning {len(files)} files in {d}...", flush=True)
        for fn in files:
            total_files += 1
            parsed = parse_html_file(os.path.join(d, fn))
            if not parsed:
                continue
            parsed_files += 1
            stem = fn[:-5]

            target_row = None
            if parsed["frag_id"] and parsed["frag_id"] in by_fid:
                target_row = by_fid[parsed["frag_id"]]
            elif stem.isdigit() and stem in by_fid:
                target_row = by_fid[stem]
            elif stem in by_id:
                target_row = by_id[stem]

            if target_row:
                # Prefer entry with higher total votes if duplicate
                rid = target_row["id"]
                if rid not in matched_rows or parsed["votes"]["total"] > matched_rows[rid][1]["votes"]["total"]:
                    matched_rows[rid] = (target_row, parsed)
            else:
                if len(unmatched_samples) < 15:
                    unmatched_samples.append((fn, parsed["frag_id"], parsed["canonical_url"]))

    print(
        f"Scan complete: total_files={total_files}, parsed_gender_bars={parsed_files}, "
        f"matched_unique_db_rows={len(matched_rows)}, unmatched={parsed_files - len(matched_rows)}",
        flush=True,
    )
    if unmatched_samples:
        print("Sample unmatched:", unmatched_samples[:5], flush=True)

    updated = 0
    gender_filled = 0
    errors = 0
    items = list(matched_rows.items())
    for idx, (rid, (row, parsed)) in enumerate(items, 1):
        notes = dict(row.get("notes") or {}) if isinstance(row.get("notes"), dict) else {}
        notes["gender_votes"] = parsed["votes"]
        payload = {"notes": notes}
        if not (row.get("gender") or "").strip():
            inferred = infer_gender(parsed["votes"])
            if inferred:
                payload["gender"] = inferred
                gender_filled += 1

        patch_url = f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(rid)}"
        try:
            supabase_request(
                patch_url,
                sb_key,
                method="PATCH",
                body=payload,
                extra_headers={"Prefer": "return=minimal"},
            )
            updated += 1
        except Exception as exc:
            errors += 1
            print(f"Error updating {rid}: {exc}", flush=True)

        if idx % 100 == 0 or idx == len(items):
            print(f"Progress: {idx}/{len(items)} updated={updated} gender_filled={gender_filled} errors={errors}", flush=True)

    print(f"DONE: updated={updated}, gender_filled={gender_filled}, errors={errors}", flush=True)


if __name__ == "__main__":
    main()
