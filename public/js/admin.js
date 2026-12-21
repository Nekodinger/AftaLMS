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
      <button class="pri" id="ss">${t('save')}</button></div>`, 'admin');
    $('#ss').onclick = (e) => busy(e.target, async () => {
      const r = await api('setSchool', { name: $('#sn').value });
      S.data.school = r.school; App.LS.set('school', r.school);
      if ($('#st').value.trim() !== (S.data.activeTerm || '')) S.data.activeTerm = (await api('setActiveTerm', { term: $('#st').value })).activeTerm;
      schoolPage(); toast(t('saved'));
    });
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
