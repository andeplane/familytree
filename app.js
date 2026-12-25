import {placeLabel,copyLink,entryLink} from './places.js';
import {arrange, W, H, STEP, GAP, GROUP_GAP} from './layout.js';

import {traceLineage,indexFamilies} from './selection.js';
import {animate} from './motion.js';
import {enablePinch} from './pinch.js';
import {enableDrawer, fitDialogs} from './mobile.js';
import {overview} from './overview.js';
import {norwegian, removed} from './relations.js';

const nb = () => document.documentElement.lang === 'nb';
const t = (no, en) => nb() ? no : en;
const translate = (label, id) => nb() ? norwegian(label, id) : label;
const parentRole = p => translate(p.asParent || 'Parent');
const familyTitle = () => t('Hafreager slektstre','Hafreager family tree');
const peopleCount = count => count+t(count===1?' person':' personer',count===1?' person':' people');
const generations = count => count+t(count===1?' generasjon':' generasjoner',count===1?' generation':' generations');
let base, translations, sourceTitles, places;


const $ = id => document.getElementById(id);
const map=$('viewport'), canvas=$('canvas'), finder=$('finder'), sheet=$('sheet');
const narrow=matchMedia('(max-width:700px) and (orientation:portrait), (max-width:520px)');
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const flat=s=>s.toLowerCase().replaceAll('ø','o').replaceAll('æ','ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const px=n=>n+'px';
const sizes=[.28,.4,.52,.62,.76,.9,1,1.15,1.32,1.6];
let automaticZoom=true;
function fitZoom(){
  // Fit both parents in the usable width, even after rotating a short phone.
  const w=map.clientWidth, h=map.clientHeight;
  const widthFit=w<600?Math.min(1,(w-24)/(2*W+GAP)):w<940 ? .9 : 1;
  const heightFit=h<370 ? (h-22)/(STEP+H) : 1;
  return Math.max(.48, Math.min(widthFit,heightFit));
}
let data,ids,index,normalizedNames,graph,active,zoom,directOnly=false,focusCard,preview;
const shortRole=p=>nb()?norwegian(p.r,p.id).replace(' fra hverandre',''):p.r.split(' · ')[0].replace(/^(Great-)(great-)+/g,part=>part.split('-').length-1+'× great-');
const givenName=p=>p.n==='Jan Jakob Hafreager'?'Jan Jakob':p.n.split(' ')[0];
const flag=p=>p.t==='Probable link'?t('Sannsynlig','Probable'):p.t==='Single-source lead'?t('Én kilde','One source'):'';

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let lineage,families,stopAnimation,previewFamily,pinnedFamily;
let hoverTimer,hoveredEdge;
// WebKit may synthesize a mouse move under a finger when the profile closes.
// Do not let that event open a different family over the selected person.
const canHover=matchMedia('(any-hover:hover)');
let lastTouch=-Infinity;
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch')lastTouch=performance.now();
},{capture:true,passive:true});
function hoverEnabled(e){
  return canHover.matches && e.pointerType==='mouse' && !e.buttons &&
    performance.now()-lastTouch>800 && !stopAnimation && !pinnedFamily && !$('map').inert;
}

function card(n,i){
  const p=data[n.id], marker=flag(p);
  const ancestor=lineage.cards.has(n);
  const style=(p.n.length>36?' xlong':p.n.length>24?' long':'')+(ancestor?' ancestor':'');
  const level=n.g-focusCard.g;
  const children=lineage.children.get(n);
  let label=shortRole(p);
  if(children){
    const names=children.map(c=>givenName(data[c.id]));
    label=parentRole(p)+t(' til ',' of ')+names[0]+(names.length>1?' + '+(names.length-1):'');
  }
  const role=!active?'':n===focusCard?' selected':ancestor&&level===1?' parent':ancestor&&level===2?' grandparent':
    n.parents.includes(focusCard)?' offspring':'';
  const dates=p.y?'<span>'+escapeHTML(p.y)+'</span>':'';
  const evidence=marker?'<span class="flag">'+marker+'</span>':'';
  const context=ancestor?' aria-description="'+t('Direkte ane til ','Direct ancestor of ')+escapeHTML(data[active].n)+', '+generations(level)+t(' tilbake',' back')+'"':'';
  return '<button'+context+' class="person'+style+role+(p.route[1]===3?' maternal':'')+'" data-go="'+n.id+'" data-idx="'+i+'" data-row="'+n.g+'" aria-pressed="'+(!!active&&n===focusCard)+'" style="width:'+W+'px;height:'+H+'px;left:'+px(n.x-W/2)+';top:'+px(n.y-H/2)+'">'+
    '<span class="kind'+(label.length>24?' wide':'')+'">'+escapeHTML(label)+'</span><strong>'+escapeHTML(p.n)+'</strong>'+
    (dates||evidence?'<small>'+dates+evidence+'</small>':'')+
    '<span class="place'+(p.places.length?'':' unknown')+'" title="'+escapeHTML(placeLabel(p.places[0],nb()))+'">'+
    escapeHTML(placeLabel(p.places[0],nb(),true))+'</span></button>';
}

