/* Vega-Lite specs for every chart. Same looks as the Streamlit (Altair) version. */
"use strict";

const C = {
  ink: "#09090b", ink2: "#52525b", muted: "#a1a1aa", grid: "#efeff1", axis: "#d4d4d8", context: "#dcdce0",
  surface: "#ffffff", accent: "#2563eb", neg: "#c8562c", neutral: "#ececea",
  series: ["#2563eb", "#c8562c", "#2f9672"],
  font: '"Fira Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"Fira Code", ui-monospace, "Cascadia Code", Consolas, monospace',
};

const rgba = (hex, a) => {
  const h = hex.replace("#", "");
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
};
const fade = (color, top = 0.22, bottom = 0) => ({
  gradient: "linear", x1: 1, x2: 1, y1: 1, y2: 0,
  stops: [{ offset: 0, color: rgba(color, bottom) }, { offset: 1, color: rgba(color, top) }],
});

/* Shared look: recessive hairline grid and axes. */
const CONFIG = {
  background: "transparent",
  view: { stroke: null },
  axis: { gridColor: C.grid, gridWidth: 1, domainColor: C.axis, tickColor: C.axis, tickSize: 4, labelColor: C.muted, titleColor: C.ink2,
    labelFont: C.mono, titleFont: C.font, labelFontSize: 10, titleFontSize: 11, titleFontWeight: "normal", labelPadding: 6 },
  legend: { labelFont: C.font, titleFont: C.mono, labelColor: C.ink2, titleColor: C.muted, titleFontSize: 10, titleFontWeight: "normal",
    orient: "bottom", symbolType: "stroke", symbolStrokeWidth: 2.5, symbolSize: 180 },
  text: { font: C.font },
};

const PADDING = { left: 8, right: 16, top: 12, bottom: 8 };

/* Draws a spec into an element. `spec` has no config: it is added here. */
function draw(el, spec, height) {
  const full = Object.assign({ $schema: "https://vega.github.io/schema/vega-lite/v5.json", config: CONFIG, padding: PADDING }, spec);
  if (height != null) full.height = height;
  if (full.width == null) {
    // measure the available width ourselves: some browsers give a collapsed box to "container"
    let box = el;
    while (box && box.getBoundingClientRect().width < 200) box = box.parentElement;
    const avail = box ? box.getBoundingClientRect().width : 600;
    full.width = Math.max(240, Math.floor(avail - 40));
  }
  return vegaEmbed(el, full, { actions: false, renderer: "canvas", tooltip: { theme: "custom" } }).catch((e) => { console.error("chart failed", e); el.innerHTML = "<div class=\"notice err\">Chart could not be drawn.</div>"; });
}

const isoDate = (s) => s; // dates are already ISO strings

/* x axis: one tick per new year, same as the notebooks */
function yearAxis(dates) {
  const first = new Date(dates[0]).getUTCFullYear(), last = new Date(dates[dates.length - 1]).getUTCFullYear();
  const values = [];
  for (let y = first + 1; y <= last; y++) values.push(`${y}-01-01`);
  return { format: "%Y", values };
}

/* x domain: the data, plus 20 % on the right for the end labels */
function xDomain(dates) {
  const a = new Date(dates[0]).getTime(), b = new Date(dates[dates.length - 1]).getTime();
  return [dates[0], new Date(b + (b - a) * 0.2).toISOString().slice(0, 10)];
}

/* ------------------------------------------------------------------ line charts with highlighted assets */
/* dates: [..]; series: {label: [values]}; highlighted: [labels]; colors: {label: hex}
   opts: { valueName, format, baseline, below, endText(label, value), yScale, yAxis, noArea, baselineRule } */
