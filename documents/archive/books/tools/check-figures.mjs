// check-figures runs every plate, lab and drawing of every lesson in Node,
// without a browser, and fails if one throws or produces broken output.
//
//   node books/tools/check-figures.mjs                              # all books
//   node books/tools/check-figures.mjs one-goroutine                # one book
//   node books/tools/check-figures.mjs request-reply/01-when-does-it-arrive   # one lesson
//
// For each figure it tries every combination of its fields (up to 400), builds
// the frames, and checks that each frame has a note and well-formed SVG with no
// NaN or undefined in it. Snippets must point at real declarations.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const books = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = process.argv.slice(2).map(a => a.replace(/^\/+|\/+$/g, '').replace(/^books\//, ''));
const wanted = (b, unit) => !targets.length || targets.includes(b) || targets.includes(b + '/' + unit);
let failures = 0, checked = 0;
const fail = (where, msg) => { failures++; console.log('✗ ' + where + ': ' + msg) };

// A tiny well-formedness check for the SVG strings the figures produce.
function wellFormed(svg) {
  const stack = [], re = /<(\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(svg))) {
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) { const top = stack.pop(); if (top !== name) return 'closing </' + name + '> but <' + top + '> is open' }
    else stack.push(name);
  }
  return stack.length ? 'unclosed <' + stack.pop() + '>' : '';
}
function badValues(s) {
  if (/NaN|undefined|Infinity/.test(s)) return (s.match(/.{0,40}(NaN|undefined|Infinity).{0,20}/) || [''])[0];
  return '';
}
function* combos(fields, limit = 400) {
  const lists = fields.map(f => f[1]), idx = lists.map(() => 0);
  let n = 0;
  while (n++ < limit) {
    yield idx.map((k, i) => lists[i][k]);
    let i = lists.length - 1;
    while (i >= 0) { idx[i]++; if (idx[i] < lists[i].length) break; idx[i] = 0; i-- }
    if (i < 0) return;
  }
}

function sandbox() {
  const noop = () => {};
  const el = { classList: { add: noop, toggle: noop, contains: () => false }, dataset: {} };
  const ctx = {
    console, Math, JSON, Object, Array, String, Number, Boolean, Map, Set, RegExp, Error, Date, Symbol, Intl,
    setTimeout, clearTimeout, parseFloat, parseInt, isFinite, isNaN,
    document: { addEventListener: noop, documentElement: el, body: el },
    localStorage: { getItem: () => null, setItem: noop },
    matchMedia: () => ({ matches: false, addEventListener: noop })
  };
  ctx.window = ctx;
  return vm.createContext(ctx);
}

const assets = path.join(books, 'assets', 'book.js');
for (const b of fs.readdirSync(books)) {
  const bookDir = path.join(books, b);
  if (!fs.statSync(bookDir).isDirectory() || (targets.length && !targets.some(t => t.split('/')[0] === b))) continue;
  // A book is a folder whose index.html is a cover, as bookgen decides. This skips assets/, tools/ and book 1, simulation-engine/, which is not a cover.
  const cover = path.join(bookDir, 'index.html');
  if (!fs.existsSync(cover) || !fs.readFileSync(cover, 'utf8').includes('data-page="cover"')) continue;
  // The cover's drawings, then each lesson's figures.
  const units = [[b + '/cover', path.join(bookDir, 'cover.js'), null]].concat(
    fs.readdirSync(bookDir).filter(x => /^\d\d-/.test(x)).sort().map(l => [b + '/' + l, path.join(bookDir, l, 'figures.js'), path.join(bookDir, l, 'generated.js')]))
    .filter(([where]) => wanted(b, where.split('/')[1]));
  for (const [where, figs, gen] of units) {
    if (!fs.existsSync(figs)) continue;
    const ctx = sandbox();
    try {
      for (const f of [assets, path.join(bookDir, 'manifest.js'), gen, figs])
        if (f && fs.existsSync(f)) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
    } catch (err) { fail(where, 'loading failed: ' + err.message); continue }
    const B = ctx.Book;
    for (const [key, def] of Object.entries(B.figures)) {
      const name = where + ' figure ' + key;
      if (!def.title || typeof def.build !== 'function') { fail(name, 'needs a title and a build function'); continue }
      for (const values of combos(def.fields || [])) {
        let frames;
        try { frames = def.build(values) } catch (err) { fail(name, 'build(' + JSON.stringify(values) + ') threw ' + err.stack.split('\n').slice(0, 3).join(' | ')); break }
        if (!Array.isArray(frames) || !frames.length) { fail(name, 'build(' + JSON.stringify(values) + ') returned no frames'); break }
        let bad = '';
        frames.forEach((f, i) => {
          if (bad) return;
          const at = ' (' + JSON.stringify(values) + ', frame ' + (i + 1) + ')';
          if (typeof f.note !== 'string' || !f.note.trim()) bad = 'missing note' + at;
          else if (typeof f.body !== 'string' || !f.body.startsWith('<svg')) bad = 'body is not an SVG string' + at;
          else if (wellFormed(f.body)) bad = wellFormed(f.body) + at;
          else if (badValues(f.body + f.note + JSON.stringify(f.state || {}) + (f.label || '') + (f.extra || ''))) bad = 'contains ' + badValues(f.body + f.note + JSON.stringify(f.state || {}) + (f.label || '') + (f.extra || '')) + at;
          else if (f.snippet) { try { B.snippetLines(f.snippet) } catch (err) { bad = 'snippet: ' + err.message + at } }
          else if (f.table && wellFormed(f.table)) bad = 'table: ' + wellFormed(f.table) + at;
        });
        if (bad) { fail(name, bad); break }
        checked++;
      }
    }
    for (const [key, fn] of Object.entries(B.draws)) {
      const name = where + ' drawing ' + key;
      try {
        let out = fn({ dataset: {} });
        if (typeof out === 'string') out = { svg: out };
        if (!out.svg || !out.svg.startsWith('<svg')) fail(name, 'did not return SVG');
        else if (wellFormed(out.svg)) fail(name, wellFormed(out.svg));
        else if (badValues(out.svg)) fail(name, 'contains ' + badValues(out.svg));
        else if (out.table && wellFormed(out.table)) fail(name, 'table: ' + wellFormed(out.table));
        checked++;
      } catch (err) { fail(name, 'threw ' + err.message) }
    }
  }
}
console.log((failures ? '✗ ' + failures + ' problem(s)' : '✓ figures ok') + ' · ' + checked + ' builds checked');
process.exit(failures ? 1 : 0);
