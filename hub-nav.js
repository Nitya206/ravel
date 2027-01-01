/**
 * hub-nav.js  ·  TRACKERS HUB — Unified Navigation Layer
 * Features:
 * • App Switcher pill  — jump between all 5 apps + hub
 * • Global Search pill — ⌘K spotlight across all apps
 */
(function () {
  'use strict';

  /* ─────────────────────────────────────────
     APP REGISTRY
  ───────────────────────────────────────── */
  const APPS = [
    {
      id: 'hub',
      file: 'index.html',
      label: 'Ravel',
      short: 'RAVEL',
      icon: '⬡',
      color: '#e2e8f0',
      rgb: '226,232,240',
    },
    {
      id: 'study',
      file: 'Study-Schedule-Pro.html',
      label: 'Study',
      short: 'STUDY',
      icon: '📚',
      color: '#45d09e',
      rgb: '69,208,158',
    },
    {
      id: 'proc',
      file: 'Procrastination-Hub.html',
      label: 'Breaks',
      short: 'BREAKS',
      icon: '⚡',
      color: '#35c6ef',
      rgb: '53,198,239',
    },
    {
      id: 'rituals',
      file: 'rituals-tracker.html',
      label: 'Daily',
      short: 'DAILY',
      icon: '🧴',
      color: '#fc947e',
      rgb: '252,148,126',
    },
    {
      id: 'shopping',
      file: 'Shopping-List.html',
      label: 'Money',
      short: 'MONEY',
      icon: '💰',
      color: '#fabb41',
      rgb: '250,187,65',
    },
  ];

  /* ─────────────────────────────────────────
     MERGED APP
     app.html keeps several apps open, each in its own frame. Inside it a
     switch is a message to app.html. Opened alone, a page navigates as usual.
  ───────────────────────────────────────── */
  const inShell = window.parent !== window && /^hub-app/.test(window.name);
  const toShell = (message) => window.parent.postMessage(message, '*');
  // The part of this page that a phone's keyboard leaves free. A page inside app.html is not told, so it asks app.html.
  // The window gets 'ravel-view' whenever that part changes.
  window.ravelView = () => {
    let view = window.visualViewport, above = 0;
    try { if (inShell) { view = window.parent.visualViewport; above = window.frameElement.getBoundingClientRect().top; } } catch { view = window.visualViewport; }
    if (!view) return { top: 0, height: innerHeight, covered: 0 };
    const top = Math.max(0, view.offsetTop - above), end = Math.min(innerHeight, view.offsetTop + view.height - above);
    return { top, height: Math.max(0, end - top), covered: innerHeight - view.height * view.scale };
  };
  if (!inShell) for (const kind of ['resize', 'scroll']) window.visualViewport?.addEventListener(kind, () => dispatchEvent(new Event('ravel-view')));

  // An app that still shows its sample opens in the Hub's practice copy. hub-demos.js keeps the list.
  function sampled(href) {
    if (window.hubGo) return '';
    try {
      const list = JSON.parse(localStorage.getItem('study_demos_v1')).sample;
      return Array.isArray(list) && list.includes(fileOf(href)) ? href.replace(/^\.\//, '') : '';
    } catch (_) { return ''; }
  }
  function goTo(href) {
    const sample = sampled(href);
    if (sample && currentId === 'hub' && window.hubDemos?.trial) { window.hubDemos.trial(sample); return; }
    if (sample) href = 'index.html#sample=' + sample;
    if (window.hubGo) window.hubGo(href);
    else if (inShell) toShell({ hub: 'open', href });
    else location.href = href;
  }
  window.hubOpen = goTo;
  // Tidy counts as empty until the person enters something in it.
  const OWN = ['study_subjects_v1', 'scheduleState_v4', 'todosState_v4', 'attendanceState_v1', 'exams_v1', 'marksState_v1', 'study_sessions_v1', 'studypro_v7_srs', 'studypro_v7_deadlines', 'quickNotes_v1', 'study_term_v1'];
  const full = (v) => Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.values(v).some(full);
  window.hubTidyEmpty = () => !OWN.some((k) => { const raw = localStorage.getItem(k); try { return full(JSON.parse(raw)); } catch (_) { return !!raw; } });
  // Opens the sample of this app alone. The other apps stay as they are.
  window.hubSample = () => {
    const file = APPS.find((a) => a.id === currentId).file;
    try {
      const v = JSON.parse(localStorage.getItem('study_demos_v1')) || {}, on = Array.isArray(v.sample) ? v.sample : [];
      localStorage.setItem('study_demos_v1', JSON.stringify({ v: 1, seen: {}, shut: {}, ...v, sample: [...new Set([...on, file])] }));
    } catch (_) { return; }
    goTo(file);
  };
  const fileOf = (href) => decodeURIComponent(href.split(/[?#]/)[0].replace(/^\.\//, ''));

  /* ─────────────────────────────────────────
     HIDDEN APPS
     A person can keep only the apps they use. Hiding never touches an app's
     data. The choice belongs to one device. index.html and app.html read the
     same key.
  ───────────────────────────────────────── */
  const HIDE_KEY = 'hub_apps_v1';
  function readHidden() {
    try { const v = JSON.parse(localStorage.getItem(HIDE_KEY)); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; }
  }
  // Daily joins the old Habits (zen) and Care (rituals). It counts as hidden only when both are saved.
  const savedList = () => [].concat(readHidden().hidden || []);
  function hiddenApps() {
    const list = savedList(), has = (id) => list.includes(id) && (id !== 'rituals' || list.includes('zen'));
    const known = APPS.filter((a) => a.id !== 'hub' && has(a.id)).map((a) => a.id);
    return known.length < APPS.length - 1 ? known : [];
  }
  const visibleApps = () => { const off = hiddenApps(); return APPS.filter((a) => a.id !== 'hub' && !off.includes(a.id)); };
  function saveHidden(hidden) {
    const { ask, ...rest } = readHidden();
    const daily = (id) => id === 'rituals' || id === 'zen', out = hidden.filter((id) => !daily(id));
    if (hidden.includes('rituals')) out.push('rituals', 'zen');
    else if (!hiddenApps().includes('rituals')) out.push(...savedList().filter(daily));
    try { localStorage.setItem(HIDE_KEY, JSON.stringify({ ...rest, v: 1, hidden: out })); } catch (_) {}
    appsChanged();
  }
  // At least one app is always left. Hiding the app on screen leads to the main window, which offers an undo.
  const HID_KEY = 'hub_just_hid';
  function hideApp(id, hide) {
    if (hide && id === currentId) {
      if (visibleApps().length < 2) return;
      try { sessionStorage.setItem(HID_KEY, id); } catch (_) {}
      saveHidden([...hiddenApps().filter((x) => x !== id), id]);
      closeSwitcher(true);
      goTo('index.html');
      return;
    }
    const off = hiddenApps().filter((x) => x !== id && (!hide || x !== currentId));
    saveHidden(hide && id !== currentId ? [...off, id] : off);
  }
  function appsChanged() {
    drawSwitcher();
    if (window.hubHideCards) window.hubHideCards();
    if (window.TrackersPush && window.TrackersPush.replan) window.TrackersPush.replan();
  }

  /* ─────────────────────────────────────────
     DETECT CURRENT APP
  ───────────────────────────────────────── */
  function detectApp() {
    let f = decodeURIComponent(location.pathname.split('/').pop() || '');
    // The sample's practice copy has no address of its own, so its name carries the file.
    if (/^(hub|tidy)-demo:/.test(window.name)) try { f = JSON.parse(window.name.slice(window.name.indexOf(':') + 1)).file || f; } catch (_) {}
    if (/Procrastination/i.test(f)) return 'proc';
    if (/Study/i.test(f)) return 'study';
    if (/zen|ritual/i.test(f)) return 'rituals';
    if (/shop/i.test(f)) return 'shopping';
    if (/Hub/i.test(f)) return 'hub';
    return 'hub';
  }

  const currentId = detectApp();
  const currentApp = APPS.find((a) => a.id === currentId) || APPS[0];

  /* ─────────────────────────────────────────
     PARTS OF AN APP
     Each entry is [id, name, selector]. A hidden part keeps its data, and the
     choice belongs to one device. Study's own sections have no selector,
     because Study hides those itself.
  ───────────────────────────────────────── */
  const PARTS_KEY = 'hub_parts_v1';
  const PARTS = {
    study: [
      ['schedule', 'Timetable'], ['todos', 'Tasks'], ['timer', 'Timer'], ['exams', 'Exams'], ['attendance', 'Attendance'], ['marks', 'Marks'],
      ['srs', 'Cards'], ['analytics', 'Progress'], ['logs', 'History'],
      ['today-next', 'Up next on Today', '[data-f01=queue]'], ['today-plan', 'Plan on Today', '[data-f01=plan]'], ['today-goal', 'Daily goal on Today', '[data-f01=goal]'],
      ['today-week', 'Last 7 days on Today', '.f01-week'], ['today-subjects', 'Subjects this week on Today', '[data-f01=trends]>:not(.f01-week)'],
    ],
    proc: [
      ['moods', 'Moods', '#bottom-nav [data-section=moodqueue]'], ['plan', 'Plan', '#bottom-nav [data-section=overview]'],
      ['dropped', 'Dropped', '#bottom-nav [data-section=graveyard]'], ['log', 'Session log', '#bottom-nav [data-section=sessionlog]'],
      ['mood-card', 'Mood card on Home', '#mood-widget-card'], ['time-card', 'Time card on Home', '#dash-budget-card'],
    ],
    rituals: [['week', 'Week', '[data-tab=week]'], ['stats', 'Rituals in Progress', '.kpis,.scard:not(.scard-open)'], ['sleep', 'Sleep', '[data-to=sleep]']],
    shopping: [['list', 'List', ".mtabs .tab[onclick*=\"'list'\"]"], ['goals', 'Goals', ".mtabs .tab[onclick*=\"'goals'\"]"], ['insights', 'Insights', ".mtabs .tab[onclick*=\"'insights'\"]"]],
  };
  const readParts = () => { try { const v = JSON.parse(localStorage.getItem(PARTS_KEY)); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } };
  // Sleep's choice stays saved under zen, where Daily's page reads it.
  const slot = (app, id) => (app === 'rituals' && id === 'sleep' ? 'zen' : app);
  function hiddenParts(app) {
    const known = PARTS[app] || [], saved = readParts().off || {};
    const off = known.map((x) => x[0]).filter((id) => [].concat(saved[slot(app, id)] || []).includes(id));
    let nav = {};
    if (app === 'study') try { nav = JSON.parse(localStorage.getItem('v8_nav_prefs')).off || {}; } catch (_) {}
    return known.filter(([id, , css]) => (css ? off.includes(id) : nav[id])).map((x) => x[0]);
  }
  function setPart(app, id, hide) {
    const part = (PARTS[app] || []).find((x) => x[0] === id);
    if (!part) return false;
    if (!part[2]) return window.Study.setup.section(id, !hide);
    const v = readParts(), at = slot(app, id), off = { ...v.off, [at]: [].concat((v.off || {})[at] || []).filter((x) => x !== id).concat(hide ? id : []) };
    try { localStorage.setItem(PARTS_KEY, JSON.stringify({ ...v, v: 1, off })); } catch (_) { return false; }
    drawParts();
    window.DailyProgress?.refresh();
    return true;
  }
  function drawParts() {
    const off = hiddenParts(currentId), css = (PARTS[currentId] || []).filter((x) => x[2] && off.includes(x[0])).map((x) => x[2]);
    let el = document.getElementById('hub-parts-css');
    if (!el) { if (!css.length) return; el = document.createElement('style'); el.id = 'hub-parts-css'; document.head.appendChild(el); }
    el.textContent = css.length ? css.map((x) => `:is(${x},#hub-parts#hub-parts#hub-parts)`).join(',') + '{display:none!important}' : ''; // The unused ids outrank a page's own !important.
  }
  drawParts();
  window.addEventListener('storage', (e) => { if (e.key === PARTS_KEY || e.key === null) drawParts(); });
  window.addEventListener('load', () => window.Study?.onRefresh?.([PARTS_KEY], drawParts));
  window.hubParts = { list: PARTS, hidden: hiddenParts, set: setPart, draw: drawParts };

  /* ─────────────────────────────────────────
     SECTION INDEXER  (localStorage)
  ───────────────────────────────────────── */
  /**
   * Given a DOM element, extract the navigation action it performs when clicked.
   * Returns { func: 'navigateTo', arg: 'library' } or null.
   *
   * Handles patterns across all tracker apps:
   *  • onclick="scrollToSection('scheduleSection')"  — Study-Schedule-Pro
   *  • data-section="library" + window.navigateTo   — Procrastination-Hub
   */
  function getNavAction(el) {
    // Explicit onclick with a single-argument nav call
    const onclick = el.getAttribute('onclick') || '';
    const m = onclick.match(/^(\w+)\s*\(\s*['"]([^'"]+)['"]\s*\)/);
    if (m) {
      const navFuncs = ['scrollToSection','navigateTo','showSection','showView',
                        'showTab','switchTab','switchTo','M','goTo'];
      if (navFuncs.includes(m[1])) return { func: m[1], arg: m[2] };
    }

    // data-section attribute + a known SPA nav function on window
    const sec = el.getAttribute('data-section');
    if (sec) {
      for (const fn of ['navigateTo','scrollToSection','showSection','showView']) {
        if (typeof window[fn] === 'function') return { func: fn, arg: sec };
      }
    }

    // data-tab / data-view
    const tab = el.getAttribute('data-tab') || el.getAttribute('data-view');
    if (tab) {
      for (const fn of ['switchTab','showTab','showView','navigateTo']) {
        if (typeof window[fn] === 'function') return { func: fn, arg: tab };
      }
    }

    return null;
  }

  /* ─────────────────────────────────────────
     PER-APP STATIC NAV MANIFESTS
     These define exactly what shows in search for each app.
     Each entry: { label, navFunc, navArg }
     navFunc/navArg are used to call window[navFunc](navArg) on navigation.

     MANIFEST_VERSION: bump this number whenever manifests change so stale
     localStorage caches are automatically cleared on next visit.
  ───────────────────────────────────────── */
  const MANIFEST_VERSION = 13; // bump to rebuild cached search indices

  const APP_NAV_MANIFEST = {
    proc: [
      { label: '📊 Dashboard',    navFunc: 'navigateTo', navArg: 'dashboard',   kind: 'section' },
      { label: '📚 Library',      navFunc: 'navigateTo', navArg: 'library',     kind: 'section' },
      { label: '🌀 Mood Queue',   navFunc: 'navigateTo', navArg: 'moodqueue',   kind: 'section' },
      { label: '🗺️ Overview',    navFunc: 'navigateTo', navArg: 'overview',    kind: 'section' },
      { label: '⚰️ Dropped',     navFunc: 'navigateTo', navArg: 'graveyard',   kind: 'section' },
      { label: '📋 Session Log',  navFunc: 'navigateTo', navArg: 'sessionlog',  kind: 'section' },
      { label: '⚙️ Settings',    navFunc: 'navigateTo', navArg: 'settings',    kind: 'section' },
      // Direct jump to Settings sub-sections (skips scrolling manually)
      { label: '⚙️ Settings — Behaviour', navFunc: 'navigateToSub', navArg: 'settings~settings-behaviour', kind: 'sub' },
      { label: '⚙️ Settings — Library',   navFunc: 'navigateToSub', navArg: 'settings~settings-library',   kind: 'sub' },
      { label: '⚙️ Settings — Tasks',     navFunc: 'navigateToSub', navArg: 'settings~settings-tasks',     kind: 'sub' },
      { label: '⚙️ Settings — Budget',    navFunc: 'navigateToSub', navArg: 'settings~settings-budget',    kind: 'sub' },
      { label: '⚙️ Settings — Data Export/Import', navFunc: 'navigateToSub', navArg: 'settings~settings-data', kind: 'sub' },
    ],
    rituals: [
      { label: '🕰️ Today',    navFunc: 'ritualsGo', navArg: 'today',    kind: 'section' },
      { label: '📅 Week',     navFunc: 'ritualsGo', navArg: 'week',     kind: 'section' },
      { label: '🧴 Rituals',  navFunc: 'ritualsGo', navArg: 'routines', kind: 'section' },
      { label: '📈 Progress', navFunc: 'ritualsGo', navArg: 'progress',   kind: 'section' },
    ],
    shopping: [
      { label: 'Today',   navFunc: 'setTab', navArg: 'today',    kind: 'section' },
      { label: 'List',    navFunc: 'setTab', navArg: 'list',     kind: 'section' },
      { label: 'Goals',   navFunc: 'setTab', navArg: 'goals',    kind: 'section' },
      { label: 'Insights', navFunc: 'setTab', navArg: 'insights', kind: 'section' },
      { label: 'History', navFunc: 'setTab', navArg: 'history',  kind: 'section' },
    ],
    // Zen Garden is a single scrollable page — no sub-sections to list,
    // so it's intentionally left out of APP_NAV_MANIFEST. The app picker
    // navigates straight to it instead of drilling into a fake list.
    study: [
      // v8 tabs (primary navigation)
      { label: '🏠 Today',          navFunc: 'v8GoTo', navArg: 'today',  kind: 'section' },
      { label: '📋 Plan (Schedule, Tasks, Timer, Exams, Attendance, Marks)', navFunc: 'v8GoTo', navArg: 'plan',   kind: 'section' },
      { label: '🧠 Review (Flashcards, Analytics, Logs)',    navFunc: 'v8GoTo', navArg: 'review', kind: 'section' },
      { label: '⋯ Settings tab', navFunc: 'v8GoTo', navArg: 'more', kind: 'section' },
      // Direct jump to sub-sections (skips the parent tab)
      { label: '📅 Schedule',    navFunc: 'v8GoToSub', navArg: 'plan~schedule',   kind: 'sub' },
      { label: '✅ Tasks',       navFunc: 'v8GoToSub', navArg: 'plan~todos',      kind: 'sub' },
      { label: '⏱️ Timer',       navFunc: 'v8GoToSub', navArg: 'plan~timer',      kind: 'sub' },
      { label: '🎯 Exams',       navFunc: 'v8GoToSub', navArg: 'plan~exams',      kind: 'sub' },
      { label: '📋 Attendance',  navFunc: 'v8GoToSub', navArg: 'plan~attendance', kind: 'sub' },
      { label: '🎓 Marks',       navFunc: 'v8GoToSub', navArg: 'plan~marks',      kind: 'sub' },
      { label: '🃏 Flashcards',  navFunc: 'v8GoToSub', navArg: 'review~srs',      kind: 'sub' },
      { label: '📊 Analytics',   navFunc: 'v8GoToSub', navArg: 'review~analytics',kind: 'sub' },
      { label: '📜 Logs',        navFunc: 'v8GoToSub', navArg: 'review~logs',     kind: 'sub' },
      { label: '⚙️ Settings',    navFunc: 'v8GoToSub', navArg: 'more~settings',   kind: 'sub' },
      // v8 quick actions
      { label: '▶ Start Top Suggestion',     navFunc: 'v8StartNow', navArg: null },
      { label: '⚡ Quick 25-min Session',    navFunc: 'v8Quick25',  navArg: null },
      { label: '🎯 Open Quick-Capture (/)',  navFunc: '__hub_focus_capture__', navArg: null },
      { label: '🃏 Review Due Cards',        navFunc: 'v7OpenReviewQueue', navArg: null },
      { label: '📅 Add Deadline',            navFunc: '__hub_add_deadline__', navArg: null },
      { label: '🔄 Refresh Smart Engine',    navFunc: 'v7Refresh', navArg: null },
    ],
  };

  // Static entries plus Study's SRS decks, read live so new subjects show up on their own
  function manifestFor(id) {
    const base = APP_NAV_MANIFEST[id] || [];
    if (id !== 'study') return base;
    let decks = [];
    try { decks = Object.keys(JSON.parse(localStorage.getItem('studypro_v7_srs')) || {}); } catch (_) {}
    return base.concat(decks.sort().map((d) => ({ label: '📚 ' + d + ' Deck', navFunc: 'v7OpenDeck', navArg: d })));
  }

  function buildSectionIndex() {
    const appManifest = manifestFor(currentId);

    // ── Apps with a static manifest: return curated list immediately ──
    if (appManifest && appManifest.length > 0) {
      const sections = appManifest.map((entry, i) => {
        // Entries with no navFunc rely on scrolling to a real DOM id — use
        // the manifest's own id when given, since 'hn-manifest-N' matches
        // nothing on the page.
        const id = entry.id || ('hn-manifest-' + i);
        const navAction = entry.navFunc ? { func: entry.navFunc, arg: entry.navArg } : null;
        return { label: entry.label, id, navAction, kind: entry.kind };
      });

      return sections.slice(0, 200);
    }

    // ── Study Schedule: scrape nav buttons only (they have onclick=scrollToSection) ──
    if (currentId === 'study') {
      const seen = new Set();
      const sections = [];
      // Only pick up actual nav items in #bottomNav — not headings from main content
      const navItems = document.querySelectorAll('#bottomNav [onclick], #bottomNav [data-section]');
      navItems.forEach((el) => {
        // Prefer aria-label (full name like "Dashboard") over .nav-label (short like "Home")
        const ariaLabel = el.getAttribute('aria-label');
        const labelEl = el.querySelector('.nav-label') || el.querySelector('span:last-child');
        const text = ariaLabel
          ? ariaLabel.trim()
          : labelEl
            ? labelEl.textContent.trim()
            : el.textContent.trim().replace(/\s+/g, ' ');
        if (!text || text.length < 2 || seen.has(text)) return;
        seen.add(text);
        if (!el.id) el.id = 'hn-study-nav-' + seen.size;
        const navAction = getNavAction(el);
        sections.push({ label: text, id: el.id, navAction });
      });
      return sections.slice(0, 200);
    }

    // ── Fallback for any other app ──
    const seen = new Set();
    const sections = [];
    // Only pick elements that have explicit nav actions — skip generic headings
    const candidates = document.querySelectorAll('[data-section],[data-tab],[role="tab"],[data-view]');
    candidates.forEach((el) => {
      const navAction = getNavAction(el);
      if (!navAction) return; // skip anything without a clear nav action
      const labelEl = el.querySelector('.nav-label') || el.querySelector('span:last-child');
      const text = labelEl
        ? labelEl.textContent.trim()
        : (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' '));
      if (!text || text.length < 2 || text.length > 80 || seen.has(text)) return;
      seen.add(text);
      if (!el.id) el.id = 'hn-fb-' + seen.size;
      sections.push({ label: text, id: el.id, navAction });
    });
    return sections.slice(0, 200);
  }

  function saveIndex() {
    try {
      const payload = { v: MANIFEST_VERSION, items: buildSectionIndex() };
      localStorage.setItem('hub-idx-' + currentId, JSON.stringify(payload));
    } catch (_) {}
  }

  /** Load proc library series from phub_library localStorage key */
  function loadProcLibrarySections(procApp) {
    const sections = [];
    try {
      const raw = localStorage.getItem('phub_library');
      if (!raw) return sections;
      const library = JSON.parse(raw);
      if (!Array.isArray(library)) return sections;

      // Type icons for media types
      const typeIcon = { anime: '📺', manga: '📚', manhwa: '🖼️', show: '🎬', movie: '🎥', novel: '📖', lightnovel: '📘' };

      library.forEach(function(item) {
        if (!item || !item.id || !item.title) return;
        const icon = typeIcon[item.type] || '📂';
        const status = item.status === 'completed' ? ' ✓' : item.status === 'watching' ? ' ▶' : '';
        sections.push({
          label: icon + ' ' + item.title + status,
          id: '',
          app: procApp,
          navAction: { func: 'navigateTo', arg: 'detail~' + item.id }
        });
      });
    } catch (_) {}
    return sections;
  }

  // A name without the picture in front of it or the mark behind it.
  const bare = (t) => String(t ?? '').replace(/^[^\p{L}\p{N}<("'#]+/u, '').replace(/\s[✓▶]$/u, '') || String(t ?? '');
  const safe = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

  // Open tasks and coming exams, so any app can find them. Inside Study its own search brings them.
  function loadStudyRecords(app) {
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } };
    const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const list = (v) => (Array.isArray(v) ? v : []).filter(Boolean);
    return [
      ...list(read('todosState_v4')?.todos).filter((t) => t.id != null && t.task && !t.completed && !t.archived && !t.notDone).map((t) => ({ label: String(t.task), note: 'Task', id: 'open=task:' + encodeURIComponent(t.id), app, navAction: null })),
      ...list(read('exams_v1')).filter((x) => x.id != null && x.name && x.date >= today).map((x) => ({ label: [x.subject, x.name].filter(Boolean).join(' '), note: 'Exam', id: 'open=exam:' + encodeURIComponent(x.id), app, navAction: null })),
    ];
  }

  function loadAllIndices() {
    const out = [];
    APPS.forEach((app) => {
      if (app.id === 'hub' || (app.id !== currentId && hiddenApps().includes(app.id))) return;
      let hasValidIndex = false;
      try {
        const raw = localStorage.getItem('hub-idx-' + app.id);
        if (raw) {
          const stored = JSON.parse(raw);
          // Support both old format (plain array) and new versioned format ({ v, items })
          const version = stored.v || 0;
          const items   = Array.isArray(stored) ? stored : (stored.items || []);
          // Bust stale cache if version is outdated
          if (version >= MANIFEST_VERSION && Array.isArray(items) && items.length > 0) {
            items.forEach((s) => out.push({ ...s, app }));
            hasValidIndex = true;
          } else if (version < MANIFEST_VERSION) {
            // Remove stale entry so it gets rebuilt next time
            try { localStorage.removeItem('hub-idx-' + app.id); } catch (_) {}
          }
        }
      } catch (_) {}
      
      // Fallback: use the static manifest so unvisited apps are still searchable
      if (!hasValidIndex) {
        const manifest = manifestFor(app.id);
        if (manifest && manifest.length > 0) {
          manifest.forEach((entry) => {
            const navAction = entry.navFunc ? { func: entry.navFunc, arg: entry.navArg } : null;
            out.push({ label: entry.label, id: entry.id || '', app, navAction, kind: entry.kind });
          });
        } else {
          out.push({ label: app.label, id: '', app, navAction: null });
        }
      }

      if (app.id === 'study' && currentId !== 'study') out.push(...loadStudyRecords(app));

      // For proc: always inject library series on top of nav sections (dynamic, from localStorage)
      if (app.id === 'proc') {
        const seriesSections = loadProcLibrarySections(app);
        seriesSections.forEach((s) => out.push(s));
      }
    });
    return out;
  }

  /* ─────────────────────────────────────────
     CSS
  ───────────────────────────────────────── */
  const ACCENT = currentApp.color;
  const ACCENT_RGB = currentApp.rgb;
  if (currentId !== 'study') document.documentElement.classList.add('hn-own', 'hn-for-' + currentId);

  // The place of the icon in each app's own Apps button.
  const APPS_BUTTON = '.hn-injected[aria-label="Apps"],.hn-apps-btn .bn-icon-wrap,[data-hub="switch"] .k,[data-hub="switch"]:not(:has(.k)),.hubnav-btn[onclick*="hubNavSwitch"] .hubnav-btn-icon,.icon-chip[onclick*="hubNavSwitch"]';
  const U_MARK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'%3E%3Crect x='2.5' y='2.5' width='19' height='19' rx='5.5'/%3E%3Cpath d='M8 7.5v5a4 4 0 0 0 8 0v-5'/%3E%3C/svg%3E")`;
  const css = /* css */ `
  #hn-root *{box-sizing:border-box;margin:0;padding:0}
  #hn-root,#hn-search-overlay{font-family:'Space Grotesk','Inter',system-ui,sans-serif}

  /* ── ROOT ──
     One capsule (like Study's bottom nav pill) instead of two separate
     floating buttons — sits top-right, out of the way of page content,
     rather than bottom-right where it used to crowd shorter pages. */
  #hn-root{
    position:fixed;top:calc(20px + env(safe-area-inset-top,0px));right:20px;z-index:2147483640;
    display:flex;align-items:stretch;
    border-radius:100px;
    border:1px solid rgba(255,255,255,.1);
    background:rgba(8,10,18,.88);
    backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);
    box-shadow:0 4px 28px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.04);
    overflow:hidden;
  }
  #hn-root .hn-divider{width:1px;align-self:stretch;margin:8px 0;background:rgba(255,255,255,.1);flex-shrink:0;}

  /* ── PILL SEGMENT ── */
  .hn-pill{
    display:flex;align-items:center;gap:8px;
    height:38px;padding:0 15px;
    color:rgba(255,255,255,.65);font-size:12px;font-weight:500;letter-spacing:.04em;
    cursor:pointer;user-select:none;white-space:nowrap;
    transition:color .2s,background .2s;
    -webkit-tap-highlight-color:transparent;
    touch-action:manipulation;
  }
  .hn-pill:hover{
    color:#fff;background:rgba(${ACCENT_RGB},.14);
  }
  .hn-pill:active{background:rgba(${ACCENT_RGB},.22);}
  .hn-pill svg,.hn-pill-icon{width:14px;height:14px;flex-shrink:0;opacity:.8;}

  /* ── SWITCHER POPUP ── */
  .hn-sw-wrap{position:relative;display:flex;}

  #hn-sw-popup{
    position:fixed;z-index:2147483641;
    min-width:270px;
    max-height: calc(100vh - 40px);
    overflow-y: auto;
    background:rgba(8,10,18,.94);
    border:1px solid rgba(255,255,255,.09);
    border-radius:18px;padding:8px;
    backdrop-filter:blur(28px);-webkit-backdrop-filter:blur(28px);
    box-shadow:0 24px 64px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.04);
    opacity:0;transform:translateY(6px) scale(.97);pointer-events:none;
    transition:opacity .18s ease,transform .22s cubic-bezier(.34,1.56,.64,1);
    scrollbar-width: none;
  }
  #hn-sw-popup::-webkit-scrollbar { display: none; }
  #hn-sw-popup.hn-open{opacity:1;transform:translateY(0) scale(1);pointer-events:all;}
  /* Closed: out of the Tab order once the fade ends (inert does this too where supported). */
  #hn-sw-popup:not(.hn-open){visibility:hidden;transition:opacity .18s ease,transform .22s cubic-bezier(.34,1.56,.64,1),visibility 0s linear .22s;}

  /* ── PROC BOTTOM-NAV INJECTED ITEMS ── */
  .hn-bn-sep{
    width:1px;height:22px;
    background:rgba(100,160,255,0.18);
    margin:0 3px;flex-shrink:0;align-self:center;
  }
  .hn-bn-item{
    position:relative;
    width:42px;height:42px;
    border-radius:100px;
    display:flex;align-items:center;justify-content:center;
    cursor:pointer;
    transition:transform 240ms cubic-bezier(.34,1.56,.64,1),background 180ms ease;
    color:rgba(255,255,255,.5);
  }
  .hn-bn-item:hover{
    background:rgba(0,217,245,0.1);color:rgba(0,217,245,0.9);
    transform:scale(1.1);
  }
  .hn-bn-item:active{transform:scale(.93);}
  .hn-bn-item .hn-bn-wrap{
    position:absolute;inset:0;border-radius:inherit;
    overflow:hidden;display:flex;align-items:center;justify-content:center;
    pointer-events:none;
  }
  .hn-bn-tip{
    position:absolute;bottom:calc(100% + 8px);left:50%;
    transform:translateX(-50%);
    background:rgba(8,10,20,.92);border:1px solid rgba(255,255,255,.1);
    color:rgba(255,255,255,.8);font-size:10px;font-weight:500;letter-spacing:.04em;
    padding:4px 9px;border-radius:7px;white-space:nowrap;
    pointer-events:none;opacity:0;
    transition:opacity .15s ease,transform .15s ease;
    transform:translateX(-50%) translateY(4px);
    font-family:'Space Grotesk','Inter',sans-serif;
  }
  .hn-bn-item:hover .hn-bn-tip{opacity:1;transform:translateX(-50%) translateY(0);}

  .hn-sw-divider{height:1px;background:rgba(255,255,255,.06);margin:5px 4px;}
  .hn-sw-section-label{
    font-size:11px;color:rgba(255,255,255,.62);
    font-family:'Inter','Space Grotesk',system-ui,sans-serif;
    padding:4px 12px 2px;
  }

  .hn-app-row{
    display:flex;align-items:center;gap:11px;
    padding:9px 12px;border-radius:12px;
    cursor:pointer;text-decoration:none;
    color:rgba(255,255,255,.75);
    transition:background .12s,color .12s;
  }
  .hn-app-row:hover{background:rgba(255,255,255,.06);color:#fff;}
  .hn-app-row.hn-current{background:rgba(255,255,255,.04);cursor:default;pointer-events:none;}
  .hn-app-name{flex:1;font-size:12.5px;font-weight:500;}
  .hn-app-tag{
    text-transform:uppercase;
    font-size:10.5px;letter-spacing:.08em;font-family:'JetBrains Mono',monospace;
    padding:2px 7px;border-radius:5px;
    background:rgba(255,255,255,.08);color:rgba(255,255,255,.66);
  }
  /* An app's logo is the same in every app and in search, so it is found at a glance. */
  .hn-glyph{display:block;flex:none;box-sizing:border-box;width:32px;height:32px;padding:7px;border-radius:9px;background:var(--app);color:#0b0f18;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12);}
  .hn-dot,.hn-picker-card .hn-r-ico{display:none;}
  @media(max-width:700px){#bottom-nav>.hn-apps-btn{order:-1;}}
  .hn-app-line{display:flex;align-items:center;gap:4px;}
  .hn-app-line>.hn-app-row{flex:1;min-width:0;}
  .hn-app-line>button{
    flex:none;min-width:58px;min-height:32px;padding:0 10px;border-radius:9px;cursor:pointer;
    border:1px solid transparent;background:transparent;color:rgba(255,255,255,.66);
    font:500 11.5px/1 'Inter','Space Grotesk',system-ui,sans-serif;
  }
  .hn-app-line>.hn-demos{flex:1;text-align:left;}
  .hn-app-line>button:hover{background:rgba(255,255,255,.08);color:#fff;}
  .hn-app-line>button:focus-visible,.hn-app-row:focus-visible{outline:2px solid ${ACCENT};outline-offset:-2px;}
  .hn-off>.hn-app-row{cursor:default;color:rgba(255,255,255,.6);}
  .hn-off>.hn-app-row:hover{background:none;}
  .hn-off>button{border-color:rgba(255,255,255,.2);color:#fff;}
  @media(pointer:coarse){.hn-app-line>button{min-height:44px;}}
  #hn-hid{position:fixed;z-index:2147483600;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;align-items:center;gap:6px;box-sizing:border-box;max-width:calc(100vw - 24px);padding:6px 6px 6px 18px;border:1px solid var(--hn-line,#303748);border-radius:16px;background:var(--hn-bg,#12151d);color:var(--hn-ink,#e7e9ee);box-shadow:0 14px 40px rgba(0,0,0,.45);font:500 14px/1.3 var(--hn-font,system-ui,sans-serif);}
  #hn-hid button{min-width:64px;min-height:44px;padding:0 12px;border:0;border-radius:11px;background:none;color:var(--hn-go,#8fb4ff);font:600 14px/1 var(--hn-font,system-ui,sans-serif);cursor:pointer;}
  #hn-hid button:hover{background:rgba(140,160,200,.14);}
  #hn-hid button:focus-visible{outline:2px solid var(--hn-go,#8fb4ff);outline-offset:-2px;}

  /* With every other app hidden, the Apps button shows a U. It opens the same menu.
     An !important rule in the first layer beats each app's own styles. */
  @layer reset {
    .hn-solo :is(${APPS_BUTTON}){font-size:0!important;}
    .hn-solo :is(${APPS_BUTTON})>svg{display:none!important;}
    .hn-solo :is(${APPS_BUTTON})::before{
      content:''!important;display:block!important;flex:none!important;width:20px!important;height:20px!important;background:currentColor!important;
      -webkit-mask:${U_MARK} center/contain no-repeat!important;mask:${U_MARK} center/contain no-repeat!important;
    }
  }

  .hn-current .hn-app-tag{background:rgba(${ACCENT_RGB},.12);color:${ACCENT};}

  /* ── EACH APP'S OWN LOOK ──
     The Apps menu, the search, and the sync and notification windows take the colours and type of the app they open in.
     The study app sets its own in appsmenu.css, for light and dark. */
  .hn-for-hub{--hn-bg:radial-gradient(90% 70% at 12% 0,rgba(79,142,247,.2),transparent 70%),radial-gradient(70% 60% at 95% 100%,rgba(74,222,128,.1),transparent 70%),#080b14;--hn-ink:#e8eef8;--hn-soft:#b9c5da;--hn-line:rgba(143,180,255,.24);--hn-go:#8fb4ff;--hn-goink:#060810;--hn-font:'Space Grotesk',system-ui,sans-serif;--hn-title:600 18px/1.4 'Space Grotesk',system-ui,sans-serif;--hn-r:20px;--hn-ir:12px;}
  .hn-for-proc{--hn-bg:radial-gradient(80% 60% at 100% 0,rgba(168,85,247,.24),transparent 70%),radial-gradient(70% 60% at 0 100%,rgba(0,229,255,.14),transparent 70%),#08081a;--hn-ink:#eef0ff;--hn-soft:#b4bfe6;--hn-line:rgba(100,200,255,.3);--hn-go:#00e5ff;--hn-goink:#06060f;--hn-font:'JetBrains Mono',ui-monospace,monospace;--hn-title:800 16px/1.4 'Orbitron',sans-serif;--hn-r:10px;--hn-ir:6px;}
  .hn-for-rituals{--hn-bg:linear-gradient(160deg,rgba(227,167,154,.13),transparent 50%),#170f13;--hn-ink:#f3ebe5;--hn-soft:#c2b3ad;--hn-line:rgba(243,228,220,.2);--hn-go:#e3a79a;--hn-goink:#1b1013;--hn-font:'Manrope',system-ui,sans-serif;--hn-title:italic 500 26px/1.15 'Cormorant Garamond',Georgia,serif;--hn-r:22px;--hn-ir:14px;}
  .hn-for-shopping{--hn-bg:linear-gradient(160deg,rgba(242,184,75,.08),transparent 45%),#12151d;--hn-ink:#e7e9ee;--hn-soft:#a9b1c2;--hn-line:#303748;--hn-go:#f2b84b;--hn-goink:#17120a;--hn-font:'DM Sans',system-ui,sans-serif;--hn-title:700 18px/1.3 'DM Sans',system-ui,sans-serif;--hn-r:16px;--hn-ir:10px;}
  .hn-own :is(#hn-sw-popup,#hn-search-box,.tsync-card,.tpush-card){background:var(--hn-bg);border:1px solid var(--hn-line);border-radius:var(--hn-r);color:var(--hn-ink);font-family:var(--hn-font);backdrop-filter:none;-webkit-backdrop-filter:none;}
  .hn-own #hn-search-overlay{font-family:var(--hn-font);}
  .hn-own .hn-sw-divider{background:var(--hn-line);}
  .hn-own .hn-app-row{min-height:46px;box-sizing:border-box;padding:6px 8px;border-radius:var(--hn-ir);color:var(--hn-ink);}
  .hn-own .hn-app-name{font-size:14px;}
  .hn-own .hn-app-row.hn-current{background:color-mix(in srgb,var(--hn-go) 12%,transparent);}
  .hn-own :is(.hn-app-row:not(.hn-current):hover,.hn-app-line>button:hover,.hn-result:hover,.hn-result.hn-focused){background:color-mix(in srgb,var(--hn-go) 10%,transparent);color:var(--hn-ink);}
  .hn-own .hn-app-tag{padding:0 6px;background:none;color:var(--hn-soft);font:500 12px/1 var(--hn-font);letter-spacing:0;text-transform:none;}
  .hn-own .hn-current .hn-app-tag{color:var(--hn-go);}
  .hn-own .hn-app-line>button{border-radius:var(--hn-ir);color:var(--hn-soft);font:500 12.5px/1 var(--hn-font);}
  .hn-own .hn-off>button{border-color:var(--hn-line);color:var(--hn-go);}
  .hn-own :is(.hn-app-line>button,.hn-app-row):focus-visible{outline-color:var(--hn-go);}
  .hn-own .hn-sw-section-label{color:var(--hn-soft);font-family:var(--hn-font);}
  .hn-own #hn-s-inputrow{border-bottom-color:var(--hn-line);}
  .hn-own #hn-s-inputrow svg{color:var(--hn-go);}
  .hn-own #hn-s-input{border:0!important;background:none!important;box-shadow:none!important;color:var(--hn-ink);font-family:var(--hn-font);}
  .hn-own #hn-s-input::placeholder{color:var(--hn-soft);}
  .hn-own :is(#hn-s-esc,.hn-s-hint kbd){border-color:var(--hn-line);color:var(--hn-soft);font-family:var(--hn-font);}
  .hn-own :is(.hn-r-group-label,.hn-r-app,.hn-s-hint,.hn-s-empty,.hn-s-empty strong,.hn-r-back-arrow){color:var(--hn-soft)!important;font-family:var(--hn-font);letter-spacing:0;text-transform:none;}
  .hn-own .hn-r-group-label{font-size:12.5px;}
  .hn-own .hn-r-app{font-size:12px;opacity:1;}
  .hn-own .hn-result{border-radius:var(--hn-ir);}
  .hn-own .hn-r-label{color:var(--hn-ink);font-size:14px;}
  .hn-own #hn-s-footer{border-top-color:var(--hn-line);}
  .hn-own :is(.tsync-title,.tpush-h){font:var(--hn-title);color:var(--hn-ink);}
  .hn-own :is(.tsync-body,.tsync-or,.tsync-note,.tpush-sub,.tpush-row small){color:var(--hn-soft);}
  .hn-own .tsync-body b{color:var(--hn-ink);}
  .hn-own :is(.tsync-input,.tpush-num){border-color:var(--hn-line);border-radius:var(--hn-ir);font-family:inherit;}
  .hn-own .tsync-input:focus{border-color:var(--hn-go);}
  .hn-own :is(.tsync-btn,.tpush-btn){border-color:var(--hn-line);border-radius:var(--hn-ir);color:var(--hn-ink);}
  .hn-own .tsync-btn.tsync-danger{color:#ff8fa6;}
  .hn-own :is(.tsync-btn.tsync-primary,.tpush-btn.primary){border-color:transparent;background:var(--hn-go);color:var(--hn-goink);font-weight:600;}
  .hn-own .tpush-row{border-color:var(--hn-line);}
  .hn-own .tpush-sw[data-on="1"]{background:var(--hn-go);}

  /* ── CHOOSE APPS (hub) ── */
  .hn-choose{
    display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;margin-left:8px;padding:0 16px;border-radius:100px;cursor:pointer;
    border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:rgba(255,255,255,.78);
    font:500 12px/1 'Space Grotesk','Inter',system-ui,sans-serif;white-space:nowrap;
  }
  @media(pointer:coarse){.hn-choose{min-height:44px;}}
  @media(max-width:560px){.hn-choose{width:44px;margin-left:4px;padding:0;}.hn-choose span{display:none;}}
  .hn-choose:hover{background:rgba(255,255,255,.1);color:#fff;}
  .hn-chooser{
    box-sizing:border-box;width:min(480px,calc(100vw - 20px));max-height:calc(100dvh - 24px);margin:auto;padding:24px;overflow:auto;
    border:1px solid var(--rv-line,rgba(255,255,255,.09));border-radius:28px;background:#15181d;color:var(--rv-ink,#f1eeea);
    font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
  }
  .hn-chooser::backdrop{background:rgba(4,6,12,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}
  .hn-choose{position:relative;}
  html:has(.tsync-hubdot[data-s=error]) .hn-choose::after{content:'';position:absolute;top:3px;right:3px;width:9px;height:9px;border-radius:50%;background:#ff6b8a;}
  .hn-chooser h2{outline:none;margin:0 0 8px;font:500 28px/1.12 var(--rv-serif,Georgia,serif);letter-spacing:-.02em;color:inherit;}
  .hn-chooser p{margin:0;font-size:14px;line-height:1.5;color:var(--rv-ink-2,#b9b6b8);}
  .hn-choices{display:grid;gap:8px;margin:18px 0 14px;}
  .hn-choices button{
    display:flex;align-items:center;gap:14px;width:100%;min-height:64px;padding:10px 14px;border-radius:20px;cursor:pointer;text-align:left;
    border:1px solid transparent;background:rgba(255,255,255,.045);color:inherit;font:inherit;
  }
  .hn-choices button:hover{background:rgba(255,255,255,.07);}
  .hn-choices button>span{flex:1;min-width:0;}
  .hn-choices b{display:block;font-size:15px;font-weight:600;}
  .hn-choices small{display:block;font-size:13px;line-height:1.4;color:var(--rv-ink-2,#b9b6b8);}
  .hn-glyph.hn-mark{padding:0;border-radius:0;box-shadow:none;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1024 1024'%3E%3Cdefs%3E%3ClinearGradient id='a' gradientUnits='userSpaceOnUse' x1='34.000092884984795' y1='-159.9696552432068' x2='477.7051780322962' y2='-556.4848089993576'%3E%3Cstop offset='0' stop-color='%23ff3d6e'/%3E%3Cstop offset='0.5' stop-color='%23ff6a45'/%3E%3Cstop offset='1' stop-color='%23ffb04d'/%3E%3C/linearGradient%3E%3ClinearGradient id='h' gradientUnits='userSpaceOnUse' x1='-211.19934100317482' y1='-325.3399200303726' x2='49.6' y2='161.20000000000002'%3E%3Cstop offset='0' stop-color='%23ffffff'/%3E%3Cstop offset='1' stop-color='%23e9e2d6'/%3E%3C/linearGradient%3E%3ClinearGradient id='s' gradientUnits='userSpaceOnUse' x1='34.000092884984795' y1='-159.9696552432068' x2='184.8598218350707' y2='-294.78480752029805'%3E%3Cstop offset='0' stop-color='%233a0d10' stop-opacity='0.75'/%3E%3Cstop offset='1' stop-color='%233a0d10' stop-opacity='0'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cg transform='translate(512 512) scale(1.2271) translate(-133.3 216.2)'%3E%3Cpath d='M34 -160C226.2 -272.6 408.7 -426.6 477.7 -556.5' fill='none' stroke='url(%23a)' stroke-width='126' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M34 -160C226.2 -272.6 408.7 -426.6 477.7 -556.5' fill='none' stroke='url(%23s)' stroke-width='126' stroke-linecap='butt' stroke-linejoin='round'/%3E%3Cpath d='M-211.2 -325.3C-95.8 -292.3 -3.4 -226.9 102.8 -69.3A124 124 0 1 1 -56.3 -110.5C-27.4 -125.2 1.6 -141.1 30.4 -157.9' fill='none' stroke='url(%23h)' stroke-width='126' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/g%3E%3C/svg%3E") center/contain no-repeat;}
  .hn-choices .hn-glyph{width:38px;height:38px;padding:8px;border-radius:11px;}
  .hn-choices i{flex:none;width:22px;height:22px;box-sizing:border-box;border:2px solid rgba(255,255,255,.4);border-radius:7px;}
  .hn-choices [aria-pressed=true]{border-color:var(--c);background:color-mix(in srgb,var(--c) 13%,transparent);}
  .hn-choices [aria-pressed=true] i{border-color:var(--c);background:var(--c) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3.5 8.5 3 3 6-7'/%3E%3C/svg%3E") center/16px no-repeat;}
  .hn-c-do{position:sticky;bottom:-24px;display:flex;gap:8px;justify-content:flex-end;margin:14px -24px -24px;padding:12px 24px 24px;background:#15181d;}
  .hn-c-do button{min-height:48px;padding:0 22px;border:0;border-radius:99px;background:none;color:inherit;font:600 14px/1 system-ui,-apple-system,sans-serif;cursor:pointer;}
  .hn-c-do [data-sample]{margin-right:auto;padding:0 12px;color:var(--rv-ink-2,#b9b6b8);}
  @media(max-width:460px){.hn-c-do{flex-wrap:wrap;}.hn-c-do button{flex:1;}.hn-c-do [data-sample]{flex:1 0 100%;order:1;margin:0;}}
  .hn-c-do [data-go]{background:var(--rv,#e2e8f0);color:var(--rv-on,#0b0f18);}
  .hn-c-do [data-go]:disabled{background:rgba(255,255,255,.09);color:var(--rv-ink-2,#b9b6b8);cursor:default;}
  /* Search has the Menu's look on every page. */

  body #hn-search-overlay#hn-search-overlay{background:rgba(6,8,12,.7);font-family:var(--rv-sans,system-ui);}
  body #hn-search-box#hn-search-box{border:0;border-radius:30px;background:#14161a;box-shadow:0 30px 80px rgba(0,0,0,.5);}
  html[data-mode=light] body #hn-search-box#hn-search-box{background:#fff;}
  body #hn-s-input#hn-s-input{font-family:var(--rv-sans,system-ui);font-size:18px;}
  body #hn-s-inputrow#hn-s-inputrow svg{color:var(--rv,#e2e8f0);}
  body #hn-search-box .hn-result{border-radius:18px;}
  @media(min-width:700px){body #hn-search-box#hn-search-box{width:min(860px,calc(100vw - 72px));max-width:none;border-radius:36px;padding:10px;} body #hn-search-box .hn-result{min-height:60px;font-size:17px;}}
  @media(min-width:700px){
    .hn-chooser{width:min(860px,calc(100vw - 72px));padding:36px;border-radius:36px;}
    .hn-chooser h2{font-size:42px;} .hn-chooser p{font-size:16px;}
    .hn-choices{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:26px 0 20px;}
    .hn-choices button{min-height:124px;padding:20px;gap:18px;border-radius:26px;align-items:center;}
    .hn-choices b{font-size:19px;margin-bottom:3px;} .hn-choices small{font-size:15px;}
    .hn-choices .hn-glyph{width:54px;height:54px;padding:12px;border-radius:17px;} .hn-choices i{width:26px;height:26px;border-radius:9px;}
    .hn-c-do{bottom:-36px;margin:18px -36px -36px;padding:14px 36px 32px;}
  }
  .hn-install{
    box-sizing:border-box;width:min(400px,calc(100vw - 24px));margin:auto auto calc(16px + env(safe-area-inset-bottom,0px));padding:22px;
    border:1px solid var(--line,rgba(255,255,255,.16));border-radius:22px;background:var(--panel,#10131d);color:var(--ink,#f2f5fa);
    font-family:'Space Grotesk','InterPro','Inter',system-ui,sans-serif;
  }
  @media(min-width:700px){.hn-install{margin:auto;}}
  .hn-install::backdrop{background:rgba(4,6,12,.7);}
  .hn-install h2{margin:0 0 14px;font-size:19px;font-weight:600;line-height:1.3;color:inherit;}
  .hn-install ol{display:grid;gap:14px;margin:0 0 16px;padding:0;list-style:none;}
  .hn-install li{display:flex;align-items:center;gap:12px;font-size:15px;line-height:1.4;}
  .hn-install li svg{flex:none;width:36px;height:36px;padding:8px;box-sizing:border-box;border-radius:11px;background:color-mix(in srgb,var(--blue,#8fb4ff) 16%,transparent);color:var(--blue,#8fb4ff);fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}
  .hn-install p{margin:0 0 16px;font-size:13.5px;line-height:1.45;opacity:.75;}
  .hn-install button{display:block;width:100%;min-height:46px;border:0;border-radius:12px;background:var(--blue,#8fb4ff);color:var(--panel,#0c1220);font:600 15px/1 'Space Grotesk','InterPro','Inter',system-ui,sans-serif;cursor:pointer;}
  .hn-install button:focus-visible{outline:2px solid currentColor;outline-offset:2px;}
  .hn-chooser button:focus-visible,.hn-choose:focus-visible{outline:2px solid #fff;outline-offset:2px;}

  /* ── SEARCH OVERLAY ── */
  #hn-search-overlay{
    position:fixed;inset:0;z-index:2147483645;
    background:rgba(6,8,15,.82);
    backdrop-filter:blur(28px);-webkit-backdrop-filter:blur(28px);
    display:flex;align-items:flex-start;justify-content:center;
    padding:9vh 20px 28px;
    opacity:0;pointer-events:none;
    transition:opacity .18s ease;
  }
  #hn-search-overlay.hn-open{opacity:1;pointer-events:all;}
  #hn-search-overlay:not(.hn-open){visibility:hidden;transition:opacity .18s ease,visibility 0s linear .18s;}

  #hn-search-box{
    width:100%;max-width:640px;
    background:rgba(12,14,24,.96);
    border:1px solid rgba(255,255,255,.1);border-radius:22px;overflow:hidden;
    box-shadow:0 40px 100px rgba(0,0,0,.75),0 0 0 1px rgba(255,255,255,.04);
    transform:translateY(-12px) scale(.98);
    transition:transform .24s cubic-bezier(.34,1.56,.64,1);
  }
  #hn-search-overlay.hn-open #hn-search-box{transform:translateY(0) scale(1);}

  #hn-s-inputrow{
    display:flex;align-items:center;gap:10px;
    padding:10px 16px;
    border-bottom:1px solid rgba(255,255,255,.07);
  }
  #hn-s-inputrow svg{color:rgba(255,255,255,.62);flex-shrink:0;}
  #hn-s-input{
    flex:1;background:none;border:none;outline:none;
    color:#fff;font-size:16px;
    font-family:'Space Grotesk','Inter',system-ui,sans-serif;
    font-weight:400;
    caret-color:${ACCENT};
  }
  #hn-s-input::placeholder{color:rgba(255,255,255,.58);}
  #hn-s-esc{
    font-size:11px;letter-spacing:.1em;font-family:'JetBrains Mono',monospace;
    color:rgba(255,255,255,.58);
    border:1px solid rgba(255,255,255,.1);border-radius:6px;
    padding:4px 9px;flex-shrink:0;
  }

  #hn-s-results{
    max-height:300px;overflow-y:auto;padding:7px;
  }
  #hn-s-results::-webkit-scrollbar{width:3px;}
  #hn-s-results::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:2px;}

  .hn-r-group-label{
    font-size:11px;letter-spacing:.12em;text-transform:uppercase;
    font-family:'JetBrains Mono',monospace;
    color:rgba(255,255,255,.58);
    padding:8px 12px 4px;
  }

  .hn-result{
    display:flex;align-items:center;gap:11px;
    padding:10px 13px;border-radius:11px;
    cursor:pointer;text-decoration:none;
    transition:background .1s;
  }
  .hn-result:hover,.hn-result.hn-focused{background:rgba(255,255,255,.06);}
  .hn-r-dot{width:5px;height:5px;border-radius:50%;flex-shrink:0;}
  .hn-r-kind{
    font-size:11px;font-weight:700;letter-spacing:.02em;
    font-family:'JetBrains Mono',monospace;flex-shrink:0;
    border-radius:4px;padding:1px 4px;line-height:1.4;
  }
  .hn-r-kind-s{color:rgba(255,255,255,.55);background:rgba(255,255,255,.08);}
  .hn-r-kind-ss{color:rgba(255,255,255,.66);background:rgba(255,255,255,.05);}
  .hn-r-label{flex:1;font-size:13px;color:rgba(255,255,255,.8);font-weight:400;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .hn-r-app{
    font-size:11px;letter-spacing:.06em;text-transform:uppercase;
    font-family:'JetBrains Mono',monospace;opacity:.9;flex-shrink:0;
  }

  .hn-r-ico{font-size:17px;line-height:1;flex-shrink:0;}
  .hn-picker-card{padding:13px;}
  .hn-picker-card .hn-r-dot{display:none;}
  .hn-picker-card .hn-r-label{font-size:14px;color:rgba(255,255,255,.88);}

  .hn-back-row{color:rgba(255,255,255,.7);margin-bottom:2px;}
  .hn-back-row .hn-r-label{color:rgba(255,255,255,.7);font-size:12px;}
  .hn-r-back-arrow{font-size:13px;flex-shrink:0;}

  .hn-r-indent{padding-left:34px;}
  .hn-r-indent .hn-r-label{font-size:12px;color:rgba(255,255,255,.65);}

  .hn-s-empty{
    text-align:center;padding:36px 20px;
    color:rgba(255,255,255,.58);font-size:13px;line-height:1.7;
  }
  .hn-s-empty strong{display:block;margin-bottom:6px;font-size:15px;color:rgba(255,255,255,.66);}

  #hn-s-footer{
    padding:9px 20px;border-top:1px solid rgba(255,255,255,.05);
    display:flex;gap:18px;
  }
  .hn-s-hint{
    font-size:11px;letter-spacing:.06em;color:rgba(255,255,255,.58);
    font-family:'JetBrains Mono',monospace;
    display:flex;align-items:center;gap:5px;
  }
  .hn-s-hint kbd{
    font-family:inherit;font-size:11px;
    background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);
    border-radius:4px;padding:2px 5px;
  }

  /* ── TOUCH / MOBILE ── */
  .hn-result{-webkit-tap-highlight-color:transparent;touch-action:manipulation;}
  .hn-app-row{-webkit-tap-highlight-color:transparent;touch-action:manipulation;min-height:44px;}
  .hn-result{min-height:44px;}

  /* One look for the search in every app. */
  html body #hn-search-overlay#hn-search-overlay{padding:max(9vh,calc(env(safe-area-inset-top,0px) + 14px)) 20px 28px!important;font-family:var(--rv-sans,'InterPro','Inter',system-ui,sans-serif)!important;}
  html body #hn-search-box#hn-search-box{display:flex;flex-direction:column;border:0!important;border-radius:28px!important;background:#14161a!important;color:#f2f4f8!important;}
  html body #hn-search-box :is(#hn-s-input,.hn-r-group-label,.hn-r-label,.hn-r-app,.hn-s-hint,.hn-s-hint kbd,.hn-s-empty,.hn-s-empty strong){font-family:inherit!important;letter-spacing:0!important;text-transform:none!important;}
  html body #hn-search-box #hn-s-inputrow{flex:none;gap:12px!important;padding:10px 10px 10px 20px!important;border-bottom:1px solid rgba(255,255,255,.09)!important;box-shadow:none!important;}
  html body #hn-search-box #hn-s-inputrow>svg{color:#b9b6b8!important;}
  html body #hn-search-box #hn-s-input#hn-s-input{min-width:0;min-height:46px!important;color:inherit!important;font-size:17px!important;font-weight:500!important;}
  html body #hn-search-box #hn-s-input::placeholder{color:#a3a3a8!important;opacity:1;}
  html body #hn-search-box #hn-s-esc#hn-s-esc{display:grid;place-items:center;flex:none;width:46px;height:46px;padding:0;border:0!important;border-radius:50%;background:rgba(255,255,255,.07)!important;color:inherit!important;cursor:pointer;}
  html body #hn-search-box #hn-s-esc:focus-visible{outline:2px solid currentColor;outline-offset:-2px;}
  html body #hn-search-box #hn-s-results#hn-s-results{flex:1;min-height:0;max-height:55vh;padding:8px!important;}
  html body #hn-search-box .hn-r-group-label.hn-r-group-label{padding:12px 12px 4px!important;color:#a9adb8!important;font-size:13px!important;font-weight:500!important;}
  html body #hn-search-box .hn-result.hn-result{min-height:52px!important;padding:6px 12px!important;border-radius:16px!important;color:inherit!important;}
  html body #hn-search-box .hn-result.hn-result:is(:hover,.hn-focused){background:rgba(255,255,255,.07)!important;}
  html body #hn-search-box .hn-result .hn-r-label{color:inherit!important;font-size:16px!important;font-weight:500!important;}
  html body #hn-search-box .hn-result .hn-r-app{color:#a9adb8!important;font-size:13px!important;font-weight:500!important;opacity:1!important;}
  html body #hn-search-box .hn-result .hn-r-dot{width:8px;height:8px;margin:0 6px 0 2px;}
  html body #hn-search-box .hn-result.hn-r-indent{padding-left:32px!important;}
  html body #hn-search-box :is(.hn-r-kind,.hn-r-ico){display:none!important;}
  html body #hn-search-box .hn-s-empty{color:#a9adb8!important;font-size:15px!important;}
  html body #hn-search-box :is(.hn-s-empty strong,.hn-r-back-arrow){color:inherit!important;}
  html body #hn-search-box #hn-s-footer{flex:none;border-top:1px solid rgba(255,255,255,.09)!important;}
  html body #hn-search-box #hn-s-footer .hn-s-hint{color:#a9adb8!important;}
  :is(html[data-mode=light] body,body.light-mode) #hn-search-box#hn-search-box#hn-search-box{background:#fff!important;color:#17202a!important;}
  :is(html[data-mode=light] body,body.light-mode) #hn-search-box :is(#hn-s-inputrow>svg,.hn-r-group-label,.hn-r-app,.hn-s-empty,#hn-s-footer .hn-s-hint,#hn-s-input::placeholder):is(*,#a#a#a){color:#5a6472!important;}
  :is(html[data-mode=light] body,body.light-mode) #hn-search-box :is(#hn-s-inputrow,#hn-s-footer){border-color:rgba(20,30,45,.12)!important;}
  :is(html[data-mode=light] body,body.light-mode) #hn-search-box :is(.hn-result:is(:hover,.hn-focused),#hn-s-esc):is(*,#a#a#a){background:rgba(20,30,45,.06)!important;}

  @media(max-width:1023px){
    html body #hn-search-overlay#hn-search-overlay{padding:max(5vh,calc(env(safe-area-inset-top,0px) + 14px)) 12px 20px!important;}

    /* Mobile: hide the floating root entirely — pills are injected into the nav bar */
    #hn-root{ display:none !important; }
    /* Search overlay still needs to work */
    #hn-search-overlay{ padding:5vh 12px 20px; }
    #hn-search-box{ border-radius:16px; }
    #hn-s-input{ font-size:16px; }
    #hn-s-results{ max-height:55vh; }
    .hn-result{ min-height:48px; }
    .hn-app-row{ min-height:48px; }
    #hn-s-footer{ display:none; }
    #hn-sw-popup{ border-radius:14px; }
  }
  `;

  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ─────────────────────────────────────────
     BUILD ROOT ELEMENT
  ───────────────────────────────────────── */
  const root = document.createElement('div');
  root.id = 'hn-root';

  /* ── SWITCHER ── */
  const swWrap = document.createElement('div');
  swWrap.className = 'hn-sw-wrap';

  const swPopup = document.createElement('div');
  swPopup.id = 'hn-sw-popup';

  // Line icons for a page that styles the menu itself, as Tidy does in src/appsmenu.css.
  const GLYPH = {
    study: '<path d="M12 7v13M3 5.5h5.5A3.5 3.5 0 0 1 12 9a3.5 3.5 0 0 1 3.500-3.500H21V18h-6a3 3 0 0 0-3 2 3 3 0 0 0-3-2H3z"/>',
    proc: '<path d="M13 2.500 4.500 13.500H11l-1 8 8.500-11H12z"/>',
    zen: '<path d="M11 20A7 7 0 0 1 9.800 6.200C15.500 5 17 4.500 19 2c1 2 2 4.200 2 8 0 5.500-4.800 10-10 10zM3 21c0-3 1.900-5.400 5-6 2.500-.500 5-2 6-3"/>',
    rituals: '<circle cx="12" cy="12" r="8.500"/><path d="m8.500 12.200 2.500 2.500 4.700-5.200"/>',
    shopping: '<path d="M19.500 7.500V5a1.500 1.500 0 0 0-1.500-1.500H5a2 2 0 0 0 0 4h14a1.500 1.500 0 0 1 1.500 1.500v10A1.500 1.500 0 0 1 19 20.500H5a2 2 0 0 1-2-2v-13"/><path d="M16.500 14h.01"/>',
  };
  // Ravel's own mark, a ball of thread with one end loose. It is drawn with its tile on a 1024 grid.
  const MARK = '<style>.rv-l{stroke:url(#rv-h)}@media(prefers-color-scheme:light){.rv-l{stroke:#1b1e29}}</style><defs><linearGradient id="rv-a" gradientUnits="userSpaceOnUse" x1="34.76940023097559" y1="-164.10555736601745" x2="461.889216033338" y2="-534.0488350961111"><stop offset="0" stop-color="#ff3d6e"/><stop offset="0.5" stop-color="#ff6a45"/><stop offset="1" stop-color="#ffb04d"/></linearGradient><linearGradient id="rv-h" gradientUnits="userSpaceOnUse" x1="-193.88319071295467" y1="-311.5766916442556" x2="51.2" y2="166.4"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e9e2d6"/></linearGradient><linearGradient id="rv-s" gradientUnits="userSpaceOnUse" x1="34.76940023097559" y1="-164.10555736601745" x2="179.9901376037788" y2="-289.8862717942493"><stop offset="0" stop-color="#3a0d10" stop-opacity="0.5"/><stop offset="1" stop-color="#3a0d10" stop-opacity="0"/></linearGradient></defs><g transform="translate(512 512) scale(1.2535) translate(-134.0 203.0)"><path d="M34.8 -164.1C222.8 -271.2 393.3 -405 461.9 -534" fill="none" stroke="url(#rv-a)" stroke-width="150" stroke-linecap="round" stroke-linejoin="round"/><path d="M34.8 -164.1C222.8 -271.2 393.3 -405 461.9 -534" fill="none" stroke="url(#rv-s)" stroke-width="150" stroke-linecap="butt" stroke-linejoin="round"/><path d="M-193.9 -311.6C-78.5 -278.5 -0.1 -229.1 106.1 -71.6A128 128 0 1 1 -58.1 -114C-28.2 -129.3 1.7 -145.3 31.1 -162" fill="none" class="rv-l" stroke-width="150" stroke-linecap="round" stroke-linejoin="round"/></g>';
  // Ask Ravel draws the same logos inside its own shadow root.
  // The symbol a ritual's name suggests. Every symbol is one Daily offers.
  var RITUAL_ICONS = [
    ['☀️', /sunscreen|sun ?block|\bspf/], ['🪥', /brush/], ['🦷', /floss|teeth|tooth|dentist|mouth ?wash|retainer/], ['🪒', /shav|beard|trim|razor/], ['💅', /nail/],
    ['🧖', /mask|scrub|facial|steam/], ['💆', /hair|scalp|massage|\boil|shampoo|conditioner/], ['🧼', /face ?wash|cleans|soap|hand ?wash|wash (my )?(face|hands)/], ['🚿', /bath|shower/],
    ['💊', /vitamin|medicine|tablet|pill|supplement|creatine|omega|\bdose/], ['🥛', /milk|protein|shake/], ['🍵', /\btea|coffee|green tea/], ['🪴', /plant|garden/], ['💧', /water|hydrat|serum|drops|toner/],
    ['🧘', /medit|yoga|stretch|breath/], ['👟', /walk|\brun|gym|workout|exercise|steps|jog|shoe/], ['🛏️', /bed ?sheet|\bbed|pillow|blanket|sleep/], ['🧦', /sock/], ['👕', /iron|fold|clothes away|uniform/],
    ['🧺', /laundry|clothes|towel|jeans/], ['🧹', /sweep|broom|clean|dust|vacuum|tidy|room/], ['🧽', /\bmop|wipe|dish|utensil|sink|bathroom/], ['🗑️', /trash|garbage|\bbin|rubbish/], ['🍽️', /meal|breakfast|lunch|dinner|\beat|fruit|cook/],
    ['🐾', /\bdog|\bcat\b|\bpet/], ['📚', /read|book|journal|diary/], ['🪞', /mirror|makeup|make-up/], ['🧴', /cream|lotion|moistur|sunblock|deo|perfume|gel|lip/],
  ];
  window.ritualIcon = function (name) {
    var n = String(name || '').toLowerCase(), hit = RITUAL_ICONS.find(function (x) { return x[1].test(n); });
    return hit ? hit[0] : '';
  };
  window.hubGlyphs = GLYPH;
  const glyph = (app) => app.id === 'hub' ? `<svg class="hn-glyph hn-mark" viewBox="0 0 1024 1024" aria-hidden="true"></svg>` : `<svg class="hn-glyph" style="--app:${app.color}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[app.id]}</svg>`;

  const demoName = () => currentId === 'study' ? (window.Study && window.Study.demos && window.Study.demos.open ? 'Study' : '') : (window.hubDemos && window.hubDemos.name) || '';

  // Every app has its own line. A hidden app stays listed, with a way back.
  // With one app left, the hub has nothing to show, so its line goes too.
  let partsOpen = false;
  const partLines = () => { const off = hiddenParts(currentId); return PARTS[currentId].map(([id, name]) => `<div class="hn-app-line${off.includes(id) ? ' hn-off' : ''}"><span class="hn-app-row"><span class="hn-app-name">${name}</span></span><button type="button" data-hn-part="${id}" aria-label="${off.includes(id) ? 'Show' : 'Hide'} ${name}">${off.includes(id) ? 'Show' : 'Hide'}</button></div>`).join(''); };
  function drawSwitcher() {
    const hidden = hiddenApps(), solo = visibleApps().length === 1;
    document.documentElement.classList.toggle('hn-solo', solo && currentId !== 'hub');
    document.querySelectorAll('.hn-injected[aria-label="Apps"]').forEach((b) => { b.title = solo ? 'Unhide apps' : 'Apps'; });
    const dot = (app) => glyph(app);
    const line = (app) => {
      const cur = app.id === currentId, off = hidden.includes(app.id);
      const name = `<span class="hn-app-name">${app.label}</span>`;
      const button = off ? `<button type="button" data-hn-show="${app.id}" aria-label="Unhide ${app.label}">Unhide</button>` : `<button type="button" data-hn-hide="${app.id}" aria-label="Hide ${app.label}">Hide</button>`;
      if (cur) return `<div class="hn-app-line"><a class="hn-app-row hn-current" href="#">${dot(app)}${name}<span class="hn-app-tag">Here</span></a>${app.id === 'hub' || solo ? '' : button}</div>`;
      if (off) return `<div class="hn-app-line hn-off"><span class="hn-app-row">${dot(app)}${name}</span>${button}</div>`;
      const hide = app.id === 'hub' ? '<span class="hn-app-tag">Home</span>' : '';
      return `<div class="hn-app-line"><a class="hn-app-row" href="${app.file}">${dot(app)}${name}${hide}</a>` +
        (hide ? '' : button) + '</div>';
    };
    const rest = APPS.filter((a) => a.id !== 'hub');
    const shown = rest.filter((a) => a.id === currentId || !hidden.includes(a.id)), off = rest.filter((a) => !shown.includes(a));
    swPopup.innerHTML = (solo && currentId !== 'hub' ? '' : line(APPS[0]) + '<div class="hn-sw-divider"></div>') + shown.map(line).join('') +
      (off.length ? '<div class="hn-sw-divider"></div><div class="hn-sw-section-label">Hidden</div>' + off.map(line).join('') : '') +
      (PARTS[currentId] ? `<div class="hn-sw-divider"></div><div class="hn-app-line"><button type="button" class="hn-demos" data-hn-parts aria-expanded="${partsOpen}">Choose what ${currentApp.label} shows</button></div>` + (partsOpen ? partLines() : '') : '') +
      // Study has its own demos. The other pages use hub-demos.js.
      (demoName() ? `<div class="hn-sw-divider"></div><div class="hn-app-line"><button type="button" class="hn-demos" data-hn-demos>How ${demoName()} works</button></div>` : '') +
      (window.hubDemos && window.hubDemos.name && window.hubDemos.trial && currentId === 'hub' ? '<div class="hn-app-line"><button type="button" class="hn-demos" data-hn-sample>Try with sample data</button></div>' : '') +
      (installWay() ? '<div class="hn-app-line"><button type="button" class="hn-demos" data-hn-install>Install the app</button></div>' : '');
  }
  /* ── INSTALL ──
     Android installs with one tap. On an iPhone a person adds the app from the Share menu, so they get the steps.
     Nothing shows on a computer without an install offer, or once the app is installed. */
  const INSTALL_KEY = 'hub_install_v1', UA = navigator.userAgent;
  const isApple = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const offer = () => { try { return window.hubInstall || window.top.hubInstall || null; } catch (_) { return null; } };
  function installWay() {
    if (!/^https?:$/.test(location.protocol) || window.hubGo || /^(hub|tidy)-demo:|-standalone$/.test(window.name)) return '';
    if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) return '';
    if (offer()) return 'tap';
    // A link opened inside LinkedIn, Instagram and the like has no way to install.
    const inside = /LinkedInApp|Instagram|FBAN|FBAV|Twitter|Snapchat|; wv\)/.test(UA) || (isApple && !/Safari\//.test(UA));
    if (isApple) return inside ? 'inside' : /CriOS|EdgiOS|FxiOS/.test(UA) ? 'apple-other' : 'safari';
    return /Android/.test(UA) ? (inside ? 'inside' : 'android') : '';
  }
  const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8.5 6.5 12 3l3.5 3.5M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>', ADD = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>', DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/></svg>', DONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const STEPS = {
    safari: [[DOTS, 'Tap <b>•••</b> beside the address, then <b>Share</b>'], [ADD, 'Choose <b>Add to Home Screen</b>'], [DONE, 'Tap <b>Add</b>']],
    'apple-other': [[SHARE, 'Tap <b>Share</b> beside the address'], [ADD, 'Choose <b>Add to Home Screen</b>'], [DONE, 'Tap <b>Add</b>']],
    android: [[DOTS, 'Open the browser’s menu'], [ADD, 'Choose <b>Install</b> or <b>Add to Home screen</b>'], [DONE, 'Confirm']],
    inside: [[DOTS, 'Open this app’s menu, at the top or bottom'], [SHARE, isApple ? 'Choose <b>Open in Safari</b> or <b>Open in browser</b>' : 'Choose <b>Open in Chrome</b> or <b>Open in browser</b>'], [ADD, 'Tap Install there']],
  };
  async function install() {
    const way = installWay(), event = offer();
    if (!way) return;
    if (way === 'tap') {
      try { window.hubInstall = window.top.hubInstall = null; } catch (_) {}
      event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') closeInstall();
      installChanged();
      return;
    }
    if (document.querySelector('.hn-install')) return;
    const box = document.createElement('dialog');
    box.className = 'hn-install';
    box.setAttribute('aria-labelledby', 'hn-install-title');
    box.innerHTML = `<h2 id="hn-install-title">${way === 'inside' ? 'Open it in your browser first' : 'Add it to your Home Screen'}</h2>
      <ol>${STEPS[way].map(([icon, text]) => `<li>${icon}<span>${text}</span></li>`).join('')}</ol>
      ${way === 'safari' ? '<p>No ••• button? Share is at the bottom of the screen.</p>' : ''}
      <button type="button">Got it</button>`;
    const close = () => { box.close(); box.remove(); };
    box.querySelector('button').addEventListener('click', close);
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    document.body.append(box);
    box.showModal();
  }
  function closeInstall() { try { localStorage.setItem(INSTALL_KEY, JSON.stringify({ v: 1, closed: Date.now() })); } catch (_) {} }
  // The card on the Hub shows until it is closed. The Apps menu keeps the way in.
  function installChanged() {
    drawSwitcher();
    const slot = document.getElementById('hub-install');
    if (!slot) return;
    let closed = false;
    try { closed = !!localStorage.getItem(INSTALL_KEY); } catch (_) {}
    slot.hidden = closed || !installWay() || (!matchMedia('(pointer:coarse)').matches && !offer());
    if (slot.hidden || slot.firstChild) return;
    slot.innerHTML = '<p><b>Keep it on your phone</b> Opens full screen, like any other app.</p><button type="button" data-go>Install</button><button type="button" data-no aria-label="Close">✕</button>';
    if (!matchMedia('(pointer:coarse)').matches) slot.querySelector('b').textContent = 'Keep it on this computer';
    slot.querySelector('[data-go]').addEventListener('click', install);
    slot.querySelector('[data-no]').addEventListener('click', () => { closeInstall(); installChanged(); });
  }
  window.addEventListener('hub-install', installChanged);
  window.addEventListener('appinstalled', () => { closeInstall(); installChanged(); });

  swPopup.addEventListener('click', (e) => {
    if (e.target.closest('[data-hn-install]')) { e.preventDefault(); closeSwitcher(true); install(); return; }
    if (e.target.closest('[data-hn-demos]')) { e.preventDefault(); closeSwitcher(true); if (currentId === 'study') window.Study.demos.open('app'); else window.hubDemos.open(); return; }
    if (e.target.closest('[data-hn-sample]')) { e.preventDefault(); closeSwitcher(true); window.hubDemos.trial(); return; }
    if (e.target.closest('[data-hn-parts]')) { e.preventDefault(); e.stopPropagation(); partsOpen = !partsOpen; drawSwitcher(); swPopup.querySelector('[data-hn-parts]').focus({ preventScroll: true }); return; }
    const part = e.target.closest('[data-hn-part]');
    if (part) { e.preventDefault(); e.stopPropagation(); const id = part.dataset.hnPart; setPart(currentId, id, !hiddenParts(currentId).includes(id)); drawSwitcher(); swPopup.querySelector(`[data-hn-part="${id}"]`).focus({ preventScroll: true }); return; }
    const b = e.target.closest('[data-hn-hide],[data-hn-show]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.hnHide || b.dataset.hnShow;
    hideApp(id, !!b.dataset.hnHide);
    const next = swPopup.querySelector(`[data-hn-hide="${id}"],[data-hn-show="${id}"]`);
    if (next) next.focus({ preventScroll: true });
  });
  installChanged();
  // The page a person lands on after hiding an app from inside it. With one app left, that app takes the main window's place.
  function offerUndo() {
    const left = visibleApps(), here = left.length === 1 ? left[0].id : 'hub';
    let id = null;
    try { id = sessionStorage.getItem(HID_KEY); if (id && here === currentId) sessionStorage.removeItem(HID_KEY); } catch (_) {}
    const app = APPS.find((a) => a.id === id);
    if (!app || here !== currentId || !hiddenApps().includes(id)) return;
    document.getElementById('hn-hid')?.remove();
    const bar = document.createElement('div');
    bar.id = 'hn-hid'; bar.setAttribute('role', 'status');
    bar.innerHTML = `<span>${app.label} is hidden</span><button type="button">Undo</button>`;
    bar.querySelector('button').addEventListener('click', () => { hideApp(id, false); bar.remove(); });
    document.body.appendChild(bar);
    setTimeout(() => bar.remove(), 12000);
  }
  offerUndo();
  window.addEventListener('pageshow', (e) => { if (e.persisted) { appsChanged(); offerUndo(); } });
  window.addEventListener('storage', (e) => { if (e.key === HIDE_KEY || e.key === null) { appsChanged(); offerUndo(); } });

  // Switcher pill
  const swPill = document.createElement('div');
  swPill.className = 'hn-pill';
  swPill.innerHTML = `
    <svg class="hn-pill-icon" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" stroke-width="1.4">
      <path d="M8 1L14 4.5V11.5L8 15L2 11.5V4.5L8 1Z"/>
    </svg>
    <span>Switch App</span>
  `;

  // Move popup to body so it works from any trigger position
  document.body.appendChild(swPopup);
  // Closed popup links stay out of the Tab order and the accessibility tree.
  swPopup.inert = true;

  swPopup.setAttribute('role', 'dialog');
  swPopup.setAttribute('aria-label', 'Switch app');

  let swOpen = false, swTrigger = null;
  function closeSwitcher(refocus) {
    if (!swOpen) return;
    swOpen = false;
    swPopup.classList.remove('hn-open');
    swPopup.inert = true;
    if (swTrigger) swTrigger.setAttribute('aria-expanded', 'false');
    if (refocus && swTrigger && swTrigger.isConnected) swTrigger.focus({ preventScroll: true });
  }
  function toggleSwitcher(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    if (swOpen) { closeSwitcher(true); return; }
    const asked = e && (e.currentTarget || (e.target && e.target.closest && e.target.closest('button,a,[role=button],.hn-pill')));
    swTrigger = asked instanceof HTMLElement ? asked : null;
    if (swTrigger) { swTrigger.setAttribute('aria-expanded', 'true'); swTrigger.setAttribute('aria-haspopup', 'dialog'); }
    swOpen = !swOpen;
    if (swOpen) {
      drawSwitcher();
      const isMobile = window.innerWidth <= 1023;
      const from = swTrigger && swTrigger.getBoundingClientRect();
      swPopup.style.maxHeight = '';
      if (isMobile && from && from.width && from.bottom < window.innerHeight / 2) {
        // A button at the top opens the menu right under it.
        const w = Math.min(290, window.innerWidth - 20), side = from.left + from.width / 2 < window.innerWidth / 2 ? from.left : from.right - w;
        swPopup.style.left = Math.max(10, Math.min(side, window.innerWidth - w - 10)) + 'px';
        swPopup.style.right = swPopup.style.bottom = 'auto';
        swPopup.style.top = (from.bottom + 8) + 'px';
        swPopup.style.transform = '';
        swPopup.style.minWidth = swPopup.style.maxWidth = w + 'px';
        swPopup.style.maxHeight = (window.innerHeight - from.bottom - 18) + 'px';
      } else if (isMobile) {
        // Open popup above the nav bar, centered on screen
        swPopup.style.left = 'max(10px, calc(50% - 145px))';
        swPopup.style.right = 'auto';
        swPopup.style.transform = '';
        swPopup.style.bottom = 'calc(80px + env(safe-area-inset-bottom, 0px))';
        swPopup.style.top = 'auto';
        swPopup.style.minWidth = 'min(290px, calc(100vw - 20px))';
        swPopup.style.maxWidth = swPopup.style.minWidth;
      } else {
        swPopup.style.minWidth = swPopup.style.maxWidth = '';
        swPopup.style.transform = '';
        // Position popup relative to the trigger element — pick whichever
        // side (left/right, above/below) actually has room, instead of
        // assuming the trigger always sits near a screen edge.
        const trigger = e && e.currentTarget ? e.currentTarget : swPill;
        const r = trigger.getBoundingClientRect();
        const popupW = 270;
        const estPopupH = 330; // rough max height, used only to pick a direction
        const isLeftSide = r.left < window.innerWidth / 2;

        // Horizontal: open toward the side with more room
        let left = isLeftSide ? (r.right + 12) : (r.right - popupW);
        left = Math.max(10, Math.min(left, window.innerWidth - popupW - 10));
        swPopup.style.left = left + 'px';
        swPopup.style.right = 'auto';

        // Vertical: open downward unless there's clearly more room above
        const spaceBelow = window.innerHeight - r.bottom;
        const spaceAbove = r.top;
        if (spaceBelow >= estPopupH || spaceBelow >= spaceAbove) {
          swPopup.style.top = (r.bottom + 8) + 'px';
          swPopup.style.bottom = 'auto';
        } else {
          swPopup.style.bottom = (window.innerHeight - r.top + 8) + 'px';
          swPopup.style.top = 'auto';
        }
      }
    }
    swPopup.classList.toggle('hn-open', swOpen);
    swPopup.inert = !swOpen;
    const first = swPopup.querySelector('a:not(.hn-current),button');
    if (first) setTimeout(() => { if (swOpen) first.focus({ preventScroll: true }); }, 40);
  }
  document.addEventListener('click', () => closeSwitcher(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !swOpen) return;
    e.preventDefault(); e.stopImmediatePropagation();
    closeSwitcher(true);
  }, true);
  swPopup.addEventListener('focusout', (e) => {
    if (swOpen && e.relatedTarget instanceof Node && !swPopup.contains(e.relatedTarget) && e.relatedTarget !== swTrigger) closeSwitcher(false);
  });
  swPopup.addEventListener('click', (e) => e.stopPropagation());

  swPill.addEventListener('click', toggleSwitcher);
  swWrap.appendChild(swPill);

  /* ── SEARCH PILL ── */
  const searchPill = document.createElement('div');
  searchPill.className = 'hn-pill';
  searchPill.innerHTML = `
    <svg class="hn-pill-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2 5.6-5.6 2 2-5.6z"/></svg>
    <span>Search</span>
    <span style="font-size:10px;opacity:.35;font-family:'JetBrains Mono',monospace;margin-left:2px;">⌘K</span>
  `;

  /* ── SEARCH OVERLAY ── */
  const overlay = document.createElement('div');
  overlay.id = 'hn-search-overlay';
  overlay.innerHTML = `
    <div id="hn-search-box">
      <div id="hn-s-inputrow">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input id="hn-s-input" type="text" aria-label="Search all apps" placeholder="Search all apps" autocomplete="off" spellcheck="false">
        <button type="button" id="hn-s-esc" aria-label="Close search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div id="hn-s-results"></div>
      <div id="hn-s-footer">
        <span class="hn-s-hint"><kbd>↑↓</kbd> navigate</span>
        <span class="hn-s-hint"><kbd>↵</kbd> jump</span>
        <span class="hn-s-hint"><kbd>ESC</kbd> close</span>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.inert = true;

  const sInput = overlay.querySelector('#hn-s-input');
  const sResults = overlay.querySelector('#hn-s-results');
  let allSections = [];
  let focusIdx = -1;
  // null = showing the 3-app picker; an app id = drilled into that app's
  // sections/sub-sections. Typing a query always exits drill mode and
  // searches everything flat, regardless of this state.
  let drillApp = null;

  function wireResultClicks() {
    sResults.querySelectorAll('.hn-result').forEach((r) => {
      r.addEventListener('click', () => {
        if (r.dataset.drillApp) { drillApp = r.dataset.drillApp; focusIdx = -1; renderResults(''); return; }
        if (r.dataset.back !== undefined) { drillApp = null; focusIdx = -1; renderResults(''); return; }
        activateResult(r);
      });
    });
  }

  function renderAppPicker() {
    const apps = APPS.filter((a) => a.id === currentId || visibleApps().includes(a)).filter((a) => a.id !== 'hub');
    let html = `<div class="hn-r-group-label">Choose an app</div>`;
    let idx = 0;
    apps.forEach((app) => {
      const count = allSections.filter((s) => s.app.id === app.id && s.kind).length;
      // Apps with no drillable sections (e.g. Zen Garden — a single
      // scrollable page) just navigate straight there instead of opening
      // an empty/pointless drill-down.
      const attrs = count > 0
        ? `data-drill-app="${app.id}"`
        : `data-href="${app.file}" data-appid="${app.id}"`;
      const countLbl = count ? `${count} section${count === 1 ? '' : 's'}` : 'open';
      html += `<div class="hn-result hn-picker-card" ${attrs} data-idx="${idx++}">
        <span class="hn-r-dot" style="background:${app.color}"></span>
        <span class="hn-r-ico" aria-hidden="true">${app.icon}</span>${glyph(app)}<span class="hn-r-label">${app.label}</span>
        <span class="hn-r-app" style="color:${app.color}">${countLbl}</span>
      </div>`;
    });
    if (finder()) html += studyMore('Add or do something in Study', idx);
    sResults.innerHTML = html;
    wireResultClicks();
  }

  function renderAppDrill(appId) {
    const app = APPS.find((a) => a.id === appId);
    const items = allSections.filter((s) => s.app.id === appId && s.kind);

    if (!items.length) {
      sResults.innerHTML = `<div class="hn-result hn-back-row" data-back data-idx="0">
        <span class="hn-r-back-arrow">←</span>
        <span class="hn-r-label">Back to apps</span>
      </div>
      <div class="hn-s-empty">No indexed sections yet for ${app.label} — visit it once first.</div>`;
      wireResultClicks();
      return;
    }

    // Sections first, each immediately followed by its own sub-sections —
    // parent is derived from the sub's arg ("plan~timer" belongs under
    // whichever section entry has navArg "plan").
    const sections = items.filter((s) => s.kind === 'section');
    const subs = items.filter((s) => s.kind === 'sub');
    const subsByParent = {};
    const looseSubs = [];
    subs.forEach((s) => {
      const parentArg = s.navAction && s.navAction.arg && s.navAction.arg.includes('~')
        ? s.navAction.arg.split('~')[0] : null;
      const parent = parentArg && sections.find((sec) => sec.navAction && sec.navAction.arg === parentArg);
      if (parent) { (subsByParent[parent.label] = subsByParent[parent.label] || []).push(s); }
      else looseSubs.push(s);
    });

    let html = `<div class="hn-result hn-back-row" data-back data-idx="0">
      <span class="hn-r-back-arrow">←</span>
      <span class="hn-r-label">Back to apps</span>
    </div>
    <div class="hn-r-group-label" style="color:${app.color}88">${app.label}</div>`;

    let idx = 1;
    function row(s) {
      const na = s.navAction;
      const hrefTarget = na
        ? `${s.app.file}#hn-call~${na.func}~${encodeURIComponent(na.arg)}`
        : `${s.app.file}${s.id ? '#' + s.id : ''}`;
      const naAttr = na
        ? `data-navcall="${na.func}~${encodeURIComponent(na.arg)}" data-appid="${s.app.id}"`
        : `data-appid="${s.app.id}"`;
      const kindBadge = s.kind === 'section'
        ? '<span class="hn-r-kind hn-r-kind-s" title="Top-level section">S</span>'
        : '<span class="hn-r-kind hn-r-kind-ss" title="Sub-section">SS</span>';
      const indent = s.kind === 'sub' ? ' hn-r-indent' : '';
      return `<div class="hn-result${indent}" data-href="${hrefTarget}" ${naAttr} data-idx="${idx++}">
        <span class="hn-r-dot" style="background:${s.app.color}"></span>
        ${kindBadge}
        <span class="hn-r-label">${safe(bare(s.label))}</span>
      </div>`;
    }

    sections.forEach((sec) => {
      html += row(sec);
      (subsByParent[sec.label] || []).forEach((sub) => { html += row(sub); });
    });
    looseSubs.forEach((sub) => { html += row(sub); });

    sResults.innerHTML = html;
    wireResultClicks();
  }

  // Study's own search takes part in the shared one. It finds records, runs commands and adds what is typed.
  const finder = () => (currentId === 'study' && window.Study?.finder?.pick ? window.Study.finder : null);
  const studyApp = APPS.find((a) => a.id === 'study');
  const studyRow = (attrs, title, note, idx) => `<div class="hn-result" ${attrs} data-idx="${idx}">
      <span class="hn-r-dot" style="background:${studyApp.color}"></span>
      <span class="hn-r-label">${safe(title)}</span>
      <span class="hn-r-app" style="color:${studyApp.color}">${safe(note)}</span>
    </div>`;
  const studyMore = (title, idx) => studyRow('data-study-more', title, 'Study', idx);
  const NOTES = { Records: 'Study', Sections: 'Study', capture: 'Study' };

  function renderResults(typed) {
    let q = typed.toLowerCase().trim();
    // pool is guaranteed to have content due to our fallback logic in loadAllIndices
    const pool = allSections;

    if (!pool.length) {
      sResults.innerHTML = `<div class="hn-s-empty">
        <strong>Search isn’t ready yet</strong>
        Open each app once and it fills itself in.
      </div>`;
      return;
    }

    if (!q) {
      if (drillApp) { renderAppDrill(drillApp); } else { renderAppPicker(); }
      return;
    }
    // Typing always exits drill mode and searches everything flat.
    drillApp = null;

    let found = [];
    try { found = finder()?.rows(typed.trim()) || []; } catch (_) { /* The shared results still show. */ }
    const adds = found.filter((r) => r.kind === 'capture').slice(0, 2), mine = found.filter((r) => r.kind !== 'capture').slice(0, 6), own = new Set(mine.map((r) => r.title.toLowerCase()));
    const filtered = pool.filter((s) => (s.label.toLowerCase().includes(q) || s.app.short.toLowerCase().includes(q)) && !(finder() && s.app.id === 'study' && own.has(bare(s.label).toLowerCase())));

    if (!filtered.length && !found.length) {
      sResults.innerHTML = `<div class="hn-s-empty">Nothing found for <strong style="color:rgba(255,255,255,.6)">"${safe(q)}"</strong></div>`;
      return;
    }

    // Group by app
    const grouped = {};
    filtered.slice(0, 40).forEach((s) => {
      if (!grouped[s.app.id]) grouped[s.app.id] = [];
      grouped[s.app.id].push(s);
    });

    let html = '';
    let globalIdx = 0;
    const study = (rows, name) => { if (rows.length) html += `<div class="hn-r-group-label" style="color:${studyApp.color}88">${name}</div>` + rows.map((r) => studyRow(`data-study-id="${safe(r.id)}"`, r.kind === 'capture' ? 'Add “' + r.title + '”' : r.title, NOTES[r.kind] || NOTES[r.group] || r.verb || 'Study', globalIdx++)).join(''); };
    study(mine, 'In Study');
    Object.entries(grouped).forEach(([appId, items]) => {
      const app = APPS.find((a) => a.id === appId);
      html += `<div class="hn-r-group-label" style="color:${app.color}88">${app.label}</div>`;
      items.forEach((s) => {
        // Build href: use hn-call scheme when a navAction exists, plain hash otherwise
        const na = s.navAction;
        const hrefTarget = na
          ? `${s.app.file}#hn-call~${na.func}~${encodeURIComponent(na.arg)}`
          : `${s.app.file}${s.id ? '#' + s.id : ''}`;
        // Encode navAction as a data attr so the click handler can use it directly
        const naAttr = na
          ? `data-navcall="${na.func}~${encodeURIComponent(na.arg)}" data-appid="${s.app.id}"`
          : `data-appid="${s.app.id}"`;
        const kindBadge = s.kind === 'section'
          ? '<span class="hn-r-kind hn-r-kind-s" title="Top-level section">S</span>'
          : s.kind === 'sub'
            ? '<span class="hn-r-kind hn-r-kind-ss" title="Sub-section">SS</span>'
            : '';
        html += `<div class="hn-result" data-href="${hrefTarget}" ${naAttr} data-idx="${globalIdx++}">
          <span class="hn-r-dot" style="background:${s.app.color}"></span>
          ${kindBadge}
          <span class="hn-r-label">${safe(bare(s.label))}</span>
          <span class="hn-r-app" style="color:${s.app.color}">${s.note || s.app.label}</span>
        </div>`;
      });
    });
    study(adds, 'Add to Study');
    if (finder()) html += studyMore('More in Study', globalIdx++);
    sResults.innerHTML = html;
    wireResultClicks();
  }

  let searchOpener;
  function openSearch() {
    if (!overlay.classList.contains('hn-open')) {
      // The bar keeps its buttons inside itself, so the button is one level down.
      searchOpener = document.activeElement;
      while (searchOpener?.shadowRoot?.activeElement) searchOpener = searchOpener.shadowRoot.activeElement;
    }
    allSections = loadAllIndices();
    focusIdx = -1;
    drillApp = null;
    sInput.value = '';
    overlay.classList.add('hn-open');
    overlay.inert = false;
    // Focus comes with the tap itself, so the first letters typed are kept and an iPhone shows its keyboard.
    sInput.focus({ preventScroll: true });
    setTimeout(() => { if (overlay.classList.contains('hn-open')) sInput.focus(); }, 40);
    renderResults('');
  }

  function closeSearch() {
    overlay.classList.remove('hn-open');
    if (searchOpener?.isConnected && searchOpener.getClientRects().length) searchOpener.focus({preventScroll:true});
    else if(overlay.contains(document.activeElement))sInput.blur();
    overlay.inert = true;
    focusIdx = -1;
    drillApp = null;
  }

  /**
   * Execute the navigation action stored on a result element.
   *
   * Same-app  + navAction  → call the function directly (navigateTo / scrollToSection / M …)
   * Same-app  + no action  → scrollIntoView on the indexed element
   * Cross-app + navAction  → navigate to file.html#hn-call~func~arg (decoded on load)
   * Cross-app + no action  → navigate to file.html#hn-id (existing behaviour)
   */
  function activateResult(r) {
    const typed = sInput.value.trim();
    closeSearch();
    if (r.dataset.studyMore !== undefined) return void finder()?.open(typed);
    if (r.dataset.studyId) return void finder()?.pick(typed, r.dataset.studyId);
    const href      = r.dataset.href;       // full href (may include #hn-call~ or #hn-id)
    const navcall   = r.dataset.navcall;    // "func~encodedArg" or undefined
    const appId     = r.dataset.appid;

    if (appId === currentId) {
      // ── SAME APP ─────────────────────────────────────────────────────
      if (navcall) {
        // Call the app's own navigation function directly
        const tildeIdx = navcall.indexOf('~');
        const func     = navcall.slice(0, tildeIdx);
        const arg      = decodeURIComponent(navcall.slice(tildeIdx + 1));
        // Handle compound arg: "detail~seriesId" → navigateTo('detail', 'seriesId')
        if (arg.includes('~')) {
          const argParts = arg.split('~');
          const fn = window[func];
          if (typeof fn === 'function') { fn(argParts[0], argParts[1]); return; }
        }
        const fn       = window[func];
        if (typeof fn === 'function') { fn(isNaN(arg) ? arg : Number(arg)); return; }
      }
      // Fallback: scroll to the indexed element (also handles Study Schedule via scrollToIndexedElement)
      const hash = href.includes('#') ? href.split('#')[1] : '';
      if (hash && !hash.startsWith('hn-call~')) scrollToIndexedElement(hash);
    } else {
      // ── CROSS-APP ────────────────────────────────────────────────────
      // href already encodes #hn-call~func~arg or #hn-id — just navigate
      goTo(href);
    }
  }

  /**
   * Resolve an indexed element (hn-* ID) to the real scroll target.
   * Nav items with onclick="scrollToSection('someId')" are indexed by hub-nav,
   * but their onclick points to the actual section container — extract that.
   */
  function scrollToIndexedElement(id) {
    const el = document.getElementById(id);
    if (!el) return;

    // Element has onclick="scrollToSection('someId')" — use that target
    const onclick = el.getAttribute('onclick') || '';
    const match   = onclick.match(/scrollToSection\(['"]([^'"]+)['"]\)/);
    if (match) {
      const sec = document.getElementById(match[1]);
      if (sec) { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    }

    // data-section → try common suffix patterns for the real container
    const sec = el.getAttribute('data-section');
    if (sec) {
      for (const suffix of ['Section', 'Bar', 'Content', '']) {
        const sectionEl = document.getElementById(sec + suffix);
        if (sectionEl && sectionEl !== el) {
          sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
        }
      }
    }

    // Fallback: scroll to the element itself
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  sInput.addEventListener('input', () => { focusIdx = -1; renderResults(sInput.value); });

  sInput.addEventListener('keydown', (e) => {
    const items = [...sResults.querySelectorAll('.hn-result')];
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusIdx = Math.min(focusIdx + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle('hn-focused', i === focusIdx));
      items[focusIdx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusIdx = Math.max(focusIdx - 1, 0);
      items.forEach((el, i) => el.classList.toggle('hn-focused', i === focusIdx));
      items[focusIdx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      // Closing gives focus back to the button behind, which must not take this press.
      e.preventDefault();
      const f = items[Math.max(focusIdx, 0)];
      if (f) {
        if (f.dataset.drillApp) { drillApp = f.dataset.drillApp; focusIdx = -1; renderResults(''); }
        else if (f.dataset.back !== undefined) { drillApp = null; focusIdx = -1; renderResults(''); }
        else activateResult(f);
      }
    } else if (e.key === 'Escape') {
      if (drillApp && !sInput.value) { drillApp = null; focusIdx = -1; renderResults(''); }
      else closeSearch();
    }
  });

  overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('#hn-s-esc')) closeSearch(); });
  // The search field is the only stop, so Tab stays in it while the search is open.
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Search all apps');
  overlay.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const stops = [...overlay.querySelectorAll('input,button,a[href],[tabindex="0"]')].filter((x) => x.getClientRects().length);
    const at = stops.indexOf(document.activeElement);
    e.preventDefault();
    (stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length] || sInput).focus();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !e.defaultPrevented) { e.preventDefault(); openSearch(); }
    if (e.key === 'Escape' && overlay.classList.contains('hn-open')) closeSearch();
  });

  searchPill.addEventListener('click', openSearch);

  // Exposed so pages can bake their own nav buttons into a template
  // (e.g. Zen Garden's re-rendered side panel) instead of relying on
  // fragile post-hoc DOM injection that gets wiped on re-render.
  window.hubNavSwitch = toggleSwitcher;
  window.hubNavSearch = openSearch;

  // Always populate root with the floating pills — mount functions decide whether to show it
  root.appendChild(swWrap);
  const hnDivider = document.createElement('div');
  hnDivider.className = 'hn-divider';
  root.appendChild(hnDivider);
  root.appendChild(searchPill);

  /* ─────────────────────────────────────────
     HELPER: make a nav-injected icon button
  ───────────────────────────────────────── */
  function makeNavBtn(cls, tipClass, tipText, svgPath, clickFn) {
    const btn = document.createElement('div');
    btn.className = cls;
    const tip = document.createElement('div');
tip.className = tipClass;
tip.textContent = tipText;

// 🔥 move tooltip outside (fix clipping)
document.body.appendChild(tip);

const wrap = document.createElement('div');
wrap.className = cls === 'hn-bn-item' ? 'hn-bn-wrap' : 'hn-sb-wrap-inner';
wrap.innerHTML = svgPath;

btn.appendChild(wrap);

// 🔥 custom hover positioning
btn.addEventListener('mouseenter', () => {
  const rect = btn.getBoundingClientRect();
  tip.style.left = rect.right + 8 + 'px';
  tip.style.top = rect.top + rect.height / 2 + 'px';
  tip.style.transform = 'translateY(-50%)';
  tip.style.opacity = '1';
});

btn.addEventListener('mouseleave', () => {
  tip.style.opacity = '0';
});

btn.addEventListener('click', clickFn);

return btn;
  }

  const SW_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="2"/><rect x="13" y="13" width="7.5" height="7.5" rx="2"/></svg>`;
  // A compass searches every app. The magnifier is Study's own search.
  const SR_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2 5.6-5.6 2 2-5.6z"/></svg>`;

  /* ─────────────────────────────────────────
     ASSEMBLE + MOUNT  (per-app strategy)
  ───────────────────────────────────────── */

  function mountInBottomNav(navEl) {
    if (!navEl || navEl.querySelector('.hn-injected')) return;
    root.style.display = 'none';
    document.body.appendChild(root);

    // Always inject — Proc items are icon-only (42×42) so they fit on mobile too
    const makeItem = (svg, label, clickFn) => {
      const el = document.createElement('div');
      el.className = 'bn-item hn-injected';
      el.innerHTML = `<div class="bn-tip">${label}</div><div class="bn-icon-wrap">${svg}</div>`;
      el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', label.replace(' ⌘K', ''));
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } };
      el.onclick = (e) => { e.stopPropagation(); clickFn(e); };
      return el;
    };
    const sep = document.createElement('div');
    sep.className = 'hn-bn-sep';
    navEl.appendChild(sep);
    const apps = makeItem(SW_SVG, 'Switch App', toggleSwitcher);
    apps.classList.add('hn-apps-btn');
    navEl.appendChild(apps);
    navEl.appendChild(makeItem(SR_SVG, 'Search all apps ⌘K', openSearch));
  }

  function mountInStudyNav(navEl) {
    document.body.appendChild(root);
    root.style.display = 'none';

    // Always inject — labels hidden on mobile via CSS so items stay compact
    const makeItem = (emoji, label, clickFn) => {
      const a = document.createElement('a');
      a.className = 'nav-item hn-injected';
      a.style.cursor = 'pointer';
      a.setAttribute('role', 'button');
      a.setAttribute('aria-label', label);
      const iconSpan = document.createElement('span');
      iconSpan.className = 'nav-icon';
      iconSpan.textContent = emoji;
      const labelSpan = document.createElement('span');
      labelSpan.className = 'nav-label';
      labelSpan.textContent = label;
      a.appendChild(iconSpan);
      a.appendChild(labelSpan);
      a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); clickFn(e); });
      return a;
    };

    if (window.innerWidth >= 1024) {
      // Desktop sidebar: add separator before items
      const sep = document.createElement('div');
      sep.style.cssText = 'height:1px;width:60%;margin:2px auto 4px;background:rgba(91,141,239,0.12);flex-shrink:0;';
      navEl.appendChild(sep);
    }
    navEl.appendChild(makeItem('⬡', 'Apps', toggleSwitcher));
    navEl.appendChild(makeItem('🔍', 'Search', openSearch));
  }

  function showMobileNavOverlay() { /* no-op — kept for safety */ }

  // v8: mount inside the new compact .v8-nav pill
  function mountInStudyV8Nav(navEl) {
    document.body.appendChild(root);
    root.style.display = 'none';

    const makeItem = (emoji, label, clickFn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v8-nav-item hn-injected';
      b.setAttribute('aria-label', label);
      b.dataset.tab = 'hub-' + label.toLowerCase();
      const ic = document.createElement('span');
      ic.className = 'v8-nav-icon';
      ic.textContent = emoji;
      const lb = document.createElement('span');
      lb.className = 'v8-nav-label';
      lb.textContent = label;
      b.appendChild(ic); b.appendChild(lb);
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); clickFn(e); });
      return b;
    };
    navEl.appendChild(makeItem('⬡', 'Apps',   toggleSwitcher));
    navEl.appendChild(makeItem('🔍', 'Search', openSearch));
  }

  // ── Helpers exposed for hub-nav navFunc indirection ──
  // Used by APP_NAV_MANIFEST.study entries
  window.__hub_focus_capture__ = function() {
    if (typeof window.v8GoTo === 'function') window.v8GoTo('today');
    setTimeout(() => {
      const i = document.getElementById('v8CaptureInput');
      if (i) i.focus();
    }, 200);
  };
  window.__hub_add_deadline__ = function() {
    if (typeof window.v7AddDeadline === 'function') {
      if (typeof window.v8GoToSub === 'function') window.v8GoToSub('review~analytics');
      setTimeout(window.v7AddDeadline, 300);
      return;
    }
    if (typeof window.v8GoTo === 'function') window.v8GoTo('review');
    setTimeout(() => {
      const el = document.getElementById('deadlineLabel');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.focus(), 350);
      }
    }, 200);
  };

  /* ── TRACKER HUB INTEGRATION (Search Pill) ── */
  function mountInHubHeader() {
    const header = document.querySelector('header');
    if (!header) return;
    root.style.display = 'none'; 
    document.body.appendChild(root);

    const searchWrapper = document.createElement('div');
    searchWrapper.style.cssText = 'margin-top: 4px; animation: up 0.9s 0.4s cubic-bezier(.16,1,.3,1) both; display: flex; justify-content: center;';
    const pill = document.createElement('div');
    pill.className = 'date-pill'; 
    pill.style.cssText = 'cursor:pointer; transition:all 0.3s ease; border:1px solid rgba(255,255,255,0.1); display:flex; align-items:center; gap:8px; padding:8px 20px;';
    pill.innerHTML = `
      ${SR_SVG}
      <span style="color:var(--muted2); font-size:11px; font-family:'JetBrains Mono',monospace; letter-spacing:0.1em; text-transform:uppercase;">Quick Search</span>
      <span style="color:rgba(255,255,255,0.1);">·</span>
      <kbd style="font-family:'JetBrains Mono',monospace; font-size:9px; opacity:0.3;">⌘K</kbd>
    `;

    pill.onmouseover = () => { pill.style.borderColor = 'rgba(255,255,255,0.25)'; pill.style.background = 'rgba(255,255,255,0.08)'; pill.style.transform = 'translateY(-1px)'; };
    pill.onmouseout = () => { pill.style.borderColor = 'rgba(255,255,255,0.14)'; pill.style.background = 'rgba(255,255,255,0.04)'; pill.style.transform = 'translateY(0)'; };
    pill.onclick = (e) => { e.stopPropagation(); openSearch(); };
    searchWrapper.appendChild(pill);
    (document.getElementById('hub-search-slot') || header).appendChild(searchWrapper);
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'hn-choose';
    choose.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span>Menu</span>';
    choose.setAttribute('aria-label', 'Menu');
    choose.title = 'Menu';
    choose.setAttribute('aria-haspopup', 'dialog');
    choose.addEventListener('click', () => window.RavelTop && window.RavelTop.menu());
    searchWrapper.appendChild(choose);
    // A new person sees the demo of the apps first, then picks.
    if (readHidden().ask) {
      if (window.hubDemos && window.hubDemos.waiting && window.hubDemos.waiting()) window.addEventListener('hub-demos-seen', () => chooseApps(true), { once: true });
      else chooseApps(true);
    }
  }

  // The shared menu in ravel-bar.js asks for these.
  window.hubMenuKit = {
    apps: () => { const on = visibleApps().map((a) => a.id); return APPS.filter((a) => a.id !== 'hub').map((a) => ({ id: a.id, name: a.label, color: a.color, icon: GLYPH[a.id], on: on.includes(a.id) })); },
    setApp: (id, on) => {
      const off = APPS.filter((a) => a.id !== 'hub' && (a.id === id ? !on : !visibleApps().some((x) => x.id === a.id))).map((a) => a.id);
      if (off.length < APPS.length - 1) saveHidden(off);
    },
    choose: () => chooseApps(false), shown: () => visibleApps().filter((a) => a.id !== 'hub').length, install: () => install(), canInstall: () => !!installWay() };

  // Asks a new person which apps they want. With one app chosen, it opens at once.
  const ABOUT = {
    study: 'What to study now, classes you can miss, marks you need to pass', proc: 'Earn your shows and games by studying first',
    rituals: 'One habit, sleep and your small routines', shopping: 'What you can still spend today, bills included',
  };
  function chooseApps(first) {
    if (document.querySelector('.hn-chooser')) return;
    const box = document.createElement('dialog'), all = APPS.filter((a) => a.id !== 'hub');
    const picked = new Set(first ? [] : visibleApps().map((a) => a.id));
    box.className = 'hn-chooser';
    box.setAttribute('aria-labelledby', 'hn-choose-title');
    box.innerHTML = `<h2 id="hn-choose-title" tabindex="-1" autofocus>${first ? 'Which apps do you want?' : 'Choose your apps'}</h2>
      <p>${first ? 'Pick what you’ll use. Pick just one and it opens by itself from now on.' : 'Hidden apps keep their data. With one app, it opens by itself.'}</p>
      <div class="hn-choices">${all.map((a) => `<button type="button" data-app="${a.id}" aria-pressed="${picked.has(a.id)}" style="--c:${a.color}">${glyph(a)}<span><b>${a.label}</b><small>${ABOUT[a.id]}</small></span><i aria-hidden="true"></i></button>`).join('')}</div>
      <p class="hn-c-note">Get the others back any time from the Menu.</p>
      <div class="hn-c-do">${first && window.hubDemos && window.hubDemos.trial ? '<button type="button" data-sample>Try sample data</button>' : ''}<button type="button" data-all>${first ? 'Keep all' : 'Cancel'}</button><button type="button" data-go></button></div>`;
    const go = box.querySelector('[data-go]');
    const paint = () => {
      const one = picked.size === 1 && all.find((a) => picked.has(a.id));
      go.disabled = !picked.size;
      go.textContent = one ? 'Open ' + one.label : picked.size ? 'Keep ' + picked.size + ' apps' : 'Pick an app';
    };
    const finish = () => { box.close(); box.remove(); };
    box.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.app, on = !picked.has(id);
      if (on) picked.add(id); else picked.delete(id);
      b.setAttribute('aria-pressed', String(on));
      paint();
    }));
    const leave = () => { if (first) saveHidden([]); finish(); };
    box.querySelector('[data-all]').addEventListener('click', leave);
    const sample = box.querySelector('[data-sample]');
    if (sample) sample.addEventListener('click', () => window.hubDemos.trial());
    box.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
    go.addEventListener('click', () => {
      // Leaving the app on screen out leads to the main window, which offers an undo.
      const gone = currentId !== 'hub' && !picked.has(currentId) && picked.size > 1;
      if (gone) try { sessionStorage.setItem(HID_KEY, currentId); } catch (_) {}
      saveHidden(all.filter((a) => !picked.has(a.id)).map((a) => a.id));
      finish();
      if (gone) goTo('index.html');
      else if (picked.size === 1) goTo(all.find((a) => picked.has(a.id)).file);
    });
    paint();
    document.body.appendChild(box);
    box.showModal();

    // An open sample stays in front, and the choice waits behind it.
    const sampleBox = document.querySelector('.hd-trial[open]');
    if (sampleBox) { sampleBox.close(); sampleBox.showModal(); }
  }

  // Final Router Logic
  function tryMount() {
    root.style.display = 'flex'; 

    if (currentId === 'hub') { 
      mountInHubHeader(); 
      return; 
    }

    if (currentId === 'proc') {
      const ensureProcNav = () => {
        const nav = document.getElementById('bottom-nav');
        if (nav) mountInBottomNav(nav);
      };
      ensureProcNav();
      setInterval(() => { if (!document.hidden && !window.ravelBehind?.()) ensureProcNav(); }, 1000);
      addEventListener('ravel-front', ensureProcNav);
      return;
    }

    if (currentId === 'study') {
      // v8: prefer the new .v8-nav, fall back to legacy #bottomNav
      const v8nav = document.getElementById('v8Nav');
      if (v8nav) { mountInStudyV8Nav(v8nav); return; }
      const nav = document.getElementById('bottomNav');
      if (nav) { mountInStudyNav(nav); return; }
    }

    if (currentId === 'rituals') {
      // Rituals has its own Switch app / Search buttons under its name
      // (they call window.hubNavSwitch / hubNavSearch), so no floating pills.
      root.style.display = 'none';
      document.body.appendChild(root);
      return;
    }

    if (currentId === 'shopping') {
      // Budget bakes its own Switch App/Search into its header as two
      // more round icon buttons, matching its Sync/Alerts (see Shopping-List.html)
      // instead of this generic pill — so, like Zen/Rituals, it stays off always.
      root.style.display = 'none';
      document.body.appendChild(root);
      return;
    }

    // Fallback: show floating pills
    root.style.display = 'flex';
    document.body.appendChild(root);
  }

  // Nav may be dynamically rendered, so wait a tick
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(tryMount, 200));
  } else {
    setTimeout(tryMount, 200);
  }

  /* ─────────────────────────────────────────
     AUTO-INDEX THIS APP (after paint)
  ───────────────────────────────────────── */
  let executeHashNav = null;
  if (currentId !== 'hub') {
    // ── NAVIGATION: fire early so it feels instant, not like a "robot click" ──
    // Apps finish their own DOMContentLoaded init in <100ms; 200ms is safe for all.
    // A retry at 600ms catches any app that needs extra setup time.
    executeHashNav = function (hash) {
      if (!hash) return;

      function tryNav(attempt) {
        if (hash.startsWith('#hn-call~')) {
          // SPA navigation: "#hn-call~navigateTo~library" → window.navigateTo('library')
          const rest     = hash.slice('#hn-call~'.length);
          const tildeIdx = rest.indexOf('~');
          const func     = rest.slice(0, tildeIdx);
          const arg      = decodeURIComponent(rest.slice(tildeIdx + 1));
          const fn       = window[func];
          if (typeof fn === 'function') {
            // Handle compound arg: "detail~seriesId" → fn('detail', 'seriesId')
            if (arg.includes('~')) {
              const argParts = arg.split('~');
              fn(argParts[0], argParts[1]);
            } else {
              fn(isNaN(arg) ? arg : Number(arg));
            }
            history.replaceState(null, '', location.pathname); // clean hash so refresh won't re-fire
          } else if (attempt < 3) {
            // Function not ready yet — retry (handles slow-init apps)
            setTimeout(() => tryNav(attempt + 1), attempt === 1 ? 400 : 600);
          }
        } else if (hash.startsWith('#hn-')) {
          // Scroll-based: "#hn-schedule" → resolve to real section element
          scrollToIndexedElement(hash.slice(1));
        }
      }

      setTimeout(() => tryNav(1), 200); // first attempt: feels near-instant
    };
    executeHashNav(location.hash);

    // ── INDEX BUILDING: separate, runs later so it never blocks navigation ──
    setTimeout(() => saveIndex(), 1200);
  }

  // A button inside a card does its own job, so only a press on the rest of the card is a press on its link.
  const linkAt = (e) => { const x = e.target instanceof Element && e.target.closest('a[href], button'); return x && x.matches('a') ? x : null; };
  document.addEventListener('click', (e) => {
    const a = linkAt(e);
    if (!a || a.target || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute('href');
    if (!inShell && !sampled(href)) return;
    if (!APPS.some((app) => app.file === fileOf(href) && app.id !== currentId)) return;
    e.preventDefault();
    e.stopPropagation();
    goTo(href);
  }, true);

  // app.html starts an app while the pointer rests on its link or the finger goes down.
  if (inShell) {
    let rest = 0;
    const warm = (e) => {
      clearTimeout(rest);
      const a = linkAt(e), href = a && a.getAttribute('href');
      if (!href || a.target || sampled(href) || !APPS.some((app) => app.file === fileOf(href) && app.id !== currentId)) return;
      rest = setTimeout(() => toShell({ hub: 'warm', href }), e.type === 'pointerdown' ? 0 : 120);
    };
    document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') warm(e); }, { passive: true, capture: true });
    document.addEventListener('pointerdown', warm, { passive: true, capture: true });
  }

  /* ── BROWSER TAB ──
     The tab carries the app's own logo. While a timer runs it shows the clock,
     and a ring round the logo fills up. A worker keeps it on time in a tab that is not in front. */
  const alone = window.parent === window;
  const tabIcon = (part) => {
    const app = APPS.find((a) => a.id === currentId) || APPS[0], ring = part == null ? '' : `<rect x="1.5" y="1.5" width="29" height="29" rx="8.5" fill="none" stroke="${app.color}" stroke-opacity=".3" stroke-width="3"/><rect x="1.5" y="1.5" width="29" height="29" rx="8.5" fill="none" stroke="${app.color}" stroke-width="3" pathLength="100" stroke-dasharray="${Math.round(part * 100)} 100"/>`;
    const size = ring ? 22 : 32, edge = (32 - size) / 2;
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${ring}<g transform="translate(${edge} ${edge}) scale(${size / 32})">${app.id === 'hub' ? `<g transform="scale(.03125)">${MARK}</g>` : `<rect width="32" height="32" rx="${ring ? 6 : 9}" fill="${app.color}"/><g transform="translate(4 4)" fill="none" stroke="#0b0f18" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[app.id]}</g>`}</g></svg>`);
  };
  let icon = '', plain = document.title, shown = '', clockRead = null, clockWork = null;
  const setIcon = (part) => {
    const next = tabIcon(part);
    if (next === icon) return;
    icon = next;
    if (!alone) return;
    let link = document.querySelector('link[rel=icon]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
    link.type = 'image/svg+xml'; link.href = icon;
  };
  // ONE TIMER AT A TIME. Study and Breaks each leave their clock in ravel_live_<app>, so the top bar of every app can show it.
  // A timer that starts asks the other one to pause, through ravel_pause_<app>. A closed Study does it when it opens, back to that moment.
  const OTHER = { study: 'proc', proc: 'study' }[currentId];
  let pauseMine = null, ran = false, lastSec = null, way = 0, left = null;
  const alive = (id, x) => !!x && (id === 'study' ? !!localStorage.getItem('study_live_session_v1') : Date.now() - x.at < 20000);
  const liveOf = (id) => { try { const x = JSON.parse(localStorage.getItem('ravel_live_' + id)); return alive(id, x) ? x : null; } catch (_) { return null; } };
  const secNow = (x) => Math.max(0, x.sec + (x.state === 'running' ? x.way * Math.floor((Date.now() - x.at) / 1000) : 0));
  const leave = (now) => {
    if (!OTHER) return;
    try {
      if (!now) { if (left) localStorage.removeItem('ravel_live_' + currentId); left = null; lastSec = null; way = 0; return; }
      const sec = String(now.clock).split(':').reduce((n, x) => n * 60 + (+x || 0), 0);
      if (lastSec !== null && Math.abs(sec - lastSec) === 1) way = sec - lastSec;
      lastSec = sec;
      const next = { state: now.state, sec, way: way || (now.plannedSec ? -1 : 1), at: Date.now() };
      if (left && left.state === next.state && left.way === next.way && Math.abs(secNow(left) - sec) < 2 && next.at - left.at < 5000) return;
      left = next;
      localStorage.setItem('ravel_live_' + currentId, JSON.stringify(next));
    } catch (_) {}
  };
  const takeTurn = () => {
    const x = OTHER && liveOf(OTHER);
    if (!x || x.state !== 'running') return;
    try {
      localStorage.setItem('ravel_live_' + OTHER, JSON.stringify({ ...x, state: 'paused', sec: secNow(x), at: Date.now() }));
      localStorage.setItem('ravel_pause_' + OTHER, String(Date.now()));
    } catch (_) {}
    window.RavelTop?.say?.((OTHER === 'study' ? 'Study' : 'Breaks') + ' timer paused');
  };
  addEventListener('storage', (e) => {
    if (!OTHER || e.key !== 'ravel_pause_' + currentId || !e.newValue) return;
    localStorage.removeItem(e.key);
    if (pauseMine) pauseMine(+e.newValue);
  });
  window.hubTimers = () => ['study', 'proc'].map((id) => { const x = liveOf(id); return x && { id, state: x.state, at: x.at, sec: secNow(x) }; }).filter(Boolean)
    .sort((a, b) => (b.state === 'running') - (a.state === 'running') || b.at - a.at);

  const paintTab = () => {
    let now = null;
    try { now = clockRead && clockRead(); } catch (_) {}
    const word = now && (now.state === 'ended' ? 'Done' : now.state === 'paused' ? `Paused ${now.clock}` : now.clock);
    setIcon(now ? (now.state === 'ended' ? 1 : now.part) : null);
    shown = now ? `${word} · ${now.title}` : '';
    const title = shown || plain;
    if (document.title !== title) document.title = title;
    const run = !!now && now.state === 'running';
    if (clockRead || left) leave(now);
    if (run && !ran) takeTurn();
    ran = run;
    if (run && !clockWork) {
      try {
        const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'], { type: 'text/javascript' }));
        const worker = new Worker(url); worker.onmessage = paintTab; clockWork = () => { worker.terminate(); URL.revokeObjectURL(url); };
      } catch (_) { const timer = setInterval(paintTab, 1000); clockWork = () => clearInterval(timer); }
    }
    if (!run && clockWork) { clockWork(); clockWork = null; }
  };
  // `pause` stops this app's timer for the other one. `going` says the timer was already on, so this is no start.
  window.hubClock = (read, pause, going) => { clockRead = read; pauseMine = pause || null; if (going) ran = true; paintTab(); };
  // An app that renames its page while a timer runs changes the title that comes back afterwards.
  if (document.querySelector('title')) new MutationObserver(() => {
    if (document.title === (shown || plain)) return;
    plain = document.title;
    if (shown) document.title = shown;
  }).observe(document.querySelector('title'), { childList: true });
  paintTab();
  // Study's timer loads after this file.
  const follow = () => {
    const session = window.Study && window.Study.session;
    if (!session) return;
    const read = () => { const now = session.current(); return now && now.mine === false ? null : now; };
    session.on(() => window.hubClock(read, session.pauseAt));
    window.hubClock(read, session.pauseAt, true);
  };
  if (currentId === 'study') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(follow));
    else setTimeout(follow);
  }

  if (inShell) {
    const look = (hub) => toShell({ hub, app: currentId, title: document.title, icon, live: !!shown, color: document.querySelector('meta[name=theme-color]')?.content });

    // A hidden app rests. Its frames wait until it is on screen again.
    const frame = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
    let away = false, waiting = new Map(), nextId = -1;
    window.requestAnimationFrame = (fn) => {
      if (!away) return frame(fn);
      waiting.set(nextId, fn);
      return nextId--;
    };
    window.cancelAnimationFrame = (id) => { if (!waiting.delete(id)) cancel(id); };
    let paused = [], pauseTimer = 0;
    const pause = () => {
      paused = document.getAnimations().filter((a) => a.playState === 'running');
      paused.forEach((a) => a.pause());
    };

    window.addEventListener('message', (e) => {
      if (e.source !== window.parent || !e.data) return;
      if (e.data.hub === 'hide') {
        away = true;
        closeSwitcher();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        pauseTimer = setTimeout(pause, 400);
      }
      if (e.data.hub === 'show') {
        away = false;
        clearTimeout(pauseTimer);
        paused.forEach((a) => { try { a.play(); } catch (_) {} });
        paused = [];
        const held = waiting;
        waiting = new Map();
        held.forEach((fn) => frame(fn));
        const hash = String(e.data.hash || '');
        if (hash.startsWith('#hn-')) executeHashNav?.(hash);
        else if (hash) location.hash = hash;
      }
    });

    const title = document.querySelector('title');
    if (title) new MutationObserver(() => look('title')).observe(title, { childList: true });
    const color = document.querySelector('meta[name=theme-color]');
    if (color) new MutationObserver(() => look('title')).observe(color, { attributes: true });

    // The app is ready to show once its first picture is drawn.
    let said = false;
    const ready = () => { if (!said) { said = true; look('ready'); } };
    // Study keeps a cover on until its page is drawn, and lifts it by itself.
    const covered = () => document.documentElement.classList.contains('v8-booting');
    const drawn = () => {
      if (covered()) return void setTimeout(drawn, 30);
      frame(() => frame(ready));
      setTimeout(ready, 400);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drawn);
    else drawn();
  }

})();