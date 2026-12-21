/* Admin (owner): approve teacher sign-ups, manage roles, deactivate accounts, reset passwords. */
(function () {
  const { esc, $, $$, t, icon, fmtDate, api, toast, modal, confirmBox, busy, S } = App;
  const L = (id, en) => (App.lang() === 'id' ? id : en);

  function statusChip(u) {
    if (u.status === 'pending') return `<span class="chip warn">${t('pending')}</span>`;
    if (u.status === 'rejected') return `<span class="chip bad">${L('Ditolak', 'Rejected')}</span>`;
    if (u.active === false) return `<span class="chip grey">${t('inactive')}</span>`;
    return `<span class="chip ok">${t('active')}</span>`;
  }
  function roleChip(u) {
    return `<span class="chip ${u.role === 'teacher' ? '' : 'grey'}">${u.role === 'teacher' ? t('teacher') : t('student')}</span>${u.owner ? ' <span class="chip ok">Owner</span>' : u.admin ? ` <span class="chip ok">${t('admin')}</span>` : ''}`;
  }

  async function act(body, btn) {
    return busy(btn, async () => {
      const r = await api('adminUpdateUser', body);
      const i = S.adminUsers.findIndex((u) => u.id === r.id);
      if (i >= 0) S.adminUsers[i] = r;
      if (body.approve || body.role) await App.load();
      App.render(); toast(t('saved'));
    });
  }

  const tabs = (cur) => `<div class="tabs atabs">${[['', 'users', L('Akun', 'Accounts')], ['courses', 'book', L('Kelas', 'Courses')], ['school', 'home', L('Sekolah', 'School')]].map(([k, ic, l]) => `<a href="#/admin${k ? '/' + k : ''}" class="${cur === k ? 'on' : ''}">${icon(ic)}${l}</a>`).join('')}</div>`;
  const head = () => `<div class="hero"><h1>${t('admin')}</h1><div class="muted">${L('Kelola akun, kelas, dan identitas sekolah.', 'Manage accounts, courses and the school profile.')}</div></div>`;

  async function coursesPage() {
    if (!S.user.admin) { location.hash = '#/'; return; }
    Teacher.shell(`${head()}${tabs('courses')}<div class="card">${App.skeleton(5)}</div>`, 'admin');
    let list;
    try { list = await api('adminCourses'); } catch (e) { $('#main .card').innerHTML = `<p style="color:var(--bad)">${esc(e.message)}</p>`; return; }
    const f = App.LS.get('admcf', 'active');
    const shown = list.filter((c) => (f === 'all' || (f === 'active' ? !c.archived : c.archived))).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'club' ? 1 : -1) || String(a.grade + a.subject + a.classes).localeCompare(String(b.grade + b.subject + b.classes)));
    $('#main').innerHTML = `${head()}${tabs('courses')}<div class="card"><div class="ch"><span class="ic">${icon('book')}</span><h3>${L('Semua kelas', 'All courses')} <span class="muted">(${list.length})</span></h3><span class="grow"></span><button class="pri" id="cnew">${icon('plus')}${t('newCourse')}</button>
        <select id="cf" style="width:auto">${[['active', L('Aktif', 'Active')], ['arch', t('archived')], ['all', L('Semua', 'All')]].map(([k, l]) => `<option value="${k}" ${k === f ? 'selected' : ''}>${l}</option>`).join('')}</select><input id="cq" placeholder="${t('search')}" style="width:200px"></div>
      <div class="tbl"><table><thead><tr><th>${L('Kelas', 'Course')}</th><th>${t('teacher')}</th><th>${t('term')}</th><th class="right">${t('students')}</th><th>${L('Aktif', 'Active')}</th><th></th></tr></thead><tbody>
      ${shown.map((c) => `<tr data-q="${esc((c.subject + ' ' + c.classes + ' ' + c.teacher_name).toLowerCase())}"><td><b>${esc(c.subject)}</b> ${c.kind === 'club' ? '<span class="chip grey">club</span>' : ''}<div class="small muted">${esc(c.classes || '')}</div></td><td class="small">${esc(c.teacher_name)}</td><td class="small">${esc(c.term || '')}</td><td class="right">${c.students}</td>
        <td>${App.sw(`data-ar="${c.id}" title="${L('Matikan untuk mengarsipkan', 'Switch off to archive')}"`, !c.archived)}</td>
        <td class="right nowrap"><button class="sm" data-mem="${c.id}">${icon('users')}${L('Siswa', 'Students')}</button> <button class="sm" data-ed="${c.id}">${icon('edit')}${t('edit')}</button> <button class="sm danger" data-del="${c.id}" title="${t('del')}">${icon('trash')}</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">${L('Arsip: kelas disembunyikan dari guru dan siswa, data tetap aman dan bisa dipulihkan. Hapus: kelas beserta penilaian, nilai, presensi, jurnal, chat kelas, dan rapornya dihapus permanen. Akun siswa tidak ikut terhapus.', 'Archive hides the course but keeps everything and can be undone. Delete removes the course with its assessments, marks, attendance, journals, class chat and reports for good. Student accounts are kept.')}</p></div>`;
    $('#cf').onchange = (e) => { App.LS.set('admcf', e.target.value); coursesPage(); };
    $('#cq').oninput = (e) => { const q = e.target.value.toLowerCase(); $$('tr[data-q]').forEach((r) => { r.hidden = !r.dataset.q.includes(q); }); };
    $$('[data-ar]').forEach((b) => (b.onchange = async () => {
      const sw = b.closest('.sw'); sw.classList.add('wait'); b.disabled = true;
      try { await api('adminArchiveCourse', { id: b.dataset.ar, archived: !b.checked }); const c = list.find((x) => x.id === b.dataset.ar); c.archived = !b.checked; toast(b.checked ? L('Kelas aktif', 'Course active') : L('Kelas diarsipkan', 'Course archived')); App.load(); if (f !== 'all') { const tr = b.closest('tr'); tr.style.transition = 'opacity .4s'; tr.style.opacity = '.35'; setTimeout(() => tr.remove(), 700); } }
      catch (e) { b.checked = !b.checked; toast(e.message, true); }
      sw.classList.remove('wait'); b.disabled = false;
    }));
    $('#cnew').onclick = () => Teacher.courseForm();
    const byIdAll = (id) => list.find((x) => x.id === id);
    $$('[data-ed]').forEach((b) => (b.onclick = () => { const c = byIdAll(b.dataset.ed); Teacher.courseForm(Object.assign({ kkm: 75, lessons_per_week: 2 }, (S.data.byId[c.id] || {}), c)); }));
    $$('[data-mem]').forEach((b) => (b.onclick = () => { const c = byIdAll(b.dataset.mem); Teacher.membersForm(c, c.student_ids || [], coursesPage); }));
    $$('[data-del]').forEach((b) => (b.onclick = async () => {
      const c = list.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox(L(`Hapus permanen kelas ${c.subject} ${c.classes}? Penilaian, nilai, presensi, jurnal, chat kelas, dan rapornya ikut terhapus dan tidak bisa dikembalikan.`, `Permanently delete ${c.subject} ${c.classes}? Its assessments, marks, attendance, journals, class chat and reports are deleted too and cannot be restored.`)))) return;
      await busy(b, async () => { await api('adminDeleteCourse', { id: c.id }); await App.load(); coursesPage(); toast(L('Kelas dihapus', 'Course deleted')); });
    }));
  }

  function schoolPage() {
    if (!S.user.admin) { location.hash = '#/'; return; }
    Teacher.shell(`${head()}${tabs('school')}<div class="card" style="max-width:560px"><div class="ch"><span class="ic">${icon('home')}</span><h3>${L('Identitas sekolah', 'School profile')}</h3></div>
      <div class="field"><label>${L('Nama sekolah', 'School name')}</label><input id="sn" value="${esc(App.school())}" maxlength="120"></div>
      <p class="small muted">${L('Tampil di header, halaman masuk, dan cetakan rapor untuk semua pengguna.', 'Shown in the header, on the sign-in page and on printed reports for everyone.')}</p>
      <div class="field"><label>${L('Semester aktif', 'Active term')}</label><input id="st" value="${esc(S.data.activeTerm || '')}" placeholder="Semester 1 - 2027/2028"></div>
      <button class="pri" id="ss">${t('save')}</button></div>
      <div class="card" style="max-width:860px;margin-top:16px"><div class="ch"><span class="ic">${icon('upload')}</span><h3>${L('Impor data sekolah (dari Edunav)', 'Import school data (from Edunav)')}</h3></div>
        <p class="small muted">${L('Unggah file bundle JSON (kelas, siswa, kalender akademik, jadwal). Kelas yang sudah ada dipakai ulang dan siswa dengan NIS yang sama tidak dibuat dua kali, jadi aman diulang.', 'Upload a JSON bundle (courses, students, academic calendar, timetable). Existing courses are reused and students with the same NIS are not duplicated, so it is safe to run again.')}</p>
        <label class="drop" id="bx-drop">${icon('upload')}<span id="bx-fn">${L('Pilih atau seret file .json', 'Choose or drop a .json file')}</span><input type="file" id="bx-f" accept=".json,application/json" hidden></label>
        <div id="bx-body"></div></div>`, 'admin');
    bundleImport();
    $('#ss').onclick = (e) => busy(e.target, async () => {
      const r = await api('setSchool', { name: $('#sn').value });
      S.data.school = r.school; App.LS.set('school', r.school);
      if ($('#st').value.trim() !== (S.data.activeTerm || '')) S.data.activeTerm = (await api('setActiveTerm', { term: $('#st').value })).activeTerm;
      schoolPage(); toast(t('saved'));
    });
  }

  function bundleImport() {
    let B = null;
    const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const fix = (x) => { const m = String(x || '').trim().match(/^(\d{1,2})[:.](\d{2})$/); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
    const show = () => {
      const per = new Set();
      (B.timetable || []).forEach((x) => { const [a, z] = String(x.period).split('-').map(Number); for (let p = a; p <= (z || a); p++) per.add(p); });
      const ps = [...per].sort((a, b) => a - b);
      const bell = B.periods || {};
      $('#bx-body').innerHTML = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin:14px 0">
          ${[[L('Kelas/klub', 'Courses'), (B.courses || []).length], [t('students'), (B.students || []).length], [L('Agenda kalender', 'Calendar events'), (B.calendar || []).length], [L('Jam pelajaran', 'Timetable slots'), (B.timetable || []).length]].map(([k, v]) => `<div class="card stat"><div class="small muted">${k}</div><div class="big">${v}</div></div>`).join('')}</div>
        <div class="small muted" style="margin-bottom:6px">${L('Sumber', 'Source')}: ${esc(B.source || '-')} · ${esc(B.school || '')} · ${esc(B.term || '')}</div>
        ${ps.length ? `<h3 style="margin-top:14px">${L('Jam bel (opsional)', 'Bell times (optional)')}</h3><p class="small muted">${L('Edunav tidak menyimpan jam per jam-ke. Isi di sini agar timeline Dashboard menampilkan jam; boleh dikosongkan dan diisi nanti di halaman Jadwal.', 'Edunav does not store times per period. Fill them in so the Dashboard timeline shows times, or leave empty and edit later on the Timetable page.')}</p>
          <div class="bells">${ps.map((p) => `<div class="bell"><b>${L('Jam', 'P')} ${p}</b><input type="time" data-bs="${p}" value="${esc(fix((bell[p] || {}).start))}"><input type="time" data-be="${p}" value="${esc(fix((bell[p] || {}).end))}"></div>`).join('')}</div>` : ''}
        <div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">
          ${B.school ? App.sw('id="bx-school"', !App.school(), L(`Pakai nama sekolah "${esc(B.school)}" dan semester "${esc(B.term || '')}"`, `Use school name "${esc(B.school)}" and term "${esc(B.term || '')}"`)) : ''}
          ${App.sw('id="bx-cal" checked', true, L('Ganti seluruh kalender akademik dengan isi file', 'Replace the whole academic calendar with the file'))}
          ${App.sw('id="bx-tt" checked', true, L('Ganti jadwal lama kelas-kelas yang diimpor', 'Replace existing slots of the imported courses'))}</div>
        <div class="row" style="margin-top:14px"><button class="pri" id="bx-go">${icon('upload')}${L('Mulai impor', 'Start import')}</button></div>
        <div id="bx-log" class="bxlog"></div>`;
      $('#bx-go').onclick = (e) => busy(e.target, run, L('Mengimpor…', 'Importing…'));
    };
    const log = (txt, cls) => { const el = document.createElement('div'); el.className = cls || ''; el.innerHTML = txt; $('#bx-log').appendChild(el); return el; };
    async function run() {
      const creds = [];
      try { await steps(creds); } finally { if (creds.length) offer(creds); }
      toast(L('Impor selesai', 'Import finished'));
    }
    function offer(creds) {
      const csv = L('Nama,Kelas,Username,PIN', 'Name,Class,Username,PIN') + '\n' + creds.map((c) => [c.name, c['class'], c.username, c.pin].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
      log(`<p class="small">${L('Akun siswa baru dibuat dengan PIN acak. Unduh daftar ini sekarang karena PIN tidak bisa dilihat lagi (bisa direset nanti).', 'New student accounts were created with random PINs. Download the list now; PINs cannot be shown again (they can be reset later).')}</p><a class="btn pri" download="akun-siswa.csv" href="${url}">${icon('upload')}${L('Unduh akun siswa (CSV)', 'Download student accounts (CSV)')}</a>`);
    }
    async function steps(creds) {
      $('#bx-log').innerHTML = '';
      const step = (txt) => log(`<span class="spin sm"></span> ${txt}`, 'run');
      const done = (el, txt) => { el.className = 'ok'; el.innerHTML = '✓ ' + txt; };
      if ($('#bx-school') && $('#bx-school').checked) { const el = step(L('Nama sekolah & semester', 'School name & term')); await api('setSchool', { name: B.school }); if (B.term) await api('setActiveTerm', { term: B.term }); done(el, L('Nama sekolah & semester diatur', 'School name & term set')); }
      // courses
      let el = step(L('Membuat kelas…', 'Creating courses…'));
      const all = (S.data.all_courses || S.data.courses || []).slice();
      const teachers = S.data.teachers || [];
      const ids = {}; let made = 0;
      for (const c of B.courses || []) {
        const ex = all.find((x) => norm(x.subject) === norm(c.subject) && norm(x.classes) === norm(c.classes) && !x.archived);
        if (ex) { ids[c.key] = ex.id; continue; }
        const tch = (c.teacher && teachers.find((x) => norm(x.name) === norm(c.teacher))) || (B.teacher && teachers.find((x) => norm(x.name) === norm(B.teacher))) || S.user;
        const r = await api('saveCourse', { course: { subject: c.subject, classes: c.classes || '', grade: c.grade || '', term: B.term || S.data.activeTerm || '', kind: c.kind === 'club' ? 'club' : 'course', teacher_id: tch.id } });
        ids[c.key] = r.id; all.push(r); made++;
        el.innerHTML = `<span class="spin sm"></span> ${L('Membuat kelas', 'Creating courses')} ${made}…`;
      }
      done(el, `${(B.courses || []).length} ${L('kelas siap', 'courses ready')} (${made} ${L('baru', 'new')})`);
      // students per course, in small batches
      el = step(L('Memasukkan siswa…', 'Adding students…'));
      const byNis = {}; (B.students || []).forEach((x) => (byNis[x.nis || x.name] = x));
      let n = 0;
      for (const c of B.courses || []) {
        const list = (c.students || []).map((k) => byNis[k]).filter(Boolean);
        for (let i = 0; i < list.length; i += 25) {
          const r = await api('importStudents', { courseId: ids[c.key], rows: list.slice(i, i + 25).map((x) => ({ name: x.name, nis: x.nis || '', 'class': x['class'] || '' })) });
          creds.push(...r.credentials); n += Math.min(25, list.length - i);
          el.innerHTML = `<span class="spin sm"></span> ${L('Memasukkan siswa', 'Adding students')} ${n}…`;
        }
      }
      const loose = (B.students || []).filter((x) => !(B.courses || []).some((c) => (c.students || []).includes(x.nis || x.name)));
      if (loose.length) { const r = await api('importStudents', { rows: loose }); creds.push(...r.credentials); }
      done(el, `${(B.students || []).length} ${L('siswa', 'students')} (${creds.length} ${L('akun baru', 'new accounts')})`);
      // calendar
      if ((B.calendar || []).length) {
        el = step(L('Kalender akademik…', 'Academic calendar…'));
        let n2;
        try { n2 = (await api('importCalendar', { events: B.calendar, replace: $('#bx-cal').checked })).length; }
        catch (e) {
          if (!/nknown action|tidak dikenal/.test(e.message)) throw e;
          n2 = 0; // older backend: one event at a time
          for (const ev of B.calendar) { await api('saveEvent', { event: ev }); n2++; el.innerHTML = `<span class="spin sm"></span> ${L('Kalender akademik', 'Academic calendar')} ${n2}/${B.calendar.length}…`; }
        }
        done(el, `${n2} ${L('agenda kalender', 'calendar events')}`);
      }
      // timetable with bell times
      if ((B.timetable || []).length) {
        el = step(L('Jadwal pelajaran…', 'Timetable…'));
        const bs = (p) => ($(`[data-bs="${p}"]`) || {}).value || '', be = (p) => ($(`[data-be="${p}"]`) || {}).value || '';
        const slots = B.timetable.filter((x) => ids[x.course]).map((x) => { const [a, z] = String(x.period).split('-').map(Number); return { course_id: ids[x.course], day: x.day, period: x.period, start: x.start || bs(a), end: x.end || be(z || a), room: x.room || '', group: 'edu_' + String(x.course).slice(-8) }; });
        const r = await api('importTimetable', { slots, replace: $('#bx-tt').checked });
        done(el, `${r.slots.length} ${L('jam pelajaran', 'timetable slots')}`);
      }
      el = step(L('Memuat ulang data…', 'Reloading…')); await App.load(); done(el, L('Selesai', 'Done'));
    }
    const load = async (f) => {
      if (!f) return;
      try { B = JSON.parse(await f.text()); if (!B.courses && !B.students && !B.calendar) throw new Error('x'); } catch (e) { return toast(L('File JSON tidak dikenali.', 'Unrecognised JSON file.'), true); }
      $('#bx-fn').innerHTML = `<b>${esc(f.name)}</b>`; $('#bx-drop').classList.add('on'); show();
    };
    $('#bx-f').onchange = (e) => load(e.target.files[0]);
    const dz = $('#bx-drop');
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); load(e.dataTransfer.files[0]); };
  }

  function page() {
    if (!S.user.admin) { location.hash = '#/'; return; }
    const users = (S.adminUsers || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const pend = users.filter((u) => u.status === 'pending');
    const f = App.LS.get('admf', 'all');
    const shown = users.filter((u) => f === 'all' || (f === 'teacher' && u.role === 'teacher' && u.status !== 'pending') || (f === 'student' && u.role === 'student') || (f === 'off' && (u.active === false || u.status === 'rejected')));
    Teacher.shell(`${head()}${tabs('')}
      <div class="card" style="margin-bottom:18px"><div class="ch"><span class="ic">${icon('flag')}</span><h3>${L('Pendaftaran guru menunggu persetujuan', 'Teacher sign-ups waiting for approval')}</h3><span class="chip ${pend.length ? 'warn' : 'ok'}">${pend.length}</span></div>
        ${pend.length ? `<div class="tbl"><table><thead><tr><th>${t('name')}</th><th>${t('email')}</th><th>${L('Daftar', 'Signed up')}</th><th></th></tr></thead><tbody>
        ${pend.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td class="small">${fmtDate(u.created_at, true)}</td><td class="right nowrap"><button class="sm" data-rej="${u.id}">${t('reject')}</button> <button class="sm pri" data-ok="${u.id}">${t('approve')}</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted">${L('Tidak ada yang menunggu.', 'Nobody is waiting.')}</p>`}</div>
      <div class="card"><div class="ch"><span class="ic">${icon('users')}</span><h3>${L('Semua akun', 'All accounts')} <span class="muted">(${users.length})</span></h3><span class="grow"></span>
        <select id="af" style="width:auto">${[['all', L('Semua', 'All')], ['teacher', t('teacher')], ['student', t('student')], ['off', `${t('inactive')} / ${L('ditolak', 'rejected')}`]].map(([k, l]) => `<option value="${k}" ${k === f ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input id="aq" placeholder="${t('search')}" style="width:200px"></div>
        <div class="tbl"><table><thead><tr><th>${t('name')}</th><th>${t('email')} / ${t('username')}</th><th>${t('role')}</th><th>${L('Aktif', 'Active')}</th><th>Admin</th><th></th></tr></thead><tbody>
        ${shown.map((u) => `<tr data-q="${esc((u.name + ' ' + (u.email || '') + ' ' + u.username + ' ' + (u['class'] || '')).toLowerCase())}"><td><span class="row" style="flex-wrap:nowrap">${App.av(u, 'sm click', `data-ph="${u.id}" title="${L('Ganti foto', 'Change photo')}"`)}<span><b>${esc(u.name)}</b><div class="small muted">${esc(u['class'] || '')}</div></span></span></td><td class="small">${esc(u.email || u.username)}</td><td>${roleChip(u)}${u.status === 'pending' || u.status === 'rejected' ? ' ' + statusChip(u) : ''}</td>
          <td>${u.owner || u.id === S.user.id ? statusChip(u) : App.sw(`data-act="${u.id}"`, u.active !== false)}</td>
          <td>${u.role === 'teacher' && !u.owner && u.id !== S.user.id ? App.sw(`data-adm="${u.id}"`, !!u.admin) : (u.admin ? '<span class="chip ok">admin</span>' : '')}</td>
          <td class="right nowrap">${u.owner ? '' : `<button class="sm" data-more="${u.id}">${L('Kelola', 'Manage')}</button>`}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">${t('noData')}</td></tr>`}</tbody></table></div></div>`, 'admin');
    const flip = (attr, key) => $$(`[${attr}]`).forEach((b) => (b.onchange = async () => {
      const id = b.getAttribute(attr), sw = b.closest('.sw'); sw.classList.add('wait'); b.disabled = true;
      try { const r = await api('adminUpdateUser', { id, [key]: b.checked }); Object.assign(S.adminUsers.find((x) => x.id === id), r); toast(t('saved')); }
      catch (e) { b.checked = !b.checked; toast(e.message, true); }
      sw.classList.remove('wait'); b.disabled = false;
    }));
    flip('data-act', 'active'); flip('data-adm', 'admin');
    $('#af').onchange = (e) => { App.LS.set('admf', e.target.value); App.render(); };
    $('#aq').oninput = (e) => { const q = e.target.value.toLowerCase(); $$('tr[data-q]').forEach((r) => { r.hidden = !r.dataset.q.includes(q); }); };
    $$('[data-ok]').forEach((b) => (b.onclick = () => act({ id: b.dataset.ok, approve: true }, b)));
    $$('[data-rej]').forEach((b) => (b.onclick = () => act({ id: b.dataset.rej, reject: true }, b)));
    $$('[data-more]').forEach((b) => (b.onclick = () => manage(S.adminUsers.find((u) => u.id === b.dataset.more))));
    $$('[data-ph]').forEach((b) => (b.onclick = () => { const u = S.adminUsers.find((x) => x.id === b.dataset.ph); if (u.owner && u.id !== S.user.id) return; App.photoForm(u, App.photoChanged); }));
  }

  function manage(u) {
    const m = modal(`<h2>${esc(u.name)}</h2><p class="muted small">${esc(u.email || u.username)} · ${roleChip(u)} ${statusChip(u)}</p>
      <div class="stack">
        <div class="row">${u.role === 'teacher' ? `<button id="m-st">${icon('user')}${L('Jadikan siswa', 'Make student')}</button>` : `<button id="m-tc">${icon('book')}${L('Jadikan guru', 'Make teacher')}</button>`}
          ${u.role === 'teacher' ? `<button id="m-ad">${icon('shield')}${u.admin ? t('removeAdmin') : t('makeAdmin')}</button>` : ''}</div>
        <div class="row"><button id="m-act">${u.active === false ? t('active') : L('Nonaktifkan akun', 'Deactivate account')}</button><button id="m-pw">${icon('key')}${L('Reset password', 'Reset password')}</button></div>
        ${u.status === 'pending' ? `<div class="row"><button class="pri" id="m-ok">${t('approve')}</button><button id="m-rj">${t('reject')}</button></div>` : ''}
      </div><div class="foot">${u.id !== S.user.id ? `<button class="danger" id="m-del" style="margin-right:auto">${icon('trash')}${L('Hapus akun', 'Delete account')}</button>` : ''}<button data-close>${t('close')}</button></div>`);
    const del = $('#m-del', m.el);
    if (del) del.onclick = async () => {
      m.close();
      if (!(await confirmBox(L(`Hapus permanen akun ${u.name}? ${u.role === 'student' ? 'Nilai, kiriman, presensi, dan kartunya ikut terhapus.' : 'Guru yang masih punya kelas tidak bisa dihapus; nonaktifkan saja.'}`, `Permanently delete ${u.name}? ${u.role === 'student' ? 'Their marks, submissions, attendance and cards are deleted too.' : 'Teachers who still own courses cannot be deleted; deactivate them instead.'}`)))) return;
      await busy(null, async () => { await api('adminDeleteUser', { id: u.id }); S.adminUsers = S.adminUsers.filter((x) => x.id !== u.id); await App.load(); App.render(); toast(L('Akun dihapus', 'Account deleted')); });
    };
    const go = (body) => (e) => { m.close(); act(Object.assign({ id: u.id }, body), e.target); };
    const on = (id, body) => { const b = $(id, m.el); if (b) b.onclick = go(body); };
    on('#m-st', { role: 'student' }); on('#m-tc', { role: 'teacher' }); on('#m-ad', { admin: !u.admin });
    on('#m-act', { active: u.active === false }); on('#m-ok', { approve: true }); on('#m-rj', { reject: true });
    $('#m-pw', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('adminResetPassword', { id: u.id });
      m.close();
      modal(`<h2>${L('Password sementara', 'Temporary password')}</h2><p>${esc(u.name)} (${esc(u.email || u.username)})</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:.08em;margin:12px 0;color:var(--pri-d)">${esc(r.password)}</div>
        <p class="muted small">${L('Berikan ke pengguna, lalu minta ganti di Pengaturan.', 'Give it to the user and ask them to change it in Settings.')}</p><div class="foot"><button class="pri" data-close>${t('close')}</button></div>`);
    });
  }

  window.Admin = { page, coursesPage, schoolPage };
})();
