// OhmZone Edge Middleware: inject like/view capsule loader into calculator
// pages that do not already carry it inline (large pages exceed the GitHub
// push snapshot limit, so they receive the component at the edge instead).
export const config = { matcher: ['/((?!api/|_vercel/|.*\\.(?:js|css|png|jpg|jpeg|gif|svg|ico|json|xml|txt|webmanifest)$).*)'] };

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!url.pathname.endsWith('.html')) return;
  const slug = url.pathname.split('/').pop().replace(/\.html$/, '');
  if (slug === 'index' || slug.startsWith('category-') ||
      ['about','contact','privacy','terms','credibility','admin-stats','404'].includes(slug)) return;
  const res = await fetch(request);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('text/html')) return res;
  let html = await res.text();
  if (html.includes('oz-lv-like') || html.includes('/oz-lv.js')) {
    return new Response(html, { status: res.status, headers: res.headers });
  }
  html = html.replace('</body>', '<script src="/oz-lv.js" defer></script></body>');
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  return new Response(html, { status: res.status, headers });
}
