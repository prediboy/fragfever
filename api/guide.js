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

const GUIDE_META = {
  'trusted-indian-perfume-sellers': {
    title: 'Trusted Indian Community Perfume Sellers (Bottles, Testers, Partials & Decants) | FragSeeker',
    description: 'Verified directory of 12 trusted Indian community perfume sellers for BNIB full bottles, testers, partials, and 2ml–30ml decants, vetted on Reddit.',
    h1: 'Trusted Indian Community Perfume Sellers (Bottles, Testers & Decants)',
    intro: 'FragSeeker indexes live BNIB full bottle, tester, partial, and 2ml–30ml decant pricing across 12 verified Indian community sellers so buyers can compare authentic rates without overpaying.',
  },
  'trusted-indian-decant-sellers': {
    title: 'Trusted Community Perfume & Decant Sellers in India (2026) | FragSeeker',
    description: 'Verified directory of 12 trusted Indian community perfume sellers for full bottles, testers, partials, and decants tracked live on FragSeeker.',
    h1: 'Trusted Community Perfume & Decant Sellers in India',
    intro: 'FragSeeker indexes live BNIB bottle, tester, partial, and 2ml–30ml decant pricing across 12 verified Indian community sellers so buyers can compare authentic rates without overpaying.',
  },
  'best-decants-under-250-india': {
    title: 'Best 8ml & 10ml Perfume Decants Under ₹250 in India | FragSeeker',
    description: 'Live INR prices for the highest-rated Middle Eastern and designer perfume decants under ₹250 across Indian community decanters.',
    h1: 'Best Perfume Decants Under ₹250 in India',
    intro: 'Trying 2ml–10ml decants lets you test longevity and projection in Indian weather before buying a full bottle. Below are top-rated decants currently available under ₹250.',
  },
  'best-clones-under-3000-india': {
    title: 'Best Perfume Clones & Alternatives Under ₹3,000 in India | FragSeeker',
    description: 'Top-rated Middle Eastern clones and designer alternatives under ₹3,000 INR with live community seller prices and Fragrantica ratings.',
    h1: 'Best Perfume Clones & Alternatives Under ₹3,000 in India',
    intro: 'Compare verified INR prices across Indian community sellers for high-rated clones of Aventus, Sauvage, Althaïr, Angels Share, and Gentleman Reserve Privée.',
  },
  'top-trending-perfumes-india': {
    title: 'Top Trending Perfumes & Live Prices in India | FragSeeker',
    description: 'Most searched and highest-rated in-stock perfumes in India (Hawas Ice, Supremacy Collector’s Edition, Liquid Brun, CDNIM, Rare Reef) with live INR prices.',
    h1: 'Top Trending Perfumes & Live INR Prices in India',
    intro: 'Live snapshot of the most-searched bottles and decants among Indian fragrance buyers, updated via FragSeeker.',
  },
};

