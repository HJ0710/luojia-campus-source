import * as T from 'three';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {decodeGeography,buffersOf} from '../src/terrain-decode.js';
import {createSampler,inflate} from '../src/terrain-data.js';
import {tileFactory,overviewMap} from '../src/terrain-mesh.js';
import {restoreRelief,restoreOverview} from '../src/terrain-codec.js';
import {terrainStream} from '../src/terrain-stream.js';
import {views} from '../src/views.js';
const raw={};
for(const name of ['relief','groves','atlas','walking','overview'])raw[name]=await fs.readFile(`public/${name==='overview'||name==='relief'?'terrain':'survey'}/${name}.bin`);
const original=inflate(await fs.readFile('public/survey/relief.bin'));
assert.deepEqual(restoreRelief(inflate(raw.relief)),original,'restored terrain changed');
const start=performance.now();
const result=decodeGeography(raw);
const ms=performance.now()-start;
const {tin,tiles,overview,decimated}=structuredClone(result,{transfer:buffersOf(result)});
assert(decimated,'failed to decode terrain/overview.bin');
const sample=createSampler(tin);
Object.assign(tin,{tiles,overview,decimated,sample,backend:'node'});
const {header:h,p,idx}=tin;
const ref=new T.BufferGeometry();ref.setAttribute('position',new T.BufferAttribute(p,3));ref.setIndex(new T.BufferAttribute(idx,1));ref.computeVertexNormals();
assert(Buffer.from(ref.getAttribute('normal').array.buffer).equals(Buffer.from(tin.normals.buffer)),'global normal differs from Three.js');
const map=overviewMap(restoreOverview(inflate(raw.overview),original),h);
const owners=new Int32Array(h.positions).fill(-1);
let seams=0,nearFaces=0,farFaces=0,nearBytes=0,farBytes=0;
const build=tileFactory(tin,tiles);
for(const [i,tile] of tiles.entries()){
  const near=build(tile),far=overview[i];
  const old=near.position,farPos=far.position;
  let n=0;
  for(const {start,count} of tile.groups){
    for(let j=start;j<start+count;++j){
      const v=idx[j],nLocal=near.index[n++];
      if(owners[v]!==-1&&owners[v]!==tile.id){assert.equal(map[v],v,'moved seam vertex');++seams}
      owners[v]=tile.id;
      for(let k=0;k<3;k++){
        assert.equal(old[3*nLocal+k],p[3*v+k]);
        assert.equal(near.normal[3*nLocal+k],tin.normals[3*v+k]);
      }
    }
  }
  assert.equal(n,near.index.length);
  // Collapses must preserve signed area, winding and the outer boundary of
  // each tile. Both mixed LOD combinations therefore meet at the same edge.
  const area=(pts,indices,verify)=>{
    let area=0;
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3;
      const det=(pts[b]-pts[a])*(pts[c+2]-pts[a+2])-(pts[c]-pts[a])*(pts[b+2]-pts[a+2]);
      if(verify)assert(det<0,'collapsed triangle flipped');
      area+=det*.5;
    }
    return area;
  };
  assert(Math.abs(area(old,near.index,false)-area(farPos,far.index,true))<1e-5,'tile footprint changed');
  nearFaces+=near.index.length/3;farFaces+=far.index.length/3;
  nearBytes+=near.bytes;farBytes+=far.bytes;
}
assert.equal(nearFaces,h.faces);assert(farFaces<nearFaces*.35);assert(seams>0);
const styles=h.classes.map(()=>new T.MeshBasicMaterial());
const group=new T.Group(),camera=new T.PerspectiveCamera();
const stream=terrainStream(group,tin,styles),probes=[];
const place=v=>{
  const [x,...other]=v.at,z=other.at(-1);
  const y=v.at.length===3?v.at[1]:sample(x,z)+1.72;
  camera.position.set(x,y,z);camera.lookAt(...v.aim);
};
for(let k=0;k<2;k++)for(const v of views){
  place(v);const p=camera.position;
  const height=sample(p.x,p.z),before=stream.stats();
  stream.update(camera,true);
  assert(stream.stats().created-before.created<=2);
  await stream.idle();
  const stats=stream.stats();
  assert.equal(group.children.length,tiles.length);
  assert(stats.active.length>0&&stats.active.length<=12);
  assert.equal(stats.created-stats.evicted,stats.active.length);
  assert.equal(sample(p.x,p.z),height);
  if(k===0)probes.push({view:v.key,tiles:stats.active.length,nearBytes:stats.activeBytes,faces:stats.triangles});
}
const final=stream.stats();assert(final.evicted>0);
stream.dispose();assert.equal(stream.stats().activeBytes,0);assert.equal(group.children.length,0);
console.log(JSON.stringify({ms,nearFaces,farFaces,seams,nearBytes,farBytes,final,probes:probes.filter(p=>['stadium','admin','gate','info'].includes(p.view))},null,2));
