/* ============================================================
   KONTEN PLANNER SDIT AL-MULTAZAM — BACKEND (Google Apps Script)
   Pure REST API (JSON) untuk frontend di GitHub Pages.
   ------------------------------------------------------------
   CARA PAKAI SINGKAT:
   1. Tempel seluruh file ini ke editor Apps Script (file "Kode.gs").
   2. Project Settings → Time zone: (GMT+07:00) Jakarta.
   3. Jalankan fungsi setupAppEnvironment() SEKALI SAJA.
   4. Deploy → New deployment → Web app
        Execute as: Me | Who has access: Anyone
   5. Salin URL /exec ke js/config.js (GAS_URL) di frontend.
   ============================================================ */

// ============================================
// KONFIGURASI (ID dibaca dari Script Properties — tidak di-hardcode)
// ============================================
const CONFIG = {
  get SPREADSHEET_ID() { return PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'); },
  get ROOT_FOLDER_ID() { return PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID'); },
  get UPLOADS_FOLDER() { return PropertiesService.getScriptProperties().getProperty('UPLOADS_FOLDER'); },
  APP_NAME: 'Konten Planner SDIT Al-Multazam',
  TZ: 'Asia/Jakarta',
  CACHE_KEY: 'getAll_v1',
  SHEET: { config: 'AppConfig', konten: 'Konten', tim: 'Tim', kategori: 'Kategori', pengaturan: 'Pengaturan', log: 'Log' }
};

const HEADERS = {
  Konten: ['id', 'judul', 'tanggal', 'jam', 'platform', 'kategori', 'format', 'pj_id', 'brief', 'link_referensi', 'link_bahan',
    'terlaksana', 'tgl_terlaksana', 'link_ig', 'link_tiktok', 'link_youtube', 'pengingat_terkirim', 'dibuat_pada', 'diubah_pada',
    'link_hasil'],   // kolom T: satu link hasil (opsional) — ditambahkan otomatis ke sheet lama
  Tim: ['id', 'nama', 'email', 'warna', 'aktif'],
  Kategori: ['nama', 'warna', 'ikon', 'aktif'],
  Pengaturan: ['key', 'value', 'keterangan'],
  Log: ['waktu', 'aksi', 'konten_id', 'ringkasan']
};

const PLATFORMS = ['IG', 'TikTok', 'YouTube', 'WA'];
const FORMATS = ['Flyer/Gambar', 'Carousel', 'Video/Reels', 'Story', 'Teks/Broadcast'];
const LINK_FIELDS = { link_ig: /instagram\.com|instagr\.am/i, link_tiktok: /tiktok\.com/i, link_youtube: /youtube\.com|youtu\.be/i };

// ============================================
// ENTRY POINTS — doGet & doPost
// ============================================
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'getAll';
    if (action === 'getAll') return buildResponse({ success: true, data: getAll_() });
    if (action === 'ping') return buildResponse({ success: true, data: { ok: true, time: new Date().toISOString() } });
    return buildResponse({ success: false, message: 'Action tidak dikenal' });
  } catch (err) {
    return buildResponse({ success: false, message: err.message });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const action = payload.action;
    const data = payload.data || {};
    const pin = payload.pin;
    const routes = {
      saveKonten: () => saveKonten_(data),
      setTerlaksana: () => setTerlaksana_(data),
      deleteKonten: () => deleteKonten_(data, pin),
      verifyPin: () => { checkPin_(pin); return { ok: true }; },
      getAdmin: () => getAdmin_(pin),
      saveSettings: () => saveSettings_(data, pin),
      saveTim: () => saveTim_(data, pin),
      saveKategori: () => saveKategori_(data, pin),
      uploadLogo: () => uploadLogo_(data, pin),
      changePin: () => changePin_(data, pin),
      sendTestEmail: () => sendTestEmail_(data, pin)
    };
    if (!routes[action]) return buildResponse({ success: false, message: 'Action tidak dikenal' });
    return buildResponse({ success: true, data: routes[action]() });
  } catch (err) {
    return buildResponse({ success: false, message: err.message });
  }
}

// ============================================
// BACA DATA
// ============================================
function getAll_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CONFIG.CACHE_KEY);
  if (hit) return JSON.parse(hit);

  const set = readSettings_();
  const data = {
    settings: publicSettings_(set),
    tim: readTable_(CONFIG.SHEET.tim).map(t => ({ id: t.id, nama: t.nama, warna: t.warna, aktif: isTrue_(t.aktif) })),
    kategori: readTable_(CONFIG.SHEET.kategori).map(c => ({ nama: c.nama, warna: c.warna, ikon: c.ikon, aktif: isTrue_(c.aktif) })),
    konten: readTable_(CONFIG.SHEET.konten).filter(k => k.id).map(rowToKonten_),
    serverTime: new Date().toISOString()
  };
  try { cache.put(CONFIG.CACHE_KEY, JSON.stringify(data), 60); } catch (e) { /* data > 100KB: lewati cache */ }
  return data;
}

