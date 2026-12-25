// node research/status.mjs rebuilds the research queue from the live dataset.
import {readFileSync,writeFileSync} from 'node:fs';
import {addBranches,visibleFamily} from '../descendants.js';
const file=name=>new URL('../'+name,import.meta.url);
const load=name=>JSON.parse(readFileSync(file(name+'.json')));
const db=load('people'),extra=load('descendants');
addBranches(db,load('people.nb'),load('places'),extra);
const roots=[1,10248,10249,10254,10255,10256];
const children=new Map(Object.keys(db).map(id=>[+id,[]]));
for(const [id,p] of Object.entries(db))for(const parent of p.pa)children.get(parent).push(+id);
const parents=id=>db[id].pa;
const down=id=>children.get(id);
const walk=(initial,edges)=>{
  const depth=new Map(initial.map(id=>[id,0]));
  for(const [id,d] of depth)for(const next of edges(id))if(!depth.has(next))depth.set(next,d+1);
  return depth;
};
const ids=Object.keys(db).map(Number);
const family=walk(roots,parents);
const ancestors=[...family.keys()].filter(id=>!roots.includes(id));
const descendants=walk(ancestors,down);
const link=id=>'['+db[id].n+'](https://andeplane.github.io/familytree/#'+id+')';
const count=id=>walk([id],down).size-1;
const initial=Object.keys(visibleFamily(db,[1])).length;
const sourceCount=t=>ids.filter(id=>db[id].t===t).length;
const lines=[
  '# Hvor langt har vi kommet?',
  '',
  '[Forskningsplan](FORSKNINGSPLAN.md) · [Søk i treet](https://andeplane.github.io/familytree/?lang=nb) · [Kilder](https://andeplane.github.io/familytree/references/?lang=nb)',
  '',
  'Treet inneholder **'+ids.length+' søkbare profiler**. '+initial+' vises i utgangspunktet. De andre '+(ids.length-initial)+' åpnes ved valg av person eller gren. Tallene omfatter også uavklarte spor. '+sourceCount('Single-source lead')+' profiler har merket «Én kilde» og '+sourceCount('Probable link')+' har merket «Sannsynlig».',
  '',
  'Hver profil telles én gang i hver opptelling. Den samme personen kan være med i flere rader, og samme menneske kan fortsatt ha ulike skrivemåter som ikke er avklart.',
  '',
  '## Bakover fra søsknene',
  '',
  '| Person | Ulike aner | Lengste linje i generasjoner | Aner uten begge foreldre registrert |',
  '| --- | ---: | ---: | ---: |'
];
for(const id of roots){
  const a=walk([id],parents);
  lines.push('| '+link(id)+' | '+(a.size-1)+' | '+Math.max(...a.values())+' | '+[...a.keys()].filter(k=>k!==id&&parents(k).length<2).length+' |');
}
lines.push('','Til sammen finner vi '+ancestors.length+' ulike aner langs disse linjene, medregnet usikre ledd.','',
  '## Framover fra anene','',
  'Fra disse anene er '+descendants.size+' profiler knyttet sammen via foreldre og barn, inkludert anene selv. Medforeldre og partnere som ikke har egen avstamning fra disse anene kommer i tillegg. Åpne en profil og velg **Etterkommere** for navn i hver generasjon.','',
  '| Utvalgt gren | Kjente etterkommere | Generasjoner ned | Uten registrerte barn |','| --- | ---: | ---: | ---: |');
for(const i of [4,5,6,7,8,9,10,11,12,13,14,15,24,25,205,1647,3294,6588]){
  const line=walk([i],down);
  lines.push('| '+link(i)+' | '+(line.size-1)+' | '+Math.max(...line.values())+' | '+[...line.keys()].filter(k=>!down(k).length).length+' |');
}
lines.push('','«Uten registrerte barn» betyr at dataene stopper der. Det omfatter også unge og nålevende personer. Slektsregisteret til Berntsen er en sekundærkilde. Flere oppføringer i samme register teller fortsatt som én kilde.','',
  '## Åpne foreldreledd','',
  'Start med navnene nærmest søskenflokken. Kontroller opplysninger med én kilde før du bruker dem til å trekke nye konklusjoner. Den siste kolonnen er et antall knyttede profiler, ikke en vurdering av om grenen er komplett.','',
  '| Generasjoner tilbake | Person | År | Mangler | Etterkommere |','| ---: | --- | --- | --- | ---: |');
for(const id of ancestors){
  if(parents(id).length===2)continue;
  lines.push('| '+family.get(id)+' | '+link(id)+' | '+(db[id].y.replace('b. ','f. ').replace('c. ','ca. ').replace('bapt. ','døpt ').replace('bur. ','gravl. ')||'–')+' | '+(parents(id).length?'Én forelder':'Begge')+' | '+count(id)+' |');
}
lines.push('','Oppdateres med `node research/status.mjs` etter nye funn.','');
writeFileSync(file('GRENOVERSIKT.md'),lines.join('\n'));
console.log(lines.slice(4,21).join('\n'));
