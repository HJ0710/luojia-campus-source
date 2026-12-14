// Screen coordinates are in CSS pixels. A clockwise 90-degree rotation moves
// the local origin to the top right of the element's screen-space bounds.
export function localPoint(event,element){
  const rect=element.getBoundingClientRect();
  return document.body.classList.contains('rotated')
    ? {x:event.clientY-rect.top,y:rect.right-event.clientX}
    : {x:event.clientX-rect.left,y:event.clientY-rect.top};
}
