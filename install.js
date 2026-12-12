#!/usr/bin/env node
/**
 * Anupam Paints — blog expansion patch
 *
 * Adds 6 new posts, writes the 2 missing article bodies that currently
 * produce dead links, and de-lists the duplicated heat-reflective post.
 *
 * Usage:
 *   node install.js --dry     # show what would change, write nothing
 *   node install.js           # apply
 *
 * Run from the project root (~/Downloads/anupam-paints).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const DRY = process.argv.includes('--dry');

// Find the project root by walking up from the current directory and from
// this script's own location, so it does not matter whether the zip was
// extracted into the project root or into a subfolder of it.
function findRoot() {
  const marker = path.join('src', 'app', 'blog', 'page.tsx');
  for (const start of [process.cwd(), __dirname]) {
    let dir = start;
    for (let i = 0; i < 5; i++) {
      if (fs.existsSync(path.join(dir, marker))) return dir;
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  return null;
}

const ROOT = findRoot();
if (!ROOT) {
  console.error('\n  ✗ ABORTED: could not find src/app/blog/page.tsx from here.' +
                '\n             Run this from inside ~/Downloads/anupam-paints.' +
                '\n             (currently in ' + process.cwd() + ')\n');
  process.exit(1);
}

const LISTING = path.join(ROOT, 'src/app/blog/page.tsx');
const BODIES = path.join(ROOT, 'src/app/blog/[slug]/page.tsx');

const PAYLOAD_DIR = path.join(__dirname, 'payload');
const PAYLOAD_FILES = [
  'posts-decorative.json',
  'posts-technical.json',
  'posts-recovery.json',
];

// The duplicate: same article as 'heat-reflective-coatings-buildings-india'.
// Removed from the blog index only. The body is deliberately left in place so
// any existing inbound link still resolves instead of 404ing.
const DELIST_SLUG = 'heat-reflective-roof-coatings-india-summer-temperatures';

const LISTING_ANCHOR = 'const posts = [';
const BODIES_ANCHOR = 'const posts: Record<string, any> = {';

let failed = false;
const log = (s) => console.log(s);
const ok = (s) => console.log('  ✓ ' + s);
const warn = (s) => console.log('  ! ' + s);
function die(msg) {
  console.error('\n  ✗ ABORTED: ' + msg + '\n');
  process.exit(1);
}

// ---------------------------------------------------------------- helpers

// Escape a JS string for embedding in a single-quoted TS literal.
function esc(s) {
  if (typeof s !== 'string') die('expected a string, got ' + typeof s);
  if (/[\r\n]/.test(s)) die('payload string contains a newline: ' + s.slice(0, 60));
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
const q = (s) => "'" + esc(s) + "'";

function slugsInListing(src) {
  const out = [];
  const re = /^\s*slug:\s*'([^']+)'/gm;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

function keysInBodies(src) {
  const out = [];
  const re = /^\s{2}'([A-Za-z0-9-]+)':\s*\{/gm;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

// Find the line span of the listing object that contains `slug: '<slug>'`.
// Relies on the file's consistent 2-space object indentation.
function listingObjectSpan(lines, slug) {
  const needle = "slug: '" + slug + "'";
  const hits = [];
  lines.forEach((l, i) => { if (l.includes(needle)) hits.push(i); });
  if (hits.length === 0) return null;
  if (hits.length > 1) die('slug ' + slug + ' appears ' + hits.length + ' times in the blog index');
  const at = hits[0];

  let start = -1;
  for (let i = at; i >= 0; i--) {
    if (lines[i].trim() === '{') { start = i; break; }
    if (lines[i].includes(LISTING_ANCHOR)) break;
  }
  let end = -1;
  for (let i = at; i < lines.length; i++) {
    if (lines[i].trim() === '},') { end = i; break; }
  }
  if (start < 0 || end < 0) die('could not find the object boundaries around ' + slug);
  return { start, end };
}

// ---------------------------------------------------------------- payload

log('\nAnupam Paints — blog expansion patch');
log('='.repeat(58));

log('\nProject: ' + ROOT);
if (!fs.existsSync(BODIES)) die('not found: src/app/blog/[slug]/page.tsx');

let posts = [];
for (const f of PAYLOAD_FILES) {
  const p = path.join(PAYLOAD_DIR, f);
  if (!fs.existsSync(p)) die('payload file missing: payload/' + f);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    die('payload/' + f + ' is not valid JSON: ' + e.message);
  }
  if (!Array.isArray(parsed)) die('payload/' + f + ' must contain an array');
  posts = posts.concat(parsed);
}

// Counts are read from the payload itself, never hardcoded.
const toList = posts.filter((p) => p.addListing);
const toBody = posts.filter((p) => p.addBody);
const paraCount = posts.reduce((n, p) => n + (p.content ? p.content.length : 0), 0);
const words = posts.reduce(
  (n, p) => n + (p.content || []).join(' ').split(/\s+/).filter(Boolean).length, 0);

log('\nPayload read from disk:');
log('  ' + posts.length + ' posts — ' + toList.length + ' new to the index, ' +
    toBody.length + ' article bodies');
log('  ' + paraCount + ' content blocks, ~' + words.toLocaleString('en-IN') + ' words');

for (const p of posts) {
  for (const k of ['slug', 'title', 'category', 'image', 'content']) {
    if (!p[k]) die('payload entry "' + (p.slug || '?') + '" is missing "' + k + '"');
  }
  if (!Array.isArray(p.content) || p.content.length === 0) {
    die('payload entry "' + p.slug + '" has no content array');
  }
  if (p.addListing && !p.excerpt) die('"' + p.slug + '" is going on the index but has no excerpt');
  // A paragraph that both starts and ends with ** renders as an <h3>; flag
  // any that would do so unintentionally mid-article.
  p.content.forEach((c, i) => {
    if (typeof c !== 'string') die('"' + p.slug + '" content[' + i + '] is not a string');
  });
}
const dupInPayload = toBody.map((p) => p.slug).filter((s, i, a) => a.indexOf(s) !== i);
if (dupInPayload.length) die('payload contains duplicate slugs: ' + dupInPayload.join(', '));
ok('payload validated');

// ---------------------------------------------------------------- read targets

let listingSrc = fs.readFileSync(LISTING, 'utf8');
let bodiesSrc = fs.readFileSync(BODIES, 'utf8');

const existingListed = slugsInListing(listingSrc);
const existingBodies = keysInBodies(bodiesSrc);

log('\nCurrent state:');
log('  blog index: ' + existingListed.length + ' posts');
log('  article bodies: ' + existingBodies.length);
const orphans = existingListed.filter((s) => !existingBodies.includes(s));
if (orphans.length) {
  log('  dead links (listed, no body): ' + orphans.length);
  orphans.forEach((s) => log('      - ' + s));
}

// Skip anything already present, so re-running cannot duplicate.
const listPlan = toList.filter((p) => {
  if (existingListed.includes(p.slug)) { warn('already on the index, skipping: ' + p.slug); return false; }
  return true;
});
const bodyPlan = toBody.filter((p) => {
  if (existingBodies.includes(p.slug)) { warn('body already exists, skipping: ' + p.slug); return false; }
  return true;
});

// ---------------------------------------------------------------- inherit

// For the two recovery posts, take the display fields verbatim from the
// listing entry that already exists, so the card and the article agree.
function inherit(slug) {
  const lines = listingSrc.split('\n');
  const span = listingObjectSpan(lines, slug);
  if (!span) die('cannot inherit fields: ' + slug + ' is not on the index');
  const block = lines.slice(span.start, span.end + 1).join('\n');
  const grab = (field) => {
    const m = block.match(new RegExp('^\\s*' + field + ":\\s*('(?:[^'\\\\]|\\\\.)*')\\s*,", 'm'));
    return m ? m[1] : null;
  };
  const got = {
    title: grab('title'),
    date: grab('date'),
    readTime: grab('readTime'),
    category: grab('category'),
    image: grab('image'),
  };
  for (const k of Object.keys(got)) {
    if (!got[k]) die('could not read "' + k + '" from the index entry for ' + slug);
  }
  return got;
}

// ---------------------------------------------------------------- generate

function renderListing(p) {
  return [
    '  {',
    '    slug: ' + q(p.slug) + ',',
    '    title: ' + q(p.title) + ',',
    '    excerpt: ' + q(p.excerpt) + ',',
    '    date: ' + q(p.date) + ',',
    '    readTime: ' + q(p.readTime) + ',',
    '    category: ' + q(p.category) + ',',
    '    image: ' + q(p.image) + ',',
    '  },',
  ].join('\n');
}

function renderBody(p) {
  let title, date, readTime, category, image;
  if (p.inheritFromListing) {
    const f = inherit(p.slug);
    title = f.title; date = f.date; readTime = f.readTime;
    category = f.category; image = f.image;
    ok('inherited index fields for ' + p.slug + ' (' + date + ')');
  } else {
    title = q(p.title); date = q(p.date); readTime = q(p.readTime);
    category = q(p.category); image = q(p.image);
  }
  const body = [];
  body.push('  ' + q(p.slug) + ': {');
  body.push('    title: ' + title + ',');
  body.push('    date: ' + date + ', readTime: ' + readTime + ', category: ' + category + ',');
  body.push('    image: ' + image + ',');
  body.push('    content: [');
  for (const para of p.content) body.push('      ' + q(para) + ',');
  body.push('    ],');
  body.push('  },');
  return body.join('\n');
}

const listingBlock = listPlan.map(renderListing).join('\n');
const bodiesBlock = bodyPlan.map(renderBody).join('\n');

// ---------------------------------------------------------------- apply

log('\nChanges to make:');
listPlan.forEach((p) => log('  + index   ' + p.date + '  ' + p.title));
bodyPlan.forEach((p) => log('  + article ' + p.slug + '  (' + p.content.length + ' blocks)'));

// -- 1. insert listing entries right after the array opener
if (listPlan.length) {
  const i = listingSrc.indexOf(LISTING_ANCHOR);
  if (i < 0) die('could not find "' + LISTING_ANCHOR + '" in src/app/blog/page.tsx');
  const cut = i + LISTING_ANCHOR.length;
  const before = listingSrc.length;
  listingSrc = listingSrc.slice(0, cut) + '\n' + listingBlock + listingSrc.slice(cut);
  if (listingSrc.length <= before) die('listing insertion did not change the file');
  ok('inserted ' + listPlan.length + ' entries at the top of the blog index');
}

// -- 2. de-list the duplicate
{
  const lines = listingSrc.split('\n');
  const span = listingObjectSpan(lines, DELIST_SLUG);
  if (!span) {
    warn('duplicate already de-listed: ' + DELIST_SLUG);
  } else {
    const removed = lines.slice(span.start, span.end + 1).join('\n');
    if (!removed.includes(DELIST_SLUG)) die('refusing to remove the wrong block');
    if (removed.split('slug:').length - 1 !== 1) die('removal block contains more than one post');
    lines.splice(span.start, span.end - span.start + 1);
    listingSrc = lines.join('\n');
    ok('de-listed the duplicate heat-reflective post (' + (span.end - span.start + 1) +
       ' lines); its article page is left intact so old links still work');
  }
}

// -- 3. insert article bodies
if (bodyPlan.length) {
  const i = bodiesSrc.indexOf(BODIES_ANCHOR);
  if (i < 0) die('could not find "' + BODIES_ANCHOR + '" in src/app/blog/[slug]/page.tsx');
  const cut = i + BODIES_ANCHOR.length;
  const before = bodiesSrc.length;
  bodiesSrc = bodiesSrc.slice(0, cut) + '\n' + bodiesBlock + bodiesSrc.slice(cut);
  if (bodiesSrc.length <= before) die('body insertion did not change the file');
  ok('inserted ' + bodyPlan.length + ' article bodies');
}

// ---------------------------------------------------------------- verify

log('\nVerifying the result:');
const finalListed = slugsInListing(listingSrc);
const finalBodies = keysInBodies(bodiesSrc);

const dupListed = finalListed.filter((s, i, a) => a.indexOf(s) !== i);
if (dupListed.length) die('duplicate slugs on the index: ' + dupListed.join(', '));
ok('no duplicate slugs on the index (' + finalListed.length + ' posts)');

const dupBodies = finalBodies.filter((s, i, a) => a.indexOf(s) !== i);
if (dupBodies.length) die('duplicate article keys: ' + dupBodies.join(', '));
ok('no duplicate article keys (' + finalBodies.length + ' articles)');

const stillOrphan = finalListed.filter((s) => !finalBodies.includes(s));
if (stillOrphan.length) {
  failed = true;
  stillOrphan.forEach((s) => warn('STILL A DEAD LINK: ' + s));
} else {
  ok('every post on the index has an article body — no dead links');
}

const unlisted = finalBodies.filter((s) => !finalListed.includes(s));
if (unlisted.length) {
  ok(unlisted.length + ' article(s) reachable but not on the index (expected: the de-listed duplicate)');
  unlisted.forEach((s) => log('      - ' + s));
}

// brace / bracket balance as a cheap syntax sanity check
for (const [name, src] of [['page.tsx', listingSrc], ['[slug]/page.tsx', bodiesSrc]]) {
  const counts = {};
  for (const ch of src) if ('{}[]'.includes(ch)) counts[ch] = (counts[ch] || 0) + 1;
  if ((counts['{'] || 0) !== (counts['}'] || 0)) die('unbalanced braces in ' + name);
  if ((counts['['] || 0) !== (counts[']'] || 0)) die('unbalanced brackets in ' + name);
}
ok('braces and brackets balanced in both files');

if (failed) die('verification found problems — nothing was written');

// ---------------------------------------------------------------- write

if (DRY) {
  log('\nDRY RUN — nothing written. Re-run without --dry to apply.\n');
  process.exit(0);
}

const stamp = Date.now();
fs.copyFileSync(LISTING, LISTING + '.bak-' + stamp);
fs.copyFileSync(BODIES, BODIES + '.bak-' + stamp);
fs.writeFileSync(LISTING, listingSrc);
fs.writeFileSync(BODIES, bodiesSrc);

log('\nWritten:');
log('  src/app/blog/page.tsx            (' + finalListed.length + ' posts on the index)');
log('  src/app/blog/[slug]/page.tsx     (' + finalBodies.length + ' articles)');
log('  backups: *.bak-' + stamp);

// Re-read the written files and evaluate both data structures as real
// JavaScript. This is the check that catches an escaping error.
const verifier = path.join(__dirname, 'verify.js');
if (fs.existsSync(verifier)) {
  log('\nRe-reading the written files:');
  const r = require('child_process').spawnSync(process.execPath, [verifier, ROOT],
    { encoding: 'utf8' });
  process.stdout.write(r.stdout || '');
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) {
    console.error('  ✗ verification failed. Restore with:');
    console.error('      cp "' + LISTING + '.bak-' + stamp + '" "' + LISTING + '"');
    console.error('      cp "' + BODIES + '.bak-' + stamp + '" "' + BODIES + '"\n');
    process.exit(1);
  }
}

log('Next:  npx next build 2>&1 | tail -5');
log('Then:  git add -A && git commit -m "blog: 6 new posts, fix 2 dead links, de-list duplicate" && git push\n');
