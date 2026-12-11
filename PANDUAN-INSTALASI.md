# 📋 Panduan Instalasi — Konten Planner SDIT Al-Multazam

Aplikasi ini terdiri dari **2 bagian**:

| Bagian | Isi | Tempat |
|---|---|---|
| **Backend** | `backend/Kode.gs` | Google Apps Script (menyimpan data ke Google Sheets) |
| **Frontend** | `index.html`, `css/`, `js/` | GitHub Pages (tampilan yang dibuka di HP) |

> 💡 Sebelum backend dipasang, aplikasi tetap bisa dibuka dalam **Mode Demo**. Data demo hanya tersimpan di HP/browser masing-masing, jadi cocok untuk mencoba tampilan.

---

## BAGIAN 1 — Backend (Google Apps Script)

1. Buka **https://script.google.com** → **Proyek baru**. Beri nama, misalnya `Konten Planner API`.
2. Hapus isi file `Code.gs`, lalu **tempel seluruh isi `backend/Kode.gs`**. Klik 💾 Simpan.
3. Klik ⚙️ **Project Settings** (setelan proyek) → **Time zone** → pilih **(GMT+07:00) Jakarta**.
4. Kembali ke editor. Di dropdown fungsi (di sebelah tombol ▶ Run), pilih **`setupAppEnvironment`**, lalu klik **▶ Run**.
   - Klik **Review permissions** → pilih akun Google sekolah → **Advanced** → **Go to … (unsafe)** → **Allow**.
     *(Peringatan "unsafe" itu normal untuk skrip buatan sendiri.)*
   - Buka **Execution log** dan pastikan semua tanda ✅ muncul.
   - Cek Google Drive: folder **📁 Konten Planner SDIT Al-Multazam** sudah terbuat, berisi spreadsheet **🗃️ Database**.
   - ⚠️ **Jalankan `setupAppEnvironment` hanya SEKALI.** Kalau dijalankan lagi, skrip akan menolak supaya tidak ada data dobel.
5. Klik **Deploy** → **New deployment** → ikon ⚙️ → pilih **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - Klik **Deploy**, lalu **salin URL** yang berakhiran **`/exec`**.

### Saat `Kode.gs` diperbarui di kemudian hari
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** Dengan cara ini URL `/exec` tetap sama dan frontend tidak perlu diubah.

---

## BAGIAN 2 — Frontend (GitHub Pages)

### Pilihan A — Pakai repository ini (paling mudah, tanpa terminal)

Repository `content-planner-sditam` sudah berisi frontend lengkap dengan `index.html` di root.

1. **Isi URL backend.** Di GitHub, buka file **`js/config.js`** → klik ikon ✏️ (Edit). Ubah baris:
   ```js
   const GAS_URL = '';
   ```
   menjadi (pakai URL `/exec` milik Anda):
   ```js
   const GAS_URL = 'https://script.google.com/macros/s/XXXXXXXX/exec';
   ```
   Lalu klik **Commit changes**.
2. **Aktifkan Pages.** Buka **Settings** → **Pages**:

   | Kolom | Nilai |
   |---|---|
   | Source | **Deploy from a branch** |
   | Branch | branch utama repo (saat ini `claude/sharp-babbage-kk04u9`) · **/ (root)** |
   | Enforce HTTPS | ✅ |

3. Tunggu 1–2 menit, lalu refresh. Akan muncul **"Your site is live at https://haryhidayat.github.io/content-planner-sditam/"**.

### Pilihan B — Repository baru sendiri (lewat terminal)

1. Ekstrak **`konten-planner-frontend.zip`**. Folder hasil ekstraksi itulah folder yang di-`git init`. Pastikan `dir`/`ls` di folder itu menampilkan `index.html` di root.
2. Isi `GAS_URL` di `js/config.js`.
3. Jalankan perintah berikut **dari folder tersebut**:
   ```bash
   git init
   git add .
   git commit -m "Upload pertama"
   git branch -M main
   git remote add origin https://github.com/USERNAME/NAMA-REPO.git
   git push -u origin main
   ```
   Saat diminta password, tempel **Personal Access Token** (bukan password akun GitHub). Layar terlihat kosong saat menempel, dan itu normal.
4. Aktifkan **Settings → Pages → main / (root)**.

> ⚠️ Jangan memakai "Upload files" di web GitHub. Cara itu meratakan folder `css/` dan `js/`, sehingga tampilan rusak.

---

