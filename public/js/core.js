/* Core helpers: escaping, i18n, API, state, router, modal, toast. */
(function () {
  const CFG = window.AFTALMS_CONFIG || {};
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('aftalms_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('aftalms_' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del(k) { try { localStorage.removeItem('aftalms_' + k); } catch (e) { /* ignore */ } },
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Links: http(s)://…, www.… and bare domains (sekolah.sch.id, bit.ly/x). Works on already-escaped HTML. */
  const URL_RE = /\b(?:https?:\/\/[^\s<]+|www\.[^\s<]+|(?:[a-z0-9-]+\.)+(?:com|net|org|id|my|sg|edu|gov|io|co|me|app|dev|info|ac|sch|go|ly|gl|be|to|tv|xyz|site|online|ai|link|page|us|uk)\b(?:\/[^\s<]*)?)/gi;
  function linkHtml(h) {
    return h.replace(URL_RE, (u, off, all) => {
      if (all[off - 1] === '@' || all[off - 1] === '/' || /[\w.-]/.test(all[off - 1] || '')) return u;
      let tail = '';
      for (;;) { const m = u.match(/(&quot;|&#39;|&gt;|[.,;:!?\]]|\))$/); if (!m) break; if (m[1] === ')' && (u.split('(').length > u.split(')').length - 1)) break; tail = m[1] + tail; u = u.slice(0, -m[1].length); }
      if (!u) return tail;
      const href = /^https?:/i.test(u) ? u : 'https://' + u;
      return `<a class="xlink" href="${href}" target="_blank" rel="noopener noreferrer">${u}</a>${tail}`;
    });
  }
  const linkify = (s) => linkHtml(esc(s));
  /* External links always open outside the app, in the device's own browser. */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    let u; try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (!/^https?:$/.test(u.protocol) || u.origin === location.origin) return;
    if (a.target === '_blank') { a.rel = 'noopener noreferrer'; return; } // browser opens it in a new tab / the system browser
    e.preventDefault();
    window.open(u.href, '_blank', 'noopener,noreferrer');
  });
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));


  /* ---------- icons ---------- */
  const IC = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.8c1.8.7 3 2.5 3.5 5.2"/>',
    book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    stream: '<path d="M3 11v2a1 1 0 001 1h3l5 4V6L7 10H4a1 1 0 00-1 1z"/><path d="M16 9a3 3 0 010 6"/>',
    syllabus: '<path d="M2 6c3-2 7-2 10 0 3-2 7-2 10 0v13c-3-2-7-2-10 0-3-2-7-2-10 0z"/><path d="M12 6v13"/>',
    file: '<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M9 15l2 2 4-4"/>',
    journal: '<path d="M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 005.4-1.6"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
    logout: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    refresh: '<path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    chat: '<path d="M21 12a8 8 0 01-11.7 7.1L4 20l1-4.6A8 8 0 1121 12z"/>',
    bell: '<path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 21h4"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    paperclip: '<path d="M21 11l-9 9a5 5 0 01-7-7l9-9a3.5 3.5 0 015 5l-9 9a2 2 0 01-3-3l8-8"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 016 6v5"/>',
    pin: '<path d="M12 17v5M8 3h8l-1 6 3 3H6l3-3z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    check2: '<path d="M2 13l4 4L14 9M10 15l2 2 8-8"/>',
    check: '<path d="M5 13l4 4L19 7"/>',
  };
  const icon = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
  const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const greet = () => { const h = new Date().getHours(); return lang === 'id' ? (h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam') : (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'); };
  const subjIcon = (s) => { s = String(s || '').toLowerCase(); return /informatika|tik|ict|komputer|coding|computer/.test(s) ? '💻' : /fisika|physics/.test(s) ? '🔭' : /matematika|math/.test(s) ? '📐' : /kimia|chem/.test(s) ? '⚗️' : /biologi|bio/.test(s) ? '🧬' : /robot|steam|stem/.test(s) ? '🤖' : /bahasa|english|indonesia/.test(s) ? '📖' : '💡'; };
  function pwField(id, ph, auto) {
    return `<div class="pw"><input id="${id}" type="password" placeholder="${ph || ''}" autocomplete="${auto || 'current-password'}"><button type="button" class="eye" data-eye="${id}" title="${lang === 'id' ? 'Lihat password' : 'Show password'}">${icon('eye')}</button></div>`;
  }
  function bindEyes(root) {
    $$('[data-eye]', root).forEach((b) => (b.onclick = () => {
      const inp = document.getElementById(b.dataset.eye);
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.innerHTML = icon(show ? 'eyeoff' : 'eye');
      b.title = show ? (lang === 'id' ? 'Sembunyikan password' : 'Hide password') : (lang === 'id' ? 'Lihat password' : 'Show password');
    }));
  }

  /* ---------- i18n ---------- */
  const DICT = {
    id: {
      login: 'Masuk', logout: 'Keluar', username: 'Username', password: 'Password / PIN', signin: 'Masuk', apiurl: 'URL Apps Script (/exec)',
      courses: 'Kelas', students: 'Siswa', settings: 'Pengaturan', home: 'Beranda', stream: 'Stream', syllabus: 'Silabus',
      assessments: 'Penilaian', gradebook: 'Gradebook', attendance: 'Presensi', journals: 'Jurnal', c360: 'Course 360', grades: 'Nilai',
      newCourse: 'Kelas baru', subject: 'Mata pelajaran', classes: 'Rombel / kelas', grade: 'Tingkat', term: 'Semester', kkm: 'KKM / KKTP',
      lpw: 'JP per minggu', save: 'Simpan', cancel: 'Batal', del: 'Hapus', edit: 'Edit', close: 'Tutup', add: 'Tambah', create: 'Buat',
      name: 'Nama', nis: 'NIS', cls: 'Kelas', search: 'Cari…', noData: 'Belum ada data.', saved: 'Tersimpan', saving: 'Menyimpan…',
      newAssessment: 'Penilaian baru', title: 'Judul', type: 'Tipe', maxScore: 'Skor maks', topic: 'Topik', instructions: 'Instruksi',
      resources: 'Lampiran', addLink: 'Tambah link', addFile: 'Unggah file', assignTo: 'Ditujukan ke', allStudents: 'Semua siswa',
      groups: 'Grup', publish: 'Terbitkan', now: 'Sekarang', schedule: 'Jadwalkan', draft: 'Draf', deadline: 'Tenggat', requireSubmit: 'Siswa wajib mengumpulkan',
      copyTo: 'Salin juga ke kelas', template: 'Pakai penilaian lama sebagai template', handedIn: 'Terkumpul', late: 'Terlambat', missing: 'Belum kumpul',
      notYet: 'Belum', marked: 'Dinilai', average: 'Rata-rata', publishAll: 'Terbitkan semua', unpublishAll: 'Tarik semua', published: 'Terbit',
      unpublished: 'Belum terbit', comment: 'Komentar', send: 'Kirim', instructionsTab: 'Instruksi', worksTab: 'Pekerjaan siswa', score: 'Nilai',
      submission: 'Kiriman', noSubmission: 'Belum ada kiriman.', prev: 'Sebelumnya', next: 'Berikutnya', weights: 'Bobot kategori',
      prediction: 'Prediksi rapor', download: 'Unduh CSV', upload: 'Unggah CSV', quickAdd: 'Tambah cepat', newMeeting: 'Pertemuan baru',
      date: 'Tanggal', period: 'Jam ke-', journal: 'Jurnal mengajar', allPresent: 'Semua hadir', present: 'Hadir', newPost: 'Tulis pengumuman untuk kelas…',
      post: 'Kirim', upcoming: 'Segera jatuh tempo', newTopic: 'Topik baru', description: 'Deskripsi', addStudent: 'Tambah siswa', importStudents: 'Impor siswa',
      resetPin: 'Reset PIN', remove: 'Keluarkan', newGroup: 'Grup baru', members: 'Anggota', credentials: 'Akun siswa', print: 'Cetak',
      submit: 'Kumpulkan', unsubmit: 'Batalkan pengumpulan', yourWork: 'Pekerjaanmu', textAnswer: 'Jawaban teks (opsional)', todo: 'Tugas',
      done: 'Selesai', changePassword: 'Ganti password', oldPassword: 'Password lama', newPassword: 'Password baru', language: 'Bahasa',
      archive: 'Arsipkan', archived: 'Diarsipkan', confirmDelete: 'Yakin hapus? Tindakan ini tidak bisa dibatalkan.', refresh: 'Muat ulang',
      email: 'Email', emailOrUser: 'Email atau username', register: 'Daftar', fullName: 'Nama lengkap', confirmPw: 'Ulangi password',
      iam: 'Saya mendaftar sebagai', student: 'Siswa', teacher: 'Guru', forgot: 'Lupa password?', sendCode: 'Kirim kode', code: 'Kode dari email',
      admin: 'Admin', dashboard: 'Dashboard', joinClass: 'Gabung kelas', classCode: 'Kode kelas', join: 'Gabung', pending: 'Menunggu',
      approve: 'Setujui', reject: 'Tolak', role: 'Peran', status: 'Status', searchMenu: 'Cari menu, kelas, siswa…', myCourses: 'Kelas saya',
      timetable: 'Jadwal', calendar: 'Kalender', todayLessons: 'Pelajaran hari ini', agenda: 'Agenda', day: 'Hari', start: 'Mulai', end: 'Selesai', room: 'Ruang',
      members: 'Anggota', score: 'Nilai',
      quickActions: 'Aksi cepat', active: 'Aktif', inactive: 'Nonaktif', makeAdmin: 'Jadikan admin', removeAdmin: 'Cabut admin',
    },
    en: {
      login: 'Sign in', logout: 'Sign out', username: 'Username', password: 'Password / PIN', signin: 'Sign in', apiurl: 'Apps Script URL (/exec)',
      courses: 'Courses', students: 'Students', settings: 'Settings', home: 'Home', stream: 'Stream', syllabus: 'Syllabus',
      assessments: 'Assessments', gradebook: 'Gradebook', attendance: 'Attendance', journals: 'Journals', c360: 'Course 360', grades: 'Grades',
      newCourse: 'New course', subject: 'Subject', classes: 'Class(es)', grade: 'Grade', term: 'Term', kkm: 'Pass mark (KKM)',
      lpw: 'Lessons per week', save: 'Save', cancel: 'Cancel', del: 'Delete', edit: 'Edit', close: 'Close', add: 'Add', create: 'Create',
      name: 'Name', nis: 'Student ID', cls: 'Class', search: 'Search…', noData: 'Nothing here yet.', saved: 'Saved', saving: 'Saving…',
      newAssessment: 'New assessment', title: 'Title', type: 'Type', maxScore: 'Max score', topic: 'Topic', instructions: 'Instructions',
      resources: 'Resources', addLink: 'Add link', addFile: 'Upload file', assignTo: 'Assign to', allStudents: 'All students',
      groups: 'Groups', publish: 'Publish', now: 'Now', schedule: 'Schedule', draft: 'Draft', deadline: 'Deadline', requireSubmit: 'Students must hand in',
      copyTo: 'Also copy to', template: 'Use an existing assessment as template', handedIn: 'Handed in', late: 'Late', missing: 'Missing',
      notYet: 'Not yet', marked: 'Marked', average: 'Average', publishAll: 'Publish all', unpublishAll: 'Unpublish all', published: 'Published',
      unpublished: 'Not published', comment: 'Comment', send: 'Send', instructionsTab: 'Instructions', worksTab: 'Student works', score: 'Score',
      submission: 'Submission', noSubmission: 'No submission yet.', prev: 'Previous', next: 'Next', weights: 'Category weights',
      prediction: 'Report prediction', download: 'Download CSV', upload: 'Upload CSV', quickAdd: 'Quick add', newMeeting: 'New lesson',
      date: 'Date', period: 'Period', journal: 'Teaching journal', allPresent: 'All present', present: 'Present', newPost: 'Share something with your class…',
      post: 'Post', upcoming: 'Due soon', newTopic: 'New topic', description: 'Description', addStudent: 'Add student', importStudents: 'Import students',
      resetPin: 'Reset PIN', remove: 'Remove', newGroup: 'New group', members: 'Members', credentials: 'Student accounts', print: 'Print',
      submit: 'Hand in', unsubmit: 'Undo hand-in', yourWork: 'Your work', textAnswer: 'Text answer (optional)', todo: 'To do',
      done: 'Done', changePassword: 'Change password', oldPassword: 'Old password', newPassword: 'New password', language: 'Language',
      archive: 'Archive', archived: 'Archived', confirmDelete: 'Delete this? It cannot be undone.', refresh: 'Reload',
      email: 'Email', emailOrUser: 'Email or username', register: 'Register', fullName: 'Full name', confirmPw: 'Repeat password',
      iam: 'I am registering as', student: 'Student', teacher: 'Teacher', forgot: 'Forgot password?', sendCode: 'Send code', code: 'Code from email',
      admin: 'Admin', dashboard: 'Dashboard', joinClass: 'Join a class', classCode: 'Class code', join: 'Join', pending: 'Pending',
      approve: 'Approve', reject: 'Reject', role: 'Role', status: 'Status', searchMenu: 'Search menus, classes, students…', myCourses: 'My courses',
      timetable: 'Timetable', calendar: 'Calendar', todayLessons: "Today's lessons", agenda: 'Agenda', day: 'Day', start: 'Start', end: 'End', room: 'Room',
      score: 'Score',
      quickActions: 'Quick actions', active: 'Active', inactive: 'Inactive', makeAdmin: 'Make admin', removeAdmin: 'Remove admin',
    },
  };
  let lang = LS.get('lang', 'id');
  const t = (k) => (DICT[lang] && DICT[lang][k]) || DICT.en[k] || k;
  const TYPES = ['Homework', 'Quiz', 'Midterm Exam', 'Final Exam', 'Practice', 'Class Assignment', 'Project', 'Participation', 'Common Assessment'];
  const TYPE_ID = { Homework: 'PR', Quiz: 'Kuis', 'Midterm Exam': 'PTS / Midterm', 'Final Exam': 'PAS / Final', Practice: 'Latihan', 'Class Assignment': 'Tugas Kelas', Project: 'Proyek', Participation: 'Partisipasi', 'Common Assessment': 'Asesmen Bersama' };
  const typeLabel = (ty) => (lang === 'id' ? (TYPE_ID[ty] || ty) : ty);

  /* ---------- dates ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (iso, withTime) => {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return String(iso);
    const s = d.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    return withTime && iso.length > 10 ? s + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : s;
  };
  const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fromLocalInput = (v) => (v ? new Date(v).toISOString() : '');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const ago = (iso) => { const h = (Date.now() - new Date(iso)) / 36e5; return h < 24 ? (lang === 'id' ? 'hari ini' : 'today') : Math.floor(h / 24) + (lang === 'id' ? ' hari lalu' : ' days ago'); };

  /* ---------- API ---------- */
  const apiUrl = () => CFG.API || LS.get('api', '') || '';
  /* ---------- loading indicators ---------- */
  const QUIET = { chatUnread: 1, chatList: 1, info: 1, chatFile: 1, bye: 1 };
  /* Presence: tell the server we left (tab hidden / closed) so others see "offline" at once. */
  function bye() {
    const token = LS.get('token', ''); const url = apiUrl();
    if (!token || !url || !navigator.sendBeacon) return;
    try { navigator.sendBeacon(url, new Blob([JSON.stringify({ action: 'bye', token })], { type: 'text/plain;charset=utf-8' })); } catch (e) { /* ignore */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') bye(); });
  window.addEventListener('pagehide', bye);
  let pending = 0;
  function netStart() { pending++; document.documentElement.classList.add('net'); }
  function netEnd() { pending = Math.max(0, pending - 1); if (!pending) document.documentElement.classList.remove('net'); }
  const MSGS = () => (lang === 'id'
    ? ['Menyiapkan kelas…', 'Mengambil nilai dan tugas…', 'Menyusun jadwal hari ini…', 'Menghitung presensi…', 'Merapikan papan poin…', 'Menyeduh kopi untuk guru ☕', 'Hampir selesai…', 'Tips: tekan Ctrl K untuk mencari apa saja']
    : ['Getting your classes…', 'Fetching marks and tasks…', "Building today's timeline…", 'Counting the register…', 'Tidying the leaderboard…', 'Brewing coffee for teachers ☕', 'Almost there…', 'Tip: press Ctrl K to search anything']);
  /** Full-area loader with spinner, shimmer bar and rotating messages. */
  function loader(text) {
    return `<div class="boot"><div class="bl"><div class="orb"><span class="ring"></span><span class="ring r2"></span><img class="logo" src="img/icon-192.png" alt="AftaLMS"></div><div class="bar"><span></span></div><div class="bmsg" data-rot>${esc(text || MSGS()[0])}</div></div></div>`;
  }
  /** Small inline spinner with text. */
  const spinner = (text) => `<div class="ld"><span class="spin"></span>${esc(text || (lang === 'id' ? 'Memuat…' : 'Loading…'))}</div>`;
  /** Skeleton rows (shimmer) for lists. */
  const skeleton = (n, avatar) => Array.from({ length: n || 4 }, (_, i) => `<div class="sk">${avatar ? '<span class="skc"></span>' : ''}<span class="skl"><i style="width:${55 + ((i * 17) % 35)}%"></i><i style="width:${30 + ((i * 23) % 40)}%"></i></span></div>`).join('');
  setInterval(() => {
    document.querySelectorAll('[data-rot], #bmsg').forEach((el) => {
      const list = MSGS(); const i = (Number(el.dataset.i || 0) + 1) % list.length;
      el.dataset.i = i; el.classList.remove('in'); void el.offsetWidth; el.textContent = list[i]; el.classList.add('in');
    });
  }, 1700);

  /* Server messages come in one language; show them in the user's language. */
  const SERVER_MSG = {"Ada siswa yang tidak ada di kelas Anda.": {"id": "Ada siswa yang tidak ada di kelas Anda.", "en": "Some students are not in your course."}, "Add a link or a file first.": {"id": "Tambahkan tautan atau file dulu.", "en": "Add a link or a file first."}, "Akun guru Anda menunggu persetujuan admin.": {"id": "Akun guru Anda menunggu persetujuan admin.", "en": "Your teacher account is waiting for admin approval."}, "Akun ini dinonaktifkan. Hubungi guru atau admin.": {"id": "Akun ini dinonaktifkan. Hubungi guru atau admin.", "en": "This account is deactivated. Contact your teacher or the admin."}, "Akun ini tidak bisa dihapus.": {"id": "Akun ini tidak bisa dihapus.", "en": "This account cannot be deleted."}, "Akun pemilik tidak bisa diubah.": {"id": "Akun pemilik tidak bisa diubah.", "en": "The owner account cannot be changed."}, "Akun tidak ditemukan.": {"id": "Akun tidak ditemukan.", "en": "Account not found."}, "Anda tidak bisa mengirim pesan ke pengguna ini.": {"id": "Anda tidak bisa mengirim pesan ke pengguna ini.", "en": "You cannot message this user."}, "Assessment not found": {"id": "Penilaian tidak ditemukan.", "en": "Assessment not found"}, "Chat tidak ditemukan.": {"id": "Chat tidak ditemukan.", "en": "Chat not found."}, "Course not found": {"id": "Kelas tidak ditemukan.", "en": "Course not found"}, "Email ini sudah terdaftar. Silakan masuk.": {"id": "Email ini sudah terdaftar. Silakan masuk.", "en": "This email is already registered. Please sign in."}, "Email/username atau password salah.": {"id": "Email/username atau password salah.", "en": "Wrong email/username or password."}, "Empty comment": {"id": "Komentar kosong.", "en": "Empty comment"}, "File harus PDF.": {"id": "File harus PDF.", "en": "The file must be a PDF."}, "File harus berupa gambar.": {"id": "File harus berupa gambar.", "en": "The file must be an image."}, "File tidak ditemukan.": {"id": "File tidak ditemukan.", "en": "File not found."}, "Format email tidak valid.": {"id": "Format email tidak valid.", "en": "Invalid email address."}, "Foto profil diunggah oleh guru.": {"id": "Foto profil diunggah oleh guru.", "en": "Profile photos are uploaded by teachers."}, "Guru ini masih punya kelas. Hapus atau pindahkan kelasnya dulu, atau nonaktifkan akunnya.": {"id": "Guru ini masih punya kelas. Hapus atau pindahkan kelasnya dulu, atau nonaktifkan akunnya.", "en": "This teacher still has courses. Delete or reassign them first, or deactivate the account."}, "Guru tidak ditemukan.": {"id": "Guru tidak ditemukan.", "en": "Teacher not found."}, "Hanya admin grup yang bisa mengirim pesan di sini.": {"id": "Hanya admin grup yang bisa mengirim pesan di sini.", "en": "Only group admins can send messages here."}, "Hanya admin grup yang bisa menyematkan pesan.": {"id": "Hanya admin grup yang bisa menyematkan pesan.", "en": "Only group admins can pin messages."}, "Hanya admin grup.": {"id": "Hanya admin grup.", "en": "Group admins only."}, "Hanya admin yang bisa membuat kelas.": {"id": "Hanya admin yang bisa membuat kelas.", "en": "Only the admin can create courses."}, "Hanya admin yang bisa mengarsipkan kelas.": {"id": "Hanya admin yang bisa mengarsipkan kelas.", "en": "Only the admin can archive courses."}, "Hanya admin yang bisa mengatur syarat Diploma Track.": {"id": "Hanya admin yang bisa mengatur syarat Diploma Track.", "en": "Only the admin can set Diploma Track requirements."}, "Hanya admin yang bisa mengubah kalender akademik.": {"id": "Hanya admin yang bisa mengubah kalender akademik.", "en": "Only the admin can change the academic calendar."}, "Hanya bisa keluar dari grup.": {"id": "Hanya bisa keluar dari grup.", "en": "You can only leave groups."}, "Hanya guru yang bisa membuat grup.": {"id": "Hanya guru yang bisa membuat grup.", "en": "Only teachers can create groups."}, "Hanya pemberi kartu atau admin yang bisa menghapus.": {"id": "Hanya pemberi kartu atau admin yang bisa menghapus.", "en": "Only the giver or the admin can delete this card."}, "Hanya pengirim yang bisa mengedit.": {"id": "Hanya pengirim yang bisa mengedit.", "en": "Only the sender can edit."}, "Hari dobel.": {"id": "Hari dobel.", "en": "A day is repeated."}, "Isi nama periode rapor.": {"id": "Isi nama periode rapor.", "en": "Fill in the report term."}, "Judul dan tanggal wajib diisi.": {"id": "Judul dan tanggal wajib diisi.", "en": "Title and date are required."}, "Judul wajib diisi.": {"id": "Judul wajib diisi.", "en": "Title is required."}, "Kelas tidak ditemukan.": {"id": "Kelas tidak ditemukan.", "en": "Course not found."}, "Kode salah atau sudah kedaluwarsa.": {"id": "Kode salah atau sudah kedaluwarsa.", "en": "The code is wrong or has expired."}, "Mata pelajaran dan kelas wajib diisi.": {"id": "Mata pelajaran dan kelas wajib diisi.", "en": "Subject and class are required."}, "Nama grup wajib diisi.": {"id": "Nama grup wajib diisi.", "en": "Group name is required."}, "Nama sekolah wajib diisi.": {"id": "Nama sekolah wajib diisi.", "en": "School name is required."}, "Nama wajib diisi.": {"id": "Nama wajib diisi.", "en": "Name is required."}, "Name is required.": {"id": "Nama wajib diisi.", "en": "Name is required."}, "No chat": {"id": "Chat tidak ditemukan.", "en": "No chat"}, "No emoji": {"id": "Emoji kosong.", "en": "No emoji"}, "Not allowed": {"id": "Tidak diizinkan.", "en": "Not allowed"}, "Not found": {"id": "Not found", "en": "Tidak ditemukan."}, "Password lama salah.": {"id": "Password lama salah.", "en": "The current password is wrong."}, "Password minimal 6 karakter.": {"id": "Password minimal 6 karakter.", "en": "Password must be at least 6 characters."}, "Pendaftaran guru Anda tidak disetujui. Hubungi admin.": {"id": "Pendaftaran guru Anda tidak disetujui. Hubungi admin.", "en": "Your teacher sign-up was not approved. Contact the admin."}, "Pesan hanya bisa diedit dalam 24 jam.": {"id": "Pesan hanya bisa diedit dalam 24 jam.", "en": "Messages can only be edited within 24 hours."}, "Pesan kosong.": {"id": "Pesan kosong.", "en": "Empty message."}, "Pesan tidak ditemukan.": {"id": "Pesan tidak ditemukan.", "en": "Message not found."}, "Pilih anggota grup.": {"id": "Pilih anggota grup.", "en": "Choose group members."}, "Pilih hari.": {"id": "Pilih hari.", "en": "Choose a day."}, "Pilih minimal satu hari.": {"id": "Pilih minimal satu hari.", "en": "Choose at least one day."}, "Pilih siswa dulu.": {"id": "Pilih siswa dulu.", "en": "Choose students first."}, "Requirement not found": {"id": "Syarat tidak ditemukan.", "en": "Requirement not found"}, "Siswa ini tidak ada di kelas Anda.": {"id": "Siswa ini tidak ada di kelas Anda.", "en": "This student is not in your course."}, "Student not found": {"id": "Siswa tidak ditemukan.", "en": "Student not found"}, "Tanggal wajib diisi.": {"id": "Tanggal wajib diisi.", "en": "Date is required."}, "Tidak bisa menghapus pesan orang lain.": {"id": "Tidak bisa menghapus pesan orang lain.", "en": "You cannot delete other people's messages."}, "Title is required.": {"id": "Judul wajib diisi.", "en": "Title is required."}, "Topik wajib diisi.": {"id": "Topik wajib diisi.", "en": "Topic is required."}, "Unggah file PDF rencana pembelajaran.": {"id": "Unggah file PDF rencana pembelajaran.", "en": "Upload the lesson plan PDF."}, "User not found": {"id": "Pengguna tidak ditemukan.", "en": "User not found"}};
  const trMsg = (msg) => { const x = SERVER_MSG[String(msg).trim()]; if (x) return x[lang] || msg; const u = String(msg).match(/^Unknown action: (.+)$/); if (u) return lang === 'id' ? `Backend belum diperbarui (aksi "${u[1]}" tidak dikenal). Tempel Code.gs terbaru lalu Deploy → New version.` : `The backend is out of date (unknown action "${u[1]}"). Paste the latest Code.gs and Deploy → New version.`; return msg; };
  async function api(action, params) {
    const quiet = QUIET[action] || (action === 'chatOpen' && params && params.since);
    if (!quiet) netStart();
    try { return await apiRaw(action, params); } finally { if (!quiet) netEnd(); }
  }
  async function apiRaw(action, params) {
    const url = apiUrl();
    if (!url) throw new Error(lang === 'id' ? 'URL Apps Script belum diisi.' : 'Apps Script URL is not set.');
    const body = Object.assign({ action, token: LS.get('token', '') }, params || {});
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
    } catch (e) { throw new Error(lang === 'id' ? 'Tidak bisa terhubung ke server.' : 'Cannot reach the server.'); }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('Server error ' + res.status); }
    if (!j.ok) {
      if (j.error === 'AUTH') { LS.del('token'); clearCache(); location.hash = '#/login'; throw new Error(lang === 'id' ? 'Sesi berakhir, silakan masuk lagi.' : 'Session expired, please sign in again.'); }
      throw new Error(trMsg(j.error));
    }
    return j.data;
  }

  /* ---------- files ---------- */
  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (file.size > 10 * 1024 * 1024) return reject(new Error((lang === 'id' ? 'File lebih dari 10 MB: ' : 'File over 10 MB: ') + file.name));
      const r = new FileReader();
      r.onload = () => resolve({ name: file.name, mime: file.type || 'application/octet-stream', data: String(r.result).split(',')[1] });
      r.onerror = () => reject(new Error('Cannot read ' + file.name));
      r.readAsDataURL(file);
    });
  }

  /* ---------- colour theme (per device) ---------- */
  const THEMES = [['purple', '#9463f7', 'Ungu', 'Purple'], ['blue', '#2f7cf6', 'Biru', 'Blue'], ['green', '#16a34a', 'Hijau', 'Green'], ['teal', '#0ea5a4', 'Toska', 'Teal'], ['orange', '#f97316', 'Oranye', 'Orange'], ['rose', '#e11d48', 'Merah muda', 'Rose'], ['slate', '#475569', 'Abu-abu', 'Slate']];
  function setTheme(k) {
    const th = THEMES.find((x) => x[0] === k) || THEMES[0];
    if (th[0] === 'purple') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th[0];
    LS.set('theme2', th[0]);
    const mc = document.querySelector('meta[name="theme-color"]'); if (mc) mc.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--pri-d').trim() || th[1]);
  }
  setTheme(LS.get('theme2', 'blue'));
  const themePicker = () => `<div class="swatches">${THEMES.map(([k, c, id, en]) => `<button type="button" class="swatch ${LS.get('theme2', 'blue') === k ? 'on' : ''}" data-theme="${k}"><i style="background:${c}"></i>${lang === 'id' ? id : en}</button>`).join('')}</div>`;
  function bindThemePicker(root, after) { root.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = () => { setTheme(b.dataset.theme); root.querySelectorAll('[data-theme]').forEach((x) => x.classList.toggle('on', x === b)); if (after) after(); })); }

  /* ---------- toggle switch ---------- */
  const sw = (attrs, on, label, cls) => `<label class="sw ${cls || ''}"><input type="checkbox" ${attrs || ''} ${on ? 'checked' : ''}><span class="sl"></span>${label ? `<span class="swl">${label}</span>` : ''}</label>`;

  /* ---------- green / red card icons ---------- */
  const STAR = 'M12 7.1l1.45 2.95 3.25.47-2.35 2.29.55 3.24L12 14.52l-2.9 1.53.55-3.24-2.35-2.29 3.25-.47z';
  function oneCard(type, rot, dx) {
    const g = type === 'green';
    return `<g transform="translate(${dx || 0} 0) rotate(${rot} 12 12)"><rect x="5.2" y="2.6" width="13.6" height="18.8" rx="2.6" class="${g ? 'kg' : 'kr'}"/><rect x="5.2" y="2.6" width="13.6" height="9" rx="2.6" fill="#fff" fill-opacity=".18"/>` +
      (g ? `<path d="${STAR}" fill="#fff"/>` : '<rect x="11" y="6.6" width="2" height="6.6" rx="1" fill="#fff"/><circle cx="12" cy="16.1" r="1.25" fill="#fff"/>') + '</g>';
  }
  /** type: 'green' | 'red' | 'both' */
  const cardIcon = (type, cls) => `<svg class="kc ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${type === 'both' ? oneCard('red', 14, 2.6) + oneCard('green', -10, -2.2) : oneCard(type, type === 'green' ? -8 : 8)}</svg>`;

  /* ---------- profile photos ---------- */
  const photoUrl = (id, px) => (id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${px || 160}` : '');
  function av(u, cls, attrs) {
    u = u || {};
    const img = u.photo ? `<img src="${photoUrl(u.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    return `<span class="avatar ${cls || ''}" ${attrs || ''}><span class="ini">${esc(initials(u.name))}</span>${img}</span>`;
  }
  /** Crop to a centred square and shrink to 400 px JPEG before upload. */
  function squareJpeg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const n = Math.min(im.width, im.height), size = Math.min(400, n);
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        cv.getContext('2d').drawImage(im, (im.width - n) / 2, (im.height - n) / 2, n, n, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve({ name: (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg', data: cv.toDataURL('image/jpeg', 0.86).split(',')[1] });
      };
      im.onerror = () => reject(new Error(lang === 'id' ? 'Gambar tidak bisa dibaca.' : 'Cannot read the image.'));
      im.src = url;
    });
  }
  function photoForm(u, done) {
    const L2 = (a, b) => (lang === 'id' ? a : b);
    let file = null;
    const m = modal(`<h2>${L2('Foto profil', 'Profile photo')}</h2><p class="muted small">${esc(u.name)}</p>
      <div class="center" style="margin:14px 0"><div id="pv">${av(u, 'xl')}</div></div>
      <label class="btn" style="width:100%;justify-content:center">${icon('upload')}${L2('Pilih foto…', 'Choose photo…')}<input type="file" id="pf" accept="image/*" hidden></label>
      <p class="small muted">${L2('Foto dipotong persegi otomatis.', 'The photo is cropped to a square automatically.')}</p>
      <div class="foot">${u.photo ? `<button class="danger" id="prm" style="margin-right:auto">${L2('Hapus foto', 'Remove photo')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="pok" disabled>${t('save')}</button></div>`);
    $('#pf', m.el).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { file = await squareJpeg(f); $('#pv', m.el).innerHTML = `<span class="avatar xl"><img src="data:image/jpeg;base64,${file.data}"></span>`; $('#pok', m.el).disabled = false; } catch (err) { toast(err.message, true); }
    };
    const save = (body, btn) => busy(btn, async () => { const r = await api('setPhoto', Object.assign({ userId: u.id }, body)); m.close(); if (done) done(r); toast(t('saved')); });
    $('#pok', m.el).onclick = (e) => save({ file }, e.target);
    const rm = $('#prm', m.el); if (rm) rm.onclick = (e) => save({}, e.target);
  }
  /** Apply a changed photo everywhere it is cached, then redraw. */
  function photoChanged(r) {
    if (S.user && S.user.id === r.id) { S.user.photo = r.photo; S.data.me.photo = r.photo; }
    ['students', 'teachers'].forEach((k) => (S.data[k] || []).forEach((x) => { if (x.id === r.id) x.photo = r.photo; }));
    (S.adminUsers || []).forEach((x) => { if (x.id === r.id) x.photo = r.photo; });
    render();
  }

  /* ---------- toast + modal ---------- */
  function toast(msg, err) {
    const d = document.createElement('div');
    d.className = 'toast' + (err ? ' err' : '');
    d.textContent = msg;
    $('#toast-root').appendChild(d);
    setTimeout(() => d.remove(), err ? 6000 : 2500);
  }
  function modal(html, opts) {
    opts = opts || {};
    const back = document.createElement('div');
    back.className = 'mback';
    back.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog">${html}</div>`;
    $('#modal-root').appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    $$('[data-close]', back).forEach((b) => b.addEventListener('click', close));
    return { el: back.firstChild, close };
  }
  function confirmBox(msg) {
    return new Promise((resolve) => {
      const m = modal(`<p>${esc(msg)}</p><div class="foot"><button data-close>${t('cancel')}</button><button class="pri danger" id="ok">${t('del')}</button></div>`);
      $('#ok', m.el).onclick = () => { m.close(); resolve(true); };
      $('[data-close]', m.el).addEventListener('click', () => resolve(false));
    });
  }
  async function busy(btn, fn, label) {
    const old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.classList.add('busy'); btn.innerHTML = `<span class="spin sm"></span>${label || t('saving')}`; }
    try { return await fn(); } catch (e) { toast(e.message, true); return undefined; } finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); btn.innerHTML = old; } }
  }

  /* ---------- state ---------- */
  const S = { data: null, user: null };
  function index() {
    const d = S.data;
    d.byId = {};
    ['courses', 'students', 'assessments', 'topics', 'meetings', 'groups', 'timetable', 'calendar', 'lessonPlans', 'diplomaReqs', 'cards'].forEach((k) => (d[k] || []).forEach((x) => { d.byId[x.id] = x; }));
    d.score = {}; (d.scores || []).forEach((s) => { d.score[s.assessment_id + '|' + s.student_id] = s; });
    d.sub = {}; (d.submissions || []).forEach((s) => { d.sub[s.assessment_id + '|' + s.student_id] = s; });
    d.att = {}; (d.attendance || []).forEach((a) => { d.att[a.meeting_id + '|' + a.student_id] = a; });
  }
  const school = () => (S.data && S.data.school) || LS.get('school', '') || CFG.SCHOOL || '';
  /* Data is cached on this device so the app opens instantly; a fresh copy is fetched right after. */
  const CACHE_KEY = 'cache_v1';
  function useData(d) {
    S.data = d;
    if (d.school) LS.set('school', d.school);
    S.user = d.me;
    LS.set('user', S.user);
    S.adminUsers = d.admin_users || null;
    index();
  }
  async function load() {
    const d = await api('data');
    if (d.me && d.me.admin && !d.admin_users) { try { d.admin_users = await api('adminUsers'); } catch (e) { /* older backend */ } }
    useData(d);
    try { localStorage.setItem('aftalms_' + CACHE_KEY, JSON.stringify({ at: Date.now(), token: String(LS.get('token', '')).slice(-16), data: d })); } catch (e) { clearCache(); }
    S.loadedAt = Date.now();
  }
  /** Use the copy saved on this device (same login only). Returns true when there was one. */
  function loadCached() {
    try {
      const c = JSON.parse(localStorage.getItem('aftalms_' + CACHE_KEY) || 'null');
      if (!c || !c.data || c.token !== String(LS.get('token', '')).slice(-16) || Date.now() - c.at > 7 * 864e5) return false;
      useData(c.data);
      S.loadedAt = 0;
      return true;
    } catch (e) { return false; }
  }
  function clearCache() { try { localStorage.removeItem('aftalms_' + CACHE_KEY); } catch (e) { /* ignore */ } }
  function upsert(list, obj, key) {
    key = key || 'id';
    const arr = S.data[list] || (S.data[list] = []);
    const i = arr.findIndex((x) => x[key] === obj[key]);
    if (i >= 0) arr[i] = Object.assign({}, arr[i], obj); else arr.push(obj);
    index();
    return obj;
  }
  function drop(list, fn) { S.data[list] = (S.data[list] || []).filter((x) => !fn(x)); index(); }

  /* ---------- router ---------- */
  const routes = [];
  function on(pattern, fn) { routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/]+)') + '$'), fn }); }
  async function render() {
    const hash = location.hash.replace(/^#/, '') || '/';
    for (const r of routes) {
      const m = hash.match(r.re);
      if (m) { try { await r.fn(...m.slice(1).map(decodeURIComponent)); } catch (e) { console.error(e); toast(e.message, true); } return; }
    }
    location.hash = '#/';
  }
  window.addEventListener('hashchange', render);

  window.App = { linkHtml, bye, setTheme, themePicker, bindThemePicker, loadCached, clearCache, sw, loader, spinner, skeleton, cardIcon, school, av, photoUrl, photoForm, photoChanged, icon, initials, greet, subjIcon, pwField, bindEyes, CFG, LS, esc, linkify, $, $$, t, TYPES, typeLabel, lang: () => lang, setLang: (l) => { lang = l; LS.set('lang', l); },
    fmtDate, toLocalInput, fromLocalInput, today, ago, apiUrl, api, readFile, toast, modal, confirmBox, busy, S, index, load, upsert, drop, on, render };
})();
