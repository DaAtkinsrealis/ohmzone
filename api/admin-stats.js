// Admin-only traffic stats. Password + Vercel token live in Vercel env vars:
//   ADMIN_STATS_PASSWORD  (admin page password)
//   VERCEL_TOKEN          (Vercel access token, narrowest scope)
//   VERCEL_TEAM_ID        (team id, optional for team/project tokens)
//   VERCEL_PROJECT_ID     (project id or project name)
const crypto = require('crypto');

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function vercelQuery(path, params) {
  const url = new URL('https://api.vercel.com/v1/query/web-analytics/' + path);
  url.searchParams.set('projectId', process.env.VERCEL_PROJECT_ID);
  if (process.env.VERCEL_TEAM_ID) url.searchParams.set('teamId', process.env.VERCEL_TEAM_ID);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + process.env.VERCEL_TOKEN } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Vercel API ' + r.status + ': ' + JSON.stringify(body).slice(0, 300));
  return body.data;
}

function isoDaysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // CORS: allow zihanlearn admin dashboard to pull stats (password still required)
  const origin = req.headers && req.headers.origin;
  if (origin === 'https://zihanlearn.com' || origin === 'https://www.zihanlearn.com') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const missing = ['ADMIN_STATS_PASSWORD', 'VERCEL_TOKEN', 'VERCEL_PROJECT_ID']
    .filter((k) => !process.env[k]);
  if (missing.length) {
    return res.status(503).json({ error: '未配置环境变量: ' + missing.join(', ') + '（在 Vercel 项目 Settings → Environment Variables 添加后重新部署）' });
  }

  let password = '';
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    password = body.password || '';
  } catch (e) { /* ignore */ }
  if (!safeEqual(password, process.env.ADMIN_STATS_PASSWORD)) {
    return res.status(401).json({ error: '密码不正确' });
  }

  const today = isoDaysAgo(0);
  const agg = (by, since, limit) =>
    vercelQuery('visits/aggregate', { by, since, until: today, limit: String(limit || 10) });

  try {
    const [total30, total7, daily, pages, referrers, countries, devices] = await Promise.all([
      vercelQuery('visits/count', { since: isoDaysAgo(30), until: today }).catch(() => null),
      vercelQuery('visits/count', { since: isoDaysAgo(7), until: today }).catch(() => null),
      agg('day', isoDaysAgo(30), 100),
      agg('requestPath', isoDaysAgo(30), 10),
      agg('referrerHostname', isoDaysAgo(30), 10).catch(() => []),
      agg('country', isoDaysAgo(30), 10).catch(() => []),
      agg('deviceType', isoDaysAgo(30), 10).catch(() => []),
    ]);
    const sum = (rows) => (rows || []).reduce(
      (a, r) => ({ pageviews: a.pageviews + (r.pageviews || 0), visitors: a.visitors + (r.visitors || 0) }),
      { pageviews: 0, visitors: 0 });
    return res.status(200).json({
      generatedAt: new Date().toISOString(),
      note: 'Hobby 计划数据窗口约 1 个月；访客为 Vercel 每日哈希估算。',
      last30: total30 || sum(daily),
      last7: total7 || sum((daily || []).slice(-7)),
      daily: daily || [],
      topPages: pages || [],
      referrers: referrers || [],
      countries: countries || [],
      devices: devices || [],
    });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
};
