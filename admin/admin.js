import { getClient, loadSettings, loadProducts, loadCollections, loadPromos, rateText, money, esc, CATEGORIES, STATUS } from '/assets/data.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
let sb = null;
let demo = false;
let products = [];
let settings = {};

// ---------- 小工具 ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

function busy(btn, on, label) {
  if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${label || ''}`; }
  else { btn.disabled = false; btn.innerHTML = btn.dataset.label; }
}

function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

// 把照片縮到最長邊 max，轉成 webp / jpeg
async function shrink(src, max, type = 'image/webp', quality = 0.82) {
  const im = await loadImage(src);
  const scale = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * scale);
  c.height = Math.round(im.naturalHeight * scale);
  const ctx = c.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(im, 0, 0, c.width, c.height);
  return {
    blob: await new Promise((r) => c.toBlob(r, type, quality)),
    dataUrl: () => c.toDataURL(type, quality),
  };
}

async function upload(blob, folder, ext = 'webp') {
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}

function storagePath(url) {
  const m = /\/storage\/v1\/object\/public\/media\/(.+)$/.exec(url || '');
  return m ? decodeURIComponent(m[1]) : null;
}

// ---------- 登入 ----------
async function boot() {
  sb = await getClient();
  demo = !sb;
  if (demo) { $('#demo').hidden = false; return enterApp(); }
  const { data } = await sb.auth.getSession();
  if (data.session) return enterApp();
  showLogin();
}

function showLogin() {
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#login-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = e.target.querySelector('button');
    busy(btn, true, '登入中');
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    busy(btn, false);
    if (error) { $('#login-err').textContent = 'Email 或密碼不對，再試一次。'; return; }
    const { data: rows } = await sb.from('admins').select('user_id');
    if (!rows?.length) { $('#login-err').textContent = '這個帳號還沒設成管理員，請照上線說明第 5 步把它加進 admins。'; await sb.auth.signOut(); return; }
    enterApp();
  };
}

async function enterApp() {
  if (!demo) { try { localStorage.setItem('sx-is-admin', '1'); } catch {} }
  $('#login').hidden = true;
  $('#app').hidden = false;
  settings = await loadSettings();
  document.documentElement.style.setProperty('--accent', settings.accent || '#FF6A2B');
  $('[name=category]').innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join('');
  setupNav();
  setupForm();
  setupList();
  setupSettings();
  setupSubs();
  setupSeries();
  setupPromo();
  setupInq();
  await refreshSeries();
  await refreshProducts();
  await Promise.all([refreshSubs(), refreshTraffic(), refreshPromos(), refreshInq()]);
}

$('#logout').addEventListener('click', async () => { if (sb) await sb.auth.signOut(); location.reload(); });

// ---------- 分頁 ----------
function setupNav() {
  $$('.rail > button[data-view]').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
}
function show(view) {
  $$('.rail > button[data-view]').forEach((b) => { if (b.dataset.view !== view) b.removeAttribute('aria-current'); else b.setAttribute('aria-current', 'page'); });
  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
  window.scrollTo(0, 0);
}

// ---------- 上架表單 ----------
let photos = []; // { url?: 已上傳網址, blob?: 新照片, preview: 顯示用 }
let editing = null; // 正在編輯的商品
let cutout = null; // { url?: 已上傳網址, blob?: 新做的去背圖, preview }

function renderThumbs() {
  const ul = $('#thumbs');
  ul.innerHTML = photos.map((p, i) => `<li>
    <img src="${esc(p.preview)}" alt="第 ${i + 1} 張">
    ${i === 0 ? '<span class="cover">封面</span>' : ''}
    <div class="tbtns">
      ${i > 0 ? `<button type="button" data-cover="${i}" aria-label="設成封面"><svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>` : ''}
      <button type="button" data-del="${i}" aria-label="刪掉這張"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div></li>`).join('');
  $$('[data-del]', ul).forEach((b) => b.addEventListener('click', () => { photos.splice(+b.dataset.del, 1); renderThumbs(); }));
  $$('[data-cover]', ul).forEach((b) => b.addEventListener('click', () => { const [p] = photos.splice(+b.dataset.cover, 1); photos.unshift(p); renderThumbs(); }));
  $('#ai-btn').disabled = photos.length === 0;
  $('#cut-auto').disabled = photos.length === 0;
}

function renderCut() {
  const box = $('#cut-box');
  box.innerHTML = cutout ? `<img src="${esc(cutout.preview)}" alt="去背預覽">` : '<span>衣架用去背圖（選用）</span>';
  $('#cut-clear').hidden = !cutout;
}

// 把有透明背景的圖縮到最長邊 1200，存成 webp（保留透明）
async function shrinkCut(src) {
  const { blob } = await shrink(src, 1200, 'image/webp', 0.9);
  return blob;
}

async function autoCut() {
  const msg = $('#cut-msg');
  const btn = $('#cut-auto');
  if (!photos.length) return;
  busy(btn, true, '去背中…');
  msg.textContent = '第一次使用要下載去背工具（約 40 MB），請稍等；之後就會很快。';
  try {
    // IMG.LY 的去背工具，在你的瀏覽器裡執行，照片不會傳到別的地方
    const { removeBackground } = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
    const src = (await shrink(photos[0].preview, 1600, 'image/png', 1)).blob;
    const out = await removeBackground(src, {
      model: 'isnet_quint8',
      output: { format: 'image/png' },
      progress: (key, cur, total) => { if (total) msg.textContent = `下載去背工具中… ${Math.round(cur / total * 100)}%`; },
    });
    const url = URL.createObjectURL(out);
    const blob = await shrinkCut(url);
    URL.revokeObjectURL(url);
    cutout = { blob, preview: URL.createObjectURL(blob) };
    renderCut();
    msg.textContent = '好了！看一下邊緣，覺得不好看就按「不用去背圖」。';
  } catch (e) {
    msg.textContent = `自動去背失敗（${e.message || e}）。可以改用「上傳自己的去背圖」，或不用去背圖。`;
  } finally {
    busy(btn, false);
  }
}

async function addFiles(files) {
  const imgs = [...files].filter((f) => f.type.startsWith('image/'));
  if (!imgs.length) return;
  $('#ai-msg').textContent = `處理 ${imgs.length} 張照片中…`;
  for (const f of imgs) {
    const url = URL.createObjectURL(f);
    try {
      const { blob } = await shrink(url, 1600);
      photos.push({ blob, preview: URL.createObjectURL(blob) });
    } catch { toast(`「${f.name}」讀不出來，換一張試試`); }
    URL.revokeObjectURL(url);
  }
  $('#ai-msg').textContent = '';
  renderThumbs();
}

function fillForm(p) {
  const f = $('#pform');
  for (const k of ['title', 'category', 'size', 'price', 'original_price', 'measurements', 'condition', 'material', 'description', 'badge', 'status']) {
    if (f.elements[k]) f.elements[k].value = p[k] ?? ({ status: 'available', category: CATEGORIES[0] }[k] || '');
  }
  $$('[name=type]', f).forEach((r) => { r.checked = r.value === (p.type || '二手'); });
  f.elements.featured.checked = !!p.featured;
  renderSeriesChecks(p.series || []);
}

function resetForm() {
  editing = null;
  photos = [];
  cutout = null;
  renderCut();
  $('#cut-msg').textContent = '';
  $('#pform').reset();
  fillForm({});
  renderThumbs();
  $('#form-title').textContent = '上架新商品';
  $('#save-btn').textContent = '上架';
  $('#form-reset').hidden = true;
  $('#form-err').textContent = '';
  $('#ai-msg').textContent = '';
}

function editProduct(p) {
  resetForm();
  editing = p;
  photos = (p.images || []).map((url) => ({ url, preview: url }));
  cutout = p.cutout ? { url: p.cutout, preview: p.cutout } : null;
  renderCut();
  fillForm(p);
  renderThumbs();
  $('#form-title').textContent = `編輯 #${p.no} ${p.title}`;
  $('#save-btn').textContent = '儲存修改';
  $('#form-reset').hidden = false;
  show('new');
}

