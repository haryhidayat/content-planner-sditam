/* ============================================================
   API LAYER — komunikasi ke Google Apps Script (REST JSON)
   + MODE DEMO (backend tiruan di localStorage) bila GAS_URL kosong
   ============================================================ */

const APP_CONST = {
  PLATFORMS: [
    { key: 'IG', label: 'Instagram', icon: 'ig', field: 'link_ig' },
    { key: 'TikTok', label: 'TikTok', icon: 'tt', field: 'link_tiktok' },
    { key: 'YouTube', label: 'YouTube', icon: 'yt', field: 'link_youtube' },
    { key: 'WA', label: 'WhatsApp', icon: 'wa', field: null }
  ],
  FORMATS: ['Flyer/Gambar', 'Carousel', 'Video/Reels', 'Story', 'Teks/Broadcast'],
  PASTELS: ['#E3F2FD', '#FFF4D6', '#E7F5EC', '#EDE7F6', '#FDE8E8', '#FFF1E4', '#E0F4F4', '#FCE7F3', '#EEF2E3', '#E8EAF6'],
  AVATARS: ['#4FAE7E', '#F4A261', '#5B8DEF', '#E76F8E', '#8E6CEF', '#2BB3A3', '#E9B949', '#EF7C5B', '#5FA8D3', '#9C7A54'],
  CAT_ICONS: ['school', 'trophy', 'moon', 'grad', 'megaphone', 'star', 'book', 'heart', 'image', 'bell', 'users', 'tag']
};

/* ---------- Aturan bisnis (dipakai frontend & mode demo; server memeriksa ulang) ---------- */
const Rules = {
  isUrl(s) { return /^https?:\/\/\S+\.\S+/i.test(String(s || '').trim()); },
  domainOk(field, url) {
    const u = String(url || '').toLowerCase();
    if (field === 'link_ig') return /(^|\.|\/)instagram\.com/.test(u) || /instagr\.am/.test(u);
    if (field === 'link_tiktok') return /tiktok\.com/.test(u);
    if (field === 'link_youtube') return /youtube\.com|youtu\.be/.test(u);
    return true;
  },
  /** Validasi data konten; kembalikan objek {field: pesan} */
  validateKonten(k, settings) {
    const e = {};
    if (!String(k.judul || '').trim()) e.judul = 'Judul wajib diisi';
    else if (k.judul.length > 120) e.judul = 'Maksimal 120 karakter';
    if (!k.tanggal) e.tanggal = 'Tanggal wajib diisi';
    else {
      const max = addDays(todayStr(), Number(settings.rentangPerencanaan || 62));
      if (k.tanggal > max) e.tanggal = 'Maksimal ' + fmtDate(max, 'long') + ' (± 2 bulan ke depan)';
    }
    if (!k.jam) e.jam = 'Jam wajib diisi';
    if (!k.platform || !k.platform.length) e.platform = 'Pilih minimal satu platform';
    if (!k.kategori) e.kategori = 'Pilih kategori';
    if (!k.format) e.format = 'Pilih format';
    if (!String(k.pj_id || '').split(',').filter(Boolean).length) e.pj_id = 'Pilih minimal satu penanggung jawab';
    if (!String(k.brief || '').trim()) e.brief = 'Brief wajib diisi';
    else if (k.brief.length > 2000) e.brief = 'Maksimal 2.000 karakter';
    (k.link_referensi || []).forEach(l => { if (l && !Rules.isUrl(l)) e.link_referensi = 'Link harus diawali http:// atau https://'; });
    if (k.link_bahan && !Rules.isUrl(k.link_bahan)) e.link_bahan = 'Link harus diawali http:// atau https://';
    return e;
  },
  onlyWA(platform) { return platform.length === 1 && platform[0] === 'WA'; },
  /** Validasi centang terlaksana. links = {link_ig, link_tiktok, link_youtube} */
  validateTerlaksana(k, links) {
    for (const f of ['link_ig', 'link_tiktok', 'link_youtube']) {
      const v = String(links[f] || '').trim();
      if (!v) continue;
      if (!Rules.isUrl(v)) return { field: f, msg: 'Link harus diawali https://' };
      if (!Rules.domainOk(f, v)) return { field: f, msg: 'Link tidak sesuai platformnya' };
    }
    if (Rules.onlyWA(k.platform)) return null;
    const ada = ['link_ig', 'link_tiktok', 'link_youtube'].some(f => String(links[f] || '').trim());
    return ada ? null : { field: null, msg: 'Isi minimal satu link hasil (IG / TikTok / YouTube)' };
  }
};

