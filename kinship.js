// Relationships in this file are always those of the target to the viewer.
// Use the original records, not translated notes, names or screen positions.
const sex = p => p?.sex === 'M' || p?.sex === 'F' ? p.sex :
  p?.asParent === 'Father' ? 'M' : p?.asParent === 'Mother' ? 'F' : '';
const choose = (s, m, f, neutral) => s === 'M' ? m : s === 'F' ? f : neutral;
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' :
  ['', 'st', 'nd', 'rd'][n % 10] || 'th');
const NorwegianCousins = ['', 'Søskenbarn', 'Tremenning', 'Firmenning', 'Femmenning',
  'Seksmenning', 'Sjumenning', 'Åttemenning', 'Nimenning', 'Timenning',
  'Ellevemenning', 'Tolvmenning', 'Trettenmenning', 'Fjortenmenning', 'Femtenmenning'];
const great = (n, nb) => n === 0 ? '' :
  (n === 1 ? '' : n + '× ') + (nb ? 'tipp' : 'great-');

function vertical(depth, up, s, first, nb) {
  if (!nb) {
    const who = up ? choose(s,'father','mother','parent') : choose(s,'son','daughter','child');
    return depth === 1 ? who : great(depth-2,false) + 'grand' + who;
  }
  if (depth === 1) return up ? choose(s,'far','mor','forelder') : choose(s,'sønn','datter','barn');
  if (depth === 2) {
    if (!up) return 'barnebarn';
    if (s && first) return (first === 'M' ? 'far' : 'mor') + (s === 'M' ? 'far' : 'mor');
    return choose(s,'bestefar','bestemor','besteforelder');
  }
  return great(depth-3,true) + 'olde' + (up ? choose(s,'far','mor','forelder') : 'barn');
}

function collateral(up, down, s, half, nb) {
  const prefix = half ? (nb ? 'halv' : 'half-') : '';
  if (up === down) return prefix + (nb ? choose(s,'bror','søster','søsken') :
    choose(s,'brother','sister','sibling'));
  const older = up > down;
  const n = Math.max(up, down) - 2;
  if (!s) {
    const sibling = prefix + (nb ? 'søsken' : 'sibling');
    if (older) return nb ? sibling + ' til din ' + vertical(n+1,true,'','',true) :
      vertical(n+1,true,'','',false) + '’s ' + sibling;
    return sibling + (nb ? 's ' : '’s ') + vertical(n+1,false,'','',nb);
  }
  const who = nb ? older ? choose(s,'onkel','tante') : choose(s,'nevø','niese') :
    older ? choose(s,'uncle','aunt') : choose(s,'nephew','niece');
  if (!nb) return great(n,false) + prefix + who;
  return prefix + (n === 0 ? '' : n === 1 ? 'grand' : great(n-2,true) + 'olde') + who;
}

// Build once per viewer. Only parent edges can establish common ancestry.
// Family links can explain a connection even where no ancestry is shared.
function index(db) {
  const ids = Object.keys(db).map(Number);
  const parents = new Map(), unions = new Map(), nearby = new Map();
  const has = id => Number.isSafeInteger(id) && id > 0 && !!db[id];
  for (const id of ids) {
    parents.set(id, new Set((db[id].pa || []).map(Number).filter(has)));
    unions.set(id, new Map());
  }
  function union(a,b,kids,text) {
    if (!has(b) || a === b) return;
    let u = unions.get(a).get(b);
    if (!u) {
      u = {children:new Set(),married:false};
      unions.get(a).set(b,u);
      unions.get(b).set(a,u);
    }
    for (const child of kids) u.children.add(child);
    // A marriage announcement alone doesn't establish a completed wedding.
    if (/^Married\b/i.test(text || '')) u.married = true;
  }
  for (const id of ids) {
    for (const [partner, children, text] of db[id].fam || []) {
      const kids = (children || []).map(Number).filter(has);
      union(id,+partner,kids,text);
      for (const child of kids) {
        parents.get(child).add(id);
        if (has(+partner)) parents.get(child).add(+partner);
      }
    }
  }
  for (const [child, group] of parents) {
    const [a,b] = group;
    if (group.size === 2) union(a,b,[child]);
  }
  for (const id of ids) nearby.set(id,new Set([...parents.get(id),...unions.get(id).keys()]));
  for (const [child, group] of parents) {
    for (const parent of group) nearby.get(parent).add(child);
  }
  return {parents, unions, nearby, has};
}

// A breadth-first traversal also handles pedigree collapse. An ancestor may
// occur in several generations. Keep the shortest actual chain to each one.
function pathsFrom(start, graph) {
  const paths = new Map([[start,[start]]]);
  for (const [id,path] of paths) {
    for (const next of graph.get(id)) if (!paths.has(next)) paths.set(next,[...path,next]);
  }
  return paths;
}

