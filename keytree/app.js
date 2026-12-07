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
    keys: $('keys'), file: $('file'), search: $('search'), compact: $('compact'),
    stats: $('stats'), outline: $('outline'),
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
    compact: true,
    expanded: new Set(),  // paths of open branches
    savedExpanded: null,  // what was open before a filter took over
    selected: null,       // selected path
    stats: null,
  };

  // ---------------------------------------------------------------- parsing

  // Returns { keys, langs, values, inputCount, format }.
  // Accepts a CSV (key column + language columns), plain lines,
  // .properties / "key = value" / "key: value" lines, a JSON array of keys,
  // or a JSON object (nested or flat), which is flattened.
  function parseInput(text) {
    text = text.replace(/^\uFEFF/, '');
    const t = text.trim();
    if (t[0] === '{' || t[0] === '[') {
      try {
        const data = JSON.parse(t);
        const out = [];
        if (Array.isArray(data)) data.forEach((k) => typeof k === 'string' && out.push(k));
        else flatten(data, '', out);
        return plain(out.map(clean).filter(Boolean), 'JSON');
      } catch (e) { /* not JSON after all */ }
    }
    const first = (t.split(/\r?\n/)[0] || '').trim();
    const delim = detectDelimiter(first);
    if (delim && !/^(#|\/\/|!|;|\[)/.test(first)) {
      const firstCell = parseCSV(first, delim)[0][0].trim();
      if (/^[^\s=:]+$/.test(firstCell)) return fromCSV(parseCSV(text, delim), delim);
    }
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || /^(#|\/\/|!|;|\[)/.test(s)) continue;
      const m = s.match(/^["'`]?([^\s"'`=:,;]+)/);
      if (m) out.push(clean(m[1]));
    }
    return plain(out.filter(Boolean), 'lines');
  }
  function plain(list, format) {
    return { keys: [...new Set(list)], langs: [], values: null, inputCount: list.length, format };
  }
  function flatten(obj, prefix, out) {
    for (const k of Object.keys(obj)) {
      const p = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) flatten(v, p, out);
      else out.push(p);
    }
  }
  function clean(k) {
    return k.split('.').filter(Boolean).join('.');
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
  function parseCSV(text, d) {
    const rows = [];
    let row = [], field = '', q = false;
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
        row.push(field); rows.push(row); row = []; field = '';
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  function fromCSV(rows, delim) {
    if (!rows.length) return plain([], 'CSV');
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
    const values = new Map();
    let inputCount = 0;
    for (const r of rows.slice(hasHeader ? 1 : 0)) {
      const key = clean((r[keyCol] || '').trim());
      if (!key) continue;
      inputCount++;
      const vals = langCols.map(({ c }) => (r[c] || '').trim());
      const had = values.get(key);
      if (had) vals.forEach((v, i) => { if (v && !had[i]) had[i] = v; });
      else values.set(key, vals);
    }
    return {
      keys: [...values.keys()],
      langs: langCols.map((l) => l.name),
      values,
      inputCount,
      format: 'CSV' + (delim === '\t' ? ' (tab-separated)' : delim === ',' ? '' : ` (${delim}-separated)`),
    };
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
          child = makeNode(part, node.path ? node.path + '.' + part : part, node);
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

  // Children as shown: in compact mode a chain of single-child, non-key nodes
  // folds into one row labelled "a.b.c"; the row stands for the chain's end.
  function shownChildren(node) {
    return kids(node).map((c) => {
      let label = c.name;
      if (state.compact) {
        while (!c.isKey && c.children.size === 1) {
          c = c.children.values().next().value;
          label += '.' + c.name;
        }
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
    return { keys: data.keys.length, dupes: data.inputCount - data.keys.length, nodes, maxDepth, conflicts, top: root.children.size };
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
    if (langsChanged) state.lang = -1;
    state.fullTree = buildTree(state.keys);
    state.stats = computeStats(state.fullTree, data);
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
    else renderOutline();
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
    if (s.dupes) parts.push(`${fmt(s.dupes)} duplicate${s.dupes === 1 ? '' : 's'} merged`);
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
    let html = '', inMark = false;
    for (let i = 0; i < label.length; i++) {
      if (marks[i] !== inMark) { html += marks[i] ? '<mark>' : '</mark>'; inMark = marks[i]; }
      const ch = label[i];
      html += ch === '.' ? '<span class="dot">.</span>' : esc(ch);
    }
    if (inMark) html += '</mark>';
    return html;
  }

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
    const rootW = 96;
    const colW = Math.min(360, Math.max(150, Math.floor((W - rootW) / Math.max(depth, 1))));
    const colX = (d) => (d ? rootW + (d - 1) * colW : 0);
    const H = heights.get(root);
    canvas.style.width = colX(depth) + colW + 'px';
    canvas.style.height = H + 'px';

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
        l.textContent = label;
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
    els.selectedPath.textContent = p + (n.children.size ? (n.isKey ? '  (key, and prefix of ' : '  (prefix of ') + fmt(n.count - (n.isKey ? 1 : 0)) + ' keys)' : '');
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

  $('copy').onclick = async () => {
    const b = $('copy');
    try {
      await navigator.clipboard.writeText(state.selected);
      b.textContent = 'Copied';
    } catch (e) {
      b.textContent = 'Copy failed';
    }
    setTimeout(() => (b.textContent = 'Copy'), 1200);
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

  els.compact.addEventListener('change', () => {
    state.compact = els.compact.checked;
    if (state.query.trim() || state.missingOnly) { state.expanded = new Set(); openAll(state.tree, 3000); }
    renderTree();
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
    setTimeout(() => (b.textContent = 'Copy all keys'), 1600);
  };

  document.querySelectorAll('[data-view]').forEach((b) => {
    b.onclick = () => {
      state.view = b.dataset.view;
      document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
      els.outline.hidden = state.view !== 'outline';
      els.map.hidden = state.view !== 'map';
      render();
    };
  });

  let lastW = 0;
  new ResizeObserver(() => {
    const w = els.mapScroll.clientWidth;
    if (state.view === 'map' && w && w !== lastW) { lastW = w; renderMap(); }
  }).observe(els.mapScroll);

  $('sample').onclick = () => { els.keys.value = SAMPLE; save(); readInput(); };
  $('clear').onclick = () => { els.keys.value = ''; save(); readInput(); els.keys.focus(); };
  $('load-file').onclick = () => els.file.click();
  els.file.onchange = () => { if (els.file.files[0]) readFile(els.file.files[0]); els.file.value = ''; };

  function readFile(f) {
    const r = new FileReader();
    r.onload = () => { els.keys.value = String(r.result); save(); readInput(); };
    r.readAsText(f);
  }
  els.keys.addEventListener('dragover', (e) => { e.preventDefault(); els.keys.classList.add('drop'); });
  els.keys.addEventListener('dragleave', () => els.keys.classList.remove('drop'));
  els.keys.addEventListener('drop', (e) => {
    els.keys.classList.remove('drop');
    const f = e.dataTransfer.files[0];
    if (f) { e.preventDefault(); readFile(f); }
  });

  const saved = load();
  els.keys.value = saved != null && saved.trim() ? saved : SAMPLE;
  readInput();
})();
