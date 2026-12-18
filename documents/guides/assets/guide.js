/* Dendrite guides · shared runtime.
 *
 * Adapted from the archived books' runtime (archive/books/assets/book.js): the
 * figure kit, syntax highlighting and listings are unchanged. A guide page loads,
 * in order:
 *
 *   <script src="../assets/guide.js"></script>   this file
 *   <script src="generated.js"></script>          generated: sources, captured commands
 *   <script src="figures.js"></script>            the guide's plates, labs and drawings
 *
 * The page starts itself on DOMContentLoaded. guides/AUTHORING.md documents the
 * markup this file understands. Everything above `start` is pure, so
 * tools/check-figures.mjs can run every figure in Node. The global is still
 * called Book so figures written for the books keep working.
 */
'use strict';
(function () {
const Book = (window.Book = window.Book || {});

// ---------------------------------------------------------------- strings, DOM
const $ = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => Array.from(root.querySelectorAll(s));
const esc = x => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const r1 = v => Math.round(v * 10) / 10;
const fmt = n => String(+(+n).toFixed(3));
const num = (n, digits = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

// ---------------------------------------------------------------- palette
// Diagram colours are book 1's. Chart series use the four categorical slots that
// pass the dataviz validator on the figure surface #102239 (see AUTHORING.md).
const C = {
  ice: '#8acbff', orange: '#ffb476', mint: '#73e3cb', white: '#eaf4ff', gray: '#a5bcd5', red: '#ff939d',
  violet: '#c6aefa', dim: '#304c6a', ink: '#102239', panel: '#1e3955', hot: '#583d32',
  surface: '#102239', grid: '#203b59', axis: '#46638a'
};
const SERIES = ['#338ced', '#e76624', '#00a888', '#9887ef'];
const STATUS = { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d' };
const SEQ = ['#16365f', '#1b4f8f', '#1b64be', '#2370cd', '#338ced', '#519ced', '#84b9f3', '#b6d5f8'];
const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

// ---------------------------------------------------------------- SVG primitives (book 1)
const tx = (x, y, str, col = C.white, size = 15, anchor = 'start', weight = '') =>
  '<text x="' + r1(x) + '" y="' + r1(y) + '" fill="' + col + '" text-anchor="' + anchor + '" font-size="' + size + '"' +
  (weight ? ' font-weight="' + weight + '"' : '') + '>' + esc(str) + '</text>';
const rect = (x, y, w, h, fill = C.dim, rx = 6) =>
  '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(Math.max(w, 0)) + '" height="' + r1(Math.max(h, 0)) + '" rx="' + rx + '" fill="' + fill + '"/>';
const dot = (x, y, r, col) => '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r + '" fill="' + col + '"/>';
const line = (x, y, u, v, col = C.dim, width = 2, dash = '') =>
  '<path d="M' + r1(x) + ' ' + r1(y) + ' L' + r1(u) + ' ' + r1(v) + '" stroke="' + col + '" stroke-width="' + width + '"' +
  (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' fill="none"/>';
const svg = (body, h, w = 820) => '<svg viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" role="img">' + body + '</svg>';
const block = (x, y, w, label, col = C.ice, h = 40) => rect(x, y, w, h, col) + tx(x + w / 2, y + h / 2 + 6, label, C.ink, 16, 'middle');
const anim = (x, y, u, v, col = C.orange) => reduced.matches ? dot(u, v, 6, col)
  : '<circle cx="' + r1(u) + '" cy="' + r1(v) + '" r="6" fill="' + col + '"><animate attributeName="cx" from="' + r1(x) + '" to="' + r1(u) + '" dur=".32s"/><animate attributeName="cy" from="' + r1(y) + '" to="' + r1(v) + '" dur=".32s"/></circle>';
function stats(values, y = 9) {
  const w = 780 / values.length;
  return values.map(([k, v, col], i) => tx(24 + i * w, y + 18, k, C.gray, 14) + tx(24 + i * w, y + 49, v, col || C.white, 23)).join('');
}
// frame(time, note, body, state, more): one step of a plate or lab. `more` can set
// label (shown instead of "12 ms"), snippet, extra, table.
const frame = (time, note, body, state, more) => Object.assign({ time, note, body, state }, more || {});
// lanes: horizontal timelines, one row per name, spans [row, from, to, label, colour].
function lanes(names, spans, at, end, extra = '', unit = 'ms') {
  const x = v => 160 + 626 * v / end, h = names.length * 42 + 85;
  let b = '';
  names.forEach((n, i) => { b += tx(20, 58 + 42 * i, n) + rect(160, 38 + 42 * i, 626, 28, '#1f3854') });
  for (const [i, a, z, label, col] of spans) {
    const w = x(Math.min(at, z)) - x(a);
    if (w > 0) b += rect(x(a), 38 + i * 42, w, 28, col, 4) + (w > label.length * 9 + 8 ? tx(x(a) + w / 2, 58 + i * 42, label, C.ink, 14, 'middle') : '');
  }
  b += line(x(at), 30, x(at), h - 36, C.orange) + tx(Math.min(750, Math.max(160, x(at))), 21, fmt(at) + ' ' + unit, C.orange, 15, 'middle');
  b += tx(160, h - 12, '0', C.gray) + tx(786, h - 12, fmt(end) + ' ' + unit, C.gray, 14, 'end') + tx(465, h - 12, extra, C.gray, 13, 'middle');
  return svg(b, h);
}
// flow: a row of owners with a moving dot and three statistics (book 1's labs).
function flow(labels, rows) {
  return rows.map(([t, active, note, a, b, c], i) => {
    const w = 780 / labels.length;
    let v = labels.map((name, j) => block(22 + j * w, 34, w - 12, name, j === active ? C.orange : '#97b6d7')).join('');
    if (i) v += anim(16 + (rows[i - 1][1] + .5) * w, 89, 16 + (active + .5) * w, 89);
    v += stats([['Context', a, C.ice], ['Current work', b, C.mint], ['Result', c, C.orange]], 108);
    return frame(t, note, svg(v, 190), { Transition: note, Owner: labels[active], Context: a, Work: b, Outcome: c });
  });
}
// motion: book 1's travelling envelope, from (x,y) to (u,v).
function motion(x, y, u, v, time = .76) {
  const d = time + 's';
  const a = (axis, p, q) => reduced.matches ? '' : '<animate attributeName="' + axis + '" from="' + r1(p) + '" to="' + r1(q) + '" dur="' + d + '" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".32 0 .2 1"/>';
  return '<svg x="' + r1(u - 14) + '" y="' + r1(v - 10) + '" width="28" height="20" overflow="visible">' + a('x', x - 14, u - 14) + a('y', y - 10, v - 10) +
    '<circle cx="14" cy="10" r="22" fill="#ffc28c25"/><rect x="1" y="1" width="26" height="18" rx="4" fill="' + C.orange + '" stroke="#fff2de"/><path d="M2 3 L14 12 L26 3" stroke="#94461e" fill="none"/></svg>';
}

// ---------------------------------------------------------------- diagram helpers
// box: a labelled rounded rectangle. label may contain "\n" for a second line.
function box(x, y, w, h, label, o = {}) {
  let g = rect(x, y, w, h, o.fill || C.panel, o.rx ?? 8);
  if (o.stroke) g += '<rect x="' + r1(x + .75) + '" y="' + r1(y + .75) + '" width="' + r1(w - 1.5) + '" height="' + r1(h - 1.5) + '" rx="' + (o.rx ?? 8) + '" fill="none" stroke="' + o.stroke + '" stroke-width="1.5"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + '/>';
  const parts = String(label).split('\n'), size = o.size || 15, gap = size + 4;
  const top = y + h / 2 - (parts.length - 1) * gap / 2 + size * .35;
  parts.forEach((p, i) => { g += tx(x + w / 2, top + i * gap, p, i ? (o.sub || C.gray) : (o.color || C.white), i ? size - 2 : size, 'middle', i ? '' : (o.weight || '')) });
  return g;
}
// chip: a small pill, as used for goroutines, jobs and queue entries.
function chip(x, y, label, col = C.ice, w) {
  const width = w || Math.max(34, String(label).length * 8.4 + 16);
  return rect(x, y, width, 26, col, 13) + tx(x + width / 2, y + 18, label, C.ink, 14, 'middle', '600');
}
const chipWidth = label => Math.max(34, String(label).length * 8.4 + 16);
// arrow: a line with a head at (x2,y2). o: color, width, dash, label, labelColor, head (default true).
function arrow(x1, y1, x2, y2, o = {}) {
  const col = o.color || C.gray, w = o.width || 2, ang = Math.atan2(y2 - y1, x2 - x1), L = 10, s = 5.5;
  const bx = x2 - L * Math.cos(ang), by = y2 - L * Math.sin(ang);
  let g = line(x1, y1, o.head === false ? x2 : bx, o.head === false ? y2 : by, col, w, o.dash || '');
  if (o.head !== false) g += '<path d="M' + r1(x2) + ' ' + r1(y2) + ' L' + r1(bx + s * Math.sin(ang)) + ' ' + r1(by - s * Math.cos(ang)) + ' L' + r1(bx - s * Math.sin(ang)) + ' ' + r1(by + s * Math.cos(ang)) + 'Z" fill="' + col + '"/>';
  if (o.label) {
    const mx = (x1 + x2) / 2 + (o.dx || 0), my = (y1 + y2) / 2 - 8 + (o.dy || 0);
    g += tx(mx, my, o.label, o.labelColor || C.white, o.size || 14, 'middle');
  }
  return g;
}
// seq: a sequence diagram. actors: names. steps: {from, to, label, reply, note}.
// o.active highlights one step; steps after it are drawn dim when o.progressive.
function seq(o) {
  const W = o.w || 820, n = o.actors.length, colW = (W - 40) / n, x = i => 20 + colW * (i + .5);
  const idx = name => { const i = o.actors.indexOf(name); if (i < 0) throw new Error('seq: unknown actor ' + name); return i };
  const rowH = o.rowH || 44, top = 66, H = top + o.steps.length * rowH + 26;
  let g = '';
  o.actors.forEach((a, i) => { g += box(x(i) - Math.min(colW / 2 - 8, 80), 14, Math.min(colW - 16, 160), 34, a, { fill: C.panel, size: 14 }) + line(x(i), 48, x(i), H - 12, C.dim, 1.5, '4 5') });
  o.steps.forEach((s, k) => {
    const y = top + k * rowH + rowH / 2, state = o.active == null ? 'on' : k === o.active ? 'now' : k < o.active || !o.progressive ? 'on' : 'off';
    const col = state === 'now' ? C.orange : state === 'on' ? (s.reply ? C.mint : C.ice) : C.dim;
    const textCol = state === 'off' ? C.dim : state === 'now' ? C.white : C.gray;
    if (s.note) { g += tx(x(idx(s.from)) + 10, y + 5, s.note, textCol, 13); return }
    const a = idx(s.from), b = idx(s.to);
    if (a === b) {
      g += '<path d="M' + r1(x(a)) + ' ' + r1(y - 8) + ' h34 v16 h-26" stroke="' + col + '" stroke-width="2" fill="none"/>' + tx(x(a) + 42, y + 5, s.label, textCol, 13);
    } else {
      g += arrow(x(a) + (b > a ? 6 : -6), y, x(b) + (b > a ? -6 : 6), y, { color: col, dash: s.reply ? '6 4' : '', label: s.label, labelColor: textCol, size: 13 });
    }
  });
  return svg(g, H, W);
}
// tree: nodes {id, label, parent, fill, color, stroke}. Leaves are spaced evenly,
// parents centred over their children. Returns an SVG string.
function tree(o) {
  const W = o.w || 820, nodeW = o.nodeW || 132, nodeH = o.nodeH || 44, levelH = o.levelH || 78;
  const kids = new Map(), byId = new Map(o.nodes.map(n => [n.id, n]));
  for (const n of o.nodes) if (n.parent != null) { if (!kids.has(n.parent)) kids.set(n.parent, []); kids.get(n.parent).push(n) }
  const roots = o.nodes.filter(n => n.parent == null), pos = new Map();
  let leaf = 0, depthMax = 0;
  const place = (n, d) => {
    depthMax = Math.max(depthMax, d);
    const ch = kids.get(n.id) || [];
    if (!ch.length) { pos.set(n.id, [leaf++, d]); return }
    ch.forEach(c => place(c, d + 1));
    pos.set(n.id, [(pos.get(ch[0].id)[0] + pos.get(ch.at(-1).id)[0]) / 2, d]);
  };
  roots.forEach(r => place(r, 0));
  const span = Math.max(1, leaf), slot = (W - 40) / span, H = 24 + (depthMax + 1) * levelH;
  const cx = id => 20 + slot * (pos.get(id)[0] + .5), cy = id => 18 + pos.get(id)[1] * levelH;
  let g = '';
  for (const n of o.nodes) if (n.parent != null && byId.has(n.parent))
    g += line(cx(n.parent), cy(n.parent) + nodeH, cx(n.id), cy(n.id), n.edge || C.dim, 2);
  for (const n of o.nodes) g += box(cx(n.id) - nodeW / 2, cy(n.id), nodeW, nodeH, n.label, { fill: n.fill || C.panel, color: n.color || C.white, stroke: n.stroke, size: n.size || 14 });
  return svg(g, H, W);
}

// ---------------------------------------------------------------- charts
// Charts follow the dataviz rules: thin marks, hairline grid, text in text inks,
// a legend for two or more series, a table view and a hover/focus readout on marks.
function niceStep(range, count) {
  const raw = range / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
function ticks(min, max, count = 5) {
  if (!(max > min)) max = min + 1;
  const step = niceStep(max - min, count), out = [];
  for (let v = Math.floor(min / step + 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(+v.toPrecision(12));
  if (out[out.length - 1] < max) out.push(+(out[out.length - 1] + step).toPrecision(12));
  return out;
}
// One style per axis: full numbers below 10,000, compact (10K) once the axis reaches it.
function axisFmt(ts) {
  const big = Math.max(...ts.map(Math.abs)) >= 10000;
  return v => v === 0 ? '0' : big ? num(v / 1000, 1) + 'K' : num(v, 2);
}
const roundedTop = (x, y, w, h, r = 4) => {
  r = Math.max(0, Math.min(r, w / 2, h));
  return '<path class="mk" d="M' + r1(x) + ' ' + r1(y + h) + ' V' + r1(y + r) + ' Q' + r1(x) + ' ' + r1(y) + ' ' + r1(x + r) + ' ' + r1(y) +
    ' H' + r1(x + w - r) + ' Q' + r1(x + w) + ' ' + r1(y) + ' ' + r1(x + w) + ' ' + r1(y + r) + ' V' + r1(y + h) + 'Z"';
};
// tip: wrap marks so hover and keyboard focus show "value / label".
const tip = (value, label, inner, focusable) => '<g data-tip="' + esc(value) + '|' + esc(label) + '"' + (focusable ? ' tabindex="0"' : '') + '>' + inner + '</g>';
function table(headers, rows) {
  return '<table><thead><tr>' + headers.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}
function legend(items, W, y = 20) {
  // items: [name, colour, kind 'line'|'rect']. Right-aligned in one row.
  const widths = items.map(([n]) => 30 + String(n).length * 7.4 + 16), total = widths.reduce((a, b) => a + b, 0);
  let x = W - 14 - total, g = '';
  items.forEach(([n, col, kind], i) => {
    g += kind === 'rect' ? rect(x, y - 9, 14, 10, col, 2) : line(x, y - 4, x + 18, y - 4, col, 2);
    g += tx(x + (kind === 'rect' ? 20 : 24), y, n, C.gray, 13);
    x += widths[i];
  });
  return g;
}
// line chart. o: {w,h, x:{min,max,label,fmt,ticks,count}, y:{…}, series:[{name, points:[[x,y]], color, step, area, markers, label}],
//                 refs:[{y|x, label}], cursor:{x, label}, endLabels (default true), tipFmt(series, point)}
function lineChart(o) {
  const W = o.w || 820, H = o.h || 300, X = o.x || {}, Y = o.y || {}, S = o.series;
  const many = S.length > 1;
  const m = { l: o.ml ?? 64, r: o.mr ?? (S.some(s => s.label || (many && o.endLabels !== false)) ? 140 : 28), t: 44, b: 46 };
  const xs = S.flatMap(s => s.points.map(p => p[0])), ys = S.flatMap(s => s.points.map(p => p[1])).concat((o.refs || []).filter(r => r.y != null).map(r => r.y));
  let xmin = X.min ?? Math.min(...xs), xmax = X.max ?? Math.max(...xs), ymin = Y.min ?? Math.min(0, ...ys), ymax = Y.max ?? Math.max(...ys);
  const yt = Y.ticks || ticks(ymin, ymax, Y.count || 4), xt = X.ticks || ticks(xmin, xmax, X.count || 6).filter(v => v >= xmin - 1e-9 && v <= xmax + 1e-9);
  ymin = Math.min(ymin, yt[0]); ymax = Math.max(ymax, yt[yt.length - 1]);
  const px = v => m.l + (W - m.l - m.r) * (v - xmin) / ((xmax - xmin) || 1), py = v => H - m.b - (H - m.t - m.b) * (v - ymin) / ((ymax - ymin) || 1);
  const xf = X.fmt || axisFmt(xt), yf = Y.fmt || axisFmt(yt);
  let g = '';
  for (const v of yt) g += line(m.l, py(v), W - m.r, py(v), C.grid, 1) + tx(m.l - 10, py(v) + 5, yf(v), C.gray, 13, 'end');
  g += line(m.l, py(ymin), W - m.r, py(ymin), C.axis, 1);
  for (const v of xt) g += tx(px(v), H - m.b + 21, xf(v), C.gray, 13, 'middle');
  if (Y.label) g += tx(m.l - 10, 24, Y.label, C.gray, 13, 'start');
  if (X.label) g += tx(W - m.r, H - 6, X.label, C.gray, 13, 'end');
  for (const r of o.refs || []) {
    if (r.y != null) g += line(m.l, py(r.y), W - m.r, py(r.y), C.gray, 1.5, '6 4') + tx(W - m.r + 6, py(r.y) + 5, r.label || yf(r.y), C.gray, 13);
    if (r.x != null) g += line(px(r.x), m.t - 6, px(r.x), H - m.b, C.gray, 1.5, '6 4') + tx(px(r.x) + 6, m.t + 6, r.label || xf(r.x), C.gray, 13);
  }
  const pts = (s, i) => s.points.map(([a, b]) => [px(a), py(b)]);
  S.forEach((s, i) => {
    const col = s.color || SERIES[i % SERIES.length], P = pts(s, i);
    if (!P.length) return;
    let d = 'M' + r1(P[0][0]) + ' ' + r1(P[0][1]);
    for (let k = 1; k < P.length; k++) d += s.step ? ' H' + r1(P[k][0]) + ' V' + r1(P[k][1]) : ' L' + r1(P[k][0]) + ' ' + r1(P[k][1]);
    if (s.area) g += '<path d="' + d + ' V' + r1(py(ymin)) + ' H' + r1(P[0][0]) + 'Z" fill="' + col + '" opacity=".1"/>';
    g += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    const marks = s.markers ? P : [P[P.length - 1]];
    for (const [a, b] of marks) g += '<circle cx="' + r1(a) + '" cy="' + r1(b) + '" r="4" fill="' + col + '" stroke="' + C.surface + '" stroke-width="2"/>';
  });
  if (o.cursor) g += line(px(o.cursor.x), m.t - 6, px(o.cursor.x), H - m.b, C.orange, 1.5) + (o.cursor.label ? tx(px(o.cursor.x), m.t - 12, o.cursor.label, C.white, 13, 'middle') : '');
  // Direct labels at line ends, unless they would collide (then the legend carries identity).
  const ends = S.map((s, i) => s.points.length ? { s, i, y: py(s.points[s.points.length - 1][1]), x: px(s.points[s.points.length - 1][0]) } : null).filter(Boolean);
  const wantEnds = S.some(s => s.label) || (many && o.endLabels !== false);
  const sorted = [...ends].sort((a, b) => a.y - b.y), apart = sorted.every((e, k) => !k || e.y - sorted[k - 1].y >= 16);
  if (wantEnds && apart) for (const e of ends) g += tx(e.x + 10, e.y + 5, e.s.label || e.s.name, C.white, 13);
  if (many) g += legend(S.map((s, i) => [s.name, s.color || SERIES[i % SERIES.length], 'line']), W);
  // Hover and focus targets, bigger than the marks.
  const total = S.reduce((a, s) => a + s.points.length, 0), tf = o.tipFmt || ((s, p) => [yf(p[1]) + (Y.unit ? ' ' + Y.unit : ''), s.name + ' · ' + (X.label || 'x') + ' ' + xf(p[0])]);
  if (total <= 600) S.forEach((s, i) => s.points.forEach(p => {
    const [v, l] = tf(s, p);
    g += tip(v, l, '<circle class="hit" cx="' + r1(px(p[0])) + '" cy="' + r1(py(p[1])) + '" r="11" fill="transparent"/>', total <= 40);
  }));
  const xsAll = [...new Set(xs)].sort((a, b) => a - b), step = Math.max(1, Math.ceil(xsAll.length / 60));
  const rows = xsAll.filter((_, k) => k % step === 0 || k === xsAll.length - 1).map(xv => [xf(xv)].concat(S.map(s => { const p = s.points.find(q => q[0] === xv); return p ? yf(p[1]) : '—' })));
  return { svg: svg(g, H, W), table: table([X.label || 'x'].concat(S.map(s => s.name)), rows) };
}
// column chart. o: {categories, series:[{name, values, color}], y:{label, fmt, max, unit}, x:{label}, labels (default true), refs:[{y,label}]}
function barChart(o) {
  const W = o.w || 820, H = o.h || 290, S = o.series, k = S.length, Y = o.y || {}, X = o.x || {};
  const m = { l: o.ml ?? 64, r: o.mr ?? 24, t: 44, b: 50 };
  const vals = S.flatMap(s => s.values).concat((o.refs || []).map(r => r.y));
  const yt = Y.ticks || ticks(Math.min(0, ...vals), Y.max ?? Math.max(...vals) * 1.08, Y.count || 4);
  const ymin = yt[0], ymax = yt[yt.length - 1], yf = Y.fmt || axisFmt(yt), vf = o.valueFmt || yf;
  const py = v => H - m.b - (H - m.t - m.b) * (v - ymin) / ((ymax - ymin) || 1);
  const band = (W - m.l - m.r) / o.categories.length, bw = Math.min(24, (band * .72 - 2 * (k - 1)) / k), group = k * bw + 2 * (k - 1);
  let g = '';
  for (const v of yt) g += line(m.l, py(v), W - m.r, py(v), C.grid, 1) + tx(m.l - 10, py(v) + 5, yf(v), C.gray, 13, 'end');
  if (Y.label) g += tx(m.l - 10, 24, Y.label, C.gray, 13, 'start');
  if (X.label) g += tx(W - m.r, H - 6, X.label, C.gray, 13, 'end');
  for (const r of o.refs || []) g += line(m.l, py(r.y), W - m.r, py(r.y), C.gray, 1.5, '6 4') + tx(W - m.r, py(r.y) - 7, r.label, C.gray, 13, 'end');
  o.categories.forEach((cat, c) => {
    const x0 = m.l + band * c + (band - group) / 2;
    S.forEach((s, i) => {
      const v = s.values[c], x = x0 + i * (bw + 2), top = py(Math.max(v, 0)), h = Math.abs(py(v) - py(0));
      const col = s.color || SERIES[i % SERIES.length];
      let mark = roundedTop(x, top, bw, h) + ' fill="' + col + '"/>';
      mark += '<rect class="hit" x="' + r1(x0 - 4) + '" y="' + r1(m.t) + '" width="' + r1(group + 8) + '" height="' + r1(H - m.t - m.b) + '" fill="transparent"/>';
      g += tip(vf(v) + (Y.unit ? ' ' + Y.unit : ''), (k > 1 ? s.name + ' · ' : '') + (X.label ? X.label + ' ' : '') + cat, mark, true);
      if (o.labels !== false) g += tx(x + bw / 2, top - 7, vf(v), C.white, 13, 'middle');
    });
    g += tx(m.l + band * (c + .5), H - m.b + 21, cat, C.gray, 13, 'middle');
  });
  g += line(m.l, py(0), W - m.r, py(0), C.axis, 1);
  if (k > 1) g += legend(S.map((s, i) => [s.name, s.color || SERIES[i % SERIES.length], 'rect']), W);
  return { svg: svg(g, H, W), table: table([X.label || ''].concat(S.map(s => s.name)), o.categories.map((cat, c) => [cat].concat(S.map(s => vf(s.values[c]))))) };
}
// histogram. o: {bins:[{lo,hi,count}], x:{label,fmt,unit}, y:{label}, marks:[{x,label}], color}
function histogram(o) {
  const W = o.w || 820, H = o.h || 290, X = o.x || {}, Y = o.y || {}, B = o.bins, col = o.color || SERIES[0];
  const m = { l: o.ml ?? 64, r: o.mr ?? 28, t: 44, b: 46 };
  const xmin = X.min ?? B[0].lo, xmax = X.max ?? B[B.length - 1].hi, yt = Y.ticks || ticks(0, Math.max(...B.map(b => b.count)) * 1.05, 4);
  const xt = X.ticks || ticks(xmin, xmax, X.count || 6).filter(v => v >= xmin && v <= xmax), xf = X.fmt || axisFmt(xt), yf = Y.fmt || axisFmt(yt);
  const px = v => m.l + (W - m.l - m.r) * (v - xmin) / ((xmax - xmin) || 1), py = v => H - m.b - (H - m.t - m.b) * v / (yt[yt.length - 1] || 1);
  let g = '';
  for (const v of yt) g += line(m.l, py(v), W - m.r, py(v), C.grid, 1) + tx(m.l - 10, py(v) + 5, yf(v), C.gray, 13, 'end');
  if (Y.label) g += tx(m.l - 10, 24, Y.label, C.gray, 13, 'start');
  if (X.label) g += tx(W - m.r, H - 6, X.label, C.gray, 13, 'end');
  for (const b of B) {
    const x = px(b.lo) + 1, w = Math.max(1, px(b.hi) - px(b.lo) - 2), top = py(b.count);
    const mark = (b.count ? roundedTop(x, top, w, py(0) - top, Math.min(4, w / 2)) + ' fill="' + (b.color || col) + '"/>' : '') +
      '<rect class="hit" x="' + r1(x - 1) + '" y="' + m.t + '" width="' + r1(w + 2) + '" height="' + r1(H - m.t - m.b) + '" fill="transparent"/>';
    g += tip(num(b.count) + (o.countUnit ? ' ' + o.countUnit : ''), xf(b.lo) + '–' + xf(b.hi) + (X.unit ? ' ' + X.unit : ''), mark, B.length <= 40);
  }
  g += line(m.l, py(0), W - m.r, py(0), C.axis, 1);
  for (const v of xt) g += tx(px(v), H - m.b + 21, xf(v), C.gray, 13, 'middle');
  (o.marks || []).forEach((mk, i) => {
    g += line(px(mk.x), m.t - 4, px(mk.x), H - m.b, C.gray, 1.5, '6 4') + tx(px(mk.x) + (mk.anchor === 'end' ? -6 : 6), m.t + 8 + i * 17, mk.label, C.white, 13, mk.anchor || 'start');
  });
  return { svg: svg(g, H, W), table: table([(X.label || 'bin'), Y.label || 'count'], B.map(b => [xf(b.lo) + '–' + xf(b.hi), num(b.count)])) };
}
// heat grid (sequential, one hue). o: {rows, cols, value(r,c), max, fmt, rowLabel, colLabel}
function heatGrid(o) {
  const W = o.w || 820, rows = o.rows, cols = o.cols, cellW = (W - 140) / cols.length, cellH = o.cellH || 30, H = 60 + rows.length * cellH + 30;
  const max = o.max ?? Math.max(...rows.flatMap((_, r) => cols.map((_, c) => o.value(r, c)))), f = o.fmt || (v => num(v, 2));
  let g = '';
  cols.forEach((c, j) => { g += tx(120 + cellW * (j + .5), 46, c, C.gray, 12, 'middle') });
  rows.forEach((rw, i) => {
    g += tx(110, 60 + cellH * i + cellH / 2 + 5, rw, C.gray, 13, 'end');
    cols.forEach((c, j) => {
      const v = o.value(i, j), step = Math.min(SEQ.length - 1, Math.floor((v / (max || 1)) * (SEQ.length - 1) + 1e-9));
      g += tip(f(v), rw + ' · ' + c, '<rect class="mk" x="' + r1(120 + cellW * j + 1) + '" y="' + r1(60 + cellH * i + 1) + '" width="' + r1(cellW - 2) + '" height="' + r1(cellH - 2) + '" rx="3" fill="' + SEQ[step] + '"/>', false);
    });
  });
  if (o.colLabel) g += tx(120, 22, o.colLabel, C.gray, 13);
  return { svg: svg(g, H, W), table: table([o.rowLabel || ''].concat(cols), rows.map((rw, i) => [rw].concat(cols.map((_, j) => f(o.value(i, j)))))) };
}
// cdf points from samples, for a step line.
function cdf(samples) {
  const s = [...samples].sort((a, b) => a - b), n = s.length, out = [];
  s.forEach((v, i) => { if (i === n - 1 || s[i + 1] !== v) out.push([v, (i + 1) / n]) });
  return out;
}

// ---------------------------------------------------------------- Go highlighting
const KW = new Set('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var'.split(' '));
const TYPES = new Set('any bool byte comparable complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr'.split(' '));
const CONSTS = new Set(['true', 'false', 'nil', 'iota']);
function highlight(src) {
  let out = '', i = 0;
  const span = (cls, s) => '<span class="' + cls + '">' + esc(s) + '</span>';
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { let e = src.indexOf('\n', i); if (e < 0) e = src.length; out += span('cm', src.slice(i, e)); i = e; continue }
    if (c === '/' && src[i + 1] === '*') { let e = src.indexOf('*/', i + 2); e = e < 0 ? src.length : e + 2; out += span('cm', src.slice(i, e)); i = e; continue }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++ }
      out += span('str', src.slice(i, j + 1)); i = j + 1; continue;
    }
    if (c === '`') { let e = src.indexOf('`', i + 1); e = e < 0 ? src.length : e + 1; out += span('str', src.slice(i, e)); i = e; continue }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*(\.[0-9_]*)?([eE][+-]?[0-9_]+)?i?|\.[0-9_]+([eE][+-]?[0-9_]+)?)/.exec(src.slice(i, i + 40));
      const w = m ? m[0] : c; out += span('num', w); i += w.length; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const w = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i, i + 80))[0];
      out += KW.has(w) || TYPES.has(w) ? span('kw', w) : CONSTS.has(w) ? span('num', w) : /^[A-Z]/.test(w) ? span('ty', w) : esc(w);
      i += w.length; continue;
    }
    out += esc(c); i++;
  }
  return out;
}

// ---------------------------------------------------------------- generated data
Book.gen = { sources: {}, decls: {}, runs: {}, records: {} };
Book.setGenerated = g => { Book.gen = Object.assign({ sources: {}, decls: {}, runs: {}, records: {} }, g) };
const normDecl = name => String(name).trim().replace(/^\(\*?([A-Za-z0-9_]+)\)\./, '$1.');
Book.declRange = (name, file = 'main.go') => {
  const d = (Book.gen.decls[file] || {})[normDecl(name)];
  if (!d) throw new Error('No declaration "' + name + '" in ' + file + '. Check the name, then run guidegen build.');
  return d;
};
Book.record = args => {
  const r = Book.gen.records[args];
  if (r === undefined) throw new Error('No recording for "' + args + '". Add data-record="' + args + '" to the page and run guidegen build.');
  return r;
};
// snippetLines: the lines a plate shows. spec: {file, decl, find, span, lines:[from,to]}.
// `find` picks the first line in the declaration containing that text; `span`
// lines are shown from there (default 3). Without find, the whole declaration.
function snippetLines(spec) {
  const file = spec.file || 'main.go', src = Book.gen.sources[file];
  if (src == null) throw new Error('No source ' + file + ' in generated.js');
  const lines = src.split('\n');
  let a, b;
  if (spec.lines) [a, b] = spec.lines;
  else {
    [a, b] = Book.declRange(spec.decl, file);
    if (spec.find != null) {
      const k = lines.slice(a - 1, b).findIndex(l => l.includes(spec.find));
      if (k < 0) throw new Error('"' + spec.find + '" not found in ' + spec.decl);
      a = a + k; b = Math.min(b, a + (spec.span || 3) - 1);
    }
  }
  return { file, from: a, lines: lines.slice(a - 1, b) };
}
Book.snippetLines = snippetLines;

// ---------------------------------------------------------------- registries
Book.figures = {};
Book.figure = (key, def) => { Book.figures[key] = def };
Book.draws = {};
Book.draw = (key, fn) => { Book.draws[key] = fn };
// Concepts, registered by ../glossary.js: { title, why, body, step, spec }.
Book.terms = {};
Book.term = (id, def) => { Book.terms[id] = def };
Book.kit = {
  tx, rect, dot, line, svg, block, anim, motion, stats, lanes, flow, frame, fmt, num, esc,
  box, chip, chipWidth, arrow, seq, tree, table, legend, ticks, cdf,
  chart: { line: lineChart, bars: barChart, hist: histogram, heat: heatGrid },
  C, SERIES, STATUS, SEQ, reduced, highlight
};

// ---------------------------------------------------------------- page start (browser only)
const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { } }
};
// A guide sits in guides/<guide>/, the guides index in guides/. The
// specification and the archived books sit beside guides/ in documents/.
function pagePaths() {
  const page = document.body.dataset.page || 'guide';
  const root = page === 'guide' ? '../' : './';
  return { page, root, spec: root + '../spec/dendrite.html', archive: root + '../archive/books/index.html' };
}
// steps: the page's <section data-step> elements, in order. data-part names the
// part, one module, a step belongs to; the sidebar groups steps by it.
function steps() {
  return all('section[data-step]').map(el => {
    const h = $('h2', el);
    return { el, id: el.id, n: el.dataset.step.slice(0, 2), part: el.dataset.part || '', title: el.dataset.title || (h ? h.textContent.trim() : el.dataset.step) };
  });
}
const stepKey = id => 'dendrite-guide:' + (document.body.dataset.guide || location.pathname) + ':' + id;
const logo = '<svg viewBox="0 0 38 38" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M6 19H18L30 7M18 19L30 31" stroke="currentColor" stroke-width="3" fill="none"/><circle cx="6" cy="19" r="5"/><circle cx="30" cy="7" r="5"/><circle cx="30" cy="31" r="5"/></svg>';

