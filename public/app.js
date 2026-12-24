/* Portfolio analysis: three screens (00 Project, 01 Portfolio, 02 Report), no framework.
   The calculations are done by the Python API (/api/*), this file only draws the results. */
"use strict";

const EXAMPLE_PORTFOLIO = {
  "GLD": "SPDR Gold Shares", "ASML.AS": "ASML", "TTE.PA": "TotalEnergies", "AI.PA": "Air Liquide",
  "MC.PA": "LVMH", "IWDA.AS": "iShares Core MSCI World", "BTC-USD": "Bitcoin", "NVDA": "NVIDIA", "EXS1.DE": "iShares Core DAX",
};
// example amounts of notebook 04
const EXAMPLE_AMOUNTS = { "IWDA.AS": 35, "EXS1.DE": 10, "GLD": 10, "NVDA": 8, "ASML.AS": 8, "MC.PA": 8, "AI.PA": 7, "TTE.PA": 7, "BTC-USD": 7 };
const DEFAULT_AMOUNT = 100;
const POPULAR = {
  "AAPL": "Apple", "MSFT": "Microsoft", "NVDA": "NVIDIA", "SPY": "S&P 500", "IWDA.AS": "MSCI World", "GLD": "Gold",
  "BTC-USD": "Bitcoin", "MC.PA": "LVMH", "AIR.PA": "Airbus", "TTE.PA": "TotalEnergies", "ASML.AS": "ASML", "ETH-USD": "Ethereum",
};
const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "JPY"];
const PERIODS = [1, 3, 5, 10];
const MAX_HIGHLIGHT = 3;
const MIN_ASSETS = 2;
const REFERENCE_TICKER = "IWDA.AS";
const SECTIONS = ["Overview", "My portfolio", "Performance", "Risk", "Correlations", "Data"];
const CORR_VIEWS = ["Weekly", "Daily", "Weekly − daily"];
const REPO_URL = "https://github.com/elouennael19-dev/portfolio-diversification";
const SERIES = Charts.C.series;

