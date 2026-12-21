"""v7: admin-only courses with assigned teachers, toggles, no class codes, multi-day timetable, aSc import."""
import sys, os
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
HERE = os.path.dirname(__file__)
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
def watch(p):
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'drive.google.com' not in m.text and errors.append(m.text)); p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('dialog', lambda d: d.accept())
def close_modal(p): p.wait_for_selector('.mback', state='detached')
def register(p, name, email, pw, role=None, cls=None):
    p.goto(BASE + '/#/login'); p.wait_for_selector('#af'); p.click('[data-mode="register"]')
    p.fill('#rn', name); p.fill('#re', email); p.fill('#rp', pw); p.fill('#rp2', pw)
    if role: p.check(f'[name=rr][value={role}]')
    if cls: p.fill('#rc', cls)
    p.click('#go')
os.makedirs('shots', exist_ok=True)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); watch(o)
    register(o, 'Muhammad Afta Jadid', 'afta.jadid18@gmail.com', 'owner123'); o.wait_for_selector('.hero')
    # a teacher to assign + students with classes
    t = b.new_context(viewport={'width': 1280, 'height': 860}).new_page(); watch(t)
    register(t, 'Bu Sari', 'sari@school.id', 'guru1234', role='teacher'); t.wait_for_selector('text=menunggu persetujuan')
    o.evaluate('App.load()'); o.goto(BASE + '/#/admin'); o.wait_for_selector('[data-ok]'); o.click('[data-ok]'); o.wait_for_timeout(800)
    o.goto(BASE + '/#/students'); o.wait_for_selector('#add')
    for nm, cl in [('Andi 8B', '8 B'), ('Bela 8B', '8 B'), ('Caca 7A', '7 A')]:
        o.click('#add'); o.fill('#s-name', nm); o.fill('#s-cls', cl); o.click('#s-save'); o.wait_for_selector('.modal:has-text("PIN")'); o.click('.modal [data-close]'); close_modal(o)
    o.evaluate('App.load()')

    # admin creates a course for Bu Sari, whole class enrolled
    o.goto(BASE + '/#/admin/courses'); o.wait_for_selector('#cnew'); o.click('#cnew'); o.wait_for_selector('#f-tch')
    o.fill('#f-sub', 'Fisika'); o.fill('#f-cls', '8 B'); o.fill('#f-grade', '8')
    o.select_option('#f-tch', label='Bu Sari')
    check(o.locator('#f-enr').is_checked(), '"add whole class" switch on by default')
    o.screenshot(path='shots/v7_course_form.png'); o.click('#f-save'); close_modal(o)
    o.wait_for_selector('tr:has-text("Fisika")')
    row = o.locator('tr:has-text("Fisika")')
    check('Bu Sari' in row.inner_text() and row.locator('td').nth(3).inner_text().strip() == '2', 'course assigned to Bu Sari with both 8 B students')
    # members toggles
    row.locator('[data-mem]').click(); o.wait_for_selector('.mlist')
    check(o.locator('.mrow:has-text("Andi 8B") input').is_checked() and not o.locator('.mrow:has-text("Caca 7A") input').is_checked(), 'member switches reflect enrolment')
    o.locator('.mrow:has-text("Caca 7A") .sw').click(); o.wait_for_selector('.mrow:has-text("Caca 7A") .sw:not(.wait) input:checked')
    check(o.inner_text('#mc') == '3', 'switching a student on adds them (count 3)')
    o.locator('.mg[data-g="8 B"] [data-all]').evaluate('x => x.click()'); o.wait_for_timeout(1200)
    check(o.inner_text('#mc') == '1', 'class-level switch removes the whole 8 B group')
    o.locator('.mg[data-g="8 B"] [data-all]').evaluate('x => x.click()'); o.wait_for_timeout(1200)
    o.screenshot(path='shots/v7_members.png'); o.click('.modal .foot [data-close]'); o.wait_for_timeout(1200)
    # archive toggle
    o.wait_for_selector('tr:has-text("Fisika") [data-ar]')
    o.locator('tr:has-text("Fisika") .sw').first.click(); o.wait_for_timeout(1000)
    o.select_option('#cf', 'arch'); o.wait_for_timeout(500)
    check(o.locator('tr:has-text("Fisika")').count() == 1, 'switching "Active" off archives the course')
    o.locator('tr:has-text("Fisika") .sw').first.click(); o.wait_for_timeout(1000)
    o.screenshot(path='shots/v7_admin_courses.png', full_page=True)
    # account toggles
    o.goto(BASE + '/#/admin'); o.wait_for_selector('[data-adm]')
    check(o.locator('tr:has-text("Bu Sari") [data-adm]').count() == 1 and o.locator('tr:has-text("Bu Sari") [data-act]').is_checked(), 'accounts list has active/admin switches')

    # teacher: sees assigned course, cannot create, no class code
    t.click('#bk'); t.wait_for_selector('#u')
    t.fill('#u', 'sari@school.id'); t.fill('#p', 'guru1234'); t.click('#go'); t.wait_for_selector('.hero')
    check(t.locator('.ccard:has-text("Fisika")').count() == 1, 'assigned teacher sees the course')
    check(t.locator('#new').count() == 0 and t.locator('#qa1').count() == 0, 'teacher has no "new course"')
    t.click('.ccard:has-text("Fisika")'); t.wait_for_selector('.cbanner')
    check(t.locator('#ccode, #mkcode, .codebox').count() == 0, 'no class code in the course header')

    # timetable: one lesson on Mon + Wed with different times
    t.goto(BASE + '/#/timetable'); t.click('#add'); t.wait_for_selector('#s-c')
    t.click('[data-d="3"]')
    t.locator('#s-same').evaluate('x => { if (x.checked) x.click(); }')
    t.wait_for_selector('[data-tr="1"]')
    t.fill('[data-tr="1"] .tp', '1-2'); t.fill('[data-tr="1"] .ts', '07:30'); t.fill('[data-tr="1"] .te', '08:50')
    t.fill('[data-tr="3"] .tp', '5'); t.fill('[data-tr="3"] .ts', '10:40'); t.fill('[data-tr="3"] .te', '11:20'); t.fill('#s-r', 'Lab IPA')
    t.screenshot(path='shots/v7_slot_form.png'); t.click('#s-ok'); close_modal(t)
    check(t.locator('.tcol >> nth=0').locator('.tslot').count() == 1 and '07:30' in t.inner_text('.tcol >> nth=0'), 'Monday 07:30')
    check('10:40' in t.inner_text('.tcol >> nth=2'), 'Wednesday 10:40 (different time)')
    check(t.locator('.trep').count() == 2, 'both days marked as a repeating lesson')
    # edit: add Friday, then delete all days
    t.click('.tslot >> nth=0'); t.wait_for_selector('#s-x')
    check(t.locator('.dchip.on').count() == 2, 'editing shows both days')
    t.click('[data-d="5"]'); t.fill('[data-tr="5"] .ts', '13:00'); t.fill('[data-tr="5"] .te', '13:40'); t.click('#s-ok'); close_modal(t)
    check(t.locator('.tslot').count() == 3, 'third day added to the same lesson')
    t.click('.tslot >> nth=0'); t.wait_for_selector('#s-x'); t.click('#s-x'); t.click('.modal #ok'); t.wait_for_timeout(1500)
    check(t.locator('.tslot').count() == 0, 'deleting removes the lesson on every day')

    # admin imports the aSc XML for the whole school
    o.goto(BASE + '/#/timetable'); o.wait_for_selector('[data-mode]'); o.click('[data-mode="school"]'); o.wait_for_selector('#imp')
    o.click('#imp'); o.wait_for_selector('#i-f', state='attached'); o.set_input_files('#i-f', os.path.join(HERE, 'asc_sample.xml'))
    o.wait_for_selector('[data-k]')
    check(o.locator('[data-k="1"] option:checked').inner_text().startswith('Fisika'), 'aSc Fisika 8 B matched to the existing course')
    check(o.locator('[data-k="0"]').input_value() == 'new', 'unmatched Informatika 7 A offered as a new course')
    check(o.locator('[data-t="0"] option:checked').inner_text() == 'Muhammad Afta Jadid', 'teacher matched by name')
    o.screenshot(path='shots/v7_import.png'); o.click('#i-ok'); close_modal(o)
    o.wait_for_selector('.tslot')
    check(o.locator('.tslot').count() == 4, 'four imported slots in the school timetable (merged double periods)')
    check(o.locator('.tslot:has-text("07:30–08:50")').count() == 1 and o.locator('.tslot:has-text("09:45–11:20")').count() == 1, 'consecutive periods merged with bell times from aSc')
    o.select_option('#ttf', label='8 B'); o.wait_for_timeout(300)
    check(o.locator('.tslot').count() == 2, 'filter by class')
    o.screenshot(path='shots/v7_school_timetable.png', full_page=True)
    o.click('[data-mode="mine"]'); o.wait_for_timeout(300)
    check(o.locator('.tslot').count() == 2 and o.locator('.tslot:has-text("Informatika")').count() == 2, 'my timetable shows only my lessons')
    t.evaluate('App.load().then(() => App.render())'); t.wait_for_timeout(800); t.goto(BASE + '/#/timetable'); t.wait_for_selector('.tslot')
    check(t.locator('.tslot').count() == 2, 'Bu Sari sees her imported Fisika lessons')

    # student: no join-by-code box
    s = b.new_context(viewport={'width': 390, 'height': 820}).new_page(); watch(s)
    register(s, 'Dodi', 'dodi@mail.com', 'siswa123', cls='9 C'); s.wait_for_selector('.hero')
    check(s.locator('#jc').count() == 0 and 'Admin sekolah akan memasukkanmu' in s.inner_text('#main'), 'student without classes sees the admin note, no code box')
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
