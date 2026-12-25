// Offline integrity and citation audit. Run with Node.js 24 from any directory.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const read = name => readFileSync(join(root, name), 'utf8').replace(/^\uFEFF/, '');
const people = JSON.parse(read('people.json'));
const counts=JSON.parse(read('references/counts.json'));
const extra=JSON.parse(read('descendants.json'));
const manifest = JSON.parse(read('references/manifest.json'));
const archive=new Map(Object.values(manifest).map(r=>[r.key,r]));
for(const r of extra){
  assert.ok(!people[r.id],'Duplicate profile '+r.id);
  people[r.id]={src:r.refs.map(key=>{
    const item=archive.get(key);
    assert.ok(item,'Missing source '+key);
    return [item.title,item.path,key];
  })};
}
assert.equal(Object.keys(people).length,counts.profiles);
const supplement = JSON.parse(read('references/supplement.json'));
const linkedPages = new Set();
const byKey = new Map(), files = new Map();
const site = 'https://andeplane.github.io/familytree/';
const directPageUrn = /nb\.no\/items\/urn(?::|%3a)/i;
function checkPageLinks(text, name) {
  assert.ok(!directPageUrn.test(text), `Broken National Library page URL in ${name}`);
}
const kinds = {}, formats = {};
const entries = Object.entries(manifest);
assert.equal(entries.length, counts.sources, 'Unexpected reference count. Check for additions or omissions.');

