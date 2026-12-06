'use strict';
/* ============================================================
   Cloud: login + safe two-way sync + ringing (push) reminders.
   Local-first: the app always works offline; the cloud is a mirror.
   Server rules: a row is never hard-deleted by the app (tombstones),
   and an older edit can never overwrite a newer one (DB trigger).
   ============================================================ */
const SB = { url: 'https://musrwqmwvvqqbzqbsgyp.supabase.co', key: 'sb_publishable_4awGIQFwwJV2QMa-k9TScg_ieR02HDo' };
const AUTHKEY = 'growth-auth';
let AUTH = (() => { try { return JSON.parse(localStorage.getItem(AUTHKEY)); } catch { return null; } })();
const saveAuth = () => {
  if (AUTH) { const j = JSON.stringify(AUTH); localStorage.setItem(AUTHKEY, j); IDB.put('auth', j); }   // two copies, so one wipe can't sign you out
  else { localStorage.removeItem(AUTHKEY); IDB.del('auth'); }
};
(async () => {          // if the main copy of the session vanished, restore it from the hidden copy
  if (AUTH) return;
  try { const raw = await IDB.get('auth'); if (raw) { AUTH = JSON.parse(raw); localStorage.setItem(AUTHKEY, raw); if (typeof render === 'function') render({ still: true }); setTimeout(() => syncNow(), 300); } } catch { }
})();

