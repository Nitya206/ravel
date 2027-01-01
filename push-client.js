/**
 * push-client.js · TRACKERS HUB — notifications
 * ============================================================================
 * Two jobs:
 *
 *  1. SUBSCRIBE this device for push (permission → subscription → Supabase).
 *
 *  2. PLAN what deserves a notification, and write those rows to Supabase so
 *     the server can deliver them while your phone is locked.
 *
 * Why the planning happens here and not on the server: your apps already
 * implement the attendance maths, the streak rules and the skip calculator.
 * Re-implementing all of that in a Deno function would mean two copies of the
 * same logic drifting apart. So the client — which has the real data in
 * localStorage — decides, and the server just delivers on time.
 *
 * Every notification carries a stable `key`. Re-planning upserts on it, so
 * opening the app fifty times refreshes the plan rather than queuing fifty
 * copies of the same reminder.
 *
 * iOS: push only works when the site is added to the Home Screen. In a Safari
 * tab the permission prompt may appear but nothing will ever be delivered.
 */
(function () {
  'use strict';

  if (window.__TRACKERS_PUSH__) return;

  var CFG        = window.TRACKERS_SYNC_CONFIG || {};
  var VAPID      = CFG.vapidPublicKey || '';
  var PREFS_KEY  = 'push_prefs_v1';     // shared by the account. Whether this device is on comes from its own subscription.
  var PLAN_DAYS   = 7;   // dated one-offs (exams) — safe to book well ahead
  // Recurring daily reminders get a SHORT horizon on purpose. The plan is
  // rebuilt every time you open any tracker, so a long horizon just means
  // queuing five identical "3 overdue" messages for days you'll never see
  // them in that form. Short horizon = always current, never nagging.
  var RECUR_DAYS  = 3;

  /* ── preferences (never synced — each device opts in separately) ──────── */
  // Set when someone turns this device off, so it stays off. The prefix keeps it out of sync.
  var OFF_KEY    = '__sync_push_off';

  var DEFAULTS = {
    enabled:        false,
    digest:         true,   // one morning message
    digestHour:     8,
    attendance:     true,   // subjects below goal
    zenStreak:      true,   // evening nudge if today isn't marked
    zenHour:        21,
    exams:          true,   // 7 / 3 / 1 / 0 days out
    gate:           true,   // procrastination unlock earned
    timers:         true,   // when a timer ends
    rituals:        true,   // a reminder as each Rituals window opens
    windows:        true,   // todos & sessions planned for a window, as it opens
    budget:         true,   // evening money check-in, plus 80% / 100% of the month
    budgetHour:     21,
    classes:        true,   // a class or a timed exam is about to start
    smart:          false,  // off until someone turns it on: reminders wait for a class or a study session to end
    usual:          []      // keys of reminders that keep their usual time
  };
  var CLASS_LEAD = 10, EXAM_LEAD = 60;   // minutes before the start
  function prefs() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); }
    catch (_) { return Object.assign({}, DEFAULTS); }
  }
  function setPrefs(p) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(Object.assign(prefs(), p))); } catch (_) {}
  }

  function log()  { if (CFG.debug) console.log.apply(console, ['%c[push]', 'color:#f5b800;font-weight:600'].concat([].slice.call(arguments))); }
  function warn() { console.warn.apply(console, ['%c[push]', 'color:#f5b800;font-weight:600'].concat([].slice.call(arguments))); }

  /* ── small helpers ────────────────────────────────────────────────────── */
  function LS(k, fallback) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch (_) { return fallback; }
  }
  function localDate(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function atHour(daysAhead, hour) {
    var d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setHours(hour, 0, 0, 0);
    return d;
  }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true || window.name === 'hub-app-standalone';
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
           (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function urlB64ToUint8Array(b64) {
    var pad = '='.repeat((4 - (b64.length % 4)) % 4);
    var raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  /** The sync layer already holds an authenticated Supabase client — reuse it. */
  function sync() { return window.__TRACKERS_SYNC__; }
  function client() {
    var s = sync();
    return (s && s._internal && s._internal.client) || null;
  }
  function userId() {
    var s = sync();
    return (s && s._internal && s._internal.userId) || null;
  }

  /* ══════════════════════════════════════════════════════════════════
     SUBSCRIPTION
  ══════════════════════════════════════════════════════════════════ */
  async function enable() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('This browser can’t get notifications.');
    }
    if (!VAPID) throw new Error('vapidPublicKey is missing from sync-config.js');
    if (isIOS() && !isStandalone()) {
      throw new Error('On iPhone, add this site to your Home Screen first. Safari tabs can’t get notifications.');
    }
    if (!client() || !userId()) {
      throw new Error('Sign in first. Notifications go to your account.');
    }

    var perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications weren’t allowed (' + perm + ').');

    await subscribe();
    try { localStorage.removeItem(OFF_KEY); } catch (_) {}
    setPrefs({ enabled: true });
    log('enabled');
    await plan();                       // schedule immediately, don't wait for a reload
    return true;
  }

  async function subscribe() {
    var reg = await navigator.serviceWorker.ready;
    await saveSubscription(await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToUint8Array(VAPID)
    }));
  }

  async function saveSubscription(sub) {
    var j = sub.toJSON();
    var r = await client().from('push_subscriptions').upsert({
      user_id:    userId(),
      endpoint:   j.endpoint,
      p256dh:     j.keys.p256dh,
      auth:       j.keys.auth,
      device:     localStorage.getItem('__sync_device_v1') || null,
      user_agent: navigator.userAgent.slice(0, 300)
    }, { onConflict: 'user_id,endpoint' });
    if (r.error) {
      // By far the most common first-run failure: the schema was never run.
      // A raw "relation does not exist" tells you nothing actionable.
      if (/does not exist|schema cache|relation/i.test(r.error.message || '')) {
        throw new Error('The push tables are missing. Run supabase-push-schema.sql in the Supabase SQL editor (setup step 1), then try again.');
      }
      throw r.error;
    }
  }

  // Turns off this device only. The account's reminders stop once no device is left to get them.
  async function disable() {
    try {
      var reg = await registration();
      var sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      var c = client(), uid = userId();
      if (sub) {
        if (c && uid) await c.from('push_subscriptions').delete().eq('user_id', uid).eq('endpoint', sub.endpoint);
        await sub.unsubscribe();
      }
      if (c && uid) {
        var left = await c.from('push_subscriptions').select('endpoint').eq('user_id', uid);
        if (!left.error && !(left.data || []).length) {
          setPrefs({ enabled: false });
          await c.from('scheduled_pushes').delete().eq('user_id', uid).is('sent_at', null);
        }
      }
    } catch (e) { warn('disable failed', e); }
    log('disabled');
  }

  // A page opened from a file has no service worker, and asking for one throws.
  async function registration() {
    try { return navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null; } catch (_) { return null; }
  }

  function placeName(ua) {
    ua = ua || '';
    var kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac'
      : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Another device';
    var browser = /Edg/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return kind + (browser && !/^iP/.test(kind) ? ', ' + browser : '');
  }

  // Lists every place that gets this account's notifications. Each installed copy and browser is one place.
  async function drawPlaces(box) {
    var c = client(), uid = userId();
    if (!box || !c || !uid) return;
    var got = await c.from('push_subscriptions').select('user_id,endpoint,p256dh,auth,device,user_agent,created_at').eq('user_id', uid);
    var own = await mySubscription(), here = own && own.endpoint, rows = got.data || [];
    if (got.error) { warn('could not list the devices', got.error); rows = []; }
    box.hidden = !rows.length; box.textContent = '';
    if (!rows.length) return;
    box.innerHTML = '<div class="tpush-row"><div><b>Where they go</b><small>Every app or browser you turned them on in. Old ones stay until you remove them.</small></div></div>';
    rows.sort(function (a, b) { return (b.endpoint === here) - (a.endpoint === here) || String(b.created_at || '').localeCompare(String(a.created_at || '')); });
    rows.forEach(function (row) {
      var mine = row.endpoint === here, name = placeName(row.user_agent), el = document.createElement('div');
      var when = row.created_at ? 'Added ' + new Date(row.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      el.className = 'tpush-row'; el.innerHTML = '<div><span></span><small role="status"></small></div>';
      var note = el.querySelector('small'); el.querySelector('span').textContent = name;
      note.textContent = [mine ? 'This device' : '', when].filter(Boolean).join(' · ');
      if (!mine) {
        var b = document.createElement('button'), gone = false, before = note.textContent;
        var label = function () { b.textContent = gone ? 'Undo' : 'Remove'; b.setAttribute('aria-label', (gone ? 'Undo removing ' : 'Remove ') + name + (when ? ', ' + when.toLowerCase() : '')); };
        b.type = 'button'; b.className = 'tpush-btn tpush-small'; label();
        b.onclick = async function () {
          b.disabled = true;
          try {
            var t = c.from('push_subscriptions'), out = gone ? await t.upsert(row, { onConflict: 'user_id,endpoint' }) : await t.delete().eq('user_id', uid).eq('endpoint', row.endpoint);
            if (out.error) throw out.error;
            gone = !gone; label(); note.textContent = gone ? 'Removed. It comes back if you open Ravel there.' : before;
          } catch (e) { warn('could not change a device', e); note.textContent = 'That didn’t work. Check your internet and try again.'; }
          b.disabled = false; b.focus();
        };
        el.appendChild(b);
      }
      box.appendChild(el);
    });
  }

  /** The subscription this device holds and may show, or null. */
  async function mySubscription() {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return null;
    var reg = await registration();
    return reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
  }
  // Sets this device up by itself once the account uses notifications. The system wants one tap
  // before it allows any, so a device that was never asked gets a small card with that button.
  var settled = false;
  async function setUpHere() {
    if (settled || !client() || !userId() || !VAPID || !innerWidth) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return;
    if ((isIOS() && !isStandalone()) || localStorage.getItem(OFF_KEY)) return;
    try {
      if (await mySubscription()) { settled = true; return await saveSubscription(await mySubscription()); }
      if (!prefs().enabled) return;
      if (Notification.permission === 'granted') { settled = true; await subscribe(); schedulePlan(); }
      else if (Notification.permission === 'default') { settled = true; offer(); }
    } catch (e) { settled = false; warn('could not set this device up', e); }
  }
  function offer() {
    if (document.querySelector('.tpush-offer,.tpush-sheet')) return;
    style();
    var el = document.createElement('section');
    el.className = 'tpush-card tpush-offer';
    el.setAttribute('aria-labelledby', 'tpush-offer-title');
    el.innerHTML = '<p class="tpush-h" id="tpush-offer-title">Get notifications here too?</p>' +
      '<p class="tpush-sub" role="status">They’re on for your account, just not here yet.</p>' +
      '<div class="tpush-pair"><button type="button" class="tpush-btn" data-no>Not here</button><button type="button" class="tpush-btn primary" data-yes>Turn on</button></div>';
    var note = el.querySelector('.tpush-sub');
    el.querySelector('[data-no]').onclick = function () { try { localStorage.setItem(OFF_KEY, '1'); } catch (_) {} el.remove(); };
    el.querySelector('[data-yes]').onclick = async function () {
      try { await enable(); note.textContent = 'Done. Notifications are on for this device.'; el.querySelector('.tpush-pair').remove(); setTimeout(function () { el.remove(); }, 2500); }
      catch (e) { note.textContent = Notification.permission === 'denied' ? 'They’re blocked for this app. Allow them in your device settings.' : e.message; }
    };
    document.body.appendChild(el);
  }

  /** Fires a notification immediately, to prove the pipeline works. */
  async function test() {
    var c = client();
    if (!c) throw new Error('Not connected to Supabase.');
    var sess = await c.auth.getSession();
    var token = sess.data.session && sess.data.session.access_token;
    if (!token) throw new Error('You’re not signed in.');
    var res = await fetch((CFG.supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/push-dispatch', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ test: true })
    });
    var out = await res.json().catch(function () { return {}; });
    if (res.status === 404) {
      throw new Error('The push-dispatch function is not deployed yet. Run: npx supabase functions deploy push-dispatch (setup step 3).');
    }
    if (res.status === 500 && /VAPID/i.test(out.error || '')) {
      throw new Error('The function is deployed but its VAPID secrets are missing (setup step 2).');
    }
    if (!res.ok) throw new Error((out.error || ('Function returned ' + res.status)) + (out.detail ? ' — ' + out.detail : ''));
    if (!out.sent) throw new Error('No devices on this account yet. Turn on the switch above first.');
    return out;
  }

  /* ══════════════════════════════════════════════════════════════════
     THE PLANNER
     Reads the same localStorage the apps use, and works out what is
     worth interrupting you for over the next few days.
  ══════════════════════════════════════════════════════════════════ */

  /* Small talk helpers. Every message reads as one short sentence. */
  function names(list, max) {
    max = max || 3;
    if (list.length > max) return list.slice(0, max).join(', ') + ' +' + (list.length - max) + ' more';
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function first(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function rupees(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function hm(m) { m = m % 1440; var h = Math.floor(m / 60) % 12 || 12, mm = m % 60; return h + (mm ? ':' + String(mm).padStart(2, '0') : '') + (m < 720 ? ' am' : ' pm'); }
  function dayAt(day) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + day); return d; }

  /** The subject furthest below its attendance goal, and how many others are. */
  function lowAttendance() {
    var att = LS('attendanceState_v1', {}) || {}, risky = [];
    (att.subjects || []).forEach(function (s) {
      if (!s || s.archived) return;
      var present = parseInt(s.currentPresent != null ? s.currentPresent : s.present || 0) || 0;
      var held    = parseInt(s.currentTotal   != null ? s.currentTotal   : s.total   || 0) || 0;
      if (held < 3) return;                                 // too early to judge
      var duty = (s.history || []).filter(function (h) { return h && h.type === 'duty'; }).length;
      var pct  = ((present + duty) / held) * 100, goal = parseFloat(s.goal) || 75;
      if (pct < goal) risky.push({ name: String(s.name || 'One course').split(':')[0].trim(), pct: pct, gap: goal - pct });
    });
    risky.sort(function (a, b) { return a.pct - b.pct; });
    return risky.length ? { worst: risky[0], more: risky.length - 1 } : null;
  }

  /** What belongs to one part of the day: Study todos, planned sessions and rituals. */
  var WIN_DEF = { dawn: ['Early morning', 360, 480], morning: ['Morning', 480, 720], afternoon: ['Afternoon', 720, 1020],
                  evening: ['Evening', 1020, 1260], night: ['Night', 1260, 1440] };
  function windowsOf(dk, p) {
    var R = LS('rituals_v1', {}) || {}, parts = R.parts || {}, log = (R.log || {})[dk] || {}, found = {};
    function win(t) {
      if (/^\d{1,2}:\d{2}$/.test(t)) { var q = t.split(':'); return { id: t, from: +q[0] * 60 + +q[1] }; }   // older rituals hold a clock time
      var d = WIN_DEF[t]; if (!d) return null;
      var o = parts[t] || {}, from = o.from != null ? o.from : d[1], to = o.to != null ? o.to : d[2];
      return { id: t, name: d[0], from: from, to: to <= from ? to + 1440 : to };
    }
    function put(t, text, app) {
      var w = win(t); if (!w) return;
      var g = found[w.id] || (found[w.id] = { w: w, items: [], apps: {} });
      if (g.items.indexOf(text) < 0) g.items.push(text);
      g.apps[app] = true;
    }
    function parseD(s) { var q = s.split('-'); return new Date(+q[0], +q[1] - 1, +q[2], 12); }
    function due(r) {
      if (r.paused || (r.created && dk < r.created)) return false;
      var sc = r.schedule || {};
      if (sc.type === 'every') {
        var n = Math.round((parseD(dk) - parseD(sc.start || r.created || dk)) / 86400000);
        return n >= 0 && n % Math.max(1, sc.every || 1) === 0;
      }
      return (sc.days || []).indexOf(parseD(dk).getDay()) !== -1;
    }
    if (p.windows) {
      ((LS('todosState_v4', {}) || {}).todos || []).forEach(function (t) {
        if (t && !t.ritual && !t.completed && !t.archived && t.dueDate === dk && t.dueWindow && !(t.notDone && t.notDoneDate === dk)) put(t.dueWindow, t.task, 'Study-Schedule-Pro');
      });
      ((LS('phub_schedule', {}) || {})[dk] || []).forEach(function (e) { if (e && e.win) put(e.win, e.title + (e.eps ? ' ' + e.eps : ''), 'Procrastination-Hub'); });
    }
    if (p.rituals) (Array.isArray(R.routines) ? R.routines : []).forEach(function (r) {
      if (!r || !due(r)) return;
      (r.times || []).forEach(function (t, i) {
        var e = log[r.id + '|' + i];
        if (!e || ['done', 'skip', 'miss'].indexOf(e.s) < 0) put(t, r.name, 'rituals-tracker');
      });
    });
    return Object.keys(found).map(function (id) { return found[id]; }).sort(function (a, b) { return a.w.from - b.w.from; });
  }
  function pageOf(apps) { var a = Object.keys(apps); return a.length === 1 ? './' + a[0] + '.html' : './index.html'; }

  /** The morning message. The title carries the one thing that matters most. */
  function planMorning(rows, p, taken) {
    var todos = (LS('todosState_v4', {}) || {}).todos || [], exams = LS('exams_v1', []) || [], srs = LS('studypro_v7_srs', {}) || {};
    var low = p.attendance ? lowAttendance() : null;
    for (var day = 0; day < PLAN_DAYS; day++) {
      var when = atHour(day, p.digestHour), dk = localDate(when), said = [], reason = false, study = false, gone = when <= new Date(), urgent = false;

      if (p.exams) {
        var next = null;
        exams.forEach(function (e) {
          if (!e || !e.date || e.rating || e.archived) return;
          var days = Math.round((new Date(e.date + 'T12:00:00') - dayAt(day)) / 86400000);
          if (days >= 0 && days <= 14 && (!next || days < next.days)) next = { days: days, e: e };
        });
        if (next) {
          study = true; urgent = next.days <= 1;
          if ([0, 1, 3, 7].indexOf(next.days) >= 0) reason = true;
          said.push({ rank: next.days < 2 ? 0 : 2, text: ((next.e.subject || '') + ' ' + (next.e.name || 'exam')).trim() + (next.days === 0 ? ' is today' : next.days === 1 ? ' is tomorrow' : ' in ' + next.days + ' days') });
        }
      }

      if (day < RECUR_DAYS) {
        if (p.digest) {
          var open = todos.filter(function (t) { return t && !t.ritual && !t.completed && !t.archived && t.dueDate; });
          var due = open.filter(function (t) { return t.dueDate === dk; }), late = open.filter(function (t) { return !t.notDone && t.dueDate < dk; });
          due.sort(function (a, b) { var r = { High: 0, Medium: 1, Low: 2 }; return (r[a.priority] != null ? r[a.priority] : 1) - (r[b.priority] != null ? r[b.priority] : 1); });
          if (due.length) { reason = study = true; said.push({ rank: 1, text: due.length === 1 ? due[0].task + ' is due today' : due.length + ' things due, ' + due[0].task + ' first' }); }
          // Old tasks alone are worth a message today and tomorrow only.
          if (late.length) { study = true; if (day < 2) reason = true; said.push({ rank: 4, text: late.length === 1 ? late[0].task + ' is still open' : late.length + ' older ones still open' }); }
          var cards = 0;
          Object.keys(srs).forEach(function (s) { Object.keys(srs[s] || {}).forEach(function (id) { var c = srs[s][id]; if (c && c.due && !c.suspended && new Date(c.due) <= when) cards++; }); });
          if (cards) { reason = study = true; said.push({ rank: 5, text: cards + (cards === 1 ? ' card' : ' cards') + ' to review' }); }
          var loose = ((LS('phub_schedule', {}) || {})[dk] || []).filter(function (e) { return e && !e.win; }).length;
          if (loose) { reason = true; said.push({ rank: 7, text: loose + ' planned for your break' }); }
        }
        if (p.budget) ((LS('budget_v1', {}) || {}).plans || []).forEach(function (pl) {
          if (!pl.done && pl.date === dk) { reason = true; said.push({ rank: 3, text: pl.name + ' ' + rupees(pl.amt) + ' is planned today', money: true }); }
        });
        // Low attendance joins any message, and speaks alone on Mondays.
        if (low) {
          study = true; if (when.getDay() === 1) reason = true;
          said.push({ rank: 3, text: low.worst.name + ' attendance is ' + Math.floor(low.worst.pct) + '%' + (low.more ? ' (+' + low.more + ' more low)' : '') + ', so don’t skip today' });
        }
        windowsOf(dk, p).forEach(function (g) {
          if (Math.abs(g.w.from - p.digestHour * 60) > 30) return;
          reason = true; if (!gone) taken[dk + g.w.id] = true;
          said.push({ rank: 6, text: 'This morning: ' + names(g.items) });
        });
      }
      if (!reason) continue;
      said.sort(function (a, b) { return a.rank - b.rank; });
      var rest = said.slice(1, 4).map(function (x) { return first(x.text) + '.'; }).join(' ');
      rows.push({ key: 'morning:' + dk, pick: true, exam: urgent, send_at: when.toISOString(), title: first(said[0].text), body: rest || 'Nothing else this morning.',
                  url: study ? './Study-Schedule-Pro.html' : said.every(function (x) { return x.money; }) ? './Shopping-List.html' : './index.html', tag: 'morning' });
    }
  }

  /** The evening message. Zen and money share it when they share an hour. */
  function planEvening(rows, p, taken) {
    var zen = LS('zen_garden_data', { days: {} }) || {}, marked = zen.days || {}, b = LS('budget_v1', null), today = localDate();
    var spent = b ? (b.expenses || []).filter(function (e) { return e.date === today; }).reduce(function (s, e) { return s + (+e.amt || 0); }, 0) : 0;
    for (var day = 0; day < RECUR_DAYS; day++) {
      var hours = {}, dk = localDate(dayAt(day));
      function put(hour, x) { (hours[hour] = hours[hour] || []).push(x); }
      if (p.budget && b && b.months) put(p.budgetHour, spent && day === 0
        ? { say: 'log anything after the ' + rupees(spent) + ' you spent', title: rupees(spent) + ' logged today', body: 'Anything else to add?', url: './Shopping-List.html#log' }
        : { say: 'log what you spent', title: 'Spend anything today?', body: 'Add it while you remember.', url: './Shopping-List.html#log' });
      if (p.zenStreak && !marked[dk] && !(zen.skipped || {})[dk]) {
        // The streak of a later evening depends on days that have not happened yet.
        var streak = 0, cur = dayAt(-1);
        if (day === 0) while (marked[localDate(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
        put(p.zenHour, streak ? { habit: true, say: 'keep your ' + streak + '-day habit streak', title: 'Keep your ' + streak + '-day habit streak', body: 'Mark today before midnight.', url: './rituals-tracker.html#progress' }
          : { habit: true, say: 'mark today in Daily', title: 'How did today go?', body: 'Mark it in Daily before midnight.', url: './rituals-tracker.html#progress' });
      }
      Object.keys(hours).forEach(function (hour) {
        var when = atHour(day, +hour), list = hours[hour], gone = when <= new Date();
        windowsOf(dk, p).forEach(function (g) {
          if (Math.abs(g.w.from - hour * 60) > 30) return;
          if (!gone) taken[dk + g.w.id] = true;
          list.push({ say: 'do ' + names(g.items), title: names(g.items), body: 'Before you sleep.', url: pageOf(g.apps) });
        });
        var one = list.length === 1 && list[0];
        rows.push({ key: 'evening:' + dk + ':' + hour, pick: true, habit: list.some(function (x) { return x.habit; }), send_at: when.toISOString(), title: one ? one.title : (['', '', 'Two', 'Three', 'Four'][list.length] || 'A few') + ' quick things before bed',
                    body: one ? one.body : first(names(list.map(function (x) { return x.say; }))) + '.', url: one ? one.url : './index.html', tag: 'evening',
                    nudge: { say: list.map(function (x) { return x.say; }), last: 1410 } });
      });
    }
  }

  /** One message as each part of the day opens, unless the morning or evening one already said it. */
  function planWindows(rows, p, taken) {
    for (var day = 0; day < RECUR_DAYS; day++) {
      var base = dayAt(day), dk = localDate(base);
      windowsOf(dk, p).forEach(function (g) {
        var when = new Date(base); when.setHours(Math.floor(g.w.from / 60), g.w.from % 60, 0, 0);
        if (taken[dk + g.w.id]) return;
        var many = g.items.length > 1, end = g.w.to != null ? 'Any time before ' + hm(g.w.to) + '.' : 'Time for it now.';
        rows.push({ key: 'window:' + dk + 'T' + g.w.id, pick: true, send_at: when.toISOString(), title: many ? (g.w.name || hm(g.w.from)) + ': ' + g.items.length + ' things' : g.items[0],
                    body: many ? names(g.items, 4) + '. ' + end : end, url: pageOf(g.apps), tag: 'window-' + g.w.id,
                    nudge: { say: ['do ' + names(g.items)], last: g.w.to != null ? g.w.to : 1410 } });
      });
    }
  }

  /** Todos with an exact time. Those due at the same minute share one message. */
  function planTimes(rows, p) {
    if (!p.windows) return;
    var todos = (LS('todosState_v4', {}) || {}).todos || [];
    for (var day = 0; day < RECUR_DAYS; day++) {
      var base = dayAt(day), dk = localDate(base), at = {};
      todos.forEach(function (t) {
        if (!t || t.completed || t.archived || t.dueDate !== dk || !/^\d{1,2}:\d{2}$/.test(t.dueTime || '') || (t.notDone && t.notDoneDate === dk)) return;
        (at[t.dueTime] = at[t.dueTime] || []).push(t);
      });
      Object.keys(at).forEach(function (time) {
        var q = time.split(':'), when = new Date(base), list = at[time]; when.setHours(+q[0], +q[1], 0, 0);
        if (when <= new Date()) return;
        var subject = list[0].subject && list[0].subject !== 'Other' ? list[0].subject + ', ' : '';
        rows.push({ key: 'todo-time:' + dk + 'T' + time, send_at: when.toISOString(), title: list.length > 1 ? list.length + ' things due now' : (list[0].task || 'Task') + ' is due now',
                    body: list.length > 1 ? names(list.map(function (t) { return t.task || 'Task'; }), 4) : subject + hm(+q[0] * 60 + +q[1]), url: './Study-Schedule-Pro.html', tag: 'todo-time-' + time });
      });
    }
  }

  /** Reminders the person or the agent set, at the exact time. */
  function planReminders(rows) {
    var list = LS('ravel_reminders_v1', []) || [];
    for (var day = 0; day < RECUR_DAYS; day++) {
      var base = dayAt(day), dk = localDate(base);
      list.forEach(function (r) {
        if (!r || !r.text || !/^\d{2}:\d{2}$/.test(r.time || '') || (r.days ? r.days.indexOf(base.getDay()) < 0 || dk < r.date : r.date !== dk)) return;
        var q = r.time.split(':'), when = new Date(base); when.setHours(+q[0], +q[1], 0, 0);
        if (r.auto || when > new Date()) rows.push({ key: 'remind:' + r.id + ':' + dk + 'T' + r.time, pick: !!r.auto, send_at: when.toISOString(), title: r.text, body: 'Your reminder for ' + hm(+q[0] * 60 + +q[1]), url: './index.html', tag: 'remind-' + r.id });
      });
    }
  }

  /** The month's money at 80% and when it runs out, once each per month. */
  function planBudget(rows, p) {
    var b = LS('budget_v1', null), ym = localDate().slice(0, 7), m = b && b.months && b.months[ym];
    if (!p.budget || !m || !m.income || m.perDay) return;   // daily money has no month to run out of
    var pct = m.savePct != null ? m.savePct : (b.savePct || 0);
    var extra = (b.incomes || []).filter(function (x) { return !x.toSavings && (x.date || '').slice(0, 7) === ym; })
      .reduce(function (s, x) { return s + x.amt; }, 0);
    var spendable = m.income - Math.round(m.income * pct / 100) + (m.topUp || 0) + extra;
    var used = (b.expenses || []).filter(function (e) { return (e.date || '').slice(0, 7) === ym; })
      .reduce(function (s, e) { return s + (+e.amt || 0); }, 0)
      + (b.owed || []).filter(function (o) { return !o.paid; }).reduce(function (s, o) { return s + o.amt; }, 0);
    if (spendable <= 0) return;
    // Skipped once the Budget app has already shown the same alert this month
    var seen = (b.alerted || {})[ym] || {}, soon = new Date(Date.now() + 60000).toISOString();
    if (used >= spendable && !seen.m100) {
      rows.push({ key: 'budget:100:' + ym, pick: true, send_at: soon, title: 'This month’s money is used up', body: rupees(used) + ' of ' + rupees(spendable) + ' spent.', url: './Shopping-List.html', tag: 'budget-alert', nudge: { say: ['check this month’s money'], last: 1410 } });
    } else if (used >= spendable * 0.8 && used < spendable && !seen.m80) {
      rows.push({ key: 'budget:80:' + ym, pick: true, send_at: soon, title: rupees(spendable - used) + ' left this month', body: 'You’ve used ' + Math.floor(used / spendable * 100) + '% of it.', url: './Shopping-List.html', tag: 'budget-alert', nudge: { say: ['check this month’s money'], last: 1410 } });
    }
  }

  /**
   * The running study session with the steps still ahead, or null when nothing runs.
   * Study replays the same plan in advance() of src/session.js.
   */
  function session() {
    var l = LS('study_live_session_v1', null);
    if (!l || l.state !== 'running' || !Array.isArray(l.plan) || !Array.isArray(l.segments) || !l.segments.length) return null;
    var check = (LS('study_focus_prefs_v1', {}) || {}).checkMin || 90, tail = l.segments[l.segments.length - 1], counted = 0, had = 0, steps = [];
    l.segments.slice(0, -1).forEach(function (s) {
      var sec = Math.max(0, (s.end - s.start) / 1000) || 0;
      if (s.step === 'study' || s.step === 'process') counted += sec;
      if (s.p === tail.p && s.step !== 'pause') had += sec;
    });
    var at = tail.start;
    for (var i = tail.p; i < l.plan.length; i++) {
      var x = l.plan[i], done = (x.done || 0) + (i === tail.p ? had : 0), end = at + Math.max(0, (x.sec || x.check || check * 60) - done) * 1000;
      steps.push({ step: x.step, start: at, end: end, open: !x.sec }); at = end;
    }
    return { id: l.id, counted: counted, steps: steps, subject: tail.subjectId, task: tail.taskId, rest: l.plan.every(function (x) { return x.step === 'break'; }) };
  }

  /** The break that study unlocks. It is booked only while a session runs, for the moment the study hours are reached. */
  function planGate(rows, p) {
    var run = p.gate && session();
    if (!run) return;
    var today = localDate(), g = LS('phub_gate_v1', {}) || {};
    if (g.next && g.next.from <= today) g = Object.assign({}, g, g.next);
    var ts = (LS('todosState_v4', {}) || {}).todayStats || {}, cycle = (parseFloat(g.study) || 2.5) * 3600;
    var studied = (ts.date && ts.date !== new Date().toDateString() ? 0 : parseFloat(ts.studied) || 0) + run.counted;
    var round = Math.floor(studied / cycle), left = (round + 1) * cycle - studied;
    for (var i = 0; i < run.steps.length; i++) {
      var s = run.steps[i], sec = (s.end - s.start) / 1000;
      if (s.step === 'break') continue;
      if (left > sec) { left -= sec; continue; }
      var when = new Date(s.start + left * 1000);
      rows.push({ key: 'gate:' + today + ':' + round, pick: true, send_at: when.toISOString(), title: 'Break unlocked', body: 'You studied for it. Your break is ready.',
        url: './Procrastination-Hub.html', tag: 'gate', nudge: { say: ['take the break you earned'], last: 1439 } });
      return;
    }
  }

  /**
   * iOS freezes a web app in the background, so its own countdown can't fire there. Each step end is booked with the server.
   * The server sends a key once, so the key holds the session and the minute.
   */
  function planTimer(rows, p) {
    if (!p.timers) return;
    var run = session(), now = Date.now(), NAME = { study: 'Study', process: 'Process', break: 'Break' };
    if (run) {
      var todo = run.task != null && ((LS('todosState_v4', {}) || {}).todos || []).find(function (t) { return t && String(t.id) === String(run.task); });
      run.steps.forEach(function (s, i) {
        var next = run.steps[i + 1];
        if (s.end <= now) return;
        rows.push({ key: 'timer:' + run.id + ':' + Math.round(s.end / 60000), send_at: new Date(s.end).toISOString(),
          title: run.rest ? 'Break over' : next ? NAME[s.step] + ' done. ' + NAME[next.step] + ' next' : s.open ? 'Still studying?' : 'Session complete',
          body: run.rest ? 'Ready when you are.' : todo && todo.task ? todo.task : Math.round((s.end - s.start) / 60000) + ' min finished.',
          url: './Study-Schedule-Pro.html', tag: 'timer' });
      });
      return;
    }

    // A timer saved by an older version of Study.
    var t = LS('activeTimer', null), mins = t && !t.live && !t.isPaused && t.startTimestamp ? parseFloat(t.targetMinutes || t.durationMinutes || 0) : 0, end = mins ? t.startTimestamp + mins * 60000 : 0;
    if (end > now) rows.push({ key: 'timer:end:' + Math.round(end / 60000), send_at: new Date(end).toISOString(), title: Math.round(mins) + ' min done', body: 'Take a break.', url: './Study-Schedule-Pro.html', tag: 'timer' });
  }

  /** Classes and timed exams, from the timetable with its skips, shifts, holidays and make-ups. */
  function agenda(dk) { try { return window.ClassDay ? window.ClassDay.on(dk).filter(function (x) { return x.kind === 'class' || x.kind === 'exam'; }) : []; } catch (e) { warn('could not read the timetable', e); return []; } }
  function atMin(dk, m) { var q = dk.split('-'); return new Date(+q[0], +q[1] - 1, +q[2], 0, m); }
  function planClasses(rows, p) {
    if (!p.classes) return;
    for (var day = 0; day < PLAN_DAYS; day++) {
      var dk = localDate(dayAt(day)), at = {};
      agenda(dk).forEach(function (x) { var m = x.start - (x.kind === 'exam' ? EXAM_LEAD : CLASS_LEAD); (at[m] = at[m] || []).push(x); });
      Object.keys(at).forEach(function (m) {
        var when = atMin(dk, +m), x = at[m][0], exam = x.kind === 'exam';
        if (when <= new Date()) return;
        rows.push({ key: 'class:' + dk + ':' + m, send_at: when.toISOString(), title: names(at[m].map(function (y) { return y.name; })) + (exam ? ' in 1 hour' : ' in ' + CLASS_LEAD + ' min'),
          body: at[m].map(function (y) { return (y.room ? 'Room ' + y.room + ', ' : '') + hm(y.start) + ' to ' + hm(y.end); }).join('. ') + '.', url: './Study-Schedule-Pro.html', tag: 'class' });
      });
    }
  }

  /* ── The time that suits you. Exams, classes, timers and exact task times never move. ── */
  var GAP = 5, NEAR = 15;   // minutes after a class ends, and minutes within which reminders share one message
  function busyOn(dk) {
    var list = agenda(dk).map(function (x) { return { from: +atMin(dk, x.start), to: +atMin(dk, x.end), why: x.name + ' ends' }; }), run = session();
    if (run && !run.rest) run.steps.forEach(function (s) { if (s.step !== 'break') list.push({ from: s.start, to: s.end, why: 'your study session ends' }); });
    return list.sort(function (a, b) { return a.from - b.from; });
  }
  function settle(rows, p, booked) {
    var fixed = rows.filter(function (r) { return !r.nudge; }), soft = rows.filter(function (r) { return r.nudge; }), days = {}, out = [];
    if (!p.smart) return rows;
    soft.forEach(function (r) {
      var usual = +new Date(r.send_at), dk = localDate(new Date(usual)), busy = days[dk] || (days[dk] = busyOn(dk)), at = usual, why = '';
      busy.forEach(function (b) { if (at >= b.from && at < b.to) { at = b.to + GAP * 60000; why = b.why + ' at ' + hm(new Date(b.to).getHours() * 60 + new Date(b.to).getMinutes()); } });
      if (at === usual) return;

      // A reminder that would come too late to act on keeps its usual time.
      if (at >= +atMin(dk, r.nudge.last)) return;
      r.waits = { usual: usual, why: why };
      if (p.usual.indexOf(r.key) < 0) r.send_at = new Date(at).toISOString(); else r.waits.off = true;
    });
    soft.sort(function (a, b) { return a.send_at < b.send_at ? -1 : a.send_at > b.send_at ? 1 : 0; }).forEach(function (r) {
      // A reminder the AI decided, one that was put back and one whose time has passed each stay on their own.
      var g = out[out.length - 1], at = +new Date(r.send_at), kept = function (x) { return (x.waits && x.waits.off) || x.ai || x.sent || (+new Date(x.send_at) <= Date.now() && !heldFor(x, booked)); };
      if (!g || kept(r) || kept(g) || at - g.first > NEAR * 60000 || at >= +atMin(localDate(new Date(g.first)), g.nudge.last)) { r.first = at; r.parts = [r]; out.push(r); return; }
      var say = g.nudge.say.concat(r.nudge.say);
      out[out.length - 1] = Object.assign({}, g, { send_at: r.send_at, title: (['', '', 'Two', 'Three', 'Four'][say.length] || say.length) + ' quick things', body: first(names(say)) + '.',
        url: g.url === r.url ? g.url : './index.html', tag: 'together', habit: g.habit || r.habit, nudge: { say: say, last: Math.min(g.nudge.last, r.nudge.last) }, waits: g.waits || r.waits, parts: g.parts.concat(r) });
    });
    return fixed.concat(out);
  }

  // An app that a person hid sends nothing. Their switches stay as they were.
  function withoutHidden(p) {
    var off = (LS('hub_apps_v1', {}) || {}).hidden || [], q = Object.assign({}, p);
    // Daily joins the old Habits (zen) and Care (rituals), and is hidden only when both are saved.
    if (off.indexOf('zen') >= 0 && off.indexOf('rituals') >= 0) q.zenStreak = q.rituals = false;
    if (off.indexOf('shopping') >= 0) q.budget = false;
    if (off.indexOf('proc') >= 0) q.gate = false;
    if (off.indexOf('study') >= 0) q.classes = false;
    return q;
  }

  /* ── Reminders booked for later than usual ──
     A held or moved reminder stays in the plan after its usual time has passed. */
  var BOOKED_KEY = '__sync_push_booked';   // this device only
  function heldFor(r, booked) {
    var b = booked[r.key];
    return b && b.at > Date.now() && b.at > b.usual && b.usual === r.usual ? b.at : 0;
  }
  function remember(rows) {
    var had = LS(BOOKED_KEY, {}) || {}, out = {}, now = Date.now();
    Object.keys(had).forEach(function (k) { if (had[k].at <= now && had[k].at > now - 2 * 86400000) out[k] = had[k]; });
    rows.forEach(function (r) { out[r.key] = { at: +new Date(r.send_at), usual: r.usual, tag: r.tag, url: r.url, pick: !!r.pick }; });
    try { localStorage.setItem(BOOKED_KEY, JSON.stringify(out)); } catch (_) {}
  }

  /* ── The AI's choices for the reminders it may decide ── */
  var DECIDED = 'ravel_decisions_v1', PER_DAY = 4, WAKE = 7 * 60, SLEEP = 23 * 60;
  var LINKS = { study: './Study-Schedule-Pro.html', breaks: './Procrastination-Hub.html', habits: './rituals-tracker.html#progress', care: './rituals-tracker.html', money: './Shopping-List.html', home: './index.html' };
  var APP_ID = { study: 'study', breaks: 'proc', habits: 'zen', care: 'rituals', money: 'shopping' };
  function record() {
    var a = LS('ravel_agent_v1', {}) || {}, d = LS(DECIDED, null);
    return a.ok && a.auto && d && d.until > Date.now() && d.items && typeof d.items === 'object' ? d : null;
  }
  function stamp(r) {
    var s = r.title + '\n' + r.body, h = 5381;
    for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function cut(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
  function note(trail, r, action, reason, at) {
    if (trail) trail.push({ key: r.key, action: action, reason: reason, title: r.title, usual: r.usual, at: at || r.usual });
  }

  function decide(rows, rec, p, trail) {
    var by = {}, gone = {}, joins = {}, items = rec.items;
    rows.forEach(function (r) { by[r.key] = r; });
    var same = function (k) { return by[k] && items[k] && stamp(by[k]) === items[k].was; };
    var usual = function (k) { return p.usual.indexOf(k) >= 0; };
    // Where a reminder would go out once its own move is applied.
    var lands = function (k) { var x = items[k]; return x && x.action === 'move' && x.at > rec.made ? x.at : by[k].usual; };
    Object.keys(items).forEach(function (k) {
      var x = items[k];
      if (x && x.action === 'join') (joins[x.into] = joins[x.into] || []).push(k);
    });

    // A joined message is used only when every part of it is still as the AI saw it.
    Object.keys(joins).forEach(function (into) {
      var to = by[into], own = items[into], list = joins[into];
      var fine = to && to.pick && !to.sent && !to.habit && !to.exam && !usual(into) && !(own && (own.action === 'drop' || own.action === 'join')) &&
        list.every(function (k) {
          return by[k] && by[k].pick && !by[k].sent && k !== into && !by[k].habit && !by[k].exam && !usual(k) && same(k) && items[k].intoWas === stamp(to) &&
            (lands(into) > Date.now() || by[k].usual <= Date.now());
        });
      var words = items[list[0]];
      if (!fine || !cut(words.title, 60) || !cut(words.body, 160)) return;
      list.forEach(function (k) {
        gone[k] = true;
        note(trail, by[k], 'join', cut(words.reason, 100) || 'Said together with another one');
      });
      to.title = cut(words.title, 60); to.body = cut(words.body, 160); to.ai = true;
      note(trail, to, 'reword', cut(words.reason, 100) || 'Said together with another one');
    });

    rows.forEach(function (r) {
      var x = items[r.key];
      if (r.pick && !x && joins[r.key] && usual(r.key)) note(trail, r, 'off', 'At its usual time, as you chose');
      if (!r.pick || r.sent || !x || gone[r.key]) return;
      if (usual(r.key)) { note(trail, r, 'off', 'At its usual time, as you chose'); return; }
      var reason = cut(x.reason, 100), fresh = same(r.key);
      if (x.action === 'drop') {
        if (fresh && !r.exam) { gone[r.key] = true; note(trail, r, 'drop', reason || 'Not needed today'); }
        return;
      }
      var changed = false;
      if (x.action === 'move' && !r.exam && x.at > rec.made && localDate(new Date(x.at)) === localDate(new Date(r.usual))) {
        r.send_at = new Date(x.at).toISOString(); changed = true;
      }
      if ((x.action === 'move' || x.action === 'reword') && fresh && !r.habit && cut(x.title, 60) && cut(x.body, 160)) {
        r.title = cut(x.title, 60); r.body = cut(x.body, 160); changed = true;
      }
      if (changed) { r.ai = true; note(trail, r, x.action, reason, +new Date(r.send_at)); }
    });

    var off = (LS('hub_apps_v1', {}) || {}).hidden || [];
    (Array.isArray(rec.extra) ? rec.extra : []).slice(0, PER_DAY).forEach(function (x, i) {
      if (!x || !(x.at > rec.made) || !cut(x.text, 60) || off.indexOf(APP_ID[x.link]) >= 0) return;
      var d = new Date(x.at), key = 'ai:' + rec.made + ':' + i;
      var r = { key: key, pick: true, ai: true, usual: x.at, send_at: d.toISOString(), title: cut(x.text, 60), body: cut(x.reason, 100) || 'Picked by Ravel',
                url: LINKS[x.link] || LINKS.home, tag: 'ai-extra-' + i, nudge: { say: [cut(x.text, 60)], last: 1410 } };
      if (usual(key)) { note(trail, r, 'removed', 'Removed'); return; }
      note(trail, r, 'add', cut(x.reason, 100) || 'Added by Ravel', x.at);
      rows.push(r);
    });
    return rows.filter(function (r) { return !gone[r.key]; });
  }

  // Code has the last word: a few a day, none late at night and none in class.
  function guard(rows, p, trail) {
    var count = {}, classes = {}, gone = {};
    var rank = function (r) { return r.sent || r.exam ? 0 : p.usual.indexOf(r.key) >= 0 ? 1 : 2; };
    rows.filter(function (r) { return r.pick; }).sort(function (a, b) { return rank(a) - rank(b) || new Date(a.send_at) - new Date(b.send_at); }).forEach(function (r) {
      var at = new Date(r.send_at), dk = localDate(at), n = count[dk] || 0;
      if (r.sent || rank(r) === 1) { count[dk] = n + 1; return; }
      var busy = classes[dk] || (classes[dk] = agenda(dk).sort(function (a, b) { return a.start - b.start; }));
      var was = at.getHours() * 60 + at.getMinutes(), m = Math.max(was, WAKE);
      busy.forEach(function (c) { if (m >= c.start && m < c.end) m = c.end + GAP; });
      var late = m >= SLEEP || (m !== was && r.nudge && +atMin(dk, m) >= +atMin(dk, r.nudge.last));
      var why = late ? 'Not at night or in class' : n >= PER_DAY && !r.exam ? 'At most ' + PER_DAY + ' of these a day' : '';
      if (why && !r.exam) { gone[r.key] = true; note(trail, r, 'drop', why); return; }
      count[dk] = n + 1;
      if (m !== was && !late) {
        r.send_at = atMin(dk, m).toISOString();
        note(trail, r, 'move', 'Not at night or in class', +atMin(dk, m));
      }
    });
    return rows.filter(function (r) { return !gone[r.key]; });
  }

  function planners(p) {
    var rows = [], taken = {};
    planMorning(rows, p, taken);
    planEvening(rows, p, taken);
    planWindows(rows, p, taken);
    planTimes(rows, p);
    planGate(rows, p);
    planTimer(rows, p);
    planBudget(rows, p);
    planReminders(rows);
    planClasses(rows, p);
    rows.forEach(function (r) { r.usual = +new Date(r.send_at); });
    return rows;
  }

  // `trail` collects what the AI's choices did, for the list in the bell.
  function build(p, trail) {
    p = withoutHidden(p);
    var rec = record(), booked = LS(BOOKED_KEY, {}) || {};
    // What was booked for a time now past has been sent. It only counts toward the day.
    var fresh = function () {
      return planners(p).map(function (r) {
        var b = booked[r.key];
        if (b && b.at <= Date.now()) { r.sent = true; r.send_at = new Date(b.at).toISOString(); }
        return r;
      });
    };
    var rows = fresh();
    if (rec) {
      try { var list = []; rows = guard(decide(rows, rec, p, list), p, list); if (trail) trail.push.apply(trail, list); }
      catch (e) { warn('could not use the AI choices', e); rows = fresh(); }
    }
    rows = settle(rows, p, booked);
    var now = Date.now();
    return rows.filter(function (r) {
      if (r.sent) return false;
      if (+new Date(r.send_at) > now) return true;
      var held = heldFor(r, booked);
      if (held) r.send_at = new Date(held).toISOString();
      return !!held;
    });
  }

  /** The next day's reminders that the AI may decide, as they stand without it. */
  function candidates() {
    var p = withoutHidden(prefs()), now = Date.now();
    return planners(p).filter(function (r) { var at = +new Date(r.send_at); return r.pick && at > now && at < now + 86400000 && p.usual.indexOf(r.key) < 0; }).map(function (r) {
      return { key: r.key, kind: r.habit ? 'habit' : r.key.split(':')[0], at: r.usual, title: r.title, body: r.body, habit: !!r.habit, exam: !!r.exam, was: stamp(r) };
    });
  }

  /** Today's messages that the AI changed, added or left out. */
  function today() {
    var trail = [], seen = {}, dk = localDate();
    build(prefs(), trail);
    for (var i = trail.length - 1; i >= 0; i--) {
      var x = trail[i];
      if (localDate(new Date(x.at)) === dk && !seen[x.key]) seen[x.key] = x;
    }
    return Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return a.at - b.at; });
  }

  /* ── build the plan and hand it to the server ─────────────────────────── */
  var planning = false, again = false;
  async function plan() {
    var p = prefs();
    if (!p.enabled) return;
    var c = client(), uid = userId();
    if (!c || !uid) return;
    if (planning) { again = true; return; }
    planning = true;

    try {
      var rows = build(p);

      // Clear anything still pending that this plan no longer wants — a todo
      // you finished shouldn't still produce a reminder tonight.
      var keep = rows.map(function (r) { return r.key; });
      var del = c.from('scheduled_pushes').delete().eq('user_id', uid).is('sent_at', null);
      if (keep.length) del = del.not('key', 'in', '(' + keep.map(function (k) { return '"' + k + '"'; }).join(',') + ')');
      await del;

      if (rows.length) {
        var payload = rows.map(function (r) { return { user_id: uid, key: r.key, send_at: r.send_at, title: r.title, body: r.body, url: r.url, tag: r.tag }; });
        var res = await c.from('scheduled_pushes').upsert(payload, { onConflict: 'user_id,key' });
        if (res.error) throw res.error;
      }
      remember(rows);
      log('planned', rows.length, 'notification(s)');
      return rows;
    } catch (e) {
      if (/does not exist|schema cache|relation/i.test((e && e.message) || '')) {
        warn('planning skipped — push tables not created yet (run supabase-push-schema.sql)');
      } else {
        warn('planning failed', e);
      }
    } finally {
      planning = false;
      if (again) { again = false; schedulePlan(); }
    }
  }

  /* ══════════════════════════════════════════════════════════════════
     WIRING
  ══════════════════════════════════════════════════════════════════ */
  // Re-plan when synced data changes, so a todo ticked off on the laptop stops
  // the phone reminding you about it. Debounced — data can change in bursts.
  var replanTimer = null;
  function schedulePlan() {
    if (replanTimer) clearTimeout(replanTimer);
    replanTimer = setTimeout(function () { replanTimer = null; plan(); }, 4000);
  }
  function planNow() { if (replanTimer) { clearTimeout(replanTimer); replanTimer = null; } return plan(); }

  // A phone often locks right after a timer starts, so the timer is booked at once.
  var ran = localStorage.getItem('study_live_session_v1');
  function timerChanged() {
    var now = localStorage.getItem('study_live_session_v1');
    if (now === ran) return;
    ran = now;
    if (prefs().enabled) planNow();
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && replanTimer) planNow(); });
  window.addEventListener('trackers-sync', function (e) {
    var t = e.detail && e.detail.type;
    if (t === 'push' || t === 'remote' || t === 'pull') { schedulePlan(); setUpHere(); }
  });

  navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'resubscribe') enable().catch(function () {});
  });

  // First plan once sync is actually connected — through the same debounce as
  // the sync events, so startup's first pull and this coalesce into ONE plan
  // (it used to run twice), a few seconds in, after the page has settled.
  var waited = 0;
  var boot = setInterval(function () {
    waited += 1000;
    if (userId()) { clearInterval(boot); setUpHere(); if (prefs().enabled) schedulePlan(); }
    else if (waited > 30000) clearInterval(boot);
  }, 1000);

  /**
   * Probes each part of the setup so the sheet can show a checklist instead of
   * making you infer the problem from whichever error surfaced first.
   */
  async function diagnose() {
    var out = {
      tables: 'unknown', functionDeployed: 'unknown',
      subscribed: false, permission: api.permission(),
      standalone: isStandalone(), synced: !!userId(), vapid: !!VAPID
    };

    var reg = await registration();
    out.serviceWorker = !!reg;
    var sub = reg ? await reg.pushManager.getSubscription() : null;
    out.subscribed = !!sub;

    var c = client();
    if (c && userId()) {
      var r = await c.from('push_subscriptions').select('endpoint').limit(1);
      out.tables = r.error
        ? (/does not exist|schema cache|relation/i.test(r.error.message || '') ? 'missing' : 'error')
        : 'ok';
      if (out.tables === 'ok') {
        var mine = await c.from('push_subscriptions').select('endpoint')
                          .eq('user_id', userId());
        out.devicesRegistered = (mine.data || []).length;
      }
    }

    try {
      var sess = c ? await c.auth.getSession() : null;
      var tok = sess && sess.data.session && sess.data.session.access_token;
      if (tok) {
        var res = await fetch((CFG.supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/push-dispatch', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' },
          body: '{}'                       // empty body = dispatch, sends nothing if nothing is due
        });
        out.functionDeployed = res.status === 404 ? 'missing' : (res.ok ? 'ok' : 'error ' + res.status);
      }
    } catch (e) { out.functionDeployed = 'unreachable'; }

    return out;
  }

  var api = {
    enable: enable, disable: disable, test: test, plan: plan, diagnose: diagnose,
    // The messages these settings would book, without sending any.
    preview: function (p) { return build(Object.assign(prefs(), p)); },
    replan: schedulePlan, timerChanged: timerChanged, candidates: candidates, today: today,
    // Whether the server sends this kind to this device, so the app needn't show its own.
    sends: function (k) { var p = withoutHidden(prefs()); return !!(p.enabled && p[k] && userId() && api.permission() === 'granted' && !localStorage.getItem(OFF_KEY)); },
    prefs: prefs, setPrefs: function (p) { setPrefs(p); schedulePlan(); },
    isStandalone: isStandalone, isIOS: isIOS,
    permission: function () { return (typeof Notification !== 'undefined') ? Notification.permission : 'unsupported'; },
    status: async function () {
      var reg = await registration();
      var sub = reg ? await reg.pushManager.getSubscription() : null;
      return {
        enabled: !!(await mySubscription()),
        permission: api.permission(),
        subscribed: !!sub,
        standalone: isStandalone(),
        ios: isIOS(),
        syncedAccount: !!userId(),
        vapidConfigured: !!VAPID
      };
    }
  };
  window.__TRACKERS_PUSH__ = api;
  window.TrackersPush = api;

  /* ══════════════════════════════════════════════════════════════════
     UI · a bell beside the sync dot, and a settings sheet
     Permission must be requested from a real user gesture, so there has
     to be something to tap — this is it.
  ══════════════════════════════════════════════════════════════════ */
  var CSS = '\
.tpush-bell{position:fixed;left:8px;z-index:2147483000;width:9px;height:9px;padding:6px;\
border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;\
background:rgba(6,8,15,.72);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);\
box-shadow:0 0 0 1px rgba(255,255,255,.07),0 2px 10px rgba(0,0,0,.45);\
bottom:calc(112px + env(safe-area-inset-bottom,0px));font-size:10px;line-height:1;\
-webkit-tap-highlight-color:transparent;user-select:none;opacity:.75;transition:opacity .2s}\
.tpush-bell:hover{opacity:1}\
.tpush-navbell{display:flex;align-items:center;justify-content:center}\
.tpush-hubbell{display:inline-flex;align-items:center;justify-content:center;\
margin-left:4px;cursor:pointer;font-size:11px;opacity:.55;padding:3px;order:2;\
transition:opacity .2s,transform .2s}\
.tpush-hubbell:hover{opacity:1;transform:scale(1.15)}\
@media(min-width:769px){.tpush-bell{bottom:46px;left:14px}}\
.tpush-sheet{position:fixed;inset:0;z-index:2147483646;background:rgba(6,8,15,.86);\
-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);display:flex;align-items:center;\
justify-content:center;box-sizing:border-box;\
padding:calc(56px + env(safe-area-inset-top,0px)) 20px calc(56px + env(safe-area-inset-bottom,0px));font-family:"Space Grotesk","DM Sans",system-ui,sans-serif}\
.tpush-card{box-sizing:border-box;width:100%;max-width:420px;background:#12141c;border:1px solid rgba(255,255,255,.1);\
border-radius:18px;padding:0;color:#e8eef8;max-height:100%;display:flex;flex-direction:column;overflow:hidden}\
.tpush-top{flex:none;display:flex;align-items:center;gap:12px;padding:12px 10px 6px 22px}\
.tpush-x{appearance:none;flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:12px;background:none;color:inherit;cursor:pointer}\
.tpush-x:hover{background:rgba(128,140,160,.18)}\
.tpush-x svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}\
.tpush-in{flex:0 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 22px 22px}\
.tpush-h{flex:1;font-size:16px;font-weight:600;margin:0}\
.tpush-sub{font-size:13px;color:rgba(232,238,248,.66);line-height:1.6;margin-bottom:16px}\
.tpush-row{display:flex;align-items:center;justify-content:space-between;gap:12px;\
padding:10px 0;border-top:1px solid rgba(255,255,255,.06);font-size:13px}\
.tpush-row small{display:block;color:rgba(232,238,248,.66);font-size:12px;margin-top:2px}\
.tpush-sw{appearance:none;box-sizing:border-box;width:44px!important;min-width:44px!important;height:44px!important;min-height:44px!important;\
margin:-8px -3px!important;padding:0!important;position:relative;flex-shrink:0;cursor:pointer;border:0!important;background:none!important;box-shadow:none!important}\
.tpush-sw::before,.tpush-sw::after{content:"";position:absolute;transition:background .2s,transform .2s}\
.tpush-sw::before{inset:11px 3px;border-radius:11px;background:rgba(255,255,255,.12)}\
.tpush-sw::after{top:14px;left:6px;width:16px;height:16px;border-radius:50%;background:#fff}\
.tpush-sw[data-on="1"]::before{background:#4ade80}\
.tpush-sw[data-on="1"]::after{transform:translateX(16px)}\
.tpush-btn{width:100%;padding:11px;border-radius:10px;border:1px solid rgba(255,255,255,.13);\
background:rgba(255,255,255,.05);color:#e8eef8;font-size:13px;font-weight:500;cursor:pointer;\
font-family:inherit;margin-top:8px}\
.tpush-btn.primary{background:#4f8ef7;border-color:#4f8ef7;color:#fff}\
.tpush-offer{position:fixed;z-index:9000;right:16px;bottom:calc(24px + env(safe-area-inset-bottom,0px));width:min(360px,calc(100vw - 32px));padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.45)}\
.tpush-pair{display:flex;gap:8px;margin-top:4px}.tpush-pair .tpush-btn{margin:0}\
@media(max-width:899px){.tpush-offer{bottom:calc(100px + env(safe-area-inset-bottom,0px))}}\
.tpush-btn.tpush-small{flex:none;width:auto;min-height:44px;margin:0;padding:0 14px}\
.tpush-msg{font-size:12px;line-height:1.6;margin-top:12px;padding:10px;border-radius:9px;display:none}\
.tpush-msg.show{display:block}\
.tpush-msg.ok{background:rgba(74,222,128,.1);color:#4ade80}\
.tpush-msg.bad{background:rgba(255,107,138,.1);color:#ff6b8a}\
.tpush-num{width:52px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);\
border-radius:7px;color:#fff;padding:5px 7px;font-size:12px;font-family:inherit;text-align:center}';

  function style() {
    if (document.getElementById('tpush-style')) return;
    var el = document.createElement('style');
    el.id = 'tpush-style'; el.textContent = CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  var TOGGLES = [
    ['digest',     'Morning digest',      'One message with what’s due, late and up for review'],
    ['attendance', 'Low attendance',      'In the morning message. On its own only on Mondays'],
    ['exams',      'Exam countdown',      'In the morning message 7, 3 and 1 days before, and on the day'],
    ['zenStreak',  'Habit streak',          'In the evening message if the day is unmarked'],
    ['gate',       'Break unlocked',      'When you earn break time'],
    ['classes',    'Classes and exams',   '10 minutes before a class, with its room. 1 hour before a timed exam'],
    ['timers',     'Timer alerts',        'When a timer or one of its steps ends'],
    ['rituals',    'Ritual reminders',    'As each part of the day starts, unless you’ve ticked it'],
    ['windows',    'Planned times',       'To-dos and sessions, when their part of the day starts or at the time you set'],
    ['budget',     'Money check-in',      'In the evening message, plus alerts at 80% and 100% of the month'],
    ['smart',      'Hold reminders during class', 'Daily, Money and break reminders wait till class or study ends. Off means usual times']
  ];

  /** The reminders that wait, why they wait, and a button that puts each back at its usual time. */
  function drawWaits(box) {
    if (!box) return;
    box.textContent = '';
    var clock = function (ms) { var d = new Date(ms); return (localDate(d) === localDate() ? '' : d.toLocaleDateString('en', { weekday: 'short' }) + ' ') + hm(d.getHours() * 60 + d.getMinutes()); };
    build(prefs()).reduce(function (l, r) { return l.concat((r.parts || []).filter(function (x) { return x.waits; }).map(function (x) { return { r: x, at: +new Date(r.send_at) }; })); }, []).slice(0, 4).forEach(function (x) {
      var w = x.r.waits, row = document.createElement('div'), b = document.createElement('button');
      row.className = 'tpush-row'; row.innerHTML = '<div><span></span><small></small></div>';
      row.querySelector('span').textContent = x.r.title;
      row.querySelector('small').textContent = w.off ? 'Comes at ' + clock(w.usual) + ', its usual time' : 'Moved from ' + clock(w.usual) + ' to ' + clock(x.at) + ', because ' + w.why;
      b.type = 'button'; b.className = 'tpush-btn tpush-small'; b.textContent = w.off ? 'Wait instead' : 'Keep ' + hm(new Date(w.usual).getHours() * 60 + new Date(w.usual).getMinutes());
      b.onclick = function () {
        var list = prefs().usual.filter(function (k) { return k !== x.r.key; });
        api.setPrefs({ usual: w.off ? list : list.concat(x.r.key).slice(-30) });
        drawWaits(box);
        var again = box.querySelector('button'); if (again) again.focus();
      };
      row.appendChild(b); box.appendChild(row);
    });
  }

  /** In AI mode, what the AI did to today's messages, with a way back for each. */
  function drawToday(box, redraw) {
    if (!box) return;
    box.textContent = '';
    var list = record() ? today() : [];
    box.hidden = !list.length;
    if (!list.length) return;
    box.innerHTML = '<div class="tpush-row"><div><b>Today</b></div></div>';
    list.forEach(function (x) {
      var row = document.createElement('div'), back = x.action === 'off' || x.action === 'removed';
      var d = new Date(x.at), time = hm(d.getHours() * 60 + d.getMinutes()), name = time + ', ' + x.title;
      row.className = 'tpush-row'; row.innerHTML = '<div><span></span><small></small></div>';
      row.querySelector('span').textContent = name;
      row.querySelector('small').textContent = (x.action === 'drop' || x.action === 'join' ? 'Left out. ' : '') + x.reason;
      // A time that has passed cannot come back.
      if (x.usual > Date.now()) {
        var b = document.createElement('button'), label = back ? 'Undo' : x.action === 'add' ? 'Remove' : 'Usual';
        b.type = 'button'; b.className = 'tpush-btn tpush-small'; b.textContent = label; b.setAttribute('aria-label', label + ': ' + name);
        b.onclick = function () {
          var keys = prefs().usual.filter(function (k) { return k !== x.key; });
          api.setPrefs({ usual: back ? keys : keys.concat(x.key).slice(-30) });
          redraw();
          var next = box.querySelector('button'); if (next) next.focus();
        };
        row.appendChild(b);
      }
      box.appendChild(row);
    });
  }

  async function sheet() {
    style();
    var st = await api.status();
    // The switch shows this device, because the saved setting follows the account.
    var p  = Object.assign(prefs(), { enabled: !!st.enabled });
    var el = document.createElement('div');
    el.className = 'tpush-sheet';
    document.querySelectorAll('.tpush-offer').forEach(function (x) { x.remove(); });

    var blocked = '';
    if (location.protocol === 'file:') {
      blocked = 'Notifications work in the installed app or on the website, not in a copy opened from a file.';
    } else if (st.ios && !st.standalone) {
      blocked = 'On iPhone, notifications need this site on your Home Screen. Tap Share → <b>Add to Home Screen</b>, open it from there, then come back.';
    } else if (!st.vapidConfigured) {
      blocked = 'vapidPublicKey is missing from sync-config.js.';
    } else if (!st.syncedAccount) {
      blocked = 'Sign in first. Notifications go to your account.';
    } else if (st.permission === 'denied') {
      blocked = /Android/.test(navigator.userAgent)
        ? 'Your phone is blocking them. Hold the Ravel icon, tap <b>App info</b>, then <b>Notifications</b>, and turn them on. If Ravel is not listed there, do the same for Chrome.'
        : 'Your browser is blocking notifications for this site. Allow them in its settings first.';
    }

    function toggle(k, name) {
      return '<button type="button" class="tpush-sw" role="switch" aria-checked="' + !!p[k] + '" aria-label="' + name + '" data-k="' + k + '" data-on="' + (p[k] ? 1 : 0) + '"></button>';
    }

    el.innerHTML =
      '<div class="tpush-card">' +
        '<div class="tpush-top"><p class="tpush-h">Notifications</p>' +
        '<button type="button" class="tpush-x" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div>' +
        '<div class="tpush-in">' +
        '<p class="tpush-sub">' +
          (blocked ? blocked
                   : 'These arrive even when the app is closed. Pick what’s worth a buzz.') +
        '</p>' +
        (blocked ? '' :
          '<div class="tpush-row"><div><b>Enabled on this device</b>' +
          '<small>Turn on each device separately</small></div>' +
          toggle('enabled', 'Enabled on this device') + '</div>' +
          '<div class="tpush-places" hidden></div>' +
          TOGGLES.map(function (t) {
            return '<div class="tpush-row"><div>' + t[1] + '<small>' + t[2] + '</small></div>' +
                   toggle(t[0], t[1]) + '</div>';
          }).join('') +
          '<div class="tpush-today" hidden></div>' +
          '<div class="tpush-waits"></div>' +
          '<div class="tpush-row"><div>Times<small>Morning hour · habit hour · money hour</small></div><div>' +
          '<input class="tpush-num" id="tpush-dh" type="number" min="0" max="23" value="' + p.digestHour + '"> ' +
          '<input class="tpush-num" id="tpush-zh" type="number" min="0" max="23" value="' + p.zenHour + '"> ' +
          '<input class="tpush-num" id="tpush-bh" type="number" min="0" max="23" value="' + p.budgetHour + '"></div></div>' +
          '<button class="tpush-btn primary" id="tpush-test">Send a test notification</button>' +
          '<button class="tpush-btn" id="tpush-check">Check setup</button>') +
        (!st.syncedAccount && /^Sign in/.test(blocked) && window.TrackersSync && window.TrackersSync.signIn ? '<button class="tpush-btn primary" id="tpush-signin">Sign in</button>' : '') +
        '<button class="tpush-btn" id="tpush-close">Close</button>' +
        '<div class="tpush-msg" id="tpush-msg"></div></div>' +
      '</div>';

    document.body.appendChild(el);
    var places = function () { return drawPlaces(el.querySelector('.tpush-places')).catch(function (e) { warn('could not list the devices', e); }); };
    places();
    var lists = function () { drawToday(el.querySelector('.tpush-today'), lists); drawWaits(el.querySelector('.tpush-waits')); };
    lists();
    var msg = el.querySelector('#tpush-msg'), signIn = el.querySelector('#tpush-signin');
    if (signIn) signIn.onclick = function () { el.querySelector('#tpush-close').click(); window.TrackersSync.signIn(); };
    function say(kind, text) { msg.className = 'tpush-msg show ' + kind; msg.innerHTML = text; }

    function shut() { document.removeEventListener('keydown', esc, true); el.remove(); }
    function esc(e) { if (!el.isConnected) shut(); else if (e.key === 'Escape') { e.stopPropagation(); shut(); } }
    document.addEventListener('keydown', esc, true);
    el.querySelector('#tpush-close').onclick = el.querySelector('.tpush-x').onclick = shut;
    // A tap on the empty space around the window closes it.
    el.addEventListener('click', function (e) { if (e.target === el) shut(); });

    el.querySelectorAll('.tpush-sw').forEach(function (sw) {
      sw.onclick = async function () {
        var k = sw.dataset.k, on = sw.dataset.on !== '1';
        if (k === 'enabled') {
          try {
            if (on) { say('ok', 'Asking for permission…'); await enable(); say('ok', 'Notifications are on.'); }
            else    { await disable(); localStorage.setItem(OFF_KEY, '1'); say('ok', 'Notifications are off.'); }
            places();
          } catch (err) { say('bad', err.message); return; }
        } else {
          api.setPrefs(JSON.parse('{"' + k + '":' + on + '}'));
          lists();
        }
        sw.dataset.on = on ? '1' : '0'; sw.setAttribute('aria-checked', String(on));
      };
    });

    var dh = el.querySelector('#tpush-dh'), zh = el.querySelector('#tpush-zh');
    if (dh) dh.onchange = function () { api.setPrefs({ digestHour: Math.max(0, Math.min(23, +dh.value || 8)) }); };
    if (zh) zh.onchange = function () { api.setPrefs({ zenHour:    Math.max(0, Math.min(23, +zh.value || 21)) }); };
    var bh = el.querySelector('#tpush-bh');
    if (bh) bh.onchange = function () { api.setPrefs({ budgetHour: Math.max(0, Math.min(23, +bh.value || 21)) }); };

    var cb = el.querySelector('#tpush-check');
    if (cb) cb.onclick = async function () {
      cb.disabled = true; say('ok', 'Checking…');
      try {
        var d = await diagnose();
        var mark = function (ok) { return ok ? '✅' : '❌'; };
        // Both of these can only be checked once signed in (diagnose() needs an
        // authenticated client to reach them) — showing them as failures on top
        // of "Signed in to sync" made a single logged-out device look like it
        // had three separate broken things, when there's really just one.
        var needsSync = function (label) { return '⏳ ' + label + ' — checked once you\'re signed in to sync'; };
        var lines = [
          mark(d.vapid)                     + ' VAPID key in sync-config.js',
          mark(d.synced)                    + ' Signed in to sync',
          mark(d.standalone)                + ' Opened from Home Screen',
          mark(d.permission === 'granted')  + ' Notification permission (' + d.permission + ')',
          mark(d.serviceWorker)             + ' Service worker',
          !d.synced ? needsSync('Database tables')
            : mark(d.tables === 'ok')           + ' Database tables' + (d.tables === 'missing' ? ' — run supabase-push-schema.sql (step 1)' : ''),
          !d.synced ? needsSync('push-dispatch function')
            : mark(d.functionDeployed === 'ok') + ' push-dispatch function' + (d.functionDeployed === 'missing' ? ' — deploy it (step 3)' : ''),
          mark(d.subscribed)                + ' This device subscribed'
        ];
        var bad = lines.filter(function (l) { return l.indexOf('❌') === 0; });
        say(bad.length ? 'bad' : 'ok', lines.join('<br>'));
      } catch (err) { say('bad', err.message); }
      cb.disabled = false;
    };

    var tb = el.querySelector('#tpush-test');
    if (tb) tb.onclick = async function () {
      tb.disabled = true; say('ok', 'Sending…');
      try { var r = await test(); var here = await mySubscription(); say(here ? 'ok' : 'bad', here ? 'Sent. It should appear ' + (r.sent > 1 ? 'here and on your other devices ' : '') + 'in a second.' : 'Sent, but not to this device. Turn on "Enabled on this device" above first.'); }
      catch (err) { say('bad', err.message); }
      tb.disabled = false;
    };
  }

  /** Same hosts the sync dot uses: nav pill on Study/Proc, footer on the Hub. */
  function findNav() {
    return document.getElementById('v8Nav')
        || document.getElementById('bottom-nav')
        || document.querySelector('.hub-footer')
        || null;
  }

  var bell = null;
  /** The bell's name says whether the browser lets alerts through. */
  function nameBell() {
    var state = !('Notification' in window) ? 'not supported here'
      : ({ granted: 'allowed', denied: 'blocked' })[Notification.permission] || 'not set up';
    var name = 'Notification settings, ' + state;
    if (bell && bell.getAttribute('aria-label') !== name) { bell.setAttribute('aria-label', name); bell.title = name; }
  }
  function mountBell() {
    if (CFG.hideIndicator || !document.body) return;
    style();

    // Page supplies its own button (Zen) — nothing to add.
    if (document.querySelector('[data-tpush-baked]')) {
      if (bell) { try { bell.remove(); } catch (_) {} bell = null; }
      return;
    }

    var nav = findNav();

    if (nav) {
      // Already sitting in the current nav — nothing to do.
      // The study app moves the bell beside its nav, so any place on the page counts.
      if (bell && bell.classList.contains('tpush-navbell') && bell.isConnected) { nameBell(); return; }
      if (bell) { try { bell.remove(); } catch (_) {} }

      if (nav.classList && nav.classList.contains('hub-footer')) {
        bell = document.createElement('span');
        bell.className = 'tpush-hubbell';
        bell.textContent = '🔔';
        bell.title = 'Notification settings';
      } else if (nav.id === 'v8Nav') {
        bell = document.createElement('button');
        bell.type = 'button';
        bell.className = 'v8-nav-item tpush-navbell';
        bell.innerHTML = '<span class="v8-nav-icon">🔔</span>';
      } else {
        bell = document.createElement('div');
        bell.className = 'bn-item tpush-navbell';
        bell.innerHTML = '<div class="bn-tip">Alerts</div><div class="bn-icon-wrap"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5V7a4 4 0 0 1 8 0v4.500l1 1H3zM6.500 14.200h3"/></svg></div>';
      }
      bell.setAttribute('role', 'button');
      bell.setAttribute('aria-haspopup', 'dialog');
      nameBell();
      bell.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); sheet(); });
      nav.appendChild(bell);
      return;
    }

    // No bottom pill here — keep the floating bell.
    if (bell && bell.classList.contains('tpush-bell')) { nameBell(); return; }
    if (bell) { try { bell.remove(); } catch (_) {} }
    bell = document.createElement('div');
    bell.className = 'tpush-bell';
    bell.textContent = '🔔';
    bell.title = 'Notification settings';
    bell.setAttribute('role', 'button');
    bell.setAttribute('aria-haspopup', 'dialog');
    nameBell();
    bell.onclick = sheet;
    document.body.appendChild(bell);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBell);
  else mountBell();
  // The host navs are rebuilt on navigation, dropping our item with them.
  setInterval(function () { if (!window.ravelBehind || !window.ravelBehind()) mountBell(); }, 1500);
  window.addEventListener('ravel-front', mountBell);

  api.openSettings = sheet;
  log('ready');
})();
