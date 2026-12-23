/* Chat: direct messages, course chats and groups, WhatsApp/Telegram style. Polling, no websockets (Apps Script). */
(function () {
  const { esc, $, $$, t, icon, api, toast, modal, confirmBox, busy, S } = App;
  const L = (id, en) => (App.lang() === 'id' ? id : en);
  const EMO = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '🔥', '✅', '🎉'];
  const PICK = '😀 😁 😂 🤣 😊 😍 😘 😎 🤔 😅 😢 😭 😡 😴 🤩 🥳 😇 🙂 🙃 😉 👍 👎 👏 🙌 🙏 💪 👌 ✌️ 🤝 👋 ❤️ 💜 💙 💚 🔥 ⭐ ✨ 🎉 ✅ ❌ ⚠️ 📌 📚 📝 📎 🧪 🔬 ⚙️ 💡 ⏰ 📅 🏆 🎯'.split(' ');
  const C = { list: null, users: {}, contacts: [], allowStudentDm: false, cur: null, msgs: [], reads: {}, pinned: [], since: '', reply: null, edit: null, q: '', timer: null, listAt: 0, pres: {}, blobs: {}, audio: null };
  /* WhatsApp-style status icons */
  const SV = {
    wait: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.3 1.5"/></svg>',
    one: '<svg viewBox="0 0 16 15" width="16" height="15" fill="currentColor"><path d="M10.9 3.3l-.5-.4a.4.4 0 00-.5.1L5.3 9 2.8 6.6a.4.4 0 00-.5 0l-.5.5a.4.4 0 000 .5l3.2 3.1c.1.1.3.1.5 0l5.4-6.9a.4.4 0 000-.5z"/></svg>',
    two: '<svg viewBox="0 0 16 15" width="18" height="15" fill="currentColor"><path d="M15 3.3l-.5-.4a.4.4 0 00-.5.1L8.6 9.8 8 9.2l-.8 1 1.2 1.1c.1.1.3.1.5 0L15 3.8a.4.4 0 000-.5z"/><path d="M10.9 3.3l-.5-.4a.4.4 0 00-.5.1L5.3 9 2.8 6.6a.4.4 0 00-.5 0l-.5.5a.4.4 0 000 .5l3.2 3.1c.1.1.3.1.5 0l5.4-6.9a.4.4 0 000-.5z"/></svg>',
    fail: '<svg viewBox="0 0 16 16" width="15" height="15"><circle cx="8" cy="8" r="7" fill="#e5484d"/><path d="M8 4.3v4.6M8 11.2v.2" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.1v13.8a.8.8 0 001.2.7l10.6-6.9a.8.8 0 000-1.4L9.2 4.4A.8.8 0 008 5.1z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
  };
  window.ChatState = C;

  /* ---------------- unread badge polling (all pages) ---------------- */
  async function pollUnread() {
    if (!S.data || !App.LS.get('token', '')) return;
    try {
      const r = await api('chatUnread');
      S.chatUnread = r.unread;
      const b = $('#chatbadge');
      if (b) { b.textContent = r.unread || ''; b.hidden = !r.unread; }
      document.title = (r.unread ? `(${r.unread}) ` : '') + (App.CFG.APP_NAME || 'AftaLMS');
    } catch (e) { /* offline or old backend: ignore */ }
  }
  setInterval(() => { if (!document.hidden && !location.hash.startsWith('#/chat')) pollUnread(); }, 30000);
  setTimeout(pollUnread, 1500);

  /* ---------------- helpers ---------------- */
  const me = () => S.user.id;
  const uname = (id) => (C.users[id] || {}).name || L('Pengguna', 'User');
  const time = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const day = (iso) => {
    const d = new Date(iso); if (isNaN(d)) return '';
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const diff = Math.round((t0 - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (diff === 0) return L('Hari ini', 'Today');
    if (diff === 1) return L('Kemarin', 'Yesterday');
    return d.toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { weekday: diff < 7 ? 'long' : undefined, day: 'numeric', month: 'long', year: d.getFullYear() !== t0.getFullYear() ? 'numeric' : undefined });
  };
  const listTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? time(iso) : day(iso); };
  const thumb = (f) => (f && f.id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w480` : '');
  const avatar = (name, cls, photo) => App.av({ name, photo }, cls);
  const uav = (id, cls) => App.av({ name: uname(id), photo: (C.users[id] || {}).photo }, cls);
  const chatIcon = (c) => (c.type === 'course' ? `<span class="avatar cgrp">${App.subjIcon(c.title)}</span>` : c.type === 'group' ? `<span class="avatar cgrp">${icon('users')}</span>` : uavp(c.peer));
  function fmtText(s) {
    const links = [];
    let h = App.linkHtml(esc(s)).replace(/<a [^>]*>.*?<\/a>/g, (a) => `\u0001${links.push(a) - 1}\u0001`);
    h = h.replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/~([^~\n]+)~/g, '<s>$1</s>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
    h = h.replace(/(^|[\s(])@([A-Za-zÀ-ÿ0-9_.]+(?: [A-Z][A-Za-zÀ-ÿ]+)?)/g, (m0, pre, n) => `${pre}<span class="mention ${(S.user.name && S.user.name.toLowerCase().startsWith(n.toLowerCase())) || /^(semua|all)$/i.test(n) ? 'me' : ''}">@${n}</span>`);
    h = h.replace(/\u0001(\d+)\u0001/g, (m0, i) => links[i]);
    if (C.q) { const re = new RegExp('(' + C.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); h = h.replace(/(<[^>]+>)|([^<]+)/g, (m0, tag, txt) => tag || txt.replace(re, '<mark>$1</mark>')); }
    return h;
  }
  const preview = (m) => (!m ? '' : m.deleted ? L('🚫 Pesan dihapus', '🚫 Message deleted') : m.text ? m.text.replace(/[*_~`]([^*_~`\n]+)[*_~`]/g, '$1') : m.file ? (m.file.kind === 'image' ? '📷 ' + L('Foto', 'Photo') : m.file.kind === 'audio' ? '🎤 ' + L('Pesan suara', 'Voice note') : '📎 ' + m.file.name) : '');

  /* ---------------- presence ---------------- */
  const isOn = (id) => !!(C.pres[id] || {}).on;
  function seenText(id) {
    const p = C.pres[id];
    if (p && p.on) return 'online';
    if (!p || !p.s) return 'offline';
    const d = new Date(p.s); const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const diff = Math.round((t0 - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    const when = diff === 0 ? L('hari ini pukul ', 'today at ') + time(p.s) : diff === 1 ? L('kemarin pukul ', 'yesterday at ') + time(p.s) : d.toLocaleDateString(App.lang() === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short' }) + ' ' + time(p.s);
    return L('terakhir dilihat ', 'last seen ') + when;
  }
  const dot = (id) => `<i class="odot ${isOn(id) ? 'on' : ''}" data-od="${id}"></i>`;
  const uavp = (id, cls) => `<span class="avw">${uav(id, cls)}${dot(id)}</span>`;
  function drawPresence() {
    $$('[data-od]').forEach((x) => x.classList.toggle('on', isOn(x.dataset.od)));
    const st = $('#cst'); if (st && C.cur && C.cur.type === 'dm') { st.textContent = seenText(C.cur.peer); st.classList.toggle('online', isOn(C.cur.peer)); }
  }
  function profile(id) {
    const u = C.contacts.find((x) => x.id === id) || C.users[id] || {};
    const dm = C.list && C.list.find((c) => c.type === 'dm' && c.peer === id);
    const m = modal(`<div class="center" style="padding-top:6px">${uavp(id, 'xl')}<h2 style="margin:10px 0 2px">${esc(u.name || uname(id))}</h2>
      <div class="muted">${u.role === 'teacher' ? t('teacher') : esc(u['class'] || t('student'))}</div>
      <div class="pstat ${isOn(id) ? 'online' : ''}">${isOn(id) ? '● ' : ''}${esc(seenText(id))}</div></div>
      <div class="foot">${id !== me() && !(C.cur && C.cur.type === 'dm' && C.cur.peer === id) ? `<a class="btn pri" href="#/chat/${dm ? encodeURIComponent(dm.id) : 'u:' + id}" data-close>${icon('chat')}${L('Kirim pesan', 'Message')}</a>` : ''}<button data-close>OK</button></div>`);
    return m;
  }

  const lastText = (x) => { const m = String(x || '').match(/^\[(audio|image|file)\] (.*)$/); return !m ? x : m[1] === 'audio' ? '🎤 ' + L('Pesan suara', 'Voice note') : m[1] === 'image' ? '📷 ' + L('Foto', 'Photo') : '📎 ' + m[2]; };
  async function loadList() {
    const r = await api('chatList');
    C.pres = Object.assign(C.pres, r.presence || {});
    C.list = r.chats; C.users = r.users || {}; C.contacts = r.contacts || []; C.allowStudentDm = r.allowStudentDm; C.listAt = Date.now();
    S.chatUnread = C.list.reduce((a, c) => a + (c.unread || 0), 0);
    return r;
  }

  /* ---------------- page ---------------- */
  async function page(id) {
    stop();
    const mobile = innerWidth < 760;
    Teacher.shell(`<div class="chatwrap ${id ? 'open' : ''}"><aside class="clistp"><div class="clh"><b>Chat</b><span class="grow"></span>
        <button class="sm" id="cnew" title="${L('Chat baru', 'New chat')}">${icon('edit')}</button>${S.user.role === 'teacher' ? `<button class="sm" id="cgrp" title="${L('Grup baru', 'New group')}">${icon('users')}+</button>` : ''}${S.user.admin ? `<button class="sm" id="cpol" title="${L('Pengaturan chat', 'Chat settings')}">${icon('settings')}</button>` : ''}</div>
        <div class="clsearch"><input id="cls" placeholder="${L('Cari atau mulai chat baru', 'Search or start a new chat')}"></div>
        <div class="clfilt"><button class="chip on" data-f="">${L('Semua', 'All')}</button><button class="chip" data-f="unread">${L('Belum dibaca', 'Unread')}</button><button class="chip" data-f="dm">${L('Pribadi', 'Direct')}</button><button class="chip" data-f="grp">${L('Kelas & grup', 'Classes & groups')}</button></div>
        <div id="cl" class="cls">${App.skeleton(6, true)}</div></aside>
      <section class="cpane" id="cp">${id ? App.loader(L('Membuka percakapan…', 'Opening conversation…')) : `<div class="cempty">${icon('chat')}<h3>AftaLMS Chat</h3><p class="muted">${L('Pilih percakapan, atau mulai chat baru dengan guru atau siswa di kelasmu.', 'Pick a conversation, or start a new chat with a teacher or classmate.')}</p></div>`}</section></div>`, 'chat');
    if (mobile && id) document.body.classList.add('chatfull'); else document.body.classList.remove('chatfull');
    $('#cnew').onclick = newChat;
    const g = $('#cgrp'); if (g) g.onclick = () => groupForm();
    const p = $('#cpol'); if (p) p.onclick = policy;
    C.filt = '';
    $('#cls').oninput = () => drawList();
    $$('.clfilt .chip').forEach((b) => (b.onclick = () => { C.filt = b.dataset.f; $$('.clfilt .chip').forEach((x) => x.classList.toggle('on', x === b)); drawList(); }));
    try { await loadList(); } catch (e) { $('#cl').innerHTML = `<div class="small" style="padding:16px;color:var(--bad)">${esc(e.message)}${/nknown action|tidak dikenal/.test(e.message) ? '<br>' + L('Backend (Code.gs) belum diperbarui ke versi chat.', 'The backend (Code.gs) has not been updated to the chat version yet.') : ''}</div>`; return; }
    drawList();
    if (id) await openChat(id);
    C.timer = setInterval(tick, 4000);
  }
  function stop() { if (C.audio) { C.audio.el.pause(); C.audio = null; } if (C.timer) clearInterval(C.timer); C.timer = null; C.cur = null; C.reply = null; C.edit = null; C.q = ''; if (C.rec) { C.rec._cancel = true; try { C.rec.stop(); } catch (e) { /* */ } C.rec = null; } }
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/chat')) { stop(); document.body.classList.remove('chatfull'); } });

  function drawList() {
    const filt = C.filt || '';
    const el = $('#cl'); if (!el || !C.list) return;
    const q = ($('#cls') || {}).value ? $('#cls').value.toLowerCase() : '';
    let list = C.list.filter((c) => !q || c.title.toLowerCase().includes(q));
    if (filt === 'unread') list = list.filter((c) => c.unread);
    if (filt === 'dm') list = list.filter((c) => c.type === 'dm');
    if (filt === 'grp') list = list.filter((c) => c.type !== 'dm');
    const people = q ? C.contacts.filter((u) => u.name.toLowerCase().includes(q) && !C.list.some((c) => c.type === 'dm' && c.peer === u.id)) : [];
    el.innerHTML = list.map((c) => `<a class="crow ${C.cur && C.cur.id === c.id ? 'on' : ''}" href="#/chat/${encodeURIComponent(c.id)}">${chatIcon(c)}<span class="grow cmid"><span class="row between"><b class="ell">${esc(c.title)}</b><span class="small ${c.unread ? 'unr' : 'muted'}">${listTime(c.last ? c.last.created_at : '')}</span></span>
        <span class="row between"><span class="small muted ell">${c.last ? (c.last.sender_id === me() ? (c.last.deleted ? '' : `<span class="tk">${SV.one}</span> `) : c.type !== 'dm' ? esc(uname(c.last.sender_id).split(' ')[0]) + ': ' : '') + esc(c.last.deleted ? L('🚫 Pesan dihapus', '🚫 Message deleted') : lastText(c.last.text)) : `<i>${c.type === 'course' ? L('Chat kelas', 'Class chat') : L('Belum ada pesan', 'No messages yet')}</i>`}</span>${c.mention ? '<span class="ubadge at">@</span>' : ''}${c.unread ? `<span class="ubadge">${c.unread}</span>` : ''}${c.only_admins ? '<span class="small muted">📢</span>' : ''}</span></span></a>`).join('') +
      (people.length ? `<div class="small muted" style="padding:10px 14px 4px">${L('Kontak', 'Contacts')}</div>` + people.map((u) => `<a class="crow" href="#/chat/u:${u.id}"><span class="avw">${avatar(u.name, '', u.photo)}${dot(u.id)}</span><span class="grow cmid"><b>${esc(u.name)}</b><span class="small muted">${u.role === 'teacher' ? t('teacher') : esc(u['class'] || t('student'))}</span></span></a>`).join('') : '') ||
      `<div class="muted small" style="padding:16px">${L('Belum ada percakapan.', 'No conversations yet.')}</div>`;
  }

  async function openChat(id) {
    const cp = $('#cp');
    C.reply = null; C.edit = null; C.q = '';
    if (id.startsWith('u:')) {
      const uid = id.slice(2);
      const ex = C.list.find((c) => c.type === 'dm' && c.peer === uid);
      if (ex) { location.replace('#/chat/' + encodeURIComponent(ex.id)); return; }
      const u = C.contacts.find((x) => x.id === uid);
      if (!u) { cp.innerHTML = `<div class="cempty"><p>${L('Kontak tidak ditemukan.', 'Contact not found.')}</p></div>`; return; }
      C.cur = { id: '', type: 'dm', title: u.name, peer: uid, members: [me(), uid], admins: [], pending: true };
      C.msgs = []; C.reads = {}; C.pinned = []; C.since = '';
      drawPane();
      return;
    }
    try {
      const r = await api('chatOpen', { chatId: id });
      const fromList = C.list.find((c) => c.id === id) || {};
      C.cur = Object.assign({}, fromList, r.chat, { title: fromList.title || r.chat.title, peer: fromList.peer });
      C.msgs = r.messages; C.reads = r.reads || {}; C.pinned = r.pinned || []; C.since = maxTime(r.messages); C.pres = Object.assign(C.pres, r.presence || {});
      if (fromList.unread) { S.chatUnread = Math.max(0, (S.chatUnread || 0) - fromList.unread); fromList.unread = 0; drawList(); }
      drawPane();
    } catch (e) { cp.innerHTML = `<div class="cempty"><p style="color:var(--bad)">${esc(e.message)}</p><a href="#/chat">${L('Kembali', 'Back')}</a></div>`; }
  }
  const maxTime = (msgs, prev) => msgs.reduce((a, m) => [a, m.created_at || '', m.updated_at || ''].sort().pop(), prev || '');

  async function tick() {
    if (document.hidden) return;
    try {
      if (C.cur && C.cur.id) {
        const r = await api('chatOpen', { chatId: C.cur.id, since: C.since });
        C.reads = r.reads || C.reads; C.pinned = r.pinned || C.pinned; C.pres = Object.assign(C.pres, r.presence || {});
        if (r.messages.length) {
          r.messages.forEach((m) => { const i = C.msgs.findIndex((x) => x.id === m.id); if (i >= 0) C.msgs[i] = m; else C.msgs.push(m); });
          C.since = maxTime(r.messages, C.since);
          drawMsgs(true);
        } else drawTicks();
        drawPresence();
      }
      if (Date.now() - C.listAt > 12000) { await loadList(); drawList(); drawPresence(); const b = $('#chatbadge'); if (b) { b.textContent = S.chatUnread || ''; b.hidden = !S.chatUnread; } }
    } catch (e) { /* keep polling */ }
  }

  /* ---------------- conversation pane ---------------- */
  function canPost() { const c = C.cur; return !c.only_admins || (c.admins || []).includes(me()) || S.user.admin; }
  function isMod() { const c = C.cur; return (c.admins || []).includes(me()) || S.user.admin; }
  function sub() {
    const c = C.cur;
    if (c.type === 'dm') return seenText(c.peer);
    return `${(c.members || []).length} ${L('anggota', 'members')}${c.only_admins ? ' · 📢 ' + L('hanya admin yang bisa kirim', 'only admins can send') : ''}`;
  }

  function drawPane() {
    const c = C.cur;
    $('#cp').innerHTML = `<header class="chdr"><a class="sm back" href="#/chat">←</a><button class="chwho" id="cwho">${chatIcon(c)}<span class="grow" style="min-width:0"><b class="ell">${esc(c.title)}</b><span class="small muted ell cst ${c.type === 'dm' && isOn(c.peer) ? 'online' : ''}" id="cst">${esc(sub())}</span></span></button>
        <button class="sm" id="csrch" title="${L('Cari di chat', 'Search in chat')}">${icon('search')}</button>${c.type !== 'dm' ? `<button class="sm" id="cinfo" title="Info">${icon('more')}</button>` : ''}</header>
      <div class="csbar" id="csbar" hidden><input id="csq" placeholder="${L('Cari pesan…', 'Search messages…')}"><span class="small muted" id="csn"></span><button class="sm" id="csx">✕</button></div>
      <div class="cpin" id="cpin"></div>
      <div class="cmsgs" id="cm"></div>
      <div class="ccomp" id="cc"></div>`;
    $('#csrch').onclick = () => { const b = $('#csbar'); b.hidden = !b.hidden; if (!b.hidden) $('#csq').focus(); else { C.q = ''; drawMsgs(); } };
    $('#csq').oninput = () => { C.q = $('#csq').value.trim(); drawMsgs(); const n = C.q ? $$('#cm mark').length : 0; $('#csn').textContent = C.q ? `${n}` : ''; const f = $('#cm mark'); if (f) f.scrollIntoView({ block: 'center' }); };
    $('#csx').onclick = () => { $('#csbar').hidden = true; C.q = ''; drawMsgs(); };
    const inf = $('#cinfo'); if (inf) inf.onclick = info;
    $('#cwho').onclick = () => (c.type === 'dm' ? profile(c.peer) : info());
    drawMsgs(); drawComposer();
  }

  function readBy(m) {
    const others = (C.cur.members || []).filter((id) => id !== me());
    if (!others.length) return { all: false, n: 0, of: 0 };
    const n = others.filter((id) => (C.reads[id] || '') >= m.created_at).length;
    return { all: n === others.length, n, of: others.length };
  }
  /** wait (clock) → sent (✓) → delivered (✓✓ grey) → read (✓✓ blue); fail (!) tap to retry */
  function mstatus(m) {
    if (m.failed) return 'fail';
    if (m.sending || String(m.id).startsWith('tmp_')) return 'wait';
    const others = (C.cur.members || []).filter((id) => id !== me());
    if (!others.length) return 'sent';
    const rd = (id) => (C.reads[id] || '') >= m.created_at;
    if (others.every(rd)) return 'read';
    if (others.every((id) => rd(id) || ((C.pres[id] || {}).d || '') >= m.created_at)) return 'dlv';
    return 'sent';
  }
  const TKL = { wait: ['Mengirim…', 'Sending…'], sent: ['Terkirim', 'Sent'], dlv: ['Diterima', 'Delivered'], read: ['Dibaca', 'Read'], fail: ['Gagal terkirim, ketuk untuk kirim ulang', 'Not sent, tap to retry'] };
  const tickHtml = (m) => {
    if (m.sender_id !== me() || m.deleted) return '';
    const st = mstatus(m); const r = readBy(m);
    const title = L(...TKL[st]) + (C.cur.type !== 'dm' && st !== 'wait' && st !== 'fail' ? ` (${L('dibaca', 'read by')} ${r.n}/${r.of})` : '');
    return `<span class="tk s-${st}" data-tk="${m.id}" title="${esc(title)}" ${st === 'fail' ? `data-retry="${m.id}" role="button"` : ''}>${st === 'wait' ? SV.wait : st === 'fail' ? SV.fail : st === 'sent' ? SV.one : SV.two}</span>`;
  };
  function drawTicks() { $$('[data-tk]').forEach((x) => { const m = C.msgs.find((y) => y.id === x.dataset.tk); if (m) x.outerHTML = tickHtml(m); }); bindRetry(); }
  function bindRetry() { $$('[data-retry]').forEach((x) => (x.onclick = (e) => { e.stopPropagation(); retry(x.dataset.retry); })); }

  function drawMsgs(keep) {
    const el = $('#cm'); if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    const byId = {}; C.msgs.forEach((m) => (byId[m.id] = m));
    let html = '', lastDay = '', lastSender = '';
    const grp = C.cur.type !== 'dm';
    const hid = hidden();
    const vis = C.msgs.filter((m) => !hid.includes(m.id));
    const list = C.q ? vis.filter((m) => !m.deleted && (m.text || '').toLowerCase().includes(C.q.toLowerCase())) : vis;
    list.forEach((m) => {
      const d = day(m.created_at);
      if (d !== lastDay) { html += `<div class="cday"><span>${esc(d)}</span></div>`; lastDay = d; lastSender = ''; }
      const mine = m.sender_id === me();
      const first = lastSender !== m.sender_id; lastSender = m.sender_id;
      const rp = m.reply_to && byId[m.reply_to];
      const rx = m.reactions && Object.keys(m.reactions).length ? `<div class="rx">${Object.entries(m.reactions).map(([e, ids]) => `<button class="${ids.includes(me()) ? 'me' : ''}" data-rx="${m.id}|${e}" title="${esc(ids.map(uname).join(', '))}">${e} ${ids.length > 1 ? ids.length : ''}</button>`).join('')}</div>` : '';
      let body = '';
      if (m.deleted) body = `<i class="muted">${L('🚫 Pesan ini dihapus', '🚫 This message was deleted')}</i>`;
      else {
        if (m.file) {
          const f = m.file;
          if (f.kind === 'image') body += `<a href="${esc(f.url)}" target="_blank" rel="noopener" class="cimg"><img src="${esc(thumb(f))}" alt="${esc(f.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('📷 ${esc(f.name).replace(/'/g, '')}'))"></a>`;
          else if (f.kind === 'audio') body += voiceHtml(m);
          else body += `<a class="cfile" href="${esc(f.url)}" target="_blank" rel="noopener">${icon('file')}<span class="ell">${esc(f.name)}</span><span class="small muted">${f.size ? Math.max(1, Math.round(f.size / 1024)) + ' KB' : ''}</span></a>`;
        }
        if (m.text) body += `<div class="ctx">${fmtText(m.text)}</div>`;
      }
      html += `<div class="cmsg ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${m.pinned ? 'pinned' : ''} ${m.sending ? 'sending' : ''} ${m.failed ? 'failed' : ''}" id="m_${m.id}" data-m="${m.id}">
        ${grp && !mine && first ? `<div class="cfrom">${uav(m.sender_id, 'xs')}${esc(uname(m.sender_id))}</div>` : ''}
        <div class="bub">${rp ? `<div class="crq" data-jump="${rp.id}"><b>${esc(rp.sender_id === me() ? L('Kamu', 'You') : uname(rp.sender_id))}</b><span class="ell">${esc(preview(rp))}</span></div>` : ''}${body}
          <span class="cmeta">${m.pinned ? '📌 ' : ''}${m.edited_at && !m.deleted ? L('diedit', 'edited') + ' · ' : ''}${time(m.created_at)} ${tickHtml(m)}</span>
          ${m.deleted ? '' : `<button class="cmenu" data-mm="${m.id}" aria-label="menu">▾</button>`}</div>${rx}</div>`;
    });
    el.innerHTML = html || `<div class="cempty sm"><p class="muted">${C.q ? L('Tidak ada pesan yang cocok.', 'No matching messages.') : C.cur.type === 'course' ? L('Belum ada pesan di chat kelas ini. Mulai sapa kelasmu! 👋', 'No messages in this class chat yet. Say hi! 👋') : L('Belum ada pesan. Kirim pesan pertama 👋', 'No messages yet. Send the first one 👋')}</p></div>`;
    if (!keep || atBottom || (C.msgs.length && C.msgs[C.msgs.length - 1].sender_id === me())) el.scrollTop = el.scrollHeight;
    $$('[data-mm]', el).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); msgMenu(C.msgs.find((x) => x.id === b.dataset.mm), b); }));
    $$('[data-rx]', el).forEach((b) => (b.onclick = () => { const [id, e] = b.dataset.rx.split('|'); react(id, e); }));
    $$('[data-jump]', el).forEach((b) => (b.onclick = () => jump(b.dataset.jump)));
    $$('.bub', el).forEach((b) => {
      const m = C.msgs.find((x) => x.id === b.parentElement.dataset.m);
      if (!m) return;
      b.addEventListener('dblclick', () => { if (!m.deleted) setReply(m); });
      b.addEventListener('contextmenu', (e) => { if (e.target.closest('a,audio')) return; e.preventDefault(); openMenu(m, b); });
      let lp = null, sx = 0, sy = 0;
      b.addEventListener('touchstart', (e) => { const p = e.touches[0]; sx = p.clientX; sy = p.clientY; lp = setTimeout(() => { lp = 'fired'; if (navigator.vibrate) navigator.vibrate(15); openMenu(m, b); }, 480); }, { passive: true });
      b.addEventListener('touchmove', (e) => { const p = e.touches[0]; if (lp && lp !== 'fired' && Math.hypot(p.clientX - sx, p.clientY - sy) > 10) { clearTimeout(lp); lp = null; } }, { passive: true });
      b.addEventListener('touchend', (e) => { if (lp === 'fired') e.preventDefault(); else clearTimeout(lp); lp = null; });
    });
    $$('[data-vp]', el).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); playVoice(b.dataset.vp); }));
    $$('.vtrack', el).forEach((t0) => (t0.onclick = (e) => seekVoice(t0.dataset.vt, e)));
    syncVoice();
    bindRetry();
    drawPinned();
  }
  function jump(id) { const x = $('#m_' + id); if (x) { x.scrollIntoView({ block: 'center', behavior: 'smooth' }); x.classList.add('flash'); setTimeout(() => x.classList.remove('flash'), 1400); } }
  function drawPinned() {
    const el = $('#cpin'); if (!el) return;
    const p = C.pinned.filter((m) => !m.deleted);
    if (!p.length) { el.innerHTML = ''; el.hidden = true; return; }
    const m = p[p.length - 1];
    el.hidden = false;
    el.innerHTML = `<span>📌</span><span class="grow ell" data-jump="${m.id}"><b>${L('Pesan disematkan', 'Pinned message')}${p.length > 1 ? ` (${p.length})` : ''}</b><br><span class="small">${esc(preview(m))}</span></span>`;
    $('[data-jump]', el).onclick = () => jump(m.id);
  }

  function openMenu(m, bub) { const b = $('.cmenu', bub); if (b) msgMenu(m, b); else if (!m.deleted) msgMenu(m, bub); }
  /* "Delete for me" is kept on this device only. */
  const hidKey = () => 'chat_hidden_' + me();
  const hidden = () => App.LS.get(hidKey(), []);
  function hideForMe(id) { const h = hidden(); if (!h.includes(id)) h.push(id); App.LS.set(hidKey(), h.slice(-2000)); drawMsgs(true); }
  function msgMenu(m, anchor) {
    if (!m || String(m.id).startsWith('tmp_')) return;
    const mine = m.sender_id === me();
    const canEdit = mine && m.text && Date.now() - new Date(m.created_at) < 24 * 3600e3;
    const canPin = C.cur.type === 'dm' || isMod();
    const canDel = mine || isMod();
    anchor.id = anchor.id || 'mm_' + m.id;
    const menu = Teacher.dropdown(anchor, `<div class="emorow">${EMO.slice(0, 7).map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>
      <button data-a="reply">${icon('reply')}${L('Balas', 'Reply')}</button>${m.text ? `<button data-a="copy">${icon('copy')}${L('Salin', 'Copy')}</button>` : ''}
      ${canEdit ? `<button data-a="edit">${icon('edit')}${t('edit')}</button>` : ''}${canPin ? `<button data-a="pin">${icon('pin')}${m.pinned ? L('Lepas sematan', 'Unpin') : L('Sematkan', 'Pin')}</button>` : ''}
      ${mine && !String(m.id).startsWith('tmp_') ? `<button data-a="info">${icon('check2')}${L('Info pesan', 'Message info')}</button>` : ''}
      <button data-a="delme" style="color:var(--bad)">${icon('trash')}${L('Hapus untuk saya', 'Delete for me')}</button>${canDel ? `<button data-a="del" style="color:var(--bad)">${icon('trash')}${L('Hapus untuk semua orang', 'Delete for everyone')}</button>` : ''}`, 'mmenu');
    if (!menu) return;
    menu.style.minWidth = '220px';
    $$('[data-e]', menu).forEach((b) => (b.onclick = () => { menu.remove(); react(m.id, b.dataset.e); }));
    $$('[data-a]', menu).forEach((b) => (b.onclick = async () => {
      menu.remove();
      const a = b.dataset.a;
      if (a === 'reply') setReply(m);
      if (a === 'copy') { try { await navigator.clipboard.writeText(m.text); toast(L('Disalin', 'Copied')); } catch (e) { toast(m.text); } }
      if (a === 'edit') { C.edit = m; C.reply = null; drawComposer(); const ta = $('#ct'); ta.value = m.text; ta.focus(); autosize(ta); }
      if (a === 'pin') { const r = await busy(null, () => api('chatPin', { id: m.id, pin: !m.pinned })); if (r) { merge(r); C.pinned = r.pinned ? C.pinned.concat(r) : C.pinned.filter((x) => x.id !== r.id); drawMsgs(true); } }
      if (a === 'delme') { if (!(await confirmBox(L('Hapus pesan ini dari layar kamu? Orang lain tetap bisa melihatnya.', 'Remove this message from your screen? Others can still see it.')))) return; hideForMe(m.id); return; }
      if (a === 'del') { if (!(await confirmBox(L('Hapus pesan ini untuk semua orang?', 'Delete this message for everyone?')))) return; const r = await busy(null, () => api('chatDelete', { id: m.id })); if (r) { merge(r); C.pinned = C.pinned.filter((x) => x.id !== r.id); drawMsgs(true); } }
      if (a === 'info') {
        const others = (C.cur.members || []).filter((id) => id !== me());
        const rd = others.filter((id) => (C.reads[id] || '') >= m.created_at);
        const dv = others.filter((id) => !rd.includes(id) && ((C.pres[id] || {}).d || '') >= m.created_at);
        const un = others.filter((id) => !rd.includes(id) && !dv.includes(id));
        const ls = (ids) => ids.map((id) => esc(uname(id))).join(', ') || '–';
        modal(`<h2>${L('Info pesan', 'Message info')}</h2><p class="small muted">${esc(preview(m)).slice(0, 140)}</p><div class="small muted">${L('Dikirim', 'Sent')} ${day(m.created_at)} ${time(m.created_at)}</div>
          <h3><span class="tk s-read">${SV.two}</span> ${L('Dibaca', 'Read')} (${rd.length})</h3><div class="small">${ls(rd)}</div>
          <h3><span class="tk s-dlv">${SV.two}</span> ${L('Diterima', 'Delivered')} (${dv.length})</h3><div class="small">${ls(dv)}</div>
          <h3><span class="tk s-sent">${SV.one}</span> ${L('Terkirim, belum diterima', 'Sent, not delivered yet')} (${un.length})</h3><div class="small">${ls(un)}</div><div class="foot"><button data-close>OK</button></div>`);
      }
    }));
  }
  function merge(m) { const i = C.msgs.findIndex((x) => x.id === m.id); if (i >= 0) C.msgs[i] = m; C.since = maxTime([m], C.since); }
  async function react(id, e) {
    const m = C.msgs.find((x) => x.id === id); if (!m) return;
    const r = Object.assign({}, m.reactions || {}); const arr = (r[e] || []).slice(); const i = arr.indexOf(me()); if (i >= 0) arr.splice(i, 1); else arr.push(me()); if (arr.length) r[e] = arr; else delete r[e];
    m.reactions = r; drawMsgs(true);
    try { merge(await api('chatReact', { id, emoji: e })); drawMsgs(true); } catch (err) { toast(err.message, true); }
  }
  function setReply(m) { C.reply = m; C.edit = null; drawComposer(); $('#ct').focus(); }

  /* ---------------- composer ---------------- */
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; }
  function drawComposer() {
    const el = $('#cc'); if (!el) return;
    if (!canPost()) { el.innerHTML = `<div class="small muted center" style="padding:14px">📢 ${L('Hanya admin grup yang bisa mengirim pesan.', 'Only group admins can send messages.')}</div>`; return; }
    const ctx = C.edit ? `<div class="cctx">${icon('edit')}<span class="grow ell"><b>${L('Edit pesan', 'Edit message')}</b><br><span class="small">${esc(C.edit.text)}</span></span><button class="sm" id="cxx">✕</button></div>`
      : C.reply ? `<div class="cctx">${icon('reply')}<span class="grow ell"><b>${esc(C.reply.sender_id === me() ? L('Kamu', 'You') : uname(C.reply.sender_id))}</b><br><span class="small">${esc(preview(C.reply))}</span></span><button class="sm" id="cxx">✕</button></div>` : '';
    el.innerHTML = `${ctx}<div class="cmention" id="cmen" hidden></div><div class="cemo" id="cemo" hidden>${PICK.map((e) => `<button type="button">${e}</button>`).join('')}</div>
      <div class="crow2"><button class="sm ib" id="cem" title="Emoji">${icon('smile')}</button>${C.edit ? '' : `<label class="sm ib" title="${L('Lampiran', 'Attach')}">${icon('paperclip')}<input type="file" id="cf" hidden multiple></label>`}
        <textarea id="ct" rows="1" placeholder="${L('Ketik pesan', 'Type a message')}"></textarea>
        <button class="pri ib" id="cs" title="${L('Kirim', 'Send')}">${icon('send')}</button>${C.edit ? '' : `<button class="sm ib" id="cmic" title="${L('Pesan suara', 'Voice note')}">${icon('mic')}</button>`}</div>
      <div class="small muted chint">${L('Enter kirim · Shift+Enter baris baru · *tebal* _miring_ ~coret~ · ketik @ untuk memanggil anggota grup · klik dua kali pesan untuk membalas · tekan lama / klik kanan pesan untuk edit atau hapus', 'Enter to send · Shift+Enter new line · *bold* _italic_ ~strike~ · type @ to mention a member · double-click a message to reply · long-press / right-click a message to edit or delete')}</div>`;
    const ta = $('#ct');
    const x = $('#cxx'); if (x) x.onclick = () => { C.reply = null; C.edit = null; drawComposer(); };
    $('#cem').onclick = () => { $('#cemo').hidden = !$('#cemo').hidden; };
    $$('#cemo button').forEach((b) => (b.onclick = () => { insertAt(ta, b.textContent); }));
    ta.oninput = () => { autosize(ta); mention(ta); try { sessionStorage.setItem('draft_' + (C.cur.id || C.cur.peer), ta.value); } catch (e) { /* */ } };
    ta.onkeydown = (e) => {
      const men = $('#cmen');
      if (!men.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); mentionMove(e.key === 'ArrowDown' ? 1 : -1); return; }
      if (!men.hidden && (e.key === 'Enter' || e.key === 'Tab')) { const f = $('button.on', men) || $('button', men); if (f) { e.preventDefault(); f.click(); return; } }
      if (e.key === 'Escape') { men.hidden = true; if (C.reply || C.edit) { C.reply = null; C.edit = null; drawComposer(); } }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
      if (e.key === 'ArrowUp' && !ta.value) { const last = [...C.msgs].reverse().find((m) => m.sender_id === me() && !m.deleted && m.text); if (last) { e.preventDefault(); C.edit = last; drawComposer(); $('#ct').value = last.text; } }
    };
    if (!C.edit) { try { ta.value = sessionStorage.getItem('draft_' + (C.cur.id || C.cur.peer)) || ''; autosize(ta); } catch (e) { /* */ } }
    $('#cs').onclick = send;
    const cf = $('#cf'); if (cf) cf.onchange = () => { sendFiles([...cf.files]); cf.value = ''; };
    const mic = $('#cmic'); if (mic) mic.onclick = voice;
    const pane = $('#cp');
    pane.ondragover = (e) => { e.preventDefault(); pane.classList.add('drag'); };
    pane.ondragleave = () => pane.classList.remove('drag');
    pane.ondrop = (e) => { e.preventDefault(); pane.classList.remove('drag'); if (e.dataTransfer.files.length) sendFiles([...e.dataTransfer.files]); };
    ta.onpaste = (e) => { const fs = [...(e.clipboardData || {}).files || []]; if (fs.length) { e.preventDefault(); sendFiles(fs); } };
    if (innerWidth > 760) ta.focus();
  }
  function insertAt(ta, s) { const a = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, a) + s + ta.value.slice(ta.selectionEnd || a); ta.selectionStart = ta.selectionEnd = a + s.length; ta.focus(); autosize(ta); }
  function mention(ta) {
    const men = $('#cmen');
    const before = ta.value.slice(0, ta.selectionStart);
    const m = before.match(/(?:^|\s)@([^\s@]{0,20})$/);
    if (!m || C.cur.type === 'dm') { men.hidden = true; return; }
    const q = m[1].toLowerCase();
    const list = (C.cur.members || []).filter((id) => id !== me()).map((id) => ({ id, name: uname(id), sub: (C.users[id] || {}).role === 'teacher' ? t('teacher') : '' }))
      .filter((u) => u.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || u.name.toLowerCase().includes(q)).sort((x, y) => x.name.localeCompare(y.name));
    if (S.user.role === 'teacher' && ('semua'.startsWith(q) || 'all'.startsWith(q))) list.unshift({ id: '', name: 'semua', sub: L('Sebut semua anggota', 'Mention everyone') });
    if (!list.length) { men.hidden = true; return; }
    men.hidden = false;
    men.innerHTML = list.map((u, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-n="${esc(u.name)}">${u.id ? uav(u.id, 'sm') : `<span class="avatar sm cgrp">@</span>`} <span class="grow">${esc(u.name)}${u.sub ? `<br><span class="small muted">${esc(u.sub)}</span>` : ''}</span></button>`).join('');
    const tok = m[0].length - (m[0].startsWith('@') ? 0 : 1);
    $$('button', men).forEach((b) => (b.onclick = () => {
      const nm = b.dataset.n.split(' ').slice(0, 2).join(' ');
      const start = ta.selectionStart - tok;
      ta.value = ta.value.slice(0, start) + '@' + nm + ' ' + ta.value.slice(ta.selectionStart);
      ta.selectionStart = ta.selectionEnd = start + nm.length + 2;
      men.hidden = true; ta.focus();
    }));
  }
  function mentionMove(d) {
    const bs = $$('#cmen button'); if (!bs.length) return;
    let i = bs.findIndex((x) => x.classList.contains('on')); bs[i] && bs[i].classList.remove('on');
    i = (i + d + bs.length) % bs.length; bs[i].classList.add('on'); bs[i].scrollIntoView({ block: 'nearest' });
  }

  async function send(extra) {
    const ta = $('#ct');
    const text = extra && extra.file ? (extra.text || '') : ta.value.trim();
    if (!text && !(extra && extra.file)) return;
    if (C.edit && !(extra && extra.file)) {
      const m = C.edit;
      const r = await busy($('#cs'), () => api('chatEdit', { id: m.id, text }));
      if (r) { merge(r); C.edit = null; drawComposer(); drawMsgs(true); }
      return;
    }
    const tmpId = 'tmp_' + Date.now();
    const opt = { id: tmpId, chat_id: C.cur.id, sender_id: me(), text, file: extra && extra.file ? { name: extra.file.name, kind: extra.file.kind } : null, reply_to: C.reply ? C.reply.id : '', created_at: new Date().toISOString(), sending: true };
    const payload = { text, replyTo: opt.reply_to };
    if (extra && extra.file) payload.file = extra.file;
    if (C.cur.pending) payload.toUserId = C.cur.peer; else payload.chatId = C.cur.id;
    opt.payload = payload; opt.extra = extra || null;
    if (extra && extra.blobUrl) C.blobs[tmpId] = extra.blobUrl;
    if (extra && extra.file) opt.file = { name: extra.file.name, kind: extra.file.kind, dur: extra.file.dur };
    C.msgs.push(opt);
    await doSend(opt, text);
  }
  async function retry(id) {
    const m = C.msgs.find((x) => x.id === id); if (!m || !m.failed) return;
    m.failed = false; m.sending = true; drawMsgs(true);
    await doSend(m, m.text, true);
  }
  async function doSend(opt, text, again) {
    const ta = $('#ct'); const extra = opt.extra; const payload = opt.payload; const tmpId = opt.id;
    if (!again && !(extra && extra.file)) { ta.value = ''; autosize(ta); try { sessionStorage.removeItem('draft_' + (C.cur.id || C.cur.peer)); } catch (e) { /* */ } }
    if (!again) { C.reply = null; drawComposer(); }
    drawMsgs();
    try {
      const r = await api('chatSend', payload);
      if (extra && extra.blobUrl) C.blobs[r.message.id] = extra.blobUrl;
      if (C.audio && C.audio.id === tmpId) C.audio.id = r.message.id;
      C.msgs = C.msgs.filter((x) => x.id !== tmpId);
      if (!C.msgs.some((x) => x.id === r.message.id)) C.msgs.push(r.message);
      C.since = maxTime([r.message], C.since);
      if (C.cur.pending) { C.cur.pending = false; C.cur.id = r.chatId; history.replaceState(null, '', '#/chat/' + encodeURIComponent(r.chatId)); await loadList(); drawList(); }
      else { const lc = C.list.find((c) => c.id === C.cur.id); if (lc) { lc.last = { text: preview(r.message), sender_id: me(), created_at: r.message.created_at }; C.list.sort((a, b) => (a === lc ? -1 : b === lc ? 1 : 0)); drawList(); } }
      drawMsgs();
    } catch (e) {
      const m = C.msgs.find((x) => x.id === tmpId); if (m) { m.failed = true; m.sending = false; }
      drawMsgs();
      toast(e.message, true);
    }
  }
  async function sendFiles(files) {
    for (const f of files) {
      try {
        const data = await App.readFile(f);
        data.kind = /^image\//.test(data.mime) ? 'image' : /^audio\//.test(data.mime) ? 'audio' : 'file';
        let caption = '';
        if (files.length === 1 && data.kind === 'image') caption = await captionAsk(f);
        if (caption === null) return;
        await send({ file: data, text: caption });
      } catch (e) { toast(e.message, true); }
    }
  }
  function captionAsk(f) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(f);
      const m = modal(`<h2>${L('Kirim foto', 'Send photo')}</h2><img src="${url}" style="max-width:100%;max-height:50vh;border-radius:12px;display:block;margin:0 auto 12px"><input id="cap" placeholder="${L('Tambahkan keterangan…', 'Add a caption…')}"><div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="capok">${icon('send')}${L('Kirim', 'Send')}</button></div>`);
      let done = false;
      $('#capok', m.el).onclick = () => { done = true; const v = $('#cap', m.el).value; m.close(); resolve(v); };
      $('#cap', m.el).onkeydown = (e) => { if (e.key === 'Enter') $('#capok', m.el).click(); };
      $('[data-close]', m.el).addEventListener('click', () => { if (!done) resolve(null); });
      $('#cap', m.el).focus();
    });
  }
  /* ---------------- voice notes ---------------- */
  const fmtDur = (sec) => { sec = Math.max(0, Math.round(sec || 0)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
  function voiceHtml(m) {
    const f = m.file || {};
    return `<div class="vn" data-vn="${m.id}"><button type="button" class="vplay" data-vp="${m.id}" aria-label="${L('Putar', 'Play')}" ${String(m.id).startsWith('tmp_') && !C.blobs[m.id] ? 'disabled' : ''}>${SV.play}</button>
      <div class="vtrack" data-vt="${m.id}"><span class="vbg"></span><span class="vfill"></span><span class="vknob"></span></div><span class="vt">${f.dur ? fmtDur(f.dur) : '🎤'}</span></div>`;
  }
  /** Bytes come through the API (Drive links can't be streamed into <audio>). */
  async function voiceUrl(m) {
    if (C.blobs[m.id]) return C.blobs[m.id];
    const r = await api('chatFile', { id: m.id });
    const bin = atob(r.data); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: r.mime || 'audio/webm' }));
    C.blobs[m.id] = url;
    return url;
  }
  const vdur = (m, a) => (m && m.file && m.file.dur) || (a && isFinite(a.duration) && a.duration) || 0;
  function syncVoice() {
    $$('.vn').forEach((el) => {
      const id = el.dataset.vn; const A = C.audio && C.audio.id === id ? C.audio : null;
      const m = C.msgs.find((x) => x.id === id);
      const b = $('.vplay', el); const playing = A && !A.el.paused;
      el.classList.toggle('playing', !!playing); el.classList.toggle('loading', !!(A && A.loading));
      if (b) b.innerHTML = A && A.loading ? '<span class="spin"></span>' : playing ? SV.pause : SV.play;
      const d = vdur(m, A && A.el); const cur = A ? A.el.currentTime : 0;
      const pct = d ? Math.min(100, (cur / d) * 100) : 0;
      el.style.setProperty('--p', pct + '%');
      const tx = $('.vt', el); if (tx) tx.textContent = A && (playing || cur > 0) ? fmtDur(cur) : d ? fmtDur(d) : '🎤';
    });
  }
  async function playVoice(id) {
    const m = C.msgs.find((x) => x.id === id); if (!m) return;
    if (C.audio && C.audio.id === id) {
      const a = C.audio.el;
      if (a.paused) { if (a.ended || a.currentTime >= vdur(m, a) - 0.05) a.currentTime = 0; a.play().catch((e) => toast(e.message, true)); } else a.pause();
      return;
    }
    if (C.audio) { C.audio.el.pause(); C.audio = null; syncVoice(); }
    const A = { id, el: new Audio(), loading: true };
    C.audio = A; syncVoice();
    try {
      A.el.src = await voiceUrl(m);
      A.el.preload = 'auto';
      ['timeupdate', 'play', 'pause', 'ended', 'durationchange'].forEach((ev) => A.el.addEventListener(ev, syncVoice));
      A.el.addEventListener('ended', () => { A.el.currentTime = 0; syncVoice(); playNext(id); });
      A.loading = false;
      await A.el.play();
    } catch (e) {
      A.loading = false; if (C.audio === A) C.audio = null; syncVoice();
      toast(L('Pesan suara tidak bisa diputar: ', 'Cannot play this voice note: ') + e.message, true);
    }
  }
  /** WhatsApp plays the next consecutive voice note from the same person. */
  function playNext(id) {
    const i = C.msgs.findIndex((x) => x.id === id); const n = C.msgs[i + 1]; const m = C.msgs[i];
    if (n && m && n.sender_id === m.sender_id && n.file && n.file.kind === 'audio' && !n.deleted) { C.audio = null; playVoice(n.id); }
  }
  function seekVoice(id, e) {
    if (!C.audio || C.audio.id !== id) return;
    const m = C.msgs.find((x) => x.id === id); const d = vdur(m, C.audio.el); if (!d) return;
    const r = e.currentTarget.getBoundingClientRect();
    C.audio.el.currentTime = Math.max(0, Math.min(d - 0.05, ((e.clientX - r.left) / r.width) * d));
    syncVoice();
  }

  async function voice() {
    if (C.rec) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast(L('Browser ini tidak mendukung rekaman suara.', 'This browser cannot record audio.'), true);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return toast(L('Izin mikrofon ditolak.', 'Microphone permission denied.'), true); }
    // AAC/MP4 first: it plays on iPhone, Android and desktop alike, and carries its own duration.
    const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x)) || '';
    let rec;
    try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined); } catch (e) { rec = new MediaRecorder(stream); }
    const chunks = []; const t0 = performance.now(); let cancelled = false;
    C.rec = rec;
    const row = $('#cc .crow2'); const hint = $('#cc .chint');
    const keep = row.innerHTML;
    row.innerHTML = `<div class="crec"><button type="button" class="sm ib" id="rx" title="${L('Batal', 'Cancel')}">${icon('trash')}</button><span class="rdot"></span><b id="rt">0:00</b><span class="grow small muted">${L('Merekam… ketuk kirim jika selesai', 'Recording… tap send when done')}</span><button type="button" class="pri ib" id="rs" title="${L('Kirim', 'Send')}">${icon('send')}</button></div>`;
    if (hint) hint.hidden = true;
    const timer = setInterval(() => { const sec = (performance.now() - t0) / 1000; const el = $('#rt'); if (el) el.textContent = fmtDur(Math.floor(sec)); if (sec >= 300) rec.stop(); }, 250);
    $('#rx').onclick = () => { cancelled = true; rec.stop(); };
    $('#rs').onclick = () => rec.stop();
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const dur = (performance.now() - t0) / 1000;
      clearInterval(timer); stream.getTracks().forEach((x) => x.stop()); C.rec = null;
      drawComposer();
      if (cancelled || rec._cancel) return;
      if (dur < 1 || !chunks.length) { toast(L('Rekaman terlalu pendek.', 'Recording too short.')); return; }
      const mime = (rec.mimeType || type || 'audio/webm').split(';')[0];
      const blob = new Blob(chunks, { type: mime });
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
      const file = new File([blob], `voice-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.${ext}`, { type: mime });
      try {
        const data = await App.readFile(file);
        data.kind = 'audio'; data.dur = Math.round(dur * 10) / 10;
        await send({ file: data, blobUrl: URL.createObjectURL(blob) });
      } catch (e) { toast(e.message, true); }
    };
    rec.start(250);
    void keep;
  }

  /* ---------------- new chat, groups, settings ---------------- */
  function pickPeople(title, multi, onOk, extraTop) {
    const chosen = new Set();
    const m = modal(`<h2>${title}</h2>${extraTop || ''}<input id="pq" placeholder="${L('Cari nama atau kelas…', 'Search name or class…')}"><div class="plist" id="pl" style="margin-top:8px;max-height:46vh"></div>
      ${multi ? `<div class="foot"><span class="small muted grow" id="pn"></span><button data-close>${t('cancel')}</button><button class="pri" id="pok">${t('save')}</button></div>` : ''}`, { wide: multi });
    const draw = () => {
      const q = $('#pq', m.el).value.toLowerCase();
      const ls = C.contacts.filter((u) => !q || (u.name + ' ' + (u['class'] || '')).toLowerCase().includes(q)).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'teacher' ? -1 : 1));
      $('#pl', m.el).innerHTML = ls.map((u) => `<label class="pk ${chosen.has(u.id) ? 'on' : ''}" data-u="${u.id}">${multi ? `<input type="checkbox" value="${u.id}" ${chosen.has(u.id) ? 'checked' : ''}>` : ''}${avatar(u.name, 'sm', u.photo)}<span>${esc(u.name)}<br><span class="small muted">${u.role === 'teacher' ? t('teacher') : esc(u['class'] || t('student'))}</span></span></label>`).join('') || `<div class="small muted">${S.user.role === 'student' && !C.allowStudentDm ? L('Kamu bisa chat dengan guru di kelasmu.', 'You can chat with the teachers of your classes.') : t('noData')}</div>`;
      if (multi) { $$('#pl input', m.el).forEach((x) => (x.onchange = () => { x.checked ? chosen.add(x.value) : chosen.delete(x.value); x.parentElement.classList.toggle('on', x.checked); $('#pn', m.el).textContent = `${chosen.size} ${L('dipilih', 'selected')}`; })); }
      else $$('[data-u]', m.el).forEach((x) => (x.onclick = () => { m.close(); onOk(x.dataset.u); }));
    };
    $('#pq', m.el).oninput = draw; draw(); $('#pq', m.el).focus();
    if (multi) $('#pok', m.el).onclick = (e) => busy(e.target, async () => { await onOk([...chosen], m); });
    return m;
  }
  function newChat() { pickPeople(L('Chat baru', 'New chat'), false, (uid) => { location.hash = '#/chat/u:' + uid; }); }
  function groupForm() {
    pickPeople(L('Grup baru', 'New group'), true, async (ids, m) => {
      const r = await api('chatCreateGroup', { title: $('#gt', m.el).value, members: ids, onlyAdmins: $('#go', m.el).checked });
      m.close(); await loadList(); location.hash = '#/chat/' + encodeURIComponent(r.id);
    }, `<div class="field"><label>${L('Nama grup', 'Group name')}</label><input id="gt" placeholder="${L('mis. Tim Robotik', 'e.g. Robotics team')}"></div><label class="check" style="margin-bottom:10px"><input type="checkbox" id="go"> 📢 ${L('Mode pengumuman (hanya admin bisa kirim)', 'Announcement mode (only admins can send)')}</label>`);
  }
  function info() {
    const c = C.cur; const mod = isMod();
    const mem = (c.members || []).slice().sort((a, b) => ((c.admins || []).includes(b) - (c.admins || []).includes(a)) || uname(a).localeCompare(uname(b)));
    const m = modal(`<h2>${esc(c.title)}</h2><p class="muted small">${c.type === 'course' ? L('Chat kelas otomatis: anggotanya mengikuti daftar siswa kelas.', 'Automatic class chat: members follow the class roster.') : L('Grup', 'Group')}</p>
      ${mod ? `<label class="check"><input type="checkbox" id="ia" ${c.only_admins ? 'checked' : ''}> 📢 ${L('Hanya admin yang bisa mengirim pesan', 'Only admins can send messages')}</label>` : ''}
      ${mod && c.type === 'group' ? `<div class="row" style="margin:10px 0"><input id="it" value="${esc(c.title)}" style="flex:1"><button class="sm" id="itok">${L('Ganti nama', 'Rename')}</button><button class="sm" id="iadd">${icon('plus')}${L('Tambah anggota', 'Add members')}</button></div>` : ''}
      ${C.pinned.length ? `<h3>📌 ${L('Disematkan', 'Pinned')}</h3>${C.pinned.map((p) => `<div class="small ell" style="padding:4px 0;cursor:pointer" data-j="${p.id}">${esc(preview(p))}</div>`).join('')}` : ''}
      <h3>${mem.length} ${L('anggota', 'members')}</h3><div class="plist" style="max-height:40vh">${mem.map((id) => `<div class="pk">${uavp(id, 'sm')}<span class="grow click" data-pf="${id}">${esc(uname(id))}${id === me() ? ` (${L('kamu', 'you')})` : ''}${(c.admins || []).includes(id) ? ` <span class="chip ok">admin</span>` : ''}</span>${mod && c.type === 'group' && id !== me() ? `<button class="sm link" data-rm="${id}">${L('Keluarkan', 'Remove')}</button>` : ''}${id !== me() ? `<a class="sm link" href="#/chat/u:${id}">${icon('chat')}</a>` : ''}</div>`).join('')}</div>
      <div class="foot">${c.type === 'group' ? `<button class="danger" id="ilv" style="margin-right:auto">${L('Keluar grup', 'Leave group')}</button>` : ''}<button data-close>OK</button></div>`);
    const upd = async (p) => { const r = await api('chatSettings', Object.assign({ chatId: c.id }, p)); Object.assign(C.cur, r, { title: r.title || c.title }); await loadList(); drawList(); m.close(); drawPane(); };
    const ia = $('#ia', m.el); if (ia) ia.onchange = () => busy(null, () => upd({ onlyAdmins: ia.checked }));
    const it = $('#itok', m.el); if (it) it.onclick = () => busy(it, () => upd({ title: $('#it', m.el).value }));
    const add = $('#iadd', m.el); if (add) add.onclick = () => { m.close(); pickPeople(L('Tambah anggota', 'Add members'), true, async (ids, m2) => { const r = await api('chatSettings', { chatId: c.id, addMembers: ids }); Object.assign(C.cur, r); m2.close(); await loadList(); drawList(); drawPane(); }); };
    $$('[data-rm]', m.el).forEach((b) => (b.onclick = () => busy(b, () => upd({ removeMember: b.dataset.rm }))));
    $$('[data-j]', m.el).forEach((b) => (b.onclick = () => { m.close(); jump(b.dataset.j); }));
    $$('[data-pf]', m.el).forEach((b) => (b.onclick = () => { m.close(); profile(b.dataset.pf); }));
    const lv = $('#ilv', m.el); if (lv) lv.onclick = async () => { if (!(await confirmBox(L('Keluar dari grup ini?', 'Leave this group?')))) return; await busy(lv, async () => { await api('chatLeave', { chatId: c.id }); m.close(); location.hash = '#/chat'; }); };
  }
  function policy() {
    const m = modal(`<h2>${L('Pengaturan chat (admin)', 'Chat settings (admin)')}</h2><label class="check"><input type="checkbox" id="pd" ${C.allowStudentDm ? 'checked' : ''}> ${L('Izinkan siswa chat pribadi dengan teman sekelas', 'Allow students to message classmates directly')}</label>
      <p class="small muted">${L('Jika mati, siswa hanya bisa chat dengan guru mereka dan di chat kelas.', 'When off, students can only message their teachers and use class chats.')}</p><div class="foot"><button data-close>${t('cancel')}</button><button class="pri" id="pok">${t('save')}</button></div>`);
    $('#pok', m.el).onclick = (e) => busy(e.target, async () => { const r = await api('setChatPolicy', { allow: $('#pd', m.el).checked }); C.allowStudentDm = r.allowStudentDm; m.close(); toast(t('saved')); });
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !S.data) return; if (C.timer) tick(); else pollUnread(); });
  window.Chat = { page, pollUnread, stop, profile };
})();
