# PRD FINAL — Konten Planner SDIT Al-Multazam

| Item | Keterangan |
|---|---|
| Nama Produk | Konten Planner SDIT Al-Multazam |
| Platform | Web App Google Apps Script (HtmlService), dioptimalkan untuk HP (mobile-first) |
| Database | Google Sheets |
| Penyimpanan Berkas | Google Drive (khusus logo sekolah) |
| Notifikasi | Gmail (MailApp) — pengingat H-1 |
| Versi Dokumen | 1.0 |
| Tanggal | 6 Desember 2026 |
| Zona Waktu Aplikasi | Asia/Jakarta (WIB) |

> **Catatan revisi implementasi (v1.1):** arsitektur dibangun sebagai **frontend terpisah di GitHub Pages + Google Apps Script sebagai REST API JSON** (`doGet`/`doPost` + `fetch`), bukan HtmlService/`google.script.run`. Logo disimpan sebagai gambar kecil di sheet `Pengaturan` (`LOGO_DATA`) dan diarsipkan ke Drive. Grafik statistik dibuat dengan HTML/CSS ringan (tanpa Chart.js). Email tim hanya dikirim ke browser setelah PIN dimasukkan.
>
> **Revisi v1.2 (permintaan pengguna):** brief **opsional**; ceklis terlaksana memakai **satu link hasil opsional** (kolom baru `link_hasil`, menggantikan aturan BR-03/04/05); satu konten bisa punya **beberapa penanggung jawab** (`pj_id` dipisah koma); tab Beranda menjadi **Belum · Sudah · Semua** (bulan ini); konten yang dicatat setelah jadwal lewat berstatus **Susulan**.

---

## 1. Judul & Ringkasan Eksekutif

**Konten Planner SDIT Al-Multazam** adalah aplikasi web ringan yang dibuka dari HP, tanpa login, untuk merencanakan, menugaskan, dan memantau konten media sosial sekolah (Instagram, TikTok, YouTube, WhatsApp).

Tim media bisa menjadwalkan konten hingga **2 bulan ke depan**. Beranda menampilkan fokus **2 pekan ke depan**. Setiap konten memuat brief, kategori, format, penanggung jawab, link referensi, dan link bahan. Konten diselesaikan lewat **ceklis "Terlaksana"** yang mewajibkan link hasil postingan. Halaman **Statistik** menampilkan capaian tiap penanggung jawab dalam grafik batang dan bisa diunduh ke Excel untuk laporan ke Kepala Sekolah. Kepala Sekolah mendapat **link khusus hanya-lihat**.

---

## 2. Latar Belakang & Tujuan Produk

### 2.1 Masalah Saat Ini
1. Jadwal posting media sosial sekolah sering terlupa atau terlambat.
2. Tidak jelas siapa yang bertugas untuk setiap konten.
3. Ide dan arahan konten tercecer di grup WhatsApp.
4. Sulit memantau konten mana yang sudah tayang beserta bukti link-nya.

### 2.2 Tujuan Produk
| # | Tujuan | Indikator Keberhasilan |
|---|---|---|
| T1 | Semua rencana konten terpusat di satu tempat | 100% konten dicatat di aplikasi, bukan di grup WA |
| T2 | Setiap konten punya penanggung jawab yang jelas | Tidak ada konten tanpa PJ |
| T3 | Keterlaksanaan terbukti | Setiap konten terlaksana (non-WA) punya ≥1 link hasil |
| T4 | Tidak ada konten terlupa | Pengingat email H-1 terkirim ke PJ |
| T5 | Kepala Sekolah dapat memantau tanpa repot | Link hanya-lihat dan unduhan Excel tersedia |

### 2.3 Di Luar Cakupan (Versi 1.0)
- Login/akun per pengguna.
- Unggah file konten (foto/video) ke aplikasi. Bahan cukup berupa link (Drive/Canva).
- Posting otomatis ke Instagram/TikTok/YouTube/WA.
- Mode gelap dan ekspor PDF.

---

## 3. Target Pengguna & Matriks Hak Akses (RBAC)

### 3.1 Profil Pengguna
| Peran | Siapa | Cara Akses | Perkiraan Jumlah |
|---|---|---|---|
| **Tim Media** | Seluruh anggota grup tim media | Link utama aplikasi | ± 9 orang, ± 5 aktif per hari |
| **Koordinator** | Anggota tim yang memegang PIN | Link utama + PIN | 1–2 orang |
| **Kepala Sekolah** | Kepala Sekolah / pimpinan | Link hanya-lihat (`?mode=view`) | 1–3 orang |

