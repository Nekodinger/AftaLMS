/* Core helpers: escaping, i18n, API, state, router, modal, toast. */
(function () {
  const CFG = window.AFTALMS_CONFIG || {};
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('aftalms_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('aftalms_' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del(k) { try { localStorage.removeItem('aftalms_' + k); } catch (e) { /* ignore */ } },
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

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
  const apiUrl = () => LS.get('api', '') || CFG.API || '';
  async function api(action, params) {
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
      if (j.error === 'AUTH') { LS.del('token'); location.hash = '#/login'; throw new Error(lang === 'id' ? 'Sesi berakhir, silakan masuk lagi.' : 'Session expired, please sign in again.'); }
      throw new Error(j.error);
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
  async function busy(btn, fn) {
    const old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = t('saving'); }
    try { return await fn(); } catch (e) { toast(e.message, true); return undefined; } finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
  }

  /* ---------- state ---------- */
  const S = { data: null, user: null };
  function index() {
    const d = S.data;
    d.byId = {};
    ['courses', 'students', 'assessments', 'topics', 'meetings', 'groups'].forEach((k) => (d[k] || []).forEach((x) => { d.byId[x.id] = x; }));
    d.score = {}; (d.scores || []).forEach((s) => { d.score[s.assessment_id + '|' + s.student_id] = s; });
    d.sub = {}; (d.submissions || []).forEach((s) => { d.sub[s.assessment_id + '|' + s.student_id] = s; });
    d.att = {}; (d.attendance || []).forEach((a) => { d.att[a.meeting_id + '|' + a.student_id] = a; });
  }
  async function load() {
    S.data = await api('data');
    S.user = S.data.me;
    LS.set('user', S.user);
    index();
  }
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

  window.App = { CFG, LS, esc, linkify, $, $$, t, TYPES, typeLabel, lang: () => lang, setLang: (l) => { lang = l; LS.set('lang', l); },
    fmtDate, toLocalInput, fromLocalInput, today, ago, apiUrl, api, readFile, toast, modal, confirmBox, busy, S, index, load, upsert, drop, on, render };
})();
