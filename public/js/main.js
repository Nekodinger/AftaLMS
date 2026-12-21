/* Sign in / register / forgot password, Ctrl+K search, routes and start-up. */
(function () {
  const { esc, $, $$, t, icon, LS, S, on, render, api, busy, toast, modal } = App;
  const isT = () => S.user && S.user.role === 'teacher';
  const L = (id, en) => (App.lang() === 'id' ? id : en);

  /* ---------------- auth ---------------- */
  function authPage(mode) {
    mode = mode || 'login';
    const noApi = !App.apiUrl();
    const brand = `<div class="brandbig"><div class="logo">A</div><div class="n">${esc((App.CFG.APP_NAME || 'AftaLMS').toUpperCase())}</div><div class="s">${esc((App.school() || '').toUpperCase())}</div></div>`;
    const lang = `<div class="row" style="margin-top:16px;justify-content:center"><button class="link small" data-l="id">Bahasa Indonesia</button><span class="muted">·</span><button class="link small" data-l="en">English</button></div>`;
    let body = '';
    if (mode === 'login') body = `
      <div class="seg"><button class="on" type="button">${t('login')}</button><button type="button" data-mode="register">${t('register')}</button></div>
      <form id="af"><div class="field"><label>${t('emailOrUser')}</label><input id="u" autocomplete="username" autocapitalize="none" required placeholder="nama@email.com"></div>
      <div class="field"><label>${L('Password', 'Password')}</label>${App.pwField('p', '', 'current-password')}</div>
      <div class="row between" style="margin-bottom:14px"><span></span><button type="button" class="link small" data-mode="forgot">${t('forgot')}</button></div>
      <button class="pri big" id="go">${t('signin')}</button></form>
      <p class="small muted center" style="margin-top:14px">${L('Siswa yang diberi username dan PIN oleh guru juga masuk di sini.', 'Students given a username and PIN by their teacher sign in here too.')}</p>`;
    if (mode === 'register') body = `
      <div class="seg"><button type="button" data-mode="login">${t('login')}</button><button class="on" type="button">${t('register')}</button></div>
      <form id="af"><div class="field"><label>${t('fullName')}</label><input id="rn" required autocomplete="name"></div>
      <div class="field"><label>${t('email')}</label><input id="re" type="email" required autocomplete="email" autocapitalize="none"></div>
      <div class="field"><label>${L('Password', 'Password')} <span class="muted small">(min. 6)</span></label>${App.pwField('rp', '', 'new-password')}</div>
      <div class="field"><label>${t('confirmPw')}</label>${App.pwField('rp2', '', 'new-password')}</div>
      <div class="field"><label>${t('iam')}</label><div class="roles"><label><input type="radio" name="rr" value="student" checked> ${t('student')}</label><label><input type="radio" name="rr" value="teacher"> ${t('teacher')}</label></div>
        <div class="small muted" id="rhint" style="margin-top:6px">${L('Setelah daftar, masukkan kode kelas dari guru.', 'After signing up, enter the class code from your teacher.')}</div></div>
      <div class="field" id="rcw"><label>${t('cls')} <span class="muted small">(${L('opsional', 'optional')})</span></label><input id="rc" placeholder="10 A"></div>
      <button class="pri big" id="go">${t('register')}</button></form>`;
    if (mode === 'forgot') body = `
      <h2 style="text-align:center">${t('forgot')}</h2>
      <form id="af"><div class="field"><label>${t('email')}</label><input id="fe" type="email" required autocapitalize="none"></div>
      <div id="step2" hidden><div class="field"><label>${t('code')}</label><input id="fc" inputmode="numeric" maxlength="6"></div>
      <div class="field"><label>${t('newPassword')}</label>${App.pwField('fp', '', 'new-password')}</div></div>
      <button class="pri big" id="go">${t('sendCode')}</button></form>
      <div class="center" style="margin-top:12px"><button class="link small" data-mode="login">← ${t('login')}</button></div>`;
    $('#app').innerHTML = `<div class="auth"><div class="card">${brand}${noApi ? `<div class="chip bad" style="display:block;text-align:center;margin-bottom:12px">${L('Server belum diatur di config.js', 'Server is not set in config.js')}</div>` : ''}${body}${lang}</div></div>`;
    App.bindEyes($('#app'));
    if (!noApi && !authPage.info) { authPage.info = 1; api('info').then((r) => { if (r && r.school) { LS.set('school', r.school); const x = $('.brandbig .s'); if (x) x.textContent = r.school.toUpperCase(); } }).catch(() => {}); }
    $$('[data-l]').forEach((b) => (b.onclick = () => { App.setLang(b.dataset.l); authPage(mode); }));
    $$('[data-mode]').forEach((b) => (b.onclick = () => authPage(b.dataset.mode)));
    const done = async (r) => { LS.set('token', r.token); await App.load(); location.hash = '#/'; render(); };
    if (mode === 'login') $('#af').onsubmit = (e) => { e.preventDefault(); busy($('#go'), async () => done(await api('login', { username: $('#u').value.trim(), password: $('#p').value })), L('Masuk…', 'Signing in…')); };
    if (mode === 'register') {
      $$('[name=rr]').forEach((r) => (r.onchange = () => {
        const tch = $('[name=rr]:checked').value === 'teacher';
        $('#rcw').hidden = tch;
        $('#rhint').textContent = tch ? L('Akun guru aktif setelah disetujui admin.', 'Teacher accounts become active after admin approval.') : L('Setelah daftar, masukkan kode kelas dari guru.', 'After signing up, enter the class code from your teacher.');
      }));
      $('#af').onsubmit = (e) => {
        e.preventDefault();
        busy($('#go'), async () => {
          if ($('#rp').value !== $('#rp2').value) throw new Error(L('Password tidak sama.', 'Passwords do not match.'));
          const r = await api('register', { name: $('#rn').value.trim(), email: $('#re').value.trim(), password: $('#rp').value, role: $('[name=rr]:checked').value, class: $('#rc').value.trim() });
          if (r.pending) {
            $('#app').innerHTML = `<div class="auth"><div class="card center">${brand}<h2>${L('Pendaftaran terkirim', 'Sign-up sent')}</h2><p class="muted">${L('Akun guru Anda menunggu persetujuan admin. Anda bisa masuk setelah disetujui.', 'Your teacher account is waiting for admin approval. You can sign in once it is approved.')}</p><button class="pri big" id="bk">${t('login')}</button></div></div>`;
            $('#bk').onclick = () => authPage('login');
            return;
          }
          await done(r);
        }, L('Mendaftar…', 'Signing up…'));
      };
    }
    if (mode === 'forgot') {
      let sent = false;
      $('#af').onsubmit = (e) => {
        e.preventDefault();
        busy($('#go'), async () => {
          if (!sent) {
            await api('forgotPassword', { email: $('#fe').value.trim() });
            sent = true; $('#step2').hidden = false; $('#fe').readOnly = true; $('#go').textContent = L('Simpan password baru', 'Save new password');
            toast(L('Jika email terdaftar, kode sudah dikirim. Cek juga folder Spam.', 'If the email is registered, a code was sent. Check Spam too.'));
            return;
          }
          await done(await api('resetPassword', { email: $('#fe').value.trim(), code: $('#fc').value.trim(), password: $('#fp').value }));
        }, L('Memproses…', 'Working…'));
      };
    }
  }

  /* ---------------- Ctrl+K search ---------------- */
  function palette() {
    if (!S.data || $('.pal')) return;
    const items = [];
    const add = (grp, label, hint, href) => items.push({ grp, label, hint, href });
    add('Menu', t('dashboard'), '', '#/');
    add('Menu', t('courses'), '', '#/courses');
    add('Menu', t('timetable'), '', '#/timetable');
    add('Menu', t('calendar'), '', '#/calendar');
    if (S.user.admin) add('Menu', t('students'), '', '#/students');
    if (S.user.admin) { add('Menu', t('admin'), '', '#/admin'); add(t('admin'), L('Kelola kelas (arsip / hapus)', 'Manage courses (archive / delete)'), '', '#/admin/courses'); add(t('admin'), L('Nama sekolah', 'School name'), '', '#/admin/school'); }
    add('Menu', 'Chat', '', '#/chat');
    add('Menu', L('Kartu hijau & merah', 'Green & red cards'), '', '#/cards');
    add(L('Akademik', 'Academics'), L('Akademik', 'Academics'), '', '#/academics');
    if (isT()) add(L('Akademik', 'Academics'), L('Rencana Pembelajaran (Lesson Plan)', 'Lesson Plans'), '', '#/lesson-plans');
    add(L('Akademik', 'Academics'), L('Rapor (Term Report)', 'Term Reports'), '', '#/reports');
    add(L('Akademik', 'Academics'), 'Diploma Track', '', '#/diploma');
    add(L('Akademik', 'Academics'), L('Klub / Ekskul', 'Clubs'), '', '#/clubs');
    (S.data.lessonPlans || []).forEach((p) => add(L('Rencana Pembelajaran', 'Lesson Plans'), p.title, p.date || '', '#/lesson-plans'));
    add('Menu', t('settings'), '', '#/settings');
    const tabs = isT() ? [['stream', 'stream'], ['syllabus', 'syllabus'], ['assessments', 'assessments'], ['gradebook', 'gradebook'], ['attendance', 'attendance'], ['journals', 'journals'], ['students', 'students'], ['360', 'c360']]
      : [['stream', 'stream'], ['syllabus', 'syllabus'], ['assessments', 'assessments'], ['grades', 'grades'], ['attendance', 'attendance']];
    (S.data.courses || []).filter((c) => !c.archived).forEach((c) => tabs.forEach(([k, l]) => add(t('courses'), `${c.subject} ${c.classes} · ${t(l)}`, '', `#/c/${c.id}/${k}`)));
    (S.data.assessments || []).forEach((a) => { const c = S.data.byId[a.course_id]; if (c) add(t('assessments'), a.title, `${c.subject} ${c.classes}`, `#/c/${c.id}/a/${a.id}`); });
    if (S.user.admin) (S.data.students || []).forEach((s) => add(t('students'), s.name, s['class'] || '', `#/students?q=${encodeURIComponent(s.name)}`));
    const m = modal(`<input id="pq" placeholder="${t('searchMenu')}" autocomplete="off"><div class="list" id="pl"></div>`);
    m.el.classList.add('pal');
    let sel = 0, shown = [];
    const draw = () => {
      const q = $('#pq', m.el).value.toLowerCase().trim();
      const words = q.split(/\s+/).filter(Boolean);
      shown = items.filter((it) => words.every((w) => (it.label + ' ' + it.hint + ' ' + it.grp).toLowerCase().includes(w))).slice(0, 40);
      sel = Math.min(sel, Math.max(shown.length - 1, 0));
      let last = '';
      $('#pl', m.el).innerHTML = shown.map((it, i) => { const g = it.grp !== last ? `<div class="grp">${esc(it.grp.toUpperCase())}</div>` : ''; last = it.grp; return `${g}<div class="opt ${i === sel ? 'on' : ''}" data-i="${i}"><span>${esc(it.label)}</span><span>${esc(it.hint)}</span></div>`; }).join('') || `<div class="empty">${t('noData')}</div>`;
      $$('.opt', m.el).forEach((o) => (o.onclick = () => go(shown[+o.dataset.i])));
    };
    const go = (it) => { if (!it) return; m.close(); location.hash = it.href; };
    $('#pq', m.el).oninput = () => { sel = 0; draw(); };
    $('#pq', m.el).onkeydown = (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); draw(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
      if (e.key === 'Enter') go(shown[sel]);
    };
    draw();
    $('#pq', m.el).focus();
  }
  App.palette = palette;
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } });

  /* ---------------- routes ---------------- */
  async function need() {
    if (!LS.get('token', '')) { location.hash = '#/login'; return false; }
    if (!S.data && App.loadCached()) {
      // Show the saved copy now, refresh quietly, redraw when the fresh data arrives (unless a dialog is open).
      App.load().then(() => { if (!document.querySelector('.mback') && !document.activeElement.matches('input,textarea,select')) App.render(); }).catch(() => {});
      return true;
    }
    if (!S.data) {
      $('#app').innerHTML = App.loader();
      try { await App.load(); } catch (e) { toast(e.message, true); if (!LS.get('token', '')) return false; $('#app').innerHTML = `<div class="boot">${esc(e.message)} <a href="#/login">${t('login')}</a></div>`; return false; }
    }
    return true;
  }
  const guard = (fn) => async (...args) => { if (await need()) fn(...args); };

  on('/login', () => { if (LS.get('token', '') && S.data) { location.hash = '#/'; return; } authPage('login'); });
  on('/register', () => authPage('register'));
  on('/', guard(() => (isT() ? Teacher.home() : Student.home())));
  on('/students', guard(() => (S.user.admin ? Teacher.studentsAdmin() : (location.hash = '#/'))));
  on('/students\\?q=(.*)', guard((q) => { if (!S.user.admin) return (location.hash = '#/'); Teacher.studentsAdmin(); const i = $('#q'); if (i) { i.value = q; i.dispatchEvent(new Event('input')); } }));
  on('/admin', guard(() => Admin.page()));
  on('/admin/courses', guard(() => Admin.coursesPage()));
  on('/admin/school', guard(() => Admin.schoolPage()));
  on('/courses', guard(() => Schedule.coursesPage()));
  on('/timetable', guard(() => Schedule.timetable()));
  on('/calendar', guard(() => Schedule.calendar()));
  on('/settings', guard(() => Teacher.settings()));
  on('/academics', guard(() => Academics.landing()));
  on('/lesson-plans', guard(() => Academics.lessonPlans()));
  on('/reports', guard(() => Academics.reports()));
  on('/diploma', guard(() => Academics.diploma()));
  on('/clubs', guard(() => Academics.clubs()));
  on('/cards', guard(() => Cards.page()));
  on('/chat', guard(() => Chat.page()));
  on('/chat/(.+)', guard((id) => Chat.page(id)));
  on('/c/:id', guard((id) => Teacher.stream(id)));
  on('/c/:id/a/:aid', guard((id, aid) => Teacher.grading(id, aid)));
  on('/c/:id/a/:aid/s/:sid', guard((id, aid, sid) => Teacher.gradeOne(id, aid, sid)));
  on('/c/:id/:tab', guard((id, tab) => {
    const T = {
      stream: Teacher.stream, syllabus: Teacher.syllabus, assessments: isT() ? Teacher.assessments : Student.assessments,
      gradebook: isT() ? Gradebook.gradebook : Student.grades, grades: Student.grades, attendance: Meetings.attendance,
      journals: isT() ? Meetings.journals : Teacher.stream, students: isT() ? Teacher.roster : Teacher.stream, score: isT() ? (id2) => Academics.reports(id2) : Teacher.stream, 360: isT() ? C360.c360 : Teacher.stream,
    };
    (T[tab] || Teacher.stream)(id);
    window.scrollTo(0, 0);
  }));

  render();
})();
