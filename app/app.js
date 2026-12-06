'use strict';
/* ============================================================
   Growth — single-file app logic. No server, no accounts.
   All data lives in this device's localStorage.
   ============================================================ */

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const weekStart = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
const fmt = (s, o) => parse(s).toLocaleDateString(undefined, o);
const niceDate = s => s === today() ? 'Today' : s === addDays(today(), -1) ? 'Yesterday' : s === addDays(today(), 1) ? 'Tomorrow' : fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const dur = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
const hrs = m => (m / 60).toFixed(m >= 600 ? 0 : 1) + 'h';
const clockStr = ms => { const t = Math.floor(ms / 1000); return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t % 3600 / 60))}:${pad(t % 60)}`; };
const time12 = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
const dayNo = () => Math.floor(Date.now() / 864e5);
const pick = (a, salt = 0) => a[(dayNo() + salt) % a.length];      // stable for the whole day
const rnd = a => a[Math.floor(Math.random() * a.length)];            // different every time

/* ---------- layers of life ---------- */
const LAYERS = {
  body:   { n: 'Body',   i: '💪', c: '#ff6b6b' },
  mind:   { n: 'Mind',   i: '🧠', c: '#b48cff' },
  study:  { n: 'Study',  i: '📚', c: '#4dabf7' },
  work:   { n: 'Work',   i: '💼', c: '#ffb84d' },
  create: { n: 'Create', i: '🎨', c: '#3ddc97' },
  social: { n: 'Social', i: '🤝', c: '#ff8fc8' },
  rest:   { n: 'Rest',   i: '🌙', c: '#8aa0b8' },
};
const L = k => LAYERS[k] || { n: 'Other', i: '•', c: '#999' };
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
const MOOD_LINES = ['Rough one. Tomorrow is a free reset.', 'Meh. Valid. Meh is allowed.', 'Solid middle-child energy.', 'Pretty good, actually. Suspicious.', 'Main character day. Roll credits.'];
const THEMES = [
  { id: 'midnight', n: 'Midnight Oil', d: 'Plum-black, amber glow', bg: 'linear-gradient(135deg,#15101f,#2a1a3a)', fg: '#fff3e8', sw: ['#ffb36b', '#ff6b9a', '#1f1830'] },
  { id: 'aurora',   n: 'Aurora',       d: 'Glassy northern lights', bg: 'linear-gradient(135deg,#07161c,#1a3a66)', fg: '#ecfffa', sw: ['#52f2c4', '#8f7dff', '#00b3ff'] },
  { id: 'sunset',   n: 'Golden Hour',  d: 'Peach, soft & round', bg: 'linear-gradient(135deg,#ffe9da,#ffc9b0,#ffb3c2)', fg: '#4a2517', sw: ['#e8553d', '#ff9a3d', '#fff'] },
  { id: 'paper',    n: 'Paper Trail',  d: 'Ink on cream, serif', bg: '#f5efe3', fg: '#2b251b', sw: ['#a8402a', '#2f6b66', '#fffcf5'] },
  { id: 'forest',   n: 'Touch Grass',  d: 'Moss green, lime pop', bg: 'linear-gradient(135deg,#0e1a12,#1f3d2a)', fg: '#eaf5e4', sw: ['#a6ea73', '#f0cd6a', '#17291d'] },
  { id: 'neon',     n: 'Cyber Gremlin', d: 'Terminal neon', bg: '#07040f', fg: '#f6ecff', sw: ['#00f5ff', '#ff2bd6', '#0e0920'] },
  { id: 'mono',     n: 'Void',         d: 'AMOLED black & white', bg: '#000', fg: '#fff', sw: ['#fff', '#b9b9b9', '#272727'] },
];
/* optional starter ideas — only offered, never preloaded */
const IDEAS = [['Workout', 'body'], ['Walk', 'body'], ['Study session', 'study'], ['Deep work', 'work'], ['Reading', 'mind'], ['Meditation', 'mind'], ['Side project', 'create'], ['Hanging out', 'social'], ['Nap', 'rest']];

/* ---------- storage ---------- */
const KEY = 'personal-growth-v1';
const OLD_PRESETS = ['Maths lectures', 'Chemistry module', 'Gym', 'Running', 'Meditation', 'Reading', 'Deep work', 'Side project', 'Friends & family', 'Nap'];
const DEF = () => ({
  v: 2,
  settings: { theme: 'midnight', name: '', goal: 6, lastBackup: null, targets: {}, dob: '', onboarded: false },
  journal: {}, entries: [], folders: [], events: [], logs: [], tasks: [], timer: null, notified: {}, activities: [], trash: [], created: Date.now(), sync: { h: {}, u: {}, d: {}, rev: 0, last: 0, backupDay: '', uid: '' },
});
const IDB = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open('growth-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async tx(mode, fn) { const db = this.db || (this.db = await this.open()); return new Promise((res, rej) => { const t = db.transaction('kv', mode); const rq = fn(t.objectStore('kv')); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }); },
  put(k, v) { return this.tx('readwrite', s => s.put(v, k)).catch(() => { }); },
  get(k) { return this.tx('readonly', s => s.get(k)).catch(() => null); },
  del(k) { return this.tx('readwrite', s => s.delete(k)).catch(() => { }); },
  keys() { return this.tx('readonly', s => s.getAllKeys()).catch(() => []); },
};
function plain(html) {      // inert parse: never runs scripts or loads images
  try { return (new DOMParser().parseFromString('<!doctype html><body>' + String(html || '').replace(/<\/(p|div|li|h\d|blockquote|figcaption)>/gi, ' $&') + '</body>', 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim(); } catch { return ''; }
}
function legacyToEntry(d, j) {
  const p = t => t && String(t).trim() ? '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>' : '';
  const html = p(j.text) + (j.wins ? '<h3>🏆 Wins</h3>' + p(j.wins) : '') + (j.grat ? '<h3>🙏 Grateful for</h3>' + p(j.grat) : '') + (j.lesson ? '<h3>🌱 Tomorrow, I’ll try to…</h3>' + p(j.lesson) : '');
  if (!html && j.mood == null) return null;
  return { id: 'j' + d, date: d, created: parse(d).getTime() + 12 * 36e5, title: '', html: html || '<p><br></p>', mood: j.mood == null ? null : j.mood, tags: [], skin: 'lined', tpl: 'blank', folder: null, images: [], words: plain(html).split(/\s+/).filter(Boolean).length };
}
function hydrate(r) {
  const d = DEF();
  const s = Object.assign(d, r, { settings: Object.assign(d.settings, r.settings) });
  if (!s.migrated2) { // one-time: drop the old preloaded activities you never used
    const used = new Set((s.logs || []).map(l => l.activity));
    s.activities = (s.activities || []).filter(a => !OLD_PRESETS.includes(a.name) || used.has(a.name));
    s.migrated2 = true;
  }
  if (!s.created) s.created = Date.now();
  s.trash = s.trash || [];
  s.entries = s.entries || [];
  s.folders = s.folders || [];
  if (!s.migrated3) {       // one-time: old per-day journal -> the new entries engine
    Object.entries(s.journal || {}).forEach(([d, jj]) => { const e = legacyToEntry(d, jj); if (e && !s.entries.some(x => x.id === e.id)) s.entries.push(e); });
    s.journal = {}; s.migrated3 = true;
  }
  s.sync = Object.assign({ h: {}, u: {}, d: {}, rev: 0, last: 0, backupDay: '', uid: '' }, s.sync);
  return s;
}
let S = (() => {
  try { const r = JSON.parse(localStorage.getItem(KEY)); return r ? hydrate(r) : DEF(); } catch { return DEF(); }
})();
let saveT;
let lastSnap = 0;
const authed = () => typeof AUTH !== 'undefined' && !!AUTH && !AUTH.needsLogin;
const save = noSync => {
  const json = JSON.stringify(S);
  try { localStorage.setItem(KEY, json); } catch { toast('⚠️ Storage is full. Export a backup, stat.'); }
  IDB.put('state', json);                       // hidden second copy
  if (!noSync && typeof cloudSoon === 'function') cloudSoon();
  if (Date.now() - lastSnap > 60000) { lastSnap = Date.now(); IDB.put('snap-' + today(), json); } // one rolling snapshot per day
};
const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 350); };

/* ---------- data queries ---------- */
const logsOn = d => S.logs.filter(l => l.date === d).sort((a, b) => a.start - b.start);
const minsOn = d => S.logs.reduce((a, l) => a + (l.date === d ? l.mins : 0), 0);
const layerMins = (a, b) => { const o = {}; Object.keys(LAYERS).forEach(k => o[k] = 0); S.logs.forEach(l => { if (l.date >= a && l.date <= b) o[l.layer] = (o[l.layer] || 0) + l.mins; }); return o; };
const tasksFor = (scope, key) => S.tasks.filter(t => t.scope === scope && t.key === key);
const REPEATS = { '': 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday (Mon–Fri)', weekly: 'Every week', monthly: 'Every month' };
function occursOn(e, d) {
  if (d < e.date) return false;
  const r = e.repeat || '';
  if (!r) return d === e.date;
  if (r === 'daily') return true;
  const wd = x => (parse(x).getDay() + 6) % 7;
  if (r === 'weekdays') return wd(d) < 5;
  if (r === 'weekly') return wd(d) === wd(e.date);
  if (r === 'monthly') { const dim = new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate(); return +d.slice(8) === Math.min(+e.date.slice(8), dim); }
  return false;
}
const eventsOn = d => S.events.filter(e => occursOn(e, d)).map(e => ({ ...e, date: d })).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
const upcoming = (from, n) => { const out = []; for (let i = 1; i <= 90 && out.length < n; i++) out.push(...eventsOn(addDays(from, i))); return out.slice(0, n); };
const rangeDays = n => Array.from({ length: n }, (_, i) => addDays(today(), -(n - 1 - i)));
const entriesOn = d => S.entries.filter(e => e.date === d);
const dayJournaled = d => entriesOn(d).some(e => e.words > 0 || (e.images || []).some(i => String(e.html).includes(i.id)));
const dayMood = d => { const m = entriesOn(d).filter(e => e.mood != null).sort((a, b) => b.created - a.created)[0]; return m ? m.mood : null; };
const entrySnip = e => ((e.title ? e.title + ' — ' : '') + plain(e.html)).slice(0, 160) || 'A photo moment';
const activeDay = d => minsOn(d) > 0 || dayJournaled(d) || dayMood(d) != null || S.tasks.some(t => t.done && t.scope === 'day' && t.key === d);
function streak() {
  let d = today(), n = 0;
  if (!activeDay(d)) d = addDays(d, -1);
  while (activeDay(d)) { n++; d = addDays(d, -1); }
  return n;
}
function topActs(n) {
  const c = {};
  S.logs.forEach(l => c[l.activity] = (c[l.activity] || 0) + 1);
  return [...S.activities].sort((a, b) => (c[b.name] || 0) - (c[a.name] || 0)).slice(0, n);
}
const isBirthday = () => { const b = S.settings.dob; return !!b && b.slice(5) === today().slice(5); };

/* ---------- icons ---------- */
const ICON = {
  today: '<svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-5h4v5h4a1 1 0 0 0 1-1v-9"/></svg>',
  journal: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M9 9h6M9 13h4"/></svg>',
  time: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  tasks: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/></svg>',
  insights: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
};

/* ---------- the voice: copy lives here ---------- */
const SUBS = {
  journal: ['Dear diary, it’s me again.', 'Spill it. Nobody’s reading but you.', 'Your brain’s group chat, but private.', 'Overthink here. It’s cheaper than therapy.'],
  time: ['Receipts for your time.', 'Where did the hours actually go?', 'Spend time on purpose, or at least on something.', 'Time is money. Pay attention.'],
  plan: ['Future you says thanks.', 'Plans > vibes. Occasionally.', 'Put it in the calendar, not in your head.', 'Because “I’ll remember” is a lie.'],
  tasks: ['Plan it. Do it. Dopamine.', 'Tiny wins, big energy.', 'Small tasks. Smug feeling.', 'Make a list. Feel like a CEO.'],
  insights: ['Your life, but with graphs.', 'The numbers don’t lie. They do judge a little.', 'Data about you, for you, by you.', 'Proof you were busy. Or not.'],
};
const GREET = [
  [5, ['Why are you up?', 'Night owl hours', 'Sleep is a layer too']],
  [12, ['Rise and mildly shine', 'Good morning', 'Morning, legend']],
  [17, ['Afternoon check-in', 'Post-lunch, pre-panic', 'Afternoon, champ']],
  [21, ['Evening, you', 'Golden hour, big energy', 'Good evening']],
  [25, ['Wind-down o’clock', 'Night shift', 'Almost cozy time']],
];
const greeting = () => { const h = new Date().getHours(); const g = GREET.find(x => h < x[0]) || GREET[4]; return pick(g[1]); };
function quip(tot, goal) {
  if (tot === 0) return rnd(['Zero hours logged. The day is young, and so is your potential.', 'Nothing tracked yet. Press a button. Any button. Okay, the timer one.', 'The timer’s lonely. Just saying.', 'A blank slate. Terrifying. Exciting. Mostly terrifying.']);
  if (tot < goal * .5) return rnd(['Warming up. Respectable.', 'Good start. The couch has noticed your absence.', 'Progress! Don’t let it go to your head. Yet.']);
  if (tot < goal) return rnd(['Almost at goal. You can smell the finish line.', 'So close. Don’t you dare quit now.', 'One more block and you’re basically legendary.']);
  return rnd(['Goal smashed. Go eat something nice.', 'Overachiever alert. Please hydrate.', 'You did the thing. Now do nothing, guilt-free.', 'Goal crushed. Be insufferable about it. You earned it.']);
}
const POP = ['Crushed it.', 'One less thing.', 'Tick. Satisfying, right?', 'Look at you go.', 'Productivity: unlocked.', 'Deleted from brain. Done.'];

/* ---------- ui state ---------- */
const TABS = [['today', 'Today'], ['journal', 'Journal'], ['time', 'Time'], ['plan', 'Plan'], ['tasks', 'Tasks'], ['insights', 'Stats']];
const ui = { tab: 'today', logDate: today(), jDate: today(), taskScope: 'day', taskDate: today(), taskWeek: weekStart(today()), cal: today().slice(0, 7), sel: today(), range: 7, jq: '' };

/* ---------- toast, confetti & sheet ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}
function burst(el) {
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const cs = getComputedStyle(document.documentElement);
  const cols = [cs.getPropertyValue('--acc').trim(), cs.getPropertyValue('--acc2').trim(), '#ffd166', '#ef476f', '#06d6a0'];
  for (let i = 0; i < 16; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
    c.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % cols.length] || '#fc0'};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d + 30}px;--rot:${Math.random() * 720 - 360}deg`;
    document.body.appendChild(c); setTimeout(() => c.remove(), 950);
  }
}
function sheet(html) {
  closeSheet(true);
  const w = document.createElement('div'); w.className = 'sheet-wrap'; w.id = 'sheet';
  w.innerHTML = `<div class="sheet"><div class="sh"><div class="grab"></div></div><div class="sb">${html}</div></div>`;
  document.body.classList.add('lock');
  attachSwipeClose(w);
  w.addEventListener('click', e => { if (e.target === w) closeSheet(); });
  document.body.appendChild(w);
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open')));
  return w;
}
function attachSwipeClose(w) {          // slide the sheet down to close it
  const el = $('.sheet', w), sb = $('.sb', w);
  let y0 = 0, dy = 0, drag = false;
  el.addEventListener('touchstart', e => {
    y0 = e.touches[0].clientY; dy = 0;
    drag = !!e.target.closest('.sh') || sb.scrollTop <= 0;
    if (drag) el.style.transition = 'none';
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!drag) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) { el.style.transform = `translateY(${dy}px)`; if (e.cancelable) e.preventDefault(); }
    else { el.style.transform = ''; if (!e.target.closest('.sh')) drag = false; }
  }, { passive: false });
  const end = () => {
    if (!drag) return; drag = false;
    if (dy > 100) { el.style.transition = 'transform .28s var(--ease)'; el.style.transform = 'translateY(100%)'; closeSheet(); }
    else { el.style.transition = 'transform .25s var(--ease)'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 260); }
  };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
