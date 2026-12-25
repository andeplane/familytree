// In Norwegian, first cousins are søskenbarn and second cousins are tremenninger.
// "Removed" measures the difference in generation, independently of the degree.
const labels = {
  'Starting person':'Utgangspunkt', Father:'Far', Mother:'Mor', Parent:'Forelder',
  Grandfather:'Bestefar', Grandmother:'Bestemor', Sister:'Søster', Uncle:'Onkel', Aunt:'Tante',
  'Half-uncle':'Halvonkel', 'Half-aunt':'Halvtante', 'Great-grandfather':'Oldefar', 'Great-grandmother':'Oldemor',
  'By marriage or partnership':'Inngiftet eller partner', 'Ola’s paternal family':'På farssiden til Ola',
  'Father of Simen and Odd':'Far til Simen og Odd', 'Father of Astri and Oda':'Far til Astri og Oda',
  'Mother of Kari and Maren':'Mor til Kari og Maren', 'Mother of Eline and Erle':'Mor til Eline og Erle',
  'Brother of Eline and Erle':'Bror til Eline og Erle', 'Mikael’s father':'Far til Mikael',
  'shared father':'samme far', 'shared mother':'samme mor', 'shared grandmother':'samme bestemor',
  'Compiled history':'Sammenstilt slektshistorie', 'Probable link':'Sannsynlig slektskap',
  'Single-source lead':'Én kilde · ubekreftet', 'Family account':'Opplysninger fra familien'
};
const cousins=['','Søskenbarn','Tremenning','Firmenning','Femmenning','Seksmenning'];
export function removed(role) {
  return role.includes('once removed') ? 1 : role.includes('twice removed') ? 2 :
    Number(role.match(/(\d+) times removed/)?.[1] || 0);
}
export function norwegian(value, id) {
  if (!value) return '';
  const [role,qualifier] = value.split(' · ');
  if (qualifier) return norwegian(role, id)+' · '+norwegian(qualifier);
  const close = {4:'Farfar', 5:'Farmor', 6:'Morfar', 7:'Mormor'};
  if (close[id] && /^Grand/.test(role)) return close[id];
  if (labels[role]) return labels[role];
  if (role.includes('cousin')) {
    const offset=removed(role);
    return cousins[parseInt(role,10)] + (offset?' · '+offset+(offset===1?' generasjon':' generasjoner')+' fra hverandre':'');
  }
  const ancestor=role.match(/^(\d+)× great-grand(father|mother)$/);
  if (ancestor) {
    const tips=Number(ancestor[1])-1;
    return (tips===1?'Tipp':tips+'× tipp')+'olde'+(ancestor[2]==='father'?'far':'mor');
  }
  if (/^Great-/.test(role)) {
    const levels=role.split('-').length-1;
    return (levels===1?'Grand':levels===2?'Olde':(levels===3?'Tipp':(levels-2)+'× tipp')+'olde')+
      (role.endsWith('aunt')?'tante':'onkel');
  }
  return role;
}
