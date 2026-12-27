// OhmZone 计数写入代理（2026-12-26）：浏览器直连 abacus.jasoncameron.dev
// 会被部分桌面浏览器/网络的跟踪防护挡掉（汪达电脑无痕亦然，爱心回滚不变红）。
// 改同源 POST /api/hit，服务端转发 Abacus hit。
// 2026-12-26 浏览延迟 A：回传 Abacus 新值 value，工具页据此校准本地缓存
// （oz-card-counts），回主页首帧即新值。点赞另回传 net（likes-unlikes）：
// value 只是 likes/unlikes 单边原始计数，不能直接当净赞校准 dataset.net。
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
async function getValue(key) {
  try {
    const r = await fetch(`${API}/get/${NS}/${key}`);
    if (r.status === 404) return 0;
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j.value === 'number' ? j.value : null;
  } catch { return null; }
}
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
    let value = null;
    try {
      const j = await r.json();
      if (typeof j.value === 'number') value = j.value;
    } catch { /* 上游无 JSON 体时只回 ok，前端保留乐观值 */ }
    const out = { ok: true };
    if (value !== null) out.value = value;
    if (kind === 'likes' || kind === 'unlikes') {
      // 校准净赞需另一边计数；取不到就不带 net，前端保留乐观 UI 不回滚
      const other = await getValue(`${slug}--${kind === 'likes' ? 'unlikes' : 'likes'}`);
      if (value !== null && other !== null) {
        out.net = Math.max(0, kind === 'likes' ? value - other : other - value);
      }
    }
    res.status(200).json(out);
  } catch { res.status(502).json({ ok: false }); }
}
