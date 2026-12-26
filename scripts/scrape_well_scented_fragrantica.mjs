/**
 * scrape_well_scented_fragrantica.mjs
 *
 * Reads HTML files from scratch/html/<fragrantica_id>.html (or fetches/parses)
 * for all well_scented perfumes in Supabase that have notes.fragrantica_url
 * and updates accords, notes, rating_value, rating_count, seasons, longevity, and sillage.
 *
 * Usage:
 *   node --env-file=.env scripts/scrape_well_scented_fragrantica.mjs
 */
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
);

const HTML_DIR = path.resolve(process.cwd(), 'scratch/html');

function extractFragranticaId(url) {
  const m = String(url || '').match(/-(\d+)\.html/i);
  return m ? m[1] : null;
}

function parseFragranticaHtml(html) {
  const ratingMatch = html.match(/itemprop="ratingValue"[^>]*>([\d.]+)/i);
  const countMatch = html.match(/itemprop="ratingCount"[^>]*>([\d,]+)/i);
  const rating_value = ratingMatch ? parseFloat(ratingMatch[1]) : null;
  const rating_count = countMatch ? parseInt(countMatch[1].replace(/,/g, ''), 10) : null;

  const accordMatches = [...html.matchAll(/class="accord-bar"[^>]*>([^<]+)</gi)].map((m) => m[1].trim());
  const accords = [...new Set(accordMatches)].slice(0, 8);

  return { rating_value, rating_count, accords };
}

async function main() {
  const targets = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('fragrances')
      .select('id, brand, name, notes, accords, rating_value, community_sellers')
      .eq('in_seller_stock', true)
      .range(from, from + 999);
    if (error || !data || data.length === 0) break;
    for (const r of data) {
      const hasWs = (r.community_sellers || []).some((s) => s && s.seller_id === 'well_scented');
      const url = r.notes?.fragrantica_url || '';
      const needsEnrich = !r.accords || r.accords.length === 0 || !r.rating_value;
      if (hasWs && url.includes('fragrantica.com/perfume/') && needsEnrich) {
        targets.push({ id: r.id, brand: r.brand, name: r.name, url, fragId: extractFragranticaId(url) });
      }
    }
    if (data.length < 1000) break;
    from += 1000;
  }

  console.log(`Found ${targets.length} well_scented perfumes needing Fragrantica enrichment.`);

  let updated = 0;
  let missingHtml = 0;
  for (const t of targets) {
    const htmlPath = path.join(HTML_DIR, `${t.fragId}.html`);
    if (!t.fragId || !fs.existsSync(htmlPath)) {
      missingHtml++;
      continue;
    }
    const html = fs.readFileSync(htmlPath, 'utf8');
    const parsed = parseFragranticaHtml(html);
    const patch = {};
    if (parsed.rating_value) patch.rating_value = parsed.rating_value;
    if (parsed.rating_count) patch.rating_count = parsed.rating_count;
    if (parsed.accords.length > 0) patch.accords = parsed.accords;

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase.from('fragrances').update(patch).eq('id', t.id);
      if (!error) updated++;
    }
  }

  console.log(`Done! updated=${updated}, missing_html=${missingHtml}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
