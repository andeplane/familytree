// One row per generation, with the oldest records at the top.
// A person reached at two depths gets two cards, linked to the same profile.
// Give households more separation than two partners in the same household.
export const W = 224, H = 140, STEP = 254, GAP = 36, GROUP_GAP = 68;
const mean = xs => xs.reduce((a,b) => a+b, 0) / xs.length;
const edge = (a,b) => Math.min(a,b) + ':' + Math.max(a,b);
const partners = p => p.fam.map(f => f[0]).filter(Boolean);
const children = p => p.fam.flatMap(f => f[1]);

// Both the resting tree and the transition use the same live endpoints.
export function geometry(link) {
  const [a,b]=link.pair || link.child.parents;
  const join=b?'M'+a.x+' '+a.y+' H'+b.x+' ':'';
  if(link.pair)return {path:join,joint:null};
  const {x,y}=link.child;
  const from=b?(a.x+b.x)/2:a.x;
  const start=a.y+(b?0:H/2);
  const end=y-H/2;
  const bend=(a.y+y)/2+link.lane;
  const stem='M'+from+' '+start;
  const path=join+stem+(x===from?' V'+end:
    link.depth!==null ? ' V'+(a.y+H/2)+' C'+from+' '+(end-18)+' '+x+' '+(a.y+H/2+18)+' '+x+' '+end :
    ' V'+bend+' H'+x+' V'+end);
  return {path,joint:b?[from,start]:null};
}

