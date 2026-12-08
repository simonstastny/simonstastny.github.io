// Keytreediff: the translation CSVs of up to three environments (prod, stage,
// test) laid over one prefix tree of keys, split on the dots. Every key is
// compared across the environments being compared, language by language:
//   changed  two environments hold different (non-empty) values
//   missing  some environment has a value and another has none (an empty
//            cell, no such column, or no such key at all)
//   absent   the key itself is not in every environment
// Branches count the differing keys under them; the map colours them from red
// (everything differs) to green (everything is the same everywhere).
(function () {
  'use strict';

  const ENVS = ['prod', 'stage', 'test'];
  const STORE = 'keytreediff.';
  const CHILD_LIMIT = 400;   // rows rendered per branch before "show more"

  const BASE = [
    ['common.betslip.type.undefined', 'Undefined', 'Nedefinováno', ''],
    ['common.betslipcontainer.content.emptybetslip.casino.button', 'Go to casino', 'Přejít do kasina', 'Prejsť do kasína'],
    ['common.betslipcontainer.content.emptybetslip.casino.title', 'Your betslip is empty', 'Váš tiket je prázdný', 'Váš tiket je prázdny'],
    ['common.betslipcontainer.content.emptybetslip.subtitle', 'Add a selection to start', 'Přidejte tip a začněte', ''],
    ['common.betslipcontainer.modal.counteroffer.headline', 'Counter offer', 'Protinabídka', 'Protiponuka'],
    ['common.lotteries.luckynumbers', 'Lucky numbers', 'Šťastná čísla', 'Šťastné čísla'],
    ['common.lotteries.topwin', 'Top win', 'Nejvyšší výhra', 'Najvyššia výhra'],
    ['common.lotteries.widget.title', 'Lotteries', 'Loterie', 'Lotérie'],
    ['common.offer.badge.betbuilder', 'Bet Builder', 'Bet Builder', 'Bet Builder'],
    ['common.offer.home.top.events.title', 'Top events', 'Top události', 'Top udalosti'],
    ['common.offer.home.top.live.events.title', 'Top live events', 'Top živé události', 'Top živé udalosti'],
    ['common.offer.navigation.popular.title', 'Popular', 'Oblíbené', 'Obľúbené'],
  ];
  // Three made-up exports of the same file, drifted apart a little.
  const SAMPLES = (() => {
    const csv = (rows) => ['key,en,cs,sk', ...rows.map((r) => r.map((c) => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(','))].join('\n');
    const edit = (fn) => BASE.map((r) => r.slice()).map(fn).filter(Boolean);
    return {
      prod: csv(BASE),
      stage: csv([...edit((r) => {
        if (r[0].endsWith('popular.title')) r[2] = 'Populární';
        if (r[0].endsWith('emptybetslip.subtitle')) r[3] = 'Pridajte tip a začnite';
        return r;
      }), ['common.offer.home.top.events.empty', 'No top events', 'Žádné top události', ''], ['COMMON.OFFER.TITLE', 'Offer', 'Nabídka', 'Ponuka']]),
      test: csv(edit((r) => {
        if (r[0].endsWith('lotteries.topwin')) return null;
        if (r[0].endsWith('widget.title')) r[3] = '';
        if (r[0].endsWith('casino.button')) r[1] = 'Go to casino\u00a0';
        if (r[0].endsWith('popular.title')) r[2] = 'Populární';
        return r;
      })),
    };
  })();

  // CSV header names: which column holds the key, and which columns are notes
  // rather than languages.
  const KEY_COL = /^(keys?|id|key ?name|translation ?key|string ?id|msgid|resource ?key|name|path)$/i;
  const META_COL = /^(desc|description|comments?|context|notes?|tags?|labels?|screenshot|max ?length|status|created|updated|modified|source ?file|file|developer ?comment|type|lock|locked|is ?locked|readonly|read ?only)$/i;

  const $ = (id) => document.getElementById(id);
  const els = {
    search: $('search'), show: $('show'), envToggles: $('env-toggles'),
    pane: $('tree-pane'), files: $('files'),
    stats: $('stats'), findings: $('findings'), outline: $('outline'),
    map: $('map'), mapHead: $('map-head'), mapScroll: $('map-scroll'), mapCanvas: $('map-canvas'),
    selected: $('selected'), selectedPath: $('selected-path'), selectedTr: $('selected-tr'),
    langTools: $('lang-tools'), lang: $('lang'),
  };

  const state = {
    view: 'outline',
    // One slot per environment: its text, the file it came from, parsed data
    // (cached against the text) and whether it takes part in the comparison.
    env: ENVS.map((name) => ({ name, text: '', file: '', data: null, parsedText: null, on: true })),
    active: [],           // indices of the environments being compared
    keys: [],             // every key in any compared environment
    langs: [],            // every language column in any of them
    recs: new Map(),      // key -> { present[], vals[lang][env], st[lang] {changed, missing}, absent }
    colGaps: [],          // [{ lang, env }] language columns an environment lacks
    summary: [],          // sections behind "list of differences"
    findings: [],         // odd-looking keys, one list per kind, each behind its own link
    panel: null,          // the open list: 'diff', a finding's id, or null
    fullTree: null,
    qKeys: [],            // keys the text filter lets through (all of them without one)
    qTree: null,          // their tree; every count, list and percentage is taken from it
    tree: null,
    query: '',
    regex: load('regex') === '1',   // Filter keys is a regular expression
    match: null,          // the current filter as a test, null when there is none
    lang: -1,             // language picked, -1 = all of them
    show: 'all',          // which keys to show, see matches()
    expanded: new Set(),
    savedExpanded: null,
    selected: null,
  };

  // ---------------------------------------------------------------- parsing

  // Returns { keys, langs, values, format }. Keys and values are taken exactly
  // as written: nothing is trimmed, so a stray space or a no-break space shows
  // up as a difference. A key written twice keeps its first row.
  function parseInput(text) {
    text = text.replace(/^\ufeff/, '');
    const t = text.trim();
    if (t[0] === '{' || t[0] === '[') {
      try {
        const data = JSON.parse(t);
        if (Array.isArray(data)) return collect(data.filter((k) => typeof k === 'string').map((key) => ({ key })), [], 'JSON');
        const out = [];
        flatten(data, '', out);
        return collect(out.map(([key, v]) => ({ key, vals: [v] })), ['value'], 'JSON');
      } catch (e) { /* not JSON after all */ }
    }
    const first = (t.split(/\r?\n/)[0] || '').trim();
    const delim = detectDelimiter(first);
    if (delim && !/^(#|\/\/|!|;|\[)/.test(first)) {
      const firstCell = parseCSV(first, delim)[0][0].trim();
      if (/^[^\s=:]+$/.test(firstCell)) return fromCSV(parseCSV(text, delim), delim);
    }
    // One key per line, the key being the line's first word.
    const out = [];
    text.split(/\r?\n/).forEach((line) => {
      const s = line.replace(/^[ \t]+|[ \t\r]+$/g, '');
      if (!s.trim() || /^(#|\/\/|!|;|\[)/.test(s)) return;
      const m = s.match(/^["'`]?([^ \t"'`=:,;]+)/);
      if (m) out.push({ key: m[1] });
    });
    return collect(out, [], 'lines');
  }
  function flatten(obj, prefix, out) {
    for (const k of Object.keys(obj)) {
      const p = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) flatten(v, p, out);
      else out.push([p, v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v)]);
    }
  }

  function detectDelimiter(line) {
    let best = null, bestN = 0;
    for (const d of [',', ';', '\t', '|']) {
      let n = 0, q = false;
      for (const ch of line) {
        if (ch === '"') q = !q;
        else if (ch === d && !q) n++;
      }
      if (n > bestN) { best = d; bestN = n; }
    }
    return best;
  }

  // RFC 4180: quoted fields may hold the delimiter, newlines and "" for a quote.
  function parseCSV(text, d) {
    const rows = [];
    let row = [], field = '', q = false;
    const end = () => { row.push(field); rows.push(row); row = []; field = ''; };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += ch;
      } else if (ch === '"' && field === '') q = true;
      else if (ch === d) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        end();
      } else field += ch;
    }
    if (field !== '' || row.length) end();
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  function fromCSV(rows, delim) {
    const format = 'CSV' + (delim === '\t' ? ' (tab-separated)' : delim === ',' ? '' : ` (${delim}-separated)`);
    if (!rows.length) return collect([], [], format);
    const head = rows[0].map((c) => c.trim());
    let keyCol = head.findIndex((c) => KEY_COL.test(c));
    const hasHeader = keyCol !== -1 ||
      (!head[0].includes('.') && rows[1] && rows[1][0] && rows[1][0].includes('.'));
    if (keyCol === -1) keyCol = 0;
    const width = Math.max(...rows.map((r) => r.length));
    const langCols = [];
    for (let c = 0; c < width; c++) {
      if (c === keyCol) continue;
      const name = hasHeader ? (head[c] || `column ${c + 1}`) : `column ${c + 1}`;
      if (hasHeader && META_COL.test(name)) continue;
      langCols.push({ c, name });
    }
    const entries = [];
    for (const r of rows.slice(hasHeader ? 1 : 0)) {
      const key = r[keyCol] || '';
      if (!key.trim()) continue;
      entries.push({ key, vals: langCols.map(({ c }) => r[c] || '') });
    }
    return collect(entries, langCols.map((l) => l.name), format);
  }

  function collect(entries, langs, format) {
    const values = new Map();
    for (const e of entries) if (!values.has(e.key)) values.set(e.key, e.vals || []);
    return { keys: [...values.keys()], langs, values, format };
  }

  // ---------------------------------------------------------------- comparing

  const filled = (v) => v != null && v.trim() !== '';

  function compare() {
    for (const e of state.env) {
      if (e.parsedText !== e.text) { e.data = e.text.trim() ? parseInput(e.text) : null; e.parsedText = e.text; }
    }
    state.active = state.env.map((_, i) => i).filter((i) => state.env[i].data && state.env[i].on);
    const A = state.active.map((i) => state.env[i]);
    const langs = [];
    for (const e of A) for (const l of e.data.langs) if (!langs.includes(l)) langs.push(l);
    const keySet = new Set();
    for (const e of A) for (const k of e.data.keys) keySet.add(k);
    const cols = A.map((e) => langs.map((l) => e.data.langs.indexOf(l)));
    state.colGaps = [];
    langs.forEach((l, li) => A.forEach((e, j) => { if (cols[j][li] < 0) state.colGaps.push({ lang: l, env: e.name }); }));

    const recs = new Map();
    for (const k of keySet) {
      const present = A.map((e) => e.data.values.has(k));
      const vals = langs.map((_, li) => A.map((e, j) => {
        if (!present[j] || cols[j][li] < 0) return null;
        const v = e.data.values.get(k)[cols[j][li]];
        return v == null ? '' : v;
      }));
      // Languages are compared only between the environments that have the
      // key; a key missing somewhere is counted once, as absent.
      const st = vals.map((vs) => {
        const here = vs.filter((_, j) => present[j]);
        const f = here.filter(filled);
        return { changed: new Set(f).size > 1, missing: f.length > 0 && f.length < here.length, none: !f.length };
      });
      recs.set(k, { present, vals, st, absent: present.some((p) => !p) });
    }
    state.keys = [...keySet];
    if (langs.join('\u0000') !== state.langs.join('\u0000')) state.lang = -1;
    state.langs = langs;
    state.recs = recs;
    state.fullTree = buildTree(state.keys);
    state.lastQ = null;   // the filtered counts need redoing
    renderEnvToggles();
    renderFiles();
    applyFilter();
  }

  const differs = (s) => s.changed || s.missing;
  function pickedLangs() { return state.lang >= 0 ? [state.lang] : state.langs.map((_, i) => i); }

  // Does the key pass the "Show" filter (for the picked language, or any)?
  function matches(rec) {
    const ls = pickedLangs();
    switch (state.show) {
      case 'diff': return rec.absent || ls.some((l) => differs(rec.st[l]));
      case 'changed': return ls.some((l) => rec.st[l].changed);
      case 'missing': return ls.some((l) => rec.st[l].missing);
      case 'absent': return rec.absent;
      default: return true;
    }
  }

  // ---------------------------------------------------------------- the tree

  function makeNode(name, path, parent) {
    return { name, path, parent, children: new Map(), isKey: false, count: 0, sorted: null };
  }

  // Per node: count (keys under it, itself included), dl[i] (of those, how many
  // differ in language i), dk (how many are absent somewhere), dany (how many
  // differ in any way).
  function buildTree(keys) {
    const root = makeNode('', '', null);
    for (const key of keys) {
      let node = root;
      for (const part of key.split('.')) {
        let child = node.children.get(part);
        if (!child) {
          child = makeNode(part, node === root ? part : node.path + '.' + part, node);
          node.children.set(part, child);
        }
        node = child;
      }
      node.isKey = true;
    }
    const L = state.langs.length;
    (function count(n) {
      n.count = n.isKey ? 1 : 0;
      n.dl = new Array(L).fill(0);
      n.dk = 0;
      n.dany = 0;
      if (n.isKey) {
        const r = state.recs.get(n.path);
        let any = r.absent;
        for (let i = 0; i < L; i++) if (differs(r.st[i])) { n.dl[i]++; any = true; }
        if (r.absent) n.dk++;
        if (any) n.dany++;
      }
      for (const c of n.children.values()) {
        count(c);
        n.count += c.count;
        for (let i = 0; i < L; i++) n.dl[i] += c.dl[i];
        n.dk += c.dk;
        n.dany += c.dany;
      }
    })(root);
    return root;
  }

  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  function kids(node) {
    if (!node.sorted) node.sorted = [...node.children.values()].sort((a, b) => collator.compare(a.name, b.name));
    return node.sorted;
  }

  // A chain of single-child, non-key nodes folds into one row "a.b.c".
  function shownChildren(node) {
    return kids(node).map((c) => {
      let label = c.name;
      while (!c.isKey && c.children.size === 1) {
        c = c.children.values().next().value;
        label += '.' + c.name;
      }
      return { node: c, label };
    });
  }

  function findNode(root, path) {
    if (!path) return root;
    let n = root;
    for (const part of path.split('.')) {
      n = n.children.get(part);
      if (!n) return null;
    }
    return n;
  }

  // Differing keys under a node, for the picked language or for all of them.
  function diffCount(n) {
    if (!state.langs.length) return n.dk;
    return state.lang >= 0 ? n.dl[state.lang] : n.dany;
  }

  // Whole percent, rounded down, so 99.6 % doesn't claim to be done.
  function pct(done, total) {
    if (!total) return 100;
    return done === total ? 100 : Math.floor((done / total) * 100);
  }
  // Only 100 % is green; anything less runs from red to a pale yellow.
  function hue(p) { return p >= 100 ? '125' : String(Math.round((54 * p) / 99)); }

  // The Filter keys box as a test on a key: plain text matches anywhere,
  // case ignored; with the .* toggle on it is a regular expression, also
  // case-insensitive. An invalid expression filters nothing and turns the
  // box red, with the error as its tooltip.
  function makeMatch() {
    const raw = state.regex ? state.query : state.query.trim();
    els.search.classList.remove('bad');
    els.search.title = '';
    if (!raw) return null;
    if (state.regex) {
      let re;
      try { re = new RegExp(raw, 'i'); } catch (e) {
        els.search.classList.add('bad');
        els.search.title = e.message;
        return null;
      }
      const g = new RegExp(raw, 'gi');
      return {
        id: 're:' + raw,
        test: (k) => re.test(k),
        // [start, end) of each match in s, empty matches skipped
        ranges(s) {
          const out = [];
          g.lastIndex = 0;
          for (let m; (m = g.exec(s));) {
            if (!m[0].length) { g.lastIndex++; continue; }
            out.push([m.index, m.index + m[0].length]);
          }
          return out;
        },
      };
    }
    const q = raw.toLowerCase();
    return {
      id: 'tx:' + q,
      test: (k) => k.toLowerCase().includes(q),
      ranges(s) {
        const out = [], l = s.toLowerCase();
        for (let i = l.indexOf(q); i !== -1; i = l.indexOf(q, i + 1)) out.push([i, i + q.length]);
        return out;
      },
    };
  }
  const queryMatch = (k) => !state.match || state.match.test(k);

  // The text filter decides which keys everything is counted over: the stats
  // line, the stats table, the differences, the findings, the chips and the
  // map. "Show" only narrows what the tree lists.
  function applyFilter() {
    state.match = makeMatch();
    const q = state.match ? state.match.id : '';
    if (state.lastQ !== q) {
      state.lastQ = q;
      state.qKeys = q ? state.keys.filter(queryMatch) : state.keys;
      state.qTree = q ? buildTree(state.qKeys) : state.fullTree;
      buildSummary();
      buildFindings();
      renderLangTools();
      renderPanel();
    }
    const filtering = state.show !== 'all';
    if (q || filtering) {
      state.tree = filtering ? buildTree(state.qKeys.filter((k) => matches(state.recs.get(k)))) : state.qTree;
      if (!state.savedExpanded) state.savedExpanded = state.expanded;
      state.expanded = new Set();
      openAll(state.tree, 3000);
    } else {
      state.tree = state.qTree;
      if (state.savedExpanded) { state.expanded = state.savedExpanded; state.savedExpanded = null; }
    }
    render();
  }

  function openAll(root, limit) {
    let rows = 0;
    (function walk(n) {
      for (const c of shownChildren(n)) {
        rows++;
        if (c.node.children.size && rows < limit) {
          state.expanded.add(c.node.path);
          walk(c.node);
        }
      }
    })(root);
  }

  // ---------------------------------------------------------------- summary

  // The list behind "N differences": keys absent from each environment, keys
  // whose values differ, keys with a translation missing somewhere.
  function buildSummary() {
    const A = state.active.map((i) => state.env[i].name);
    const out = [];
    if (A.length > 1) {
      A.forEach((env, j) => {
        const items = [];
        for (const k of state.qKeys) {
          const r = state.recs.get(k);
          if (!r.present[j]) items.push({ key: k, note: 'in ' + A.filter((_, x) => r.present[x]).join(', ') });
        }
        out.push({ title: `Keys missing in ${env}`, hint: 'In another environment being compared, but not in this one.', items });
      });
      const changed = [], missing = [];
      for (const k of state.qKeys) {
        const r = state.recs.get(k);
        const c = state.langs.filter((_, i) => r.st[i].changed);
        if (c.length) changed.push({ key: k, note: c.join(', ') });
        const m = [];
        state.langs.forEach((l, i) => {
          if (!r.st[i].missing) return;
          const where = A.filter((_, j) => r.present[j] && !filled(r.vals[i][j]));
          m.push(`${l} empty in ${where.join(', ')}`);
        });
        if (m.length) missing.push({ key: k, note: m.join('; ') });
      }
      out.push({ title: 'Keys whose values differ', hint: 'Two environments hold different text for the same language. Whitespace counts.', items: changed });
      out.push({ title: 'Keys with a translation missing somewhere', hint: 'Translated in one environment, empty or without the column in another that has the key.', items: missing });
    }
    state.summary = out;
  }

  // Keys worth a second look, in any compared environment: whitespace in
  // them, no period, ALL.CAPS, or the same key in different letter case.
  // Each notes where it occurs.
  function buildFindings() {
    const A = state.active.map((i) => state.env[i].name);
    const where = (k) => {
      const r = state.recs.get(k);
      return A.length > 1 ? 'in ' + A.filter((_, j) => r.present[j]).join(', ') : '';
    };
    const item = (k, extra) => ({ key: k, note: [extra, where(k)].filter(Boolean).join(' · ') });
    const keys = state.qKeys;
    const byLower = new Map();
    for (const k of keys) {
      const l = k.toLowerCase();
      if (!byLower.has(l)) byLower.set(l, []);
      byLower.get(l).push(k);
    }
    const casing = [];
    for (const group of byLower.values()) {
      if (group.length < 2) continue;
      group.forEach((k) => casing.push(item(k, 'same as ' + group.filter((o) => o !== k).join(', '))));
    }
    state.findings = [
      { id: 'whitespace', link: ['whitespace key', 'whitespace keys'], title: 'Keys containing whitespace', hint: 'Spaces, tabs, line breaks or no-break spaces anywhere in the key. Shown as ␣, →, ↵ and ◦.', items: keys.filter((k) => /\s/.test(k)).map((k) => item(k)) },
      { id: 'casing', link: ['case-sensitive key', 'case-sensitive keys'], title: 'Keys that differ only in letter case', hint: 'Identical once lower-cased.', items: casing },
      { id: 'caps', link: ['ALL.CAPS key', 'ALL.CAPS keys'], title: 'ALL.CAPS keys', hint: 'Every letter in the key is upper-case.', items: keys.filter((k) => /\p{Lu}/u.test(k) && !/\p{Ll}/u.test(k)).map((k) => item(k)) },
      { id: 'single', link: ['single-word key', 'single-word keys'], title: 'Single-word keys', hint: 'No period, so they sit directly under “all keys”.', items: keys.filter((k) => !k.includes('.')).map((k) => item(k)) },
    ];
  }

  // The open list, if any: the differences, or one kind of finding.
  function renderPanel() {
    if (state.panel === 'stats') { renderStatsTable(); return; }
    const list = state.panel === 'diff' ? state.summary : state.findings.filter((f) => f.id === state.panel);
    const sections = list.filter((f) => f.items.length);
    els.findings.textContent = '';
    if (!sections.length) { els.findings.hidden = true; if (state.panel) state.panel = null; return; }
    els.findings.hidden = false;
    for (const f of sections) {
      const sec = document.createElement('section');
      const head = document.createElement('div');
      head.className = 'f-head';
      const h = document.createElement('h3');
      h.textContent = `${f.title} (${fmt(f.items.length)})`;
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = f.hint;
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Copy';
      copy.title = 'Copy these keys, one per line';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(f.items.map((d) => d.key).join('\n') + '\n');
          copy.textContent = 'Copied';
        } catch (e) { copy.textContent = 'Copy failed'; }
        setTimeout(() => (copy.textContent = 'Copy'), 1200);
      };
      head.append(h, hint, copy);
      const ul = document.createElement('ul');
      const MAX = 500;
      for (const d of f.items.slice(0, MAX)) {
        const li = document.createElement('li');
        const k = document.createElement('button');
        k.type = 'button';
        k.className = 'key';
        k.innerHTML = showSpaces(d.key);
        k.title = 'Show in the tree';
        k.onclick = () => reveal(d.key);
        li.append(copyKeyButton(d.key), k);
        if (d.note) {
          const note = document.createElement('span');
          note.className = 'note';
          note.textContent = d.note;
          li.appendChild(note);
        }
        ul.appendChild(li);
      }
      if (f.items.length > MAX) {
        const li = document.createElement('li');
        li.className = 'note';
        li.textContent = `… and ${fmt(f.items.length - MAX)} more (Copy takes all of them)`;
        ul.appendChild(li);
      }
      sec.append(head, ul);
      els.findings.appendChild(sec);
    }
  }

  // Per environment: how many keys it has, how many of the compared keys it
  // lacks, and how complete each language is (keys with a non-empty value out
  // of the keys it has).
  function renderStatsTable() {
    els.findings.textContent = '';
    els.findings.hidden = false;
    const loaded = state.env.map((e, i) => ({ e, i })).filter(({ e }) => e.data);
    const t = document.createElement('table');
    t.className = 'stats-table';
    const head = t.insertRow();
    const th = (row, text, title) => {
      const c = document.createElement('th');
      c.textContent = text;
      if (title) c.title = title;
      row.appendChild(c);
      return c;
    };
    th(head, 'Environment');
    th(head, 'Keys');
    th(head, 'Missing keys', 'Keys that another compared environment has and this one doesn’t');
    state.langs.forEach((l) => th(head, l, `Share of the environment’s keys with a non-empty ${l} value`));
    for (const { e, i } of loaded) {
      const tr = t.insertRow();
      const j = state.active.indexOf(i);
      th(tr, e.name + (j === -1 ? ' (off)' : ''));
      const keys = state.match ? e.data.keys.filter(queryMatch) : e.data.keys;
      tr.insertCell().textContent = fmt(keys.length);
      const miss = tr.insertCell();
      if (j === -1 || state.active.length < 2) miss.textContent = '–';
      else {
        let n = 0;
        for (const k of state.qKeys) if (!state.recs.get(k).present[j]) n++;
        miss.textContent = n ? fmt(n) : '0';
        if (n) miss.className = 'bad';
      }
      state.langs.forEach((l) => {
        const td = tr.insertCell();
        const c = e.data.langs.indexOf(l);
        if (c < 0) { td.textContent = 'no column'; td.className = 'bad'; return; }
        let done = 0;
        for (const k of keys) if (filled(e.data.values.get(k)[c])) done++;
        const total = keys.length;
        const p = pct(done, total);
        const chip = document.createElement('span');
        chip.className = 'cov';
        chip.style.setProperty('--h', hue(p));
        chip.textContent = `${p} %`;
        td.title = `${fmt(done)} of ${fmt(total)} keys translated`;
        td.append(chip, ` ${fmt(done)}`);
      });
    }
    els.findings.appendChild(t);
  }

  // The two links in the stats line open their list; the open one closes it.
  els.stats.addEventListener('click', (e) => {
    const which = e.target.dataset && e.target.dataset.panel;
    if (!which) return;
    state.panel = state.panel === which ? null : which;
    renderPanel();
    renderStats();
  });

  // ---------------------------------------------------------------- rendering

  function render() {
    renderStats();
    renderTree();
    renderSelected();
  }

  function renderTree() {
    if (state.view === 'map') renderMap();
    else if (state.view === 'outline') renderOutline();
  }

  function renderEnvToggles() {
    els.envToggles.textContent = '';
    state.env.forEach((e) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e.name;
      b.disabled = !e.data;
      b.classList.toggle('on', !!e.data && e.on);
      b.setAttribute('aria-pressed', String(!!e.data && e.on));
      b.title = !e.data ? `Nothing loaded for ${e.name} (see Files)` : e.on ? `Leave ${e.name} out of the comparison` : `Compare ${e.name} too`;
      b.onclick = () => { e.on = !e.on; compare(); };
      els.envToggles.appendChild(b);
    });
  }

  // How complete the translations are, over the filtered keys in every
  // compared environment that has them: cells with a non-empty value out of
  // keys × languages (a missing language column counts as untranslated).
  function completeness() {
    let done = 0, total = 0;
    for (const k of state.qKeys) {
      const r = state.recs.get(k);
      r.present.forEach((pr, j) => {
        if (!pr) return;
        for (let li = 0; li < state.langs.length; li++) {
          total++;
          if (filled(r.vals[li][j])) done++;
        }
      });
    }
    return { done, total, p: pct(done, total) };
  }

  function renderLangTools() {
    const has = state.langs.length > 0;
    els.langTools.hidden = !has;
    if (!has) return;
    const root = state.qTree;
    els.lang.innerHTML = '';
    els.lang.add(new Option(`All languages (${state.langs.length})`, '-1'));
    state.langs.forEach((name, i) => els.lang.add(new Option(`${name} — ${fmt(root.dl[i])} differ`, String(i))));
    els.lang.value = String(state.lang);
  }

  function renderStats() {
    $('copy-keys').disabled = !(state.tree && state.tree.count);
    const A = state.active.map((i) => state.env[i]);
    if (!A.length) {
      els.stats.innerHTML = state.env.some((e) => e.data)
        ? 'Every environment is switched off. Turn one on in the toolbar.'
        : 'Nothing loaded yet. Open a CSV for each environment on the <b>Files</b> tab.';
      return;
    }
    const root = state.qTree;
    const link = (panel, text, cls = 'warn') => `<button type="button" class="link ${cls}" data-panel="${panel}" aria-expanded="${state.panel === panel}">${text}</button>`;
    const parts = [state.match
      ? `<b>${fmt(state.qKeys.length)}</b> of ${fmt(state.keys.length)} keys`
      : `<b>${fmt(state.keys.length)}</b> keys`];
    if (state.langs.length) parts.push(`<b>${state.langs.length}</b> language${state.langs.length === 1 ? '' : 's'}`);
    if (state.colGaps.length) {
      parts.push('<span class="warn-text">' + state.colGaps.map((g) => `no ${esc(g.lang)} column in ${esc(g.env)}`).join(', ') + '</span>');
    }
    if (state.langs.length) {
      const c = completeness();
      parts.push(link('stats', `${c.p}\u00a0% translations complete`, ''));
    } else parts.push(link('stats', 'stats', ''));
    if (A.length < 2) parts.push('load or switch on a second environment to compare');
    else {
      const d = root.dany;
      parts.push(d ? link('diff', `${fmt(d)} difference${d === 1 ? '' : 's'}`) : 'no differences');
    }
    for (const f of state.findings) {
      const n = f.items.length;
      if (n) parts.push(link(f.id, `${fmt(n)} ${f.link[n === 1 ? 0 : 1]}`));
    }
    if (state.show !== 'all') parts.unshift(`<b>${fmt(state.tree.count)}</b> shown`);
    els.stats.innerHTML = parts.join(' · ');
  }

  function emptyMessage() {
    if (!state.active.length) return 'Open a CSV for at least one environment on the Files tab.';
    if (!state.keys.length) return 'No keys found in the loaded files.';
    if (state.show !== 'all' && !state.match) return 'No differences of this kind. The environments agree.';
    return 'No key matches the filter.';
  }

  // ---------------------------------------------------------------- outline

  function renderOutline() {
    const root = state.tree;
    els.outline.textContent = '';
    if (!root.count) {
      const p = document.createElement('div');
      p.className = 'empty';
      p.textContent = emptyMessage();
      els.outline.appendChild(p);
      return;
    }
    const top = document.createElement('ul');
    const li = document.createElement('li');
    li.className = 'branch open root';
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-expanded', 'true');
    const row = document.createElement('div');
    row.className = 'row';
    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = '▶';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = 'all keys';
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = fmt(root.count);
    row.append(caret, name, count, chips(root));
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'group');
    fillList(ul, root, CHILD_LIMIT);
    li.append(row, ul);
    top.appendChild(li);
    els.outline.appendChild(top);
  }

  function fillList(ul, node, limit) {
    const items = shownChildren(node);
    items.slice(0, limit).forEach((it) => ul.appendChild(makeItem(it)));
    if (items.length > limit) {
      const more = document.createElement('li');
      more.className = 'more';
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `Show ${fmt(items.length - limit)} more`;
      b.onclick = () => { more.remove(); items.slice(limit).forEach((it) => ul.appendChild(makeItem(it))); };
      more.appendChild(b);
      ul.appendChild(more);
    }
  }

  // Chips after a row. On a branch: per language, how many keys under it
  // differ (✓ when none), coloured by the share that matches; plus how many
  // keys are absent somewhere. On a key: per language, ✓ / ≠ / missing, and
  // which environments lack the key.
  function chips(node) {
    const wrap = document.createElement('span');
    wrap.className = 'covs';
    if (state.active.length < 2) return wrap;
    const full = findNode(state.qTree, node.path) || node;
    const A = state.active.map((i) => state.env[i].name);
    const add = (cls, text, title, h) => {
      const c = document.createElement('span');
      c.className = 'cov ' + cls;
      c.textContent = text;
      c.title = title;
      if (h != null) c.style.setProperty('--h', h);
      wrap.appendChild(c);
    };
    const branch = node.children.size > 0 || node === state.tree;
    if (branch) {
      for (const i of pickedLangs()) {
        const name = state.langs[i];
        const d = full.dl[i];
        add('', d ? `${name} ${fmt(d)} ≠` : `${name} ✓`,
          d ? `${name}: ${fmt(d)} of ${fmt(full.count)} keys differ between environments` : `${name}: the same in every environment`,
          hue(pct(full.count - d, full.count)));
      }
      if (full.dk) add('miss absent', `${fmt(full.dk)} absent`, `${fmt(full.dk)} key${full.dk === 1 ? ' is' : 's are'} not in every environment`);
      return wrap;
    }
    const r = state.recs.get(node.path);
    for (const i of pickedLangs()) {
      const name = state.langs[i];
      const s = r.st[i];
      const title = name + '\n' + A.map((env, j) => `${env}: ${valueText(r.vals[i][j])}`).join('\n');
      if (s.changed) add('chg', `${name} ≠`, title);
      else if (s.missing) add('tick miss', name, title);
      else if (s.none) add('tick none', name, title + '\n(not translated anywhere)');
      else add('tick ok', name, title);
    }
    if (r.absent) {
      const gone = A.filter((_, j) => !r.present[j]);
      add('miss absent', `not in ${gone.join(', ')}`, `The key is missing in ${gone.join(', ')}`);
    }
    return wrap;
  }
  function valueText(v) { return v == null ? '(absent)' : !v.trim() ? '(empty)' : v; }

  function makeItem({ node, label }) {
    const li = document.createElement('li');
    const branch = node.children.size > 0;
    li.className = (branch ? 'branch' : 'leaf') + (node.isKey ? ' is-key' : '');
    li.setAttribute('role', 'treeitem');

    const row = document.createElement('div');
    row.className = 'row' + (node.path === state.selected ? ' sel' : '');
    row.tabIndex = 0;
    row.title = node.path;
    row.dataset.path = node.path;

    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = '▶';
    const name = document.createElement('span');
    name.className = 'name';
    name.innerHTML = labelHtml(node.path, label);
    row.append(caret, name);
    if (branch) {
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = fmt(node.count);
      count.title = `${fmt(node.count)} key${node.count === 1 ? '' : 's'} under ${node.path}`;
      row.appendChild(count);
    }
    row.appendChild(chips(node));
    li.appendChild(row);

    const open = () => {
      li.classList.add('open');
      li.setAttribute('aria-expanded', 'true');
      if (!li.querySelector(':scope > ul')) {
        const ul = document.createElement('ul');
        ul.setAttribute('role', 'group');
        fillList(ul, node, CHILD_LIMIT);
        li.appendChild(ul);
      }
    };
    const close = () => {
      li.classList.remove('open');
      li.setAttribute('aria-expanded', 'false');
      const ul = li.querySelector(':scope > ul');
      if (ul) ul.remove();
    };
    if (branch) {
      if (state.expanded.has(node.path)) open();
      else li.setAttribute('aria-expanded', 'false');
    }

    const activate = () => {
      select(node.path);
      if (!branch) return;
      if (state.expanded.has(node.path)) { state.expanded.delete(node.path); close(); }
      else { state.expanded.add(node.path); open(); }
    };
    row.addEventListener('click', activate);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); moveFocus(row, e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'ArrowRight' && branch && !state.expanded.has(node.path)) { state.expanded.add(node.path); open(); }
      else if (e.key === 'ArrowLeft' && branch && state.expanded.has(node.path)) { state.expanded.delete(node.path); close(); }
    });
    return li;
  }

  function moveFocus(row, dir) {
    const rows = [...els.outline.querySelectorAll('.row')];
    const i = rows.indexOf(row) + dir;
    if (rows[i]) rows[i].focus();
  }

  function labelHtml(path, label) {
    const start = path.length - label.length;
    const marks = new Array(label.length).fill(false);
    if (state.match) {
      for (const [a, b] of state.match.ranges(path)) {
        for (let j = Math.max(a, start); j < b; j++) if (j - start < label.length) marks[j - start] = true;
      }
    }
    if (!label) return EMPTY_SEG;
    let html = '', inMark = false;
    for (let i = 0; i < label.length; i++) {
      if (marks[i] !== inMark) { html += marks[i] ? '<mark>' : '</mark>'; inMark = marks[i]; }
      const ch = label[i];
      if (ch === '.') {
        if (i === 0 || label[i - 1] === '.') html += EMPTY_SEG;
        html += '<span class="dot">.</span>';
        if (i === label.length - 1) html += EMPTY_SEG;
      } else html += showSpaces(ch);
    }
    if (inMark) html += '</mark>';
    return html;
  }
  const EMPTY_SEG = '<span class="ws" title="empty part between dots">∅</span>';

  // ---------------------------------------------------------------- map (icicle)

  function renderMap() {
    const canvas = els.mapCanvas;
    canvas.textContent = '';
    const root = state.tree;
    renderMapHead();
    if (!root.count) {
      canvas.style.height = '0';
      canvas.style.width = 'auto';
      const p = document.createElement('div');
      p.className = 'empty';
      p.textContent = emptyMessage();
      canvas.appendChild(p);
      return;
    }

    const ROW = 26;
    const heights = new Map();
    let depth = 0;
    const isOpen = (n) => n === root || (state.expanded.has(n.path) && n.children.size > 0);
    (function measure(n, d) {
      if (d > depth) depth = d;
      let h = ROW;
      if (isOpen(n)) {
        h = n.isKey ? ROW : 0;
        for (const c of shownChildren(n)) h += measure(c.node, d + 1);
        h = Math.max(h, ROW);
      }
      heights.set(n, h);
      return h;
    })(root, 0);
    const W = els.mapScroll.clientWidth;
    const H = heights.get(root);

    const css = getComputedStyle(document.documentElement);
    const covL = css.getPropertyValue('--cov-map-l').trim();
    const covS = css.getPropertyValue('--cov-map-s').trim();
    const comparing = state.active.length > 1;
    const A = state.active.map((i) => state.env[i].name);
    // Share of keys that are the same everywhere (for the picked language).
    const same = (n) => pct(n.count - diffCount(n), n.count);
    const tag = (n) => {
      const d = diffCount(n);
      return !comparing ? fmt(n.count) : `${fmt(n.count)} · ${d ? fmt(d) + ' ≠' : '✓'}`;
    };

    const probe = document.createElement('div');
    probe.className = 'cell root';
    probe.style.cssText = 'visibility:hidden;width:auto;overflow:visible';
    probe.innerHTML = '<span>all keys</span><span class="n">' + esc(tag(state.qTree)) + '</span>';
    canvas.appendChild(probe);
    const rootW = Math.max(96, Math.ceil(probe.getBoundingClientRect().width) + 4);
    probe.remove();
    const colW = Math.min(360, Math.max(150, Math.floor((W - rootW) / Math.max(depth, 1))));
    const colX = (d) => (d ? rootW + (d - 1) * colW : 0);
    canvas.style.width = colX(depth) + colW + 'px';
    canvas.style.height = H + 'px';
    const frag = document.createDocumentFragment();

    function cell(node, label, col, y, h) {
      const full = findNode(state.qTree, node.path) || node;
      const branch = node.children.size > 0 && node !== root;
      const open = node === root || state.expanded.has(node.path);
      const div = document.createElement('div');
      div.className = 'cell' + (node.isKey ? ' k' : '') + (branch ? ' br' : '') + (node === root ? ' root' : '');
      div.style.left = colX(col) + 'px';
      div.style.top = y + 'px';
      div.style.width = (col ? colW : rootW) + 'px';
      div.style.height = h + 'px';
      div.style.background = comparing ? `hsl(${hue(same(full))} ${covS} ${covL})` : 'var(--line-soft)';
      let tip = `${node.path || 'all keys'} — ${fmt(full.count)} key${full.count === 1 ? '' : 's'}`;
      if (comparing) {
        tip += `, ${fmt(diffCount(full))} differ`;
        if (state.langs.length) tip += '\n' + state.langs.map((l, i) => `${l}: ${fmt(full.dl[i])} differ`).join('\n');
        if (full.dk) tip += `\n${fmt(full.dk)} not in every environment`;
      }
      if (branch) tip += open ? '\nClick to close' : '\nClick to open';
      div.title = tip;
      if (node.path && node.path === state.selected) div.classList.add('sel');
      if (branch) {
        const c = document.createElement('span');
        c.className = 'caret' + (open ? ' open' : '');
        c.textContent = '▶';
        div.appendChild(c);
      }
      const l = document.createElement('span');
      l.innerHTML = node === root ? 'all keys' : labelHtml(node.path, label);
      div.appendChild(l);
      if (node.children.size || comparing) {
        const n = document.createElement('span');
        n.className = 'n';
        if (node.children.size || node === root) n.textContent = tag(full);
        else {
          const r = state.recs.get(node.path);
          const what = pickedLangs().filter((i) => differs(r.st[i])).map((i) => state.langs[i]);
          const gone = A.filter((_, j) => !r.present[j]);
          n.textContent = (what.length ? '≠ ' + what.join(', ') : '') +
            (gone.length ? (what.length ? ' · ' : '') + 'not in ' + gone.join(', ') : '') || '✓';
        }
        div.appendChild(n);
      }
      if (node !== root) {
        div.onclick = () => {
          state.selected = node.path;
          if (branch) {
            if (state.expanded.has(node.path)) state.expanded.delete(node.path);
            else state.expanded.add(node.path);
          }
          renderMap();
          renderSelected();
        };
      }
      frag.appendChild(div);
    }

    cell(root, 'all keys', 0, 0, H);
    (function place(node, d, y) {
      let cy = y + (node.isKey && node !== root ? ROW : 0);
      for (const it of shownChildren(node)) {
        const h = heights.get(it.node);
        cell(it.node, it.label, d + 1, cy, h);
        if (isOpen(it.node)) place(it.node, d + 1, cy);
        cy += h;
      }
    })(root, 0, 0);

    canvas.appendChild(frag);
  }

  function renderMapHead() {
    if (state.active.length < 2) {
      els.mapHead.textContent = 'Click a branch to open the level below it. Load a second environment to see differences.';
      return;
    }
    const what = state.lang >= 0 ? `the ${state.langs[state.lang]} translations` : 'every language';
    els.mapHead.textContent = `Coloured by the share of keys that are the same in every compared environment (${what}), from red (none) to green (all). Each branch shows its keys · how many differ.`;
  }

  // ---------------------------------------------------------------- files tab

  // One column per environment: a text box to paste into, a button to open a
  // file, and a line saying what was read.
  const fileCols = state.env.map((e, i) => {
    const col = document.createElement('div');
    col.className = 'env-col';
    const head = document.createElement('div');
    head.className = 'env-head';
    const name = document.createElement('b');
    name.textContent = e.name;
    const sum = document.createElement('span');
    sum.className = 'env-sum';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.tsv,.txt,.json,text/*';
    input.hidden = true;
    input.onchange = () => { if (input.files[0]) readFile(input.files[0], i); input.value = ''; };
    const openB = document.createElement('button');
    openB.type = 'button';
    openB.textContent = 'Open file…';
    openB.onclick = () => input.click();
    const clearB = document.createElement('button');
    clearB.type = 'button';
    clearB.textContent = 'Clear';
    clearB.onclick = () => { setText(i, '', ''); };
    head.append(name, sum, openB, clearB, input);
    const ta = document.createElement('textarea');
    ta.spellcheck = false;
    ta.autocomplete = 'off';
    ta.setAttribute('aria-label', `${e.name} translations`);
    ta.placeholder = `Paste the ${e.name} CSV here, or drop the file.`;
    const onInput = debounce(() => { e.text = ta.value; e.file = ''; save(i); compare(); }, 250);
    ta.addEventListener('input', onInput);
    col.addEventListener('dragover', (ev) => { if (hasFile(ev)) { ev.preventDefault(); ev.stopPropagation(); col.classList.add('drop'); } });
    col.addEventListener('dragleave', (ev) => { if (!col.contains(ev.relatedTarget)) col.classList.remove('drop'); });
    col.addEventListener('drop', (ev) => {
      col.classList.remove('drop');
      els.pane.classList.remove('drop');
      const f = ev.dataTransfer.files[0];
      if (f) { ev.preventDefault(); ev.stopPropagation(); readFile(f, i); }
    });
    col.append(head, ta);
    els.files.appendChild(col);
    return { ta, sum };
  });

  function renderFiles() {
    state.env.forEach((e, i) => {
      const { ta, sum } = fileCols[i];
      if (ta.value !== e.text) ta.value = e.text;
      const d = e.data;
      sum.textContent = !d ? 'empty'
        : [e.file, `${fmt(d.keys.length)} keys`, d.langs.length ? d.langs.join(', ') : d.format].filter(Boolean).join(' · ') +
          (e.on ? '' : ' · switched off');
      sum.title = sum.textContent;
    });
  }

  function setText(i, text, file) {
    const e = state.env[i];
    e.text = text;
    e.file = file;
    e.on = true;
    save(i);
    compare();
  }

  function readFile(f, i) {
    const r = new FileReader();
    r.onload = () => setText(i, String(r.result), f.name);
    r.readAsText(f);
  }

  // Files dropped anywhere else on the panel: each goes to the environment its
  // name mentions, the rest fill the empty slots, then the others in order.
  const hasFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  els.pane.addEventListener('dragover', (e) => { if (hasFile(e)) { e.preventDefault(); els.pane.classList.add('drop'); } });
  els.pane.addEventListener('dragleave', (e) => { if (!els.pane.contains(e.relatedTarget)) els.pane.classList.remove('drop'); });
  els.pane.addEventListener('drop', (e) => {
    els.pane.classList.remove('drop');
    const files = [...e.dataTransfer.files].slice(0, ENVS.length);
    if (!files.length) return;
    e.preventDefault();
    const taken = new Set();
    const slot = new Map();
    const PAT = [/prod/i, /stag/i, /test|qa/i];
    for (const f of files) {
      const i = PAT.findIndex((p, j) => !taken.has(j) && p.test(f.name));
      if (i !== -1) { slot.set(f, i); taken.add(i); }
    }
    for (const f of files) {
      if (slot.has(f)) continue;
      let i = state.env.findIndex((env, j) => !taken.has(j) && !env.text.trim());
      if (i === -1) i = state.env.findIndex((_, j) => !taken.has(j));
      slot.set(f, i);
      taken.add(i);
    }
    for (const [f, i] of slot) readFile(f, i);
  });

  // ---------------------------------------------------------------- selection

  function reveal(path) {
    const node = findNode(state.tree, path);
    if (!node) { select(path); return; }
    for (let n = node.parent; n && n.parent; n = n.parent) state.expanded.add(n.path);
    state.selected = path;
    if (state.view === 'files') setView('outline');
    else render();
    if (state.view === 'outline') {
      const row = els.outline.querySelector(`.row[data-path="${cssEsc(path)}"]`);
      if (row) { row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); }
    } else {
      const cell = els.mapCanvas.querySelector('.cell.sel');
      if (cell) cell.scrollIntoView({ block: 'center', inline: 'center' });
    }
  }

  function select(path) {
    state.selected = path;
    els.outline.querySelectorAll('.row.sel').forEach((r) => r.classList.remove('sel'));
    const row = els.outline.querySelector(`.row[data-path="${cssEsc(path)}"]`);
    if (row) row.classList.add('sel');
    renderSelected();
  }

  // The selected key's values side by side: a row per language, a column per
  // environment. Equal values share a colour; where a value differs from the
  // first environment's, the differing stretch is marked.
  function renderSelected() {
    const p = state.selected;
    const n = p && findNode(state.fullTree, p);
    if (!n) { els.selected.hidden = true; return; }
    els.selected.hidden = false;
    els.selectedPath.innerHTML = showSpaces(p) + esc(n.children.size ? (n.isKey ? '  (key, and prefix of ' : '  (prefix of ') + fmt(n.count - (n.isKey ? 1 : 0)) + ' keys)' : '');
    const t = els.selectedTr;
    t.textContent = '';
    const r = n.isKey && state.recs.get(p);
    t.hidden = !r;
    if (!r) return;
    const A = state.active.map((i) => state.env[i].name);
    const head = t.insertRow();
    head.appendChild(document.createElement('th'));
    for (const env of A) {
      const th = document.createElement('th');
      th.textContent = env;
      head.appendChild(th);
    }
    if (r.absent) {
      const tr = t.insertRow();
      tr.className = 'diff';
      const th = document.createElement('th');
      th.textContent = 'key';
      tr.appendChild(th);
      r.present.forEach((pr) => {
        const td = tr.insertCell();
        td.textContent = pr ? 'present' : 'absent';
        td.className = pr ? 'v0' : 'missing';
      });
    }
    state.langs.forEach((l, i) => {
      const tr = t.insertRow();
      const s = r.st[i];
      if (differs(s)) tr.className = 'diff';
      const th = document.createElement('th');
      th.textContent = l + (s.changed ? ' ≠' : '');
      tr.appendChild(th);
      const vs = r.vals[i];
      const groups = [];
      const ref = vs.find(filled);
      vs.forEach((v, j) => {
        const td = tr.insertCell();
        if (!filled(v)) {
          td.className = 'missing';
          td.textContent = !r.present[j] ? 'absent' : v == null ? 'no column' : 'empty';
          return;
        }
        let g = groups.indexOf(v);
        if (g === -1) { groups.push(v); g = groups.length - 1; }
        td.className = 'v' + Math.min(g, 3);
        td.innerHTML = s.changed && v !== ref ? diffHtml(ref, v) : visible(v);
      });
    });
  }

  // The value with what can't be seen made visible: leading and trailing
  // spaces as ␣, tabs, no-break and other odd spaces always.
  function visible(v) {
    const lead = v.length - v.replace(/^ +/, '').length;
    const trail = v.length - v.replace(/ +$/, '').length;
    let html = '';
    let i = 0;
    for (const ch of v) {
      if (ch === ' ' && (i < lead || i >= v.length - trail)) html += '<span class="ws" title="space">␣</span>';
      else if (ch !== ' ' && ch !== '\n' && /\s/.test(ch)) html += showSpaces(ch);
      else html += esc(ch);
      i += ch.length;
    }
    return html;
  }
  // v against the reference: the common start and end stay plain, the middle
  // (what actually differs) is marked, with every space in it shown.
  function diffHtml(ref, v) {
    let a = 0;
    while (a < ref.length && a < v.length && ref[a] === v[a]) a++;
    let b = 0;
    while (b < ref.length - a && b < v.length - a && ref[ref.length - 1 - b] === v[v.length - 1 - b]) b++;
    const mid = v.slice(a, v.length - b);
    return visible(v.slice(0, a)) +
      (mid ? `<mark class="d">${showSpaces(mid)}</mark>` : '<mark class="d gap" title="something was removed here"></mark>') +
      visible(v.slice(v.length - b));
  }

  function showSpaces(text) {
    let html = '';
    for (const ch of text) {
      if (ch === ' ') html += '<span class="ws" title="space">␣</span>';
      else if (ch === '\t') html += '<span class="ws" title="tab">→</span>';
      else if (ch === '\n' || ch === '\r') html += '<span class="ws" title="line break">↵</span>';
      else if (ch === '\u00a0') html += '<span class="ws" title="no-break space (U+00A0)">◦</span>';
      else if (/\s/.test(ch)) html += `<span class="ws" title="whitespace (U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})">◦</span>`;
      else html += esc(ch);
    }
    return html;
  }

  const COPY_ICON = $('copy').innerHTML;
  // A small copy icon for one key in a list; copies the key exactly as written.
  function copyKeyButton(key) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn small';
    b.title = 'Copy key';
    b.setAttribute('aria-label', 'Copy key');
    b.innerHTML = COPY_ICON;
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(key);
        b.innerHTML = DONE_ICON;
        b.classList.add('done');
        b.title = 'Copied';
      } catch (e) { b.title = 'Copy failed'; }
      setTimeout(() => { b.innerHTML = COPY_ICON; b.classList.remove('done'); b.title = 'Copy key'; }, 1200);
    };
    return b;
  }
  const DONE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  $('copy').onclick = async () => {
    const b = $('copy');
    try {
      await navigator.clipboard.writeText(state.selected);
      b.innerHTML = DONE_ICON;
      b.classList.add('done');
      b.title = 'Copied';
    } catch (e) {
      b.title = 'Copy failed';
    }
    setTimeout(() => { b.innerHTML = COPY_ICON; b.classList.remove('done'); b.title = 'Copy key'; }, 1200);
  };

  // ---------------------------------------------------------------- helpers

  // Thousands split by a no-break space: 15 861.
  function fmt(n) { return n.toLocaleString('en').replace(/,/g, '\u00a0'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/["\\]/g, '\\$&'); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function save(i) {
    const e = state.env[i];
    try {
      localStorage.setItem(STORE + e.name, e.text);
      localStorage.setItem(STORE + e.name + '.file', e.file);
    } catch (err) { /* private mode or too big */ }
  }
  function load(name) { try { return localStorage.getItem(STORE + name); } catch (e) { return null; } }

  // ---------------------------------------------------------------- wiring

  els.search.addEventListener('input', debounce(() => {
    state.query = els.search.value;
    applyFilter();
  }, 150));
  const regexBtn = $('regex');
  const syncRegex = () => {
    regexBtn.setAttribute('aria-pressed', String(state.regex));
    els.search.placeholder = state.regex ? 'Filter keys (regex)…' : 'Filter keys…';
  };
  syncRegex();
  regexBtn.addEventListener('click', () => {
    state.regex = !state.regex;
    try { localStorage.setItem(STORE + 'regex', state.regex ? '1' : '0'); } catch (e) { /* private mode */ }
    syncRegex();
    applyFilter();
    els.search.focus();
  });
  els.show.addEventListener('change', () => { state.show = els.show.value; applyFilter(); });
  els.lang.addEventListener('change', () => {
    state.lang = Number(els.lang.value);
    if (state.show !== 'all') applyFilter();
    else render();
  });

  $('expand').onclick = () => { openAll(state.tree, 20000); renderTree(); };
  $('collapse').onclick = () => { state.expanded = new Set(); renderTree(); };

  function shownKeys() {
    const out = [];
    (function walk(n) {
      if (n.isKey) out.push(n.path);
      for (const c of kids(n)) walk(c);
    })(state.tree);
    return out;
  }
  $('copy-keys').onclick = async () => {
    const b = $('copy-keys');
    const keys = shownKeys();
    try {
      await navigator.clipboard.writeText(keys.join('\n') + (keys.length ? '\n' : ''));
      b.textContent = `Copied ${fmt(keys.length)} key${keys.length === 1 ? '' : 's'}`;
    } catch (e) {
      b.textContent = 'Copy failed';
    }
    setTimeout(() => (b.textContent = 'Copy visible keys'), 1600);
  };

  function setView(view) {
    state.view = view;
    document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x.dataset.view === view));
    els.files.hidden = view !== 'files';
    els.outline.hidden = view !== 'outline';
    els.map.hidden = view !== 'map';
    els.pane.classList.toggle('raw-view', view === 'files');
    render();
  }
  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => setView(b.dataset.view); });

  let lastW = 0;
  new ResizeObserver(() => {
    const w = els.mapScroll.clientWidth;
    if (state.view === 'map' && w && w !== lastW) { lastW = w; renderMap(); }
  }).observe(els.mapScroll);

  // Start from what was saved; with nothing saved at all, from the samples.
  const saved = ENVS.map((name) => load(name));
  const none = saved.every((s) => s == null || !s.trim());
  state.env.forEach((e, i) => {
    e.text = none ? SAMPLES[e.name] : saved[i] || '';
    e.file = none ? `sample-${e.name}.csv` : (load(e.name + '.file') || '');
  });
  compare();
  // Open the first level that branches, so the sample shows something.
  if (state.fullTree.children.size === 1) state.expanded.add(shownChildren(state.fullTree)[0].node.path);
  render();
})();
