// 商品連結貼到 IG / LINE / FB 時，顯示商品照片、名稱和價格的預覽卡

// 新版 publishable key 不是 JWT，不能放在 Authorization；舊版 anon key 兩個都放
const sbHeaders = (env) => (String(env.SUPABASE_ANON_KEY || '').startsWith('eyJ')
  ? { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` }
  : { apikey: env.SUPABASE_ANON_KEY });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const isProduct = url.pathname === '/product' || url.pathname === '/product.html';
  const id = url.searchParams.get('id');
  const res = await next();
  // 首頁的預覽圖要用完整網址
  if (url.pathname === '/' || url.pathname === '/index.html') {
    return new HTMLRewriter()
      .on('meta[property="og:image"]', { element(el) { el.setAttribute('content', `${url.origin}/assets/og.png`); } })
      .transform(res);
  }
  if (!isProduct || !id || !env.SUPABASE_URL || !/^[0-9a-f-]{36}$/i.test(id)) return res;
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;

  let p = null;
  let store = '雙星 Vintage & OUTLET';
  try {
    const h = sbHeaders(env);
    const [pr, sr] = await Promise.all([
      fetch(`${env.SUPABASE_URL}/rest/v1/products?id=eq.${id}&select=title,price,status,images,type,size,condition`, { headers: h }),
      fetch(`${env.SUPABASE_URL}/rest/v1/settings?id=eq.1&select=store_name`, { headers: h }),
    ]);
    p = (await pr.json())?.[0] || null;
    store = (await sr.json())?.[0]?.store_name || store;
  } catch {
    return res;
  }
  if (!p) return res;

  const price = p.price != null ? `NT$${Number(p.price).toLocaleString('en-US')}` : '';
  const title = `${p.title}${price ? ' ' + price : ''}${p.status === 'sold' ? '（已售出）' : ''}`;
  const desc = [p.type, p.size ? `尺寸 ${p.size}` : '', p.condition].filter(Boolean).join(' ・ ') + `｜${store}`;
  const img = p.images?.[0] || `${url.origin}/assets/logo.png`;
  const tags = `
    <meta property="og:type" content="product">
    <meta property="og:site_name" content="${esc(store)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:image" content="${esc(img)}">
    <meta property="og:url" content="${esc(url.href)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="description" content="${esc(desc)}">`;

  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(`${title}｜${store}`); } })
    .on('head', { element(el) { el.append(tags, { html: true }); } })
    .transform(res);
}
