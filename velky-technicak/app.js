/* Velký techničák (the big vehicle document): a quiz on the Czech vehicle
   registry. Each question offers two to four options; pick the one with the most
   vehicles. The chart then shows which years they come from, and you score by the
   size of your pick. Questions: data/questions.json. Counts: data/vehicles.json,
   built by scripts/build_data.py. */
(() => {
  "use strict";

  const ROUNDS = 10;      // questions per game, picked at random
  const MAX_POINTS = 100; // for the biggest option; a game is worth ROUNDS × this
  const COUNT_MS = 900;   // how long the counts take to roll up after an answer
  const MIN_BASE = 2000;  // a share is drawn only for years with at least this many vehicles

  // ---- language (Czech first, English second) -----------------------------

  const cs = (n, one, few, other) => ({ one, few })[new Intl.PluralRules("cs").select(n)] ?? other;
  const SOURCE = "https://dataovozidlech.cz/";
  const I18N = {
    cs: {
      title: "Velký techničák – čeho je v registru víc?",
      langGroup: "Jazyk",
      loading: "Načítám data…",
      loadFailed: (m) => `Nepodařilo se načíst data (${m}).`,
      round: (i, n) => `Otázka ${i} / ${n}`,
      points: "bodů",
      ask: "Kterých je v registru víc?", // the usual question; the results list leaves it out
      optionAria: (p, k) => `Možnost ${k}: ${p}`,
      vehicles: (n) => cs(n, "vozidlo", "vozidla", "vozidel"),
      best: "Trefa! Tady jich je nejvíc.",
      notBest: (p, n) => `Nejvíc: ${p} (${n}).`,
      gained: (n) => `+${n} ${cs(n, "bod", "body", "bodů")}`,
      next: "Další otázka",
      finish: "Výsledky",
      legendAll: "Klikněte na možnost a uvidíte v grafu jen ji.",
      legendOne: "Druhým kliknutím se vrátíte ke všem.",
      chartTitle: "Rok první registrace",
      counts: "počet vozidel podle roku, kdy byla poprvé registrována",
      share: "podíl mezi auty poprvé registrovanými v daném roce",
      curve: { cars: "všechna auta v registru podle roku první registrace", bikes: "všechny motorky v registru podle roku první registrace" },
      hint: "Nejdřív tipněte, pak se tu objeví graf.",
      asTable: "Tabulka",
      year: "Rok",
      all: "celkem",
      partial: (y, d) => `${y} (do ${d})`,
      paintOther: "ostatní",
      paintUnknown: "neuvedená",
      paintTitle: (p) => `Barvy: ${p}`,
      doneHead: "Hotovo! Celkem",
      outOf: (max, best, n) => `z ${max} možných · trefy ${best} z ${n}`,
      again: "Hrát znovu",
      yourPick: "váš tip",
      howTitle: "Jak hrát",
      howText: `Tipněte si, čeho je v českém registru vozidel nejvíc. Nejpočetnější možnost má <b>${MAX_POINTS}</b> bodů, ostatní tolik, kolik mají vozidel v poměru k ní. Hra má ${ROUNDS} otázek, tedy nejvýš <b>${ROUNDS * MAX_POINTS}</b> bodů.`,
      howData: (n, d) => `Počítají se vozidla, která jsou v registru vedená jako provozovaná (${n}), pokud otázka neříká jinak. To ještě neznamená, že opravdu jezdí. Historická, sportovní a diplomatická vozidla v datech nejsou. Data: <a href="${SOURCE}" target="_blank" rel="noopener">Ministerstvo dopravy, Data o vozidlech</a>, stav k ${d}.`,
    },
    en: {
      title: "Velký techničák – a quiz on the Czech vehicle registry",
      langGroup: "Language",
      loading: "Loading data…",
      loadFailed: (m) => `Failed to load the data (${m}).`,
      round: (i, n) => `Question ${i} / ${n}`,
      points: "points",
      ask: "Which are there more of?",
      optionAria: (p, k) => `Option ${k}: ${p}`,
      vehicles: (n) => (n === 1 ? "vehicle" : "vehicles"),
      best: "Spot on! Nothing here has more.",
      notBest: (p, n) => `The most: ${p} (${n}).`,
      gained: (n) => `+${n} point${n === 1 ? "" : "s"}`,
      next: "Next question",
      finish: "Results",
      legendAll: "Click an option to see it alone in the chart.",
      legendOne: "Click again to go back to all of them.",
      chartTitle: "Year of first registration",
      counts: "number of vehicles by the year they were first registered",
      share: "share among the cars first registered in each year",
      curve: { cars: "all registered cars by year of first registration", bikes: "all registered motorbikes by year of first registration" },
      hint: "Guess first, then the chart appears here.",
      asTable: "Table",
      year: "Year",
      all: "total",
      partial: (y, d) => `${y} (until ${d})`,
      paintOther: "other",
      paintUnknown: "not stated",
      paintTitle: (p) => `Colours: ${p}`,
      doneHead: "Done! Total",
      outOf: (max, best, n) => `out of ${max} · ${best} of ${n} spot on`,
      again: "Play again",
      yourPick: "your pick",
      howTitle: "How to play",
      howText: `Guess which option has the most vehicles in the Czech registry. The biggest one scores <b>${MAX_POINTS}</b> points, the others in proportion to it. A game has ${ROUNDS} questions, so at most <b>${ROUNDS * MAX_POINTS}</b> points. “Velký techničák” is the everyday name of the Czech vehicle registration document.`,
      howData: (n, d) => `What counts is vehicles the registry lists as in use (${n}), unless a question says otherwise. That doesn't mean they are really driven. Historic, sports and diplomatic vehicles aren't in the data. Data: <a href="${SOURCE}" target="_blank" rel="noopener">Czech Ministry of Transport</a>, as of ${d}.`,
    },
  };
  const LANG_KEY = "lang"; // shared with the other apps on the site: one language choice for all
  const lang = (() => {
    try { const v = localStorage.getItem(LANG_KEY); if (v && v in I18N) return v; } catch {}
    return "cs";
  })();
  const T = I18N[lang];
  const locale = lang === "cs" ? "cs-CZ" : "en-GB";
  const fmt = (n) => n.toLocaleString(locale);
  const pct = (x) => x.toLocaleString(locale, { style: "percent", maximumFractionDigits: x < 0.1 ? 1 : 0 });

  function applyI18n() {
    document.documentElement.lang = lang;
    document.title = T.title;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = T[el.dataset.i18n];
    for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", T[el.dataset.i18nLabel]);
    document.getElementById("how-text").innerHTML = T.howText;
    for (const b of document.querySelectorAll("#lang [data-lang]")) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
      // Switching reloads the page (a new game) so every text is redone.
      b.addEventListener("click", () => {
        if (b.dataset.lang === lang) return;
        try { localStorage.setItem(LANG_KEY, b.dataset.lang); } catch { return; }
        location.reload();
      });
    }
  }
  applyI18n();

  // One colour per option, as in Souboj rodů; the dark set is a little deeper so
  // the lines stay apart for colour-blind players.
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const OPT_COLORS = dark ? ["#e2571f", "#00a9c8", "#1f8f5a", "#8f6df0"] : ["#e4572e", "#00B8D9", "#2FA36B", "#7A52CC"];
  // Real paint. c: the colour itself, e: an outline where it would melt into the page.
  const PAINT = {
    gray: { c: "#8f959c" }, blue: { c: "#2f6fdb" }, red: { c: "#d2322d" }, green: { c: "#2e8f4d" }, brown: { c: "#8d5b35" },
    orange: { c: "#ee7a12" }, purple: { c: "#8f55cc" },
    white: dark ? { c: "#ffffff", on: "#15161a" } : { c: "#ffffff", e: "#a19c90" },
    black: dark ? { c: "#050506", e: "#8d9098" } : { c: "#23262b" },
    yellow: dark ? { c: "#f2c21a", on: "#15161a" } : { c: "#f5c518", e: "#ad8500" },
    other: { c: dark ? "#55575f" : "#c9c6be" }, unknown: { c: "transparent", e: dark ? "#55575f" : "#bdb9b0" },
  };

  const $ = (id) => document.getElementById(id);
  const $sidebar = $("sidebar"), $round = $("round"), $dots = $("dots"), $total = $("total");
  const $play = $("play"), $intro = $("intro"), $prompt = $("prompt"), $options = $("options");
  const $verdict = $("verdict"), $after = $("after"), $legend = $("legend"), $next = $("next");
  const $result = $("result"), $tip = $("tooltip");
  const $chart = $("chart"), $table = $("table"), $asTable = $("as-table"), $paint = $("paint");

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- data ---------------------------------------------------------------

  let questions = []; // [{ options: [key], cs, en: intro, ask: { cs, en }, base: "cars" | "bikes" if measured against all of them }]
  let data = null;    // { date, from: first year, total, bases: { cars: [per year] }, items: { key: { cs, en, n, y: [per year], c: { colour: n }, span } } }

  async function load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url.split("/").pop()}: HTTP ${r.status}`);
    return r.json();
  }

  // What a question's options need to be shown: name, count, colours.
  function optionOf(key, k) {
    const item = data.items[key], part = key.split(":")[1], paint = PAINT[part];
    const c = paint ? paint.c : OPT_COLORS[k], e = paint?.e;
    return { key, item, name: item[lang], n: item.n, painted: !!paint, c, e, g: e ?? c, on: paint?.on ?? "#fff" };
  }
  const styleOf = (o) => `--g:${o.g};--on:${o.on};--c:${o.c}${o.e ? `;--e:${o.e}` : ""}`;

  // ---- chart --------------------------------------------------------------

  const phoneMQ = matchMedia("(max-width: 640px)"); // keep in sync with style.css
  const isPhone = () => phoneMQ.matches;
  // Tell the CSS how tall the phone sheet is, so the chart ends above it.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--sheet-h", isPhone() ? $sidebar.offsetHeight + "px" : "0px");
  }).observe($sidebar);

  let view = null;  // what the chart shows: { kind, series, years, base, solo } or null before an answer
  let plot = null;  // where it was drawn: { x, y, years, … }, for the crosshair
  let cursor = -1;  // year under the crosshair, as an index into view.years

  // kind "count": vehicles per year, one line per option. "share": the same as a
  // part of all cars of that year. "curve": all cars, with the options' years filled in.
  function makeView(q, solo) {
    const opts = q.opts, lastYear = data.from + data.items[opts[0].key].y.length - 1;
    const base = q.base && data.bases[q.base];
    const kind = !base ? "count" : opts[0].item.span ? "curve" : "share";
    const shown = solo === null || kind === "curve" ? opts : [opts[solo]];
    // The years to show: without a thin tail of a few vehicles at either end, at least ten wide.
    const tail = (arr, all) => { let sum = 0; return arr.findIndex((v) => (sum += v) > 0.005 * all); };
    const end = lastYear - data.from;
    let first, last = end;
    if (base) first = base.findIndex((_, i) => base.slice(i).every((v) => v >= MIN_BASE));
    else {
      const sum = (o) => o.item.y.reduce((a, b) => a + b, 0);
      first = Math.min(...shown.map((o) => tail(o.item.y, sum(o)))) - 2;
      last = Math.min(end, end - Math.min(...shown.map((o) => tail([...o.item.y].reverse(), sum(o)))) + 2);
    }
    first = Math.max(0, Math.min(first, last - 10));
    const years = Array.from({ length: last - first + 1 }, (_, i) => data.from + first + i);
    const at = (arr) => arr.slice(first, last + 1);
    const series = kind === "curve"
      ? [{ name: T.all, c: "var(--muted)", v: at(base) }]
      : shown.map((o) => ({ ...o, v: at(o.item.y).map((v, i) => (kind === "share" ? v / base[first + i] : v)) }));
    return { kind, series, years, solo, opts, q, spans: kind === "curve" ? opts.map((o) => ({ ...o, span: o.item.span })) : [] };
  }

  // Round steps for the axis: about four gridlines.
  function ticks(max, n) {
    const raw = max / n, p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
    const out = [];
    for (let v = 0; v <= max * 1.0001; v += step) out.push(v);
    return out;
  }

  function drawChart(animate) {
    const W = $chart.clientWidth, H = $chart.clientHeight;
    $chart.classList.toggle("empty", !view);
    if (W < 60 || H < 60) { $chart.innerHTML = ""; plot = null; return; }
    const pad = { t: 22, r: 16, b: 24, l: 16 };
    const years = view ? view.years : Array.from({ length: 67 }, (_, i) => +data.date.slice(0, 4) - 66 + i);
    const max = view ? Math.max(...view.series.flatMap((s) => s.v)) : 1;
    const yt = ticks(view?.kind === "count" ? Math.max(max, 4) : max, H < 220 ? 3 : 5).filter((v) => view?.kind !== "count" || Number.isInteger(v));
    const label = (v) => view.kind === "share" ? pct(v) : fmt(v);
    if (view) pad.l = 12 + 7 * Math.max(...yt.map((v) => label(v).length));
    const x = (i) => pad.l + ((W - pad.l - pad.r) * i) / (years.length - 1);
    const y = (v) => H - pad.b - ((H - pad.t - pad.b) * v) / max;
    const y0 = y(0);

    let svg = "";
    if (view) for (const v of yt) {
      svg += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>` +
        `<text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${label(v)}</text>`;
    } else svg += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y0}" y2="${y0}"/>`;
    const every = [1, 2, 5, 10, 20].find((s) => (s * (W - pad.l - pad.r)) / years.length > 44) ?? 20;
    years.forEach((yr, i) => {
      if (yr % every === 0) svg += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`;
    });
    if (!view) {
      if (game && $result.hidden) svg += `<text class="hint" x="${W / 2}" y="${H / 2}" text-anchor="middle">${esc(T.hint)}</text>`;
      $chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${svg}</svg>`;
      plot = null;
      return;
    }

    const path = (v, a = 0) => v.map((n, i) => `${i ? "L" : "M"}${x(a + i).toFixed(1)} ${y(n).toFixed(1)}`).join("");
    const area = (v, a = 0) => `${path(v, a)}L${x(a + v.length - 1).toFixed(1)} ${y0}L${x(a).toFixed(1)} ${y0}Z`;
    let marks = "";
    for (const s of view.series) {
      if (view.series.length === 1) marks += `<path d="${area(s.v)}" fill="${s.e ?? s.c}" opacity="0.12"/>`;
      if (s.e) marks += `<path class="edge" d="${path(s.v)}" stroke="${s.e}"/>`;
      marks += `<path class="line" d="${path(s.v)}" stroke="${s.c}"/>`;
    }
    // The options' years: half a year to either side, so a single year is visible too.
    const labels = [];
    for (const s of view.spans) {
      const a = s.span[0] - years[0], b = s.span[1] - years[0], v = view.series[0].v;
      const mid = (i, j) => (v[i] + (v[j] ?? v[i])) / 2;
      const xs = [x(Math.max(0, a - 0.5)), x(Math.min(years.length - 1, b + 0.5))];
      const d = `M${xs[0]} ${y0}L${xs[0]} ${y(mid(a, a - 1))}` + v.slice(a, b + 1).map((n, i) => `L${x(a + i)} ${y(n)}`).join("") +
        `L${xs[1]} ${y(mid(b, b + 1))}L${xs[1]} ${y0}Z`;
      const on = view.solo === null || view.opts[view.solo].key === s.key;
      marks += `<path d="${d}" fill="${s.c}" opacity="${on ? 0.85 : 0.2}"/>`;
      const top = v.slice(a, b + 1).reduce((m, n, i, arr) => (n > arr[m] ? i : m), 0) + a;
      // Name it above its years; if that is taken, higher up, then lower down, but never over the axis.
      const at = y(v[top]), steps = [0, -20, -40, -60, -80, 20, 40, 60, 80];
      labels.push({ s, spots: steps.map((d) => [x((a + b) / 2), at + d]).filter(([, py]) => py === at || (py >= 24 && py <= y0)) });
    }
    if (view.kind !== "curve") for (const s of view.series) {
      // Name the line at its highest point, or lower down if that spot is taken.
      const order = s.v.map((_, i) => i).sort((i, j) => s.v[j] - s.v[i]);
      // No room anywhere along it: the free height nearest to its peak.
      const [px, py] = [x(order[0]), y(s.v[order[0]])], heights = [];
      for (let h = 24; h <= y0; h += 5) heights.push([px, h]);
      heights.sort((a, b) => Math.abs(a[1] - py) - Math.abs(b[1] - py));
      labels.push({ s, spots: [...order.map((i) => [x(i), y(s.v[i])]), ...heights] });
    }
    svg += `<g class="marks">${marks}</g>` + placeLabels(labels, view, W, pad, x, y);
    svg += `<g class="cursor"></g>`;
    const names = view.opts.map((o) => `${o.name}: ${fmt(o.n)}`).join(", ");
    $chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(`${T.chartTitle}. ${names}`)}">${svg}</svg>`;
    if (!animate) $chart.querySelector(".marks").style.animation = "none";
    plot = { x, y, y0, W, pad };
  }

  // Puts each name where it covers no other name and as little line as possible.
  function placeLabels(labels, view, W, pad, x, y) {
    const taken = [];
    return labels.map(({ s, spots }) => {
      const w = s.name.length * 7.4 + 18;
      let best = null;
      for (const [k, [px, py]] of spots.entries()) {
        if (k >= 40 && best) break; // far from the peak only if nothing nearer is free
        const left = Math.min(Math.max(px - w / 2, pad.l + 2), W - pad.r - w), top = Math.max(py - 24, 0);
        const box = [left, top, left + w, top + 17];
        if (taken.some((b) => box[0] < b[2] + 4 && box[2] + 4 > b[0] && box[1] < b[3] + 2 && box[3] + 2 > b[1])) continue;
        let hits = 0;
        for (const o of view.series) o.v.forEach((n, i) => {
          const qx = x(i), qy = y(n);
          if (qx > box[0] && qx < box[2] && qy > box[1] && qy < box[3]) hits++;
        });
        if (!best || hits < best.hits) best = { hits, box };
        if (!hits) break;
      }
      if (!best) return ""; // no room: the panel names it anyway
      taken.push(best.box);
      const [bx, by] = best.box;
      return `<circle cx="${bx + 5}" cy="${by + 9}" r="4.5" fill="${s.c}"${s.e ? ` stroke="${s.e}"` : ""}/>` +
        `<text class="name" x="${bx + 14}" y="${by + 13}">${esc(s.name)}</text>`;
    }).join("");
  }

  const yearName = (yr) => yr === +data.date.slice(0, 4) ? T.partial(yr, shortDate()) : String(yr);
  const shortDate = () => new Date(data.date + "T12:00").toLocaleDateString(locale, { day: "numeric", month: lang === "cs" ? "numeric" : "long" });

  // Crosshair and the numbers of one year.
  function moveCursor(i, clientX, clientY) {
    const g = $chart.querySelector(".cursor");
    if (!g || !plot || !view || i < 0) { hideCursor(); return; }
    cursor = i;
    const px = plot.x(i);
    g.innerHTML = `<line class="cross" x1="${px}" x2="${px}" y1="${plot.pad.t}" y2="${plot.y0}"/>` + view.series.map((s) =>
      `<circle cx="${px}" cy="${plot.y(s.v[i])}" r="4" fill="${s.c}" stroke="${s.e ?? "var(--bg)"}" stroke-width="1.5"/>`).join("");
    const rows = [...view.series].sort((a, b) => b.v[i] - a.v[i]);
    $tip.innerHTML = `<b>${esc(yearName(view.years[i]))}</b>` + rows.map((s) =>
      `<div style="--c:${s.c}${s.e ? `;--e:${s.e}` : ""}"><i></i>${esc(s.name)}<span class="num">${view.kind === "share" ? pct(s.v[i]) : fmt(s.v[i])}</span></div>`).join("");
    $tip.hidden = false;
    const box = $chart.getBoundingClientRect();
    const cx = clientX ?? box.left + px, cy = clientY ?? box.top + plot.pad.t;
    const left = cx + 14 + $tip.offsetWidth > innerWidth - 6 ? cx - 14 - $tip.offsetWidth : cx + 14;
    $tip.style.transform = `translate(${Math.max(6, left)}px, ${Math.min(Math.max(6, cy + 12), innerHeight - $tip.offsetHeight - 6)}px)`;
  }
  function hideCursor() {
    cursor = -1;
    $tip.hidden = true;
    const g = $chart.querySelector(".cursor");
    if (g) g.innerHTML = "";
  }
  const pointed = (e) => {
    if (!plot || !view) return hideCursor();
    const box = $chart.getBoundingClientRect(), n = view.years.length - 1;
    const i = Math.round(((e.clientX - box.left - plot.pad.l) / (plot.W - plot.pad.l - plot.pad.r)) * n);
    moveCursor(Math.min(n, Math.max(0, i)), e.clientX, e.clientY);
  };
  $chart.addEventListener("pointermove", pointed);
  $chart.addEventListener("pointerdown", pointed);
  $chart.addEventListener("pointerleave", hideCursor);
  $chart.addEventListener("focusout", hideCursor);
  $chart.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d || !view) return;
    e.preventDefault();
    const n = view.years.length;
    moveCursor(cursor < 0 ? (d > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, cursor + d)));
  });

  function drawTable() {
    const cell = (s, i) => (view.kind === "share" ? pct(s.v[i]) : fmt(s.v[i]));
    $table.innerHTML = `<table><thead><tr><th scope="col">${esc(T.year)}</th>${view.series.map((s) => `<th scope="col">${esc(s.name)}</th>`).join("")}</tr></thead><tbody>` +
      view.years.map((yr, i) => `<tr><th scope="row">${esc(yearName(yr))}</th>${view.series.map((s) => `<td>${cell(s, i)}</td>`).join("")}</tr>`).reverse().join("") + "</tbody></table>";
  }

  // One option alone: its most common colours as a bar in the real paint.
  function drawPaint() {
    const o = view && view.solo !== null && view.opts[view.solo], c = o && o.item.c;
    $paint.hidden = !c || view.kind !== "count";
    if ($paint.hidden) return;
    const named = Object.entries(c).filter(([k]) => k !== "other" && k !== "unknown").sort((a, b) => b[1] - a[1]);
    const top = named.slice(0, 5), rest = named.slice(5).reduce((s, [, n]) => s + n, c.other ?? 0);
    const rows = [...top, ["other", rest], ["unknown", c.unknown ?? 0]].filter(([, n]) => n / o.n >= 0.005);
    const word = (k) => k === "other" ? T.paintOther : k === "unknown" ? T.paintUnknown : data.colours[k][lang];
    const st = (k) => `--c:${PAINT[k].c}${PAINT[k].e ? `;--e:${PAINT[k].e}` : ""}`;
    $paint.innerHTML = `<div class="bar" role="img" aria-label="${esc(T.paintTitle(o.name))}">${rows.map(([k, n]) =>
      `<i style="${st(k)};flex:${n} 0 0" title="${esc(word(k))} ${pct(n / o.n)}"></i>`).join("")}</div>` +
      `<ul>${rows.map(([k, n]) => `<li><span class="sw" style="${st(k)}"></span>${esc(word(k))} <b>${pct(n / o.n)}</b></li>`).join("")}</ul>`;
  }

  let asTable = false;
  function render(animate) {
    const q = view?.q;
    $("chart-title").innerHTML = view ? `${esc(T.chartTitle)}<small>${esc(view.kind === "curve" ? T.curve[q.base] : T[view.kind === "share" ? "share" : "counts"])}</small>` : "";
    $asTable.hidden = !view;
    $asTable.setAttribute("aria-pressed", String(asTable));
    $table.hidden = !view || !asTable;
    $chart.hidden = !$table.hidden;
    drawPaint();
    hideCursor();
    if (!$table.hidden) drawTable();
    else drawChart(animate);
  }
  $asTable.addEventListener("click", () => { asTable = !asTable; render(false); });
  let size = "";
  new ResizeObserver(() => {
    const now = `${$chart.clientWidth}×${$chart.clientHeight}`;
    if (!data || $chart.hidden || now === size) return;
    size = now;
    hideCursor();
    drawChart(false);
  }).observe($chart);

  // ---- game ---------------------------------------------------------------

  let game = null; // { qs: [question with opts], round, total, answers: [{ pick, points, best }] }
  let rolling = 0; // id of the count-up animation running after an answer

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newGame() {
    // Options are shuffled too; colours and keys 1–4 follow the order shown.
    const qs = shuffle([...questions]).slice(0, ROUNDS).map((q) => ({ ...q, opts: shuffle([...q.options]).map(optionOf) }));
    game = { qs, round: 0, total: 0, answers: [] };
    rolling++;
    $total.textContent = "0";
    $result.hidden = true;
    $play.hidden = false;
    showQuestion();
  }

  function renderDots() {
    $dots.innerHTML = game.qs.map((_, i) => {
      const a = game.answers[i];
      return `<i class="${a ? (a.best ? "best" : "part") : i === game.round ? "now" : ""}"></i>`;
    }).join("");
  }

  function showQuestion() {
    const q = game.qs[game.round];
    rolling++;
    $total.textContent = fmt(game.total);
    $round.textContent = T.round(game.round + 1, game.qs.length);
    renderDots();
    $intro.textContent = q[lang];
    $prompt.textContent = q.ask[lang];
    $options.classList.remove("answered");
    $options.innerHTML = q.opts.map((o, k) =>
      `<button type="button" class="opt" data-k="${k}" style="${styleOf(o)}" aria-label="${esc(T.optionAria(o.name, k + 1))}">` +
        `<span class="fill"></span>` +
        `<span class="key" aria-hidden="true">${k + 1}</span>` +
        (o.painted ? `<span class="sw"></span>` : "") +
        `<span class="name">${esc(o.name)}</span>` +
        `<span class="res"><span class="cnt"></span><span class="pts"></span></span>` +
      `</button>`).join("");
    $verdict.innerHTML = "";
    $after.hidden = true;
    view = null;
    render(false);
  }

  function answer(pick) {
    const q = game.qs[game.round];
    const counts = q.opts.map((o) => o.n);
    const max = Math.max(...counts);
    const pointsOf = (n) => Math.round((MAX_POINTS * n) / max);
    const points = pointsOf(counts[pick]), best = counts[pick] === max;
    game.answers[game.round] = { pick, points, best };
    const from = game.total;
    game.total += points;

    $options.classList.add("answered");
    const btns = [...$options.querySelectorAll(".opt")];
    btns.forEach((b, k) => {
      b.removeAttribute("aria-label"); // from now on its text says more
      b.setAttribute("aria-pressed", "false");
      b.classList.toggle("picked", k === pick);
      b.classList.toggle("top", counts[k] === max);
      b.querySelector(".pts").textContent = `+${fmt(pointsOf(counts[k]))}`;
      if (k === pick) b.insertAdjacentHTML("beforeend", `<span class="tag">${esc(T.yourPick)}</span>`);
    });
    // Roll the counts, the bars and the total up together. The next question,
    // the results or a new game stops this roll (rolling = another id).
    const id = ++rolling;
    const t0 = performance.now();
    const step = (now) => {
      if (id !== rolling) return;
      const t = Math.min(1, Math.max(0, now - t0) / COUNT_MS), e = 1 - (1 - t) ** 3;
      btns.forEach((b, k) => {
        const n = Math.round(counts[k] * e);
        b.querySelector(".cnt").textContent = fmt(n);
        b.querySelector(".fill").style.width = (100 * counts[k] * e) / max + "%";
      });
      $total.textContent = fmt(Math.round(from + points * e));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);

    $verdict.className = best ? "good" : "meh";
    $verdict.innerHTML = `<b>${esc(T.gained(points))}</b> ` +
      esc(best ? T.best : T.notBest(q.opts[counts.indexOf(max)].name, `${fmt(max)} ${T.vehicles(max)}`));
    $legend.textContent = T.legendAll;
    $next.textContent = game.round + 1 < game.qs.length ? T.next : T.finish;
    $after.hidden = false;
    renderDots();
    // Phones: from now on "Jak hrát" stays out of the way of the chart.
    document.body.classList.add("played");
    view = makeView(q, null);
    render(true);
    $next.focus({ preventScroll: true });
  }

  // After the answer an option switches the chart to it alone, and back.
  function toggleOption(k) {
    const btns = [...$options.querySelectorAll(".opt")];
    const on = btns[k].getAttribute("aria-pressed") !== "true";
    btns.forEach((b, j) => b.setAttribute("aria-pressed", String(on && j === k)));
    $legend.textContent = on ? T.legendOne : T.legendAll;
    view = makeView(game.qs[game.round], on ? k : null);
    render(false);
  }
  const choose = (k) => (game.answers[game.round] ? toggleOption(k) : answer(k));

  function finish() {
    rolling++;
    $total.textContent = fmt(game.total);
    const n = game.qs.length, max = n * MAX_POINTS;
    $round.textContent = T.round(n, n);
    renderDots();
    $play.hidden = true;
    $result.hidden = false;
    $("score").textContent = fmt(game.total);
    $("score-desc").textContent = T.outOf(fmt(max), game.answers.filter((a) => a.best).length, n);
    $("score-card").classList.toggle("perfect", game.total === max);
    $("recap").innerHTML = game.qs.map((q, i) => {
      const a = game.answers[i];
      return `<li class="${a.best ? "best" : ""}"><span class="n">${i + 1}</span>` +
        `<span class="opts">${q.ask[lang] === T.ask ? "" : `<span class="q">${esc(q.ask[lang])}</span>`}${q.opts.map((o, k) =>
          `<span class="o${k === a.pick ? " picked" : ""}" style="${styleOf(o)}">${esc(o.name)}</span>`).join("")}</span>` +
        `<span class="pts">+${fmt(a.points)}</span></li>`;
    }).join("");
    view = null;
    render(false);
    $("again").focus({ preventScroll: true });
  }

  $options.addEventListener("click", (e) => {
    const b = e.target.closest(".opt");
    if (b) choose(+b.dataset.k);
  });
  $next.addEventListener("click", () => {
    game.round++;
    if (game.round < game.qs.length) showQuestion();
    else finish();
  });
  $("again").addEventListener("click", newGame);

  // Keys 1–4 pick an option.
  addEventListener("keydown", (e) => {
    if (!game || e.metaKey || e.ctrlKey || e.altKey || $play.hidden) return;
    const k = +e.key - 1;
    if (k >= 0 && k < game.qs[game.round].opts.length) choose(k);
  });

  (async () => {
    try {
      [questions, data] = await Promise.all([load("data/questions.json"), load("data/vehicles.json")]);
    } catch (e) {
      $round.textContent = T.loadFailed(e.message);
      $round.classList.add("error");
      throw e;
    }
    const day = new Date(data.date + "T12:00").toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
    $("how-data").innerHTML = T.howData(fmt(data.total), day);
    newGame();
  })();
})();
