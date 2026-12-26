export const config = {
  runtime: 'edge',
};

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default async function handler(req) {
  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get('slug') || '').trim();
  const accept = (req.headers.get('accept') || '').toLowerCase();
  const wantsMarkdown = accept.includes('text/markdown');
  const ua = (req.headers.get('user-agent') || '').toLowerCase();
  const isBot = /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|sogou|exabot|facebot|facebookexternalhit|ia_archiver|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|perplexitybot|bytespider|applebot|twitterbot|whatsapp|telegrambot|slackbot|discordbot|curl|python-urllib|python-requests|headlesschrome|lighthouse/.test(ua);

  if (!slug) {
    return new Response('# 404 — Fragrance Not Found\n\nSee [sitemap.xml](https://www.fragseeker.com/sitemap.xml) or [llms.txt](https://www.fragseeker.com/llms.txt).', {
      status: 404,
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return new Response(JSON.stringify({ error: 'Catalog unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const selectCols = [
    'id', 'name', 'brand', 'concentration', 'rating_value', 'rating_count',
    'longevity', 'sillage', 'gender', 'dna_inspiration', 'description',
    'accords', 'top_notes', 'middle_notes', 'base_notes',
    'in_seller_stock', 'community_price', 'has_decants', 'lowest_decant_price',
    'community_sellers', 'community_decants'
  ].join(',');

  const res = await fetch(
    `${supabaseUrl}/rest/v1/fragrances?select=${selectCols}&id=eq.${encodeURIComponent(slug)}&limit=1`,
    { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } }
  );

  const rows = res.ok ? await res.json() : [];
  const f = Array.isArray(rows) ? rows[0] : null;

  if (!f) {
    const body = wantsMarkdown
      ? `# 404 — Fragrance "${slug}" Not Found\n\nBrowse in-stock perfumes at https://www.fragseeker.com/ or check https://www.fragseeker.com/sitemap.xml.`
      : `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>404 Not Found — FragSeeker</title></head><body><h1>Fragrance Not Found</h1><p>Could not find "${esc(slug)}". <a href="/">Browse FragSeeker</a> or <a href="/sitemap.xml">view sitemap</a>.</p></body></html>`;
    return new Response(body, {
      status: 404,
      headers: {
        'Content-Type': wantsMarkdown ? 'text/markdown; charset=utf-8' : 'text/html; charset=utf-8',
        'Vary': 'Accept',
      },
    });
  }

  const sellers = Array.isArray(f.community_sellers) ? f.community_sellers : [];
  const decants = Array.isArray(f.community_decants) ? f.community_decants : [];
  const accords = (Array.isArray(f.accords) ? f.accords : []).slice(0, 5).map(a => a.name || a).filter(Boolean);
  const topNotes = (Array.isArray(f.top_notes) ? f.top_notes : []).slice(0, 5).join(', ');
  const midNotes = (Array.isArray(f.middle_notes) ? f.middle_notes : []).slice(0, 5).join(', ');
  const baseNotes = (Array.isArray(f.base_notes) ? f.base_notes : []).slice(0, 5).join(', ');
  const ratingStr = f.rating_value ? Number(f.rating_value).toFixed(2) : null;
  const canonicalUrl = `https://www.fragseeker.com/p/${encodeURIComponent(f.id)}`;
  const lowPrice = f.community_price || f.lowest_decant_price || null;
  const offerCount = sellers.length + (decants.length > 0 ? 1 : 0);

  if (wantsMarkdown) {
    const md = [
      `# ${f.name}${f.brand ? ` by ${f.brand}` : ''}`,
      '',
      `- **URL:** ${canonicalUrl}`,
      f.community_price ? `- **Best Full Bottle Price (India):** ₹${Number(f.community_price).toLocaleString()} (${sellers.length} verified sellers)` : '',
      f.lowest_decant_price ? `- **Lowest Decant Price:** ₹${Number(f.lowest_decant_price).toLocaleString()}` : '',
      ratingStr ? `- **Fragrantica Rating:** ${ratingStr}/5 (${f.rating_count || 0} votes)` : '',
      f.dna_inspiration ? `- **Scent Profile / Inspiration:** ${f.dna_inspiration}` : '',
      accords.length ? `- **Main Accords:** ${accords.join(', ')}` : '',
      topNotes ? `- **Top Notes:** ${topNotes}` : '',
      midNotes ? `- **Middle Notes:** ${midNotes}` : '',
      baseNotes ? `- **Base Notes:** ${baseNotes}` : '',
      f.longevity ? `- **Longevity:** ${f.longevity}` : '',
      '',
      f.description ? `## Overview\n${f.description}` : '',
    ].filter(Boolean).join('\n');

    return new Response(md, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Vary': 'Accept',
        'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=43200',
      },
    });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: f.name,
    brand: f.brand ? { '@type': 'Brand', name: f.brand } : undefined,
    description: f.description || `${f.name} live INR prices across verified Indian community sellers on FragSeeker.`,
    url: canonicalUrl,
    ...(ratingStr ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: Number(ratingStr),
        reviewCount: Number(f.rating_count) || 10,
      },
    } : {}),
    ...(lowPrice ? {
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'INR',
        lowPrice: Number(lowPrice),
        offerCount: Math.max(1, offerCount),
        availability: 'https://schema.org/InStock',
      },
    } : {}),
  };

  const title = `${f.name}${f.brand ? ` by ${f.brand}` : ''} — Best Price in India (₹${lowPrice || 'Live'}) | FragSeeker`;
  const desc = `Compare live INR prices for ${f.name}${f.brand ? ` (${f.brand})` : ''} across ${sellers.length} verified Indian community sellers.${f.lowest_decant_price ? ` Decants from ₹${f.lowest_decant_price}.` : ''}${ratingStr ? ` Rated ${ratingStr}★.` : ''}`;
  const appModalUrl = `/?modal=${encodeURIComponent(f.id)}&q=${encodeURIComponent(f.name)}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:type" content="product" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:image" content="https://www.fragseeker.com/icon-512.png" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  ${!isBot ? `<script>window.location.replace(${JSON.stringify(appModalUrl)});</script>` : ''}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#0f172a;">
  <nav style="font-size:14px;margin-bottom:1rem;"><a href="/">← FragSeeker India</a> · <a href="/guides/best-decants-under-250-india">Decants Under ₹250</a> · <a href="/guides/trusted-indian-decant-sellers">Trusted Sellers</a></nav>
  <h1>${esc(f.name)}${f.brand ? ` <span style="font-weight:400;color:#475569;">by ${esc(f.brand)}</span>` : ''}</h1>
  <p>
    ${f.community_price ? `<strong>Best Bottle Price:</strong> ₹${Number(f.community_price).toLocaleString()} (${sellers.length} verified Indian sellers)<br/>` : ''}
    ${f.lowest_decant_price ? `<strong>Decants Available From:</strong> ₹${Number(f.lowest_decant_price).toLocaleString()}<br/>` : ''}
    ${ratingStr ? `<strong>Fragrantica Rating:</strong> ${ratingStr}/5 (${f.rating_count || 0} votes)<br/>` : ''}
    ${f.dna_inspiration ? `<strong>Inspiration / DNA:</strong> ${esc(f.dna_inspiration)}<br/>` : ''}
    ${accords.length ? `<strong>Accords:</strong> ${esc(accords.join(', '))}` : ''}
  </p>
  ${(topNotes || midNotes || baseNotes) ? `<h2>Notes Breakdown</h2><ul>${topNotes ? `<li><strong>Top:</strong> ${esc(topNotes)}</li>` : ''}${midNotes ? `<li><strong>Middle:</strong> ${esc(midNotes)}</li>` : ''}${baseNotes ? `<li><strong>Base:</strong> ${esc(baseNotes)}</li>` : ''}</ul>` : ''}
  ${f.description ? `<h2>About ${esc(f.name)}</h2><p>${esc(f.description)}</p>` : ''}
  <p style="margin-top:1.5rem;"><a href="${esc(appModalUrl)}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#fff;text-decoration:none;border-radius:10px;font-weight:600;">Compare Live Seller Quotes on FragSeeker →</a></p>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Vary': 'Accept, User-Agent',
      'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=43200',
    },
  });
}