/* ---------- Utilitas tanggal (zona waktu perangkat; WIB) ---------- */
function pad(n) { return String(n).padStart(2, '0'); }
function toDateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function todayStr() { return toDateStr(new Date()); }
function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return toDateStr(d); }
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_P = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_P = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function fmtDate(s, mode = 'short') {
  if (!s) return '-';
  const d = parseDate(s);
  if (mode === 'long') return HARI_P[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN_P[d.getMonth()] + ' ' + d.getFullYear();
  return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
}

/* ============================================================
   KLIEN API
   ============================================================ */
const API = (() => {
  const DEMO = !GAS_URL || /XXXX/.test(GAS_URL);

  async function withTimeout(promise, ms = 25000) {
    let t;
    const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('Koneksi lambat, coba lagi')), ms); });
    try { return await Promise.race([promise, timeout]); } finally { clearTimeout(t); }
  }

  /** GET ke GAS */
  async function get(action) {
    if (DEMO) return Demo.handle(action, {});
    const res = await withTimeout(fetch(`${GAS_URL}?action=${encodeURIComponent(action)}&_=${Date.now()}`, { redirect: 'follow' }));
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'Gagal memuat data');
    return json.data;
  }

  /** POST ke GAS — WAJIB text/plain agar tidak memicu CORS preflight */
  async function post(action, data, pin) {
    if (DEMO) return Demo.handle(action, data, pin);
    const res = await withTimeout(fetch(GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, data, pin })
    }));
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'Terjadi kesalahan');
    return json.data;
  }

  return { DEMO, get, post };
})();

/* ============================================================
   MODE DEMO — meniru backend GAS di localStorage
   ============================================================ */
