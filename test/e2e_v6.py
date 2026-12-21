"""v6: dashboard timeline with attendance, card quick actions, admin courses/students/school, photos."""
import sys, json, os, datetime
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
DEMO = json.load(open(os.path.join(os.path.dirname(__file__), '.demo.json')))
S1 = DEMO['credentials'][0]
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
def watch(p):
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'drive.google.com' not in m.text and errors.append(m.text)); p.on('pageerror', lambda e: errors.append(str(e)))
def close_modal(p): p.wait_for_selector('.mback', state='detached')
jpg = os.path.join(os.path.dirname(__file__), 'sample.jpg')
Image.new('RGB', (640, 480), (148, 99, 247)).save(jpg)
os.makedirs('shots', exist_ok=True)
now = datetime.datetime.now()
hm = lambda d: d.strftime('%H:%M')

with sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); watch(o)
    o.on('dialog', lambda d: d.accept())
    # owner = admin teacher
    o.goto(BASE + '/#/login'); o.wait_for_selector('#af'); o.click('[data-mode="register"]')
    o.fill('#rn', 'Muhammad Afta Jadid'); o.fill('#re', 'afta.jadid18@gmail.com'); o.fill('#rp', 'owner123'); o.fill('#rp2', 'owner123'); o.click('#go'); o.wait_for_selector('.menubar')
    # school name
    o.goto(BASE + '/#/admin/school'); o.fill('#sn', 'SIKL Kuala Lumpur'); o.click('#ss'); o.wait_for_selector('.brand .bn:has-text("SIKL Kuala Lumpur")')
    check(True, 'admin changes the school name; header updates')
    # course + students via admin students page
    o.goto(BASE + '/#/'); o.click('#new'); o.fill('#f-sub', 'Informatika'); o.fill('#f-cls', '7 A'); o.fill('#f-grade', '7'); o.click('#f-save'); close_modal(o)
    o.click('#new'); o.fill('#f-sub', 'Informatika'); o.fill('#f-cls', '7 B'); o.fill('#f-grade', '7'); o.click('#f-save'); close_modal(o)
    o.goto(BASE + '/#/students'); o.wait_for_selector('#add')
    before = o.locator('tbody tr[data-q]').count()
    o.click('#add'); o.fill('#s-name', 'Zaki Murid Baru'); o.fill('#s-cls', '7 A'); o.click('#s-save'); o.wait_for_selector('.modal:has-text("PIN")'); o.click('.modal [data-close]'); close_modal(o)
    check(o.locator('tbody tr[data-q]').count() == before + 1, 'admin adds a student')
    # enrol two students into 7 A via roster
    c7a = o.evaluate("App.S.data.courses.find(c => c.classes === '7 A').id")
    o.goto(BASE + f'/#/c/{c7a}/students'); o.click('#ad'); o.wait_for_selector('.mlist')
    for i in range(3):
        r = o.locator('.mrow').nth(i)
        if not r.locator('input').is_checked(): r.locator('.sw').click(); o.wait_for_function('(el) => !el.classList.contains("wait")', arg=r.locator('.sw').element_handle())
    o.click('.modal .foot [data-close]'); close_modal(o); o.wait_for_timeout(800)
    # photo for a student from the roster
    o.locator('[data-ph]').first.click(); o.wait_for_selector('#pf', state='attached'); o.set_input_files('#pf', jpg); o.wait_for_selector('#pok:not([disabled])'); o.click('#pok'); close_modal(o)
    check(o.locator('.avatar[data-ph] img').count() == 1, 'teacher uploads a student photo (shown in roster)')
    # own photo from settings
    o.goto(BASE + '/#/settings'); o.click('#myph'); o.set_input_files('#pf', jpg); o.wait_for_selector('#pok:not([disabled])'); o.click('#pok'); close_modal(o)
    check(o.locator('#av img').count() == 1, 'teacher sets own photo; top-bar avatar shows it')
    # timetable: one lesson now, one later
    day = min(now.isoweekday(), 7)
    o.goto(BASE + '/#/timetable'); o.wait_for_selector('#add')
    if day <= 6:
        for cls, st, en, per in [('7 A', now - datetime.timedelta(minutes=20), now + datetime.timedelta(minutes=40), '1-2'), ('7 B', now + datetime.timedelta(minutes=60), now + datetime.timedelta(minutes=120), '3-4')]:
            if st.date() != now.date() or en.date() != now.date(): continue
            o.click('#add'); o.wait_for_selector('#s-c')
            o.select_option('#s-c', label=next(x for x in o.locator('#s-c option').all_inner_texts() if cls in x))
            if day != 1: o.click(f'[data-d="{day}"]'); o.click('[data-d="1"]')
            o.fill('.tp', per); o.fill('.ts', hm(st)); o.fill('.te', hm(en)); o.fill('#s-r', 'Lab'); o.click('#s-ok'); close_modal(o)
        o.goto(BASE + '/#/'); o.wait_for_selector('.tlcard')
        n = o.locator('.tli').count()
        if n:
            check(o.locator('.cols.dash > div:first-child .tlcard').count() == 1, 'timeline sits in the main dashboard column')
            check(o.locator('.tli.now').count() == 1 and 'Belum presensi' in o.inner_text('.tli.now'), 'current lesson flagged (Sedang berlangsung) with "register not taken"')
            o.locator('.tli [data-at]').first.click(); o.wait_for_selector('#m-date')
            st = o.locator('.st')
            if st.count():
                st.nth(0).locator('[data-v="H"]').click()
                if st.count() > 1: st.nth(1).locator('[data-v="A"]').click()
            o.click('#m-save'); close_modal(o)
            o.wait_for_selector('.tla b')
            txt = o.inner_text('.tli >> nth=0')
            check('/' in txt and 'hadir' in txt, 'timeline shows present/total after the register is taken')
            o.screenshot(path='shots/v6_dashboard.png', full_page=True)
    # quick action cards
    o.goto(BASE + '/#/'); o.wait_for_selector('#qag')
    check(o.locator('#qag svg.kc').count() == 1 and o.locator('#qar svg.kc').count() == 1, 'quick actions have green and red card icons')
    o.click('#qag'); o.wait_for_selector('#g-s'); check(o.locator('#g-t button.on:has-text("hijau")').count() == 1, 'green quick action opens the green-card form'); o.click('.modal [data-close]'); close_modal(o)
    check(o.locator('.menubar a[href="#/cards"] svg.kc').count() == 1, 'Cards menu uses the card icon')
    # admin courses: archive, restore, delete
    o.goto(BASE + '/#/admin/courses'); o.wait_for_selector('[data-ar]')
    o.locator('tr:has-text("7 B") .sw').click(); o.wait_for_timeout(1200)
    o.select_option('#cf', 'arch'); o.wait_for_selector('tr:has-text("7 B")')
    check(o.locator('tr:has-text("7 B") .chip:has-text("Arsip")').count() == 1 or o.locator('tr:has-text("7 B")').count() == 1, 'course archived')
    o.screenshot(path='shots/v6_admin_courses.png', full_page=True)
    o.locator('tr:has-text("7 B") [data-del]').click(); o.click('.modal #ok'); o.wait_for_timeout(1200)
    o.select_option('#cf', 'all'); o.wait_for_timeout(500)
    check(o.locator('tr:has-text("7 B")').count() == 0 and o.locator('tr:has-text("7 A")').count() == 1, 'course deleted permanently, other course kept')
    # delete the new student
    o.goto(BASE + '/#/students'); o.fill('#q', 'Zaki'); o.wait_for_timeout(200)
    o.locator('tr:has-text("Zaki") .pick').check(); o.click('#delst'); o.click('.modal #ok'); o.wait_for_timeout(1200)
    o.fill('#q', 'Zaki'); o.wait_for_timeout(200)
    check(o.locator('tbody tr[data-q]:visible').count() == 0, 'admin deletes a student account')
    b.close()

    # student: sees school name on login, photo uploaded by teacher, timeline status
    b = pw.chromium.launch(); s = b.new_context(viewport={'width': 390, 'height': 820}, is_mobile=True).new_page(); watch(s)
    s.goto(BASE + '/#/login'); s.wait_for_selector('.brandbig .s:has-text("SIKL KUALA LUMPUR")')
    check(True, 'login page shows the school name set by admin')
    s.fill('#u', S1['username']); s.fill('#p', S1['pin']); s.click('#go'); s.wait_for_selector('.menubar')
    s.goto(BASE + '/#/settings'); s.wait_for_selector('.card')
    check(s.locator('#myph').count() == 0 and 'diunggah oleh guru' in s.inner_text('#main'), 'students cannot change their own photo')
    s.goto(BASE + '/#/'); s.wait_for_selector('.tlcard')
    s.screenshot(path='shots/v6_student_dash.png', full_page=True)
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
