// OhmZone 批量计数：Supabase 一次查询（2026-12-27 迁自 Abacus）
// env: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY（仅服务端）。
// env 缺失/查询失败时回退 Abacus 低并发分批，保证不断站。
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
// sb_secret_/sb_publishable_ 非 JWT，只放 apikey；旧 eyJ JWT 才带 Authorization。
function sbHeaders(key) {
  const h = { apikey: key };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(key) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(`${API}/get/${NS}/${key}`);
      if (r.status === 404) return 0;
      if (r.ok) { const j = await r.json(); return typeof j.value === 'number' ? j.value : null; }
      if (r.status !== 429 && r.status < 500) return null;
    } catch {}
    if (attempt < 1) await sleep(400 + Math.random() * 300);
  }
  return null;
}
async function fromSupabase(slugs) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const q = `${url}/rest/v1/oz_counts?select=slug,likes,unlikes,views&slug=in.(${slugs.map(encodeURIComponent).join(',')})`;
  const r = await fetch(q, { headers: sbHeaders(key) });
  if (!r.ok) return null;
  const rows = await r.json();
  const by = Object.fromEntries(rows.map((x) => [x.slug, x]));
  const out = {};
  for (const s of slugs) {
    const row = by[s];
    out[s] = row
      ? { likes: Math.max(0, Number(row.likes) - Number(row.unlikes)), views: Number(row.views) }
      : { likes: 0, views: 0 };
  }
  return out;
}
export default async function handler(req, res) {
  const slugs = String(req.query.slugs || '').split(',').filter(Boolean)
    .filter((s) => /^[a-z0-9][a-z0-9_-]{0,80}$/.test(s)).slice(0, 120);
  let out = null;
  try { out = await fromSupabase(slugs); } catch { out = null; }
  if (!out) {
    out = {}; let i = 0;
    async function worker() {
      while (i < slugs.length) {
        const slug = slugs[i++];
        const [likes, unlikes, views] = await Promise.all([
          get(`${slug}--likes`), get(`${slug}--unlikes`), get(`${slug}--views`)]);
        out[slug] = { likes: (likes === null || unlikes === null) ? null : Math.max(0, likes - unlikes), views };
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, slugs.length || 1) }, worker));
  }
  const anyKnown = Object.values(out).some((d) => d.views !== null || d.likes !== null);
  res.setHeader('Cache-Control', 'no-store'); // 2026-12-27 边缘缓存旧响应致占位值,Supabase 查询便宜不缓存
  res.status(200).json(out);
}