function setupForm() {
  const drop = $('#drop');
  $('#pick').addEventListener('click', () => $('#files').click());
  drop.addEventListener('click', (e) => { if (e.target === drop) $('#files').click(); });
  $('#files').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  document.addEventListener('paste', (e) => { if (!$('#view-new').hidden && e.clipboardData?.files?.length) addFiles(e.clipboardData.files); });
  $('#form-reset').addEventListener('click', resetForm);
  $('#ai-btn').addEventListener('click', runAI);
  $('#cut-auto').addEventListener('click', () => {
    if (demo) { $('#cut-msg').textContent = '示範模式不能去背。上線後按這裡，會用封面照自動做出去背圖。'; return; }
    autoCut();
  });
  $('#cut-pick').addEventListener('click', () => $('#cut-file').click());
  $('#cut-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const url = URL.createObjectURL(f);
    try { const blob = await shrinkCut(url); cutout = { blob, preview: URL.createObjectURL(blob) }; renderCut(); $('#cut-msg').textContent = '已放上你的去背圖。'; }
    catch { $('#cut-msg').textContent = '這張圖讀不出來，換一張試試。'; }
    URL.revokeObjectURL(url);
  });
  $('#cut-clear').addEventListener('click', () => { cutout = null; renderCut(); $('#cut-msg').textContent = ''; });
  $('#pform').addEventListener('submit', saveProduct);
  resetForm();
}

