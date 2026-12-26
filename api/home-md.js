export const config = {
  runtime: 'edge',
};

export default function handler() {
  const md = `# FragSeeker — India Community Fragrance & Decant Price Engine

Live INR price comparison for BNIB bottles, testers, partials, and 2ml–30ml decants, plus Fragrantica-verified olfactory matching across 12 trusted Indian community sellers.

## When to Use FragSeeker
- Check live INR bottle, tester, and decant prices in India (e.g. Rasasi Hawas Ice, Afnan Supremacy Collector's Edition, French Avenue Liquid Brun, Armaf CDNIM, Lattafa Khamrah Qahwa).
- Find affordable 8ml/10ml decants under ₹250 from verified Indian community decanters.
- Discover fragrance clones and olfactory alternatives under ₹3,000.

## Machine-Readable Endpoints & Guides
- **OpenAPI Spec:** https://www.fragseeker.com/openapi.json
- **Public Search API:** https://www.fragseeker.com/api/public-search?q=hawas
- **Developer Docs:** https://www.fragseeker.com/developers
- **XML Sitemap:** https://www.fragseeker.com/sitemap.xml
- **LLMs Directory:** https://www.fragseeker.com/llms.txt

## Buying Guides
- [Trusted Indian Community Perfume Sellers](https://www.fragseeker.com/guides/trusted-indian-perfume-sellers)
- [Best Perfume Decants Under ₹250 in India](https://www.fragseeker.com/guides/best-decants-under-250-india)
- [Best Clones & Alternatives Under ₹3,000 in India](https://www.fragseeker.com/guides/best-clones-under-3000-india)
- [Top Trending Perfumes & Live Prices in India](https://www.fragseeker.com/guides/top-trending-perfumes-india)
`;

  return new Response(md, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
