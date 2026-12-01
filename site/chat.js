/* ==========================================================================
   The member app's chat screen (ChatScreen + ChatMessageBubble), on the phone kit,
   with A2UI surfaces from Simi drawn under her replies.
   ========================================================================== */
(function () {
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MEMBER = 'Testing';
  const NOTE = 'Simi can make mistakes. Please double-check responses.';

  const S = { offset: 0, busy: false, attachments: [], last: null, surfaces: {}, logCount: 0 };

  /* ---------------- clock ---------------- */
  const phoneNow = () => new Date(Date.now() + S.offset);
  const fmtTime = (d) => { const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  const localISO = (d) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  function setClock(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const t = new Date(); t.setHours(h, m, 0, 0);
    S.offset = t.getTime() - Date.now();
    $('#clock').value = hhmm;
    paintStatusBar();
  }
  function paintStatusBar() { const el = $('.sbar span'); if (el) { const d = phoneNow(); el.textContent = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; } }

  /* ---------------- phone ---------------- */
  const chatHTML = `<div class="chat">
    <div class="scroll transcript" id="tx"><div class="tpad" id="tpad"><div class="dayrow"><span class="daypill t-cap cm">Today</span></div><div id="msgs"></div></div></div>
    <div class="topfade" id="fade"></div>
    <div class="fheader" id="fhead"><div class="hrow">${menuBtn()}<div class="right">
      <button type="button" class="iconbtn2" aria-label="Search messages">${ic('search', 24, 'var(--tx)')}</button>
      <button type="button" class="iconbtn2" aria-label="Notifications">${healMark()}</button></div></div></div>
    <div class="cwrap"><div class="cbox" id="cbox"></div><p class="mnote">${NOTE}</p></div>
  </div>`;

  const box = $('#phone');
  function fit() { fitPhone(box, { maxHeight: $('.phonecol').clientHeight }); box.style.width = `${(429.43 * scaleOf())}px`; }
  function scaleOf() { const m = /scale\(([\d.]+)\)/.exec($('.device', box)?.style.transform || ''); return m ? Number(m[1]) : 1; }

  function mount() {
    box.style.width = '429.43px';
    mountPhone(box, screen(chatHTML), { maxHeight: $('.phonecol').clientHeight });
    fit();
    const h = $('#fhead').offsetHeight;
    $('#tpad').style.paddingTop = `calc(${h}px + var(--md))`;
    $('#fade').style.height = `${h}px`;
    renderComposer();
    paintStatusBar();
  }
  window.addEventListener('resize', fit);
  setInterval(paintStatusBar, 15000);

  /* ---------------- messages ---------------- */
  const msgs = () => $('#msgs');
  const scrollDown = () => { const tx = $('#tx'); requestAnimationFrame(() => tx.scrollTo({ top: tx.scrollHeight, behavior: 'smooth' })); };
  function senderHead(who) {
    return who === 'nia'
      ? `<div class="shead">${mascot(28)}<span class="t-cap c2">Simi</span></div>`
      : `<div class="shead"><span class="t-cap c2">You</span><span class="avatar">${MEMBER.slice(0, 1).toUpperCase()}</span></div>`;
  }
  function addUser(text, images) {
    const cont = S.last === 'user';
    S.last = 'user';
    const photo = images && images.length;
    const row = document.createElement('div');
    row.className = `mrow user${cont ? ' cont' : ''}`;
    row.innerHTML = `<div class="ucol">${cont ? '' : senderHead('user')}<div class="bub user${photo ? ' photo' : ''}">
      ${(images || []).map((u) => `<img src="${u}" alt="Photo">`).join('')}
      ${text ? `<p class="t-bs txt">${esc(text)}</p>` : ''}<span class="stamp">${fmtTime(phoneNow())}</span></div></div>`;
    msgs().appendChild(row);
    scrollDown();
  }
  function addPending() {
    const row = document.createElement('div');
    row.className = 'mrow nia';
    row.innerHTML = `<div class="typingpill" aria-label="Simi is typing">${mascot(28)}<span class="dots"><i></i><i></i><i></i></span></div>`;
    msgs().appendChild(row);
    scrollDown();
    return {
      status(text) {
        const t = text.trim().replace(/(\.{2,}|…)+$/u, '');
        row.innerHTML = `<div class="statusrow" aria-live="polite">${mascot(28)}<p class="t-bs c2">${esc(t)}…</p></div>`;
      },
      remove() { row.remove(); },
      row,
    };
  }
  function thumbs() {
    return `<span class="thumbs"><button type="button" data-vote="up" aria-label="Helpful">${ic('thumb-up', 18, 'var(--tx2)')}</button><button type="button" data-vote="down" aria-label="Not helpful">${ic('thumb-down', 18, 'var(--tx2)')}</button></span>`;
  }
  function addSimi(text, surfaceEnv, before, opts) {
    opts = opts || {};
    const cont = S.last === 'nia';
    S.last = 'nia';
    const row = document.createElement('div');
    row.className = `mrow nia${cont ? ' cont' : ''}`;
    const wide = surfaceEnv && !surfaceEnv.createSurface.surfaceId.startsWith('choice');
    row.innerHTML = `<div class="ncol${wide ? ' wide' : ''}">${cont ? '' : senderHead('nia')}<div class="bub nia"><p class="t-bs txt"></p><div class="slot-in"></div>
      <div class="bfooter"><span class="time">${fmtTime(phoneNow())}</span>${thumbs()}</div></div><div class="slot-below"></div></div>`;
    if (before) before.replaceWith(row); else msgs().appendChild(row);
    row.querySelector('.thumbs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-vote]'); if (!b) return;
      const on = b.classList.toggle('on');
      row.querySelectorAll('.thumbs button').forEach((x) => { if (x !== b) { x.classList.remove('on'); x.innerHTML = ic(`thumb-${x.dataset.vote}`, 18, 'var(--tx2)'); } });
      b.innerHTML = on ? ic(`thumb-${b.dataset.vote}-filled`, 18, b.dataset.vote === 'up' ? 'var(--p)' : 'var(--err)') : ic(`thumb-${b.dataset.vote}`, 18, 'var(--tx2)');
    });
    const p = row.querySelector('.txt');
    const done = () => {
      if (surfaceEnv) {
        const sf = new A2UI.Surface(surfaceEnv, { onAction, icon: ic });
        S.surfaces[sf.id] = sf;
        const below = sf.id.startsWith('choice');
        sf.el.classList.toggle('below', below);
        row.querySelector(below ? '.slot-below' : '.slot-in').appendChild(sf.el);
      }
      scrollDown();
    };
    if (opts.instant) { p.textContent = text; done(); return row; }
    // useSmoothStreamingText: up to 8 characters every 16 ms. Paced by the clock, so a busy or
    // throttled tab doesn't slow the reveal down.
    const t0 = performance.now();
    const tick = () => {
      const shown = Math.min(text.length, Math.ceil(((performance.now() - t0) / 16) * 4));
      p.textContent = text.slice(0, shown);
      scrollDown();
      if (shown >= text.length) { done(); return; }
      setTimeout(tick, 16);
    };
    tick();
    return row;
  }

  /* ---------------- A2UI log ---------------- */
  function log(dir, env) {
    const el = $('#log');
    if (!S.logCount) el.innerHTML = '';
    S.logCount += 1;
    const type = Object.keys(env).find((k) => k !== 'version');
    const body = env[type] || {};
    const d = document.createElement('details');
    d.innerHTML = `<summary><span class="dir ${dir}">${dir === 'in' ? 'Simi → app' : 'app → Simi'}</span><span>${type}${body.surfaceId ? ` · ${esc(body.surfaceId)}` : ''}${body.name ? ` · ${esc(body.name)}` : ''}</span></summary><pre>${esc(JSON.stringify(env, null, 2))}</pre>`;
    el.prepend(d);
  }

  /* ---------------- talking to Simi ---------------- */
  // One model call through the edge function, which holds the NIM key.
  async function llm(messages, tools) {
    const r = await fetch('/api/llm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, tools }) });
    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error || `HTTP ${r.status}`);
    return d.message;
  }
  // The chat's state lives here in the page (Netlify keeps nothing between calls).
  let SESSION = null;
  function turnContent(body, t) {
    const E = window.SimiEngine;
    if (body.kind === 'event') return body.event === 'workout_synced' ? E.events.workoutSynced(SESSION) : E.events.mealReminder(body.slot || 'lunch');
    if (body.kind === 'action') {
      const act = body.action.action;
      // Answered buttons turn into a tick + label straight away, before Simi replies.
      if (['same_session_answer', 'reminder_answer', 'log_plan_choice'].includes(act.name)) {
        t.updates.push(E.answered(act.surfaceId, body.userMessage || 'Done', act.name === 'same_session_answer' ? 'buttons' : 'chips'));
      }
      return `${body.userMessage || ''}\n\n[Tapped in card ${act.surfaceId}: action ${act.name}, context ${JSON.stringify(act.context || {})}]`;
    }
    if (!body.images || !body.images.length) return body.text || '';
    return [{ type: 'text', text: body.text || '(photo)' }, ...body.images.map((url) => ({ type: 'image_url', image_url: { url } }))];
  }
  async function turn(body) {
    S.busy = true; renderComposer();
    const pend = addPending();
    try {
      SESSION.now = phoneNow();
      const t = new window.SimiEngine.Turn(SESSION);
      for await (const ev of t.run(turnContent(body, t), llm)) handle(ev, pend);
    } catch (err) {
      pend.remove();
      addSimi('Simi is having trouble responding right now. Please try again in a moment.', null);
      console.error(err);
    }
    S.busy = false; renderComposer();
  }
  function handle(ev, pend) {
    if (ev.type === 'status') pend.status(ev.text);
    else if (ev.type === 'a2ui') ev.messages.forEach(apply);
    else if (ev.type === 'done') {
      if (ev.surface) log('in', ev.surface);
      addSimi(ev.reply, ev.surface, pend.row);
      if (ev.tools) console.info('Simi tools', ev.tools);
    } else if (ev.type === 'error') {
      pend.remove();
      addSimi('Simi is having trouble responding right now. Please try again in a moment.', null);
      console.error(ev.text);
    }
  }
  function apply(env) {
    log('in', env);
    if (env.updateComponents) S.surfaces[env.updateComponents.surfaceId]?.updateComponents(env.updateComponents.components);
    if (env.updateDataModel) { const u = env.updateDataModel; S.surfaces[u.surfaceId]?.updateDataModel(u.path, u.value); }
    if (env.deleteSurface) { S.surfaces[env.deleteSurface.surfaceId]?.el.remove(); delete S.surfaces[env.deleteSurface.surfaceId]; }
  }
  function onAction(env, userMessage) {
    if (S.busy) return;
    if (env.action.name === 'update_portions') {
      const items = env.action.context.items || [];
      userMessage = items.map((i) => {
        const q = i.qty; const u = i.unit || '';
        const unitWord = q > 1 ? (/(s|sh|ch|x)$/.test(u) ? `${u}es` : `${u}s`) : u;
        return u.toLowerCase() === i.name.toLowerCase() ? `${q} ${unitWord}` : `${q} ${unitWord} ${i.name.toLowerCase()}`;
      }).join(', ');
    }
    log('out', env);
    addUser(userMessage);
    turn({ kind: 'action', action: env, userMessage });
  }
  function sendText(text) {
    const images = S.attachments.slice();
    if (S.busy || (!text.trim() && !images.length)) return;
    S.attachments = [];
    addUser(text.trim(), images);
    turn({ kind: 'message', text: text.trim(), images });
    const ta = $('#ta'); if (ta) ta.value = '';
    renderComposer();
  }

  /* ---------------- composer ---------------- */
  function renderComposer(keepFocus) {
    const cb = $('#cbox'); if (!cb) return;
    const prev = $('#ta')?.value || '';
    const stacked = S.attachments.length > 0;
    const canSend = !S.busy && (prev.trim().length > 0 || stacked);
    const plus = `<button type="button" class="cbtn" id="plus" aria-label="Add photo">${ic('plus', 22 * KMS, 'var(--tx)')}</button>`;
    const mic = `<button type="button" class="cbtn circ36" aria-label="Speak your message">${ic('mic', 22 * KMS, 'var(--tx)')}</button>`;
    const send = `<button type="button" class="cbtn circ36 send${canSend ? ' on' : ''}" id="send" aria-label="Send" ${canSend ? '' : 'disabled'}>${ic('send-plane', 28 * KMS, canSend ? '#fff' : 'var(--muted-a)')}</button>`;
    const ta = `<textarea id="ta" rows="1" placeholder="Ask anything" aria-label="Message">${esc(prev)}</textarea>`;
    cb.className = `cbox${stacked ? ' stacked' : ''}`;
    cb.innerHTML = stacked
      ? `<div class="attach">${S.attachments.map((u, i) => `<span class="thumb"><img src="${u}" alt=""><button type="button" data-rm="${i}" aria-label="Remove selected photo">${ic('close', 10, 'var(--tx)')}</button></span>`).join('')}</div>${ta}<div class="crow" style="justify-content:space-between">${plus}<span class="crow">${mic}${send}</span></div>`
      : `<div class="crow">${plus}${ta}${mic}${send}</div>`;
    const t = $('#ta');
    const grow = () => { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 96 * KMS * 1.0)}px`; };
    grow();
    t.addEventListener('input', () => {
      grow();
      const on = !S.busy && (t.value.trim().length > 0 || S.attachments.length > 0);
      const sb = $('#send'); sb.disabled = !on; sb.classList.toggle('on', on);
      sb.innerHTML = ic('send-plane', 28 * KMS, on ? '#fff' : 'var(--muted-a)');
    });
    $('#send').addEventListener('click', () => sendText(t.value));
    $('#plus').addEventListener('click', () => $('#file').click());
    cb.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { S.attachments.splice(Number(b.dataset.rm), 1); renderComposer(); }));
    if (keepFocus) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
  }
  $('#file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    S.attachments.push(await downscale(f, 1024));
    renderComposer(true);
  });
  function downscale(file, max) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = URL.createObjectURL(file);
    });
  }

  /* ---------------- scenarios ---------------- */
  const SCEN = [
    { tag: 'P1', title: 'Lunch reminder with buttons', time: '13:00',
      try: 'Simi nudges for lunch with three buttons. Tap "Log my planned lunch", then pick the dish you had.',
      run: () => turn({ kind: 'event', event: 'meal_reminder', slot: 'lunch' }), label: 'Send the 1:00 pm reminder' },
    { tag: 'M1', title: 'A meal with no meal named', time: '13:40',
      try: 'Simi logs it straight away by the time and shows Breakfast, Lunch, Snack and Dinner chips. Tap a different one.',
      text: 'had 2 idlis with sambar and a filter coffee', label: 'Send "had 2 idlis with sambar and a filter coffee"' },
    { tag: 'M2', title: 'Change a portion on the log card', time: '16:45',
      try: 'The meal is named, so no chips. Use + or − on an item, watch the total change, then tap Save portions.',
      text: 'for my snack I had a cup of masala chai and 2 marie biscuits', label: 'Send "for my snack I had…"' },
    { tag: 'W1', title: 'Same session?', time: '17:30',
      try: 'Google Health sends a strength session that overlaps Day 12, played in the app. Tap Same session or Separate.',
      run: () => turn({ kind: 'event', event: 'workout_synced' }), label: 'Google Health syncs a session' },
    { tag: 'Q1', title: 'A question about the past', time: '18:10',
      try: 'Simi counts from the log and draws a bar per day. Tap a bar to see what you had that day.',
      text: 'how many times did I have coffee in the last 7 days?', label: 'Send "how many times did I have coffee…"' },
  ];
  function renderScenarios() {
    $('#scenarios').innerHTML = SCEN.map((s, i) => `<div class="scen"><div class="top"><span class="tag">${s.tag}</span><b>${esc(s.title)}</b></div>
      <span class="try">${esc(s.try)}</span><div class="acts"><button type="button" class="pbtn fill" data-run="${i}">${esc(s.label)}</button></div>
      <span class="note">Sets the phone time to ${fmtTime(new Date(`2000-01-01T${s.time}:00`))}. You can also type your own message.</span></div>`).join('');
    $('#scenarios').addEventListener('click', (e) => {
      const b = e.target.closest('[data-run]'); if (!b || S.busy) return;
      const s = SCEN[Number(b.dataset.run)];
      setClock(s.time);
      if (s.run) s.run(); else sendText(s.text);
    });
  }

  /* ---------------- start ---------------- */
  async function start(resetServer) {
    msgs().innerHTML = '';
    S.last = null; S.surfaces = {};
    if (resetServer || !SESSION) SESSION = new window.SimiEngine.Session(phoneNow());
    // This morning's exchange (static), so the screen opens like a real day.
    const real = S.offset; const t = new Date(); t.setHours(8, 30, 0, 0); S.offset = t - Date.now();
    addUser('cappuccino and 2 boiled eggs');
    S.offset = t - Date.now() + 60000;
    addSimi('Logged as your breakfast: a cappuccino and 2 boiled eggs, about 250-300 kcal. A good protein start to Day 12!', null, null, { instant: true });
    S.offset = real;
  }
  $('#reset').addEventListener('click', () => { if (!S.busy) start(true); });
  $('#clock').addEventListener('change', (e) => setClock(e.target.value));

  mount();
  const n = new Date(); setClock(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`);
  renderScenarios();
  start(true);
})();
