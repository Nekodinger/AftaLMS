/**
 * AftaLMS backend (Google Apps Script + Google Sheets + Google Drive)
 *
 * Deploy: Extensions > Apps Script in a new Google Sheet, paste this file,
 * run setup() once, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Put the /exec URL in public/js/config.js.
 *
 * All requests are POST with Content-Type text/plain and a JSON body:
 *   { action: "login", username, password }
 *   { action: "...", token, ...params }
 */

var TABLES = {
  Users: ['id', 'role', 'username', 'email', 'name', 'nis', 'class', 'pass_hash', 'salt', 'active', 'status', 'admin', 'photo', 'created_at'],
  Courses: ['id', 'teacher_id', 'subject', 'classes', 'grade', 'term', 'kkm', 'lessons_per_week', 'weights', 'archived', 'code', 'kind', 'created_at'],
  Enrollments: ['id', 'course_id', 'student_id', 'created_at'],
  Groups: ['id', 'course_id', 'name', 'members'],
  Posts: ['id', 'course_id', 'author_id', 'text', 'links', 'created_at'],
  Topics: ['id', 'course_id', 'title', 'date', 'description', 'resources', 'published', 'created_at'],
  Assessments: ['id', 'course_id', 'title', 'type', 'max_score', 'topic_id', 'instructions', 'resources', 'assign', 'publish_mode', 'published_at', 'deadline_at', 'require_submit', 'created_at'],
  Submissions: ['id', 'assessment_id', 'student_id', 'items', 'submitted_at', 'late', 'status'],
  Scores: ['id', 'assessment_id', 'student_id', 'score', 'published', 'graded_at'],
  Comments: ['id', 'assessment_id', 'student_id', 'author_id', 'text', 'file', 'created_at'],
  Meetings: ['id', 'course_id', 'date', 'period', 'topic', 'journal', 'created_at'],
  Attendance: ['id', 'meeting_id', 'student_id', 'status', 'note'],
  Activity: ['id', 'course_id', 'text', 'created_at'],
  Timetable: ['id', 'course_id', 'day', 'period', 'start', 'end', 'room', 'group', 'created_at'],
  Calendar: ['id', 'title', 'start', 'end', 'type', 'note', 'template', 'created_at'],
  LessonPlans: ['id', 'course_id', 'title', 'subtopic', 'file', 'date', 'week', 'duration', 'objectives', 'coverage', 'activities', 'assessment', 'resources', 'differentiation', 'reflection', 'status', 'created_at'],
  TermReports: ['id', 'course_id', 'term', 'student_id', 'mark', 'grade', 'comment', 'published', 'updated_at'],
  DiplomaReqs: ['id', 'title', 'category', 'description', 'target', 'unit', 'created_at'],
  DiplomaRecords: ['id', 'req_id', 'student_id', 'value', 'evidence', 'note', 'updated_by', 'updated_at'],
  Cards: ['id', 'student_id', 'type', 'category', 'points', 'note', 'course_id', 'by_id', 'date', 'created_at'],
  Chats: ['id', 'type', 'title', 'course_id', 'members', 'admins', 'only_admins', 'created_by', 'last_at', 'created_at'],
  Messages: ['id', 'chat_id', 'sender_id', 'text', 'file', 'reply_to', 'edited_at', 'deleted', 'pinned', 'reactions', 'updated_at', 'created_at'],
  ChatReads: ['id', 'chat_id', 'user_id', 'last_read_at']
};
var JSON_COLS = { weights: 1, links: 1, resources: 1, assign: 1, items: 1, file: 1, members: 1, activities: 1, admins: 1, reactions: 1 };
var TOKEN_DAYS = 14;
var OWNER_EMAIL = 'afta.jadid18@gmail.com'; // owner: admin + teacher, approves new teachers
var SCHEMA_VERSION = '7';
var MAX_FILE_BYTES = 10 * 1024 * 1024;

/* ------------------------------------------------------------------ setup */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = TABLES[name];
    var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    head.forEach(function (h) { if (cur.indexOf(h) < 0) cur.push(h); });
    sh.getRange(1, 1, 1, cur.length).setValues([cur]);
    sh.setFrozenRows(1);
  });
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('FOLDER_ID')) {
    var folder = DriveApp.createFolder('AftaLMS Files');
    props.setProperty('FOLDER_ID', folder.getId());
  }
  props.setProperty('SCHEMA_VERSION', SCHEMA_VERSION);
  return 'OK';
}

/** Optional: create (or reset) a username/password teacher account from the editor.
 *  Normally the owner registers on the website with OWNER_EMAIL instead. */
function createTeacher() {
  setup();
  var username = 'guru';
  var password = 'ganti-password-ini';
  var users = rows('Users');
  var t = users.filter(function (u) { return u.role === 'teacher' && u.username === username; })[0];
  var salt = Utilities.getUuid();
  if (t) {
    update('Users', t.id, { pass_hash: hashPw(password, salt), salt: salt, active: true });
  } else {
    insert('Users', { role: 'teacher', username: username, name: 'Teacher', pass_hash: hashPw(password, salt), salt: salt, active: true });
  }
  return 'Teacher account: ' + username;
}

/* -------------------------------------------------------------- transport */

function doGet() {
  return out({ ok: true, app: 'AftaLMS', time: new Date().toISOString() });
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out({ ok: false, error: 'Bad JSON' }); }
  try {
    var res = route(body);
    return out({ ok: true, data: res });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------------------------------------------------------- storage */

var CACHE = {};

function sheet(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' missing. Run setup().');
  return sh;
}

function headers(name) {
  var sh = sheet(name);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
}

function decode(col, v) {
  if (JSON_COLS[col]) { if (v === '' || v == null) return null; try { return JSON.parse(v); } catch (e) { return null; } }
  if (v instanceof Date) return v.toISOString();
  if (v === 'TRUE') return true;
  if (v === 'FALSE') return false;
  return v;
}

function encode(col, v) {
  if (JSON_COLS[col]) v = v == null ? '' : JSON.stringify(v);
  if (v == null) return '';
  // Keep text as text: stop Sheets turning "2026-12-21" into a date, "0123" into 123,
  // or "=..." into a formula. The leading apostrophe is not part of the stored value.
  if (typeof v === 'string' && v !== '' && (/^[=+\-@']/.test(v) || /^[\d\s.,:\/TZ+\-]+$/.test(v) || /^(true|false)$/i.test(v))) return "'" + v;
  return v;
}

function rows(name) {
  if (CACHE[name]) return CACHE[name];
  var sh = sheet(name);
  var n = sh.getLastRow();
  var head = headers(name);
  var list = [];
  if (n > 1) {
    var vals = sh.getRange(2, 1, n - 1, head.length).getValues();
    vals.forEach(function (r, i) {
      if (r[0] === '' || r[0] == null) return;
      var o = { _row: i + 2 };
      head.forEach(function (h, k) { o[h] = decode(h, r[k]); });
      list.push(o);
    });
  }
  CACHE[name] = list;
  return list;
}

function clean(o) {
  var c = {};
  Object.keys(o).forEach(function (k) { if (k !== '_row' && k !== 'pass_hash' && k !== 'salt') c[k] = o[k]; });
  return c;
}

function newId() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function now() { return new Date().toISOString(); }

function insert(name, obj) {
  var head = headers(name);
  if (!obj.id) obj.id = newId();
  if (head.indexOf('created_at') >= 0 && !obj.created_at) obj.created_at = now();
  var sh = sheet(name);
  sh.appendRow(head.map(function (h) { return encode(h, obj[h]); }));
  delete CACHE[name];
  return obj;
}

function insertMany(name, list) {
  if (!list.length) return list;
  var head = headers(name);
  var sh = sheet(name);
  var vals = list.map(function (obj) {
    if (!obj.id) obj.id = newId();
    if (head.indexOf('created_at') >= 0 && !obj.created_at) obj.created_at = now();
    return head.map(function (h) { return encode(h, obj[h]); });
  });
  sh.getRange(sh.getLastRow() + 1, 1, vals.length, head.length).setValues(vals);
  delete CACHE[name];
  return list;
}

function find(name, id) {
  return rows(name).filter(function (r) { return r.id === id; })[0] || null;
}

function update(name, id, patch) {
  var cur = find(name, id);
  if (!cur) throw new Error('Not found: ' + name + ' ' + id);
  var head = headers(name);
  var next = {};
  head.forEach(function (h) { next[h] = (h in patch) ? patch[h] : cur[h]; });
  next.id = cur.id;
  sheet(name).getRange(cur._row, 1, 1, head.length).setValues([head.map(function (h) { return encode(h, next[h]); })]);
  delete CACHE[name];
  return next;
}

function updateMany(name, patches) {
  // patches: [{id, patch}] - one write per contiguous region is overkill; write row by row
  if (!patches.length) return;
  var head = headers(name);
  var sh = sheet(name);
  var all = rows(name);
  var byId = {};
  all.forEach(function (r) { byId[r.id] = r; });
  var full = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), head.length).getValues();
  patches.forEach(function (p) {
    var cur = byId[p.id];
    if (!cur) return;
    head.forEach(function (h, k) { if (h in p.patch) full[cur._row - 2][k] = encode(h, p.patch[h]); });
  });
  sh.getRange(2, 1, full.length, head.length).setValues(full);
  delete CACHE[name];
}

function remove(name, id) {
  var cur = find(name, id);
  if (!cur) return;
  sheet(name).deleteRow(cur._row);
  delete CACHE[name];
}

function removeWhere(name, fn) {
  var list = rows(name).filter(fn).sort(function (a, b) { return b._row - a._row; });
  var sh = sheet(name);
  list.forEach(function (r) { sh.deleteRow(r._row); });
  delete CACHE[name];
}

/** Delete every row matching fn in one rewrite (fast for many rows). */
function purge(name, fn) {
  var all = rows(name);
  if (!all.some(fn)) return 0;
  var head = headers(name);
  var sh = sheet(name);
  var n = sh.getLastRow() - 1;
  var vals = sh.getRange(2, 1, n, head.length).getValues();
  var keep = vals.filter(function (v, i) { return !fn(all[i]); });
  if (keep.length) sh.getRange(2, 1, keep.length, head.length).setValues(keep);
  sh.deleteRows(2 + keep.length, n - keep.length);
  delete CACHE[name];
  return n - keep.length;
}

function log(courseId, text) {
  insert('Activity', { course_id: courseId, text: text });
}

/* ------------------------------------------------------------------- auth */

function hashPw(pw, salt) {
  var h = salt + '|' + pw;
  for (var i = 0; i < 300; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8));
  }
  return h;
}