const related = (db, a, b, key) =>
  db[a]?.[key]?.some(id => +id === b) || db[b]?.[key]?.some(id => +id === a);

function commonLine(db, parents, left, right) {
  let up, down, a, b, distance = Infinity;
  for (const [id,l] of left) {
    const r = right.get(id);
    if (!r) continue;
    const u = l.length-1, d = r.length-1;
    if (u+d > distance || (u+d === distance && Math.max(u,d) >= Math.max(up,down))) continue;
    a = l; b = r; up = u; down = d; distance = u+d;
  }
  if (!a) return null;
  const x = a.at(-2), y = b.at(-2);
  // Only compare the two branches at the fork. A shared parent in an
  // incomplete record is not, on its own, evidence for half-siblings.
  const shared = [...parents.get(x)].filter(id => parents.get(y).has(id));
  const half = shared.length === 1 && !!(related(db,x,y,'half') ||
    (parents.get(x).size === 2 && parents.get(y).size === 2));
  const path = [...a,...b.slice(0,-1).reverse()];
  return {up,down,shared,half,path};
}

function lineWords(db, info, nb) {
  const {up,down,path,kind,degree,gap,half,shared} = info;
  const s = sex(db[path.at(-1)]);
  const first = sex(db[path[1]]);
  if (kind === 'self') return {label:nb?'Deg':'You'};
  if (kind === 'ancestor' || kind === 'descendant')
    return {label:capital(vertical(up+down,!!up,s,first,nb))};
  if (kind === 'cousin') {
    const name = nb ? NorwegianCousins[degree] || ('Slektning i ' + (degree+1) + '. ledd') :
      ordinal(degree) + ' cousin';
    let label = name, short = name;
    if (gap) {
      const above = up>down;
      const direction = nb ? above?'over deg':'under deg' : above?'above you':'below you';
      const unit = nb ? gap===1?'generasjon':'generasjoner' : gap===1?'generation':'generations';
      label += ' · '+gap+' '+unit+' '+direction;
      short += ' · '+gap+(nb ? above?' opp':' ned' : above?' up':' down');
    }
    if (half) {
      if (degree===1 && !gap) {
        const grand = vertical(2,true,sex(db[shared[0]]),'',nb);
        label += (nb?' · én felles ':' · one shared ') + grand;
      } else label += nb?' · via halvsøsken':' · through half-siblings';
    }
    return {label,short};
  }
  const word = capital(collateral(up,down,s,half,nb));
  if (kind === 'sibling' && half && shared.length) {
    const parent = vertical(1,true,sex(db[shared[0]]),'',nb);
    return {label:word+(nb?' · samme ':' · shared ')+parent,short:word};
  }
  return {label:word};
}

/**
 * makeKinship(people, viewerId)(targetId, nb = true) returns a standalone
 * label, card-sized short label and path of numeric IDs, viewer first.
 * shared contains the closest common parent(s) at the chosen branch fork.
 * up and down count parent and child steps for relatives. A cousin's degree
 * starts at 1 and gap is the absolute generation difference. up > down means
 * the cousin belongs to an earlier generation. side refers to the viewer.
 * uncertain is a separate flag, so callers can display their own caveat.
 * Recreate the lookup if the underlying family records are edited.
 */
