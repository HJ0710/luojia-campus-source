// Shared CPU paint pass. Keep this module free of any renderer, DOM or GIS imports.
export const width=1024,height=1536;
const PI=Math.PI,TAU=2*PI;
export function paintTurf(c,natural){
  const W=width,H=height;
  let seed=natural?546:996;
  const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  c.save();c.scale(W/70,H/108);c.translate(35,54);
  const stripes=16;
  for(let j=0;j<stripes;j++){
    c.fillStyle=natural?j%2?'#94a25b':'#9baa63':j%2?'#589451':'#72aa58';
    c.fillRect(-35,-54+j*108/stripes,70,108/stripes+.08)
  }
  for(let i=0;i<2900;i++){
    const x=r()*70-35,z=r()*108-54,w=natural?2+r()*9:1+r()*3;
    const grad=c.createRadialGradient(x,z,0,x,z,w);
    grad.addColorStop(0,r()>.41?'rgba(47,83,37,.083)':'rgba(239,202,103,.096)');
    grad.addColorStop(1,'rgba(83,123,53,0)');c.fillStyle=grad;c.fillRect(x-w,z-w,w*2,w*2)
  }
  c.strokeStyle=natural?'rgba(255,253,220,.78)':'#f3f5dc';c.fillStyle=c.strokeStyle;c.lineWidth=.155;
  c.strokeRect(-34,-52.5,68,105);
  c.beginPath();c.moveTo(-34,0);c.lineTo(34,0);c.stroke();
  function arc(x,z,r,a=0,b=TAU,fill=false){
    c.beginPath();c.arc(x,z,r,a,b);if(fill)c.fill();else c.stroke()
  }
  arc(0,0,9.15);arc(0,0,.17,0,TAU,true);
  for(const d of [-1,1]){
    c.strokeRect(-20.16,52.5*d,40.32,-d*16.5);
    c.strokeRect(-9.16,52.5*d,18.32,-d*5.5);
    arc(0,41.5*d,.15,0,TAU,true);const a=-PI*.5*d;
    arc(0,41.5*d,9.15,a-.925,a+.925);
    for(const s of [-1,1]){
      const b=Math.atan2(-d,-s);arc(34*s,52.5*d,1,b-PI/4,b+PI/4)
    }
  }
  c.restore();
  const img=c.getImageData(0,0,W,H),px=img.data;
  for(let j=0;j<px.length;j+=4){const n=(r()-.5)*37;px[j]+=n;px[j+1]+=n;px[j+2]+=n}
  // This readback already contains the final grain, so the worker can transfer
  // its backing buffer directly without another putImageData/getImageData pass.
  return img;
}
