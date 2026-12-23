import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrange, W, H } from './layout.js';

const people = JSON.parse(readFileSync(new URL('./people.json', import.meta.url), 'utf8'));
const ids = Object.keys(people).map(Number);
assert.equal(ids.length, 718, 'Unexpected number of profiles');

for (const id of ids) {
  const p = people[id];
  assert.ok(Number.isSafeInteger(id) && id > 0 && p.n.trim(), `Invalid profile ${id}`);
  const family = p.fam.flatMap(([partner, kids]) => partner ? [partner, ...kids] : kids);
  for (const ref of [...p.pa, ...p.sib, ...p.half, ...family, ...p.route, ...p.shared]) {
    assert.ok(Number.isSafeInteger(ref) && people[ref], `Missing person ${ref} in profile ${id}`);
  }
  assert.equal(p.route[0], 1, `Route to ${id} must start at Anders`);
  assert.equal(p.route.at(-1), id, `Wrong destination for ${id}`);
  for (let i = 1; i < p.route.length; i++) {
    const a = p.route[i - 1], b = p.route[i];
    assert.ok(people[a].pa.includes(b) || people[b].pa.includes(a) ||
      people[a].fam.some(([partner]) => partner === b), `Broken route ${a} to ${b}`);
  }
}

for (const direct of [true, false]) {
  const mode = direct ? 'Direct' : 'Full';
  const expected = new Set(ids.filter(id => !direct || people[id].a));
  const { nodes, primary, links } = arrange(people, direct);
  assert.deepEqual(new Set(primary.keys()), expected, `${mode} profile index`);
  assert.deepEqual(new Set(nodes.map(n => n.id)), expected, `${mode} visible profiles`);
  const cards = new Set(nodes);
  for (const [id, node] of primary) assert.ok(cards.has(node) && node.id === id, `Bad card for ${id}`);
  for (const link of links) for (const id of link.ids) assert.ok(primary.has(id), `Missing endpoint ${id}`);

  // One person can occur at multiple depths, but only once in a given row.
  const seen = new Set();
  for (const [i, n] of nodes.entries()) {
    const key = `${n.id}@${n.g}`;
    assert.ok(!seen.has(key), `Duplicate card ${key}`);
    seen.add(key);
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `Invalid coordinates for ${key}`);
    for (let j = 0; j < i; j++) {
      const m = nodes[j];
      if (m.g === n.g) assert.ok(Math.abs(m.x - n.x) >= W || Math.abs(m.y - n.y) >= H,
        `Overlapping cards ${m.id} and ${n.id} in generation ${n.g}`);
    }
  }
  console.log(`${mode} passed with ${primary.size} people and ${nodes.length} cards`);
}
