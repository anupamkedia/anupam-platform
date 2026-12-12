#!/usr/bin/env node
/**
 * Post-install verification: pull the two data structures out of the patched
 * TSX files and evaluate them as real JavaScript. This is what catches a
 * quote-escaping mistake that a text diff would not.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || process.cwd();
const listingPath = path.join(root, 'src/app/blog/page.tsx');
const bodiesPath = path.join(root, 'src/app/blog/[slug]/page.tsx');

function extract(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker);
  if (i < 0) throw new Error('marker not found: ' + startMarker);
  const from = i + startMarker.length - (startMarker.endsWith('[') || startMarker.endsWith('{') ? 1 : 0);
  const j = src.indexOf(endMarker, from);
  if (j < 0) throw new Error('end marker not found: ' + endMarker);
  return src.slice(from, j + endMarker.length);
}

let fail = 0;
const ok = (s) => console.log('  ✓ ' + s);
const bad = (s) => { fail++; console.log('  ✗ ' + s); };

// ---- evaluate the blog index array
const listingSrc = fs.readFileSync(listingPath, 'utf8');
let listing;
try {
  listing = eval(extract(listingSrc, 'const posts = [', '\n]'));
  ok('blog index parses as valid JavaScript (' + listing.length + ' posts)');
} catch (e) {
  bad('blog index FAILED to parse: ' + e.message);
  process.exit(1);
}

// ---- evaluate the article bodies object
const bodiesSrc = fs.readFileSync(bodiesPath, 'utf8');
let bodies;
try {
  bodies = eval('(' + extract(bodiesSrc, 'const posts: Record<string, any> = {', '\n}') + ')');
  ok('article bodies parse as valid JavaScript (' + Object.keys(bodies).length + ' articles)');
} catch (e) {
  bad('article bodies FAILED to parse: ' + e.message);
  process.exit(1);
}

// ---- field completeness
const required = ['slug', 'title', 'excerpt', 'date', 'readTime', 'category', 'image'];
listing.forEach((p, i) => {
  required.forEach((k) => { if (!p[k]) bad('index entry ' + i + ' missing ' + k); });
});
ok('every index entry has all ' + required.length + ' display fields');

Object.entries(bodies).forEach(([slug, p]) => {
  ['title', 'date', 'readTime', 'category', 'image', 'content'].forEach((k) => {
    if (!p[k]) bad(slug + ' body missing ' + k);
  });
  if (!Array.isArray(p.content)) bad(slug + ' content is not an array');
});
ok('every article body has its fields and a content array');

// ---- cross-reference
const listed = listing.map((p) => p.slug);
const dead = listed.filter((s) => !bodies[s]);
dead.length ? dead.forEach((s) => bad('dead link: ' + s)) : ok('no dead links');

const dupes = listed.filter((s, i, a) => a.indexOf(s) !== i);
dupes.length ? dupes.forEach((s) => bad('duplicate on index: ' + s)) : ok('no duplicate slugs');

// ---- title duplication check (catches near-duplicate content)
const titles = listing.map((p) => p.title.toLowerCase().replace(/[^a-z0-9 ]/g, ''));
const tdupe = titles.filter((t, i, a) => a.indexOf(t) !== i);
tdupe.length ? tdupe.forEach((t) => bad('duplicate title: ' + t)) : ok('no duplicate titles');

// ---- renderer behaviour checks
// The renderer turns a paragraph that starts AND ends with ** into an <h3>,
// and a paragraph starting with '## ' into an <h2>. Anything else is a <p>.
let h2 = 0, h3 = 0, para = 0, anchors = 0, warnings = 0;
Object.entries(bodies).forEach(([slug, p]) => {
  p.content.forEach((c, i) => {
    if (c.startsWith('## ')) { h2++; return; }
    if (c.startsWith('**') && c.endsWith('**')) { h3++; return; }
    para++;
    // an unbalanced bold marker renders a stray asterisk on the page
    const stars = (c.match(/\*\*/g) || []).length;
    if (stars % 2 !== 0) { bad(slug + ' block ' + i + ': unbalanced ** markers'); }
    // anchors must be closed
    const opens = (c.match(/<a /g) || []).length;
    const closes = (c.match(/<\/a>/g) || []).length;
    anchors += opens;
    if (opens !== closes) bad(slug + ' block ' + i + ': unbalanced <a> tag');
    if (/\$\{/.test(c)) bad(slug + ' block ' + i + ': contains ${ which may interpolate');
    if (c.length < 25 && !c.startsWith('1.')) { warnings++; }
  });
});
ok('render shape: ' + h2 + ' headings, ' + h3 + ' sub-headings, ' + para + ' paragraphs, ' + anchors + ' internal links');
if (warnings) console.log('  ! ' + warnings + ' very short block(s) — check they read as intended');

// ---- internal link targets
const validRoutes = ['/contact', '/painting-cost', '/technical-library', '/specification-generator',
  '/products', '/solutions', '/blog', '/approvals', '/home-painting', '/clients', '/dealers'];
Object.entries(bodies).forEach(([slug, p]) => {
  p.content.forEach((c) => {
    const re = /href="([^"]+)"/g;
    let m;
    while ((m = re.exec(c))) {
      if (!validRoutes.includes(m[1])) bad(slug + ': link to unknown route ' + m[1]);
    }
  });
});
ok('all internal links point at known routes');

// ---- word counts per post
console.log('\n  Word counts:');
Object.entries(bodies).forEach(([slug, p]) => {
  const w = p.content.join(' ').replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;
  const flag = w < 700 ? '  (thin)' : '';
  console.log('    ' + String(w).padStart(5) + '  ' + slug + flag);
});

console.log('');
if (fail) { console.log('  ' + fail + ' PROBLEM(S) FOUND\n'); process.exit(1); }
console.log('  All checks passed.\n');
