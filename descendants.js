// The full graph is searchable. Only reveal an extra household on the board
// when a member of that branch has been selected.
export async function extendFamily(base,translations,places){
  const response=await fetch('./descendants.json');
  if(!response.ok)throw Error('descendants.json');
  addBranches(base,translations,places,await response.json());
}
export function addBranches(base,translations,places,rows){
  const sources=new Map(Object.values(base).flatMap(p=>p.src.map(s=>[s[2],s])));
  for(const r of rows)for(const citation of r.citations||[])sources.set(citation[2],citation);
  for(const r of rows){
    if(base[r.id])throw Error('Duplicate profile '+r.id);
    const {n,pa=[],sex='',y='',t='',en,nb,refs}=r;
    const src=refs.map(k=>{if(!sources.has(k))throw Error('Missing reference '+k);return sources.get(k)});
    base[r.id]={extra:!r.ancestor,n,pa:[...pa],sex,y,d:y,b:y.match(/^b\. (\d+)/)?.[1]||'',t,note:en,src,a:!!r.ancestor,r:'',fam:[],sib:[],half:[],shared:[],route:[]};
    const years=y.replace('b. ','f. ').replace('c. ','ca. ');
    translations[r.id]={y:years,d:years,note:nb,fam:[]};
    if(r.locations)places.people[r.id]=r.locations;
  }
  function attach(id,partner,child){
    const p=base[id];
    let index=p.fam.findIndex(f=>!f[0]&&!partner||f[0]===partner);
    if(index===-1){
      index=p.fam.length;
      p.fam.push([partner||null,[],'']);translations[id].fam.push([partner||null,[],'']);
    }
    if(child&&!p.fam[index][1].includes(child)){
      p.fam[index][1].push(child);
      translations[id].fam[index][1].push(child);
      if(p.sex)p.asParent=p.sex==='F'?'Mother':'Father';
    }
  }
  const updated=new Set(rows.map(r=>r.id));
  for(const r of rows){
    for(const child of r.children||[]){
      const p=base[child];
      if(!p.pa.includes(r.id))p.pa.push(r.id);
      if(p.pa.length>2)throw Error('Too many parents for '+child);
      updated.add(child);
    }
    if(r.partner){attach(r.id,r.partner);attach(r.partner,r.id)}
  }
  for(const child of updated){
    const pa=base[child].pa;
    for(const id of pa){
      const partner=pa.find(k=>k!==id);
      // A newly identified co-parent replaces the formerly unknown one.
      if(partner)for(const data of [base,translations]){
        for(const f of data[id].fam)if(!f[0])f[1]=f[1].filter(k=>k!==child);
        data[id].fam=data[id].fam.filter(f=>f[0]||f[1].length);
      }
      attach(id,partner,child);
    }
  }
  for(const child of updated){
    const p=base[child];
    for(const id of p.pa)for(const [,kids] of base[id].fam)for(const sibling of kids){
      if(sibling===child)continue;
      const peer=base[sibling];
      const full=p.pa.length===2&&p.pa.every(k=>peer.pa.includes(k));
      if(!full&&(p.pa.length<2||peer.pa.length<2))continue;
      const key=full?'sib':'half';
      if(!p[key].includes(sibling))p[key].push(sibling);
      if(!peer[key].includes(child))peer[key].push(child);
    }
  }
  const queue=Object.keys(base).map(Number).filter(k=>base[k].route.length);
  for(const id of queue){
    const p=base[id];
    for(const other of [...p.pa,...p.fam.flatMap(([mate,kids])=>[mate,...kids])]){
      if(other&&!base[other].route.length){base[other].route=p.route.concat(other);queue.push(other)}
    }
  }
}
export function visibleFamily(data,roots){
  const keep=new Set();
  for(const root of roots){
    const p=data[root];
    if(!p)continue;
    if(!p.extra){for(const id of p.pa)keep.add(id);continue;}
    for(const id of [...p.route,...p.sib,...p.half,...p.fam.flatMap(([mate,kids])=>[mate,...kids])])if(id)keep.add(id);
  }
  for(const id of keep)for(const parent of data[id].pa)keep.add(parent);
  const include=id=>!data[id].extra||keep.has(+id);
  const shown={};
  for(const [id,p] of Object.entries(data)){
    if(!include(id))continue;
    // If a newly documented co-parent is off the board, children already
    // in view remain connected to their other parent.
    const fam=p.fam.map(([mate,kids,date])=>[mate&&include(mate)?mate:null,kids.filter(include),date])
      .filter(([mate,kids])=>mate||kids.length);
    shown[id]={...p,pa:p.pa.filter(include),fam};
  }
  return shown;
}
