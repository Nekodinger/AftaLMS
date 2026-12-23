/* Green cards (good habits, reward) and red cards (bad habits, consequence). */
(function () {
  const { esc, $, $$, t, icon, fmtDate, api, toast, modal, confirmBox, busy, S, upsert, drop } = App;
  const C = Calc;
  const D = () => S.data;
  const L = (id, en) => (App.lang() === 'id' ? id : en);
  const PRESETS = {
    green: [['Membantu teman', 'Helping others', 2], ['Aktif bertanya / berdiskusi', 'Active in discussion', 1], ['Tugas tepat waktu & rapi', 'Work on time & neat', 1], ['Jujur', 'Honesty', 3], ['Disiplin & tepat waktu', 'Punctual & disciplined', 1], ['Kepemimpinan', 'Leadership', 2], ['Menjaga kebersihan kelas', 'Keeping class tidy', 1], ['Prestasi / lomba', 'Achievement / competition', 5]],
    red: [['Terlambat masuk kelas', 'Late to class', 1], ['Tidak mengerjakan tugas', 'Homework not done', 2], ['Main gawai saat pelajaran', 'Device misuse in class', 2], ['Mengganggu kelas', 'Disrupting class', 2], ['Tidak sopan', 'Disrespectful', 3], ['Seragam tidak lengkap', 'Incomplete uniform', 1], ['Menyontek', 'Cheating', 5], ['Membuang sampah sembarangan', 'Littering', 1]],
  };
  const sum = (list) => list.reduce((a, c) => { if (c.type === 'green') a.g += Number(c.points) || 0; else a.r += Number(c.points) || 0; return a; }, { g: 0, r: 0 });
  const chipCard = (c) => `<span class="ccard2 ${c.type}">${c.type === 'green' ? '+' : '−'}${esc(c.points)}</span>`;

  function giveForm(preType, preIds, preCourse) {
    const teacherCourses = (D().courses || []).filter((c) => !c.archived);
    const admin = S.user.admin;
    let type = preType || 'green';
    let cid = preCourse || App.LS.get('cardc', teacherCourses[0] ? teacherCourses[0].id : '');
    const picked = new Set(preIds || []);
    const m = modal(`<h2>${L('Beri kartu', 'Give a card')}</h2>
      <div class="seg" id="g-t"><button type="button" data-t="green">${App.cardIcon('green')} ${L('Kartu hijau', 'Green card')}</button><button type="button" data-t="red">${App.cardIcon('red')} ${L('Kartu merah', 'Red card')}</button></div>
      <div class="small muted" id="g-h" style="margin:-6px 0 12px"></div>
      <div class="f2"><div class="field"><label>${t('courses')}</label><select id="g-c">${admin ? `<option value="">${L('Semua siswa (admin)', 'All students (admin)')}</option>` : ''}${teacherCourses.map((c) => `<option value="${c.id}">${esc(c.subject)}${c.classes ? ' · ' + esc(c.classes) : ''}</option>`).join('')}</select></div>
        <div class="field"><label>${t('date')}</label><input id="g-d" type="date" value="${App.today()}"></div></div>
      <div class="field"><label>${L('Siswa', 'Students')} <span class="muted small" id="g-n"></span></label><div class="row" style="margin-bottom:6px"><input id="g-q" placeholder="${L('Cari nama…', 'Search name…')}" style="flex:1"><button type="button" class="sm" id="g-all">${L('Pilih semua', 'Select all')}</button><button type="button" class="sm" id="g-none">${L('Kosongkan', 'Clear')}</button></div><div class="plist" id="g-s"></div></div>
      <div class="field"><label>${L('Kategori', 'Category')}</label><div class="row" id="g-p" style="flex-wrap:wrap;gap:6px"></div><input id="g-cat" style="margin-top:8px" placeholder="${L('atau tulis kategori sendiri', 'or type your own')}"></div>
      <div class="f2"><div class="field"><label>${L('Poin', 'Points')}</label><input id="g-pt" type="number" min="1" max="100" value="1"></div><div class="field"><label>${L('Catatan', 'Note')} <span class="muted small">(${L('opsional, terlihat siswa', 'optional, visible to students')})</span></label><input id="g-no"></div></div>
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="g-ok">${L('Berikan', 'Give')}</button></div>`, { wide: true });
    const el = m.el;
    if (cid !== undefined) $('#g-c', el).value = cid;
    const students = () => ($('#g-c', el).value ? C.courseStudents($('#g-c', el).value) : (D().students || []).slice().sort(C.byName));
    const drawStudents = () => {
      const q = $('#g-q', el).value.toLowerCase();
      const list = students().filter((s) => !q || s.name.toLowerCase().includes(q));
      $('#g-s', el).innerHTML = list.map((s) => `<label class="pk ${picked.has(s.id) ? 'on' : ''}"><input type="checkbox" value="${s.id}" ${picked.has(s.id) ? 'checked' : ''}>${App.av(s, 'sm')}<span>${esc(s.name)}<br><span class="small muted">${esc(s['class'] || '')}</span></span></label>`).join('') || `<div class="small muted">${t('noData')}</div>`;
      $$('input', $('#g-s', el)).forEach((x) => (x.onchange = () => { x.checked ? picked.add(x.value) : picked.delete(x.value); x.parentElement.classList.toggle('on', x.checked); count(); }));
      count();
    };
    const count = () => { $('#g-n', el).textContent = `(${picked.size} ${L('dipilih', 'selected')})`; };
    const drawType = () => {
      $$('#g-t button', el).forEach((b) => b.classList.toggle('on', b.dataset.t === type));
      $('#g-h', el).textContent = type === 'green' ? L('Untuk kebiasaan baik (reward).', 'For good habits (reward).') : L('Untuk kebiasaan buruk (konsekuensi).', 'For bad habits (consequence).');
      $('#g-ok', el).className = type === 'green' ? 'pri grn' : 'pri danger';
      $('#g-p', el).innerHTML = PRESETS[type].map(([id, en, p]) => `<button type="button" class="chip" data-cat="${esc(L(id, en))}" data-pt="${p}">${esc(L(id, en))} · ${p}</button>`).join('');
      $$('[data-cat]', el).forEach((b) => (b.onclick = () => { $('#g-cat', el).value = b.dataset.cat; $('#g-pt', el).value = b.dataset.pt; $$('[data-cat]', el).forEach((x) => x.classList.toggle('ok', x === b)); }));
    };
    $$('#g-t button', el).forEach((b) => (b.onclick = () => { type = b.dataset.t; $('#g-cat', el).value = ''; drawType(); }));
    $('#g-c', el).onchange = () => { picked.clear(); drawStudents(); };
    $('#g-q', el).oninput = drawStudents;
    $('#g-all', el).onclick = () => { students().forEach((s) => picked.add(s.id)); drawStudents(); };
    $('#g-none', el).onclick = () => { picked.clear(); drawStudents(); };
    drawType(); drawStudents();
    $('#g-ok', el).onclick = (e) => busy(e.target, async () => {
      if (!picked.size) throw new Error(L('Pilih siswa dulu.', 'Pick at least one student.'));
      const cat = $('#g-cat', el).value.trim();
      if (!cat) throw new Error(L('Pilih atau tulis kategori.', 'Pick or type a category.'));
      const list = await api('giveCards', { studentIds: [...picked], card: { type, category: cat, points: $('#g-pt', el).value, note: $('#g-no', el).value, course_id: $('#g-c', el).value, date: $('#g-d', el).value } });
      D().cards = (D().cards || []).concat(list);
      App.index();
      App.LS.set('cardc', $('#g-c', el).value);
      m.close(); App.render();
      toast(`${list.length} ${type === 'green' ? L('kartu hijau', 'green cards') : L('kartu merah', 'red cards')} ${L('diberikan', 'given')}`);
    });
  }

  function studentView() {
    const list = (D().cards || []).slice().sort((a, b) => String(b.date + b.created_at).localeCompare(String(a.date + a.created_at)));
    const s = sum(list);
    Teacher.shell(`<div class="hero"><h1>${L('Kartu hijau & merah', 'Green & red cards')}</h1><div class="muted">${L('Kartu hijau untuk kebiasaan baik, kartu merah untuk kebiasaan yang perlu diperbaiki.', 'Green cards for good habits, red cards for habits to improve.')}</div></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:16px">
        <div class="card stat g"><div class="small muted row">${App.cardIcon('green')} ${L('Poin hijau', 'Green points')}</div><div class="big">${s.g}</div></div>
        <div class="card stat r"><div class="small muted row">${App.cardIcon('red')} ${L('Poin merah', 'Red points')}</div><div class="big">${s.r}</div></div>
        <div class="card stat"><div class="small muted">${L('Total (hijau − merah)', 'Net (green − red)')}</div><div class="big">${s.g - s.r}</div></div></div>
      <div class="card"><h3>${L('Riwayat', 'History')}</h3>${list.length ? `<div class="clist">${list.map((c) => `<div class="citem ${c.type}">${chipCard(c)}<div class="grow"><b>${esc(c.category)}</b>${c.note ? `<div class="small">${App.linkify(c.note)}</div>` : ''}<div class="small muted">${fmtDate(c.date)} · ${esc(c.by_name || '')}${c.course_id && D().byId[c.course_id] ? ' · ' + esc(D().byId[c.course_id].subject) : ''}</div></div></div>`).join('')}</div>` : `<div class="empty">${L('Belum ada kartu.', 'No cards yet.')}</div>`}</div>`, 'cards');
  }

  function page() {
    if (S.user.role !== 'teacher') return studentView();
    const courses = (D().courses || []).filter((c) => !c.archived);
    const f = App.LS.get('cardf', '');
    const studs = f ? C.courseStudents(f) : (S.user.admin ? (D().students || []) : [...new Set(courses.flatMap((c) => C.courseStudents(c.id)))]).slice().sort(C.byName);
    const sids = new Set(studs.map((s) => s.id));
    const cards = (D().cards || []).filter((c) => sids.has(c.student_id));
    const per = {};
    studs.forEach((s) => (per[s.id] = { s, g: 0, r: 0, n: 0 }));
    cards.forEach((c) => { const p = per[c.student_id]; if (!p) return; p[c.type === 'green' ? 'g' : 'r'] += Number(c.points) || 0; p.n++; });
    const rows = Object.values(per).sort((a, b) => (b.g - b.r) - (a.g - a.r) || C.byName(a.s, b.s));
    const tot = sum(cards);
    const recent = cards.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 30);
    const name = (id) => (D().byId[id] || {}).name || ((D().teachers || []).find((u) => u.id === id) || {}).name || ((S.adminUsers || []).find((u) => u.id === id) || {}).name || '';
    Teacher.shell(`<div class="hero"><h1>${L('Kartu hijau & merah', 'Green & red cards')}</h1><div class="row">
        <select id="cf" style="width:auto"><option value="">${S.user.admin ? L('Semua siswa', 'All students') : L('Semua kelas saya', 'All my courses')}</option>${courses.map((c) => `<option value="${c.id}" ${c.id === f ? 'selected' : ''}>${esc(c.subject)}${c.classes ? ' · ' + esc(c.classes) : ''}</option>`).join('')}</select>
        <span class="muted row" style="gap:4px">${App.cardIcon('green')} ${tot.g} &nbsp; ${App.cardIcon('red')} ${tot.r}</span><span class="grow"></span>
        <button class="pri grn" id="gg">${App.cardIcon('green', 'onbtn')}${L('Kartu hijau', 'Green card')}</button><button class="pri danger" id="gr">${App.cardIcon('red', 'onbtn')}${L('Kartu merah', 'Red card')}</button></div></div>
      <div class="cols" style="display:grid;grid-template-columns:1.3fr 1fr;gap:16px;align-items:start">
        <div class="card"><h3>${L('Papan poin', 'Leaderboard')}</h3><div class="tbl"><table><thead><tr><th>#</th><th>${t('name')}</th><th class="right">${App.cardIcon('green')}</th><th class="right">${App.cardIcon('red')}</th><th class="right">${L('Total', 'Net')}</th><th></th></tr></thead><tbody>
          ${rows.map((p, i) => `<tr><td>${i + 1}</td><td class="row" style="flex-wrap:nowrap">${App.av(p.s, 'sm')}<span><b>${esc(p.s.name)}</b><div class="small muted">${esc(p.s['class'] || '')}</div></span></td><td class="right" style="color:var(--ok)">${p.g}</td><td class="right" style="color:var(--bad)">${p.r}</td><td class="right"><b>${p.g - p.r}</b></td>
            <td class="right nowrap"><button class="sm" data-g="green|${p.s.id}" title="${L('Kartu hijau', 'Green card')}">${App.cardIcon('green')}</button><button class="sm" data-g="red|${p.s.id}" title="${L('Kartu merah', 'Red card')}">${App.cardIcon('red')}</button><button class="sm" data-h="${p.s.id}">${L('Riwayat', 'History')}</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">${t('noData')}</td></tr>`}</tbody></table></div></div>
        <div class="card"><h3>${L('Terbaru', 'Recent')}</h3>${recent.length ? `<div class="clist">${recent.map((c) => `<div class="citem ${c.type}">${chipCard(c)}<div class="grow"><b>${esc(name(c.student_id))}</b> · ${esc(c.category)}${c.note ? `<div class="small">${App.linkify(c.note)}</div>` : ''}<div class="small muted">${fmtDate(c.date)}${c.by_id === S.user.id ? '' : ' · ' + esc(name(c.by_id) || L('guru lain', 'another teacher'))}</div></div>${c.by_id === S.user.id || S.user.admin ? `<button class="sm link" data-x="${c.id}" title="${t('del')}">✕</button>` : ''}</div>`).join('')}</div>` : `<div class="empty">${L('Belum ada kartu.', 'No cards yet.')}</div>`}</div></div>`, 'cards');
    $('#cf').onchange = (e) => { App.LS.set('cardf', e.target.value); App.render(); };
    $('#gg').onclick = () => giveForm('green', null, f || undefined);
    $('#gr').onclick = () => giveForm('red', null, f || undefined);
    $$('[data-g]').forEach((b) => (b.onclick = () => { const [ty, sid] = b.dataset.g.split('|'); giveForm(ty, [sid], f || ''); }));
    $$('[data-h]').forEach((b) => (b.onclick = () => history(b.dataset.h)));
    $$('[data-x]').forEach((b) => (b.onclick = async () => { if (!(await confirmBox(L('Hapus kartu ini?', 'Delete this card?')))) return; await busy(b, async () => { await api('deleteCard', { id: b.dataset.x }); drop('cards', (c) => c.id === b.dataset.x); App.render(); }); }));
  }

  function history(sid) {
    const s = D().byId[sid] || {};
    const list = (D().cards || []).filter((c) => c.student_id === sid).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const t2 = sum(list);
    modal(`<h2>${esc(s.name || '')}</h2><p class="muted row" style="gap:4px">${App.cardIcon('green')} ${t2.g} &nbsp; ${App.cardIcon('red')} ${t2.r} &nbsp; · ${L('Total', 'Net')} ${t2.g - t2.r}</p>
      <div class="clist">${list.map((c) => `<div class="citem ${c.type}">${chipCard(c)}<div class="grow"><b>${esc(c.category)}</b>${c.note ? `<div class="small">${App.linkify(c.note)}</div>` : ''}<div class="small muted">${fmtDate(c.date)}</div></div></div>`).join('') || `<div class="empty">${L('Belum ada kartu.', 'No cards yet.')}</div>`}</div>
      <div class="foot"><button data-close>${t('close') || 'OK'}</button></div>`);
  }

  window.Cards = { page, giveForm, sum };
})();
