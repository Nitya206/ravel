/* Budget core — reads what you type or paste into an expense.
   Shared by the Budget app and the Hub's quick-log box, so both read "chai 20"
   the same way and guess the same category. */
(function () {
  'use strict';

  // Words that point at a category before you've taught the app your own
  var KEYWORDS = {
    food: ['chai', 'tea', 'coffee', 'lunch', 'dinner', 'breakfast', 'snack', 'snacks', 'maggi', 'thali', 'canteen', 'mess',
           'zomato', 'swiggy', 'pizza', 'burger', 'juice', 'milk', 'bread', 'fruit', 'fruits', 'biryani', 'dosa', 'samosa',
           'food', 'blinkit', 'zepto', 'instamart', 'icecream', 'ice', 'cafe', 'restaurant', 'dominos', 'kfc', 'mcd', 'water'],
    travel: ['auto', 'uber', 'ola', 'rapido', 'bus', 'metro', 'train', 'cab', 'taxi', 'petrol', 'fuel', 'diesel', 'rickshaw',
             'toll', 'parking', 'flight', 'irctc', 'ticket', 'travel', 'fare'],
    shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'clothes', 'shirt', 'shoes', 'jeans', 'tshirt', 'bag',
               'stationery', 'pen', 'notebook', 'book', 'books', 'shopping', 'soap', 'shampoo', 'toiletries'],
    fun: ['movie', 'movies', 'pvr', 'inox', 'game', 'games', 'steam', 'party', 'outing', 'trip', 'concert', 'bowling',
          'netflix', 'spotify', 'prime', 'hotstar', 'youtube', 'gift'],
    care: ['haircut', 'hair', 'salon', 'barber', 'spa', 'grooming', 'shave', 'trim', 'facial', 'gym', 'medicine', 'medicines',
           'pharmacy', 'doctor', 'dentist', 'clinic', 'skincare', 'massage'],
    bills: ['recharge', 'wifi', 'internet', 'electricity', 'rent', 'bill', 'bills', 'jio', 'airtel', 'vi', 'fees', 'fee',
            'laundry', 'gas', 'emi', 'insurance', 'subscription', 'hostel']
  };

  function words(s) { return String(s || '').toLowerCase().match(/[a-z]+/g) || []; }

  // Your own history wins: the category you used most for the same note, then for its first word
  function guessCat(note, expenses) {
    var n = String(note || '').trim().toLowerCase();
    if (!n) return null;
    var first = words(n)[0];
    var exact = {}, byWord = {};
    (expenses || []).slice(-400).forEach(function (e) {
      var en = String(e.note || '').trim().toLowerCase();
      if (!en || !e.cat) return;
      if (en === n) exact[e.cat] = (exact[e.cat] || 0) + 1;
      if (first && words(en)[0] === first) byWord[e.cat] = (byWord[e.cat] || 0) + 1;
    });
    var top = function (m) { var k = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; })[0]; return k || null; };
    var hit = top(exact) || top(byWord);
    if (hit) return hit;
    var ws = words(n);
    for (var cat in KEYWORDS) {
      if (ws.some(function (w) { return KEYWORDS[cat].indexOf(w) !== -1; })) return cat;
    }
    return null;
  }

  // "chai 20", "80 lunch", "₹1,200 shoes", "dinner 600 split 3"
  function parseEntry(text, expenses) {
    var t = String(text || '').trim();
    if (!t) return null;
    var split = null;
    t = t.replace(/\s*(?:split|÷|\/)\s*(\d{1,2})\s*(?:ways?|people)?\s*$/i, function (_, n) { split = +n; return ''; }).trim();
    // "-5" and "1e9" are not amounts someone spent, so they are asked about.
    if (/^(?:₹|rs\.?|inr)?\s*[-−–]\s*(?:₹|rs\.?|inr)?\s*\d/i.test(t) || /(?:^|\s)\d[\d.]*e[+-]?\d+/i.test(t)) return { amt: null, odd: true, note: t, cat: null, split: split };
    var m = t.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs|rupees?)?/i);
    if (!m) return { amt: null, note: t, cat: guessCat(t, expenses), split: split };
    var amt = parseFloat(m[1].replace(/,/g, ''));
    var note = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
    note = note.replace(/^(for|on)\s+/i, '').replace(/^[-−–]\s+|\s+[-−–]$/g, '');
    return { amt: isFinite(amt) && amt > 0 ? amt : null, note: note, cat: guessCat(note, expenses), split: split && split > 1 ? split : null };
  }

  // Bank and UPI SMS: "Rs.250.00 debited from A/c XX1234 ... to VPA zomato@hdfcbank" and similar
  function parseSMS(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    var am = t.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) || t.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr)\b/i);
    if (!am) return null;
    var amt = parseFloat(am[1].replace(/,/g, ''));
    if (!(amt > 0)) return null;
    var credit = /\b(credited|received|refund(?:ed)?|deposited)\b/i.test(t) && !/\bdebited\b/i.test(t);
    var who = null;
    var vpa = t.match(/\b([a-z0-9._-]{2,})@[a-z]{2,}\b/i);
    // A payment names who it went to; money received names who it came from
    var tail = "\\s+(?:vpa\\s+)?([A-Za-z][A-Za-z0-9 &.'-]{1,30}?)(?=\\s+(?:on|via|ref|upi|using|a\\/c|avl|bal|txn|dated)\\b|[.,;]|$)";
    var preps = credit ? ['from', 'by'] : ['to', 'at', 'towards'];
    var named = null;
    for (var i = 0; i < preps.length && !named; i++) {
      var hit = t.match(new RegExp('\\b' + preps[i] + tail, 'i'));
      if (hit && !/^(a\/c|ac|your|account|xx|upi)/i.test(hit[1])) named = hit;
    }
    if (named) who = named[1];
    else if (vpa) who = vpa[1];
    if (who) {
      who = who.replace(/[._-]+/g, ' ').replace(/\b(pay|payment|upi|ok[a-z]*|ybl|paytm|razorpay)\b/gi, '').replace(/\s+/g, ' ').trim();
      if (who) who = who.charAt(0).toUpperCase() + who.slice(1).toLowerCase();
    }
    return { amt: amt, note: who || '', credit: credit };
  }

  /* ── Planned payments (a haircut, a trip, anything with a date) ──────────
     A plan holds its next date and how it repeats: { n, unit } with unit
     day | week | month | year, or null for once. Paying or skipping moves a
     repeating plan to its next date, and finishes a one-off. */
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { return ymd(new Date()); }

  function step(plan, ds) {
    var r = plan.repeat, d = new Date(ds + 'T12:00:00');
    if (r.unit === 'day') d.setDate(d.getDate() + r.n);
    else if (r.unit === 'week') d.setDate(d.getDate() + 7 * r.n);
    else {
      // Months and years keep the original day, clamped to short months
      var months = r.unit === 'year' ? 12 * r.n : r.n;
      var y = d.getFullYear(), m = d.getMonth() + months;
      var day = plan.anchorDay || d.getDate();
      var dim = new Date(y, m + 1, 0).getDate();
      d = new Date(y, m, Math.min(day, dim), 12);
    }
    return ymd(d);
  }

  // The first date after `after` (default today) on the plan's schedule
  function nextPlanDate(plan, after) {
    after = after || today();
    var ds = plan.date, guard = 0;
    while (ds <= after && guard++ < 500) ds = step(plan, ds);
    return ds;
  }

  function repeatLabel(r) {
    if (!r) return 'Once';
    var names = { day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'] };
    return 'Every ' + (r.n === 1 ? names[r.unit][0] : r.n + ' ' + names[r.unit][1]);
  }

  // Pays (or skips) the plan's current date. Returns the logged expense, if any.
  function settlePlan(b, planId, opts) {
    opts = opts || {};
    var plan = (b.plans || []).find(function (p) { return p.id === planId; });
    if (!plan || plan.done) return null;
    var on = opts.on || today(), exp = null;
    if (!opts.skip) {
      exp = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), amt: opts.amt || plan.amt,
              cat: plan.cat, note: plan.name, date: on, ts: Date.now(), planId: plan.id, planDate: plan.date };
      b.expenses = b.expenses || [];
      b.expenses.push(exp);
    }
    plan.history = (plan.history || []).concat([{ date: plan.date, on: on, expId: exp ? exp.id : null, skipped: !!opts.skip }]).slice(-24);
    if (plan.repeat) plan.date = nextPlanDate(plan, plan.date < on ? on : plan.date);
    else plan.done = true;
    return exp;
  }

  // The usual that a typed note stands for: the same name, or the same first word when one of them is a single word.
  function matchUsual(note, usuals) {
    var n = String(note || '').trim().toLowerCase(), us = usuals || [];
    if (!n) return null;
    function lead(s) { return s.split(/\s+/)[0]; }
    return us.find(function (u) { return u.name.toLowerCase() === n; })
        || us.find(function (u) { var k = u.name.toLowerCase(); return lead(k) === n || k === lead(n); }) || null;
  }

  /* ── The month's numbers ─────────────────────────────────────────────────
     The Money page and Ask Ravel work out the same figures with these. */
  var localDate = function (d) { return ymd(d || new Date()); };
  var monthKey = function (ds) { return (ds || localDate()).slice(0, 7); };
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function money(n) {
    var neg = n < 0; n = Math.abs(Math.round(n * 100) / 100);
    var s = n.toLocaleString('en-IN', { maximumFractionDigits: n % 1 ? 2 : 0 });
    return (neg ? '−₹' : '₹') + s;
  }

  const monthDays = ym => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();

  // Money that comes every day counts only for the days that have come.
  function daysPaid(m, ym) {
    const today = localDate(), from = m.from || ym + '-01';
    const last = ym < monthKey(today) ? monthDays(ym) : ym > monthKey(today) ? 0 : +today.slice(8);
    return Math.max(0, last - +from.slice(8) + 1);
  }

  // `income` keeps the whole month's expected sum, for readers that know only monthly money.
  function dailyMonth(ym, perDay, savePct, from, base, kept) {
    const first = from || ym + '-01', m = { income: Math.round((base || 0) + perDay * (monthDays(ym) - +first.slice(8) + 1)), savePct, perDay, from: first, base: base || 0 };
    if (kept) m.kept = kept;
    if (!(m.income > 0)) m.income = perDay;
    return m;
  }

  // The plan from today on, so that `have` is what is left right now.
  function startDaily(b, perDay, savePct, have) {
    const ym = monthKey(), cur = b.months[ym] || {}, was = monthPlan(b, ym);
    const spent = b.expenses.filter(e => monthKey(e.date) === ym).reduce((s, e) => s + e.amt, 0);
    const lent = (b.owed || []).filter(o => !o.paid).reduce((s, o) => s + o.amt, 0);
    const extra = (b.incomes || []).filter(x => !x.toSavings && monthKey(x.date) === ym).reduce((s, x) => s + x.amt, 0);
    const kept = was ? was.save : 0, first = Math.round(perDay * savePct / 100);
    const base = have + kept + first - perDay + spent + lent - extra - (cur.topUp || 0);
    return Object.assign({}, cur, { kept: 0 }, dailyMonth(ym, perDay, savePct, localDate(), base, kept));
  }

  function monthPlan(b, ym) {
    const m = b.months[ym];
    if (!m || !m.income) return null;
    const pct = m.savePct != null ? m.savePct : b.savePct;
    const save = Math.round(m.income * pct / 100);
    const topUp = m.topUp || 0;
    const extra = (b.incomes || []).filter(x => !x.toSavings && monthKey(x.date) === ym).reduce((s, x) => s + x.amt, 0);
    if (m.perDay) {
      const got = m.perDay * daysPaid(m, ym), kept = (m.kept || 0) + Math.round(got * pct / 100);
      const income = (m.base || 0) + got;
      return { income, pct, save: kept, topUp, extra, spendable: income - kept + topUp + extra, perDay: m.perDay, net: m.perDay * (1 - pct / 100) };
    }
    return { income: m.income, pct, save, topUp, extra, spendable: m.income - save + topUp + extra };
  }

  function rollOver(b) {
    const cur = monthKey();
    b.rolled = b.rolled || {};
    let changed = false, notice = null;
    const each = ym => {
      if (ym >= cur || ym in b.rolled) return;
      const p = monthPlan(b, ym);
      if (!p) return;
      const spent = b.expenses.filter(e => monthKey(e.date) === ym).reduce((s, e) => s + e.amt, 0);

      // Daily money carries what is left into the next month.
      const next = nextYM(ym);
      if (p.perDay && (!b.months[next] || b.months[next].perDay)) {
        if (!b.months[next]) b.months[next] = dailyMonth(next, p.perDay, p.pct, null, p.spendable - spent);
        b.rolled[ym] = 0; changed = true;
        return;
      }
      const amt = Math.max(0, Math.round(p.spendable - spent));
      b.rolled[ym] = amt;
      changed = true;
      let to = 'savings';
      const g = amt && b.leftoverTo !== 'savings' && b.goals.find(x => x.id === b.leftoverTo);
      if (g) {
        const put = Math.min(amt, Math.max(0, g.target - (g.saved || 0)));
        g.saved = (g.saved || 0) + put;
        if (put) to = g.id;
      }
      notice = { ym, amt, to };
    };
    for (let i = 0, all; i < (all = Object.keys(b.months).sort()).length; i++) each(all[i]);
    if (notice) b.rollNotice = notice;
    return changed;
  }

  function subDue(sub, ym) {
    const [y, m] = ym.split('-').map(Number);
    const dim = new Date(y, m, 0).getDate();
    return ym + '-' + String(Math.min(sub.day, dim)).padStart(2, '0');
  }
  const subPaid = (b, sub, ym) => b.expenses.some(e => e.subId === sub.id && e.subYM === ym);
  const subSkipped = (sub, ym) => !!(sub.skip && sub.skip[ym]);
  const subLive = (sub, ym) => !sub.paused && ym >= sub.startYM && subInMonth(sub, ym);
  // A yearly subscription is only charged in its own month
  const subInMonth = (sub, ym) => sub.every !== 'year' || +ym.slice(5) === +sub.startYM.slice(5);
  function subNextDue(sub, ym) {
    let y = ym;
    for (let i = 0; i < 13; i++) { if (y >= sub.startYM && subInMonth(sub, y)) return subDue(sub, y); y = nextYM(y); }
    return subDue(sub, sub.startYM);
  }

  function nextYM(ym) {
    const [y, m] = ym.split('-').map(Number);
    return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0');
  }

  function chargeSubs(b) {
    if (!b.subs || !b.subs.length) return false;
    const today = localDate(), cur = monthKey(today);
    let changed = false;
    b.subs.forEach(sub => {
      if (sub.paused) return;
      let ym = sub.startYM, guard = 0;
      while (ym <= cur && guard++ < 36) {
        const due = subDue(sub, ym);
        if (subInMonth(sub, ym) && due <= today && !subPaid(b, sub, ym) && !subSkipped(sub, ym)) {
          b.expenses.push({ id: uid(), amt: sub.amt, cat: sub.cat, note: sub.name, date: due,
                            ts: new Date(due + 'T09:00:00').getTime(), subId: sub.id, subYM: ym });
          changed = true;
        }
        ym = nextYM(ym);
      }
    });
    return changed;
  }

  // Charges still to come this month, which "free today" has to leave room for
  function subsAhead(b, ym, today) {
    return (b.subs || []).filter(sub => subLive(sub, ym) && !subPaid(b, sub, ym) && !subSkipped(sub, ym) && subDue(sub, ym) > today);
  }

  function calc(b) {
    const today = localDate(), ym = monthKey(today);
    const now = new Date();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = dim - now.getDate() + 1;
    const plan = monthPlan(b, ym);

    const monthExp = b.expenses.filter(e => monthKey(e.date) === ym);
    const spent = monthExp.reduce((s, e) => s + e.amt, 0);
    const todayExp = monthExp.filter(e => e.date === today);
    const spentToday = todayExp.reduce((s, e) => s + e.amt, 0);

    const daily = b.usuals.filter(u => u.daily);
    const fixedPerDay = daily.reduce((s, u) => s + u.amt, 0);
    // Money already spent today on each daily usual, capped at its planned amount
    const fixedSpentToday = daily.reduce((s, u) => {
      const got = todayExp.filter(e => e.usualId === u.id).reduce((a, e) => a + e.amt, 0);
      return s + Math.min(got, u.amt);
    }, 0);

    if (!plan) return { today, ym, dim, daysLeft, plan: null, spent, spentToday, monthExp, fixedPerDay };

    const bills = subsAhead(b, ym, today);
    const monthEnd = ym + '-' + String(dim).padStart(2, '0');
    const plans = (b.plans || []).filter(p => !p.done && p.date <= monthEnd);
    const plansAhead = plans.reduce((s, p) => s + p.amt, 0);
    const billsAhead = bills.reduce((s, x) => s + x.amt, 0) + plansAhead;

    const lent = (b.owed || []).filter(o => !o.paid).reduce((s, o) => s + o.amt, 0);
    const left = plan.spendable - spent - lent;
    const startOfToday = left + spentToday;
    const flexPerDay = (startOfToday - fixedPerDay * daysLeft - billsAhead) / daysLeft;
    const freeToday = flexPerDay - (spentToday - fixedSpentToday);
    const reservedAhead = fixedPerDay * (daysLeft - 1) + (fixedPerDay - fixedSpentToday) + billsAhead;
    const freeMonth = left - reservedAhead;

    if (plan.perDay) {
      // A bill holds money back only when the days before it cannot cover it.
      const dues = bills.map(x => [subDue(x, ym), x.amt]).concat(plans.map(p => [p.date, p.amt])).sort((a, c) => a[0] < c[0] ? -1 : 1);
      let sum = 0, hold = 0;
      dues.forEach(x => { sum += x[1]; const n = Math.max(0, +x[0].slice(8) - now.getDate()); if (x[0] <= today) hold = Math.max(hold, sum); else hold = Math.max(hold, sum - n * (plan.net - fixedPerDay)); });
      const free = left - (fixedPerDay - fixedSpentToday) - hold;
      return { today, ym, dim, daysLeft, plan, spent, spentToday, monthExp, left, flexPerDay: free + spentToday - fixedSpentToday, freeToday: free, freeMonth: free, fixedPerDay, fixedSpentToday, bills, billsAhead, lent, plans, plansAhead, perDay: plan.perDay, hold, yesterday: null };
    }

    return { today, ym, dim, daysLeft, plan, spent, spentToday, monthExp, left, flexPerDay, freeToday, freeMonth, fixedPerDay, fixedSpentToday, bills, billsAhead, lent, plans, plansAhead,
             yesterday: yesterdayResult(b, plan, ym, dim, daily, fixedPerDay) };
  }

  // How yesterday went against the allowance it started with. Only within this month,
  // and only when something was logged that day.
  function yesterdayResult(b, plan, ym, dim, daily, fixedPerDay) {
    const y = localDate(new Date(Date.now() - 864e5));
    if (monthKey(y) !== ym) return null;
    const dayN = +y.slice(8), daysLeftY = dim - dayN + 1;
    const before = b.expenses.filter(e => monthKey(e.date) === ym && e.date < y).reduce((s, e) => s + e.amt, 0);
    const yExp = b.expenses.filter(e => e.date === y);
    const spentY = yExp.reduce((s, e) => s + e.amt, 0);
    if (!yExp.length) return null;     // nothing logged is more likely forgotten than saved
    const billsY = (b.subs || []).filter(sub => subLive(sub, ym) && !subSkipped(sub, ym) && subDue(sub, ym) > y).reduce((s, x) => s + x.amt, 0);
    const fixedY = daily.reduce((s, u) => s + Math.min(u.amt, yExp.filter(e => e.usualId === u.id).reduce((a, e) => a + e.amt, 0)), 0);
    const billsPaidY = yExp.filter(e => e.subId).reduce((s, e) => s + e.amt, 0);
    const allowance = (plan.spendable - before - fixedPerDay * daysLeftY - billsY) / daysLeftY;
    if (!(allowance > 0)) return null;
    const flexSpent = spentY - fixedY - billsPaidY;
    return { allowance, diff: Math.round(allowance - flexSpent) };
  }

  // Everything set aside so far: each month's savings, minus what went into goals
  function savingsPool(b) {
    const total = Object.keys(b.months).filter(ym => ym <= monthKey()).reduce((s, ym) => {
      const p = monthPlan(b, ym); return s + (p ? p.save : 0);
    }, 0);
    const rolled = Object.values(b.rolled || {}).reduce((s, x) => s + x, 0);
    const saved = (b.incomes || []).filter(x => x.toSavings && monthKey(x.date) <= monthKey()).reduce((s, x) => s + x.amt, 0);
    const inGoals = b.goals.reduce((s, g) => s + (g.saved || 0), 0);
    const inEF = efDeposits(b);
    return { total: total + rolled + saved, rolled, inGoals, inEF, free: total + rolled + saved - inGoals - inEF - (b.savedOut || 0) };
  }

  const efOn = b => !!b.ef;
  const efBalance = b => efOn(b) ? b.ef.log.reduce((s, x) => s + x.amt, 0) : 0;
  const efDeposits = b => efOn(b) ? b.ef.log.filter(x => x.amt > 0).reduce((s, x) => s + x.amt, 0) : 0;

  // Average spend of up to three past months, or this month's plan when there's no history yet
  function efMonthlyBase(b) {
    const ym = monthKey();
    const totals = {};
    b.expenses.forEach(e => { const m = monthKey(e.date); if (m < ym) totals[m] = (totals[m] || 0) + e.amt; });
    const past = Object.keys(totals).sort().slice(-3);
    if (past.length) return past.reduce((s, m) => s + totals[m], 0) / past.length;
    const p = monthPlan(b, ym);
    return p ? p.income - p.save : 0;
  }
  function efTarget(b) {
    if (!efOn(b)) return 0;
    if (b.ef.custom) return b.ef.custom;
    return Math.ceil(efMonthlyBase(b) * b.ef.months / 100) * 100;
  }

  function autoEF(b) {
    if (!efOn(b)) return false;
    const ym = monthKey(), p = monthPlan(b, ym);
    const idx = b.ef.log.findIndex(x => x.kind === 'auto' && x.ym === ym);
    const cur = idx === -1 ? 0 : b.ef.log[idx].amt;
    let want = 0;
    if (p && b.ef.autoPct > 0) {
      const room = Math.max(0, efTarget(b) - (efBalance(b) - cur));
      const free = savingsPool(b).free + cur;
      want = Math.max(0, Math.min(Math.round(p.save * b.ef.autoPct / 100), room, free));
    }
    if (want === cur) return false;
    if (idx === -1) b.ef.log.push({ id: uid(), amt: want, kind: 'auto', ym, date: localDate(), note: 'Auto from savings' });
    else if (want) b.ef.log[idx].amt = want;
    else b.ef.log.splice(idx, 1);
    return true;
  }

  // Marks each warning as seen on the budget and returns the new ones.
  function dueAlerts(b, catOf) {
    const k = calc(b);
    if (!k.plan) return [];
    b.alerted = b.alerted || {};
    const seen = b.alerted[k.ym] = b.alerted[k.ym] || {};
    const say = [];
    const pct = (k.spent + k.lent) / Math.max(1, k.plan.spendable);
    if (k.perDay) { /* daily money has no month to run out of */ }
    else if (pct >= 1 && !seen.m100) { seen.m100 = seen.m80 = 1; say.push(`You've used all of this month's money`); }
    else if (pct >= .8 && !seen.m80) { seen.m80 = 1; say.push(`80% of this month's money is gone · ${money(k.left)} left`); }
    Object.entries(b.limits || {}).forEach(([cat, lim]) => {
      if (!(lim > 0)) return;
      const used = k.monthExp.filter(e => e.cat === cat).reduce((s, e) => s + e.amt, 0), c = catOf(cat);
      if (used >= lim && !seen['c100' + cat]) { seen['c100' + cat] = seen['c80' + cat] = 1; say.push(`${c.icon} ${c.label} is over its ${money(lim)} limit`); }
      else if (used >= lim * .8 && !seen['c80' + cat]) { seen['c80' + cat] = 1; say.push(`${c.icon} ${c.label}: ${money(used)} of ${money(lim)} used`); }
    });
    return say;
  }

  // Whether a price fits today, this month or the savings. Null without this month's money.
  function afford(b, price, esc) {
    esc = esc || String;
    const k = calc(b);
    if (!k.plan) return null;
    const pool = savingsPool(b), days = k.daysLeft;
    const perDay = x => money(Math.max(0, Math.floor(x)));
    const savePerDay = k.perDay ? k.perDay - k.plan.net : k.plan.save / 30, spare = k.perDay ? k.plan.net - k.fixedPerDay : 0;
    const saveDays = savePerDay > 0 ? Math.ceil(price / savePerDay) : null;
    const goal = b.goals.filter(g => (g.saved || 0) < g.target).sort((a, c) => (a.date || '9999') < (c.date || '9999') ? -1 : 1)[0];
    let verdict, cls, more = [];
    if (price <= k.freeToday) {
      verdict = 'Yes, it fits in today.'; cls = 'yes';
      more.push(`You'd still have ${money(Math.floor(k.freeToday - price))} free today.`);
    } else if (spare > 0 && Math.ceil((price - Math.max(0, k.freeToday)) / spare) <= 31) {
      const wait = Math.ceil((price - k.freeToday) / spare);
      verdict = 'Not today, but soon.'; cls = 'maybe';
      more.push(`You'd have enough in about ${wait} day${wait === 1 ? '' : 's'} if you spend nothing else.`);
    } else if (price <= k.freeMonth) {
      verdict = 'Yes, but it eats into the rest of the month.'; cls = 'maybe';
      const after = (k.freeMonth - price) / days;
      more.push(`Your daily amount drops from ${perDay(k.freeMonth / days)} to ${perDay(after)} for the next ${days} day${days === 1 ? '' : 's'}.`);
    } else if (pool.free >= price) {
      verdict = 'Not from this month, but your savings could cover it.'; cls = 'maybe';
      more.push(`You have ${money(pool.free)} of savings not in a goal.`);
    } else {
      verdict = 'Not right now.'; cls = 'no';
      more.push(`It's ${money(Math.ceil(price - Math.max(0, k.freeMonth)))} more than you have left this month.`);
    }
    if (saveDays) more.push(`At your saving pace, that's about ${saveDays} day${saveDays === 1 ? '' : 's'} of saving.`);
    if (goal && saveDays && cls !== 'yes') more.push(`Buying it could push ${esc(goal.emoji || '🎯')} ${esc(goal.name)} back by around ${saveDays} day${saveDays === 1 ? '' : 's'}.`);
    return { verdict, cls, more };
  }

  window.BudgetCore = { matchUsual: matchUsual, guessCat: guessCat, parseEntry: parseEntry, parseSMS: parseSMS,
                        nextPlanDate: nextPlanDate, repeatLabel: repeatLabel, settlePlan: settlePlan,
                        monthPlan: monthPlan, startDaily: startDaily, rollOver: rollOver, subDue: subDue, subPaid: subPaid,
                        subSkipped: subSkipped, subLive: subLive, subInMonth: subInMonth, subNextDue: subNextDue,
                        nextYM: nextYM, chargeSubs: chargeSubs, subsAhead: subsAhead, calc: calc,
                        savingsPool: savingsPool, efOn: efOn, efBalance: efBalance, efDeposits: efDeposits,
                        efMonthlyBase: efMonthlyBase, efTarget: efTarget, autoEF: autoEF, dueAlerts: dueAlerts,
                        afford: afford };
})();