async function runAI() {
  const btn = $('#ai-btn');
  const msg = $('#ai-msg');
  if (demo) { msg.textContent = '示範模式沒有連上 AI。上線後按這裡，AI 會看照片幫你填好名稱、分類、狀況和描述。'; return; }
  busy(btn, true, 'AI 看照片中…');
  msg.textContent = '';
  try {
    const images = [];
    for (const p of photos.slice(0, 3)) images.push((await shrink(p.preview, 768, 'image/jpeg', 0.8)).dataUrl());
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch('/api/describe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ images }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'AI 沒有回應');
    const f = $('#pform');
    const set = (k, v) => { if (v && f.elements[k]) { f.elements[k].value = v; f.elements[k].classList.remove('ai-filled'); void f.elements[k].offsetWidth; f.elements[k].classList.add('ai-filled'); } };
    set('title', out.title); set('category', out.category); set('size', out.size);
    set('material', out.material); set('condition', out.condition); set('description', out.description);
    if (out.type) $$('[name=type]', f).forEach((r) => { r.checked = r.value === out.type; });
    msg.textContent = 'AI 填好了，看一下有沒有要改的，再填售價就能上架。';
    f.elements.price.focus();
  } catch (e) {
    msg.textContent = e.message;
  } finally {
    busy(btn, false);
  }
}

async function saveProduct(e) {
  e.preventDefault();
  const f = e.target;
  const err = $('#form-err');
  err.textContent = '';
  if (!f.elements.title.value.trim()) { err.textContent = '請填商品名稱。'; f.elements.title.focus(); return; }
  if (f.elements.price.value === '') { err.textContent = '請填售價。'; f.elements.price.focus(); return; }
  if (!photos.length) { err.textContent = '至少放一張照片。'; return; }
  if (demo) { toast('示範模式不會儲存。上線後按這裡就會上架。'); return; }

  const btn = $('#save-btn');
  busy(btn, true, '上傳中…');
  try {
    const urls = [];
    for (const p of photos) urls.push(p.url || await upload(p.blob, 'products'));
    const num = (v) => (v === '' ? null : Number(v));
    const row = {
      title: f.elements.title.value.trim(),
      type: f.elements.type.value,
      category: f.elements.category.value,
      size: f.elements.size.value.trim() || null,
      price: num(f.elements.price.value),
      original_price: num(f.elements.original_price.value),
      measurements: f.elements.measurements.value.trim() || null,
      condition: f.elements.condition.value.trim() || null,
      material: f.elements.material.value.trim() || null,
      description: f.elements.description.value.trim() || null,
      badge: f.elements.badge.value.trim() || null,
      status: f.elements.status.value,
      featured: f.elements.featured.checked,
      series: $$('#series-checks input:checked').map((c) => c.value),
      images: urls,
      cutout: cutout ? (cutout.url || await upload(cutout.blob, 'cutouts')) : null,
    };
    if (editing) {
      const { error } = await sb.from('products').update(row).eq('id', editing.id);
      if (error) throw error;
      const removed = [...(editing.images || []).filter((u) => !urls.includes(u)), ...(editing.cutout && editing.cutout !== row.cutout ? [editing.cutout] : [])].map(storagePath).filter(Boolean);
      if (removed.length) await sb.storage.from('media').remove(removed);
      toast(`已儲存 #${editing.no}`);
    } else {
      const { data, error } = await sb.from('products').insert(row).select('no').single();
      if (error) throw error;
      toast(`已上架 #${data.no} ${row.title}`);
    }
    resetForm();
    await refreshProducts();
  } catch (e2) {
    err.textContent = `儲存失敗：${e2.message || e2}`;
  } finally {
    busy(btn, false);
  }
}

// ---------- 商品列表 ----------
function setupList() {
  $('#list-q').addEventListener('input', renderList);
  $('#list-status').addEventListener('change', renderList);
}

async function refreshProducts() {
  try { products = await loadProducts({ includeHidden: true }); }
  catch (e) { toast('商品載入失敗：' + e.message); products = []; }
  renderList();
  renderHome();
  if (typeof series !== 'undefined') renderSeries();
}

function renderList() {
  const q = $('#list-q').value.trim().toLowerCase();
  const st = $('#list-status').value;
  const count = (s) => products.filter((p) => p.status === s).length;
  $('#stats').innerHTML = [['available', '販售中'], ['reserved', '保留中'], ['sold', '已售出']]
    .map(([k, l]) => `<div class="stat"><b>${count(k)}</b>${l}</div>`).join('');

  const list = products.filter((p) => (!st || p.status === st) && (!q || `${p.title} #${p.no}`.toLowerCase().includes(q)));
  const ul = $('#plist');
  if (!list.length) { ul.innerHTML = `<li class="empty">${products.length ? '沒有符合的商品。' : '還沒有商品，到「上架」放第一件吧。'}</li>`; return; }
  ul.innerHTML = list.map((p) => `<li class="prow${p.status === 'sold' || p.status === 'hidden' ? ' dim' : ''}">
    <div class="pth">${(p.images?.[0] || p.cutout) ? `<img src="${esc(p.images?.[0] || p.cutout)}" alt="" loading="lazy">` : ''}</div>
    <div class="pi"><div class="pt">${esc(p.title)}</div><div class="pm">#${p.no} ・ ${esc(p.type)} ・ ${esc(p.category)}${p.size ? ' ・ ' + esc(p.size) : ''}${p.featured ? ' ・ 主打' : ''}${(p.series || []).map((id) => series.find((c) => c.id === id)).filter(Boolean).map((c) => ' ・ ' + esc(c.name)).join('')}${p.badge && p.badge !== '-' ? ' ・ 標籤：' + esc(p.badge) : ''}</div></div>
    <div class="pp">${money(p.price)}</div>
    <select data-id="${p.id}" data-s="${p.status}" aria-label="狀態">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}"${p.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <div class="pa"><button class="btn ghost small" data-edit="${p.id}">編輯</button><button class="btn ghost small" data-rm="${p.id}" aria-label="刪除 ${esc(p.title)}">刪除</button></div>
  </li>`).join('');

  $$('select[data-id]', ul).forEach((s) => s.addEventListener('change', async () => {
    const p = products.find((x) => x.id === s.dataset.id);
    const patch = { status: s.value };
    if (s.value === 'sold') {
      const price = await askSoldPrice(p);
      if (price == null) { s.value = p.status; return; }
      patch.sold_price = price;
    }
    if (demo) { toast('示範模式不會儲存'); s.value = p.status; return; }
    const { data, error } = await sb.from('products').update(patch).eq('id', p.id).select('*').single();
    if (error) { toast('改不了：' + error.message); s.value = p.status; return; }
    Object.assign(p, data);
    toast(s.value === 'sold' ? `#${p.no} 賣出 ${money(p.sold_price)}，已算進本月業績` : `#${p.no} 改成「${STATUS[s.value]}」`);
    renderList();
    renderHome();
  }));
  $$('[data-edit]', ul).forEach((b) => b.addEventListener('click', () => editProduct(products.find((x) => x.id === b.dataset.edit))));
  $$('[data-rm]', ul).forEach((b) => b.addEventListener('click', async () => {
    const p = products.find((x) => x.id === b.dataset.rm);
    if (!confirm(`確定刪除「${p.title}」嗎？照片也會一起刪掉，刪了不能復原。\n\n如果只是賣掉了，改成「已售出」就好。`)) return;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('products').delete().eq('id', p.id);
    if (error) { toast('刪不了：' + error.message); return; }
    const paths = [...(p.images || []), ...(p.cutout ? [p.cutout] : [])].map(storagePath).filter(Boolean);
    if (paths.length) await sb.storage.from('media').remove(paths);
    toast(`已刪除 #${p.no}`);
    await refreshProducts();
  }));
}

function askSoldPrice(p) {
  const dlg = $('#sold-dlg');
  $('#sold-name').textContent = `#${p.no} ${p.title}（售價 ${money(p.price)}）`;
  const input = $('#sold-price');
  input.value = p.price ?? '';
  dlg.showModal();
  input.select();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      const v = input.value;
      resolve(dlg.returnValue === 'ok' && v !== '' ? Number(v) : null);
    }, { once: true });
  });
}

