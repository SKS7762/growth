'use strict';
/* ============================================================
   Intro: welcome (name + date of birth) → animated 3D tour.
   The tour uses throw-away demo visuals drawn in this file only.
   It never reads or writes your real data, so skipping or finishing
   leaves nothing behind.
   ============================================================ */
const ONB_CSS = `
#onb{position:fixed;inset:0;z-index:100;background:var(--bg);background-image:var(--bg-img);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
  padding:calc(var(--sat) + 14px) 20px calc(var(--sab) + 20px);animation:enter .5s var(--ease)}
.onb-in{max-width:440px;margin:0 auto;width:100%;min-height:100%;display:flex;flex-direction:column;gap:14px}
.onb-top{display:flex;justify-content:space-between;align-items:center;min-height:30px}
.onb-in h1{margin:0;font-size:34px;letter-spacing:-.03em;line-height:1.05;font-weight:800}
.onb-in h1 span{background:linear-gradient(90deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
.onb-in h2{margin:0 0 6px;font-size:24px;letter-spacing:-.02em}
.onb-in p{margin:0;color:var(--mute);line-height:1.5;font-size:15px}
.stage{perspective:1000px;height:330px;display:grid;place-items:center;touch-action:pan-y;flex:none}
.tilt{transform-style:preserve-3d;transform:rotateX(var(--rx,8deg)) rotateY(var(--ry,-14deg));transition:transform .25s ease-out}
.phone{position:relative;width:250px;height:310px;border-radius:30px;padding:16px 14px;background:var(--bg);background-image:var(--bg-img);color:var(--text);font-family:var(--font);
  border:1px solid var(--line);box-shadow:0 34px 60px rgba(0,0,0,.45),0 0 0 6px rgba(var(--ink),.08);transform-style:preserve-3d;animation:float 5s ease-in-out infinite}
@keyframes float{50%{transform:translateY(-12px)}}
.stack{position:relative;width:130px;height:130px;margin-top:70px;transform-style:preserve-3d;transform:rotateX(62deg) rotateZ(-35deg);animation:spin 16s linear infinite}
@keyframes spin{to{transform:rotateX(62deg) rotateZ(325deg)}}
.slab{position:absolute;inset:0;border-radius:24px;background:var(--c);opacity:.95;transform:translateZ(calc(var(--i) * 24px));box-shadow:0 10px 26px rgba(0,0,0,.35),inset 0 0 0 2px rgba(255,255,255,.25);animation:slabs 3.2s ease-in-out infinite;animation-delay:calc(var(--i) * .16s)}
@keyframes slabs{50%{transform:translateZ(calc(var(--i) * 34px))}}
.pop{transform:translateZ(var(--z,0));animation:pop .7s var(--ease) both;animation-delay:var(--d,0s)}
@keyframes pop{from{opacity:0;transform:translateZ(var(--z,0)) translateY(16px) scale(.88)}to{opacity:1;transform:translateZ(var(--z,0))}}
.z1{--z:22px}.z2{--z:44px}.z3{--z:64px}
.m-card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px 12px;margin-bottom:10px;font-size:12px}
.m-card.hero{background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--acc-t);border:0}
.m-t{font-size:9px;letter-spacing:.09em;color:var(--mute);font-weight:700;margin-bottom:6px;text-transform:uppercase}
.hero .m-t{color:inherit;opacity:.7}.m-s{font-size:11px;opacity:.75}.m-row{display:flex;align-items:center;gap:10px}
.m-r{display:flex;gap:8px;align-items:center;padding:4px 0}
.m-ck{width:16px;height:16px;border-radius:50%;border:1.5px solid var(--mute);display:grid;place-items:center;font-size:9px;color:transparent;flex:none}
.m-ck.tk{animation:tick .35s both;animation-delay:var(--d)}
@keyframes tick{to{background:var(--acc);border-color:var(--acc);color:var(--acc-t);transform:scale(1.15)}}
.m-bar{height:6px;border-radius:6px;background:rgba(var(--ink),.1);overflow:hidden;flex:1}
.m-bar i{display:block;height:100%;background:var(--c);width:var(--w);animation:bw 1.3s var(--ease) both;animation-delay:var(--d)}
@keyframes bw{from{width:0}}
@keyframes dash{from{stroke-dashoffset:var(--c)}}
@keyframes rise{from{transform:scaleY(0)}}
.m-clock{font-size:27px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.m-mood{display:flex;justify-content:space-between;font-size:20px}.m-mood span{opacity:.4;filter:grayscale(1)}
.m-mood span.on{opacity:1;filter:none;animation:bounce 1.2s ease-in-out infinite}
@keyframes bounce{50%{transform:translateY(-6px) scale(1.2)}}
.m-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:10px}
.m-cal b{height:22px;display:grid;place-items:center;border-radius:7px;font-weight:600;position:relative}
.m-cal b.sel{background:var(--acc);color:var(--acc-t);animation:pop .6s var(--ease) 1s both}
.m-cal b.dot::after{content:"";position:absolute;bottom:2px;width:4px;height:4px;border-radius:50%;background:var(--acc2);animation:pop .5s ease both;animation-delay:var(--d)}
.m-cols{display:flex;align-items:flex-end;gap:6px;height:90px}
.m-cols div{flex:1;display:flex;flex-direction:column-justify;justify-content:flex-end;gap:1px;height:100%}
.m-cols i{display:block;border-radius:3px;background:var(--c);height:var(--h);transform-origin:bottom;animation:rise .9s var(--ease) both;animation-delay:var(--d)}
.dots{display:flex;justify-content:center;gap:7px}.dots i{width:7px;height:7px;border-radius:7px;background:rgba(var(--ink),.2);transition:all .3s var(--ease)}
.dots i.on{width:22px;background:var(--acc)}
.sw7{display:flex;gap:6px;justify-content:center;margin-top:8px}.sw7 i{width:14px;height:14px;border-radius:50%;border:2px solid transparent;transition:all .3s}.sw7 i.on{border-color:var(--text);transform:scale(1.3)}
.onb-slide{animation:enter .45s var(--ease);display:flex;flex-direction:column;gap:14px;flex:1}
`;
(() => { const st = document.createElement('style'); st.textContent = ONB_CSS; document.head.appendChild(st); })();

