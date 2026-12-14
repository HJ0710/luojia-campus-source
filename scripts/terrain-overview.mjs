// Offline decimation for the distant terrain. Never move tile seams, the
// world boundary, or junctions between materials. Every collapse must pass
// an orientation check on the full 1-ring and a vertical error check.
import fs from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {permutation,restoreOverview,OVERVIEW_V1} from '../src/terrain-codec.js';
import {relief,inflate} from '../src/terrain-data.js';
const original=inflate(await fs.readFile('public/survey/relief.bin'));
const {header:h,idx,p,groups,code}=relief(original);
const n=p.length/3, incident=Array.from({length:n},()=>[]), cell=new Int16Array(n).fill(-1);
const remap=Uint32Array.from({length:n},(_,i)=>i);
for(const {start,count,tile} of groups){
  for(let i=start;i<start+count;i++){
    const v=idx[i];incident[v].push(i-i%3);
    if(cell[v]===-1)cell[v]=tile;
    if(cell[v]!==tile||p[3*v]<=h.minX||p[3*v]>=h.maxX||p[3*v+2]<=h.minZ||p[3*v+2]>=h.maxZ)cell[v]=-2;
  }
}
const ring=[];
const X=i=>p[3*i],Y=i=>p[3*i+1],Z=i=>p[3*i+2];
const det=(a,b,c)=>(X(b)-X(a))*(Z(c)-Z(a))-(X(c)-X(a))*(Z(b)-Z(a));
const dist=(a,b)=>(X(a)-X(b))**2+(Z(a)-Z(b))**2;
let removed=0;
function collapse(v,tol,edge){
  const around=incident[v];
  if(cell[v]<0||remap[v]!==v||around.length<3)return;
  ring.length=0;
  let mixed=false;
  for(const i of around){
    const k=idx[i]===v?0:idx[i+1]===v?1:2;
    const a=idx[i+(k+1)%3],b=idx[i+(k+2)%3];
    ring.push({a,b,i});
    if(code[i/3]!==code[around[0]/3])mixed=true;
  }
  let best=-1,cost=Infinity;
  for(const {a:q} of ring){
    const d=dist(v,q);if(d>edge*edge||d>=cost)continue;
    if(mixed){
      // A degree-two material boundary may shorten along its own course.
      // Limit the lateral motion of an edge to < 15 cm even at long range.
      let other=-1,sides=0,found=false;
      for(const {a,i} of ring){
        if(code[i/3]===code[ring.find(e=>e.b===a).i/3])continue;
        ++sides;if(a===q)found=true;else other=a;
      }
      if(!found||sides!==2||other===-1||Math.abs(det(q,v,other))>.145*Math.sqrt(dist(q,other)))continue;
    }
    let covered=false,valid=true;
    for(const {a,b} of ring){
      if(a===q||b===q)continue;
      const area=det(q,a,b);
      if(area>=-1e-6){valid=false;break}
      const wa=det(q,v,b)/area,wb=det(q,a,v)/area,wq=1-wa-wb;
      if(wa>=-1e-6&&wb>=-1e-6&&wq>=-1e-6){
        covered=true;
        if(Math.abs(Y(v)-wa*Y(a)-wb*Y(b)-wq*Y(q))>tol){valid=false;break}
      }
    }
    if(!covered||!valid)continue;
    cost=d;best=q;
  }
  if(best<0)return;
  for(const {a,b,i} of ring){
    if(a===best||b===best){
      for(const j of [a,b]){
        const list=incident[j];list.splice(list.indexOf(i),1);
      }
    }else{
      const k=idx[i]===v?i:idx[i+1]===v?i+1:i+2;
      idx[k]=best;incident[best].push(i);
    }
  }
  around.length=0;remap[v]=best;++removed;
}
for(const [tol,edge] of [[.025,3.5],[.07,6],[.12,9],[.13,11]]){
  for(let v=0;v<n;v++)collapse((v*389+47)%n,tol,edge);
}
// Reuse the Morton order of the lossless terrain payload. Parent links are
// restored exactly before the overview LOD is built.
const start=new DataView(original.buffer,original.byteOffset).getUint32(0,true)+4;
const {rank,order}=permutation(new Uint16Array(original.buffer,original.byteOffset+start,2*n),n);
const out=Buffer.allocUnsafe(12+n*3);let pos=12;
out.writeUInt32LE(OVERVIEW_V1);out.writeUInt32LE(n,4);out.writeUInt32LE(h.faces,8);
for(let i=0;i<n;i++){
  const d=rank[remap[order[i]]]-i;let v=(d<<1)^(d>>31);
  if(v<0||v>=2097152)throw Error('Oversized overview delta');
  while(v>=128){out[pos++]=(v&127)|128;v>>>=7}
  out[pos++]=v;
}
const bytes=gzipSync(out.subarray(0,pos),{level:9});
const check=restoreOverview(inflate(bytes),original),deltas=new Int32Array(check.buffer,check.byteOffset);
for(let v=0;v<n;v++)assert.equal(deltas[2+v],remap[v]-v);
await fs.mkdir('public/terrain',{recursive:true});
await fs.writeFile('public/terrain/overview.bin',bytes);
console.log({n,removed,near:h.faces,far:h.faces-2*removed,bytes:bytes.length});
