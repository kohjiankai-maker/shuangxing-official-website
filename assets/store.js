// 首頁虛擬商店：衣服掛衣架、鞋子放鞋櫃、包包配件放展示台。下面的膠囊按鈕切換。
import { mountRack } from './rack.js';
import { createSheet } from './sheet.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ZONES = [
  { key: 'clothes', label: '衣服', kind: 'rack', max: 14, test: (p) => !['鞋', '包與配件'].includes(p.category) },
  { key: 'shoes', label: '鞋', kind: 'shelf', max: 12, test: (p) => p.category === '鞋' },
  { key: 'bags', label: '包包・配件', kind: 'plinth', max: 8, test: (p) => p.category === '包與配件' },
];
const PLINTH_H = [64, 112, 84, 132, 72, 100, 120, 88];

export function mountStore(root, items, opts = {}) {
  const money = opts.money;
  const sheet = createSheet(opts);
  const zones = ZONES.map((z) => ({ ...z, items: items.filter(z.test).slice(0, z.max) })).filter((z) => z.items.length);
  if (!zones.length) return false;

  root.classList.add('st');
  root.innerHTML = zones.map((z) => `<section class="st-zone st-${z.kind}" data-z="${z.key}" aria-label="${z.label}" hidden></section>`).join('')
    + `<nav class="st-pill" aria-label="商店分區">${zones.map((z) => `<button data-go="${z.key}">${z.label}</button>`).join('')}<i></i><a href="/shop.html" title="全部商品列表">全部</a></nav>`;

  const mounted = {};
  function show(key) {
    const z = zones.find((x) => x.key === key) || zones[0];
    root.querySelectorAll('.st-zone').forEach((el) => { el.hidden = el.dataset.z !== z.key; });
    root.querySelectorAll('.st-pill button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === z.key)));
    const el = root.querySelector(`[data-z="${z.key}"]`);
    if (!mounted[z.key]) {
      mounted[z.key] = true;
      if (z.kind === 'rack') mountRack(el, z.items, opts);
      else mountDisplay(el, z, sheet, money, opts);
    }
    el.classList.remove('st-in'); void el.offsetWidth; el.classList.add('st-in');
    const u = new URL(location.href);
    z.key === zones[0].key ? u.searchParams.delete('z') : u.searchParams.set('z', z.key);
    history.replaceState(null, '', u);
  }
  root.querySelector('.st-pill').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) show(b.dataset.go);
  });
  show(new URLSearchParams(location.search).get('z'));
  return true;
}

// 鞋櫃（一格一雙）和展示台（高低不同的白色台子）
function mountDisplay(el, z, sheet, money, opts) {
  const its = z.items;
  const badge = (p) => opts.badgeOf?.(p);
  const cell = (p, i) => `<button class="st-item" data-i="${i}" aria-label="${esc(p.title)}，${money(p.price)}">
      ${badge(p) ? `<b class="st-badge">${esc(badge(p))}</b>` : ''}
      <img src="${esc(p.cutout || p.images?.[0] || '')}" alt="" draggable="false"${p.cutout ? '' : ' class="photo"'}>
      ${z.kind === 'plinth' ? `<span class="st-base" style="height:${PLINTH_H[i % PLINTH_H.length]}px"></span>` : ''}
    </button>`;
  el.innerHTML = `<div class="st-wall">
      <div class="${z.kind === 'shelf' ? 'sh-unit' : 'pl-row'}">${its.map(cell).join('')}</div>
    </div>
    <div class="st-label" aria-live="polite"><span class="st-name"></span><span class="st-price"></span><span class="st-hint">點商品看細節</span></div>`;
  const name = el.querySelector('.st-name'), price = el.querySelector('.st-price');
  const label = (i) => {
    const p = its[i];
    name.textContent = p.title;
    price.innerHTML = `${money(p.price)}${p.status === 'reserved' ? ' <em>保留中</em>' : ''}`;
    el.querySelectorAll('.st-item').forEach((b, k) => b.classList.toggle('on', k === i));
  };
  label(0);
  el.addEventListener('pointerover', (e) => { const b = e.target.closest('.st-item'); if (b && e.pointerType === 'mouse') label(+b.dataset.i); });
  el.addEventListener('focusin', (e) => { const b = e.target.closest('.st-item'); if (b) label(+b.dataset.i); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.st-item');
    if (!b) return;
    label(+b.dataset.i);
    sheet.open(its[+b.dataset.i]);
  });
}
