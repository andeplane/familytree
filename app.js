import {arrange, W, H, STEP, GAP, GROUP_GAP} from './layout.js';

const $ = id => document.getElementById(id);
const map=$('viewport'), canvas=$('canvas'), finder=$('finder'), sheet=$('sheet');
const narrow=matchMedia('(max-width:700px) and (orientation:portrait), (max-width:520px)');
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const flat=s=>s.toLowerCase().replaceAll('ø','o').replaceAll('æ','ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const px=n=>n+'px';
const sizes=[.28,.4,.52,.62,.72,.76,.9,1,1.15,1.32,1.5];
let data,ids,index,graph,active,zoom,directOnly=false,focusCard,preview;
const shortRole=p=>p.r.split(' · ')[0].replace(/^(Great-)(great-)+/g,part=>part.split('-').length-1+'× great-');
const givenName=p=>p.n==='Jan Jakob Hafreager'?'Jan Jakob':p.n.split(' ')[0];
const flag=p=>p.t==='Probable link'?'Probable':p.t==='Single-source lead'?'One source':'';

function card(n,i){
  const p=data[n.id], marker=flag(p);
  const style=(p.n.length>36?' xlong':p.n.length>24?' long':'')+(n.ancestor?' ancestor':'');
  const level=n.g-focusCard.g;
  const child=n.ancestor && level<=2 && n.children.find(c=>c.branch!==undefined);
  const label=child ? (p.asParent||'Parent')+' of '+givenName(data[child.id]) : shortRole(p);
  const role=n===focusCard?' selected':child?level===1?' parent':' grandparent':
    n.parents.includes(focusCard)?' offspring':'';
  const dates=p.y?'<span>'+escapeHTML(p.y)+'</span>':'';
  const evidence=marker?'<span class="flag">'+marker+'</span>':'';
  const context=n.ancestor?' aria-description="Direct ancestor of '+escapeHTML(data[active].n)+', '+level+' generation'+(level===1?'':'s')+' back"':'';
  return '<button'+context+' class="person'+style+role+(p.route[1]===3?' maternal':'')+'" data-go="'+n.id+'" data-idx="'+i+'" data-row="'+n.g+'" aria-pressed="'+(n===focusCard)+'" style="width:'+W+'px;height:'+H+'px;left:'+px(n.x-W/2)+';top:'+px(n.y-H/2)+'">'+
    '<span class="kind'+(label.length>24?' wide':'')+'">'+escapeHTML(label)+'</span><strong>'+escapeHTML(p.n)+'</strong>'+
    (dates||evidence?'<small>'+dates+evidence+'</small>':'')+'</button>';
}

// A narrow gap in the background strokes distinguishes a crossing from a joint.
function stroke(edge,style){
  const d=' d="'+edge.path+'"';
  const point=edge.joint && style?'<circle class="joint" cx="'+edge.joint[0]+'" cy="'+edge.joint[1]+'" r="4.6"/>':'';
  return '<g class="trace '+style+'">'+(style?'<path class="clearance"'+d+'/>':'')+
    '<path class="line'+(edge.possible?' possible':'')+'"'+d+'/>'+point+'</g>';
}
function draw(generation){
  preview=null;
  const wide=map.clientWidth>=3*W+GAP+GROUP_GAP+36;
  graph=arrange(data,directOnly,{id:active,generation,wide});
  focusCard=graph.focus;
  const layers=[[],[],[],[],[]];
  for(const e of graph.links){
    if(e.child)e.child.line=e;
    let priority=0;
    if(e.depth===0)priority=4;
    else if(e.depth===1)priority=3;
    else if(e.child?.parents.includes(focusCard))priority=2;
    else if(e.depth!=null)priority=1;
    layers[priority].push(stroke(e,['','ancestry','children','grandparents','parents'][priority]));
  }
  canvas.innerHTML='<svg width="'+graph.width+'" height="'+graph.height+'" aria-hidden="true">'+layers.flat().join('')+'<g id="highlight"></g></svg>'+graph.nodes.map(card).join('');
  const cards=canvas.querySelectorAll('.person');
  graph.nodes.forEach((n,i)=>n.el=cards[i]);
  $('all').setAttribute('aria-pressed',!directOnly);
  $('anc').setAttribute('aria-pressed',directOnly);
  $('anc').title='Show only '+data[active].n+' and their ancestors';
  resizeMap();
}
// Hover or keyboard focus previews the parent pair without rearranging the map.
function traceParents(n){
  if(preview===n)return;
  if(preview)preview.parents.forEach(p=>p.el.classList.remove('traced'));
  preview=n;
  if(n)n.parents.forEach(p=>p.el.classList.add('traced'));
  $('highlight').innerHTML=n?.line?stroke(n.line,'parents hover'):'';
}
canvas.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse'&&!e.buttons)traceParents(graph.nodes[e.target.closest('.person')?.dataset.idx]);
});
canvas.addEventListener('pointerout',e=>{
  if(!e.relatedTarget?.closest?.('.person') && preview)traceParents();
});
canvas.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))traceParents(graph.nodes[e.target.dataset.idx]);});
canvas.addEventListener('focusout',()=>traceParents());