const SECTION_ICONS = {
  Overview: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
  "My portfolio": '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M16 3.5A9 9 0 0 1 20.5 8H16z"/>',
  Performance: '<polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/>',
  Risk: '<line x1="4" y1="4" x2="4" y2="20"/><rect x="7" y="4" width="8" height="4"/><rect x="7" y="10" width="12" height="4"/><rect x="7" y="16" width="5" height="4"/>',
  Correlations: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/>',
  Data: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="3" y1="15" x2="21" y2="15"/>',
};
const ICONS = {
  up: '<polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/>',
  down: '<polyline points="3 7 9 13 13 9 21 17"/><polyline points="15 17 21 17 21 11"/>',
  pulse: '<polyline points="2 12 6 12 9 4 15 20 18 12 22 12"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
};
const svgIcon = (paths, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/* ------------------------------------------------------------------ state */
const state = {
  step: "build",                 // project | build | report
  portfolio: {},                 // ticker -> name
  amounts: {},                   // ticker -> amount held (never sent nor put in the URL: only the shares are)
  currency: "EUR", years: 5,
  focus: null,                   // ticker whose own analysis is open
  section: "Overview",
  corrView: CORR_VIEWS[0],
  reference: null,               // chosen market asset (only used when the MSCI World is not in the portfolio)
  query: "", results: null, searching: false,
  report: null, error: null, loading: false,
  highlight: { growth: null, dd: null, corr: null },
  colors: { growth: {}, dd: {}, corr: {}, one: {} },
};
const reportCache = new Map();
const searchCache = new Map();
let nudgeClosed = false;
try { nudgeClosed = sessionStorage.getItem("nudgeClosed") === "1"; } catch (e) { /* storage unavailable */ }
let projectData = null;

/* ------------------------------------------------------------------ helpers */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const view = $("#view");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const signed = (v, d = 1) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(d)}`;
const nm = (t) => (state.report && state.report.names[t]) || state.portfolio[t] || t;

function initials(name, ticker) {
  const words = String(name || ticker).replace(/-/g, " ").split(/\s+/).filter((w) => /^[a-z0-9]/i.test(w));
  return (words.slice(0, 2).map((w) => w[0]).join("").toUpperCase()) || String(ticker).slice(0, 2).toUpperCase();
}

function toast(text) {
  const slot = $("#toast-slot");
  slot.innerHTML = `<div class="toast" role="status">${esc(text)}</div>`;
  setTimeout(() => { slot.innerHTML = ""; }, 3200);
}

function assetRow(name, ticker, sub, right = "") {
  return `<div class="row"><div class="avatar">${esc(initials(name, ticker))}</div><div class="who"><div class="n">${esc(name || ticker)}</div>` +
    `<div class="t">${esc(sub || ticker)}</div></div>${right}</div>`;
}

function title(text, sub, label) {
  return (label ? `<div class="label">${esc(label)}</div>` : "") + `<div class="h">${esc(text)}</div>` + (sub ? `<div class="sub">${esc(sub)}</div>` : "");
}

function cards(items, extra = "") {
  return `<div class="cards ${extra}">` + items.map(([ic, label, value, asset, detail]) =>
    `<div class="card"><div class="top"><span class="ic">${svgIcon(ICONS[ic])}</span>${esc(label)}</div><div class="v">${esc(value)}</div>` +
    `<div class="a" title="${esc(asset)}">${esc(asset)}</div><div class="d">${esc(detail)}</div></div>`).join("") + "</div>";
}

function reading(markup, warning = "") {
  return `<div class="read">${markup}${warning ? `<span class="warn">${esc(warning)}</span>` : ""}</div>`;
}

function sparkline(values, width = 60, height = 24) {
  if (!values || values.length < 2) return "";
  const n = Math.min(60, values.length);
  const v = [];
  for (let i = 0; i < n; i++) v.push(values[Math.floor(i * (values.length - 1) / (n - 1))]);
  const lo = Math.min(...v), hi = Math.max(...v), span = (hi - lo) || 1;
  const xs = v.map((_, i) => 1 + i * (width - 5) / (n - 1));
  const ys = v.map((x) => height - 3 - (x - lo) / span * (height - 6));
  const pts = xs.map((x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
  const color = v[n - 1] >= v[0] ? "#2563eb" : "#c8562c";
  const gid = "g" + Math.abs(Math.round(v[0] * 1000) * 31 + Math.round(v[n - 1] * 1000)) % 100000000;
  return `<svg class="spark" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><defs>` +
    `<linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>` +
    `<polygon points="${xs[0].toFixed(1)},${height} ${pts} ${xs[n - 1].toFixed(1)},${height}" fill="url(#${gid})"/>` +
    `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<circle cx="${xs[n - 1].toFixed(1)}" cy="${ys[n - 1].toFixed(1)}" r="2.2" fill="${color}"/></svg>`;
}

const changeChip = (pct) => `<span class="chip ${pct >= 0 ? "up" : "down"}">${signed(pct)}%</span>`;

/* charts are drawn after the markup is in the page */
let pendingCharts = [];
let chartId = 0;
function chartBox(spec, height, cls = "") {
  const id = `chart-${++chartId}`;
  pendingCharts.push({ id, spec, height });
  return `<div class="chart ${cls}" id="${id}"></div>`;
}
function flushCharts() {
  const todo = pendingCharts; pendingCharts = [];
  todo.forEach(({ id, spec, height }) => { const el = document.getElementById(id); if (el) Charts.draw(el, spec, height); });
}

/* A highlighted asset keeps its colour while selected; a new one takes the first free colour. */
function stableColors(selected, key) {
  const previous = state.colors[key];
  const kept = {};
  selected.forEach((a) => { if (previous[a]) kept[a] = previous[a]; });
  const free = SERIES.filter((c) => !Object.values(kept).includes(c));
  selected.forEach((a) => { if (!kept[a]) kept[a] = free.shift(); });
  state.colors[key] = kept;
  return kept;
}

/* ------------------------------------------------------------------ amounts and weights */
const amountOf = (t) => { const a = Number(state.amounts[t]); return Number.isFinite(a) && a > 0 ? a : 0; };
const totalAmount = () => Object.keys(state.portfolio).reduce((sum, t) => sum + amountOf(t), 0);
const missingAmounts = () => Object.keys(state.portfolio).filter((t) => !amountOf(t));
const isReady = () => Object.keys(state.portfolio).length >= MIN_ASSETS && !missingAmounts().length;
const shareText = (t) => { const total = totalAmount(); return total ? `${(amountOf(t) / total * 100).toFixed(1)}%` : "–"; };
/* shares in %, in the order of the portfolio: "35,10,8" */
function weightsParam() {
  const total = totalAmount();
  return Object.keys(state.portfolio).map((t) => Math.max(0.01, Number((amountOf(t) / total * 100).toFixed(2)))).join(",");
}
/* a new asset gets the average amount of the others, so it neither dominates nor disappears */
function defaultAmount() {
  const known = Object.keys(state.portfolio).map(amountOf).filter(Boolean);
  return known.length ? Number((known.reduce((a, b) => a + b, 0) / known.length).toFixed(2)) : DEFAULT_AMOUNT;
}

/* ------------------------------------------------------------------ routing (the URL keeps the parameters) */
function readUrl() {
  const p = new URLSearchParams(location.search);
  if (p.get("page") === "project") { state.step = "project"; return; }
  if (p.has("tickers")) {
    const tickers = p.get("tickers").split(",").map((t) => t.trim().toUpperCase()).filter(Boolean).slice(0, 15);
    state.portfolio = {}; state.amounts = {};
    // links without (valid) weights still work: same amount everywhere
    const weights = (p.get("weights") || "").split(",").map(Number);
    const valid = weights.length === tickers.length && weights.every((w) => Number.isFinite(w) && w > 0);
    tickers.forEach((t, i) => {
      state.amounts[t] = valid ? (state.portfolio[t] === undefined ? 0 : state.amounts[t]) + weights[i] : DEFAULT_AMOUNT;
      state.portfolio[t] = EXAMPLE_PORTFOLIO[t] || POPULAR[t] || "";
    });
    if (CURRENCIES.includes((p.get("currency") || "").toUpperCase())) state.currency = p.get("currency").toUpperCase();
    const years = parseInt(p.get("years") || "5", 10);
    if (!Number.isNaN(years)) state.years = Math.min(10, Math.max(1, years));
    state.step = tickers.length >= MIN_ASSETS ? "report" : "build";
    return;
  }
  state.step = "build";
}

function setUrl(query) {
  const url = location.pathname + (query ? `?${query}` : "");
  history.pushState(null, "", url);
}

function goProject() { state.step = "project"; state.focus = null; setUrl("page=project"); render(); }
function goBuild() { state.step = "build"; state.focus = null; setUrl(""); render(); }
function goReport() {
  if (Object.keys(state.portfolio).length < MIN_ASSETS) { toast(`Add at least ${MIN_ASSETS} assets to see the report.`); return; }
  if (missingAmounts().length) { toast("Enter an amount above 0 for every asset."); return; }
  state.step = "report"; state.focus = null; state.reference = null;
  setUrl(`tickers=${Object.keys(state.portfolio).map(encodeURIComponent).join(",")}&weights=${weightsParam()}&currency=${state.currency}&years=${state.years}`);
  render();
}
window.addEventListener("popstate", () => { readUrl(); render(); });

/* ------------------------------------------------------------------ app bar and floating invitation */
const NAV = [["project", "00 Project"], ["build", "01 Portfolio"], ["report", "02 Report"]];

function renderBar(meta) {
  $("#nav").innerHTML = NAV.map(([key, label]) =>
    `<button data-nav="${key}" class="${state.step === key ? "on" : key === "project" ? "invite" : ""}">${label}</button>`).join("");
  $("#meta").textContent = meta || "";
  $("#wrap").classList.toggle("wide", state.step === "project");
  const slot = $("#nudge-slot");
  if (state.step !== "project" && !nudgeClosed) {
    if (!slot.firstChild) {
      slot.innerHTML = `<div class="nudge"><div class="nd"><img src="assets/profile.jpg" alt=""><div><b>Hi, I'm Elouen 👋</b>` +
        `<p>Your future data intern. Curious how I built this? Take a look at my process.</p></div></div>` +
        `<div class="acts"><button class="btn primary" data-act="nudge-go">See my process →</button><button class="btn tertiary" data-act="nudge-close">Later</button></div></div>`;
    }
  } else slot.innerHTML = "";
}

function closeNudge() {
  nudgeClosed = true;
  try { sessionStorage.setItem("nudgeClosed", "1"); } catch (e) { /* ignore */ }
  $("#nudge-slot").innerHTML = "";
}

