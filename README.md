# AftaLMS

LMS ringan milik guru sendiri, meniru alur kerja edunav: Stream, Silabus, Penilaian (tugas, pengumpulan, penilaian, komentar privat), Gradebook, Presensi, Jurnal mengajar, Siswa dan Grup, serta Course 360. Ada portal siswa untuk melihat tugas, mengumpulkan pekerjaan (link, file, teks), melihat nilai yang sudah diterbitkan, dan presensi.

- **Frontend**: HTML/CSS/JavaScript tanpa build step, di-deploy di **Vercel** (folder `public/`).
- **Backend**: **Google Apps Script** (`apps-script/Code.gs`) yang menyimpan data di **Google Sheets** dan file kiriman siswa di **Google Drive** milik guru.
- **Kode**: disimpan di **GitHub**. Push ke `main` otomatis memicu deploy ulang di Vercel.

Tidak ada biaya: semua berjalan di akun Google, Vercel, dan GitHub gratis.

## 1. Pasang backend (sekali saja)

1. Buat Google Sheet baru, misalnya **AftaLMS Data**.
2. Buka **Extensions → Apps Script**. Hapus isi `Code.gs`, lalu tempel seluruh isi `apps-script/Code.gs` dari repo ini.
3. Pastikan `OWNER_EMAIL` di bagian atas berisi email owner.
4. Pilih fungsi `setup` di toolbar, lalu klik **Run**. Izinkan akses ke Sheets, Drive, dan Gmail (untuk kode reset password dan notifikasi) saat diminta. Fungsi ini membuat semua tab tabel dan folder **AftaLMS Files** di Drive.
5. Klik **Deploy → New deployment → Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. Salin URL Web app (berakhiran `/exec`).

> Setiap kali `Code.gs` diubah, perubahan baru berlaku setelah **Deploy → Manage deployments → Edit → Version: New version → Deploy**. URL-nya tetap sama.

## 2. Hubungkan frontend

Tempel URL `/exec` ke `public/js/config.js`:

```js
window.AFTALMS_CONFIG = {
  API: 'https://script.google.com/macros/s/XXXX/exec',
  SCHOOL: 'Sekolah Indonesia Kuala Lumpur',
  APP_NAME: 'AftaLMS'
};
```

Commit dan push. Vercel akan men-deploy ulang. Sebelum itu, URL juga bisa diisi sementara dari layar login (bagian **Server**). Cara ini hanya tersimpan di browser tersebut.

## 3. Akun dan peran

- Login dan daftar memakai **email + password** (ada tombol lihat password dan **Lupa password?** yang mengirim kode ke email).
- Email pemilik di `OWNER_EMAIL` (`Code.gs`) otomatis menjadi **owner, admin, dan guru** saat mendaftar.
- Email lain yang mendaftar sebagai **Siswa** langsung aktif, lalu bergabung ke kelas dengan **kode kelas** dari guru.
- Email yang mendaftar sebagai **Guru** berstatus *menunggu* sampai disetujui owner di menu **Admin** (owner juga mendapat email pemberitahuan).
- Admin bisa mengubah peran, menjadikan admin, menonaktifkan akun, dan membuat password sementara.
- Siswa tanpa email tetap bisa dibuatkan akun username + PIN oleh guru (Impor siswa).

## 4. Mulai dipakai

1. Daftar dengan email owner, lalu masuk.
2. **Kelas → Kelas baru**: isi mata pelajaran, rombel, tingkat, KKM/KKTP, dan JP per minggu.
3. **Siswa → Impor siswa**: tempel dari Excel dengan kolom *Nama, NIS, Kelas*. Username siswa = NIS. PIN 6 digit hanya ditampilkan sekali, jadi langsung **Cetak** kartunya. PIN yang lupa bisa di-reset dari halaman Siswa.
4. Di kelas: atur **Bobot kategori** di Gradebook supaya **Prediksi rapor** dan Course 360 terisi.

