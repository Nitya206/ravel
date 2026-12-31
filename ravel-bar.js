/* Ravel's shared top bar: window.RavelTop.mount(). It loads after hub-nav.js. */
(function () {
  'use strict';

  const TABS = [
    { id: 'hub', label: 'Home', files: ['index.html'], color: '#e2e8f0', apps: [] },
    { id: 'study', label: 'Study', files: ['Study-Schedule-Pro.html'], color: '#45d09e', apps: ['study'] },
    { id: 'daily', label: 'Daily', files: ['rituals-tracker.html', 'zen-garden-tracker.html'], color: '#fc947e', apps: ['rituals', 'zen'], glyph: 'rituals' },
    { id: 'proc', label: 'Breaks', files: ['Procrastination-Hub.html'], color: '#35c6ef', apps: ['proc'] },
    { id: 'shopping', label: 'Money', files: ['Shopping-List.html'], color: '#fabb41', apps: ['shopping'] },
  ];

  /* The old per-page buttons. They stay in the page, since the Menu presses them. */

  const OLD = [
    '.hn-injected', '.hn-bn-sep', '.tsync-navdot', '.tsync-chip', '.tpush-navbell', '.tpush-bell', '.tpush-hubbell',
    '.hubnav-btn', '.icon-chip[onclick*="hubNav"]', '[data-hub="switch"]', '[data-hub="search"]',
    'button[data-tsync]', 'button[data-tpush-baked]', 'button[data-util="sync"]', 'button[data-util="push"]',
    'header .tsync-hubdot', 'header .hn-choose', 'header .date-pill[style*="cursor"]',
  ];

  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const HOME = '<path d="M4 11.5 12 4.5l8 7M6.5 10v9.5h11V10"/>';
  const SEARCH = '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>';
  const MENU = '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>';

  // A practice copy has no address. Its frame's name says which page it is.

  const copy = () => { try { return JSON.parse(window.name.replace(/^(hub|tidy)-demo:/, '')).file; } catch { return ''; } };
  const file = (window.HUB_DEMO && window.HUB_DEMO.file) || (/^(hub|tidy)-demo:/.test(window.name) && copy()) || (location.protocol === 'about:' && /Study/.test(document.title) ? 'Study-Schedule-Pro.html' : '') || decodeURIComponent(location.pathname.split('/').pop() || '') || 'index.html';
  const here = (TABS.find((t) => t.files.some((f) => f.toLowerCase() === file.toLowerCase())) || TABS[0]).id;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* A page without the fade, such as Privacy, ends it early. That is no fault. */

  for (const name of ['pageswap', 'pagereveal']) {
    addEventListener(name, (e) => {
      const t = e.viewTransition;
      if (t) [t.ready, t.finished, t.updateCallbackDone].forEach((x) => x && x.catch(() => {}));
    });
  }

  const CSS = `
    *{box-sizing:border-box;margin:0;padding:0}
    .rt{display:flex;align-items:center;justify-content:space-between;gap:4px;height:calc(52px + env(safe-area-inset-top,0px));
      padding:env(safe-area-inset-top,0px) max(6px,env(safe-area-inset-right,0px)) 0 max(6px,env(safe-area-inset-left,0px));
      background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:var(--fg);
      font:500 14px/1 system-ui,-apple-system,"Segoe UI",sans-serif;--bg:#0c0f13;--fg:#eef1f5;--dim:#a3acba;--line:rgba(255,255,255,.08)}
    .rt.light{--bg:#f7f7f4;--fg:#161a20;--dim:#4c5563;--line:rgba(0,0,0,.1)}
    a,button{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:6px;min-width:44px;height:44px;border-radius:22px;cursor:pointer;color:var(--dim);-webkit-tap-highlight-color:transparent}
    a:hover,button:hover{color:var(--fg)}
    a:focus-visible,button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
    svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
    .mark i{width:26px;height:26px;border-radius:9px;background:#0c0f13 center/contain no-repeat;flex:none}
    /* The running timer, in the colour of the app it belongs to. */

    .start{display:flex;align-items:center;gap:6px;flex:none}
    @media (min-width:768px){.start{width:44px}}
    .mark+.clock{flex:none;gap:5px;min-width:0;height:30px;padding:0 11px;color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent);font:600 14px/1 system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;position:relative}
    .clock::after{content:'';position:absolute;inset:-7px -2px}
    .clock:hover{color:var(--c);background:color-mix(in srgb,var(--c) 26%,transparent)}
    .clock svg{width:12px;height:12px;stroke-width:3}
    .clock:not(.paused) svg{display:none}
    .clock.paused{background:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 40%,transparent)}
    .rt.light .clock{color:color-mix(in srgb,var(--c) 45%,#000)}
    .pull{position:absolute;left:50%;top:100%;z-index:-1;display:grid;place-items:center;width:40px;height:40px;margin:-44px 0 0 -20px;border-radius:50%;background:#20252e;color:var(--tab,#45d09e);box-shadow:0 6px 20px rgba(0,0,0,.4);opacity:0;pointer-events:none}
    .pull.back{transition:transform .25s ease-out,opacity .25s ease-out}
    .pull svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;transform:rotate(-90deg)}
    .pull.busy svg{animation:pull 0.9s linear infinite}
    @keyframes pull{to{transform:rotate(270deg)}}
    @media (prefers-reduced-motion:reduce){.pull.busy svg{animation-duration:2.4s}.pull.back{transition:none}}
    .say{position:absolute;left:50%;top:100%;transform:translate(-50%,10px);padding:12px 18px;border-radius:16px;background:#20252e;color:#eef1f5;box-shadow:0 12px 34px rgba(0,0,0,.45);font:500 14px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap}
    nav{display:flex;align-items:center}
    nav svg{display:none}
    nav a{position:relative;padding:0 8px}
    [aria-current=page]{color:var(--fg);font-weight:600}
    nav [aria-current=page]::after{content:'';position:absolute;left:50%;bottom:5px;width:16px;height:3px;margin-left:-8px;border-radius:2px;background:var(--c)}
    .rt.light [data-tab=hub][aria-current=page]{--c:#4c5563}
    .mark .name{display:none}
    @media (max-width:819px){.end .name{display:none}}
    .end{display:flex}
    [hidden]{display:none!important}

    /* The menu: a sheet from the bottom on a phone, a panel under its button on a wider screen. */

    .menu{box-sizing:border-box;max-width:none;flex-direction:column;gap:12px;width:min(440px,calc(100vw - 20px));max-height:calc(100dvh - 40px);overflow:auto;overscroll-behavior:contain;
      margin:auto auto calc(10px + env(safe-area-inset-bottom,0px));padding:20px 14px 14px;border:1px solid var(--rv-line);border-radius:30px;color:var(--rv-ink);
      background:radial-gradient(90% 200px at 50% 0,color-mix(in srgb,var(--rv) 13%,transparent),transparent) #15181d}
    .menu[open]{display:flex}
    .menu::backdrop{background:rgba(5,6,8,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
    .menu header{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 0 0 8px}
    .menu h2{flex:1;font:500 30px/1.1 var(--rv-serif);letter-spacing:-.025em;outline:none}
    .menu .round{flex:none;width:44px;color:var(--rv-ink-2)}
    .menu header .round:first-child{margin-left:-8px}
    .group{border-radius:22px;background:var(--rv-panel);overflow:hidden}
    .menu .row{width:100%;height:auto;min-height:60px;justify-content:flex-start;gap:14px;padding:8px 16px 8px 12px;border-radius:0;color:var(--rv-ink);text-align:left}
    .menu .row+.row{border-top:1px solid var(--rv-line)}
    .menu .row:hover{background:var(--rv-panel);color:var(--rv-ink)}
    .menu .row:focus-visible{outline-offset:-3px;border-radius:20px}
    .menu .row i{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:12px;color:var(--rv);background:color-mix(in srgb,var(--rv) 15%,transparent)}
    .menu .row b{flex:1;min-width:0;padding-left:2px;font:500 16px/1.3 var(--rv-sans)}
    .menu .row small{font:400 14px/1.3 var(--rv-sans);color:var(--rv-ink-2)}
    .menu .row>svg{width:16px;height:16px;color:var(--rv-ink-3)}
    .menu u{position:relative;flex:none;width:46px;height:28px;border-radius:99px;background:color-mix(in srgb,var(--rv-ink) 20%,transparent)}
    .menu u::after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff}
    .menu [aria-pressed=true] u{background:var(--rv)}
    .menu [aria-pressed=true] u::after{transform:translateX(18px);background:#0c0f13}
    .menu em{color:var(--rv)}
    .menu [aria-pressed=false] em{visibility:hidden}
    .menu footer{display:flex;flex-wrap:wrap;justify-content:center;gap:0 4px}
    .menu .quiet{padding:0 12px;font:500 14px var(--rv-sans);color:var(--rv-ink-2)}
    .menu p{padding:0 12px 6px;font:400 14px/1.4 var(--rv-sans);color:var(--rv-ink-2)}
    .scenes{display:grid;gap:12px}
    .dots{display:flex;gap:6px;padding:0 4px}
    .menu .dots button{flex:1 1 auto;width:auto;padding:0 10px;height:44px;white-space:nowrap;border-radius:99px;background:var(--rv-panel);color:var(--rv-ink-2);font:500 15px var(--rv-sans)}
    .menu .dots button[aria-pressed=true]{background:color-mix(in srgb,var(--rv-ink) 16%,transparent);color:var(--rv-ink)}
    .scene{grid-area:2/1;display:flex;flex-direction:column;gap:10px;padding:0 4px;visibility:hidden}
    .scene.on{visibility:visible}
    .scene q{align-self:flex-end;padding:10px 16px;border-radius:20px 20px 6px 20px;background:var(--rv-ink);color:#12151a;font:500 16px/1.3 var(--rv-sans);quotes:none}
    .menu.light .scene q{color:#fff}
    .scene .pic{display:flex;align-items:center;gap:12px;padding:8px 16px 8px 8px}
    .pic svg{width:58px;height:auto;fill:#fff;stroke:#8a93a3;stroke-width:3;stroke-linecap:round}.pic rect{stroke:none}.pic .h{stroke:#2f3743;stroke-width:4}
    .got{flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:10px;padding:14px 14px 12px;border-radius:20px 20px 20px 6px;background:var(--rv-panel)}
    .menu .got p{padding:0;font-size:15px;color:var(--rv-ink)}
    .got ul{display:grid;gap:8px;margin:0;padding:0;list-style:none}
    .got b{display:block;font:600 16px/1.25 var(--rv-sans)}.got small{font:400 14px/1.3 var(--rv-sans);color:var(--rv-ink-2)}
    .exams li{display:flex;align-items:center;gap:14px}
    .menu .exams em{display:grid;place-items:center;flex:none;width:50px;height:52px;border-radius:14px;background:color-mix(in srgb,#45d09e 20%,transparent);color:var(--rv-ink);font:500 24px/1 var(--rv-serif)}.exams em small{font-size:12px;line-height:1.2}
    .many li{display:flex;align-items:center;gap:12px}.many i{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:12px;background:var(--k);color:#0c0f13}.many svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
    .plan li{display:flex;gap:12px;min-height:calc(var(--m)*1.05px)}.plan time{flex:none;width:36px;padding-top:7px;font:500 14px/1.3 var(--rv-sans);color:var(--rv-ink-2)}
    .plan div{flex:1;padding:6px 12px;border-radius:12px;background:color-mix(in srgb,#45d09e 20%,transparent);border-left:3px solid #45d09e}
    .plan .b{min-height:32px}.plan .b div{padding-block:5px;background:color-mix(in srgb,#35c6ef 16%,transparent);border-color:#35c6ef}
    .got .week{grid-template-columns:repeat(7,1fr);height:176px}.week li{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:176px}
    .week i{width:100%;height:calc(var(--h)*.8);border-radius:7px;background:#45d09e;transform-origin:bottom}.week .low i{background:#fc947e}
    @keyframes come{from{opacity:0;transform:translateY(8px)}}@keyframes rise{from{transform:scaleY(0)}}
    .scene.on :is(.many,.exams,.plan) li{animation:come .35s calc(.35s + var(--n)*.28s) ease-out both}.scene.on .week i{animation:rise .45s calc(.3s + var(--n)*.07s) ease-out both}
    @media (min-width:700px){.menu:has(.scenes){width:min(600px,calc(100vw - 72px))}}
    @media (min-width:1100px){.menu:has(.scenes){width:min(1180px,calc(100vw - 72px))}.dots{display:none!important}.scenes{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.scene{grid-area:auto;visibility:visible;justify-content:space-between}.got{flex:none;min-height:276px}.ways{width:420px}}
    @media (prefers-reduced-motion:reduce){.scene.on li,.scene.on .week i{animation:none!important}}
    .menu .free{padding-bottom:0;font-size:16px;color:var(--rv-ink)}
    .menu .how{margin:0 0 -4px 12px;font:500 15px/1.3 var(--rv-sans);color:var(--rv-ink-2)}
    .ways{display:flex;gap:10px}
    .menu .wa.in{background:#0a66c2;color:#fff}
    .menu .wa{flex:1;height:auto;min-height:52px;display:grid;place-items:center;border-radius:18px;background:#25d366;color:#06210f;font:600 16px var(--rv-sans);text-decoration:none}
    .menu .wa:focus-visible{outline:2px solid var(--rv-ink);outline-offset:2px}
    .menu.light{--rv-ink:#1a2029;--rv-ink-2:#4c5563;--rv-ink-3:#6b7482;--rv-line:rgba(0,0,0,.09);--rv-panel:rgba(0,0,0,.04);background-color:#fbfbf9}
    .menu.light .row i{color:color-mix(in srgb,var(--rv) 55%,#000)}
    .menu.light [aria-pressed=true] u{background:color-mix(in srgb,var(--rv) 70%,#000)}
    .menu.light [aria-pressed=true] u::after{background:#fff}
    @media (min-width:700px){
      .menu{width:min(860px,calc(100vw - 72px));margin:calc(64px + env(safe-area-inset-top,0px)) auto auto;padding:30px 30px 18px;gap:20px;border-radius:36px;max-height:calc(100dvh - 88px)}
      .menu h2{font-size:42px}
      .menu header{padding-left:4px}
      .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px;align-items:start}
      .long{grid-template-columns:minmax(0,1fr);gap:18px}
      .long .group{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
      .long .row{min-height:56px;border:0!important;border-bottom:1px solid var(--rv-line)!important}
      .long .row:nth-child(even){border-left:1px solid var(--rv-line)!important}
      .long .row:nth-last-child(2):nth-child(odd),.long .row:last-child{border-bottom:0!important}
      .menu h3{margin:0 0 12px 4px;font:500 15px/1.3 var(--rv-sans);color:var(--rv-ink-2)}
      .group{border-radius:26px}
      .menu .row{min-height:66px;gap:16px;padding:10px 20px 10px 16px}
      .menu .row b{font-size:17px}.menu .row small{font-size:15px}
      .menu .row i{width:40px;height:40px;border-radius:14px}
      .menu footer{justify-content:flex-start;align-items:center;margin-left:-8px}
      .menu .quiet{font-size:15px}
      .menu footer span{margin-left:auto;padding-right:8px;font:400 14px var(--rv-sans);color:var(--rv-ink-3)}
    }
    @media (min-width:1100px){.menu{width:980px}.two{gap:28px}}
    @media (prefers-reduced-motion:no-preference){
      .menu[open]{animation:rise .24s cubic-bezier(.2,.8,.3,1)}
      .menu u,.menu u::after{transition:background-color .16s,transform .16s}
      @keyframes rise{from{opacity:0;transform:translateY(16px)}}
    }

    /* On a phone the mark is the Home tab. */

    @media (max-width:599px){[data-tab=hub]{display:none}nav{flex:1;justify-content:space-evenly}}
    @media (max-width:599px){.timed{gap:0}.timed .mark{min-width:36px;width:36px}.timed .start{gap:0}.timed .mark+.clock{padding:0 6px;font-size:13px}.timed nav a{padding:0 3px}.timed .end button{min-width:0;width:40px}.timed .clock.paused svg{display:none}}
    @media (max-width:379px){.timed .mark{min-width:30px;width:30px}.timed .mark+.clock{padding:0 4px;font-size:12px}.timed nav a{min-width:40px;font-size:13px;padding:0}.timed .end button{width:34px}}
    @media (max-width:379px){.rt{gap:0;padding-left:2px;padding-right:2px}nav a{padding:0 5px}}
    @media (max-width:349px){nav a{padding:0 3px;font-size:13px}.end button{width:38px;min-width:0}}
    @media (min-width:600px){.rt{padding-left:max(28px,env(safe-area-inset-left,0px));padding-right:max(20px,env(safe-area-inset-right,0px))}
      nav{gap:10px}nav a{padding:0 14px}}
    @media (min-width:600px) and (max-width:679px){.timed nav{gap:2px}}
    @media (min-width:1100px){.rt{padding-left:max(56px,calc((100vw - 1320px) / 2 + 56px));padding-right:max(48px,calc((100vw - 1320px) / 2 + 48px))}}
    @media (prefers-reduced-motion:no-preference){a,button{transition:background-color .15s,color .15s}}
  `;

  let host = null, root = null, bar = null, menu = null, seen = null;

  const appsState = () => {
    try {
      const v = JSON.parse(localStorage.getItem('hub_apps_v1'));
      return Array.isArray(v && v.hidden) ? v.hidden : [];
    } catch (_) { return []; }
  };

  function drawTabs() {
    const off = appsState(), key = off.join();
    if (key === seen) return;
    seen = key;
    const glyphs = window.hubGlyphs || {};
    root.querySelector('nav').innerHTML = TABS.map((t) => {
      const on = t.id === here;
      if (t.apps.length && !on && t.apps.every((a) => off.includes(a))) return '';
      const open = t.apps.findIndex((a) => !off.includes(a));
      const to = t.files[Math.max(0, open)];
      return `<a data-tab="${t.id}" href="${to}" style="--c:${t.color}" aria-label="${t.label}"${on ? ' aria-current="page"' : ''}>${icon(t.id === 'hub' ? HOME : glyphs[t.glyph || t.id] || '<circle cx="12" cy="12" r="7"/>')}<span class="name">${t.label}</span></a>`;
    }).join('');
  }

  /* The running timer of any app. Its own app gives the exact clock, the others count along. */

  function drawClock() {
    const chip = root.querySelector('.clock'), x = window.hubTimers && window.hubTimers()[0], tab = x && TABS.find((t) => t.id === (x.id === 'proc' ? 'proc' : 'study'));
    bar.classList.toggle('timed', !!x);
    chip.hidden = !x;
    if (!x) return;
    const s = x.sec, two = (n) => String(n).padStart(2, '0'), time = x.state === 'ended' ? 'Done' : (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
    const look = x.id + x.state;
    if (chip.dataset.look !== look) {
      chip.dataset.look = look;
      chip.className = 'clock ' + x.state;
      chip.style.setProperty('--c', tab.color);
      chip.innerHTML = icon('<path d="M8 5v14M16 5v14"/>') + '<span></span>';
      chip.setAttribute('href', tab.files[0]);
    }
    chip.querySelector('span').textContent = time;
    chip.setAttribute('aria-label', tab.label + ' timer, ' + (x.state === 'ended' ? 'done' : (x.state === 'paused' ? 'paused at ' : '') + time));
  }
  let quietAt = 0;
  function say(text) {
    let el = root.querySelector('.say');
    if (!el) { el = document.createElement('div'); el.className = 'say'; el.setAttribute('role', 'status'); bar.append(el); }
    el.textContent = text;
    clearTimeout(quietAt); quietAt = setTimeout(() => el.remove(), 4000);
  }

  /* hub-nav.js holds the mark as a page style, so the bar reads it from a probe. */

  function drawMark() {
    const probe = document.createElement('span');
    probe.className = 'hn-glyph hn-mark';
    probe.style.display = 'none';
    document.body.appendChild(probe);
    const own = getComputedStyle(probe).backgroundImage, img = own && own !== 'none' ? own : window.HUB_DEMO && window.HUB_DEMO.mark;
    probe.remove();
    if (img && img !== 'none') root.querySelector('.mark i').style.backgroundImage = img;
  }

  /* A title placed against the top of the document moves down by the bar's height. */

  function clear() {
    document.querySelectorAll('.app-brand').forEach((el) => {
      el.style.marginTop = getComputedStyle(el).position === 'absolute' ? 'var(--rt-h)' : '';
    });
  }

  const theme = () => {
    const light = document.body.classList.contains('light-theme');
    bar.classList.toggle('light', light);
    menu.classList.toggle('light', light);
  };

  const warmed = new Set();
  function warm(href) {
    if (!/^https?:$/.test(location.protocol) || warmed.has(href)) return;
    warmed.add(href);
    if (window.parent !== window && /^hub-app/.test(window.name)) return window.parent.postMessage({ hub: 'warm', href }, '*');
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href;
    document.head.appendChild(link);
  }

  const press = (sel) => { const el = document.querySelector(sel); if (el) el.click(); return !!el; };

  /* ── The menu: one sheet for home and every app ── */

  const APP = { hub: ['hub', 'Ravel'], study: ['study', 'Study'], rituals: ['rituals', 'Daily'], daily: ['rituals', 'Daily'], proc: ['proc', 'Breaks'], breaks: ['proc', 'Breaks'], shopping: ['shopping', 'Money'], money: ['shopping', 'Money'] }[here] || ['hub', 'Ravel'];
  const DRAW = {
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10.3 20a2 2 0 0 0 3.4 0"/>',
    apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    chat: '<path d="M12 4c4.700 0 8.500 3.100 8.500 7s-3.800 7-8.500 7c-1 0-2-.1-2.900-.4L4.500 20l1.200-3.800C4.300 14.900 3.500 13 3.500 11c0-3.900 3.800-7 8.500-7z"/>',
    sync: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10.6a4 4 0 0 1-.5 7.9z"/>',
    parts: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
    links: '<path d="M10 13.5a4 4 0 0 0 6 .4l2.6-2.6a4 4 0 0 0-5.7-5.7L11.5 7M14 10.5a4 4 0 0 0-6-.4l-2.6 2.6a4 4 0 0 0 5.7 5.7L12.5 17"/>',
    cards: '<rect x="4" y="5" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="5" rx="2"/>',
    light: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    next: '<path d="m9.5 6 6 6-6 6"/>', back: '<path d="m14.5 6-6 6 6 6"/>', close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  };
  const LOOKS = { dark: 'Dark', light: 'Light', auto: 'Same as this device' };
  const kit = () => window.hubMenuKit || {};
  // Each part of Study has its own short demo.

  const partDemo = () => { const s = here === 'study' && window.Study?.demos?.sections, at = document.body.dataset.activeSub; return s && at && s[at] && s[at].name !== APP[1] ? [at, s[at].name] : null; };
  const demos = () => here === 'study' ? window.Study && window.Study.demos && window.Study.demos.open : window.hubDemos && window.hubDemos.name && window.hubDemos.open;
  const bigCards = () => { try { return !!JSON.parse(localStorage.getItem('hub_home_v1')).full; } catch (_) { return false; } };
  const partList = () => (window.hubParts && window.hubParts.list[APP[0]]) || [];

  function syncWord() {
    if (document.documentElement.classList.contains('hub-out')) return 'Sign in';
    const dot = document.querySelector('.tsync-hubdot');
    return dot ? { online: 'On', connecting: 'Connecting', offline: 'Offline', error: 'Needs a look' }[dot.dataset.s] || 'Off' : '';
  }

  const row = (id, draw, name, end = '') => `<button type="button" class="row" data-do="${id}"><i>${icon(DRAW[draw])}</i><b>${name}</b>${end ? `<small>${end}</small>` : ''}${icon(DRAW.next)}</button>`;
  const flip = (id, draw, name, on) => `<button type="button" class="row" data-do="${id}" aria-pressed="${on}">${draw ? `<i>${icon(DRAW[draw])}</i>` : ''}<b>${name}</b><u></u></button>`;
  const quiet = (id, name) => `<button type="button" class="quiet" data-do="${id}">${name}</button>`;

  // The version of the page that is really running, read from its own script addresses.
  const build = () => [...document.scripts].map((s) => (s.src.match(/[?&]v=(20\d{6}[a-z])$/) || [])[1]).filter(Boolean).sort().pop() || '';
  const spoken = (v) => 'Version ' + +v.slice(6, 8) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][v.slice(4, 6) - 1] + ' ' + v.slice(0, 4) + ' · ' + (v.charCodeAt(8) - 96);

  // Asks the site for its newest version, and loads it when this page is behind.
  let wantsNew = false;

  // A new version is stored whole before it is announced. This page then moves to it by itself, at a quiet moment.
  // An app kept behind the one on screen moves at once. Typing, an open window, an AI draft and a running break timer all hold it.

  const QUIET = 6000, LOOK = 600000, hadWorker = !!navigator.serviceWorker?.controller;
  let newer = false, touchedAt = 0, lookedAt = Date.now();
  const behind = () => { try { if (window.frameElement?.inert) return true; } catch { /* Opened alone. */ } return document.hidden; };
  const inView = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const canMove = () => {
    let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    const field = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)), chats = [...document.querySelectorAll('#ravel-agent,.ravel-bar')].map((x) => x.shadowRoot).filter(Boolean);
    if (window.__mediaTimerRunning || field && (a.value || a.textContent) || chats.some((c) => c.querySelector('.draft,.wait'))) return false;
    if (behind()) return true;
    return !field && Date.now() - touchedAt > QUIET && !menu?.open && !chats.some((c) => c.querySelector('.box:not([hidden])')) && ![...document.querySelectorAll('dialog[open],[aria-modal=true]')].some(inView);
  };
  const move = () => { if (newer && (wantsNew || canMove())) { newer = false; location.reload(); } };
  const look = () => { if (behind() || Date.now() - lookedAt < LOOK) return; lookedAt = Date.now(); navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); };
  for (const type of ['pointerdown', 'keydown', 'touchstart']) addEventListener(type, () => { touchedAt = Date.now(); }, { capture: true, passive: true });
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'sw-updated' && (hadWorker || wantsNew)) { newer = true; move(); setInterval(move, 1500); } });
  // An iPhone keeps the app asleep for days, so coming back to it looks for a newer one.
  document.addEventListener('visibilitychange', () => { move(); look(); }); setInterval(look, 60000);
  async function checkVersion() {
    const b = menu.querySelector('[data-do=version]'), say = (t) => { if (b.isConnected) b.textContent = t; };
    b.setAttribute('aria-live', 'polite'); say('Checking…');
    try {
      const res = await fetch('sw.js', { cache: 'no-store', signal: AbortSignal.timeout(12000) }), v = res.ok && (await res.text()).match(/VERSION = 'hub-(\d{4})-(\d\d)-(\d\d)([a-z])'/);
      if (!v) throw 0;
      if (v.slice(1).join('') <= build()) return say(spoken(build()) + ', the newest');
      say('New version found, getting it…');
      const reg = await navigator.serviceWorker?.getRegistration();
      wantsNew = true; await reg?.update();
      const w = reg?.installing || reg?.waiting;
      if (!w) return location.reload();
      w.addEventListener('statechange', () => { if (w.state === 'redundant') { wantsNew = false; say('Could not get all of it. Try again later'); } });
    } catch { wantsNew = false; say(spoken(build()) + '. Could not check now'); }
  }

  // Pull down from the top of a page to refresh it. This gets changes from the person's other devices and looks for a newer Ravel.

  const FAR = 72;
  let refreshing = false;
  async function refresh() {
    const sync = window.TrackersSync, was = sync?.status?.();
    if (!navigator.onLine) return 'You are offline';
    const [, fresh] = await Promise.all([
      sync?.forceSync?.().catch(() => {}),
      navigator.serviceWorker?.getRegistration().then(async (r) => { await r?.update(); return r?.installing || r?.waiting; }).catch(() => null),
      new Promise((r) => setTimeout(r, 500)),
    ]);
    if (fresh) { wantsNew = true; return 'New version found, getting it'; }
    if (!was?.userId) return 'Up to date';
    return sync.status().lastPullAt === was.lastPullAt ? 'Could not reach your other devices' : 'Up to date';
  }
  function pulling() {
    const ball = document.createElement('div'), arc = () => ball.querySelector('circle');
    ball.className = 'pull'; ball.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" pathLength="100" stroke-dasharray="0 100"/></svg>';
    root.append(ball);
    let from = null, far = 0;
    const draw = (d) => { ball.style.transform = `translateY(${Math.min(d, FAR) + 4}px)`; ball.style.opacity = String(Math.min(1, d / 30)); };
    const rest = () => { from = null; far = 0; ball.classList.add('back'); draw(-4); };

    // Only a page at its top can be pulled. A list or a map that moves by itself keeps its own drag.
    const free = (t) => {
      if (scrollY > 0 || [...document.querySelectorAll('dialog[open],[aria-modal=true]')].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) || !(document.elementFromPoint(innerWidth / 2, 20) === root.host)) return false;
      if (t.closest?.('input:focus,textarea:focus,select,input[type=range],canvas,[contenteditable=true],[draggable=true]')) return false;
      for (let e = t; e instanceof Element; e = e.parentElement) if (e.scrollTop > 0 || /none|pan-x/.test(getComputedStyle(e).touchAction)) return false;
      return true;
    };
    addEventListener('touchstart', (e) => { from = !refreshing && e.touches.length === 1 && free(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() } : null; far = 0; }, { passive: true });
    addEventListener('touchmove', (e) => {
      if (!from) return;
      const x = Math.abs(e.touches[0].clientX - from.x), y = e.touches[0].clientY - from.y;
      if (!far && (e.defaultPrevented || e.touches.length > 1 || y < 0 || x > y && x > 8 || Date.now() - from.at > 450 && y < 8)) { from = null; return; }
      if (y < 8) return;
      if (e.cancelable) e.preventDefault();
      far = (y - 8) * 0.5; ball.classList.remove('back'); draw(far);
      arc().setAttribute('stroke-dasharray', Math.min(85, far / FAR * 85) + ' 100');
    }, { passive: false });
    const done = async (e) => {
      if (!from) return;
      if (e.type === 'touchcancel' || far < FAR) return void rest();
      from = null; refreshing = true; ball.classList.add('back', 'busy'); draw(FAR * 0.7);
      let line; try { line = await refresh(); } catch { line = 'Could not refresh. Try again'; }
      refreshing = false; ball.classList.remove('busy'); rest(); say(line);
    };
    addEventListener('touchend', done); addEventListener('touchcancel', done);
  }

  // Someone signed in without the AI can ask for it on WhatsApp or LinkedIn. ASK_AT holds a wa.me link and a profile link. A button without its link stays away, and with neither nothing here shows.
  const ASK_AT = { whatsapp: '', linkedin: '' }, askAt = () => window.RavelAskAt || ASK_AT, ASK_SHUT = 'ravel_ask_ai_v1';
  const HELLO = 'Hi! Can I get AI in Ravel? The email I use in Ravel is ';
  const canAsk = () => {
    const who = window.TrackersSync?._internal?.userId;
    try { const x = JSON.parse(localStorage.getItem('__sync_agent_on')); return !!((askAt().whatsapp || askAt().linkedin) && who && x.who === who && x.on === false); } catch { return false; }
  };
  // Made-up results, drawn as Ravel draws them. A phone and an iPad play one at a time, and a laptop shows all four.
  const lines = [0, 1, 2, 3].map((n) => `<path d="M10 ${28 + n * 11}h14M30 ${28 + n * 11}h22M58 ${28 + n * 11}h12"/>`).join('');
  const TICK = icon('<path d="m5.5 12.5 4.5 4.5 9-10"/>');
  const SCENES = [
    ['All at once', '<q>studied CSE205 for 2 hours, finished my lab record, 60 on lunch and washed my face</q>',
      [['Study', '#45d09e', '2 hours of CSE205'], ['Study', '#45d09e', 'Lab record done'], ['Money', '#fabb41', '₹60 on lunch'], ['Daily', '#fc947e', 'Face wash ticked']].map(([app, c, t], n) => `<li style="--n:${n};--k:${c}"><i>${TICK}</i><div><b>${t}</b><small>${app}</small></div></li>`).join(''), 'many', 'One message, four things, one yes from you'],
    ['Photo', `<q class="pic"><svg viewBox="0 0 80 74" aria-hidden="true"><rect x="1" y="1" width="78" height="72" rx="6"/><path class="h" d="M10 14h36"/>${lines}</svg>Add my exams</q>`,
      [['14', 'CSE205', '10:00, room 34-301'], ['17', 'MTH174', '14:00, room 26-105'], ['21', 'PHY110', '10:00, room 33-204']].map(([d, a, b], n) => `<li style="--n:${n}"><em><small>Jan</small>${d}</em><div><b>${a}</b><small>${b}</small></div></li>`).join(''), 'exams', 'All three exams, from one photo'],
    ['Plan', '<q>I have 2 hours, plan my evening</q>',
      [['7:00', 'Lab record', 'due tomorrow', 45, 's'], ['7:45', 'Break', '', 15, 'b'], ['8:00', 'MTH174 unit 3', 'exam in 3 days', 60, 's']].map(([t, a, b, m, k], n) => `<li class="${k}" style="--n:${n};--m:${m}"><time>${t}</time><div><b>${a}</b>${b ? `<small>${b}</small>` : ''}</div></li>`).join(''), 'plan', 'What’s due first, plus a break'],
    ['Why', '<q>why am I falling behind?</q>',
      [['M', 80], ['T', 14], ['W', 72], ['T', 10], ['F', 66], ['S', 90], ['S', 58]].map(([d, h], n) => `<li${h < 20 ? ' class="low"' : ''} style="--n:${n};--h:${h}%"><i></i><small>${d}</small></li>`).join(''), 'week', 'Tuesdays and Thursdays slip. Try 25 minutes right after your last class.'],
  ];
  const roomy = matchMedia('(min-width:1100px)');
  let sceneAt = 0, sceneTimer = 0;
  function scene(n, by) {
    const box = menu.querySelector('.scenes'); clearInterval(sceneTimer);
    if (!box) return;
    sceneAt = n;
    box.querySelectorAll('.scene').forEach((x, k) => x.classList.toggle('on', k === n));
    box.querySelectorAll('.dots button').forEach((x, k) => x.setAttribute('aria-pressed', String(k === n)));
    // It plays by itself until the person picks one.
    if (by || roomy.matches || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    sceneTimer = setInterval(() => (menu.open && view === 'ask' ? scene((sceneAt + 1) % SCENES.length) : clearInterval(sceneTimer)), 4200);
  }
  function askNote() {
    const at = document.getElementById('hub-install'); let note = document.getElementById('hub-ask');
    const on = here === 'hub' && at && at.hidden && canAsk() && !localStorage.getItem(ASK_SHUT);
    if (!on) return void note?.remove();
    if (note) return;
    note = document.createElement('div'); note.id = 'hub-ask';
    note.innerHTML = '<p><b>Want AI in Ravel?</b>It’s free. Type one line and it does the rest.</p><button type="button" data-go>See how</button><button type="button" aria-label="Close">✕</button>';
    const [see, shut] = note.querySelectorAll('button');
    see.onclick = () => { openMenu(); show('ask'); scene(0); };
    shut.onclick = () => { localStorage.setItem(ASK_SHUT, '1'); note.remove(); };
    at.after(note);
  }

  const VIEW = {
    ask: () => `<header><button type="button" class="round" data-do="back" aria-label="Back">${icon(DRAW.back)}</button><h2 id="rt-title" tabindex="-1">AI in Ravel</h2></header>
      <div class="scenes"><div class="dots" role="group" aria-label="Examples">${SCENES.map(([name], n) => `<button type="button" data-do="scene:${n}" aria-pressed="${!n}">${name}</button>`).join('')}</div>
        ${SCENES.map(([name, you, it, kind, line], n) => `<section class="scene${n ? '' : ' on'}" aria-label="Example, ${name}">${you}<div class="got"><ul class="${kind}">${it}</ul><p>${line}</p></div></section>`).join('')}</div>
      <p class="free"><b>It’s free.</b> No charges.</p>
      <p>You check everything before it saves, and you can undo it.</p>
      <h3 class="how">Ask for it on</h3><div class="ways">${askAt().whatsapp ? `<a class="wa" href="${askAt().whatsapp + (askAt().whatsapp.includes('?') ? '&' : '?')}text=${encodeURIComponent(HELLO)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${askAt().linkedin ? `<a class="wa in" href="${askAt().linkedin}" target="_blank" rel="noopener">LinkedIn</a>` : ''}</div>`,
    main() {
      const n = kit().shown ? kit().shown() : 0;
      const mine = [
        partList().length && row('parts', 'parts', 'What ' + APP[1] + ' shows'),
        here === 'hub' && window.hubCards && flip('cards', 'cards', 'Big cards on home', bigCards()),
        here === 'study' && window.chooseMode && row('look', 'light', 'Light or dark', LOOKS[window.preferredMode()]),
        window.RavelLinks && flip('links', 'links', 'Notes from other apps', !window.RavelLinks.off()),
      ].filter(Boolean).join('');
      if (wide.matches) return VIEW.wide();
      return `<header><h2 id="rt-title" tabindex="-1">Menu</h2><button type="button" class="round" data-do="shut" aria-label="Close">${icon(DRAW.close)}</button></header>
        <div class="group">${row('notify', 'bell', 'Notifications')}${kit().choose ? row('choose', 'apps', 'Your apps', n + ' shown') : ''}${row('sync', 'sync', 'Account and sync', syncWord())}${canAsk() ? row('ask', 'chat', 'Get AI in Ravel') : ''}</div>
        ${mine ? `<div class="group">${mine}</div>` : ''}
        <footer>${demos() ? quiet('demo', 'How ' + APP[1] + ' works') : ''}${partDemo() ? quiet('partdemo', 'How ' + partDemo()[1] + ' works') : ''}${here === 'hub' && window.hubDemos && window.hubDemos.trial ? quiet('sample', 'Try sample data') : ''}${kit().canInstall && kit().canInstall() ? quiet('install', 'Install the app') : ''}${quiet('privacy', 'Privacy')}${build() ? quiet('version', spoken(build())) : ''}</footer>`;
    },

    /* An iPad and a laptop have room for the switches beside the settings, so nothing is a second screen. */

    wide() {
      const home = here === 'hub', off = home ? [] : window.hubParts ? window.hubParts.hidden(APP[0]) : [];
      const right = home
        ? (kit().apps ? kit().apps() : []).map((a) => `<button type="button" class="row" data-do="app:${a.id}" aria-pressed="${a.on}" style="--rv:${a.color}"><i>${icon(a.icon)}</i><b>${a.name}</b><u></u></button>`).join('')
        : partList().map(([id, name]) => flip('part:' + id, '', name, !off.includes(id))).join('');
      const left = row('notify', 'bell', 'Notifications') + row('sync', 'sync', 'Account and sync', syncWord()) + (canAsk() ? row('ask', 'chat', 'Get AI in Ravel') : '') + (!home && kit().choose ? row('choose', 'apps', 'Your apps', kit().shown() + ' shown') : '');
      const mine = [
        home && window.hubCards && flip('cards', 'cards', 'Big cards on home', bigCards()),
        here === 'study' && window.chooseMode && row('look', 'light', 'Light or dark', LOOKS[window.preferredMode()]),
        window.RavelLinks && flip('links', 'links', 'Notes from other apps', !window.RavelLinks.off()),
      ].filter(Boolean).join('');
      return `<header><h2 id="rt-title" tabindex="-1">Menu</h2><button type="button" class="round" data-do="shut" aria-label="Close">${icon(DRAW.close)}</button></header>
        <div class="two${!home && partList().length > 8 ? ' long' : ''}"><section><h3>Settings</h3><div class="group">${left}${mine}</div></section>
        ${right ? `<section><h3>${home ? 'Your apps' : 'What ' + APP[1] + ' shows'}</h3><div class="group">${right}</div></section>` : ''}</div>
        <footer>${demos() ? quiet('demo', 'How ' + APP[1] + ' works') : ''}${partDemo() ? quiet('partdemo', 'How ' + partDemo()[1] + ' works') : ''}${home && window.hubDemos && window.hubDemos.trial ? quiet('sample', 'Try sample data') : ''}${kit().canInstall && kit().canInstall() ? quiet('install', 'Install the app') : ''}${quiet('privacy', 'Privacy')}${build() ? quiet('version', spoken(build())) : ''}<span>Hidden things keep everything in them.</span></footer>`;
    },

    parts() {
      const off = window.hubParts.hidden(APP[0]);
      return `<header><button type="button" class="round" data-do="back" aria-label="Back">${icon(DRAW.back)}</button><h2 id="rt-title" tabindex="-1">What ${APP[1]} shows</h2></header>
        <div class="group">${partList().map(([id, name]) => flip('part:' + id, '', name, !off.includes(id))).join('')}</div>
        <p>Hidden parts keep everything in them.</p>`;
    },
    look() {
      const now = window.preferredMode();
      return `<header><button type="button" class="round" data-do="back" aria-label="Back">${icon(DRAW.back)}</button><h2 id="rt-title" tabindex="-1">Light or dark</h2></header>
        <div class="group">${Object.entries(LOOKS).map(([id, name]) => `<button type="button" class="row" data-do="look:${id}" aria-pressed="${id === now}"><b>${name}</b><em>${icon('<path d="m5.5 12.5 4.5 4.5 9-10"/>')}</em></button>`).join('')}</div>`;
    },
  };

  const wide = matchMedia('(min-width:700px)');
  wide.addEventListener('change', () => { if (menu && menu.open) show('main'); });

  let view = 'main';
  function show(name, focus) {
    view = name;
    menu.innerHTML = VIEW[name]();
    if (!focus) menu.scrollTop = 0;
    const el = focus && menu.querySelector(`[data-do="${focus}"]`) || menu.querySelector('h2');
    el.focus({ preventScroll: true });
  }

  function openMenu() {
    if (menu.open) return closeMenu();
    menu.classList.toggle('light', document.body.classList.contains('light-theme'));
    menu.showModal();
    show('main');
    root.querySelector('.end [data-do=menu]').setAttribute('aria-expanded', 'true');
  }
  function closeMenu() { if (menu && menu.open) menu.close(); }

  const RUN = {
    notify: () => here === 'study' && window.toggleNotificationMenu ? window.toggleNotificationMenu({ currentTarget: root.querySelector('.end [data-do=menu]') }) : window.TrackersPush && window.TrackersPush.openSettings(),
    choose: () => kit().choose(),
    sync: () => press('#hub-signin:not([hidden])') || press('.tsync-hubdot') || press('[data-tsync]'),
    demo: () => here === 'study' ? window.Study.demos.open('app') : window.hubDemos.open(),
    sample: () => window.hubDemos.trial(),
    install: () => kit().install(),
    partdemo: () => window.Study.demos.open(partDemo()[0]),
    privacy: () => { location.href = 'privacy.html'; },
    cards: () => window.hubCards(),
  };

  function picked(id, b) {
    if (id === 'shut') return closeMenu();
    if (id === 'version') return checkVersion();
    if (id === 'parts') return show('parts');
    if (id === 'ask') { show('ask'); return scene(0); }
    if (id.startsWith('scene:')) return scene(+id.slice(6), true);
    if (id === 'back') return show('main', view);
    if (id === 'links') { window.RavelLinks.off(!window.RavelLinks.off()); return show('main', id); }
    if (id === 'look') return show('look');
    if (id.startsWith('look:')) { const set = () => window.chooseMode(id.slice(5)), undo = window.Study?.undo; if (undo?.run) undo.run('Changed to ' + LOOKS[id.slice(5)].toLowerCase(), set); else set(); return show('look', id); }
    if (id.startsWith('part:')) {
      const part = id.slice(5);

      /* An app keeps its last section, so a refusal leaves the switch as it was. */

      window.hubParts.set(APP[0], part, b.getAttribute('aria-pressed') === 'true');
      return show(wide.matches ? 'main' : 'parts', id);
    }
    if (id.startsWith('app:')) { kit().setApp(id.slice(4), b.getAttribute('aria-pressed') !== 'true'); drawTabs(); return show('main', id); }
    closeMenu();
    if (RUN[id]) RUN[id]();
  }

  function clicked(e) {
    const a = e.target.closest('a'), b = e.target.closest('button');
    if (a) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const href = a.getAttribute('href');
      if (a.classList.contains('clock') && here === 'study' && href === file && window.jump) return void window.jump('timer');
      if (a.classList.contains('clock') && here === 'proc' && href === file) return void document.getElementById('session-overlay')?.classList.add('active');
      if (href.toLowerCase() === file.toLowerCase()) return window.scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
      return window.hubOpen ? window.hubOpen(href) : void (location.href = href);
    }
    if (!b) return;

    /* The page's own outside-click handlers must not see the press that opens a panel. */

    e.stopPropagation();
    const what = b.dataset.do;
    if (what === 'search') { closeMenu(); (window.Study?.finder?.open || window.hubNavSearch)?.(); }
    else if (what === 'menu') openMenu();
    else picked(what, b);
  }

  function keys(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -99, End: 99 }[e.key];
    if (!step) return;
    const inMenu = menu.contains(e.target);
    if (!inMenu && /Up|Down/.test(e.key)) return;
    const list = [...(inMenu ? menu : bar).querySelectorAll(inMenu ? 'button' : 'a,.end button')].filter((x) => x.offsetParent || x.getClientRects().length);
    const i = list.indexOf(root.activeElement);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    list[Math.abs(step) > 1 ? (step < 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length].focus();
  }

  function mount() {
    if (document.querySelector('rt-bar')) return;
    if (host) return host;
    if (!document.body) return void document.addEventListener('DOMContentLoaded', mount, { once: true });

    const hide = document.createElement('style');
    hide.id = 'rt-hide';
    /* Important rules in the first layer beat every later page rule. */

    hide.textContent = `@layer rt-hide{html body :is(${OLD.join(',')},#rt-none#rt-none){display:none!important}html body #mast{top:var(--rt-h)!important}}`;
    document.head.prepend(hide);

    host = document.createElement('rt-bar');
    host.style.cssText = 'all:initial!important;display:block!important;position:sticky!important;top:0!important;z-index:9000!important;width:100%!important;flex:none!important;align-self:stretch!important;grid-column:1/-1!important';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><div class="rt"><div class="start"><a class="mark" href="index.html" aria-label="Ravel home"${here === 'hub' ? ' aria-current="page" style="--c:#e2e8f0"' : ''}><i></i><span class="name">Home</span></a><a class="clock" hidden></a></div><nav aria-label="Apps"></nav>
      <div class="end"><button type="button" data-do="search" aria-label="Search">${icon(SEARCH)}</button><button type="button" data-do="menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded="false">${icon(MENU)}<span class="name">Menu</span></button></div></div><dialog class="menu" aria-labelledby="rt-title"></dialog>`;
    bar = root.querySelector('.rt');
    menu = root.querySelector('.menu');
    bar.style.position = 'relative';
    document.body.insertBefore(host, document.body.firstChild);
    document.documentElement.style.setProperty('--rt-h', 'calc(52px + env(safe-area-inset-top, 0px))');

    seen = null;
    drawTabs();
    drawMark();
    theme();
    new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', clear);
    clear();
    drawClock();
    addEventListener('storage', (e) => { if (/^ravel_live_/.test(e.key || '')) drawClock(); });
    setInterval(() => { clear(); drawTabs(); if (!root.querySelector('.mark i').style.backgroundImage) drawMark(); }, 1000);
    setInterval(drawClock, 500);

    pulling();
    askNote(); for (const type of ['trackers-sync', 'hub-install', 'ravel-agent-none']) addEventListener(type, () => setTimeout(askNote));
    root.addEventListener('click', clicked);
    menu.addEventListener('click', (e) => { if (e.target === menu) closeMenu(); });
    menu.addEventListener('close', () => { const b = root.querySelector('.end [data-do=menu]'); b.setAttribute('aria-expanded', 'false'); });
    root.addEventListener('keydown', keys);
    const near = (e) => { const a = e.target.closest('a'); if (a && a.getAttribute('href').toLowerCase() !== file.toLowerCase()) warm(a.getAttribute('href')); };
    root.addEventListener('pointerover', near);
    root.addEventListener('pointerdown', near);
    return host;
  }

  window.RavelTop = { mount, canMove, menu: openMenu, say: (text) => root && say(text) };
})();

// A page change that is interrupted skips its fade.

for (const type of ['pageswap', 'pagereveal']) addEventListener(type, (e) => { const v = e.viewTransition; for (const p of [v?.ready, v?.finished, v?.updateCallbackDone]) p?.catch(() => {}); });