function closeSheet(instant) {
  const w = $('#sheet'); if (!w) return;
  w.id = ''; w.classList.remove('open'); document.body.classList.remove('lock');
  setTimeout(() => w.remove(), instant ? 0 : 380);
}

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const m = getComputedStyle(document.documentElement).getPropertyValue('--meta').trim();
  if (m) $('#meta-theme').setAttribute('content', m);
}

/* ---------- shared components ---------- */
function head(title, sub) {
  return `<header class="top"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><button class="gear" data-a="settings" aria-label="Settings">${ICON.gear}</button></header>`;
}
function ring(p, size, stroke, big, small) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, p))}"/>
  </svg><div class="c"><div><div style="font-family:var(--fh);font-size:${size / 3.9}px;font-weight:800;letter-spacing:-.03em">${big}</div><div style="font-size:11px;opacity:.75;margin-top:2px">${small}</div></div></div></div>`;
}
function layerBars(m) {
  const rows = Object.keys(LAYERS).filter(k => m[k] > 0).sort((a, b) => m[b] - m[a]);
  if (!rows.length) return `<div class="empty"><span class="e">🦗</span>Zero hours logged. The timer is right there.<br>It will not press itself.</div>`;
  const mx = Math.max(...rows.map(k => m[k]));
  return rows.map(k => `<div class="lrow"><div class="n">${L(k).i} ${L(k).n}</div><div class="bar" style="--c:${L(k).c}"><i style="width:${m[k] / mx * 100}%"></i></div><div class="v">${dur(m[k])}</div></div>`).join('');
}
function ideasBlock() {
  return `<div class="ideas"><div class="small mute">Out of ideas? Borrow one (rename or delete anytime):</div><div class="chips">${IDEAS.map(([n, l]) => `<button class="chip dash" data-a="addIdea" data-n="${esc(n)}" data-l="${l}">${L(l).i} ${n}</button>`).join('')}</div></div>`;
}
const elapsed = t => (t.pausedAt || Date.now()) - t.start - (t.paused || 0);
function cloudNudge() {
  if (authed() || !S.settings.onboarded) return '';
  const expired = typeof AUTH !== 'undefined' && AUTH && AUTH.needsLogin;
  if (expired || S.settings.hadAccount) return `<div class="card"><div class="row"><div style="font-size:30px">🔐</div><div class="grow"><b>Please sign in again</b><div class="small mute">Your session ended, but nothing is lost. Everything is safe on this phone and in your cloud. Sign in to resume syncing.</div></div></div>
    <button class="btn block" data-a="reconnect" style="margin-top:12px">Sign in</button></div>`;
  if (S.settings.cloudSkip) return '';
  return `<div class="card"><div class="row"><div style="font-size:30px">☁️</div><div class="grow"><b>Put your life in the cloud</b><div class="small mute">A free account backs everything up, syncs phones, and makes reminders actually ring.</div></div></div>
    <div class="row" style="gap:10px;margin-top:12px"><button class="btn grow" data-a="account">Set it up</button><button class="btn ghost" data-a="cloudLater">Later</button></div></div>`;
}
function usageNudge() {
  const out = [];
  const lv = authed() && typeof usageLevel === 'function' ? usageLevel() : null;
  if (lv && (lv.level === 'warn' || lv.level === 'critical')) {
    const which = lv.sto >= lv.db ? 'photo storage' : 'database', pct = Math.round(Math.max(lv.db, lv.sto) * 100);
    out.push(`<div class="card" style="border-color:${lv.level === 'critical' ? '#ff4d5e' : '#ffb84d'}"><div class="row"><div style="font-size:30px">${lv.level === 'critical' ? '🚨' : '⚠️'}</div><div class="grow"><b>Cloud ${which} is ${pct}% full</b><div class="small mute">${lv.level === 'critical' ? 'New data may stop syncing soon.' : 'Still fine, but filling up.'} Options: export a backup now, upgrade the Supabase plan, or ask Claude Code to move photos to cheaper storage.</div></div></div>
      <div class="row" style="gap:10px;margin-top:12px"><button class="btn grow" data-a="export">Export backup</button><button class="btn ghost" data-a="${S.settings.dev ? 'devPanel' : 'settings'}">Details</button></div></div>`);
  }
  const loc = JSON.stringify(S).length / 5e6;
  if (loc > .7) out.push(`<div class="card" style="border-color:#ffb84d"><div class="row"><div style="font-size:30px">📱</div><div class="grow"><b>This phone's notebook is ${Math.round(loc * 100)}% full</b><div class="small mute">The browser limits app data to about 5 MB. Your cloud copy is safe. Export a backup, and ask Claude Code to move storage to the bigger on-device database.</div></div></div><button class="btn block" data-a="export" style="margin-top:12px">Export backup</button></div>`);
  return out.join('');
}
const devBoxHtml = () => `<button class="btn ghost block" data-a="devToggle">🛠️ Developer mode: ${S.settings.dev ? 'ON' : 'OFF'}</button>${S.settings.dev ? '<button class="btn ghost block" data-a="devPanel" style="margin-top:10px">📊 Cloud usage & diagnostics</button>' : ''}`;
function backupNudge() {
  if (!S.logs.length && !S.entries.length) return '';
  const last = S.settings.lastBackup || 0, age = Date.now() - last, since = Date.now() - (S.created || Date.now());
  if (last && age < 7 * 864e5) return '';
  if (!last && since < 3 * 864e5) return '';
  return `<div class="card"><div class="row"><div style="font-size:30px">📦</div><div class="grow"><b>Back up your data</b><div class="small mute">${last ? 'Last export was ' + Math.floor(age / 864e5) + ' days ago.' : 'You’ve never exported one.'} Save a copy to Files or iCloud. Future you will say thanks.</div></div><button class="btn sm" data-a="export">Export</button></div></div>`;
}
function timerCard() {
  const t = S.timer, tot = minsOn(today());
  if (t) { const p = !!t.pausedAt;
    return `<div class="card hero"><div class="small mute">${p ? '⏸ Paused. Breathe.' : '<span class="pulse"></span>Clock’s ticking, no pressure'}</div>
      <div class="ellip" style="font-family:var(--fh);font-size:22px;font-weight:800;margin-top:8px">${L(t.layer).i} ${esc(t.activity)}</div>
      <div class="small mute">${L(t.layer).n} · ${dur(tot)} banked today</div>
      <div class="clock" data-clock style="margin:12px 0 16px;font-size:58px">${clockStr(elapsed(t))}</div>
      <div class="row" style="gap:10px"><button class="btn grow" data-a="pause" style="background:rgba(0,0,0,.22);color:inherit;box-shadow:none">${p ? '▶ Resume' : '⏸ Pause'}</button><button class="btn grow" data-a="stop" style="background:rgba(0,0,0,.36);color:inherit;box-shadow:none">■ Finish</button></div>
      <button class="link" data-a="discard" style="margin-top:12px;color:inherit;opacity:.7;font-size:13px">Bin this session</button></div>`; }
  const rec = topActs(3);
  return `<div class="card"><div class="row between"><div><div class="small mute">Banked today</div><div class="big" style="font-size:42px">${dur(tot)}</div></div><button class="btn" data-a="pick" style="padding:17px 28px;font-size:18px">▶ Start</button></div>
    ${rec.length ? `<hr><div class="small mute" style="margin-bottom:8px">Jump back in</div><div class="chips">${rec.map(a => `<button class="chip" data-a="startAct" data-n="${esc(a.name)}">${L(a.layer).i} ${esc(a.name)}</button>`).join('')}</div>` : `<div class="small mute" style="margin-top:12px">Tap Start, pick a layer of life, then pick (or create) what you’re doing.</div>`}</div>`;
}
function actsCard(d) {
  const per = {}, all = {};
  S.logs.forEach(l => { all[l.activity] = (all[l.activity] || 0) + l.mins; if (l.date === d) per[l.activity] = (per[l.activity] || 0) + l.mins; });
  const list = [...S.activities].sort((a, b) => (per[b.name] || 0) - (per[a.name] || 0) || a.name.localeCompare(b.name));
  return `<div class="card"><h3>Your activities <a data-a="actForm">＋ New</a></h3>${list.length ? list.map(a => `<div class="item">
    <div style="width:44px;height:44px;border-radius:calc(var(--r)*.55);display:grid;place-items:center;font-size:21px;background:color-mix(in srgb,${L(a.layer).c} 22%,transparent)">${L(a.layer).i}</div>
    <div class="grow" data-a="editAct" data-n="${esc(a.name)}" style="cursor:pointer"><div class="t ellip">${esc(a.name)}</div><div class="small mute">${L(a.layer).n} · all-time ${dur(all[a.name] || 0)}</div></div>
    <b style="font-family:var(--fh);font-variant-numeric:tabular-nums">${dur(per[a.name] || 0)}</b>
    <button class="icon-btn" data-a="editAct" data-n="${esc(a.name)}" aria-label="Edit ${esc(a.name)}" style="font-size:15px">✎</button>
    <button class="play" data-a="startAct" data-n="${esc(a.name)}" aria-label="Start ${esc(a.name)}">▶</button></div>`).join('') :
    `<div class="empty"><span class="e">🌱</span>No activities yet. Make your first one, then tap ▶ to start the clock.</div>`}</div>`;
}
function targetsCard() {
  const T = S.settings.targets || {}, ks = Object.keys(LAYERS).filter(k => +T[k] > 0);
  if (!ks.length) return `<div class="card"><h3>Weekly targets <a data-a="settings">Set some</a></h3><div class="small mute">Give each layer a weekly goal. Accountability, but make it cute.</div></div>`;
  const w = weekStart(today()), m = layerMins(w, addDays(w, 6));
  return `<div class="card"><h3>Weekly targets <a data-a="settings">Edit</a></h3>${ks.map(k => { const g = T[k] * 60, p = Math.min(1, m[k] / g); return `<div class="lrow"><div class="n">${L(k).i} ${L(k).n}</div><div class="bar" style="--c:${L(k).c}"><i style="width:${p * 100}%"></i></div><div class="v" style="width:84px">${m[k] >= g ? '✓ ' : ''}${hrs(m[k])}/${T[k]}h</div></div>`; }).join('')}</div>`;
}