### 3.2 Data Awal Penanggung Jawab (Seed)
Daftar ini bisa ditambah atau dikurangi dari menu Pengaturan. Email untuk sementara diisi **placeholder** dan wajib diganti dengan email asli sebelum pengingat diaktifkan.

| No | Nama | Email (placeholder) |
|---|---|---|
| 1 | Hary Hidayat | hary.hidayat@contoh.invalid |
| 2 | Tia Sugiyanti | tia.sugiyanti@contoh.invalid |
| 3 | Nabilla Cahyanisa | nabilla.cahyanisa@contoh.invalid |
| 4 | Ardini Najwa Gholiyah | ardini.najwa@contoh.invalid |
| 5 | Novianti Ramadani | novianti.ramadani@contoh.invalid |
| 6 | Miranda Br Surbakti | miranda.surbakti@contoh.invalid |
| 7 | Bintang Nur Azizah Muhairiry | bintang.azizah@contoh.invalid |
| 8 | Dini Silviyani | dini.silviyani@contoh.invalid |
| 9 | Rahma Adzkiyati Aziza | rahma.aziza@contoh.invalid |

> Email dengan domain `contoh.invalid` **otomatis dilewati** oleh sistem pengingat, sehingga tidak ada email gagal kirim.

### 3.3 Matriks Hak Akses
| Aksi | Tim Media (link utama) | Koordinator (link utama + PIN) | Kepsek (link hanya-lihat) |
|---|:---:|:---:|:---:|
| Lihat Beranda, Kalender, Statistik | ✅ | ✅ | ✅ |
| Cari & filter konten | ✅ | ✅ | ✅ |
| Lihat detail konten & klik link | ✅ | ✅ | ✅ |
| Tambah konten | ✅ | ✅ | ❌ |
| Edit konten | ✅ | ✅ | ❌ |
| Centang / batalkan "Terlaksana" | ✅ | ✅ | ❌ |
| Unduh Excel laporan | ✅ | ✅ | ✅ |
| **Hapus konten** | ❌ | ✅ (PIN) | ❌ |
| **Buka Pengaturan** (nama/logo sekolah, tim, kategori, PIN, link kepsek) | ❌ | ✅ (PIN) | ❌ |

### 3.4 Mekanisme PIN
- PIN default: **`1234`**.
- Disimpan **apa adanya (tanpa hash/salt)** di sheet `Pengaturan` (kunci `PIN`), sesuai permintaan, agar mudah diganti langsung dari spreadsheet oleh pengelola.
- PIN **selalu diverifikasi di server** (Apps Script) untuk setiap aksi hapus dan simpan pengaturan. Verifikasi di sisi browser saja tidak cukup.
- Setelah PIN benar, browser menyimpan status "terbuka" di `sessionStorage` (hilang saat tab ditutup). Server tetap memeriksa PIN di setiap aksi berisiko.
- Batas percobaan: 5 kali salah dalam 10 menit memicu jeda 10 menit (dicatat di `CacheService`).

---

## 4. Arsitektur Data (Google Sheets & Google Drive) serta Integrasi Workspace

### 4.1 Struktur Spreadsheet `DB_KontenPlanner_SDIT_AlMultazam`

