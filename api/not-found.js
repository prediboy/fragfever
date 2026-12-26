export const config = {
  runtime: 'edge',
};

export default function handler(req) {
  const { pathname } = new URL(req.url);
  if (pathname === '/googlec72f36f4414d573f.html') {
    return new Response('google-site-verification: googlec72f36f4414d573f.html\n', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
  const accept = (req.headers.get('accept') || '').toLowerCase();

  if (accept.includes('text/markdown')) {
    const md = `# 404 — Page Not Found

The path \`${pathname}\` does not exist on FragSeeker.

- Browse live prices: https://www.fragseeker.com/
- Public Search API docs: https://www.fragseeker.com/developers
- OpenAPI spec: https://www.fragseeker.com/openapi.json
- Sitemap: https://www.fragseeker.com/sitemap.xml
- LLMs guide: https://www.fragseeker.com/llms.txt
`;
    return new Response(md, {
      status: 404,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Vary': 'Accept',
      },
    });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>404 Not Found — FragSeeker</title></head>
<body style="font-family:system-ui,sans-serif;max-width:680px;margin:3rem auto;padding:0 1rem;line-height:1.6;">
  <h1>404 — Page Not Found</h1>
  <p>The requested resource does not exist on FragSeeker.</p>
  <p><a href="/">FragSeeker Home</a> · <a href="/developers">API Docs</a> · <a href="/sitemap.xml">Sitemap</a> · <a href="/llms.txt">llms.txt</a></p>
</body>
</html>`;

  return new Response(html, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Vary': 'Accept',
    },
  });
}
