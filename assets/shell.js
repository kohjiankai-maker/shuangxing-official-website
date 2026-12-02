// 每一頁共用的部分：側欄、跑馬燈、購買說明、聊天、聯絡對話框
import { loadSettings, applyTheme, esc, wish, loadProducts, money, trackVisit, loadCollections, loadPromos, priceCart, sendInquiry } from './data.js';

const ICON_CHAT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
const ICON_MENU = '<svg width="25" height="13" viewBox="0 0 25 13" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M0 .5h25M0 6.5h25M0 12.5h25"/></svg>';
const ICON_INFO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>';

// LINE 連結：有填加好友連結就用它，只填 ID 就自動組出來
function lineHref(s) {
  if (s.line_url) return s.line_url;
  const id = (s.line_id || '').trim();
  if (!id) return '';
  return id.startsWith('@') ? `https://line.me/R/ti/p/${encodeURIComponent(id)}` : `https://line.me/ti/p/~${encodeURIComponent(id)}`;
}

export async function mountShell({ active = '' } = {}) {
  trackVisit();
  const [s, collections, promos] = await Promise.all([loadSettings(), loadCollections().catch(() => []), loadPromos().catch(() => [])]);
  s.line_href = lineHref(s);
  s.collections = collections;
  s.promos = promos;
  applyTheme(s);
  const logo = s.logo_url || '/assets/logo.png';
  const nameHtml = esc(s.store_name).replace(/\s+(?=Vintage)/, ' <br>');
  const navLink = (href, label, key) => `<a href="${href}"${active === key ? ' aria-current="page"' : ''}>${label}</a>`;

  const side = document.getElementById('side');
  side.innerHTML = `
    <a class="brand" href="/"><img src="${esc(logo)}" alt=""${s.logo_url ? ` class="custom${s.logo_invert ? ' invert' : ''}"` : ''}><span>${esc(s.nav_name || String(s.store_name).split(/\s+/)[0])}</span></a>
    <button class="menu-btn" aria-label="選單" aria-expanded="false">選單 ${ICON_MENU}</button>
    <nav class="nav-main" aria-label="商品分類">
      ${navLink('/shop.html', '全部商品', 'all')}
      ${navLink('/shop.html?type=二手', '二手', '二手')}
      ${navLink('/shop.html?type=過季新品', '過季新品', '過季新品')}
      ${navLink('/shop.html?cat=鞋與配件', '鞋與配件', '鞋與配件')}
      ${collections.filter((c) => c.in_nav).map((c) => navLink(`/shop.html?c=${encodeURIComponent(c.id)}`, esc(c.name), 'c:' + c.id)).join('')}
      ${promos.map((pr) => `<a class="nav-promo" href="/shop.html?p=${encodeURIComponent(pr.id)}"${active === 'p:' + pr.id ? ' aria-current="page"' : ''}>${esc(pr.name)}</a>`).join('')}
    </nav>
    <nav class="nav-sub" aria-label="其他">
      <button type="button" class="search-toggle">搜尋</button>
      <button type="button" class="wish-link" id="wish-open">購物車 <span class="wish-count" id="wish-count"></span></button>
      <a href="${document.getElementById('how') ? '#how' : '/shop.html#how'}">如何購買</a>
      ${s.ig_url ? `<a class="hot" href="${esc(s.ig_url)}" target="_blank" rel="noopener">Instagram</a>` : ''}
      ${s.line_href ? `<a href="${esc(s.line_href)}" target="_blank" rel="noopener">LINE</a>` : ''}
    </nav>
    <form class="search" action="/shop.html" role="search"><input name="q" placeholder="搜尋商品名稱、編號" aria-label="搜尋商品"></form>`;

  const menuBtn = side.querySelector('.menu-btn');
  menuBtn.addEventListener('click', () => {
    const open = side.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  side.querySelector('.search-toggle').addEventListener('click', () => {
    side.classList.toggle('searching');
    if (side.classList.contains('searching')) side.querySelector('.search input').focus();
  });
  side.querySelectorAll('a[href="#how"]').forEach((a) => a.addEventListener('click', () => side.classList.remove('open')));
  const isHome = document.body.classList.contains('home');
  const paintNav = () => side.classList.toggle('solid', !isHome || scrollY > innerHeight - 120);
  addEventListener('scroll', paintNav, { passive: true });
  paintNav();

  const lines = (s.marquee || []).filter(Boolean);
  const mq = document.getElementById('marquee');
  if (lines.length) {
    const once = lines.map((t) => `<span>${esc(t)}</span>`).join('');
    const reps = Math.max(2, Math.ceil(8 / lines.length)) * 2;
    mq.innerHTML = `<div class="marquee-track" style="--mq-dur:${lines.length * 12}s">${once.repeat(reps)}</div>`;
    mq.setAttribute('aria-label', lines.join('；'));
  } else {
    mq.remove();
  }

  const howEl = document.getElementById('how');
  if (howEl) howEl.innerHTML = `
    <h2>購買說明</h2>
    <ol>
      <li><span class="n">1</span><span class="t">找到喜歡的</span><span class="d">逛逛商品，看好尺寸和狀況。每件只有一件，看上了就早點下手。</span></li>
      <li><span class="n">2</span><span class="t">私訊我</span><span class="d">用右下角的網站聊天或 LINE 跟我說要哪一件（附上商品編號），我確認還在就幫你保留。</span></li>
      <li><span class="n">3</span><span class="t">轉帳</span><span class="d">我傳轉帳資訊給你，轉好後告訴我帳號末五碼，對帳完成就成交。</span></li>
      <li><span class="n">4</span><span class="t">面交或寄送</span><span class="d">台北可以約面交，其他地方用店到店寄送。${s.free_ship_min ? `滿 ${money(s.free_ship_min)} 免運。` : ''}</span></li>
    </ol>
    <form class="sub" id="sub-form" novalidate>
      <h3>新品上架通知</h3>
      <p>留下 Email，每週五上新時寄給你。留生日月份的話，生日那個月會收到小優惠。</p>
      <div class="sub-grid">
        <label>Email（必填）<input id="sub-email" name="email" type="email" inputmode="email" autocomplete="email" required></label>
        <label>怎麼稱呼你（選填）<input name="name" maxlength="30" autocomplete="nickname"></label>
        <label>生日月份（選填）<select name="birth_month"><option value="">不提供</option>${[...Array(12)].map((_, i) => `<option value="${i + 1}">${i + 1} 月</option>`).join('')}</select></label>
      </div>
      <label class="consent"><input type="checkbox" name="consent" required><span>我已閱讀並同意<a href="/privacy.html" target="_blank" rel="noopener">隱私權說明</a>，資料只用來寄新品通知和生日優惠，隨時可以取消。</span></label>
      <button class="btn accent" type="submit">訂閱</button>
      <span class="sub-msg" id="sub-msg" role="status"></span>
    </form>
    <div class="notice">${ICON_INFO}<p><strong>提醒：商品售出後無法退換貨。</strong>因為都是二手或過季商品，下單前請看清楚照片、尺寸和狀況說明，有任何問題先私訊問我。</p></div>`;

  const footEl = document.getElementById('foot');
  if (footEl) footEl.innerHTML = `© ${new Date().getFullYear()} ${esc(s.store_name)}　<a href="/privacy.html">隱私權說明</a>`;

  setupChat(s);
  setupContactDialog(s);
  setupWish(s);
  setupCartWatch(s);
  setupSubscribe();
  setupPopup(s);
  return s;
}

function setupChat(s) {
  const fab = document.createElement('button');
  fab.className = 'chat-fab';
  fab.innerHTML = `${ICON_CHAT}<span>問我</span>`;
  fab.setAttribute('aria-label', '開啟網站聊天');

  if (s.tawk_src) {
    window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();
    window.Tawk_API.customStyle = { visibility: { desktop: { position: 'br', xOffset: 20, yOffset: 20 }, mobile: { position: 'br', xOffset: 16, yOffset: 16 } } };
    const sc = document.createElement('script');
    sc.async = true; sc.src = s.tawk_src; sc.charset = 'UTF-8'; sc.setAttribute('crossorigin', '*');
    document.body.appendChild(sc);
    window.openChat = () => window.Tawk_API?.maximize?.();
    return; // tawk.to 會放自己的聊天按鈕
  }
  // 還沒接 tawk.to 時，按鈕改成打開 IG
  window.openChat = () => s.ig_url && window.open(s.ig_url, '_blank', 'noopener');
  if (s.ig_url) { fab.addEventListener('click', window.openChat); document.body.appendChild(fab); }
}

function setupContactDialog(s) {
  const dlg = document.createElement('dialog');
  dlg.id = 'contact';
  dlg.innerHTML = `<div class="dlg">
    <button class="close" aria-label="關閉">×</button>
    <h2>想要這件？私訊我</h2>
    <p id="contact-msg" style="white-space:pre-line"></p>
    <span class="copied" id="contact-copied"></span>
    ${s.tawk_src ? '<button class="btn" data-chat>在網站上直接聊</button>' : ''}
    ${s.line_href || s.line_qr_url ? `<div class="line-box">
      ${s.line_qr_url ? `<img class="line-qr" src="${esc(s.line_qr_url)}" alt="LINE QR Code，用手機掃描加好友" width="104" height="104">` : ''}
      <div class="line-txt">
        ${s.line_href ? `<a class="btn line" href="${esc(s.line_href)}" target="_blank" rel="noopener">加 LINE 好友聊</a>` : ''}
        ${s.line_id ? `<button type="button" class="line-id" data-copy="${esc(s.line_id)}">LINE ID：<b>${esc(s.line_id)}</b><span>點一下複製</span></button>` : ''}
        ${s.line_qr_url ? '<small class="line-scan">用電腦逛的話，拿手機掃 QR Code 最快</small>' : ''}
      </div>
    </div>` : ''}
    ${!s.tawk_src && !s.line_href && s.ig_url ? `<a class="btn" href="${esc(s.ig_url)}" target="_blank" rel="noopener">用 IG 私訊</a>` : ''}
  </div>`;
  document.body.appendChild(dlg);
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('[data-chat]')?.addEventListener('click', () => { dlg.close(); window.openChat(); });
  dlg.querySelector('[data-copy]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.querySelector('span').textContent = '已複製'; } catch { /* 複製不了就讓客人自己看 */ }
  });

  window.openContact = async (product, intent = 'want') => {
    const text = product.list
      ? `你好，我的購物車編號是 ${product.code}（共 ${product.list.length} 件）：\n${product.list.map((p) => `#${p.no} ${p.title} ${money(p.price)}`).join('\n')}${product.discount ? `\n活動折扣 −${money(product.discount)}` : ''}\n合計 ${money(product.total)}，還有嗎？`
      : intent === 'ask'
        ? `你好，想問一下「${product.title}」（編號 #${product.no}）：`
        : `你好，我對「${product.title}」（編號 #${product.no}）有興趣，還有嗎？`;
    dlg.querySelector('h2').textContent = product.list ? `已送出，購物車編號 ${product.code}` : intent === 'ask' ? '有問題？私訊問我' : '對這件有興趣？私訊我';
    dlg.querySelector('#contact-msg').textContent = text;
    const note = dlg.querySelector('#contact-copied');
    try { await navigator.clipboard.writeText(text); note.textContent = '已幫你複製這段話，開聊天視窗後直接貼上就好。'; }
    catch { note.textContent = '私訊時把上面這段話傳給我就好。'; }
    dlg.showModal();
  };
}

function setupSubscribe() {
  const f = document.getElementById('sub-form');
  if (!f) return;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('sub-msg');
    const btn = f.querySelector('button');
    btn.disabled = true;
    const msgEl = document.getElementById('sub-msg');
    if (!f.elements.consent.checked) { msgEl.textContent = '請先勾選同意隱私權說明。'; btn.disabled = false; return; }
    const { subscribe } = await import('./data.js');
    const r = await subscribe(f.elements.email.value, { name: f.elements.name.value, birth_month: f.elements.birth_month.value });
    btn.disabled = false;
    msg.textContent = {
      ok: '訂閱好了！週五上新會寄信給你。',
      dup: '這個 Email 已經訂閱過了，週五見。',
      bad: 'Email 格式好像不對，再檢查一下。',
      error: '現在訂閱不了，請稍後再試，或直接私訊我。',
    }[r];
    if (r === 'ok') f.reset();
  });
}

