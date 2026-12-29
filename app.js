{
  const $ = id => document.getElementById(id);
  // Builds an element. Text always goes in as text, never as markup.
  const h = (tag, props, ...kids) => { const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); for (const [k, v] of Object.entries(props || {})) if (k.startsWith('on')) e[k] = v; else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v); e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
  const out = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener' }, text);
  const n = x => x.toLocaleString('en');
  const plural = (x, w) => `${n(x)} ${w}${x === 1 ? '' : 's'}`;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

  // ---- state
  const st = { q: '', terms: [], more: [], near: false, filter: 'all', books: [], sort: 'best', ask: false };
  let hits = new Map(), links = null, run = 0, ask = null, ntFrom = 0;
  const ready = (async () => {
    await Search.init(async f => { const r = await fetch(f.replace(/^(?=[tw]\/)/, 'book-d5f1bc36b4/')); if (!r.ok) throw new Error('Could not load ' + f); return r.json(); });
    const M = Search.M; ntFrom = M.books.indexOf('Gospels');
    $('mb').disabled = false; if (picked >= 0) choose(picked);
  })();
  ready.catch(() => { $('start').prepend(h('p.note', null, 'The book did not load. Check your connection and open the app again.')); });
  const askReady = (async () => { try { ask = await window.claude?.use('sample') || null; } catch { ask = null; } if (st.terms.length) { words(); } document.querySelectorAll('[data-ai]').forEach(e => e.hidden = !ask); })();

  const wide = matchMedia('(min-width:1000px),(min-width:680px) and (any-pointer:fine)');   // the PC layout, the same line stands in index.html

  // ---- the back button of the phone or the browser. Every layer that is open (results, list, reader) has its own step in the history, so Back closes one layer and only on the home screen leaves the app
  let steps = 0, waiting = 0, queued = false, tip = null;   // tip: closes the small thing that is open in the reader, the text size or the choice of what to share
  const layers = () => (menu === 'mc' ? 2 : menu ? 1 : 0) + stack.length + (tip ? 1 : 0) + (document.body.classList.contains('res') ? 1 + (!wide.matches && !$('bp').hidden) : 0);
  function sync() {   // later in the same moment, so that closing one thing and opening another counts as one change
    if (queued) return; queued = true; queueMicrotask(() => {
      queued = false; if (waiting) return; const n = layers();
      try { if (n < steps) { waiting = setTimeout(() => { waiting = 0; steps = history.state?.d || 0; }, 1500); history.go(n - steps); } else while (steps < n) { history.pushState({ d: steps + 1 }, ''); steps++; } } catch { clearTimeout(waiting); waiting = 0; }
    });
  }
  addEventListener('popstate', e => {
    const own = waiting; clearTimeout(waiting); waiting = 0; steps = e.state?.d || 0;
    if (!own) for (let i = layers(); i > steps; i--) { if (tip) tip(); else if (stack.length) goUp(); else if (menu === 'mc') openMenu('mb'); else if (menu) close(); else if (!wide.matches && !$('bp').hidden) shutBooks(); else $('home').click(); }
    sync();
  });

  // ---- start page
  // ---- "Open a book": the list of books, then its chapters, with a search bar on top
  const OLD = { '1 Samuel': '1 Kings in the Latin Bible', '2 Samuel': '2 Kings in the Latin Bible', '1 Kings': '3 Kings in the Latin Bible', '2 Kings': '4 Kings in the Latin Bible', '1 Chronicles': '1 Paralipomenon', '2 Chronicles': '2 Paralipomenon', Ezra: '1 Esdras', Nehemiah: '2 Esdras', Tobit: 'Tobias', 'Song of Songs': 'Canticle of Canticles', Sirach: 'Ecclesiasticus', Hosea: 'Osee', Obadiah: 'Abdias', Micah: 'Micheas', Zephaniah: 'Sophonias', Haggai: 'Aggeus', Revelation: 'Apocalypse' };
  let picked = -1, menu = '', here = null;   // here: the chapter that was opened last, marked in the grid
  const items = () => {
    if (menu === 'mb') return Search.M.books.map((b, i) => ({ text: b, more: OLD[b], group: i < 1 ? '' : i < ntFrom ? 'Old Testament' : 'New Testament', on: i === picked, go: () => { choose(i); close(); openMenu('mc'); } }));
    const ps = Search.P.filter(p => p.book === picked), name = Search.M.books[picked], num = ps.filter(p => p.ch), rest = ps.filter(p => !p.ch), go = p => () => openPage(p);   // the numbers stay open under the chapter
    return [...num.map(p => ({ text: p.ch + '', name: 'Chapter ' + p.ch, group: '', on: p === here, go: go(p) })), ...rest.map(p => ({ text: p.title.replace(name + ': ', ''), group: num.length ? 'Introductions and more' : '', on: p === here, go: go(p) }))];
  };
  function choose(i) { picked = i; }
  function close() { sync(); menu = ''; $('drop').hidden = true; $('mb').setAttribute('aria-expanded', false); }
  function openMenu(id, under) {   // under: it lies under a chapter that is open, for the way back
    if (menu === id && !under) return close(); close(); menu = id; $('drop').dataset.m = id; sync(); $('mb').setAttribute('aria-expanded', true); $('drop').hidden = false; const b = id === 'mb';
    $('ds').value = ''; $('ds').hidden = !b; $('dl').setAttribute('aria-label', b ? 'Books' : 'Chapters'); fill();
    const on = $('dl').querySelector('[aria-selected=true]'); $('dl').scrollTop = on ? on.offsetTop - $('dl').offsetTop - 60 : 0;
    $('dt').textContent = b ? 'Choose a book' : Search.M.books[picked]; if (under) return; if (!wide.matches) $('db').focus({ preventScroll: true }); else { $('drop').scrollIntoView({ block: 'nearest' }); if (matchMedia('(pointer:fine)').matches) (b ? $('ds') : $('dl').querySelector('button'))?.focus({ preventScroll: true }); }   // on a phone the keyboard stays down until the bar is tapped
  }
  function fill() {
    const f = x => x.toLowerCase().replace(/\b(iii|ii|iv|i)\b/g, m => ({ i: 1, ii: 2, iii: 3, iv: 4 })[m]).replace(/[^a-z0-9]+/g, ' ').trim(), q = f($('ds').value); let group = '', grid;
    const hit = it => !q || f(it.text + ' ' + (it.more || '')).split(' ').some((w, i, a) => a.slice(i).join(' ').startsWith(q));
    const l = items().filter(hit); $('dl').replaceChildren(...l.flatMap(it => { const g = it.group && it.group !== group ? h('p.lab', { role: 'presentation' }, it.group) : null; group = it.group; const b = h('button', { role: 'option', 'aria-selected': !!it.on + '', onclick: it.go }, it.text, it.more && h('small', null, it.more)); if (!it.name) return [g, b].filter(Boolean); b.setAttribute('aria-label', it.name); if (grid) return grid.append(b), []; grid = h('div.nums', { role: 'presentation' }, b); return [g, grid].filter(Boolean); }));
    if (!l.length) $('dl').append(h('p.msg', null, ['job', 'psalm', 'psalms', 'ps'].includes(q) ? 'Lapide wrote no commentary on Job or the Psalms.' : 'Nothing here has that name.')); $('dl').scrollTop = 0;
  }
  $('mb').onclick = () => menu ? close() : openMenu('mb'); $('db').onclick = () => menu === 'mc' ? openMenu('mb') : $('dx').click(); $('dh').onclick = () => $('home').click(); $('ds').oninput = fill; $('dx').onclick = () => { close(); $('mb').focus({ preventScroll: true }); };
  $('drop').onkeydown = e => {
    const o = [...$('dl').querySelectorAll('button')], i = o.indexOf(document.activeElement), row = i < 0 || !o[i].closest('.nums') ? 1 : o.filter(x => x.closest('.nums') && x.offsetTop === o[0].offsetTop).length, to = j => { e.preventDefault(); o[Math.max(0, Math.min(o.length - 1, j))]?.focus(); };
    if (e.key === 'Escape') { close(); $('mb').focus(); } else if (e.key === 'ArrowDown') to(i + row); else if (e.key === 'ArrowRight' && i >= 0) to(i + 1); else if (e.key === 'ArrowLeft' && i >= 0) to(i - 1); else if (e.key === 'ArrowUp') { if (i > 0 || $('ds').hidden) to(i - row); else { e.preventDefault(); $('ds').focus(); } } else if (e.key === 'Enter' && i < 0) { e.preventDefault(); if (o.length === 1 || $('ds').value) o[0]?.click(); }
  };
  addEventListener('pointerdown', e => { if (menu && !e.target.closest('#mb,#drop,#reader')) close(); });
  const answers = () => (store.get('lapide-answers') || []).filter(x => x?.q && x.text), searches = () => { const a = answers().map(x => x.q); return (store.get('lapide-recent') || []).filter(x => typeof x === 'string' && !a.includes(x)); };   // questions used to stand among the searches
  function recent() {
    places();
    const r = searches(), a = answers(); $('recent').hidden = !r.length; $('rec').replaceChildren(...r.map(q => h('button.b', { onclick: () => go(q) }, q)));
    $('asked').hidden = !a.length || $('askbox').hidden; $('askl').replaceChildren(...a.map(x => h('button.b', { dir: 'auto', onclick: () => answer(x.q, x) }, x.q)));
  }
  // ---- the last places and the bookmarks. A place is a note of a chapter, and in it the paragraph at the top of the screen and how far into it
  function places() { const p = lastRead()[0]; $('cont').hidden = !p; $('contp').textContent = p ? p.ref : ''; $('marks').hidden = !p && !marks().length; }
  function lastRead() { return (store.get('lapide-places') || []).filter(x => x?.slug); }
  function marks() { return (store.get('lapide-marks') || []).filter(x => x?.slug); }
  const samePlace = (a, b) => a.slug === b.slug && a.n === b.n;
  function place() {
    const v = stack[stack.length - 1], r = $('reader'); if (!v?.s || !v.nodes || $('rb').firstChild !== v.nodes[0]) return null;
    const line = r.scrollTop + 70, ps = [...$('rb').querySelectorAll('.para')], i = Math.max(0, ps.findIndex(p => p.offsetTop + p.offsetHeight > line)), p = ps[i], s = v.s;
    return { slug: s.page.slug, n: s.i - s.page.s0, ref: Search.ref(s), head: headOf(s), i, f: p ? Math.max(0, Math.round(1000 * (line - p.offsetTop) / p.offsetHeight) / 1000) : 0 };
  }
  function toPlace(p) { const e = $('rb').querySelectorAll('.para')[p.i]; if (e && (p.i || p.f)) $('reader').scrollTop = e.offsetTop + p.f * e.offsetHeight - 70; }
  function keepPlace() { const p = place(); if (p) store.set('lapide-places', [p, ...lastRead().filter(x => x.slug !== p.slug)].slice(0, 6)); }
  async function openPlace(p) {
    try { await ready; } catch { return; } const g = Search.P.find(x => x.slug === p.slug); if (!g) return; const at = Search.S[g.s0 + p.n], ok = x => x && x.i < g.s1 && x.n;
    openSec(ok(at) && Search.ref(at) === p.ref ? at : Search.S.slice(g.s0, g.s1).find(x => x.n && Search.ref(x) === p.ref) || (ok(at) ? at : Search.S.slice(g.s0, g.s1).find(x => x.n)), undefined, null, p);   // a correction of the text can move the notes of a chapter
  }
  const toggle = p => { const m = marks(), on = m.some(x => samePlace(x, p)); store.set('lapide-marks', on ? m.filter(x => !samePlace(x, p)) : [p, ...m]); }, ribbon = (b, p) => { const on = marks().some(x => samePlace(x, p)); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Remove the bookmark' : 'Bookmark this place'); };
  $('bm').onclick = () => { const p = place(); if (p) { toggle(p); ribbon($('bm'), p); } };
  $('cont').onclick = () => { const p = lastRead()[0]; if (p) openPlace(p); };
  $('marks').onclick = () => view('Bookmarks', () => {
    const line = (p, mark) => { const b = mark && h('button.bm', null); if (b) { b.append($('bm').firstElementChild.cloneNode(true)); b.onclick = () => { toggle(p); ribbon(b, p); }; ribbon(b, p); } return h('div.pl', null, h('button', { onclick: () => openPlace(p) }, p.ref, p.head !== p.ref && h('small', null, headOf({ head: p.head, v1: /^\W*(v|\d)/i.test(p.head) }))), b); }, m = marks(), l = lastRead();
    return [h('h2.ct', null, 'Bookmarks'), ...(m.length ? m.map(p => line(p, true)) : [h('p.vs', null, 'While you read, tap the ribbon at the top to keep a place.')]), ...(l.length ? [h('h2', null, 'Last read'), ...l.map(p => line(p))] : [])];
  }, true);
  let settle, across = innerWidth; addEventListener('resize', () => { if (innerWidth === across) return; across = innerWidth; const p = place(), l = lastRead()[0]; if (p && l && samePlace(p, l)) { clearTimeout(settle); toPlace(l); } });   // turning the phone keeps the line
  $('reader').addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(keepPlace, 300); }, { passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) keepPlace(); }); addEventListener('pagehide', keepPlace);
  recent();
  $('hb').onclick = () => $('home').click(); $('home').onclick = () => { run++; close(); $('results').hidden = true; $('start').hidden = false; document.body.classList.remove('res'); sync(); st.terms = []; st.ask = false; if (qjob) qjob.abort(); $('ans').hidden = true; $('q').value = $('aq').value = ''; askPlace(false); recent(); scrollTo(0, 0); document.querySelector('main').scrollTop = 0; };

  // ---- searching
  $('f').onsubmit = async e => { e.preventDefault(); $('q').blur(); if (mic?.active()) { sending = true; try { await mic.stop(); } catch { } setTimeout(() => { sending = false; }, 800); } note(''); sent = $('q').value; go(sent); };

  // ---- speaking instead of typing. In a Chrome-type browser or the Claude computer app the words come from Claude's own dictation.
  // The Claude phone apps have none for a page, so there the button opens the keyboard, which has a microphone key.
  let mic = null, micLang, sending = false, sent = '', base = '', said = '', guess = '';
  const touch = matchMedia('(pointer:coarse)').matches, note = t => { $('note').textContent = t; $('note').hidden = !t; };
  const paint = () => { const a = base + said; $('q').value = (a + (guess && a && !/\s$/.test(a) && !/^\s/.test(guess) ? ' ' : '') + guess).trimStart(); };
  const micEnd = c => {
    if (c === 'not_granted') { mic = null; $('mic').hidden = !touch; note('The microphone is off for this app. You can type' + (touch ? ', or use the microphone key on your keyboard.' : ' instead.')); }
    else if (c === 'unavailable') { if (!micLang && !/^en/i.test(navigator.language)) { micLang = 'en'; note('Speech in your language is not available here. Tap the microphone again to speak in English.'); } else { mic = null; $('mic').hidden = !touch; note('Speaking is not available here. You can type instead.'); } }
    else if (c === 'rate_limited') note('The microphone is busy. Try again in a minute.');
    else if (c === 'stopped' || c === 'viewer_stopped') { if (!sending) note($('q').value ? 'Check the words, then tap Search.' : ''); }
    else note(c === 'dismissed' || c === 'hidden' || c === 'time_limit' ? '' : 'The microphone did not work. Try again.');
  };
  $('mic').hidden = !touch;
  (async () => {
    try { mic = await window.claude?.use('dictation') || null; } catch { mic = null; } if (!mic) return; $('mic').hidden = false;
    mic.onState(({ state, reason }) => { const on = state === 'starting' || state === 'listening'; $('mic').classList.toggle('on', on); $('mic').setAttribute('aria-pressed', on); $('mic').setAttribute('aria-label', on ? 'Stop listening' : 'Speak instead of typing'); if (state === 'listening') note('Listening. Speak, then tap Search.'); if (state === 'idle') { guess = ''; if (!sending) paint(); micEnd(reason); } });
    mic.onPartial(({ text }) => { guess = text; paint(); }); mic.onFinal(({ text }) => { guess = ''; said += text; paint(); });
  })();
  $('mic').onclick = () => {
    if (!mic) { $('q').focus(); if ([st.q, sent].includes($('q').value)) $('q').select(); return note('Tap the microphone key on your keyboard, then speak.'); }
    if (mic.active()) return void mic.stop().catch(() => { });
    const v = $('q').value; base = !v || v === st.q || v === sent ? '' : v.trimEnd() + ' '; said = guess = ''; mic.start(micLang ? { language: micLang } : undefined).then(() => { if (!said && !guess) paint(); }, () => { });   // a refusal also comes through onState
  };
  $('q').addEventListener('input', e => { if (e.isTrusted) { base = $('q').value; said = guess = ''; if (!mic?.active()) note(''); } });
  const same = (a, b) => Search.tokens(a).map(x => x.t).join(' ') === Search.tokens(b).map(x => x.t).join(' ');
  let hint = null;   // a verse that can mean more than one book, or a chapter that does not exist
  async function go(q) {
    q = q.trim().replace(/["“”]/g, '').replace(/[.!,?؟]+$/, '').replace(/(\d)\s*,?\s*verses?\s+(\d)/i, '$1:$2'); if (!q) return; await ready;   // spoken words end with a full stop, and people say "chapter 6 verse 3"
    const v = Sources.verse(q), y = v ? null : Sources.typed(q, Search.apart); if (v || y?.v) { $('q').blur(); return openVerse(v || y.v); }
    const parts = q.split(/\s*(?:,|\||\bor\b)\s*/i).filter(Boolean), t = TOPICS.find(t => same(t.name, q)) || TOPICS.find(t => parts.some(p => same(t.core[0], p)));
    hint = y; return search(q, parts, t ? [...t.core, ...t.more].filter(x => !parts.some(p => same(p, x))) : []);   // only what was typed; the related words wait under "Add more words"
  }
  // ---- suggestions while typing: earlier searches, books and chapters, topics, then words and phrases of the book itself (suggest.json, the most frequent first)
  let known = null, wordlist = [], wordjob = null, sug = [], at = -1;
  const plain = x => x.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[’‘]/g, "'").replace(/["“”.]/g, '').toLowerCase().replace(/\s+/g, ' ').trimStart();
  const loadWords = () => wordjob = wordjob || fetch('suggest.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(l => { wordlist = l.map(t => ({ t, p: plain(t) })); const s = wordlist.filter(w => !/[ -]/.test(w.p)); known = { plain, all: wordlist.map(w => w.p), single: s.map(w => w.p), singles: s.map(w => w.t) }; if (document.activeElement === $('q') && $('q').value) suggest(); }).catch(() => { wordjob = null; });   // without it the other suggestions still work
  function offers(v) {
    const [, front, part] = /^(.*(?:[,|]|\bor\s)\s*)?(.*)$/is.exec(v), q = plain(part), res = [], begins = x => x.startsWith(q) || x.includes(' ' + q); if (q.trim().length < 2) return [];
    const add = (text, note, go) => { if (!res.some(r => same(r.text, text))) res.push({ text, note, go: go || (() => { $('q').blur(); goto((front || '') + text); }) }); }, goto = x => { $('q').value = sent = x; go(x); };
    if (!front && Search.M) {
      const M = Search.M, ch = /^(.+?) (\d*)$/.exec(q), b = ch ? M.books.findIndex(x => plain(x) === ch[1]) : -1, chapters = Search.P.filter(p => p.ch && p.book === b && String(p.ch).startsWith(ch[2]));
      if (chapters.length) return chapters.map(p => ({ text: `${M.books[b]} ${p.ch}`, note: 'Chapter', go: () => { $('q').blur(); openPage(p); } }));
    }
    const y = !front && /\d/.test(q) && (v => v ? { v } : Sources.typed(part, Search.apart))(Sources.verse(part.trim())); if (y) return (y.v ? [y.v] : y.maybe || []).map(b => ({ text: b.label, note: b.alts[0].v ? 'Verse' : 'Chapter', go: () => { hush(); $('q').blur(); $('q').value = ''; openVerse(b); } }));
    if (!front) searches().filter(x => plain(x).startsWith(q) && plain(x) !== q).slice(0, 2).forEach(x => add(x, 'Searched before'));
    if (!front && Search.M) Search.M.books.filter((b, i) => Search.P.some(p => p.book === i && p.ch) && (begins(plain(b)) || (OLD[b] && !/Latin/.test(OLD[b]) && begins(plain(OLD[b]))))).slice(0, 4).forEach(b => add(b, 'Book', () => fillIn(b + ' ')));
    TOPICS.filter(t => begins(plain(t.name))).sort((a, b) => plain(b.name).startsWith(q) - plain(a.name).startsWith(q)).slice(0, 3).forEach(t => add(t.name));
    for (const w of wordlist) { if (res.length >= 8) break; if (w.p.startsWith(q)) add(w.t); }
    const last = /^(.*\s)(\S{3,})$/s.exec(part);   // a longer line or a question: finish its last word and let the reader go on
    if (!res.length && last) { const l = plain(last[2]); for (const w of wordlist) { if (res.length >= 5) break; if (!w.t.includes(' ') && w.p.startsWith(l) && w.p !== l) add(w.t, '', () => fillIn((front || '') + last[1] + w.t + ' ')); } }
    if (!res.length && known && q.trim().length > 3) for (const [i] of Search.closest(q.trim(), known.all, 3)) add(wordlist[i].t, 'Did you mean');
    return res;
  }
  function fillIn(v) { $('q').value = base = v; said = guess = ''; $('q').focus(); suggest(); }
  function hush() { sug = []; at = -1; $('sug').hidden = true; $('q').setAttribute('aria-expanded', false); $('q').removeAttribute('aria-activedescendant'); }
  const sugSize = () => { $('sug').style.maxHeight = Math.max(150, Math.min(380, innerHeight / 2, innerHeight - $('f').getBoundingClientRect().top - 68)) + 'px'; };   // never past the end of the screen
  function suggest() {
    if (mic?.active()) return hush(); sug = offers($('q').value); if (!sug.length) return hush(); at = -1; $('q').removeAttribute('aria-activedescendant');
    $('sug').replaceChildren(...sug.map((s, i) => h('div', { role: 'option', id: 'sug' + i, 'aria-selected': 'false', onclick: () => take(i) }, h('span', null, s.text), s.note && h('small', null, s.note)))); $('sug').hidden = false; sugSize(); $('sug').scrollTop = 0; $('q').setAttribute('aria-expanded', true);
  }
  function take(i) { const s = sug[i]; hush(); note(''); s.go(); }
  $('q').addEventListener('focus', loadWords);
  // Home screen on a phone: while the keyboard is open the painting makes room. Both ways a little later, so that nothing moves under a finger
  let rest; const typing = on => { clearTimeout(rest); rest = setTimeout(() => { document.body.classList.toggle('typing', on); sugSize(); }, on ? 250 : 500); }, field = e => touch && e.target.matches('#q,#aq');
  addEventListener('focusin', e => { if (field(e)) typing(true); }); addEventListener('focusout', e => { if (field(e)) typing(false); });
  const up = () => Math.max(0, $('f').offsetTop - 12), stick = () => document.querySelector('.top').style.setProperty('--up', up()); stick(); new ResizeObserver(stick).observe(document.querySelector('.top'));   // on a phone the painting moves up, so that the suggestions stay above the keyboard
  $('q').addEventListener('input', () => { loadWords(); suggest(); }); $('q').addEventListener('blur', hush);
  $('sug').onpointerdown = $('sug').onmousedown = e => e.preventDefault();   // the box keeps the focus, so the list is still there when the finger lifts
  $('q').addEventListener('keydown', e => {
    if ($('sug').hidden || e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); hush(); } else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); take(at); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = sug.length + 1; at = (at + 1 + (e.key === 'ArrowDown' ? 1 : n - 1)) % n - 1; [...$('sug').children].forEach((o, i) => o.setAttribute('aria-selected', i === at)); if (at >= 0) { $('q').setAttribute('aria-activedescendant', 'sug' + at); $('sug' + at).scrollIntoView({ block: 'nearest' }); } else $('q').removeAttribute('aria-activedescendant'); }
  });

  // The search bar never uses Claude: whatever is typed there is searched as words. Questions have a box of their own, with a button that says so.
  // The box stands on the start page, under an answer (for the next question), and in the list when a search finds nothing and the reader opens it there
  function askPlace(after) { after ? after.after($('askbox')) : $('start').insertBefore($('askbox'), $('asked')); askShow(!!after); }
  // on the home screen the box and the last questions stay closed behind a button, so that all fits on one screen
  function askShow(on) { $('askbox').hidden = !on; $('aopen').hidden = on; $('asked').hidden = !on || !answers().length; }
  $('aopen').onclick = () => { askShow(true); $('askbox').scrollIntoView({ block: 'start' }); $('aq').focus({ preventScroll: true }); };
  $('af').onsubmit = e => { e.preventDefault(); const q = $('aq').value.trim(); if (!q) return $('aq').focus(); $('aq').blur(); answer(q); };
  function askOpen(e) { const b = e.currentTarget; askPlace($('list')); b.hidden = true; $('aq').value = st.q; $('aq').focus(); }
  const foreign = q => /(?![\p{Script=Latin}\p{Script=Greek}\p{Script=Hebrew}])\p{L}/u.test(q);
  const remember = q => { const r = (store.get('lapide-recent') || []).filter(x => typeof x === 'string' && x !== q); store.set('lapide-recent', [q, ...r].slice(0, 8)); };
  const forget = q => store.set('lapide-recent', (store.get('lapide-recent') || []).filter(x => x !== q));
  async function search(q, terms, more) {
    if (qjob) qjob.abort(); $('ans').hidden = true;
    Object.assign(st, { q, terms: [...terms], more: [...more], near: false, filter: 'all', books: [], ask: false }); addsShow(false);
    remember(q); await show(true);
  }
  async function show(top) {
    const id = ++run; $('dym').hidden = true; list.key = null; askPlace(st.ask ? $('ans') : null); $('q').value = st.ask ? '' : st.q; $('aq').value = ''; $('start').hidden = true; $('results').hidden = false; document.body.classList.add('res'); sync(); $('sort').value = st.sort; shutBooks(); if (Search.M) bookName();
    if (top) { $('count').textContent = st.ask ? '' : 'Searching the whole book…'; $('list').replaceChildren(); $('chips').replaceChildren(); $('adds').replaceChildren(); scrollTo(0, 0); }
    try {
      await ready; let r = await Search.any(st.terms, st.near);
      if (!r.hits.size && !st.near && st.terms.some(t => Search.tokens(t).length > 1)) { r = await Search.any(st.terms, true); if (r.hits.size) st.near = true; }
      if (id !== run) return; hits = r.hits; st.by = r.by; st.key = st.terms.join('|') + st.near; heads = null;
      $('side').hidden = st.ask && !hits.size; shutBooks(); words(); refresh(); mean(id);
    } catch (e) { if (id === run) { $('count').textContent = 'The search could not finish.'; $('list').replaceChildren(h('p.msg', null, 'Part of the book did not load. Check your connection, then try again.'), h('button.b', { onclick: () => show(true) }, 'Try again')); } }
  }
  // "Did you mean": only offered, the search itself never changes a word
  async function mean(id) {
    const box = $('dym'); box.hidden = true; box.replaceChildren(); if (st.ask) return; const h0 = hint, one = (text, note, onclick) => h('button.chip', { onclick }, text, note && h('b', null, note)), put = (w, l) => { box.append(h('span', null, w), ...l); box.hidden = false; };
    if (h0?.maybe) put('Did you mean', h0.maybe.map(b => one(b.label, '', () => { forget(st.q); openVerse(b); }))); else if (h0?.note) put(h0.note, []); if (h0) return;
    await loadWords(); if (!known) return; const low = st.terms.map((t, i) => [t, st.by?.[i]?.n || 0]);
    for (const [t, k] of low) {
      const l = await Search.instead(t, wordlist.map(w => w.t), known); if (id !== run) return; if (!l.length) continue;
      put(box.childElementCount ? 'and' : k > 2 ? 'Mostly written' : 'Did you mean', l.map(x => one(x.term, n(x.n), () => { if (!k) forget(st.q); const q = st.terms.map(y => y === t ? x.term : y).join(', '); go(q); })));
    }
  }
  // The × on a word. Without its last word a search is over: back to the start page. Under an answer only the list of passages goes
  function drop(t) { if (!st.terms.includes(t)) return; if (st.terms.length === 1 && !st.ask) return $('home').click(); st.terms = st.terms.filter(x => x !== t); st.more.unshift(t); show(); }
  // The words in use, and words to add
  async function words() {
    const times = [...hits.values()].reduce((a, b) => a + b, 0), bs = new Set([...hits.keys()].map(p => Search.secAt(p).page.book));
    $('count').textContent = hits.size ? `${plural(hits.size, 'passage')} in ${plural(bs.size, 'book')}` : st.terms.length ? `Nothing found for “${st.q}”` : '';
    document.querySelector('.opts').hidden = !hits.size;
    if (st.ask && hits.size) $('count').textContent = `All ${plural(hits.size, 'passage')} with these words`;
    const many = st.terms.length > 1; $('chips').replaceChildren(...(many ? st.terms : []).map((t, i) => h('button.chip.on', { 'aria-label': `Remove ${t}`, onclick: () => drop(t) }, t, h('b', null, n(st.by?.[i]?.n || 0)))));
    const phrase = st.terms.some(t => Search.tokens(t).length > 1); if (phrase && st.near && hits.size) $('chips').append(h('p.lab', null, 'These words stand near each other, not always as one phrase.'));
    const id = run, by = (await Search.any(st.more, st.near)).by; if (id !== run) return;
    $('adds').replaceChildren(...by.filter(x => x.n).map(x => h('button.chip.add', { onclick: () => { st.more = st.more.filter(y => y !== x.term); st.terms.push(x.term); show(); } }, x.term, h('b', null, n(x.n)))));
    if (phrase && hits.size) $('adds').append(h('button.b', { onclick: () => { st.near = !st.near; show(); } }, st.near ? 'Only the exact phrase' : 'Also where the words stand near each other'));
    if (ask) $('adds').append(h('button.b', { onclick: widen }, st.more.length ? 'Find more words with Claude' : 'Let Claude find other words he uses for this'));
    const some = !!$('adds').children.length; $('mw').hidden = !some; if (!some || !hits.size) addsShow(some && !st.ask); $('side').hidden = !hits.size && (st.ask || !some);
  }
  function addsShow(on) { $('adds').hidden = !on; $('mw').setAttribute('aria-expanded', on); }
  $('mw').onclick = () => { shutBooks(); addsShow($('adds').hidden); };
  async function widen(e) {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Looking for words…'; const id = run;
    try {
      const v = await ask.json(`A person is searching the English translation of Cornelius a Lapide's 17th-century Catholic Bible commentaries for every mention of this topic: "${st.q}". Words already searched: ${[...st.terms, ...st.more].join(', ')}. The topic may be written in another language; then translate it. List up to 14 more English words or short phrases (1 to 4 words) under which such a commentary treats this same topic: synonyms, older words, the usual theological terms, names of persons, rites or images tied to it. Leave out words so general that most uses would be about something else. Answer with JSON only: {"words":["..."]}`, { modelTier: 'default' });
      const have = [...st.terms, ...st.more], w = (Array.isArray(v?.words) ? v.words : []).filter(x => typeof x === 'string' && x.length < 40 && Search.tokens(x).length && !have.some(y => same(x, y)));
      if (id !== run) return; const found = (await Search.any(w, st.near)).by.filter(x => x.n).map(x => x.term); st.more.push(...found);
      if (!hits.size && found.length) { st.terms = found.slice(0, 6); st.more = found.slice(6); await show(true); } else await words();
      if (!found.length) $('adds').append(h('p.msg', null, 'No further words in the book fit this topic.'));
    } catch (err) { b.disabled = false; b.textContent = why(err); }
  }
  const why = e => e?.code === 'not_granted' ? 'Summaries are switched off for this app' : e?.code === 'rate_limited' ? 'Claude is busy or your limit is reached. Try again later' : 'That did not work. Tap to try again';

  // ---- the list of passages
  let heads = null, score = null, used = new Set();
  const inFilter = p => inPart(p) && (!st.books.length || st.books.includes(Search.secAt(p).page.book));
  const inPart = p => { const b = Search.secAt(p).page.book; return st.filter === 'all' || (st.filter === 'ot' ? b > 0 && b < ntFrom : st.filter === 'nt' ? b >= ntFrom : !!links?.has(p)); };
  // ---- the books to show: a list to tick, only books that have passages
  const PARTS = { ot: 'Old Testament', nt: 'New Testament', link: 'Old and New linked' };
  function bookName() { const on = st.books.length || st.filter !== 'all', t = st.books.length ? [...st.books].sort((a, b) => a - b).map(b => Search.M.books[b]).join(', ') : PARTS[st.filter] || 'All books'; $('bf').textContent = t; $('bf').setAttribute('aria-label', 'Books: ' + t); $('bf').classList.toggle('on', !!on); }
  // On a PC the list of books is always open, at the side
  wide.onchange = () => shutBooks();
  function shutBooks() { sync(); if (wide.matches && hits.size) return openBooks(); $('bp').hidden = true; $('bf').setAttribute('aria-expanded', false); }
  function openBooks() {
    if (!wide.matches) addsShow(false);
    $('parts').replaceChildren(...Object.keys(PARTS).map(k => h('button.chip', { 'aria-pressed': (st.filter === k) + '', onclick: async () => { st.filter = st.filter === k ? 'all' : k; if (st.filter === 'link') links = links || await Search.testaments(); openBooks(); bookName(); refresh(); } }, PARTS[k])));
    const c = new Map(st.books.map(b => [b, 0])); let group = ''; for (const p of hits.keys()) if (inPart(p)) { const b = Search.secAt(p).page.book; c.set(b, (c.get(b) || 0) + 1); }
    const set = l => { st.books = l; bl.forEach(([b, e]) => e.setAttribute('aria-checked', b < 0 ? !l.length && st.filter === 'all' : l.includes(b))); bookName(); refresh(); };
    const row = (b, text, k) => h('button', { role: 'checkbox', 'aria-checked': (b < 0 ? !st.books.length && st.filter === 'all' : st.books.includes(b)) + '', onclick: () => b < 0 && st.filter !== 'all' ? (st.filter = 'all', st.books = [], openBooks(), bookName(), refresh()) : set(b < 0 ? [] : st.books.includes(b) ? st.books.filter(x => x !== b) : [...st.books, b]) }, text, h('small', null, n(k)));
    const bl = [[-1, row(-1, 'All books', hits.size)], ...[...c].sort((a, b) => a[0] - b[0]).map(([b, k]) => [b, row(b, Search.M.books[b], k)])];
    $('bl').replaceChildren(...bl.flatMap(([b, e]) => { const g = b < 1 ? '' : b < ntFrom ? 'Old Testament' : 'New Testament', l = g && g !== group ? h('p.lab', null, g) : null; group = g; return l ? [l, e] : [e]; }));
    $('bp').hidden = false; sync(); $('bf').setAttribute('aria-expanded', true); $('bl').scrollTop = 0;
  }
  $('bf').onclick = () => $('bp').hidden ? openBooks() : shutBooks(); $('bd').onclick = () => { shutBooks(); $('bf').focus({ preventScroll: true }); $('bf').scrollIntoView({ block: 'nearest' }); };
  $('bp').onkeydown = e => { if (e.key === 'Escape') { shutBooks(); $('bf').focus(); } };
  addEventListener('pointerdown', e => { if (!$('bp').hidden && !e.target.closest('#bp,#bf')) shutBooks(); });
  async function ranked(ps) {   // strongest first: many mentions, close together, topic in the heading
    if (st.ask && score) { const rest = Math.max(0, ...score.values()); return ps.map(p => [p, (score.get(p) || 0) + (used.has(p) ? rest : 0)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(x => x[0]); }   // for a question: the passages Claude read come first
    heads = heads || await Search.headed(st.terms); const secHits = new Map(); for (const [p, c] of hits) { const s = Search.secAt(p).i; secHits.set(s, (secHits.get(s) || 0) + c); }
    const v = p => { const s = Search.secAt(p), t = secHits.get(s.i); return hits.get(p) * 2 + Math.min(t, 10) + (heads.has(s.i) ? 12 : 0) + Math.min(8, 300 * t / Math.max(60, s.words)); };
    const per = new Map(), by = (a, b) => b[1] - a[1] || a[0] - b[0];   // every further passage of the same note counts less, so that one note does not fill the top
    return ps.map(p => [p, v(p)]).sort(by).map(([p, x]) => { const i = Search.secAt(p).i, k = per.get(i) || 0; per.set(i, k + 1); return [p, x / (1 + .4 * k)]; }).sort(by).map(x => x[0]);
  }
  async function list() {
    const id = run; if (st.filter === 'link') links = links || await Search.testaments(); const ps = [...hits.keys()].filter(inFilter).sort((a, b) => a - b); if (id !== run) return;
    $('linknote').hidden = st.filter !== 'link'; $('part').hidden = st.filter === 'all' && !st.books.length; $('part').textContent = `${plural(ps.length, 'passage')} of ${n(hits.size)}`; const by = Search.M.books.map(() => []); ps.forEach(p => by[Search.secAt(p).page.book].push(p));
    if (!ps.length && st.ask && !hits.size) return $('list').replaceChildren();
    if (!ps.length && !hits.size && ask && (foreign(st.q) || st.q.split(/\s+/).length > 2)) return $('list').replaceChildren(h('p.msg', null, foreign(st.q) ? 'The book is in English, so these words are not in it. Claude can translate the idea and look for it.' : 'Lapide does not use these words together. Claude can look for the idea instead.'), h('button.b', { onclick: askOpen }, 'Ask it as a question'));
    if (!ps.length) return $('list').replaceChildren(h('p.msg', null, hits.size ? 'No passage fits this choice. Choose “All books” to see them all.' : 'Try one word instead of several, or an older word, such as “alms” for charity.'));
    if (st.sort === 'best') { const r = await ranked(ps); if (id !== run) return; const box = h('div'); $('list').replaceChildren(box); return page(box, r); }
    const all = ps.length <= 24 || (st.books.length > 0 && st.books.length < 4); let first = by.findIndex((x, i) => x.length && i); if (first < 0) first = 0;
    const groups = by.map((x, i) => {
      if (!x.length) return null; const box = h('div', { hidden: true }), btn = h('button', { 'aria-expanded': 'false' }, Search.M.books[i], h('span', null, n(x.length))), g = h('div.bk', { 'data-book': i }, btn, box);
      const open = on => { box.hidden = !on; btn.setAttribute('aria-expanded', on); if (on && !box.children.length) page(box, x); }; btn.onclick = () => open(box.hidden); g.open_ = () => open(true); if (all || i === first) open(true); return g;
    }).filter(Boolean); $('list').replaceChildren(...groups);
  }
  // Ten passages at a time
  async function page(box, ps, from = 0) {
    const wait = h('p.msg', null, 'Opening the pages…'); box.append(wait); const id = run;
    try { const cards = await Promise.all(ps.slice(from, from + 10).map(async p => card(p, await Search.section(Search.secAt(p))))); if (id !== run) return; wait.replaceWith(...cards); }
    catch { wait.replaceWith(h('button.b.more', { onclick: e => { e.target.remove(); page(box, ps, from); } }, 'These pages did not load. Try again')); return; }
    if (from + 10 < ps.length) box.append(h('button.b.more', { onclick: e => { e.target.remove(); page(box, ps, from + 10); } }, `Show ${Math.min(10, ps.length - from - 10)} more of ${n(ps.length - from - 10)}`));
  }
  const marked = (text, from = 0, to = text.length, ms = Search.marks(text, st.terms, st.near)) => { const a = []; let i = from; for (const [s, l] of ms) { const x = Math.max(s, from), y = Math.min(s + l, to); if (x >= y) continue; a.push(text.slice(i, x), h('mark', null, text.slice(x, y))); i = y; } a.push(text.slice(i, to)); return a; };
  // The part of the passage with the most marks, cut at sentence ends where there is one
  const ABBR = /(?:^|[\s(\["“])(?:Sts?|SS|chs?|chap|vv?|Ps|cf|Cf|etc|Cor|Gen|pp?|n|q|c|b|bk|vol|no|art|Dr|Fr|[A-Z])\.$/;   // a full stop that ends no sentence
  const ends = x => [...x.matchAll(/[.!?;:]["”']?(?=\s+\S)/g)].filter(m => !ABBR.test(x.slice(0, m.index + 1))).map(m => m.index + m[0].length);
  function excerpt(t) {
    if (t.length < 460) return null; const ms = Search.marks(t, st.terms, st.near), many = ms.map((x, i) => ms.filter((y, j) => j >= i && y[0] < x[0] + 200).length), m = ms[many.indexOf(Math.max(...many))] || [0, 0]; let a = Math.max(0, m[0] - 130), b = Math.min(t.length, m[0] + m[1] + 250);
    if (a) { const k = ends(t.slice(a, m[0] + 1))[0]; a += k ? k + 1 : t.slice(a).search(/\s/) + 1; }
    if (b < t.length) { const k = ends(t.slice(a, b + 1)).pop(); b = k > 200 ? a + k : t.lastIndexOf(' ', b); }
    return [a, b];
  }
  function card(p, s) {
    const t = s.paras[p - s.p0], cut = excerpt(t), body = h('p.t'), ref = Search.ref(s), warn = Sources.editor(s.page.slug, t);
    const full = () => body.replaceChildren(...marked(t)); if (cut) body.append(cut[0] ? '… ' : '', ...marked(t.slice(...cut)), cut[1] < t.length ? ' …' : ''); else full();
    const f = foot(p, s, t), src = f.length > 2 && f[0], ai = f[f.length - 1].firstChild, more = src && h('button', { 'aria-expanded': 'false', onclick: () => { src.hidden = !src.hidden; more.setAttribute('aria-expanded', !src.hidden); } }, 'Sources'); if (src) src.hidden = true;
    const head = (s.head || '').replace(/^(?:\d+\.\s*)+/, '').replace(/^Verses?\s+[\d:–—-]+(?:\s*(?:and|to|,)\s*\d+)*\s*[:.]?\s*/i, '');
    const w = x => x.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim(), twice = (!cut || !cut[0]) && head && w(t.slice(0, 200)).includes(w(head).slice(0, 40));   // a title that only repeats the first line
    return h('article.p', null, h('h3', null, ref, head && !twice && h('span', null, titleOf(s).t)), body, warn && h('p.note', null, warn),
      h('div.act', null, h('button', { onclick: () => openSec(s, p) }, 'Read in the book'), more, ai), src, f[f.length - 2]);
  }
  // ---- what stands under each passage: its sources, then a short summary
  function foot(p, s, t) {
    const f = Sources.find(t), k = f.authors.length + f.bible.length, box = [];
    if (k) {
      const au = f.authors.filter(a => a.works.length), just = f.authors.filter(a => !a.works.length), el = h('div.src', null, h('h4', null, 'Sources in this passage')), ul = h('ul');
      const li = a => h('li', null, h('b', null, a.name), a.who && h('small', null, a.who), ...a.works.map(w => h('div', null, w.url ? out(w.url, w.title) : w.title, w.url && /\d|\b[IVXLC]+\b/.test(w.words) && !w.title.includes(w.words) && h('small', null, `Lapide writes: ${w.words}`), w.note && h('small', null, w.note))));
      const items = [...au.map(li), ...just.map(li)]; ul.append(...items.slice(0, 3)); if (items.length) el.append(ul);
      if (items.length > 3) el.append(h('div.act', null, h('button', { onclick: e => { ul.append(...items.slice(3)); e.currentTarget.parentNode.remove(); } }, `Show ${items.length - 3} more`)));
      if (f.bible.length) el.append(h('div.row', { 'aria-label': 'Bible verses' }, f.bible.map(b => h('button', { onclick: () => openVerse(b) }, b.label)))); box.push(el);
    }
    const slot = h('div'), btn = h('button', { 'data-ai': true, hidden: !ask, onclick: () => brief(p, s, t, slot, btn) }, 'Short summary'); box.push(slot, h('div.act', null, btn)); return box;
  }
  const VOICE = `Lapide often lists opinions he then rejects, and quotes others at length. Say whose view each thing is: "Lapide says" only for his own view, "St. Jerome, quoted by Lapide" for a quotation. Use only the text given. Never add facts, Bible references or sources that are not in it. Plain English for a general reader, short sentences, no preamble.`;
  async function brief(p, s, t, slot, btn) {
    btn.hidden = true; const box = h('div.sum', null, h('h4', null, 'Short summary'), h('p', null, 'Reading the passage…')); slot.replaceChildren(box);
    const i = p - s.p0, near = [s.paras[i - 1], s.paras[i + 1]].map(x => (x || '').slice(0, 900));
    try {
      const r = await ask(`This passage is from Cornelius a Lapide's commentary, at ${Search.ref(s)} (${s.head || s.page.title}).${hits.size && st.q ? ` The reader is looking up: ${st.q}.` : ''}\n\n${VOICE}\n\nWrite 2 to 4 sentences: what the passage teaches, and what the sources he cites add to it. Then, only if the passage has a hard word or idea, one more line starting "Hard word:" that explains it simply. Plain text, no headings, no bold.\n\nThe paragraph before, for context only:\n${near[0]}\n\nTHE PASSAGE:\n${t.slice(0, 9000)}\n\nThe paragraph after, for context only:\n${near[1]}`, { modelTier: 'default', onText: x => box.replaceChildren(h('h4', null, 'Short summary'), h('p', null, x.text)) });
      box.replaceChildren(h('h4', null, 'Short summary'), ...r.text.trim().split(/\n+/).map(x => h('p', null, x)));
    } catch (e) { slot.replaceChildren(); btn.hidden = false; btn.textContent = why(e); }
  }

  // ---- the reader
  const stack = [];
  function view(title, build, live, more) { tip?.(); leave(); stack.push({ title, build, live, y: 0, ...more }); draw(true); }
  function leave() { const v = stack[stack.length - 1]; if (v?.nodes && $('rb').firstChild === v.nodes[0]) v.y = $('reader').scrollTop; }   // where the page on the screen stood
  // The order is always home, chapter, note. So the chapter lies under every note, also when the note was opened by a search, a bookmark or a link, and Back goes through it. Only a note that was opened from another note leads back to that one
  function under(page) { const v = stack[stack.length - 1]; if (!v?.note && v?.page !== page) { leave(); stack.push({ ...chapter(page), y: 0 }); } }
  // Opened from the home screen, a chapter has the numbers of its book under it, and those have "Choose a book" under them, however it was opened. Over the results of a search or the bookmarks Back leads there instead
  function beneath() {
    const p = stack[0]?.page, back = !stack.length && menu === 'mc'; if (p && !document.body.classList.contains('res')) { here = stack.findLast(v => v.page)?.page; picked = p.book; openMenu('mc', true); } else if (back) $('db').focus({ preventScroll: true });
  }
  async function goUp() {
    keepPlace(); const v = stack.pop(), c = stack[stack.length - 1]; await draw(false); if (!v?.s || !c?.nodes || c !== stack[stack.length - 1]) return;
    const e = $('rb').querySelector(`[data-n="${v.s.i}"]`), b = e?.getBoundingClientRect(); if (b && (b.top < 60 || b.bottom > innerHeight)) e.scrollIntoView({ block: 'center' });   // the note that was read is in view
  }
  async function draw(fresh) {
    const v = stack[stack.length - 1], r = $('reader'); r.hidden = !v; document.documentElement.style.overflow = v ? 'hidden' : ''; sync(); $('bm').hidden = $('aa').hidden = true; beneath(); if (!v) return places(); if (v.live) v.nodes = null; $('rt').textContent = v.title;
    if (!v.nodes) { $('rb').replaceChildren(h('p.msg', null, 'Opening…')); r.scrollTop = 0; try { v.nodes = await v.build(v); } catch { v.nodes = null; if (stack[stack.length - 1] === v) $('rb').replaceChildren(h('p.msg', null, 'This page did not load. Check your connection, then go back and open it again.')); return; } if (stack[stack.length - 1] !== v) return; }
    $('rb').replaceChildren(...v.nodes); if (fresh) { const a = $('rb').querySelector('.aim'); if (a) a.scrollIntoView(); if (a) r.scrollTop -= 70; if (v.pos) toPlace(v.pos); $('back').focus({ preventScroll: true }); } else r.scrollTop = v.y;
    far(); if (v.s) { $('bm').hidden = $('aa').hidden = false; ribbon($('bm'), place()); keepPlace(); }
  }
  // In a long note (three screens or more) a thin gold line under the top bar shows how far the reader is. It is full when the last words are on the screen
  function far() {
    const v = stack[stack.length - 1], r = $('reader'), l = v?.s && v.nodes && [...$('rb').children].findLast(e => e.classList.contains('para')), end = l ? l.offsetTop + l.offsetHeight : 0, high = r.clientHeight;
    $('far').hidden = end < 3 * high; if (end > high) $('far').style.transform = `scaleX(${Math.min(1, Math.max(0, r.scrollTop / (end - high))).toFixed(4)})`;
  }
  $('reader').addEventListener('scroll', far, { passive: true }); new ResizeObserver(far).observe($('rb')); addEventListener('resize', far);
  $('back').onclick = () => { tip?.(); goUp(); };
  $('rh').onclick = () => { tip?.(); keepPlace(); stack.length = 0; draw(false); $('home').click(); };   // the sign leads home from everywhere
  // ---- the size of the text, kept for the next time. The line that is being read stays where it is
  const SIZES = [.86, 1, 1.14, 1.28, 1.45]; let size = SIZES.includes(store.get('lapide-size')) ? store.get('lapide-size') : 1;
  function resize(x) { const p = place(); size = x; document.documentElement.style.setProperty('--fs', x); const i = SIZES.indexOf(x); $('s1').disabled = !i; $('s2').disabled = i === SIZES.length - 1; $('sn').textContent = `Text size ${i + 1} of ${SIZES.length}`; if (p) toPlace(p); }
  $('s1').onclick = () => { resize(SIZES[SIZES.indexOf(size) - 1]); store.set('lapide-size', size); }; $('s2').onclick = () => { resize(SIZES[SIZES.indexOf(size) + 1]); store.set('lapide-size', size); }; resize(size);
  $('aa').onclick = () => { if (!$('sz').hidden) return tip(); tip?.(); $('sz').hidden = false; $('aa').setAttribute('aria-expanded', true); tip = () => { tip = null; $('sz').hidden = true; $('aa').setAttribute('aria-expanded', false); sync(); }; sync(); };
  $('reader').addEventListener('pointerdown', e => { if (!$('sz').hidden && !e.target.closest('#sz,#aa')) tip(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) tip ? tip() : $('back').click(); });
  // A heading as it is shown: the verses and the title, always in one form (title() in search.js)
  const titleOf = (s, whole) => { const x = Search.title(s.head, s.paras?.[0], !!s.v1, whole); return x.t ? x : { v: x.v, t: x.v ? '' : s.scr ? 'Bible text' : 'Opening note' }; }, verses = v => (/\D/.test(v) ? 'Verses ' : 'Verse ') + v;
  const headOf = (s, whole) => { const { v, t } = titleOf(s, whole); return v ? verses(v) + (t && ': ' + t) : t; };
  // Chapters that lapide.org leaves incomplete and that were filled in from the Latin (build/completed.json)
  const filled = p => p.done ? h('details.fill', null, h('summary', null, `Gaps filled from the Latin, ${p.done}`), h('p', null, `On the website this ${p.ch ? 'chapter' : 'part'} has missing or shortened passages. Claude translated them from the Latin on ${p.done} and added them here.`)) : null;
  const pageName = p => p.ch ? `${Search.M.books[p.book]} ${p.ch}` : p.title;
  const openPage = p => { const c = chapter(p); view(c.title, c.build, false, c); };
  function chapter(p) {
    return { title: pageName(p), page: p, build: async () => { const ss = []; for (let i = p.s0; i < p.s1; i++) ss.push(await Search.section(Search.S[i])); return [h('h2.ct', null, pageName(p)), h('p.vs', null, 'Tap a part to read it.'), filled(p), h('div.chs', null, ss.map(s => { if (!s.n) return s.head && h('p.lab', null, headOf(s)); const { v, t } = titleOf(s), b = h('button', { onclick: () => openSec(s) }, h('b', null, v), h('span', null, t)); b.setAttribute('aria-label', headOf(s)); b.dataset.n = s.i; return b; }))].filter(Boolean); } };
  }
  const step = (s, d) => { let i = s.i + d; while (Search.S[i] && !Search.S[i].n) i += d; return Search.S[i]; };
  // The line under the title. A heading that only repeats the words the note opens with is cut to the number of the verse
  function labelOf(s) {
    const w = x => x.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim(), x = titleOf(s), same = x.own || (w(x.t) && w(s.paras[0] || '').startsWith(w(x.t).slice(0, 24)));
    return s.v1 && s.head && same ? verses(x.v || (s.v2 > s.v1 ? `${s.v1}–${s.v2}` : s.v1 + '')) : headOf(s, true);
  }
  // The first paragraph: the words of the Bible in gold. The number of the verse stands just above it, so it is not shown twice
  function opening(a, v) {
    if (v && a[0].startsWith(v + '. ')) a[0] = a[0].slice((v + '. ').length); const m = /^[^\p{Ll}]{6,400}?(?=\s*(?:—|--))/u.exec(a[0]); if (m) a.splice(0, 1, h('span.lem', null, m[0]), a[0].slice(m[0].length));
    return a;
  }
  // A long paragraph stands in short ones. Only the screen is divided, the text and its numbers stay as they are
  const short = (t, first, v) => { const ms = Search.marks(t, st.terms, st.near); return Search.parts(t).map(([a, b], k) => { const x = marked(t, a, b, ms); return h('p.t', null, first && !k ? opening(x, v) : x); }); };
  // ---- share a passage: on the phone its own share window, on a PC a copy. Nothing goes through Claude
  const APP = 'https://thelordismyshepard.github.io/lapide/';
  const linkTo = (s, i) => `${APP}#${s.page.slug}/${s.i - s.page.s0}/${i}/${encodeURIComponent(Search.ref(s).replace(/ /g, '_')).replace(/%3A/g, ':')}`;
  async function send(b, text) {
    const say = x => { const old = b.textContent; b.textContent = x; setTimeout(() => { if (b.textContent === x) b.textContent = old; }, 2500); };
    if (!wide.matches && navigator.share) try { await navigator.share({ text }); return true; } catch (e) { if (e.name === 'AbortError') return false; }   // not allowed here: copy it
    try { await navigator.clipboard.writeText(text); say('Copied'); return true; } catch { }
    const x = h('textarea', { style: 'position:fixed;top:0;opacity:0' }); x.value = text; b.after(x); x.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } x.remove(); b.focus({ preventScroll: true }); say(ok ? 'Copied' : 'Copying is not allowed here'); return ok;
  }
  function sharer(d, t, s, i) {
    const cuts = Search.parts(t), word = wide.matches ? 'Copy' : 'Share', btn = h('button', null, word);
    const text = on => { let x = ''; on.forEach((k, j) => x += (j ? on[j - 1] === k - 1 ? '\n\n' : '\n\n[…]\n\n' : '') + t.slice(...cuts[k]).trim()); const l = Sources.editor(s.page.slug, t); return `${x}\n\nCornelius a Lapide on ${Search.ref(s)}${l ? ' (may include words of a later editor)' : ''}\nEnglish made by a computer from the Latin\n${linkTo(s, i)}`; };
    btn.onclick = () => {
      if (cuts.length < 2) return send(btn, text([0]));
      tip?.(); const ps = [...d.querySelectorAll('p.t')], on = new Set(), row = btn.parentNode, all = cuts.map((x, k) => k), go = h('button.b', { onclick: async () => { if (await send(go, text(on.size ? all.filter(k => on.has(k)) : all)) && !wide.matches) tip?.(); } });
      const name = () => { go.textContent = on.size ? `${word} ${plural(on.size, 'part')}` : `${word} all of it`; }, bar = h('div.pickbar', null, h('p.lab', null, 'Tap the parts you want.'), h('div.row', null, go, h('button.b.no', { onclick: () => tip() }, 'Close')));
      ps.forEach((p, k) => { p.setAttribute('role', 'checkbox'); p.setAttribute('aria-checked', 'false'); p.tabIndex = 0; p.onclick = () => { if (getSelection().toString()) return; on.has(k) ? on.delete(k) : on.add(k); p.setAttribute('aria-checked', on.has(k) + ''); name(); }; p.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); p.onclick(); } }; });
      name(); row.hidden = true; d.append(bar); d.classList.add('pick'); tip = () => { tip = null; bar.remove(); row.hidden = false; d.classList.remove('pick'); ps.forEach(p => { ['role', 'aria-checked', 'tabindex'].forEach(x => p.removeAttribute(x)); p.onclick = p.onkeydown = null; }); sync(); }; sync();
    };
    return btn;
  }
  // Under every passage only a thin line with three dots. A tap opens what can be done with it: its sources, sharing, a short summary
  function more(d, q, t, s, i) {
    let box = null; const btn = h('button', { 'aria-label': 'More about this passage', 'aria-expanded': 'false', onclick: () => {
      if (tip) tip(); if (!box) {
        const f = foot(q, s, t), src = f.length > 2 && f[0], ai = f[f.length - 1].firstChild, so = src && h('button', { 'aria-expanded': 'false', onclick: () => { src.hidden = !src.hidden; so.setAttribute('aria-expanded', !src.hidden); } }, 'Sources');
        if (src) src.hidden = true; box = h('div', { hidden: true }, h('div.act', null, so, sharer(d, t, s, i), ai), src, f[f.length - 2]); line.before(box);
      }
      box.hidden = !box.hidden; btn.setAttribute('aria-expanded', !box.hidden);
    } }, '•••'), line = h('div.end', null, btn); return line;
  }
  function openSec(s0, p, before, pos) {
    tip?.(); under(s0.page); view(Search.ref(s0), async v => {
      const s = s0.paras ? s0 : await Search.section(s0), warn = Sources.editor(s.page.slug, ''), a = step(s, -1), b = step(s, 1), jump = x => () => { stack.pop(); const c = stack[stack.length - 1]; if (c?.page && c.page !== x.page) stack.pop(); openSec(x); }, label = labelOf(s);
      const over = []; for (let i = s.i - 1; i >= s.page.s0 && !Search.S[i].n; i--) { const o = await Search.section(Search.S[i]); if (o.head) over.unshift(h('p.lab', null, headOf(o, true))); }   // headings that stand alone just above this one
      // the notes before and after: in the same chapter their verse, or else the name of the chapter. Always one line
      const near = async (x, word) => { if (!x) return h('span'); const t = x.page !== s.page ? pageName(x.page) : x.v1 ? verses(x.v2 > x.v1 ? `${x.v1}–${x.v2}` : x.v1 + '') : titleOf(await Search.section(x)).t.replace(/^(Vulgate Text):.*/, '$1'), e = h('button.b.' + word.toLowerCase(), { onclick: jump(x) }, h('span', null, t)); e.setAttribute('aria-label', `${word}: ${x.page !== s.page || x.v1 ? Search.ref(x) : t}`); return e; }, nav = [await near(a, 'Before'), await near(b, 'Next')];
      v.s = s; v.pos = pos; return [...over, h('h2.ct', null, pageName(s.page)), h('p.vs', null, label), h('div.links', null, h('button', { onclick: () => stack[stack.length - 2]?.page === s.page ? $('back').click() : (stack.pop(), openPage(s.page)) }, 'Whole chapter'), before), warn && h('p.note', null, warn), filled(s.page),
        ...s.paras.map((t, i) => { const q = s.p0 + i, aim = q === p, d = h('div.para' + (aim ? '.aim' : ''), null, short(t, !i, new RegExp(`^Verse ${s.v1}(?!\\d)`).test(label) && s.v1)); d.append(more(d, q, t, s, i)); return d; }),
        h('div.nav', null, nav)].filter(Boolean);
    }, false, { note: true });
  }
  // A Bible verse: Lapide's own note on it, and the verse itself in the Douay-Rheims Bible
  async function openVerse(b) {
    await ready; const at = b.alts.map(a => ({ ...a, s: Search.verse(a.book, a.ch, a.v), name: `${a.book} ${a.ch}${a.v ? ':' + a.v : ''}` }));
    const bible = a => h('div.act', null, out(a.douay, `Read ${a.book} ${a.ch} in the Bible (Douay-Rheims)`));
    if (at.length === 1 && at[0].s) { const a = out(at[0].douay, 'Bible text'); a.setAttribute('aria-label', `Read ${at[0].book} ${at[0].ch} in the Bible (Douay-Rheims)`); return openSec(at[0].s, undefined, a); }
    view(b.label, () => [at.length > 1 ? h('p.msg', null, 'Older Bibles call the two books of Samuel 1 and 2 Kings, so this can mean either of these. Open both and compare.') : null, ...at.flatMap(a => [h('h2', null, a.name), bible(a), a.s ? h('button.b', { onclick: () => openSec(a.s) }, 'Read Lapide on this verse') : h('p.msg', null, ['Psalm', 'Job'].includes(a.book) ? `Lapide wrote no commentary on ${a.book === 'Job' ? 'Job' : 'the Psalms'}.${a.book === 'Psalm' && a.ch > 8 && a.ch < 148 ? ' He counts the Psalms as the Latin Bible does, so most modern Bibles number this one higher by one.' : ''}` : 'Lapide has no separate note on this verse.')])].filter(Boolean));
  }

  // ---- the filters
  function refresh() { const k = [st.key, st.filter, st.sort, st.books].join('/'); if (list.key !== k) { list.key = k; list(); } }
  $('sort').onchange = e => { st.sort = e.target.value; refresh(); };
  function forClaude(p, s, terms) {
    const t = s.paras[p - s.p0]; let x = t; if (t.length > 2600) { const m = Search.marks(t, terms, st.near)[0] || [0], a = Math.max(0, m[0] - 1000); x = (a ? '…' : '') + t.slice(a, a + 2500) + '…'; }
    return `[P${p}] ${Search.ref(s)}${links?.has(p) ? ' (may link the Testaments)' : ''}${Sources.editor(s.page.slug, t) ? ' (may include a later editor\'s words)' : ''}\n${x}`;
  }
  const copier = (text, src) => async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(text.replace(/\[(P\d+(?:\s*[,;]\s*P?\d+)*)\]/g, (m, a) => '(' + a.match(/\d+/g).filter(x => src.has(+x)).map(x => { const { s, ref } = src.get(+x); return `${ref}, ${linkTo(s, x - s.p0)}`; }).join('; ') + ')').replace(/^## /gm, '')); b.textContent = 'Copied'; } catch { b.textContent = 'Copying is not allowed here'; } };

  // ---- a question in plain words
  let qjob = null, last = null;
  const STOP = new Set('what why how who whom whose when where which that this these those there their them they with from about into have does lapide cornelius bible says said tell show explain write wrote think thinks thought person people someone would could should must when will your mine were been being very just only also than then feel nothing something anything good like much many really thing things make made know want need'.split(' '));
  const PLAN = (q, prev) => `You help a reader find passages in the English translation of Cornelius a Lapide's 17th-century Catholic Bible commentaries (every book except Job and Psalms). The search finds exact words, so you turn the reader's question into the words such a commentary uses.
${prev ? `\nThe question before this one was: "${prev.q}". Use it only if the new question refers back to it.\n` : ''}
The question: "${q}"

Answer with JSON only:
{"subject":["4 to 10 English words or short phrases of 1 to 4 words that name what the question is about: the usual word first, then older words, theological terms, names of persons, rites or images"],"angle":["4 to 12 words for what is being asked about it, the views it may touch, and its opposites"],"verses":["4 to 8 Bible verses whose commentary would answer it, written like Matthew 19:24"],"danger":false}
Leave out words so general that most uses would be about something else. If the question is in another language, translate its idea. Set "danger" to true only if the reader seems to be thinking of harming themselves or someone else, or to be in danger now.`;
  const REPLY = (q, prev) => `A reader asks a question about Cornelius a Lapide's Bible commentaries (about 1600 to 1637, in an English translation). Answer it only from the passages below.
${prev ? `\nThe question before this one was: "${prev.q}". Your answer began: "${prev.text.slice(0, 500)}". Use this only if the new question refers back to it.\n` : ''}
The question: "${q}"

${VOICE} If the passages do not answer the question, or answer only part of it, say so plainly in the first section and give the nearest thing they do say. Do not fill gaps from your own knowledge. If he reports several opinions, say which one he takes. Give his teaching as his, not as advice from you. Write in the language of the question. If that is not English, give his words by their sense, without quotation marks.

Shape, with headings starting "## " in the language of the question:
## Answer
2 to 5 sentences that answer the question directly.
## What he says
3 to 7 bullets starting with "- ", each one point, the strongest first.
## Old and New Testament
1 to 4 bullets on where he joins the two on this matter. Leave this section out if the passages do not.
After every claim, also in the first section, put the tag of the passage it comes from, such as [P123], copied exactly from the text. Never write a Bible reference by hand for where Lapide says something: the tag is the reference. In English, quote only word for word, in double quotes, under 20 words.

THE PASSAGES, each starting with its tag:
`;
  async function answer(q, saved) {
    await ready; if (qjob) qjob.abort(); const ctl = qjob = new AbortController(), prev = st.ask ? last : null;
    Object.assign(st, { q, terms: [], more: [], near: false, filter: 'all', books: [], sort: 'best', ask: true }); score = null; used = new Set(); addsShow(false);
    const box = h('div'), line = h('p', null, 'Finding the right words…'), bar = h('progress', { max: 1, value: .05 }), text = h('div'), live = () => qjob === ctl && !ctl.signal.aborted;
    $('ans').replaceChildren(h('h2', { dir: 'auto' }, q), box); $('ans').hidden = false; await show(true); hits = new Map(); $('list').replaceChildren(); $('mw').hidden = true; addsShow(false);
    const old = saved || (store.get('lapide-answers') || []).find(x => x?.q === q), wait = () => box.replaceChildren(h('div.sum', null, line, bar, text, h('button.b', { onclick: () => { ctl.abort(); fail({ code: 'stopped' }); } }, 'Stop')));
    const lists = async (subject, angle, verses) => {   // fills the list under the answer
      const vs = verses.flatMap(x => { const r = Sources.verse(String(x)); return r ? r.alts.map(y => Search.verse(y.book, y.ch, y.v)).filter(Boolean) : []; }), r = await Search.pick(subject, angle, vs); if (!live()) return null;
      const good = r.by.filter(x => x.n).map(x => x.term); score = r.score; used = new Set(r.top); st.terms = good; return r;
    };
    const fail = async e => {
      if (qjob !== ctl) return; const words = [...new Set(Search.tokens(q).filter(x => x.n > 3 && !STOP.has(q.substr(x.i, x.n).toLowerCase())).map(x => q.substr(x.i, x.n)))].slice(0, 6);
      box.replaceChildren(h('p.note', null, e?.code === 'stopped' ? 'Stopped.' : e?.code === 'none' ? 'Questions need Claude. Open this app from your Claude app while signed in.' : e?.code === 'empty' ? 'No passage in the book was found for this question. Try asking it in other words.' : why(e).replace('Tap to try again', 'Try again below').replace('Summaries are', 'Claude is')), h('button.b', { onclick: () => answer(q) }, 'Ask again'));
      if (!st.terms.length && words.length) st.terms = words; if (st.terms.length) await show();
    };
    try {
      let plan, body, ids;
      if (old) { plan = old.plan; body = old.text; ids = old.ids; }
      wait(); if (!old) { await Promise.race([askReady, new Promise(r => setTimeout(r, 20000))]); if (!ask) throw { code: 'none' };
        const v = await ask.json(PLAN(q, prev), { signal: ctl.signal, modelTier: 'default' }), clean = (l, n) => [...new Set((Array.isArray(l) ? l : []).filter(x => typeof x === 'string' && x.length < 60 && Search.tokens(x).length).map(x => x.replace(/["“”*|]/g, '').trim().toLowerCase()))].slice(0, n);
        plan = { subject: clean(v?.subject, 10), angle: clean(v?.angle, 12), verses: clean(v?.verses, 8), danger: v?.danger === true }; if (!plan.subject.length) throw { code: 'empty' };
      }
      if (!live()) return;
      if (plan.danger) { box.replaceChildren(h('div.sum', null, h('p', null, 'This sounds serious, and a book is not the right place to turn with it. Please talk to someone now: a person you trust, a doctor, a priest, or the emergency number where you live. If there is danger at this moment, call that number first.'))); return; }
      line.textContent = 'Looking through the book…'; bar.value = .3; const r = await lists(plan.subject, plan.angle, plan.verses); if (!r) return; if (!r.top.length) throw { code: 'empty' };
      const src = new Map(), entries = []; links = links || await Search.testaments(); let size = 0; const take = ids || r.top, terms = [...plan.subject, ...plan.angle];
      for (const p of take) { const s = await Search.section(Search.secAt(p)); if (!live()) return; const e = forClaude(p, s, terms); if (!ids && size + e.length > 62000) break; size += e.length; src.set(p, { t: s.paras[p - s.p0], ref: Search.ref(s), s }); entries.push([p, e]); bar.value = .3 + .3 * entries.length / take.length; }
      used = new Set(src.keys()); show();
      if (!old) {
        line.textContent = `Reading ${plural(src.size, 'passage')} and writing the answer…`; bar.value = .65; entries.sort((a, b) => a[0] - b[0]);
        const w = await ask(REPLY(q, prev) + entries.map(x => x[1]).join('\n\n'), { signal: ctl.signal, modelTier: 'complex', onText: x => { if (live()) text.replaceChildren(...render(x.text, src)); } }); if (!live()) return; body = w.text;
        store.set('lapide-answers', [{ q, plan, text: body, ids: [...src.keys()] }, ...(store.get('lapide-answers') || []).filter(x => x?.q && x.q !== q)].slice(0, 10));
      }
      last = { q, text: body }; const exact = (await Search.any([q.replace(/[?؟!.]+\s*$/, '')], false)).hits.size;
      box.replaceChildren(h('div.sum', null, ...render(body, src), h('p.lab', null, `Claude read ${plural(src.size, 'passage')} and wrote this from them alone. Dotted words are not word for word in the text. Tap a reference to check it.`), h('div.row', null, h('button.b', { onclick: copier(body, src) }, 'Copy with links'), h('button.b', { onclick: () => { store.set('lapide-answers', (store.get('lapide-answers') || []).filter(x => x?.q !== q)); answer(q); } }, 'Ask again'), exact ? h('button.b', { onclick: () => search(q, [q.replace(/[?؟!.]+\s*$/, '')], []) }, `Search these exact words: ${n(exact)}`) : null)));
    } catch (e) { if (qjob === ctl && !ctl.signal.aborted) fail(e); }
  }

  // The answer as headings, bullets and links. Tags become links, quotes are checked against the passages.
  function render(text, src) {
    const flat = x => x.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), whole = src.flat_ = src.flat_ || [...src.values()].map(x => flat(x.t)).join(' | ');
    const inline = t => { const a = []; let i = 0; for (const m of t.matchAll(/\[(P\d+(?:\s*[,;]\s*P?\d+)*)\]|["“]([^"”]{12,300})["”]|\*\*([^*]+)\*\*/g)) { a.push(t.slice(i, m.index)); i = m.index + m[0].length;
      if (m[1]) m[1].match(/\d+/g).forEach(x => { const s = src.get(+x); if (s) a.push(a.at(-1)?.className === 'cite' ? ', ' : '', h('button.cite', { onclick: () => openSec(s.s, +x) }, s.ref)); }); else if (m[2]) a.push(m[2].split(/\s*(?:…|\.\.\.)\s*/).every(x => whole.includes(flat(x))) ? `“${m[2]}”` : h('span.bad', null, m[2])); else a.push(h('b', null, m[3])); } a.push(t.slice(i)); return a; };
    const res = []; let ul = null; for (const l of text.split('\n')) { const t = l.trim(); if (!t) continue; if (/^#+ /.test(t)) { ul = null; res.push(h('h5', { dir: 'auto' }, t.replace(/^#+ /, ''))); } else if (/^[-*•] /.test(t)) { if (!ul) res.push(ul = h('ul', { dir: 'auto' })); ul.append(h('li', { dir: 'auto' }, inline(t.slice(2)))); } else { ul = null; res.push(h('p', { dir: 'auto' }, inline(t))); } } return res;
  }

  // ---- keep the place when a new version of the app loads
  const hot = window.claude?.hot; hot?.snapshot(() => ({ v: 1, st: { ...st, by: undefined }, draft: $('q').value, question: $('aq').value, book: picked }));
  const boot = d => { if (d?.book >= 0) { picked = d.book; if (!$('mb').disabled) choose(picked); } if (d?.st?.ask && d.st.q) { const old = (store.get('lapide-answers') || []).find(x => x?.q === d.st.q); if (old) answer(d.st.q, old); else $('aq').value = d.st.q; } else if (d?.st?.terms?.length) { Object.assign(st, d.st); show(true); } else if (d?.draft) $('q').value = d.draft; if (d?.question) { $('aq').value = d.question; $('askbox').hidden && askShow(true); } };
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
  function fromLink() {
    const m = /^#([\w-]+)\/(\d+)\/(\d+)\/(.+)$/.exec(location.hash); if (!m) return; history.replaceState(history.state, '', location.pathname + location.search);
    let ref; try { ref = decodeURIComponent(m[4]).replace(/_/g, ' '); } catch { return; } openPlace({ slug: m[1], n: +m[2], i: +m[3], f: 0, ref });
  }
  fromLink(); addEventListener('hashchange', fromLink);
  steps = history.state?.d || 0; sync();   // after a reload the app is at home again, the old steps go
}
