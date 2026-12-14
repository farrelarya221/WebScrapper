# MapsLead Finder

Chrome Extension (Manifest V3) berbasis Side Panel untuk memindai daftar bisnis di Google Maps dan menyaring prospek yang **belum memiliki website** atau **hanya menggunakan media sosial / marketplace**, lengkap dengan generator tautan WhatsApp serta ekspor ke CSV dan JSON.

## Fitur Utama

- **Side Panel Workflow**: Berjalan di Chrome Side Panel berdampingan dengan tab Google Maps.
- **Klasifikasi Website Otomatis**: Membedakan bisnis tanpa website (`Tanpa Web`) dan yang hanya mencantumkan link media sosial/marketplace (`Sosmed`).
- **Kontrol Pemindaian**: Mendukung **Start Scan**, **Pause / Resume**, **Stop**, dan **Clear**, serta pengaturan **Max Results** (1–500), **Min Reviews**, dan jeda acak (**Min/Max Delay ms**).
- **Mode Penggabungan Data**: Bisa menggabungkan hasil dari beberapa pencarian tanpa duplikat (`Gabungkan Hasil`) atau menghapus hasil lama setiap scan baru (`Hapus Data Lama`).
- **Outreach WhatsApp**: Otomatis menghasilkan tautan WhatsApp dari nomor ponsel yang valid dengan template pesan yang bisa dikustomisasi menggunakan placeholder `{name}` dan `{category}`.
- **Filter & Ekspor**: Filter cepat (`Semua`, `Tanpa Web`, `Sosmed`), pencarian lokal, dan ekspor ke **CSV** atau **JSON**.

---

## Prasyarat

- **Node.js** (disarankan v18+) dan **npm**
- **Google Chrome** (atau browser berbasis Chromium yang mendukung Manifest V3 & `sidePanel` API)

---

## Cara Install & Build Extension

Karena folder hasil build (`dist/`) tidak disertakan di repositori Git (tercantum di `.gitignore`), lakukan build terlebih dahulu sebelum memasang extension ke browser:

1. Masuk ke direktori proyek:
   ```bash
   cd mapslead-finder
   ```
   *(Lewati langkah `cd` jika Anda sudah berada di root hasil clone repo ini.)*

2. Install dependensi:
   ```bash
   npm install
   ```

3. Build extension ke folder `dist/`:
   ```bash
   npm run build
   ```

Setelah selesai, folder `dist/` akan berisi `manifest.json`, `sidepanel.html`, `background/serviceWorker.js`, `content/scraper.js`, `assets/`, dan `icons/` yang siap dipasang ke Chrome.

---

## Cara Memasang ke Google Chrome

1. Buka Chrome dan akses halaman:
   ```text
   chrome://extensions
   ```
2. Aktifkan **Developer mode** (sakelar di pojok kanan atas).
3. Klik tombol **Load unpacked**.
4. Pilih folder **`dist`** (di dalam folder proyek `mapslead-finder/dist`).
   > **Penting:** Jangan pilih folder root proyek. Pastikan yang dipilih adalah folder **`dist`**, karena `manifest.json` di root merujuk ke file `.js` hasil build.
5. (Opsional) Klik ikon puzzle di toolbar Chrome lalu **Pin** **MapsLead Finder** agar mudah dibuka.

---

## Cara Menggunakan Extension

1. Klik ikon **MapsLead Finder** di toolbar Chrome untuk membuka **Side Panel**.
2. Buka [Google Maps](https://www.google.com/maps) (atau klik tombol **Buka Google Maps** di Side Panel).
   - Jika tab Google Maps sudah terbuka sebelum extension dipasang/di-reload, klik tombol **Muat Ulang** pada banner kuning agar content script aktif di tab tersebut.
3. Cari kategori bisnis dan lokasi target di Google Maps (contoh: `klinik gigi Bandung` atau `kontraktor rumah Sleman`).
4. (Opsional) Buka **Konfigurasi Scan** untuk mengatur:
   - **Max Results**: batas jumlah hasil yang dipindai (default: `50`).
   - **Min Reviews**: jumlah ulasan minimal (default: `0`).
   - **Min Delay (ms)** & **Max Delay (ms)**: jeda antar proses agar pemindaian stabil (default: `1500`–`3000` ms).
   - **Sertakan Sosmed/Marketplace Saja**: aktifkan jika ingin memasukkan bisnis yang hanya punya akun sosmed/marketplace.
   - **Saat Memulai Scan Baru**: pilih **Gabungkan Hasil** atau **Hapus Data Lama**.
5. Klik **Start Scan** dan biarkan tab Google Maps tetap terbuka selama proses menggulir dan mengekstrak data berlangsung.
6. Gunakan filter **Semua / Tanpa Web / Sosmed** serta kolom pencarian untuk meninjau prospek, klik **Template WA** untuk mengatur pesan penawaran, lalu klik tombol WhatsApp pada prospek atau ekspor seluruh hasil melalui tombol export **CSV / JSON** di bagian bawah.

---

## Perintah Pengembangan

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run build` | Type-check TypeScript (`tsc --noEmit`) dan build extension ke `dist/` |
| `npm run typecheck` | Mengecek error TypeScript tanpa membuat build |
| `npm test` | Menjalankan unit test dengan Vitest (`vitest run`) |
| `npm run dev` | Menjalankan server dev Vite untuk pratinjau UI side panel |

---

## Troubleshooting

- **Gagal saat Load Unpacked (`Could not load background script` / `Could not load icon`):**
  Pastikan Anda sudah menjalankan `npm run build` dan memilih folder **`dist/`** (bukan folder root proyek).
- **Tombol `Start Scan` nonaktif:**
  Pastikan tab yang sedang aktif di Chrome adalah halaman `https://www.google.com/maps/*` atau `https://maps.google.com/*`.
- **Muncul pesan *"Tab Maps perlu dimuat ulang"*:**
  Klik tombol **Muat Ulang** pada banner (atau refresh tab Google Maps dengan `F5`) supaya content script scraper dimuat ke halaman.
