/**
 * night-cards.js · Ravel, a few yes or no cards in the evening
 * Home shows one quiet row from 20:00 to 04:00. Every answer is written the way the owning app writes it.
 */
window.NightCards = window.NightCards || (() => {
    const KEY = 'ravel_night_v1', ATT = 'attendanceState_v1', ZEN = 'zen_garden_data', CARE = 'rituals_v1', MONEY = 'budget_v1';
    const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const list = v => Array.isArray(v) ? v : [], num = v => Number.isFinite(+v) ? +v : 0;
    const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };
    const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const noon = s => new Date(s + 'T12:00:00'), plus = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return ymd(d); };
    const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const mins = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
    const clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const flat = v => String(v ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();

    // Until 04:00 the evening still belongs to the day before.
    const moment = () => {
        const now = new Date(), h = now.getHours(), late = h < 4, today = ymd(now);
        return { open: late || h >= 20, late, day: late ? plus(today, -1) : today, at: h * 60 + now.getMinutes() + (late ? 1440 : 0) };
    };
    const state = day => { const s = read(KEY); return s.day === day ? { v: 1, day, answered: list(s.answered), later: !!s.later } : { v: 1, day, answered: [], later: false }; };
    const hidden = id => list(read('hub_apps_v1').hidden).includes(id);

    /* ── Classes, paired with their marks by the rules in Attendance ── */

    const codeOf = c => String(c?.name || '').split(':')[0].trim();
    function classes(date) {
        const A = read(ATT), P = read('scheduleState_v4'), T = read('study_term_v1'), dated = read('study_schedule_dates_v1').days?.[date] || {};
        const all = list(A.subjects), course = id => all.find(c => String(c.id) === String(id)), subjects = list(read('study_subjects_v1'));
        const subject = text => { const k = flat(text); return !k ? null : subjects.find(s => flat(s.code) === k) || subjects.find(s => flat(s.name) === k || list(s.aliases).some(x => flat(x) === k)); };
        const own = noon(date).getDay(), term = list(T.terms).find(x => x.id === T.current), changes = list(term?.overrides).filter(o => o.date === date);
        const wd = changes.find(o => o.follows != null)?.follows ?? own;
        const off = !!term && (list(term.holidays).some(h => date >= h.start && date <= h.end) || date < term.start || date > term.end);
        const runs = id => changes.some(o => o.runs && o.blockId === id);
        const linked = c => (c.scheduleLink || (A.scheduleLinkV ? '' : 'on')) === 'on';
        const oldRows = list(A.timetable?.[wd]).map((e, i) => { const x = e && typeof e === 'object' ? e : { id: e }; return { ...x, slot: x.slot ?? i, course: course(x.id) }; }).filter(x => x.course);
        const rows = [];
        const push = (c, blockId, slot, start, end, kind, how) => {
            const pref = A.blockPrefs?.[blockId] || {}, long = end != null && start != null && end - start >= 100;
            rows.push({ source: how, courseId: c.id, blockId, slot, start, time: start == null ? '' : clock(start), kind: kind || '', units: pref.units || (long ? Math.max(2, Math.round((end - start) / 60)) : 1) });
        };

        if (!A.useSchedule?.[wd] && oldRows.some(x => !x.course.archived)) {
            for (const x of oldRows) {
                const id = 'old-' + wd + '-' + x.slot;
                if (!x.course.archived && (!off || runs(id))) push(x.course, id, x.slot, mins(x.time), null, x.kind, 'old');
            }
        } else {
            // Weekly slots are numbered from Monday, the way Study numbers them.
            const slots = w => list(P.slotsByDay?.[DAYS[w]]);
            const before = [1, 2, 3, 4, 5, 6, 0].slice(0, (wd + 6) % 7).reduce((n, w) => n + slots(w).length, 0);
            const weekly = slots(wd).map((b, i) => ({ b: { slotNo: 10000 + before + i, ...b }, key: DAYS[wd] + '-' + i, weekly: true })).filter(x => !x.b.since || x.b.since <= date);
            for (const { b, key, weekly: repeats } of [...weekly, ...list(dated.blocks).map(b => ({ b }))]) {
                if ((b.kind || b.type) !== 'class') continue;
                const id = b.id || 'bk-' + date + '-' + b.time;
                if (dated.skips?.[id] || key && P.skippedSlots?.[key] || repeats && off && !runs(id)) continue;
                const moved = dated.shifts?.[id]?.time, [from, to] = String(moved || b.time || '').split('-').map(mins), by = moved || !key ? 0 : num(P.adjustments?.[key]);
                const activity = String(b.activity || ''), sid = b.subjectId || subject(activity)?.id, code = flat(activity.split(':')[0]);
                const fits = c => !!sid && (c.subjectId || subject(codeOf(c))?.id) === sid || !!code && flat(codeOf(c)) === code;
                const pref = A.blockPrefs?.[b.id || id];
                if (pref?.tracked === false) continue;
                const chosen = pref?.courseId != null && course(pref.courseId);
                const fit = chosen && !chosen.archived ? [chosen].filter(linked) : all.filter(c => !c.archived && fits(c) && linked(c));

                // A class that fits two courses needs the person to choose in Attendance.
                if (fit.length === 1) push(fit[0], id, b.slotNo, from == null ? null : from + by, to == null ? null : to + by, b.classType, 'schedule');
            }
        }
        for (const x of list(A.makeups?.[date])) {
            const c = course(x.id), start = mins(x.time);
            if (c && !c.archived) push(c, 'mk-' + x.slot, x.slot, start, start == null ? null : start + 60, x.kind, 'makeup');
        }
        rows.sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || (a.slot ?? 0) - (b.slot ?? 0));

        const free = new Set(list(A.dayLog?.[date]?.classes).filter(r => course(r.subjectId))), marked = new Set();
        const match = test => { for (const c of rows) if (!marked.has(c)) { const r = [...free].find(r => test(c, r)); if (r) { marked.add(c); free.delete(r); } } };
        const same = (c, r) => String(c.courseId) === String(r.subjectId), plain = (c, r) => same(c, r) && !(r.slot >= 100000) && c.source !== 'makeup';
        match((c, r) => r.blockId && r.blockId === c.blockId);
        match((c, r) => !r.blockId && r.slot != null && r.slot === c.slot && (c.source !== 'old' || same(c, r)));
        match((c, r) => plain(c, r) && !!r.time && r.time === c.time);
        match(plain);

        // Typed totals and portal syncs already hold the classes before them.
        const covered = c => {
            const made = +c.id > 1e12 && +c.id < Date.now() + 864e5 ? ymd(new Date(+c.id)) : '';
            const synced = list(A.syncs).filter(x => String(x.courseId) === String(c.id)).map(x => ymd(new Date(x.at))).sort().at(-1) || '';
            return date < made || date < synced || date < (A.unmarkedFrom || '');
        };
        return rows.filter(c => !marked.has(c) && !covered(course(c.courseId))).map(c => ({
            ...c, code: codeOf(course(c.courseId)) || 'class',
            leave: list(A.plans).find(p => date >= p.from && date <= p.to && (!p.blockIds?.length || p.blockIds.includes(c.blockId)) && !p.except?.includes(date + '~' + c.blockId))?.reason === 'Duty leave',
        }));
    }

    const settle = c => {
        if (c.currentPresent === undefined || c.currentTotal === undefined) { c.currentPresent = num(c.present); c.currentTotal = num(c.total); c.futureTotal = 0; }
        c.history ??= [];
        c.futureTotal = Math.max(0, num(c.futureTotal));
        c.present = c.currentPresent;
        c.total = c.currentTotal + c.futureTotal;
    };
    function mark(date, blocks, type) {
        const A = read(ATT), made = [], records = [];
        for (const x of blocks) {
            const c = list(A.subjects).find(c => String(c.id) === String(x.courseId));
            const facts = Object.fromEntries([['slot', x.slot], ['blockId', x.blockId], ['time', x.time], ['kind', x.kind]].filter(([, v]) => v != null && v !== ''));
            const pending = type === 'absent' && x.leave ? { dutyPending: true } : {};
            settle(c);
            for (let i = 0; i < x.units; i++) {
                const fut = c.futureTotal > 0 ? 1 : 0, id = uid('ah-');
                c.futureTotal -= fut;
                c.currentPresent += type === 'present' ? 1 : 0;
                c.currentTotal += 1;
                c.history.push({ id, date: new Date().toISOString(), type, viaTimetable: true, fut, day: date, ...facts, ...pending });
                made.push(id);
            }
            A.dayLog ??= {};
            const log = A.dayLog[date] ??= { at: Date.now(), classes: [] }, id = uid('dc-');
            log.classes.push({ id, subjectId: c.id, type, ...facts, ...pending });
            records.push(id);
            settle(c);
        }
        write(ATT, A);

        // Only the rows made here are taken back, and newer marks stay.
        return () => {
            const now = read(ATT);
            for (const c of list(now.subjects)) {
                const mine = list(c.history).filter(h => made.includes(h.id));
                if (!mine.length) continue;
                settle(c);
                for (const h of mine) {
                    c.currentPresent -= h.type === 'present' ? 1 : 0;
                    c.currentTotal -= h.type === 'cancelled' ? 0 : 1;
                    c.futureTotal += h.fut ? 1 : 0;
                }
                c.history = c.history.filter(h => !made.includes(h.id));
                settle(c);
            }
            const log = now.dayLog?.[date];
            if (log) { log.classes = log.classes.filter(r => !records.includes(r.id)); if (!log.classes.length) delete now.dayLog[date]; }
            write(ATT, now);
        };
    }

    function classCards(t) {
        if (hidden('study')) return [];
        const groups = [];
        for (const c of classes(t.day).filter(c => c.start == null || c.start <= t.at)) {
            // Back to back hours of one course are one question.
            const last = groups.at(-1)?.at(-1);
            if (last && String(last.courseId) === String(c.courseId) && c.start != null && c.start - last.start <= 70) groups.at(-1).push(c); else groups.push([c]);
        }
        return groups.map(g => ({
            keys: g.map(c => 'class:' + c.blockId), app: 'study', ask: 'Went to ' + g[0].code + '?', note: g[0].time ? 'The ' + g[0].time + ' class' : 'Class', yes: 'Yes', no: 'No',
            answer: yes => ({ undo: mark(t.day, g, yes ? 'present' : 'absent'), said: g[0].code + (yes ? ' marked present' : ' marked absent') }),
        }));
    }

    /* ── Habit. Its name can be private, so it is never read. ── */

    function habitCards(t) {
        const z = read(ZEN), since = plus(t.day, -30);
        if (hidden('zen') || z.days?.[t.day] || z.skipped?.[t.day]) return [];
        if (![...Object.keys(z.days || {}), ...Object.keys(z.skipped || {})].some(d => d >= since && d < t.day)) return [];
        return [{
            keys: ['habit'], app: 'care', ask: 'Kept your habit today?', note: '', yes: 'Yes', no: 'No',
            answer: yes => {
                if (!yes) return { said: 'Left as it is' };
                const now = read(ZEN), had = now.days?.[t.day];
                now.days = { ...now.days, [t.day]: true };
                write(ZEN, now);
                return { said: 'Habit marked', undo: () => { const x = read(ZEN); if (!x.days) return; if (had === undefined) delete x.days[t.day]; else x.days[t.day] = had; write(ZEN, x); } };
            },
        }];
    }

    /* ── Rituals, answered the way its "I did them" and "Not done" buttons answer ── */

    const PARTS = { dawn: [360, 480], morning: [480, 720], afternoon: [720, 1020], evening: [1020, 1260], night: [1260, 1440] };
    function careSlots(t) {
        const R = read(CARE), log = R.log?.[t.day] || {};
        const due = r => {
            if (r.paused || (r.created && t.day < r.created)) return false;
            const s = r.schedule || {};
            if (s.type === 'every') { const n = Math.round((noon(t.day) - noon(s.start || r.created || t.day)) / 864e5); return n >= 0 && n % Math.max(1, s.every || 1) === 0; }
            return list(s.days).includes(noon(t.day).getDay());
        };
        const over = part => {
            if (!PARTS[part]) return false;
            const o = R.parts?.[part] || {}, from = o.from ?? PARTS[part][0];
            let to = o.to ?? PARTS[part][1];
            if (to <= from) to += 1440;
            return t.at >= to;
        };
        return list(R.routines).filter(due).flatMap(r => list(r.times).map((part, i) => ({ name: r.name, key: r.id + '|' + i, part })))
            .filter(x => over(x.part) && !['done', 'skip', 'miss'].includes(log[x.key]?.s));
    }
    function setCare(day, key, patch) {
        const R = read(CARE);
        R.log = R.log || {};
        const log = R.log[day] || (R.log[day] = {}), e = { ...log[key], ...patch };
        for (const k of Object.keys(e)) if (e[k] == null || e[k] === '' || (Array.isArray(e[k]) && !e[k].length)) delete e[k];
        if (!e.s && !e.note && !e.items) delete log[key]; else log[key] = e;
        if (!Object.keys(log).length) delete R.log[day];
        write(CARE, R);
    }
    function careCards(t) {
        if (hidden('rituals')) return [];
        const open = careSlots(t), many = open.length > 1;
        if (!open.length) return [];
        return [{
            keys: ['care'], app: 'care', ask: many ? 'Did the ' + open.length + ' left in Daily?' : 'Did you do ' + open[0].name + '?', note: many ? [...new Set(open.map(x => x.name))].join(', ') : 'From Daily',
            yes: many ? 'I did them' : 'Yes', no: many ? 'Not done' : 'No',
            answer: yes => {
                const s = yes ? 'done' : 'miss', was = careSlots(t).map(x => ({ key: x.key, items: read(CARE).log?.[t.day]?.[x.key]?.items || null }));
                for (const x of was) setCare(t.day, x.key, { s, items: yes ? null : x.items });
                return {
                    said: was.length + (yes ? ' kept' : ' not done'),
                    undo: () => { for (const x of was) if (read(CARE).log?.[t.day]?.[x.key]?.s === s) setCare(t.day, x.key, { s: null, items: x.items }); },
                };
            },
        }];
    }

    /* ── Money, only for someone who logs on most days ── */

    function moneyCards(t) {
        if (hidden('shopping')) return [];
        const spent = list(read(MONEY).expenses).filter(e => !e.subId), since = plus(t.day, -14);
        if (spent.some(e => e.date === t.day)) return [];
        if (new Set(spent.map(e => e.date).filter(d => d >= since && d < t.day)).size < 8) return [];
        return [{
            keys: ['money'], app: 'shop', ask: 'Spent anything today?', note: '', yes: 'Yes', no: 'No',
            answer: yes => yes ? { said: 'Opening the log', log: () => window.openHubLog(null, t.day) } : { said: 'Nothing spent' },
        }];
    }

    // Four cards are the most for one evening, and answered ones count.
    function pending(t, s) {
        const cards = [classCards, habitCards, careCards, moneyCards].flatMap(f => { try { return f(t); } catch (_) { return []; } });
        const used = new Set(s.answered.map(k => k.split('#')[1])).size;
        return cards.filter(c => !c.keys.every(k => s.answered.some(a => a.split('#')[0] === k))).slice(0, Math.max(0, 4 - used));
    }
    function count() {
        const t = moment(), s = state(t.day);
        return !t.open || s.later ? 0 : pending(t, s).length;
    }

    /* ── The row and the cards ── */

    const redraw = () => { if (typeof syncHubData === 'function') syncHubData(); if (typeof drawDay === 'function') drawDay(); };
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };

    function row(n) {
        const b = make('button', 'd-row d-night');
        b.append(make('i'), make('b', '', n + (n === 1 ? ' quick one' : ' quick ones')), make('span', '', 'Tonight'));
        b.onclick = show;
        return b;
    }

    function show() {
        if (document.getElementById('night-cards')) return;
        const t = moment(), box = make('dialog'), done = [];
        let card = null, timer = 0, from = null, byPerson = true;
        box.id = 'night-cards';
        box.setAttribute('aria-labelledby', 'night-ask');
        const dots = make('div', 'n-dots'), shut = make('button', 'n-shut', '✕'), body = make('div', 'n-body'), ask = make('h2'), note = make('p', 'n-note');
        const answers = make('div', 'n-answers'), no = make('button', 'n-no'), yes = make('button', 'n-yes'), foot = make('div', 'n-foot'), said = make('span'), undo = make('button', 'n-undo', 'Undo'), later = make('button', 'n-later', 'Not tonight');
        ask.id = 'night-ask';
        ask.tabIndex = -1;
        shut.setAttribute('aria-label', 'Close');
        said.setAttribute('role', 'status');
        answers.append(no, yes);
        body.append(ask, note);
        foot.append(said, undo, later);
        box.append(dots, shut, body, answers, foot);

        const close = () => { byPerson = false; box.close(); };
        const draw = () => {
            clearTimeout(timer);
            const open = pending(t, state(t.day));
            card = open[0] || null;
            box.dataset.app = card?.app || done.at(-1)?.app || 'study';
            dots.replaceChildren(...[...done, ...open].map((_, i) => make('i', i < done.length ? 'done' : i === done.length ? 'now' : '')));
            ask.textContent = card ? card.ask : 'That’s it. Sleep well.';
            note.textContent = card?.note || '';
            answers.hidden = later.hidden = !card;
            if (card) { yes.textContent = card.yes; no.textContent = card.no; }
            said.textContent = done.at(-1)?.said || '';
            undo.hidden = !done.at(-1);
            body.style.transform = '';
            if (!card) timer = setTimeout(close, 4000);
            if (box.open) ask.focus();
        };
        const answer = way => {
            if (!card) return;

            // The question is asked again of the saved data, in case another screen answered it.
            const s = state(t.day), fresh = pending(t, s).find(c => c.keys[0] === card.keys[0]);
            if (!fresh) return draw();
            const made = fresh.answer(way), turn = uid(''), keys = fresh.keys.map(k => k + '#' + turn);
            write(KEY, { ...s, answered: [...s.answered, ...keys] });
            done.push({ ...made, app: fresh.app, keys });
            redraw();
            if (made.log) { close(); made.log(); } else draw();
        };
        yes.onclick = () => answer(true);
        no.onclick = () => answer(false);
        undo.onclick = () => {
            const last = done.pop();
            if (!last) return;
            last.undo?.();
            const s = state(t.day);
            write(KEY, { ...s, answered: s.answered.filter(k => !last.keys.includes(k)) });
            redraw();
            draw();
        };
        shut.onclick = later.onclick = () => box.close();
        // A swipe also ends in a click on the dialog, so only a click outside its edges closes it.

        box.onclick = e => {
            const r = box.getBoundingClientRect();
            if (e.target === box && e.detail && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) box.close();
        };
        box.onkeydown = e => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' || e.repeat) return;
            e.preventDefault();
            answer(e.key === 'ArrowRight');
        };
        box.onpointerdown = e => { if (card && e.target !== box && !e.target.closest('button')) { from = e.clientX; box.setPointerCapture(e.pointerId); } };
        box.onpointermove = e => { if (from !== null) body.style.transform = 'translateX(' + (e.clientX - from) + 'px) rotate(' + (e.clientX - from) / 40 + 'deg)'; };
        box.onpointerup = box.onpointercancel = e => {
            if (from === null) return;
            const far = e.clientX - from;
            from = null;
            body.style.transform = '';
            if (e.type === 'pointerup' && Math.abs(far) > 90) answer(far > 0);
        };

        // Closing by any route means not tonight.
        box.onclose = () => {
            clearTimeout(timer);
            if (byPerson) write(KEY, { ...state(t.day), later: true });
            box.remove();
            redraw();
            document.querySelector('.d-night')?.focus();
        };
        document.body.append(box);
        draw();
        box.showModal();
        ask.focus();
    }

    const css = document.createElement('style');
    css.textContent = `
button.d-night { width:100%;margin:0;padding:0;border:0;border-top:1px solid rgba(255,255,255,.09);background:none;color:var(--muted2);font-family:inherit;text-align:left;cursor:pointer; }
.d-night i { box-sizing:border-box;background:none !important;border:1.5px solid var(--muted2); }
.d-row.d-night b { font-weight:450; }
.d-night:focus-visible { outline:2px solid currentColor;outline-offset:2px;border-radius:10px; }
.hub-small #hub-hero ~ #hub-day .d-row.d-night { display:grid !important;flex:0 0 auto;min-height:44px; }
@media(max-width:999px) and (max-height:760px){ .hub-small #hub-day:has(.d-night) .d-row:nth-child(n+3):not(.d-night) { display:none; } }
@media(max-width:999px) and (max-height:700px){ .hub-small #hub-hero.said ~ #hub-day:has(.d-night) .d-row:nth-child(n+2):not(.d-night) { display:none; } }
body:not(.hub-small) #hub-day:has(.d-night):not([hidden]) { display:block;width:100%;max-width:420px;align-self:center; }
body:not(.hub-small) #hub-day .d-row:not(.d-night) { display:none; }
body:not(.hub-small) #hub-day .d-night { padding:0 20px;border:1px solid rgba(255,255,255,.12);border-radius:99px; }

#night-cards { box-sizing:border-box;width:100%;max-width:100%;margin:auto 0 0;padding:20px 22px calc(14px + env(safe-area-inset-bottom,0px));border:0;border-radius:28px 28px 0 0;background:#141a22;color:var(--text);overflow-x:hidden;touch-action:pan-y;--cc:var(--study); }
#night-cards[data-app=care]{--cc:var(--care)} #night-cards[data-app=shop]{--cc:var(--shop)}
#night-cards::backdrop { background:rgba(4,6,10,.68); }
#night-cards .n-dots { display:flex;gap:7px;align-items:center;min-height:44px;margin-right:48px; }
#night-cards .n-dots i { width:8px;height:8px;border-radius:99px;background:rgba(255,255,255,.18); }
#night-cards .n-dots i.done { background:var(--cc); }
#night-cards .n-dots i.now { width:24px;background:var(--cc); }
#night-cards button { min-height:44px;font-family:inherit;cursor:pointer; }
#night-cards button:focus-visible { outline:2px solid #fff;outline-offset:2px; }
#night-cards [hidden] { display:none; }
#night-cards .n-shut { position:absolute;right:12px;top:20px;width:44px;border:0;border-radius:99px;background:none;color:var(--muted2);font-size:17px; }
#night-cards .n-body { display:grid;align-content:center;gap:10px;min-height:170px;user-select:none;-webkit-user-select:none; }
#night-cards h2 { margin:0;outline:none;color:var(--cc);font:500 clamp(30px,8.6vw,40px)/1.12 ui-serif,"New York","Iowan Old Style",Palatino,serif;letter-spacing:-.02em;text-wrap:balance;overflow-wrap:anywhere; }
#night-cards .n-note { margin:0;color:var(--muted2);font-size:15px;line-height:1.4; }
#night-cards .n-answers { display:grid;grid-template-columns:1fr 1fr;gap:12px; }
#night-cards .n-answers button { min-height:56px;border:1.5px solid rgba(255,255,255,.2);border-radius:99px;background:none;color:var(--text);font-size:17px;font-weight:600; }
#night-cards .n-answers .n-yes { border-color:var(--cc);background:var(--cc);color:#0b0f14; }
#night-cards .n-foot { display:flex;gap:6px;align-items:center;min-height:44px;margin-top:8px;color:var(--muted2);font-size:13.5px; }
#night-cards .n-undo { padding:0 10px;border:0;background:none;color:var(--text);font-size:13.5px;font-weight:600;text-decoration:underline; }
#night-cards .n-later { margin-left:auto;padding:0 6px;border:0;background:none;color:var(--muted2);font-size:14px; }
@media(min-width:701px){ #night-cards { width:460px;margin:auto;padding:24px 30px 18px;border-radius:28px; } #night-cards .n-shut { top:24px;right:18px; } }
@media(prefers-reduced-motion:no-preference){ #night-cards[open] { animation:night-in .22s ease-out; } #night-cards .n-body { transition:transform .15s ease-out; } }
@keyframes night-in { from { opacity:0;transform:translateY(18px); } }
`;
    document.head.append(css);
    return { count, row, show };
})();