function secret() {
  var s = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!s) throw new Error('Run setup() first.');
  return s;
}

function sign(payload) {
  var b = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(b, secret()));
  return b + '.' + sig;
}

function verify(token) {
  if (!token) throw new Error('AUTH');
  var parts = String(token).split('.');
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret()));
  if (sig !== parts[1]) throw new Error('AUTH');
  var p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  if (p.exp < Date.now()) throw new Error('AUTH');
  var u = find('Users', p.uid);
  if (!u || u.active === false || u.status === 'pending' || u.status === 'rejected') throw new Error('AUTH');
  return u;
}

function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function isOwner(u) { return normEmail(u.email) === normEmail(OWNER_EMAIL); }
function isAdmin(u) { return u.admin === true || isOwner(u); }

function publicUser(u) {
  var o = clean(u);
  o.admin = isAdmin(u);
  o.owner = isOwner(u);
  return o;
}

function login(b) {
  var id = String(b.username || b.email || '').trim().toLowerCase();
  var u = rows('Users').filter(function (x) { return String(x.username).toLowerCase() === id || (x.email && normEmail(x.email) === id); })[0];
  if (!u || hashPw(String(b.password || ''), u.salt) !== u.pass_hash) throw new Error('Email/username atau password salah.');
  if (u.status === 'pending') throw new Error('Akun guru Anda menunggu persetujuan admin.');
  if (u.status === 'rejected') throw new Error('Pendaftaran guru Anda tidak disetujui. Hubungi admin.');
  if (u.active === false) throw new Error('Akun ini dinonaktifkan. Hubungi guru atau admin.');
  return { token: sign({ uid: u.id, exp: Date.now() + TOKEN_DAYS * 864e5 }), user: publicUser(u) };
}

function register(b) {
  var email = normEmail(b.email);
  var name = String(b.name || '').trim();
  var pw = String(b.password || '');
  if (!name) throw new Error('Nama wajib diisi.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Format email tidak valid.');
  if (pw.length < 6) throw new Error('Password minimal 6 karakter.');
  var users = rows('Users');
  if (users.some(function (u) { return normEmail(u.email) === email || String(u.username).toLowerCase() === email; })) throw new Error('Email ini sudah terdaftar. Silakan masuk.');
  var salt = Utilities.getUuid();
  var owner = email === normEmail(OWNER_EMAIL);
  var wantsTeacher = owner || b.role === 'teacher';
  var u = insert('Users', {
    role: wantsTeacher ? 'teacher' : 'student', username: email, email: email, name: name, nis: '', 'class': String(b['class'] || '').trim(),
    pass_hash: hashPw(pw, salt), salt: salt, active: true, status: (wantsTeacher && !owner) ? 'pending' : 'active', admin: owner
  });
  if (u.status === 'pending') {
    try { MailApp.sendEmail(OWNER_EMAIL, 'AftaLMS: pendaftaran guru baru', name + ' (' + email + ') mendaftar sebagai guru dan menunggu persetujuan Anda di menu Admin.'); } catch (e) { /* mail quota or scope */ }
    return { pending: true };
  }
  return login({ username: email, password: pw });
}

function forgotPassword(b) {
  var email = normEmail(b.email);
  var u = rows('Users').filter(function (x) { return normEmail(x.email) === email; })[0];
  if (u) {
    var code = String(Math.floor(100000 + Math.random() * 900000));
    CacheService.getScriptCache().put('reset_' + email, hashPw(code, u.salt), 900);
    MailApp.sendEmail(email, 'AftaLMS: kode reset password', 'Kode reset password Anda: ' + code + '\nBerlaku 15 menit. Abaikan email ini jika Anda tidak memintanya.');
  }
  return { sent: true }; // same answer whether or not the email exists
}

function resetPassword(b) {
  var email = normEmail(b.email);
  var u = rows('Users').filter(function (x) { return normEmail(x.email) === email; })[0];
  var cache = CacheService.getScriptCache();
  var saved = cache.get('reset_' + email);
  if (!u || !saved || saved !== hashPw(String(b.code || '').trim(), u.salt)) throw new Error('Kode salah atau sudah kedaluwarsa.');
  if (String(b.password || '').length < 6) throw new Error('Password minimal 6 karakter.');
  var salt = Utilities.getUuid();
  update('Users', u.id, { pass_hash: hashPw(String(b.password), salt), salt: salt });
  cache.remove('reset_' + email);
  return login({ username: email, password: b.password });
}

/* ------------------------------------------------------------------ admin */

var ADMIN = {};
function regAdmin() {
  ADMIN = { adminUsers: adminUsers, adminUpdateUser: adminUpdateUser, adminResetPassword: adminResetPassword,
    adminCourses: adminCourses, adminArchiveCourse: adminArchiveCourse, adminDeleteCourse: adminDeleteCourse,
    adminDeleteUser: adminDeleteUser, setSchool: setSchool };
}

function setSchool(me, b) {
  var n = String(b.name || '').trim().slice(0, 120);
  if (!n) throw new Error('Nama sekolah wajib diisi.');
  PropertiesService.getScriptProperties().setProperty('SCHOOL_NAME', n);
  return { school: n };
}

function adminCourses(me) {
  return schoolCourses().map(function (c) { c.students = c.student_ids.length; return c; });
}

function adminArchiveCourse(me, b) {
  if (!find('Courses', b.id)) throw new Error('Kelas tidak ditemukan.');
  return clean(update('Courses', b.id, { archived: !!b.archived }));
}

/** Permanently delete a course and everything inside it. */
function adminDeleteCourse(me, b) {
  var c = find('Courses', b.id);
  if (!c) throw new Error('Kelas tidak ditemukan.');
  var aids = {}, mids = {}, chat = 'course_' + c.id;
  rows('Assessments').forEach(function (a) { if (a.course_id === c.id) aids[a.id] = 1; });
  rows('Meetings').forEach(function (m) { if (m.course_id === c.id) mids[m.id] = 1; });
  var inC = function (r) { return r.course_id === c.id; };
  purge('Scores', function (r) { return aids[r.assessment_id]; });
  purge('Submissions', function (r) { return aids[r.assessment_id]; });
  purge('Comments', function (r) { return aids[r.assessment_id]; });
  purge('Attendance', function (r) { return mids[r.meeting_id]; });
  ['Assessments', 'Meetings', 'Enrollments', 'Groups', 'Posts', 'Topics', 'Activity', 'Timetable', 'LessonPlans', 'TermReports'].forEach(function (t) { purge(t, inC); });
  purge('Messages', function (r) { return r.chat_id === chat; });
  purge('ChatReads', function (r) { return r.chat_id === chat; });
  purge('Chats', function (r) { return r.id === chat; });
  purge('Cards', function (r) { return r.course_id === c.id; });
  remove('Courses', c.id);
  return { ok: true };
}

/** Permanently delete an account (students, or teachers without courses). */
function adminDeleteUser(me, b) {
  var u = find('Users', b.id);
  if (!u) throw new Error('Akun tidak ditemukan.');
  if (isOwner(u) || u.id === me.id) throw new Error('Akun ini tidak bisa dihapus.');
  if (u.role === 'teacher' && rows('Courses').some(function (c) { return c.teacher_id === u.id; })) throw new Error('Guru ini masih punya kelas. Hapus atau pindahkan kelasnya dulu, atau nonaktifkan akunnya.');
  var mine = function (r) { return r.student_id === u.id; };
  ['Enrollments', 'Submissions', 'Scores', 'Comments', 'Attendance', 'Cards', 'DiplomaRecords', 'TermReports'].forEach(function (t) { purge(t, mine); });
  purge('ChatReads', function (r) { return r.user_id === u.id; });
  rows('Groups').forEach(function (g) { if ((g.members || []).indexOf(u.id) >= 0) update('Groups', g.id, { members: g.members.filter(function (x) { return x !== u.id; }) }); });
  rows('Chats').forEach(function (ch) { if (ch.type !== 'course' && (ch.members || []).indexOf(u.id) >= 0) update('Chats', ch.id, { members: ch.members.filter(function (x) { return x !== u.id; }) }); });
  remove('Users', u.id);
  return { ok: true };
}

