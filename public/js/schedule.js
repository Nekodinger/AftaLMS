/* Courses list, weekly timetable, academic calendar, and the dashboard cards that use them. */
(function () {
  const { esc, $, $$, t, icon, subjIcon, fmtDate, api, toast, modal, confirmBox, busy, S, upsert, drop } = App;
  const D = () => S.data;
  const L = (id, en) => (App.lang() === 'id' ? id : en);
  const isT = () => S.user.role === 'teacher';
  const DAYS = () => (App.lang() === 'id' ? ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] : ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  const isoDay = (d) => ((d || new Date()).getDay() + 6) % 7 + 1; // Monday = 1
  const course = (id) => D().byId[id] || {};
  const slotsOf = (day) => (D().timetable || []).filter((x) => Number(x.day) === day && course(x.course_id).id && !course(x.course_id).archived)
    .sort((a, b) => String(a.start || a.period).localeCompare(String(b.start || b.period)));
  const TYPE = () => ({ holiday: [L('Libur', 'Holiday'), 'bad'], exam: [L('Ujian', 'Exam'), 'warn'], event: [L('Kegiatan', 'Event'), ''], term: [L('Semester', 'Term'), 'ok'] });

  /* ---------------- dashboard cards ---------------- */
  const ST = () => ({ H: [L('Hadir', 'Present'), 'ok'], T: [L('Terlambat', 'Late'), 'warn'], S: [L('Sakit', 'Sick'), 'grey'], I: [L('Izin', 'Excused'), 'grey'], A: [L('Alpa', 'Absent'), 'bad'] });
  const hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const meetingOf = (sl, today) => (D().meetings || []).find((m) => m.course_id === sl.course_id && m.date === today && (!sl.period || String(m.period) === String(sl.period)));
  function phase(sl, now) {
    if (!sl.start) return 'next';
    if (now < sl.start) return 'next';
    if (sl.end && now >= sl.end) return 'done';
    if (!sl.end) return now >= sl.start ? 'now' : 'next';
    return 'now';
  }
  function attTeacher(sl, m, ph) {
    const c = course(sl.course_id);
    const total = Calc.courseStudents(c.id).length;
    const rec = m ? (D().attendance || []).filter((a) => a.meeting_id === m.id) : [];
    if (!rec.length) {
      return `<div class="tla">${ph === 'next' ? `<span class="chip grey">${L('Belum dimulai', 'Not started')}</span>` : `<span class="chip warn">${L('Belum presensi', 'Register not taken')}</span>`}<span class="small muted">${total} ${t('students').toLowerCase()}</span></div>`;
    }
    const n = {}; rec.forEach((a) => (n[a.status] = (n[a.status] || 0) + 1));
    const pres = (n.H || 0) + (n.T || 0);
    const pct = Math.round((pres / Math.max(1, total)) * 100);
    const S2 = ST();
    return `<div class="tla"><div class="row" style="gap:6px"><b>${pres}/${total}</b><span class="small muted">${L('hadir', 'present')}</span>${['T', 'S', 'I', 'A'].filter((k) => n[k]).map((k) => `<span class="chip ${S2[k][1]}" title="${S2[k][0]}">${k} ${n[k]}</span>`).join('')}</div><div class="bar3" style="margin:6px 0 0;height:6px"><span class="o" style="width:${pct}%"></span><span class="b" style="width:${Math.round(((n.A || 0) / Math.max(1, total)) * 100)}%"></span></div></div>`;
  }
  function attStudent(sl, m, ph) {
    const a = m ? (D().attendance || []).find((x) => x.meeting_id === m.id && x.student_id === S.user.id) : null;
    if (a) { const x = ST()[a.status] || [a.status, '']; return `<div class="tla"><span class="chip ${x[1]}">${x[0]}</span>${a.note ? `<span class="small muted">${esc(a.note)}</span>` : ''}</div>`; }
    return `<div class="tla"><span class="chip grey">${ph === 'next' ? L('Belum dimulai', 'Not started') : L('Belum dicatat', 'Not recorded yet')}</span></div>`;
  }
  function todayCard() {
    const day = isoDay();
    const list = slotsOf(day);
    const today = App.today();
    const now = hm(new Date());
    const d = new Date().toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const items = list.map((sl) => ({ sl, c: course(sl.course_id), m: meetingOf(sl, today), ph: phase(sl, now) }));
    const done = items.filter((x) => x.ph === 'done').length;
    const taken = items.filter((x) => x.m && (D().attendance || []).some((a) => a.meeting_id === x.m.id)).length;
    const holiday = (D().calendar || []).find((e) => e.type === 'holiday' && e.start <= today && (e.end || e.start) >= today);
    const body = items.length ? `<div class="tline">${items.map(({ sl, c, m, ph }) => {
        let prog = '';
        if (ph === 'now' && sl.end) { const toMin = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)); const p = Math.max(0, Math.min(100, Math.round(((toMin(now) - toMin(sl.start)) / Math.max(1, toMin(sl.end) - toMin(sl.start))) * 100))); prog = `<div class="tlp"><span style="width:${p}%"></span></div>`; }
        const hasJ = m && String(m.journal || '').trim();
        return `<div class="tli ${ph}"><div class="tlt"><b>${esc(sl.start || '')}</b><span>${esc(sl.end || '')}</span></div><div class="tld"></div>
          <div class="tlc"><div class="tlh"><div class="grow" style="min-width:0"><a href="#/c/${c.id}/stream"><b>${esc(c.subject)}</b></a> <span class="muted">· ${esc(c.classes || '')}</span>
            ${ph === 'now' ? `<span class="chip">${L('Sedang berlangsung', 'Now')}</span>` : ''}<div class="small muted">${sl.period ? (App.lang() === 'id' ? 'Jam ke-' : 'Period ') + esc(sl.period) : ''}${sl.room ? ' · ' + esc(sl.room) : ''}${m && m.topic ? ' · ' + esc(m.topic) : ''}</div></div>
            ${isT() ? `<div class="row" style="gap:6px;flex-wrap:nowrap"><button class="sm ${!m && ph !== 'next' ? 'pri' : ''}" data-at="${sl.id}">${icon('user')}${L('Presensi', 'Register')}</button><button class="sm" data-jr="${sl.id}" title="${L('Jurnal mengajar', 'Teaching journal')}">${icon('journal')}${hasJ ? '✓' : ''}</button></div>` : ''}</div>
            ${isT() ? attTeacher(sl, m, ph) : attStudent(sl, m, ph)}${prog}</div></div>`; }).join('')}</div>`
      : `<p class="muted small">${holiday ? `${L('Hari ini libur', 'Holiday today')}: <b>${esc(holiday.title)}</b>` : (D().timetable || []).length ? L('Tidak ada pelajaran hari ini.', 'No lessons today.') : L('Jadwal belum diisi.', 'Timetable is empty.') + (isT() ? ` <a href="#/timetable">${L('Isi jadwal', 'Fill it in')}</a>` : '')}</p>`;
    return `<div class="card tlcard"><div class="ch"><span class="ic">${icon('clock')}</span><div class="grow"><h3 style="margin:0">${L('Timeline hari ini', "Today's timeline")}</h3><div class="small muted">${esc(d)}${items.length ? ` · ${items.length} ${L('pelajaran', 'lessons')} · ${done} ${L('selesai', 'done')}${isT() ? ` · ${L('presensi', 'register')} ${taken}/${items.length}` : ''}` : ''}</div></div><a class="small" href="#/timetable">${t('timetable')} →</a></div>${body}</div>`;
  }
  function bindToday() {
    $$('[data-jr],[data-at]').forEach((b) => (b.onclick = () => {
      const sl = D().byId[b.dataset.jr || b.dataset.at];
      const today = App.today();
      const m = (D().meetings || []).find((x) => x.course_id === sl.course_id && x.date === today && (!sl.period || String(x.period) === String(sl.period)));
      Meetings.meetingForm(sl.course_id, m || null, { date: today, period: sl.period || '' });
    }));
  }
  function upcomingEvents(n) {
    const today = App.today();
    return (D().calendar || []).filter((e) => (e.end || e.start) >= today).sort((a, b) => a.start.localeCompare(b.start)).slice(0, n);
  }
  function evDate(e) {
    return e.end && e.end !== e.start ? `${fmtDate(e.start)} – ${fmtDate(e.end)}` : fmtDate(e.start);
  }
  function agendaCard() {
    const list = upcomingEvents(5);
    const T = TYPE();
    return `<div class="card"><div class="ch"><span class="ic">${icon('calendar')}</span><h3>${t('agenda')}</h3><span class="grow"></span><a class="small" href="#/calendar">${t('calendar')} →</a></div>
      ${list.length ? list.map((e) => { const d = new Date(e.start + 'T00:00:00'); return `<div class="row" style="margin-bottom:10px;flex-wrap:nowrap"><div class="center" style="min-width:46px;border:1px solid var(--line);border-radius:10px;padding:4px"><b style="font-size:16px">${d.getDate()}</b><div class="small muted">${d.toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { month: 'short' }).toUpperCase()}</div></div>
        <div><b>${esc(e.title)}</b><div class="small muted">${evDate(e)} <span class="chip ${T[e.type] ? T[e.type][1] : ''}">${T[e.type] ? T[e.type][0] : esc(e.type)}</span></div></div></div>`; }).join('')
        : `<p class="muted small">${L('Belum ada agenda.', 'No upcoming events.')}</p>`}</div>`;
  }

  /* ---------------- courses page ---------------- */
  function coursesPage() {
    const list = (D().courses || []).filter((c) => c.kind !== 'club').sort((a, b) => (String(a.grade) + a.subject + a.classes).localeCompare(String(b.grade) + b.subject + b.classes));
    const act = list.filter((c) => !c.archived), arch = list.filter((c) => c.archived);
    const card = (c) => `<a class="card ccard" href="#/c/${c.id}/stream"><div class="top2"><div class="ico">${subjIcon(c.subject)}</div><div><div class="s">${esc(c.subject)}</div><div class="muted small">${esc(c.classes)}${c.term ? ' · ' + esc(c.term) : ''}</div></div></div>
      <div class="small muted" style="margin-top:10px">${isT() ? `${Calc.courseStudents(c.id).length} ${t('students').toLowerCase()}${c.code ? ' · ' + icon('key') + ' ' + esc(c.code) : ''}` : esc(c.teacher_name || '')}</div>
      <div class="small muted" style="margin-top:4px">${(D().timetable || []).filter((x) => x.course_id === c.id).sort((a, b) => a.day - b.day).map((x) => `${DAYS()[x.day].slice(0, 3)} ${esc(x.start || x.period)}`).join(' · ')}</div></a>`;
    const groups = {};
    act.forEach((c) => { const k = c.grade ? (App.lang() === 'id' ? 'Kelas ' : 'Grade ') + c.grade : L('Lainnya', 'Other'); (groups[k] = groups[k] || []).push(c); });
    Teacher.shell(`<div class="hero"><h1>${isT() ? L('Kelas yang saya ajar', 'Courses I teach') : t('myCourses')}</h1><div class="row"><span class="muted">${act.length} ${t('courses').toLowerCase()}</span>${isT() ? `<span class="grow"></span><button class="pri" id="new">${icon('plus')}${t('newCourse')}</button>` : ''}</div></div>
      ${act.length ? Object.keys(groups).sort().map((k) => `<h3 style="margin:18px 0 10px">${esc(k)}</h3><div class="grid">${groups[k].map(card).join('')}</div>`).join('') : `<div class="card empty">${t('noData')}</div>`}
      ${arch.length ? `<h3 class="muted" style="margin:24px 0 10px">${t('archived')}</h3><div class="grid">${arch.map(card).join('')}</div>` : ''}`, 'courses');
    const n = $('#new'); if (n) n.onclick = () => Teacher.courseForm();
  }

  /* ---------------- timetable ---------------- */
  function slotForm(sl, preset) {
    const isNew = !sl;
    sl = sl || Object.assign({ day: 1, period: '', start: '', end: '', room: '' }, preset || {});
    const cs = (D().courses || []).filter((c) => !c.archived);
    if (!cs.length) return toast(L('Buat kelas dulu.', 'Create a course first.'), true);
    const m = modal(`<h2>${isNew ? L('Tambah jam pelajaran', 'Add lesson slot') : t('edit')}</h2>
      <div class="field"><label>${t('courses')}</label><select id="s-c">${cs.map((c) => `<option value="${c.id}" ${c.id === sl.course_id ? 'selected' : ''}>${esc(c.subject)} · ${esc(c.classes)}</option>`).join('')}</select></div>
      <div class="f2"><div class="field"><label>${t('day')}</label><select id="s-d">${[1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}" ${Number(sl.day) === d ? 'selected' : ''}>${DAYS()[d]}</option>`).join('')}</select></div>
        <div class="field"><label>${t('period')}</label><input id="s-p" value="${esc(sl.period)}" placeholder="1-2"></div></div>
      <div class="f3"><div class="field"><label>${t('start')}</label><input id="s-s" type="time" value="${esc(sl.start)}"></div><div class="field"><label>${t('end')}</label><input id="s-e" type="time" value="${esc(sl.end)}"></div>
        <div class="field"><label>${t('room')}</label><input id="s-r" value="${esc(sl.room)}" placeholder="Lab Komputer"></div></div>
      <div class="foot">${!isNew ? `<button class="danger" id="s-x" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="s-ok">${t('save')}</button></div>`);
    $('#s-ok', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('saveSlot', { slot: { id: sl.id, course_id: $('#s-c', m.el).value, day: $('#s-d', m.el).value, period: $('#s-p', m.el).value.trim(), start: $('#s-s', m.el).value, end: $('#s-e', m.el).value, room: $('#s-r', m.el).value.trim() } });
      upsert('timetable', r); m.close(); App.render();
    });
    const x = $('#s-x', m.el);
    if (x) x.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteSlot', { id: sl.id }); drop('timetable', (y) => y.id === sl.id); m.close(); App.render(); };
  }

  function timetable() {
    const all = D().timetable || [];
    const days = [1, 2, 3, 4, 5].concat(all.some((x) => Number(x.day) === 6) ? [6] : []);
    const keys = [...new Set(all.filter((x) => days.includes(Number(x.day))).map((x) => (x.start || '') + '|' + (x.end || '') + '|' + (x.period || '')))].sort();
    const today = isoDay();
    const cell = (d, k) => all.filter((x) => Number(x.day) === d && (x.start || '') + '|' + (x.end || '') + '|' + (x.period || '') === k && course(x.course_id).id).map((x) => {
      const c = course(x.course_id);
      return `<div class="slot" data-sl="${x.id}" style="background:var(--pri-2);border-radius:10px;padding:8px 10px;margin:2px 0;cursor:${isT() ? 'pointer' : 'default'}"><b style="color:var(--pri-d)">${esc(c.subject)}</b><div class="small">${esc(c.classes)}${x.room ? ' · ' + esc(x.room) : ''}</div></div>`;
    }).join('');
    Teacher.shell(`<div class="hero"><h1>${L('Jadwal pelajaran', 'Timetable')}</h1><div class="row"><span class="muted">${all.length} ${L('jam pelajaran per minggu', 'lessons per week')}</span><span class="grow"></span>
        ${isT() ? `<button class="pri" id="add">${icon('plus')}${L('Tambah jam pelajaran', 'Add lesson slot')}</button>` : ''}</div></div>
      ${keys.length ? `<div class="tbl"><table style="table-layout:fixed"><thead><tr><th style="width:110px">${App.lang() === 'id' ? 'Jam' : 'Time'}</th>${days.map((d) => `<th style="${d === today ? 'color:var(--pri);background:var(--pri-2)' : ''}">${DAYS()[d]}</th>`).join('')}</tr></thead><tbody>
        ${keys.map((k) => { const [st, en, pe] = k.split('|'); return `<tr><td class="small nowrap"><b>${pe ? (App.lang() === 'id' ? 'Jam ' : 'P') + esc(pe) : ''}</b><br>${esc(st)}${en ? '–' + esc(en) : ''}</td>${days.map((d) => `<td style="${d === today ? 'background:#fcfaff' : ''}">${cell(d, k)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`
        : `<div class="card empty">${isT() ? L('Jadwal masih kosong. Klik Tambah jam pelajaran untuk mengisi, misalnya Senin jam 1-2, 07:30–08:50.', 'The timetable is empty. Click Add lesson slot, e.g. Monday period 1-2, 07:30–08:50.') : L('Guru belum mengisi jadwal.', 'Your teachers have not filled in the timetable yet.')}</div>`}
      ${isT() ? `<p class="small muted" style="margin-top:10px">${L('Klik sebuah jam pelajaran untuk mengubah atau menghapus. Jadwal hari ini muncul di Dashboard dengan tombol Jurnal dan Presensi.', 'Click a slot to edit or delete it. Today\'s slots show on the Dashboard with Journal and Register buttons.')}</p>` : ''}`, 'timetable');
    if (isT()) {
      $('#add').onclick = () => slotForm();
      $$('[data-sl]').forEach((x) => (x.onclick = () => slotForm(D().byId[x.dataset.sl])));
    }
  }

  /* ---------------- academic calendar ---------------- */
  function eventForm(ev) {
    const isNew = !ev;
    ev = ev || { type: 'event', start: App.today(), end: '' };
    const T = TYPE();
    const m = modal(`<h2>${isNew ? L('Agenda baru', 'New event') : t('edit')}</h2>
      <div class="field"><label>${t('title')}</label><input id="e-t" value="${esc(ev.title || '')}"></div>
      <div class="f3"><div class="field"><label>${t('start')}</label><input id="e-s" type="date" value="${esc(ev.start)}"></div><div class="field"><label>${t('end')}</label><input id="e-e" type="date" value="${esc(ev.end && ev.end !== ev.start ? ev.end : '')}"></div>
        <div class="field"><label>${t('type')}</label><select id="e-y">${Object.keys(T).map((k) => `<option value="${k}" ${k === ev.type ? 'selected' : ''}>${T[k][0]}</option>`).join('')}</select></div></div>
      <div class="field"><label>${L('Catatan', 'Note')}</label><input id="e-n" value="${esc(ev.note || '')}"></div>
      <div class="foot">${!isNew ? `<button class="danger" id="e-x" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="e-ok">${t('save')}</button></div>`);
    $('#e-ok', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('saveEvent', { event: { id: ev.id, title: $('#e-t', m.el).value, start: $('#e-s', m.el).value, end: $('#e-e', m.el).value, type: $('#e-y', m.el).value, note: $('#e-n', m.el).value } });
      upsert('calendar', r); m.close(); App.render();
    });
    const x = $('#e-x', m.el);
    if (x) x.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteEvent', { id: ev.id }); drop('calendar', (y) => y.id === ev.id); m.close(); App.render(); };
  }

  function calendar() {
    const admin = !!S.user.admin;
    const list = (D().calendar || []).slice().sort((a, b) => a.start.localeCompare(b.start));
    const T = TYPE();
    const today = App.today();
    const months = {};
    list.forEach((e) => { const k = e.start.slice(0, 7); (months[k] = months[k] || []).push(e); });
    const hasTpl = list.some((e) => e.template === true);
    const y = new Date().getMonth() >= 5 ? new Date().getFullYear() : new Date().getFullYear() - 1;
    Teacher.shell(`<div class="hero"><h1>${L('Kalender akademik', 'Academic calendar')}</h1><div class="row"><span class="muted">${list.length} ${L('agenda', 'events')}</span>
        ${Object.keys(T).map((k) => `<span class="chip ${T[k][1]}">${T[k][0]}</span>`).join('')}<span class="grow"></span>
        ${admin ? `${!list.length ? `<button id="seed">${L('Isi template', 'Fill with template')} ${y}/${y + 1}</button>` : ''}${hasTpl ? `<button class="danger" id="untpl">${L('Hapus semua contoh', 'Remove all samples')}</button>` : ''}<button class="pri" id="add">${icon('plus')}${L('Agenda baru', 'New event')}</button>` : ''}</div></div>
      ${hasTpl ? `<div class="note" style="margin-bottom:14px">${L('Agenda bertanda <b>(contoh)</b> adalah template. Ganti atau hapus setelah kalender resmi sekolah keluar.', 'Events marked <b>(contoh)</b> are a template. Replace or remove them once the official school calendar is out.')}</div>` : ''}
      ${list.length ? Object.keys(months).sort().map((k) => `<div class="card" style="margin-bottom:14px"><h3>${new Date(k + '-01T00:00:00').toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' })}</h3>
        ${months[k].map((e) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);flex-wrap:nowrap;${(e.end || e.start) < today ? 'opacity:.55' : ''}"><div class="small nowrap" style="min-width:190px">${evDate(e)}</div><div class="grow"><b>${esc(e.title)}</b>${e.note ? `<div class="small muted">${esc(e.note)}</div>` : ''}</div>
          <span class="chip ${T[e.type] ? T[e.type][1] : ''}">${T[e.type] ? T[e.type][0] : esc(e.type)}</span>${admin ? `<button class="sm" data-ev="${e.id}">${t('edit')}</button>` : ''}</div>`).join('')}</div>`).join('')
        : `<div class="card empty">${admin ? L('Kalender masih kosong. Klik "Isi template" untuk contoh satu tahun ajaran, lalu sesuaikan.', 'The calendar is empty. Click "Fill with template" for a sample school year, then adjust it.') : L('Kalender akademik belum diisi admin.', 'The academic calendar has not been filled in yet.')}</div>`}`, 'calendar');
    if (admin) {
      $('#add').onclick = () => eventForm();
      $$('[data-ev]').forEach((b) => (b.onclick = () => eventForm(D().byId[b.dataset.ev])));
      const sd = $('#seed'); if (sd) sd.onclick = (e) => busy(e.target, async () => { S.data.calendar = await api('seedCalendar', { year: y }); App.index(); App.render(); });
      const ut = $('#untpl'); if (ut) ut.onclick = async () => { if (!(await confirmBox(L('Hapus semua agenda contoh?', 'Remove all sample events?')))) return; await api('deleteEvent', { templates: true }); drop('calendar', (x) => x.template === true); App.render(); };
    }
  }

  window.Schedule = { todayCard, bindToday, agendaCard, coursesPage, timetable, calendar };
})();
