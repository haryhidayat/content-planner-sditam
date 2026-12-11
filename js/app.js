/* ============================================================
   APLIKASI — Konten Planner SDIT Al-Multazam
   SPA vanilla JS: router hash, optimistic UI, cache localStorage
   ============================================================ */

/* ---------------- STATE ---------------- */
const S = {
  data: { settings: { namaSekolah: 'SDIT Al-Multazam', logo: '', rentangDashboard: 14, rentangPerencanaan: 62 }, tim: [], kategori: [], konten: [] },
  loaded: false,
  loadError: '',
  viewOnly: new URLSearchParams(location.search).get('mode') === 'view',
  base: 'beranda',            // halaman utama aktif (di belakang layer)
  homeTab: 'belum',
  calSel: todayStr(),
  statPeriod: 'bulan',
  pin: sessionStorage.getItem('kp_pin') || '',
  admin: null,                // data khusus admin (email tim, pengingat)
  filters: { q: '', status: '', pj: '', kategori: '', platform: '', format: '' },
  form: null,
  pending: 0,
  lastFetch: 0,
  sheetOpen: false,
  layerRoute: null
};
const CACHE_KEY = 'kp_cache_v1';
const MAIN_ROUTES = ['beranda', 'kalender', 'statistik', 'pengaturan'];

/* ---------------- UTIL ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function safeUrl(u) { return Rules.isUrl(u) ? esc(String(u).trim()) : '#'; }
function uid() { return (crypto.randomUUID && crypto.randomUUID()) || 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
function firstName(n) { return String(n || '').split(' ')[0]; }
function haptic() { try { navigator.vibrate && navigator.vibrate(10); } catch (e) { /* */ } }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function shortUrl(u) { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname : ''); } catch (e) { return u; } }

function cat(name) { return S.data.kategori.find(c => c.nama === name) || { nama: name || '-', warna: '#EEF2EF', ikon: 'tag' }; }
function timOf(id) { return S.data.tim.find(t => t.id === id) || { id, nama: '(Tidak diketahui)', warna: '#9AA8A0' }; }
/** Daftar ID penanggung jawab (satu konten bisa dikerjakan bersama) */
function pjIds(k) { return String((k && k.pj_id) || '').split(',').map(s => s.trim()).filter(Boolean); }
function pjNames(k) { return pjIds(k).map(id => timOf(id).nama).join(', '); }
function avatars(k, max = 3) {
  const ids = pjIds(k), more = ids.length - max;
  return `<span class="avs" title="${esc(pjNames(k))}">${ids.slice(0, max).map(id => avatar(timOf(id))).join('')}${more > 0 ? `<span class="avatar more">+${more}</span>` : ''}</span>`;
}
/** Link hasil konten (kolom baru link_hasil; fallback ke link lama per platform) */
function hasilUrl(k) { return k.link_hasil || k.link_ig || k.link_tiktok || k.link_youtube || ''; }
function avatar(t, cls = '') { return `<span class="avatar ${cls}" style="background:${esc(t.warna)}" title="${esc(t.nama)}">${esc(initials(t.nama))}</span>`; }
function plats(arr) {
  return `<span class="plats">${(arr || []).map(p => { const P = APP_CONST.PLATFORMS.find(x => x.key === p); return P ? `<span class="plat ${P.key}" title="${P.label}">${icon(P.icon)}</span>` : ''; }).join('')}</span>`;
}
function statusOf(k) {
  if (k.terlaksana) return 'done';
  const dt = new Date(k.tanggal + 'T' + (k.jam || '23:59'));
  if (dt < new Date()) {
    // Dicatat SETELAH jadwal tayang lewat = konten susulan, tidak dihitung terlambat
    const dibuat = k.dibuat_pada ? new Date(k.dibuat_pada) : null;
    if (dibuat && !isNaN(dibuat) && dibuat >= dt) return 'susulan';
    return 'late';
  }
  if (k.tanggal === todayStr()) return 'today';
  return 'upcoming';
}
const STATUS_LBL = { done: ['Terlaksana', 'ok'], late: ['Terlambat', 'late'], susulan: ['Susulan', 'sus'], today: ['Hari ini', ''], upcoming: ['Mendatang', ''] };
const CREDIT = `<p class="credit">Developed by <a href="https://www.instagram.com/haryhidayat" target="_blank" rel="noopener">${icon('ig', 14)}@haryhidayat</a></p>`;
function dateLabel(s) {
  const t = todayStr();
  if (s === t) return 'Hari ini';
  if (s === addDays(t, 1)) return 'Besok';
  if (s === addDays(t, -1)) return 'Kemarin';
  const d = parseDate(s);
  return HARI_P[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
}
function sortKonten(list, dir = 1) { return list.sort((a, b) => dir * ((a.tanggal + a.jam).localeCompare(b.tanggal + b.jam))); }
function normalize(d) {
  d.konten = (d.konten || []).map(k => Object.assign({}, k, {
    platform: Array.isArray(k.platform) ? k.platform : String(k.platform || '').split(',').map(s => s.trim()).filter(Boolean),
    link_referensi: Array.isArray(k.link_referensi) ? k.link_referensi : String(k.link_referensi || '').split(/\n+/).map(s => s.trim()).filter(Boolean),
    terlaksana: k.terlaksana === true || String(k.terlaksana).toUpperCase() === 'TRUE'
  }));
  d.tim = (d.tim || []).map(t => Object.assign({}, t, { aktif: t.aktif === true || String(t.aktif).toUpperCase() === 'TRUE' }));
  d.kategori = (d.kategori || []).map(c => Object.assign({}, c, { aktif: c.aktif === true || String(c.aktif).toUpperCase() === 'TRUE' }));
  d.settings = Object.assign({ rentangDashboard: 14, rentangPerencanaan: 62 }, d.settings || {});
  return d;
}

/* ---------------- TOAST ---------------- */
let toastT;
function toast(msg, type = 'ok') {
  const el = $('#toast');
  el.className = 'toast ' + (type === 'error' ? 'error' : '');
  el.innerHTML = icon(type === 'error' ? 'alert' : 'check', 18) + `<span>${esc(msg)}</span>`;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), type === 'error' ? 4200 : 2400);
}

/* ---------------- DATA ---------------- */
function saveCache() { if (!API.DEMO) try { localStorage.setItem(CACHE_KEY, JSON.stringify(S.data)); } catch (e) { /* */ } }
function loadCache() {
  if (API.DEMO) return false;
  try { const d = JSON.parse(localStorage.getItem(CACHE_KEY)); if (d && d.konten) { S.data = normalize(d); S.loaded = true; return true; } } catch (e) { /* */ }
  return false;
}
async function refresh(silent = false) {
  if (S.pending > 0) return;
  try {
    const d = await API.get('getAll');
    if (S.pending > 0) return;           // ada penulisan yang sedang berjalan; jangan timpa
    S.data = normalize(d);
    S.loaded = true; S.loadError = ''; S.lastFetch = Date.now();
    saveCache();
    renderMain(true);
    if (S.layerRoute && S.layerRoute.startsWith('konten/')) renderLayer(S.layerRoute, true);
  } catch (err) {
    S.loadError = err.message;
    if (!S.loaded) renderMain(true);
    if (!silent) toast('Gagal memuat data: ' + err.message, 'error');
  }
}
/** Kirim perubahan ke server dengan optimistic UI. rollback() dipanggil bila gagal. */
async function mutate(action, data, { pin, rollback, ok } = {}) {
  S.pending++;
  try {
    const res = await API.post(action, data, pin);
    if (ok) ok(res);
    saveCache();
    return res;
  } catch (err) {
    if (rollback) rollback(err);
    saveCache();
    toast(err.message, 'error');
    throw err;
  } finally { S.pending--; }
}

/* ============================================================
   ROUTER
   ============================================================ */
function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'beranda';
  return h;
}
function onRoute() {
  const r = parseHash();
  const main = r.split('?')[0];
  if (MAIN_ROUTES.includes(main)) {
    if (S.viewOnly && main === 'pengaturan') { location.replace('#beranda'); return; }
    closeLayer();
    if (S.base !== main || !$('#view').dataset.ready) { S.base = main; renderMain(false); window.scrollTo(0, 0); }
    return;
  }
  // rute layer: konten/ID, form, form/ID, cari
  if (S.viewOnly && r.startsWith('form')) { location.replace('#beranda'); return; }
  if (!$('#view').dataset.ready) renderMain(false);
  openLayer(r);
}
function go(h) { if (location.hash !== '#' + h) location.hash = h; else onRoute(); }
function back() {
  if (history.length > 1 && S.navCount > 0) history.back();
  else location.hash = S.base;
}

/* ---------------- LAYER (halaman penuh di atas) ---------------- */
function openLayer(route) {
  const el = $('#layer');
  S.layerRoute = route;
  renderLayer(route);
  if (el.hidden) {
    el.hidden = false; el.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
    document.body.style.overflow = 'hidden';
  } else el.scrollTop = 0;
}
function closeLayer() {
  const el = $('#layer');
  if (el.hidden) return;
  S.layerRoute = null; S.form = null;
  el.classList.remove('open');
  document.body.style.overflow = '';
  setTimeout(() => { if (!S.layerRoute) { el.hidden = true; el.innerHTML = ''; } }, 330);
}
function renderLayer(route, keepScroll = false) {
  const el = $('#layer');
  const top = el.scrollTop;
  if (route.startsWith('konten/')) el.innerHTML = viewDetail(route.slice(7));
  else if (route.startsWith('form')) { el.innerHTML = viewForm(route); }
  else if (route === 'cari') { el.innerHTML = viewSearch(); setTimeout(() => $('#q')?.focus(), 350); }
  else el.innerHTML = '';
  if (keepScroll) el.scrollTop = top;
  animateBars(el);
}