/** Profile photo: teachers upload for themselves and for students; admins for anyone. */
function setPhoto(me, b) {
  var u = find('Users', b.userId || me.id);
  if (!u) throw new Error('Akun tidak ditemukan.');
  var ok = isAdmin(me) || (me.role === 'teacher' && (u.id === me.id || u.role === 'student'));
  if (!ok) throw new Error('Foto profil diunggah oleh guru.');
  if (isOwner(u) && me.id !== u.id) throw new Error('Akun pemilik tidak bisa diubah.');
  var photo = '';
  if (b.file) {
    if (!/^image\//.test(b.file.mime || '')) throw new Error('File harus berupa gambar.');
    photo = saveFile('photo-' + u.id + '-' + String(b.file.name || 'img'), b.file.mime, b.file.data).id;
  }
  if (u.photo) { try { DriveApp.getFileById(u.photo).setTrashed(true); } catch (e) { /* ignore */ } }
  return publicUser(update('Users', u.id, { photo: photo }));
}

function adminUsers(me) {
  return rows('Users').map(publicUser);
}

function adminUpdateUser(me, b) {
  var u = find('Users', b.id);
  if (!u) throw new Error('User not found');
  if (isOwner(u) && b.id !== me.id) throw new Error('Akun pemilik tidak bisa diubah.');
  var patch = {};
  if (b.approve) { patch.status = 'active'; patch.role = 'teacher'; patch.active = true; }
  if (b.reject) { patch.status = 'rejected'; }
  if (b.role === 'teacher' || b.role === 'student') { patch.role = b.role; patch.status = 'active'; }
  if ('admin' in b && !isOwner(u)) patch.admin = !!b.admin;
  if ('active' in b && !isOwner(u)) patch.active = !!b.active;
  var n = update('Users', u.id, patch);
  if (b.approve && n.email) { try { MailApp.sendEmail(n.email, 'AftaLMS: akun guru disetujui', 'Halo ' + n.name + ', akun guru Anda sudah disetujui. Silakan masuk ke AftaLMS.'); } catch (e) { /* ignore */ } }
  return publicUser(n);
}

function adminResetPassword(me, b) {
  var u = find('Users', b.id);
  if (!u) throw new Error('User not found');
  if (isOwner(u) && b.id !== me.id) throw new Error('Akun pemilik tidak bisa diubah.');
  var p = 'A' + Math.random().toString(36).slice(2, 8);
  var salt = Utilities.getUuid();
  update('Users', u.id, { pass_hash: hashPw(p, salt), salt: salt });
  return { password: p, user: publicUser(u) };
}

/* ---------------------------------------------------------- class codes */

function newCode() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', c = '';
  for (var i = 0; i < 6; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
  return c;
}

function uniqueCode() {
  var used = {};
  rows('Courses').forEach(function (c) { if (c.code) used[c.code] = 1; });
  var c = newCode();
  while (used[c]) c = newCode();
  return c;
}

/* Class codes are disabled: only admins create courses and place students in them. */

/* ----------------------------------------------------------------- router */

function migrate() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA_VERSION') !== SCHEMA_VERSION) {
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { if (props.getProperty('SCHEMA_VERSION') !== SCHEMA_VERSION) { setup(); CACHE = {}; } } finally { lock.releaseLock(); }
  }
}

function route(b) {
  regAdmin();
  if (b.action === 'ping') return { pong: true };
  if (b.action === 'info') return { school: schoolName() };
  migrate();
  if (b.action === 'login') return login(b);
  if (b.action === 'register' || b.action === 'forgotPassword' || b.action === 'resetPassword') {
    var l = LockService.getScriptLock(); l.waitLock(20000);
    try { return b.action === 'register' ? register(b) : b.action === 'forgotPassword' ? forgotPassword(b) : resetPassword(b); } finally { l.releaseLock(); }
  }
  var me = verify(b.token);
  if (b.action === 'bye') { presenceMark(me, false, true); return { ok: true }; }
  try { presenceMark(me, !!CHAT[b.action], false); } catch (err) { /* presence is best effort */ }
  var lock = null;
  var reads = { me: 1, data: 1, thread: 1, chatList: 1, chatUnread: 1, chatFile: 1 };
  if (!reads[b.action]) { lock = LockService.getScriptLock(); lock.waitLock(20000); }
  try {
    if (b.action === 'me') return publicUser(me);
    if (b.action === 'data') {
      var d = me.role === 'teacher' ? teacherData(me) : studentData(me);
      if (isAdmin(me)) d.admin_users = adminUsers(me); // one round trip instead of two
      return d;
    }
    if (b.action === 'thread') return thread(me, b);
    if (b.action === 'comment') return addComment(me, b);
    if (b.action === 'upload') return upload(me, b);
    if (b.action === 'changePassword') return changePassword(me, b);
    if (CHAT[b.action]) return CHAT[b.action](me, b);
    if (b.action === 'setChatPolicy') { if (!isAdmin(me)) throw new Error('Not allowed'); PropertiesService.getScriptProperties().setProperty('ALLOW_STUDENT_DM', b.allow ? 'true' : 'false'); return { allowStudentDm: !!b.allow }; }
    if (b.action === 'setPhoto') return setPhoto(me, b);
    if (ADMIN[b.action]) {
      if (!isAdmin(me)) throw new Error('Not allowed');
      return ADMIN[b.action](me, b);
    }
    if (me.role === 'student') {
      if (b.action === 'submit') return submit(me, b);
      if (b.action === 'unsubmit') return unsubmit(me, b);
      throw new Error('Not allowed');
    }
    var T = {
      saveCourse: saveCourse, deleteCourse: deleteCourse, saveStudent: saveStudent, importStudents: importStudents,
      resetPin: resetPin, enroll: enroll, unenroll: unenroll, saveGroup: saveGroup, deleteGroup: deleteGroup,
      savePost: savePost, deletePost: deletePost, saveTopic: saveTopic, deleteTopic: deleteTopic,
      saveAssessment: saveAssessment, deleteAssessment: deleteAssessment, setScores: setScores,
      publishScores: publishScores, saveWeights: saveWeights, saveMeeting: saveMeeting, deleteMeeting: deleteMeeting,
      saveSlot: saveSlot, saveSlots: saveSlots, deleteSlot: deleteSlot, importTimetable: importTimetable, saveEvent: saveEvent, deleteEvent: deleteEvent, importCalendar: importCalendar, seedCalendar: seedCalendar,
      saveLessonPlan: saveLessonPlan, deleteLessonPlan: deleteLessonPlan, saveTermReports: saveTermReports, publishTermReports: publishTermReports,
      saveDiplomaReq: saveDiplomaReq, deleteDiplomaReq: deleteDiplomaReq, saveDiplomaRecord: saveDiplomaRecord,
      giveCards: giveCards, deleteCard: deleteCard, setActiveTerm: setActiveTerm
    };
    if (!T[b.action]) throw new Error('Unknown action: ' + b.action);
    return T[b.action](me, b);
  } finally {
    if (lock) lock.releaseLock();
  }
}

/* ------------------------------------------------------------- data dumps */

function ownCourse(me, courseId) {
  var c = find('Courses', courseId);
  if (!c || (c.teacher_id !== me.id && !isAdmin(me))) throw new Error('Course not found');
  return c;
}

function teacherData(me) {
  var courses = rows('Courses').filter(function (c) { return c.teacher_id === me.id; });
  var cids = {};
  courses.forEach(function (c) { cids[c.id] = 1; });
  var inC = function (r) { return cids[r.course_id]; };
  var assessments = rows('Assessments').filter(inC);
  var aids = {};
  assessments.forEach(function (a) { aids[a.id] = 1; });
  var meetings = rows('Meetings').filter(inC);
  var mids = {};
  meetings.forEach(function (m) { mids[m.id] = 1; });
  var comments = rows('Comments').filter(function (c) { return aids[c.assessment_id]; });
  return {
    me: publicUser(me),
    courses: courses.map(clean),
    students: rows('Users').filter(function (u) { return u.role === 'student' && u.status !== 'rejected'; }).map(clean),
    enrollments: rows('Enrollments').filter(inC).map(clean),
    groups: rows('Groups').filter(inC).map(clean),
    posts: rows('Posts').filter(inC).map(clean),
    topics: rows('Topics').filter(inC).map(clean),
    assessments: assessments.map(clean),
    submissions: rows('Submissions').filter(function (s) { return aids[s.assessment_id]; }).map(clean),
    scores: rows('Scores').filter(function (s) { return aids[s.assessment_id]; }).map(clean),
    commentMeta: comments.map(function (c) { return { assessment_id: c.assessment_id, student_id: c.student_id, author_id: c.author_id, created_at: c.created_at }; }),
    meetings: meetings.map(clean),
    attendance: rows('Attendance').filter(function (a) { return mids[a.meeting_id]; }).map(clean),
    activity: rows('Activity').filter(inC).slice(-300).map(clean),
    timetable: rows('Timetable').filter(inC).map(clean),
    calendar: rows('Calendar').map(clean),
    lessonPlans: rows('LessonPlans').filter(inC).map(clean),
    termReports: rows('TermReports').filter(inC).map(clean),
    diplomaReqs: rows('DiplomaReqs').map(clean),
    diplomaRecords: rows('DiplomaRecords').map(clean),
    cards: cardsFor(me, courses).map(clean),
    activeTerm: activeTerm(),
    school: schoolName(),
    teachers: rows('Users').filter(function (u) { return u.role === 'teacher'; }).map(function (u) { return { id: u.id, name: u.name, photo: u.photo || '' }; }),
    school_timetable: isAdmin(me) ? rows('Timetable').map(clean) : undefined,
    all_courses: isAdmin(me) ? schoolCourses() : undefined
  };
}

/** Light list of every course for admins (timetable and course management). */
function schoolCourses() {
  var names = {}, count = {};
  rows('Users').forEach(function (u) { names[u.id] = u.name; });
  rows('Enrollments').forEach(function (e) { (count[e.course_id] = count[e.course_id] || []).push(e.student_id); });
  return rows('Courses').map(function (c) { return { id: c.id, subject: c.subject, classes: c.classes, grade: c.grade, term: c.term, kind: c.kind || 'course', archived: !!c.archived, teacher_id: c.teacher_id, teacher_name: names[c.teacher_id] || '', student_ids: count[c.id] || [] }; });
}

function schoolName() { return PropertiesService.getScriptProperties().getProperty('SCHOOL_NAME') || ''; }

function activeTerm() { return PropertiesService.getScriptProperties().getProperty('ACTIVE_TERM') || ''; }

function myStudentIds(me, courses) {
  var cids = {};
  (courses || rows('Courses').filter(function (c) { return c.teacher_id === me.id; })).forEach(function (c) { cids[c.id] = 1; });
  var ids = {};
  rows('Enrollments').forEach(function (e) { if (cids[e.course_id]) ids[e.student_id] = 1; });
  return ids;
}

function cardsFor(me, courses) {
  if (isAdmin(me)) return rows('Cards');
  var ids = myStudentIds(me, courses);
  return rows('Cards').filter(function (c) { return ids[c.student_id] || c.by_id === me.id; });
}

function isVisible(a) {
  if (a.publish_mode === 'draft') return false;
  if (a.publish_mode === 'schedule' && a.published_at && new Date(a.published_at).getTime() > Date.now()) return false;
  return true;
}