function stroke(edge,style,hit=false){
  const d=' d="'+edge.path+'"';
  const point=edge.joint&&style?'<circle class="joint" cx="'+edge.joint[0]+'" cy="'+edge.joint[1]+'" r="4.6"/>':'';
  return '<g class="trace '+style+'"'+(hit?' data-family="'+edge.family.index+'"':'')+'>'+
    (style?'<path class="clearance"'+d+'/>':'')+
    '<path class="line'+(edge.possible?' possible':'')+'"'+d+'/>'+point+
    (hit?'<path class="hit"'+d+'/>':'')+'</g>';
}
function renderGraph(){
  const layers=[[],[],[],[],[]];
  const shown=n=>!directOnly||n===focusCard||lineage.cards.has(n);
  for(const e of graph.links){
    e.el=null;
    if(e.child)e.child.line=e;
    if(e.pair?!e.pair.every(shown):!shown(e.child))continue;
    let priority=0;
    if(active){
      if(e.depth===0)priority=4;
      else if(e.depth===1)priority=3;
      else if(e.child?.parents.includes(focusCard))priority=2;
      else if(e.depth!=null)priority=1;
    }
    layers[priority].push(e);
  }
  const visibleEdges=layers.flat();
  const visibleNodes=graph.nodes.filter(shown);
  const strokes=layers.map((es,i)=>es.map(e=>stroke(e,['','ancestry','children','grandparents','parents'][i],true)).join('')).join('');
  canvas.innerHTML='<svg width="'+graph.width+'" height="'+graph.height+'" aria-hidden="true">'+strokes+'<g id="highlight"></g></svg>'+visibleNodes.map(card).join('');
  const cards=canvas.querySelectorAll('.person');
  for(const n of graph.nodes)n.el=null;
  visibleNodes.forEach((n,i)=>n.el=cards[i]);
  canvas.querySelectorAll('[data-family]').forEach((el,i)=>{
    const e=visibleEdges[i];
    e.el=el;e.segments=el.querySelectorAll('path');e.dot=el.querySelector('.joint');
  });
  graph.visible=visibleNodes;
  $('all').setAttribute('aria-pressed',!directOnly);
  $('anc').setAttribute('aria-pressed',directOnly);
  $('anc').disabled=!active||!lineage.ids.size;
  $('anc').title=active?t('Vis bare '+data[active].n+' og alle aner','Show only '+data[active].n+' and their ancestors'):t('Velg en person først','Select a person first');
  $('locate').disabled=!active;
  $('filter').querySelector('[value=direct]').disabled=!active;
  if(!active&&$('filter').value==='direct')$('filter').value='all';
  resizeMap();
}
function finishMotion(){
  stopAnimation=null;
  canvas.classList.remove('moving');
}
function draw(generation,anchor=null){
  const wide=map.clientWidth>=3*W+GAP+GROUP_GAP+36;
  graph=arrange(data,false,{id:active||1,generation,wide,anchor});
  focusCard=graph.focus;
  lineage=traceLineage(active?focusCard:null);
  families=indexFamilies(graph.links);
  renderGraph();
  if(anchor){
    map.scrollLeft=anchor.scrollX+Math.round(graph.dx*anchor.scale);
    map.scrollTop=anchor.scrollY+Math.round(graph.dy*anchor.scale);
    if(!reducedMotion.matches){
      canvas.classList.add('moving');
      stopAnimation=animate(graph,anchor,finishMotion);
    }
  }
}

function anchorFor(node){
  const k=zoom, width=map.clientWidth;
  const wide=width>=3*W+GAP+GROUP_GAP+36;
  const span=node.parents.length===2?(2*W+GAP+(wide?W+GROUP_GAP:0)):W;
  const padding=Math.min(width/2,span*k/2+9);
  const screen=node.x*k-map.scrollLeft;
  const target=Math.max(padding,Math.min(width-padding,screen));
  const spaceAbove=node.y*k-map.scrollTop;
  return {viewHeight:map.clientHeight,viewWidth:width,byCard:new Map(graph.nodes.map(n=>[n.id+'@'+n.g,n])),
    nudge:Math.round((target-screen)/k),scale:k,scrollX:map.scrollLeft,scrollY:map.scrollTop,
    lift:Math.max(0,Math.min(38,Math.floor((spaceAbove-10)/k-STEP-H/2)))};
}