/* ---------------- SHEET (bottom sheet) ---------------- */
function openSheet(html, onMount) {
  const sh = $('#sheet'), sc = $('#scrim');
  $('#toast').classList.remove('show');            // jangan menutupi isi lembar
  sh.innerHTML = '<div class="grab"></div>' + html;
  sh.hidden = false; sc.hidden = false;
  if (!S.sheetOpen) history.pushState({ sheet: 1 }, '');
  S.sheetOpen = true;
  requestAnimationFrame(() => requestAnimationFrame(() => { sh.classList.add('open'); sc.classList.add('show'); }));
  if (onMount) onMount(sh);
  setTimeout(() => { const f = sh.querySelector('[autofocus]'); if (f) f.focus(); }, 320);
}
function hideSheet() {
  const sh = $('#sheet'), sc = $('#scrim');
  S.sheetOpen = false;
  sh.classList.remove('open'); sc.classList.remove('show');
  setTimeout(() => { if (!S.sheetOpen) { sh.hidden = true; sc.hidden = true; sh.innerHTML = ''; } }, 330);
}
function closeSheet() {
  return new Promise(res => {
    if (!S.sheetOpen) return res();
    if (history.state && history.state.sheet) { S._sheetRes = res; history.back(); }
    else { hideSheet(); res(); }
  });
}
window.addEventListener('popstate', e => {
  if (S.sheetOpen && !(e.state && e.state.sheet)) {
    hideSheet();
    const r = S._sheetRes; S._sheetRes = null; if (r) setTimeout(r, 30);
  }
});
function confirmSheet({ title, text, okText = 'Ya, lanjutkan', danger = false }) {
  return new Promise(res => {
    let done = false;
    openSheet(`<h3>${esc(title)}</h3><p class="lead">${esc(text)}</p>
      <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn ${danger ? 'danger' : 'primary'}" data-sh="yes">${esc(okText)}</button></div>`,
      sh => sh.addEventListener('click', async e => {
        const b = e.target.closest('[data-sh]'); if (!b || done) return; done = true;
        await closeSheet(); res(b.dataset.sh === 'yes');
      }));
  });
}

/* ---------------- PIN ---------------- */
function requirePin(reason = 'Masukkan PIN untuk melanjutkan') {
  if (S.pin) return Promise.resolve(S.pin);
  return new Promise((resolve, reject) => {
    let val = '', busy = false, done = false;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'batal', '0', 'hapus'];
    openSheet(`<div style="text-align:center">
        <div class="empty" style="box-shadow:none;padding:4px 0 0;background:none"><div class="ill">${icon('lock', 28)}</div></div>
        <h3>PIN Koordinator</h3><p class="lead">${esc(reason)}</p></div>
      <div class="pin-dots" id="pinDots">${'<i></i>'.repeat(4)}</div>
      <p class="err-msg" id="pinErr" style="justify-content:center;min-height:20px;margin:-6px 0 10px"></p>
      <div class="keypad">${keys.map(k => `<button class="key ${isNaN(k) ? 'fn' : ''}" data-k="${k}" aria-label="${k}">${k === 'hapus' ? icon('left', 22) : k === 'batal' ? 'Batal' : k}</button>`).join('')}</div>`,
      sh => {
        const dots = () => $$('#pinDots i', sh).forEach((d, i) => d.classList.toggle('f', i < val.length));
        const finish = ok => { if (done) return; done = true; closeSheet().then(() => ok ? resolve(S.pin) : reject(new Error('batal'))); };
        const press = async k => {
          if (busy) return;
          if (k === 'batal') return finish(false);
          if (k === 'hapus') { val = val.slice(0, -1); return dots(); }
          if (val.length >= 4) return;
          val += k; dots(); haptic();
          if (val.length === 4) {
            busy = true; $('#pinErr', sh).textContent = 'Memeriksa…';
            try {
              await API.post('verifyPin', {}, val);
              S.pin = val; sessionStorage.setItem('kp_pin', val); finish(true);
            } catch (err) {
              $('#pinErr', sh).textContent = err.message;
              const d = $('#pinDots', sh); d.classList.add('shake'); setTimeout(() => d.classList.remove('shake'), 400);
              val = ''; dots();
            }
            busy = false;
          }
        };
        sh.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
        sh._keyHandler = e => { if (!S.sheetOpen) return document.removeEventListener('keydown', sh._keyHandler); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('hapus'); };
        document.addEventListener('keydown', sh._keyHandler);
      });
    // bila sheet ditutup dengan tombol kembali / ketuk luar
    const watch = setInterval(() => { if (!S.sheetOpen) { clearInterval(watch); if (!done) { done = true; reject(new Error('batal')); } } }, 300);
  });
}
function forgetPin() { S.pin = ''; S.admin = null; sessionStorage.removeItem('kp_pin'); }
/** Jalankan aksi ber-PIN; bila server bilang PIN salah, minta ulang sekali */
async function withPin(fn, reason) {
  const pin = await requirePin(reason);
  try { return await fn(pin); }
  catch (err) { if (/PIN/i.test(err.message)) forgetPin(); throw err; }
}

/* ============================================================
   RENDER HALAMAN UTAMA
   ============================================================ */
function renderMain(silent) {
  const v = $('#view');
  const r = S.base;
  $$('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.route === r));
  if (!S.loaded) { v.innerHTML = S.loadError ? viewLoadError() : viewSkeleton(); v.dataset.ready = '1'; return; }
  const html = r === 'kalender' ? viewKalender() : r === 'statistik' ? viewStatistik() : r === 'pengaturan' ? viewPengaturan() : viewBeranda();
  v.innerHTML = html + (r === 'pengaturan' ? CREDIT : '');
  v.dataset.ready = '1';
  if (!silent) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
  if (r === 'kalender') mountKalender(silent);
  if (r === 'pengaturan' && S.pin && !S.admin) loadAdmin();
  animateBars(v);
}
function animateBars(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$('[data-w]', root).forEach(el => { el.style.width = el.dataset.w + '%'; });
    $$('[data-sx]', root).forEach(el => { el.style.transform = `scaleX(${el.dataset.sx})`; });
  }));
}
function viewSkeleton() {
  return `<div class="topbar"><div class="skel" style="width:48px;height:48px;border-radius:16px"></div><div class="grow"><div class="skel" style="height:14px;width:50%;margin-bottom:8px"></div><div class="skel" style="height:20px;width:75%"></div></div></div>
  <div class="skel" style="height:140px;margin-bottom:18px"></div><div class="skel" style="height:50px;border-radius:999px;margin-bottom:18px"></div>
  ${'<div class="skel" style="height:118px;margin-bottom:12px"></div>'.repeat(3)}`;
}
function viewLoadError() {
  return `<div class="empty" style="margin-top:30vh"><div class="ill">${icon('alert', 28)}</div><b>Gagal memuat data</b>${esc(S.loadError)}<br><br>
  <button class="btn primary" data-act="reload">${icon('refresh', 18)} Coba lagi</button></div>`;
}
function emptyBox(ic, title, text, btn = '') { return `<div class="empty"><div class="ill">${icon(ic, 28)}</div><b>${esc(title)}</b>${esc(text)}${btn}</div>`; }

/* ---------- Kartu konten ---------- */
function cardHTML(k, { showDate = false } = {}) {
  const c = cat(k.kategori), st = statusOf(k);
  const check = S.viewOnly
    ? (k.terlaksana ? `<span class="check-btn on" aria-label="Terlaksana">${icon('check', 20)}</span>` : '')
    : `<button class="check-btn ${k.terlaksana ? 'on' : ''}" data-check="${esc(k.id)}" aria-pressed="${k.terlaksana}" aria-label="${k.terlaksana ? 'Batalkan terlaksana' : 'Tandai terlaksana'}">${icon('check', 20)}</button>`;
  return `<div class="card ${st === 'late' ? 'late' : ''} ${k.terlaksana ? 'done' : ''}" role="button" tabindex="0" data-open="${esc(k.id)}">
    <div class="card-row">
      <span class="cat-ico" style="background:${esc(c.warna)}">${icon(c.ikon, 20)}</span>
      <span class="card-title">${esc(k.judul)}</span>
      <span class="card-time">${icon('clock', 14)}${showDate ? esc(dateLabel(k.tanggal)) + ' · ' : ''}${esc(k.jam)}</span>
    </div>
    ${k.brief ? `<p class="card-brief">${esc(k.brief)}</p>` : '<div class="card-gap"></div>'}
    <div class="card-foot">${avatars(k)}${plats(k.platform)}<span class="chip">${esc(k.format)}</span>${st === 'late' ? `<span class="chip late">Terlambat</span>` : st === 'susulan' ? `<span class="chip sus">Susulan</span>` : ''}</div>
    ${check}
  </div>`;
}

