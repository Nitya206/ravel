/* ── Which reminders go out, and when ──
   Once a day the AI reads the reminders it may decide and answers with its choices.
   push-client.js applies them under fixed limits. Opens and quick follow-through are noted for next time. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C || !window.RavelAgent) return;

  const KEY = 'ravel_decisions_v1', LOG = 'ravel_notify_log_v1', TRIED = '__sync_decide_day', BOOKED = '__sync_push_booked', OPENS = 'ravel-opens';
  const DAY = 86400000, SOON = 30 * 60000, WAIT = 5000;
  const { ymd, str, pick } = C.util;
  const on = () => { const p = window.RavelAgent.prefs(); return !!(p.ok && p.auto); };
  const ms = (v) => { const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? t : 0; };

  // ---------- Learning ----------

  // The times something was really done in an app, or nothing where the app keeps no time.
  const done = {
    study: () => [...(C.read('todosState_v4', {}).todos || []).map((t) => ms(t.completedAt)), ...C.read('study_sessions_v1', []).map((s) => ms(s.start))],
    care: () => Object.values(C.read('rituals_v1', {}).log || {}).flatMap((d) => Object.values(d).map((e) => ms(e.at))),
    money: () => (C.read('budget_v1', {}).expenses || []).map((e) => ms(e.ts)),
    breaks: () => C.read('phub_library', []).map((x) => ms(x.lastActivityAt)),
  };
  const PAGE = { 'Study-Schedule-Pro.html': ['study'], 'rituals-tracker.html': ['care'], 'Shopping-List.html': ['money'], 'Procrastination-Hub.html': ['breaks'], 'index.html': Object.keys(done) };

  const opens = async () => {
    const out = [];
    try {
      if (!window.caches || !(await caches.has(OPENS))) return out;
      const box = await caches.open(OPENS);
      for (const req of await box.keys()) { try { out.push(await (await box.match(req)).json()); } catch { /* An unreadable note is dropped. */ } await box.delete(req); }
    } catch { /* A page without cache access learns from what was done. */ }
    return out;
  };

  const learn = async () => {
    const seen = await opens(), now = Date.now(), log = C.read(LOG, {});
    let booked = {};
    try { booked = JSON.parse(localStorage.getItem(BOOKED) || '{}') || {}; } catch { /* Nothing to add. */ }
    for (const [k, b] of Object.entries(booked)) if (b.pick && b.at <= now && !log[k]) log[k] = { at: b.at, tag: b.tag, url: b.url, kind: k.split(':')[0] };
    for (const o of seen) {
      const hit = Object.values(log).filter((x) => x.tag === o.tag && x.at <= o.at + 60000).sort((a, b) => b.at - a.at)[0];
      if (hit && !hit.opened) hit.opened = o.at;
    }
    for (const [k, x] of Object.entries(log)) {
      if (x.at < now - 30 * DAY) { delete log[k]; continue; }
      const apps = PAGE[String(x.url || '').split(/[?#]/)[0].split('/').pop()];
      if (x.done !== undefined || !apps || now < x.at + SOON) continue;
      x.done = apps.some((a) => { try { return done[a]().some((t) => t >= x.at && t <= x.at + SOON); } catch { return false; } });
    }
    C.write(LOG, log);
    return log;
  };

  const past = (log) => {
    const out = {};
    for (const x of Object.values(log)) {
      const n = out[x.kind] ||= { sent: 0, opened: 0, actedOn: 0 };
      n.sent++; if (x.opened) n.opened++; if (x.done) n.actedOn++;
    }
    return out;
  };

  // ---------- The request ----------

  const WHEN = 'YYYY-MM-DD HH:MM';
  const list = (name, description, properties, required) => ({ name, description, parameters: { type: 'object', required: ['items'], properties: { items: { type: 'array', items: { type: 'object', properties, required } } } } });
  const TOOLS = [
    list('decide_notifications', 'Say what happens to each reminder in state.reminders. Send all of them in one call.', {
      key: str('Key from state.reminders'), action: pick(['keep', 'move', 'reword', 'join', 'drop'], 'What to do'), into: str('For join, the key that stays'),
      time: str('For move, ' + WHEN + ' on the same day'), title: str('New short title, for reword or join'), body: str('New short text, for reword or join'), reason: str('Why, in a few plain words'),
    }, ['key', 'action', 'reason']),
    list('extra_reminders', 'Add a reminder that a notice calls for. Use it rarely.', {
      text: str('Short message'), time: str(WHEN + ', within the next day'), link: pick(['study', 'breaks', 'habits', 'care', 'money', 'home'], 'App to open'), reason: str('Why, in a few plain words'),
    }, ['text', 'time', 'reason']),
  ];
  const ASK = 'Choose my reminders for the next day. Keep the ones that help, move them to a time I am likely to act, join ones that belong together and drop the noise. At most 4 a day, none from 11 pm to 7 am or during class. state.past shows what I open and act on. A "habit" reminder has no text, so only keep, move or drop it. An exam reminder can only be kept or reworded. Use plain short words and no number that is not in the data.';

  const clock = (t) => { const d = new Date(t); return ymd(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  // A time the AI gave, if it is still ahead and outside the night. A bare HH:MM means the given day.
  const time = (v, day) => {
    const m = /^(?:(\d{4}-\d{2}-\d{2})[ T])?([01]\d|2[0-3]):([0-5]\d)$/.exec(String(v || '').trim());
    if (!m || (!m[1] && !day)) return 0;
    const t = ms((m[1] || day) + 'T' + m[2] + ':' + m[3]);
    return t > Date.now() && +m[2] >= 7 && +m[2] < 23 ? t : 0;
  };
  const cut = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  // New words may only repeat numbers that the app worked out.
  const honest = (words, source) => { const had = new Set(source.match(/\d+/g) || []); return (words.match(/\d+/g) || []).every((n) => had.has(n)); };

  // Turns the answer into a record, or nothing when no part of it can be used.
  const read = (calls, rows, facts) => {
    const by = new Map(rows.map((r) => [r.key, r])), items = {}, seen = new Set(), extra = [];
    const given = (name) => (calls || []).filter((c) => c?.name === name).flatMap((c) => Array.isArray(c.args?.items) ? c.args.items : []).filter((x) => x && typeof x === 'object');
    let used = 0;
    for (const x of given('decide_notifications')) {
      const r = by.get(x.key);
      if (!r || seen.has(x.key) || !['keep', 'move', 'reword', 'join', 'drop'].includes(x.action)) continue;
      const item = { action: x.action, reason: cut(x.reason, 100), was: r.was };
      if (x.action === 'move') {
        item.at = time(x.time, ymd(new Date(r.at)));
        if (!item.at || r.exam || ymd(new Date(item.at)) !== ymd(new Date(r.at))) continue;
      }
      if (x.action === 'drop' && r.exam) continue;
      const to = x.action === 'join' ? by.get(x.into) : null;
      if (x.action === 'join') {
        if (!to || to === r || r.habit || r.exam || to.habit || to.exam) continue;
        item.into = to.key; item.intoWas = to.was;
      }
      const title = cut(x.title, 60), body = cut(x.body, 160), source = [r.title, r.body, to?.title, to?.body, item.at ? clock(item.at) : '', facts].join(' ');
      if (!r.habit && ['move', 'reword', 'join'].includes(x.action) && title && body && honest(title + ' ' + body, source)) { item.title = title; item.body = body; }
      if ((x.action === 'join' || x.action === 'reword') && !item.title) continue;
      seen.add(x.key); used++;
      if (x.action !== 'keep') items[x.key] = item;
    }
    for (const x of given('extra_reminders')) {
      const text = cut(x.text, 60), at = time(x.time), reason = cut(x.reason, 100);
      if (!text || !at || at > Date.now() + DAY || extra.length >= 4 || !honest(text + ' ' + reason, facts) || extra.some((e) => e.text === text)) continue;
      extra.push({ at, text, reason, link: ['study', 'breaks', 'habits', 'care', 'money'].includes(x.link) ? x.link : 'home' }); used++;
    }
    return used ? { items, extra } : null;
  };

  let busy = false;
  const choose = async () => {
    const A = window.RavelAgent, P = window.TrackersPush, day = ymd(), had = C.read(KEY, null);
    if (busy || document.hidden || navigator.onLine === false || !on() || !P?.candidates || !P.prefs().enabled) return;
    // One request a day. A record from another device counts too.
    if ((had?.day === day && had.until > Date.now()) || localStorage.getItem(TRIED) === day) return;
    busy = true;
    try {
      const log = await learn(), rows = P.candidates(), notices = C.notices().slice(0, 12).map((n) => n.text);
      if (!rows.length && !notices.length) return;
      localStorage.setItem(TRIED, day);
      // The habit's own reminder goes out as a time and nothing else.
      const reminders = rows.map((r) => r.habit ? { key: r.key, kind: 'habit', time: clock(r.at) } : { key: r.key, kind: r.kind, time: clock(r.at), title: r.title, body: r.body, exam: r.exam || undefined });
      const state = { ...C.see(), notices, reminders, past: past(log) }, made = Date.now();
      const out = await A.call({ text: ASK, tools: TOOLS, state });
      const answer = read(out?.calls, rows, JSON.stringify([notices, state.study, state.money, state.care, state.breaks, reminders]));
      if (!answer || !on() || C.read(KEY, null)?.made > made) return;
      C.write(KEY, { v: 1, made, until: made + DAY, day, ...answer });
      P.replan();
    } catch (e) { console.warn('[notify]', e.message); }
    finally { busy = false; }
  };

  const opened = () => { if (on()) learn().then(choose).catch((e) => console.warn('[notify]', e.message)); };
  // The wait lets the first sync bring in another device's choices.
  window.RavelAgent.ready.then(() => setTimeout(opened, WAIT));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) opened(); });
  addEventListener('ravel-agent-auto', (e) => {
    if (e.detail?.on) { localStorage.removeItem(TRIED); opened(); }
    window.TrackersPush?.replan?.();
  });
})();
