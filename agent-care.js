/* Actions, notices and bars for Daily. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { ymd, uid, text, isDay, fail, str, num, pick, checkDay, careDay } = C.util;
  const DAY = 86400000, KEY = 'rituals_v1';

  // An old name or an on-device action runs as usual and is never offered to the AI.
  const unlisted = (name, tool) => { delete C.tools[name]; Object.defineProperty(C.tools, name, { value: tool, enumerable: false, configurable: true, writable: true }); };

  const at = (day) => new Date(day + 'T12:00');
  const plus = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return ymd(d); };
  const gap = (a, b) => Math.round((at(b) - at(a)) / DAY);
  const nice = (day, today) => day === today ? 'today' : day === plus(today, -1) ? 'yesterday' : at(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // ---------- Rituals, with the same rules as their page ----------

  const PARTS = [['dawn', 360, 480], ['morning', 480, 720], ['afternoon', 720, 1020], ['evening', 1020, 1260], ['night', 1260, 1440]];
  const IDS = PARTS.map((p) => p[0]);
  const COLORS = ['#e3a79a', '#e6cf9e', '#a8c0a3', '#b9a7d6', '#9fbfd8', '#f0b48a', '#c99bb0', '#cdbba0'];
  const CATS = ['body', 'home', 'health', 'other'];
  const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const partName = (id) => id === 'dawn' ? 'early morning' : id || 'any time';

  const care = () => {
    const c = C.read(KEY, {});
    c.routines = Array.isArray(c.routines) ? c.routines : [];
    c.log = c.log || {};
    // The page saves any missing part hours when it reloads, which would block Undo.
    c.parts = c.parts || {};
    for (const [id, from, to] of PARTS) c.parts[id] = c.parts[id] || { from, to };
    return c;
  };
  const partOf = (m) => m < 240 ? 'night' : m < 480 ? 'dawn' : m < 720 ? 'morning' : m < 1020 ? 'afternoon' : m < 1260 ? 'evening' : 'night';
  // Older rituals hold clock times, which the page turns into parts of the day.
  const timesOf = (r) => (r.times || []).map((t) => /^\d{1,2}:\d{2}$/.test(t) ? partOf(+t.split(':')[0] * 60 + +t.split(':')[1]) : t);
  const slotsOf = (r) => { const t = timesOf(r); return t.length ? t : [null]; };
  const nowMin = () => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return m < 240 ? m + 1440 : m; };
  const started = (c, part) => {
    const p = PARTS.find((x) => x[0] === part);
    return !p || nowMin() >= (c.parts?.[part]?.from ?? p[1]);
  };
  const scheduled = (r, day) => {
    const s = r.schedule || {};
    if (r.paused || (r.created && day < r.created)) return false;
    if (s.type === 'every') { const n = gap(s.start || r.created || day, day); return n >= 0 && n % Math.max(1, s.every || 1) === 0; }
    return (s.days || []).includes(at(day).getDay());
  };
  const markOf = (c, day, r, i) => c.log[day]?.[r.id + '|' + i];

  const find = (c, q) => {
    const s = text(q).toLowerCase();
    const hit = c.routines.find((r) => String(r.id) === String(q)) || c.routines.find((r) => String(r.name).toLowerCase() === s);
    if (hit) return hit;
    const near = s ? c.routines.filter((r) => String(r.name).toLowerCase().includes(s)) : [];
    return near.length === 1 ? near[0] : fail(near.length ? 'More than one ritual matches "' + text(q) + '"' : 'No ritual is called "' + text(q) + '"');
  };

  const partList = (v) => IDS.filter((p) => (v || []).some((x) => String(x).toLowerCase().replace('early morning', 'dawn') === p));
  const dayList = (v) => [...new Set((v || []).map((x) => typeof x === 'number' ? x : /^[0-6]$/.test(x) ? +x : WEEK.findIndex((d) => String(x).toLowerCase().startsWith(d.toLowerCase()))).filter((d) => d >= 0 && d <= 6))].sort();
  const items = (v) => (v || []).map((x) => text(x, 60)).filter(Boolean).slice(0, 30);

  const scheduleOf = (a, old, today) => {
    const every = a.everyDays === undefined ? 0 : Math.round(a.everyDays);
    if (every > 365 || every < 0) fail('Repeats run from every day to every 365 days');
    if (a.days?.length) {
      const days = dayList(a.days);
      if (!days.length) fail('Days are ' + WEEK.join(', '));
      return { type: 'days', days };
    }
    if (every > 1 || (a.start && old?.type === 'every')) return { type: 'every', every: every > 1 ? every : old.every, start: checkDay(a.start) || old?.start || today };
    if (every === 1 || !old) return { type: 'days', days: [0, 1, 2, 3, 4, 5, 6] };
    return old;
  };
  const scheduleText = (s) => s.type === 'every' ? 'every ' + s.every + ' days' : s.days.length === 7 ? 'every day' : s.days.map((d) => WEEK[d]).join(', ');

  const fields = {
    name: str('Name'), emoji: str('One emoji that fits the name. Always pick one for a new ritual'), category: pick(CATS, 'Category'),
    times: { type: 'array', items: { type: 'string', enum: IDS }, description: 'Parts of the day. Empty for any time', label: 'Times' },
    days: { type: 'array', items: { type: 'string', enum: WEEK }, description: 'Weekdays. Every day if this and everyDays are left out', label: 'Days' },
    everyDays: { ...num('Repeat every so many days, such as 14'), label: 'Every N days' },
    start: { ...str('YYYY-MM-DD, first day of an everyDays repeat'), label: 'Starting' },
    checklist: { type: 'array', items: { type: 'string' }, description: 'Small steps or things to tick', label: 'Checklist' },
    notes: str('Product, amount, directions'),
  };

  const addRituals = (wanted) => {
    const c = care(), today = careDay(), made = [], had = [];
    for (const a of (wanted || []).slice(0, 30)) {
      const name = text(a?.name, 80);
      if (!name) fail('Every ritual needs a name');
      if (c.routines.some((r) => String(r.name).toLowerCase() === name.toLowerCase())) { had.push(name); continue; }
      const r = { name, emoji: text(a.emoji, 8) || window.ritualIcon?.(name) || '🧴', color: COLORS[c.routines.length % COLORS.length], category: CATS.includes(a.category) ? a.category : 'other',
        times: partList(a.times), schedule: scheduleOf(a, null, today), checklist: items(a.checklist), notes: text(a.notes, 500), paused: false, id: uid('r'), created: today };
      c.routines.push(r); made.push(r);
    }
    if (!made.length) fail(had.length ? list(had) + (had.length > 1 ? ' are' : ' is') + ' already in Daily' : 'No ritual was given');
    C.write(KEY, c);
    return made.map((r) => r.name + ' (' + scheduleText(r.schedule) + (r.times.length ? ', ' + list(r.times.map(partName)) : '') + ')').join('; ') + (had.length ? '. Already there: ' + list(had) : '');
  };

  const markRituals = (a) => {
    const c = care(), today = careDay(), state = a.state || 'done';
    // Before 4 am the calendar date is still Daily's today.
    let day = checkDay(a.day) || today;
    if (day === ymd() && day > today) day = today;
    if (day > today) fail('That day has not come yet');
    if (!['done', 'miss', 'skip', 'clear'].includes(state)) fail('A ritual is done, missed, skipped or cleared');
    const open = (r, i) => !markOf(c, day, r, i)?.s;
    const wanted = (r, i) => state === 'clear' ? !open(r, i) : open(r, i);
    const begun = (r, i) => day < today || started(c, slotsOf(r)[i]);
    const parts = partList(a.times);
    if (a.times?.length && !parts.length) fail('Say early morning, morning, afternoon, evening or night');
    const picks = [], left = [];
    if (a.list?.length) {
      for (const x of a.list) {
        const r = find(c, x.name ?? x.id), slots = slotsOf(r);
        let at;
        if (x.time) { at = [slots.indexOf(partList([x.time])[0])]; if (at[0] < 0) fail(r.name + ' has no ' + x.time + ' slot'); }
        else if (x.slot !== undefined) { at = [Math.round(x.slot)]; if (!(at[0] >= 0 && at[0] < slots.length)) fail(r.name + ' has no such slot'); }
        else {
          const all = slots.map((_, i) => i), now = all.filter((i) => wanted(r, i) && begun(r, i));
          at = now.length ? now : [all.find((i) => wanted(r, i)) ?? 0];
        }
        for (const i of at) picks.push([r, i]);
      }
    } else {
      const except = new Set((a.all_except || []).map((q) => find(c, q)));
      for (const r of c.routines) {
        if (!scheduled(r, day)) continue;
        slotsOf(r).forEach((part, i) => {
          // A part that was named counts even before it starts, and no other part does.
          if (!wanted(r, i) || (parts.length ? !parts.includes(part) : !begun(r, i))) return;
          if (except.has(r)) left.push(r.name); else picks.push([r, i]);
        });
      }
    }
    if (!picks.length) fail('Nothing is open to mark ' + nice(day, today));
    const log = c.log[day] = c.log[day] || {}, note = text(a.note, 200);
    for (const [r, i] of picks) {
      const k = r.id + '|' + i, e = { ...log[k] };
      if (state === 'clear') { delete e.s; delete e.at; }
      else { e.s = state; if (state === 'skip') delete e.at; else e.at = Date.now(); if (state !== 'miss') delete e.items; }
      if (note) e.note = note;
      if (e.s || e.note || e.items) log[k] = e; else delete log[k];
    }
    if (!Object.keys(log).length) delete c.log[day];
    C.write(KEY, c);
    const label = ([r, i]) => r.name + (slotsOf(r).length > 1 ? ' (' + partName(slotsOf(r)[i]) + ')' : '');
    const word = { done: 'Done', miss: 'Not done', skip: 'Skipped', clear: 'Mark taken off' }[state] + ' ' + nice(day, today) + ': ';

    // A long list has a line for each part of the day, so a wrong part is easy to see.
    const groups = [...IDS, null].map((p) => [p, picks.filter(([r, i]) => (slotsOf(r)[i] || null) === p)]).filter((g) => g[1].length);
    const names = picks.length > 3 && groups.length > 1 ? groups.map(([p, g]) => { const n = partName(p); return n[0].toUpperCase() + n.slice(1) + ' (' + g.length + ') ' + g.map(([r]) => r.name).join(', '); }).join('; ') : picks.map(label).join(', ');
    return word + names + (left.length ? '. Left open: ' + list([...new Set(left)]) : '') + (note ? '. Note: ' + note : '');
  };

  // Ticks are stored by slot number, so they move with their part of the day. A done wins a clash.
  const remap = (log, id, oldT, newT) => {
    for (const day of Object.keys(log)) {
      const d = log[day], moved = {};
      let touched = false;
      for (let i = 0; i < Math.max(oldT.length, 1); i++) {
        const e = d[id + '|' + i];
        if (!e) continue;
        delete d[id + '|' + i]; touched = true;
        const j = oldT.length && newT.length ? newT.indexOf(oldT[i]) : i === 0 ? 0 : -1;
        if (j < 0) continue;
        const k = id + '|' + j;
        if (!moved[k] || (e.s === 'done' && moved[k].s !== 'done')) moved[k] = e;
      }
      if (!touched) continue;
      Object.assign(d, moved);
      if (!Object.keys(d).length) delete log[day];
    }
  };
  // Ticked checklist boxes are stored by number too.
  const remapItems = (log, id, oldList, newList) => {
    for (const d of Object.values(log)) for (const [k, e] of Object.entries(d)) {
      if (!k.startsWith(id + '|') || !e.items) continue;
      e.items = e.items.map((i) => newList.indexOf(oldList[i])).filter((i) => i >= 0);
      if (!e.items.length) delete e.items;
      if (!e.s && !e.note && !e.items) delete d[k];
    }
  };

  const changeRitual = (a) => {
    const c = care(), r = find(c, a.id), said = [], today = careDay();
    if (a.name !== undefined && text(a.name, 80) && text(a.name, 80) !== r.name) { said.push('renamed to ' + text(a.name, 80)); }
    const name = r.name;
    if (said.length) r.name = text(a.name, 80);
    if (a.emoji) { r.emoji = text(a.emoji, 8); said.push('symbol ' + r.emoji); }
    if (a.category) { if (!CATS.includes(a.category)) fail('Categories are ' + CATS.join(', ')); r.category = a.category; said.push('category ' + a.category); }
    if (a.times) {
      const was = timesOf(r), next = partList(a.times);
      if (a.times.length && !next.length) fail('Times are ' + IDS.join(', '));
      if (JSON.stringify(was) !== JSON.stringify(next)) remap(c.log, r.id, was, next);
      r.times = next; said.push('times: ' + (list(next.map(partName)) || 'any time'));
    }
    if (a.days?.length || a.everyDays !== undefined || a.start) {
      r.schedule = scheduleOf(a, r.schedule, today);
      said.push(scheduleText(r.schedule) + (a.start && r.schedule.type === 'every' ? ' from ' + nice(r.schedule.start, today) : ''));
    }
    if (a.checklist) { const next = items(a.checklist); remapItems(c.log, r.id, r.checklist || [], next); r.checklist = next; said.push('checklist: ' + (next.join(', ') || 'empty')); }
    if (a.notes !== undefined) { r.notes = text(a.notes, 500); said.push('notes: ' + (r.notes || 'empty')); }
    if (a.paused !== undefined) { r.paused = !!a.paused; said.push(r.paused ? 'paused' : 'resumed'); }
    if (!said.length) fail('Say what to change in ' + name);
    C.write(KEY, c);
    return name + ': ' + said.join(', ');
  };

  C.add({
    add_rituals: {
      about: 'Add one or many rituals in Daily, from a sentence or a photo of products or a routine. Fill every detail that is said or printed.', need: ['rituals'],
      args: { rituals: { type: 'array', items: { type: 'object', properties: fields, required: ['name'] }, description: 'The rituals' } },
      run: (a) => addRituals(a.rituals),
    },
    mark_rituals: {
      about: 'Tick rituals. With no list, marks every open ritual whose time has started, except those in all_except, such as "did everything except sunscreen". When the person names parts of the day, send exactly those in times: "early morning to afternoon" is dawn, morning and afternoon, and never night. To correct marks saved by mistake, send state clear with only the wrong times. Clear takes a mark off and never means not done.',
      args: {
        day: str('YYYY-MM-DD. Leave out for today'),
        list: { type: 'array', items: { type: 'object', properties: { name: str('Ritual name, as listed'), time: pick(IDS, 'Only if one time of day is meant') } }, description: 'Only these rituals' },
        times: { type: 'array', items: { type: 'string', enum: IDS }, description: 'Only these parts of the day. Needed whenever a part or a range is said', label: 'Parts of the day' },
        all_except: { type: 'array', items: { type: 'string' }, description: 'Ritual names to leave open', label: 'All except' },
        state: pick(['done', 'miss', 'skip', 'clear'], 'done if left out'),
        note: str('A short note to keep on the mark'),
      },
      run: markRituals,
    },
    change_ritual: {
      about: 'Change, pause or resume a ritual. Send the id and only what changes. A list sent replaces the old list.', need: ['id'],
      args: { id: str('Ritual id'), ...fields, paused: { type: 'boolean', description: 'True to pause, false to resume' } },
      run: changeRitual,
    },
  });
  unlisted('add_ritual', { args: fields, need: ['name'], run: (a) => addRituals([a]) });
  unlisted('mark_ritual', { args: { id: str('Ritual id'), slot: num('Slot'), state: pick(['done', 'miss', 'skip', 'clear'], 'State') }, need: ['id', 'state'], run: (a) => markRituals({ list: [{ id: a.id, slot: a.slot || 0 }], state: a.state }) });

  // ---------- Plain sentences, read here at once ----------

  const PART = '(early[ -]?mornings?|dawn|mornings?|after ?noons?|evenings?|nights?)';
  const partId = (w) => /^(early|dawn)/.test(w) ? 'dawn' : /^after/.test(w) ? 'afternoon' : w.replace(/s$/, '');
  const STATES = [['miss', /\b(?:did ?n[o'’]?t|did not|have ?n[o'’]?t|have not|could ?n['’]?t|could not|not)(?: (?:do|did|done|finish(?:ed)?))\b|\bdid ?n['’]?t\b|\bmiss(?:ed)?\b/g], ['skip', /\bskip(?:ped)?\b/g], ['clear', /\b(?:clear|unmark|untick)\b/g], ['done', /\b(?:done|did|finished|completed)\b/g]];
  C.addReader('care', (said, draft) => {
    if (/\?/.test(said) || (draft && !draft.every((x) => x.name === 'mark_rituals'))) return null;
    let s = ' ' + String(said).toLowerCase().replace(/[.!]+\s*$/, '').replace(/\s+/g, ' ').trim() + ' ', day;
    const parts = new Set(), states = [], cut = (re, f) => { s = s.replace(re, (...m) => { f(...m); return ' '; }); };

    let except = [];
    cut(/\b(?:except|but not|other than)\b(.+)$/, (_, x) => { except = x.split(/,|\band\b/).map((n) => n.trim()).filter(Boolean); });
    const span = (from, to) => IDS.slice(IDS.indexOf(from), IDS.indexOf(to) + 1).forEach((p) => parts.add(p));
    cut(new RegExp('\\b(?:from )?' + PART + ' ?(?:to|till|until|upto|up to|-|–) ?' + PART + '\\b', 'g'), (_, a, b) => span(partId(a), partId(b)));
    cut(new RegExp('\\b(?:till|until|upto|up to) ' + PART + '\\b', 'g'), (_, b) => span('dawn', partId(b)));
    cut(new RegExp('\\b' + PART + '\\b', 'g'), (_, a) => parts.add(partId(a)));
    for (const [name, re] of STATES) cut(re, () => { if (!states.includes(name)) states.push(name); });
    cut(/\byesterday\b/g, () => { day = plus(careDay(), -1); });

    // A waiting card is narrowed by naming only the parts, such as "no, only till afternoon".
    const old = draft?.length === 1 && !states.length && parts.size ? draft[0].args : null;
    if (old) cut(/\b(?:no|i|said|meant|only|just)\b/g, () => {});
    let all = false;
    cut(/\b(?:all|everything|every)\b/g, () => { all = true; });
    s = s.replace(/\b(?:i|my|the|of|in|for|today|were|was|have|please|mark|as|them|it|ones|rituals?|routines?|things?|stuff)\b/g, ' ');
    const names = s.split(/,|\band\b/).map((n) => n.trim()).filter(Boolean);
    if (old ? names.length : states.length !== 1 || (names.length ? all : !all && !parts.size)) return null;

    const args = old ? { ...old, times: [...parts] } : { state: states[0] };
    if (old) delete args.list;
    if (day) args.day = day;
    try {
      const c = care();
      if (except.length) args.all_except = except.map((n) => find(c, n).name);
      if (names.length) args.list = names.flatMap((n) => { const r = find(c, n), own = [...parts].filter((p) => slotsOf(r).includes(p)); if (parts.size && !own.length) fail(); return parts.size ? own.map((time) => ({ name: r.name, time })) : [{ name: r.name }]; });
      else if (parts.size) args.times = IDS.filter((p) => parts.has(p));
    } catch { return null; }
    const calls = [{ name: 'mark_rituals', args }], [out] = C.tryOut(calls);
    return out.ok ? { reply: '', calls } : { reply: out.line + '.' };
  });

  C.addView('care', () => {
    const c = care(), day = careDay();
    return {
      today: day, note: 'Daily counts a day until 4 am.',
      rituals: c.routines.slice(0, 50).map((r) => ({
        id: r.id, name: r.name, category: r.category, paused: r.paused || undefined, repeats: r.schedule?.type ? scheduleText({ days: [], ...r.schedule }) : undefined,
        checklist: r.checklist?.length ? r.checklist : undefined, dueToday: scheduled(r, day),
        slots: slotsOf(r).map((t, i) => ({ time: t || 'any time', state: markOf(c, day, r, i)?.s || 'open', started: started(c, t) })),
      })),
    };
  });

  // ---------- Ritual notices ----------

  C.spot(() => {
    const c = care(), today = careDay(), out = [], short = (r) => String(r.name).split(/\s+/).slice(0, 3).join(' ');
    // A tick counts towards an hour only when it was made on the day it belongs to.
    const hourPart = (day, e) => {
      if (e?.s !== 'done' || !e.at) return null;
      const d = new Date(e.at), m = d.getHours() * 60 + d.getMinutes(), own = new Date(e.at - 4 * 3600000);
      return ymd(own) === day ? partOf(m) : null;
    };
    const all = [], mine = {};
    for (let n = 0; n <= 21; n++) {
      const day = plus(today, -n);
      for (const [k, e] of Object.entries(c.log[day] || {})) {
        const p = hourPart(day, e);
        if (p) { all.push(p); (mine[k.split('|')[0]] ||= []).push(p); }
      }
    }
    for (const r of c.routines) {
      if (r.paused) continue;
      const times = timesOf(r);
      times.forEach((part, i) => {
        let due = 0, missed = 0;
        for (let n = 1; n <= 21; n++) {
          const day = plus(today, -n), e = markOf(c, day, r, i);
          if (!scheduled(r, day) || e?.s === 'skip') continue;
          due++; if (e?.s !== 'done') missed++;
        }
        if (missed < 4 || missed * 2 < due) return;
        const ticks = (mine[r.id] || []).length >= 3 ? mine[r.id] : all, count = (p) => ticks.filter((x) => x === p).length;
        const better = IDS.filter((p) => !times.includes(p) && count(p) >= 3 && count(p) > count(part)).sort((a, b) => count(b) - count(a))[0];
        if (better) out.push({ id: 'care-move-' + r.id + '-' + part + '-' + better, app: 'care', weight: 4, text: short(r) + ': try ' + partName(better) + ' instead', ask: 'I often miss "' + r.name + '" in the ' + partName(part) + '. Move that time to ' + partName(better) + '.' });
      });
      const s = r.schedule || {};
      const weekly = s.type === 'every' ? s.every >= 7 : (s.days || []).length === 1;
      if (!weekly) continue;
      // The last due day before today, looking back one cycle.
      for (let n = 1; n < (s.type === 'every' ? s.every : 7); n++) {
        const day = plus(today, -n);
        if (scheduled(r, today)) break;
        if (!scheduled(r, day)) continue;
        if (!times.length ? !markOf(c, day, r, 0)?.s : times.some((_, i) => !markOf(c, day, r, i)?.s)) {
          out.push({ id: 'care-late-' + r.id + '-' + day, app: 'care', weight: 3, text: short(r) + ' is ' + n + (n > 1 ? ' days' : ' day') + ' late', ask: 'I have now done "' + r.name + '", which was due on ' + day + '. Mark it done for that day.' });
        }
        break;
      }
    }
    return out;
  });

  // ---------- Habit and sleep, all on this device ----------

  const HABIT = { habit: { key: 'zen_garden_data', name: 'Your habit' }, sleep: { key: 'zen_sleep_data', name: 'Sleep' } };
  const habitData = (h) => {
    const d = { days: {}, skipped: {}, journal: {}, startDate: ymd(), ...C.read(HABIT[h].key, {}) };
    d.days = d.days || {}; d.skipped = d.skipped || {};
    return d;
  };
  const limitOf = (d) => d.limit >= 4 && d.limit <= 12 ? d.limit : 7;

  const logDays = (h, a) => {
    const d = habitData(h), today = ymd(), days = [...new Set((a.days || []).map((x) => x?.date).filter(Boolean))].sort();
    if (!days.length) fail('Pick a day');
    if (days.some((x) => !isDay(x))) fail('Dates are YYYY-MM-DD');
    if (days.some((x) => x > today)) fail('That day has not come yet');
    let state = a.state, why = '';
    if (h === 'sleep' && a.hours !== undefined && state !== 'clear') {
      if (!(a.hours > 0 && a.hours <= 24)) fail('Hours slept run from 0 to 24');
      const hours = Math.round(a.hours * 100) / 100, limit = limitOf(d);
      state = hours <= limit ? 'done' : 'skip';
      why = hours + ' h, ' + (state === 'done' ? 'within' : 'over') + ' your ' + limit + ' h limit, ';
    }
    if (!['done', 'skip', 'clear'].includes(state)) fail(h === 'sleep' ? 'Say how long you slept' : 'Say done or skipped');
    for (const day of days) {
      delete d.days[day]; delete d.skipped[day];
      if (state === 'done') d.days[day] = true; else if (state === 'skip') d.skipped[day] = true;
    }
    C.write(HABIT[h].key, d);
    const word = h === 'sleep' ? { done: 'Slept within limit', skip: 'Overslept', clear: 'Cleared' }[state] : { done: 'Done', skip: 'Skipped', clear: 'Cleared' }[state];
    return HABIT[h].name + ': ' + (why || word + ' ') + list(days.map((x) => nice(x, today)));
  };
  const dayRows = { type: 'array', items: { type: 'object', properties: { date: str('YYYY-MM-DD') } }, label: 'Days' };
  const state = { type: 'string', enum: ['done', 'skip', 'clear'], label: 'Mark' };
  unlisted('log_habit_days', { args: { state, days: dayRows }, need: ['days'], run: (a) => logDays('habit', a) });
  unlisted('log_sleep_days', { args: { hours: { type: 'number', label: 'Hours slept' }, state, days: dayRows }, need: ['days'], run: (a) => logDays('sleep', a) });

  const NAMES = 'sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?';
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  // The hours in "slept 6 hours" or "slept 1 to 8", and the text without them.
  const readSleep = (s) => {
    const clock = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?';
    const span = s.match(new RegExp('(?:from\\s+)?\\b' + clock + '\\s*(?:to|till|until|-|–)\\s*' + clock + '\\b(?!\\s*(?:st|nd|rd|th|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))'));
    if (span) {
      const [all, h1, m1, x1, h2, m2, x2] = span;
      const min = (h, m, x) => (x ? (+h % 12) + (x === 'pm' ? 12 : 0) : +h) * 60 + (+m || 0);
      // Without am or pm, two small numbers are read on a 12-hour clock.
      const round = !x1 && !x2 && +h1 <= 12 && +h2 <= 12 ? 720 : 1440;
      if (+h1 < 24 && +h2 < 24) return { hours: (((min(h2, m2, x2) - min(h1, m1, x1)) % round + round) % round || round) / 60, rest: s.replace(all, ' ') };
    }
    const n = s.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:(and a half)\s*)?(?:h|hr|hrs|hours?)(?![a-z])(?:\s*(\d{1,2})\s*(?:m|mins?|minutes?)?\b)?(\s+and a half)?/)
      || s.match(/\bslept\s+(?:for\s+|only\s+|about\s+)*(\d{1,2}(?:\.\d+)?)()()()\b(?!\s*(?:days?|st|nd|rd|th|am|pm|[a-z]{3}))/);
    if (n) return { hours: +n[1] + (n[2] || n[4] ? 0.5 : 0) + (+n[3] || 0) / 60, rest: s.replace(n[0], ' ') };
    return { rest: s };
  };

  // Every day the words point at, newest rules first so one phrase is read once.
  const readDays = (s) => {
    const today = ymd(), out = [], take = (re, f) => { s = s.replace(re, (...m) => { f(...m); return ' '; }); };
    const weekday = (name, end) => plus(end, -((at(end).getDay() - WEEK.findIndex((d) => name.startsWith(d.toLowerCase())) + 7) % 7));
    const dated = (n, month) => {
      const d = at(today);
      let y = d.getFullYear(), m = month ?? d.getMonth();
      if (month === undefined ? n > d.getDate() : month > d.getMonth() || (month === d.getMonth() && n > d.getDate())) { if (month === undefined) m--; else y--; }
      const x = new Date(y, m, n, 12);
      if (x.getDate() === n) out.push(ymd(x));
    };
    const range = (a, b) => { for (let d = a, i = 0; d <= b && i < 31; d = plus(d, 1), i++) out.push(d); };
    take(/day before yesterday/g, () => out.push(plus(today, -2)));
    take(/\byesterday\b/g, () => out.push(plus(today, -1)));
    take(/\btoday\b|\btonight\b/g, () => out.push(today));
    take(/\b(?:last|past) (\d{1,2}) days\b/g, (_, n) => range(plus(today, 1 - Math.min(31, +n)), today));
    take(/\b(\d{1,3}) days? ago\b/g, (_, n) => out.push(plus(today, -n)));
    take(new RegExp('\\b(' + NAMES + ')\\s*(?:to|till|until|-|–)\\s*(' + NAMES + ')\\b', 'g'), (_, a, b) => { const end = weekday(b, today); range(weekday(a, end), end); });
    take(new RegExp('\\b(' + NAMES + ')\\b', 'g'), (_, a) => out.push(weekday(a, today)));
    const mon = '(' + MONTHS.join('|') + ')[a-z]*';
    take(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+' + mon, 'g'), (_, n, m) => dated(+n, MONTHS.indexOf(m)));
    take(new RegExp('\\b' + mon + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b', 'g'), (_, m, n) => dated(+n, MONTHS.indexOf(m)));
    take(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, (_, n) => dated(+n));
    return out;
  };

  const readState = (s) => {
    const bad = '(?:skip|skipped|miss|missed|slip|slipped|fail|failed|relapse|relapsed|oversleep|overslept|break|broke)';
    if (/\b(clear|unmark|remove|reset)\b/.test(s)) return 'clear';
    if (new RegExp('\\b(?:did ?n[o\'’]?t|did not|never|no|not)\\s+' + bad).test(s)) return 'done';
    if (new RegExp('\\b' + bad + '\\b').test(s) || /\bnot done\b|\bdidn['’]?t\b|\bdid not\b|\bcouldn['’]?t\b/.test(s)) return 'skip';
    if (/\b(done|did|yes|followed|kept|managed|tended)\b/.test(s)) return 'done';
    return null;
  };

  const counts = (h, weekdayOnly) => {
    const d = habitData(h), today = ymd();
    let done = 0, skip = 0, streak = 0, open = true;
    for (let n = 0; n < (weekdayOnly === undefined ? 30 : 56); n++) {
      const day = plus(today, -n);
      if (weekdayOnly !== undefined && at(day).getDay() !== weekdayOnly) continue;
      if (d.days[day]) done++; else if (d.skipped[day]) skip++;
    }
    for (let n = 0; open && n < 800; n++) { const day = plus(today, -n); if (d.days[day]) streak++; else if (n) open = false; }
    return { done, skip, streak };
  };

  const HELP = 'Try “done”, “skipped yesterday”, “done Monday and Tuesday” or “slept 1 to 8”.';
  const read = (said) => {
    const s = String(said).toLowerCase().replace(/last night/g, 'today').replace(/\s+/g, ' ').trim();
    const tab = typeof activeHabit === 'string' && activeHabit === 'sleep' ? 'sleep' : 'habit';
    if (/\?|^(how|what|when|which|show)\b/.test(s)) {
      const h = /sle(e)?p/.test(s) ? 'sleep' : tab, day = s.match(new RegExp('\\b(' + NAMES + ')s?\\b'));
      if (day) {
        const i = WEEK.findIndex((d) => day[1].startsWith(d.toLowerCase())), n = counts(h, i);
        return { reply: HABIT[h].name + ', last 8 weeks, ' + at(plus(ymd(), i - at(ymd()).getDay())).toLocaleDateString('en-GB', { weekday: 'long' }) + 's: ' + n.done + ' done, ' + n.skip + ' skipped.' };
      }
      const n = counts(h);
      return { reply: HABIT[h].name + ', last 30 days: ' + n.done + ' done, ' + n.skip + ' skipped. Current run: ' + n.streak + '.' };
    }
    if (/\btomorrow\b/.test(s)) return { reply: 'That day has not come yet.' };
    if (/\b(week|month)\b/.test(s)) return { reply: 'Name the days, such as “done Monday to Friday” or “done last 5 days”.' };

    const entries = [];
    let habit = null, waiting = [], slept = false;
    for (const bit of s.split(/[;,]|\.(?!\d)|\bbut\b|\bthen\b|\band\b(?=\s+(?:i\s+)?(?:done|did|skip|miss|slip|fail|overslept|slept|not\b|clear))/)) {
      if (!bit.trim()) continue;
      const sleep = readSleep(bit), days = readDays(sleep.rest), mark = readState(sleep.rest);
      const named = sleep.hours !== undefined || /sle(e)?p/.test(bit) ? 'sleep' : /\bhabit\b|\bgarden\b/.test(bit) ? 'habit' : null;
      if (mark === null && sleep.hours === undefined) {
        if (entries.length) entries[entries.length - 1].days.push(...days); else waiting.push(...days);
        if (named) habit = named;
        continue;
      }
      // A bare "done" after hours of sleep is about the other habit.
      habit = named || (slept ? 'habit' : habit) || tab;
      slept = sleep.hours !== undefined;
      entries.push({ habit, state: mark, hours: sleep.hours, days: [...waiting, ...days] });
      waiting = [];
    }
    if (!entries.length) return { reply: HELP };
    return {
      calls: entries.map((e) => {
        const days = [...new Set(e.days.length ? e.days : [ymd()])].sort().map((date) => ({ date }));
        const args = e.habit === 'sleep' && e.hours !== undefined && e.state !== 'clear' ? { hours: Math.round(e.hours * 100) / 100, days } : { state: e.state, days };
        return { name: e.habit === 'sleep' ? 'log_sleep_days' : 'log_habit_days', args };
      }),
    };
  };

  // Habit notices exist only on Daily's Progress view, so no other page or request can carry them.
  const onHabits = () => !!document.getElementById('dpHost');
  C.spot(() => {
    if (!onHabits()) return [];
    const now = at(ymd()).getDay();
    for (const h of ['habit', 'sleep']) for (const i of [now, (now + 1) % 7]) {
      const n = counts(h, i);
      if (n.skip < 3 || n.skip < n.done) continue;
      const day = at(plus(ymd(), (i - now + 7) % 7)).toLocaleDateString('en-GB', { weekday: 'long' });
      return [{ id: 'habits-' + h + '-' + i, app: 'habits', weight: 2, text: day + 's need extra care', ask: 'Show my ' + day + ' pattern' + (h === 'sleep' ? ' for sleep' : '') }];
    }
    return [];
  });

  // ---------- Bars ----------

  window.RavelAgent?.ready.then(() => {
    const place = (node) => { node.style.cssText = 'display:block;margin:0 0 18px'; return node; };
    const view = document.getElementById('view');
    if (/rituals-tracker/.test(location.pathname) && view) {
      view.before(place(window.RavelAgent.bar({
        label: 'Tell Ravel about your routines', placeholder: 'Add or tick rituals', views: ['care'], app: 'care',
        tools: ['add_rituals', 'mark_rituals', 'change_ritual', 'delete_ritual'],
        tips: ['Did everything except sunscreen', 'Face wash morning and night', 'Bedsheets every 2 weeks'],
      })));
    }
    if (/rituals-tracker/.test(location.pathname) && view) {
      // The page redraws the view, so the one bar goes back under the habit each time.
      // It is built on the first visit to Progress, when the habit's notices can show.
      let bar;
      const put = () => {
        const at = view.querySelector('#dpHost');
        if (!at) return;
        bar ||= place(window.RavelAgent.bar({ label: 'Log your habits', placeholder: 'Slept 1 to 8, done yesterday', app: 'habits', tips: ['Slept 1 to 8', 'Done yesterday', 'Done Monday and Tuesday'], local: read }));
        if (at.nextElementSibling !== bar) at.after(bar);
      };
      new MutationObserver(put).observe(view, { childList: true });
      put();
    }
  });
})();
