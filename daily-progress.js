/**
 * daily-progress.js · the Progress view of the habit and sleep, for Daily
 *
 * window.DailyProgress = { mount(el, { which: 'habit' | 'sleep' }), refresh(), unmount() }
 *
 * Reads and writes zen_garden_data and zen_sleep_data in the shapes Habits uses.
 * Break rewards come from zen-rules.js. The page names the habit as the person did.
 */
(function () {
  'use strict';
  if (window.DailyProgress) return;

  var KEYS = { garden: 'zen_garden_data', sleep: 'zen_sleep_data' };
  var SLEEP_MIN = 4, SLEEP_MAX = 12;
  var QUOTES = {
    garden: [
      { text: "The urge is a wave. Let it rise, crest, and pass — do not paddle out to meet it.", attr: "— Recovery Wisdom" },
      { text: "Discipline is choosing between what you want now and what you want most.", attr: "— Abraham Lincoln" },
      { text: "A clear mind is the greatest wealth one can possess.", attr: "— Buddhist Wisdom" },
      { text: "Every craving you don't act on makes the next one weaker.", attr: "— Neuroscience of Habit" },
      { text: "Mastery is not about perfection. It's about persistence.", attr: "— Unknown" },
      { text: "The strongest oak was once a little nut that held its ground.", attr: "— Anonymous" },
      { text: "You are not fighting a habit. You are building a new self, one no today at a time.", attr: "— Recovery Wisdom" },
      { text: "The mind will bargain with you. Do not negotiate with a version of yourself you don't respect.", attr: "— Stoic Practice" },
      { text: "What you feed grows. What you starve fades.", attr: "— Ancient Proverb" },
      { text: "Willpower is a muscle — every rep in private is still a rep.", attr: "— Behavioral Science" },
    ],
    sleep: [
      { text: "Getting up on time is a promise you keep before anyone else is awake.", attr: "— Morning Practice" },
      { text: "The extra hour of sleep quietly steals the whole morning.", attr: "— Sleep Hygiene" },
      { text: "Discipline at night is discipline in the morning.", attr: "— Anonymous" },
      { text: "A short night well-timed beats a long one wasted.", attr: "— Chronobiology" },
      { text: "Your alarm is not the enemy. The snooze button is.", attr: "— Unknown" },
      { text: "Consistency in sleep is worth more than any single long night.", attr: "— Behavioral Science" },
      { text: "The body keeps the schedule you give it — give it a good one.", attr: "— Sleep Hygiene" },
      { text: "Rest is medicine. Too much of it becomes a different kind of tiredness.", attr: "— Anonymous" },
      { text: "Every morning you rise on time, you vote for who you want to be.", attr: "— Habit Science" },
      { text: "Recovery has a dose. More is not always better.", attr: "— Sleep Hygiene" },
    ]
  };
  var WARN = {
    garden: [
      "You had one task. You didn't follow through.",
      "Discipline lost. The garden wilts.",
      "Every slip feeds the habit. Break the cycle.",
      "You're stronger than this. Prove it tomorrow.",
      "The mind craves what harms it. Fight back.",
      "A moment of weakness. Don't let it become a pattern.",
      "You know this doesn't serve you. Reset.",
    ],
    sleep: [
      "You had one alarm. You slept through it.",
      "The morning is gone. Don't lose tomorrow too.",
      "Oversleeping steals hours you can't get back.",
      "Your bed is comfortable. Your goals don't care.",
      "A missed morning is a missed rep.",
      "You know this doesn't serve you. Reset.",
      "One long night. Don't make it a habit.",
    ]
  };

  var root = null, bare = false, which = 'garden';
  // More stays as it was left, and starts open inside a demo.

  var moreOpen = window.name.startsWith('hub-demo:') && !(window.HUB_DEMO && window.HUB_DEMO.trial);
  var view = {}, panel = null, nameDraft = null, limitDraft = null, undo = null, note = '', pop = false;

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { return ymd(new Date()); }
  function plural(n) { return n === 1 ? '' : 's'; }
  function limitOf(d) { return d.limit >= SLEEP_MIN && d.limit <= SLEEP_MAX ? d.limit : 7; }

  function load(id) {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEYS[id])); } catch (_) {}
    if (!d) return { days: {}, skipped: {}, journal: {}, startDate: today() };
    if (!d.days) d.days = {};
    if (!d.skipped) d.skipped = {};
    return d;
  }
  function save(id, d) { localStorage.setItem(KEYS[id], JSON.stringify(d)); }

  /* ── sums, as Habits counts them ── */

  function streakOf(data) {
    var n = 0, d = new Date();
    for (;;) {
      var key = ymd(d);
      if (data.days[key]) n++;
      else if (key !== today()) break;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function tended(data) { return Object.keys(data.days).filter(function (k) { return data.days[k]; }).sort(); }
  function bestOf(data) {
    var s = tended(data); if (!s.length) return 0;
    var best = 1, cur = 1;
    for (var i = 1; i < s.length; i++) {
      if ((new Date(s[i]) - new Date(s[i - 1])) / 86400000 === 1) { cur++; best = Math.max(best, cur); } else cur = 1;
    }
    return best;
  }
  function lastRunOf(data) {
    var s = tended(data), run = s.length ? 1 : 0;
    for (var i = s.length - 1; i > 0 && Math.round((new Date(s[i]) - new Date(s[i - 1])) / 86400000) === 1; i--) run++;
    return run;
  }

  /* ── changes, each with a way back ── */

  // Puts back one day's two marks and leaves every other field as it is now.
  function mark(date, to) {
    var id = which, key = KEYS[id], raw = localStorage.getItem(key), d = load(id);
    var had = { days: d.days[date], skipped: d.skipped[date] };
    delete d.days[date]; delete d.skipped[date];
    if (to === 'done') d.days[date] = true;
    if (to === 'skip') d.skipped[date] = true;
    save(id, d);
    var wrote = localStorage.getItem(key);
    undo = { id: id, text: to === 'done' ? 'Marked done.' : to === 'skip' ? 'Marked missed.' : 'Cleared.', run: function () {
      if (localStorage.getItem(key) === wrote) {
        if (raw === null) localStorage.removeItem(key); else localStorage.setItem(key, raw);
        return;
      }
      var now = load(id);
      ['days', 'skipped'].forEach(function (f) { if (had[f] === undefined) delete now[f][date]; else now[f][date] = had[f]; });
      save(id, now);
    } };
    pop = to === 'done';
    note = '';
    if (to === 'skip' && date === today()) {
      var run = streakOf(d), list = WARN[id];
      note = list[Math.floor(Math.random() * list.length)] + ' ' + (run > 0 ? run + '-day streak lost' : 'No streak to protect') + '.';
    }
  }
  function setField(id, field, value, text) {
    var was = load(id)[field];
    var write = function (v) { var d = load(id); if (v) d[field] = v; else delete d[field]; save(id, d); };
    write(value);
    undo = { id: id, text: text, run: function () { write(was); } };
    note = '';
  }
  function saveName() {
    if (nameDraft === null) return;
    var name = nameDraft.trim();
    nameDraft = null;
    if (name !== (load('garden').name || '')) setField('garden', 'name', name, 'Renamed.');
  }
  function saveNote(date, text) {
    var d = load(which);
    if (!d.journal) d.journal = {};
    d.journal[date] = text;
    save(which, d);
  }

  /* ── drawing ── */

  function plantHTML(streak, open) {
  const n = Math.min(streak, 14), leaves = n + (open && n < 14 ? 1 : 0);
  const top = 176 - (n ? 34 + leaves * 9.5 : 28), x = y => 120 + Math.sin((176 - y) / 30) * 9;
  let stem = 'M120 176';
  for (let y = 172; y > top; y -= 4) stem += `L${x(y).toFixed(1)} ${y}`;
  stem += `L${x(top).toFixed(1)} ${top}`;
  let out = '';
  for (let i = 0; i < leaves; i++) {
    const y = (n ? 162 : 154) - i * (158 - top) / Math.max(leaves, 1), side = i % 2 ? 1 : -1, len = n ? 34 - i * 1.1 : 26;
    out += `<path class="${i < n ? 'dp-leaf' : 'dp-leaf dp-next'}" transform="translate(${x(y).toFixed(1)} ${y.toFixed(1)}) scale(${side} 1) rotate(-24)" d="M0 0Q${len * .45} ${-len * .48} ${len} 0Q${len * .45} ${len * .48} 0 0Z"/>`;
  }
  const bloom = streak >= 30 ? `<circle class="dp-leaf" cx="${x(top).toFixed(1)}" cy="${top - 9}" r="9"/>` : '';
  const label = streak ? `A plant with ${n} ${n === 1 ? 'leaf' : 'leaves'}, one for each day of your run` : 'A seed waiting to grow';
  const height = Math.max(136, 216 - top);
  return `<svg class="dp-plant" viewBox="40 ${196 - height} 160 ${height}" preserveAspectRatio="xMinYMid meet" role="img" aria-label="${label}">
      <path class="dp-ground" d="M62 176Q120 170 178 176"/><path d="${stem}"/>${out}${bloom}
      ${streak ? '' : '<ellipse class="dp-leaf" cx="120" cy="177" rx="8" ry="5"/>'}
    </svg>`;
}


  function btn(act, text, cls, extra) { return '<button type="button" class="' + (cls || 'dp-quiet') + '" data-dp="' + act + '"' + (extra || '') + '>' + text + '</button>'; }

  function rewardsHTML() {
    if (!window.ZenRules) return '';
    var st = ZenRules.status(), adj = st.adj, rw = st.rituals, sleep = which === 'sleep';
    var own = sleep ? st.sleep : st, missWord = sleep ? 'oversleeping' : 'without your habit';
    var reward = function (t) { return t === 7 ? '+2h (1h free time + 1h on your first earned break)' : '+30 min free time'; };
    var penalty = function (t) { return t === 7 ? '−2h (free time gone + your first earned break cut by 1h)' : '−30 min free time'; };
    var title, lines = [];
    if (!st.enabled) {
      title = 'Break-time rewards are off';
      lines.push('Your habit and sleep streaks and your week in Care aren\'t changing your free time in Breaks.');
    } else if (adj.parts && adj.parts.length) {
      title = adj.kind === 'even' ? 'Reward and penalty cancel out today' : adj.kind === 'penalty' ? 'Break time is cut today' : 'Bonus break time today';
      adj.parts.forEach(function (p) { lines.push(p.applied ? esc(p.label) : '<s>' + esc(p.label) + '</s> — not added'); });
      if (adj.combined) lines.push('<i>' + esc(adj.combined) + '</i>');
    } else {
      title = 'Streak ' + own.streak;
      if (own.next) lines.push('Next reward: <b>' + own.next.at + '-day streak</b> in ' + own.next.inDays + ' day' + plural(own.next.inDays) + ' — ' + reward(own.next.tier));
      if (own.missRun > 0 && own.warn) lines.push(own.missRun + ' day' + plural(own.missRun) + ' ' + missWord + ' — ' + own.warn.at + ' in a row costs ' + penalty(own.warn.tier) + ', in ' + own.warn.inDays + ' day' + plural(own.warn.inDays));
      if (!lines.length) lines.push(sleep ? 'Stay within ' + limitOf(load('sleep')) + ' hours — every 3rd day earns break time, every 7th earns more.'
        : 'Keep tending your garden — every 3rd day earns break time, every 7th earns more.');
    }
    if (st.enabled && rw && rw.counted) {
      lines.push('Care this week: ' + rw.done + ' of ' + rw.counted + ' done (' + rw.pct + '%) — ' + (rw.toGo === 0 ? 'on track for the weekly reward' : rw.toGo + ' more for the weekly reward') +
        (rw.counts ? '' : ' (this week started before the rules, so it won\'t count)'));
    }
    return '<section class="dp-rewards"><div class="dp-split"><h3>' + title + '</h3>' +
      btn('rules', st.enabled ? 'On' : 'Off', 'dp-line', ' aria-pressed="' + st.enabled + '" aria-label="Break-time rewards and penalties"') + '</div>' +
      lines.map(function (l) { return '<p>' + l + '</p>'; }).join('') + '</section>';
  }

  function moreHTML(data, streak, best, total) {
    var sleep = which === 'sleep', now = new Date(), monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    var week = '';
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday); d.setDate(monday.getDate() + i);
      var k = ymd(d), state = data.days[k] ? 'done' : data.skipped[k] ? 'skip' : d > now && k !== today() ? 'future' : 'open';
      week += '<span class="dp-w dp-' + state + (k === today() ? ' dp-now' : '') + '" data-week="' + state + '"><i></i>' + 'MTWTFSS'[i] + '</span>';
    }
    var run = Math.max(streak, best);
    var miles = [['First Seed', 'Complete your first day', total >= 1], ['One Week', '7-day streak', run >= 7], ['Deep Roots', '30-day streak', run >= 30],
      ['Summit', '90-day streak', run >= 90], ['Full Bloom', '365 days total', total >= 365]];
    var list = QUOTES[which], q = list[now.getDate() % list.length];
    return rewardsHTML() +
      '<section><h3>Notes</h3><textarea data-note="' + today() + '" aria-label="Notes for today" placeholder="' +
        (sleep ? 'How did you sleep? What kept you up, or made you oversleep...' : 'How did today go?') + '">' + esc((data.journal || {})[today()] || '') + '</textarea><small>Only you can see this</small></section>' +
      '<section><h3>This week</h3><div class="dp-week">' + week + '</div>' +
        '<button type="button" class="dp-why" data-why="Look at the last weeks of my habit and sleep. When do I slip, is there a pattern with my study days, and what small thing could help?" hidden>When do I slip?</button></section>' +
      '<section><h3>Milestones</h3><ul>' + miles.map(function (m) {
        return '<li class="' + (m[2] ? 'dp-got' : '') + '"><span><b>' + m[0] + '</b> ' + m[1] + '</span><span aria-label="' + (m[2] ? 'Reached' : 'Not yet') + '">' + (m[2] ? '✦' : '○') + '</span></li>';
      }).join('') + '</ul></section>' +
      '<section><h3>Quote of the day</h3><p class="dp-quote">' + q.text + '</p><small>' + q.attr + '</small></section>';
  }

  function monthHTML(data) {
    var v = view[which], y = v.getFullYear(), m = v.getMonth(), t = today(), cells = '';
    for (var i = (new Date(y, m, 1).getDay() + 6) % 7; i > 0; i--) cells += '<span></span>';
    for (var d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++) {
      var k = ymd(new Date(y, m, d)), future = k > t, cls = 'dp-day';
      if (k === t) cls += ' today';
      if (future) cls += ' future';
      if (data.days[k]) cls += ' tended';
      else if (data.skipped[k]) cls += ' skipped';
      else if (k < t && k >= data.startDate) cls += ' missed';
      if (((data.journal || {})[k] || '').trim()) cls += ' noted';
      if (panel === k) cls += ' picked';
      var label = new Date(y, m, d).toLocaleDateString('en', { month: 'long', day: 'numeric' }) + (data.days[k] ? ', done' : data.skipped[k] ? ', missed' : '');
      cells += '<button type="button" class="' + cls + '" data-date="' + k + '" data-dp="day" aria-label="' + label + '"' + (future ? ' disabled' : '') + '>' + d + '</button>';
    }
    var title = v.toLocaleString('en', { month: 'long', year: 'numeric' });
    return '<div class="dp-month" role="group" aria-label="' + (which === 'sleep' ? 'Sleep Calendar' : 'Your month') + '"><div class="dp-nav">' +
      btn('prev', '←', 'dp-quiet', ' aria-label="Previous month"') + '<h3>' + title + '</h3>' + btn('next', '→', 'dp-quiet', ' aria-label="Next month"') + '</div>' +
      '<div class="dp-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<small>' + x + '</small>'; }).join('') + cells + '</div>' + dayHTML(data) + '</div>';
  }

  function dayHTML(data) {
    if (!panel) return '';
    var sleep = which === 'sleep', lim = limitOf(load('sleep')), done = !!data.days[panel], skipped = !!data.skipped[panel];
    var doneWord = sleep ? lim + 'h or less' : 'Done', skipWord = sleep ? 'Overslept' : "Didn't follow it";
    return '<div class="dp-panel" role="group" aria-label="Chosen day"><h3>' + new Date(panel + 'T12:00:00').toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }) + '</h3>' +
      '<p>Currently: ' + (skipped ? skipWord : done ? doneWord : 'Not logged') + '</p><div class="dp-btns">' +
      (done ? '' : btn('tend', sleep ? 'Slept ' + lim + 'h or less' : 'I did it', 'dp-line')) +
      (skipped ? '' : btn('skip', sleep ? 'Overslept' : "Didn't do it", 'dp-line')) +
      (done || skipped ? btn('clear', 'Clear') : '') + btn('close', 'Close') + '</div>' +
      '<textarea data-note="' + panel + '" aria-label="Reflection for this day" placeholder="Reflection for this day">' + esc((data.journal || {})[panel] || '') + '</textarea></div>';
  }

  function render() {
    if (!root) return;
    root.classList.toggle('dp-sleep', which === 'sleep');
    var sleep = which === 'sleep', data = load(which), lim = limitOf(load('sleep'));
    var streak = streakOf(data), best = bestOf(data), total = tended(data).length, last = streak ? 0 : lastRunOf(data);
    var done = !!data.days[today()], skipped = !!data.skipped[today()];
    var off = false;
    try { off = [].concat((JSON.parse(localStorage.getItem('hub_parts_v1')).off || {}).zen || []).indexOf('sleep') !== -1; } catch (_) {}

    var ask = '';
    if (sleep && (limitDraft !== null || !data.limit)) {
      var n = limitDraft !== null ? limitDraft : limitOf(data);
      ask = '<div class="dp-ask" role="group" aria-label="Sleep limit"><h3>How much sleep is best for you?</h3><p>A day counts when you sleep this long or less. Most adults need 7 to 9 hours.</p><div class="dp-btns">' +
        btn('less', '−', 'dp-line', ' aria-label="Less sleep"' + (n <= SLEEP_MIN ? ' disabled' : '')) + '<output aria-live="polite">' + n + ' h</output>' +
        btn('more', '+', 'dp-line', ' aria-label="More sleep"' + (n >= SLEEP_MAX ? ' disabled' : '')) +
        btn('limit-save', data.limit ? 'Save' : 'Set ' + n + ' hours', 'dp-line') + (data.limit ? btn('limit-cancel', 'Cancel') : '') + '</div></div>';
    }

    var title = streak ? '<em>' + streak + '</em> day' + plural(streak) + (sleep ? ' within ' + lim + 'h.' : ' in a row.') : last ? 'Pick it back up.' : 'Day one starts today.';
    var status = done ? (sleep ? 'Within ' + lim + ' hours today. Nice.' : 'Done for today.')
      : skipped ? (sleep ? 'You slept longer today. Tomorrow is a new day.' : 'Not today. Tomorrow is a new day.')
      : last ? 'Last run ' + last + ' day' + plural(last) + ', best ' + best + '. Your badges stay.'
      : sleep ? 'How did you sleep?' : 'Did you do it today?';

    var actions = (done ? btn('none', sleep ? '✓ Slept ' + lim + 'h or less' : '✓ Done today', 'dp-line', ' disabled')
      : btn('today-done', sleep ? 'I slept ' + lim + 'h or less' : 'I did it today', 'dp-main')) +
      (skipped ? '<span class="dp-missed">✕ ' + (sleep ? 'Overslept' : "Didn't do it") + '</span>'
        : done ? '' : btn('today-skip', sleep ? 'Overslept' : "Didn't do it"));

    var edit = sleep ? btn('limit', 'Change sleep hours')
      : nameDraft === null ? btn('rename', 'Rename', 'dp-quiet', ' aria-label="Rename this habit"')
      : '<input class="dp-newname" aria-label="Habit name" maxlength="30" placeholder="Your habit" value="' + esc(nameDraft) + '">';

    root.innerHTML = '<div class="dp-in">' + (bare ? '' : '<div class="dp-tabs" role="group" aria-label="Habit or sleep">' +
      btn('habit', 'Your habit', 'dp-tab', ' aria-pressed="' + !sleep + '"') +
      (off && !sleep ? '' : btn('sleep', 'Sleep', 'dp-tab', ' aria-pressed="' + sleep + '"')) + '</div>') +
      '<div class="dp-cols"><div class="dp-a">' + (bare ? '<p class="dp-title">' + (sleep ? '🌙 Sleep' : '🌱 ' + esc((data.name || '').trim() || 'Your habit')) + '</p>' : '') + ask + plantHTML(streak, !done && !skipped) +
      '<p class="dp-status">' + status + '</p><h2>' + title + '</h2><div class="dp-btns dp-actions">' + actions + '</div>' +
      '<div class="dp-toast" role="status">' + (note ? '<p>' + note + '</p>' : '') +
      (undo && undo.id === which ? '<span>' + undo.text + '</span>' + btn('undo', 'Undo') : '') + '</div></div>' +
      '<div class="dp-b">' + monthHTML(data) + '<p class="dp-totals">Best streak ' + best + ' · ' + total + ' day' + plural(total) + ' in total</p><div class="dp-btns">' + edit + '</div></div></div>' +
      '<details class="dp-more"' + (moreOpen ? ' open' : '') + '><summary>More</summary><div class="dp-sections">' +
      // zen-rules.js records its start date the first time it is asked, so More is drawn only once opened.
      (moreOpen ? moreHTML(data, streak, best, total) : '') + '</div></details></div>';
    if (pop) { root.querySelector('.dp-plant').classList.add('dp-pop'); pop = false; }

    root.querySelector('.dp-more summary').addEventListener('click', function (e) { e.preventDefault(); moreOpen = !moreOpen; render(); focus('.dp-more summary'); });
  }

  function focus(sel) { var x = root && root.querySelector(sel); if (x) x.focus({ preventScroll: true }); }

  function click(e) {
    var b = e.target.closest('[data-dp]'); if (!b || !root.contains(b)) return;
    var act = b.dataset.dp, sleep = load('sleep');
    if (act === 'habit' || act === 'sleep') { which = act === 'sleep' ? 'sleep' : 'garden'; panel = null; note = ''; limitDraft = nameDraft = null; }
    else if (act === 'today-done') mark(today(), 'done');
    else if (act === 'today-skip') mark(today(), 'skip');
    else if (act === 'day') panel = b.dataset.date;
    else if (act === 'tend') mark(panel, 'done');
    else if (act === 'skip') mark(panel, 'skip');
    else if (act === 'clear') mark(panel, null);
    else if (act === 'close') panel = null;
    else if (act === 'prev' || act === 'next') { view[which] = new Date(view[which].getFullYear(), view[which].getMonth() + (act === 'next' ? 1 : -1), 1); panel = null; }
    else if (act === 'undo') { undo.run(); undo = null; note = ''; }
    else if (act === 'rules') ZenRules.setEnabled(!ZenRules.enabled());
    else if (act === 'rename') nameDraft = load('garden').name || '';
    else if (act === 'limit') limitDraft = limitOf(sleep);
    else if (act === 'less' || act === 'more') limitDraft = Math.min(SLEEP_MAX, Math.max(SLEEP_MIN, (limitDraft !== null ? limitDraft : limitOf(sleep)) + (act === 'more' ? .5 : -.5)));
    else if (act === 'limit-save') { var n = limitDraft !== null ? limitDraft : limitOf(sleep); limitDraft = null; if (n !== sleep.limit) setField('sleep', 'limit', n, 'Sleep hours saved.'); }
    else if (act === 'limit-cancel') limitDraft = null;
    render();
    if (act === 'rename') { focus('.dp-newname'); root.querySelector('.dp-newname').select(); }
    else focus(act === 'day' ? '[data-date="' + panel + '"]' : '[data-dp="' + act + '"]');
  }
  function input(e) {
    if (e.target.classList.contains('dp-newname')) nameDraft = e.target.value;
    else if (e.target.dataset.note) saveNote(e.target.dataset.note, e.target.value);
  }
  function keydown(e) {
    if (!e.target.classList.contains('dp-newname')) return;
    if (e.key === 'Enter') e.target.blur();
    if (e.key === 'Escape') { nameDraft = null; render(); focus('[data-dp="rename"]'); }
  }
  // The tap that closes the name box still reaches its button before the redraw.
  function blur(e) { if (e.target.classList.contains('dp-newname') && nameDraft !== null) { saveName(); setTimeout(render, 150); } }

  function refresh() {
    var a = document.activeElement;
    if (root && !(a && root.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName))) render();
  }
  function stored(e) { if (e.key === KEYS.garden || e.key === KEYS.sleep || e.key === 'zen_rules_v1') refresh(); }

  function style() {
    if (document.getElementById('dp-style')) return;
    var s = document.createElement('style'); s.id = 'dp-style';
    s.textContent = `
.dp-root{--dp-accent:#fc947e;--dp-line:rgba(243,228,220,.1);--dp-dim:#c2b3ad;--dp-serif:ui-serif,"New York","Iowan Old Style",Palatino,serif;container:dp/inline-size;display:block;color-scheme:dark;color:#f3ebe5;font:15px/1.45 system-ui,-apple-system,sans-serif}
.dp-root *{box-sizing:border-box;letter-spacing:0;text-transform:none}
.dp-in{padding:0 0 20px}
.dp-root button{font:inherit;color:inherit;min-height:44px;min-width:44px;background:none;border:0;border-radius:999px;cursor:pointer;margin:0}
.dp-root button:disabled{cursor:default}
.dp-root :focus-visible{outline:2px solid var(--dp-accent);outline-offset:2px}
.dp-root h2,.dp-root h3,.dp-root p,.dp-root ul{margin:0;padding:0}
.dp-tabs,.dp-btns{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dp-root .dp-tab{border-radius:0;border-bottom:2px solid transparent;padding:0 8px;font-size:13px;color:var(--dp-dim)}
.dp-root .dp-tab[aria-pressed=true]{border-color:var(--dp-accent);color:#f3ebe5}
.dp-root .dp-quiet{color:var(--dp-dim);padding:0 14px}
.dp-root .dp-line{border:1px solid rgba(255,255,255,.2);padding:0 18px}
.dp-root .dp-main{background:var(--dp-accent);color:#0b0f18;font-weight:600;min-height:48px;padding:0 28px;font-size:14px}
.dp-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.dp-a,.dp-b{min-width:0}
.dp-plant{display:block;height:clamp(150px,44cqw,230px);width:auto;margin:0;overflow:visible;fill:none;stroke:var(--dp-accent);stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.dp-plant .dp-leaf{fill:color-mix(in srgb,var(--dp-accent) 26%,transparent)}
.dp-plant .dp-next{fill:none;stroke-dasharray:3 5}
.dp-plant .dp-ground{stroke:#8c7d7a}
.dp-pop{animation:dp-pop .6s ease-out;transform-origin:50% 100%}
@keyframes dp-pop{40%{transform:scale(1.07)}}
.dp-root h2{font:500 36px/1.08 var(--dp-serif);letter-spacing:-.025em;margin:0;color:#f3ebe5}
.dp-root h2 em{font-style:normal;color:var(--dp-accent)}
.dp-status{color:var(--dp-dim)}
.dp-root .dp-title{font-size:15px;font-weight:600;margin:0 0 14px}
.dp-root .dp-status{margin:16px 0 8px;font-size:14px}
.dp-actions{margin-top:18px}
.dp-missed{color:#e5928a;padding:0 12px}
.dp-toast{display:flex;flex-wrap:wrap;align-items:center;column-gap:4px;color:var(--dp-dim);font-size:13px}
.dp-toast p{width:100%}
.dp-nav,.dp-split{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dp-root h3{font:600 15px/1.3 system-ui,sans-serif;color:#f3ebe5}
.dp-root .dp-nav h3{font:500 20px var(--dp-serif)}
.dp-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px 0;justify-items:center;align-items:center}
.dp-grid small{font-size:13px;color:var(--dp-dim)}
.dp-root .dp-day{position:relative;width:100%;max-width:44px;min-width:0;height:44px;padding:0;border-radius:50%;border:1px solid transparent;font-size:13px}
.dp-root .dp-day.tended{background:color-mix(in srgb,var(--dp-accent) 30%,transparent)}
.dp-root .dp-day.skipped{background:rgba(229,146,138,.18);color:#f0b1aa}
.dp-root .dp-day.missed{color:var(--dp-dim)}
.dp-root .dp-day.today{border-color:var(--dp-accent)}
.dp-root .dp-day.picked{border-color:#f3ebe5}
.dp-root .dp-day.future{color:#8c7d7a}
.dp-day.noted::after{content:'';position:absolute;top:5px;right:7px;width:4px;height:4px;border-radius:50%;background:#c9b458}
.dp-root .dp-totals{font-size:13px;color:var(--dp-dim);margin:12px 0 0}
.dp-panel,.dp-ask{background:rgba(255,255,255,.045);border-radius:22px;padding:16px;margin:12px 0}
.dp-panel p,.dp-ask p{color:var(--dp-dim);font-size:13px;margin:4px 0 10px}
.dp-root textarea,.dp-root input{font:inherit;color:inherit;background:none;border:1px solid var(--dp-line);border-radius:14px;padding:10px 12px;width:100%;min-height:44px}
.dp-root textarea{min-height:80px;margin-top:10px;resize:vertical}
.dp-root .dp-newname{max-width:260px}
.dp-more{margin-top:16px;border-top:1px solid var(--dp-line)}
.dp-root .dp-more summary{min-height:52px;display:flex;align-items:center;cursor:pointer;color:var(--dp-dim);list-style:none}
.dp-more summary::-webkit-details-marker{display:none}
.dp-more summary::after{content:'＋';margin-left:8px}
.dp-more[open] summary::after{content:'−'}
.dp-sections{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:0 40px;text-align:left}
.dp-sections section{padding:18px 0;border-bottom:1px solid var(--dp-line);min-width:0}
.dp-sections p,.dp-sections small{display:block;font-size:13px;color:var(--dp-dim);margin-top:6px}
.dp-week{display:flex;justify-content:space-between;margin:12px 0;font-size:13px;color:var(--dp-dim)}
.dp-w{display:grid;justify-items:center;gap:6px}
.dp-w i{width:18px;height:18px;border-radius:50%;border:1px solid var(--dp-line)}
.dp-w.dp-done i{background:var(--dp-accent)}
.dp-w.dp-skip i{background:#a65f59}
.dp-w.dp-now{color:var(--dp-accent)}
.dp-sections ul{list-style:none;margin-top:6px}
.dp-sections li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;font-size:13px;color:var(--dp-dim)}
.dp-sections li.dp-got{color:#f3ebe5}
.dp-root .dp-sections .dp-quote{font:500 20px/1.35 var(--dp-serif);color:#f3ebe5}
@container dp (min-width:560px) and (max-width:899px){
.dp-a{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:32px;align-items:center}
.dp-a>.dp-title,.dp-a>.dp-ask,.dp-a>.dp-toast{grid-column:1/-1}
.dp-plant{grid-column:2;grid-row:2/span 3;height:290px}
.dp-root h2{font-size:60px}.dp-root .dp-status{font-size:17px;align-self:end}.dp-root .dp-actions{align-self:start}
.dp-b{padding:20px 24px;border-radius:28px;background:rgba(255,255,255,.045)}
.dp-root .dp-day{max-width:58px;height:58px;font-size:16px}
}
@container dp (min-width:900px){
.dp-cols{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:clamp(48px,6cqw,80px)}
.dp-plant{height:min(44vh,400px)}
.dp-root h2{font-size:clamp(52px,6cqw,76px)}
.dp-b{padding:20px 28px;border-radius:28px;background:rgba(255,255,255,.045);min-height:calc(100vh - 230px)}
.dp-root .dp-nav h3{font-size:24px}
.dp-root .dp-day{max-width:62px;height:62px;font-size:16px}
}
@media (prefers-reduced-motion:reduce){.dp-root *{animation:none!important;transition:none!important}}`;
    document.head.appendChild(s);
  }

  function unmount() {
    if (!root) return;
    saveName();
    var el = root; root = null;
    el.removeEventListener('click', click); el.removeEventListener('input', input);
    el.removeEventListener('keydown', keydown); el.removeEventListener('focusout', blur);
    window.removeEventListener('storage', stored);
    el.classList.remove('dp-root', 'dp-sleep'); el.innerHTML = '';
    undo = null; panel = null; note = ''; limitDraft = null;
  }
  function mount(el, opts) {
    unmount();
    style();
    root = el;
    bare = !!(opts && opts.bare);   // the page draws its own switch
    which = opts && opts.which === 'sleep' ? 'sleep' : 'garden';
    var n = new Date();
    view = { garden: new Date(n.getFullYear(), n.getMonth(), 1), sleep: new Date(n.getFullYear(), n.getMonth(), 1) };
    el.classList.add('dp-root');
    el.addEventListener('click', click); el.addEventListener('input', input);
    el.addEventListener('keydown', keydown); el.addEventListener('focusout', blur);
    window.addEventListener('storage', stored);
    if (opts && opts.edit) { if (which === 'sleep') limitDraft = limitOf(load('sleep')); else nameDraft = load('garden').name || ''; }
    render();
    if (opts && opts.edit) focus(which === 'sleep' ? '[data-dp="limit-save"]' : '.dp-newname');
  }

  window.DailyProgress = { mount: mount, refresh: refresh, unmount: unmount };
})();
