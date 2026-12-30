// Word search over the commentary. Works in the page and in Node (for tests).
// Same rules as the lapide-search skill: words are reduced to their stem, a phrase must stand together.
const Search = (() => {
  // ---- Porter stemmer, as used to build the index
  const V = (w, i) => { const c = w[i]; return 'aeiou'.includes(c) || (c === 'y' && i > 0 && !V(w, i - 1)); };
  const m = w => { let n = 0, i = 0; const L = w.length; while (i < L && !V(w, i)) i++; while (i < L) { while (i < L && V(w, i)) i++; if (i >= L) break; n++; while (i < L && !V(w, i)) i++; } return n; };
  const hasV = w => { for (let i = 0; i < w.length; i++) if (V(w, i)) return true; return false; };
  const dbl = w => { const n = w.length; return n > 1 && w[n - 1] === w[n - 2] && !V(w, n - 1); };
  const cvc = w => { const n = w.length; return n > 2 && !V(w, n - 1) && V(w, n - 2) && !V(w, n - 3) && !'wxy'.includes(w[n - 1]); };
  const S2 = { ational: 'ate', tional: 'tion', enci: 'ence', anci: 'ance', izer: 'ize', logi: 'log', bli: 'ble', alli: 'al', entli: 'ent', eli: 'e', ousli: 'ous', ization: 'ize', ation: 'ate', ator: 'ate', alism: 'al', iveness: 'ive', fulness: 'ful', ousness: 'ous', aliti: 'al', iviti: 'ive', biliti: 'ble' };
  const S3 = { icate: 'ic', ative: '', alize: 'al', iciti: 'ic', ical: 'ic', ful: '', ness: '' };
  const S4 = ['al', 'ance', 'ence', 'er', 'ic', 'able', 'ible', 'ant', 'ement', 'ment', 'ent', 'ion', 'ou', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize'].sort((a, b) => b.length - a.length);
  const longest = (w, t) => Object.keys(t).filter(k => w.endsWith(k)).sort((a, b) => b.length - a.length)[0];
  const memo = new Map();
  function stem(w) {
    if (w.length < 3 || w.length > 64) return w;
    let r = memo.get(w); if (r !== undefined) return r;
    const o = w;
    if (w.endsWith('sses')) w = w.slice(0, -2); else if (w.endsWith('ies')) w = w.slice(0, -2); else if (w.endsWith('ss')) { } else if (w.endsWith('s')) w = w.slice(0, -1);
    let again = false;
    if (w.endsWith('eed')) { if (m(w.slice(0, -3)) > 0) w = w.slice(0, -1); }
    else if (w.endsWith('ed') && hasV(w.slice(0, -2))) { w = w.slice(0, -2); again = true; }
    else if (w.endsWith('ing') && hasV(w.slice(0, -3))) { w = w.slice(0, -3); again = true; }
    if (again) { if (/(at|bl|iz)$/.test(w)) w += 'e'; else if (dbl(w) && !'lsz'.includes(w[w.length - 1])) w = w.slice(0, -1); else if (m(w) === 1 && cvc(w)) w += 'e'; }
    if (w.endsWith('y') && hasV(w.slice(0, -1))) w = w.slice(0, -1) + 'i';
    let k = longest(w, S2); if (k && m(w.slice(0, -k.length)) > 0) w = w.slice(0, -k.length) + S2[k];
    k = longest(w, S3); if (k && m(w.slice(0, -k.length)) > 0) w = w.slice(0, -k.length) + S3[k];
    k = S4.find(x => w.endsWith(x)); if (k) { const b = w.slice(0, -k.length); if (m(b) > 1 && (k !== 'ion' || /[st]$/.test(b))) w = b; }
    if (w.endsWith('e')) { const b = w.slice(0, -1), n = m(b); if (n > 1 || (n === 1 && !cvc(b))) w = b; }
    if (w.endsWith('ll') && m(w.slice(0, -1)) > 1) w = w.slice(0, -1);
    memo.set(o, w); return w;
  }
  let get, M, X, N; const cuts = [];
  const WORD = /[\p{L}\p{N}\p{Co}]+(?:\p{M}+[\p{L}\p{N}\p{Co}]*)*/gu;
  const fold = w => { w = w.toLowerCase(); return /[^\x00-\x7f]/.test(w) ? [...w].map(c => /\p{Script=Latin}/u.test(c) ? c.normalize('NFD').replace(/\p{M}+/gu, '') : c === 'ς' ? 'σ' : c).join('').replace(/\p{M}+/gu, '') : w; };
  const tokens = s => { const a = []; for (const x of s.matchAll(WORD)) { const w = fold(x[0]), s = stem(w), e = M && M.exact[w]; a.push({ t: e ? '=' + e : s, s, i: x.index, n: x[0].length }); } return a; };   // t: what to look for, s: its stem

  // ---- data
  const shards = new Map(), files = new Map(), lists = new Map();
  let pageOf, secOf, secFirst, P = [], S = [];
  async function init(loader) {
    get = loader; M = await get('meta.json');
    // new.json names the chapters completed from the Latin (d = the day). A chapter that also has its sections there (s) stands in a file of its own (n/) and takes the place of the one in t/.
    // All later paragraphs move up, so the numbers of the main index are shifted while reading it (see base).
    try { N = await get('new.json'); } catch { N = { pages: {} }; }
    let para = 1, was = 1, so = 0; secFirst = [];
    M.pages.forEach((p, pi) => {
      const [slug, book, ch, title, file, f0] = p, nd = N.pages[slug], nw = nd && nd.s ? nd : null, f = nw ? nw.s : f0; const pg = { i: pi, slug, book, ch, title, file: nw ? 'n/' + slug : 't/' + file, s0: S.length, done: nd && nd.d }; P.push(pg);
      let len = 0; for (let j = 3; j < f0.length; j += 5) len += f0[j]; if (nw) { cuts.push({ a: was, b: was + len, p0: para, s: so, e: so + f0.length / 5, s0: S.length }); }
      for (let j = 0; j < f.length; j += 5) { S.push({ i: S.length, o: nw ? j / 5 + 1 : so + j / 5 + 1, page: pg, v1: f[j], v2: f[j + 1], inh: f[j + 2] & 1, scr: f[j + 2] >> 1, n: f[j + 3], words: f[j + 4], p0: para }); secFirst.push(para); para += f[j + 3]; }
      pg.s1 = S.length; was += len; so += f0.length / 5; if (nw) Object.assign(cuts[cuts.length - 1], { d: para - was, ds: S.length - so, n: para - cuts[cuts.length - 1].p0 });
    });
    M.count = para - 1; return M;
  }
  const secAt = p => { let a = 0, b = S.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (secFirst[c] <= p) a = c; else b = c - 1; } while (S[a].n === 0) a--; return S[a]; };
  const shardNo = t => { const w = M.words; let a = 0, b = w.length - 1; const lt = (x, y) => cmp(x, y) <= 0; while (a < b) { const c = (a + b + 1) >> 1; if (lt(w[c], t)) a = c; else b = c - 1; } return a; };
  const enc = new TextEncoder(); const cmp = (x, y) => { const a = enc.encode(x), b = enc.encode(y); for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
  const once = (map, k, f) => { if (!map.has(k)) { const p = f(); map.set(k, p); p.catch(() => map.delete(k)); } return map.get(k); };
  const shard = n => once(shards, n, () => get(`w/${n}.json`));
  const bin = s => { if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64'); const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  // number in the main files -> number now, for paragraphs (a, b, d) or sections (s, e, ds); -1 when a new chapter has replaced it. Call with rising numbers.
  const base = (from, to, by) => { let k = 0, d = 0; return x => { while (k < cuts.length && x >= cuts[k][from]) d = cuts[k++][by]; return k && x < cuts[k - 1][to] ? -1 : x + d; }; };
  let NI; const newIndex = async () => cuts.length ? NI = NI || await get('n/index.json') : {};
  function* posts(s) { const a = bin(s); let i = 0, d = 0; const v = () => { let n = 0, k = 0, b; do { b = a[i++]; n |= (b & 127) << k; k += 7; } while (b & 128); return n; }; while (i < a.length) { d += v(); const c = v(), pos = new Array(c); let q = 0; for (let j = 0; j < c; j++) pos[j] = q += v(); yield [d, pos]; } }
  const list = t => once(lists, t, async () => {     // Map paragraph -> positions
    const s = t[0] === '=' ? (X = X || await get('x.json'))[t.slice(1)] : (await shard(shardNo(t)))[t], r = new Map(), extra = (await newIndex())[t], at = base('a', 'b', 'd');
    if (extra) { let c = 0, off = 0; for (const [doc, pos] of posts(extra)) { while (doc >= off + cuts[c].n) off += cuts[c++].n; r.set(cuts[c].p0 + doc - off, pos); } }
    if (!s) return r;
    for (const [d, pos] of posts(s)) { const now = at(d); if (now > 0) r.set(now, pos); }
    return r;
  });
  // One phrase: Map paragraph -> times. near = words may stand up to 8 words apart, in any order
  async function phrase(text, near) {
    const star = /\*\s*$/.test(text), ts = tokens(text).map(x => x.t); if (!ts.length) return new Map();
    if (star && ts.length === 1) {
      const raw = fold(text.replace(/\*/g, '').trim()), out = new Map(), seen = new Set(); let n = shardNo(raw); const take = async t => { if (seen.has(t)) return; seen.add(t); for (const [p, q] of await list(t)) out.set(p, (out.get(p) || 0) + q.length); };
      for (; n < M.words.length; n++) { if (n > shardNo(raw) && !M.words[n].startsWith(raw)) break; for (const t in await shard(n)) if (t.startsWith(raw)) await take(t); }
      for (const t in await newIndex()) if (t.startsWith(raw)) await take(t);
      return out;
    }
    const L = await Promise.all(ts.map(list)), out = new Map();
    const small = L.reduce((a, b, i) => b.size < L[a].size ? i : a, 0);
    for (const p of L[small].keys()) {
      const q = L.map(l => l.get(p)); if (q.some(x => !x)) continue;
      let c = 0;
      if (ts.length === 1) c = q[0].length;
      else if (!near) { const sets = q.map(x => new Set(x)); let end = -1; for (const s of q[0]) if (s > end && sets.every((z, i) => z.has(s + i))) { c++; end = s + ts.length - 1; } }
      else { let end = -1; for (const s of q[small]) if (s > end && q.every(x => x.some(y => Math.abs(y - s) <= 8))) { c++; end = s; } }
      if (c) out.set(p, c);
    }
    return out;
  }
  // Any of the phrases. Returns {hits: Map paragraph -> times, by: [{term, paragraphs}]}
  async function any(terms, near) {
    const rs = await Promise.all(terms.map(t => phrase(t, near))), hits = new Map();
    rs.forEach(r => { for (const [p, c] of r) hits.set(p, (hits.get(p) || 0) + c); });
    return { hits, by: terms.map((t, i) => ({ term: t, n: rs[i].size })) };
  }
  const LINK = ['allegor*', 'type', 'typical', 'typify', 'antityp*', 'prefigur*', 'foreshadow*', 'figure', 'foretold', 'foretell'];   // words he uses where he joins the two Testaments
  // A passage counts when it, or the one right before or after it in the same note, uses such a word
  const testaments = () => any(LINK, false).then(r => { const out = new Set(r.hits.keys()); for (const p of r.hits.keys()) { const s = secAt(p); if (p > s.p0) out.add(p - 1); if (p + 1 < s.p0 + s.n) out.add(p + 1); } return out; });
  const text = f => { const r = once(files, f, () => get(f + '.json')); files.delete(f); files.set(f, r); if (files.size > 70) files.delete(files.keys().next().value); return r; };
  // The section a paragraph stands in, with its words
  async function section(s) { const f = await text(s.page.file); const r = f.find(x => x[0] === s.o); return { ...s, anchor: r[1], head: r[2], paras: r[3] }; }
  // The note on a verse: the narrowest section of that chapter that covers it
  function verse(bk, ch, v) {
    const ps = P.filter(p => M.books[p.book] === bk && p.ch === ch); let best = null;
    for (const p of ps) for (let i = p.s0; i < p.s1; i++) { const s = S[i]; if (s.scr || !s.n) continue; if (!v) return s; if (s.v1 && s.v1 <= v && v <= s.v2) { const w = (s.v2 - s.v1) * 10 + s.inh; if (!best || w < best.w) best = { s, w }; } }
    return best && best.s;
  }
  // ---- how the words of the Bible look. The book prints them in capitals. On the screen they stand in normal letters, gold, and red where Christ speaks. Only the look changes: every letter stays at its place, so that marks, links and bookmarks fit
  // Cuts the Bible text at its verse numbers: [verse, from, to]
  function cut(t) {
    const re = /(?<![\d:,.])(?<![\p{L}\d])(\d{1,3})(?!\d)[.,:;)]? ?(?=[«"“‘('\[]*\p{L})/gu, at = []; let n = 0, m;
    while ((m = re.exec(t))) { const k = +m[1]; if ((n < k && k <= n + 8) || (!n && k <= 200 && !at.length)) { at.push([k, m.index, re.lastIndex]); n = k; } }
    const out = at.map(([k, , b], i) => [k, b, at[i + 1] ? at[i + 1][1] : t.length]); if (at.length && at[0][0] !== 1 && t.slice(0, at[0][1]).trim()) out.unshift([1, 0, at[0][1]]); return out;
  }
  // red.json: the verses that Christ speaks, whole ("3-48") or in part ("first words|last words"; without the bar to the end of the verse)
  let RED, NAMES; const load = async () => { const [r, n] = await Promise.all([RED || get('red.json').catch(() => 0), NAMES || get('names.json').catch(() => 0)]); RED = r; NAMES = typeof n === 'string' ? new Set(n.split(' ')) : n; };
  function redIn(p, v, t) {
    const r = RED && RED[p.slug]; if (!r) return []; if (r.all.split(' ').some(x => { const [a, b = a] = x.split('-'); return +a <= v && v <= +b; })) return [[0, t.length]];
    return (r.part[v] || []).map(x => { const [a, z] = x.split('|'), i = t.indexOf(a), j = z ? t.indexOf(z, i) : 0; return i < 0 || j < 0 ? null : [i, z ? j + z.length : t.length]; }).filter(Boolean);
  }
  const LETTERS = /\p{L}+(?:['’]\p{L}+)*/gu, SAME = { thou: 'you', thee: 'you', ye: 'you', thy: 'your', thine: 'your', hath: 'has', hast: 'has', have: 'has', saith: 'said', says: 'said', art: 'are', shalt: 'shall', unto: 'to', doth: 'does' }, stemmed = w => { w = w.toLowerCase().replace(/['’]s$/, ''); return (SAME[w] || w).slice(0, 5); }, up1 = w => w[0].toUpperCase() + w.slice(1);
  // The verses of a chapter as words: how each is written, whether it begins a sentence, whether Christ speaks it
  const own = new Map(), chapter = p => once(own, p, async () => {
    await load(); const vs = new Map(); for (let i = p.s0; i < p.s1; i++) if (S[i].scr) for (const t of (await section(S[i])).paras) for (const [v, a, b] of cut(t)) {
      if (vs.has(v)) continue; const x = t.slice(a, b), red = redIn(p, v, x); let m; const l = []; LETTERS.lastIndex = 0; while ((m = LETTERS.exec(x))) l.push({ w: m[0], k: stemmed(m[0]), first: /(?:^|[.?!:]["”’)]*\s+)["“‘(]*$/.test(x.slice(Math.max(0, m.index - 6), m.index)), red: red.some(([c, d]) => c <= m.index && m.index < d) }); vs.set(v, l);
    } return vs;
  });
  // Which word of the Bible text each word of the note stands for: the longest row of equal words, best where they stand together
  function align(a, b) {
    const n = a.length, m = b.length, z = () => Array.from({ length: n + 2 }, () => new Uint16Array(m + 2)), d = z(), e = z();
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) { if (a[i].k === b[j].k) e[i][j] = 2 + Math.max(d[i + 1][j + 1], e[i + 1][j + 1] && e[i + 1][j + 1] + 1); d[i][j] = Math.max(e[i][j], d[i + 1][j], d[i][j + 1]); }
    const out = Array(n).fill(null); let on = false;
    for (let i = 0, j = 0; i < n && j < m;) if (e[i][j] && (on || e[i][j] === d[i][j])) { out[i] = b[j]; on = e[i + 1][j + 1] && e[i][j] === 3 + e[i + 1][j + 1]; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++;
    return out;
  }
  const LITTLE = new Set('the and of to in a that he his is for they them their you your i me my it with be shall will have him not was all from thou thee thy which who as but on by are unto upon this were had out up when there'.split(' ').map(w => w.slice(0, 5)));
  const fits = (a, b) => { const w = a.filter(x => !LITTLE.has(x.k)), l = w.length > 1 ? w : a, g = new Set(b.map(x => x.k)); return l.filter(x => g.has(x.k)).length / Math.max(1, l.length); };
  const NUMERAL = /^(?=[IVXLCDM])M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/, KEEP = new Set(['SS', 'YHWH', 'INRI', 'JHVH', 'IHS', 'AD', 'BC', 'MS', 'MSS', 'LXX', 'AV', 'RV', 'DD']);
  const LATIN = new Set('et est non qui quia autem ego vobis tuum tuo ejus eum cum sed in te estis sunt haec hoc ergo si ut ad quod meum'.split(' ').filter(w => w !== 'in')), LATINNAMES = new Set('deus dei deum deo dominus domine domino domini jesus jesum christus christum petrus petro hierosolymam israel moyses david abraham joannes maria'.split(' '));
  // A row of words in capitals, with what stands between them
  const CAPS = /(?<![\p{L}\p{N}'’])\p{Script=Latin}+(?:['’]\p{Script=Latin}+)*(?![\p{L}])/gu;
  function rows(t) {
    const out = []; let m, r = null; CAPS.lastIndex = 0;
    while ((m = CAPS.exec(t))) {
      if (m[0] !== m[0].toUpperCase()) { r = null; continue; } const w = { w: m[0], a: m.index, b: m.index + m[0].length, k: stemmed(m[0]) };
      if (r && /^[\s,;:.!?'’"“”‘\-–]*$/.test(t.slice(r.at(-1).b, w.a))) r.push(w); else out.push(r = [w]);
    }
    const real = w => w.w.length > 1 && !NUMERAL.test(w.w) && !KEEP.has(w.w); return out.map(r => { while (r.length > 1 && !real(r.at(-1)) && !/^[IO]$/.test(r.at(-1).w)) r.pop(); return r; }).filter(r => r.some(real));
  }
  // A paragraph as it stands on the screen: { t, gold: [from, to, red] }
  async function look(s, i) {
    const t = s.paras[i], p = s.page, vs = await (p.ch ? chapter(p) : load().then(() => new Map())).catch(() => new Map()), gold = []; let x = t;
    if (s.scr) { for (const [v, a, b] of cut(t)) { let at = a; for (const [c, d] of redIn(p, v, t.slice(a, b))) { if (a + c > at) gold.push([at, a + c, false]); gold.push([a + c, a + d, true]); at = a + d; } if (at < b) gold.push([at, b, false]); } if (!gold.length) gold.push([0, t.length, false]); }
    const mine = []; for (let v = s.v1; v && v <= s.v2; v++) mine.push(...(vs.get(v) || []));
    let rs = rows(t), caps = rs.length > 0;
    // some books print the words of the Bible in normal letters: at the head of a paragraph, up to the dash
    if (!caps && !s.scr && mine.length) { const e = /\s*(?:—|--)/.exec(t.slice(0, 320)); if (e) { let m; const l = []; LETTERS.lastIndex = 0; const h = t.slice(0, e.index).replace(/\([^)]*\)/g, y => ' '.repeat(y.length)); while ((m = LETTERS.exec(h))) l.push({ w: m[0], a: m.index, b: m.index + m[0].length, k: stemmed(m[0]) }); if (l.length > 2 && fits(l, mine) >= .8 && align(l, mine).filter(Boolean).length / l.length >= .7) { const g = [[l[0]]]; for (const w of l.slice(1)) /\S*\(/.test(t.slice(g.at(-1).at(-1).b, w.a)) ? g.push([w]) : g.at(-1).push(w); rs = g; if (l.length > 3 && l.filter(w => /^\p{Lu}/u.test(w.w)).length > .7 * l.length) caps = true; } } }   // Every Word With a Capital counts as capitals
    const all = rs.flat(); if (!all.length) return { t, gold };
    // the verse itself, or another verse of the chapter that fits clearly better: for the whole paragraph, then for each row
    const best = (l, now, f = fits(l, now)) => { if (f < .5) { f = .7; for (const x of vs.values()) { const g = fits(l, x); if (g > f) { f = g; now = x; } } } return now; }, text0 = best(all, mine);
    let to = align(all, text0), k = 0;
    for (const r of rs) {
      const real = r.filter(w => w.w.length > 1), text = real.length > 3 ? best(r, text0) : text0, hit = text === text0 ? to.slice(k, k + r.length) : align(r, text), latin = r.filter(w => LATIN.has(w.w.toLowerCase())).length > (r.length > 5 ? 1 : 0); k += r.length;
      if (caps) r.forEach((w, j) => {
        if ((KEEP.has(w.w) && !(latin && w.w === 'AD')) || (w.w.length > 1 && NUMERAL.test(w.w) && !(hit[j] && hit[j].w !== w.w))) return; const low = w.w.toLowerCase(), h = hit[j], pre = t.slice(Math.max(0, w.a - 8), w.a), start = !w.a || /(?:^|[.?!]["”’)]*\s+)(?:\d+\.?\s+)?["“‘(]*$/.test(pre) || /^\s*(?:\d+\.?,?\s+)?["“‘(]*$/.test(t.slice(0, w.a));
        const said = /:\s*["“‘]?$/.test(pre) && ((h && h.first && /^\p{Lu}/u.test(h.w)) || /(?:sa(?:id|ying|ith|ys)|answer\p{L}*|cried|written|dicens|di[cx]it)\b[^.:;]{0,40}:\s*["“‘]?$/iu.test(t.slice(Math.max(0, w.a - 70), w.a))), known = (latin ? LATINNAMES : NAMES || LATINNAMES).has(low.replace(/['’]s$/, '')); let y = low;
        if (low === 'i' || low === 'o' || start || said) y = up1(low); else if (h && !h.first && h.w.toLowerCase() === low && !(h.w === h.w.toUpperCase() && h.w.length > 1)) y = h.w; else if (known) y = up1(low);
        if (/^i['’]/.test(y)) y = up1(y); x = x.slice(0, w.a) + y + x.slice(w.b);
      });
      if (s.scr || (caps && real.length < 2 && !hit.some((h, j) => h && r[j].w.length > 1))) continue;
      // red or gold, word by word: a word that the Bible text has otherwise goes with the word before it
      let red = null, from = r[0].a, big = false; hit.forEach((h, j) => { if (!h || latin) return; if (red !== null && h.red !== red) { if (big) { gold.push([from, r[j].a, red]); from = r[j].a; } big = false; } red = h.red; big ||= !LITTLE.has(r[j].k); }); const much = text.filter(w => w.red).length > text.length / 2; if (latin) { red = much; const c = r.findLastIndex((w, j) => j && /:\s*$/.test(t.slice(r[j - 1].b, w.a))); if (c > 0 && text.some(w => w.red) && !text.every(w => w.red)) { gold.push([from, r[c].a, false]); from = r[c].a; red = r[c - 1].w !== 'PETRUS'; } } else if (red === null) red = much; else if (r.length < 4) { const l = hit.filter((h, j) => h && !LITTLE.has(r[j].k)); if (l.length && l.every(h => h.red === l[0].red)) { if (gold.at(-1)?.[0] >= r[0].a) gold.pop(); from = r[0].a; red = l[0].red; } } gold.push([from, r.at(-1).b + (/^[.,;:!?]*[!?.]/.exec(t.slice(r.at(-1).b)) || [''])[0].length, red]);
    }
    return { t: x, gold };
  }
  // Sections whose heading holds one of the terms, for ranking
  let H; const headed = async terms => { if (!H) { H = await get('heads.json'); for (const t in H) { let n = 0; const at = base('s', 'e', 'ds'); H[t] = new Set(H[t].map(d => at(n += d)).filter(x => x >= 0)); } P.forEach(p => p.done && N.pages[p.slug].h?.forEach((x, i) => tokens(x).forEach(k => H[k.s]?.add(p.s0 + i)))); } const out = new Set(); for (const q of terms) { const ts = tokens(q).map(x => x.s).filter(t => H[t]); if (!ts.length) continue; let set = null; for (const t of ts) { const s = H[t]; set = set ? new Set([...set].filter(x => s.has(x))) : s; } set.forEach(x => out.add(x)); } return out; };
  // The best passages for a question. subject: words for what it is about. angle: words for what it asks about that.
  // verses: sections whose notes should be read as well. Rare words count more, and so do passages that hold both kinds.
  async function pick(subject, angle, verses, max = 70) {
    const sub = await Promise.all(subject.map(t => phrase(t, false))), ang = await Promise.all(angle.map(t => phrase(t, false))), head = await headed(subject);
    const hits = new Map(), a = new Map(), b = new Map(), w = l => Math.log(1e5 / Math.max(3, l.size)), add = (m, l) => { for (const [p, c] of l) m.set(p, (m.get(p) || 0) + w(l) * (1 + Math.log(c))); };
    sub.forEach(l => { add(a, l); for (const [p, c] of l) hits.set(p, (hits.get(p) || 0) + c); }); ang.forEach(l => add(b, l));
    const score = new Map(), cap = x => Math.min(x, 24), near = (m, p, s) => Math.max(p > s.p0 ? m.get(p - 1) || 0 : 0, p + 1 < s.p0 + s.n ? m.get(p + 1) || 0 : 0);
    for (const [p, x] of a) { const s = secAt(p), y = Math.max(b.get(p) || 0, near(b, p, s) / 2); score.set(p, cap(x) + cap(y) + (x && y ? 6 : 0) + (head.has(s.i) ? 6 : 0)); }
    for (const s of verses) { const ps = Array.from({ length: s.n }, (_, i) => s.p0 + i), v = p => cap(a.get(p) || 0) + cap(b.get(p) || 0); ps.map(p => [p, v(p)]).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 6).forEach(([p, x]) => score.set(p, Math.max(score.get(p) || 0, x + 14))); }
    const per = new Map(), order = [...score.keys()].sort((x, y) => score.get(y) - score.get(x) || x - y), top = [];
    for (const p of order) { const i = secAt(p).i, n = per.get(i) || 0; if (n >= 6) continue; per.set(i, n + 1); top.push(p); if (top.length >= max) break; }   // no single note may crowd out the rest
    return { hits, by: subject.map((t, i) => ({ term: t, n: sub[i].size })), score, top };
  }
  const book = s => M.books[s.page.book];
  const ref = s => !s.page.ch ? s.page.title : `${book(s)} ${s.page.ch}${s.v1 ? ':' + s.v1 + (s.v2 > s.v1 ? '-' + s.v2 : '') : ''}`;
  // [start, length] of every match in a text, to mark it
  const is = (x, t) => x.t === t || x.s === t;
  function marks(str, terms, near) {
    const tk = tokens(str), out = [];
    for (const q of terms) {
      const star = /\*\s*$/.test(q), ts = tokens(q).map(x => x.t); if (!ts.length) continue;
      if (star) { const raw = fold(q.replace(/\*/g, '').trim()); tk.forEach(x => x.s.startsWith(raw) && out.push([x.i, x.n])); continue; }
      if (near && ts.length > 1) { tk.forEach((x, i) => { if (ts.some(t => is(x, t)) && ts.every(t => tk.slice(Math.max(0, i - 8), i + 9).some(y => is(y, t)))) out.push([x.i, x.n]); }); continue; }
      for (let i = 0; i + ts.length <= tk.length; i++) if (ts.every((t, j) => is(tk[i + j], t))) { const z = tk[i + ts.length - 1]; out.push([tk[i].i, z.i + z.n - tk[i].i]); i += ts.length - 1; }
    }
    out.sort((a, b) => a[0] - b[0] || b[1] - a[1]); const r = [];
    for (const x of out) { const l = r[r.length - 1]; if (l && x[0] < l[0] + l[1]) l[1] = Math.max(l[1], x[0] + x[1] - l[0]); else r.push([...x]); } return r;
  }
  // Where a long paragraph can be divided on the screen: a list of [from, to] that together are the whole paragraph, letter for letter. Only between two sentences, best where a new point begins, if possible not inside a quotation
  const SHORT = /(?:^|[\s(\["“—])(?:Sts?|SS|chs?|chap|chaps|vv?|vers|Ps|cf|etc|Cor|Gen|Exod|Matt|Rom|Isa|Jer|pp?|nn?|q|qq|c|b|bk|lib|vol|no|nos|art|Dr|Fr|Mr|Rev|Ven|Bl|Epist|Ep|Hom|Serm|Tract|tom|fol|viz|ibid|sq|seq|ff|[A-Z]|[a-z])\.$/i;
  const POINT = /^["“(]?(?:(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth|Eleventh|Twelfth)(?:ly\b|[,:])|(?:Lastly|Finally|Moreover|Furthermore|Morally|Allegorically|Tropologically|Anagogically|Symbolically|Mystically|Note|Objection)\b|You will (?:say|ask|object)|I (?:answer|reply|respond)\b|\d{1,2}[.)] )/;
  const TURN = /^(?:Again|Hence|Therefore|Thus|But|Now|Wherefore|Accordingly|For this reason)\b/;
  function parts(t) {
    if (t.length < 700) return [[0, t.length]];
    const lem = (/^[^\p{Ll}]{6,400}?(?=\s*(?:—|--))/u.exec(t) || [''])[0].length, at = [[0, 0]]; let quote = false, depth = 0, from = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '“') quote = true; else if (c === '”') quote = false; else if (c === '"') quote = i + 1 < t.length && /\S/.test(t[i + 1]) && (!i || /[\s(\[—-]/.test(t[i - 1])); else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
      if (!/\s/.test(c) || !i || /\s/.test(t[i - 1])) continue; const m = /[.!?]["”'’)\]]{0,3}$/.exec(t.slice(Math.max(0, i - 5), i)); if (!m) continue;
      let j = i; while (j < t.length && /\s/.test(t[j])) j++; const next = t.slice(j, j + 40), last = t.slice(from, i); if (j >= t.length) break;
      if (!/^["“‘'(\[—]*\s?[\p{Lu}\d]/u.test(next) || (/^\d/.test(next) && !/^\d{1,2}[.)] /.test(next)) || SHORT.test(last) || /^\(?\d+\.$/.test(last)) continue;
      from = j; if (last.length < 25 || j < lem) continue;
      at.push([j, .15 + (quote ? .9 : 0) + (depth ? 2 : 0) - (POINT.test(next) ? .6 : TURN.test(next) ? .2 : 0)]);
    }
    at.push([t.length, 0]); const best = [0], back = [0];
    for (let k = 1; k < at.length; k++) { best[k] = Infinity; for (let i = k - 1; i >= 0; i--) { const L = at[k][0] - at[i][0], x = best[i] + at[k][1] + ((L - 450) / 450) ** 2 + (L < 190 ? 1.2 : 0); if (x < best[k]) { best[k] = x; back[k] = i; } if (L > 4000 && best[k] < Infinity) break; } }
    const r = []; for (let k = at.length - 1; k; k = back[k]) r.unshift([at[back[k]][0], at[k][0]]); return r;
  }
  // How far a typed word is from a word of the book. Mistakes people really make cost little: two letters changed about, a doubled letter, a wrong vowel, c for k
  const ear = x => x.replace(/ph/g, 'f'), CLASS = {}; ['aeiouy', 'ckqsxz', 'td', 'bp', 'vwf', 'gj', 'mn'].forEach((g, i) => [...g].forEach(c => CLASS[c] = i + 1));
  const alike = (x, y) => x === y ? 0 : CLASS[x] && CLASS[x] === CLASS[y] ? .6 : 1, lone = s => Array.from(s, (c, i) => c === s[i - 1] || c === s[i + 1] ? .4 : c === 'h' || c === ' ' || c === "'" || (c === 'e' && i === s.length - 1) ? .6 : 1);
  let r0 = new Float64Array(80), r1 = new Float64Array(80), r2 = new Float64Array(80);
  function apart(a, b, max, A1) {
    a = ear(a); b = ear(b); const A = a.length, L = b.length; if (Math.abs(A - L) > 3 || L > 70) return 9; const la = A1 || lone(a), lb = lone(b); r1[0] = 0; for (let j = 1; j <= L; j++) r1[j] = r1[j - 1] + lb[j - 1];
    for (let i = 1; i <= A; i++) {
      const x = a[i - 1], ca = la[i - 1]; let low = r2[0] = r1[0] + ca;
      for (let j = 1; j <= L; j++) {
        const y = b[j - 1]; let v = r1[j - 1] + alike(x, y), w = r1[j] + ca; if (w < v) v = w; w = r2[j - 1] + lb[j - 1]; if (w < v) v = w;
        if (i > 1 && j > 1 && x === b[j - 2] && y === a[i - 2] && (w = r0[j - 2] + .7) < v) v = w; r2[j] = v; if (v < low) low = v;
      }
      if (low > max) return 9; const t = r0; r0 = r1; r1 = r2; r2 = t;
    }
    return r1[L] + (a[0] !== b[0] ? .5 : 0);
  }
  // which letters a word has, as bits: words with too many different letters need no closer look
  const bits = w => { let m = 0; for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c; } return m; }, letters = new WeakMap();
  const ones = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24; };
  const slack = n => n < 3 ? 0 : n < 4 ? .4 : n < 5 ? .8 : n < 7 ? 1.3 : n < 9 ? 1.8 : 2.4;
  // The words of the list (small letters, the most frequent first) that a misspelled word may stand for: [place in the list, distance], the likeliest first, no two forms of one word
  function closest(q, list, many = 4) {
    const max = slack(q.length), out = [], seen = new Set(); if (!max) return out; let sets = letters.get(list); if (!sets) letters.set(list, sets = Int32Array.from(list, w => bits(ear(w)))); const e = ear(q), mine = bits(e), la = lone(e), wide = Math.floor(max / .6) * 2;
    list.forEach((w, i) => { if (Math.abs(w.length - q.length) > 4 || ones(sets[i] ^ mine) > wide) return; const d = apart(q, w, max, la); if (d <= max) out.push([i, d, d + .05 * Math.log2(i + 2)]); });
    return out.sort((x, y) => x[2] - y[2]).filter(([i]) => { const k = list[i].split(' ').map(stem).join(' '); return !seen.has(k) && seen.add(k); }).slice(0, many);
  }
  // The commonest words are not in suggest.json, so that they are not offered while typing. Inside a phrase ("free wil") they are needed
  const COMMON = 'the and of to in that is not with for from his was are this will all who which by he it as be but have has their them they him her she our your you when what where whom whose because been before after against without within into upon under over through until unto between among above also even ever every each both either neither nor only other others own same such than then there therefore these those though thus while would should could might must shall may can cannot had were how why first second third fourth fifth many much more most some any few us own himself themselves itself say says said again always'.split(' ');
  // For a term that finds nothing or next to nothing: [{term, n}], words of the book it may stand for, with the passages each really finds. list: the words and phrases of suggest.json, words: the same in small letters
  async function instead(term, list, words) {
    const q = words.plain(term).trim(); if (/[*\d]/.test(q) || !/^[a-z' -]+$/.test(q)) return []; const have = (await phrase(term, false)).size, ws = q.split(/[\s-]+/), out = new Map(), key = t => tokens(t).map(x => x.s).join(' '), name = w => { const [, x, end] = /^(.*?)('s)?$/.exec(w), i = words.single.indexOf(x); return i < 0 ? w : words.singles[i] + (end || ''); };
    const add = async (t, d) => { const k = key(t); if (k === key(term) || out.has(k)) return; const r = await phrase(t, false), n = r.size || (ws.length > 1 ? (await phrase(t, true)).size : 0); if (n) out.set(k, { term: t, n, d }); };
    if (ws.some(w => OLDNAMES[w])) { await add(ws.map(w => OLDNAMES[w] || name(w)).join(' '), 0); const o = [...out.values()].filter(x => x.n >= 3 * have); if (o.length || have) return o; }
    if (have > 2) return [];
    for (const [i, d] of closest(q, words.all, 4)) await add(list[i], d);
    if (ws.length > 1 && ws.some(w => /[^s]s$/.test(w))) await add(ws.map(w => w.replace(/([^s])s$/, "$1's")).map(name).join(' '), .2);   // the lords prayer
    const wide = words.wide = words.wide || [...COMMON, ...words.single];
    if (ws.length === 1) for (let i = 3; i <= q.length - 3; i++) { const a = q.slice(0, i), b = q.slice(i); if (wide.includes(a) && wide.includes(b)) await add(name(a) + ' ' + name(b), .6); }   // freewill
    if (ws.length > 1 && ws.length < 7) {   // word by word: those the book does not know, or, if it knows them all, any one of them
      const known = await Promise.all(ws.map(async w => w.length < 3 || (await phrase(w, false)).size > 0)), all = known.every(x => x); let tries = [[[], 0]];
      const alt = ws.map((w, i) => known[i] && !all ? [[name(w), 0]] : [...(known[i] ? [[name(w), 0]] : []), ...closest(w, wide, 3).filter(([j]) => wide[j] !== w).map(([j, d]) => [name(wide[j]), d])]);
      if (alt.every(a => a.length)) { for (const a of alt) tries = tries.flatMap(([t, d]) => a.map(([w, e]) => [[...t, w], d + e])).sort((x, y) => x[1] - y[1]).slice(0, 10); for (const [t, d] of tries) if (d) await add(t.join(' '), d); }
    }
    const r = [...out.values()].filter(x => !have || (x.n >= 10 * have && x.d <= 1)).map(x => ({ ...x, s: x.d - .14 * Math.log2(x.n) })).sort((x, y) => x.s - y.s); return r.filter(x => x.s <= r[0].s + .5).slice(0, 3);   // near in letters, and frequent in the book
  }
  // Names as the old Catholic Bibles write them, and as this translation mostly does
  const OLDNAMES = Object.fromEntries('noe Noah|elias Elijah|eliseus Elisha|isaias Isaiah|jeremias Jeremiah|osee Hosea|josue Joshua|ezechias Hezekiah|sion Zion|nabuchodonosor Nebuchadnezzar|messias Messiah|sophonias Zephaniah|aggeus Haggai|abdias Obadiah|micheas Micah|zacharias Zechariah|malachias Malachi|habacuc Habakkuk|ezechiel Ezekiel|moyses Moses|roboam Rehoboam|jeroboam Jeroboam|josaphat Jehoshaphat|melchisedech Melchizedek|melchisedec Melchizedek|heva Eve|gedeon Gideon|jephte Jephthah|booz Boaz|cham Ham|sem Shem|achab Ahab|jezabel Jezebel|esdras Ezra|nehemias Nehemiah|tobias Tobit|jonas Jonah|core Korah|holofernes Holofernes|assuerus Ahasuerus|sennacherib Sennacherib|manasses Manasseh|ozias Uzziah|achaz Ahaz|josias Josiah|sedecias Zedekiah|joachin Jehoiachin|absalom Absalom|abner Abner|isboseth Ishbosheth|rachel Rachel|rebecca Rebekah|cis Kish|phinees Phinehas|nabuzardan Nebuzaradan|antichrist Antichrist|sabbath Sabbath|osanna Hosanna|pasch Passover'.split('|').map(x => x.split(' ')).filter(([a, b]) => a !== b.toLowerCase()));
  // How the heading of a note is shown: v = its verses, t = its title. Only the screen changes, the text stays as it is.
  // No capitals throughout, no number twice, not the whole note as a title. Where the website has only a number, the first words of the note stand there
  const SMALL = new Set('a an the and but or nor for of in on at to by from with as'.split(' ')), ROMAN = /^(?=[IVXLC])(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/, NUM = /^(?:(?:verses?|vers?\.|v\.)\s*)?(\d+(?:\s*(?:,\s*and|,|and|to|-|–)\s*\d+)*)(?!\d|\p{L})\s*(?:\(continued\))?\s*[:.,;—–-]*\s*/iu;
  function calm(x) {
    if (!/\p{Lu}{2}/u.test(x)) return x;
    return x.replace(/\p{L}[\p{L}\p{M}]*(?:['’]\p{L}+)*/gu, (w, i) => {
      if (w !== w.toUpperCase() || ROMAN.test(w) || w === 'O') return w; const l = w.toLowerCase(), start = !i || /[.:!?"“(\[—]\s*["“]?$/.test(x.slice(0, i));
      if (w.length === 1 && l !== 'a') return w; return !start && SMALL.has(l) ? l : l[0].toUpperCase() + l.slice(1);
    });
  }
  function title(head, first = '', verse = true, whole = false, most = 90) {
    let t = (head || '').trim().replace(whole ? /\.\.\.$/ : /\s*\S*\.\.\.$/, '…'), v = '', m = verse && NUM.exec(t); const bare = x => { for (let k; (k = NUM.exec(x));) x = x.slice(k[0].length); return x; };
    if (m) { const n = m[1].match(/\d+/g).map(Number); v = n.length < 2 ? n[0] + '' : / to |-|–/.test(m[1]) || n.every((x, i) => !i || x === n[i - 1] + 1) ? `${n[0]}–${n[n.length - 1]}` : n.join(', '); t = m[0].length < t.length ? bare(t) : ''; }
    if (whole) return { v, t: calm(t).trim(), own: false };   // over the note itself: every word of the heading
    const text = bare(first.trim()), own = !t || (t.length > 60 && text.startsWith(t.replace(/\W*\S*$/, ''))); if (v && own) t = text.slice(0, 700);
    const shout = /^[^\p{Ll}]*\p{Lu}{2}/u.test(t);
    if (own || shout) t = t.replace(/\s*\([^()]*\p{Ll}[^()]*\)/gu, '');
    const d = /\s*(?:—|--|\s–\s)\s*/u.exec(t); if (d && d.index > 3) { const a = t.slice(0, d.index), b = t.slice(d.index + d[0].length); if (own || /[.!?]["”]?$/.test(a) || /^\p{Ll}/u.test(b) || t.length > most) t = a; }
    const e = v && ((shout && (/^[^\p{Ll}]{8,}?(?=[\s,.;:]+\p{Ll})/u.exec(t) || /^[^\p{Ll}]{8,}?[.!?](?=\s+\p{Lu}\p{Ll})/u.exec(t))) || (own && !d && (/^["“][^"”]{8,}["”]/.exec(t) || /^.{12,}?[.!?](?=\s+["“]?\p{Lu})/u.exec(t)))); if (e) t = e[0];
    t = t.replace(/^["“]([^"”]+)["”]\W*$/, '$1'); t = calm(t).replace(/\s+/g, ' ').replace(/ ([,;:.!?])/g, '$1').trim();
    if (t.length > most) { let c = t.slice(0, most), k = Math.max(...[...c.matchAll(/[,;:.!?](?=\s)/g)].map(x => x.index), 0); if (k < most * .45) k = c.lastIndexOf(' '); t = t.slice(0, k).replace(/[\s,;:.–—-]+$/, '') + '…'; }
    if ((t.match(/\(/g) || []).length > (t.match(/\)/g) || []).length) t = t.slice(0, t.lastIndexOf('(')).trim() + '…';
    if (!ROMAN.test(t.replace(/\.$/, ''))) t = t.replace(/[\s,;:.—–-]+$/, '');
    t = t.replace(/(?:[,;:]?\s(?:and|or|the|of|a))+…?$/i, '…');
    return { v, t, own: !!v && own };
  }
  return { init, look, rows, chapter, title, apart, closest, instead, OLDNAMES, parts, verse, headed, pick, any, phrase, testaments, secAt, section, ref, marks, stem, tokens, book, get P() { return P; }, get S() { return S; }, get M() { return M; } };
})();
if (typeof module !== 'undefined') module.exports = Search;
