/* Admin (owner): approve teacher sign-ups, manage roles, deactivate accounts, reset passwords. */
(function () {
  const { esc, $, $$, t, icon, fmtDate, api, toast, modal, busy, S } = App;
  const L = (id, en) => (App.lang() === 'id' ? id : en);

  function statusChip(u) {
    if (u.status === 'pending') return `<span class="chip warn">${t('pending')}</span>`;
    if (u.status === 'rejected') return `<span class="chip bad">${L('Ditolak', 'Rejected')}</span>`;
    if (u.active === false) return `<span class="chip grey">${t('inactive')}</span>`;
    return `<span class="chip ok">${t('active')}</span>`;
  }
  function roleChip(u) {
    return `<span class="chip ${u.role === 'teacher' ? '' : 'grey'}">${u.role === 'teacher' ? t('teacher') : t('student')}</span>${u.owner ? ' <span class="chip ok">Owner</span>' : u.admin ? ` <span class="chip ok">${t('admin')}</span>` : ''}`;
  }

  async function act(body, btn) {
    return busy(btn, async () => {
      const r = await api('adminUpdateUser', body);
      const i = S.adminUsers.findIndex((u) => u.id === r.id);
      if (i >= 0) S.adminUsers[i] = r;
      if (body.approve || body.role) await App.load();
      App.render(); toast(t('saved'));
    });
  }

  function page() {
    if (!S.user.admin) { location.hash = '#/'; return; }
    const users = (S.adminUsers || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const pend = users.filter((u) => u.status === 'pending');
    const f = App.LS.get('admf', 'all');
    const shown = users.filter((u) => f === 'all' || (f === 'teacher' && u.role === 'teacher' && u.status !== 'pending') || (f === 'student' && u.role === 'student') || (f === 'off' && (u.active === false || u.status === 'rejected')));
    Teacher.shell(`<div class="hero"><h1>${t('admin')}</h1><div class="muted">${L('Setujui pendaftaran guru, atur peran, dan kelola akun.', 'Approve teacher sign-ups, set roles and manage accounts.')}</div></div>
      <div class="card" style="margin-bottom:18px"><div class="ch"><span class="ic">${icon('flag')}</span><h3>${L('Pendaftaran guru menunggu persetujuan', 'Teacher sign-ups waiting for approval')}</h3><span class="chip ${pend.length ? 'warn' : 'ok'}">${pend.length}</span></div>
        ${pend.length ? `<div class="tbl"><table><thead><tr><th>${t('name')}</th><th>${t('email')}</th><th>${L('Daftar', 'Signed up')}</th><th></th></tr></thead><tbody>
        ${pend.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td class="small">${fmtDate(u.created_at, true)}</td><td class="right nowrap"><button class="sm" data-rej="${u.id}">${t('reject')}</button> <button class="sm pri" data-ok="${u.id}">${t('approve')}</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted">${L('Tidak ada yang menunggu.', 'Nobody is waiting.')}</p>`}</div>
      <div class="card"><div class="ch"><span class="ic">${icon('users')}</span><h3>${L('Semua akun', 'All accounts')} <span class="muted">(${users.length})</span></h3><span class="grow"></span>
        <select id="af" style="width:auto">${[['all', L('Semua', 'All')], ['teacher', t('teacher')], ['student', t('student')], ['off', `${t('inactive')} / ${L('ditolak', 'rejected')}`]].map(([k, l]) => `<option value="${k}" ${k === f ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input id="aq" placeholder="${t('search')}" style="width:200px"></div>
        <div class="tbl"><table><thead><tr><th>${t('name')}</th><th>${t('email')} / ${t('username')}</th><th>${t('role')}</th><th>${t('status')}</th><th></th></tr></thead><tbody>
        ${shown.map((u) => `<tr data-q="${esc((u.name + ' ' + (u.email || '') + ' ' + u.username + ' ' + (u['class'] || '')).toLowerCase())}"><td><b>${esc(u.name)}</b><div class="small muted">${esc(u['class'] || '')}</div></td><td class="small">${esc(u.email || u.username)}</td><td>${roleChip(u)}</td><td>${statusChip(u)}</td>
          <td class="right nowrap">${u.owner ? '' : `<button class="sm" data-more="${u.id}">${L('Kelola', 'Manage')}</button>`}</td></tr>`).join('') || `<tr><td colspan="5" class="empty">${t('noData')}</td></tr>`}</tbody></table></div></div>`, 'admin');
    $('#af').onchange = (e) => { App.LS.set('admf', e.target.value); App.render(); };
    $('#aq').oninput = (e) => { const q = e.target.value.toLowerCase(); $$('tr[data-q]').forEach((r) => { r.hidden = !r.dataset.q.includes(q); }); };
    $$('[data-ok]').forEach((b) => (b.onclick = () => act({ id: b.dataset.ok, approve: true }, b)));
    $$('[data-rej]').forEach((b) => (b.onclick = () => act({ id: b.dataset.rej, reject: true }, b)));
    $$('[data-more]').forEach((b) => (b.onclick = () => manage(S.adminUsers.find((u) => u.id === b.dataset.more))));
  }

  function manage(u) {
    const m = modal(`<h2>${esc(u.name)}</h2><p class="muted small">${esc(u.email || u.username)} · ${roleChip(u)} ${statusChip(u)}</p>
      <div class="stack">
        <div class="row">${u.role === 'teacher' ? `<button id="m-st">${icon('user')}${L('Jadikan siswa', 'Make student')}</button>` : `<button id="m-tc">${icon('book')}${L('Jadikan guru', 'Make teacher')}</button>`}
          ${u.role === 'teacher' ? `<button id="m-ad">${icon('shield')}${u.admin ? t('removeAdmin') : t('makeAdmin')}</button>` : ''}</div>
        <div class="row"><button id="m-act">${u.active === false ? t('active') : L('Nonaktifkan akun', 'Deactivate account')}</button><button id="m-pw">${icon('key')}${L('Reset password', 'Reset password')}</button></div>
        ${u.status === 'pending' ? `<div class="row"><button class="pri" id="m-ok">${t('approve')}</button><button id="m-rj">${t('reject')}</button></div>` : ''}
      </div><div class="foot"><button data-close>${t('close')}</button></div>`);
    const go = (body) => (e) => { m.close(); act(Object.assign({ id: u.id }, body), e.target); };
    const on = (id, body) => { const b = $(id, m.el); if (b) b.onclick = go(body); };
    on('#m-st', { role: 'student' }); on('#m-tc', { role: 'teacher' }); on('#m-ad', { admin: !u.admin });
    on('#m-act', { active: u.active === false }); on('#m-ok', { approve: true }); on('#m-rj', { reject: true });
    $('#m-pw', m.el).onclick = (e) => busy(e.target, async () => {
      const r = await api('adminResetPassword', { id: u.id });
      m.close();
      modal(`<h2>${L('Password sementara', 'Temporary password')}</h2><p>${esc(u.name)} (${esc(u.email || u.username)})</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:.08em;margin:12px 0;color:var(--pri-d)">${esc(r.password)}</div>
        <p class="muted small">${L('Berikan ke pengguna, lalu minta ganti di Pengaturan.', 'Give it to the user and ask them to change it in Settings.')}</p><div class="foot"><button class="pri" data-close>${t('close')}</button></div>`);
    });
  }

  window.Admin = { page };
})();
