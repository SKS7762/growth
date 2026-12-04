'use strict';
/* ============================================================
   Personal Growth — single-file app logic. No server, no accounts.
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
const THEMES = [
  { id: 'midnight', n: 'Midnight', d: 'Deep indigo focus', bg: '#0b1020', fg: '#eef1ff', sw: ['#7c8cff', '#b18cff', '#141b33'] },
  { id: 'aurora',   n: 'Aurora',   d: 'Glassy northern lights', bg: 'linear-gradient(135deg,#06141a,#16385a)', fg: '#eafff9', sw: ['#4ff0c0', '#8a7bff', '#00b3ff'] },
  { id: 'sunset',   n: 'Sunset',   d: 'Warm & rounded', bg: 'linear-gradient(135deg,#ffe6d2,#ffcfd9,#e6cdfd)', fg: '#4a2433', sw: ['#ff5e7a', '#ff9a4d', '#fff'] },
  { id: 'paper',    n: 'Paper',    d: 'Ink on cream, serif', bg: '#f6f1e7', fg: '#2a2620', sw: ['#b5452b', '#2f6f6a', '#fffdf8'] },
  { id: 'forest',   n: 'Forest',   d: 'Earthy deep green', bg: 'linear-gradient(135deg,#0d1a12,#1f3d2a)', fg: '#e8f3e4', sw: ['#9be37a', '#e0c36a', '#15271b'] },
  { id: 'neon',     n: 'Neon',     d: 'Cyber terminal', bg: '#07040f', fg: '#f4eaff', sw: ['#00f5ff', '#ff2bd6', '#0f0a1e'] },
  { id: 'mono',     n: 'Mono',     d: 'AMOLED black & white', bg: '#000', fg: '#fff', sw: ['#fff', '#bdbdbd', '#262626'] },
];

/* ---------- storage ---------- */
const KEY = 'personal-growth-v1';
const DEF = () => ({
  v: 1,
  settings: { theme: 'midnight', name: '', goal: 6, lastBackup: null, targets: {}, dob: '', onboarded: false },
  journal: {}, events: [], logs: [], tasks: [], timer: null, notified: {},
  activities: [
    ['Maths lectures', 'study'], ['Chemistry module', 'study'], ['Gym', 'body'], ['Running', 'body'],
    ['Meditation', 'mind'], ['Reading', 'mind'], ['Deep work', 'work'], ['Side project', 'create'],
    ['Friends & family', 'social'], ['Nap', 'rest'],
  ].map(([name, layer]) => ({ name, layer })),
});
let S = (() => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    if (!r) return DEF();
    const d = DEF();
    return Object.assign(d, r, { settings: Object.assign(d.settings, r.settings) });
  } catch { return DEF(); }
})();
let saveT;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('⚠️ Storage full — export a backup'); } };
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
const activeDay = d => minsOn(d) > 0 || (S.journal[d] && (S.journal[d].text || S.journal[d].mood != null)) || S.tasks.some(t => t.done && t.scope === 'day' && t.key === d);
function streak() {
  let d = today(), n = 0;
  if (!activeDay(d)) d = addDays(d, -1);
  while (activeDay(d)) { n++; d = addDays(d, -1); }
  return n;
}
function topActs(n) {
  const c = {};
  S.logs.forEach(l => c[l.activity] = (c[l.activity] || 0) + 1);
  const rank = [...S.activities].sort((a, b) => (c[b.name] || 0) - (c[a.name] || 0));
  return rank.slice(0, n);
}

/* ---------- ui state ---------- */
const TABS = [['today', '🏠', 'Today'], ['journal', '📓', 'Journal'], ['time', '⏱️', 'Time'], ['plan', '🗓️', 'Calendar'], ['tasks', '✅', 'Tasks'], ['insights', '📊', 'Insights']];
const ui = { tab: 'today', logDate: today(), jDate: today(), taskScope: 'day', taskDate: today(), taskWeek: weekStart(today()), cal: today().slice(0, 7), sel: today(), range: 7, jq: '' };

