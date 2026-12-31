# Londri Kece — Kasir Laundry

Aplikasi kasir laundry kiloan berbasis Next.js untuk mengelola transaksi, antrean, riwayat, laporan, dan tarif.

## Menjalankan aplikasi

```bash
npm install
npm run dev
```

Konfigurasi Firebase Web ada di `lib/firebase.ts`. Untuk menjalankan aplikasi lokal, pastikan `localhost` terdaftar di **Firebase Console → Authentication → Settings → Authorized domains**, lalu buka `http://localhost:3000/login`. Halaman status pelanggan tetap dapat dibuka tanpa login.

## Fitur

- Dashboard dengan ringkasan pendapatan, antrean, dan laporan.
- Form transaksi dengan nama pelanggan, WhatsApp, layanan, berat, catatan, opsi ekspres, dan diskon persentase otomatis.
- Antrean dengan pencarian, filter status, detail nota, dan pembaruan status pengerjaan.
- Konfirmasi pembayaran dengan pilihan metode Tunai, QRIS, atau Transfer.
- Riwayat dengan rentang tanggal, pencarian, filter pembayaran, pagination, dan ekspor CSV.
- Rekap laporan dan pengaturan tarif yang berlaku untuk transaksi baru.
- Struk transaksi siap cetak dengan kode pelacakan enam digit dan QR menuju halaman pelanggan.
- Halaman khusus `/cek-status` untuk pelanggan memasukkan kode enam digit secara manual.
- Halaman `/status/[kode]` memperbarui status pengerjaan otomatis.
- Login kasir dengan Firebase Authentication melalui Google atau email/password.
- Akses data kasir dibatasi ke akun terverifikasi yang terdaftar di allowlist Firestore.
- Validasi lint dijalankan sebagai bagian dari build deployment.

## Konfigurasi tarif

Nilai awal tarif adalah contoh. Ubah tarif per kilogram, biaya ekspres, dan persentase diskon (0–100%) melalui menu **Pengaturan Tarif**. Diskon diterapkan otomatis pada subtotal setiap transaksi baru. Transaksi menyimpan subtotal, persentase dan nominal diskon, serta total saat dibuat sehingga perubahan tarif atau diskon tidak mengubah transaksi lama.

## Login Google dan akses kasir

1. Di Firestore, buat dokumen `cashiers/{email}` dengan ID dokumen sama persis dengan email kasir dan field `email` (string, nilai yang sama) serta `enabled` (boolean `true`). Ulangi untuk setiap kasir. Dokumen allowlist hanya boleh dikelola administrator melalui Firebase Console; akun pengguna tidak bisa mendaftarkan dirinya sendiri.
2. Deploy kode dan aturan akses terlebih dahulu:

   ```bash
   npm run build
   firebase deploy --only firestore,hosting
   ```

3. Di Firebase Console, buka **Authentication → Sign-in method**, aktifkan **Google**, pilih support email, lalu simpan. Biarkan **Email/Password** aktif jika metode tersebut tetap diperlukan.
4. Pada **Authentication → Settings → Authorized domains**, pastikan domain aplikasi dan `localhost` tercantum.
5. Login dengan akun Google atau email/password yang terverifikasi dan sudah ada di allowlist.

Aturan Firestore menolak akses bagi akun yang tidak ada di allowlist. Atur allowlist dan deploy aturan sebelum mengaktifkan Google agar akun yang tidak berwenang tidak mendapat akses ke data kasir.

## Penyimpanan dan publikasi

Tarif, transaksi, dan status publik disimpan di Cloud Firestore pada project Firebase yang dikonfigurasi di `lib/firebase.ts`. Hosting menggunakan static export ke folder `out/`; deploy dilakukan melalui Firebase Hosting. Jangan commit kredensial atau file `.env.local`.

QR pada struk hanya membuka halaman `/cek-status`; pelanggan tetap memasukkan kode enam digit dari struk secara manual. Agar tautan QR dapat dibuka dari perangkat pelanggan, deploy aplikasi ke domain/host publik; alamat `localhost` hanya berlaku di perangkat kasir.
