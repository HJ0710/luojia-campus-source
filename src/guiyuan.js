import {smoothBanks,retainTerrain} from './terrain-grading.js';
// Songqing gym frontage. A least-squares line through the six local atlas
// centres defines the shared axis. Grade the decoded copy only, leaving the
// source survey, coordinate quantisation, triangle order and land uses intact.
const row=[1382713360,1382713356,1382713355,1382713357,1382713359,1382713358];
const x0=255.97,z0=-584.803333333,yaw=.148810223,spacing=23.39;
const c=Math.cos(yaw),s=Math.sin(yaw);
export const isGuiyuanCourt=id=>row.includes(id);
// OSM 1445854277 and 1445854275 flank a separate retaining wall (1445675331).
// Horizontal coordinates follow the mapped outlines in the court frame. The
// intermediate terrace and riser counts are inferred from the two stair runs.
export const isGuiyuanStand=id=>id===1445854275||id===1445854277;
export const guiyuanAxis={x:x0,z:z0,yaw};
export const guiyuanFront=9.82,guiyuanBack=15.35,guiyuanLanding=17.35;
export const guiyuanWall={u:7.66,edge:7.93,foot:-51.58,north:-46.06,south:-6.26,end:-.72,
  walk:33.65,apron:36.37,bed:10.35,turn:-10.30,lower:12.50,upper:17.28,rear:20.3};
const W=guiyuanWall;
export const guiyuanBank=[[W.bed,33.83],[11.3,33.9],[12.5,34.50],[14.5,36.17],[15.2,36.30],[W.upper,36.35]];
export function guiyuanBankHeight(u){
  for(let i=1;i<guiyuanBank.length;i++){
    const [a,h]=guiyuanBank[i-1],[b,k]=guiyuanBank[i];
    if(u<=b)return h+(k-h)*(u-a)/(b-a);
  }
  return W.apron;
}
// [front of first tread, back of last tread, left and right edges, rises].
// The first two stairs climb along v in opposite directions. The last climbs
// along u, joining the cross passage to the gym apron (way 1445675328).
export const guiyuanStairs=[
  {id:1445675320,along:true,start:W.foot,end:W.north,lo:W.edge,hi:guiyuanFront,count:18},
  {id:1445675319,along:true,start:W.end,end:W.south,lo:W.edge,hi:guiyuanFront,count:18},
  {id:1445675328,along:false,start:W.lower,end:W.upper,lo:W.turn,hi:W.south,count:15}
];
// [along court row, rear elevation, number of risers to the next station].
// The rear elevations follow the cut bank. A gap separates the grandstands.
const stations=[
  [-68.5,35.27,32],[-66.4,35.28,16],[-61,35.29,16],[-54.2,35.14,16],
  [-51,35.12,32],[-48,34.89,16],[W.north,35.06,0],
  [W.south,35.28,16],[-2,35.20,16],[0,34.83,32],[2.1,34.82,16],
  [5,34.72,16],[9,34.84,16],[15,35.28,32],[17.1,35.28,16],[19,35.28,16],
  [26,34.84,16],[31,34.82,16],[35.9,34.95,32],[38,35.02,16],
  [42,35.29,16],[46.5,35.29,16],[50,35.04,16],[53.5,34.97,16],
  [56,34.64,16],[59.95,35.29,32],[61.1,35.02,16],[63.5,34.39,16],
  [66.4,34.39,32],[68.5,34.49]
];
export const guiyuanFlights=stations.slice(1).map(([v1,y1],i)=>{
  const [v0,y0,count]=stations[i];
  return count?{v0,v1,y0,y1,count,run:(guiyuanBack-guiyuanFront)/count}:null;
}).filter(Boolean);
export function registerGuiyuan(world){
  const base=world.fields.osmanthus?.[3];
  if(base==null)return;
  // Physical barriers are also entered in buildNav's metre raster. Keep the
  // stair channels wide enough to select an unobstructed integer centreline.
  const blocks=[[W.u-.07,W.edge,W.foot,W.end],[W.bed,W.upper,W.north,W.turn],
    [guiyuanFront-.04,guiyuanFront+.08,W.foot+.18,W.north],
    [guiyuanFront-.04,guiyuanFront+.08,W.south,W.end-.18]];
  // The original metre raster cannot reliably distinguish these two
  // narrow flights from the walls. Link the centres to the walkway.
  for(const {along,start,end,lo,hi} of guiyuanStairs){
    if(!along)continue;
    const u=(lo+hi)/2,dir=Math.sign(end-start);
    world.stairways.push([start-dir*1.3,end+dir*1.3].map(v=>({x:x0+u*c+v*s,z:z0-u*s+v*c})));
  }
  world.place({...guiyuanAxis,y:base},blocks,(u,v)=>{
    if(u<6.2||u>W.rear||v<-74.7||v>74.7)return null;
    if(v>=W.foot&&v<=W.end&&u>=W.u){
      for(const f of guiyuanStairs){
        const along=f.along?v:u,across=f.along?u:v;
        if(across<f.lo||across>f.hi)continue;
        const t=(along-f.start)/(f.end-f.start);
        if(t<0||t>1)continue;
        const bottom=f.along?base:W.walk,top=f.along?W.walk:W.apron;
        return bottom-base+(top-bottom)*Math.min(f.count,1+Math.floor(f.count*t))/f.count;
      }
      if(v>=W.north&&v<=W.south){
        if(u>=W.bed&&u<W.upper&&v<W.turn)return guiyuanBankHeight(u)-base;
        return (u>=W.upper?W.apron:W.walk)-base;
      }
    }
    if(u>=guiyuanFront&&u<=guiyuanLanding){
      for(const {v0,v1,y0,y1,count,run} of guiyuanFlights){
        if(v<v0||v>v1)continue;
        const top=y0+(y1-y0)*(v-v0)/(v1-v0);
        return (top-base)*Math.min(count,1+Math.floor((u-guiyuanFront)/run))/count;
      }
    }
    // Unblock the old generic building footprints and the stair approaches.
    if(u<18)return world.ground(x0+u*c+v*s,z0-u*s+v*c)-base;
    return null;
  },78);
}
export function normalizePitch(pitch){
  const [id,sport]=pitch,i=row.indexOf(id);
  if(i===-1||sport!=='volleyball')return pitch;
  const v=(i-2.5)*spacing;
  return [id,sport,x0+s*v,z0+c*v,yaw,9,18];
}

