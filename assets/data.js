// 共用：連到 Supabase；本機沒有設定時自動用示範資料
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const TYPES = ['二手', '過季新品'];
export const CATEGORIES = ['外套', '上衣', '褲裙', '鞋', '包與配件', '其他'];
export const PUBLIC_COLS = 'id,no,title,type,category,price,original_price,size,measurements,condition,material,description,images,status,featured,created_at';
export const STATUS = { available: '販售中', reserved: '保留中', sold: '已售出', hidden: '隱藏' };

const DEFAULT_SETTINGS = {
  store_name: '雙星 Vintage & OUTLET',
  logo_url: null,
  logo_invert: false,
  marquee: ['每週五更新商品', '滿 NT$2,000 免運'],
  ig_url: 'https://instagram.com/',
  line_url: '',
  tawk_src: '',
  accent: '#FF6A2B',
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

export function isNew(p, days = 7) {
  return Date.now() - new Date(p.created_at).getTime() < days * 864e5;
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
  return [
    mk(1, '過季羊毛混紡長版大衣', '過季新品', '外套', 1680, { original_price: 4200, featured: true, measurements: '肩寬 46、衣長 108 cm', condition: '九成新，左袖口輕微起毛', material: '羊毛 60%、聚酯纖維 40%' }),
    mk(2, '日本古著格紋襯衫', '二手', '上衣', 480, { size: 'L' }),
    mk(3, '直筒深藍牛仔褲', '二手', '褲裙', 650, { size: '30', status: 'sold', sold_price: 600, sold_at: new Date(Date.now() - 3 * 864e5).toISOString() }),
    mk(9, '格紋羊毛圍巾', '二手', '包與配件', 380, { size: 'F', status: 'sold', sold_price: 380, sold_at: new Date(Date.now() - 9 * 864e5).toISOString() }),
    mk(10, '尼龍風衣外套', '過季新品', '外套', 1450, { size: 'L', status: 'sold', sold_price: 1300, sold_at: new Date(Date.now() - 40 * 864e5).toISOString() }),
    mk(4, '寬版連帽衛衣', '過季新品', '上衣', 890, { size: 'XL' }),
    mk(5, '麂皮短靴', '二手', '鞋', 1200, { size: '41' }),
    mk(6, '針織背心', '過季新品', '上衣', 560, { size: 'F', status: 'reserved' }),
    mk(7, '皮革托特包', '二手', '包與配件', 1350, { size: 'F' }),
    mk(8, '燈芯絨工裝褲', '過季新品', '褲裙', 990, { size: '32' }),
  ];
}