/* ---------- toast & sheet ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}
function sheet(html) {
  closeSheet(true);
  const w = document.createElement('div'); w.className = 'sheet-wrap'; w.id = 'sheet';
  w.innerHTML = `<div class="sheet"><div class="sh"><div class="grab"></div><button class="x" data-a="closeSheet" aria-label="Close">✕</button></div><div class="sb">${html}</div></div>`;
  document.body.classList.add('lock');
  w.addEventListener('click', e => { if (e.target === w) closeSheet(); });
  document.body.appendChild(w);
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open')));
  return w;
}
function closeSheet(instant) {
  const w = $('#sheet'); if (!w) return;
  w.id = ''; w.classList.remove('open'); document.body.classList.remove('lock');
  setTimeout(() => w.remove(), instant ? 0 : 350);
}

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const m = getComputedStyle(document.documentElement).getPropertyValue('--meta').trim();
  if (m) $('#meta-theme').setAttribute('content', m);
}

/* ---------- shared components ---------- */
function head(title, sub) {
  return `<header class="top"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><button class="gear" data-a="settings" aria-label="Settings">⚙️</button></header>`;
}
function ring(p, size, stroke, big, small) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, p))}"/>
  </svg><div class="c"><div><div style="font-size:${size / 4.2}px;font-weight:800">${big}</div><div style="font-size:11px;opacity:.75">${small}</div></div></div></div>`;
}
const layTag = k => `<span class="tag" style="--c:${L(k).c}">${L(k).i} ${L(k).n}</span>`;
function layerBars(m, total) {
  const rows = Object.keys(LAYERS).filter(k => m[k] > 0).sort((a, b) => m[b] - m[a]);
  if (!rows.length) return `<div class="empty"><span class="e">⏱️</span>Nothing tracked yet.<br>Start a timer or log an activity.</div>`;
  const mx = Math.max(...rows.map(k => m[k]));
  return rows.map(k => `<div class="lrow"><div class="n">${L(k).i} ${L(k).n}</div><div class="bar" style="--c:${L(k).c}"><i style="width:${m[k] / mx * 100}%"></i></div><div class="v">${dur(m[k])}</div></div>`).join('');
}
function timerCard() {
  const t = S.timer;
  if (t) return `<div class="card hero"><div class="row between"><div class="grow"><div class="small mute"><span class="pulse"></span>Tracking now</div>
    <div class="ellip" style="font-size:19px;font-weight:700;margin:3px 0 8px">${L(t.layer).i} ${esc(t.activity)}</div>
    <div class="clock" data-clock>${clockStr(Date.now() - t.start)}</div></div>
    <div style="display:grid;gap:8px"><button class="btn ghost" data-a="stop" style="background:rgba(0,0,0,.22);color:inherit">■ Stop & save</button>
    <button class="btn ghost sm" data-a="discard" style="background:rgba(0,0,0,.12);color:inherit">Discard</button></div></div></div>`;
  const chips = topActs(6).map(a => `<button class="chip" data-a="quick" data-n="${esc(a.name)}">${L(a.layer).i} ${esc(a.name)}</button>`).join('');
  return `<div class="card"><h3>Start tracking <a data-a="startForm">New activity</a></h3><div class="chips">${chips}</div></div>`;
}

function targetsCard() {
  const T = S.settings.targets || {}, ks = Object.keys(LAYERS).filter(k => +T[k] > 0);
  if (!ks.length) return `<div class="card"><h3>Weekly layer targets <a data-a="settings">Set</a></h3><div class="empty" style="padding:8px">Set hours per week for Body, Study, etc. in Settings.</div></div>`;
  const w = weekStart(today()), m = layerMins(w, addDays(w, 6));
  return `<div class="card"><h3>Weekly layer targets <a data-a="settings">Edit</a></h3>${ks.map(k => { const g = T[k] * 60, p = Math.min(1, m[k] / g); return `<div class="lrow"><div class="n">${L(k).i} ${L(k).n}</div><div class="bar" style="--c:${L(k).c}"><i style="width:${p * 100}%"></i></div><div class="v" style="width:82px">${m[k] >= g ? '✓ ' : ''}${hrs(m[k])}/${T[k]}h</div></div>`; }).join('')}</div>`;
}

/* ============================================================
   VIEWS
   ============================================================ */
const isBirthday = () => { const b = S.settings.dob; return !!b && b.slice(5) === today().slice(5); };
function vToday() {
  const d = today(), tot = minsOn(d), goal = Math.max(1, S.settings.goal) * 60;
  const h = new Date().getHours();
  const hello = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night';
  const tasks = tasksFor('day', d), done = tasks.filter(t => t.done).length;
  const wk = tasksFor('week', weekStart(d)), wdone = wk.filter(t => t.done).length;
  const evs = eventsOn(d), up = upcoming(d, 3), je = S.journal[d];
  const st = streak();
  const open = tasks.filter(t => !t.done).slice(0, 5);
  return head(`${hello}${S.settings.name ? ', ' + esc(S.settings.name) : ''}`, (isBirthday() ? '🎂 Happy birthday! · ' : '') + fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })) +
    `<div class="card hero"><div class="row" style="gap:18px">${ring(tot / goal, 112, 11, hrs(tot), `of ${S.settings.goal}h goal`)}
      <div class="grow"><div style="font-weight:800;font-size:19px">${tot >= goal ? 'Goal crushed 🔥' : tot > 0 ? 'Momentum building' : 'A blank, perfect day'}</div>
      <div class="small mute" style="margin-top:4px">${st ? `🔥 ${st}-day streak` : 'Log something to start a streak'}</div>
      <div class="small mute" style="margin-top:2px">${tasks.length ? `${done}/${tasks.length} tasks done` : 'No tasks planned'}</div></div></div></div>` +
    timerCard() + targetsCard() +
    `<div class="card"><h3>Today's layers <a data-a="go" data-t="insights">Insights</a></h3>${layerBars(layerMins(d, d), tot)}</div>` +
    `<div class="card"><h3>To-do today <a data-a="go" data-t="tasks">Open</a></h3>${open.length ? open.map(t => `<div class="item task"><button class="check" data-a="tick" data-id="${t.id}"></button><div class="t grow">${esc(t.text)}</div></div>`).join('') :
      `<div class="empty">${tasks.length ? '🎉 All done for today' : 'Nothing planned yet'}</div>`}
      ${wk.length ? `<hr><div class="small mute">Week focus: ${wdone}/${wk.length} done</div><div class="bar" style="margin-top:6px"><i style="width:${wdone / wk.length * 100}%"></i></div>` : ''}</div>` +
    `<div class="card"><h3>Coming up <a data-a="go" data-t="plan">Calendar</a></h3>${evs.concat(up).length ? evs.concat(up).map(evRow(false)).join('') : `<div class="empty">No events. Enjoy the space.</div>`}</div>` +
    `<div class="card" data-a="go" data-t="journal" style="cursor:pointer"><h3>Journal</h3>${je && (je.text || je.mood != null) ?
      `<div class="row"><div style="font-size:32px">${je.mood != null ? MOODS[je.mood] : '📓'}</div><div class="grow small mute" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(je.text || 'Mood saved. Tap to write more.')}</div></div>` :
      `<div class="row"><div style="font-size:32px">✍️</div><div class="grow"><b>How was today?</b><div class="small mute">Two minutes of writing beats an hour of thinking.</div></div></div>`}</div>`;
}