#### Sheet `Konten` (data utama)
| Kolom | Nama Field | Tipe | Wajib | Keterangan |
|---|---|---|:---:|---|
| A | `id` | Teks | ✅ | UUID, dibuat server (`Utilities.getUuid()`) |
| B | `judul` | Teks | ✅ | Maks. 120 karakter |
| C | `tanggal` | Tanggal (yyyy-MM-dd) | ✅ | Tanggal tayang |
| D | `jam` | Teks (HH:mm) | ✅ | Jam tayang |
| E | `platform` | Teks (dipisah koma) | ✅ | Kombinasi: `IG`, `TikTok`, `YouTube`, `WA` |
| F | `kategori` | Teks | ✅ | Dari sheet `Kategori` |
| G | `format` | Teks | ✅ | `Flyer/Gambar`, `Carousel`, `Video/Reels`, `Story`, `Teks/Broadcast` |
| H | `pj_id` | Teks | ✅ | Relasi ke `Tim.id` |
| I | `brief` | Teks panjang | ✅ | Arahan konten (maks. 2.000 karakter) |
| J | `link_referensi` | Teks (satu link per baris) | ⬜ | Bisa lebih dari satu, semua bisa diklik |
| K | `link_bahan` | Teks (URL) | ⬜ | Opsional (Drive/Canva) |
| L | `terlaksana` | Boolean | ✅ | Default `FALSE` |
| M | `tgl_terlaksana` | Datetime | ⬜ | Diisi otomatis saat dicentang |
| N | `link_ig` | Teks (URL) | ⬜* | *Lihat aturan validasi 4.3 |
| O | `link_tiktok` | Teks (URL) | ⬜* | |
| P | `link_youtube` | Teks (URL) | ⬜* | |
| Q | `pengingat_terkirim` | Boolean | ✅ | Default `FALSE`, diisi oleh pemicu pengingat |
| R | `dibuat_pada` | Datetime | ✅ | Otomatis |
| S | `diubah_pada` | Datetime | ✅ | Otomatis |

#### Sheet `Tim`
| Kolom | Field | Keterangan |
|---|---|---|
| A | `id` | Contoh `PJ001` |
| B | `nama` | Nama lengkap |
| C | `email` | Email pengingat |
| D | `warna` | Warna avatar pastel (hex), dibuat otomatis |
| E | `aktif` | `TRUE/FALSE`. Menghapus anggota = menonaktifkan (*soft delete*) agar statistik lama tetap utuh |

#### Sheet `Kategori`
| Kolom | Field | Keterangan |
|---|---|---|
| A | `nama` | Nama kategori |
| B | `warna` | Warna label pastel |
| C | `ikon` | Nama ikon (Material Symbols) |
| D | `aktif` | `TRUE/FALSE` (*soft delete*) |

Data awal: Kegiatan Sekolah, Prestasi Siswa, Islami/Hadits, Info PPDB, Pengumuman, Hari Besar Islam/Nasional, Edukasi, Parenting.

#### Sheet `Pengaturan` (kunci–nilai)
| Kunci | Nilai Awal | Keterangan |
|---|---|---|
| `NAMA_SEKOLAH` | SDIT Al-Multazam | Tampil di header |
| `LOGO_FILE_ID` | (kosong) | ID file logo di Drive |
| `PIN` | 1234 | Teks polos (lihat 3.4) |
| `PENGINGAT_AKTIF` | TRUE | Saklar pengingat email |
| `JAM_PENGINGAT` | 07 | Jam kirim pengingat harian (WIB) |
| `RENTANG_DASHBOARD_HARI` | 14 | Fokus Beranda (2 pekan) |
| `RENTANG_PERENCANAAN_HARI` | 62 | Batas tanggal maksimal saat input (± 2 bulan) |

#### Sheet `Log` (opsional, audit ringan)
`waktu`, `aksi` (TAMBAH/EDIT/CENTANG/BATAL_CENTANG/HAPUS/PENGATURAN), `konten_id`, `ringkasan`.

### 4.2 Google Drive
- Folder `KontenPlanner_SDIT_Assets/` dibuat otomatis oleh fungsi `setup()`.
- **Logo sekolah**: diunggah dari Pengaturan (PNG/JPG, maks. 1 MB, dikirim sebagai base64). File lama dipindah ke tempat sampah, dan file baru di-set "Siapa saja yang memiliki link dapat melihat". Logo ditampilkan via `https://drive.google.com/thumbnail?id={ID}&sz=w256`.

### 4.3 Aturan Bisnis & Validasi Data
| Kode | Aturan |
|---|---|
| BR-01 | Semua field wajib harus terisi sebelum konten disimpan. |
| BR-02 | `tanggal` tidak boleh melebihi hari ini + `RENTANG_PERENCANAAN_HARI`. Tanggal lampau tetap boleh (untuk mencatat konten susulan). |
| BR-03 | **Centang Terlaksana:** jika `platform` memuat IG, TikTok, atau YouTube, **minimal satu** dari `link_ig` / `link_tiktok` / `link_youtube` wajib diisi dengan URL valid. |
| BR-04 | **Pengecualian WA:** jika `platform` **hanya** `WA`, konten boleh dicentang tanpa link. |
| BR-05 | Validasi link per domain: `link_ig` → `instagram.com`, `link_tiktok` → `tiktok.com`, `link_youtube` → `youtube.com`/`youtu.be`. |
| BR-06 | Status turunan (tidak disimpan, dihitung): **Terlaksana**; **Terlambat** = tanggal+jam < sekarang dan belum terlaksana; **Hari Ini**; **Mendatang**. |
| BR-07 | Membatalkan centang akan mengosongkan `tgl_terlaksana`. Link hasil tetap disimpan. |
| BR-08 | Mengubah `tanggal`/`jam` akan me-reset `pengingat_terkirim` menjadi `FALSE`. |
| BR-09 | Anggota/kategori nonaktif tidak muncul di pilihan form, tetapi tetap tampil pada konten lama dan statistik. |