function setupWish(s) {
  const countEl = document.getElementById('wish-count');
  const sync = () => { const n = wish.ids().length; countEl.textContent = n ? `(${n})` : ''; };
  sync();
  window.addEventListener('wish-change', sync);
  window.addEventListener('storage', sync);

  const dlg = document.createElement('dialog');
  dlg.className = 'wish-dlg';
  dlg.setAttribute('aria-labelledby', 'wish-title');
  document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  const collName = (id) => s.collections.find((c) => c.id === id)?.name || '全店商品';
  const hintText = (h) => h.need === 'same'
    ? `再挑一件「${collName(h.promo.coll_a)}」，就能享「${h.promo.name}」`
    : `再挑一件「${collName(h.need === 'b' ? h.promo.coll_b : h.promo.coll_a)}」，就能享「${h.promo.name}」`;
  const collLink = (h) => `/shop.html?p=${encodeURIComponent(h.promo.id)}`;

  const render = async () => {
    const ids = wish.ids();
    const all = ids.length ? await loadProducts() : [];
    const items = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean);
    // 已經被刪掉的商品順手移除
    ids.filter((id) => !all.some((p) => p.id === id)).forEach((id) => all.length && wish.remove(id));
    const cart = priceCart(items, s.promos, s);
    dlg.innerHTML = `<div class="dlg wish">
      <button class="close" aria-label="關閉">×</button>
      <h2 id="wish-title">購物車</h2>
      ${items.length ? `<ul class="wish-list">${items.map((p) => `<li${p.status === 'sold' ? ' class="gone"' : ''}>
          <a href="/product.html?id=${encodeURIComponent(p.id)}" class="th">${(p.images?.[0] || p.cutout) ? `<img src="${esc(p.images?.[0] || p.cutout)}" alt="">` : ''}</a>
          <div><a href="/product.html?id=${encodeURIComponent(p.id)}">${esc(p.title)}</a>
            <small>#${p.no} ・ ${p.status === 'sold' ? '已售出' : p.status === 'reserved' ? '保留中' : money(p.price)}</small></div>
          <button class="rm" data-rm="${esc(p.id)}" aria-label="從購物車移除 ${esc(p.title)}">×</button></li>`).join('')}</ul>
        ${cartStatus(cart, s)}
        ${cart.hints.slice(0, 2).map((h) => `<a class="cart-hint" href="${collLink(h)}">${esc(hintText(h))}<span>去挑</span></a>`).join('')}
        <dl class="cart-sum">
          <dt>商品 ${cart.items.length} 件</dt><dd>${money(cart.subtotal)}</dd>
          ${cart.lines.map((l) => `<dt class="off">${esc(l.name)}${l.pairs > 1 ? ` ×${l.pairs}` : ''}</dt><dd class="off">−${money(l.amount)}</dd>`).join('')}
          ${cart.freeShip == null ? '' : `<dt>運費</dt><dd>${cart.freeShip ? '免運' : `再買 ${money(cart.shipGap)} 免運`}</dd>`}
          <dt class="tot">合計</dt><dd class="tot">${money(cart.total)}</dd>
        </dl>
        ${cart.items.length ? '<button class="btn" id="wish-send">送出詢問</button><p class="cart-note">送出後會給你一組購物車編號，私訊時告訴我編號，我就知道你要哪些。不用填任何個人資料。</p>' : '<p>購物車裡的商品都賣掉了，去逛逛新的吧。</p>'}`
      : '<p>購物車是空的。看到喜歡的按「加入購物車」，挑好了再一次送出詢問。</p><a class="btn ghost" href="/shop.html">去逛逛</a>'}
    </div>`;
    dlg.querySelector('.close').addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { wish.remove(b.dataset.rm); render(); }));
    dlg.querySelector('#wish-send')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true; btn.textContent = '送出中…';
      try {
        const code = await sendInquiry(cart);
        dlg.close();
        window.openContact({ list: cart.items, total: cart.total, discount: cart.discount, code });
      } catch (err) {
        btn.disabled = false; btn.textContent = '送出詢問';
        alert('送不出去，請稍後再試，或直接私訊我。');
      }
    });
  };

  document.getElementById('wish-open').addEventListener('click', async () => {
    document.getElementById('side').classList.remove('open', 'searching');
    await render();
    dlg.showModal();
  });
  window.openWish = () => document.getElementById('wish-open').click();
}

