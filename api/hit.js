// OhmZone 计数写入：Supabase RPC 原子 increment（2026-12-27）
// env 缺失/失败回退 Abacus。接口形状不变 {ok,value,net}。
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
// sb_secret_/sb_publishable_ 非 JWT，只放 apikey；旧 eyJ JWT 才带 Authorization
// （Supabase 官方 migrating-to-new-api-keys：secret key 放 Bearer 会被当 JWT 拒绝）。
function sbHeaders(key, extra) {
  const h = { apikey: key, ...(extra || {}) };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}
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
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/.test(slug) || !['likes', 'unlikes', 'views'].includes(kind)) {
    res.status(400).json({ ok: false }); return;
  }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/oz_increment`, {
        method: 'POST',
        headers: sbHeaders(key, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ p_slug: slug, p_kind: kind }),
      });
      if (r.ok) {
        const rows = await r.json();
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (row) {
          res.status(200).json({ ok: true, value: Number(row[kind]),
            net: Math.max(0, Number(row.likes) - Number(row.unlikes)) });
          return;
        }
      }
      // 2026-12-27: env 已配置时 RPC 失败绝不静默回退 Abacus——读端
      // card-counts 读 Supabase，写旧库=计数永远不显示（SLC loop 事故）。
      // 返回 502，前端会清 session 去重、下次打开重试。
      console.error('oz_increment failed', r.status, await r.text().catch(() => ''));
      res.status(502).json({ ok: false, error: 'rpc' });
      return;
    } catch (e) {
      console.error('oz_increment error', String(e));
      res.status(502).json({ ok: false, error: 'rpc' });
      return;
    }
  }
  try {
    const r = await fetch(`${API}/hit/${NS}/${slug}--${kind}`);
    if (!r.ok && r.status !== 404) { res.status(502).json({ ok: false }); return; }
    let value = null;
    try { const j = await r.json(); if (typeof j.value === 'number') value = j.value; } catch {}
    const out = { ok: true };
    if (value !== null) out.value = value;
    if (kind === 'likes' || kind === 'unlikes') {
      const other = await getValue(`${slug}--${kind === 'likes' ? 'unlikes' : 'likes'}`);
      if (value !== null && other !== null) out.net = Math.max(0, kind === 'likes' ? value - other : other - value);
    }
    res.status(200).json(out);
  } catch { res.status(502).json({ ok: false }); }
}