function assignedTo(a, sid, groups) {
  var as = a.assign || { all: true };
  if (as.all) return true;
  if ((as.students || []).indexOf(sid) >= 0) return true;
  return (as.groups || []).some(function (gid) {
    var g = groups.filter(function (x) { return x.id === gid; })[0];
    return g && (g.members || []).indexOf(sid) >= 0;
  });
}

function studentData(me) {
  var cids = {};
  rows('Enrollments').forEach(function (e) { if (e.student_id === me.id) cids[e.course_id] = 1; });
  var courses = rows('Courses').filter(function (c) { return cids[c.id] && !c.archived; });
  var teachers = {};
  rows('Users').forEach(function (u) { if (u.role === 'teacher') teachers[u.id] = u.name; });
  var groups = rows('Groups').filter(function (g) { return cids[g.course_id]; });
  var assessments = rows('Assessments').filter(function (a) {
    return cids[a.course_id] && isVisible(a) && assignedTo(a, me.id, groups);
  });
  var aids = {};
  assessments.forEach(function (a) { aids[a.id] = 1; });
  var meetings = rows('Meetings').filter(function (m) { return cids[m.course_id]; });
  var mids = {};
  meetings.forEach(function (m) { mids[m.id] = 1; });
  return {
    me: publicUser(me),
    courses: courses.map(function (c) { var o = clean(c); o.teacher_name = teachers[c.teacher_id] || ''; delete o.weights; return o; }),
    posts: rows('Posts').filter(function (p) { return cids[p.course_id]; }).map(clean),
    topics: rows('Topics').filter(function (t) { return cids[t.course_id] && t.published !== false; }).map(clean),
    assessments: assessments.map(function (a) { var o = clean(a); delete o.assign; return o; }),
    submissions: rows('Submissions').filter(function (s) { return s.student_id === me.id && aids[s.assessment_id]; }).map(clean),
    scores: rows('Scores').filter(function (s) { return s.student_id === me.id && aids[s.assessment_id] && s.published === true; }).map(clean),
    meetings: meetings.map(function (m) { return { id: m.id, course_id: m.course_id, date: m.date, period: m.period, topic: m.topic }; }),
    attendance: rows('Attendance').filter(function (a) { return a.student_id === me.id && mids[a.meeting_id]; }).map(clean),
    timetable: rows('Timetable').filter(function (t) { return cids[t.course_id]; }).map(clean),
    calendar: rows('Calendar').map(clean),
    termReports: rows('TermReports').filter(function (r) { return r.student_id === me.id && r.published === true; }).map(clean),
    diplomaReqs: rows('DiplomaReqs').map(clean),
    diplomaRecords: rows('DiplomaRecords').filter(function (r) { return r.student_id === me.id; }).map(clean),
    cards: rows('Cards').filter(function (c) { return c.student_id === me.id; }).map(function (c) { var o = clean(c); o.by_name = (find('Users', c.by_id) || {}).name || ''; return o; }),
    activeTerm: activeTerm(),
    school: schoolName(),
    teachers: rows('Users').filter(function (u) { return u.role === 'teacher'; }).map(function (u) { return { id: u.id, name: u.name, photo: u.photo || '' }; })
  };
}

/* -------------------------------------------------------------- courses */

function normCls(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

/** Only admins create courses and choose the teacher; a teacher may edit the settings of an assigned course. */
function saveCourse(me, b) {
  var c = b.course || {};
  var admin = isAdmin(me);
  var data = {
    subject: String(c.subject || '').trim(), classes: String(c.classes || '').trim(), grade: c.grade || '',
    term: c.term || '', kkm: Number(c.kkm) || 75, lessons_per_week: Number(c.lessons_per_week) || 0
  };
  if (admin) data.kind = c.kind === 'club' ? 'club' : 'course';
  if (!data.subject || (!data.classes && c.kind !== 'club')) throw new Error('Mata pelajaran dan kelas wajib diisi.');
  var tid = c.teacher_id;
  if (admin && tid) {
    var tu = find('Users', tid);
    if (!tu || tu.role !== 'teacher') throw new Error('Guru tidak ditemukan.');
    data.teacher_id = tid;
  }
  var out;
  if (c.id) { ownCourse(me, c.id); out = update('Courses', c.id, data); }
  else {
    if (!admin) throw new Error('Hanya admin yang bisa membuat kelas.');
    if (!data.teacher_id) data.teacher_id = me.id;
    data.archived = false; data.weights = {}; data.code = '';
    out = insert('Courses', data);
  }
  if (admin && b.enrollClass && data.classes) {
    var want = data.classes.split(/[,;]/).map(normCls).filter(String);
    var ids = rows('Users').filter(function (u) { return u.role === 'student' && u.active !== false && want.indexOf(normCls(u['class'])) >= 0; }).map(function (u) { return u.id; });
    enroll(me, { courseId: out.id, studentIds: ids });
  }
  return clean(out);
}

function deleteCourse(me, b) {
  if (!isAdmin(me)) throw new Error('Hanya admin yang bisa mengarsipkan kelas.');
  ownCourse(me, b.id);
  return clean(update('Courses', b.id, { archived: !!b.archived }));
}

/* ------------------------------------------------------------- students */

function slug(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 24);
}

function pin() { return String(Math.floor(100000 + Math.random() * 900000)); }

function uniqueUsername(base, taken) {
  var u = base || 'siswa';
  var i = 2;
  while (taken[u]) { u = base + i; i++; }
  taken[u] = 1;
  return u;
}

function saveStudent(me, b) {
  var s = b.student || {};
  var name = String(s.name || '').trim();
  if (!name) throw new Error('Name is required.');
  if (s.id) {
    var cur = find('Users', s.id);
    if (!cur || cur.role !== 'student') throw new Error('Student not found');
    return { student: clean(update('Users', s.id, { name: name, nis: s.nis || '', 'class': s['class'] || '', active: s.active !== false })) };
  }
  var taken = {};
  rows('Users').forEach(function (u) { taken[String(u.username).toLowerCase()] = 1; });
  var p = pin(), salt = Utilities.getUuid();
  var u = insert('Users', {
    role: 'student', username: uniqueUsername(slug(s.username || s.nis || name), taken), name: name, nis: s.nis || '',
    'class': s['class'] || '', pass_hash: hashPw(p, salt), salt: salt, active: true
  });
  if (b.courseId) { ownCourse(me, b.courseId); insert('Enrollments', { course_id: b.courseId, student_id: u.id }); }
  return { student: clean(u), pin: p };
}

function importStudents(me, b) {
  var list = b.rows || [];
  var taken = {};
  var existing = rows('Users');
  existing.forEach(function (u) { taken[String(u.username).toLowerCase()] = 1; });
  var out = [], creds = [];
  list.forEach(function (r) {
    var name = String(r.name || '').trim();
    if (!name) return;
    var dup = existing.filter(function (u) { return u.role === 'student' && ((r.nis && String(u.nis) === String(r.nis)) || (!r.nis && u.name === name && u['class'] === (r['class'] || ''))); })[0];
    if (dup) { out.push(dup); return; }
    var p = pin(), salt = Utilities.getUuid();
    var u = { id: newId(), role: 'student', username: uniqueUsername(slug(r.nis || name), taken), name: name, nis: r.nis || '', 'class': r['class'] || '', pass_hash: hashPw(p, salt), salt: salt, active: true };
    out.push(u);
    creds.push({ id: u.id, name: name, 'class': u['class'], username: u.username, pin: p });
  });
  insertMany('Users', out.filter(function (u) { return !u._row; }));
  if (b.courseId) {
    ownCourse(me, b.courseId);
    var have = {};
    rows('Enrollments').forEach(function (e) { if (e.course_id === b.courseId) have[e.student_id] = 1; });
    insertMany('Enrollments', out.filter(function (u) { return !have[u.id]; }).map(function (u) { return { course_id: b.courseId, student_id: u.id }; }));
  }
  return { students: out.map(clean), credentials: creds };
}

function resetPin(me, b) {
  var ids = b.ids || [b.id];
  var creds = [];
  ids.forEach(function (id) {
    var u = find('Users', id);
    if (!u || u.role !== 'student') return;
    var p = pin(), salt = Utilities.getUuid();
    update('Users', id, { pass_hash: hashPw(p, salt), salt: salt });
    creds.push({ id: id, name: u.name, 'class': u['class'], username: u.username, pin: p });
  });
  return { credentials: creds };
}

function changePassword(me, b) {
  if (hashPw(String(b.old || ''), me.salt) !== me.pass_hash) throw new Error('Password lama salah.');
  if (String(b.password || '').length < 6) throw new Error('Password minimal 6 karakter.');
  var salt = Utilities.getUuid();
  update('Users', me.id, { pass_hash: hashPw(String(b.password), salt), salt: salt });
  return { ok: true };
}

function enroll(me, b) {
  ownCourse(me, b.courseId);
  var have = {};
  rows('Enrollments').forEach(function (e) { if (e.course_id === b.courseId) have[e.student_id] = 1; });
  var add = (b.studentIds || []).filter(function (id) { return !have[id]; }).map(function (id) { return { course_id: b.courseId, student_id: id }; });
  insertMany('Enrollments', add);
  return { enrollments: add };
}

function unenroll(me, b) {
  ownCourse(me, b.courseId);
  var ids = {};
  (b.studentIds || [b.studentId]).forEach(function (id) { ids[id] = 1; });
  purge('Enrollments', function (e) { return e.course_id === b.courseId && ids[e.student_id]; });
  return { ok: true };
}

function saveGroup(me, b) {
  var g = b.group || {};
  ownCourse(me, g.course_id);
  var data = { course_id: g.course_id, name: String(g.name || '').trim() || 'Group', members: g.members || [] };
  return clean(g.id ? update('Groups', g.id, data) : insert('Groups', data));
}

function deleteGroup(me, b) {
  var g = find('Groups', b.id);
  if (g) { ownCourse(me, g.course_id); remove('Groups', b.id); }
  return { ok: true };
}

