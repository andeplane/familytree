import {geometry,W,H} from './layout.js';

// Interpolate card positions and recompute the junctions from the very same
// positions. A new click can start from a frame already in progress.
export function animate(graph,anchor,onEnd) {
  // Keep all coordinates current for a second tap mid-transition. Only
  // repaint elements whose path can reach the viewport, with room to pan.
  const left=anchor.scrollX/anchor.scale+graph.dx;
  const top=anchor.scrollY/anchor.scale+graph.dy;
  const right=left+anchor.viewWidth/anchor.scale;
  const bottom=top+anchor.viewHeight/anchor.scale;
  const outside=(x,y)=> (x<left-W ? 1 : x>right+W ? 2 : 0) |
    (y<top-2*H ? 4 : y>bottom+2*H ? 8 : 0);
  const moves=[];
  for (const node of graph.nodes) {
    const old=anchor.byCard.get(node.id+'@'+node.g);
    const x=node.x, y=node.y;
    const dx=old.x+graph.dx-x, dy=old.y+graph.dy-y;
    node.outside=outside(x,y)&outside(x+dx,y+dy);
    if(!dx&&!dy)continue;
    moves.push({node,x,y,dx,dy});
    node.moving=true;
  }
  if(!moves.length){onEnd();return;}
  const lines=graph.links.filter(e=>{
    if(!e.el)return false;
    const ends=e.pair || [e.child,...e.child.parents];
    // A shared outside edge means even a long connecting line misses the view.
    return ends.some(n=>n.moving) && !ends.reduce((mask,n)=>mask & n.outside,15);
  });
  const start=performance.now();
  let frame;
  function tick(t){
    const u=Math.max(0,1-(t-start)/430);
    const remaining=u*u*(3-2*u);
    for(const {node,x,y,dx,dy} of moves){
      node.x=x+dx*remaining;
      node.y=y+dy*remaining;
      if(node.el&&!node.outside)node.el.style.transform=u?'translate('+dx*remaining+'px,'+dy*remaining+'px)':'';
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