function resizeMap(){
  const k=sizes[zoom];
  $('plane').style.width=px(graph.width*k);
  $('plane').style.height=px(graph.height*k);
  canvas.style.transform='scale('+k+')';
  $('out').disabled=zoom===0; $('in').disabled=zoom===sizes.length-1;
}
function centre(node=focusCard){
  if(!node)return;
  const k=sizes[zoom], h=map.clientHeight;
  const bottom=h-0.5*H*k-Math.min(54,h*.12);
  // Keep parents and, where space allows, both grandparent pairs in view.
  const above=node.parents.length ? (node.parents.some(p=>p.parents.length)?2:1) : 0;
  const parentsTop=above ? 10+(STEP+H/2)*k : 0;
  const goal=Math.min(h*.7,24+(above*STEP+H/2)*k);
  const target=directOnly&&!node.parents.length ? h/2 : node.g===0 ? bottom : Math.max(h*.53,goal);
  const vertical=Math.min(h-H*k/2-8,Math.max(parentsTop,target));
  map.scrollLeft=node.x*k-map.clientWidth/2;
  map.scrollTop=node.y*k-vertical;
}
function scale(direction){
  const original=sizes[zoom];
  // Anchor zoom on the selected person when visible, otherwise on the visible centre.
  const dx=focusCard.x*original-map.scrollLeft,dy=focusCard.y*original-map.scrollTop;
  const visible=dx>0&&dx<map.clientWidth&&dy>0&&dy<map.clientHeight;
  const left=visible?dx:map.clientWidth/2,top=visible?dy:map.clientHeight/2;
  const x=(map.scrollLeft+left)/original;
  const y=(map.scrollTop+top)/original;
  zoom=Math.max(0,Math.min(sizes.length-1,zoom+direction));
  resizeMap();
  map.scrollLeft=x*sizes[zoom]-left;
  map.scrollTop=y*sizes[zoom]-top;
}
function row(id,parent=false){
  const p=data[id];
  const role=parent?p.asParent:p.r;
  const meta=[role,p.y].filter(Boolean).join(' · ');
  const mark=flag(p);
  return '<button class="linkrow" data-go="'+id+'"><span>'+escapeHTML(p.n)+'<small>'+escapeHTML(meta)+(mark?' <span class="flag">'+mark+'</span>':'')+'</small></span></button>';
}
function relatives(label,list){
  const parents=label==='Parents';
  return list.length ? '<h3>'+label+'</h3><div class="persons'+(parents?' parents-list':'')+'">'+list.map(id=>row(id,parents)).join('')+'</div>' : '';
}
function profile(){
  const p=data[active];
  const [role,qualifier]=p.r.split(' · ');
  const relation=role.includes(' of ')||role.includes('’s ')||role.startsWith('By ') ? role : role+' of Anders';
  const tag=active===1?'Family tree · '+ids.length+' people':[relation,qualifier].filter(Boolean).join(' · ');
  let html='<div class="tag">'+escapeHTML(tag)+'</div>'+
    '<h1>'+escapeHTML(p.n)+'</h1>';

  if(p.d)html+='<div class="dates">'+escapeHTML(p.d)+'</div>';
  const count=graph.ancestorCount;
  const summary=count ? count+' ancestor'+(count===1?'':'s')+' highlighted' : 'No parents recorded';
  $('lineage').textContent=summary;
  $('lineage').classList.toggle('empty',!count);
  html+='<div role="status" class="lineage'+(count?'':' empty')+'">'+summary+'</div>';
  if(p.t)html+='<span class="badge">'+escapeHTML(p.t==='Single-source lead'?'One source · unverified':p.t)+'</span>';
  if(p.r.includes('removed')){
    const count=p.r.includes('once')?1:p.r.includes('twice')?2:parseInt(p.r.match(/(\d+) times/)[1],10);
    html+='<p class="explanation">“Removed” means a difference of '+count+(count===1?' generation':' generations')+' between this cousin and Anders.</p>';
  }
  if(p.t==='Single-source lead')html+='<p class="explanation">This branch comes from one published genealogy. The connection still needs independent confirmation.</p>';
  html+=relatives('Parents',p.pa);
  html+='<p class="note">'+escapeHTML(p.note)+'</p>';
  if(active!==1){
    html+='<details class="route"><summary>How '+escapeHTML(givenName(p))+' connects to Anders</summary>';
    p.route.forEach((id,k)=>{
      const prev=k?data[p.route[k-1]]:null;
      const link=!prev?'':prev.pa.includes(id)?'↑ ':data[id].pa.includes(p.route[k-1])?'↓ ':'↔ ';
      html+='<button data-go="'+id+'">'+link+escapeHTML(data[id].n)+'</button>';
    });
    if(p.shared.length)html+='<div class="together">Shared ancestors'+p.shared.map(id=>'<button data-go="'+id+'">'+escapeHTML(data[id].n)+'</button>').join('')+'</div>';
    html+='</details>';
  }
  html+=relatives('Siblings',p.sib)+relatives('Siblings through one parent',p.half);
  for(const [other,kids,marriage] of p.fam){
    if(other)html+=relatives('Partner or co-parent',[other]);
    if(marriage)html+='<div class="sub">'+escapeHTML(marriage)+'</div>';
    html+=relatives(other?'Children together':'Children · other parent unassigned',kids);
  }
  if(active===1)html+=relatives('Explore the branches',[10026,10007,10008,10251,10252,14,2568]);
  html+='<h3>Records &amp; sources</h3>';
  if(p.src.length){
    html+='<div class="source-links">'+p.src.map(([text,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+escapeHTML(url)+'">'+escapeHTML(text)+'</a>').join('')+'</div>';
  }else html+='<p>Family account supplied by Anders Hafreager.</p>';
  html+='<footer>Green cards follow the selected person’s direct ancestors. Highlighted parent labels name the child. Other relationships are relative to Anders. Dashed lines indicate tentative connections. Repeated ancestors share a profile. Dates marked c. are approximate. Bapt. and bur. mark baptism and burial. Some newspaper pages require library access.<br><a href="https://github.com/andeplane/familytree/blob/main/SOURCES.md">Guide to the sources</a></footer>';
  $('details').innerHTML=html;
  $('details').scrollTop=0;
  document.title=p.n+' · Hafreager family tree';
}
function expand(value){
  sheet.classList.toggle('big',value);
  $('expand').setAttribute('aria-expanded',value);
  $('expand').setAttribute('aria-label',value?'Return to tree':'Expand profile');
  $('map').inert=value && narrow.matches;
}
function go(id, generation){
  if(!data[id])id=1;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  expand(false);
  active=id;
  if(graph)$('hint').style.opacity=0;
  draw(generation);profile();centre();
}
function visit(id,generation){
  if(location.hash!=='#'+id)history.pushState({},'', '#'+id);
  go(id,generation);
}
function changeMode(direct){
  if(directOnly===direct)return;
  directOnly=direct;
  go(active);
}
const filters={
  all:()=>true,direct:(_,id)=>graph.ancestors.has(id),
  father:p=>p.route[1]===2,mother:p=>p.route[1]===3,
  first:p=>p.r.split(' · ')[0]==='1st cousin',second:p=>p.r==='2nd cousin',
  cousins:p=>p.r.includes('cousin'),early:p=>p.b&&+p.b<1700,
  check:p=>p.t==='Probable link',core:p=>p.t!=='Single-source lead',leads:p=>p.t==='Single-source lead'
};
function search(){
  const q=flat($('search').value.trim()), words=q.split(/\s+/), category=$('filter').value;
  const results=ids.filter(i=>filters[category](data[i],i)&&words.every(w=>index[i].includes(w)));
  const weight=i=>category==='early'?+data[i].b:q?flat(data[i].n)===q?0:flat(data[i].n).startsWith(q)?1:flat(data[i].n).includes(q)?2:3:data[i].route.length;
  results.sort((a,b)=>weight(a)-weight(b)||data[a].n.localeCompare(data[b].n,'nb'));
  $('count').textContent=results.length+' '+(results.length===1?'person':'people');
  $('results').innerHTML=results.map(id=>row(id)).join('')||'<p>No matching people. Try fewer letters or change the filter.</p>';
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
  const btn=e.target.closest('[data-go]');
  if(btn&&data){ e.preventDefault();$('search').blur();visit(+btn.dataset.go,+btn.dataset.row); }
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
$('locate').onclick=()=>centre();
$('all').onclick=()=>changeMode(false);$('anc').onclick=()=>changeMode(true);
window.addEventListener('hashchange',()=>{if(data)go(+location.hash.slice(1))});
window.addEventListener('keydown',e=>{
  if(e.key==='/'&&!document.querySelector('dialog[open]')){e.preventDefault();openSearch();}
  if(e.key==='Escape'&&!document.querySelector('dialog[open]'))expand(false);
});
let oldWidth=innerWidth;
window.addEventListener('resize',()=>{
  if(innerWidth!==oldWidth&&graph){oldWidth=innerWidth;expand(false);draw(focusCard.g);centre();}
});

async function load(){
  const response=await fetch('./people.json');
  if(!response.ok)throw Error('Unable to read the directory');
  data=await response.json();
  ids=Object.keys(data).map(Number);
  index=Object.fromEntries(ids.map(i=>[i,flat([data[i].n,data[i].note,data[i].d,data[i].r].join(' '))]));
  const initial=map.clientWidth<600 ? Math.min(.76,(map.clientWidth-18)/(2*W+GAP)) : map.clientWidth<940 ? .9 : 1;
  zoom=Math.max(0,sizes.findLastIndex(scale=>scale<=initial));
  go(+location.hash.slice(1));
  $('hint').textContent='Scroll or drag the tree · Select any name';
  setTimeout(()=>$('hint').style.opacity=0,4500);
}
load().catch(err=>{
  console.error(err);$('hint').textContent='Unable to load the tree. Reload the page.';
  $('details').innerHTML='<h1>Family archive</h1><p>Try reloading the page or <a href="history.pdf">open the illustrated history</a>.</p>';
});
