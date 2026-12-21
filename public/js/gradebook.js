/* Gradebook: spreadsheet-like grid with paste from Excel, publish state, category weights, report prediction, CSV in/out. */
(function () {
  const { esc, $, $$, t, TYPES, typeLabel, fmtDate, api, toast, modal, busy, S, upsert, drop } = App;
  const C = Calc;
  const D = () => S.data;

  let pending = {}; // key aid|sid -> value
  let timer = null;

  function setStatus(txt) { const s = $('#gbs'); if (s) s.textContent = txt; }

  async function flush() {
    clearTimeout(timer);
    const keys = Object.keys(pending);
    if (!keys.length) return;
    const scores = keys.map((k) => { const [aid, sid] = k.split('|'); return { assessment_id: aid, student_id: sid, score: pending[k] }; });
    pending = {};
    setStatus(t('saving'));
    try {
      const r = await api('setScores', { scores });
      r.scores.forEach((s) => (s.deleted ? drop('scores', (x) => x.assessment_id === s.assessment_id && x.student_id === s.student_id) : upsert('scores', s)));
      setStatus(t('saved') + ' ' + new Date().toLocaleTimeString().slice(0, 5));
      refreshDerived();
    } catch (e) {
      toast(e.message, true); setStatus('!');
      await App.load(); App.render();
    }
  }
  function queue(aid, sid, v) {
    pending[aid + '|' + sid] = v;
    setStatus(t('saving'));
    clearTimeout(timer);
    timer = setTimeout(flush, 700);
  }
  window.addEventListener('beforeunload', (e) => { if (Object.keys(pending).length) { flush(); e.preventDefault(); e.returnValue = ''; } });

  let ctx = null; // { c, studs, cols }

  function refreshDerived() {
    if (!ctx) return;
    const { c, studs, cols } = ctx;
    studs.forEach((s) => {
      const cell = $(`[data-pred="${s.id}"]`);
      if (cell) { const v = C.courseMark(c, s.id); cell.textContent = C.hasWeights(c) ? C.fmt(v) : '–'; cell.style.color = v != null && C.hasWeights(c) && v < (Number(c.kkm) || 75) ? 'var(--bad)' : ''; }
    });
    cols.forEach((a) => {
      const f = $(`[data-avg="${a.id}"]`);
      if (f) f.textContent = C.fmt(C.assessmentStats(a).avg);
    });
    $$('.gb input[data-a]').forEach((inp) => {
      const sc = C.scoreOf(inp.dataset.a, inp.dataset.s);
      inp.classList.toggle('pub', !!(sc && sc.published));
      inp.classList.toggle('unpub', !!(sc && !sc.published));
    });
  }

  function weightsForm(c) {
    const w = c.weights || {};
    const used = new Set(C.courseAssessments(c.id).map((a) => a.type));
    const m = modal(`<h2>${t('weights')}</h2><p class="small muted">${App.lang() === 'id' ? 'Persentase tiap kategori untuk prediksi nilai rapor. Kategori tanpa nilai tidak dihitung.' : 'Percentage of each category in the report prediction. Categories with no marks are left out.'}</p>
      ${TYPES.map((ty) => `<div class="row" style="margin-bottom:6px"><span class="grow">${esc(typeLabel(ty))} ${used.has(ty) ? '' : '<span class="muted small">(–)</span>'}</span><input type="number" min="0" max="100" data-w="${ty}" value="${esc(w[ty] || '')}" style="width:90px"> %</div>`).join('')}
      <div class="row between"><b>Total</b><b id="wt"></b></div>
      <div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="ws">${t('save')}</button></div>`);
    const sum = () => { const v = $$('[data-w]', m.el).reduce((s, i) => s + (Number(i.value) || 0), 0); $('#wt', m.el).textContent = v + '%'; $('#wt', m.el).style.color = v === 100 ? 'var(--ok)' : 'var(--warn)'; };
    $$('[data-w]', m.el).forEach((i) => (i.oninput = sum)); sum();
    $('#ws', m.el).onclick = (e) => busy(e.target, async () => {
      const weights = {};
      $$('[data-w]', m.el).forEach((i) => { if (Number(i.value) > 0) weights[i.dataset.w] = Number(i.value); });
      const r = await api('saveWeights', { courseId: c.id, weights });
      upsert('courses', r); m.close(); App.render();
    });
  }

  function quickAdd(c, type) {
    const title = prompt((App.lang() === 'id' ? 'Judul ' : 'Title of the new ') + typeLabel(type));
    if (!title) return;
    api('saveAssessment', { assessment: { course_id: c.id, title, type, max_score: 100, publish_mode: 'now', published_at: new Date().toISOString(), require_submit: false } })
      .then((r) => { r.assessments.forEach((x) => upsert('assessments', x)); App.render(); toast(t('saved')); })
      .catch((e) => toast(e.message, true));
  }

  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

  function download(c, studs, cols) {
    const head = ['No', 'Name', 'NIS', 'Class'].concat(cols.map((a) => `${a.title} [${a.type}] /${a.max_score}`)).concat(C.hasWeights(c) ? ['Report prediction'] : []);
    const lines = [head.map(csvCell).join(',')];
    studs.forEach((s, i) => {
      const row = [i + 1, s.name, s.nis, s['class']].concat(cols.map((a) => { const sc = C.scoreOf(a.id, s.id); return sc ? sc.score : ''; }));
      if (C.hasWeights(c)) row.push(C.fmt(C.courseMark(c, s.id), 2));
      lines.push(row.map(csvCell).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Gradebook ${c.subject} ${c.classes}.csv`.replace(/[\\/:*?"<>|]/g, '-');
    a.click();
  }

  function parseCSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : (text.includes('\t') ? '\t' : ',');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
      if (ch === '"') q = true; else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.map((r) => r.map((x) => x.replace(/^\ufeff/, '').trim()));
  }

  function uploadCSV(c, studs, cols) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.csv,text/csv,.txt';
    inp.onchange = async () => {
      const rows = parseCSV(await inp.files[0].text());
      if (rows.length < 2) return toast(t('noData'), true);
      const head = rows[0];
      const norm = (s) => String(s).toLowerCase().replace(/\[.*?\]|\/\s*\d+(\.\d+)?\s*$/g, '').replace(/[^a-z0-9]/g, '');
      const colMap = head.map((h) => cols.find((a) => norm(a.title) === norm(h)) || null);
      const nameIdx = head.findIndex((h) => /^(name|nama)/i.test(h));
      const nisIdx = head.findIndex((h) => /^(nis|student id)/i.test(h));
      const scores = [];
      let unmatched = 0;
      rows.slice(1).forEach((r) => {
        const s = studs.find((x) => (nisIdx >= 0 && r[nisIdx] && String(x.nis) === r[nisIdx]) || (nameIdx >= 0 && x.name.toLowerCase() === String(r[nameIdx] || '').toLowerCase()));
        if (!s) { if (r.some(Boolean)) unmatched++; return; }
        colMap.forEach((a, k) => { if (a && r[k] !== undefined && r[k] !== '') scores.push({ assessment_id: a.id, student_id: s.id, score: r[k].replace(',', '.') }); });
      });
      if (!scores.length) return toast(App.lang() === 'id' ? 'Tidak ada kolom yang cocok dengan judul penilaian.' : 'No column matches an assessment title.', true);
      try {
        const res = await api('setScores', { scores });
        res.scores.forEach((s) => upsert('scores', s));
        App.render();
        toast(`${scores.length} ${t('score').toLowerCase()}${unmatched ? ` · ${unmatched} ${App.lang() === 'id' ? 'baris tidak dikenali' : 'rows not matched'}` : ''}`);
      } catch (e) { toast(e.message, true); }
    };
    inp.click();
  }

  function colMenu(c, a, x, y) {
    $$('.gbmenu').forEach((m) => m.remove());
    const d = document.createElement('div');
    d.className = 'card gbmenu';
    d.style.cssText = `position:fixed;left:${Math.min(x, innerWidth - 230)}px;top:${y}px;z-index:40;padding:6px;width:220px;box-shadow:0 6px 20px rgba(0,0,0,.15)`;
    d.innerHTML = `<div class="small muted" style="padding:4px 6px">${esc(a.title)}</div>
      ${[['open', App.lang() === 'id' ? 'Buka penilaian' : 'Open grading'], ['edit', t('edit')], ['pub', t('publish')], ['unpub', t('unpublishAll')]].map(([k, l]) => `<button class="link" data-m="${k}" style="display:block;width:100%;text-align:left;padding:6px">${l}</button>`).join('')}`;
    document.body.appendChild(d);
    const close = () => { d.remove(); document.removeEventListener('mousedown', out); };
    const out = (e) => { if (!d.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('mousedown', out), 0);
    $$('[data-m]', d).forEach((b) => (b.onclick = async () => {
      close();
      const k = b.dataset.m;
      if (k === 'open') location.hash = `#/c/${c.id}/a/${a.id}`;
      if (k === 'edit') Teacher.assessmentForm(c.id, a);
      if (k === 'pub' || k === 'unpub') {
        await flush();
        await api('publishScores', { assessmentId: a.id, publish: k === 'pub' });
        D().scores.forEach((s) => { if (s.assessment_id === a.id) s.published = k === 'pub'; });
        App.index(); refreshDerived(); toast(t('saved'));
      }
    }));
  }

  function gradebook(cid) {
    const c = Teacher.getCourse(cid);
    const studs = C.courseStudents(cid);
    const tf = App.LS.get('gbtype', '');
    // Columns grouped by category (in the standard category order), oldest first inside a category.
    const ord = (ty) => { const i = TYPES.indexOf(ty); return i < 0 ? 99 : i; };
    const all = C.courseAssessments(cid).slice().sort((a, b) => ord(a.type) - ord(b.type) || String(a.type).localeCompare(String(b.type)) || String(a.published_at || a.created_at).localeCompare(String(b.published_at || b.created_at)));
    const cols = tf ? all.filter((a) => a.type === tf) : all;
    const groups = []; cols.forEach((a) => { const g = groups[groups.length - 1]; if (g && g.type === a.type) g.n++; else groups.push({ type: a.type, n: 1 }); });
    const tc = (ty) => 'gt' + (ord(ty) % 10);
    ctx = { c, studs, cols };
    const kkm = Number(c.kkm) || 75;
    Teacher.courseShell(c, 'gradebook', `<div class="row between noprint" style="margin-bottom:8px">
      <div class="row"><div style="position:relative"><button class="pri" id="qa">+ ${t('quickAdd')} ▾</button><div id="qam" class="card" hidden style="position:absolute;z-index:30;padding:6px;width:200px">${TYPES.map((ty) => `<button class="link" data-qt="${ty}" style="display:block;padding:5px;width:100%;text-align:left">${esc(typeLabel(ty))}</button>`).join('')}</div></div>
      <select id="tf" style="width:auto"><option value="">${App.lang() === 'id' ? 'Semua tipe' : 'All types'}</option>${[...new Set(all.map((a) => a.type))].map((x) => `<option value="${x}" ${x === tf ? 'selected' : ''}>${esc(typeLabel(x))}</option>`).join('')}</select>
      <button id="wb">${t('weights')}</button><button id="pa">${t('publishAll')}</button><button id="ua">${t('unpublishAll')}</button></div>
      <div class="row"><span id="gbs" class="saving"></span><button id="dl">${t('download')}</button><button id="ul">${t('upload')}</button></div></div>
      <div class="legend"><span><b style="color:var(--ok)">80</b> = ${t('published')}</span><span><b style="color:var(--warn)">80</b> = ${t('unpublished')}</span><span>${App.lang() === 'id' ? 'Gunakan titik untuk desimal (80.5). Tempel langsung dari Excel. Klik judul kolom untuk menu.' : 'Use a dot for decimals (80.5). Paste straight from Excel. Click a column title for its menu.'}</span></div>
      ${!C.hasWeights(c) ? `<div class="card small" style="margin-bottom:8px;background:var(--warn-2)">${App.lang() === 'id' ? 'Bobot kategori belum diatur, jadi prediksi rapor masih kosong.' : 'No category weights yet, so the report prediction stays empty.'} <button class="link" id="wb2">${t('weights')}</button></div>` : ''}
      ${studs.length && cols.length ? `<div class="gb"><table><thead><tr class="grp"><th class="name" rowspan="2">${t('name')}</th><th rowspan="2" class="predh" title="${t('prediction')}">${t('prediction')}</th>
        ${groups.map((g) => `<th colspan="${g.n}" class="gh ${tc(g.type)}">${esc(typeLabel(g.type))}${C.hasWeights(c) && (c.weights || {})[g.type] ? ` <span class="gw">${esc((c.weights || {})[g.type])}%</span>` : ''} <span class="gn">${g.n}</span></th>`).join('')}</tr><tr class="colh">
        ${cols.map((a, k) => `<th data-col="${a.id}" class="${tc(a.type)} ${k === 0 || cols[k - 1].type !== a.type ? 'gstart' : ''}" title="${esc(a.title)}"><div>${esc(a.title.length > 22 ? a.title.slice(0, 21) + '…' : a.title)}</div><div class="small muted">${fmtDate(a.published_at || a.created_at)} · /${esc(a.max_score)}</div></th>`).join('')}</tr></thead>
        <tbody>${studs.map((s, r) => `<tr><td class="name">${r + 1}. ${esc(s.name)}</td><td class="pred center" data-pred="${s.id}"></td>${cols.map((a, k) => {
          const gs = k === 0 || cols[k - 1].type !== a.type ? 'gstart' : '';
          if (!C.isAssigned(a, s.id)) return `<td class="center muted small ${gs}">n/a</td>`;
          const sc = C.scoreOf(a.id, s.id); const sub = C.subOf(a.id, s.id);
          return `<td class="${gs}"><input data-a="${a.id}" data-s="${s.id}" data-r="${r}" data-k="${k}" value="${sc ? esc(sc.score) : ''}" class="${sc ? (sc.published ? 'pub' : 'unpub') : ''} ${sub && sub.late ? 'late' : ''}" title="${sub ? t('handedIn') + ' ' + fmtDate(sub.submitted_at, true) : ''}" inputmode="decimal"></td>`;
        }).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><td class="name">${t('average')}</td><td></td>${cols.map((a, k) => `<td data-avg="${a.id}" class="${k === 0 || cols[k - 1].type !== a.type ? 'gstart' : ''}"></td>`).join('')}</tr></tfoot></table></div>`
        : `<div class="card empty">${!studs.length ? (App.lang() === 'id' ? 'Belum ada siswa di kelas ini.' : 'No students in this course yet.') : (App.lang() === 'id' ? 'Belum ada penilaian. Pakai Tambah cepat.' : 'No assessments yet. Use Quick add.')}</div>`}
      <p class="small muted">KKM ${kkm}</p>`);
    Teacher.bindJump('gradebook');
    refreshDerived();

    $('#qa').onclick = () => { $('#qam').hidden = !$('#qam').hidden; };
    $$('[data-qt]').forEach((b) => (b.onclick = () => { $('#qam').hidden = true; quickAdd(c, b.dataset.qt); }));
    $('#tf').onchange = (e) => { App.LS.set('gbtype', e.target.value); App.render(); };
    $('#wb').onclick = () => weightsForm(c);
    const wb2 = $('#wb2'); if (wb2) wb2.onclick = () => weightsForm(c);
    const pubAll = (flag) => (e) => busy(e.target, async () => {
      await flush();
      await api('publishScores', { courseId: cid, publish: flag });
      D().scores.forEach((s) => { if (D().byId[s.assessment_id] && D().byId[s.assessment_id].course_id === cid) s.published = flag; });
      App.index(); refreshDerived(); toast(t('saved'));
    });
    $('#pa').onclick = pubAll(true); $('#ua').onclick = pubAll(false);
    $('#dl').onclick = () => download(c, studs, cols);
    $('#ul').onclick = () => uploadCSV(c, studs, cols);
    $$('th[data-col]').forEach((th) => (th.onclick = (e) => colMenu(c, D().byId[th.dataset.col], e.clientX, e.clientY)));

    const cell = (r, k) => $(`.gb input[data-r="${r}"][data-k="${k}"]`);
    const valid = (v) => v === '' || !isNaN(Number(v.replace(',', '.')));
    $$('.gb input[data-a]').forEach((inp) => {
      let before = inp.value;
      inp.onfocus = () => { before = inp.value; inp.select(); };
      inp.onblur = () => {
        const v = inp.value.trim();
        if (v === before) return;
        if (!valid(v)) { toast(App.lang() === 'id' ? 'Gunakan angka, mis. 80.5' : 'Use a number, e.g. 80.5', true); inp.value = before; return; }
        inp.value = v.replace(',', '.');
        queue(inp.dataset.a, inp.dataset.s, inp.value);
        before = inp.value;
      };
      inp.onkeydown = (e) => {
        const r = +inp.dataset.r, k = +inp.dataset.k;
        let n = null;
        if (e.key === 'Enter' || e.key === 'ArrowDown') n = cell(r + 1, k);
        else if (e.key === 'ArrowUp') n = cell(r - 1, k);
        else if (e.key === 'ArrowRight' && inp.selectionStart === inp.value.length) n = cell(r, k + 1);
        else if (e.key === 'ArrowLeft' && inp.selectionStart === 0) n = cell(r, k - 1);
        else if (e.key === 'Escape') { inp.value = before; inp.blur(); }
        if (n) { e.preventDefault(); n.focus(); }
      };
      inp.onpaste = (e) => {
        const text = (e.clipboardData || window.clipboardData).getData('text');
        if (!/[\t\n]/.test(text.trim())) return; // single value: normal paste
        e.preventDefault();
        const rows = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
        const r0 = +inp.dataset.r, k0 = +inp.dataset.k;
        let bad = 0, n = 0;
        rows.forEach((row, i) => row.forEach((v, j) => {
          const target = cell(r0 + i, k0 + j);
          if (!target) return;
          v = v.trim();
          if (!valid(v)) { bad++; return; }
          target.value = v.replace(',', '.');
          queue(target.dataset.a, target.dataset.s, target.value);
          n++;
        }));
        toast(`${n} ${App.lang() === 'id' ? 'nilai ditempel' : 'marks pasted'}${bad ? ` · ${bad} ${App.lang() === 'id' ? 'bukan angka, dilewati' : 'not numbers, skipped'}` : ''}`, bad > 0);
      };
    });
  }

  window.Gradebook = { gradebook, flush, parseCSV };
})();