function buildChrome(P) {
  const main = $('main') || document.body, B = document.body.dataset;
  if (P.page === 'guide' && !$('aside')) {
    const aside = document.createElement('aside');
    let navHTML = '<a class="book" href="' + P.root + 'index.html">' + esc(B.guideTitle || 'Dendrite guide') + '</a>';
    if ($('section#start')) navHTML += '<a href="#start" data-step-link="start"><em>··</em><span>Start here</span></a>';
    let part = '';
    for (const s of steps()) {
      if (s.part && s.part !== part) navHTML += '<div class="cat">' + esc(s.part) + '</div>';
      part = s.part;
      navHTML += '<a href="#' + esc(s.id) + '" data-step-link="' + esc(s.id) + '"><em>' + esc(s.n) + '</em><span>' + esc(s.title) + '</span><i class="tick" aria-label="done" hidden>✓</i></a>';
    }
    if ($('section#glossary')) navHTML += '<a href="#glossary" data-step-link="glossary"><em>Aa</em><span>Words used</span></a>';
    navHTML += '<div class="shortcuts"><a href="' + P.root + 'index.html">All guides</a><a href="' + P.spec + '">Project specification ↗</a><a href="' + P.archive + '">Older topic books</a></div>';
    aside.innerHTML = '<a class="brand" href="' + P.root + 'index.html">' + logo + 'Dendrite</a><nav aria-label="Steps">' + navHTML + '</nav>';
    document.body.insertBefore(aside, document.body.firstChild);
  }
  if (!$('header', main)) {
    const header = document.createElement('header');
    const guide = P.page === 'guide';
    header.innerHTML = '<div class="bar">' + (guide ? '<button id="menu" aria-label="Toggle steps">☰</button>' : '') +
      '<strong>' + esc(B.guideShort || B.guideTitle || 'Dendrite guides') + '</strong><span id="locationLabel"></span>' +
      (guide ? '<input type="search" id="search" placeholder="Search this guide   /" aria-label="Search this guide">' : '<span style="margin-left:auto"></span>') +
      '<button id="theme" title="Toggle colour theme">Dark</button><button id="printer">Print</button></div><div id="progress"></div>';
    main.insertBefore(header, main.firstChild);
    const hits = document.createElement('div'); hits.id = 'hits'; hits.hidden = true;
    header.after(hits);
  }
}