function publicSettings_(set) {
  return {
    namaSekolah: set.NAMA_SEKOLAH || 'SDIT Al-Multazam',
    logo: set.LOGO_DATA || '',
    rentangDashboard: Number(set.RENTANG_DASHBOARD_HARI || 14),
    rentangPerencanaan: Number(set.RENTANG_PERENCANAAN_HARI || 62),
    appUrl: set.APP_URL || ''
  };
}

function getAdmin_(pin) {
  checkPin_(pin);
  const set = readSettings_();
  return {
    tim: readTable_(CONFIG.SHEET.tim).map(t => ({ id: t.id, nama: t.nama, email: t.email, warna: t.warna, aktif: isTrue_(t.aktif) })),
    pengingatAktif: isTrue_(set.PENGINGAT_AKTIF),
    jamPengingat: pad2_(set.JAM_PENGINGAT || '07')
  };
}

/** Terima tanggal yang diketik manual di spreadsheet: 2026-12-8, 08/12/2026, 8-12-26 → 2026-12-08 */
function normTanggal_(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);
  m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);        // format Indonesia: hari/bulan/tahun
  if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);
  return s;
}
/** 9:00, 09.00, 9.5 → 09:00 */
function normJam_(v) {
  const m = String(v || '').trim().match(/^(\d{1,2})[:.](\d{1,2})/);
  return m ? pad2_(m[1]) + ':' + pad2_(m[2]) : String(v || '').trim();
}
/** Tanggal terlaksana: ISO dibiarkan; 08/12/2026 [14:30] → ISO WIB */
function normWaktu_(v) {
  const s = String(v || '').trim();
  if (!s || /^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  const d = normTanggal_(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return s;
  const t = s.match(/(\d{1,2})[:.](\d{2})\s*$/);
  return d + 'T' + (t ? pad2_(t[1]) + ':' + t[2] : '12:00') + ':00+07:00';
}

function rowToKonten_(k) {
  return {
    id: k.id, judul: k.judul, tanggal: normTanggal_(k.tanggal), jam: normJam_(k.jam),
    platform: String(k.platform || '').split(',').map(s => s.trim()).filter(Boolean),
    kategori: k.kategori, format: k.format, pj_id: k.pj_id, brief: k.brief,
    link_referensi: String(k.link_referensi || '').split(/\n+/).map(s => s.trim()).filter(Boolean),
    link_bahan: k.link_bahan, terlaksana: isTrue_(k.terlaksana), tgl_terlaksana: normWaktu_(k.tgl_terlaksana),
    link_ig: k.link_ig, link_tiktok: k.link_tiktok, link_youtube: k.link_youtube,
    link_hasil: k.link_hasil || '',
    pengingat_terkirim: isTrue_(k.pengingat_terkirim) || /^\d{4}-\d{2}-\d{2}$/.test(String(k.pengingat_terkirim || '').trim()), dibuat_pada: k.dibuat_pada, diubah_pada: k.diubah_pada
  };
}

function kontenToRow_(k) {
  return HEADERS.Konten.map(h => {
    let v = k[h];
    if (h === 'platform') v = (v || []).join(',');
    if (h === 'link_referensi') v = (v || []).join('\n');
    if (h === 'terlaksana' || h === 'pengingat_terkirim') v = v ? 'TRUE' : 'FALSE';
    return clean_(v);
  });
}

// ============================================
// TULIS KONTEN
// ============================================
function saveKonten_(d) {
  const set = readSettings_();
  const k = {
    id: String(d.id || '').trim(),
    judul: str_(d.judul, 120), tanggal: String(d.tanggal || ''), jam: String(d.jam || ''),
    platform: Array.isArray(d.platform) ? d.platform.filter(p => PLATFORMS.indexOf(p) >= 0) : [],
    kategori: str_(d.kategori, 60), format: String(d.format || ''),
    // satu konten bisa dikerjakan bersama: ID dipisah koma, mis. "PJ001,PJ003"
    pj_id: (Array.isArray(d.pj_id) ? d.pj_id : String(d.pj_id || '').split(',')).map(s => String(s).trim()).filter((s, i, a) => s && a.indexOf(s) === i).join(','),
    brief: str_(d.brief, 2000),
    link_referensi: (Array.isArray(d.link_referensi) ? d.link_referensi : []).map(s => String(s).trim()).filter(Boolean).slice(0, 8),
    link_bahan: String(d.link_bahan || '').trim()
  };
  // Validasi (sama dengan frontend)
  if (!/^[\w-]{6,64}$/.test(k.id)) throw new Error('ID konten tidak valid');
  if (!k.judul) throw new Error('Judul wajib diisi');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(k.tanggal)) throw new Error('Tanggal tidak valid');
  const maxTgl = addDays_(today_(), Number(set.RENTANG_PERENCANAAN_HARI || 62));
  if (k.tanggal > maxTgl) throw new Error('Tanggal maksimal ' + maxTgl + ' (± 2 bulan ke depan)');
  if (!/^\d{2}:\d{2}$/.test(k.jam)) throw new Error('Jam tidak valid');
  if (!k.platform.length) throw new Error('Pilih minimal satu platform');
  if (!k.kategori) throw new Error('Pilih kategori');
  if (FORMATS.indexOf(k.format) < 0) throw new Error('Format tidak valid');
  if (!k.pj_id) throw new Error('Pilih minimal satu penanggung jawab');
  const timIds = readTable_(CONFIG.SHEET.tim).map(t => t.id);
  k.pj_id.split(',').forEach(id => { if (timIds.indexOf(id) < 0) throw new Error('Penanggung jawab tidak ditemukan: ' + id); });
  k.link_referensi.forEach(u => { if (!isUrl_(u)) throw new Error('Link referensi harus diawali https://'); });
  if (k.link_bahan && !isUrl_(k.link_bahan)) throw new Error('Link bahan harus diawali https://');

  return withLock_(() => {
    const sh = getSheet(CONFIG.SHEET.konten);
    const now = new Date().toISOString();
    const r = findRow_(sh, k.id);
    let out;
    if (r) {
      const old = rowToKonten_(rowObj_(sh, r, HEADERS.Konten));
      out = Object.assign({}, old, k, { diubah_pada: now });
      if (old.tanggal !== k.tanggal || old.jam !== k.jam) out.pengingat_terkirim = false;
      sh.getRange(r, 1, 1, HEADERS.Konten.length).setValues([kontenToRow_(out)]);
      log_('EDIT', k.id, k.judul);
    } else {
      out = Object.assign({ terlaksana: false, tgl_terlaksana: '', link_hasil: '', link_ig: '', link_tiktok: '', link_youtube: '', pengingat_terkirim: false, dibuat_pada: now }, k, { diubah_pada: now });
      sh.appendRow(kontenToRow_(out));
      log_('TAMBAH', k.id, k.judul);
    }
    invalidate_();
    return out;
  });
}

function setTerlaksana_(d) {
  return withLock_(() => {
    const sh = getSheet(CONFIG.SHEET.konten);
    const r = findRow_(sh, d.id);
    if (!r) throw new Error('Konten tidak ditemukan');
    const k = rowToKonten_(rowObj_(sh, r, HEADERS.Konten));
    const now = new Date().toISOString();
    if (d.status) {
      const links = d.links || {};
      const lh = String(links.link_hasil || '').trim();          // satu link hasil, opsional
      if (lh) { if (!isUrl_(lh)) throw new Error('Link hasil harus diawali https://'); k.link_hasil = lh; }
      Object.keys(LINK_FIELDS).forEach(f => {                    // kompatibel dengan versi lama
        const v = String(links[f] || '').trim();
        if (!v) return;
        if (!isUrl_(v)) throw new Error('Link harus diawali https://');
        if (!LINK_FIELDS[f].test(v)) throw new Error('Link tidak sesuai platformnya');
        k[f] = v;
      });
      k.terlaksana = true; k.tgl_terlaksana = now;
      log_('CENTANG', k.id, k.judul);
    } else {
      k.terlaksana = false; k.tgl_terlaksana = '';
      log_('BATAL_CENTANG', k.id, k.judul);
    }
    k.diubah_pada = now;
    sh.getRange(r, 1, 1, HEADERS.Konten.length).setValues([kontenToRow_(k)]);
    invalidate_();
    return k;
  });
}

function deleteKonten_(d, pin) {
  checkPin_(pin);
  return withLock_(() => {
    const sh = getSheet(CONFIG.SHEET.konten);
    const r = findRow_(sh, d.id);
    if (!r) throw new Error('Konten tidak ditemukan');
    const judul = sh.getRange(r, 2).getDisplayValue();
    sh.deleteRow(r);
    log_('HAPUS', d.id, judul);
    invalidate_();
    return { id: d.id };
  });
}

// ============================================
// PENGATURAN (semua dilindungi PIN)
// ============================================
function saveSettings_(d, pin) {
  checkPin_(pin);
  return withLock_(() => {
    const old = readSettings_();
    if (d.namaSekolah != null) {
      const n = str_(d.namaSekolah, 60);
      if (!n) throw new Error('Nama sekolah wajib diisi');
      setSetting_('NAMA_SEKOLAH', n);
    }
    if (d.appUrl != null && isUrl_(d.appUrl)) setSetting_('APP_URL', String(d.appUrl).trim());
    if (d.pengingatAktif != null) setSetting_('PENGINGAT_AKTIF', d.pengingatAktif ? 'TRUE' : 'FALSE');
    if (d.jamPengingat != null) {
      const j = Number(d.jamPengingat);
      if (!(j >= 5 && j <= 21)) throw new Error('Jam pengingat harus 05–21');
      setSetting_('JAM_PENGINGAT', pad2_(j));
      if (pad2_(j) !== pad2_(old.JAM_PENGINGAT)) pasangTrigger_(j);
    }
    log_('PENGATURAN', '', Object.keys(d).join(', '));
    invalidate_();
    const set = readSettings_();
    return { settings: publicSettings_(set), admin: { pengingatAktif: isTrue_(set.PENGINGAT_AKTIF), jamPengingat: pad2_(set.JAM_PENGINGAT) } };
  });
}

function saveTim_(list, pin) {
  checkPin_(pin);
  if (!Array.isArray(list) || !list.length) throw new Error('Daftar tim kosong');
  return withLock_(() => {
    const old = {};
    readTable_(CONFIG.SHEET.tim).forEach(t => { old[t.id] = t; });
    const ids = {};
    const rows = list.map(t => {
      const id = String(t.id || '').trim(), nama = str_(t.nama, 60);
      if (!/^[\w-]{2,20}$/.test(id)) throw new Error('ID anggota tidak valid');
      if (ids[id]) throw new Error('ID anggota ganda: ' + id);
      ids[id] = 1;
      if (!nama) throw new Error('Nama anggota wajib diisi');
      // email undefined = pertahankan email lama (mencegah email terhapus)
      const email = t.email === undefined ? (old[id] ? old[id].email : '') : String(t.email || '').trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email tidak valid: ' + email);
      return [id, nama, email, String(t.warna || '#4FAE7E'), t.aktif ? 'TRUE' : 'FALSE'].map(clean_);
    });
    writeTable_(CONFIG.SHEET.tim, rows);
    log_('PENGATURAN', '', 'Tim diperbarui (' + rows.length + ' anggota)');
    invalidate_();
    return rows.map(r => ({ id: r[0], nama: r[1], email: r[2], warna: r[3], aktif: r[4] === 'TRUE' }));
  });
}

function saveKategori_(list, pin) {
  checkPin_(pin);
  if (!Array.isArray(list) || !list.length) throw new Error('Daftar kategori kosong');
  return withLock_(() => {
    const seen = {};
    const rows = list.map(c => {
      const nama = str_(c.nama, 40);
      if (!nama) throw new Error('Nama kategori wajib diisi');
      if (seen[nama.toLowerCase()]) throw new Error('Kategori ganda: ' + nama);
      seen[nama.toLowerCase()] = 1;
      return [nama, String(c.warna || '#EEF2EF'), String(c.ikon || 'tag'), c.aktif ? 'TRUE' : 'FALSE'].map(clean_);
    });
    // Ganti nama kategori → perbarui konten yang memakai nama lama
    const renames = list.filter(c => c.asal && c.asal !== c.nama);
    if (renames.length) {
      const sh = getSheet(CONFIG.SHEET.konten);
      const n = sh.getLastRow() - 1;
      if (n > 0) {
        const col = HEADERS.Konten.indexOf('kategori') + 1;
        const rg = sh.getRange(2, col, n, 1);
        const vals = rg.getDisplayValues();
        renames.forEach(c => vals.forEach(v => { if (v[0] === c.asal) v[0] = String(c.nama).trim(); }));
        rg.setValues(vals);
      }
    }
    writeTable_(CONFIG.SHEET.kategori, rows);
    log_('PENGATURAN', '', 'Kategori diperbarui');
    invalidate_();
    return rows.map(r => ({ nama: r[0], warna: r[1], ikon: r[2], aktif: r[3] === 'TRUE' }));
  });
}

function uploadLogo_(d, pin) {
  checkPin_(pin);
  const dataUrl = String(d.dataUrl || '');
  const m = dataUrl.match(/^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Format gambar tidak valid');
  if (dataUrl.length > 48000) throw new Error('Gambar terlalu besar');
  // Arsipkan juga ke folder Uploads di Drive (tidak wajib berhasil)
  try {
    const blob = Utilities.newBlob(Utilities.base64Decode(m[3]), m[1], 'logo-sekolah.' + (m[2] === 'jpeg' ? 'jpg' : m[2]));
    const folder = DriveApp.getFolderById(CONFIG.UPLOADS_FOLDER);
    const old = PropertiesService.getScriptProperties().getProperty('LOGO_FILE_ID');
    if (old) { try { DriveApp.getFileById(old).setTrashed(true); } catch (e) { /* abaikan */ } }
    const f = folder.createFile(blob);
    PropertiesService.getScriptProperties().setProperty('LOGO_FILE_ID', f.getId());
    setSetting_('LOGO_FILE_ID', f.getId());
  } catch (e) { /* abaikan error Drive */ }
  setSetting_('LOGO_DATA', dataUrl);
  log_('PENGATURAN', '', 'Logo diperbarui');
  invalidate_();
  return { logo: dataUrl };
}

function changePin_(d, oldPin) {
  checkPin_(oldPin);
  const p = String(d.newPin || '');
  if (!/^\d{4}$/.test(p)) throw new Error('PIN harus 4 angka');
  setSetting_('PIN', p);
  log_('PENGATURAN', '', 'PIN diganti');
  return { ok: true };
}

function sendTestEmail_(d, pin) {
  checkPin_(pin);
  const email = String(d.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Format email tidak valid');
  const contoh = {
    judul: 'Contoh: Flyer Juara Lomba Tahfidz', tanggal: addDays_(today_(), 1), jam: '16:00', platform: ['IG', 'WA'],
    kategori: 'Prestasi Siswa', format: 'Flyer/Gambar', brief: 'Ini adalah email uji dari Konten Planner. Pengingat asli akan berisi keterangan konten yang sebenarnya.',
    link_referensi: [], link_bahan: ''
  };
  MailApp.sendEmail({ to: email, subject: '[Uji] Pengingat Konten Planner', htmlBody: emailHtml_(contoh, 'Penanggung Jawab'), name: CONFIG.APP_NAME });
  return { ok: true, sisaKuota: MailApp.getRemainingDailyQuota() };
}

// ============================================
// PENGINGAT EMAIL H-1 (dipanggil trigger harian)
// ============================================
function kirimPengingatHarian() {
  const set = readSettings_();
  if (!isTrue_(set.PENGINGAT_AKTIF)) return;
  const besok = addDays_(today_(), 1);
  const tim = {};
  readTable_(CONFIG.SHEET.tim).forEach(t => { tim[t.id] = t; });
  withLock_(() => {
    const sh = getSheet(CONFIG.SHEET.konten);
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const vals = sh.getRange(2, 1, n, HEADERS.Konten.length).getDisplayValues();
    const col = HEADERS.Konten.indexOf('pengingat_terkirim') + 1;
    let terkirim = 0;
    vals.forEach((row, i) => {
      const o = {}; HEADERS.Konten.forEach((h, j) => { o[h] = row[j]; });
      const k = rowToKonten_(o);
      const sudah = String(o.pengingat_terkirim || '').trim();
      // nilai kolom = tanggal yang sudah diingatkan; bila tanggal diubah di sheet, pengingat dikirim lagi
      if (k.tanggal !== besok || k.terlaksana || sudah === k.tanggal || sudah.toUpperCase() === 'TRUE') return;
      const pjs = String(k.pj_id || '').split(',').map(id => tim[id.trim()]).filter(Boolean);
      const semua = pjs.map(p => p.nama).join(', ');
      let kirim = 0;
      pjs.forEach(pj => {                                         // kirim ke SETIAP penanggung jawab
        const email = String(pj.email || '').trim();
        if (!email || /@contoh\.invalid$/i.test(email)) return;   // email placeholder dilewati
        if (MailApp.getRemainingDailyQuota() < 1) return;
        try {
          MailApp.sendEmail({ to: email, subject: '[Pengingat] Konten besok: ' + k.judul + ' — ' + k.jam + ' WIB', htmlBody: emailHtml_(k, pj.nama, semua), name: CONFIG.APP_NAME });
          kirim++;
        } catch (e) { Logger.log('Gagal kirim ke ' + email + ': ' + e.message); }
      });
      if (kirim) { sh.getRange(i + 2, col).setValue(k.tanggal); terkirim += kirim; }
    });
    if (terkirim) { log_('PENGINGAT', '', terkirim + ' email terkirim'); invalidate_(); }
  });
}

function emailHtml_(k, nama, semuaPj) {
  const set = readSettings_();
  const url = set.APP_URL || '';
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tgl = Utilities.formatDate(new Date(k.tanggal + 'T12:00:00+07:00'), CONFIG.TZ, 'EEEE, d MMMM yyyy');
  const links = (k.link_referensi || []).map(u => `<li><a href="${e(u)}">${e(u)}</a></li>`).join('');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1E2B24">
    <div style="background:#E7F5EC;border-radius:16px;padding:20px">
      <div style="font-size:13px;color:#2F7D57;font-weight:bold">${e(set.NAMA_SEKOLAH || 'SDIT Al-Multazam')} · Konten Planner</div>
      <h2 style="margin:8px 0">${e(k.judul)}</h2>
      <div>Assalamu'alaikum <b>${e(nama)}</b>, konten ini dijadwalkan tayang <b>besok</b>.</div></div>
    <table style="width:100%;margin:16px 0;font-size:14px;border-collapse:collapse">
      <tr><td style="padding:6px 0;color:#5F6F67;width:120px">Tanggal</td><td><b>${e(tgl)}</b></td></tr>
      <tr><td style="padding:6px 0;color:#5F6F67">Jam</td><td><b>${e(k.jam)} WIB</b></td></tr>
      ${semuaPj ? `<tr><td style="padding:6px 0;color:#5F6F67">Tim</td><td>${e(semuaPj)}</td></tr>` : ''}
      <tr><td style="padding:6px 0;color:#5F6F67">Platform</td><td>${e((k.platform || []).join(', '))}</td></tr>
      <tr><td style="padding:6px 0;color:#5F6F67">Kategori</td><td>${e(k.kategori)}</td></tr>
      <tr><td style="padding:6px 0;color:#5F6F67">Format</td><td>${e(k.format)}</td></tr></table>
    ${k.brief ? `<div style="background:#F5F8F4;border-radius:12px;padding:14px;white-space:pre-wrap;font-size:14px"><b>Keterangan:</b><br>${e(k.brief)}</div>` : ''}
    ${links ? `<p style="font-size:14px"><b>Referensi:</b></p><ul style="font-size:14px">${links}</ul>` : ''}
    ${k.link_bahan ? `<p style="font-size:14px"><b>Bahan:</b> <a href="${e(k.link_bahan)}">${e(k.link_bahan)}</a></p>` : ''}
    ${url ? `<p style="text-align:center;margin:24px 0"><a href="${e(url)}" style="background:#2F7D57;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Buka Aplikasi</a></p>` : ''}
    <p style="font-size:12px;color:#5F6F67;text-align:center">Jangan lupa centang "Terlaksana" setelah tayang (link postingan boleh ditempel). Jazakumullah khairan.</p></div>`;
}

function pasangTrigger_(jam) {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'kirimPengingatHarian') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('kirimPengingatHarian').timeBased().everyDays(1).atHour(Number(jam)).inTimezone(CONFIG.TZ).create();
}

// ============================================
// KEAMANAN PIN
// ============================================
function checkPin_(pin) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pin_fail') || 0);
  if (fails >= 5) throw new Error('Terlalu banyak percobaan PIN. Coba lagi 10 menit lagi.');
  const set = readSettings_();
  if (String(pin || '') !== String(set.PIN || '1234')) {
    cache.put('pin_fail', String(fails + 1), 600);
    throw new Error('PIN salah');
  }
  if (fails) cache.remove('pin_fail');
}

// ============================================
// UTILITIES
// ============================================
function buildResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

let _ss = null, _kontenOk = false;
function getSheet(name) {
  if (!CONFIG.SPREADSHEET_ID) throw new Error('Setup belum dijalankan. Jalankan setupAppEnvironment() dulu.');
  _ss = _ss || SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sh = _ss.getSheetByName(name);
  if (!sh) throw new Error('Sheet "' + name + '" tidak ditemukan');
  if (name === CONFIG.SHEET.konten && !_kontenOk) {           // migrasi otomatis: tambah kolom baru bila belum ada
    _kontenOk = true;
    if (sh.getLastColumn() < HEADERS.Konten.length) {
      sh.getRange(1, 1, 1, HEADERS.Konten.length).setValues([HEADERS.Konten]);
      sh.getRange(1, HEADERS.Konten.length, sh.getMaxRows(), 1).setNumberFormat('@');
    }
  }
  return sh;
}

function readTable_(name) {
  const sh = getSheet(name);
  const lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 2) return [];
  const vals = sh.getRange(1, 1, lr, lc).getDisplayValues();
  const head = vals[0];
  return vals.slice(1).map(r => { const o = {}; head.forEach((h, i) => { o[h] = r[i]; }); return o; });
}

function writeTable_(name, rows) {
  const sh = getSheet(name);
  const lr = sh.getLastRow();
  if (lr > 1) sh.getRange(2, 1, lr - 1, sh.getLastColumn()).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

function rowObj_(sh, r, head) {
  const v = sh.getRange(r, 1, 1, head.length).getDisplayValues()[0];
  const o = {}; head.forEach((h, i) => { o[h] = v[i]; }); return o;
}

function findRow_(sh, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1 || !id) return 0;
  const ids = sh.getRange(2, 1, n, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === String(id)) return i + 2;
  return 0;
}

function readSettings_() {
  const o = {};
  readTable_(CONFIG.SHEET.pengaturan).forEach(r => { if (r.key) o[r.key] = r.value; });
  return o;
}

function setSetting_(key, value) {
  const sh = getSheet(CONFIG.SHEET.pengaturan);
  const n = sh.getLastRow() - 1;
  const keys = n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues() : [];
  for (let i = 0; i < keys.length; i++) {
    if (keys[i][0] === key) { sh.getRange(i + 2, 2).setValue(clean_(value)); return; }
  }
  sh.appendRow([key, clean_(value), '']);
}

function log_(aksi, id, ringkasan) {
  try { getSheet(CONFIG.SHEET.log).appendRow([new Date().toISOString(), aksi, id || '', clean_(String(ringkasan || '').slice(0, 200))]); } catch (e) { /* abaikan */ }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Server sedang sibuk, coba lagi sebentar');
  try { return fn(); } finally { lock.releaseLock(); }
}

function invalidate_() { CacheService.getScriptCache().remove(CONFIG.CACHE_KEY); }
function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function isUrl_(s) { return /^https?:\/\/\S+\.\S+/i.test(String(s || '').trim()); }
function str_(s, max) { return String(s == null ? '' : s).trim().slice(0, max); }
function pad2_(n) { return ('0' + Number(n || 0)).slice(-2); }
/** Cegah teks dianggap rumus di Sheets */
function clean_(v) { const s = v == null ? '' : String(v); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function today_() { return Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyy-MM-dd'); }
function addDays_(s, n) {
  const p = s.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}

// ============================================
// SETUP — Jalankan SEKALI saat pertama install
// ============================================
function setupAppEnvironment() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SPREADSHEET_ID')) {
    try {
      SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
      throw new Error('STOP: setup sudah pernah dijalankan. Spreadsheet: https://docs.google.com/spreadsheets/d/' + props.getProperty('SPREADSHEET_ID'));
    } catch (e) { if (/STOP/.test(e.message)) throw e; /* spreadsheet lama sudah dihapus → lanjut setup baru */ }
  }
  Logger.log('🚀 Memulai setup ' + CONFIG.APP_NAME + '...');

  // 1. Folder Drive
  const root = DriveApp.createFolder('📁 ' + CONFIG.APP_NAME);
  const uploads = root.createFolder('📂 Uploads');
  Logger.log('✅ Folder root: ' + root.getUrl());

  // 2. Spreadsheet
  const ss = SpreadsheetApp.create('🗃️ Database — ' + CONFIG.APP_NAME);
  ss.setSpreadsheetTimeZone(CONFIG.TZ);
  DriveApp.getFileById(ss.getId()).moveTo(root);

  const style = (sh, n, color) => {
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground(color || '#2F7D57').setFontColor('#ffffff');
  };
  const mk = (name, head, asText) => {
    const sh = ss.insertSheet(name);
    if (asText) sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');   // semua teks polos
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    style(sh, head.length);
    return sh;
  };

  // AppConfig (catatan permanen ID)
  const cfg = ss.getActiveSheet().setName(CONFIG.SHEET.config);
  cfg.getRange(1, 1, 6, 3).setValues([
    ['key', 'value', 'keterangan'],
    ['APP_NAME', CONFIG.APP_NAME, 'Nama aplikasi'],
    ['ROOT_FOLDER_ID', root.getId(), 'ID folder root Drive'],
    ['UPLOADS_ID', uploads.getId(), 'ID folder uploads (logo)'],
    ['SPREADSHEET_ID', ss.getId(), 'ID spreadsheet ini'],
    ['CREATED_AT', new Date().toISOString(), 'Tanggal setup']
  ]);
  style(cfg, 3, '#4A90D9');

  // Sheet data
  const kon = mk(CONFIG.SHEET.konten, HEADERS.Konten, true);
  const tim = mk(CONFIG.SHEET.tim, HEADERS.Tim, true);
  const kat = mk(CONFIG.SHEET.kategori, HEADERS.Kategori, true);
  const pen = mk(CONFIG.SHEET.pengaturan, HEADERS.Pengaturan, true);
  mk(CONFIG.SHEET.log, HEADERS.Log, true);

  // 3. Data awal: Tim
  const avatars = ['#4FAE7E', '#F4A261', '#5B8DEF', '#E76F8E', '#8E6CEF', '#2BB3A3', '#E9B949', '#EF7C5B', '#5FA8D3'];
  const nama = [['Hary Hidayat', 'hary.hidayat'], ['Tia Sugiyanti', 'tia.sugiyanti'], ['Nabilla Cahyanisa', 'nabilla.cahyanisa'],
    ['Ardini Najwa Gholiyah', 'ardini.najwa'], ['Novianti Ramadani', 'novianti.ramadani'], ['Miranda Br Surbakti', 'miranda.surbakti'],
    ['Bintang Nur Azizah Muhairiry', 'bintang.azizah'], ['Dini Silviyani', 'dini.silviyani'], ['Rahma Adzkiyati Aziza', 'rahma.aziza']];
  tim.getRange(2, 1, nama.length, 5).setValues(nama.map((n, i) => ['PJ' + ('00' + (i + 1)).slice(-3), n[0], n[1] + '@contoh.invalid', avatars[i], 'TRUE']));

  // Kategori
  const kats = [['Kegiatan Sekolah', '#E3F2FD', 'school'], ['Prestasi Siswa', '#FFF4D6', 'trophy'], ['Islami/Hadits', '#E7F5EC', 'moon'],
    ['Info PPDB', '#EDE7F6', 'grad'], ['Pengumuman', '#FDE8E8', 'megaphone'], ['Hari Besar Islam/Nasional', '#FFF1E4', 'star'],
    ['Edukasi', '#E0F4F4', 'book'], ['Parenting', '#FCE7F3', 'heart']];
  kat.getRange(2, 1, kats.length, 4).setValues(kats.map(k => k.concat(['TRUE'])));

  // Pengaturan
  const pens = [
    ['NAMA_SEKOLAH', 'SDIT Al-Multazam', 'Tampil di header aplikasi'],
    ['PIN', '1234', 'PIN koordinator (4 angka, teks polos — boleh diganti langsung di sini)'],
    ['PENGINGAT_AKTIF', 'TRUE', 'TRUE/FALSE — saklar email pengingat H-1'],
    ['JAM_PENGINGAT', '07', 'Jam kirim pengingat (WIB, 05–21)'],
    ['RENTANG_DASHBOARD_HARI', '14', 'Fokus Beranda (hari)'],
    ['RENTANG_PERENCANAAN_HARI', '62', 'Batas maksimal tanggal rencana (hari)'],
    ['APP_URL', '', 'Diisi otomatis oleh aplikasi (link di email pengingat)'],
    ['LOGO_DATA', '', 'Logo (diisi dari menu Pengaturan)'],
    ['LOGO_FILE_ID', '', 'Arsip logo di Drive']
  ];
  pen.getRange(2, 1, pens.length, 3).setValues(pens);

  // Contoh konten (boleh dihapus)
  const t = today_(), now = new Date().toISOString();
  const contoh = [
    { id: Utilities.getUuid(), judul: 'Hadits Pekan Ini: Senyum adalah Sedekah', tanggal: addDays_(t, 1), jam: '06:30', platform: ['IG', 'WA'], kategori: 'Islami/Hadits', format: 'Carousel', pj_id: 'PJ003', brief: 'Carousel 3 slide: teks hadits, terjemahan, dan penerapan untuk anak SD.' },
    { id: Utilities.getUuid(), judul: 'Info PPDB Gelombang 2', tanggal: addDays_(t, 3), jam: '09:00', platform: ['IG', 'TikTok', 'YouTube'], kategori: 'Info PPDB', format: 'Video/Reels', pj_id: 'PJ005', brief: 'Video promosi PPDB 60 detik: program tahfidz, fasilitas, link pendaftaran.' },
    { id: Utilities.getUuid(), judul: 'Flyer Prestasi Siswa', tanggal: addDays_(t, 6), jam: '16:00', platform: ['IG', 'WA'], kategori: 'Prestasi Siswa', format: 'Flyer/Gambar', pj_id: 'PJ001', brief: 'Flyer ucapan selamat untuk siswa berprestasi. Foto siswa + piala, warna hijau sekolah.' }
  ].map(k => Object.assign({ link_referensi: [], link_bahan: '', terlaksana: false, tgl_terlaksana: '', link_ig: '', link_tiktok: '', link_youtube: '', pengingat_terkirim: false, dibuat_pada: now, diubah_pada: now }, k));
  kon.getRange(2, 1, contoh.length, HEADERS.Konten.length).setValues(contoh.map(kontenToRow_));

  [kon, tim, kat, pen].forEach(sh => sh.autoResizeColumns(1, Math.min(sh.getLastColumn(), 12)));

  // 4. Script Properties
  props.setProperties({ SPREADSHEET_ID: ss.getId(), ROOT_FOLDER_ID: root.getId(), UPLOADS_FOLDER: uploads.getId() });

  // 5. Trigger pengingat harian
  pasangTrigger_(7);

  Logger.log('✅ Setup selesai!');
  Logger.log('   SPREADSHEET_ID : ' + ss.getId());
  Logger.log('   ROOT_FOLDER_ID : ' + root.getId());
  Logger.log('   UPLOADS_FOLDER : ' + uploads.getId());
  Logger.log('   Spreadsheet    : ' + ss.getUrl());
  Logger.log('   Drive Folder   : ' + root.getUrl());
  Logger.log('✅ Trigger pengingat H-1 terpasang (07.00 WIB)');
  Logger.log('➡️  Lanjut: Deploy → New deployment → Web app (Execute as: Me, Access: Anyone)');
}

/** Uji cepat dari editor: jalankan, lalu lihat Execution log */
function tesBacaData() {
  const d = getAll_();
  Logger.log('Konten: ' + d.konten.length + ' | Tim: ' + d.tim.length + ' | Kategori: ' + d.kategori.length);
}