### 4.4 Integrasi Workspace
| Layanan | Kegunaan |
|---|---|
| `SpreadsheetApp` | CRUD data |
| `DriveApp` | Unggah & ambil logo |
| `MailApp` | Email pengingat H-1 |
| `ScriptApp` (time-driven trigger) | Pemicu harian pengingat |
| `CacheService` | Cache data baca (60 detik) dan pembatas percobaan PIN |
| `LockService` | Mencegah tabrakan simpan bersamaan |
| `PropertiesService` (Script Properties) | Menyimpan `SPREADSHEET_ID` dan `ASSET_FOLDER_ID` |

### 4.5 Pengingat Email H-1
- Pemicu harian pada `JAM_PENGINGAT` (default 07.00 WIB).
- Mengambil konten dengan `tanggal = besok`, `terlaksana = FALSE`, dan `pengingat_terkirim = FALSE`.
- Mengirim email HTML sederhana ke email PJ, berisi judul, tanggal & jam, platform, kategori, format, brief, link referensi, link bahan, dan tombol "Buka Aplikasi".
- Subjek: `[Pengingat] Konten besok: {judul} — {jam} WIB`.
- Email yang kosong atau berdomain `contoh.invalid` dilewati. Kuota `MailApp` akun Gmail biasa (±100 penerima/hari) jauh di atas kebutuhan (3–5 konten/pekan).

---

## 5. Persyaratan Fungsional (User Stories & Acceptance Criteria)

### F-01 Beranda (Dashboard)
**User story:** Sebagai anggota tim media, saya ingin langsung melihat tugas 2 pekan ke depan beserta progresnya, agar tahu apa yang harus dikerjakan.

**Acceptance criteria:**
- Header menampilkan logo dan nama sekolah, sapaan sesuai waktu ("Assalamu'alaikum, selamat pagi"), ikon 🔍 cari, dan ikon filter.
- **Kartu Progres** (gaya referensi): "X/Y konten terlaksana" dan persentase bulan berjalan, dengan progress bar bersegmen.
- Tab: **Hari Ini · 2 Pekan · Terlambat** (badge angka merah pada tab Terlambat bila > 0).
- Tab "2 Pekan" hanya menampilkan konten dari hari ini s.d. hari ini + 14 hari, dikelompokkan per tanggal dan diurutkan berdasarkan tanggal+jam.
- **Kartu Konten** menampilkan ikon kategori, judul, jam, cuplikan brief (2 baris), chip platform, avatar inisial PJ, chip format, dan tombol ceklis bulat.
- Konten terlaksana tampil redup dengan centang hijau. Konten terlambat diberi garis tepi oranye.
- Mengetuk kartu membuka **Detail Konten**.

### F-02 Kalender
**User story:** Sebagai anggota tim, saya ingin melihat dan merencanakan jadwal hingga 2 bulan ke depan.

**Acceptance criteria:**
- Pemilih bulan di atas ("Des 2026 ▾") dan **strip tanggal mingguan** (Sen–Min) yang bisa digeser.
- Tanggal yang memiliki konten diberi **titik penanda** (hijau = semua terlaksana, oranye = ada yang belum).
- Navigasi ke depan maksimal sampai `RENTANG_PERENCANAAN_HARI`. Navigasi ke belakang bebas (riwayat).
- Mengetuk tanggal menampilkan daftar konten hari itu dalam bentuk **timeline jam** (gaya referensi, kartu berwarna pastel sesuai kategori).
- Tombol "Tambah di tanggal ini" mengisi otomatis tanggal pada form.

### F-03 Tambah / Edit Konten
**User story:** Sebagai anggota tim, saya ingin mencatat rencana konten lengkap dengan arahannya, agar PJ tahu apa yang harus dibuat.

