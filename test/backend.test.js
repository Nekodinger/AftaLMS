// Runs apps-script/Code.gs in the mock runtime and checks the main flows.
const assert = require('assert');
const { createRuntime } = require('./gas-mock');

const rt = createRuntime();
rt.run('setup');
rt.run('createTeacher');
const call = (body) => { const r = rt.post(body); if (!r.ok) throw new Error(body.action + ': ' + r.error); return r.data; };
const fail = (body) => { const r = rt.post(body); assert.strictEqual(r.ok, false, body.action + ' should fail'); return r.error; };

// login
fail({ action: 'login', username: 'guru', password: 'wrong' });
const T = call({ action: 'login', username: 'GURU', password: 'ganti-password-ini' }).token;
fail({ action: 'data', token: T + 'x' });

// course + students
const c1 = call({ action: 'saveCourse', token: T, course: { subject: 'Informatika', classes: '10 A', grade: '10', term: 'Ganjil 2027/2028', kkm: 75, lessons_per_week: 2 } });
const c2 = call({ action: 'saveCourse', token: T, course: { subject: 'Informatika', classes: '10 B', grade: '10', term: 'Ganjil 2027/2028', kkm: 75 } });
const imp = call({ action: 'importStudents', token: T, courseId: c1.id, rows: [
  { name: 'Budi Santoso', nis: '0012', class: '10 A' }, { name: 'Siti Aminah', nis: '0013', class: '10 A' }, { name: 'Andi Wijaya', nis: '0014', class: '10 A' },
] });
assert.strictEqual(imp.credentials.length, 3);
assert.strictEqual(imp.credentials[0].username, '0012', 'NIS with leading zero kept as text');
const again = call({ action: 'importStudents', token: T, courseId: c1.id, rows: [{ name: 'Budi Santoso', nis: '0012', class: '10 A' }] });
assert.strictEqual(again.credentials.length, 0, 'no duplicate student');
let D = call({ action: 'data', token: T });
assert.strictEqual(D.students.length, 3);
assert.strictEqual(D.enrollments.length, 3);
assert.ok(!('pass_hash' in D.students[0]), 'hash never leaves the server');
const [budi, siti, andi] = imp.students;

// student login
const S = call({ action: 'login', username: '0012', password: imp.credentials[0].pin }).token;
fail({ action: 'saveCourse', token: S, course: { subject: 'x', classes: 'y' } });

// group + assessments
const g = call({ action: 'saveGroup', token: T, group: { course_id: c1.id, name: 'Tim 1', members: [budi.id, siti.id] } });
const past = new Date(Date.now() - 864e5).toISOString();
const future = new Date(Date.now() + 3 * 864e5).toISOString();
const a1 = call({ action: 'saveAssessment', token: T, copyTo: [c2.id], assessment: { course_id: c1.id, title: 'Algoritma 1', type: 'Homework', max_score: 100, deadline_at: past, instructions: 'Kerjakan', publish_mode: 'now' } }).assessments;
assert.strictEqual(a1.length, 2, 'copied to second course');
const a2 = call({ action: 'saveAssessment', token: T, assessment: { course_id: c1.id, title: 'Proyek', type: 'Project', max_score: 50, deadline_at: future, assign: { all: false, groups: [g.id] } } }).assessments[0];
const a3 = call({ action: 'saveAssessment', token: T, assessment: { course_id: c1.id, title: 'Draf', type: 'Quiz', publish_mode: 'draft' } }).assessments[0];
const a4 = call({ action: 'saveAssessment', token: T, assessment: { course_id: c1.id, title: 'Nanti', type: 'Quiz', publish_mode: 'schedule', published_at: future } }).assessments[0];

// what each student sees
let SD = call({ action: 'data', token: S });
const seen = SD.assessments.map((a) => a.title).sort();
assert.deepStrictEqual(seen, ['Algoritma 1', 'Proyek']);
const A = call({ action: 'login', username: '0014', password: imp.credentials[2].pin }).token;
assert.deepStrictEqual(call({ action: 'data', token: A }).assessments.map((a) => a.title), ['Algoritma 1'], 'Andi is not in the group');
fail({ action: 'submit', token: A, assessmentId: a2.id, items: [{ url: 'https://x' }] });
fail({ action: 'submit', token: S, assessmentId: a3.id, items: [{ url: 'https://x' }] });

