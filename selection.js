export function traceLineage(root) {
  const cards = new Set(), ids = new Set(), children = new Map(), rows = [];
  let row = root ? [root] : [];
  while (row.length) {
    rows.push(row.sort((a, b) => a.x - b.x));
    const next = [];
    for (const child of row) {
      for (const parent of new Set(child.parents)) {
        if (parent === root) continue;
        // Visit each card once, but keep every path through a shared ancestor.
        if (!cards.has(parent)) {
          cards.add(parent);
          ids.add(parent.id);
          children.set(parent, []);
          next.push(parent);
        }
        children.get(parent).push(child);
      }
    }
    row = next;
  }
  return { cards, ids, children, rows };
}

// Group a parent junction and all its child stems into one interactive line.
// A second partner or a single known parent gets a separate family.
export function indexFamilies(links) {
  const families = [], byPair = new Map();
  for (const link of links) {
    const parents = link.pair || link.child.parents;
    const key = parents[0].g + ':' + parents.map(p => p.id).sort((a,b) => a-b).join('-');
    let family = byPair.get(key);
    if (!family) {
      family = {index:families.length, parents, children:[], links:[]};
      byPair.set(key, family);
      families.push(family);
    }
    family.links.push(link);
    link.family = family;
    if (link.child) {
      family.parents = parents;
      family.children.push(link.child);
    }
  }
  return families;
}