**Acceptance criteria:**
- Dibuka dari tombol ➕ bulat oranye di menu bawah atau tombol Edit di detail.
- Field: Judul, Tanggal (date picker), Jam (time picker), Platform (chip multi-pilih IG/TikTok/YouTube/WA), Kategori (chip satu pilihan), Format (chip satu pilihan), Penanggung Jawab (deretan avatar, satu pilihan), Brief (textarea), Link Referensi (bisa tambah baris), Link Bahan (opsional).
- Tombol **Simpan** di kanan atas (gaya referensi). Tombol nonaktif bila ada field wajib kosong, dan pesan kesalahan tampil di bawah field.
- Setelah simpan: notifikasi singkat (toast) "Konten tersimpan", kembali ke halaman sebelumnya, dan data langsung diperbarui (*optimistic UI*).

### F-04 Detail Konten & Ceklis Terlaksana
**User story:** Sebagai PJ, saya ingin menandai konten sudah tayang dan menempelkan link postingannya, agar ada bukti.

**Acceptance criteria:**
- Detail menampilkan semua field. **Semua link (referensi, bahan, hasil) bisa diklik** dan terbuka di tab baru (`target="_blank" rel="noopener"`).
- Tombol besar **"✔ Tandai Terlaksana"** membuka lembar bawah (*bottom sheet*) berisi input Link IG / TikTok / YouTube (hanya untuk platform yang dipilih pada konten).
- Aturan BR-03/04/05 diterapkan di browser **dan** diverifikasi ulang di server.
- Tombol **Salin Brief** untuk menyalin brief (memudahkan dibagikan ke grup WA).
- Tombol **Hapus** (ikon tempat sampah) meminta PIN, lalu konfirmasi "Yakin hapus?".
- Konten terlaksana menampilkan tombol "Batalkan Terlaksana".

### F-05 Pencarian & Filter
**Acceptance criteria:**
- Kotak cari mencocokkan judul dan brief (tanpa membedakan huruf besar/kecil).
- Filter: Penanggung Jawab, Kategori, Platform, Format, Status (Semua / Belum / Terlaksana / Terlambat).
- Filter aktif tampil sebagai chip yang bisa dihapus satu per satu.
- Pencarian berjalan di browser terhadap data yang sudah dimuat, sehingga instan.

### F-06 Statistik
**User story:** Sebagai koordinator/Kepsek, saya ingin melihat siapa yang sudah menyelesaikan kontennya.

**Acceptance criteria:**
- Pilihan periode: **Bulan Ini · Bulan Lalu · Semua**.
- **4 kartu angka:** Total, Terlaksana, Belum, Terlambat.
- **Grafik batang horizontal per Penanggung Jawab:** batang bertumpuk Terlaksana (hijau) dan Belum (oranye soft), dengan label "5/6 (83%)". Diurutkan dari persentase tertinggi.
- **Grafik batang per Kategori** dan **per Platform** (jumlah terlaksana vs total).
- Tombol **"Unduh Excel"** menghasilkan `.xlsx` dengan 2 sheet: *Rekap PJ* dan *Daftar Konten* (sesuai periode), dibuat di browser (SheetJS).
- Tersedia juga untuk mode hanya-lihat.

### F-07 Pengaturan (dikunci PIN)
**Acceptance criteria:**
- Masuk menu Pengaturan memunculkan dialog PIN 4 digit.
- **Identitas Sekolah:** ubah nama sekolah dan unggah/ganti logo (pratinjau sebelum simpan).
- **Tim:** daftar anggota (nama, email); tambah, edit, dan nonaktifkan.
- **Kategori:** tambah, edit (nama, warna, ikon), dan nonaktifkan.
- **Pengingat Email:** saklar aktif/nonaktif, jam kirim, dan tombol "Kirim email uji ke saya".
- **Keamanan:** ganti PIN (PIN lama + PIN baru 2x).
- **Link Kepala Sekolah:** menampilkan URL `…/exec?mode=view` dengan tombol **Salin** dan **Bagikan ke WA**.

### F-08 Mode Hanya-Lihat (Kepala Sekolah)
**Acceptance criteria:**
- Dibuka melalui `?mode=view`.
- Tombol ➕, Edit, Hapus, ceklis, dan menu Pengaturan **disembunyikan**. Banner kecil di atas bertuliskan "Mode Lihat".
- Fungsi server untuk tulis tidak dipanggil dari mode ini.