/* ============================================================
   VIEWS
   ============================================================ */
function vToday() {
  const d = today(), tot = minsOn(d), goal = Math.max(1, S.settings.goal) * 60;
  const tasks = tasksFor('day', d), done = tasks.filter(t => t.done).length;
  const wk = tasksFor('week', weekStart(d)), wdone = wk.filter(t => t.done).length;
  const evs = eventsOn(d), up = upcoming(d, 3), je = entriesOn(d).sort((a, b) => b.created - a.created)[0], st = streak();
  const open = tasks.filter(t => !t.done).slice(0, 5);
  const name = S.settings.name ? `, ${esc(S.settings.name.split(' ')[0])}` : '';
  const title = isBirthday() ? `Happy birthday${name}! 🎂` : `${greeting()}${name}`;
  return head(title, (isBirthday() ? 'Cake > productivity today. ' : '') + fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })) +
    `<div class="card hero"><div class="row" style="gap:18px">${ring(tot / goal, 116, 12, hrs(tot), `of ${S.settings.goal}h goal`)}
      <div class="grow"><div style="font-family:var(--fh);font-weight:800;font-size:21px;line-height:1.15">${tot >= goal ? 'Goal smashed 🔥' : tot > 0 ? 'Momentum: loading' : 'Blank slate energy'}</div>
      <div class="small mute" style="margin-top:6px">${st ? `🔥 ${st}-day streak${st > 6 ? ' (unhinged, respect)' : ''}` : 'No streak yet. Start one today.'}</div>
      <div class="small mute" style="margin-top:2px">${tasks.length ? `${done}/${tasks.length} tasks tamed` : 'No tasks. Bold strategy.'}</div></div></div></div>` +
    `<div class="quip">${quip(tot, goal)}</div>` + backupNudge() + cloudNudge() + usageNudge() + timerCard() + targetsCard() +
    `<div class="card"><h3>Today’s layers <a data-a="go" data-t="insights">Stats</a></h3>${layerBars(layerMins(d, d))}</div>` +
    `<div class="card"><h3>To-do today <a data-a="go" data-t="tasks">Open</a></h3>${open.length ? open.map(t => `<div class="item task"><button class="check" data-a="tick" data-id="${t.id}">✓</button><div class="t grow">${esc(t.text)}</div></div>`).join('') :
      `<div class="empty" style="padding:12px"><span class="e">${tasks.length ? '🎉' : '🫥'}</span>${tasks.length ? 'Everything done. Go touch grass.' : 'Nothing planned. Add one tiny task?'}</div>`}
      ${wk.length ? `<hr><div class="small mute">This week’s big goals: ${wdone}/${wk.length}</div><div class="bar" style="margin-top:8px"><i style="width:${wdone / wk.length * 100}%"></i></div>` : ''}</div>` +
    `<div class="card"><h3>Coming up <a data-a="go" data-t="plan">Calendar</a></h3>${evs.concat(up).length ? evs.concat(up).map(evRow(false)).join('') : `<div class="empty" style="padding:12px"><span class="e">🏝️</span>Nothing scheduled. Suspiciously free.</div>`}</div>` +
    `<div class="card" data-a="${je ? 'jopen' : 'jnew'}" data-id="${je ? je.id : ''}" style="cursor:pointer"><h3>Journal <a data-a="go" data-t="journal">All entries</a></h3>${je ?
      `<div class="row"><div style="font-size:34px">${je.mood != null ? MOODS[je.mood] : '📓'}</div><div class="grow small mute" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(entrySnip(je))}</div></div>` :
      `<div class="row"><div style="font-size:34px">✍️</div><div class="grow"><b>How’s the vibe?</b><div class="small mute">Tap to write. Photos, links, the whole notebook.</div></div></div>`}</div>`;
}

function evRow(showDate = true) {
  return e => `<div class="item" data-a="editEv" data-id="${e.id}" style="cursor:pointer"><div style="width:64px;flex:none"><div style="font-weight:800">${e.time ? time12(e.time) : 'All day'}</div>
    ${showDate || e.date !== today() ? `<div class="small mute">${niceDate(e.date)}</div>` : ''}</div>
    <div class="grow"><div class="t ellip">${esc(e.title)}</div>${e.note ? `<div class="small mute ellip">${esc(e.note)}</div>` : ''}</div>${e.repeat ? '<span title="Repeats">🔁</span>' : ''}${e.remind !== '' && e.remind != null ? '<span title="Reminder">🔔</span>' : ''}</div>`;
}

