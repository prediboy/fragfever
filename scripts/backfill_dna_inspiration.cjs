const fs = require('fs');
const path = require('path');

// Load .env
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const GEMINI_KEYS = [process.env.GEMINI_KEY2, process.env.GEMINI_API_KEY].filter(Boolean);

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing Supabase credentials');
  process.exit(1);
}

const sbHeaders = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

async function patchFragrance(id, dna_inspiration) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/fragrances?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: sbHeaders,
    body: JSON.stringify({ dna_inspiration }),
  });
  return res.ok;
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const results = [];
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await worker(items[cur], cur);
    }
  });
  await Promise.all(workers);
  return results;
}

async function classifyBatch(batch, batchNum) {
  if (GEMINI_KEYS.length === 0) return [];
  const prompt = `You are a fragrance clone/dupe expert. For each perfume below, determine if it is a known clone/dupe/inspired-by fragrance of a famous designer or niche perfume.
Rules:
- If it IS a known clone/dupe/inspiration, set "dna_inspiration" to the exact original perfume name (e.g. "Louis Vuitton Imagination", "Creed Aventus", "Parfums de Marly Althaïr", "Dior Sauvage Elixir", "Maison Francis Kurkdjian Baccarat Rouge 540", "Tom Ford Tobacco Vanille").
- If it is an original fragrance (not a dupe, e.g. Dior Sauvage, Chanel Bleu de Chanel, YSL Y EDP, Creed Aventus, Rasasi Hawas Ice, etc.) or you are not sure, set "dna_inspiration" to "Original Creation".
- Do NOT guess. Only name a target if it is genuinely known in the fragrance community as a clone/inspiration of that scent.

Input:
${JSON.stringify(batch.map((b) => ({ id: b.id, brand: b.brand, name: b.name })))}

Return strictly a JSON array of { "id": "...", "dna_inspiration": "..." } objects.`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const key = GEMINI_KEYS[(batchNum + attempt) % GEMINI_KEYS.length];
    const model = attempt < 2 ? 'gemini-3.5-flash-lite' : 'gemini-3.5-flash';
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(30000),
        }
      );
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
        continue;
      }
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return [];
}

(async () => {
  console.log('Fetching in-stock fragrances missing dna_inspiration...');
  let all = [];
  for (let p = 0; p < 4; p++) {
    const rows = await fetch(
      `${SUPABASE_URL}/rest/v1/fragrances?select=id,name,brand,dna_inspiration,review_summary&or=(in_seller_stock.eq.true,has_decants.eq.true)&offset=${p * 1000}&limit=1000`,
      { headers: sbHeaders }
    ).then((r) => r.json());
    if (!Array.isArray(rows) || rows.length === 0) break;
    all = all.concat(rows);
    if (rows.length < 1000) break;
  }

  const missing = all.filter((f) => !f.dna_inspiration || !f.dna_inspiration.trim());
  console.log(`Total in-stock: ${all.length}, Missing dna_inspiration: ${missing.length}`);

  // Phase 1: Extract from review_summary.community_verdict
  const phase1 = [];
  const remaining = [];
  for (const f of missing) {
    const v = f.review_summary?.community_verdict || '';
    const m = v.match(/Celebrating the iconic profile of ([^.]+)\./i);
    if (m && m[1] && !/original creation/i.test(m[1])) {
      phase1.push({ id: f.id, dna: m[1].trim() });
    } else {
      remaining.push(f);
    }
  }

  console.log(`Phase 1: Updating ${phase1.length} dupes from existing review_summary...`);
  const p1Ok = await runPool(phase1, 15, (item) => patchFragrance(item.id, item.dna));
  console.log(`Phase 1 complete: ${p1Ok.filter(Boolean).length}/${phase1.length} updated.`);

  // Phase 2: Batch classify remaining rows with Gemini
  const batches = [];
  for (let i = 0; i < remaining.length; i += 35) {
    batches.push(remaining.slice(i, i + 35));
  }
  console.log(`Phase 2: Classifying ${remaining.length} fragrances in ${batches.length} Gemini batches...`);

  let dupesFound = 0;
  let originalsMarked = 0;
  let updatedCount = 0;

  await runPool(batches, 3, async (batch, idx) => {
    const res = await classifyBatch(batch, idx);
    const validIds = new Set(batch.map((b) => b.id));
    const toPatch = [];
    for (const r of res) {
      if (!r || !validIds.has(r.id) || !r.dna_inspiration) continue;
      const clean = String(r.dna_inspiration).trim();
      if (!clean) continue;
      if (/^original creation$/i.test(clean)) originalsMarked++;
      else dupesFound++;
      toPatch.push({ id: r.id, dna: clean });
    }
    const ok = await runPool(toPatch, 10, (x) => patchFragrance(x.id, x.dna));
    updatedCount += ok.filter(Boolean).length;
    if ((idx + 1) % 10 === 0 || idx === batches.length - 1) {
      console.log(`  Batch ${idx + 1}/${batches.length}: dupes=${dupesFound}, originals=${originalsMarked}, patched=${updatedCount}`);
    }
  });

  console.log(`DONE! Phase 1=${p1Ok.filter(Boolean).length}, Phase 2 dupes=${dupesFound}, originals=${originalsMarked}, total patched=${p1Ok.filter(Boolean).length + updatedCount}`);
})();
