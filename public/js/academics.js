/* Academics: lesson plans, term reports, diploma track, clubs. */
(function () {
  const { esc, linkify, $, $$, t, icon, subjIcon, fmtDate, api, toast, modal, confirmBox, busy, S, upsert, drop } = App;
  const C = Calc;
  const D = () => S.data;
  const L = (id, en) => (App.lang() === 'id' ? id : en);
  const isT = () => S.user.role === 'teacher';
  const myCourses = (kind) => (D().courses || []).filter((c) => !c.archived && (kind === 'all' || (kind === 'club' ? c.kind === 'club' : c.kind !== 'club')));
  const cname = (c) => `${c.subject}${c.classes ? ' · ' + c.classes : ''}`;
  const letter = (m) => (m == null || m === '' || isNaN(m) ? '' : m >= 90 ? 'A' : m >= 80 ? 'B' : m >= 70 ? 'C' : m >= 60 ? 'D' : 'E');

  /* ---------------- academics landing ---------------- */
  function landing() {
    const items = [isT() ? ['#/lesson-plans', 'journal', L('Rencana Pembelajaran', 'Lesson Plans'), L('Modul ajar per pertemuan: tujuan, cakupan "I can…", kegiatan guru dan siswa, asesmen.', 'Plans per lesson: objectives, "I can…" coverage, teacher and student activities, assessment.')] : null,
      ['#/reports', 'file', L('Rapor (Term Reports)', 'Term Reports'), isT() ? L('Nilai akhir dan komentar per siswa, diisi dari gradebook, lalu diterbitkan.', 'Final marks and comments per student, filled from the gradebook, then published.') : L('Rapor yang sudah diterbitkan guru.', 'Reports your teachers have published.')],
      ['#/diploma', 'target', 'Diploma Track', L('Syarat kelulusan dan kemajuan setiap siswa.', 'Graduation requirements and each student\'s progress.')],
      ['#/clubs', 'users', L('Klub / Ekskul', 'Clubs'), L('Anggota, presensi, dan nilai ekstrakurikuler.', 'Members, attendance and club grades.')]].filter(Boolean);
    Teacher.shell(`<div class="hero"><h1>${L('Akademik', 'Academics')}</h1></div><div class="grid">${items.map(([h, ic, tt, d]) => `<a class="card ccard" href="${h}"><div class="top2"><div class="ico">${icon(ic)}</div><div class="s">${tt}</div></div><p class="muted small" style="margin:10px 0 0">${d}</p></a>`).join('')}</div>`, 'lessonplans');
  }

  /* ---------------- lesson plans ---------------- */
  function planForm(plan, preset) {
    const cs = myCourses('course');
    if (!cs.length) return toast(L('Buat kelas dulu.', 'Create a course first.'), true);
    const isNew = !plan;
    plan = plan || Object.assign({ course_id: cs[0].id, status: 'draft', date: App.today(), duration: '2 x 45 menit', activities: [
      { phase: L('Pendahuluan', 'Opening'), minutes: 10, teacher: '', student: '' }, { phase: L('Kegiatan inti', 'Main activity'), minutes: 60, teacher: '', student: '' }, { phase: L('Penutup', 'Closing'), minutes: 20, teacher: '', student: '' }] }, preset || {});
    const acts = (plan.activities || []).map((a) => Object.assign({}, a));
    const m = modal(`<h2>${isNew ? L('Rencana pembelajaran baru', 'New lesson plan') : t('edit')}</h2>
      <div class="f2"><div class="field"><label>${t('courses')}</label><select id="p-c">${cs.map((c) => `<option value="${c.id}" ${c.id === plan.course_id ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select></div>
        <div class="field"><label>${t('title')} / ${t('topic')}</label><input id="p-t" value="${esc(plan.title || '')}"></div></div>
      <div class="f3"><div class="field"><label>${t('date')}</label><input id="p-d" type="date" value="${esc(plan.date || '')}"></div><div class="field"><label>${L('Minggu ke-', 'Week')}</label><input id="p-w" value="${esc(plan.week || '')}"></div>
        <div class="field"><label>${L('Alokasi waktu', 'Duration')}</label><input id="p-du" value="${esc(plan.duration || '')}"></div></div>
      <h3>Objectives and Coverage</h3>
      <div class="f2"><div class="field"><label>Objectives <span class="muted small">(${L('tujuan pembelajaran', 'learning goals')})</span></label><textarea id="p-o" placeholder="${L('Siswa mampu …', 'Students will be able to …')}">${esc(plan.objectives || '')}</textarea></div>
        <div class="field"><label>Coverage <span class="muted small">("I can …")</span></label><textarea id="p-cv" placeholder="I can …&#10;I can …">${esc(plan.coverage || '')}</textarea></div></div>
      <h3>${L('Langkah pembelajaran', 'Lesson steps')}</h3><div id="p-acts"></div><button class="sm" id="p-add" type="button">${icon('plus')}${L('Tambah langkah', 'Add step')}</button>
      <div class="f2" style="margin-top:14px"><div class="field"><label>${L('Asesmen', 'Assessment')}</label><textarea id="p-as">${esc(plan.assessment || '')}</textarea></div>
        <div class="field"><label>${L('Media & sumber belajar', 'Resources')}</label><textarea id="p-r">${esc(plan.resources || '')}</textarea></div></div>
      <div class="f2"><div class="field"><label>${L('Diferensiasi', 'Differentiation')}</label><textarea id="p-df">${esc(plan.differentiation || '')}</textarea></div>
        <div class="field"><label>${L('Refleksi (setelah mengajar)', 'Reflection (after teaching)')}</label><textarea id="p-rf">${esc(plan.reflection || '')}</textarea></div></div>
      <div class="row"><label class="check"><input type="radio" name="p-s" value="draft" ${plan.status !== 'final' ? 'checked' : ''}> ${t('draft')}</label><label class="check"><input type="radio" name="p-s" value="final" ${plan.status === 'final' ? 'checked' : ''}> Final</label></div>
      <div class="foot">${!isNew ? `<button class="danger" id="p-x" style="margin-right:auto">${t('del')}</button><button id="p-dup">${icon('copy')}${L('Duplikat', 'Duplicate')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="p-ok">${t('save')}</button></div>`, { wide: true });
    const drawActs = () => {
      $('#p-acts', m.el).innerHTML = `<div class="tbl"><table><thead><tr><th style="width:150px">${L('Tahap', 'Phase')}</th><th style="width:80px">${L('Menit', 'Min')}</th><th>${L('Kegiatan guru', 'Teacher')}</th><th>${L('Kegiatan siswa', 'Students')}</th><th></th></tr></thead><tbody>
        ${acts.map((a, i) => `<tr><td><input data-k="phase" data-i="${i}" value="${esc(a.phase || '')}"></td><td><input data-k="minutes" data-i="${i}" type="number" value="${esc(a.minutes || '')}"></td><td><textarea data-k="teacher" data-i="${i}" style="min-height:60px">${esc(a.teacher || '')}</textarea></td><td><textarea data-k="student" data-i="${i}" style="min-height:60px">${esc(a.student || '')}</textarea></td><td><button type="button" class="sm danger" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table></div>
        <div class="small muted" style="margin:6px 0">${L('Total', 'Total')}: ${acts.reduce((s, a) => s + (Number(a.minutes) || 0), 0)} ${L('menit', 'min')}</div>`;
      $$('[data-k]', m.el).forEach((x) => (x.oninput = () => { acts[+x.dataset.i][x.dataset.k] = x.dataset.k === 'minutes' ? Number(x.value) || 0 : x.value; }));
      $$('[data-rm]', m.el).forEach((x) => (x.onclick = () => { acts.splice(+x.dataset.rm, 1); drawActs(); }));
    };
    drawActs();
    $('#p-add', m.el).onclick = () => { acts.push({ phase: '', minutes: 10, teacher: '', student: '' }); drawActs(); };
    const read = () => ({ course_id: $('#p-c', m.el).value, title: $('#p-t', m.el).value, date: $('#p-d', m.el).value, week: $('#p-w', m.el).value, duration: $('#p-du', m.el).value,
      objectives: $('#p-o', m.el).value, coverage: $('#p-cv', m.el).value, activities: acts, assessment: $('#p-as', m.el).value, resources: $('#p-r', m.el).value,
      differentiation: $('#p-df', m.el).value, reflection: $('#p-rf', m.el).value, status: $('[name=p-s]:checked', m.el).value });
    $('#p-ok', m.el).onclick = (e) => busy(e.target, async () => { const r = await api('saveLessonPlan', { plan: Object.assign({ id: plan.id }, read()) }); upsert('lessonPlans', r); m.close(); App.render(); toast(t('saved')); });
    const x = $('#p-x', m.el);
    if (x) x.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteLessonPlan', { id: plan.id }); drop('lessonPlans', (y) => y.id === plan.id); m.close(); App.render(); };
    const dup = $('#p-dup', m.el);
    if (dup) dup.onclick = () => { const data = read(); m.close(); planForm(null, Object.assign(data, { title: data.title + L(' (salinan)', ' (copy)'), status: 'draft', reflection: '' })); };
  }

  function printPlan(p) {
    const c = D().byId[p.course_id] || {};
    const w = window.open('', '_blank');
    const sec = (h, v) => (v ? `<h3>${esc(h)}</h3><div class="pre">${linkify(v)}</div>` : '');
    w.document.write(`<title>${esc(p.title)}</title><style>body{font-family:Inter,Arial,sans-serif;font-size:12pt;margin:2cm;color:#1d2433}h1{font-size:18pt;margin:0}h3{font-size:12pt;margin:16px 0 4px;color:#734dc1}.pre{white-space:pre-wrap}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px;vertical-align:top;text-align:left}th{background:#f3eefe}.meta td{border:0;padding:2px 8px 2px 0}</style>
      <h1>${L('Rencana Pembelajaran', 'Lesson Plan')}: ${esc(p.title)}</h1>
      <table class="meta"><tr><td>${L('Mata pelajaran', 'Subject')}</td><td>: ${esc(c.subject || '')}</td><td>${L('Kelas', 'Class')}</td><td>: ${esc(c.classes || '')}</td></tr>
      <tr><td>${t('date')}</td><td>: ${esc(fmtDate(p.date))}</td><td>${L('Alokasi waktu', 'Duration')}</td><td>: ${esc(p.duration || '')}</td></tr><tr><td>${L('Guru', 'Teacher')}</td><td>: ${esc(S.user.name)}</td><td>${L('Minggu', 'Week')}</td><td>: ${esc(p.week || '')}</td></tr></table>
      <h3>Objectives and Coverage</h3><table><tr><th>Objectives</th><th>Coverage</th></tr><tr><td class="pre">${esc(p.objectives || '')}</td><td class="pre">${esc(p.coverage || '')}</td></tr></table>
      <h3>${L('Langkah pembelajaran', 'Lesson steps')}</h3><table><tr><th>${L('Tahap', 'Phase')}</th><th>${L('Menit', 'Min')}</th><th>${L('Kegiatan guru', 'Teacher')}</th><th>${L('Kegiatan siswa', 'Students')}</th></tr>
      ${(p.activities || []).map((a) => `<tr><td>${esc(a.phase)}</td><td>${esc(a.minutes)}</td><td class="pre">${esc(a.teacher)}</td><td class="pre">${esc(a.student)}</td></tr>`).join('')}</table>
      ${sec(L('Asesmen', 'Assessment'), p.assessment)}${sec(L('Media & sumber belajar', 'Resources'), p.resources)}${sec(L('Diferensiasi', 'Differentiation'), p.differentiation)}${sec(L('Refleksi', 'Reflection'), p.reflection)}`);
    w.document.close(); w.print();
  }

  function lessonPlans() {
    if (!isT()) { location.hash = '#/academics'; return; }
    const cs = myCourses('course');
    const f = App.LS.get('lpc', '');
    const list = (D().lessonPlans || []).filter((p) => !f || p.course_id === f).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    Teacher.shell(`<div class="hero"><h1>${L('Rencana Pembelajaran', 'Lesson Plans')}</h1><div class="row"><select id="lpc" style="width:auto"><option value="">${L('Semua kelas', 'All courses')}</option>${cs.map((c) => `<option value="${c.id}" ${c.id === f ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select><span class="muted">${list.length} ${L('rencana', 'plans')}</span><span class="grow"></span><button class="pri" id="np">${icon('plus')}${L('Rencana baru', 'New plan')}</button></div></div>
      <div class="tbl"><table><thead><tr><th>${t('date')}</th><th>${t('title')}</th><th>${t('courses')}</th><th>Objectives</th><th>${t('status')}</th><th></th></tr></thead><tbody>
      ${list.map((p) => { const c = D().byId[p.course_id] || {}; return `<tr class="click" data-p="${p.id}"><td class="nowrap small">${fmtDate(p.date)}${p.week ? `<div class="muted">${L('Minggu', 'Week')} ${esc(p.week)}</div>` : ''}</td><td><b>${esc(p.title)}</b></td><td class="small">${esc(cname(c))}</td><td class="small" style="max-width:340px">${esc(String(p.objectives || '').slice(0, 140))}</td>
        <td><span class="chip ${p.status === 'final' ? 'ok' : 'grey'}">${p.status === 'final' ? 'Final' : t('draft')}</span></td><td class="right"><button class="sm" data-pr="${p.id}">${t('print')}</button></td></tr>`; }).join('') || `<tr><td colspan="6" class="empty">${L('Belum ada rencana pembelajaran.', 'No lesson plans yet.')}</td></tr>`}</tbody></table></div>`, 'lessonplans');
    $('#lpc').onchange = (e) => { App.LS.set('lpc', e.target.value); App.render(); };
    $('#np').onclick = () => planForm(null, f ? { course_id: f } : null);
    $$('tr[data-p]').forEach((r) => (r.onclick = (e) => { if (e.target.closest('[data-pr]')) return; planForm(D().byId[r.dataset.p]); }));
    $$('[data-pr]').forEach((b) => (b.onclick = () => printPlan(D().byId[b.dataset.pr])));
  }

  /* ---------------- term reports ---------------- */
  function suggestComment(c, s, mark) {
    const first = String(s.name).split(' ')[0];
    const cats = {};
    C.courseAssessments(c.id).filter((a) => C.isAssigned(a, s.id)).forEach((a) => { const sc = C.scoreOf(a.id, s.id); if (sc) (cats[a.type] = cats[a.type] || []).push(C.pct(sc.score, a.max_score)); });
    const avg = Object.keys(cats).map((k) => [k, cats[k].reduce((x, y) => x + y, 0) / cats[k].length]).sort((x, y) => y[1] - x[1]);
    const best = avg[0] ? App.typeLabel(avg[0][0]) : '';
    const weak = avg.length > 1 ? App.typeLabel(avg[avg.length - 1][0]) : '';
    const miss = C.studentStatus(c, s.id).miss.length;
    const att = C.attendanceOf(c.id, s.id);
    if (App.lang() !== 'id') {
      const lead = mark >= 90 ? `${first} has shown excellent understanding in ${c.subject} this term` : mark >= 80 ? `${first} has made good progress in ${c.subject} this term` : mark >= (Number(c.kkm) || 75) ? `${first} has met the expectations in ${c.subject} this term` : `${first} is still working towards the expected level in ${c.subject}`;
      return `${lead}${best ? `, with the strongest results in ${best}` : ''}.${weak ? ` The next step is to strengthen ${weak}.` : ''}${miss ? ` Please complete the ${miss} outstanding task(s).` : ''}${att.missedPct >= 10 ? ' More regular attendance will help.' : ''} Keep it up!`;
    }
    const lead = mark >= 90 ? `${first} menunjukkan pemahaman yang sangat baik dalam ${c.subject} semester ini` : mark >= 80 ? `${first} menunjukkan kemajuan yang baik dalam ${c.subject} semester ini` : mark >= (Number(c.kkm) || 75) ? `${first} telah mencapai target pembelajaran ${c.subject} semester ini` : `${first} masih berproses menuju target pembelajaran ${c.subject}`;
    return `${lead}${best ? `, dengan hasil terbaik pada ${best}` : ''}.${weak ? ` Langkah berikutnya adalah memperkuat ${weak}.` : ''}${miss ? ` Mohon lengkapi ${miss} tugas yang belum dikumpulkan.` : ''}${att.missedPct >= 10 ? ' Kehadiran yang lebih rutin akan sangat membantu.' : ''} Terus semangat!`;
  }

  function reports(preCid) {
    if (!isT()) return studentReports();
    const cs = myCourses('all');
    if (!cs.length) { Teacher.shell(`<div class="hero"><h1>${L('Rapor', 'Term Reports')}</h1></div><div class="card empty">${L('Buat kelas dulu.', 'Create a course first.')}</div>`, 'reports'); return; }
    const cid = preCid || App.LS.get('rpc', cs[0].id);
    const c = D().byId[cid] && !D().byId[cid].archived ? D().byId[cid] : cs[0];
    const club = c.kind === 'club';
    const terms = [...new Set((D().termReports || []).filter((r) => r.course_id === c.id).map((r) => r.term))];
    const term = App.LS.get('rpt_' + c.id, '') || c.term || D().activeTerm || terms[0] || '';
    const studs = C.courseStudents(c.id);
    const rep = {}; (D().termReports || []).forEach((r) => { if (r.course_id === c.id && r.term === term) rep[r.student_id] = r; });
    const pub = Object.values(rep).some((r) => r.published);
    const body = `<div class="card" style="margin-bottom:14px"><div class="row">${!preCid ? `<select id="rc" style="width:auto">${cs.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(cname(x))}${x.kind === 'club' ? ' (club)' : ''}</option>`).join('')}</select>` : ''}
        <input id="rt" value="${esc(term)}" placeholder="Semester 1 2027/2028" list="rtl" style="width:240px"><datalist id="rtl">${terms.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <span class="chip ${pub ? 'ok' : 'grey'}">${pub ? t('published') : t('unpublished')}</span><span class="grow"></span>
        ${!club ? `<button id="fill">${L('Isi nilai dari prediksi', 'Fill marks from prediction')}</button>` : ''}<button id="sug">${L('Saran komentar', 'Suggest comments')}</button></div>
        ${!club && !C.hasWeights(c) ? `<p class="small" style="color:var(--warn);margin:10px 0 0">${L('Bobot kategori di Gradebook belum diatur, prediksi memakai rata-rata biasa.', 'Gradebook weights are not set; the prediction uses a plain average.')}</p>` : ''}</div>
      <div class="tbl"><table><thead><tr><th>${t('name')}</th>${!club ? `<th>${t('prediction')}</th><th style="width:100px">${L('Nilai rapor', 'Report mark')}</th>` : ''}<th style="width:90px">${L('Predikat', 'Grade')}</th><th>${L('Komentar', 'Comment')}</th></tr></thead><tbody>
      ${studs.map((s, i) => { const r = rep[s.id] || {}; const pred = club ? null : C.courseMark(c, s.id); return `<tr data-s="${s.id}"><td class="nowrap">${i + 1}. <b>${esc(s.name)}</b><div class="small muted">${esc(s['class'] || '')}</div></td>
        ${!club ? `<td>${C.fmt(pred)}</td><td><input class="r-m" value="${esc(r.mark === undefined ? '' : r.mark)}" data-pred="${pred == null ? '' : Math.round(pred)}" inputmode="decimal"></td>` : ''}
        <td><select class="r-g"><option value=""></option>${['A', 'B', 'C', 'D', 'E'].map((g) => `<option ${r.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></td>
        <td><textarea class="r-c" style="min-height:58px">${esc(r.comment || '')}</textarea></td></tr>`; }).join('') || `<tr><td colspan="5" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>
      <div class="row" style="margin-top:14px"><button class="pri" id="rs">${t('save')}</button><button id="rp">${pub ? t('unpublishAll') : t('publish')}</button><button id="rpr">${t('print')}</button>
        <span class="small muted">${L('Siswa hanya melihat rapor setelah diterbitkan.', 'Students only see the report once it is published.')}</span></div>`;
    if (preCid) Teacher.courseShell(c, 'score', body); else Teacher.shell(`<div class="hero"><h1>${L('Rapor (Term Reports)', 'Term Reports')}</h1></div>${body}`, 'reports');
    if (preCid) Teacher.bindJump('score');
    const rc = $('#rc'); if (rc) rc.onchange = () => { App.LS.set('rpc', rc.value); App.render(); };
    $('#rt').onchange = () => { App.LS.set('rpt_' + c.id, $('#rt').value.trim()); App.render(); };
    $$('.r-m').forEach((x) => (x.oninput = () => { const g = $('.r-g', x.closest('tr')); const l = letter(Number(x.value.replace(',', '.'))); if (l) g.value = l; }));
    const fill = $('#fill'); if (fill) fill.onclick = () => $$('.r-m').forEach((x) => { if (x.dataset.pred !== '') { x.value = x.dataset.pred; x.dispatchEvent(new Event('input')); } });
    $('#sug').onclick = () => $$('tr[data-s]').forEach((tr) => {
      const ta = $('.r-c', tr); if (ta.value.trim()) return;
      const s = D().byId[tr.dataset.s]; const mi = $('.r-m', tr);
      const mark = mi && mi.value !== '' ? Number(mi.value) : ({ A: 92, B: 84, C: 76, D: 65, E: 50 }[$('.r-g', tr).value] || C.courseMark(c, s.id) || 75);
      ta.value = club ? (App.lang() === 'id' ? `${s.name.split(' ')[0]} ${mark >= 84 ? 'sangat aktif dan bersemangat' : mark >= 70 ? 'cukup aktif' : 'perlu lebih rutin hadir'} dalam kegiatan ${c.subject}.` : `${s.name.split(' ')[0]} ${mark >= 84 ? 'was very active and enthusiastic' : mark >= 70 ? 'took part well' : 'needs to attend more regularly'} in ${c.subject}.`) : suggestComment(c, s, mark);
    });
    const collect = () => $$('tr[data-s]').map((tr) => ({ student_id: tr.dataset.s, mark: $('.r-m', tr) ? $('.r-m', tr).value.trim() : '', grade: $('.r-g', tr).value, comment: $('.r-c', tr).value.trim() }));
    const termNow = () => $('#rt').value.trim();
    $('#rs').onclick = (e) => busy(e.target, async () => {
      const list = await api('saveTermReports', { courseId: c.id, term: termNow(), rows: collect() });
      D().termReports = (D().termReports || []).filter((r) => r.course_id !== c.id).concat(list);
      App.LS.set('rpt_' + c.id, termNow()); App.render(); toast(t('saved'));
    });
    $('#rp').onclick = (e) => busy(e.target, async () => {
      await api('saveTermReports', { courseId: c.id, term: termNow(), rows: collect() }).then((list) => { D().termReports = (D().termReports || []).filter((r) => r.course_id !== c.id).concat(list); });
      await api('publishTermReports', { courseId: c.id, term: termNow(), publish: !pub });
      D().termReports.forEach((r) => { if (r.course_id === c.id && r.term === termNow()) r.published = !pub; });
      App.LS.set('rpt_' + c.id, termNow()); App.render(); toast(t('saved'));
    });
    $('#rpr').onclick = () => {
      const w = window.open('', '_blank');
      w.document.write(`<title>${esc(cname(c))}</title><style>body{font-family:Inter,Arial,sans-serif;margin:1.5cm;color:#1d2433}.p{page-break-after:always;border:1px solid #ddd;border-radius:12px;padding:24px;margin-bottom:20px}h2{margin:0;color:#734dc1}.big{font-size:32pt;font-weight:800}</style>` +
        collect().map((r) => { const s = D().byId[r.student_id]; return `<div class="p"><div style="font-size:10pt;color:#666">${esc(App.CFG.SCHOOL || '')} · ${esc(termNow())}</div><h2>${esc(cname(c))}</h2><p><b>${esc(s.name)}</b> · ${esc(s['class'] || '')}</p>
          <div class="big">${esc(r.mark || '')} ${r.grade ? `<span style="font-size:18pt">(${esc(r.grade)})</span>` : ''}</div><p style="white-space:pre-wrap">${esc(r.comment)}</p><p style="margin-top:30px;font-size:10pt">${esc(S.user.name)}</p></div>`; }).join(''));
      w.document.close(); w.print();
    };
  }

  function studentReports() {
    const list = (D().termReports || []).slice().sort((a, b) => String(b.term).localeCompare(String(a.term)));
    const by = {}; list.forEach((r) => (by[r.term] = by[r.term] || []).push(r));
    Teacher.shell(`<div class="hero"><h1>${L('Rapor', 'Term Reports')}</h1></div>${Object.keys(by).length ? Object.keys(by).map((tm) => `<div class="card" style="margin-bottom:14px"><h3>${esc(tm)}</h3><div class="tbl"><table><thead><tr><th>${t('courses')}</th><th>${L('Nilai', 'Mark')}</th><th>${L('Predikat', 'Grade')}</th><th>${L('Komentar', 'Comment')}</th></tr></thead><tbody>
      ${by[tm].map((r) => { const c = D().byId[r.course_id] || {}; return `<tr><td><b>${esc(c.subject || '')}</b><div class="small muted">${esc(c.teacher_name || '')}</div></td><td><b>${esc(r.mark)}</b></td><td>${esc(r.grade)}</td><td class="pre small">${esc(r.comment)}</td></tr>`; }).join('')}</tbody></table></div></div>`).join('') : `<div class="card empty">${L('Belum ada rapor yang diterbitkan.', 'No reports published yet.')}</div>`}`, 'reports');
  }

  /* ---------------- diploma track ---------------- */
  function reqForm(r) {
    const isNew = !r; r = r || { target: 1 };
    const m = modal(`<h2>${isNew ? L('Syarat baru', 'New requirement') : t('edit')}</h2><div class="field"><label>${t('title')}</label><input id="q-t" value="${esc(r.title || '')}" placeholder="${L('Jam pelayanan masyarakat', 'Community service hours')}"></div>
      <div class="f3"><div class="field"><label>${L('Kategori', 'Category')}</label><input id="q-c" value="${esc(r.category || '')}" placeholder="Service / Academic / Project"></div><div class="field"><label>${L('Target', 'Target')}</label><input id="q-n" type="number" value="${esc(r.target)}"></div><div class="field"><label>${L('Satuan', 'Unit')}</label><input id="q-u" value="${esc(r.unit || '')}" placeholder="${L('jam / proyek / sertifikat', 'hours / projects / certificates')}"></div></div>
      <div class="field"><label>${t('description')}</label><textarea id="q-d">${esc(r.description || '')}</textarea></div>
      <div class="foot">${!isNew ? `<button class="danger" id="q-x" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="q-ok">${t('save')}</button></div>`);
    $('#q-ok', m.el).onclick = (e) => busy(e.target, async () => { const x = await api('saveDiplomaReq', { req: { id: r.id, title: $('#q-t', m.el).value, category: $('#q-c', m.el).value, target: $('#q-n', m.el).value, unit: $('#q-u', m.el).value, description: $('#q-d', m.el).value } }); upsert('diplomaReqs', x); m.close(); App.render(); });
    const x = $('#q-x', m.el);
    if (x) x.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteDiplomaReq', { id: r.id }); drop('diplomaReqs', (y) => y.id === r.id); drop('diplomaRecords', (y) => y.req_id === r.id); m.close(); App.render(); };
  }
  const rec = (rid, sid) => (D().diplomaRecords || []).find((x) => x.req_id === rid && x.student_id === sid);
  function recForm(req, s) {
    const r = rec(req.id, s.id) || {};
    const m = modal(`<h2>${esc(s.name)}</h2><p class="muted">${esc(req.title)} · target ${esc(req.target)} ${esc(req.unit || '')}</p>
      <div class="f2"><div class="field"><label>${L('Capaian', 'Progress')} (${esc(req.unit || '')})</label><input id="r-v" type="number" value="${esc(r.value || 0)}"></div><div class="field"><label>${L('Bukti (link)', 'Evidence (link)')}</label><input id="r-e" value="${esc(r.evidence || '')}"></div></div>
      <div class="field"><label>${L('Catatan', 'Note')}</label><input id="r-n" value="${esc(r.note || '')}"></div><div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="r-ok">${t('save')}</button></div>`);
    $('#r-ok', m.el).onclick = (e) => busy(e.target, async () => { const x = await api('saveDiplomaRecord', { record: { req_id: req.id, student_id: s.id, value: $('#r-v', m.el).value, evidence: $('#r-e', m.el).value, note: $('#r-n', m.el).value } }); drop('diplomaRecords', (y) => y.req_id === req.id && y.student_id === s.id); D().diplomaRecords.push(x); m.close(); App.render(); });
  }
  const bar = (v, tgt) => { const p = Math.min(100, Math.round(((Number(v) || 0) / (Number(tgt) || 1)) * 100)); return `<div class="bar3" style="margin:4px 0"><span class="${p >= 100 ? 'o' : p >= 50 ? 'w' : 'b'}" style="width:${p}%"></span></div><div class="small muted">${esc(v || 0)} / ${esc(tgt)} (${p}%)</div>`; };

  function diploma() {
    const reqs = (D().diplomaReqs || []).slice().sort((a, b) => String(a.category + a.title).localeCompare(String(b.category + b.title)));
    if (!isT()) {
      const done = reqs.filter((q) => (Number((rec(q.id, S.user.id) || {}).value) || 0) >= Number(q.target)).length;
      Teacher.shell(`<div class="hero"><h1>Diploma Track</h1><div class="muted">${done} / ${reqs.length} ${L('syarat terpenuhi', 'requirements met')}</div></div>
        <div class="grid">${reqs.map((q) => { const r = rec(q.id, S.user.id) || {}; return `<div class="card"><div class="small muted">${esc(q.category || '')}</div><b>${esc(q.title)}</b>${bar(r.value, q.target)}${q.description ? `<p class="small muted">${esc(q.description)}</p>` : ''}${r.evidence ? `<a class="small" href="${esc(r.evidence)}" target="_blank" rel="noopener">${L('Bukti', 'Evidence')}</a>` : ''}</div>`; }).join('') || `<div class="card empty">${t('noData')}</div>`}</div>`, 'diploma');
      return;
    }
    const admin = S.user.admin;
    const studs = (D().students || []).filter((s) => admin || (D().enrollments || []).some((e) => e.student_id === s.id && D().byId[e.course_id])).sort(C.byName);
    const classes = [...new Set(studs.map((s) => s['class']).filter(Boolean))].sort();
    const fc = App.LS.get('dpc', '');
    const shown = studs.filter((s) => !fc || s['class'] === fc);
    Teacher.shell(`<div class="hero"><h1>Diploma Track</h1><div class="row"><span class="muted">${reqs.length} ${L('syarat', 'requirements')} · ${shown.length} ${t('students').toLowerCase()}</span>
        <select id="dpc" style="width:auto"><option value="">${L('Semua kelas', 'All classes')}</option>${classes.map((x) => `<option ${x === fc ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><span class="grow"></span>${admin ? `<button class="pri" id="nq">${icon('plus')}${L('Syarat baru', 'New requirement')}</button>` : ''}</div></div>
      ${reqs.length ? `<div class="card" style="margin-bottom:14px"><h3>${L('Syarat kelulusan', 'Requirements')}</h3><div class="row">${reqs.map((q) => `<span class="chip" ${admin ? `data-q="${q.id}" style="cursor:pointer"` : ''}>${esc(q.title)} · ${esc(q.target)} ${esc(q.unit || '')}</span>`).join('')}</div></div>
        <div class="tbl"><table><thead><tr><th>${t('name')}</th>${reqs.map((q) => `<th style="min-width:150px">${esc(q.title)}</th>`).join('')}<th>${L('Terpenuhi', 'Met')}</th></tr></thead><tbody>
        ${shown.map((s) => { const met = reqs.filter((q) => (Number((rec(q.id, s.id) || {}).value) || 0) >= Number(q.target)).length; return `<tr><td class="nowrap"><b>${esc(s.name)}</b><div class="small muted">${esc(s['class'] || '')}</div></td>${reqs.map((q) => `<td class="click" data-c="${q.id}|${s.id}" style="cursor:pointer">${bar((rec(q.id, s.id) || {}).value, q.target)}</td>`).join('')}<td><span class="chip ${met === reqs.length ? 'ok' : 'grey'}">${met}/${reqs.length}</span></td></tr>`; }).join('') || `<tr><td colspan="${reqs.length + 2}" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>`
        : `<div class="card empty">${admin ? L('Belum ada syarat. Tambahkan, misalnya: Jam pelayanan masyarakat 40 jam, Proyek akhir 1 proyek, Sertifikat TOEFL 1.', 'No requirements yet. Add some, e.g. Community service 40 hours, Final project 1, Language certificate 1.') : L('Admin belum mengatur syarat Diploma Track.', 'The admin has not set any requirements yet.')}</div>`}`, 'diploma');
    $('#dpc').onchange = (e) => { App.LS.set('dpc', e.target.value); App.render(); };
    const nq = $('#nq'); if (nq) nq.onclick = () => reqForm();
    $$('[data-q]').forEach((x) => (x.onclick = () => reqForm(D().byId[x.dataset.q])));
    $$('[data-c]').forEach((x) => (x.onclick = () => { const [q, s] = x.dataset.c.split('|'); recForm(D().byId[q], D().byId[s]); }));
  }

  /* ---------------- clubs ---------------- */
  function clubForm() {
    const m = modal(`<h2>${L('Klub / ekskul baru', 'New club')}</h2><div class="field"><label>${L('Nama klub', 'Club name')}</label><input id="k-n" placeholder="Robotics Club"></div>
      <div class="f2"><div class="field"><label>${L('Peserta (tingkat)', 'Members (grades)')}</label><input id="k-c" placeholder="7-9"></div><div class="field"><label>${t('term')}</label><input id="k-t" value="${esc(D().activeTerm || '')}"></div></div>
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="k-ok">${t('save')}</button></div>`);
    $('#k-ok', m.el).onclick = (e) => busy(e.target, async () => { const r = await api('saveCourse', { course: { subject: $('#k-n', m.el).value, classes: $('#k-c', m.el).value, term: $('#k-t', m.el).value, kind: 'club' } }); upsert('courses', r); m.close(); location.hash = `#/c/${r.id}/students`; });
  }
  function clubs() {
    const list = myCourses('club');
    Teacher.shell(`<div class="hero"><h1>${L('Klub / Ekskul', 'Clubs')}</h1><div class="row"><span class="muted">${list.length} ${L('klub', 'clubs')}</span><span class="grow"></span>${isT() ? `<button class="pri" id="nk">${icon('plus')}${L('Klub baru', 'New club')}</button>` : ''}</div></div>
      ${list.length ? `<div class="grid">${list.map((c) => `<a class="card ccard" href="#/c/${c.id}/${isT() ? 'students' : 'stream'}"><div class="top2"><div class="ico">${subjIcon(c.subject)}</div><div><div class="s">${esc(c.subject)}</div><div class="muted small">${esc(c.classes || '')}${c.code ? ' · ' + icon('key') + ' ' + esc(c.code) : ''}</div></div></div>${isT() ? `<div class="small muted" style="margin-top:10px">${C.courseStudents(c.id).length} ${t('members').toLowerCase()}</div>` : `<div class="small muted" style="margin-top:10px">${esc(c.teacher_name || '')}</div>`}</a>`).join('')}</div>`
        : `<div class="card empty">${isT() ? L('Belum ada klub. Buat klub, lalu tambahkan anggota atau bagikan kodenya.', 'No clubs yet. Create one, then add members or share its code.') : L('Kamu belum ikut klub. Minta kode klub ke pembina.', 'You are not in a club yet. Ask the coach for the club code.')}</div>`}`, 'clubs');
    const nk = $('#nk'); if (nk) nk.onclick = clubForm;
  }

  window.Academics = { landing, lessonPlans, reports, studentReports, diploma, clubs, letter };
})();
