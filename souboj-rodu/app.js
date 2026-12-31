/* Souboj rodů (Clan battle): a quiz on Czech surnames. Each question offers two
   to four surnames; pick the clan you think has the most people. The map then
   shows which clan leads in each district (ORP), and you score by the size of
   the clan you picked. Questions: data/questions.json. Counts: data/clans.json,
   built by scripts/build_data.py. District shapes: ../okreska/data/orp.geojson. */
(() => {
  "use strict";

  const CZ_BOUNDS = [[12.09, 48.55], [18.86, 51.06]];
  const ROUNDS = 10;      // questions per game, picked at random
  const MAX_POINTS = 100; // for the biggest clan; a game is worth ROUNDS × this
  const COUNT_MS = 900;   // how long the counts take to roll up after an answer

  // ---- language (Czech first, English second) -----------------------------

  const cs = (n, one, few, other) => ({ one, few })[new Intl.PluralRules("cs").select(n)] ?? other;
  const SOURCE = "https://web.archive.org/web/20180210214901/https://www.mvcr.cz/clanek/cetnost-jmen-a-prijmeni.aspx";
  const I18N = {
    cs: {
      title: "Souboj rodů – kterých je víc?",
      langGroup: "Jazyk",
      loading: "Načítám data…",
      loadFailed: (m) => `Nepodařilo se načíst data (${m}).`,
      round: (i, n) => `Otázka ${i} / ${n}`,
      points: "bodů",
      ask: "Kterých je víc?",
      optionAria: (p, k) => `Možnost ${k}: ${p}`,
      people: (n) => cs(n, "člověk", "lidé", "lidí"),
      best: "Trefa! Největší rod.",
      notBest: (p, n) => `Největší rod je ${p} (${n}).`,
      gained: (n) => `+${n} ${cs(n, "bod", "body", "bodů")}`,
      next: "Další otázka",
      finish: "Výsledky",
      legendAll: "Barva: kdo v okolí vede. Klikněte na rod a uvidíte jen jeho.",
      legendOne: (p) => `Čím sytější barva, tím větší podíl lidí se jmenuje ${p}. Druhým kliknutím zpět.`,
      doneHead: "Hotovo! Celkem",
      outOf: (max, best, n) => `z ${max} možných · trefy ${best} z ${n}`,
      again: "Hrát znovu",
      yourPick: "váš tip",
      howTitle: "Jak hrát",
      howText: `Každá otázka postaví proti sobě dvě až čtyři příjmení. Tipněte si, který rod je v Česku největší. Dostane <b>${MAX_POINTS}</b> bodů, ostatní tolik, kolik mají lidí v poměru k němu. Hra má ${ROUNDS} otázek, tedy nejvýš <b>${ROUNDS * MAX_POINTS}</b> bodů.`,
      howData: `K rodu patří muži i ženy: Novák i Nováková. Jde o shodu jména, ne o příbuzenství. Data: <a href="${SOURCE}" target="_blank" rel="noopener">Ministerstvo vnitra</a>, leden 2017 (novější už nezveřejňuje).`,
      attribution: '© přispěvatelé <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
      mapLocale: {
        "NavigationControl.ZoomIn": "Přiblížit",
        "NavigationControl.ZoomOut": "Oddálit",
        "AttributionControl.ToggleAttribution": "Zobrazit/skrýt zdroje dat",
      },
    },
    en: {
      title: "Souboj rodů – which Czech clan is bigger?",
      langGroup: "Language",
      loading: "Loading data…",
      loadFailed: (m) => `Failed to load the data (${m}).`,
      round: (i, n) => `Question ${i} / ${n}`,
      points: "points",
      ask: "Which clan is the biggest?",
      optionAria: (p, k) => `Option ${k}: ${p}`,
      people: (n) => (n === 1 ? "person" : "people"),
      best: "Spot on! The biggest clan.",
      notBest: (p, n) => `The biggest clan is ${p} (${n}).`,
      gained: (n) => `+${n} point${n === 1 ? "" : "s"}`,
      next: "Next question",
      finish: "Results",
      legendAll: "Colour: who leads in each district. Click a clan to see it alone.",
      legendOne: (p) => `The stronger the colour, the larger the share of people called ${p}. Click again to go back.`,
      doneHead: "Done! Total",
      outOf: (max, best, n) => `out of ${max} · ${best} of ${n} spot on`,
      again: "Play again",
      yourPick: "your pick",
      howTitle: "How to play",
      howText: `Each question pits two to four surnames against each other. Guess which clan is the biggest in Czechia. It scores <b>${MAX_POINTS}</b> points, the others in proportion to it. A game has ${ROUNDS} questions, so at most <b>${ROUNDS * MAX_POINTS}</b> points.`,
      howData: `A clan is everyone with the surname, men and women: Novák and Nováková. They share a name, not necessarily a family. Data: <a href="${SOURCE}" target="_blank" rel="noopener">Czech Ministry of the Interior</a>, January 2017 (it no longer publishes newer data).`,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
      mapLocale: {},
    },
  };
  const LANG_KEY = "lang"; // shared with the other apps on the site: one language choice for all
  const lang = (() => {
    try { const v = localStorage.getItem(LANG_KEY); if (v && v in I18N) return v; } catch {}
    return "cs";
  })();
  const T = I18N[lang];
  const fmt = (n) => n.toLocaleString(lang === "cs" ? "cs-CZ" : "en-US");

  function applyI18n() {
    document.documentElement.lang = lang;
    document.title = T.title;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = T[el.dataset.i18n];
    for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", T[el.dataset.i18nLabel]);
    document.getElementById("how-text").innerHTML = T.howText;
    document.getElementById("how-data").innerHTML = T.howData;
    for (const b of document.querySelectorAll("#lang [data-lang]")) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
      // Switching reloads the page (a new game) so every text, the map's too, is redone.
      b.addEventListener("click", () => {
        if (b.dataset.lang === lang) return;
        try { localStorage.setItem(LANG_KEY, b.dataset.lang); } catch { return; }
        location.reload();
      });
    }
  }
  applyI18n();

  // Map colours and one colour per option, as in Horní Dolní.
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const C = dark
    ? { bg: "#15161a", land: "#24252b", border: "#3a3b42" }
    : { bg: "#f7f6f3", land: "#eceae5", border: "#cfcdc6" };
  const OPT_COLORS = dark ? ["#ff7a50", "#00B8D9", "#2FA36B", "#A78BFA"] : ["#e4572e", "#00B8D9", "#2FA36B", "#7A52CC"];

  const $ = (id) => document.getElementById(id);
  const $sidebar = $("sidebar"), $round = $("round"), $dots = $("dots"), $total = $("total");
  const $play = $("play"), $intro = $("intro"), $prompt = $("prompt"), $options = $("options");
  const $verdict = $("verdict"), $after = $("after"), $legend = $("legend"), $next = $("next");
  const $result = $("result"), $tip = $("tooltip");

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- data ---------------------------------------------------------------

  let questions = []; // [{ options: [surname], cs: intro, en: intro }]
  let clans = {};     // surname → { f: women's form or null, n: people, orp: [people per district] }
  let people = [];    // all inhabitants per district
  let districts = []; // district names

  async function load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url.split("/").pop()}: HTTP ${r.status}`);
    return r.json();
  }

  // ---- map ----------------------------------------------------------------

  const map = new maplibregl.Map({
    container: "map",
    bounds: CZ_BOUNDS,
    fitBoundsOptions: { padding: 20 },
    maxBounds: [[4, 43], [27, 56]],
    maxZoom: 11,
    attributionControl: { compact: true },
    locale: T.mapLocale,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": C.bg } }] },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  const phoneMQ = matchMedia("(max-width: 640px)"); // keep in sync with style.css
  const isPhone = () => phoneMQ.matches;
  // The part of the map the panel leaves free.
  const freePadding = () => isPhone()
    ? { top: 60, bottom: $sidebar.offsetHeight + 10, left: 10, right: 10 }
    : { top: 30, bottom: 30, left: $sidebar.getBoundingClientRect().right + 30, right: 30 };
  const fitCountry = (animate) => requestAnimationFrame(() => map.fitBounds(CZ_BOUNDS, { padding: freePadding(), animate }));
  // Tell the CSS how tall the phone sheet is, so the map's attribution sits above it.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--sheet-h", isPhone() ? $sidebar.offsetHeight + "px" : "0px");
  }).observe($sidebar);

  map.on("load", async () => {
    try {
      let geo, data;
      [questions, data, geo] = await Promise.all([
        load("data/questions.json"), load("data/clans.json"), load("../okreska/data/orp.geojson"),
      ]);
      ({ clans, people } = data);
      if (geo.features.length !== people.length) throw new Error("orp.geojson ≠ clans.json");
      districts = geo.features.map((f) => f.properties.name);
      geo.features.forEach((f, i) => { f.properties = { i }; });
      map.addSource("orp", { type: "geojson", data: geo, attribution: T.attribution });
    } catch (e) {
      $round.textContent = T.loadFailed(e.message);
      $round.classList.add("error");
      throw e;
    }
    map.addLayer({ id: "land", type: "fill", source: "orp", paint: { "fill-color": C.land } });
    map.addLayer({ id: "clans", type: "fill", source: "orp", paint: { "fill-color": C.land, "fill-opacity": 0 } });
    map.addLayer({ id: "borders", type: "line", source: "orp", paint: { "line-color": C.border, "line-width": 0.7 } });
    fitCountry(false);
    setupHover();
    newGame();
  });

  const clearMap = () => map.setPaintProperty("clans", "fill-opacity", 0);
  function paint(colors, opacities) {
    map.setPaintProperty("clans", "fill-color", ["to-color", ["at", ["get", "i"], ["literal", colors]]]);
    map.setPaintProperty("clans", "fill-opacity", ["at", ["get", "i"], ["literal", opacities]]);
  }

  // Each district in the colour of the clan with the most people there, stronger
  // the bigger its share among the clans asked about. A draw stays empty.
  function showLeaders(names) {
    const colors = [], opacities = [];
    districts.forEach((_, i) => {
      const counts = names.map((p) => clans[p].orp[i]);
      const max = Math.max(...counts), k = counts.indexOf(max);
      const share = max / (counts.reduce((a, b) => a + b, 0) || 1), even = 1 / names.length;
      colors.push(OPT_COLORS[k]);
      opacities.push(max && counts.lastIndexOf(max) === k ? 0.25 + 0.65 * (share - even) / (1 - even) : 0);
    });
    paint(colors, opacities);
  }

  // One clan alone: its share of each district's inhabitants. The scale tops out
  // at the 95th percentile, so one small place full of the name doesn't fade the rest.
  function showClan(name, k) {
    const shares = clans[name].orp.map((n, i) => n / people[i]);
    const top = [...shares].sort((a, b) => a - b)[Math.floor(shares.length * 0.95)] || Math.max(...shares);
    paint(shares.map(() => OPT_COLORS[k]), shares.map((s) => 0.9 * Math.min(1, s / top)));
  }

  // After an answer: the district under the mouse (or tapped) and its counts.
  function setupHover() {
    const show = (e) => {
      const f = game && game.answers[game.round] && map.queryRenderedFeatures(e.point, { layers: ["land"] })[0];
      if (!f) { $tip.hidden = true; return; }
      const { i } = f.properties;
      $tip.innerHTML = `<b>${esc(districts[i])}</b>` + game.qs[game.round].options.map((p, k) =>
        `<div style="--g:${OPT_COLORS[k]}"><i></i>${esc(p)}<span class="num">${fmt(clans[p].orp[i])}</span></div>`).join("");
      $tip.style.left = e.point.x + "px";
      $tip.style.top = e.point.y + "px";
      $tip.classList.toggle("left", e.point.x > innerWidth - 190);
      $tip.hidden = false;
    };
    map.on("mousemove", show);
    map.on("click", show);
    map.on("movestart", () => { $tip.hidden = true; });
    map.getCanvas().addEventListener("mouseleave", () => { $tip.hidden = true; });
  }

  // ---- game ---------------------------------------------------------------

  let game = null; // { qs: [question], round, total, answers: [{ pick, points, best }] }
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
    const qs = shuffle([...questions]).slice(0, ROUNDS).map((q) => ({ ...q, options: shuffle([...q.options]) }));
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
    $prompt.textContent = T.ask;
    $options.classList.remove("answered");
    $options.innerHTML = q.options.map((p, k) =>
      `<button type="button" class="opt" data-k="${k}" style="--g:${OPT_COLORS[k]}" aria-label="${esc(T.optionAria(p, k + 1))}">` +
        `<span class="fill"></span>` +
        `<span class="key" aria-hidden="true">${k + 1}</span>` +
        `<span class="name">${esc(p)}<small></small></span>` +
        `<span class="res"><span class="cnt"></span><span class="pts"></span></span>` +
      `</button>`).join("");
    $verdict.innerHTML = "";
    $after.hidden = true;
    $tip.hidden = true;
    clearMap();
    fitCountry(true);
  }

  function answer(pick) {
    const q = game.qs[game.round];
    const counts = q.options.map((p) => clans[p].n);
    const max = Math.max(...counts);
    const pointsOf = (n) => Math.round((MAX_POINTS * n) / max);
    const points = pointsOf(counts[pick]), best = counts[pick] === max;
    game.answers[game.round] = { pick, points, best };
    const from = game.total;
    game.total += points;

    $options.classList.add("answered");
    const btns = [...$options.querySelectorAll(".opt")];
    btns.forEach((b, k) => {
      const { f } = clans[q.options[k]];
      b.removeAttribute("aria-label"); // from now on its text says more
      b.setAttribute("aria-pressed", "false");
      b.classList.toggle("picked", k === pick);
      b.classList.toggle("top", counts[k] === max);
      b.querySelector("small").textContent = f ? `+ ${f}` : "";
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
        b.querySelector(".cnt").textContent = `${fmt(n)} ${T.people(n)}`;
        b.querySelector(".fill").style.width = (100 * counts[k] * e) / max + "%";
      });
      $total.textContent = fmt(Math.round(from + points * e));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);

    $verdict.className = best ? "good" : "meh";
    $verdict.innerHTML = `<b>${esc(T.gained(points))}</b> ` +
      esc(best ? T.best : T.notBest(q.options[counts.indexOf(max)], fmt(max)));
    $legend.textContent = T.legendAll;
    $next.textContent = game.round + 1 < game.qs.length ? T.next : T.finish;
    $after.hidden = false;
    renderDots();
    showLeaders(q.options);
    // Phones: from now on "Jak hrát" stays out of the way of the map.
    document.body.classList.add("played");
    if (isPhone()) fitCountry(true);
    $next.focus({ preventScroll: true });
  }

  // After the answer an option switches the map to its clan alone, and back.
  function toggleClan(k) {
    const q = game.qs[game.round];
    const btns = [...$options.querySelectorAll(".opt")];
    const on = btns[k].getAttribute("aria-pressed") !== "true";
    btns.forEach((b, j) => b.setAttribute("aria-pressed", String(on && j === k)));
    $legend.textContent = on ? T.legendOne(q.options[k]) : T.legendAll;
    if (on) showClan(q.options[k], k);
    else showLeaders(q.options);
  }
  const choose = (k) => (game.answers[game.round] ? toggleClan(k) : answer(k));

  function finish() {
    rolling++;
    $total.textContent = fmt(game.total);
    const n = game.qs.length, max = n * MAX_POINTS;
    $round.textContent = T.round(n, n);
    renderDots();
    $play.hidden = true;
    $result.hidden = false;
    $tip.hidden = true;
    $("score").textContent = fmt(game.total);
    $("score-desc").textContent = T.outOf(fmt(max), game.answers.filter((a) => a.best).length, n);
    $("score-card").classList.toggle("perfect", game.total === max);
    $("recap").innerHTML = game.qs.map((q, i) => {
      const a = game.answers[i];
      return `<li class="${a.best ? "best" : ""}"><span class="n">${i + 1}</span>` +
        `<span class="opts">${q.options.map((p, k) =>
          `<span class="o${k === a.pick ? " picked" : ""}" style="--g:${OPT_COLORS[k]}">${esc(p)}</span>`).join("")}</span>` +
        `<span class="pts">+${fmt(a.points)}</span></li>`;
    }).join("");
    clearMap();
    if (isPhone()) fitCountry(true);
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
    if (k >= 0 && k < game.qs[game.round].options.length) choose(k);
  });
})();
