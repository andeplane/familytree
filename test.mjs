import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrange, W, H, STEP, GAP, GROUP_GAP } from './layout.js';
import { indexFamilies, traceLineage } from './selection.js';

const people = JSON.parse(readFileSync(new URL('./people.json', import.meta.url), 'utf8'));
const ids = Object.keys(people).map(Number);
const bokmal = JSON.parse(readFileSync(new URL('./people.nb.json', import.meta.url), 'utf8'));
assert.deepEqual(Object.keys(bokmal), Object.keys(people), 'Missing translation or orphan profile');
for (const id of ids) {
  assert.deepEqual(bokmal[id].fam.map(([partner,kids]) => [partner,kids]),
    people[id].fam.map(([partner,kids]) => [partner,kids]), 'Family mismatch between languages for ' + id);
}
assert.equal(ids.length, 749, 'Unexpected number of profiles');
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
// A line represents one family, including every sibling stem and only that pair.
{
  const graph = arrange(people, false);
  const families = indexFamilies(graph.links);
  const familyOf = id => graph.links.find(e => e.child === graph.primary.get(id)).family;
  const idsOf = cards => cards.map(c => c.id).sort((a, b) => a - b);
  assert.equal(families.reduce((sum, f) => sum + f.links.length, 0), graph.links.length);
  for (const link of graph.links) {
    const f = families[link.family.index];
    assert.ok(f.links.includes(link));
    assert.deepEqual(idsOf(f.parents), idsOf(link.pair ?? link.child.parents));
    assert.ok(f.parents.every(p => p.g === f.parents[0].g));
  }
  const fehn = familyOf(5);
  assert.deepEqual(idsOf(fehn.parents), [10, 11]);
  assert.deepEqual(idsOf(fehn.children), [5, ...people[5].sib].sort((a, b) => a - b));
  assert.equal(fehn.children.length, 12, 'Sigrid and eleven siblings');
  assert.deepEqual(idsOf(familyOf(11).children), [11, 24200, 24201, 24202], 'Gunhild and her three brothers');
  assert.deepEqual(idsOf(familyOf(10108).parents), [10, 11], 'Martha keeps her birth parents');
  assert.deepEqual(idsOf(familyOf(24204).parents), [24200, 24203], 'The Larvik branch');
  assert.equal(fehn.links.filter(link => link.pair).length, 1);
  assert.deepEqual(idsOf(familyOf(2).children), [2, 10030], 'Sigrid’s own children');
  assert.deepEqual(idsOf(familyOf(1).children), [1]);
  assert.deepEqual(idsOf(familyOf(10254).children), [10254, 10255], 'Eline and Erle');
  assert.deepEqual(idsOf(familyOf(10248).children), [10248, 10249], 'Astri and Oda');
  assert.deepEqual(idsOf(familyOf(10005).parents), [6], 'Christine’s single recorded parent');
  assert.deepEqual(idsOf(familyOf(10003).parents), [7, 10004], 'Ola’s parents');
}

// Screen coordinates must survive compensating shifts and fractional zoom.
{
  let before = arrange(people, false);
  for (const [id, scale, nudge, lift] of [[5, .76, -80, 38], [7, 1.15, 17, 30], [10248, .62, 100, 0]]) {
    const byCard = new Map(before.nodes.map(n => [n.id + '@' + n.g, n]));
    const after = arrange(people, false, {id, wide: scale >= 1, anchor: {byCard, scale, nudge, lift}});
    const {focus, dx, dy} = after;
    const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `Expected ${a} to equal ${b}`);
    for (const n of after.nodes) {
      if (n.g > focus.g) continue;
      const old = byCard.get(n.id + '@' + n.g);
      close(n.x * scale - Math.round(dx * scale), old.x * scale);
      close(n.y * scale - Math.round(dy * scale), old.y * scale);
    }
    for (const parent of focus.parents) close(focus.y - parent.y, STEP + lift);
    close((focus.parents[0].x + focus.parents[1].x) / 2, focus.x + nudge);
    before = after;
  }
}
assert.deepEqual(traceLineage(null), {cards: new Set(), ids: new Set(), children: new Map(), rows: []});
console.log('Family lines, deselection and anchored parent spacing passed');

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
  const trace = traceLineage(focus);
  assert.deepEqual(trace.ids, ancestors, `Traced ancestors for ${root}`);
  assert.deepEqual(new Set([...trace.cards].map(n => key(n.id, n.g))), cards);
  assert.equal(trace.rows.flat().length, cards.size + 1);
  assert.equal(trace.rows[0][0], focus);
  for (const [depth, row] of trace.rows.entries()) {
    row.forEach((n, i) => {
      assert.equal(n.g, focus.g + depth);
      if (i) assert.ok(row[i - 1].x <= n.x);
      if (depth) assert.ok(trace.cards.has(n));
      for (const p of n.parents) assert.ok(trace.children.get(p).includes(n), 'Missing shared path');
    });
  }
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

