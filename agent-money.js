/* ── RAVEL AGENT · MONEY ──
   Actions, the view the AI sees, notices and the bar for the Money page.
   Figures come from budget-core.js, which the page itself uses. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { str, num, bool, pick, fail, byId, ymd, uid, text, checkDay } = C.util;

  // ---------- The shared sums ----------

  const CORE = 'budget-core.js?v=20270101h';
  if (!window.BudgetCore?.calc) {
    const s = document.createElement('script');
    s.src = CORE; s.onload = () => window.dispatchEvent(new Event('ravel-agent-saved'));
    document.head.append(s);
  }
  const core = () => window.BudgetCore?.calc ? window.BudgetCore : fail('Money is still loading. Try again.');

  const CATS = { food: ['🍱', 'Food'], travel: ['🛺', 'Travel'], shopping: ['🛍️', 'Shopping'], fun: ['🎮', 'Fun'], care: ['💇', 'Care'], bills: ['📱', 'Bills'], other: ['💸', 'Other'] };
  const catOf = (id) => { const [icon, label] = CATS[id] || CATS.other; return { icon, label }; };
  const cat = (description) => pick(Object.keys(CATS), description);
  const DATE = 'YYYY-MM-DD';
  const BUDGET = 'budget_v1', SHOP = 'shopping_list_v1';

  const round = (n) => Math.round(n * 100) / 100;
  const amount = (v, what = 'The amount') => { const n = round(+v); return isFinite(n) && n > 0 ? n : fail(what + ' must be above zero'); };
  const rs = (n) => (n < 0 ? '−₹' : '₹') + Math.abs(round(n)).toLocaleString('en-IN');
  const nice = (d) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const on = (d) => d === ymd() ? '' : ' on ' + nice(d);
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);

  // Card, account, phone, UPI and reference numbers are never saved or sent.
  const scrub = (v, max = 80) => text(String(v ?? '')
    .replace(/[\w.+-]+@[a-z]{2,}(?:\.[a-z]{2,})*/gi, ' ')
    .replace(/\b(?:utr|rrn|ref|txn|transaction)\b\.?\s*(?:no\b\.?|id\b|number\b)?\s*[:#-]?\s*[a-z]*\d{4,}[a-z0-9]*/gi, ' ')
    .replace(/(?:\ba\/c|\bacct\b|\baccount\b|\bending(?: in| with)?\b|\bcard(?: no\b\.?| number\b| ending(?: in| with)?))\s*(?:no\b\.?|number\b)?\s*[:#-]?\s*[x*•]*\s*\d{3,}/gi, ' ')
    .replace(/[x*•]{2,}[\s-]*\d{2,}/gi, ' ')
    .replace(/\+?\d(?:[\s-]?\d){7,}|\d{6,}/g, ' ')
    .replace(/\s+([,.;])/g, '$1'), max).replace(/^[\s·,:;-]+|[\s·,:;-]+$/g, '');

  // ---------- Saved data ----------

  const lists = ['expenses', 'usuals', 'goals', 'subs', 'incomes', 'owed', 'plans'];
  const budget = () => {
    const raw = C.read(BUDGET, {});
    const b = Object.assign({ months: {}, savePct: 20, expenses: [], usuals: [], goals: [], subs: [], incomes: [], owed: [], limits: {}, rolled: {}, leftoverTo: 'savings', plans: [], savedOut: 0, migrated: false }, raw);
    if (lists.some((k) => !Array.isArray(b[k]))) fail('The saved money data could not be read, so nothing was changed.');
    return b;
  };
  const shop = () => { const l = C.read(SHOP, []); return Array.isArray(l) ? l : fail('The saved list could not be read, so nothing was changed.'); };

  // The page tops up the emergency fund and marks its warnings after a change.
  // Doing both in the same write keeps one Undo able to take the change back.
  const saveBudget = (b) => {
    let warn = [];
    if (window.BudgetCore?.calc) { window.BudgetCore.autoEF(b); warn = window.BudgetCore.dueAlerts(b, catOf); }
    C.write(BUDGET, b);
    return warn.map((w) => '. ' + w).join('');
  };

  // ---------- Matching ----------

  const words = (s) => String(s || '').toLowerCase().replace(/\bx\s*\d+\b|\b\d+\s*x\b/g, ' ').match(/[\p{L}\p{N}]+/gu) || [];
  // The same words, or one name with a single word more: "milk" and "amul milk".
  const same = (a, b) => {
    let x = words(a), y = words(b);
    if (!x.length || !y.length) return false;
    if (x.length > y.length) [x, y] = [y, x];
    return y.length - x.length <= 1 && x.every((w) => y.includes(w));
  };
  const best = (list, note, name) => list.find((i) => words(name(i)).join(' ') === words(note).join(' ')) || list.find((i) => same(note, name(i)));
  const lower = (s) => String(s || '').trim().toLowerCase();

  const owing = (b, who) => {
    const open = b.owed.filter((o) => !o.paid), q = lower(who);
    const exact = open.filter((o) => lower(o.name) === q);
    if (exact.length || !q) return exact;
    const near = open.filter((o) => lower(o.name).split(' ')[0] === q.split(' ')[0]);
    return new Set(near.map((o) => lower(o.name))).size === 1 ? near : [];
  };
  const owedTotal = (rows) => round(rows.reduce((n, o) => n + o.amt, 0));

  // ---------- Logging ----------

  const KINDS = ['spent', 'received', 'lent', 'borrowed_back'];

  function logMoney(rows) {
    const b = budget(), items = shop(), BC = core(), done = [], left = [];
    const had = { expenses: b.expenses.slice(), incomes: b.incomes.slice(), owed: b.owed.slice() };
    let ticked = false;
    if (!Array.isArray(rows) || !rows.length) fail('There is nothing to log');
    const lent = rows.filter((r) => r?.type === 'lent');

    for (const r of rows) {
      let kind = KINDS.includes(r?.type) ? r.type : 'spent';
      const who = scrub(r.person, 60), note = scrub(r.note), date = checkDay(r.date) || ymd();
      const label = () => (r.amount ? rs(+r.amount) + ' ' : '') + (note || who || 'payment');
      if (r.failed) { left.push(label() + ', the payment did not go through'); continue; }
      if (date > ymd()) fail('That day has not come yet: ' + nice(date));
      let amt = kind === 'borrowed_back' && !r.amount ? 0 : amount(r.amount, 'Each amount');

      // Money back from someone who owes exactly that settles the debt.
      if (kind === 'received' && !r.separate && who) {
        const rows_ = owing(b, who);
        if (rows_.length && (owedTotal(rows_) === amt || rows_.some((o) => o.amt === amt))) kind = 'borrowed_back';
      }

      if (kind === 'borrowed_back') {
        if (!who) fail('Who paid you back?');
        const open = owing(b, who), total = owedTotal(open);
        if (!open.length) {
          if (b.owed.some((o) => o.paid && lower(o.name) === lower(who) && (!amt || o.amt === amt))) { left.push(who + ' is already marked as paid'); continue; }
          fail('Nothing is owed by ' + who + '. Log it as money received instead.');
        }
        amt ||= total;
        if (amt > total) fail(open[0].name + ' owes ' + rs(total) + ', less than ' + rs(amt));
        let rest = amt;
        for (const o of open.slice().sort((x, y) => String(x.date).localeCompare(String(y.date)))) {
          if (!(rest > 0)) break;
          if (rest >= o.amt) { rest = round(rest - o.amt); o.paid = true; o.paidOn = date; }
          else { o.amt = round(o.amt - rest); b.owed.push({ ...o, id: uid(''), amt: rest, paid: true, paidOn: date }); rest = 0; }
        }
        done.push(open[0].name + ' paid back ' + rs(amt) + (amt < total ? ', ' + rs(total - amt) + ' still owed' : ''));
        continue;
      }

      if (kind === 'lent') {
        if (!who) fail('Who did you lend ' + rs(amt) + ' to?');
        if (!r.separate && had.owed.some((o) => o.amt === amt && o.date === date && lower(o.name) === lower(who))) { left.push(rs(amt) + ' lent to ' + who + ', already logged'); continue; }
        b.owed.push({ id: uid(''), name: who, amt, note: note || 'Lent', date, expId: null, paid: false });
        done.push(rs(amt) + ' lent to ' + who + on(date));
        continue;
      }

      if (kind === 'received') {
        const line = note || (who ? 'From ' + who : '');
        if (!r.separate && had.incomes.some((x) => x.amt === amt && x.date === date && lower(x.note) === lower(line))) { left.push(rs(amt) + ' received' + on(date) + ', already logged'); continue; }
        b.incomes.push({ id: uid(''), amt, note: line, date, toSavings: !!r.savings });
        done.push(rs(amt) + ' received' + (line ? ' (' + line + ')' : '') + on(date) + (r.savings ? ', to savings' : ''));
        continue;
      }

      // A lent sum read a second time as spending is dropped.
      if (lent.some((l) => round(+l.amount) === amt && (/\b(lent|lend)\b/i.test(note) || (l.person && lower(note).includes(lower(l.person)))))) continue;

      const split = Math.round(r.split || 0);
      if (split > 1) {
        if (split > 20) fail('A bill can be split between 20 people at most');
        const share = round(amt / split), what = note || 'Split bill', line = what + ' · split ' + split;
        if (!r.separate && had.expenses.some((e) => e.amt === share && e.date === date && lower(e.note) === lower(line))) { left.push(rs(amt) + ' ' + what + ', already logged'); continue; }
        const e = { id: uid(''), amt: share, cat: CATS[r.category] ? r.category : BC.guessCat(what, had.expenses) || 'food', note: line, date, ts: Date.now(), split };
        b.expenses.push(e);
        const names = String(r.person || '').split(/,|&|\band\b/i).map((n) => scrub(n, 40)).filter((n) => n && !/^(me|i|myself)$/i.test(n));
        for (let i = 0; i < split - 1; i++) b.owed.push({ id: uid(''), name: names[i] || 'Friend ' + (i + 1), amt: share, note: what, date, expId: e.id, paid: false });
        done.push(rs(amt) + ' ' + what + on(date) + ' split ' + split + ', your share ' + rs(share) + ', ' + rs(share * (split - 1)) + ' owed to you');
        continue;
      }

      const usual = BC.matchUsual(note, b.usuals), ym = date.slice(0, 7);
      if (!r.separate) {
        if (had.expenses.some((e) => e.amt === amt && e.date === date && lower(e.note) === lower(note))) { left.push(rs(amt) + ' ' + (note || 'spent') + on(date) + ', already logged. Say it is separate to add it'); continue; }
        const charged = had.expenses.find((e) => e.subId && e.subYM === ym && e.amt === amt && same(note, e.note));
        if (charged) { left.push(rs(amt) + ' ' + note + ', already logged as the subscription on ' + nice(charged.date)); continue; }
      }

      const item = r.separate ? null : best(items.filter((i) => !i.done), note, (i) => i.text);
      const plan = r.separate || item ? null : best(b.plans.filter((p) => !p.done && daysBetween(date, p.date) <= 31), note, (p) => p.name);
      const next = BC.nextYM(ym);
      const chargeIn = (s) => [ym, next].find((m) => BC.subLive(s, m) && !BC.subPaid(b, s, m) && (m === ym || daysBetween(date, BC.subDue(s, m)) <= 5));
      const sub = r.separate || item || plan ? null : best(b.subs.filter(chargeIn), note, (s) => s.name);
      const c = (CATS[r.category] && r.category) || plan?.cat || sub?.cat || usual?.cat || BC.guessCat(note, had.expenses) || (item ? 'shopping' : 'other');
      let e, how = '';
      if (plan) {
        e = BC.settlePlan(b, plan.id, { on: date, amt });
        Object.assign(e, { cat: c });
        how = ', marks the planned ' + plan.name + ' as paid';
      } else {
        e = { id: uid('e'), amt, cat: c, note: note || item?.text || '', date, ts: Date.now() };
        const charge = sub && chargeIn(sub);
        b.expenses.push(e);
        if (sub) {
          Object.assign(e, { subId: sub.id, subYM: charge });
          if (sub.skip) delete sub.skip[e.subYM];
          how = ', pays the ' + sub.name + ' subscription';
        } else if (item) {
          Object.assign(item, { done: true, price: amt, expenseId: e.id });
          e.shopId = item.id; ticked = true;
          how = ', ticks ' + item.text + ' on your list';
        }
        if (usual) e.usualId = usual.id;
      }
      done.push(rs(amt) + ' ' + (e.note || 'spent') + ' (' + catOf(c).label + ')' + on(date) + how);
    }

    if (!done.length) fail(left.length ? 'Nothing to save. ' + left.join('. ') : 'There is nothing to log');
    // The budget goes first, so the page never sees a ticked item without its expense.
    const warn = saveBudget(b);
    if (ticked) C.write(SHOP, items);
    return done.join(' · ') + (left.length ? '. Left out ' + left.join('. ') : '') + warn;
  }

  // ---------- The list ----------

  const price = (v) => v > 0 ? round(v) : null;
  function addToList(rows) {
    const list = shop(), add = [], left = [];
    for (const r of rows || []) {
      const name = scrub(r?.name) || fail('Each item needs a name');
      if ([...list.filter((i) => !i.done), ...add].some((i) => words(i.text).join(' ') === words(name).join(' '))) { left.push(name); continue; }
      add.push({ id: uid('i'), text: name, done: false, addedAt: Date.now(), kind: r.kind === 'wish' ? 'wish' : 'shop', price: price(r.price), date: checkDay(r.date) || null });
    }
    if (!add.length) fail(left.length ? left.join(', ') + ' is already on the list' : 'There is nothing to add');
    C.write(SHOP, [...add, ...list]);
    const part = (kind, where) => { const l = add.filter((i) => i.kind === kind); return l.length ? where + ': ' + l.map((i) => i.text + (i.price ? ' ' + rs(i.price) : '') + (i.date ? ' by ' + nice(i.date) : '')).join(', ') : ''; };
    return [part('shop', 'To buy'), part('wish', 'Wishlist')].filter(Boolean).join(' · ') + (left.length ? '. Already there: ' + left.join(', ') : '');
  }

  function changeItem(a) {
    const list = shop(), it = byId(list, a.id, 'item'), b = budget(), said = [];
    if (a.name) it.text = scrub(a.name) || it.text;
    if (a.price > 0) it.price = round(a.price);
    if (a.kind) it.kind = a.kind === 'wish' ? 'wish' : 'shop';
    if (a.date) it.date = checkDay(a.date);
    const linked = b.expenses.find((e) => e.id === it.expenseId);
    let money = false;
    if (a.bought === true) {
      if (it.done) fail(it.text + ' is already ticked');
      it.done = true;
      if (it.price > 0) {
        const logged = b.expenses.find((e) => !e.shopId && !e.subId && e.date === ymd() && e.amt === it.price && same(e.note, it.text));
        const e = logged || { id: uid('e'), amt: it.price, cat: 'shopping', note: it.text, date: ymd(), ts: Date.now() };
        e.shopId = it.id; it.expenseId = e.id; money = true;
        if (!logged) b.expenses.push(e);
        said.push(logged ? 'bought, the ' + rs(it.price) + ' already logged counts for it' : 'bought, logs ' + rs(it.price));
      } else { it.expenseId = 'none'; said.push('bought, no price so no spending is logged'); }
    } else if (a.bought === false) {
      if (!it.done) fail(it.text + ' is not ticked');
      if (it.expenseId === 'goal') fail(it.text + ' was bought from a goal. Change it in Money.');
      if (linked) { b.expenses = b.expenses.filter((e) => e !== linked); money = true; said.push('takes the ' + rs(linked.amt) + ' back out'); }
      it.done = false; delete it.expenseId;
    } else if (a.price > 0 && linked) { linked.amt = it.price; money = true; }
    const warn = money ? saveBudget(b) : '';
    C.write(SHOP, list);
    return it.text + (it.price ? ' ' + rs(it.price) : '') + (said.length ? ', ' + said.join(', ') : ', updated') + warn;
  }

  // ---------- Expenses ----------

  const expense = (id) => byId(budget().expenses, id, 'expense');
  const what = (e) => rs(e.amt) + (e.note ? ' for ' + e.note : '');

  function deleteExpense(a) {
    const b = budget(), e = byId(b.expenses, a.id, 'expense'), items = shop(), it = e.shopId && items.find((i) => i.id === e.shopId);
    b.expenses = b.expenses.filter((x) => x !== e);
    const sub = e.subId && b.subs.find((s) => s.id === e.subId);
    if (sub) sub.skip = { ...sub.skip, [e.subYM]: true };
    b.owed = b.owed.filter((o) => o.expId !== e.id);
    const warn = saveBudget(b);
    if (it) { it.done = false; delete it.expenseId; C.write(SHOP, items); }
    return 'Deleted ' + what(e) + (sub ? ', ' + sub.name + ' is skipped that month' : '') + (it ? ', ' + it.text + ' is back on the list' : '') + warn;
  }

  function changeExpense(a) {
    const b = budget(), e = byId(b.expenses, a.id, 'expense'), items = shop(), it = e.shopId && items.find((i) => i.id === e.shopId);
    if (a.amount !== undefined) e.amt = amount(a.amount);
    if (a.note !== undefined) e.note = scrub(a.note);
    if (CATS[a.category]) e.cat = a.category;
    if (a.date) { if (checkDay(a.date) > ymd()) fail('That day has not come yet'); e.date = a.date; }
    const warn = saveBudget(b);
    if (it && a.amount !== undefined) { it.price = e.amt; C.write(SHOP, items); }
    return what(e) + ', ' + catOf(e.cat).label + ', ' + nice(e.date) + warn;
  }

  // ---------- Budget, goals, subscriptions, usuals ----------

  function setBudget(a) {
    const b = budget(), ym = ymd().slice(0, 7), said = [];
    if (a.perDay !== undefined) {
      const day = amount(a.perDay, 'The money you get each day'), pct = a.savePercent !== undefined ? Math.round(a.savePercent) : b.savePct || 0, k = window.BudgetCore.calc(b);
      if (!(pct >= 0 && pct <= 90)) fail('Savings are between 0 and 90 percent');
      const have = a.haveNow !== undefined ? +a.haveNow : k.perDay ? k.left : day;
      if (!Number.isFinite(have)) fail('How much money do you have right now?');
      b.months[ym] = window.BudgetCore.startDaily(b, day, pct, have);
      b.savePct = pct;
      said.push(rs(day) + ' every day, ' + rs(have) + ' now');
    } else if (a.income !== undefined || a.savePercent !== undefined) {
      const cur = b.months[ym] || {}, prev = Object.keys(b.months).filter((k) => k < ym).sort().pop();
      const income = a.income !== undefined ? amount(a.income, 'The month\'s money') : cur.income || (prev && b.months[prev].income) || fail('How much money do you have this month?');
      const pct = a.savePercent !== undefined ? Math.round(a.savePercent) : cur.savePct != null ? cur.savePct : b.savePct;
      if (!(pct >= 0 && pct <= 90)) fail('Savings are between 0 and 90 percent');
      b.months[ym] = { ...cur, income, savePct: pct };
      if (a.income !== undefined) for (const x of ['perDay', 'from', 'base', 'kept']) delete b.months[ym][x];
      b.savePct = pct;
      said.push('This month ' + rs(income) + ', save ' + pct + '%');
    }
    for (const l of a.limits || []) {
      if (!CATS[l?.category]) fail('Pick a category for each limit');
      b.limits = { ...b.limits };
      if (l.amount > 0) { b.limits[l.category] = round(l.amount); said.push(catOf(l.category).label + ' limit ' + rs(l.amount)); }
      else if (l.amount === 0) { delete b.limits[l.category]; said.push('No ' + catOf(l.category).label + ' limit'); }
      else fail('Each limit needs an amount, or 0 to remove it');
    }
    if (a.leftoverTo !== undefined) {
      const g = lower(a.leftoverTo) === 'savings' ? null : find(b.goals, a.leftoverTo, (x) => x.name, 'goal');
      b.leftoverTo = g ? g.id : 'savings';
      said.push('Month-end leftover goes to ' + (g ? g.name : 'savings'));
    }
    if (!said.length) fail('Say the money for the month, the savings percent or a limit');
    return said.join(' · ') + saveBudget(b);
  }

  const perMonth = (need, date) => {
    const now = new Date(), d = new Date(date + 'T12:00');
    return Math.ceil(need / Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth())));
  };

  function addGoal(a) {
    const b = budget(), name = scrub(a.name, 40) || fail('The goal needs a name');
    if (b.goals.some((g) => lower(g.name) === lower(name))) fail('There is already a goal called ' + name);
    const wish = best(shop().filter((i) => !i.done && i.kind === 'wish'), name, (i) => i.text);
    const target = amount(a.target || wish?.price, 'The target'), date = checkDay(a.date) || null, saved = a.saved > 0 ? round(a.saved) : 0;
    b.goals.push({ id: uid('g'), saved, createdAt: Date.now(), wishId: wish?.id || null, name, target, date, emoji: text(a.emoji, 4) || (wish ? '⭐' : '🎯') });
    return 'Goal ' + name + ' ' + rs(target) + (saved ? ', ' + rs(saved) + ' in it' : '') + (date ? ' by ' + nice(date) + ', about ' + rs(perMonth(Math.max(0, target - saved), date)) + ' a month' : '') + saveBudget(b);
  }

  function goalMoney(a) {
    const b = budget(), q = lower(a.goal);
    const g = b.goals.find((x) => x.id === a.goal || lower(x.name) === q) || best(b.goals, q, (x) => x.name) || fail('No goal has that name');
    const amt = amount(a.amount), saved = g.saved || 0, free = window.BudgetCore?.savingsPool?.(b).free;
    if (a.takeOut && amt > saved) fail(g.name + ' only holds ' + rs(saved));
    g.saved = round(saved + (a.takeOut ? -amt : amt));
    const short = !a.takeOut && free !== undefined && amt > free ? '. That is more than the ' + rs(Math.max(0, free)) + ' of free savings' : '';
    return rs(amt) + (a.takeOut ? ' out of ' : ' into ') + g.name + ', ' + rs(g.saved) + ' of ' + rs(g.target) + short + saveBudget(b);
  }

  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

  function addSubscription(a) {
    const BC = core(), b = budget(), name = scrub(a.name, 40) || fail('The subscription needs a name'), amt = amount(a.amount);
    if (b.subs.some((s) => lower(s.name) === lower(name))) fail(name + ' is already a subscription');
    const first = checkDay(a.first) || ymd(), today = ymd();
    const sub = { id: uid('s'), day: +first.slice(8), startYM: first.slice(0, 7), skip: {}, name, amt, cat: CATS[a.category] ? a.category : BC.guessCat(name, b.expenses) || 'bills', emoji: '', every: a.every === 'year' ? 'year' : 'month' };
    const when = sub.every === 'year' ? 'every year on ' + nice(first) : 'every month on the ' + ordinal(sub.day);
    const later = (ym) => sub.every === 'year' ? (+ym.slice(0, 4) + 1) + ym.slice(4) : BC.nextYM(ym);
    let said = '';
    if (first <= today && a.logPast === false) {
      while (BC.subDue(sub, sub.startYM) <= today) sub.startYM = later(sub.startYM);
      said = '. No past charge is logged, next one ' + nice(BC.subDue(sub, sub.startYM));
    }
    b.subs.push(sub);
    // Spending already logged by hand counts as that month's charge.
    let linked = 0;
    for (let ym = sub.startYM; ym <= today.slice(0, 7); ym = later(ym)) {
      const e = b.expenses.find((x) => !x.subId && x.date.slice(0, 7) === ym && x.amt === amt && same(x.note, name));
      if (e) { e.subId = sub.id; e.subYM = ym; linked++; }
    }
    const before = b.expenses.length;
    BC.chargeSubs({ subs: [sub], expenses: b.expenses });
    const logged = b.expenses.slice(before);
    if (logged.length === 1) said += '. Logs ' + rs(amt) + ' now as spent' + on(logged[0].date);
    else if (logged.length) said += '. Logs ' + logged.length + ' past charges now, ' + rs(amt * logged.length) + ' in all';
    if (linked) said += '. Your ' + rs(amt) + ' already logged counts as the charge';
    if (!said) said = '. First charge ' + nice(BC.subDue(sub, sub.startYM));
    return name + ' ' + rs(amt) + ' ' + when + said + saveBudget(b);
  }

  // Finds one thing by id or name.
  const find = (list, ref, name, what) => {
    const byRef = list.find((x) => String(x.id) === String(ref));
    if (byRef) return byRef;
    const exact = list.filter((x) => lower(name(x)) === lower(ref)), near = exact.length ? exact : list.filter((x) => same(ref, name(x)));
    if (near.length > 1) fail('More than one ' + what + ' is called ' + ref + '. Say which one.');
    return near[0] || fail('No ' + what + ' is called ' + ref);
  };
  const found = (list, ref, name) => list.some((x) => String(x.id) === String(ref) || same(ref, name(x)));

  const REPEAT = { once: null, weekly: [1, 'week'], 'every 2 weeks': [2, 'week'], 'every 4 weeks': [4, 'week'], 'every 6 weeks': [6, 'week'], monthly: [1, 'month'], 'every 2 months': [2, 'month'], 'every 3 months': [3, 'month'], yearly: [1, 'year'] };

  function plannedExpenses(a) {
    const b = budget(), BC = core(), said = [];
    for (const r of a.items?.length ? a.items : fail('There is nothing to plan')) {
      const open = b.plans.filter((p) => !p.done), ref = r.id || r.name || fail('Each payment needs a name');
      let p = found(open, ref, (x) => x.name) ? find(open, ref, (x) => x.name, 'planned payment') : null;
      const date = checkDay(r.date);
      if (r.status) {
        if (!p) fail('No planned payment is called ' + ref);
        const day = date || ymd(), skip = r.status === 'skip';
        if (day > ymd()) fail('That day has not come yet');
        if ((p.history || []).some((h) => h.on === day && !h.skipped === !skip)) fail(p.name + ' is already marked for ' + nice(day));
        const e = BC.settlePlan(b, p.id, { on: day, skip, amt: r.amount > 0 ? round(r.amount) : undefined });
        said.push((skip ? 'Skip ' + p.name : p.name + ' paid, ' + rs(e.amt) + ' spent' + on(day)) + (p.done ? '' : ', next ' + nice(p.date)));
        continue;
      }
      const fresh = !p;
      if (fresh) p = { id: uid('p'), history: [], name: scrub(r.name, 40) || fail('The payment needs a name'), amt: amount(r.amount, 'Each amount'), cat: 'care', emoji: '', date: date || ymd(), repeat: null };
      if (!fresh && r.newName) p.name = scrub(r.newName, 40) || p.name;
      if (r.amount !== undefined) p.amt = amount(r.amount, 'Each amount');
      p.cat = CATS[r.category] ? r.category : fresh ? BC.guessCat(p.name, b.expenses) || 'other' : p.cat;
      if (date) p.date = date;
      if (r.emoji) p.emoji = text(r.emoji, 4);
      if (r.repeat in REPEAT) p.repeat = REPEAT[r.repeat] && { n: REPEAT[r.repeat][0], unit: REPEAT[r.repeat][1] };
      if (fresh || date) p.anchorDay = +p.date.slice(8);
      if (fresh) b.plans.push(p);
      said.push('Planned ' + p.name + ' ' + rs(p.amt) + ', ' + nice(p.date) + (p.repeat ? ', ' + BC.repeatLabel(p.repeat).toLowerCase() : ''));
    }
    return said.join(' · ') + saveBudget(b);
  }

  function usualButtons(a) {
    const b = budget(), said = [];
    for (const r of a.items?.length ? a.items : fail('There is nothing to add')) {
      const ref = r.id || r.name || fail('Each button needs a name');
      let u = found(b.usuals, ref, (x) => x.name) ? find(b.usuals, ref, (x) => x.name, 'button') : null;
      const fresh = !u;
      if (fresh) u = { id: uid('u'), name: scrub(r.name, 40) || fail('The button needs a name'), amt: amount(r.amount, 'Each amount'), cat: '', emoji: '', daily: false };
      if (!fresh && r.newName) u.name = scrub(r.newName, 40) || u.name;
      if (r.amount !== undefined) u.amt = amount(r.amount, 'Each amount');
      u.cat = CATS[r.category] ? r.category : u.cat || window.BudgetCore?.guessCat(u.name, b.expenses) || 'other';
      if (r.emoji) u.emoji = text(r.emoji, 4);
      if (r.daily !== undefined) u.daily = !!r.daily;
      if (fresh) b.usuals.push(u);
      said.push((fresh ? 'One-tap button ' : 'Button ') + u.name + ' ' + rs(u.amt) + (u.daily ? ', every day' : ''));
    }
    return said.join(' · ') + saveBudget(b);
  }

  function changeIncome(a) {
    const b = budget(), x = byId(b.incomes, a.id, 'money received');
    if (a.amount !== undefined) x.amt = amount(a.amount);
    if (a.note !== undefined) x.note = scrub(a.note);
    if (a.date) { if (checkDay(a.date) > ymd()) fail('That day has not come yet'); x.date = a.date; }
    if (a.toSavings !== undefined) x.toSavings = !!a.toSavings;
    return rs(x.amt) + ' received' + (x.note ? ' (' + x.note + ')' : '') + ', ' + nice(x.date) + (x.toSavings ? ', to savings' : ', for this month') + saveBudget(b);
  }

  function changeSubscription(a) {
    const BC = core(), b = budget(), s = find(b.subs, a.subscription, (x) => x.name, 'subscription'), said = [];
    if (a.name) s.name = scrub(a.name, 40) || s.name;
    if (a.amount !== undefined) s.amt = amount(a.amount);
    if (a.day !== undefined) { const d = Math.round(a.day); if (!(d >= 1 && d <= 31)) fail('The day is between 1 and 31'); s.day = d; }
    if (a.every) s.every = a.every === 'year' ? 'year' : 'month';
    if (CATS[a.category]) s.cat = a.category;
    if (a.paused !== undefined) { s.paused = !!a.paused; said.push(s.paused ? 'paused' : 'running again'); }
    const before = b.expenses.length;
    BC.chargeSubs({ subs: [s], expenses: b.expenses });
    const logged = b.expenses.slice(before);
    if (logged.length) said.push('logs ' + rs(logged.reduce((n, e) => n + e.amt, 0)) + ' of charges now due');
    return s.name + ' ' + rs(s.amt) + ' every ' + s.every + ' on the ' + ordinal(s.day) + (said.length ? ', ' + said.join(', ') : '') + saveBudget(b);
  }

  function changeGoal(a) {
    const b = budget(), g = find(b.goals, a.goal, (x) => x.name, 'goal');
    if (a.name) g.name = scrub(a.name, 40) || g.name;
    if (a.target !== undefined) g.target = amount(a.target, 'The target');
    if (a.date) g.date = checkDay(a.date);
    if (a.emoji) g.emoji = text(a.emoji, 4);
    if (!a.bought) return 'Goal ' + g.name + ' ' + rs(g.target) + (g.date ? ' by ' + nice(g.date) : '') + saveBudget(b);
    const saved = g.saved || 0;
    if (saved < g.target) fail(g.name + ' has ' + rs(saved) + ' of ' + rs(g.target) + '. Add the rest first.');
    b.savedOut = (b.savedOut || 0) + saved;
    b.goals = b.goals.filter((x) => x !== g);
    b.history = [...(b.history || []), { name: g.name, amt: saved, date: ymd() }];
    const items = g.wishId ? shop() : [], it = items.find((i) => i.id === g.wishId);
    const warn = saveBudget(b);
    if (it) { it.done = true; it.expenseId = 'goal'; C.write(SHOP, items); }
    return 'Bought ' + g.name + ' with ' + rs(saved) + ' of savings' + warn;
  }

  function emergency(a) {
    const BC = core(), b = budget(), said = [], fresh = !b.ef;
    if (fresh && a.use !== undefined) fail('There is no emergency fund yet');
    b.ef = { months: 3, custom: null, autoPct: 50, ...b.ef };
    b.ef.log = [...(b.ef.log || [])];
    if (fresh) said.push('Start an emergency fund');
    if (a.months !== undefined) { if (![1, 3, 6].includes(+a.months)) fail('Pick 1, 3 or 6 months, or give an amount'); b.ef.months = +a.months; b.ef.custom = null; said.push('target ' + a.months + ' months of spending'); }
    if (a.target !== undefined) { b.ef.custom = amount(a.target, 'The target'); said.push('target ' + rs(b.ef.custom)); }
    if (a.autoPercent !== undefined) { b.ef.autoPct = Math.max(0, Math.min(100, Math.round(a.autoPercent))); said.push(b.ef.autoPct + '% of savings goes in first'); }
    if (a.add !== undefined) {
      const amt = amount(a.add), free = BC.savingsPool(b).free;
      b.ef.log.push({ id: uid(''), amt, kind: 'add', date: ymd(), note: 'Added' });
      said.push(rs(amt) + ' into the emergency fund' + (amt > free ? ', more than the ' + rs(Math.max(0, free)) + ' of free savings' : ''));
    }
    if (a.use !== undefined) {
      const amt = amount(a.use), has = BC.efBalance(b), note = scrub(a.note, 60) || 'Emergency', ym = ymd().slice(0, 7);
      if (amt > has) fail('The emergency fund holds ' + rs(has));
      b.ef.log.push({ id: uid(''), amt: -amt, kind: 'use', date: ymd(), note });
      b.months = { ...b.months, [ym]: { ...b.months[ym], topUp: (b.months[ym]?.topUp || 0) + amt } };
      if (a.logSpending !== false) b.expenses.push({ id: uid(''), amt, cat: CATS[a.category] ? a.category : 'other', note, date: ymd(), ts: Date.now(), fromEF: true });
      said.push(rs(amt) + ' from the emergency fund into this month' + (a.logSpending !== false ? ', logged as spent on ' + note : ''));
    }
    if (!said.length) fail('Say what to change in the emergency fund');
    const warn = saveBudget(b);
    return said.join(', ') + warn;
  }

  // ---------- Deleting ----------

  const THINGS = ['planned', 'button', 'income', 'goal', 'subscription', 'owed', 'list_item', 'bought_items', 'emergency_fund'];

  // Works out each removal on the given data, and says what it does.
  function removal(rows) {
    const b = budget(), items = shop(), said = [];
    let list = items, money = false, listed = false;
    for (const r of rows?.length ? rows : fail('There is nothing to delete')) {
      const ref = r.name;
      if (r.what !== 'bought_items' && r.what !== 'emergency_fund' && !ref) fail('Say which one to delete');
      if (r.what === 'planned') { const x = find(b.plans.filter((p) => !p.done), ref, (p) => p.name, 'planned payment'); b.plans = b.plans.filter((p) => p !== x); money = true; said.push('the planned ' + x.name); }
      else if (r.what === 'button') { const x = find(b.usuals, ref, (u) => u.name, 'button'); b.usuals = b.usuals.filter((u) => u !== x); money = true; said.push('the ' + x.name + ' button'); }
      else if (r.what === 'income') { const x = find(b.incomes, ref, (i) => i.note, 'money received'); b.incomes = b.incomes.filter((i) => i !== x); money = true; said.push(rs(x.amt) + ' received on ' + nice(x.date)); }
      else if (r.what === 'goal') { const x = find(b.goals, ref, (g) => g.name, 'goal'); b.goals = b.goals.filter((g) => g !== x); money = true; said.push('the goal ' + x.name + (x.saved ? ', its ' + rs(x.saved) + ' goes back to free savings' : '')); }
      else if (r.what === 'subscription') { const x = find(b.subs, ref, (s) => s.name, 'subscription'); b.subs = b.subs.filter((s) => s !== x); money = true; said.push('the ' + x.name + ' subscription, past charges stay'); }
      else if (r.what === 'owed') {
        const rows_ = owing(b, ref), total = owedTotal(rows_);
        if (!rows_.length) fail('Nothing is owed by ' + ref);
        b.owed = b.owed.filter((o) => !rows_.includes(o));
        for (const o of rows_) b.expenses.push({ id: uid(''), amt: o.amt, cat: 'other', note: o.note + ' · ' + o.name + '\'s share', date: ymd(), ts: Date.now() });
        money = true; said.push('what ' + rows_[0].name + ' owes, ' + rs(total) + ' then counts as your spending');
      } else if (r.what === 'list_item') { const x = find(list, ref, (i) => i.text, 'list item'); list = list.filter((i) => i !== x); listed = true; said.push(x.text + ' from the list'); }
      else if (r.what === 'bought_items') {
        const bought = list.filter((i) => i.done);
        if (!bought.length) fail('No bought items to clear');
        for (const i of bought) { const e = b.expenses.find((x) => x.id === i.expenseId); if (e) { delete e.shopId; money = true; } }
        list = list.filter((i) => !i.done); listed = true;
        said.push(bought.length + ' bought item' + (bought.length === 1 ? '' : 's') + ', the spending stays');
      } else if (r.what === 'emergency_fund') {
        if (!b.ef) fail('There is no emergency fund');
        delete b.ef; money = true; said.push('the emergency fund, its balance goes back to free savings');
      } else fail('That cannot be deleted here');
    }
    return { b, list, money, listed, line: said.join(' · ') };
  }

  function deleteMoney(a) {
    const x = removal(a.items);
    const warn = x.money ? saveBudget(x.b) : '';
    if (x.listed) C.write(SHOP, x.list);
    return 'Deleted ' + x.line + warn;
  }

  // ---------- Answers ----------

  // A copy of the budget as the page would see it on opening.
  const asOpened = () => { const b = budget(), BC = core(); BC.chargeSubs(b); BC.rollOver(b); return b; };

  // Spending against an even share of the month. Subscriptions and planned payments sit outside it.
  const pace = (k) => {
    if (!k.plan) return null;
    const day = +k.today.slice(8), fixed = k.monthExp.filter((e) => e.subId || e.planId || e.fromEF);
    const paid = fixed.reduce((n, e) => n + e.amt, 0), room = k.plan.spendable - paid - k.billsAhead, used = k.spent - paid, due = room * day / k.dim;
    return { over: Math.round(used - due), ahead: day >= 4 && used - due > Math.max(100, room * 0.1) };
  };

  const byCategory = (b, k) => Object.keys(CATS).map((c) => ({ c, spent: round(k.monthExp.filter((e) => e.cat === c).reduce((n, e) => n + e.amt, 0)), limit: b.limits?.[c] }))
    .filter((x) => x.spent || x.limit).sort((x, y) => y.spent - x.spent);

  function moneyCheck(a) {
    const b = asOpened(), BC = core(), k = BC.calc(b), out = [];
    if (!k.plan) out.push('This month\'s money is not set. Spent this month: ' + rs(k.spent) + '.');
    else {
      out.push('Free to spend today: ' + rs(Math.floor(k.freeToday)) + '. Left in the month: ' + rs(k.left) + ', of which ' + rs(Math.floor(k.freeMonth)) + ' is free after bills and daily buys. Days left: ' + k.daysLeft + '.');
      out.push('Spent ' + rs(k.spent) + ' of ' + rs(k.plan.spendable) + (k.lent ? ', lent out ' + rs(k.lent) : '') + '.');
      const p = pace(k);
      out.push(p.over > 0 ? 'Spending is ' + rs(p.over) + ' ahead of an even pace.' : 'Spending is ' + rs(-p.over) + ' under an even pace.');
      if (k.yesterday?.diff) out.push('Yesterday was ' + rs(Math.abs(k.yesterday.diff)) + (k.yesterday.diff > 0 ? ' under' : ' over') + ' plan.');
    }
    const cats = byCategory(b, k);
    if (cats.length) out.push('By category: ' + cats.map((x) => catOf(x.c).label + ' ' + rs(x.spent) + (x.limit ? ' of ' + rs(x.limit) : '')).join(', ') + '.');
    const now = new Date(), last = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7), day = now.getDate();
    const then = b.expenses.filter((e) => e.date.slice(0, 7) === last && +e.date.slice(8) <= day).reduce((n, e) => n + e.amt, 0);
    if (then) out.push('Last month by this day: ' + rs(then) + '.');
    if (a.amount !== undefined) {
      const x = BC.afford(b, amount(a.amount));
      out.push(x ? 'For ' + rs(a.amount) + ': ' + x.verdict + ' ' + x.more.join(' ') : 'Set this month\'s money to check a price.');
    }
    return out.join(' ');
  }

  // A price to drag, with the verdict of the Money page under it.
  C.priceSlide = (price) => {
    const BC = core(), b = asOpened(), k = BC.calc(b);
    if (!k.plan || !(price > 0)) return null;
    const top = Math.max(price * 2, 100), step = top <= 400 ? 5 : top <= 2000 ? 10 : top <= 10000 ? 50 : 500, max = Math.ceil(top / step) * step;
    return { label: '', title: 'If you spend', min: 0, max, step, value: price, mark: k.freeToday > 0 && k.freeToday < max ? Math.floor(k.freeToday) : undefined, pin: 'today', now: rs(Math.max(0, Math.floor(k.freeToday))) + ' is free today.', say: (v) => {
      const x = BC.afford(b, Math.max(v, 0.01));
      return { at: rs(v), big: v ? x.verdict.replace(/\.$/, '') : 'Nothing spent', tone: x.cls === 'no' ? 'no' : 'yes', words: true, line: v ? x.more[0] || '' : '' };
    } };
  };

  // ---------- Declaring ----------

  const rows = (label, description, properties, required) => ({ label, type: 'array', description, items: { type: 'object', properties, ...(required && { required }) } });
  const hidden = (s) => ({ ...s, hide: true });

  // The question is worked out before the action runs, because the card asks after trying it.
  const asking = (question, run) => {
    const kept = new Map();
    return {
      ask: (a) => { const k = JSON.stringify(a), q = kept.get(k); kept.delete(k); return q ?? question(a); },
      run: (a) => { const q = question(a), line = run(a); kept.set(JSON.stringify(a), q); return line; },
    };
  };

  C.add({
    log_money: {
      about: 'Log money in rupees: spent, received, lent to someone, or paid back to the person (borrowed_back). One call takes every payment in the sentence, receipt or screenshot.', need: ['items'],
      args: {
        items: rows('Payments', 'One row for each payment. A receipt is one row with its total. Money lent is one lent row and no spent row.', {
          type: { ...pick(KINDS, 'spent unless it is clearly another. borrowed_back when someone repays the person'), label: 'Kind' },
          amount: num('Rupees. Leave out for borrowed_back when all of it was repaid'),
          note: str('What it was, or the shop. Never account, card, phone, UPI or reference numbers'),
          category: cat('Only when the person names one. The app guesses otherwise'),
          date: str(DATE + ', today if left out'),
          person: str('Who was lent to or paid back. For a split bill, the friends, comma separated'),
          split: num('People sharing a bill, the person included. amount is then the whole bill'),
          separate: hidden(bool('True only when the person says this is a separate payment from one already logged')),
          savings: hidden(bool('True when received money goes straight to savings')),
          failed: hidden(bool('True when the screenshot or message shows the payment failed or is pending')),
        }),
      },
      run: (a) => logMoney(a.items),
    },
    delete_expense: {
      about: 'Delete a logged expense.', need: ['id'], args: { id: str('Expense id') },
      ...asking((a) => { const e = expense(a.id); return 'Delete ' + what(e) + ', ' + nice(e.date) + (e.subId ? '? The subscription is skipped that month.' : e.shopId ? '? The item goes back on your list.' : e.split ? '? What friends owe on it goes too.' : '?'); }, deleteExpense),
    },
    change_expense: {
      about: 'Change a logged expense. Send only what changes.', need: ['id'],
      args: { id: str('Expense id'), amount: num('Rupees'), note: str('What it was'), category: cat('Category'), date: str(DATE) },
      run: changeExpense,
    },
    add_to_list: {
      about: 'Add things still to be bought to the shopping list or the wishlist.', need: ['items'],
      args: { items: rows('Items', 'One row for each thing', { name: str('Item'), price: num('Expected rupees'), kind: pick(['shop', 'wish'], 'shop to buy soon, wish for someday'), date: str(DATE + ', when it is needed') }, ['name']) },
      run: (a) => addToList(a.items),
    },
    change_list_item: {
      about: 'Change a list item, or tick it as bought, which logs its price as spending. Send only what changes.', need: ['id'],
      args: { id: str('List item id'), name: str('Name'), price: num('Rupees'), kind: pick(['shop', 'wish'], 'List'), date: str(DATE), bought: bool('True to tick, false to untick') },
      run: changeItem,
    },
    set_budget: {
      about: 'Set this month\'s money, the percent saved first, monthly limits by category, or where month-end leftover goes.',
      args: { income: num('Money for this month'), perDay: num('Money that comes every day, instead of income'), haveNow: num('With perDay: money in hand now, today included'), savePercent: num('0 to 90'), limits: rows('Limits', 'Monthly caps', { category: cat('Category'), amount: num('Rupees, 0 removes the limit') }, ['category', 'amount']), leftoverTo: { ...str('"savings" or a goal name'), label: 'Leftover goes to' } },
      run: setBudget,
    },
    add_goal: {
      about: 'Start a savings goal.', need: ['name'],
      args: { name: str('Name'), target: num('Rupees. The wishlist price is used when left out'), date: str(DATE + ', wanted by'), saved: num('Rupees already put in'), emoji: str('One emoji') },
      run: addGoal,
    },
    goal_money: {
      about: 'Move savings into a goal, or take them out.', need: ['goal', 'amount'],
      args: { goal: str('Goal name or id'), amount: num('Rupees'), takeOut: bool('True to take money out') },
      run: goalMoney,
    },
    add_subscription: {
      about: 'Add a payment that repeats every month or year. Past and today\'s charges are logged as spent.', need: ['name', 'amount'],
      args: { name: str('Name'), amount: num('Rupees each time'), every: pick(['month', 'year'], 'How often'), first: str(DATE + ', first or next charge'), category: cat('Category'), logPast: { ...bool('False to log no past or today\'s charge'), label: 'Log past charge' } },
      run: addSubscription,
    },
    change_subscription: {
      about: 'Change, pause or restart a subscription.', need: ['subscription'],
      args: { subscription: str('Its name or id'), name: str('New name'), amount: num('Rupees each time'), day: num('Day of the month it is charged'), every: pick(['month', 'year'], 'How often'), category: cat('Category'), paused: bool('True to pause') },
      run: changeSubscription,
    },
    change_goal: {
      about: 'Change a goal, or mark it bought once it is fully saved.', need: ['goal'],
      args: { goal: str('Goal name or id'), name: str('New name'), target: num('Rupees'), date: str(DATE), emoji: str('One emoji'), bought: bool('True when it has been bought with the savings') },
      ...asking((a) => a.bought ? 'Mark ' + find(budget().goals, a.goal, (x) => x.name, 'goal').name + ' as bought? The goal is removed and its savings are spent.' : '', changeGoal),
    },
    change_income: {
      about: 'Change money received earlier. Add new money with log_money.', need: ['id'],
      args: { id: str('Money received id'), amount: num('Rupees'), note: str('From or for what'), date: str(DATE), toSavings: bool('True to put it in savings') },
      run: changeIncome,
    },
    set_planned_expense: {
      about: 'Add or change planned payments with a date, such as a haircut or a trip, or mark one paid or skipped.', need: ['items'],
      args: { items: rows('Payments', 'One row each. An existing name changes that one', {
        name: str('What it is'), newName: str('Only to rename'), amount: num('Rupees'), date: str(DATE + ', next date, or the day it was paid'), repeat: pick(Object.keys(REPEAT), 'How often'), category: cat('Category'), emoji: hidden(str('One emoji')),
        status: pick(['paid', 'skip'], 'Only to mark it paid or skipped'), id: hidden(str('Id')),
      }, ['name']) },
      run: plannedExpenses,
    },
    set_usual_expense: {
      about: 'Add or change one-tap buttons for things bought often. daily keeps money aside for it every day.', need: ['items'],
      args: { items: rows('Buttons', 'One row each. An existing name changes that one', { name: str('Name'), newName: str('Only to rename'), amount: num('Rupees'), category: cat('Category'), daily: bool('True if bought every day'), emoji: hidden(str('One emoji')), id: hidden(str('Id')) }, ['name']) },
      run: usualButtons,
    },
    emergency_money: {
      about: 'Start or set the emergency fund, add savings to it, or use it in an emergency.',
      args: { months: num('Target of 1, 3 or 6 months of spending'), target: num('Or a target in rupees'), autoPercent: num('Percent of each month\'s savings put in first'), add: num('Rupees to add from savings'), use: num('Rupees to take out into this month'), note: str('What happened, when using it'), category: cat('Category of the spending'), logSpending: { ...bool('False when the spending is already logged'), label: 'Log as spent' } },
      run: emergency,
    },
    delete_money: {
      about: 'Delete planned payments, one-tap buttons, money received, goals, subscriptions, what someone owes (they will not pay), list items, all bought items, or the emergency fund. Expenses use delete_expense.', need: ['items'],
      args: { items: rows('To delete', 'One row each', { what: pick(THINGS, 'What it is'), name: str('Its name, person or id') }, ['what']) },
      ...asking((a) => 'Delete ' + removal(a.items).line + '?', deleteMoney),
    },
    money_check: {
      about: 'Look up how much is left today and this month, the pace, spending by category and whether a price can be afforded. Use it before answering any money question.', answer: true,
      args: { amount: num('A price to check, if the person asks about one') },
      run: moneyCheck,
    },
  });

  // The older names still work and are not offered to the AI.
  const keep = (name, tool) => { delete C.tools[name]; Object.defineProperty(C.tools, name, { value: tool, enumerable: false, configurable: true, writable: true }); };
  keep('add_expense', {
    about: 'Log money already spent, in rupees.', need: ['amount'], args: { amount: num('Rupees'), note: str('What it was'), category: cat('Category'), date: str(DATE + ', today if left out') },
    run: (a) => logMoney([{ type: 'spent', ...a }]),
  });
  keep('add_shopping', {
    about: 'Add an item to buy, or to the wishlist.', need: ['name'], args: { name: str('Item'), price: num('Expected rupees'), wishlist: bool('True for the wishlist'), date: str(DATE) },
    run: (a) => addToList([{ ...a, kind: a.wishlist ? 'wish' : 'shop' }]),
  });

  // ---------- What the AI is told ----------

  C.addView('money', () => {
    const b = budget(), BC = window.BudgetCore, out = {};
    if (BC?.calc) {
      const copy = asOpened(), k = BC.calc(copy);
      out.month = k.plan
        ? { ...(k.perDay ? { everyDay: k.perDay } : {}), money: k.plan.income, savePercent: k.plan.pct, spendable: k.plan.spendable, spent: k.spent, leftToday: Math.floor(k.freeToday), leftMonth: k.left, freeAfterBills: Math.floor(k.freeMonth), daysLeft: k.daysLeft }
        : { notSet: true, spent: k.spent };
      out.categories = byCategory(copy, k).map((x) => ({ category: x.c, spent: x.spent, limit: x.limit }));
      out.freeSavings = BC.savingsPool(copy).free;
      out.howCanSpendAddsUp = C.moneySum?.(copy) || undefined;
    }
    if (b.expenses.length > 15) { out.recentTotal = b.expenses.length; out.recentNote = 'Only the last 15 are listed here.'; }
    out.recent = b.expenses.slice().sort((x, y) => String(x.date).localeCompare(String(y.date)) || x.ts - y.ts).slice(-15).map((e) => ({ id: e.id, amount: e.amt, note: scrub(e.note), category: e.cat, date: e.date }));
    out.goals = b.goals.map((g) => ({ id: g.id, name: scrub(g.name), target: g.target, saved: g.saved || 0, by: g.date || undefined }));
    out.received = b.incomes.slice(-8).map((x) => ({ id: x.id, amount: x.amt, note: scrub(x.note), date: x.date, toSavings: x.toSavings || undefined }));
    out.subscriptions = b.subs.map((s) => ({ id: s.id, name: scrub(s.name), amount: s.amt, every: s.every === 'year' ? 'year' : 'month', day: s.day, paused: s.paused || undefined }));
    out.planned = b.plans.filter((p) => !p.done).map((p) => ({ id: p.id, name: scrub(p.name), amount: p.amt, date: p.date, repeats: p.repeat && BC ? BC.repeatLabel(p.repeat) : undefined }));
    out.owedToThem = b.owed.filter((o) => !o.paid).map((o) => ({ person: scrub(o.name), amount: o.amt, since: o.date }));
    out.buttons = b.usuals.map((u) => ({ id: u.id, name: scrub(u.name), amount: u.amt, daily: u.daily || undefined }));
    out.limits = b.limits;
    out.leftoverTo = b.goals.find((g) => g.id === b.leftoverTo)?.name || 'savings';
    if (b.ef && BC?.calc) out.emergencyFund = { holds: BC.efBalance(b), target: BC.efTarget(b), autoPercent: b.ef.autoPct };
    out.list = shop().slice().sort((x, y) => x.done - y.done).slice(0, 40).map((i) => ({ id: i.id, name: scrub(i.text), kind: i.kind, price: i.price ?? undefined, bought: i.done || undefined }));
    return out;
  });

  // ---------- Notices ----------

  C.spot(() => {
    const BC = window.BudgetCore;
    if (!BC?.calc || !localStorage.getItem(BUDGET)) return [];
    const b = budget(), k = BC.calc(asOpened()), today = ymd(), out = [];
    const p = pace(k);
    if (p?.ahead) out.push({ id: 'money-pace-' + k.ym + '-' + Math.floor(p.over / 500), app: 'money', weight: 3, big: p.over >= 500 ? 40 : 0, key: 'pace-' + k.ym, say: ['You’re spending fast this month.', rs(p.over) + ' more than planned by now.', 'What can I spend?'], text: 'Spending is ' + rs(p.over) + ' ahead of pace', ask: 'Why is my spending ahead of pace, and what can I spend a day from now?' });
    for (const s of b.subs) {
      if (s.paused) continue;
      const due = BC.subNextDue(s, today.slice(0, 7)), next = due < today ? BC.subNextDue(s, BC.nextYM(today.slice(0, 7))) : due, n = daysBetween(today, next), ym = next.slice(0, 7);
      if (n > 2 || BC.subPaid(b, s, ym) || s.skip?.[ym]) continue;
      out.push({ id: 'money-sub-' + s.id + '-' + next, app: 'money', weight: 4, big: n < 2 ? 45 : 0, key: 'sub-' + s.id, say: [scrub(s.name, 30) + ' takes ' + rs(s.amt) + (n ? ' tomorrow.' : ' today.'), '', 'Can I cover it?'], text: scrub(s.name, 30) + ' ' + rs(s.amt) + (n === 0 ? ' due today' : n === 1 ? ' due tomorrow' : ' due in 2 days'), ask: 'Can I cover ' + scrub(s.name, 30) + ' at ' + rs(s.amt) + ' on ' + nice(next) + '?' });
    }
    const often = new Map();
    for (const e of b.expenses) {
      if (e.usualId || e.subId || e.planId || e.shopId || e.split || !e.note || daysBetween(e.date, today) > 45) continue;
      const key = lower(e.note) + '|' + e.amt, x = often.get(key) || { e, n: 0 };
      x.n++; often.set(key, x);
    }
    for (const { e, n } of [...often.values()].sort((x, y) => y.n - x.n)) {
      if (n < 3 || b.usuals.some((u) => same(u.name, e.note)) || (b.dismissedUsuals || []).includes(lower(e.note))) continue;
      const name = scrub(e.note, 30);
      if (!name) continue;
      out.push({ id: 'money-usual-' + lower(name) + '-' + e.amt, app: 'money', weight: 1, text: 'Make ' + name + ' ' + rs(e.amt) + ' one tap', ask: 'Make a one-tap button called ' + name + ' for ' + rs(e.amt) });
      break;
    }
    const people = new Map();
    for (const o of b.owed) if (!o.paid) people.set(o.name, [...(people.get(o.name) || []), o]);
    for (const [name, list] of people) {
      const first = list.map((o) => o.date).sort()[0], days = daysBetween(first, today);
      if (days <= 14) continue;
      const total = rs(owedTotal(list)), who = scrub(name, 30);
      out.push({ id: 'money-owed-' + lower(who) + '-' + first, app: 'money', weight: 2, text: who + ' owes ' + total + ' for ' + Math.floor(days / 7) + ' weeks', ask: who + ' paid me back ' + total });
    }
    return out;
  });

  // ---------- The bar ----------

  // One bar under the tabs of the Money page. The page calls placeMoneyBar after each redraw.
  if (typeof window.renderToday !== 'function' || !window.RavelAgent) return;
  window.RavelAgent.ready.then(() => {
    const bar = window.RavelAgent.bar({
      label: 'Tell Ravel about money', placeholder: 'Spent, lent or ask', app: 'money', views: ['money'],
      tips: ['60 lunch and 40 auto', 'Can I afford 1500?', 'Aman paid me back', 'Add milk and soap to my list'],
      tools: ['log_money', 'delete_expense', 'change_expense', 'add_to_list', 'change_list_item', 'set_budget', 'add_goal', 'goal_money', 'change_goal', 'add_subscription', 'change_subscription',
        'change_income', 'set_planned_expense', 'set_usual_expense', 'emergency_money', 'delete_money', 'money_check', 'set_reminder', 'remember'],
    });
    bar.style.marginBottom = '14px';
    window.placeMoneyBar = () => { const tabs = document.querySelector('#app .tabs') || document.querySelector('#app .hist-top'); if (tabs && tabs.nextSibling !== bar) tabs.after(bar); };
    window.placeMoneyBar();
  });
})();