/* ------------------------------------------------------- stream & syllabus */

function savePost(me, b) {
  var p = b.post || {};
  ownCourse(me, p.course_id);
  var data = { course_id: p.course_id, author_id: me.id, text: String(p.text || ''), links: p.links || [] };
  return clean(p.id ? update('Posts', p.id, data) : insert('Posts', data));
}

function deletePost(me, b) {
  var p = find('Posts', b.id);
  if (p) { ownCourse(me, p.course_id); remove('Posts', b.id); }
  return { ok: true };
}

function saveTopic(me, b) {
  var t = b.topic || {};
  ownCourse(me, t.course_id);
  var data = { course_id: t.course_id, title: String(t.title || '').trim(), date: t.date || '', description: t.description || '', resources: t.resources || [], published: t.published !== false };
  if (!data.title) throw new Error('Title is required.');
  return clean(t.id ? update('Topics', t.id, data) : insert('Topics', data));
}

function deleteTopic(me, b) {
  var t = find('Topics', b.id);
  if (t) { ownCourse(me, t.course_id); remove('Topics', b.id); }
  return { ok: true };
}

/* ----------------------------------------------------------- assessments */

var TYPES = ['Homework', 'Quiz', 'Midterm Exam', 'Final Exam', 'Practice', 'Class Assignment', 'Project', 'Participation', 'Common Assessment'];

function saveAssessment(me, b) {
  var a = b.assessment || {};
  var targets = [a.course_id].concat(b.copyTo || []);
  var saved = [];
  targets.forEach(function (cid, i) {
    var c = ownCourse(me, cid);
    var data = {
      course_id: cid, title: String(a.title || '').trim(), type: TYPES.indexOf(a.type) >= 0 ? a.type : 'Homework',
      max_score: Number(a.max_score) || 100, topic_id: i === 0 ? (a.topic_id || '') : '', instructions: a.instructions || '',
      resources: a.resources || [], assign: i === 0 ? (a.assign || { all: true }) : { all: true },
      publish_mode: a.publish_mode || 'now', published_at: a.publish_mode === 'schedule' ? (a.published_at || '') : (a.published_at || now()),
      deadline_at: a.deadline_at || '', require_submit: a.require_submit !== false
    };
    if (!data.title) throw new Error('Title is required.');
    if (i === 0 && a.id) {
      ownCourse(me, find('Assessments', a.id).course_id);
      saved.push(clean(update('Assessments', a.id, data)));
    } else {
      var n = insert('Assessments', data);
      log(cid, 'New assessment: ' + data.title + ' (' + data.type + ')');
      saved.push(clean(n));
    }
  });
  return { assessments: saved };
}

function deleteAssessment(me, b) {
  var a = find('Assessments', b.id);
  if (!a) return { ok: true };
  ownCourse(me, a.course_id);
  removeWhere('Scores', function (s) { return s.assessment_id === b.id; });
  removeWhere('Submissions', function (s) { return s.assessment_id === b.id; });
  removeWhere('Comments', function (s) { return s.assessment_id === b.id; });
  remove('Assessments', b.id);
  log(a.course_id, 'Deleted assessment: ' + a.title);
  return { ok: true };
}

function setScores(me, b) {
  var list = b.scores || [];
  var aOk = {};
  var current = rows('Scores');
  var byKey = {};
  current.forEach(function (s) { byKey[s.assessment_id + '|' + s.student_id] = s; });
  var adds = [], patches = [], dels = [], result = [];
  var touched = {};
  list.forEach(function (x) {
    if (!aOk[x.assessment_id]) { var a = find('Assessments', x.assessment_id); if (!a) throw new Error('Assessment not found'); ownCourse(me, a.course_id); aOk[x.assessment_id] = a; }
    var key = x.assessment_id + '|' + x.student_id;
    var cur = byKey[key];
    var empty = x.score === '' || x.score == null;
    var val = empty ? '' : Number(String(x.score).replace(',', '.'));
    if (!empty && isNaN(val)) throw new Error('Not a number: ' + x.score);
    touched[x.assessment_id] = (touched[x.assessment_id] || 0) + 1;
    if (empty) { if (cur) dels.push(cur.id); result.push({ assessment_id: x.assessment_id, student_id: x.student_id, deleted: true }); return; }
    var pub = ('published' in x) ? !!x.published : (cur ? cur.published === true : false);
    if (cur) {
      var p = { score: val, published: pub, graded_at: now() };
      patches.push({ id: cur.id, patch: p });
      result.push(Object.assign({}, clean(cur), p));
    } else {
      var n = { id: newId(), assessment_id: x.assessment_id, student_id: x.student_id, score: val, published: pub, graded_at: now() };
      adds.push(n); result.push(n);
    }
  });
  updateMany('Scores', patches);
  insertMany('Scores', adds);
  if (dels.length) { var d = {}; dels.forEach(function (id) { d[id] = 1; }); removeWhere('Scores', function (s) { return d[s.id]; }); }
  Object.keys(touched).forEach(function (aid) { var a = aOk[aid]; log(a.course_id, 'Marks entered: ' + a.title + ' (' + touched[aid] + ')'); });
  return { scores: result };
}

function publishScores(me, b) {
  var aids = {};
  if (b.assessmentId) { var a = find('Assessments', b.assessmentId); ownCourse(me, a.course_id); aids[a.id] = 1; }
  if (b.courseId) { ownCourse(me, b.courseId); rows('Assessments').forEach(function (a) { if (a.course_id === b.courseId) aids[a.id] = 1; }); }
  var sids = b.studentIds ? b.studentIds.reduce(function (m, id) { m[id] = 1; return m; }, {}) : null;
  var patches = rows('Scores').filter(function (s) { return aids[s.assessment_id] && (!sids || sids[s.student_id]); })
    .map(function (s) { return { id: s.id, patch: { published: !!b.publish } }; });
  updateMany('Scores', patches);
  return { count: patches.length };
}

function saveWeights(me, b) {
  ownCourse(me, b.courseId);
  return clean(update('Courses', b.courseId, { weights: b.weights || {} }));
}

/* ---------------------------------------------- submissions & comments */

function studentCan(me, assessmentId) {
  var a = find('Assessments', assessmentId);
  if (!a || !isVisible(a)) throw new Error('Assessment not found');
  var enrolled = rows('Enrollments').some(function (e) { return e.course_id === a.course_id && e.student_id === me.id; });
  var groups = rows('Groups').filter(function (g) { return g.course_id === a.course_id; });
  if (!enrolled || !assignedTo(a, me.id, groups)) throw new Error('Not allowed');
  return a;
}

function saveFile(name, mime, base64) {
  var bytes = Utilities.base64Decode(base64);
  if (bytes.length > MAX_FILE_BYTES) throw new Error('File too large (max 10 MB): ' + name);
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  var f = folder.createFile(Utilities.newBlob(bytes, mime || 'application/octet-stream', name));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { type: 'file', name: name, url: f.getUrl(), id: f.getId(), size: bytes.length };
}

function upload(me, b) {
  return saveFile(String(b.name || 'file'), b.mime, b.data);
}

function submit(me, b) {
  var a = studentCan(me, b.assessmentId);
  var items = (b.items || []).filter(function (x) { return x && x.url; }).map(function (x) { return { type: x.type || 'link', name: x.name || x.url, url: x.url, id: x.id || '' }; });
  (b.files || []).forEach(function (f) { items.push(saveFile(f.name, f.mime, f.data)); });
  if (!items.length && !b.text) throw new Error('Add a link or a file first.');
  if (b.text) items.push({ type: 'text', name: 'Text', url: '', text: String(b.text).slice(0, 20000) });
  var late = a.deadline_at ? Date.now() > new Date(a.deadline_at).getTime() : false;
  var cur = rows('Submissions').filter(function (s) { return s.assessment_id === a.id && s.student_id === me.id; })[0];
  var data = { assessment_id: a.id, student_id: me.id, items: items, submitted_at: now(), late: late, status: 'handed_in' };
  var s = cur ? update('Submissions', cur.id, data) : insert('Submissions', data);
  log(a.course_id, me.name + ' handed in ' + a.title + (late ? ' (late)' : ''));
  return clean(s);
}

function unsubmit(me, b) {
  var a = studentCan(me, b.assessmentId);
  var cur = rows('Submissions').filter(function (s) { return s.assessment_id === a.id && s.student_id === me.id; })[0];
  if (!cur) return { ok: true };
  return clean(update('Submissions', cur.id, { status: 'unsubmitted' }));
}

function canThread(me, assessmentId, studentId) {
  if (me.role === 'student') { studentCan(me, assessmentId); if (studentId !== me.id) throw new Error('Not allowed'); return; }
  var a = find('Assessments', assessmentId);
  if (!a) throw new Error('Assessment not found');
  ownCourse(me, a.course_id);
}

function thread(me, b) {
  var sid = me.role === 'student' ? me.id : b.studentId;
  canThread(me, b.assessmentId, sid);
  var names = {};
  rows('Users').forEach(function (u) { names[u.id] = u.name; });
  return rows('Comments').filter(function (c) { return c.assessment_id === b.assessmentId && c.student_id === sid; })
    .map(function (c) { var o = clean(c); o.author_name = names[c.author_id] || ''; return o; });
}

function addComment(me, b) {
  var sid = me.role === 'student' ? me.id : b.studentId;
  canThread(me, b.assessmentId, sid);
  var file = b.file ? saveFile(b.file.name, b.file.mime, b.file.data) : null;
  if (!b.text && !file) throw new Error('Empty comment');
  var c = insert('Comments', { assessment_id: b.assessmentId, student_id: sid, author_id: me.id, text: String(b.text || '').slice(0, 5000), file: file });
  var o = clean(c);
  o.author_name = me.name;
  return o;
}

/* -------------------------------------------- meetings (attendance + journal) */

