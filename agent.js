/* ── RAVEL AGENT · THE CHAT BOX AND THE AI BARS ──
   A request goes to the server, which holds the AI key. The AI answers with a draft.
   A card shows the draft with every field open to change. Nothing is saved before the person confirms it. */
(function () {
  'use strict';
  const C = window.RavelAgentCore, PREFS = 'ravel_agent_v1', TURNS = 5;
  if (!C || (window !== window.top && /^(hub-demo:|ravel-agent-study)/.test(window.name))) return;

  const prefs = () => { try { return JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch { return {}; } };
  const setPrefs = (p) => { localStorage.setItem(PREFS, JSON.stringify({ ...prefs(), ...p })); for (const f of watchers) f(); };
  const watchers = new Set();
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const button = (label, run, cls = '') => { const b = el('button', cls, label); b.type = 'button'; b.onclick = run; return b; };

  // ---------- Server ----------

  // The server says once a day whether this account may use the AI. The AI shows only on a yes.
  const ALLOWED = '__sync_agent_on';
  const allowed = async () => {
    if (window.RavelAgentTransport) return true;
    const who = window.TrackersSync?._internal?.userId;
    if (!who) return false;
    try { const x = JSON.parse(localStorage.getItem(ALLOWED) || 'null'); if (x?.who === who && Date.now() - x.at < (x.on ? 86400000 : 3600000)) return x.on; } catch { /* Asks again. */ }
    try { const on = !!(await send({}, '?status')).on; localStorage.setItem(ALLOWED, JSON.stringify({ who, on, at: Date.now() })); return on; } catch { return false; }
  };

  const send = async (body, query = '') => {
    const raw = C.redact(JSON.stringify(body));
    if (window.RavelAgentTransport) return window.RavelAgentTransport(JSON.parse(raw));
    const client = window.TrackersSync?._internal?.client, cfg = window.TrackersSync?.config || {};
    const token = client && (await client.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error('Sign in to sync first. The AI works only for your own account.');
    let res;
    try { res = await fetch(String(cfg.supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/ravel-agent' + query, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: raw }); }
    catch { throw new Error('No connection. Try again when you are online.'); }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.message || 'The AI did not answer. Try again in a minute.');
    return out;
  };

  // One question with its own actions and data, for a feature that handles the answer itself.
  const call = async ({ text, tools = [], state = {} }) => { if (!prefs().ok || !(await allowed())) throw new Error('The AI is off'); return send({ messages: [{ role: 'user', text }], tools, state }); };

  // ---------- Photos ----------

  // A photo is made smaller here, which also drops its place and camera details.
  const shrink = async (file) => {
    if (!/^image\//.test(file.type)) throw new Error('Use a photo or a screenshot.');
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('That photo could not be opened. Try a screenshot of it.'); }
    const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = el('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
  };

  // ---------- Look ----------

  const CSS = `
:host{--ink:#eef3ff;--soft:#aab6d3;--card:#0d1424;--line:#ffffff22;--fill:#ffffff12;--go:#ffb27a;--on:#1c0b10;--warm:linear-gradient(120deg,#ff6f86,#ff8a5c 52%,#ffb04d);--bad:#ffb4a8;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--ink);display:block;text-align:left;letter-spacing:normal;text-transform:none}
:host([data-light]){--ink:#142038;--soft:#51607f;--card:#fbfcff;--line:#14203824;--fill:#1420380d;--go:#b8431c;--bad:#a8321f}
*{box-sizing:border-box;font:inherit;color:inherit;margin:0;letter-spacing:inherit}[hidden]{display:none!important}
button{cursor:pointer;border:1px solid var(--line);background:var(--fill);border-radius:12px;min-height:44px;padding:0 14px}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--go);outline-offset:2px}
.open{position:fixed;right:16px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:9100;width:44px;height:44px;padding:0;border-radius:50%;border:1px solid var(--fab-line,var(--line));background:linear-gradient(var(--fab,var(--card)),var(--fab,var(--card))),var(--fab-page,var(--card));box-shadow:0 2px 8px #0003;transition:border-color .2s}
.open .mk{width:22px;height:22px;color:var(--fab-ink,var(--ink));opacity:.62;transition:opacity .2s}.open .mk .tail{stroke:currentColor}.open:hover .mk,.open:focus-visible .mk{opacity:1}
.mk{width:26px;height:26px;flex:none;color:var(--ink);fill:none;stroke-width:150;stroke-linecap:round;stroke-linejoin:round}.mk path{stroke:currentColor}.mk .tail{stroke:url(#ravel-warm) #ff8a5c}
svg{width:22px;height:22px;display:block;margin:auto}.dot{position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;background:var(--fab-dot,#ff7a70);border:2px solid var(--card)}
.box{position:fixed;z-index:2147483630;right:16px;bottom:16px;width:min(440px,calc(100vw - 32px));height:min(680px,calc(100dvh - 32px));display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:22px;box-shadow:0 24px 70px #0009;overflow:hidden}
header{display:flex;align-items:center;gap:10px;padding:12px 12px 10px 18px}h2{font-size:18px;font-weight:700;flex:1;letter-spacing:-.01em}
.bell[aria-pressed=true]{color:var(--on);background:var(--warm);border-color:transparent}
.log{overflow:auto;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}.box .log{flex:1;padding:16px}
.me{align-self:flex-end;max-width:85%;background:var(--warm);color:var(--on);font-weight:500;padding:10px 14px;border-radius:20px 20px 6px 20px;white-space:pre-wrap;overflow-wrap:anywhere;animation:in .25s both}
.ai{align-self:stretch;white-space:pre-wrap;overflow-wrap:anywhere;animation:in .25s both}.bad{color:var(--bad)}.note{color:var(--soft);font-size:13px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.wait{display:flex;align-items:center;gap:10px;color:var(--soft)}.wait .mk{width:30px;height:30px;margin:0}.wait .mk path{stroke-dasharray:1;animation:thread 1.6s ease-in-out infinite}.wait .mk .tail{animation-delay:.18s}
.done{display:grid;gap:10px}.done>.did{display:flex;gap:10px;align-items:flex-start}.done>.row{margin:0}.tick{width:22px;height:22px;flex:none;margin:0;stroke:#4fd6a0;stroke-width:2.4;fill:none;stroke-linecap:round;stroke-linejoin:round}.tick path{stroke-dasharray:1;animation:draw .45s .1s ease-out both}:host([data-light]) .tick{stroke:#157a52}
.hello{display:grid;justify-items:center;gap:6px;text-align:center;margin:auto 0;padding:12px 0}.hello .mk{width:68px;height:68px}.hello b{font-size:21px;font-weight:700;letter-spacing:-.015em}
@keyframes in{from{opacity:0;transform:translateY(8px)}}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes thread{0%{stroke-dashoffset:1}45%,60%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
.notice{display:inline-flex;border:1px solid var(--go);border-radius:12px;flex:none;max-width:100%}.notice button{border:0;background:none}.notice .icon{width:34px;color:var(--soft)}
.bar:not(:focus-within) .eg{display:none}.brief{white-space:pre-wrap}.memory{display:grid;gap:6px}
.tips{display:flex;flex-wrap:wrap;gap:8px}.tips button{text-align:left;padding:8px 13px;font-size:14px}
.box .tips{display:grid}.box .tips .eg{display:flex;gap:12px;align-items:center;min-height:52px;border-radius:16px;font-size:15px}
form{display:flex;gap:6px;align-items:flex-end;border:1px solid var(--line);border-radius:22px;padding:4px;background:var(--fill)}form:focus-within{border-color:transparent;background:linear-gradient(var(--card),var(--card)) padding-box,var(--warm) border-box}.box form{margin:4px 12px 12px}form button{border:0;background:none;border-radius:50%}form .go{width:44px;padding:0;flex:none;background:var(--warm)}
textarea{flex:1;min-width:0;resize:none;height:44px;min-height:44px;max-height:140px;font-size:16px;padding:11px 4px;border:0;outline:0;background:none}.did{overflow-wrap:anywhere}.did>span{position:relative}textarea::placeholder{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--soft);opacity:1}
.kept{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom));z-index:2;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 16px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);white-space:nowrap;box-shadow:0 12px 34px #0006}.kept .row{margin:0}.icon{width:44px;padding:0;flex:none}.go{background:var(--warm);color:var(--on);border:0;font-weight:650}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}button:disabled{opacity:.5;cursor:default}
.draft{white-space:normal;display:grid;gap:8px}.draft h3{font-weight:700;font-size:18px;letter-spacing:-.01em}.draft>div:not(.row){display:grid;gap:8px}.draft>.row{margin-top:4px}.draft .go{flex:1;min-height:48px;border-radius:16px}.draft>.row button{border-radius:16px;min-height:48px}
.item{--app:#ffb27a;border:1px solid var(--line);border-radius:18px;padding:10px 6px 10px 12px;display:grid;gap:8px;background:var(--fill);animation:in .3s both}.item:nth-child(2){animation-delay:.05s}.item:nth-child(3){animation-delay:.1s}.item:nth-child(n+4){animation-delay:.15s}.item .set,.item .bad{margin-right:6px}
.top{display:flex;gap:10px;align-items:flex-start}.top b{flex:1;font-weight:600;overflow-wrap:anywhere;padding:6px 0;min-width:0}.top .icon{width:36px;min-height:36px;border:0;background:none;color:var(--soft)}.top .icon svg{width:18px;height:18px}.top b .part{font-weight:400;font-size:14px;color:var(--soft)}.top b .part::before{content:'\\A•  ';white-space:pre;color:var(--app);font-weight:700}.sep{font-size:0}
.logo{width:36px;height:36px;border-radius:11px;background:var(--app);display:grid;place-items:center;flex:none}.logo svg{width:21px;height:21px;fill:none;stroke:#0b0f18;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.logo.own{background:none;border:1px solid var(--line)}.logo .mk{stroke-width:150}.small{font-size:13px;padding:0 11px}:host{color-scheme:dark}:host([data-light]){color-scheme:light}
.set{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.set label,.rows label{display:grid;gap:3px;font-size:12px;color:var(--soft);min-width:0}
.set input,.set select,.rows input,.rows select{font-size:16px;color:var(--ink);width:100%;min-width:0;min-height:40px;padding:6px 9px;border-radius:10px;border:1px solid var(--line);background:var(--card)}
.set .wide{grid-column:1/-1}.rows{display:grid;gap:8px;grid-column:1/-1}.line{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr)) 36px;gap:6px;align-items:end;border-top:1px dashed var(--line);padding-top:8px}.line .icon{width:36px;min-height:40px}
.shots{display:flex;gap:8px;padding:0 12px 8px}.shots:empty{display:none}.shots button{padding:0;width:56px;min-height:56px;overflow:hidden;position:relative}.shots img{width:100%;height:56px;object-fit:cover;display:block}
.bar{border-radius:24px;display:grid;gap:10px}.bar .log:empty,.bar:not(:focus-within) .tips.only{display:none}.bar .log{max-height:min(70dvh,620px)}.bar .shots{padding:0}.bar .tips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.bar .tips button{white-space:nowrap;flex:none;min-height:40px}.bar form{background:var(--card);border-radius:var(--corner,18px)}.bar form:focus-within{background:var(--card);border-color:var(--go)}.bar form button,.bar .tips button,.bar .notice,.bar .item,.bar .draft>.row button{border-radius:max(8px,calc(var(--corner,18px) - 5px))}.bar .me{border-radius:var(--corner,18px)}.bar .logo{border-radius:max(8px,calc(var(--corner,18px) - 8px))}
/* Send stays quiet until there is something to send. */
.bar form:not(:focus-within):has(textarea:placeholder-shown) .go{background:none;color:var(--soft)}
.drop{outline:2px dashed var(--go);outline-offset:4px;border-radius:var(--corner,18px)}.box.drop{outline-offset:-8px}
@media(max-width:600px){.box{right:0;left:0;bottom:0;width:100%;height:min(90dvh,760px);border-radius:22px 22px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}}
@media(min-width:1024px){.open{bottom:24px;right:24px}}`;
  const MARK = '<svg class="mk" viewBox="0 0 1024 1024" aria-hidden="true"><defs><linearGradient id="ravel-warm" gradientUnits="userSpaceOnUse" x1="35" y1="-164" x2="462" y2="-534"><stop stop-color="#ff3d6e"/><stop offset=".5" stop-color="#ff6a45"/><stop offset="1" stop-color="#ffb04d"/></linearGradient></defs><g transform="translate(344 766) scale(1.2535)"><path class="tail" pathLength="1" d="M34.8 -164.1C222.8 -271.2 393.3 -405 461.9 -534"/><path pathLength="1" d="M-193.9 -311.6C-78.5 -278.5 -0.1 -229.1 106.1 -71.6A128 128 0 1 1 -58.1 -114C-28.2 -129.3 1.7 -145.3 31.1 -162"/></g></svg>';
  const line24 = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const PEN = line24('<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>'), BELL = line24('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>'), UP = line24('<path d="M12 19V5M6 11l6-6 6 6"/>');
  const TICK = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.500l4.500 4.500L19 7.500"/></svg>';

  // The app a request belongs to, drawn with that app's logo and colour.
  const APPS = { breaks: ['proc', '#35c6ef'], care: ['rituals', '#fc947e'], habits: ['zen', '#c1a0fb'], money: ['shopping', '#fabb41'], study: ['study', '#45d09e'] };
  const appOf = (areas) => areas.some((k) => /^(timetable|attendance|exams|marks|cards)$/.test(k)) ? 'study' : ['breaks', 'care', 'habits', 'money'].find((k) => areas.includes(k)) || (areas.some((k) => !/settings|messages/.test(k)) ? 'study' : '');
  const logo = (app) => {
    const x = el('span', 'logo'), d = app && window.hubGlyphs?.[APPS[app][0]];
    x.innerHTML = d ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>' : MARK;
    if (d) x.style.setProperty('--app', APPS[app][1]); else x.classList.add('own');
    return x;
  };
  const PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg>';
  const paint = (host) => {
    const m = document.documentElement.dataset.mode || document.documentElement.dataset.theme, c = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [];
    host.toggleAttribute('data-light', !document.querySelector('[data-ravel-brief]') && m === 'light' || (m !== 'dark' && c.length >= 3 && c[3] !== '0' && +c[0] + +c[1] + +c[2] > 480));
  };
  // A bar takes the colours, corners and font of the page it stands on.
  const PAGE = [['breaks', /Procrastination/], ['habits', /zen-garden/], ['care', /rituals/], ['money', /Shopping/], ['study', /Study-Schedule/]].find((x) => x[1].test(location.pathname))?.[0] || '';
  const SKIN = {
    study: ['--panel', '--line', '--ink', 18], breaks: ['--surface', '--border', '--text-1', 18], habits: ['--surface', '--border', '--text', 13],
    care: ['--glass', '--line', '--ink', 14], money: ['--surface', '--border', '--text', 14], '': ['--surface', '--border', '--text', 20],
  };
  const dress = (host) => {
    paint(host);
    const c = getComputedStyle(document.body), light = host.hasAttribute('data-light'), [card, line, ink, corner] = SKIN[PAGE], set = (k, v) => { if (v) host.style.setProperty(k, v); };

    // A name the bar uses itself is copied. Any other follows the page as it changes.
    const take = (k, from) => set(k, k === from ? c.getPropertyValue(from).trim() : 'var(' + from + ')');
    take('--card', card); take('--line', line); take('--ink', ink); set('--corner', corner + 'px');
    host.style.fontFamily = c.fontFamily;
    if (!PAGE) return;
    const own = PAGE === 'study' && c.getPropertyValue('--action').trim(), color = own || APPS[PAGE][1];
    set('--warm', color); set('--on', own ? '#fff' : '#0b0f18'); set('--go', light ? 'color-mix(in srgb,' + color + ' 62%,#14203a)' : APPS[PAGE][1]);
  };
  // The round button takes the page's own colours, so it stays quiet on every page.
  const settle = () => {
    paint(host);
    const c = getComputedStyle(document.body), [card, line, ink] = SKIN[PAGE], set = (k, v) => v ? host.style.setProperty(k, v) : host.style.removeProperty(k);
    set('--fab', c.getPropertyValue(card).trim()); set('--fab-line', c.getPropertyValue(line).trim()); set('--fab-ink', c.getPropertyValue(ink).trim());
    set('--fab-page', /, 0\)$|transparent/.test(c.backgroundColor) ? '' : c.backgroundColor); set('--fab-dot', APPS[PAGE]?.[1]);
  };
  const words = (k) => { const s = k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase(); return s[0].toUpperCase() + s.slice(1); };

  // ---------- The card ----------

  const toText = (v) => Array.isArray(v) ? v.join(', ') : v ?? '';
  const fromText = (raw, s) => {
    const t = raw.trim();
    if (!t) return undefined;
    if (s.type === 'array') { const list = t.split(',').map((x) => x.trim()).filter(Boolean); return /number|integer/.test(s.items?.type) ? list.map(Number).filter(Number.isFinite) : list; }
    if (/number|integer/.test(s.type)) return Number.isFinite(+t) ? +t : undefined;
    if (s.type === 'boolean') return t === 'true';
    return t;
  };
  function field(key, s, get, set, changed) {
    const label = el('label', '', s.label || words(key)), options = s.type === 'boolean' ? ['true', 'false'] : s.enum;
    let input;
    if (options) {
      input = el('select');
      for (const o of ['', ...options]) { const x = el('option', '', o === '' ? 'Not set' : s.type === 'boolean' ? (o === 'true' ? 'Yes' : 'No') : words(o)); x.value = o; input.append(x); }
      input.value = get() === undefined ? '' : String(get());
    } else {
      input = el('input'); input.value = toText(get());
      input.type = /YYYY-MM-DD/.test(s.description || '') && !/none/.test(s.description) ? 'date' : /HH:MM/.test(s.description || '') && !/none/.test(s.description) ? 'time' : 'text';
      if (/number|integer/.test(s.type)) input.inputMode = 'decimal';
      if (s.type === 'array' || (String(input.value).length > 24)) label.className = 'wide';
    }
    input.onchange = () => { set(fromText(input.value, s)); changed(); };
    label.append(input);
    return label;
  }

  // Shows each action with its fields. A changed field is tried again at once.
  function card(calls, { save, cancel, then }) {
    const x = el('div', 'draft'), list = el('div'), foot = el('div', 'row');
    const yes = button('', () => save(calls.filter((c, i) => tried[i].ok), then), 'go'), title = el('h3');
    let tried = [];
    const again = () => { tried = C.tryOut(calls); [...list.children].forEach((it, i) => it.show(tried[i])); title.textContent = 'You sure?'; const n = tried.filter((r) => r.ok).length; yes.textContent = n > 1 ? 'Yes, save all ' + n : 'Yes, save'; yes.disabled = !n; };
    const build = () => {
      list.replaceChildren(...calls.map((c, i) => {
        const it = el('div', 'item'), top = el('div', 'top'), name = el('b'), why = el('div', 'bad'), set = el('div', 'set');
        const off = button('✕', () => { calls.splice(i, 1); if (calls.length) build(); else cancel(); }, 'icon'); off.setAttribute('aria-label', 'Leave this out');
        // An item is one line. Its boxes open on request, or when something is missing.
        const edit = button('', () => open(set.hidden), 'icon'), open = (on) => { set.hidden = !on; if (it.more) it.more.hidden = !on; edit.setAttribute('aria-label', on ? 'Close' : 'Change'); edit.setAttribute('aria-expanded', String(on)); };
        edit.innerHTML = PEN; edit.title = 'Change'; top.append(logo(appOf(C.areaOf(c.name))), name, edit, off); c.args ||= {};
        for (const f of C.fields(c.name)) {
          const v = c.args[f.key];
          if (f.hide || /^(id|.*Id|ids)$/.test(f.key)) continue;
          if (f.type === 'array' && f.items?.type === 'object') {
            const rows = el('div', 'rows');
            const draw = () => rows.replaceChildren(...(c.args[f.key] || []).map((r, n) => {
              const line = el('div', 'line');
              for (const [k, s] of Object.entries(f.items.properties)) if (!s.hide) line.append(field(k, s, () => r[k], (y) => { if (y === undefined) delete r[k]; else r[k] = y; }, again));
              const cut = button('✕', () => { c.args[f.key].splice(n, 1); draw(); again(); }, 'icon'); cut.setAttribute('aria-label', 'Leave this row out'); line.append(cut);
              return line;
            }));
            draw(); set.append(rows);
          } else if (v !== undefined || f.need) set.append(field(f.key, f, () => c.args[f.key], (y) => { if (y === undefined) delete c.args[f.key]; else c.args[f.key] = y; }, again));
        }
        const more = C.fields(c.name).filter((f) => !f.hide && !/^(id|.*Id|ids)$/.test(f.key) && c.args[f.key] === undefined && !f.need && !(f.type === 'array' && f.items?.type === 'object'));
        if (more.length) { const b = button('More details', () => { b.remove(); it.more = null; for (const f of more) set.append(field(f.key, f, () => c.args[f.key], (y) => { if (y === undefined) delete c.args[f.key]; else c.args[f.key] = y; }, again)); set.querySelector('label:last-child input, label:last-child select')?.focus(); }); it.more = b; }
        it.append(top, why, set); if (it.more) it.append(it.more);
        edit.hidden = !C.fields(c.name).some((f) => !f.hide); open(false);
        it.show = (r) => { name.replaceChildren(...lines(r.ok ? r.deletes || r.line : tidy(c.name))); why.textContent = r.ok ? '' : r.line; why.hidden = r.ok; if (!r.ok) open(true); };
        return it;
      }));
      again();
    };
    const tidy = (n) => words(n);

    // "2 tasks: one; two" reads as a heading with a line for each part.
    const lines = (t) => {
      const at = t.indexOf(': '), parts = at > 0 && at < 40 ? t.slice(at + 2).split('; ') : [];
      return parts.length < 2 ? [t] : [t.slice(0, at), el('span', 'sep', ': '), ...parts.map((p, i) => { const x = el('span', 'part', p); if (i < parts.length - 1) x.append(el('span', 'sep', '; ')); return x; })];
    };
    foot.append(yes, button('Cancel', cancel)); x.append(title, list, foot);
    if (then) {
      const it = el('div', 'item'), top = el('div', 'top'), off = button('✕', () => { it.remove(); then = null; }, 'icon');
      off.setAttribute('aria-label', 'Stay here'); top.append(logo(''), el('b', '', 'Then open ' + words(then.args.page)), off); it.append(top); list.after(it);
    }
    build();
    return x;
  }

  // ---------- One conversation, in the box or in a bar ----------

  function chat(root, { views, tools, tips = [], app, notices, local, onLine, placeholder = 'Tell me what to do' }) {
    const log = root.querySelector('.log'), form = root.querySelector('form'), input = root.querySelector('textarea'), shots = root.querySelector('.shots'), pick = root.querySelector('input[type=file]');
    let talk = [], draft = null, photos = [], busy = false;
    input.placeholder = placeholder;
    const down = () => { log.scrollTop = log.scrollHeight; };
    const say = (who, text, node) => { const x = el('div', who, text || ''); if (node) x.append(node); log.querySelectorAll('.tips,.hello').forEach((n) => n.remove()); log.append(x); down(); return x; };
    const drawShots = () => shots.replaceChildren(...photos.map((p, i) => { const b = button('', () => { photos.splice(i, 1); drawShots(); }), im = el('img'); b.setAttribute('aria-label', 'Remove photo ' + (i + 1)); im.alt = ''; im.src = 'data:' + p.type + ';base64,' + p.data; b.append(im); return b; }));
    const addPhotos = async (files) => { for (const f of [...files].slice(0, 3 - photos.length)) try { photos.push(await shrink(f)); } catch (e) { say('ai', '').append(el('div', 'bad', e.message)); } drawShots(); input.focus(); };
    const drop = () => { draft?.node.remove(); draft = null; };

    let back = null;
    const undoRow = (take) => {
      const row = el('div', 'row'), at = Date.now(), b = button('Undo', async () => {
        b.disabled = true;
        // Sync notes a save a moment later, and an undo before that would be lost.
        await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - at))));
        const kept = await take(); window.dispatchEvent(new Event('ravel-agent-saved'));
        b.replaceWith(el('span', 'note', kept ? 'Undone, except what changed since then' : 'Undone')); talk.push({ role: 'ai', text: 'The person undid that.', calls: [] });
      });
      row.append(b); back = b;
      return row;
    };
    const show = (calls, reply, then) => {
      drop();
      const holder = say('ai', reply), d = { calls, node: holder, then };
      holder.append(card(calls, {
        cancel: () => { drop(); say('ai', 'Left as it was.'); },
        then,
        save: async (list, then) => {
          holder.querySelectorAll('button,input,select').forEach((b) => { b.disabled = true; });
          let out;
          try { out = await C.apply(list); } catch (e) { holder.querySelectorAll('button,input,select').forEach((b) => { b.disabled = false; }); holder.append(el('div', 'bad', e.message)); return; }
          drop(); window.dispatchEvent(new Event('ravel-agent-saved'));
          const done = say('ai done', '');
          for (const r of out.results.filter((r) => r.ok)) { const did = el('div', 'did'); did.innerHTML = TICK; const line = el('span'); line.append(el('span', 'sep', '✓ '), r.line); did.append(line); done.append(did); }
          for (const r of out.results.filter((r) => !r.ok)) done.append(el('div', 'bad', r.line));
          talk.push({ role: 'ai', text: 'Saved: ' + out.results.filter((r) => r.ok).map((r) => r.line).join('; '), calls: [] });
          if (out.undo) done.append(undoRow(out.undo));
          down();
          // A timer that starts in Study opens Study itself, so it wins over the page.
          if (C.hand(out.later) || !then) return;
          C.keepUndo(out, list.length);
          C.run(then.name, then.args);
        },
      }));
      draft = d; down();
    };

    const ask = async (text) => {
      const images = photos;
      text = String(text || '').trim() || (images.length ? 'Read this photo and prepare what it holds.' : '');
      if (busy || !text) return;
      // The last save can be taken back in words, without asking the AI.
      if (!images.length && /^(please )?undo( (that|it|this|the last one))?[.!]?$/i.test(text) && back?.isConnected && !back.disabled) { input.value = ''; say('me', text); return void back.click(); }
      busy = true; input.value = ''; input.style.height = ''; photos = []; drawShots();
      const go = root.querySelector('.go'); go.disabled = true; say('me', text + (images.length ? '\n' + images.length + (images.length > 1 ? ' photos' : ' photo') : ''));
      const wait = say('ai wait', ''); wait.innerHTML = MARK; wait.append(el('span', '', images.length ? 'Reading the photo…' : 'On it…'));
      let calls = [], reply = '', problem = '', then = null;
      try {
        if (local) ({ reply = '', calls = [] } = await local(text) || {});
        else {
          const waiting = draft ? '\n\nThe draft on the card now: ' + JSON.stringify(draft.calls) : '';
          const messages = [...talk.slice(-6), { role: 'user', text: text + waiting, ...(images.length && { images }) }];
          const areas = new Set([...(tools ? [] : C.guess(text)), ...(draft?.calls || []).flatMap((c) => C.areaOf(c.name))]);
          for (let turn = 0, again = 0; turn < TURNS; turn++) {
            const list = [...areas], own = tools || [], fits = [...new Set([...own, ...C.inAreas(list)])];
            // A bar starts with its own feature. Anything else is one more_actions call away.
            const out = await send(tools ? { messages, state: C.see([...new Set([...(views || []), ...C.viewsOf(list)])]), tools: [...C.declare(fits), C.more()] }
              : { messages, state: C.see(list.length ? C.viewsOf(list) : undefined), tools: [...C.declare(C.inAreas(list)), C.more()] });
            const wants = (out.calls || []).filter((c) => c.name === 'more_actions');
            if (wants.length) {
              for (const c of wants) for (const k of c.args?.areas || []) areas.add(k);
              messages.push({ role: 'ai', text: out.text || '', calls: out.calls, raw: out.raw }, { role: 'tools', results: out.calls.map((c) => ({ id: c.id, name: c.name, ok: c.name === 'more_actions', line: c.name === 'more_actions' ? 'They are here now. Prepare the whole draft.' : 'Not kept. Prepare it again with the rest.' })) });
              continue;
            }
            calls = (out.calls || []).slice(0, 40).map((c) => ({ id: c.id, name: c.name, args: c.args || {} }));
            reply = out.text || reply;
            // A lookup is answered at once. A draft goes back to the AI only when a part of it cannot work.
            const looks = calls.some((c) => C.tools[c.name]?.answer), tried = await C.lookIn(calls, C.tryOut(calls));
            if (!calls.length || (!looks && (tried.every((r) => r.ok) || again++))) break;
            messages.push({ role: 'ai', text: out.text || '', calls: out.calls, raw: out.raw }, { role: 'tools', results: calls.map((c, i) => ({ id: c.id, name: c.name, ok: tried[i].ok, line: tried[i].line })) });
          }
          calls = calls.filter((c) => !C.tools[c.name]?.answer);
          // Opening a page changes nothing, so it needs no confirmation.
          // Next to other changes it waits on their card, or the page would leave before the yes.
          const goes = calls.filter((x) => C.tools[x.name]?.go && C.run(x.name, x.args, true).ok).slice(-1);
          calls = calls.filter((c) => !C.tools[c.name]?.go);
          if (calls.length) then = goes[0] || draft?.then;
          else for (const c of goes) { const r = C.run(c.name, c.args); reply ||= r.line; }
        }
      } catch (e) { problem = e.message; }
      wait.remove(); busy = false; go.disabled = false;
      if (problem) { say('ai', '').append(el('div', 'bad', problem)); input.value = input.value || text; }
      else if (calls.length) show(calls, reply, then);
      else say('ai', reply || 'I did not find anything to do in that.');
      talk = [...talk, { role: 'user', text }, { role: 'ai', text: [reply, calls.length ? 'Draft shown: ' + JSON.stringify(calls) : ''].filter(Boolean).join('\n') || problem, calls: [] }].slice(-8);
      onLine?.();
    };

    form.onsubmit = (e) => { e.preventDefault(); ask(input.value); };
    root.querySelector('.photo').onclick = () => pick.click();
    if (local) root.querySelector('.photo').hidden = true;
    pick.onchange = () => { addPhotos(pick.files); pick.value = ''; };
    const area = root.querySelector('.box,.bar'), held = (e) => !local && [...(e.dataTransfer?.types || [])].includes('Files');
    for (const type of ['dragenter', 'dragover']) area.addEventListener(type, (e) => { if (held(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; area.classList.add('drop'); } });
    area.addEventListener('dragleave', (e) => { if (!area.contains(e.relatedTarget)) area.classList.remove('drop'); });
    area.addEventListener('drop', (e) => { if (!held(e)) return; e.preventDefault(); area.classList.remove('drop'); addPhotos(e.dataTransfer.files); });
    root.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !local) { e.preventDefault(); addPhotos(f); } });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight + 2) + 'px'; });

    // The apps' own shortcuts stay quiet while someone types here.
    for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target === input) { e.preventDefault(); ask(input.value); }
    });
    // Problems the app found come first. A tap asks for the fix, and the cross hides one for three days.
    const tipRow = (list = tips) => {
      const t = el('div', 'tips');
      for (const n of notices ? C.notices(app).slice(0, 1) : []) {
        const x = el('span', 'notice'), off = button('✕', () => { C.hideNotice(n.id); x.remove(); }, 'icon');
        off.setAttribute('aria-label', 'Hide: ' + n.text); x.append(button(n.text, () => {
          if (n.open) return void C.run('open_page', { page: n.open });
          if (n.photo) return pick.click();
          if (!n.fill) return ask(n.ask);
          input.value = n.fill; input.focus(); input.setSelectionRange(n.fill.length, n.fill.length);
        }), off); t.append(x);
      }
      for (const w of (typeof list === 'function' ? list() : list).slice(0, 4)) { const b = button(w, () => ask(w), 'eg'); if (root.querySelector('.box')) b.prepend(logo(appOf(C.guess(w)))); t.append(b); }
      return t;
    };
    return { ask, say, log, input, show, tipRow, addPhotos, undoRow };
  }

  const FORM = '<div class="shots"></div><form><button type="button" class="icon photo" aria-label="Add a photo" title="Add a photo">' + PHOTO + '</button><textarea rows="1" aria-label="What should Ravel do?" maxlength="4000"></textarea><button class="go" title="Send">' + UP + '<span class="sr">Send</span></button><input type="file" accept="image/*" multiple hidden></form>';
  const consent = (yes, no) => {
    const x = el('div', 'ai', 'Tell me what to do, or add a photo, and I\'ll fill it in. You check it before anything is saved.\n\nTo answer, I send Google\'s Gemini, or Groq or OpenRouter when Gemini is used up, your message, your photo and a summary of the apps it is about, such as tasks, exams, classes, attendance, marks, shows, rituals and spending. If you let me choose your reminders, I also send their texts and which ones you opened. On its free plan, Google may use that to improve its products. Your private habit\'s name is never sent.');
    const row = el('div', 'row'); row.append(button('Turn on', yes, 'go'), button('Not now', no)); x.append(row);
    return x;
  };

  // ---------- A bar inside a feature ----------

  // Returns an element to place anywhere. It keeps its text and card when the page moves it.
  // It stays hidden until this account may use the AI.
  // `app` names whose notices show on it: study, breaks, habits, care, money, or a finer name a spotter uses.
  function bar({ label, placeholder, tips = [], views, tools, app, local }) {
    const host = el('div'); host.className = 'ravel-bar'; host.hidden = true;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + ':host([hidden]){display:none}</style><section class="bar"><div class="log" role="log" aria-live="polite"></div>' + FORM + '</section>';
    root.querySelector('textarea').setAttribute('aria-label', label);
    const c = chat(root, { views, tools, tips, app, notices: app !== undefined, local, placeholder });
    let asked = false;
    const first = () => {
      if (prefs().ok || local || asked) return;
      asked = true; root.querySelector('form').hidden = true;
      const x = consent(() => { setPrefs({ ok: true }); }, () => { x.remove(); root.querySelector('form').hidden = false; asked = false; });
      c.log.append(x);
    };
    root.addEventListener('focusin', (e) => { if (e.target === c.input) first(); });
    root.querySelector('.photo').addEventListener('click', first, true);
    watchers.add(() => { if (asked && prefs().ok) { asked = false; c.log.replaceChildren(); root.querySelector('form').hidden = false; c.input.focus(); } });
    let row = null;
    const refresh = () => { const next = c.tipRow(); next.hidden = !next.childElementCount; next.classList.toggle('only', !next.querySelector('.notice')); if (row) row.replaceWith(next); else root.querySelector('.bar').append(next); row = next; };
    refresh(); addEventListener('trackers-sync', refresh); addEventListener('ravel-agent-saved', refresh);
    const show = () => { dress(host); host.hidden = false; };
    // The page sets its own style on the bar first.
    if (local) queueMicrotask(show); else ready.then(show);
    new MutationObserver(() => dress(host)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'data-accent', 'class', 'style'] });
    host.ravel = c;
    return host;
  }

  // ---------- The chat box ----------

  let box = null, root, open = false;
  const host = el('div'); host.id = 'ravel-agent';
  const TIPS = ['What should I do now?', 'Why am I falling behind?', 'Add exam CSE205 CA 2 on 20 January at 10', 'Add the show Dark, 3 seasons, 10, 8 and 8 episodes', 'I spent 60 on lunch and 40 on auto', 'Plan my evening'];

  const hello = () => {
    const h = new Date().getHours(), x = el('div', 'hello');
    x.innerHTML = MARK; x.append(el('b', '', h < 5 ? 'Still up?' : h < 12 ? 'Morning!' : h < 17 ? 'Hey!' : 'Evening!'), el('span', 'note', 'Tell me what to do, or what is going wrong.'));
    return x;
  };
  function start() {
    root.querySelector('form').hidden = root.querySelector('.bell').hidden = !prefs().ok;
    box.log.replaceChildren(...prefs().ok ? [hello(), box.tipRow()] : [consent(() => { setPrefs({ ok: true }); }, () => show(false))]);
    if (prefs().ok) box.input.focus();
  }
  function show(on) {
    if (!root) return;
    open = on;
    root.querySelector('.box').hidden = !on; root.querySelector('.open').hidden = on || quiet; root.querySelector('.dot').hidden = true;
    if (!on) return root.querySelector('.open').focus();
    settle();
    if (!box.log.childElementCount) start(); else box.input.focus();
  }
  // The dashboard has a bar of its own, so the round button stays away there.
  const quiet = !!document.querySelector('[data-ravel-brief]');
  function mount() {
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + '</style><button class="open" type="button" aria-label="Ask Ravel" title="Ask Ravel">' + MARK + '<span class="dot" hidden></span></button>'
      + '<section class="box" role="dialog" aria-label="Ask Ravel" hidden><header>' + MARK + '<h2>Ravel</h2><button type="button" class="icon bell" title="Let Ravel pick your reminders" aria-label="Let Ravel pick your reminders">' + BELL + '</button><button type="button" class="icon close" aria-label="Close">✕</button></header><div class="log" role="log" aria-live="polite"></div>'
      + FORM + '</section>';
    document.body.append(host); settle(); root.querySelector('.open').hidden = quiet;
    box = chat(root, { tips: TIPS, notices: true });
    new MutationObserver(settle).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'data-accent', 'class'] });

    // After a card opened this page, its Undo is offered here.
    const kept = C.keptUndo();
    if (kept) {
      const x = el('div', 'kept', kept.count > 1 ? '✓ Saved all ' + kept.count : '✓ Saved'), off = button('✕', () => x.remove(), 'icon');
      off.setAttribute('aria-label', 'Close'); x.setAttribute('role', 'status'); x.append(box.undoRow(kept.undo), off); root.append(x); setTimeout(() => x.remove(), 20000);
    }
    root.querySelector('.open').onclick = () => show(true);
    root.querySelector('.close').onclick = () => show(false);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
    const bell = root.querySelector('.bell'), ring = () => bell.setAttribute('aria-pressed', String(!!prefs().auto));
    ring();
    bell.onclick = () => {
      const on = !prefs().auto; setPrefs({ auto: on }); ring(); window.dispatchEvent(new CustomEvent('ravel-agent-auto', { detail: { on } }));
      box.say('ai', !on ? 'Okay, your reminders are back to how you set them.' : window.TrackersPush?.prefs?.().enabled ? 'Okay, I\'ll pick which reminders you get and when. Tap the bell again to stop.' : 'Notifications are off on this device. Turn them on in the app\'s bell, and I\'ll start choosing.');
    };
    watchers.add(() => { ring(); if (open && root.querySelector('form').hidden && prefs().ok) start(); });
    addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); show(!open); } });
  }

  // Signing in finishes after the page opens, and can also happen later.
  let asking = false, on;
  const ready = new Promise((r) => { on = r; });
  const tryMount = async () => {
    if (root || asking) return;
    asking = true;
    try { if (await allowed() && !root) { await C.load(); mount(); on(); } } finally { asking = false; }
  };
  addEventListener('trackers-sync', tryMount);
  if (document.readyState !== 'loading') tryMount(); else addEventListener('DOMContentLoaded', tryMount);

  // ---------- The dashboard's brief ----------

  // One request a day turns the notices into what matters today. Without an answer the notices still show.
  const BRIEF = 'Write today\'s brief in at most three short sentences: what matters most today, what can wait, and one thing that would make the day easier. Use the notices and the data. Never repeat a number that is not there. Prepare no action.';
  const brief = async () => {
    const day = C.util.ymd(), had = prefs().brief;
    if (had?.day === day) return had.text;
    const out = await call({ text: BRIEF, state: { ...C.see(), notices: C.notices().slice(0, 12).map((n) => n.text) } });
    if (out.text) setPrefs({ brief: { day, text: out.text } });
    return out.text || '';
  };
  const dashboard = () => {
    const at = document.querySelector('[data-ravel-brief]');
    if (!at) return;
    const host = bar({ label: 'Tell Ravel anything', placeholder: 'Add or ask anything', tips: ['What should I do now?', 'Plan my evening', 'What have I been putting off?'], app: '' });
    const text = el('p', 'brief'); text.hidden = true;
    host.shadowRoot.querySelector('.bar').prepend(text); at.append(host);
    const draw = () => { if (prefs().ok && !document.hidden && navigator.onLine) brief().then((t) => { text.textContent = t; text.hidden = !t; }, () => {}); };
    ready.then(draw); let was = !!prefs().ok; watchers.add(() => { if (!was && prefs().ok) { was = true; draw(); } });
  };
  ready.then(dashboard);

  // ---------- Explain buttons ----------

  // Pages mark their own analysis with a hidden [data-why] button. It shows only for an account with the AI.
  ready.then(() => {
    const css = el('style');
    css.textContent = '[data-why][hidden]{display:inline-flex!important;align-items:center;min-height:36px;padding:0 13px;border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:99px;background:none;color:inherit;font:inherit;font-size:12.5px;font-weight:500;line-height:1;letter-spacing:0;text-transform:none;opacity:.78;cursor:pointer}[data-why][hidden]:hover,[data-why][hidden]:focus-visible{opacity:1}';
    document.head.append(css);
    document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-why]'); if (b) window.RavelAgent.open(prefs().ok ? b.dataset.why : ''); });
  });

  window.RavelAgent = {
    open: (text) => { show(true); if (text) box.ask(text); }, bar, call, prefs, setPrefs, ready,
    note: (text) => { if (box) { box.say('ai', text); root.querySelector('.dot').hidden = open; } },
  };
})();