// submit with a link and a file (late)
const file = Buffer.from('hello world').toString('base64');
const sub = call({ action: 'submit', token: S, assessmentId: a1[0].id, items: [{ url: 'https://docs.google.com/x' }], files: [{ name: 'tugas.txt', mime: 'text/plain', data: file }] });
assert.strictEqual(sub.late, true);
assert.strictEqual(sub.items.length, 2);
assert.ok(Object.keys(rt.files).length === 1);

// scores: enter, unpublished invisible to student, publish, visible
call({ action: 'setScores', token: T, scores: [
  { assessment_id: a1[0].id, student_id: budi.id, score: '88,5' }, { assessment_id: a1[0].id, student_id: siti.id, score: 70 },
] });
assert.strictEqual(call({ action: 'data', token: S }).scores.length, 0);
call({ action: 'publishScores', token: T, assessmentId: a1[0].id, publish: true });
SD = call({ action: 'data', token: S });
assert.strictEqual(SD.scores.length, 1);
assert.strictEqual(SD.scores[0].score, 88.5);
// update keeps published, clear removes
call({ action: 'setScores', token: T, scores: [{ assessment_id: a1[0].id, student_id: budi.id, score: 90 }, { assessment_id: a1[0].id, student_id: siti.id, score: '' }] });
D = call({ action: 'data', token: T });
const sc = D.scores.filter((s) => s.assessment_id === a1[0].id);
assert.strictEqual(sc.length, 1);
assert.strictEqual(sc[0].score, 90);
assert.strictEqual(sc[0].published, true);
fail({ action: 'setScores', token: T, scores: [{ assessment_id: a1[0].id, student_id: budi.id, score: 'abc' }] });

// comments
call({ action: 'comment', token: S, assessmentId: a1[0].id, text: 'Pak, sudah saya kirim' });
call({ action: 'comment', token: T, assessmentId: a1[0].id, studentId: budi.id, text: 'Bagus' });
const th = call({ action: 'thread', token: S, assessmentId: a1[0].id });
assert.strictEqual(th.length, 2);
assert.strictEqual(th[1].author_name, 'Teacher');
assert.strictEqual(call({ action: 'thread', token: A, assessmentId: a1[0].id }).length, 0, 'student only sees own thread');

// meetings + attendance with date kept as text
const m = call({ action: 'saveMeeting', token: T, meeting: { course_id: c1.id, date: '2027-07-14', period: '1-2', topic: 'Pengenalan', journal: 'Lancar' }, attendance: [
  { student_id: budi.id, status: 'H' }, { student_id: siti.id, status: 'S' }, { student_id: andi.id, status: 'A' },
] });
assert.strictEqual(m.meeting.date, '2027-07-14');
assert.strictEqual(m.attendance.length, 3);
call({ action: 'saveMeeting', token: T, meeting: { id: m.meeting.id, course_id: c1.id, date: '2027-07-14', topic: 'Pengenalan 2' }, attendance: [{ student_id: budi.id, status: 'T' }] });
D = call({ action: 'data', token: T });
assert.strictEqual(D.attendance.length, 1);
assert.strictEqual(D.meetings[0].topic, 'Pengenalan 2');
assert.strictEqual(call({ action: 'data', token: S }).attendance[0].status, 'T');

// formulas are stored as text
call({ action: 'savePost', token: T, post: { course_id: c1.id, text: '=HYPERLINK("x")' } });
D = call({ action: 'data', token: T });
assert.strictEqual(D.posts[0].text, '=HYPERLINK("x")');

// weights, topics, delete cascade
call({ action: 'saveWeights', token: T, courseId: c1.id, weights: { Homework: 40, Project: 60 } });
call({ action: 'saveTopic', token: T, topic: { course_id: c1.id, title: 'Bab 1', date: '2027-07-14', resources: [{ type: 'link', name: 'Slide', url: 'https://x' }] } });
call({ action: 'deleteAssessment', token: T, id: a1[0].id });
D = call({ action: 'data', token: T });
assert.strictEqual(D.courses.find((c) => c.id === c1.id).weights.Project, 60);
assert.strictEqual(D.scores.length, 0);
assert.strictEqual(D.submissions.length, 0);
assert.strictEqual(D.topics[0].date, '2027-07-14');

