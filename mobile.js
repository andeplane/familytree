// On phones the bottom panel has a short summary and a full reading view.
// Only the grip or title captures a drag in reading mode, leaving native
// scrolling and link activation available everywhere else.
export function enableDrawer(sheet, narrow, expand) {
  let drag;
  const title = '#grip,.identity,#family-panel h2';
  sheet.addEventListener('pointerdown', e => {
    if (!narrow.matches || e.button !== 0 || !e.isPrimary) return;
    const big = sheet.classList.contains('big');
    if (!e.target.closest(title) && (big || e.target.closest('a,button,#family-list'))) return;
    drag = {id:e.pointerId, y:e.clientY, start:sheet.offsetHeight, big, moving:false};
  });
  sheet.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dy = drag.y - e.clientY;
    if (!drag.moving && Math.abs(dy) < 6) return;
    if (!drag.moving) {
      sheet.setPointerCapture(e.pointerId);
      sheet.classList.add('dragging');
      drag.moving = true;
    }
    sheet.style.height = drag.start + dy + 'px';
  });
  function finish(e) {
    // Moving touch capture from the title to the sheet sends a bubbling loss
    // from the title. The sheet itself still owns that pointer.
    if (e.type==='lostpointercapture' && e.target!==sheet) return;
    if (drag?.id !== e.pointerId) return;
    const {y, moving, big} = drag;
    drag = null;
    sheet.classList.remove('dragging');
    sheet.style.removeProperty('height');
    if (e.type !== 'pointerup') return;
    if (moving) {
      const dy = y - e.clientY;
      expand(Math.abs(dy) > 38 ? dy > 0 : big);
    } else if (e.target.closest(title)) expand(!big);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) sheet.addEventListener(type,finish);
}

// The software keyboard can reduce the visual viewport without resizing
// the layout viewport. Keep dialog controls and results above its top edge.
export function fitDialogs() {
  const view = window.visualViewport;
  if (!view) return;
  const fit = () => {
    const root = document.documentElement;
    if (view.scale !== 1) return;
    root.style.setProperty('--view-height',view.height+'px');
    root.style.setProperty('--view-top',view.offsetTop+'px');
    root.classList.toggle('short-view',view.height<440);
  };
  view.addEventListener('resize', fit);
  view.addEventListener('scroll', fit);
  fit();
}
