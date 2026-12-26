// OhmZone 批量计数端点：73 卡一次请求，桥接 Abacus，边缘缓存 5 分钟
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
async function get(key) {
  try {
    const r = await fetch(`${API}/get/${NS}/${key}`);
    if (r.status === 404) return 0;
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j.value === 'number' ? j.value : null;
  } catch { return null; }
}
export default async function handler(req, res) {
  const slugs = String(req.query.slugs || '').split(',').filter(Boolean).slice(0, 120);
  const out = {};
  let i = 0;
  async function worker() {
    while (i < slugs.length) {
      const slug = slugs[i++];
      const [likes, unlikes, views] = await Promise.all([
        get(`${slug}--likes`), get(`${slug}--unlikes`), get(`${slug}--views`)]);
      out[slug] = {
        likes: (likes === null || unlikes === null) ? null : Math.max(0, likes - unlikes),
        views,
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(10, slugs.length || 1) }, worker));
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).json(out);
}