// 活動彈窗：後台開啟才顯示；同一個版本每位客人只看一次
function setupPopup(s) {
  if (!s.popup_on || !(s.popup_title || s.popup_text || s.popup_img_url)) return;
  // 已經在彈窗要帶去的那一頁，就不用跳
  try { const t = new URL(s.popup_btn_link || '', location.href); if (s.popup_btn_link && t.pathname === location.pathname && t.search === location.search) return; } catch {}
  const key = 'sx-popup';
  const ver = String(s.popup_ver || 1);
  const every = Number(s.popup_every_min) || 0; // 0＝每個人只跳一次
  try {
    const seen = JSON.parse(localStorage.getItem(key) || 'null');
    if (seen && String(seen.v ?? seen) === ver && (!every || Date.now() - (seen.t || 0) < every * 60000)) return;
  } catch { /* 沒辦法記就照樣顯示 */ }
  const dlg = document.createElement('dialog');
  const poster = !!s.popup_img_url;
  dlg.className = 'pop-dlg' + (poster ? ' poster' : '');
  dlg.setAttribute('aria-label', s.popup_title || '活動');
  dlg.innerHTML = poster ? `<div class="pop">
    <button class="close" aria-label="關閉">×</button>
    ${s.popup_btn_link ? `<a class="pop-poster" href="${esc(s.popup_btn_link)}">` : '<div class="pop-poster">'}<img src="${esc(s.popup_img_url)}" alt="${esc(s.popup_title || '活動海報')}">${s.popup_btn_link ? `</a><span class="pop-tap">點海報看活動</span>` : '</div>'}
  </div>` : `<div class="pop">
    <button class="close" aria-label="關閉">×</button>
    <div class="pop-body">
      ${s.popup_title ? `<h2>${esc(s.popup_title)}</h2>` : ''}
      ${s.popup_text ? `<p>${esc(s.popup_text)}</p>` : ''}
      ${s.popup_btn_text && s.popup_btn_link ? `<a class="btn accent" href="${esc(s.popup_btn_link)}">${esc(s.popup_btn_text)}</a>` : ''}
    </div>
  </div>`;
  document.body.appendChild(dlg);
  const done = () => { try { localStorage.setItem(key, JSON.stringify({ v: ver, t: Date.now() })); } catch {} };
  dlg.addEventListener('close', done);
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('.btn, .pop-poster[href]')?.addEventListener('click', done);
  dlg.tabIndex = -1;
  setTimeout(() => { if (!document.querySelector('dialog[open]') && !document.body.classList.contains('rk-lock')) { dlg.showModal(); dlg.focus(); } }, 1200);
}

