// OhmZone Edge Middleware: DISABLED 2026-12-24 emergency rollback.
// The injection version copied origin headers (incl. content-encoding: gzip)
// onto a decompressed text body, so browsers failed to decode every .html
// calculator page (blank). Re-enable only after production smoke test:
// home + sampled calculator pages render, no fatal JS errors, and the
// response headers are rebuilt (delete content-encoding/etag/content-length).
export const config = { matcher: ['/__oz_middleware_disabled__'] };
export default function middleware() { return; }
