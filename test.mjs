import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrange, W, H, STEP, GAP, GROUP_GAP } from './layout.js';

const people = JSON.parse(readFileSync(new URL('./people.json', import.meta.url), 'utf8'));
const ids = Object.keys(people).map(Number);
assert.equal(ids.length, 718, 'Unexpected number of profiles');
assert.ok(STEP > H && GROUP_GAP > GAP && GAP > 0, 'Invalid layout spacing');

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

  const rows = new Map();
  for (const n of nodes) {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `Invalid coordinates for ${n.id}`);
    if (!rows.has(n.g)) rows.set(n.g, []);
    rows.get(n.g).push(n);
  }
  for (const [g, row] of rows) {
    const members = new Set(row.map(n => n.id));
    assert.equal(members.size, row.length, `Duplicate card in generation ${g}`);
    const y = row[0].y;
    assert.ok(row.every(n => n.y === y), `Misaligned generation ${g}`);
    if (rows.has(g + 1)) assert.ok(y - rows.get(g + 1)[0].y >= STEP, `Short row gap above ${g}`);

    // All partners connected within this row form one household.
    const house = new Map();
    function visit(id, root) {
      if (!members.has(id) || house.has(id)) return;
      house.set(id, root);
      for (const [partner] of people[id].fam) visit(partner, root);
    }
    for (const id of members) visit(id, id);
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i];
      const gap = house.get(a.id) === house.get(b.id) ? GAP : GROUP_GAP;
      assert.ok(b.x - a.x >= W + gap, `${mode} gap below ${gap} between ${a.id} and ${b.id} at ${g}`);
    }
  }
  console.log(`${mode} passed with ${primary.size} people and ${nodes.length} cards`);
}

// Anne's view must clearly distinguish Bodil's parents from Karl's.
for(const direct of [true,false]){
  const {focus:anne}=arrange(people,direct,{id:3});
  assert.deepEqual(anne.parents.map(p=>p.id),[6,7]);
  for(const p of anne.parents){
    assert.equal(p.x,(p.parents[0].x+p.parents[1].x)/2,'Grandparents centred over their child');
    assert.equal(p.y-p.parents[0].y,STEP);
  }
  const bodil=anne.parents[1];
  assert.deepEqual(bodil.parents.map(p=>p.id),[14,15]);
  assert.deepEqual(bodil.parents.map(p=>people[p.id].asParent),['Father','Mother']);
  const narrow=arrange(people,direct,{id:7,wide:false}).focus;
  assert.equal(narrow.parents[1].x-narrow.parents[0].x,W+GAP);
  assert.equal(narrow.x,(narrow.parents[0].x+narrow.parents[1].x)/2);
}
// Derive the expected paths from the records, independently of layout links.
function checkAncestors({ focus, nodes, links, ancestors: highlighted, ancestorCount }, direct) {
  const key = (id, g) => `${id}@${g}`;
  const cards = new Set(), ancestors = new Set(), edges = new Map();
  function visit(id, g) {
    const parents = people[id].pa;
    if (parents.length) edges.set(key(id, g), { ids: [id, ...parents], depth: g - focus.g });
    for (const parent of parents) {
      const card = key(parent, g + 1);
      if (cards.has(card)) continue;
      cards.add(card);
      ancestors.add(parent);
      visit(parent, g + 1);
    }
  }
  visit(focus.id, focus.g);
  const root = key(focus.id, focus.g);
  const marked = nodes.filter(n => n.ancestor);
  assert.deepEqual(new Set(marked.map(n => key(n.id, n.g))), cards, `Ancestor cards for ${root}`);
  if (direct) {
    assert.deepEqual(new Set(nodes.map(n => key(n.id, n.g))), new Set([root, ...cards]),
      `Unrelated cards in ancestor view for ${root}`);
  }
  for (const e of links) {
    if (e.depth == null) continue;
    assert.ok(e.child && !e.partners, `Highlighted partner edge for ${root}`);
    const child = key(e.child.id, e.child.g);
    assert.deepEqual({ ids: e.ids, depth: e.depth }, edges.get(child), `Edge from ${child} for ${root}`);
    edges.delete(child);
  }
  assert.equal(edges.size, 0, `Missing ancestor edges for ${root}`);
  assert.deepEqual(highlighted, ancestors, `Ancestor filter for ${root}`);
  assert.equal(ancestorCount, ancestors.size, `Distinct ancestors for ${root}`);
}

// Every person can root an ancestor view, even a cousin. Full mode preserves depth.
const selections = ids.map(id => ({id, g:0, direct:true}));
for (const {id, g} of arrange(people, false).nodes) selections.push({id, g, direct:false});
for (const {id, g, direct} of selections) {
  const graph = arrange(people, direct, {id, generation:g});
  checkAncestors(graph, direct);
  const {focus,nodes} = graph;
  assert.equal(focus.id,id);
  assert.equal(focus.g,g);
  assert.ok(nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)));
  if(!focus.parents.length)continue;
  assert.deepEqual(focus.parents.map(p=>p.id),people[id].pa);
  const middle=focus.parents.reduce((sum,p)=>sum+p.x,0)/focus.parents.length;
  assert.equal(focus.x,middle,`Parents not centred above ${id}`);
  for(const p of focus.parents){
    assert.ok(people[p.id].asParent);
    assert.equal(focus.y-p.y,STEP);
  }
}
console.log('Selected-person layouts passed');