// 購物車上方：免運進度條和已享優惠
function cartStatus(cart, s) {
  const min = Number(s.free_ship_min) || 0;
  const pct = min ? Math.min(100, Math.round(cart.total / min * 100)) : 0;
  const chips = [...(cart.freeShip ? ['已免運'] : []), ...cart.lines.map((l) => `已享「${l.name}」`)];
  return `${min ? `<div class="ship-meter${cart.freeShip ? ' full' : ''}">
      <p>${cart.freeShip ? '🎉 已達免運！' : `再買 <b>${money(cart.shipGap)}</b> 就免運`}</p>
      <div class="sm-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="免運進度"><i style="width:${pct}%"></i></div>
    </div>` : ''}
    ${chips.length ? `<div class="cart-chips">${chips.map((c) => `<span>✓ ${esc(c)}</span>`).join('')}</div>` : ''}`;
}

// 加入購物車時：提示進度；剛好達到免運或湊成活動就放彩帶
function setupCartWatch(s) {
  const calc = async () => {
    const ids = wish.ids();
    if (!ids.length) return { n: 0, freeShip: false, pairs: 0, cart: null };
    const all = await loadProducts().catch(() => []);
    const cart = priceCart(ids.map((id) => all.find((p) => p.id === id)).filter(Boolean), s.promos, s);
    return { n: cart.items.length, freeShip: !!cart.freeShip, pairs: cart.lines.reduce((t, l) => t + l.pairs, 0), cart };
  };
  let last = null;
  calc().then((r) => { last = r; });
  window.addEventListener('wish-change', async () => {
    const now = await calc();
    const prev = last || now;
    last = now;
    if (now.n <= prev.n || !now.cart) return; // 只在「加入」時提示
    const c = now.cart;
    const newPair = now.pairs > prev.pairs ? c.lines.find((l) => l.pairs) : null;
    const gotShip = now.freeShip && !prev.freeShip;
    if (newPair || gotShip) confetti();
    const msg = newPair && gotShip ? `🎉 湊成「${newPair.name}」，還達到免運！`
      : newPair ? `🎉 湊成「${newPair.name}」，省 ${money(newPair.amount)}`
      : gotShip ? '🎉 已達免運！'
      : c.freeShip === false ? `已加入購物車・再買 ${money(c.shipGap)} 免運`
      : `已加入購物車（${now.n} 件）`;
    cartToast(msg, s.free_ship_min ? Math.min(100, Math.round(c.total / s.free_ship_min * 100)) : null, newPair || gotShip);
  });
}

