import { mountShell } from './shell.js';
import { loadProduct, loadProducts, money, esc, wish, addView, badgeOf } from './data.js';

const ARROW_L = '<svg width="30" height="16" viewBox="0 0 28 16" fill="none" stroke="#000" stroke-width="1.8" aria-hidden="true"><path d="M27 8H2M8 1L1 8l7 7"/></svg>';
const ARROW_R = '<svg width="30" height="16" viewBox="0 0 28 16" fill="none" stroke="#000" stroke-width="1.8" aria-hidden="true"><path d="M1 8h25M20 1l7 7-7 7"/></svg>';
const ZOOM = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M10 7v6M7 10h6"/></svg>';
const SHARE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';

const id = new URLSearchParams(location.search).get('id');
const pd = document.getElementById('pd');

(async () => {
  const s = await mountShell();
  const p = id ? await loadProduct(id) : null;
  if (!p) {
    pd.innerHTML = `<div class="pd-info"><h1>找不到這件商品</h1><p class="pd-desc">它可能已經下架了。</p><a class="btn" href="/shop.html">看其他商品</a></div>`;
    return;
  }
  document.title = `${p.title}｜${s.store_name}`;

  const others = (await loadProducts()).filter((o) => o.id !== p.id && o.status === 'available');
  const pairs = [...others.filter((o) => o.category !== p.category), ...others].slice(0, 2);
  const imgs = p.images?.length ? p.images : (p.cutout ? [p.cutout] : []);
  const sold = p.status === 'sold';
  const typeHref = `/shop.html?type=${encodeURIComponent(p.type)}`;

  const spec = [['尺寸', [p.size, p.measurements].filter(Boolean).join('（') + (p.size && p.measurements ? '）' : '')], ['狀況', p.condition], ['材質', p.material], ['編號', '#' + p.no]]
    .filter(([, v]) => v);

  pd.innerHTML = `
    <div class="pd-info">
      <nav class="crumbs" aria-label="路徑"><a href="/">首頁</a><span>/</span><a href="${typeHref}">${esc(p.type)}</a><span>/</span><a href="/shop.html?cat=${encodeURIComponent(p.category)}">${esc(p.category)}</a></nav>
      <div class="pd-kicker">${p.status === 'available' && badgeOf(p) ? `<b class="new-badge">${esc(badgeOf(p))}</b> ` : ''}${esc(p.type)} ・ ${sold ? '已售出' : p.status === 'reserved' ? '保留中，可以私訊排候補' : '只有 1 件'}</div>
      <h1>${esc(p.title)}</h1>
      <div class="pd-price"><b>${money(p.price)}</b>${p.original_price ? `<s>${money(p.original_price)}</s>` : ''}</div>
      ${p.description ? `<p class="pd-desc">${esc(p.description)}</p>` : ''}
      <dl class="spec">${spec.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="pd-actions">
        ${sold ? '<a class="btn ghost" href="/shop.html">這件賣掉了，看其他商品</a>'
          : `<button class="btn" id="want">我感興趣</button>
             <button class="btn ghost" id="wish-btn" aria-pressed="false">加入想要清單</button>
             <button class="link-btn" id="ask">先私訊問問題</button>`}
      </div>
      <button class="share" id="share">${SHARE}分享給朋友</button>
      ${pairs.length ? `<div class="pairs"><h2>一起搭</h2>${pairs.map((o) => `
        <a class="pair" href="/product.html?id=${encodeURIComponent(o.id)}"><div class="th">${(o.images?.[0] || o.cutout) ? `<img src="${esc(o.images?.[0] || o.cutout)}" alt="" loading="lazy">` : ''}</div>
        <div><span>${esc(o.title)}</span><small>${money(o.price)}</small></div></a>`).join('')}</div>` : ''}
    </div>
    <div class="gallery" id="gallery">
      ${imgs.length ? `<img id="gimg" alt="${esc(p.title)}">` : '<span class="empty">還沒有照片</span>'}
      ${imgs.length > 1 ? `<button class="g-btn g-prev" aria-label="上一張">${ARROW_L}</button><button class="g-btn g-next" aria-label="下一張">${ARROW_R}</button>
        <div class="dots">${imgs.map((_, i) => `<button aria-label="第 ${i + 1} 張"></button>`).join('')}</div>` : ''}
      ${imgs.length ? `<button class="g-zoom" aria-label="放大照片">${ZOOM}</button>` : ''}
    </div>`;

  // 照片輪播
  if (imgs.length) {
    let i = 0;
    const gimg = document.getElementById('gimg');
    const dots = [...pd.querySelectorAll('.dots button')];
    const show = (n) => {
      i = (n + imgs.length) % imgs.length;
      gimg.src = imgs[i];
      gimg.alt = `${p.title}（第 ${i + 1} 張，共 ${imgs.length} 張）`;
      dots.forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
    };
    show(0);
    imgs.slice(1).forEach((u) => { const im = new Image(); im.src = u; });
    pd.querySelector('.g-prev')?.addEventListener('click', () => show(i - 1));
    pd.querySelector('.g-next')?.addEventListener('click', () => show(i + 1));
    dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]:not(.zoom-dlg)')) return;
      if (e.key === 'ArrowLeft') show(i - 1);
      if (e.key === 'ArrowRight') show(i + 1);
    });
    let x0 = null;
    const g = document.getElementById('gallery');
    g.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    g.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) show(dx < 0 ? i + 1 : i - 1);
      x0 = null;
    });

    const zoom = document.createElement('dialog');
    zoom.className = 'zoom-dlg';
    zoom.innerHTML = '<img alt="">';
    document.body.appendChild(zoom);
    const openZoom = () => { zoom.querySelector('img').src = imgs[i]; zoom.querySelector('img').alt = gimg.alt; zoom.showModal(); };
    zoom.addEventListener('click', () => zoom.close());
    gimg.addEventListener('click', openZoom);
    pd.querySelector('.g-zoom').addEventListener('click', openZoom);
  }

  addView(p.id);
  const wb = document.getElementById('wish-btn');
  if (wb) {
    const paint = () => {
      const on = wish.has(p.id);
      wb.setAttribute('aria-pressed', String(on));
      wb.textContent = on ? '已在想要清單（再按一次移除）' : '加入想要清單';
    };
    paint();
    wb.addEventListener('click', () => {
      const on = wish.toggle(p.id);
      paint();
      if (on) {
        let t = document.getElementById('wish-toast');
        if (!t) { t = document.createElement('div'); t.id = 'wish-toast'; t.className = 'wish-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
        t.innerHTML = `已加入想要清單（${wish.ids().length} 件）<button type="button">查看清單</button>`;
        t.querySelector('button').onclick = () => window.openWish();
        t.classList.add('show');
        clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3500);
      }
    });
    window.addEventListener('wish-change', paint);
  }
  document.getElementById('want')?.addEventListener('click', () => window.openContact(p));
  document.getElementById('ask')?.addEventListener('click', () => window.openContact(p, 'ask'));
  document.getElementById('share').addEventListener('click', async (e) => {
    const data = { title: p.title, text: `${p.title} ${money(p.price)}`, url: location.href };
    if (navigator.share) { try { await navigator.share(data); } catch {} return; }
    try { await navigator.clipboard.writeText(location.href); e.currentTarget.lastChild.textContent = '已複製連結'; } catch {}
  });
})();