export default async function handler(req) {
  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get('slug') || '').trim();
  const meta = GUIDE_META[slug];

  if (!meta) {
    return new Response(
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Guide Not Found — FragSeeker</title></head><body><h1>Guide Not Found</h1><p><a href="/">Back to FragSeeker</a></p></body></html>`,
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  let items = [];

  if (supabaseUrl && supabaseKey) {
    try {
      const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
      if (slug === 'best-decants-under-250-india') {
        const query = 'select=id,name,brand,community_price,lowest_decant_price,rating_value,dna_inspiration&has_decants=eq.true&lowest_decant_price=gt.0&lowest_decant_price=lte.250&order=rating_value.desc.nullslast&limit=40';
        const res = await fetch(`${supabaseUrl}/rest/v1/fragrances?${query}`, { headers });
        if (res.ok) items = await res.json();
      } else if (slug === 'best-clones-under-3000-india') {
        const query = 'select=id,name,brand,community_price,lowest_decant_price,rating_value,dna_inspiration&in_seller_stock=eq.true&community_price=gt.0&community_price=lte.3000&dna_inspiration=not.is.null&order=rating_value.desc.nullslast&limit=40';
        const res = await fetch(`${supabaseUrl}/rest/v1/fragrances?${query}`, { headers });
        if (res.ok) items = await res.json();
      } else {
        // Pull FragSeeker's real live Top 40 most-clicked perfumes from the last 30 days (cached 6h at CDN edge)
        const sinceTs = new Date(Date.now() - 30 * 86400000).toISOString();
        const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/get_fragdashboard_analytics`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ since_ts: sinceTs }),
        });
        const topNames = rpcRes.ok
          ? ((await rpcRes.json()).top_cards || []).map((c) => c.name).filter(Boolean).slice(0, 40)
          : [];

        if (topNames.length > 0) {
          const inList = topNames.map((n) => `"${String(n).replace(/"/g, '\\"')}"`).join(',');
          const catRes = await fetch(
            `${supabaseUrl}/rest/v1/fragrances?select=id,name,brand,community_price,lowest_decant_price,rating_value,dna_inspiration&or=(in_seller_stock.eq.true,has_decants.eq.true)&name=in.(${encodeURIComponent(inList)})&limit=60`,
            { headers }
          );
          if (catRes.ok) {
            const rows = await catRes.json();
            const byName = new Map((rows || []).map((r) => [String(r.name || '').toLowerCase(), r]));
            items = topNames.map((n) => byName.get(String(n).toLowerCase())).filter(Boolean);
          }
        }

        if (items.length === 0) {
          const fallbackQuery = 'select=id,name,brand,community_price,lowest_decant_price,rating_value,dna_inspiration&or=(in_seller_stock.eq.true,has_decants.eq.true)&community_price=gt.0&rating_value=gte.4.1&order=rating_count.desc.nullslast&limit=40';
          const res = await fetch(`${supabaseUrl}/rest/v1/fragrances?${fallbackQuery}`, { headers });
          if (res.ok) items = await res.json();
        }
      }
    } catch (err) {
      console.warn('[Guide] fetch error:', err.message);
    }
  }

  const vettedSellers = [
    { name: 'ScentVerse', owner: 'Harkirat Singh', status: 'Legit & Trusted', summary: 'Competitive pricing on partials, designer & ME bottles; secure packing & prompt replies.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1oovvmj/seller_review_scentverse_aka_harkirat_singh/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xvcd3k/appreciation_post_scentverse/' },
    { name: 'Sovereign Scents', owner: 'Himanshu', status: 'Legit & Popular', summary: 'Go-to for ME/designer decants; praised for premium decant bottles & fast shipping.', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1ym4v62/has_anyone_tried_sovereign_scents/' },
    { name: 'FragFever', owner: 'Saurabh Ramola', status: 'Legit & Trusted', summary: 'Competitive prices, fast WhatsApp replies, heavy bubble-wrap, 2–5 day delivery.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1qckm9s/seller_appreciation_post_frag_feversaurabh_ramola/' },
    { name: 'Apex Aroma', owner: 'Mohammed Arsalan', status: 'Legit & Reputable', summary: 'Regular Seller Appreciation shoutouts on Reddit; popular for decant sales.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1o3pd1w/seller_appreciation_apex_aroma/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1s3zjw0/seller_appreciation_post_apex_aroma_mohammed/' },
    { name: 'Aromatic Rabbit', owner: 'Bhupi', status: 'Legit & Well-Liked', summary: 'Neat decant bottles, communicative service & repeat buyer vouches.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1v3fpje/appreciation_post_for_aromatic_rabbit/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1u6n8f5/introduction_post_aromatic_rabbit/' },
    { name: 'Enigma Perfumes', owner: 'Ishan', status: 'Legit', summary: 'Known for BNIB designer, niche, ME & partial deals with smooth transactions.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vrkh01/vouch_post_enigma_perfumes/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vbn2im/enigma_perfumes_introduction_post/' },
    { name: 'Second Theory', owner: 'Pranav Sharma', status: 'Legit', summary: 'Authentic bottles & decants; knowledgeable fraghead with 2–3 day shipping.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xxlei1/seller_appreciation_the_second_theory/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1tjgsym/seller_appreciation_second_theory_pranav/' },
    { name: 'Well Scented', owner: 'Gur Updesh', status: 'Legit & Established', summary: 'Long-standing staple seller on r/DesiFragranceAddicts for bottles & decants.', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/yhacid/new_decants_from_gur_updesh_well_scented/' },
    { name: 'IRAM Perfume', owner: 'Mohd Shabahat (iramperfume.in)', status: 'Legit', summary: 'Verified authentic decant juices confirmed by Reddit buyers.', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1yned3s/my_decants_are_here_ordered_9_of_them/' },
    { name: 'GRYV Scents', owner: 'Arun (Hyderabad)', status: 'Legit', summary: 'Independent Hyderabad-based community decanter offering 3–10ml splits.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xw3flp/gryv_scents_150_genuine_decants_310ml_designer/' },
    { name: 'RP Decants', owner: 'Ravi Patel', status: 'Legit', summary: 'Budget-friendly, unadulterated decant splits for testing before full bottles.', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1l326bp/decants_review_from_a_novice_fraghead/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1orxycw/rp_decants_great_quality_affordable_pricing_with/' },
    { name: 'BWF Decants (Blue Wings)', owner: 'Kumar Gaurav', status: 'Legit & Transparent', summary: 'Designer, ME & Scentedelic decants (5–35ml); sends uncut decanting videos with buyer name/date.', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1wasjpj/seller_appreciation_blue_wings_fd/', url2: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vov5k8/blue_wings_fragrances_decants_appreciation_post/' }
  ];

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: meta.h1,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `${meta.intro} All indexed sellers are vetted against r/DesiFragranceAddicts and r/IndiaFragMarketplace legitimacy threads.`,
        },
      },
      {
        '@type': 'Question',
        name: 'Are FragSeeker community perfume sellers legit?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: `Yes. FragSeeker only indexes verified Indian community sellers with documented positive feedback on r/DesiFragranceAddicts and r/IndiaFragMarketplace, including ${vettedSellers.map(s => `${s.name} (${s.owner})`).join(', ')}. Buyers should always record an uncut unboxing video upon delivery.`,
        },
      },
    ],
  };

  const rowsHtml = (Array.isArray(items) ? items : []).map((f) => {
    const rating = f.rating_value ? `${Number(f.rating_value).toFixed(2)}★` : '—';
    const bottleStr = f.community_price > 0 ? `Bottle ₹${Number(f.community_price).toLocaleString()}` : '';
    const decantStr = f.lowest_decant_price > 0 ? `Decant from ₹${f.lowest_decant_price}` : '';
    const price = slug === 'best-decants-under-250-india'
      ? (decantStr || bottleStr)
      : ([bottleStr, decantStr].filter(Boolean).join(' · ') || 'Check live price');
    return `<li><a href="/p/${encodeURIComponent(f.id)}"><strong>${esc(f.name)}</strong></a>${f.brand ? ` (${esc(f.brand)})` : ''} — ${esc(price)} · ${rating}${f.dna_inspiration ? ` · <em>${esc(f.dna_inspiration)}</em>` : ''}</li>`;
  }).join('\n');

  const canonicalSlug = slug === 'trusted-indian-decant-sellers' ? 'trusted-indian-perfume-sellers' : slug;
  const isTrustedSellersGuide = slug === 'trusted-indian-perfume-sellers' || slug === 'trusted-indian-decant-sellers';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}" />
  <link rel="canonical" href="https://www.fragseeker.com/guides/${esc(canonicalSlug)}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${esc(meta.title)}" />
  <meta property="og:description" content="${esc(meta.description)}" />
  <meta property="og:image" content="https://www.fragseeker.com/icon-512.png" />
  <script type="application/ld+json">${JSON.stringify(faqLd)}</script>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#0f172a;">
  <nav style="font-size:14px;margin-bottom:1rem;"><a href="/">← FragSeeker India</a> · <a href="/guides/trusted-indian-perfume-sellers">Trusted Sellers</a> · <a href="/guides/best-decants-under-250-india">Decants Under ₹250</a> · <a href="/guides/best-clones-under-3000-india">Clones Under ₹3,000</a></nav>
  <h1>${esc(meta.h1)}</h1>
  <p>${esc(meta.intro)}</p>
  ${isTrustedSellersGuide ? `<h2>Reddit-Vetted Community Sellers (r/DesiFragranceAddicts &amp; r/IndiaFragMarketplace)</h2><p><strong>Safety Rule:</strong> Always record a continuous, uncut unboxing video upon delivery for transit leakage or damage claims.</p><ul>${vettedSellers.map(s => `<li><strong>${esc(s.name)}</strong> (${esc(s.owner)}) — <strong>${esc(s.status)}</strong>: ${esc(s.summary)} <a href="${esc(s.url)}" rel="noopener noreferrer">Reddit Review Thread →</a>${s.url2 ? ` · <a href="${esc(s.url2)}" rel="noopener noreferrer">Additional Thread →</a>` : ''}</li>`).join('')}</ul>` : ''}
  <h2>${isTrustedSellersGuide || slug === 'top-trending-perfumes-india' ? 'Top 40 Most-Searched In-Stock Picks (Live INR)' : 'Live In-Stock Picks (INR)'}</h2>
  <ol>${rowsHtml || '<li>Browse live inventory on <a href="/">FragSeeker</a>.</li>'}</ol>
  <p style="margin-top:1.5rem;"><a href="/" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#fff;text-decoration:none;border-radius:10px;font-weight:600;">Open Live FragSeeker Price Engine →</a></p>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=43200',
    },
  });
}
