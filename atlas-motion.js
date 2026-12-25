import {birthProgress} from './timeline.js?v=3';

// Progress is a pure function of the shared timeline position. Rebuilding
// the projection, pausing and scrubbing backwards all use the same frame.
export const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const person='<svg viewBox="0 0 20 20"><circle cx="10" cy="6" r="4"/><path d="M3 18v-2a7 5 0 0 1 14 0v2Z"/></svg>';
const heart='<svg viewBox="0 0 24 24"><path d="M12 21 3.6 12.5C-2 6 6.3-.8 12 5.7 17.7-.8 26 6 20.4 12.5Z"/></svg>';
const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=p=>p*p*(3-2*p);
let updates=[];
export function showPhase(phase){
  for(const update of updates)update(reduced.matches?1:phase);
}

function drawRoute([x,y],[u,v],count){
  const dx=u-x,dy=v-y,length=Math.hypot(dx,dy);
  if(length<46)return;
  const bend=Math.min(.22,110/length);
  const cx=(x+u)/2-dy*bend,cy=(y+v)/2+dx*bend;
  const line='M'+x+' '+y+' Q'+cx+' '+cy+' '+u+' '+v;
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const arrow='translate('+((x+u+2*cx)/4)+' '+((y+v+2*cy)/4)+') rotate('+angle+')';
  const group=document.createElementNS('http://www.w3.org/2000/svg','g');
  group.innerHTML='<path d="'+line+'" stroke="#fffef9" stroke-width="5"/>'+
    '<path d="'+line+'" stroke="#bd754b" stroke-dasharray="4 6" stroke-width="2"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="5" stroke="#fffef9" fill="#a44821"/>'+
    '<path d="M-6-6 7 0-6 6-3 0Z" fill="#a44821" stroke="#fffef9" stroke-width="1.5" transform="'+arrow+'"/>'+
    '<path d="'+line+'" stroke="#ae4b20" stroke-width="3" pathLength="1" stroke-dasharray="1 1"/>';
  document.getElementById('trails').append(group);
  const trail=group.lastElementChild;
  updates.push(p=>trail.setAttribute('stroke-dashoffset',1-p));
  for(let i=0;i<count;i++){
    const token=document.createElement('i');
    token.innerHTML=person;
    document.getElementById('travellers').append(token);
    // Keep people who share endpoints a little apart during the journey.
    const spacing=Math.min(.21,44/length);
    updates.push(p=>{
      const t=p+Math.sin(Math.PI*p)*spacing*((count-1)/2-i),s=1-t;
      const a=s*s*x+2*s*t*cx+t*t*u,b=s*s*y+2*s*t*cy+t*t*v;
      const opacity=clamp(Math.min(p,1-p)*15);
      token.style.transform='translate3d('+a+'px,'+b+'px,0) scale('+(.6+.4*opacity)+')';
      token.style.opacity=opacity;
    });
  }
}

function badge(g,n,moved){
  const el=document.createElement('i');
  el.className=moved?'new-place':'new-person';
  el.setAttribute('aria-hidden','true');
  el.innerHTML=person+(moved?'':'+'+n);
  g.pin.append(el);
  updates.push(p=>{
    const k=smooth(clamp((p-(moved?.72:.52))/(moved?.28:.46)));
    el.style.transform='scale('+k+')';el.style.opacity=k;
  });
}
function bubbles(g,n){
  // Two simultaneous births get two individual bubbles, even within one
  // cluster. For larger groups a count keeps nearby place names readable.
  const edge=g.pin.classList.contains('near-top');
  const side=g.x>g.pin.parentElement.clientWidth-60?-1:1;
  const count=n>2?1:n;
  for(let i=0;i<count;i++){
    const el=document.createElement('i');
    el.className='birth-bubble';el.setAttribute('aria-hidden','true');
    el.innerHTML=heart+(n>2?'+'+n:'');
    g.pin.append(el);
    updates.push(p=>{
      const k=birthProgress(p),rise=smooth(k);
      const size=Math.sqrt(k)*(1+.18*Math.sin(k*Math.PI));
      const x=(count===2?(i-.5)*30:0)*side*rise;
      const y=(edge?1:-1)*(10+26*rise+Math.sin(Math.PI*k)*8);
      el.style.transform='translate(-50%,-50%) translate('+x+'px,'+y+'px) scale('+size+')';
      el.style.opacity=clamp(k*5);
    });
  }
}
export function paintMotion({moves,arrivals},groups,project,phase){
  updates=[];
  document.getElementById('travellers').replaceChildren();
  document.getElementById('trails').replaceChildren();
  const routes=new Map(),newcomers=new Map(),destinations=new Set();
  const groupFor=area=>groups.find(g=>g.names.includes(area));
  for(const {from,to} of moves){
    const key=from.area+'→'+to.area;
    if(!routes.has(key))routes.set(key,{from:project(from.area),to:project(to.area),count:0});
    routes.get(key).count++;
    const g=groupFor(to.area);
    if(g)destinations.add(g);
  }
  for(const {to,birth} of arrivals){
    const g=groupFor(to.area);
    if(!g)continue;
    if(!newcomers.has(g))newcomers.set(g,{born:0,other:0});
    newcomers.get(g)[birth?'born':'other']++;
  }
  for(const route of routes.values())drawRoute(route.from,route.to,route.count);
  for(const [g,{born,other}] of newcomers){
    if(born)bubbles(g,born);
    if(other)badge(g,other,false);
    if(g.n===born+other)updates.push(p=>{
      const k=smooth(clamp((p-.54)/.46));
      g.pin.firstChild.style.transform='scale('+(.45+.55*k)+')';
      g.pin.firstChild.style.opacity=.28+.72*k;
    });
  }
  for(const g of destinations){
    g.pin.classList.add('destination');
    if(!newcomers.has(g))badge(g,0,true);
    updates.push(p=>g.pin.firstChild.style.transform='scale('+(1+.17*Math.sin(Math.PI*clamp((p-.8)*5)))+')');
  }
  showPhase(phase);
}
