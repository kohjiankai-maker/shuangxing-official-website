// 共用：連到 Supabase；本機沒有設定時自動用示範資料
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { garmentSVG } from './garments.js';

export const TYPES = ['二手', '過季新品'];
export const CATEGORIES = ['外套', '上衣', '褲裙', '鞋', '包與配件', '其他'];
export const PUBLIC_COLS = 'id,no,title,type,category,price,original_price,size,measurements,condition,material,description,images,cutout,badge,status,featured,created_at';
export const STATUS = { available: '販售中', reserved: '保留中', sold: '已售出', hidden: '隱藏' };

const DEFAULT_SETTINGS = {
  store_name: '雙星 Vintage & OUTLET',
  logo_url: null,
  logo_invert: false,
  marquee: ['每週五更新商品', '滿 NT$2,000 免運'],
  ig_url: 'https://instagram.com/',
  line_url: '',
  tawk_src: '',
  accent: '#A51C24',
  nav_name: '雙星',
};

let clientPromise;
export function getClient() {
  clientPromise ??= (async () => {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) return null;
      const cfg = await res.json();
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return null;
      return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    } catch {
      return null;
    }
  })();
  return clientPromise;
}

export async function isDemo() {
  return !(await getClient());
}

export async function loadSettings() {
  const sb = await getClient();
  if (!sb) return { ...DEFAULT_SETTINGS };
  const { data } = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...(data || {}) };
}

export async function loadProducts({ includeHidden = false } = {}) {
  const sb = await getClient();
  if (!sb) return demoProducts();
  let q = sb.from('products').select(includeHidden ? '*' : PUBLIC_COLS).order('featured', { ascending: false }).order('created_at', { ascending: false });
  if (!includeHidden) q = q.neq('status', 'hidden');
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function loadProduct(id) {
  const sb = await getClient();
  if (!sb) return demoProducts().find((p) => p.id === id) || null;
  const { data } = await sb.from('products').select(PUBLIC_COLS).eq('id', id).maybeSingle();
  return data;
}

export async function addView(id) {
  const sb = await getClient();
  if (!sb || sessionStorage.getItem('v:' + id)) return;
  sessionStorage.setItem('v:' + id, '1');
  sb.rpc('add_view', { pid: id }).then(() => {}, () => {});
}

// 回傳 'ok' | 'dup' | 'bad' | 'error'
export async function subscribe(email, extra = {}) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'bad';
  const sb = await getClient();
  if (!sb) return 'ok';
  const name = String(extra.name || '').trim().slice(0, 30) || null;
  const birth_month = extra.birth_month ? Number(extra.birth_month) : null;
  const { error } = await sb.from('subscribers').insert({ email, name, birth_month });
  if (!error) return 'ok';
  return error.code === '23505' ? 'dup' : 'error';
}

// 想要清單（存在客人自己的瀏覽器）
const WISH_KEY = 'sx-wish';
export const wish = {
  ids() { try { return JSON.parse(localStorage.getItem(WISH_KEY)) || []; } catch { return []; } },
  has(id) { return this.ids().includes(id); },
  toggle(id) {
    const ids = this.ids();
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    try { localStorage.setItem(WISH_KEY, JSON.stringify(next)); } catch {}
    window.dispatchEvent(new CustomEvent('wish-change'));
    return next.includes(id);
  },
  remove(id) { if (this.has(id)) this.toggle(id); },
};

// 商品標籤：自訂文字優先；填「-」不顯示；留空則上架 7 天內顯示 NEW
export function badgeOf(p) {
  const b = String(p.badge || '').trim();
  if (b === '-') return '';
  if (b) return b;
  return isNew(p) ? 'NEW' : '';
}

export function isNew(p, days = 7) {
  return Date.now() - new Date(p.created_at).getTime() < days * 864e5;
}

// 網站流量：30 分鐘沒動作就算新的工作階段（跟 GA 一樣的算法）
export async function trackVisit() {
  try {
    if (localStorage.getItem('sx-is-admin') === '1') return; // 你自己逛不算
    const now = Date.now();
    const last = Number(localStorage.getItem('sx-last') || 0);
    const isNew = !last || now - last > 30 * 60 * 1000;
    localStorage.setItem('sx-last', String(now));
    let src = sessionStorage.getItem('sx-src');
    if (isNew || !src) {
      const q = new URLSearchParams(location.search).get('utm_source') || '';
      const ref = document.referrer ? new URL(document.referrer).hostname : '';
      const t = (q + ' ' + ref).toLowerCase();
      src = /instagram|^ig\b|\big\b/.test(t) ? 'Instagram'
        : /threads/.test(t) ? 'Threads'
        : /facebook|fb\.|^fb\b|messenger/.test(t) ? 'Facebook'
        : /line\.me|\bline\b/.test(t) ? 'LINE'
        : /google\./.test(t) ? 'Google'
        : (!ref || ref === location.hostname) && !q ? '直接造訪' : '其他';
      sessionStorage.setItem('sx-src', src);
    }
    const sb = await getClient();
    if (sb) sb.rpc('add_visit', { src, is_new: isNew }).then(() => {}, () => {});
  } catch { /* 流量統計失敗不影響網站 */ }
}

