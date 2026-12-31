/* Short demos for Trackers Hub, Procrastination, Zen, Rituals and Budget. build.py joins src/hubdemos/*.js into this file.
   A demo is a list of steps, and a step is [caption, ...actions].
   Actions: 'tap SEL', 'look SEL', 'type SEL | text', 'pick SEL | value', 'key NAME', 'wait MS'. 'SEL ~ words' takes the control that shows those words. */
(function () {
  'use strict';
  const inside = window !== window.top && window.name.startsWith('hub-demo:');
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const apps = {};

  /* ── THE PRACTICE COPY ──
     The page runs in a sandboxed frame. It keeps made-up data in memory and cannot reach the network. */
  if (inside) {
    const seed = JSON.parse(window.name.slice(9)), stores = new WeakMap(), proto = Storage.prototype;
    const define = (on, name, value) => { try { Object.defineProperty(on, name, { value, configurable: true, writable: true }); } catch (_) {} };
    proto.getItem = function (k) { const m = stores.get(this); return m.has(String(k)) ? m.get(String(k)) : null; };
    proto.setItem = function (k, v) { stores.get(this).set(String(k), String(v)); };
    proto.removeItem = function (k) { stores.get(this).delete(String(k)); };
    proto.clear = function () { stores.get(this).clear(); };
    proto.key = function (i) { return [...stores.get(this).keys()][i] ?? null; };
    const tell = (m) => window.parent.postMessage({ hubDemo: m }, '*');
    // With sample data the page outside keeps each change for the next app.
    const share = (m) => {
      const { set, delete: drop, clear } = m;
      m.set = (k, v) => { set.call(m, k, v); tell({ set: [k, v] }); return m; };
      m.delete = (k) => { tell({ set: [k, null] }); return drop.call(m, k); };
      m.clear = () => { for (const k of m.keys()) tell({ set: [k, null] }); clear.call(m); };
    };
    const store = (data, shared) => {
      const m = new Map(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
      if (shared) share(m);
      const box = new Proxy(Object.create(proto), {
        get: (t, k) => k === 'length' ? m.size : k in proto ? proto[k] : m.get(k),
        set: (t, k, v) => { m.set(k, String(v)); return true; },
        has: (t, k) => k in proto || m.has(k),
        deleteProperty: (t, k) => { m.delete(k); return true; },
        ownKeys: () => [...m.keys()],
        getOwnPropertyDescriptor: (t, k) => m.has(k) ? { value: m.get(k), enumerable: true, configurable: true, writable: true } : undefined,
      });
      stores.set(box, m);
      return box;
    };
    define(window, 'localStorage', store(seed.data, seed.trial));
    define(window, 'sessionStorage', store({}));
    if (seed.trial) { sessionStorage.setItem('phub_booted', 'true'); window.hubGo = (href) => tell({ go: href }); if (seed.hash) location.hash = seed.hash; }
    const quiet = { controller: null, ready: new Promise(() => {}), register: () => new Promise(() => {}), getRegistration: async () => undefined, getRegistrations: async () => [], addEventListener() {}, removeEventListener() {} };
    try { Object.defineProperty(navigator, 'serviceWorker', { value: quiet, configurable: true }); } catch (_) {}
    for (const name of ['share', 'wakeLock', 'storage']) try { delete Navigator.prototype[name]; } catch (_) {}
    const Real = Date, gap = seed.now - Real.now();
    window.Date = class extends Real {
      constructor(...a) { super(...(a.length ? a : [Real.now() + gap])); }
      static now() { return Real.now() + gap; }
    };
    let state = null;
    define(history, 'pushState', (s) => { state = s; });
    define(history, 'replaceState', (s) => { state = s; });
    define(history, 'back', () => {});
    try { Object.defineProperty(history, 'state', { get: () => state, configurable: true }); } catch (_) {}
    window.open = () => null;
    const meta = document.createElement('meta');
    meta.httpEquiv = 'Content-Security-Policy';
    meta.content = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' file:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com; img-src data: blob:; media-src data: blob:";
    document.head.append(meta);
    // In a demo a link to another app goes nowhere. With sample data the page outside opens it.
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.getAttribute('href').startsWith('#') || (e.target.closest('button') && a.contains(e.target.closest('button')))) return;
      e.preventDefault();
      if (seed.trial) { e.stopImmediatePropagation(); tell({ go: a.getAttribute('href') }); }
    }, true);
    document.addEventListener('submit', (e) => e.preventDefault(), true);

    let held = false, manual = false, next = null, last = null;
    // A demo plays a little slower than its times are written for.
    const SLOW = 1.05;
    const pause = async (ms) => { for (let left = manual ? ms : ms * SLOW; left > 0 || held;) { await nap(40); if (!held) left -= 40; } };
    const dot = document.createElement('i');
    dot.className = 'hd-dot';
    dot.hidden = true;
    const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const find = async (target) => {
      const [sel, words] = target.split(' ~ ').map((t) => t.trim());
      for (let i = 0; i < 160; i++) {
        const bar = document.querySelector('rt-bar'), hit = [...document.querySelectorAll(sel), ...(bar && bar.shadowRoot ? bar.shadowRoot.querySelectorAll(sel) : [])].find((e) => shown(e) && (!words || ((e.getAttribute('aria-label') || '') + ' ' + (e.innerText || e.textContent)).toLowerCase().includes(words.toLowerCase())));
        if (hit) return hit;
        await nap(50);
      }
      throw new Error('Nothing on screen matches ' + target);
    };
    // The words of a step sit in a bubble beside the thing they are about. They come first, and the finger moves once they are read.
    const bubble = document.createElement('div');
    bubble.className = 'hd-bubble';
    bubble.setAttribute('aria-hidden', 'true');
    if (bubble.showPopover) bubble.popover = 'manual';
    const hush = () => bubble.classList.remove('on');
    let said = null;
    // The copy changes size when the buttons under it do, so the bubble finds its place again.
    addEventListener('resize', () => { if (said && bubble.classList.contains('on')) speak(...said); });
    const speak = (text, el) => {
      said = [text, el];
      if (bubble.showPopover) { if (!bubble.isConnected) document.body.append(bubble); if (bubble.matches(':popover-open')) bubble.hidePopover(); bubble.showPopover(); } else (el && el.closest('dialog[open]') || document.body).append(bubble);
      bubble.textContent = text;
      const w = bubble.offsetWidth, h = bubble.offsetHeight, box = el && el.isConnected && el.getBoundingClientRect(), r = box && box.bottom > 0 && box.top < innerHeight && box, keep = (v, max) => Math.max(12, Math.min(v, max));
      const below = r && r.bottom + h + 28 < innerHeight, above = r && !below && r.top - h - 28 > 0;
      const x = keep(r ? r.left + r.width / 2 - w / 2 : (innerWidth - w) / 2, innerWidth - w - 12);
      bubble.style.left = x + 'px';
      bubble.style.top = (below ? r.bottom + 16 : above ? r.top - h - 16 : innerHeight - h - 16) + 'px';
      bubble.dataset.side = below ? 'below' : above ? 'above' : '';
      if (r) bubble.style.setProperty('--tip', Math.max(18, Math.min(r.left + r.width / 2 - x, w - 18)) + 'px');
      bubble.classList.add('on');
    };
    const readTime = (text) => 250 + text.split(' ').length * 200;
    const view = async (el) => { const r = el.getBoundingClientRect(); if (r.top < 50 || r.bottom > innerHeight - 70) { el.scrollIntoView({ block: 'center', behavior: manual ? 'auto' : 'smooth' }); await pause(manual ? 60 : 300); for (let y, i = 0; i < 12 && y !== (y = Math.round(el.getBoundingClientRect().top)); i++) await pause(manual ? 20 : 60); } };
    // The dot stands for a finger, so it hides while a step only shows something.
    const reach = async (target, only) => {
      const el = await find(target), top = el.closest('dialog[open]') || document.body;
      // The top bar keeps its own styles, so the finger and the ring bring theirs along.
      const root = el.getRootNode(), css = document.querySelector('[data-hd-css]');
      if (root !== document && css && !root.querySelector('[data-hd-css]')) root.append(css.cloneNode(true));
      if (dot.parentElement !== top) top.append(dot);
      await view(el);
      const r = el.getBoundingClientRect();
      dot.hidden = !!only;
      if (only) return el.isConnected ? el : find(target);
      dot.style.transform = `translate(${r.left + Math.min(r.width / 2, 130)}px,${r.top + Math.min(r.height / 2, 60)}px)`;
      await pause(manual ? 60 : 560);
      return el.isConnected ? el : find(target);
    };
    const changed = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
    const act = async (line, say) => {
      const cut = line.indexOf(' '), verb = line.slice(0, cut), [target, value = ''] = line.slice(cut + 1).split(' | ');
      if (verb === 'wait') return pause(+target);
      if (verb === 'key') { (last && last.isConnected ? last : document.body).dispatchEvent(new KeyboardEvent('keydown', { key: target, bubbles: true, cancelable: true })); return pause(350); }
      let el = await reach(target, verb === 'look');
      last = el;
      if (verb === 'look') { el.classList.add('hd-ring'); if (say && !manual) speak(say, el); await pause(manual ? 60 : say ? Math.max(1500, readTime(say)) : 1500); el.classList.remove('hd-ring'); return; }
      if (el.focus) el.focus({ preventScroll: true });
      if (verb === 'pick') { el.value = value; if (el.value !== value) throw new Error('No choice ' + value); changed(el, 'input'); changed(el, 'change'); return pause(500); }
      if (verb === 'tap') {
        dot.classList.add('press'); await pause(140); dot.classList.remove('press'); hush();
        for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, button: 0 }));
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        // A new tab gets time to be seen.
        return pause(!manual && el.closest('nav,#bottom-nav,.tabs,.tabbar,.habit-tabs') ? 860 : 500);
      }
      if (verb !== 'type') throw new Error('No action ' + verb);
      if ('value' in el) el.value = '';
      for (const c of value) {
        if (!el.isConnected) { last = el = await find(target); el.focus({ preventScroll: true }); }
        if ('value' in el) el.value += c; else el.textContent += c;
        changed(el, 'input');
        await pause(manual ? 0 : 20);
      }
      changed(el, 'change');
      return pause(450);
    };
    const play = async ({ steps, still }) => {
      manual = still;
      for (let i = 0; i < steps.length; i++) {
        const [say, ...acts] = steps[i];
        let said = manual;
        tell({ step: i, say });
        hush();
        await pause(manual ? 80 : 265);
        for (const a of acts) {
          const [, verb, target] = a.match(/^(tap|type|pick|look) (.*?)(?: \| .*)?$/) || [];
          // Each line shows once, so the result that follows stays in view.
          const first = !!verb && !said;
          if (first) {
            said = true;
            if (verb !== 'look') { const el = await find(target); dot.hidden = true; await view(el); speak(say, el); await pause(readTime(say)); }
          }
          await act(a, first ? say : '');
        }
        if (manual) speak(say, last && last.isConnected && shown(last) ? last : null);
        else if (!said) { speak(say, null); await pause(readTime(say)); }
        if (manual && i < steps.length - 1) { tell({ wait: i }); await new Promise((r) => { next = r; }); }
      }
      dot.hidden = true;
      tell({ done: true });
    };
    addEventListener('message', (e) => {
      if (e.source !== window.parent || !e.data || !e.data.hubDo) return;
      const m = e.data.hubDo;
      if (m.play) play(m.play).catch((x) => tell({ fail: x.message }));
      if ('held' in m) held = m.held;
      if (m.next && next) next();
      if (m.quiet) hush();
    });
    addEventListener('load', () => setTimeout(() => {
      if (seed.trial) document.documentElement.classList.add('hd-sample');
      const css = document.createElement('style');
      css.dataset.hdCss = '';
      css.textContent = `${seed.hide ? seed.hide + '{display:none!important}' : ''}.hd-dot{position:fixed;z-index:2147483647;top:-13px;left:-13px;width:26px;height:26px;border-radius:50%;box-sizing:border-box;background:rgba(255,255,255,.4);border:2px solid #fff;box-shadow:0 2px 12px #000a;pointer-events:none;transition:transform .55s cubic-bezier(.4,0,.2,1),opacity .3s}
        .hd-dot[hidden]{display:block!important;opacity:0}.hd-dot.press{background:#fff}.hd-ring{outline:2px solid ${seed.color || '#fff'}!important;outline-offset:6px!important;border-radius:10px;box-shadow:0 0 0 12px color-mix(in srgb,${seed.color || '#fff'} 16%,transparent)!important}
        .hd-bubble{all:unset;position:fixed;inset:auto;z-index:2147483646;box-sizing:border-box;width:max-content;max-width:min(340px,calc(100vw - 24px));padding:12px 16px;border-radius:14px;background:${seed.color || '#fff'};color:#0b0f18;font:600 17px/1.4 system-ui,sans-serif;box-shadow:0 10px 34px #000a;opacity:0;visibility:hidden;translate:0 6px;pointer-events:none;overflow:visible;transition:opacity .25s ease,translate .25s ease,visibility .25s}
        .hd-bubble.on{opacity:1;translate:0 0;visibility:visible}
        .hd-bubble[data-side=below]::after,.hd-bubble[data-side=above]::after{content:'';position:absolute;left:calc(var(--tip,50%) - 7px);width:14px;height:14px;background:inherit;transform:rotate(45deg)}
        .hd-bubble[data-side=below]::after{top:-5px}.hd-bubble[data-side=above]::after{bottom:-5px}
        :focus:not(.hd-ring,input,textarea){outline:0!important}
        @media(prefers-reduced-motion:reduce){.hd-dot,.hd-bubble{transition:none}}`;
      document.head.append(css);
      document.body.append(dot);
      tell({ ready: true });
    }, 250));
    window.HUB_DEMO = seed;
  }

  /* ── THE PLAYER ── */
  // The sample is a practice copy too, and it still offers the demos. The copy inside a demo does not.
  const sample = inside && window.HUB_DEMO.trial ? window.HUB_DEMO : null;
  const KEY = 'study_demos_v1';
  const read = () => { let v = {}; try { v = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) {} return { v: 1, hello: 0, ...v, seen: v.seen || {}, shut: v.shut || {} }; };
  const save = (fn) => { const v = read(); fn(v); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const file = () => (sample ? sample.file : location.pathname.split('/').pop()) || 'index.html';
  const sources = {};
  let app = null, box = null;

  // A browser won't let a page opened from a folder read the files beside it. build.py keeps a packed text of each one in demo-pages/.
  const packs = {};
  const unpack = async (url) => {
    const name = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || 'index.html');
    if (!packs[name]) await new Promise((yes, no) => {
      const s = document.createElement('script');
      s.src = 'demo-pages/' + encodeURIComponent(name) + '.js';
      s.onload = yes; s.onerror = () => no(new Error('No demo-pages/' + name + '.js'));
      document.head.append(s);
    });
    const bytes = Uint8Array.from(atob(packs[name]), (c) => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  };

  // The copy is this same page. Sync and notifications stay out of it, and so does the Apps menu unless a list sets `menu`.
  // The sample has no address and no network, so the page around it hands over the text.
  const asked = (menu) => new Promise((yes) => {
    const hear = (e) => { if (e.source !== window.parent || !e.data || !e.data.samplePage) return; removeEventListener('message', hear); yes(e.data.samplePage.text); };
    addEventListener('message', hear);
    window.parent.postMessage({ hubDemo: { page: { menu: !!menu } } }, '*');
  });
  const pageText = async (path = location.pathname, menu = app.menu) => {
    if (sample) return sources.page = sources.page || await asked(menu);
    const get = /^https?:$/.test(location.protocol) ? (u) => fetch(u).then((r) => r.ok ? r.text() : Promise.reject(r.status)) : unpack;
    const id = path + (menu ? '+' : '');
    sources[id] = sources[id] || (async () => {
      let text = await get(path);
      const tags = text.match(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/g) || [];
      // The player comes first, so the page's own scripts already meet the made-up data.
      const own = tags.findIndex((t) => /hub-demos/.test(t)), wrap = (c) => '<script>' + c.replace(/<\/script/gi, '<\\/script') + '<\/script>';
      const code = await Promise.all(tags.map((t) => (menu ? /sync-config|sync-engine|push-client/ : /sync-config|sync-engine|push-client|hub-nav/).test(t) ? '' : get(t.match(/src="([^"]+)"/)[1])));
      tags.forEach((t, i) => { text = text.replace(t, () => i !== own && code[i] ? wrap(code[i]) : ''); });
      // A shared style file is written into the page too, because the copy has no address to load it from.
      const looks = text.match(/<link rel="stylesheet" href="[\w.-]+\.css[^"]*">/g) || [];
      for (const t of looks) { const css = await get(t.match(/href="([^"]+)"/)[1]); text = text.replace(t, () => '<style>' + css + '</style>'); }
      if (own >= 0) text = text.replace(/<head[^>]*>/, (h) => h + wrap(code[own]));
      return text;
    })();
    return sources[id].catch(() => { delete sources[id]; return null; });
  };
  const copy = async () => {
    const f = document.createElement('iframe'), whole = await pageText();
    // The practice copy sits inside a window, so it leaves no room for the clock or the swipe bar.
    const text = whole && whole.replace(/env\(safe-area-inset-[a-z]+(?:,[^()]*)?\)/g, '0px');
    f.setAttribute('sandbox', 'allow-scripts allow-forms');
    f.title = 'Practice copy with made-up data';
    f.name = 'hub-demo:' + JSON.stringify({ now: new Date(app.now || '2027-01-14T18:30:00').getTime(), data: app.data(), hide: app.hide, color: app.color, file: file(), mark: (() => { const i = document.querySelector('rt-bar')?.shadowRoot?.querySelector('.mark i'); return i ? i.style.backgroundImage : ''; })() });
    if (text) f.srcdoc = text;
    return text ? f : null;
  };

  function open(id, hello) {
    if (!app || (inside && !sample) || box) return;
    let at = Math.max(0, app.list.findIndex((d) => id ? d.id === id : !read().seen[d.id])), f = null, state = 'load', run = 0, timer = 0;
    const list = app.list, el = box = document.createElement('dialog'), opener = document.activeElement;
    el.className = 'hd-sheet hd-for-' + app.id;
    el.style.setProperty('--hd', app.color);
    el.setAttribute('aria-labelledby', 'hd-title');
    el.innerHTML = `<header><h2 id="hd-title">${hello ? 'Welcome to ' : 'How '}${app.name}${hello ? '' : ' works'}</h2><button type="button" class="hd-close" aria-label="Close">✕</button></header>
      <div class="hd-tabs" role="group" aria-label="Demos">${list.map((d, i) => `<button type="button" data-demo="${i}">${d.title}</button>`).join('')}</div>
      <div class="hd-stage"><p>Opening a practice copy…</p></div><div class="hd-bar" aria-hidden="true"></div><p class="hd-say" aria-live="polite"></p><div class="hd-do"></div>`;
    const $ = (q) => el.querySelector(q), stage = $('.hd-stage'), say = $('.hd-say'), bar = $('.hd-bar'), row = $('.hd-do');
    const send = (m) => f && f.contentWindow && f.contentWindow.postMessage({ hubDo: m }, '*');
    const button = (label, fn, main) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (main) b.className = 'main'; b.onclick = fn; return b; };
    const close = () => {
      clearTimeout(timer); removeEventListener('message', hear);
      el.close(); el.remove(); box = null;
      save((v) => { v.shut[app.id] = Date.now(); });
      place();
      if (hello) dispatchEvent(new Event('hub-demos-seen'));
      if (hello && sample) window.parent.postMessage({ hubDemo: { toured: true } }, '*');
      if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
    };
    const draw = () => {
      const had = row.contains(document.activeElement), seen = read().seen;
      el.querySelectorAll('[data-demo]').forEach((b, i) => { b.setAttribute('aria-pressed', String(i === at)); b.classList.toggle('seen', !!seen[list[i].id]); });
      if (f) { f.inert = state !== 'try'; f.tabIndex = state === 'try' ? 0 : -1; }
      stage.classList.toggle('trying', state === 'try');
      // The words show inside the copy. This line is for messages, and for screen readers.
      say.classList.toggle('hd-unseen', !['try', 'fail'].includes(state));
      const skip = hello && button('Skip', close), ask = hello && app.next && button(sample ? 'Look around' : app.next, close, true), more = at < list.length - 1 && button('Next: ' + list[at + 1].title, () => start(at + 1), !ask), end = ask || (!more && button('Done', close, true));
      const rows = {
        load: [skip], play: [skip, button('Pause', () => { state = 'held'; send({ held: true }); draw(); })], held: [skip, button('Play', () => { state = 'play'; send({ held: false }); draw(); }, true)],
        step: [skip, button('Next step', () => { state = 'play'; send({ next: true }); draw(); }, true)],
        fail: [button('Try again', () => start(at)), more, end],
        done: [button('Replay', () => start(at)), button('Try it yourself', () => { state = 'try'; send({ quiet: true }); say.textContent = 'Try anything here. Nothing touches your own data.'; draw(); }), more, end],
        try: [button('Replay', () => start(at)), more, end],
      };
      row.replaceChildren(...rows[state].filter(Boolean));
      if (had) (row.querySelector('.main') || row.querySelector('button') || $('.hd-close')).focus({ preventScroll: true });
    };
    const start = async (i) => {
      const mine = ++run;
      at = i; state = 'load'; clearTimeout(timer);
      if (f) f.remove();
      f = null;
      stage.classList.remove('ready');
      say.textContent = list[at].steps[0][0];
      bar.innerHTML = list[at].steps.map(() => '<i></i>').join('');
      draw();
      const tab = $(`[data-demo="${at}"]`);
      tab.parentElement.scrollTo({ left: tab.offsetLeft - 40, behavior: still() ? 'auto' : 'smooth' });
      const made = await copy();
      if (mine !== run || !box) return;
      if (!made) { state = 'fail'; say.textContent = 'The demo did not open. It needs the demo-pages folder beside this file, or a connection.'; draw(); return; }
      f = made; stage.append(f); draw();
      timer = setTimeout(() => { if (state === 'load') { state = 'fail'; say.textContent = 'The demo did not open.'; draw(); } }, 20000);
    };
    const hear = (e) => {
      if (!f || e.source !== f.contentWindow || !e.data || !e.data.hubDemo) return;
      const m = e.data.hubDemo;
      if (m.ready) { clearTimeout(timer); state = 'play'; stage.classList.add('ready'); send({ play: { steps: list[at].steps, still: still() } }); }
      if ('step' in m) { say.textContent = m.say; [...bar.children].forEach((b, i) => b.classList.toggle('on', i <= m.step)); return; }
      if ('wait' in m) state = 'step';
      if (m.fail) { state = 'fail'; say.textContent = 'This step did not play. You can try it again.'; api.lastFail = m.fail; }
      if (m.done) { state = 'done'; save((v) => { v.seen[list[at].id] = Date.now(); }); }
      draw();
    };
    addEventListener('message', hear);
    el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    $('.hd-close').onclick = close;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-demo]'); if (b) start(+b.dataset.demo); });
    // A tap beside the window closes it.
    el.addEventListener('click', (e) => { const r = el.getBoundingClientRect(); if (e.target === el && e.detail && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close(); });
    api.state = () => box && { at, state, say: say.textContent };
    document.body.append(el);
    el.showModal();
    // The ring shows only once a key is used.
    if (!keyed) { el.classList.add('hd-calm'); el.addEventListener('keydown', () => el.classList.remove('hd-calm'), { once: true }); }
    $('.hd-close').focus({ preventScroll: true, focusVisible: keyed });
    start(at);
  }

  /* ── THE D BUTTON ──
     It sits beside the app's name and fades once the demos were closed. Pages with the shared bar have the demos in its Menu alone. */
  function place() {
    if (!app || (inside && !sample) || !document.body) return;
    if (!inside && api.strip) api.strip(app);
    const host = [...document.querySelectorAll(app.title)].find((e) => e.getClientRects().length), old = document.querySelector('.hd-d');
    if (!host || document.querySelector('rt-bar')) { if (old) old.remove(); return; }
    if (old && (app.inside ? old.parentElement : old.previousElementSibling) === host) { old.classList.toggle('used', !!read().shut[app.id]); return; }
    if (old) old.remove();
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'hd-d' + (read().shut[app.id] ? ' used' : ''); b.style.setProperty('--hd', app.color);
    // The D is drawn, because phones and laptops place a letter at different heights.
    b.innerHTML = '<i aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M7.2 6.4h2.2a3.6 3.6 0 0 1 0 7.2H7.2z"/></svg></i>';
    b.title = 'See how ' + app.name + ' works';
    b.setAttribute('aria-label', 'Demos: how ' + app.name + ' works');
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); open(); };
    if (app.inside) host.append(b); else host.after(b);
  }
  // A new person has no data in this app. Its demos open for them once.
  let isNew = false, keyed = false;
  addEventListener('keydown', () => { keyed = true; }, true);
  addEventListener('pointerdown', () => { keyed = false; }, true);
  // The page stays covered until the tour is up, so a new person never sees the app flash by first.
  const cover = (on) => document.documentElement.classList.toggle('hd-first', on);
  const linked = () => !!(localStorage.getItem('__sync_google_v1') || localStorage.getItem('__sync_cred_v1') || /[?&]code=/.test(location.search));
  // The installed app starts other apps out of sight. Their tour waits until they are shown.
  const shown = () => { try { return !(window.frameElement && window.frameElement.inert); } catch (_) { return true; } };
  function welcome() { if (!shown()) { requestAnimationFrame(welcome); return; } greet(); cover(false); }
  function greet() {
    if (sample && sample.tour) { open(undefined, true); return; }
    if (box || read().shut[app.id] || !isNew) return;
    // The tour already played in the sample.
    if (api.toured) { save((v) => { v.shut[app.id] = Date.now(); }); place(); dispatchEvent(new Event('hub-demos-seen')); return; }
    if (document.hidden || document.querySelector('dialog[open]')) { setTimeout(() => requestAnimationFrame(welcome), 1200); return; }
    const sync = window.__TRACKERS_SYNC__ && window.__TRACKERS_SYNC__.status().status;
    if (['connecting', 'online'].includes(sync) || linked()) { api.passed = true; dispatchEvent(new Event('hub-demos-seen')); return; }
    open(undefined, true);
  }

  const CSS = `
    .hd-first{background:#07090f}.hd-first body{visibility:hidden}
    .hd-try{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;margin:0 0 18px;padding:8px 8px 8px 16px;border:1px solid color-mix(in srgb,var(--hd) 34%,transparent);border-radius:16px;background:color-mix(in srgb,var(--hd) 9%,transparent);text-align:left}
    .hd-try p{margin:0;color:#e8edf5;font-size:14px;line-height:1.4;letter-spacing:0;text-transform:none}
    .hd-try button{min-height:44px;padding:0 16px;border:0;border-radius:11px;background:var(--hd);color:#0c1220;font:600 14px/1.2 system-ui,sans-serif;font-family:inherit;cursor:pointer}
    .hd-try.seen{margin:0 0 8px;padding:0;border:0;background:none}
    .hd-try.seen button{padding:0 4px;background:none;color:inherit;font-weight:500;text-decoration:underline;text-underline-offset:3px}
    .hd-try button:focus-visible{outline:2px solid #fff;outline-offset:2px}
    .hd-d{flex:none;display:inline-grid;place-items:center;width:44px;height:44px;margin:-10px -2px;transform:translateY(var(--hd-y,0));padding:0;border:0;background:none;cursor:pointer;vertical-align:middle;-webkit-text-fill-color:currentColor}
    .hd-d i{display:grid;place-items:center;box-sizing:border-box;width:20px;height:20px;border:1px solid rgba(255,255,255,.35);border-radius:50%;color:#e8edf5;line-height:0}
    .hd-d svg{display:block;width:20px;height:20px;margin:-1px;fill:none;stroke:currentColor;stroke-width:1.5}
    .hd-d.used:not(:hover,:focus-visible) i{opacity:.75}
    .hd-d:hover i{border-color:var(--hd);color:var(--hd)}
    .hd-d:focus-visible{outline:2px solid var(--hd);outline-offset:-4px;border-radius:50%}
    .hd-sheet{--bg:#10131b;--ink:#f2f5fa;--soft:#d5dbe6;--line:rgba(255,255,255,.16);--round:12px;--title:600 20px/1.3 'Inter',system-ui,sans-serif;--text:'Inter',system-ui,sans-serif;--go:#e8edf5;--goink:#10131b;will-change:opacity;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;width:min(1080px,calc(100vw - 32px));height:min(900px,94%);max-width:none;max-height:none;margin:auto;padding:20px 24px;overflow:hidden;border:1px solid var(--line);border-radius:22px;background:var(--bg);color:var(--ink);font-family:var(--text)}
    .hd-sheet::backdrop{background:rgba(4,6,12,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
    .hd-sheet *{box-sizing:border-box;letter-spacing:normal;text-transform:none}
    .hd-sheet>*{flex:none}
    .hd-sheet header{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .hd-sheet h2{margin:0;color:inherit;font:var(--title)}
    .hd-sheet button{min-height:44px;padding:0 16px;border:1px solid transparent;border-radius:var(--round);background:none;color:var(--soft);font:500 14px/1 var(--text);cursor:pointer;white-space:nowrap}
    .hd-sheet button:hover{background:rgba(255,255,255,.08)}
    .hd-sheet button:focus-visible{outline:2px solid var(--hd);outline-offset:2px}
    .hd-sheet.hd-calm button:focus-visible{outline:0}
    .hd-sheet .hd-close{width:44px;padding:0;font-size:16px}
    .hd-tabs{display:flex;gap:6px;margin:0 -8px;padding:6px 8px;overflow-x:auto;scrollbar-width:none}
    .hd-sheet .hd-tabs button{position:relative;flex:none;border-color:var(--line)}
    .hd-sheet .hd-tabs [aria-pressed=true]{border-color:var(--hd);background:color-mix(in srgb,var(--hd) 16%,transparent);color:#fff}
    .hd-tabs .seen::after{content:'✓';position:absolute;top:5px;right:5px;font-size:10px;color:var(--hd)}
    .hd-stage{position:relative;flex:1 1 0!important;min-height:0;overflow:hidden;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:#07090f}
    .hd-stage.trying{border-color:var(--hd)}
    .hd-stage p{position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#b4bdcd;font-size:14px}
    .hd-stage iframe{position:absolute;top:0;left:0;width:117.7%;height:117.7%;border:0;transform:scale(.85);transform-origin:0 0;opacity:0;transition:opacity .2s}
    .hd-stage.ready iframe{opacity:1}
    .hd-bar{display:flex;gap:4px}.hd-bar i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.16)}.hd-bar .on{background:var(--hd)}
    .hd-unseen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .hd-say:not(.hd-unseen){margin:0;color:var(--ink);font:500 16px/1.5 var(--text)}
    .hd-do{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;min-height:44px}
    .hd-sheet .hd-do .main{background:var(--go);color:var(--goink);font-weight:600}
    /* Every window has the one Ravel look. Only its accent is the app's. */
    .hd-sheet{--serif:ui-serif,'New York','Iowan Old Style',Palatino,serif;--sans:system-ui,-apple-system,'Segoe UI',sans-serif;--bg:radial-gradient(80% 50% at 50% 0,color-mix(in srgb,var(--hd) 12%,transparent),transparent 70%),#14161a;--ink:#f1eeea;--soft:#b9b6b8;--line:rgba(255,255,255,.09);--round:99px;--title:400 30px/1.3 var(--serif);--text:var(--sans);--go:var(--hd);--goink:#0b0f18}
    .hd-sheet .hd-close{border-radius:50%;background:rgba(255,255,255,.06)}
    .hd-sheet .hd-tabs button{border-color:transparent;background:rgba(255,255,255,.045)}
    .hd-stage{border:0;border-radius:24px;background:#0c0f13}
    @media(min-width:700px){.hd-sheet{--title:400 38px/1.3 var(--serif);gap:14px;padding:26px 28px 18px;border-radius:36px;width:min(1180px,calc(100vw - 48px))}.hd-sheet button{font-size:15px}}
    @media(min-width:820px){.hd-tabs{flex-wrap:wrap}}
    @media(max-width:560px){.hd-sheet{--edge:calc(28px + env(safe-area-inset-top,0px));--foot:calc(16px + env(safe-area-inset-bottom,0px));width:calc(100vw - 24px);height:calc(100% - var(--edge) - var(--foot));margin:var(--edge) auto var(--foot);padding:14px 16px;border-radius:22px;gap:9px}.hd-do button{flex:1 1 auto;padding-inline:9px}.hd-do .main{flex-basis:100%}.hd-do{min-height:48px;align-content:end}.hd-do:has(.main:only-child){align-content:end}}
    @media(max-width:560px) and (max-height:620px){.hd-sheet{--edge:calc(14px + env(safe-area-inset-top,0px));--foot:calc(12px + env(safe-area-inset-bottom,0px))}}
    /* The D is the same size in every app, 8px after the name and level with the middle of its small letters. */
    .logo-text .hd-d{--hd-y:1.9px;margin:-14px -4px}
    .brand h1+.hd-d,.app-brand .hd-d{margin:-10px -2px -10px -16px}
    .app-brand .hd-d{--hd-y:1.5px}
    .brand h1+.hd-d{--hd-y:5.1px}
    @media(max-width:899px){.brand h1+.hd-d{--hd-y:3.3px}}
    @media(min-width:601px){.app-brand .hd-d{--hd-y:2.5px;margin-left:-18px}}
    #bottom-nav .app-brand .hd-d{margin-left:-14px}
    .header-text .hd-d{--hd-y:1.8px;margin:-10px -4px}
    .top .brand div:has(>.hd-d){display:grid;grid-template-columns:auto 1fr;align-items:center}
    .top .brand div:has(>.hd-d)>:not(h1,.hd-d){grid-column:1/-1}
    .top .brand h1+.hd-d{--hd-y:0;margin:-10px -4px}
    @media(prefers-reduced-motion:reduce){.hd-stage iframe{transition:none}}
    .hd-sheet.hd-trial{--hd:#8fb4ff;gap:0;width:100vw;height:100%;margin:0;padding:env(safe-area-inset-top) 0 0;border:0;border-radius:0}
    .hd-trial header{min-height:44px;padding:0 10px 0 18px;gap:4px;background:#0d0f15;border-bottom:1px solid rgba(255,255,255,.09)}
    .hd-trial header p{flex:1;min-width:0;margin:0;overflow:hidden;font-size:13px;line-height:1.35;white-space:nowrap;text-overflow:ellipsis}
    .hd-trial header b{font-weight:600;color:#e9edf5}
    .hd-trial header b::before{content:'';display:inline-block;width:7px;height:7px;margin-right:9px;border-radius:50%;background:var(--hd);vertical-align:1px}
    .hd-trial header p span{margin-left:8px;color:#9aa4b6}
    .hd-trial header button{min-height:34px;padding:0 12px;border-radius:9px;color:#b9c2d2;font-size:13px}
    .hd-trial header button:hover{background:rgba(255,255,255,.07);color:#fff}
    .hd-trial header button.main{border-color:color-mix(in srgb,var(--hd) 34%,transparent);background:none;color:color-mix(in srgb,var(--hd) 78%,#fff)}
    .hd-trial header button.main:hover{background:color-mix(in srgb,var(--hd) 12%,transparent)}
    @media(pointer:coarse){.hd-trial header{min-height:50px}.hd-trial header button{min-height:44px}}
    .hd-trial [hidden]{display:none}
    .hd-trial>i{position:absolute;visibility:hidden;width:0;height:env(safe-area-inset-bottom,0px)}
    .hd-trial .hd-stage{border-width:0;border-radius:0}
    .hd-trial .hd-stage iframe{width:100%;height:100%;transform:none}
    @media(max-width:560px){.hd-trial header{padding:0 8px 0 14px}.hd-trial header p span{display:none}.hd-trial header button{padding:0 10px}}`;

  const api = window.hubDemos = {
    apps, pageText,
    pack(name, text) { packs[name] = text; },
    add(next) { apps[next.file] = next; },
    open: () => open(),
    get name() { return (!inside || sample) && app ? app.name : ''; },
    list: () => app.list,
    // True while a new person still has the first demo ahead of them.
    waiting: () => !api.passed && !!app && !inside && isNew && !read().shut[app.id],
    sample: () => app.data(),
    state: () => null,
    lastFail: '',
    // The lists follow this file, so the page is set up once they are all here.
    begin() {
      app = apps[file()] || null;
      if (!app || (inside && !sample)) return;
      const css = document.createElement('style');
      css.textContent = CSS;
      document.head.append(css);
        // Asked before the other apps load behind this one and save their first settings.
      isNew = app.fresh();
      const link = !inside && !!app.next && /^#sample$/.test(location.hash);
      if (link || (sample ? sample.tour : isNew && !read().shut[app.id] && !linked())) { cover(true); setTimeout(() => { if (shown()) cover(false); }, 6000); }
      const go = () => {
        place();
        let due = false;
        // Some apps draw their page again after each change, so the button is put back.
        new MutationObserver(() => { if (due || box) return; due = true; requestAnimationFrame(() => { due = false; place(); }); }).observe(document.body, { childList: true, subtree: true });
        requestAnimationFrame(welcome);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    },
  };
})();
// Trackers Hub. Made-up numbers from every app.
window.hubDemos.add({
  id: 'hub', file: 'index.html', name: 'Ravel', color: '#8fb4ff', title: '.top .brand h1', menu: true, hide: '#hub-signin',
  // A new person sees this first and then picks their apps. hub-nav.js asks when it closes.
  next: 'Choose your apps',
  fresh: () => !Object.keys(localStorage).some((k) => !/^(__sync_.*|hub-idx-.*|hub_apps_v1|zen_rules_v1|phub_gate_v1|theme|study_demos_v1|hub_install_v1)$/.test(k)),
  data() {
    const day = (n) => new Date(2027, 0, 14 - n, 12), ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return {
      hub_apps_v1: { v: 1, hidden: [] },
      settings_v4: { dailyGoal: 4 },
      todosState_v4: { todos: [{ id: 't1', text: 'Linked list practice', completed: false, dueDate: '2027-01-14' }, { id: 't2', text: 'Lab record', completed: false, dueDate: '2027-01-14' }], todayStats: { date: day(0).toDateString(), studied: 9000 } },
      attendanceState_v1: { goal: 75, subjects: [{ id: 'a1', name: 'CSE205', currentPresent: 21, currentTotal: 25 }, { id: 'a2', name: 'MTH174', currentPresent: 18, currentTotal: 23 }] },
      exams_v1: [{ id: 'e1', name: 'CSE205 CA 2', date: '2027-01-20' }],
      zen_garden_data: { days: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [ymd(day(n)), true])) },
      rituals_v1: { routines: [{ id: 'r1', name: 'Face cream', icon: '🧴', times: ['morning', 'night'], schedule: { type: 'days', days: [0, 1, 2, 3, 4, 5, 6] }, created: '2027-01-01' }], log: { '2027-01-14': { 'r1|0': { s: 'done' } } } },
      budget_v1: { v: 1, months: { '2027-01': { income: 12000, savePct: 20 } }, expenses: [{ id: 'x1', amt: 80, cat: 'food', note: 'lunch', date: '2027-01-14', ts: 1799910000000 }], plans: [], goals: [] },
    };
  },
  list: [
    { id: 'hub-meet', title: 'Your apps', steps: [
      ['Study keeps classes, tasks, exams and marks.', 'look .card.card-study'],
      ['Breaks turns study time into break time.', 'look .card.card-proc'],
      ['Daily keeps your habit, sleep and rituals.', 'look .card.card-care'],
      ['Money keeps your spending, plans and goals.', 'look .card.card-shop'],
    ] },
    { id: 'hub-day', title: 'Your day', steps: [
      ['Study shows the hours you did today, out of your goal.', 'look .card.card-study'],
      ['Daily shows how many of today\'s rituals are done.', 'look .card.card-care'],
      ['Breaks shows the break time you have left.', 'look .card.card-proc'],
      ['Money shows what you can still spend today. Tap any box to open its app.', 'look .card.card-shop'],
    ] },
    { id: 'hub-log', title: 'Log spending', steps: [
      ['Log what you spent without opening Money.', 'tap .g-add'],
      ['Type what it was and the amount.', 'type #hl-in | chai 20', 'look #hl-prev'],
      ['It is saved in Money at once.', 'tap #hl-go', 'look .card-shop .c-main'],
    ] },
    { id: 'hub-apps', title: 'Choose your apps', steps: [
      ['Keep only the apps you use. It is in the Menu.', 'tap .end [data-do=menu]'],
      ['Tap an app to hide it. Its data stays.', 'tap .menu [data-do="app:shopping"], .menu [data-do=choose]'],
      ['Turn it back on here any time.', 'look .menu [data-do="app:shopping"], .hn-choices [data-app=shopping]'],
    ] },
    { id: 'hub-find', title: 'Find anything', steps: [
      ['Search looks through every app at once.', 'tap .end [data-do=search]'],
      ['Type a word and tap a result to go straight there.', 'type #hn-s-input | attendance', 'look .hn-result'],
    ] },
  ],
});
// Procrastination Tracker.
(function () {
  // The practice copy skips the start-up animation.
  if (window !== window.top && window.name.startsWith('hub-demo:')) sessionStorage.setItem('phub_booted', 'true');

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (_) { return []; } };
  const show = (id, title, type, done, total, extra) => ({
    id, title, type, status: 'watching', totalEpisodes: total,
    watchedEpisodes: Array.from({ length: done }, (_, i) => 's0_' + (i + 1)),
    seasons: [{ id: 's1', name: 'Season 1', episodes: Array.from({ length: total }, (_, i) => ({ number: i + 1, title: 'Episode ' + (i + 1) })) }],
    arcs: [], themeStyles: {}, moodTags: [], scheduledDay: null, addedDate: '2026-12-20', notes: '', timerMinutes: 0, _episodesRenumbered: true, ...extra,
  });

  window.hubDemos.add({
    id: 'proc', file: 'Procrastination-Hub.html', name: 'Breaks', color: '#00e5ff', title: '#bottom-nav > .app-brand, #app-main .app-brand', offer: '#app-main .dash-block ~ .dash-block', inside: true,
    fresh: () => !read('phub_library').length && !read('phub_tasks').length && !Object.keys(read('phub_schedule')).length,
    data: () => ({
      phub_library: [
        show('lantern-harbor', 'Lantern Harbor', 'anime', 4, 12, { moodTags: ['cozy', 'slow-burn'], lastActivityAt: '2027-01-13T21:10:00' }),
        show('night-shift-diner', 'Night Shift Diner', 'show', 2, 8, { moodTags: ['comedy'], addedDate: '2027-01-02' }),
        show('paper-comet', 'Paper Comet', 'anime', 9, 24, { moodTags: ['hype', 'action'], addedDate: '2027-01-05' }),
      ],
      // Ten minutes of today's free hour are left.
      phub_budget: { dailyHours: 4, usedMinutes: 50, resetDate: '2027-01-14' },
      phub_lock_v1: { date: '2027-01-14', cyclesDone: 0, procMinUsed: [], unlockedAt: null, goalUnlockGranted: false, goalMinsUsed: 0, bonusUnlockGranted: false, bonusMinsUsed: 0, freeHourMinsUsed: 50, situation: 0 },
      todosState_v4: { todayStats: { date: 'Thu Jan 14 2027', studied: 4500 } },
      phub_settings: { muted: true }, phub_gate_v1: { set: '2027-01-01', study: 2.5, brk: 60, free: 60 },
      phub_kb_hint_shown: '1', phub_clean_activity_ts_v1: 'true', phub_fix_sched_epkey_v1: 'true',
    }),
    list: [
      { id: 'proc-track', title: 'Track a show', steps: [
        ['Your library keeps each show and where you stopped.', 'tap .bn-item[data-section="library"]', 'look .library-card ~ Lantern Harbor'],
        ['Open a show to see every episode.', 'tap .library-card ~ Lantern Harbor'],
        ['Tap an episode to mark it watched. Your progress updates.', 'tap .ep-tile:not(.watched)', 'look .detail-progress-label']] },
      { id: 'proc-time', title: 'Time your watching', steps: [
        ['Open what you want to watch.', 'tap .bn-item[data-section="library"]', 'tap .library-card ~ Lantern Harbor'],
        ['Start a session, so your time is counted.', 'tap #detail-timer-btn', 'look #session-overlay-time', 'wait 900'],
        ['Stop when you finish. That time comes out of your break.', 'tap #session-overlay-stop-btn']] },
      { id: 'proc-lock', title: 'Your break limit', steps: [
        ['You get one free hour a day. 50 minutes are gone.', 'tap .bn-item[data-section="library"]', 'tap .library-card ~ Lantern Harbor'],
        ['Log 10 more minutes.', 'tap #detail-manual-log-toggle', 'type #detail-manual-mins | 10', 'tap #detail-manual-log-save'],
        ['The hour is up. Study to earn more.', 'look #sg-rule-1']] },
      { id: 'proc-mood', title: 'Pick by mood', steps: [
        ['Not sure what to watch? Ask from the front page.', 'tap #mw-start-btn'],
        ['Choose how you feel right now.', 'tap .mood-pill ~ cozy'],
        ['You get one show from your own list to open.', 'look .mood-result-card']] },
    ],
  });
})();
// Rituals. Four weeks of made-up ticks, seen on a Thursday evening.
(function () {
  const sample = () => {
    const made = '2026-12-10', every = { type: 'days', days: [0, 1, 2, 3, 4, 5, 6] };
    const ritual = (id, name, emoji, color, category, times, schedule = every) =>
      ({ id, name, emoji, color, category, times, schedule, checklist: [], notes: '', paused: false, created: made });
    const routines = [
      ritual('face', 'Face wash', '🧼', '#e8a0a8', 'body', ['dawn', 'night']),
      ritual('vit', 'Vitamins', '💊', '#9ec5a0', 'health', ['morning']),
      ritual('walk', 'Evening walk', '🚶', '#d9b26f', 'health', ['evening']),
      ritual('plant', 'Water plants', '🪴', '#8fb8c9', 'home', ['evening'], { type: 'days', days: [1, 4] }),
    ];
    const log = {};
    for (let n = 28; n >= 0; n--) {
      const d = new Date(2027, 0, 14 - n, 12), date = d.toISOString().slice(0, 10), day = {};
      routines.forEach((r, k) => {
        if (r.schedule.days.indexOf(d.getDay()) === -1) return;
        r.times.forEach((part, i) => {
          // Today only the two early windows are answered.
          if (!n && part !== 'dawn' && part !== 'morning') return;
          const missed = (r.id === 'face' && (n === 9 || n === 17)) || (r.id === 'vit' && n === 12) || (r.id === 'walk' && n === 21);
          day[r.id + '|' + i] = { s: missed ? 'miss' : 'done', at: new Date(2027, 0, 14 - n, part === 'night' ? 22 : part === 'evening' ? 18 : 8, 10 + k).getTime() };
        });
      });
      log[date] = day;
    }
    return { rituals_v1: { routines, log } };
  };

  window.hubDemos.add({
    id: 'rituals', file: 'rituals-tracker.html', name: 'Daily', color: '#fc947e', title: '.brand h1', offer: '.main > .enter',
    fresh: () => {
      try {
        const d = JSON.parse(localStorage.getItem('rituals_v1')) || {};
        return !(d.routines || []).length && !Object.keys(d.log || {}).length;
      } catch (_) { return true; }
    },
    data: sample,
    list: [
      { id: 'rituals-day', title: 'Tick things off', steps: [
        ['Things you repeat are grouped by the part of day they belong to.', 'look .bucket.live .bucket-head'],
        ['Tap the tick once it is done. Undo appears right away.', 'tap .bucket.live [data-key="walk|0"] [data-act="toggle"]', 'look .toast'],
        ['Days kept in a row build a streak.', 'look [data-key="walk|0"] .streak']] },
      { id: 'rituals-marks', title: 'Missed or skipped', steps: [
        ['The cross records that you did not do it, which ends the streak.', 'tap [data-key="plant|0"] [data-act="cross"]', 'look [data-key="plant|0"] .slot-meta'],
        ['Does it not apply today? Open the menu and skip it.', 'tap [data-key="face|1"] [data-act="menu"]', 'tap [data-key="face|1"] [data-act="skip"]'],
        ['A skip is neutral, so your streak stays safe.', 'look [data-key="face|1"] .slot-meta']] },
      { id: 'rituals-new', title: 'Add a ritual', steps: [
        ['Add anything you repeat, like skin care.', 'tap [data-tab="routines"]', 'tap .page-head [data-act="new"]', 'type #f-name | Face serum'],
        ['Pick when you do it.', 'tap [data-part="night"]'],
        ['Save it, and it joins your list.', 'tap .sheet [data-save]', 'look .rcard ~ Face serum']] },
      { id: 'rituals-insights', title: 'See your progress', steps: [
        ['Progress shows how everything is going, on one page.', 'tap [data-tab="progress"]', 'look .kpis'],
        ['Each one has its streak, its best and this month.', 'look .scard-nums'],
        ['The squares are the last four weeks, so gaps stand out.', 'look .strip']] },
    ],
  });
})();
// Budget. A made-up January, seen on the 14th.
(function () {
  // The title is a block, so it makes room for the D on its own line.
  const css = document.createElement('style');
  css.textContent = '.header-text h1:has(+.hd-d){display:inline-block;vertical-align:middle}.header-text .hd-d~span{display:block}';
  document.head.append(css);

  const sample = () => {
    const at = (day, hour) => new Date(2027, 0, day, hour).getTime();
    const date = (day) => '2027-01-' + String(day).padStart(2, '0');
    const expenses = [];
    const spend = (day, amt, cat, note, extra) => expenses.push({ id: 'e' + expenses.length, amt, cat, note, date: date(day), ts: at(day, 13), ...extra });
    for (let d = 1; d <= 13; d++) {
      spend(d, 80, 'food', 'Lunch', { usualId: 'lunch' });
      spend(d, [30, 60, 45, 90][d % 4], d % 3 ? 'travel' : 'food', d % 3 ? 'auto' : 'snacks');
    }
    spend(3, 420, 'shopping', 'T-shirt');
    spend(5, 119, 'fun', 'Spotify', { subId: 'music', subYM: '2027-01' });
    spend(14, 15, 'food', 'Chai', { usualId: 'chai' });
    const item = (id, text, price, extra) => ({ id, text, price, done: false, addedAt: at(12, 10), kind: 'shop', date: null, ...extra });
    return {
      budget_v1: {
        months: { '2027-01': { income: 9000, savePct: 20 } }, savePct: 20, expenses, migrated: true,
        usuals: [{ id: 'lunch', name: 'Lunch', amt: 80, cat: 'food', emoji: '🍛', daily: true }, { id: 'chai', name: 'Chai', amt: 15, cat: 'food', emoji: '☕', daily: false }],
        subs: [{ id: 'music', name: 'Spotify', amt: 119, cat: 'fun', day: 5, startYM: '2027-01' }, { id: 'phone', name: 'Phone plan', amt: 299, cat: 'bills', day: 20, startYM: '2027-01' }],
        goals: [{ id: 'buds', name: 'Headphones', emoji: '🎧', target: 2000, saved: 600, date: '2027-03-31', createdAt: at(2, 10) }],
      },
      shopping_list_v1: [item('soap', 'Soap', 45), item('pens', 'Pens', 30), item('shoes', 'Running shoes', 1800, { kind: 'wish' })],
    };
  };

  window.hubDemos.add({
    id: 'shopping', file: 'Shopping-List.html', name: 'Money', color: '#f2b84b', title: '.header-text h1', offer: '.tabs',
    fresh: () => {
      try {
        const b = JSON.parse(localStorage.getItem('budget_v1')) || {}, items = JSON.parse(localStorage.getItem('shopping_list_v1')) || [];
        return !items.length && !b.ef && !Object.keys(b.months || {}).length
          && !['expenses', 'usuals', 'goals', 'subs', 'incomes', 'owed', 'plans'].some((k) => (b[k] || []).length);
      } catch (_) { return true; }
    },
    data: sample,
    list: [
      { id: 'shopping-today', title: 'Money for today', steps: [
        ['This is what you can still spend today.', 'look .hero-num'],
        ['Open the working to see how that number is reached.', 'tap .how summary'],
        ['Savings come off first. Lunch and bills are set aside too.', 'look .how-rows']] },
      { id: 'shopping-log', title: 'Log spending', steps: [
        ['Type what you bought and the price, then tap Log.', 'type #qaText | auto 40', 'tap .qa-row .btn'],
        ['Today\'s number drops as soon as you log.', 'look .hero-num'],
        ['Lunch is already set aside, so one tap leaves that number unchanged.', 'tap .usual ~ Lunch', 'look .hero-num']] },
      { id: 'shopping-list', title: 'Shopping list', steps: [
        ['Add what to buy, with a price.', 'tap .tab ~ List', 'type #addInput | Pens', 'type #addPrice | 60', 'tap .add-row .btn'],
        ['Tick it once bought. It is logged as spending.', 'tap .row ~ Pens'],
        ['It shows under Today.', 'tap .tab ~ Today', 'wait 900']] },
      { id: 'shopping-goals', title: 'Save for a goal', steps: [
        ['A goal shows how much to save each month to reach it.', 'tap .tab ~ Goals', 'look .goal-meta'],
        ['Move some of your savings into it.', 'tap .goal-actions .btn ~ Add money', 'type .sheet input[name="amt"] | 500', 'tap .sheet [type="submit"]'],
        ['The bar shows how close you are.', 'look .goal-nums']] },
    ],
  });
})();
// Zen Garden. These demos show only the sleep habit.
(function () {
  // The page opens on its first habit, so the practice copy switches to sleep and drops the other tab.
  if (window !== window.top && window.name.startsWith('hub-demo:') && !(window.HUB_DEMO && window.HUB_DEMO.trial)) addEventListener('DOMContentLoaded', () => {
    if (typeof switchHabit !== 'function') return;
    const css = document.createElement('style');
    css.textContent = '.habit-slot:first-child{display:none!important}';
    document.head.append(css);
    switchHabit('sleep');
  });

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };
  const used = (d) => ['days', 'skipped'].some((k) => Object.keys(d[k] || {}).length) || Object.values(d.journal || {}).some(Boolean);

  window.hubDemos.add({
    id: 'zen', file: 'zen-garden-tracker.html', name: 'Daily', color: '#fc947e', title: '.logo-text h1', offer: '.streak-banner', inside: true,
    fresh: () => !used(read('zen_garden_data')) && !used(read('zen_sleep_data')),
    data: () => ({
      zen_sleep_data: {
        days: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 13].map((n) => ['2027-01-' + String(n).padStart(2, '0'), true])),
        skipped: { '2027-01-08': true },
        journal: { '2027-01-06': 'Lights out early. Woke before the alarm.' },
        startDate: '2027-01-01',
        limit: 7,
      },
      zen_rules_v1: { since: '2027-01-01', enabled: true },
    }),
    list: [
      { id: 'zen-log', title: 'Log your sleep', steps: [
        ['Each day, log whether you kept your sleep to seven hours or less.', 'look .btn-group', 'tap .today-btn'],
        ['Your streak grows by one for every day in a row.', 'look .streak-banner', 'wait 1200'],
        ['The week bars show which days you kept.', 'look #zen-card-rhythm', 'wait 800']] },
      { id: 'zen-breaks', title: 'Earn break time', steps: [
        ['Good streaks give you more break time in Breaks.', 'look .zen-breaks'],
        ['Every third day in a row adds 30 free minutes that day.', 'tap .today-btn', 'look .zen-breaks'],
        ['Every seventh gives two hours. Three missed days in a row cost 30 minutes.', 'look .zen-breaks', 'wait 1000']] },
      { id: 'zen-fix', title: 'Fix a day', steps: [
        ['Forgot to log a day? Tap it on the calendar.', 'tap .cal-day[data-date="2027-01-11"]'],
        ['Choose what happened. You can also clear a wrong entry here.', 'tap .popup-btn.tend'],
        ['Your streak is counted again with that day included.', 'look .streak-banner', 'wait 1200']] },
      { id: 'zen-note', title: 'Keep notes', steps: [
        ['Write what helped you wake up, or what kept you up.', 'type .journal-textarea | Phone stayed outside the bedroom.'],
        ['Log the day, and a dot marks your note on the calendar.', 'tap .today-btn', 'look .cal-day.today', 'wait 1500']] },
    ],
  });
})();
(function(){
// Made-up student for the practice copy. The clock there always starts on Wednesday 13 January 2027, 10:00.
const DEMO_NOW='2027-01-13T10:00:00'
function demoData(){
 const at=(d,t)=>new Date(d+'T'+t+':00').getTime(),iso=(d,t)=>new Date(at(d,t)).toISOString()
 const task=(id,title,code,more={})=>({id,task:title,subject:code,subjectId:code==='Other'?null:'s-'+code.toLowerCase(),completed:false,priority:'Medium',createdAt:iso('2027-01-08','08:00'),dueDate:null,estimatedMinutes:30,accumulatedSeconds:0,...more})
 const block=(id,time,activity,type,more={})=>({id,time,activity,type,...more}),lecture=(id,time,code)=>block(id,time,code,'class',{classType:'L'})
 const session=(id,code,d,t,min)=>({id,subject:code,subjectId:'s-'+code.toLowerCase(),start:at(d,t),durationSec:min*60,source:'timer',createdAt:at(d,t)})
 const card=(id,front,back,more={})=>({id,front,back,ef:2.5,interval:0,reps:0,lapses:0,due:at('2027-01-13','00:00'),createdAt:1,...more})
 const parts=(id,list)=>list.map(([label,weight,scored=null,total=null],i)=>({id:id*10+i,label,weight,scored,total}))
 const course=(id,name,credits,list,more={})=>({id,name,credits,grade:'',reappear:false,reappearMode:false,chancesUsed:0,chancesTotal:5,locked:false,difficulty:3,plannedRetake:null,components:parts(id,list),...more})
 const theory=(att,ca,mte,ete)=>[['Attendance',5,...att],['CA',25,...ca],['Mid Term',20,...mte],['End Term',50,...ete]]
 const roll=(id,name,present,total)=>({id,name,present,total,goal:75,currentPresent:present,currentTotal:total,futureTotal:0,history:[]})
 return{
  study_subjects_v1:[{id:'s-cse205',code:'CSE205',name:'Data Structures',weeklyHours:6,credits:4,type:'theory'},{id:'s-mth174',code:'MTH174',name:'Engineering Maths',weeklyHours:5,credits:4,type:'theory'},{id:'s-phy110',code:'PHY110',name:'Physics',weeklyHours:3,credits:3,type:'theory_practical'}],
  settings_v4:{dailyGoal:4,dailyGoalByDay:{0:4,1:4,2:4,3:4,4:4,5:4,6:4},planning:{start:'08:00',end:'22:00'}},
  study_ledger_meta_v1:{v:1,week:'2027-01-11'},study_task_prefs_v1:{hintSeen:true},study_demos_v1:{v:1,seen:{},shut:{all:1}},
  scheduleState_v4:{currentDay:'wednesday',slotsByDay:{
   monday:[lecture('m1','09:00-10:00','CSE205'),lecture('m2','11:00-12:00','MTH174'),block('m3','18:00-19:00','CSE205','study')],
   tuesday:[lecture('u1','10:00-11:00','PHY110'),block('u2','17:00-18:00','MTH174','study')],
   wednesday:[lecture('w1','09:00-10:00','CSE205'),lecture('w2','11:00-12:00','MTH174'),block('w3','14:00-16:00','PHY110','class',{classType:'P'}),block('w4','18:00-19:00','CSE205','study')],
   thursday:[lecture('t1','09:00-10:00','MTH174'),block('t2','17:00-18:00','PHY110','study')],
   friday:[lecture('f1','09:00-10:00','PHY110'),lecture('f2','10:00-11:00','CSE205')]}},
  study_term_v1:{current:'t',terms:[{id:'t',name:'Spring',start:'2027-01-04',end:'2027-04-30',holidays:[],overrides:[]}]},
  attendanceState_v1:{subjects:[roll(1,'CSE205: Data Structures',18,22),roll(2,'MTH174: Engineering Maths',14,20),roll(3,'PHY110: Physics',9,10)],timetable:{},dayLog:{},makeups:{}},
  todosState_v4:{todos:[task(1,'Linked list practice','CSE205',{dueDate:'2027-01-13',priority:'High',estimatedMinutes:45}),task(2,'Matrices worksheet','MTH174',{dueDate:'2027-01-14',estimatedMinutes:60}),task(3,'Physics lab file','PHY110',{dueDate:'2027-01-11'}),task(4,'Read chapter 3','CSE205'),task(5,'Return library book','Other',{kind:'other'})]},
  exams_v1:[{id:21,subject:'MTH174',subjectId:'s-mth174',name:'Mid Term (Theory)',date:'2027-01-25',time:'10:00',cat:'regular',kind:'mid',mode:'theory',v:2,topics:[{id:'x1',name:'Matrices',done:true},{id:'x2',name:'Eigenvalues',done:false,confidence:'low'}]},{id:22,subject:'CSE205',subjectId:'s-cse205',name:'CA 1',date:'2027-01-19',time:null,cat:'regular',kind:'ca1',mode:null,v:2,topics:[]}],
  marksState_v1:{semesters:[{id:1,name:'Term 1',targetSGPA:null,subjects:[course(11,'CSE101: Programming',4,theory([5,5],[20,25],[14,20],[36,50])),course(12,'MTH165: Maths',4,theory([5,5],[15,25],[9,20],[24,50])),course(13,'CHE110: Environment',2,theory([5,5],[20,25],[14,20],[36,50]),{grade:'A'})]},
   {id:2,name:'Term 2',targetSGPA:null,subjects:[course(21,'CSE205: Data Structures',4,theory([5,5],[20,25],[],[])),course(22,'MTH174: Engineering Maths',4,theory([4,5],[14,25],[],[])),course(23,'PHY110: Physics',3,[['Attendance',5,5,5],['CA',20,16,20],['Mid Term',15],['End Term',35],['Practical End Term',25]])]}],improveThreshold:7},
  studypro_v7_srs:{CSE205:{c1:card('c1','What does LIFO mean?','Last in, first out'),c2:card('c2','Time to push on a stack?','O(1)',{interval:6,reps:2,lastAt:at('2027-01-07','10:00')}),c4:card('c4','Which traversal sorts a BST?','Inorder')},MTH174:{c3:card('c3','Rank of a 3×3 identity matrix?','3')}},
  study_reviews_v1:{v:1,rows:[{id:'r1',cardId:'c2',runId:'n1',at:at('2027-01-07','10:00'),rating:3,ms:4000}],runs:[]},
  study_sessions_v1:[session('s1','CSE205','2027-01-11','18:00',55),session('s2','MTH174','2027-01-12','17:00',50),session('s3','CSE205','2027-01-13','08:00',42),session('s4','PHY110','2027-01-07','17:00',45),session('s5','CSE205','2027-01-08','18:00',60),session('s6','MTH174','2027-01-06','19:00',35)],
  quickNotes_v1:[{id:31,text:'Ask about AVL rotations',subject:'CSE205',subjectId:'s-cse205',createdAt:iso('2027-01-12','14:35')}],
  studypro_v7_deadlines:[{id:'d1',label:'Physics report',subject:'PHY110',date:'2027-01-20'}],
  distractions_v1:{count:0,date:'2027-01-13',log:[]},dailyReviews_v1:[]
 }
}
/* ── SAMPLE DATA ──
   All six apps with made-up data, joined together. Each app runs in the same practice copy as the demos.
   This page carries the data from one app to the next and forgets it on closing. */
(function () {
  'use strict';
  const D = window.hubDemos, DAY = 86400000, STUDY = 'Study-Schedule-Pro.html', HUB = 'index.html';
  if (window !== window.top && window.name.startsWith('hub-demo:')) return;
  const two = (n) => String(n).padStart(2, '0'), ymd = (d) => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());

  // Moves every date in the demos' data, so that their day becomes today.
  const move = (data, from) => {
    const now = new Date(), days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.parse(from)) / DAY), month = ymd(now).slice(0, 7);
    const day = (y, m, d) => ymd(new Date(+y, m - 1, +d + days, 12));
    return JSON.parse(JSON.stringify(data)
      .replace(/\b(20\d\d)-(\d\d)-(\d\d)/g, (_, y, m, d) => day(y, m, d))
      .replace(/"20\d\d-\d\d"/g, '"' + month + '"')
      .replace(/\b1[78]\d{11}\b/g, (t) => +t + days * DAY));
  };

  // Breaks gets a week of plans, one finished and one dropped title, and a log, so none of its sections open empty.
  const fillBreaks = (proc, now) => {
    const on = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); }, [harbor, diner, comet] = proc.phub_library;
    const plan = (x, eps, win) => ({ id: x.id, title: x.title, type: x.type, eps, win });
    const kept = (id, title, type, n, more) => ({ ...JSON.parse(JSON.stringify(harbor)), id, title, type, totalEpisodes: n.of, watchedEpisodes: Array.from({ length: n.done }, (_, i) => 's0_' + (i + 1)), seasons: [{ id: 's1', name: 'Season 1', episodes: Array.from({ length: n.of }, (_, i) => ({ number: i + 1, title: 'Episode ' + (i + 1) })) }], addedDate: on(-20), ...more });
    proc.phub_library.push(
      kept('tin-can-orbit', 'Tin Can Orbit', 'show', { done: 6, of: 6 }, { status: 'completed', moodTags: ['cozy'], completedDate: on(-3) }),
      kept('glass-detective', 'Glass Detective', 'show', { done: 3, of: 10 }, { status: 'graveyard', moodTags: [], graveyardDate: on(-5), dropReason: 'lost-interest' }));
    proc.phub_schedule = { [on(0)]: [plan(harbor, 'Ep. 5', 'evening')], [on(1)]: [plan(comet, 'Ep. 10', 'evening')], [on(3)]: [plan(diner, 'Ep. 3', 'night')], [on(5)]: [plan(harbor, 'Ep. 6', 'evening')] };
    proc.phub_log = [[-1, '21:10', 'Watched ep 4 of Lantern Harbor'], [-1, '20:45', 'Started a session on Lantern Harbor'], [-2, '22:05', 'Watched ep 9 of Paper Comet'], [-3, '21:30', 'Completed Tin Can Orbit'], [-5, '19:20', 'Dropped Glass Detective for now']]
      .map(([n, t, text], i) => ({ id: 'log-s' + i, timestamp: on(n) + 'T' + t + ':00Z', text }));
  };

  const sampleData = () => {
    const of = (file) => move(D.apps[file].data(), '2027-01-14'), tidy = move(demoData(), '2027-01-13');
    const now = new Date(), today = ymd(now), names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const proc = of('Procrastination-Hub.html'), money = of('Shopping-List.html'), hub = of(HUB);
    delete proc.todosState_v4;
    proc.phub_budget.usedMinutes = proc.phub_lock_v1.freeHourMinsUsed = 20;
    fillBreaks(proc, now);

    // A ritual on fixed weekdays turns with the moved dates. The data was written on a Thursday.
    const care = of('rituals-tracker.html');
    for (const r of care.rituals_v1.routines) if (r.schedule.days) r.schedule.days = r.schedule.days.map((d) => (d + now.getDay() + 3) % 7);
    // The offer of another card timing waits for the person's own cards.
    tidy.settings_v4.cards = { offered: true };

    // The timetable turns with the week, so today holds the demo's Wednesday.
    const turn = (now.getDay() - 3 + 7) % 7, slots = tidy.scheduleState_v4.slotsByDay;
    tidy.scheduleState_v4 = { currentDay: names[now.getDay()], slotsByDay: Object.fromEntries(Object.entries(slots).map(([d, list]) => [names[(names.indexOf(d) + turn) % 7], list])) };
    const monday = new Date(now); monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
    tidy.study_ledger_meta_v1.week = ymd(monday);
    tidy.study_sessions_v1 = tidy.study_sessions_v1.filter((s) => s.start + s.durationSec * 1000 < now.getTime());
    const studied = tidy.study_sessions_v1.filter((s) => ymd(new Date(s.start)) === today).reduce((a, s) => a + s.durationSec, 0);
    tidy.todosState_v4.todayStats = { date: now.toDateString(), studied };
    // Breaks already earned by today's study are saved up, so nothing asks about them.
    const earned = Math.floor(studied / 9000);
    Object.assign(proc.phub_lock_v1, { cyclesDone: earned, procMinUsed: Array(earned).fill(0), ...(earned && { s1Choice: 'take' }) });

    // Spending may reach into last month. That month then has an income too.
    const income = Object.values(money.budget_v1.months)[0];
    money.budget_v1.months = Object.fromEntries([today, ...money.budget_v1.expenses.map((x) => x.date)].map((d) => [d.slice(0, 7), income]));

    return {
      ...of('zen-garden-tracker.html'), ...care, ...proc, ...money, ...tidy,
      zen_garden_data: { ...hub.zen_garden_data, skipped: {}, journal: {}, name: 'Read 20 pages', startDate: Object.keys(hub.zen_garden_data.days).sort()[0] },
      hub_apps_v1: { v: 1, hidden: [] },
      study_demos_v1: { v: 1, hello: 1, seen: {}, shut: { app: 1, hub: 1, proc: 1, zen: 1, rituals: 1, shopping: 1 } },
    };
  };

  // Opening an app or a demo saves settings. Only things a person entered count as their own.
  const unused = (file) => {
    if (file !== STUDY) return !D.apps[file].fresh || D.apps[file].fresh();
    return window.hubTidyEmpty();
  };
  const files = () => [STUDY, ...Object.keys(D.apps).filter((x) => x !== HUB && x !== STUDY)];
  const empty = () => files().every(unused);

  // The apps that keep their sample until a person starts their own in each one.
  const KEY = 'study_demos_v1', stored = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const SEEN = 'hub_sample_seen', tried = () => { try { return !!sessionStorage.getItem(SEEN); } catch (_) { return false; } };
  const cardOf = (file) => [...document.querySelectorAll('.card[href]')].find((c) => c.getAttribute('href') === file && c.offsetParent);
  const rest = () => {
    const list = stored().sample;
    return Array.isArray(list) ? files().filter((x) => list.includes(x) && cardOf(x) && unused(x)) : [];
  };
  const keep = (list) => {
    const { sample, ...v } = stored();
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, seen: {}, shut: {}, ...v, ...(list.length ? { sample: list } : {}) })); } catch (_) {}
    offer();
  };
  const openApp = (href) => (window.hubOpen || ((h) => { location.href = h; }))(href);

  // Without a file this is the look around all apps. With one it is that app's sample, reached from the person's own Hub.
  // A reload comes back to the same app of the sample, with the changes made in it. Closing the tab ends that.
  const OPEN = 'hub_sample_open';
  const left = () => { try { const v = JSON.parse(sessionStorage.getItem(OPEN)); return v && v.at ? v : null; } catch (_) { return null; } };

  // The bar takes the colour of the app's logo.
  const COLOR = { [STUDY]: '#45d09e', 'Procrastination-Hub.html': '#35c6ef', 'zen-garden-tracker.html': '#fc947e', 'rituals-tracker.html': '#fc947e', 'Shopping-List.html': '#fabb41' };
  // With tour, the Hub's tour plays first.
  D.trial = async (from, back, tour) => {
    const alone = typeof from === 'string' && !!from;
    if (document.querySelector('.hd-trial')) return;
    const el = document.createElement('dialog'), opener = document.activeElement;
    const kept = new Map(Object.entries(back ? back.data : sampleData()).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
    let f = null, run = 0, timer = 0, at = HUB;
    el.className = 'hd-sheet hd-trial';
    el.setAttribute('aria-label', 'Apps with sample data');
    el.innerHTML = `<header><p><b>Sample data</b> <span>Nothing is saved</span></p><button type="button" data-home hidden><span aria-hidden="true">‹</span> All apps</button><button type="button" class="main" data-shut>Start my own</button></header>
      <div class="hd-stage"><p role="status"></p></div><i></i>`;
    const stage = el.querySelector('.hd-stage'), word = stage.querySelector('p'), home = el.querySelector('[data-home]');
    const show = async (href) => {
      const [file, hash = ''] = href.split('#'), mine = ++run, study = file === STUDY;
      clearTimeout(timer);
      stage.classList.remove('ready');
      el.style.setProperty('--hd', COLOR[file] || '#8fb4ff');
      word.textContent = 'Opening…';
      if (f) f.remove();
      f = null;
      const text = await D.pageText(file, true);
      if (mine !== run || !el.isConnected) return;
      if (!text) { word.textContent = 'This app did not open. Close and try again.'; return; }
      const seed = JSON.stringify({ now: Date.now(), data: Object.fromEntries(kept), trial: true, tour: !!tour && file === HUB, file, hash, hide: '#hub-signin,#hub-sample,.tsync-hubdot,.tsync-navdot,.tpush-navbell,[data-tsync-baked],[data-tpush-baked]' });
      f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-forms');
      f.title = 'App with sample data';
      f.name = (study ? 'tidy-demo:' : 'hub-demo:') + seed;
      // The copy reaches the bottom of the screen and leaves the same room for the home bar as the installed app.
      const room = Math.max(0, el.querySelector('i').offsetHeight - (study ? 18 : 0));
      f.srcdoc = text.replace(/env\(safe-area-inset-bottom[^()]*\)/g, room + 'px').replace(/env\(safe-area-inset-[a-z]+[^()]*\)/g, '0px');
      home.hidden = file === HUB || (alone && [...document.querySelectorAll('.card[href]')].filter((c) => c.offsetParent).length < 2);
      at = file;
      note();
      stage.append(f);
      timer = setTimeout(() => { word.textContent = 'This app did not open. Close and try again.'; }, 20000);
    };
    const hear = (e) => {
      if (!f || e.source !== f.contentWindow || !e.data) return;
      const m = e.data.hubDemo || e.data.tidyDemo;
      if (!m) return;
      if (m.ready) { clearTimeout(timer); stage.classList.add('ready'); f.focus({ preventScroll: true }); }
      if (m.page) { const from = f; D.pageText(at, !!m.page.menu).then((text) => { if (from === f) from.contentWindow.postMessage({ samplePage: { text } }, '*'); }); }
      if (m.toured) { tour = false; D.toured = true; }
      if (m.set) { if (m.set[1] === null) kept.delete(m.set[0]); else kept.set(m.set[0], m.set[1]); }
      if (m.go) {
        const [path, hash] = m.go.replace(/^\.\//, '').split('#'), file = path.split('?')[0];
        if (!D.apps[file] && file !== STUDY) return;
        if (alone && file === HUB) { close(); return; }
        if (alone && !rest().includes(file)) { close(); openApp(m.go); return; }
        show(file + (hash ? '#' + hash : ''));
      }
    };
    function note() { try { sessionStorage.setItem(OPEN, JSON.stringify({ at, alone, data: Object.fromEntries(kept) })); } catch (_) {} }
    const close = () => {
      removeEventListener('pagehide', note);
      try { sessionStorage.removeItem(OPEN); } catch (_) {}
      clearTimeout(timer); run++; removeEventListener('message', hear);
      el.close(); el.remove();
      if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
    };
    addEventListener('message', hear);
    addEventListener('pagehide', note);
    el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    // In an app this starts the person's own copy of it, and the other apps keep their sample. On the Hub it starts all of them.
    el.querySelector('[data-shut]').onclick = () => {
      try { sessionStorage.setItem(SEEN, '1'); } catch (_) {}
      const file = at, others = file === HUB ? [] : (alone ? rest() : files().filter((x) => cardOf(x) && unused(x))).filter((x) => x !== file);
      close();
      keep(others);
      if (file !== HUB) openApp(file);
    };
    home.onclick = () => { if (alone) close(); else show(HUB); };
    document.body.append(el);
    el.showModal();
    show(back ? back.at : alone ? from : HUB);
  };

  // The Hub offers the sample to a new person. A link that ends in #sample opens it for anyone.
  // An app that is still empty offers its own sample. The strip goes once the person enters something.
  D.strip = (app) => {
    const old = document.querySelector('.hd-try'), at = app.offer && [...document.querySelectorAll(app.offer)].find((e) => e.getClientRects().length && !e.matches('.hd-try'));
    if (!at || !window.hubSample || !unused(app.file)) { if (old) old.remove(); return; }
    if (old && old.nextElementSibling === at) return;
    if (old) old.remove();
    const b = document.createElement('div');
    const seen = tried();
    b.className = 'hd-try' + (seen ? ' seen' : '');
    b.style.setProperty('--hd', app.color);
    b.innerHTML = seen ? '<button type="button">See the sample again</button>' : '<p>New here? Look around with made-up data first.</p><button type="button">Try with sample data</button>';
    b.querySelector('button').onclick = () => window.hubSample();
    at.before(b);
  };

  if ((location.pathname.split('/').pop() || HUB) !== HUB) return;
  let undo = null;
  function offer() {
    const b = document.getElementById('hub-sample');
    if (!b) return;
    const on = rest(), first = document.querySelector('.card[href]') && [...document.querySelectorAll('.card[href]')].find((c) => c.offsetParent), seen = tried();
    document.querySelectorAll('.card[href]').forEach((c) => c.classList.toggle('is-sample', on.includes(c.getAttribute('href'))));
    b.hidden = !on.length && !undo && !empty();
    const draw = (text, ...buttons) => {
      if (b.textContent === text + buttons.map((x) => x[0]).join('')) return;
      const p = document.createElement('p'), row = document.createElement('span');
      p.textContent = text;
      buttons.forEach(([label, mark, run]) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.setAttribute('data-' + mark, ''); x.onclick = run; row.append(x); });
      b.replaceChildren(p, row);
    };
    b.dataset.k = on.length || undo ? 'sample' : 'new';
    if (on.length) {
      draw(`Sample data is still on in ${on.length} app${on.length > 1 ? 's' : ''}. Open one and tap Start my own when you are ready.`, ...(files().some((x) => cardOf(x) && unused(x) && !on.includes(x)) ? [['Try every app', 'again', () => D.trial()]] : []), ['Turn off all samples', 'off', () => { undo = on; keep([]); b.querySelector('button').focus(); }]);
    } else if (undo) {
      const back = undo;
      draw('Sample data is off in every app.', ['Undo', 'undo', () => { undo = null; keep(back); }]);
    } else if (seen && first) {
      draw('Your own apps are empty and ready. Tap any app to start.', ['See the sample again', 'again', () => D.trial()], ['Start with ' + first.querySelector('.c-title').textContent.trim(), 'begin', () => first.click()]);
    } else draw('New here? Look around with made-up data first.', ['Try with sample data', 'try', () => D.trial()]);
  }

  // The Hub offers the sample to a new person. #sample opens it for anyone, and #sample=file opens one app that still has it.
  if ((location.pathname.split('/').pop() || HUB) !== HUB) return;
  const asked = () => {
    const [, file] = location.hash.match(/^#sample(?:=(.+))?$/) || [null, null];
    if (file === null) {
      const was = left();
      if (was && !document.querySelector('.hd-trial')) D.trial(was.alone ? was.at : '', was);
      return;
    }
    history.replaceState(history.state, '', location.pathname + location.search);
    if (!file) { D.trial('', null, !stored().shut?.hub); return; }
    if (rest().includes(file.split('#')[0])) { D.trial(file); return; }
    if (files().includes(file.split('#')[0])) { keep(rest()); openApp(file); }
  };
  const ready = () => {
    offer();
    asked();
    addEventListener('hashchange', asked);
    for (const e of ['focus', 'pageshow', 'storage']) addEventListener(e, () => offer());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
})();
window.hubDemos.begin();
