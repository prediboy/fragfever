export const config = {
  runtime: 'edge',
};

const PAGES = {
  about: {
    title: 'About FragSeeker — India Community Fragrance Price Engine',
    h1: 'About FragSeeker',
    body: `<p>FragSeeker (www.fragseeker.com) is India's real-time community fragrance and decant price comparison platform. We aggregate live BNIB full bottle, tester, partial, and 2ml–30ml decant listings across 12 verified Indian community sellers including ScentVerse, Enigma Perfumes, Sovereign Scents, Aromatic Rabbit, FragFever, Second Theory, Apex Aroma, RP Decants, GRYV Scents, Well Scented, and IRAM Perfume.</p>
<p>Every fragrance in our catalog is enriched with verified Fragrantica ratings, main accords, top/middle/base notes, longevity, and per-ml decant rate arbitrage so Indian fragrance enthusiasts can discover authentic scents and fair prices without manual spreadsheet hunting.</p>
<p>Our mission is complete price transparency for the Indian fragrance community, highlighting verified price drops, new arrivals, and underrated community gems.</p>`,
  },
  contact: {
    title: 'Contact FragSeeker — Support & Seller Onboarding',
    h1: 'Contact FragSeeker',
    body: `<p>Have questions about FragSeeker, want to report a listing discrepancy, or are you a verified Indian community perfume seller looking to be indexed?</p>
<ul>
  <li><strong>General &amp; Seller Support:</strong> <a href="mailto:prediboy@gmail.com">prediboy@gmail.com</a></li>
  <li><strong>Location:</strong> Mumbai, Maharashtra, India</li>
  <li><strong>Website:</strong> <a href="https://www.fragseeker.com/">https://www.fragseeker.com/</a></li>
</ul>
<p>We review seller onboarding requests and catalog corrections daily. Note that FragSeeker is a price discovery and comparison index — purchases are fulfilled directly by the respective verified community sellers.</p>`,
  },
  privacy: {
    title: 'Privacy Policy — FragSeeker',
    h1: 'Privacy Policy',
    body: `<p>FragSeeker respects visitor privacy and collects only minimal, anonymous usage telemetry (such as search queries, filter selections, and outbound card clicks using an anonymous browser session identifier) to improve fragrance matching and show aggregate market demand trends.</p>
<p>We do not sell personal data, do not require user accounts or passwords to browse prices, and do not process payments on fragseeker.com. Outbound inquiries connect directly to community sellers.</p>
<p>For privacy inquiries or data removal requests, contact <a href="mailto:prediboy@gmail.com">prediboy@gmail.com</a>.</p>`,
  },
  developers: {
    title: 'FragSeeker Developer & AI Agent API Documentation',
    h1: 'FragSeeker Public API & Agent Documentation',
    body: `<p>FragSeeker provides a free, read-only public REST endpoint and OpenAPI 3.1 specification for querying live Indian perfume bottle and decant prices in INR.</p>
<h2>Endpoints</h2>
<ul>
  <li><strong>OpenAPI 3.1 Spec:</strong> <a href="/openapi.json">https://www.fragseeker.com/openapi.json</a></li>
  <li><strong>Search Prices:</strong> <code>GET https://www.fragseeker.com/api/public-search?q=hawas&amp;max_price=3000&amp;format=all</code></li>
  <li><strong>Product Page (HTML or Markdown via Accept: text/markdown):</strong> <code>GET https://www.fragseeker.com/p/{slug}</code></li>
  <li><strong>LLMs Directory:</strong> <a href="/llms.txt">https://www.fragseeker.com/llms.txt</a></li>
</ul>
<h2>Example Request</h2>
<pre style="background:#f1f5f9;padding:12px;border-radius:8px;overflow:auto;">curl "https://www.fragseeker.com/api/public-search?q=hawas"</pre>
<h2>Versioning, Rate Limits &amp; Deprecation Policy</h2>
<p>Current API version is <strong>v1.0.0</strong> (returned in the <code>X-API-Version</code> header). Breaking changes will be introduced under a new versioned path (<code>/api/v2/...</code>) with at least 90 days notice via <code>Deprecation</code> and <code>Sunset</code> headers. Standard rate limit is 60 requests/minute per IP (see <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code>, <code>X-RateLimit-Reset</code>).</p>
<p>Responses are cached at the edge and return structured JSON with <code>bottle_price_inr</code>, <code>lowest_decant_price_inr</code>, <code>rating</code>, and <code>seller_count</code>.</p>`,
  },
};

export default function handler(req) {
  const { searchParams } = new URL(req.url);
  const pageKey = (searchParams.get('page') || '').trim().toLowerCase();
  const page = PAGES[pageKey];

  if (!page) {
    return new Response('Not Found', { status: 404 });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${page.title}</title>
  <link rel="canonical" href="https://www.fragseeker.com/${pageKey}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${page.title}" />
  <meta property="og:image" content="https://www.fragseeker.com/icon-512.png" />
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.65;color:#0f172a;">
  <nav style="font-size:14px;margin-bottom:1.25rem;"><a href="/">← FragSeeker Home</a> · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a> · <a href="/developers">API Docs</a></nav>
  <h1>${page.h1}</h1>
  ${page.body}
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
