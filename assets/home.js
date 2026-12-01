import { mountShell } from './shell.js';
import { loadProducts, money, wish, badgeOf } from './data.js';
import { mountRail } from './rail.js';

(async () => {
  const s = await mountShell({ active: 'home' });
  document.title = `${s.store_name}｜二手與過季選物`;
  let all = [];
  try { all = await loadProducts(); } catch { /* 載入失敗就去列表頁 */ }
  // 衣架：主打優先，再補最新上架的，最多 12 件（不放已售出）
  const live = all.filter((p) => p.status === 'available' || p.status === 'reserved');
  const items = [...live.filter((p) => p.featured), ...live.filter((p) => !p.featured)]
    .filter((p) => p.cutout || p.images?.[0]).slice(0, 12);
  if (!items.length) { location.replace('/shop.html'); return; }
  mountRail(document.getElementById('rail'), items, {
    money,
    badgeOf: (p) => (p.status === 'available' ? badgeOf(p) : ''),
    footer: s.store_name.toUpperCase(),
    productHref: (p) => `/product.html?id=${encodeURIComponent(p.id)}`,
    onWant: (p) => window.openContact(p),
    onWish: (p) => wish.toggle(p.id),
    isWished: (id) => wish.has(id),
  });
})();
