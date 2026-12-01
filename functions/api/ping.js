// 讓 Supabase 免費專案保持「有在使用」，避免一週沒人逛就被暫停

// 新版 publishable key 不是 JWT，不能放在 Authorization；舊版 anon key 兩個都放
const sbHeaders = (env) => (String(env.SUPABASE_ANON_KEY || '').startsWith('eyJ')
  ? { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` }
  : { apikey: env.SUPABASE_ANON_KEY });
export async function onRequestGet({ env }) {
  if (!env.SUPABASE_URL) return Response.json({ ok: false });
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/settings?id=eq.1&select=id`, {
    headers: sbHeaders(env),
  });
  return Response.json({ ok: res.ok }, { headers: { 'Cache-Control': 'no-store' } });
}
