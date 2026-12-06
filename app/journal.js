'use strict';
/* ============================================================
   Journal v2 — rich notebook: folders, templates, retro/cinematic
   page styles, photos (offline-first + cloud backup), safe links.
   Entries and folders are normal synced records (see cloud.js).
   Photos live in a private Supabase Storage bucket "journal".
   ============================================================ */

const SKINS = [
  { id: 'lined', n: 'Lined notebook', i: '📓' }, { id: 'dots', n: 'Dot grid', i: '⚫' }, { id: 'type', n: 'Typewriter', i: '⌨️' },
  { id: 'noir', n: 'Film noir', i: '🎞️' }, { id: 'polaroid', n: 'Polaroid', i: '📸' }, { id: 'vhs', n: 'VHS 1993', i: '📼' },
];
const H3 = t => `<h3>${t}</h3><p><br></p>`;
const TEMPLATES = [
  { id: 'blank', n: 'Blank page', i: '📄', d: 'Just write. No rules.', html: '<p><br></p>' },
  { id: 'morning', n: 'Morning pages', i: '🌅', d: 'Brain-dump before the day starts.', html: H3('What’s on my mind right now?') + H3('How do I want today to feel?') + H3('The thing I’m avoiding') },
  { id: 'gratitude', n: 'Gratitude', i: '🙏', d: 'Three good things.', html: '<h3>Three things I’m grateful for</h3><ol><li><br></li><li><br></li><li><br></li></ol>' + H3('Someone who made today better') },
  { id: 'evening', n: 'Evening review', i: '🌙', d: 'Stoic-style daily check.', html: H3('What went well?') + H3('What could I have done better?') + H3('What did I learn?') + H3('Tomorrow’s one priority') },
  { id: 'five', n: 'Five-minute', i: '⏱️', d: 'Quick and consistent.', html: H3('I’m grateful for…') + H3('What would make today great?') + H3('Today’s affirmation') + H3('Highlights of the day') },
  { id: 'bullet', n: 'Bullet log', i: '⚫', d: 'Tasks, events, notes. BuJo style.', html: '<h3>Tasks</h3><ul class="chk"><li><br></li></ul><h3>Events</h3><ul><li><br></li></ul><h3>Notes</h3><ul><li><br></li></ul>' },
  { id: 'hl', n: 'Highs & lows', i: '📈', d: 'Highlight, lowlight, lesson.', html: H3('Highlight 🔆') + H3('Lowlight 🌧️') + H3('Lesson 💡') },
  { id: 'dream', n: 'Dream log', i: '💭', d: 'Catch it before it fades.', html: H3('What I remember') + H3('How it felt') + H3('What it might mean') },
  { id: 'weekly', n: 'Weekly reflection', i: '📅', d: 'Zoom out.', html: H3('Wins this week') + H3('What drained me') + H3('What I’ll change next week') },
  { id: 'letter', n: 'Letter to future me', i: '💌', d: 'Open it in a year.', html: '<p>Dear future me,</p><p><br></p>' },
];
const PROMPTS = ['What’s one thing you’d tell yesterday’s you?', 'Describe today in exactly three words, then explain.', 'Who did you think about today, and why?', 'What are you pretending not to know?', 'Write about a small thing that went right.', 'What would 10-year-old you think of your life now?', 'What’s taking up space in your head?', 'What did you say yes to that you should have declined?', 'Describe your perfect ordinary day.', 'What are you proud of that nobody noticed?', 'What do you need to forgive yourself for?', 'Which moment today would you replay?'];
const FOLDER_ICONS = ['📁', '📓', '🌅', '💼', '🎓', '❤️', '✈️', '🌱', '🎬', '💭', '🔒', '🎨'];
const FOLDER_COLORS = ['#ff6b6b', '#ffb84d', '#3ddc97', '#4dabf7', '#b48cff', '#ff8fc8', '#8aa0b8'];

