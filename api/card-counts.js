// OhmZone 批量计数端点：73 卡一次请求，桥接 Abacus
// 边缘缓存 60s + SWR 120s（2026-12-26 浏览延迟 B）
// 2026-12-27 修复 views 全 0：73 slug×3=219 个上游 get 以 30 并发
// 打出会触发 Abacus 限流，整批返回 null，前端只能显示 0/爱心下限 1
// （实测 5 slug 正常、10 slug 半 null、20+ 全 null）。改为 4 worker
// （峰值 12 并发）+ 429/5xx/网络错误退避重试 3 次。
const NS = 'ohmzone-space';
const API = 'https://abacus.jasoncameron.dev';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(key) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(`${API}/get/${NS}/${key}`);
      if (r.status === 404) return 0;
      if (r.ok) {
        const j = await r.json();
        return typeof j.value === 'number' ? j.value : null;
      }
      if (r.status !== 429 && r.status < 500) return null;
    } catch { /* 网络错误重试 */ }
    if (attempt < 3) await sleep(250 * (attempt + 1) + Math.random() * 150);
  }
  return null;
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
  await Promise.all(Array.from({ length: Math.min(4, slugs.length || 1) }, worker));
  // 整批未知时不进边缘缓存，避免把 null 钉住 60s
  const anyKnown = Object.values(out).some((d) => d.views !== null || d.likes !== null);
  res.setHeader('Cache-Control', anyKnown
    ? 'public, s-maxage=60, stale-while-revalidate=120' : 'no-store');
  res.status(200).json(out);
}