## BAGIAN 3 — Setelah online (wajib)

1. Buka aplikasi → menu **Pengaturan** → masukkan PIN default **`1234`**.
2. **Ganti PIN** (bagian Keamanan).
3. Unggah **logo sekolah** dan cek **nama sekolah**.
4. Ganti **email tim** dengan email asli (ikon ✏️ di tiap anggota). Email berakhiran `@contoh.invalid` tidak akan dikirimi pengingat.
5. Coba tombol **Email uji** di bagian Pengingat.
6. **Salin Link Kepala Sekolah** (berakhiran `?mode=view`) dan kirim ke Kepala Sekolah.
7. Bagikan **link utama** (tanpa `?mode=view`) hanya di grup WA tim media.
8. Hapus 3 contoh konten di spreadsheet (sheet **Konten**) bila tidak diperlukan.

---

## ✏️ Mengubah Jadwal Langsung dari Spreadsheet

Buka spreadsheet **🗃️ Database**, lalu sheet **Konten**. Kolom yang boleh diubah:

| Kolom | Isi | Contoh yang diterima |
|---|---|---|
| **C · tanggal** | Tanggal tayang | `2026-12-08`, `08/12/2026`, `8-12-26` (hari/bulan/tahun) |
| **D · jam** | Jam tayang | `09:00`, `9.00` |
| **H · pj_id** | Penanggung jawab (boleh lebih dari satu) | `PJ001` atau `PJ001,PJ004` (ID dari sheet Tim, pisahkan koma) |
| **L · terlaksana** | Status | `TRUE` = sudah, `FALSE` = belum |
| **M · tgl_terlaksana** | Tanggal benar-benar tayang | `08/12/2026` atau `08/12/2026 14:30` |
| **R · dibuat_pada** | Waktu konten dicatat | `2026-12-01T08:00:00+07:00` |

- Perubahan muncul di aplikasi **paling lambat ± 1 menit** (tekan *Muat Ulang* di Pengaturan atau buka ulang aplikasi).
- **Konten terlewat agar tidak terlambat:** pindahkan **tanggal (C)** ke hari ini atau ke depan. Statusnya otomatis kembali normal, dan **pengingat email H-1 akan dikirim lagi** untuk tanggal baru.
- **Konten sudah tayang tapi lupa dicentang:** isi **L = `TRUE`** dan **M = tanggal tayang sebenarnya**. Link hasil (opsional) ditempel di kolom **T · link_hasil**.
- **Jadikan "Susulan" (bukan terlambat):** isi **R · dibuat_pada** dengan waktu **setelah** jadwal tayang.
- Jangan mengubah kolom **A · id**.
- Mengubah lewat aplikasi (tombol ✏️ di detail konten) tetap cara paling aman.

## 🧪 Uji Cepat

| Uji | Hasil yang benar |
|---|---|
| Buka link di HP | Muncul Beranda, **tanpa** banner "Mode Demo" |
| Tambah konten | Baris baru muncul di sheet **Konten** |
| Centang terlaksana tanpa link | Bisa (link hasil opsional) |
| Isi link hasil dengan teks biasa | Ditolak: "Link harus diawali https://" |
| Buka link `?mode=view` | Tidak ada tombol +, ceklis, edit, hapus, maupun Pengaturan |
| Statistik → Excel | File `.xlsx` terunduh |
| F12 → Console | Tidak ada error CORS |

## 🛠️ Masalah Umum

| Gejala | Solusi |
|---|---|
| Banner "Mode Demo" masih muncul | `GAS_URL` di `js/config.js` belum diisi atau belum ter-commit. Tekan Ctrl+Shift+R. |
| "Gagal memuat data" | URL salah (harus berakhiran `/exec`), atau akses deploy bukan **Anyone** |
| "Setup belum dijalankan" | Jalankan `setupAppEnvironment` di editor Apps Script |
| Perubahan `Kode.gs` tidak berefek | Buat **New version** di Manage deployments |
| Lupa PIN | Buka spreadsheet → sheet **Pengaturan** → baris `PIN` → ganti nilainya |
| PIN terkunci 10 menit | Sudah 5 kali salah. Tunggu 10 menit. |
| Pengingat tidak terkirim | Pastikan email anggota asli, saklar pengingat aktif, dan trigger `kirimPengingatHarian` ada di menu ⏰ Triggers Apps Script |
| Situs tampil versi lama | Tekan Ctrl+Shift+R atau buka di jendela Incognito |