function resetPreview(){
  clearTimeout(hoverTimer);hoveredEdge=null;
  if(preview)for(const n of preview)n.el?.classList.remove('traced');
  preview=null;
  previewFamily=null;
  pinnedFamily=null;
  if($('highlight'))$('highlight').replaceChildren();
  $('family-panel').hidden=true;
  $('details').inert=false;
  if(sheet.classList.contains('family')){
    sheet.classList.remove('family');
    expand(sheet.classList.contains('big'));
  }
  $('family-list').replaceChildren();
}
function highlight(nodes,edges){
  preview=nodes;
  for(const n of nodes)n.el?.classList.add('traced');
  $('highlight').innerHTML=edges.map(e=>stroke(e,'parents hover')).join('');
}
function traceParents(node){
  if(pinnedFamily||!active||!node||node===focusCard)return;
  resetPreview();
  const up=traceLineage(node);
  highlight(up.cards,[node,...up.cards].map(n=>n.line).filter(Boolean));
}
function showFamily(f,pin=false){
  if(!f||pinnedFamily&&!pin)return;
  if(f===pinnedFamily&&pin){resetPreview();return;}
  if(f===previewFamily&&!pin)return;
  resetPreview();
  previewFamily=f;
  if(pin)pinnedFamily=f;
  highlight([...f.parents,...f.children],f.links.filter(e=>e.el));
  const kids=f.children.map(n=>n.id).sort((a,b)=>Number(data[a].b||9999)-Number(data[b].b||9999));
  $('family-list').innerHTML=relatives(kids.length?t('Foreldre','Parents'):t('Partnere','Partners'),f.parents.map(n=>n.id))+
    relatives(kids.length+t(' barn',kids.length===1?' child':' children'),kids);
  const openPanel=()=>{
    $('family-panel').hidden=false;
    $('family-title').textContent=kids.length?t('Familie · ','Family · ')+kids.length+t(' barn',kids.length===1?' child':' children'):t('Partnere','Partners');
    $('details').inert=true;
    if(pin){
      sheet.classList.add('family');
      expand(sheet.classList.contains('big'));
    }
    $('family-list').scrollTop=0;
  };
  if(pin)openPanel();
  else hoverTimer=setTimeout(openPanel,240);
}
function leaveLine(){
  if(pinnedFamily)return;
  clearTimeout(hoverTimer);hoveredEdge=null;
  if(previewFamily)resetPreview();
}
canvas.addEventListener('pointerover',e=>{
  if(!hoverEnabled(e))return;
  const card=e.target.closest('.person');
  if(card&&!card.contains(e.relatedTarget))traceParents(graph.visible[card.dataset.idx]);
});
canvas.addEventListener('pointermove',e=>{
  if(!hoverEnabled(e))return;
  const edge=e.target.closest('[data-family]');
  if(edge&&edge!==hoveredEdge){
    showFamily(families[+edge.dataset.family]);
    hoveredEdge=edge;
  }
});
canvas.addEventListener('pointerout',e=>{
  if(pinnedFamily||stopAnimation)return;
  if(e.target.closest('[data-family]')&&!e.relatedTarget?.closest?.('[data-family]'))leaveLine();
  if(e.target.closest('.person')&&!e.relatedTarget?.closest?.('.person')&&preview&&!previewFamily)resetPreview();
});
$('family-panel').onpointerleave=leaveLine;
$('close-family').onclick=resetPreview;
canvas.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))traceParents(graph.visible[e.target.dataset.idx]);});
canvas.addEventListener('focusout',()=>{if(!pinnedFamily)resetPreview();});

