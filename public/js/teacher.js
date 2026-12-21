/* Teacher pages: layout, home, students admin, settings, stream, syllabus, assessments, grading, roster. */
(function () {
  const { esc, linkify, $, $$, t, TYPES, typeLabel, fmtDate, toLocalInput, fromLocalInput, ago, api, readFile, toast, modal, confirmBox, busy, S, upsert, drop } = App;
  const C = Calc;
  const D = () => S.data;
  const app = () => $('#app');

  /* ---------------- layout ---------------- */
  const { icon, initials, greet, subjIcon } = App;
  function pendingCount() { return S.adminUsers ? S.adminUsers.filter((u) => u.status === 'pending').length : 0; }

  function notifications() {
    const u = S.user, list = [];
    const L = (id, en) => (App.lang() === 'id' ? id : en);
    if (u.role === 'teacher') {
      const pend = pendingCount();
      if (pend) list.push([`#/admin`, 'shield', `${pend} ${L('pendaftaran guru menunggu persetujuan', 'teacher sign-ups waiting')}`]);
      (D().courses || []).filter((c) => !c.archived).forEach((c) => C.courseAssessments(c.id).forEach((a) => {
        const n = C.assignedStudents(a).filter((s) => C.subOf(a.id, s.id) && !C.scoreOf(a.id, s.id)).length;
        if (n) list.push([`#/c/${c.id}/a/${a.id}`, 'file', `${n} ${L('kiriman belum dinilai', 'to mark')}: ${a.title} (${c.classes || c.subject})`]);
      }));
    } else {
      const soon = Date.now() + 3 * 864e5;
      (D().assessments || []).forEach((a) => { if (a.deadline_at && new Date(a.deadline_at) > new Date() && new Date(a.deadline_at) < soon && !C.subOf(a.id, u.id) && a.require_submit !== false) list.push([`#/c/${a.course_id}/a/${a.id}`, 'clock', `${L('Tenggat', 'Due')} ${fmtDate(a.deadline_at, true)}: ${a.title}`]); });
      (D().cards || []).filter((c) => Date.now() - new Date(c.created_at) < 7 * 864e5).forEach((c) => list.push(['#/cards', 'flag', `${c.type === 'green' ? '🟩' : '🟥'} ${c.category} (${c.type === 'green' ? '+' : '-'}${c.points})`]));
    }
    const today = App.today(), in3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    (D().calendar || []).filter((e) => e.start >= today && e.start <= in3).forEach((e) => list.push(['#/calendar', 'calendar', `${fmtDate(e.start)}: ${e.title}`]));
    return list;
  }

  function dropdown(anchor, html, cls) {
    const old = $('.cdrop'); if (old) { const same = old.dataset.for === anchor.id; old.remove(); if (same) return null; }
    const r = anchor.getBoundingClientRect();
    const m = document.createElement('div');
    m.className = 'umenu cdrop ' + (cls || '');
    m.dataset.for = anchor.id;
    const right = r.left > innerWidth / 2;
    m.style.cssText = `position:fixed;top:${r.bottom + 6}px;${right ? `right:${Math.max(8, innerWidth - r.right)}px;left:auto` : `left:${Math.max(8, r.left)}px;right:auto`};max-height:70vh;overflow:auto;min-width:260px;max-width:360px`;
    m.innerHTML = html;
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
    $$('a', m).forEach((x) => x.addEventListener('click', () => m.remove()));
    return m;
  }

  function shell(inner, active) {
    const u = S.user || {};
    const teacher = u.role === 'teacher';
    const L = (id, en) => (App.lang() === 'id' ? id : en);
    const all = (D().courses || []).filter((c) => !c.archived);
    const courses = all.filter((c) => c.kind !== 'club'), clubs = all.filter((c) => c.kind === 'club');
    const cur = D().byId && D().byId[active];
    const isAcad = ['lessonplans', 'reports', 'diploma', 'clubs'].includes(active) || (cur && cur.kind === 'club');
    const menu = [
      ['#/', 'home', t('dashboard'), active === 'home'],
      u.admin ? ['#/students', 'users', t('students'), active === 'students'] : null,
      ['#/courses', 'book', t('courses'), active === 'courses' || (cur && cur.kind !== 'club'), 'm-courses'],
      ['#/academics', 'syllabus', L('Akademik', 'Academics'), isAcad, 'm-acad'],
      ['#/calendar', 'calendar', t('calendar'), active === 'calendar' || active === 'timetable', 'm-cal'],
      ['#/cards', App.cardIcon('both'), L('Kartu', 'Cards'), active === 'cards'],
      ['#/chat', 'chat', 'Chat', active === 'chat'],
      u.admin ? ['#/admin', 'shield', t('admin'), active === 'admin', '', pendingCount()] : null,
    ].filter(Boolean);
    const notes = notifications();
    app().innerHTML = `
      <header class="top">
        <a class="brand" href="#/"><span class="logo"><img src="img/icon-64.png" alt=""></span><span class="bn">${esc(App.school() || App.CFG.APP_NAME || 'AftaLMS')}</span></a>
        <div class="search" id="srch" role="button" tabindex="0">${icon('search')}<span>${t('searchMenu')}</span><span class="kbd">Ctrl K</span></div>
        <span class="sp"></span>
        <button class="tchip" id="term" title="${L('Semester aktif', 'Active term')}">${icon('calendar')}<span>${esc(D().activeTerm || L('Atur semester', 'Set term'))}</span> <span class="small">${App.lang().toUpperCase()}</span> ▾</button>
        <a class="tico" href="#/chat" title="Chat">${icon('chat')}<span class="nb" id="chatbadge" ${S.chatUnread ? '' : 'hidden'}>${S.chatUnread || ''}</span></a>
        <button class="tico" id="bell" title="${L('Notifikasi', 'Notifications')}">${icon('bell')}${notes.length ? `<span class="nb">${notes.length}</span>` : ''}</button>
        ${App.av(u, 'me', `id="av" title="${esc(u.name || '')}"`)}
      </header>
      <nav class="menubar">
        ${menu.map(([h, ic, l, on, id, n]) => `<a href="${h}" class="${on ? 'on' : ''}" ${id ? `id="${id}"` : ''}>${ic.startsWith('<') ? ic : icon(ic)}${l}${id ? ' <span class="small muted">▾</span>' : ''}${n ? ` <span class="badge">${n}</span>` : ''}</a>`).join('')}
      </nav>
      <main class="wrap" id="main">${inner}</main>
      <nav class="bnav">
        <a href="#/" class="${active === 'home' ? 'on' : ''}">${icon('home')}<span>${t('dashboard')}</span></a>
        <a href="#/courses" class="${active === 'courses' || (cur && cur.kind !== 'club') ? 'on' : ''}">${icon('book')}<span>${t('courses')}</span></a>
        <a href="#/timetable" class="${active === 'timetable' || active === 'calendar' ? 'on' : ''}">${icon('calendar')}<span>${L('Jadwal', 'Schedule')}</span></a>
        <a href="#/chat" class="${active === 'chat' ? 'on' : ''}">${icon('chat')}<span>Chat</span>${S.chatUnread ? `<i class="nb">${S.chatUnread}</i>` : ''}</a>
        <button id="bmore" class="${['cards', 'lessonplans', 'reports', 'diploma', 'clubs', 'students', 'admin', 'settings'].includes(active) || isAcad ? 'on' : ''}">${icon('more')}<span>${L('Lainnya', 'More')}</span></button>
      </nav>`;
    $('#bmore').onclick = () => {
      const items = [[`#/cards`, App.cardIcon('both'), L('Kartu hijau & merah', 'Green & red cards')], ['#/calendar', icon('calendar'), L('Kalender akademik', 'Academic calendar')],
        teacher ? ['#/lesson-plans', icon('journal'), L('Rencana Pembelajaran', 'Lesson Plans')] : null, ['#/reports', icon('file'), L('Rapor', 'Term Reports')], ['#/diploma', icon('target'), 'Diploma Track'], ['#/clubs', icon('users'), L('Klub / Ekskul', 'Clubs')],
        u.admin ? ['#/students', icon('users'), t('students')] : null, u.admin ? ['#/admin', icon('shield'), t('admin')] : null, ['#/settings', icon('settings'), t('settings')]].filter(Boolean);
      const m = App.modal(`<h2>${L('Menu', 'Menu')}</h2><div class="sheetgrid">${items.map(([h, ic, l]) => `<a href="${h}" data-close>${ic}<span>${l}</span></a>`).join('')}</div>`);
      $$('a', m.el).forEach((a) => a.addEventListener('click', () => m.close()));
    };
    $('#srch').onclick = () => App.palette();
    $('#m-courses').onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      dropdown(e.currentTarget, `<div class="h"><b>${teacher ? L('Kelas yang saya ajar', 'Courses I teach') : t('myCourses')}</b> <span class="muted small">(${courses.length})</span></div>` +
        (courses.map((c) => `<a href="#/c/${c.id}/stream"><span>${subjIcon(c.subject)}</span><span><b>${esc(c.subject)}</b><br><span class="small muted">${esc(c.classes)}</span></span></a>`).join('') || `<div class="small muted" style="padding:10px">${t('noData')}</div>`) +
        `<a href="#/courses" style="border-top:1px solid var(--line);margin-top:4px">${icon('book')}${L('Lihat semua kelas', 'All courses')}</a>`);
    };
    $('#m-acad').onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      dropdown(e.currentTarget, [teacher ? ['#/lesson-plans', 'journal', L('Rencana Pembelajaran', 'Lesson Plans')] : null, ['#/reports', 'file', L('Rapor (Term Reports)', 'Term Reports')], ['#/diploma', 'target', 'Diploma Track'], ['#/clubs', 'users', L('Klub / Ekskul', 'Clubs') + (clubs.length ? ` <span class="small muted">(${clubs.length})</span>` : '')]]
        .filter(Boolean).map(([h, ic, l]) => `<a href="${h}">${icon(ic)}${l}</a>`).join(''));
    };
    $('#m-cal').onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      dropdown(e.currentTarget, `<a href="#/timetable">${icon('clock')}${L('Jadwal pelajaran', 'Timetable')}</a><a href="#/calendar">${icon('calendar')}${L('Kalender akademik', 'Academic calendar')}</a>`);
    };
    $('#bell').onclick = (e) => {
      e.stopPropagation();
      dropdown(e.currentTarget, `<div class="h"><b>${L('Notifikasi', 'Notifications')}</b></div>` + (notes.map(([h, ic, txt]) => `<a href="${h}">${icon(ic)}<span class="small">${esc(txt)}</span></a>`).join('') || `<div class="small muted" style="padding:10px">${L('Tidak ada notifikasi.', 'No notifications.')}</div>`));
    };
    $('#term').onclick = (e) => {
      e.stopPropagation();
      const m = dropdown(e.currentTarget, `<div class="h"><b>${L('Semester aktif', 'Active term')}</b><div class="small muted">${esc(D().activeTerm || '–')}</div></div>
        ${u.admin ? `<div style="padding:8px"><input id="termin" value="${esc(D().activeTerm || '')}" placeholder="Semester 1 - 2027/2028"><button class="pri sm" id="termok" style="margin-top:6px">${t('save')}</button></div>` : ''}
        <div style="padding:6px 8px" class="row"><button class="sm" data-lg="id">ID</button><button class="sm" data-lg="en">EN</button></div>`);
      if (!m) return;
      $$('[data-lg]', m).forEach((b) => (b.onclick = () => { App.setLang(b.dataset.lg); m.remove(); App.render(); }));
      const ok = $('#termok', m);
      if (ok) ok.onclick = (ev) => busy(ev.target, async () => { const r = await api('setActiveTerm', { term: $('#termin', m).value }); D().activeTerm = r.activeTerm; m.remove(); App.render(); });
    };
    $('#av').onclick = (e) => {
      e.stopPropagation();
      const m = dropdown(e.currentTarget, `<div class="h"><b>${esc(u.name || '')}</b><div class="small muted">${esc(u.email || u.username || '')}</div><div style="margin-top:6px"><span class="chip">${u.role === 'teacher' ? t('teacher') : t('student')}</span>${u.admin ? ` <span class="chip ok">${t('admin')}</span>` : ''}</div></div>
        <a href="#/settings">${icon('settings')}${t('settings')}</a><button id="rf">${icon('refresh')}${t('refresh')}</button><button id="lo">${icon('logout')}${t('logout')}</button>`);
      if (!m) return;
      $('#rf', m).onclick = async () => { m.remove(); await App.load(); App.render(); toast(t('saved')); };
      $('#lo', m).onclick = () => { m.remove(); App.LS.del('token'); App.clearCache(); S.data = null; S.adminUsers = null; location.hash = '#/login'; };
    };
    return $('#main');
  }

  function courseTitle(c) { return `${esc(c.subject)} <span class="muted">· ${esc(c.classes)}</span>`; }

  function courseShell(c, tab, inner) {
    const teacher = S.user.role === 'teacher';
    const club = c.kind === 'club';
    const tabs = club
      ? (teacher ? [['stream', 'stream', 'stream'], ['students', 'members', 'user'], ['attendance', 'attendance', 'calendar'], ['score', 'score', 'star']] : [['stream', 'stream', 'stream'], ['attendance', 'attendance', 'calendar']])
      : teacher
      ? [['stream', 'stream', 'stream'], ['syllabus', 'syllabus', 'syllabus'], ['assessments', 'assessments', 'file'], ['gradebook', 'gradebook', 'star'], ['attendance', 'attendance', 'calendar'], ['journals', 'journals', 'journal'], ['students', 'students', 'user'], ['360', 'c360', 'target']]
      : [['stream', 'stream', 'stream'], ['syllabus', 'syllabus', 'syllabus'], ['assessments', 'assessments', 'file'], ['grades', 'grades', 'chart'], ['attendance', 'attendance', 'calendar']];
    const teacherName = teacher ? S.user.name : (c.teacher_name || '');
    return shell(`
      <div class="cbanner"><div class="ccardh"><div class="ico">${subjIcon(c.subject)}</div><div><div class="t">${esc(c.subject)}</div>
        <div class="m">${icon('book')} ${club ? (App.lang() === 'id' ? 'Klub / Ekskul' : 'Club') : (App.lang() === 'id' ? 'Kelas' : 'Class')} ${esc(c.classes)}</div><div class="m">${icon('user')} ${esc(teacherName)}</div></div></div></div>
      <div class="chead"><nav class="tabs">${tabs.map(([k, l, ic]) => `<a href="#/c/${c.id}/${k}" class="${tab === k ? 'on' : ''}">${icon(ic)}${t(l)}</a>`).join('')}</nav>
        <div class="tools noprint">${teacher ? `<select id="jump">${D().courses.filter((x) => !x.archived).map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.subject)} · ${esc(x.classes)}</option>`).join('')}</select>` : ''}</div></div>
      <div id="cbody">${inner || ''}</div>`, c.id);
  }
  function bindJump(tab) {
    const j = $('#jump');
    if (j) j.onchange = () => { location.hash = `#/c/${j.value}/${tab}`; };
  }

  function getCourse(id) {
    const c = D().byId[id];
    if (!c) throw new Error('Course not found');
    return c;
  }

  function resList(list) {
    if (!list || !list.length) return '';
    return `<div class="res">${list.map((r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${r.type === 'file' ? '📄' : '🔗'} ${esc(r.name || r.url)}</a>`).join('')}</div>`;
  }

  /* resources editor used in assessment and topic forms */
  function resEditor(root, initial) {
    let list = (initial || []).slice();
    const box = $('.reslist', root);
    const draw = () => {
      box.innerHTML = list.map((r, i) => `<div class="row small" style="margin:4px 0">${r.type === 'file' ? '📄' : '🔗'} <a href="${esc(r.url)}" target="_blank">${esc(r.name || r.url)}</a> <button type="button" class="sm danger" data-i="${i}">✕</button></div>`).join('');
      $$('button[data-i]', box).forEach((b) => (b.onclick = () => { list.splice(+b.dataset.i, 1); draw(); }));
    };
    draw();
    $('.addlink', root).onclick = () => {
      const url = prompt('URL');
      if (!url) return;
      const name = prompt(t('title'), url) || url;
      list.push({ type: 'link', name, url: /^https?:/.test(url) ? url : 'https://' + url });
      draw();
    };
    const fileIn = $('.addfile', root);
    fileIn.onchange = async () => {
      for (const f of fileIn.files) {
        try {
          toast(t('saving'));
          const up = await api('upload', await readFile(f));
          list.push(up); draw();
        } catch (e) { toast(e.message, true); }
      }
      fileIn.value = '';
    };
    return () => list;
  }
  const resBlock = () => `<div class="field"><label>${t('resources')}</label><div class="reslist"></div>
    <div class="row"><button type="button" class="sm addlink">+ ${t('addLink')}</button><label class="btn sm" style="margin:0;font-weight:400">+ ${t('addFile')}<input type="file" class="addfile" multiple hidden></label></div></div>`;

  /* ---------------- home ---------------- */
  function courseForm(c, preset) {
    const admin = !!S.user.admin;
    const L2 = (a, b) => (App.lang() === 'id' ? a : b);
    c = c || Object.assign({ kkm: 75, lessons_per_week: 2, teacher_id: S.user.id, kind: 'course', term: D().activeTerm || '' }, preset || {});
    if (!c.id && !admin) return toast(L2('Kelas dibuat oleh admin.', 'Courses are created by the admin.'), true);
    const teachers = (D().teachers || []).slice().sort((a, b) => a.name.localeCompare(b.name));
    const m = modal(`<h2>${c.id ? t('edit') : (c.kind === 'club' ? L2('Klub baru', 'New club') : t('newCourse'))}</h2>
      <div class="f2"><div class="field"><label>${c.kind === 'club' ? L2('Nama klub', 'Club name') : t('subject')}</label><input id="f-sub" value="${esc(c.subject || '')}" placeholder="${c.kind === 'club' ? 'Robotics Club' : 'Informatika'}"></div>
      <div class="field"><label>${t('classes')}</label><input id="f-cls" value="${esc(c.classes || '')}" placeholder="7 A"></div></div>
      ${admin ? `<div class="f2"><div class="field"><label>${L2('Guru pengampu', 'Teacher')}</label><select id="f-tch">${teachers.map((x) => `<option value="${x.id}" ${x.id === c.teacher_id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
        <div class="field"><label>${L2('Jenis', 'Type')}</label><select id="f-kind"><option value="course">${L2('Mata pelajaran', 'Subject course')}</option><option value="club" ${c.kind === 'club' ? 'selected' : ''}>${L2('Klub / ekskul', 'Club')}</option></select></div></div>` : ''}
      <div class="f3"><div class="field"><label>${t('grade')}</label><input id="f-grade" value="${esc(c.grade || '')}" placeholder="7"></div>
      <div class="field"><label>${t('kkm')}</label><input id="f-kkm" type="number" value="${esc(c.kkm)}"></div>
      <div class="field"><label>${t('lpw')}</label><input id="f-lpw" type="number" value="${esc(c.lessons_per_week)}"></div></div>
      <div class="field"><label>${t('term')}</label><input id="f-term" value="${esc(c.term || '')}" placeholder="Semester 1 2027/2028"></div>
      ${admin && !c.id ? App.sw('id="f-enr" checked', true, L2('Langsung masukkan semua siswa dengan kelas yang sama (mis. semua siswa 7 A)', 'Add every student of the same class right away (e.g. all of 7 A)')) : ''}
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="f-save">${t('save')}</button></div>`);
    $('#f-save', m.el).onclick = (e) => busy(e.target, async () => {
      const body = { course: { id: c.id, subject: $('#f-sub', m.el).value, classes: $('#f-cls', m.el).value, grade: $('#f-grade', m.el).value, kkm: $('#f-kkm', m.el).value, lessons_per_week: $('#f-lpw', m.el).value, term: $('#f-term', m.el).value } };
      if (admin) { body.course.teacher_id = $('#f-tch', m.el).value; body.course.kind = $('#f-kind', m.el).value; body.enrollClass = !c.id && $('#f-enr', m.el).checked; }
      await api('saveCourse', body);
      m.close(); await App.load(); App.render(); toast(t('saved'));
    });
  }

  /** Toggle every student in or out of a course; each switch saves at once. */
  function membersForm(course, enrolled, after) {
    const L2 = (a, b) => (App.lang() === 'id' ? a : b);
    const on = new Set(enrolled);
    const all = (D().students || []).filter((s) => s.active !== false || on.has(s.id)).sort((a, b) => String(a['class'] || '~').localeCompare(String(b['class'] || '~')) || a.name.localeCompare(b.name));
    const groups = {};
    all.forEach((s) => (groups[s['class'] || L2('Tanpa kelas', 'No class')] = groups[s['class'] || L2('Tanpa kelas', 'No class')] || []).push(s));
    const same = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const mine = Object.keys(groups).sort((a, b) => (String(course.classes).split(/[,;]/).map(same).includes(same(a)) ? -1 : 0) - (String(course.classes).split(/[,;]/).map(same).includes(same(b)) ? -1 : 0) || a.localeCompare(b));
    const m = modal(`<h2>${L2('Anggota kelas', 'Course members')}</h2><p class="muted">${esc(course.subject)} · ${esc(course.classes || '')} — <b id="mc">${on.size}</b> ${t('students').toLowerCase()}</p>
      <div class="row" style="margin-bottom:10px"><input id="mq" placeholder="${t('search')}" style="flex:1">${App.sw('id="monly"', false, L2('Hanya yang masuk', 'Members only'))}<button id="nw">+ ${L2('Siswa baru', 'New student')}</button><button id="im">${t('importStudents')}</button></div>
      <div class="mlist">${mine.map((g) => `<div class="mg" data-g="${esc(g)}"><div class="mgh"><b>${esc(g)}</b><span class="small muted">${groups[g].length}</span><span class="grow"></span>${App.sw(`data-all="${esc(g)}"`, groups[g].every((s) => on.has(s.id)), L2('Semua', 'All'), 'sm')}</div>
        ${groups[g].map((s) => `<div class="mrow" data-q="${esc((s.name + ' ' + (s.nis || '') + ' ' + (s['class'] || '')).toLowerCase())}" data-s="${s.id}">${App.av(s, 'sm')}<span class="grow">${esc(s.name)} <span class="small muted">${esc(s.nis || '')}</span></span>${App.sw(`data-id="${s.id}"`, on.has(s.id))}</div>`).join('')}</div>`).join('') || `<p class="muted">${t('noData')}</p>`}</div>
      <div class="foot"><span class="small muted grow">${L2('Setiap tombol langsung tersimpan.', 'Each switch saves immediately.')}</span><button class="pri" data-close>${L2('Selesai', 'Done')}</button></div>`, { wide: true });
    let changed = false;
    const count = () => { $('#mc', m.el).textContent = on.size; };
    const filter = () => { const q = $('#mq', m.el).value.toLowerCase(), only = $('#monly', m.el).checked; $$('.mrow', m.el).forEach((r) => { r.hidden = (q && !r.dataset.q.includes(q)) || (only && !on.has(r.dataset.s)); }); $$('.mg', m.el).forEach((g) => { g.hidden = !$$('.mrow', g).some((r) => !r.hidden); }); };
    $('#mq', m.el).oninput = filter; $('#monly', m.el).onchange = filter;
    $('#nw', m.el).onclick = () => { m.close(); studentForm(null, course.id); };
    $('#im', m.el).onclick = () => { m.close(); importForm(course.id); };
    const syncAll = (g) => { const box = $(`[data-all="${CSS.escape(g)}"]`, m.el); if (box) box.checked = groups[g].every((s) => on.has(s.id)); };
    const setMany = async (ids, val, inputs) => {
      inputs.forEach((x) => { x.disabled = true; x.closest('.sw').classList.add('wait'); });
      try {
        if (val) await api('enroll', { courseId: course.id, studentIds: ids }); else await api('unenroll', { courseId: course.id, studentIds: ids });
        ids.forEach((id) => (val ? on.add(id) : on.delete(id))); changed = true;
      } catch (err) { toast(err.message, true); }
      inputs.forEach((x) => { x.disabled = false; x.checked = on.has(x.dataset.id); x.closest('.sw').classList.remove('wait'); });
      Object.keys(groups).forEach(syncAll); count();
    };
    $$('[data-id]', m.el).forEach((x) => (x.onchange = () => setMany([x.dataset.id], x.checked, [x])));
    $$('[data-all]', m.el).forEach((x) => (x.onchange = () => {
      const g = x.dataset.all; const ids = groups[g].map((s) => s.id).filter((id) => on.has(id) !== x.checked);
      if (!ids.length) return;
      setMany(ids, x.checked, ids.map((id) => $(`[data-id="${id}"]`, m.el)).concat([x]).filter(Boolean));
    }));
    $('[data-close]', m.el).addEventListener('click', async () => { if (changed) { await App.load(); if (after) after(); else App.render(); } });
  }

  function home() {
    const list = D().courses.filter((c) => c.kind !== 'club').sort((a, b) => (a.grade + a.subject + a.classes).localeCompare(b.grade + b.subject + b.classes));
    const active = list.filter((c) => !c.archived), arch = list.filter((c) => c.archived);
    let toMarkAll = 0, riskAll = 0, noJournal = 0;
    const card = (c) => {
      const studs = C.courseStudents(c.id);
      const st = studs.map((s) => C.studentStatus(c, s.id).status);
      const risk = st.filter((x) => x === 'risk').length, watch = st.filter((x) => x === 'watch').length;
      const toMark = C.courseAssessments(c.id).reduce((m, a) => m + C.assignedStudents(a).filter((s) => C.subOf(a.id, s.id) && !C.scoreOf(a.id, s.id)).length, 0);
      if (!c.archived) { toMarkAll += toMark; riskAll += risk; noJournal += (D().meetings || []).filter((m) => m.course_id === c.id && !String(m.journal || '').trim()).length; }
      return `<a class="card ccard" href="#/c/${c.id}/stream"><div class="top2"><div class="ico">${subjIcon(c.subject)}</div><div><div class="s">${esc(c.subject)}</div><div class="muted small">${esc(c.classes)}${c.term ? ' · ' + esc(c.term) : ''}</div></div></div>
        <div class="row small" style="margin-top:12px;color:var(--muted)">${studs.length} ${t('students').toLowerCase()} · ${C.courseAssessments(c.id).length} ${t('assessments').toLowerCase()}</div>
        <div class="row small" style="margin-top:8px">${risk ? `<span class="chip bad">${risk} at risk</span>` : ''}${watch ? `<span class="chip warn">${watch} watch</span>` : ''}${toMark ? `<span class="chip">${toMark} ${App.lang() === 'id' ? 'perlu dinilai' : 'to mark'}</span>` : ''}${!risk && !watch && !toMark ? '<span class="chip ok">OK</span>' : ''}</div></a>`;
    };
    const cards = active.map(card).join('');
    const archCards = arch.map(card).join('');
    const pend = pendingCount();
    const d = new Date().toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    shell(`<div class="hero"><div class="d">${d}</div><h1>${greet()}, ${esc(S.user.name)}</h1>
        <div class="row"><span class="chip">${t('teacher')}</span>${S.user.admin ? `<span class="chip ok">${t('admin')}</span>` : ''}<span class="muted">${active.length} ${t('courses').toLowerCase()} · ${toMarkAll} ${App.lang() === 'id' ? 'kiriman perlu dinilai' : 'submissions to mark'} · ${noJournal} ${App.lang() === 'id' ? 'jurnal kosong' : 'empty journals'}</span></div></div>
      <div class="cols dash"><div class="stack">${Schedule.todayCard()}<div class="card"><div class="ch"><span class="ic">${icon('book')}</span><h3>${t('myCourses')}</h3><span class="grow"></span><button class="pri sm" id="new">${icon('plus')}${t('newCourse')}</button></div>
        ${active.length ? `<div class="grid">${cards}</div>` : `<div class="empty">${App.lang() === 'id' ? 'Belum ada kelas. Buat kelas pertama, lalu tambahkan siswa atau bagikan kode kelas.' : 'No courses yet. Create one, then add students or share the class code.'}</div>`}
        ${arch.length ? `<h3 style="margin-top:22px" class="muted">${t('archived')}</h3><div class="grid">${archCards}</div>` : ''}</div></div>
      <div class="stack">${Schedule.agendaCard()}<div class="card"><div class="ch"><span class="ic">${icon('bolt')}</span><h3>${t('quickActions')}</h3></div><div class="qa">
        <button id="qa1"><span class="ic">${icon('plus')}</span>${t('newCourse')}</button><a href="${S.user.admin ? '#/students' : '#/courses'}"><span class="ic">${icon('users')}</span>${t('importStudents')}</a><button id="qag" class="qcard g"><span class="ic">${App.cardIcon('green')}</span>${App.lang() === 'id' ? 'Kartu hijau' : 'Green card'}</button><button id="qar" class="qcard r"><span class="ic">${App.cardIcon('red')}</span>${App.lang() === 'id' ? 'Kartu merah' : 'Red card'}</button><a href="#/chat"><span class="ic">${icon('chat')}</span>Chat</a>
        ${S.user.admin ? `<a href="#/admin"><span class="ic">${icon('shield')}</span>${t('admin')}${pend ? ` <span class="chip bad">${pend}</span>` : ''}</a>` : ''}<a href="#/settings"><span class="ic">${icon('settings')}</span>${t('settings')}</a></div></div>
        <div class="card"><div class="ch"><span class="ic">${icon('flag')}</span><h3>${App.lang() === 'id' ? 'Perlu ditindaklanjuti' : 'To follow up'}</h3></div>
        ${[pend ? `<a href="#/admin">${pend} ${App.lang() === 'id' ? 'pendaftaran guru menunggu persetujuan' : 'teacher sign-ups waiting for approval'}</a>` : '', toMarkAll ? `${toMarkAll} ${App.lang() === 'id' ? 'kiriman belum dinilai' : 'submissions not marked yet'}` : '', riskAll ? `${riskAll} ${App.lang() === 'id' ? 'siswa At risk (lihat Course 360)' : 'students at risk (see Course 360)'}` : '', noJournal ? `${noJournal} ${App.lang() === 'id' ? 'jurnal mengajar kosong' : 'empty teaching journals'}` : ''].filter(Boolean).map((x) => `<div style="margin-bottom:8px">• ${x}</div>`).join('') || `<p class="muted">${App.lang() === 'id' ? 'Semua beres.' : 'All clear.'}</p>`}</div></div></div>`, 'home');
    const nb = $('#new'); if (nb) { if (S.user.admin) nb.onclick = () => courseForm(); else nb.remove(); }
    const q1 = $('#qa1'); if (q1) { if (S.user.admin) q1.onclick = () => courseForm(); else q1.remove(); }
    $('#qag').onclick = () => Cards.giveForm('green');
    $('#qar').onclick = () => Cards.giveForm('red');
    Schedule.bindToday();
  }

  /* ---------------- students admin ---------------- */
  function credModal(creds) {
    if (!creds || !creds.length) return;
    const m = modal(`<h2>${t('credentials')}</h2><p class="muted small">${App.lang() === 'id' ? 'PIN hanya ditampilkan sekarang. Cetak atau salin sebelum menutup.' : 'PINs are shown only now. Print or copy them before closing.'}</p>
      <div class="tbl"><table><thead><tr><th>${t('name')}</th><th>${t('cls')}</th><th>${t('username')}</th><th>PIN</th></tr></thead><tbody>
      ${creds.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c['class'] || '')}</td><td><b>${esc(c.username)}</b></td><td><b>${esc(c.pin)}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="small muted">${esc(location.origin + location.pathname)}</p>
      <div class="foot"><button id="cp">Copy</button><button id="pr">${t('print')}</button><button class="pri" data-close>${t('close')}</button></div>`, { wide: true });
    $('#cp', m.el).onclick = () => { navigator.clipboard.writeText(creds.map((c) => [c.name, c['class'] || '', c.username, c.pin].join('\t')).join('\n')); toast('Copied'); };
    $('#pr', m.el).onclick = () => {
      const w = window.open('', '_blank');
      w.document.write(`<title>${t('credentials')}</title><style>body{font-family:sans-serif}div{display:inline-block;width:46%;border:1px dashed #999;margin:6px;padding:10px}</style>` +
        creds.map((c) => `<div><b>${esc(c.name)}</b> (${esc(c['class'] || '')})<br>${esc(location.origin + location.pathname)}<br>Username: <b>${esc(c.username)}</b><br>PIN: <b>${esc(c.pin)}</b></div>`).join(''));
      w.document.close(); w.print();
    };
  }

  function studentForm(s, courseId) {
    s = s || {};
    const m = modal(`<h2>${s.id ? t('edit') : t('addStudent')}</h2>
      <div class="field"><label>${t('name')}</label><input id="s-name" value="${esc(s.name || '')}"></div>
      <div class="f2"><div class="field"><label>${t('nis')}</label><input id="s-nis" value="${esc(s.nis || '')}"></div>
      <div class="field"><label>${t('cls')}</label><input id="s-cls" value="${esc(s['class'] || '')}"></div></div>
      ${s.id ? `<label class="check"><input type="checkbox" id="s-act" ${s.active !== false ? 'checked' : ''}> ${App.lang() === 'id' ? 'Akun aktif' : 'Account active'}</label>
        <div class="row" style="margin-top:12px">${App.av(s, 'md')}<button type="button" id="s-ph">${icon('upload')}${App.lang() === 'id' ? 'Foto profil' : 'Profile photo'}</button></div>` : ''}
      <div class="foot">${s.id && S.user.admin ? `<button class="danger" id="s-del" style="margin-right:auto">${App.lang() === 'id' ? 'Hapus akun' : 'Delete account'}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="s-save">${t('save')}</button></div>`);
    const ph = $('#s-ph', m.el); if (ph) ph.onclick = () => { m.close(); App.photoForm(s, App.photoChanged); };
    const del = $('#s-del', m.el); if (del) del.onclick = () => { m.close(); deleteStudents([s.id]); };
    $('#s-save', m.el).onclick = (e) => busy(e.target, async () => {
      const act = $('#s-act', m.el);
      const r = await api('saveStudent', { courseId, student: { id: s.id, name: $('#s-name', m.el).value, nis: $('#s-nis', m.el).value, class: $('#s-cls', m.el).value, active: act ? act.checked : true } });
      upsert('students', r.student);
      if (courseId && !s.id) upsert('enrollments', { id: 'tmp' + r.student.id, course_id: courseId, student_id: r.student.id });
      m.close(); App.render();
      if (r.pin) credModal([{ name: r.student.name, class: r.student['class'], username: r.student.username, pin: r.pin }]);
    });
  }

  async function deleteStudents(ids) {
    const id = App.lang() === 'id';
    const names = ids.map((x) => (D().byId[x] || {}).name).filter(Boolean);
    if (!(await confirmBox(id ? `Hapus permanen ${ids.length} akun siswa (${names.slice(0, 3).join(', ')}${names.length > 3 ? ', …' : ''})? Nilai, kiriman, presensi, dan kartu mereka ikut terhapus dan tidak bisa dikembalikan.` : `Permanently delete ${ids.length} student account(s) (${names.slice(0, 3).join(', ')}${names.length > 3 ? ', …' : ''})? Their marks, submissions, attendance and cards are deleted too and cannot be restored.`))) return;
    let n = 0;
    for (const x of ids) {
      try { await api('adminDeleteUser', { id: x }); n++; drop('students', (y) => y.id === x); drop('enrollments', (y) => y.student_id === x); if (S.adminUsers) S.adminUsers = S.adminUsers.filter((y) => y.id !== x); } catch (e) { toast(e.message, true); }
    }
    App.render(); toast(`${n} ${id ? 'akun dihapus' : 'accounts deleted'}`);
  }

  function importForm(courseId) {
    const m = modal(`<h2>${t('importStudents')}</h2>
      <p class="muted small">${App.lang() === 'id' ? 'Tempel dari Excel/Sheets: satu siswa per baris, kolom Nama, NIS, Kelas (dipisah Tab atau koma).' : 'Paste from Excel/Sheets: one student per line, columns Name, Student ID, Class (tab or comma separated).'}</p>
      <textarea id="imp" style="min-height:220px" placeholder="Budi Santoso\t2027001\t10 A"></textarea>
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="go">${t('importStudents')}</button></div>`);
    $('#go', m.el).onclick = (e) => busy(e.target, async () => {
      const rows = $('#imp', m.el).value.split(/\r?\n/).map((l) => l.split(/\t|,/).map((x) => x.trim())).filter((r) => r[0] && !/^(nama|name)$/i.test(r[0]))
        .map((r) => ({ name: r[0], nis: r[1] || '', class: r[2] || '' }));
      if (!rows.length) throw new Error(t('noData'));
      const r = await api('importStudents', { rows, courseId });
      await App.load(); m.close(); App.render(); credModal(r.credentials);
      toast(`${r.students.length} ${t('students').toLowerCase()}`);
    });
  }

  function studentsAdmin() {
    const list = D().students.slice().sort(C.byName);
    const courseOf = (sid) => D().enrollments.filter((e) => e.student_id === sid).map((e) => D().byId[e.course_id]).filter(Boolean).map((c) => esc(c.classes)).filter((v, i, a) => a.indexOf(v) === i).join(', ');
    shell(`<div class="row between"><h1>${t('students')} <span class="muted">(${list.length})</span></h1>
      <div class="row"><input id="q" placeholder="${t('search')}" style="width:200px"><button id="imp">${t('importStudents')}</button><button class="pri" id="add">+ ${t('addStudent')}</button></div></div>
      <div class="tbl"><table><thead><tr><th><input type="checkbox" id="all"></th><th>${t('name')}</th><th>${t('nis')}</th><th>${t('cls')}</th><th>${t('username')} / ${t('email')}</th><th>${t('courses')}</th><th>${App.lang() === 'id' ? 'Aktif' : 'Active'}</th><th></th></tr></thead>
      <tbody>${list.map((s) => `<tr data-q="${esc((s.name + ' ' + s.nis + ' ' + s['class'] + ' ' + s.username + ' ' + (s.email || '')).toLowerCase())}"><td><input type="checkbox" class="pick" value="${s.id}"></td><td><span class="row" style="flex-wrap:nowrap">${App.av(s, 'sm click', `data-ph="${s.id}" title="${App.lang() === 'id' ? 'Ganti foto' : 'Change photo'}"`)}<span>${esc(s.name)}</span></span></td><td>${esc(s.nis)}</td><td>${esc(s['class'])}</td><td class="small">${esc(s.email || s.username)}</td><td class="small">${courseOf(s.id)}</td><td>${App.sw(`data-sact="${s.id}"`, s.active !== false)}</td><td class="right"><button class="sm" data-edit="${s.id}">${t('edit')}</button></td></tr>`).join('') || `<tr><td colspan="8" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>
      <div class="row" style="margin-top:10px"><button id="reset">${t('resetPin')}</button><button class="danger" id="delst">${icon('trash')}${App.lang() === 'id' ? 'Hapus yang dicentang' : 'Delete selected'}</button><span class="muted small">${App.lang() === 'id' ? 'Centang siswa, lalu reset PIN untuk mencetak ulang akun, atau hapus akunnya. Klik foto untuk menggantinya.' : 'Tick students, then reset PIN to print their accounts again, or delete them. Click a photo to change it.'}</span></div>`, 'students');
    $$('[data-sact]').forEach((b) => (b.onchange = async () => {
      const sw = b.closest('.sw'); sw.classList.add('wait'); b.disabled = true;
      try { await api('adminUpdateUser', { id: b.dataset.sact, active: b.checked }); D().byId[b.dataset.sact].active = b.checked; toast(b.checked ? (App.lang() === 'id' ? 'Akun aktif' : 'Account active') : (App.lang() === 'id' ? 'Akun dinonaktifkan' : 'Account deactivated')); }
      catch (e) { b.checked = !b.checked; toast(e.message, true); }
      sw.classList.remove('wait'); b.disabled = false;
    }));
    $('#delst').onclick = () => { const ids = $$('.pick:checked').map((c) => c.value); if (!ids.length) return toast(App.lang() === 'id' ? 'Pilih siswa dulu.' : 'Select students first.', true); deleteStudents(ids); };
    $$('[data-ph]').forEach((b) => (b.onclick = () => App.photoForm(D().byId[b.dataset.ph], App.photoChanged)));
    $('#add').onclick = () => studentForm();
    $('#imp').onclick = () => importForm();
    $('#q').oninput = (e) => { const q = e.target.value.toLowerCase(); $$('tbody tr[data-q]').forEach((r) => { r.hidden = !r.dataset.q.includes(q); }); };
    $('#all').onchange = (e) => $$('.pick').forEach((c) => { if (!c.closest('tr').hidden) c.checked = e.target.checked; });
    $$('[data-edit]').forEach((b) => (b.onclick = () => studentForm(D().byId[b.dataset.edit])));
    $('#reset').onclick = (e) => {
      const ids = $$('.pick:checked').map((c) => c.value);
      if (!ids.length) return toast(App.lang() === 'id' ? 'Pilih siswa dulu.' : 'Select students first.', true);
      busy(e.target, async () => { const r = await api('resetPin', { ids }); credModal(r.credentials); });
    };
  }

  /* ---------------- settings ---------------- */
  function settings() {
    shell(`<h1>${t('settings')}</h1><div class="grid">
      <div class="card"><h3>${t('language')}</h3><div class="row"><button data-l="id" class="${App.lang() === 'id' ? 'pri' : ''}">Bahasa Indonesia</button><button data-l="en" class="${App.lang() === 'en' ? 'pri' : ''}">English</button></div></div>
      <div class="card"><h3>${App.lang() === 'id' ? 'Warna tema' : 'Theme colour'}</h3>${App.themePicker()}<p class="small muted" style="margin:10px 0 0">${App.lang() === 'id' ? 'Tersimpan di perangkat ini.' : 'Saved on this device.'}</p></div>
      <div class="card"><h3>${t('changePassword')}</h3><div class="field"><label>${t('oldPassword')}</label>${App.pwField('op', '', 'current-password')}</div>
        <div class="field"><label>${t('newPassword')}</label>${App.pwField('np', '', 'new-password')}</div><button class="pri" id="cpw">${t('save')}</button></div>
      <div class="card"><h3>${App.lang() === 'id' ? 'Akun' : 'Account'}</h3><div class="row" style="margin-bottom:10px">${App.av(S.user, 'lg')}${S.user.role === 'teacher' ? `<button id="myph">${icon('upload')}${App.lang() === 'id' ? 'Ganti foto profil' : 'Change profile photo'}</button>` : `<span class="small muted">${App.lang() === 'id' ? 'Foto profil diunggah oleh guru.' : 'Your profile photo is uploaded by your teacher.'}</span>`}</div><p>${esc(S.user.name)}</p><p class="small muted">${esc(S.user.email || S.user.username)}</p><span class="chip">${S.user.role === 'teacher' ? t('teacher') : t('student')}</span>${S.user.admin ? ` <span class="chip ok">${t('admin')}</span>` : ''}</div></div>`, 'settings');
    App.bindEyes(app());
    App.bindThemePicker(app());
    $$('[data-l]').forEach((b) => (b.onclick = () => { App.setLang(b.dataset.l); App.render(); }));
    const myph = $('#myph'); if (myph) myph.onclick = () => App.photoForm(S.user, App.photoChanged);
    $('#cpw').onclick = (e) => busy(e.target, async () => { await api('changePassword', { old: $('#op').value, password: $('#np').value }); $('#op').value = $('#np').value = ''; toast(t('saved')); });
  }

  /* ---------------- stream ---------------- */
  function stream(cid) {
    const c = getCourse(cid);
    const teacher = S.user.role === 'teacher';
    const posts = D().posts.filter((p) => p.course_id === cid).map((p) => ({ kind: 'post', at: p.created_at, p }));
    const as = D().assessments.filter((a) => a.course_id === cid && C.aState(a) !== 'draft' && C.aState(a) !== 'scheduled').map((a) => ({ kind: 'a', at: a.published_at || a.created_at, a }));
    const items = posts.concat(as).sort((x, y) => String(y.at).localeCompare(String(x.at)));
    const soon = D().assessments.filter((a) => a.course_id === cid && a.deadline_at && new Date(a.deadline_at) > new Date() && ['open'].includes(C.aState(a))).sort((a, b) => a.deadline_at.localeCompare(b.deadline_at)).slice(0, 6);
    courseShell(c, 'stream', `<div class="cols"><div class="card"><h3>${t('upcoming')}</h3>${soon.length ? soon.map((a) => `<div style="margin-bottom:8px"><a href="#/c/${cid}/a/${a.id}">${esc(a.title)}</a><div class="small muted">${fmtDate(a.deadline_at, true)}</div></div>`).join('') : `<p class="muted small">${App.lang() === 'id' ? 'Tidak ada tenggat dalam waktu dekat.' : 'No work due soon.'}</p>`}</div>
      <div class="stack">${teacher ? `<div class="card"><textarea id="ptext" placeholder="${t('newPost')}" style="min-height:70px"></textarea><div class="row" style="margin-top:8px"><input id="plink" placeholder="Link (optional)"><button class="pri" id="psend">${t('post')}</button></div></div>` : ''}
      ${items.length ? items.map((it) => it.kind === 'post'
        ? `<div class="card post"><div class="meta">${fmtDate(it.p.created_at, true)}${teacher ? ` · <button class="link small danger" data-dp="${it.p.id}">${t('del')}</button>` : ''}</div><div class="pre">${linkify(it.p.text)}</div>${resList(it.p.links)}</div>`
        : `<div class="card"><div class="meta small muted">${fmtDate(it.at, true)} · ${esc(typeLabel(it.a.type))}</div><a href="#/c/${cid}/a/${it.a.id}"><b>${esc(it.a.title)}</b></a>${it.a.deadline_at ? `<div class="small muted">${t('deadline')}: ${fmtDate(it.a.deadline_at, true)}</div>` : ''}</div>`).join('') : `<div class="card empty">${t('noData')}</div>`}</div></div>`);
    bindJump('stream');
    if (teacher) {
      $('#psend').onclick = (e) => busy(e.target, async () => {
        const text = $('#ptext').value.trim(); const link = $('#plink').value.trim();
        if (!text) return;
        const r = await api('savePost', { post: { course_id: cid, text, links: link ? [{ type: 'link', name: link, url: link }] : [] } });
        upsert('posts', r); App.render();
      });
      $$('[data-dp]').forEach((b) => (b.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deletePost', { id: b.dataset.dp }); drop('posts', (p) => p.id === b.dataset.dp); App.render(); }));
    }
  }

  /* ---------------- syllabus ---------------- */
  function topicForm(cid, tp) {
    tp = tp || { course_id: cid, published: true, date: App.today() };
    const m = modal(`<h2>${tp.id ? t('edit') : t('newTopic')}</h2>
      <div class="f2"><div class="field"><label>${t('title')}</label><input id="t-title" value="${esc(tp.title || '')}"></div><div class="field"><label>${t('date')}</label><input id="t-date" type="date" value="${esc(tp.date || '')}"></div></div>
      <div class="field"><label>${t('description')}</label><textarea id="t-desc">${esc(tp.description || '')}</textarea></div>${resBlock()}
      <label class="check"><input type="checkbox" id="t-pub" ${tp.published !== false ? 'checked' : ''}> ${t('published')}</label>
      <div class="foot">${tp.id ? `<button class="danger" id="t-del" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="t-save">${t('save')}</button></div>`);
    const getRes = resEditor(m.el, tp.resources);
    $('#t-save', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('saveTopic', { topic: { id: tp.id, course_id: cid, title: $('#t-title', m.el).value, date: $('#t-date', m.el).value, description: $('#t-desc', m.el).value, resources: getRes(), published: $('#t-pub', m.el).checked } });
      upsert('topics', r); m.close(); App.render();
    });
    const del = $('#t-del', m.el);
    if (del) del.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteTopic', { id: tp.id }); drop('topics', (x) => x.id === tp.id); m.close(); App.render(); };
  }

  function syllabus(cid) {
    const c = getCourse(cid);
    const teacher = S.user.role === 'teacher';
    const tps = D().topics.filter((x) => x.course_id === cid).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    courseShell(c, 'syllabus', `<div class="row between"><h2>${t('syllabus')}</h2>${teacher ? `<button class="pri" id="nt">+ ${t('newTopic')}</button>` : ''}</div>
      <div class="stack">${tps.length ? tps.map((x) => {
        const linked = D().assessments.filter((a) => a.topic_id === x.id && (teacher || C.aState(a) !== 'draft'));
        return `<div class="card"><div class="row between"><div><b>${esc(x.title)}</b> ${x.published === false ? '<span class="chip grey">draft</span>' : ''}<div class="small muted">${fmtDate(x.date)}</div></div>${teacher ? `<button class="sm" data-et="${x.id}">${t('edit')}</button>` : ''}</div>
        ${x.description ? `<div class="pre" style="margin-top:8px">${linkify(x.description)}</div>` : ''}${resList(x.resources)}
        ${linked.length ? `<div class="small" style="margin-top:8px">${linked.map((a) => `<a href="#/c/${cid}/a/${a.id}">${esc(a.title)}</a>`).join(' · ')}</div>` : ''}</div>`;
      }).join('') : `<div class="card empty">${t('noData')}</div>`}</div>`);
    bindJump('syllabus');
    if (teacher) { $('#nt').onclick = () => topicForm(cid); $$('[data-et]').forEach((b) => (b.onclick = () => topicForm(cid, D().byId[b.dataset.et]))); }
  }

  /* ---------------- assessments ---------------- */
  function assessmentForm(cid, a, presetType) {
    const isNew = !a;
    a = a || { course_id: cid, type: presetType || 'Homework', max_score: 100, publish_mode: 'now', require_submit: true, assign: { all: true } };
    const studs = C.courseStudents(cid);
    const groups = D().groups.filter((g) => g.course_id === cid);
    const others = D().courses.filter((x) => x.id !== cid && !x.archived);
    const tps = D().topics.filter((x) => x.course_id === cid);
    const as = a.assign || { all: true };
    const tmpl = D().assessments.filter((x) => x.id !== a.id).sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
    const m = modal(`<h2>${isNew ? t('newAssessment') : t('edit')}</h2>
      ${isNew ? `<div class="field"><label>${t('template')}</label><select id="a-tmpl"><option value=""></option>${tmpl.map((x) => `<option value="${x.id}">${esc(x.title)} (${esc((D().byId[x.course_id] || {}).classes || '')})</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>${t('title')} *</label><input id="a-title" value="${esc(a.title || '')}"></div>
      <div class="f3"><div class="field"><label>${t('type')}</label><select id="a-type">${TYPES.map((x) => `<option value="${x}" ${x === a.type ? 'selected' : ''}>${esc(typeLabel(x))}</option>`).join('')}</select></div>
        <div class="field"><label>${t('maxScore')}</label><input id="a-max" type="number" value="${esc(a.max_score)}"></div>
        <div class="field"><label>${t('topic')}</label><select id="a-topic"><option value=""></option>${tps.map((x) => `<option value="${x.id}" ${x.id === a.topic_id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div></div>
      <div class="field"><label>${t('instructions')}</label><textarea id="a-ins">${esc(a.instructions || '')}</textarea></div>${resBlock()}
      <div class="field"><label>${t('assignTo')}</label><label class="check"><input type="checkbox" id="a-all" ${as.all !== false ? 'checked' : ''}> ${t('allStudents')}</label>
        <div id="a-pick" ${as.all !== false ? 'hidden' : ''}>${groups.length ? `<div class="small muted" style="margin:6px 0 2px">${t('groups')}</div><div class="checks">${groups.map((g) => `<label class="check"><input type="checkbox" class="a-g" value="${g.id}" ${(as.groups || []).includes(g.id) ? 'checked' : ''}> ${esc(g.name)}</label>`).join('')}</div>` : ''}
        <div class="small muted" style="margin:6px 0 2px">${t('students')}</div><div class="checks">${studs.map((s) => `<label class="check"><input type="checkbox" class="a-s" value="${s.id}" ${(as.students || []).includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div></div></div>
      <div class="f2"><div class="field"><label>${t('publish')}</label><div class="row">${['now', 'schedule', 'draft'].map((k) => `<label class="check"><input type="radio" name="a-pm" value="${k}" ${a.publish_mode === k ? 'checked' : ''}> ${t(k)}</label>`).join('')}</div>
        <input id="a-pat" type="datetime-local" value="${toLocalInput(a.publish_mode === 'schedule' ? a.published_at : '')}" ${a.publish_mode === 'schedule' ? '' : 'hidden'} style="margin-top:6px"></div>
        <div class="field"><label>${t('deadline')}</label><input id="a-dl" type="datetime-local" value="${toLocalInput(a.deadline_at)}"></div></div>
      <label class="check"><input type="checkbox" id="a-req" ${a.require_submit !== false ? 'checked' : ''}> ${t('requireSubmit')}</label>
      ${isNew && others.length ? `<div class="field" style="margin-top:12px"><label>${t('copyTo')}</label><div class="checks">${others.map((x) => `<label class="check"><input type="checkbox" class="a-copy" value="${x.id}"> ${esc(x.subject)} · ${esc(x.classes)}</label>`).join('')}</div></div>` : ''}
      <div class="foot">${!isNew ? `<button class="danger" id="a-del" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="a-save">${t('save')}</button></div>`, { wide: true });
    let getRes = resEditor(m.el, a.resources);
    $('#a-all', m.el).onchange = (e) => { $('#a-pick', m.el).hidden = e.target.checked; };
    $$('[name=a-pm]', m.el).forEach((r) => (r.onchange = () => { $('#a-pat', m.el).hidden = r.value !== 'schedule' || !r.checked; }));
    const tsel = $('#a-tmpl', m.el);
    if (tsel) tsel.onchange = () => {
      const x = D().byId[tsel.value]; if (!x) return;
      $('#a-title', m.el).value = x.title; $('#a-type', m.el).value = x.type; $('#a-max', m.el).value = x.max_score; $('#a-ins', m.el).value = x.instructions || '';
      $('#a-req', m.el).checked = x.require_submit !== false; getRes = resEditor(m.el, x.resources);
    };
    $('#a-save', m.el).onclick = (e) => busy(e.target, async () => {
      const pm = ($('[name=a-pm]:checked', m.el) || {}).value || 'now';
      const all = $('#a-all', m.el).checked;
      const body = {
        id: a.id, course_id: cid, title: $('#a-title', m.el).value, type: $('#a-type', m.el).value, max_score: $('#a-max', m.el).value, topic_id: $('#a-topic', m.el).value,
        instructions: $('#a-ins', m.el).value, resources: getRes(), publish_mode: pm,
        published_at: pm === 'schedule' ? fromLocalInput($('#a-pat', m.el).value) : (a.publish_mode === 'now' && a.published_at ? a.published_at : new Date().toISOString()),
        deadline_at: fromLocalInput($('#a-dl', m.el).value), require_submit: $('#a-req', m.el).checked,
        assign: all ? { all: true } : { all: false, groups: $$('.a-g:checked', m.el).map((x) => x.value), students: $$('.a-s:checked', m.el).map((x) => x.value) },
      };
      if (pm === 'schedule' && !body.published_at) throw new Error(App.lang() === 'id' ? 'Isi waktu terbit.' : 'Set the publish time.');
      const r = await api('saveAssessment', { assessment: body, copyTo: $$('.a-copy:checked', m.el).map((x) => x.value) });
      r.assessments.forEach((x) => upsert('assessments', x));
      m.close(); App.render(); toast(t('saved'));
    });
    const del = $('#a-del', m.el);
    if (del) del.onclick = async () => {
      if (!(await confirmBox(t('confirmDelete')))) return;
      await api('deleteAssessment', { id: a.id });
      drop('assessments', (x) => x.id === a.id); drop('scores', (x) => x.assessment_id === a.id); drop('submissions', (x) => x.assessment_id === a.id);
      m.close(); location.hash = `#/c/${cid}/assessments`; App.render();
    };
  }

  const stateChip = (a) => {
    const s = C.aState(a);
    return { draft: `<span class="chip grey">${t('draft')}</span>`, scheduled: `<span class="chip warn">${t('schedule')} ${fmtDate(a.published_at, true)}</span>`, open: `<span class="chip ok">open</span>`, closed: '<span class="chip grey">closed</span>' }[s];
  };

  function assessments(cid) {
    const c = getCourse(cid);
    const list = C.courseAssessments(cid).reverse();
    const tf = App.LS.get('atype', '');
    const shown = tf ? list.filter((a) => a.type === tf) : list;
    courseShell(c, 'assessments', `<div class="row between"><h2>${t('assessments')} <span class="muted">(${list.length})</span></h2>
      <div class="row"><select id="tf" style="width:auto"><option value="">${App.lang() === 'id' ? 'Semua tipe' : 'All types'}</option>${TYPES.map((x) => `<option value="${x}" ${x === tf ? 'selected' : ''}>${esc(typeLabel(x))}</option>`).join('')}</select><button class="pri" id="na">+ ${t('newAssessment')}</button></div></div>
      <div class="stack">${shown.length ? shown.map((a) => {
        const st = C.assessmentStats(a);
        return `<div class="card"><div class="row between"><div><a href="#/c/${cid}/a/${a.id}"><b>${esc(a.title)}</b></a> ${stateChip(a)}
          <div class="small muted">${esc(typeLabel(a.type))} · ${fmtDate(a.published_at || a.created_at, true)}${a.deadline_at ? ' · ' + t('deadline') + ' ' + fmtDate(a.deadline_at, true) : ''}${a.assign && a.assign.all === false ? ' · 👥' : ''}</div></div>
          <div class="row small"><span class="chip">${t('handedIn')} ${st.handed}/${st.total}</span><span class="chip">${t('marked')} ${st.marked}/${st.total}</span><span class="chip ${st.avg == null ? 'grey' : st.avg < (Number(c.kkm) || 75) ? 'bad' : 'ok'}">${t('average')} ${C.fmt(st.avg)}</span>
          <button class="sm" data-ea="${a.id}">${t('edit')}</button></div></div>
          ${a.instructions ? `<div class="pre small" style="margin-top:8px;max-height:60px;overflow:hidden">${linkify(a.instructions)}</div>` : ''}</div>`;
      }).join('') : `<div class="card empty">${t('noData')}</div>`}</div>`);
    bindJump('assessments');
    $('#na').onclick = () => assessmentForm(cid);
    $('#tf').onchange = (e) => { App.LS.set('atype', e.target.value); App.render(); };
    $$('[data-ea]').forEach((b) => (b.onclick = () => assessmentForm(cid, D().byId[b.dataset.ea])));
  }

  /* ---------------- grading (one assessment) ---------------- */
  function subChip(a, sid) {
    const sub = C.subOf(a.id, sid);
    if (sub) return sub.late ? `<span class="chip warn">${t('late')}</span>` : `<span class="chip ok">${t('handedIn')}</span>`;
    if (C.isMissing(a, sid)) return `<span class="chip bad">${t('missing')}</span>`;
    return `<span class="chip grey">${t('notYet')}</span>`;
  }

  async function saveScoreInput(inp, a, sid) {
    const v = inp.value.trim();
    const cur = C.scoreOf(a.id, sid);
    if ((cur ? String(cur.score) : '') === v.replace(',', '.')) return;
    if (v !== '' && isNaN(Number(v.replace(',', '.')))) { toast(App.lang() === 'id' ? 'Gunakan angka, mis. 80.5' : 'Use a number, e.g. 80.5', true); return; }
    try {
      const r = await api('setScores', { scores: [{ assessment_id: a.id, student_id: sid, score: v }] });
      r.scores.forEach((s) => (s.deleted ? drop('scores', (x) => x.assessment_id === s.assessment_id && x.student_id === s.student_id) : upsert('scores', s)));
      inp.classList.toggle('pub', !!(C.scoreOf(a.id, sid) || {}).published);
      toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }

  function grading(cid, aid) {
    if (S.user.role !== 'teacher') return Student.assessment(cid, aid);
    const c = getCourse(cid);
    const a = D().byId[aid];
    if (!a) throw new Error('Assessment not found');
    const studs = C.assignedStudents(a);
    const st = C.assessmentStats(a);
    const tab = App.LS.get('gtab', 'works');
    courseShell(c, 'assessments', `<div class="cols">
      <div class="card gpanel"><div class="gh"><b>${App.lang() === 'id' ? 'Kiriman & Nilai Siswa' : "Students' Submission and Scores"}</b><div class="row" style="margin-top:10px"><button class="sm" id="pa">${t('publishAll')}</button><button class="sm" id="ua">${t('unpublishAll')}</button></div></div>
        <div class="slist">${studs.map((s) => { const sc = C.scoreOf(a.id, s.id); return `<div class="srow"><span class="n" data-s="${s.id}">${esc(s.name)}<br>${subChip(a, s.id)}</span><input data-sid="${s.id}" value="${sc ? esc(sc.score) : ''}" class="${sc && sc.published ? 'pub' : ''}" inputmode="decimal"></div>`; }).join('') || `<div class="empty">${t('noData')}</div>`}</div></div>
      <div class="stack"><div class="card"><div class="row between"><div><h2 style="margin:0">${esc(a.title)}</h2><div class="small muted">${esc(typeLabel(a.type))} · max ${esc(a.max_score)} · ${fmtDate(a.published_at || a.created_at, true)}${a.deadline_at ? ' · ' + t('deadline') + ' ' + fmtDate(a.deadline_at, true) : ''}</div></div>
        <div class="row">${stateChip(a)}<button class="sm" id="ea">${t('edit')}</button></div></div>
        <div class="kpis" style="margin-top:12px"><div class="kpi"><div class="v">${st.handed}/${st.total}</div><div class="l">${t('handedIn')}</div></div><div class="kpi"><div class="v">${st.late}</div><div class="l">${t('late')}</div></div>
        <div class="kpi"><div class="v">${st.marked}/${st.total}</div><div class="l">${t('marked')}</div></div><div class="kpi"><div class="v">${C.fmt(st.avg)}</div><div class="l">${t('average')}</div></div><div class="kpi"><div class="v">${st.unpub}</div><div class="l">${t('unpublished')}</div></div></div>
        <nav class="tabs"><a href="javascript:;" data-gt="works" class="${tab === 'works' ? 'on' : ''}">${t('worksTab')}</a><a href="javascript:;" data-gt="ins" class="${tab === 'ins' ? 'on' : ''}">${t('instructionsTab')}</a></nav></div>
        <div id="gview">${tab === 'ins' ? `<div class="card"><div class="pre">${linkify(a.instructions || '')}</div>${resList(a.resources)}</div>` :
          `<div class="works">${studs.map((s) => { const sc = C.scoreOf(a.id, s.id); return `<div class="work" data-s="${s.id}">${App.av(s, 'wav')}<div class="nm">${esc(s.name)}<div style="margin-top:6px">${subChip(a, s.id)}</div></div><div class="ft" style="color:${sc ? (sc.published ? 'var(--ok)' : 'var(--warn)') : 'var(--muted)'}">${sc ? `${esc(sc.score)}/${esc(a.max_score)} · ${sc.published ? t('published').toUpperCase() : t('unpublished').toUpperCase()}` : '–'}</div></div>`; }).join('')}</div>`}</div></div></div>`);
    bindJump('assessments');
    $('#ea').onclick = () => assessmentForm(cid, a);
    $$('[data-gt]').forEach((x) => (x.onclick = () => { App.LS.set('gtab', x.dataset.gt); App.render(); }));
    $$('[data-s]').forEach((x) => (x.onclick = () => { location.hash = `#/c/${cid}/a/${aid}/s/${x.dataset.s}`; }));
    $$('.srow input').forEach((inp) => {
      inp.onchange = () => saveScoreInput(inp, a, inp.dataset.sid);
      inp.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const n = inp.closest('.srow').nextElementSibling; if (n) $('input', n).focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); const p = inp.closest('.srow').previousElementSibling; if (p) $('input', p).focus(); } };
    });
    const pub = (flag) => async (e) => busy(e.target, async () => {
      await api('publishScores', { assessmentId: aid, publish: flag });
      D().scores.forEach((s) => { if (s.assessment_id === aid) s.published = flag; });
      App.index(); App.render(); toast(t('saved'));
    });
    $('#pa').onclick = pub(true); $('#ua').onclick = pub(false);
  }

  /* ---------------- grade one student ---------------- */
  function threadHtml(list) {
    return list.length ? list.map((c) => `<div class="c"><b>${esc(c.author_name)}</b> <span class="small muted">${fmtDate(c.created_at, true)}</span><div class="pre">${linkify(c.text || '')}</div>${c.file ? resList([c.file]) : ''}</div>`).join('') : `<p class="muted small">${App.lang() === 'id' ? 'Belum ada komentar.' : 'No comments yet.'}</p>`;
  }
  function bindThread(root, aid, sid) {
    const box = $('.thread', root);
    const load = async () => { box.innerHTML = App.spinner(); box.innerHTML = threadHtml(await api('thread', { assessmentId: aid, studentId: sid })); };
    load();
    $('.csend', root).onclick = (e) => busy(e.target, async () => {
      const text = $('.ctext', root).value.trim();
      const fi = $('.cfile', root);
      const file = fi.files[0] ? await readFile(fi.files[0]) : null;
      if (!text && !file) return;
      await api('comment', { assessmentId: aid, studentId: sid, text, file });
      $('.ctext', root).value = ''; fi.value = '';
      (D().commentMeta = D().commentMeta || []).push({ assessment_id: aid, student_id: sid, author_id: S.user.id, created_at: new Date().toISOString() });
      await load();
    });
  }
  const commentBox = () => `<div class="card"><h3>${App.lang() === 'id' ? 'Komentar privat' : 'Private comments'}</h3><div class="thread"></div>
    <textarea class="ctext" style="min-height:60px;margin-top:8px"></textarea><div class="row" style="margin-top:6px"><input type="file" class="cfile" style="width:auto"><span class="grow"></span><button class="pri csend">${t('send')}</button></div><div class="small muted">Max 10 MB</div></div>`;

  function gradeOne(cid, aid, sid) {
    if (S.user.role !== 'teacher') return Student.assessment(cid, aid);
    const c = getCourse(cid);
    const a = D().byId[aid];
    const s = D().byId[sid];
    const studs = C.assignedStudents(a);
    const i = studs.findIndex((x) => x.id === sid);
    const prev = studs[i - 1], next = studs[i + 1];
    const sub = C.subOf(aid, sid);
    const sc = C.scoreOf(aid, sid);
    courseShell(c, 'assessments', `<div class="card row between" style="margin-bottom:14px"><div><a href="#/c/${cid}/a/${aid}">← ${esc(a.title)}</a><h2 style="margin:4px 0 0">${esc(s.name)}</h2><div class="small muted">${esc(s['class'] || '')} · ${subChip(a, sid)}</div></div>
      <div class="row"><button id="pv" ${prev ? '' : 'disabled'}>‹ ${t('prev')}</button><button id="nx" ${next ? '' : 'disabled'}>${t('next')} ›</button></div></div>
      <div class="cols" style="grid-template-columns:1fr 320px"><div class="card"><h3>${t('submission')}</h3>${sub ? `<div class="small muted">${fmtDate(sub.submitted_at, true)}${sub.late ? ' · <span class="chip warn">' + t('late') + '</span>' : ''}</div>
        ${(sub.items || []).map((it) => it.type === 'text' ? `<div class="card pre" style="margin-top:8px;background:#fafbfc">${linkify(it.text)}</div>` : `<div style="margin-top:8px"><a href="${esc(it.url)}" target="_blank" rel="noopener">${it.type === 'file' ? '📄' : '🔗'} ${esc(it.name || it.url)}</a></div>`).join('')}` : `<p class="muted">${t('noSubmission')}</p>`}</div>
      <div class="stack"><div class="card"><label>${t('score')} (/${esc(a.max_score)})</label><input id="sc" value="${sc ? esc(sc.score) : ''}" inputmode="decimal" style="font-size:20px;font-weight:700">
        <label class="check" style="margin-top:8px"><input type="checkbox" id="pb" ${sc && sc.published ? 'checked' : ''}> ${t('published')}</label>
        <button class="pri" id="ss" style="margin-top:10px;width:100%;justify-content:center">${t('save')}</button></div>${commentBox()}</div></div>`);
    $('#pv').onclick = () => { if (prev) location.hash = `#/c/${cid}/a/${aid}/s/${prev.id}`; };
    $('#nx').onclick = () => { if (next) location.hash = `#/c/${cid}/a/${aid}/s/${next.id}`; };
    $('#ss').onclick = (e) => busy(e.target, async () => {
      const v = $('#sc').value.trim();
      const r = await api('setScores', { scores: [{ assessment_id: aid, student_id: sid, score: v, published: $('#pb').checked }] });
      r.scores.forEach((x) => (x.deleted ? drop('scores', (y) => y.assessment_id === aid && y.student_id === sid) : upsert('scores', x)));
      toast(t('saved'));
      if (next) location.hash = `#/c/${cid}/a/${aid}/s/${next.id}`; else App.render();
    });
    bindThread(app(), aid, sid);
  }

  /* ---------------- course roster + groups ---------------- */


  function groupForm(cid, g) {
    g = g || { course_id: cid, members: [] };
    const studs = C.courseStudents(cid);
    const m = modal(`<h2>${g.id ? t('edit') : t('newGroup')}</h2><div class="field"><label>${t('name')}</label><input id="gn" value="${esc(g.name || '')}"></div>
      <label>${t('members')}</label><div class="checks" style="max-height:300px">${studs.map((s) => `<label class="check"><input type="checkbox" value="${s.id}" ${(g.members || []).includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div>
      <p class="small muted">${App.lang() === 'id' ? 'Nama grup hanya terlihat oleh guru. Gunakan di Penilaian → Ditujukan ke.' : 'Group names are visible to teachers only. Use them in Assessments → Assign to.'}</p>
      <div class="foot">${g.id ? `<button class="danger" id="gd" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="gs">${t('save')}</button></div>`);
    $('#gs', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('saveGroup', { group: { id: g.id, course_id: cid, name: $('#gn', m.el).value, members: $$('.checks input:checked', m.el).map((x) => x.value) } });
      upsert('groups', r); m.close(); App.render();
    });
    const gd = $('#gd', m.el);
    if (gd) gd.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteGroup', { id: g.id }); drop('groups', (x) => x.id === g.id); m.close(); App.render(); };
  }

  function roster(cid) {
    const c = getCourse(cid);
    const studs = C.courseStudents(cid);
    const groups = D().groups.filter((g) => g.course_id === cid);
    courseShell(c, 'students', `<div class="cols" style="grid-template-columns:1fr 300px"><div><div class="row between"><h2>${t('students')} <span class="muted">(${studs.length})</span></h2>
      <div class="row"><button id="rp">${t('resetPin')}</button><button class="pri" id="ad">${icon('users')}${App.lang() === 'id' ? 'Atur siswa' : 'Manage students'}</button></div></div>
      <div class="tbl"><table><thead><tr><th><input type="checkbox" id="all"></th><th>${t('name')}</th><th>${t('nis')}</th><th>${t('cls')}</th><th>${t('username')}</th><th></th></tr></thead><tbody>
      ${studs.map((s) => `<tr><td><input type="checkbox" class="pick" value="${s.id}"></td><td><span class="row" style="flex-wrap:nowrap">${App.av(s, 'sm click', `data-ph="${s.id}" title="${App.lang() === 'id' ? 'Ganti foto' : 'Change photo'}"`)}${esc(s.name)}</span></td><td>${esc(s.nis)}</td><td>${esc(s['class'])}</td><td>${esc(s.username)}</td><td class="right"><button class="sm danger" data-rm="${s.id}">${t('remove')}</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">${t('noData')}</td></tr>`}</tbody></table></div></div>
      <div class="card"><div class="row between"><h3>${t('groups')}</h3><button class="sm" id="ng">+ ${t('newGroup')}</button></div>
      ${groups.map((g) => `<div style="margin-top:8px"><a href="javascript:;" data-g="${g.id}"><b>${esc(g.name)}</b></a><div class="small muted">${(g.members || []).map((id) => esc((D().byId[id] || {}).name || '')).join(', ')}</div></div>`).join('') || `<p class="muted small">${t('noData')}</p>`}</div></div>`);
    bindJump('students');
    $('#ad').onclick = () => membersForm(D().byId[cid], C.courseStudents(cid).map((s) => s.id));
    $('#ng').onclick = () => groupForm(cid);
    $$('[data-ph]').forEach((b) => (b.onclick = () => App.photoForm(D().byId[b.dataset.ph], App.photoChanged)));
    $('#all').onchange = (e) => $$('.pick').forEach((x) => { x.checked = e.target.checked; });
    $$('[data-g]').forEach((b) => (b.onclick = () => groupForm(cid, D().byId[b.dataset.g])));
    $$('[data-rm]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox((App.lang() === 'id' ? 'Keluarkan dari kelas ini? Nilai tetap tersimpan.' : 'Remove from this course? Marks are kept.')))) return;
      await api('unenroll', { courseId: cid, studentId: b.dataset.rm });
      drop('enrollments', (x) => x.course_id === cid && x.student_id === b.dataset.rm); App.render();
    }));
    $('#rp').onclick = (e) => {
      const ids = $$('.pick:checked').map((x) => x.value);
      if (!ids.length) return toast(App.lang() === 'id' ? 'Pilih siswa dulu.' : 'Select students first.', true);
      busy(e.target, async () => { const r = await api('resetPin', { ids }); credModal(r.credentials); });
    };
  }

  window.Teacher = { membersForm, dropdown, notifications, courseForm, pendingCount, shell, courseShell, bindJump, getCourse, resList, home, studentsAdmin, settings, stream, syllabus, assessments, assessmentForm, grading, gradeOne, roster, commentBox, bindThread, threadHtml, subChip, stateChip };
})();