function focusLines(dates, series, highlighted, colors, opts) {
  const labels = Object.keys(series);
  const longRows = [];
  labels.forEach((label) => {
    const values = series[label];
    for (let i = 0; i < dates.length; i++) {
      if (values[i] != null) longRows.push({ Date: dates[i], Asset: label, Value: values[i] });
    }
  });
  const xScale = { domain: xDomain(dates) };
  const x = { field: "Date", type: "temporal", title: null, scale: xScale, axis: yearAxis(dates) };
  const y = { field: "Value", type: "quantitative", title: null, scale: opts.yScale || { zero: false },
    axis: Object.assign({ format: opts.axisFormat, tickCount: 5 }, opts.yAxis || {}) };
  const datasets = { long: longRows };
  const layers = [];

  if (opts.baselineRule != null) {
    layers.push({ data: { values: [{ y: opts.baselineRule }] }, mark: { type: "rule", color: opts.baselineColor || C.axis, strokeWidth: 1 },
      encoding: { y: { field: "y", type: "quantitative", scale: opts.yScale || { zero: false } } } });
  }
  // context: every other asset in light grey
  layers.push({
    data: { name: "long" },
    transform: [{ filter: { not: { field: "Asset", oneOf: highlighted } } }],
    mark: { type: "line", strokeWidth: 1, color: C.context },
    encoding: { x, y, detail: { field: "Asset", type: "nominal" },
      tooltip: [{ field: "Asset", type: "nominal" }, { field: "Date", type: "temporal", format: "%d %b %Y" },
        { field: "Value", type: "quantitative", title: opts.valueName, format: opts.format }] },
  });
  if (highlighted.length) {
    const color = { field: "Asset", type: "nominal", scale: { domain: highlighted, range: highlighted.map((a) => colors[a]) }, legend: { title: null } };
    const xPlain = { field: "Date", type: "temporal", scale: xScale };
    const yPlain = { field: "Value", type: "quantitative" };
    // soft gradient from the line to the baseline, one per asset
    if (!opts.noArea) {
      highlighted.forEach((asset) => {
        layers.push({
          data: { name: "long" },
          transform: [{ filter: { field: "Asset", equal: asset } }],
          mark: { type: "area", line: false, color: fade(colors[asset], ...(opts.below ? [0, 0.2] : [0.2, 0])) },
          encoding: { x: xPlain, y: Object.assign({}, yPlain, { scale: opts.yScale || { zero: false } }), y2: { datum: opts.baseline } },
        });
      });
    }
    const focusFilter = [{ filter: { field: "Asset", oneOf: highlighted } }];
    layers.push({ data: { name: "long" }, transform: focusFilter, mark: { type: "line", strokeWidth: 2 }, encoding: { x: xPlain, y: yPlain, color } });

    // crosshair + tooltip: one row per date with one column per highlighted asset
    const wide = dates.map((d, i) => {
      const row = { Date: d };
      highlighted.forEach((a, k) => { row[`v${k}`] = series[a][i]; });
      return row;
    });
    datasets.wide = wide;
    layers.push({
      data: { name: "wide" },
      params: [{ name: "hover", select: { type: "point", nearest: true, on: "pointerover", fields: ["Date"], clear: "pointerout" } }],
      mark: { type: "rule", color: C.ink, strokeWidth: 1 },
      encoding: {
        x: xPlain,
        opacity: { condition: { param: "hover", empty: false, value: 0.35 }, value: 0 },
        tooltip: [{ field: "Date", type: "temporal", format: "%d %b %Y" },
          ...highlighted.map((a, k) => ({ field: `v${k}`, type: "quantitative", title: a, format: opts.format }))],
      },
    });
    layers.push({
      data: { name: "long" }, transform: focusFilter,
      mark: { type: "circle", size: 55, stroke: C.surface, strokeWidth: 2, opacity: 1 },
      encoding: { x: xPlain, y: yPlain, color, opacity: { condition: { param: "hover", empty: false, value: 1 }, value: 0 } },
    });
    // end markers and labels
    const last = highlighted.map((a) => {
      const values = series[a];
      let i = values.length - 1;
      while (i > 0 && values[i] == null) i--;
      return { Asset: a, Date: dates[i], Value: values[i], end: opts.endText(a, values[i]) };
    });
    datasets.last = last;
    layers.push({ data: { name: "last" }, mark: { type: "circle", size: 70, stroke: C.surface, strokeWidth: 2, opacity: 1 }, encoding: { x: xPlain, y: yPlain, color } });
    layers.push({ data: { name: "last" }, mark: { type: "text", align: "left", dx: 9, fontSize: 11, fontWeight: 600, color: C.ink },
      encoding: { x: xPlain, y: yPlain, text: { field: "end", type: "nominal" } } });
  }
  return { datasets, layer: layers, resolve: { scale: { y: "shared" } } };
}

