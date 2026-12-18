// check-figures runs every plate, lab and drawing of every guide in Node,
// without a browser, and fails if one throws or produces broken output.
//
//   node guides/tools/check-figures.mjs                    # every guide
//   node guides/tools/check-figures.mjs m1-native-path     # one guide
//
// For each figure it tries every combination of its fields (up to 400), builds
// the frames, and checks that each frame has a note and well-formed SVG or HTML with no
// NaN or undefined in it. Snippets must point at real declarations.
// It also checks every concept in ../glossary.js: a title, a why and a body of
// well-formed HTML, nested terms that exist, and spec and step links that resolve.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { checkNativeFigures } from './check-native-figures.mjs';

const guides = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = process.argv.slice(2).map(a => a.replace(/^\/+|\/+$/g, '').replace(/^guides\//, ''));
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
function checkDrawing(body, items) {
  if (typeof body !== 'string' || !/^<(?:svg\b|div class="scene">)/.test(body)) return 'missing SVG or scene';
  const error = wellFormed(body) || badValues(body);
  if (error) return error;
  for (const [, id] of body.matchAll(/data-pick="([^"]+)"/g)) {
    const text = items?.[id]?.text;
    if (!text || wellFormed(text) || badValues(text)) return 'missing or malformed information for ' + id;
  }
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

const assets = path.join(guides, 'assets', 'guide.js'), glossary = path.join(guides, 'glossary.js');
for (const g of fs.readdirSync(guides)) {
  const dir = path.join(guides, g);
  if (!fs.statSync(dir).isDirectory() || (targets.length && !targets.includes(g))) continue;
  // A guide is a folder whose index.html says data-page="guide", as guidegen decides.
  const page = path.join(dir, 'index.html');
  if (!fs.existsSync(page) || !fs.readFileSync(page, 'utf8').includes('data-page="guide"')) continue;
  const where = g, figs = path.join(dir, 'figures.js');
  {
    if (!fs.existsSync(figs)) continue;
    const ctx = sandbox();
    try {
      for (const f of [assets, glossary, path.join(dir, 'generated.js'), figs])
        if (fs.existsSync(f)) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
    } catch (err) { fail(where, 'loading failed: ' + err.message); continue }
    const B = ctx.Book;
    if (g === 'm1-native-path') {
      try { checkNativeFigures(B) } catch (err) { fail(where, err.stack) }
    }
    for (const [key, def] of Object.entries(B.figures)) {
      const name = where + ' figure ' + key;
      if (!def.title || typeof def.build !== 'function') { fail(name, 'needs a title and a build function'); continue }
      for (const [label, values] of def.presets || []) {
        if (values.length !== def.fields.length || values.some((value, i) => !def.fields[i][1].includes(value))) fail(name, 'invalid preset ' + label);
      }
      for (const values of combos(def.fields || [])) {
        let frames;
        try { frames = def.build(values) } catch (err) { fail(name, 'build(' + JSON.stringify(values) + ') threw ' + err.stack.split('\n').slice(0, 3).join(' | ')); break }
        if (!Array.isArray(frames) || !frames.length) { fail(name, 'build(' + JSON.stringify(values) + ') returned no frames'); break }
        let bad = '';
        frames.forEach((f, i) => {
          if (bad) return;
          const at = ' (' + JSON.stringify(values) + ', frame ' + (i + 1) + ')';
          const error = checkDrawing(f.body, f.items);
          const targets = Array.from(f.body.matchAll(/data-seek="(.*?)"/g), m => Number(m[1]));
          if (targets.some(n => !Number.isInteger(n) || !frames[n])) bad = 'invalid frame target' + at;
          if (f.selected && !f.items?.[f.selected]) bad = 'missing initial selection' + at;
          if (typeof f.note !== 'string' || !f.note.trim()) bad = 'missing note' + at;
          else if (error) bad = error + at;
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
        const error = checkDrawing(out.html || out.svg, out.items);
        if (error) fail(name, error);
        else if (out.table && wellFormed(out.table)) fail(name, 'table: ' + wellFormed(out.table));
        checked++;
      } catch (err) { fail(name, 'threw ' + err.message) }
    }
  }
}
// ---------------------------------------------------------------- the glossary
if (!targets.length) {
  const ctx = sandbox();
  vm.runInContext(fs.readFileSync(assets, 'utf8'), ctx, { filename: assets });
  const B = ctx.Book, register = B.term, seen = new Set();
  B.term = (id, def) => { if (seen.has(id)) fail('glossary', 'term ' + id + ' is defined twice'); seen.add(id); register(id, def) };
  try { vm.runInContext(fs.readFileSync(glossary, 'utf8'), ctx, { filename: glossary }) } catch (err) { fail('glossary', 'loading failed: ' + err.message) }
  const specIds = new Set(Array.from(fs.readFileSync(path.join(guides, '..', 'spec', 'dendrite.html'), 'utf8').matchAll(/\sid="([^"]+)"/g), m => m[1]));
  for (const [id, d] of Object.entries(B.terms)) {
    const where = 'glossary ' + id;
    for (const k of ['title', 'why', 'body']) if (typeof d[k] !== 'string' || !d[k].trim()) fail(where, 'needs a ' + k);
    for (const k of ['why', 'body']) {
      const text = String(d[k]), w = wellFormed(text), b = badValues(text);
      if (w) fail(where, k + ': ' + w); if (b) fail(where, k + ' contains ' + b);
    }
    for (const m of String(d.why + d.body).matchAll(/data-term="([^"]+)"/g)) if (!B.terms[m[1]]) fail(where, 'refers to unknown term ' + m[1]);
    if (d.spec && (!Array.isArray(d.spec) || !specIds.has(d.spec[0]) || !d.spec[1])) fail(where, 'spec ' + JSON.stringify(d.spec) + ' is not a section of spec/dendrite.html');
    for (const k of ['step', 'go']) {
      if (!d[k]) continue;
      const [g, hash] = d[k].split('#'), page = path.join(guides, g, 'index.html');
      const want = k === 'go' ? '<details class="detour" id="' + hash + '"' : ' id="' + hash + '"';
      if (!hash || !fs.existsSync(page) || !fs.readFileSync(page, 'utf8').includes(want)) fail(where, k + ' ' + d[k] + (k === 'go' ? ' is not a Go detour in a guide' : ' is not a section of a guide'));
    }
    checked++;
  }
}
console.log((failures ? '✗ ' + failures + ' problem(s)' : '✓ figures ok') + ' · ' + checked + ' builds checked');
process.exit(failures ? 1 : 0);
