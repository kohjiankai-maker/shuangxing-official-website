// 每一頁共用的部分：側欄、跑馬燈、購買說明、聊天、聯絡對話框
import { loadSettings, applyTheme, esc, wish, loadProducts, money, trackVisit } from './data.js';

const ICON_CHAT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
const ICON_MENU = '<svg width="25" height="13" viewBox="0 0 25 13" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M0 .5h25M0 6.5h25M0 12.5h25"/></svg>';
const ICON_INFO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>';

export async function mountShell({ active = '' } = {}) {
  trackVisit();
  const s = await loadSettings();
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
    </nav>
    <nav class="nav-sub" aria-label="其他">
      <button type="button" class="search-toggle">搜尋</button>
      <button type="button" class="wish-link" id="wish-open">想要清單 <span class="wish-count" id="wish-count"></span></button>
      <a href="${document.getElementById('how') ? '#how' : '/shop.html#how'}">如何購買</a>
      ${s.ig_url ? `<a class="hot" href="${esc(s.ig_url)}" target="_blank" rel="noopener">Instagram</a>` : ''}
      ${s.line_url ? `<a href="${esc(s.line_url)}" target="_blank" rel="noopener">LINE</a>` : ''}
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
      <li><span class="n">2</span><span class="t">私訊我</span><span class="d">用 IG、LINE 或右下角的網站聊天跟我說要哪一件（附上商品編號），我確認還在就幫你保留。</span></li>
      <li><span class="n">3</span><span class="t">轉帳</span><span class="d">我傳轉帳資訊給你，轉好後告訴我帳號末五碼，對帳完成就成交。</span></li>
      <li><span class="n">4</span><span class="t">面交或寄送</span><span class="d">台北可以約面交，其他地方用店到店寄送。滿 NT$2,000 免運。</span></li>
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
  setupSubscribe();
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
    ${s.ig_url ? `<a class="btn" data-go="${esc(s.ig_url)}" href="${esc(s.ig_url)}" target="_blank" rel="noopener">用 IG 私訊</a>` : ''}
    ${s.line_url ? `<a class="btn ghost" href="${esc(s.line_url)}" target="_blank" rel="noopener">用 LINE 聊</a>` : ''}
    ${s.tawk_src ? '<button class="btn accent" data-chat>在網站上直接聊</button>' : ''}
  </div>`;
  document.body.appendChild(dlg);
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('[data-chat]')?.addEventListener('click', () => { dlg.close(); window.openChat(); });

  window.openContact = async (product, intent = 'want') => {
    const text = product.list
      ? `你好，我對這 ${product.list.length} 件有興趣：\n${product.list.map((p) => `#${p.no} ${p.title} ${money(p.price)}`).join('\n')}\n合計 ${money(product.total)}，還有嗎？`
      : intent === 'ask'
        ? `你好，想問一下「${product.title}」（編號 #${product.no}）：`
        : `你好，我對「${product.title}」（編號 #${product.no}）有興趣，還有嗎？`;
    dlg.querySelector('h2').textContent = product.list ? `對這 ${product.list.length} 件有興趣？私訊我` : intent === 'ask' ? '有問題？私訊問我' : '對這件有興趣？私訊我';
    dlg.querySelector('#contact-msg').textContent = text;
    const note = dlg.querySelector('#contact-copied');
    try { await navigator.clipboard.writeText(text); note.textContent = '已幫你複製這段話，私訊時直接貼上就好。'; }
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

  const render = async () => {
    const ids = wish.ids();
    const all = ids.length ? await loadProducts() : [];
    const items = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean);
    // 已經被刪掉的商品順手移除
    ids.filter((id) => !all.some((p) => p.id === id)).forEach((id) => all.length && wish.remove(id));
    const buyable = items.filter((p) => p.status !== 'sold');
    const total = buyable.reduce((t, p) => t + (p.price || 0), 0);
    dlg.innerHTML = `<div class="dlg wish">
      <button class="close" aria-label="關閉">×</button>
      <h2 id="wish-title">想要清單</h2>
      ${items.length ? `<ul class="wish-list">${items.map((p) => `<li${p.status === 'sold' ? ' class="gone"' : ''}>
          <a href="/product.html?id=${encodeURIComponent(p.id)}" class="th">${(p.images?.[0] || p.cutout) ? `<img src="${esc(p.images?.[0] || p.cutout)}" alt="">` : ''}</a>
          <div><a href="/product.html?id=${encodeURIComponent(p.id)}">${esc(p.title)}</a>
            <small>#${p.no} ・ ${p.status === 'sold' ? '已售出' : p.status === 'reserved' ? '保留中' : money(p.price)}</small></div>
          <button class="rm" data-rm="${esc(p.id)}" aria-label="從清單移除 ${esc(p.title)}">×</button></li>`).join('')}</ul>
        <div class="wish-total"><span>${buyable.length} 件</span><b>${money(total)}</b></div>
        ${buyable.length ? '<button class="btn" id="wish-send">私訊詢問這些</button>' : '<p>清單裡的商品都賣掉了，去逛逛新的吧。</p>'}`
      : '<p>還是空的。在商品頁按「加入想要清單」，看好了再一次私訊我。</p><a class="btn ghost" href="/shop.html">去逛逛</a>'}
    </div>`;
    dlg.querySelector('.close').addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { wish.remove(b.dataset.rm); render(); }));
    dlg.querySelector('#wish-send')?.addEventListener('click', () => {
      dlg.close();
      window.openContact({ list: buyable, total });
    });
  };

  document.getElementById('wish-open').addEventListener('click', async () => {
    document.getElementById('side').classList.remove('open', 'searching');
    await render();
    dlg.showModal();
  });
  window.openWish = () => document.getElementById('wish-open').click();
}