## Fitur per halaman

| Halaman | Isi |
|---|---|
| Stream | Pengumuman guru, penilaian yang terbit, daftar tenggat terdekat |
| Silabus | Topik bertanggal, deskripsi, lampiran link/file, penilaian yang terkait |
| Penilaian | 9 tipe (Homework, Quiz, Midterm, Final, Practice, Class Assignment, Project, Participation, Common Assessment), skor maksimum, topik, instruksi, lampiran, ditujukan ke semua/grup/siswa tertentu, terbit sekarang/jadwal/draf, tenggat, wajib kumpul, salin ke kelas lain, template dari penilaian lama |
| Penilaian siswa | Daftar nilai cepat, kartu status (terkumpul, terlambat, belum kumpul), terbitkan/tarik semua, halaman per siswa dengan kiriman, nilai, terbit, komentar privat + lampiran, tombol sebelumnya/berikutnya |
| Gradebook | Tabel ala Excel, tempel blok dari Excel, navigasi panah/Enter, tambah cepat per tipe, warna terbit/belum terbit, bobot kategori, prediksi rapor, terbitkan per kolom atau semua, unduh/unggah CSV |
| Presensi | Pertemuan dengan status H/T/S/I/A + catatan, matriks per siswa, persentase, unduh CSV |
| Jurnal | Jurnal mengajar per pertemuan, penanda jurnal kosong |
| Siswa | Roster, tambah/keluarkan, reset PIN, grup (dipakai di "Ditujukan ke") |
| Course 360 | Status At risk/Watch/On track dari pita A (absen), C (nilai vs KKM), E (tugas tidak dikumpulkan); temuan; daftar tindak lanjut (siswa berisiko, kiriman belum dinilai, pesan belum dibalas >2 hari, jurnal kosong, pertemuan tanpa presensi, nilai belum terbit, bobot belum diatur); tabel siswa dengan detail per siswa; tabel penilaian; mengajar & topik terlemah; kelas paralel; aktivitas terbaru |
| Header | Logo + nama sekolah, cari (Ctrl K), chip semester aktif (admin bisa ganti) + bahasa, ikon chat dengan jumlah belum dibaca, lonceng notifikasi, menu akun. Menu: Dashboard, Siswa (hanya admin), Kelas ▾, Akademik ▾, Kalender ▾, Kartu, Chat |
| Dashboard | Timeline hari ini dari jadwal: jam mulai–selesai, pelajaran yang sedang berlangsung, presensi per pelajaran (hadir/total, T/S/I/A) dengan tombol Presensi dan Jurnal; siswa melihat status hadirnya sendiri. Aksi cepat Kartu hijau / Kartu merah |
| Rencana Pembelajaran | Unggah PDF per kelas dengan tanggal, topik, dan sub topik; cari, ganti file, hapus |
| Rapor (Term Reports) | Per kelas + semester: isi nilai dari prediksi gradebook, predikat A–E otomatis, saran komentar per siswa, simpan, terbitkan ke siswa, cetak per siswa |
| Diploma Track | Admin menentukan syarat (target + satuan); guru/admin mencatat capaian dan bukti; siswa melihat progres |
| Klub / Ekskul | Kelas jenis "club": stream, anggota, presensi, nilai (predikat + komentar lewat Rapor) |
| Kartu hijau & merah | Kartu hijau = kebiasaan baik (reward), merah = kebiasaan buruk (konsekuensi), dengan poin, kategori siap pakai, beri ke banyak siswa sekaligus, papan poin (hijau − merah), riwayat per siswa; siswa melihat kartunya sendiri |
| Chat | Chat kelas otomatis (anggota = roster), chat pribadi guru–siswa, grup buatan guru, mode pengumuman (hanya admin kirim), balas/kutip, reaksi emoji, edit (24 jam), hapus untuk semua, sematkan, info dibaca ✓/✓✓, foto + keterangan, file, pesan suara, seret-lepas/tempel gambar, @sebut nama, *tebal* _miring_ ~coret~, cari di chat, draf tersimpan, filter belum dibaca. Admin bisa mengizinkan chat pribadi antarsiswa (default mati) |
| Foto profil | Guru mengunggah foto dirinya (Pengaturan) dan foto siswa (klik foto di daftar siswa/roster); admin bisa untuk semua akun. Foto otomatis dipotong persegi 400 px |
| Kelas | Hanya admin yang membuat kelas/klub dan menunjuk guru pengampu (bisa langsung memasukkan semua siswa dengan kelas yang sama). Guru hanya mengelola kelas yang ditugaskan. Tidak ada lagi gabung dengan kode kelas. Anggota kelas diatur dengan tombol geser (per siswa atau satu kelas sekaligus) |
| Jadwal | Satu pelajaran bisa berulang di beberapa hari (pilih banyak hari), jam boleh beda tiap hari. Tampilan per minggu per hari; admin punya Jadwal sekolah dengan filter per kelas/guru. Impor dari aSc Timetables (File → Export → XML) atau CSV `Hari; Mulai; Selesai; Jam ke; Mapel; Kelas; Ruang; Guru`; jam pelajaran berurutan digabung dan jam bel diambil dari aSc |
| Admin | Tab Akun / Kelas / Sekolah, dengan tombol geser untuk Aktif/Admin akun dan Aktif/Arsip kelas. Kelas: buat, edit, atur siswa, arsipkan, hapus permanen. Siswa: tambah, impor, hapus akun. Sekolah: ganti nama sekolah dan semester aktif. Lainnya: persetujuan pendaftaran guru, daftar semua akun, ubah peran, admin, nonaktifkan, reset password |
| Ctrl+K | Cari menu, kelas (per tab), penilaian, dan siswa dari halaman mana pun |
| Portal siswa | Daftar tugas, kumpul link/file/teks, batalkan pengumpulan, komentar privat, nilai terbit, presensi |