export function money(n) {
  return n == null || n === '' ? '' : 'NT$' + Number(n).toLocaleString('en-US');
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function applyTheme(settings) {
  document.documentElement.style.setProperty('--accent', settings.accent || '#FF6A2B');
}

function demoProducts() {
  const mk = (i, title, type, category, price, extra = {}) => ({
    id: 'demo-' + i, no: i, title, type, category, price,
    original_price: null, size: 'M', measurements: '肩寬 46、衣長 70 cm',
    condition: '九成新', material: '', description: '示範商品。正式上線後，這裡會是你在後台上架的商品。',
    images: [], status: 'available', featured: false, views: (i * 37) % 120 + 8,
    created_at: new Date(Date.now() - ((i * 5) % 40) * 864e5).toISOString(), sold_price: null, sold_at: null, ...extra,
  });
  const C = (shape, fill, pat) => ({ cutout: garmentSVG(shape, fill, pat) });
  return [
    mk(1, '過季羊毛混紡長版大衣', '過季新品', '外套', 1680, { ...C('coat', '#1c1c1c'), original_price: 4200, featured: true, measurements: '肩寬 46、衣長 108 cm', condition: '九成新，左袖口輕微起毛', material: '羊毛 60%、聚酯纖維 40%', description: '長版剪裁，有內裡，冬天單穿夠暖。肩線俐落，配牛仔褲或西裝褲都好看。' }),
    mk(2, '日本古著格紋襯衫', '二手', '上衣', 480, { ...C('shirt', '#A51C24', 'check'), size: 'L', description: '紅白格紋，棉質很軟，可以當外套敞開穿。' }),
    mk(3, '直筒深藍牛仔褲', '二手', '褲裙', 650, { ...C('pants', '#2b3442'), size: '30', status: 'sold', sold_price: 600, sold_at: new Date(Date.now() - 3 * 864e5).toISOString() }),
    mk(4, '寬版連帽衛衣', '過季新品', '上衣', 890, { ...C('knit', '#d9d9d6'), size: 'XL', badge: 'SALE', description: '厚磅棉，寬鬆版型，全新吊牌未拆。' }),
    mk(5, '紅色針織洋裝', '二手', '褲裙', 1200, { ...C('dress', '#A51C24'), size: 'M', description: '羅紋針織，合身但有彈性，長度到小腿。' }),
    mk(6, '條紋短袖上衣', '過季新品', '上衣', 560, { ...C('tee', '#141414', 'stripe'), size: 'F', status: 'reserved', description: '黑白橫條紋，經典不退流行。' }),
    mk(7, '白色亞麻襯衫', '二手', '上衣', 720, { ...C('shirt', '#f4f4f1'), size: 'M', description: '亞麻透氣，夏天穿很舒服。' }),
    mk(8, '燈芯絨工裝褲', '過季新品', '褲裙', 990, { ...C('pants', '#6b5a4a'), size: '32' }),
    mk(9, '格紋羊毛圍巾', '二手', '包與配件', 380, { ...C('skirt', '#d9d9d6', 'check'), size: 'F', status: 'sold', sold_price: 380, sold_at: new Date(Date.now() - 9 * 864e5).toISOString() }),
    mk(10, '尼龍風衣外套', '過季新品', '外套', 1450, { ...C('coat', '#8c8c86'), size: 'L', status: 'sold', sold_price: 1300, sold_at: new Date(Date.now() - 40 * 864e5).toISOString() }),
    mk(11, '黑色百褶裙', '二手', '褲裙', 680, { ...C('skirt', '#1c1c1c'), size: 'S', description: '細百褶，走路很有飄逸感。' }),
    mk(12, '酒紅羊毛背心', '過季新品', '上衣', 640, { ...C('vest', '#6e1219'), size: 'M', description: '可以疊穿在襯衫外面，很有學院感。' }),
    mk(13, '灰色針織毛衣', '二手', '上衣', 820, { ...C('knit', '#9a9a96'), size: 'M' }),
    mk(14, '白色寬褲', '過季新品', '褲裙', 760, { ...C('pants', '#ecebe7'), size: '28' }),
  ];
}