function growthChart(report, names, highlighted, colors) {
  const labels = Object.keys(report.normalised);
  const series = {};
  labels.forEach((t) => { series[names[t] || t] = report.normalised[t]; });
  return focusLines(report.dates, series, highlighted, colors, {
    valueName: "Growth of 100", format: ",.0f", axisFormat: ",.0f", baseline: 100, baselineRule: 100,
    endText: (a, v) => `${a}  ×${(v / 100).toFixed(1)}`,
  });
}

function underwaterChart(dates, series, highlighted, colors) {
  return focusLines(dates, series, highlighted, colors, {
    valueName: "Drawdown", format: ".1%", axisFormat: ".0%", baseline: 0, below: true, baselineRule: 0, baselineColor: C.ink2,
    yScale: { zero: true }, endText: (a, v) => `${a}  ${(v * 100).toFixed(0)}%`,
  });
}

function rollingChart(dates, series, highlighted, colors) {
  const spec = focusLines(dates, series, highlighted, colors, {
    valueName: "Correlation", format: "+.2f", axisFormat: ".1f", baseline: 0, baselineRule: 0, baselineColor: C.ink2, noArea: true,
    yScale: { domain: [-1, 1] }, yAxis: { values: [-1, -0.5, 0, 0.5, 1] },
    endText: (a, v) => `${a}  ${v >= 0 ? "+" : ""}${v.toFixed(2)}`,
  });
  return spec;
}

/* ------------------------------------------------------------------ one small area chart per asset */
function smallChart(dates, values, title, yFormat) {
  const rows = dates.map((d, i) => ({ Date: d, Value: values[i] })).filter((r) => r.Value != null);
  return {
    title: { text: title, anchor: "start", font: C.font, fontSize: 12, fontWeight: 600, color: C.ink, offset: 8 },
    data: { values: rows },
    mark: { type: "area", color: fade(C.series[0], 0.18), line: { color: C.series[0], strokeWidth: 1.5 } },
    encoding: {
      x: { field: "Date", type: "temporal", title: null, axis: { format: "%Y", tickCount: "year", labelOverlap: true } },
      y: { field: "Value", type: "quantitative", title: null, scale: { zero: false }, axis: { format: yFormat, tickCount: 3 } },
      tooltip: [{ field: "Date", type: "temporal", format: "%d %b %Y" }, { field: "Value", type: "quantitative", format: yFormat }],
    },
  };
}

/* ------------------------------------------------------------------ return vs risk scatter */
function labelPositions(data, xDom, plotWidth = 640, plotHeight = 380) {
  const sorted = [...data].sort((a, b) => b.ret - a.ret);
  const rets = sorted.map((d) => d.ret);
  const ySpan = (Math.max(...rets) - Math.min(0, Math.min(...rets)) + 9) || 1;
  const xPerPx = (xDom[1] - xDom[0]) / plotWidth;
  const line = ySpan / plotHeight * 14;
  const char = xPerPx * 6.4;
  const radius = 7;
  const boxes = sorted.map((d) => [d.vol - radius * xPerPx, d.vol + radius * xPerPx, d.ret]);
  sorted.forEach((d) => {
    const x0 = d.vol + (radius + 6) * xPerPx;
    const x1 = x0 + String(d.asset).length * char;
    let cy = d.ret;
    for (const step of [0, -1, 1, -2, 2, -3, 3]) {
      cy = d.ret + step * line;
      if (!boxes.some(([bx0, bx1, by]) => x0 < bx1 && bx0 < x1 && Math.abs(cy - by) < line)) break;
    }
    boxes.push([x0, x1, cy]);
    d.lx = x0; d.ly = cy;
  });
  return sorted;
}