// PIN reset and password change
const np = call({ action: 'resetPin', token: T, ids: [budi.id] }).credentials[0].pin;
fail({ action: 'login', username: '0012', password: imp.credentials[0].pin });
call({ action: 'login', username: '0012', password: np });
fail({ action: 'changePassword', token: T, old: 'x', password: 'abcdefg' });
call({ action: 'changePassword', token: T, old: 'ganti-password-ini', password: 'rahasia123' });
call({ action: 'login', username: 'guru', password: 'rahasia123' });

console.log('backend: all checks passed');

// ---------- v2: email accounts, owner/admin, teacher approval, class codes, reset ----------
{
  const OWNER = 'afta.jadid18@gmail.com';
  // schema migrates by itself when the version property is old
  rt.props.SCHEMA_VERSION = '1';
  const own = call({ action: 'register', name: 'Muhammad Afta Jadid', email: ' Afta.Jadid18@Gmail.com ', password: 'owner123' });
  assert.strictEqual(own.user.role, 'teacher'); assert.strictEqual(own.user.admin, true); assert.strictEqual(own.user.owner, true);
  assert.ok(rt.sheets.Users.data[0].includes('email'), 'Users sheet migrated with email column');
  fail({ action: 'register', name: 'X', email: OWNER, password: 'abcdef' });
  fail({ action: 'register', name: 'X', email: 'bad-email', password: 'abcdef' });
  fail({ action: 'register', name: 'X', email: 'x@y.com', password: '123' });
  const O = call({ action: 'login', username: OWNER.toUpperCase(), password: 'owner123' }).token;

  // student self-registers, joins with a class code
  const st = call({ action: 'register', name: 'Rafa Student', email: 'rafa@mail.com', password: 'siswa123', role: 'student', class: '10 A' });
  assert.strictEqual(st.user.role, 'student');
  const cOwn = call({ action: 'saveCourse', token: O, course: { subject: 'Informatika', classes: '7 A', grade: '7' } });
  assert.ok(/^[A-Z2-9]{6}$/.test(cOwn.code), 'new course gets a class code');
  fail({ action: 'joinCourse', token: st.token, code: 'ZZZZZZ' });
  assert.strictEqual(call({ action: 'joinCourse', token: st.token, code: cOwn.code.toLowerCase() }).courseId, cOwn.id);
  call({ action: 'joinCourse', token: st.token, code: cOwn.code });
  assert.strictEqual(call({ action: 'data', token: O }).enrollments.filter((e) => e.course_id === cOwn.id).length, 1, 'joining twice does not duplicate');
  fail({ action: 'adminUsers', token: st.token });

  // teacher registration needs approval
  const pend = call({ action: 'register', name: 'Bu Sari', email: 'sari@school.id', password: 'guru1234', role: 'teacher' });
  assert.strictEqual(pend.pending, true);
  assert.ok(rt.mails.some((m) => m.to === OWNER && /Bu Sari/.test(m.body)), 'owner notified by email');
  assert.ok(/menunggu persetujuan/.test(fail({ action: 'login', username: 'sari@school.id', password: 'guru1234' })));
  const users = call({ action: 'adminUsers', token: O });
  const sari = users.find((u) => u.email === 'sari@school.id');
  assert.strictEqual(sari.status, 'pending');
  assert.ok(!('pass_hash' in sari));
  call({ action: 'adminUpdateUser', token: O, id: sari.id, approve: true });
  const S2 = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' });
  assert.strictEqual(S2.user.role, 'teacher'); assert.strictEqual(S2.user.admin, false);
  fail({ action: 'adminUsers', token: S2.token });
  // owner cannot be demoted by another admin
  call({ action: 'adminUpdateUser', token: O, id: sari.id, admin: true });
  const S3 = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' }).token;
  const ownerId = users.find((u) => u.owner).id;
  fail({ action: 'adminUpdateUser', token: S3, id: ownerId, admin: false });
  // reject flow
  const rj = call({ action: 'register', name: 'Fake', email: 'fake@x.com', password: 'abcdef', role: 'teacher' });
  const fake = call({ action: 'adminUsers', token: O }).find((u) => u.email === 'fake@x.com');
  call({ action: 'adminUpdateUser', token: O, id: fake.id, reject: true });
  assert.ok(/tidak disetujui/.test(fail({ action: 'login', username: 'fake@x.com', password: 'abcdef' })));
  // deactivate student blocks login and existing token
  const rafa = call({ action: 'adminUsers', token: O }).find((u) => u.email === 'rafa@mail.com');
  call({ action: 'adminUpdateUser', token: O, id: rafa.id, active: false });
  fail({ action: 'data', token: st.token });
  call({ action: 'adminUpdateUser', token: O, id: rafa.id, active: true });
  // forgot + reset password by email code
  call({ action: 'forgotPassword', email: 'rafa@mail.com' });
  call({ action: 'forgotPassword', email: 'nobody@mail.com' }); // no error, no mail
  const mail = rt.mails.filter((m) => m.to === 'rafa@mail.com').pop();
  const code = mail.body.match(/(\d{6})/)[1];
  fail({ action: 'resetPassword', email: 'rafa@mail.com', code: '000000', password: 'baru123' });
  call({ action: 'resetPassword', email: 'rafa@mail.com', code, password: 'baru123' });
  fail({ action: 'resetPassword', email: 'rafa@mail.com', code, password: 'lagi123' });
  call({ action: 'login', username: 'rafa@mail.com', password: 'baru123' });
  // admin reset gives a temporary password
  const tmp = call({ action: 'adminResetPassword', token: O, id: rafa.id }).password;
  call({ action: 'login', username: 'rafa@mail.com', password: tmp });
  // regenerate code
  const nc = call({ action: 'courseCode', token: O, courseId: cOwn.id });
  assert.notStrictEqual(nc.code, cOwn.code);
  console.log('backend v2: all checks passed');
}