/* ---------- auth ---------- */
function setSession(d) {
  AUTH = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + d.expires_in, user: { id: d.user.id, email: d.user.email } };
  if (S && S.settings) { S.settings.hadAccount = true; S.settings.accountEmail = d.user.email; }
  saveAuth();
}
let refreshing = null;
const reloadAuth = () => { try { const s = JSON.parse(localStorage.getItem(AUTHKEY)); if (s) AUTH = s; } catch { } };
async function doRefresh() {
  for (let attempt = 0; attempt < 2; attempt++) {
    let r;
    try { r = await fetch(SB.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: AUTH.refresh_token }) }); }
    catch { throw new Error('You appear to be offline. Will retry.'); }                   // network trouble NEVER signs you out
    if (r.ok) { setSession(await r.json()); return; }
    if (r.status >= 500 || r.status === 429 || r.status === 408) throw new Error('The server is busy. Will retry.');   // neither does a busy server
    const before = AUTH.refresh_token; reloadAuth();                                       // another tab may have just refreshed
    if (AUTH.refresh_token !== before && AUTH.expires_at * 1000 - Date.now() > 60000) return;
    if (AUTH.refresh_token === before) break;
  }
  AUTH.needsLogin = true; saveAuth();               // keep the email so we can offer a one-tap re-login, never pretend you were never signed in
  throw new Error('Session expired. Please sign in again.');
}
async function ensureToken() {
  if (!AUTH) return;
  if (AUTH.needsLogin) throw new Error('Session expired. Please sign in again.');
  if (AUTH.expires_at * 1000 - Date.now() > 60000) return;
  if (!refreshing) refreshing = doRefresh().finally(() => { refreshing = null; });   // one refresh at a time, shared by everyone who asks
  return refreshing;
}
async function sb(path, { method = 'GET', body, headers = {} } = {}) {
  await ensureToken();
  if (!AUTH) throw new Error('Not signed in');
  return fetch(SB.url + path, { method, headers: { apikey: SB.key, Authorization: 'Bearer ' + AUTH.access_token, 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
}
const friendly = m => /invalid login/i.test(m) ? 'Wrong email or password. Happens to the best of us.' : /already registered|already been registered/i.test(m) ? 'That email already has an account. Try signing in instead.' : /signups? (not allowed|are disabled)|not allowed/i.test(m) ? 'New sign-ups are switched off. Sign in with your existing account.' : /password/i.test(m) && /6|short|weak/i.test(m) ? 'Password needs at least 6 characters.' : m;
async function cloudAuth(mode, email, password) {
  email = (email || '').trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('That email looks off. Check the spelling.');
  if ((password || '').length < 6) throw new Error('Password needs at least 6 characters.');
  const r = await fetch(SB.url + (mode === 'up' ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password'), { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(friendly(d.msg || d.error_description || d.message || 'Something went wrong. Try again.'));
  if (!d.access_token) throw new Error('Account created, but email confirmation is on. Check your inbox.');
  setSession(d);
  if (S.sync.uid && S.sync.uid !== AUTH.user.id) S.sync = { h: {}, u: {}, d: {}, rev: 0, last: 0, backupDay: '', uid: AUTH.user.id }; // different account: start a fresh sync map
  S.sync.uid = AUTH.user.id; save(true);
  await syncNow(true);
}
function signOut() { AUTH = null; saveAuth(); S.settings.hadAccount = false; save(true); toast('Signed out. Your data stays on this phone.'); }

/* ---------- record model ---------- */
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x);
const hsh = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return s.length + ':' + h; };
function collect() {
  const m = new Map();
  S.logs.forEach(x => m.set('log:' + x.id, { kind: 'log', id: x.id, data: x }));
  S.tasks.forEach(x => m.set('task:' + x.id, { kind: 'task', id: x.id, data: x }));
  S.events.forEach(x => m.set('event:' + x.id, { kind: 'event', id: x.id, data: x }));
  S.activities.forEach(x => m.set('activity:' + x.name, { kind: 'activity', id: x.name, data: x }));
  (S.trash || []).forEach(x => m.set('trash:' + x.id, { kind: 'trash', id: x.id, data: x }));
  S.entries.forEach(x => m.set('entry:' + x.id, { kind: 'entry', id: x.id, data: x }));
  S.folders.forEach(x => m.set('folder:' + x.id, { kind: 'folder', id: x.id, data: x }));
  const { lastBackup, ...rest } = S.settings; m.set('settings:main', { kind: 'settings', id: 'main', data: rest });
  return m;
}
function applyRemote(r) {
  const K = r.kind, del = r.deleted, arr = { log: 'logs', task: 'tasks', event: 'events', entry: 'entries', folder: 'folders' }[K];
  if (arr) { const i = S[arr].findIndex(x => x.id === r.id); if (del) { if (i >= 0) S[arr].splice(i, 1); } else if (i >= 0) S[arr][i] = r.data; else S[arr].push(r.data); }
  else if (K === 'journal') { if (!del) { const e = legacyToEntry(r.id, r.data || {}); if (e && !S.entries.some(x => x.id === e.id)) S.entries.push(e); } }
  else if (K === 'activity') { const i = S.activities.findIndex(a => a.name === r.id); if (del) { if (i >= 0) S.activities.splice(i, 1); } else if (i >= 0) S.activities[i] = r.data; else S.activities.push(r.data); }
  else if (K === 'trash') { S.trash = S.trash || []; const i = S.trash.findIndex(x => x.id === r.id); if (del) { if (i >= 0) S.trash.splice(i, 1); } else if (i >= 0) S.trash[i] = r.data; else S.trash.push(r.data); }
  else if (K === 'settings' && !del) { Object.assign(S.settings, r.data); applyTheme(S.settings.theme); }
  const k = K + ':' + r.id; S.sync.u[k] = r.u; delete S.sync.d[k];
  if (del) delete S.sync.h[k]; else S.sync.h[k] = hsh(stable(r.data));
}

/* ---------- sync ---------- */
let syncing = false, again = false, syncT;
const cloudSoon = () => { if (!AUTH) return; clearTimeout(syncT); syncT = setTimeout(() => syncNow(), 2500); };
async function pullAll() {
  let since = S.sync.rev || 0, all = [];
  for (; ;) {
    const r = await sb(`/rest/v1/records?select=kind,id,data,u,deleted,rev&rev=gt.${since}&order=rev.asc&limit=1000`);
    if (!r.ok) throw new Error('Pull failed (' + r.status + ')');
    const rows = await r.json(); all.push(...rows);
    if (rows.length < 1000) break; since = rows[rows.length - 1].rev;
  }
  return all;
}
async function syncNow(manual) {
  if (!AUTH) { if (manual) toast('Sign in first to sync.'); return; }
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    const sy = S.sync, cur = collect(), now = Date.now();
    // 1. detect local changes (edits and deletions)
    for (const [k, rec] of cur) { const h = hsh(stable(rec.data)); if (sy.h[k] !== h) { sy.u[k] = now; sy.d[k] = 1; sy.h[k] = h; } }
    for (const k of Object.keys(sy.h)) if (!cur.has(k)) { sy.u[k] = now; sy.d[k] = 'del'; delete sy.h[k]; }
    // 2. pull remote changes
    const firstPull = !sy.rev, rows = await pullAll(); let changed = 0, maxRev = sy.rev || 0;
    for (const r of rows) {
      maxRev = Math.max(maxRev, r.rev); const k = r.kind + ':' + r.id;
      const cloudSettingsWin = firstPull && k === 'settings:main' && r.data && r.data.onboarded; // a fresh phone must not clobber your cloud settings
      if (!cloudSettingsWin && sy.d[k] && (sy.u[k] || 0) >= r.u) continue;                       // our edit is newer: keep, will push
      if (sy.u[k] === r.u && sy.h[k] && !r.deleted && sy.h[k] === hsh(stable(r.data))) continue; // our own echo
      applyRemote(r); changed++;
    }
    sy.rev = maxRev;
    // 3. push local changes in batches
    const cur2 = collect(), keys = Object.keys(sy.d);
    for (let i = 0; i < keys.length; i += 200) {
      const part = keys.slice(i, i + 200);
      const body = part.map(k => { const j = k.indexOf(':'), kind = k.slice(0, j), id = k.slice(j + 1), rec = cur2.get(k); return { user_id: AUTH.user.id, kind, id, data: rec ? rec.data : {}, u: sy.u[k], deleted: !rec }; });
      const r = await sb('/rest/v1/records?on_conflict=user_id,kind,id', { method: 'POST', body, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
      if (!r.ok) throw new Error('Push failed (' + r.status + ')');
      part.forEach(k => delete sy.d[k]);
    }
    // 4. one full snapshot per day, stored server-side
    if (sy.backupDay !== today()) {
      const { sync, timer, ...snap } = S;
      const r = await sb('/rest/v1/backups?on_conflict=user_id,day', { method: 'POST', body: { user_id: AUTH.user.id, day: today(), data: snap }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
      if (r.ok) sy.backupDay = today();
    }
    sy.last = Date.now(); sy.err = ''; save(true);
    if (typeof uploadPendingImages === 'function') uploadPendingImages();
    if (changed && !$('#sheet') && !$('#onb') && !(document.activeElement && document.activeElement.matches('input,textarea'))) render({ still: true });
    if ($('#onb') && S.settings.onboarded) { $('#onb').remove(); document.body.classList.remove('lock'); render(); }
    if (manual) toast(changed ? `☁️ Synced. ${changed} update${changed > 1 ? 's' : ''} pulled in.` : '☁️ All synced. Everything matches.');
    syncReminders().catch(() => { });
    updateCloudUI();
  } catch (e) {
    S.sync.err = String(e.message || e); save(true);
    if (manual) toast('⚠️ Sync hiccup: ' + S.sync.err);
    updateCloudUI();
  } finally { syncing = false; if (again) { again = false; cloudSoon(); } }
}

/* ---------- ringing reminders ---------- */
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };
async function syncReminders(force) {
  if (!AUTH) return;
  const list = [], nowMs = Date.now();
  for (let i = 0; i <= 45; i++) {
    const d = addDays(today(), i);
    eventsOn(d).forEach(ev => {
      if (ev.remind === '' || ev.remind == null) return;
      const st = parse(d); if (ev.time) { const [h, m] = ev.time.split(':').map(Number); st.setHours(h, m); } else st.setHours(9, 0);
      const fire = st.getTime() - (ev.time ? +ev.remind * 60000 : 0);
      if (fire < nowMs - 3600e3) return;
      list.push({ user_id: AUTH.user.id, id: `${ev.id}:${d}:${ev.time || 'allday'}:${ev.remind}`, fire_at: new Date(fire).toISOString(), title: ev.title, body: (ev.time ? time12(ev.time) : 'Today') + (ev.note ? ' · ' + ev.note : '') });
    });
  }
  const sig = hsh(stable(list.map(x => [x.id, x.title, x.body]))), sy = S.sync;
  if (!force && sy.remSig === sig && nowMs - (sy.remAt || 0) < 6 * 3600e3) return;
  const ex = await (await sb('/rest/v1/reminders?select=id&sent=eq.false')).json();
  const keep = new Set(list.map(x => x.id)), stale = (ex || []).map(x => x.id).filter(id => !keep.has(id) && !id.startsWith('test:'));
  for (let i = 0; i < stale.length; i += 50) await sb('/rest/v1/reminders?id=in.(' + stale.slice(i, i + 50).map(x => '"' + x + '"').join(',') + ')', { method: 'DELETE' });
  if (list.length) { const r = await sb('/rest/v1/reminders?on_conflict=user_id,id', { method: 'POST', body: list, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }); if (!r.ok) throw new Error('reminders ' + r.status); }
  sy.remSig = sig; sy.remAt = nowMs; save(true);
}
async function enablePushCore() {
  if (!AUTH) return { ok: false, msg: 'Sign in first. Reminders ride on your account.' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.Notification) return { ok: false, msg: 'This screen can’t do push. Open Growth from its Home Screen icon (iPhone iOS 16.4 or later), not from Safari.' };
  let perm; try { perm = await Notification.requestPermission(); } catch (e) { return { ok: false, msg: 'Permission request failed: ' + (e.message || e) }; }   // first await: must stay inside the tap
  if (perm !== 'granted') return { ok: false, msg: perm === 'denied' ? 'Notifications are blocked. iPhone Settings → Notifications → Growth → turn Allow Notifications ON.' : 'You dismissed the popup. Tap the button again and choose Allow.' };
  try {
    const reg = await navigator.serviceWorker.ready;
    const pk = (await (await fetch(SB.url + '/functions/v1/send-reminders?public=1')).json()).key;
    if (!pk) throw new Error('server returned no push key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(pk) });
    const r = await sb('/rest/v1/push_subs?on_conflict=user_id,endpoint', { method: 'POST', body: { user_id: AUTH.user.id, endpoint: sub.endpoint, sub: sub.toJSON() }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    if (!r.ok) throw new Error('could not save your phone to the server (HTTP ' + r.status + ')');
    S.settings.pushOn = true; save(); syncReminders(true).catch(() => { });
    return { ok: true, msg: '🔔 Ringing reminders are ON for this phone.' };
  } catch (e) { return { ok: false, msg: (e.name ? e.name + ': ' : '') + (e.message || e) }; }
}
async function enablePush() {
  const r = await enablePushCore(); toast(r.ok ? r.msg + ' Try the test ring.' : '⚠️ ' + r.msg);
  updateCloudUI(); if (!$('#sheet')) render({ still: true });
}

/* ---------- Notification Doctor ---------- */
async function doctorChecks() {
  const out = [], add = (t, ok, fix) => out.push({ t, ok, fix });
  const ua = navigator.userAgent, m = ua.match(/OS (\d+)[_.](\d+)/), ios = /iPhone|iPad/.test(ua) ? (m ? [+m[1], +m[2]] : null) : null;
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  add('Opened from the Home Screen icon', standalone, 'You are in Safari. Close it, then open Growth from the icon on your Home Screen (Share → Add to Home Screen if you never added it).');
  add('iOS version ' + (ios ? ios[0] + '.' + ios[1] : '(not an iPhone)') + ' (needs 16.4+)', !ios || ios[0] > 16 || (ios[0] === 16 && ios[1] >= 4), 'Update iOS: Settings → General → Software Update.');
  add('Notifications supported here', !!(window.Notification && 'PushManager' in window && 'serviceWorker' in navigator), 'Not available in this view. It only works from the Home Screen icon on iOS 16.4+.');
  add('Signed in to your account', !!AUTH, 'Settings → Cloud account → sign in.');
  const perm = window.Notification ? Notification.permission : 'unsupported';
  add('Permission: ' + perm, perm === 'granted', perm === 'denied' ? 'iPhone Settings → Notifications → Growth → Allow Notifications ON. Then tap Re-check.' : 'Tap “Turn on now” below and choose Allow when iOS asks.');
  let reg = null, sub = null;
  try { reg = await navigator.serviceWorker.getRegistration(); } catch { }
  add('Background worker running', !!(reg && reg.active), 'Close the app fully, reopen it online, wait 10 seconds, then Re-check.');
  try { sub = reg && await reg.pushManager.getSubscription(); } catch { }
  add('This phone has a push address', !!sub, 'Tap “Turn on now” below.');
  let srv = false;
  try { if (AUTH && sub) { const r = await sb('/rest/v1/push_subs?select=endpoint'); const d = r.ok ? await r.json() : []; srv = d.some(x => x.endpoint === sub.endpoint); } } catch { }
  add('Server knows this phone', srv, 'Tap “Turn on now” below.');
  return out;
}
async function doctorSheet() {
  sheet(`<h2>Notification Doctor</h2><p class="lead">Checking everything that has to be true for ringing reminders…</p><div id="docrows"><div class="empty" style="padding:14px">Running checks…</div></div>
    <div id="docmsg" class="small" style="margin:12px 0;min-height:20px"></div>
    <button class="btn block" data-a="docFix">🔔 Turn on now</button>
    <div class="grid2" style="margin-top:10px"><button class="btn ghost" data-a="docTest">Send test ring</button><button class="btn ghost" data-a="docRecheck">Re-check</button></div>`);
  await docRender();
}
async function docRender() {
  const el = $('#docrows'); if (!el) return;
  const c = await doctorChecks(), bad = c.find(x => !x.ok);
  el.innerHTML = c.map(x => `<div class="item"><div style="font-size:20px;width:26px">${x.ok ? '✅' : '❌'}</div><div class="grow"><div class="t">${esc(x.t)}</div>${x.ok ? '' : `<div class="small mute">${esc(x.fix)}</div>`}</div></div>`).join('');
  const m = $('#docmsg'); if (m && !m.dataset.k) m.innerHTML = bad ? '👉 <b>Next:</b> ' + esc(bad.fix) : '🎉 Everything checks out. Tap <b>Send test ring</b>, lock your phone, and wait up to a minute.';
  if (m) delete m.dataset.k;
}
Object.assign(A, {
  doctor: () => doctorSheet(), docRecheck: () => docRender(),
  docFix: async () => { const m = $('#docmsg'); m.dataset.k = 1; m.textContent = 'Working…'; const r = await enablePushCore(); m.dataset.k = 1; m.innerHTML = (r.ok ? '✅ ' : '⚠️ ') + esc(r.msg); await docRender(); m.dataset.k = 1; m.innerHTML = (r.ok ? '✅ ' : '⚠️ ') + esc(r.msg); },
  docTest: async () => { const m = $('#docmsg'); m.dataset.k = 1; await testPush(); m.dataset.k = 1; m.innerHTML = '⏱ Test queued. Lock your phone now. It should ring within a minute.'; },
});

async function testPush() {
  if (!AUTH) return toast('Sign in first.');
  if (!S.settings.pushOn) return toast('Step 1: tap “Turn on ringing reminders” and Allow. Then the test.');
  const r = await sb('/rest/v1/reminders?on_conflict=user_id,id', { method: 'POST', body: { user_id: AUTH.user.id, id: 'test:' + Date.now(), fire_at: new Date().toISOString(), title: '🔔 It rings!', body: 'Test from Growth. Lock your phone and wait up to a minute.' }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  toast(r.ok ? 'Test queued. Lock your phone. It should ring within ~60 seconds.' : '⚠️ Could not queue the test.');
}

/* ---------- timer on the lock screen (notification-based, replaced as state changes) ---------- */
async function timerPush(kind, t, x) {
  if (!AUTH || !S.settings.pushOn || S.settings.timerNotif === false || !t) return;
  try {
    const now = Date.now(), uidp = 'timer:' + t.start + ':';
    await sb('/rest/v1/reminders?sent=eq.false&id=like.timer:*', { method: 'DELETE' });   // drop pending check-ins
    const rows = [], row = (id, at, title, body) => rows.push({ user_id: AUTH.user.id, id, fire_at: new Date(at).toISOString(), title, body });
    const el = (typeof elapsed === 'function') ? elapsed(t) : now - t.start;
    if (kind === 'start' || kind === 'resume') {
      row(uidp + 'now' + now, now, (kind === 'start' ? '▶ ' : '▶ Back on: ') + t.activity, `${L(t.layer).n} · ${kind === 'start' ? 'started ' + time12(new Date(t.start).toTimeString().slice(0, 5)) : dur(el / 60000) + ' so far'}`);
      const every = S.settings.timerCheck == null ? 60 : +S.settings.timerCheck;
      if (every > 0) for (let i = 1; i <= 4; i++) row(uidp + 'chk' + now + ':' + i, now + i * every * 60000, '⏱️ ' + t.activity, `${dur(el / 60000 + i * every)} so far. ${i === 4 ? 'Still going? Tap to check in.' : 'Keep it up 💪'}`);
    } else if (kind === 'pause') row(uidp + 'now' + now, now, '⏸ ' + t.activity, 'Paused at ' + dur(el / 60000));
    else if (kind === 'stop') row(uidp + 'now' + now, now, `✔ ${dur(x.mins)} of ${L(t.layer).n} banked`, t.activity);
    else if (kind === 'discard') row(uidp + 'now' + now, now, '⏹ Timer binned', t.activity);
    if (!rows.length) return;
    await sb('/rest/v1/reminders?on_conflict=user_id,id', { method: 'POST', body: rows, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    fetch(SB.url + '/functions/v1/send-reminders', { method: 'POST' }).catch(() => { });   // deliver right away instead of waiting for the next minute
  } catch (e) { /* offline: the timer still works, notification is skipped */ }
}

/* ---------- UI ---------- */
function updateCloudUI() {
  const el = $('#cloudstat'); if (!el) return;
  const sy = S.sync;
  el.innerHTML = AUTH ? `Signed in as <b>${esc(AUTH.user.email)}</b><br>${sy.err ? '⚠️ ' + esc(sy.err) : sy.last ? '☁️ Last synced ' + new Date(sy.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Not synced yet'}` : '';
}
function accountSheet(mode) {
  mode = mode || 'up';
  sheet(`<h2>${mode === 'up' ? 'Create your account' : 'Welcome back'}</h2><p class="lead">${mode === 'up' ? 'One login keeps everything safe in the cloud: new phone, lost phone, same life.' : 'Sign in and your data walks right back in.'}</p>
    <form data-form="auth" data-m="${mode}"><label class="f"><span>Email</span><input type="email" name="email" autocomplete="email" autocapitalize="none" placeholder="you@email.com" value="${esc(S.settings.accountEmail || '')}" required style="width:100%;background:rgba(var(--ink),.06);border:1px solid var(--line);border-radius:calc(var(--r)*.62);padding:13px 15px;font-size:16px;min-height:48px;outline:none"></label>
    <label class="f"><span>Password (6+ characters)</span><input type="password" name="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" placeholder="Something only you know" required minlength="6" style="width:100%;background:rgba(var(--ink),.06);border:1px solid var(--line);border-radius:calc(var(--r)*.62);padding:13px 15px;font-size:16px;min-height:48px;outline:none"></label>
    <button class="btn block" type="submit">${mode === 'up' ? 'Create account' : 'Sign in'}</button></form>
    <button class="link" data-a="accountMode" data-m="${mode === 'up' ? 'in' : 'up'}" style="display:block;margin:16px auto 0">${mode === 'up' ? 'Already have an account? Sign in' : 'New here? Create an account'}</button>`);
}
Object.assign(FORMS, {
  auth: async (f, d, sub) => {
    const btn = sub || f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'One sec…'; }
    try { await cloudAuth(f.dataset.m, d.get('email'), d.get('password')); closeSheet(); toast(f.dataset.m === 'up' ? '🎉 Account created. Syncing your life…' : '👋 Signed in. Syncing…'); }
    catch (e) { toast('⚠️ ' + e.message); if (btn) { btn.disabled = false; btn.textContent = f.dataset.m === 'up' ? 'Create account' : 'Sign in'; } }
  },
});
Object.assign(A, {
  account: () => accountSheet('up'), accountMode: t => accountSheet(t.dataset.m),
  syncNow: () => syncNow(true), signOut: () => { if (confirm('Sign out? Your data stays on this phone and in the cloud.')) { signOut(); closeSheet(); render({ still: true }); } },
  enablePush: () => enablePush(), testPush: () => testPush(),
  timerNotif: t => { S.settings.timerNotif = S.settings.timerNotif === false; save(); t.textContent = S.settings.timerNotif === false ? 'Timer notifications: OFF' : 'Timer notifications: ON'; },
  cloudLater: () => { S.settings.cloudSkip = true; save(); render({ still: true }); },
});

/* ---------- boot ---------- */
setInterval(() => { if (AUTH && !document.hidden) syncNow(); }, 45000);
window.addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
if (AUTH) setTimeout(() => syncNow(), 800);


/* ---------- recently deleted (local trash + anything the cloud remembers) ---------- */
async function cloudDeletedActivities() {
  if (!AUTH) return [];
  const r1 = await sb('/rest/v1/records?select=id,data,u&kind=eq.activity&deleted=eq.true&order=u.desc&limit=200');
  if (!r1.ok) return [];
  const tomb = await r1.json();
  let backups = [];
  try { const r2 = await sb('/rest/v1/backups?select=day,data&order=day.desc&limit=10'); if (r2.ok) backups = await r2.json(); } catch { }
  return tomb.filter(x => !S.activities.some(a => a.name === x.id) && !(S.settings.renamed || []).includes(x.id)).map(x => {
    let layer = null; for (const b of backups) { const f = ((b.data && b.data.activities) || []).find(a => a.name === x.id); if (f) { layer = f.layer; break; } }
    return { name: x.id, layer };
  });
}
function delRow(x, i) {
  return `<div class="item"><span class="tag" style="--c:${L(x.layer || 'study').c}">${L(x.layer || 'study').i} ${L(x.layer || 'study').n}</span><div class="grow t ellip">${esc(x.name)}</div><button class="btn sm" data-a="restoreAct" data-n="${esc(x.name)}" data-l="${x.layer || ''}">Restore</button></div>`;
}
async function deletedSheet() {
  const local = (S.trash || []).filter(x => x.kind === 'activity' && !S.activities.some(a => a.name === x.name));
  sheet(`<h2>Recently deleted</h2><p class="lead">Nothing here is gone for good. Tap Restore to bring an activity back, with all its past sessions still attached.</p>
    <div id="delloc">${local.length ? local.map(delRow).join('') : '<div class="small mute" style="margin-bottom:8px">Nothing deleted on this phone.</div>'}</div>
    <label class="f" style="margin-top:14px"><span>Also remembered in your cloud</span></label><div id="delcloud" class="small mute">${AUTH ? 'Looking in your cloud…' : 'Sign in to search the cloud.'}</div>`);
  if (!AUTH) return;
  try {
    const found = (await cloudDeletedActivities()).filter(x => !local.some(l => l.name === x.name)), el = $('#delcloud');
    if (el) el.innerHTML = found.length ? found.map(delRow).join('') : 'Nothing extra in the cloud.';
  } catch { const el = $('#delcloud'); if (el) el.textContent = 'Could not reach the cloud right now.'; }
}
Object.assign(A, {
  deleted: () => deletedSheet(),
  restoreAct: t => {
    const name = t.dataset.n, layer = t.dataset.l || 'study';
    if (!S.activities.some(a => a.name === name)) S.activities.push({ name, layer });
    S.trash = (S.trash || []).filter(x => !(x.kind === 'activity' && x.name === name));
    save(); t.closest('.item').remove(); render({ still: true });
    toast(`♻️ “${name}” is back${t.dataset.l ? '' : ' (layer set to Study. Change it by re-adding if needed)'}.`);
  },
});


/* ---------- cloud usage, storage warnings, developer mode ---------- */
const fmtB = n => { n = +n || 0; return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB'; };
const usageLimits = () => ({ db: (S.settings.limDb || 500) * 1048576, sto: (S.settings.limSto || 1024) * 1048576 });
async function checkUsage(force) {
  if (!authed()) return null;
  const sy = S.sync;
  if (!force && sy.usage && Date.now() - sy.usage.fetched < 6 * 3600e3) return sy.usage;
  try {
    const r = await sb('/rest/v1/rpc/usage_stats', { method: 'POST', body: {} });
    if (!r.ok) throw new Error('usage ' + r.status);
    sy.usage = { ...(await r.json()), fetched: Date.now() }; save(true);
    return sy.usage;
  } catch { return sy.usage || null; }
}
function usageLevel() {
  const u = S.sync.usage; if (!u) return null;
  const L = usageLimits(), db = u.db_bytes / L.db, sto = u.storage_bytes_all / L.sto, worst = Math.max(db, sto);
  return { db, sto, worst, level: worst >= .95 ? 'critical' : worst >= .8 ? 'warn' : worst >= .65 ? 'watch' : 'ok' };
}
const localChars = () => { try { return JSON.stringify(S).length; } catch { return 0; } };
const bar2 = (p, c) => `<div class="bar" style="--c:${c};margin:6px 0 4px"><i style="width:${Math.min(100, p * 100)}%"></i></div>`;
const lvlColor = p => p >= .95 ? '#ff4d5e' : p >= .8 ? '#ffb84d' : 'var(--acc)';
async function devSheet() {
  sheet(`<h2>Developer panel</h2><p class="lead">Live numbers straight from your Supabase project and this phone.</p><div id="devbody"><div class="empty" style="padding:18px">Fetching…</div></div>`);
  await devRender(true);
}
async function devRender(force) {
  const el = $('#devbody'); if (!el) return;
  const u = await checkUsage(force), L = usageLimits(), sy = S.sync;
  let est = null; try { est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch { }
  let persisted = false; try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch { }
  const row = (k, v) => `<div class="row between small" style="padding:5px 0"><span class="mute">${k}</span><b style="text-align:right">${v}</b></div>`;
  const pendingImgs = S.entries.reduce((n, e) => n + (e.images || []).filter(m => !m.up).length, 0), loc = localChars() / 5e6;
  const lv = usageLevel();
  el.innerHTML = (u ? `<div class="card" style="margin:0 0 12px"><h3>☁️ Cloud (Supabase)</h3>
      <div class="small">Database <b>${fmtB(u.db_bytes)}</b> of ${fmtB(L.db)} · ${(u.db_bytes / L.db * 100).toFixed(1)}%</div>${bar2(u.db_bytes / L.db, lvlColor(u.db_bytes / L.db))}
      <div class="small" style="margin-top:10px">File storage (all photos) <b>${fmtB(u.storage_bytes_all)}</b> of ${fmtB(L.sto)} · ${(u.storage_bytes_all / L.sto * 100).toFixed(1)}%</div>${bar2(u.storage_bytes_all / L.sto, lvlColor(u.storage_bytes_all / L.sto))}
      <div class="small mute" style="margin-top:8px">${lv && lv.level === 'ok' ? '✅ Plenty of room.' : lv && lv.level === 'watch' ? '👀 Getting there. Nothing to do yet.' : '⚠️ Running low. See advice on the Today tab.'} Estimated headroom: <b>${fmtB(Math.min(L.db - u.db_bytes, L.sto - u.storage_bytes_all))}</b> on the tighter limit.</div></div>
    <div class="card" style="margin:0 0 12px"><h3>🗃️ Your data in the cloud</h3>${row('Records (pages, logs, tasks…)', u.records.toLocaleString() + ' · ' + fmtB(u.records_bytes))}${row('Daily backups', u.backups + ' · ' + fmtB(u.backups_bytes))}${row('Photos', u.photos + ' · ' + fmtB(u.photos_bytes))}${row('Reminders waiting', u.reminders_pending)}${row('Phones registered for push', u.push_phones)}${row('Measured', new Date(u.fetched).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</div>`
    : `<div class="card" style="margin:0 0 12px"><h3>☁️ Cloud (Supabase)</h3><div class="small mute">${authed() ? 'Couldn’t read cloud usage right now. Check your connection and refresh.' : 'Sign in to see cloud usage.'}</div></div>`) +
    `<div class="card" style="margin:0 0 12px"><h3>📱 This phone</h3>
      <div class="small">App data <b>${fmtB(localChars() * 2)}</b> of ~5 MB browser limit · ${(loc * 100).toFixed(1)}%</div>${bar2(loc, lvlColor(loc))}
      ${est ? row('Total site storage (incl. photos)', fmtB(est.usage) + ' of ' + fmtB(est.quota)) : ''}${row('Protected from clean-up', persisted ? 'Yes 🔒' : 'Standard')}${row('Photos waiting to upload', pendingImgs)}</div>
    <div class="card" style="margin:0 0 12px"><h3>🔐 Session & sync</h3>${row('Signed in as', authed() ? esc(AUTH.user.email) : AUTH && AUTH.needsLogin ? 'Expired · ' + esc(AUTH.user.email) : 'Not signed in')}${authed() ? row('Access key renews', new Date(AUTH.expires_at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' (automatic)') : ''}${row('Last sync', sy.last ? new Date(sy.last).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never')}${row('Changes waiting to upload', Object.keys(sy.d || {}).length)}${row('Last sync error', sy.err ? esc(sy.err) : 'none')}${row('Build', 'v13')}</div>
    <div class="card" style="margin:0 0 12px"><h3>⚙️ Plan limits used for warnings</h3><div class="grid2">
      <label class="f" style="margin:0"><span>Database (MB)</span><input type="number" min="50" step="50" data-lim="limDb" value="${S.settings.limDb || 500}" inputmode="numeric"></label>
      <label class="f" style="margin:0"><span>File storage (MB)</span><input type="number" min="100" step="100" data-lim="limSto" value="${S.settings.limSto || 1024}" inputmode="numeric"></label></div>
      <div class="small mute" style="margin-top:8px">Defaults are the Supabase Free plan (500 MB database, 1 GB files). If you upgrade, raise these.</div></div>
    <div class="grid2"><button class="btn ghost" data-a="devRefresh">↻ Refresh</button><button class="btn ghost" data-a="devResync">Re-pull everything</button></div>`;
}
Object.assign(A, {
  devToggle: () => { S.settings.dev = !S.settings.dev; save(); const b = $('#devbox'); if (b) b.innerHTML = devBoxHtml(); toast(S.settings.dev ? '🛠️ Developer mode ON' : 'Developer mode off'); },
  devPanel: () => devSheet(), devRefresh: () => devRender(true),
  devResync: () => { S.sync.rev = 0; toast('Pulling everything fresh…'); syncNow(true); },
  reconnect: () => accountSheet('in'),
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset && t.dataset.lim) { S.settings[t.dataset.lim] = Math.max(1, +t.value || 0) || undefined; saveSoon(); } });

/* keep the session warm, and redraw now that we know who is signed in */
setInterval(() => { if (AUTH && !AUTH.needsLogin && !document.hidden) ensureToken().catch(() => { }); }, 10 * 60000);
setInterval(() => { if (authed() && !document.hidden) checkUsage().then(() => { if (!$('#sheet') && !$('#onb') && !(document.activeElement && document.activeElement.matches('input,textarea'))) render({ still: true }); }); }, 6 * 3600e3);
if (authed()) setTimeout(() => checkUsage().then(() => { if (!$('#sheet') && !$('#onb') && ui.tab === 'today') render({ still: true }); }), 2500);
if (typeof render === 'function') render({ still: true });