function renderListings() {
  for (const pre of all('pre.listing')) {
    // A listing that names declarations or lines comes from main.go unless data-src says otherwise.
    const file = pre.dataset.src || '';
    const lang = pre.dataset.lang || (/\.ya?ml$/.test(file) ? 'yaml' : /(^|\/)go\.mod$/.test(file) ? 'go.mod' : /\.json$/.test(file) ? 'json' : file ? 'go' : 'text');
    // The reader's path: drop the step folder and _gaps/ from the source key.
    // A detour's files are standalone examples, labelled as such.
    const detour = file.startsWith('detours/');
    const path = detour ? file.slice(8) : file.replace(/^\d\d-[a-z0-9-]+\//, ''), shownPath = path.replace(/^_gaps\//, ''), gap = path !== shownPath;
    let code, label;
    try {
      if (file) {
        const src = Book.gen.sources[file];
        if (src == null) throw new Error('No source ' + file + '. Run guidegen build.');
        const lines = src.split('\n'), last = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
        let ranges = pre.dataset.decl ? pre.dataset.decl.split(',').map(s => Book.declRange(s, file))
          : pre.dataset.lines ? [pre.dataset.lines.split('-').map(Number)] : [[1, last]];
        ranges = ranges.slice().sort((a, b) => a[0] - b[0]);
        code = ranges.map(([a, b]) => lines.slice(a - 1, b).join('\n')).join('\n\n// …\n\n');
        const whole = !pre.dataset.decl && !pre.dataset.lines;
        const scope = whole
          ? (gap ? 'whole file with your gap' : 'whole file') + ', ' + last + ' lines'
          : 'extract · ' + ranges.map(([a, b]) => a === b ? 'line ' + a : 'lines ' + a + '–' + b).join(', ');
        label = (pre.dataset.label ? pre.dataset.label + ' · ' : '') + (detour ? 'Go detour · _detours/' : '') + shownPath + ' · ' + scope;
      } else {
        code = pre.textContent.replace(/^\n+/, '').replace(/\s+$/, '');
        label = pre.dataset.label || 'Sketch';
      }
    } catch (err) { code = '// ' + err.message; label = 'Listing unavailable'; console.error(err) }
    const box = document.createElement('div');
    box.className = 'source';
    box.innerHTML = '<div class="srcbar"><b>' + esc(lang === 'go.mod' ? 'GO.MOD' : lang.toUpperCase()) + '</b> &nbsp; / &nbsp; ' + esc(label) + '<button class="copy">Copy</button></div><pre><code>' + (lang === 'go' ? highlight(code) : esc(code)) + '</code></pre>';
    if (pre.hasAttribute('data-full')) {
      const d = document.createElement('details');
      d.className = 'programText'; if (pre.id) d.id = pre.id;
      d.innerHTML = '<summary>' + esc(pre.dataset.summary || ('Show ' + shownPath + ' · ' + code.split('\n').length + ' lines')) + '</summary>';
      d.append(box); pre.replaceWith(d);
    } else { if (pre.id) box.id = pre.id; pre.replaceWith(box) }
  }
}

// renderRuns fills each <pre class="run" data-cmd> with the output captured in
// the tree after its step, as guidegen recorded it. data-gaps: captured with
// the step's gap files in place, as the reader first sees it. data-detour:
// captured in the guide's _detours module of standalone examples.
function renderRuns() {
  for (const pre of all('pre.run')) {
    const cmd = pre.dataset.cmd || '', sec = pre.closest('section[data-step]');
    const r = Book.gen.runs[pre.hasAttribute('data-detour') ? 'cmd:detours:' + cmd
      : 'cmd:' + (sec ? sec.dataset.step : '') + ':' + (pre.hasAttribute('data-gaps') ? 'gaps:' : '') + cmd];
    let html = '<span class="prompt">$ </span><span class="cmdline">' + esc(cmd) + '</span>\n';
    if (!r) html += esc('(no captured output yet: run go run ./guides/tools/guidegen build)');
    else {
      html += esc(r.out.replace(/\n+$/, ''));
      if (r.exit && !/exit status \d+\s*$/.test(r.out)) html += (r.out.trim() ? '\n' : '') + '<span class="exit">exit status ' + r.exit + '</span>';
    }
    pre.innerHTML = html;
    if (pre.hasAttribute('data-volatile') && !(pre.nextElementSibling && pre.nextElementSibling.classList.contains('runnote'))) {
      const p = document.createElement('p'); p.className = 'runnote';
      p.textContent = 'Captured when this page was built. These numbers depend on the machine, so yours will differ.';
      pre.after(p);
    }
  }
}

// A selection survives stepping. A new experiment clears it. Native buttons
// also let keyboard and touch readers inspect a mark without hovering.
function showItem(root, items, key) {
  const panel = $('.readout', root);
  if (!panel) return;
  const item = items?.[key];
  panel.hidden = !item;
  panel.innerHTML = item ? item.text : '';
  for (const b of all('[data-pick]', root)) {
    b.setAttribute('aria-pressed', String(b.dataset.pick === key));
    b.classList.toggle('related', !!item?.related?.includes(b.dataset.pick));
  }
  for (const edge of all('[data-from]', root)) {
    edge.classList.toggle('related', edge.dataset.from === key);
  }
}

function renderDraws() {
  for (const el of all('[data-draw]')) {
    const fn = Book.draws[el.dataset.draw];
    let out;
    try {
      if (!fn) throw new Error('No drawing "' + el.dataset.draw + '" in figures.js');
      out = fn(el);
    } catch (err) { out = svg(tx(20, 40, err.message, C.red, 15), 70); console.error(err) }
    if (typeof out === 'string') out = { svg: out };
    const holder = document.createElement('div'); holder.className = 'scroller'; holder.innerHTML = out.html || out.svg;
    const s = holder.querySelector('svg');
    if (out.html) {
      holder.setAttribute('role', 'group');
      if (el.dataset.alt) holder.setAttribute('aria-label', el.dataset.alt);
    } else if (s && el.dataset.alt) s.setAttribute('aria-label', el.dataset.alt);
    if (out.items) {
      holder.insertAdjacentHTML('beforeend', '<div class="readout" aria-live="polite"></div>');
      holder.addEventListener('click', e => {
        const hit = e.target.closest('[data-pick]');
        if (hit) showItem(holder, out.items, hit.dataset.pick);
      });
      showItem(holder, out.items, out.selected);
    }
    const cap = $('figcaption', el);
    el.insertBefore(holder, cap || null);
    if (out.table) {
      const d = document.createElement('details'); d.className = 'tableview';
      d.innerHTML = '<summary>Table view</summary><div class="scroll">' + out.table + '</div>';
      el.insertBefore(d, cap ? cap.nextSibling : null);
    }
  }
}

let activeStop = () => { };
let counters = { plate: 0, lab: 0 };
function attachFigure(el) {
  const key = el.dataset.figure, def = Book.figures[key];
  if (!def) { el.innerHTML = '<p style="padding:16px">Missing figure "' + esc(key) + '" in figures.js</p>'; return }
  const plate = def.kind === 'plate';
  el.classList.add('lab'); if (plate) el.classList.add('story');
  const label = def.label || (plate ? 'Plate ' + (++counters.plate) : 'LAB ' + String(++counters.lab).padStart(2, '0'));
  const fields = def.fields || [];
  const presets = def.presets || [];
  el.innerHTML = '<div class="labtop"><b>' + esc(def.title) + '</b><small>' + label + '</small></div>' +
    '<div class="fields">' + fields.map(([lab, opts], i) => i === def.range?.field
      ? '<label>' + esc(lab) + ' <input type="range" min="' + def.range.min + '" max="' + (def.range.min + opts.length - 1) + '" value="' + def.range.initial + '"><output></output></label>'
      : '<label>' + esc(lab) + ' <select>' + opts.map(v => '<option>' + esc(v) + '</option>').join('') + '</select></label>').join('') +
    (def.jumps || []).map(([name], i) => '<button class="jump" data-i="' + i + '">' + esc(name) + '</button>').join('') + '</div>' +
    (presets.length ? '<div class="fields">' + presets.map(([name], i) =>
      '<button class="preset" data-i="' + i + '">' + esc(name) + '</button>').join('') + '</div>' : '') +
    '<div class="playback"><div class="controls"><button class="play">▶ Play</button><button class="prev">Back</button><button class="next">Step</button><button class="reset">Reset</button>' +
    '<select class="speed" aria-label="Playback speed"><option>0.5×</option><option selected>1×</option><option>2×</option><option>4×</option></select><span class="count"></span></div>' +
    '<div class="scrub"><input type="range" min="0" value="0" aria-label="Walk through the figure"><output></output></div></div>' +
    '<div class="viz" tabindex="0" role="group" aria-label="' + esc(def.title) + '"></div>' +
    '<div class="readout" aria-live="polite" hidden></div><div class="summary" aria-live="polite"></div>' +
    (plate ? '<div class="snippet"></div><div class="additional"></div>' : '') +
    '<details class="inspect" hidden><summary>Inspect state</summary><dl></dl></details>' +
    '<details class="tableview" hidden><summary>Table view</summary><div class="scroll"></div></details>';
  const find = s => $(s, el), play = find('.play'), slider = find('.scrub input'), speed = find('.speed'), inputs = all('.fields select, .fields input', el);
  const viz = find('.viz');
  let timer = null, frames = [], idx = 0, selected = null;
  const unit = def.unit || 'ms';
  function render() {
    const f = frames[idx];
    const focused = viz.contains(document.activeElement) ? document.activeElement.dataset : null;
    viz.innerHTML = f.body;
    const graphic = find('.viz > svg'); if (graphic) graphic.setAttribute('aria-label', def.title + ': ' + f.note);
    showItem(el, f.items, selected || f.selected);
    if (f.stage != null) all('.jump', el).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === f.stage)));
    if (focused && (focused.seek || focused.pick)) {
      const target = all('button', viz).find(b => focused.seek ? b.dataset.seek === focused.seek : b.dataset.pick === focused.pick);
      (target || viz).focus({ preventScroll: true });
    }
    find('.summary').textContent = f.note;
    find('.count').textContent = (idx + 1) + ' / ' + frames.length;
    slider.value = idx;
    const at = f.label != null ? f.label : f.time == null ? 'Step ' + (idx + 1) : fmt(f.time) + ' ' + unit;
    find('.scrub output').textContent = at;
    slider.setAttribute('aria-valuetext', at);
    const st = f.state && Object.keys(f.state).length ? f.state : null, ins = find('.inspect');
    ins.hidden = !st;
    if (st) find('dl').innerHTML = Object.entries(st).map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('');
    const tv = find('.tableview'); tv.hidden = !f.table; if (f.table) find('.tableview .scroll').innerHTML = f.table;
    if (plate) {
      const sn = find('.snippet');
      if (f.snippet) {
        try {
          const s = snippetLines(f.snippet);
          const path = s.file.replace(/^\d\d-[^/]+\/(?:_gaps\/)?/, '');
          sn.innerHTML = '<a href="#' + esc(f.snippet.href || def.listing || 'listing') + '" title="See the listing">' + esc(path) + ' · line ' + s.from + ' ↗</a><pre>' +
            s.lines.map((t, j) => '<span class="ln">' + (s.from + j) + '</span>' + highlight(t)).join('\n') + '</pre>';
          const link = $('a', sn);
          link.onclick = e => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            stop();
            const target = document.getElementById(link.hash.slice(1));
            if (!target?.matches('details.programText')) return;
            target.open = true;
            const pre = $('pre', target);
            pre.scrollTop = Math.max(0, s.from - 4) * parseFloat(getComputedStyle(pre).lineHeight);
          };
        } catch (err) { sn.textContent = err.message; console.error(err) }
      } else sn.innerHTML = '';
      find('.additional').textContent = f.extra || '';
    }
    find('.prev').disabled = idx === 0; find('.next').disabled = idx === frames.length - 1;
    if (timer && graphic && graphic.unpauseAnimations) graphic.unpauseAnimations();
  }
  function stop() {
    clearTimeout(timer); timer = null;
    play.textContent = idx === frames.length - 1 ? 'Replay' : '▶ Play';
  }
  function jump(to) { stop(); idx = Math.max(0, Math.min(frames.length - 1, to)); render(); stop() }
  function rebuild(finish = false) {
    selected = null;
    const values = inputs.map((s, i) => {
      if (i !== def.range?.field) return s.value;
      const value = fields[i][1][+s.value - def.range.min];
      s.nextElementSibling.textContent = value;
      s.setAttribute('aria-valuetext', value);
      return value;
    });
    try { frames = def.build(values) } catch (err) { console.error(err); frames = [frame(null, 'This figure failed: ' + err.message, svg(tx(20, 40, err.message, C.red), 70))] }
    if (!frames.length) frames = [frame(null, 'Nothing to show for these settings.', svg('', 40))];
    slider.max = frames.length - 1;
    jump(finish ? frames.length - 1 : (def.start ? def.start(frames) : 0));
  }
  const delay = () => (def.pace || (plate ? 2000 : Math.max(22, Math.min(1100, 14500 / frames.length)))) / parseFloat(speed.value);
  function tick() {
    if (idx >= frames.length - 1) { stop(); return }
    play.textContent = 'Pause';
    timer = setTimeout(() => { idx++; render(); tick() }, delay());
  }
  play.onclick = () => { if (timer) { stop(); return } activeStop(); activeStop = stop; if (idx === frames.length - 1) jump(0); tick() };
  find('.next').onclick = () => jump(idx + 1); find('.prev').onclick = () => jump(idx - 1);
  find('.reset').onclick = () => { selected = null; jump(0) };
  slider.oninput = () => jump(+slider.value);
  inputs.forEach((s, i) => {
    if (i === def.range?.field) s.oninput = () => rebuild(true);
    else s.onchange = () => rebuild(idx === frames.length - 1);
  });
  all('.preset', el).forEach(b => b.onclick = () => {
    const [, values, finish] = presets[+b.dataset.i];
    inputs.forEach((s, i) => { s.value = i === def.range?.field ? def.range.min + fields[i][1].indexOf(values[i]) : values[i] });
    rebuild(finish);
  });
  viz.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.seek != null) jump(+b.dataset.seek);
    if (b.dataset.pick) {
      stop();
      selected = b.dataset.pick;
      showItem(el, frames[idx].items, selected);
    }
  });
  all('.jump', el).forEach(b => b.onclick = () => { const k = def.jumps[+b.dataset.i][1](frames); if (k >= 0) jump(k) });
  find('.viz').addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); jump(idx + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); jump(idx - 1) }
  });
  // A printed lab needs a complete run even if the reader has not pressed Play.
  let printIndex;
  addEventListener('beforeprint', () => {
    if (printIndex != null) return;
    printIndex = idx;
    jump(frames.length - 1);
  });
  addEventListener('afterprint', () => {
    if (printIndex != null) jump(printIndex);
    printIndex = null;
  });
  rebuild();
}

