#!/usr/bin/env python3
"""
Opens URLs from scratch/missing_instock_urls.txt in Google Chrome (2 tabs at a time),
waits 15 seconds while scrolling gently (35% then 72%), extracts rendered HTML via
Chrome DevTools Protocol (no menu toggles or Playwright needed), closes the tabs,
caches HTML to scratch/html/<fragrantica_id>.html, and updates Supabase.

Usage:
  python3 scripts/chrome_cache_fragrantica.py --wait=15 --batch=2 --limit=30
"""

import argparse
import base64
import hashlib
import html as html_lib
import json
import os
import re
import socket
import struct
import subprocess
import time
import urllib.parse
import urllib.request
import functools

print = functools.partial(print, flush=True)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
URLS_FILE = os.path.join(ROOT_DIR, "scratch", "missing_instock_urls.txt")
HTML_DIR = os.path.join(ROOT_DIR, "scratch", "html")
PROFILE_DIR = os.path.join(ROOT_DIR, "scratch", "chrome_profile")
CDP_PORT = 9222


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


def ensure_chrome_cdp():
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{CDP_PORT}/json/version", timeout=2).read()
        return
    except Exception:
        pass

    os.makedirs(PROFILE_DIR, exist_ok=True)
    chrome_bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    subprocess.Popen(
        [
            chrome_bin,
            f"--remote-debugging-port={CDP_PORT}",
            f"--user-data-dir={PROFILE_DIR}",
            "--no-first-run",
            "--no-default-browser-check",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(20):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{CDP_PORT}/json/version", timeout=1).read()
            return
        except Exception:
            time.sleep(0.5)
    raise SystemExit("Could not start Google Chrome with remote debugging on port 9222.")


def cdp_http(path, method="GET"):
    req = urllib.request.Request(f"http://127.0.0.1:{CDP_PORT}{path}", method=method)
    with urllib.request.urlopen(req, timeout=10) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
        try:
            return json.loads(raw)
        except Exception:
            return raw


class SimpleCDPClient:
    """Minimal stdlib-only WebSocket client for Chrome DevTools Protocol."""

    def __init__(self, ws_url):
        parsed = urllib.parse.urlparse(ws_url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or CDP_PORT
        path = parsed.path or "/"
        self.sock = socket.create_connection((host, port), timeout=20)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.msg_id = 0

    def _send_frame(self, text):
        payload = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        length = len(payload)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def _recv_exact(self, n):
        buf = bytearray()
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise EOFError("WebSocket closed")
            buf.extend(chunk)
        return bytes(buf)

    def _recv_frame(self):
        while True:
            b1, b2 = self._recv_exact(2)
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            if b2 & 0x80:
                mask = self._recv_exact(4)
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(self._recv_exact(length)))
            else:
                data = self._recv_exact(length)
            if opcode == 0x8:
                raise EOFError("WebSocket closed by Chrome")
            if opcode == 0x9:
                continue
            return data.decode("utf-8", errors="ignore")

    def eval_js(self, expr):
        self.msg_id += 1
        cur = self.msg_id
        self._send_frame(json.dumps({"id": cur, "method": "Runtime.evaluate", "params": {"expression": expr, "returnByValue": True}}))
        while True:
            msg = json.loads(self._recv_frame())
            if msg.get("id") == cur:
                return msg.get("result", {}).get("result", {}).get("value")

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def open_scroll_capture_batch(urls, wait_seconds):
    targets = []
    for u in urls:
        t = cdp_http(f"/json/new?{urllib.parse.quote(u, safe=':/?=&')}", method="PUT")
        targets.append(t)
        time.sleep(0.3)

    time.sleep(1.0)
    clients = [SimpleCDPClient(t["webSocketDebuggerUrl"]) for t in targets]
    try:
        start_ts = time.time()
        deadline = start_ts + max(5, wait_seconds)

        # 1. Wait only until every tab finishes loading (or timeout)
        while time.time() < deadline:
            all_loaded = True
            for c in clients:
                state = c.eval_js(
                    "(() => ({ ready: document.readyState, title: document.title || '' }))()"
                )
                if not isinstance(state, dict) or state.get("ready") != "complete" or "Just a moment" in state.get("title", ""):
                    all_loaded = False
                    break
            if all_loaded:
                break
            time.sleep(1.0)

        print(f"  Page ready in {time.time() - start_ts:.1f}s — scrolling...")

        # 2. Gentle 2-step scroll to trigger lazy-loaded pyramid & longevity bars
        for pct in (0.40, 0.85):
            for c in clients:
                try:
                    c.eval_js(f"window.scrollTo({{top: document.body.scrollHeight * {pct}, behavior: 'smooth'}});")
                except Exception:
                    pass
            time.sleep(1.2)

        # 3. Wait briefly only if lazy sections haven't rendered yet (up to remaining wait_seconds)
        while time.time() < deadline:
            all_rendered = True
            for c in clients:
                try:
                    has_sections = c.eval_js(
                        "(() => { const t = (document.body && document.body.innerText) || ''; "
                        "const h = (document.body && document.body.innerHTML) || ''; "
                        "const hasVote = />female<\\/span>/i.test(h) || /no vote/i.test(t); "
                        "return (document.querySelectorAll('.pyramid-level-container').length > 0 && hasVote) "
                        "|| (/very weak/i.test(t) && hasVote) || /429 - Too Many Requests/i.test(t); })()"
                    )
                except Exception:
                    has_sections = True
                if not has_sections:
                    all_rendered = False
                    break
            if all_rendered:
                break
            time.sleep(1.0)

        print(f"  Captured in {time.time() - start_ts:.1f}s (max wait={wait_seconds}s)")
        htmls = []
        for c in clients:
            try:
                htmls.append(c.eval_js("document.documentElement.outerHTML") or "")
            except Exception:
                htmls.append("")
        return htmls
    finally:
        for c in clients:
            c.close()
        for t in targets:
            try:
                cdp_http(f"/json/close/{t['id']}")
            except Exception:
                pass


def extract_pyramid_notes(html):
    levels = []
    parts = html.split("pyramid-level-container")
    for part in parts[1:]:
        chunk = part.split("vote-for-ingredients")[0][:6000]
        labels = [
            html_lib.unescape(x).strip()
            for x in re.findall(r'class="[^"]*pyramid-note-label[^"]*"[^>]*>([^<]+)<', chunk, re.IGNORECASE)
            if x.strip()
        ]
        if labels:
            levels.append(list(dict.fromkeys(labels))[:8])

    if len(levels) >= 3:
        return levels[0], levels[1], levels[2]
    if len(levels) == 2:
        return levels[0], levels[1], []
    if len(levels) == 1:
        return levels[0], [], []

    def legacy_sec(label):
        pattern = rf"{label}\s*Notes.*?(?=(?:Middle\s*Notes|Base\s*Notes|perfume-vote|review|</div>\s*</div>\s*</div>))"
        sec = re.search(pattern, html, re.IGNORECASE | re.DOTALL)
        if not sec:
            return []
        links = re.findall(r'href="/notes/[^"]+"[^>]*>(?:<[^>]+>)*([^<]+)<', sec.group(0), re.IGNORECASE)
        return list(dict.fromkeys([html_lib.unescape(x).strip() for x in links if x.strip()]))[:8]

    return legacy_sec("Top"), legacy_sec("Middle"), legacy_sec("Base")


def title_matches_perfume(html, name):
    title = (re.findall(r"<title>(.*?)</title>", html, re.I | re.S) or [""])[0].lower()
    toks = [
        w
        for w in re.split(r"[^a-z0-9]+", (name or "").lower())
        if len(w) >= 3 and w not in ("edp", "edt", "eau", "de", "parfum", "perfume", "for", "men", "women", "the", "and", "intense", "elixir", "absolu")
    ]
    if not toks:
        return True
    hits = sum(1 for t in toks if t in title)
    needed = 1 if len(toks) <= 2 else max(2, len(toks) // 2)
    return hits >= needed


def parse_longevity_and_sillage(html):
    no_script = re.sub(r"<script\b[^>]*>.*?</script>", " ", html, flags=re.I | re.S)
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", no_script))

    longevity = None
    m_long = re.search(
        r"very weak\s+(\d+)\s+weak\s+(\d+)\s+moderate\s+(\d+)\s+long lasting\s+(\d+)\s+eternal\s+(\d+)",
        text,
        re.I,
    )
    if m_long:
        counts = [int(m_long.group(i)) for i in range(1, 6)]
        total = sum(counts)
        if total >= 5:
            hours_scale = [1.0, 2.5, 5.0, 7.5, 10.0]
            avg_h = sum(c * h for c, h in zip(counts, hours_scale)) / total
            if avg_h < 2.0:
                label = "Weak"
            elif avg_h < 4.5:
                label = "Moderate"
            elif avg_h < 7.0:
                label = "Long Lasting"
            elif avg_h < 9.0:
                label = "Very Long Lasting"
            else:
                label = "Eternal"
            longevity = f"{avg_h:.1f}h ({label})"

    sillage = None
    m_sill = re.search(
        r"intimate\s+(\d+)\s+moderate\s+(\d+)\s+strong\s+(\d+)\s+enormous\s+(\d+)",
        text,
        re.I,
    )
    if m_sill:
        sc = [int(m_sill.group(i)) for i in range(1, 5)]
        if sum(sc) >= 5:
            labels = ["Intimate", "Moderate", "Strong", "Enormous"]
            sillage = labels[sc.index(max(sc))]

    return longevity, sillage


def parse_gender_votes(html):
    idx = html.find(">female</span>")
    if idx == -1:
        return None
    chunk = html[idx : idx + 4500]
    pairs = re.findall(
        r">(female|more female|unisex|more male|male)</span></div>"
        r"<div[^>]*><span[^>]*>([^<]+)</span>",
        chunk,
        re.I,
    )
    if not pairs:
        return None
    votes = {"female": 0, "more_female": 0, "unisex": 0, "more_male": 0, "male": 0}
    seen = set()
    for label, raw_val in pairs:
        key = label.strip().lower().replace(" ", "_")
        if key in votes and key not in seen:
            s = raw_val.strip().lower().replace(",", "")
            mult = 1
            if s.endswith("k"):
                mult = 1000
                s = s[:-1]
            elif s.endswith("m"):
                mult = 1_000_000
                s = s[:-1]
            try:
                votes[key] = int(round(float(s) * mult))
            except ValueError:
                votes[key] = 0
            seen.add(key)
    if len(seen) < 3:
        return None
    votes["total"] = sum(votes.values())
    return votes


def parse_fragrantica_page(html):
    rating_m = re.search(r'itemprop="ratingValue"[^>]*>\s*([\d.]+)', html, re.IGNORECASE)
    count_m = re.search(r'itemprop="ratingCount"[^>]*>\s*([\d,]+)', html, re.IGNORECASE)

    accords = []
    acc_sec = re.search(r"main accords</h6>(.*?)</div>\s*</div>\s*</div>", html, re.IGNORECASE | re.DOTALL)
    if acc_sec:
        accords = [
            html_lib.unescape(x).strip().lower()
            for x in re.findall(r'class="truncate"[^>]*>([^<]+)<', acc_sec.group(1), re.IGNORECASE)
            if x.strip()
        ]
    if not accords:
        accords = [
            html_lib.unescape(x).strip().lower()
            for x in re.findall(r'class="accord-bar"[^>]*>([^<]+)<', html, re.IGNORECASE)
            if x.strip()
        ]

    top_n, mid_n, base_n = extract_pyramid_notes(html)
    longevity, sillage = parse_longevity_and_sillage(html)
    gender_votes = parse_gender_votes(html)
    img_m = re.search(r'<img[^>]+itemprop="image"[^>]+src="([^"]+)"', html, re.IGNORECASE)
    if not img_m:
        img_m = re.search(r'src="(https://fimgs\.net/mdimg/perfume(?:-thumbs)?/(?:375x500|o)\.\d+\.(?:jpg|jpeg|png|webp))"', html, re.IGNORECASE)
    image_url = img_m.group(1).strip() if img_m else None
    return {
        "rating_value": float(rating_m.group(1)) if rating_m else None,
        "rating_count": int(count_m.group(1).replace(",", "")) if count_m else None,
        "accords": list(dict.fromkeys(accords))[:8],
        "top_notes": top_n,
        "middle_notes": mid_n,
        "base_notes": base_n,
        "longevity": longevity,
        "sillage": sillage,
        "gender_votes": gender_votes,
        "image_url": image_url,
    }


def main():
    parser = argparse.ArgumentParser(description="Open Fragrantica URLs in Chrome via CDP, wait, scroll, cache HTML, close tabs, and update Supabase.")
    parser.add_argument("--wait", type=int, default=30, help="Seconds to wait per batch (default: 30)")
    parser.add_argument("--batch", type=int, default=2, help="Tabs to open together (default: 2)")
    parser.add_argument("--limit", type=int, default=0, help="Max URLs to process (0 = all)")
    parser.add_argument("--cached-only", action="store_true", help="Only process already-cached HTML files in scratch/html/")
    parser.add_argument("--force", action="store_true", help="Re-fetch in Chrome and overwrite cached HTML even if file exists")
    parser.add_argument("--urls-file", default=URLS_FILE, help="Path to TSV file (id<TAB>url<TAB>name)")
    args = parser.parse_args()

    urls_file = args.urls_file
    if not os.path.exists(urls_file):
        raise SystemExit(f"Missing {urls_file}")

    os.makedirs(HTML_DIR, exist_ok=True)
    if not args.cached_only:
        ensure_chrome_cdp()

    env = load_env(os.path.join(ROOT_DIR, ".env"))
    sb_url = os.environ.get("SUPABASE_URL") or env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    sb_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_ANON_KEY")
        or env.get("SUPABASE_ANON_KEY")
        or env.get("VITE_SUPABASE_ANON_KEY")
    )
    sb_headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}", "Content-Type": "application/json"}

    entries = []
    with open(urls_file, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or "\t" not in line:
                continue
            parts = line.split("\t")
            fid, url = parts[0].strip(), parts[1].strip()
            pname = parts[2].strip() if len(parts) > 2 else fid
            entries.append((fid, url, pname))

    if args.limit > 0:
        entries = entries[: args.limit]

    print(f"Processing {len(entries)} URLs (batch={args.batch}, wait={args.wait}s)...")
    updated = 0
    pending_batch = []

    def process_item(fid, url, pname, html):
        nonlocal updated
        m = re.search(r"-(\d+)\.html", url)
        frag_id = m.group(1) if m else re.sub(r"[^a-zA-Z0-9_-]", "_", fid)
        cache_path = os.path.join(HTML_DIR, f"{frag_id}.html")

        if not html or "Just a moment..." in html or "cf-browser-verification" in html or "429 - Too Many Requests" in html:
            print(f"  Rate-limited/Cloudflare on {fid} — skipped cache.")
            return "rate_limited"
        if not title_matches_perfume(html, pname):
            actual_t = (re.findall(r"<title>(.*?)</title>", html, re.I | re.S) or [""])[0][:60]
            print(f"  ⚠️ MISMATCH skipped for {fid} ({pname}) != {actual_t}")
            return
        if args.force or not os.path.exists(cache_path):
            with open(cache_path, "w", encoding="utf-8") as cf:
                cf.write(html)

        parsed = parse_fragrantica_page(html)
        patch = {}
        if parsed["rating_value"]:
            patch["rating_value"] = parsed["rating_value"]
        if parsed["rating_count"]:
            patch["rating_count"] = parsed["rating_count"]
        if parsed["accords"]:
            patch["accords"] = parsed["accords"]
        if parsed["top_notes"]:
            patch["top_notes"] = parsed["top_notes"]
        if parsed["middle_notes"]:
            patch["middle_notes"] = parsed["middle_notes"]
        if parsed["base_notes"]:
            patch["base_notes"] = parsed["base_notes"]
        if parsed.get("longevity"):
            patch["longevity"] = parsed["longevity"]
        if parsed.get("sillage"):
            patch["sillage"] = parsed["sillage"]
        if parsed.get("image_url") or parsed.get("gender_votes"):
            try:
                cur_req = urllib.request.Request(
                    f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(fid)}&select=gender,notes",
                    headers=sb_headers,
                )
                cur_rows = json.loads(urllib.request.urlopen(cur_req, timeout=15).read())
                cur_row = cur_rows[0] if cur_rows else {}
                cur_notes = dict(cur_row.get("notes") or {}) if isinstance(cur_row.get("notes"), dict) else {}
                notes_changed = False
                if parsed.get("image_url") and cur_notes.get("image_url") != parsed["image_url"]:
                    cur_notes["image_url"] = parsed["image_url"]
                    notes_changed = True
                if parsed.get("gender_votes"):
                    cur_notes["gender_votes"] = parsed["gender_votes"]
                    notes_changed = True
                    gv = parsed["gender_votes"]
                    if not (cur_row.get("gender") or "").strip() and gv.get("total", 0) > 0:
                        f_s = gv["female"] + gv["more_female"]
                        m_s = gv["male"] + gv["more_male"]
                        u_s = gv["unisex"]
                        patch["gender"] = "female" if (f_s > m_s and f_s > u_s) else ("male" if (m_s > f_s and m_s > u_s) else "unisex")
                if notes_changed:
                    patch["notes"] = cur_notes
            except Exception as exc:
                print(f"  ⚠️ Could not merge notes for {fid}: {exc}")

        if patch:
            req = urllib.request.Request(
                f"{sb_url}/rest/v1/fragrances?id=eq.{urllib.parse.quote(fid)}",
                data=json.dumps(patch).encode("utf-8"),
                headers=sb_headers,
                method="PATCH",
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                if 200 <= resp.status < 300:
                    updated += 1
                    print(f"  -> Updated {fid} ({len(patch)} fields)")

    def flush_batch():
        if not pending_batch:
            return
        urls = [u for _, u, _ in pending_batch]
        print(f"Opening {len(urls)} tabs in Chrome (waiting {args.wait}s + gentle scroll)...")
        try:
            htmls = open_scroll_capture_batch(urls, args.wait)
        except Exception as exc:
            print(f"  ⚠️ Batch error ({exc}) — cooling down 10s and continuing...")
            pending_batch.clear()
            time.sleep(10)
            return
        hit_429 = False
        for (fid, url, pname), html in zip(pending_batch, htmls):
            res = process_item(fid, url, pname, html)
            if res == "rate_limited":
                hit_429 = True
        pending_batch.clear()
        if hit_429:
            print("  ⏳ Rate-limit detected — cooling down 60s...", flush=True)
            time.sleep(60)
        else:
            time.sleep(2.5)

    for idx, (fid, url, pname) in enumerate(entries):
        m = re.search(r"-(\d+)\.html", url)
        frag_id = m.group(1) if m else re.sub(r"[^a-zA-Z0-9_-]", "_", fid)
        cache_path = os.path.join(HTML_DIR, f"{frag_id}.html")

        if os.path.exists(cache_path) and not args.force:
            with open(cache_path, encoding="utf-8") as cf:
                html = cf.read()
            print(f"[{idx + 1}/{len(entries)}] Cached: {frag_id}")
            process_item(fid, url, pname, html)
        elif not args.cached_only:
            pending_batch.append((fid, url, pname))
            if len(pending_batch) >= max(1, args.batch):
                flush_batch()

    flush_batch()
    print(f"Done! Updated {updated}/{len(entries)} in Supabase.")


if __name__ == "__main__":
    main()
