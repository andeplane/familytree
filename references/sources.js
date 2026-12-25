const get=id=>document.getElementById(id);
const t=(nb,en)=>document.documentElement.lang==='nb'?nb:en;
const escapeHTML=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const flat=value=>value.toLowerCase().replaceAll('ø','o').replaceAll('æ','ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const {names,entries}=catalogue;
const archive={
  'Digitalarkivet':['Digitalarkivet','Digitalarkivet'],
  'National Library of Norway':['Nasjonalbiblioteket','National Library of Norway'],
  'Other publications':['Andre utgivelser','Other publications']
};
const kinds={scan:['Skannede sider','Scans'],text:['Avskrifter og tekst','Transcriptions and text'],
  document:['Dokumenter','Documents'],metadata:['Kun katalog','Catalogue only']};
const items=entries.map(r=>({...r,keywords:flat([r.key,r.title,r.nbTitle,r.note,r.nbNote,r.url,r.citation,...r.people.map(i=>names[i])].join(' '))}));
const total=items.length, limited=items.filter(r=>r.kind==='metadata').length;
function filters(field,all,options){
  const el=get(field),current=el.value;
  el.replaceChildren(new Option(all,''));
  for(const [key,label] of Object.entries(options)){
    const count=items.filter(r=>r[field]===key).length;
    el.add(new Option(t(...label)+' ('+count+')',key));
  }
  el.value=current;
}
function article(r){
  const meta=r.kind==='metadata';
  const ext=r.path.split('.').pop().toUpperCase();
  const original=r.access==='blocked' ? '<span>'+t('Begrenset tilgang','Access limited')+'</span>' :
    '<a href="'+escapeHTML(r.url)+'" target="_blank" rel="noopener noreferrer">'+
      (r.collection==='National Library of Norway'?t('Hos NB ›','At NB ›'):t('Originalkilde ›','Original ›'))+'</a>';
  const viewer=r.viewer?'<a href="'+escapeHTML(r.viewer)+'" target="_blank" rel="noopener">'+t('Les avissiden hos NB','Read the page at NB')+'</a>':'';
  const profiles=r.people.map(i=>'<a href="../#'+i+'">'+escapeHTML(names[i])+'</a>').join('');
  const n=r.people.length;
  const links=n?'<details><summary>'+n+t(n===1?' tilknyttet person':' tilknyttede personer',n===1?' linked person':' linked people')+'</summary><div>'+profiles+'</div></details>':'';
  const copy=meta?t('Se katalogpost','View catalogue'):t('Lagret kopi','Saved copy');
  const path='../'+r.path+(ext==='HTML'?t('','#en'):'');
  return '<article id="'+r.key+'" class="'+(meta?'meta-only':'')+'"><div><div class="meta"><a href="#'+r.key+'">'+r.key.toUpperCase()+'</a>'+
    t(...archive[r.collection])+' <time>'+t('Lagret ','Saved ')+r.captured+'</time></div>'+
    '<h2>'+escapeHTML(t(r.nbTitle,r.title))+'</h2><p>'+escapeHTML(t(r.nbNote,r.note))+'</p>'+links+
    '</div><div class="actions"><a class="copy" href="'+escapeHTML(path)+'" target="_blank" rel="noopener">'+copy+' · '+ext+'</a>'+
    viewer+original+'</div></article>';
}
function list(){
  const q=flat(get('q').value.trim()).split(/\s+/);
  const collection=get('collection').value, kind=get('kind').value;
  let count=0;
  for(const r of items){
    const match=(!collection||r.collection===collection)&&(!kind||r.kind===kind)&&q.every(word=>r.keywords.includes(word));
    const row=get(r.key);
    if(row.hidden === match) row.hidden = !match;
    if(match) count++;
  }
  get('count').textContent=count+t(' av ',' of ')+total+t(' kilder',' sources');
  get('empty').hidden=count>0;
}
function setup(){
  get('intro').textContent=t('Her finner du '+(total-limited)+' kildelenker med lagret innhold. Noen kopier viser bare de aktuelle sidene. For '+limited+' lenker tillater tilgang eller rettigheter bare katalogopplysninger. Originalene vises på kildespråket.',
    'Saved material is available for '+(total-limited)+' links. Some copies include only the cited pages. Access or reuse restrictions limit '+limited+' links to catalogue records. Originals retain their own language.');
  filters('collection',t('Alle samlinger','All collections'),archive);
  filters('kind',t('Alle typer','All types'),kinds);
  // Keep rows and open profile lists intact while typing on a phone.
  get('list').innerHTML=items.map(article).join('');
  list();
}
get('controls').onsubmit=e=>{e.preventDefault();get('q').blur()};
get('controls').oninput=list;
get('controls').onreset=()=>setTimeout(list,0);
window.addEventListener('family-language',()=>{
  const open=Array.from(get('list').querySelectorAll('details[open]'),el=>el.closest('article').id);
  const anchor=get('list').getBoundingClientRect().top<=0 &&
    Array.from(get('list').children).find(el=>el.getBoundingClientRect().bottom>0);
  const top=anchor && anchor.getBoundingClientRect().top;
  setup();
  for(const id of open)get(id).querySelector('details').open=true;
  if(anchor?.id)window.scrollBy(0,get(anchor.id).getBoundingClientRect().top-top);
});
setup();
if(location.hash) get(location.hash.slice(1))?.scrollIntoView();
