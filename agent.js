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

  // Every Undo offered on this page, newest last, and the words that press the last one.
  const saves = [], TAKE_BACK = /^(?:(?:no|nah|nope|wait|oops|ok|okay|please|pls|plz|bro|can you|could you|just)[ ,]+)*(?:undo|revert|take (?:it|that|this) back|put (?:it|that|this) back)(?: (?:it|that|this|them|these|all|all of it|everything|the last one|the last thing|what you did|what you just did|your last change))?(?: (?:please|pls|plz|now|man|bro|yaar|again))*[ .!]*$/i;
  const YES = /^(?:yes|yep|yeah|yup|haa?n|ok|okay|sure|save|confirm|go ahead|do it|looks good|perfect)(?:[ ,]+(?:yes|ok|okay|save|it|them|all|this|please|pls|plz|go ahead|do it|looks good|bro|yaar))*[ .!]*$/i;
  const NO = /^(?:(?:no|nah|nope|ok|okay)[ ,]+)?(?:cancel|leave it|never ?mind|forget it|do ?n['’]?t save)(?: (?:it|this|that|please|pls|bro|yaar))*[ .!]*$/i;
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const button = (label, run, cls = '') => { const b = el('button', cls, label); b.type = 'button'; b.onclick = run; return b; };

  // ---------- Server ----------

  // The server says once a day whether this account may use the AI. The AI shows only on a yes.
  const ALLOWED = '__sync_agent_on';
  const last = () => { try { return JSON.parse(localStorage.getItem(ALLOWED) || 'null'); } catch { return null; } };

  // This device is signed in and last heard a yes, so the AI can show before signing in finishes.
  const known = () => { try { return !!(localStorage.getItem('__sync_cred_v1') || localStorage.getItem('__sync_google_v1')) && !!last()?.on; } catch { return false; } };
  const allowed = async () => {
    if (window.RavelAgentTransport) return true;
    const who = window.TrackersSync?._internal?.userId;
    if (!who) return known();
    try { const x = JSON.parse(localStorage.getItem(ALLOWED) || 'null'); if (x?.who === who && Date.now() - x.at < (x.on ? 86400000 : 3600000)) return x.on; } catch { /* Asks again. */ }
    try { const on = !!(await send({}, '?status')).on; localStorage.setItem(ALLOWED, JSON.stringify({ who, on, at: Date.now() })); return on; } catch { return false; }
  };

  // A sleeping server takes a second or two to start. Opening the box wakes it, and sends no words.
  let woke = 0;
  const wake = () => { if (window.RavelAgentTransport || Date.now() - woke < 240000) return; woke = Date.now(); send({}, '?status').catch(() => {}); };

  // Waits for signing in to finish on a device that is signed in.
  const signedIn = async () => { for (let n = 0; n < 60 && known() && !window.TrackersSync?._internal?.client; n++) await new Promise((r) => setTimeout(r, 200)); };

  const send = async (body, query = '', stop) => {
    const raw = JSON.stringify(C.redact(body));
    if (window.RavelAgentTransport) return window.RavelAgentTransport(JSON.parse(raw));
    await signedIn();
    const client = window.TrackersSync?._internal?.client, cfg = window.TrackersSync?.config || {};
    const token = client && (await client.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error('Sign in to sync first. The AI works only for your own account.');
    const cut = new AbortController(), late = setTimeout(() => cut.abort(new DOMException('', 'TimeoutError')), 45000); stop?.addEventListener('abort', () => cut.abort());
    let res;
    try { res = await fetch(String(cfg.supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/ravel-agent' + query, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: raw, signal: cut.signal }); }
    catch (e) { throw new Error(e.name === 'TimeoutError' ? 'The AI took too long, so I stopped it. Nothing changed. Try again.' : 'No connection. Try again when you are online.'); }
    const out = await res.json().catch(() => ({})); clearTimeout(late);
    if (!res.ok) throw new Error(out.message || 'The AI didn’t answer. Try again in a minute.');
    return out;
  };

  // One question with its own actions and data, for a feature that handles the answer itself.
  const call = async ({ text, tools = [], state = {} }) => { if (!prefs().ok || !(await allowed())) throw new Error('The AI is off'); return send({ messages: [{ role: 'user', text }], tools, state }); };

  // ---------- Photos ----------

  // A photo is made smaller here, which also drops its place and camera details.
  const shrink = async (file) => {
    if (!/^image\//.test(file.type)) throw new Error('Use a photo or a screenshot.');
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('Couldn’t open that photo. Try a screenshot of it.'); }
    const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = el('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
  };

  // ---------- Look ----------

  const CSS = `
:host{--c:#b9b4f5;--on:#0b0f18;--ink:#f1f1ee;--soft:#a3a7ad;--card:#0c0f13;--line:#ffffff1f;--fill:#ffffff12;--go:var(--c);--bad:#ffb4a8;--serif:ui-serif,"New York","Iowan Old Style",Georgia,serif;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--ink);display:block;text-align:left;letter-spacing:normal;text-transform:none}
:host([data-light]){--ink:#1b1c1f;--soft:#62605a;--card:#f7f5f0;--line:#1b1c1f24;--fill:#1b1c1f0d;--go:color-mix(in srgb,var(--c) 55%,#1b1c1f);--bad:#a8321f}
*{box-sizing:border-box;font:inherit;color:inherit;margin:0;letter-spacing:inherit}[hidden]{display:none!important}
button{cursor:pointer;border:1px solid var(--line);background:var(--fill);border-radius:99px;min-height:44px;padding:0 16px}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--go);outline-offset:2px}
.open{position:fixed;right:16px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:9100;width:44px;height:44px;padding:0;border-radius:50%;border:1px solid var(--fab-line,var(--line));background:linear-gradient(var(--fab,var(--card)),var(--fab,var(--card))),var(--fab-page,var(--card));box-shadow:0 2px 8px #0003;transition:border-color .2s}
.open .mk{width:22px;height:22px;color:var(--fab-ink,var(--ink));opacity:.62;transition:opacity .2s}.open .mk .tail{stroke:currentColor}.open:hover .mk,.open:focus-visible .mk{opacity:1}
.mk{width:26px;height:26px;flex:none;color:var(--ink);fill:none;stroke-width:150;stroke-linecap:round;stroke-linejoin:round}.mk path{stroke:currentColor}.mk .tail{stroke:url(#ravel-warm) #ff8a5c}
svg{width:22px;height:22px;display:block;margin:auto}.dot{position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;background:var(--fab-dot,#ff7a70);border:2px solid var(--card)}
.box{position:fixed;z-index:2147483630;right:16px;bottom:16px;width:min(440px,calc(100vw - 32px));height:min(720px,calc(100dvh - 32px));display:flex;flex-direction:column;background:radial-gradient(130% 48% at 50% -8%,color-mix(in srgb,var(--c) 30%,transparent),transparent 72%),var(--card);border:1px solid var(--line);border-radius:28px;box-shadow:0 24px 70px #0009;overflow:hidden}
header{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;padding:14px 14px 6px}h2{justify-self:center;display:flex;align-items:center;gap:7px;padding:7px 15px 7px 11px;border-radius:99px;background:var(--fill);font-size:15px;font-weight:600}h2 .mk{width:20px;height:20px}header .icon{border-color:transparent}
.bell[aria-pressed=true]{color:var(--on);background:var(--c);border-color:transparent}
.log{overflow:auto;display:flex;flex-direction:column;gap:12px}.box .log{flex:1;padding:16px;overscroll-behavior:contain}.box .log>:first-child{margin-top:auto}
.me{align-self:flex-end;max-width:85%;background:var(--c);color:var(--on);padding:10px 15px;border-radius:22px 22px 6px 22px;white-space:pre-wrap;overflow-wrap:anywhere;animation:in .25s both}
.ai,.said{align-self:flex-start;max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;animation:in .25s both;background:var(--fill);padding:10px 15px;border-radius:22px 22px 22px 6px}.ai.slip{align-self:stretch;max-width:none;background:none;padding:0;display:grid;gap:12px;justify-items:start}.said:empty{display:none}.bad{color:var(--bad)}.note{color:var(--soft);font-size:13px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.wait{display:grid;gap:2px;color:var(--soft);background:none;padding:0 4px}.thread{display:block;fill:none;stroke-width:7;stroke-linecap:round;overflow:visible;margin:0}.thread .knot{stroke:var(--line)}.thread .pull{stroke:var(--c)}.thread circle{fill:var(--card);stroke:var(--c)}.wait .thread{width:132px;height:56px;stroke-width:9}.wait .thread .pull{stroke-dasharray:.3 1;animation:run 1.7s linear infinite}
.done{display:grid;gap:10px;min-width:min(260px,100%)}.done::before{content:"";height:3px;border-radius:3px;background:var(--c);transform-origin:left;animation:pull .5s ease-out both}.done>.did{display:flex;gap:10px;align-items:flex-start}.done>.row{margin:0}.tick{width:22px;height:22px;flex:none;margin:0;stroke:#4fd6a0;stroke-width:2.4;fill:none;stroke-linecap:round;stroke-linejoin:round}.tick path{stroke-dasharray:1;animation:draw .45s .1s ease-out both}:host([data-light]) .tick{stroke:#157a52}
.hello{display:grid;justify-items:center;gap:6px;text-align:center;margin:auto 0;padding:8px 0 20px}.hello .thread{width:min(300px,84%);height:auto;margin-bottom:22px}.hello .thread .pull{stroke-dasharray:1;animation:draw 1s .1s ease-out both}.hello .thread circle{animation:in .3s .9s both}.hello b{font:500 40px/1.1 var(--serif);letter-spacing:-.02em}.hello .note{font-size:15px}
@keyframes in{from{opacity:0;transform:scale(.97)}}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes run{from{stroke-dashoffset:.3}to{stroke-dashoffset:-1}}@keyframes pull{from{transform:scaleX(0)}}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
.notice{display:inline-flex;border:1px solid var(--go);border-radius:22px;flex:none;max-width:100%}.notice button{border:0;background:none}.notice .icon{width:34px;color:var(--soft)}
.bar:not(:focus-within) .eg{display:none}.memory{display:grid;gap:6px}
.slide{align-self:stretch;background:var(--fill);border-radius:24px;padding:16px 18px 14px;display:grid;gap:2px;animation:in .25s both}.slide-t{color:var(--soft);font-size:14px}.slide-at{font-size:15px}.slide b{font:400 44px/1.15 var(--serif);font-variant-numeric:tabular-nums}.slide b.words{font-size:24px;line-height:1.25;min-height:60px;display:flex;align-items:center}.slide p{min-height:44px}.slide p.note{min-height:0;margin-top:4px}.slide[data-tone=no] b{color:var(--bad)}
.slide-p{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.slide-p button{padding:0 14px;font-size:14px}.slide-p [aria-pressed=true]{background:var(--c);color:var(--on);border-color:transparent}
.slide-r{position:relative;height:60px}.slide-r i::after{content:attr(data-is);position:absolute;top:30px;left:50%;transform:translateX(-50%);color:var(--soft);font:12px/1.3 system-ui,sans-serif;white-space:nowrap}.slide-r input:focus-visible{outline:none}.slide-r input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--go)}.slide-r input:focus-visible::-moz-range-thumb{box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--go)}.slide-r i{position:absolute;top:8px;width:2px;height:28px;margin-left:-1px;border-radius:2px;background:var(--soft)}.slide-r input{position:absolute;inset:0;width:100%;height:44px;-webkit-appearance:none;appearance:none;background:none;cursor:grab;touch-action:pan-y}
.slide-r input::-webkit-slider-runnable-track{height:8px;border-radius:8px;background:linear-gradient(90deg,var(--c) var(--at),var(--line) var(--at))}.slide-r input::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-10px;border-radius:50%;background:#fff;box-shadow:0 1px 6px #0006}
.slide-r input::-moz-range-track{height:8px;border-radius:8px;background:linear-gradient(90deg,var(--c) var(--at),var(--line) var(--at))}.slide-r input::-moz-range-thumb{width:28px;height:28px;border:0;border-radius:50%;background:#fff}
.opens{display:flex;flex-wrap:wrap;gap:8px;align-self:flex-start;max-width:100%;animation:in .25s both}.opens button{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.opens .goto{border-color:var(--go)}
.tips{display:flex;flex-wrap:wrap;gap:8px}.tips button{text-align:left;padding:8px 13px;font-size:14px}
.box .tips{display:grid;gap:0}.box .notice{margin-bottom:10px;justify-self:start}.box .notice button:first-child{padding:9px 0 9px 15px}.box .tips .eg{display:flex;gap:12px;align-items:center;min-height:54px;border:0;border-top:1px solid var(--line);border-radius:0;background:none;font-size:15px;padding:8px 2px}
form{display:flex;gap:6px;align-items:flex-end;border:1px solid var(--line);border-radius:27px;padding:4px;background:var(--fill)}form:focus-within{border-color:var(--go)}.box form{margin:4px 14px 14px}form button{border:0;background:none;border-radius:50%}form .go{width:44px;padding:0;flex:none;background:var(--c)}
textarea{flex:1;min-width:0;resize:none;height:44px;min-height:44px;max-height:140px;font-size:16px;padding:11px 4px;border:0;outline:0;background:none}.did{overflow-wrap:anywhere}.did>span{position:relative}textarea::placeholder{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--soft);opacity:1}
.kept{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom));z-index:2;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 16px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);white-space:nowrap;box-shadow:0 12px 34px #0006}.kept .row{margin:0}.icon{width:44px;padding:0;flex:none}.go{background:var(--c);color:var(--on);border:0;font-weight:650}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}button:disabled{opacity:.5;cursor:default}
.draft{--ink:#1b1c1f;--soft:#69655b;--card:#fffdf8;--line:#1b1c1f2b;--fill:#1b1c1f0a;--go:#1b1c1f;--bad:#a8321f;color:var(--ink);color-scheme:light;width:100%;white-space:normal;display:grid;gap:4px;padding:18px;border-radius:26px;background:#f3efe4;animation:in .3s both}.draft h3{font:500 26px/1.15 var(--serif);letter-spacing:-.015em}.draft .head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.draft>div:not(.row,.head){display:grid}.draft>.row{margin:0}
/* A row of stitches in the app's colour closes the card. */
.draft>.row::before{content:"";flex:0 0 100%;height:3px;margin:8px 0;background:repeating-linear-gradient(90deg,color-mix(in srgb,var(--c) 72%,#1b1c1f) 0 12px,transparent 12px 19px);border-radius:3px}
.draft[inert]{opacity:.55}.draft>.row button{min-height:48px}.draft .go{flex:1;background:#1b1c1f;color:#fff}:host([data-light]) .draft{box-shadow:0 0 0 1px #1b1c1f1a}
.item{--app:#ffb27a;padding:9px 0;display:grid;gap:8px;animation:in .3s both}.item+.item,.draft>.item{border-top:1px solid var(--line)}.item:nth-child(2){animation-delay:.05s}.item:nth-child(3){animation-delay:.1s}.item:nth-child(n+4){animation-delay:.15s}.item .set,.item .bad{margin-right:6px}
.top{display:flex;gap:10px;align-items:flex-start}.top b{flex:1;font-weight:600;overflow-wrap:anywhere;padding:6px 0;min-width:0}.top .icon{width:36px;min-height:36px;border:0;background:none;color:var(--soft)}.top .icon svg{width:18px;height:18px}.top b .part{font-weight:400;font-size:14px;color:var(--soft)}.top b .part::before{content:'\\A•  ';white-space:pre;color:var(--app);font-weight:700}.sep{font-size:0}
.logo{width:32px;height:32px;margin-top:2px;border-radius:50%;background:var(--app);display:grid;place-items:center;flex:none}.logo svg{width:18px;height:18px;fill:none;stroke:#0b0f18;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.logo.own{background:none;border:1px solid var(--line)}.logo .mk{stroke-width:150}.small{font-size:13px;padding:0 11px}:host{color-scheme:dark}:host([data-light]){color-scheme:light}
.set{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.set label,.rows label{display:grid;gap:3px;font-size:12px;color:var(--soft);min-width:0}
.set input,.set select,.rows input,.rows select{font-size:16px;color:var(--ink);width:100%;min-width:0;min-height:40px;padding:6px 9px;border-radius:10px;border:1px solid var(--line);background:var(--card)}
.set .wide{grid-column:1/-1}.rows{display:grid;gap:8px;grid-column:1/-1}.line{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr)) 36px;gap:6px;align-items:end;border-top:1px dashed var(--line);padding-top:8px}.line .icon{width:36px;min-height:40px}
.shots{display:flex;gap:8px;padding:0 12px 8px}.shots:empty{display:none}.shots button{padding:0;width:56px;min-height:56px;overflow:hidden;position:relative}.shots img{width:100%;height:56px;object-fit:cover;display:block}
.bar{border-radius:24px;display:grid;gap:10px}.bar .log:empty,.bar:not(:focus-within) .tips.only,.bar:has(.log:not(:empty)) :is(.tips.only,.eg){display:none}.bar .log{max-height:min(46dvh,380px)}.earlier{align-self:center;min-height:40px;border:0;background:none;color:var(--soft);font-size:14px}@media (pointer:coarse){.bar .log{max-height:none;overflow:visible}.bar .log:not(.all) .old{display:none}}@media (pointer:fine){.earlier{display:none}}.bar .shots{padding:0}.bar .tips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.bar .tips button{white-space:nowrap;flex:none;min-height:40px}.bar form{background:var(--card)}.bar form:focus-within{background:var(--card);border-color:var(--go)}
/* A conversation stays a narrow column on a wide page. */
.bar:has(.log:not(:empty))>*{width:100%;max-width:500px;justify-self:center}
/* Send stays quiet until there is something to send. */
.bar form:not(:focus-within):has(textarea:placeholder-shown) .go{background:none;color:var(--soft)}
form.busy .go{background:var(--c)!important;color:var(--on)!important}form.busy .go svg{display:none}form.busy .go::after{content:"";display:block;width:14px;height:14px;margin:auto;border-radius:4px;background:currentColor}
.drop{outline:2px dashed var(--go);outline-offset:4px;border-radius:27px}.box.drop{outline-offset:-8px}
@media(max-width:600px){.box{right:0;left:0;bottom:0;width:100%;height:100dvh;border:0;border-radius:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}}
@media(min-width:1024px){.open{bottom:24px;right:24px}}`;
  const MARK = '<svg class="mk" viewBox="0 0 1024 1024" aria-hidden="true"><defs><linearGradient id="ravel-warm" gradientUnits="userSpaceOnUse" x1="35" y1="-164" x2="462" y2="-534"><stop stop-color="#ff3d6e"/><stop offset=".5" stop-color="#ff6a45"/><stop offset="1" stop-color="#ffb04d"/></linearGradient></defs><g transform="translate(344 766) scale(1.2535)"><path class="tail" pathLength="1" d="M34.8 -164.1C222.8 -271.2 393.3 -405 461.9 -534"/><path pathLength="1" d="M-193.9 -311.6C-78.5 -278.5 -0.1 -229.1 106.1 -71.6A128 128 0 1 1 -58.1 -114C-28.2 -129.3 1.7 -145.3 31.1 -162"/></g></svg>';
  const line24 = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const PEN = line24('<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>'), BELL = line24('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>'), UP = line24('<path d="M12 19V5M6 11l6-6 6 6"/>');
  // Ravel's own picture is a tangled thread that gets pulled straight.
  const KNOT = 'M196 60c16 0 18-44 48-44s34 80 8 88-54-40-28-66 74-14 76 20-46 56-62 30 24-66 52-50 14 58 42 58h24';
  const thread = (moving) => '<svg class="thread" viewBox="0 0 360 120" aria-hidden="true"><path class="knot" d="' + (moving ? 'M4 60h192' + KNOT.slice(7) : KNOT) + '"/><path class="pull" pathLength="1" d="M4 60h192' + (moving ? KNOT.slice(7) : '') + '"/>' + (moving ? '' : '<circle cx="196" cy="60" r="9"/>') + '</svg>';
  const TICK = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.500l4.500 4.500L19 7.500"/></svg>';

  // The app a request belongs to, drawn with that app's logo and colour.
  const APPS = { breaks: ['proc', '#35c6ef'], care: ['rituals', '#fc947e'], habits: ['rituals', '#fc947e'], money: ['shopping', '#fabb41'], study: ['study', '#45d09e'] };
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
    set('--c', color); set('--on', own ? '#fff' : '#0b0f18'); set('--go', light ? 'color-mix(in srgb,' + color + ' 62%,#14203a)' : APPS[PAGE][1]);
  };
  // The round button takes the page's own colours, so it stays quiet on every page.
  const settle = () => {
    paint(host);
    const c = getComputedStyle(document.body), [card, line, ink] = SKIN[PAGE], set = (k, v) => v ? host.style.setProperty(k, v) : host.style.removeProperty(k);

    // Habits scales its page a little. The chat still fills the whole screen.
    host.style.zoom = 1 / (+c.zoom || 1);
    set('--fab', c.getPropertyValue(card).trim()); set('--fab-line', c.getPropertyValue(line).trim()); set('--fab-ink', c.getPropertyValue(ink).trim());
    set('--fab-page', /, 0\)$|transparent/.test(c.backgroundColor) ? '' : c.backgroundColor); set('--fab-dot', APPS[PAGE]?.[1]); set('--c', APPS[PAGE]?.[1]);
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
    const x = el('div', 'draft'), list = el('div'), foot = el('div', 'row'), head = el('div', 'head');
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
    foot.append(yes, button('Cancel', cancel)); head.append(title, el('span', 'note', 'Nothing saved yet')); x.append(head, list, foot);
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
    const STOPPED = 'Stopped';
    let talk = [], draft = null, photos = [], busy = false, halt = null;
    input.placeholder = placeholder;
    // A reply taller than the chat shows from its first line.
    const down = () => {
      const last = log.lastElementChild, long = last?.matches('.opens') ? last.previousElementSibling : last;
      log.scrollTop = long?.matches('.ai') && long.offsetHeight > log.clientHeight * 0.8 ? long.offsetTop - log.offsetTop - 12 : log.scrollHeight;
    };
    // On a touch screen the chat in a page has no scroll of its own, so a finger on it moves the page. Older messages fold away.
    const fold = (who) => {
      if (who !== 'me' || !root.querySelector('.bar')) return;
      const old = [...log.children].slice(0, -1).filter((n) => !n.classList.contains('earlier')); old.forEach((n) => n.classList.add('old')); log.classList.remove('all');
      let b = log.querySelector('.earlier');
      if (!old.length) return b?.remove();
      if (!b) { b = button('', () => { const all = log.classList.toggle('all'); b.textContent = all ? 'Hide earlier' : 'Show earlier'; b.setAttribute('aria-expanded', all); }); b.classList.add('earlier'); log.prepend(b); }
      b.textContent = 'Show earlier'; b.setAttribute('aria-expanded', 'false');
    };
    const say = (who, text, node) => { const x = el('div', who, text || ''); if (node) x.append(node); log.querySelectorAll('.tips,.hello').forEach((n) => n.remove()); log.append(x); fold(who); down(); return x; };
    const drawShots = () => shots.replaceChildren(...photos.map((p, i) => { const b = button('', () => { photos.splice(i, 1); drawShots(); }), im = el('img'); b.setAttribute('aria-label', 'Remove photo ' + (i + 1)); im.alt = ''; im.src = 'data:' + p.type + ';base64,' + p.data; b.append(im); return b; }));
    const addPhotos = async (files) => { for (const f of [...files].slice(0, 3 - photos.length)) try { photos.push(await shrink(f)); } catch (e) { say('ai', '').append(el('div', 'bad', e.message)); } drawShots(); input.focus(); };
    const drop = () => { draft?.node.remove(); draft = null; };

    // The thing may have been deleted since the answer, so a tap that finds nothing says so.
    const opener = (o) => { const b = button(o.label, () => { const r = o.run(); if (r && r.ok === false) b.replaceWith(el('span', 'note', 'It isn’t there anymore')); }, 'goto'); b.setAttribute('aria-label', o.full); return b; };

    // An answer to drag. The device works out every step, so moving it asks nobody.
    const slideCard = (all) => {
      const box = el('div', 'slide'), title = el('div', 'slide-t'), at = el('span', 'slide-at'), big = el('b'), line = el('p'), note = el('p', 'note'), range = el('input'), wrap = el('div', 'slide-r'), pin = el('i'), picks = el('div', 'slide-p');
      range.type = 'range'; let s = all[0];
      const draw = () => { const r = s.say(+range.value), of = (v) => 100 * (v - s.min) / (s.max - s.min || 1); at.textContent = r.at; big.textContent = r.big; big.className = r.words ? 'words' : ''; line.textContent = r.line; box.dataset.tone = r.tone; range.style.setProperty('--at', of(+range.value) + '%'); range.setAttribute('aria-valuetext', r.at + '. ' + r.big + '. ' + r.line); pin.dataset.is = s.pin; pin.hidden = !(s.mark > s.min && s.mark < s.max); pin.style.left = 'calc(' + of(s.mark) + '% + ' + (14 - 0.28 * of(s.mark)) + 'px)'; };
      const use = (x) => { s = x; title.textContent = s.title; range.min = s.min; range.max = s.max; range.step = s.step || 1; range.value = s.value; range.setAttribute('aria-label', s.title); note.textContent = s.note || ''; note.hidden = !s.note; [...picks.children].forEach((b, i) => b.setAttribute('aria-pressed', String(all[i] === s))); draw(); };
      if (all.length > 1) all.forEach((x) => picks.append(button(x.label, () => use(x))));
      range.oninput = draw; wrap.append(pin, range); box.append(...(all.length > 1 ? [picks] : []), title, at, big, line, wrap, note); use(s);
      return box;
    };

    const undoRow = (take, lines = []) => {
      const row = el('div', 'row'), at = Date.now(), b = button('Undo', async () => {
        b.disabled = true;
        // Sync notes a save a moment later, and an undo before that would be lost.
        await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - at))));
        const { did, left } = await take(); window.dispatchEvent(new Event('ravel-agent-saved'));
        const said = !did ? 'Not undone, because it was changed again since' : left ? 'Undone, except what you changed since' : 'Undone';
        b.replaceWith(el('span', 'note', said)); if (did) row.querySelector('.goto')?.remove(); talk.push({ role: 'ai', text: did ? 'The person tapped Undo. This was taken back, and things are as they were before it: ' + (lines.join('; ') || 'the last save') + (left ? '. A part changed since stayed.' : '') : 'The person tapped Undo, but it had changed since, so it stayed.', calls: [] });
      });
      row.append(b); saves.push(b);
      return row;
    };
    const show = (calls, reply, then) => {
      drop();
      const holder = say('ai slip', '', el('div', 'said', reply)), d = { calls, node: holder, then };
      holder.append(card(calls, {
        cancel: () => { drop(); say('ai', 'Left as it was.'); talk.push({ role: 'ai', text: 'The person closed that draft, so nothing in it was saved.', calls: [] }); },
        then,
        save: async (list, then) => {
          busy = true;
          holder.querySelectorAll('button,input,select').forEach((b) => { b.disabled = true; });
          let out;
          try { out = await C.apply(list); } catch (e) { holder.querySelectorAll('button,input,select').forEach((b) => { b.disabled = false; }); holder.append(el('div', 'bad', e.message)); return; } finally { busy = false; }
          drop(); window.dispatchEvent(new Event('ravel-agent-saved'));
          const done = say('ai done', '');
          for (const r of out.results.filter((r) => r.ok)) { const did = el('div', 'did'); did.innerHTML = TICK; const line = el('span'); line.append(el('span', 'sep', '✓ '), r.line); did.append(line); done.append(did); }
          for (const r of out.results.filter((r) => !r.ok)) done.append(el('div', 'bad', r.line));
          talk.push({ role: 'ai', text: 'Saved: ' + out.results.filter((r) => r.ok).map((r) => r.line).join('; '), calls: [] });
          if (out.undo) {
            const row = undoRow(out.undo, out.results.filter((r) => r.ok).map((r) => r.line)), made = then ? [] : C.opensFor?.(out.results.filter((r) => r.ok).map((r) => r.line).join('\n'), false) || [];
            if (made.length === 1) row.append(opener({ ...made[0], label: 'Open' }));
            done.append(row);
          }
          down();
          // A timer that starts in Study opens Study itself, so it wins over the page.
          if (C.hand(out.later) || !then) return;
          C.keepUndo(out, list.length);
          C.run(then.name, then.args);
        },
      }));
      draft = d; down();
    };

    // While an answer is on its way the card waits, so an old version of it cannot be saved.
    const hold = (on) => { const c = draft?.node.querySelector('.draft'); if (c) c.inert = on; };

    // A plain yes or cancel answers the card without the AI. A yes to a question goes to the AI, and a delete needs its button.
    const settle = (text) => {
      const c = draft?.node.querySelector('.draft'), yes = c?.querySelector('.go');
      if (!c) return false;
      if (NO.test(text)) { say('me', text); drop(); say('ai', 'Left as it was.'); return true; }
      if (!YES.test(text) || yes.disabled || /\?/.test(draft.node.querySelector('.said')?.textContent || '')) return false;
      say('me', text);
      if (C.tryOut(draft.calls).some((r) => r.deletes)) { const n = draft.node; say('ai', 'This one deletes something, so tap Yes on the card.'); log.append(n); down(); } else yes.click();
      return true;
    };

    let loaded = false, waiting = false;
    const ask = async (text) => {
      const images = photos, typed = String(text || '').trim();
      text = typed || (images.length ? 'Read this photo and prepare what it holds.' : '');
      if (busy || waiting || !text) return;

      // The actions may still be loading when the page has just opened.
      if (!loaded) { waiting = true; await C.load(); loaded = true; waiting = false; }

      // The last save can be taken back in words, without asking the AI.
      if (!images.length && TAKE_BACK.test(text)) {
        const back = saves.filter((b) => b.isConnected && !b.disabled).at(-1);
        input.value = ''; say('me', text);
        if (back) { if (!log.contains(back)) say('ai', 'Taking back your last save.'); back.click(); } else say('ai', 'There is nothing to undo. I can take back what I saved here since this page opened.');
        return;
      }
      if (!images.length && settle(text)) { input.value = ''; input.style.height = ''; return; }
      busy = true; hold(true); input.value = ''; input.style.height = ''; photos = []; drawShots();
      const go = form.querySelector('.go'), stop = new AbortController(), stopped = new Promise((r, no) => { stop.signal.addEventListener('abort', () => no(STOPPED)); }); stopped.catch(() => {});
      halt = () => stop.abort(); form.classList.add('busy'); go.setAttribute('aria-label', 'Stop'); go.title = 'Stop';
      const mine = say('me', text + (images.length ? '\n' + images.length + (images.length > 1 ? ' photos' : ' photo') : ''));
      const wait = say('ai wait', ''); wait.innerHTML = thread(true); wait.append(el('span', '', images.length ? 'Reading the photo…' : 'On it…'));
      const slow = setTimeout(() => { wait.lastChild.textContent = 'The free AI is slow right now. Still trying…'; }, 8000);
      let calls = [], reply = '', problem = '', then = null, went = false, slides = null, refused = []; const how = !local && !images.length && !draft ? C.howTo?.(PAGE, text) : null, topics = new Set(how?.topics);
      try {
        const fast = !local && !images.length && (C.readFast(app || PAGE, text, draft?.calls) || !draft && C.openFast?.(PAGE, text));
        if (!fast && !local && !images.length && !draft && !how) slides = await Promise.race([Promise.resolve(C.slideFor?.(text)).catch(() => null), stopped]);
        if (fast) ({ reply = '', calls = [] } = fast);
        else if (slides) reply = slides[0].now;
        else if (local) ({ reply = '', calls = [] } = await Promise.race([local(text), stopped]) || {});
        else {
          const waiting = draft ? '\n\nThe draft on the card now: ' + JSON.stringify(draft.calls) : '';
          const past = talk.slice(-8); while (past.length && past[0].role !== 'user') past.shift();
          const messages = [...past, { role: 'user', text: text + (how ? '\n\nAnswer from "guide" in the app data. Say how it works, then how to use it best, in up to six short sentences. A demo button is under your answer.' : C.asksWhy?.(text) ? '\n\nIf this asks for a reason, take it only from the numbers in the app data and "recentChanges", and show the sum. If they do not show the reason, say that you do not know. Never guess one.' : '') + waiting, ...(images.length && { images }) }];
          // A photo with no hint is most often a date sheet, a timetable, a portal page or a bill.
          const hints = tools ? [] : C.guess(images.length ? text.replace(/\b(read|this|photo|show(s|ing)?)\b/gi, '') : text), wide = !tools && images.length && !hints.length ? ['tasks', 'timetable', 'attendance', 'exams', 'marks', 'money', 'care'] : [];
          const areas = new Set([...hints, ...wide, ...(draft?.calls || []).flatMap((c) => C.areaOf(c.name))]);
          // The saved data wins over the talk, because an undo or a change by hand happens outside it.
          const named = C.named?.(text) || [], recent = C.recent?.() || [], facts = { savedDataIs: 'Read just now. It holds every save, undo and change by hand, so it is newer than the talk above.', ...(named.length && { namedInThisMessage: named }), ...(recent.length && { recentChanges: recent }) };
          let kept = [], all = null;
          for (let turn = 0, again = 0; turn < TURNS; turn++) {
            const list = [...areas], own = tools || [], fits = [...new Set([...own, ...C.inAreas(list)])];
            // A bar starts with its own feature. Anything else is one more_actions call away.
            const out = await Promise.race([stopped, send(tools ? { messages, state: { ...C.see([...new Set([...(views || []), ...C.viewsOf(list)])]), ...(how && { guide: how.guide }), ...facts }, tools: [...C.declare(fits), C.more([...list, ...own.flatMap(C.areaOf)])] }
              : { messages, state: { ...C.see(list.length ? C.viewsOf(list) : undefined), ...(how && { guide: how.guide }), ...facts }, tools: [...C.declare(C.inAreas(list)), C.more(list)] }, '', stop.signal)]);
            const wants = (out.calls || []).filter((c) => c.name === 'more_actions'), fresh = (out.calls || []).filter((c) => !wants.includes(c)).slice(0, 40).map((c) => ({ id: c.id, name: c.name, args: c.args || {} }));
            for (const c of fresh) if (c.name === 'how_it_works') for (const t of c.args.topics || []) topics.add(t);
            for (const c of wants) for (const k of c.args?.areas || []) areas.add(k);
            reply = out.text || reply;

            // What works stays on the card. A lookup is answered at once, and a part that cannot work goes back to the AI one time.
            const now = C.join(kept, fresh), tried = await Promise.race([C.lookIn(now, C.tryOut(now)), stopped]), of = (c) => tried[now.indexOf(c)];
            kept = now.filter((c, i) => tried[i].ok && !C.tools[c.name]?.answer);
            if (fresh.length) refused = fresh.filter((c) => !of(c).ok && !C.tools[c.name]?.answer).map((c) => of(c).line).filter(Boolean);
            const looks = fresh.some((c) => C.tools[c.name]?.answer);
            if (!wants.length && !looks && (fresh.every((c) => of(c).ok) || again++)) { all = now; break; }
            messages.push({ role: 'ai', text: out.text || '', calls: out.calls, raw: out.raw }, { role: 'tools', results: out.calls.map((c) => {
              if (wants.includes(c)) return { id: c.id, name: c.name, ok: true, line: 'They are here now. Prepare what is left.' };
              const f = fresh.find((x) => x.id === c.id && x.name === c.name), r = f && of(f);
              return { id: c.id, name: c.name, ok: !!r?.ok, line: !r ? 'Too many at once. Send it again.' : r.ok && !C.tools[c.name]?.answer ? r.line + '. It is on the card, so do not send it again.' : r.line };
            }) });
          }
          calls = all || kept;
          calls = calls.filter((c) => !C.tools[c.name]?.answer);
        }
        // Opening a page changes nothing, so it needs no confirmation.
        // Next to other changes it waits on their card, or the page would leave before the yes.
        const goes = calls.filter((x) => C.tools[x.name]?.go && C.run(x.name, x.args, true).ok).slice(-1);
        calls = calls.filter((c) => !C.tools[c.name]?.go);
        if (calls.length) then = goes[0] || draft?.then;
        else for (const c of goes) { const r = C.run(c.name, c.args); reply ||= r.line; went = true; }
      } catch (e) { problem = e === STOPPED ? STOPPED : e.message; }

      // The guide is on the device, so a how-to question has an answer without the AI too.
      if (problem && problem !== STOPPED && how) { reply = how.plain; problem = ''; }
      clearTimeout(slow); wait.remove(); busy = false; hold(false); halt = null; form.classList.remove('busy'); go.setAttribute('aria-label', 'Send'); go.title = 'Send';

      // A stopped message goes back in the box. Nothing was saved, because only a yes on a card saves.
      if (problem === STOPPED) { mine.remove(); input.value = input.value || typed; if (!photos.length) { photos = images; drawShots(); } input.focus(); return; }
      if (problem) { say('ai', '').append(el('div', 'bad', problem)); input.value = input.value || typed; if (!photos.length) { photos = images; drawShots(); } }
      else if (slides) { log.append(slideCard(slides)); down(); }
      else if (calls.length) show(calls, reply, then);
      else {
        const said = say('ai', reply || 'I couldn’t find anything to do there.');
        // The AI may say it is done when nothing was. What really happened is added under it.
        const claims = !went && /^\W*(?:(?:ok|okay|great|sure|all)\W+)?(?:saved|done|added|deleted|removed|marked|logged|updated|moved|created|set)\b/i.test(reply);
        if (refused.length && !went) said.append(el('div', 'bad', [...new Set(refused)].slice(0, 3).join('\n').replaceAll('a date, YYYY-MM-DD', 'a real date')));
        if (claims) said.append(el('div', 'note', 'Nothing new was saved just now.'));
        // A demo for a how-to question, else a button for each thing the answer names. A page that was just opened needs none.
        const demos = topics.size && reply ? C.demosFor([...topics]) : [], opens = demos.length || went || !reply ? [] : C.opensFor(reply);
        if (demos.length || opens.length) { const row = el('div', 'opens'); for (const d of demos) row.append(button(d.label, d.run, 'go')); for (const o of opens) row.append(opener(o)); log.append(row); down(); }
      }
      // A failed try is not part of the talk, so the next one starts clean.
      if (!problem) talk = [...talk, { role: 'user', text }, { role: 'ai', text: [reply, slides ? 'The person can drag a slider for ' + slides.map((s) => s.title).join(', ') + '.' : '', calls.length ? 'Draft shown: ' + JSON.stringify(calls) : ''].filter(Boolean).join('\n'), calls: [] }].slice(-8);
      onLine?.();
    };

    form.onsubmit = (e) => { e.preventDefault(); if (busy && halt) return halt(); ask(input.value); };
    root.querySelector('.photo').onclick = () => pick.click();
    if (local) root.querySelector('.photo').hidden = true;
    pick.onchange = () => { addPhotos(pick.files); pick.value = ''; };
    const area = root.querySelector('.box,.bar'), held = (e) => !local && [...(e.dataTransfer?.types || [])].includes('Files');
    for (const type of ['dragenter', 'dragover']) area.addEventListener(type, (e) => { if (held(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; area.classList.add('drop'); } });
    area.addEventListener('dragleave', (e) => { if (!area.contains(e.relatedTarget)) area.classList.remove('drop'); });
    area.addEventListener('drop', (e) => { if (!held(e)) return; e.preventDefault(); area.classList.remove('drop'); addPhotos(e.dataTransfer.files); });
    root.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !local) { e.preventDefault(); addPhotos(f); } });
    input.addEventListener('focus', wake);
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight + 2) + 'px'; });

    // The apps' own shortcuts stay quiet while someone types here.
    for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target === input) { e.preventDefault(); ask(input.value); }
    });
    // Problems the app found wait in Ask Ravel. A tap asks for the fix, and the cross hides one for three days.
    const tipRow = (list = tips) => {
      const t = el('div', 'tips');
      for (const n of notices ? C.notices(app).slice(0, 3) : []) {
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
    const x = el('div', 'ai', 'Tell me what to do, or add a photo, and I\'ll fill it in. You check it before anything is saved.\n\nTo answer, I send Google\'s Gemini, or a backup AI (through Vercel, OpenRouter, Z.ai, Cloudflare or Groq) when Gemini is used up, your message, your photo and a summary of the apps it is about, such as tasks, exams, classes, attendance, marks, shows, rituals and spending. If you let me choose your reminders, I also send their texts and which ones you opened. Your private habit\'s name is never sent.');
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
    const c = chat(root, { views, tools, tips, app, local, placeholder });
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
    const refresh = () => { const next = c.tipRow(); next.hidden = !next.childElementCount; next.classList.add('only'); if (row) row.replaceWith(next); else root.querySelector('.bar').append(next); row = next; };
    refresh(); addEventListener('trackers-sync', refresh); addEventListener('ravel-agent-saved', refresh);
    const show = () => { dress(host); host.hidden = false; };
    // The page sets its own style on the bar first.
    if (local || known()) queueMicrotask(show); else ready.then(show);
    ready.then(refresh);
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
    x.innerHTML = thread(); x.append(el('b', '', h < 5 ? 'Still up?' : h < 12 ? 'Morning!' : h < 17 ? 'Hey!' : 'Evening!'), el('span', 'note', 'Tell me what to do, or what’s going wrong.'));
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
      + '<section class="box" role="dialog" aria-label="Ask Ravel" hidden><header><button type="button" class="icon close" aria-label="Close">✕</button><h2>' + MARK + 'Ravel</h2><button type="button" class="icon bell" title="Let Ravel pick your reminders" aria-label="Let Ravel pick your reminders">' + BELL + '</button></header><div class="log" role="log" aria-live="polite"></div>'
      + FORM + '</section>';
    document.body.append(host); settle(); root.querySelector('.open').hidden = quiet;
    box = chat(root, { tips: TIPS, notices: true });
    new MutationObserver(settle).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'data-accent', 'class'] });

    // After a card opened this page, its Undo is offered here.
    const offer = () => {
      const kept = C.keptUndo();
      if (!kept) return;
      const x = el('div', 'kept', kept.count > 1 ? '✓ Saved all ' + kept.count : '✓ Saved'), off = button('✕', () => x.remove(), 'icon');
      off.setAttribute('aria-label', 'Close'); x.setAttribute('role', 'status'); x.append(box.undoRow(kept.undo), off); root.append(x); setTimeout(() => x.remove(), 20000);
    };
    offer();
    addEventListener('ravel-agent-went', () => { if (open) show(false); offer(); });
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
    try { if (await allowed() && !root) { mount(); await C.load(); on(); } else if (!root) dispatchEvent(new Event('ravel-agent-none')); } finally { asking = false; }
  };

  // The account that signs in may be another one, without the AI.
  const recheck = async () => {
    const who = window.TrackersSync?._internal?.userId;
    if (!root || !who || await allowed() || last()?.who !== who || last().on) return;
    host.hidden = true; document.querySelectorAll('.ravel-bar').forEach((x) => { x.hidden = true; });
  };
  addEventListener('trackers-sync', () => { tryMount(); recheck(); });
  if (document.readyState !== 'loading') tryMount(); else addEventListener('DOMContentLoaded', tryMount);

  // ---------- The one message on the dashboard ----------

  // The app picks it from its own numbers. The AI may word it better, or say it is not worth a message. An urgent one shows either way.
  const WORDS = 'The app may show the student one message on the home page. Reply with NOTHING unless it would change what they do today. Otherwise reply with exactly two lines: a headline of at most 9 words, then one short reason. Speak like a friend, in plain words, and never scold or comment on their habits. Use only numbers from the message. Prepare no action.';
  const honest = (words, source) => { const had = new Set(source.match(/\d+/g) || []); return (words.match(/\d+/g) || []).every((x) => had.has(x)); };
  const worded = async (n) => {
    const day = C.util.ymd(), had = prefs().brief;
    if (had?.day === day && had.key === n.key) return had.say;
    const plain = n.say.slice(0, 2).join('\n'), out = await call({ text: WORDS + '\n\nMessage: ' + plain, state: {}, tools: [] });
    const lines = String(out.text || '').split('\n').map((x) => x.trim()).filter(Boolean), skip = /^nothing\b/i.test(lines[0] || '');
    const say = skip ? n.big >= 80 ? n.say : null : lines.length === 2 && lines[0].length <= 70 && lines[1].length <= 140 && honest(lines.join(' '), plain) ? [...lines, n.say[2]] : n.say;
    setPrefs({ brief: { day, key: n.key, say } });
    return say;
  };
  const dashboard = () => {
    const at = document.querySelector('[data-ravel-brief]');
    if (!at) return;
    const host = bar({ label: 'Tell Ravel anything', placeholder: 'Add or ask anything', tips: ['What should I do now?', 'Plan my evening', 'What have I been putting off?'], app: '' });
    at.append(host);
    let shown = '', turn = 0;
    const put = (n, say) => {
      const gone = (how) => { C.said(n, how); window.hubSay(null); };
      window.hubSay({ key: n.key, app: n.app.split('.')[0] === 'money' ? 'shop' : n.app.split('.')[0], title: say[0], why: say[1], go: say[2], close: () => gone('closed'),
        act: () => { gone('used'); if (n.fill) { host.ravel.input.value = n.fill; host.ravel.input.focus(); } else host.ravel.ask(n.ask); } });
    };
    const draw = async () => {
      if (!prefs().ok || document.hidden || !(window.RavelAgentTransport || window.TrackersSync?._internal?.userId)) return;
      const n = C.theOne(), mine = ++turn, key = n ? n.key + n.id : '';
      if (key === shown) return;
      if (!n) { shown = ''; window.hubSay?.(null); return; }
      const say = navigator.onLine ? await worded(n).catch(() => n.say) : n.say;
      if (mine !== turn) return;
      shown = key;
      if (!say || !window.hubSay) return;
      C.said(n); put(n, say);
    };
    ready.then(draw); addEventListener('trackers-sync', draw); document.addEventListener('visibilitychange', draw);
    let was = !!prefs().ok; watchers.add(() => { if (!was && prefs().ok) { was = true; draw(); } });
  };
  if (known()) dashboard(); else ready.then(dashboard);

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
