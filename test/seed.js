// Fills the mock backend with a realistic demo class so every page has something to show.
module.exports = function seed(rt) {
  const call = (b) => { const r = rt.post(b); if (!r.ok) throw new Error(b.action + ': ' + r.error); return r.data; };
  const T = call({ action: 'login', username: 'guru', password: 'ganti-password-ini' }).token;
  const day = (d) => new Date(Date.now() + d * 864e5).toISOString();
  const date = (d) => day(d).slice(0, 10);
  const setAdmin = (on) => { const u = rt.ctx.rows('Users').find((x) => x.username === 'guru'); rt.ctx.update('Users', u.id, { admin: on }); };
  setAdmin(true); // only admins create courses
  const cA = call({ action: 'saveCourse', token: T, course: { subject: 'Informatika', classes: '10 A', grade: '10', term: 'Semester 1 2027/2028', kkm: 75, lessons_per_week: 2 } });
  const cB = call({ action: 'saveCourse', token: T, course: { subject: 'Informatika', classes: '10 B', grade: '10', term: 'Semester 1 2027/2028', kkm: 75, lessons_per_week: 2 } });
  setAdmin(false);
  const names = ['Aisyah Putri', 'Bagas Pratama', 'Citra Lestari', 'Dimas Saputra', 'Eka Rahmawati', 'Fajar Nugroho', 'Gita Permata', 'Hafiz Ramadhan', 'Intan Maharani', 'Joko Susilo'];
  const impA = call({ action: 'importStudents', token: T, courseId: cA.id, rows: names.map((n, i) => ({ name: n, nis: '2027' + String(i + 1).padStart(3, '0'), class: '10 A' })) });
  const namesB = ['Kevin Halim', 'Laras Ayu', 'Maya Sari', 'Nanda Putra', 'Oki Firmansyah', 'Putri Ananda'];
  const impB = call({ action: 'importStudents', token: T, courseId: cB.id, rows: namesB.map((n, i) => ({ name: n, nis: '2027' + String(i + 11).padStart(3, '0'), class: '10 B' })) });
  const sA = impA.students, sB = impB.students;
  rt.demo = { credentials: impA.credentials.concat(impB.credentials) };
  call({ action: 'saveWeights', token: T, courseId: cA.id, weights: { Homework: 25, 'Class Assignment': 15, Project: 30, Quiz: 15, Participation: 15 } });
  const tp1 = call({ action: 'saveTopic', token: T, topic: { course_id: cA.id, title: 'Berpikir Komputasional', date: date(-28), description: 'Dekomposisi, pengenalan pola, abstraksi, algoritma.', resources: [{ type: 'link', name: 'Slide BK', url: 'https://example.com/bk' }] } });
  const tp2 = call({ action: 'saveTopic', token: T, topic: { course_id: cA.id, title: 'Algoritma dan Pemrograman', date: date(-14), description: 'Flowchart dan pseudocode.' } });
  call({ action: 'savePost', token: T, post: { course_id: cA.id, text: 'Selamat datang di kelas Informatika 10 A! Silakan cek silabus.' } });
  const g = call({ action: 'saveGroup', token: T, group: { course_id: cA.id, name: 'Kelompok Robotik', members: [sA[0].id, sA[1].id, sA[2].id] } });
  const mk = (course, title, type, dl, extra) => call({ action: 'saveAssessment', token: T, assessment: Object.assign({ course_id: course.id, title, type, max_score: 100, deadline_at: day(dl), publish_mode: 'now', published_at: day(dl - 7), instructions: 'Kerjakan sesuai petunjuk. Kumpulkan link Google Docs.' }, extra || {}) }).assessments[0];
  const a1 = mk(cA, 'PR 1: Dekomposisi masalah', 'Homework', -20, { topic_id: tp1.id });
  const a2 = mk(cA, 'Kuis Berpikir Komputasional', 'Quiz', -15, { topic_id: tp1.id, require_submit: false });
  const a3 = mk(cA, 'Tugas Kelas: Flowchart', 'Class Assignment', -5, { topic_id: tp2.id });
  const a4 = mk(cA, 'Proyek Mini: Robot Line Follower', 'Project', 6, { assign: { all: false, groups: [g.id] } });
  const b1 = mk(cB, 'PR 1: Dekomposisi masalah', 'Homework', -20);
  const pattern = [92, 85, 70, 88, 64, 95, 78, 81, null, 90];
  const scores = [];
  sA.forEach((s, i) => {
    if (pattern[i] != null) scores.push({ assessment_id: a1.id, student_id: s.id, score: pattern[i], published: true });
    scores.push({ assessment_id: a2.id, student_id: s.id, score: Math.max(55, 100 - i * 5), published: true });
    if (i < 6) scores.push({ assessment_id: a3.id, student_id: s.id, score: 80 + i, published: false });
  });
  sB.forEach((s, i) => scores.push({ assessment_id: b1.id, student_id: s.id, score: 75 + i * 3, published: true }));
  call({ action: 'setScores', token: T, scores });
  // submissions from a few students (as the student)
  impA.credentials.slice(0, 7).forEach((cr, i) => {
    const S = call({ action: 'login', username: cr.username, password: cr.pin }).token;
    call({ action: 'submit', token: S, assessmentId: a3.id, items: [{ url: 'https://docs.google.com/document/d/demo' + i }] });
    if (i === 6) call({ action: 'comment', token: S, assessmentId: a3.id, text: 'Pak, link saya sudah benar belum?' });
  });
  // meetings
  [-26, -19, -12, -5].forEach((d, k) => {
    call({ action: 'saveMeeting', token: T, meeting: { course_id: cA.id, date: date(d), period: '3-4', topic: k < 2 ? tp1.title : tp2.title, journal: k === 3 ? '' : 'Pembelajaran berjalan lancar, siswa aktif berdiskusi.' },
      attendance: sA.map((s, i) => ({ student_id: s.id, status: i === 4 && k > 0 ? 'A' : i === 8 && k % 2 ? 'S' : i === 3 && k === 2 ? 'T' : 'H' })) });
  });
  call({ action: 'saveMeeting', token: T, meeting: { course_id: cB.id, date: date(-5), period: '1-2', topic: 'Berpikir Komputasional', journal: 'OK' }, attendance: sB.map((s) => ({ student_id: s.id, status: 'H' })) });
  return rt.demo;
};
