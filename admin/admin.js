import { getClient, loadSettings, loadProducts, money, esc, CATEGORIES, STATUS } from '/assets/data.js';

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
  await Promise.all([refreshProducts(), refreshSubs(), refreshTraffic()]);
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
    <div class="pi"><div class="pt">${esc(p.title)}</div><div class="pm">#${p.no} ・ ${esc(p.type)} ・ ${esc(p.category)}${p.size ? ' ・ ' + esc(p.size) : ''}${p.featured ? ' ・ 主打' : ''}${p.badge && p.badge !== '-' ? ' ・ 標籤：' + esc(p.badge) : ''}</div></div>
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
    const data = { exported_at: new Date().toISOString(), store: settings.store_name, settings, products: all, subscribers: subs };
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

function setupSettings() {
  const f = $('#sform');
  f.elements.store_name.value = settings.store_name || '';
  f.elements.nav_name.value = settings.nav_name || '';
  f.elements.marquee.value = (settings.marquee || []).join('\n');
  f.elements.ig_url.value = settings.ig_url || '';
  f.elements.line_url.value = settings.line_url || '';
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
        tawk_src: f.elements.tawk_src.value.trim() || null,
        accent: f.elements.accent.value,
        logo_invert: f.elements.logo_invert.checked,
        updated_at: new Date().toISOString(),
      };
      if (newLogo) row.logo_url = await upload(newLogo, 'logo', 'png');
      const { error } = await sb.from('settings').update(row).eq('id', 1);
      if (error) throw error;
      settings = { ...settings, ...row };
      newLogo = null;
      toast('設定已儲存，網站重新整理就會看到');
    } catch (e2) {
      $('#set-err').textContent = `儲存失敗：${e2.message || e2}`;
    } finally {
      busy(btn, false);
    }
  });
}

boot();