/* ------------------------------------------------------------------ screen 0: project timeline */
function highlightCode(code) {
  return esc(code).split("\n").map((line) => {
    if (line.trimStart().startsWith("#")) return `<span class="c">${line}</span>`;
    line = line.replace(/(&quot;[^&]*?&quot;|&#x27;[^&]*?&#x27;)/g, '<span class="s">$1</span>');
    return line.replace(/\b(def|for|in|return|import|from)\b/g, '<span class="k">$1</span>');
  }).join("\n");
}

const PHOTO_SPOTS = [[-5, 0, 6], [4, 120, 0], [-2, 36, 92], [6, 168, 84], [-7, 8, 178], [3, 132, 168]];
const IMAGES = {
  "00": [["00-allocation.jpg", "Portfolio allocation"], ["00-avg-correlation.jpg", "Average correlation by asset"], ["00-vs-world.jpg", "Portfolio vs MSCI World (base 100)"]],
  "01": [["01-fx-tickers.jpg", "Exchange-rate tickers generated"], ["01-download.jpg", "Missing values, then rows kept"], ["01-converted.jpg", "Prices converted to USD"]],
  "02": [["02-price-gld.jpg", "Price of each asset (here GLD)"], ["02-base-100.jpg", "Every asset rebased to 100"], ["02-returns-output.jpg", "Total and annual returns"],
    ["02-drawdown.jpg", "Drawdown over time"], ["02-return-vs-risk.jpg", "Annualised return vs risk"], ["02-summary-table.jpg", "Summary table"]],
  "03": [["03-daily-matrix.jpg", "Daily correlation matrix"], ["03-weekly-matrix.jpg", "Weekly correlation matrix"], ["03-rolling.jpg", "Rolling correlation with MSCI World"],
    ["03-worst-days.jpg", "Correlation on the 5% worst days"], ["03-best-days.jpg", "Correlation on the 5% best days"]],
  "04": [["04-allocation.jpg", "Portfolio allocation"], ["04-base-100.jpg", "Portfolio next to its assets (base 100)"], ["04-vs-equal.jpg", "My portfolio vs equal-weighted"]],
};

async function renderProject() {
  if (!projectData) {
    try { projectData = await (await fetch("project.json")).json(); }
    catch (e) { view.innerHTML = '<div class="notice err">Could not load the project page.</div>'; return; }
  }
  const { intro, credits, steps, author } = projectData;
  const done = steps.filter((s) => s.status === "done").length;
  renderBar(`${done} of ${steps.length} steps done`);
  const progress = steps.filter((s) => s.status === "progress").length;
  const pct = Math.round((done + 0.5 * progress) / steps.length * 100);
  const labels = { done: "Done", progress: "In progress", planned: "Planned" };

  const head = `<p class="tl-intro">${esc(intro)}</p><div class="credits">` +
    credits.map(([r, w, x]) => `<div class="cr"><span class="cr-role">${esc(r)}</span><span class="cr-who">${esc(w)}</span><span class="cr-what">${esc(x)}</span></div>`).join("") +
    `</div><div class="tl-progress"><div class="tl-bar"><span style="width:${pct}%"></span></div><span class="lbl">${pct}% complete</span></div>`;
  const links = author.links.filter(([, url]) => url).map(([label, url]) =>
    `<a class="pc-link" href="${esc(url)}" target="_blank" rel="noopener"><span>${esc(label)}</span><span class="arr">↗</span></a>`).join("");
  const card = `<div class="pc pc-h"><div class="pc-photo"><img src="assets/profile.jpg" alt="${esc(author.name)}"></div><div>` +
    `<div class="pc-name">${esc(author.name)}</div><div class="pc-handle">${esc(author.handle)}${author.pronouns ? " · " + esc(author.pronouns) : ""}</div>` +
    `<p class="pc-bio">${esc(author.bio)}</p>` + (author.status ? `<div class="pc-status"><span class="dot"></span>${esc(author.status)}</div>` : "") +
    `</div><div class="pc-links">${links}</div></div>`;

  const items = steps.map((step, n) => {
    const points = (step.points || []).map((p) => `<li>${esc(p)}</li>`).join("");
    const main = `<div class="tl-main"><span class="tl-node"></span><div class="tl-head"><span class="tl-num">${esc(step.num)}</span>` +
      `<span class="tl-title">${esc(step.title)}</span><span class="tl-status">${labels[step.status]}</span></div>` +
      `<div class="tl-where">${esc(step.where || "")}</div><p class="tl-summary">${esc(step.summary)}</p>` +
      (points ? `<ul class="tl-points">${points}</ul>` : "") + (step.code ? '<div class="tl-hint">‹/› hover to reveal the code →</div>' : "") + "</div>";
    const imgs = IMAGES[step.num] || [];
    const photos = imgs.map(([file, caption], i) => {
      const [rot, left, top] = PHOTO_SPOTS[i % PHOTO_SPOTS.length];
      return `<button class="ph" data-act="photo" data-file="${esc(file)}" data-caption="${esc(caption)}" data-n="${i + 1}" style="--r:${rot}deg; left:${left}px; top:${top}px; z-index:${i + 1}" title="${esc(caption)}">` +
        `<img src="notebooks/${esc(file)}" alt="${esc(caption)}" loading="lazy"><span class="ph-n">${String(i + 1).padStart(2, "0")}</span></button>`;
    }).join("");
    const left = photos ? `<div class="tl-photos">${photos}</div>` : '<div class="tl-photos none"></div>';
    const url = (step.where || "").endsWith(".ipynb") ? `${REPO_URL}/blob/main/notebooks/${step.where}` : REPO_URL;
    const code = step.code ? `<a class="tl-code" href="${esc(url)}" target="_blank" rel="noopener" title="Open the notebook on GitHub">` +
      `<div class="tl-code-bar"><span></span><span></span><span></span><em>${esc(step.where)}</em><b>Open on GitHub ↗</b></div>` +
      `<div class="tl-pre">${highlightCode(step.code)}</div></a>` : "";
    return `<div class="tl-item ${step.status}" style="animation-delay:${n * 0.05}s">${left}${main}<div class="tl-codecol">${code}</div></div>`;
  }).join("");

  view.innerHTML = `<div class="page-project"><div class="p-top"><div>${head}</div>${card}</div><div class="tl">${items}</div></div>`;
}

function openPhoto(btn) {
  const { file, caption, n } = btn.dataset;
  const box = document.createElement("div");
  box.className = "lb";
  box.innerHTML = `<div class="lb-bg"></div><figure><img src="notebooks/${esc(file)}" alt="${esc(caption)}"><figcaption>${String(n).padStart(2, "0")} · ${esc(caption)}` +
    `<button class="lb-close">Close ✕</button></figcaption></figure>`;
  const close = () => { box.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  box.addEventListener("click", (e) => { if (e.target.closest(".lb-bg, .lb-close")) close(); });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(box);
}

/* ------------------------------------------------------------------ screen 1: portfolio */
const searchIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>';

function renderBuild() {
  const n = Object.keys(state.portfolio).length;
  renderBar(`${plural(n, "asset")} selected`);
  view.innerHTML = `<div class="page-build"><div class="cols-build"><div>` +
    title("Add assets", "Search by company, fund or ticker.", "Search") +
    `<div class="search">${searchIcon}<input id="q" type="search" autocomplete="off" placeholder="Try “Airbus”, “MSCI World” or “BTC”" value="${esc(state.query)}" aria-label="Search"></div>` +
    `<div id="results"></div></div><div class="panel" id="portfolio"></div></div></div>`;
  renderResults();
  renderPortfolioPanel();
}

function renderResults() {
  const box = $("#results");
  if (!box) return;
  const q = state.query.trim();
  if (!q) {
    box.innerHTML = '<div class="cap">Popular</div><div class="cols-4">' + Object.entries(POPULAR).map(([symbol, name]) => {
      const added = symbol in state.portfolio;
      return `<button class="btn block" data-act="add" data-symbol="${esc(symbol)}" data-name="${esc(name)}" ${added ? "disabled" : ""} title="${esc(symbol)}">${added ? "✓" : "+"} ${esc(name)}</button>`;
    }).join("") + "</div>";
    return;
  }
  if (state.searching) { box.innerHTML = '<div class="caption" style="margin-top:1rem">Searching…</div>'; return; }
  if (state.results === null) { box.innerHTML = '<div class="caption" style="margin-top:1rem">Search is unavailable right now. Try again in a moment.</div>'; return; }
  if (!state.results.length) { box.innerHTML = `<div class="caption" style="margin-top:1rem">Nothing found for “${esc(q)}”. Try another name or the exact ticker.</div>`; return; }
  box.innerHTML = '<div class="results" style="margin-top:1rem">' + state.results.map((r) => {
    const added = r.symbol in state.portfolio;
    return `<div class="result">${assetRow(r.name, r.symbol, `${r.symbol} · ${r.exchange} · ${r.type}`)}` +
      `<button class="btn block" data-act="add" data-symbol="${esc(r.symbol)}" data-name="${esc(r.name)}" ${added ? "disabled" : ""}>${added ? "✓ Added" : "+ Add"}</button></div>`;
  }).join("") + '</div><div class="caption">A company can be listed on several markets: pick the one where you bought it.</div>';
}

function renderPortfolioPanel() {
  const box = $("#portfolio");
  if (!box) return;
  const entries = Object.entries(state.portfolio);
  $("#meta").textContent = `${plural(entries.length, "asset")} selected`;
  box.innerHTML = title("Your portfolio", plural(entries.length, "asset"), "Selection") +
    (entries.length ? "" : '<div class="empty"><b>Nothing here yet</b>Add assets on the left, or load an example.</div><div class="gap"></div>' +
      '<button class="btn block" data-act="example">✦ Load example portfolio</button>') +
    (entries.length ? `<div class="caption">Enter how much you hold of each asset, all in the same currency. Amounts stay in your browser: only the shares in % are sent and kept in the link.</div>` : "") +
    entries.map(([symbol, name]) => `<div class="pf-line">${assetRow(name, symbol)}` +
      `<input class="amount" type="number" min="0" step="any" inputmode="decimal" data-amount="${esc(symbol)}" value="${esc(state.amounts[symbol])}" aria-label="Amount of ${esc(name || symbol)}">` +
      `<span class="share" data-share="${esc(symbol)}"></span>` +
      `<button class="btn tertiary" data-act="remove" data-symbol="${esc(symbol)}" title="Remove ${esc(name || symbol)}" aria-label="Remove ${esc(name || symbol)}">✕</button></div>`).join("") +
    '<div class="cap">Compare in</div><div class="chips">' +
    CURRENCIES.map((c) => `<button class="chip-opt ${c === state.currency ? "on" : ""}" data-act="currency" data-v="${c}">${c}</button>`).join("") + "</div>" +
    '<div class="cap">Over the last</div><div class="chips">' +
    PERIODS.map((y) => `<button class="chip-opt ${y === state.years ? "on" : ""}" data-act="years" data-v="${y}">${y} yr${y > 1 ? "s" : ""}</button>`).join("") + "</div>" +
    '<div class="gap"></div>' +
    `<button class="btn primary block" data-act="analyse" id="analyse">Analyse portfolio →</button><div class="caption" id="analyse-hint"></div>`;
  refreshShares();
}

/* updated while typing, without redrawing the fields */
function refreshShares() {
  document.querySelectorAll("[data-share]").forEach((el) => { el.textContent = shareText(el.dataset.share); });
  document.querySelectorAll("[data-amount]").forEach((el) => { el.classList.toggle("bad", !amountOf(el.dataset.amount)); });
  $("#analyse").disabled = !isReady();
  $("#analyse-hint").textContent = Object.keys(state.portfolio).length < MIN_ASSETS ? `Add at least ${MIN_ASSETS} assets to compare them.`
    : missingAmounts().length ? "Enter an amount above 0 for every asset, or remove it." : "";
}

let searchTimer = null;
function onSearchInput(value) {
  state.query = value;
  clearTimeout(searchTimer);
  const q = value.trim();
  if (!q) { state.results = []; state.searching = false; renderResults(); return; }
  if (searchCache.has(q)) { state.results = searchCache.get(q); state.searching = false; renderResults(); return; }
  state.searching = true; renderResults();
  searchTimer = setTimeout(async () => {
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (!response.ok) throw new Error("search failed");
      const { results } = await response.json();
      searchCache.set(q, results);
      if (state.query.trim() === q) state.results = results;
    } catch (e) { if (state.query.trim() === q) state.results = null; }
    if (state.query.trim() === q) { state.searching = false; renderResults(); }
  }, 350);
}

/* ------------------------------------------------------------------ screen 2: report */
async function loadReport() {
  const tickers = Object.keys(state.portfolio);
  const key = [tickers.join(","), weightsParam(), state.currency, state.years, state.reference || ""].join("|");
  state.error = null;
  if (reportCache.has(key)) { state.report = reportCache.get(key); return; }
  state.loading = true; state.report = null;
  renderBar(`${state.currency}`);
  view.innerHTML = '<div class="spinner"><i></i>Fetching prices… this can take up to 15 seconds</div>';
  try {
    const url = `/api/report?tickers=${encodeURIComponent(tickers.join(","))}&weights=${weightsParam()}&base_currency=${state.currency}&n_years=${state.years}` +
      (state.reference ? `&reference=${encodeURIComponent(state.reference)}` : "");
    const response = await fetch(url);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.detail || "Something went wrong while downloading the data.");
    reportCache.set(key, body);
    state.report = body;
  } catch (e) { state.error = e.message || "Something went wrong while downloading the data."; }
  state.loading = false;
}

async function renderReport() {
  const stepAtStart = state.step;
  await loadReport();
  if (state.step !== stepAtStart) return; // the visitor went elsewhere while the data was loading
  if (state.error) {
    renderBar("");
    view.innerHTML = `<div class="notice err">${esc(state.error)}</div><div class="gap"></div><button class="btn" data-act="back">← Back to my portfolio</button>`;
    return;
  }
  const r = state.report;
  Object.entries(r.names).forEach(([t, n]) => { if (!state.portfolio[t]) state.portfolio[t] = n; }); // readable names for screen 1
  const dates = r.dates;
  const fmtMonth = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  renderBar(`${state.currency} · ${fmtMonth(dates[0])} – ${fmtMonth(dates[dates.length - 1])}`);
  const nAssets = Object.keys(r.normalised).length;
  // the data can start later than asked when one asset is too recent
  const shortened = r.n_years < state.years - 0.25;
  const covered = shortened ? r.n_years.toFixed(1) : state.years;
  const warning = shortened ? `<div class="notice">You asked for ${state.years} years, but the report covers only <b>${covered} years</b>: at least one asset has no prices before ${fmtMonth(dates[0])}. Remove the most recent asset to go further back.</div>` : "";
  view.innerHTML = `<div class="page-report"><div class="reportnav-wrap"><div class="reportnav"><div class="tabs" id="tabs"></div>` +
    `<div class="navctx">${nAssets} assets · ${covered}Y · ${r.info.rows_after.toLocaleString("en-US")} trading days</div></div></div>` + warning +
    `<div class="cols-report"><div class="panel" id="side"></div><div id="main"></div></div></div>`;
  renderTabs();
  renderSide();
  renderMain();
}

function renderTabs() {
  $("#tabs").innerHTML = SECTIONS.map((s) =>
    `<button data-act="section" data-v="${s}" class="${state.section === s && !state.focus ? "on" : ""}">${svgIcon(SECTION_ICONS[s])}${s}</button>`).join("");
}

function renderSide() {
  const r = state.report;
  const byReturn = [...r.summary].sort((a, b) => b.annual_return_pct - a.annual_return_pct);
  $("#side").innerHTML = title("Portfolio", `Ranked by annual return, in ${state.currency}`, "Holdings") +
    byReturn.map((row) => `<button class="assetrow ${state.focus === row.ticker ? "on" : ""}" data-act="focus" data-v="${esc(row.ticker)}" aria-label="Details for ${esc(nm(row.ticker))}">` +
      assetRow(nm(row.ticker), row.ticker, null, sparkline(r.normalised[row.ticker]) + changeChip(row.annual_return_pct)) + "</button>").join("") +
    '<div class="caption">Click an asset to see its own analysis.</div><div class="gap"></div><button class="btn block" data-act="back">✎ Edit portfolio</button>';
}

/* the assets are shown with their names, as in the Streamlit version */
function namedSeries(obj) {
  const out = {};
  Object.keys(obj).forEach((t) => { out[nm(t)] = obj[t]; });
  return out;
}

function pills(key, assets, selected, group) {
  return `<div class="chips" data-group="${group}" style="margin-bottom:.8rem">` + assets.map((a) => {
    const on = selected.includes(a);
    const colour = on && state.colors[group][a] ? `<span class="dotc" style="background:${state.colors[group][a]}"></span>` : "";
    return `<button class="pill ${on ? "on" : ""}" data-act="pill" data-group="${group}" data-v="${esc(a)}">${colour}${esc(a)}</button>`;
  }).join("") + "</div>";
}

function pickHighlight(group, assets, fallback) {
  if (!state.highlight[group]) state.highlight[group] = fallback.filter((a) => assets.includes(a));
  state.highlight[group] = state.highlight[group].filter((a) => assets.includes(a));
  return state.highlight[group].slice(0, MAX_HIGHLIGHT);
}

function renderMain() {
  const r = state.report;
  renderTabs();
  const summary = r.summary.map((row) => Object.assign({ name: nm(row.ticker) }, row)); // sorted by return / risk ratio
  const by = (key, max = true) => summary.reduce((best, row) => ((max ? row[key] > best[key] : row[key] < best[key]) ? row : best), summary[0]);
  const bestRet = by("annual_return_pct"), bestRatio = summary[0], mostVol = by("annual_volatility_pct"), worstDd = by("max_drawdown_pct", false);
  const assets = summary.map((s) => s.name);
  let html = "";
  const section = state.section;

  if (state.focus && r.normalised[state.focus]) {
    html += `<div class="fade">${assetDetail(state.focus, summary)}</div>`;
  } else {
    html += `<div class="fade">`;
    if (section === "Overview") {
      html += cards([
        ["up", "Best return", `${signed(bestRet.annual_return_pct)}%`, bestRet.name, "per year"],
        ["target", "Best for risk", bestRatio.ratio.toFixed(2), bestRatio.name, "return ÷ volatility"],
        ["pulse", "Most volatile", `${mostVol.annual_volatility_pct.toFixed(0)}%`, mostVol.name, "typical move per year"],
        ["down", "Deepest fall", `${worstDd.max_drawdown_pct.toFixed(0)}%`, worstDd.name, "from a previous peak"],
        ["target", "Correlation", r.correlation.portfolio_average.toFixed(2), "portfolio score", "weekly average of all pairs"],
      ], "five") +
        title("Return vs risk", "Top left is best: more return for less volatility.", "Chart") + chartBox(Charts.scatterChart(r.summary, r.names), 440) + '<div class="gap"></div>' +
        title("Return per unit of risk", "Annual return divided by annual volatility (not a Sharpe ratio: no risk-free rate).") +
        chartBox(Charts.lollipopChart(summary.map((s) => ({ asset: s.name, value: s.ratio })), "Return / risk ratio", ".2f", (v) => signed(v, 2), true));
    }
    if (section === "My portfolio") html += portfolioSection();
    if (section === "Performance") {
      const sel = pickHighlight("growth", assets, [bestRatio.name, summary[summary.length - 1].name]);
      const colours = stableColors(sel, "growth");
      html += title("Growth of 100", "Every asset starts at 100 at the beginning of the period. Pick up to three to compare; the rest stay grey.", "Chart") +
        pills("growth", assets, sel, "growth") + chartBox(Charts.growthChart(r, r.names, sel, colours), 440) +
        '<div class="caption">× = value at the end divided by the value at the start of the period.</div>' +
        '<details class="expander"><summary>Each asset on its own scale</summary><div class="cols-2" style="margin-bottom:1rem">' +
        Object.keys(r.normalised).map((t) => chartBox(Charts.smallChart(r.dates, r.normalised[t], nm(t), ",.0f"), 150)).join("") + "</div></details>";
    }
    if (section === "Risk") {
      const sel = pickHighlight("dd", assets, [worstDd.name, by("max_drawdown_pct", true).name]);
      const colours = stableColors(sel, "dd");
      html += '<div class="cols-2">' +
        `<div>${title("Deepest fall", "Worst drop from a previous peak, in %.", "Ranking")}${chartBox(Charts.lollipopChart(summary.map((s) => ({ asset: s.name, value: Math.abs(s.max_drawdown_pct) })), "Deepest fall (%)", ".0f", (v) => v.toFixed(0)))}</div>` +
        `<div>${title("Volatility", "Typical size of the moves, in % per year.", "Ranking")}${chartBox(Charts.lollipopChart(summary.map((s) => ({ asset: s.name, value: s.annual_volatility_pct })), "Annual volatility (%)", ".0f", (v) => v.toFixed(0)))}</div></div>` +
        '<div class="gap"></div>' + title("Under water", "How far each asset sat below its previous peak, day after day.", "Chart") +
        pills("dd", assets, sel, "dd") + chartBox(Charts.underwaterChart(r.dates, namedSeries(r.drawdown), sel, colours), 380);
    }
    if (section === "Correlations") html += correlationSection(summary);
    if (section === "Data") html += dataSection(summary);
    html += "</div>";
  }
  html += '<div class="foot">Past performance does not predict future returns. Educational project, not investment advice.</div>';
  $("#main").innerHTML = html;
  flushCharts();
}

function assetDetail(ticker, summary) {
  const r = state.report;
  const name = nm(ticker);
  const row = summary.find((s) => s.ticker === ticker);
  const quoted = r.info.currency_by_ticker[ticker] || "";
  const conv = quoted && quoted !== state.currency ? `quoted in ${quoted}, shown in ${state.currency}` : `in ${state.currency}`;
  const dates = r.dates;
  const fmtMonth = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const one = { [name]: SERIES[0] };
  return `<div class="asset-head"><div class="ad-head"><div class="avatar">${esc(initials(name, ticker))}</div><div><div class="ad-name">${esc(name)}</div>` +
    `<div class="ad-sub">${esc(ticker)} · ${esc(conv)} · ${fmtMonth(dates[0])} – ${fmtMonth(dates[dates.length - 1])}</div></div></div>` +
    '<button class="btn tertiary" data-act="close-focus">✕ Close</button></div>' +
    cards([
      ["up", "Total return", `${signed(row.total_return_pct)}%`, "whole period", ""],
      ["up", "Annual", `${signed(row.annual_return_pct)}%`, "per year", ""],
      ["pulse", "Volatility", `${row.annual_volatility_pct.toFixed(1)}%`, "per year", ""],
      ["target", "Ratio", row.ratio.toFixed(2), "return ÷ risk", ""],
      ["down", "Deepest fall", `${row.max_drawdown_pct.toFixed(1)}%`, "from a peak", ""],
    ], "five") +
    title("Growth of 100", "The asset starts at 100 at the beginning of the period.", "Chart") +
    chartBox(Charts.growthChart({ dates, normalised: { [ticker]: r.normalised[ticker] } }, r.names, [name], one), 360) + '<div class="gap"></div>' +
    title("Under water", "How far the asset sat below its previous peak, day after day.", "Chart") +
    chartBox(Charts.underwaterChart(dates, { [name]: r.drawdown[ticker] }, [name], one), 300);
}

/* ---------- My portfolio (part 4) */
function portfolioSection() {
  const r = state.report, pf = r.portfolio;
  const [mine, equal] = pf.summary;
  const same = pf.weights.every((w) => Math.abs(w.weight - 1 / pf.weights.length) < 0.0005);
  const versus = (key, d, unit = "%", sign = false) => same ? "" : `With equal amounts: ${sign ? signed(equal[key], d) : equal[key].toFixed(d)}${unit}`;
  const colours = { [mine.name]: SERIES[0], [equal.name]: SERIES[1] };
  const shown = same ? [mine.name] : [mine.name, equal.name];
  const value = {};
  shown.forEach((name) => { value[name] = pf.value[name]; });

  const top = pf.weights[0];
  let text = same ? "Every asset has the <b>same weight</b>, so your portfolio is the equal-weighted one. Edit the amounts to compare."
    : `Your portfolio returned <b>${mine.annual_return_pct >= equal.annual_return_pct ? "more" : "less"}</b> and moved <b>${mine.annual_volatility_pct >= equal.annual_volatility_pct ? "more" : "less"}</b> than the same assets with equal weights. `;
  if (!same) {
    const gap = mine.ratio - equal.ratio;
    text += Math.abs(gap) < 0.05 ? "The return / risk ratios are almost the same: <b>no clear winner</b>."
      : `The better return / risk ratio is <b>${gap > 0 ? "yours" : "the equal-weighted one"}</b>.`;
  }

  const rows = (same ? [mine] : pf.summary).map((s) => `<tr><td>${esc(s.name)}</td><td>${signed(s.total_return_pct)} %</td><td>${signed(s.annual_return_pct)} %</td>` +
    `<td>${s.annual_volatility_pct.toFixed(1)} %</td><td>${s.ratio.toFixed(2)}</td><td>${s.max_drawdown_pct.toFixed(1)} %</td><td>${s.diversification_gain_pct.toFixed(1)} %</td></tr>`).join("");
  const shades = Charts.weightShades(pf.weights.length);
  const legend = pf.weights.map((w, i) => `<div class="w-line"><span class="w-dot" style="background:${shades[i]}"></span><span class="w-name">${esc(nm(w.ticker))}</span><span class="w-pct">${(w.weight * 100).toFixed(1)}%</span></div>`).join("");

  return cards([
    ["up", "Annual return", `${signed(mine.annual_return_pct)}%`, "per year", versus("annual_return_pct", 1, "%", true)],
    ["pulse", "Volatility", `${mine.annual_volatility_pct.toFixed(1)}%`, "typical yearly move", versus("annual_volatility_pct", 1)],
    ["target", "Ratio", mine.ratio.toFixed(2), "return ÷ volatility", versus("ratio", 2, "")],
    ["down", "Deepest fall", `${mine.max_drawdown_pct.toFixed(1)}%`, "from a previous peak", versus("max_drawdown_pct", 1)],
    ["target", "Diversification", `${mine.diversification_gain_pct.toFixed(0)}%`, "of the risk removed", versus("diversification_gain_pct", 0)],
  ], "five") +
    title(same ? "Growth of 100" : "My portfolio vs equal-weighted", same ? "The portfolio starts at 100 at the beginning of the period." : "Both start at 100 and hold the same assets. Only the weights change.", "Chart") +
    chartBox(Charts.growthChart({ dates: r.dates, normalised: value }, {}, shown, colours), 400) + reading(text, "Weights are kept constant (rebalanced every day), without fees or taxes.") +
    title("Weights", `The largest is ${nm(top.ticker)}.`, "Allocation") +
    `<div class="weights">${chartBox(Charts.weightsChart(pf.weights.map((w) => ({ asset: nm(w.ticker), weight: w.weight }))), 220)}<div class="w-legend">${legend}</div></div><div class="gap"></div>` +
    title("Diversification gain", "How much less the portfolio moves than its assets taken separately.", "Risk") +
    reading(`On average, weighted by your amounts, your assets move by <b>${mine.weighted_average_volatility_pct.toFixed(1)}%</b> per year. Your portfolio only moves by <b>${mine.annual_volatility_pct.toFixed(1)}%</b>: ` +
      `mixing them removes <b>${mine.diversification_gain_pct.toFixed(0)}%</b> of the risk.`, "It measures risk only, not return: a high gain does not mean the portfolio is good.") +
    title("All figures", "Same indicators as for the assets.") +
    '<div class="table-wrap"><table class="data"><thead><tr><th>Portfolio</th><th>Total return</th><th>Annual return</th><th>Volatility</th><th>Ratio</th><th>Deepest fall</th><th>Div. gain</th></tr></thead>' +
    `<tbody>${rows}</tbody></table></div>`;
}

/* ---------- Correlations (part 3) */
function pairsOf(m) {
  const out = [];
  for (let i = 0; i < m.labels.length; i++) for (let j = 0; j < i; j++) {
    const v = m.values[i][j];
    if (v != null) out.push({ a: m.labels[i], b: m.labels[j], value: v });
  }
  return out;
}
function averageOf(m) { // each asset against the others, lowest first
  return m.labels.map((t, j) => {
    const vals = m.values.map((row) => row[j]).filter((v) => v != null && v !== 1);
    return { ticker: t, value: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  }).filter((x) => x.value != null).sort((a, b) => a.value - b.value);
}
const argBest = (items, key, max = true) => items.reduce((best, x) => ((max ? x[key] > best[key] : x[key] < best[key]) ? x : best), items[0]);
const pairName = (p) => `${nm(p.a)} & ${nm(p.b)}`;
const uniq = (list) => [...new Set(list)];

function correlationSection(summary) {
  const r = state.report, c = r.correlation, names = r.names;
  const daily = c.daily, weekly = c.weekly;
  const wPairs = pairsOf(weekly), wAvg = averageOf(weekly);
  const stressPairs = pairsOf(r.stress.worst_minus_best);
  const reference = r.reference, refName = nm(reference);
  const iwdaIn = Object.keys(r.normalised).includes(REFERENCE_TICKER);
  const refNote = iwdaIn ? `Reference: ${refName}, used as the global market.` : "";
  const max = argBest(wPairs, "value"), min = argBest(wPairs, "value", false);
  const nUp = stressPairs.filter((p) => p.value > 0).length;
  let html = cards([
    ["target", "Most linked", max.value.toFixed(2), pairName(max), "weekly correlation"],
    wAvg.length > 2 ? ["pulse", "Best diversifier", wAvg[0].value.toFixed(2), nm(wAvg[0].ticker), "weekly, average with the others"]
      : ["pulse", "Least linked", min.value.toFixed(2), pairName(min), "weekly correlation"],
    ["up", "Portfolio score", c.portfolio_average.toFixed(2), `${wPairs.length} pairs`, "weekly average correlation"],
    ["down", "In falls", `${nUp} / ${stressPairs.length}`, "pairs more linked", "worst vs best days"],
  ]);

  if (!iwdaIn) {
    html += '<div class="field-label">Reference asset (the market)</div>' +
      `<select class="select" data-act="reference">${Object.keys(r.normalised).map((t) => `<option value="${esc(t)}" ${t === reference ? "selected" : ""}>${esc(nm(t))}</option>`).join("")}</select>` +
      '<div class="caption" style="margin-bottom:1.4rem">The MSCI World (IWDA.AS) is used when it is in the portfolio. Otherwise, pick the asset that best represents the market for you: the rolling and stress charts compare everything with it.</div>';
  }

  // 1. matrix
  html += title("Correlation matrix", "Every pair of assets (the diagonal is each asset with itself). +1: they move together. 0: independent, which already reduces risk. -1: opposite moves.", "Chart") +
    `<div class="chips" style="margin-bottom:.9rem">${CORR_VIEWS.map((v) => `<button class="chip-opt ${v === state.corrView ? "on" : ""}" data-act="corr-view" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div>`;
  if (state.corrView === "Weekly − daily") {
    const diff = { labels: weekly.labels, values: weekly.values.map((row, i) => row.map((v, j) => (v == null || daily.values[i][j] == null ? null : v - daily.values[i][j]))) };
    const biggest = argBest(pairsOf(diff), "value");
    html += chartBox(Charts.heatmapChart(diff, 0.4, true, names), undefined, "matrix") +
      reading(`Red: more linked with weekly returns. The biggest increase is <b>${esc(pairName(biggest))}</b> (${signed(biggest.value, 2)}). Markets close at different times (Europe 17:30, New York 22:00, crypto never): a move after the European close shows up the next day, which lowers daily correlations between markets. Weekly returns reduce this effect.`);
  } else {
    const matrix = state.corrView === "Daily" ? daily : weekly;
    const vPairs = pairsOf(matrix), vAvg = averageOf(matrix);
    const top = argBest(vPairs, "value");
    let text = `Most linked: <b>${esc(pairName(top))}</b> (${top.value.toFixed(2)})` + (top.value >= 0.6 ? ", so holding both adds little diversification." : ".");
    if (vAvg.length > 2) text += ` Least linked to the rest: <b>${esc(nm(vAvg[0].ticker))}</b> (${vAvg[0].value.toFixed(2)} on average).`;
    html += chartBox(Charts.heatmapChart(matrix, 1, false, names), undefined, "matrix") +
      reading(text, state.corrView === "Daily" ? "Daily returns: markets close at different times, which lowers the links between them."
        : "Weekly returns (last price of each week): fairer between markets that close at different times. Computed on returns, not prices.");
  }

  // 2. rolling correlation
  html += title(`Correlation with ${refName} over time`, `Moving window of ${r.rolling ? r.rolling.window : 60} trading days (about 3 months). One number over the whole period is an average: this shows whether the link holds. Daily returns: weekly ones would leave too few points in each window.`, "Chart");
  if (refNote) html += `<div class="caption">${esc(refNote)}</div>`;
  if (!r.rolling) {
    html += '<div class="notice">The period is too short for a 60-day rolling correlation. Choose a longer period.</div>';
  } else {
    const ro = r.rolling, tickers = Object.keys(ro.series);
    const stats = tickers.map((t) => {
      const vals = ro.series[t].filter((v) => v != null);
      return { ticker: t, min: Math.min(...vals), max: Math.max(...vals), mean: vals.reduce((a, b) => a + b, 0) / vals.length };
    }).map((s) => Object.assign(s, { spread: s.max - s.min, absMean: Math.abs(s.mean) }));
    const rNames = tickers.map(nm);
    const def = uniq([nm(argBest(stats, "mean").ticker), nm(argBest(stats, "absMean", false).ticker), nm(argBest(stats, "spread").ticker)]);
    const sel = pickHighlight("corr", rNames, def);
    const colours = stableColors(sel, "corr");
    const stable = argBest(stats, "spread", false), swing = argBest(stats, "spread");
    const text = stable.ticker === swing.ticker
      ? `<b>${esc(nm(stable.ticker))}</b> moves between ${signed(stable.min, 2)} and ${signed(stable.max, 2)}.`
      : `Most stable: <b>${esc(nm(stable.ticker))}</b> (between ${signed(stable.min, 2)} and ${signed(stable.max, 2)}). Biggest swing: <b>${esc(nm(swing.ticker))}</b> (from ${signed(swing.min, 2)} to ${signed(swing.max, 2)}).`;
    html += pills("corr", rNames, sel, "corr") + chartBox(Charts.rollingChart(ro.dates, namedSeries(ro.series), sel, colours), 380) +
      reading(text + " A correlation is not fixed over time: the average alone is not enough.");
  }

  // 3. market stress
  const st = r.stress, share = `${Math.round(st.share * 100)}%`;
  const refIdx = st.worst_corr.labels.indexOf(reference);
  const withRef = st.worst_corr.labels.map((t, j) => ({ ticker: t, value: st.worst_corr.values[refIdx][j] }))
    .filter((x) => x.ticker !== reference && x.value != null).sort((a, b) => Math.abs(a.value) - Math.abs(b.value));
  const nPairs = stressPairs.length;
  let text = `${st.n_worst} worst days (at most ${(st.worst_threshold * 100).toFixed(1)}%) against ${st.n_best} best days. Comparing the two removes a bias: keeping only extreme days lowers every correlation. `;
  text += nPairs === 1 ? `This pair is <b>${nUp ? "more" : "less"} linked</b> when the market falls.` : `<b>${nUp} of ${nPairs}</b> pairs are more linked when the market falls.`;
  if (withRef.length > 1 && Math.abs(withRef[0].value) < 0.3) {
    text += ` On the worst days, the least linked to ${esc(refName)} is <b>${esc(nm(withRef[0].ticker))}</b> (${signed(withRef[0].value, 2)}): it still diversifies when it is needed most.`;
  }
  html += title(`When ${refName} falls`, `Correlation on its ${share} worst days minus its ${share} best days. Red: the pair moves together more when the market falls. Daily returns: weekly ones would leave too few weeks.`, "Chart") +
    chartBox(Charts.heatmapChart(st.worst_minus_best, 0.5, true, names), undefined, "matrix") + reading(text);
  return html;
}

/* ---------- Data */
function dataSection(summary) {
  const r = state.report;
  const rows = summary.map((s) => `<tr><td>${esc(s.name)}</td><td>${signed(s.total_return_pct)} %</td><td>${signed(s.annual_return_pct)} %</td>` +
    `<td>${s.annual_volatility_pct.toFixed(1)} %</td><td>${s.ratio.toFixed(2)}</td><td>${s.max_drawdown_pct.toFixed(1)} %</td></tr>`).join("");
  const cur = Object.entries(r.info.currency_by_ticker).map(([t, c]) => `<tr><td>${esc(nm(t))}</td><td>${esc(t)}</td><td>${esc(c)}</td></tr>`).join("");
  const fx = r.info.fx_tickers.length ? r.info.fx_tickers.join(", ") : "none needed";
  return title("All figures", "Annualised with the number of common trading days actually observed.") +
    '<div class="table-wrap"><table class="data"><thead><tr><th>Asset</th><th>Total return</th><th>Annual return</th><th>Annual volatility</th><th>Return / risk ratio</th><th>Max drawdown</th></tr></thead>' +
    `<tbody>${rows}</tbody></table></div><div class="gap"></div>` + title("Currencies") +
    `<div class="table-wrap"><table class="data"><thead><tr><th>Asset</th><th>Ticker</th><th>Quoted in</th></tr></thead><tbody>${cur}</tbody></table></div>` +
    `<div class="caption">Adjusted closing prices converted to ${esc(state.currency)} (rates: ${esc(fx)}). Only days when every market was open are kept: ${(r.info.rows_before - r.info.rows_after).toLocaleString("en-US")} removed.</div>` +
    '<button class="btn" data-act="csv" id="csv">⬇ Download dataset (CSV)</button>';
}

async function downloadCsv(button) {
  const label = button.textContent;
  button.disabled = true; button.textContent = "Preparing…";
  try {
    const tickers = Object.keys(state.portfolio);
    const response = await fetch(`/api/dataset?tickers=${encodeURIComponent(tickers.join(","))}&base_currency=${state.currency}&n_years=${state.years}`);
    if (!response.ok) throw new Error("dataset");
    const d = await response.json();
    const cols = Object.keys(d.prices);
    const lines = [["Date", ...cols].join(",")];
    d.dates.forEach((date, i) => lines.push([date, ...cols.map((c) => d.prices[c][i])].join(",")));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "dataset_clean.csv" });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  } catch (e) { toast("Could not prepare the dataset. Try again."); }
  button.disabled = false; button.textContent = label;
}

/* ------------------------------------------------------------------ events */
function render() {
  pendingCharts = [];
  window.scrollTo(0, 0);
  if (state.step === "project") renderProject();
  else if (state.step === "report" && Object.keys(state.portfolio).length >= MIN_ASSETS) renderReport();
  else { state.step = "build"; renderBuild(); }
}

document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-nav]");
  if (nav) {
    const key = nav.dataset.nav;
    if (key === "project") goProject(); else if (key === "build") goBuild(); else goReport();
    return;
  }
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act, v = el.dataset.v;
  switch (act) {
    case "nudge-go": closeNudge(); goProject(); break;
    case "nudge-close": closeNudge(); break;
    case "photo": openPhoto(el); break;
    case "add": state.amounts[el.dataset.symbol] = defaultAmount(); state.portfolio[el.dataset.symbol] = el.dataset.name; state.query = ""; state.results = []; { const q = $("#q"); if (q) q.value = ""; } renderResults(); renderPortfolioPanel(); break;
    case "remove": delete state.portfolio[el.dataset.symbol]; delete state.amounts[el.dataset.symbol]; renderResults(); renderPortfolioPanel(); break;
    case "example": state.portfolio = Object.assign({}, EXAMPLE_PORTFOLIO); state.amounts = Object.assign({}, EXAMPLE_AMOUNTS); renderResults(); renderPortfolioPanel(); break;
    case "currency": state.currency = v; renderPortfolioPanel(); break;
    case "years": state.years = parseInt(v, 10); renderPortfolioPanel(); break;
    case "analyse": goReport(); break;
    case "back": goBuild(); break;
    case "section": state.section = v; state.focus = null; renderMain(); break;
    case "focus": state.focus = state.focus === v ? null : v; renderSide(); renderMain(); break;
    case "close-focus": state.focus = null; renderSide(); renderMain(); break;
    case "corr-view": state.corrView = v; renderMain(); break;
    case "pill": {
      const group = el.dataset.group, list = state.highlight[group] || [];
      state.highlight[group] = list.includes(v) ? list.filter((a) => a !== v) : [...list, v];
      renderMain();
      break;
    }
    case "csv": downloadCsv(el); break;
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "q") onSearchInput(e.target.value);
  else if (e.target.dataset && e.target.dataset.amount) { state.amounts[e.target.dataset.amount] = e.target.value; refreshShares(); }
});
document.addEventListener("change", (e) => {
  if (e.target.dataset && e.target.dataset.act === "reference") { state.reference = e.target.value; state.highlight.corr = null; state.colors.corr = {}; renderReport(); }
});

readUrl();
render();
