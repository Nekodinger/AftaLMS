"""Email sign-up, owner/admin approval, class code join, show-password, Ctrl+K search."""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
def watch(p, who):
    p.on('console', lambda m: m.type == 'error' and errors.append(f'{who}: {m.text}'))
    p.on('pageerror', lambda e: errors.append(f'{who} pageerror: {e}'))

def register(p, name, email, pw, role='student', cls=''):
    p.goto(BASE + '/#/login'); p.wait_for_selector('#af')
    p.click('[data-mode="register"]')
    p.fill('#rn', name); p.fill('#re', email); p.fill('#rp', pw); p.fill('#rp2', pw)
    p.check(f'[name=rr][value={role}]')
    if role == 'student' and cls: p.fill('#rc', cls)
    p.click('#go')

with sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); watch(o, 'owner')
    o.goto(BASE + '/#/login'); o.wait_for_selector('#af')
    check(o.locator('text=script.google.com').count() == 0 and o.locator('#api').count() == 0, 'no Apps Script URL on the login page')
    o.fill('#p', 'rahasia'); check(o.get_attribute('#p', 'type') == 'password', 'password hidden by default')
    o.click('[data-eye="p"]'); check(o.get_attribute('#p', 'type') == 'text', 'eye button shows the password')
    o.click('[data-eye="p"]'); check(o.get_attribute('#p', 'type') == 'password', 'eye button hides it again')
    o.screenshot(path='shots/v2_login.png')
    register(o, 'Muhammad Afta Jadid', 'afta.jadid18@gmail.com', 'owner123', role='student')
    o.wait_for_selector('.hero')
    check(o.locator('.menubar >> text=Admin').count() == 1, 'owner email becomes admin + teacher even if "student" was picked')
    o.click('#new'); o.fill('#f-sub', 'Informatika'); o.fill('#f-cls', '7 A'); o.fill('#f-grade', '7'); o.click('#f-save'); o.wait_for_selector('.mback', state='detached')
    o.screenshot(path='shots/v2_dash.png', full_page=True)
    cid = o.evaluate("App.S.data.courses.find(c => c.classes === '7 A').id")
    code = o.evaluate("App.S.data.courses.find(c => c.classes === '7 A').code")
    check(len(code) == 6, 'new course has a class code')

    # teacher sign-up waits for approval
    t = b.new_context().new_page(); watch(t, 'teacher')
    register(t, 'Bu Sari', 'sari@school.id', 'guru1234', role='teacher')
    t.wait_for_selector('text=menunggu persetujuan')
    t.click('#bk'); t.fill('#u', 'sari@school.id'); t.fill('#p', 'guru1234'); t.click('#go')
    t.wait_for_selector('.toast.err'); check('persetujuan' in t.inner_text('.toast.err'), 'pending teacher cannot sign in')

    # owner approves from Admin page
    o.evaluate('App.load()'); o.goto(BASE + '/#/admin'); o.wait_for_selector('[data-ok]')
    o.screenshot(path='shots/v2_admin.png', full_page=True)
    o.click('[data-ok]'); o.wait_for_timeout(800)
    check(o.locator('[data-ok]').count() == 0, 'approved teacher leaves the pending list')
    t.fill('#p', 'guru1234'); t.click('#go'); t.wait_for_selector('.hero')
    check(t.locator('.menubar >> text=Admin').count() == 0, 'approved teacher is not admin')

    # student registers, joins with code, sees the course
    s = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); watch(s, 'student')
    register(s, 'Rafa Pratama', 'rafa@mail.com', 'siswa123', cls='7 A')
    s.wait_for_selector('#jc')
    s.fill('#jc', code.lower()); s.click('#jb'); s.wait_for_selector('.cbanner')
    check(cid in s.url, 'student joined with class code')
    s.screenshot(path='shots/v2_student_course.png', full_page=True)

    # owner: course header + Ctrl+K palette
    o.evaluate('App.load()'); o.goto(f'{BASE}/#/c/{cid}/students'); o.wait_for_selector('.cbanner')
    check(o.locator('tbody >> text=Rafa Pratama').count() == 1, 'joined student appears in roster')
    o.screenshot(path='shots/v2_course.png', full_page=True)
    o.keyboard.press('Control+k'); o.wait_for_selector('.pal input')
    o.keyboard.type('7 a gradebook'); o.wait_for_timeout(200); o.keyboard.press('Enter'); o.wait_for_timeout(500)
    check(o.url.endswith(f'/c/{cid}/gradebook'), 'Ctrl+K search opens the gradebook')
    # forgot password page renders
    f = b.new_context().new_page(); watch(f, 'forgot')
    f.goto(BASE + '/#/login'); f.click('[data-mode="forgot"]'); f.fill('#fe', 'rafa@mail.com'); f.click('#go'); f.wait_for_selector('#fc')
    check(f.is_visible('#fc'), 'forgot password asks for the emailed code')
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