function setupTooltips() {
  const tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.hidden = true; document.body.append(tipEl);
  const show = (g, x, y) => {
    const [v, l] = g.getAttribute('data-tip').split('|');
    tipEl.replaceChildren(); const b = document.createElement('b'); b.textContent = v; const s = document.createElement('span'); s.textContent = l || '';
    tipEl.append(b, s); tipEl.hidden = false;
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    tipEl.style.left = Math.min(innerWidth - w - 8, x + 14) + 'px'; tipEl.style.top = Math.max(8, y - h - 12) + 'px';
  };
  document.addEventListener('pointermove', e => { const g = e.target.closest && e.target.closest('[data-tip]'); if (g) show(g, e.clientX, e.clientY); else tipEl.hidden = true });
  document.addEventListener('focusin', e => { const g = e.target.closest && e.target.closest('[data-tip]'); if (g) { const r = g.getBoundingClientRect(); show(g, r.left + r.width / 2, r.top) } });
  document.addEventListener('focusout', () => { tipEl.hidden = true });
  addEventListener('scroll', () => { tipEl.hidden = true }, { passive: true });
}

// ---------------------------------------------------------------- concept panels
// <a data-term="id"> marks a concept defined in ../glossary.js. Hovering it for
// OPEN_MS opens a panel; holding for LOCK_MS more locks the panel, as tooltips
// do in grand strategy games. Until it locks, a panel ignores the pointer, so
// moving off the term closes it. Once locked, the pointer can move into the
// panel, and the terms inside open panels of their own, as deep as you like.
// Clicking or tapping a term opens its panel already locked. Tab focuses a
// term and opens its panel, Enter or Space locks it and moves focus inside,
// Escape closes the top panel. In print the panels are replaced by the
// "Words used in this guide" section that fillGlossary writes.
const OPEN_MS = 150, LOCK_MS = 900, CLOSE_MS = 80, LOCKED_CLOSE_MS = 350;
const termLabel = id => (Book.terms[id] ? Book.terms[id].title : id);
function termMore(def, P, anchor) {
  const bits = [];
  if (def.step) {
    const [guide, hash] = def.step.split('#'), here = guide === document.body.dataset.guide;
    const sec = here && document.getElementById(hash), n = hash.replace(/^step-/, '');
    if (!(sec && anchor && sec.contains(anchor)))
      bits.push('<a href="' + (here ? '' : P.root + guide + '/index.html') + '#' + esc(hash) + '">' +
        (here ? 'Built in step ' + esc(n) : 'Built in ' + esc(guide.split('-')[0].toUpperCase()) + ', step ' + esc(n) + ' ↗') + '</a>');
  }
  if (def.go) {
    // A Go concept links to the detour that refreshes it, unless the panel is opened from inside that detour.
    const [guide, hash] = def.go.split('#'), here = guide === document.body.dataset.guide, box = here && document.getElementById(hash);
    if (!(box && anchor && box.contains(anchor)))
      bits.push('<a href="' + (here ? '' : P.root + guide + '/index.html') + '#' + esc(hash) + '">Go detour' + (here ? '' : ' in ' + esc(guide.split('-')[0].toUpperCase()) + ' ↗') + '</a>');
  }
  if (def.spec) bits.push('<a href="' + P.spec + '#' + esc(def.spec[0]) + '">Specification · ' + esc(def.spec[1]) + ' ↗</a>');
  return bits.length ? '<p class="tt-more">' + bits.join('') + '</p>' : '';
}
// fillGlossary writes every term the page uses, and every term those entries
// use in turn, into [data-glossary], alphabetically.
function fillGlossary(P) {
  const box = $('[data-glossary]'); if (!box) return;
  const used = new Set(all('a[data-term]').filter(a => !box.contains(a)).map(a => a.dataset.term)), todo = [...used];
  while (todo.length) {
    const def = Book.terms[todo.pop()]; if (!def) continue;
    for (const m of String(def.why + def.body).matchAll(/data-term="([^"]+)"/g)) if (!used.has(m[1])) { used.add(m[1]); todo.push(m[1]) }
  }
  const ids = [...used].filter(id => Book.terms[id]).sort((a, b) => termLabel(a).localeCompare(termLabel(b)));
  box.innerHTML = ids.map(id => {
    const d = Book.terms[id];
    return '<div class="gloss"><h3 id="term-' + esc(id) + '">' + esc(d.title) + '</h3><p class="why">' + d.why + '</p><p>' + d.body + '</p>' + termMore(d, P, null) + '</div>';
  }).join('');
}
function setupTerms(P) {
  fillGlossary(P);
  const decorate = a => { a.classList.add('term'); if (!a.getAttribute('href')) a.setAttribute('href', '#term-' + a.dataset.term); a.setAttribute('aria-haspopup', 'dialog') };
  all('a[data-term]').forEach(decorate);
  const stack = [];                       // open panels, outermost first: { a, panel, locked, lockT, closeT }
  let pendingA = null, pendingT = 0, quiet = false;
  const levelOf = el => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].panel.contains(el)) return i; return -1 };
  const entryOf = a => stack.find(s => s.a === a);
  function closeFrom(i) {
    while (stack.length > Math.max(0, i)) {
      const s = stack.pop(); clearTimeout(s.lockT); clearTimeout(s.closeT); s.panel.remove(); s.a.removeAttribute('aria-expanded');
    }
  }
  function lock(s) { if (s.locked) return; s.locked = true; clearTimeout(s.lockT); s.panel.classList.add('locked') }
  function place(panel, a) {
    const rects = a.getClientRects(), first = rects[0] || a.getBoundingClientRect(), last = rects[rects.length - 1] || first;
    const w = panel.offsetWidth, h = panel.offsetHeight;
    let top = last.bottom + 8, left = last.left;
    if (top + h > innerHeight - 8 && first.top - 8 - h >= 8) { top = first.top - 8 - h; left = first.left }
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    panel.style.left = left + scrollX + 'px'; panel.style.top = top + scrollY + 'px';
  }
  function open(a, level, locked) {
    const def = Book.terms[a.dataset.term]; if (!def) return null;
    closeFrom(level);
    const panel = document.createElement('div');
    panel.className = 'tt'; panel.tabIndex = -1; panel.style.zIndex = 40 + level;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', def.title);
    panel.style.setProperty('--lock', LOCK_MS + 'ms');
    const trail = stack.slice(0, level).map(s => esc(termLabel(s.a.dataset.term)));
    panel.innerHTML = (trail.length ? '<div class="tt-trail">' + trail.join(' › ') + ' ›</div>' : '') +
      '<div class="tt-head"><b>' + esc(def.title) + '</b><span class="tt-pin">locked</span></div>' +
      '<p class="tt-why">' + def.why + '</p><p>' + def.body + '</p>' + termMore(def, P, a) + '<i class="tt-lock"></i>';
    all('a[data-term]', panel).forEach(decorate);
    document.body.append(panel); place(panel, a);
    const s = { a, panel, locked: false, lockT: 0, closeT: 0 };
    stack.push(s); a.setAttribute('aria-expanded', 'true');
    if (locked) lock(s); else s.lockT = setTimeout(() => lock(s), LOCK_MS);
    return s;
  }
  // An entry stays open while the pointer is on its term, or, once locked,
  // anywhere in its panel or in a panel opened from it.
  function pointerAt(target) {
    stack.forEach((s, i) => {
      const held = s.a.contains(target) || (s.locked && levelOf(target) >= i);
      if (held) { clearTimeout(s.closeT); s.closeT = 0 }
      else if (!s.closeT) s.closeT = setTimeout(() => { const k = stack.indexOf(s); if (k >= 0) closeFrom(k) }, s.locked ? LOCKED_CLOSE_MS : CLOSE_MS);
    });
    const a = target.closest ? target.closest('a[data-term]') : null;
    if (a !== pendingA) { clearTimeout(pendingT); pendingA = null }
    if (a && !pendingA && !entryOf(a)) {
      pendingA = a;
      pendingT = setTimeout(() => { pendingA = null; open(a, levelOf(a) + 1, false) }, OPEN_MS);
    }
  }
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') pointerAt(e.target) });
  document.addEventListener('pointerout', e => { if (e.pointerType !== 'touch' && !e.relatedTarget) pointerAt(document.documentElement) });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-term]');
    if (a) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;        // follow the link to the entry under "Words used"
      e.preventDefault(); clearTimeout(pendingT); pendingA = null;
      const s = entryOf(a) || open(a, levelOf(a) + 1, true);
      if (s) { lock(s); if (e.detail === 0) s.panel.focus() } // Enter or Space: move focus inside
      return;
    }
    if (e.target.closest('.tt a')) { setTimeout(() => closeFrom(0)); return }   // a link out of a panel
    if (!e.target.closest('.tt')) closeFrom(0);
  });
  document.addEventListener('keydown', e => {
    const a = e.target.closest && e.target.closest('a[data-term]');
    if (a && e.key === ' ') { e.preventDefault(); a.click() }
    if (e.key === 'Escape' && stack.length) {
      const s = stack[stack.length - 1], inside = s.panel.contains(document.activeElement) || document.activeElement === s.a;
      closeFrom(stack.length - 1);
      if (inside) { quiet = true; s.a.focus({ preventScroll: true }); quiet = false }
    }
  });
  document.addEventListener('focusin', e => {
    if (quiet) return;
    const t = e.target;
    if (t.matches && t.matches('a[data-term]')) { if (!entryOf(t)) open(t, levelOf(t) + 1, false); return }
    if (stack.length && levelOf(t) < 0) closeFrom(0);
  });
  addEventListener('resize', () => closeFrom(0));
  addEventListener('beforeprint', () => closeFrom(0));
  Book.closeTerms = () => closeFrom(0);
}