function resizeMap(){
  const k=zoom;
  $('plane').style.width=px(graph.width*k);
  $('plane').style.height=px(graph.height*k);
  canvas.style.transform='scale('+k+')';
  $('out').disabled=zoom<=sizes[0]; $('in').disabled=zoom>=sizes.at(-1);
  canvas.classList.toggle('overview-scale',zoom<.52);
  canvas.classList.toggle('phone-scale',zoom<.88);
}
function centre(node=focusCard){
  if(!node)return;
  const k=zoom, h=map.clientHeight;
  const margin=narrow.matches ? Math.min(64,Math.max(16,(h-(STEP*2+H)*k)/2)) : Math.min(54,h*.12);
  const bottom=h-0.5*H*k-margin;
  // Keep parents and, where space allows, both grandparent pairs in view.
  const above=node.parents.length ? (node.parents.some(p=>p.parents.length)?2:1) : 0;
  const parentsTop=above ? 10+(STEP+H/2)*k : 0;
  const goal=Math.min(h*.7,24+(above*STEP+H/2)*k);
  const target=directOnly&&!node.parents.length ? h/2 : node.g===0||directOnly ? bottom : Math.max(h*.53,goal);
  const vertical=Math.min(h-H*k/2-8,Math.max(parentsTop,target));
  map.scrollLeft=node.x*k-map.clientWidth/2;
  map.scrollTop=node.y*k-vertical;
}
function zoomAt(value,x,y,lastX=x,lastY=y){
  if(!graph)return;
  stopAnimation?.(true);
  const r=map.getBoundingClientRect();
  const cx=(map.scrollLeft+lastX-r.left)/zoom, cy=(map.scrollTop+lastY-r.top)/zoom;
  zoom=value;
  automaticZoom=false;
  resizeMap();
  map.scrollLeft=cx*zoom-(x-r.left);
  map.scrollTop=cy*zoom-(y-r.top);
}
enablePinch(map,{getScale:()=>zoom,zoomAt,min:sizes[0],max:sizes.at(-1)});
function scale(direction){
  if(!graph)return;
  const r=map.getBoundingClientRect();
  const dx=focusCard.x*zoom-map.scrollLeft,dy=focusCard.y*zoom-map.scrollTop;
  const visible=active&&dx>0&&dx<r.width&&dy>0&&dy<r.height;
  const next=direction>0?sizes.find(k=>k>zoom+.01):sizes.findLast(k=>k<zoom-.01);
  zoomAt(next??(direction>0?sizes.at(-1):sizes[0]),r.left+(visible?dx:r.width/2),r.top+(visible?dy:r.height/2));
}
function row(id,parent=false){
  const p=data[id];
  const role=parent?parentRole(p):translate(p.r,id);
  const meta=[role,p.y,p.places[0]?.place].filter(Boolean).join(' · ');
  const mark=flag(p);
  return '<button class="linkrow" data-go="'+id+'"><span>'+escapeHTML(p.n)+'<small>'+escapeHTML(meta)+(mark?' <span class="flag">'+mark+'</span>':'')+'</small></span></button>';
}
function relatives(label,list){
  const parents=label===t('Foreldre','Parents');
  return list.length ? '<h3>'+label+'</h3><div class="persons'+(parents?' parents-list':'')+'">'+list.map(id=>row(id,parents)).join('')+'</div>' : '';
}
function sourceLinks(p){
  return p.src.map(([text,path,key])=>{
    const title=nb()?sourceTitles[text]||text:text;
    const meta=path.endsWith('.txt');
    const link=copyLink(path,nb());
    const label=meta?t('Kun katalog','Catalogue only'):t('Kildeinfo','Details');
    return '<div class="citation"><a target="_blank" rel="noopener" href="'+escapeHTML(link)+'">'+escapeHTML(title)+'</a>'+
      '<a target="_blank" rel="noopener" href="'+entryLink(key,nb())+'">'+label+'</a></div>';
  }).join('');
}
function placeLinks(p){
  if(!p.places.length)return '';
  const items=p.places.map(e=>{
    const path=p.src.find(s=>s[2]===e.key)[1];
    return '<a href="'+escapeHTML(copyLink(path,nb()))+'" target="_blank" rel="noopener">'+
      escapeHTML(placeLabel(e,nb()))+' <small>'+e.key.toUpperCase()+' ›</small></a>';
  }).join('');
  return '<h3>'+t('Steder i kildene','Places in the records')+'</h3><div class="place-links">'+items+
    '<a class="open-map" href="map.html#'+p.id+'">'+t('Vis på kartet','Show on map')+' ›</a></div>';
}
function storyLink(id){
  const anne=id===3;
  const brothers=id===2||id===10030;
  const fenPage=id===23||id===24200||id===24203?17:
    [11,10100,10103,10108].includes(id)?16:[5,10].includes(id)?14:0;
  if(!anne&&!brothers&&!fenPage)return '';
  const url=(anne?'anne-nytroen':'jan-jakob-lars-anders')+t('.nb.pdf','.pdf')+(fenPage?'#page='+fenPage:'');
  const label=fenPage?t('Hvem bodde på Fen i 1920?','Who lived at Fen in 1920?'):
    anne?t('Annes familiehistorie','Anne’s family history'):t('Jan Jakob og Lasses familiehistorie','Jan Jakob and Lasse’s family history');
  const short=fenPage?'Fen 1920':t('Les bok','Read book');
  return '<a class="book-link" href="'+url+'" aria-label="'+label+' (PDF)" target="_blank" rel="noopener"><span>'+label+'</span><small>PDF ›</small><b>'+short+'</b></a>';
}
function profile(){
  $('atlas-link').href=data[active].places.length?'map.html#'+active:'map.html';
  $('clear').hidden=false;
  const p=data[active];
  const [role,qualifier]=translate(p.r,active).split(' · ');
  const relation=nb()?role:role.includes(' of ')||role.includes('’s ')||role.startsWith('By ') ? role : role+' of Anders';
  const tag=active===1?t('Slektstre · ','Family tree · ')+peopleCount(ids.length):[relation,qualifier].filter(Boolean).join(' · ');
  let html='<div class="identity"><div class="tag">'+escapeHTML(tag)+'</div>'+
    '<h1>'+escapeHTML(p.n)+'</h1>';

  if(p.d)html+='<div class="dates">'+escapeHTML(p.d)+'</div>';
  const book=storyLink(active);
  html+='</div><div class="shortcuts">'+book;
  const count=lineage.ids.size;
  const summary=count ? count+t(count===1?' ane markert':' aner markert',count===1?' ancestor highlighted':' ancestors highlighted') : t('Ingen foreldre registrert','No parents recorded');
  $('lineage').textContent=summary;
  $('lineage').classList.toggle('empty',!count);
  html+='<div role="status" class="lineage'+(count?'':' empty')+'">'+summary+'</div>';
  const siblings=p.sib.length+p.half.length;
  if(siblings)html+='<button class="action" id="show-siblings">'+siblings+t(' søsken',siblings===1?' sibling':' siblings')+' <span aria-hidden="true">→</span></button>';
  if(count)html+='<button id="quick-generations">'+count+t(count===1?' ane':' aner',count===1?' ancestor':' ancestors')+'</button>';
  if(!count&&!siblings&&!book)html+='<button id="quick-read">'+t('Les om personen','Read profile')+' &rsaquo;</button>';
  html+='</div><div class="profile-body">';
  if([1,2,3,10030].includes(active)){
    const title=active===1?'history':active===3?'anne':'brothers';
    html+='<a class="book-library" href="books/?lang='+t('nb','en')+'#'+title+'">'+t('Les på mobil · Kilder og trykkfiler','Read on mobile · Sources and print files')+' ›</a>';
  }
  if(p.t)html+='<span class="badge">'+escapeHTML(translate(p.t==='Single-source lead'&&!nb()?'One source · unverified':p.t))+'</span>';
  if(removed(p.r)){
    const gap=generations(removed(p.r));
    html+='<p class="explanation">'+t('Det er '+gap+' mellom denne personen og Anders i slektstreet.','“Removed” means a difference of '+gap+' between this cousin and Anders.')+'</p>';
  }
  if(p.t==='Single-source lead')html+='<p class="explanation">'+t('Denne grenen bygger på én utgitt slektshistorie. Slektskapet trenger fortsatt bekreftelse fra en uavhengig kilde.','This branch comes from one published genealogy. The connection still needs independent confirmation.')+'</p>';
  html+=relatives(t('Foreldre','Parents'),p.pa)+overview(lineage,data,nb());
  html+='<p class="note">'+escapeHTML(p.note)+'</p>'+placeLinks(p);
  if(active===3)html+=relatives(t('Tante Astrid','Aunt Astrid'),[10018]);
  if(active!==1){
    html+='<details class="route"><summary>'+t('Slik er '+escapeHTML(givenName(p))+' knyttet til Anders','How '+escapeHTML(givenName(p))+' connects to Anders')+'</summary>';
    p.route.forEach((id,k)=>{
      const prev=k?data[p.route[k-1]]:null;
      const link=!prev?'':prev.pa.includes(id)?'↑ ':data[id].pa.includes(p.route[k-1])?'↓ ':'↔ ';
      html+='<button data-go="'+id+'">'+link+escapeHTML(data[id].n)+'</button>';
    });
    if(p.shared.length)html+='<div class="together">'+t('Felles aner','Shared ancestors')+p.shared.map(id=>'<button data-go="'+id+'">'+escapeHTML(data[id].n)+'</button>').join('')+'</div>';
    html+='</details>';
  }
  html+=relatives(t('Søsken','Siblings'),p.sib)+relatives(t('Halvsøsken','Siblings through one parent'),p.half);
  for(const [other,kids,marriage] of p.fam){
    if(other)html+=relatives(t('Partner eller medforelder','Partner or co-parent'),[other]);
    if(marriage)html+='<div class="sub">'+escapeHTML(marriage)+'</div>';
    html+=relatives(other?t('Felles barn','Children together'):t('Barn · den andre forelderen er ukjent','Children · other parent unassigned'),kids);
  }
  if(active===1)html+=relatives(t('Utforsk slektsgrenene','Explore the branches'),[10026,10007,10008,10251,10252,14,2568]);
  html+='<h3>'+t('Dokumenter og kilder','Records &amp; sources')+'</h3>';
  if(p.src.length){
    html+='<div class="source-links">'+sourceLinks(p)+'</div>';
  }else html+='<p>'+t('Familieopplysninger fra Anders Hafreager.','Family account supplied by Anders Hafreager.')+'</p>';
  html+='<footer>'+t('Grønne kort viser alle kjente aner til personen du har valgt. Velg en linje for å se hele familien. Foreldrekortene viser hvem som er barnet. Andre slektskap er oppgitt i forhold til Anders. Stiplede linjer viser usikre forbindelser. Aner som går igjen, har én felles profil. «Ca.» betyr omtrent. «Døpt» og «gravl.» viser til dåp og gravlegging. Enkelte avissider krever bibliotektilgang.','Green cards mark the selected person’s direct ancestors. Select a line to see the family it connects. Highlighted parent labels name the child. Other relationships are relative to Anders. Dashed lines indicate tentative connections. Repeated ancestors share a profile. Dates marked c. are approximate. Bapt. and bur. mark baptism and burial. Some newspaper pages require library access.')+'<br><a href="https://github.com/andeplane/familytree/blob/main/'+t('SOURCES.nb.md','SOURCES.md')+'">'+t('Kildeveiledning','Guide to the sources')+'</a></footer>';
  $('details').innerHTML=html+'</div>';
  if($('quick-generations'))$('quick-generations').onclick=()=>showList(false);
  if($('quick-read'))$('quick-read').onclick=()=>expand(true);
  $('details').scrollTop=0;
  if($('open-generations'))$('open-generations').onclick=()=>showList(false);
  if($('show-siblings'))$('show-siblings').onclick=()=>showList(true);
  document.title=p.n+' · '+familyTitle();
}
function expand(value){
  value=!!value&&narrow.matches;
  if(value&&!pinnedFamily&&previewFamily)resetPreview();
  const changed=sheet.classList.contains('big')!==value;
  sheet.classList.toggle('big',value);
  if(changed)$('details').scrollTop=0;
  $('expand-label').textContent=value?t('Treet','Tree'):pinnedFamily?t('Vis alle','Show all'):active?t('Profil','Profile'):t('Hjelp','Help');
  $('expand').setAttribute('aria-controls',pinnedFamily?'family-panel':'details');
  $('expand').setAttribute('aria-expanded',value);
  $('expand').setAttribute('aria-label',value?t('Tilbake til treet','Return to tree'):
    pinnedFamily?t('Vis hele familien','Show full family'):active?t('Utvid profilen','Expand profile'):t('Hjelp','Help'));
  $('map').inert=value;
}
enableDrawer(sheet,narrow,expand);
fitDialogs();
function showSelection(){
  if(!graph)return;
  stopAnimation?.(true);
  resetPreview();
  if(narrow.matches||map.clientHeight<370){
    // A direct tap can shift both parents towards the edge. The explicit
    // locate action restores the pair above the child at the fitted scale.
    automaticZoom=true;
    zoom=fitZoom();
    draw(focusCard.g);
  }
  centre();
}
function showList(siblings=false){
  const p=data[active];
  let body='';
  $('names-title').textContent=(siblings?t('Søsken til ','Siblings of '):t('Aner til ','Ancestors of '))+p.n;
  if(siblings){
    body=relatives(t('Søsken','Siblings'),p.sib)+relatives(t('Halvsøsken','Siblings through one parent'),p.half);
  }else{
    const titles=t(['','Foreldre','Besteforeldre','Oldeforeldre','Tippoldeforeldre'],['','Parents','Grandparents','Great-grandparents']);
    lineage.rows.slice(1).forEach((nodes,i)=>{
      const title=titles[i+1]||t((i-2)+'× tippoldeforeldre',(i-1)+'× great-grandparents');
      const members=nodes.map(n=>{
        const desc=parentRole(data[n.id])+t(' til ',' of ')+lineage.children.get(n).map(c=>data[c.id].n).join(t(' og ',' and '));
        return '<button class="linkrow" data-go="'+n.id+'" data-row="'+n.g+'"><span>'+escapeHTML(data[n.id].n)+'<small>'+escapeHTML(desc)+'</small></span></button>';
      }).join('');
      body+='<h3>'+title+' · '+nodes.length+'</h3>'+members;
    });
  }
  $('names-list').innerHTML=body;
  $('names').showModal();
  $('names-list').scrollTop=0;
}
function go(id, generation, node=null){
  if(!data[id])id=1;
  resetPreview();
  stopAnimation?.(!node);
  finishMotion();
  const anchor=node?anchorFor(node):null;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  active=id;
  expand(false);
  if(graph)$('hint').style.opacity=0;
  draw(generation,anchor);
  profile();
  if(!anchor)centre();
}
function visit(id,generation,node){
  if(location.hash!=='#'+id)history.pushState({},'', '#'+id);
  go(id,generation,node);
}
function deselect(record=true){
  if(!graph)return;
  resetPreview();
  stopAnimation?.(true);
  if(record&&location.hash!=='#none')history.pushState({},'', '#none');
  $('atlas-link').href='map.html';
  active=null;
  expand(false);
  lineage=traceLineage(null);
  directOnly=false;
  renderGraph();
  $('hint').style.opacity=0;
  $('clear').hidden=true;
  $('lineage').textContent=t('Ingen valgt','No selection');
  $('lineage').classList.add('empty');
  const touchHelp=narrow.matches?t(' Dra med én finger og zoom med to. Sveip opp på navnet for å åpne profilen.',' Drag with one finger and pinch with two. Swipe up on the name to open the profile.'):'';
  $('details').innerHTML='<div class="identity"><div class="tag">'+t('Slektstre · ','Family tree · ')+peopleCount(ids.length)+'</div><h1>'+t('Utforsk slektstreet','Explore the tree')+'</h1></div><p class="note">'+t('Velg et navn for å følge begge foreldrenes slektslinjer så langt tilbake som kildene rekker. Velg en linje for å se hele familien.','Select a name to trace both parents’ lines through every recorded generation. Select a connecting line to see a family together.')+touchHelp+'</p><button id="find-again" class="action">'+t('Finn en person','Find a person')+'</button>';
  $('find-again').onclick=openSearch;
  $('details').scrollTop=0;
  document.title=familyTitle();
}
function changeMode(direct){
  if(directOnly===direct||!active)return;
  stopAnimation?.(true);
  resetPreview();
  directOnly=direct;
  renderGraph();
}
const filters={
  all:()=>true,direct:(_,id)=>lineage.ids.has(id),
  father:p=>p.route[1]===2,mother:p=>p.route[1]===3,
  first:p=>p.r.split(' · ')[0]==='1st cousin',second:p=>p.r==='2nd cousin',
  cousins:p=>p.r.includes('cousin'),early:p=>p.b&&+p.b<1700,
  check:p=>p.t==='Probable link',core:p=>p.t!=='Single-source lead',leads:p=>p.t==='Single-source lead'
};
function search(){
  const q=flat($('search').value.trim()), words=q.split(/\s+/), category=$('filter').value;
  const results=ids.filter(i=>filters[category](data[i],i)&&words.every(w=>index[i].includes(w)));
  const weight=i=>{
    if((i===10018&&['tante astrid','aunt astrid'].includes(q))||(i===10030&&q==='lasse'))return -1;
    if(category==='early')return +data[i].b;
    if(!q)return data[i].route.length;
    const name=normalizedNames[i];
    if(name===q)return 0;
    if(name.startsWith(q))return 1;
    if(name.includes(q))return 2;
    // A query such as “Astri Nordby” should outrank mentions in relatives’ notes.
    return words.every(word=>name.includes(word))?3:4;
  };
  results.sort((a,b)=>weight(a)-weight(b)||data[a].n.localeCompare(data[b].n,'nb'));
  $('count').textContent=peopleCount(results.length);
  $('results').innerHTML=results.map(id=>row(id)).join('')||'<p>'+t('Ingen treff. Prøv færre bokstaver eller endre filteret.','No matching people. Try fewer letters or change the filter.')+'</p>';
  $('results').scrollTop=0;
}
function openSearch(){
  if(!data||document.querySelector('dialog[open]'))return;
  search();finder.showModal();$('search').focus();$('search').select();
}

