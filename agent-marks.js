/* ── RAVEL AGENT · EXAMS, MARKS, FLASHCARDS, TIMER AND TODAY ──
   check() reads storage and writes the card line. run() works inside Study, with Study's own functions.
   Every number here comes from saved data or from Study's marks rules. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { ymd, text, isDay, fail, subjectOf, subjects, str, num, bool, pick, checkDay, checkTime } = C.util;
  const DAY = 86400000, DATE = 'YYYY-MM-DD', TIME = '24-hour HH:MM';
  const two = (n) => String(n).padStart(2, '0');
  const clock = (m) => two(Math.floor(m / 60) % 24) + ':' + two(m % 60);
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const dayMonth = (d) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const daysTo = (d) => Math.round((new Date(d + 'T12:00') - new Date(ymd() + 'T12:00')) / DAY);
  const fold = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const list = (type, properties, required, description) => ({ type: 'array', items: { type, properties, required }, description });
  const done = (u) => u && u.ok !== false ? u : fail(u?.problem || 'Study could not save this');

  const codeOf = (q) => {
    const s = subjectOf(q);
    if (s) return s.code;
    const t = text(q, 40).replace(/\s/g, '').toUpperCase();
    return /^[A-Z]{2,5}\d{3}[A-Z]?$/.test(t) ? t : fail(text(q, 40) ? '"' + text(q, 40) + '" is not one of your subjects' : 'Say which subject this is for');
  };

  // ---------- Exams ----------

  const KINDS = { ca1: 'CA 1', ca2: 'CA 2', ca3: 'CA 3', mid: 'Mid Term', end: 'End Term', test: 'Class Test', quiz: 'Quiz', viva: 'Viva', other: 'Exam' };
  const exams = () => C.read('exams_v1', []);
  const kindOf = (e) => KINDS[e.kind] || e.name || 'Exam';
  const examLine = (e) => e.subject + ' ' + (e.kind && e.kind !== 'other' ? kindOf(e) : e.name || 'Exam') + ' ' + dayMonth(e.date) + (e.time ? ' ' + e.time : '');
  const open = (x) => !x.rating && !x.archived;
  const nextFirst = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

  const examById = (a) => exams().find((x) => String(x.id) === String(a.id)) || fail('No exam has that id. Read the app again.');
  // The exam a request means: by id, else the next one of the subject.
  const examFor = (a) => {
    if (a.id !== undefined) return examById(a);
    const code = codeOf(a.subject);
    return exams().filter((x) => x.subject === code && x.date >= ymd() && open(x) && (!a.kind || x.kind === a.kind)).sort(nextFirst)[0] || fail('No coming ' + code + ' exam is saved');
  };

  const sameSlot = (x, e) => open(x) && x.subject === e.subject && (x.kind || '') === (e.kind || '') && (x.cat || 'regular') === e.cat && (e.kind ? true : x.name === e.name) && (!e.mode || !x.mode || x.mode === e.mode);
  const draftExams = (a) => {
    const fresh = [], left = [];
    for (const r of a.exams || []) {
      const code = codeOf(r.subject);
      if (!isDay(r.date)) fail(code + ' needs a date, ' + DATE);
      const kind = KINDS[r.kind] ? r.kind : null;
      const e = { subject: code, kind, cat: ['reappear', 'improvement'].includes(r.cat) ? r.cat : 'regular', date: r.date, time: checkTime(r.time) || null };
      if (['mid', 'end'].includes(kind)) e.mode = r.mode === 'practical' ? 'practical' : 'theory';
      if (kind === 'other' || !kind) { const name = text(r.name, 80); if (name) e.name = name; }
      if (r.minutes >= 5 && r.minutes <= 600) e.durationMin = Math.round(r.minutes);
      if (text(r.room)) e.room = text(r.room, 40);
      if (text(r.seat)) e.seat = text(r.seat, 40);
      const topics = (r.topics || []).map((t) => text(t, 200)).filter(Boolean).slice(0, 60);
      if (topics.length) e.topics = topics;
      const twin = exams().find((x) => sameSlot(x, e)) || fresh.find((x) => sameSlot(x, e));
      if (twin) left.push(e.subject + ' ' + kindOf(e) + (twin.date === e.date ? ' is already there' : ' is set for ' + dayMonth(twin.date)));
      else fresh.push(e);
    }
    if (!fresh.length) fail(left.length ? left.join(', ') + '. Nothing new to add' : 'No exam was given');
    return { fresh, left };
  };
  const addLine = ({ fresh, left }) => (fresh.length > 1 ? fresh.length + ' exams: ' : 'Exam: ') + fresh.map((e) => examLine(e) + (e.topics ? ' (' + e.topics.length + (e.topics.length > 1 ? ' topics)' : ' topic)') : '')).join(', ') + (left.length ? '. Left out: ' + left.join(', ') : '');

  const topicsFor = (a) => {
    const x = examFor(a), have = new Set((x.topics || []).map((t) => fold(t.name)));
    const names = (a.topics || []).map((t) => text(t, 200)).filter((t) => fold(t) && !have.has(fold(t)) && !!have.add(fold(t)));
    return names.length ? { x, names } : fail(a.topics?.length ? 'Those topics are already on the list' : 'No topic was given');
  };

  const copyFor = (a) => {
    const from = examById({ id: a.from }), to = (a.to || []).map((id) => examById({ id })).filter((x) => x !== from && String(x.id) !== String(from.id));
    const list = (from.topics || []).filter((t) => !a.openOnly || !t.done);
    if (!list.length) fail(kindOf(from) + ' has no topics to copy');
    if (!to.length) fail('Say which exam gets the topics');
    const said = to.map((x) => { const have = new Set((x.topics || []).map((t) => fold(t.name))); return { x, n: list.filter((t) => !have.has(fold(t.name))).length }; }).filter((r) => r.n);
    if (!said.length) fail('Those topics are already on the list');
    return { from, to: said.map((r) => r.x.id), line: 'Copy from ' + from.subject + ' ' + kindOf(from) + ': ' + said.map((r) => r.n + (r.n > 1 ? ' topics' : ' topic') + ' to ' + r.x.subject + ' ' + kindOf(r.x)).join(', ') };
  };

  const planLine = (a) => {
    const x = examFor(a), name = x.subject + ' ' + kindOf(x);
    if (daysTo(x.date) < 1) fail('There is no day left to plan before ' + name);
    const p = window.Study?.exams?.autoPlan?.(x.id, true);
    if (p?.problem) fail(p.problem);
    return p ? 'Plan ' + name + ': ' + p.placed + ' study blocks, ' + dayMonth(p.from) + ' to ' + dayMonth(p.to) + (p.unplaced ? '. ' + p.unplaced + ' did not fit' : '') : 'Plan revision for ' + name + ' in your free time';
  };

  // ---------- Marks ----------

  const marks = () => C.read('marksState_v1', null);
  const courseCode = (c) => String(c.name).split(':')[0].replace(/\s/g, '').toUpperCase();
  const termLike = (name, q) => fold(name) === fold(q) || (/\d/.test(q) && String(name).replace(/\D/g, '') === String(q).replace(/\D/g, ''));
  const coursesOf = (q, state) => {
    const s = subjectOf(q), code = s?.code || text(q, 40).replace(/\s/g, '').toUpperCase();
    return (state?.semesters || []).flatMap((term) => (term.subjects || []).map((course) => ({ term, course })))
      .filter((x) => courseCode(x.course) === code || (s && x.course.subjectId === s.id));
  };
  const courseIn = (q, termName, state = marks()) => {
    let all = coursesOf(q, state);
    if (termName) all = all.filter((x) => termLike(x.term.name, termName));
    return all.at(-1) || fail((subjectOf(q)?.code || text(q, 40) || 'That course') + ' is not in Marks' + (termName ? ' for ' + text(termName, 40) : '') + '. Add the course there first');
  };

  const roleOf = (label) => {
    const t = String(label ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim(), end = /\b(ete|end ?term)\b/.test(t);
    if (/\betp\b/.test(t) || (end && /\bpractical\b/.test(t)) || /^practical( exam| marks)?$/.test(t)) return 'practical';
    if (end) return 'ete';
    if (/\b(mte|mid ?term)\b/.test(t)) return 'mte';
    return /\battendance\b/.test(t) ? 'attendance' : 'ca';
  };
  const CA_TOTAL = /^(ca|catotal|totalca|camarks|continuousassessment)$/;
  // The one component a mark belongs to. One CA test is never written over the CA total.
  const partOf = (course, name) => {
    const code = courseCode(course), parts = course.components || [], exact = parts.filter((p) => fold(p.label) === fold(name));
    if (exact.length === 1) return exact[0];
    const role = roleOf(name), of = (r) => parts.filter((p) => (p.role || roleOf(p.label)) === r);
    let hits = of(role);
    if (role === 'ete' && !hits.length) hits = of('practical');
    const labels = hits.map((p) => p.label).join(', ');
    if (role === 'ca' && !CA_TOTAL.test(fold(name))) {
      if (hits.length === 1 && CA_TOTAL.test(fold(hits[0].label))) fail(code + ' keeps one CA total in Marks. What is your CA total so far, and out of how much?');
      fail(code + ' has no part called ' + text(name, 40) + (labels ? '. It has ' + labels + '. Which one?' : ''));
    }
    if (hits.length === 1) return hits[0];
    return fail(hits.length ? code + ' has ' + labels + '. Which one?' : code + ' has no ' + text(name, 40) + ' part in Marks');
  };

  const draftMarks = (a) => (a.marks || []).map((m) => {
    const { term, course } = courseIn(m.course, m.term), code = courseCode(course), scored = +m.scored;
    if (m.scored === undefined || !(scored >= 0)) fail('What did you score in ' + code + ' ' + text(m.part, 40) + '?');
    let key, label, known, was;
    if (m.attempt) {
      const attempt = (course.attempts || []).at(-1) || fail('Add the ' + code + ' reappear attempt in Marks first');
      const role = roleOf(m.part) === 'practical' || !(course.components || []).some((p) => (p.role || roleOf(p.label)) === 'ete') ? 'practical' : 'ete';
      const paper = attempt.papers?.[role];
      key = 'att:' + attempt.id + ':' + role; label = 'retake ' + (role === 'ete' ? 'ETE' : 'practical'); known = paper?.total; was = paper;
    } else {
      const part = partOf(course, m.part);
      if (course.firstAttempt === 'not-stored' && ['ete', 'practical'].includes(part.role || roleOf(part.label))) fail('The first sitting of ' + code + ' is not stored. Is this a reappear paper?');
      key = 'comp:' + part.id; label = part.label; known = part.total ?? part.weight; was = part;
    }
    const total = m.total > 0 ? +m.total : undefined, outOf = total ?? +known;
    if (!(outOf > 0)) fail('What is ' + code + ' ' + label + ' out of?');
    if (scored > outOf) fail(code + ' ' + label + ': ' + scored + ' is above the maximum of ' + outOf);
    const before = was?.scored != null && +was.scored !== scored ? ', was ' + was.scored + '/' + was.total : '';
    return { key, scored, total, code, courseId: course.id, term: term.name, line: code + ' ' + label + ' ' + scored + '/' + outOf + before };
  });
  const marksLine = (rows) => rows.length ? rows.map((r) => r.line).join(', ') + ' (' + [...new Set(rows.map((r) => r.term))].join(', ') + ')' : fail('No mark was given');

  const rules = () => window.Study?.marksRules || document.querySelector('iframe[name="ravel-agent-study"]')?.contentWindow?.Study?.marksRules;
  const why = (R, n, state) => n.binding === '30' ? (n.route === 'combined' ? '30% rule, ETE + MTE by ' + (n.method === 'raw' ? 'raw marks' : 'weightage') : '30% rule, that paper alone') : n.binding === 'total' ? 'total of 40' : n.target + ' starts at ' + state.cutoffs?.[n.target];
  const needLines = (R, course, target, state) => ['ete', 'practical'].map((paper) => {
    const n = R.need(course, R.openAttempt(course), paper, target, state.cutoffs, state.rules), name = paper === 'ete' ? 'ETE' : 'practical';
    if (n.status === 'needed') return name + ' ' + n.marks + '/' + n.max + ' (' + why(R, n, state) + (n.assumes.length ? '; assumes ' + n.assumes.join(', ') : '') + ')';
    if (n.status === 'secured') return name + ': already secured';
    if (n.status === 'blocked') return name + ': ' + R.checkText(n.blockedBy) + ', so this sitting cannot pass';
    if (n.status === 'not-reachable') return name + ': not reachable';
    if (n.status === 'not-reachable-as-assumed') return name + ': not reachable if ' + n.waiting.join(' and ');
    return n.issues ? n.issues.map(R.issueText).join('. ') : '';
  }).filter(Boolean);
  const needed = (a) => {
    const state = marks(), { term, course } = courseIn(a.course, a.term, state), R = rules() || fail('Open Study to work out the marks needed');
    const q = text(a.grade, 8).toUpperCase(), target = !q || q === 'PASS' ? 'D' : R.TARGETS.includes(q) ? q : fail('Grades are ' + R.TARGETS.join(', ') + ' or pass');
    const lines = [...new Set(needLines(R, course, target, state))], r = R.courseResult(course, state.cutoffs, state.rules);
    return courseCode(course) + ', ' + term.name + ', ' + (target === 'D' ? 'to pass' : 'for ' + target + ' (bands are estimates, grading is relative)') + ': '
      + (lines.join('; ') || (r.counted ? 'the end papers are in, ' + r.label.toLowerCase() + ' grade ' + r.counted : 'the end papers are in'));
  };

  // One slider for each course that still waits for its last paper. The grade comes from the same rules as the Marks page.
  C.paperSlides = async () => {
    const R = (await C.studyWindow()).Study.marksRules, state = marks();
    return (state?.semesters || []).slice(-1).flatMap((t) => t.subjects || []).map((course) => {
      if (course.grade || (course.attempts || []).length) return null;
      const list = course.components || [], role = (p) => p.role || roleOf(p.label), paper = list.some((p) => role(p) === 'ete') ? 'ete' : 'practical', mine = list.filter((p) => role(p) === paper), n = R.need(course, null, paper, 'D', state.cutoffs, state.rules);
      if (mine.length !== 1 || !['needed', 'secured', 'not-reachable'].includes(n.status)) return null;
      const code = courseCode(course), blank = list.filter((p) => p !== mine[0] && p.scored == null && p.weight > 0), max = Math.floor(n.max), name = paper === 'ete' ? 'end term' : 'practical';
      const half = (p) => role(p) === 'practical' ? 0.3 : 0, note = blank.length ? 'Counts ' + blank.map((p) => p.label + ' as ' + (half(p) ? '30%' : '0')).join(' and ') + ' until you add ' + (blank.length > 1 ? 'them' : 'it') + '.' : '';
      const result = (v) => R.courseResult({ ...course, components: list.map((p) => p === mine[0] ? { ...p, scored: v, total: n.max } : blank.includes(p) ? { ...p, scored: half(p) * (p.total || p.weight), total: p.total || p.weight } : p) }, state.cutoffs, state.rules).first;
      return { label: code, title: code + ' ' + name, min: 0, max, value: n.marks ?? max, mark: n.marks ?? undefined, pin: 'pass', now: n.status === 'secured' ? code + ' is already safe to pass.' : n.marks == null ? code + ' cannot reach a pass with this paper alone.' : code + ' needs ' + n.marks + ' of ' + max + ' in the ' + name + ' to pass.', note, say: (v) => {
        const r = result(v), ok = r.status === 'pass';
        return { at: v + ' of ' + max, big: ok ? r.grade : 'No pass', tone: ok ? 'yes' : 'no', line: (Math.round(r.total * 10) / 10) + ' out of 100 in total.' + (ok ? ' LPU grades on a curve, so this is an estimate.' : '') };
      } };
    }).filter(Boolean);
  };

  const GRADES = ['O', 'A+', 'A', 'B+', 'B', 'C', 'D', 'E', 'F', 'G', 'I', 'S'];
  const draftGrades = (a) => {
    const state = marks() || fail('Open Marks once, then try again'), wanted = text(a.term, 60) || fail('Which term is this result for?');
    const term = state.semesters.find((t) => termLike(t.name, wanted)), rows = [], left = [];
    for (const r of a.rows || []) {
      const code = codeOf(r.code || r.name), grade = text(r.grade, 4).toUpperCase();
      if (!GRADES.includes(grade)) fail('"' + grade + '" is not an LPU grade for ' + code);
      const here = term?.subjects.find((c) => courseCode(c) === code), other = !here && coursesOf(code, state).at(-1);
      if (other) { left.push(code + ' is already in ' + other.term.name); continue; }
      const credits = r.credits >= 0 && r.credits <= 40 ? +r.credits : undefined;
      if (here && here.grade === grade && (credits === undefined || +here.credits === credits)) { left.push(code + ' already has ' + grade); continue; }
      rows.push({ code, grade, credits, name: text(r.name, 80) || undefined, was: here?.grade, fresh: !here });
    }
    if (!rows.length) fail(left.length ? left.join(', ') + '. Nothing to change' : 'No grade was given');
    return { term, name: term?.name || wanted, rows, left };
  };
  const gradesLine = (d) => d.name + (d.term ? '' : ' (new term)') + ', actual grades: ' + d.rows.map((r) => r.code + ' ' + r.grade + (r.was ? ' (was ' + r.was + ')' : '') + (r.credits !== undefined ? ', ' + r.credits + ' cr' : '')).join('; ') + (d.left.length ? '. Left out: ' + d.left.join(', ') : '');

  // ---------- Flashcards ----------

  const decks = () => C.read('studypro_v7_srs', {});
  const draftCards = (code, cards, deck) => {
    const seen = new Set(Object.values(deck || {}).map((c) => fold(c.front))), rows = [];
    let twice = 0;
    for (const c of cards || []) {
      const front = String(c.front || '').trim().slice(0, 600), back = String(c.back || '').trim().slice(0, 1200);
      if (!front || !back) continue;
      if (seen.has(fold(front))) { twice++; continue; }
      seen.add(fold(front)); rows.push([front, back]);
    }
    return rows.length ? { rows, twice } : fail(twice ? 'Those cards are already in ' + code : 'A card needs a front and a back');
  };
  const cardsDraft = (a) => { const code = codeOf(a.subject); return { code, ...draftCards(code, a.cards, decks()[code]) }; };
  const cardsLine = (d) => d.rows.length + (d.rows.length > 1 ? ' cards for ' : ' card for ') + d.code + (d.twice ? '. ' + d.twice + ' already there, left out' : '');
  const hardCard = (a) => {
    const all = Object.entries(decks()).flatMap(([code, deck]) => Object.values(deck).map((card) => ({ code, card }))), q = fold(a.id);
    let hits = all.filter((x) => String(x.card.id) === String(a.id));
    if (!hits.length && q) hits = all.filter((x) => fold(x.card.front).includes(q));
    if (hits.length !== 1) fail(hits.length ? 'More than one card matches. Name it more fully' : 'That card was not found');
    return { ...hits[0], ...draftCards(hits[0].code, a.cards, decks()[hits[0].code]) };
  };

  // ---------- Timer, Today and logged study ----------

  const liveNow = () => C.read('study_live_session_v1', null);
  const draftSteps = (a) => {
    const steps = (a.steps || []).slice(0, 12).map((s) => {
      const rest = s.step === 'break', minutes = Math.round(s.minutes);
      if (!(minutes >= 1 && minutes <= (rest ? 60 : 180))) fail(rest ? 'A break is 1 to 60 minutes' : 'A study step is 1 to 180 minutes');
      return { step: rest ? 'break' : 'study', minutes, code: !rest && s.subject ? codeOf(s.subject) : '' };
    });
    if (!steps.some((s) => s.step === 'study')) fail('The timer needs a study step');
    if (steps.reduce((n, s) => n + s.minutes, 0) > 480) fail('Keep one timer under 8 hours');
    const l = liveNow();
    if (l && l.state !== 'ended') fail('A timer is already running. Finish it first');
    return steps;
  };
  const stepsLine = (steps) => 'Start now: ' + steps.map((s) => s.minutes + ' min ' + (s.step === 'break' ? 'break' : s.code || 'free study')).join(', ');

  const spare = (date, b) => b.source === 'auto' && !b.locked && b.start != null && (date > ymd() || b.start > new Date().getHours() * 60 + new Date().getMinutes());
  const draftBlocks = (a) => {
    const date = checkDay(a.date) || ymd(), now = new Date(), at = now.getHours() * 60 + now.getMinutes();
    if (date < ymd()) fail('That day has passed');
    const P = window.Study?.planner, today = date === ymd(), rows = [], left = [];
    const old = P && a.replace ? P.on(date).blocks.filter((b) => spare(date, b)) : [];
    const busy = P ? P.on(date).blocks.filter((b) => P.busy(b) && !old.some((o) => o.id === b.id)) : [];
    for (const b of (a.blocks || []).slice().sort((x, y) => String(x.start).localeCompare(String(y.start)))) {
      let start = mins(checkTime(b.start) || fail('Each block needs a start time')), end = mins(checkTime(b.end) || fail('Each block needs an end time'));
      if (end <= start) fail('A block ends after it starts');
      const kind = ['break', 'revision'].includes(b.kind) ? b.kind : 'study', code = kind !== 'break' && b.subject ? codeOf(b.subject) : '';
      const name = (code || text(b.title, 40) || kind) + ' at ' + clock(start);
      // A block that was to start just now moves to the next five minutes.
      const soon = Math.ceil((at + 1) / 5) * 5;
      if (today && start < soon && start >= at - 10) { end = Math.min(1440, end + soon - start); start = soon; }
      const why = today && start <= at ? 'time has passed' : rows.some((r) => r.start < end && start < r.end) ? 'overlaps the block before it' : busy.some((x) => x.start < end && start < x.end) ? 'time is taken' : '';
      if (why) left.push(name + ', ' + why);
      else rows.push({ date, start, end, kind, code, title: text(b.title, 80) || code || 'Break' });
    }
    if (!rows.length) fail(left.length ? 'No block fits: ' + left.join('; ') : 'No block was given');
    return { date, rows, left, old };
  };
  const blocksLine = (d) => (d.date === ymd() ? 'Today: ' : dayMonth(d.date) + ': ') + d.rows.map((r) => clock(r.start) + '-' + clock(r.end) + ' ' + (r.code || r.title)).join(', ')
    + (d.old.length ? '. Replaces ' + d.old.length + ' planned ' + (d.old.length > 1 ? 'blocks' : 'block') : '') + (d.left.length ? '. Left out: ' + d.left.join('; ') : '');

  const rowsNow = () => C.read('study_sessions_v1', []).filter((r) => !r.removed);
  const draftLog = (a) => {
    const minutes = Math.round(a.minutes);
    if (!(minutes >= 1 && minutes <= 720)) fail('A logged session is 1 to 720 minutes');
    const code = a.subject ? codeOf(a.subject) : '';
    if (code && !subjects().some((s) => s.code === code)) fail(code + ' is not one of your subjects');
    const date = checkDay(a.date) || ymd(), start = a.time ? new Date(date + 'T' + checkTime(a.time)).getTime() : date === ymd() ? Date.now() - minutes * 60000 : fail('When did it start?');
    const end = start + minutes * 60000;
    if (end > Date.now() + 60000) fail('A session has to end before now');
    const running = (liveNow()?.segments || []).filter((s) => ['study', 'process'].includes(s.step)).map((s) => ({ subject: 'the running timer', from: s.start, to: s.end ?? Date.now() }));
    const hit = [...rowsNow().map((r) => ({ subject: r.subject, from: r.start, to: r.start + r.durationSec * 1000 })), ...running].find((r) => r.from < end - 60000 && r.to > start + 60000);
    const at = (t) => new Date(t).toTimeString().slice(0, 5);
    if (hit) fail('That overlaps ' + hit.subject + ', ' + at(hit.from) + ' to ' + at(hit.to) + '. It would count twice');
    const task = a.taskId ? C.util.byId(C.read('todosState_v4', {}).todos || [], a.taskId, 'task') : null;
    return { code: code || (task?.subject !== 'Other' && task?.subject) || '', start, minutes, task, note: text(a.note, 500), line: 'Log ' + minutes + ' min ' + (code || 'free study') + ', ' + dayMonth(ymd(new Date(start))) + ' ' + at(start) };
  };

  const hoursText = (m) => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  const minutesSince = (days) => {
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - days + 1);
    const out = {};
    for (const r of rowsNow()) if (r.start >= from.getTime()) out[r.subject] = (out[r.subject] || 0) + r.durationSec / 60;
    for (const k in out) out[k] = Math.round(out[k]);
    return out;
  };
  const summary = (a) => {
    const days = Math.min(90, Math.max(1, Math.round(a.days || 7))), by = minutesSince(days);
    const total = Object.values(by).reduce((n, m) => n + m, 0);
    const rows = subjects().filter((s) => s.id !== 's-other').map((s) => ({ code: s.code, done: by[s.code] || 0, goal: Math.round((+s.weeklyHours || 0) * 60 * days / 7) }))
      .sort((x, y) => (x.done / (x.goal || 1)) - (y.done / (y.goal || 1)));
    const next = exams().filter((x) => x.date >= ymd() && open(x)).sort(nextFirst).slice(0, 4).map((x) => x.subject + ' in ' + daysTo(x.date) + ' days');
    return 'Last ' + days + ' days: ' + hoursText(total) + ' studied. ' + rows.map((r) => r.code + ' ' + hoursText(r.done) + (r.goal ? ' of ' + hoursText(r.goal) : '')).join(', ')
      + '. Most neglected: ' + (rows[0]?.code || 'none') + (next.length ? '. Exams: ' + next.join(', ') : '');
  };

  // ---------- Actions ----------

  const subject = str('Subject code or name');
  // add_exam still runs, but the AI is offered add_exams only.
  const single = C.tools.add_exam;
  delete C.tools.add_exam;
  if (single) Object.defineProperty(C.tools, 'add_exam', { value: single, enumerable: false, configurable: true, writable: true });
  C.add({
    add_exams: {
      about: 'Add exams, from words or a datesheet photo. One call with every paper. Topics can go with each.', need: ['exams'], study: true,
      args: { exams: list('object', { subject, kind: pick(Object.keys(KINDS), 'Kind'), date: str(DATE), time: str(TIME), mode: pick(['theory', 'practical'], 'Paper'), cat: pick(['regular', 'reappear', 'improvement'], 'Category'), name: str('Name, only for kind other'), minutes: num('Length'), room: str('Room'), seat: str('Seat'), topics: { type: 'array', items: { type: 'string' }, description: 'Topics' } }, ['subject', 'date'], 'Exams') },
      check: (a) => addLine(draftExams(a)),
      run(a) { const d = draftExams(a); done(window.Study.exams.addMany(d.fresh)); return addLine(d); },
    },
    edit_exam: {
      about: 'Change an exam. Send only what changes. Its study plan follows.', need: ['id'], study: true,
      args: { id: num('Exam id'), date: str(DATE), time: str(TIME), name: str('Name'), room: str('Room'), seat: str('Seat'), minutes: num('Length in minutes') },
      check(a) {
        const x = examById(a), set = [a.date && 'to ' + dayMonth(checkDay(a.date)), a.time && 'at ' + checkTime(a.time), a.name && 'named ' + text(a.name), a.room && 'room ' + text(a.room, 40), a.seat && 'seat ' + text(a.seat, 40), a.minutes && a.minutes + ' min'].filter(Boolean);
        return set.length ? 'Change ' + x.subject + ' ' + kindOf(x) + ': ' + set.join(', ') : fail('Say what to change');
      },
      run(a) {
        const line = this.check(a), f = {};
        if (a.date) f.date = a.date;
        if (a.time) f.time = a.time;
        if (a.name) f.name = text(a.name);
        if (a.room) f.room = text(a.room, 40);
        if (a.seat) f.seat = text(a.seat, 40);
        if (a.minutes >= 5 && a.minutes <= 600) f.durationMin = Math.round(a.minutes);
        done(window.Study.exams.edit(a.id, f));
        return line;
      },
    },
    delete_exam: {
      about: 'Delete an exam. Its plan tasks stay.', need: ['id'], study: true, args: { id: num('Exam id') },
      ask: (a) => 'Delete the exam "' + examLine(examById(a)) + '"? Its topics go. Its plan tasks stay in Tasks',
      check: (a) => 'Delete exam: ' + examLine(examById(a)),
      run(a) { const line = this.check(a); done(window.Study.exams.remove(a.id)); return line; },
    },
    add_topics: {
      about: 'Add topics to a saved exam, such as from a syllabus photo. For a new exam, put them in add_exams.', need: ['topics'], study: true,
      args: { id: num('Exam id'), subject, topics: { type: 'array', items: { type: 'string' }, description: 'One topic each, in order' } },
      check(a) { const d = topicsFor(a); return d.names.length + (d.names.length > 1 ? ' topics for ' : ' topic for ') + d.x.subject + ' ' + kindOf(d.x) + ', ' + dayMonth(d.x.date); },
      run(a) { const line = this.check(a), d = topicsFor(a); done(window.Study.exams.addTopics(d.x.id, d.names)); return line; },
    },
    copy_topics: {
      about: 'Copy the topics of one saved exam to others, such as from the mid term to the end term.', need: ['from', 'to'], study: true,
      args: { from: num('Id of the exam that has the topics'), to: { type: 'array', items: { type: 'number' }, description: 'Ids of the exams that get them' }, openOnly: { type: 'boolean', description: 'True for only the topics not done yet' } },
      check: (a) => copyFor(a).line,
      run(a) { const d = copyFor(a); done(window.Study.exams.copyTopics(d.from.id, d.to, !!a.openOnly)); return d.line; },
    },
    plan_exam: {
      about: 'Place revision blocks for a saved exam in free time, weak topics first.', study: true, args: { id: num('Exam id'), subject },
      check: planLine,
      run(a) {
        const r = done(window.Study.exams.autoPlan(examFor(a).id));
        return 'Planned ' + r.title + ': ' + r.placed + ' study blocks, ' + dayMonth(r.from) + ' to ' + dayMonth(r.to) + (r.unplaced ? '. ' + r.unplaced + ' did not fit' : '');
      },
    },

    set_marks: {
      about: 'Enter marks, one or many. Part is Attendance, CA, Mid Term, End Term or Practical. CA means the CA total. For one CA test or quiz send its own name, such as CA 1.', need: ['marks'], study: true,
      args: { marks: list('object', { course: str('Course code'), part: str('Component'), scored: num('Scored'), total: num('Out of, if known'), term: str('Term, only if said'), attempt: bool('True for a reappear or improvement paper') }, ['course', 'part', 'scored'], 'Marks') },
      check: (a) => marksLine(draftMarks(a)),
      run(a) {
        const rows = draftMarks(a), line = marksLine(rows), S = window.Study;
        for (const r of rows) if (!S.marks.setScore(r.key, r.scored, r.total)) fail('Marks refused ' + r.line);
        const state = marks(), ids = [...new Set(rows.map((r) => r.courseId))];
        const need = ids.map((id) => {
          const c = state.semesters.flatMap((t) => t.subjects).find((x) => x.id === id), out = c ? needLines(S.marksRules, c, 'D', state) : [];
          return out.length ? '. ' + courseCode(c) + ' to pass: ' + out.join('; ') : '';
        }).join('');
        return line + need;
      },
    },
    set_grades: {
      about: 'Enter the grades of one term from a result sheet. They are saved as actual grades.', need: ['term', 'rows'], study: true,
      args: { term: str('Term, such as Semester 3'), rows: list('object', { code: str('Course code'), grade: pick(GRADES, 'Grade'), credits: num('Credits'), name: str('Course name') }, ['code', 'grade'], 'Courses') },
      check: (a) => gradesLine(draftGrades(a)),
      run(a) { const d = draftGrades(a); done(window.Study.marks.setGrades(d.term?.id, d.name, d.rows)); return gradesLine(d); },
    },
    marks_needed: {
      about: 'What the end paper needs for a grade or to pass. Read this before answering.', need: ['course'], study: true, answer: true,
      args: { course: str('Course code'), grade: str('Grade such as A+, or pass'), term: str('Term') },
      check: needed, run: needed,
    },

    add_cards: {
      about: 'Make flashcards from notes, a photo or words. One fact each, short answers.', need: ['subject', 'cards'], study: true,
      args: { subject, cards: list('object', { front: str('Question'), back: str('Answer') }, ['front', 'back'], 'Cards') },
      check: (a) => cardsLine(cardsDraft(a)),
      run(a) { const d = cardsDraft(a); done(window.Study.cards.addMany(d.code, d.rows)); return cardsLine(d); },
    },
    split_card: {
      about: 'Replace one hard card with easier, smaller ones.', need: ['id', 'cards'], study: true,
      args: { id: { ...str('Card id, or words from its front'), hide: true }, cards: list('object', { front: str('Question'), back: str('Answer') }, ['front', 'back'], 'Easier cards') },
      check(a) { const d = hardCard(a); return 'Split "' + text(d.card.front, 60) + '" into ' + d.rows.length + ' easier cards. The old one is paused'; },
      run(a) { const line = this.check(a), d = hardCard(a); done(window.Study.cards.split(d.card.id, d.rows)); return line; },
    },

    start_plan: {
      about: 'Start a study timer with steps in order, such as 45 maths, 10 break, 45 physics.', need: ['steps'], study: true,
      args: { steps: list('object', { step: pick(['study', 'break'], 'Step'), minutes: num('Minutes'), subject: str('Subject of a study step') }, ['step', 'minutes'], 'Steps') },
      check: (a) => stepsLine(draftSteps(a)),
      run(a) {
        const steps = draftSteps(a), S = window.Study, idOf = (code) => S.subjects.byCode(code)?.id || 's-other';
        const plan = steps.map((s) => ({ step: s.step, sec: s.minutes * 60, ...(s.step === 'study' && { refs: { subjectId: idOf(s.code) } }) }));
        const r = S.session.start({ subjectId: idOf(steps.find((s) => s.step === 'study').code), plan, go: true });
        if (r !== true) fail(r?.problem || 'The timer did not start');
        return stepsLine(steps).replace('Start now', 'Timer started');
      },
    },
    replan_today: {
      about: 'Put study, revision and break blocks into the free time of a day. Use it to rebuild the rest of today.', need: ['blocks'], study: true,
      args: { blocks: list('object', { start: str(TIME), end: str(TIME), subject, kind: pick(['study', 'revision', 'break'], 'Kind'), title: str('What to do') }, ['start', 'end'], 'Blocks'), replace: bool('True to first remove the blocks the app planned that have not started'), date: str(DATE + ', today if left out') },
      check: (a) => blocksLine(draftBlocks(a)),
      run(a) {
        const d = draftBlocks(a), S = window.Study, P = S.planner;
        for (const b of d.old) { P.removeBlock({ date: d.date, id: b.id }); for (const l of S.links.for('block', d.date + '~' + b.id)) S.links.remove(l.id); }
        const study = d.rows.filter((r) => r.kind !== 'break').map((r, i) => ({ row: r, date: r.date, start: r.start, end: r.end, reason: 'Planned by Ravel', item: { key: 'ai:' + i, kind: r.kind === 'revision' ? 'revision' : 'subject', subjectId: r.code ? S.subjects.byCode(r.code)?.id : undefined, title: r.title } }));
        const taken = study.length ? P.accept(study, { label: 'Day planned' }).taken : [];
        const lost = taken.map((p) => p.row);
        for (const r of d.rows.filter((r) => r.kind === 'break')) {
          if (P.gaps(r.date, { min: 1 }).some((g) => g.start <= r.start && g.end >= r.end)) P.saveBlock({ date: r.date }, { time: clock(r.start) + '-' + clock(r.end), kind: 'break', title: r.title, source: 'auto' });
          else lost.push(r);
        }
        const rows = d.rows.filter((r) => !lost.includes(r));
        if (!rows.length) fail('That time is taken, so no block was placed');
        return blocksLine({ ...d, rows, left: [...d.left, ...lost.map((r) => (r.code || r.title) + ' at ' + clock(r.start) + ', time is taken')] });
      },
    },
    log_session: {
      about: 'Log study that was done and not timed.', need: ['minutes'], study: true,
      args: { subject, minutes: num('Minutes'), time: str(TIME + ' it started, or leave out when it just ended'), date: str(DATE + ', today if left out'), note: str('Note'), taskId: num('Task id') },
      check: (a) => draftLog(a).line,
      run(a) {
        const d = draftLog(a);
        if (!window.Study.sessions.add({ subject: d.code || 'Other', durationSec: d.minutes * 60, start: d.start, source: 'log', taskId: d.task?.id, note: d.note })) fail('The session was not saved');
        return d.line;
      },
    },
    change_session: {
      about: 'Correct or remove a study session already in the log. Ids are in recentSessions.', need: ['id'], study: true,
      ask: (a) => (a.remove ? 'Remove ' + sessionLine(a.id) + ' from your totals?' : ''),
      args: { id: { ...str('Session id'), hide: true }, subject, minutes: num('New length'), time: str(TIME + ' it started'), date: str(DATE), note: str('Note'), remove: bool('True to remove it') },
      check: (a) => changeSession(a).line,
      run(a) {
        const d = changeSession(a), r = a.remove ? window.Study.sessions.remove(d.row.id) : window.Study.sessions.correct(d.row.id, d.fields);
        if (r?.ok === false) fail(r.problem || 'The session was not changed');
        return d.line;
      },
    },
    find_cards: {
      about: 'Look up flashcards and their ids by deck or words, before changing or deleting them.', answer: true, args: { subject, words: str('Words on the card') },
      run(a) {
        const w = text(a.words).toLowerCase(), hits = cardList().filter((x) => (!a.subject || x.code.toLowerCase() === a.subject.toLowerCase()) && (!w || (x.card.front + ' ' + x.card.back).toLowerCase().includes(w)));
        return hits.length ? hits.length + ' found. ' + hits.slice(0, 40).map((x) => x.card.id + ' [' + x.code + '] ' + text(x.card.front, 80)).join('; ') : 'No card matches';
      },
    },
    change_cards: {
      about: 'Delete, pause, resume or move flashcards. Get the ids with find_cards.', need: ['ids', 'action'], study: true,
      ask: (a) => (a.action === 'delete' ? 'Delete ' + pickCards(a).line + '?' : ''),
      args: { ids: { type: 'array', items: { type: 'string' }, hide: true, description: 'Card ids' }, action: pick(['delete', 'pause', 'resume', 'move'], 'What to do'), to: str('Subject code to move them to') },
      check: (a) => ({ delete: 'Delete ', pause: 'Pause ', resume: 'Resume ', move: 'Move ' })[a.action] + pickCards(a).line + (a.action === 'move' ? ' to ' + pickCards(a).to : ''),
      run(a) {
        const d = pickCards(a), S = window.Study.cards, ok = a.action === 'delete' ? S.remove(d.ids) : a.action === 'move' ? S.move(d.ids, d.to) : S.pause(d.ids, a.action === 'pause');
        if (ok === false) fail('The cards were not changed');
      },
    },
    remove_course_marks: {
      about: 'Remove a course and its marks from Marks.', need: ['course'], study: true, args: { course: str('Course code'), term: str('Term, when it is in more than one') },
      ask: (a) => 'Remove ' + oneCourse(a).line + ' and its marks?', check: (a) => 'Remove ' + oneCourse(a).line, run(a) { const d = oneCourse(a); window.Study.marks.removeCourse(d.id); return 'Removed ' + d.line; },
    },
    add_note: {
      about: 'Save a quick note in Logs.', need: ['text'], study: true, args: { text: str('The note'), subject },
      check: (a) => 'Note: ' + (text(a.text, 80) || fail('The note is empty')), run(a) { const s = a.subject && subjectOf(a.subject); done(window.Study.logbook.addNote(text(a.text, 2000), s?.code)); },
    },
    study_summary: {
      about: 'Study time by subject, goals and the neglected subject. Read this before answering.', answer: true,
      args: { days: num('Days back, 7 if left out') }, run: summary,
    },
  });

  // ---------- View ----------

  const loggedSession = (id) => C.util.byId(C.read('study_sessions_v1', []).filter((s) => !s.removed), id, 'session');
  const sessionWords = (s, start = s.start, sec = s.durationSec, code = s.subject) => Math.round(sec / 60) + ' min ' + code + ', ' + dayMonth(ymd(new Date(start))) + ' ' + new Date(start).toTimeString().slice(0, 5);
  const sessionLine = (id) => sessionWords(loggedSession(id));
  const changeSession = (a) => {
    const row = loggedSession(a.id);
    if (a.remove) return { row, line: 'Remove ' + sessionWords(row) };
    const s = a.subject ? subjectOf(a.subject) || fail('No subject called ' + text(a.subject, 24)) : null, was = new Date(row.start);
    if (a.minutes !== undefined && !(a.minutes >= 1 && a.minutes <= 720)) fail('A session is 1 to 720 minutes');
    const start = a.date || a.time ? new Date((checkDay(a.date) || ymd(was)) + 'T' + (a.time ? checkTime(a.time) : was.toTimeString().slice(0, 8))).getTime() : row.start, sec = a.minutes ? Math.round(a.minutes) * 60 : row.durationSec;
    if (start + sec * 1000 > Date.now() + 60000) fail('A session has to end before now');
    const fields = { ...(s && { subjectId: s.id }), ...(start !== row.start && { start }), ...(sec !== row.durationSec && { durationSec: sec }), ...(a.note !== undefined && { note: text(a.note, 500) }) };
    if (!Object.keys(fields).length) fail('Say what to correct');
    return { row, fields, line: 'Session is now ' + sessionWords(row, start, sec, s?.code) };
  };
  const pickCards = (a) => {
    const ids = [...new Set((a.ids || []).map(String))], hits = cardList().filter((x) => ids.includes(String(x.card.id)));
    if (!hits.length || hits.length !== ids.length) fail('Some of those cards are not there. Look them up first');
    const to = a.action === 'move' ? subjectOf(a.to)?.code || fail('No subject called ' + text(a.to, 24)) : '';
    return { ids, to, line: hits.length === 1 ? 'the card "' + text(hits[0].card.front, 40) + '"' : hits.length + ' cards' };
  };
  const oneCourse = (a) => {
    const code = codeOf(a.course), hits = (marks()?.semesters || []).filter((t) => !a.term || t.name.toLowerCase() === String(a.term).toLowerCase()).flatMap((t) => (t.subjects || []).filter((c) => courseCode(c) === code).map((c) => ({ id: c.id, line: code + ' in ' + t.name })));
    return hits.length === 1 ? hits[0] : fail(hits.length ? code + ' is in more than one term. Say which' : code + ' is not in Marks');
  };
  const cardList = () => Object.entries(decks()).flatMap(([code, deck]) => Object.values(deck).map((card) => ({ code, card })));
  const dueNow = (c) => !c.suspended && (c.due || 0) <= Date.now();
  C.addView('learn', () => {
    const all = cardList(), by = {};
    for (const x of all) { const d = by[x.code] ||= { deck: x.code, cards: 0, due: 0 }; d.cards++; if (dueNow(x.card)) d.due++; }
    return {
      exams: exams().filter((x) => x.date >= ymd(new Date(Date.now() - 30 * DAY)) && open(x)).sort(nextFirst).slice(0, 15)
        .map((x) => ({ id: x.id, subject: x.subject, kind: x.kind || x.name, date: x.date, topics: (x.topics || []).length, done: (x.topics || []).filter((t) => t.done).length || undefined, planned: planned(x) || undefined })),
      marks: (marks()?.semesters || []).slice(-2).map((t) => ({ term: t.name, courses: (t.subjects || []).slice(0, 10).map((c) => ({ code: courseCode(c), grade: c.grade || undefined, parts: (c.components || []).slice(0, 8).map((p) => p.label + ' ' + (p.scored ?? '-') + '/' + (p.total ?? '-')) })) })),
      decks: Object.values(by).slice(0, 12),
      hardCards: all.filter((x) => !x.card.suspended && x.card.lapses >= 2).sort((a, b) => b.card.lapses - a.card.lapses).slice(0, 6)
        .map((x) => ({ id: x.card.id, deck: x.code, front: text(x.card.front, 100), back: text(x.card.back, 160) })),
      studyMinutesLast7Days: minutesSince(7),
      recentSessions: C.read('study_sessions_v1', []).filter((s) => !s.removed).sort((x, y) => y.start - x.start).slice(0, 8).map((s) => ({ id: s.id, subject: s.subject, date: ymd(new Date(s.start)), time: new Date(s.start).toTimeString().slice(0, 5), minutes: Math.round(s.durationSec / 60) })),
    };
  });

  // ---------- Notices ----------

  const planned = (x) => (C.read('todosState_v4', {}).todos || []).some((t) => String(t.examPlanId) === String(x.id) && !t.archived);
  // The marks part that waits for an exam's score, if one is clear.
  const waiting = (x) => {
    const role = x.kind === 'mid' ? 'mte' : x.kind === 'end' ? (x.mode === 'practical' ? 'practical' : 'ete') : /^ca[123]$/.test(x.kind) ? 'ca' : null;
    const hit = role && coursesOf(x.subject, marks()).at(-1);
    if (!hit || hit.course.grade) return false;
    const parts = (hit.course.components || []).filter((p) => (p.role || roleOf(p.label)) === role && (role !== 'ca' || fold(p.label) === x.kind));
    return parts.length === 1 && (parts[0].scored === null || parts[0].scored === undefined);
  };
  // An exam speaks up on home only in its last three days.
  const soon = (d, x, why, go) => d > 3 ? {} : { big: 95 - d, key: 'exam-' + x.id + x.date, say: [x.subject + ' ' + (KINDS[x.kind] || 'exam') + ' is ' + (d ? d > 1 ? 'in ' + d + ' days' : 'tomorrow' : 'today') + '.', why, go] };
  C.spot(() => {
    const out = [], all = exams().filter(open), week = minutesSince(7), seen = new Set();
    for (const x of all.filter((x) => x.date >= ymd()).sort(nextFirst)) {
      const d = daysTo(x.date), name = x.subject + ' ' + (KINDS[x.kind] || 'exam'), when = d ? 'in ' + d + (d > 1 ? ' days' : ' day') : 'today';
      if (d <= 10 && !(x.topics || []).length) out.push({ id: 'topics:' + x.id + x.date, app: 'study.exams', text: name + ' ' + when + ', no topics', fill: 'Topics for my ' + name + ': ', weight: 30 - d, ...soon(d, x, 'No topics added yet.', 'Add topics') });
      else if (d >= 1 && d <= 10 && !planned(x)) out.push({ id: 'plan:' + x.id + x.date, app: 'study.exams', text: name + ' ' + when + ', no plan', ask: 'Plan revision for my ' + name + ' (exam id ' + x.id + ')', weight: 28 - d, ...soon(d, x, 'There’s no plan for it yet.', 'Make a plan') });
      if (d <= 14 && !week[x.subject] && !seen.has(x.subject) && subjects().some((s) => s.code === x.subject)) out.push({ id: 'idle:' + x.id + x.date, app: 'study.today', text: 'No ' + x.subject + ' study this week, exam ' + when, ask: 'Put a ' + x.subject + ' study block in my free time today', weight: 25 - d });
      seen.add(x.subject);
    }
    for (const x of all.filter((x) => x.date < ymd() && daysTo(x.date) >= -21 && waiting(x))) out.push({ id: 'marks:' + x.id, app: 'study.marks', text: 'No marks for ' + x.subject + ' ' + KINDS[x.kind], fill: 'My ' + x.subject + ' ' + KINDS[x.kind] + ' marks are ', weight: 12 });
    const due = cardList().filter((x) => dueNow(x.card)).length;
    if (due >= 10) out.push({ id: 'cards:' + ymd(), app: 'study.cards', text: due + ' flashcards are due', open: 'flashcards', weight: 8 });
    return out;
  });

  // ---------- Bars ----------

  // One bar above each feature. Its node stays, since pages redraw inside their own hosts.
  const views = ['study', 'learn'];
  const place = (feature, options) => {
    const host = window.Study?.host?.(feature);
    if (!host) return;
    const bar = window.RavelAgent.bar({ views, ...options });
    bar.style.cssText = 'display:block;margin-bottom:18px';
    host.before(bar);
  };
  const mount = () => {
    place('F05', { app: 'study.exams', label: 'Tell Ravel about your exams', placeholder: 'Exams or a datesheet', tips: ['CSE205 mid term on 12 January at 10', 'Plan revision for my next exam', 'What do I need in the end term?'], tools: ['add_exams', 'edit_exam', 'delete_exam', 'add_topics', 'copy_topics', 'plan_exam', 'set_marks', 'marks_needed'] });
    place('F07', { app: 'study.marks', label: 'Tell Ravel your marks', placeholder: 'Marks or a result', tips: ['I got 22/30 in CSE205 mid term', 'What do I need for an A?'], tools: ['set_marks', 'set_grades', 'marks_needed'] });
    place('F08', { app: 'study.cards', label: 'Make flashcards with Ravel', placeholder: 'Notes for cards', tips: ['Cards from my notes', 'Make my hardest card easier'], tools: ['add_cards', 'split_card', 'start_plan'] });

    // Today keeps one input. The quick capture line stays a tap away.
    const capture = window.Study?.host?.('F01')?.querySelector('[data-f01="capture"]');
    if (!capture) return;
    const bar = window.RavelAgent.bar({ views, app: 'study', label: 'Tell Ravel about your study', placeholder: 'Plan or log study', tips: ['45 maths, 10 break, 45 physics', 'Rebuild the rest of my day', 'Where did my study time go?'] });
    const other = document.createElement('button');
    other.type = 'button'; other.className = 'fx-btn quiet small';
    const show = (on) => { capture.hidden = !on; other.textContent = on ? 'Hide quick capture' : 'Type without AI'; other.setAttribute('aria-expanded', String(on)); };
    other.onclick = () => { show(capture.hidden); if (!capture.hidden) capture.querySelector('input')?.focus(); };
    bar.style.cssText = 'display:block;margin:0 0 18px';
    window.Study.host('F01').querySelector('.f01-head').after(bar);
    capture.before(other);
    const settle = () => { if (window.RavelAgent.prefs().ok) { if (other.hidden) show(false); other.hidden = false; } else other.hidden = true; };
    other.hidden = true; settle();
    bar.addEventListener('focusout', settle); bar.addEventListener('click', () => setTimeout(settle));
  };
  window.RavelAgent?.ready.then(() => { if (window.Study?.host) mount(); });
})();
