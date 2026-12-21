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

// ---------- v4: academics + cards ----------
{
  const O = call({ action: 'login', username: 'afta.jadid18@gmail.com', password: 'owner123' }).token;
  const Sari = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' }).token;
  rt.props.SCHEMA_VERSION = '3';
  let D = call({ action: 'data', token: O });
  assert.ok(Array.isArray(D.lessonPlans) && Array.isArray(D.cards), 'v4 tables migrated');
  const c = D.courses.find((x) => x.classes === '7 A');
  const rafa = call({ action: 'adminUsers', token: O }).find((u) => u.email === 'rafa@mail.com');
  // lesson plan
  const pdf = { name: 'rpp.pdf', mime: 'application/pdf', data: Buffer.from('%PDF-1.4').toString('base64') };
  fail({ action: 'saveLessonPlan', token: O, plan: { course_id: c.id, title: 'Algoritma', date: '2027-07-20' } }); // PDF required
  fail({ action: 'saveLessonPlan', token: O, plan: { course_id: c.id, title: 'Algoritma', date: '2027-07-20' }, file: { name: 'a.png', mime: 'image/png', data: 'eA==' } });
  const lp = call({ action: 'saveLessonPlan', token: O, plan: { course_id: c.id, title: 'Algoritma', subtopic: 'Flowchart', date: '2027-07-20' }, file: pdf });
  assert.ok(lp.file && lp.file.id && lp.subtopic === 'Flowchart');
  const lp2 = call({ action: 'saveLessonPlan', token: O, plan: { id: lp.id, course_id: c.id, title: 'Algoritma 2', date: '2027-07-21' } });
  assert.strictEqual(lp2.file.id, lp.file.id); // file kept on edit
  fail({ action: 'saveLessonPlan', token: Sari, plan: { course_id: c.id, title: 'x' } });
  // term reports: save, student cannot see until published
  const R = call({ action: 'saveTermReports', token: O, courseId: c.id, term: 'Semester 1 2027/2028', rows: [{ student_id: rafa.id, mark: '88,5', grade: 'A', comment: 'Bagus' }] });
  assert.strictEqual(R[0].mark, 88.5);
  const RT = call({ action: 'adminResetPassword', token: O, id: rafa.id }).password;
  const S = call({ action: 'login', username: 'rafa@mail.com', password: RT }).token;
  assert.strictEqual(call({ action: 'data', token: S }).termReports.length, 0);
  call({ action: 'publishTermReports', token: O, courseId: c.id, term: 'Semester 1 2027/2028', publish: true });
  assert.strictEqual(call({ action: 'data', token: S }).termReports[0].comment, 'Bagus');
  call({ action: 'saveTermReports', token: O, courseId: c.id, term: 'Semester 1 2027/2028', rows: [{ student_id: rafa.id, mark: 90, grade: 'A', comment: 'Sangat baik' }] });
  assert.strictEqual(call({ action: 'data', token: O }).termReports.filter((r) => r.course_id === c.id).length, 1, 'report updated, not duplicated');
  // club
  const club = call({ action: 'saveCourse', token: O, course: { subject: 'Robotics Club', classes: '', kind: 'club' } });
  assert.strictEqual(club.kind, 'club');
  // diploma
  fail({ action: 'saveDiplomaReq', token: Sari, req: { title: 'x' } });
  const req = call({ action: 'saveDiplomaReq', token: O, req: { title: 'Jam pelayanan masyarakat', category: 'Service', target: 40, unit: 'jam' } });
  fail({ action: 'saveDiplomaRecord', token: Sari, record: { req_id: req.id, student_id: rafa.id, value: 5 } });
  call({ action: 'saveDiplomaRecord', token: O, record: { req_id: req.id, student_id: rafa.id, value: 12, evidence: 'https://x' } });
  call({ action: 'saveDiplomaRecord', token: O, record: { req_id: req.id, student_id: rafa.id, value: 20 } });
  const SD = call({ action: 'data', token: S });
  assert.strictEqual(SD.diplomaRecords.length, 1); assert.strictEqual(SD.diplomaRecords[0].value, 20);
  // cards
  fail({ action: 'giveCards', token: Sari, studentIds: [rafa.id], card: { type: 'green' } });
  const cards = call({ action: 'giveCards', token: O, studentIds: [rafa.id], card: { type: 'red', category: 'Terlambat', points: -2, note: 'Masuk 15 menit setelah bel' } });
  assert.strictEqual(cards[0].points, 2, 'points stored positive, type decides sign');
  call({ action: 'giveCards', token: O, studentIds: [rafa.id], card: { type: 'green', category: 'Membantu teman', points: 3 } });
  const myCards = call({ action: 'data', token: S }).cards;
  assert.strictEqual(myCards.length, 2); assert.strictEqual(myCards[0].by_name, 'Muhammad Afta Jadid');
  fail({ action: 'deleteCard', token: Sari, id: cards[0].id });
  call({ action: 'deleteCard', token: O, id: cards[0].id });
  // active term
  fail({ action: 'setActiveTerm', token: Sari, term: 'x' });
  call({ action: 'setActiveTerm', token: O, term: 'Semester 1 - 2027/2028' });
  assert.strictEqual(call({ action: 'data', token: S }).activeTerm, 'Semester 1 - 2027/2028');
  console.log('backend v4: all checks passed');
}

