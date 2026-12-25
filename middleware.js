// OhmZone Edge Middleware:
// 1) Inject /oz-fix.js into every HTML page (readability patch: e.g. split
//    fragment merge + left-align; see oz-fix.js). One-file fix instead of
//    republishing all 532 pages for an inline-script change.
// 2) Inject like/view capsule loader into calculator pages that do not
//    already carry it inline (large pages exceed the GitHub push snapshot
//    limit, so they receive the component at the edge instead).
export const config = { matcher: ['/((?!api/|_vercel/|.*\\.(?:js|css|png|jpg|jpeg|gif|svg|ico|json|xml|txt|webmanifest)$).*)'] };

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!url.pathname.endsWith('.html')) return;
  const res = await fetch(request);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('text/html')) return res;
  let html = await res.text();
  let changed = false;
  if (!html.includes('/oz-fix.js')) {
    html = html.replace('</body>', '<script src="/oz-fix.js" defer></script></body>');
    changed = true;
  }
  const slug = url.pathname.split('/').pop().replace(/\.html$/, '');
  const isCalculator = slug !== 'index' && !slug.startsWith('category-') &&
    !['about', 'contact', 'privacy', 'terms', 'credibility', 'admin-stats', '404'].includes(slug);
  if (isCalculator && !html.includes('oz-lv-like') && !html.includes('/oz-lv.js')) {
    html = html.replace('</body>', '<script src="/oz-lv.js" defer></script></body>');
    changed = true;
  }
  if (!changed) return new Response(html, { status: res.status, headers: res.headers });
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  return new Response(html, { status: res.status, headers });
}
