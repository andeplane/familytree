import {makeKinship} from './kinship.js';

const key='hafreager.viewer';
const norwegian=()=>document.documentElement.lang==='nb';
const t=(no,en)=>norwegian()?no:en;
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ø','o').replaceAll('æ','ae');
export function setupViewer(db,changed){
  const saved=()=>{try{return Number(localStorage.getItem(key))}catch{return 0}};
  const ids=Object.keys(db).map(Number);
  const names=new Map(ids.map(id=>[id,fold(db[id].n)]));
  let id=db[saved()]?saved():1,relation=makeKinship(db,id);
  const viewer={
    get id(){return id},get name(){return db[id].n},
    relation:(target,nb=norwegian())=>relation(Number(target),nb)
  };
  const btn=document.getElementById('viewer');
  const dialog=document.createElement('dialog');
  dialog.id='identity-picker';
  dialog.setAttribute('aria-labelledby','identity-title');
  dialog.innerHTML='<form method="dialog"><h2 id="identity-title"></h2><button>×</button></form>'+
    '<p></p><input type="search" id="identity-search" autocomplete="off" autocorrect="off">'+
    '<div id="identity-options"></div>';
  document.body.append(dialog);
  const field=dialog.querySelector('input'),items=dialog.querySelector('#identity-options');
  function choose(next){
    if(!db[next]||id===next)return;
    id=next;relation=makeKinship(db,id);
    label();changed();
  }
  function results(){
    const q=fold(field.value.trim()),words=q.split(/\s+/);
    const found=ids.filter(i=>words.every(w=>names.get(i).includes(w)));
    const rank=i=>!q&&id===i?0:names.get(i)===q?1:names.get(i).startsWith(q)?2:3;
    found.sort((a,b)=>rank(a)-rank(b));
    const fragment=document.createDocumentFragment();
    for(const i of found.slice(0,80)){
      const row=document.createElement('button'),info=document.createElement('small');
      row.type='button';row.dataset.viewer=i;
      row.setAttribute('aria-pressed',String(id===i));
      row.append(db[i].n);
      const parents=db[i].pa.map(k=>db[k].n).join(t(' og ',' and '));
      const year=norwegian()?db[i].y.replace('b. ','f. ').replace('d. ','d. ').replace('bapt. ','døpt ').replace('c. ','ca. '):db[i].y;
      info.textContent=[viewer.relation(i).label,year,parents?t('Barn av ','Child of ')+parents:''].filter(Boolean).join(' · ');
      row.append(info);fragment.append(row);
    }
    items.replaceChildren(fragment);items.scrollTop=0;
    if(!found.length)items.textContent=t('Ingen treff. Prøv deler av navnet.','No results. Try part of the name.');
    if(found.length>80)items.append(t('Skriv mer av navnet for å avgrense søket.','Type more of the name to narrow your search.'));
  }
  function label(){
    const text=t('Jeg er ','I am ')+viewer.name;
    btn.title=btn.ariaLabel=text+t(' · Bytt person',' · Change person');
    btn.setAttribute('aria-haspopup','dialog');
    btn.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg>'+
      '<span class="viewer-full"></span><span class="viewer-given"></span>'+
      '<svg class="dropdown" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>';
    btn.querySelector('.viewer-full').textContent=text;
    btn.querySelector('.viewer-given').textContent=viewer.name.split(' ')[0];
    dialog.querySelector('h2').textContent=t('Hvem er du i treet?','Who are you in the tree?');
    dialog.querySelector('p').textContent=text+'. '+t('Velg et navn for å se slektskap fra den personens ståsted. Valget lagres i denne nettleseren.','Choose a name to see relationships from that person’s perspective. Your selection stays in this browser.');
    dialog.querySelector('form button').ariaLabel=t('Lukk','Close');
    field.placeholder=field.ariaLabel=t('Finn en person','Find a person');
    if(dialog.open)results();
  }
  items.onclick=e=>{
    const choice=e.target.closest('button[data-viewer]');
    if(!choice)return;
    dialog.close();
    const next=+choice.dataset.viewer;
    try{localStorage.setItem(key,next)}catch{}
    choose(next);
  };
  field.oninput=results;
  field.onkeydown=e=>{if(e.key==='Enter')items.querySelector('button')?.click()};
  btn.onclick=()=>{field.value='';results();dialog.showModal();field.focus()};
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  window.addEventListener('family-language',label);
  window.addEventListener('pageshow',e=>{if(e.persisted)choose(saved()||1)});
  window.addEventListener('storage',e=>{if(e.key===key)choose(saved()||1)});
  label();
  return viewer;
}
