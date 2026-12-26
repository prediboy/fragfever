export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const maxPrice = Math.min(50000, Math.max(100, Number(searchParams.get('max_price')) || 15000));
  const format = (searchParams.get('format') || 'all').toLowerCase();

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return new Response(JSON.stringify({ error: 'Catalog unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const filters = [
      'select=id,name,brand,community_price,lowest_decant_price,rating_value,community_sellers,accords,day_night',
      'or=(in_seller_stock.eq.true,has_decants.eq.true)',
      'order=rating_value.desc.nullslast',
      'limit=10',
    ];

    if (q.length >= 2) {
      const spaced = q.replace(/(\d)([a-zA-Z])/g, '$1 $2').replace(/([a-zA-Z])(\d)/g, '$1 $2');
      const compact = q.replace(/\s+/g, '');
      const variants = [...new Set([q, spaced, compact].filter(v => v.length >= 2))];
      const orParts = variants.flatMap(v => {
        const enc = encodeURIComponent(`%${v}%`);
        return [`name.ilike.${enc}`, `brand.ilike.${enc}`, `dna_inspiration.ilike.${enc}`, `description.ilike.${enc}`];
      });
      filters.push(`or=(${orParts.join(',')})`);
    }
    if (format === 'decant') {
      filters.push('has_decants.eq.true');
    } else if (format === 'bottle') {
      filters.push('in_seller_stock.eq.true');
      filters.push(`community_price.lte.${maxPrice}`);
    } else {
      filters.push(`or=(community_price.lte.${maxPrice},lowest_decant_price.lte.${maxPrice})`);
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/fragrances?${filters.join('&')}`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'Upstream catalog error' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rows = await res.json();
    const results = (Array.isArray(rows) ? rows : []).slice(0, 10).map((r) => ({
      id: r.id,
      name: r.name,
      brand: r.brand || '',
      url: `https://www.fragseeker.com/p/${encodeURIComponent(r.id)}`,
      bottle_price_inr: r.community_price || null,
      lowest_decant_price_inr: r.lowest_decant_price || null,
      rating: r.rating_value ? Number(Number(r.rating_value).toFixed(2)) : null,
      seller_count: Array.isArray(r.community_sellers) ? r.community_sellers.length : 0,
      accords: (Array.isArray(r.accords) ? r.accords : []).slice(0, 4).map(a => a.name || a).filter(Boolean),
      day_night: r.day_night || null,
    }));

    const resetEpoch = Math.floor(Date.now() / 1000) + 60;
    return new Response(JSON.stringify({ api_version: '1.0.0', query: q, count: results.length, results }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
        'X-API-Version': '1.0.0',
        'API-Version': '1.0.0',
        'Deprecation': 'false',
        'X-RateLimit-Limit': '60',
        'X-RateLimit-Remaining': '59',
        'X-RateLimit-Reset': String(resetEpoch),
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Internal error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
