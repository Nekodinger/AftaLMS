"""v9: voice notes play with real length, WhatsApp ticks (clock/1/2 grey/2 blue), presence, edit/delete, links, blue default theme."""
import sys, json, os, re
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
DEMO = json.load(open(os.path.join(os.path.dirname(__file__), '.demo.json')))
S1 = DEMO['credentials'][0]
errors, ok = [], []
def check(c, m):
    if not c: raise AssertionError(m)
    ok.append(m); print('ok -', m)
def watch(p, tag):
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'ERR_FAILED' not in m.text and 'net::' not in m.text and errors.append(tag + ': ' + m.text))
    p.on('pageerror', lambda e: errors.append(tag + ': ' + str(e)))
    p.on('dialog', lambda d: d.accept())
def login(p, u, pw):
    p.goto(BASE + '/#/login'); p.wait_for_selector('#af'); p.fill('#u', u); p.fill('#p', pw); p.click('#go'); p.wait_for_selector('.top')
def yes(p): p.wait_for_selector('.mback .foot .pri, .mback .foot .danger'); p.locator('.mback .foot button').last.click(); p.wait_for_selector('.mback', state='detached')

os.makedirs('shots', exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
    gc = b.new_context(viewport={'width': 1280, 'height': 860}, permissions=['microphone'])
    g = gc.new_page(); watch(g, 'teacher')
    g.goto(BASE + '/#/login'); g.wait_for_selector('#af')
    check(g.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--pri').trim()") == '#2f7cf6', 'default theme is blue on a fresh device')
    login(g, 'guru', 'ganti-password-ini')
    sid = S1['id']

    # links in chat (student is offline: never logged in)
    g.goto(BASE + f'/#/chat/u:{sid}'); g.wait_for_selector('#ct')
    st0 = g.inner_text('#cst').strip()
    check(st0 in ('offline', 'online') or st0.startswith('terakhir dilihat'), f'header shows the presence line ({st0})')
    g.fill('#ct', 'Materi: www.google.com dan https://example.com/a_b_c ya. Email afta@gmail.com'); g.press('#ct', 'Enter')
    g.wait_for_function("location.hash.includes('#/chat/') && !location.hash.includes('u:')")
    g.wait_for_selector('.cmsg.mine .tk.s-sent')
    links = g.locator('.cmsg.mine a.xlink')
    check(links.count() == 2, 'two links detected (www + https), email left alone')
    check(links.nth(0).get_attribute('href') == 'https://www.google.com' and links.nth(1).get_attribute('href') == 'https://example.com/a_b_c', 'hrefs are correct; underscores in URLs are not turned into italics')
    check(all(links.nth(i).get_attribute('target') == '_blank' for i in range(2)), 'links open outside the app (new tab / default browser)')
    check(g.locator('.cmsg.mine .tk.s-sent svg').count() == 1, 'one grey tick while the recipient has not received it')
    dm = g.evaluate('ChatState.cur.id')

    # failed send + retry
    g.route('**/exec', lambda r: r.abort() if 'chatSend' in (r.request.post_data or '') else r.continue_())
    g.fill('#ct', 'pesan gagal'); g.press('#ct', 'Enter')
    g.wait_for_selector('.cmsg.failed .tk.s-fail')
    check(True, 'failed message shows the red retry mark')
    g.unroute('**/exec')
    g.click('.cmsg.failed [data-retry]'); g.wait_for_selector('.cmsg.mine:has-text("pesan gagal") .tk.s-sent')
    check(g.locator('.cmsg.failed').count() == 0, 'tap to retry sends it')

    # clock while sending (slow the request down)
    def slow(r):
        import time
        if 'chatSend' in (r.request.post_data or ''): time.sleep(1.2)
        r.continue_()
    g.route('**/exec', slow)
    g.fill('#ct', 'pelan'); g.press('#ct', 'Enter')
    g.wait_for_selector('.cmsg.sending .tk.s-wait svg', timeout=3000)
    check(True, 'clock icon while the message is being sent')
    g.wait_for_selector('.cmsg.mine:has-text("pelan") .tk.s-sent'); g.unroute('**/exec')

    # voice note (fake microphone)
    g.click('#cmic'); g.wait_for_selector('.crec'); g.wait_for_timeout(3300)
    check(g.inner_text('#rt').strip() in ('0:03', '0:04'), 'recording timer counts')
    g.click('#rs'); g.wait_for_selector('.cmsg.mine .vn')
    g.wait_for_function("ChatState.msgs.some(m=>m.file&&m.file.kind==='audio'&&!String(m.id).startsWith('tmp_'))")
    vt = g.locator('.cmsg.mine .vn .vt').last.inner_text().strip()
    check(vt in ('0:03', '0:04'), f'voice note shows its real length ({vt}), not 0:00')
    g.locator('.cmsg.mine .vplay').last.click()
    g.wait_for_function("ChatState.audio && !ChatState.audio.el.paused && ChatState.audio.el.currentTime > 0.3", timeout=8000)
    check(True, 'sender can play the voice note')
    g.wait_for_timeout(400); g.locator('.cmsg.mine .vplay').last.click()
    check(g.evaluate('ChatState.audio.el.paused'), 'pause works')
    g.screenshot(path='shots/v9_teacher_chat.png')

    # edit + delete for me + delete for everyone (right-click opens the menu)
    g.locator('.cmsg.mine:has-text("pelan") .bub').click(button='right'); g.wait_for_selector('.cdrop [data-a="edit"]')
    g.click('.cdrop [data-a="edit"]'); g.fill('#ct', 'pelan-pelan saja'); g.press('#ct', 'Enter')
    g.wait_for_selector('.cmsg.mine:has-text("pelan-pelan saja") .cmeta:has-text("diedit")')
    check(True, 'edit message (right-click menu)')
    g.locator('.cmsg.mine:has-text("pesan gagal") .bub').click(button='right'); g.click('.cdrop [data-a="delme"]'); yes(g)
    g.wait_for_selector('.cmsg:has-text("pesan gagal")', state='detached')
    check(True, 'delete for me hides it locally')
    g.locator('.cmsg.mine:has-text("pelan-pelan") .bub').click(button='right'); g.click('.cdrop [data-a="del"]'); yes(g)
    g.wait_for_selector('.cmsg:has-text("Pesan ini dihapus")')
    check(True, 'delete for everyone')

    # student comes online: polling marks delivered, teacher sees grey double ticks + online
    sc = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True)
    s = sc.new_page(); watch(s, 'student')
    login(s, S1['username'], S1['pin'])
    s.evaluate('Chat.pollUnread()'); s.wait_for_timeout(600)
    g.evaluate('ChatState.listAt = 0'); g.wait_for_timeout(4800)
    check(g.inner_text('#cst').strip() == 'online', 'teacher sees the student online')
    check(g.locator('.cmsg.mine .tk.s-dlv').count() >= 1 and g.locator('.cmsg.mine .tk.s-read').count() == 0, 'grey double ticks once delivered (not read yet)')
    check(g.locator('.crow .odot.on').count() >= 1, 'green dot on the avatar in the chat list')
    # student opens the chat and plays the voice note fetched through the API
    s.goto(BASE + '/#/chat/' + dm); s.wait_for_selector('.vn')
    check(s.locator('.cmsg:not(.mine) a.xlink').count() == 2, 'student sees clickable links')
    check(s.locator('.vn .vt').first.inner_text().strip() in ('0:03', '0:04'), 'student sees the voice length before playing')
    s.locator('.vplay').first.tap()
    s.wait_for_function("ChatState.audio && !ChatState.audio.el.paused && ChatState.audio.el.currentTime > 0.3", timeout=10000)
    check(True, 'recipient can play the voice note (bytes via chatFile)')
    s.screenshot(path='shots/v9_student_chat.png')
    # long-press menu on phone
    box = s.locator('.cmsg:not(.mine) .bub').first.bounding_box()
    s.evaluate("""([x,y])=>{const el=document.elementFromPoint(x,y).closest('.bub');const t=new Touch({identifier:1,target:el,clientX:x,clientY:y});el.dispatchEvent(new TouchEvent('touchstart',{touches:[t],bubbles:true}));}""", [box['x'] + 20, box['y'] + 10])
    s.wait_for_selector('.cdrop [data-a="reply"]', timeout=2000)
    check(s.locator('.cdrop [data-a="delme"]').count() == 1 and s.locator('.cdrop [data-a="del"]').count() == 0, 'long-press opens the menu; others\' messages: delete for me only')
    s.keyboard.press('Escape'); s.mouse.click(5, 5)
    # profile with online status
    g.click('#cwho'); g.wait_for_selector('.pstat')
    check('online' in g.inner_text('.pstat'), 'profile shows online status')
    g.keyboard.press('Escape')
    g.wait_for_timeout(4800)
    check(g.locator('.cmsg.mine .tk.s-read').count() >= 1, 'blue double ticks after the student read it')
    g.screenshot(path='shots/v9_teacher_read.png')

    # student leaves -> offline with last seen
    s.evaluate("document.dispatchEvent(new Event('pagehide')); App.bye()"); sc.close()
    g.evaluate('ChatState.listAt = 0'); g.wait_for_timeout(4800)
    st = g.inner_text('#cst').strip()
    check(st.startswith('terakhir dilihat hari ini'), f'after leaving: "{st}"')

    # @mention in a group chat
    g.goto(BASE + '/#/chat'); g.wait_for_selector('.crow'); g.click('.crow:has-text("10 A")'); g.wait_for_selector('#ct')
    g.click('#ct'); g.keyboard.type('Tolong cek ya @')
    g.wait_for_selector('#cmen:not([hidden]) button')
    check('semua' in g.locator('#cmen button').first.inner_text() and g.locator('#cmen button').count() >= 10, '@ lists every member (scrollable) plus @semua for teachers')
    g.keyboard.type('ais'); g.keyboard.press('Enter')
    check(g.input_value('#ct').endswith('@Aisyah Putri '), 'picking a member inserts the name')
    g.keyboard.press('Enter'); g.wait_for_selector('.cmsg.mine .mention:has-text("@Aisyah Putri")')
    s2 = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True).new_page(); watch(s2, 'student2')
    login(s2, S1['username'], S1['pin']); s2.goto(BASE + '/#/chat'); s2.wait_for_selector('.crow')
    check(s2.locator('.crow:has-text("10 A") .ubadge.at').count() == 1, 'mentioned student sees the @ badge on the class chat')
    s2.click('.crow:has-text("10 A")'); s2.wait_for_selector('.mention.me')
    check(True, 'mention highlighted for the mentioned student')
    s2.screenshot(path='shots/v9_mention.png')

    # course texts: links too
    html = g.evaluate("App.linkify('Baca bit.ly/fisika12 atau https://sikl.sch.id/info.')")
    check('href="https://bit.ly/fisika12"' in html and 'href="https://sikl.sch.id/info"' in html and html.endswith('</a>.'), 'course text links (bare domain, trailing dot kept outside)')
    b.close()

print(f'\n{len(ok)} checks passed')
if errors: print('CONSOLE ERRORS:', *errors, sep='\n  '); sys.exit(1)
