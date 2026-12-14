import * as T from 'three';
import {std,v,putInstances} from '../core.js';
import {XINGHU_DECK,PAVILION_WAY,xinghuWays,pavilionPortal,stoneWalk,buildStoneBridge} from './xinghu-bridge.js';

const {hypot,min,max}=Math;
const clamp=T.MathUtils.clamp;
const Y=v(0,1,0);

// Leave survey heights intact. Xinghu has one level stone deck, including
// the portal line. The six East Lake boardwalks retain their original grades.
export function registerBridges(world){
  const parts=[];
  const lake=[];
  for(const id of xinghuWays){
    const poly=world.atlas.bridge.find(q=>q[0]===id)[2];
    for(const [x,z] of poly)if(!lake.length||hypot(lake.at(-1).x-x,lake.at(-1).z-z)>.01)lake.push({x,z})
  }
  world.stairways.push(lake);
  world.pathBarriers?.push(pavilionPortal);
  for(const [id,w,survey] of world.atlas.bridge){
    const stone=xinghuWays.includes(id);
    const pts=stone?survey.map(([x,z])=>[x,z,XINGHU_DECK]):survey;
    const runs=[];
    for(let i=1;i<pts.length;i++){
      const [x0,z0,y0]=pts[i-1],[x1,z1,y1]=pts[i],dx=x1-x0,dz=z1-z0,len=hypot(dx,dz);
      if(len<.01)continue;
      runs.push({i,x0,z0,y0,dx,dz,dy:y1-y0,len});
    }
    const part={x0:min(...pts.map(q=>q[0]))-2,x1:max(...pts.map(q=>q[0]))+2,
      z0:min(...pts.map(q=>q[1]))-2,z1:max(...pts.map(q=>q[1]))+2,runs,w,id,pts,stone};
    if(stone&&id!==PAVILION_WAY)part.walk=stoneWalk(world,part);
    parts.push(part);
  }
  world.patch((x,z)=>{
    if(x<67||x<1140&&x>112||z>630||z< -1260)return null;
    let best=Infinity,y=null;
    for(const b of parts){
      if(x<b.x0||x>b.x1||z<b.z0||z>b.z1)continue;
      for(const r of b.runs){
        const dx=x-r.x0,dz=z-r.z0,u=clamp((dx*r.dx+dz*r.dz)/(r.len*r.len),0,1);
        const d=(dx-u*r.dx)**2+(dz-u*r.dz)**2;
        if(d<best&&d<(b.w*.5+.145)**2){best=d;y=r.y0+r.dy*u}
      }
    }
    return y
  });
  world.bridgeDecks=parts;
}
export function bridges(scene,world,small){
  const sprites=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,8)];
  const groups=[[],[]];
  const stone=buildStoneBridge(world.bridgeDecks.filter(q=>q.walk).map(q=>q.walk));
  groups[0].push(stone);scene.add(stone);
  for(const {id,w,pts,runs,stone} of world.bridgeDecks){
    if(stone)continue;
    const parent=new T.Group();parent.name='栈桥 · '+id;
    const materials=[std(0xa57d5a),std(0x735239),std(0x56524a),std(0x767268),std(0xba9870)];
    const batches=new Map();
    function beam(i,p,q,thick,depth=thick,rounded=false,overlap=0){
      const delta=q.clone().sub(p),key=i*2+(+rounded);
      if(!batches.has(key))batches.set(key,[]);
      const lift=delta.length()+overlap;
      const rot=new T.Quaternion().setFromUnitVectors(Y,delta.normalize());
      batches.get(key).push(new T.Matrix4().compose(p.clone().lerp(q,.5),rot,v(thick,lift,depth)))
    }
    function plank(i,p,q,height,breadth,extra){
      const d=q.clone().sub(p),right=v(d.z,0,-d.x).normalize(),axis=d.normalize(),up=axis.clone().cross(right);
      const key=i*2;if(!batches.has(key))batches.set(key,[]);
      const frame=new T.Matrix4().makeBasis(right,up,axis);
      frame.scale(v(breadth,height,p.distanceTo(q)+extra));
      frame.setPosition(p.clone().lerp(q,.5).addScaledVector(up,-height*.5));batches.get(key).push(frame)
    }
    const lateral=pts.map(([x,z],i)=>{
      function normal(j){
        const dx=pts[j+1][0]-pts[j][0],dz=pts[j+1][1]-pts[j][1];
        return v(dz,0,-dx).normalize()
      }
      const before=normal(max(0,i-1)),after=normal(min(i,pts.length-2));
      const m=before.clone().add(after).normalize();
      return m.multiplyScalar(min(1.9,1/max(.1,m.dot(after))))
    });
    for(const {i,x0,z0,y0,len} of runs){
      const [x1,z1,y1]=pts[i];
      const p=v(x0,y0,z0),q=v(x1,y1,z1);
      const div=small?1:max(1,Math.round(len/.34));
      for(let j=0;j<div;j++){
        plank((j+i)%5===0?4:0,p.clone().lerp(q,j/div),p.clone().lerp(q,(j+1)/div),.14,w+.14,.005)
      }
      plank(1,p.clone().setY(y0-.14),q.clone().setY(y1-.14),.15,w-.12,.07);
      for(const side of [-1,1]){
        const a=p.clone().addScaledVector(lateral[i-1],side*(w/2-.048)),b=q.clone().addScaledVector(lateral[i],side*(w/2-.048));
        for(const h of [1.02,.56,.26]){
          if(small&&h<.28)continue;
          const size=h>1?.085:.043;
          beam(h>1?1:2,a.clone().setY(a.y+h),b.clone().setY(b.y+h),size,size,true,.063)
        }
        if(len>.52||i===1)beam(2,a.clone().setY(a.y-.1),a.clone().setY(a.y+1.03),.088,.088,true);
        if(i===pts.length-1)beam(2,b.clone().setY(b.y-.1),b.clone().setY(b.y+1.03),.088,.088,true);
        if(i%3===0)beam(3,a.clone().setY(a.y-3.65),a.clone().setY(a.y-.18),.26,.26,true)
      }
      if(i>1&&lateral[i-1].lengthSq()>1.004){
        const mid=p.clone().setY(p.y-.108),orient=new T.Matrix4().makeScale(w+.1,.194,w+.1).setPosition(mid);
        if(!batches.has(1))batches.set(1,[]);
        batches.get(1).push(orient)
      }
    }
    for(const [key,list] of batches)putInstances(parent,sprites[key%2],materials[key>>1],list);
    groups[1].push(parent);scene.add(parent);
  }
  world.visualUpdates.push(({position:p})=>{
    const visible=[hypot(p.x-92,p.z-596)<580,hypot(p.x-1288,p.z+1008)<840];
    for(let j=0;j<groups.length;j++)for(const m of groups[j])m.visible=visible[j]
  })
}