/* ---------- BERANDA ---------- */
function viewBeranda() {
  const st = S.data.settings, t = todayStr(), hr = new Date().getHours();
  const salam = hr < 11 ? 'Selamat pagi' : hr < 15 ? 'Selamat siang' : hr < 18 ? 'Selamat sore' : 'Selamat malam';
  const ym = t.slice(0, 7);
  const bulanIni = S.data.konten.filter(k => k.tanggal.startsWith(ym));
  const done = bulanIni.filter(k => k.terlaksana).length, total = bulanIni.length;
  const pct = total ? Math.round(done / total * 100) : 0;
  const SEG = 8, segs = Array.from({ length: SEG }, (_, i) => Math.max(0, Math.min(1, pct / 100 * SEG - i)));
  const belum = bulanIni.filter(k => !k.terlaksana);
  const sudah = bulanIni.filter(k => k.terlaksana);
  const tabs = [['belum', 'Belum', belum.length, 'warn'], ['sudah', 'Sudah', sudah.length, 'soft'], ['semua', 'Semua', bulanIni.length, 'soft']];
  const pilih = S.homeTab === 'sudah' ? sudah : S.homeTab === 'semua' ? bulanIni : belum;
  const kosong = {
    belum: ['check', 'Alhamdulillah, semua sudah terlaksana', 'Tidak ada konten bulan ini yang belum dikerjakan.'],
    sudah: ['inbox', 'Belum ada yang terlaksana', 'Centang konten yang sudah tayang agar muncul di sini.'],
    semua: ['calendar', 'Belum ada konten bulan ini', 'Ketuk tombol + untuk menambah konten.']
  }[S.homeTab] || [];
  let list = '';
  if (!pilih.length) list = emptyBox(...kosong);
  else {
    const groups = {};
    sortKonten(pilih.slice()).forEach(k => (groups[k.tanggal] = groups[k.tanggal] || []).push(k));
    list = Object.keys(groups).map(d => `<div class="section-h">${esc(dateLabel(d))} <span class="muted small">· ${groups[d].length} konten</span></div>
      <div class="list">${groups[d].map(k => cardHTML(k)).join('')}</div>`).join('');
  }

  return `<header class="topbar">
      <div class="logo">${st.logo ? `<img src="${esc(st.logo)}" alt="Logo ${esc(st.namaSekolah)}">` : icon('school', 26)}</div>
      <div class="grow"><div class="school">${esc(st.namaSekolah)}</div><div class="hello">${salam}, <b>Tim Media!</b></div></div>
      <button class="icon-btn" data-go="cari" aria-label="Cari konten">${icon('search')}</button>
    </header>
    <section class="progress-card" aria-label="Progres bulan ini">
      <div class="badge-ico">${icon('rocket', 20)}</div>
      <h2>Progres ${BULAN_P[new Date().getMonth()]}</h2>
      <div class="segments">${segs.map(s => `<span><i data-sx="${s}"></i></span>`).join('')}</div>
      <div class="progress-meta"><span>${done}/${total} Konten terlaksana</span><b>${pct}%</b></div>
    </section>
    <div class="tabs" role="tablist" aria-label="Konten bulan ini">${tabs.map(([k, l, n, c]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${S.homeTab === k}">${l} <span class="count ${c}">${n}</span></button>`).join('')}</div>
    <div id="homeList">${list}</div>`;
}

/* ---------- KALENDER ---------- */
function mondayOf(s) { const d = parseDate(s); return addDays(s, -((d.getDay() + 6) % 7)); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 864e5); }
function calRange() {
  const t = todayStr();
  const start = mondayOf(addDays(t, -56));
  const max = addDays(t, Number(S.data.settings.rentangPerencanaan || 62));
  const end = addDays(mondayOf(max), 6);
  return { start, end, max, weeks: Math.round(daysBetween(start, end) / 7) + 1 };
}
function viewKalender() {
  const { start, max, weeks } = calRange();
  const t = todayStr();
  const byDate = {};
  S.data.konten.forEach(k => (byDate[k.tanggal] = byDate[k.tanggal] || []).push(k));
  let wk = '';
  for (let w = 0; w < weeks; w++) {
    let days = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, w * 7 + i), dd = parseDate(d), ks = byDate[d] || [];
      const dots = ks.slice(0, 3).map(k => `<i class="${k.terlaksana ? 'ok' : ''}"></i>`).join('');
      days += `<button class="day ${d === t ? 'today' : ''} ${d === S.calSel ? 'sel' : ''} ${d > max ? 'out' : ''}" data-day="${d}" aria-label="${fmtDate(d, 'long')}, ${ks.length} konten">
        <span class="dn">${HARI[dd.getDay()]}</span><span class="dd">${dd.getDate()}</span><span class="dots">${dots}</span></button>`;
    }
    wk += `<div class="wk">${days}</div>`;
  }
  return `<header class="cal-head">
      <button class="icon-btn" data-act="cal-today" aria-label="Ke hari ini">${icon('calendar')}</button>
      <button class="month-pill" data-act="cal-month">${icon('calendar', 18)}<span id="monthLbl"></span>${icon('down', 18)}</button>
      <button class="icon-btn" data-go="cari" aria-label="Cari konten">${icon('search')}</button>
    </header>
    <div class="week-wrap">
      <div class="week-nav"><button data-act="wk-prev" aria-label="Pekan sebelumnya">${icon('left')}</button><span class="lbl" id="wkLbl"></span><button data-act="wk-next" aria-label="Pekan berikutnya">${icon('right')}</button></div>
      <div class="days" id="days">${wk}</div>
    </div>
    <div id="dayList">${dayListHTML()}</div>`;
}
function dayListHTML() {
  const d = S.calSel, { max } = calRange();
  const ks = sortKonten(S.data.konten.filter(k => k.tanggal === d));
  const addBtn = !S.viewOnly && d <= max && d >= todayStr() ? `<button class="btn soft sm edit-only" data-go="form?d=${d}">${icon('plus', 18)} Tambah</button>` : '';
  const body = ks.length ? `<div class="timeline">${ks.map(k => {
    const c = cat(k.kategori), st = statusOf(k), [lbl, cls] = STATUS_LBL[st];
    return `<div class="tl-row"><div class="tl-time">${esc(k.jam)}</div>
      <button class="tl-card" style="background:${esc(c.warna)}" data-open="${esc(k.id)}">
        <div class="t">${icon(c.ikon, 20)}<span>${esc(k.judul)}</span></div>
        ${k.brief ? `<div class="b">${esc(k.brief)}</div>` : '<div style="height:10px"></div>'}
        <div class="f">${avatars(k)}${plats(k.platform)}${st === 'done' || st === 'late' || st === 'susulan' ? `<span class="chip ${cls}">${st === 'done' ? icon('check', 14) : ''}${lbl}</span>` : `<span class="chip">${esc(k.format)}</span>`}</div>
      </button></div>`;
  }).join('')}</div>` : emptyBox('calendar', 'Belum ada konten', d > max ? 'Tanggal ini di luar rentang perencanaan (± 2 bulan).' : 'Tidak ada jadwal di tanggal ini.');
  return `<div class="day-head"><h3>${esc(fmtDate(d, 'long'))}</h3>${addBtn}</div>${body}`;
}
function mountKalender(silent) {
  const el = $('#days'); if (!el) return;
  const { start, weeks } = calRange();
  const idx = Math.max(0, Math.min(weeks - 1, Math.floor(daysBetween(start, S.calSel) / 7)));
  el.style.scrollBehavior = 'auto';
  el.scrollLeft = idx * el.clientWidth;
  el.style.scrollBehavior = '';
  const upd = () => {
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    const a = addDays(start, i * 7), b = addDays(a, 6), mid = parseDate(addDays(a, 3));
    const pa = parseDate(a), pb = parseDate(b);
    $('#wkLbl').textContent = `${pa.getDate()} ${BULAN[pa.getMonth()]} – ${pb.getDate()} ${BULAN[pb.getMonth()]} ${pb.getFullYear()}`;
    $('#monthLbl').textContent = BULAN_P[mid.getMonth()] + ' ' + mid.getFullYear();
    $('[data-act="wk-prev"]').disabled = i <= 0;
    $('[data-act="wk-next"]').disabled = i >= weeks - 1;
  };
  upd();
  el.addEventListener('scroll', debounce(upd, 60), { passive: true });
}
function selectDay(d) {
  S.calSel = d;
  $$('.day').forEach(b => b.classList.toggle('sel', b.dataset.day === d));
  const dl = $('#dayList'); dl.innerHTML = dayListHTML();
  dl.classList.remove('enter'); void dl.offsetWidth; dl.classList.add('enter');
}

/* ---------- STATISTIK ---------- */
function periodFilter(k) {
  const now = new Date();
  if (S.statPeriod === 'bulan') return k.tanggal.startsWith(toDateStr(now).slice(0, 7));
  if (S.statPeriod === 'lalu') { const p = new Date(now.getFullYear(), now.getMonth() - 1, 1); return k.tanggal.startsWith(toDateStr(p).slice(0, 7)); }
  return true;
}
function periodLabel() {
  const now = new Date();
  if (S.statPeriod === 'bulan') return BULAN_P[now.getMonth()] + ' ' + now.getFullYear();
  if (S.statPeriod === 'lalu') { const p = new Date(now.getFullYear(), now.getMonth() - 1, 1); return BULAN_P[p.getMonth()] + ' ' + p.getFullYear(); }
  return 'Semua Periode';
}
function computeStats() {
  const ks = S.data.konten.filter(periodFilter);
  const kpi = { total: ks.length, done: 0, belum: 0, late: 0 };
  ks.forEach(k => { const s = statusOf(k); if (s === 'done') kpi.done++; else if (s === 'late') kpi.late++; else kpi.belum++; });
  const agg = (keyFn, keys) => {
    const m = {}; keys.forEach(x => m[x] = { total: 0, done: 0 });
    ks.forEach(k => [].concat(keyFn(k)).forEach(x => { m[x] = m[x] || { total: 0, done: 0 }; m[x].total++; if (k.terlaksana) m[x].done++; }));
    return Object.entries(m).map(([key, v]) => ({ key, ...v, pct: v.total ? Math.round(v.done / v.total * 100) : 0 }));
  };
  const pj = agg(k => pjIds(k), S.data.tim.filter(t => t.aktif).map(t => t.id))
    .sort((a, b) => b.pct - a.pct || b.done - a.done || b.total - a.total || timOf(a.key).nama.localeCompare(timOf(b.key).nama));
  const kat = agg(k => k.kategori, []).sort((a, b) => b.total - a.total);
  const pl = agg(k => k.platform, APP_CONST.PLATFORMS.map(p => p.key));
  return { ks, kpi, pj, kat, pl };
}
function barRow(label, r) {
  const d = r.total ? r.done / r.total * 100 : 0, p = r.total ? 100 - d : 0;
  return `<div class="bar-row"><div class="top"><span class="name">${label}</span><span class="val">${r.done}/${r.total} <small>· ${r.pct}%</small></span></div>
    <div class="bar" role="img" aria-label="${r.done} dari ${r.total} terlaksana"><span class="d" data-w="${d}"></span><span class="p" data-w="${p}"></span></div></div>`;
}
function viewStatistik() {
  const { kpi, pj, kat, pl } = computeStats();
  const per = [['bulan', 'Bulan Ini'], ['lalu', 'Bulan Lalu'], ['semua', 'Semua']];
  const legend = `<div class="legend"><span><i style="background:var(--primary)"></i>Terlaksana</span><span><i style="background:#F8C99D"></i>Belum</span></div>`;
  return `<header class="topbar"><div class="grow"><h1 class="page-title">Statistik</h1><div class="muted small">${esc(periodLabel())}</div></div>
      <button class="btn soft sm" data-act="excel">${icon('download', 18)} Excel</button></header>
    <div class="tabs" role="tablist">${per.map(([k, l]) => `<button class="tab" role="tab" data-period="${k}" aria-selected="${S.statPeriod === k}">${l}</button>`).join('')}</div>
    <div class="kpis">
      <div class="kpi"><div class="n">${kpi.total}</div><div class="l"><i style="background:#9AA8A0"></i>Total konten</div></div>
      <div class="kpi"><div class="n" style="color:var(--primary-strong)">${kpi.done}</div><div class="l"><i style="background:var(--primary)"></i>Terlaksana</div></div>
      <div class="kpi"><div class="n">${kpi.belum}</div><div class="l"><i style="background:#F8C99D"></i>Belum</div></div>
      <div class="kpi"><div class="n" style="color:var(--accent-text)">${kpi.late}</div><div class="l"><i style="background:var(--accent-strong)"></i>Terlambat</div></div>
    </div>
    <section class="box"><div class="box-h"><span class="l">${icon('users', 20)} Per Penanggung Jawab</span></div>${legend}
      <div class="bars">${pj.length ? pj.map(r => { const t = timOf(r.key); return barRow(`${avatar(t)}<span>${esc(t.nama)}</span>`, r); }).join('') : '<p class="muted">Belum ada data.</p>'}</div></section>
    <section class="box"><div class="box-h"><span class="l">${icon('tag', 20)} Per Kategori</span></div>
      <div class="bars">${kat.length ? kat.map(r => { const c = cat(r.key); return barRow(`<span class="cat-ico" style="width:28px;height:28px;border-radius:9px;background:${esc(c.warna)}">${icon(c.ikon, 15)}</span><span>${esc(c.nama)}</span>`, r); }).join('') : '<p class="muted">Belum ada konten di periode ini.</p>'}</div></section>
    <section class="box"><div class="box-h"><span class="l">${icon('layers', 20)} Per Platform</span></div>
      <div class="bars">${pl.map(r => { const P = APP_CONST.PLATFORMS.find(p => p.key === r.key); return barRow(`<span class="plat ${r.key}">${icon(P.icon)}</span><span>${P.label}</span>`, r); }).join('')}</div></section>`;
}
function loadScript(src) {
  return new Promise((res, rej) => {
    if ($(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat modul Excel'));
    document.head.appendChild(s);
  });
}
async function exportExcel(btn) {
  const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" style="border-color:rgba(47,125,87,.3);border-top-color:var(--primary-strong)"></span> Menyiapkan';
  try {
    await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    const { ks, pj } = computeStats();
    const rekap = pj.map((r, i) => ({ No: i + 1, 'Penanggung Jawab': timOf(r.key).nama, 'Total Konten': r.total, Terlaksana: r.done, Belum: r.total - r.done, 'Persentase (%)': r.pct }));
    const daftar = sortKonten(ks.slice()).map((k, i) => ({
      No: i + 1, Tanggal: k.tanggal, Jam: k.jam, Judul: k.judul, Kategori: k.kategori, Format: k.format, Platform: k.platform.join(', '),
      'Penanggung Jawab': pjNames(k), Status: STATUS_LBL[statusOf(k)][0], 'Link Hasil': hasilUrl(k), Keterangan: k.brief || ''
    }));
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(rekap); ws1['!cols'] = [{ wch: 5 }, { wch: 32 }, { wch: 13 }, { wch: 12 }, { wch: 8 }, { wch: 15 }];
    const ws2 = XLSX.utils.json_to_sheet(daftar); ws2['!cols'] = [{ wch: 5 }, { wch: 11 }, { wch: 7 }, { wch: 40 }, { wch: 22 }, { wch: 15 }, { wch: 20 }, { wch: 28 }, { wch: 12 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Rekap PJ');
    XLSX.utils.book_append_sheet(wb, ws2, 'Daftar Konten');
    XLSX.writeFile(wb, `Laporan Konten ${S.data.settings.namaSekolah} - ${periodLabel()}.xlsx`);
    toast('Laporan Excel diunduh');
  } catch (err) { toast(err.message, 'error'); }
  btn.disabled = false; btn.innerHTML = old;
}

/* ---------- PENGATURAN ---------- */
async function loadAdmin() {
  if (S.adminLoading) return;
  S.adminLoading = true;
  try {
    S.admin = await API.post('getAdmin', {}, S.pin);
    if (S.base === 'pengaturan' && !S.layerRoute) renderMain(true);
  } catch (err) {
    if (/PIN/i.test(err.message)) { forgetPin(); renderMain(true); }
    toast(err.message, 'error');
  } finally { S.adminLoading = false; }
}
function viewPengaturan() {
  if (!S.pin) {
    setTimeout(() => { if (S.base === 'pengaturan' && !S.sheetOpen && !S.pin) unlockSettings(); }, 380);
    return `<header class="topbar"><div class="grow"><h1 class="page-title">Pengaturan</h1></div></header>
      ${emptyBox('lock', 'Halaman ini terkunci', 'Hanya koordinator yang memegang PIN yang bisa mengubah pengaturan.', `<br><br><button class="btn primary" data-act="unlock">${icon('key', 18)} Masukkan PIN</button>`)}`;
  }
  const st = S.data.settings, a = S.admin;
  const viewUrl = location.origin + location.pathname + '?mode=view';
  const tim = a ? a.tim : S.data.tim;
  const jamOpts = Array.from({ length: 17 }, (_, i) => pad(i + 5)).map(h => `<option value="${h}" ${a && a.jamPengingat === h ? 'selected' : ''}>${h}.00 WIB</option>`).join('');
  return `<header class="topbar"><div class="grow"><h1 class="page-title">Pengaturan</h1><div class="muted small">${API.DEMO ? 'Mode Demo' : 'Terhubung ke Google Sheets'}</div></div>
      <button class="icon-btn" data-act="lock" aria-label="Kunci pengaturan">${icon('lock')}</button></header>

    <section class="box"><div class="box-h"><span class="l">${icon('school', 20)} Identitas Sekolah</span></div>
      <div class="logo-up field"><div class="logo">${st.logo ? `<img src="${esc(st.logo)}" alt="Logo">` : icon('school', 28)}</div>
        <div><label class="btn soft sm" for="logoFile">${icon('image', 18)} ${st.logo ? 'Ganti' : 'Unggah'} Logo</label>
        <input type="file" id="logoFile" accept="image/*" hidden><div class="hint">PNG/JPG, otomatis diperkecil</div></div></div>
      <div class="field" style="margin-bottom:10px"><label class="label" for="namaSekolah">Nama sekolah</label>
        <input class="input" id="namaSekolah" value="${esc(st.namaSekolah)}" maxlength="60"></div>
      <button class="btn primary block" data-act="save-nama">Simpan Nama</button></section>

    <section class="box"><div class="box-h"><span class="l">${icon('users', 20)} Tim Media <span class="count soft">${tim.filter(t => t.aktif).length}</span></span>
      <button class="btn soft sm" data-act="tim-add">${icon('plus', 18)} Tambah</button></div>
      ${tim.map(t => `<div class="set-item ${t.aktif ? '' : 'off'}">${avatar(t, 'lg')}<div class="grow"><div class="nm">${esc(t.nama)}</div><div class="sub">${a ? esc(t.email || 'Email belum diisi') : 'Memuat email…'}</div></div>
        <button class="icon-btn plain" data-act="tim-edit" data-id="${esc(t.id)}" aria-label="Ubah ${esc(t.nama)}">${icon('edit', 20)}</button>
        <label class="switch" title="Aktif"><input type="checkbox" data-act="tim-aktif" data-id="${esc(t.id)}" ${t.aktif ? 'checked' : ''} aria-label="Aktifkan ${esc(t.nama)}"><span></span></label></div>`).join('')}
      <p class="hint">Anggota yang dinonaktifkan tidak muncul di form, tapi tetap ada di statistik lama.</p></section>

    <section class="box"><div class="box-h"><span class="l">${icon('tag', 20)} Kategori</span><button class="btn soft sm" data-act="kat-add">${icon('plus', 18)} Tambah</button></div>
      ${S.data.kategori.map((c, i) => `<div class="set-item ${c.aktif ? '' : 'off'}"><span class="cat-ico" style="background:${esc(c.warna)}">${icon(c.ikon, 20)}</span><div class="grow"><div class="nm">${esc(c.nama)}</div></div>
        <button class="icon-btn plain" data-act="kat-edit" data-i="${i}" aria-label="Ubah ${esc(c.nama)}">${icon('edit', 20)}</button>
        <label class="switch"><input type="checkbox" data-act="kat-aktif" data-i="${i}" ${c.aktif ? 'checked' : ''} aria-label="Aktifkan ${esc(c.nama)}"><span></span></label></div>`).join('')}</section>

    <section class="box"><div class="box-h"><span class="l">${icon('bell', 20)} Pengingat Email H-1</span>
      <label class="switch"><input type="checkbox" data-act="rem-aktif" ${a && a.pengingatAktif ? 'checked' : ''} ${a ? '' : 'disabled'} aria-label="Aktifkan pengingat"><span></span></label></div>
      <p class="hint" style="margin-top:0">Email dikirim ke penanggung jawab sehari sebelum jadwal tayang. Email berakhiran <b>@contoh.invalid</b> otomatis dilewati.</p>
      <div class="row2"><div><label class="label" for="jamRem">Jam kirim</label><select class="select input" id="jamRem" data-act="rem-jam" ${a ? '' : 'disabled'}>${jamOpts}</select></div>
      <div style="display:flex;align-items:flex-end"><button class="btn ghost block" data-act="test-email">${icon('send', 18)} Email uji</button></div></div></section>

    <section class="box"><div class="box-h"><span class="l">${icon('eye', 20)} Link Kepala Sekolah</span></div>
      <p class="hint" style="margin-top:0">Kepala Sekolah bisa melihat semua jadwal & statistik tanpa bisa mengubah apa pun.</p>
      <input class="input" readonly value="${esc(viewUrl)}" id="viewUrl" style="font-size:13.5px">
      <div class="row2" style="margin-top:10px"><button class="btn soft" data-act="copy-view">${icon('copy', 18)} Salin</button>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Assalamu\'alaikum, berikut link pantauan Konten Planner ' + st.namaSekolah + ':\n' + viewUrl)}">${icon('wa', 18)} Kirim WA</a></div></section>

    <section class="box"><div class="box-h"><span class="l">${icon('key', 20)} Keamanan</span></div>
      <button class="btn ghost block" data-act="change-pin">${icon('lock', 18)} Ganti PIN</button>
      <div class="row2" style="margin-top:10px"><button class="btn soft" data-act="reload">${icon('refresh', 18)} Muat Ulang</button>
      ${API.DEMO ? `<button class="btn danger" data-act="reset-demo">${icon('trash', 18)} Reset Demo</button>` : `<span></span>`}</div></section>
    <p class="muted small" style="text-align:center;margin-bottom:0">Konten Planner · ${esc(st.namaSekolah)}</p>`;
}
async function unlockSettings() {
  try { await requirePin('Masukkan PIN untuk membuka Pengaturan'); renderMain(true); }
  catch (e) { /* batal */ }
}
function timSheet(t) {
  const isNew = !t;
  t = t || { nama: '', email: '' };
  openSheet(`<h3>${isNew ? 'Tambah Anggota' : 'Ubah Anggota'}</h3><p class="lead">Nama akan muncul sebagai pilihan penanggung jawab.</p>
    <div class="field"><label class="label" for="tNama">Nama lengkap</label><input class="input" id="tNama" value="${esc(t.nama)}" maxlength="60" autofocus></div>
    <div class="field"><label class="label" for="tEmail">Email <span class="opt">untuk pengingat</span></label><input class="input" id="tEmail" type="email" inputmode="email" value="${esc(t.email || '')}" placeholder="nama@gmail.com"></div>
    <p class="err-msg" id="tErr"></p>
    <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn primary" data-sh="yes">Simpan</button></div>`,
    sh => sh.addEventListener('click', async e => {
      const b = e.target.closest('[data-sh]'); if (!b) return;
      if (b.dataset.sh === 'no') return closeSheet();
      const nama = $('#tNama', sh).value.trim(), email = $('#tEmail', sh).value.trim();
      if (!nama) return ($('#tErr', sh).textContent = 'Nama wajib diisi');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ($('#tErr', sh).textContent = 'Format email tidak valid');
      const list = clone(S.admin ? S.admin.tim : S.data.tim);
      if (isNew) {
        const n = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0) + 1;
        list.push({ id: 'PJ' + String(n).padStart(3, '0'), nama, email, warna: APP_CONST.AVATARS[(n - 1) % 10], aktif: true });
      } else Object.assign(list.find(x => x.id === t.id), { nama, email });
      await saveTim(list, b);
    }));
}
async function saveTim(list, btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; }
  try {
    const res = await withPin(pin => mutate('saveTim', list, { pin }));
    S.admin = Object.assign(S.admin || {}, { tim: res });
    S.data.tim = res.map(({ email, ...t }) => t);
    saveCache();
    await closeSheet(); renderMain(true); toast('Data tim tersimpan');
  } catch (err) { if (btn) { btn.disabled = false; btn.textContent = 'Simpan'; } renderMain(true); }
}
function katSheet(i) {
  const isNew = i == null;
  const c = isNew ? { nama: '', warna: APP_CONST.PASTELS[0], ikon: 'tag' } : clone(S.data.kategori[i]);
  openSheet(`<h3>${isNew ? 'Tambah Kategori' : 'Ubah Kategori'}</h3>
    <div class="field"><label class="label" for="kNama">Nama kategori</label><input class="input" id="kNama" value="${esc(c.nama)}" maxlength="40" autofocus></div>
    <div class="field"><div class="label">Warna</div><div class="swatches">${APP_CONST.PASTELS.map(w => `<button class="swatch" style="background:${w}" data-w="${w}" aria-pressed="${w === c.warna}" aria-label="Warna ${w}"></button>`).join('')}</div></div>
    <div class="field"><div class="label">Ikon</div><div class="chips">${APP_CONST.CAT_ICONS.map(ic => `<button class="ico-pick" data-ic="${ic}" aria-pressed="${ic === c.ikon}" aria-label="Ikon ${ic}">${icon(ic, 20)}</button>`).join('')}</div></div>
    <p class="err-msg" id="kErr"></p>
    <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn primary" data-sh="yes">Simpan</button></div>`,
    sh => sh.addEventListener('click', async e => {
      const sw = e.target.closest('[data-w]'); if (sw && sw.classList.contains('swatch')) { c.warna = sw.dataset.w; $$('.swatch', sh).forEach(x => x.setAttribute('aria-pressed', x === sw)); return; }
      const ip = e.target.closest('[data-ic]'); if (ip) { c.ikon = ip.dataset.ic; $$('.ico-pick', sh).forEach(x => x.setAttribute('aria-pressed', x === ip)); return; }
      const b = e.target.closest('[data-sh]'); if (!b) return;
      if (b.dataset.sh === 'no') return closeSheet();
      const nama = $('#kNama', sh).value.trim();
      if (!nama) return ($('#kErr', sh).textContent = 'Nama wajib diisi');
      if (S.data.kategori.some((x, j) => j !== i && x.nama.toLowerCase() === nama.toLowerCase())) return ($('#kErr', sh).textContent = 'Nama kategori sudah ada');
      const list = clone(S.data.kategori);
      if (isNew) list.push({ nama, warna: c.warna, ikon: c.ikon, aktif: true });
      else list[i] = Object.assign(list[i], { asal: list[i].nama, nama, warna: c.warna, ikon: c.ikon });
      await saveKategori(list, b);
    }));
}
async function saveKategori(list, btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; }
  try {
    const res = await withPin(pin => mutate('saveKategori', list, { pin }));
    list.forEach(c => { if (c.asal && c.asal !== c.nama) S.data.konten.forEach(k => { if (k.kategori === c.asal) k.kategori = c.nama; }); });
    S.data.kategori = res; saveCache();
    await closeSheet(); renderMain(true); toast('Kategori tersimpan');
  } catch (err) { if (btn) { btn.disabled = false; btn.textContent = 'Simpan'; } renderMain(true); }
}
async function saveSetting(patch, msg = 'Pengaturan tersimpan') {
  try {
    const res = await withPin(pin => mutate('saveSettings', Object.assign({ appUrl: location.origin + location.pathname }, patch), { pin }));
    Object.assign(S.data.settings, res.settings || {});
    if (S.admin) Object.assign(S.admin, res.admin || {});
    saveCache(); renderMain(true); toast(msg);
  } catch (e) { renderMain(true); }
}
function changePinSheet() {
  openSheet(`<h3>Ganti PIN</h3><p class="lead">PIN terdiri dari 4 angka.</p>
    <div class="field"><label class="label" for="p0">PIN lama</label><input class="input" id="p0" type="password" inputmode="numeric" maxlength="4" autocomplete="off" autofocus></div>
    <div class="row2"><div class="field"><label class="label" for="p1">PIN baru</label><input class="input" id="p1" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div>
    <div class="field"><label class="label" for="p2">Ulangi PIN baru</label><input class="input" id="p2" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div></div>
    <p class="err-msg" id="pErr"></p>
    <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn primary" data-sh="yes">Simpan PIN</button></div>`,
    sh => sh.addEventListener('click', async e => {
      const b = e.target.closest('[data-sh]'); if (!b) return;
      if (b.dataset.sh === 'no') return closeSheet();
      const [p0, p1, p2] = ['#p0', '#p1', '#p2'].map(s => $(s, sh).value.trim());
      const err = m => ($('#pErr', sh).textContent = m);
      if (!/^\d{4}$/.test(p1)) return err('PIN baru harus 4 angka');
      if (p1 !== p2) return err('Ulangan PIN baru tidak sama');
      b.disabled = true; b.innerHTML = '<span class="spin"></span>';
      try {
        await API.post('changePin', { newPin: p1 }, p0);
        S.pin = p1; sessionStorage.setItem('kp_pin', p1);
        await closeSheet(); toast('PIN berhasil diganti');
      } catch (ex) { err(ex.message); b.disabled = false; b.textContent = 'Simpan PIN'; }
    }));
}
function testEmailSheet() {
  openSheet(`<h3>Kirim Email Uji</h3><p class="lead">Contoh email pengingat akan dikirim ke alamat ini.</p>
    <div class="field"><label class="label" for="te">Alamat email</label><input class="input" id="te" type="email" inputmode="email" placeholder="nama@gmail.com" autofocus></div>
    <p class="err-msg" id="teErr"></p>
    <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn primary" data-sh="yes">${icon('send', 18)} Kirim</button></div>`,
    sh => sh.addEventListener('click', async e => {
      const b = e.target.closest('[data-sh]'); if (!b) return;
      if (b.dataset.sh === 'no') return closeSheet();
      const email = $('#te', sh).value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ($('#teErr', sh).textContent = 'Format email tidak valid');
      b.disabled = true; b.innerHTML = '<span class="spin"></span>';
      try {
        const r = await withPin(pin => API.post('sendTestEmail', { email }, pin));
        await closeSheet(); toast(r && r.demo ? 'Mode Demo: email tidak benar-benar dikirim' : 'Email uji terkirim ke ' + email);
      } catch (ex) { $('#teErr', sh).textContent = ex.message; b.disabled = false; b.innerHTML = icon('send', 18) + ' Kirim'; }
    }));
}
/** Perkecil logo jadi data URL kecil (< ~45 ribu karakter) agar muat di 1 sel Sheets */
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const tryEnc = (size, type, q, bg) => {
        const sc = Math.min(1, size / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        const x = c.getContext('2d'); if (bg) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL(type, q);
      };
      for (const size of [200, 160, 120, 96]) {
        let d = tryEnc(size, 'image/png'); if (d.length < 45000) return res(d);
        d = tryEnc(size, 'image/webp', .85); if (d.startsWith('data:image/webp') && d.length < 45000) return res(d);
        d = tryEnc(size, 'image/jpeg', .85, true); if (d.length < 45000) return res(d);
      }
      rej(new Error('Gambar terlalu besar'));
    };
    img.onerror = () => rej(new Error('File bukan gambar yang valid'));
    img.src = url;
  });
}
async function uploadLogo(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) return toast('Ukuran gambar maksimal 8 MB', 'error');
  try {
    toast('Mengunggah logo…');
    const dataUrl = await shrinkImage(file);
    const res = await withPin(pin => mutate('uploadLogo', { dataUrl, name: file.name }, { pin }));
    S.data.settings.logo = res.logo; saveCache(); renderMain(true); toast('Logo tersimpan');
  } catch (err) { if (err.message !== 'batal') toast(err.message, 'error'); }
}