// Touch scrolling is native. On a desktop the map can also be grabbed with a mouse.
let down=null,suppress=false;
map.addEventListener('pointerdown',e=>{
  suppress=false;
  if(e.pointerType!=='mouse'||e.button!==0)return;
  down={x:e.clientX,y:e.clientY,left:map.scrollLeft,top:map.scrollTop};
});
map.addEventListener('pointermove',e=>{
  if(!down||!e.buttons)return;
  const dx=e.clientX-down.x,dy=e.clientY-down.y;
  if(!suppress&&Math.hypot(dx,dy)<5)return;
  if(!suppress){map.setPointerCapture(e.pointerId);map.classList.add('panning');suppress=true;}
  map.scrollLeft=down.left-dx;map.scrollTop=down.top-dy;
});
for(const ev of ['pointerup','pointercancel'])window.addEventListener(ev,()=>{
  down=null;map.classList.remove('panning');setTimeout(()=>suppress=false,0);
});
document.addEventListener('click',e=>{
  if(suppress)return;
  const edge=e.target.closest('[data-family]');
  if(edge){showFamily(families[+edge.dataset.family],true);return;}
  const btn=e.target.closest('[data-go]');
  if(btn&&data){
    e.preventDefault();
    $('search').blur();
    const node=btn.classList.contains('person')?graph.visible[btn.dataset.idx]:null;
    const keyboard=e.detail===0&&node;
    if(node===focusCard&&active)deselect();
    else visit(+btn.dataset.go,+btn.dataset.row,node);
    if(keyboard)(active?focusCard.el:node.el)?.focus({preventScroll:true});
    return;
  }
  if(map.contains(e.target)&&active){deselect();return;}
  // The language button replaces its own children before this click bubbles.
  if(pinnedFamily&&!e.composedPath().some(el=>['family-panel','language','expand'].includes(el.id)))resetPreview();
  if(e.target.closest('[data-close]'))e.target.closest('dialog').close();
});
for(const dialog of document.querySelectorAll('dialog')){
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
  });
}
$('search').oninput=search;$('filter').onchange=search;
$('search').onkeydown=e=>{if(e.key==='Enter')$('results').querySelector('button')?.click()};
$('directory').onclick=openSearch;
$('library').onclick=()=>$('archive').showModal();
$('expand').onclick=()=>expand(!sheet.classList.contains('big'));
$('in').onclick=()=>scale(1);$('out').onclick=()=>scale(-1);
$('clear').onclick=()=>deselect();
$('locate').onclick=showSelection;
$('all').onclick=()=>changeMode(false);$('anc').onclick=()=>changeMode(true);
function fromHash(){
  if(location.hash==='#none'){
    if(!graph)go(1);
    deselect(false);
  }else go(+location.hash.slice(1));
}
window.addEventListener('hashchange',()=>{if(data)fromHash()});
window.addEventListener('keydown',e=>{
  if(e.key==='/'&&!document.querySelector('dialog[open]')){e.preventDefault();openSearch();}
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
    if(sheet.classList.contains('big')){expand(false);return;}
    if(pinnedFamily)resetPreview();
    else if(active)deselect();
  }
});
let oldWidth=innerWidth;
window.addEventListener('resize',()=>{
  if(innerWidth!==oldWidth&&graph){
    oldWidth=innerWidth;
    const keep=sheet.classList.contains('big');
    expand(keep);
    stopAnimation?.(true);
    if(automaticZoom)zoom=fitZoom();
    // Rotating a phone does not discard the profile or close a search.
    resizeMap();
    if(active)centre();
  }
});