export function makeKinship(db,viewerId) {
  const viewer = Number(viewerId);
  const {parents,unions,nearby,has} = index(db);
  if (!has(viewer)) throw new RangeError('Unknown viewer ' + viewerId);
  const familyPaths = pathsFrom(viewer,nearby);
  const lines = new Map();
  function ancestors(id) {
    if (!lines.has(id)) lines.set(id,pathsFrom(id,parents));
    return lines.get(id);
  }
  const tentative = id => /^(Probable link|Single-source lead)$/.test(db[id]?.t);
  function describe(a,b) {
    const base = {path:[a],shared:[],degree:0,gap:0,up:0,down:0,half:false};
    if (a===b) return {...base,kind:'self'};
    const left = ancestors(a), right = ancestors(b);
    if (left.has(b)) {
      const path = left.get(b);
      return {...base,kind:'ancestor',path,up:path.length-1};
    }
    if (right.has(a)) {
      const path = [...right.get(a)].reverse();
      return {...base,kind:'descendant',path,down:path.length-1};
    }
    const union = unions.get(a).get(b);
    if (union) {
      // In several older families a married couple also shared ancestors.
      // The union is the direct link. Keep the separate blood route intact.
      const overlap = commonLine(db,parents,left,right);
      const partner = {...base,kind:'partner',path:[a,b]};
      if (overlap) partner.also = collateralInfo(overlap);
      return partner;
    }
    const common = commonLine(db,parents,left,right);
    if (common) return collateralInfo(common);
    if (related(db,a,b,'sib') || related(db,a,b,'half'))
      return {...base,kind:'sibling',up:1,down:1,path:[a,b],half:!!related(db,a,b,'half')};
    const path = a===viewer ? familyPaths.get(b) : pathsFrom(a,nearby).get(b);
    return {...base,kind:path?'connected':'unknown',path:path||[]};
  }

  function collateralInfo(common) {
    const {up,down} = common;
    const degree = Math.min(up,down)-1;
    const kind = degree ? 'cousin' : up===down ? 'sibling' : up>down ? 'auntUncle' : 'nieceNephew';
    return {...common,kind,degree,gap:degree?Math.abs(up-down):0};
  }

  function connection(info,nb) {
    const path = info.path, target = path.at(-1);
    const name = i => db[i].n;
    const first = i => name(i)==='Jan Jakob Hafreager'?'Jan Jakob':name(i).split(' ')[0];
    const of = nb ? ' til ' : ' of ';
    const names = ids => {
      const parts = ids.map(first);
      const end = parts.pop();
      return parts.length ? parts.join(', ')+(nb?' og ':' and ')+end : end;
    };
    let link;
    for (let i=path.length-1; i>0; i--) {
      const union = unions.get(path[i-1]).get(path[i]);
      if (union) {
        link = {a:path[i-1],b:path[i],union};
        break;
      }
    }
    if (!link) return {label:nb?'Ingen kjent forbindelse':'No known connection'};
    const {a,b,union} = link;
    const children = [...union.children];
    const couple = union.married ? (nb?'Ektefelle':'Spouse') :
      children.length ? (nb?'Medforelder':'Co-parent') : 'Partner';
    if (info.kind==='partner') {
      let label = !union.married && children.length ?
        (nb?'Dere har barn sammen':'You have children together') : couple;
      if (info.also) {
        const blood = lineWords(db,info.also,nb).label;
        label += ' · '+blood;
      }
      return {label,short:couple};
    }
    // Two people may have siblings in common without sharing a parent.
    const siblings = (db[viewer].half || []).map(Number).filter(i =>
      has(i) && related(db,target,i,'half'));
    if (siblings.length) {
      const word = collateral(1,1,sex(db[target]),true,nb);
      const label = capital(word)+of+names(siblings);
      const short = capital(word)+of+first(siblings[0]);
      return {label,short:label.length<=25?label:short};
    }
    if (target===b) {
      if (union.married || !children.length)
        return {label:couple+of+name(a),short:couple+of+first(a)};
      const share = nb?'Har barn med ':'Co-parent with ';
      if (children.length<=3 && !children.some(tentative)) {
        const parent = vertical(1,true,sex(db[target]),'',nb);
        const label = capital(parent)+of+names(children);
        return {label, short:label.length<=25?label:share+first(a)};
      }
      return {label:share+name(a),short:share+first(a)};
    }
    // The suffix after the final partnership is a line of descent,
    // ancestry or collateral kinship from that partner to the target.
    const suffix = describe(b,target);
    if (suffix.kind==='connected'||suffix.kind==='unknown') return {label:'Via '+name(b)};
    const word = lineWords(db,suffix,nb).label.split(' · ')[0];
    const suffixOf = nb && suffix.kind==='descendant'?' av ':of;
    let label = word+suffixOf+name(b);
    if (suffix.kind==='cousin' && suffix.gap) {
      const above = suffix.up>suffix.down;
      label+=' · '+suffix.gap+(nb?(above?' ledd over':' ledd under'):(above?' up':' down'));
    }
    if (a!==viewer) label+=' · via '+name(a);
    const short = word+suffixOf+first(b);
    return {label,short:short.length<=25?short:'Via '+first(b)};
  }

  const cache = new Map();
  return (targetId,nb=true) => {
    const target = Number(targetId);
    if (!has(target)) throw new RangeError('Unknown person ' + targetId);
    let item = cache.get(target);
    if (!item) {
      const info = describe(viewer,target);
      const {path,shared} = info;
      const first = path[1];
      const side = parents.get(viewer).has(first) && !(info.up===1 && shared.length>1) ?
        choose(sex(db[first]),'father','mother','') : '';
      const uncertain = info.kind==='unknown' || (viewer!==target &&
        (path.some(tentative) || shared.some(tentative) || !!info.also?.path.some(tentative)));
      item = {info:{...info,side,uncertain}};
      cache.set(target,item);
    }
    const lang = nb?'nb':'en';
    if (!item[lang]) {
      const info = item.info;
      const words = ['connected','partner','unknown'].includes(info.kind) ?
        connection(info,nb) : lineWords(db,info,nb);
      const short = words.short || words.label;
      item[lang] = {...info,label:words.label,short:short.length<=25 ? short :
        info.kind==='connected' ? 'Via '+db[info.path.at(-2)].n.split(' ')[0] : short};
    }
    return item[lang];
  };
}
