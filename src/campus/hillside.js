// Roof outlines in local metres. The former hydraulic laboratory (103752743)
// is a two-storey building. Eave and ridge heights are from the conservation
// tender. The roof sweep and pavilion shapes are inferred from aerial photos.
import {uvToWorld} from '../geo.js';
const shapes={
  103752743:{x:774.96,z:-399.93,yaw:.1027,w:80.74,d:25.8,lip:7.22,drift:-.62,hip:7.7,finish:9},
  1382740439:{x:788.2,z:-318.55,yaw:.138,w:28.8,d:12.45,lip:5.96,drift:0,hip:4.6,finish:8}
};
export const historicRoof=id=>shapes[id];
export function slopeRoof(a,base,ridge,quad){
  const {w,d,lip,drift,hip,finish}=a,h=base+lip,H=base+ridge;
  const edge=w*.5,end=d*.5,span=edge-hip;
  const tile=(x,y,z,u,v,b=1,m=finish)=>{
    const [xx,zz]=uvToWorld(a,x,z+drift);
    return [xx,y,zz,u/5,v/5,m,b]
  };
  // Connected ruled strips for a slightly concave Chinese hipped roof.
  const pitch=t=>h+(H-h-.12)*Math.pow(t,1.37);
  const upturn=(x,t)=>.46*Math.pow(Math.abs(x),10)*(1-t)**3;
  const steps=7;
  for(const side of [-1,1]){
    const slope=(u,t)=>tile(u*(edge-hip*t),pitch(t)+upturn(u,t),side*end*(1-t),u*edge,t*end,.91+.09*t);
    const corner=(u,t)=>tile(side*(edge-hip*t),pitch(t)+upturn(u,t),u*end*(1-t),u*end,t*hip,.89+.11*t);
    for(const [fn,n] of [[slope,36],[corner,12]]){
      for(let i=0;i<n;i++){
        const s=i*2/n-1,b=s+2/n;
        for(let k=0;k<steps;k++){
          const t=k/steps,q=(k+1)/steps;
          quad(fn(s,t),fn(b,t),fn(b,q),fn(s,q))
        }
        const low=u=>{const p=fn(u,0);p[1]-=.32;p[5]=11;p[6]=.82;return p};
        const rim=u=>{const p=fn(u,0);p[5]=11;p[6]=1.34;return p};
        quad(low(s),low(b),rim(b),rim(s));
        const inner=u=>{const p=fn(u,.17);p[1]=h-.29;p[5]=11;p[6]=.62;return p};
        quad(low(s),inner(s),inner(b),low(b));
      }
    }
    // Highlighting the ridge with a pair of narrow glazed edging tiles
    // keeps the ridge visible from the athletics ground.
    const cap=(x,z,y)=>tile(x,y,z,x,z,1.13,11);
    quad(cap(-span,side*.2,H-.21),cap(span,side*.2,H-.21),cap(span,0,H),cap(-span,0,H));
  }
}
