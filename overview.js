const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export function overview(lineage, people, nb, viewer) {
  const rows = lineage.rows;
  if (rows.length < 2) return '';

  const depth = rows.length - 1;
  const height = Math.min(144, 70 + 8 * depth);
  const step = (height - 24) / depth;
  const position = new Map();
  const round = n => Math.round(n * 10) / 10;
  rows.forEach((row, level) => {
    const pitch = Math.min(88, 310 / row.length);
    const y = round(height - 12 - level * step);
    row.forEach((node, i) => position.set(node, {
      x: round(165 + (i - (row.length - 1) / 2) * pitch), y,
      r: level ? round(Math.min(3.4, step * .27, pitch * .34)) : 4.6
    }));
  });

  let paths = '', dots = '';
  for (const [node, {x, y, r}] of position) {
    for (const parent of node.parents) {
      const p = position.get(parent);
      const mid = round((y + p.y) / 2);
      paths += `M${x} ${y}C${x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
    }
    const root = node === rows[0][0];
    dots += `<circle cx="${x}" cy="${y}" r="${r}" data-go="${node.id}" data-row="${node.g}"` +
      (root ? ' fill="#103e3b" stroke="#a8d1c0" stroke-width="2.5"' : '') +
      `><title>${escape(people[node.id].n + ' · ' + viewer.relation(node.id).label)}</title></circle>`;
  }
  const label = nb ? depth + (depth===1?" generasjon tilbake":" generasjoner tilbake") : `${depth} generation${depth === 1 ? '' : 's'} back`;
  return `<section class="overview">
    <div class="overview-title"><h3>${label}</h3><button type="button" id="open-generations">${nb?'Alle navn':'All names'}</button></div>
    <svg width="100%" viewBox="0 0 330 ${height}" role="group" aria-label="${nb?'Aner til':'Ancestors of'} ${escape(people[rows[0][0].id].n)}">
      <rect width="330" height="${height}" rx="10" fill="#edf5ef"/>
      <path d="${paths}" fill="none" stroke="#82afa1" stroke-width=".9"/>
      <g fill="#17635e" stroke="#edf5ef" stroke-width=".55" cursor="pointer">${dots}</g>
    </svg>
  </section>`;
}
