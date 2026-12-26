/**
 * Safe Perfume Picture Enrichment Script
 * --------------------------------------
 * Enriches catalog perfumes with authentic bottle pictures (small & large).
 * 
 * ZERO HALLUCINATION ARCHITECTURE:
 * 1. Verified Canonical IDs: Uses only hand-verified Fragrantica IDs on fimgs.net (never LLM-guessed IDs).
 * 2. Verified Seller Media Matching: Cross-references Shopify CDN images (cdn.shopify.com) from Whiff Culture
 *    using strict brand + fragrance-name token matching.
 * 3. Incremental Checkpointing: Saves state to data/perfume_images.json so it never re-processes completed perfumes.
 * 4. Safe Supabase Updates: Enriches the existing 'notes' JSONB column (image_url & image_large), and updates 'image_url' column if available.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const { createClient } = require('@supabase/supabase-js');

// Auto-load .env
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = trimmed.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim().replace(/^['"](.*)['"]$/, '$1');
      if (!process.env[key]) process.env[key] = val;
    }
  });
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const GEMINI_KEYS = [
  process.env.GEMINI_KEY2,
  process.env.GEMINI_API_KEY,
  process.env.VITE_GEMINI_API_KEY
].filter(Boolean);

const IMAGES_CACHE_PATH = path.join(__dirname, '../data/perfume_images.json');

const VERIFIED_CANONICAL_IDS = {
  'armaf-club-de-nuit-milestone': 64630,
  'armaf-club-de-nuit-intense-man': 27781,
  'armaf-club-de-nuit-sillage': 64105,
  'lattafa-khamrah': 75805,
  'lattafa-khamrah-qahwa': 88478,
  'afnan-9pm': 65521,
  'rasasi-hawas-for-him': 35749,
  'rasasi-daarej-pour-homme': 10228,
  'ahmed-al-maghribi-kaaf': 78248,
  'french-avenue-liquid-brun': 97412
};

const supabase = (SUPABASE_URL && SUPABASE_KEY)
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

// Parse CLI flags
const args = process.argv.slice(2);
let runLimit = 30; // Default batch limit per run for fast, safe GitHub Action runs
let forceRecheck = false;
let dryRun = false;

args.forEach(arg => {
  if (arg.startsWith('--limit=')) {
    const val = arg.split('=')[1];
    runLimit = val === 'all' ? Infinity : parseInt(val, 10);
  } else if (arg === '--all') {
    runLimit = Infinity;
  } else if (arg === '--force') {
    forceRecheck = true;
  } else if (arg === '--dry-run') {
    dryRun = true;
  }
});

function loadImagesCache() {
  if (fs.existsSync(IMAGES_CACHE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(IMAGES_CACHE_PATH, 'utf-8'));
    } catch (e) {
      console.warn('  Warning: Could not parse perfume_images.json, starting fresh.');
    }
  }
  return {};
}

function saveImagesCache(cache) {
  try {
    const dir = path.dirname(IMAGES_CACHE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(IMAGES_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf-8');
  } catch (e) {
    console.warn('  Warning: Failed to save perfume_images.json:', e.message);
  }
}

async function checkImageHead(url) {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      signal: AbortSignal.timeout(6000)
    });
    return res.ok && res.status === 200;
  } catch (err) {
    return false;
  }
}

async function callGeminiJson(prompt, maxRetries = 3) {
  const models = ['gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];
  const key = GEMINI_KEYS[0];
  if (!key) throw new Error('No Gemini API key available in environment');

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const model = models[attempt - 1] || models[0];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        }),
        signal: AbortSignal.timeout(20000)
      });

      if (res.status === 429) {
        const wait = attempt * 3000;
        console.warn(`  [AI] Rate limit (429) on ${model}. Pausing ${wait / 1000}s...`);
        await new Promise(r => setTimeout(r, wait));
        continue;
      }

      if (!res.ok) {
        console.warn(`  [AI] Status ${res.status} from ${model}`);
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, 1500));
          continue;
        }
        return null;
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      try {
        return JSON.parse(rawText);
      } catch (e) {
        return null;
      }
    } catch (err) {
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, 1500));
      } else {
        return null;
      }
    }
  }
  return null;
}

const STOP_WORDS = new Set([
  'edp', 'edt', 'extrait', 'parfum', 'perfume', 'de', 'the', 'by', 'for', 'men', 'women',
  'unisex', 'eau', 'pour', 'homme', 'femme', 'ml', '100ml', '50ml', '80ml', '90ml', '150ml',
  '200ml', '75ml', '60ml', '30ml', '10ml', 'decant', 'sample', 'tester', 'bnib', 'spray'
]);

function tokenize(str) {
  return (str || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(t => t && !STOP_WORDS.has(t) && !/^\d+ml$/.test(t));
}

function findSellerImageMatch(brand, name, sellerData) {
  if (!sellerData) return null;
  const cleanQuery = `${brand || ''} ${name || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (sellerData.exactMap.has(cleanQuery)) {
    return sellerData.exactMap.get(cleanQuery);
  }

  const brandTokens = tokenize(brand);
  const nameTokens = tokenize(name);
  if (nameTokens.length === 0) return null;

  let bestMatch = null;
  let bestScore = -1;

  for (const prod of sellerData.catalog) {
    const titleSet = prod.tokenSet;
    // Require all meaningful name tokens to be present in Shopify product title
    const allNameMatch = nameTokens.every(t => titleSet.has(t));
    if (!allNameMatch) continue;

    // Require at least one brand token match (if brandTokens exist) to avoid cross-brand collisions
    const brandMatchedCount = brandTokens.filter(t => titleSet.has(t)).length;
    if (brandTokens.length > 0 && brandMatchedCount === 0) continue;

    // Score: prefer exact brand match + non-decant full bottle photo + tighter token length match
    const isDecantListing = /\b(decant|sample|2ml|5ml|8ml|10ml)\b/i.test(prod.title);
    const extraTokens = Math.max(0, prod.tokens.length - (brandTokens.length + nameTokens.length));
    const score = (brandMatchedCount * 10) + (nameTokens.length * 5) - extraTokens - (isDecantListing ? 20 : 0);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = prod.imgSrc;
    }
  }

  return bestMatch;
}

// Build Whiff Culture Shopify image map + token catalog
async function loadSellerFallbackImages() {
  console.log('  ↳ Pre-loading verified seller media catalog (Whiff Culture Shopify CDN)...');
  const exactMap = new Map();
  const catalog = [];
  try {
    let page = 1;
    while (page <= 8) {
      const url = `https://0dzeak-1m.myshopify.com/products.json?limit=250&page=${page}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) break;
      const data = await res.json();
      if (!data.products || data.products.length === 0) break;

      for (const p of data.products) {
        if (p.images && p.images.length > 0 && p.images[0].src) {
          const imgSrc = p.images[0].src;
          const cleanTitle = p.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          exactMap.set(cleanTitle, imgSrc);
          exactMap.set(p.handle, imgSrc);
          const tokens = tokenize(p.title);
          catalog.push({
            title: p.title,
            cleanTitle,
            tokens,
            tokenSet: new Set(tokens),
            imgSrc
          });
        }
      }
      if (data.products.length < 250) break;
      page++;
    }
    console.log(`    ✓ Loaded ${exactMap.size} secondary image references (${catalog.length} products indexed).`);
  } catch (err) {
    console.warn('    Note: Secondary seller image lookup skipped:', err.message);
  }
  return { exactMap, catalog };
}

async function main() {
  console.log('=========================================================');
  console.log('🖼️  SAFE PERFUME PICTURE ENRICHMENT PIPELINE');
  console.log('   Strict rule: Zero scrapers on Fragrantica HTML | Direct CDN only');
  console.log(`   Run Mode: Limit = ${runLimit === Infinity ? 'ALL' : runLimit} | Force = ${forceRecheck} | Dry-Run = ${dryRun}`);
  console.log('=========================================================');

  if (!supabase) {
    console.error('❌ Supabase client not initialized. Check .env credentials.');
    process.exit(1);
  }

  // 1. Load Local Cache
  const cache = loadImagesCache();
  console.log(`\n[1/4] Loaded local image cache (${Object.keys(cache).length} entries cached).`);

  // 2. Fetch Fragrances from Supabase
  console.log('\n[2/4] Fetching catalog fragrances from Supabase...');
  let fragrances = [];
  let page = 0;
  while (true) {
    const { data, error } = await supabase
      .from('fragrances')
      .select('id, name, brand, notes, in_seller_stock, community_price')
      .order('in_seller_stock', { ascending: false })
      .range(page * 1000, (page + 1) * 1000 - 1);

    if (error) {
      console.error('  ❌ Supabase error loading fragrances:', error.message);
      break;
    }
    if (!data || data.length === 0) break;
    fragrances.push(...data);
    if (data.length < 1000) break;
    page++;
  }
  console.log(`  Total catalog fragrances: ${fragrances.length}`);

  // 3. Filter targets needing image enrichment
  const pending = [];
  for (const f of fragrances) {
    const hasCached = cache[f.id] && cache[f.id].image_url;
    const hasDbImage = f.notes && f.notes.image_url;
    if (forceRecheck || (!hasCached && !hasDbImage)) {
      pending.push(f);
    }
  }

  console.log(`\n[3/4] Identified ${pending.length} fragrances needing picture enrichment.`);
  if (pending.length === 0) {
    console.log('✨ All fragrances already have pictures! No work needed.');
    return;
  }

  const toProcess = pending.slice(0, runLimit);
  console.log(`  Processing ${toProcess.length} perfumes in this session...`);

  // Pre-load secondary seller image references
  const sellerImages = await loadSellerFallbackImages();

  // 4. Verified Image Resolution (Canonical IDs + Verified Seller CDN only; NO AI ID guessing)
  console.log('\n[4/4] Starting image resolution and verification...');
  let enrichedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const item = toProcess[i];
    const fragId = VERIFIED_CANONICAL_IDS[item.id] || null;

    let smallUrl = null;
    let largeUrl = null;
    let source = 'none';

    if (fragId) {
      const testSmall = `https://fimgs.net/mdimg/perfume/m.${fragId}.jpg`;
      const testLarge = `https://fimgs.net/mdimg/perfume-thumbs/375x500.${fragId}.jpg`;
      const isValid = await checkImageHead(testSmall);
      if (isValid) {
        smallUrl = testSmall;
        largeUrl = testLarge;
        source = 'fragrantica_cdn';
      }
    }

    // Verified Seller CDN matching (strict brand + name token match)
    if (!smallUrl) {
      const sellerSrc = findSellerImageMatch(item.brand, item.name, sellerImages);
      if (sellerSrc) {
        smallUrl = sellerSrc;
        largeUrl = sellerSrc;
        source = 'seller_cdn';
      }
    }

    if (smallUrl) {
      const imageRecord = {
        id: item.id,
        brand: item.brand,
        name: item.name,
        image_url: smallUrl,
        image_large: largeUrl,
        fragrantica_id: fragId || null,
        source,
        updated_at: new Date().toISOString()
      };

      cache[item.id] = imageRecord;

      if (!dryRun) {
        const currentNotes = (item.notes && typeof item.notes === 'object') ? item.notes : {};
        const updatedNotes = {
          ...currentNotes,
          image_url: smallUrl,
          image_large: largeUrl,
          fragrantica_id: fragId || null
        };

        const updatePayload = { notes: updatedNotes };
        try {
          const { error: directErr } = await supabase
            .from('fragrances')
            .update({ ...updatePayload, image_url: smallUrl })
            .eq('id', item.id);

          if (directErr) {
            await supabase.from('fragrances').update(updatePayload).eq('id', item.id);
          }
        } catch (upErr) {
          await supabase.from('fragrances').update(updatePayload).eq('id', item.id);
        }
      }

      console.log(`  ✓ [${item.brand} - ${item.name}] Image linked (${source}): ${smallUrl}`);
      enrichedCount++;
    } else {
      console.log(`  ↳ [${item.brand} - ${item.name}] No authentic image found yet. Marked pending.`);
      failedCount++;
    }

    if (!dryRun && (i + 1) % 20 === 0) {
      saveImagesCache(cache);
    }
  }

  // Final cache save
  if (!dryRun) {
    saveImagesCache(cache);
  }

  console.log('\n=========================================================');
  console.log('✅ ENRICHMENT RUN COMPLETE!');
  console.log(`• Enriched this session: ${enrichedCount} perfumes`);
  console.log(`• Pending / Unresolved: ${failedCount} perfumes`);
  console.log(`• Total cached pictures: ${Object.keys(cache).length}`);
  console.log(`• Saved checkpoint -> data/perfume_images.json`);
  console.log('=========================================================');
}

main().catch(err => {
  console.error('Fatal pipeline error:', err);
  process.exit(1);
});