function startOnboarding(replay) {
  if ($('#onb')) return;
  const w = document.createElement('div'); w.id = 'onb';
  document.body.appendChild(w); document.body.classList.add('lock');
  let timers = [], idx = 0;
  const stop = () => { timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; };
  const close = msg => {
    stop(); w.remove(); document.body.classList.remove('lock');
    S.settings.onboarded = true; save(); render(); if (msg) toast(msg);
  };
  // pointer tilt for the 3D stage
  w.addEventListener('pointermove', e => {
    const st = e.target.closest('.stage'); const t = $('.tilt', w); if (!st || !t) return;
    const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    t.style.setProperty('--ry', (-14 + x * 34) + 'deg'); t.style.setProperty('--rx', (8 - y * 24) + 'deg');
  });

  /* ---- step 1: welcome ---- */
  function welcome() {
    stop();
    const maxD = today();
    w.innerHTML = `<div class="onb-in onb-slide">
      <div class="stage" style="height:270px"><div class="tilt" style="--rx:0deg;--ry:0deg"><div class="stack">${Object.keys(LAYERS).map((k, i) => `<div class="slab" style="--c:${LAYERS[k].c};--i:${i}"></div>`).join('')}</div></div></div>
      <div><h1>Hey you. Let’s get your life <span>sorted</span>.</h1><p style="margin-top:8px">Seven layers of you — body, mind, study, work and more — tracked in one private place. No account. No cloud. No judgment (okay, a little).</p></div>
      <form id="onb-f" style="margin-top:auto">
        <label class="f"><span>What do we call you?</span><input type="text" name="name" placeholder="Your name" required autocomplete="given-name" autocapitalize="words" value="${esc(S.settings.name || '')}"></label>
        <label class="f"><span>Birthday (for cake and life math)</span><input type="date" name="dob" required max="${maxD}" min="1900-01-01" value="${esc(S.settings.dob || '')}"></label>
        <button class="btn block" type="submit">Let’s go →</button>
        <div class="small mute" style="text-align:center;margin-top:10px">Stays private. Only you can read your data.</div>
        <button type="button" class="link" data-o="signin" style="display:block;margin:12px auto 0">Already have an account? Sign in</button>
      </form></div>`;
    $('#onb-f', w).addEventListener('submit', e => {
      e.preventDefault(); const d = new FormData(e.target), name = d.get('name').trim(), dob = d.get('dob');
      if (!name) return toast('We need something to call you. “Hey you” gets old.');
      if (!dob || dob > today() || dob < '1900-01-01') return toast('That birthday doesn’t compute. Time travel is not supported.');
      S.settings.name = name; S.settings.dob = dob; save(); account('up');
    });
  }

  /* ---- step 2: account ---- */
  function account(mode) {
    stop();
    const up = mode !== 'in';
    w.innerHTML = `<div class="onb-in onb-slide"><div class="onb-top"><span class="small mute">Step 2 of 4</span><button class="link" data-o="skipacc">Skip for now</button></div>
      <div><h2 style="font-size:30px;line-height:1.1">${up ? 'Make an account. Save your life.' : 'Welcome back.'}</h2><p>${up ? 'Your data lives on this phone <b>and</b> in a private cloud vault, so a lost phone isn’t a lost life. It also powers reminders that actually ring.' : 'Sign in and your data walks right back in.'}</p></div>
      <form id="onb-acc"><label class="f"><span>Email</span><input type="email" name="email" autocomplete="email" autocapitalize="none" placeholder="you@email.com" required></label>
        <label class="f"><span>Password (6+ characters)</span><input type="password" name="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="Something only you know" required minlength="6"></label>
        <button class="btn block" type="submit">${up ? 'Create account' : 'Sign in'}</button></form>
      <button class="link" data-o="swmode" data-m="${up ? 'in' : 'up'}" style="align-self:center">${up ? 'Already have one? Sign in' : 'New here? Create an account'}</button>
      <div class="small mute" style="text-align:center;margin-top:auto">Skip it and the app still works, local only. You can set this up later in Settings.</div></div>`;
    $('#onb-acc', w).addEventListener('submit', async e => {
      e.preventDefault(); const d = new FormData(e.target), b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'One sec…';
      try { await cloudAuth(up ? 'up' : 'in', d.get('email'), d.get('password')); }
      catch (err) { toast('⚠️ ' + err.message); b.disabled = false; b.textContent = up ? 'Create account' : 'Sign in'; return; }
      if (!document.body.contains(w)) return;           // returning user: sync already closed the intro
      if (S.settings.onboarded) return close('Welcome back. Everything is here.');
      toast(up ? '🎉 Account created. Your data is now backed up.' : '👋 Signed in.'); acts();
    });
  }

  /* ---- step 3: your own activities ---- */
  function acts() {
    stop();
    const list = () => S.activities.length ? S.activities.map(a => `<span class="tag" style="--c:${L(a.layer).c}">${L(a.layer).i} ${esc(a.name)}</span>`).join('') : '<span class="small mute">Nothing yet. Totally fine.</span>';
    w.innerHTML = `<div class="onb-in onb-slide"><div class="onb-top"><span class="small mute">Step 3 of 4</span><button class="link" data-o="cont">Skip</button></div>
      <div><h2 style="font-size:30px;line-height:1.1">What do you actually do all day?</h2><p>List the things you want to track. Your list, your rules. Add more anytime.</p></div>
      <form id="onb-a"><label class="f"><span>Activity</span><input type="text" name="activity" placeholder="Organic chem, Pilates, Guitar, Doomscrolling…" autocomplete="off"></label>
        ${layerPicker('study')}<button class="btn block" type="submit" style="margin-top:14px">＋ Add it</button></form>
      <div class="chips" id="onb-list">${list()}</div>
      <div><div class="small mute" style="margin-bottom:8px">Blank mind? Borrow a generic one:</div><div class="chips">${IDEAS.map(([n, l]) => `<button class="chip dash" data-o="idea" data-n="${esc(n)}" data-l="${l}">${L(l).i} ${n}</button>`).join('')}</div></div>
      <button class="btn block" data-o="cont" style="margin-top:auto">Show me around →</button></div>`;
    $('#onb-a', w).addEventListener('submit', e => {
      e.preventDefault(); const d = new FormData(e.target), n = (d.get('activity') || '').trim();
      if (!n) return toast('Type an activity first. Any activity.');
      ensureActivity(n, d.get('layer')); save(); e.target.reset(); $('#onb-list', w).innerHTML = list(); toast(`Added “${n}”.`);
    });
  }

  /* ---- demo slides (visual only) ---- */
  const ring = `<svg width="62" height="62" style="transform:rotate(-90deg);flex:none"><circle cx="31" cy="31" r="26" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="7"/><circle cx="31" cy="31" r="26" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-dasharray="163" style="--c:163;stroke-dashoffset:34;animation:dash 1.8s var(--ease) .4s both"/></svg>`;
  const task = (t, d, done) => `<div class="m-r pop" style="--d:${d}s"><span class="m-ck ${done ? 'tk' : ''}" style="--d:${d + .6}s">✓</span><span>${t}</span></div>`;
  const bar = (n, c, wd, d, v) => `<div class="m-row" style="margin:5px 0"><span style="width:52px">${n}</span><div class="m-bar" style="--c:${c};--w:${wd}%;--d:${d}s"><i></i></div><span class="m-s" style="width:30px;text-align:right">${v}</span></div>`;
  const SL = [
    { t: 'Your day, at a glance', d: 'One screen: focus ring, streak, tasks, what’s next. Like a dashboard, but you’re the car.',
      ui: () => `<div class="m-card hero z1 pop" style="--d:.1s"><div class="m-row">${ring}<div><b style="font-size:20px">4.8h</b><div class="m-s">Momentum building</div><div class="m-s">🔥 7-day streak</div></div></div></div>
        <div class="m-card z2 pop" style="--d:.5s"><div class="m-t">To-do today</div>${task('Finish the chapter', .9, true)}${task('Gym session', 1.2, true)}${task('Revise the scary bits', 1.5, false)}</div>
        <div class="m-card z1 pop" style="--d:1.9s"><div class="m-row"><b>10:00 AM</b><span>Big exam</span><span style="margin-left:auto">🔔</span></div></div>` },
    { t: 'Receipts for your time', d: 'Tap an activity, the clock runs. Every hour lands in a layer of your life automatically. Surprisingly satisfying.',
      ui: () => `<div class="m-card hero z1 pop" style="--d:.1s"><div class="m-s">▶ Tracking now</div><b>📚 Calculus lecture</b><div class="m-clock" data-tick="2537">00:42:17</div></div>
        <div class="m-card z2 pop" style="--d:.5s"><div class="m-t">By layer</div>${bar('📚 Study', '#4dabf7', 90, .8, '2h')}${bar('💪 Body', '#ff6b6b', 55, 1, '1h')}${bar('🧠 Mind', '#b48cff', 22, 1.2, '20m')}${bar('💼 Work', '#ffb84d', 70, 1.4, '1h 30m')}</div>`,
      run: () => { const el = $('[data-tick]', w); let n = +el.dataset.tick; timers.push(setInterval(() => { n++; el.textContent = clockStr(n * 1000); }, 1000)); } },
    { t: 'Dear diary, it’s me again', d: 'Mood, wins, gratitude, free rant. Private, searchable, saved as you type. Therapy-adjacent, minus the invoice.',
      ui: () => `<div class="m-card z1 pop" style="--d:.1s"><div class="m-t">Mood</div><div class="m-mood"><span>😞</span><span>😕</span><span>😐</span><span class="on">🙂</span><span>😄</span></div></div>
        <div class="m-card z2 pop" style="--d:.5s;min-height:110px"><div class="m-t">Your day</div><div data-type="Aced the chemistry quiz, then a strong gym session. Feeling focused and proud. Tomorrow: integrals first." style="line-height:1.5"></div></div>
        <div class="m-card z1 pop" style="--d:.9s"><div class="m-t">🏆 Wins</div><span class="m-s">Stayed consistent 7 days</span></div>`,
      run: () => { const el = $('[data-type]', w), txt = el.dataset.type; let i = 0; timers.push(setTimeout(() => timers.push(setInterval(() => { el.textContent = txt.slice(0, ++i); if (i >= txt.length) clearInterval(timers[timers.length - 1]); }, 38)), 800)); } },
    { t: 'Tiny wins, big energy', d: 'Daily tasks, weekly goals, confetti when you finish. Unfinished stuff? Drag it forward. No shame.',
      ui: () => `<div class="m-card z1 pop" style="--d:.1s"><div class="m-row" style="justify-content:center;gap:6px"><span style="padding:5px 18px;border-radius:9px;background:var(--acc);color:var(--acc-t);font-weight:700">Daily</span><span style="padding:5px 18px" class="m-s">Weekly</span></div></div>
        <div class="m-card z2 pop" style="--d:.4s"><div class="m-t">3 tasks · 66%</div><div class="m-bar" style="--c:var(--acc);--w:66;--d:1.5s;margin-bottom:6px"><i></i></div>${task('Problem set', .8, true)}${task('Read chapter 5', 1.1, true)}${task('Reply to that email', 1.4, false)}</div>`},
    { t: 'Future you says thanks', d: 'Events, reminders, repeats. Send them to the iPhone Calendar for proper lock-screen nagging.',
      ui: () => { let g = ''; for (let i = 1; i <= 21; i++) g += `<b class="${i === 12 ? 'sel' : ''} ${[3, 7, 12, 15, 19].includes(i) ? 'dot' : ''}" style="--d:${.6 + i * .04}s">${i}</b>`; return `<div class="m-card z1 pop" style="--d:.1s"><div class="m-cal">${g}</div></div>
        <div class="m-card z3 pop" style="--d:1.3s"><div class="m-row"><b>10:00 AM</b><div><div>Big exam</div><div class="m-s">Hall B · repeats weekly</div></div><span style="margin-left:auto">🔔</span></div></div>`; } },
    { t: 'Your life, but with graphs', d: 'Charts, streaks, mood trends and weekly targets. Plus honest coach notes that gently roast what you’re neglecting.',
      ui: () => { const C = ['#4dabf7', '#ff6b6b', '#ffb84d', '#b48cff'], cols = [[30, 20, 10], [40, 30, 0], [20, 15, 25], [55, 20, 10], [35, 0, 30], [60, 25, 10], [45, 30, 15]];
        return `<div class="m-card z1 pop" style="--d:.1s"><div class="m-t">Hours per day</div><div class="m-cols">${cols.map((c, i) => `<div>${c.map((h, j) => h ? `<i style="--h:${h}%;--c:${C[j]};--d:${.4 + i * .12}s"></i>` : '').join('')}</div>`).join('')}</div></div>
        <div class="m-card z2 pop" style="--d:1.4s"><div class="m-t">Weekly targets</div>${bar('📚 Study', '#4dabf7', 80, 1.7, '12/15h')}${bar('💪 Body', '#ff6b6b', 45, 1.9, '2/4h')}</div>`; } },
    { t: 'Pick your vibe', d: 'Seven themes: Midnight Oil, Aurora, Golden Hour, Paper Trail, Touch Grass, Cyber Gremlin and Void. Change anytime.', theme: true,
      ui: () => `<div class="m-card hero z1"><div class="m-row">${ring}<div><b style="font-size:20px">4.8h</b><div class="m-s">Momentum building</div></div></div></div>
        <div class="m-card z2"><div class="m-t">To-do today</div>${task('Finish the chapter', 0, true)}${task('Gym session', 0, true)}</div>
        <div class="sw7">${THEMES.map(t => `<i style="background:${t.sw[0]}"></i>`).join('')}</div>`,
      run: () => { const ph = $('.phone', w), sw = $$('.sw7 i', w); let i = 0; const go = () => { ph.dataset.theme = THEMES[i].id; sw.forEach((s, k) => s.classList.toggle('on', k === i)); i = (i + 1) % THEMES.length; }; go(); timers.push(setInterval(go, 1500)); } },
  ];

  /* ---- step 2: tour ---- */
  function tour(i) {
    stop(); idx = i; const s = SL[i], last = i === SL.length - 1;
    w.scrollTop = 0;
    w.innerHTML = `<div class="onb-in onb-slide"><div class="onb-top"><span class="small mute">Step 4 of 4 · ${i + 1}/${SL.length}</span><button class="link" data-o="skip">${last ? '' : 'Skip the tour'}</button></div>
      <div class="stage"><div class="tilt"><div class="phone">${s.ui()}</div></div></div>
      <div><h2>${s.t}</h2><p>${s.d}</p></div>
      <div class="dots" style="margin-top:auto">${SL.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row" style="gap:10px">${i ? '<button class="btn ghost" data-o="back">Back</button>' : ''}<button class="btn grow" data-o="next">${last ? `Let’s go, ${esc(S.settings.name.split(' ')[0])} →` : 'Next'}</button></div>
      ${last ? '<div class="small mute" style="text-align:center">That demo was never saved. Your app starts spotless.</div>' : ''}</div>`;
    if (s.run) s.run();
  }
  w.addEventListener('click', e => {
    const b = e.target.closest('[data-o]'); if (!b) return;
    const o = b.dataset.o;
    if (o === 'cont') return tour(0);
    if (o === 'signin') return account('in');
    if (o === 'swmode') return account(b.dataset.m);
    if (o === 'skipacc') return acts();
    if (o === 'idea') { ensureActivity(b.dataset.n, b.dataset.l); save(); $('#onb-list', w).innerHTML = S.activities.map(a => `<span class="tag" style="--c:${L(a.layer).c}">${L(a.layer).i} ${esc(a.name)}</span>`).join(''); return toast(`Added “${b.dataset.n}”.`); }
    if (o === 'next') idx === SL.length - 1 ? close(replay ? 'Tour closed' : `Welcome, ${S.settings.name.split(' ')[0]}. Try not to be too productive. 🚀`) : tour(idx + 1);
    else if (o === 'back') tour(idx - 1);
    else if (o === 'skip') close(replay ? 'Tour closed' : `Welcome, ${S.settings.name.split(' ')[0]}. Try not to be too productive. 🚀`);
  });
  let sx = 0;
  w.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  w.addEventListener('touchend', e => {
    if (!$('.phone', w)) return; const dx = e.changedTouches[0].clientX - sx;
    if (dx < -70 && idx < SL.length - 1) tour(idx + 1); else if (dx > 70 && idx > 0) tour(idx - 1);
  }, { passive: true });

  replay ? tour(0) : welcome();
}

if (!S.settings.onboarded) startOnboarding(false);