## Memperbarui backend

Setiap kali `apps-script/Code.gs` berubah: buka proyek Apps Script → tempel isi `Code.gs` yang baru → Simpan → **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. URL `/exec` tetap sama. Tab Sheets yang baru dibuat otomatis pada permintaan pertama. Chat diperbarui dengan polling (4 detik saat halaman chat terbuka, 30 detik untuk lencana).

## Data di Google Sheets

Setiap tab adalah satu tabel: `Users, Courses, Enrollments, Groups, Posts, Topics, Assessments, Submissions, Scores, Comments, Meetings, Attendance, Activity, Timetable, Calendar, LessonPlans, TermReports, DiplomaReqs, DiplomaRecords, Cards, Chats, Messages, ChatReads`. Tab baru dibuat otomatis saat versi skema berubah. Data bisa dibaca dan dicadangkan langsung dari Sheets (File → Make a copy). Hindari mengedit kolom `id` secara manual.

## Keamanan

- Password dan PIN disimpan sebagai hash bergaram. Token login ditandatangani HMAC dengan kunci rahasia di Script Properties, berlaku 14 hari.
- Siswa hanya menerima datanya sendiri. Nilai baru terlihat oleh siswa setelah **diterbitkan**.
- Teks yang mirip tanggal, angka, atau rumus disimpan sebagai teks, jadi NIS seperti `0123` tidak berubah dan rumus tidak dijalankan.
- File di Drive dibagikan "siapa pun yang punya link dapat melihat", supaya siswa bisa membuka lampirannya. Folder Drive tetap milik guru.

## Pengembangan lokal

```
npm run dev          # http://localhost:3000, backend Apps Script dijalankan di Node dengan data contoh
npm test             # uji backend
python3 test/e2e_flow.py http://localhost:3000   # uji UI end-to-end (Playwright)
```

Akun contoh di mode lokal: `guru` / `ganti-password-ini`. PIN siswa contoh ada di `test/.demo.json`.