/* ---------- safe HTML: only formatting we understand, safe links, photo ids ---------- */
const J_TAGS = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, H2: 1, H3: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, HR: 1, A: 1, FIGURE: 1, IMG: 1, FIGCAPTION: 1, DIV: 1 };
const J_ID = /^[A-Za-z0-9_-]{4,40}$/;
function safeUrl(u) {
  u = String(u || '').trim(); if (!u) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
  try { const x = new URL(u); return /^(https?:|mailto:|tel:)$/.test(x.protocol) ? x.href : null; } catch { return null; }
}
function sanitizeHtml(html) {
  const src = new DOMParser().parseFromString('<!doctype html><body>' + String(html || '') + '</body>', 'text/html').body;
  const out = document.createElement('div');
  const walk = (from, to) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName;
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|SVG|MATH|FORM|INPUT|BUTTON|TEXTAREA|SELECT|NOSCRIPT)$/.test(t)) continue;
      if (!J_TAGS[t]) { walk(n, to); continue; }
      const el = document.createElement(t.toLowerCase());
      if (t === 'A') { const h = safeUrl(n.getAttribute('href')); if (!h) { walk(n, to); continue; } el.setAttribute('href', h); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
      if (t === 'IMG') { const id = n.getAttribute('data-id') || ''; if (!J_ID.test(id)) continue; el.setAttribute('data-id', id); el.setAttribute('alt', (n.getAttribute('alt') || '').slice(0, 200)); to.appendChild(el); continue; }
      if (t === 'FIGURE') { const id = n.getAttribute('data-id') || ''; if (!J_ID.test(id)) { walk(n, to); continue; } el.setAttribute('data-id', id); el.className = 'jimg'; }
      if (t === 'UL' && n.classList.contains('chk')) el.className = 'chk';
      if (t === 'LI' && n.classList.contains('done')) el.className = 'done';
      walk(n, el); to.appendChild(el);
    }
  };
  walk(src, out);
  return out.innerHTML;
}
function textToHtml(txt) {   // pasted plain text -> escaped HTML with real, safe links
  return String(txt).split(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi).map((p, i) => {
    if (i % 2 === 1) { const h = safeUrl(p.replace(/[.,;:!?)]+$/, '')); const tail = p.slice(p.replace(/[.,;:!?)]+$/, '').length); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(p.replace(/[.,;:!?)]+$/, ''))}</a>${esc(tail)}` : esc(p); }
    return esc(p).replace(/\r?\n/g, '<br>');
  }).join('');
}
function autolink(root) {     // turn bare URLs typed in text into real links (run on close)
  const nodes = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode; if (!n.parentElement.closest('a,figcaption') && /(https?:\/\/|www\.)\S/i.test(n.nodeValue)) nodes.push(n); }
  nodes.forEach(n => { const tmp = document.createElement('span'); tmp.innerHTML = textToHtml(n.nodeValue).replace(/<br>/g, '\n'); const frag = document.createDocumentFragment(); [...tmp.childNodes].forEach(c => frag.appendChild(c)); n.replaceWith(frag); });
}

/* ---------- photos: compress, keep offline, back up to the cloud ---------- */
const IMGURL = new Map();
const findMeta = id => { for (const e of S.entries) { const m = (e.images || []).find(x => x.id === id); if (m) return m; } return null; };
async function processImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
  const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight, sc = Math.min(1, 1600 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * sc)), h = Math.max(1, Math.round(H * sc)), c = document.createElement('canvas');
  c.width = w; c.height = h; const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (!blob) throw new Error('encode');
  return { blob, w, h };
}
async function downloadImage(id) {
  if (!authed()) return null;
  try {
    await ensureToken(); const path = (findMeta(id) || {}).path || (AUTH.user.id + '/' + id + '.jpg');
    const r = await fetch(SB.url + '/storage/v1/object/authenticated/journal/' + path, { headers: { apikey: SB.key, Authorization: 'Bearer ' + AUTH.access_token } });
    return r.ok ? await r.blob() : null;
  } catch { return null; }
}
async function imgSrc(id) {
  if (IMGURL.has(id)) return IMGURL.get(id);
  let blob = await IDB.get('img:' + id);
  if (!blob) { blob = await downloadImage(id); if (blob) IDB.put('img:' + id, blob); }
  if (!blob) return null;
  const u = URL.createObjectURL(blob); IMGURL.set(id, u); return u;
}
function hydrateImgs(root) {
  (root || document).querySelectorAll('img[data-id]').forEach(async img => {
    if (img.dataset.ok) return; const u = await imgSrc(img.dataset.id);
    if (u) { img.src = u; img.dataset.ok = 1; } else if (!img.dataset.miss) { img.dataset.miss = 1; img.alt = 'Photo not downloaded yet'; }
  });
}
let upBusy = false;
async function uploadPendingImages() {
  if (upBusy || !authed()) return; upBusy = true;
  try {
    for (const e of S.entries) for (const m of (e.images || [])) {
      if (m.up || (m.fail || 0) >= 5) continue;
      const blob = await IDB.get('img:' + m.id); if (!blob) continue;
      await ensureToken(); const path = AUTH.user.id + '/' + m.id + '.jpg';
      const r = await fetch(SB.url + '/storage/v1/object/journal/' + path, { method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + AUTH.access_token, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: blob });
      if (r.ok) { m.up = true; m.path = path; delete m.fail; save(); } else { m.fail = (m.fail || 0) + 1; }
    }
  } catch { } finally { upBusy = false; }
}
function afterRender() { hydrateImgs($('#view')); }

/* ---------- list view ---------- */
function jStreak() { let d = today(), n = 0; if (!dayJournaled(d)) d = addDays(d, -1); while (dayJournaled(d)) { n++; d = addDays(d, -1); } return n; }
function jEntries() {
  const q = (ui.jq || '').toLowerCase(), f = ui.jfolder || 'all', tg = ui.jtag || '';
  return [...S.entries].filter(e => {
    if (f === 'none' ? e.folder : (f !== 'all' && e.folder !== f)) return false;
    if (tg && !(e.tags || []).includes(tg)) return false;
    if (q && !((e.title || '') + ' ' + plain(e.html) + ' ' + (e.tags || []).join(' ')).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => b.created - a.created);
}
function jCard(e) {
  const f = S.folders.find(x => x.id === e.folder), imgs = (e.images || []).filter(m => String(e.html).includes(m.id)).slice(0, 3);
  return `<div class="jcard skin-${e.skin || 'lined'}" data-a="jopen" data-id="${e.id}">
    <div class="row between"><span class="jd">${fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short' })}${f ? ' · ' + f.icon + ' ' + esc(f.name) : ''}</span><span style="font-size:20px">${e.mood != null ? MOODS[e.mood] : ''}</span></div>
    ${e.title ? `<div class="jt">${esc(e.title)}</div>` : ''}
    <div class="js">${esc(plain(e.html).slice(0, 220) || (imgs.length ? 'Photo moment' : 'Empty page'))}</div>
    ${imgs.length ? `<div class="jthumbs">${imgs.map(m => `<img data-id="${m.id}" alt="">`).join('')}</div>` : ''}
    <div class="jfoot">${(e.tags || []).slice(0, 4).map(t => `<span class="jtag">#${esc(t)}</span>`).join('')}<span class="jw">${e.words || 0} words</span></div></div>`;
}
function jListHtml() {
  const list = jEntries();
  if (!list.length) return `<div class="empty"><span class="e">${S.entries.length ? '🔍' : '📖'}</span>${S.entries.length ? 'Nothing matches. Your past self was quieter than expected.' : 'Your first page is waiting.<br>Tap “New entry” and start anywhere.'}</div>`;
  let out = '', last = '';
  list.forEach(e => { const m = fmt(e.date, { month: 'long', year: 'numeric' }); if (m !== last) { out += `<div class="jmonth">${m}</div>`; last = m; } out += jCard(e); });
  return out;
}
function jView() {
  const all = S.entries, words = all.reduce((a, e) => a + (e.words || 0), 0), st = jStreak();
  const f = ui.jfolder || 'all', cur = S.folders.find(x => x.id === f);
  const unfiled = all.filter(e => !e.folder).length;
  const tagsAll = [...new Set(all.flatMap(e => e.tags || []))].slice(0, 14);
  const otd = all.filter(e => e.date.slice(5) === today().slice(5) && e.date < today()).sort((a, b) => b.created - a.created)[0];
  const chip = (id, icon, name, n, color) => `<button class="fchip ${f === id ? 'on' : ''}" data-a="jfolder" data-f="${id}" style="--c:${color || 'var(--acc)'}">${icon} ${esc(name)} <small>${n}</small></button>`;
  return head('Journal', pick(SUBS.journal)) +
    `<div class="card hero"><div class="row between"><div><div class="small mute">Your story so far</div><div class="big">${all.length}</div><div class="small mute" style="margin-top:6px">${all.length === 1 ? 'entry' : 'entries'} · ${words.toLocaleString()} words${st ? ' · 🔥 ' + st + '-day streak' : ''}</div></div>
      <button class="btn" data-a="jnew" style="background:rgba(0,0,0,.28);color:inherit;box-shadow:none">＋ New entry</button></div>
      <div class="chips" style="margin-top:14px">${TEMPLATES.slice(0, 5).map(t => `<button class="chip" data-a="jnew" data-tpl="${t.id}" style="background:rgba(0,0,0,.18);border:0;color:inherit">${t.i} ${t.n}</button>`).join('')}<button class="chip" data-a="jnew" style="background:rgba(0,0,0,.18);border:0;color:inherit">More ✦</button></div></div>
    <div class="quip" data-a="jprompt" style="cursor:pointer">💡 <b>Prompt:</b> ${esc(pick(PROMPTS))} <span class="link" style="white-space:nowrap">Write about it →</span></div>
    <div class="fchips">${chip('all', '🗂️', 'All', all.length)}${S.folders.length && unfiled ? chip('none', '📄', 'Unfiled', unfiled) : ''}${S.folders.map(x => chip(x.id, x.icon, x.name, all.filter(e => e.folder === x.id).length, x.color)).join('')}<button class="fchip dash" data-a="jfnew">＋ New folder</button></div>
    ${cur ? `<div class="small mute" style="margin:-4px 2px 12px">Showing <b>${cur.icon} ${esc(cur.name)}</b> · <a class="link" data-a="jfedit" data-f="${cur.id}">✎ Edit folder</a></div>` : ''}
    ${otd ? `<div class="card" data-a="jopen" data-id="${otd.id}" style="cursor:pointer"><h3>On this day · ${new Date(otd.date).getFullYear()}</h3><div class="small" style="line-height:1.5">${esc(entrySnip(otd))}</div></div>` : ''}
    <input type="search" id="jq" placeholder="Search your notebook…" value="${esc(ui.jq || '')}" style="margin-bottom:10px">
    ${tagsAll.length ? `<div class="chips" style="margin-bottom:12px">${tagsAll.map(t => `<button class="chip ${ui.jtag === t ? 'on' : ''}" data-a="jtag" data-t="${esc(t)}" style="padding:6px 12px;font-size:13px">#${esc(t)}</button>`).join('')}</div>` : ''}
    <div id="jlist">${jListHtml()}</div>`;
}

/* ---------- new entry: template picker, folders ---------- */
function openNew(tplId, extraHtml) {
  const t = TEMPLATES.find(x => x.id === tplId) || TEMPLATES[0];
  const f = S.folders.some(x => x.id === ui.jfolder) ? ui.jfolder : null;
  const E = { id: 'e' + uid(), date: today(), created: Date.now(), title: '', html: (extraHtml || '') + t.html, mood: null, tags: [], skin: S.settings.jskin || 'lined', tpl: t.id, folder: f, images: [], words: 0 };
  openEditor(E, true);
}
function tplSheet() {
  sheet(`<h2>New entry</h2><p class="lead">Pick a starting point. You can always just delete the prompts and write.</p>
    <div class="tiles" style="grid-template-columns:1fr 1fr">${TEMPLATES.map(t => `<button class="tile" style="--c:var(--acc)" data-a="jtpl" data-id="${t.id}"><span class="ti">${t.i}</span><b style="font-size:16px">${t.n}</b><small>${t.d}</small></button>`).join('')}</div>`);
}
function folderSheet(id) {
  const f = id ? S.folders.find(x => x.id === id) : null, cur = f || { name: '', icon: '📁', color: FOLDER_COLORS[3] };
  sheet(`<h2>${f ? 'Edit folder' : 'New folder'}</h2><p class="lead">Folders keep your life tidy: Travel, College, Dreams, Private. They live in your cloud.</p>
    <form data-form="folderform" data-id="${id || ''}">
    <label class="f"><span>Name</span><input type="text" name="name" value="${esc(cur.name)}" placeholder="e.g. Travel diary" maxlength="40" required autocomplete="off"></label>
    <label class="f"><span>Icon</span></label><div class="chips">${FOLDER_ICONS.map(i => `<label class="pick"><input type="radio" name="icon" value="${i}" ${i === cur.icon ? 'checked' : ''}><span style="font-size:20px;padding:8px 12px">${i}</span></label>`).join('')}</div>
    <label class="f" style="margin-top:16px"><span>Colour</span></label><div class="chips">${FOLDER_COLORS.map(c => `<label class="pick lay" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === cur.color ? 'checked' : ''}><span style="padding:14px 18px"></span></label>`).join('')}</div>
    <button class="btn block" type="submit" style="margin-top:20px">${f ? 'Save folder' : 'Create folder'}</button>
    ${f ? `<button class="btn danger block" type="button" data-a="jfdel" data-f="${id}" style="margin-top:10px">Delete folder…</button>` : ''}</form>`);
}

/* ---------- the editor ---------- */
let CUR = null;
function openEditor(E, isNew) {
  if ($('#jed')) return;
  E.images = E.images || []; E.tags = E.tags || [];
  const w = document.createElement('div'); w.id = 'jed'; w.className = 'jed';
  document.body.appendChild(w); document.body.classList.add('lock');
  let inList = S.entries.includes(E), range = null, st, removed = false;
  const dateLabel = () => fmt(E.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sceneText = () => { const f = S.folders.find(x => x.id === E.folder), tail = f ? '  ·  ' + f.icon + ' ' + f.name : ''; return E.skin === 'noir' ? `SCENE ${S.entries.filter(x => x.created <= E.created).length + (inList ? 0 : 1)}  ·  ${dateLabel().toUpperCase()}${tail}` : E.skin === 'vhs' ? `● REC   PLAY ▶   ${dateLabel().toUpperCase()}${tail}` : E.skin === 'type' ? `Dear diary,  ${dateLabel()}${tail}` : dateLabel() + tail; };
  w.innerHTML = `<div class="jbar"><button class="tbt wide" data-j="back">‹ Done</button><span class="jstate" id="jst">${isNew ? 'New page' : 'Saved ✓'}</span><button class="tbt" data-j="menu" aria-label="More">⋯</button></div>
    <div class="jscroll"><div class="paper skin-${E.skin}" id="jpaper"><div class="jscene" id="jscene"></div>
      <input class="jtitle" id="jtitle" placeholder="Title (optional)" maxlength="160" value="${esc(E.title)}" autocomplete="off" enterkeyhint="next">
      <div class="jmoods" id="jmoods">${MOODS.map((m, i) => `<button type="button" data-j="mood" data-i="${i}" class="${E.mood === i ? 'on' : ''}">${m}</button>`).join('')}</div>
      <div class="jtagrow" id="jtagrow"></div>
      <div class="jbody" id="jbody" contenteditable="true" spellcheck="true" data-ph="Start writing… or just dictate with the 🎤 on your keyboard."></div></div></div>
    <div class="jtool" id="jtool">
      <button class="tbt" data-c="bold"><b>B</b></button><button class="tbt" data-c="italic"><i>I</i></button><button class="tbt" data-c="h">H</button>
      <button class="tbt" data-c="ul">•</button><button class="tbt" data-c="chk">☑</button><button class="tbt" data-c="quote">❝</button><button class="tbt" data-c="hr">—</button>
      <button class="tbt" data-c="link">🔗</button><button class="tbt" data-c="gallery">🖼️</button><button class="tbt" data-c="camera">📷</button><button class="tbt" data-c="time">🕒</button>
      <button class="tbt" data-c="undo">↶</button><button class="tbt" data-c="redo">↷</button></div>
    <input type="file" id="jf1" accept="image/*" multiple hidden><input type="file" id="jf2" accept="image/*" capture="environment" hidden>`;
  const body = $('#jbody', w), title = $('#jtitle', w), scroll = $('.jscroll', w);
  body.innerHTML = sanitizeHtml(E.html) || '<p><br></p>';
  body.querySelectorAll('figure.jimg').forEach(f => { f.setAttribute('contenteditable', 'false'); const c = f.querySelector('figcaption'); if (c) c.setAttribute('contenteditable', 'true'); });
  hydrateImgs(body);
  const fit = () => { const v = window.visualViewport; if (!v) return; w.style.height = v.height + 'px'; w.style.top = v.offsetTop + 'px'; };
  if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); } fit();
  const drawScene = () => { $('#jscene', w).textContent = sceneText(); $('#jpaper', w).className = 'paper skin-' + E.skin; };
  const drawTags = () => { $('#jtagrow', w).innerHTML = E.tags.map(t => `<span class="jtagchip">#${esc(t)} <b data-j="rmtag" data-t="${esc(t)}">×</b></span>`).join('') + '<input id="jtaginput" placeholder="+ tag" maxlength="24" autocapitalize="none" autocomplete="off">'; };
  drawScene(); drawTags();
  const state = t => { const el = $('#jst', w); if (el) el.textContent = t; };
  const persist = () => {
    if (removed) return;
    autolinkSafe();
    E.html = sanitizeHtml(body.innerHTML); E.title = title.value.trim().slice(0, 160);
    E.words = plain(E.html).split(/\s+/).filter(Boolean).length;
    const has = E.title || E.words || E.mood != null || E.images.some(i => E.html.includes(i.id));
    if (!has && !inList) return;
    if (!inList) { S.entries.push(E); inList = true; }
    E.updated = Date.now(); save(); state('Saved ✓');
  };
  const autolinkSafe = () => { /* links are converted when leaving the page, so the caret never jumps while typing */ };
  const persistSoon = () => { state('Writing…'); clearTimeout(st); st = setTimeout(persist, 600); };
  const saveRange = () => { const s = getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  document.addEventListener('selectionchange', saveRange);
  const focusBody = () => { body.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
  const exec = (c, v) => { focusBody(); document.execCommand(c, false, v); persistSoon(); };
  const onVis = () => { if (document.hidden) persist(); };
  document.addEventListener('visibilitychange', onVis);

  body.addEventListener('input', persistSoon); title.addEventListener('input', persistSoon);
  title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); body.focus(); } });
  body.addEventListener('paste', e => {
    const cd = e.clipboardData; if (!cd) return;
    const files = [...(cd.files || [])].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addImages(files); return; }
    const txt = cd.getData('text/plain'); if (txt) { e.preventDefault(); document.execCommand('insertHTML', false, textToHtml(txt)); persistSoon(); }
  });
  body.addEventListener('click', e => {
    const li = e.target.closest('ul.chk > li');
    if (li && e.target === li && e.offsetX < 32) { li.classList.toggle('done'); persistSoon(); return; }
    const a = e.target.closest('a'); if (a) { e.preventDefault(); window.open(a.href, '_blank', 'noopener,noreferrer'); return; }
    const im = e.target.closest('figure.jimg img'); if (im && confirm('Remove this photo from the page?\n(The photo stays safely in your cloud.)')) { im.closest('figure').remove(); persistSoon(); }
  });

  async function addImages(files) {
    for (const f of files) {
      try {
        const r = await processImage(f), id = uid();
        await IDB.put('img:' + id, r.blob);
        E.images.push({ id, w: r.w, h: r.h, bytes: r.blob.size, up: false });
        focusBody();
        document.execCommand('insertHTML', false, `<figure class="jimg" data-id="${id}" contenteditable="false"><img data-id="${id}" alt=""><figcaption contenteditable="true"></figcaption></figure><p><br></p>`);
        hydrateImgs(body);
      } catch { toast('Couldn’t read that photo. Try another.'); }
    }
    persist(); uploadPendingImages();
  }
  $('#jf1', w).addEventListener('change', e => { addImages([...e.target.files]); e.target.value = ''; });
  $('#jf2', w).addEventListener('change', e => { addImages([...e.target.files]); e.target.value = ''; });

  $('#jtool', w).addEventListener('mousedown', e => e.preventDefault());   // keep the caret/selection while tapping tools
  $('#jtool', w).addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
    if (c === 'bold' || c === 'italic') exec(c);
    else if (c === 'h') exec('formatBlock', /h3/i.test(document.queryCommandValue('formatBlock') || '') ? 'p' : 'h3');
    else if (c === 'ul') exec('insertUnorderedList');
    else if (c === 'chk') exec('insertHTML', '<ul class="chk"><li><br></li></ul>');
    else if (c === 'quote') exec('formatBlock', /blockquote/i.test(document.queryCommandValue('formatBlock') || '') ? 'p' : 'blockquote');
    else if (c === 'hr') exec('insertHorizontalRule');
    else if (c === 'time') exec('insertText', new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' — ');
    else if (c === 'undo') exec('undo'); else if (c === 'redo') exec('redo');
    else if (c === 'gallery') { saveRange(); $('#jf1', w).click(); }
    else if (c === 'camera') { saveRange(); $('#jf2', w).click(); }
    else if (c === 'link') {
      saveRange(); const sel = getSelection(), url = prompt('Paste the link (https://…)', 'https://'), h = safeUrl(url);
      if (url === null) return; if (!h) return toast('That link doesn’t look right.');
      if (!sel.isCollapsed) exec('createLink', h); else exec('insertHTML', `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(new URL(h).hostname.replace(/^www\./, ''))}</a>&nbsp;`);
    }
  });

  const closeEditor = () => {
    autolink(body); persist(); clearTimeout(st);
    document.removeEventListener('selectionchange', saveRange); document.removeEventListener('visibilitychange', onVis);
    if (window.visualViewport) { visualViewport.removeEventListener('resize', fit); visualViewport.removeEventListener('scroll', fit); }
    w.remove(); document.body.classList.remove('lock'); CUR = null; closeSheet(true);
    render({ still: true }); uploadPendingImages();
  };
  w.addEventListener('click', e => {
    const b = e.target.closest('[data-j]'); if (!b) return; const a = b.dataset.j;
    if (a === 'back') closeEditor();
    else if (a === 'menu') entryMenu();
    else if (a === 'mood') { const i = +b.dataset.i; E.mood = E.mood === i ? null : i; $$('#jmoods button', w).forEach((x, k) => x.classList.toggle('on', E.mood === k)); persist(); if (E.mood != null) toast(MOOD_LINES[E.mood]); }
    else if (a === 'rmtag') { E.tags = E.tags.filter(t => t !== b.dataset.t); drawTags(); persist(); }
  });
  w.addEventListener('keydown', e => {
    if (e.target.id === 'jtaginput' && (e.key === 'Enter' || e.key === ',')) {
      e.preventDefault(); const t = e.target.value.trim().replace(/^#/, '').toLowerCase().replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 24);
      if (t && !E.tags.includes(t) && E.tags.length < 8) { E.tags.push(t); drawTags(); $('#jtaginput', w).focus(); persist(); }
    }
  });
  CUR = { E, w, persist, closeEditor, drawScene,
    setSkin: s => { E.skin = s; S.settings.jskin = s; drawScene(); persist(); },
    setDate: d => { if (d) { E.date = d; E.created = parse(d).getTime() + (E.created % 864e5); drawScene(); persist(); } },
    setFolder: f => { E.folder = f || null; drawScene(); persist(); },
    remove: () => { clearTimeout(st); removed = true; inList = false; S.entries = S.entries.filter(x => x !== E); }, text: () => (E.title ? E.title + '\n\n' : '') + plain(sanitizeHtml(body.innerHTML)) };
  if (isNew && !E.html.replace(/<[^>]*>/g, '').trim()) setTimeout(() => body.focus(), 350);
}
function entryMenu() {
  if (!CUR) return; const E = CUR.E;
  const sh = sheet(`<h2>Page settings</h2>
    <label class="f"><span>Page style</span></label><div class="tiles" id="skins" style="grid-template-columns:repeat(3,1fr);gap:10px">${SKINS.map(s => `<button class="tile skin-${s.id}" data-s="${s.id}" style="min-height:84px;padding:10px;${E.skin === s.id ? 'outline:3px solid var(--acc)' : ''}"><span class="ti" style="font-size:22px;margin:0">${s.i}</span><b style="font-size:12px">${s.n}</b></button>`).join('')}</div>
    <label class="f" style="margin-top:16px"><span>Folder</span><select id="jfsel"><option value="">No folder</option>${S.folders.map(f => `<option value="${f.id}" ${E.folder === f.id ? 'selected' : ''}>${f.icon} ${esc(f.name)}</option>`).join('')}<option value="__new">＋ New folder…</option></select></label>
    <label class="f"><span>Date of this page</span><input type="date" id="jdate" value="${E.date}" max="${today()}"></label>
    <div class="grid2" style="margin-top:6px"><button class="btn ghost" id="jshare">⤴ Share text</button><button class="btn danger" id="jdel">Delete page…</button></div>`);
  $('#skins', sh).addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; CUR.setSkin(b.dataset.s); $$('#skins .tile', sh).forEach(x => x.style.outline = x.dataset.s === b.dataset.s ? '3px solid var(--acc)' : ''); });
  $('#jfsel', sh).addEventListener('change', e => { if (e.target.value === '__new') { const n = (prompt('Name your new folder') || '').trim(); if (n) { const f = { id: 'f' + uid(), name: n.slice(0, 40), icon: '📁', color: FOLDER_COLORS[3], created: Date.now() }; S.folders.push(f); save(); CUR.setFolder(f.id); toast(`Folder “${n}” created.`); } closeSheet(); } else CUR.setFolder(e.target.value); });
  $('#jdate', sh).addEventListener('change', e => CUR.setDate(e.target.value));
  $('#jshare', sh).addEventListener('click', async () => { const t = CUR.text(); try { if (navigator.share) await navigator.share({ title: E.title || 'Journal entry', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied to clipboard.'); } } catch { } });
  $('#jdel', sh).addEventListener('click', () => {
    if (!confirm('Delete this page?\n\nIt moves to Settings → Recently deleted, so you can bring it back.')) return;
    const copy = JSON.parse(JSON.stringify(E)); CUR.remove(); S.trash = S.trash || []; S.trash.push({ id: uid(), kind: 'entry', entry: copy, at: Date.now() }); save();
    CUR.closeEditor(); toast('Page deleted. Undo it in Settings → Recently deleted.');
  });
}

/* ---------- actions & forms ---------- */
Object.assign(A, {
  jnew: t => { const tpl = t && t.dataset && t.dataset.tpl; if (tpl) openNew(tpl); else tplSheet(); },
  jtpl: t => { closeSheet(true); openNew(t.dataset.id); },
  jprompt: () => openNew('blank', `<h3>${esc(pick(PROMPTS))}</h3>`),
  jopen: t => { const e = S.entries.find(x => x.id === t.dataset.id); if (e) openEditor(e, false); },
  jfolder: t => { ui.jfolder = t.dataset.f; render({ still: true }); },
  jtag: t => { ui.jtag = ui.jtag === t.dataset.t ? '' : t.dataset.t; render({ still: true }); },
  jfnew: () => folderSheet(), jfedit: t => folderSheet(t.dataset.f),
  jfdel: t => {
    const f = S.folders.find(x => x.id === t.dataset.f); if (!f) return;
    const ids = S.entries.filter(e => e.folder === f.id).map(e => e.id);
    if (!confirm(`Delete the folder “${f.name}”?\n\nIts ${ids.length} page${ids.length === 1 ? '' : 's'} stay safe and move to Unfiled. You can restore the folder from Settings → Recently deleted.`)) return;
    S.entries.forEach(e => { if (e.folder === f.id) e.folder = null; });
    S.trash = S.trash || []; S.trash.push({ id: uid(), kind: 'folder', folder: { ...f }, ids, at: Date.now() });
    S.folders = S.folders.filter(x => x.id !== f.id); if (ui.jfolder === f.id) ui.jfolder = 'all';
    save(); closeSheet(); render({ still: true }); toast(`Folder “${f.name}” deleted. Pages are safe.`);
  },
  restoreEntry: t => { const it = (S.trash || []).find(x => x.id === t.dataset.id); if (!it) return; if (!S.entries.some(e => e.id === it.entry.id)) S.entries.push(it.entry); S.trash = S.trash.filter(x => x !== it); save(); t.closest('.item').remove(); render({ still: true }); toast('♻️ Page restored.'); },
  restoreFolder: t => { const it = (S.trash || []).find(x => x.id === t.dataset.id); if (!it) return; if (!S.folders.some(f => f.id === it.folder.id)) S.folders.push(it.folder); S.entries.forEach(e => { if ((it.ids || []).includes(e.id) && !e.folder) e.folder = it.folder.id; }); S.trash = S.trash.filter(x => x !== it); save(); t.closest('.item').remove(); render({ still: true }); toast('♻️ Folder restored with its pages.'); },
});
Object.assign(FORMS, {
  folderform: (f, d) => {
    const name = d.get('name').trim(); if (!name) return;
    const id = f.dataset.id, o = { name: name.slice(0, 40), icon: d.get('icon') || '📁', color: d.get('color') || FOLDER_COLORS[3] };
    if (id) Object.assign(S.folders.find(x => x.id === id), o); else { const nf = { id: 'f' + uid(), created: Date.now(), ...o }; S.folders.push(nf); ui.jfolder = nf.id; }
    save(); closeSheet(); render({ still: true }); toast(id ? 'Folder updated.' : `📁 “${name}” created. Pages you write here are filed in it.`);
  },
});

/* ---------- Recently deleted: activities + journal pages + folders ---------- */
function delRowJ(x) {
  if (x.kind === 'entry') return `<div class="item"><span style="font-size:22px">${x.entry.mood != null ? MOODS[x.entry.mood] : '📝'}</span><div class="grow"><div class="t ellip">${esc(x.entry.title || plain(x.entry.html).slice(0, 40) || 'Untitled page')}</div><div class="small mute">${fmt(x.entry.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${x.entry.words || 0} words</div></div><button class="btn sm" data-a="restoreEntry" data-id="${x.id}">Restore</button></div>`;
  if (x.kind === 'folder') return `<div class="item"><span style="font-size:22px">${x.folder.icon}</span><div class="grow"><div class="t ellip">${esc(x.folder.name)}</div><div class="small mute">folder · ${(x.ids || []).length} pages</div></div><button class="btn sm" data-a="restoreFolder" data-id="${x.id}">Restore</button></div>`;
  return delRow(x);
}
async function deletedSheet() {
  const local = (S.trash || []).filter(x => x.kind === 'entry' || x.kind === 'folder' || (x.kind === 'activity' && !S.activities.some(a => a.name === x.name)));
  sheet(`<h2>Recently deleted</h2><p class="lead">Nothing here is gone for good. Tap Restore to bring it back exactly as it was.</p>
    <div id="delloc">${local.length ? local.map(delRowJ).join('') : '<div class="small mute" style="margin-bottom:8px">Nothing deleted on this phone.</div>'}</div>
    <label class="f" style="margin-top:14px"><span>Activities also remembered in your cloud</span></label><div id="delcloud" class="small mute">${AUTH ? 'Looking in your cloud…' : 'Sign in to search the cloud.'}</div>`);
  if (!AUTH) return;
  try {
    const found = (await cloudDeletedActivities()).filter(x => !local.some(l => l.name === x.name)), el = $('#delcloud');
    if (el) el.innerHTML = found.length ? found.map(delRow).join('') : 'Nothing extra in the cloud.';
  } catch { const el = $('#delcloud'); if (el) el.textContent = 'Could not reach the cloud right now.'; }
}
setInterval(() => { if (authed() && !document.hidden) uploadPendingImages(); }, 60000);