const Demo = (() => {
  const KEY = 'kp_demo_db_v1';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function seed() {
    const nama = ['Hary Hidayat', 'Tia Sugiyanti', 'Nabilla Cahyanisa', 'Ardini Najwa Gholiyah', 'Novianti Ramadani',
      'Miranda Br Surbakti', 'Bintang Nur Azizah Muhairiry', 'Dini Silviyani', 'Rahma Adzkiyati Aziza'];
    const tim = nama.map((n, i) => ({
      id: 'PJ' + pad(i + 1).padStart(3, '0'), nama: n,
      email: n.toLowerCase().split(' ').slice(0, 2).join('.') + '@contoh.invalid',
      warna: APP_CONST.AVATARS[i % 10], aktif: true
    }));
    const kategori = [
      ['Kegiatan Sekolah', '#E3F2FD', 'school'], ['Prestasi Siswa', '#FFF4D6', 'trophy'], ['Islami/Hadits', '#E7F5EC', 'moon'],
      ['Info PPDB', '#EDE7F6', 'grad'], ['Pengumuman', '#FDE8E8', 'megaphone'], ['Hari Besar Islam/Nasional', '#FFF1E4', 'star'],
      ['Edukasi', '#E0F4F4', 'book'], ['Parenting', '#FCE7F3', 'heart']
    ].map(([n, w, ic]) => ({ nama: n, warna: w, ikon: ic, aktif: true }));
    const t = todayStr();
    const now = new Date().toISOString();
    const mk = (o) => Object.assign({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2), link_referensi: [], link_bahan: '',
      terlaksana: false, tgl_terlaksana: '', link_ig: '', link_tiktok: '', link_youtube: '',
      pengingat_terkirim: false, dibuat_pada: addDays(t, -10) + 'T08:00:00', diubah_pada: now
    }, o);
    const konten = [
      mk({ judul: 'Flyer Juara 1 Lomba Tahfidz Kecamatan', tanggal: addDays(t, -3), jam: '16:00', platform: ['IG', 'WA'], kategori: 'Prestasi Siswa', format: 'Flyer/Gambar', pj_id: 'PJ001', brief: 'Flyer ucapan selamat untuk Ananda juara 1 tahfidz. Foto siswa dengan piala, warna hijau sekolah, sertakan doa singkat.', terlaksana: true, tgl_terlaksana: now, link_ig: 'https://www.instagram.com/p/contoh1/' }),
      mk({ judul: 'Reels Kegiatan Market Day Kelas 4', tanggal: addDays(t, -1), jam: '19:00', platform: ['IG', 'TikTok'], kategori: 'Kegiatan Sekolah', format: 'Video/Reels', pj_id: 'PJ002', brief: 'Video 30–45 detik suasana market day, highlight siswa berjualan & testimoni guru. Musik ceria.', link_referensi: ['https://www.instagram.com/explore/'] }),
      mk({ judul: 'Hadits Pekan Ini: Senyum adalah Sedekah', tanggal: t, jam: '06:30', platform: ['IG', 'WA'], kategori: 'Islami/Hadits', format: 'Carousel', pj_id: 'PJ003', brief: 'Carousel 3 slide: teks hadits Arab, terjemahan, dan aplikasi untuk anak SD. Desain lembut.' }),
      mk({ judul: 'Broadcast Pengingat Libur Semester', tanggal: t, jam: '15:00', platform: ['WA'], kategori: 'Pengumuman', format: 'Teks/Broadcast', pj_id: 'PJ004', brief: 'Pesan singkat untuk grup wali murid: tanggal libur, jadwal masuk kembali, dan pengambilan rapor.' }),
      mk({ judul: 'Info PPDB Gelombang 2', tanggal: addDays(t, 2), jam: '09:00', platform: ['IG', 'TikTok', 'YouTube'], kategori: 'Info PPDB', format: 'Video/Reels', pj_id: 'PJ005,PJ001,PJ002', brief: 'Video promosi PPDB: keunggulan program tahfidz, fasilitas, dan link pendaftaran. Durasi 60 detik.', link_referensi: ['https://www.youtube.com/'], link_bahan: 'https://drive.google.com/' }),
      mk({ judul: 'Tips Parenting: Membiasakan Anak Shalat', tanggal: addDays(t, 4), jam: '19:30', platform: ['IG'], kategori: 'Parenting', format: 'Carousel', pj_id: 'PJ006', brief: '5 tips praktis untuk orang tua membiasakan anak shalat tepat waktu. Gaya ilustrasi.' }),
      mk({ judul: 'Edukasi: Cara Cuci Tangan yang Benar', tanggal: addDays(t, 7), jam: '10:00', platform: ['TikTok', 'IG'], kategori: 'Edukasi', format: 'Video/Reels', pj_id: 'PJ007', brief: 'Video siswa kelas 1 memperagakan 6 langkah cuci tangan. Teks besar di layar.' }),
      mk({ judul: 'Peringatan Hari Ibu', tanggal: addDays(t, 11), jam: '07:00', platform: ['IG', 'WA'], kategori: 'Hari Besar Islam/Nasional', format: 'Flyer/Gambar', pj_id: 'PJ008', brief: 'Flyer ucapan Hari Ibu dengan kutipan ayat tentang berbakti kepada ibu.' }),
      mk({ judul: 'Dokumentasi Outing Class Kelas 5', tanggal: addDays(t, 24), jam: '16:00', platform: ['YouTube'], kategori: 'Kegiatan Sekolah', format: 'Video/Reels', pj_id: 'PJ009', brief: 'Vlog singkat outing class 3–5 menit untuk YouTube sekolah.' })
    ];
    return {
      settings: { namaSekolah: 'SDIT Al-Multazam', logo: '', rentangDashboard: 14, rentangPerencanaan: 62, appUrl: '' },
      admin: { pengingatAktif: true, jamPengingat: '07' },
      pin: '1234', tim, kategori, konten
    };
  }

  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.konten) return d; } catch (e) { /* abaikan */ }
    const d = seed(); save(d); return d;
  }
  function save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  function needPin(db, pin) { if (String(pin) !== String(db.pin)) throw new Error('PIN salah'); }
  function pub(db) {
    return { settings: db.settings, tim: db.tim.map(({ email, ...t }) => t), kategori: db.kategori, konten: db.konten, serverTime: new Date().toISOString() };
  }

  async function handle(action, data, pin) {
    await sleep(action === 'getAll' ? 350 : 250);
    const db = load();
    const now = new Date().toISOString();
    switch (action) {
      case 'getAll': return pub(db);
      case 'saveKonten': {
        const err = Rules.validateKonten(data, db.settings);
        if (Object.keys(err).length) throw new Error(Object.values(err)[0]);
        const i = db.konten.findIndex(k => k.id === data.id);
        if (i >= 0) {
          const old = db.konten[i];
          const reset = old.tanggal !== data.tanggal || old.jam !== data.jam;
          db.konten[i] = Object.assign({}, old, data, { diubah_pada: now, pengingat_terkirim: reset ? false : old.pengingat_terkirim });
        } else {
          db.konten.push(Object.assign({ terlaksana: false, tgl_terlaksana: '', link_ig: '', link_tiktok: '', link_youtube: '', pengingat_terkirim: false, dibuat_pada: now }, data, { diubah_pada: now }));
        }
        save(db); return db.konten.find(k => k.id === data.id);
      }
      case 'setTerlaksana': {
        const k = db.konten.find(x => x.id === data.id);
        if (!k) throw new Error('Konten tidak ditemukan');
        if (data.status) {
          const v = Rules.validateTerlaksana(k, data.links || {});
          if (v) throw new Error(v.msg);
          Object.assign(k, data.links, { terlaksana: true, tgl_terlaksana: now });
        } else Object.assign(k, { terlaksana: false, tgl_terlaksana: '' });
        k.diubah_pada = now; save(db); return k;
      }
      case 'deleteKonten': needPin(db, pin); db.konten = db.konten.filter(k => k.id !== data.id); save(db); return { id: data.id };
      case 'verifyPin': needPin(db, pin); return { ok: true };
      case 'getAdmin': needPin(db, pin); return Object.assign({ tim: db.tim }, db.admin);
      case 'saveSettings': {
        needPin(db, pin);
        ['namaSekolah', 'appUrl'].forEach(f => { if (data[f] != null) db.settings[f] = data[f]; });
        ['pengingatAktif', 'jamPengingat'].forEach(f => { if (data[f] != null) db.admin[f] = data[f]; });
        save(db); return { settings: db.settings, admin: db.admin };
      }
      case 'saveTim': {
        needPin(db, pin);
        if (data.some(t => !String(t.nama || '').trim())) throw new Error('Nama anggota wajib diisi');
        db.tim = data; save(db); return db.tim;
      }
      case 'saveKategori': {
        needPin(db, pin);
        data.forEach(c => { if (c.asal && c.asal !== c.nama) db.konten.forEach(k => { if (k.kategori === c.asal) k.kategori = c.nama; }); });
        db.kategori = data.map(({ asal, ...c }) => c); save(db); return db.kategori;
      }
      case 'uploadLogo': needPin(db, pin); db.settings.logo = data.dataUrl; save(db); return { logo: data.dataUrl };
      case 'changePin': needPin(db, pin); if (!/^\d{4}$/.test(data.newPin)) throw new Error('PIN harus 4 angka'); db.pin = data.newPin; save(db); return { ok: true };
      case 'sendTestEmail': needPin(db, pin); return { ok: true, demo: true };
      default: throw new Error('Action tidak dikenal');
    }
  }
  function reset() { localStorage.removeItem(KEY); }
  return { handle, reset };
})();
