// Use a recorded interval, never an assumed average lifespan. A home is
// shown with its source year so the viewer can distinguish it from a move.
export function record(id,p,locations=[]){
  const dated=locations.filter(l=>l.type!=='birth'&&l.year).sort((a,b)=>a.year-b.year);
  const dates=[...p.y.matchAll(/\b\d{4}\b/g)].map(m=>+m[0]);
  const years=dates.concat(locations.filter(l=>l.year).map(l=>l.year));
  return {id,p,locations,dated,first:Math.min(...years),last:Math.max(...years)};
}
export function locationAt(r,year){
  const home=r.dated.filter(e=>e.year<=year).at(-1);
  return home || r.locations.find(e=>e.type==='birth') ||
    r.locations.find(e=>e.type==='origin'&&!e.year) ||
    (year===Infinity?r.locations[0]:undefined);
}
export function visibleIn(r,year){
  return year===Infinity||r.first<=year&&r.last>=year;
}

// A broader place name can refer to the very same home.
const includesArea={
  Rendalen:['Ytre Rendal','Øvre Rendal'],
  Nome:['Holla','Lunde'],
  Skien:['Gjerpen']
};

// Always compare with the preceding calendar year, even after a seek.
// Never derive a journey from changing zoom, filters or cluster centres.
export function changesAt(records,year){
  const moves=[],arrivals=[];
  if(Number.isFinite(year))for(const r of records){
    if(!visibleIn(r,year))continue;
    const to=locationAt(r,year);
    if(!to?.area)continue;
    const from=visibleIn(r,year-1)&&locationAt(r,year-1);
    if(!from?.area){
      // A baptism, estimated birth or first recorded address isn't a birth.
      const born=Number(r.p.y.match(/^b\. (\d{4})\b/)?.[1]);
      const birth=r.locations.find(e=>e.type==='birth'&&e.area===to.area&&(e.year??born)===year);
      arrivals.push({r,to,birth});
    }
    else if(to.type==='home'&&to.year===year&&['home','birth'].includes(from.type)&&
      from.area!==to.area&&!includesArea[from.area]?.includes(to.area)&&
      !includesArea[to.area]?.includes(from.area)){
      moves.push({r,from,to});
    }
  }
  return {moves,arrivals};
}

// A timestamp is continuous. At an integer the interval ending in that
// year is complete, so a saved year always resolves to the same snapshot.
export function intervalAt(time,first,last){
  const position=Math.min(last,Math.max(first,time));
  const year=Math.ceil(position);
  return {year,phase:position-(year-1)};
}

export function birthProgress(phase){
  return Math.max(0,Math.min(1,(phase-.25)/.75));
}
