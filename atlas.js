import {placeLabel,copyLink} from './places.js';
import {record,locationAt,visibleIn,changesAt,intervalAt} from './timeline.js?v=3';
import {showPhase,paintMotion,reduced} from './atlas-motion.js?v=3';
import {setupViewer} from './viewer.js';
import {extendFamily} from './descendants.js';
import {fitDialogs} from './mobile.js';
const $=id=>document.getElementById(id);
const nb=()=>document.documentElement.lang==='nb';
const t=(no,en)=>nb()?no:en;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ø','o').replaceAll('æ','ae');
const total=n=>n+t(n===1?' person':' personer',n===1?' person':' people');
const surface=$('surface'),canvas=$('land'),ctx=canvas.getContext('2d');
const params=new URLSearchParams(location.search);
const firstChoice=location.hash.slice(1);
let chosen,db,records,places,outline,translation;
let year=1801,first,last,all=false,timer=null,speed=1,selection=null,others=false;
let matches=[],unplaced=[],groups=[],frame=0,width=0,height=0,scale=1,base=1,tx=0,ty=0;
let changes=changesAt([],Infinity),moveYears=[],skipYear;
let spotlight=null,framed=false,viewer;
let phase=1,finish=0,previous=0;
const scopeKey='hafreager.map.scope';
function scopeLabel(){
  const labels={main:t('Hovedtre','Main tree'),ancestors:t('Mine aner','Ancestors'),
    close:t('Nær familie','Close family'),descendants:t('Etterkommere','Descendants'),everyone:t('Alle','Everyone')};
  const sel=$('scope');
  $('scope-title').textContent=labels[sel.value];
  sel.title=sel.selectedOptions[0].textContent+' · '+viewer.name;
}
function setScope(){
  const selected=$('scope').value;
  for(const r of records){
    const rel=viewer.relation(r.id);
    r.inScope=selected==='main'||selected==='everyone'||
      selected==='ancestors'&&rel.kind==='ancestor'||
      selected==='descendants'&&rel.kind==='descendant'||
      selected==='close'&&(['self','partner','sibling'].includes(rel.kind)||
        ['ancestor','descendant'].includes(rel.kind)&&rel.up+rel.down<=2);
  }
  scopeLabel();
}
const duration=3000;
function kin(r){
  const rel=viewer.relation(r.id);
  let label=rel.label;
  if(rel.kind==='cousin'&&rel.up>rel.down){
    const pivot=rel.path[rel.gap];
    label=rel.label.split(' · ')[0]+t(' av ',' of ')+db[pivot].n+' ('+
      viewer.relation(pivot).label.toLowerCase()+')'+(rel.half?t(' · via halvsøsken',' · through half-siblings'):'');
  }
  return label+(rel.uncertain?t(' · Usikker forbindelse',' · Tentative connection'):'');
}
const mobile=()=>getComputedStyle($('toggle')).display!=='none';
function openList(value){
  $('panel').classList.toggle('open',value&&mobile());
  $('toggle').setAttribute('aria-expanded',String(value&&mobile()));
  if(value)pause();
}
function linkTo(id){return './?lang='+t('nb','en')+'#'+id}
function updateURL(){
  const u=new URL(location.href);
  u.searchParams.set('year',all?'all':year);
  if(!all&&phase<1)u.searchParams.set('phase',phase.toFixed(5));
  else u.searchParams.delete('phase');
  if($('scope').value!=='main'||params.has('scope'))u.searchParams.set('scope',$('scope').value);
  else u.searchParams.delete('scope');
  if(u.href!==location.href)history.replaceState({},'',u);
}
function setPlayback(){
  $('play').setAttribute('aria-label',timer?t('Pause','Pause'):t('Spill av','Play'));
  $('play').title=$('play').getAttribute('aria-label');
  $('symbol').setAttribute('d',timer?'M5 4h5v16H5zm9 0h5v16h-5Z':'M6 3l14 9L6 21Z');
}
function pause(){
  if(timer){cancelAnimationFrame(timer);timer=null;updateURL()}
  setPlayback();
}
function progress(){
  const time=year-1+phase;
  $('year').value=time;
  $('year').style.setProperty('--progress',100*(time-first)/(last-first)+'%');
  $('phase').value=phase;
  $('phase').style.setProperty('--progress',100*phase+'%');
  const label=phase===1?String(year):year-1+' → '+year+' · '+Math.round(phase*100)+'%';
  for(const id of ['year','phase'])$(id).setAttribute('aria-valuetext',label);
  showPhase(phase);
}
// One clock drives the global ruler, local scrubber, travellers and births.
// Rebuild the annual data only on crossing a boundary.
function seek(time){
  const next=intervalAt(time,first,last);
  phase=next.phase;
  if(year!==next.year||all){
    resetFocus();
    all=false;year=next.year;selection=null;
    render();
  }else progress();
}
function advance(now){
  const elapsed=Math.max(0,now-previous);
  previous=now;
  const time=Math.min(finish,year-1+phase+elapsed*speed/duration);
  seek(time);
  if(time>=finish)pause();
  else timer=requestAnimationFrame(advance);
}
function run(until){
  finish=until;
  previous=performance.now();
  timer=requestAnimationFrame(advance);
  setPlayback();
}
function play(){
  if(timer){pause();return}
  openList(false);
  if(year===last&&phase===1){year=first;phase=1}
  resetFocus();all=false;selection=null;others=false;
  render();run(last);
}
function previewYear(){
  if(reduced.matches||year<=first||!(changes.moves.length||changes.arrivals.length))return;
  phase=0;progress();run(year);
}
function changeYear(value,overview=false,preview=true){
  pause();resetFocus();
  all=overview;phase=1;
  year=Math.max(first,Math.min(last,+value));
  selection=null;
  render();updateURL();
  if(preview&&!all)previewYear();
}
function resetFilter(){
  selection=null;others=false;$('query').value='';
}
function project(area){
  const [x,y]=places.areas[area];
  return [x*scale+tx,y*scale+ty];
}
function routeLength({from,to}){
  const [x,y]=places.areas[from.area],[u,v]=places.areas[to.area];
  return Math.hypot(x-u,y-v);
}
// Only a deliberate jump or an individual replay adjusts the camera.
// Continuous playback, the year slider and annual steps never pan the map.
function resetFocus(){
  spotlight=null;
  if(framed)fit();
  framed=false;
}
function frameEvent({from,to}){
  const [x,y]=places.areas[from?.area||to.area],[u,v]=places.areas[to.area];
  const w=width-2*Math.min(width*.24,87),h=height-2*Math.min(height*.24,90);
  scale=Math.max(base,Math.min(54*base,w/(Math.abs(x-u)||1),h/(Math.abs(y-v)||1),from?Infinity:5));
  tx=width/2-(x+u)*scale/2;ty=height/2-(y+v)*scale/2;
  framed=true;
  schedule();
}
function jump(){
  changeYear(skipYear);
  const m=changes.moves[0];
  if(!m)return;
  const outside=([x,y])=>x<25||y<30||x>width-25||y>height-30;
  if(routeLength(m)*scale<95||outside(project(m.from.area))||outside(project(m.to.area)))frameEvent(m);
}
function effects(){
  if(!spotlight)return changes;
  return {moves:changes.moves.filter(m=>m.r===spotlight),arrivals:changes.arrivals.filter(m=>m.r===spotlight)};
}
function activity(){
  const {moves,arrivals}=effects();
  const n=arrivals.length;
  const births=arrivals.filter(e=>e.birth).length;
  const newPeople=births&&births===n?n+t(n===1?' fødsel':' fødsler',n===1?' birth':' births'):
    n+t(n===1?' ny på kartet':' nye på kartet',' new on the map');
  const story=$('story');
  story.classList.toggle('moving',!!moves.length);
  if(moves.length){
    const {from,to}=moves[0];
    const same=moves.every(m=>m.from.area===from.area&&m.to.area===to.area);
    const who=moves.length===1?moves[0].r.p.n:same&&moves.length===2?moves.map(m=>m.r.p.n.split(' ')[0]).join(t(' og ',' and ')):
      moves.length+t(' stedsskifter',' place changes');
    $('headline').textContent=who+(n?' · '+(births===n?newPeople:n+t(n===1?' ny':' nye',' new')):'');
    const date=y=>same&&y?'<time> '+y+'</time>':'';
    $('detail').innerHTML=esc(from.area)+date(from.year)+' → '+esc(to.area)+date(year);
    $('detail').classList.toggle('long',from.area.length+to.area.length>12);
  }else if(n){
    $('headline').textContent=n===1?arrivals[0].r.p.n:newPeople;
    const areas=[...new Set(arrivals.map(a=>a.to.area))];
    $('detail').textContent=n===1?newPeople+' · '+areas[0]:areas.length<=2?areas.join(t(' og ',' and ')):
      areas.length+t(' steder · Se navn',' places · See names');
  }
  story.hidden=!moves.length&&!n;
  // Selecting the next year with a route should keep an active name filter.
  const candidates=moveYears.filter(m=>m.records.some(r=>r.inFilter));
  const next=candidates.find(m=>m.year>year);
  skipYear=(next||candidates[0])?.year;
  $('skip').hidden=!skipYear||skipYear===year;
  $('skip-label').textContent=next?t('Neste stedsskifte','Next place change'):t('Første stedsskifte','First place change');
  $('skip-year').textContent=skipYear||'';
  $('activity').hidden=all||story.hidden&&$('skip').hidden;
  $('view').classList.toggle('overview',$('activity').hidden);
}
function showChanges(){
  pause();
  $('change-year').textContent=t('På kartet i ','On the map in ')+year;
  const {moves,arrivals}=changes;
  function evidence(r,event){
    const item=r.p.src.find(s=>s[2]===event.key);
    const label=esc(placeLabel(event,nb()));
    return item?'<a target="_blank" rel="noopener" href="'+esc(copyLink(item[1],nb()))+'">'+label+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg></a>':label;
  }
  function entries(events){
    return events.map(({r,from,to,birth})=>'<div class="event"><a href="'+linkTo(r.id)+'">'+esc(r.p.n)+' ›</a>'+
      '<button data-person="'+r.id+'" aria-label="'+t('Vis på kartet','Show on map')+' · '+esc(r.p.n)+'">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>'+
      t('Vis på kartet','Show on map')+'</button><small class="kin">'+esc(kin(r))+'</small><div>'+(from?evidence(r,from):'')+evidence(r,birth||to)+'</div></div>').join('');
  }
  let text='';
  if(moves.length)text+='<h3>'+t('Nytt sted i kildene','New recorded place')+'</h3><p>'+
    t('Buen knytter sammen to oppføringer. Selve flyttingen kan ha skjedd tidligere, og reiseruten er ukjent.',
      'The arc links two records. The move may have happened earlier and the route is unknown.')+'</p>'+entries(moves);
  const births=arrivals.filter(e=>e.birth),newcomers=arrivals.filter(e=>!e.birth);
  if(births.length)text+='<h3>'+t('Født i ','Born in ')+year+'</h3>'+entries(births);
  if(newcomers.length)text+='<h3>'+t('Nye på kartet','New on the map')+'</h3><p>'+
    t('Første år vi kan plassere personen på kartet. Det kan være senere enn fødselsåret.',
      'The first year we can place someone on the map. This can be later than their birth year.')+'</p>'+entries(newcomers);
  $('events').innerHTML=text;
  for(const btn of $('events').querySelectorAll('[data-person]')){
    btn.onclick=()=>{
      const event=[...moves,...arrivals].find(e=>e.r.id===btn.dataset.person);
      $('changes').close();
      spotlight=event.r;
      selection=null;others=false;
      frameEvent(event);render();previewYear();
    };
  }
  $('changes').showModal();
  $('changes').scrollTop=0;
}
function panel(keepPosition=false){
  const title=selection?selection[0]+(selection.length>1?' +'+(selection.length-1)+t(' steder',' more places'):''):t('Hele Norge','All Norway');
  const displayed=selection?matches.filter(r=>selection.includes(r.loc.area)):matches;
  const list=others?unplaced:displayed;
  const date=all?t('Alle år','All years'):String(year);
  const query=$('query').value.trim();
  const scopeCount=records.filter(r=>r.inFilter).length;
  $('mobile-label').textContent=(query?'«'+query+'» · ':selection?title+' · ':'')+total(list.length)+
    (others?t(' uten punkt',' without a location'):t(' på kartet',' mapped'))+'  ·  '+t('Vis liste','View list');
  if($('panel').classList.contains('open'))$('mobile-label').textContent=t('Tilbake til kartet','Back to the map');
  $('strap').textContent=date+'  /  '+t('Slektssteder','Family places');
  $('heading-name').textContent=title;
  $('summary').textContent=total(displayed.length)+t(' på kartet. ',' mapped. ')+
    (selection?t('Velg et navn for å åpne treet.','Select a name to open the tree.'):
    t('Siste kjente bosted, fødested eller hjemsted.','Last recorded home, birthplace or origin.'));
  if($('scope').value!=='main')$('summary').textContent=viewer.name+' · '+$('scope').selectedOptions[0].textContent+' · '+total(displayed.length)+t(' på kartet',' mapped');
  if(!scopeCount&&!query){
    const msg=t('Ingen i denne gruppen er registrert for ','Nobody in this group is recorded for ')+viewer.name;
    $('summary').textContent=msg;
    if(!$('panel').classList.contains('open'))$('mobile-label').textContent=t('Ingen i denne gruppen · Vis liste','Nobody in this group · View list');
  }
  $('mapped').textContent=t('På kartet','Mapped')+' '+displayed.length;
  $('unmapped').textContent=t('Uten punkt','No point')+' '+unplaced.length;
  $('mapped').setAttribute('aria-pressed',String(!others));
  $('unmapped').setAttribute('aria-pressed',String(others));
  if(!$('panel').classList.contains('open')&&mobile())return;
  const prev=$('rows').scrollTop;
  let text=selection?'<button class="reset" id="see-all">← '+t('Hele Norge','All Norway')+'</button>':'';
  const moves=new Set(changes.moves.map(m=>m.r)),arrivals=new Set(changes.arrivals.map(m=>m.r));
  function priority(r){return r===spotlight?4:r.id===chosen?3:moves.has(r)?2:arrivals.has(r)?1:0}
  const sorted=[...list].sort((a,b)=>priority(b)-priority(a)||
    (a.loc?.area||'').localeCompare(b.loc?.area||'','nb')||a.p.n.localeCompare(b.p.n,'nb'));
  let heading='';
  for(const r of sorted){
    const e=r.loc,p=r.p;
    const area=r.id===chosen?t('Fra treet','From the tree'):moves.has(r)?t('Nytt sted i kildene','New recorded place'):
      arrivals.has(r)?t('Nye på kartet','New on the map'):e?.area||t('Uten kartpunkt','No map point');
    if(area!==heading){
      text+='<h3>'+esc(area)+'</h3>';
      heading=area;
    }
    const item=e?p.src.find(s=>s[2]===e.key):null;
    const caution=p.t==='Single-source lead'?t('Én kilde','One source'):p.t==='Probable link'?t('Sannsynlig','Probable'):'';
    text+='<div class="member'+(r.id===chosen?' chosen':'')+'"><a href="'+linkTo(r.id)+'"><strong>'+esc(p.n)+' ›</strong>'+
      '<span class="kin">'+esc(kin(r))+'</span><span>'+esc(placeLabel(e,nb()))+'</span><small>'+esc([nb()?translation[r.id].y:p.y,caution].filter(Boolean).join(' · '))+'</small></a>'+
      (item?'<a class="record" href="'+esc(copyLink(item[1],nb()))+'" target="_blank" rel="noopener" aria-label="'+t('Kilde for ','Source for ')+esc(p.n)+'">'+t('Kilde','Source')+'</a>':'')+'</div>';
  }
  if(!list.length)text+='<p>'+t('Ingen treff. Prøv et annet år eller «Alle år».','No matches. Try another year or All years.')+'</p>';
  $('rows').innerHTML=text;
  $('rows').scrollTop=timer||keepPosition?prev:0;
  if($('see-all'))$('see-all').onclick=()=>{selection=null;paintPins();panel()};
}
function render(keepPosition=false){
  const when=all?Infinity:year;
  const words=fold($('query').value.trim()).split(/\s+/);
  matches=[];unplaced=[];
  for(const r of records){
    r.inFilter=r.inScope&&($('scope').value!=='main'||!r.p.extra||r.id===chosen||+r.id===viewer.id||words[0])&&words.every(w=>r.search.includes(w));
    if(!r.inFilter||!visibleIn(r,when))continue;
    r.loc=locationAt(r,when);
    (r.loc?.area?matches:unplaced).push(r);
  }
  if(!matches.length&&unplaced.length)others=true;
  else if(!unplaced.length)others=false;
  changes=changesAt(matches,when);
  changes.moves.sort((a,b)=>routeLength(b)-routeLength(a));
  activity();
  $('tree').href=linkTo(chosen||viewer.id);
  $('stamp').textContent=all?t('Alle','All'):year;
  $('since').textContent=year-1;
  $('interval').classList.toggle('single',all||year===first);
  $('phase').disabled=all||year===first;
  progress();
  $('dated').setAttribute('aria-pressed',String(!all));
  $('every').setAttribute('aria-pressed',String(all));
  $('prev').disabled=!all&&year===first;
  $('next').disabled=!all&&year===last;
  panel(keepPosition);paintPins();
}
// Coordinates are kilometre offsets in UTM zone 33. Draw local coastline
// paths only when the camera changes. Annual playback updates the pins.
function fit(){
  const left=12,right=12,top=height<360?9:24,btm=height<360?8:26;
  const w=width-left-right,h=height-top-btm;
  scale=base=Math.min(w/1190,h/1470);
  tx=left+w/2-655*scale;ty=top+h/2-816*scale;
  schedule();
}
function resize(){
  const w=surface.clientWidth,h=surface.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2);
  const x=(width/2-tx)/scale,y=(height/2-ty)/scale,z=scale/base;
  width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  fit();
  if(z>1.01){scale=base*z;tx=width/2-x*scale;ty=height/2-y*scale}
  if(!mobile())openList(false);
  if(records)panel(true);
}
function schedule(){
  if(!frame)frame=requestAnimationFrame(draw);
}
function draw(){
  frame=0;
  if(!outline)return;
  const ratio=canvas.width/width;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,width,height);
  ctx.save();ctx.translate(tx,ty);ctx.scale(scale,scale);ctx.lineJoin='round';
  for(const [region,fill,line] of [['land','#e6ece5','#bdcec0'],['norway','#fffcef','#93b1a6'],['lakes','#dbeaec',null]]){
    ctx.fillStyle=fill;ctx.fill(outline[region],'evenodd');
    if(line){ctx.strokeStyle=line;ctx.lineWidth=(region==='land'?.7:.95)/scale;ctx.stroke(outline[region])}
  }
  ctx.restore();
  function label(name,x,y){
    const a=x*scale+tx,b=y*scale+ty;
    const pad=ctx.measureText(name).width/2+5;
    if(a>pad&&a<width-pad&&b>17&&b<height-6&&height>310)ctx.fillText(name,a,b);
  }
  ctx.textAlign='center';ctx.fillStyle='#668587';ctx.font='italic 15px Georgia,serif';
  for(const [name,x,y]of [[t('Norskehavet','Norwegian Sea'),220,690],[t('Nordsjøen','North Sea'),-35,1440],[t('Barentshavet','Barents Sea'),920,5]]){
    label(name,x,y);
  }
  ctx.fillStyle='#869c8f';ctx.font='11px sans-serif';
  for(const [name,x,y] of [[t('S V E R I G E','S W E D E N'),673,1010],['F I N L A N D',1010,690],[t('D A N M A R K','D E N M A R K'),360,1710]]){
    label(name,x,y);
  }
  paintPins();
}
function zoom(factor,x=width/2,y=height/2,dx=0,dy=0){
  framed=false;
  const next=Math.max(base,Math.min(base*54,scale*factor));
  tx=x+dx-(x-tx)*next/scale;ty=y+dy-(y-ty)*next/scale;scale=next;
  tx=Math.min(width*.85-120*scale,Math.max(width*.15-1220*scale,tx));
  ty=Math.min(height*.85-90*scale,Math.max(height*.15-1545*scale,ty));
  schedule();
}
function paintPins(){
  if(!width||!records)return;
  const points=new Map();
  for(const r of matches){
    const area=r.loc.area;
    if(!points.has(area)){
      const [x,y]=project(area);
      points.set(area,{area,x,y,n:0,picked:false});
    }
    const p=points.get(area);p.n++;
    if(r.id===chosen)p.picked=true;
  }
  groups=[];
  for(const p of [...points.values()].sort((a,b)=>b.n-a.n)){
    if(p.x<-8||p.x>width+8||p.y<-8||p.y>height+8)continue;
    const x=Math.min(width-23,Math.max(23,p.x)),y=Math.min(height-23,Math.max(23,p.y));
    const near=groups.find(g=>Math.hypot(g.x-x,g.y-y)<49);
    if(near){near.names.push(p.area);near.n+=p.n;near.picked ||=p.picked}
    else groups.push({x,y,n:p.n,names:[p.area],picked:p.picked});
  }
  const births=effects().arrivals.filter(a=>a.birth);
  const cover=groups.map(g=>{
    const born=births.some(a=>g.names.includes(a.to.area));
    return [g.x-23,g.y-(born&&g.y>=60?54:23),g.x+23,g.y+(born&&g.y<60?54:23)];
  });
  const origin=surface.getBoundingClientRect();
  for(const id of ['control','modes']){
    const r=$(id).getBoundingClientRect();
    cover.push([r.x-origin.x-5,r.y-origin.y-5,r.right-origin.x+5,r.bottom-origin.y+5]);
  }
  const fits=([x,y,r,b])=>x>=5&&y>3&&r<width-5&&b<height-3&&cover.every(([a,c,d,e])=>x>d||y>e||r<a||b<c);
  const fragment=document.createDocumentFragment();
  const focus=document.activeElement?.closest('.pin')?.dataset.area;
  const events=effects();
  const destinations=events.moves.map(m=>m.to.area);
  if(spotlight)destinations.push(spotlight.loc.area);
  groups.forEach(g=>{
    const destination=destinations.find(area=>g.names.includes(area));
    if(destination)g.names=[destination,...g.names.filter(area=>area!==destination)];
    const pin=document.createElement('button');
    g.pin=pin;
    const picked=selection?g.names.some(s=>selection.includes(s)):g.picked;
    pin.className='pin'+(picked?' active':'');
    pin.classList.toggle('near-top',g.y<60);pin.classList.toggle('near-right',g.x>width-64);
    pin.setAttribute('aria-pressed',String(picked));
    pin.dataset.area=g.names[0];
    const label=g.names[0]+(g.names.length>1?' +'+(g.names.length-1):'');
    pin.title=g.names.join(', ')+' · '+total(g.n);
    pin.setAttribute('aria-label',pin.title);
    pin.style.left=g.x+'px';pin.style.top=g.y+'px';
    const size=Math.min(45,26+Math.log2(g.n)*3);
    pin.innerHTML='<b style="width:'+size+'px;height:'+size+'px">'+g.n+'</b>';
    const w=label.length*7.8+4;
    for(const [x,y] of [[27,-10],[-27-w,-10],[-w/2,24],[-w/2,-44]]){
      const rect=[g.x+x,g.y+y,g.x+x+w,g.y+y+20];
      if(!fits(rect))continue;
      const span=document.createElement('span');span.textContent=label;
      span.style.left=(23+x)+'px';span.style.top=(23+y)+'px';
      pin.append(span);cover.push(rect);break;
    }
    pin.onclick=()=>{
      pause();others=false;selection=g.names;
      openList(true);panel();paintPins();
    };
    fragment.append(pin);
  });
  $('pins').replaceChildren(fragment);
  paintMotion(events,groups,project,phase);
  if(focus)Array.from($('pins').children).find(el=>el.dataset.area===focus)?.focus({preventScroll:true});
  $('minus').disabled=scale<=base*1.001;
  $('plus').disabled=scale>=base*53.99;
}
function gestures(){
  const fingers=new Map();
  let lastTouch=null,dragged=false;
  function measure(){
    const [a,b]=fingers.values();if(!a)return null;
    const r=surface.getBoundingClientRect();
    return {x:(b?(a.x+b.x)/2:a.x)-r.left,y:(b?(a.y+b.y)/2:a.y)-r.top,d:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):1};
  }
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    if(!fingers.size)dragged=false;
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    lastTouch=measure();
  });
  surface.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId))return;
    const point=fingers.get(e.pointerId);
    if(!dragged&&fingers.size===1&&Math.hypot(point.x-e.clientX,point.y-e.clientY)<5)return;
    dragged=true;
    surface.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const p=measure();
    zoom(p.d/lastTouch.d,lastTouch.x,lastTouch.y,p.x-lastTouch.x,p.y-lastTouch.y);
    lastTouch=p;
  });
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{
    if(fingers.delete(e.pointerId))lastTouch=measure();
  });
  surface.addEventListener('click',e=>{
    if(dragged&&e.detail){e.preventDefault();e.stopPropagation();return}
    if(!e.target.closest('.pin')){selection=null;panel();paintPins()}
  },true);
  surface.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=surface.getBoundingClientRect();
    zoom(Math.exp(-Math.min(160,Math.max(-160,e.deltaY))*.003),e.clientX-r.x,e.clientY-r.y);
  },{passive:false});
  surface.addEventListener('keydown',e=>{
    const shifts={ArrowUp:[0,70],ArrowDown:[0,-70],ArrowLeft:[70,0],ArrowRight:[-70,0]};
    if(e.key in shifts){e.preventDefault();zoom(1,0,0,...shifts[e.key])}
    if(e.key==='+'||e.key==='=')zoom(1.6);
    if(e.key==='-')zoom(.625);
    if(e.key==='Home')fit();
  });
}
async function load(){
  const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error(path);return r.json()};
  let geometry;
  [db,translation,places,geometry]=await Promise.all([read('./people.json?v=3'),read('./people.nb.json?v=3'),read('./places.json?v=3'),read('./norway.json')]);
  await extendFamily(db,translation,places);
  viewer=setupViewer(db,()=>{pause();selection=null;resetFocus();setScope();render(true)});
  $('viewer').addEventListener('click',pause);
  outline=Object.fromEntries(Object.entries(geometry).map(([k,v])=>[k,new Path2D(v)]));
  const aliases={'5':'Sigrid Marie Hafreager','4':'Nils Jacob Hafreager','7':'Bodil Christensen Nytrøen Høye','10018':'Tante Astrid Aunt','10030':'Lasse'};
  records=Object.entries(db).map(([id,p])=>{
    const r=record(id,p,places.people[id]);
    r.search=fold([p.n,aliases[id],...r.locations.flatMap(e=>[e.place,e.area])].join(' '));
    return r;
  });
  first=Math.min(...records.map(r=>r.first));
  last=Math.max(...records.map(r=>r.last));
  const dates=new Set(records.flatMap(r=>r.dated.map(e=>e.year)));
  moveYears=[...dates].sort((a,b)=>a-b).map(y=>({
    year:y,records:changesAt(records,y).moves.map(m=>m.r)
  })).filter(m=>m.records.length);
  if(db[firstChoice])chosen=firstChoice;
  const r=records.find(p=>p.id===chosen);
  let saved;
  try{saved=localStorage.getItem(scopeKey)}catch{}
  const scope=$('scope');
  scope.value=params.get('scope')||saved||'main';
  if(scope.selectedIndex===-1)scope.value='main';
  setScope();
  if(r&&!r.inScope&&!params.has('scope')){scope.value='main';setScope()}
  scope.onpointerdown=pause;
  scope.onchange=()=>{
    pause();resetFocus();resetFilter();
    try{localStorage.setItem(scopeKey,scope.value)}catch{}
    setScope();render();updateURL();
  };
  if(params.get('year')==='all')all=true;
  else if(params.get('year')&&Number.isFinite(+params.get('year'))){
    ({year,phase}=intervalAt(+params.get('year'),first,last));
    if(year>first&&params.has('phase'))phase=Math.max(0,Math.min(1,+params.get('phase')||0));
  }
  else if(r){
    if(!Number.isFinite(r.first))all=true;
    else if(!visibleIn(r,year)||!locationAt(r,year)?.area)year=r.dated.at(-1)?.year||r.first;
    if(!locationAt(r,year)?.area)all=true;
  }
  if(r&&visibleIn(r,all?Infinity:year)&&!locationAt(r,all?Infinity:year)?.area)others=true;
  $('year').min=first;$('year').max=last;
  const ticks=[first];
  for(let i=Math.ceil((first+50)/100)*100;i<last-50;i+=100)ticks.push(i);
  ticks.push(last);
  $('ticks').innerHTML=ticks.map(y=>'<span style="left:'+100*(y-first)/(last-first)+'%">'+y+'</span>').join('');
  $('play').disabled=false;
  $('play').onclick=play;
  $('prev').onclick=()=>changeYear(year-1);
  $('next').onclick=()=>changeYear(year+1);
  $('year').oninput=e=>{pause();seek(+e.target.value)};
  $('year').onchange=updateURL;
  $('phase').oninput=e=>{pause();phase=+e.target.value;progress()};
  $('phase').onchange=updateURL;
  for(const id of ['year','phase']){
    $(id).addEventListener('pointerdown',pause);
    $(id).onkeydown=e=>{
      if(!['ArrowLeft','ArrowDown','ArrowUp','ArrowRight'].includes(e.key))return;
      e.preventDefault();pause();
      const dir=['ArrowRight','ArrowUp'].includes(e.key)?1:-1;
      if(id==='phase'){phase=Math.max(0,Math.min(1,phase+dir/12));progress()}
      else seek(year-1+phase+dir);
      updateURL();
    };
  }
  $('skip').onclick=jump;
  $('story').onclick=showChanges;
  $('replay').onclick=()=>{$('changes').close();changeYear(year)};
  $('speed').onclick=()=>{
    speed=({1:2,2:5,5:10,10:1})[speed];
    $('speed').textContent=speed+'×';

  };
  $('every').onclick=()=>{resetFilter();changeYear(year,true)};
  $('dated').onclick=()=>{resetFilter();changeYear(year,false,false)};
  $('toggle').onclick=()=>{openList(!$('panel').classList.contains('open'));panel()};
  $('plus').onclick=()=>zoom(1.8);
  $('minus').onclick=()=>zoom(1/1.8);
  $('fit').onclick=()=>{spotlight=null;framed=false;selection=null;fit();render()};
  $('query').oninput=()=>{pause();resetFocus();selection=null;render();if(!matches.length&&unplaced.length)others=true;else if(matches.length)others=false;panel()};
  $('query').onfocus=pause;
  $('rows').addEventListener('pointerdown',pause);
  $('mapped').onclick=()=>{others=false;panel()};
  $('unmapped').onclick=()=>{pause();selection=null;others=true;panel();paintPins()};
  $('info').onclick=()=>{pause();$('about').showModal()};
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){pause();openList(false);selection=null;render()}});
  window.addEventListener('family-language',()=>{scopeLabel();setPlayback();render(true);schedule()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  new ResizeObserver(resize).observe(surface);
  fitDialogs();gestures();resize();fit();setPlayback();render();
  reduced.addEventListener('change',()=>showPhase(phase));
  if(!all&&!params.has('phase')&&phase===1&&params.has('year'))previewYear();
  $('loading').hidden=true;
}
load().catch(error=>{$('loading').textContent=t('Kunne ikke laste kartet. Last inn siden på nytt.','Unable to load map. Reload the page.');console.error(error)});
