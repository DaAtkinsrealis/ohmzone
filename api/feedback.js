// OhmZone 报告问题反馈接收（T5，2026-12-29）：POST /api/feedback
// 写入 Supabase oz_feedback 表（后台不公开：无 GET、service role 仅服务端）。
// 建表 SQL（推送前在 Supabase 执行一次，RLS 开且不建公开策略）：
//   create table if not exists public.oz_feedback (
//     id bigint generated always as identity primary key,
//     created_at timestamptz not null default now(),
//     page text not null, lang text not null, type text not null,
//     message text not null, email text);
//   alter table public.oz_feedback enable row level security;
// env 缺失/表未建时返回 502，前端表单内提示失败，计算器不受影响。
const TYPES = ['wrong-result', 'typo', 'missing', 'other'];
const LANGS = ['en', 'fr', 'zh', 'es'];

function sbHeaders(key, extra) {
  const h = { apikey: key, ...(extra || {}) };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'POST') { res.status(405).json({ ok: false }); return; }
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object') { res.status(400).json({ ok: false }); return; }
  // 蜜罐：机器人填了隐藏字段，假装成功不入库
  if (String(body.website || '').trim()) { res.status(200).json({ ok: true }); return; }
  const page = String(body.page || '').slice(0, 200);
  const lang = String(body.lang || '');
  const type = String(body.type || '');
  const message = String(body.message || '').trim();
  const email = String(body.email || '').trim().slice(0, 200);
  if (!/^\/[A-Za-z0-9/_.\-]*$/.test(page) || !LANGS.includes(lang)
      || !TYPES.includes(type) || message.length < 10 || message.length > 2000
      || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    res.status(400).json({ ok: false });
    return;
  }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { res.status(502).json({ ok: false, error: 'not-configured' }); return; }
  try {
    const r = await fetch(`${url}/rest/v1/oz_feedback`, {
      method: 'POST',
      headers: sbHeaders(key, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify({ page, lang, type, message, email: email || null }),
    });
    if (!r.ok) {
      console.error('oz_feedback insert failed', r.status, await r.text().catch(() => ''));
      res.status(502).json({ ok: false, error: 'insert' });
      return;
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('oz_feedback insert error', String(e));
    res.status(502).json({ ok: false, error: 'insert' });
  }
}