// ---------------------------------------------------------------- Go detours
// A page writes each Go detour as <details class="detour" id="detour-…">,
// which still opens in place without JavaScript. setupDetours takes every
// detour out of the main text: it leaves a card in the step and moves the
// detour into a page of its own. Following any link to #detour-… opens that
// page in a tab under the header and hides the guide, so a refresher never
// splits a step. The "Guide" tab, or "Back to the guide", returns to the line
// the reader left. Each tab keeps its own scroll position, the open tabs
// survive a reload, and every switch adds a history entry, so the browser's
// Back button undoes it. In print the guide comes first, whole, and every
// detour follows once, in an appendix.
const views = { active: null, pages: [], onchange: () => { } };
function setupDetours() {
  const boxes = all('details.detour[id]'), article = $('main article');
  if (!boxes.length || !article) return;
  if (!article.id) article.id = 'guide-view';
  const shelf = document.createElement('div'); shelf.id = 'detour-pages';
  shelf.innerHTML = '<h2 class="appendix">Appendix · Go detours</h2>' +
    '<p class="appendix">The refreshers on Go that the steps point to, in the order they first appear. On screen each one opens in a tab of its own.</p>';
  article.after(shelf);
  for (const d of boxes) {
    const id = d.id, b = $('summary b', d), k = $('summary span', d);
    const title = b ? b.textContent.trim() : id, kw = k ? k.textContent.trim() : '';
    const sec = d.closest('section[id]'), s = sec && steps().find(x => x.id === sec.id);
    const from = s ? 'step ' + s.n + ' · ' + s.title : (sec && sec.dataset.title) || 'Start here';
    const card = document.createElement('a');
    card.className = 'detour-card'; card.href = '#' + id; card.id = 'at-' + id;
    card.innerHTML = '<small>Go detour</small><b>' + esc(title) + '</b><span class="kw">' + esc(kw) + '</span>' +
      '<span class="go">Open in a tab →</span><span class="at">In the appendix, Go detours</span>';
    const page = document.createElement('article');
    page.className = 'detour-page'; page.setAttribute('role', 'tabpanel'); page.setAttribute('aria-labelledby', 'tab-' + id);
    page.innerHTML = '<p class="detour-from"><small>Go detour</small> used in <a href="#at-' + esc(id) + '">' + esc(from) + '</a></p>' +
      '<h1 tabindex="-1">' + esc(title) + '</h1>' + (kw ? '<p class="detour-kw">' + esc(kw) + '</p>' : '');
    page.append($('.detour-body', d) || document.createElement('div'));
    page.insertAdjacentHTML('beforeend', '<p class="detour-end"><button data-back>← Back to the guide</button><button data-close>Close this detour</button></p>');
    d.replaceWith(card); page.id = id; shelf.append(page);
    views.pages.push({ id, title, from, step: s, section: sec, page, card });
  }

  const html = document.documentElement, header = $('main header'), key = stepKey('detour-tabs');
  const strip = document.createElement('div');
  strip.id = 'tabs'; strip.setAttribute('role', 'tablist'); strip.setAttribute('aria-label', 'Open pages');
  if (header) header.insertBefore(strip, $('#progress', header)); else article.before(strip);
  const find = id => views.pages.find(p => p.id === id);
  const target = hash => (hash && hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))) || null;
  const pageOf = el => (el && el.closest ? el.closest('.detour-page') : null);
  const guideURL = () => guideHash || location.pathname + location.search;
  const open = (store.get(key) || '').split(' ').filter(find);
  const scrolls = {};                     // scroll position per tab; '' is the guide
  let guideHash = '';                     // the guide's address, to return to

  const tab = id => {
    const p = id && find(id), on = (id || null) === views.active;
    return '<span class="tab' + (on ? ' on' : '') + (p ? ' go' : '') + '"><button role="tab" id="tab-' + esc(id || 'guide') + '" data-tab="' + esc(id || '') +
      '" aria-selected="' + on + '" aria-controls="' + esc(id || article.id) + '" tabindex="' + (on ? 0 : -1) + '" title="' + esc(p ? 'Go detour · ' + p.title : 'The guide') + '">' +
      (p ? '<small>Go</small>' + esc(p.title) : 'Guide') + '</button>' +
      (p ? '<button class="tab-x" data-close-tab="' + esc(id) + '" tabindex="-1" aria-label="Close ' + esc(p.title) + '">×</button>' : '') + '</span>';
  };
  // paint redraws the tabs. When the strip appears or goes, the sticky header
  // changes height and moves everything under it, so every saved position
  // moves by the same amount.
  function paint() {
    const focused = strip.contains(document.activeElement), before = header ? header.offsetHeight : 0;
    strip.hidden = !open.length;
    strip.innerHTML = tab(null) + open.map(tab).join('');
    html.classList.toggle('tabbed', open.length > 0);
    html.classList.toggle('in-detour', !!views.active);
    for (const p of views.pages) p.page.classList.toggle('on', p.id === views.active);
    const moved = (header ? header.offsetHeight : 0) - before;
    if (moved) for (const k in scrolls) if (scrolls[k] > 0) scrolls[k] += moved;
    if (focused) { const t = $('[aria-selected="true"]', strip); if (t) t.focus({ preventScroll: true }) }
    const on = $('.tab.on', strip); if (on) strip.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth - strip.clientWidth);
    views.onchange();
  }
  // show switches to a tab: a detour's id, or null for the guide. A switch the
  // reader makes is pushed onto the history before the view changes, so the
  // entry being left keeps the scroll position the browser restores on Back.
  function show(id, o = {}) {
    id = id || null;
    if (id && !find(id)) return;
    if (o.push) { const url = id ? '#' + id : guideURL(); if (new URL(url, location.href).href !== location.href) history.pushState(null, '', url) }
    if (id && !open.includes(id)) { open.push(id); store.set(key, open.join(' ')) }
    if (id === views.active) { paint(); return }
    scrolls[views.active || ''] = scrollY;
    views.active = id;
    if (Book.closeTerms) Book.closeTerms();
    paint();
    if (!o.keepScroll) scrollTo(0, scrolls[id || ''] || 0);
  }
  // close removes a tab. Closing the tab being read ends the detour: back to the guide.
  function close(id) {
    const i = open.indexOf(id); if (i < 0) return;
    open.splice(i, 1); store.set(key, open.join(' ')); delete scrolls[id];
    if (views.active === id) { history.replaceState(null, '', guideURL()); show(null) } else paint();
  }
  // land puts focus back in the guide after leaving a detour: on its card if
  // the card is in view, otherwise on the Guide tab.
  function land(p) {
    const r = p && p.card.getBoundingClientRect();
    if (r && r.bottom > 0 && r.top < innerHeight) p.card.focus({ preventScroll: true });
    else { const t = $('#tab-guide', strip); if (t && !strip.hidden) t.focus({ preventScroll: true }) }
  }
  // Back and Forward, and a hash typed into the address bar.
  addEventListener('popstate', () => {
    const el = target(location.hash), page = pageOf(el);
    if (page) { show(page.id); return }
    guideHash = location.hash;
    if (el && views.active) { show(null, { keepScroll: true }); el.scrollIntoView() } else show(null);
  });
  // Every link to #detour-… opens its tab; a link from a detour into the guide
  // switches back first, so the browser can then scroll to its target.
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const t = e.target.closest('[data-tab],[data-close-tab],[data-back],[data-close],a[href^="#"]');
    if (!t || t.matches('a[data-term]')) return;
    const leaving = find(views.active);
    if (t.matches('[data-close-tab]')) { close(t.dataset.closeTab); if (leaving && !views.active) land(leaving); return }
    if (t.matches('[data-tab]')) { show(t.dataset.tab, { push: true }); return }
    if (t.matches('[data-back]')) { show(null, { push: true }); land(leaving); return }
    if (t.matches('[data-close]')) { close(views.active); land(leaving); return }
    const el = target(t.hash), page = pageOf(el);
    if (page) {
      e.preventDefault(); show(page.id, { push: true });
      if (el !== page) el.scrollIntoView();
      $('h1', page).focus({ preventScroll: true });
    } else if (el && views.active && article.contains(el)) show(null, { keepScroll: true });
  });
  strip.addEventListener('keydown', e => {
    const tabs = all('[role="tab"]', strip), i = tabs.indexOf(document.activeElement); if (i < 0) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && i > 0) { e.preventDefault(); close(tabs[i].dataset.tab); const t = $('[aria-selected="true"]', strip); if (t) t.focus(); return }
    let j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (j == null) return;
    e.preventDefault(); j = (j + tabs.length) % tabs.length;
    show(tabs[j].dataset.tab, { push: true });
  });
  // Arriving with #detour-… in the address, from a bookmark or another page, opens that tab.
  const first = pageOf(target(location.hash));
  if (first) { show(first.id); scrollTo(0, 0) } else { guideHash = location.hash; paint() }
}

