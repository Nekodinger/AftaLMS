# AftaLMS

LMS ringan milik guru sendiri, meniru alur kerja edunav: Stream, Silabus, Penilaian (tugas, pengumpulan, penilaian, komentar privat), Gradebook, Presensi, Jurnal mengajar, Siswa dan Grup, serta Course 360. Ada portal siswa untuk melihat tugas, mengumpulkan pekerjaan (link, file, teks), melihat nilai yang sudah diterbitkan, dan presensi.

- **Frontend**: HTML/CSS/JavaScript tanpa build step, di-deploy di **Vercel** (folder `public/`).
- **Backend**: **Google Apps Script** (`apps-script/Code.gs`) yang menyimpan data di **Google Sheets** dan file kiriman siswa di **Google Drive** milik guru.
- **Kode**: disimpan di **GitHub**. Push ke `main` otomatis memicu deploy ulang di Vercel.

Tidak ada biaya: semua berjalan di akun Google, Vercel, dan GitHub gratis.

## 1. Pasang backend (sekali saja)

1. Buat Google Sheet baru, misalnya **AftaLMS Data**.
2. Buka **Extensions → Apps Script**. Hapus isi `Code.gs`, lalu tempel seluruh isi `apps-script/Code.gs` dari repo ini.
3. Di dalam fungsi `createTeacher()`, ganti `username` dan `password` dengan milik Bapak.
4. Pilih fungsi `createTeacher` di toolbar, lalu klik **Run**. Izinkan akses ke Sheets dan Drive saat diminta. Fungsi ini juga membuat semua tab tabel dan folder **AftaLMS Files** di Drive.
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

## 3. Mulai dipakai

1. Masuk dengan akun guru dari langkah 1.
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
| Portal siswa | Daftar tugas, kumpul link/file/teks, batalkan pengumpulan, komentar privat, nilai terbit, presensi |

## Data di Google Sheets

Setiap tab adalah satu tabel: `Users, Courses, Enrollments, Groups, Posts, Topics, Assessments, Submissions, Scores, Comments, Meetings, Attendance, Activity`. Data bisa dibaca dan dicadangkan langsung dari Sheets (File → Make a copy). Hindari mengedit kolom `id` secara manual.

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
