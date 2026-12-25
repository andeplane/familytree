// A WheelEvent has no device identifier. A stream of small or diagonal
// deltas is usually a trackpad, while mouse notches come in larger steps.
// Leave trackpad panning to the browser so momentum stays native.
export function enableBoard(viewport,{zoomAt,getScale,step,fit,centre,reset,onPan}){
  const $=id=>document.getElementById(id);
  const options=$('board-options');
  const mode=$('wheel-mode');
  const setting='hafreager.wheel';
  try{
    const saved=localStorage.getItem(setting);
    if(['mouse','trackpad'].includes(saved))mode.value=saved;
  }catch{}
  mode.onchange=()=>{try{localStorage.setItem(setting,mode.value)}catch{}};
  const available=()=>getScale()&&!viewport.closest('[inert]')&&!document.querySelector('dialog[open]');
  const help=()=>{
    $('focus-selected').disabled=$('locate').disabled;
    options.showModal();
    options.querySelector('.results').scrollTop=0;
  };
  $('zoom-level').onclick=help;
  $('fit-tree').onclick=fit;
  for(const [id,action] of [['fit-visible',fit],['focus-selected',centre],['actual-size',reset]]){
    $(id).onclick=()=>{options.close();action()};
  }

  let lastWheel=-Infinity,pan=false;
  viewport.addEventListener('wheel',event=>{
    if(!getScale()||event.defaultPrevented)return;
    const pinch=event.ctrlKey||event.metaKey;
    if(!pinch){
      if(event.shiftKey||mode.value==='trackpad')return;
      if(mode.value==='auto'){
        const now=performance.now();
        if(now-lastWheel>180)pan=false;
        lastWheel=now;
        if(event.deltaX||(!event.deltaMode&&Math.abs(event.deltaY)<40))pan=true;
        if(pan)return;
      }
    }
    if(!event.deltaY)return;
    event.preventDefault();
    const unit=event.deltaMode===1?36:event.deltaMode===2?viewport.clientHeight:1;
    const delta=event.deltaY*unit*(pinch ? .009 : .0023);
    const factor=Math.exp(-Math.max(-.65,Math.min(.65,delta)));
    zoomAt(getScale()*factor,event.clientX,event.clientY);
  },{passive:false});

  // Desktop Safari uses gesture events for trackpad pinch. Touchscreens
  // already have a two-contact handler in pinch.js.
  if(!navigator.maxTouchPoints && 'GestureEvent' in window){
    let scale=1;
    viewport.addEventListener('gesturestart',event=>{event.preventDefault();scale=getScale()});
    viewport.addEventListener('gesturechange',event=>{
      event.preventDefault();
      zoomAt(scale*event.scale,event.clientX,event.clientY);
    });
  }

  let space=false,drag=null,ignoreClick=false;
  function releaseSpace(){
    space=false;
    viewport.classList.remove('hand');
  }
  function finishDrag(){
    drag=null;
    viewport.classList.remove('panning');
    setTimeout(()=>ignoreClick=false,0);
  }
  window.addEventListener('blur',()=>{releaseSpace();finishDrag()});
  window.addEventListener('keyup',event=>{if(event.code==='Space')releaseSpace()});
  window.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||!available())return;
    if(event.target.closest('input,textarea,select,[contenteditable]'))return;
    if(event.code==='Space'){
      if(event.target.closest('button,a,summary')&&event.target.matches(':focus-visible'))return;
      event.preventDefault();
      space=true;
      viewport.classList.add('hand');
      return;
    }
    const key=event.key;
    if(key==='+'||key==='=')step(1);
    else if(key==='-'||key==='−')step(-1);
    else if(key==='0'||event.code==='Digit0')reset();
    else if(key==='1'||event.code==='Digit1'||key==='f')fit();
    else if(key==='2'||event.code==='Digit2')centre();
    else if(key==='?')help();
    else return;
    event.preventDefault();
  });

  viewport.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'||event.button>1)return;
    const forced=space||event.button===1;
    if(forced)event.preventDefault();
    ignoreClick=forced;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,started:false};
  });
  viewport.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id||!event.buttons)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.started){
      if(Math.hypot(dx,dy)<5)return;
      viewport.setPointerCapture(event.pointerId);
      drag.started=ignoreClick=true;
      viewport.classList.add('panning');
      onPan();
    }
    viewport.scrollLeft=drag.left-dx;
    viewport.scrollTop=drag.top-dy;
  });
  for(const type of ['pointerup','pointercancel']){
    window.addEventListener(type,event=>{if(drag?.id===event.pointerId)finishDrag()});
  }
  viewport.addEventListener('click',event=>{
    if(ignoreClick&&event.detail){event.preventDefault();event.stopPropagation()}
  },true);
}