---

## 6. Persyaratan Non-Fungsional & Keterbatasan Spesifik GAS

### 6.1 Non-Fungsional
| Kode | Persyaratan |
|---|---|
| NF-01 | **Mobile-first:** optimal di layar 360–430 px; tetap rapi di tablet/desktop (konten maks. 480 px di tengah). |
| NF-02 | **Kecepatan:** muat awal ≤ 3 detik; aksi (centang/simpan) terasa instan lewat *optimistic UI*. Data dimuat sekali (`getBootstrapData`) lalu di-cache di `localStorage` untuk tampilan cepat saat dibuka ulang. |
| NF-03 | **Konsistensi data:** semua penulisan memakai `LockService.getScriptLock()` (tunggu maks. 10 detik). |
| NF-04 | **Keamanan input:** semua teks di-escape sebelum ditampilkan (cegah XSS); link hanya diterima jika diawali `http://` atau `https://`. |
| NF-05 | **Bahasa:** seluruh antarmuka berbahasa Indonesia; format tanggal "Sen, 8 Des 2026". |
| NF-06 | **Aksesibilitas:** area sentuh minimal 44×44 px; kontras teks memenuhi WCAG AA. |
| NF-07 | **Skala:** dirancang untuk ±5 pengguna/hari dan 3–5 konten/pekan (±260 baris/tahun), jauh di bawah batas Sheets. |

### 6.2 Keterbatasan GAS & Mitigasinya
| Keterbatasan | Dampak | Mitigasi |
|---|---|---|
| Web app dijalankan sebagai pemilik ("Execute as: Me"), akses "Anyone" | Server tidak bisa mengenali siapa pengguna | Peran dibedakan lewat PIN dan `?mode=view` |
| `?mode=view` hanya pembatas tampilan | Orang yang menghapus `?mode=view` dari URL bisa mengedit | Diterima sesuai kebutuhan (tanpa login). Aksi paling berisiko (hapus & pengaturan) tetap dilindungi PIN di server. Bagikan link utama hanya di grup tim media. |
| PIN disimpan tanpa hash | Siapa pun yang punya akses edit spreadsheet bisa melihat PIN | Spreadsheet tidak dibagikan ke publik, hanya pemilik/pengelola |
| Kuota eksekusi 6 menit/panggilan dan kuota harian `MailApp` | — | Volume sangat kecil; pengingat diproses dalam satu batch |
| Web app GAS tampil dalam iframe `googleusercontent` dan muncul banner Google | Tampilan sedikit berkurang | `setXFrameOptionsMode(ALLOWALL)` + meta viewport; banner dibiarkan (bawaan Google) |
| Unggah file lewat `google.script.run` dibatasi ukurannya | — | Logo dibatasi 1 MB dan dikompres di browser (canvas) sebelum dikirim |
| Respons server pertama (*cold start*) bisa 1–3 detik | Terasa lambat saat pertama buka | Tampilkan *skeleton loading* + data cache dari `localStorage` |

---

## 7. Spesifikasi Antarmuka (Frontend) & Alur Kerja Client-Server

### 7.1 Sistem Visual (mengikuti gaya referensi, warna hijau–oranye soft)
| Token | Nilai | Pemakaian |
|---|---|---|
| `--primary` | `#4FAE7E` (hijau lembut) | Tombol Simpan, tab aktif, tanggal terpilih, bar Terlaksana |
| `--primary-soft` | `#E7F5EC` | Latar kartu progres, chip aktif |
| `--accent` | `#F4A261` (oranye soft) | Tombol ➕ bulat, penanda belum/terlambat |
| `--accent-soft` | `#FFF1E4` | Latar kartu peringatan |
| `--bg` | `#F5F8F4` | Latar halaman |
| `--surface` | `#FFFFFF` | Kartu |
| `--text` | `#1E2B24` | Teks utama |
| `--muted` | `#7A8A81` | Teks sekunder |
| `--danger` | `#E76F6F` | Badge terlambat, hapus |
| Radius | 20 px kartu, 14 px input, bulat penuh untuk tombol ikon | |
| Bayangan | `0 6px 20px rgba(30,43,36,.06)` | |
| Font | **Plus Jakarta Sans** (Google Fonts) | 600–700 untuk judul, 400–500 untuk isi |
| Ikon | **Material Symbols Rounded** | |