function scatterChart(summary, names) {
  const data = summary.map((r) => ({ asset: names[r.ticker] || r.ticker, vol: r.annual_volatility_pct, ret: r.annual_return_pct,
    ratio: r.ratio, dd: r.max_drawdown_pct }));
  const xs = data.map((d) => d.vol), ys = data.map((d) => d.ret);
  const xLo = Math.max(0, Math.min(...xs) - 4), xHi = Math.max(...xs) + (Math.max(...xs) - Math.min(...xs)) * 0.38 + 2;
  const yLo = Math.min(0, Math.min(...ys)) - 4, yHi = Math.max(...ys) + 5;
  const xScale = { domain: [xLo, xHi], nice: false }, yScale = { domain: [yLo, yHi], nice: false };
  const placed = labelPositions(data.map((d) => Object.assign({}, d)), [xLo, xHi]);
  const rows = data.map((d) => ({ Asset: d.asset, "Annual volatility (%)": d.vol, "Annual return (%)": d.ret, "Return / risk ratio": d.ratio, "Max drawdown (%)": d.dd }));
  return {
    layer: [
      { data: { values: [{ y: 0 }] }, mark: { type: "rule", color: C.axis }, encoding: { y: { field: "y", type: "quantitative", scale: yScale } } },
      { data: { values: rows }, mark: { type: "circle", size: 120, color: C.series[0], opacity: 1, stroke: C.surface, strokeWidth: 2 },
        encoding: {
          x: { field: "Annual volatility (%)", type: "quantitative", title: "Annual volatility (%)", scale: xScale, axis: { tickCount: 8 } },
          y: { field: "Annual return (%)", type: "quantitative", title: "Annual return (%)", scale: yScale },
          tooltip: [{ field: "Asset", type: "nominal" }, { field: "Annual return (%)", type: "quantitative", format: ".1f" },
            { field: "Annual volatility (%)", type: "quantitative", format: ".1f" }, { field: "Return / risk ratio", type: "quantitative", format: ".2f" },
            { field: "Max drawdown (%)", type: "quantitative", format: ".1f" }] } },
      { data: { values: placed.map((d) => ({ Asset: d.asset, lx: d.lx, ly: d.ly })) }, mark: { type: "text", align: "left", dx: 0, fontSize: 11, fontWeight: 500, color: C.ink },
        encoding: { x: { field: "lx", type: "quantitative", scale: xScale }, y: { field: "ly", type: "quantitative", scale: yScale }, text: { field: "Asset", type: "nominal" } } },
    ],
  };
}

/* ------------------------------------------------------------------ lollipops */
/* items: [{asset, value}] ; format: d3 format for the axis ; label(v): text next to the dot */
function lollipopChart(items, column, format, label, signed) {
  const data = [...items].sort((a, b) => b.value - a.value).map((d) => ({ Asset: d.asset, value: d.value, label: label(d.value), zero: 0 }));
  const vals = data.map((d) => d.value);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const pad = (hi - lo) * 0.2 || 1;
  const xScale = { domain: [lo - (lo < 0 ? pad : 0), hi + pad], nice: false };
  const color = signed
    ? { condition: { test: "datum.value >= 0", value: C.accent }, value: C.neg }
    : { value: C.series[0] };
  const y = { field: "Asset", type: "nominal", sort: null, title: null,
    axis: { labelLimit: 220, domain: false, ticks: false, labelColor: C.ink2, labelFont: C.font, labelFontSize: 11 } };
  const xv = { field: "value", type: "quantitative", scale: xScale };
  return {
    height: Math.max(200, 36 * data.length),
    data: { values: data },
    layer: [
      { data: { values: [{ x: 0 }] }, mark: { type: "rule", color: C.axis }, encoding: { x: { field: "x", type: "quantitative", scale: xScale } } },
      { mark: { type: "rule", strokeWidth: 2 }, encoding: { y, x: { field: "zero", type: "quantitative", scale: xScale }, x2: { field: "value" }, color } },
      { mark: { type: "circle", size: 130, opacity: 1, stroke: C.surface, strokeWidth: 2 },
        encoding: { y, x: Object.assign({ title: null, axis: { format, tickCount: 5, grid: true } }, xv), color,
          tooltip: [{ field: "Asset", type: "nominal" }, { field: "value", type: "quantitative", title: column, format }] } },
      { transform: [{ filter: "datum.value >= 0" }], mark: { type: "text", align: "left", dx: 10, font: C.mono, fontSize: 10, color: C.ink2 },
        encoding: { y, x: xv, text: { field: "label", type: "nominal" } } },
      { transform: [{ filter: "datum.value < 0" }], mark: { type: "text", align: "right", dx: -10, font: C.mono, fontSize: 10, color: C.ink2 },
        encoding: { y, x: xv, text: { field: "label", type: "nominal" } } },
    ],
  };
}