// detourList fills [data-detour-list] with a link to every Go detour on the
// page, with the step it sits in, so a reader can refresh Go before starting.
function detourList() {
  const box = $('[data-detour-list]'); if (!box) return;
  box.innerHTML = views.pages.map(p => '<li><a href="#' + esc(p.id) + '">' + esc(p.title) + '</a>' +
    (p.step ? ' <span>· step ' + esc(p.step.n) + '</span>' : '') + '</li>').join('');
}

// stepTicks ends each step with a box the reader ticks once the step works in
// their own repository. The sidebar shows a tick for every finished step.
function stepTicks() {
  for (const s of steps()) {
    const box = document.createElement('label'); box.className = 'done';
    box.innerHTML = '<input type="checkbox"> Step ' + esc(s.n) + ' works in my repository';
    const input = $('input', box), link = $('nav [data-step-link="' + s.id + '"]');
    const paint = () => { if (link) { link.classList.toggle('done', input.checked); $('.tick', link).hidden = !input.checked } };
    input.checked = store.get(stepKey(s.id)) === '1';
    input.onchange = () => { store.set(stepKey(s.id), input.checked ? '1' : '0'); paint() };
    paint(); s.el.append(box);
  }
}

function navigation(P) {
  const rail = $('aside'), search = $('#search'), hits = $('#hits');
  const marks = all('article section[id]');
  const links = all('nav a[data-step-link]');
  // track names where the reader is: the step under the header, or, in a Go
  // detour's tab, the detour, with the step that uses it lit in the sidebar.
  function track() {
    const detour = views.active && views.pages.find(p => p.id === views.active);
    const current = detour ? detour.section : marks.filter(x => x.getBoundingClientRect().top < 120).pop();
    const id = current ? current.id : '';
    links.forEach(a => a.classList.toggle('on', a.dataset.stepLink === id));
    const label = $('#locationLabel'), s = current && current.dataset.step ? steps().find(x => x.id === id) : null;
    if (label) label.textContent = detour ? ' / Go detour · ' + detour.title : s ? ' / ' + s.n + ' · ' + s.title : '';
    const prog = $('#progress'), H = document.documentElement.scrollHeight - innerHeight;
    if (prog) prog.style.width = (H > 0 ? 100 * scrollY / H : 0) + '%';
  }
  addEventListener('scroll', track, { passive: true }); addEventListener('load', track); track();
  views.onchange = track;
  const theme = $('#theme');
  const paint = () => { if (theme) theme.textContent = document.documentElement.classList.contains('dark') ? 'Light' : 'Dark' };
  if (theme) theme.onclick = () => { const dark = document.documentElement.classList.toggle('dark'); store.set('dendrite-theme', dark ? 'dark' : 'light'); paint() };
  paint();
  const printer = $('#printer'); if (printer) printer.onclick = () => print();
  const menu = $('#menu'); if (menu && rail) menu.onclick = () => rail.classList.toggle('open');
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.hash) { const node = document.getElementById(a.hash.slice(1)); const group = node && node.closest('details'); if (group) group.open = true }
    if (rail && !e.target.closest('#menu') && (!rail.contains(e.target) || e.target.closest('a'))) rail.classList.remove('open');
    if (hits && e.target !== search) hits.hidden = true;
  });
  // Arriving with the address of something inside a collapsed box opens the box.
  const opened = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (opened && opened.closest('details')) { opened.closest('details').open = true; opened.scrollIntoView() }
  let printState = [];
  addEventListener('beforeprint', () => { activeStop(); printState = all('article details:not([open])'); printState.forEach(x => x.open = true) });
  addEventListener('afterprint', () => printState.forEach(x => x.open = false));
  // Search: every heading, paragraph, list item and cell of this page, then of
  // every Go detour; a hit in a detour opens its tab.
  const index = [];
  for (const sec of all('article section[id]')) {
    const s = sec.dataset.step ? steps().find(x => x.id === sec.id) : null;
    const where = s ? s.n + ' · ' + s.title : (sec.dataset.title || 'Start here');
    let anchor = sec.id;
    for (const el of all('h2[id],h3[id],p,li,td,summary,figcaption', sec)) {
      if (el.closest('.source,.run,.lab,label.done')) continue;
      if (el.matches('h2[id],h3[id]')) anchor = el.id;
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      if (text) index.push({ href: '#' + anchor, where, text });
    }
  }
  for (const p of views.pages) {
    const where = (p.step ? p.step.n + ' · ' + p.step.title : 'Start here') + ' · Go detour';
    for (const el of all('h1,.detour-kw,p,li,td,figcaption', p.page)) {
      if (el.closest('.source,.run,.detour-from,.detour-end')) continue;
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      if (text) index.push({ href: '#' + p.id, where, text });
    }
  }
  function findMatches() {
    const q = search.value.trim().toLowerCase(); hits.replaceChildren(); hits.hidden = !q; if (!q) return;
    for (const item of index) {
      const pos = item.text.toLowerCase().indexOf(q); if (pos < 0) continue;
      const a = document.createElement('a'), name = document.createElement('small');
      name.textContent = item.where; a.href = item.href || '#';
      a.append(name, document.createTextNode((pos > 42 ? '…' : '') + item.text.slice(Math.max(0, pos - 42), pos + 96)));
      hits.append(a);
      if (hits.children.length >= 40) break;
    }
    if (!hits.children.length) { const p = document.createElement('p'); p.textContent = 'No matches'; hits.append(p) }
  }
  if (search) { search.oninput = findMatches; search.onfocus = findMatches }
  document.addEventListener('keydown', e => {
    if (!search) return;
    if (e.key === '/' && e.target !== search && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); search.focus() }
    if (e.key === 'Escape') { hits.hidden = true; if (rail) rail.classList.remove('open'); search.blur() }
    if (e.key === 'Enter' && e.target === search && hits.querySelector('a')) { hits.querySelector('a').click(); search.blur() }
  });
  for (const b of all('.copy')) b.onclick = async () => {
    const code = $('code', b.closest('.source'));
    try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied' }
    catch { const r = document.createRange(); r.selectNodeContents(code); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = document.execCommand('copy') ? 'Copied' : 'Selected' }
    setTimeout(() => b.textContent = 'Copy', 1800);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) activeStop() });
}

function start() {
  if (store.get('dendrite-theme') === 'dark') document.documentElement.classList.add('dark');
  const P = pagePaths();
  if (P.page !== 'guide') document.body.classList.add('library');
  buildChrome(P);
  renderListings();
  renderRuns();
  renderDraws();
  all('[data-figure]').forEach(attachFigure);
  stepTicks();
  setupDetours();         // after the listings and runs inside detours are rendered
  detourList();
  setupTooltips();
  setupTerms(P);          // before navigation, so search indexes "Words used in this guide"
  navigation(P);
}
Book.start = start;
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('DOMContentLoaded', start);
})();
