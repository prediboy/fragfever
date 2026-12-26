export const config = {
  runtime: 'edge',
};

const GUIDES = [
  'trusted-indian-perfume-sellers',
  'best-decants-under-250-india',
  'best-clones-under-3000-india',
  'top-trending-perfumes-india',
];

export default async function handler() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const today = new Date().toISOString().slice(0, 10);

  let productRows = [];
  if (supabaseUrl && supabaseKey) {
    try {
      const baseUrl = `${supabaseUrl}/rest/v1/fragrances?select=id,updated_at&or=(in_seller_stock.eq.true,has_decants.eq.true)&order=in_seller_stock.desc,rating_count.desc.nullslast`;
      for (let page = 0; page < 4; page++) {
        const start = page * 1000;
        const end = start + 999;
        const res = await fetch(baseUrl, {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            Range: `${start}-${end}`,
          },
        });
        if (!res.ok) break;
        const batch = await res.json();
        if (!Array.isArray(batch) || batch.length === 0) break;
        productRows = productRows.concat(batch);
        if (batch.length < 1000) break;
      }
    } catch (err) {
      console.warn('[Sitemap] fetch error:', err.message);
    }
  }

  const urls = [
    `<url><loc>https://www.fragseeker.com/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ...GUIDES.map(
      (g) =>
        `<url><loc>https://www.fragseeker.com/guides/${g}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`
    ),
    ...(Array.isArray(productRows) ? productRows : []).map((r) => {
      const lastmod = r.updated_at ? String(r.updated_at).slice(0, 10) : today;
      return `<url><loc>https://www.fragseeker.com/p/${encodeURIComponent(r.id)}</loc><lastmod>${lastmod}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`;
    }),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=43200',
    },
  });
}