function evRow(showDate = true) {
  return e => `<div class="item" data-a="editEv" data-id="${e.id}" style="cursor:pointer"><div style="width:62px;flex:none"><div style="font-weight:800">${e.time ? time12(e.time) : 'All day'}</div>
    ${showDate || e.date !== today() ? `<div class="small mute">${niceDate(e.date)}</div>` : ''}</div>
    <div class="grow"><div class="t ellip">${esc(e.title)}</div>${e.note ? `<div class="small mute ellip">${esc(e.note)}</div>` : ''}</div>${e.repeat ? '<span title="Repeats">🔁</span>' : ''}${e.remind !== '' && e.remind != null ? '<span title="Reminder">🔔</span>' : ''}</div>`;
}

function vJournal() {
  const d = ui.jDate, j = S.journal[d] || {};
  const dates = Object.keys(S.journal).filter(k => { const e = S.journal[k]; return (e.text || e.wins || e.grat || e.lesson) ; }).sort().reverse();
  return head('Journal', 'Private. Never leaves this phone.') +
    `<div class="row between" style="margin-bottom:12px"><button class="icon-btn" data-a="jd" data-n="-1">‹</button>
      <div style="text-align:center"><b>${niceDate(d)}</b><div class="small mute">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
      <button class="icon-btn" data-a="jd" data-n="1">›</button></div>
    <div class="card"><h3>Mood <span class="saved" id="saved"></span></h3><div class="moods">${MOODS.map((m, i) => `<button data-a="mood" data-i="${i}" class="${j.mood === i ? 'on' : ''}">${m}</button>`).join('')}</div></div>
    <div class="card"><h3>Your day</h3><textarea id="j-text" data-j="text" placeholder="What happened? What are you feeling? What do you want to remember?" style="min-height:170px">${esc(j.text || '')}</textarea>
      <div class="small mute" id="wc" style="margin-top:6px;text-align:right">${(j.text || '').trim() ? j.text.trim().split(/\s+/).length : 0} words</div></div>
    <div class="card"><h3>Reflect</h3>
      <label class="f"><span>🏆 Wins today</span><textarea data-j="wins" style="min-height:70px" placeholder="Even tiny ones count">${esc(j.wins || '')}</textarea></label>
      <label class="f"><span>🙏 Grateful for</span><textarea data-j="grat" style="min-height:70px" placeholder="Three things">${esc(j.grat || '')}</textarea></label>
      <label class="f" style="margin:0"><span>🌱 Do better tomorrow</span><textarea data-j="lesson" style="min-height:70px" placeholder="One adjustment">${esc(j.lesson || '')}</textarea></label></div>
    <div class="card"><h3>Past entries (${dates.length})</h3><input type="search" id="jq" placeholder="Search your journal…" value="${esc(ui.jq)}"><div id="jlist" style="margin-top:6px">${jList()}</div></div>`;
}
function jList() {
  const q = ui.jq.toLowerCase();
  const rows = Object.keys(S.journal).filter(k => {
    const e = S.journal[k]; const all = [e.text, e.wins, e.grat, e.lesson].join(' ');
    return all.trim() && (!q || all.toLowerCase().includes(q));
  }).sort().reverse().slice(0, 60);
  if (!rows.length) return `<div class="empty">${q ? 'No matches.' : 'Your entries will appear here.'}</div>`;
  return rows.map(k => { const e = S.journal[k]; return `<div class="item" data-a="jopen" data-d="${k}" style="cursor:pointer"><div style="font-size:24px">${e.mood != null ? MOODS[e.mood] : '📝'}</div>
    <div class="grow"><div class="t">${fmt(k, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div><div class="small mute ellip">${esc((e.text || e.wins || e.grat || e.lesson).replace(/\n/g, ' '))}</div></div></div>`; }).join('');
}

