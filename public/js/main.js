/* Login, routes and start-up. */
(function () {
  const { esc, $, t, LS, S, on, render, api, busy, toast } = App;
  const isT = () => S.user && S.user.role === 'teacher';

  function loginPage() {
    const needUrl = !App.CFG.API;
    $('#app').innerHTML = `<div class="login"><div class="card">
      <h1 style="margin-bottom:2px">${esc(App.CFG.APP_NAME || 'AftaLMS')}</h1><p class="muted" style="margin-top:0">${esc(App.CFG.SCHOOL || '')}</p>
      <form id="lf"><div class="field"><label>${t('username')}</label><input id="u" autocomplete="username" autocapitalize="none" required></div>
      <div class="field"><label>${t('password')}</label><input id="p" type="password" autocomplete="current-password" required></div>
      <details ${needUrl && !App.apiUrl() ? 'open' : ''} style="margin-bottom:12px"><summary class="small muted">Server</summary><div class="field" style="margin-top:8px"><label>${t('apiurl')}</label><input id="api" value="${esc(App.apiUrl())}" placeholder="https://script.google.com/macros/s/…/exec"></div></details>
      <button class="pri" id="go" style="width:100%;justify-content:center">${t('signin')}</button></form>
      <div class="row" style="margin-top:12px;justify-content:center"><button class="link small" data-l="id">Bahasa Indonesia</button>·<button class="link small" data-l="en">English</button></div></div></div>`;
    document.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { App.setLang(b.dataset.l); loginPage(); }));
    $('#lf').onsubmit = (e) => {
      e.preventDefault();
      const url = $('#api').value.trim();
      if (url && url !== App.CFG.API) LS.set('api', url); else if (!url) LS.del('api');
      busy($('#go'), async () => {
        const r = await api('login', { username: $('#u').value.trim(), password: $('#p').value });
        LS.set('token', r.token);
        await App.load();
        location.hash = '#/';
        render();
      });
    };
  }

  async function need() {
    if (!LS.get('token', '')) { location.hash = '#/login'; return false; }
    if (!S.data) {
      $('#app').innerHTML = '<div class="boot">…</div>';
      try { await App.load(); } catch (e) { toast(e.message, true); if (!LS.get('token', '')) return false; $('#app').innerHTML = `<div class="boot">${esc(e.message)} <a href="#/login">${t('login')}</a></div>`; return false; }
    }
    return true;
  }
  const guard = (fn) => async (...args) => { if (await need()) fn(...args); };

  on('/login', () => { if (LS.get('token', '') && S.data) { location.hash = '#/'; return; } loginPage(); });
  on('/', guard(() => (isT() ? Teacher.home() : Student.home())));
  on('/students', guard(() => (isT() ? Teacher.studentsAdmin() : Student.home())));
  on('/settings', guard(() => Teacher.settings()));
  on('/c/:id', guard((id) => Teacher.stream(id)));
  on('/c/:id/a/:aid', guard((id, aid) => Teacher.grading(id, aid)));
  on('/c/:id/a/:aid/s/:sid', guard((id, aid, sid) => Teacher.gradeOne(id, aid, sid)));
  on('/c/:id/:tab', guard((id, tab) => {
    const T = {
      stream: Teacher.stream, syllabus: Teacher.syllabus, assessments: isT() ? Teacher.assessments : Student.assessments,
      gradebook: isT() ? Gradebook.gradebook : Student.grades, grades: Student.grades, attendance: Meetings.attendance,
      journals: isT() ? Meetings.journals : Teacher.stream, students: isT() ? Teacher.roster : Teacher.stream, 360: isT() ? C360.c360 : Teacher.stream,
    };
    (T[tab] || Teacher.stream)(id);
    window.scrollTo(0, 0);
  }));

  render();
})();
