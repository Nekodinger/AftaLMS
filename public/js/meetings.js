/* Lessons (meetings): attendance register and teaching journal. */
(function () {
  const { esc, linkify, $, $$, t, fmtDate, api, toast, modal, confirmBox, busy, S, upsert, drop } = App;
  const C = Calc;
  const D = () => S.data;
  const ST = ['H', 'T', 'S', 'I', 'A'];
  const stLabel = (k) => (App.lang() === 'id' ? { H: 'Hadir', T: 'Terlambat', S: 'Sakit', I: 'Izin', A: 'Alpa' } : { H: 'Present', T: 'Late', S: 'Sick', I: 'Excused', A: 'Absent' })[k];
  /** Short code shown in tables: Indonesian H/T/S/I/A, English P/L/S/E/A (stored values stay H/T/S/I/A). */
  const stCode = (k) => (App.lang() === 'id' ? k : { H: 'P', T: 'L', S: 'S', I: 'E', A: 'A' }[k] || k);
  const stSelect = (sid, v) => `<select class="stsel st-${v || 'none'}" data-s="${sid}"><option value="">–</option>${ST.map((k) => `<option value="${k}" ${v === k ? 'selected' : ''}>${stLabel(k)} (${stCode(k)})</option>`).join('')}</select>`;

  function meetingsOf(cid) { return (D().meetings || []).filter((m) => m.course_id === cid).sort((a, b) => String(a.date + a.period).localeCompare(String(b.date + b.period))); }

  function meetingForm(cid, m, preset) {
    const isNew = !m;
    m = m || Object.assign({ course_id: cid, date: App.today(), period: '', topic: '', journal: '' }, preset || {});
    const studs = C.courseStudents(cid);
    const st = {};
    studs.forEach((s) => { const a = D().att[m.id + '|' + s.id]; st[s.id] = a ? a.status : (isNew ? 'H' : ''); });
    const notes = {};
    studs.forEach((s) => { const a = D().att[m.id + '|' + s.id]; notes[s.id] = a ? a.note : ''; });
    const tps = D().topics.filter((x) => x.course_id === cid);
    const md = modal(`<h2>${isNew ? t('newMeeting') : fmtDate(m.date)}</h2>
      <div class="f3"><div class="field"><label>${t('date')}</label><input type="date" id="m-date" value="${esc(m.date)}"></div>
      <div class="field"><label>${t('period')}</label><input id="m-per" value="${esc(m.period)}" placeholder="1-2"></div>
      <div class="field"><label>${t('topic')}</label><input id="m-topic" value="${esc(m.topic)}" list="m-tl"><datalist id="m-tl">${tps.map((x) => `<option value="${esc(x.title)}">`).join('')}</datalist></div></div>
      <div class="field"><label>${t('journal')}</label><textarea id="m-j" placeholder="${App.lang() === 'id' ? 'Kegiatan, ketercapaian, catatan untuk pertemuan berikutnya…' : 'What was done, how it went, notes for next lesson…'}">${esc(m.journal)}</textarea></div>
      <div class="row between"><h3 style="margin:0">${t('attendance')}</h3><span class="row small"><span class="muted" id="m-sum"></span><button class="sm" id="m-all">${t('allPresent')}</button></span></div>
      <div class="attlist">${studs.map((s, i) => `<div class="attrow"><span class="an">${i + 1}. ${esc(s.name)}</span>${stSelect(s.id, st[s.id])}<input class="m-note" data-s="${s.id}" value="${esc(notes[s.id] || '')}" placeholder="${App.lang() === 'id' ? 'Catatan' : 'Note'}"></div>`).join('') || `<div class="empty">${t('noData')}</div>`}</div>
      <div class="foot">${!isNew ? `<button class="danger" id="m-del" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="m-save">${t('save')}</button></div>`, { wide: true });
    const sum = () => { const n = {}; $$('.stsel', md.el).forEach((x) => { if (x.value) n[x.value] = (n[x.value] || 0) + 1; }); const el = $('#m-sum', md.el); if (el) el.textContent = ST.filter((k) => n[k]).map((k) => `${stLabel(k)} ${n[k]}`).join(' · '); };
    const paint = (x) => { x.className = 'stsel st-' + (x.value || 'none'); };
    $$('.stsel', md.el).forEach((x) => (x.onchange = () => { paint(x); sum(); }));
    $('#m-all', md.el).onclick = () => { $$('.stsel', md.el).forEach((x) => { x.value = 'H'; paint(x); }); sum(); };
    sum();
    $('#m-save', md.el).onclick = (e) => busy(e.target, async () => {
      const attendance = $$('.stsel', md.el).map((x) => (x.value ? { student_id: x.dataset.s, status: x.value, note: $(`.m-note[data-s="${x.dataset.s}"]`, md.el).value } : null)).filter(Boolean);
      const r = await api('saveMeeting', { meeting: { id: m.id, course_id: cid, date: $('#m-date', md.el).value, period: $('#m-per', md.el).value, topic: $('#m-topic', md.el).value, journal: $('#m-j', md.el).value }, attendance });
      upsert('meetings', r.meeting);
      drop('attendance', (a) => a.meeting_id === r.meeting.id);
      D().attendance.push(...r.attendance); App.index();
      md.close(); App.render(); toast(t('saved'));
    });
    const del = $('#m-del', md.el);
    if (del) del.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteMeeting', { id: m.id }); drop('meetings', (x) => x.id === m.id); drop('attendance', (a) => a.meeting_id === m.id); md.close(); App.render(); };
  }

  function downloadAttendance(c, studs, ms) {
    const head = ['No', App.lang() === 'id' ? 'Nama' : 'Name', 'NIS'].concat(ms.map((m) => m.date + (m.period ? ' (' + m.period + ')' : ''))).concat(ST.map(stCode)).concat(['%']);
    const lines = [head.join(',')];
    studs.forEach((s, i) => {
      const a = C.attendanceOf(c.id, s.id);
      lines.push([i + 1, '"' + s.name.replace(/"/g, '""') + '"', s.nis].concat(ms.map((m) => stCode((D().att[m.id + '|' + s.id] || {}).status || '') || '')).concat([a.counts.H, a.counts.T, a.counts.S, a.counts.I, a.counts.A, C.fmt(a.presentPct, 0)]).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const el = document.createElement('a');
    el.href = URL.createObjectURL(blob); el.download = `Attendance ${c.subject} ${c.classes}.csv`; el.click();
  }

  function attendance(cid) {
    if (S.user.role !== 'teacher') return Student.attendance(cid);
    const c = Teacher.getCourse(cid);
    const studs = C.courseStudents(cid);
    const ms = meetingsOf(cid);
    Teacher.courseShell(c, 'attendance', `<div class="row between"><h2>${t('attendance')}</h2><div class="row"><button id="dl">${t('download')}</button><button class="pri" id="nm">+ ${t('newMeeting')}</button></div></div>
      ${ms.length ? `<div class="tbl"><table class="att"><thead><tr><th>${t('name')}</th><th>%</th>${ms.map((m) => `<th class="nowrap"><a href="javascript:;" data-m="${m.id}">${fmtDate(m.date).replace(/ \d{4}$/, '')}</a>${m.period ? `<div class="small muted">${esc(m.period)}</div>` : ''}</th>`).join('')}</tr></thead>
        <tbody>${studs.map((s, i) => { const a = C.attendanceOf(cid, s.id); return `<tr><td class="nowrap">${i + 1}. ${esc(s.name)}</td><td><b class="${a.missedPct >= 10 ? 'cell-A' : ''}">${C.fmt(a.presentPct, 0)}</b></td>${ms.map((m) => { const x = D().att[m.id + '|' + s.id]; return `<td class="cell-${x ? x.status : ''}" title="${x ? esc(stLabel(x.status) + (x.note ? ' – ' + x.note : '')) : ''}">${x ? stCode(x.status) : '·'}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div>
        <p class="small muted">${ST.map((k) => `<b>${stCode(k)}</b> ${stLabel(k)}`).join(' · ')}. ${App.lang() === 'id' ? '% = hadir + terlambat dari pertemuan yang tercatat.' : '% = present + late out of the recorded lessons.'}</p>`
      : `<div class="card empty">${App.lang() === 'id' ? 'Belum ada pertemuan. Klik Pertemuan baru untuk mengisi presensi dan jurnal.' : 'No lessons yet. Click New lesson to take the register and write the journal.'}</div>`}`);
    Teacher.bindJump('attendance');
    $('#nm').onclick = () => meetingForm(cid);
    $('#dl').onclick = () => downloadAttendance(c, studs, ms);
    $$('[data-m]').forEach((b) => (b.onclick = () => meetingForm(cid, D().byId[b.dataset.m])));
  }

  function journals(cid) {
    const c = Teacher.getCourse(cid);
    const ms = meetingsOf(cid).reverse();
    const filled = ms.filter((m) => String(m.journal || '').trim()).length;
    Teacher.courseShell(c, 'journals', `<div class="row between"><h2>${t('journals')} <span class="muted small">${filled}/${ms.length} ${App.lang() === 'id' ? 'terisi' : 'filled'}</span></h2><button class="pri" id="nm">+ ${t('newMeeting')}</button></div>
      <div class="tbl"><table><thead><tr><th>${t('date')}</th><th>${t('period')}</th><th>${t('topic')}</th><th>${t('journal')}</th><th>${t('attendance')}</th></tr></thead><tbody>
      ${ms.map((m) => { const rec = (D().attendance || []).filter((a) => a.meeting_id === m.id); const pres = rec.filter((a) => a.status === 'H' || a.status === 'T').length; return `<tr class="click" data-m="${m.id}"><td class="nowrap">${fmtDate(m.date)}</td><td>${esc(m.period)}</td><td>${esc(m.topic)}</td><td class="pre small">${m.journal ? linkify(m.journal) : `<span class="chip warn">${App.lang() === 'id' ? 'belum diisi' : 'empty'}</span>`}</td><td class="nowrap">${rec.length ? pres + '/' + rec.length : '<span class="chip warn">–</span>'}</td></tr>`; }).join('') || `<tr><td colspan="5" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>`);
    Teacher.bindJump('journals');
    $('#nm').onclick = () => meetingForm(cid);
    $$('tr[data-m]').forEach((r) => (r.onclick = () => meetingForm(cid, D().byId[r.dataset.m])));
  }

  window.Meetings = { attendance, journals, meetingForm, meetingsOf, stLabel, stCode };
})();
