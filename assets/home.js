import { mountShell } from './shell.js';
import { loadProducts, money, wish, badgeOf, promosFor } from './data.js';
import { mountStore } from './store.js';

(async () => {
  const s = await mountShell({ active: 'home' });
  document.title = `${s.store_name}｜二手與過季選物`;
  let all = [];
  try { all = await loadProducts(); } catch { /* 載入失敗就去列表頁 */ }
  // 主打優先，再補最新上架的（不放已售出）
  const live = all.filter((p) => p.status === 'available' || p.status === 'reserved');
  const items = [...live.filter((p) => p.featured), ...live.filter((p) => !p.featured)].filter((p) => p.cutout || p.images?.[0]);
  if (!items.length) { location.replace('/shop.html'); return; }
  mountStore(document.getElementById('rail'), items, {
    money,
    badgeOf: (p) => (p.status === 'available' ? badgeOf(p) : ''),
    footer: s.store_name.toUpperCase(),
    productHref: (p) => `/product.html?id=${encodeURIComponent(p.id)}`,
    onWant: (p) => window.openContact(p),
    onWish: (p) => wish.toggle(p.id),
    isWished: (id) => wish.has(id),
    promoOf: (p) => (p.status === 'sold' ? [] : promosFor(p, s.promos).map((pr) => ({ name: pr.name, href: `/shop.html?p=${encodeURIComponent(pr.id)}` }))),
  });
})();