function cartToast(msg, pct, party) {
  let t = document.getElementById('cart-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'cart-toast'; t.className = 'cart-toast'; t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.classList.toggle('party', !!party);
  t.innerHTML = `<div class="ct-msg"><span>${esc(msg)}</span>${pct == null ? '' : `<div class="sm-track"><i style="width:${pct}%"></i></div>`}</div><button type="button">看購物車</button>`;
  t.querySelector('button').onclick = () => { t.classList.remove('show'); window.openWish(); };
  t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), party ? 5000 : 3500);
}

// 彩帶：紅、黑、白的小紙片從上面灑下來，1.6 秒後消失
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
  const ctx = c.getContext('2d');
  const colors = [getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#A51C24', '#141414', '#ffffff', '#d9d9d6'];
  const bits = Array.from({ length: 140 }, () => ({
    x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
    vx: (Math.random() - .5) * 26 * dpr, vy: (-Math.random() * 22 - 8) * dpr,
    w: (6 + Math.random() * 6) * dpr, h: (10 + Math.random() * 8) * dpr,
    r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  const step = (t) => {
    const k = (t - t0) / 1600;
    ctx.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += .9 * dpr; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - .6) / .4);
      ctx.fillStyle = b.col; ctx.strokeStyle = 'rgba(0,0,0,.08)';
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2))); ctx.restore();
    }
    if (k < 1) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}
