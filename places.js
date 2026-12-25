// Location facts and their source keys are shared between the tree and the map.
export function placeLabel(event,nb,short=false){
  if(!event)return nb?'Sted ukjent':'Place unknown';
  let name=event.place;
  if(short&&name.length>(event.type==='home'?12:17))name=name.split(' under ')[0].split(',')[0];
  if(short&&name.length>17&&event.area)name=event.area;
  if(event.type==='birth')return (nb?'Født · ':'Born · ')+name;
  if(event.type==='origin'){
    const label=event.year?(nb?'Oppgitt i ':'Listed in ')+event.year:(nb?'Fra':'From');
    return label+' · '+name;
  }
  const year=event.year?' '+event.year:'';
  return (nb?'Bodde':'Lived')+year+' · '+name;
}
export function copyLink(path,nb){
  return path+(!nb&&path.endsWith('.html')?'#en':'');
}
export function entryLink(key,nb){
  return 'references/?lang='+(nb?'nb':'en')+'#'+key;
}