/* ------------------------------------------------------------------ correlation heatmap */
/* matrix: {labels: [tickers], values: [[..]]} ; limit: colour range ; signed: show +0.12 ; names: ticker -> name */
function heatmapChart(matrix, limit, signed, names) {
  const labels = matrix.labels;
  const fmt = (v) => {
    if (v == null) return "";
    const s = (signed ? (v >= 0 ? "+" : "-") : v < 0 ? "-" : "") + Math.abs(v).toFixed(2);
    return s === "+0.00" || s === "-0.00" ? "0.00" : s;
  };
  const rows = [];
  labels.forEach((a, i) => labels.forEach((b, j) => {
    const v = matrix.values[i][j];
    rows.push({ Row: a, Column: b, Asset: names[a] || a, With: names[b] || b, Value: v, label: fmt(v), strong: v != null && Math.abs(v) >= limit * 0.6 });
  }));
  const cell = Math.min(90, Math.max(52, Math.floor(540 / labels.length)));
  const size = cell * labels.length;
  const legendFormat = signed ? "+.2f" : ".2f";
  const axis = { domain: false, ticks: false, labelFont: C.mono, labelFontSize: 10, labelColor: C.ink2, labelLimit: 150 };
  const x = { field: "Column", type: "nominal", sort: labels, title: null, axis: Object.assign({ orient: "bottom", labelAngle: -45 }, axis) };
  const y = { field: "Row", type: "nominal", sort: labels, title: null, axis };
  return {
    width: size, height: size,
    data: { values: rows },
    layer: [
      { mark: { type: "rect", cornerRadius: 4, stroke: C.surface, strokeWidth: 2 },
        encoding: { x, y,
          color: { field: "Value", type: "quantitative",
            legend: { title: null, orient: "bottom", gradientLength: Math.min(220, size - 50), gradientThickness: 8, format: legendFormat, tickCount: 5, direction: "horizontal" },
            scale: { domain: [-limit, 0, limit], range: [C.accent, C.neutral, C.neg], clamp: true, interpolate: "lab" } },
          tooltip: [{ field: "Asset", type: "nominal" }, { field: "With", type: "nominal" }, { field: "Value", type: "quantitative", title: "Correlation", format: legendFormat }] } },
      { mark: { type: "text", font: C.mono, fontSize: cell >= 52 ? 10 : 9 },
        encoding: { x, y, text: { field: "label", type: "nominal" },
          color: { condition: { test: "datum.strong", value: "#ffffff" }, value: C.ink } } },
    ],
  };
}

/* ------------------------------------------------------------------ portfolio weights (donut) */
/* one hue, darkest = largest weight: the order carries the meaning, names are in the list next to it */
function weightShades(n) {
  const from = [29, 78, 216], to = [205, 220, 252];
  return Array.from({ length: n }, (_, i) => {
    const t = n > 1 ? i / (n - 1) : 0;
    return `rgb(${from.map((c, k) => Math.round(c + (to[k] - c) * t)).join(",")})`;
  });
}
/* items: [{asset, weight}], largest first */
function weightsChart(items) {
  const shades = weightShades(items.length);
  return {
    width: 220,
    data: { values: items.map((d, i) => ({ Asset: d.asset, Weight: d.weight, rank: i, shade: shades[i] })) },
    mark: { type: "arc", innerRadius: 62, outerRadius: 104, stroke: C.surface, strokeWidth: 2 },
    encoding: {
      theta: { field: "Weight", type: "quantitative", stack: true },
      order: { field: "rank", type: "quantitative" },
      color: { field: "shade", type: "nominal", scale: null },
      tooltip: [{ field: "Asset", type: "nominal" }, { field: "Weight", type: "quantitative", format: ".1%" }],
    },
  };
}

window.Charts = { weightShades, weightsChart, C, CONFIG, PADDING, draw, growthChart, underwaterChart, rollingChart, smallChart, scatterChart, lollipopChart, heatmapChart };
