// 首頁衣架：斜衣桿上掛最多 12 件商品，可以翻、滑過拉出、點開看細節。
// 用法：mountRail(容器, 商品陣列, 選項)。不依賴其他檔案。
const W = 1440, H = 900;
const HOOKS = [352, 440, 505, 565, 620, 670, 716, 758, 796, 831, 863, 893];
const SCALES = [[352, .94], [435, .905], [545, .83], [670, .70], [778, .57], [878, .445], [958, .33], [1045, .19]];
const EASE = 'cubic-bezier(.2,.75,.2,1)';
const railY = (x) => 5 + 0.641 * (x - 330);
const lerpTable = (x) => {
  if (x <= SCALES[0][0]) return SCALES[0][1];
  for (let i = 1; i < SCALES.length; i++) {
    const [x1, s1] = SCALES[i], [x0, s0] = SCALES[i - 1];
    if (x <= x1) return s0 + (s1 - s0) * (x - x0) / (x1 - x0);
  }
  return SCALES[SCALES.length - 1][1];
};
const hookFor = (slot) => {
  if (slot < 0) return 352 + slot * 120;
  const i = Math.floor(slot), f = slot - i;
  if (i >= HOOKS.length - 1) return HOOKS[HOOKS.length - 1] + (slot - (HOOKS.length - 1)) * 30;
  return HOOKS[i] + (HOOKS[i + 1] - HOOKS[i]) * f;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ARROW_L = '<svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true"><path d="M35 6H2M7 1L1.5 6 7 11" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
const ARROW_R = '<svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true"><path d="M1 6h33M29 1l5.5 5L29 11" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
const ARROW_UR = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 9L9 1M3 1h6v6" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
const CLOSE = '<svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true"><path d="M1 1l7 7M8 1L1 8" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
const HANGER_SVG = '<svg class="rl-hanger" viewBox="0 0 560 130" aria-hidden="true"><path d="M280 4c-14 0-22 9-22 19 0 9 7 14 14 17l8 4v12" fill="none" stroke="#9a9a9a" stroke-width="5" stroke-linecap="round"/><path d="M120 112 L280 58 L440 112" fill="none" stroke="#1a1a1a" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><circle cx="280" cy="58" r="7" fill="#1a1a1a"/></svg>';

export function mountRail(root, items, opts = {}) {
  const money = opts.money || ((n) => (n == null ? '' : 'NT$' + Number(n).toLocaleString('en-US')));
  const n = items.length;
  if (!n) { root.hidden = true; return; }

  // 每件的盒子大小（畫框座標），掛鉤在盒子頂端中間
  const box = items.map((p) => (p.cutout ? { w: 560, h: 740, hx: 280 } : { w: 470, h: 700, hx: 235 }));

  root.classList.add('rl');
  root.innerHTML = `
    <div class="rl-stage">
      <div class="rl-frame">
        <svg class="rl-tube" viewBox="0 0 ${W} ${H}" aria-hidden="true">
          <defs><linearGradient id="rlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#ECECEC"/><stop offset="1" stop-color="#B9B9B9"/></linearGradient></defs>
          <polygon fill="url(#rlg)" points="250,${railY(250) - 9} 1062,${railY(1062) - 2.6} 1065,${railY(1065) + 2.8} 250,${railY(250) + 9}"/>
        </svg>
        <div class="rl-shadow" style="left:52px;top:${railY(352) + 700 * .93 - 26}px"></div>
        ${items.map((p, i) => `<div class="rl-piece" data-i="${i}" style="width:${box[i].w}px;height:${box[i].h}px;transform-origin:${box[i].hx}px 0">
            ${p.cutout ? `<img src="${esc(p.cutout)}" alt="" draggable="false">`
              : `${HANGER_SVG}<div class="rl-card">${p.images?.[0] ? `<img src="${esc(p.images[0])}" alt="" draggable="false">` : ''}</div>`}
          </div>`).join('')}
        <div class="rl-index" aria-hidden="true"><span data-t="idx">01</span><i><b></b></i><span>${pad(n)}</span></div>
        <div class="rl-foot" aria-hidden="true">${esc(opts.footer || '雙星 · VINTAGE & OUTLET')}</div>
        <div class="rl-hint" aria-hidden="true">滑過拉出來看 <svg width="20" height="10" viewBox="0 0 20 10"><path d="M1 5h18M4 2L1 5l3 3M16 2l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1"/></svg> 點一下看細節</div>
      </div>
    </div>
    <div class="rl-ui">
      <div class="rl-info" aria-live="polite">
        <div class="rl-count rl-swap"><span data-t="count"></span></div>
        <h2 class="rl-title rl-swap" data-t="title"></h2>
        <div class="rl-price rl-swap" data-t="price"></div>
        <i class="rl-rule"></i>
        <p class="rl-desc rl-swap" data-t="desc"></p>
        <dl class="rl-spec rl-swap" data-t="spec"></dl>
        <button class="rl-link rl-view" data-act="detail">看細節 ${ARROW_UR}</button>
      </div>
      <div class="rl-pager">
        <button data-act="prev" aria-label="上一件">${ARROW_L}</button>
        <span class="rl-swap" data-t="count2"></span>
        <button data-act="next" aria-label="下一件">${ARROW_R}</button>
      </div>
      <section class="rl-panel" aria-label="商品細節" aria-hidden="true">
        <button class="rl-back" data-act="close">回到衣架 ${CLOSE}</button>
        <div class="rl-tabhead"><span data-t="tabname">正面</span><span data-t="tabno">01 / 03</span></div>
        <div class="rl-tabs" role="tablist">
          <button role="tab" data-tab="0">01 / 正面</button><button role="tab" data-tab="1">02 / 細節</button><button role="tab" data-tab="2">03 / 更多</button>
        </div>
        <div class="rl-photo"><img alt=""><img alt=""><img alt=""></div>
        <p class="rl-cap" data-t="cap"></p>
        <div class="rl-buy">
          <button class="rl-want" data-act="want">我感興趣</button>
          <div class="rl-buy-links"><button class="rl-link" data-act="wish"></button><a class="rl-link" data-t="href">商品頁 ${ARROW_UR}</a></div>
        </div>
        <i class="rl-track"><b></b></i>
      </section>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const stage = $('.rl-stage'), frame = $('.rl-frame'), ui = $('.rl-ui');
  const pieces = [...root.querySelectorAll('.rl-piece')];
  let cur = 0, hover = -1, detail = false, busy = 0, tab = 0, scale = 1, fx = 0, fy = 0;
  const slotOf = (i) => ((i - cur) % n + n) % n;

  // ---------- 排版 ----------
  function place(i, slot, extra = {}) {
    const b = box[i];
    let X = hookFor(slot);
    if (detail && slot > 0) X = 352 + (X - 352) * 0.36;
    let S = slot === 0 ? 0.93 : lerpTable(X);
    let dx = 0, dy = 0, rot = 0;
    if (!detail && hover >= 0) {
      const hs = slotOf(hover);
      if (i === hover && hs > 0) { dx = 38 * S; dy = 6; rot = -6; S *= 1.035; }
      else if (hs > 0 && slot > hs) dx = 18 * S;
    }
    const el = pieces[i];
    el.style.transform = `translate(${X - b.hx + dx}px, ${railY(X) - 9 * S + dy}px) rotate(${rot}deg) scale(${S})`;
    el.style.zIndex = extra.z ?? String(100 - Math.round(slot));
    el.style.opacity = extra.opacity ?? (detail && slot > 0 ? '.62' : '1');
    el.style.filter = detail && slot > 0 ? 'blur(7px) saturate(.4) brightness(1.04)' : 'none';
    el.style.pointerEvents = 'none';
    el._geo = { X, S, slot };
  }
  const layout = () => items.forEach((_, i) => place(i, slotOf(i)));

  // ---------- 文字 ----------
  function textFor(p) {
    const spec = [['尺寸', [p.size, p.measurements].filter(Boolean).join('　')], ['狀況', p.condition], ['分類', `${p.type || ''}${p.category ? ' ・ ' + p.category : ''}`]]
      .filter(([, v]) => v);
    return {
      count: `${pad(cur + 1)} / ${pad(n)}${opts.badgeOf?.(p) ? `<b class="rl-badge">${esc(opts.badgeOf(p))}</b>` : ''}`,
      count2: `${pad(cur + 1)} / ${pad(n)}`,
      title: esc(p.title),
      price: `${money(p.price)}${p.original_price ? ` <s>${money(p.original_price)}</s>` : ''}${p.status === 'reserved' ? ' <em>保留中</em>' : ''}`,
      desc: esc((p.description || '').slice(0, 64)) + ((p.description || '').length > 64 ? '…' : ''),
      spec: spec.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join(''),
    };
  }
  function writeText(animate) {
    const p = items[cur], t = textFor(p);
    const apply = () => {
      for (const k of ['count', 'count2', 'title', 'price', 'desc', 'spec']) {
        const el = root.querySelector(`[data-t="${k}"]`);
        if (el) el.innerHTML = t[k];
      }
      $('[data-t="idx"]').textContent = pad(cur + 1);
      $('.rl-index b').style.transform = `scaleY(${(cur + 1) / n})`;
      paintWish();
      if (detail) paintPanel();
    };
    if (!animate || reduced()) { apply(); return; }
    root.classList.add('rl-out');
    clearTimeout(writeText.t);
    writeText.t = setTimeout(() => { apply(); root.classList.remove('rl-out'); }, 140);
  }
  function paintWish() {
    const b = $('[data-act="wish"]');
    const on = opts.isWished?.(items[cur].id);
    b.textContent = on ? '已在想要清單' : '加入想要清單';
    b.setAttribute('aria-pressed', String(!!on));
  }

  // ---------- 翻衣服 ----------
  function noAnim(el, fn) {
    el.style.transition = 'none'; fn(); void el.offsetWidth; el.style.transition = '';
  }
  function next() {
    if (n < 2) return;
    const old = cur;
    hover = -1;
    cur = (cur + 1) % n;
    items.forEach((_, i) => (i === old ? place(i, -1.3, { opacity: '0', z: '101' }) : place(i, slotOf(i))));
    writeText(true);
    setTimeout(() => {
      if (slotOf(old) !== n - 1) return;
      noAnim(pieces[old], () => place(old, n - 1, { opacity: '0' }));
      requestAnimationFrame(() => place(old, slotOf(old)));
    }, reduced() ? 0 : 360);
  }
  function prev() {
    if (n < 2) return;
    hover = -1;
    const incoming = (cur - 1 + n) % n;
    noAnim(pieces[incoming], () => place(incoming, -1.3, { opacity: '0', z: '200' }));
    cur = incoming;
    requestAnimationFrame(() => { layout(); writeText(true); });
  }
  const step = (dir) => {
    const now = Date.now();
    if (now - busy < 95) return;
    busy = now;
    dir > 0 ? next() : prev();
  };
  function goTo(i) {
    const s = slotOf(i);
    if (!s) return;
    hover = i; layout();
    setTimeout(() => { for (let k = 0; k < s; k++) setTimeout(() => { busy = 0; next(); }, k * 120); }, 260);
  }

  // ---------- 細節面板 ----------
  function photosFor(p) {
    const list = [...(p.images || [])];
    if (p.cutout && list.length < 3) list.push(p.cutout);
    while (list.length < 3 && list.length) list.push(list[list.length - 1]);
    return list.slice(0, 3);
  }
  function paintPanel() {
    const p = items[cur], ph = photosFor(p);
    const names = ['正面', '細節', '更多'];
    root.querySelectorAll('.rl-photo img').forEach((im, k) => {
      if (ph[k]) { im.src = ph[k]; im.alt = `${p.title}（第 ${k + 1} 張）`; }
      im.classList.toggle('on', k === tab);
    });
    root.querySelectorAll('.rl-tabs button').forEach((b, k) => b.setAttribute('aria-selected', String(k === tab)));
    $('[data-t="tabname"]').textContent = names[tab];
    $('[data-t="tabno"]').textContent = `${pad(tab + 1)} / 03`;
    $('[data-t="cap"]').textContent = p.condition ? `狀況：${p.condition}` : (p.description || '').slice(0, 40);
    $('[data-t="href"]').href = opts.productHref?.(p) || '#';
    $('.rl-track b').style.transform = `translateY(${tab * 170}px)`;
  }
  function setDetail(on) {
    if (on === detail) return;
    detail = on; hover = -1; tab = 0;
    root.classList.add('rl-slow');
    setTimeout(() => root.classList.remove('rl-slow'), 760);
    root.classList.toggle('rl-detail', on);
    $('.rl-panel').setAttribute('aria-hidden', String(!on));
    if (on) paintPanel();
    layout();
    if (on && innerWidth <= 860) setTimeout(() => $('.rl-panel').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }), 120);
  }

  // ---------- 按鈕 ----------
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act],[data-tab]');
    if (!t) return;
    if (t.dataset.tab) { tab = +t.dataset.tab; paintPanel(); return; }
    const a = t.dataset.act;
    if (a === 'next') step(1);
    if (a === 'prev') step(-1);
    if (a === 'detail') setDetail(true);
    if (a === 'close') setDetail(false);
    if (a === 'want') opts.onWant?.(items[cur]);
    if (a === 'wish') { opts.onWish?.(items[cur]); paintWish(); }
  });

  // ---------- 滑鼠位置換算 ----------
  const toFrame = (cx, cy) => {
    const r = frame.getBoundingClientRect();
    return [(cx - r.left) / scale, (cy - r.top) / scale];
  };
  function span(i) {
    const { X, S } = pieces[i]._geo, b = box[i];
    const top = railY(X) - 9 * S;
    return { left: X - b.hx * S, right: X + (b.w - b.hx) * S, top, bottom: top + b.h * S };
  }
  function hit(px, py) {
    const f = span(cur);
    if (px > f.left + 30 && px < f.right - 20 && py > f.top + 60 && py < f.bottom) return { i: cur, front: true };
    if (detail) return null;
    for (let s = 1; s < n; s++) {
      const i = (cur + s) % n, sp = span(i);
      if (sp.right - 6 >= px) {
        if (py > sp.top + 40 && py < sp.bottom - 10 && px > f.right - 20) return { i, front: false };
        return null;
      }
    }
    return null;
  }
  const canHover = matchMedia('(hover: hover)').matches;
  stage.addEventListener('mousemove', (e) => {
    if (!canHover) return;
    const h = hit(...toFrame(e.clientX, e.clientY));
    stage.style.cursor = h ? 'pointer' : '';
    const nh = h && !h.front ? h.i : -1;
    if (nh !== hover && !detail) { hover = nh; layout(); }
  });
  stage.addEventListener('mouseleave', () => { stage.style.cursor = ''; if (hover !== -1) { hover = -1; layout(); } });
  stage.addEventListener('click', (e) => {
    if (moved) return;
    const h = hit(...toFrame(e.clientX, e.clientY));
    if (!h) return;
    if (h.front) setDetail(!detail);
    else goTo(h.i);
  });

  // 橫向滾輪（觸控板左右滑）才翻衣服；上下滾輪照常捲動網頁
  let acc = 0;
  stage.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    acc += e.deltaX;
    while (Math.abs(acc) > 40) { step(Math.sign(acc)); acc -= 40 * Math.sign(acc); }
  }, { passive: false });

  // 拖曳 / 手機左右滑
  let x0 = null, moved = false;
  stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; moved = false; });
  stage.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > 36) { moved = true; step(dx < 0 ? 1 : -1); setTimeout(() => { moved = false; }, 50); }
    x0 = null;
  });
  stage.addEventListener('touchmove', (e) => { if (x0 != null) e.stopPropagation(); }, { passive: true });

  // 鍵盤：衣架在畫面上時才接管左右鍵
  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.intersectionRatio > 0.4; }, { threshold: [0, .4, 1] }).observe(stage);
  document.addEventListener('keydown', (e) => {
    if (!visible || e.target.closest('input,textarea,select') || document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    if (e.key === 'Escape' && detail) setDetail(false);
  });

  // ---------- 縮放 ----------
  function fit() {
    const mobile = Math.min(innerWidth, document.documentElement.clientWidth) <= 860;
    root.classList.toggle('rl-mobile', mobile);
    if (mobile && ui.parentElement !== root) root.appendChild(ui);
    if (!mobile && ui.parentElement !== frame) frame.appendChild(ui);
    const r = stage.getBoundingClientRect();
    const vw = r.width, vh = r.height;
    if (mobile) {
      scale = vh / 780;
      fx = Math.min(0, Math.max(vw - 1100 * scale, (vw - 760 * scale) / 2 - 40 * scale));
      fy = vh / 2 - vh / 2 - 20 * scale;
      frame.style.transform = `translate(${fx}px, ${fy}px) scale(${scale})`;
    } else {
      // 畫框內容最右邊到 x≈1420，左邊從 x≈40 開始
      scale = Math.min(vw / 1440, vh / 860);
      fx = (vw - 1440 * scale) / 2; fy = (vh - H * scale) / 2;
      frame.style.transform = `translate(${fx}px, ${fy}px) scale(${scale})`;
    }
  }
  addEventListener('resize', fit);
  new ResizeObserver(() => fit()).observe(root);
  fit();
  layout();
  writeText(false);

  // 進場動畫
  if (!reduced()) {
    root.classList.add('rl-pre');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.classList.remove('rl-pre');
      $('.rl-tube').animate([{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, clipPath: 'inset(0 0% 0 0)' }], { duration: 1000, delay: 100, easing: EASE, fill: 'backwards' });
      pieces.forEach((el, i) => el.animate([{ opacity: 0, translate: '0 -14px' }, { opacity: 1, translate: '0 0' }], { duration: 900, delay: 250 + slotOf(i) * 35, easing: EASE, fill: 'backwards' }));
      root.querySelectorAll('.rl-info > *, .rl-pager, .rl-index, .rl-foot, .rl-hint').forEach((el, k) =>
        el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 1000, delay: 650 + k * 70, easing: EASE, fill: 'backwards' }));
    }));
  }
  return { next: () => step(1), prev: () => step(-1), refreshWish: paintWish };
}