// ---------- 總覽 ----------
const monthKey = (d) => `${d.getFullYear()}-${d.getMonth()}`;
function renderHome() {
  const now = new Date();
  const months = [...Array(6)].map((_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const sold = products.filter((p) => p.status === 'sold' && p.sold_at);
  const byMonth = Object.fromEntries(months.map((m) => [monthKey(m), { n: 0, sum: 0 }]));
  for (const p of sold) {
    const k = monthKey(new Date(p.sold_at));
    if (byMonth[k]) { byMonth[k].n++; byMonth[k].sum += p.sold_price ?? p.price ?? 0; }
  }
  const cur = byMonth[monthKey(months[5])];
  const prev = byMonth[monthKey(months[4])];
  const diff = (a, b, fmt) => {
    if (!b) return a ? '<small>上個月沒有成交</small>' : '<small>&nbsp;</small>';
    const d = a - b;
    return `<small class="${d >= 0 ? 'up' : 'down'}">比上個月 ${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))}</small>`;
  };
  const onSale = products.filter((p) => p.status === 'available');
  const weekNew = products.filter((p) => Date.now() - new Date(p.created_at) < 7 * 864e5 && p.status !== 'hidden').length;
  const stock = onSale.reduce((t, p) => t + (p.price || 0), 0);
  $('#home-title').textContent = `${now.getMonth() + 1} 月總覽`;
  $('#kpis').innerHTML = `
    <div class="kpi main"><span>本月營業額</span><b>${money(cur.sum) || 'NT$0'}</b>${diff(cur.sum, prev.sum, money)}</div>
    <div class="kpi"><span>本月賣出</span><b>${cur.n} 件</b>${diff(cur.n, prev.n, (x) => x + ' 件')}</div>
    <div class="kpi"><span>販售中</span><b>${onSale.length} 件</b><small>總值 ${money(stock) || 'NT$0'}・本週新上架 ${weekNew} 件</small></div>
    <div class="kpi"><span>新品通知訂閱</span><b>${subs.length} 人</b><small>到「訂閱名單」寄信</small></div>`;

  const max = Math.max(1, ...months.map((m) => byMonth[monthKey(m)].sum));
  $('#bars').innerHTML = months.map((m, i) => {
    const v = byMonth[monthKey(m)];
    return `<div class="bar${i === 5 ? ' now' : ''}" title="${m.getMonth() + 1} 月：${v.n} 件，${money(v.sum) || 'NT$0'}">
      <em>${v.sum ? (v.sum >= 10000 ? (v.sum / 1000).toFixed(1) + 'k' : v.sum.toLocaleString('en-US')) : ''}</em>
      <i style="height:${Math.round((v.sum / max) * 100)}%"></i><span>${m.getMonth() + 1} 月</span></div>`;
  }).join('');

  const row = (p, right, sub) => `<li><div class="mth">${p.images?.[0] ? `<img src="${esc(p.images[0])}" alt="" loading="lazy">` : ''}</div>
    <div class="mt">${esc(p.title)}<small>#${p.no}${sub ? ' ・ ' + sub : ''}</small></div><div class="mv">${right}</div></li>`;
  const none = (t) => `<li class="none">${t}</li>`;
  const curSold = sold.filter((p) => monthKey(new Date(p.sold_at)) === monthKey(now)).sort((a, b) => new Date(b.sold_at) - new Date(a.sold_at));
  $('#sold-list').innerHTML = curSold.map((p) => row(p, money(p.sold_price ?? p.price), new Date(p.sold_at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }))).join('') || none('這個月還沒有成交。商品賣掉時，在「商品」把狀態改成「已售出」就會記在這裡。');
  const live = products.filter((p) => p.status === 'available' || p.status === 'reserved');
  $('#top-views').innerHTML = [...live].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5)
    .map((p) => row(p, `${p.views || 0} 次`, money(p.price))).join('') || none('還沒有資料。');
  const days = (p) => Math.floor((Date.now() - new Date(p.created_at)) / 864e5);
  $('#stale').innerHTML = onSale.filter((p) => days(p) >= 30).sort((a, b) => days(b) - days(a)).slice(0, 5)
    .map((p) => row(p, `${days(p)} 天`, money(p.price))).join('') || none('沒有放超過 30 天的商品。');
}

// ---------- 網站流量 ----------
let visits = [];
const tpeDay = (d) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
async function refreshTraffic() {
  const since = tpeDay(new Date(Date.now() - 62 * 864e5));
  if (demo) {
    visits = [];
    const srcs = ['Instagram', 'Facebook', 'Threads', 'LINE', 'Google', '直接造訪', '其他'];
    const w = [9, 4, 3, 2, 2, 5, 1];
    for (let i = 0; i < 62; i++) {
      const day = tpeDay(new Date(Date.now() - i * 864e5));
      const base = 6 + ((i * 7) % 11) + (new Date(Date.now() - i * 864e5).getDay() === 5 ? 14 : 0);
      srcs.forEach((source, k) => { const s = Math.round(base * w[k] / 10); if (s) visits.push({ day, source, sessions: s, pageviews: Math.round(s * 3.4) }); });
    }
  } else {
    const { data, error } = await sb.from('visits').select('*').gte('day', since);
    if (error) { $('#traffic-kpis').innerHTML = `<p class="hint">流量資料讀不到（${esc(error.message)}）。請確認已經跑過第 2 次更新的資料庫設定。</p>`; return; }
    visits = data || [];
  }
  renderTraffic();
}

function renderTraffic() {
  const today = tpeDay(new Date());
  const month = today.slice(0, 7);
  const lastMonth = tpeDay(new Date(new Date(today + 'T00:00:00+08:00').setDate(0))).slice(0, 7);
  const sum = (rows, k) => rows.reduce((t, r) => t + r[k], 0);
  const tRows = visits.filter((v) => v.day === today);
  const mRows = visits.filter((v) => v.day.startsWith(month));
  const dom = today.slice(8, 10); // 只跟上個月的 1 號到同一天比
  const lmRows = visits.filter((v) => v.day.startsWith(lastMonth) && v.day.slice(8, 10) <= dom);
  const ms = sum(mRows, 'sessions'), mp = sum(mRows, 'pageviews'), lms = sum(lmRows, 'sessions');
  const d = ms - lms;
  $('#traffic-kpis').innerHTML = `
    <div class="kpi main"><span>今日工作階段</span><b>${sum(tRows, 'sessions')}</b><small>瀏覽 ${sum(tRows, 'pageviews')} 頁</small></div>
    <div class="kpi"><span>本月工作階段</span><b>${ms.toLocaleString('en-US')}</b>${lms ? `<small class="${d >= 0 ? 'up' : 'down'}">比上個月同期 ${d >= 0 ? '+' : '−'}${Math.abs(d).toLocaleString('en-US')}</small>` : '<small>&nbsp;</small>'}</div>
    <div class="kpi"><span>本月瀏覽頁數</span><b>${mp.toLocaleString('en-US')}</b><small>&nbsp;</small></div>
    <div class="kpi"><span>平均每次看幾頁</span><b>${ms ? (mp / ms).toFixed(1) : '0'}</b><small>越高代表越願意逛</small></div>`;

  const days = [...Array(14)].map((_, i) => tpeDay(new Date(Date.now() - (13 - i) * 864e5)));
  const per = days.map((dd) => sum(visits.filter((v) => v.day === dd), 'sessions'));
  const max = Math.max(1, ...per);
  $('#traffic-bars').innerHTML = days.map((dd, i) => {
    const dow = '日一二三四五六'[new Date(dd + 'T00:00:00+08:00').getDay()];
    return `<div class="bar${i === 13 ? ' now' : ''}" title="${dd}（${dow}）：${per[i]} 個工作階段"><em>${per[i] || ''}</em><i style="height:${Math.round(per[i] / max * 100)}%"></i><span>${dow}</span></div>`;
  }).join('');

  const by = {};
  for (const r of mRows) by[r.source] = (by[r.source] || 0) + r.sessions;
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...list.map((x) => x[1]));
  $('#traffic-src').innerHTML = list.length
    ? list.map(([k, v]) => `<li><span>${esc(k)}</span><span class="sb"><i style="width:${Math.round(v / top * 100)}%"></i></span><b>${v} · ${Math.round(v / ms * 100)}%</b></li>`).join('')
    : '<li class="hint">這個月還沒有資料。網站有人逛之後就會出現。</li>';
}

