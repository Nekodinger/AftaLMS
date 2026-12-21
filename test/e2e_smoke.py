"""Visit every page as teacher and student, record console errors and save screenshots."""
import json, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
demo = json.load(open('test/.demo.json'))
errors = []

def watch(page, who):
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{who} console: {m.text}'))
    page.on('pageerror', lambda e: errors.append(f'{who} pageerror: {e}'))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1366, 'height': 900})
    watch(pg, 'teacher')
    pg.goto(BASE + '/#/login')
    pg.fill('#u', 'guru'); pg.fill('#p', 'ganti-password-ini'); pg.click('#go')
    pg.wait_for_selector('.ccard')
    pg.screenshot(path='shots/t_home.png', full_page=True)
    cid = pg.eval_on_selector('.ccard', 'a => a.getAttribute("href").split("/")[2]')
    for tab in ['stream', 'syllabus', 'assessments', 'gradebook', 'attendance', 'journals', 'students', '360']:
        pg.goto(f'{BASE}/#/c/{cid}/{tab}'); pg.wait_for_timeout(400)
        pg.screenshot(path=f'shots/t_{tab}.png', full_page=True)
    # grading page of first assessment
    pg.goto(f'{BASE}/#/c/{cid}/assessments'); pg.wait_for_timeout(300)
    pg.click('.card a >> nth=0'); pg.wait_for_timeout(400)
    pg.screenshot(path='shots/t_grading.png', full_page=True)
    pg.click('.work >> nth=0'); pg.wait_for_timeout(600)
    pg.screenshot(path='shots/t_gradeone.png', full_page=True)
    pg.goto(BASE + '/#/students'); pg.wait_for_timeout(300); pg.screenshot(path='shots/t_students.png', full_page=True)
    pg.goto(BASE + '/#/settings'); pg.wait_for_timeout(300); pg.screenshot(path='shots/t_settings.png')

    st = b.new_page(viewport={'width': 390, 'height': 844})
    watch(st, 'student')
    cr = demo['credentials'][0]
    st.goto(BASE + '/#/login'); st.fill('#u', cr['username']); st.fill('#p', cr['pin']); st.click('#go')
    st.wait_for_selector('h1')
    st.wait_for_timeout(400)
    st.screenshot(path='shots/s_home.png', full_page=True)
    for tab in ['stream', 'syllabus', 'assessments', 'grades', 'attendance']:
        st.goto(f'{BASE}/#/c/{cid}/{tab}'); st.wait_for_timeout(300)
        st.screenshot(path=f'shots/s_{tab}.png', full_page=True)
    b.close()

print('\n'.join(errors) or 'no console errors')
