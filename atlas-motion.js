// All effects belong to one calendar year. Reproject on pan/zoom using
// the original clock so a redraw never starts another trip.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const icon='<svg viewBox="0 0 20 20"><circle cx="10" cy="6" r="4"/><path d="M3 18v-2a7 5 0 0 1 14 0v2Z"/></svg>';
let started=-Infinity,rate=1;
reduced.addEventListener('change',event=>{
  if(!event.matches)return;
  started=-Infinity;
  for(const animation of document.getElementById('surface').getAnimations({subtree:true}))animation.cancel();
});
export function startMotion(speed){
  started=matchMedia(reduced.media).matches?-Infinity:performance.now();
  rate=speed;
}

function animate(el,frames,delay,duration){
  const elapsed=performance.now()-started;
  if(reduced.matches||rate>2||elapsed>=(delay+duration)/rate||!el.animate)return;
  el.animate(frames,{delay:delay/rate-elapsed,duration:duration/rate,fill:'backwards',easing:'ease-in-out'});
}

function journey(path,people){
  const [x,y,cx,cy,u,v]=path;
  const frames=[];
  for(let i=0;i<=30;i++){
    const t=i/30,s=1-t;
    const a=s*s*x+2*s*t*cx+t*t*u,b=s*s*y+2*s*t*cy+t*t*v;
    frames.push({transform:'translate('+a+'px,'+b+'px)',opacity:Math.min(1,i/2,(30-i)/3)});
  }
  const layer=document.getElementById('travellers');
  for(let i=0;i<people;i++){
    const token=document.createElement('i');
    token.innerHTML=icon;
    layer.append(token);
    animate(token,frames,80+i*210,1450);
  }
}

function drawRoute([x,y],[u,v],count){
  const dx=u-x,dy=v-y,length=Math.hypot(dx,dy);
  // At small scales the endpoints may lie inside the same pin.
  if(length<46)return '';
  const bend=Math.min(.22,110/length);
  const cx=(x+u)/2-dy*bend,cy=(y+v)/2+dx*bend;
  const line='M'+x+' '+y+' Q'+cx+' '+cy+' '+u+' '+v;
  journey([x,y,cx,cy,u,v],count);
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const arrow='translate('+((x+u+2*cx)/4)+' '+((y+v+2*cy)/4)+') rotate('+angle+')';
  return '<path d="'+line+'" stroke="#fffef9" stroke-width="5"/>'+
    '<path d="'+line+'" stroke="#b35225" stroke-dasharray="5 5" stroke-width="2.5"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="5" stroke="#fffef9" fill="#a44821"/>'+
    '<path d="M-6-6 7 0-6 6-3 0Z" fill="#a44821" stroke="#fffef9" stroke-width="1.5" transform="'+arrow+'"/>';
}

function badge(g,n,moved,index){
  const el=document.createElement('i');
  el.className=moved?'new-place':'new-person';
  el.setAttribute('aria-hidden','true');
  el.innerHTML=icon+(moved?'':'+'+n);
  g.pin.append(el);
  const delay=moved?0:Math.min(index*65,350);
  animate(el,[
    {transform:'translateY(8px) scale(.2)',opacity:0},
    {transform:'translateY(-6px) scale(1.14)',opacity:1,offset:.6},
    {transform:'translateY(0) scale(1)',opacity:1}
  ],delay,500);
  const b=g.pin.firstChild;
  animate(b,[{transform:'scale('+(n===g.n&&!moved?0:1)+')'},{transform:'scale(1.14)'},{transform:'scale(1)'}],delay,480);
}

export function paintMotion({moves,arrivals},groups,project){
  document.getElementById('travellers').replaceChildren();
  const routes=new Map(),newcomers=new Map(),destinations=new Set();
  const groupFor=area=>groups.find(g=>g.names.includes(area));
  for(const {from,to} of moves){
    const key=from.area+'→'+to.area;
    if(!routes.has(key))routes.set(key,{from:project(from.area),to:project(to.area),count:0});
    routes.get(key).count++;
    const g=groupFor(to.area);
    if(g)destinations.add(g);
  }
  for(const {to} of arrivals){
    const g=groupFor(to.area);
    if(g)newcomers.set(g,(newcomers.get(g)||0)+1);
  }
  let paths='';
  for(const route of routes.values())paths+=drawRoute(route.from,route.to,route.count);
  document.getElementById('trails').innerHTML=paths;
  let index=0;
  for(const [g,n] of newcomers)badge(g,n,false,index++);
  for(const g of destinations){
    g.pin.classList.add('destination');
    if(!newcomers.has(g))badge(g,0,true,0);
    animate(g.pin.firstChild,[{transform:'scale(1)'},{transform:'scale(1.19)'},{transform:'scale(1)'}],1460,480);
  }
}