function vJournal() { return typeof jView === 'function' ? jView() : '<div class="empty"><span class="e">📓</span>Loading your notebook…</div>'; }

function vTime() {
  const d = ui.logDate, logs = logsOn(d), tot = minsOn(d);
  return head('Time', pick(SUBS.time, 1)) + timerCard() + actsCard(ui.logDate) +
    `<div class="row between" style="margin:4px 0 14px"><button class="icon-btn" data-a="ld" data-n="-1">‹</button>
      <div style="text-align:center"><b style="font-family:var(--fh);font-size:18px">${niceDate(d)}</b><div class="small mute">${dur(tot)} on the books</div></div><button class="icon-btn" data-a="ld" data-n="1">›</button></div>
    <div class="card"><h3>By layer</h3>${layerBars(layerMins(d, d))}</div>
    <div class="card"><h3>Entries <a data-a="logForm">＋ Add manually</a></h3>${logs.length ? logs.map(l => `<div class="item" data-a="logForm" data-id="${l.id}" style="cursor:pointer">
      <div style="width:46px;height:46px;border-radius:calc(var(--r)*.55);display:grid;place-items:center;font-size:22px;background:color-mix(in srgb,${L(l.layer).c} 22%,transparent)">${L(l.layer).i}</div>
      <div class="grow"><div class="t ellip">${esc(l.activity)}</div><div class="small mute ellip">${l.start ? new Date(l.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' : ''}${esc(l.note || L(l.layer).n)}</div></div>
      <b style="font-family:var(--fh)">${dur(l.mins)}</b></div>`).join('') : `<div class="empty"><span class="e">🕳️</span>Nothing logged. This day happened strictly off the record.</div>`}</div>`;
}

function vPlan() {
  const [y, m] = ui.cal.split('-').map(Number);
  const first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, nd = new Date(y, m, 0).getDate();
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<div class="h">${x}</div>`).join('');
  for (let i = 0; i < off; i++) { const dd = new Date(y, m - 1, 1 - (off - i)); cells += cell(ymd(dd), true); }
  for (let i = 1; i <= nd; i++) cells += cell(`${y}-${pad(m)}-${pad(i)}`, false);
  const rest = (7 - (off + nd) % 7) % 7;
  for (let i = 1; i <= rest; i++) cells += cell(ymd(new Date(y, m, i)), true);
  function cell(d, o) {
    const ev = S.events.some(e => occursOn(e, d)), j = dayJournaled(d);
    return `<button class="d ${o ? 'o' : ''} ${d === today() ? 't' : ''} ${d === ui.sel ? 's' : ''}" data-a="sel" data-d="${d}">${+d.slice(8)}<span class="dots">${ev ? '<i></i>' : ''}${j ? '<i class="j"></i>' : ''}</span></button>`;
  }
  const evs = eventsOn(ui.sel), up = upcoming(ui.sel, 5);
  return head('Plan', pick(SUBS.plan)) +
    `<div class="card"><div class="row between" style="margin-bottom:12px"><button class="icon-btn" data-a="cm" data-n="-1">‹</button>
      <b style="font-family:var(--fh);font-size:19px">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button class="icon-btn" data-a="cm" data-n="1">›</button></div><div class="cal">${cells}</div></div>
    <div class="card"><h3>${niceDate(ui.sel)} <a data-a="evForm">＋ Add event</a></h3>${evs.length ? evs.map(evRow(false)).join('') : `<div class="empty"><span class="e">🏝️</span>Nothing scheduled. Suspiciously free.</div>`}</div>
    ${up.length ? `<div class="card"><h3>After that</h3>${up.map(evRow(true)).join('')}</div>` : ''}
    <div class="card"><h3>🔔 Reminders that actually ring</h3><div class="small mute" style="margin-bottom:12px">${authed() ? (S.settings.pushOn ? 'Ringing reminders are ON for this phone. They arrive with the app closed and the phone locked.' : 'Turn this on and your phone gets a real notification at reminder time, even with the app closed.') : 'Sign in to turn on reminders that ring while your phone is locked. (Apple doesn’t let web apps ring on their own, so the cloud does it for us.)'}</div>
      ${authed() ? `<button class="btn block" data-a="enablePush">${S.settings.pushOn ? '🔔 Re-check permission' : '🔔 Turn on ringing reminders'}</button><button class="btn ghost block" data-a="testPush" style="margin-top:10px">Send a test ring</button>` : `<button class="btn block" data-a="account">Sign in / Create account</button>`}
      ${authed() ? '<button class="btn ghost block" data-a="doctor" style="margin-top:10px">🩺 Notification Doctor (fixes problems)</button>' : ''}
      <button class="btn ghost block" data-a="icsAll" style="margin-top:10px">Also send to iPhone Calendar</button></div>`;
}

function vTasks() {
  const isDay = ui.taskScope === 'day';
  const key = isDay ? ui.taskDate : ui.taskWeek;
  const list = tasksFor(ui.taskScope, key).sort((a, b) => a.done - b.done || a.order - b.order);
  const done = list.filter(t => t.done).length;
  const stale = S.tasks.filter(t => t.scope === ui.taskScope && !t.done && t.key < (isDay ? today() : weekStart(today())));
  const canCarry = stale.length && key === (isDay ? today() : weekStart(today()));
  const label = isDay ? niceDate(key) : (key === weekStart(today()) ? 'This week' : `Week of ${fmt(key, { day: 'numeric', month: 'short' })}`);
  const sub = isDay ? fmt(key, { weekday: 'long', day: 'numeric', month: 'long' }) : `${fmt(key, { day: 'numeric', month: 'short' })} – ${fmt(addDays(key, 6), { day: 'numeric', month: 'short' })}`;
  const allDone = list.length && done === list.length;
  return head('Tasks', pick(SUBS.tasks)) +
    `<div class="seg"><button data-a="scope" data-s="day" class="${isDay ? 'on' : ''}">Daily</button><button data-a="scope" data-s="week" class="${!isDay ? 'on' : ''}">Weekly</button></div>
    <div class="row between" style="margin-bottom:14px"><button class="icon-btn" data-a="tn" data-n="-1">‹</button>
      <div style="text-align:center"><b style="font-family:var(--fh);font-size:18px">${label}</b><div class="small mute">${sub}</div></div><button class="icon-btn" data-a="tn" data-n="1">›</button></div>
    <div class="card"><div class="row between" style="margin-bottom:10px"><b>${allDone ? 'All done. Legend.' : `${done}/${list.length} tamed`}</b><span class="small mute">${list.length ? Math.round(done / list.length * 100) : 0}%</span></div>
      <div class="bar"><i style="width:${list.length ? done / list.length * 100 : 0}%"></i></div></div>
    <div class="card">${list.length ? list.map(t => `<div class="item task ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : ''}" data-a="tick" data-id="${t.id}">✓</button>
      <div class="t grow" data-a="editTask" data-id="${t.id}" style="cursor:pointer">${esc(t.text)}</div><button class="icon-btn" data-a="delTask" data-id="${t.id}" aria-label="Delete">✕</button></div>`).join('') :
      `<div class="empty"><span class="e">${isDay ? '🫥' : '🎯'}</span>${isDay ? 'Nothing planned. Bold strategy.<br>Add one tiny task?' : 'Set 3–5 big goals for the week.<br>Dream big, schedule bigger.'}</div>`}
      <form class="add" data-form="task"><input type="text" name="text" placeholder="${isDay ? 'Add something to conquer…' : 'Add a goal for this week…'}" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">Add</button></form></div>
    ${canCarry ? `<button class="btn ghost block" data-a="carry">↪ Drag ${stale.length} unfinished ${stale.length > 1 ? 'tasks' : 'task'} here (no shame)</button>` : ''}`;
}

function vInsights() {
  const n = ui.range, days = rangeDays(n), a = days[0], b = days[n - 1];
  const m = layerMins(a, b), tot = Object.values(m).reduce((x, y) => x + y, 0);
  const per = days.map(minsOn), activeN = per.filter(x => x > 0).length;
  const goal = S.settings.goal * 60;
  const ac = {}; S.logs.forEach(l => { if (l.date >= a && l.date <= b) { ac[l.activity] = ac[l.activity] || { m: 0, layer: l.layer }; ac[l.activity].m += l.mins; } });
  const topA = Object.entries(ac).sort((x, y) => y[1].m - x[1].m).slice(0, 6);
  const tk = S.tasks.filter(t => t.scope === 'day' && t.key >= a && t.key <= b);
  const tdone = tk.filter(t => t.done).length;
  const moods = days.map(dayMood);
  const mv = moods.filter(x => x != null);
  const jn = days.filter(dayJournaled).length;
  return head('Stats', pick(SUBS.insights)) +
    `<div class="seg">${[[7, '7 days'], [30, '30 days'], [90, '90 days']].map(([v, t]) => `<button data-a="range" data-n="${v}" class="${n === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="grid2" style="margin-bottom:14px">
      <div class="card hero" style="margin:0"><div class="small mute">Hours logged</div><div class="big">${hrs(tot)}</div><div class="small mute" style="margin-top:6px">${activeN} of ${n} days showed up</div></div>
      <div class="card" style="margin:0"><div class="small mute">Daily average</div><div class="big">${hrs(tot / n)}</div><div class="small mute" style="margin-top:6px">goal: ${S.settings.goal}h</div></div></div>
    ${targetsCard()}
    <div class="card"><h3>Hours per day</h3>${tot ? barChart(days, goal) : `<div class="empty"><span class="e">📉</span>Not enough data to judge you yet.<br>Give it a day.</div>`}</div>
    <div class="card"><h3>Life layers</h3>${tot ? `<div class="row" style="gap:18px;align-items:flex-start">${donut(m, tot)}<div class="grow">${Object.keys(LAYERS).map(k => `<div class="row small" style="margin:7px 0"><i style="width:10px;height:10px;border-radius:50%;background:${L(k).c};flex:none"></i><span class="grow">${L(k).n}</span><b>${hrs(m[k])}</b><span class="mute" style="width:38px;text-align:right">${Math.round(m[k] / tot * 100)}%</span></div>`).join('')}</div></div>` : `<div class="empty"><span class="e">🍩</span>The donut chart is hungry for data.</div>`}</div>
    ${topA.length ? `<div class="card"><h3>Your greatest hits</h3>${topA.map(([k, v]) => `<div class="lrow"><div class="n" style="width:120px">${L(v.layer).i} <span class="ellip">${esc(k)}</span></div><div class="bar" style="--c:${L(v.layer).c}"><i style="width:${v.m / topA[0][1].m * 100}%"></i></div><div class="v">${dur(v.m)}</div></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Consistency · last 12 weeks</h3>${heatmap()}</div>
    <div class="card"><h3>Mind & habits</h3><div class="grid2"><div><div class="big" style="font-size:28px">🔥 ${streak()}</div><div class="small mute">day streak</div></div>
      <div><div class="big" style="font-size:28px">${jn}/${n}</div><div class="small mute">days journaled</div></div>
      <div style="margin-top:10px"><div class="big" style="font-size:28px">${tk.length ? Math.round(tdone / tk.length * 100) + '%' : '—'}</div><div class="small mute">tasks tamed</div></div>
      <div style="margin-top:10px"><div class="big" style="font-size:28px">${mv.length ? MOODS[Math.round(mv.reduce((x, y) => x + y, 0) / mv.length)] : '—'}</div><div class="small mute">average mood</div></div></div>
      ${mv.length > 1 ? `<hr>${moodLine(moods)}` : ''}</div>
    ${S.settings.dob ? `<div class="card"><h3>🌍 Life so far</h3><div class="grid2"><div><div class="big" style="font-size:28px">${Math.floor((Date.now() - parse(S.settings.dob)) / 864e5).toLocaleString()}</div><div class="small mute">days on this planet</div></div><div><div class="big" style="font-size:28px">${Math.floor((Date.now() - parse(S.settings.dob)) / 6048e5).toLocaleString()}</div><div class="small mute">weeks of main-character time</div></div></div></div>` : ''}
    <div class="card"><h3>🧭 Honest coach notes</h3>${coach(m, tot, per, n, tk, tdone, jn)}</div>`;
}
function heatmap() {
  const end = addDays(weekStart(today()), 6), start = addDays(end, -83), goal = S.settings.goal * 60;
  let cells = '';
  for (let i = 0; i < 84; i++) {
    const d = addDays(start, i), m = d > today() ? -1 : minsOn(d), lv = m < 0 ? -1 : m === 0 ? 0 : m < goal * .34 ? 1 : m < goal * .67 ? 2 : m < goal ? 3 : 4;
    cells += `<i class="h${lv}" title="${d}: ${m > 0 ? dur(m) : 'nothing'}"></i>`;
  }
  return `<div class="heat">${cells}</div><div class="small mute" style="margin-top:10px;display:flex;justify-content:space-between"><span>Darker = closer to your ${S.settings.goal}h goal</span><span>${S.logs.length ? Object.keys(S.logs.reduce((o, l) => (o[l.date] = 1, o), {})).length : 0} days logged ever</span></div>`;
}
function barChart(days, goal) {
  const W = 340, H = 140, pb = 18, n = days.length, bw = W / n;
  const mx = Math.max(60, goal, ...days.map(minsOn)), sc = (H - pb - 8) / mx;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Hours per day">`;
  s += `<line x1="0" x2="${W}" y1="${H - pb - goal * sc}" y2="${H - pb - goal * sc}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="4 4"/>`;
  days.forEach((d, i) => {
    let y = H - pb; const x = i * bw + bw * .14, w = bw * .72;
    const lm = {}; logsOn(d).forEach(l => lm[l.layer] = (lm[l.layer] || 0) + l.mins);
    Object.keys(LAYERS).forEach(k => { if (lm[k]) { const h = lm[k] * sc; y -= h; s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(4, w / 3)}" fill="${L(k).c}"/>`; } });
    const lab = n <= 7 ? fmt(d, { weekday: 'narrow' }) : (i % Math.ceil(n / 6) === 0 ? +d.slice(8) : '');
    if (lab !== '') s += `<text x="${x + w / 2}" y="${H - 4}" text-anchor="middle">${lab}</text>`;
  });
  return s + `<text x="${W}" y="${H - pb - goal * sc - 3}" text-anchor="end">goal</text></svg>`;
}
function donut(m, tot) {
  const r = 48, C = 2 * Math.PI * r; let off = 0;
  const segs = Object.keys(LAYERS).filter(k => m[k] > 0).map(k => { const len = m[k] / tot * C, el = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${L(k).c}" stroke-width="16" stroke-dasharray="${Math.max(0, len - 1.5)} ${C - Math.max(0, len - 1.5)}" stroke-dashoffset="${-off}"/>`; off += len; return el; }).join('');
  return `<svg viewBox="0 0 120 120" width="118" height="118" style="flex:none;transform:rotate(-90deg)">${segs}</svg>`;
}
function moodLine(moods) {
  const W = 300, H = 50, n = moods.length; let pts = [];
  moods.forEach((v, i) => { if (v != null) pts.push([i / Math.max(1, n - 1) * W, H - 6 - v / 4 * (H - 12)]); });
  return `<div class="small mute" style="margin-bottom:4px">Mood trend</div><svg viewBox="0 0 ${W} ${H}" width="100%"><polyline fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => p.join(',')).join(' ')}"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--acc2)"/>`).join('')}</svg>`;
}
function coach(m, tot, per, n, tk, tdone, jn) {
  const notes = [];
  if (!tot) notes.push('📌 Nothing to analyse yet. Start one timer today, even for 20 minutes. I can’t roast data that doesn’t exist.');
  else {
    const ks = Object.keys(LAYERS).filter(k => k !== 'rest').sort((a, b) => m[b] - m[a]);
    notes.push(`${L(ks[0]).i} <b>${L(ks[0]).n}</b> took ${Math.round(m[ks[0]] / tot * 100)}% of your time. Someone’s got a favourite child.`);
    const lows = ['body', 'mind', 'social'].filter(k => m[k] / tot < .08);
    if (lows.length) notes.push(`⚖️ ${lows.map(k => L(k).i + ' ' + L(k).n).join(', ')} barely showed up. They’d like a word. A 20-minute block each would calm things down.`);
    const best = per.indexOf(Math.max(...per)); notes.push(`🏆 Peak day: ${fmt(rangeDays(n)[best], { weekday: 'long', day: 'numeric', month: 'short' })} at ${dur(per[best])}. Do that again, but on purpose.`);
    const hit = per.filter(x => x >= S.settings.goal * 60).length, pc = hit / n;
    notes.push(`🎯 Goal hit on ${hit} of ${n} days. ${pc >= .7 ? 'Overachiever energy. Hydrate.' : pc >= .3 ? 'Solid. Room to flex.' : 'The goal is feeling a bit lonely.'}`);
    if (m.rest / tot < .05 && tot / n > 300) notes.push('😴 Barely any Rest logged. Sleeping is not a character flaw.');
  }
  if (tk.length) notes.push(`✅ ${tdone}/${tk.length} daily tasks finished (${Math.round(tdone / tk.length * 100)}%).${tdone / tk.length < .5 ? ' Maybe plan fewer. Ambition ≠ capacity.' : ' Chef’s kiss.'}`);
  if (jn / n < .4) notes.push('📓 The journal is gathering dust. Two lines a night is all it asks.');
  return notes.map(x => `<div class="item" style="align-items:flex-start;font-size:14.5px;line-height:1.5">${x}</div>`).join('');
}

/* ============================================================
   RENDER / NAV
   ============================================================ */
const VIEWS = { today: vToday, journal: vJournal, time: vTime, plan: vPlan, tasks: vTasks, insights: vInsights };
function renderTabs() {
  const open = S.tasks.filter(t => t.scope === 'day' && t.key === today() && !t.done).length;
  $('#tabs').innerHTML = TABS.map(([k, n]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-a="go" data-t="${k}"><span class="ic">${ICON[k]}</span>${n}${k === 'tasks' && open ? `<span class="badge">${open}</span>` : ''}</button>`).join('');
}
function render(opt = {}) {
  const v = $('#view'), y = window.scrollY;
  v.innerHTML = VIEWS[ui.tab]();
  v.className = 'view' + (opt.dir ? (opt.dir > 0 ? ' fromR' : ' fromL') : '');
  v.style.animation = opt.still ? 'none' : '';
  window.scrollTo(0, opt.still ? y : 0);
  renderTabs();
  $$('textarea').forEach(autoGrow);
  if (typeof afterRender === 'function') afterRender();
}
function go(t) {
  if (t === ui.tab) return;
  const dir = TABS.findIndex(x => x[0] === t) - TABS.findIndex(x => x[0] === ui.tab);
  ui.tab = t; render({ dir: Math.sign(dir) });
  if (navigator.vibrate) navigator.vibrate(5);
}
function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, parseInt(getComputedStyle(t).minHeight) || 0) + 'px'; }

/* ============================================================
   TIMER & FORMS
   ============================================================ */
function startTimer(name, layer) {
  if (S.timer) stopTimer(true);
  S.timer = { start: Date.now(), activity: name, layer, paused: 0, pausedAt: null }; save(); render({ still: true });
  if (typeof timerPush === 'function') timerPush('start', S.timer);
  toast(`▶ ${name}. Clock’s ticking, no pressure.`);
}
function stopTimer(silent) {
  const t = S.timer; if (!t) return;
  const ms = elapsed(t);
  if (ms < 30000) { if (typeof timerPush === 'function') timerPush('discard', t); S.timer = null; save(); if (!silent) { toast('Under 30 seconds. Too short to count, so I binned it.'); render({ still: true }); } return; }
  const mins = Math.max(1, Math.round(ms / 60000));
  S.logs.push({ id: uid(), date: ymd(new Date(t.start)), start: t.start, mins, activity: t.activity, layer: t.layer, note: '' });
  if (typeof timerPush === 'function' && !silent) timerPush('stop', t, { mins });
  S.timer = null; save();
  if (!silent) { toast(`✔ ${dur(mins)} of ${L(t.layer).n} banked. Nice.`); render({ still: true }); }
}
function pauseTimer() {
  const t = S.timer; if (!t) return;
  if (t.pausedAt) { t.paused = (t.paused || 0) + (Date.now() - t.pausedAt); t.pausedAt = null; toast('▶ Back at it.'); if (typeof timerPush === 'function') timerPush('resume', t); }
  else { t.pausedAt = Date.now(); toast('⏸ Paused. The clock waits for you.'); if (typeof timerPush === 'function') timerPush('pause', t); }
  save(); render({ still: true });
}
function ensureActivity(name, layer) {
  const f = S.activities.find(a => a.name.toLowerCase() === name.toLowerCase());
  if (f) { f.layer = layer; return f.name; }
  S.activities.push({ name, layer }); return name;
}
const layerPicker = cur => `<div class="chips" id="layers">${Object.keys(LAYERS).map(k => `<label class="pick lay" style="--c:${L(k).c}"><input type="radio" name="layer" value="${k}" ${k === cur ? 'checked' : ''}><span>${L(k).i} ${L(k).n}</span></label>`).join('')}</div>`;
const actList = () => `<datalist id="acts">${S.activities.map(a => `<option value="${esc(a.name)}">`).join('')}</datalist>`;

function layerTiles() {
  const d = today(), m = layerMins(d, d);
  return `<div class="tiles">${Object.keys(LAYERS).map(k => { const n = S.activities.filter(a => a.layer === k).length;
    return `<button class="tile" style="--c:${L(k).c}" data-a="pickLayer" data-l="${k}"><span class="ti">${L(k).i}</span><b>${L(k).n}</b><small>${m[k] ? dur(m[k]) + ' today' : n ? n + (n > 1 ? ' activities' : ' activity') : 'nothing yet'}</small></button>`; }).join('')}</div>`;
}
function startForm() { sheet(`<h2>What are we up to?</h2><p class="lead">Pick a layer of life first. Then pick what you’re actually doing.</p>${layerTiles()}`); }
function pickerLayer(k) {
  const sb = $('#sheet .sb'); if (!sb) return;
  const d = today(), per = {}; S.logs.forEach(l => { if (l.date === d) per[l.activity] = (per[l.activity] || 0) + l.mins; });
  const acts = S.activities.filter(a => a.layer === k);
  sb.innerHTML = `<button class="link" data-a="pickBack" style="margin-bottom:4px">‹ All layers</button><h2>${L(k).i} ${L(k).n}</h2><p class="lead">Tap one to start the clock.</p>
    ${acts.length ? acts.map(a => `<button class="pickrow" style="--c:${L(k).c}" data-a="startAct" data-n="${esc(a.name)}"><span class="grow t ellip">${esc(a.name)}</span><span class="small mute">${per[a.name] ? dur(per[a.name]) + ' today' : ''}</span><span class="go">▶</span></button>`).join('') :
      `<div class="empty" style="padding:14px"><span class="e">🌱</span>No ${L(k).n} activities yet. Make the first one below.</div>`}
    <form data-form="pickNew" data-l="${k}" class="add" style="margin-top:16px"><input type="text" name="activity" placeholder="＋ New ${L(k).n} activity" autocomplete="off" required><button class="btn" type="submit">Start</button></form>`;
  sb.scrollTop = 0;
}
function editActForm(name) {
  const a = S.activities.find(x => x.name === name); if (!a) return;
  const n = S.logs.filter(l => l.activity === name).length;
  sheet(`<h2>Edit activity</h2><p class="lead">Rename it, or move it to the right layer of life.</p><form data-form="editact" data-n="${esc(name)}">
    <label class="f"><span>Name</span><input type="text" name="activity" value="${esc(a.name)}" required autocomplete="off"></label>
    <label class="f"><span>Layer of life</span></label>${layerPicker(a.layer)}
    <label class="row" style="gap:12px;margin:18px 0 6px;cursor:pointer"><input type="checkbox" name="move" checked style="width:24px;height:24px;flex:none;accent-color:var(--acc)"><span class="small">Also move its <b>${n}</b> past session${n === 1 ? '' : 's'} to this layer, so your stats stay correct</span></label>
    <button class="btn block" type="submit" style="margin-top:16px">Save changes</button>
    <button class="btn danger block" type="button" data-a="delAct" data-n="${esc(name)}" style="margin-top:10px">Delete this activity…</button></form>`);
}
function actForm(layer) {
  sheet(`<h2>New activity</h2><p class="lead">Name the thing, pick its layer. It shows up in your lists forever (or until you delete it).</p><form data-form="newact">
    <label class="f"><span>Activity name</span><input type="text" name="activity" placeholder="Organic chem, Pilates, Guitar…" required autocomplete="off"></label>
    <label class="f"><span>Which layer of life?</span></label>${layerPicker(layer || 'study')}
    <button class="btn block" type="submit" name="go" value="start" style="margin-top:20px">Create & start the clock</button>
    <button class="btn ghost block" type="submit" name="go" value="save" style="margin-top:10px">Just create it</button></form>`);
}
function logForm(id) {
  const l = id ? S.logs.find(x => x.id === id) : null;
  sheet(`<h2>${l ? 'Edit entry' : 'Log time you forgot to track'}</h2><p class="lead">${l ? 'Fix the record. We won’t tell.' : 'No judgment. Just honest accounting.'}</p><form data-form="log" data-id="${id || ''}">${actList()}
    <label class="f"><span>Activity</span><input type="text" name="activity" list="acts" value="${esc(l?.activity || '')}" placeholder="What did you do?" required autocomplete="off"></label>
    <label class="f"><span>Layer of life</span></label>${layerPicker(l?.layer || 'study')}
    <div class="grid2" style="margin-top:16px"><label class="f"><span>Hours</span><input type="number" name="h" min="0" max="24" inputmode="numeric" value="${l ? Math.floor(l.mins / 60) : 1}"></label>
    <label class="f"><span>Minutes</span><input type="number" name="m" min="0" max="59" inputmode="numeric" value="${l ? l.mins % 60 : 0}"></label></div>
    <label class="f"><span>Date</span><input type="date" name="date" value="${l?.date || ui.logDate}"></label>
    <label class="f"><span>Note (optional)</span><input type="text" name="note" value="${esc(l?.note || '')}" placeholder="Any plot twists?"></label>
    <button class="btn block" type="submit">${l ? 'Save changes' : 'Add it'}</button>
    ${l ? `<button class="btn danger block" type="button" data-a="delLog" data-id="${id}" style="margin-top:10px">Delete entry</button>` : ''}</form>`);
}
function evForm(id) {
  const e = id ? S.events.find(x => x.id === id) : null;
  const R = [['', 'No reminder'], ['0', 'At time of event'], ['10', '10 minutes before'], ['30', '30 minutes before'], ['60', '1 hour before'], ['1440', '1 day before']];
  sheet(`<h2>${e ? 'Edit event' : 'New event'}</h2><p class="lead">${e ? 'Plans change. Allegedly.' : 'Put it in the calendar before you forget it exists.'}</p><form data-form="ev" data-id="${id || ''}">
    <label class="f"><span>What is it?</span><input type="text" name="title" value="${esc(e?.title || '')}" placeholder="Exam, dentist, call mom…" required autocomplete="off"></label>
    <div class="grid2"><label class="f"><span>Date</span><input type="date" name="date" value="${e?.date || ui.sel}" required></label>
    <label class="f"><span>Time (optional)</span><input type="time" name="time" value="${e?.time || ''}"></label></div>
    <label class="f"><span>Nag me</span><select name="remind">${R.map(([v, t]) => `<option value="${v}" ${String(e ? e.remind ?? '' : '10') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span>Repeat</span><select name="repeat">${Object.entries(REPEATS).map(([v, t]) => `<option value="${v}" ${(e?.repeat || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span>Note</span><input type="text" name="note" value="${esc(e?.note || '')}" placeholder="Optional"></label>
    <button class="btn block" type="submit">${e ? 'Save changes' : 'Lock it in'}</button>
    ${e ? `<button class="btn ghost block" type="button" data-a="ics" data-id="${id}" style="margin-top:10px">📲 Add to iPhone Calendar</button>
    <button class="btn danger block" type="button" data-a="delEv" data-id="${id}" style="margin-top:10px">Delete event</button>` : ''}</form>`);
}
const actRow = a => `<div class="item"><span class="tag" style="--c:${L(a.layer).c}">${L(a.layer).i} ${L(a.layer).n}</span><div class="grow t ellip" data-a="editAct" data-n="${esc(a.name)}" style="cursor:pointer">${esc(a.name)} <span class="mute small">✎</span></div><button class="icon-btn" data-a="delAct" data-n="${esc(a.name)}" aria-label="Remove">✕</button></div>`;
async function fillSafety(w) {
  if (typeof updateCloudUI === 'function') updateCloudUI();
  const per = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => false) : false;
  const keys = (await IDB.keys()).filter(k => String(k).startsWith('snap-')).sort().reverse().slice(0, 7);
  const p = $('#persist', w), sn = $('#snaps', w); if (!p) return;
  p.innerHTML = `Everything is saved <b>twice</b> on this phone (main storage + a hidden second copy), plus a daily snapshot kept for 30 days. Storage protection: <b>${per ? 'locked in 🔒' : 'standard (iOS rarely clears it)'}</b>. For true forever, export a backup to Files/iCloud.`;
  sn.innerHTML = keys.length ? `<div class="small mute" style="margin-bottom:6px">Time machine — restore a daily snapshot:</div><div class="chips">${keys.map(k => `<button class="chip" data-a="snap" data-k="${k}">↶ ${fmt(String(k).slice(5), { day: 'numeric', month: 'short' })}</button>`).join('')}</div>` : '';
}
function settingsSheet() {
  const s = S.settings;
  fillSafety(sheet(`<h2>Settings</h2><p class="lead">Tweak things. Nothing here leaves your phone.</p>
    <label class="f"><span>Your name</span><input type="text" id="set-name" value="${esc(s.name)}" placeholder="What should I call you?"></label>
    <label class="f"><span>Birthday</span><input type="date" id="set-dob" max="${today()}" value="${esc(s.dob || '')}"></label>
    <label class="f"><span>Daily focus goal (hours)</span><input type="number" id="set-goal" min="1" max="16" step="0.5" inputmode="decimal" value="${s.goal}"></label>
    <label class="f"><span>Weekly hours per layer (blank = no pressure)</span></label>
    <div class="grid2" style="margin-bottom:14px">${Object.keys(LAYERS).map(k => `<label class="row" style="gap:8px"><span style="width:78px;font-size:14px">${L(k).i} ${L(k).n}</span><input type="number" min="0" max="100" step="0.5" inputmode="decimal" data-tg="${k}" value="${(s.targets || {})[k] || ''}" placeholder="0"></label>`).join('')}</div>
    <label class="f"><span>Your activities</span></label>
    <button class="btn ghost block" data-a="deleted" style="margin-bottom:10px">♻️ Recently deleted activities${(S.trash || []).length ? ' (' + S.trash.length + ')' : ''}</button>
    <div id="actmgr">${S.activities.length ? S.activities.map(actRow).join('') : '<div class="small mute" style="margin-bottom:8px">None yet. Create one from the Today or Time tab.</div>'}</div>
    <label class="f" style="margin-top:18px"><span>Theme</span></label><div class="themes" id="themes">${THEMES.map(t => `<button class="theme ${s.theme === t.id ? 'on' : ''}" data-a="theme" data-id="${t.id}" style="background:${t.bg};color:${t.fg}"><b>${t.n}</b><small>${t.d}</small><div class="sw">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`).join('')}</div>
    <hr><label class="f"><span>Cloud account</span></label>
    <div id="cloudstat" class="small mute" style="margin-bottom:10px"></div>
    ${authed() ? `<div class="grid2"><button class="btn ghost" data-a="syncNow">☁️ Sync now</button><button class="btn ghost" data-a="signOut">Sign out</button></div>
    <div class="grid2" style="margin-top:10px"><button class="btn ghost" data-a="enablePush">${S.settings.pushOn ? '🔔 Reminders ON' : '🔔 Enable ringing reminders'}</button><button class="btn ghost" data-a="testPush">Send a test ring</button></div>
    <button class="btn ghost block" data-a="doctor" style="margin-top:10px">🩺 Notification Doctor</button>
    <label class="f" style="margin-top:14px"><span>Running timer on your lock screen</span></label>
    <button class="btn ghost block" data-a="timerNotif">Timer notifications: ${S.settings.timerNotif === false ? 'OFF' : 'ON'}</button>
    <label class="f" style="margin-top:10px"><span>Check-in nudge while a timer runs</span><select id="set-tcheck">${[[0, 'Never'], [30, 'Every 30 min'], [60, 'Every 60 min'], [90, 'Every 90 min']].map(([v, t]) => `<option value="${v}" ${(S.settings.timerCheck == null ? 60 : S.settings.timerCheck) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : `<div class="small mute" style="margin-bottom:10px">Not signed in. Your data lives only on this phone.</div><button class="btn block" data-a="account">☁️ Create account / Sign in</button>`}
    <label class="f" style="margin-top:18px"><span>Developer</span></label>
    <div id="devbox">${devBoxHtml()}</div>
    <label class="f" style="margin-top:18px"><span>Safety net</span></label>
    <div class="small mute" id="persist" style="margin-bottom:10px">Checking…</div>
    <div id="snaps"></div>
    <label class="f" style="margin-top:14px"><span>Your data</span></label>
    <div class="small mute" style="margin-bottom:12px">Lives only on this phone. ${s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString() : '<b>No backup yet.</b> Export one now and then (save to Files / iCloud Drive). Future you will be grateful.'}</div>
    <div class="grid2"><button class="btn ghost" data-a="export">⬇ Export backup</button><button class="btn ghost" data-a="import">⬆ Import backup</button></div>
    <input type="file" id="imp" accept="application/json,.json" hidden>
    <button class="btn ghost block" data-a="tour" style="margin-top:12px">▶ Replay the intro tour</button>
    <button class="btn danger block" data-a="wipe" style="margin-top:12px">Erase everything</button>
    <div class="small mute" style="text-align:center;margin-top:18px">Growth · build v13 · made with questionable amounts of coffee</div>`));
}

/* ============================================================
   ICS (send events to the real iPhone Calendar, with alarms)
   ============================================================ */
function icsFor(list) {
  const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Growth//EN', 'CALSCALE:GREGORIAN'];
  list.forEach(ev => {
    const d = ev.date.replace(/-/g, '');
    out.push('BEGIN:VEVENT', `UID:${ev.id}@growth-app`, `DTSTAMP:${stamp}`, `SUMMARY:${e(ev.title)}`);
    if (ev.note) out.push(`DESCRIPTION:${e(ev.note)}`);
    if (ev.time) {
      const st = parse(ev.date); const [h, m] = ev.time.split(':').map(Number); st.setHours(h, m);
      const en = new Date(st.getTime() + 3600000);
      const f = x => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
      out.push(`DTSTART:${f(st)}`, `DTEND:${f(en)}`);
    } else out.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(ev.date, 1).replace(/-/g, '')}`);
    if (ev.remind !== '' && ev.remind != null) out.push('BEGIN:VALARM', ev.time ? `TRIGGER:-PT${+ev.remind}M` : 'TRIGGER:PT9H', 'ACTION:DISPLAY', `DESCRIPTION:${e(ev.title)}`, 'END:VALARM');
    const rr = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY' }[ev.repeat];
    if (rr) out.push(`RRULE:${rr}`);
    out.push('END:VEVENT');
  });
  out.push('END:VCALENDAR');
  return out.join('\r\n');
}
async function shareFile(name, text, mime) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000); return true;
}

/* ============================================================
   REMINDERS (while the app is open)
   ============================================================ */
function checkReminders() {
  const now = Date.now();
  [today(), addDays(today(), 1)].forEach(day => eventsOn(day).forEach(ev => {
    if (ev.remind === '' || ev.remind == null) return;
    const st = parse(day); if (ev.time) { const [h, m] = ev.time.split(':').map(Number); st.setHours(h, m); } else st.setHours(9, 0);
    const fire = st.getTime() - (ev.time ? +ev.remind * 60000 : 0), k = ev.id + ':' + ev.remind + ':' + day + ev.time;
    if (now >= fire && now < st.getTime() + 2 * 3600000 && !S.notified[k]) {
      S.notified[k] = 1; save();
      toast(`🔔 ${ev.title}${ev.time ? ' · ' + time12(ev.time) : ' · today'}. Don’t be late.`); if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      try { if (window.Notification && Notification.permission === 'granted') new Notification(ev.title, { body: ev.time ? time12(ev.time) : 'Today' }); } catch { }
    }
  }));
}

/* ============================================================
   ACTIONS (click delegation)
   ============================================================ */
const A = {
  go: t => go(t.dataset.t),
  tour: () => { closeSheet(true); startOnboarding(true); },
  settings: () => settingsSheet(), closeSheet: () => closeSheet(),
  quick: t => { const a = S.activities.find(x => x.name === t.dataset.n); if (a) startTimer(a.name, a.layer); },
  addIdea: t => { ensureActivity(t.dataset.n, t.dataset.l); save(); render({ still: true }); toast(`Added “${t.dataset.n}”. Tap it to start the clock.`); },
  delAct: t => {
    const a = S.activities.find(x => x.name === t.dataset.n); if (!a) return;
    if (!confirm(`Delete “${a.name}”?\n\nYour logged sessions stay. You can bring this activity back from Settings → Recently deleted.`)) return;
    S.trash = S.trash || []; S.trash.push({ id: uid(), kind: 'activity', name: a.name, layer: a.layer, at: Date.now() });
    S.activities = S.activities.filter(x => x.name !== a.name); save(); const it = t.closest('.item'); if (it) it.remove(); if (t.closest('form')) closeSheet(); render({ still: true });
    toast(`Deleted “${a.name}”. Undo it in Settings → Recently deleted.`);
  },
  pick: () => startForm(), startForm: () => startForm(), editAct: t => editActForm(t.dataset.n),
  pickLayer: t => pickerLayer(t.dataset.l), pickBack: () => { const sb = $('#sheet .sb'); if (sb) sb.innerHTML = `<h2>What are we up to?</h2><p class="lead">Pick a layer of life first. Then pick what you’re actually doing.</p>${layerTiles()}`; },
  startAct: t => { const a = S.activities.find(x => x.name === t.dataset.n); if (a) { closeSheet(); startTimer(a.name, a.layer); } },
  actForm: () => actForm(), pause: () => pauseTimer(),
  snap: async t => { const raw = await IDB.get(t.dataset.k); if (!raw) return toast('Snapshot not found.'); if (!confirm('Restore your data to the snapshot from ' + t.dataset.k.slice(5) + '? Current data will be replaced.')) return; S = hydrate(JSON.parse(raw)); save(); closeSheet(); render(); toast('⏪ Time travel complete.'); },
  stop: () => stopTimer(), discard: () => { if (confirm('Bin this running timer without saving?')) { if (typeof timerPush === 'function') timerPush('discard', S.timer); S.timer = null; save(); render({ still: true }); } },
  logForm: t => logForm(t.dataset.id),
  delLog: t => { if (confirm('Delete this entry?')) { S.logs = S.logs.filter(l => l.id !== t.dataset.id); save(); closeSheet(); render({ still: true }); toast('Gone. Like it never happened.'); } },
  ld: t => { ui.logDate = addDays(ui.logDate, +t.dataset.n); render({ dir: +t.dataset.n }); },
  sel: t => { ui.sel = t.dataset.d; ui.cal = ui.sel.slice(0, 7); render({ still: true }); },
  cm: t => { const [y, m] = ui.cal.split('-').map(Number); const d = new Date(y, m - 1 + +t.dataset.n, 1); ui.cal = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; render({ dir: +t.dataset.n }); },
  evForm: () => evForm(), editEv: t => evForm(t.dataset.id),
  delEv: t => { if (confirm('Delete this event?')) { S.events = S.events.filter(e => e.id !== t.dataset.id); save(); closeSheet(); render({ still: true }); } },
  ics: t => { const e = S.events.find(x => x.id === t.dataset.id); if (e) shareFile(`${e.title.replace(/[^\w ]+/g, '').trim() || 'event'}.ics`, icsFor([e]), 'text/calendar'); },
  icsAll: () => { if (!S.events.length) return toast('No events yet. Nothing to send.'); shareFile('growth-events.ics', icsFor(S.events), 'text/calendar'); },
  scope: t => { ui.taskScope = t.dataset.s; render({ still: true }); },
  tn: t => { const n = +t.dataset.n; if (ui.taskScope === 'day') ui.taskDate = addDays(ui.taskDate, n); else ui.taskWeek = addDays(ui.taskWeek, 7 * n); render({ dir: n }); },
  tick: t => { const x = S.tasks.find(k => k.id === t.dataset.id); if (!x) return; x.done = !x.done; save(); if (x.done) { burst(t); toast(rnd(POP)); if (navigator.vibrate) navigator.vibrate(8); } setTimeout(() => render({ still: true }), x.done ? 350 : 0); },
  delTask: t => { S.tasks = S.tasks.filter(k => k.id !== t.dataset.id); save(); render({ still: true }); },
  editTask: t => { const x = S.tasks.find(k => k.id === t.dataset.id); const v = x && prompt('Edit task', x.text); if (v && v.trim()) { x.text = v.trim(); save(); render({ still: true }); } },
  carry: () => { const key = ui.taskScope === 'day' ? today() : weekStart(today()); S.tasks.forEach(t => { if (t.scope === ui.taskScope && !t.done && t.key < key) t.key = key; }); save(); render({ still: true }); toast('Dragged over. Fresh start.'); },
  range: t => { ui.range = +t.dataset.n; render({ still: true }); },
  theme: t => { S.settings.theme = t.dataset.id; save(); applyTheme(t.dataset.id); $$('.theme').forEach(b => b.classList.toggle('on', b.dataset.id === t.dataset.id)); },
  export: async () => { S.settings.lastBackup = Date.now(); save(); await shareFile(`growth-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); },
  import: () => $('#imp').click(),
  wipe: () => { if (confirm('Erase ALL journal, time, events and tasks from this phone?') && confirm('This cannot be undone. Really erase?')) { const th = S.settings.theme; S = DEF(); S.settings.theme = th; S.migrated2 = true; save(); closeSheet(); render(); toast('Wiped. Fresh start unlocked.'); } },
};
function flashSaved() { const s = $('#saved'); if (!s) return; s.textContent = '✓ Saved'; s.style.opacity = 1; clearTimeout(flashSaved.t); flashSaved.t = setTimeout(() => s.style.opacity = 0, 1200); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]');
  if (t && A[t.dataset.a]) { e.preventDefault(); A[t.dataset.a](t, e); }
});

const FORMS = {
  start: (f, d) => {
    const name = d.get('activity').trim(), layer = d.get('layer'); if (!name) return;
    const n = ensureActivity(name, layer); closeSheet(); startTimer(n, layer);
  },
  editact: (f, d) => {
    const old = f.dataset.n, name = d.get('activity').trim(), layer = d.get('layer'), move = d.get('move') === 'on';
    const a = S.activities.find(x => x.name === old); if (!a || !name) return;
    const clash = S.activities.find(x => x !== a && x.name.toLowerCase() === name.toLowerCase());
    if (clash) return toast(`“${clash.name}” already exists. Pick a different name.`);
    S.logs.forEach(l => { if (l.activity === old) { l.activity = name; if (move) l.layer = layer; } });
    if (S.timer && S.timer.activity === old) { S.timer.activity = name; S.timer.layer = layer; }
    if (name !== old) { S.settings.renamed = [...new Set([...(S.settings.renamed || []), old])]; }
    a.name = name; a.layer = layer; save(); closeSheet(); render({ still: true });
    toast(`✓ Saved. “${name}” now lives in ${L(layer).n}${move ? ', past sessions included' : ''}.`);
  },
  pickNew: (f, d) => {
    const name = d.get('activity').trim(), layer = f.dataset.l; if (!name) return;
    const ex = S.activities.find(a => a.name.toLowerCase() === name.toLowerCase());
    const a = ex || { name, layer }; if (!ex) { S.activities.push(a); save(); }
    closeSheet(); startTimer(a.name, a.layer);
  },
  newact: (f, d, sub) => {
    const name = d.get('activity').trim(), layer = d.get('layer'); if (!name) return;
    const n = ensureActivity(name, layer); save(); closeSheet();
    if (sub && sub.value === 'start') startTimer(n, layer); else { render({ still: true }); toast(`Created “${n}”. Tap ▶ whenever.`); }
  },
  log: (f, d) => {
    const name = d.get('activity').trim(), layer = d.get('layer'), mins = (+d.get('h') || 0) * 60 + (+d.get('m') || 0);
    if (!name || mins <= 0) return toast('Zero minutes? Math says no.');
    const n = ensureActivity(name, layer), id = f.dataset.id, date = d.get('date') || ui.logDate;
    if (id) { const l = S.logs.find(x => x.id === id); Object.assign(l, { activity: n, layer, mins, date, note: d.get('note').trim() }); }
    else S.logs.push({ id: uid(), date, start: parse(date).getTime() + 12 * 3600000, mins, activity: n, layer, note: d.get('note').trim() });
    save(); ui.logDate = date; closeSheet(); render({ still: true }); toast(`✔ ${dur(mins)} added. The record is straight.`);
  },
  ev: (f, d) => {
    const o = { title: d.get('title').trim(), date: d.get('date'), time: d.get('time'), remind: d.get('remind'), repeat: d.get('repeat') || '', note: d.get('note').trim() };
    if (!o.title || !o.date) return;
    const id = f.dataset.id;
    if (id) { Object.assign(S.events.find(x => x.id === id), o); Object.keys(S.notified).forEach(k => k.startsWith(id + ':') && delete S.notified[k]); }
    else S.events.push({ id: uid(), ...o });
    save(); ui.sel = o.date; ui.cal = o.date.slice(0, 7); closeSheet(); render({ still: true }); checkReminders();
    toast(o.remind !== '' ? '🔔 Locked in. Future you has been warned.' : 'Saved. Marked in the calendar.');
  },
  task: (f, d) => {
    const text = (d.get('text') || '').trim(); if (!text) return;
    const key = ui.taskScope === 'day' ? ui.taskDate : ui.taskWeek;
    S.tasks.push({ id: uid(), text, done: false, scope: ui.taskScope, key, order: Date.now() });
    save(); render({ still: true }); const i = $('form[data-form=task] input'); i && i.focus();
  },
};
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault(); FORMS[f.dataset.form](f, new FormData(f), e.submitter);
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'jq') { ui.jq = t.value; if (typeof jListHtml === 'function') { $('#jlist').innerHTML = jListHtml(); if (typeof afterRender === 'function') afterRender(); } }
  else if (t.dataset.tg) { S.settings.targets = S.settings.targets || {}; S.settings.targets[t.dataset.tg] = +t.value || 0; saveSoon(); }
  else if (t.id === 'set-tcheck') { S.settings.timerCheck = +t.value; saveSoon(); }
  else if (t.id === 'set-dob') { if (t.value && t.value <= today()) { S.settings.dob = t.value; saveSoon(); } }
  else if (t.id === 'set-name') { S.settings.name = t.value; saveSoon(); }
  else if (t.id === 'set-goal') { S.settings.goal = Math.max(1, +t.value || 6); saveSoon(); }
  else if (t.name === 'activity' && t.closest('#sheet')) {
    const a = S.activities.find(x => x.name.toLowerCase() === t.value.trim().toLowerCase());
    if (a) { const r = $(`#layers input[value=${a.layer}]`); if (r) r.checked = true; }
  }
});
document.addEventListener('change', e => {
  if (e.target.id !== 'imp' || !e.target.files[0]) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || typeof d !== 'object' || !Array.isArray(d.logs) || !d.settings) throw 0;
      if (!confirm(`Replace everything on this phone with this backup?\n(${d.logs.length} time entries, ${(d.entries || []).length + Object.keys(d.journal || {}).length} journal entries)`)) return;
      S = hydrate(d); save();
      applyTheme(S.settings.theme); closeSheet(); render(); toast('✔ Backup restored. Welcome back.');
    } catch { toast('⚠️ That file isn’t a valid backup.'); }
  };
  r.readAsText(e.target.files[0]);
});

