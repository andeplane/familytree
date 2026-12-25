// Offline integrity and citation audit. Run with Node.js 24 from any directory.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const read = name => readFileSync(join(root, name), 'utf8').replace(/^\uFEFF/, '');
const people = JSON.parse(read('people.json'));
const manifest = JSON.parse(read('references/manifest.json'));
const keys = new Set(), files = new Map();
const kinds = {}, formats = {};
const entries = Object.entries(manifest);
assert.equal(entries.length, 687, 'Unexpected reference count. Check for additions or omissions.');

for (const [url, ref] of entries) {
  assert.ok(['https:', 'http:'].includes(new URL(url).protocol), url);
  assert.ok(ref.key && !keys.has(ref.key), `Missing or duplicate reference key for ${url}`);
  keys.add(ref.key);
  assert.ok(ref.kind && Array.isArray(ref.people), ref.key);
  for (const id of ref.people) {
    assert.ok(Number.isInteger(id) && people[id]?.src.some(([, link]) => link === url),
      `Incorrect profile link for ${id} in ${ref.key}`);
  }
  // Aliases may point to one capture. Read it once but verify every manifest entry.
  const filename = realpathSync(join(root, ref.path));
  assert.ok(filename.startsWith(root + sep), `Path outside repository in ${ref.key}`);
  if (!files.has(filename)) {
    const content = readFileSync(filename);
    assert.ok(content.length, `Empty capture at ${ref.path}`);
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

const profileURLs = new Set();
for (const [id, person] of Object.entries(people)) {
  for (const [, url] of person.src) {
    assert.ok(manifest[url]?.people.includes(Number(id)), `Unindexed source for ${id} — ${url}`);
    profileURLs.add(url);
  }
}

// Preserve commas inside quoted CSV fields and URLs, query strings and page fragments.
function csvFields(text) {
  return Array.from(text.matchAll(/(?:^|[,\r\n])(?:"((?:[^"]|"")*)"|([^,"\r\n]*))/g),
    match => match[1] === undefined ? match[2] : match[1].replaceAll('""', '"')).join('\n');
}
for (const name of ['family.csv', 'family.nb.csv', 'family.ged', 'family.nb.ged', 'records/guide.txt', 'records/guide.nb.txt']) {
  let text = read(name);
  if (name.endsWith('.csv')) text = csvFields(text);
  if (name.endsWith('.ged')) text = text.replace(/\r?\n\d+ CONC /g, '');
  const urls = new Set(text.match(/https?:\/\/[^\s"<>|]+/g) ?? []);
  assert.ok(urls.size, `No citations found in ${name}`);
  for (const url of urls) assert.ok(Object.hasOwn(manifest, url), `Unindexed source in ${name} — ${url}`);
  console.log(name, urls.size, 'distinct URLs');
}
console.log('Profiles', Object.keys(people).length, 'with', profileURLs.size, 'distinct source URLs');
console.log('Verified URLs by capture type', entries.length, kinds);
console.log('Verified unique files by format', files.size, formats);
