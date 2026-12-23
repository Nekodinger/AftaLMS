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
      <div class="small muted" style="margin-top:10px">${isT() ? `${Calc.courseStudents(c.id).length} ${t('students').toLowerCase()}` : esc(c.teacher_name || '')}</div>
      <div class="small muted" style="margin-top:4px">${(D().timetable || []).filter((x) => x.course_id === c.id).sort((a, b) => a.day - b.day).map((x) => `${DAYS()[x.day].slice(0, 3)} ${esc(x.start || x.period)}`).join(' · ')}</div></a>`;
    const groups = {};
    act.forEach((c) => { const k = c.grade ? (App.lang() === 'id' ? 'Kelas ' : 'Grade ') + c.grade : L('Lainnya', 'Other'); (groups[k] = groups[k] || []).push(c); });
    Teacher.shell(`<div class="hero"><h1>${isT() ? L('Kelas yang saya ajar', 'Courses I teach') : t('myCourses')}</h1><div class="row"><span class="muted">${act.length} ${t('courses').toLowerCase()}</span>${S.user.admin ? `<span class="grow"></span><button class="pri" id="new">${icon('plus')}${t('newCourse')}</button>` : ''}</div></div>
      ${act.length ? Object.keys(groups).sort().map((k) => `<h3 style="margin:18px 0 10px">${esc(k)}</h3><div class="grid">${groups[k].map(card).join('')}</div>`).join('') : `<div class="card empty">${t('noData')}</div>`}
      ${arch.length ? `<h3 class="muted" style="margin:24px 0 10px">${t('archived')}</h3><div class="grid">${arch.map(card).join('')}</div>` : ''}`, 'courses');
    const n = $('#new'); if (n) n.onclick = () => Teacher.courseForm();
  }

  /* ---------------- timetable ---------------- */
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const toMin = (x) => { const m = String(x || '').match(/^(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 9999; };
  const fixTime = (x) => { const m = String(x || '').trim().match(/^(\d{1,2})[:.](\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
  const schoolMode = () => S.user.admin && App.LS.get('ttmode', 'mine') === 'school';
  const allCourses = () => (S.user.admin && D().all_courses ? D().all_courses : (D().courses || []));
  const cById = (id) => allCourses().find((c) => c.id === id) || course(id);
  const sourceSlots = () => (schoolMode() ? D().school_timetable || [] : D().timetable || []);
  const groupOf = (sl) => (sl.group ? sourceSlots().filter((x) => x.group === sl.group && x.course_id === sl.course_id) : [sl]);

  /** One lesson on one or more days; times can differ per day. */
  function slotForm(sl, preset) {
    const isNew = !sl;
    const rows = isNew ? [] : groupOf(sl).sort((x, y) => x.day - y.day);
    const cs = (schoolMode() ? allCourses() : (D().courses || [])).filter((c) => !c.archived).sort((x, y) => String(x.subject + x.classes).localeCompare(String(y.subject + y.classes)));
    if (!cs.length) return toast(L('Belum ada kelas. Admin membuat kelas dulu.', 'No courses yet. The admin creates courses first.'), true);
    const base = Object.assign({ course_id: (preset && preset.course_id) || cs[0].id, room: '' }, isNew ? preset || {} : rows[0]);
    const per = {}; rows.forEach((r) => (per[r.day] = { period: r.period || '', start: r.start || '', end: r.end || '' }));
    if (isNew) per[(preset && preset.day) || 1] = { period: '', start: '', end: '' };
    const sameTimes = () => { const v = Object.values(per); return v.length <= 1 || v.every((x) => x.start === v[0].start && x.end === v[0].end && x.period === v[0].period); };
    let same = sameTimes();
    const days = [1, 2, 3, 4, 5, 6, 7];
    const m = modal(`<h2>${isNew ? L('Tambah jam pelajaran', 'Add lesson slot') : t('edit')}</h2>
      <div class="f2"><div class="field"><label>${t('courses')}</label><select id="s-c">${cs.map((c) => `<option value="${c.id}" ${c.id === base.course_id ? 'selected' : ''}>${esc(c.subject)} · ${esc(c.classes)}${schoolMode() && c.teacher_name ? ' — ' + esc(c.teacher_name) : ''}</option>`).join('')}</select></div>
        <div class="field"><label>${t('room')}</label><input id="s-r" value="${esc(base.room || '')}" placeholder="Lab Komputer"></div></div>
      <div class="field"><label>${L('Hari (bisa pilih lebih dari satu)', 'Days (pick one or more)')}</label><div class="daychips">${days.map((d) => `<button type="button" class="dchip ${per[d] ? 'on' : ''}" data-d="${d}">${DAYS()[d].slice(0, 3)}</button>`).join('')}</div></div>
      ${App.sw('id="s-same"', same, L('Jam sama setiap hari', 'Same times every day'))}
      <div id="s-times" style="margin-top:10px"></div>
      <div class="foot">${!isNew ? `<button class="danger" id="s-x" style="margin-right:auto">${t('del')}${rows.length > 1 ? ` (${rows.length} ${L('hari', 'days')})` : ''}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="s-ok">${t('save')}</button></div>`);
    const readTimes = () => {
      $$('[data-tr]', m.el).forEach((r) => {
        const v = { period: $('.tp', r).value.trim(), start: $('.ts', r).value, end: $('.te', r).value };
        if (r.dataset.tr === 'all') Object.keys(per).forEach((d) => (per[d] = Object.assign({}, v))); else if (per[r.dataset.tr]) per[r.dataset.tr] = v;
      });
    };
    const row = (key, label, v) => `<div class="trow" data-tr="${key}"><b class="tday">${label}</b><input class="tp" value="${esc(v.period)}" placeholder="${t('period')} (1-2)"><input class="ts" type="time" value="${esc(v.start)}"><span class="muted">–</span><input class="te" type="time" value="${esc(v.end)}"></div>`;
    const draw = () => {
      const ds = Object.keys(per).map(Number).sort();
      if (!ds.length) { $('#s-times', m.el).innerHTML = `<p class="small muted">${L('Pilih minimal satu hari.', 'Pick at least one day.')}</p>`; return; }
      $('#s-times', m.el).innerHTML = same ? row('all', ds.map((d) => DAYS()[d].slice(0, 3)).join(', '), per[ds[0]]) : ds.map((d) => row(d, DAYS()[d], per[d])).join('');
      $$('.ts', m.el).forEach((x) => x.addEventListener('change', () => { const r = x.closest('.trow'), e = $('.te', r); if (x.value && !e.value) { const mm = toMin(x.value) + 40; e.value = String(Math.floor(mm / 60) % 24).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0'); } }));
    };
    draw();
    $$('[data-d]', m.el).forEach((b) => (b.onclick = () => {
      readTimes();
      const d = Number(b.dataset.d);
      if (per[d]) delete per[d]; else { const first = Object.values(per)[0] || { period: '', start: '', end: '' }; per[d] = Object.assign({}, first); }
      b.classList.toggle('on', !!per[d]); draw();
    }));
    $('#s-same', m.el).onchange = (e) => { readTimes(); same = e.target.checked; if (same) { const f = per[Object.keys(per).map(Number).sort()[0]]; Object.keys(per).forEach((d) => (per[d] = Object.assign({}, f))); } draw(); };
    $('#s-ok', m.el).onclick = (e) => busy(e.target, async () => {
      readTimes();
      const list = Object.keys(per).map(Number).sort().map((d) => Object.assign({ day: d }, per[d]));
      if (!list.length) throw new Error(L('Pilih minimal satu hari.', 'Pick at least one day.'));
      list.forEach((x) => { if (x.start && x.end && toMin(x.end) <= toMin(x.start)) throw new Error(`${DAYS()[x.day]}: ${L('jam selesai harus setelah jam mulai.', 'end time must be after start time.')}`); });
      await api('saveSlots', { slots: { group: base.group || '', ids: rows.filter((r) => !r.group).map((r) => r.id), course_id: $('#s-c', m.el).value, room: $('#s-r', m.el).value.trim(), days: list } });
      m.close(); await App.load(); App.render(); toast(t('saved'));
    });
    const x = $('#s-x', m.el);
    if (x) x.onclick = async () => {
      if (!(await confirmBox(rows.length > 1 ? L(`Hapus jam pelajaran ini di ${rows.length} hari?`, `Delete this lesson on all ${rows.length} days?`) : t('confirmDelete')))) return;
      await busy(x, async () => { if (base.group) await api('deleteSlot', { group: base.group }); else for (const r of rows) await api('deleteSlot', { id: r.id }); m.close(); await App.load(); App.render(); });
    };
  }

  /* ---------- aSc Timetables import (XML export) + CSV fallback ---------- */
  function parseAsc(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror') || !doc.querySelector('timetable')) throw new Error(L('Bukan file XML aSc Timetables.', 'Not an aSc Timetables XML file.'));
    const map = (sel) => { const o = {}; doc.querySelectorAll(sel).forEach((n) => (o[n.getAttribute('id')] = n)); return o; };
    const subjects = map('subjects > subject'), classes = map('classes > class'), teachers = map('teachers > teacher'), rooms = map('classrooms > classroom'), lessons = map('lessons > lesson'), daysdefs = {};
    doc.querySelectorAll('daysdefs > daysdef').forEach((n) => { daysdefs[n.getAttribute('id')] = n.getAttribute('days'); });
    const periods = {};
    doc.querySelectorAll('periods > period').forEach((n) => { periods[String(n.getAttribute('period') || n.getAttribute('name'))] = { start: fixTime(n.getAttribute('starttime')), end: fixTime(n.getAttribute('endtime')) }; });
    const nm = (n) => (n ? n.getAttribute('name') || [n.getAttribute('firstname'), n.getAttribute('lastname')].filter(Boolean).join(' ') || n.getAttribute('short') || '' : '');
    const ids = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
    const byLessonDay = {};
    doc.querySelectorAll('cards > card').forEach((c) => {
      const L0 = lessons[c.getAttribute('lessonid')]; if (!L0) return;
      let mask = c.getAttribute('days') || daysdefs[L0.getAttribute('daysdefid')] || '';
      if (!/[01]/.test(mask)) return;
      const ppc = Number(L0.getAttribute('periodspercard')) || 1;
      const p0 = Number(c.getAttribute('period'));
      const room = ids(c.getAttribute('classroomids')).map((r) => nm(rooms[r])).join(', ');
      [...mask].forEach((ch, i) => {
        if (ch !== '1' || i > 6) return;
        const k = L0.getAttribute('id') + '|' + (i + 1);
        const e = (byLessonDay[k] = byLessonDay[k] || { lesson: L0, day: i + 1, periods: new Set(), room });
        for (let q = 0; q < ppc; q++) e.periods.add(p0 + q);
        if (room && !e.room) e.room = room;
      });
    });
    const out = [];
    Object.values(byLessonDay).forEach((e) => {
      const ps = [...e.periods].sort((x, y) => x - y);
      let run = [ps[0]];
      const flush = () => { const a0 = periods[String(run[0])] || {}, z = periods[String(run[run.length - 1])] || {}; out.push({ lid: e.lesson.getAttribute('id'), subject: nm(subjects[e.lesson.getAttribute('subjectid')]), classes: ids(e.lesson.getAttribute('classids')).map((c) => nm(classes[c])), teachers: ids(e.lesson.getAttribute('teacherids')).map((x) => nm(teachers[x])), day: e.day, period: run.length > 1 ? run[0] + '-' + run[run.length - 1] : String(run[0]), start: a0.start || '', end: z.end || '', room: e.room || '' }); };
      for (let i = 1; i < ps.length; i++) { if (ps[i] === run[run.length - 1] + 1) run.push(ps[i]); else { flush(); run = [ps[i]]; } }
      flush();
    });
    return out;
  }
  const DAYNAMES = { senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6, minggu: 7, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7, sen: 1, sel: 2, rab: 3, kam: 4, jum: 5, sab: 6, min: 7 };
  function parseCsv(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const sep = lines[0] && lines[0].includes(';') ? ';' : lines[0] && lines[0].includes('\t') ? '\t' : ',';
    const out = [];
    lines.forEach((l, i) => {
      const c = l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
      const day = Number(c[0]) || DAYNAMES[c[0].toLowerCase()];
      if (!day) { if (i === 0) return; throw new Error(L(`Baris ${i + 1}: hari tidak dikenal "${c[0]}".`, `Line ${i + 1}: unknown day "${c[0]}".`)); }
      out.push({ lid: 'csv_' + norm(c[4]) + '_' + norm(c[5]), day, start: fixTime(c[1]), end: fixTime(c[2]), period: c[3] || '', subject: c[4] || '', classes: [c[5] || ''], room: c[6] || '', teachers: c[7] ? [c[7]] : [] });
    });
    return out;
  }

  function importForm() {
    const admin = !!S.user.admin;
    const m = modal(`<h2>${L('Impor jadwal', 'Import timetable')}</h2>
      <p class="small muted">${L('Dari <b>aSc Timetables</b>: menu <i>File → Export → XML</i> (aSc XML), lalu unggah file .xml di sini. Bisa juga CSV dengan kolom: <code>Hari; Mulai; Selesai; Jam ke; Mapel; Kelas; Ruang; Guru</code>.', 'From <b>aSc Timetables</b>: <i>File → Export → XML</i>, then upload the .xml here. A CSV also works with columns: <code>Day; Start; End; Period; Subject; Class; Room; Teacher</code>.')}</p>
      <label class="drop" id="i-drop">${icon('upload')}<span id="i-fn">${L('Pilih atau seret file .xml / .csv', 'Choose or drop an .xml / .csv file')}</span><input type="file" id="i-f" accept=".xml,.csv,.txt,text/xml,text/csv" hidden></label>
      <div id="i-map" style="margin-top:14px"></div>
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="i-ok" disabled>${L('Impor', 'Import')}</button></div>`, { wide: true });
    let slots = [], combos = [];
    const courses = (admin ? allCourses() : D().courses || []).filter((c) => !c.archived);
    const matchCourse = (k) => courses.find((c) => norm(c.subject) === norm(k.subject) && (norm(c.classes) === norm(k.classes.join(',')) || k.classes.some((x) => String(c.classes).split(/[,;]/).map(norm).includes(norm(x)))));
    const matchTeacher = (names) => { const ts = D().teachers || []; for (const n of names) { const f = ts.find((x) => norm(x.name) === norm(n)) || ts.find((x) => norm(x.name).includes(norm(n)) || norm(n).includes(norm(x.name))); if (f) return f.id; } return ''; };
    const load = async (f) => {
      if (!f) return;
      try {
        const text = await f.text();
        slots = /<timetable/i.test(text) ? parseAsc(text) : parseCsv(text);
        if (!slots.length) throw new Error(L('Tidak ada jam pelajaran di file ini.', 'No lessons found in this file.'));
      } catch (e) { toast(e.message, true); return; }
      $('#i-fn', m.el).innerHTML = `<b>${esc(f.name)}</b> · ${slots.length} ${L('jam pelajaran', 'slots')}`; $('#i-drop', m.el).classList.add('on');
      const by = {};
      slots.forEach((x) => { const k = norm(x.subject) + '|' + x.classes.map(norm).join(','); (by[k] = by[k] || { key: k, subject: x.subject, classes: x.classes, teachers: x.teachers, n: 0 }).n++; });
      combos = Object.values(by).sort((a, b) => (a.classes.join() + a.subject).localeCompare(b.classes.join() + b.subject));
      combos.forEach((k) => { const c = matchCourse(k); k.target = c ? c.id : admin ? 'new' : ''; k.teacher = matchTeacher(k.teachers) || S.user.id; });
      const teachers = (D().teachers || []).slice().sort((a, b) => a.name.localeCompare(b.name));
      $('#i-map', m.el).innerHTML = `<div class="tbl" style="max-height:44vh;overflow:auto"><table><thead><tr><th>${L('Di file', 'In the file')}</th><th>${L('Masuk ke kelas', 'Goes to course')}</th>${admin ? `<th>${L('Guru (jika kelas baru)', 'Teacher (if new)')}</th>` : ''}</tr></thead><tbody>
        ${combos.map((k, i) => `<tr><td><b>${esc(k.subject)}</b> · ${esc(k.classes.join(', '))}<div class="small muted">${k.n} ${L('jam', 'slots')}${k.teachers.length ? ' · ' + esc(k.teachers.join(', ')) : ''}</div></td>
          <td><select data-k="${i}"><option value="">— ${L('lewati', 'skip')} —</option>${admin ? `<option value="new" ${k.target === 'new' ? 'selected' : ''}>+ ${L('Buat kelas baru', 'Create new course')}</option>` : ''}${courses.map((c) => `<option value="${c.id}" ${c.id === k.target ? 'selected' : ''}>${esc(c.subject)} · ${esc(c.classes)}</option>`).join('')}</select></td>
          ${admin ? `<td><select data-t="${i}">${teachers.map((x) => `<option value="${x.id}" ${x.id === k.teacher ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></td>` : ''}</tr>`).join('')}</tbody></table></div>
        <div style="margin-top:10px">${App.sw('id="i-rep" checked', true, L('Ganti jadwal lama untuk kelas-kelas yang diimpor', 'Replace existing slots of the imported courses'))}${admin ? App.sw('id="i-enr" checked', true, L('Kelas baru: langsung masukkan siswa dengan kelas yang sama', 'New courses: add students of the same class'), '') : ''}</div>
        ${!admin ? `<p class="small muted">${L('Hanya kelas yang Bapak/Ibu ampu yang bisa dipilih. Kelas lain dilewati.', 'Only courses you teach can be chosen. Others are skipped.')}</p>` : ''}`;
      $$('[data-k]', m.el).forEach((x) => (x.onchange = () => { combos[x.dataset.k].target = x.value; const ts = $(`[data-t="${x.dataset.k}"]`, m.el); if (ts) ts.disabled = x.value !== 'new'; }));
      $$('[data-t]', m.el).forEach((x) => { x.disabled = combos[x.dataset.t].target !== 'new'; x.onchange = () => (combos[x.dataset.t].teacher = x.value); });
      $('#i-ok', m.el).disabled = false;
    };
    $('#i-f', m.el).onchange = (e) => load(e.target.files[0]);
    const dz = $('#i-drop', m.el);
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); load(e.dataTransfer.files[0]); };
    $('#i-ok', m.el).onclick = (e) => busy(e.target, async () => {
      const target = {};
      for (const k of combos) {
        if (k.target === 'new') {
          const c = await api('saveCourse', { enrollClass: $('#i-enr', m.el) ? $('#i-enr', m.el).checked : false, course: { subject: k.subject, classes: k.classes.join(', '), grade: (String(k.classes[0] || '').match(/\d+/) || [''])[0], teacher_id: k.teacher, term: D().activeTerm || '' } });
          target[k.key] = c.id;
        } else if (k.target) target[k.key] = k.target;
      }
      const list = slots.map((x) => { const id = target[norm(x.subject) + '|' + x.classes.map(norm).join(',')]; return id ? { course_id: id, day: x.day, period: x.period, start: x.start, end: x.end, room: x.room, group: 'asc_' + id.slice(-6) + '_' + norm(x.lid).slice(-8) } : null; }).filter(Boolean);
      if (!list.length) throw new Error(L('Tidak ada yang diimpor: semua dilewati.', 'Nothing to import: everything was skipped.'));
      const r = await api('importTimetable', { slots: list, replace: $('#i-rep', m.el).checked });
      m.close(); await App.load(); App.render(); toast(`${r.slots.length} ${L('jam pelajaran diimpor', 'slots imported')}`);
    }, L('Mengimpor…', 'Importing…'));
  }

  function timetable() {
    const admin = !!S.user.admin;
    const school = schoolMode();
    let all = sourceSlots().filter((x) => cById(x.course_id).id && !cById(x.course_id).archived);
    const f = App.LS.get('ttf', '');
    const classes = [...new Set(allCourses().flatMap((c) => String(c.classes || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)))].sort();
    const tch = (D().teachers || []).slice().sort((a, b) => a.name.localeCompare(b.name));
    if (school && f) all = all.filter((x) => { const c = cById(x.course_id); return f.startsWith('t:') ? c.teacher_id === f.slice(2) : String(c.classes).split(/[,;]/).map(norm).includes(norm(f.slice(2))); });
    const days = [1, 2, 3, 4, 5].concat(all.some((x) => Number(x.day) === 6) ? [6] : []).concat(all.some((x) => Number(x.day) === 7) ? [7] : []);
    const today = isoDay();
    const canEdit = isT();
    const card = (x) => { const c = cById(x.course_id); const multi = x.group && all.filter((y) => y.group === x.group).length > 1; return `<div class="tslot" data-sl="${x.id}" style="cursor:${canEdit ? 'pointer' : 'default'}"><div class="tst">${esc(x.start || '')}${x.end ? '–' + esc(x.end) : ''}${x.period ? ` <span class="muted">· ${App.lang() === 'id' ? 'Jam ' : 'P'}${esc(x.period)}</span>` : ''}</div><b>${esc(c.subject)}</b><div class="small">${esc(c.classes || '')}${x.room ? ' · ' + esc(x.room) : ''}</div>${school ? `<div class="small muted">${esc(c.teacher_name || '')}</div>` : ''}${multi ? `<span class="trep" title="${L('Berulang di beberapa hari', 'Repeats on several days')}">↻</span>` : ''}</div>`; };
    Teacher.shell(`<div class="hero"><h1>${L('Jadwal pelajaran', 'Timetable')}</h1><div class="row"><span class="muted">${all.length} ${L('jam pelajaran per minggu', 'lessons per week')}</span>
        ${admin ? `<div class="seg" style="margin:0"><button data-mode="mine" class="${!school ? 'on' : ''}">${L('Jadwal saya', 'My timetable')}</button><button data-mode="school" class="${school ? 'on' : ''}">${L('Jadwal sekolah', 'School timetable')}</button></div>` : ''}
        ${school ? `<select id="ttf" style="width:auto"><option value="">${L('Semua', 'All')}</option><optgroup label="${L('Per kelas', 'By class')}">${classes.map((x) => `<option value="c:${esc(x)}" ${f === 'c:' + x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup><optgroup label="${L('Per guru', 'By teacher')}">${tch.map((x) => `<option value="t:${x.id}" ${f === 't:' + x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup></select>` : ''}
        <span class="grow"></span>${canEdit ? `<button id="imp">${icon('upload')}${L('Impor aSc / CSV', 'Import aSc / CSV')}</button><button class="pri" id="add">${icon('plus')}${L('Tambah jam pelajaran', 'Add lesson slot')}</button>` : ''}</div></div>
      ${all.length ? `<div class="tweek" style="grid-template-columns:repeat(${days.length},minmax(150px,1fr))">${days.map((d) => `<div class="tcol ${d === today ? 'today' : ''}"><div class="tch">${DAYS()[d]}${d === today ? ` <span class="chip">${L('hari ini', 'today')}</span>` : ''}</div>
          ${all.filter((x) => Number(x.day) === d).sort((a, b) => toMin(a.start) - toMin(b.start) || String(a.period).localeCompare(String(b.period))).map(card).join('') || `<div class="small muted" style="padding:8px">–</div>`}
          ${canEdit ? `<button class="sm link tadd" data-add="${d}">${icon('plus')}${L('Tambah', 'Add')}</button>` : ''}</div>`).join('')}</div>`
        : `<div class="card empty">${canEdit ? L('Jadwal masih kosong. Klik "Tambah jam pelajaran" (bisa pilih beberapa hari sekaligus, jamnya boleh beda tiap hari), atau "Impor aSc / CSV" dari aSc Timetables.', 'The timetable is empty. Click "Add lesson slot" (pick several days at once, each with its own times) or import from aSc Timetables.') : L('Guru belum mengisi jadwal.', 'Your teachers have not filled in the timetable yet.')}</div>`}
      ${canEdit ? `<p class="small muted" style="margin-top:10px">${L('Klik jam pelajaran untuk mengubah atau menghapus semua harinya sekaligus. ↻ = berulang di beberapa hari.', 'Click a slot to edit or delete it on all its days. ↻ = repeats on several days.')}</p>` : ''}`, 'timetable');
    $$('[data-mode]').forEach((b) => (b.onclick = () => { App.LS.set('ttmode', b.dataset.mode); App.render(); }));
    const ff = $('#ttf'); if (ff) ff.onchange = () => { App.LS.set('ttf', ff.value); App.render(); };
    if (canEdit) {
      $('#add').onclick = () => slotForm(null);
      $('#imp').onclick = importForm;
      $$('[data-add]').forEach((b) => (b.onclick = () => slotForm(null, { day: Number(b.dataset.add) })));
      $$('[data-sl]').forEach((x) => (x.onclick = () => slotForm(sourceSlots().find((y) => y.id === x.dataset.sl))));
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
      ${list.length ? Object.keys(months).sort().map((k) => `<div class="card" data-month="${k}" style="margin-bottom:14px"><h3>${new Date(k + '-01T00:00:00').toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' })}</h3>
        ${months[k].map((e) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);flex-wrap:nowrap;${(e.end || e.start) < today ? 'opacity:.55' : ''}"><div class="small nowrap" style="min-width:190px">${evDate(e)}</div><div class="grow"><b>${esc(e.title)}</b>${e.note ? `<div class="small muted">${App.linkify(e.note)}</div>` : ''}</div>
          <span class="chip ${T[e.type] ? T[e.type][1] : ''}">${T[e.type] ? T[e.type][0] : esc(e.type)}</span>${admin ? `<button class="sm" data-ev="${e.id}">${t('edit')}</button>` : ''}</div>`).join('')}</div>`).join('')
        : `<div class="card empty">${admin ? L('Kalender masih kosong. Klik "Isi template" untuk contoh satu tahun ajaran, lalu sesuaikan.', 'The calendar is empty. Click "Fill with template" for a sample school year, then adjust it.') : L('Kalender akademik belum diisi admin.', 'The academic calendar has not been filled in yet.')}</div>`}`, 'calendar');
    const cur = $(`[data-month="${today.slice(0, 7)}"]`) || $$('[data-month]').find((x) => x.dataset.month >= today.slice(0, 7));
    if (cur && cur !== $('[data-month]')) setTimeout(() => cur.scrollIntoView({ block: 'start' }), 0);
    if (admin) {
      $('#add').onclick = () => eventForm();
      $$('[data-ev]').forEach((b) => (b.onclick = () => eventForm(D().byId[b.dataset.ev])));
      const sd = $('#seed'); if (sd) sd.onclick = (e) => busy(e.target, async () => { S.data.calendar = await api('seedCalendar', { year: y }); App.index(); App.render(); });
      const ut = $('#untpl'); if (ut) ut.onclick = async () => { if (!(await confirmBox(L('Hapus semua agenda contoh?', 'Remove all sample events?')))) return; await api('deleteEvent', { templates: true }); drop('calendar', (x) => x.template === true); App.render(); };
    }
  }

  window.Schedule = { parseAsc, parseCsv, todayCard, bindToday, agendaCard, coursesPage, timetable, calendar };
})();
