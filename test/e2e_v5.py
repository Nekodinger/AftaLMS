"""v5: Edunav-style header, academics (lesson plans, term reports, diploma, clubs), green/red cards, chat."""
import sys, json, os
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
DEMO = json.load(open(os.path.join(os.path.dirname(__file__), '.demo.json')))
S1, S2 = DEMO['credentials'][0], DEMO['credentials'][1]
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m)
def watch(p):
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errors.append(m.text)); p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('dialog', lambda d: d.accept())
def login(p, u, pw):
    p.goto(BASE + '/#/login'); p.wait_for_selector('#af'); p.fill('#u', u); p.fill('#p', pw); p.click('#go'); p.wait_for_selector('.menubar')
def close_modal(p): p.wait_for_selector('.mback', state='detached')

os.makedirs('shots', exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    g = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); watch(g)
    login(g, 'guru', 'ganti-password-ini')
    menu = g.inner_text('.menubar')
    for w in ['Dashboard', 'Akademik', 'Chat', 'Kartu']: check(w in menu, f'menubar has {w}')
    check('Siswa' not in menu, 'Students menu hidden for non-admin teacher')
    check(g.locator('#term').count() == 1 and g.locator('#bell').count() == 1 and g.locator('a.tico[href="#/chat"]').count() == 1, 'top bar has term chip, chat icon and bell')
    g.click('#m-acad'); g.wait_for_selector('.cdrop')
    dd = g.inner_text('.cdrop')
    check(all(x in dd for x in ['Rencana Pembelajaran', 'Rapor', 'Diploma Track', 'Klub']), 'Academics dropdown has Lesson Plan, Term Report, Diploma Track, Club')
    g.screenshot(path='shots/v5_header.png')
    g.click('.cdrop a[href="#/lesson-plans"]'); g.wait_for_selector('#np')

    # lesson plan: PDF upload with date, class, topic, subtopic
    pdf = os.path.join(os.path.dirname(__file__), 'sample.pdf')
    open(pdf, 'wb').write(b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
    g.click('#np'); g.wait_for_selector('#p-t')
    g.click('#p-ok'); g.wait_for_selector('.toast.err'); check(True, 'PDF is required')
    g.fill('#p-t', 'Algoritma dan flowchart'); g.fill('#p-s', 'Simbol flowchart'); g.set_input_files('#p-f', pdf)
    g.wait_for_selector('#p-drop.on')
    g.screenshot(path='shots/v5_lessonplan_form.png')
    g.click('#p-ok'); close_modal(g)
    check(g.locator('tr:has-text("Algoritma dan flowchart"):has-text("Simbol flowchart") a:has-text("Buka")').count() == 1, 'lesson plan PDF saved and listed with topic, subtopic and open link')
    g.click('[data-p]'); g.wait_for_selector('#p-t'); g.fill('#p-s', 'Simbol dan alur'); g.click('#p-ok'); close_modal(g)
    check(g.locator('td:has-text("Simbol dan alur")').count() == 1, 'edit keeps the PDF without re-upload')

    # term reports
    g.goto(BASE + '/#/reports'); g.wait_for_selector('#rs')
    g.click('#fill'); g.click('#sug')
    check(g.locator('.r-c').first.input_value().strip() != '', 'comment suggestions filled')
    g.click('#rs'); g.wait_for_timeout(500); g.click('#rp'); g.wait_for_timeout(700)
    check('Terbit' in g.inner_text('.card') or g.locator('.chip.ok').count() >= 1, 'term report published')
    g.screenshot(path='shots/v5_reports.png', full_page=True)

    # clubs
    g.goto(BASE + '/#/clubs'); g.click('#nk'); g.fill('#k-n', 'Robotics Club'); g.fill('#k-c', '10'); g.click('#k-ok'); g.wait_for_selector('.cbanner')
    check('Klub' in g.inner_text('.cbanner') and g.locator('.tabs a').count() == 4, 'club page with 4 tabs (stream, members, attendance, score)')
    g.goto(BASE + '/#/courses'); g.wait_for_selector('.hero')
    check(g.locator('a.ccard:has-text("Robotics Club")').count() == 0, 'clubs kept out of the courses list')

    # cards
    g.goto(BASE + '/#/cards'); g.click('#gg'); g.wait_for_selector('#g-s')
    g.locator('#g-s input').nth(0).check(); g.locator('#g-s input').nth(1).check()
    g.click('#g-p [data-cat]'); g.click('#g-ok'); close_modal(g)
    g.click('#gr'); g.wait_for_selector('#g-s'); g.locator('#g-s input').nth(1).check(); g.click('#g-p [data-cat]'); g.fill('#g-no', 'Datang 15 menit terlambat'); g.click('#g-ok'); close_modal(g)
    check(g.locator('.citem.green').count() == 2 and g.locator('.citem.red').count() == 1, 'two green cards and one red card listed')
    g.screenshot(path='shots/v5_cards.png', full_page=True)

    # chat: teacher posts in the class chat
    g.goto(BASE + '/#/chat'); g.wait_for_selector('.crow')
    g.click('.crow:has-text("10 A")'); g.wait_for_selector('#ct')
    g.fill('#ct', 'Selamat pagi kelas *10 A*! Tugas flowchart dikumpulkan Jumat.'); g.press('#ct', 'Enter')
    g.wait_for_selector('.cmsg.mine:not(.sending) .tk')
    check(g.locator('.cmsg.mine .ctx b:has-text("10 A")').count() == 1, 'message sent with bold formatting')
    g.hover('.cmsg.mine .bub'); g.click('.cmsg.mine .cmenu'); g.click('.cdrop [data-a="pin"]'); g.wait_for_selector('.cpin:not([hidden])')
    check('Pesan disematkan' in g.inner_text('#cpin'), 'pinned bar shows')

    # student side
    s = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True).new_page(); watch(s)
    login(s, S1['username'], S1['pin'])
    s.evaluate('Chat.pollUnread()'); s.wait_for_timeout(500)
    check(s.inner_text('#chatbadge').strip() == '1', 'student sees unread badge 1')
    s.goto(BASE + '/#/chat'); s.wait_for_selector('.crow .ubadge')
    s.screenshot(path='shots/v5_chat_list_mobile.png')
    s.click('.crow:has-text("10 A")'); s.wait_for_selector('#ct')
    s.locator('.cmsg .bub').first.dblclick(); s.wait_for_selector('.cctx')
    s.fill('#ct', 'Baik Pak, siap!'); s.click('#cs'); s.wait_for_selector('.cmsg.mine:not(.sending) .crq')
    check(s.locator('.cmsg.mine .crq').count() == 1, 'student reply quotes the teacher message')
    s.locator('.cmsg:not(.mine) .cmenu').first.click(); s.click('.emorow [data-e="👍"]'); s.wait_for_selector('.rx button')
    s.screenshot(path='shots/v5_chat_mobile.png')
    # student DM to teacher
    s.goto(BASE + '/#/chat'); s.wait_for_selector('#cnew'); s.click('#cnew'); s.wait_for_selector('[data-u]')
    check(s.locator('[data-u]').count() == 1, 'student contacts = own teacher only (DM to classmates off)')
    s.click('[data-u]'); s.wait_for_selector('#ct'); s.fill('#ct', 'Pak, boleh tanya soal nomor 3?'); s.press('#ct', 'Enter')
    s.wait_for_function("location.hash.includes('#/chat/') && !location.hash.includes('u:')")
    check(True, 'first DM creates the chat and switches to its id')
    # student cards + reports
    s.goto(BASE + '/#/cards'); s.wait_for_selector('.stat')
    check(s.locator('.citem').count() >= 1, 'student sees own cards')
    s.goto(BASE + '/#/reports'); s.wait_for_selector('.hero')
    check(s.locator('td:has-text("Informatika")').count() >= 1, 'student sees the published term report')

    # teacher sees read receipts, reaction and the DM
    g.evaluate('ChatState.listAt = 0'); g.wait_for_timeout(5500)
    check(g.locator('.cmsg:has-text("Baik Pak")').count() == 1, 'teacher receives the reply by polling')
    check('✓✓' in g.locator('.cmsg.mine .tk').first.inner_text() and 'Dibaca 1/' in g.locator('.cmsg.mine .tk').first.get_attribute('title'), 'double tick + "read by 1/N" after a student read it (blue only when all read)')
    check(g.locator('.rx button:has-text("👍")').count() == 1, 'reaction visible to the teacher')
    check(g.locator('.crow:has-text("Aisyah") .ubadge').count() == 1, 'DM from student appears with unread count')
    g.click('.crow:has-text("Aisyah")'); g.wait_for_selector('.cmsg:has-text("nomor 3")')
    g.fill('#ct', 'Boleh, @Aisyah silakan.'); g.press('#ct', 'Enter'); g.wait_for_selector('.cmsg.mine .mention')
    g.click('#csrch'); g.fill('#csq', 'nomor'); g.wait_for_timeout(200)
    check(g.locator('#cm mark').count() == 1, 'search in chat highlights matches')
    g.click('#csx'); g.wait_for_timeout(5000)
    g.screenshot(path='shots/v5_chat_desktop.png')
    # group
    g.goto(BASE + '/#/chat'); g.click('#cgrp'); g.wait_for_selector('#gt'); g.fill('#gt', 'Tim Robotik'); g.locator('#pl input').nth(0).check(); g.check('#go'); g.click('#pok')
    g.wait_for_selector('.chdr:has-text("Tim Robotik")')
    check('hanya admin' in g.inner_text('.chdr'), 'announcement-mode group created')
    b.close()

    # admin: owner diploma track + chat policy
    b = pw.chromium.launch(); o = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); watch(o)
    o.goto(BASE + '/#/login'); o.wait_for_selector('#af'); o.click('[data-mode="register"]')
    o.fill('#rn', 'Muhammad Afta Jadid'); o.fill('#re', 'afta.jadid18@gmail.com'); o.fill('#rp', 'owner123'); o.fill('#rp2', 'owner123'); o.click('#go'); o.wait_for_selector('.menubar')
    check('Siswa' in o.inner_text('.menubar'), 'Students menu visible for admin')
    o.click('#term'); o.wait_for_selector('#termin'); o.fill('#termin', 'Semester 1 - 2027/2028'); o.click('#termok'); o.wait_for_selector('#term:has-text("2027/2028")')
    check(True, 'admin sets the active term chip')
    o.goto(BASE + '/#/diploma'); o.click('#nq'); o.fill('#q-t', 'Pelayanan masyarakat'); o.fill('#q-n', '40'); o.fill('#q-u', 'jam'); o.click('#q-ok'); close_modal(o)
    o.locator('[data-c]').first.click(); o.wait_for_selector('#r-v'); o.fill('#r-v', '25'); o.click('#r-ok'); close_modal(o)
    check('25 / 40' in o.inner_text('.tbl'), 'diploma progress recorded')
    o.screenshot(path='shots/v5_diploma.png', full_page=True)
    o.goto(BASE + '/#/chat'); o.click('#cpol'); o.check('#pd'); o.click('#pok'); close_modal(o)
    check(True, 'admin can allow student DMs')
    b.close()

print('\n'.join('OK  ' + x for x in ok))
print('\n'.join(errors) or 'no console errors')