// ---------- v5: chat ----------
{
  rt.props.SCHEMA_VERSION = '4';
  const O = call({ action: 'login', username: 'afta.jadid18@gmail.com', password: 'owner123' }).token;
  const Sari = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' }).token;
  const users = call({ action: 'adminUsers', token: O });
  const rafa = users.find((u) => u.email === 'rafa@mail.com');
  const pw = call({ action: 'adminResetPassword', token: O, id: rafa.id }).password;
  const S = call({ action: 'login', username: 'rafa@mail.com', password: pw }).token;
  // another student in same course
  const D = call({ action: 'data', token: O });
  const c = D.courses.find((x) => x.classes === '7 A');
  const st2 = call({ action: 'register', name: 'Nina', email: 'nina@mail.com', password: 'nina123' });
  call({ action: 'joinCourse', token: st2.token, code: c.code });
  const nina = st2.user;
  // course chat exists for members only
  const L = call({ action: 'chatList', token: S });
  const cc = L.chats.find((x) => x.id === 'course_' + c.id);
  assert.ok(cc, 'student sees course group chat');
  assert.ok(!call({ action: 'chatList', token: Sari }).chats.some((x) => x.id === cc.id), 'non-member teacher does not see it');
  // contacts: student can DM teacher, not other student by default
  assert.ok(L.contacts.some((u) => u.role === 'teacher'));
  assert.ok(!L.contacts.some((u) => u.id === nina.id), 'student-to-student DM off by default');
  fail({ action: 'chatSend', token: S, toUserId: nina.id, text: 'hai' });
  call({ action: 'setChatPolicy', token: O, allow: true });
  assert.ok(call({ action: 'chatList', token: S }).contacts.some((u) => u.id === nina.id));
  call({ action: 'setChatPolicy', token: O, allow: false });
  // DM student -> teacher (owner), reply, react, edit, delete, read receipts
  const ownerId = users.find((u) => u.owner).id;
  const m1 = call({ action: 'chatSend', token: S, toUserId: ownerId, text: 'Pak, izin bertanya @Muhammad' });
  const dmId = m1.chatId;
  assert.strictEqual(call({ action: 'chatSend', token: S, toUserId: ownerId, text: 'lagi' }).chatId, dmId, 'same DM reused');
  assert.strictEqual(call({ action: 'chatUnread', token: O }).unread, 2);
  const open = call({ action: 'chatOpen', token: O, chatId: dmId });
  assert.strictEqual(open.messages.length, 2);
  assert.strictEqual(call({ action: 'chatUnread', token: O }).unread, 0, 'opening marks read');
  assert.ok(call({ action: 'chatOpen', token: S, chatId: dmId }).reads[ownerId], 'sender sees read receipt');
  const rep = call({ action: 'chatSend', token: O, chatId: dmId, text: 'Silakan', replyTo: m1.message.id });
  assert.strictEqual(rep.message.reply_to, m1.message.id);
  let r = call({ action: 'chatReact', token: S, id: rep.message.id, emoji: '👍' });
  assert.deepStrictEqual(r.reactions['👍'], [rafa.id]);
  r = call({ action: 'chatReact', token: S, id: rep.message.id, emoji: '👍' });
  assert.ok(!r.reactions['👍'], 'reaction toggles off');
  fail({ action: 'chatEdit', token: O, id: m1.message.id, text: 'x' });
  assert.ok(call({ action: 'chatEdit', token: S, id: m1.message.id, text: 'Pak, izin bertanya' }).edited_at);
  fail({ action: 'chatOpen', token: st2.token, chatId: dmId });
  const del = call({ action: 'chatDelete', token: S, id: m1.message.id });
  assert.strictEqual(del.deleted, true); assert.strictEqual(del.text, '');
  // since: incremental
  const since = new Date(Date.now() - 1000).toISOString();
  call({ action: 'chatSend', token: O, chatId: dmId, text: 'Pesan baru' });
  assert.ok(call({ action: 'chatOpen', token: S, chatId: dmId, since }).messages.some((m) => m.text === 'Pesan baru'));
  // file in chat
  const f = call({ action: 'chatSend', token: S, chatId: dmId, file: { name: 'foto.png', mime: 'image/png', data: Buffer.from('png').toString('base64') } });
  assert.strictEqual(f.message.file.kind, 'image');
  // course chat announcement mode + moderation + pin
  call({ action: 'chatSend', token: S, chatId: cc.id, text: 'Halo semua' });
  fail({ action: 'chatSettings', token: S, chatId: cc.id, onlyAdmins: true });
  call({ action: 'chatSettings', token: O, chatId: cc.id, onlyAdmins: true });
  fail({ action: 'chatSend', token: S, chatId: cc.id, text: 'boleh?' });
  const ann = call({ action: 'chatSend', token: O, chatId: cc.id, text: 'Pengumuman' });
  fail({ action: 'chatPin', token: S, id: ann.message.id, pin: true });
  call({ action: 'chatPin', token: O, id: ann.message.id, pin: true });
  assert.strictEqual(call({ action: 'chatOpen', token: S, chatId: cc.id }).pinned.length, 1);
  const studentMsg = call({ action: 'chatOpen', token: O, chatId: cc.id }).messages.find((m) => m.text === 'Halo semua');
  call({ action: 'chatDelete', token: O, id: studentMsg.id }); // teacher moderates
  // groups
  fail({ action: 'chatCreateGroup', token: S, title: 'x', members: [ownerId] });
  const g = call({ action: 'chatCreateGroup', token: O, title: 'Tim Robotik', members: [rafa.id, nina.id] });
  assert.strictEqual(g.members.length, 3);
  call({ action: 'chatSend', token: st2.token, chatId: g.id, text: 'Siap' });
  call({ action: 'chatLeave', token: st2.token, chatId: g.id });
  fail({ action: 'chatOpen', token: st2.token, chatId: g.id });
  console.log('backend v5 (chat): all checks passed');
}

