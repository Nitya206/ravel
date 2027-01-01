/* ── RAVEL AGENT · BREAKS ──
   Shows, films and books: add them, tick them off, change them and plan them.
   Every action writes what the Breaks page writes, in the page's own shapes. */
(function () {
  'use strict';
  const C = window.RavelAgentCore;
  if (!C) return;
  const { ymd, uid, text, isDay, fail, str, num, bool, pick } = C.util;

  const DAY = 86400000;
  const LIB = 'phub_library', SCHED = 'phub_schedule', QUEUED = 'phub_queued_eps', SESSION = 'phub_session_eps', LOG = 'phub_log';
  const TYPES = ['anime', 'show', 'movie', 'manga', 'manhwa', 'novel', 'lightnovel', 'book', 'social'];
  const STATUS = ['watching', 'next-up', 'on-hold', 'upcoming', 'completed'];
  const MOODS = ['brain-off', 'hype', 'emotional damage', 'cozy', 'chaos', 'slow-burn', 'dark', 'psychological', 'action', 'thriller', 'binge-worthy', 'aesthetic', 'horror', 'comedy', 'romance', 'fantasy', 'sci-fi', 'wholesome', 'mystery', 'slice-of-life', 'nostalgic'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const WINDOWS = ['dawn', 'morning', 'afternoon', 'evening', 'night'];
  const AVG = () => window.PHUB_AVG_MINS || { anime: 24, show: 45, movie: 110, manga: 10, manhwa: 10, novel: 15, lightnovel: 15, book: 15 };
  const EPILOGUE = 9999;

  // The page's colour list.
  const COLOURS = { scarlet: '#ff2020', crimson: '#a50020', raspberry: '#e11d48', coral: '#ff6b6b', 'hot pink': '#ff2d95', sakura: '#ffb7d5', 'blood orange': '#ff4500', amber: '#ff9900', terracotta: '#b84c1e', copper: '#b5651d', 'neon yellow': '#f5e400', gold: '#ffd700', champagne: '#e8c87a', lime: '#a3e635', 'neon green': '#39ff14', emerald: '#00c850', forest: '#16a34a', sage: '#6baa8e', mint: '#00ffaa', teal: '#008080', 'cyber cyan': '#00e5ff', ice: '#d0eeff', 'sky blue': '#56b4e9', 'royal blue': '#4169e1', cobalt: '#1a56db', periwinkle: '#818cf8', indigo: '#4338ca', violet: '#a855f7', lavender: '#d8b4fe', 'deep purple': '#6b21a8', plum: '#a21caf', fuchsia: '#e040fb', magenta: '#ff006e', orchid: '#da70d6', slate: '#7e9abf', silver: '#94a3b8', steel: '#4682b4' };

  const isRead = (t) => ['manga', 'manhwa', 'novel', 'lightnovel', 'book'].includes(t);
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const unit = (t) => isRead(t) ? 'chapter' : t === 'social' ? 'video' : 'episode';
  const short = (t) => isRead(t) ? 'Ch.' : 'Ep.';
  const nice = (day) => new Date(day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const addDays = (day, n) => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const day = (v) => !v ? '' : isDay(v) ? v : fail('Dates are YYYY-MM-DD');

  const library = () => { const x = C.read(LIB, []); return Array.isArray(x) ? x : fail('The library could not be read, so nothing was changed.'); };
  const schedule = () => C.read(SCHED, {});
  const log = (words) => {
    const d = new Date(), at = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
    C.write(LOG, [{ id: uid('log'), timestamp: ymd() + 'T' + at + 'Z', text: words }, ...C.read(LOG, [])]);
  };

  // ---------- A title's parts, in order, with the key the page stores for each ----------

  const arcNums = (a) => {
    const out = [], end = Math.floor(a.chapterEnd);
    if (a.prologue && a.chapterStart !== 0) out.push(0);
    for (let n = a.chapterStart; n <= end; n++) out.push(n);
    if (a.chapterEnd !== end) out.push(a.chapterEnd);
    if (a.epilogue) out.push(EPILOGUE);
    return out;
  };
  const sections = (x) => x.arcs?.length
    ? x.arcs.map((a, i) => ({ name: a.name, units: arcNums(a).map((n) => ({ key: 's' + i + '_' + n, n, s: i })) }))
    : (x.seasons || []).map((se, i) => ({ name: se.name, units: (se.episodes || []).map((e) => ({ key: 's' + i + '_' + e.number, n: e.number, s: i })) }));
  const flat = (x) => !(x.arcs?.length || x.seasons?.length);
  const units = (x) => flat(x) ? Array.from({ length: x.totalEpisodes || 0 }, (_, i) => ({ key: i + 1, n: i + 1 })) : sections(x).flatMap((s) => s.units);
  const seen = (x) => new Set((x.watchedEpisodes || []).map(String));
  const left = (x) => { const have = seen(x); return units(x).filter((u) => !have.has(String(u.key))); };
  const counts = (x) => x.type === 'social'
    ? { watched: (x.socialVideos || []).filter((v) => v.watched).length, total: (x.socialVideos || []).length }
    : { watched: (x.watchedEpisodes || []).length, total: x.totalEpisodes || 0 };
  const where = (x, u) => {
    if (x.type === 'movie') return 'the film';
    const ch = u.n === 0 ? 'Prologue' : u.n === EPILOGUE ? 'Epilogue' : short(x.type) + ' ' + u.n;
    if (u.s === undefined || sections(x).length < 2) return ch;
    const se = sections(x)[u.s];
    if (isRead(x.type)) return x.type === 'lightnovel' ? se.name + ' ' + ch : ch;
    return se.name + ' Ep. ' + (se.units.indexOf(se.units.find((y) => y.key === u.key)) + 1);
  };

  // ---------- Finding a title ----------

  const find = (lib, a) => {
    const q = norm(a.show || a.title);
    if (q) {
      const same = lib.filter((x) => norm(x.title) === q);
      if (same.length === 1) return same[0];
    }
    const byId = lib.find((x) => String(x.id) === String(a.id));
    if (byId) return byId;
    const near = q ? lib.filter((x) => norm(x.title).includes(q)) : [];
    if (near.length === 1) return near[0];
    if (near.length > 1) return fail('More than one title matches "' + text(a.show || a.title, 40) + '". Say which one.');
    return fail(q ? '"' + text(a.show || a.title, 60) + '" is not in Breaks' : 'No title has that id. Read the app again.');
  };

  // ---------- Next Up, and clearing what points at a title ----------

  const queued = (lib) => lib.filter((i) => i.queuePos != null && i.type !== 'social' && !['watching', 'completed', 'graveyard'].includes(i.status)).sort((a, b) => a.queuePos - b.queuePos);
  const renumber = (lib) => queued(lib).forEach((x, i) => { x.queuePos = i + 1; });
  const queue = (lib, x) => {
    if (x.type === 'social') fail(x.title + ' is a channel, so it has no place in Next Up');
    if (['completed', 'graveyard'].includes(x.status)) fail(x.title + ' is ' + (x.status === 'completed' ? 'finished' : 'dropped') + ', so it cannot go in Next Up');
    if (queued(lib).includes(x)) return;
    delete x.queuedFrom;
    if (x.status === 'watching') { x.queuedFrom = 'watching'; x.status = (x.watchedEpisodes || []).length ? 'on-hold' : 'upcoming'; }
    x.queuePos = queued(lib).reduce((m, q) => Math.max(m, q.queuePos), 0) + 1;
  };
  const unqueue = (x) => { if (x.queuedFrom === 'watching') x.status = 'watching'; delete x.queuePos; delete x.queuedFrom; };

  // Drops the schedule entries that match, and writes only if something went.
  const unschedule = (match) => {
    const s = schedule();
    let changed = false;
    for (const k of Object.keys(s)) {
      const kept = s[k].filter((e) => !match(e, k));
      if (kept.length === s[k].length) continue;
      changed = true;
      if (kept.length) s[k] = kept; else delete s[k];
    }
    if (changed) C.write(SCHED, s);
  };
  const forget = (key, id) => { const x = C.read(key, {}); if (x[id] === undefined) return; delete x[id]; C.write(key, x); };
  const put = (list, entry, same) => { const i = list.findIndex(same); if (i < 0) list.push(entry); else list[i] = entry; };

  // ---------- Adding ----------

  // "10, 8, ?" or "Part 1: 12; OVA: 2". A null count is one nobody has given.
  const plan = (raw, type) => (Array.isArray(raw) ? raw.join(', ') : String(raw ?? '')).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).map((part, i) => {
    const word = isRead(type) ? (['lightnovel', 'book'].includes(type) ? 'Volume' : 'Arc') : 'Season';
    const m = part.match(/^(?:(.*?)\s*[|:=]\s*)?(\d+|\?)\s*(?:eps?|episodes?|ch|chapters?)?\.?$/i);
    return { name: text(m ? m[1] : part, 60) || word + ' ' + (i + 1), count: m && m[2] !== '?' ? Math.min(3000, +m[2]) : null };
  });

  const moodList = (list) => [...new Set((Array.isArray(list) ? list : String(list || '').split(',')).map((m) => String(m).trim().toLowerCase()).filter((m) => MOODS.includes(m)))];

  const theme = (value) => {
    const v = text(value, 30).toLowerCase();
    if (!v) return { themeClass: '', themeStyles: {} };
    const hex = /^#[0-9a-f]{6}$/.test(v) ? v : COLOURS[v] || fail('"' + v + '" is not one of the colours. Try teal, violet, gold or a code like #00e5ff.');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), rgb = r + ',' + g + ',' + b, a = (n) => 'rgba(' + rgb + ',' + n + ')';
    const warm = '#' + [Math.min(255, b + 80), Math.max(0, r - 40), Math.max(0, g - 80)].map((n) => n.toString(16).padStart(2, '0')).join('');
    return { themeClass: 'theme-custom', themeStyles: { '--accent-cool': hex, '--accent-warm': warm, '--accent-cool-dim': a(0.18), '--tc-rgb': rgb, '--surface': a(0.05), '--surface-2': a(0.09), '--surface-3': a(0.14), '--border': a(0.16), '--border-bright': a(0.35), '--border-glow': a(0.52) } };
  };

  const rating = (v) => v > 0 ? Math.min(10, v) : 0;

  // Builds one record as the page's add form does.
  const build = (a) => {
    const title = text(a.title) || fail('Each one needs a title');
    const type = TYPES.includes(a.type) ? a.type : 'anime', social = type === 'social', read = isRead(type);
    let status = STATUS.includes(a.status) ? a.status : C.read('phub_settings', {}).defaultNewContentStatus || 'watching';
    let nextUp = status === 'next-up';
    if (nextUp) status = 'upcoming';
    if (social && status !== 'on-hold') { status = 'watching'; nextUp = false; }
    const parts = social || type === 'movie' ? [] : plan(a.seasons, type);
    const total = Math.min(20000, Math.max(0, Math.round(a.total || 0)));
    if (status !== 'upcoming' && !social) {
      const open = parts.find((p) => p.count === null);
      if (open) fail('How many ' + unit(type) + 's are in ' + open.name + ' of ' + title + '? Fill it in, or put 0 if it is still coming out.');
      if (!parts.length && type !== 'movie' && a.total === undefined) fail('How many ' + unit(type) + 's does ' + title + ' have? Fill in Total, or put 0 if it is still coming out.');
    }
    const look = theme(a.theme);
    const item = {
      id: title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now() + Math.random().toString(16).slice(2, 6),
      title, type, totalEpisodes: social ? 0 : type === 'movie' ? 1 : total, watchedEpisodes: [], theme: look.themeClass, themeClass: look.themeClass, themeStyles: look.themeStyles,
      moodTags: moodList(a.moods), rating: 0, seasons: [], arcs: [], scheduledDay: null, status, addedDate: ymd(), graveyardDate: null, graveyardNote: '', timerMinutes: 0, notes: text(a.notes, 2000), lastActivityAt: new Date().toISOString(),
    };
    if (!social) for (const [k, v] of [['IMDb', a.imdb], ['MAL', a.mal], ['MDL', a.mdl]]) if (rating(v)) { item['rating' + k] = rating(v); item['rating' + k + 'Manual'] = true; }
    const sum = parts.reduce((n, p) => n + (p.count || 0), 0);
    if (read) {
      item.groupBy = ['volume', 'arc'].includes(a.groupBy) ? a.groupBy : ['lightnovel', 'book'].includes(type) ? 'volume' : 'arc';
      const local = type === 'lightnovel', pro = !!a.prologue, epi = !!a.epilogue;
      if (parts.length) {
        let cursor = 0, extras = 0;
        item.arcs = parts.map((p, i) => {
          const count = Math.max(1, p.count || 0);
          const arc = { id: uid('arc-') + i, name: p.name, chapterStart: local ? (pro ? 0 : 1) : cursor + 1, chapterEnd: local ? count : cursor + count, chapters: [] };
          if (!local && pro) { arc.prologue = true; extras++; }
          if (epi) { arc.epilogue = true; extras++; }
          cursor += count;
          return arc;
        });
        item.totalEpisodes = local ? item.arcs.reduce((n, arc) => n + arcNums(arc).length, 0) : Math.max(total, cursor) + extras;
      } else if ((pro || epi) && total > 0) {
        const arc = { id: uid('arc-'), name: 'Chapters', chapterStart: local && pro ? 0 : 1, chapterEnd: total, chapters: [], solo: true };
        if (!local && pro) arc.prologue = true;
        if (epi) arc.epilogue = true;
        item.arcs = [arc];
        item.totalEpisodes = arcNums(arc).length;
      }
    } else if (parts.length) {
      let n = 0;
      item.seasons = parts.map((p, i) => ({ id: 's' + (i + 1), name: p.name, episodes: Array.from({ length: p.count || 0 }, () => ({ number: ++n, title: '' })) }));
      item.totalEpisodes = sum;
    }
    const link = text(a.link, 500);
    if (link) item.downloadUrl = /^https?:\/\//i.test(link) ? link : 'https://' + link;
    if (!social && a.releaseDate) item.releaseDate = day(a.releaseDate);
    return { item, nextUp };
  };

  // The first parts up to where the person says they are.
  const upTo = (x, season, episode) => {
    const list = sections(x), all = units(x);
    if (!all.length) fail(x.title + ' has no ' + unit(x.type) + ' count yet');
    if (season) {
      if (flat(x)) { if (season > 1) fail(x.title + ' has no season ' + season); } else {
        const se = list[season - 1] || fail(x.title + ' has ' + many(list.length, isRead(x.type) ? 'part' : 'season'));
        const before = list.slice(0, season - 1).flatMap((s) => s.units);
        if (!se.units.length) fail('How many ' + unit(x.type) + 's are in ' + se.name + ' of ' + x.title + '? Add them first.');
        if (!episode) return [...before, ...se.units];
        // Chapters go by their printed number, episodes by their place in the season.
        let mine = x.arcs?.length ? se.units.filter((u) => u.n <= episode) : se.units.slice(0, episode);
        if (x.arcs?.length && !mine.some((u) => u.n === episode)) mine = episode <= se.units.length ? se.units.slice(0, episode) : [];
        if (episode > Math.max(se.units.length, x.arcs?.length ? Math.max(...se.units.map((u) => u.n).filter((n) => n !== EPILOGUE)) : 0)) fail(se.name + ' of ' + x.title + ' has only ' + many(se.units.length, unit(x.type)));
        return [...before, ...mine];
      }
    }
    if (x.type === 'lightnovel' && x.arcs?.length > 1) fail('Which volume of ' + x.title + '? Chapters start again in each one.');
    if (x.arcs?.length) {
      const hit = all.findIndex((u) => u.n === episode);
      if (hit >= 0) return all.slice(0, hit + 1);
    }
    if (episode > all.length) fail(x.title + ' has only ' + many(all.length, unit(x.type)));
    return all.slice(0, episode);
  };

  const describe = (x, nextUp) => {
    if (x.type === 'social') return x.title + ': channel' + (x.status === 'on-hold' ? ', on hold' : '') + (x.downloadUrl ? ', link' : '');
    const c = counts(x), bits = [];
    if (x.type === 'movie') bits.push('film');
    else {
      const parts = sections(x).length;
      if (parts) bits.push(many(parts, isRead(x.type) ? (x.groupBy === 'volume' ? 'volume' : 'arc') : 'season'));
      bits.push(c.total ? many(c.total, unit(x.type)) : unit(x.type) + ' count not known');
    }
    if (c.watched) bits.push(c.watched >= c.total && x.type === 'movie' ? 'watched' : c.watched + (isRead(x.type) ? ' read' : ' watched'));
    bits.push(nextUp ? 'next up' : x.status === 'on-hold' ? 'on hold' : x.status);
    if (x.moodTags.length) bits.push(x.moodTags.join(' and '));
    for (const k of ['IMDb', 'MAL', 'MDL']) if (x['rating' + k]) bits.push(k + ' ' + x['rating' + k]);
    if (x.themeStyles['--accent-cool']) bits.push('colour ' + (Object.keys(COLOURS).find((n) => COLOURS[n] === x.themeStyles['--accent-cool']) || x.themeStyles['--accent-cool']));
    if (x.releaseDate) bits.push('out ' + nice(x.releaseDate));
    if (x.downloadUrl) bits.push('link');
    return x.title + ': ' + bits.join(', ');
  };

  const ITEM = {
    title: str('Title'),
    type: pick(TYPES, 'Type. social is a video channel'),
    seasons: { type: 'string', label: 'Episodes per season', description: 'Episodes in each season, in order, such as "10, 8, 8". Chapters per volume or arc for reading. Names are allowed, as "Part 1: 12, OVA: 2". Write ? for a count that is not shown or not certain. Never guess a count' },
    total: { type: 'number', label: 'Total', description: 'Total episodes or chapters when there are no seasons. Leave out if not known. 0 only if still coming out' },
    uptoSeason: { type: 'number', label: 'Watched to season', description: 'Season or volume the person has reached. Leave out if none' },
    uptoEpisode: { type: 'number', label: 'Watched to episode', description: 'Last episode or chapter finished, inside that season if one is given. Leave out to mean the whole season' },
    status: pick(STATUS, 'Status. next-up means to watch after what is on now. completed ticks everything'),
    moods: { type: 'array', label: 'Moods', items: { type: 'string', enum: MOODS }, description: 'Moods, only if the person says them or they are plain from the title' },
    theme: { ...str('Colour name such as teal, violet or gold, only if asked'), hide: true },
    imdb: { ...num('IMDb rating out of 10, only if the person or photo gives it'), hide: true },
    mal: { ...num('MyAnimeList rating out of 10, only if given'), hide: true },
    mdl: { ...num('MyDramaList rating out of 10, only if given'), hide: true },
    releaseDate: { ...str('YYYY-MM-DD the title comes out, only if given'), hide: true },
    airsDay: { ...pick(WEEKDAYS, 'Weekday a new episode airs, for a weekly show'), hide: true },
    airsFrom: { ...str('YYYY-MM-DD of the first weekly date to put in the schedule'), hide: true },
    airsCount: { ...num('How many weekly episodes to schedule'), hide: true },
    firstEpisode: { ...num('Number of the first weekly episode'), hide: true },
    window: { ...pick(WINDOWS, 'Part of the day to watch weekly episodes'), hide: true },
    link: { ...str('Web address the person gave for watching or downloading'), hide: true },
    groupBy: { ...pick(['volume', 'arc'], 'For reading: how chapters are grouped'), hide: true },
    prologue: { ...bool('For reading: each part has a prologue'), hide: true },
    epilogue: { ...bool('For reading: each part has an epilogue'), hide: true },
    notes: { ...str('A note the person asked to keep with the title'), hide: true },
  };

  const addShows = (a) => {
    const lib = library(), rows = (Array.isArray(a.list) ? a.list : []).filter(Boolean);
    if (!rows.length) fail('Nothing to add was found');
    if (rows.length > 40) fail('Add at most 40 at a time');
    const lines = [], added = [], dates = {};
    for (const row of rows) {
      const { item: x, nextUp } = build(row), q = norm(x.title) || x.title.toLowerCase();
      const same = [...added, ...lib].find((y) => (norm(y.title) || String(y.title).toLowerCase()) === q);
      if (same) fail('"' + same.title + '" is already in Breaks' + (same.status === 'graveyard' ? ', under Dropped' : '') + '. Leave it out, or ask to change it.');

      // Progress
      if (x.type !== 'social') {
        let got = [];
        if (x.status === 'completed') got = units(x);
        else if (x.type === 'movie') got = row.uptoEpisode ? units(x) : [];
        else if (row.uptoSeason || row.uptoEpisode) got = upTo(x, Math.round(row.uptoSeason || 0), Math.round(row.uptoEpisode || 0));
        x.watchedEpisodes = got.map((u) => u.key);
        const all = x.totalEpisodes > 0 && x.watchedEpisodes.length >= x.totalEpisodes;
        if (all) x.status = 'completed';
        // The page moves a started upcoming title back to watching, so a place in the line is kept as on hold.
        else if (got.length && x.status === 'upcoming') x.status = nextUp ? 'on-hold' : 'watching';
      }
      if (!x.watchedEpisodes.length) delete x.lastActivityAt;
      lib.unshift(x);
      added.push(x);
      if (nextUp && x.status !== 'completed') queue(lib, x);

      // Schedule entries, as the add form makes them
      const airs = x.type !== 'social' && row.airsDay && row.airsFrom && row.airsCount > 0, first = Math.round(row.firstEpisode || 1);
      let weekly = [];
      if (airs) {
        let d = day(row.airsFrom);
        while (WEEKDAYS[new Date(d + 'T12:00').getDay()] !== row.airsDay) d = addDays(d, 1);
        weekly = Array.from({ length: Math.min(104, Math.round(row.airsCount)) }, (_, i) => ({ date: addDays(d, 7 * i), eps: short(x.type) + ' ' + (first + i) }));
      }
      if (x.releaseDate && !(airs && first > 1 && row.airsFrom === x.releaseDate)) (dates[x.releaseDate] ||= []).push({ id: x.id, title: x.title, type: x.type, eps: 'Releases' });
      for (const w of weekly) (dates[w.date] ||= []).push({ id: x.id, title: x.title, type: x.type, eps: w.eps, win: WINDOWS.includes(row.window) ? row.window : null });
      lines.push(describe(x, x.queuePos != null) + (weekly.length ? ', ' + row.airsDay + 's for ' + many(weekly.length, 'week') : ''));
      log('Added ' + x.title + ' to library');
    }
    renumber(lib);
    C.write(LIB, lib);
    if (Object.keys(dates).length) {
      const s = schedule();
      for (const [k, list] of Object.entries(dates)) s[k] = [...(s[k] || []), ...list];
      C.write(SCHED, s);
    }
    return lines.join('; ');
  };

  // ---------- Ticking off ----------

  const tick = (lib, row) => {
    const x = find(lib, row);
    if (x.status === 'graveyard') fail(x.title + ' is under Dropped. Bring it back first.');
    const more = Math.round(row.more || 0), season = Math.round(row.season || 0), episode = Math.round(row.episode || 0);
    if (row.unwatch) return untick(x, row, season, episode, more);
    const told = row.finished || more > 0 || season > 0 || episode > 0 || !!row.video;
    if (!told && x.type !== 'movie') fail('How far did you get in ' + x.title + '? Give an episode, or how many more.');
    let line;
    if (x.type === 'social') {
      const vids = x.socialVideos || [], open = vids.filter((v) => !v.watched);
      const got = row.video ? [video(x, row.video)].filter((v) => !v.watched) : row.finished ? open : more > 0 ? open.slice(0, more) : (row.only ? vids.slice(episode - 1, episode) : vids.slice(0, episode)).filter((v) => !v.watched);
      if (!got.length) fail(x.title + ' has no unwatched video to tick');
      got.forEach((v) => { v.watched = true; });
      line = x.title + ': ' + many(got.length, 'video') + ' watched';
      log('Watched ' + many(got.length, 'video') + ' of ' + x.title);
    } else {
      const have = seen(x), all = units(x);
      let want;
      if (row.finished || !told) want = all;
      else if (more > 0) want = left(x).slice(0, more);
      else want = row.only && episode ? upTo(x, season, episode).slice(-1) : upTo(x, season, episode);
      const got = want.filter((u) => !have.has(String(u.key)));
      if (more > 0 && !all.length) fail(x.title + ' has no ' + unit(x.type) + ' count yet');
      if (!got.length && !(row.finished && x.status !== 'completed')) fail(x.title + ' is already watched that far');
      x.watchedEpisodes = [...(x.watchedEpisodes || []), ...got.map((u) => u.key)];
      const c = counts(x), done = row.finished || (c.total > 0 && c.watched >= c.total);
      if (done) { x.status = 'completed'; delete x.queuePos; delete x.queuedFrom; }
      else if (x.status === 'upcoming') { x.status = 'watching'; delete x.queuePos; delete x.queuedFrom; }
      const last = got[got.length - 1];
      line = x.title + ': ' + (x.type === 'movie' ? 'watched' : (last ? 'up to ' + where(x, last) + ', ' : '') + c.watched + '/' + c.total) + (done && x.type !== 'movie' ? ', finished' : '');

      // The queue of episodes and past schedule entries let go of what is now watched.
      const keys = new Set(got.map((u) => String(u.key))), q = C.read(QUEUED, {});
      if (q[x.id]) {
        q[x.id] = q[x.id].filter((k) => !keys.has(String(k)));
        if (!q[x.id].length) delete q[x.id];
        C.write(QUEUED, q);
      }
      const labels = new Set(got.flatMap((u) => [short(x.type) + ' ' + u.n, short(x.type) + u.n, String(u.n)]));
      unschedule((e, k) => k < ymd() && e.id === x.id && labels.has(e.eps));
      if (got.length) log(got.length === 1 ? (isRead(x.type) ? 'Read ch ' : 'Watched ep ') + got[0].n + ' of ' + x.title : (isRead(x.type) ? 'Read ' : 'Watched ') + many(got.length, unit(x.type)) + ' of ' + x.title);
      if (done) log('Completed: ' + x.title);
    }
    x.lastActivityAt = new Date().toISOString();
    return line;
  };

  const video = (x, name) => {
    const all = x.socialVideos || [], q = norm(name), same = all.filter((v) => norm(v.title) === q), near = same.length ? same : all.filter((v) => norm(v.title).includes(q));
    return q && near.length === 1 ? near[0] : fail(near.length ? 'More than one video matches "' + text(name, 40) + '"' : x.title + ' has no video called "' + text(name, 40) + '"');
  };

  // Takes ticks away: one part, one season, the last few, everything after a point, or all of it.
  const untick = (x, row, season, episode, more) => {
    let line;
    if (x.type === 'social') {
      const vids = x.socialVideos || [], done = vids.filter((v) => v.watched);
      const off = row.video ? [video(x, row.video)] : row.finished ? done : more > 0 ? done.slice(-more) : episode ? [vids[episode - 1]].filter(Boolean) : [];
      if (!off.some((v) => v.watched)) fail(x.title + ' has nothing there to untick');
      const n = off.filter((v) => v.watched).length;
      off.forEach((v) => { v.watched = false; });
      line = x.title + ': ' + many(n, 'video') + ' unticked';
    } else {
      const all = units(x), have = seen(x);
      let off;
      if (row.finished) off = all;
      else if (more > 0) off = all.filter((u) => have.has(String(u.key))).slice(-more);
      else if (season && !episode) { const through = upTo(x, season, 0); off = through.filter((u) => u.s === (flat(x) ? undefined : season - 1)); }
      else if (episode) { const through = upTo(x, season, episode); off = row.only ? through.slice(-1) : all.slice(through.length); }
      else if (x.type === 'movie') off = all;
      else fail('Say which ' + unit(x.type) + 's of ' + x.title + ' to untick');
      const keys = new Set(off.map((u) => String(u.key))), kept = (x.watchedEpisodes || []).filter((k) => !keys.has(String(k)));
      const n = (x.watchedEpisodes || []).length - kept.length;
      if (!n) fail(x.title + ' has nothing there to untick');
      x.watchedEpisodes = kept;
      if (x.status === 'completed') x.status = 'watching';
      line = x.title + ': ' + many(n, unit(x.type)) + ' unticked, ' + kept.length + '/' + (x.totalEpisodes || 0);
    }
    x.lastActivityAt = new Date().toISOString();
    log('Unticked part of ' + x.title);
    return line;
  };

  // ---------- Seasons, ratings and videos ----------

  const sectionIndex = (x, name) => {
    const list = sections(x), q = norm(name), at = list.findIndex((s) => norm(s.name) === q);
    if (at >= 0) return at;
    const n = +(String(name).match(/\d+/) || [])[0];
    return n >= 1 && n <= list.length ? n - 1 : fail(x.title + ' has no season or volume called "' + text(name, 40) + '"');
  };

  // Moves progress keys when parts change place. `move` gives the new key, or nothing to drop it.
  const rekey = (x, move) => {
    x.watchedEpisodes = [...new Set((x.watchedEpisodes || []).map((k) => { const m = String(k).match(/^s(\d+)_(.+)$/); return m ? move(+m[1], +m[2]) : k; }).filter((k) => k !== undefined))];
    forget(QUEUED, x.id);
  };

  // Rebuilds the seasons as the page's season manager does, with one running episode number.
  const rebuild = (x, wanted) => {
    const have = seen(x), watched = [];
    let n = 1;
    x.seasons = wanted.map((w, i) => {
      const old = x.seasons[w.from], episodes = Array.from({ length: w.count }, (_, j) => {
        const was = old.episodes[j];
        if (was && have.has('s' + w.from + '_' + was.number)) watched.push('s' + i + '_' + n);
        return { ...was, number: n++, title: was?.title || '' };
      });
      return { ...old, id: 's' + (i + 1), episodes };
    });
    x.watchedEpisodes = watched;
    x.totalEpisodes = n - 1;
    forget(QUEUED, x.id);
  };

  const arcTotal = (x) => x.arcs.reduce((n, a) => n + arcNums(a).length, 0);
  const removeSection = (x, at) => {
    if (x.arcs?.length) {
      x.arcs.splice(at, 1);
      rekey(x, (s, n) => s === at ? undefined : 's' + (s > at ? s - 1 : s) + '_' + n);
      x.totalEpisodes = arcTotal(x);
    } else rebuild(x, x.seasons.map((s, i) => ({ from: i, count: s.episodes.length })).filter((w) => w.from !== at));
  };
  const resizeSection = (x, at, count) => {
    if (!x.arcs?.length) return rebuild(x, x.seasons.map((s, i) => ({ from: i, count: i === at ? count : s.episodes.length })));
    if (!count) fail('A part of a book needs at least one chapter');
    const local = x.type === 'lightnovel', a = x.arcs[at], start = a.chapterStart || (local ? 0 : 1);
    const delta = count - (Math.floor(a.chapterEnd) - start + 1), end = start + count - 1;
    a.chapterEnd = end;
    // Later arcs keep one running chapter count, so they move along.
    if (!local) for (const b of x.arcs.slice(at + 1)) {
      b.chapterStart += delta; b.chapterEnd += delta;
      for (const c of b.chapters || []) if (c.number !== EPILOGUE && c.number) c.number += delta;
    }
    rekey(x, (s, n) => !n || n === EPILOGUE ? 's' + s + '_' + n : s === at ? (n > end ? undefined : 's' + s + '_' + n) : !local && s > at ? 's' + s + '_' + (n + delta) : 's' + s + '_' + n);
    x.totalEpisodes = arcTotal(x);
  };

  // A rating for one episode or chapter is kept on its own record.
  const rateOne = (x, at, episode, value) => {
    const se = sections(x)[at] || (sections(x).length === 1 && sections(x)[0]) || fail(sections(x).length ? 'Which season of ' + x.title + '?' : x.title + ' has no episode list to hold a rating');
    const i = sections(x).findIndex((s) => s.name === se.name);
    const unitAt = x.arcs?.length ? se.units.find((u) => u.n === episode) : se.units[episode - 1];
    if (!unitAt) fail(se.name + ' of ' + x.title + ' has no ' + unit(x.type) + ' ' + episode);
    let row;
    if (x.arcs?.length) {
      const arc = x.arcs[i];
      arc.chapters ||= [];
      row = arc.chapters.find((c) => c.number === unitAt.n);
      if (!row) arc.chapters.push(row = { number: unitAt.n, title: '' });
    } else row = x.seasons[i].episodes.find((e) => e.number === unitAt.n);
    row.rating = value;
  };

  const linkOf = (v) => { const l = text(v, 500); return !l || l === 'none' ? '' : /^https?:\/\//i.test(l) ? l : 'https://' + l; };

  // ---------- Changing ----------

  const change = (a) => {
    const lib = library(), x = find(lib, { id: a.id, show: a.show }), done = [], old = x.title;
    const name = text(a.title);
    if (name && name !== x.title) {
      if (lib.some((y) => y !== x && norm(y.title) === norm(name))) fail('"' + name + '" is already in Breaks');
      x.title = name; done.push('renamed to ' + name);
      const s = schedule();
      let moved = false;
      for (const list of Object.values(s)) for (const e of list) if (e.id === x.id) { e.title = name + (String(e.title).startsWith(old + ' · ') ? e.title.slice(old.length) : ''); moved = true; }
      if (moved) C.write(SCHED, s);
    }
    if (a.moods) { x.moodTags = moodList(a.moods); done.push(x.moodTags.length ? x.moodTags.join(' and ') : 'no moods'); }
    if (a.notes !== undefined) { x.notes = text(a.notes, 2000); done.push('note saved'); }
    if (a.link !== undefined) { const l = linkOf(a.link); if (l) x.downloadUrl = l; else delete x.downloadUrl; done.push(l ? 'link saved' : 'link removed'); }
    if (a.theme !== undefined) {
      const look = theme(a.theme === 'none' ? '' : a.theme);
      x.theme = x.themeClass = look.themeClass; x.themeStyles = look.themeStyles; done.push(look.themeClass ? 'colour ' + a.theme : 'no colour');
    }
    for (const [k, field, name] of [['imdb', 'ratingIMDb', 'IMDb'], ['mal', 'ratingMAL', 'MAL'], ['mdl', 'ratingMDL', 'MDL']]) {
      if (a[k] === undefined) continue;
      if (rating(a[k])) { x[field] = rating(a[k]); x[field + 'Manual'] = true; done.push(name + ' ' + rating(a[k])); }
      else { delete x[field]; delete x[field + 'Manual']; done.push('no ' + name + ' rating'); }
    }

    // An existing season or volume: rename, resize, rate or remove
    const part = text(a.season, 60), at = part ? sectionIndex(x, part) : -1;
    if (a.rating !== undefined) {
      const value = rating(a.rating);
      if (a.episode > 0) { rateOne(x, at, Math.round(a.episode), value); done.push(unit(x.type) + ' ' + Math.round(a.episode) + ' rated ' + value); }
      else { x.rating = value; done.push(value ? 'rated ' + value : 'no rating'); }
    }
    if (a.removeSeason) {
      if (at < 0) fail('Which season or volume of ' + x.title + ' should go?');
      const gone = sections(x)[at].name;
      removeSection(x, at); done.push('delete ' + gone + ' and its progress');
    } else if (at >= 0) {
      const name2 = text(a.renameSeason, 60), target = x.arcs?.length ? x.arcs[at] : x.seasons[at];
      if (name2) { done.push(target.name + ' renamed to ' + name2); target.name = name2; }
      if (a.episodes !== undefined && !a.addSeason) {
        const n = Math.min(3000, Math.max(0, Math.round(a.episodes))), label = target.name;
        resizeSection(x, at, n); done.push(label + ' has ' + many(n, unit(x.type)));
        if (x.status === 'completed' && x.totalEpisodes > x.watchedEpisodes.length) x.status = 'watching';
      }
    }

    // Saved videos of a channel
    const add = (a.addVideos || []).map((v) => text(v)).filter(Boolean), drop = (a.removeVideos || []).filter(Boolean);
    if ((add.length || drop.length) && x.type !== 'social') fail(x.title + ' is not a channel, so it has no videos');
    for (const name3 of drop) { const v = video(x, name3); x.socialVideos = x.socialVideos.filter((y) => y !== v); done.push('video removed: ' + v.title); }
    if (add.length) {
      (x.socialVideos ||= []).push(...add.map((title) => ({ id: uid('v-'), title, watched: false, addedDate: ymd() })));
      done.push(many(add.length, 'video') + ' added');
    }
    const date = day(a.releaseDate), count = a.episodes === undefined || at >= 0 ? null : Math.min(3000, Math.max(0, Math.round(a.episodes)));
    const season = text(a.addSeason, 60);
    if (season) {
      if (x.type === 'social' || x.type === 'movie') fail(x.title + ' has no seasons');
      const future = !!date && date > ymd();
      if (count === null && !future) fail('How many ' + unit(x.type) + 's are in ' + season + '? Fill in Episodes, or put 0 if it is still coming out.');
      const n = count || 0;
      if (x.arcs?.length || (isRead(x.type) && !x.seasons?.length)) {
        x.arcs ||= [];
        const local = x.type === 'lightnovel', end = local ? 0 : x.arcs.length ? Math.max(...x.arcs.map((s) => Math.floor(s.chapterEnd))) : x.totalEpisodes || 0;
        if (x.arcs.some((s) => norm(s.name) === norm(season))) fail(x.title + ' already has ' + season);
        if (!n) fail('A new part of a book needs its chapter count');
        if (!x.arcs.length && x.totalEpisodes) fail(x.title + ' has no parts yet. Open it and add its first part there.');
        x.arcs.push({ id: uid('arc-'), name: season, chapterStart: end + 1, chapterEnd: end + n, chapters: [] });
        x.totalEpisodes = (x.totalEpisodes || 0) + n;
      } else {
        x.seasons ||= [];
        // A season-less title first gets its old episodes as season 1, so its progress stays.
        if (!x.seasons.length && x.totalEpisodes) {
          x.seasons = [{ id: 's1', name: 'Season 1', episodes: Array.from({ length: x.totalEpisodes }, (_, i) => ({ number: i + 1, title: '' })) }];
          x.watchedEpisodes = (x.watchedEpisodes || []).map((k) => /^\d+$/.test(k) ? 's0_' + k : k);
          forget(QUEUED, x.id);
        }
        const same = x.seasons.find((s) => norm(s.name) === norm(season));
        if (same?.episodes.length) fail(x.title + ' already has ' + season);
        const episodes = Array.from({ length: n }, (_, i) => ({ number: i + 1, title: '' }));
        if (same) same.episodes = episodes;
        else x.seasons.push({ id: 's' + (x.seasons.length + 1), name: season, episodes, ...(future && { upcoming: true }) });
        x.totalEpisodes = (x.totalEpisodes || 0) + n;
      }
      if (future) x.status = 'upcoming'; else if (x.status === 'completed' && n) x.status = 'watching';
      done.push(season + ' with ' + (n ? many(n, unit(x.type)) : 'no count yet'));
    } else if (count !== null) {
      if (!flat(x) || x.type === 'social' || x.type === 'movie') fail('Name the season those ' + unit(x.type) + 's belong to');
      if (count && count < (x.watchedEpisodes || []).length) fail('You have already watched ' + x.watchedEpisodes.length + ' of ' + x.title);
      x.totalEpisodes = count; done.push(many(count, unit(x.type)));
      if (x.status === 'completed' && count > x.watchedEpisodes.length) x.status = 'watching';
    }
    if (date) {
      x.releaseDate = date; done.push('out ' + nice(date));
      const s = schedule();
      put(s[date] ||= [], { id: x.id, title: x.title + (season ? ' · ' + season : ''), type: x.type, eps: 'Releases' }, (e) => e.id === x.id);
      C.write(SCHED, s);
    }
    if (a.status) {
      if (a.status === 'next-up') { queue(lib, x); done.push('next up'); }
      else {
        if (x.type === 'social' && !['watching', 'on-hold', 'dropped'].includes(a.status)) fail('A channel is watching or on hold');
        const to = a.status === 'dropped' ? 'graveyard' : a.status;
        x.status = to; delete x.queuePos; delete x.queuedFrom;
        x.graveyardDate = to === 'graveyard' ? ymd() : null;
        if (to === 'graveyard') unschedule((e) => e.id === x.id);
        if (to === 'completed' && x.type !== 'social') { const have = seen(x); x.watchedEpisodes = [...(x.watchedEpisodes || []), ...units(x).filter((u) => !have.has(String(u.key))).map((u) => u.key)]; }
        done.push(a.status === 'dropped' ? 'moved to Dropped' : a.status === 'on-hold' ? 'on hold' : to);
      }
    }
    if (a.nextUp === true && a.status !== 'next-up') { queue(lib, x); done.push('next up'); }
    if (a.nextUp === false && x.queuePos != null) { unqueue(x); done.push('out of Next Up'); }
    if (a.position > 0 && a.nextUp !== false) {
      queue(lib, x);
      const line = queued(lib).filter((y) => y !== x);
      line.splice(Math.min(line.length, Math.round(a.position) - 1), 0, x);
      line.forEach((y, i) => { y.queuePos = i + 1; });
      done.push('number ' + x.queuePos + ' in Next Up');
    }
    if (a.queue !== undefined) {
      const next = left(x).slice(0, Math.min(5, Math.max(0, Math.round(a.queue)))), q = C.read(QUEUED, {});
      if (a.queue > 0 && !next.length) fail(x.title + ' has nothing left to queue');
      if (next.length) q[x.id] = next.map((u) => u.key); else delete q[x.id];
      C.write(QUEUED, q);
      done.push(next.length ? many(next.length, unit(x.type)) + ' queued' : 'queue cleared');
    }
    if (!done.length) fail('Say what to change about ' + x.title);
    renumber(lib);
    C.write(LIB, lib);
    log('Changed ' + x.title);
    return old + ': ' + done.join(', ');
  };

  // ---------- Planning ----------

  const planWatching = (a) => {
    const lib = library(), s = schedule(), rows = (a.list || []).filter(Boolean), used = new Map(), lines = [], cleared = new Set();
    if (!rows.length) fail('Nothing to plan was found');
    // Removals go first, so a day can be moved in one request.
    for (const row of rows.filter((r) => r.remove || r.missed)) {
      const x = row.show || row.id ? find(lib, row) : null, on = day(row.date);
      if (!x && !on && !row.missed) fail('Say which title or day to clear');
      let gone = 0;
      for (const k of Object.keys(s)) {
        if (row.missed ? k >= ymd() : on && k !== on) continue;
        const kept = s[k].filter((e) => x && e.id !== x.id);
        gone += s[k].length - kept.length;
        if (kept.length) s[k] = kept; else delete s[k];
      }
      if (!gone) fail('Nothing is planned there');
      lines.push((x ? x.title + ': ' : '') + many(gone, 'planned entry').replace('entrys', 'entries') + ' removed' + (on ? ' from ' + nice(on) : row.missed ? ' from past days' : ''));
    }
    for (const row of rows.filter((r) => !r.remove && !r.missed)) {
      const x = find(lib, row);
      if (x.status === 'graveyard') fail(x.title + ' is under Dropped. Bring it back first.');
      const first = day(row.date) || fail('Which day for ' + x.title + '?');
      if (first < ymd()) fail('That day has already passed');
      const weeks = Math.min(52, Math.max(1, Math.round(row.weeks || 1))), per = x.type === 'movie' || x.type === 'social' ? 1 : Math.min(12, Math.max(1, Math.round(row.episodes || 1)));
      for (let w = 0; w < weeks; w++) {
        const date = addDays(first, 7 * w), from = used.get(x.id) || 0;
        let labels;
        if (x.type === 'movie' || x.type === 'social') labels = [null];
        else if (row.firstEpisode > 0) labels = Array.from({ length: per }, (_, i) => short(x.type) + ' ' + (Math.round(row.firstEpisode) + from + i));
        else if (units(x).length) labels = left(x).slice(from, from + per).map((u) => short(x.type) + ' ' + u.n);
        else labels = Array.from({ length: per }, (_, i) => short(x.type) + ' ' + ((x.watchedEpisodes || []).length + from + 1 + i));
        if (!labels.length) fail(x.title + ' has nothing left to plan');
        used.set(x.id, from + labels.length);
        // A new plan for a day replaces the old one for that title.
        if (!cleared.has(date + x.id)) { s[date] = (s[date] || []).filter((e) => e.id !== x.id || e.eps === 'Releases'); cleared.add(date + x.id); }
        for (const eps of labels) s[date].push({ id: x.id, title: x.title, type: x.type, eps, win: WINDOWS.includes(row.window) ? row.window : null });
        if (weeks > 1 && w) continue;
        const span = labels[0] === null ? '' : ', ' + (labels.length > 1 ? labels[0] + ' to ' + labels[labels.length - 1].split(' ')[1] : labels[0]);
        lines.push(x.title + ': ' + nice(date) + (row.window ? ' ' + row.window : '') + span + ', about ' + (labels.length * (AVG()[x.type] || 24)) + ' min' + (weeks > 1 ? ', for ' + weeks + ' weeks' : ''));
      }
    }
    C.write(SCHED, s);
    log('Planned ' + lines.map((l) => l.split(':')[0]).filter((t, i, all) => all.indexOf(t) === i).join(', '));
    return lines.join('; ');
  };

  // ---------- Numbers ----------

  // Minutes of break open now and not yet used, counted the way the study gate counts them.
  const breakLeft = () => {
    const Z = window.ZenRules;
    if (!Z) return null;
    const g = Z.gate(), adj = Z.adjustments(), saved = C.read('phub_lock_v1', {}), lock = saved.date === ymd() ? saved : {};
    const room = (cap, used) => Math.max(0, cap - (used || 0));
    let n = room(Math.max(0, g.free + adj.freeDelta), lock.freeHourMinsUsed);
    if (lock.bonusUnlockGranted) n += room(g.bonusBrk, lock.bonusMinsUsed);
    if (lock.goalUnlockGranted) n += room(g.brk, lock.goalMinsUsed);
    (lock.procMinUsed || []).forEach((used, i) => {
      if (i === 0 && ['pending', 'defer'].includes(lock.s1Choice)) return;
      n += room(Math.max(0, g.brk + (i === 0 ? adj.nextDelta : 0)), used);
    });
    return Math.round(n);
  };
  const budgetLeft = () => {
    const b = C.read('phub_budget', null);
    return b?.dailyHours ? Math.max(0, Math.round(b.dailyHours * 60 - (b.resetDate === ymd() ? b.usedMinutes || 0 : 0))) : null;
  };
  const daysSince = (x) => { const t = Date.parse(x.lastActivityAt); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / DAY)) : null; };

  const open = (x) => x.type !== 'social' && (['watching', 'on-hold'].includes(x.status) || (x.status === 'upcoming' && x.releaseDate && x.releaseDate <= ymd()));
  const whatFits = (a) => {
    const minutes = Math.round(a.minutes), mood = text(a.mood, 30).toLowerCase(), avg = AVG();
    if (!(minutes > 0)) fail('Say how many minutes you have');
    const fits = library().filter(open).filter((x) => !mood || (x.moodTags || []).includes(mood)).map((x) => {
      const each = avg[x.type] || 24, rest = left(x), known = units(x).length > 0;
      const n = Math.min(Math.floor(minutes / each), known ? rest.length : 99);
      return n > 0 && { id: x.id, title: x.title, status: x.status, next: known ? where(x, rest[0]) : undefined, count: n, minutes: n * each, minutesEach: each, leftToWatch: known ? rest.length : undefined, moods: x.moodTags, daysSinceWatched: daysSince(x) };
    }).filter(Boolean).sort((p, q) => (p.status === 'watching' ? 0 : 1) - (q.status === 'watching' ? 0 : 1) || (p.daysSinceWatched ?? 999) - (q.daysSinceWatched ?? 999));
    return JSON.stringify({ minutes, mood: mood || undefined, fits: fits.slice(0, 8), breakMinutesOpenNow: breakLeft() ?? 'not known here', dailyWatchMinutesLeft: budgetLeft() ?? 'not set' });
  };

  // ---------- Actions ----------

  delete C.tools.add_show;
  delete C.tools.watch_next;
  C.add({
    add_shows: {
      about: 'Add shows, films, books or channels to Breaks, one or many. Use it for a photo of a watchlist too. Ratings and links only when given. Never guess episode counts.',
      need: ['list'], args: { list: { type: 'array', items: { type: 'object', properties: ITEM, required: ['title', 'type'] }, description: 'One entry per title' } },
      run: addShows,
    },
    watched: {
      about: 'Tick or untick what was watched or read, for one title or many. Give a season and episode reached, or how many more, or finished.',
      need: ['list'], args: {
        list: { type: 'array', description: 'One entry per title', items: { type: 'object', properties: {
          id: { ...str('Library id'), hide: true }, show: str('Title, as in the library'), season: num('Season or volume reached'), episode: num('Episode or chapter reached, inside that season if one is given'), more: num('How many more, from the next unwatched one'), finished: bool('True when the whole title is done'),
          only: { ...bool('True to tick or untick just that one episode'), hide: true }, unwatch: { ...bool('True to take ticks away: after this point, or that season, or the last `more`, or all when finished'), hide: true }, video: { ...str('Title of one saved video of a channel'), hide: true },
        }, required: ['show'] } },
      },
      run(a) {
        const lib = library(), lines = (a.list || []).filter(Boolean).map((row) => tick(lib, row));
        if (!lines.length) fail('Nothing to tick was found');
        renumber(lib);
        C.write(LIB, lib);
        return lines.join('; ');
      },
    },
    change_show: {
      about: 'Change one title in Breaks: status (dropped drops it, on-hold restores it), Next Up and its order, ratings, moods, notes, link, seasons or volumes (add, rename, resize, remove) and saved videos. Send only what changes.', need: ['id'],
      args: {
        id: str('Library id'), show: { ...str('Title, as in the library'), hide: true }, status: pick([...STATUS, 'dropped'], 'New status'), nextUp: bool('True to put it in Next Up, false to take it out'), position: num('Place in Next Up, 1 is first'),
        season: str('Existing season or volume to rename, resize, rate or remove'), renameSeason: str('New name for that season'), removeSeason: bool('True to delete that season and its progress'), addSeason: str('Name of a new season or volume'), episodes: num('Episode or chapter count of that season, the new one, or a title with no seasons'), releaseDate: str('YYYY-MM-DD it comes out'),
        rating: num('The person\'s own rating out of 10, 0 clears it'), episode: num('With rating: rate just this episode or chapter'), imdb: num('IMDb rating, 0 clears it'), mal: num('MyAnimeList rating, 0 clears it'), mdl: num('MyDramaList rating, 0 clears it'),
        moods: { type: 'array', items: { type: 'string', enum: MOODS }, description: 'All its moods after the change' }, title: { ...str('New title'), label: 'New title' }, notes: str('Note, replaces the old one'), link: str('Web address, or none'), theme: str('Colour name or code, or none'),
        queue: { ...num('Queue this many next episodes inside the title, 0 clears'), label: 'Queue episodes' }, addVideos: { type: 'array', items: { type: 'string' }, description: 'Video titles to save on a channel' }, removeVideos: { type: 'array', items: { type: 'string' }, description: 'Video titles to remove from a channel' },
      },
      ask: (a) => {
        if (!a.removeSeason || !a.season) return '';
        const x = find(library(), { id: a.id, show: a.show });
        return 'Remove ' + sections(x)[sectionIndex(x, a.season)].name + ' of "' + x.title + '" and its progress?';
      },
      run: change,
    },
    remove_show: {
      about: 'Delete a title from Breaks for good. To only drop it, use change_show.', need: ['id'], args: { id: str('Library id'), show: { ...str('Title, as in the library'), hide: true } },
      ask: (a) => 'Delete "' + find(library(), a).title + '", its progress and its schedule?',
      run(a) {
        const lib = library(), x = find(lib, a), kept = lib.filter((i) => i !== x);
        renumber(kept);
        C.write(LIB, kept);
        unschedule((e) => e.id === x.id);
        forget(QUEUED, x.id);
        forget(SESSION, x.id);
        log('Deleted ' + x.title + ' from library');
        return 'Delete "' + x.title + '", its progress and its schedule';
      },
    },
    plan_watching: {
      about: 'Put watching into the Breaks schedule, or take it out: one day or many, weekly, and clearing missed days. For a plan inside the break time, use what_fits first.', need: ['list'],
      args: {
        list: { type: 'array', description: 'One entry per title per day', items: { type: 'object', properties: {
          id: { ...str('Library id'), hide: true }, show: str('Title, as in the library'), date: { type: 'string', description: 'YYYY-MM-DD' }, episodes: num('How many that day'), window: pick(WINDOWS, 'Part of the day'),
          remove: bool('True to take planned entries out: for this title, this day, or both'), missed: { ...bool('True to clear entries on past days'), hide: true },
          weeks: { ...num('Repeat every week this many times'), hide: true }, firstEpisode: { ...num('Start from this episode number, else the next unwatched'), hide: true },
        } } },
      },
      run: planWatching,
    },
    what_fits: {
      about: 'Look up what can be watched or read in some minutes, and how much break time is open. Changes nothing.', answer: true, need: ['minutes'],
      args: { minutes: num('Minutes free'), mood: pick(MOODS, 'Mood, only if asked') },
      run: whatFits,
    },
  });

  // ---------- What the AI sees ----------

  C.addView('breaks', () => {
    const rows = library().filter((x) => x.status !== 'graveyard').sort((a, b) => String(b.lastActivityAt || b.addedDate || '').localeCompare(String(a.lastActivityAt || a.addedDate || '')));
    return {
      ...(rows.length > 80 && { libraryTotal: rows.length, libraryNote: 'Only 80 are listed here.' }),
      library: rows.slice(0, 80).map((x) => {
        const c = counts(x), have = seen(x), next = x.type !== 'social' && left(x)[0];
        return {
          id: x.id, title: x.title, type: x.type, status: x.status, nextUp: x.queuePos ?? undefined, watched: c.watched, total: c.total || undefined, next: next ? where(x, next) : undefined,
          seasons: sections(x).length ? sections(x).map((s) => s.name + ' ' + s.units.filter((u) => have.has(u.key)).length + '/' + (s.units.length || '?')) : undefined,
          moods: x.moodTags?.length ? x.moodTags : undefined, rating: x.rating || undefined, videos: x.type === 'social' ? (x.socialVideos || []).slice(-15).map((v) => v.title + (v.watched ? ' (watched)' : '')) : undefined, daysSinceWatched: c.watched ? daysSince(x) : undefined, out: x.releaseDate > ymd() ? x.releaseDate : undefined,
        };
      }),
      dropped: library().filter((x) => x.status === 'graveyard').slice(0, 40).map((x) => ({ id: x.id, title: x.title })),
      planned: Object.entries(schedule()).sort().filter(([k]) => k >= addDays(ymd(), -7)).slice(0, 30).map(([date, list]) => ({ date, watch: list.map((e) => e.title + (e.eps ? ' ' + e.eps : '')) })),
      breakMinutesOpenNow: breakLeft() ?? undefined,
      minutesEach: AVG(),
    };
  });

  // ---------- Notices ----------

  C.spot(() => {
    const out = [], lib = C.read(LIB, []);
    for (const x of Array.isArray(lib) ? lib : []) {
      if (x.status !== 'watching' || x.type === 'social') continue;
      const c = counts(x), gone = daysSince(x), name = String(x.title).split(/\s+/).slice(0, 3).join(' ');
      if (!c.watched || gone === null) continue;
      const have = seen(x), list = sections(x);
      const done = list.findIndex((s, i) => s.units.length && s.units.every((u) => have.has(u.key)) && list[i + 1]?.units.length && !list[i + 1].units.some((u) => have.has(u.key)));
      if (done >= 0 && gone < 14) out.push({ id: 'breaks-next-' + x.id + '-' + done, app: 'breaks', text: name + ': ' + list[done + 1].name + ' is next', ask: 'I finished ' + list[done].name + ' of ' + x.title + '. When should I watch ' + list[done + 1].name + '?', weight: 3 });
      else if (gone >= 21 && (!c.total || c.watched < c.total)) out.push({ id: 'breaks-stale-' + x.id, app: 'breaks', text: name + ' untouched for ' + Math.floor(gone / 7) + ' weeks', ask: 'I have not opened ' + x.title + ' in ' + Math.floor(gone / 7) + ' weeks. Put it on hold.', weight: 2 + Math.min(gone, 200) / 1000 });
    }
    return out;
  });

  // ---------- The bar in the library ----------

  const TOOLS = ['add_shows', 'watched', 'change_show', 'remove_show', 'plan_watching', 'what_fits'];
  // The page redraws the library often, so one bar is kept and put back under the search row.
  const mount = () => {
    const main = document.getElementById('app-main');
    if (!main) return;
    let bar = null;
    const place = () => {
      const row = main.querySelector('.lib-input-row');
      if (!row || (bar && row.nextElementSibling === bar)) return;
      if (!bar) {
        bar = window.RavelAgent.bar({ label: 'Tell Ravel about your shows', placeholder: 'Add, tick or ask', tips: ['What fits in 25 minutes?', 'Plan my weekend'], views: ['breaks'], tools: TOOLS, app: 'breaks' });
        bar.style.marginTop = '10px';
      }
      row.after(bar);
      // The quick add box waits behind a button, so two add boxes never sit together.
      const old = row.querySelector('.lib-quickadd-wrap');
      if (!old) return;
      const more = document.createElement('button');
      more.type = 'button'; more.className = 'btn-ghost'; more.id = 'lib-quickadd-toggle'; more.textContent = '⚡ Quick add';
      more.style.cssText = 'font-size:var(--text-xs);white-space:nowrap;min-height:44px;flex:none';
      const show = (on) => { old.style.display = on ? '' : 'none'; more.setAttribute('aria-expanded', String(on)); };
      more.onclick = () => { const on = old.style.display === 'none'; show(on); if (on) old.querySelector('input').focus(); };
      show(false);
      row.append(more);
    };
    new MutationObserver(place).observe(main, { childList: true, subtree: true });
    place();
  };
  window.RavelAgent?.ready.then(mount);
})();