// Map facts must point back to the same person's sources. Do not backdate
// a later residence or count people without dated evidence in any one year.
import { record, locationAt, visibleIn, changesAt, intervalAt, birthProgress } from './timeline.js';
import { placeLabel } from './places.js';
const places = JSON.parse(readFileSync(new URL('./places.json',import.meta.url),'utf8'));
const records = {};
for (const id of Object.keys(places.people)) assert.ok(people[id], 'Unknown place owner '+id);
for (const id of ids) {
  const r = records[id] = record(id,people[id],places.people[id]);
  for (const e of r.locations) {
    assert.ok(['home','birth','origin'].includes(e.type) && e.place);
    assert.ok(people[id].src.some(s => s[2] === e.key), 'Missing evidence for '+id);
    if (e.area) assert.ok(places.areas[e.area]?.length===2 && places.areas[e.area].every(Number.isFinite));
    if (e.year) assert.ok(Number.isInteger(e.year));
  }
  for (const nb of [true,false]) assert.ok(placeLabel(r.locations[0],nb,true));
  assert.ok(visibleIn(r, Infinity));
  for(let y=1590;y<=2017;y++) {
    if (!visibleIn(r,y)) continue;
    const e = locationAt(r,y);
    if(e?.year) assert.ok(e.year<=y, 'Future residence for '+id);
  }
}
assert.equal(locationAt(records[4],1920).area,'Notodden');
assert.equal(locationAt(records[5],1920).area,'Holla');
assert.equal(locationAt(records[4],1934).area,'Strinda');
assert.equal(locationAt(records[4],1952).area,'Porsgrunn');
assert.equal(locationAt(records[5],1952).area,'Saltsjöbaden');
assert.ok(!visibleIn(records[5],1919) && !visibleIn(records[5],2016));
assert.equal(locationAt(records[7],1958).area,'Værøy');
assert.equal(locationAt(records[7],1963).area,'Larvik');
assert.equal(locationAt(records[7],2006).area,'Tynset');
assert.ok(!visibleIn(records[1],1801));
for (const id of [3,10002]) {
  assert.equal(locationAt(records[id],1963).area,'Oslo');
  assert.ok(visibleIn(records[id],1963) && !visibleIn(records[id],1962));
}

// Whole years end an interval. Scrubbing past an endpoint holds its frame.
{
  const frame = time => intervalAt(time, 1590, 2017);
  assert.deepEqual(frame(1589), frame(1590));
  assert.deepEqual(frame(1962.5), {year: 1963, phase: .5});
  assert.deepEqual(frame(1963), {year: 1963, phase: 1});
  assert.deepEqual(frame(1963.125), {year: 1964, phase: .125});
  assert.deepEqual(frame(2018), {year: 2017, phase: 1});
  assert.deepEqual([0, .125, .25, .625, 1].map(birthProgress), [0, 0, 0, .5, 1]);
}