function localize(){
  data=Object.fromEntries(ids.map(id=>[id,{...base[id],id,places:places.people[id]||[],...(nb()?translations[id]:{})}]));
}
// Match the top visible row across translations, even when earlier text wraps differently.
function rememberPosition(panel){
  const scroll=panel.scrollTop;
  if(!scroll)return ()=>{};
  const rows=()=>panel.querySelectorAll('h3,.linkrow,.citation,.route,.note,.overview,footer');
  const top=panel.getBoundingClientRect().top;
  const before=Array.from(rows());
  const i=before.findIndex(row=>row.getBoundingClientRect().bottom>top+1);
  if(i<0)return ()=>{panel.scrollTop=scroll};
  const offset=before[i].getBoundingClientRect().top-top;
  return ()=>{
    const row=rows()[i];
    panel.scrollTop=row ? panel.scrollTop+row.getBoundingClientRect().top-panel.getBoundingClientRect().top-offset : scroll;
  };
}
window.addEventListener('family-language',()=>{
  if(!graph)return;
  stopAnimation?.(true);
  const family=pinnedFamily;
  const restoreDetails=rememberPosition($('details'));
  const restoreFamily=rememberPosition($('family-list'));
  const routeOpen=$('details').querySelector('.route')?.open;
  resetPreview();
  localize();
  if(active){
    renderGraph();profile();
    expand(sheet.classList.contains('big'));
    if(routeOpen)$('details').querySelector('.route').open=true;
    restoreDetails();
  }
  else deselect(false);
  if(family){showFamily(family,true);restoreFamily();}
  if(finder.open)search();
  if($('names').open){
    const restoreNames=rememberPosition($('names-list'));
    const siblings=!$('names-list').querySelector('[data-row]');
    $('names').close();showList(siblings);restoreNames();
  }
  $('hint').textContent=t('Velg et navn eller en linje','Select a name or a family line');
});
async function load(){
  const read=async file=>{
    const response=await fetch(file);
    if(!response.ok)throw Error('Unable to load '+file);
    return response.json();
  };
  [base, translations, sourceTitles, places]=await Promise.all([
    read('./people.json'),read('./people.nb.json'),read('./references/labels.nb.json'),read('./places.json')
  ]);
  ids=Object.keys(base).map(Number);
  localize();
  normalizedNames=Object.fromEntries(ids.map(i=>[i,flat(base[i].n)]));
  index=Object.fromEntries(ids.map(i=>[i,flat([base[i].n,base[i].note,base[i].d,base[i].r,
    ...data[i].places.flatMap(e=>[e.place,e.area]),translations[i].note,translations[i].d,norwegian(base[i].r,i)].join(' '))]));
  zoom=fitZoom();
  fromHash();
  $('hint').textContent=t('Velg et navn eller en linje','Select a name or a family line');
  setTimeout(()=>$('hint').style.opacity=0,4500);
}
load().catch(err=>{
  console.error(err);$('hint').setAttribute('role','alert');$('hint').textContent=t('Kunne ikke laste slektstreet. Last inn siden på nytt.','Unable to load the tree. Reload the page.');
  $('details').innerHTML=t('<h1>Familiearkiv</h1><p>Prøv på nytt eller <a href="history.nb.pdf">les familiehistorien</a>.</p>','<h1>Family archive</h1><p>Try reloading the page or <a href="history.pdf">open the illustrated history</a>.</p>');
});
