// Keytree: translation keys as a prefix tree whose edges are the parts between
// the dots, under an "all keys" root. Two views of the same tree, sharing which
// branches are open: an outline, and a map (an icicle chart: each column is one
// level; a closed cell is one line tall, an open one as tall as what it holds
// in the next column). Both start with
// only the first level showing; clicking a branch opens the level below it.
//
// A CSV with a key column and one column per language adds translation
// coverage: every node counts how many of the keys under it have a non-empty
// value in each language.
(function () {
  'use strict';

  const SAMPLE = [
    'key,en,cs,sk',
    'common.betslip.type.undefined,Undefined,Nedefinováno,',
    'common.betslipcontainer.content.emptybetslip.casino.button,Go to casino,Přejít do kasina,Prejsť do kasína',
    'common.betslipcontainer.content.emptybetslip.casino.subtitle,Pick a game and place a bet,Vyberte hru a vsaďte si,',
    'common.betslipcontainer.content.emptybetslip.casino.title,Your betslip is empty,Váš tiket je prázdný,Váš tiket je prázdny',
    'common.betslipcontainer.content.emptybetslip.subtitle,Add a selection to start,Přidejte tip a začněte,',
    'common.betslipcontainer.modal.counteroffer.headline,Counter offer,Protinabídka,Protiponuka',
    'common.lotteries.luckynumbers,Lucky numbers,Šťastná čísla,Šťastné čísla',
    'common.lotteries.topwin,Top win,Nejvyšší výhra,Najvyššia výhra',
    'common.lotteries.widget.title,Lotteries,Loterie,',
    'common.offer.badge.betbuilder,Bet Builder,Bet Builder,Bet Builder',
    'common.offer.home.top.events.no,No top events,,',
    'common.offer.home.top.events.title,Top events,Top události,Top udalosti',
    'common.offer.home.top.live.events.title,Top live events,Top živé události,',
    '"common.offer.link.show.all.events.of.type","Show all events of this type","Zobrazit všechny události, tohoto typu",',
    'common.offer.navigation.popular.title,Popular,Oblíbené,Obľúbené',
  ].join('\n');

  const STORE = 'keytree.input';
  const CHILD_LIMIT = 400;   // rows rendered per branch before "show more"
  const AUTO_ROWS = 80;      // open levels by default until about this many rows show

  // CSV header names: which column holds the key, and which columns are notes
  // rather than languages.
  const KEY_COL = /^(keys?|id|key ?name|translation ?key|string ?id|msgid|resource ?key|name|path)$/i;
  const META_COL = /^(desc|description|comments?|context|notes?|tags?|labels?|screenshot|max ?length|status|created|updated|modified|source ?file|file|developer ?comment|type|lock|locked|is ?locked|readonly|read ?only)$/i;

  const $ = (id) => document.getElementById(id);
  const els = {
    keys: $('keys'), search: $('search'),
    pane: $('tree-pane'), raw: $('raw'),
    stats: $('stats'), findings: $('findings'), outline: $('outline'),
    map: $('map'), mapHead: $('map-head'), mapScroll: $('map-scroll'), mapCanvas: $('map-canvas'),
    selected: $('selected'), selectedPath: $('selected-path'), selectedTr: $('selected-tr'),
    langTools: $('lang-tools'), lang: $('lang'), missing: $('missing'), hint: $('hint'),
  };

  const state = {
    view: 'outline',
    keys: [],
    langs: [],            // language column names (CSV only)
    values: null,         // Map key -> [value per language] (CSV only)
    fullTree: null,       // tree of every key
    tree: null,           // tree currently shown (filtered)
    query: '',
    lang: -1,             // language picked for coverage, -1 = all of them
    missingOnly: false,   // show only keys untranslated in the picked language(s)
    expanded: new Set(),  // paths of open branches
    savedExpanded: null,  // what was open before a filter took over
    selected: null,       // selected path
    stats: null,
  };

  // ---------------------------------------------------------------- parsing

  // Returns { keys, langs, values, findings, format }. Keys are taken exactly
  // as written: nothing is trimmed, lower-cased or merged. Whatever looks off
  // is reported in findings instead (see findIssues).
  // Accepts a CSV (key column + language columns), plain lines,
  // .properties / "key = value" / "key: value" lines, a JSON array of keys,
  // or a JSON object (nested or flat), which is flattened.
  function parseInput(text) {
    text = text.replace(/^﻿/, '');
    const t = text.trim();
    if (t[0] === '{' || t[0] === '[') {
      try {
        const data = JSON.parse(t);
        const out = [];
        if (Array.isArray(data)) data.forEach((k) => typeof k === 'string' && out.push(k));
        else flatten(data, '', out);
        return collect(out.map((key) => ({ key, line: null })), [], 'JSON');
      } catch (e) { /* not JSON after all */ }
    }
    const first = (t.split(/\r?\n/)[0] || '').trim();
    const delim = detectDelimiter(first);
    if (delim && !/^(#|\/\/|!|;|\[)/.test(first)) {
      const firstCell = parseCSV(first, delim)[0][0].trim();
      if (/^[^\s=:]+$/.test(firstCell)) return fromCSV(parseCSV(text, delim), delim);
    }
    // One key per line: the key is the line's first word, up to a space or
    // "=", ":", ",", ";" (so .properties and "key: value" lines work too).
    const out = [];
    text.split(/\r?\n/).forEach((line, i) => {
      const s = line.trim();
      if (!s || /^(#|\/\/|!|;|\[)/.test(s)) return;
      const m = s.match(/^["'`]?([^\s"'`=:,;]+)/);
      if (m) out.push({ key: m[1], line: i + 1 });
    });
    return collect(out, [], 'lines');
  }
  function flatten(obj, prefix, out) {
    for (const k of Object.keys(obj)) {
      const p = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) flatten(v, p, out);
      else out.push(p);
    }
  }

  // The delimiter that splits the first line most, outside quotes.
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
  // Each row remembers the line it starts on (row.line), for the findings.
  function parseCSV(text, d) {
    const rows = [];
    let row = [], field = '', q = false, line = 1, rowStart = 1;
    const end = () => { row.push(field); row.line = rowStart; rows.push(row); row = []; field = ''; };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else {
          if (ch === '\n') line++;
          field += ch;
        }
      } else if (ch === '"' && field === '') q = true;
      else if (ch === d) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        end();
        rowStart = ++line;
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
    // A header row either names its key column or doesn't look like a key
    // while the row under it does.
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
      if (!key.trim()) continue;  // a row without a key
      entries.push({ key, line: r.line, vals: langCols.map(({ c }) => (r[c] || '').trim()) });
    }
    return collect(entries, langCols.map((l) => l.name), format);
  }

  // Entries in file order → the distinct keys, their translations, findings.
  // A key written twice is still one key in the tree; its first row's
  // translations count and the repeat is listed under findings.
  function collect(entries, langs, format) {
    const first = new Map();     // key → its first entry
    const values = langs.length ? new Map() : null;
    const repeats = [];
    for (const e of entries) {
      if (first.has(e.key)) { repeats.push({ key: e.key, line: e.line, first: first.get(e.key).line }); continue; }
      first.set(e.key, e);
      if (values) values.set(e.key, e.vals);
    }
    const keys = [...first.keys()];
    return { keys, langs, values, format, findings: findIssues(keys, first, repeats) };
  }

  // Keys worth a second look. Each finding: { key, line, note? }.
  function findIssues(keys, first, repeats) {
    const line = (k) => first.get(k).line;
    const whitespace = keys.filter((k) => /\s/.test(k)).map((k) => ({ key: k, line: line(k) }));
    const byLower = new Map();
    for (const k of keys) {
      const l = k.toLowerCase();
      if (!byLower.has(l)) byLower.set(l, []);
      byLower.get(l).push(k);
    }
    const casing = [];
    for (const group of byLower.values()) {
      if (group.length < 2) continue;
      group.forEach((k) => casing.push({
        key: k, line: line(k),
        note: 'same as ' + group.filter((o) => o !== k).join(', '),
      }));
    }
    const caps = keys.filter((k) => /\p{Lu}/u.test(k) && !/\p{Ll}/u.test(k)).map((k) => ({ key: k, line: line(k) }));
    const single = keys.filter((k) => !k.includes('.')).map((k) => ({ key: k, line: line(k) }));
    const repeated = repeats.map((r) => ({ key: r.key, line: r.line, note: r.first ? `first on line ${r.first}` : 'listed twice' }));
    return [
      { id: 'whitespace', title: 'Keys containing whitespace', hint: 'Spaces, tabs or line breaks anywhere in the key, leading and trailing included. Shown as ␣, → and ↵.', items: whitespace },
      { id: 'casing', title: 'Keys that differ only in letter case', hint: 'Identical once lower-cased.', items: casing },
      { id: 'caps', title: 'ALL.CAPS keys', hint: 'Every letter in the key is upper-case.', items: caps },
      { id: 'single', title: 'Single-word keys', hint: 'No period, so they sit directly under “all keys”.', items: single },
      { id: 'repeated', title: 'Keys written more than once', hint: 'Exactly the same key on another row. The tree shows it once, with the first row’s translations.', items: repeated },
    ];
  }

  function translated(key, li) {
    const v = state.values && state.values.get(key);
    return !!(v && v[li]);
  }
  function missingIn(key) {
    if (state.lang >= 0) return !translated(key, state.lang);
    return state.langs.some((_, i) => !translated(key, i));
  }

  // ---------------------------------------------------------------- the tree

  function makeNode(name, path, parent) {
    return { name, path, parent, children: new Map(), isKey: false, count: 0, tr: null, sorted: null };
  }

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
    // count: keys under the node (itself included); tr[i]: of those, how many
    // have a value in language i.
    const L = state.langs.length;
    (function count(n) {
      n.count = n.isKey ? 1 : 0;
      n.tr = new Array(L).fill(0);
      if (n.isKey) for (let i = 0; i < L; i++) if (translated(n.path, i)) n.tr[i]++;
      for (const c of n.children.values()) {
        count(c);
        n.count += c.count;
        for (let i = 0; i < L; i++) n.tr[i] += c.tr[i];
      }
    })(root);
    return root;
  }

  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  function kids(node) {
    if (!node.sorted) node.sorted = [...node.children.values()].sort((a, b) => collator.compare(a.name, b.name));
    return node.sorted;
  }

  // Children as shown: a chain of single-child, non-key nodes folds into one
  // row labelled "a.b.c"; the row stands for the chain's end.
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

  function computeStats(root, data) {
    let nodes = 0, maxDepth = 0, conflicts = 0;
    (function walk(n, d) {
      if (n !== root) nodes++;
      if (d > maxDepth) maxDepth = d;
      if (n.isKey && n.children.size) conflicts++;
      for (const c of n.children.values()) walk(c, d + 1);
    })(root, 0);
    return { keys: data.keys.length, nodes, maxDepth, conflicts, top: root.children.size };
  }

  // Whole percent, rounded down, so 99.6 % doesn't claim to be done.
  function pct(done, total) {
    if (!total) return 0;
    return done === total ? 100 : Math.floor((done / total) * 100);
  }

  // ---------------------------------------------------------------- input → state

  function readInput() {
    const data = parseInput(els.keys.value);
    const langsChanged = data.langs.join('\u0000') !== state.langs.join('\u0000');
    state.keys = data.keys;
    state.langs = data.langs;
    state.values = data.values;
    state.format = data.format;
    state.findings = data.findings;
    if (langsChanged) state.lang = -1;
    state.fullTree = buildTree(state.keys);
    state.stats = computeStats(state.fullTree, data);
    renderFindings();
    renderLangTools();
    applyFilter();
  }

  function applyFilter() {
    const q = state.query.trim().toLowerCase();
    const missing = state.missingOnly && state.langs.length;
    if (q || missing) {
      state.tree = buildTree(state.keys.filter((k) =>
        (!q || k.toLowerCase().includes(q)) && (!missing || missingIn(k))));
      // Open everything that leads to a hit, as long as it stays readable;
      // what was open before comes back once the filter is cleared.
      if (!state.savedExpanded) state.savedExpanded = state.expanded;
      state.expanded = new Set();
      openAll(state.tree, 3000);
    } else {
      state.tree = state.fullTree;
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

  // ---------------------------------------------------------------- rendering

  function render() {
    renderStats();
    renderTree();
    renderSelected();
  }

  function renderTree() {
    if (state.view === 'map') renderMap();
    else if (state.view === 'outline') renderOutline();
    // The raw tab is the text box itself: nothing to draw.
  }

  function renderLangTools() {
    const has = state.langs.length > 0;
    els.langTools.hidden = !has;
    if (!has) { state.missingOnly = false; els.missing.checked = false; return; }
    const root = state.fullTree;
    els.lang.innerHTML = '';
    const all = new Option(`All languages (${state.langs.length})`, '-1');
    els.lang.add(all);
    state.langs.forEach((name, i) => els.lang.add(new Option(`${name} — ${pct(root.tr[i], root.count)} %`, String(i))));
    els.lang.value = String(state.lang);
  }

  function renderStats() {
    $('copy-keys').disabled = !(state.tree && state.tree.count);
    const s = state.stats;
    if (!s || !s.keys) { els.stats.textContent = ''; return; }
    const parts = [
      `<b>${fmt(s.keys)}</b> keys`,
      `<b>${fmt(s.nodes)}</b> nodes`,
      `<b>${s.top}</b> top-level`,
      `depth <b>${s.maxDepth}</b>`,
    ];
    if (state.langs.length) {
      const root = state.fullTree;
      parts.push(`${esc(state.format)}, ${state.langs.length} language${state.langs.length === 1 ? '' : 's'}: ` +
        state.langs.map((l, i) => `${esc(l)} <b>${pct(root.tr[i], root.count)} %</b>`).join(', '));
    }
    if (s.conflicts) parts.push(`<b>${s.conflicts}</b> ${s.conflicts === 1 ? 'key is' : 'keys are'} also a prefix <span title="Such keys can't be written as nested JSON">(marked KEY)</span>`);
    const found = (state.findings || []).filter((f) => f.items.length);
    if (found.length) {
      const n = found.reduce((a, f) => a + f.items.length, 0);
      parts.push(`<button type="button" class="link warn" id="findings-btn" aria-expanded="${!els.findings.hidden}">` +
        `${fmt(n)} finding${n === 1 ? '' : 's'}</button>`);
    }
    if (state.query.trim() || state.missingOnly) parts.unshift(`<b>${fmt(state.tree.count)}</b> shown`);
    els.stats.innerHTML = parts.join(' · ');
  }

  function emptyMessage() {
    if (!state.keys.length) return 'Paste some keys on the left, or open a CSV with translations.';
    if (state.missingOnly && !state.query.trim()) return 'Nothing is missing. Every key is translated.';
    return 'No key matches the filter.';
  }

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
    // The root is always open: "all keys" with the first level under it.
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
    row.append(caret, name, count);
    if (state.langs.length) row.appendChild(coverage(root));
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

  // Languages the coverage chips are drawn for.
  function chipLangs() {
    return state.lang >= 0 ? [state.lang] : state.langs.map((_, i) => i);
  }

  // Coverage chips: a percentage per language on branches; on a plain key,
  // the language code, filled when translated and struck out when missing.
  function coverage(node) {
    const wrap = document.createElement('span');
    wrap.className = 'covs';
    const branch = node.children.size > 0;
    const vals = state.values.get(node.path);
    for (const i of chipLangs()) {
      const chip = document.createElement('span');
      const name = state.langs[i];
      if (branch) {
        // The coverage counts against the full tree, so a filter that hides
        // keys doesn't change the percentages.
        const full = findNode(state.fullTree, node.path) || node;
        const p = pct(full.tr[i], full.count);
        chip.className = 'cov';
        chip.style.setProperty('--h', hue(p));
        chip.textContent = `${name} ${p}%`;
        chip.title = `${name}: ${fmt(full.tr[i])} of ${fmt(full.count)} keys translated`;
      } else {
        const ok = !!(vals && vals[i]);
        chip.className = 'cov tick ' + (ok ? 'ok' : 'miss');
        chip.textContent = name;
        chip.title = ok ? `${name}: ${vals[i]}` : `${name}: missing`;
      }
      wrap.appendChild(chip);
    }
    return wrap;
  }

  // Only 100 % is green. Anything less runs from red (0 %) to a pale yellow
  // at 99 % (hue 54: #EEE59B at the map's light-theme saturation and
  // lightness), so even one missing translation stands out.
  function hue(p) { return p >= 100 ? '125' : String(Math.round((54 * p) / 99)); }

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
    if (state.langs.length) row.appendChild(coverage(node));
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
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e); }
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

  // The label is the tail of the node's full path; highlight the filter's hits
  // in the full path (so a query spanning a dot still lights up) and keep only
  // what falls inside the label.
  function labelHtml(path, label) {
    const start = path.length - label.length;
    const q = state.query.trim().toLowerCase();
    const marks = new Array(label.length).fill(false);
    if (q) {
      const lp = path.toLowerCase();
      for (let i = lp.indexOf(q); i !== -1; i = lp.indexOf(q, i + 1)) {
        for (let j = Math.max(i, start); j < i + q.length; j++) if (j - start < label.length) marks[j - start] = true;
      }
    }
    if (!label) return EMPTY_SEG;
    let html = '', inMark = false;
    for (let i = 0; i < label.length; i++) {
      if (marks[i] !== inMark) { html += marks[i] ? '<mark>' : '</mark>'; inMark = marks[i]; }
      const ch = label[i];
      if (ch === '.') {
        // An empty part ("a..b", a leading or trailing dot) shows as ∅.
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

  // Like the outline, the map shows the children of the root and of every open
  // branch. Clicking a branch cell opens or closes the column to its right.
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

    // A closed cell is one line tall; an open one is as tall as its children
    // in the next column, plus a line for itself when it is a key too.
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
    const L0 = parseFloat(css.getPropertyValue('--map-l'));
    const Ls = parseFloat(css.getPropertyValue('--map-l-step'));
    const S = css.getPropertyValue('--map-s').trim();
    const covL = css.getPropertyValue('--cov-map-l').trim();
    const covS = css.getPropertyValue('--cov-map-s').trim();
    // With translations loaded, cells are coloured by how complete they are,
    // red (nothing) → green (everything): for the picked language, or for all
    // languages together (translated cells out of keys × languages). A plain
    // list of keys has nothing to measure, so its branches get hues instead.
    const L = state.langs.length;
    const li = L && state.lang >= 0 ? state.lang : -1;
    const complete = (n) => !L ? null
      : li >= 0 ? pct(n.tr[li], n.count)
      : pct(n.tr.reduce((a, b) => a + b, 0), n.count * L);

    // The "all keys" column is as wide as its label and numbers need, so
    // nothing in it is cut off; the other columns share what is left.
    const rootP = complete(root);
    const probe = document.createElement('div');
    probe.className = 'cell root';
    probe.style.cssText = 'visibility:hidden;width:auto;overflow:visible';
    probe.innerHTML = '<span>all keys</span><span class="n">' +
      esc(rootP == null ? fmt(root.count) : `${fmt(root.count)} · ${rootP} %`) + '</span>';
    canvas.appendChild(probe);
    const rootW = Math.max(96, Math.ceil(probe.getBoundingClientRect().width) + 4);
    probe.remove();
    const colW = Math.min(360, Math.max(150, Math.floor((W - rootW) / Math.max(depth, 1))));
    const colX = (d) => (d ? rootW + (d - 1) * colW : 0);
    canvas.style.width = colX(depth) + colW + 'px';
    canvas.style.height = H + 'px';
    const frag = document.createDocumentFragment();

    function cell(node, label, col, y, h, d, hueV) {
      const full = findNode(state.fullTree, node.path) || node;
      const branch = node.children.size > 0 && node !== root;
      const open = node === root || state.expanded.has(node.path);
      const div = document.createElement('div');
      div.className = 'cell' + (node.isKey ? ' k' : '') +
        (branch ? ' br' : '') + (node === root ? ' root' : '');
      div.style.left = colX(col) + 'px';
      div.style.top = y + 'px';
      div.style.width = (col ? colW : rootW) + 'px';
      div.style.height = h + 'px';
      const p = complete(full);
      if (p != null) div.style.background = `hsl(${hue(p)} ${covS} ${covL})`;
      else div.style.background = hueV == null
        ? 'var(--line-soft)'
        : `hsl(${hueV} ${S} ${Math.max(8, Math.min(96, L0 + d * Ls))}%)`;
      let tip = `${node.path || 'all keys'} — ${fmt(node.count)} key${node.count === 1 ? '' : 's'}`;
      if (state.langs.length) tip += '\n' + state.langs.map((l, i) => `${l}: ${pct(full.tr[i], full.count)} %`).join('\n');
      if (branch) tip += open ? '\nClick to close' : '\nClick to open';
      div.title = tip;
      if (node.path && node.path === state.selected) div.classList.add('sel');
      {
        if (branch) {
          const c = document.createElement('span');
          c.className = 'caret' + (open ? ' open' : '');
          c.textContent = '▶';
          div.appendChild(c);
        }
        const l = document.createElement('span');
        l.innerHTML = node === root ? 'all keys' : labelHtml(node.path, label);
        div.appendChild(l);
        if (node.children.size || p != null) {
          const n = document.createElement('span');
          n.className = 'n';
          n.textContent = p == null ? fmt(node.count)
            : node.children.size ? `${fmt(node.count)} · ${p} %`
            : p === 100 ? '✓'
            : li >= 0 ? 'missing'
            : 'missing ' + state.langs.filter((_, i) => !translated(node.path, i)).join(', ');
          div.appendChild(n);
        }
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

    cell(root, 'all keys', 0, 0, H, 0, null);
    // Children start below their parent's own line when the parent is a key
    // too. Hues are handed out at the first level that actually branches (with
    // a lone "common" on top, its children get the colours); above it, grey.
    (function place(node, d, y, hueV) {
      let cy = y + (node.isKey && node !== root ? ROW : 0);
      const items = shownChildren(node);
      const split = hueV == null && (items.length > 1 || node.isKey);
      items.forEach((it, i, arr) => {
        const h = heights.get(it.node);
        const hh = split ? Math.round((165 + i * 360 / arr.length) % 360) : hueV;
        cell(it.node, it.label, d + 1, cy, h, hh == null ? 0 : d + 1, hh);
        if (isOpen(it.node)) place(it.node, d + 1, cy, hh);
        cy += h;
      });
    })(root, 0, 0, null);

    canvas.appendChild(frag);
  }

  function renderMapHead() {
    const what = !state.langs.length ? null
      : state.lang >= 0 ? `${state.langs[state.lang]} translations`
      : 'translations in all languages';
    els.mapHead.textContent = what
      ? `Coloured by how complete the ${what} are, from red (none) to green (all). Each branch shows its keys · % translated. Click a branch to open the level below it.`
      : 'Click a branch to open the level below it. The number is how many keys it holds.';
  }

  // ---------------------------------------------------------------- findings

  // The list behind "N findings": one section per kind, each key clickable
  // (opens the tree down to it and selects it), with its line in the input.
  function renderFindings() {
    const sections = (state.findings || []).filter((f) => f.items.length);
    els.findings.textContent = '';
    if (!sections.length) { els.findings.hidden = true; return; }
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
      for (const d of f.items) {
        const li = document.createElement('li');
        const where = document.createElement('span');
        where.className = 'ln';
        where.textContent = d.line ? `line ${d.line}` : '';
        const k = document.createElement('button');
        k.type = 'button';
        k.className = 'key';
        k.innerHTML = showSpaces(d.key);
        k.title = 'Show in the tree';
        k.onclick = () => reveal(d.key);
        li.append(where, k);
        if (d.note) {
          const note = document.createElement('span');
          note.className = 'note';
          note.textContent = d.note;
          li.appendChild(note);
        }
        ul.appendChild(li);
      }
      sec.append(head, ul);
      els.findings.appendChild(sec);
    }
  }

  els.stats.addEventListener('click', (e) => {
    if (e.target.id !== 'findings-btn') return;
    els.findings.hidden = !els.findings.hidden;
    e.target.setAttribute('aria-expanded', String(!els.findings.hidden));
  });

  // Open every branch on the way to a key, select it and scroll to it.
  function reveal(path) {
    const node = findNode(state.tree, path);
    if (!node) { select(path); return; }  // hidden by the filter
    for (let n = node.parent; n && n.parent; n = n.parent) state.expanded.add(n.path);
    state.selected = path;
    render();
    if (state.view === 'raw') setView('outline');
    if (state.view === 'outline') {
      const row = els.outline.querySelector(`.row[data-path="${cssEsc(path)}"]`);
      if (row) { row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); }
    } else {
      const cell = els.mapCanvas.querySelector('.cell.sel');
      if (cell) cell.scrollIntoView({ block: 'center', inline: 'center' });
    }
  }

  // Whitespace made visible: ␣ for a space, → for a tab, ↵ for a line break,
  // ◦ for any other kind; an empty part between dots shows as ∅.
  function showSpaces(text) {
    let html = '';
    for (const ch of text) {
      if (ch === ' ') html += '<span class="ws" title="space">␣</span>';
      else if (ch === '\t') html += '<span class="ws" title="tab">→</span>';
      else if (ch === '\n' || ch === '\r') html += '<span class="ws" title="line break">↵</span>';
      else if (/\s/.test(ch)) html += '<span class="ws" title="whitespace">◦</span>';
      else html += esc(ch);
    }
    return html;
  }

  // ---------------------------------------------------------------- selection

  function select(path) {
    state.selected = path;
    els.outline.querySelectorAll('.row.sel').forEach((r) => r.classList.remove('sel'));
    const row = els.outline.querySelector(`.row[data-path="${cssEsc(path)}"]`);
    if (row) row.classList.add('sel');
    renderSelected();
  }

  function renderSelected() {
    const p = state.selected;
    const n = p && findNode(state.fullTree, p);
    if (!n) { els.selected.hidden = true; return; }
    els.selected.hidden = false;
    els.selectedPath.innerHTML = showSpaces(p) + esc(n.children.size ? (n.isKey ? '  (key, and prefix of ' : '  (prefix of ') + fmt(n.count - (n.isKey ? 1 : 0)) + ' keys)' : '');
    els.selectedTr.textContent = '';
    const vals = n.isKey && state.values && state.values.get(p);
    els.selectedTr.hidden = !vals;
    if (vals) {
      state.langs.forEach((l, i) => {
        const dt = document.createElement('dt');
        dt.textContent = l;
        const dd = document.createElement('dd');
        if (vals[i]) dd.textContent = vals[i];
        else { dd.textContent = 'missing'; dd.className = 'missing'; }
        els.selectedTr.append(dt, dd);
      });
    }
  }

  // Copy icon next to the selected key; it turns into a tick for a moment.
  const COPY_ICON = $('copy').innerHTML;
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

  function fmt(n) { return n.toLocaleString('en'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/["\\]/g, '\\$&'); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function save() { try { localStorage.setItem(STORE, els.keys.value); } catch (e) { /* private mode or too big */ } }
  function load() { try { return localStorage.getItem(STORE); } catch (e) { return null; } }

  // ---------------------------------------------------------------- wiring

  const onInput = debounce(() => { save(); readInput(); }, 200);
  els.keys.addEventListener('input', onInput);

  els.search.addEventListener('input', debounce(() => {
    state.query = els.search.value;
    applyFilter();
  }, 150));

  els.lang.addEventListener('change', () => {
    state.lang = Number(els.lang.value);
    if (state.missingOnly) applyFilter();
    else render();
  });
  els.missing.addEventListener('change', () => {
    state.missingOnly = els.missing.checked;
    applyFilter();
  });

  $('expand').onclick = () => { openAll(state.tree, 20000); renderTree(); };
  $('collapse').onclick = () => { state.expanded = new Set(); renderTree(); };

  // Every key in the tree as filtered (text filter and "Untranslated only"),
  // in the tree's order, whether or not its branch is open.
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

  // Tabs: Raw (the input text), Outline and Map (the tree drawn from it).
  function setView(view) {
    state.view = view;
    document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x.dataset.view === view));
    els.raw.hidden = view !== 'raw';
    els.outline.hidden = view !== 'outline';
    els.map.hidden = view !== 'map';
    els.pane.classList.toggle('raw-view', view === 'raw');
    render();
    if (view === 'raw') els.keys.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => setView(b.dataset.view); });

  let lastW = 0;
  new ResizeObserver(() => {
    const w = els.mapScroll.clientWidth;
    if (state.view === 'map' && w && w !== lastW) { lastW = w; renderMap(); }
  }).observe(els.mapScroll);


  function readFile(f) {
    const r = new FileReader();
    r.onload = () => { els.keys.value = String(r.result); save(); readInput(); };
    r.readAsText(f);
  }
  // A file dropped anywhere on the panel replaces the raw text, on any tab.
  const hasFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  els.pane.addEventListener('dragover', (e) => { if (hasFile(e)) { e.preventDefault(); els.pane.classList.add('drop'); } });
  els.pane.addEventListener('dragleave', (e) => { if (!els.pane.contains(e.relatedTarget)) els.pane.classList.remove('drop'); });
  els.pane.addEventListener('drop', (e) => {
    els.pane.classList.remove('drop');
    const f = e.dataTransfer.files[0];
    if (f) { e.preventDefault(); readFile(f); }
  });

  const saved = load();
  els.keys.value = saved != null && saved.trim() ? saved : SAMPLE;
  readInput();
})();