function saveMeeting(me, b) {
  var m = b.meeting || {};
  ownCourse(me, m.course_id);
  var data = { course_id: m.course_id, date: m.date || now().slice(0, 10), period: m.period || '', topic: m.topic || '', journal: m.journal || '' };
  var saved = m.id ? update('Meetings', m.id, data) : insert('Meetings', data);
  if (b.attendance) {
    removeWhere('Attendance', function (a) { return a.meeting_id === saved.id; });
    insertMany('Attendance', b.attendance.map(function (a) { return { meeting_id: saved.id, student_id: a.student_id, status: a.status || 'H', note: a.note || '' }; }));
  }
  if (!m.id) log(m.course_id, 'Meeting ' + data.date + (data.topic ? ': ' + data.topic : ''));
  return { meeting: clean(saved), attendance: rows('Attendance').filter(function (a) { return a.meeting_id === saved.id; }).map(clean) };
}

function deleteMeeting(me, b) {
  var m = find('Meetings', b.id);
  if (!m) return { ok: true };
  ownCourse(me, m.course_id);
  removeWhere('Attendance', function (a) { return a.meeting_id === b.id; });
  remove('Meetings', b.id);
  return { ok: true };
}

/* ------------------------------------------- timetable + academic calendar */

function slotData(t) {
  var day = Number(t.day);
  if (!(day >= 1 && day <= 7)) throw new Error('Pilih hari.');
  var tm = function (x) { x = String(x || '').trim(); var m = x.match(/^(\d{1,2})[:.](\d{2})$/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : x; };
  return { course_id: t.course_id, day: day, period: String(t.period || ''), start: tm(t.start), end: tm(t.end), room: String(t.room || ''), group: String(t.group || '') };
}

function saveSlot(me, b) {
  var t = b.slot || {};
  ownCourse(me, t.course_id);
  var data = slotData(t);
  if (t.id) { var cur = find('Timetable', t.id); if (!cur) throw new Error('Not found'); ownCourse(me, cur.course_id); return clean(update('Timetable', t.id, data)); }
  return clean(insert('Timetable', data));
}

/** One lesson repeated on several days, each day with its own times. Replaces the whole group. */
function saveSlots(me, b) {
  var g = b.slots || {};
  ownCourse(me, g.course_id);
  var days = (g.days || []).filter(function (d) { return d && d.day; });
  if (!days.length) throw new Error('Pilih minimal satu hari.');
  var seen = {};
  days.forEach(function (d) { if (seen[d.day]) throw new Error('Hari dobel.'); seen[d.day] = 1; });
  var group = g.group || Utilities.getUuid().slice(0, 8);
  var old = rows('Timetable').filter(function (t) { return (t.group && t.group === group) || (g.ids || []).indexOf(t.id) >= 0; });
  old.forEach(function (t) { ownCourse(me, t.course_id); });
  var oldIds = {}; old.forEach(function (t) { oldIds[t.id] = 1; });
  purge('Timetable', function (t) { return oldIds[t.id]; });
  var list = days.map(function (d) { return slotData({ course_id: g.course_id, day: d.day, period: d.period, start: d.start, end: d.end, room: d.room !== undefined ? d.room : g.room, group: group }); });
  return { group: group, slots: insertMany('Timetable', list).map(clean), removed: Object.keys(oldIds) };
}

/** Bulk import (e.g. from aSc Timetables). replace=true clears the current slots of the courses involved. */
function importTimetable(me, b) {
  var list = b.slots || [];
  var cids = {};
  list.forEach(function (t) { ownCourse(me, t.course_id); cids[t.course_id] = 1; });
  var removed = [];
  if (b.replace) { rows('Timetable').forEach(function (t) { if (cids[t.course_id]) removed.push(t.id); }); purge('Timetable', function (t) { return cids[t.course_id]; }); }
  var out = insertMany('Timetable', list.map(slotData));
  return { slots: out.map(clean), removed: removed };
}

function deleteSlot(me, b) {
  var list = b.group ? rows('Timetable').filter(function (t) { return t.group === b.group; }) : [find('Timetable', b.id)].filter(Boolean);
  list.forEach(function (t) { ownCourse(me, t.course_id); });
  var ids = {}; list.forEach(function (t) { ids[t.id] = 1; });
  purge('Timetable', function (t) { return ids[t.id]; });
  return { ok: true, removed: Object.keys(ids) };
}

var EVENT_TYPES = ['holiday', 'exam', 'event', 'term'];

function saveEvent(me, b) {
  if (!isAdmin(me)) throw new Error('Hanya admin yang bisa mengubah kalender akademik.');
  var e = b.event || {};
  var data = { title: String(e.title || '').trim(), start: String(e.start || ''), end: String(e.end || e.start || ''), type: EVENT_TYPES.indexOf(e.type) >= 0 ? e.type : 'event', note: String(e.note || ''), template: false };
  if (!data.title || !/^\d{4}-\d{2}-\d{2}$/.test(data.start)) throw new Error('Judul dan tanggal wajib diisi.');
  if (data.end < data.start) data.end = data.start;
  return clean(e.id ? update('Calendar', e.id, data) : insert('Calendar', data));
}

/** Bulk calendar import (admin). replace=true clears the whole calendar first. */
function importCalendar(me, b) {
  if (!isAdmin(me)) throw new Error('Hanya admin yang bisa mengubah kalender akademik.');
  var list = (b.events || []).map(function (e) {
    var d = { title: String(e.title || '').trim(), start: String(e.start || ''), end: String(e.end || e.start || ''), type: EVENT_TYPES.indexOf(e.type) >= 0 ? e.type : 'event', note: String(e.note || ''), template: false };
    if (d.end < d.start) d.end = d.start;
    return d;
  }).filter(function (d) { return d.title && /^\d{4}-\d{2}-\d{2}$/.test(d.start); });
  if (b.replace) purge('Calendar', function () { return true; });
  return insertMany('Calendar', list).map(clean);
}

function deleteEvent(me, b) {
  if (!isAdmin(me)) throw new Error('Not allowed');
  if (b.templates) { removeWhere('Calendar', function (e) { return e.template === true; }); return { ok: true }; }
  remove('Calendar', b.id);
  return { ok: true };
}

/** Placeholder academic year (July-June) so the calendar is not empty; every row is marked as a template. */
function seedCalendar(me, b) {
  if (!isAdmin(me)) throw new Error('Not allowed');
  var y = Number(b.year) || new Date().getFullYear();
  var d = function (yy, m, dd) { return yy + '-' + ('0' + m).slice(-2) + '-' + ('0' + dd).slice(-2); };
  var list = [
    ['Hari pertama tahun ajaran (contoh)', d(y, 7, 13), d(y, 7, 13), 'term'],
    ['Masa Pengenalan Lingkungan Sekolah (contoh)', d(y, 7, 13), d(y, 7, 15), 'event'],
    ['Hari Kemerdekaan RI - upacara (contoh)', d(y, 8, 17), d(y, 8, 17), 'event'],
    ['Penilaian Tengah Semester 1 (contoh)', d(y, 9, 21), d(y, 9, 25), 'exam'],
    ['Penilaian Akhir Semester 1 (contoh)', d(y, 12, 1), d(y, 12, 11), 'exam'],
    ['Pembagian rapor semester 1 (contoh)', d(y, 12, 18), d(y, 12, 18), 'term'],
    ['Libur semester 1 (contoh)', d(y, 12, 21), d(y + 1, 1, 3), 'holiday'],
    ['Awal semester 2 (contoh)', d(y + 1, 1, 4), d(y + 1, 1, 4), 'term'],
    ['Penilaian Tengah Semester 2 (contoh)', d(y + 1, 3, 15), d(y + 1, 3, 19), 'exam'],
    ['Libur Hari Raya (contoh)', d(y + 1, 3, 29), d(y + 1, 4, 9), 'holiday'],
    ['Penilaian Akhir Tahun (contoh)', d(y + 1, 5, 31), d(y + 1, 6, 11), 'exam'],
    ['Pembagian rapor kenaikan kelas (contoh)', d(y + 1, 6, 18), d(y + 1, 6, 18), 'term'],
    ['Libur akhir tahun ajaran (contoh)', d(y + 1, 6, 21), d(y + 1, 7, 9), 'holiday']
  ];
  insertMany('Calendar', list.map(function (r) { return { title: r[0], start: r[1], end: r[2], type: r[3], note: 'Template, ganti dengan kalender resmi sekolah', template: true }; }));
  return rows('Calendar').map(clean);
}

/* ------------------------------------------------------------ academics */

function setActiveTerm(me, b) {
  if (!isAdmin(me)) throw new Error('Not allowed');
  PropertiesService.getScriptProperties().setProperty('ACTIVE_TERM', String(b.term || '').trim());
  return { activeTerm: activeTerm() };
}

function saveLessonPlan(me, b) {
  var p = b.plan || {};
  ownCourse(me, p.course_id);
  var data = { course_id: p.course_id, title: String(p.title || '').trim(), subtopic: String(p.subtopic || '').trim(), date: String(p.date || '') };
  if (!data.title) throw new Error('Topik wajib diisi.');
  if (!data.date) throw new Error('Tanggal wajib diisi.');
  if (b.file) {
    if (!/pdf$/i.test(b.file.mime || '') && !/\.pdf$/i.test(b.file.name || '')) throw new Error('File harus PDF.');
    data.file = saveFile(String(b.file.name || 'lesson-plan.pdf'), 'application/pdf', b.file.data);
  }
  if (p.id) { var cur = find('LessonPlans', p.id); if (!cur) throw new Error('Not found'); ownCourse(me, cur.course_id); return clean(update('LessonPlans', p.id, data)); }
  if (!data.file) throw new Error('Unggah file PDF rencana pembelajaran.');
  return clean(insert('LessonPlans', data));
}

function deleteLessonPlan(me, b) {
  var p = find('LessonPlans', b.id);
  if (p) { ownCourse(me, p.course_id); remove('LessonPlans', b.id); }
  return { ok: true };
}

function saveTermReports(me, b) {
  ownCourse(me, b.courseId);
  var term = String(b.term || '').trim();
  if (!term) throw new Error('Isi nama periode rapor.');
  var cur = {};
  rows('TermReports').forEach(function (r) { if (r.course_id === b.courseId && r.term === term) cur[r.student_id] = r; });
  var adds = [], patches = [];
  (b.rows || []).forEach(function (x) {
    var mark = x.mark === '' || x.mark == null ? '' : Number(String(x.mark).replace(',', '.'));
    if (mark !== '' && isNaN(mark)) throw new Error('Nilai bukan angka: ' + x.mark);
    var data = { mark: mark, grade: String(x.grade || ''), comment: String(x.comment || '').slice(0, 3000), updated_at: now() };
    if (cur[x.student_id]) patches.push({ id: cur[x.student_id].id, patch: data });
    else { data.course_id = b.courseId; data.term = term; data.student_id = x.student_id; data.published = false; adds.push(data); }
  });
  updateMany('TermReports', patches);
  insertMany('TermReports', adds);
  log(b.courseId, 'Term report saved: ' + term);
  return rows('TermReports').filter(function (r) { return r.course_id === b.courseId; }).map(clean);
}

function publishTermReports(me, b) {
  ownCourse(me, b.courseId);
  var patches = rows('TermReports').filter(function (r) { return r.course_id === b.courseId && r.term === b.term; }).map(function (r) { return { id: r.id, patch: { published: !!b.publish } }; });
  updateMany('TermReports', patches);
  return { count: patches.length };
}

function saveDiplomaReq(me, b) {
  if (!isAdmin(me)) throw new Error('Hanya admin yang bisa mengatur syarat Diploma Track.');
  var r = b.req || {};
  var data = { title: String(r.title || '').trim(), category: String(r.category || ''), description: String(r.description || ''), target: Number(r.target) || 1, unit: String(r.unit || '') };
  if (!data.title) throw new Error('Judul wajib diisi.');
  return clean(r.id ? update('DiplomaReqs', r.id, data) : insert('DiplomaReqs', data));
}

function deleteDiplomaReq(me, b) {
  if (!isAdmin(me)) throw new Error('Not allowed');
  removeWhere('DiplomaRecords', function (x) { return x.req_id === b.id; });
  remove('DiplomaReqs', b.id);
  return { ok: true };
}

function saveDiplomaRecord(me, b) {
  var r = b.record || {};
  if (!find('DiplomaReqs', r.req_id)) throw new Error('Requirement not found');
  if (!isAdmin(me) && !myStudentIds(me)[r.student_id]) throw new Error('Siswa ini tidak ada di kelas Anda.');
  var cur = rows('DiplomaRecords').filter(function (x) { return x.req_id === r.req_id && x.student_id === r.student_id; })[0];
  var data = { req_id: r.req_id, student_id: r.student_id, value: Number(r.value) || 0, evidence: String(r.evidence || ''), note: String(r.note || ''), updated_by: me.id, updated_at: now() };
  return clean(cur ? update('DiplomaRecords', cur.id, data) : insert('DiplomaRecords', data));
}

/* --------------------------------------------------- green / red cards */

function giveCards(me, b) {
  var c = b.card || {};
  var type = c.type === 'red' ? 'red' : 'green';
  var pts = Math.abs(Number(c.points) || 1);
  var allowed = isAdmin(me) ? null : myStudentIds(me);
  var ids = (b.studentIds || []).filter(function (id) { var u = find('Users', id); return u && u.role === 'student'; });
  if (!ids.length) throw new Error('Pilih siswa dulu.');
  ids.forEach(function (id) { if (allowed && !allowed[id]) throw new Error('Ada siswa yang tidak ada di kelas Anda.'); });
  var list = ids.map(function (id) {
    return { student_id: id, type: type, category: String(c.category || '').trim() || (type === 'green' ? 'Good habit' : 'Bad habit'), points: pts, note: String(c.note || '').slice(0, 1000), course_id: c.course_id || '', by_id: me.id, date: String(c.date || now().slice(0, 10)) };
  });
  insertMany('Cards', list);
  return list.map(clean);
}

function deleteCard(me, b) {
  var c = find('Cards', b.id);
  if (!c) return { ok: true };
  if (!isAdmin(me) && c.by_id !== me.id) throw new Error('Hanya pemberi kartu atau admin yang bisa menghapus.');
  remove('Cards', b.id);
  return { ok: true };
}

/* ------------------------------------------------------------------ chat */

var CHAT = { chatList: chatList, chatUnread: chatUnread, chatOpen: chatOpen, chatSend: chatSend, chatEdit: chatEdit, chatDelete: chatDelete,
  chatReact: chatReact, chatPin: chatPin, chatCreateGroup: chatCreateGroup, chatSettings: chatSettings, chatLeave: chatLeave, chatFile: chatFile };

/* ---------------------------------------------------------- presence
 * Online = an API call in the last 75 s (the app polls at least every 30 s while open).
 * Delivered = the user's app fetched chat data after the message was sent.
 * Precise values live in CacheService; ScriptProperties keep a copy every 10 min
 * so "last seen" survives cache expiry without hitting the properties quota. */
var PRES_ON_MS = 75 * 1000;
function presenceMark(me, dlv, off) {
  var c = CacheService.getScriptCache(), n = now(), put = {};
  put['ps_' + me.id] = n + (off ? '|0' : '|1');
  if (dlv) put['pd_' + me.id] = n;
  c.putAll(put, 21600);
  var last = c.get('pp_' + me.id);
  if (off || !last || Date.now() - new Date(last).getTime() > 600000) {
    var pp = {};
    pp['seen_' + me.id] = n;
    if (dlv) pp['dlv_' + me.id] = n;
    PropertiesService.getScriptProperties().setProperties(pp);
    c.put('pp_' + me.id, n, 21600);
    c.remove('pall');
  }
}
function presenceMap(ids) {
  var c = CacheService.getScriptCache(), keys = [];
  ids.forEach(function (id) { keys.push('ps_' + id, 'pd_' + id); });
  var got = keys.length ? c.getAll(keys) : {};
  var snap = c.get('pall'), props;
  if (snap) props = JSON.parse(snap);
  else {
    var all = PropertiesService.getScriptProperties().getProperties();
    props = {};
    Object.keys(all).forEach(function (k) { if (/^(seen|dlv)_/.test(k)) props[k] = all[k]; });
    try { c.put('pall', JSON.stringify(props), 120); } catch (err) { /* too big: skip */ }
  }
  var out = {}, t = Date.now();
  ids.forEach(function (id) {
    var ps = String(got['ps_' + id] || '').split('|');
    var seen = ps[0] || props['seen_' + id] || '';
    var d = got['pd_' + id] || props['dlv_' + id] || '';
    if (seen || d) out[id] = { s: seen, d: d, on: ps[1] === '1' && t - new Date(ps[0]).getTime() < PRES_ON_MS };
  });
  return out;
}

/** Bytes of a chat attachment (voice notes play from a blob, not from a Drive link). */
function chatFile(me, b) {
  var x = ownMsg(me, b.id);
  var f = x.m.file;
  if (!f || !f.id || x.m.deleted === true) throw new Error('File tidak ditemukan.');
  var blob = DriveApp.getFileById(f.id).getBlob();
  return { name: f.name, mime: f.mime || blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
var EDIT_WINDOW_MS = 24 * 3600 * 1000;

function allowStudentDm() { return PropertiesService.getScriptProperties().getProperty('ALLOW_STUDENT_DM') === 'true'; }

function courseMembers(c) {
  var ids = [c.teacher_id];
  rows('Enrollments').forEach(function (e) { if (e.course_id === c.id) ids.push(e.student_id); });
  return ids;
}

/** Every chat I can see, with members resolved (course chats follow the roster). */
function myChats(me) {
  var out = [];
  rows('Courses').forEach(function (c) {
    if (c.archived) return;
    var m = courseMembers(c);
    if (m.indexOf(me.id) < 0 && !(isAdmin(me) && false)) return;
    var stored = find('Chats', 'course_' + c.id) || {};
    out.push({ id: 'course_' + c.id, type: 'course', title: c.subject + (c.classes ? ' · ' + c.classes : ''), course_id: c.id, members: m, admins: [c.teacher_id],
      only_admins: stored.only_admins === true, last_at: stored.last_at || c.created_at });
  });
  rows('Chats').forEach(function (ch) {
    if (ch.type === 'course') return;
    if ((ch.members || []).indexOf(me.id) >= 0) out.push(clean(ch));
  });
  return out;
}

function chatById(me, id) {
  var ch = myChats(me).filter(function (c) { return c.id === id; })[0];
  if (!ch) throw new Error('Chat tidak ditemukan.');
  return ch;
}

/** People I may start a direct chat with. */
function contacts(me) {
  var users = rows('Users').filter(function (u) { return u.id !== me.id && u.active !== false && u.status !== 'pending' && u.status !== 'rejected'; });
  if (isAdmin(me)) return users;
  var mine = {};
  rows('Courses').forEach(function (c) { var m = courseMembers(c); if (m.indexOf(me.id) >= 0) m.forEach(function (id) { mine[id] = 1; }); });
  return users.filter(function (u) {
    if (me.role === 'teacher') return u.role === 'teacher' || mine[u.id];
    if (u.role === 'teacher') return mine[u.id];
    return allowStudentDm() && mine[u.id];
  });
}

function readMap(chatIds) {
  var m = {};
  rows('ChatReads').forEach(function (r) { if (chatIds[r.chat_id]) (m[r.chat_id] = m[r.chat_id] || {})[r.user_id] = r.last_read_at; });
  return m;
}

function summarize(me, chats) {
  var ids = {};
  chats.forEach(function (c) { ids[c.id] = 1; });
  var reads = readMap(ids);
  var last = {}, unread = {}, mention = {};
  var first = String(me.name || '').trim().split(/\s+/)[0].toLowerCase() || '\u0000';
  rows('Messages').forEach(function (m) {
    if (!ids[m.chat_id]) return;
    if (!last[m.chat_id] || last[m.chat_id].created_at <= m.created_at) last[m.chat_id] = m;
    var mine = (reads[m.chat_id] || {})[me.id] || '';
    if (m.sender_id !== me.id && !m.deleted && m.created_at > mine) {
      unread[m.chat_id] = (unread[m.chat_id] || 0) + 1;
      var tx = String(m.text || '').toLowerCase();
      if (tx.indexOf('@') >= 0 && (tx.indexOf('@' + first) >= 0 || /@(semua|all)\b/.test(tx))) mention[m.chat_id] = true;
    }
  });
  return { last: last, unread: unread, mention: mention };
}

function chatList(me) {
  var chats = myChats(me);
  var sm = summarize(me, chats);
  var names = {};
  rows('Users').forEach(function (u) { names[u.id] = { name: u.name, role: u.role, photo: u.photo || '' }; });
  chats.forEach(function (c) {
    var l = sm.last[c.id];
    c.last = l ? { text: l.deleted ? '' : (l.text || (l.file ? '[' + (l.file.kind || 'file') + '] ' + l.file.name : '')), sender_id: l.sender_id, deleted: l.deleted === true, created_at: l.created_at } : null;
    c.unread = sm.unread[c.id] || 0;
    c.mention = !!sm.mention[c.id];
    if (c.type === 'dm') { var other = (c.members || []).filter(function (id) { return id !== me.id; })[0]; c.title = (names[other] || {}).name || 'Chat'; c.peer = other; }
    c.sort = l ? l.created_at : (c.last_at || '');
  });
  chats.sort(function (a, b) { return String(b.sort).localeCompare(String(a.sort)); });
  var who = {};
  chats.forEach(function (c) { (c.members || []).forEach(function (id) { who[id] = 1; }); });
  var cts = contacts(me);
  cts.forEach(function (u) { who[u.id] = 1; });
  delete who[me.id];
  return { presence: presenceMap(Object.keys(who)), now: now(), chats: chats, users: names, contacts: cts.map(function (u) { return { id: u.id, name: u.name, role: u.role, 'class': u['class'] || '', photo: u.photo || '' }; }), allowStudentDm: allowStudentDm() };
}

function chatUnread(me) {
  var sm = summarize(me, myChats(me));
  var n = 0;
  Object.keys(sm.unread).forEach(function (k) { n += sm.unread[k]; });
  return { unread: n };
}

function markRead(me, chatId) {
  var r = rows('ChatReads').filter(function (x) { return x.chat_id === chatId && x.user_id === me.id; })[0];
  if (r) update('ChatReads', r.id, { last_read_at: now() }); else insert('ChatReads', { chat_id: chatId, user_id: me.id, last_read_at: now() });
}

function chatOpen(me, b) {
  var ch = chatById(me, b.chatId);
  var all = rows('Messages').filter(function (m) { return m.chat_id === ch.id; }).sort(function (a, c) { return String(a.created_at).localeCompare(String(c.created_at)); });
  var msgs = b.since ? all.filter(function (m) { return m.created_at > b.since || (m.updated_at && m.updated_at > b.since); }) : all.slice(-300);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { markRead(me, ch.id); } finally { lock.releaseLock(); }
  var ids = {}; ids[ch.id] = 1;
  return { chat: ch, presence: presenceMap((ch.members || []).filter(function (id) { return id !== me.id; })), now: now(), messages: msgs.map(msgOut), reads: readMap(ids)[ch.id] || {}, pinned: all.filter(function (m) { return m.pinned === true && !m.deleted; }).map(msgOut), total: all.length };
}

function msgOut(m) {
  var o = clean(m);
  if (o.deleted) { o.text = ''; o.file = null; }
  return o;
}

function touch(ch) {
  if (ch.type === 'course') {
    var st = find('Chats', ch.id);
    if (st) update('Chats', ch.id, { last_at: now() }); else insert('Chats', { id: ch.id, type: 'course', course_id: ch.course_id, title: ch.title, only_admins: false, last_at: now() });
  } else update('Chats', ch.id, { last_at: now() });
}

function chatSend(me, b) {
  var ch;
  if (b.chatId) ch = chatById(me, b.chatId);
  else if (b.toUserId) {
    if (!contacts(me).some(function (u) { return u.id === b.toUserId; })) throw new Error('Anda tidak bisa mengirim pesan ke pengguna ini.');
    ch = rows('Chats').filter(function (c) { return c.type === 'dm' && (c.members || []).length === 2 && c.members.indexOf(me.id) >= 0 && c.members.indexOf(b.toUserId) >= 0; })[0];
    if (!ch) ch = insert('Chats', { type: 'dm', title: '', members: [me.id, b.toUserId], admins: [], only_admins: false, created_by: me.id, last_at: now() });
    ch = clean(ch);
  } else throw new Error('No chat');
  if (ch.only_admins && (ch.admins || []).indexOf(me.id) < 0 && !isAdmin(me)) throw new Error('Hanya admin grup yang bisa mengirim pesan di sini.');
  var text = String(b.text || '').slice(0, 4000);
  var file = null;
  if (b.file) { file = saveFile(b.file.name, b.file.mime, b.file.data); file.kind = b.file.kind || (/^image\//.test(b.file.mime) ? 'image' : /^audio\//.test(b.file.mime) ? 'audio' : 'file'); file.mime = b.file.mime; if (b.file.dur) file.dur = Math.max(0, Math.min(3600, Math.round(Number(b.file.dur) || 0))); }
  if (!text.trim() && !file) throw new Error('Pesan kosong.');
  if (b.replyTo && !rows('Messages').some(function (m) { return m.id === b.replyTo && m.chat_id === ch.id; })) b.replyTo = '';
  var m = insert('Messages', { chat_id: ch.id, sender_id: me.id, text: text, file: file, reply_to: b.replyTo || '', deleted: false, pinned: false, reactions: {} });
  touch(ch);
  markRead(me, ch.id);
  return { message: msgOut(m), chatId: ch.id };
}

function ownMsg(me, id) {
  var m = find('Messages', id);
  if (!m) throw new Error('Pesan tidak ditemukan.');
  var ch = chatById(me, m.chat_id);
  return { m: m, ch: ch };
}

function chatEdit(me, b) {
  var x = ownMsg(me, b.id);
  if (x.m.sender_id !== me.id) throw new Error('Hanya pengirim yang bisa mengedit.');
  if (Date.now() - new Date(x.m.created_at).getTime() > EDIT_WINDOW_MS) throw new Error('Pesan hanya bisa diedit dalam 24 jam.');
  return msgOut(update('Messages', b.id, { text: String(b.text || '').slice(0, 4000), edited_at: now(), updated_at: now() }));
}

function chatDelete(me, b) {
  var x = ownMsg(me, b.id);
  var mod = (x.ch.admins || []).indexOf(me.id) >= 0 || isAdmin(me);
  if (x.m.sender_id !== me.id && !mod) throw new Error('Tidak bisa menghapus pesan orang lain.');
  return msgOut(update('Messages', b.id, { deleted: true, pinned: false, updated_at: now() }));
}

function chatReact(me, b) {
  var x = ownMsg(me, b.id);
  var r = x.m.reactions || {};
  var e = String(b.emoji || '').slice(0, 8);
  if (!e) throw new Error('No emoji');
  r[e] = r[e] || [];
  var i = r[e].indexOf(me.id);
  if (i >= 0) r[e].splice(i, 1); else r[e].push(me.id);
  if (!r[e].length) delete r[e];
  return msgOut(update('Messages', b.id, { reactions: r, updated_at: now() }));
}

function chatPin(me, b) {
  var x = ownMsg(me, b.id);
  var mod = x.ch.type === 'dm' || (x.ch.admins || []).indexOf(me.id) >= 0 || isAdmin(me);
  if (!mod) throw new Error('Hanya admin grup yang bisa menyematkan pesan.');
  return msgOut(update('Messages', b.id, { pinned: !!b.pin, updated_at: now() }));
}

function chatCreateGroup(me, b) {
  if (me.role !== 'teacher') throw new Error('Hanya guru yang bisa membuat grup.');
  var ok = {};
  contacts(me).forEach(function (u) { ok[u.id] = 1; });
  var members = [me.id].concat((b.members || []).filter(function (id) { return ok[id] && id !== me.id; }));
  if (members.length < 2) throw new Error('Pilih anggota grup.');
  var title = String(b.title || '').trim();
  if (!title) throw new Error('Nama grup wajib diisi.');
  return clean(insert('Chats', { type: 'group', title: title, members: members, admins: [me.id], only_admins: !!b.onlyAdmins, created_by: me.id, last_at: now() }));
}

function chatSettings(me, b) {
  var ch = chatById(me, b.chatId);
  if ((ch.admins || []).indexOf(me.id) < 0 && !isAdmin(me)) throw new Error('Hanya admin grup.');
  if (ch.type === 'course') {
    var st = find('Chats', ch.id);
    var patch = { only_admins: !!b.onlyAdmins };
    if (st) update('Chats', ch.id, patch); else insert('Chats', { id: ch.id, type: 'course', course_id: ch.course_id, title: ch.title, only_admins: !!b.onlyAdmins, last_at: now() });
    return chatById(me, ch.id);
  }
  var p = {};
  if ('onlyAdmins' in b) p.only_admins = !!b.onlyAdmins;
  if (b.title) p.title = String(b.title).trim();
  if (b.addMembers) { var ok = {}; contacts(me).forEach(function (u) { ok[u.id] = 1; }); p.members = ch.members.concat(b.addMembers.filter(function (id) { return ok[id] && ch.members.indexOf(id) < 0; })); }
  if (b.removeMember) p.members = (p.members || ch.members).filter(function (id) { return id !== b.removeMember; });
  return clean(update('Chats', ch.id, p));
}

function chatLeave(me, b) {
  var ch = chatById(me, b.chatId);
  if (ch.type !== 'group') throw new Error('Hanya bisa keluar dari grup.');
  update('Chats', ch.id, { members: ch.members.filter(function (id) { return id !== me.id; }), admins: (ch.admins || []).filter(function (id) { return id !== me.id; }) });
  return { ok: true };
}
