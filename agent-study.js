/* ── RAVEL AGENT · TASKS, TIMETABLE AND ATTENDANCE ──
   A check reads saved data only and describes the draft. Saving runs Study's own functions. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { text, isDay, ymd, str, num, bool, pick, fail, subjectOf, checkDay, checkTime } = C.util;
  const read = C.read;
  for (const old of ['add_task', 'edit_task', 'finish_task', 'mark_class']) delete C.tools[old];

  // ---------- Shared ----------

  const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const two = (n) => String(n).padStart(2, '0');
  const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const clock = (m) => two(Math.floor(m / 60) % 24) + ':' + two(m % 60);
  const at = (date) => new Date(date + 'T12:00');
  const shift = (date, n) => { const d = at(date); d.setDate(d.getDate() + n); return ymd(d); };
  const dayName = (date) => date === ymd() ? 'today' : date === shift(ymd(), 1) ? 'tomorrow' : date === shift(ymd(), -1) ? 'yesterday' : at(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const weekdayOf = (v) => { const s = String(v || '').trim().toLowerCase(); const i = s.length > 1 ? WEEK.findIndex((d) => d.startsWith(s)) : -1; return i < 0 ? null : i; };
  const short = (w) => WEEK[w][0].toUpperCase() + WEEK[w].slice(1, 3);
  const flat = (v) => String(v || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const arr = (items, description) => ({ type: 'array', items, description });
  const rows = (properties, description, required) => arr({ type: 'object', properties, ...(required && { required }) }, description);

  // ---------- Tasks ----------

  const todos = () => read('todosState_v4', {}).todos || [];
  const plain = (s) => String(s ?? '').replace(/&(amp|lt|gt);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>' }[k]));
  const taskById = (id) => todos().find((t) => String(t.id) === String(id)) || fail('No task has that id. Read the tasks again.');
  const hubOf = (t) => t.ritual ? 'Daily' : t.shopping || t.budget ? 'Money' : '';
  const PRIORITY = ['High', 'Medium', 'Low'], REPEAT = ['daily', 'weekdays', 'weekly'];
  const subjectCode = (v) => { const s = subjectOf(v); return s && s.id !== 's-other' ? s.code : 'Other'; };
  const links = (list) => (list || []).map((u) => {
    let v = String(u).trim();
    if (/^www\./i.test(v)) v = 'https://' + v;
    try { if (/^https?:$/.test(new URL(v).protocol)) return v; } catch { /* Said below. */ }
    return fail('"' + text(u, 40) + '" is not a web address');
  });
  const stepList = (list) => (list || []).map((s) => text(s)).filter(Boolean).slice(0, 30);
  const now = () => { const d = new Date(); return ymd(d) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); };
  const stampName = (s) => dayName(s.slice(0, 10)) + ' ' + s.slice(11, 16);
  // A reminder is a moment, a time on the due date, or a number of hours before the task is due.
  const reminder = (v, due, time) => {
    const s = String(v || '').trim(), m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(s);
    let out, stamp;
    if (m) { checkDay(m[1]); checkTime(m[2]); stamp = m[1] + 'T' + m[2]; out = { at: stamp }; }
    else if (/^\d{1,2}:\d{2}$/.test(s)) { stamp = (due || ymd()) + 'T' + checkTime(s.padStart(5, '0')); out = { at: stamp }; }
    else if (/^\d+(\.\d+)?$/.test(s)) {
      if (!due) fail('A reminder before the due time needs a due date');
      const d = new Date(due + 'T' + (time || '23:59')); d.setTime(d.getTime() - +s * 36e5);
      stamp = ymd(d) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); out = { hours: +s };
    } else fail('Write the reminder as a date and time, or as hours before it is due');
    if (stamp <= now()) fail('That reminder time has passed');
    return { ...out, stamp };
  };

  // A title without case, punctuation, filler words and word order. Numbers always count.
  const FILLER = new Set('a an the to do of for on in and my me i please need have has should must also some this that it is be'.split(' '));
  const sameKey = (title) => {
    const words = String(title || '').toLowerCase().replace(/(\p{N}+)/gu, ' $1 ').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const kept = words.filter((w) => !FILLER.has(w));
    return (kept.length ? kept : words).sort().join(' ');
  };
  const sameTask = (a, b, sa, sb) => sameKey(a) === sameKey(b) && (!sa || !sb || sa === 'Other' || sb === 'Other' || sa === sb);
  const unlike = (list, have = []) => { const seen = new Set(have.map(sameKey)); return list.filter((s) => !seen.has(sameKey(s)) && seen.add(sameKey(s))); };

  const planRow = (x, i) => {
    const title = text(x.title, 200) || fail('Task ' + (i + 1) + ' needs a title');
    const subject = subjectCode(x.subject), time = checkTime(x.time) || null, repeat = REPEAT.includes(x.repeat) ? x.repeat : null;
    const due = checkDay(x.due) || (time || repeat ? ymd() : null);
    const remind = x.reminder ? reminder(x.reminder, due, time) : null;
    return { title, subject, kind: subject === 'Other' ? 'other' : 'study', due, time, repeat, priority: PRIORITY.includes(x.priority) ? x.priority : 'Medium', minutes: x.minutes > 0 ? Math.round(x.minutes) : null, steps: unlike(stepList(x.steps)), links: [...new Set(links(x.links))], remind, lost: x.subject && subject === 'Other' && !/^(other|none)$/i.test(x.subject),
      given: { due: checkDay(x.due) || null, priority: PRIORITY.includes(x.priority) ? x.priority : null } };
  };
  // Rows that name the same task become one.
  const joinRows = (list) => {
    const out = [];
    for (const t of list) {
      const p = out.find((o) => sameTask(o.title, t.title, o.subject, t.subject));
      if (!p) { out.push(t); continue; }
      if (p.subject === 'Other') Object.assign(p, { subject: t.subject, kind: t.kind });
      for (const k of ['due', 'time', 'repeat', 'minutes', 'remind']) p[k] = p[k] || t[k];
      p.given.due = p.given.due || t.given.due; p.given.priority = p.given.priority || t.given.priority;
      p.priority = p.given.priority || 'Medium';
      p.steps = unlike([...p.steps, ...t.steps]); p.links = [...new Set([...p.links, ...t.links])];
    }
    // A step is not also a task of its own.
    const steps = new Set(out.flatMap((t) => t.steps.map(sameKey)));
    return out.filter((t) => t.steps.length || !steps.has(sameKey(t.title)));
  };
  // What a repeat brings to the task already on the list.
  const topUp = (t, x) => {
    const set = {}, says = [], hub = hubOf(t);
    const steps = unlike(x.steps, (t.subtasks || []).map((s) => s.text));
    if (steps.length) { set.steps = steps; says.push(count(steps.length, 'step') + ' added'); }
    const web = x.links.filter((u) => !(t.links || []).some((l) => String(l.url).replace(/\/$/, '') === u.replace(/\/$/, '')));
    if (web.length) { set.links = web; says.push(count(web.length, 'link') + ' added'); }
    if (x.minutes && x.minutes !== +t.estimatedMinutes) { set.minutes = x.minutes; says.push(x.minutes + ' min'); }
    if (x.given.priority && x.given.priority !== t.priority) { set.priority = x.given.priority; says.push(x.given.priority + ' priority'); }
    if (!hub) {
      if (x.given.due && x.given.due !== t.dueDate) { set.due = x.given.due; says.push('due ' + dayName(x.given.due)); }
      if (x.time && x.time !== t.dueTime) { set.time = x.time; says.push('at ' + x.time); if (!t.dueDate && !set.due) set.due = x.due; }
      if (x.repeat && x.repeat !== t.recurring) { set.repeat = x.repeat; says.push('repeats ' + x.repeat); if (!t.dueDate && !set.due) set.due = x.due; }
      if (x.subject !== 'Other' && (!t.subject || t.subject === 'Other')) { set.subject = x.subject; says.push(x.subject); }
    }
    if (x.remind && x.remind.stamp !== t.reminderAt) { set.remind = x.remind; says.push('reminder ' + stampName(x.remind.stamp)); }
    return { id: t.id, set, line: plain(t.task) + ' is already there' + (says.length ? ', ' + says.join(', ') : '') };
  };
  const planAdd = (a) => {
    const list = a.tasks || [];
    if (!list.length) fail('No task was given');
    if (list.length > 30) fail('That is over 30 tasks. Send them in two parts.');
    const open = todos().filter((t) => !t.completed && !t.archived && !t.notDone), add = [], change = [], there = [];
    for (const x of joinRows(list.map(planRow))) {
      const old = open.find((t) => sameTask(plain(t.task), x.title, t.subject, x.subject));
      if (!old) { add.push(x); continue; }
      const c = topUp(old, x);
      there.push(c.line);
      if (Object.keys(c.set).length) change.push(c);
    }
    if (!add.length && !change.length) fail(there.join('. '));
    const full = crowded([...add.map((t) => ({ date: t.due, minutes: t.minutes })), ...change.map((c) => ({ date: c.set.due, minutes: c.set.minutes ?? (+taskById(c.id).estimatedMinutes || 0), id: c.id }))]);
    const slow = add.map((t) => { const x = t.minutes && window.Study?.planner?.longer?.({ id: null, task: t.title, subject: t.subject, category: '', estimatedMinutes: t.minutes }); return x && t.title + (x.same ? ' usually takes you ' : ' may need longer, about ') + x.minutes + ' min'; });
    const line = [add.length && (add.length > 1 ? add.length + ' tasks: ' : 'Task: ') + add.map(describeNew).join('; '), ...there, ...slow, ...full].filter(Boolean).join('. ');
    return { add, change, line };
  };
  const describeNew = (t) => [t.title, t.subject !== 'Other' && t.subject, t.lost && 'no subject', t.due ? dayName(t.due) + (t.time ? ' ' + t.time : '') : 'no date', t.priority !== 'Medium' && t.priority, t.minutes && t.minutes + ' min', t.repeat,
    t.steps.length && t.steps.length + (t.steps.length > 1 ? ' steps (' : ' step (') + t.steps.join(' / ') + ')', t.links.length && count(t.links.length, 'link'), t.remind && 'reminder ' + stampName(t.remind.stamp)].filter(Boolean).join(', ');

  // Days that now hold more work than their free time. Nothing is stopped.
  const crowded = (moved) => {
    const ids = new Set(moved.map((m) => String(m.id)));
    return [...new Set(moved.filter((m) => m.date && m.minutes).map((m) => m.date))].sort().map((date) => {
      const free = freeMinutes(date);
      if (free == null || date < ymd()) return '';
      const need = moved.filter((m) => m.date === date).reduce((n, m) => n + (m.minutes || 0), 0)
        + todos().filter((t) => !t.completed && !t.archived && !t.notDone && t.dueDate === date && !ids.has(String(t.id))).reduce((n, t) => n + (+t.estimatedMinutes || 0), 0);
      return need > free ? dayName(date)[0].toUpperCase() + dayName(date).slice(1) + ' has ' + free + ' min free, this needs ' + need : '';
    }).filter(Boolean);
  };

  // The title box shows the task's name. A name left as it was is no rename.
  const shown = new WeakMap();
  const planChange = (a) => {
    const list = a.changes || [];
    if (!list.length) fail('No change was given');
    const open = (id) => { const t = todos().find((x) => String(x.id) === String(id)); return t && !t.completed && !t.archived && !t.notDone ? t : null; };
    const finishing = new Set(list.filter((x) => x.done === true).map((x) => String(x.id)));
    return list.map((x) => {
      const t = taskById(x.id), name = plain(t.task), hub = hubOf(t), set = {}, says = [];
      if (x.title === undefined) { x.title = name; shown.set(x, name); }
      const title = text(x.title, 200);
      if (title && title !== name && title !== shown.get(x)) { set.title = title; says.push('now "' + title + '"'); }
      if (x.subject) { const code = subjectCode(x.subject); if (code === 'Other' && !/^(other|none)$/i.test(x.subject)) fail('"' + text(x.subject, 30) + '" is not a subject'); if (code !== t.subject) { set.subject = code; says.push(code === 'Other' ? 'no subject' : code); } }
      if (x.due) { const due = x.due === 'none' ? null : checkDay(x.due); if (due !== (t.dueDate || null)) { set.due = due; says.push(due ? 'due ' + dayName(due) : 'no due date'); if (!due) set.time = null; } }
      if (x.time) {
        const time = x.time === 'none' ? null : checkTime(x.time);
        if (time && set.due === null) fail('"' + name + '" needs a date for that time');
        if (time !== (t.dueTime || null)) { set.time = time; says.push(time ? 'at ' + time : 'no set time'); if (time && !set.due && !t.dueDate) { set.due = ymd(); says.push('due today'); } }
      }
      if (x.priority && x.priority !== t.priority) { set.priority = x.priority; says.push(x.priority + ' priority'); }
      if (x.minutes !== undefined) { const m = x.minutes > 0 ? Math.round(x.minutes) : null; if (m !== (+t.estimatedMinutes || null)) { set.minutes = m; says.push(m ? m + ' min' : 'no estimate'); } }
      if (x.repeat) { const r = x.repeat === 'none' ? null : x.repeat; if (r !== (t.recurring || null) || !r && t.repeat) { set.repeat = r; says.push(r ? 'repeats ' + r : 'no repeat'); if (r && !t.dueDate && !set.due) set.due = ymd(); } }
      const have = new Set((t.subtasks || []).map((s) => s.text.toLowerCase()));
      const more = unlike(stepList(x.steps), [...have]);
      if (more.length) { set.steps = more; says.push(count(more.length, 'new step') + ': ' + more.join(' / ')); }
      const web = links(x.links).filter((u) => !(t.links || []).some((l) => l.url.replace(/\/$/, '') === u.replace(/\/$/, '')));
      if (web.length) { set.links = web; says.push(count(web.length, 'new link')); }
      if (x.reminder === 'none') { if (t.reminderAt) { set.remind = null; says.push('no reminder'); } }
      else if (x.reminder) { const r = reminder(x.reminder, set.due !== undefined ? set.due : t.dueDate, set.time !== undefined ? set.time : t.dueTime); set.remind = r; says.push('reminder ' + stampName(r.stamp)); }
      if (hub && ['title', 'subject', 'due', 'time', 'repeat'].some((k) => set[k] !== undefined)) fail('"' + name + '" comes from ' + hub + '. Change that in ' + hub + '.');
      if (typeof x.done === 'boolean' && x.done !== !!t.completed) {
        const wait = x.done && [].concat(t.dependsOn ?? t.dependencies ?? []).map(open).find((w) => w && !finishing.has(String(w.id)));
        if (wait) fail('Finish "' + plain(wait.task) + '" first');
        set.done = x.done; says.push(x.done ? 'done' : 'open again');
      }
      const step = (v) => {
        const all = t.subtasks || [], k = sameKey(v);
        let hit = all.filter((s) => sameKey(s.text) === k);
        if (!hit.length) hit = all.filter((s) => s.text.toLowerCase().includes(String(v).trim().toLowerCase()));
        if (hit.length !== 1) fail('"' + name + '" has ' + (hit.length ? 'two steps' : 'no step') + ' like "' + text(v, 40) + '"');
        return hit[0].text;
      };
      const tick = stepList(x.tickSteps).map(step).filter((s) => !t.subtasks.find((o) => o.text === s).completed), drop = stepList(x.removeSteps).map(step);
      if (tick.length) { set.tick = tick; says.push('step done: ' + tick.join(' / ')); }
      if (drop.length) { set.drop = drop; says.push('step removed: ' + drop.join(' / ')); }
      if (x.renameStep) { const from = step(x.renameStep), to = text(x.renameTo) || fail('What should the step be called?'); set.rename = [from, to]; says.push('step "' + from + '" is now "' + to + '"'); }
      if (!says.length) fail('Nothing to change on "' + name + '"');
      return { id: t.id, set, line: name + ': ' + says.join(', ') };
    });
  };
  const changeLine = (list) => [list.map((c) => c.line).join('; '), ...crowded(list.filter((c) => c.set.due).map((c) => ({ id: c.id, date: c.set.due, minutes: c.set.minutes ?? (+taskById(c.id).estimatedMinutes || 0) })))].join('. ');

  // Open tasks in the order given, without ids that are gone, finished or repeated.
  const planOrder = (a) => {
    const open = new Map(todos().filter((t) => !t.completed && !t.archived).map((t) => [String(t.id), t])), ids = [], why = {};
    for (const x of a.order || []) {
      const id = String(x.id);
      if (!open.has(id) || ids.includes(id)) continue;
      ids.push(id);
      const reason = text(x.why, 60);
      if (reason) why[id] = reason;
    }
    if (!ids.length) fail('None of those tasks is open. Read the tasks again.');
    const top = ids.slice(0, 5).map((id, i) => (i + 1) + '. ' + text(plain(open.get(id).task), 40) + (why[id] ? ' (' + why[id] + ')' : ''));
    return { ids, why, line: 'Smart order for ' + count(ids.length, 'task') + ': ' + top.join('; ') + (ids.length > 5 ? '; and ' + (ids.length - 5) + ' more' : '') };
  };

  const DUE_HINT = 'YYYY-MM-DD, or "none"', TIME_HINT = '24-hour HH:MM, or "none"';
  const REMIND_HINT = 'When to remind: a date and time like "2027-01-04 18:00", or hours before it is due like "2"';

  C.add({
    add_tasks: {
      study: true, need: ['tasks'],
      about: 'Add one or more tasks. Read every task out of the message or photo. Split a big job into steps when asked. Put web addresses in links. When several tasks have no date, suggest a day that has room in freeMinutes, before the exam it serves, and say the days are suggestions.',
      args: { tasks: rows({ title: str('Short task name'), subject: str('Subject code from the list'), due: str('YYYY-MM-DD'), time: str('24-hour HH:MM'), minutes: num('Estimated minutes'), priority: pick(PRIORITY, 'Priority'), repeat: pick(REPEAT, 'Repeat'), steps: arr({ type: 'string' }, 'Steps in order'), links: arr({ type: 'string' }, 'Web addresses'), reminder: str(REMIND_HINT) }, 'The new tasks', ['title']) },
      check: (a) => planAdd(a).line,
      run(a) { const p = planAdd(a); window.Study.tasks.apply(p); return p.line; },
    },
    change_tasks: {
      study: true, need: ['changes'],
      about: 'Change open tasks: rename, reschedule, priority, time, estimate, repeat, add, tick, rename or remove steps, add links, reminder, or mark done. Send one row for each task, with only what changes. Use it to spread overdue tasks over free days, or to split a task into steps.',
      args: { changes: rows({ id: { ...num('Task id'), hide: true }, title: str('Only to rename'), subject: str('Subject code'), due: str(DUE_HINT), time: str(TIME_HINT), priority: pick(PRIORITY, 'Priority'), minutes: num('Estimated minutes'), repeat: pick([...REPEAT, 'none'], 'Repeat'), steps: arr({ type: 'string' }, 'Steps to add'), tickSteps: arr({ type: 'string' }, 'Steps to mark done'), removeSteps: arr({ type: 'string' }, 'Steps to remove'), renameStep: str('A step to rename'), renameTo: str('Its new name'), links: arr({ type: 'string' }, 'Web addresses to add'), reminder: str(REMIND_HINT + ', or "none"'), done: bool('True when finished') }, 'One row for each task', ['id']) },
      check: (a) => changeLine(planChange(a)),
      run(a) { const list = planChange(a), line = changeLine(list); window.Study.tasks.apply({ change: list }); return line; },
    },
    order_tasks: {
      study: true, need: ['order'],
      about: 'Order the open tasks by what is best to do first. Use it for "order my tasks". Weigh deadlines against effort left, how close and unready each exam is, subjects behind target, free minutes today, and tasks that unblock others. Keep overdue and due-today tasks near the top unless the reason says why not. A task never goes before the one that blocks it. Give each a short plain reason. Nothing about the tasks changes.',
      args: { order: rows({ id: { ...num('Task id'), hide: true }, why: str('Why it sits here, at most 60 characters') }, 'Every open task, the first to do first', ['id', 'why']) },
      check: (a) => planOrder(a).line,
      run(a) { const p = planOrder(a); window.Study.tasks.smartSave(p); return p.line; },
    },
    delete_task: {
      study: true, need: ['id'], about: 'Delete a task.', args: { id: num('Task id') },
      ask: (a) => 'Delete the task "' + plain(taskById(a.id).task) + '"?',
      check: (a) => 'Delete: ' + plain(taskById(a.id).task),
      run(a) { const t = taskById(a.id); if (!window.removeTasks(new Set([t.id]))) fail('The task could not be deleted'); return 'Deleted task: ' + plain(t.task); },
    },
  });

  // ---------- Timetable ----------

  const slots = () => read('scheduleState_v4', {}).slotsByDay || {};
  const allSubjects = () => read('study_subjects_v1', []);
  const isClass = (b) => (b.kind || b.type) === 'class';
  const span = (b) => { const [a, z] = String(b.time || '').split('-'), start = mins(a); let end = mins(z); if (end != null && end <= start) end += 1440; return { start, end: end ?? start + 60 }; };
  const overlap = (a, b) => { const x = span(a), y = span(b); return x.start < y.end && y.start < x.end; };
  const findSubject = (code, list = allSubjects()) => { const k = flat(code); return list.find((s) => flat(s.code) === k) || list.find((s) => flat(s.name) === k || (s.aliases || []).some((x) => flat(x) === k)) || null; };
  const codeName = (v) => { const s = text(v, 30), found = findSubject(s); if (found) return found.code; return /^[a-z]{2,5}\s?-?\d{3}[a-z]?$/i.test(s) ? flat(s) : s; };
  const blockCode = (b) => String(b.activity || '').split(':')[0].trim() || allSubjects().find((s) => s.id === b.subjectId)?.code || 'Class';
  const sameCode = (b, code) => flat(blockCode(b)) === flat(code) || !!b.subjectId && findSubject(code)?.id === b.subjectId;
  const attendance = () => read('attendanceState_v1', {});
  const courseCode = (c) => String(c.name || '').split(':')[0].trim();
  const courseOf = (code, list = attendance().subjects || []) => {
    const k = flat(code), sid = findSubject(code)?.id;
    // A course of a past semester stays there. The same code this semester is a new course.
    const hit = list.filter((c) => !(c.archived && c.semester) && (flat(courseCode(c)) === k || sid && c.subjectId === sid));
    return hit.find((c) => !c.archived) || hit[0] || null;
  };
  const oldRows = (wd) => (attendance().timetable?.[wd] || []).length && !attendance().useSchedule?.[wd];

  const planWeek = (a) => {
    if (!(a.classes || []).length) fail('No class was given');
    const seen = new Set(), list = [];
    for (const [i, x] of a.classes.entries()) {
      const w = weekdayOf(x.day), code = codeName(x.code);
      if (w === null) fail('Class ' + (i + 1) + ' needs a weekday');
      if (!code) fail('Class ' + (i + 1) + ' needs a course code');
      const start = mins(checkTime(x.start) || fail(code + ' on ' + short(w) + ' needs a start time')), end = mins(checkTime(x.end) || clock(start + 60));
      if (end <= start) fail(code + ' on ' + short(w) + ' ends before it starts');
      const c = { w, start, end, code, type: ['L', 'T', 'P'].includes(x.type) ? x.type : '', room: text(x.room, 40), group: text(x.group, 12) };
      const key = [w, start, end, flat(code), c.type, c.group].join('|');
      if (!seen.has(key)) { seen.add(key); list.push(c); }
    }
    list.sort((x, y) => x.w - y.w || flat(x.code).localeCompare(flat(y.code)) || x.start - y.start);
    // Lab hours that follow each other are one block, which Attendance counts as that many classes.
    const merged = [];
    for (const c of list) {
      const p = merged.at(-1);
      if (p && c.type === 'P' && p.type === 'P' && p.w === c.w && p.code === c.code && p.room === c.room && p.group === c.group && p.end === c.start) p.end = c.end;
      else merged.push({ ...c });
    }
    merged.sort((x, y) => x.w - y.w || x.start - y.start);

    const replace = a.mode === 'replace', week = slots(), days = [], removed = [], clashes = [];
    let added = 0, changed = 0, study = 0;
    for (const w of [...new Set(merged.map((c) => c.w))]) {
      const all = week[WEEK[w]] || [], old = all.filter(isClass), used = new Set(), add = [], update = [], taken = [];
      for (const c of merged.filter((x) => x.w === w)) {
        const fields = { time: clock(c.start) + '-' + clock(c.end), ...(c.type && { classType: c.type }), ...(c.room && { room: c.room }) };
        if (taken.some((b) => overlap(b, fields))) clashes.push(c.code + ' ' + short(w) + ' ' + clock(c.start));
        taken.push(fields);
        const match = old.find((b) => !used.has(b) && span(b).start === c.start && sameCode(b, c.code));
        if (match) {
          used.add(match);
          if (Object.entries(fields).some(([k, v]) => String(match[k] || '') !== v)) { update.push({ id: match.id, fields }); changed++; }
        } else { add.push({ ...fields, activity: c.code, room: c.room }); added++; }
        if (all.some((b) => !isClass(b) && b.time && overlap(b, fields))) study++;
      }
      // A merge also takes out an old class in a slot the photo fills with another one.
      const drop = old.filter((b) => !used.has(b) && (replace || taken.some((t) => overlap(b, t))));
      removed.push(...drop.map((b) => blockCode(b) + ' ' + short(w) + ' ' + clock(span(b).start)));
      days.push({ w, add, update, drop: drop.map((b) => b.id), classes: merged.filter((x) => x.w === w).length });
    }

    const known = allSubjects(), titles = new Map((a.courses || []).map((c) => [flat(c.code), text(c.title, 80)]));
    const subjects = [], restoreSubjects = [], courses = [], restore = [], link = [];
    for (const code of [...new Set(merged.map((c) => c.code))]) {
      const s = findSubject(code, known), title = titles.get(flat(code)) || '';
      if (!s) subjects.push({ code, name: title, weeklyHours: Math.round(merged.filter((c) => c.code === code).reduce((n, c) => n + c.end - c.start, 0) / 60) });
      else if (s.archived) restoreSubjects.push(s.id);
      const course = courseOf(code);
      if (!course) courses.push({ code, title: title || s?.name || '', ...(s && { subjectId: s.id }) });
      else {
        if (course.archived) restore.push(course.id);
        if (!course.scheduleLink) link.push(course.id);
      }
    }
    const useSchedule = days.map((d) => d.w).filter((w) => !attendance().useSchedule?.[w]);
    if (!added && !changed && !removed.length && !subjects.length && !courses.length && !restore.length && !restoreSubjects.length && !useSchedule.some(oldRows)) fail('That timetable is already in');
    const switched = useSchedule.filter(oldRows);
    const line = [
      'Timetable: ' + days.map((d) => short(d.w) + ' ' + d.classes).join(', ') + ' classes',
      [added && added + ' new', changed && changed + ' changed', removed.length && removed.length + ' removed (' + removed.slice(0, 6).join(', ') + (removed.length > 6 ? ' and more' : '') + ')'].filter(Boolean).join(', '),
      subjects.length && 'new subjects ' + subjects.map((s) => s.code).join(', '),
      courses.length && 'new in Attendance ' + courses.map((c) => c.code).join(', '),
      restore.length + restoreSubjects.length && 'brings back archived courses',
      clashes.length && 'two classes at once: ' + clashes.join(', '),
      study && count(study, 'class', 'classes') + ' on top of study blocks',
      switched.length && switched.map(short).join(', ') + ' stops using the old class list',
    ].filter(Boolean).join('. ');
    return { line, subjects, restore: restoreSubjects, days, courses, attendance: { courses, restore, link, useSchedule } };
  };

  // One class is found by course, then weekday or date, then start time.
  const findClass = (code, day, date, time) => {
    let list;
    if (date) {
      const wd = at(date).getDay(), dated = read('study_schedule_dates_v1', {}).days?.[date] || {};
      list = [...(slots()[WEEK[wd]] || []).filter((b) => !b.since || b.since <= date).map((b) => ({ b, w: wd })), ...(dated.blocks || []).map((b) => ({ b, w: wd }))]
        .filter((x) => !dated.skips?.[x.b.id]).map((x) => ({ ...x, b: { ...x.b, time: dated.shifts?.[x.b.id]?.time || x.b.time } }));
    } else list = WEEK.flatMap((d, w) => day === null || day === w ? (slots()[d] || []).map((b) => ({ b, w })) : []);
    list = list.filter((x) => isClass(x.b) && sameCode(x.b, code));
    const on = date ? ' on ' + dayName(date) : day === null ? '' : ' on ' + short(day);
    if (time) { const t = mins(checkTime(time)); list = list.filter((x) => span(x.b).start === t); }
    if (!list.length) fail('There is no ' + text(code, 20) + ' class' + on + (time ? ' at ' + time : ''));
    if (list.length > 1) fail(text(code, 20) + ' has classes ' + list.map((x) => short(x.w) + ' ' + clock(span(x.b).start)).join(', ') + '. Say which one.');
    return list[0];
  };
  const timeFrom = (b, start) => { const s = span(b), from = start ? mins(checkTime(start)) : s.start; return clock(from) + '-' + clock(from + s.end - s.start); };

  const planClass = (a) => {
    const date = checkDay(a.date) || null, day = a.day ? weekdayOf(a.day) : null, one = findClass(a.code, day, date, a.time);
    const b = one.b, code = blockCode(b), when = date ? 'on ' + dayName(date) + ' only' : 'every ' + short(one.w);
    const from = code + ' ' + clock(span(b).start);
    if (a.change === 'remove') return { ops: [date ? { op: 'skip', date, id: b.id, reason: 'cancelled' } : { op: 'remove', w: one.w, id: b.id }], line: from + (date ? ' cancelled ' + when : ' removed ' + when) };
    if (a.change === 'room') {
      const room = text(a.room, 40) || fail('Which room?');
      if (room === (b.room || '')) fail(code + ' is already in ' + room);
      return { ops: [date ? { op: 'once', date, id: b.id, to: date, fields: { room, time: b.time } } : { op: 'room', w: one.w, id: b.id, room }], line: from + ' in room ' + room + ' ' + when };
    }
    if (a.change === 'move') {
      const time = timeFrom(b, a.toTime), room = text(a.room, 40);
      if (date) {
        const to = checkDay(a.toDate) || (a.toDay ? shift(date, ((weekdayOf(a.toDay) - at(date).getDay()) + 7) % 7) : date);
        if (to === date && time === b.time) fail('Say the new time or day');
        const ops = to === date && !room ? [{ op: 'shift', date, id: b.id, time }] : [{ op: 'once', date, id: b.id, to, fields: { time, ...(room && { room }) } }];
        return { ops, line: from + ' on ' + dayName(date) + ' moves to ' + (to === date ? '' : dayName(to) + ' ') + time.slice(0, 5) + ', once' };
      }
      const toW = a.toDay ? weekdayOf(a.toDay) ?? fail('Which weekday?') : one.w;
      if (toW === one.w && time === b.time) fail('Say the new time or day');
      return { ops: [{ op: 'move', w: one.w, id: b.id, toW, time, ...(room && { room }) }], line: from + ' moves from every ' + short(one.w) + ' to ' + short(toW) + ' ' + time.slice(0, 5) };
    }
    if (a.change !== 'swap') fail('Say move, swap, room or remove');
    const other = findClass(a.otherCode || fail('Swap with which class?'), a.otherDay ? weekdayOf(a.otherDay) : date ? null : one.w, date, a.otherTime), o = other.b;
    if (o.id === b.id) fail('Those are the same class');
    const ops = date ? [{ op: 'shift', date, id: b.id, time: o.time }, { op: 'shift', date, id: o.id, time: b.time }]
      : [{ op: 'move', w: one.w, id: b.id, toW: other.w, time: o.time }, { op: 'move', w: other.w, id: o.id, toW: one.w, time: b.time }];
    return { ops, line: 'Swap ' + from + ' and ' + blockCode(o) + ' ' + (other.w !== one.w ? short(other.w) + ' ' : '') + clock(span(o).start) + ' ' + (date ? when : 'every week') };
  };

  // Free stretches of a date, from the saved timetable, blocks, timed exams and protected times.
  const freeGaps = (date) => {
    if (!window.ClassDay) return null;
    const o = read('settings_v4', {}).planning || {}, busy = window.ClassDay.on(date);
    let from = mins(o.start) ?? 480;
    const to = mins(o.end) || 1320;
    if (date === ymd()) { const d = new Date(); from = Math.max(from, Math.ceil((d.getHours() * 60 + d.getMinutes()) / 5) * 5); }
    const taken = busy.map((b) => [b.start, b.end]);
    for (const x of o.protected || []) if (!x.days || x.days.includes(at(date).getDay())) taken.push([mins(x.start), mins(x.end)]);
    taken.sort((a, b) => a[0] - b[0]);
    const free = [];
    for (const [a, b] of taken) { if (a - from >= 30 && from < to) free.push([from, Math.min(a, to)]); from = Math.max(from, b); }
    if (to - from >= 30) free.push([from, to]);
    return { busy, free, total: free.reduce((n, [a, b]) => n + b - a, 0) };
  };
  const freeMinutes = (date) => freeGaps(date)?.total ?? null;
  const freeTime = (date) => {
    const g = freeGaps(date) || fail('Open Study to see free time');
    return dayName(date) + ' (' + date + '). Busy: ' + (g.busy.map((b) => clock(b.start) + '-' + clock(b.end) + ' ' + b.name).join(', ') || 'nothing') + '. Free: ' + (g.free.map(([a, b]) => clock(a) + '-' + clock(b)).join(', ') || 'none') + ' (' + Math.floor(g.total / 60) + ' h ' + (g.total % 60) + ' min).';
  };

  C.add({
    import_timetable: {
      study: true, need: ['classes'],
      about: 'Put classes into the weekly timetable, from a photo or text. Read every class, with 24-hour times, and leave out what you cannot read. If the photo shows several groups and the person\'s group is unknown, ask first. mode "replace" when it is the whole timetable: it removes other classes on the days given. mode "merge" to add or correct some. Study blocks and days not given stay.',
      args: {
        classes: rows({ day: pick(WEEK.slice(1).concat(WEEK[0]), 'Day'), start: str('24-hour HH:MM'), end: str('24-hour HH:MM'), code: str('Course code'), type: pick(['L', 'T', 'P'], 'L lecture, T tutorial, P practical'), room: str('Room'), group: str('Group') }, 'Every class', ['day', 'start', 'code']),
        courses: rows({ code: str('Course code'), title: str('Course title') }, 'Course titles, when the photo shows them'),
        mode: pick(['merge', 'replace'], 'Merge or replace'),
      },
      check: (a) => planWeek(a).line,
      run(a) {
        const p = planWeek(a);
        window.Study.schedule.importWeek(p);
        window.Study.attendance.applyDraft(p.attendance);
        return p.line;
      },
    },
    change_class: {
      study: true, need: ['change', 'code'],
      about: 'Move, swap, re-room or remove one class of the timetable. Give date to change that date only, and leave it out to change every week.',
      args: {
        change: pick(['move', 'swap', 'room', 'remove'], 'What to do'), code: str('Course code of the class'), day: str('Its weekday'), date: str('YYYY-MM-DD, for one date only'), time: str('Its start, 24-hour HH:MM'),
        toDay: str('New weekday'), toDate: str('YYYY-MM-DD new date, with date'), toTime: str('New start, 24-hour HH:MM'), room: str('New room'),
        otherCode: str('Swap with this course'), otherDay: str('Its weekday'), otherTime: str('Its start, 24-hour HH:MM'),
      },
      check: (a) => planClass(a).line,
      run(a) { const p = planClass(a); window.Study.schedule.changeClasses(p.ops); return p.line; },
    },
    free_time: {
      answer: true, about: 'Look up the busy and free hours of one date.', args: { date: str('YYYY-MM-DD, today if left out') },
      run(a) { return freeTime(checkDay(a.date) || ymd()); },
    },
  });

  // ---------- Attendance ----------

  const courses = () => (attendance().subjects || []).filter((c) => !c.archived);
  const numbersOf = (c) => {
    const present = +(c.currentPresent ?? c.present) || 0, held = +(c.currentTotal ?? c.total) || 0, duty = (c.history || []).filter((h) => h.type === 'duty').length;
    return { present, held, duty, pct: held ? 100 * (present + duty) / held : null };
  };
  const goalOf = (c) => Number.isFinite(parseFloat(c.goal)) ? parseFloat(c.goal) : +attendance().defaultGoal || 75;
  const pct = (v) => v == null ? 'no classes yet' : (Math.floor(v * 10) / 10) + '%';
  const recovery = (p, h, goal) => window.Study?.attendance?.recovery?.(p, h, goal) ?? (100 * p >= goal * h - 1e-9 ? 0 : goal >= 100 ? Infinity : Math.ceil((goal * h - 100 * p) / (100 - goal) - 1e-9));
  // Study knows the classes left in the term. Elsewhere the counts alone say what can be missed now.
  const outlook = (c) => {
    const o = window.Study?.attendance?.outlook?.(c.id);
    if (o) return o;
    const n = numbersOf(c), goal = goalOf(c), P = n.present + n.duty;
    const misses = n.held ? Math.max(0, Math.floor(100 * P / goal - n.held + 1e-9)) : 0, need = recovery(P, n.held, goal);
    return { goal, pct: n.pct, misses, need, planned: 0, R: null, text: !n.held ? 'No classes yet' : need ? 'Attend the next ' + need + ' to reach ' + goal + '%' : misses ? 'Can miss the next ' + misses + ' and stay at ' + goal + '%' : 'The next miss drops it below ' + goal + '%' };
  };
  const needCourse = (code) => courseOf(code, courses()) || fail(text(code, 30) + ' is not tracked in Attendance');
  // One slider for each course: miss the next few classes and see where that lands.
  C.skipSlides = () => courses().map((c) => {
    const n = numbersOf(c), o = outlook(c), P = n.present + n.duty, code = courseCode(c), goal = o.goal, max = Math.max(1, Math.min(12, o.R ?? 12)), safe = n.held ? Math.max(0, Math.min(max, Math.floor(100 * P / (goal || 1) - n.held + 1e-9))) : 0;
    return !n.held || o.R === 0 ? null : { label: code, title: 'If you miss ' + code, min: 0, max, value: 1, mark: safe, pin: 'safe', now: code + ' is at ' + pct(n.pct) + ', goal ' + goal + '%. ' + o.text + '.', say: (v) => {
      const after = 100 * P / (n.held + v), ok = after >= goal - 1e-9, back = ok ? 0 : recovery(P, n.held + v, goal);
      return { at: v ? 'Miss the next ' + count(v, 'class', 'classes') : 'Miss nothing', big: pct(after), tone: ok ? 'yes' : 'no', line: ok ? 'Still at your ' + goal + '% goal.' : back === Infinity ? 'Below ' + goal + '%, and it cannot come back.' : 'Below ' + goal + '%. Attend ' + back + ' in a row to get back.' };
    } };
  }).filter(Boolean);

  // Every finished semester with its overall attendance, duty leave counted as attended.
  const pastSemesters = () => {
    const by = new Map();
    for (const c of attendance().subjects || []) if (c.archived && c.semester) by.set(c.semester, [...(by.get(c.semester) || []), c]);
    return by.size ? [...by].slice(-8).map(([name, own]) => { const all = own.map(numbersOf), held = all.reduce((s, n) => s + n.held, 0), came = all.reduce((s, n) => s + n.present + n.duty, 0); return { name, overall: held ? pct(100 * came / held) : 'no classes', attended: came, held, courses: own.map((c, i) => courseCode(c) + ' ' + pct(all[i].pct)) }; }) : undefined;
  };

  const whole = (v) => Number.isInteger(v) && v >= 0 && v < 5000;

  const planSync = (a) => {
    if (!(a.rows || []).length) fail('No numbers were given');
    const add = [], sync = [], restore = [], says = [], same = [];
    for (const r of a.rows) {
      const code = codeName(r.code) || fail('A row needs its course code'), c = courseOf(code);
      const n = c ? numbersOf(c) : { present: 0, held: 0, duty: 0 };
      if (!whole(r.attended) || !whole(r.delivered)) fail(code + ' needs attended and delivered as whole numbers');
      const duty = r.duty === undefined ? n.duty : whole(r.duty) ? r.duty : fail(code + ' duty leave is a whole number');
      if (r.attended + duty > r.delivered) fail(code + ': attended' + (duty ? ' and duty leave' : '') + ' are more than delivered');
      const own = c ? (c.history || []).filter((h) => h.type === 'duty' && !h.synced).length : 0;
      if (duty < own) fail(code + ' shows less duty leave than you marked here. Use Sync with portal to choose which to change.');
      const real = r.delivered ? 100 * (r.attended + duty) / r.delivered : null;
      const note = r.percent !== undefined && real != null && Math.abs(real - r.percent) > 1 ? ', but the portal says ' + r.percent + '%' : '';
      const to = r.attended + '/' + r.delivered + (duty ? ' + ' + duty + ' duty' : '') + ' (' + pct(real) + ')' + note;
      if (!c) { add.push({ code, title: text(r.title, 80) || findSubject(code)?.name || '', present: r.attended, held: r.delivered, duty }); says.push(code + ' new, ' + to); continue; }
      if (c.archived) restore.push(c.id);
      if (!c.archived && n.present === r.attended && n.held === r.delivered && n.duty === duty) { same.push(code); continue; }
      sync.push({ id: c.id, present: r.attended, held: r.delivered, duty });
      says.push(courseCode(c) + ' ' + n.present + '/' + n.held + ' to ' + to);
    }
    if (!says.length) fail('Attendance already has these numbers');
    return { courses: add, sync, restore, line: says.join('; ') + (same.length ? '. Same as before: ' + same.join(', ') : '') };
  };

  const RESULT = { present: 'present', absent: 'absent', duty: 'duty leave', cancelled: 'cancelled' };
  const coveredBefore = (id) => (attendance().syncs || []).filter((x) => String(x.courseId) === String(id)).map((x) => ymd(new Date(x.at))).sort().at(-1) || '';
  const planMarks = (a) => {
    const date = checkDay(a.date) || ymd(), list = a.marks || [];
    if (!list.length) fail('Say which class and whether it was attended');
    const study = window.Study?.attendance?.day ? window.Study.attendance.day(date) : null;
    const marks = [], fixes = [], extras = [], says = [], used = new Set(), covered = new Set(), already = [];
    const nameOf = (id) => courseCode(courses().find((c) => String(c.id) === String(id)) || { name: 'Class' });
    const past = () => { if (date > ymd()) fail('That day has not come yet. Use plan_absence for a coming class.'); };
    const note = (c) => { if (date < coveredBefore(c.id)) covered.add(courseCode(c)); };
    const rest = (x) => /^all$/i.test(String(x.code).trim());
    for (const r of [...list].sort((x, y) => rest(x) - rest(y))) {
      const result = RESULT[r.result] ? r.result : null, time = r.time ? checkTime(r.time) : '';
      if (rest(r)) {
        past();
        if (!result) fail('Say present or absent for the other classes');
        // A part of the day holds only the classes that start inside it.
        const after = r.after ? checkTime(r.after) : '', before = r.before ? checkTime(r.before) : '', part = [after && 'from ' + after, before && 'before ' + before].filter(Boolean).join(' ');
        if (after && before && after >= before) fail('Those times are the wrong way round');
        const inside = (c) => !part || (c.time && (!after || c.time >= after) && (!before || c.time < before));
        if (!study) { says.push((a.marks.length > 1 ? 'every other class ' : 'every class ') + (part && part + ' ') + RESULT[result]); continue; }
        if (part && !study.some(inside)) fail('There is no class ' + part + ' on ' + dayName(date));
        for (const c of study.filter((c) => inside(c) && !used.has(c.id) && !c.mark && !c.ignored && !c.suspended && !c.cancelled && c.courseId != null)) {
          used.add(c.id); marks.push({ cls: c, type: result }); says.push(nameOf(c.courseId) + ' ' + RESULT[result]);
        }
        continue;
      }
      const c = needCourse(r.code), code = courseCode(c);
      if (r.extra) {
        if (result) { past(); note(c); }
        extras.push({ courseId: c.id, date, time, kind: 'L', type: result || '' });
        says.push('extra ' + code + ' class' + (time ? ' at ' + time : '') + (result ? ' ' + RESULT[result] : ''));
        continue;
      }
      if (!result) fail('Say present or absent for ' + code);
      past(); note(c);
      if (!study) { says.push(code + ' ' + RESULT[result]); continue; }
      const found = study.filter((x) => !used.has(x.id) && !x.ignored && (String(x.courseId) === String(c.id) || x.ask?.some((y) => String(y.id) === String(c.id))) && (!time || x.time === time));
      if (!found.length) fail(code + ' has no class' + (time ? ' at ' + time : '') + ' on ' + dayName(date) + '. Tick "Extra" if it was an extra class.');
      let n = 0;
      for (const x of found) {
        used.add(x.id);
        if (x.mark) { if (x.mark.type === result) already.push(code); else { fixes.push({ date, rec: x.mark, type: result }); n += x.units || 1; } }
        else if (!x.suspended) { marks.push({ cls: { ...x, courseId: c.id }, type: result }); n += x.units || 1; }
      }
      if (n) says.push(code + ' ' + RESULT[result] + (n > 1 ? ' (' + n + ' classes)' : ''));
      else if (!already.includes(code)) fail(code + ' has no class running on ' + dayName(date));
    }
    if (!says.length) fail('Already marked that way');
    const line = dayName(date)[0].toUpperCase() + dayName(date).slice(1) + ': ' + says.join(', ') + (fixes.length ? '. Changes an earlier mark' : '') + (covered.size ? '. The last portal sync may already count ' + [...covered].join(', ') : '');
    return { marks, fixes, extras, line };
  };

  // Classes of one course that a date holds, as Attendance counts them.
  const unitsOn = (c, date) => {
    const day = window.Study?.attendance?.day;
    if (day) return day(date).filter((x) => String(x.courseId) === String(c.id) && !x.suspended && !x.cancelled).reduce((n, x) => n + (x.units || 1), 0);
    return (window.ClassDay?.on(date) || []).filter((x) => x.kind === 'class' && flat(x.name) === flat(courseCode(c))).reduce((n, x) => n + (x.end - x.start >= 100 ? Math.round((x.end - x.start) / 60) : 1), 0);
  };
  const check = (a) => {
    const list = a.course ? [needCourse(a.course)] : courses(), date = checkDay(a.skip);
    if (!list.length) fail('No course is tracked in Attendance yet');
    const out = list.map((c) => {
      const n = numbersOf(c), o = outlook(c), P = n.present + n.duty;
      let s = courseCode(c) + ': ' + pct(n.pct) + ' (' + P + ' of ' + n.held + (n.duty ? ', ' + n.duty + ' duty' : '') + '), goal ' + o.goal + '%. ' + o.text + '.';
      if (a.goal > 0 && a.goal <= 100) { const need = recovery(P, n.held, a.goal); s += need === Infinity ? ' ' + a.goal + '% cannot be reached.' : need ? ' Attend the next ' + need + ' to reach ' + a.goal + '%.' : ' Already at ' + a.goal + '% or more.'; }
      if (date) {
        const u = unitsOn(c, date);
        if (!u) s += ' No class on ' + dayName(date) + '.';
        else {
          const after = 100 * P / (n.held + u), left = o.R != null ? o.misses - o.planned - u : null;
          s += ' Skipping ' + dayName(date) + ' misses ' + count(u, 'class', 'classes') + ': ' + pct(after) + ' right after' + (after < o.goal ? ', below the goal' : '') + '.' + (left == null ? '' : left < 0 ? ' The goal could not be reached by the end of term.' : ' ' + count(left, 'miss', 'misses') + ' left this term after that.');
        }
      }
      return s;
    });
    return out.join('\n');
  };

  C.add({
    sync_attendance: {
      study: true, need: ['rows'],
      about: 'Set attendance totals from a portal screenshot or typed numbers. One row for each course. Leave duty out when the portal does not show it.',
      args: { rows: rows({ code: str('Course code'), title: str('Course title'), attended: num('Classes attended, without duty leave'), delivered: num('Classes delivered or held'), duty: num('Duty leave classes'), percent: num('Percentage the portal shows') }, 'One for each course', ['code', 'attended', 'delivered']) },
      check: (a) => planSync(a).line,
      run(a) { const p = planSync(a); window.Study.attendance.applyDraft(p); return p.line; },
    },
    mark_classes: {
      study: true, need: ['marks'],
      about: 'Mark classes of one day present, absent, duty leave or cancelled, or add an extra class. code "all" means every other unmarked class that day, so "went to all but CSE205" is CSE205 absent and all present. When only a part of the day is said, such as "missed everything after lunch", give all with after or before, and never the whole day.',
      args: { date: str('YYYY-MM-DD, today if left out'), marks: rows({ code: str('Course code, or "all"'), time: str('Start, 24-hour HH:MM, only when the course has two that day'), after: str('Only with "all": classes that start at this HH:MM or later'), before: str('Only with "all": classes that start before this HH:MM'), result: pick(Object.keys(RESULT), 'Result'), extra: bool('True for an extra class that is not in the timetable') }, 'One for each course', ['code']) },
      check: (a) => planMarks(a).line,
      run(a) { const p = planMarks(a); window.Study.attendance.applyDraft(p); return p.line; },
    },
    attendance_check: {
      answer: true,
      about: 'Look up attendance: percentage, misses allowed, classes needed for a goal, and what skipping a date does. Use it for every such question.',
      args: { course: str('Course code, all courses if left out'), skip: str('YYYY-MM-DD of a day the person may skip'), goal: num('A goal percentage to reach') },
      run: check,
    },
  });

  // ---------- Days away, duty leave and courses ----------

  const REASONS = ['Absent', 'Medical', 'Travel', 'Duty leave'];
  const saved = (out) => { if (out && out.ok === false) fail(out.problem || 'Attendance could not save this'); };
  const awaySpan = (p) => p.from === p.to ? dayName(p.from) : dayName(p.from) + ' to ' + dayName(p.to);
  const planAway = (a) => {
    const from = checkDay(a.from) || fail('Which day does it start?'), to = checkDay(a.to) || from;
    if (from < ymd()) fail('Those days have passed. Use mark_classes for them.');
    if (to < from) fail('The last day is before the first');
    if (to > shift(from, 60)) fail('Plan at most 60 days at a time');
    if (a.remove) {
      const hit = (attendance().plans || []).filter((p) => p.to >= from && p.from <= to);
      if (!hit.length) fail('No planned absence falls on those days');
      return { drop: hit.map((p) => p.id), line: 'Remove the planned absence ' + hit.map(awaySpan).join(' and ') };
    }
    const reason = REASONS.find((r) => r.toLowerCase() === String(a.reason || '').toLowerCase()) || 'Absent';
    const only = (a.courses || []).map(needCourse), tally = {};
    for (let d = from; d <= to; d = shift(d, 1)) for (const c of only.length ? only : courses()) { const n = unitsOn(c, d); if (n) tally[c.id] = (tally[c.id] || 0) + n; }
    const hit = courses().filter((c) => tally[c.id]);
    if (!hit.length) fail('No tracked class falls on those days');
    const low = hit.filter((c) => { const o = outlook(c); return o.R != null && o.misses - (o.planned || 0) < tally[c.id]; }).map(courseCode);
    return {
      plan: { from, to, reason, note: text(a.note, 200), ids: only.map((c) => String(c.id)) },
      line: 'Away ' + awaySpan({ from, to }) + ' (' + reason.toLowerCase() + '). Misses ' + hit.map((c) => courseCode(c) + ' ' + tally[c.id]).join(', ') + (low.length ? '. ' + low.join(', ') + ' would end below the goal' : ''),
    };
  };

  const waitingLeave = () => courses().flatMap((c) => (c.history || []).filter((h) => h.dutyPending).map((h) => ({ c, h })));
  const dayOfRow = (h) => h.day || ymd(new Date(h.date));
  const planLeave = (a) => {
    const c = a.course ? needCourse(a.course) : null, date = a.date ? checkDay(a.date) || fail('That date is not clear') : '', approved = a.approved !== false;
    const fits = ({ c: own, h }) => (!c || own.id === c.id) && (!date || dayOfRow(h) === date);
    let list = waitingLeave().filter(fits);

    // An absence that was not marked as waiting needs its date.
    if (!list.length && approved && date) list = courses().flatMap((own) => (own.history || []).filter((h) => h.type === 'absent').map((h) => ({ c: own, h }))).filter(fits);
    if (!list.length) fail(date ? 'No absence on ' + dayName(date) + ' to change' : 'No duty leave is waiting. Give the date of the absence.');
    const names = [...new Set(list.map(({ c: own, h }) => courseCode(own) + ' ' + dayName(dayOfRow(h))))];
    return { rows: list.map(({ c: own, h }) => ({ courseId: own.id, rowId: h.id })), approved, line: (approved ? 'Duty leave approved: ' : 'Stays absent: ') + names.join(', ') };
  };

  const planCourse = (a) => {
    const c = (a.archived === false ? courseOf(a.course) : needCourse(a.course)) || fail(text(a.course, 30) + ' is not tracked in Attendance'), code = courseCode(c), says = [], next = {};
    if (a.remove) return { id: c.id, next: { remove: true }, line: 'Delete ' + code + ' from Attendance with its marks' };
    if (a.goal !== undefined) {
      if (!(a.goal >= 1 && a.goal <= 100)) fail('A goal is between 1 and 100');
      if (a.goal !== goalOf(c)) { next.goal = a.goal; says.push('goal ' + a.goal + '%'); }
    }
    if (a.archived !== undefined && a.archived !== !!c.archived) { next.archived = a.archived; says.push(a.archived ? 'archived, its record stays' : 'back in the list'); }
    if (!says.length) fail('Nothing to change on ' + code);
    return { id: c.id, next, line: code + ': ' + says.join(', ') };
  };

  C.add({
    plan_absence: {
      study: true, need: ['from'],
      about: 'Plan days away in Attendance, before they happen, or remove such a plan. Use it for "I am away 5 to 7 January". Past days go in mark_classes.',
      args: { from: str('YYYY-MM-DD first day'), to: str('YYYY-MM-DD last day, same day if left out'), reason: pick(REASONS, 'Reason'), courses: arr({ type: 'string' }, 'Course codes, only when just some classes are missed'), note: str('Short note'), remove: bool('True to remove the plan on those days') },
      check: (a) => planAway(a).line,
      run(a) { const p = planAway(a), A = window.Study.attendance; saved(p.drop ? A.dropPlans(p.drop) : A.planDays(p.plan)); return p.line; },
    },
    settle_duty_leave: {
      study: true,
      about: 'Turn absences into approved duty leave, or say it was not approved. With no course and date it takes every absence that waits for approval.',
      args: { course: str('Course code'), date: str('YYYY-MM-DD of the class'), approved: bool('False when it was refused') },
      check: (a) => planLeave(a).line,
      run(a) { const p = planLeave(a); saved(window.Study.attendance.settleLeave(p.rows, p.approved)); return p.line; },
    },
    change_course: {
      study: true, need: ['course'],
      about: 'Change one course in Attendance: its goal, archive or restore it, or delete it with its marks. Archive unless the person says delete.',
      args: { course: str('Course code'), goal: num('Attendance goal in percent'), archived: bool('True archives, false restores'), remove: bool('True deletes the course and its marks') },
      ask: (a) => a.remove ? 'Delete ' + text(a.course, 20) + ' and its attendance marks?' : '',
      check: (a) => planCourse(a).line,
      run(a) { const p = planCourse(a); saved(window.Study.attendance.changeCourse(p.id, p.next)); return p.line; },
    },
  });

  // ---------- A new semester ----------

  const term = () => { const t = read('study_term_v1', {}); return (t.terms || []).find((x) => x.id === t.current) || null; };
  const planSemester = (a) => {
    const name = text(a.name, 60) || fail('What is the semester called?');
    const start = checkDay(a.start) || fail('Which is its first day?'), end = checkDay(a.end) || fail('Which is its last day?');
    if (end <= start) fail('The semester has to end after it starts');
    const list = courses(), keep = (a.keep || []).map((code) => needCourse(code).id), former = term();
    if (former && former.name.toLowerCase() === name.toLowerCase() && !list.length) fail(name + ' has already started');
    const dropClasses = a.removeClasses !== false, names = list.filter((c) => keep.includes(c.id)).map(courseCode);
    const line = [name + ', ' + dayName(start) + ' to ' + dayName(end),
      names.length && 'keeps ' + names.join(', ') + ' from zero',
      list.length && count(list.length, 'course') + (list.length === 1 ? ' moves' : ' move') + ' to Past semesters',
      list.length && (dropClasses ? 'their classes leave the weekly timetable' : 'the timetable stays')].filter(Boolean).join('. ');
    return { args: { name, start, end, keep, dropClasses }, line };
  };

  C.add({
    start_semester: {
      study: true, need: ['name', 'start', 'end'],
      about: 'End the present semester in Attendance and start the next one. Use set_term instead to only change the dates of the present semester. Courses move to Past semesters with their records.',
      args: { name: str('Name of the new semester'), start: str('YYYY-MM-DD first day'), end: str('YYYY-MM-DD last day'), keep: arr({ type: 'string' }, 'Course codes that continue, such as a repeated course'), removeClasses: bool('False to leave the old classes in the weekly timetable') },
      ask: (a) => 'End ' + (term()?.name || 'this semester') + ' and start ' + text(a.name, 60) + '?',
      check: (a) => planSemester(a).line,
      run(a) { const p = planSemester(a); window.Study.attendance.newSemester(p.args); return p.line; },
    },
  });

  // ---------- What the AI sees ----------

  C.addView('study', () => {
    const today = ymd(), open = todos().filter((t) => !t.completed && !t.archived), week = slots(), list = courses();
    const order = [...open].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'));
    const classes = Object.fromEntries(WEEK.map((d, w) => [d, (week[d] || []).filter(isClass).sort((a, b) => span(a).start - span(b).start).map((b) => [b.time, blockCode(b), b.classType, b.room].filter(Boolean).join(' '))]).filter(([, x]) => x.length));
    const unmarked = window.Study?.attendance?.unmarkedDays?.() || [];
    const S = window.Study, age = (t) => { const made = new Date(t.createdAt || (+t.id > 1e12 && +t.id < 8e12 ? +t.id : NaN)); return Number.isFinite(made.getTime()) ? Math.floor((Date.now() - made) / 864e5) || undefined : undefined; };
    const blocker = (t) => [].concat(t.dependsOn ?? t.dependencies ?? []).find((id) => open.some((x) => String(x.id) === String(id) && !x.notDone));
    const behind = S?.targets?.pace ? allSubjects().filter((s) => !s.archived && s.id !== 's-other').map((s) => { const g = S.targets.pace(today, s.id); return { code: s.code, hoursLeft: Math.round((g.targetSec - g.doneSec) / 360) / 10 }; }).filter((x) => x.hoursLeft > 0) : [];
    return {
      subjects: allSubjects().filter((s) => !s.archived).map((s) => ({ code: s.code, name: s.name || undefined })),
      ...(order.length > 45 && { openTasksTotal: order.length, openTasksNote: 'Only the first 45 are listed here.' }),
      openTasks: order.slice(0, 45).map((t) => ({
        id: t.id, title: text(plain(t.task), 60), subject: t.subject === 'Other' ? undefined : t.subject, due: t.dueDate || undefined, time: t.dueTime || undefined, priority: t.priority === 'Medium' ? undefined : t.priority,
        repeat: t.recurring || undefined, minutes: t.estimatedMinutes || undefined, steps: t.subtasks?.length ? t.subtasks.filter((s) => s.completed).length + '/' + t.subtasks.length : undefined, reminder: t.reminderAt || undefined, from: hubOf(t) || undefined, putOff: t.putOff || undefined,
        spent: S?.planner?.tracked?.(t) || undefined, age: age(t), blockedBy: blocker(t),
      })),
      moreTasks: order.length > 45 ? order.length - 45 : undefined,
      exams: read('exams_v1', []).filter((x) => x.date >= today && !x.archived).slice(0, 15).map((x) => ({ id: x.id, name: x.name, subject: x.subject, date: x.date, time: x.time || undefined, room: x.room || undefined, daysLeft: Math.round((at(x.date) - at(today)) / 864e5), topicsLeft: (x.topics || []).filter((t) => !t.done).length || undefined })),
      behindTarget: behind.length ? behind : undefined,
      freeMinutes: window.ClassDay ? Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [shift(today, i), freeMinutes(shift(today, i))])) : undefined,
      today: (window.ClassDay?.on(today) || []).map((c) => clock(c.start) + '-' + clock(c.end) + ' ' + c.name + (c.kind === 'class' ? '' : ' (' + c.kind + ')')),
      week: classes,
      pastSemesters: pastSemesters(),
      attendance: list.map((c) => { const n = numbersOf(c), o = outlook(c); return { code: courseCode(c), attended: n.present, delivered: n.held, duty: n.duty || undefined, percent: n.pct == null ? undefined : Math.floor(n.pct * 10) / 10, goal: o.goal, canMiss: o.misses, need: o.need || undefined }; }),
      plannedAbsences: (attendance().plans || []).filter((p) => p.to >= today).slice(0, 8).map((p) => ({ from: p.from, to: p.to, reason: p.reason })),
      dutyWaiting: waitingLeave().slice(0, 10).map(({ c, h }) => courseCode(c) + ' ' + dayOfRow(h)),
      unmarked: unmarked.length ? unmarked.slice(0, 5).map((d) => ({ date: d.date, classes: d.list.map((c) => nameOfClass(c)) })) : undefined,
      timerRunning: (() => { const live = read('study_live_session_v1', null); return !!live && live.state !== 'ended'; })(),
    };
  });
  const nameOfClass = (c) => [courseCode(courses().find((x) => String(x.id) === String(c.courseId)) || { name: c.name }), c.time].filter(Boolean).join(' ');

  // ---------- Notices ----------

  C.spot(() => {
    const out = [], today = ymd(), open = todos().filter((t) => !t.completed && !t.archived && !t.notDone && !t.ritual);
    const over = open.filter((t) => t.dueDate && t.dueDate < today);
    if (over.length >= 3) out.push({ id: 'overdue-' + over.length, app: 'study.tasks', weight: 70, big: 50, key: 'overdue', say: [over.length + ' things are late.', 'I can spread them over the next few days.', 'Spread them out'], text: over.length + ' tasks are overdue', ask: 'Spread my overdue tasks over the next few days, around my classes.' });
    const stuck = open.filter((t) => +t.putOff >= 3).sort((a, b) => b.putOff - a.putOff)[0];
    if (stuck) out.push({ id: 'putoff-' + stuck.id + '-' + stuck.putOff, app: 'study.tasks', weight: 60, text: '"' + plain(stuck.task).split(' ').slice(0, 3).join(' ') + '" was put off ' + stuck.putOff + ' times', ask: 'I keep putting off "' + plain(stuck.task) + '". Split it into small steps and pick a day for it.' });

    const list = courses().map((c) => ({ c, n: numbersOf(c), o: outlook(c) })).filter((x) => x.n.held && x.o.R !== 0 && (x.n.pct < x.o.goal || x.o.misses - (x.o.planned || 0) <= 1)).sort((a, b) => a.n.pct - a.o.goal - (b.n.pct - b.o.goal));
    if (list.length) {
      const { c, n, o } = list[0], code = courseCode(c), low = n.pct < o.goal, spare = Math.max(0, o.misses - (o.planned || 0));
      out.push({ id: 'attendance-' + c.id + '-' + n.present + '-' + n.held, app: 'study.attendance', weight: low ? 85 : 65, big: low ? 85 : 65, key: 'attendance-' + c.id, say: [low || !spare ? 'Don’t skip ' + code + ' for now.' : 'You can miss ' + code + ' once more.', (low ? 'You’re at ' + Math.floor(n.pct * 10) / 10 + '%. ' : '') + (o.text || ''), 'Show me'], text: low ? code + ' is below ' + o.goal + '%' : code + ': ' + (spare ? 'one miss left' : 'no miss left'), ask: low ? 'How many ' + code + ' classes do I need to reach ' + o.goal + '%?' : 'Which classes of ' + code + ' must I attend to stay at ' + o.goal + '%?' });
    }
    const unmarked = window.Study?.attendance?.unmarkedDays?.() || [];
    if (unmarked.length) out.push({ id: 'unmarked-' + unmarked[0].date + '-' + unmarked.length, app: 'study.attendance', weight: 55, text: count(unmarked.length, 'day') + ' of classes unmarked', fill: 'On ' + at(unmarked[0].date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '') + ' I missed ' });

    const any = WEEK.some((d) => (slots()[d] || []).some(isClass)) || Object.values(attendance().timetable || {}).some((x) => x?.length);
    if (!any && (list.length || courses().length || allSubjects().length)) out.push({ id: 'no-timetable', app: 'study.schedule', weight: 40, text: 'No timetable yet. Add a photo', photo: true });
    return out;
  });

  // ---------- Bars ----------

  const mount = () => {
    const S = window.Study, A = window.RavelAgent;
    if (!S || !A) return;
    A.ready.then(() => {
      const bar = (label, placeholder, app, tools, tips) => A.bar({ label, placeholder, app, tools, tips, views: ['study'] });
      if (S.tasks?.mountBar) S.tasks.mountBar(bar('Ask about tasks', 'Type tasks, any order', 'study.tasks', ['add_tasks', 'change_tasks', 'order_tasks', 'delete_task', 'free_time', 'set_reminder'], ['What can I do in 20 minutes?', 'Move my overdue tasks to free days', 'Submit the lab record Friday 5 pm']));
      if (S.schedule?.mountBar) S.schedule.mountBar(bar('Ask about your timetable', 'Photo or a change', 'study.schedule', ['import_timetable', 'change_class', 'free_time'], ['When am I free on Friday?', 'Cancel tomorrow\'s first class', 'Move a class to another time']));
      if (S.attendance?.mountBar) S.attendance.mountBar(bar('Ask about attendance', 'What did you miss?', 'study.attendance', ['mark_classes', 'sync_attendance', 'attendance_check', 'plan_absence', 'settle_duty_leave', 'change_course', 'start_semester'], ['Can I skip tomorrow?', 'I went to everything today', 'How many classes until 75%?']));
    });
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mount); else mount();
})();