/* swipe between tabs */
(() => {
  let x0, y0, ok = false;
  document.addEventListener('touchstart', e => { const t = e.target; ok = !$('#sheet') && !$('#onb') && !t.closest('input,textarea,select,svg,.cal'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!ok) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 45) {
      const i = TABS.findIndex(x => x[0] === ui.tab) + (dx < 0 ? 1 : -1);
      if (TABS[i]) go(TABS[i][0]);
    }
  }, { passive: true });
})();

/* ============================================================
   BOOT
   ============================================================ */
setInterval(() => { $$('[data-clock]').forEach(el => { if (S.timer) el.textContent = clockStr(elapsed(S.timer)); }); }, 1000);
setInterval(checkReminders, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); if (!$('#sheet') && !$('#onb') && !document.activeElement.matches?.('textarea,input')) render({ still: true }); } });

applyTheme(S.settings.theme);
render();
checkReminders();
(async () => {
  try {
    if (!localStorage.getItem(KEY)) { const raw = await IDB.get('state'); if (raw) { S = hydrate(JSON.parse(raw)); save(); applyTheme(S.settings.theme); const ob = $('#onb'); if (ob && S.settings.onboarded) { ob.remove(); document.body.classList.remove('lock'); } render(); toast('🛟 Your data was recovered from the hidden backup copy.'); } }
    const ks = (await IDB.keys()).filter(k => String(k).startsWith('snap-')).sort(); for (const k of ks.slice(0, -30)) IDB.del(k);
    if (localStorage.getItem(KEY)) IDB.put('state', localStorage.getItem(KEY));
  } catch { }
})();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => { r.update(); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update(); }); }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return;
    const typing = document.activeElement && document.activeElement.matches('input,textarea');
    if (typing || $('#sheet') || $('#onb')) { toast('✨ Update ready. Reopen the app.'); return; }
    location.reload();
  });
}
