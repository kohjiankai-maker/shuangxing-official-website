// 把 Cloudflare 環境變數裡的 Supabase 公開設定交給網頁（anon key 本來就是公開用的）
export function onRequestGet({ env }) {
  return Response.json(
    { supabaseUrl: env.SUPABASE_URL || '', supabaseAnonKey: env.SUPABASE_ANON_KEY || '' },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