// ---------- 訂閱名單 ----------
let subs = [];
async function refreshSubs() {
  if (demo) {
    const m = new Date().getMonth() + 1;
    subs = [['amy.chen@example.com', 'Amy', m], ['kai.wu@example.com', '', 3], ['ling@example.com', '小玲', null]]
      .map(([email, name, birth_month], i) => ({ id: i + 1, email, name, birth_month, created_at: new Date(Date.now() - i * 3 * 864e5).toISOString() }));
  } else {
    const { data, error } = await sb.from('subscribers').select('*').order('created_at', { ascending: false });
    if (error) toast('訂閱名單載入失敗：' + error.message);
    subs = data || [];
  }
  renderSubs();
  renderHome();
}

const thisMonth = () => new Date().getMonth() + 1;
function shownSubs() {
  return $('#subs-filter').value === 'bday' ? subs.filter((x) => x.birth_month === thisMonth()) : subs;
}

function renderSubs() {
  const ul = $('#subs-list');
  const list = shownSubs();
  ul.innerHTML = list.length ? list.map((x) => `<li class="srow"><span>${esc(x.email)}${x.name ? `<em>${esc(x.name)}</em>` : ''}${x.birth_month ? `<em class="bm${x.birth_month === thisMonth() ? ' now' : ''}">${x.birth_month} 月生日</em>` : ''}</span>
      <small>${new Date(x.created_at).toLocaleDateString('zh-TW')}</small>
      <button class="btn ghost small" data-unsub="${x.id}" aria-label="刪除 ${esc(x.email)}">刪除</button></li>`).join('')
    : `<li class="empty">${subs.length ? '這個月沒有人生日。' : '還沒有人訂閱。網站「購買說明」下面有訂閱欄位。'}</li>`;
  $$('[data-unsub]', ul).forEach((b) => b.addEventListener('click', async () => {
    const x = subs.find((y) => String(y.id) === b.dataset.unsub);
    if (!confirm(`把 ${x.email} 從名單刪掉？`)) return;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('subscribers').delete().eq('id', x.id);
    if (error) { toast('刪不了：' + error.message); return; }
    toast('已刪除');
    refreshSubs();
  }));
}

async function downloadBackup() {
  const btn = $('#backup-btn');
  busy(btn, true, '準備中…');
  try {
    let all = products;
    if (!demo) {
      const { data, error } = await sb.from('products').select('*').order('no');
      if (error) throw error;
      all = data;
    }
    const data = { exported_at: new Date().toISOString(), store: settings.store_name, settings, products: all, collections: series, promos, subscribers: subs, inquiries: inqs };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `雙星備份-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    try { localStorage.setItem('sx-last-backup', new Date().toISOString()); } catch {}
    toast(`已下載備份：${all.length} 件商品、${subs.length} 位訂閱者`);
  } catch (e) {
    toast('備份失敗：' + (e.message || e));
  } finally {
    busy(btn, false);
  }
}

function setupSubs() {
  $('#backup-btn').addEventListener('click', downloadBackup);
  $('#subs-filter').addEventListener('change', renderSubs);
  $('#subs-copy').addEventListener('click', async () => {
    const list = shownSubs();
    if (!list.length) { toast('名單是空的'); return; }
    try { await navigator.clipboard.writeText(list.map((x) => x.email).join(', ')); toast(`已複製 ${list.length} 個 Email，貼到 Gmail 的密件副本（BCC）`); }
    catch { toast('複製失敗，改用下載 CSV'); }
  });
  $('#subs-csv').addEventListener('click', () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeffemail,稱呼,生日月份,訂閱日期\n' + shownSubs().map((x) => [x.email, x.name, x.birth_month, new Date(x.created_at).toLocaleDateString('zh-TW')].map(q).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `訂閱名單-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  });
}

// ---------- 網站設定 ----------
let newLogo = null;
let newQr = null; // Blob、'remove' 或 null

function setupSettings() {
  const f = $('#sform');
  f.elements.store_name.value = settings.store_name || '';
  f.elements.nav_name.value = settings.nav_name || '';
  f.elements.marquee.value = (settings.marquee || []).join('\n');
  f.elements.ig_url.value = settings.ig_url || '';
  f.elements.line_url.value = settings.line_url || '';
  f.elements.line_id.value = settings.line_id || '';
  f.elements.tawk_src.value = settings.tawk_src || '';
  f.elements.accent.value = settings.accent || '#FF6A2B';
  f.elements.logo_invert.checked = !!settings.logo_invert;
  const logoImg = $('#logo-img');
  logoImg.src = settings.logo_url || '/assets/logo.png';

  const preview = () => {
    const lines = f.elements.marquee.value.split('\n').map((s) => s.trim()).filter(Boolean);
    $('#mq-preview').textContent = lines.join('　　') || '（目前沒有活動，跑馬燈會隱藏）';
    $('#accent-hex').textContent = f.elements.accent.value.toUpperCase();
    document.documentElement.style.setProperty('--accent', f.elements.accent.value);
    logoImg.classList.toggle('invert', !(newLogo || settings.logo_url) || f.elements.logo_invert.checked);
  };
  f.addEventListener('input', preview);
  preview();

  const qrImg = $('#qr-img');
  const paintQr = (src) => {
    qrImg.hidden = !src; if (src) qrImg.src = src;
    $('#qr-empty').hidden = !!src; $('#qr-del').hidden = !src;
  };
  paintQr(settings.line_qr_url);
  $('#qr-pick').addEventListener('click', () => $('#qr-file').click());
  $('#qr-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const { blob } = await shrink(URL.createObjectURL(file), 600, 'image/png', 1);
    newQr = blob;
    paintQr(URL.createObjectURL(blob));
    e.target.value = '';
  });
  $('#qr-del').addEventListener('click', () => { newQr = 'remove'; paintQr(null); });

  $('#logo-pick').addEventListener('click', () => $('#logo-file').click());
  $('#logo-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const { blob } = await shrink(url, 600, 'image/png', 1);
    newLogo = blob;
    logoImg.src = URL.createObjectURL(blob);
    preview();
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (demo) { toast('示範模式不會儲存'); return; }
    const btn = f.querySelector('[type=submit]');
    busy(btn, true, '儲存中…');
    $('#set-err').textContent = '';
    try {
      const row = {
        store_name: f.elements.store_name.value.trim() || '雙星 Vintage & OUTLET',
        nav_name: f.elements.nav_name.value.trim() || null,
        marquee: f.elements.marquee.value.split('\n').map((s) => s.trim()).filter(Boolean),
        ig_url: f.elements.ig_url.value.trim() || null,
        line_url: f.elements.line_url.value.trim() || null,
        line_id: f.elements.line_id.value.trim() || null,
        tawk_src: (f.elements.tawk_src.value.match(/https:\/\/embed\.tawk\.to\/[A-Za-z0-9]+\/[A-Za-z0-9]+/) || [''])[0] || null, // 貼整段程式碼也會自動抓出網址
        accent: f.elements.accent.value,
        logo_invert: f.elements.logo_invert.checked,
        updated_at: new Date().toISOString(),
      };
      if (newLogo) row.logo_url = await upload(newLogo, 'logo', 'png');
      if (newQr === 'remove') row.line_qr_url = null;
      else if (newQr) row.line_qr_url = await upload(newQr, 'logo', 'png');
      const { error } = await sb.from('settings').update(row).eq('id', 1);
      if (error) throw error;
      settings = { ...settings, ...row };
      newLogo = null; newQr = null;
      toast('設定已儲存，網站重新整理就會看到');
    } catch (e2) {
      $('#set-err').textContent = `儲存失敗：${e2.message || e2}`;
    } finally {
      busy(btn, false);
    }
  });
}

