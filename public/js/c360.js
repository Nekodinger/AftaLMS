/* Course 360: one page with who needs follow-up and why, marking still to do, lessons and journal, parallel classes. */
(function () {
  const { esc, $, $$, t, typeLabel, fmtDate, ago, S } = App;
  const C = Calc;
  const D = () => S.data;
  const ID = () => App.lang() === 'id';
  const L = (id, en) => (ID() ? id : en);
  const STATUS = () => ({ risk: ['bad', 'At risk'], watch: ['warn', 'Watch'], ok: ['ok', 'On track'], nodata: ['grey', L('Belum ada data', 'Not enough data')] });

  function bar(b, w, o) {
    const n = b + w + o || 1;
    return `<div class="bar3"><span class="b" style="width:${(b / n) * 100}%"></span><span class="w" style="width:${(w / n) * 100}%"></span><span class="o" style="width:${(o / n) * 100}%"></span></div>`;
  }

  function courseSummary(c) {
    const studs = C.courseStudents(c.id);
    const as = C.courseAssessments(c.id);
    let sum = 0, n = 0;
    as.forEach((a) => C.assignedStudents(a).forEach((s) => { const sc = C.scoreOf(a.id, s.id); if (sc) { sum += C.pct(sc.score, a.max_score); n++; } }));
    let rec = 0, pres = 0;
    studs.forEach((s) => { const x = C.attendanceOf(c.id, s.id); rec += x.rec; pres += x.rec - x.missed; });
    return { students: studs.length, assessments: as.length, avg: n ? sum / n : null, att: rec ? (pres / rec) * 100 : null };
  }

  function insight(c, s, info) {
    const as = C.courseAssessments(c.id).filter((a) => C.isAssigned(a, s.id));
    const d = document.createElement('div');
    d.className = 'drawer';
    const pub = C.courseMark(c, s.id, true);
    d.innerHTML = `<div class="row between"><h2 style="margin:0">${esc(s.name)}</h2><button id="x">✕</button></div>
      <div class="small muted">${esc(s['class'] || '')} · NIS ${esc(s.nis || '-')}</div>
      <div class="kpis" style="margin:12px 0"><div class="kpi"><div class="v">${C.fmt(info.mark)}</div><div class="l">${L('Nilai kelas (semua)', 'Course mark (all)')}</div></div>
      <div class="kpi"><div class="v">${C.fmt(pub)}</div><div class="l">${L('Yang sudah terbit', 'Published only')}</div></div>
      <div class="kpi"><div class="v">${C.fmt(info.att.presentPct, 0)}%</div><div class="l">${t('attendance')} (${info.att.rec})</div></div>
      <div class="kpi"><div class="v">${info.miss.length}</div><div class="l">${t('missing')}</div></div></div>
      <div class="small" style="margin-bottom:10px">${['H', 'T', 'S', 'I', 'A'].map((k) => `${Meetings.stLabel(k)}: <b>${info.att.counts[k] || 0}</b>`).join(' · ')}</div>
      ${info.miss.length ? `<h3>${L('Yang harus dikerjakan', 'To do')}</h3><ul>${info.miss.map((a) => `<li><a href="#/c/${c.id}/a/${a.id}/s/${s.id}">${esc(a.title)}</a> <span class="small muted">${fmtDate(a.deadline_at)}</span></li>`).join('')}</ul>` : ''}
      <h3>${t('assessments')}</h3><table><thead><tr><th>${t('title')}</th><th>${t('type')}</th><th class="right">${t('score')}</th></tr></thead><tbody>
      ${as.map((a) => { const sc = C.scoreOf(a.id, s.id); const p = sc ? C.pct(sc.score, a.max_score) : null; const sub = C.subOf(a.id, s.id);
        return `<tr><td><a href="#/c/${c.id}/a/${a.id}/s/${s.id}">${esc(a.title)}</a>${sub && sub.late ? ` <span class="chip warn">${t('late')}</span>` : ''}${C.isMissing(a, s.id) ? ` <span class="chip bad">${t('missing')}</span>` : ''}</td><td class="small">${esc(typeLabel(a.type))}</td><td class="right ${p != null && p < (Number(c.kkm) || 75) ? 'cell-A' : ''}">${sc ? esc(sc.score) + (sc.published ? '' : ' <span class="small" style="color:var(--warn)">●</span>') : '–'}</td></tr>`; }).join('')}</tbody></table>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    $('#x', d).onclick = close;
    $$('a', d).forEach((a) => a.addEventListener('click', close));
  }

  function c360(cid) {
    const c = Teacher.getCourse(cid);
    const studs = C.courseStudents(cid);
    const kkm = Number(c.kkm) || 75;
    const as = C.courseAssessments(cid);
    const info = {};
    studs.forEach((s) => { info[s.id] = C.studentStatus(c, s.id); });
    const cnt = (k) => studs.filter((s) => info[s.id].status === k).length;
    const bandCount = (key) => ['bad', 'warn', 'ok'].map((b) => studs.filter((s) => info[s.id].band[key] === b).length);
    const [aB, aW, aO] = bandCount('A'), [cB, cW, cO] = bandCount('C'), [eB, eW, eO] = bandCount('E');

    // findings
    const me = courseSummary(c);
    const par = D().courses.filter((x) => x.id !== cid && !x.archived && x.subject === c.subject && String(x.grade) === String(c.grade));
    const parS = par.map((x) => ({ c: x, s: courseSummary(x) }));
    const pAvg = parS.filter((p) => p.s.avg != null), pAtt = parS.filter((p) => p.s.att != null);
    const meanOf = (arr, k) => (arr.length ? arr.reduce((m, p) => m + p.s[k], 0) / arr.length : null);
    const findings = [];
    if (me.avg != null) {
      const pm = meanOf(pAvg, 'avg');
      const rank = pAvg.length ? 1 + pAvg.filter((p) => p.s.avg > me.avg).length : null;
      findings.push(`${L('Rata-rata semua nilai', 'Average of all marks')} <b>${C.fmt(me.avg)}</b>` + (pm != null ? ` — ${L('kelas paralel', 'parallel classes')} ${C.fmt(pm)}; ${L('peringkat', 'rank')} ${rank} / ${pAvg.length + 1}.` : '.'));
    }
    if (me.att != null) {
      const pa = meanOf(pAtt, 'att');
      findings.push(`${L('Kehadiran di kelas ini', 'Attendance in this course')} <b>${C.fmt(me.att, 0)}%</b>` + (pa != null ? ` (${L('kelas paralel', 'parallel classes')} ${C.fmt(pa, 0)}%).` : '.'));
    }
    const subs = (D().submissions || []).filter((s) => D().byId[s.assessment_id] && D().byId[s.assessment_id].course_id === cid && s.status !== 'unsubmitted');
    const lateN = subs.filter((s) => s.late).length;
    if (subs.length) findings.push(`${C.fmt((lateN / subs.length) * 100, 0)}% ${L('pekerjaan dikumpulkan setelah tenggat', 'of work handed in came after the deadline')} (${lateN} / ${subs.length}).`);

    // follow up
    const fu = [];
    const atRisk = studs.filter((s) => ['risk', 'watch'].includes(info[s.id].status));
    if (atRisk.length) fu.push(`<b>${atRisk.length}</b> ${L('siswa perlu ditindaklanjuti', 'student(s) need follow-up')}: ${atRisk.slice(0, 4).map((s) => esc(s.name)).join(', ')}${atRisk.length > 4 ? ` +${atRisk.length - 4}` : ''}`);
    const toMark = [];
    as.forEach((a) => C.assignedStudents(a).forEach((s) => { if (C.subOf(a.id, s.id) && !C.scoreOf(a.id, s.id)) toMark.push(a); }));
    if (toMark.length) { const uniq = [...new Set(toMark)]; fu.push(`<b>${toMark.length}</b> ${L('kiriman belum dinilai di', 'submission(s) not marked yet in')} ${uniq.slice(0, 3).map((a) => `<a href="#/c/${cid}/a/${a.id}">${esc(a.title)}</a>`).join(', ')}`); }
    const threads = {};
    (D().commentMeta || []).forEach((m) => { if (!D().byId[m.assessment_id] || D().byId[m.assessment_id].course_id !== cid) return; const k = m.assessment_id + '|' + m.student_id; if (!threads[k] || threads[k].created_at < m.created_at) threads[k] = m; });
    const unanswered = Object.values(threads).filter((m) => m.author_id === m.student_id && Date.now() - new Date(m.created_at) > 2 * 864e5);
    if (unanswered.length) fu.push(`<b>${unanswered.length}</b> ${L('pesan siswa belum dibalas lebih dari 2 hari', 'student message(s) without a reply for 2+ days')}: ${unanswered.slice(0, 3).map((m) => `<a href="#/c/${cid}/a/${m.assessment_id}/s/${m.student_id}">${esc((D().byId[m.student_id] || {}).name || '')}</a>`).join(', ')}`);
    const ms = Meetings.meetingsOf(cid);
    const noJ = ms.filter((m) => !String(m.journal || '').trim()).length;
    if (ms.length && noJ) fu.push(`${L('Jurnal mengajar terisi', 'Teaching journal filled for')} <b>${C.fmt(((ms.length - noJ) / ms.length) * 100, 0)}%</b> ${L('dari pertemuan', 'of lessons')} (${noJ} ${L('kosong', 'empty')})`);
    const noAtt = ms.filter((m) => !(D().attendance || []).some((a) => a.meeting_id === m.id)).length;
    if (noAtt) fu.push(`<b>${noAtt}</b> ${L('pertemuan tanpa presensi', 'lesson(s) without a register')}`);
    const unpub = (D().scores || []).filter((s) => D().byId[s.assessment_id] && D().byId[s.assessment_id].course_id === cid && s.published !== true).length;
    if (unpub) fu.push(`<b>${unpub}</b> ${L('nilai belum diterbitkan ke siswa', 'mark(s) not published to students yet')} → <a href="#/c/${cid}/gradebook">${t('gradebook')}</a>`);
    if (!C.hasWeights(c)) fu.push(`${L('Bobot kategori belum diatur: prediksi rapor masih kosong', 'No category weights set: the report prediction stays empty')} → <a href="#/c/${cid}/gradebook">${t('gradebook')}</a>`);

    // teaching
    const lastM = ms[ms.length - 1];
    const lastJ = ms.filter((m) => String(m.journal || '').trim()).pop();
    const tps = D().topics.filter((x) => x.course_id === cid);
    const noTopic = as.filter((a) => !a.topic_id).length;
    const topicAvg = tps.map((tp) => {
      const linked = as.filter((a) => a.topic_id === tp.id);
      let sum = 0, n = 0;
      linked.forEach((a) => C.assignedStudents(a).forEach((s) => { const sc = C.scoreOf(a.id, s.id); if (sc) { sum += C.pct(sc.score, a.max_score); n++; } }));
      return { tp, n: linked.length, avg: n ? sum / n : null };
    }).filter((x) => x.avg != null).sort((a, b) => a.avg - b.avg);

    const S3 = STATUS();
    const order = { risk: 0, watch: 1, ok: 2, nodata: 3 };
    const rows = studs.slice().sort((a, b) => order[info[a.id].status] - order[info[b.id].status] || a.name.localeCompare(b.name));
    const acts = (D().activity || []).filter((x) => x.course_id === cid).slice(-12).reverse();

    Teacher.courseShell(c, '360', `
      <div class="card" style="margin-bottom:14px"><div class="row between"><h2 style="margin:0">${L('Status kelas', 'Course status')}</h2><span class="small muted">${studs.length} ${t('students').toLowerCase()} · KKM ${kkm} · ${esc(c.lessons_per_week || '-')} ${L('JP/minggu', 'lessons/week')}</span></div>
        <p><b>${cnt('risk') + cnt('watch')}</b> ${L('dari', 'of')} ${studs.length} ${L('perlu ditindaklanjuti', 'need follow-up')} · ${cnt('ok')} on track · ${cnt('nodata')} ${L('belum ada data', 'not enough data')}</p>
        <div class="row" style="gap:16px"><span><span class="dot bad"></span> ${cnt('risk')} At risk</span><span><span class="dot warn"></span> ${cnt('watch')} Watch</span><span><span class="dot ok"></span> ${cnt('ok')} On track</span></div>
        <div class="band" style="margin-top:12px">
          <div class="kpi"><b>A</b> ${t('attendance')}${bar(aB, aW, aO)}<div class="small muted">${aB} / ${aW} / ${aO} — ${L('absen', 'missed')} 10%+ / 5–10% / &lt;5%</div></div>
          <div class="kpi"><b>C</b> ${L('Nilai kelas', 'Course mark')}${bar(cB, cW, cO)}<div class="small muted">${cB} / ${cW} / ${cO} — ${L('di bawah KKM / ≤5 di atas / lebih tinggi', 'below KKM / up to 5 above / higher')}</div></div>
          <div class="kpi"><b>E</b> ${L('Tugas', 'Assignments')}${bar(eB, eW, eO)}<div class="small muted">${eB} / ${eW} / ${eO} — ${L('tidak dikumpulkan', 'not handed in')} &gt;25% / 10–25% / &lt;10%</div></div></div>
        ${findings.length ? `<h3 style="margin-top:14px">${L('Temuan', 'Findings')}</h3><ul>${findings.map((f) => `<li>${f}</li>`).join('')}</ul>` : ''}</div>

      <div class="card" style="margin-bottom:14px"><h2>${L('Perlu ditindaklanjuti', 'To follow up')} <span class="chip ${fu.length ? 'warn' : 'ok'}">${fu.length}</span></h2>
        ${fu.length ? `<ol class="follow">${fu.map((x) => `<li>${x}</li>`).join('')}</ol>` : `<p class="muted">${L('Tidak ada yang perlu ditindaklanjuti.', 'Nothing to follow up.')}</p>`}</div>

      <h2>${L('Siswa di kelas ini', 'Students in this course')}</h2>
      <div class="tbl" style="margin-bottom:14px"><table><thead><tr><th>${t('name')}</th><th>A ${L('Absen', 'Absent')}</th><th>C ${L('Nilai', 'Mark')}</th><th>E ${t('missing')}</th><th>${t('prediction')}</th><th>Status</th><th>${L('Catatan', 'Notes')}</th></tr></thead><tbody>
      ${rows.map((s) => { const x = info[s.id]; const st = S3[x.status]; const notes = [];
        if (x.miss.length) notes.push(x.miss.slice(0, 3).map((a) => esc(a.title)).join(', ') + (x.miss.length > 3 ? '…' : ''));
        if (x.att.counts.A) notes.push(`${x.att.counts.A}× ${Meetings.stLabel('A')}`);
        return `<tr class="click" data-s="${s.id}"><td><b>${esc(s.name)}</b><div class="small muted">${esc(s['class'] || '')}</div></td>
        <td><span class="dot ${x.band.A}"></span> ${x.att.missedPct == null ? '–' : C.fmt(x.att.missedPct, 0) + '%'}</td>
        <td><span class="dot ${x.band.C}"></span> ${C.fmt(x.mark)}</td>
        <td><span class="dot ${x.band.E}"></span> ${x.miss.length}${x.missPct != null ? ` <span class="small muted">(${C.fmt(x.missPct, 0)}%)</span>` : ''}</td>
        <td>${C.hasWeights(c) ? C.fmt(x.mark) : '–'}</td><td><span class="chip ${st[0]}">${st[1]}</span></td><td class="small">${notes.join(' · ')}</td></tr>`; }).join('') || `<tr><td colspan="7" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>

      <h2>${L('Penilaian & nilai', 'Assessments & marks')}</h2>
      <div class="tbl" style="margin-bottom:14px"><table><thead><tr><th>${t('title')}</th><th>${t('date')}</th><th>State</th><th>${t('handedIn')}</th><th>${t('marked')}</th><th>${t('average')}</th><th>&lt; KKM</th></tr></thead><tbody>
      ${as.slice().reverse().map((a) => { const st = C.assessmentStats(a); return `<tr class="click" data-a="${a.id}"><td><b>${esc(a.title)}</b><div class="small muted">${esc(typeLabel(a.type))}</div></td><td class="small nowrap">${fmtDate(a.published_at || a.created_at)}</td><td>${Teacher.stateChip(a)}</td>
        <td>${st.handed}/${st.total}${st.late ? ` <span class="small" style="color:var(--warn)">(${st.late} ${t('late').toLowerCase()})</span>` : ''}</td><td>${st.marked}/${st.total}</td><td>${C.fmt(st.avg)}</td><td>${st.below ? `<span class="chip bad">${st.below}</span>` : '0'}</td></tr>`; }).join('') || `<tr><td colspan="7" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>

      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">
        <div class="card"><h3>${L('Mengajar', 'Teaching')}</h3>
          <p>${L('Pertemuan tercatat', 'Lessons recorded')}: <b>${ms.length}</b><br>${L('Jurnal terisi', 'Journal filled')}: <b>${ms.length - noJ}</b> / ${ms.length}<br>
          ${L('Pertemuan terakhir', 'Last lesson')}: ${lastM ? fmtDate(lastM.date) : '–'}<br>${L('Jurnal terakhir', 'Last journal')}: ${lastJ ? fmtDate(lastJ.date) : '–'}</p>
          <p>${t('syllabus')}: <b>${tps.length}</b> ${L('topik', 'topics')} · ${noTopic} ${L('penilaian tanpa topik', 'assessments without a topic')}</p>
          ${topicAvg.length ? `<div class="small"><b>${L('Topik terlemah dulu', 'Weakest topics first')}</b>${topicAvg.slice(0, 5).map((x) => `<div class="row between"><span>${esc(x.tp.title)}</span><b>${C.fmt(x.avg)}</b></div>`).join('')}</div>` : ''}</div>
        <div class="card"><h3>${L('Kelas paralel', 'Parallel classes')}</h3><div style="overflow-x:auto"><table><thead><tr><th>${t('cls')}</th><th>${t('students')}</th><th>${t('assessments')}</th><th>${t('average')}</th><th>${t('attendance')}</th></tr></thead><tbody>
          <tr><td><b>${esc(c.classes)}</b> <span class="small muted">(${L('ini', 'this')})</span></td><td>${me.students}</td><td>${me.assessments}</td><td>${C.fmt(me.avg)}</td><td>${me.att == null ? '–' : C.fmt(me.att, 0) + '%'}</td></tr>
          ${parS.map((p) => `<tr class="click" data-c="${p.c.id}"><td>${esc(p.c.classes)}</td><td>${p.s.students}</td><td>${p.s.assessments}</td><td>${C.fmt(p.s.avg)}</td><td>${p.s.att == null ? '–' : C.fmt(p.s.att, 0) + '%'}</td></tr>`).join('')}</tbody></table></div>
          ${!parS.length ? `<p class="small muted">${L('Kelas lain dengan mapel dan tingkat yang sama akan muncul di sini.', 'Other courses with the same subject and grade appear here.')}</p>` : ''}</div>
        <div class="card"><h3>${L('Terbaru', 'Recent')}</h3>${acts.length ? acts.map((x) => `<div class="small" style="margin-bottom:6px"><span class="muted">${fmtDate(x.created_at)}</span> ${esc(x.text)}</div>`).join('') : `<p class="muted small">${t('noData')}</p>`}</div>
      </div>
      <p class="small muted" style="margin-top:14px">${L('Course 360 menyatukan satu kelas dalam satu halaman: siapa yang perlu ditindaklanjuti dan mengapa, apa yang masih perlu dinilai, pertemuan dan jurnal, serta perbandingan dengan kelas paralel. Status: merah di salah satu A/C/E = At risk; kuning = Watch. Kosong berarti belum ada yang dicatat.', 'Course 360 puts one course on one page: who needs follow-up and why, what still needs marking, lessons and journal, and how the class compares with parallel classes. Status: red in any of A/C/E = At risk; amber = Watch. Empty means nothing was recorded yet.')}</p>`);
    Teacher.bindJump('360');
    $$('tr[data-s]').forEach((r) => (r.onclick = () => insight(c, D().byId[r.dataset.s], info[r.dataset.s])));
    $$('tr[data-a]').forEach((r) => (r.onclick = () => { location.hash = `#/c/${cid}/a/${r.dataset.a}`; }));
    $$('tr[data-c]').forEach((r) => (r.onclick = () => { location.hash = `#/c/${r.dataset.c}/360`; }));
  }

  window.C360 = { c360, courseSummary };
})();
