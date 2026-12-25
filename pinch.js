// Leave single-finger gestures to the scrollable viewport, including its inertia.
export function enablePinch(viewport,{getScale,zoomAt,min,max}){
  let previous=null, pending=null, frame=0, pinching=false, ignoreClickUntil=0;
  const inside=e=>Array.from(e.touches).filter(t=>viewport.contains(t.target));
  function measure(a,b){
    return {
      a:a.identifier,b:b.identifier,
      x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
      distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
    };
  }
  function commit(){
    frame=0;
    if(!pending)return;
    const {x,y,distance}=pending;
    const value=Math.min(max,Math.max(min,getScale()*distance/previous.distance));
    zoomAt(value,x,y,previous.x,previous.y);
    previous=pending;
    pending=null;
  }
  function move(e){
    if(e.cancelable)e.preventDefault();
    if(!previous)return;
    const touches=inside(e);
    const a=touches.find(t=>t.identifier===previous.a);
    const b=touches.find(t=>t.identifier===previous.b);
    if(!a||!b)return;
    pending=measure(a,b);
    if(!frame)frame=requestAnimationFrame(commit);
  }
  function contacts(e){
    const touches=inside(e);
    if(!pinching){
      if(e.type!=='touchstart')return;
      ignoreClickUntil=0;
      if(touches.length<2)return;
      pinching=true;
      viewport.addEventListener('touchmove',move,{passive:false});
    }
    if(e.cancelable)e.preventDefault();
    // Extra fingers must not disturb the active pair. Rebase when one leaves.
    if(previous && touches.some(t=>t.identifier===previous.a) &&
       touches.some(t=>t.identifier===previous.b))return;
    cancelAnimationFrame(frame);
    frame=0;
    if(e.type==='touchcancel')pending=null;
    else commit();
    previous=touches.length>=2 ? measure(touches[0],touches[1]) : null;
    if(!touches.length){
      pinching=false;
      viewport.removeEventListener('touchmove',move);
      ignoreClickUntil=performance.now()+450;
    }
  }
  for(const type of ['touchstart','touchend','touchcancel']){
    viewport.addEventListener(type,contacts,{passive:false});
  }
  // Some touch browsers synthesize a click when the last finger leaves a card.
  viewport.addEventListener('click',e=>{
    if(!pinching && performance.now()>=ignoreClickUntil)return;
    if(!e.detail || e.pointerType==='mouse' || e.sourceCapabilities?.firesTouchEvents===false)return;
    e.preventDefault();
    e.stopPropagation();
  },true);
}