for (const [url, ref] of entries) {
  const upstream = new URL(url);
  assert.ok(['https:', 'http:'].includes(upstream.protocol), url);
  if (ref.collection === 'National Library of Norway' || upstream.hostname === 'www.nb.no') {
    // National Library page URNs are identifiers, not valid reader links.
    assert.match(url, /^https:\/\/www\.nb\.no\/items\/[0-9a-f]{32}(?:\?page=\d+)?$/,
      `Invalid National Library reader URL for ${ref.key}`);
  }
  assert.ok(/^ref-\d+$/.test(ref.key) && !byKey.has(ref.key), `Missing or duplicate reference key for ${url}`);
  byKey.set(ref.key, ref);
  assert.match(ref.path, /^(?:references\/(?:nb|da|other)|records\/images)\/[\w.-]+\.(?:html|jpg|pdf|txt)$/,
    `Invalid capture path in ${ref.key}`);
  assert.ok(ref.kind && Array.isArray(ref.people), ref.key);
  for (const id of ref.people) {
    assert.ok(Number.isInteger(id) && people[id]?.src.some(([, path, key]) => key === ref.key && path === ref.path),
      `Incorrect profile link for ${id} in ${ref.key}`);
  }
  // Aliases may point to one capture. Read it once but verify every manifest entry.
  const filename = realpathSync(join(root, ref.path));
  assert.ok(filename.startsWith(root + sep), `Path outside repository in ${ref.key}`);
  if (!files.has(filename)) {
    const content = readFileSync(filename);
    assert.ok(content.length, `Empty capture at ${ref.path}`);
    if (/\.(?:html|txt)$/.test(filename)) {
      const text = content.toString('utf8');
      checkPageLinks(text, ref.path);
      for (const [, page] of text.matchAll(/href="\.\.\/supplement\/([^"#?]+)/g)) linkedPages.add(page);
    }
    files.set(filename, {
      bytes: content.length,
      sha256: createHash('sha256').update(content).digest('hex')
    });
    const format = extname(filename).slice(1).toUpperCase();
    formats[format] = (formats[format] ?? 0) + 1;
  }
  const actual = files.get(filename);
  assert.equal(actual.bytes, ref.bytes, `Size mismatch at ${ref.path}`);
  assert.equal(actual.sha256, ref.sha256, `SHA-256 mismatch at ${ref.path}`);
  kinds[ref.kind] = (kinds[ref.kind] ?? 0) + 1;
}

const profileKeys = new Set();
for (const [id, person] of Object.entries(people)) {
  for (const src of person.src) {
    assert.ok(Array.isArray(src) && src.length === 3, `Invalid citation tuple for ${id}`);
    const [title, path, key] = src;
    const ref = byKey.get(key);
    assert.ok(typeof title === 'string' && title.trim(), `Missing title for ${id} — ${key}`);
    assert.ok(ref?.people.includes(Number(id)), `Unindexed source for ${id} — ${key}`);
    assert.equal(path, ref.path, `Wrong capture for ${id} — ${key}`);
    profileKeys.add(key);
  }
}

function exportURL(ref, lang) {
  if (ref.kind === 'metadata') return site + 'references/?lang=' + lang + '#' + ref.key;
  return site + ref.path + (lang === 'en' && ref.path.endsWith('.html') ? '#en' : '');
}

// Preserve commas inside quoted CSV fields and URLs, query strings and page fragments.
function csvFields(text) {
  return Array.from(text.matchAll(/(?:^|[,\r\n])(?:"((?:[^"]|"")*)"|([^,"\r\n]*))/g),
    match => match[1] === undefined ? match[2] : match[1].replaceAll('""', '"')).join('\n');
}
for (const name of ['family.csv', 'family.nb.csv', 'family.ged', 'family.nb.ged', 'records/guide.txt', 'records/guide.nb.txt']) {
  const lang = name.includes('.nb.') ? 'nb' : 'en';
  const source = name === 'records/guide.txt' ? 'Record guide' : name;
  const expected = new Set(entries.filter(([, ref]) => ref.sources.includes(source))
    .map(([, ref]) => exportURL(ref, lang)));
  let text = read(name);
  if (name.endsWith('.csv')) text = csvFields(text);
  if (name.endsWith('.ged')) text = text.replace(/\r?\n\d+ CONC /g, '');
  checkPageLinks(text, name);
  const urls = new Set(text.match(/https?:\/\/[^\s"<>|]+/g) ?? []);
  assert.ok(urls.size, `No citations found in ${name}`);
  for (const url of urls) {
    assert.ok(url.startsWith(site), `External link in ${name} — ${url}`);
    assert.ok(expected.has(url), `Unexpected archive URL in ${name} — ${url}`);
  }
  for (const url of expected) assert.ok(urls.has(url), `Missing citation in ${name} — ${url}`);
  console.log(name, urls.size, 'distinct URLs');
}
for (const name of ['references/manifest.json', 'references/entries.js', 'people.json', 'people.nb.json',
  'records/index.html', 'SOURCES.md', 'SOURCES.nb.md']) checkPageLinks(read(name), name);
console.log('Profiles', Object.keys(people).length, 'with', profileKeys.size, 'distinct sources');
console.log('Verified URLs by capture type', entries.length, kinds);
console.log('Verified unique files by format', files.size, formats);

// The supplementary index maps upstream URLs to local pages, without per-file hashes.
// Cross-check the actual links from primary records and any scans embedded in the pages.
const dir = 'references/supplement';
const pages = new Set(), scans = new Set();
for (const [url, path] of Object.entries(supplement)) {
  const upstream = new URL(url);
  assert.match(upstream.origin, /^https:\/\/(www|goto|media)\.digitalarkivet\.no$/);
  const id = upstream.pathname.split('/').at(-1);
  assert.match(id, /^[a-z]*\d+$/);
  assert.equal(path, `${dir}/${id}.html`, `Wrong supplementary path for ${url}`);
  assert.ok(!pages.has(id + '.html'), `Duplicate supplementary page ${path}`);
  pages.add(id + '.html');
  const filename = realpathSync(join(root, path));
  assert.ok(filename.startsWith(root + sep), `Path outside repository in ${path}`);
  const html = readFileSync(filename, 'utf8');
  assert.ok(html.includes(`href="${url}"`) && html.includes('</main>') && html.trimEnd().endsWith('</html>'),
    `Missing source or incomplete supplementary record at ${path}`);
  checkPageLinks(html, path);
  const image = html.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
  if (!image) {
    assert.ok(upstream.hostname === 'www.digitalarkivet.no' || html.includes('sperret bildet'),
      `Missing scan at ${path}`);
    continue;
  }
  const scan = realpathSync(join(root, dir, image));
  if (files.has(scan)) continue; // Already checked against the primary manifest's size and SHA-256.
  assert.equal(image, id + '.jpg', `Unexpected supplementary image in ${path}`);
  assert.ok(scan.startsWith(root + sep), `Path outside repository in ${path}`);
  const bytes = readFileSync(scan);
  assert.ok(bytes.length > 4 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9,
    `Empty or truncated JPEG at ${image}`);
  scans.add(image);
}
assert.equal(pages.size, 2287, 'Unexpected supplementary record count');
assert.deepEqual(linkedPages, pages, 'Primary records and supplementary index disagree');
assert.deepEqual(new Set(readdirSync(join(root, dir))), new Set([...pages, ...scans]),
  'Unexpected files in supplementary archive');
console.log('Verified supplementary records', pages.size, 'with', scans.size, 'additional JPEGs');
