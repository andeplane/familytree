// One row per generation, with the oldest records at the top.
// A person reached at two depths gets two cards, linked to the same profile.
export const W = 196, H = 102, STEP = 151, GAP = 16;
const mean = xs => xs.reduce((a,b) => a+b, 0) / xs.length;
const edge = (a,b) => Math.min(a,b) + ':' + Math.max(a,b);
const partners = p => p.fam.map(f => f[0]).filter(Boolean);
const children = p => p.fam.flatMap(f => f[1]);

export function arrange(people, directOnly) {
  const depth = new Map([[1,0]]);
  const queue = [1];
  // Breadth first assignment keeps the closest occurrence on the shortest route.
  for (const id of queue) {
    const p = people[id];
    const add = (relative, delta) => {
      if (!depth.has(relative)) {
        depth.set(relative, depth.get(id) + delta);
        queue.push(relative);
      }
    };
    p.pa.forEach(x => add(x,1));
    if (!directOnly) {
      partners(p).forEach(x => add(x,0));
      children(p).forEach(x => add(x,-1));
    }
  }
  const layers = [];
  function put(g,id) {
    const row = layers[g] ??= new Map();
    if (!row.has(id)) row.set(id, {id,g,children:[],parents:[]});
    return row.get(id);
  }
  for (const [id,g] of depth) put(g,id);
  for (let g=0; g<layers.length; g++) {
    for (const node of layers[g].values()) {
      for (const id of people[node.id].pa) {
        const parent = put(g+1,id);
        node.parents.push(parent);
        parent.children.push(node);
      }
    }
  }
  // Give the two sides contiguous space. Keep couples side by side, with
  // additional partners extending outwards from the direct line.
  layers[0].get(1).key = 0;
  for (const row of layers) {
    for (const v of row.values()) {
      if (v.key === undefined) continue;
      v.parents.forEach((u,k) => {
        const order = v.key + (k===0 ? -1 : 1) / 2**u.g;
        if (u.key===undefined || Math.abs(order)<Math.abs(u.key)) u.key=order;
      });
    }
  }
  const rank = new Map();
  for (const id of queue) {
    const g=depth.get(id), v=layers[g].get(id);
    if (v.key!==undefined) { rank.set(id,v.key); continue; }
    const path=people[id].route;
    const previous=path[path.length-2];
    const side=path[1]===2 ? -1 : 1;
    const key=rank.get(previous) ?? side;
    rank.set(id,key + side/2**(Math.max(0,g)+1) * (partners(people[id]).includes(previous) ? .1 : 1));
  }
  const primary=new Map();
  let min=0,max=0;
  for (const row of layers) {
    const remaining=new Set(row.keys());
    const groups=[];
    for (const v of row.values()) {
      if (!remaining.has(v.id)) continue;
      const group=[v];
      remaining.delete(v.id);
      for (const n of group) {
        for (const id of partners(people[n.id])) if (remaining.delete(id)) group.push(row.get(id));
      }
      const anchor=group.filter(n=>n.key!==undefined);
      const key=mean((anchor.length?anchor:group).map(n=>n.key ?? rank.get(n.id)));
      const order=n=>n.key ?? rank.get(n.id);
      group.sort((a,b)=>order(a)-order(b));
      // Keep a serial chain of partners together in the correct order.
      if (group.length>2) {
        const ends=group.filter(n=>partners(people[n.id]).filter(id=>row.has(id)).length===1);
        if (ends.length===2) {
          const chain=[ends[0]];
          while (chain.length<group.length) {
            const next=partners(people[chain.at(-1).id]).map(id=>row.get(id)).find(x=>x&&!chain.includes(x));
            if (!next) break;
            chain.push(next);
          }
          if(chain.length===group.length) group.splice(0,group.length,...chain);
        }
      }
      groups.push({group,key: anchor.length ? key : ((key<0?-1:1)*2+key)});
    }
    groups.sort((a,b)=>a.key-b.key);
    let cursor=0;
    for (const {group} of groups) {
      for (const node of group) {
        node.x=cursor;
        cursor+=W+GAP;
      }
      cursor+=14;
    }
    const direct=[...row.values()].filter(n=>n.key!==undefined);
    const left=direct.filter(n=>n.key<0),right=direct.filter(n=>n.key>0);
    const centre=left.length&&right.length ?
      (Math.max(...left.map(n=>n.x))+Math.min(...right.map(n=>n.x)))/2 :
      direct.length ? mean(direct.map(n=>n.x)) : cursor/2;
    for(const v of row.values()){
      v.x-=centre;
      min=Math.min(min,v.x);
      max=Math.max(max,v.x);
      if(!primary.has(v.id)) primary.set(v.id,v);
    }
  }
  const nodes=layers.flatMap(row=>[...row.values()]);
  const bound=2400;
  const links=[];
  const connected=new Set();
  for(const v of nodes) {
    v.x+=bound-min; v.y=bound+(layers.length-1-v.g)*STEP;
  }
  for(const v of nodes){
    const {x,y,parents,id,g}=v;
    if(parents.length) {
      const [a,b]=parents;
      const from=b?(a.x+b.x)/2:a.x;
      const near=b&&Math.abs(a.x-b.x)<W+GAP+2;
      const start=a.y+(near?0:H/2);
      // Distinguish lines from different households in the same gutter.
      const lane=(Math.min(...parents.map(n=>n.id))*7 % 13)-6;
      const bend=y-STEP/2 + lane*2.6;
      let path='M'+from+' '+start+' V'+bend+' H'+x+' V'+(y-H/2);
      if (b&&!near) path+=' M'+a.x+' '+start+' v7 H'+b.x+' v-7';
      links.push({ids:[id,...parents.map(n=>n.id)],path,possible:!!people[id].t.match(/Probable|lead/)});
    }
    for (const other of partners(people[id])) {
      const pair=edge(id,other)+'@'+g;
      if(connected.has(pair)) continue;
      connected.add(pair);
      const u=layers[g].get(other);
      if(!u)continue;
      if (Math.abs(x-u.x)<=W+GAP+1) links.push({ids:[id,other],path:'M'+x+' '+y+' H'+u.x});
    }
  }
  return {nodes,links,primary,width:max-min+2*bound,height:(layers.length-1)*STEP+2*bound};
}