export function arrange(people, directOnly, {id=1, generation, wide=true, anchor=null}={}) {
  const root=directOnly ? id : 1;
  const depth = new Map([[root,0]]);
  const queue = [root];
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
  // A cousin may have children below the starting generation.
  const offset=-Math.min(...depth.values());
  if(offset)for(const [key,g] of depth)depth.set(key,g+offset);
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
  layers[offset].get(root).key = 0;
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
  // Fan out from the selected card, including when it is a cousin or a
  // repeated ancestor. The family data and generation numbers never change.
  const focus=layers[generation]?.get(id) ?? layers[depth.get(id)].get(id);
  focus.branch=0;
  for(let g=focus.g;g<layers.length;g++){
    for(const v of layers[g].values()){
      if(v.branch===undefined)continue;
      v.parents.forEach((p,i)=>{
        const side=v.parents.length===1 ? 0 : i===0 ? -1 : 1;
        const key=v.branch+side/2**(p.g-focus.g);
        if(p.branch===undefined || Math.abs(key)<Math.abs(p.branch))p.branch=key;
      });
    }
  }
  // Keep descendants together even if their co-parents come from the
  // other end of the tree.
  focus.descendant=true;
  for(let g=focus.g;g>0;g--){
    for(const v of layers[g].values())if(v.descendant){
      for(const child of v.children)child.descendant=true;
    }
  }
  const primary=new Map();
  let min=0,max=0;
  // Work outwards from the selected generation, then put children in the
  // same left-to-right order as their parents.
  const orderOfRows=[...layers.slice(focus.g),...layers.slice(0,focus.g).reverse()];
  for (const row of orderOfRows) {
    const g=row.values().next().value.g, offset=g-focus.g;
    const remaining=new Set(row.keys());
    const groups=[];
    for (const v of row.values()) {
      if (!remaining.has(v.id)) continue;
      const group=[v];
      remaining.delete(v.id);
      for (const n of group) {
        for (const id of partners(people[n.id])) if (remaining.delete(id)) group.push(row.get(id));
      }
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
      const anchors=group.filter(n=>n.branch!==undefined);
      if(anchors.length>1 && anchors[0].branch>anchors.at(-1).branch)group.reverse();
      const fallback=mean(group.map(order));
      const descendants=offset<0?group.filter(n=>n.descendant):[];
      const preferred=descendants.length ? descendants : group;
      const attached=preferred.flatMap(n=>offset<0?n.parents:n.children).filter(n=>n.x!==undefined);
      const target=attached.length ? mean(attached.map(n=>n.x)) : null;
      // Each ancestor pair stays together in the centre. Collateral
      // families occupy the wings, ordered by their closest generation.
      const side=Math.sign(target)||Math.sign(fallback)||1;
      const key=anchors.length ? mean(anchors.map(n=>n.branch)) :
        (descendants.length ? target : side*100000+(target??fallback*10000));
      groups.push({group,key,target});
    }
    groups.sort((a,b)=>a.key-b.key);
    let cursor=0;
    for (const {group} of groups) {
      for (const node of group) {
        // On desktop, leave enough room for two grandparents over each
        // parent. On a phone the parents fit together at the initial zoom.
        const both=focus.parents.length===2 && focus.parents.includes(node);
        if(wide && both && node===focus.parents[1])cursor+=W+GROUP_GAP;
        node.x=cursor;
        cursor+=W+GAP;
      }
      cursor+=GROUP_GAP-GAP;
    }
    const direct=[...row.values()].filter(n=>n.branch!==undefined);
    const left=direct.filter(n=>n.branch<0),right=direct.filter(n=>n.branch>0);
    const aligned=groups.filter(q=>q.target!==null);
    let centre=left.length&&right.length ?
      (Math.max(...left.map(n=>n.x))+Math.min(...right.map(n=>n.x)))/2 :
      direct.length ? mean(direct.map(n=>n.x)) :
      aligned.length ? mean(aligned.map(q=>mean(q.group.map(n=>n.x))-q.target)) : cursor/2;
    if(offset<0){
      const family=[...row.values()].filter(n=>n.descendant);
      const line=family.filter(n=>n.key!==undefined);
      const span=Math.max(...family.map(n=>n.x))-Math.min(...family.map(n=>n.x));
      const children=span>3*(W+GROUP_GAP) && line.length ? line : family;
      if(children.length)centre=mean(children.map(c=>c.x-mean(c.parents.map(p=>p.x))));
    }
    if(offset===2){
      const known=focus.parents.filter(p=>p.parents.length);
      if(known.length)centre=mean(known.map(p=>mean(p.parents.map(q=>q.x))-p.x));
    }
    for(const v of row.values()){
      v.x-=Math.round(centre);
      min=Math.min(min,v.x);
      max=Math.max(max,v.x);
      if(!primary.has(v.id)||v.g<primary.get(v.id).g) primary.set(v.id,v);
    }
  }
  const nodes=layers.flatMap(row=>[...row.values()]);
  // Mark only occurrences on a path up from this card. Count the same
  // person once even if two different generations lead to them.
  const ancestors=new Set();
  for(const node of nodes){
    node.ancestor=node!==focus && node.branch!==undefined;
    if(node.ancestor)ancestors.add(node.id);
  }
  const bound=2400;
  const links=[];
  const connected=new Set();
  for(const v of nodes) {
    v.x+=bound-min; v.y=bound+(layers.length-1-v.g)*STEP;
  }
  // Reflow only the generations above a clicked card. Even during a
  // second click mid-transition, the clicked card keeps its screen position.
  let dx=0,dy=0;
  if(anchor){
    const older=anchor.byCard;
    const fixed=older.get(focus.id+'@'+focus.g);
    const left=fixed.x-focus.x+anchor.nudge;
    for(const v of nodes){
      const prior=older.get(v.id+'@'+v.g);
      if(v.g<=focus.g || !focus.parents.length){
        v.x=prior.x;v.y=prior.y;
      }else{
        v.x+=left;
        v.y=fixed.y-(v.g-focus.g)*STEP-anchor.lift;
      }
    }
    // Grow the scrollable plane as needed but compensate the viewport
    // by exactly the same number of screen pixels.
    dx=Math.ceil(Math.max(0,bound-Math.min(...nodes.map(n=>n.x)))*anchor.scale)/anchor.scale;
    dy=Math.ceil(Math.max(0,bound-Math.min(...nodes.map(n=>n.y)))*anchor.scale)/anchor.scale;
    for(const v of nodes){v.x+=dx;v.y+=dy;}
  }
  const width=Math.max(...nodes.map(n=>n.x))+bound;
  const height=Math.max(...nodes.map(n=>n.y))+bound;
  for(const row of layers){
    // Siblings share a branching point. Separate overlapping family spans
    // into different horizontal lanes, leaving room at the card edges.
    const families=new Map();
    for(const v of row.values()){
      for(const other of partners(people[v.id])){
        const u=row.get(other);
        const pair=edge(v.id,other)+'@'+v.g;
        if(!u||connected.has(pair))continue;
        connected.add(pair);
        links.push({ids:[v.id,other],pair:[v,u],partners:true});
      }
      if(!v.parents.length)continue;
      const key=v.parents.map(p=>p.id).join(':');
      const from=mean(v.parents.map(p=>p.x));
      const f=families.get(key)??{from,left:from,right:from,kids:[]};
      f.left=Math.min(f.left,v.x);
      f.right=Math.max(f.right,v.x);
      f.kids.push(v);
      families.set(key,f);
    }
    const lanes=[];
    for(const f of [...families.values()].sort((a,b)=>a.left-b.left)){
      let lane=lanes.findIndex(end=>end+16<f.left);
      if(lane===-1)lane=lanes.length;
      f.lane=lane;
      lanes[lane]=f.right;
    }
    for(const f of families.values()){
      for(const v of f.kids){
        const {parents,id}=v;
        const delta=f.lane-(lanes.length-1)/2;
        const lane=delta*Math.min(12,(STEP-H-32)/Math.max(1,lanes.length-1));
        const depth=v.branch===undefined ? null : v.g-focus.g;
        links.push({ids:[id,...parents.map(n=>n.id)],child:v,depth,lane,
          possible:/Probable|lead/.test(people[id].t)||parents.some(n=>people[n.id].t==='Probable link')});
      }
    }
  }
  for(const link of links)Object.assign(link,geometry(link));
  return {focus,nodes,links,primary,ancestors,ancestorCount:ancestors.size,width,height,dx,dy};
}
