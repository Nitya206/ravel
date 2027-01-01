/* ── RAVEL AGENT · WHAT IT CAN SEE AND DO ──
   Every action writes the same record its app writes, returns a plain line about it, and can be undone.
   Finishing a task, starting a timer and marking a class run in Study itself, which owns those rules. */
(function () {
  'use strict';

  const DAY = 86400000, REMIND = 'ravel_reminders_v1', GO = '__sync_agent_go', MEMORY = 'ravel_memory_v1', KEPT = '__sync_agent_kept';
  const two = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  const clock = (m) => m == null ? undefined : two(Math.floor(m / 60) % 24) + ':' + two(m % 60);
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const text = (v, max = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  // Daily's day starts at 4 am, so a late night still counts for the day before.
  const careDay = () => { const d = new Date(); if (d.getHours() < 4) d.setDate(d.getDate() - 1); return ymd(d); };
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && ymd(new Date(v + 'T12:00')) === v;
  const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');
  const fail = (m) => { throw new Error(m); };

  // A trial works on this copy and saves nothing.
  let trial = null;
  const peek = (k) => trial?.has(k) ? trial.get(k) : localStorage.getItem(k);
  const read = (k, fallback) => {
    const raw = peek(k);
    if (raw === null) return fallback;
    try { return JSON.parse(raw) ?? fallback; } catch { return fail('That app\'s saved data could not be read, so nothing was changed.'); }
  };

  // ---------- Writes and undo ----------

  let batch = null;
  const put = (k, raw) => {
    if (trial) return void trial.set(k, raw);
    const before = localStorage.getItem(k);
    if (before === raw) return;
    window.TrackersSync?.meant?.(k);
    if (raw === null) localStorage.removeItem(k); else localStorage.setItem(k, raw);
    if (batch) { const x = batch.get(k); batch.set(k, { before: x ? x.before : before, after: raw }); }
    window.TrackersSync?.touched?.(k, before, raw);
  };
  const write = (k, v) => put(k, JSON.stringify(v));

  // Takes one request back out of what is stored now. Changes made since then stay.

  const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const same = (x, y) => {
    if (x === y) return true;
    if (Array.isArray(x)) return Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i]));
    return plain(x) && plain(y) && [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
  };
  const holds = (x, y) => same(x, y) || (plain(x) && plain(y) && Object.keys(x).every((k) => same(x[k], y[k])));
  const rows = (...lists) => lists.every((l) => l.every((v) => plain(v) && v.id != null));
  const STAMP = /^(updated|modified|lastModified|changed)(At)?$/;

  // b is before the request, a is after it and n is now. One count goes up for each part taken back or left.
  const revert = (b, a, n, sum) => {
    if (same(a, b)) return n;
    if (same(a, n)) { sum.did++; return b; }

    // A new record goes even when the app filled in more of it. A new map of records, such as a day, loses only its own.
    const map = plain(a) && Object.values(a).length && Object.values(a).every(plain);
    if (b === undefined && n !== undefined && !map && holds(a, n)) { sum.did++; return undefined; }
    if (n === undefined && b === undefined) return n;
    if (plain(a) && plain(n) && (b === undefined || plain(b))) {
      const out = { ...n };
      for (const k of new Set([...Object.keys(b || {}), ...Object.keys(a)])) {
        if (STAMP.test(k)) continue;
        const v = revert(b?.[k], a[k], n[k], sum);
        if (v === undefined) delete out[k]; else out[k] = v;
      }
      return b === undefined && !Object.keys(out).length ? undefined : out;
    }
    if (Array.isArray(a) && Array.isArray(n) && (b === undefined || Array.isArray(b))) {
      const was = b || [];
      if (rows(was, a, n)) {
        const of = (l, id) => l.find((x) => String(x.id) === String(id)), order = (l) => l.map((x) => String(x.id)).join();
        const out = n.flatMap((x) => { const v = of(a, x.id) || of(was, x.id) ? revert(of(was, x.id), of(a, x.id), x, sum) : x; return v === undefined ? [] : [v]; });
        was.forEach((x, i) => { if (!of(a, x.id) && !of(n, x.id)) { sum.did++; out.splice(Math.min(i, out.length), 0, x); } });
        const both = (l) => l.filter((x) => of(was, x.id) && of(a, x.id));
        if (order(both(was)) !== order(both(a)) && order(n) === order(a)) { const at = (x) => { const i = was.findIndex((y) => String(y.id) === String(x.id)); return i < 0 ? was.length : i; }; out.sort((x, y) => at(x) - at(y)); }
        return out;
      }
      const lack = (l, v) => !l.some((x) => same(x, v)), more = a.filter((v) => lack(was, v)), less = was.filter((v) => lack(a, v));
      if (more.length || less.length) { sum.did++; return [...n.filter((v) => lack(more, v)), ...less.filter((v) => lack(n, v))]; }
    }
    sum.left++;
    return n;
  };
  const undo = (changes) => {
    const sum = { did: 0, left: 0 };
    for (const [k, x] of changes) {
      const now = localStorage.getItem(k);
      if (now === x.after) { sum.did++; put(k, x.before); continue; }
      try {
        const v = revert(x.before === null ? undefined : JSON.parse(x.before), x.after === null ? undefined : JSON.parse(x.after), now === null ? undefined : JSON.parse(now), sum);
        put(k, v === undefined ? null : JSON.stringify(v));
      } catch { sum.left++; }
    }
    window.TrackersPush?.replan?.();
    return sum;
  };

  // ---------- Lookups ----------

  const todos = () => read('todosState_v4', {});
  const subjects = () => read('study_subjects_v1', []).filter((s) => !s.archived);
  const subjectOf = (q) => {
    const s = text(q).toLowerCase();
    if (!s) return null;
    const all = subjects(), exact = all.find((x) => [x.code, x.name, x.id].some((v) => String(v || '').toLowerCase() === s));
    if (exact) return exact;
    const near = all.filter((x) => (x.name + ' ' + x.code).toLowerCase().includes(s));
    return near.length === 1 ? near[0] : null;
  };
  const byId = (list, id, what) => list.find((x) => String(x.id) === String(id)) || fail('No ' + what + ' has that id. Read the app again.');
  const parts = () => ['dawn', 'morning', 'afternoon', 'evening', 'night'];
  const dueRitual = (r, day) => {
    const s = r.schedule || {}, d = new Date(day + 'T12:00');
    if (r.paused) return false;
    if (s.type === 'every') { const n = Math.round((d - new Date(s.start + 'T12:00')) / DAY); return n >= 0 && n % s.every === 0; }
    return (s.days || []).includes(d.getDay());
  };

  // ---------- What the AI is told ----------

  // The habit in Daily is described by numbers alone. Its habit is private, so its name is never read.
  const views = {
    study() {
      const list = todos().todos || [], live = read('study_live_session_v1', null);
      return {
        subjects: subjects().map((s) => ({ code: s.code, name: s.name })),
        openTasks: list.filter((t) => !t.completed && !t.archived).slice(0, 60).map((t) => ({ id: t.id, title: t.task, subject: t.subject, due: t.dueDate || undefined, time: t.dueTime || undefined, priority: t.priority, repeat: t.recurring || undefined })),
        exams: read('exams_v1', []).filter((x) => x.date >= ymd()).slice(0, 25).map((x) => ({ id: x.id, name: x.name, subject: x.subject, date: x.date, time: x.time || undefined, room: x.room })),
        today: (window.ClassDay?.on(ymd()) || []).map((c) => ({ kind: c.kind, name: c.name, start: clock(c.start), end: clock(c.end), room: c.room })),
        attendance: (read('attendanceState_v1', {}).subjects || []).filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, attended: c.currentPresent ?? c.present, total: c.currentTotal ?? c.total })),
        timerRunning: !!live && live.state !== 'ended',
      };
    },
    breaks() {
      return { library: read('phub_library', []).filter((x) => x.status !== 'graveyard').slice(0, 60).map((x) => ({ id: x.id, title: x.title, type: x.type, status: x.status, watched: (x.watchedEpisodes || []).length, total: x.totalEpisodes })) };
    },
    habits() {
      const z = read('zen_garden_data', {}), days = z.days || {}, d = new Date(), week = [];
      for (let i = 0; i < 7; i++) { const k = ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)); week.push({ day: k, marked: !!days[k], skipped: !!(z.skipped || {})[k] }); }
      return { note: 'One private habit. Call it "your habit".', lastSevenDays: week };
    },
    care() {
      const c = read('rituals_v1', {}), log = (c.log || {})[careDay()] || {};
      return { rituals: (c.routines || []).slice(0, 50).map((r) => ({ id: r.id, name: r.name, paused: r.paused || undefined, dueToday: dueRitual(r, careDay()), slots: (r.times?.length ? r.times : ['any time']).map((t, i) => ({ slot: i, time: t, state: log[r.id + '|' + i]?.s || 'open' })) })) };
    },
    money() {
      const b = read('budget_v1', {}), m = ymd().slice(0, 7), spent = (b.expenses || []).filter((e) => String(e.date).startsWith(m));
      return {
        month: { income: b.months?.[m]?.income, savePercent: b.months?.[m]?.savePct, spent: spent.reduce((n, e) => n + (+e.amt || 0), 0) },
        recent: (b.expenses || []).slice(-15).map((e) => ({ id: e.id, amount: e.amt, note: e.note, category: e.cat, date: e.date })),
        usuals: (b.usuals || []).map((u) => ({ name: u.name })),
        shopping: read('shopping_list_v1', []).filter((i) => !i.done).slice(0, 40).map((i) => ({ id: i.id, name: i.text, kind: i.kind, price: i.price ?? undefined })),
      };
    },
    notifications() {
      const p = window.TrackersPush?.prefs?.() || {};
      return {
        on: !!p.enabled, morningHour: p.digestHour, habitHour: p.zenHour, moneyHour: p.budgetHour,
        reminders: read(REMIND, []).filter((r) => r.days || r.date >= ymd()).map((r) => ({ id: r.id, text: r.text, date: r.date, time: r.time, repeatDays: r.days, pickedByAI: !!r.auto })),
        usualTimes: habitsOfDay(),
      };
    },
  };

  // The hour each part of the day is really used, from the last 30 days of ticks and spending.
  const habitsOfDay = () => {
    const since = Date.now() - 30 * DAY, hours = (list) => {
      const n = {};
      for (const t of list) if (t > since) { const h = new Date(t).getHours(); n[h] = (n[h] || 0) + 1; }
      return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => two(h) + ':00');
    };
    return {
      studies: hours(read('study_sessions_v1', []).map((s) => +s.start)),
      logsSpending: hours((read('budget_v1', {}).expenses || []).map((e) => +e.ts)),
    };
  };

  // An app outside the asked areas gives only its name, so the AI knows that it exists.
  // A request that names no feature gets the start of each long list. more_actions brings the rest.
  const SHORT = [['study', 'openTasks', 14], ['breaks', 'library', 12], ['breaks', 'dropped', 0], ['money', 'recent', 6], ['money', 'list', 10], ['learn', 'hardCards', 0], ['learn', 'recentSessions', 3]];
  const shorten = (out) => {
    let cut = false;
    for (const [app, list, n] of SHORT) if (out[app]?.[list]?.length > n) { out[app][list + 'Total'] = Math.max(out[app][list + 'Total'] || 0, out[app][list].length); out[app][list] = list === 'recent' ? out[app][list].slice(-n) : out[app][list].slice(0, n); cut = true; }
    if (cut) out.note = 'Long lists are shortened here. A ...Total says how many there are. Call more_actions for an area before you change or count what is not shown.';
  };
  const see = (only) => {
    const off = read('hub_apps_v1', {}).hidden || [], hidden = { study: 'study', breaks: 'proc', habits: 'zen', care: 'rituals', money: 'shopping' };
    const now = new Date(), out = { now: ymd(now) + ' ' + two(now.getHours()) + ':' + two(now.getMinutes()), weekday: now.toLocaleDateString('en-GB', { weekday: 'long' }) };
    out.appOpenNow = [['breaks', /Procrastination/], ['daily', /rituals|zen-garden/], ['money', /Shopping/], ['study', /Study-Schedule/]].find((x) => x[1].test(location.pathname))?.[0] || 'home';
    if (now.getHours() < 4) out.lateNight = 'It is past midnight and the person may still be up from the day before. Say which date you used for words like today, tonight and tomorrow.';
    const kept = read(MEMORY, []);
    if (kept.length) out.memory = kept.map((m) => ({ id: m.id, text: m.text }));
    for (const k of Object.keys(views)) if (!off.includes(hidden[k]) && (!only || only.includes(k))) { try { out[k] = views[k](); } catch (e) { out[k] = { problem: e.message }; } }
    if (!only) shorten(out);
    return out;
  };

  // ---------- Actions ----------

  const str = (description) => ({ type: 'string', description }), num = (description) => ({ type: 'number', description }), bool = (description) => ({ type: 'boolean', description });
  const pick = (values, description) => ({ type: 'string', enum: values, description });
  const DATE = 'YYYY-MM-DD', TIME = '24-hour HH:MM', WEEK = { type: 'array', items: { type: 'integer' }, description: 'Weekdays, 0 is Sunday' };
  const checkDay = (v) => v && !isDay(v) ? fail('Dates are ' + DATE) : v;
  const checkTime = (v) => v && !isTime(v) ? fail('Times are ' + TIME) : v;
  const later = (go, line) => { pending.push(go); return line; };
  let pending = [];

  const tools = {
    add_task: {
      about: 'Add a task in Study.', need: ['title'],
      args: { title: str('Task'), subject: str('Subject code or name from the list'), due: str(DATE), time: str(TIME), minutes: num('Estimated minutes'), priority: pick(['High', 'Medium', 'Low'], 'Priority'), repeat: pick(['daily', 'weekly', 'weekdays'], 'Repeat') },
      run(a) {
        const st = todos(), s = subjectOf(a.subject), title = text(a.title) || fail('The task needs a title');
        const due = checkDay(a.due) || (a.time || a.repeat ? ymd() : null);
        const t = { id: Math.max(Date.now(), ...(st.todos || []).map((x) => Math.floor(+x.id) + 1 || 0)), task: title, subject: s?.code || 'Other', priority: ['High', 'Low'].includes(a.priority) ? a.priority : 'Medium', kind: s ? 'study' : 'other', dueDate: due, dueWindow: null, dueTime: checkTime(a.time) || null,
          estimatedMinutes: a.minutes > 0 ? Math.round(a.minutes) : null, recurring: a.repeat || null, category: null, completed: false, accumulatedSeconds: 0, lastStartTime: null, createdAt: new Date().toISOString(), subtasks: [], sessionNotes: [], sessionRatings: [], isFocusTodo: false };
        if (s && s.id !== 's-other') t.subjectId = s.id;
        st.todos = [t, ...(st.todos || [])];
        write('todosState_v4', st);
        return 'Added task: ' + title + (due ? ', due ' + due : '') + (t.dueTime ? ' ' + t.dueTime : '');
      },
    },
    edit_task: {
      about: 'Change a task. Send only what changes.', need: ['id'],
      args: { id: num('Task id'), title: str('New title'), due: str(DATE + ', or "none"'), time: str(TIME + ', or "none"'), priority: pick(['High', 'Medium', 'Low'], 'Priority') },
      run(a) {
        const st = todos(), t = byId(st.todos || [], a.id, 'task');
        if (a.title) t.task = text(a.title);
        if (a.due) t.dueDate = a.due === 'none' ? null : checkDay(a.due);
        if (a.time) t.dueTime = a.time === 'none' ? null : checkTime(a.time);
        if (a.priority) t.priority = a.priority;
        write('todosState_v4', st);
        return 'Changed task: ' + t.task;
      },
    },
    finish_task: { about: 'Mark a task done.', need: ['id'], study: true, args: { id: num('Task id') }, check: (a) => 'Mark done: ' + byId(todos().todos || [], a.id, 'task').task,
      run(a) { const t = byId(todos().todos || [], a.id, 'task'); if (!t.completed) window.setTodoDone(t.id, true); return 'Done: ' + t.task; } },
    delete_task: {
      about: 'Delete a task.', need: ['id'], ask: (a) => 'Delete the task "' + byId(todos().todos || [], a.id, 'task').task + '"?', args: { id: num('Task id') },
      run(a) { const st = todos(), t = byId(st.todos || [], a.id, 'task'); st.todos = st.todos.filter((x) => x !== t); write('todosState_v4', st); return 'Deleted task: ' + t.task; },
    },
    add_exam: {
      about: 'Add an exam or CA in Study.', need: ['subject', 'date'],
      args: { subject: str('Subject code or name'), name: str('Such as CA 2 or Mid Term'), date: str(DATE), time: str(TIME), minutes: num('Length in minutes'), room: str('Room'), kind: pick(['ca1', 'ca2', 'ca3', 'mid', 'end'], 'Kind, only if clear'), topics: { type: 'array', items: { type: 'string' }, description: 'Topics to study' } },
      run(a) {
        const list = read('exams_v1', []), s = subjectOf(a.subject), code = s?.code || text(a.subject, 40) || fail('The exam needs a subject');
        if (!isDay(a.date)) fail('The exam needs a date, ' + DATE);
        const x = { id: Math.max(Date.now(), ...list.map((e) => +e.id + 1 || 0)), subject: code, name: text(a.name) || code + ' Exam', date: a.date, time: checkTime(a.time) || null, cat: 'regular', kind: a.kind || null, mode: ['mid', 'end'].includes(a.kind) ? 'theory' : null, topics: (a.topics || []).slice(0, 60).map((n) => ({ id: uid('x'), name: text(n), done: false })), v: 2 };
        if (s) x.subjectId = s.id;
        if (a.minutes >= 5 && a.minutes <= 600) x.durationMin = Math.round(a.minutes);
        if (text(a.room)) x.room = text(a.room, 40);
        write('exams_v1', [...list, x]);
        return 'Added exam: ' + code + ' ' + x.name + ', ' + x.date + (x.time ? ' ' + x.time : '');
      },
    },
    edit_exam: {
      about: 'Change an exam\'s name, time or room. To move its date, open it in Study.', need: ['id'], args: { id: num('Exam id'), name: str('Name'), time: str(TIME), room: str('Room') },
      run(a) { const list = read('exams_v1', []), x = byId(list, a.id, 'exam'); if (a.name) x.name = text(a.name); if (a.time) x.time = checkTime(a.time); if (a.room) x.room = text(a.room, 40); write('exams_v1', list); return 'Changed exam: ' + x.name; },
    },
    delete_exam: {
      about: 'Delete an exam.', need: ['id'], ask: (a) => 'Delete the exam "' + byId(read('exams_v1', []), a.id, 'exam').name + '"?', args: { id: num('Exam id') },
      run(a) { const list = read('exams_v1', []), x = byId(list, a.id, 'exam'); write('exams_v1', list.filter((e) => e !== x)); return 'Deleted exam: ' + x.name; },
    },
    start_timer: {
      about: 'Start a study timer, for a subject or a task.', study: true, args: { subject: str('Subject code or name'), taskId: num('Task id'), minutes: num('Minutes. Leave out for the usual length') },
      check(a) {
        const t = a.taskId ? byId(todos().todos || [], a.taskId, 'task') : null, s = subjectOf(a.subject);
        if (a.subject && !s) fail('No subject matches that name');
        return 'Start a' + (a.minutes > 0 ? ' ' + Math.round(a.minutes) + ' minute' : '') + ' timer' + (t ? ' for ' + t.task : s ? ' for ' + s.code : '');
      },
      run(a) {
        const line = this.check(a), s = subjectOf(a.subject);
        if (window.Study.session.start({ ...(a.taskId && { taskId: a.taskId }), ...(s && { subject: s.code }), ...(a.minutes > 0 && { minutes: Math.round(a.minutes) }) }) !== true) fail('A timer is already running. Finish it first.');
        return line.replace('Start a', 'Started a');
      },
    },
    mark_class: {
      about: 'Mark today\'s class for one attendance course.', need: ['courseId', 'result'], study: true, args: { courseId: num('Course id from attendance'), result: pick(['present', 'absent'], 'Result') },
      check: (a) => 'Mark ' + a.result + ': ' + byId(read('attendanceState_v1', {}).subjects || [], a.courseId, 'course').name,
      run(a) { const c = byId(read('attendanceState_v1', {}).subjects || [], a.courseId, 'course'); window.Study.attendance.mark(c.id, null, a.result === 'absent' ? 'absent' : 'present'); return 'Marked ' + a.result + ': ' + c.name; },
    },

    remove_show: {
      about: 'Delete a title from Breaks.', need: ['id'], ask: (a) => 'Delete "' + byId(read('phub_library', []), a.id, 'title').title + '" and its progress?', args: { id: str('Library id') },
      run(a) { const lib = read('phub_library', []), x = byId(lib, a.id, 'title'); write('phub_library', lib.filter((i) => i !== x)); return 'Deleted ' + x.title; },
    },

    mark_habit: {
      about: 'Mark the private habit for a day.', need: ['state'], args: { state: pick(['done', 'skip', 'clear'], 'State'), date: str(DATE + ', today if left out') },
      run(a) {
        const z = { days: {}, skipped: {}, journal: {}, startDate: ymd(), ...read('zen_garden_data', {}) }, day = checkDay(a.date) || ymd();
        if (day > ymd()) fail('That day has not come yet');
        delete z.days[day]; delete z.skipped[day];
        if (a.state === 'done') z.days[day] = true; else if (a.state === 'skip') z.skipped[day] = true;
        write('zen_garden_data', z);
        return 'Habit ' + (a.state === 'done' ? 'marked done' : a.state === 'skip' ? 'skipped' : 'cleared') + ', ' + day;
      },
    },

    add_ritual: {
      about: 'Add a ritual in Daily.', need: ['name'], args: { name: str('Name'), emoji: str('One emoji'), times: { type: 'array', items: { type: 'string', enum: parts() }, description: 'Parts of the day' }, days: WEEK, everyDays: num('Every so many days, in place of weekdays') },
      run(a) {
        const c = read('rituals_v1', { routines: [], log: {} }), name = text(a.name, 80) || fail('The ritual needs a name'), days = [...new Set((a.days || []).filter((d) => d >= 0 && d <= 6))].sort();
        const r = { name, emoji: text(a.emoji, 8) || '✨', color: '#8fb4ff', category: 'other', times: parts().filter((p) => (a.times || []).includes(p)), schedule: a.everyDays > 1 ? { type: 'every', every: Math.round(a.everyDays), start: ymd() } : { type: 'days', days: days.length ? days : [0, 1, 2, 3, 4, 5, 6] }, checklist: [], notes: '', paused: false, id: uid('r'), created: ymd() };
        c.routines = [...(c.routines || []), r]; c.log = c.log || {};
        write('rituals_v1', c);
        return 'Added ritual: ' + name;
      },
    },
    mark_ritual: {
      about: 'Mark one slot of a ritual for today.', need: ['id', 'state'], args: { id: str('Ritual id'), slot: num('Slot number, 0 if left out'), state: pick(['done', 'miss', 'skip', 'clear'], 'State') },
      run(a) {
        const c = read('rituals_v1', {}), r = byId(c.routines || [], a.id, 'ritual'), slot = Math.round(a.slot || 0), day = careDay(), k = r.id + '|' + slot;
        if (slot < 0 || slot >= Math.max(1, (r.times || []).length)) fail(r.name + ' has no such slot');
        c.log = c.log || {}; const log = c.log[day] = c.log[day] || {}, e = { ...log[k] };
        if (a.state === 'clear') delete e.s; else e.s = a.state;
        if (Object.keys(e).length) log[k] = e; else delete log[k];
        if (!Object.keys(log).length) delete c.log[day];
        write('rituals_v1', c);
        return r.name + ' marked ' + a.state;
      },
    },
    delete_ritual: {
      about: 'Delete a ritual.', need: ['id'], ask: (a) => 'Delete the ritual "' + byId(read('rituals_v1', {}).routines || [], a.id, 'ritual').name + '"?', args: { id: str('Ritual id') },
      run(a) { const c = read('rituals_v1', {}), r = byId(c.routines || [], a.id, 'ritual'); c.routines = c.routines.filter((x) => x !== r); write('rituals_v1', c); return 'Deleted ritual: ' + r.name; },
    },

    add_expense: {
      about: 'Log money already spent, in rupees.', need: ['amount'], args: { amount: num('Rupees'), note: str('What it was'), category: pick(['food', 'travel', 'shopping', 'fun', 'care', 'bills', 'other'], 'Category'), date: str(DATE + ', today if left out') },
      run(a) {
        const amt = Math.round(a.amount * 100) / 100, note = text(a.note, 80), b = read('budget_v1', {});
        if (!(amt > 0)) fail('The amount must be above zero');
        const day = checkDay(a.date) || ymd(), usual = window.BudgetCore?.matchUsual?.(note, b.usuals);
        if (day > ymd()) fail('That day has not come yet');
        const e = { id: uid('e'), amt, cat: a.category || usual?.cat || 'other', note, date: day, ts: Date.now() };
        if (usual) e.usualId = usual.id;
        b.expenses = [...(b.expenses || []), e];
        write('budget_v1', b);
        return 'Logged ₹' + amt.toLocaleString('en-IN') + (note ? ' for ' + note : '');
      },
    },
    delete_expense: {
      about: 'Delete a logged expense.', need: ['id'], ask: (a) => { const e = byId(read('budget_v1', {}).expenses || [], a.id, 'expense'); return 'Delete ₹' + e.amt + (e.note ? ' for ' + e.note : '') + '?'; }, args: { id: str('Expense id') },
      run(a) { const b = read('budget_v1', {}), e = byId(b.expenses || [], a.id, 'expense'); b.expenses = b.expenses.filter((x) => x !== e); write('budget_v1', b); return 'Deleted ₹' + e.amt; },
    },
    add_shopping: {
      about: 'Add an item to buy, or to the wishlist.', need: ['name'], args: { name: str('Item'), price: num('Expected rupees'), wishlist: bool('True for the wishlist'), date: str(DATE) },
      run(a) {
        const list = read('shopping_list_v1', []), name = text(a.name) || fail('The item needs a name');
        list.unshift({ id: uid('i'), text: name, done: false, addedAt: Date.now(), kind: a.wishlist ? 'wish' : 'shop', price: a.price > 0 ? a.price : null, date: checkDay(a.date) || null });
        write('shopping_list_v1', list);
        return 'Added to ' + (a.wishlist ? 'wishlist' : 'shopping') + ': ' + name;
      },
    },

    set_reminder: {
      about: 'Send a notification at a time. Use it for "remind me", and to pick good times.', need: ['text', 'time'], args: { text: str('Short message. Never name the private habit'), date: str(DATE + ', the next such time if left out'), time: str(TIME), repeatDays: WEEK },
      run(a) {
        const list = read(REMIND, []), t = isTime(a.time) ? a.time : fail('Times are ' + TIME), now = new Date(), at = two(now.getHours()) + ':' + two(now.getMinutes());
        const days = [...new Set((a.repeatDays || []).filter((d) => d >= 0 && d <= 6))].sort(), date = checkDay(a.date) || (t > at ? ymd() : ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)));
        if (!days.length && date + t <= ymd() + at) fail('That time has passed');
        const r = { id: uid('n'), text: text(a.text, 120) || fail('The reminder needs a message'), date, time: t };
        if (days.length) r.days = days;
        if (planning) r.auto = true;
        write(REMIND, [...list.filter((x) => x.days || x.date >= ymd()), r].slice(-100));
        if (!trial) window.TrackersPush?.replan?.();
        return 'Reminder ' + (days.length ? 'on repeat' : date) + ' at ' + t + ': ' + r.text + (window.TrackersPush?.prefs?.().enabled ? '' : '. Notifications are off on this device, so turn them on in the bell');
      },
    },
    remember: {
      about: 'Keep a lasting preference or fact the person tells you about how they want things, such as "I study best after 8 pm". Not for tasks or one-time things.',
      need: ['text'], args: { text: str('One short sentence') },
      run(a) { const t = text(a.text) || fail('Say what to remember'), list = read(MEMORY, []); if (list.length >= 40) fail('Memory is full. Forget something first.'); write(MEMORY, [...list, { id: uid('m'), text: t, at: Date.now() }]); return 'Remember: ' + t; },
    },
    forget: { about: 'Forget one thing kept in memory.', need: ['id'], args: { id: str('Memory id') }, run(a) { const list = read(MEMORY, []), m = byId(list, a.id, 'memory'); write(MEMORY, list.filter((x) => x !== m)); return 'Forget: ' + m.text; } },
    delete_reminder: { about: 'Delete a reminder set earlier.', need: ['id'], args: { id: str('Reminder id') }, run(a) { const list = read(REMIND, []), r = byId(list, a.id, 'reminder'); write(REMIND, list.filter((x) => x !== r)); if (!trial) window.TrackersPush?.replan?.(); return 'Deleted reminder: ' + r.text; } },
    set_message_times: {
      about: 'Change the hour of the morning, habit or money message.', args: { morningHour: num('5 to 12'), habitHour: num('17 to 23'), moneyHour: num('17 to 23') },
      run(a) {
        const P = window.TrackersPush, set = {}, hour = (v, lo, hi, k) => { if (v === undefined) return; if (!(v >= lo && v <= hi)) fail('That hour is outside ' + lo + ' to ' + hi); set[k] = Math.round(v); };
        hour(a.morningHour, 5, 12, 'digestHour'); hour(a.habitHour, 17, 23, 'zenHour'); hour(a.moneyHour, 17, 23, 'budgetHour');
        if (!P || !Object.keys(set).length) fail('No hour was given');
        write('push_prefs_v1', { ...read('push_prefs_v1', {}), ...set }); if (!trial) P.replan();
        return 'Message times changed: ' + Object.values(set).map((h) => h + ':00').join(', ');
      },
    },
  };

  // A feature adds its own actions with add(). `study: true` marks one that runs in a window where Study is loaded.
  // Such an action has check(a), which reads storage and returns its line, and run(a), which uses Study's functions.
  // Each app keeps its actions and its bars in a file of its own. They load only for an account that may use the AI.
  const PACKS = ['agent-app.js', 'agent-study.js', 'agent-marks.js', 'agent-breaks.js', 'agent-care.js', 'agent-money.js', 'agent-notify.js'];
  const V = (document.currentScript?.src || '').split('?')[1];
  let loading = null;
  const load = () => loading ||= Promise.all(PACKS.map((src) => new Promise((done) => { const s = document.createElement('script'); s.src = src + (V ? '?' + V : ''); s.async = false; s.onload = s.onerror = done; document.head.append(s); })));
  const add = (more) => Object.assign(tools, more);

  // The AI picks well from about a dozen actions, so a request takes only the areas its words point to.
  // It can call more_actions for the rest.
  const AREAS = {
    tasks: { views: ['study'], words: /task|to.?do|homework|assignment|deadline|due|remind me to|submit|lab (record|file)|sheet|unit \d|chapter|project|put off|overdue|finish|order|sort|priorit|first|what (should|do) i do/i, tools: /_tasks?$/ },
    timetable: { views: ['study'], words: /time.?table|schedule|class(es)?\b|lecture|room|free (on|time)|swap/i, tools: /timetable|change_class|free_time/ },
    attendance: { views: ['study'], words: /attend|absent|present|bunk|skip|miss(ed)?\b|duty|75|portal|\bsem(ester)?\b|\bterm\b/i, tools: /attendance|semester|mark_class|extra_class/ },
    exams: { views: ['study', 'learn'], words: /exam|\bpapers?\b|viva|test\b|quiz|date.?sheet|syllabus|topic|\bca\b|mid.?term|end.?term|\bmte|\bete|revis/i, tools: /exam|topics/ },
    marks: { views: ['learn'], words: /\bmarks\b|\b(got|scored) \d+|\d+ (out of|\/) ?\d+|\bmark (needed|for|in)\b|grade|gpa|score|result|pass(ing)?\b|credit/i, tools: /marks|grades/ },
    cards: { views: ['learn'], words: /flash|cards?\b|notes|memor|revis/i, tools: /cards?$|card_/ },
    study: { views: ['study', 'learn'], words: /stud(y|ied)|padh|timer|focus|minutes|\d ?(h|hrs?|hours?|mins?)\b|questions?|practi[sc]ed?|solved|session|plan (my|the)|today|evening|now\b|neglect/i, tools: /timer|start_plan|replan|session|study_summary|note$/ },
    breaks: { views: ['breaks'], words: /show|anime|manga|manhwa|movie|series|episode|season|watch|read|chapter|\bch\.? ?\d|\beps?\b|dekh|novel|book|break/i, tools: /_shows?$|watch|fits/ },
    care: { views: ['care'], words: /ritual|routine|care|skin|wash|shower|shav|teeth|floss|meditat|sunscreen|bath|brush|bed.?sheet|clean|laundry|vitamin/i, tools: /ritual/ },
    habits: { views: ['habits'], words: /habit|streak|sle(ep|pt)|slip|so(ya|yi|ye)\b|woke/i, tools: /habit|sleep/ },
    money: { views: ['money'], words: /spen[dt]|₹|rs\.?\b|rupee|money|paid|pay|buy|bought|cost|afford|budget|goal|sav(e|ing)|lent|owe|subscription|shop|wish|\badd [a-z]+( and|,|$)|kharch|gave|\brs\b|rupay|udha+r|recharge|limit|emergency|income|salary|pocket money|usual|planned|split|\d+ (on|for)\b/i, tools: /money|expense|budget|goal(_|$)|subscription|owed|list|shopping|income|limit/ },
    settings: { views: ['app'], words: /setting|theme|dark|light mode|colou?r|text size|subject|credits?\b|holiday|vacation|term\b|semester|rest day|weekly (goal|target)|daily goal|hours a (day|week)|hide|unhide|bring back|\bshow\b.*(card|tab|section|app)|turn (on|off)|switch|pause|resume|break (time|length)|morning|evening|night|sleep/i, tools: /settings|_apps|_parts|subjects|study_goals|set_term|control_timer/ },
    messages: { views: ['notifications'], words: /remind|wake me|notif|message|alert|ping/i, tools: /remind|message|notif/ },
  };
  const BASE = ['remember', 'forget', 'how_it_works', 'open_page', 'open_title', 'open_record', 'look_back', 'check_app'];
  const areaOf = (name) => Object.keys(AREAS).filter((k) => AREAS[k].tools.test(name));
  // A message can hold several things, so each part is read alone. A part with a number that no area claims is money, as in "chai 20".
  const UNIT = /^ ?(h|hrs?|hours?|m|mins?|minutes?|days?|weeks?|am|pm|baje|%|marks?|questions?|pages?|ch|chapters?|eps?|episodes?|times?|sets?|reps?|km|th|st|nd|rd|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|^[:\/-]\d/i;
  const guess = (words) => {
    const all = Object.keys(AREAS), hits = (t) => all.filter((k) => AREAS[k].words.test(t)), out = new Set(hits(words)), parts = String(words).split(/[,;\n]+|\.\s|\b(?:and|aur|then|also|plus|phir)\b|&/i).filter((x) => x.trim());
    for (const t of parts) {
      const own = hits(t), sum = [...t.matchAll(/(^|[^\w:.\/-])(\d{2,6})(?!\d)/g)].some((m) => { const before = t.slice(0, m.index + m[1].length), rest = t.slice(m.index + m[0].length); return !UNIT.test(rest) && !/\b(at|unit|ch|chapter|ep|episode|season|page|room|ca|mte|ete|got|scored|by|till|until|version|of) ?$/i.test(before) && !/^20\d\d$/.test(m[2]); });
      if (sum && !own.some((k) => /^(marks|breaks|settings)$/.test(k))) out.add('money');
    }
    return all.filter((k) => out.has(k));
  };
  const inAreas = (areas) => Object.keys(tools).filter((n) => BASE.includes(n) || areaOf(n).some((k) => areas.includes(k)));
  const viewsOf = (areas) => [...new Set(areas.flatMap((k) => AREAS[k]?.views || []))];
  const more = (have = []) => ({ name: 'more_actions', description: 'Get the actions and data of more areas. Not here yet: ' + (Object.keys(AREAS).filter((k) => !have.includes(k)).join(', ') || 'nothing') + '. Call this for every part of the message that needs one of them, before you answer, and never say that such a part cannot be done. Settings covers every switch, preference and app option.', parameters: { type: 'object', properties: { areas: { type: 'array', items: { type: 'string', enum: Object.keys(AREAS) } } }, required: ['areas'] } });

  // A spotter reads storage and returns [{ id, app, text, ask, weight }]. `ask` is the request a tap sends.
  // Everything here is worked out on this device, with no AI.
  const HID = 'ravel_notices_v1', spotters = [];
  const spot = (fn) => { spotters.push(fn); };

  // Readers for plain sentences that need no AI. One returns nothing when it is not sure of every word.
  const readers = {}, addReader = (app, fn) => { readers[app] = fn; };
  const readFast = (app, text, draft) => readers[app]?.(text, draft) || null;
  const notices = (app) => {
    const hidden = read(HID, {}), today = ymd();
    return spotters.flatMap((f) => { try { return f() || []; } catch { return []; } }).filter((n) => (!app || String(n.app).split(".")[0] === app || n.app === app) && !(hidden[n.id] >= today)).sort((a, b) => (b.weight || 0) - (a.weight || 0));
  };
  const hideNotice = (id, days = 3) => { const x = read(HID, {}), today = ymd(), d = new Date(); d.setDate(d.getDate() + days); for (const k in x) if (x[k] < today) delete x[k]; x[id] = ymd(d); write(HID, x); };

  // Ravel speaks up once a day at most, and only about a notice marked `big`. SAID keeps what it said, so it never repeats itself.
  // An exam or falling attendance (URGENT and up) may come on any day. The rest waits QUIET days after the last message.
  const SAID = 'ravel_said_v1', URGENT = 80, QUIET = 3;
  const dayAfter = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const theOne = () => {
    const s = read(SAID, {}), today = ymd(), all = notices().filter((n) => n.big && n.say);
    if (s.day === today) return s.done ? null : all.find((n) => n.key === s.key) || null;
    return all.sort((a, b) => b.big - a.big).find((n) => !(s.quiet?.[n.key] >= today) && (n.big >= URGENT || !(s.rest >= today))) || null;
  };
  // The first showing starts its rest. Closing it keeps the subject quiet for two weeks, an exam's until its day.
  const said = (n, done) => {
    const s = read(SAID, {}), today = ymd(), quiet = Object.fromEntries(Object.entries(s.quiet || {}).filter(([, day]) => day >= today));
    if (s.day === today && s.key === n.key && !!s.done === !!done) return;
    quiet[n.key] = dayAfter(done === 'closed' ? n.big >= 90 ? 1 : 14 : QUIET);
    write(SAID, { v: 1, day: today, key: n.key, ...(done && { done: true }), rest: dayAfter(QUIET), quiet });
  };
  const addView = (name, fn) => { views[name] = fn; };
  const clean = (x) => {
    const { label, hide, ...rest } = x;
    if (rest.properties) rest.properties = Object.fromEntries(Object.entries(rest.properties).map(([k, v]) => [k, clean(v)]));
    if (rest.items) rest.items = clean(rest.items);
    return rest;
  };
  const declare = (names) => (names || Object.keys(tools)).filter((n) => Object.hasOwn(tools, n)).map((name) => ({ name, description: tools[name].about, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(tools[name].args || {}).map(([k, v]) => [k, clean(v)])), ...(tools[name].need && { required: tools[name].need }) } }));

  // One request can hold many actions. They share one undo.
  let planning = false;
  const begin = (auto) => { batch = new Map(); pending = []; planning = !!auto; };
  const end = () => { const out = { changes: [...batch], later: pending }; batch = null; pending = []; planning = false; return out; };
  const ask = (name, a) => tools[name]?.ask ? tools[name].ask(a || {}) : '';
  const run = (name, a, dry) => {
    if (!Object.hasOwn(tools, name)) return { ok: false, line: 'There is no action called ' + name };
    for (const k of tools[name].need || []) if (a?.[k] === undefined || a[k] === '') return { ok: false, line: name + ' needs ' + k };
    const t = tools[name];
    try { return { ok: true, line: (dry && t.check ? t.check(a || {}) : t.run(a || {})) || t.check?.(a || {}) || 'Done' }; } catch (e) { return { ok: false, line: e.message }; }
  };

  // Runs a list of actions on a copy, in order, and says what each would do.
  const tryOut = (calls) => {
    trial = new Map(); pending = [];
    try { return calls.map((c) => { let q = ''; try { q = ask(c.name, c.args); } catch { /* The line says why. */ } const r = run(c.name, c.args, true); return { ...r, deletes: r.ok ? q : '' }; }); }
    finally { trial = null; pending = []; }
  };
  const fields = (name) => Object.hasOwn(tools, name) ? Object.entries(tools[name].args).map(([key, s]) => ({ key, ...s, need: (tools[name].need || []).includes(key) })) : [];

  // One request can take several answers. A part sent again replaces the first one, and a part not sent again stays.
  const mainOf = (a) => { const k = plain(a) && ['id', 'title', 'name', 'text', 'note', 'page', 'subject', 'person'].find((n) => a[n] != null); return k ? String(a[k]).toLowerCase().trim() : ''; };
  const listOf = (a) => Object.keys(a || {}).find((k) => Array.isArray(a[k]) && a[k].length && a[k].every(plain));
  const join = (first, more) => {
    const out = first.map((c) => ({ ...c, args: { ...c.args } })), taken = new Set();
    for (const c of more) {
      const k = listOf(c.args), at = out.findIndex((x, i) => !taken.has(i) && i < first.length && x && x.name === c.name && (k ? listOf(x.args) === k : !listOf(x.args) && mainOf(x.args) === mainOf(c.args)));
      if (at >= 0 && k) {
        const again = c.args[k].map(mainOf), rest = out[at].args[k].filter((r) => !again.includes(mainOf(r)));
        if (rest.length) { out[at].args[k] = rest; out.push(c); continue; }
      }
      if (at >= 0) { out[at] = c; taken.add(at); } else out.push(c);
    }
    return out;
  };

  // The habit's name never leaves this device. It is taken out of words only, so action names, ids and photos stay whole.
  // A short name must start a word, or "art" would break "start".
  const redact = (body) => {
    let name = '';
    try { name = String(JSON.parse(localStorage.getItem('zen_garden_data') || '{}').name || '').trim(); } catch { /* No name to hide. */ }
    if (name.length < 3) return body;
    const find = new RegExp((name.length < 5 ? '(?<![\\p{L}\\p{N}])' : '') + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\p{L}*', 'giu');
    const hide = (x, k) => typeof x === 'string' ? (k === 'id' ? x : x.replace(find, 'my habit')) : Array.isArray(x) ? x.map((v) => hide(v)) : plain(x) ? Object.fromEntries(Object.entries(x).map(([n, v]) => [n, hide(v, n)])) : x;
    const messages = (body.messages || []).map((m) => ({ ...m, ...(m.text && { text: hide(m.text) }), ...(m.calls && { calls: m.calls.map((c) => ({ ...c, args: hide(c.args) })) }), ...(m.results && { results: m.results.map((r) => ({ ...r, line: hide(r.line) })) }) }));
    return { ...body, ...(body.messages && { messages }), ...(body.state && { state: hide(body.state) }) };
  };

  // ---------- A window where Study runs ----------

  // On another page, Study opens out of sight so that its own functions do the saving.
  let frame = null;
  const studyWindow = () => {
    if (window.Study?.undo) return Promise.resolve(window);
    frame ||= new Promise((done, no) => {
      const f = document.createElement('iframe'), end = Date.now() + 25000;
      f.name = 'ravel-agent-study'; f.title = 'Study'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1024px;height:768px;border:0;visibility:hidden';
      f.src = 'Study-Schedule-Pro.html'; document.body.append(f);
      const wait = () => {
        let w = null;
        try { if (f.contentWindow.Study?.undo && f.contentWindow.RavelAgentCore && f.contentDocument.readyState === 'complete') w = f.contentWindow; } catch { /* A file opened from disk cannot be reached. */ }
        if (w) return w.RavelAgentCore.load().then(() => done(w));
        if (Date.now() > end) { f.remove(); frame = null; return no(new Error('Study could not open here. Open Study and ask again.')); }
        setTimeout(wait, 150);
      };
      wait();
    });
    return frame;
  };
  // A lookup that needs Study's own sums is read in that window.
  const lookIn = async (calls, tried) => {
    const at = calls.flatMap((c, i) => (tools[c.name]?.answer && tools[c.name].study && !window.Study?.undo ? [i] : []));
    if (!at.length) return tried;
    const out = [...tried];
    try { const core = (await studyWindow()).RavelAgentCore; for (const i of at) out[i] = core.run(calls[i].name, calls[i].args); } catch (e) { for (const i of at) out[i] = { ok: false, line: e.message }; }
    return out;
  };
  const runInStudy = (calls) => {
    let out = [];
    const r = window.Study.undo.run(calls.length > 1 ? calls.length + ' changes by Ravel' : 'Change by Ravel', () => { out = calls.map((c) => run(c.name, c.args)); }, { toast: false });
    if (r.ok === false) return { results: calls.map(() => ({ ok: false, line: r.problem || 'Study could not save this' })), undo: null };
    return { results: out, undo: r.undo };
  };

  // Every saved value except the notes of sync and of open pages.
  const values = () => Object.fromEntries(Object.keys(localStorage).filter((k) => !/^(__|v8_last_)/.test(k)).map((k) => [k, localStorage.getItem(k)]));

  // Carries out a confirmed draft. One undo covers it all and says how many parts it had to leave.
  const apply = async (calls) => {
    const was = values();
    const results = new Array(calls.length), undos = [], inside = [], here = [];
    calls.forEach((c, i) => (tools[c.name]?.study ? inside : here).push(i));
    if (inside.length) {
      const r = (await studyWindow()).RavelAgentCore.runInStudy(inside.map((i) => calls[i]));
      inside.forEach((i, n) => { results[i] = r.results[n]; });
      if (r.undo && r.results.some((x) => x.ok)) undos.push(() => r.undo() === false ? { did: 0, left: 1 } : { did: 1, left: 0 });
    }
    begin(planning);
    here.forEach((i) => { results[i] = run(calls[i].name, calls[i].args); });
    const done = end();
    if (done.changes.length) undos.push(() => undo(done.changes));
    window.TrackersPush?.replan?.();
    const is = values(), changes = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((k) => was[k] !== is[k]).map((k) => [k, { before: was[k] ?? null, after: is[k] ?? null }]);
    return { results, later: done.later, changes, study: !!inside.length, undo: undos.length ? () => undos.map((f) => f()).reduce((x, y) => ({ did: x.did + y.did, left: x.left + y.left })) : null };
  };

  // A page that opens after a save offers that save's undo, for one minute.
  const keepUndo = ({ changes, study }, count) => {
    if (changes.length) try { sessionStorage.setItem(KEPT, JSON.stringify({ at: Date.now(), changes, study, count })); } catch { /* No room, so the next page has no Undo. */ }
  };
  const keptUndo = () => {
    let x = null;
    try { x = JSON.parse(sessionStorage.getItem(KEPT) || 'null'); } catch { /* Nothing was kept. */ }
    sessionStorage.removeItem(KEPT);
    if (!x || Date.now() - x.at > 60000) return null;
    return { count: x.count, undo: async () => {
      if (!x.study) return undo(x.changes);

      // Study takes its own values back, so what was added since stays.
      const w = await studyWindow(), left = w.Study.undo.adopt('Changes by Ravel', x.changes);
      if (!left) return { did: 0, left: 1 };
      const rest = undo(left);
      return left.length < x.changes.length ? { did: rest.did + 1, left: rest.left } : rest;
    } };
  };

  // ---------- Steps that run inside Study ----------

  const inStudy = () => !!window.Study?.session?.start;
  const doStudy = (steps) => {
    for (const x of steps) {
      if (x.do === 'finish') { const t = (read('todosState_v4', {}).todos || []).find((i) => String(i.id) === String(x.id)); if (t && !t.completed) window.setTodoDone?.(t.id, true); }
      else if (x.do === 'mark') window.Study.attendance?.mark(x.id, null, x.result);
      else if (x.do === 'start') window.Study.session.start({ ...(x.taskId && { taskId: x.taskId }), ...(x.subject && { subject: x.subject }), ...(x.minutes && { minutes: x.minutes }), go: true });
    }
  };
  const hand = (steps) => {
    if (!steps.length) return false;
    if (inStudy()) { setTimeout(() => doStudy(steps), 700); return false; }
    sessionStorage.setItem(GO, JSON.stringify({ at: Date.now(), steps }));
    setTimeout(() => { location.href = 'Study-Schedule-Pro.html'; }, 900);
    return true;
  };
  const resume = (tries = 0) => {
    const raw = sessionStorage.getItem(GO);
    if (!raw) return;
    if (!inStudy()) { if (tries < 40 && /Study-Schedule-Pro/.test(location.pathname)) setTimeout(() => resume(tries + 1), 250); return; }
    sessionStorage.removeItem(GO);
    const x = JSON.parse(raw);
    if (Date.now() - x.at < 60000) doStudy(x.steps);
  };
  addEventListener('load', () => resume());

  window.RavelAgentCore = { addReader, readFast, see, declare, ask, run, tryOut, fields, begin, apply, keepUndo, keptUndo, load, add, addView, spot, notices, hideNotice, theOne, said, guess, inAreas, viewsOf, more, areaOf, MEMORY, redact, join, studyWindow, runInStudy, lookIn, tools, read, write, util: { ymd, uid, text, isDay, isTime, fail, byId, subjectOf, subjects, str, num, bool, pick, checkDay, checkTime, careDay }, end, undo, hand, REMIND };
})();
