/* Shared calculations: marks, missing work, attendance, Course 360 status. */
(function () {
  const { S } = App;
  const D = () => S.data;

  const byName = (a, b) => String(a.name).localeCompare(String(b.name));
  const aDate = (a) => a.published_at || a.created_at || '';

  function courseStudents(cid) {
    const ids = new Set((D().enrollments || []).filter((e) => e.course_id === cid).map((e) => e.student_id));
    return (D().students || []).filter((s) => ids.has(s.id)).sort(byName);
  }
  function courseAssessments(cid) {
    return (D().assessments || []).filter((a) => a.course_id === cid).sort((x, y) => aDate(x).localeCompare(aDate(y)));
  }
  function isAssigned(a, sid) {
    const as = a.assign || { all: true };
    if (as.all) return true;
    if ((as.students || []).includes(sid)) return true;
    return (as.groups || []).some((gid) => { const g = D().byId[gid]; return g && (g.members || []).includes(sid); });
  }
  function assignedStudents(a) { return courseStudents(a.course_id).filter((s) => isAssigned(a, s.id)); }
  function aState(a) {
    if (a.publish_mode === 'draft') return 'draft';
    if (a.publish_mode === 'schedule' && a.published_at && new Date(a.published_at) > new Date()) return 'scheduled';
    if (a.deadline_at && new Date(a.deadline_at) < new Date()) return 'closed';
    return 'open';
  }
  const pct = (score, max) => (score == null || score === '' ? null : (Number(score) / (Number(max) || 100)) * 100);
  const scoreOf = (aid, sid) => D().score[aid + '|' + sid];
  const subOf = (aid, sid) => { const s = D().sub[aid + '|' + sid]; return s && s.status !== 'unsubmitted' ? s : null; };

  // Missing: the deadline has passed, hand-in is required, nothing handed in and no mark.
  function isMissing(a, sid) {
    if (aState(a) === 'draft' || aState(a) === 'scheduled') return false;
    if (a.require_submit === false) return false;
    if (!a.deadline_at || new Date(a.deadline_at) > new Date()) return false;
    return !subOf(a.id, sid) && !scoreOf(a.id, sid);
  }

  // Course mark: weighted average of category averages when weights are set, else the plain average (0-100).
  function courseMark(c, sid, onlyPublished) {
    const list = courseAssessments(c.id).filter((a) => isAssigned(a, sid));
    const cat = {};
    let sum = 0, n = 0;
    list.forEach((a) => {
      const s = scoreOf(a.id, sid);
      if (!s || (onlyPublished && s.published !== true)) return;
      const p = pct(s.score, a.max_score);
      if (p == null || isNaN(p)) return;
      sum += p; n++;
      (cat[a.type] = cat[a.type] || []).push(p);
    });
    if (!n) return null;
    const w = c.weights || {};
    const wsum = Object.keys(cat).reduce((m, k) => m + (Number(w[k]) || 0), 0);
    if (wsum > 0) {
      let tot = 0;
      Object.keys(cat).forEach((k) => { const ww = Number(w[k]) || 0; if (!ww) return; const avg = cat[k].reduce((a, b) => a + b, 0) / cat[k].length; tot += avg * ww; });
      return tot / wsum;
    }
    return sum / n;
  }
  const hasWeights = (c) => Object.values(c.weights || {}).some((v) => Number(v) > 0);

  function attendanceOf(cid, sid) {
    const ms = (D().meetings || []).filter((m) => m.course_id === cid);
    let rec = 0, missed = 0, late = 0;
    const counts = { H: 0, T: 0, S: 0, I: 0, A: 0 };
    ms.forEach((m) => {
      const a = D().att[m.id + '|' + sid];
      if (!a) return;
      rec++; counts[a.status] = (counts[a.status] || 0) + 1;
      if (a.status === 'S' || a.status === 'I' || a.status === 'A') missed++;
      if (a.status === 'T') late++;
    });
    return { rec, missed, late, counts, missedPct: rec ? (missed / rec) * 100 : null, presentPct: rec ? ((rec - missed) / rec) * 100 : null };
  }

  // Course 360 status for one student, following EduNav's bands.
  function studentStatus(c, sid) {
    const att = attendanceOf(c.id, sid);
    const mark = courseMark(c, sid);
    const list = courseAssessments(c.id).filter((a) => isAssigned(a, sid) && a.require_submit !== false && a.deadline_at && new Date(a.deadline_at) < new Date() && aState(a) !== 'draft');
    const miss = list.filter((a) => isMissing(a, sid));
    const missPct = list.length ? (miss.length / list.length) * 100 : null;
    const kkm = Number(c.kkm) || 75;
    const band = {
      A: att.missedPct == null ? 'grey' : att.missedPct >= 10 ? 'bad' : att.missedPct >= 5 ? 'warn' : 'ok',
      C: mark == null ? 'grey' : mark < kkm ? 'bad' : mark <= kkm + 5 ? 'warn' : 'ok',
      E: missPct == null ? 'grey' : missPct > 25 ? 'bad' : missPct >= 10 ? 'warn' : 'ok',
    };
    const vals = Object.values(band);
    const status = vals.every((v) => v === 'grey') ? 'nodata' : vals.includes('bad') ? 'risk' : vals.includes('warn') ? 'watch' : 'ok';
    return { att, mark, miss, missPct, band, status };
  }

  function assessmentStats(a) {
    const studs = assignedStudents(a);
    const kkm = Number((D().byId[a.course_id] || {}).kkm) || 75;
    let handed = 0, late = 0, marked = 0, sum = 0, below = 0, unpub = 0;
    studs.forEach((s) => {
      const sub = subOf(a.id, s.id);
      if (sub) { handed++; if (sub.late) late++; }
      const sc = scoreOf(a.id, s.id);
      if (sc) { marked++; const p = pct(sc.score, a.max_score); sum += p; if (p < kkm) below++; if (sc.published !== true) unpub++; }
    });
    return { total: studs.length, handed, late, marked, avg: marked ? sum / marked : null, below, unpub };
  }

  const fmt = (v, d) => (v == null || isNaN(v) ? '–' : Number(v).toFixed(d == null ? 1 : d).replace(/\.0+$/, ''));

  window.Calc = { courseStudents, courseAssessments, isAssigned, assignedStudents, aState, pct, scoreOf, subOf, isMissing, courseMark, hasWeights, attendanceOf, studentStatus, assessmentStats, fmt, byName };
})();
