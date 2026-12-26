// OhmZone 计数写入代理（2026-12-26）：浏览器直连 abacus.jasoncameron.dev
// 会被部分桌面浏览器/网络的跟踪防护挡掉（汪达电脑无痕亦然，爱心回滚不变红）。
// 改同源 POST /api/hit，服务端转发 Abacus hit。
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok: false }); return; }
  const slug = String((req.query && req.query.slug) || '');
  const kind = String((req.query && req.query.kind) || '');
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/.test(slug) ||
      !['likes', 'unlikes', 'views'].includes(kind)) {
    res.status(400).json({ ok: false }); return;
  }
  try {
    const r = await fetch(`${API}/hit/${NS}/${slug}--${kind}`);
    if (!r.ok && r.status !== 404) { res.status(502).json({ ok: false }); return; }
    res.status(200).json({ ok: true });
  } catch { res.status(502).json({ ok: false }); }
}
