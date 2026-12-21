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
    const items = [isT() ? ['#/lesson-plans', 'journal', L('Rencana Pembelajaran', 'Lesson Plans'), L('Unggah PDF rencana pembelajaran per kelas, dengan tanggal, topik, dan sub topik.', 'Upload lesson plan PDFs per class, with date, topic and subtopic.')] : null,
      ['#/reports', 'file', L('Rapor (Term Reports)', 'Term Reports'), isT() ? L('Nilai akhir dan komentar per siswa, diisi dari gradebook, lalu diterbitkan.', 'Final marks and comments per student, filled from the gradebook, then published.') : L('Rapor yang sudah diterbitkan guru.', 'Reports your teachers have published.')],
      ['#/diploma', 'target', 'Diploma Track', L('Syarat kelulusan dan kemajuan setiap siswa.', 'Graduation requirements and each student\'s progress.')],
      ['#/clubs', 'users', L('Klub / Ekskul', 'Clubs'), L('Anggota, presensi, dan nilai ekstrakurikuler.', 'Members, attendance and club grades.')]].filter(Boolean);
    Teacher.shell(`<div class="hero"><h1>${L('Akademik', 'Academics')}</h1></div><div class="grid">${items.map(([h, ic, tt, d]) => `<a class="card ccard" href="${h}"><div class="top2"><div class="ico">${icon(ic)}</div><div class="s">${tt}</div></div><p class="muted small" style="margin:10px 0 0">${d}</p></a>`).join('')}</div>`, 'lessonplans');
  }

  /* ---------------- lesson plans (PDF upload) ---------------- */
  function planForm(plan, preset) {
    const cs = myCourses('all');
    if (!cs.length) return toast(L('Buat kelas dulu.', 'Create a course first.'), true);
    const isNew = !plan;
    plan = plan || Object.assign({ course_id: cs[0].id, date: App.today() }, preset || {});
    let file = null;
    const m = modal(`<h2>${isNew ? L('Unggah rencana pembelajaran', 'Upload a lesson plan') : t('edit')}</h2>
      <div class="f2"><div class="field"><label>${L('Kelas', 'Class')}</label><select id="p-c">${cs.map((c) => `<option value="${c.id}" ${c.id === plan.course_id ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select></div>
        <div class="field"><label>${t('date')}</label><input id="p-d" type="date" value="${esc(plan.date || '')}"></div></div>
      <div class="field"><label>${L('Topik', 'Topic')}</label><input id="p-t" value="${esc(plan.title || '')}" placeholder="${L('mis. Magnetic Fields', 'e.g. Magnetic Fields')}"></div>
      <div class="field"><label>${L('Sub topik', 'Subtopic')}</label><input id="p-s" value="${esc(plan.subtopic || '')}" placeholder="${L('mis. Gaya pada kawat berarus', 'e.g. Force on a current-carrying wire')}"></div>
      <div class="field"><label>${L('File PDF', 'PDF file')}</label>
        ${plan.file ? `<div class="small" style="margin-bottom:6px">${icon('file')} <a href="${esc(plan.file.url)}" target="_blank" rel="noopener">${esc(plan.file.name)}</a> <span class="muted">${L('(unggah lagi untuk mengganti)', '(upload again to replace)')}</span></div>` : ''}
        <label class="drop" id="p-drop">${icon('upload')}<span id="p-fn">${L('Pilih atau seret PDF ke sini (maks. 10 MB)', 'Choose or drop a PDF here (max 10 MB)')}</span><input type="file" id="p-f" accept="application/pdf,.pdf" hidden></label></div>
      <div class="foot">${!isNew ? `<button class="danger" id="p-x" style="margin-right:auto">${t('del')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="p-ok">${t('save')}</button></div>`);
    const pick = async (f) => {
      if (!f) return;
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return toast(L('File harus PDF.', 'The file must be a PDF.'), true);
      try { file = await App.readFile(f); file.mime = 'application/pdf'; $('#p-fn', m.el).innerHTML = `<b>${esc(f.name)}</b> · ${Math.max(1, Math.round(f.size / 1024))} KB`; $('#p-drop', m.el).classList.add('on'); } catch (e) { toast(e.message, true); }
    };
    $('#p-f', m.el).onchange = (e) => pick(e.target.files[0]);
    const dz = $('#p-drop', m.el);
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); pick(e.dataTransfer.files[0]); };
    $('#p-ok', m.el).onclick = (e) => busy(e.target, async () => {
      if (isNew && !file) throw new Error(L('Pilih file PDF dulu.', 'Choose a PDF file first.'));
      const r = await api('saveLessonPlan', { plan: { id: plan.id, course_id: $('#p-c', m.el).value, date: $('#p-d', m.el).value, title: $('#p-t', m.el).value, subtopic: $('#p-s', m.el).value }, file });
      upsert('lessonPlans', r); App.LS.set('lpc_last', r.course_id); m.close(); App.render(); toast(t('saved'));
    });
    const x = $('#p-x', m.el);
    if (x) x.onclick = async () => { if (!(await confirmBox(t('confirmDelete')))) return; await api('deleteLessonPlan', { id: plan.id }); drop('lessonPlans', (y) => y.id === plan.id); m.close(); App.render(); };
  }

  function lessonPlans() {
    if (!isT()) { location.hash = '#/academics'; return; }
    const cs = myCourses('all');
    const f = App.LS.get('lpc', '');
    const q = App.LS.get('lpq', '');
    const list = (D().lessonPlans || []).filter((p) => (!f || p.course_id === f) && (!q || (p.title + ' ' + (p.subtopic || '')).toLowerCase().includes(q.toLowerCase())))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    Teacher.shell(`<div class="hero"><h1>${L('Rencana Pembelajaran', 'Lesson Plans')}</h1><div class="row"><select id="lpc" style="width:auto"><option value="">${L('Semua kelas', 'All classes')}</option>${cs.map((c) => `<option value="${c.id}" ${c.id === f ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select>
        <input id="lpq" value="${esc(q)}" placeholder="${L('Cari topik…', 'Search topic…')}" style="width:200px"><span class="muted">${list.length} ${L('file', 'files')}</span><span class="grow"></span><button class="pri" id="np">${icon('upload')}${L('Unggah PDF', 'Upload PDF')}</button></div></div>
      <div class="tbl"><table><thead><tr><th>${t('date')}</th><th>${L('Kelas', 'Class')}</th><th>${L('Topik', 'Topic')}</th><th>${L('Sub topik', 'Subtopic')}</th><th>PDF</th><th></th></tr></thead><tbody>
      ${list.map((p) => { const c = D().byId[p.course_id] || {}; return `<tr><td class="nowrap">${fmtDate(p.date)}</td><td class="small">${esc(cname(c))}</td><td><b>${esc(p.title)}</b></td><td class="small">${esc(p.subtopic || '')}</td>
        <td>${p.file ? `<a class="btn sm" href="${esc(p.file.url)}" target="_blank" rel="noopener">${icon('file')}${L('Buka', 'Open')}</a>` : '<span class="chip warn">–</span>'}</td><td class="right"><button class="sm" data-p="${p.id}">${t('edit')}</button></td></tr>`; }).join('') || `<tr><td colspan="6" class="empty">${L('Belum ada rencana pembelajaran. Klik "Unggah PDF".', 'No lesson plans yet. Click "Upload PDF".')}</td></tr>`}</tbody></table></div>`, 'lessonplans');
    $('#lpc').onchange = (e) => { App.LS.set('lpc', e.target.value); App.render(); };
    $('#lpq').onchange = (e) => { App.LS.set('lpq', e.target.value.trim()); App.render(); };
    $('#np').onclick = () => { const pc = f || App.LS.get('lpc_last', ''); planForm(null, pc && D().byId[pc] ? { course_id: pc } : null); };
    $$('[data-p]').forEach((b) => (b.onclick = () => planForm(D().byId[b.dataset.p])));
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
        collect().map((r) => { const s = D().byId[r.student_id]; return `<div class="p"><div style="font-size:10pt;color:#666">${esc(App.school() || '')} · ${esc(termNow())}</div><h2>${esc(cname(c))}</h2><p><b>${esc(s.name)}</b> · ${esc(s['class'] || '')}</p>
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
