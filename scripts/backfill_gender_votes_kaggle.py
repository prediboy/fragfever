#!/usr/bin/env python3
"""
Stream perfumes.jsonl from ~/Downloads/archive.zip (Le Decanteur Kaggle dataset)
and backfill notes.gender_votes (and empty gender) into Supabase fragrances.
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
        q = (
            f"{sb_url}/rest/v1/fragrances"
            f"?select=id,gender,in_seller_stock,notes&order=id.asc&limit={page_size}&offset={offset}"
        )
        batch = supabase_request(q, sb_key)
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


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


def main():
    if not os.path.exists(ZIP_PATH):
        print(f"Missing {ZIP_PATH}", file=sys.stderr)
        sys.exit(1)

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

    target_by_fid = {}  # fid -> list of rows missing gender_votes
    missing_total = 0
    missing_instock = 0

    for row in rows:
        notes = row.get("notes") or {}
        if not isinstance(notes, dict):
            notes = {}
        if notes.get("gender_votes"):
            continue
        fid = notes.get("fragrantica_id")
        if not fid:
            furl = notes.get("fragrantica_url") or notes.get("url") or ""
            m = FRAG_ID_RE.search(str(furl))
            if m:
                fid = m.group(1)
        if not fid:
            continue
        fid = str(fid)
        missing_total += 1
        if row.get("in_seller_stock"):
            missing_instock += 1
        target_by_fid.setdefault(fid, []).append(row)

    print(
        f"Targets missing gender_votes with Fragrantica ID: {missing_total} total "
        f"({missing_instock} in-stock, {len(target_by_fid)} unique Fragrantica IDs)",
        flush=True,
    )

    matches = {}  # fid -> (votes, kaggle_gender)
    scanned = 0
    with zipfile.ZipFile(ZIP_PATH) as zf:
        with zf.open("perfumes.jsonl") as fh:
            for raw_line in fh:
                scanned += 1
                if scanned % 25000 == 0:
                    print(f"  Scanned {scanned} Kaggle rows (matched {len(matches)}/{len(target_by_fid)})...", flush=True)
                line = raw_line.decode("utf-8", errors="ignore").strip()
                if not line:
                    continue
                obj = json.loads(line)
                k_fid = obj.get("id")
                k_fid_str = str(k_fid) if k_fid is not None else None
                if not k_fid_str or k_fid_str not in target_by_fid:
                    u = obj.get("url") or ""
                    m = FRAG_ID_RE.search(u)
                    k_fid_str = m.group(1) if m else None
                if not k_fid_str or k_fid_str not in target_by_fid:
                    continue

                cg = obj.get("community_gender")
                if not isinstance(cg, dict):
                    continue
                votes = {
                    "female": int(cg.get("female") or 0),
                    "more_female": int(cg.get("female_leaning") or 0),
                    "unisex": int(cg.get("unisex") or 0),
                    "more_male": int(cg.get("male_leaning") or 0),
                    "male": int(cg.get("male") or 0),
                }
                votes["total"] = sum(votes.values())
                if votes["total"] <= 0:
                    continue
                matches[k_fid_str] = (votes, obj.get("gender"))

    print(f"Scanned {scanned} Kaggle rows. Matched {len(matches)} unique Fragrantica IDs with >0 votes.", flush=True)

    to_update = []
    for fid, (votes, k_gender) in matches.items():
        for row in target_by_fid[fid]:
            to_update.append((row, votes, k_gender))

    print(f"Updating {len(to_update)} DB rows in Supabase...", flush=True)
    updated = 0
    updated_instock = 0
    gender_filled = 0
    errors = 0

    for idx, (row, votes, k_gender) in enumerate(to_update, 1):
        rid = row["id"]
        notes = dict(row.get("notes") or {}) if isinstance(row.get("notes"), dict) else {}
        notes["gender_votes"] = votes
        payload = {"notes": notes}
        if not (row.get("gender") or "").strip():
            inferred = infer_gender(votes) or k_gender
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
            if row.get("in_seller_stock"):
                updated_instock += 1
        except Exception as exc:
            errors += 1
            print(f"  Error updating {rid}: {exc}", flush=True)

        if idx % 100 == 0 or idx == len(to_update):
            print(
                f"  Progress: {idx}/{len(to_update)} updated={updated} (in_stock={updated_instock}) "
                f"gender_filled={gender_filled} errors={errors}",
                flush=True,
            )

    print(
        f"DONE: updated={updated} (in_stock={updated_instock}), gender_filled={gender_filled}, errors={errors}",
        flush=True,
    )


if __name__ == "__main__":
    main()