// ---------- 系列 ----------
let series = [];
async function refreshSeries() {
  try { series = await loadCollections(); } catch { series = []; }
  renderSeries();
  renderSeriesChecks($$('#series-checks input:checked').map((c) => c.value).length ? $$('#series-checks input:checked').map((c) => c.value) : (editing?.series || []));
  fillPromoSelects();
}

function renderSeriesChecks(sel = []) {
  const box = $('#series-checks');
  if (!box) return;
  box.innerHTML = series.length
    ? series.map((c) => `<label class="chip"><input type="checkbox" value="${esc(c.id)}"${sel.includes(c.id) ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('')
    : '<p class="hint">還沒有系列。到左邊「系列」新增。</p>';
}

function renderSeries() {
  const ul = $('#series-list');
  if (!series.length) { ul.innerHTML = '<li class="empty">還沒有系列。上面輸入名稱就能新增。</li>'; return; }
  ul.innerHTML = series.map((c, i) => {
    const n = products.filter((p) => (p.series || []).includes(c.id) && p.status !== 'hidden').length;
    return `<li class="prow srs">
      <div class="pi"><input class="srs-name" data-name="${esc(c.id)}" value="${esc(c.name)}" maxlength="20" aria-label="系列名稱"><div class="pm">${n} 件商品 ・ <a href="/shop.html?c=${encodeURIComponent(c.id)}" target="_blank" rel="noopener">看網站上的系列頁</a></div></div>
      <label class="check"><input type="checkbox" data-nav="${esc(c.id)}"${c.in_nav ? ' checked' : ''}><span>放在選單</span></label>
      <div class="pa">
        <button class="btn ghost small" data-up="${i}" aria-label="往前移"${i ? '' : ' disabled'}>↑</button>
        <button class="btn ghost small" data-down="${i}" aria-label="往後移"${i < series.length - 1 ? '' : ' disabled'}>↓</button>
        <button class="btn ghost small" data-srm="${esc(c.id)}">刪除</button>
      </div></li>`;
  }).join('');
  const save = async (id, patch, msg) => {
    if (demo) { toast('示範模式不會儲存'); return false; }
    const { error } = await sb.from('collections').update(patch).eq('id', id);
    if (error) { toast('改不了：' + error.message); return false; }
    toast(msg); return true;
  };
  $$('[data-name]', ul).forEach((inp) => inp.addEventListener('change', async () => {
    const v = inp.value.trim();
    if (!v) { inp.value = series.find((c) => c.id === inp.dataset.name).name; return; }
    if (await save(inp.dataset.name, { name: v }, `已改名為「${v}」`)) refreshSeries();
  }));
  $$('[data-nav]', ul).forEach((cb) => cb.addEventListener('change', async () => {
    if (!(await save(cb.dataset.nav, { in_nav: cb.checked }, cb.checked ? '已放上選單' : '已從選單拿掉'))) cb.checked = !cb.checked;
  }));
  const move = async (i, d) => {
    const list = [...series];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    if (demo) { series = list; renderSeries(); return; }
    await Promise.all(list.map((c, k) => sb.from('collections').update({ sort: k }).eq('id', c.id)));
    refreshSeries();
  };
  $$('[data-up]', ul).forEach((b) => b.addEventListener('click', () => move(+b.dataset.up, -1)));
  $$('[data-down]', ul).forEach((b) => b.addEventListener('click', () => move(+b.dataset.down, 1)));
  $$('[data-srm]', ul).forEach((b) => b.addEventListener('click', async () => {
    const c = series.find((x) => x.id === b.dataset.srm);
    if (!confirm(`刪除系列「${c.name}」？商品不會被刪，只是不再屬於這個系列；用到這個系列的活動也會一起刪掉。`)) return;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('collections').delete().eq('id', c.id);
    if (error) { toast('刪不了：' + error.message); return; }
    const affected = products.filter((p) => (p.series || []).includes(c.id));
    await Promise.all(affected.map((p) => sb.from('products').update({ series: p.series.filter((x) => x !== c.id) }).eq('id', p.id)));
    toast('已刪除系列');
    await refreshSeries(); await refreshProducts(); await refreshPromos();
  }));
}

function setupSeries() {
  $('#series-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.elements.name.value.trim();
    if (!name) return;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('collections').insert({ name, in_nav: f.elements.in_nav.checked, sort: series.length });
    if (error) { toast('新增失敗：' + error.message); return; }
    f.reset(); f.elements.in_nav.checked = true;
    toast(`已新增「${name}」，到「上架」編輯商品時勾選它`);
    refreshSeries();
  });
}

// ---------- 活動與彈窗 ----------
let promos = [];
let promoEditing = null;
let newPop = null; // Blob、'remove' 或 null
const collLabel = (id) => (id ? series.find((c) => c.id === id)?.name || '（已刪除的系列）' : '全店');

function fillPromoSelects() {
  const opts = '<option value="">全店（任何商品）</option>' + series.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const f = $('#promo-form');
  if (!f) return;
  const a = f.elements.coll_a.value, b = f.elements.coll_b.value;
  f.elements.coll_a.innerHTML = opts; f.elements.coll_b.innerHTML = opts;
  f.elements.coll_a.value = a; f.elements.coll_b.value = b;
  const pf = $('#pop-form');
  const cur = pf.elements.popup_btn_link.value;
  pf.elements.popup_btn_pick.innerHTML = '<option value="">不用連結</option><option value="/shop.html">全部商品</option>'
    + promos.map((p) => `<option value="/shop.html?p=${esc(p.id)}">活動頁：${esc(p.name)}</option>`).join('')
    + series.map((c) => `<option value="/shop.html?c=${esc(c.id)}">系列：${esc(c.name)}</option>`).join('');
  pf.elements.popup_btn_pick.value = cur;
  if (pf.elements.popup_btn_pick.value !== cur && cur) pf.elements.popup_btn_pick.insertAdjacentHTML('beforeend', `<option value="${esc(cur)}" selected>${esc(cur)}</option>`);
}

async function refreshPromos() {
  try { promos = await loadPromos({ all: true }); } catch { promos = []; }
  fillPromoSelects();
  const today = tpeDay(new Date());
  const state = (p) => !p.active ? ['off', '已關閉'] : p.ends_on && p.ends_on < today ? ['off', '已結束'] : p.starts_on && p.starts_on > today ? ['soon', `${p.starts_on.slice(5).replace('-', '/')} 開始`] : ['on', '進行中'];
  const ul = $('#promo-list');
  ul.innerHTML = promos.length ? promos.map((p) => {
    const [k, l] = state(p);
    return `<li class="prow promo-row">
      <div class="pi"><div class="pt">${esc(p.name)} <span class="pstate ${k}">${l}</span></div>
        <div class="pm"><a href="/shop.html?p=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">看活動頁</a> ・ ${esc(collLabel(p.coll_a))} ＋ ${esc(collLabel(p.coll_b))} ・ ${rateText(p.rate)}${p.starts_on || p.ends_on ? ` ・ ${p.starts_on || '現在'} ～ ${p.ends_on || '不限'}` : ''}</div></div>
      <label class="check"><input type="checkbox" data-pon="${esc(p.id)}"${p.active ? ' checked' : ''}><span>開啟</span></label>
      <div class="pa"><button class="btn ghost small" data-pedit="${esc(p.id)}">編輯</button><button class="btn ghost small" data-prm="${esc(p.id)}">刪除</button></div></li>`;
  }).join('') : '<li class="empty">還沒有活動。</li>';
  $$('[data-pon]', ul).forEach((cb) => cb.addEventListener('change', async () => {
    if (demo) { toast('示範模式不會儲存'); cb.checked = !cb.checked; return; }
    const { error } = await sb.from('promos').update({ active: cb.checked }).eq('id', cb.dataset.pon);
    if (error) { toast('改不了：' + error.message); cb.checked = !cb.checked; return; }
    toast(cb.checked ? '活動開啟了' : '活動關閉了'); refreshPromos();
  }));
  $$('[data-pedit]', ul).forEach((b) => b.addEventListener('click', () => editPromo(promos.find((p) => p.id === b.dataset.pedit))));
  $$('[data-prm]', ul).forEach((b) => b.addEventListener('click', async () => {
    const p = promos.find((x) => x.id === b.dataset.prm);
    if (!confirm(`刪除活動「${p.name}」？`)) return;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('promos').delete().eq('id', p.id);
    if (error) { toast('刪不了：' + error.message); return; }
    toast('已刪除活動'); refreshPromos();
  }));
}

function editPromo(p) {
  const f = $('#promo-form');
  promoEditing = p;
  f.elements.name.value = p.name;
  f.elements.coll_a.value = p.coll_a || '';
  f.elements.coll_b.value = p.coll_b || '';
  f.elements.rate.value = Math.round(Number(p.rate) * 100);
  f.elements.starts_on.value = p.starts_on || '';
  f.elements.ends_on.value = p.ends_on || '';
  $('#promo-save').textContent = '儲存修改';
  $('#promo-cancel').hidden = false;
  f.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetPromo() {
  promoEditing = null;
  $('#promo-form').reset();
  $('#promo-save').textContent = '新增活動';
  $('#promo-cancel').hidden = true;
}

function popRow(f) {
  return {
    popup_on: f.elements.popup_on.checked,
    popup_every_min: f.elements.popup_every_min.value ? Number(f.elements.popup_every_min.value) : null,
    popup_title: f.elements.popup_title.value.trim() || null,
    popup_text: f.elements.popup_text.value.trim() || null,
    popup_btn_text: f.elements.popup_btn_text.value.trim() || null,
    popup_btn_link: f.elements.popup_btn_pick.value || null,
  };
}

function paintPop() {
  const f = $('#pop-form');
  const r = popRow(f);
  const img = newPop === 'remove' ? null : newPop ? URL.createObjectURL(newPop) : settings.popup_img_url;
  $('#pop-del').hidden = !img;
  $('#pop-prev').innerHTML = img ? `<img src="${esc(img)}" alt="" class="pc-poster">${r.popup_btn_link ? '<span class="pc-tap">點海報看活動</span>' : ''}`
    : `<div class="pc-body line">
    ${r.popup_title ? `<b>${esc(r.popup_title)}</b>` : ''}${r.popup_text ? `<p>${esc(r.popup_text)}</p>` : ''}
    ${r.popup_btn_text && r.popup_btn_link ? `<span class="pc-btn">${esc(r.popup_btn_text)}</span>` : ''}
    ${!r.popup_title && !r.popup_text ? '<p class="hint">上傳海報，或填文字卡片，這裡會顯示預覽</p>' : ''}</div>`;
  $('#pop-prev').classList.toggle('is-poster', !!img);
  $('#pop-prev').parentElement.classList.toggle('off', !r.popup_on);
}

function setupPromo() {
  const f = $('#promo-form');
  $('#promo-cancel').addEventListener('click', resetPromo);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rate = Number(f.elements.rate.value);
    if (!(rate >= 50 && rate <= 99)) { toast('折數請填 50～99，例如 88 就是 88 折'); return; }
    const row = {
      name: f.elements.name.value.trim(),
      coll_a: f.elements.coll_a.value || null,
      coll_b: f.elements.coll_b.value || null,
      rate: rate / 100,
      starts_on: f.elements.starts_on.value || null,
      ends_on: f.elements.ends_on.value || null,
    };
    if (row.starts_on && row.ends_on && row.ends_on < row.starts_on) { toast('結束日期要在開始日期之後'); return; }
    if (demo) { toast('示範模式不會儲存'); return; }
    const q = promoEditing ? sb.from('promos').update(row).eq('id', promoEditing.id) : sb.from('promos').insert(row);
    const { error } = await q;
    if (error) { toast('儲存失敗：' + error.message); return; }
    toast(promoEditing ? '活動已更新' : `已新增「${row.name}」`);
    resetPromo(); refreshPromos();
  });

  const sf = $('#ship-form');
  sf.elements.free_ship_min.value = settings.free_ship_min ?? '';
  sf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = sf.elements.free_ship_min.value;
    if (demo) { toast('示範模式不會儲存'); return; }
    const { error } = await sb.from('settings').update({ free_ship_min: v === '' ? null : Number(v) }).eq('id', 1);
    if (error) { toast('儲存失敗：' + error.message); return; }
    settings.free_ship_min = v === '' ? null : Number(v);
    toast(v === '' ? '已取消滿額免運' : `已改成滿 ${money(v)} 免運`);
  });

  const pf = $('#pop-form');
  pf.elements.popup_on.checked = !!settings.popup_on;
  pf.elements.popup_every_min.value = settings.popup_every_min ? String(settings.popup_every_min) : '';
  pf.elements.popup_title.value = settings.popup_title || '';
  pf.elements.popup_text.value = settings.popup_text || '';
  pf.elements.popup_btn_text.value = settings.popup_btn_text || '';
  pf.elements.popup_btn_link.value = settings.popup_btn_link || '';
  fillPromoSelects();
  pf.addEventListener('input', paintPop);
  pf.addEventListener('change', paintPop);
  $('#pop-pick').addEventListener('click', () => $('#pop-file').click());
  $('#pop-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    newPop = (await shrink(URL.createObjectURL(file), 1350, 'image/webp', 0.88)).blob;
    paintPop();
  });
  $('#pop-del').addEventListener('click', () => { newPop = 'remove'; paintPop(); });
  paintPop();
  pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#pop-err').textContent = '';
    const row = popRow(pf);
    if (row.popup_on && !row.popup_title && !row.popup_text && !(newPop && newPop !== 'remove') && !settings.popup_img_url) { $('#pop-err').textContent = '要開啟彈窗的話，請上傳海報，或填文字卡片的標題或內文。'; return; }
    if (demo) { toast('示範模式不會儲存'); return; }
    const btn = pf.querySelector('[type=submit]');
    busy(btn, true, '儲存中…');
    try {
      if (newPop === 'remove') row.popup_img_url = null;
      else if (newPop) row.popup_img_url = await upload(newPop, 'popup');
      row.popup_ver = (settings.popup_ver || 1) + 1;
      const { error } = await sb.from('settings').update(row).eq('id', 1);
      if (error) throw error;
      settings = { ...settings, ...row };
      newPop = null;
      toast(row.popup_on ? '彈窗已更新，客人下次打開網站會看到' : '彈窗已關閉');
    } catch (e2) {
      $('#pop-err').textContent = `儲存失敗：${e2.message || e2}`;
    } finally {
      busy(btn, false);
    }
  });
}

// ---------- 購物車詢問 ----------
let inqs = [];
async function refreshInq() {
  if (demo) {
    const live = products.filter((p) => p.status === 'available');
    inqs = [
      { id: 2, code: 'K7Q2', items: live.slice(0, 2).map(({ id, no, title, price }) => ({ id, no, title, price })), done: false, created_at: new Date(Date.now() - 40 * 60e3).toISOString() },
      { id: 1, code: 'M3TX', items: live.slice(3, 4).map(({ id, no, title, price }) => ({ id, no, title, price })), done: true, created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
    ].map((x) => { const sub = x.items.reduce((t, i) => t + i.price, 0); const dis = x.items.length > 1 ? Math.round(sub * 0.12) : 0; return { ...x, subtotal: sub, discount: dis, total: sub - dis }; });
  } else {
    const { data, error } = await sb.from('inquiries').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) { $('#inq-list').innerHTML = `<li class="empty">讀不到詢問（${esc(error.message)}）。請確認已經跑過第 3 次更新的資料庫設定。</li>`; return; }
    inqs = data || [];
  }
  renderInq();
}

function renderInq() {
  const todo = inqs.filter((x) => !x.done).length;
  const badge = $('#inq-badge');
  badge.hidden = !todo; badge.textContent = todo;
  const list = $('#inq-filter').value === 'todo' ? inqs.filter((x) => !x.done) : inqs;
  const ul = $('#inq-list');
  const when = (d) => new Date(d).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const now = (id) => products.find((p) => p.id === id);
  ul.innerHTML = list.length ? list.map((x) => `<li class="inq${x.done ? ' done' : ''}">
    <div class="inq-head"><b class="inq-code">${esc(x.code)}</b><small>${when(x.created_at)}</small>
      <span class="inq-sum">${x.discount ? `<s>${money(x.subtotal)}</s> ` : ''}<b>${money(x.total)}</b>${x.discount ? `<em>折 ${money(x.discount)}</em>` : ''}</span>
      <button class="btn ${x.done ? 'ghost' : ''} small" data-done="${x.id}">${x.done ? '改回未處理' : '完成'}</button></div>
    <ul>${x.items.map((i) => { const p = now(i.id); const st = !p ? '已刪除' : p.status === 'sold' ? '已售出' : p.status === 'reserved' ? '保留中' : ''; return `<li>#${i.no} ${esc(i.title)}<span>${money(i.price)}${st ? ` <em>${st}</em>` : ''}</span></li>`; }).join('')}</ul>
  </li>`).join('') : `<li class="empty">${inqs.length ? '都處理完了 👍' : '還沒有客人送出購物車。'}</li>`;
  $$('[data-done]', ul).forEach((b) => b.addEventListener('click', async () => {
    const x = inqs.find((y) => String(y.id) === b.dataset.done);
    if (demo) { x.done = !x.done; renderInq(); return; }
    const { error } = await sb.from('inquiries').update({ done: !x.done }).eq('id', x.id);
    if (error) { toast('改不了：' + error.message); return; }
    x.done = !x.done; renderInq();
  }));
}

function setupInq() {
  $('#inq-filter').addEventListener('change', renderInq);
  // 開著後台時，每 2 分鐘看一下有沒有新的詢問
  setInterval(() => { if (!document.hidden) refreshInq(); }, 120000);
}

boot();