**Warna pastel kategori (latar kartu timeline):**
Kegiatan Sekolah `#E3F2FD` · Prestasi Siswa `#FFF4D6` · Islami/Hadits `#E7F5EC` · Info PPDB `#EDE7F6` · Pengumuman `#FDE8E8` · Hari Besar `#FFF1E4` · Edukasi `#E0F4F4` · Parenting `#FCE7F3`

**Chip platform:** IG (gradien merah muda), TikTok (hitam), YouTube (merah), WA (hijau), semua dalam versi soft dengan ikon.

### 7.2 Navigasi
- **Menu bawah (bottom nav) 5 slot:** 🏠 Beranda · 📅 Kalender · ➕ (tombol bulat oranye menonjol di tengah) · 📊 Statistik · ⚙️ Pengaturan.
- Aplikasi **SPA satu halaman**: perpindahan menu tanpa reload, memakai *hash routing* (`#beranda`, `#kalender`, `#statistik`, `#pengaturan`, `#konten/{id}`, `#form`, `#form/{id}`).
- Tombol kembali HP menutup *bottom sheet*/detail terlebih dahulu.

### 7.3 Struktur File GAS
| File | Isi |
|---|---|
| `Kode.gs` | `doGet`, `setup`, fungsi API server, pemicu pengingat |
| `Index.html` | Kerangka HTML + `include()` |
| `Stylesheet.html` | CSS (token warna, komponen) |
| `JavaScript.html` | Logika SPA, state, render, validasi, Chart.js, SheetJS |

Library CDN: **Chart.js 4** (grafik batang), **SheetJS** (unduh Excel), Google Fonts, dan Material Symbols.

### 7.4 Fungsi Server (dipanggil via `google.script.run`)
| Fungsi | Masukan | Keluaran | Proteksi |
|---|---|---|---|
| `getBootstrapData()` | — | `{pengaturan publik, tim, kategori, konten, serverTime}` (tanpa PIN) | Cache 60 detik |
| `saveKonten(obj)` | data konten (dengan/tanpa `id`) | konten tersimpan | Lock + validasi BR-01/02 |
| `setTerlaksana(id, status, links)` | id, boolean, `{ig,tiktok,youtube}` | konten terbaru | Lock + validasi BR-03/04/05 |
| `deleteKonten(id, pin)` | id, PIN | `{ok}` | **PIN** + Lock |
| `verifyPin(pin)` | PIN | `{ok}` | Pembatas percobaan |
| `saveSettings(pin, obj)` | PIN, data pengaturan | pengaturan baru | **PIN** + Lock |
| `saveTim(pin, list)` / `saveKategori(pin, list)` | PIN, daftar | daftar terbaru | **PIN** + Lock |
| `uploadLogo(pin, base64, mime)` | PIN, file | `{fileId, url}` | **PIN** + ukuran ≤ 1 MB |
| `changePin(oldPin, newPin)` | — | `{ok}` | **PIN** |
| `sendTestEmail(pin, email)` | — | `{ok}` | **PIN** |
| `kirimPengingatHarian()` | (pemicu waktu) | — | Hanya dari trigger |

Semua fungsi mengembalikan format seragam `{ ok: true, data }` atau `{ ok: false, message }`. Cache dihapus setiap kali ada penulisan.

### 7.5 Alur Kerja Utama
**A. Membuka aplikasi**
`doGet(e)` → membaca `e.parameter.mode` → mengirim HTML dengan flag `VIEW_ONLY` → browser menampilkan cache `localStorage` (jika ada) → memanggil `getBootstrapData()` → memperbarui tampilan.

**B. Centang terlaksana**
Ketuk ceklis → *bottom sheet* link → validasi browser → UI langsung berubah hijau (optimistic) → `setTerlaksana()` → server memvalidasi ulang dan menyimpan → sukses: toast ✔ | gagal: UI dikembalikan + pesan kesalahan.

**C. Hapus konten**
Ketuk 🗑 → dialog PIN → `deleteKonten(id, pin)` → server mencocokkan PIN → hapus baris + catat `Log` → kartu hilang dari daftar.

**D. Pengingat**
Trigger harian 07.00 → `kirimPengingatHarian()` → filter konten besok yang belum dikirimi pengingat → `MailApp.sendEmail` → tandai `pengingat_terkirim = TRUE`.

---