// ---------------------------------------------------------------- v6
{
  const O = call({ action: 'login', username: 'afta.jadid18@gmail.com', password: 'owner123' }).token;
  const Sari = call({ action: 'login', username: 'sari@school.id', password: 'guru1234' }).token;
  rt.props.SCHEMA_VERSION = '5';
  // school name: public info + admin only
  assert.strictEqual(rt.post({ action: 'info' }).data.school, '');
  fail({ action: 'setSchool', token: Sari, name: 'X' });
  call({ action: 'setSchool', token: O, name: 'Sekolah Indonesia Kuala Lumpur' });
  assert.strictEqual(rt.post({ action: 'info' }).data.school, 'Sekolah Indonesia Kuala Lumpur');
  assert.strictEqual(call({ action: 'data', token: O }).school, 'Sekolah Indonesia Kuala Lumpur');
  // photos
  const users = call({ action: 'adminUsers', token: O });
  const rafa = users.find((u) => u.email === 'rafa@mail.com');
  const img = { name: 'p.jpg', mime: 'image/jpeg', data: Buffer.from('jpg').toString('base64') };
  const RT = call({ action: 'adminResetPassword', token: O, id: rafa.id }).password;
  const S = call({ action: 'login', username: 'rafa@mail.com', password: RT }).token;
  fail({ action: 'setPhoto', token: S, file: img }); // students cannot upload
  const ph = call({ action: 'setPhoto', token: Sari, userId: rafa.id, file: img });
  assert.ok(ph.photo);
  assert.strictEqual(call({ action: 'data', token: S }).me.photo, ph.photo);
  fail({ action: 'setPhoto', token: Sari, userId: users.find((u) => u.email === 'afta.jadid18@gmail.com').id, file: img });
  fail({ action: 'setPhoto', token: Sari, file: { name: 'x.pdf', mime: 'application/pdf', data: 'eA==' } });
  assert.ok(call({ action: 'setPhoto', token: Sari, file: img }).photo);
  assert.strictEqual(call({ action: 'setPhoto', token: Sari, userId: rafa.id }).photo, '');
  // admin courses: archive, delete with cascade
  fail({ action: 'adminCourses', token: Sari });
  const ac = call({ action: 'adminCourses', token: O });
  const c = ac.find((x) => x.classes === '7 A');
  assert.ok(c.teacher_name && c.students >= 1);
  call({ action: 'adminArchiveCourse', token: O, id: c.id, archived: true });
  assert.strictEqual(call({ action: 'adminCourses', token: O }).find((x) => x.id === c.id).archived, true);
  call({ action: 'adminArchiveCourse', token: O, id: c.id, archived: false });
  call({ action: 'chatSend', token: O, chatId: 'course_' + c.id, text: 'x' });
  const others = Object.fromEntries(call({ action: 'adminCourses', token: O }).filter((x) => x.id !== c.id).map((x) => [x.id, x.students]));
  call({ action: 'adminDeleteCourse', token: O, id: c.id });
  const after = call({ action: 'adminCourses', token: O });
  assert.strictEqual(after.length, Object.keys(others).length);
  after.forEach((x) => assert.strictEqual(x.students, others[x.id], 'other courses keep their enrollments'));
  const D = call({ action: 'data', token: O });
  assert.ok(!D.courses.some((x) => x.id === c.id));
  assert.ok(!D.enrollments.some((e) => e.course_id === c.id) && !D.assessments.some((a) => a.course_id === c.id) && !D.lessonPlans.some((p) => p.course_id === c.id));
  // delete student account
  const sCount = call({ action: 'adminUsers', token: O }).length;
  call({ action: 'adminDeleteUser', token: O, id: rafa.id });
  assert.strictEqual(call({ action: 'adminUsers', token: O }).length, sCount - 1);
  fail({ action: 'login', username: 'rafa@mail.com', password: RT });
  fail({ action: 'adminDeleteUser', token: O, id: users.find((u) => u.email === 'afta.jadid18@gmail.com').id });
  console.log('backend v6: all checks passed');
}