function vTime() {
  const d = ui.logDate, logs = logsOn(d), tot = minsOn(d);
  return head('Time', 'Where did the hours actually go?') + timerCard() +
    `<div class="row between" style="margin:4px 0 12px"><button class="icon-btn" data-a="ld" data-n="-1">‹</button>
      <div style="text-align:center"><b>${niceDate(d)}</b><div class="small mute">${dur(tot)} tracked</div></div><button class="icon-btn" data-a="ld" data-n="1">›</button></div>
    <div class="card"><h3>By layer</h3>${layerBars(layerMins(d, d), tot)}</div>
    <div class="card"><h3>Entries <a data-a="logForm">+ Add manually</a></h3>${logs.length ? logs.map(l => `<div class="item" data-a="logForm" data-id="${l.id}" style="cursor:pointer">
      <div style="width:44px;height:44px;border-radius:calc(var(--r)*.5);display:grid;place-items:center;font-size:22px;background:color-mix(in srgb,${L(l.layer).c} 22%,transparent)">${L(l.layer).i}</div>
      <div class="grow"><div class="t ellip">${esc(l.activity)}</div><div class="small mute ellip">${l.start ? new Date(l.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' : ''}${esc(l.note || L(l.layer).n)}</div></div>
      <b>${dur(l.mins)}</b></div>`).join('') : `<div class="empty"><span class="e">🕳️</span>No entries for this day.</div>`}</div>`;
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
    const ev = S.events.some(e => occursOn(e, d)), j = S.journal[d] && S.journal[d].text;
    return `<button class="d ${o ? 'o' : ''} ${d === today() ? 't' : ''} ${d === ui.sel ? 's' : ''}" data-a="sel" data-d="${d}">${+d.slice(8)}<span class="dots">${ev ? '<i></i>' : ''}${j ? '<i class="j"></i>' : ''}</span></button>`;
  }
  const evs = eventsOn(ui.sel), up = upcoming(ui.sel, 5);
  return head('Calendar', 'Events & reminders') +
    `<div class="card"><div class="row between" style="margin-bottom:10px"><button class="icon-btn" data-a="cm" data-n="-1">‹</button>
      <b style="font-size:17px">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button class="icon-btn" data-a="cm" data-n="1">›</button></div><div class="cal">${cells}</div></div>
    <div class="card"><h3>${niceDate(ui.sel)} <a data-a="evForm">+ Add event</a></h3>${evs.length ? evs.map(evRow(false)).join('') : `<div class="empty">Nothing scheduled.</div>`}</div>
    ${up.length ? `<div class="card"><h3>After that</h3>${up.map(evRow(true)).join('')}</div>` : ''}
    <div class="card"><h3>🔔 Real iPhone alerts</h3><div class="small mute" style="margin-bottom:12px">iOS web apps can't ring while closed. Send events to the built-in iPhone Calendar for guaranteed lock-screen alerts.</div>
      <button class="btn ghost block" data-a="icsAll">Send all events to iPhone Calendar</button></div>`;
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
  return head('Tasks', 'Plan it. Do it. Tick it.') +
    `<div class="seg"><button data-a="scope" data-s="day" class="${isDay ? 'on' : ''}">Daily</button><button data-a="scope" data-s="week" class="${!isDay ? 'on' : ''}">Weekly</button></div>
    <div class="row between" style="margin-bottom:12px"><button class="icon-btn" data-a="tn" data-n="-1">‹</button>
      <div style="text-align:center"><b>${label}</b><div class="small mute">${sub}</div></div><button class="icon-btn" data-a="tn" data-n="1">›</button></div>
    <div class="card"><div class="row between" style="margin-bottom:8px"><b>${done}/${list.length} complete</b><span class="small mute">${list.length ? Math.round(done / list.length * 100) : 0}%</span></div>
      <div class="bar"><i style="width:${list.length ? done / list.length * 100 : 0}%"></i></div></div>
    <div class="card">${list.length ? list.map(t => `<div class="item task ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : ''}" data-a="tick" data-id="${t.id}">✓</button>
      <div class="t grow" data-a="editTask" data-id="${t.id}" style="cursor:pointer">${esc(t.text)}</div><button class="icon-btn" data-a="delTask" data-id="${t.id}" aria-label="Delete">✕</button></div>`).join('') :
      `<div class="empty"><span class="e">${isDay ? '☀️' : '🎯'}</span>${isDay ? 'No tasks for this day.' : 'Set 3–5 big goals for the week.'}</div>`}
      <form class="add" data-form="task"><input type="text" name="text" placeholder="${isDay ? 'Add a task for this day…' : 'Add a goal for this week…'}" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">Add</button></form></div>
    ${canCarry ? `<button class="btn ghost block" data-a="carry">↪ Bring forward ${stale.length} unfinished from earlier</button>` : ''}`;
}

function vInsights() {
  const n = ui.range, days = rangeDays(n), a = days[0], b = days[n - 1];
  const m = layerMins(a, b), tot = Object.values(m).reduce((x, y) => x + y, 0);
  const per = days.map(minsOn), activeN = per.filter(x => x > 0).length;
  const goal = S.settings.goal * 60;
  // top activities
  const ac = {}; S.logs.forEach(l => { if (l.date >= a && l.date <= b) { ac[l.activity] = ac[l.activity] || { m: 0, layer: l.layer }; ac[l.activity].m += l.mins; } });
  const topA = Object.entries(ac).sort((x, y) => y[1].m - x[1].m).slice(0, 6);
  // tasks
  const tk = S.tasks.filter(t => t.scope === 'day' && t.key >= a && t.key <= b);
  const tdone = tk.filter(t => t.done).length;
  // mood
  const moods = days.map(d => S.journal[d] && S.journal[d].mood);
  const mv = moods.filter(x => x != null);
  const jn = days.filter(d => S.journal[d] && S.journal[d].text).length;
  return head('Insights', 'Your life, by the numbers') +
    `<div class="seg">${[[7, '7 days'], [30, '30 days'], [90, '90 days']].map(([v, t]) => `<button data-a="range" data-n="${v}" class="${n === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="grid2" style="margin-bottom:14px">
      <div class="card hero" style="margin:0"><div class="small mute">Total tracked</div><div class="big">${hrs(tot)}</div><div class="small mute">${activeN}/${n} active days</div></div>
      <div class="card" style="margin:0"><div class="small mute">Daily average</div><div class="big">${hrs(tot / n)}</div><div class="small mute">goal ${S.settings.goal}h</div></div></div>
    ${targetsCard()}
    <div class="card"><h3>Hours per day</h3>${barChart(days, goal)}</div>
    <div class="card"><h3>Life layers</h3>${tot ? `<div class="row" style="gap:18px;align-items:flex-start">${donut(m, tot)}<div class="grow">${Object.keys(LAYERS).map(k => `<div class="row small" style="margin:6px 0"><i style="width:10px;height:10px;border-radius:50%;background:${L(k).c};flex:none"></i><span class="grow">${L(k).n}</span><b>${hrs(m[k])}</b><span class="mute" style="width:38px;text-align:right">${Math.round(m[k] / tot * 100)}%</span></div>`).join('')}</div></div>` : `<div class="empty">Track time to see your layers.</div>`}</div>
    ${topA.length ? `<div class="card"><h3>Top activities</h3>${topA.map(([k, v]) => `<div class="lrow"><div class="n" style="width:120px" >${L(v.layer).i} <span class="ellip">${esc(k)}</span></div><div class="bar" style="--c:${L(v.layer).c}"><i style="width:${v.m / topA[0][1].m * 100}%"></i></div><div class="v">${dur(v.m)}</div></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Mind & habits</h3><div class="grid2"><div><div class="big" style="font-size:26px">🔥 ${streak()}</div><div class="small mute">day streak</div></div>
      <div><div class="big" style="font-size:26px">${jn}/${n}</div><div class="small mute">days journaled</div></div>
      <div style="margin-top:8px"><div class="big" style="font-size:26px">${tk.length ? Math.round(tdone / tk.length * 100) + '%' : '—'}</div><div class="small mute">tasks completed</div></div>
      <div style="margin-top:8px"><div class="big" style="font-size:26px">${mv.length ? MOODS[Math.round(mv.reduce((x, y) => x + y, 0) / mv.length)] : '—'}</div><div class="small mute">average mood</div></div></div>
      ${mv.length > 1 ? `<hr>${moodLine(moods)}` : ''}</div>
    ${S.settings.dob ? `<div class="card"><h3>🌍 Life so far</h3><div class="grid2"><div><div class="big" style="font-size:26px">${Math.floor((Date.now() - parse(S.settings.dob)) / 864e5).toLocaleString()}</div><div class="small mute">days lived</div></div><div><div class="big" style="font-size:26px">${Math.floor((Date.now() - parse(S.settings.dob)) / 6048e5).toLocaleString()}</div><div class="small mute">weeks lived</div></div></div></div>` : ''}
    <div class="card"><h3>🧭 Coach notes</h3>${coach(m, tot, per, n, tk, tdone, jn)}</div>`;
}
function barChart(days, goal) {
  const W = 340, H = 140, pb = 18, n = days.length, bw = W / n;
  const mx = Math.max(60, goal, ...days.map(minsOn)), sc = (H - pb - 8) / mx;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Hours per day">`;
  s += `<line x1="0" x2="${W}" y1="${H - pb - goal * sc}" y2="${H - pb - goal * sc}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="4 4"/>`;
  days.forEach((d, i) => {
    let y = H - pb; const x = i * bw + bw * .14, w = bw * .72;
    const lm = {}; logsOn(d).forEach(l => lm[l.layer] = (lm[l.layer] || 0) + l.mins);
    Object.keys(LAYERS).forEach(k => { if (lm[k]) { const h = lm[k] * sc; y -= h; s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(3, w / 3)}" fill="${L(k).c}"/>`; } });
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
  if (!tot) notes.push('📌 Start with one timer today — even 20 minutes. Data beats guessing.');
  else {
    const ks = Object.keys(LAYERS).filter(k => k !== 'rest').sort((a, b) => m[b] - m[a]);
    notes.push(`${L(ks[0]).i} <b>${L(ks[0]).n}</b> dominates at ${Math.round(m[ks[0]] / tot * 100)}% of your tracked time.`);
    const lows = ['body', 'mind', 'social'].filter(k => m[k] / tot < .08);
    if (lows.length) notes.push(`⚖️ Under-fed layers: ${lows.map(k => L(k).i + ' ' + L(k).n).join(', ')}. A 20-minute block each would rebalance your week.`);
    const best = per.indexOf(Math.max(...per)); notes.push(`🏆 Best day: ${fmt(rangeDays(n)[best], { weekday: 'long', day: 'numeric', month: 'short' })} with ${dur(per[best])}.`);
    const hit = per.filter(x => x >= S.settings.goal * 60).length;
    notes.push(`🎯 You hit your ${S.settings.goal}h goal on ${hit} of ${n} days.`);
    if (m.rest / tot < .05 && tot / n > 300) notes.push('😴 Almost no Rest logged. Recovery is part of the work.');
  }
  if (tk.length) notes.push(`✅ ${tdone}/${tk.length} daily tasks finished (${Math.round(tdone / tk.length * 100)}%).${tdone / tk.length < .5 ? ' Try fewer, smaller tasks.' : ''}`);
  if (jn / n < .4) notes.push('📓 Journaling is thin. Two lines a night compounds fast.');
  return notes.map(x => `<div class="item" style="align-items:flex-start;font-size:14px;line-height:1.45">${x}</div>`).join('');
}

/* ============================================================
   RENDER / NAV
   ============================================================ */
const VIEWS = { today: vToday, journal: vJournal, time: vTime, plan: vPlan, tasks: vTasks, insights: vInsights };
function renderTabs() {
  const open = S.tasks.filter(t => t.scope === 'day' && t.key === today() && !t.done).length;
  $('#tabs').innerHTML = TABS.map(([k, i, n]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-a="go" data-t="${k}"><span class="i">${i}</span>${n}${k === 'tasks' && open ? `<span class="badge">${open}</span>` : ''}</button>`).join('');
}
function render(opt = {}) {
  const v = $('#view'), y = window.scrollY;
  v.innerHTML = VIEWS[ui.tab]();
  v.className = 'view' + (opt.dir ? (opt.dir > 0 ? ' fromR' : ' fromL') : opt.still ? ' still' : '');
  if (opt.still) v.style.animation = 'none'; else v.style.animation = '';
  window.scrollTo(0, opt.still ? y : 0);
  renderTabs();
  $$('textarea').forEach(autoGrow);
}
function go(t) {
  if (t === ui.tab) return;
  const dir = TABS.findIndex(x => x[0] === t) - TABS.findIndex(x => x[0] === ui.tab);
  ui.tab = t; render({ dir: Math.sign(dir) });
  if (navigator.vibrate) navigator.vibrate(5);
}
function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, parseInt(getComputedStyle(t).minHeight) || 0) + 'px'; }

/* ============================================================
   TIMER
   ============================================================ */
function startTimer(name, layer) {
  if (S.timer) stopTimer(true);
  S.timer = { start: Date.now(), activity: name, layer }; save(); render({ still: true });
  toast(`▶ Tracking ${name}`);
}
function stopTimer(silent) {
  const t = S.timer; if (!t) return;
  const mins = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  S.logs.push({ id: uid(), date: ymd(new Date(t.start)), start: t.start, mins, activity: t.activity, layer: t.layer, note: '' });
  S.timer = null; save();
  if (!silent) { toast(`✔ Logged ${dur(mins)} to ${L(t.layer).n}`); render({ still: true }); }
}
function ensureActivity(name, layer) {
  const f = S.activities.find(a => a.name.toLowerCase() === name.toLowerCase());
  if (f) { f.layer = layer; return f.name; }
  S.activities.push({ name, layer }); return name;
}
const layerPicker = cur => `<div class="chips" id="layers">${Object.keys(LAYERS).map(k => `<label class="pick lay" style="--c:${L(k).c}"><input type="radio" name="layer" value="${k}" ${k === cur ? 'checked' : ''}><span>${L(k).i} ${L(k).n}</span></label>`).join('')}</div>`;
const actList = () => `<datalist id="acts">${S.activities.map(a => `<option value="${esc(a.name)}">`).join('')}</datalist>`;

function startForm() {
  sheet(`<h2>Start tracking</h2><form data-form="start">${actList()}
    <label class="f"><span>What are you doing?</span><input type="text" name="activity" list="acts" placeholder="e.g. Maths lecture 4" required autocomplete="off"></label>
    <label class="f"><span>Layer of life</span></label>${layerPicker('study')}
    <button class="btn block" type="submit" style="margin-top:18px">▶ Start timer</button></form>`);
}
function logForm(id) {
  const l = id ? S.logs.find(x => x.id === id) : null;
  sheet(`<h2>${l ? 'Edit entry' : 'Add time manually'}</h2><form data-form="log" data-id="${id || ''}">${actList()}
    <label class="f"><span>Activity</span><input type="text" name="activity" list="acts" value="${esc(l?.activity || '')}" placeholder="e.g. Chemistry module 3" required autocomplete="off"></label>
    <label class="f"><span>Layer of life</span></label>${layerPicker(l?.layer || 'study')}
    <div class="grid2" style="margin-top:14px"><label class="f"><span>Hours</span><input type="number" name="h" min="0" max="24" inputmode="numeric" value="${l ? Math.floor(l.mins / 60) : 1}"></label>
    <label class="f"><span>Minutes</span><input type="number" name="m" min="0" max="59" inputmode="numeric" value="${l ? l.mins % 60 : 0}"></label></div>
    <label class="f"><span>Date</span><input type="date" name="date" value="${l?.date || ui.logDate}"></label>
    <label class="f"><span>Note (optional)</span><input type="text" name="note" value="${esc(l?.note || '')}" placeholder="What did you cover?"></label>
    <button class="btn block" type="submit">${l ? 'Save changes' : 'Add entry'}</button>
    ${l ? `<button class="btn danger block" type="button" data-a="delLog" data-id="${id}" style="margin-top:10px">Delete entry</button>` : ''}</form>`);
}
function evForm(id) {
  const e = id ? S.events.find(x => x.id === id) : null;
  const R = [['', 'No reminder'], ['0', 'At time of event'], ['10', '10 minutes before'], ['30', '30 minutes before'], ['60', '1 hour before'], ['1440', '1 day before']];
  sheet(`<h2>${e ? 'Edit event' : 'New event'}</h2><form data-form="ev" data-id="${id || ''}">
    <label class="f"><span>Title</span><input type="text" name="title" value="${esc(e?.title || '')}" placeholder="Chemistry exam, dentist, call mom…" required autocomplete="off"></label>
    <div class="grid2"><label class="f"><span>Date</span><input type="date" name="date" value="${e?.date || ui.sel}" required></label>
    <label class="f"><span>Time (optional)</span><input type="time" name="time" value="${e?.time || ''}"></label></div>
    <label class="f"><span>Reminder</span><select name="remind">${R.map(([v, t]) => `<option value="${v}" ${String(e ? e.remind ?? '' : '10') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span>Repeat</span><select name="repeat">${Object.entries(REPEATS).map(([v, t]) => `<option value="${v}" ${(e?.repeat || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span>Note</span><input type="text" name="note" value="${esc(e?.note || '')}" placeholder="Optional"></label>
    <button class="btn block" type="submit">${e ? 'Save changes' : 'Add event'}</button>
    ${e ? `<button class="btn ghost block" type="button" data-a="ics" data-id="${id}" style="margin-top:10px">📲 Add to iPhone Calendar</button>
    <button class="btn danger block" type="button" data-a="delEv" data-id="${id}" style="margin-top:10px">Delete event</button>` : ''}</form>`);
}
function settingsSheet() {
  const s = S.settings;
  sheet(`<h2>Settings</h2>
    <label class="f"><span>Your name</span><input type="text" id="set-name" value="${esc(s.name)}" placeholder="What should I call you?"></label>
    <label class="f"><span>Date of birth</span><input type="date" id="set-dob" max="${today()}" value="${esc(s.dob || '')}"></label>
    <label class="f"><span>Daily focus goal (hours)</span><input type="number" id="set-goal" min="1" max="16" step="0.5" inputmode="decimal" value="${s.goal}"></label>
    <label class="f"><span>Weekly targets per layer (hours, blank = none)</span></label>
    <div class="grid2" style="margin-bottom:12px">${Object.keys(LAYERS).map(k => `<label class="row" style="gap:8px"><span style="width:76px;font-size:14px">${L(k).i} ${L(k).n}</span><input type="number" min="0" max="100" step="0.5" inputmode="decimal" data-tg="${k}" value="${(s.targets || {})[k] || ''}" placeholder="0"></label>`).join('')}</div>
    <label class="f"><span>Theme</span></label><div class="themes" id="themes">${THEMES.map(t => `<button class="theme ${s.theme === t.id ? 'on' : ''}" data-a="theme" data-id="${t.id}" style="background:${t.bg};color:${t.fg}"><b>${t.n}</b><small>${t.d}</small><div class="sw">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`).join('')}</div>
    <hr><label class="f"><span>Your data</span></label>
    <div class="small mute" style="margin-bottom:10px">Stored only on this phone. ${s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString() : '<b>No backup yet</b> — export one now and then (e.g. save to Files / iCloud Drive).'}</div>
    <div class="grid2"><button class="btn ghost" data-a="export">⬇ Export backup</button><button class="btn ghost" data-a="import">⬆ Import backup</button></div>
    <input type="file" id="imp" accept="application/json,.json" hidden>
    <button class="btn danger block" data-a="wipe" style="margin-top:12px">Erase everything</button>
    <button class="btn ghost block" data-a="tour" style="margin-top:12px">▶ Replay intro tour</button>
    <div class="small mute" style="text-align:center;margin-top:16px">Personal Growth · build v4</div>`);
}

/* ============================================================
   ICS (send events to the real iPhone Calendar, with alarms)
   ============================================================ */
function icsFor(list) {
  const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Personal Growth//EN', 'CALSCALE:GREGORIAN'];
  list.forEach(ev => {
    const d = ev.date.replace(/-/g, '');
    out.push('BEGIN:VEVENT', `UID:${ev.id}@personal-growth`, `DTSTAMP:${stamp}`, `SUMMARY:${e(ev.title)}`);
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
      toast(`🔔 ${ev.title}${ev.time ? ' · ' + time12(ev.time) : ' · today'}`); if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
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
  startForm, stop: () => stopTimer(), discard: () => { if (confirm('Discard this running timer without saving?')) { S.timer = null; save(); render({ still: true }); } },
  logForm: t => logForm(t.dataset.id),
  delLog: t => { if (confirm('Delete this entry?')) { S.logs = S.logs.filter(l => l.id !== t.dataset.id); save(); closeSheet(); render({ still: true }); } },
  ld: t => { ui.logDate = addDays(ui.logDate, +t.dataset.n); render({ dir: +t.dataset.n }); },
  jd: t => { ui.jDate = addDays(ui.jDate, +t.dataset.n); render({ dir: +t.dataset.n }); },
  jopen: t => { ui.jDate = t.dataset.d; render(); },
  mood: t => { const j = S.journal[ui.jDate] = S.journal[ui.jDate] || {}; const i = +t.dataset.i; j.mood = j.mood === i ? null : i; save(); $$('.moods button').forEach((b, k) => b.classList.toggle('on', j.mood === k)); flashSaved(); },
  sel: t => { ui.sel = t.dataset.d; ui.cal = ui.sel.slice(0, 7); render({ still: true }); },
  cm: t => { const [y, m] = ui.cal.split('-').map(Number); const d = new Date(y, m - 1 + +t.dataset.n, 1); ui.cal = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; render({ dir: +t.dataset.n }); },
  evForm: () => evForm(), editEv: t => evForm(t.dataset.id),
  delEv: t => { if (confirm('Delete this event?')) { S.events = S.events.filter(e => e.id !== t.dataset.id); save(); closeSheet(); render({ still: true }); } },
  ics: t => { const e = S.events.find(x => x.id === t.dataset.id); if (e) shareFile(`${e.title.replace(/[^\w ]+/g, '').trim() || 'event'}.ics`, icsFor([e]), 'text/calendar'); },
  icsAll: () => { if (!S.events.length) return toast('No events yet'); shareFile('growth-events.ics', icsFor(S.events), 'text/calendar'); },
  scope: t => { ui.taskScope = t.dataset.s; render({ still: true }); },
  tn: t => { const n = +t.dataset.n; if (ui.taskScope === 'day') ui.taskDate = addDays(ui.taskDate, n); else ui.taskWeek = addDays(ui.taskWeek, 7 * n); render({ dir: n }); },
  tick: t => { const x = S.tasks.find(k => k.id === t.dataset.id); if (!x) return; x.done = !x.done; save(); if (x.done && navigator.vibrate) navigator.vibrate(8); render({ still: true }); },
  delTask: t => { S.tasks = S.tasks.filter(k => k.id !== t.dataset.id); save(); render({ still: true }); },
  editTask: t => { const x = S.tasks.find(k => k.id === t.dataset.id); const v = x && prompt('Edit task', x.text); if (v && v.trim()) { x.text = v.trim(); save(); render({ still: true }); } },
  carry: () => { const key = ui.taskScope === 'day' ? today() : weekStart(today()); S.tasks.forEach(t => { if (t.scope === ui.taskScope && !t.done && t.key < key) t.key = key; }); save(); render({ still: true }); toast('Moved to today'); },
  range: t => { ui.range = +t.dataset.n; render({ still: true }); },
  theme: t => { S.settings.theme = t.dataset.id; save(); applyTheme(t.dataset.id); $$('.theme').forEach(b => b.classList.toggle('on', b.dataset.id === t.dataset.id)); },
  export: async () => { S.settings.lastBackup = Date.now(); save(); await shareFile(`growth-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); },
  import: () => $('#imp').click(),
  wipe: () => { if (confirm('Erase ALL journal, time, events and tasks from this phone?') && confirm('This cannot be undone. Really erase?')) { const th = S.settings.theme; S = DEF(); S.settings.theme = th; save(); closeSheet(); render(); toast('Everything erased'); } },
};
function flashSaved() { const s = $('#saved'); if (!s) return; s.textContent = '✓ Saved'; s.style.opacity = 1; clearTimeout(flashSaved.t); flashSaved.t = setTimeout(() => s.style.opacity = 0, 1200); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]');
  if (t && A[t.dataset.a]) { e.preventDefault(); A[t.dataset.a](t, e); }
});

/* forms */
const FORMS = {
  start: (f, d) => {
    const name = d.get('activity').trim(), layer = d.get('layer'); if (!name) return;
    const n = ensureActivity(name, layer); closeSheet(); startTimer(n, layer);
  },
  log: (f, d) => {
    const name = d.get('activity').trim(), layer = d.get('layer'), mins = (+d.get('h') || 0) * 60 + (+d.get('m') || 0);
    if (!name || mins <= 0) return toast('Enter a duration');
    const n = ensureActivity(name, layer), id = f.dataset.id, date = d.get('date') || ui.logDate;
    if (id) { const l = S.logs.find(x => x.id === id); Object.assign(l, { activity: n, layer, mins, date, note: d.get('note').trim() }); }
    else S.logs.push({ id: uid(), date, start: parse(date).getTime() + 12 * 3600000, mins, activity: n, layer, note: d.get('note').trim() });
    save(); ui.logDate = date; closeSheet(); render({ still: true }); toast(`✔ ${dur(mins)} saved`);
  },
  ev: (f, d) => {
    const o = { title: d.get('title').trim(), date: d.get('date'), time: d.get('time'), remind: d.get('remind'), repeat: d.get('repeat') || '', note: d.get('note').trim() };
    if (!o.title || !o.date) return;
    const id = f.dataset.id;
    if (id) { Object.assign(S.events.find(x => x.id === id), o); Object.keys(S.notified).forEach(k => k.startsWith(id + ':') && delete S.notified[k]); }
    else S.events.push({ id: uid(), ...o });
    save(); ui.sel = o.date; ui.cal = o.date.slice(0, 7); closeSheet(); render({ still: true }); checkReminders();
    toast(o.remind !== '' ? '🔔 Saved with reminder' : 'Event saved');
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
  e.preventDefault(); FORMS[f.dataset.form](f, new FormData(f));
});

/* inputs */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.j) { // journal autosave
    const j = S.journal[ui.jDate] = S.journal[ui.jDate] || {};
    j[t.dataset.j] = t.value; autoGrow(t); saveSoon(); flashSaved();
    if (t.dataset.j === 'text') { const w = t.value.trim(); $('#wc').textContent = (w ? w.split(/\s+/).length : 0) + ' words'; }
  } else if (t.id === 'jq') { ui.jq = t.value; $('#jlist').innerHTML = jList(); }
  else if (t.dataset.tg) { S.settings.targets = S.settings.targets || {}; S.settings.targets[t.dataset.tg] = +t.value || 0; saveSoon(); }
  else if (t.id === 'set-dob') { if (t.value && t.value <= today()) { S.settings.dob = t.value; saveSoon(); } }
  else if (t.id === 'set-name') { S.settings.name = t.value; saveSoon(); }
  else if (t.id === 'set-goal') { S.settings.goal = Math.max(1, +t.value || 6); saveSoon(); }
  else if (t.name === 'activity' && t.closest('#sheet')) { // auto-pick layer for known activity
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
      if (!confirm(`Replace everything on this phone with this backup?\n(${d.logs.length} time entries, ${Object.keys(d.journal || {}).length} journal days)`)) return;
      const b = DEF(); S = Object.assign(b, d, { settings: Object.assign(b.settings, d.settings) }); save();
      applyTheme(S.settings.theme); closeSheet(); render(); toast('✔ Backup restored');
    } catch { toast('⚠️ That file is not a valid backup'); }
  };
  r.readAsText(e.target.files[0]);
});

/* swipe between tabs */
(() => {
  let x0, y0, ok = false;
  document.addEventListener('touchstart', e => { const t = e.target; ok = !$('#sheet') && !t.closest('input,textarea,select,svg,.cal'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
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
setInterval(() => {
  $$('[data-clock]').forEach(el => { if (S.timer) el.textContent = clockStr(Date.now() - S.timer.start); });
}, 1000);
setInterval(checkReminders, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); if (!$('#sheet') && !document.activeElement.matches?.('textarea,input')) render({ still: true }); } });

applyTheme(S.settings.theme);
render();
checkReminders();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => { r.update(); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update(); }); }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return; // first install, nothing to refresh
    const typing = document.activeElement && document.activeElement.matches('input,textarea');
    if (typing || $('#sheet') || $('#onb')) { toast('✨ Update ready — reopen the app'); return; }
    location.reload();
  });
}
