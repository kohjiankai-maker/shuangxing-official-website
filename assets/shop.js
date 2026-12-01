import { mountShell } from './shell.js';
import { loadProducts, money, esc, CATEGORIES, badgeOf } from './data.js';

const params = new URLSearchParams(location.search);
const state = {
  type: params.get('type') || '',
  cat: params.get('cat') || '',
  q: (params.get('q') || '').trim(),
  sort: params.get('sort') || 'new',
  size: params.get('size') || '',
};
const activeKey = state.type || (state.cat === '鞋與配件' ? '鞋與配件' : (!state.cat && !state.q ? 'all' : ''));

const OFFSETS = [0, 40, 0, 72, 24, 0, 56, 16];
let all = [];

function matches(p) {
  if (state.type && p.type !== state.type) return false;
  if (state.cat === '鞋與配件') { if (!['鞋', '包與配件'].includes(p.category)) return false; }
  else if (state.cat && p.category !== state.cat) return false;
  if (state.size && String(p.size || '').toUpperCase() !== state.size) return false;
  if (state.q) {
    const hay = [p.title, p.category, p.type, p.description, p.size, '#' + p.no].join(' ').toLowerCase();
    if (!hay.includes(state.q.toLowerCase())) return false;
  }
  return true;
}

function card(p, i) {
  const big = state.sort === 'new' && i % 7 === 0 && p.status !== 'sold';
  const img = p.images?.[0] || p.cutout;
  const tag = (p.status === 'sold' ? '<span class="tag">已售出</span>' : p.status === 'reserved' ? '<span class="tag reserved">保留中</span>' : '')
    + (p.status === 'available' && badgeOf(p) ? `<span class="tag new">${esc(badgeOf(p))}</span>` : '');
  const off = big ? 0 : OFFSETS[i % OFFSETS.length];
  return `<a class="card${big ? ' big' : ''}${p.status === 'sold' ? ' sold' : ''}" href="/product.html?id=${encodeURIComponent(p.id)}" style="margin-top:${off}px">
    <div class="ph">${img ? `<img src="${esc(img)}" alt="${esc(p.title)}" loading="${i < 3 ? 'eager' : 'lazy'}">` : '<span class="empty">還沒有照片</span>'}${tag}</div>
    <span class="price">${money(p.price)}</span>
    <span class="name">${esc(p.title)}</span>
    <span class="meta">${esc(p.type)}${p.size ? ' ・ 尺寸 ' + esc(p.size) : ''}</span>
  </a>`;
}

function render() {
  const list = all.filter(matches);
  if (state.sort === 'low') list.sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
  if (state.sort === 'high') list.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  // 售出的排到最後
  list.sort((a, b) => (a.status === 'sold') - (b.status === 'sold'));
  const grid = document.getElementById('grid');
  grid.innerHTML = list.length
    ? list.map(card).join('')
    : `<p class="empty-state">${state.q ? `找不到「${esc(state.q)}」，換個關鍵字試試。` : '這個分類目前沒有商品，週五會上新。'}</p>`;

  const cats = ['', ...CATEGORIES];
  const f = document.getElementById('filters');
  f.innerHTML = cats.map((c) => `<button type="button" data-cat="${c}" aria-pressed="${state.cat === c}">${c || '全部'}</button>`).join('')
    + `<span class="count">${list.filter((p) => p.status !== 'sold').length} 件可買</span>`;
  f.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    state.cat = b.dataset.cat;
    setParam('cat', state.cat);
    render();
  }));
}

function setParam(k, v) {
  const u = new URL(location.href);
  v ? u.searchParams.set(k, v) : u.searchParams.delete(k);
  history.replaceState(null, '', u);
}

function setupToolbar() {
  const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'F'];
  const sizes = [...new Set(all.filter((p) => p.status !== 'sold' && p.size).map((p) => String(p.size).toUpperCase()))]
    .sort((a, b) => {
      const ia = SIZE_ORDER.indexOf(a), ib = SIZE_ORDER.indexOf(b);
      if (ia > -1 || ib > -1) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b);
    });
  const sizeSel = document.getElementById('size');
  sizeSel.innerHTML = '<option value="">全部尺寸</option>' + sizes.map((z) => `<option${z === state.size ? ' selected' : ''}>${esc(z)}</option>`).join('');
  const sortSel = document.getElementById('sort');
  sortSel.value = state.sort;
  sortSel.addEventListener('change', () => { state.sort = sortSel.value; setParam('sort', state.sort === 'new' ? '' : state.sort); render(); });
  sizeSel.addEventListener('change', () => { state.size = sizeSel.value; setParam('size', state.size); render(); });
}

(async () => {
  const s = await mountShell({ active: activeKey });
  document.title = `${state.type || state.cat || '全部商品'}｜${s.store_name}`;
  const q = document.querySelector('.search input');
  if (q) q.value = state.q;
  try {
    all = await loadProducts();
  } catch {
    document.getElementById('grid').innerHTML = '<p class="empty-state">商品載入失敗，請重新整理頁面。</p>';
    return;
  }
  setupToolbar();
  render();

})();
