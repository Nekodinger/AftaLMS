"""End-to-end flows through the real UI against the mock Apps Script backend."""
import json, sys
from playwright.sync_api import sync_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
demo = json.load(open('test/.demo.json'))
errors = []
ANSWERS = []
ok = []

def check(cond, msg):
    if not cond: raise AssertionError(msg)
    ok.append(msg)

def watch(page, who):
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{who}: {m.text}'))
    page.on('pageerror', lambda e: errors.append(f'{who} pageerror: {e}'))
    page.on('dialog', lambda d: d.accept(ANSWERS.pop(0) if (d.type == 'prompt' and ANSWERS) else (d.default_value if d.type == 'prompt' else None)))

def api(page, action, **kw):
    return page.evaluate('([a,k]) => App.api(a, k)', [action, kw])

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1366, 'height': 900}, permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page(); watch(pg, 'teacher')
    pg.goto(BASE + '/#/login')
    pg.fill('#u', 'guru'); pg.fill('#p', 'wrong'); pg.click('#go')
    pg.wait_for_selector('.toast.err'); check('salah' in pg.inner_text('.toast.err'), 'wrong password rejected')
    pg.fill('#p', 'ganti-password-ini'); pg.click('#go'); pg.wait_for_selector('.ccard')
    cid = pg.eval_on_selector('.ccard', 'a => a.getAttribute("href").split("/")[2]')

    # 1. create an assessment through the form, with a link resource and a group assignment
    pg.goto(f'{BASE}/#/c/{cid}/assessments'); pg.click('#na')
    pg.fill('#a-title', 'Latihan Python 1'); pg.select_option('#a-type', 'Practice'); pg.fill('#a-max', '50')
    pg.fill('#a-ins', 'Buat program halo dunia.')
    ANSWERS.extend(['https://colab.research.google.com/x', 'Colab'])
    pg.click('.addlink')
    pg.wait_for_timeout(300)
    pg.fill('#a-dl', '2030-01-01T10:00')
    pg.click('#a-save'); pg.wait_for_selector('.mback', state='detached')
    check(pg.locator('text=Latihan Python 1').count() > 0, 'assessment created from form')
    a = pg.evaluate("S => S", None) if False else pg.evaluate("App.S.data.assessments.find(a => a.title === 'Latihan Python 1')")
    check(a['max_score'] == 50 and a['type'] == 'Practice' and len(a['resources']) == 1, 'assessment fields saved')

    # 2. gradebook: type, paste a block, persistence after reload
    pg.goto(f'{BASE}/#/c/{cid}/gradebook'); pg.wait_for_selector('.gb')
    col = pg.evaluate(f"[...document.querySelectorAll('.gb th[data-col]')].findIndex(th => th.dataset.col === '{a['id']}')")
    check(pg.locator(f'.gb th[data-col="{a["id"]}"].gt4').count() == 1 and pg.locator('.gb tr.grp th.gh').count() >= 1, 'gradebook columns grouped and coloured by category')
    first = pg.locator(f'.gb input[data-r="0"][data-k="{col}"]')
    first.click(); first.fill('45'); pg.keyboard.press('Enter')
    second = pg.locator(f'.gb input[data-r="1"][data-k="{col}"]')
    second.focus()
    pg.evaluate("""([r,k]) => { const el = document.querySelector(`.gb input[data-r="${r}"][data-k="${k}"]`);
      const dt = new DataTransfer(); dt.setData('text/plain', '40\\n38,5\\nabc\\n30\\n');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }""", [1, col])
    pg.wait_for_timeout(1500)
    pg.wait_for_function("document.querySelector('#gbs').textContent.includes('Tersimpan')", timeout=5000)
    pg.reload(); pg.wait_for_selector('.gb')
    vals = [pg.locator(f'.gb input[data-r="{r}"][data-k="{col}"]').input_value() for r in range(5)]
    check(vals == ['45', '40', '38.5', '', '30'], f'gradebook typing + paste persisted {vals}')
    check('unpub' in pg.locator(f'.gb input[data-r="0"][data-k="{col}"]').get_attribute('class'), 'new marks start unpublished')
    pred_before = pg.inner_text('[data-pred]')
    # weights already set in seed: prediction present
    check(pred_before.strip() not in ('', '–'), 'report prediction shown with weights')

    # 3. student does not see unpublished mark; teacher publishes column; student sees it
    student = demo['credentials'][0]
    sp = ctx.browser.new_context(viewport={'width': 390, 'height': 844}).new_page(); watch(sp, 'student')
    sp.goto(BASE + '/#/login'); sp.fill('#u', student['username']); sp.fill('#p', student['pin']); sp.click('#go'); sp.wait_for_selector('h1')
    aid = a['id']
    sd = sp.evaluate("App.S.data")
    check(not any(s['assessment_id'] == aid for s in sd['scores']), 'unpublished mark hidden from student')
    pg.click(f'th[data-col="{aid}"]'); pg.click('.gbmenu [data-m="pub"]'); pg.wait_for_timeout(800)
    sp.evaluate("App.load()"); sp.wait_for_timeout(500)
    sd = sp.evaluate("App.S.data")
    check(any(s['assessment_id'] == aid and s['score'] == 45 for s in sd['scores']), 'published mark visible to student')

    # 4. student hands in with a link + file + text, comments
    sp.goto(f'{BASE}/#/c/{cid}/a/{aid}'); sp.wait_for_selector('h2')
    # already graded -> no hand-in form; use another open assessment instead
    open_a = sp.evaluate("App.S.data.assessments.find(a => a.title.startsWith('Proyek Mini')).id")
    sp.goto(f'{BASE}/#/c/{cid}/a/{open_a}'); sp.wait_for_selector('#go')
    sp.fill('.lnk', 'docs.google.com/document/d/abc')
    sp.set_input_files('#files', files=[{'name': 'laporan.txt', 'mimeType': 'text/plain', 'buffer': b'laporan robot'}])
    sp.fill('#txt', 'Sudah saya kerjakan bersama kelompok.')
    sp.click('#go'); sp.wait_for_selector('#uns')
    check(sp.locator('text=laporan.txt').count() == 1, 'student hand-in with file shown')
    sp.fill('.ctext', 'Pak, mohon dicek.'); sp.click('.csend'); sp.wait_for_selector('.thread .c')
    check('mohon dicek' in sp.inner_text('.thread'), 'student comment posted')
    sp.screenshot(path='shots/s_handin.png', full_page=True)

    # 5. teacher grades that student on the grade-one page, replies, next student
    pg.evaluate("App.load()"); pg.wait_for_timeout(300)
    sid = student['id']
    pg.goto(f'{BASE}/#/c/{cid}/a/{open_a}/s/{sid}'); pg.wait_for_selector('#sc')
    check(pg.locator('text=laporan.txt').count() == 1, 'teacher sees the uploaded file')
    pg.wait_for_selector('.thread .c')
    check('mohon dicek' in pg.inner_text('.thread'), 'teacher sees the comment')
    pg.fill('.ctext', 'Sudah bagus, tambahkan foto.'); pg.click('.csend'); pg.wait_for_timeout(600)
    pg.fill('#sc', '92'); pg.check('#pb'); pg.click('#ss'); pg.wait_for_timeout(800)
    check(f'/s/{sid}' not in pg.url, 'moved on to next student after saving')
    sc = pg.evaluate(f"App.S.data.score['{open_a}|{sid}']")
    check(sc['score'] == 92 and sc['published'] is True, 'grade-one saved and published')

    # 6. new lesson: attendance + journal, then attendance matrix and 360 update
    pg.goto(f'{BASE}/#/c/{cid}/attendance'); pg.click('#nm'); pg.wait_for_selector('#m-date')
    pg.fill('#m-date', '2026-12-21'); pg.fill('#m-per', '5-6'); pg.fill('#m-topic', 'Python dasar'); pg.fill('#m-j', 'Siswa mencoba print().')
    pg.locator('.stsel').nth(1).select_option('A')
    pg.locator('.stsel').nth(2).select_option('S')
    pg.fill('.m-note >> nth=2', 'surat dokter')
    pg.click('#m-save'); pg.wait_for_selector('.mback', state='detached')
    check(pg.locator('th:has-text("21 Des")').count() == 1, 'new lesson column in attendance matrix')
    m = pg.evaluate("App.S.data.meetings.find(m => m.topic === 'Python dasar')")
    check(m['date'] == '2026-12-21', 'lesson date kept as text')
    pg.goto(f'{BASE}/#/c/{cid}/journals'); check(pg.locator('text=Siswa mencoba print().').count() == 1, 'journal listed')
    pg.goto(f'{BASE}/#/c/{cid}/360'); pg.wait_for_selector('tr[data-s]')
    pg.click('tr[data-s] >> nth=0'); pg.wait_for_selector('.drawer'); check(pg.locator('.drawer h2').count() == 1, '360 student insight opens')
    pg.click('.drawer #x')

    # 7. only admins create courses; import students into an assigned course
    pg.goto(BASE + '/#/'); pg.wait_for_selector('.hero')
    check(pg.locator('#new').count() == 0 and pg.locator('#qa1').count() == 0, 'non-admin teacher has no "new course" button')
    c2 = pg.evaluate("App.S.data.courses.find(c => c.classes === '10 B').id")
    pg.goto(f'{BASE}/#/c/{c2}/students'); pg.wait_for_selector('tbody tr'); before = pg.locator('tbody tr').count()
    pg.click('#ad'); pg.wait_for_selector('.mlist'); pg.click('#im')
    pg.fill('#imp', 'Nama\tNIS\tKelas\nRina Wulandari\t2028001\t11 A\nSatria Wibowo\t2028002\t11 A')
    pg.click('#go'); pg.wait_for_selector('text=Akun siswa')
    creds = pg.locator('.modal tbody tr').count()
    check(creds == 2, 'import shows 2 new credentials')
    pin = pg.inner_text('.modal tbody tr >> nth=0 >> td >> nth=3')
    pg.click('.modal .foot .pri')
    pg.wait_for_timeout(300); check(pg.locator('tbody tr').count() == before + 2, 'imported students enrolled')
    sp2 = ctx.browser.new_context().new_page(); watch(sp2, 'student2')
    sp2.goto(BASE + '/#/login'); sp2.fill('#u', '2028001'); sp2.fill('#p', pin); sp2.click('#go'); sp2.wait_for_selector('h1:has-text("Rina")')
    check('Rina' in sp2.inner_text('h1'), 'imported student can sign in with printed PIN')

    # 8. CSV download from gradebook
    pg.goto(f'{BASE}/#/c/{cid}/gradebook'); pg.wait_for_selector('.gb')
    with pg.expect_download() as dl: pg.click('#dl')
    path = dl.value.path(); text = open(path, encoding='utf-8-sig').read()
    check('Latihan Python 1 [Practice] /50' in text and 'Aisyah Putri' in text, 'CSV download has headers and rows')

    # 9. CSV upload changes a mark
    lines = text.splitlines(); head = lines[0].split(',')
    k = [i for i, h in enumerate(head) if h.startswith('Latihan Python 1')][0]
    row = lines[1].split(','); row[k] = '33'
    open('/tmp/up.csv', 'w', encoding='utf-8').write(lines[0] + '\n' + ','.join(row) + '\n')
    with pg.expect_file_chooser() as fc: pg.click('#ul')
    fc.value.set_files('/tmp/up.csv'); pg.wait_for_timeout(1200)
    check(pg.locator(f'.gb input[data-r="0"][data-k="{col}"]').input_value() == '33', 'CSV upload updated a mark')

    pg.screenshot(path='shots/t_gradebook_after.png', full_page=True)
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