// This pad is entirely within one TIN tile. Use the existing face index to
// locate its vertices, including corners of faces straddling the work area.
function localVertices({header:h,p,idx,nx,size,offsets,lookup},faces){
  const found=new Set();
  const minX=Math.floor((x0-36-h.minX)/size),maxX=Math.floor((x0+36-h.minX)/size);
  const minZ=Math.floor((z0-92-h.minZ)/size),maxZ=Math.floor((z0+92-h.minZ)/size);
  for(let iz=minZ;iz<=maxZ;iz++)for(let ix=minX;ix<=maxX;ix++){
    const cell=iz*nx+ix;
    for(let k=offsets[cell];k<offsets[cell+1];k++){
      const j=lookup[k];faces?.add(j);found.add(idx[j]);found.add(idx[j+1]);found.add(idx[j+2]);
    }
  }
  const points=[];
  for(const i of found){
    const x=p[3*i]-x0,z=p[3*i+2]-z0,u=x*c-z*s,v=x*s+z*c;
    if(u>-25&&u<31&&Math.abs(v)<89)points.push([i,u,v]);
  }
  return points;
}

export function gradeGuiyuan(tin){
  const {p,header:h}=tin,level=h.fields.osmanthus[3];
  const changed=[],faces=new Set(),movable=new Map();
  for(const [i,u,v] of localVertices(tin,faces)){
    // Allow an extra ring beyond the lines so every intersecting triangle
    // and both net sockets lie on the track datum. The side slopes cut back
    // into the original hill, including both ends of the curved track.
    // Narrow the eastern apron below the gym to retain the entrance grade.
    const gym=Math.max(0,Math.min(1,(21-Math.abs(v+27))/14));
    const east=11.38-3.33*gym;
    const side=Math.max(0,(u-east)*(.79+.07*gym),(-u-8.45)*.34);
    const end=Math.max(0,(-v-69.45)*.62,(v-70.2)*.37);
    const target=Math.fround(level+Math.hypot(side,end));
    if(p[3*i+1]<=target)continue;
    if(target>Math.fround(level))movable.set(3*i,p[3*i+1]);
    p[3*i+1]=target;changed.push(i);
  }
  smoothBanks(tin,faces,movable,level,.9,48);
  return changed;
}

export function protectGuiyuan(tin,parent,changed){
  if(!parent||!changed.length)return;
  const {header:h}=tin;
  const tile=Math.floor((x0-h.minX)/h.cell)+Math.ceil((h.maxX-h.minX)/h.cell)*Math.floor((z0-h.minZ)/h.cell);
  const retained=changed.slice();
  for(const [i,u,v] of localVertices(tin))if(u>-12&&u<29&&Math.abs(v)<76)retained.push(i);
  retainTerrain(tin,parent,tile,retained);
}
