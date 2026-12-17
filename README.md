# Kejepret — Website Penebusan Foto Acara Terintegrasi Immich

Platform web modern untuk menampung, memamerkan (dengan **watermark sisi server anti-bypass**), dan menjual foto acara langsung dari server **Immich** (`https://foto.ahmadnursyifa.my.id`) dengan pembayaran **QRIS (Statis & Dinamis Otomatis)**, upload bukti transfer, serta verifikasi Admin.

## Fitur Utama
- **Integrasi Immich Ganda**: Mendukung **Immich API Key** (ambil album privat secara otomatis) sekaligus **Share Link** (`/share/...`). URL & kunci Immich tidak pernah bocor ke browser pembeli.
- **Watermark Sisi Server (`sharp`)**: Preview foto diberi watermark permanen di sisi server dengan 3 pola (Diagonal, Badge Tengah, Grid), teks & logo PNG custom, plus disk cache agar galeri ratusan foto tetap cepat.
- **Pencarian Cepat di Album**: Galeri Masonry responsif dengan `thumbhash` blur placeholder, **Filter Jam Pemotretan**, pencarian `#nomor`, dan Lightbox layar penuh.
- **Harga Fleksibel & Paket Bundle**: Harga satuan berbeda per album, diskon paket bundle otomatis (mis. 5 foto = Rp 20.000), harga borong 1 album, serta rekomendasi hemat (*bundle nudge*) di keranjang.
- **QRIS Statis & Dinamis Otomatis**: Upload gambar QRIS di Admin Settings — sistem otomatis membaca payload QRIS EMVCo untuk menghasilkan QRIS dengan nominal persis sesuai total keranjang (+ opsi kode unik 3 digit).
- **Verifikasi Admin & Unlock Otomatis**: Pembeli upload bukti bayar → Admin inspeksi & klik **Verifikasi** → Halaman pesanan otomatis berubah menjadi **foto asli resolusi penuh tanpa watermark**, siap unduh satuan atau sekaligus `.ZIP`, lengkap dengan tombol 1-klik kirim link via WhatsApp.

---

## Deployment di VPS dengan Docker (`/mnt/storage2/kejepret`)

### 1. Instalasi Pertama Kali di VPS
```bash
cd /mnt/storage2
git clone https://github.com/nursyifaahmad/kejepret.git
cd /mnt/storage2/kejepret

# Buat file konfigurasi produksi (tidak akan tertimpa git pull)
cp .env.example .env
nano .env
```

Isi minimal variabel berikut di `.env`:
```env
APP_PORT=4040
PUBLIC_BASE_URL=https://kejepret.ahmadnursyifa.my.id
IMMICH_BASE_URL=https://foto.ahmadnursyifa.my.id
ADMIN_PASSWORD=ganti-password-admin-kuat-anda
SESSION_SECRET=isi-dengan-string-acak-minimal-32-karakter
```

Jalankan container Docker:
```bash
chmod +x deploy.sh
docker compose up -d --build
```

Seluruh database SQLite (`kejepret.db`), cache watermark, gambar QRIS, dan bukti transfer tersimpan persisten di `/mnt/storage2/kejepret/data`.

### 2. Update Aplikasi di VPS (Setelah Code Baru di-Push ke GitHub)
```bash
cd /mnt/storage2/kejepret
./deploy.sh
```
Atau manual:
```bash
cd /mnt/storage2/kejepret && git pull origin main && docker compose up -d --build
```

### 3. Reverse Proxy (Nginx / Cloudflare Tunnel)
Arahkan domain website Anda ke `http://127.0.0.1:${APP_PORT}` (default `4040`). Jika memakai Nginx, pastikan `client_max_body_size 15m;` agar upload bukti bayar beresolusi tinggi berjalan lancar.

---

## Pengembangan Lokal (Windows / Linux / macOS)
Membutuhkan **Node.js 24+** (`node:sqlite` bawaan):
```bash
npm install
cp .env.example .env
npm run dev
```
- Storefront publik: `http://localhost:3000`
- Admin Dashboard: `http://localhost:3000/admin` (password awal sesuai `ADMIN_PASSWORD` di `.env`)
