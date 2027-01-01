/**
 * class-day.js · Ravel, the classes, blocks and timed exams of one date
 * Study's own planner is the full version. The dashboard and the notifications read the same saved timetable from here.
 */
window.ClassDay = window.ClassDay || (() => {
    const list = v => Array.isArray(v) ? v : [], num = v => parseFloat(v) || 0;
    const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };
    const noon = s => new Date(s + 'T12:00:00');
    const mins = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
    const clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    function on(date) {
        const [A, P, T, dates] = ['attendanceState_v1', 'scheduleState_v4', 'study_term_v1', 'study_schedule_dates_v1'].map(read);
        const own = noon(date).getDay(), term = list(T.terms).find(x => x.id === T.current), D = dates.days?.[date] || {};
        const changes = list(term?.overrides).filter(o => o.date === date), wd = changes.find(o => o.follows != null)?.follows ?? own;
        const free = !!term && (list(term.holidays).some(h => date >= h.start && date <= h.end) || date < term.start || date > term.end);
        const runs = id => !free || changes.some(o => o.runs && o.blockId === id), kind = b => b.kind || b.type;
        const code = id => String(list(A.subjects).find(c => c.id === id && !c.archived)?.name || '').split(':')[0].trim();
        const hour = x => ({ start: mins(x.time), end: mins(x.time) + 60, kind: 'class', name: code(x.id), room: x.room || '' });
        const rows = list(A.timetable?.[wd]).map((e, i) => ({ ...(e && typeof e === 'object' ? e : { id: e }), slot: e?.slot ?? i })).filter(x => code(x.id));
        const old = !A.useSchedule?.[wd] && rows.length > 0, week = w => list(P.slotsByDay?.[DAYS[w]]).map((b, i) => ({ b, key: DAYS[w] + '-' + i }));
        const weekly = [...week(own).filter(x => kind(x.b) !== 'class'), ...(old ? [] : week(wd).filter(x => kind(x.b) === 'class' && runs(x.b.id)))]
            .filter(x => (!x.b.since || x.b.since <= date) && !P.skippedSlots?.[x.key]);
        const blocks = [...weekly, ...list(D.blocks).map(b => ({ b }))].filter(x => !D.skips?.[x.b.id] && kind(x.b) !== 'marker').map(({ b, key }) => {
            const moved = D.shifts?.[b.id]?.time, [from, to] = String(moved || b.time || '').split('-').map(mins), by = moved || !key ? 0 : num(P.adjustments?.[key]);
            return { start: from == null || to == null ? null : from + by, end: to + by + (to <= from ? 1440 : 0), kind: kind(b), name: String(b.title || b.activity || kind(b) || 'Block'), room: b.room || '' };
        });
        const papers = list(read('exams_v1')).filter(x => x && x.date === date && !x.archived)
            .map(x => ({ start: mins(x.time), end: mins(x.time) + (num(x.durationMin) || (/ete|end/i.test(x.kind || x.name || '') ? 180 : 90)), kind: 'exam', name: [x.subject, x.name].filter(Boolean).join(' ') || 'Exam', room: x.room || '' }));
        const all = [...papers, ...(old ? rows.filter(x => runs('old-' + wd + '-' + x.slot)).map(hour) : []), ...list(A.makeups?.[date]).filter(x => code(x.id)).map(hour), ...blocks]
            .filter(x => x.start != null).sort((a, b) => a.start - b.start || a.end - b.end);

        // Hours of one class that follow each other are one entry.
        return all.reduce((out, x) => { const last = out[out.length - 1]; if (last && last.name === x.name && last.room === x.room && last.kind === x.kind && last.end === x.start) last.end = x.end; else out.push({ ...x }); return out; }, []);
    }
    return { on, clock };
})();

// Fetches the AI's files along with the page on a device that has the AI, so its button and boxes come up with the page.
(function () {
  try {
    if (!(JSON.parse(localStorage.getItem('__sync_agent_on')) || {}).on || !(localStorage.getItem('__sync_cred_v1') || localStorage.getItem('__sync_google_v1'))) return;
    var v = (document.currentScript.src.split('?')[1] || '');
    ['app', 'study', 'marks', 'breaks', 'care', 'money', 'notify'].forEach(function (name) {
      var l = document.createElement('link');
      l.rel = 'preload'; l.as = 'script'; l.href = 'agent-' + name + '.js' + (v ? '?' + v : '');
      document.head.appendChild(l);
    });
  } catch (_) {}
})();
