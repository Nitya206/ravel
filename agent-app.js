/* ── RAVEL AGENT · THE WHOLE APP ──
   Settings, subjects, goals, term dates, the running timer, opening a page, and how each feature works. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { ymd, text, isDay, isTime, fail, subjectOf, subjects, str, num, bool, pick, checkDay } = C.util;
  const read = C.read, write = C.write;

  // ---------- How it works ----------

  const GUIDE = {
    "today": "Today answers what to study next. It shows one top suggestion with its reasons, then a short queue. Classes and planned blocks, due tasks, coming exams, flashcards and subjects behind target can appear. You can start, mark done, say Not now, reorder, or change subject. Not now hides an item for today only.",
    "schedule": "Schedule holds your weekly timetable and study blocks on real dates. Add blocks by typing a line or tapping free time. Change one date without changing every week: skip, shift or extend it. Plan my week suggests study inside your planning hours, and you accept or drop each suggestion. You can export a calendar file.",
    "tasks": "Tasks are your to-dos with subject, due date, time, length and priority. Type a line and the app reads those details. The list groups them into Do next, Waiting and Later. A task can have steps, links, a reminder, or wait for another task. Finished or archived tasks can be brought back.",
    "repeating tasks": "A task can repeat. When you finish it, the app makes the next copy with a new due date and fresh, unticked steps. If some repeat dates already passed, the app says so. Reopening the finished task takes back the next copy, unless you have already worked on that copy.",
    "reminders": "Reminders can fire for a task, or before and at the start of a class, study block, break or exam. You choose one alert per block or all of them. The in-app reminders need Study open in the browser. Alerts to a closed app need notifications turned on and a signed-in account on that device.",
    "timer": "The timer records study time. A method such as 30/12/5 splits a session into steps; an open-ended one counts up and checks in later. You can pause, skip a step, take a break, note distractions and mark laps. Finishing saves the time to the subject or task. Sessions under a minute are not saved unless you keep them.",
    "exams": "Add each exam with subject, type, date and time, or paste a datesheet. You can list topics and tick them off. The page shows days left, your free hours before it, and the marks you need when Marks has the course. After the exam you can rate it, and past ones move out of the way.",
    "exam plan": "An exam plan spreads work over the free time before the exam. Topics come first, then a past paper, then final revision. It never places anything on or after the exam day, so it cannot be made on the day itself. You preview it, change it, and accept it. Plan tasks name their exam.",
    "attendance": "Attendance counts classes held and attended for each course. Approved duty leave counts as attended. Cancelled classes do not count as held. Check in from your timetable, type totals, or paste portal numbers. A two-hour lab counts as two classes by default. Each course shows its percentage against its goal.",
    "attendance goal and skipping": "The usual goal is 75 percent, and you can set another for each course. The app works out how many coming classes you can miss and still finish at your goal. If you are below it, it shows how many classes in a row you must attend. Plan absence shows the effect before you skip.",
    "marks": "Marks holds your courses by term. Enter scores for attendance, CA, mid term, end term and practical, with their weights. The app shows your total, the grade estimate and what you need in the next paper. Every subject is out of 100. A grade you type from your result replaces the estimate.",
    "passing rules": "Theory needs a total of 40, and also 30 percent in the end term, or 30 percent in end and mid term combined. Theory with practical needs that plus 30 percent in the practical. Practical-only needs 40 in total and 30 percent in the end practical. The app shows whichever rule needs more marks.",
    "grades and GPA": "Grades are O 10, A+ 9, A 8, B+ 7, B 6, C 5, D 4; E, F, G and I give 0. Bands start at 91, 81, 71, 61, 51, 46 and 40. Grading at LPU is relative, so marks give an estimate. TGPA weights points by credits for one term. CGPA uses all credits, and is not an average of TGPAs.",
    "improvement/reappear": "A retake is one end-term paper. Its percentage replaces both mid and end term, scaled to their weight, or the end term alone if there was no mid term. Attendance and CA stay. Improvement keeps your better attempt. A failed course is E, becomes F after all reappear attempts (five unless changed), then G for backlog.",
    "flashcards and spacing": "Cards are grouped by subject. You reveal the answer and rate it Again, Hard, Good or Easy. Again brings it back soon. Memory timing asks again when your recall nears the target, 90 percent at first. Classic timing multiplies the last gap by an ease number. Reviews can move earlier for a linked exam.",
    "analytics": "Analytics shows how your study time compares with your targets. It names subjects that are behind and can suggest catch-up blocks, which you choose to accept. Charts cover the week, your habits and your goals. It also holds deadlines, and it can copy, print or download a weekly report.",
    "logs": "Logs is the record of what happened: study sessions, notes, distractions and reviews. You can log time you forgot, correct or remove a session, and restore a removed one. It flags missed planned blocks, overlapping sessions and very long ones. You can write a daily review and a weekly review.",
    "backups": "Make backups in case your browser is cleared. Study can export and restore its data. Breaks has Export and Import under Settings, and importing replaces what is there. Money can export spending as a CSV file, but it cannot restore from it. Sync also keeps a copy in your account.",
    "sync": "Sync keeps your devices in step once you sign in with Google. Ravel works offline and sends changes later. Some settings stay on each device, such as which apps show. Logging out keeps your data on that device but stops syncing. If two places hold data, you can keep both.",
    "undo": "Most changes show an Undo button. Ctrl+Z, or Cmd+Z on a Mac, undoes the latest change when you are not typing in a box. The app remembers up to 30 steps while the page stays open. After a reload, use a restore point or a backup. Some screens keep their own restore choices.",
    "notifications": "Notifications need you to sign in. You turn them on for each device in the bell. On iPhone, first add Ravel to the Home Screen. You can switch each kind on or off, such as classes, exams, rituals or money, and pick some message hours. You can also hold some reminders until class ends.",
    "subjects": "Subjects drive targets, colours and records. Each has a code, and can have a name, credits, type and weekly hours. Renaming updates its records, and the old code still finds it. You can merge two, archive one to hide it, or remove it while its records stay.",
    "settings": "Settings covers subjects, study targets and rest days, theme and text size, reminders and sounds, timer and schedule options, term dates and holidays, backup and data, and section order. Each change saves at once and can be undone. Reset settings keeps your subjects, term and records.",
    "dashboard": "The dashboard is your front page. It shows a card for each app you keep. The Study card shows today's study against your goal, attendance, your next exam and open tasks. It also shows your next class. You can log spending there by typing something like chai 20.",
    "choosing apps": "You can keep only the apps you use. On the home page, open the Menu, tap Choose apps and pick them. Hiding an app never deletes its data, and you can bring it back any time. At least one app always stays. If you keep only one, it opens by itself. This choice stays on this device.",
    "breaks library": "The Breaks library holds what you watch and read. Each title has a type, seasons or arcs, episodes you ticked and a status. A title can be Watching, On Hold, Upcoming, Completed or Dropped. You can line titles up as Next Up. When every episode is ticked, the title becomes Completed.",
    "break time and study gate": "Breaks stay locked until you have break time. You get some free time each day, 60 minutes unless you change it. Each study block, 2.5 hours by default, opens another break. Meeting your daily goal or studying longer can add more. Making a limit easier usually starts tomorrow. Making it stricter starts now.",
    "seasons and progress": "A show or book can have seasons or arcs. You tick each episode or chapter as you finish it. Your progress is the ticked count out of the total. If you add a new season to a finished title, it goes back to Watching. You can also give ratings.",
    "plan a day": "In Breaks you can schedule a title on a date and say which episodes you plan. You can repeat it weekly. You may also pick a part of the day, such as Evening. A part of the day lets Ravel remind you then. The schedule is a plan, so ticking episodes is still up to you.",
    "care rituals": "A ritual is a small routine, like a face wash. It can repeat on chosen weekdays or every few days, once or several times a day. Each time gets its own mark: done, not done or skipped. Skipped does not count for or against you. A streak counts scheduled days you fully kept. You can pause a ritual.",
    "care day starting at 4 am": "In Daily, a new day begins at 4 am, not midnight. If you do your night routine at 12:30 am, it counts for the evening before. A night window that runs past midnight also stays open. So staying up late does not turn last night's ticks into today's.",
    "day parts": "The day has five parts. They are Early morning (6 to 8), Morning (8 to 12), Afternoon (12 to 5), Evening (5 to 9) and Night (9 to 12). You can change these hours in Daily under Your day. Rituals, study tasks and break plans all use the same hours.",
    "habit streaks and skips": "Mark your habit once a day. Your streak is the number of days in a row. An unmarked today does not break it yet. Choosing skip says you did not do it, so the streak ends. Every 3rd or 7th day in a row earns extra break time. Missing 3 or 7 days in a row takes some away.",
    "sleep limit": "The sleep habit tracks whether you stayed within your sleep limit. The limit is 7 hours unless you change it, from 4 to 12 hours. Its streak works like the other habit and can add or remove break time. You can turn these rewards and penalties off in Habits.",
    "money left today": "Start with this month's money. Take off the savings share, then add any extra money in. Ravel subtracts what you spent and what friends still owe you. It keeps money aside for bills, planned payments and daily usual buys. The rest is spread over the days left. Today's spending comes out of today's share.",
    "savings and rollover": "You save first. The default is 20% of your monthly money, and you can change it. When a month ends, money you did not spend moves to savings. You can send it to a goal instead. Each month rolls over only once, and an overspent month rolls over nothing.",
    "emergency fund": "An emergency fund is money for surprises, like a broken phone. Its target is 1, 3 or 6 months of your usual spending, or an amount you choose. Half your monthly savings goes in by default until it is full. Using it adds that money to this month's budget. Closing it returns the money to savings.",
    "limits": "You can set a monthly limit for a category, such as food or travel. Ravel warns you at 80% and again when you reach the limit. It also warns at 80% and 100% of the month's money. A limit is only a warning. It never blocks you from logging spending.",
    "goals": "A goal is something you are saving for, with a target amount and maybe a date. You move free savings into it or take them back. Money in a goal is not counted as free savings. When you mark it bought, that money leaves your savings. This month's spending money does not change.",
    "subscriptions": "A subscription is charged monthly or yearly on its date. Before the date, Ravel keeps the money aside. On the date it logs the charge by itself. You can pause a subscription. If you delete a logged charge, that month is skipped. Deleting the subscription keeps charges already logged.",
    "planned payments": "A planned payment is a cost you know is coming, like a haircut. It can happen once or repeat every few days, weeks, months or years. Ravel keeps the money aside this month. When you pay it, an expense is logged and a repeating plan moves to its next date. You can also skip it.",
    "owed": "When you split a bill, your share counts as your spending. The other shares are listed as money owed to you. Until friends pay, that money is kept out of what you can spend. Mark it paid when they pay. If you stop waiting, it counts as your own spending.",
    "shopping list and wishes": "The shopping list holds things to buy. When you tick one, Ravel asks its price and logs it under Shopping. Unticking removes that expense. Wishes are things you want later. You can turn a wish into a savings goal and save up for it.",
    "privacy": "Without an account, what you enter stays in your browser. If you sign in, your data is copied to a database that only your account can reach. It is not end-to-end encrypted. There are no ads and your data is not sold. To delete your account, email the support address on the Google sign-in screen.",
    "Ask Ravel": "Ask Ravel is an AI helper for chosen accounts. It is off until you turn it on. Type a request or add a photo, and it prepares a draft. Nothing is saved until you confirm, and you can undo. Your message, photo and an app summary go to Google's Gemini or OpenRouter. Your private habit's name is never sent."
  };

  // How to use each part best. Each line rests on what the guide above says the part does.
  const BEST = {
    'today': 'Open it when you sit down, start the top one, and tap Not now on what does not fit today.',
    'schedule': 'Put your classes in first, then set planning hours and tap Plan my week. Keep only the blocks you will really do, and change a single date when one day is different.',
    'tasks': 'Type it the moment you hear it, with the subject and date in the same line. Give a length, and break anything big into steps.',
    'repeating tasks': 'Use it for work that comes back, like a weekly lab record. Finish the old copy before the next one is due.',
    'reminders': 'Pick one alert per class or block, so they stay worth reading. Turn on notifications on your phone to get them when the app is closed.',
    'timer': 'Choose the subject before you start, so the time counts in the right place. Note a distraction and carry on rather than stopping.',
    'exams': 'Add the whole datesheet at once, then list topics for the nearest exam and tick them as you go.',
    'exam plan': 'Make the plan at least a week early. Remove what you already know, so the free hours go to weak topics.',
    'attendance': 'Mark each class the same day from your timetable. Match it with the portal numbers now and then.',
    'attendance goal and skipping': 'Look at Plan absence before you skip. Keep a few spare classes for days you are ill.',
    'marks': 'Enter each score when you get it. Then look at what you need in the next paper and give time to the subject that needs most.',
    'passing rules': 'Look at the target the app shows, because it already uses the rule that needs more marks.',
    'grades and GPA': 'Treat the grade as an estimate, and type the real one in when results come.',
    'improvement/reappear': 'Check the marks you need first, then choose the course where a better paper changes most.',
    'flashcards and spacing': 'Do a few due cards every day rather than many at once. Keep one fact on a card, and rate yourself strictly.',
    'analytics': 'Look once a week. Take one catch-up block for the subject furthest behind.',
    'logs': 'Add time you forgot on the same day, and write one line in the daily review.',
    'backups': 'Make one before exams and before you clear a browser or change phones.',
    'sync': 'Sign in with the same Google account on each device, and open Ravel online once after a lot of offline work.',
    'undo': 'Use the Undo button right after a slip. Make a restore point before a big change.',
    'notifications': 'Keep only the kinds you act on, and hold the rest until class ends.',
    'subjects': 'Set weekly hours that are real for you, because targets and suggestions use them.',
    'settings': 'Set your term dates, holidays and study target first. The rest can wait.',
    'dashboard': 'Look here first. Do the big thing at the top, and type or ask in the box for the rest.',
    'choosing apps': 'Keep only the apps you open every week.',
    'breaks library': 'Add what you are watching now, and keep a short Next Up line.',
    'break time and study gate': 'Study a block first, then use the break it opens without guilt.',
    'seasons and progress': 'Tick each one as you finish it, so Ravel always knows the next.',
    'plan a day': 'Give a show a day and a part of the day, so it does not take over your study time.',
    'care rituals': 'Start with two or three small ones. Skip a day you cannot do it, since a skip does not count against you.',
    'care day starting at 4 am': 'Tick your night routine before you sleep, even after midnight.',
    'day parts': 'Set the hours to match your real day once, because rituals, tasks and breaks all use them.',
    'habit streaks and skips': 'Mark it at the same time each day, such as before bed.',
    'sleep limit': 'Pick a limit you can keep on a class day.',
    'money left today': 'Log each spend as it happens, like chai 20, and look at the number before you buy.',
    'savings and rollover': 'Begin with a small share you can keep every month.',
    'emergency fund': 'Choose one month as the first target, then raise it.',
    'limits': 'Set one for the category where money disappears, such as food.',
    'goals': 'Give it a date, so you can see how much to move in each month.',
    'subscriptions': 'Add every one, even small ones, so their money is kept aside in time.',
    'planned payments': 'Add costs you know are coming, so today’s number already allows for them.',
    'owed': 'Split the bill while you are still at the table, and mark it paid when the money comes.',
    'shopping list and wishes': 'Tick a thing in the shop and type its price there. Leave wishes for a week before you buy.',
    'Ask Ravel': 'Say several things in one message, or send a photo of a datesheet or bill. Check the card before you say yes.',
  };

  // The button under a how-to answer. It plays the demo, or opens the place where the part has none.
  const SHOWS = {
    today: ['today'], timetable: ['schedule'], tasks: ['tasks', 'repeating tasks', 'reminders'], timer: ['timer'], exams: ['exams', 'exam plan'], attendance: ['attendance', 'attendance goal and skipping'], marks: ['marks', 'passing rules', 'grades and GPA', 'improvement/reappear'],
    flashcards: ['flashcards and spacing'], analytics: ['analytics'], logs: ['logs'], study_settings: ['settings', 'subjects'], home: ['dashboard', 'choosing apps', 'Ask Ravel'], breaks: ['breaks library', 'break time and study gate', 'seasons and progress', 'plan a day'],
    daily: ['care rituals', 'care day starting at 4 am', 'day parts', 'habit streaks and skips', 'sleep limit'], money: ['money left today', 'savings and rollover', 'emergency fund', 'limits', 'goals', 'subscriptions', 'planned payments', 'owed', 'shopping list and wishes'],
  };
  const DEMO_OF = Object.fromEntries(Object.entries(SHOWS).flatMap(([page, topics]) => topics.map((t) => [t, page + '_demo']))), PLACE_OF = { sync: 'account_and_sync', notifications: 'notification_settings', backups: 'study_backup', privacy: 'privacy' };
  const TITLE = { today: 'Today', timetable: 'Schedule', tasks: 'Tasks', timer: 'Timer', exams: 'Exams', attendance: 'Attendance', marks: 'Marks', flashcards: 'Flashcards', analytics: 'Analytics', logs: 'Logs', study_settings: 'Settings', home: 'Ravel', breaks: 'Breaks', daily: 'Daily', money: 'Money' };
  C.demosFor = (topics) => {
    const pages = [...new Set(topics.map((t) => DEMO_OF[t] || PLACE_OF[t]).filter(Boolean))].slice(0, 2);
    return pages.map((page) => ({ label: page.endsWith('_demo') ? 'Play the ' + TITLE[page.slice(0, -5)] + ' demo' : 'Open ' + pageName(page), run: () => openPage(page) }));
  };

  // The parts of Ravel a how-to question is about. A question about marks or money itself, such as how to pass, is not one.
  const ASKS = /\b(how (does|do|is|are)\b.*\b(work|works|working|calculated|counted)|how (do|can|should|to)\b.*\b(use|set ?up|start with|get (the )?(best|most))|(use|using) .*\b(best|properly|better|well)|best way to use|what (is|are|does)\b.*\b(for|do|mean)|what'?s\b.*\bfor|explain|teach me|show me how|kaise (kaam|use|chal)|kya karta)\b/i;
  const WORDS = [
    ['exam plan', /exam plan|revision plan/], ['repeating tasks', /repeat(ing)? tasks?/], ['attendance goal and skipping', /skip(ping)? (a )?class|bunk|75 ?%/], ['passing rules', /pass(ing)? rules?/], ['grades and GPA', /\b[tcs]?gpa\b|grades?/], ['improvement/reappear', /reappear|improvement|backlog/],
    ['emergency fund', /emergency/], ['savings and rollover', /savings?|rollover/], ['subscriptions', /subscription/], ['planned payments', /planned pay/], ['owed', /owed?\b|split(ting)? (a |the )?bill/], ['shopping list and wishes', /shopping|wish/], ['limits', /spending limit|category limit/], ['goals', /money goal|saving goal/],
    ['break time and study gate', /study gate|break time|lock(ed)?/], ['seasons and progress', /season|arcs?\b|episode|chapter/], ['breaks library', /library|\bbreaks?\b|shows?\b|manhwa/], ['sleep limit', /sleep/], ['habit streaks and skips', /habit|streak/], ['day parts', /day parts|parts of the day/], ['care rituals', /ritual|routine|\bdaily\b/],
    ['schedule', /sch?e?du?a?le|scedhule|time ?table|planner/], ['tasks', /\btasks?\b|to-?dos?/], ['reminders', /reminder/], ['notifications', /notification/], ['timer', /timer|focus/], ['exams', /\bexams?\b|datesheet/], ['attendance', /attend[ae]nce/], ['marks', /\bmarks?\b/], ['flashcards and spacing', /flash ?cards?|\bcards\b/],
    ['analytics', /analytics|insights/], ['logs', /\blogs?\b/], ['backups', /back ?up/], ['sync', /\bsync/], ['undo', /\bundo/], ['subjects', /\bsubjects?\b/], ['settings', /settings?/], ['privacy', /privacy|private/], ['money left today', /\bmoney\b|budget/], ['Ask Ravel', /\bai\b|ask ravel/], ['choosing apps', /choos(e|ing) apps|hide (an )?app/],
    ['today', /today (page|tab|section)|\bstudy\b/], ['dashboard', /dashboard|home|\bravel\b|\bapp\b/],
  ];
  const HERE = { schedule: 'schedule', todos: 'tasks', timer: 'timer', exams: 'exams', attendance: 'attendance', marks: 'marks', srs: 'flashcards and spacing', analytics: 'analytics', logs: 'logs', settings: 'settings', today: 'today' };
  C.howTo = (app, said) => {
    let text = String(said).toLowerCase(); if (!ASKS.test(text)) return null;
    const topics = [];
    for (const [topic, words] of WORDS) if (words.test(text)) { topics.push(topic); text = text.replace(new RegExp(words, 'g'), ' '); if (topics.length === 2) break; }
    if (topics.length > 1) topics.splice(1, 9, ...topics.slice(1).filter((t) => !/^(dashboard|today)$/.test(t)));

    // "How does this work" means the page the person is on.
    if (/\b(this|here|it)\b/.test(text) && !topics.length || topics[0] === 'dashboard' && /\bthis app\b/i.test(said)) topics.splice(0, 9, { study: HERE[document.body.dataset.activeSub] || 'today', breaks: 'breaks library', care: 'care rituals', habits: 'habit streaks and skips', money: 'money left today' }[app] || 'dashboard');
    return topics.length ? { topics, guide: Object.fromEntries(topics.map((t) => [t, { how: GUIDE[t], best: BEST[t] }])), plain: topics.map((t) => GUIDE[t] + (BEST[t] ? '\n\nTo use it best: ' + BEST[t] : '')).join('\n\n') } : null;
  };

  // ---------- Opening a page ----------

  const OPEN = '__sync_agent_open';
  const PAGES = {
    dashboard: ['index.html'], breaks: ['Procrastination-Hub.html', 'dashboard'], library: ['Procrastination-Hub.html', 'library'], moods: ['Procrastination-Hub.html', 'moodqueue'], watch_plan: ['Procrastination-Hub.html', 'overview'], dropped_shows: ['Procrastination-Hub.html', 'graveyard'], breaks_settings: ['Procrastination-Hub.html', 'settings'], breaks_backup: ['Procrastination-Hub.html', 'settings~settings-data'],
    habits: ['rituals-tracker.html', 'progress'], care: ['rituals-tracker.html', 'today'], care_week: ['rituals-tracker.html', 'week'], care_rituals: ['rituals-tracker.html', 'routines'], care_insights: ['rituals-tracker.html', 'stats'],
    money: ['Shopping-List.html', 'today'], shopping_list: ['Shopping-List.html', 'list'], money_goals: ['Shopping-List.html', 'goals'], money_insights: ['Shopping-List.html', 'insights'], privacy: ['privacy.html'], menu: ['*menu'],
  };
  for (const [name, id] of Object.entries({ study: 'today', timetable: 'schedule', tasks: 'todos', timer: 'timer', exams: 'exams', attendance: 'attendance', marks: 'marks', flashcards: 'srs', analytics: 'analytics', logs: 'logs', study_settings: 'settings', study_backup: 'settings~download' })) PAGES[name] = ['Study-Schedule-Pro.html', id];
  // A part that starts with ! is a demo, a thing of the Menu or one record. "*" is the page the person is on.
  Object.assign(PAGES, { home_demo: ['index.html', '!demo'], study_demo: ['Study-Schedule-Pro.html', '!demo~app'], breaks_demo: ['Procrastination-Hub.html', '!demo'], daily_demo: ['rituals-tracker.html', '!demo'], money_demo: ['Shopping-List.html', '!demo'],
    sample_data: ['index.html', '!sample'], notification_settings: ['*', '!notify'], your_apps: ['*', '!choose'], account_and_sync: ['*', '!sync'], lets_connect: ['*', '!connect'] });
  const STUDY_DEMOS = { today: 'today', timetable: 'schedule', tasks: 'todos', timer: 'timer', exams: 'exams', attendance: 'attendance', marks: 'marks', flashcards: 'srs', analytics: 'analytics', logs: 'logs', study_settings: 'settings' };
  for (const [name, id] of Object.entries(STUDY_DEMOS)) PAGES[name + '_demo'] = ['Study-Schedule-Pro.html', '!demo~' + id];
  const here = () => decodeURIComponent(location.pathname.split('/').pop() || 'index.html');
  const go = (part) => {
    const [a, b] = String(part || '').split('~');
    if (a === '!demo' && b) { if (!window.Study?.demos?.sections?.[b]) return false; window.Study.demos.open(b); return true; }
    if (a === '!deck') { if (!window.Study?.cards?.openDeck || !window.Study.open) return false; window.Study.open({ feature: 'srs' }); window.Study.cards.openDeck(b); return true; }
    if (a === '!ritual') return window.ritualsEdit ? (window.ritualsEdit(b), true) : false;
    if (a === '!habit') return window.ritualsGo ? (window.ritualsGo('progress', b), true) : false;
    if (a === '!expense') return window.editExpense ? (window.editExpense(b), true) : false;
    if (a === '!record') { const [kind, id] = b.split(':'); if (!window.Study?.open) return false; window.Study.open({ kind, id }); return true; }
    if (a[0] === '!') return !!window.RavelTop?.go?.(a.slice(1));
    if (a === 'detail') return window.navigateTo ? (window.navigateTo('detail', b), true) : false;
    if (window.Study?.open) { window.Study.open({ feature: a }); if (b) window.Study.setup?.focusTarget?.('f11-' + b); }
    else if (b && window.navigateToSub) window.navigateToSub(a, b);
    else if (window.navigateTo) window.navigateTo(a);
    else if (window.ritualsGo) window.ritualsGo(a);
    else return false;
    return true;
  };
  // The chat closes on 'ravel-agent-went', so the page it opened here is in view.
  const went = () => { window.dispatchEvent(new Event('ravel-agent-went')); };
  const openPage = (name) => openAt(...PAGES[name] || fail('There is no such page'));
  const openAt = (file, part) => {
    if (file === '*menu') { went(); setTimeout(() => window.RavelTop?.menu(), 60); return; }
    if (part?.[0] === '!' && (file === '*' || file === here())) { went(); setTimeout(() => go(part), 60); return; }
    if (file === 'Shopping-List.html' && part && part[0] !== '!') localStorage.setItem('budget_tab', part);
    if (file === here() && file !== 'Shopping-List.html') { if (part) go(part); went(); return; }
    if (part) sessionStorage.setItem(OPEN, JSON.stringify({ file, part, at: Date.now() }));
    setTimeout(() => { location.href = file; }, 500);
  };
  const NAMED = { dashboard: 'Home', care: 'Daily', menu: 'the menu', breaks: 'Breaks', money: 'Money', study: 'Study', breaks_settings: 'Breaks settings', study_settings: 'Study settings', home_demo: 'Ravel’s demo', sample_data: 'the sample data', your_apps: 'your apps', account_and_sync: 'sync', lets_connect: 'Let’s connect' };
  const pageName = (name) => NAMED[name] || (name.endsWith('_demo') ? 'the ' + pageName(name.slice(0, -5)).replace(' settings', ' Settings') + ' demo' : name.replace(/_/g, ' '));

  // ---------- Opening one title from the Breaks library ----------

  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const KIND = /\s+(manhwa|webtoon|manga|anime|tv show|show|series|drama|movie|film|light novel|novel|book|channel)$/i;
  // The one title these words name. A kind at the end, as in "Pick Me Up manhwa", is not part of the name.
  const titleOf = (words, id) => {
    const lib = read('phub_library', []), all = Array.isArray(lib) ? lib : [], kind = words.match(KIND)?.[1].toLowerCase(), own = id && all.find((x) => String(x.id) === String(id));
    if (own) return own;
    for (const w of [words, words.replace(KIND, ''), words.replace(/^(the|my)\s+/i, '').replace(KIND, '')]) {
      const q = norm(w); if (!q) continue;
      let hit = all.filter((x) => norm(x.title) === q);
      if (hit.length > 1 && kind) hit = hit.filter((x) => x.type === kind);
      if (!hit.length && q.length > 3) hit = all.filter((x) => norm(x.title).startsWith(q));
      if (hit.length) return hit.length === 1 ? hit[0] : null;
    }
    return null;
  };

  // ---------- Opening one exam, task or subject ----------

  const RECORDS = {
    exam: () => { const today = ymd(); return read('exams_v1', []).filter((x) => !x.archived).sort((a, b) => (a.date < today) - (b.date < today) || String(a.date).localeCompare(b.date)).map((x) => ({ kind: 'exam', id: x.id, names: [x.subject, x.name, x.subject + ' ' + x.name], title: String(x.name || '').startsWith(x.subject) ? x.name : [x.subject, x.name].filter(Boolean).join(' ') })); },
    task: () => (read('todosState_v4', {}).todos || []).filter((x) => !x.archived).sort((a, b) => !!a.completed - !!b.completed).map((x) => ({ kind: 'task', id: x.id, names: [x.task], title: x.task })),
    subject: () => read('study_subjects_v1', []).filter((x) => !x.archived).map((x) => ({ kind: 'subject', id: x.id, names: [x.code, x.name], title: x.code || x.name })),
  };
  Object.assign(RECORDS, {
    deck: () => RECORDS.subject().map((x) => ({ ...x, kind: 'deck', id: x.names[0] || x.title, title: x.title + ' cards' })),
    ritual: () => (read('rituals_v1', {}).routines || []).map((x) => ({ kind: 'ritual', id: x.id, names: [x.name], title: x.name })),
    habit: () => [{ kind: 'habit', id: 'habit', names: ['habit', 'my habit', 'zen'], title: 'your habit' }, { kind: 'habit', id: 'sleep', names: ['sleep', 'my sleep'], title: 'sleep' }],
    expense: () => (read('budget_v1', {}).expenses || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.ts || 0) - (a.ts || 0)).map((x) => ({ kind: 'expense', id: x.id, names: [x.note, x.note + ' ' + x.amt, x.amt + ' ' + x.note, x.amt], title: (x.note || 'the expense') + ' · ₹' + x.amt })),
  });
  const PLACE = { deck: ['Study-Schedule-Pro.html', '!deck~'], ritual: ['rituals-tracker.html', '!ritual~'], habit: ['rituals-tracker.html', '!habit~'], expense: ['Shopping-List.html', '!expense~'] };

  // One record these words name. Two different ones with the same name give nothing, except exams, where the next one is meant, and expenses, where the last one is.
  const recordOf = (words, kind) => {
    const q = norm(words); if (!q) return null;
    for (const k of kind === 'ritual' ? ['ritual', 'habit'] : kind ? [kind] : ['task', 'ritual', 'habit']) {
      const all = RECORDS[k]?.() || [], hit = all.filter((x) => x.names.some((n) => norm(n) === q));
      if (hit.length === 1 || (hit.length && /exam|expense/.test(k))) return hit[0];
    }
    return null;
  };

  const oneRecord = (a) => (a.id != null && (RECORDS[a.kind]?.() || []).find((x) => String(x.id) === String(a.id))) || recordOf(a.name || '', a.kind) || fail('No single ' + (a.kind || 'item') + ' matches "' + String(a.name || '').slice(0, 60) + '"');

  // ---------- Answers to drag ----------

  // "Can I skip", "can I buy" and "what do I need" are sums, so the device answers them with a slider and no AI.
  // A question about a certain day goes to the AI, which reads that day's classes.
  C.slideFor = async (said) => {
    const t = String(said).trim(), low = t.toLowerCase(); if (t.length > 120 || /\b(add|mark|set|log|remind|delete|change|plan)\b/.test(low)) return null;
    const pick = (all) => { const named = all.filter((s) => { const x = read('study_subjects_v1', []).find((y) => y.code === s.label); return [s.label, x?.name].some((n) => n && low.includes(String(n).toLowerCase())); }); return named.length ? named : all; };
    const other = (all) => /\b[a-z]{3}\s?\d{3}\b/.test(low) && !all.some((s) => low.replace(/\s/g, '').includes(s.label.toLowerCase()));
    if (/\b(skip|bunk|miss)\b/.test(low) && /\b(can|could|should|may|if|how many)\b/.test(low) && !/\b(today|tonight|tomorrow|kal|yesterday|(mon|tues|wednes|thurs|fri|satur|sun)day|week|\d{1,2}(st|nd|rd|th)|ritual|habit|episode|task|exam|payment)\b/.test(low)) { const all = C.skipSlides?.() || []; return all.length && !other(all) ? pick(all) : null; }
    const price = low.match(/(?:₹|rs\.?)\s*([\d,]+)|\b([\d,]{2,})\s*(?:₹|rs\b|rupees?)?/);
    if (price && /\b(can|could|should)\s+i\b.*\b(buy|afford|get|spend|order)\b/.test(low) && !/\b(marks?|grade|cgpa|tgpa|cards?)\b/.test(low)) { const s = C.priceSlide?.(+(price[1] || price[2]).replace(/,/g, '')); return s ? [s] : null; }
    if (/\b(need|required?|should i (get|score)|have to (get|score))\b/.test(low) && /\b(end ?-?term|ete|end ?sem|finals?|practical|to pass|pass)\b/.test(low) && !/\b(o|a\+?|b\+?|c|d) grade\b|\bgrade\b|\bfor (an? )?(o|a|b|c|d)\b\+?/.test(low)) { const all = await C.paperSlides?.() || []; return all.length && !other(all) ? pick(all) : null; }
    return null;
  };

  // ---------- Open buttons under an answer ----------

  // The page an answer is about, when it names nothing that can be opened by itself.
  const ABOUT = [['attendance', /\battendance\b|\bbunk|\bskip .*class/i], ['marks', /\b[tc]gpa\b|\bmarks\b|\bgrades?\b/i], ['flashcards', /\bflashcards?\b|\bcards? (are |is )?due\b/i], ['exams', /\bexams?\b|\bmid ?term|\bend ?term/i], ['timetable', /\btimetable\b|\bschedule\b|\b(class|lecture|lab)(es|s)? (at|from|today|tomorrow)\b/i],
    ['shopping_list', /\bshopping list\b|\bwishlist\b/i], ['money_goals', /\b(saving|money) goals?\b/i], ['money', /₹\s?\d/], ['tasks', /\btasks?\b/i], ['care', /\brituals?\b/i], ['habits', /\byour habit\b/i], ['watch_plan', /\bwatch plan\b/i], ['library', /\blibrary\b/i]];

  // Up to four things of the person that this answer names, in the order it names them. The longest name wins where two overlap.
  C.opensFor = (said, page = true) => {
    const line = String(said || ''), low = line.toLowerCase(), found = [], letter = /[\p{L}\p{N}]/u;
    const at = (name) => {
      const n = String(name || '').trim(), oneWord = !/\s/.test(n); if (n.length < 2) return -1;
      // A single word such as "Dark" or "read" is often just a word, so it has to look like a name.
      const hay = oneWord ? line : low, pin = oneWord ? n : n.toLowerCase();
      for (let i = hay.indexOf(pin); i >= 0; i = hay.indexOf(pin, i + 1)) {
        if (letter.test(hay[i - 1] || ' ') || letter.test(hay[i + pin.length] || ' ')) continue;
        if (oneWord && !/\p{Lu}|\d/u.test(n) && !/["“'‘]/.test(hay[i - 1] || '')) continue;
        return i;
      }
      return -1;
    };
    const add = (name, label, run, rank = 0) => { const i = at(name); if (i >= 0) found.push({ i, end: i + String(name).trim().length, rank, label, run }); };
    const open = (kind, x) => () => C.run('open_record', { kind, name: x.title, id: x.id }), rows = (get) => { try { return get() || []; } catch { return []; } };
    for (const x of rows(() => read('phub_library', []))) add(x.title, x.title, () => C.run('open_title', { title: x.title, id: x.id }));
    for (const kind of ['task', 'ritual']) for (const x of rows(RECORDS[kind])) add(x.names[0], x.title, open(kind, x), 1);
    const decks = /\b(flash)?cards?\b/i.test(line), exam = /\bexams?\b|\bmid|\bend ?term|\bCA\b/i.test(line);
    if (exam) for (const x of rows(RECORDS.exam)) add(x.names[0], x.title, open('exam', x), 2);
    for (const x of rows(RECORDS.subject)) for (const n of x.names) if (decks) add(n, x.title + ' cards', open('deck', { ...x, id: x.names[0] || x.title }), 3); else add(n, x.title, open('subject', x), 4);
    for (const x of rows(RECORDS.expense).slice(0, 200)) { const [note, , , sum] = x.names; if (new RegExp('₹\\s?' + sum + '(?!\\d)').test(line) && String(note || '').length > 2) { const i = low.indexOf(String(note).toLowerCase()); if (i >= 0) found.push({ i, end: i + note.length, rank: 5, label: x.title, run: open('expense', x) }); } }

    const kept = [];
    for (const x of found.sort((a, b) => (b.end - b.i) - (a.end - a.i) || a.rank - b.rank)) if (!kept.some((k) => x.i < k.end && k.i < x.end || k.label === x.label)) kept.push(x);
    if (kept.length) return kept.sort((a, b) => a.i - b.i).slice(0, 4).map(({ label, run }) => ({ label: 'Open ' + (label.length > 34 ? label.slice(0, 33).trimEnd() + '…' : label), full: 'Open ' + label, run }));
    const about = page && ABOUT.find(([name, words]) => words.test(line))?.[0], [file, part] = PAGES[about] || [];
    if (!about || file === here() && (file !== 'Study-Schedule-Pro.html' || document.body.dataset.activeSub === part)) return [];
    return [{ label: 'Open ' + pageName(about), full: 'Open ' + pageName(about), run: () => openPage(about) }];
  };

  // ---------- What changed lately ----------

  // Changes by hand happen outside the talk. A short list of them stays on this device for two days, so "why did this change" has a real answer.
  const RECENT = '__sync_recent_v1', rupees = (n) => (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n));
  const priced = (word) => (x) => word + ' ' + text(x.name || x.text || x.note || '', 40) + (x.amt != null || x.price != null ? ' ' + rupees(x.amt ?? x.price) : '');
  const KEPT = {
    todosState_v4: [[(v) => v.todos, (x) => 'task ' + text(x.task, 60), (x) => (x.archived ? 'archived' : x.completed ? 'done' : 'open') + (x.dueDate ? ', due ' + x.dueDate : '')]],
    exams_v1: [[(v) => v, (x) => 'exam ' + text(x.name, 40), (x) => x.date]],
    phub_library: [[(v) => v, (x) => 'title ' + text(x.title, 40), (x) => x.status === 'graveyard' ? 'dropped' : x.status]],
    rituals_v1: [[(v) => v.routines, (x) => 'ritual ' + text(x.name, 40), (x) => x.paused ? 'paused' : 'on']],
    shopping_list_v1: [[(v) => v, priced('list item'), (x) => x.done ? 'bought' : 'to buy']],
    budget_v1: [
      [(v) => v.expenses, priced('expense'), (x) => x.date], [(v) => v.usuals, (x) => priced(x.daily ? 'every-day usual' : 'usual')(x), () => ''], [(v) => v.subs, priced('subscription'), (x) => x.paused ? 'paused' : 'on'],
      [(v) => v.plans, priced('planned payment'), (x) => x.done ? 'paid' : 'due ' + x.date], [(v) => v.goals, (x) => 'goal ' + text(x.name, 40), (x) => rupees(x.saved || 0) + ' saved'], [(v) => v.incomes, priced('money in'), (x) => x.date], [(v) => v.owed, priced('money owed by'), (x) => x.paid ? 'paid back' : 'not paid back'],
    ],
  };
  const parse = (raw) => { try { return JSON.parse(raw); } catch { return null; } };

  // The parts that make up "can spend today". With money every day they add up exactly.
  C.moneySum = (b) => {
    const k = b && window.BudgetCore?.calc?.(b);
    if (!k?.plan) return null;
    const usuals = k.fixedPerDay * (k.perDay ? 0 : k.daysLeft - 1) + k.fixedPerDay - k.fixedSpentToday;
    return { canSpendToday: Math.floor(k.freeToday), left: Math.round(k.left), setAsideForUsuals: Math.round(usuals), keptForComingPayments: Math.round(k.perDay ? k.hold : k.billsAhead), rule: k.perDay
      ? 'canSpendToday = left - setAsideForUsuals - keptForComingPayments. A coming payment is first covered by the money of the days before it, after each of those days pays its every-day usuals. What those days cannot cover is kept now. So removing an every-day usual frees its price once for today and again for every day before that payment.'
      : 'left - setAsideForUsuals - keptForComingPayments is shared over the ' + k.daysLeft + ' days left. An every-day usual is set aside for each of those days.' };
  };
  const diff = (k, before, after) => {
    const out = [], was = parse(before), now = parse(after);
    for (const [list, name, state] of KEPT[k]) {
      const of = (v) => { const l = v && list(v); return new Map((Array.isArray(l) ? l : []).filter((x) => x && x.id != null).map((x) => [String(x.id), x])); }, a = of(was), b = of(now);
      for (const [id, x] of a) if (!b.has(id)) out.push('removed ' + name(x));
      for (const [id, x] of b) { const o = a.get(id); if (!o) out.push('added ' + name(x)); else if (name(o) !== name(x) || state(o) !== state(x)) out.push('changed ' + name(o) + (state(o) ? ' (' + state(o) + ')' : '') + ' to ' + name(x) + (state(x) ? ' (' + state(x) + ')' : '')); }
    }
    if (k === 'budget_v1' && JSON.stringify([was?.months, was?.savePct]) !== JSON.stringify([now?.months, now?.savePct])) out.push('changed the money plan of the month');
    return out;
  };
  const waiting = new Map(); let soon = 0;
  const flush = () => {
    clearTimeout(soon); soon = 0;
    if (!waiting.size) return;
    const kept = (parse(localStorage.getItem(RECENT)) || []).filter((x) => Date.now() - x.at < 1728e5);
    for (const [k, before] of waiting) {
      const after = localStorage.getItem(k), lines = diff(k, before, after);
      if (!lines.length) continue;
      const row = { at: Date.now(), did: lines.length > 6 ? [...lines.slice(0, 6), 'and ' + (lines.length - 6) + ' more'] : lines };
      if (k === 'budget_v1') { const a = C.moneySum(parse(before)), b = C.moneySum(parse(after)); if (a && b) { delete a.rule; delete b.rule; row.moneyBefore = a; row.moneyAfter = b; } }
      kept.push(row);
    }
    waiting.clear();
    try { localStorage.setItem(RECENT, JSON.stringify(kept.slice(-15))); } catch {}
  };
  window.__ravelWrote = (k, before) => { if (!KEPT[k]) return; if (!waiting.has(k)) waiting.set(k, before); clearTimeout(soon); soon = setTimeout(flush, 500); };
  addEventListener('pagehide', flush);
  C.recent = () => { flush(); return (parse(localStorage.getItem(RECENT)) || []).filter((x) => Date.now() - x.at < 1728e5).slice(-8).map(({ at, ...x }) => ({ when: new Date(at).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' }), ...x })); };

  // A question about a reason is answered from the numbers, or not at all.
  C.asksWhy = (said) => /\b(why|how come|how (did|does|is|just|can)|what (happened|changed)|suddenly|negative|minus|jump(ed)?|went (up|down)|kyu|kyun|kaise)\b/i.test(said);

  // Every saved thing this message names, from the full lists. The lists the AI gets are cut short.
  C.named = (said) => {
    const have = new Set(String(said).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []), out = [];
    const see = (kind, list, name, state) => { for (const x of Array.isArray(list) ? list : []) { const parts = String(name(x) || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; if (parts.length && parts.join('').length > 2 && parts.every((p) => have.has(p))) out.push({ kind, id: x.id, name: name(x), now: state(x) }); } };
    const get = (key, blank, part) => { try { const v = read(key, blank); return part ? v[part] : v; } catch { return []; } };
    see('task', get('todosState_v4', {}, 'todos'), (x) => x.task, (x) => x.archived ? 'in the archive' : x.completed ? 'done' : 'open' + (x.dueDate ? ', due ' + x.dueDate : ''));
    see('exam', get('exams_v1', []), (x) => x.name, (x) => x.subject + ' on ' + x.date);
    see('title', get('phub_library', []), (x) => x.title, (x) => x.status === 'graveyard' ? 'dropped' : x.status);
    see('ritual', get('rituals_v1', {}, 'routines'), (x) => x.name, (x) => x.paused ? 'paused' : 'on');
    see('shopping item', get('shopping_list_v1', []), (x) => x.text, (x) => x.done ? 'bought' : 'to buy');
    see('expense', (get('budget_v1', {}, 'expenses') || []).slice(-400).reverse(), (x) => x.note, (x) => '₹' + x.amt + ' on ' + x.date);
    return out.slice(0, 14);
  };

  // The demo these words ask for, such as "demo for money app" or "marks demo".
  const DEMO = /^(?:(?:hey|ok|okay|please|pls|can you|could you|just|now|i want to|let me)\s+)*(?:open(?:\s+up)?|show|start|play|see|watch|run|give|go to|take me to)(?:\s+me)?\s+(.*\b(?:demo|tour|tutorial)\b.*)$/i;
  const demoOf = (app, said) => {
    const m = String(said).trim().replace(/[.!?]+$/, '').match(DEMO); if (!m) return null;
    const w = m[1].toLowerCase().replace(/\b(demo|tour|tutorial|for|of|in|on|the|a|my|app|apps|page|tab|section|this|here|please|pls|now)\b/g, ' ').trim().replace(/\s+/g, ' ');
    const own = { study: 'study', breaks: 'breaks', care: 'daily', habits: 'daily', money: 'money' }[app] || 'home', of = { '': own, ravel: 'home', whole: 'home', break: 'breaks', care: 'daily', habits: 'daily', rituals: 'daily', shopping: 'money', budget: 'money', classes: 'timetable', schedule: 'timetable', todos: 'tasks', task: 'tasks', exam: 'exams', cards: 'flashcards', progress: 'analytics', settings: 'study_settings', focus: 'timer' }[w] || w.replace(/ /g, '_');
    return Object.hasOwn(PAGES, of + '_demo') ? of + '_demo' : null;
  };

  // Plain requests to open something need no AI. Anything it is not sure of returns nothing and goes to the AI.
  const PLAIN = /^(?:(?:hey|ok|okay|please|pls|can you|could you|just|now)\s+)*(?:open(?:\s+up)?|go to|take me to)\s+(.+?)(?:\s+(?:please|pls|now))?$/i;
  const INSIDE = /[\s,]+(?:(?:it'?s|its|which is|that is)\s+)*(?:in|from|of)\s+(?:the\s+|my\s+)?(library|breaks?|study|daily|money|this app|the app|app|here)(?:\s+app)?$/i;
  const ALSO = { home: 'dashboard', daily: 'care', rituals: 'care_rituals', classes: 'timetable', schedule: 'timetable', todos: 'tasks', cards: 'flashcards', progress: 'analytics', break: 'breaks', notifications: 'notification_settings', notification: 'notification_settings', reminders: 'notification_settings', apps: 'your_apps', 'your apps': 'your_apps', sync: 'account_and_sync', account: 'account_and_sync', connect: 'lets_connect', "let's connect": 'lets_connect', 'let’s connect': 'lets_connect', 'lets connect': 'lets_connect' };
  C.openFast = (app, said) => {
    // "Close the timer" stops it here, with no page opened.
    const clock = String(said).trim().match(/^(?:(?:please|pls|can you|now|ok|okay|hey)\s+)*(close|stop|end|finish|pause|resume|continue|unpause)\s+(?:(?:the|my|this)\s+)?(?:study\s+|focus\s+)?(?:timer|session)(?:\s+(?:please|pls|now))?[.!]*$/i);
    if (clock) {
      const live = read('study_live_session_v1', null);
      if (!live || live.state === 'ended') return { reply: 'No timer is running.', calls: [] };
      return { reply: '', calls: [{ name: 'control_timer', args: { do: /pause$/i.test(clock[1]) && !/^un/i.test(clock[1]) ? 'pause' : /resume|continue|unpause/i.test(clock[1]) ? 'resume' : 'finish' } }] };
    }
    const demo = demoOf(app, said);
    if (demo) return { reply: 'Opening ' + pageName(demo), calls: [{ name: 'open_page', args: { page: demo } }] };
    let words = String(said).trim().replace(/[.!?]+$/, '').match(PLAIN)?.[1], place = '';
    if (!words || /\b(and|then)\b.*\b(add|mark|start|set|change|delete)\b/i.test(words)) return null;
    for (let m; (m = words.match(INSIDE));) { place ||= m[1].toLowerCase(); words = words.slice(0, m.index); }
    const set = words.match(/^(?:the\s+|my\s+)?(?:(study|breaks?|daily|money|home|app|ravel)(?:'?s)?\s+)?settings?$/i);
    if (set) {
      const of = (set[1] || (/app|here/.test(place) ? '' : place) || app || '').toLowerCase(), page = of === 'study' ? 'study_settings' : /^break|library/.test(of) ? 'breaks_settings' : 'menu';
      return { reply: 'Opening ' + pageName(page), calls: [{ name: 'open_page', args: { page } }] };
    }
    const w = words.toLowerCase().replace(/^(the|my)\s+/, '').replace(/\s+(page|tab|app)$/, ''), page = ALSO[w] || w.replace(/\s+/g, '_');
    if (!/library|break/.test(place) && Object.hasOwn(PAGES, page)) return { reply: 'Opening ' + pageName(page), calls: [{ name: 'open_page', args: { page } }] };
    const kind = w.match(/\b(exam|task|subject|deck|flashcards|cards|habit|ritual|routine|expense|spending)$/)?.[1], what = { flashcards: 'deck', cards: 'deck', habit: 'ritual', routine: 'ritual', spending: 'expense' }[kind] || kind, one = kind && recordOf(w.slice(0, -kind.length), what);
    if (one) return { reply: 'Opening ' + one.title, calls: [{ name: 'open_record', args: { kind: one.kind, name: one.title, id: one.id } }] };
    const x = /study|daily|money/.test(place) ? null : titleOf(words), t = !x && !/library|break|money/.test(place) && recordOf(words);
    if (t) return { reply: 'Opening ' + t.title, calls: [{ name: 'open_record', args: { kind: t.kind, name: t.title, id: t.id } }] };
    return x ? { reply: 'Opening ' + x.title, calls: [{ name: 'open_title', args: { title: x.title, id: x.id } }] } : null;
  };

  const arrive = (tries = 0) => {
    let x = null;
    try { x = JSON.parse(sessionStorage.getItem(OPEN) || 'null'); } catch { /* Nothing to open. */ }
    if (!x || x.file !== here()) return;
    if (Date.now() - x.at > 60000 || go(x.part) || tries > 40) return sessionStorage.removeItem(OPEN);
    setTimeout(() => arrive(tries + 1), 250);
  };
  if (window.name !== 'ravel-agent-study') arrive();

  // ---------- Settings ----------

  // [store, key, kind, words]. A list is the allowed values, and two numbers are the lowest and highest.
  const ON = 'on or off', SET = {
    theme: ['study', 'themeMode', ['dark', 'light', 'auto'], 'Study theme'], accent: ['study', 'accentColor', ['blue', 'azure', 'purple', 'orange', 'pink'], 'Study colour, blue is Mint'], text_size: ['study', 'fontSize', ['small', 'medium', 'large'], 'Study text size'],
    less_motion: ['study', 'reducedMotion', ON, 'Less motion'], high_contrast: ['study', 'highContrastMode', ON, 'High contrast'], timer_sound: ['study', 'timerSound', ['beep', 'chime', 'bell', 'none'], 'Timer sound'],
    week_start: ['study', 'weekStart', ['monday', 'sunday', 'saturday'], 'First day of the week'], empty_slots: ['study', 'defaultBuffer', ['', 'study', 'break', 'hobby'], 'What an empty slot becomes'], hide_finished_blocks: ['study', 'autoHideCompleted', ON, 'Hide finished blocks'],
    block_start_alerts: ['study', 'notifyBlockStart', ON, 'Alert when a block starts'], minutes_before_block: ['study', 'reminderBefore', [0, 30], 'Minutes before a block'], break_alerts: ['study', 'notifyBreaks', ON, 'Alert when a break starts'], class_warnings: ['study', 'breakReminders', ON, 'Class warnings'], break_nudges: ['study', 'adaptiveReminders', ON, 'Break nudges'], daily_review_reminder: ['study', 'autoDailyReview', ON, 'Daily review reminder'],
    alerts_per_block: ['study', 'blockAlerts', ['one', 'all'], 'Alerts for each block'], notification_sounds: ['study', 'notifySounds', ON, 'Notification sounds'], show_time_left: ['study', 'showTimeRemaining', ON, 'Show time left'],
    plan_from: ['study', 'planning.start', 'time', 'Study suggestions start'], plan_until: ['study', 'planning.end', 'time', 'Study suggestions end'], most_minutes_a_day: ['study', 'planning.capMin', [0, 960], 'Most planned minutes a day'], smallest_gap: ['study', 'planning.minGapMin', [10, 240], 'Smallest gap used'],
    streak_minutes: ['study', 'streakMinMinutes', [1, 960], 'Minutes that keep the streak'], new_cards_a_day: ['study', 'cards.newPerDay', [0, 500], 'New cards a day'], card_minutes_a_day: ['study', 'cards.dailyMin', [0, 600], 'Card minutes a day'],
    breaks_spacing: ['phub_settings', 'uiDensity', ['comfortable', 'compact'], 'Breaks spacing'], new_show_status: ['phub_settings', 'defaultNewContentStatus', ['watching', 'next-up', 'upcoming', 'on-hold'], 'Status of a new show'],
    study_before_break: ['gate', 'study', [0.5, 12], 'Study hours before a break'], break_minutes: ['gate', 'brk', [5, 240], 'Break minutes'], free_minutes: ['gate', 'free', [0, 240], 'Free minutes a day'], habit_break_rewards: ['zen_rules_v1', 'enabled', ON, 'Break rewards and penalties from habits'], daily_break_hours: ['phub_budget', 'dailyHours', [1, 24], 'Daily hours for Breaks'], sleep_goal: ['zen_sleep_data', 'limit', [4, 12], 'Sleep hours'],
  };
  for (const [k, w] of Object.entries({ digest: 'morning', attendance: 'attendance', exams: 'exam', zenStreak: 'habit', gate: 'break', classes: 'class', timers: 'timer', rituals: 'Daily', windows: 'day part', budget: 'money' })) SET[w.toLowerCase().replace(' ', '_') + '_messages'] = ['push_prefs_v1', k, ON, w[0].toUpperCase() + w.slice(1) + ' messages'];
  const known = (name) => Object.hasOwn(SET, name) ? SET[name] : fail('There is no setting called ' + text(name, 30));
  const minutes = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const valueOf = (x) => {
    const [, , kind, words] = known(x.setting), v = String(x.value ?? '').trim().toLowerCase();
    if (kind === ON) return /^(on|true|yes)$/.test(v) ? true : /^(off|false|no)$/.test(v) ? false : fail(words + ' is on or off');
    if (kind === 'time') return isTime(v) ? v : fail(words + ' needs a time such as 18:00');
    if (typeof kind[0] === 'number') return v !== '' && +v >= kind[0] && +v <= kind[1] ? +v : fail(words + ' goes from ' + kind[0] + ' to ' + kind[1]);
    return kind.includes(v) ? v : fail(words + ' can be ' + kind.filter(Boolean).join(', '));
  };
  const shown = (x) => { const v = valueOf(x); return known(x.setting)[3] + ': ' + (v === true ? 'on' : v === false ? 'off' : SET[x.setting][2] === 'time' ? x.value : v === '' ? 'ask me' : v); };
  const inStudy = (x) => known(x.setting)[0] === 'study';
  const list = (inside) => Object.entries(SET).filter(([, s]) => (s[0] === 'study') === inside).map(([k, s]) => k + ' (' + s[3] + ', ' + (s[2] === ON ? ON : s[2] === 'time' ? 'HH:MM' : typeof s[2][0] === 'number' ? s[2].join(' to ') : s[2].filter(Boolean).join('/')) + ')').join('; ');
  const changes = (inside) => ({ type: 'array', items: { type: 'object', properties: { setting: { ...pick(Object.keys(SET).filter((k) => (SET[k][0] === 'study') === inside), 'Setting name') }, value: str('New value') }, required: ['setting', 'value'] } });
  const rows = (a, inside) => { const l = Array.isArray(a.changes) ? a.changes : []; if (!l.length) fail('No setting was named'); for (const x of l) if (inStudy(x) !== inside) fail('That setting belongs to another action'); return l; };

  // Easier break rules wait for tomorrow, as they do on the Breaks page.
  const gate = (key, v) => {
    const Z = window.ZenRules, raw = read('phub_gate_v1', {}), now = Z ? Z.gate() : { study: raw.study ?? 2.5, brk: raw.brk ?? 60, free: raw.free ?? 60, next: raw.next || {} }, d = new Date();
    const next = { ...now.next }, out = { set: raw.set || ymd(), study: now.study, brk: now.brk, free: now.free };
    const easier = key === 'study' ? v < now.study : v > now[key], waits = easier && out.set !== ymd();
    delete next[key]; delete next.from;
    if (waits) next[key] = v; else out[key] = v;
    d.setDate(d.getDate() + 1);
    write('phub_gate_v1', { ...out, ...(Object.keys(next).length && { next: { ...next, from: ymd(d) } }) });
    return waits;
  };

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], APPS = { study: 'study', breaks: 'proc', habits: 'zen', care: 'rituals', money: 'shopping' };
  const PARTS = { dawn: [360, 480], morning: [480, 720], afternoon: [720, 1020], evening: [1020, 1260], night: [1260, 1440] };
  const hours = (n) => n + (n === 1 ? ' hour' : ' hours');
  const range = (v, lo, hi, words) => v === undefined || (v >= lo && v <= hi) ? v : fail(words + ' goes from ' + lo + ' to ' + hi);
  const must = (r) => r?.ok === false ? fail(r.problem || 'Study could not save this') : r;
  const subjectRow = (x) => {
    const was = x.action === 'add' ? null : subjectOf(x.code) || (x.action === 'restore' && read('study_subjects_v1', []).find((s) => s.code?.toLowerCase() === String(x.code).toLowerCase())) || fail('No subject called ' + text(x.code, 24));
    if (!was && !text(x.code, 24)) fail('A new subject needs a code');
    if (!was && subjects().some((s) => s.code.toLowerCase() === text(x.code, 24).toLowerCase())) fail(text(x.code, 24) + ' is already there');
    if (x.action === 'rename' && (!text(x.to, 24) || subjects().some((s) => s !== was && s.code.toLowerCase() === text(x.to, 24).toLowerCase()))) fail(x.to ? text(x.to, 24) + ' is already there' : 'Say the new code');
    const into = x.action === 'merge' ? subjectOf(x.to) || fail('No subject called ' + text(x.to, 24)) : null;
    if (into && into.id === was.id) fail('Choose two different subjects');
    range(x.credits, 0, 30, 'Credits'); range(x.weeklyHours, 0, 60, 'Weekly hours');
    const f = { ...(x.name && { name: text(x.name, 80) }), ...(x.credits !== undefined && { credits: x.credits }), ...(x.weeklyHours !== undefined && { weeklyHours: x.weeklyHours }), ...(x.type && { type: x.type }) };
    return { was, f, into, line: (was ? was.code : text(x.code, 24)) + (x.action === 'rename' ? ' becomes ' + text(x.to, 24) : into ? ' merged into ' + into.code : x.action === 'remove' ? ' removed, records kept' : x.action === 'archive' ? ' archived' : x.action === 'restore' ? ' restored' : [x.name, x.credits !== undefined && x.credits + ' credits', x.weeklyHours !== undefined && hours(x.weeklyHours) + ' a week'].filter(Boolean).map((t) => ', ' + t).join('')) };
  };
  const PART_IDS = Object.entries(APPS).flatMap(([k, id]) => (window.hubParts?.list[id] || []).map((x) => k + '.' + x[0]));
  const partOf = (x) => { const [k, id] = String(x).split('.'), app = k === 'habits' ? 'rituals' : APPS[k], p = (window.hubParts?.list[app] || []).find((y) => y[0] === id) || fail('No part called ' + text(x, 40)); return { app, id, name: p[1] + ' in ' + k[0].toUpperCase() + k.slice(1) }; };
  const partsLine = (a) => [a.hide?.length && 'Hide ' + a.hide.map((x) => partOf(x).name).join(', '), a.show?.length && 'Show ' + a.show.map((x) => partOf(x).name).join(', ')].filter(Boolean).join('. ') || fail('No part was named');
  const term = () => { const t = read('study_term_v1', {}); return (t.terms || []).find((x) => x.id === t.current) || null; };

  C.addView('app', () => {
    const s = read('settings_v4', {}), t = term();
    return {
      page: Object.keys(PAGES).find((k) => PAGES[k][0] === here()), hiddenApps: (read('hub_apps_v1', {}).hidden || []).map((x) => Object.keys(APPS).find((k) => APPS[k] === x)),
      hiddenParts: window.hubParts && Object.entries(APPS).flatMap(([k, id]) => window.hubParts.hidden(id).map((x) => k + '.' + x)),
      weeklyStudyHours: s.weeklyGoal, dailyStudyHours: s.dailyGoalByDay, restDays: (s.restDays || []).map((d) => DAYS[d]), breakRules: window.ZenRules?.gate(),
      term: t && { name: t.name, start: t.start, end: t.end, holidays: (t.holidays || []).filter((h) => (h.end || h.start) >= ymd()).slice(0, 12).map((h) => ({ id: h.id, name: h.name, start: h.start, end: h.end, kind: h.kind })) },
      dayParts: Object.fromEntries(Object.entries(PARTS).map(([k, p]) => { const x = read('rituals_v1', {}).parts?.[k] || { from: p[0], to: p[1] }; return [k, x.from + ' to ' + x.to + ' minutes']; })),
    };
  });

  // ---------- Looking back ----------

  // Weeks run back from today, so week 1 is the last seven days.
  const agoOf = (day) => Math.round((new Date(ymd() + 'T12:00') - new Date(day + 'T12:00')) / 864e5);
  const DAYPART = [[6, 'after midnight'], [12, 'morning'], [17, 'afternoon'], [21, 'evening'], [24, 'night']];
  const hoursOf = (min) => (Math.round(min / 6) / 10) + 'h';
  const shares = (o, say) => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => k + ' ' + say(v)).join(', ');
  const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

  function lookBack(weeks) {
    const n = Math.min(8, Math.max(2, Math.round(weeks || 4))), out = ['Weeks are listed newest first. Week 1 is the last 7 days.'];
    const weekOf = (day) => { const d = agoOf(day); return d < 0 || d >= n * 7 ? -1 : Math.floor(d / 7); }, blank = () => Array(n).fill(0);

    const study = blank(), subject = {}, part = {}, weekday = {};
    for (const r of read('study_sessions_v1', []).filter((x) => !x.removed)) {
      const d = new Date(r.start), w = weekOf(ymd(d)), min = (r.durationSec || 0) / 60;
      if (w < 0) continue;
      study[w] += min; (subject[r.subject] ||= blank())[w] += min; bump(part, DAYPART.find((x) => d.getHours() < x[0])[1], min); bump(weekday, DAYS[d.getDay()], min);
    }
    out.push(study.some(Boolean) ? 'Study by week: ' + study.map(hoursOf).join(', ') + '. By subject and week: ' + Object.entries(subject).map(([k, v]) => k + ' ' + v.map(hoursOf).join('/')).join('; ') + '. By time of day: ' + shares(part, hoursOf) + '. By weekday: ' + shares(weekday, hoursOf) : 'Study: no sessions logged in these weeks');

    const tasks = (read('todosState_v4', {}).todos || []).filter((t) => !t.archived), done = blank(), left = tasks.filter((t) => !t.completed && !t.notDone);
    for (const t of tasks) if (t.completed && t.completedAt) { const w = weekOf(ymd(new Date(t.completedAt))); if (w >= 0) done[w]++; }
    const late = left.filter((t) => t.dueDate && t.dueDate < ymd()), stuck = left.filter((t) => +t.putOff >= 2).sort((a, b) => b.putOff - a.putOff).slice(0, 4), byCourse = {};
    for (const t of late) bump(byCourse, t.subject || 'Other');
    out.push('Tasks finished by week: ' + done.join(', ') + '. Open ' + left.length + ', overdue ' + late.length + (late.length ? ' (' + shares(byCourse, String) + ')' : '') + (stuck.length ? '. Put off again and again: ' + stuck.map((t) => text(t.task, 50) + ' ' + t.putOff + ' times').join(', ') : ''));

    const missed = {}, missedOn = {};
    for (const c of read('attendanceState_v1', {}).courses || []) for (const h of c.history || []) {
      const day = h.type === 'absent' && (h.day || ymd(new Date(h.date)));
      if (isDay(day) && weekOf(day) >= 0) { bump(missed, String(c.name).split(':')[0]); bump(missedOn, DAYS[new Date(day + 'T12:00').getDay()]); }
    }
    if (Object.keys(missed).length) out.push('Classes missed: ' + shares(missed, String) + '. By weekday: ' + shares(missedOn, String));

    const care = read('rituals_v1', {}), kept = blank(), due = blank(), each = {};
    for (const [day, log] of Object.entries(care.log || {})) {
      const w = weekOf(day);
      if (w < 0) continue;
      for (const [k, e] of Object.entries(log)) if (e.s === 'done' || e.s === 'miss') { const r = (care.routines || []).find((x) => k.startsWith(x.id + '|')); due[w]++; if (e.s === 'done') kept[w]++; if (r) { const x = each[r.name] ||= [0, 0]; x[1]++; if (e.s === 'done') x[0]++; } }
    }
    if (due.some(Boolean)) out.push('Daily rituals, kept of those marked, by week: ' + kept.map((k, i) => k + '/' + due[i]).join(', ') + '. Kept least: ' + Object.entries(each).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]).slice(0, 3).map(([k, v]) => text(k, 40) + ' ' + v.join('/')).join(', ') + '. Unmarked ones are not counted');

    for (const [key, name] of [['zen_garden_data', 'Your habit'], ['zen_sleep_data', 'Sleep goal']]) {
      const z = read(key, {}), yes = blank(), no = blank(), slips = {};
      for (const d in z.days || {}) if (z.days[d] && weekOf(d) >= 0) yes[weekOf(d)]++;
      for (const d in z.skipped || {}) if (z.skipped[d] && weekOf(d) >= 0) { no[weekOf(d)]++; bump(slips, DAYS[new Date(d + 'T12:00').getDay()]); }
      if ([...yes, ...no].some(Boolean)) out.push(name + ', days kept by week: ' + yes.join(', ') + '. Slips by week: ' + no.join(', ') + (Object.keys(slips).length ? '. Slips by weekday: ' + shares(slips, String) : ''));
    }

    const money = read('budget_v1', {}), now = ymd(), ym = now.slice(0, 7), before = new Date(+now.slice(0, 4), +now.slice(5, 7) - 2, 1), last = ymd(before).slice(0, 7), a = {}, b = {}, spent = blank();
    for (const e of money.expenses || []) {
      if (e.date.slice(0, 7) === ym && e.date <= now) bump(a, e.cat, +e.amt || 0);
      if (e.date.slice(0, 7) === last && e.date.slice(8) <= now.slice(8)) bump(b, e.cat, +e.amt || 0);
      if (weekOf(e.date) >= 0) spent[weekOf(e.date)] += +e.amt || 0;
    }
    if (Object.keys(a).length || Object.keys(b).length) out.push('Money spent by week: ' + spent.map((x) => '₹' + Math.round(x)).join(', ') + '. This month so far: ' + (shares(a, (x) => '₹' + Math.round(x)) || 'nothing') + '. Same days last month: ' + (shares(b, (x) => '₹' + Math.round(x)) || 'nothing'));

    const seen = blank();
    for (const e of read('phub_log', [])) { const day = String(e.timestamp).slice(0, 10); if (isDay(day) && weekOf(day) >= 0 && /^(Watched ep|Read ch|Timed)/.test(e.text || '')) seen[weekOf(day)]++; }
    if (seen.some(Boolean)) out.push('Breaks, watching or reading entries by week: ' + seen.join(', '));
    return out.join('\n');
  }

  // The state of the app on this device, for "it is not working".
  function checkApp() {
    const P = window.TrackersPush, Y = window.TrackersSync?.status?.(), out = ['Internet: ' + (navigator.onLine ? 'on' : 'off')];
    const ago = (t) => t ? Math.max(0, Math.round((Date.now() - t) / 6e4)) + ' minutes ago' : 'not since this page opened';
    if (Y) out.push('Sync: ' + (Y.userId ? 'signed in, ' : 'not signed in, ') + Y.status + ', ' + Y.pending + ' changes waiting, last sent ' + ago(+new Date(Y.lastPushAt || 0)) + ', last received ' + ago(+new Date(Y.lastPullAt || 0)));
    if (P) {
      const p = P.prefs();
      out.push('Notifications on this device: ' + (p.enabled ? 'on' : 'off') + ', browser permission ' + P.permission() + (P.isIOS() ? P.isStandalone() ? ', opened from the Home Screen' : ', iPhone or iPad in a browser tab, where they cannot arrive until Ravel is added to the Home Screen' : '')
        + (p.quietFrom && p.quietTo ? ', quiet from ' + p.quietFrom + ' to ' + p.quietTo : ''));
    }
    let used = 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); used += k.length + localStorage.getItem(k).length; }
    out.push('Saved on this device: ' + Math.round(used / 1024) + ' KB of about 5000');
    const hidden = (read('hub_apps_v1', {}).hidden || []).map((x) => Object.keys(APPS).find((k) => APPS[k] === x)).filter(Boolean);
    if (hidden.length) out.push('Hidden apps: ' + hidden.join(', '));
    return out.join('\n');
  }

  C.add({
    look_back: {
      about: 'Look at the past weeks across every app: study by week, subject, time and weekday, tasks finished and put off, classes missed, rituals, habits, spending against last month. Use it before you explain why something is going wrong, compare weeks or suggest what to improve.', answer: true,
      args: { weeks: num('Weeks back, 2 to 8, 4 if left out') }, run: (a) => lookBack(a.weeks),
    },
    check_app: {
      about: 'Check sync, notifications, internet, storage and hidden apps on this device. Use it when something in the app is missing, late or not working.', answer: true, args: {}, run: checkApp,
    },
    how_it_works: {
      about: 'Look up how a part of Ravel works, before you explain it or say that something cannot be done. Topics: ' + Object.keys(GUIDE).join(', '), answer: true, need: ['topics'],
      args: { topics: { type: 'array', items: { type: 'string', enum: Object.keys(GUIDE) } } },
      run: (a) => (a.topics || []).slice(0, 4).map((t) => GUIDE[t] ? t + ': ' + GUIDE[t] + (BEST[t] ? ' To use it best: ' + BEST[t] : '') : '').filter(Boolean).join('\n') || fail('No such topic'),
    },
    open_page: {
      about: 'Open a page for the person. appOpenNow says which app they are in. Settings with no app named means that app: study_settings in study, breaks_settings in breaks, and menu everywhere else. Use it when they ask to go somewhere, and for things only they may do: sign in or out, delete all data, restore or import a backup, allow notifications. A page that ends in _demo plays the demo of that app or Study page. Use it when they ask for a demo or to be shown how an app works.', go: true, need: ['page'],
      args: { page: pick(Object.keys(PAGES), 'Page') }, check: (a) => PAGES[a.page] ? 'Opening ' + pageName(a.page) : fail('There is no such page'), run(a) { openPage(a.page); return 'Opening ' + pageName(a.page); },
    },
    open_record: {
      about: 'Open one exam, task, subject, flashcard deck, daily ritual, habit or expense. It changes nothing.', go: true, need: ['kind'],
      args: { kind: pick(Object.keys(RECORDS), 'What it is'), name: { type: 'string', description: 'Its name, or the subject code for an exam or a deck' }, id: { type: 'string', description: 'Its id, when the app data shows one' } }, check: (a) => 'Opening ' + oneRecord(a).title,
      run(a) { const x = oneRecord(a); const at = PLACE[x.kind]; if (at) openAt(at[0], at[1] + x.id); else openAt('Study-Schedule-Pro.html', '!record~' + x.kind + ':' + x.id); return 'Opening ' + x.title; },
    },
    open_title: {
      about: 'Open the page of one title in their Breaks library, such as a show, film, manga or book. Use it when they say open and then a title. It changes nothing, so never use change_show or watched for this.', go: true, need: ['title'],
      args: { title: { type: 'string', description: 'The title' }, id: { type: 'string', description: 'Its id, when the library here shows one' } }, check: (a) => 'Opening ' + (titleOf(a.title || '', a.id) || fail('No single title in the library matches "' + String(a.title || '').slice(0, 60) + '"')).title,
      run(a) { const x = titleOf(a.title || '', a.id) || fail('No single title in the library matches that'); openAt('Procrastination-Hub.html', 'detail~' + x.id); return 'Opening ' + x.title; },
    },
    change_study_settings: {
      about: 'Change settings of Study. ' + list(true), study: true, need: ['changes'], args: { changes: changes(true) },
      check: (a) => rows(a, true).map(shown).join(', '), run(a) { for (const x of rows(a, true)) window.Study.setup.change(SET[x.setting][1], valueOf(x)); },
    },
    change_app_settings: {
      about: 'Change settings outside Study. ' + list(false), need: ['changes'], args: { changes: changes(false) },
      run(a) {
        return rows(a, false).map((x) => {
          const [store, key] = SET[x.setting], v = valueOf(x);
          if (store === 'gate') return shown(x) + (gate(key, v) ? ', from tomorrow' : '');
          write(store, { ...(store === 'zen_sleep_data' ? { days: {}, skipped: {}, journal: {}, startDate: ymd() } : {}), ...read(store, {}), [key]: v });
          return shown(x);
        }).join(', ');
      },
    },
    show_apps: {
      about: 'Choose which apps show in Ravel. A hidden app keeps its data. Habits and care are one app, Daily.', args: { hide: { type: 'array', items: pick(Object.keys(APPS), 'App') }, show: { type: 'array', items: pick(Object.keys(APPS), 'App') } },
      run(a) {
        const { ask, ...was } = read('hub_apps_v1', {}), ids = (l) => (l || []).map((x) => APPS[x] || fail('No app called ' + x)), daily = (l) => l.some((x) => x === 'zen' || x === 'rituals') ? [...l, 'rituals', 'zen'] : l, show = daily(ids(a.show)), hidden = [...new Set([...(was.hidden || []), ...daily(ids(a.hide))])].filter((x) => !show.includes(x));
        // Habits and care are both Daily, so they count as one app.
        if (Object.values(APPS).every((x) => hidden.includes(x))) fail('One app has to stay');
        write('hub_apps_v1', { ...was, v: 1, hidden });
        return [a.hide?.length && 'Hide ' + a.hide.join(', '), a.show?.length && 'Show ' + a.show.join(', ')].filter(Boolean).join('. ') || fail('No app was named');
      },
    },
    show_parts: {
      about: 'Hide or show one part inside an app: a section, a tab or a card. Use show_apps for a whole app. A hidden part keeps its data.', study: true,
      args: { hide: { type: 'array', items: pick(PART_IDS, 'Part') }, show: { type: 'array', items: pick(PART_IDS, 'Part') } },
      check: (a) => partsLine(a),
      run(a) {
        for (const [list, hide] of [[a.show, false], [a.hide, true]]) for (const x of list || []) { const p = partOf(x); if (!window.hubParts.set(p.app, p.id, hide)) fail(p.name + ' has to stay, because it is the last one there'); }
        return partsLine(a);
      },
    },
    set_day_parts: {
      about: 'Change what early morning (dawn), morning, afternoon, evening and night mean, for all apps.', need: ['parts'],
      args: { parts: { type: 'array', items: { type: 'object', properties: { part: pick(Object.keys(PARTS), 'Part'), from: str('24-hour HH:MM'), to: str('24-hour HH:MM') }, required: ['part', 'from', 'to'] } } },
      run(a) {
        const c = read('rituals_v1', { routines: [], log: {} }), parts = { ...c.parts };
        for (const x of a.parts || []) { if (!PARTS[x.part] || !isTime(x.from) || !isTime(x.to) || x.from === x.to) fail('Each part needs a start and an end'); parts[x.part] = { from: minutes(x.from), to: minutes(x.to) }; }
        if (!a.parts?.length) fail('No part of the day was named');
        write('rituals_v1', { ...c, parts });
        return a.parts.map((x) => x.part + ' ' + x.from + ' to ' + x.to).join(', ');
      },
    },
    change_subjects: {
      about: 'Add, change, rename, merge, archive, restore or remove subjects of Study.', study: true,
      ask: (a) => (a.subjects || []).filter((x) => /merge|remove/.test(x.action)).map((x) => (x.action === 'merge' ? 'Merge ' + x.code + ' into ' + x.to : 'Remove ' + x.code)).join(' and ').replace(/.+/, '$&?'), need: ['subjects'],
      args: { subjects: { type: 'array', items: { type: 'object', properties: { action: pick(['add', 'change', 'archive', 'restore', 'rename', 'merge', 'remove'], 'What to do. rename needs to. merge moves every record into the subject named in to. remove keeps the records'), to: str('New code, or the subject to merge into'), code: str('Subject code, such as CSE205'), name: str('Full name'), credits: num('0 to 30'), weeklyHours: num('Study hours a week'), type: pick(['theory', 'theory_practical', 'practical'], 'Kind of course') }, required: ['action', 'code'] } } },
      check: (a) => (a.subjects || []).map((x) => subjectRow(x).line).join('. ') || fail('No subject was named'),
      run(a) { for (const x of a.subjects) { const { was, f, into } = subjectRow(x), S = window.Study.subjects; must(x.action === 'rename' ? S.rename(was.id, text(x.to, 24)) : into ? S.move(was.id, into.id) : x.action === 'remove' ? S.remove(was.id) : !was ? S.add({ code: text(x.code, 24), name: text(x.code, 24), ...f }) : /archive|restore/.test(x.action) ? S.archive(was.id, x.action === 'archive') : S.update(was.id, f)); } },
    },
    set_study_goals: {
      about: 'Change the weekly study target, the goal of single weekdays or the rest days.', study: true,
      args: { weeklyHours: num('1 to 100'), days: { type: 'array', items: { type: 'object', properties: { weekday: { type: 'integer', description: '0 is Sunday' }, hours: num('0.5 to 16') }, required: ['weekday', 'hours'] } }, restDays: { type: 'array', items: { type: 'integer' }, description: 'All rest days, 0 is Sunday' } },
      check(a) {
        range(a.weeklyHours, 1, 100, 'The weekly target'); for (const d of a.days || []) { if (!DAYS[d.weekday]) fail('Weekdays go from 0 to 6'); range(d.hours, 0.5, 16, 'A daily goal'); } for (const d of a.restDays || []) if (!DAYS[d]) fail('Weekdays go from 0 to 6');
        return [a.weeklyHours && hours(a.weeklyHours) + ' a week', ...(a.days || []).map((d) => DAYS[d.weekday] + ' ' + hours(d.hours)), a.restDays && 'Rest: ' + (a.restDays.map((d) => DAYS[d]).join(', ') || 'none')].filter(Boolean).join(', ') || fail('No goal was given');
      },
      run(a) { window.Study.setup.plan({ week: a.weeklyHours, days: Object.fromEntries((a.days || []).map((d) => [d.weekday, d.hours])), rest: a.restDays }); },
    },
    set_term: {
      about: 'Set the dates of the term, and its holidays and exam weeks.', study: true,
      args: { name: str('Term name'), start: str('YYYY-MM-DD'), end: str('YYYY-MM-DD'), holidays: { type: 'array', items: { type: 'object', properties: { name: str('Name'), start: str('YYYY-MM-DD'), end: str('YYYY-MM-DD'), kind: pick(['holiday', 'exam'], 'Kind') }, required: ['name', 'start'] } } },
      check(a) {
        const t = term(), dates = a.start || a.end || a.name;
        for (const d of [a.start, a.end]) checkDay(d);
        if (dates && !t && !(a.start && a.end)) fail('A new term needs its first and last day');
        if (dates && (a.end || t?.end) <= (a.start || t?.start)) fail('The term has to end after it starts');
        if (!dates && !t) fail('Set the first and last day of the term before its holidays');
        for (const h of a.holidays || []) if (!isDay(h.start) || (h.end && (!isDay(h.end) || h.end < h.start))) fail('A holiday needs its dates in order');
        return [dates && (a.name || t?.name || 'Term') + ', ' + (a.start || t?.start) + ' to ' + (a.end || t?.end), ...(a.holidays || []).map((h) => h.name + ' ' + h.start + (h.end && h.end !== h.start ? ' to ' + h.end : ''))].filter(Boolean).join('. ') || fail('No date was given');
      },
      run(a) {
        const T = window.Study.planner.term, t = T.current();
        if (a.start || a.end || a.name) must(T.save({ ...(t && { id: t.id }), name: a.name || t?.name || 'Term', start: a.start || t?.start, end: a.end || t?.end }));
        for (const h of a.holidays || []) must(T.setHoliday(null, { name: text(h.name, 60), start: h.start, end: h.end || h.start, kind: h.kind || 'holiday' }));
      },
    },
    control_timer: {
      about: 'Pause, resume, skip a step of, finish or lengthen the timer that runs now, or take a break. Close, stop or end the timer means finish. Never open a page for this.', study: true, need: ['do'], args: { do: pick(['pause', 'resume', 'skip', 'finish', 'break', 'length'], 'What to do'), minutes: num('For a break or a new length') },
      check(a) {
        const l = read('study_live_session_v1', null), on = l && l.state !== 'ended';
        if (!on && a.do !== 'break') fail('No timer is running'); range(a.minutes, 1, a.do === 'break' ? 60 : 600, 'Minutes'); if (a.do === 'length' && !a.minutes) fail('Say how many minutes');
        return { pause: 'Pause the timer', resume: 'Resume the timer', skip: 'Skip this step', finish: 'Finish and save the session', break: (a.minutes || 5) + ' minute break', length: 'Timer length ' + a.minutes + ' min' }[a.do] || fail('The timer cannot do that');
      },
      run(a) { const T = window.Study.session, r = a.do === 'break' ? T.takeBreak(a.minutes || 5) : a.do === 'length' ? T.setLength(a.minutes) : a.do === 'finish' ? T.finish() : T[a.do](); if (typeof r === 'string') fail(r); if (r === false || r?.ok === false) fail('The timer did not change'); },
    },
  });
})();
