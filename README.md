# Website Lab D3 Perjalanan Wisata Polinela

Mengelola Lab. Tour & Travel dan Lab. Perjalanan Wisata Terpadu: jadwal ruang, inventaris, peminjaman, dan tugas kompensasi.

- **GitHub Pages** menampilkan websitenya.
- **Supabase** menyimpan data dan akun, karena GitHub Pages sendiri tidak bisa menyimpan data.

Selama `js/config.js` masih kosong, website berjalan dalam **mode contoh** dengan data fiktif.

## Siapa bisa apa

| | Mahasiswa (tanpa akun) | Teknisi | Kepala lab |
|---|---|---|---|
| Lihat jadwal yang disetujui, stok barang, pemberitahuan kompensasi | Ya | Ya | Ya |
| Cek kompensasi sendiri dengan NPM | Ya | Lewat daftar peserta | Lewat daftar peserta |
| Mengajukan atau mengubah jadwal | | Ya, perlu disetujui | Ya, langsung tampil |
| Mengajukan reservasi ruang dan mengecek statusnya dengan kode | Ya, mahasiswa aktif dan dosen | | |
| Menyetujui atau menolak reservasi ruang mahasiswa dan dosen | | Ya | Ya |
| Menyetujui atau menolak jadwal yang diajukan teknisi | | | Ya |
| Menghapus jadwal yang sudah disetujui | | | Ya |
| Mengajukan peminjaman barang dan mengecek statusnya dengan kode | Ya | | |
| Menyetujui atau menolak peminjaman, menerima pengembalian | | Ya | |
| Memantau semua peminjaman dan mengunduh datanya (Excel atau PDF) | | Ya | Ya |
| Mengelola data barang | | Ya | Ya |
| Menilai layanan lab dengan NPM, nama, dan email | Ya | | |
| Mengelola dan mengimpor data mahasiswa | | Ya | Ya |
| Melihat rata-rata penilaian | | Ya | Ya |
| Melihat identitas penilai dan saran | | | Ya |
| Membuat pemberitahuan kompensasi dan daftar peserta | | Ya | Ya |

Alur peminjaman: **diajukan** mahasiswa, **disetujui** teknisi (stok berkurang) atau **ditolak** dengan alasan, lalu **dikembalikan** (stok bertambah). Pengajuan yang belum disetujui tidak mengurangi stok. Mahasiswa wajib mengunggah surat izin (JPG, PNG, atau PDF, maksimal 3 MB). Surat tersimpan tertutup di Supabase Storage (`surat-izin`) dan hanya bisa dibuka staf. Teknisi juga bisa mencatat langsung untuk mahasiswa yang datang ke lab. Catatan yang sudah disetujui tidak bisa dihapus lewat website supaya riwayatnya utuh; bila salah catat, terima kembali dan tulis keterangannya.

Nama peminjam dan peserta kompensasi tidak pernah tampil untuk umum. Siapa pun yang mengetahui sebuah NPM dapat melihat tugas kompensasi NPM itu, tanpa nama.

## PANDUAN pemasangan

Nama menu di Supabase dan GitHub bisa sedikit berbeda karena sering diperbarui.

### A. Database (Supabase)

1. Daftar di https://supabase.com dan buat proyek baru dengan paket Free. Pilih wilayah Singapore. Simpan kata sandi databasenya.
2. Buka **SQL Editor**, tempel seluruh isi `database/1-buat-tabel.sql`, lalu klik **Run**. Ulangi untuk `database/3-penilaian-layanan.sql`, `database/4-mahasiswa.sql`, `database/5-email-penilai.sql`, `database/6-reservasi-ruang.sql`, `database/7-surat-izin.sql`, lalu `database/8-reservasi-dosen.sql`.
3. Buka **Authentication > Users > Add user > Create new user**. Buat 3 akun (1 kepala lab, 2 teknisi) dan centang **Auto Confirm User**.
4. Buka pengaturan **Authentication > Sign In / Providers**, lalu matikan **Allow new users to sign up** supaya orang lain tidak bisa mendaftar.
5. Buka `database/2-daftarkan-staf.sql`, ganti email dan nama sesuai akun tadi, tempel di **SQL Editor**, lalu klik **Run**. Hasilnya harus menampilkan 3 orang.
6. Salin dua hal ini:
   - **Project URL**, bentuknya `https://xxxx.supabase.co` (tombol **Connect** atau **Settings > Data API**)
   - **Publishable key**, diawali `sb_publishable_` (**Settings > API Keys**)

> Jangan pernah memakai atau membagikan **secret key**. Publishable key memang aman terlihat umum, karena hak akses dijaga oleh aturan di database.

### B. Website (GitHub)

Sudah terpasang, alamatnya <https://labperjalananwisatapolinela.github.io/>. Isi `SUPABASE_URL` dan `SUPABASE_KEY` di `js/config.js`, lalu klik **Commit changes**.

### C. Penjaga database

Supabase menjeda proyek gratis yang sepi selama sekitar 7 hari, misalnya saat libur semester. File `.github/workflows/jaga-aktif.yml` mengunjungi database tiap dua hari untuk mengurangi kemungkinan itu.

1. Pastikan file tersebut ikut terunggah. Folder berawalan titik tersembunyi di Mac (tekan Cmd+Shift+. untuk menampilkannya). Bila belum ada, pilih **Add file > Create new file**, beri nama `.github/workflows/jaga-aktif.yml`, dan tempel isinya.
2. Buka tab **Actions**, pilih **Jaga database tetap aktif**, lalu klik **Run workflow**. Tanda centang hijau berarti berfungsi.

Bila database tetap terjeda, buka dashboard Supabase dan klik **Resume project**. Datanya kembali seperti semula.

## Perawatan

- **Mahasiswa baru tiap tahun:** buka menu Mahasiswa, klik **Impor dari Excel**, dan pilih daftar terbaru. Nonaktifkan angkatan yang sudah lulus. Jangan unggah daftar mahasiswa ke repositori publik ini.
- **Dosen bertambah atau berganti:** masuk sebagai staf, buka menu Mahasiswa, lalu tombol **Data dosen**.
- **Teknisi berganti:** buat akun baru di Authentication > Users, daftarkan dengan `2-daftarkan-staf.sql` (peran teknisi ditulis `petugas`), lalu hapus akun lama. Catatan lama tetap ada.
- **Lupa kata sandi:** jalankan SQL ini di SQL Editor (ganti email dan sandinya):
  ```sql
  update auth.users set encrypted_password = extensions.crypt('SANDI-BARU', extensions.gen_salt('bf'))
  where email = 'petugas1@contoh.ac.id';
  ```
- **Cadangan data:** paket gratis tidak menyertakan cadangan harian. Unduh data peminjaman (Excel) secara berkala dari halaman Peminjaman; tabel lain bisa diekspor dari Table Editor Supabase.
- **Ganti nama lab:** ubah di Supabase, **Table Editor > lab**.