/* ============================================================
   LAYER: DETAIL, FORM, CARI
   ============================================================ */
function linkItem(url, label, ic = 'link') {
  return `<a class="link-item" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${icon(ic, 20)}<span class="u"><small>${esc(label)}</small>${esc(shortUrl(url))}</span>${icon('external', 18)}</a>`;
}
function viewDetail(id) {
  const k = S.data.konten.find(x => x.id === id);
  if (!k) return `<div class="layer-head"><button class="icon-btn" data-act="back" aria-label="Kembali">${icon('left')}</button><div class="ttl">Detail</div></div>
    <div class="layer-body">${emptyBox('inbox', 'Konten tidak ditemukan', 'Mungkin sudah dihapus.')}</div>`;
  const c = cat(k.kategori), pjs = pjIds(k).map(timOf), st = statusOf(k), [lbl, cls] = STATUS_LBL[st];
  const lama = APP_CONST.PLATFORMS.filter(p => p.field && k[p.field] && k[p.field] !== k.link_hasil).map(p => linkItem(k[p.field], 'Hasil ' + p.label, p.icon)).join('');
  const hasil = (k.link_hasil ? linkItem(k.link_hasil, 'Link hasil', 'external') : '') + lama;
  const waText = `*${k.judul}*\n${fmtDate(k.tanggal, 'long')} · ${k.jam} WIB\nPJ: ${pjs.map(t => t.nama).join(', ')}\nPlatform: ${k.platform.join(', ')}${k.brief ? '\n\n' + k.brief : ''}${k.link_referensi.length ? '\n\nReferensi:\n' + k.link_referensi.join('\n') : ''}`;
  return `<div class="layer-head"><button class="icon-btn" data-act="back" aria-label="Kembali">${icon('left')}</button><div class="ttl">Detail Konten</div>
      <button class="icon-btn edit-only" data-go="form/${esc(k.id)}" aria-label="Ubah">${icon('edit')}</button>
      <button class="icon-btn danger edit-only" data-act="delete" data-id="${esc(k.id)}" aria-label="Hapus">${icon('trash')}</button></div>
    <div class="layer-body">
      <section class="detail-hero" style="background:${esc(c.warna)}">
        <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="chip" style="background:rgba(255,255,255,.75);color:var(--text)">${icon(c.ikon, 14)}${esc(c.nama)}</span>
        <span class="status-pill chip ${cls}" style="${cls ? '' : 'background:rgba(255,255,255,.75);color:var(--text)'}">${st === 'done' ? icon('check', 14) : st === 'late' ? icon('alert', 14) : icon('clock', 14)}${lbl}</span></div>
        <h1>${esc(k.judul)}</h1>
        ${k.terlaksana && k.tgl_terlaksana ? `<div class="small" style="color:#44544B">Ditandai terlaksana ${esc(new Date(k.tgl_terlaksana).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}</div>` : ''}
      </section>
      <div class="meta-grid">
        <div class="meta"><div class="k">${icon('calendar')}Tanggal</div><div class="v">${esc(fmtDate(k.tanggal))}</div></div>
        <div class="meta"><div class="k">${icon('clock')}Jam tayang</div><div class="v">${esc(k.jam)} WIB</div></div>
        <div class="meta"><div class="k">${icon('image')}Format</div><div class="v">${esc(k.format)}</div></div>
        <div class="meta"><div class="k">${icon('layers')}Platform</div><div class="v" style="margin-top:6px">${plats(k.platform)}</div></div>
      </div>
      <section class="box"><div class="box-h"><span class="l">${icon(pjs.length > 1 ? 'users' : 'user', 20)} Penanggung Jawab${pjs.length > 1 ? ` <span class="count soft">${pjs.length}</span>` : ''}</span>${pjs.length > 1 ? '<span class="chip">Kerja bareng</span>' : ''}</div>
        <div class="pj-list">${pjs.map(t => `<div class="pj-item">${avatar(t)}<span>${esc(t.nama)}</span></div>`).join('') || '<p class="muted small" style="margin:0">Belum ditentukan.</p>'}</div></section>
      <section class="box"><div class="box-h"><span class="l">${icon('file', 20)} Keterangan</span>${k.brief ? `<button class="btn soft sm" data-act="copy-brief" data-id="${esc(k.id)}">${icon('copy', 16)} Salin</button>` : ''}</div>
        ${k.brief ? `<p class="brief">${esc(k.brief)}</p>` : '<p class="muted small" style="margin:0">Tidak ada keterangan.</p>'}</section>
      <section class="box"><div class="box-h"><span class="l">${icon('link', 20)} Link Referensi</span></div>
        ${k.link_referensi.length ? k.link_referensi.map((u, i) => linkItem(u, 'Referensi ' + (i + 1))).join('') : '<p class="muted small" style="margin:0">Tidak ada link referensi.</p>'}
        ${k.link_bahan ? linkItem(k.link_bahan, 'Link bahan (Drive/Canva)', 'folder') : ''}</section>
      <section class="box"><div class="box-h"><span class="l">${icon('check', 20)} Hasil Konten</span></div>
        ${hasil || `<p class="muted small" style="margin:0">${k.terlaksana ? 'Terlaksana tanpa link hasil.' : 'Belum ada link hasil. Tandai terlaksana untuk menambahkan.'}</p>`}</section>
    </div>
    <div class="layer-foot" style="display:flex;gap:10px">
      <a class="btn ghost" style="flex:none;width:52px;padding:0" href="https://wa.me/?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener" aria-label="Bagikan ke WhatsApp">${icon('wa')}</a>
      ${S.viewOnly ? '' : k.terlaksana
      ? `<button class="btn ghost" style="flex:1" data-check="${esc(k.id)}">${icon('x', 18)} Batalkan Terlaksana</button>`
      : `<button class="btn primary" style="flex:1" data-check="${esc(k.id)}">${icon('check', 20)} Tandai Terlaksana</button>`}
    </div>`;
}

/* ---------- Form ---------- */
function viewForm(route) {
  const [path, qs] = route.split('?');
  const id = path.split('/')[1];
  const params = new URLSearchParams(qs || '');
  let k;
  if (S.formDraft && (S.formDraft.id === id || (!id && S.formDraft._new))) { k = S.formDraft; S.formDraft = null; }
  else if (id) k = clone(S.data.konten.find(x => x.id === id) || {});
  if (!k || (!k.id && id)) k = null;
  if (!k) k = { _new: true, id: uid(), judul: '', tanggal: params.get('d') || todayStr(), jam: '08:00', platform: [], kategori: '', format: '', pj_id: '', brief: '', link_referensi: [''], link_bahan: '' };
  if (!k.link_referensi || !k.link_referensi.length) k.link_referensi = [''];
  const onRef = k._swRef ?? k.link_referensi.some(Boolean);
  const onBahan = k._swBahan ?? !!k.link_bahan;
  S.form = k;
  const isNew = !!k._new;
  const max = addDays(todayStr(), Number(S.data.settings.rentangPerencanaan || 62));
  const kats = S.data.kategori.filter(c => c.aktif || c.nama === k.kategori);
  const tim = S.data.tim.filter(t => t.aktif || pjIds(k).includes(t.id));
  return `<div class="layer-head"><button class="icon-btn" data-act="back" aria-label="Tutup">${icon('x')}</button><div class="ttl">${isNew ? 'Konten Baru' : 'Ubah Konten'}</div>
      <button class="btn primary sm" data-act="save-form" style="min-width:92px">Simpan</button></div>
    <form class="layer-body" id="kForm" novalidate autocomplete="off">
      <div class="field" data-f="judul"><label class="label" for="fJudul">Judul konten</label>
        <input class="input" id="fJudul" maxlength="120" value="${esc(k.judul)}" placeholder="Contoh: Flyer Juara Lomba Tahfidz"></div>
      <div class="row2">
        <div class="field" data-f="tanggal"><label class="label" for="fTanggal">Tanggal tayang</label><input class="input" type="date" id="fTanggal" value="${esc(k.tanggal)}" max="${max}"></div>
        <div class="field" data-f="jam"><label class="label" for="fJam">Jam tayang</label><input class="input" type="time" id="fJam" value="${esc(k.jam)}"></div>
      </div>
      <div class="past-hint" id="pastHint" ${isNew && k.tanggal < todayStr() ? '' : 'hidden'}>${icon('clock', 18)}<span>Tanggal sudah lewat — konten dicatat sebagai <b>susulan</b> dan <b>tidak dihitung terlambat</b>. Setelah disimpan, langsung centang terlaksana.</span></div>
      <div class="field" data-f="platform"><div class="label">Platform <span class="opt">bisa lebih dari satu</span></div>
        <div class="chips">${APP_CONST.PLATFORMS.map(p => `<button type="button" class="opt-chip" data-pick="platform" data-v="${p.key}" aria-pressed="${k.platform.includes(p.key)}">${icon(p.icon)}${p.label}</button>`).join('')}</div></div>
      <div class="field" data-f="kategori"><div class="label">Kategori</div>
        <div class="chips">${kats.map(c => `<button type="button" class="opt-chip" data-pick="kategori" data-v="${esc(c.nama)}" aria-pressed="${k.kategori === c.nama}">${icon(c.ikon)}${esc(c.nama)}</button>`).join('')}</div></div>
      <div class="field" data-f="format"><div class="label">Format konten</div>
        <div class="chips">${APP_CONST.FORMATS.map(f => `<button type="button" class="opt-chip" data-pick="format" data-v="${esc(f)}" aria-pressed="${k.format === f}">${esc(f)}</button>`).join('')}</div></div>
      <div class="field" data-f="pj_id"><div class="label">Penanggung jawab <span class="opt">centang satu atau lebih</span></div>
        <div class="pj-check" role="group" aria-label="Penanggung jawab">${tim.map(t => `<button type="button" class="pj-row" role="checkbox" data-pick="pj_id" data-v="${esc(t.id)}" aria-pressed="${pjIds(k).includes(t.id)}" aria-checked="${pjIds(k).includes(t.id)}">${avatar(t)}<span class="nm">${esc(t.nama)}</span><span class="cb">${icon('check', 16)}</span></button>`).join('')}</div></div>
      <div class="field" data-f="brief"><label class="label" for="fBrief">Keterangan <span class="opt">opsional · <span id="briefCount">${k.brief.length}/2000</span></span></label>
        <textarea class="textarea" id="fBrief" maxlength="2000" placeholder="Arahan konten: pesan utama, gaya visual, teks yang wajib ada, durasi video, dll.">${esc(k.brief)}</textarea></div>
      <div class="field" data-f="link_referensi"><div class="sw-head"><span class="label" id="lblRef">Link referensi</span>
          <label class="switch"><input type="checkbox" id="swRef" data-act="sw-sec" data-t="secRef" aria-labelledby="lblRef" ${onRef ? 'checked' : ''}><span></span></label></div>
        <div class="sw-body" id="secRef" ${onRef ? '' : 'hidden'}><div id="refList">${k.link_referensi.map(refRow).join('')}</div>
        <button type="button" class="btn soft sm" data-act="add-ref">${icon('plus', 16)} Tambah link</button></div></div>
      <div class="field" data-f="link_bahan"><div class="sw-head"><span class="label" id="lblBahan">Link bahan <span class="opt">Drive / Canva</span></span>
          <label class="switch"><input type="checkbox" id="swBahan" data-act="sw-sec" data-t="secBahan" aria-labelledby="lblBahan" ${onBahan ? 'checked' : ''}><span></span></label></div>
        <div class="sw-body" id="secBahan" ${onBahan ? '' : 'hidden'}><div class="with-ico">${icon('folder')}<input class="input" id="fBahan" type="url" inputmode="url" value="${esc(k.link_bahan)}" placeholder="https://drive.google.com/…"></div></div></div>
      <button type="submit" class="btn primary block" style="margin-top:6px">Simpan Konten</button>
    </form>`;
}
function refRow(u) {
  return `<div class="link-row"><div class="with-ico" style="flex:1">${icon('link')}<input class="input ref-in" type="url" inputmode="url" value="${esc(u)}" placeholder="https://…"></div>
    <button type="button" class="icon-btn plain" data-act="del-ref" aria-label="Hapus link">${icon('x', 20)}</button></div>`;
}
function readForm() {
  const k = S.form;
  k.judul = $('#fJudul').value.trim();
  k.tanggal = $('#fTanggal').value;
  k.jam = $('#fJam').value;
  k.brief = $('#fBrief').value.trim();
  k._swRef = $('#swRef').checked; k._swBahan = $('#swBahan').checked;
  k.link_referensi = k._swRef ? $$('.ref-in').map(i => i.value.trim()).filter(Boolean) : [];
  k.link_bahan = k._swBahan ? $('#fBahan').value.trim() : '';
  return k;
}
function showFormErrors(err) {
  $$('#kForm .field').forEach(f => { f.classList.remove('err'); f.querySelector('.err-msg')?.remove(); });
  let first = null;
  Object.entries(err).forEach(([f, m]) => {
    const el = $(`#kForm [data-f="${f}"]`); if (!el) return;
    el.classList.add('err'); el.insertAdjacentHTML('beforeend', `<div class="err-msg">${icon('alert')}${esc(m)}</div>`);
    first = first || el;
  });
  if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function saveForm() {
  const k = readForm();
  const err = Rules.validateKonten(k, S.data.settings);
  if (Object.keys(err).length) { showFormErrors(err); haptic(); return; }
  const isNew = !!k._new;
  const payload = clone(k); delete payload._new; delete payload._swRef; delete payload._swBahan;
  const idx = S.data.konten.findIndex(x => x.id === k.id);
  const before = idx >= 0 ? clone(S.data.konten[idx]) : null;
  // optimistic
  const merged = Object.assign({}, before || { terlaksana: false, link_hasil: '', link_ig: '', link_tiktok: '', link_youtube: '', dibuat_pada: new Date().toISOString() }, payload);
  if (idx >= 0) S.data.konten[idx] = merged; else S.data.konten.push(merged);
  saveCache();
  S.calSel = k.tanggal;
  const draft = clone(k);
  if (isNew) location.replace('#' + S.base); else back();
  toast(isNew ? 'Konten ditambahkan' : 'Perubahan tersimpan');
  setTimeout(() => renderMain(true), 340);
  try {
    await mutate('saveKonten', payload, {
      ok: res => { const i = S.data.konten.findIndex(x => x.id === k.id); if (i >= 0 && res) S.data.konten[i] = normalize({ konten: [res] }).konten[0]; },
      rollback: () => {
        const i = S.data.konten.findIndex(x => x.id === k.id);
        if (before) S.data.konten[i] = before; else if (i >= 0) S.data.konten.splice(i, 1);
        S.formDraft = draft;
        renderMain(true);
        setTimeout(() => go(isNew ? 'form' : 'form/' + k.id), 500);
      }
    });
    renderMain(true);
  } catch (e) { /* sudah ditangani */ }
}

/* ---------- Cari & filter ---------- */
function viewSearch() {
  const f = S.filters;
  const grp = (key, title, opts) => `<div class="filter-group"><div class="t">${title}</div><div class="chips">${opts.map(([v, l]) => `<button type="button" class="opt-chip" data-filter="${key}" data-v="${esc(v)}" aria-pressed="${f[key] === v}">${l}</button>`).join('')}</div></div>`;
  return `<div class="layer-head"><button class="icon-btn" data-act="back" aria-label="Kembali">${icon('left')}</button>
      <div class="search-box" style="flex:1">${icon('search', 20)}<input class="input" id="q" type="search" placeholder="Cari judul atau keterangan…" value="${esc(f.q)}" enterkeyhint="search"></div></div>
    <div class="layer-body">
      ${grp('status', 'Status', [['belum', 'Belum'], ['done', 'Terlaksana'], ['late', 'Terlambat']])}
      ${grp('pj', 'Penanggung jawab', S.data.tim.map(t => [t.id, esc(firstName(t.nama))]))}
      ${grp('kategori', 'Kategori', S.data.kategori.map(c => [c.nama, esc(c.nama)]))}
      ${grp('platform', 'Platform', APP_CONST.PLATFORMS.map(p => [p.key, icon(p.icon, 16) + p.label]))}
      ${grp('format', 'Format', APP_CONST.FORMATS.map(x => [x, esc(x)]))}
      <div id="results">${searchResults()}</div>
    </div>`;
}
function searchResults() {
  const f = S.filters, q = f.q.toLowerCase();
  const r = S.data.konten.filter(k => {
    if (q && !(k.judul + ' ' + k.brief).toLowerCase().includes(q)) return false;
    if (f.pj && !pjIds(k).includes(f.pj)) return false;
    if (f.kategori && k.kategori !== f.kategori) return false;
    if (f.platform && !k.platform.includes(f.platform)) return false;
    if (f.format && k.format !== f.format) return false;
    if (f.status) { const s = statusOf(k); if (f.status === 'belum' ? s === 'done' : s !== f.status) return false; }
    return true;
  });
  const active = Object.values(f).some(Boolean);
  return `<div class="section-h">${r.length} konten ditemukan ${active ? `<button class="btn soft sm" style="margin-left:auto" data-act="clear-filter">${icon('x', 16)} Reset</button>` : ''}</div>
    ${r.length ? `<div class="list">${sortKonten(r, -1).map(k => cardHTML(k, { showDate: true })).join('')}</div>` : emptyBox('search', 'Tidak ada hasil', 'Coba kata kunci atau filter lain.')}`;
}
const updateResults = debounce(() => { const el = $('#results'); if (el) el.innerHTML = searchResults(); }, 120);

/* ============================================================
   AKSI: TERLAKSANA & HAPUS
   ============================================================ */
function rerenderAll() {
  renderMain(true);
  if (S.layerRoute && !S.layerRoute.startsWith('form')) {
    if (S.layerRoute === 'cari') { const el = $('#results'); if (el) el.innerHTML = searchResults(); }
    else renderLayer(S.layerRoute, true);
  }
}
async function toggleDone(id) {
  if (S.viewOnly) return;
  const k = S.data.konten.find(x => x.id === id); if (!k) return;
  if (k.terlaksana) {
    const ok = await confirmSheet({ title: 'Batalkan status terlaksana?', text: `"${k.judul}" akan kembali berstatus belum terlaksana. Link hasil tetap disimpan.`, okText: 'Batalkan', danger: true });
    if (!ok) return;
    const before = clone(k);
    Object.assign(k, { terlaksana: false, tgl_terlaksana: '' }); rerenderAll(); toast('Status dibatalkan');
    mutate('setTerlaksana', { id, status: false }, { rollback: () => { Object.assign(k, before); rerenderAll(); } }).catch(() => { });
    return;
  }
  openSheet(`<h3>Tandai Terlaksana</h3><p class="lead">${esc(k.judul)}</p>
    <div class="field" data-lf="link_hasil"><label class="label" for="lfHasil"><span>${icon('link', 18)}</span>&nbsp;Link hasil <span class="opt" style="margin-left:auto">opsional</span></label>
      <input class="input" id="lfHasil" type="url" inputmode="url" placeholder="https://instagram.com/p/…" value="${esc(hasilUrl(k))}">
      <div class="hint">Tempel link postingan (IG / TikTok / YouTube / lainnya) bila ada. Boleh dikosongkan.</div></div>
    <p class="err-msg" id="lfErr"></p>
    <div class="actions"><button class="btn ghost" data-sh="no">Batal</button><button class="btn primary" data-sh="yes">${icon('check', 20)} Terlaksana</button></div>`,
    sh => {
      const first = sh.querySelector('input'); if (first) first.setAttribute('autofocus', '');
      sh.addEventListener('click', async e => {
        const b = e.target.closest('[data-sh]'); if (!b) return;
        if (b.dataset.sh === 'no') return closeSheet();
        const links = { link_hasil: $('#lfHasil', sh).value.trim() };
        $$('[data-lf]', sh).forEach(f => f.classList.remove('err'));
        const v = Rules.validateTerlaksana(k, links);
        if (v) { $('#lfErr', sh).innerHTML = icon('alert') + esc(v.msg); if (v.field) $(`[data-lf="${v.field}"]`, sh)?.classList.add('err'); haptic(); return; }
        const before = clone(k);
        Object.assign(k, links, { terlaksana: true, tgl_terlaksana: new Date().toISOString() });
        haptic();
        await closeSheet();
        rerenderAll(); toast('Alhamdulillah, konten terlaksana!');
        mutate('setTerlaksana', { id, status: true, links }, {
          ok: res => { if (res) Object.assign(k, normalize({ konten: [res] }).konten[0]); },
          rollback: () => { Object.assign(k, before); rerenderAll(); }
        }).catch(() => { });
      });
    });
}
async function deleteKonten(id) {
  const k = S.data.konten.find(x => x.id === id); if (!k) return;
  try {
    const pin = await requirePin('Hapus konten hanya untuk koordinator');
    const ok = await confirmSheet({ title: 'Hapus konten ini?', text: `"${k.judul}" akan dihapus permanen.`, okText: 'Hapus', danger: true });
    if (!ok) return;
    toast('Menghapus…');
    await mutate('deleteKonten', { id }, { pin });
    S.data.konten = S.data.konten.filter(x => x.id !== id); saveCache();
    back(); setTimeout(() => renderMain(true), 340); toast('Konten dihapus');
  } catch (err) { if (/PIN/i.test(err.message)) forgetPin(); }
}

/* ============================================================
   EVENT DELEGATION
   ============================================================ */
const ACTIONS = {
  back: () => back(),
  reload: async (b) => { b && (b.disabled = true); await refresh(); toast('Data diperbarui'); },
  'cal-today': () => { S.calSel = todayStr(); renderMain(true); },
  'wk-prev': () => { const el = $('#days'); el.scrollBy({ left: -el.clientWidth, behavior: 'smooth' }); },
  'wk-next': () => { const el = $('#days'); el.scrollBy({ left: el.clientWidth, behavior: 'smooth' }); },
  'cal-month': () => {
    const { start, end } = calRange(), months = [];
    for (let d = parseDate(start); toDateStr(d) <= end; d.setMonth(d.getMonth() + 1, 1)) months.push([d.getFullYear(), d.getMonth()]);
    const cur = S.calSel.slice(0, 7);
    openSheet(`<h3>Pilih Bulan</h3><p class="lead">Rencana bisa disusun hingga ± 2 bulan ke depan.</p><div class="chips">${months.map(([y, m]) => {
      const v = y + '-' + pad(m + 1); return `<button class="opt-chip" data-month="${v}" aria-pressed="${v === cur}">${BULAN_P[m]} ${y}</button>`;
    }).join('')}</div>`, sh => sh.addEventListener('click', async e => {
      const b = e.target.closest('[data-month]'); if (!b) return;
      const v = b.dataset.month, t = todayStr();
      S.calSel = t.startsWith(v) ? t : (v + '-01' < start ? start : v + '-01');
      await closeSheet(); renderMain(true);
    }));
  },
  excel: b => exportExcel(b),
  unlock: () => unlockSettings(),
  lock: () => { forgetPin(); renderMain(true); toast('Pengaturan dikunci'); },
  'save-nama': () => { const v = $('#namaSekolah').value.trim(); if (!v) return toast('Nama sekolah wajib diisi', 'error'); saveSetting({ namaSekolah: v }, 'Nama sekolah tersimpan'); },
  'tim-add': () => timSheet(null),
  'tim-edit': b => timSheet((S.admin ? S.admin.tim : S.data.tim).find(t => t.id === b.dataset.id)),
  'kat-add': () => katSheet(null),
  'kat-edit': b => katSheet(Number(b.dataset.i)),
  'test-email': () => testEmailSheet(),
  'change-pin': () => changePinSheet(),
  'copy-view': () => copyText($('#viewUrl').value, 'Link Kepala Sekolah disalin'),
  'copy-brief': b => { const k = S.data.konten.find(x => x.id === b.dataset.id); if (k) copyText(k.brief, 'Keterangan disalin'); },
  'reset-demo': async () => { if (await confirmSheet({ title: 'Reset data demo?', text: 'Semua data demo di HP ini akan dikembalikan ke contoh awal.', okText: 'Reset', danger: true })) { Demo.reset(); forgetPin(); await refresh(); toast('Data demo direset'); } },
  delete: b => deleteKonten(b.dataset.id),
  'save-form': () => saveForm(),
  'add-ref': () => { const l = $('#refList'); if ($$('.ref-in', l).length >= 8) return; l.insertAdjacentHTML('beforeend', refRow('')); $$('.ref-in', l).pop().focus(); },
  'del-ref': b => { const l = $('#refList'); if ($$('.link-row', l).length > 1) b.closest('.link-row').remove(); else $('.ref-in', l).value = ''; },
  'clear-filter': () => { S.filters = { q: '', status: '', pj: '', kategori: '', platform: '', format: '' }; renderLayer('cari'); }
};
async function copyText(t, msg) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  toast(msg);
}

document.addEventListener('click', e => {
  const t = e.target;
  const chk = t.closest('[data-check]'); if (chk) { e.preventDefault(); e.stopPropagation(); toggleDone(chk.dataset.check); return; }
  const op = t.closest('[data-open]'); if (op) { go('konten/' + op.dataset.open); return; }
  const g = t.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
  const tab = t.closest('[data-tab]'); if (tab) { S.homeTab = tab.dataset.tab; renderMain(true); $('#homeList')?.classList.add('enter'); return; }
  const per = t.closest('[data-period]'); if (per) { S.statPeriod = per.dataset.period; renderMain(true); return; }
  const day = t.closest('[data-day]'); if (day) { selectDay(day.dataset.day); return; }
  const pick = t.closest('[data-pick]');
  if (pick && S.form) {
    const f = pick.dataset.pick, v = pick.dataset.v;
    if (f === 'platform') {
      const arr = S.form.platform; const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v);
      pick.setAttribute('aria-pressed', arr.includes(v));
    } else if (f === 'pj_id') {
      const arr = pjIds(S.form); const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v);
      S.form.pj_id = arr.join(',');
      pick.setAttribute('aria-pressed', arr.includes(v)); pick.setAttribute('aria-checked', arr.includes(v));
    } else {
      S.form[f] = v;
      $$(`[data-pick="${f}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    }
    const fe = pick.closest('.field'); fe.classList.remove('err'); fe.querySelector('.err-msg')?.remove();
    return;
  }
  const flt = t.closest('[data-filter]');
  if (flt) {
    const f = flt.dataset.filter, v = flt.dataset.v;
    S.filters[f] = S.filters[f] === v ? '' : v;
    $$(`[data-filter="${f}"]`).forEach(b => b.setAttribute('aria-pressed', S.filters[f] === b.dataset.v));
    updateResults(); return;
  }
  const act = t.closest('[data-act]');
  if (act && act.tagName !== 'INPUT' && act.tagName !== 'SELECT' && ACTIONS[act.dataset.act]) { e.preventDefault(); ACTIONS[act.dataset.act](act, e); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'logoFile') { uploadLogo(t.files[0]); t.value = ''; return; }
  const a = t.dataset.act;
  if (a === 'sw-sec') {
    const sec = $('#' + t.dataset.t); if (!sec) return;
    sec.hidden = !t.checked;
    const f = sec.closest('.field'); f.classList.remove('err'); f.querySelector('.err-msg')?.remove();
    if (t.checked) { const inp = sec.querySelector('input'); if (inp && !inp.value) inp.focus(); }
    return;
  }
  if (a === 'tim-aktif') {
    const list = clone(S.admin ? S.admin.tim : S.data.tim); const m = list.find(x => x.id === t.dataset.id);
    if (m) { m.aktif = t.checked; saveTim(list); }
  } else if (a === 'kat-aktif') {
    const list = clone(S.data.kategori); list[Number(t.dataset.i)].aktif = t.checked; saveKategori(list);
  } else if (a === 'rem-aktif') saveSetting({ pengingatAktif: t.checked }, t.checked ? 'Pengingat diaktifkan' : 'Pengingat dimatikan');
  else if (a === 'rem-jam') saveSetting({ jamPengingat: t.value }, 'Jam pengingat: ' + t.value + '.00 WIB');
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.filters.q = e.target.value; updateResults(); }
  if (e.target.id === 'fTanggal' || e.target.id === 'fJam') {
    const h = $('#pastHint');
    if (h && S.form && S.form._new) { const d = $('#fTanggal').value, j = $('#fJam').value || '23:59'; h.hidden = !(d && new Date(d + 'T' + j) < new Date()); }
  }
  if (e.target.id === 'fBrief') { const c = $('#briefCount'); if (c) c.textContent = e.target.value.length + '/2000'; }
  const fe = e.target.closest && e.target.closest('#kForm .field.err');
  if (fe) { fe.classList.remove('err'); fe.querySelector('.err-msg')?.remove(); }
});
document.addEventListener('submit', e => { if (e.target.id === 'kForm') { e.preventDefault(); saveForm(); } });
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-open]')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Escape') { if (S.sheetOpen) closeSheet(); else if (S.layerRoute) back(); }
});
$('#scrim').addEventListener('click', () => closeSheet());
$('#fab').addEventListener('click', () => { haptic(); go(S.base === 'kalender' && S.calSel >= todayStr() ? 'form?d=' + S.calSel : 'form'); });

/* ============================================================
   BOOT
   ============================================================ */
S.navCount = 0;
window.addEventListener('hashchange', () => { S.navCount++; onRoute(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.lastFetch > 60000) refresh(true); });

(function boot() {
  hydrateIcons();
  if (S.viewOnly) document.body.classList.add('view-only');
  const banner = $('#modeBanner'), msgs = [];
  if (S.viewOnly) msgs.push(icon('eye', 16) + ' Mode Lihat — hanya untuk memantau');
  if (API.DEMO) msgs.push(icon('alert', 16) + ' Mode Demo — data tersimpan di perangkat ini saja');
  if (msgs.length) { banner.hidden = false; banner.innerHTML = msgs.join('&nbsp;·&nbsp;'); if (S.viewOnly) banner.classList.add('view-mode'); }
  loadCache();
  onRoute();
  refresh(true);
})();
