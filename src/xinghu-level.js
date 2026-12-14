import {smoothBanks} from './terrain-grading.js';
export const WATER=30.65,DECK=32.12;
export const landings=[[77.18,613.29],[106.93,577.28]];

// The lake occupies a single TIN group. Oppositely directed interior edges
// cancel, leaving its exact clockwise perimeter in the campus x/z frame.
function shoreLoop({idx,header:h},{start,count}){
  const edges=new Map(),wet=new Set(),next=new Map();
  for(let j=start;j<start+count;j+=3)for(let k=0;k<3;k++){
    const a=idx[j+k],b=idx[j+(k+1)%3];wet.add(a);
    if(!edges.delete(b*h.positions+a))edges.set(a*h.positions+b,[a,b]);
  }
  for(const [a,b] of edges.values())next.set(a,b);
  const loop=[],startVertex=next.keys().next().value;
  let v=startVertex;
  while(loop.length<edges.size&&next.has(v)){
    loop.push(v);v=next.get(v);
    if(v===startVertex)break;
  }
  if(loop.length!==edges.size||v!==startVertex)throw Error('Xinghu shoreline is not closed');
  // Mark exterior edges in barycentric order. An exact boundary sample
  // belongs to the coping, but all internal water seams remain water.
  const mask=new Uint8Array(count/3);
  for(let j=start;j<start+count;j+=3){
    const a=idx[j],b=idx[j+1],c=idx[j+2];
    mask[(j-start)/3]=(next.get(c)===a?1:0)|(next.get(a)===b?2:0)|(next.get(b)===c?4:0)|
      (next.has(a)?8:0)|(next.has(b)?16:0)|(next.has(c)?32:0);
  }
  return {loop,wet,mask};
}

// Keep the survey untouched. The decoded worker and the page fallback use
// this same copy for near geometry, overview protection and navigation.
export function levelXinghuBanks(tin){
  const {groups,p,idx}=tin;
  const lake=groups.find(g=>g.tile===32&&g.name==='lake');
  if(!lake)return [];
  const {wet,loop,mask}=shoreLoop(tin,lake);
  const shore=loop.map(i=>[p[3*i],p[3*i+2]]);
  tin.shore=shore;
  tin.xinghu={...lake,mask};
  const segments=shore.map(([x,z],i)=>{
    const [a,b]=shore[(i+1)%shore.length],dx=a-x,dz=b-z;
    return {x,z,dx,dz,rr:dx*dx+dz*dz};
  });
  const radius=9.8;
  const xs=shore.map(a=>a[0]),zs=shore.map(a=>a[1]);
  const left=Math.min(...xs)-radius,right=Math.max(...xs)+radius;
  const near=Math.min(...zs)-radius,far=Math.max(...zs)+radius;
  const rim=new Set(loop),apron=new Set(loop),land=new Set(),faces=[];
  for(const {tile,name,start,count} of groups){
    if(tile!==lake.tile||name==='lake')continue;
    for(let j=start;j<start+count;j+=3){
      const a=idx[j],b=idx[j+1],c=idx[j+2];
      if(p[a*3]<left-9||p[a*3]>right+9||p[a*3+2]<near-9||p[a*3+2]>far+9)continue;
      faces.push(j);land.add(a);land.add(b);land.add(c);
      if(rim.has(a)||rim.has(b)||rim.has(c)){apron.add(a);apron.add(b);apron.add(c)}
    }
  }
  // All first-ring triangles, including both bridge landings, share the
  // same crest. Further inland use a smooth transition to the source DEM.
  const retained=[...wet],movable=new Map();
  for(const i of land){
    const x=p[3*i],z=p[3*i+2],y=p[3*i+1];
    if(x<left||x>right||z<near||z>far)continue;
    let best=radius*radius;
    for(const seg of segments){
      const u=x-seg.x,w=z-seg.z,t=Math.max(0,Math.min(1,(u*seg.dx+w*seg.dz)/seg.rr));
      const dx=u-seg.dx*t,dz=w-seg.dz*t;
      best=Math.min(best,dx*dx+dz*dz);
    }
    if(best>=radius*radius)continue;
    const t=apron.has(i)?0:Math.max(0,(Math.sqrt(best)-2.2)/(radius-2.2));
    p[3*i+1]=DECK+Math.max(0,y-DECK)*t*t*(3-2*t);
    if(t>0)movable.set(3*i,Math.max(y+.25,DECK+.08));
    if(!rim.has(i))retained.push(i);
  }
  smoothBanks(tin,faces,movable,DECK,.72);
  return retained;
}

// The metre grid rounds to its closest centre. A cell intersected by the
// waterline must not let a walker step off a 1.47 m ledge. Keep the two
// end cells inside the bridge footprint so the route graph can attach.
export function guardXinghuShore({header:h,shore},cost){
  if(!shore)return;
  const width=h.maxX-h.minX+1;
  for(const [i,[a,b]] of shore.entries()){
    const [u,v]=shore[(i+1)%shore.length],dx=u-a,dz=v-b;
    const radius=.501*(Math.abs(dx)+Math.abs(dz));
    for(let x=Math.ceil(Math.min(a,u)-.501);x<=Math.max(a,u)+.501;x++){
      for(let z=Math.ceil(Math.min(b,v)-.501);z<=Math.max(b,v)+.501;z++){
        const k=(z-h.minZ)*width+x-h.minX;
        if(!cost[k]||Math.abs((x-a)*dz-(z-b)*dx)>radius)continue;
        if(landings.some(([xx,zz])=>Math.hypot(x-xx,z-zz)<.375))continue;
        cost[k]=0;
      }
    }
  }
}
