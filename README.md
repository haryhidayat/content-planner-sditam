# Konten Planner SDIT Al-Multazam

Aplikasi web untuk merencanakan, menugaskan, dan memantau konten media sosial sekolah (Instagram, TikTok, YouTube, WhatsApp). Tampilannya diutamakan untuk HP dan bisa dipakai tanpa login.

- **Frontend:** HTML/CSS/JS murni, di-hosting di GitHub Pages (folder root repo ini)
- **Backend:** Google Apps Script sebagai REST API JSON (`backend/Kode.gs`) dengan Google Sheets sebagai database
- **Spesifikasi:** [`PRD-Konten-Planner-SDIT-Al-Multazam.md`](PRD-Konten-Planner-SDIT-Al-Multazam.md)
- **Cara pasang:** [`PANDUAN-INSTALASI.md`](PANDUAN-INSTALASI.md)

## Fitur
- **Beranda:** progres bulan ini, tab Belum / Sudah / Semua (bulan ini)
- **Kalender:** strip pekan yang bisa digeser, rencana hingga ± 2 bulan, dan timeline per hari
- **Form konten:** judul, tanggal & jam, platform, kategori, format, penanggung jawab, keterangan (opsional), link referensi & link bahan (tombol ON/OFF)
- **Ceklis terlaksana:** satu link hasil, opsional
- **Penanggung jawab:** daftar ceklis, bisa lebih dari satu orang (kerja bareng). Keterangan juga opsional (kolom `brief` di spreadsheet)
- **Statistik:** grafik batang per penanggung jawab, kategori, dan platform, plus unduh Excel
- **Pengaturan (PIN):** logo & nama sekolah, tim + email, kategori, pengingat email H-1, ganti PIN, link Kepala Sekolah
- **Mode Lihat** (`?mode=view`) untuk Kepala Sekolah
- **Mode Demo** otomatis bila `GAS_URL` di `js/config.js` masih kosong

## Struktur
```
index.html          ← halaman utama (root = situs GitHub Pages)
css/style.css
js/config.js        ← isi GAS_URL di sini
js/icons.js
js/api.js           ← klien API + aturan validasi + Mode Demo
js/app.js           ← SPA: router, tampilan, aksi
backend/Kode.gs     ← tempel ke Google Apps Script (bukan untuk Pages)
```
