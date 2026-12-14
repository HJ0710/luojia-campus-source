import * as T from 'three';
import {DECK} from '../xinghu-level.js';
import {v,mesh,std,group,box,cyl,flatten} from '../core.js';
const {PI,sin,cos,abs,hypot}=Math;
export const PAVILION={x:94.29,y:DECK,z:593.16,yaw:-.304};
const column=i=>v(2.52*sin((i+.5)*PI/3),0,2.52*cos((i+.5)*PI/3));
export const pavilionFootings=Array.from({length:6},(_,i)=>{
  const p=column(i);return [p.x-.131,p.x+.131,p.z-.131,p.z+.131]
});
export const terrace=(x,z)=>abs(z)<2.67&&abs(x)*.8660254+abs(z)*.5<2.65?0:null;
function beam(parent,m,a,b,r,d=r){
  const center=a.clone().lerp(b,.5),t=b.clone().sub(a);
  const obj=box(parent,m,...center.toArray(),t.length()+.028,r,d);
  obj.quaternion.setFromUnitVectors(v(1,0,0),t.normalize());
  return obj
}
// Same six bays, local axes and roof profile as the authored mesh in tools/xinghu.py.
// One bay faces +Z. Only the four bays away from the two bridge doors have seats.
function eave(u,t){
  const k=abs(2*u-1);
  return v((u-.5)*3.74*t,3.138+2.331*(1-t)**2.34+.60*k**3.3*t**3,3.74*Math.sqrt(.75)*t)
}
function roofSheet(low){
  // A single vertex at the apex avoids zero-area faces. The three broad bands
  // of the distant roof also survive the skyline extractor's area threshold.
  const n=low?4:12,steps=low?[.41,.71,1]:[.09,.2,.34,.49,.65,.8,.91,1];
  const points=eave(.5,0).toArray(),index=[];
  for(const t of steps)for(let i=0;i<=n;i++){
    const k=points.length/3;
    points.push(...eave(i/n,t).toArray());
    if(!i)continue;
    if(k<=n+1)index.push(0,k-1,k);
    else index.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(index);g.computeVertexNormals();
  return g
}
export function makePavilion({grain,low=false}={}){
  const obj=new T.Group(),roof=roofSheet(low);
  const stone=std(0xc8c5b9,grain?{map:grain}:{}),ash=std(0x827f70),damp=std(0x575344),
    wood=std(0x502d24),blue=std(0x2c534e),ochre=std(0xbf925c),
    tile=std(0xa44936,{side:T.DoubleSide,roughness:.57}),trim=std(0xc65c3b,{roughness:.4});
  const hex=(lo,hi,r,m)=>{cyl(obj,m,0,(lo+hi)/2,0,r,hi-lo,6).rotation.y=PI/6};
  hex(-.31,-.16,3.07,ash);hex(-.16,0,3.20,stone);
  hex(2.92,3.04,2.84,wood);hex(3.04,3.12,3.02,wood);
  const x=1.26,z=2.52*Math.sqrt(.75);
  for(let i=0;i<6;i++){
    const bay=group(obj);bay.rotation.y=i*PI/3;
    const pier=(lo,hi,w,m)=>box(bay,m,x,(lo+hi)/2,z,w,hi-lo,w);
    // The six separate supports continue below the lake. The middle stays open.
    if(low) pier(-2.55,-.29,.44,ash);
    else {pier(-2.55,-1.04,.443,damp);pier(-1.04,-.29,.441,ash);pier(-.49,-.285,.55,ash)}
    pier(0,.135,.46,ash);
    if(low){
      // Run the shaft through its plinth so the filtered skyline keeps the
      // column connected to the floor when the small pedestal faces vanish.
      cyl(bay,stone,x,1.4,z,.15,2.8,4,.174);
      pier(.135,.87,.352,stone);
    }else {
      cyl(bay,stone,x,1.835,z,.15,1.93,12,.174);
      pier(.135,.20,.413,stone);pier(.20,.82,.352,stone);pier(.82,.87,.366,stone);
      cyl(bay,stone,x,.929,z,.192,.058,12);
      cyl(bay,blue,x,2.711,z,.179,.062,12);
      box(bay,wood,x,2.80,z,.49,.17,.49);
      box(bay,blue,x,2.924,z,.602,.08,.605);
    }
    box(bay,blue,0,2.81,z,2.55,.23,.31);
    box(bay,wood,0,2.964,z,2.55,.08,.39);
    if(!low){
      for(const y of [2.695,2.925])box(bay,ochre,0,y,z,2.55,.032,.336);
      for(let j=-4;j<=4;j++)box(bay,ochre,j*.19,2.81,z,.074,.074,.326).rotation.z=PI/4;
    }
    if(i%3!==0){
      box(bay,stone,0,.474,2.28,2.55,.11,.425);
      box(bay,stone,0,.942,2.535,2.55,.084,.153);
      for(let j=-5;j<=5;j+=low?2:1){
        box(bay,ash,j*.211,.7075,2.4545,.043,hypot(.433,.165),.051).rotation.x=Math.atan2(.165,.433);
        if(low?j%3===0:j%2===0)box(bay,ash,j*.211,.228,2.305,.066,.456,.14)
      }
      if(!low)for(const [y,w] of [[.802,2.49],[.589,2.405]])box(bay,stone,0,y,w,2.11,.036,.036);
    }
    mesh(bay,roof,tile);
    const n=low?4:12;
    for(let j=0;j<n;j++){
      const u=j/n;
      beam(bay,wood,eave(u,1).add(v(0,-.065,0)),eave((j+1)/n,1).add(v(0,-.065,0)),.124,.125);
      if(low&&j)continue;
      const start=j ? .16 : .022,steps=low?4:8;
      const path=Array.from({length:steps+1},(_,k)=>eave(u,start+(1-start)*k/steps).add(v(0,j ? .014 : .092,0)));
      if(!j)path.push(path.at(-1).clone().add(v(-.006,.163,.009)));
      mesh(bay,new T.TubeGeometry(new T.CatmullRomCurve3(path),path.length-1,j ? .037 : .082,j||low?4:6,false),trim);
    }
  }
  const finial=low?[[5.40,.262],[5.60,.12],[5.80,.15],[5.89,.012]]:
    [[5.40,.262],[5.50,.19],[5.54,.135],[5.60,.12],[5.72,.156],[5.82,.14],[5.87,.093],[5.89,.012]];
  for(let i=1;i<finial.length;i++){
    const [lo,r]=finial[i-1],[hi,q]=finial[i];
    cyl(obj,trim,0,(lo+hi)/2,0,q,hi-lo,low?6:12,r)
  }
  return flatten(obj)
}

// Following the polyline of Liufang Corridor. Supports are seated on the
// terrain individually; the shelter is open for pedestrians under the eaves.
export function gallery(scene,world,small){
  const gallery=new T.Group();gallery.name='星湖 · 流芳廊';
  const enamel=std(0x456465),edge=std(0x395152),columns=std(0xe2ddd1),seats=std(0x8f5738);
  for(const [x0,z0,x1,z1] of [[88,637.65,104.36,637.71],[104.36,637.71,104.36,643.03],[104.36,643.03,138.59,643.08],[138.59,643.08,138.59,635.78]]){
    const d=hypot(x1-x0,z1-z0),n=Math.round(d/3.52),yaw=Math.atan2(z0-z1,x1-x0);
    const a=group(gallery,x0,0,z0);a.rotation.y=yaw;
    const height=Math.max(world.ground(x0,z0),world.ground(x1,z1),world.ground((x0+x1)*.5,(z0+z1)*.5))+3.18;
    for(const s of [-1,1]){
      box(a,enamel,d*.5,height,1.25*s,d+.42,.12,2.74).rotation.x=.284*s;
      box(a,edge,d*.5,height-.39,2.5*s,d+.43,.144,.22);
      box(a,edge,d*.5,height-.45,1.96*s,d+.37,.255,.25);
      if(!small)for(let k=0;k<d;k+=.38)box(a,edge,k,height+.066,1.25*s,.048,.052,2.7).rotation.x=.284*s;
      for(let i=0;i<=n;i++){
        const x=d*i/n,z=1.96*s,xx=x0+x*cos(yaw)+z*sin(yaw),zz=z0-x*sin(yaw)+z*cos(yaw),ground=world.ground(xx,zz);
        const h=height-ground-.27;
        cyl(a,columns,x,ground+h/2-.12,z,.146,h+.29,10,.161);
        if(i<n&&d>7)box(a,seats,x+d/n/2,ground+.43,z,d/n,.126,.318)
      }
    }
    box(a,edge,d*.5,height+.389,0,d+.55,.18,.31)
  }
  scene.add(flatten(gallery));
  world.visualUpdates.push(({position:p})=>gallery.visible=hypot(p.x-110,p.z-640)<616)
}