## 8. Rencana Deployment & Pengujian

### 8.1 Langkah Deployment
1. Buat proyek Apps Script baru dan tempelkan 4 file (`Kode.gs`, `Index.html`, `Stylesheet.html`, `JavaScript.html`).
2. Atur zona waktu proyek ke **Asia/Jakarta** (Project Settings).
3. Jalankan fungsi **`setup()`** satu kali. Fungsi ini membuat spreadsheet & folder Drive, mengisi sheet awal (9 anggota tim, 8 kategori, pengaturan, PIN `1234`), menyimpan ID ke Script Properties, dan memasang trigger pengingat. Lalu beri izin akses akun Google.
4. **Deploy → New deployment → Web app**: *Execute as:* **Me**; *Who has access:* **Anyone**.
5. Salin URL `/exec`, lalu bagikan **link utama** di grup WA tim media.
6. Buka Pengaturan (PIN `1234`), lalu **ganti PIN**, unggah logo, perbarui email tim dengan email asli, dan salin **link Kepsek** untuk dikirim ke Kepala Sekolah.
7. Setiap pembaruan kode: **Manage deployments → Edit → New version** agar URL tetap sama.

### 8.2 Skenario Pengujian (UAT)
| # | Skenario | Hasil yang Diharapkan |
|---|---|---|
| U-01 | Buka link di HP Android & iPhone | Tampilan rapi, menu bawah berfungsi |
| U-02 | Tambah konten dengan field wajib kosong | Tombol Simpan nonaktif, pesan kesalahan tampil |
| U-03 | Tambah konten tanggal > 2 bulan ke depan | Ditolak dengan pesan |
| U-04 | Tambah konten 10 hari lagi | Muncul di tab "2 Pekan" dan titik di kalender |
| U-05 | Tambah konten 30 hari lagi | **Tidak** muncul di Beranda, muncul di Kalender |
| U-06 | Centang konten IG tanpa link | Ditolak: "Isi minimal satu link hasil" |
| U-07 | Centang konten IG dengan link TikTok saja (konten multi-platform IG+TikTok) | Diterima |
| U-08 | Centang konten **hanya WA** tanpa link | Diterima |
| U-09 | Isi link IG dengan URL YouTube | Ditolak (domain tidak cocok) |
| U-10 | Semua link referensi/bahan/hasil diklik | Terbuka di tab baru |
| U-11 | Hapus konten dengan PIN salah / benar | Ditolak / terhapus |
| U-12 | PIN salah 5 kali | Terkunci 10 menit |
| U-13 | Buka link `?mode=view` | Tidak ada tombol tambah/edit/hapus/ceklis/pengaturan |
| U-14 | Statistik per PJ setelah 3 centang | Angka & batang sesuai; urutan persentase benar |
| U-15 | Unduh Excel bulan ini | File .xlsx berisi sheet *Rekap PJ* & *Daftar Konten* |
| U-16 | Konten lewat jam tayang belum dicentang | Muncul di tab Terlambat dengan badge |
| U-17 | Nonaktifkan anggota tim | Hilang dari pilihan form, tetap ada di statistik lama |
| U-18 | Unggah logo & ganti nama sekolah | Header berubah di semua perangkat |
| U-19 | Jalankan `kirimPengingatHarian()` manual dengan email uji | Email H-1 diterima; email placeholder dilewati |
| U-20 | Dua orang menyimpan bersamaan | Kedua data tersimpan, tidak ada yang tertimpa |

### 8.3 Kriteria Siap Rilis
- Seluruh skenario U-01 s.d. U-20 lulus.
- PIN default sudah diganti.
- Email tim sudah diganti dengan email asli (atau pengingat dinonaktifkan sementara).

---

### 🎨 Tahapan Khusus: Penentuan Visual UI/UX

1. **Unggah Referensi:** Silakan unggah referensi gambaran aplikasi, skema warna, dan karakteristik UI/UX yang diinginkan untuk website ini.
2. **Jika Belum Ada Gambaran:**
   - **COPY** seluruh teks dokumen PRD FINAL di atas.
   - Buka **Google Stitch**, lalu **PASTE** hasil PRD tadi ke dalamnya.
   - Cek dan unduh hasil visualisasi UI/UX yang dibuat Google Stitch.
   - Unggah kembali file gambar hasil UI/UX tersebut ke percakapan ini untuk dibedah dan diterapkan model desainnya.
