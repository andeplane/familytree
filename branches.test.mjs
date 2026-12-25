import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {addBranches,visibleFamily} from './descendants.js';
import {makeKinship} from './kinship.js';
import {arrange} from './layout.js';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const db=read('people.json'),places=read('places.json'),nb=read('people.nb.json'),extra=read('descendants.json');
addBranches(db,nb,places,extra);
const relation=makeKinship(db,1);
const checked=new Set();
function visit(id,path){
  assert(!path.includes(id),'Parent cycle at '+id);
  if(checked.has(id))return;
  checked.add(id);
  const p=db[id];
  assert(p.n&&nb[id],'Missing profile '+id);
  assert.deepEqual(p.fam.map(f=>f.slice(0,2)),nb[id].fam.map(f=>f.slice(0,2)));
  for(const parent of p.pa){
    assert.ok(db[parent].fam.some(f=>f[1].includes(id)), 'Missing reverse child link '+id);
    visit(parent,[...path,id]);
  }
  for(const [,kids] of p.fam)for(const k of kids)assert.ok(db[k].pa.includes(id));
}
for(const key of Object.keys(db))visit(+key,[]);
const original=visibleFamily(db,[1]);
const baseCount=Object.keys(original).length;
assert.ok(baseCount<Object.keys(db).length);
// The two Pers at Storjordet are grandfather and grandson. The link
// from Astri's father to Magne is a hypothesis in both languages.
assert.deepEqual(db[10247].pa,[52000,52001]);
assert.deepEqual(db[52000].pa,[52002,52003]);
assert.deepEqual(db[52012].pa,[52002,52003]);
assert.ok(makeKinship(db,10248)(52004,true).uncertain);
assert.ok(makeKinship(db,52012)(52004,true).path.join(',')==='52012,52002,52004');
assert(!original[52012]&&visibleFamily(db,[52012])[52012]);
assert.equal(db[52000].sib.length,6);
let counter=0;
for(const r of extra){
  const p=db[r.id];
  assert.ok(p.route.length&&p.note&&nb[r.id].note&&p.src.length,'No provenance for '+r.id);
  for(const [,file] of p.src)assert(existsSync(new URL(file,import.meta.url)),file);
  for(const event of places.people[r.id]||[]){
    if(event.area)assert(places.areas[event.area],event.area);
    assert.ok(p.src.some(s=>s[2]===event.key));
  }
  for(const lang of [true,false]){
    const label=relation(r.id,lang);
    assert(label.path[0]===1&&label.path.at(-1)===r.id&&label.kind!=='unknown'&&label.label);
  }
  if(p.extra)assert(!original[r.id]);
  const filtered=visibleFamily(db,[1,r.id]);
  assert(filtered[r.id]);
  for(const person of Object.values(filtered)){
    for(const id of person.pa)assert(filtered[id],'Missing parent '+id);
    for(const [mate,kids] of person.fam){
      if(mate)assert(filtered[mate]);
      for(const id of kids)assert(filtered[id]);
    }
  }
  if(process.env.ALL_LAYOUTS||counter++%31===0||r.id>=50000){
    const graph=arrange(filtered,false,{id:r.id});
    assert.equal(graph.focus.id,r.id);
    assert.equal(graph.primary.size,Object.keys(filtered).length,'Orphan on board for '+r.id);
    for(const n of graph.nodes)assert(Number.isFinite(n.x+n.y));
  }
}
console.log(Object.keys(db).length,'searchable profiles,',baseCount,'on initial board');
