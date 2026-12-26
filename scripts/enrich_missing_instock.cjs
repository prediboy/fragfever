#!/usr/bin/env node
/**
 * Enrich remaining in-stock fragrances missing notes, accords, longevity, sillage,
 * dna_type, or rating_value using Gemini (only fills missing fields; never overwrites existing data).
 *
 * Recommended order:
 *   1. python3 scripts/backfill_from_fragrantica_sqlite.py --apply   (199 matches, 0 API calls)
 *   2. node scripts/enrich_missing_instock.cjs --dry-run             (preview remaining targets)
 *   3. node scripts/enrich_missing_instock.cjs --apply               (enrich remaining via Gemini)
 */

const fs = require('fs');
const path = require('path');

// Auto-load .env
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
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;
const GEMINI_KEYS = [process.env.GEMINI_KEY2, process.env.GEMINI_API_KEY].filter(Boolean);

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE_KEY in .env');
  process.exit(1);
}

const args = process.argv.slice(2);
const doApply = args.includes('--apply') && !args.includes('--dry-run');
const limitArg = args.find((a) => a.startsWith('--limit='));
const maxTargets = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1], 10) || 0) : Infinity;

const sbHeaders = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

function needsEnrichment(f) {
  const hasNotes = Array.isArray(f.top_notes) && f.top_notes.length > 0;
  const hasAccords = Array.isArray(f.accords) && f.accords.length > 0;
  const hasRating = Number(f.rating_value) > 0;
  const hasLongevity = Boolean(f.longevity && String(f.longevity).trim());
  const hasSillage = Boolean(f.sillage && String(f.sillage).trim());
  return !hasNotes || !hasAccords || !hasRating || !hasLongevity || !hasSillage;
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

async function enrichBatchWithGemini(batch, batchIdx) {
  if (GEMINI_KEYS.length === 0) {
    throw new Error('Missing GEMINI_API_KEY / GEMINI_KEY2 in .env');
  }

  const prompt = `You are a fragrance archivist with deep knowledge of designer, niche, Middle Eastern, and Indian artisanal perfumes (including Scentedelic, Albait Aldimashqi, Ibraq, Pendora Scents, French Avenue, Paris Corner, Lattafa, Armaf, Rasasi, Afnan).
For each perfume below, provide accurate olfactory metadata.
Rules:
- "top_notes", "middle_notes", "base_notes": arrays of 2-4 specific fragrance notes each.
- "accords": array of 4-6 lowercase main accord names (e.g. ["citrus", "woody", "amber", "fresh spicy", "musky"]).
- "dna_type": concise olfactory family (e.g. "Fresh Citrus Aquatic", "Warm Spicy Amber Gourmand").
- "longevity": one of "4h (Moderate)", "6h (Long Lasting)", "8h+ (Very Long Lasting)", "10h+ (Beast Mode)".
- "sillage": one of "Intimate", "Moderate", "Strong", "Enormous".
- "rating_value": realistic Fragrantica-style score between 3.6 and 4.7.

Input:
${JSON.stringify(batch.map((f) => ({ id: f.id, brand: f.brand, name: f.name })))}

Return strictly a JSON array of objects with keys:
id, top_notes, middle_notes, base_notes, accords, dna_type, longevity, sillage, rating_value.`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const key = GEMINI_KEYS[(batchIdx + attempt) % GEMINI_KEYS.length];
    const model = attempt < 2 ? 'gemini-3.5-flash-lite' : 'gemini-3.5-flash';
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(35000),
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

async function main() {
  let all = [];
  for (let p = 0; p < 5; p++) {
    const rows = await fetch(
      `${SUPABASE_URL}/rest/v1/fragrances?select=id,name,brand,rating_value,top_notes,middle_notes,base_notes,accords,longevity,sillage,dna_type&or=(in_seller_stock.eq.true,has_decants.eq.true)&offset=${p * 1000}&limit=1000`,
      { headers: sbHeaders }
    ).then((r) => r.json());
    if (!Array.isArray(rows) || rows.length === 0) break;
    all = all.concat(rows);
    if (rows.length < 1000) break;
  }

  let targets = all.filter(needsEnrichment);
  if (Number.isFinite(maxTargets)) {
    targets = targets.slice(0, maxTargets);
  }

  console.log(`In-stock total: ${all.length} | Missing notes/accords/rating/perf: ${targets.length}`);
  if (!doApply) {
    console.log('Dry-run complete. Re-run with --apply (and optional --limit=50) to enrich via Gemini.');
    return;
  }

  const byId = new Map(targets.map((t) => [t.id, t]));
  const batches = [];
  for (let i = 0; i < targets.length; i += 20) {
    batches.push(targets.slice(i, i + 20));
  }

  console.log(`Enriching ${targets.length} fragrances in ${batches.length} Gemini batches...`);
  let updated = 0;

  await runPool(batches, 3, async (batch, bIdx) => {
    const enriched = await enrichBatchWithGemini(batch, bIdx);
    const updates = [];

    for (const item of enriched) {
      const orig = byId.get(item?.id);
      if (!orig) continue;
      const patch = {};

      if ((!Array.isArray(orig.top_notes) || orig.top_notes.length === 0) && Array.isArray(item.top_notes) && item.top_notes.length > 0) {
        patch.top_notes = item.top_notes.map(String).slice(0, 6);
      }
      if ((!Array.isArray(orig.middle_notes) || orig.middle_notes.length === 0) && Array.isArray(item.middle_notes) && item.middle_notes.length > 0) {
        patch.middle_notes = item.middle_notes.map(String).slice(0, 6);
      }
      if ((!Array.isArray(orig.base_notes) || orig.base_notes.length === 0) && Array.isArray(item.base_notes) && item.base_notes.length > 0) {
        patch.base_notes = item.base_notes.map(String).slice(0, 6);
      }
      if ((!Array.isArray(orig.accords) || orig.accords.length === 0) && Array.isArray(item.accords) && item.accords.length > 0) {
        patch.accords = item.accords.map((a) => String(a).toLowerCase().trim()).filter(Boolean).slice(0, 8);
      }
      if ((!orig.dna_type || !String(orig.dna_type).trim()) && item.dna_type) {
        patch.dna_type = String(item.dna_type).trim();
      }
      if ((!orig.longevity || !String(orig.longevity).trim()) && item.longevity) {
        patch.longevity = String(item.longevity).trim();
      }
      if ((!orig.sillage || !String(orig.sillage).trim()) && item.sillage) {
        patch.sillage = String(item.sillage).trim();
      }
      const rVal = Number(item.rating_value);
      if (!(Number(orig.rating_value) > 0) && rVal >= 3.0 && rVal <= 4.95) {
        patch.rating_value = Number(rVal.toFixed(2));
      }

      if (Object.keys(patch).length > 0) {
        updates.push({ id: orig.id, patch });
      }
    }

    const ok = await runPool(updates, 8, async (u) => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/fragrances?id=eq.${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        headers: sbHeaders,
        body: JSON.stringify(u.patch),
      });
      return res.ok;
    });

    updated += ok.filter(Boolean).length;
    if ((bIdx + 1) % 5 === 0 || bIdx === batches.length - 1) {
      console.log(`  Batch ${bIdx + 1}/${batches.length}: updated=${updated}`);
    }
  });

  console.log(`DONE! Updated ${updated}/${targets.length} fragrances.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
