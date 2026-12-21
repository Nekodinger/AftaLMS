"""Kelas dropdown, timetable, today's lessons on the dashboard, academic calendar template."""
import sys, datetime
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_context(viewport={'width': 1366, 'height': 900}).new_page()
    o.on('console', lambda m: m.type == 'error' and errors.append(m.text)); o.on('pageerror', lambda e: errors.append(str(e)))
    o.goto(BASE + '/#/login'); o.wait_for_selector('#af'); o.click('[data-mode="register"]')
    o.fill('#rn', 'Muhammad Afta Jadid'); o.fill('#re', 'afta.jadid18@gmail.com'); o.fill('#rp', 'owner123'); o.fill('#rp2', 'owner123'); o.click('#go')
    o.wait_for_selector('.hero')
    for cls in ['7 A', '8 B']:
        o.click('#new'); o.fill('#f-sub', 'Informatika'); o.fill('#f-cls', cls); o.fill('#f-grade', cls[0]); o.click('#f-save'); o.wait_for_selector('.mback', state='detached')
    check(o.locator('.menubar a:has-text("7 A")').count() == 0, 'courses no longer listed one by one in the header')
    o.click('#m-courses'); o.wait_for_selector('.cdrop')
    check(o.locator('.cdrop a:has-text("7 A")').count() == 1 and o.locator('.cdrop a:has-text("8 B")').count() == 1, 'Kelas dropdown lists the courses taught')
    o.screenshot(path='shots/v3_dropdown.png')
    o.click('.cdrop a:has-text("Lihat semua")'); o.wait_for_url('**/#/courses'); o.wait_for_selector('.hero h1:has-text("ajar")')
    check('ajar' in o.inner_text('.hero h1'), 'all-courses page opens')

    # timetable: add a slot for today
    day = datetime.date.today().isoweekday()
    o.goto(BASE + '/#/timetable'); o.click('#add'); o.wait_for_selector('#s-c')
    if min(day, 6) != 1: o.click(f'[data-d="{min(day, 6)}"]'); o.click('[data-d="1"]')
    o.fill('.tp', '1-2'); o.fill('.ts', '07:30'); o.fill('.te', '08:50'); o.fill('#s-r', 'Lab Komputer')
    o.click('#s-ok'); o.wait_for_selector('.mback', state='detached')
    o.click('#add'); o.select_option('#s-c', index=1); o.click('[data-d="1"]'); o.click('[data-d="3"]'); o.fill('.tp', '3-4'); o.fill('.ts', '09:00'); o.fill('.te', '10:20'); o.click('#s-ok'); o.wait_for_selector('.mback', state='detached')
    check(o.locator('[data-sl]').count() == 2, 'two slots shown in the weekly grid')
    o.screenshot(path='shots/v3_timetable.png', full_page=True)
    o.goto(BASE + '/#/'); o.wait_for_selector('.hero')
    if day <= 6:
        check(o.locator('text=Lab Komputer').count() == 1, "today's lesson appears on the dashboard")
        o.click('[data-at]'); o.wait_for_selector('#m-per')
        check(o.input_value('#m-per') == '1-2' and o.input_value('#m-date') == datetime.date.today().isoformat(), 'Register button opens the lesson with period and date filled')
        o.fill('#m-j', 'Pengenalan'); o.click('#m-save'); o.wait_for_selector('.mback', state='detached')
        check(o.locator('[data-jr]:has-text("✓")').count() == 1, 'dashboard ticks the journal once written')

    # calendar template
    o.goto(BASE + '/#/calendar'); o.click('#seed'); o.wait_for_selector('text=(contoh)')
    check(o.locator('[data-ev]').count() == 13, 'template fills 13 sample events')
    o.click('#add'); o.fill('#e-t', 'Rapat kerja guru'); o.fill('#e-s', (datetime.date.today() + datetime.timedelta(days=3)).isoformat()); o.click('#e-ok'); o.wait_for_selector('.mback', state='detached')
    o.screenshot(path='shots/v3_calendar.png', full_page=True)
    o.goto(BASE + '/#/'); o.wait_for_selector('.hero')
    check(o.locator('text=Rapat kerja guru').count() == 1, 'upcoming event shows in the dashboard agenda')
    o.screenshot(path='shots/v3_dash.png', full_page=True)
    o.goto(BASE + '/#/calendar'); o.click('#untpl'); o.click('.modal #ok'); o.wait_for_timeout(600)
    check(o.locator('[data-ev]').count() == 1, 'samples removed, own event kept')
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
