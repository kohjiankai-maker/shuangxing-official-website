// 商品細節面板（衣架、鞋櫃、展示台共用）。手機從下面滑上來，電腦從右邊滑出。
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ARROW_UR = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 9L9 1M3 1h6v6" fill="none" stroke="currentColor" stroke-width="1"/></svg>';

let shared = null;
export function createSheet(opts = {}) {
  if (shared) return shared;
  const money = opts.money || ((n) => (n == null ? '' : 'NT$' + Number(n).toLocaleString('en-US')));
  const el = document.createElement('div');
  el.className = 'rk-sheet';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', '商品細節');
  el.hidden = true;
  el.innerHTML = `<div class="rk-sheet-in">
      <button class="rk-close" data-act="close" aria-label="關閉">回到店裡</button>
      <div class="rk-photos" data-t="photos"></div>
      <div class="rk-dots" data-t="dots"></div>
      <div class="rk-body">
        <div class="rk-sub" data-t="sub"></div>
        <h2 data-t="title"></h2>
        <div class="rk-price2" data-t="price"></div>
        <div data-t="promo"></div>
        <p class="rk-desc" data-t="desc"></p>
        <dl class="rk-spec" data-t="spec"></dl>
        <button class="rk-want" data-act="want">我感興趣</button>
        <div class="rk-links"><button class="rk-link" data-act="wish"></button><a class="rk-link" data-t="href">商品頁 ${ARROW_UR}</a></div>
      </div>
    </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let cur = null, back = null;

  const paintWish = () => {
    const b = $('[data-act="wish"]');
    const on = cur && opts.isWished?.(cur.id);
    b.textContent = on ? '已在購物車' : '加入購物車';
    b.setAttribute('aria-pressed', String(!!on));
  };
  function open(p) {
    cur = p;
    back = document.activeElement;
    const ph = p.images?.length ? p.images : (p.cutout ? [p.cutout] : []);
    $('[data-t="photos"]').innerHTML = ph.map((u, k) => `<div class="rk-ph"><img src="${esc(u)}" alt="${esc(p.title)}（第 ${k + 1} 張）"></div>`).join('') || '<div class="rk-ph"></div>';
    $('[data-t="dots"]').innerHTML = ph.length > 1 ? ph.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('') : '';
    $('[data-t="sub"]').textContent = `${p.type || ''}${p.category ? ' ・ ' + p.category : ''} ・ 編號 #${p.no}`;
    $('[data-t="title"]').textContent = p.title;
    $('[data-t="price"]').innerHTML = `${money(p.price)}${p.original_price ? ` <s>${money(p.original_price)}</s>` : ''}${p.status === 'reserved' ? ' <em>保留中</em>' : ''}`;
    $('[data-t="promo"]').innerHTML = (opts.promoOf?.(p) || []).map((pr) => `<a class="promo-tag" href="${esc(pr.href)}">${esc(pr.name)}<span>看活動</span></a>`).join('');
    $('[data-t="desc"]').textContent = p.description || '';
    $('[data-t="spec"]').innerHTML = [['尺寸', [p.size, p.measurements].filter(Boolean).join('　')], ['狀況', p.condition], ['材質', p.material]]
      .filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
    $('[data-t="href"]').href = opts.productHref?.(p) || '#';
    paintWish();
    el.hidden = false;
    document.body.classList.add('rk-lock');
    requestAnimationFrame(() => el.classList.add('on'));
    const strip = $('[data-t="photos"]');
    strip.scrollLeft = 0;
    strip.onscroll = () => {
      const k = Math.round(strip.scrollLeft / strip.clientWidth);
      el.querySelectorAll('.rk-dots i').forEach((d, j) => d.classList.toggle('on', j === k));
    };
    $('.rk-close').focus({ preventScroll: true });
  }
  function close() {
    el.classList.remove('on');
    document.body.classList.remove('rk-lock');
    setTimeout(() => { el.hidden = true; }, reduced() ? 0 : 380);
    back?.focus?.({ preventScroll: true });
  }
  el.addEventListener('click', (e) => {
    if (e.target === el) return close();
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'close') close();
    if (a === 'want') opts.onWant?.(cur);
    if (a === 'wish') { opts.onWish?.(cur); paintWish(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close(); });
  shared = { open, close, isOpen: () => !el.hidden };
  return shared;
}