// ---------- v3: timetable + calendar ----------
{
  const O = call({ action: 'login', username: 'afta.jadid18@gmail.com', password: 'owner123' }).token;
  const sariU = call({ action: 'adminUsers', token: O }).find((u) => u.email === 'sari@school.id');
  call({ action: 'adminUpdateUser', token: O, id: sariU.id, admin: false });
  const Sari = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' }).token;
  rt.props.SCHEMA_VERSION = '2';
  const D0 = call({ action: 'data', token: O });
  assert.ok(Array.isArray(D0.timetable) && Array.isArray(D0.calendar), 'v3 tables migrated');
  const cid = D0.courses[0].id;
  const slot = call({ action: 'saveSlot', token: O, slot: { course_id: cid, day: 1, period: '1-2', start: '07:30', end: '08:50', room: 'Lab Komputer' } });
  assert.strictEqual(slot.start, '07:30', 'time kept as text');
  fail({ action: 'saveSlot', token: O, slot: { course_id: cid, day: 9 } });
  const other = call({ action: 'saveCourse', token: Sari, course: { subject: 'Kimia', classes: '8 B' } });
  fail({ action: 'saveSlot', token: O, slot: { course_id: other.id, day: 2 } });
  assert.strictEqual(call({ action: 'data', token: Sari }).timetable.length, 0, 'teachers only get their own slots');
  fail({ action: 'saveEvent', token: Sari, event: { title: 'x', start: '2027-01-01' } });
  const seeded = call({ action: 'seedCalendar', token: O, year: 2027 });
  assert.strictEqual(seeded.filter((e) => e.template).length, 13);
  assert.strictEqual(seeded[0].start, '2027-07-13', 'calendar date kept as text');
  const ev = call({ action: 'saveEvent', token: O, event: { title: 'Rapat guru', start: '2027-07-10', type: 'event' } });
  assert.strictEqual(ev.end, '2027-07-10');
  assert.strictEqual(call({ action: 'data', token: Sari }).calendar.length, 14, 'everyone reads the calendar');
  call({ action: 'deleteEvent', token: O, templates: true });
  assert.strictEqual(call({ action: 'data', token: O }).calendar.length, 1, 'templates removed, real event kept');
  call({ action: 'deleteSlot', token: O, id: slot.id });
  console.log('backend v3: all checks passed');
}
