"""Phone layout: every teacher page fits 390 px in both languages; bottom nav; attendance dropdown language."""
from playwright.sync_api import sync_playwright
ok, errors = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page()
    m.on('pageerror', lambda e: errors.append(str(e)))
    m.goto('http://localhost:3100/#/login'); m.wait_for_selector('#af'); m.fill('#u', 'guru'); m.fill('#p', 'ganti-password-ini'); m.click('#go'); m.wait_for_selector('.bnav')
    check(m.locator('.menubar').is_hidden() and m.locator('.bnav a').count() == 4, 'bottom navigation replaces the top menu on phones')
    cid = m.evaluate("App.S.data.courses[0].id"); aid = m.evaluate("App.S.data.assessments[0].id")
    bad = []
    for lang in ['id', 'en']:
        m.evaluate(f"App.setLang('{lang}')")
        for r in ['/', '/courses', '/timetable', '/calendar', '/academics', '/reports', '/diploma', '/clubs', '/cards', '/chat', '/settings', '/lesson-plans'] + [f'/c/{cid}/{t}' for t in ['stream', 'syllabus', 'assessments', 'gradebook', 'attendance', 'journals', 'students', '360']] + [f'/c/{cid}/a/{aid}']:
            m.goto('http://localhost:3100/#' + r); m.wait_for_timeout(300)
            if m.evaluate('innerWidth') > 391: bad.append((lang, r))
    check(not bad, f'all pages fit 390 px {bad}')
    m.click('#bmore'); m.wait_for_selector('.sheetgrid'); check(m.locator('.sheetgrid a').count() >= 6, '"More" sheet lists the other menus'); m.keyboard.press('Escape')
    m.goto(f'http://localhost:3100/#/c/{cid}/attendance'); m.click('#nm'); m.wait_for_selector('.stsel')
    opts = m.locator('.stsel').first.locator('option').all_inner_texts()
    check(opts[1:] == ['Present (P)', 'Late (L)', 'Sick (S)', 'Excused (E)', 'Absent (A)'], f'English attendance options {opts}')
    m.locator('.stsel').first.select_option('A'); check('st-A' in m.locator('.stsel').first.get_attribute('class'), 'status colour follows the choice')
    m.keyboard.press('Escape'); m.evaluate("App.setLang('id')"); m.goto(f'http://localhost:3100/#/c/{cid}/stream'); m.goto(f'http://localhost:3100/#/c/{cid}/attendance'); m.click('#nm'); m.wait_for_selector('.stsel')
    check(m.locator('.stsel').first.locator('option').all_inner_texts()[1:] == ['Hadir (H)', 'Terlambat (T)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)'], 'Indonesian attendance options')
    m.keyboard.press('Escape'); m.goto('http://localhost:3100/#/settings'); m.wait_for_selector('.swatches'); m.click('.swatch[data-theme="teal"]')
    check(m.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--pri').trim()") == '#0ea5a4', 'theme switch changes the main colour')
    m.reload(); m.wait_for_selector('.swatches'); check(m.evaluate("document.documentElement.dataset.theme") == 'teal', 'theme kept after reload')
    b.close()
print('\n'.join('OK  ' + x for x in ok)); print('\n'.join(errors) or 'no console errors')
