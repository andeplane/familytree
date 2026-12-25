import {geometry} from './layout.js';

// Interpolate card positions and recompute the junctions from the very same
// positions. A new click can start from a frame already in progress.
export function animate(graph,anchor,onEnd) {
  const moves=[];
  for (const node of graph.nodes) {
    const old=anchor.byCard.get(node.id+'@'+node.g);
    const x=node.x, y=node.y;
    const dx=old.x+graph.dx-x, dy=old.y+graph.dy-y;
    if(!dx&&!dy)continue;
    moves.push({node,x,y,dx,dy});
    node.moving=true;
  }
  if(!moves.length){onEnd();return;}
  const lines=graph.links.filter(e=>e.el&&(e.pair?e.pair.some(p=>p.moving):e.child.moving||e.child.parents.some(p=>p.moving)));
  const start=performance.now();
  let frame;
  function tick(t){
    const u=Math.max(0,1-(t-start)/430);
    const remaining=u*u*(3-2*u);
    for(const {node,x,y,dx,dy} of moves){
      node.x=x+dx*remaining;
      node.y=y+dy*remaining;
      if(node.el)node.el.style.transform=u?'translate('+dx*remaining+'px,'+dy*remaining+'px)':'';
    }
    for(const e of lines){
      const {path,joint}=geometry(e);
      for(const segment of e.segments)segment.setAttribute('d',path);
      if(e.dot){e.dot.setAttribute('cx',joint[0]);e.dot.setAttribute('cy',joint[1]);}
    }
    if(u)frame=requestAnimationFrame(tick);
    else onEnd();
  }
  tick(start);
  return finish=>{
    cancelAnimationFrame(frame);
    if(finish)tick(start+500);
  };
}
