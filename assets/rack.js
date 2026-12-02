// 手機版首頁：橫的衣架。旁邊的衣服是側面，滑到中間的那件轉成正面；點它看詳細資訊。
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HANGER = '<svg class="rk-hanger" viewBox="0 0 560 130" aria-hidden="true"><path d="M280 4c-14 0-22 9-22 19 0 9 7 14 14 17l8 4v12" fill="none" stroke="#9a9a9a" stroke-width="5" stroke-linecap="round"/><path d="M120 112 L280 58 L440 112" fill="none" stroke="#1a1a1a" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><circle cx="280" cy="58" r="7" fill="#1a1a1a"/></svg>';
import { createSheet } from './sheet.js';
const ARROW_UR = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 9L9 1M3 1h6v6" fill="none" stroke="currentColor" stroke-width="1"/></svg>';

export function mountRack(root, items, opts = {}) {
  const money = opts.money || ((n) => (n == null ? '' : 'NT$' + Number(n).toLocaleString('en-US')));
  const n = items.length;
  root.classList.add('rk');
  root.innerHTML = `
    <div class="rk-stage" aria-roledescription="衣架" aria-label="左右滑動挑衣服">
      <div class="rk-rail" aria-hidden="true"><i></i><b></b><b></b></div>
      <div class="rk-floor" aria-hidden="true"></div>
      ${items.map((p, i) => `<button class="rk-piece" data-i="${i}" aria-label="${esc(p.title)}，${money(p.price)}" tabindex="-1">
          ${p.cutout ? `<img src="${esc(p.cutout)}" alt="" draggable="false">`
            : `${HANGER}<span class="rk-card">${p.images?.[0] ? `<img src="${esc(p.images[0])}" alt="" draggable="false">` : ''}</span>`}
        </button>`).join('')}
    </div>
    <div class="rk-info" aria-live="polite">
      <div class="rk-count"><button class="rk-arrow" data-act="prev" aria-label="上一件"><svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true"><path d="M35 6H2M7 1L1.5 6 7 11" fill="none" stroke="currentColor" stroke-width="1"/></svg></button><span data-t="count"></span><button class="rk-arrow" data-act="next" aria-label="下一件"><svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true"><path d="M1 6h33M29 1l5.5 5L29 11" fill="none" stroke="currentColor" stroke-width="1"/></svg></button></div>
      <button class="rk-name" data-act="open"><span data-t="title"></span></button>
      <div class="rk-price" data-t="price"></div>
      <div class="rk-hint">${matchMedia('(hover: hover)').matches ? '滾動滑鼠或按左右鍵挑選 ・ 點衣服看細節' : '左右滑動挑選 ・ 點衣服看細節'}</div>
    </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const stage = $('.rk-stage');
  const pieces = [...root.querySelectorAll('.rk-piece')];
  const sheet = createSheet(opts);
  const hidden = () => !root.isConnected || !!root.closest('[hidden]');
  let pos = 0, cur = 0, drag = null;

  // ---------- 排版：中間正面，兩邊側面 ----------
  function layout(p = pos, animate = true) {
    const pw = pieces[0]?.offsetWidth || 200;
    const wide = stage.clientWidth > 860;
    const near = pw * (wide ? 0.6 : 0.5), far = pw * (wide ? 0.16 : 0.12);
    pieces.forEach((el, i) => {
      const d = i - p, a = Math.abs(d), s = Math.sign(d);
      const x = s * (a < 1 ? a * near : near + (a - 1) * far);
      const rot = -s * Math.min(a, 1) * 76;
      const sc = 1 - Math.min(a, 1) * 0.08;
      el.style.transition = animate && !reduced() ? '' : 'none';
      el.style.transform = `translateX(calc(-50% + ${x}px)) rotateY(${rot}deg) scale(${sc})`;
      el.style.zIndex = String(200 - Math.round(a * 10));
      el.style.opacity = a > 7 ? '0' : String(1 - Math.max(0, a - 1) * 0.06);
      el.style.filter = a < 0.5 ? 'none' : `brightness(${1 - Math.min(a, 3) * 0.06})`;
      el.setAttribute('aria-current', String(Math.round(p) === i));
    });
  }

  function setCur(i, animate = true) {
    cur = Math.max(0, Math.min(n - 1, i));
    pos = cur;
    layout(pos, animate);
    const p = items[cur];
    const badge = opts.badgeOf?.(p);
    root.classList.add('rk-out');
    clearTimeout(setCur.t);
    setCur.t = setTimeout(() => {
      $('[data-t="count"]').innerHTML = `${pad(cur + 1)} / ${pad(n)}${badge ? `<b class="rk-badge">${esc(badge)}</b>` : ''}`;
      $('[data-t="title"]').textContent = p.title;
      $('[data-t="price"]').innerHTML = `${money(p.price)}${p.original_price ? ` <s>${money(p.original_price)}</s>` : ''}${p.status === 'reserved' ? ' <em>保留中</em>' : ''}`;
      root.classList.remove('rk-out');
    }, reduced() ? 0 : 120);
  }

  // ---------- 滑動 ----------
  const step = () => (pieces[0]?.offsetWidth || 200) * 0.4;
  stage.addEventListener('pointerdown', (e) => {
    drag = { x0: e.clientX, y0: e.clientY, p0: pos, moved: false, id: e.pointerId };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // 上下滑就交給網頁捲動
    drag.moved = true;
    stage.setPointerCapture?.(drag.id);
    pos = Math.max(-0.4, Math.min(n - 0.6, drag.p0 - dx / step()));
    layout(pos, false);
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      const t = e.target.closest('.rk-piece');
      if (!t) return;
      const i = +t.dataset.i;
      if (i === cur) open(); else setCur(i);
      return;
    }
    const v = (e.clientX - d.x0) / step();
    setCur(Math.round(d.p0 - v - Math.sign(-v) * 0.15));
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', () => { if (drag) { drag = null; setCur(Math.round(pos)); } });

  const open = () => sheet.open(items[cur]);
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'open') open();
    if (a === 'prev') setCur(cur - 1);
    if (a === 'next') setCur(cur + 1);
  });
  document.addEventListener('keydown', (e) => {
    if (sheet.isOpen() || hidden()) return;
    if (e.key === 'ArrowRight') setCur(cur + 1);
    if (e.key === 'ArrowLeft') setCur(cur - 1);
  });

  // 滑鼠滾輪 / 觸控板：滾一格換一件
  let acc = 0, lastStep = 0;
  stage.addEventListener('wheel', (e) => {
    if (sheet.isOpen()) return;
    const dlt = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (innerWidth <= 860 && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return; // 手機上下滑照常捲動
    e.preventDefault();
    acc += dlt;
    const now = Date.now();
    if (Math.abs(acc) > 40 && now - lastStep > 110) { setCur(cur + Math.sign(acc)); acc = 0; lastStep = now; }
  }, { passive: false });

  new ResizeObserver(() => layout(pos, false)).observe(stage);
  setCur(0, false);
  if (!reduced()) pieces.forEach((el, i) => el.animate([{ opacity: 0, translate: '0 -12px' }, { opacity: el.style.opacity || 1, translate: '0 0' }], { duration: 800, delay: 120 + Math.abs(i) * 40, easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'backwards' }));
}
