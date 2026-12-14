// Input devices and file URLs say nothing about visual quality. The lighter
// rendering mode is always an explicit user choice. A small device first spends
// less on speculative work, while preserving the same reference camera image.
const query=new URLSearchParams(location.search);
export const handheld=matchMedia('(pointer:coarse)').matches&&innerWidth*innerHeight<1650000;
let preference;
try{preference=localStorage.getItem('luojia-v3-detail')}catch{}
export const lite=(query.get('mode')??preference)==='lite';
export const detail=lite?'lite':'balanced';
export const constrained=handheld||(navigator.deviceMemory??8)<=4;
export function switchDetail(mode,view=null){
  try{localStorage.setItem('luojia-v3-detail',mode)}catch{}
  const next=new URL(location.href);next.searchParams.delete('trail');next.searchParams.set('mode',mode);if(view)next.searchParams.set('view',view);location.replace(next.href)
}
