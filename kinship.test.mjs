// Run with node kinship.test.mjs. --quick skips the exhaustive pair checks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeKinship} from './kinship.js';

const db = JSON.parse(readFileSync(new URL('./people.json',import.meta.url),'utf8'));
const ids = Object.keys(db).map(Number);
const anders = makeKinship(db,'1'), anne = makeKinship(db,3);
assert.equal(anders(1).label,'Deg');
assert.equal(anders('1',false).label,'You');
assert.equal(anne(1).label,'Sønn');
assert.equal(anne(1,false).label,'Son');
assert.deepEqual([2,3,4,5,6,7,8].map(id => anders(id).label),
  ['Far','Mor','Farfar','Farmor','Morfar','Mormor','Oldefar']);
assert.equal(anders(4).side,'father');
assert.equal(anders(6).side,'mother');
assert.equal(anne(10002).label,'Bror');
assert.equal(anne(10002).side,'');
assert.equal(makeKinship(db,10002)(1).label,'Nevø');
assert.equal(anne(10018).label,'Grandtante');
assert.equal(anders(10018).label,'Oldetante');
assert.equal(anders(10003).label,'Halvonkel');
assert.equal(anne(10003).label,'Halvbror · samme mor');
assert.equal(anders(10248).label,'Halvsøster · samme mor');
assert.equal(anders(10254).label,'Halvsøster · samme far');
assert.equal(anders(10256).kind,'connected');
assert.equal(anders(10256).label,'Halvbror til Eline og Erle');
assert.equal(anders(10253).label,'Mor til Eline og Erle');
assert.equal(anders(10257).label,'Far til Mikael');
assert.equal(anders(10247).label,'Far til Astri og Oda');
assert.equal(anders(10251).label,'Søskenbarn · én felles bestemor');
assert.equal(anders(10007).label,'Søskenbarn');
assert.deepEqual(anders(10007).shared,[6,7]);
assert.equal(anders(10007).uncertain,false);
assert.equal(anders(10014).uncertain,true);
assert.equal(anders(10162).uncertain,true);
for (const id of [21206,21215]) {
  const result = anders(id);
  assert.equal(result.degree,3);
  assert.equal(result.gap,3);
  assert.equal(result.uncertain,true);
  assert.equal(result.half,true);
  assert.deepEqual(result.shared,[205]);
  assert.match(result.label,/Firmenning · 3 generasjoner over deg/);
  assert.match(anders(id,false).label,/3rd cousin · 3 generations above you/);
  assert.match(makeKinship(db,id)(1,false).label,/3rd cousin · 3 generations below you/);
}
assert.equal(makeKinship(db,2)(3).label,'Dere har barn sammen');
assert.equal(makeKinship(db,14)(15,false).label,'Spouse');
const overlap = makeKinship(db,36)(37);
assert.equal(overlap.kind,'partner');
assert.equal(overlap.also.degree,1);
assert.deepEqual(overlap.path,[36,37]);
assert.equal(overlap.also.path.length,5);

// A single recorded parent, without further evidence, cannot prove a
// half-sibling relationship. Unknown gender must not default to male.
const incomplete = {1:{n:'A',pa:['3']},2:{n:'B',pa:[3]},3:{n:'C'},4:{n:'D'}};
assert.equal(makeKinship(incomplete,1)(2).label,'Søsken');
assert.equal(makeKinship(incomplete,1)(3,false).label,'Parent');
assert.equal(makeKinship(incomplete,3)(1).label,'Barn');
assert.equal(makeKinship(incomplete,1)(4).kind,'unknown');
assert.throws(() => makeKinship(incomplete,9),RangeError);
assert.throws(() => makeKinship(incomplete,1)(9),RangeError);
incomplete[2].half = [1];
incomplete[3].asParent = 'Mother';
assert.equal(makeKinship(incomplete,1)(2).label,'Halvsøsken · samme mor');
incomplete[3].fam = [[4,[1]]];
assert.equal(makeKinship(incomplete,1)(4).kind,'ancestor');

// Compare with the original, independently prepared Anders routes.
for (const id of ids) {
  const p = db[id], result = anders(id);
  if (p.route) assert.deepEqual(result.path,p.route,'Route to '+id);
  if (p.shared) assert.deepEqual(result.shared,p.shared,'Shared ancestors for '+id);
  const cousin = /^(\d+)(?:st|nd|rd|th) cousin/.exec(p.r);
  if (cousin) assert.equal(result.degree,+cousin[1],'Degree for '+id);
}
console.log('Verified kinship examples and routes for',ids.length,'profiles.');

if (!process.argv.includes('--quick')) {
  const inverse = {self:'self',ancestor:'descendant',descendant:'ancestor',
    sibling:'sibling',cousin:'cousin',auntUncle:'nieceNephew',nieceNephew:'auntUncle',
    partner:'partner',connected:'connected'};
  const edges = new Map(ids.map(id => [id,new Set()]));
  function edge(a,b) { edges.get(a).add(b); edges.get(b).add(a); }
  for (const id of ids) {
    for (const p of db[id].pa) edge(id,+p);
    for (const [p] of db[id].fam) if (+p) edge(id,+p);
  }
  // Keep only compact signatures for the reciprocal comparisons.
  const expected = new Array(ids.length ** 2);
  for (const [i,a] of ids.entries()) {
    const lookup = makeKinship(db,a);
    for (const [j,b] of ids.entries()) {
      const r = lookup(b), en = lookup(b,false);
      const {path,kind,up,down,half,uncertain,degree,gap} = r;
      const fail = reason => assert.fail(a+' → '+b+' '+reason+' '+JSON.stringify(r));
      if (!inverse[kind] || path[0]!==a || path.at(-1)!==b) fail('unconnected');
      if (new Set(path).size!==path.length) fail('loop');
      for (let k=1;k<path.length;k++) if (!edges.get(path[k-1]).has(path[k])) fail('invalid step');
      if (degree!==(kind==='cousin'?Math.min(up,down)-1:0) ||
          gap!==(degree?Math.abs(up-down):0)) fail('invalid cousin degree or gap');
      for (const {label,short} of [r,en]) {
        if (!label || !short || short.length>25 || /undefined|null|NaN/.test(label+short)) fail('label');
      }
      const signature = [half,uncertain,degree,gap].join('/');
      if (j>=i) expected[j*ids.length+i] = inverse[kind]+'/'+down+'/'+up+'/'+signature;
      if (j<=i && expected[i*ids.length+j]!==kind+'/'+up+'/'+down+'/'+signature) fail('asymmetric');
    }
  }
  console.log('Verified',ids.length ** 2,'ordered pairs in both languages.');
}
