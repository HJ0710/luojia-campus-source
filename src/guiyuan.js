import {smoothBanks,retainTerrain} from './terrain-grading.js';
// Songqing gym frontage. A least-squares line through the six local atlas
// centres defines the shared axis. Grade the decoded copy only, leaving the
// source survey, coordinate quantisation, triangle order and land uses intact.
const row=[1382713360,1382713356,1382713355,1382713357,1382713359,1382713358];
const x0=255.97,z0=-584.803333333,yaw=.148810223,spacing=23.39;
const c=Math.cos(yaw),s=Math.sin(yaw);
export const isGuiyuanCourt=id=>row.includes(id);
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
    if(Math.abs(u)<25&&Math.abs(v)<89)points.push([i,u,v]);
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
    const gym=Math.max(0,Math.min(1,(32-Math.abs(v+24))/12));
    const east=8.96-.91*gym;
    const side=Math.max(0,(u-east)*(.79+.07*gym),(-u-8.45)*.34);
    const end=Math.max(0,(-v-69.45)*.62,(v-70.2)*.37);
    const target=Math.fround(level+Math.hypot(side,end));
    if(p[3*i+1]<=target)continue;
    if(target>Math.fround(level))movable.set(3*i,p[3*i+1]);
    p[3*i+1]=target;changed.push(i);
  }
  smoothBanks(tin,faces,movable,level);
  return changed;
}

export function protectGuiyuan(tin,parent,changed){
  if(!parent||!changed.length)return;
  const {header:h}=tin;
  const tile=Math.floor((x0-h.minX)/h.cell)+Math.ceil((h.maxX-h.minX)/h.cell)*Math.floor((z0-h.minZ)/h.cell);
  const retained=changed.slice();
  for(const [i,u,v] of localVertices(tin))if(Math.abs(u)<12&&Math.abs(v)<75)retained.push(i);
  retainTerrain(tin,parent,tile,retained);
}
