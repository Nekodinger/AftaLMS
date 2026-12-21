/* Student pages: home with to-do, assessments, hand-in with links/files/text, grades, attendance. */
(function () {
  const { esc, linkify, $, $$, t, typeLabel, fmtDate, api, readFile, toast, busy, S, upsert } = App;
  const C = Calc;
  const D = () => S.data;
  const L = (id, en) => (App.lang() === 'id' ? id : en);
  const me = () => S.user.id;

  function status(a) {
    const sub = C.subOf(a.id, me());
    const sc = C.scoreOf(a.id, me());
    if (sc) return { k: 'graded', html: `<span class="chip ok">${esc(sc.score)}/${esc(a.max_score)}</span>` };
    if (sub) return { k: 'done', html: `<span class="chip ${sub.late ? 'warn' : 'ok'}">${sub.late ? t('late') : t('handedIn')}</span>` };
    if (a.require_submit === false) return { k: 'nosub', html: `<span class="chip grey">${L('Tanpa pengumpulan', 'No hand-in')}</span>` };
    if (a.deadline_at && new Date(a.deadline_at) < new Date()) return { k: 'missing', html: `<span class="chip bad">${t('missing')}</span>` };
    return { k: 'todo', html: `<span class="chip">${t('todo')}</span>` };
  }

  function home() {
    const { icon, greet, subjIcon } = App;
    const cs = D().courses;
    const as = D().assessments.slice().sort((a, b) => String(a.deadline_at || '9').localeCompare(String(b.deadline_at || '9')));
    const todo = as.filter((a) => ['todo', 'missing'].includes(status(a).k));
    const d = new Date().toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    Teacher.shell(`<div class="hero"><div class="d">${d}</div><h1>${greet()}, ${esc(S.user.name)}</h1><div class="row"><span class="chip">${t('student')}</span><span class="muted">${todo.length} ${L('tugas belum dikumpulkan', 'tasks to hand in')}</span></div></div>
      <div class="cols dash"><div class="stack">${Schedule.todayCard()}<div class="card"><div class="ch"><span class="ic">${icon('book')}</span><h3>${t('myCourses')}</h3></div>${cs.length ? `<div class="grid">${cs.map((c) => `<a class="card ccard" href="#/c/${c.id}/stream"><div class="top2"><div class="ico">${subjIcon(c.subject)}</div><div><div class="s">${esc(c.subject)}</div><div class="muted small">${esc(c.classes)}</div></div></div><div class="small muted" style="margin-top:10px">${icon('user')} ${esc(c.teacher_name || '')}</div></a>`).join('')}</div>` : `<div class="empty">${L('Kamu belum terdaftar di kelas mana pun. Minta kode kelas ke gurumu.', 'You are not in any course yet. Ask your teacher for the class code.')}</div>`}</div></div>
      <div class="stack">${Schedule.agendaCard()}<div class="card"><div class="ch"><span class="ic">${icon('key')}</span><h3>${t('joinClass')}</h3></div><div class="row"><input id="jc" placeholder="${t('classCode')}" maxlength="6" style="flex:1;text-transform:uppercase;letter-spacing:.1em;font-weight:700"><button class="pri" id="jb">${t('join')}</button></div></div>
        <div class="card"><div class="ch"><span class="ic">${icon('file')}</span><h3>${t('todo')} (${todo.length})</h3></div>${todo.length ? todo.map((a) => `<div style="margin-bottom:12px"><a href="#/c/${a.course_id}/a/${a.id}"><b>${esc(a.title)}</b></a> ${status(a).html}<div class="small muted">${esc((D().byId[a.course_id] || {}).subject || '')}${a.deadline_at ? ' · ' + fmtDate(a.deadline_at, true) : ''}</div></div>`).join('') : `<p class="muted">${L('Semua tugas sudah dikumpulkan.', 'All caught up.')}</p>`}</div></div></div>`, 'home');
    Schedule.bindToday();
    $('#jb').onclick = (e) => busy(e.target, async () => {
      const code = $('#jc').value.trim();
      if (!code) return;
      const r = await api('joinCourse', { code });
      await App.load(); location.hash = `#/c/${r.courseId}/stream`; toast(L('Berhasil bergabung', 'Joined'));
    });
  }

  function assessments(cid) {
    const c = Teacher.getCourse(cid);
    const as = D().assessments.filter((a) => a.course_id === cid).sort((a, b) => String(b.published_at || b.created_at).localeCompare(String(a.published_at || a.created_at)));
    Teacher.courseShell(c, 'assessments', `<div class="stack">${as.length ? as.map((a) => `<a class="card ccard" href="#/c/${cid}/a/${a.id}"><div class="row between"><div><b>${esc(a.title)}</b><div class="small muted">${esc(typeLabel(a.type))}${a.deadline_at ? ' · ' + t('deadline') + ' ' + fmtDate(a.deadline_at, true) : ''}</div></div>${status(a).html}</div></a>`).join('') : `<div class="card empty">${t('noData')}</div>`}</div>`);
  }

  function assessment(cid, aid) {
    const c = Teacher.getCourse(cid);
    const a = D().byId[aid];
    if (!a) throw new Error('Assessment not found');
    const sub = C.subOf(aid, me());
    const sc = C.scoreOf(aid, me());
    const closedLate = a.deadline_at && new Date(a.deadline_at) < new Date();
    Teacher.courseShell(c, 'assessments', `<div class="cols" style="grid-template-columns:1fr 340px">
      <div class="card"><h2 style="margin-bottom:4px">${esc(a.title)}</h2><div class="small muted">${esc(typeLabel(a.type))} · ${t('maxScore')} ${esc(a.max_score)}${a.deadline_at ? ' · ' + t('deadline') + ' ' + fmtDate(a.deadline_at, true) : ''}</div>
        <div class="pre" style="margin-top:12px">${linkify(a.instructions || '')}</div>${Teacher.resList(a.resources)}</div>
      <div class="stack"><div class="card"><div class="row between"><h3 style="margin:0">${t('yourWork')}</h3>${status(a).html}</div>
        ${sc ? `<p style="font-size:22px;font-weight:700;margin:10px 0">${esc(sc.score)} <span class="muted small">/ ${esc(a.max_score)}</span></p>` : ''}
        ${sub ? `<div class="small muted" style="margin:8px 0">${t('handedIn')} ${fmtDate(sub.submitted_at, true)}</div>${(sub.items || []).map((it) => it.type === 'text' ? `<div class="pre small card" style="background:#fafbfc">${linkify(it.text)}</div>` : `<div><a href="${esc(it.url)}" target="_blank" rel="noopener">${it.type === 'file' ? '📄' : '🔗'} ${esc(it.name || it.url)}</a></div>`).join('')}
          ${!sc ? `<button id="uns" style="margin-top:10px">${t('unsubmit')}</button>` : ''}`
        : a.require_submit === false ? `<p class="muted small">${L('Tugas ini tidak memerlukan pengumpulan.', 'This one needs no hand-in.')}</p>` : `
          ${closedLate ? `<p class="small" style="color:var(--warn)">${L('Tenggat sudah lewat, kiriman akan ditandai terlambat.', 'The deadline has passed; your work will be marked late.')}</p>` : ''}
          <div class="field" style="margin-top:8px"><label>Link</label><div id="links"><input class="lnk" placeholder="https://docs.google.com/…"></div><button class="link small" id="morel">+ ${t('addLink')}</button></div>
          <div class="field"><label>File (max 10 MB)</label><input type="file" id="files" multiple></div>
          <div class="field"><label>${t('textAnswer')}</label><textarea id="txt" style="min-height:70px"></textarea></div>
          <button class="pri" id="go" style="width:100%;justify-content:center">${t('submit')}</button>`}</div>
        ${Teacher.commentBox()}</div></div>`);
    const go = $('#go');
    if (go) {
      $('#morel').onclick = () => { const i = document.createElement('input'); i.className = 'lnk'; i.placeholder = 'https://'; i.style.marginTop = '6px'; $('#links').appendChild(i); };
      go.onclick = (e) => busy(e.target, async () => {
        const items = $$('.lnk').map((i) => i.value.trim()).filter(Boolean).map((u) => ({ type: 'link', url: /^https?:/.test(u) ? u : 'https://' + u, name: u }));
        const files = [];
        for (const f of $('#files').files) files.push(await readFile(f));
        const text = $('#txt').value.trim();
        if (!items.length && !files.length && !text) throw new Error(L('Tambahkan link, file, atau jawaban dulu.', 'Add a link, file or answer first.'));
        const r = await api('submit', { assessmentId: aid, items, files, text });
        upsert('submissions', r); App.render(); toast(t('saved'));
      });
    }
    const uns = $('#uns');
    if (uns) uns.onclick = (e) => busy(e.target, async () => { const r = await api('unsubmit', { assessmentId: aid }); upsert('submissions', r); App.render(); });
    Teacher.bindThread($('#app'), aid, me());
  }

  function grades(cid) {
    const c = Teacher.getCourse(cid);
    const as = D().assessments.filter((a) => a.course_id === cid);
    const scored = as.map((a) => ({ a, sc: C.scoreOf(a.id, me()) })).filter((x) => x.sc);
    const avg = scored.length ? scored.reduce((m, x) => m + C.pct(x.sc.score, x.a.max_score), 0) / scored.length : null;
    Teacher.courseShell(c, 'grades', `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="v">${C.fmt(avg)}</div><div class="l">${t('average')} (0–100)</div></div><div class="kpi"><div class="v">${scored.length}/${as.length}</div><div class="l">${t('marked')}</div></div></div>
      <div class="tbl"><table><thead><tr><th>${t('title')}</th><th>${t('type')}</th><th>${t('date')}</th><th class="right">${t('score')}</th></tr></thead><tbody>
      ${as.map((a) => { const sc = C.scoreOf(a.id, me()); return `<tr class="click" data-a="${a.id}"><td>${esc(a.title)}</td><td class="small">${esc(typeLabel(a.type))}</td><td class="small">${fmtDate(a.published_at || a.created_at)}</td><td class="right">${sc ? `<b>${esc(sc.score)}</b> / ${esc(a.max_score)}` : status(a).html}</td></tr>`; }).join('') || `<tr><td colspan="4" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>
      <p class="small muted">${L('Hanya nilai yang sudah diterbitkan guru yang tampil.', 'Only marks your teacher has published are shown.')}</p>`);
    $$('tr[data-a]').forEach((r) => (r.onclick = () => { location.hash = `#/c/${cid}/a/${r.dataset.a}`; }));
  }

  function attendance(cid) {
    const c = Teacher.getCourse(cid);
    const ms = D().meetings.filter((m) => m.course_id === cid).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recs = ms.map((m) => ({ m, a: D().att[m.id + '|' + me()] })).filter((x) => x.a);
    const pres = recs.filter((x) => x.a.status === 'H' || x.a.status === 'T').length;
    Teacher.courseShell(c, 'attendance', `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="v">${recs.length ? Math.round((pres / recs.length) * 100) + '%' : '–'}</div><div class="l">${t('attendance')}</div></div>
      ${['H', 'T', 'S', 'I', 'A'].map((k) => `<div class="kpi"><div class="v cell-${k}">${recs.filter((x) => x.a.status === k).length}</div><div class="l">${Meetings.stLabel(k)}</div></div>`).join('')}</div>
      <div class="tbl"><table><thead><tr><th>${t('date')}</th><th>${t('topic')}</th><th>Status</th></tr></thead><tbody>
      ${recs.map((x) => `<tr><td>${fmtDate(x.m.date)} ${x.m.period ? `<span class="muted small">(${esc(x.m.period)})</span>` : ''}</td><td>${esc(x.m.topic || '')}</td><td class="cell-${x.a.status}"><b>${Meetings.stLabel(x.a.status)}</b>${x.a.note ? ` <span class="small muted">${esc(x.a.note)}</span>` : ''}</td></tr>`).join('') || `<tr><td colspan="3" class="empty">${t('noData')}</td></tr>`}</tbody></table></div>`);
  }

  window.Student = { home, assessments, assessment, grades, attendance };
})();
