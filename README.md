# Nada — pemutar musik web

Tampilan ala Spotify, tema Material You hitam-putih, dock pill (Home, Search, Library, Setting),
38 tema termasuk 8 Liquid Glass. Data dari `ytmusic-api` 6.0.0 (salinan di `lib/ytmusic`, tidak diubah).

## Menjalankan di komputer
Pasang Node.js 20 atau lebih baru, lalu di folder ini:

    npm install
    npm start

Buka http://localhost:3000

## Di HP Android (Termux)
    pkg install nodejs unzip
    unzip nada-music.zip && cd nada
    npm install
    npm start

Buka http://localhost:3000 di browser HP.

## Pengaturan (opsional, variabel lingkungan)
- `PORT`  — default 3000
- `HOST`  — default 127.0.0.1. Isi `0.0.0.0` agar bisa diakses perangkat lain di Wi-Fi yang sama.
- `GL` / `HL` — negara dan bahasa hasil, default `ID` / `en`
- `YTMUSIC_COOKIES` — cookie akun, hanya jika YouTube meminta login. Cookie memberi akses penuh ke akun:
  jangan dibagikan, jangan dipakai bersama `HOST=0.0.0.0`, dan sebaiknya pakai akun cadangan.

## Catatan
- Audio diputar lewat pemutar YouTube yang disembunyikan. Aturan YouTube mewajibkan pemutarnya terlihat,
  jadi pakai untuk pribadi saja. Video bisa ditampilkan lewat Setting > Tampilkan video.
- Media Session aktif untuk lagu YouTube & lokal (notifikasi + kontrol di lock screen / notification shade).
  Namun lagu YouTube (iframe) masih bisa dihentikan paksa oleh Chrome/Android saat layar mati atau
  aplikasi ditinggal. Lagu dari HP (`Library > Lagu dari HP`) jauh lebih tahan di latar belakang.
- Sebagian lagu melarang diputar di luar YouTube; otomatis dilewati.
- API ini tidak resmi, bisa berubah sewaktu-waktu.
- Pembiasan liquid glass penuh hanya di Chrome/Edge; browser lain memakai blur kaca.
- Library `ytmusic-api` berlisensi GPL-3.0; ikuti lisensinya jika proyek ini dibagikan.

## Hosting di Vercel (lewat GitHub, bisa dari Termux)
    cd nada
    pkg install git gh
    gh auth login
    git config --global user.name "Nama Kamu"
    git config --global user.email "email@kamu.com"
    git init && git add . && git commit -m "Nada"
    gh repo create nada --private --source=. --push

Lalu buka https://vercel.com/new, masuk dengan GitHub, pilih repo `nada`, tekan Deploy.
Pengaturan build sudah ada di `vercel.json`. Update berikutnya: `git add . && git commit -m update && git push`.

- Alamat Vercel bisa dibuka siapa saja yang tahu. Jangan isi `YTMUSIC_COOKIES` di sana.
- YouTube bisa menolak server cloud (muncul "Gagal mengambil data"). Cek Logs di dashboard Vercel.

## Lagu dari HP (latar belakang + notifikasi)
Library > Lagu dari HP > Tambah lagu. File disimpan di browser ini (alamat lain = daftar lain).
Judul, artis, dan cover dibaca dari tag MP3.
Lagu dari HP paling tahan saat layar mati / beralih aplikasi. Lagu YouTube sekarang juga punya
kontrol Media Session, tapi browser tetap bisa menghentikannya di latar belakang.
