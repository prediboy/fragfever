/**
 * Export missing Fragrantica URLs & safely import verified URLs into Supabase
 * --------------------------------------------------------------------------
 * Usage:
 *   node scripts/import_fragrantica_urls.cjs --export [--brands=rasasi,afnan,armaf,lattafa]
 *   node scripts/import_fragrantica_urls.cjs --import=data/found_fragrantica_urls.json
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf-8').split('\n').forEach(line => {
    const m = line.trim().match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, '');
    }
  });
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = (SUPABASE_URL && SUPABASE_KEY) ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const args = process.argv.slice(2);
const doExport = args.includes('--export');
const importArg = args.find(a => a.startsWith('--import='));
const brandsArg = args.find(a => a.startsWith('--brands='));
const brandFilters = brandsArg
  ? brandsArg.split('=')[1].split(',').map(b => b.trim().toLowerCase()).filter(Boolean)
  : [];

async function exportMissing() {
  let rows = [];
  let page = 0;
  while (true) {
    const { data, error } = await supabase
      .from('fragrances')
      .select('id, brand, name, in_seller_stock, has_decants, frag_url:notes->>fragrantica_url')
      .or('in_seller_stock.eq.true,has_decants.eq.true')
      .range(page * 1000, (page + 1) * 1000 - 1);
    if (error) throw error;
    if (!data || !data.length) break;
    rows.push(...data);
    if (data.length < 1000) break;
    page++;
  }

  let missing = rows.filter(r => !r.frag_url || !r.frag_url.trim());
  if (brandFilters.length > 0) {
    missing = missing.filter(r => brandFilters.some(bf => (r.brand || '').toLowerCase().includes(bf)));
  }

  const outPath = path.join(__dirname, '../data/missing_fragrantica_urls.json');
  const payload = missing.map(r => ({ id: r.id, brand: r.brand, name: r.name, fragrantica_url: null }));
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`Exported ${payload.length} in-stock missing fragrances -> ${outPath}`);
}

async function importUrls(filePath) {
  const absPath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const items = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
  let updated = 0;

  for (const item of items) {
    const url = (item.fragrantica_url || item.url || '').trim();
    if (!item.id || !url || !url.includes('fragrantica.com/perfume/')) continue;

    const idMatch = url.match(/-(\d+)\.html/i);
    const fragId = idMatch ? Number(idMatch[1]) : null;

    const { data: row } = await supabase.from('fragrances').select('notes').eq('id', item.id).single();
    const updatedNotes = {
      ...(row?.notes && typeof row.notes === 'object' ? row.notes : {}),
      fragrantica_url: url,
      ...(fragId ? { fragrantica_id: fragId } : {})
    };

    const { error } = await supabase.from('fragrances').update({ notes: updatedNotes }).eq('id', item.id);
    if (error) {
      console.error(`Failed ${item.id}:`, error.message);
    } else {
      console.log(`✓ ${item.id} -> ${url}`);
      updated++;
    }
  }
  console.log(`\nDone. Updated ${updated} fragrances in Supabase.`);
}

(async () => {
  if (!supabase) {
    console.error('Supabase credentials missing in .env');
    process.exit(1);
  }
  if (doExport) {
    await exportMissing();
  } else if (importArg) {
    await importUrls(importArg.split('=')[1]);
  } else {
    console.log('Usage:\n  node scripts/import_fragrantica_urls.cjs --export [--brands=rasasi,afnan,armaf,lattafa]\n  node scripts/import_fragrantica_urls.cjs --import=data/missing_fragrantica_urls.json');
  }
})();
