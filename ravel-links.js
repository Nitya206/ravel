/**
 * ravel-links.js · Ravel, one quiet fact from another app.
 * It reads saved data and writes only when the person dismisses a line or uses the switch.
 */
window.RavelLinks = window.RavelLinks || (() => {
    const KEY = 'ravel_links_v1', SOON = 240, DAY_START = 240;
    const list = v => Array.isArray(v) ? v.filter(x => x != null) : [], num = v => parseFloat(v) || 0;
    const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } };
    const two = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const mins = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? +m[1] * 60 + +m[2] : null; };
    const at = m => (Math.floor(m / 60) % 12 || 12) + ':' + two(m % 60);
    const span = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : '');
    const APPS = {
        study: { hide: 'study', file: 'Study-Schedule-Pro.html', dot: '#8fb4ff', name: 'Study' },
        breaks: { hide: 'proc', file: 'Procrastination-Hub.html', dot: '#f5c46b', name: 'Breaks' },
        care: { hide: 'rituals', file: 'rituals-tracker.html', dot: '#a8c0a3', name: 'Daily' },
        money: { hide: 'shopping', file: 'Shopping-List.html', dot: '#7fd1c1', name: 'Money' }
    };
    const shown = a => !list(read('hub_apps_v1').hidden).includes(APPS[a].hide);
    const link = (kind, facts, from, text, label, why, hash = '') =>
        ({ id: kind + ':' + facts, from, text, why, action: { label, href: APPS[from].file + hash } });

    // ---------- Facts ----------

    const clockNow = () => { const d = new Date(); return { d, date: ymd(d), m: d.getHours() * 60 + d.getMinutes() }; };
    const blocks = date => { try { return window.ClassDay ? ClassDay.on(date) : []; } catch (_) { return []; } };
    const fixed = date => blocks(date).filter(x => x.kind === 'class' || x.kind === 'exam');
    const todos = () => list(read('todosState_v4').todos);
    const dueTimed = (date, m) => todos().filter(t => !t.completed && t.dueDate === date && mins(t.dueTime) > m)
        .map(t => ({ start: mins(t.dueTime), name: String(t.task || 'Task'), kind: 'task' }));

    // Care's day starts at 4 am, so a time after midnight counts on the day before.
    function care() {
        const n = clockNow(), R = read('rituals_v1');
        const day = n.m < DAY_START ? plus(n.d, -1) : n.d, date = ymd(day), m = n.m < DAY_START ? n.m + 1440 : n.m;
        const noon = s => new Date(s + 'T12:00:00'), log = (R.log || {})[date] || {};
        const due = r => {
            if (r.paused || (r.created && date < r.created)) return false;
            const s = r.schedule || {};
            if (s.type !== 'every') return list(s.days).includes(day.getDay());
            const k = Math.round((noon(date) - noon(s.start || r.created || date)) / 864e5);
            return k >= 0 && k % Math.max(1, s.every || 1) === 0;
        };
        const slots = list(R.routines).filter(due).flatMap(r => (list(r.times).length ? r.times : [null]).map((id, i) => {
            const e = log[r.id + '|' + i] || {}, w = id && window.DayParts ? DayParts.get(id) : null;
            return { name: String(r.name || 'Routine'), from: w?.from, to: w?.to, done: e.s, at: num(e.at), key: r.id + '|' + i };
        }));
        return { date, m, slots };
    }

    // The same order of budgets as the Breaks lock, read without saving.
    function breakLeft() {
        if (!window.ZenRules) return null;
        const n = clockNow(), g = ZenRules.gate(), saved = read('phub_lock_v1'), L = saved.date === n.date ? saved : {};
        // ZenRules saves a start date on first use, so ask for changes only once it has one.
        const adj = read('zen_rules_v1').since ? ZenRules.adjustments() : { freeDelta: 0, nextDelta: 0 };
        const stats = read('todosState_v4').todayStats || {};
        const studied = !stats.date || stats.date === n.d.toDateString() ? num(stats.studied) : 0;
        const settings = read('settings_v4'), goal = (num(settings.dailyGoalByDay?.[n.d.getDay()]) || num(settings.dailyGoal) || 8) * 3600;
        const used = list(L.procMinUsed).slice(), cap = i => Math.max(0, g.brk + (i ? 0 : adj.nextDelta));
        const cycles = Math.floor(studied / (g.study * 3600));
        let choice = L.s1Choice;
        if (cycles > num(L.cyclesDone)) {
            const fresh = cycles - num(L.cyclesDone);
            for (let i = 0; i < fresh; i++) used.push(0);
            if (!num(L.cyclesDone) && !L.bonusUnlockGranted && !choice) choice = cap(0) > 0 ? 'pending' : 'take';
        }
        const free = Math.max(0, g.free + adj.freeDelta - num(L.freeHourMinsUsed));
        let earned = 0;
        if (L.bonusUnlockGranted || (studied >= g.bonus * 3600 && num(used[0]) <= 5)) earned = g.bonusBrk - num(L.bonusMinsUsed);
        if (earned <= 0 && (L.goalUnlockGranted || studied >= goal)) earned = g.brk - num(L.goalMinsUsed);
        // A first break that waits for a choice is earned, but it is not open yet.
        let waiting = 0;
        for (let i = 0; earned <= 0 && i < used.length; i++) {
            const left = cap(i) - num(used[i]);
            if (!i && (choice === 'pending' || choice === 'defer')) { if (choice === 'pending') waiting = left; continue; }
            if (left > 0) earned = left;
        }
        earned = Math.max(0, earned);
        return { open: free || earned, earned: earned || waiting };
    }

    // ---------- Next in the whole day ----------

    function now(skip) {
        const n = clockNow(), c = care(), out = [];
        const add = (app, start, end, text, hash) => {
            if (app !== skip && shown(app) && start - (app === 'care' ? c.m : n.m) <= SOON) out.push({ app, at: start, wait: start - (app === 'care' ? c.m : n.m), text, href: APPS[app].file + hash });
        };
        fixed(n.date).filter(x => x.start > n.m).forEach(x => add('study', x.start, x.end, x.name + ' at ' + at(x.start), '#today'));
        dueTimed(n.date, n.m).forEach(x => add('study', x.start, x.start, x.name + ' due at ' + at(x.start), '#tasks'));
        c.slots.filter(s => !s.done && s.to > c.m).forEach(s => add('care', Math.max(s.from, c.m), s.to, s.name + (s.from > c.m ? ' from ' + at(s.from) : ' until ' + at(s.to)), ''));
        return out.sort((a, b) => a.wait - b.wait)[0] || null;
    }

    // Only the app finished last offers what comes next, so the line shows in one place.
    function finished() {
        const n = clockNow(), c = care(), due = todos().filter(t => t.dueDate && t.dueDate <= n.date);
        const stamps = todos().filter(t => t.completed && t.completedAt && ymd(new Date(t.completedAt)) === n.date).map(t => +new Date(t.completedAt));
        const study = due.every(t => t.completed) && stamps.length ? Math.max(...stamps) : 0;
        const daily = c.slots.every(s => s.done) ? Math.max(0, ...c.slots.filter(s => s.done === 'done').map(s => s.at)) : 0;
        return study || daily ? (study > daily ? 'study' : 'care') : null;
    }
    function next(app) {
        if (finished() !== app) return null;
        const x = now(app);
        return x && link('next', x.app + x.text, x.app, 'Next: ' + x.text + '.', 'Open ' + APPS[x.app].name, 'Everything here is done for today.', x.href.slice(APPS[x.app].file.length));
    }

    // ---------- Links, best first ----------

    const KINDS = {
        breaks: [
            () => {
                const n = clockNow(), late = n.m < DAY_START, day = late ? n.d : plus(n.d, 1), date = ymd(day);
                const x = shown('study') && blocks(date).find(b => b.kind === 'exam' && (!late || b.start > n.m));
                return x && link('exam', date + x.name + x.start, 'study', x.name + (late ? ' is today at ' : ' is tomorrow at ') + at(x.start) + '.', 'Open Study', 'From your exams in Study.', '#today');
            },
            () => {
                if (!shown('study')) return null;
                const n = clockNow(), day = fixed(n.date);
                if (day.some(x => x.start <= n.m && n.m < x.end)) return null;
                const x = [...day, ...dueTimed(n.date, n.m)].filter(y => y.start > n.m).sort((a, b) => a.start - b.start)[0];
                const gap = x ? x.start - n.m : 0, left = x && gap <= SOON && gap >= 5 ? breakLeft() : null;
                return left && gap < left.open ? link('gap', n.date + x.name + x.start, 'study',
                    span(gap) + ' free before ' + x.name + (x.kind === 'task' ? ' is due at ' : ' at ') + at(x.start) + '.', 'Open Study', 'Your break is longer than the time you have.', '#today') : null;
            }
        ],
        study: [
            () => {
                const left = shown('breaks') ? breakLeft() : null;
                return left?.earned ? link('earned', clockNow().date + ':' + left.earned, 'breaks', 'You’ve earned a ' + span(left.earned) + ' break.', 'Open Breaks', 'From your study time today.') : null;
            },
            () => {
                const c = care(), s = shown('care') && c.slots.filter(x => !x.done && x.from <= c.m && x.to > c.m && x.to - c.m <= 60).sort((a, b) => a.to - b.to)[0];
                return s ? link('closing', c.date + s.key, 'care', s.name + ' fits until ' + at(s.to) + '.', 'Open Daily', 'Its time of day ends within the hour.') : null;
            },
            () => next('study')
        ],
        care: [
            () => {
                if (!shown('study')) return null;
                const c = care(), busy = blocks(c.date), clash = busy.filter(x => x.kind === 'class' || x.kind === 'exam');
                for (const s of c.slots.filter(x => !x.done && x.to > c.m).sort((a, b) => a.from - b.from)) {
                    const from = Math.max(s.from, c.m), x = clash.find(y => y.start < from + 15 && y.end > from);
                    if (!x || x.start - c.m > SOON) continue;
                    let free = from;
                    busy.forEach(y => { if (y.start < free + 15 && y.end > free) free = y.end; });
                    if (free + 15 <= s.to) return link('clash', c.date + s.key + free, 'study',
                        x.name + ' till ' + at(x.end) + '. ' + s.name + ' fits at ' + at(free) + '.', 'Open Study', 'From your timetable in Study.', '#today');
                }
                return null;
            },
            () => next('care')
        ],
        money: [
            () => {
                const B = window.BudgetCore, b = read('budget_v1');
                if (!B || !shown('breaks')) return null;
                const n = clockNow(), lib = list((() => { try { return JSON.parse(localStorage.getItem('phub_library')); } catch (_) { return []; } })());
                const plain = v => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
                for (const [day, word] of [[n.d, 'today'], [plus(n.d, 1), 'tomorrow']]) {
                    const date = ymd(day), ym = date.slice(0, 7);
                    for (const sub of list(b.subs)) {
                        if (!plain(sub.name) || !B.subLive(sub, ym) || B.subSkipped(sub, ym) || B.subDue(sub, ym) !== date) continue;
                        const item = lib.find(i => plain(i.title) === plain(sub.name) && (i.status === 'watching' || i.status === 'upcoming'));
                        if (item) return link('bill', sub.id + date, 'breaks', sub.name + ' renews ' + word + '. It’s on your ' + (item.status === 'watching' ? 'Watching' : 'Up next') + ' list.', 'Open Breaks', 'The names match in Money and Breaks.');
                    }
                }
                return null;
            }
        ]
    };

    // ---------- Choosing, dismissing, the switch ----------

    const ALIAS = { proc: 'breaks', daily: 'care', rituals: 'care', shopping: 'money' };
    const save = s => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, ...s })); } catch (_) {} };
    const kindOf = id => String(id).split(':')[0];
    const muted = (s, kind) => { const k = s.kinds?.[kind]; return !!k && (k.n >= 2 || k.until > clockNow().date); };
    let last = {};

    function forApp(name) {
        const app = ALIAS[name] || name, s = read(KEY);
        if (s.off || !KINDS[app] || !shown(app)) return null;
        for (const make of KINDS[app]) {
            let x = null;
            try { x = make(); } catch (_) {}
            if (x && !muted(s, kindOf(x.id))) return (last[x.id] = x);
        }
        return null;
    }
    function act(id) { const x = last[id]; if (x) x.action.run ? x.action.run() : location.assign(x.action.href); }
    function dismiss(id) {
        const s = read(KEY), kind = kindOf(id), n = num(s.kinds?.[kind]?.n) + 1;
        save({ ...s, kinds: { ...s.kinds, [kind]: { n, until: ymd(plus(new Date(), 14)) } } });
        redraw();
    }
    // Turning links back on also brings back every dismissed kind.
    function off(yes) {
        if (yes === undefined) return !!read(KEY).off;
        save(yes ? { ...read(KEY), off: true } : { off: false, kinds: {} });
        redraw();
        return !!yes;
    }

    // ---------- The line ----------

    let lines = [], wired = false;

    // A page that re-renders its container mounts again, and old lines drop off here.
    const redraw = () => { lines = lines.filter(f => f.el.isConnected); lines.forEach(f => f()); };
    function wire() {
        if (wired) return;
        wired = true;

        // Deferred scripts and late data are in place by the load event.
        ['load', 'storage', 'focus', 'trackers-sync'].forEach(e => addEventListener(e, redraw));
        setInterval(() => { if (!document.hidden) redraw(); }, 60000);
    }
    function mount(el, app) {
        if (!el || el.dataset.ravelLink) return;
        el.dataset.ravelLink = app;
        if (!document.getElementById('ravel-link-style')) {
            const css = document.createElement('style'); css.id = 'ravel-link-style';
            css.textContent = '[data-ravel-link]:not(:empty){min-height:44px;margin:0 0 14px}.rl{display:flex;align-items:center;gap:10px;min-height:44px;font:14px/1.35 system-ui,sans-serif}.rl i{flex:none;width:8px;height:8px;border-radius:50%}.rl span{flex:1;min-width:0}.rl a,.rl button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;color:inherit;background:none;border:0;font:inherit;text-decoration:none;cursor:pointer;white-space:nowrap}.rl a{opacity:.8}.rl button{opacity:.6}';
            document.head.append(css);
        }
        let sig = '';
        const draw = () => {
            const x = forApp(app), now = JSON.stringify(x);
            if (now === sig) return;
            sig = now;
            if (!x) return el.replaceChildren();
            const make = (tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
            const row = make('div'), dot = make('i'), go = make('a', x.action.label), shut = make('button', '✕');
            row.className = 'rl'; row.title = x.why; dot.style.background = APPS[x.from].dot; go.href = x.action.href;
            shut.type = 'button'; shut.setAttribute('aria-label', 'Hide this kind of line'); shut.onclick = () => dismiss(x.id);
            row.append(dot, make('span', x.text), go, shut); el.replaceChildren(row);
        };
        draw.el = el; lines.push(draw); wire(); draw();
    }
    return { now: () => now(), forApp, act, dismiss, off, mount };
})();