// A first appearance on the map is distinct from a change of residence.
{
  const all = Object.values(records);
  const { moves, arrivals } = changesAt(all, 1963);
  for (const id of [3, 10002]) {
    const twin = arrivals.find(({r}) => r.id === id);
    assert.equal(twin.to.type, 'birth');
    assert.equal(twin.to.area, 'Oslo');
    assert.deepEqual(twin.birth, twin.to);
    assert.ok(!moves.some(({r}) => r.id === id));
  }
  // The census home can take precedence over the birth in the same area.
  const [sigrid] = changesAt([records[5]], 1920).arrivals;
  assert.equal(sigrid.to.type, 'home');
  assert.equal(sigrid.birth.area, 'Holla');
  assert.equal(sigrid.birth.type, 'birth');
  // First homes, a baptism and an approximate year are not exact births.
  for (const [id,year] of [[6,1958], [7,1958], [176,1766], [33,1816]]) {
    const [arrival] = changesAt([records[id]], year).arrivals;
    assert.equal(arrival.birth, undefined, 'Unconfirmed birth for '+id);
  }
  const elsewhere = record(5, people[5], [
    {type: 'birth', area: 'Holla'}, {type: 'home', area: 'Oslo', year: 1920}
  ]);
  assert.equal(changesAt([elsewhere], 1920).arrivals[0].birth, undefined);
  for (const id of [6, 7]) {
    assert.ok(moves.some(({r,from,to}) => r.id === id && from.area === 'Værøy' && to.area === 'Larvik'));
  }
  assert.ok(changesAt([records[9]], 1920).moves.some(({from,to}) =>
    from.type === 'birth' && from.area === 'Skien' && to.area === 'Notodden'));
  assert.ok(changesAt([records[42]], 1801).arrivals.some(({to}) => to.area === 'Holla'));
  assert.equal(changesAt([records[204]], 1842).moves.length, 1, 'Two entries for one home');
  assert.deepEqual(changesAt(all, Infinity), {moves: [], arrivals: []});
  for (const year of [1952, 1991, 2015]) {
    assert.equal(changesAt([records[4], records[5]], year).moves.length, 0, 'Origins cannot anchor moves');
  }

  // Different levels of geographic detail need not indicate a move in either direction.
  for (const [a,b] of [['Rendalen','Ytre Rendal'], ['Rendalen','Øvre Rendal'],
                       ['Nome','Holla'], ['Skien','Gjerpen']]) {
    const r = record(1, {y: ''}, [a,b,a].map((area,i) => ({type: 'home', area, year: 1900+i})));
    for (const year of [1901, 1902]) assert.deepEqual(changesAt([r], year), {moves: [], arrivals: []});
  }
  for (let year = 1590; year <= 2017; year++) {
    const { moves, arrivals } = changesAt(all, year);
    const changes = [...moves, ...arrivals];
    assert.equal(new Set(changes.map(({r}) => r.id)).size, changes.length, 'Duplicate map change in '+year);
    for (const {r,to} of changes) {
      assert.ok(visibleIn(r, year) && to.area && (!to.year || to.year <= year));
    }
    for (const {from,to} of moves) {
      assert.ok(from.area && from.area !== to.area && ['home','birth'].includes(from.type));
      assert.ok(!from.year || from.year < year);
      assert.ok(to.type === 'home' && to.year === year);
    }
  }
}
console.log('Map and timeline passed');

// The QR codes use the same book IDs and one-based page numbers as the reader.
const library = JSON.parse(readFileSync(new URL('./books/data.json', import.meta.url),'utf8'));
assert.deepEqual(Object.keys(library).sort(),['anne','brothers','charts','history']);
for (const book of Object.values(library)) {
  assert.ok(book.pages.length >= 22 && book.pages.length % 2 === 0);
  for (const lang of ['nb','en']) {
    const suffix = lang === 'nb' ? '.nb' : '';
    for (const file of [book.file+suffix, 'books/'+book.file+suffix, 'books/'+book.file+'-cover'+suffix]) {
      assert.equal(readFileSync(new URL('./'+file+'.pdf', import.meta.url)).subarray(0,5).toString(),'%PDF-');
    }
    for (const page of book.pages) {
      assert.ok(page[lang] && Array.isArray(page[lang+'Text']));
      const links = page[lang+'Links'];
      assert.ok(links.length > 0);
      if (page[lang+'Image']) assert.ok(readFileSync(new URL('./books/'+page[lang+'Image'], import.meta.url)).length);
      for (const [label,path] of links) {
        assert.ok(label && path && !path.includes('..') && !path.includes('://'));
        const target = new URL('./'+path,import.meta.url);
        if (target.pathname.endsWith('/')) target.pathname+='index.html';
        assert.ok(readFileSync(target).length);
      }
    }
  }
}
console.log('Book pages and downloads passed');
