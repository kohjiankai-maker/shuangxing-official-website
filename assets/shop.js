import { mountShell } from './shell.js';
import { loadProducts, money, esc, CATEGORIES, badgeOf, promosFor, wish, rateText, priceCart } from './data.js';

const params = new URLSearchParams(location.search);
const state = {
  type: params.get('type') || '',
  cat: params.get('cat') || '',
  q: (params.get('q') || '').trim(),
  sort: params.get('sort') || 'new',
  size: params.get('size') || '',
  c: params.get('c') || '',
  p: params.get('p') || '',
};
let promos = [];
const activeKey = state.p ? 'p' : state.c ? 'c:' + state.c : state.type || (state.cat === '鞋與配件' ? '鞋與配件' : (!state.cat && !state.q ? 'all' : ''));

const OFFSETS = [0, 40, 0, 72, 24, 0, 56, 16];
let all = [];

function matches(p) {
  if (state.c && !(p.series || []).includes(state.c)) return false;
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
    ${p.status !== 'sold' && promosFor(p, promos).length && !state.p ? `<span class="promo-tag">${esc(promosFor(p, promos)[0].name)}</span>` : ''}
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

// 活動頁：A 區、B 區各挑一件
function renderPromo(pr, s) {
  const collName = (id) => (id ? s.collections.find((c) => c.id === id)?.name || '' : '全店商品');
  const same = pr.coll_a === pr.coll_b;
  const inC = (p, id) => !id || (p.series || []).includes(id);
  const live = all.filter((p) => p.status !== 'sold' && p.status !== 'hidden');
  const zones = same ? [{ key: 'a', id: pr.coll_a, label: `${collName(pr.coll_a)}　任選兩件` }]
    : [{ key: 'a', id: pr.coll_a, label: `A　${collName(pr.coll_a)}` }, { key: 'b', id: pr.coll_b, label: `B　${collName(pr.coll_b)}` }];
  const end = pr.ends_on ? `活動到 ${Number(pr.ends_on.slice(5, 7))}/${Number(pr.ends_on.slice(8, 10))}` : '';
  document.querySelector('.filters').style.display = 'none';
  document.querySelector('.toolbar').style.display = 'none';
  const head = document.createElement('header');
  head.className = 'promo-hero';
  head.innerHTML = `<div class="ph-rate">${rateText(pr.rate).replace(' 折', '<small>折</small>')}</div>
    <div class="ph-txt"><h1>${esc(pr.name)}</h1>
    <p>${same ? `「${esc(collName(pr.coll_a))}」任選兩件，兩件一起打 ${rateText(pr.rate)}。` : `「${esc(collName(pr.coll_a))}」和「${esc(collName(pr.coll_b))}」各挑一件，兩件一起打 ${rateText(pr.rate)}。`}可以湊很多組。${end ? `<br>${end}` : ''}</p></div>`;
  document.querySelector('.filters').before(head);

  const grid = document.getElementById('grid');
  grid.className = 'promo-zones';
  const paint = () => {
    const cart = all.filter((p) => wish.has(p.id) && p.status !== 'sold');
    const has = (z) => cart.filter((p) => inC(p, z.id)).length;
    grid.innerHTML = zones.map((z, i) => {
      const list = live.filter((p) => inC(p, z.id));
      return `${i ? '<div class="pz-plus" aria-hidden="true">＋</div>' : ''}<section class="pz" aria-label="${esc(z.label)}">
        <h2>${esc(z.label)}${has(z) ? `<span class="pz-ok">購物車已有 ${has(z)} 件</span>` : ''}</h2>
        <div class="pz-row">${list.map((p) => `<div class="pz-item">
          <a class="card" href="/product.html?id=${encodeURIComponent(p.id)}"><div class="ph">${(p.images?.[0] || p.cutout) ? `<img src="${esc(p.images?.[0] || p.cutout)}" alt="${esc(p.title)}" loading="lazy">` : ''}${p.status === 'reserved' ? '<span class="tag reserved">保留中</span>' : ''}</div>
            <span class="price">${money(p.price)}</span><span class="name">${esc(p.title)}</span><span class="meta">${p.size ? '尺寸 ' + esc(p.size) : ''}</span></a>
          <button type="button" class="pz-add${wish.has(p.id) ? ' on' : ''}" data-add="${esc(p.id)}" aria-pressed="${wish.has(p.id)}">${wish.has(p.id) ? '已在購物車' : '加入購物車'}</button>
        </div>`).join('') || '<p class="empty-state">這區目前沒有商品，週五會上新。</p>'}</div></section>`;
    }).join('');
    grid.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => { wish.toggle(b.dataset.add); }));
    // 下面的進度條
    const c = priceCart(cart, [pr], s);
    const bar = document.getElementById('pz-bar') || Object.assign(document.createElement('div'), { id: 'pz-bar', className: 'pz-bar' });
    document.body.appendChild(bar);
    const done = c.lines[0]?.pairs || 0;
    bar.innerHTML = done
      ? `<span>已湊成 ${done} 組，折 <b>${money(c.discount)}</b></span><button type="button" class="btn accent">看購物車</button>`
      : `<span>${zones.map((z) => `<i class="${has(z) ? 'ok' : ''}">${same ? `已挑 ${has(z)}／2 件` : `${z.key.toUpperCase()} ${has(z) ? '✓' : '還沒挑'}`}</i>`).join('')}</span><button type="button" class="btn">看購物車</button>`;
    bar.querySelector('button').onclick = () => window.openWish();
  };
  paint();
  window.addEventListener('wish-change', paint);
}

(async () => {
  const s = await mountShell({ active: activeKey });
  promos = s.promos || [];
  if (state.p) {
    const pr = promos.find((x) => x.id === state.p);
    try { all = await loadProducts(); } catch { all = []; }
    if (pr) { document.title = `${pr.name}｜${s.store_name}`; renderPromo(pr, s); return; }
    state.p = '';
  }
  const coll = state.c && s.collections.find((x) => x.id === state.c);
  document.title = `${coll?.name || state.type || state.cat || '全部商品'}｜${s.store_name}`;
  if (coll) {
    const h = document.createElement('div');
    h.className = 'coll-head';
    const pr = promos.filter((x) => x.coll_a === coll.id || x.coll_b === coll.id);
    h.innerHTML = `<h1>${esc(coll.name)}</h1>${pr.map((x) => `<a class="promo-tag" href="/shop.html?p=${encodeURIComponent(x.id)}">${esc(x.name)}<span>看活動</span></a>`).join('')}<a href="/shop.html">看全部商品</a>`;
    document.getElementById('filters').before(h);
  }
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
