"""v8: Edunav bundle import + cache-first start. Run against a server started WITHOUT --seed. Bundle path from argv[2] (real data is never committed)."""
import sys, os, json
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
BUNDLE = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/edunav/edunav-afta.json'
B = json.load(open(BUNDLE))
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
def watch(p):
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'drive.google.com' not in m.text and errors.append(m.text)); p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('dialog', lambda d: d.accept())
os.makedirs('shots', exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True).new_page(); watch(o)
    o.goto(BASE + '/#/login'); o.wait_for_selector('#af'); o.click('[data-mode="register"]')
    o.fill('#rn', 'Muhammad Afta Jadid'); o.fill('#re', 'afta.jadid18@gmail.com'); o.fill('#rp', 'owner123'); o.fill('#rp2', 'owner123'); o.click('#go'); o.wait_for_selector('.hero')
    o.goto(BASE + '/#/admin/school'); o.wait_for_selector('#bx-f', state='attached'); o.set_input_files('#bx-f', BUNDLE)
    o.wait_for_selector('#bx-go')
    check(o.locator('.stat .big').nth(1).inner_text() == str(len(B['students'])), 'summary shows the student count')
    for p, (s, e) in {1: ('07:30', '08:10'), 2: ('08:10', '08:50'), 3: ('09:05', '09:45'), 4: ('09:45', '10:25'), 5: ('10:40', '11:20'), 6: ('11:20', '12:00'), 7: ('13:00', '13:40'), 8: ('13:40', '14:20'), 9: ('14:20', '15:00')}.items():
        if o.locator(f'[data-bs="{p}"]').count(): o.fill(f'[data-bs="{p}"]', s); o.fill(f'[data-be="{p}"]', e)
    o.screenshot(path='shots/v8_import_form.png', full_page=True)
    o.click('#bx-go'); o.wait_for_selector('.bxlog .ok:has-text("Selesai")', timeout=240000)
    o.screenshot(path='shots/v8_import_done.png', full_page=True)
    check(o.locator('a[download="akun-siswa.csv"]').count() == 1, 'credentials CSV offered')
    cs = o.evaluate("App.S.data.courses.length"); st = o.evaluate("App.S.data.students.length"); ev = o.evaluate("App.S.data.calendar.length"); tt = o.evaluate("App.S.data.timetable.length")
    check(cs == len(B['courses']), f'{cs} courses (incl. club) assigned to the admin teacher')
    check(st == len(B['students']), f'{st} students')
    check(ev == len(B['calendar']), f'{ev} calendar events')
    check(tt == len(B['timetable']), f'{tt} timetable slots')
    enr = o.evaluate("App.S.data.enrollments.length")
    check(enr == sum(len(c['students']) for c in B['courses']), f'{enr} enrolments')
    # run again: nothing duplicated
    o.click('#bx-go'); o.wait_for_timeout(500); o.wait_for_selector('.bxlog .ok:has-text("Selesai")', timeout=240000)
    check(o.evaluate("App.S.data.students.length") == st and o.evaluate("App.S.data.courses.length") == cs, 'second run creates no duplicates')
    o.goto(BASE + '/#/'); o.wait_for_selector('.tlcard'); o.screenshot(path='shots/v8_dashboard.png', full_page=True)
    o.goto(BASE + '/#/timetable'); o.wait_for_selector('.tslot'); o.screenshot(path='shots/v8_timetable.png', full_page=True)
    check('07:30' in o.inner_text('.tweek'), 'bell times applied to the slots')
    o.goto(BASE + '/#/calendar'); o.wait_for_selector('.card h3'); o.screenshot(path='shots/v8_calendar.png', full_page=True)
    c1 = o.evaluate("App.S.data.courses.find(c => c.classes === '11 Oxford').id")
    o.goto(BASE + f'/#/c/{c1}/students'); o.wait_for_selector('tbody tr'); o.screenshot(path='shots/v8_roster.png', full_page=True)
    # cache-first: reload renders without the full-page loader
    o.goto(BASE + '/#/'); o.wait_for_selector('.hero')
    o.reload(); o.wait_for_selector('.hero', timeout=3000)
    check(o.locator('#app > .boot').count() == 0, 'reload opens from the device cache (no loader)')
    o.click('#av'); o.click('#lo'); o.wait_for_selector('#af')
    check(o.evaluate("localStorage.getItem('aftalms_cache_v1')") is None, 'logout clears the cached data')
    b.close()
print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
