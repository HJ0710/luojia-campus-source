// Run from the project root with node scripts/terrain-transfer.mjs. No site files are written.
import os from 'node:os';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {createSampler,inflate,relief} from '../src/terrain-data.js';
import {normalsFor,tileDescriptors,tileFactory,overviewMap} from '../src/terrain-mesh.js';
import {permutation,restoreRelief,restoreOverview} from '../src/terrain-codec.js';
import {terrainStream} from '../src/terrain-stream.js';
import {views} from '../src/views.js';
try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
const gzip=b=>gzipSync(b,{level:9}),sha=b=>createHash('sha256').update(b).digest('hex');
const input=readFileSync('public/terrain/relief.bin'),mapping=readFileSync('public/terrain/overview.bin');
const original=restoreRelief(inflate(input)),tin=relief(original),h=tin.header;
const base=input.length+mapping.length;
assert(Buffer.from(original).equals(gunzipSync(readFileSync('public/survey/relief.bin'))));
tin.normals=normalsFor(tin.p,tin.idx);
const parent=overviewMap(restoreOverview(inflate(mapping),original),h);
const tiles=tileDescriptors(tin),build=tileFactory(tin,tiles),sample=createSampler(tin);
const viewsById=new Map(views.map(v=>[v.key,v]));
const owners=new Int16Array(h.positions).fill(-1);
let crossingFaces=0,maxOverhangMetres=0;
const columns=Math.ceil((h.maxX-h.minX)/h.cell);
for(const t of tiles)for(const {start,count} of t.groups){
  const x0=h.minX+t.id%columns*h.cell,z0=h.minZ+Math.floor(t.id/columns)*h.cell;
  for(let j=start;j<start+count;j+=3){
    let cx=0,cz=0,d=0;
    for(let k=0;k<3;k++){
      const a=tin.idx[j+k]*3,x=tin.p[a],z=tin.p[a+2];
      cx+=x;cz+=z;d=Math.max(d,x0-x,x-x0-h.cell,z0-z,z-z0-h.cell);
    }
    assert(cx/3>=x0-.001&&cx/3<=x0+h.cell+.001&&cz/3>=z0-.001&&cz/3<=z0+h.cell+.001);
    if(d>0){crossingFaces++;maxOverhangMetres=Math.max(maxOverhangMetres,d)}
  }
  for(let j=start;j<start+count;j++){
    const i=tin.idx[j];if(owners[i]===-1)owners[i]=t.id;else if(owners[i]!==t.id)owners[i]=-2;
  }
}
let shared=0,unused=0;
for(let v=0;v<h.positions;v++){
  if(owners[v]===-2){shared++;assert.equal(parent[v],v,'moved shared boundary')}
  else if(owners[v]===-1)unused++;
}
const overview=tiles.map(t=>build(t,parent));
const manifestData={version:1,sourceGrid:h,tiles:tiles.map((t,i)=>({id:t.id,bounds:overview[i].bounds}))};
const manifest=gzip(Buffer.from(JSON.stringify(manifestData)));
const grid=JSON.parse(gunzipSync(manifest)).sourceGrid;
assert.deepEqual(grid,h);

// Local vertices in Z,X order. Encode their XZ as unsigned 16-bit deltas and
// elevation as Morton-ordered deltas. Triangle corners use the same predictors
// as the production whole-campus packer. The decoder recovers first-use order.
function writer(capacity){
  const b=Buffer.allocUnsafe(capacity);let p=0;
  return {
    u:x=>{b.writeUInt32LE(x,p);p+=4},f:x=>{b.writeFloatLE(x,p);p+=4},
    raw:x=>{b.set(x,p);p+=x.byteLength},
    d:x=>{let q=((x<<1)^(x>>31))>>>0;while(q>127){b[p++]=(q&127)|128;q>>>=7}b[p++]=q},
    finish:()=>{assert(p<=capacity);return b.subarray(0,p)}
  };
}
function reader(b){
  let p=0;
  return {
    u:()=>{p+=4;return b.readUInt32LE(p-4)},f:()=>{p+=4;return b.readFloatLE(p-4)},
    raw:n=>{p+=n;return b.subarray(p-n,p)},
    d:()=>{let q=0,shift=0,c;do{c=b[p++];if(c===undefined||shift>28)throw Error('corrupt delta');q|=(c&127)<<shift;shift+=7}while(c&128);return (q>>>1)^-(q&1)},
    end:()=>assert.equal(p,b.length)
  };
}
const MAGIC=0x31545845;
function encode(t,mesh,far){
  const {position:p,index:idx,normal,ranges}=mesh,n=p.length/3,m=idx.length/3;
  const sorted=Uint32Array.from({length:n},(_,v)=>v);
  sorted.sort((a,b)=>p[a*3+2]-p[b*3+2]||p[a*3]-p[b*3]);
  const ids=new Uint32Array(n),xz=new Uint16Array(2*n);
  for(let i=0,x=0,z=0;i<n;i++){
    const v=sorted[i];ids[v]=i;
    const qx=Math.round((p[v*3]-h.minX)/h.res),qz=Math.round((p[v*3+2]-h.minZ)/h.res);
    xz[i]=qx-x;xz[n+i]=qz-z;x=qx;z=qz;
  }
  const {rank,order}=permutation(xz,n),core=writer(64+12*ranges.length+8*n+12*m);
  [MAGIC,t.id,Number(far),n,m,ranges.length].forEach(core.u);
  for(const r of ranges)[r.kind,r.start,r.count].forEach(core.u);
  core.raw(Buffer.from(xz.buffer));
  for(let i=0,y=0;i<n;i++){
    const next=Math.round(p[3*sorted[order[i]]+1]*100);core.d(next-y);y=next;
  }
  for(let j=0,a=0;j<idx.length;j+=3){const next=ids[idx[j]];core.d(next-a);a=next}
  for(let k=1;k<=2;k++)for(let j=0;j<idx.length;j+=3){core.d(rank[ids[idx[j+k]]]-rank[ids[idx[j]]])}
  const extra=writer(16*n+8);let patches=0;
  if(far){
    // Coarser geometry alone cannot reproduce the original smoothed normals.
    for(let k=0;k<3;k++)for(let i=0,last=0;i<n;i++){
      const next=normal[3*sorted[order[i]]+k];extra.d(next-last);last=next;
    }
  }else{
    const local=normalsFor(p,idx),globalByLocal=new Uint32Array(n);
    let pLocal=0;
    for(const {start,count} of t.groups)for(let j=start;j<start+count;j++)globalByLocal[idx[pLocal++]]=tin.idx[j];
    assert.equal(pLocal,idx.length);
    let prior=0;
    for(let i=0;i<n;i++){
      const j=3*i;
      if(Object.is(local[j],normal[j])&&Object.is(local[j+1],normal[j+1])&&Object.is(local[j+2],normal[j+2]))continue;
      assert.equal(owners[globalByLocal[i]],-2,'non-boundary normal drift');
      patches++;extra.d(i-prior);prior=i;
      for(let k=0;k<3;k++)extra.f(normal[j+k]);
    }
  }
  core.u(patches);
  return {core:core.finish(),extra:extra.finish(),patches};
}
function decode(raw,h){
  const r=reader(raw);assert.equal(r.u(),MAGIC);
  const id=r.u(),far=r.u(),n=r.u(),m=r.u(),g=r.u();
  const ranges=Array.from({length:g},()=>({kind:r.u(),start:r.u(),count:r.u()}));
  const d=r.raw(4*n),xz=new Uint16Array(d.buffer.slice(d.byteOffset,d.byteOffset+d.length));
  const {rank,order}=permutation(xz,n);
  const p=new Float32Array(n*3),idx=new (n<65535?Uint16Array:Uint32Array)(3*m);
  for(let i=0,x=0,z=0,y=0;i<n;i++){
    x=(x+xz[i])&65535;z=(z+xz[n+i])&65535;y+=r.d();
    p[i*3]=h.minX+x*h.res;p[i*3+2]=h.minZ+z*h.res;p[order[i]*3+1]=y*.01;
  }
  for(let j=0,a=0;j<3*m;j+=3)idx[j]=a+=r.d();
  for(let k=1;k<=2;k++)for(let j=0;j<3*m;j+=3)idx[j+k]=order[rank[idx[j]]+r.d()];
  const numPatches=r.u(),position=new Float32Array(3*n),byFirst=new Uint32Array(n);
  let used=0;
  for(let j=0;j<3*m;j++){
    const v=idx[j];
    if(!byFirst[v]){
      for(let k=0;k<3;k++)position[3*used+k]=p[3*v+k];
      byFirst[v]=++used;
    }
    idx[j]=byFirst[v]-1;
  }
  assert.equal(used,n);
  const normal=far?new Int16Array(3*n):normalsFor(position,idx);
  if(far){
    for(let k=0;k<3;k++)for(let i=0,last=0;i<n;i++)normal[3*(byFirst[order[i]]-1)+k]=last+=r.d();
  }else{
    for(let i=0,v=0;i<numPatches;i++){
      v+=r.d();for(let k=0;k<3;k++)normal[3*v+k]=r.f();
    }
  }
  r.end();return {id,position,index:idx,normal,ranges};
}
const allFar=[],allFarNoNormals=[],records=[];
const asBytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function verify(id,result,reference){
  assert.equal(result.id,id);assert.deepEqual(result.ranges,reference.ranges);
  for(const key of ['position','index','normal']){
    assert.equal(result[key].constructor,reference[key].constructor);
    assert(asBytes(result[key]).equals(asBytes(reference[key])),`tile ${id} ${key} changed`);
  }
}
for(const [i,t] of tiles.entries()){
  const stats={id:t.id};
  for(const far of [false,true]){
    const mesh=far?overview[i]:build(t),enc=encode(t,mesh,far);
    const raw=Buffer.concat([enc.core,enc.extra]),packed=gzip(raw),coreBytes=gzip(enc.core).length;
    verify(t.id,decode(gunzipSync(packed),grid),mesh);
    const values={vertices:mesh.position.length/3,faces:mesh.index.length/3,drawBytes:mesh.bytes,
      geometryBytes:coreBytes,normalDeltaBytes:packed.length-coreBytes,bytes:packed.length};
    if(far){allFar.push(raw);allFarNoNormals.push(enc.core)}else values.patches=enc.patches;
    stats[far?'far':'near']=values;
  }
  records.push(stats);
}
function container(parts){
  const head=Buffer.alloc(4+4*parts.length);head.writeUInt32LE(parts.length);
  parts.forEach((p,i)=>head.writeUInt32LE(p.length,4+i*4));
  return gzip(Buffer.concat([head,...parts]));
}
const farPack=container(allFar),farGeometryBytes=container(allFarNoNormals).length;
{
  const r=reader(gunzipSync(farPack)),count=r.u();assert.equal(count,tiles.length);
  const sizes=Array.from({length:count},()=>r.u());
  sizes.forEach((size,i)=>verify(tiles[i].id,decode(r.raw(size),grid),overview[i]));r.end();
}
const total=(lod,field)=>records.reduce((s,t)=>s+t[lod][field],0);
const summarize=lod=>Object.fromEntries(Object.keys(records[0][lod]).map(field=>[field,total(lod,field)]));
const near=summarize('near'),far=summarize('far');
assert.equal(near.faces,h.faces);
const byId=new Map(records.map(t=>[t.id,t]));
const metrics=bytes=>({bytes,savedBytes:base-bytes,savedPct:+(100*(1-bytes/base)).toFixed(2),
  payloadOnlyMsSavedAt20Mbps:+((base-bytes)*8/20000).toFixed(2)});
function costs(ids){
  const nearBytes=ids.reduce((s,id)=>s+byId.get(id).near.bytes,0),skippedFar=ids.reduce((s,id)=>s+byId.get(id).far.bytes,0);
  return {ids,nearBytes,oneFarPack:metrics(manifest.length+farPack.length+nearBytes),
    separateFarSkipNear:metrics(manifest.length+far.bytes-skippedFar+nearBytes)};
}
const histories=[];
for(const filename of ['shots/streaming-desktop-15min.json','shots/streaming-touch.json']){
  const data=JSON.parse(readFileSync(existsSync(filename)?filename:filename.replace('shots/','reports/'))),used=new Set(),probes=[];
  let noCache=0,prev=new Set(),firstBreakEven=null;
  for(const [i,s] of data.samples.entries()){
    const ids=s.stream.terrain.active;
    for(const id of ids){used.add(id);if(!prev.has(id))noCache+=byId.get(id).near.bytes}
    prev=new Set(ids);
    const cum=costs([...used]);
    if(cum.oneFarPack.bytes>=base&&!firstBreakEven)firstBreakEven={sample:i,key:s.key,uniqueTiles:used.size};
    if(i<15)probes.push({key:s.key,position:s.position,...costs(ids),cumulativeOneFarPackBytes:cum.oneFarPack.bytes});
  }
  histories.push({filename,records:data.samples.length,probes,firstBreakEven,
    sampledUnionWithCache:{ids:[...used],...costs([...used]).oneFarPack},
    sampledChangesWithoutNearCache:metrics(manifest.length+farPack.length+noCache)});
}
const cold=[];
for(const key of ['stadium','admin','gate','sakura','old','info','bamboo','mountain']){
  const view=viewsById.get(key),stream=terrainStream(new T.Group(),{...tin,tiles,overview,decimated:true,sample,backend:'node'},h.classes.map(()=>new T.MeshBasicMaterial()));
  const camera=new T.PerspectiveCamera(),observed=histories[0].probes.find(s=>s.key===(key==='stadium'?'start':`1-${key}`));
  const pose=observed?.position??view.at;assert.equal(pose.length,3);
  camera.position.fromArray(pose);camera.lookAt(...view.aim);await stream.prime(camera);
  const ids=stream.stats().active;stream.dispose();
  cold.push({key,name:view.name,pose,poseSource:observed?'recorded desktop position':'authored aerial position',...costs(ids)});
}
assert.deepEqual(cold[0].ids,histories[0].probes[0].ids);
const report={scope:'Compressed terrain bodies only. Other assets are unchanged and excluded. No browser timing or network traces were collected by this script.',
  tileExtents:{centroidsWithinNominalCell:true,crossingFaces,maxOverhangMetres,definition:'Count a face if any of its three vertices lies outside the assigned 480 m square. Maximum overhang is the largest excess along either horizontal axis.'},
  source:{reliefBytes:input.length,overviewMapBytes:mapping.length,baselineBytes:base,sha256:[sha(input),sha(mapping)],gridVertices:h.positions,gridFaces:h.faces,cellMetres:h.cell,classes:h.classes.length},
  encoding:'gzip level 9. Independent records include tile ID, counts, material draw ranges, quantized source coordinates and ordered triangles. Far records add the original Int16 normals. Near records recompute local normals and patch changed seam vertices with Float32 triples. Normal cost is the byte difference after adding those fields and recompressing.',
  verification:{tiles:tiles.length,nearAndFarBuffersVerified:tiles.length*2,farContainerRecordsVerified:tiles.length,exact:['first-use vertex order','Float32 vertex bytes','index type and bytes','material ranges','Float32 near and Int16 far normal bytes'],uniqueSharedVertices:shared,unusedVertices:unused,duplicateLocalVertices:near.vertices-(h.positions-unused),allPatchesOnSharedVertices:true,allSharedVerticesFixedByOverview:true},
  near,far,manifestBytes:manifest.length,farPackBytes:farPack.length,farPackGeometryBytes:farGeometryBytes,farPackNormalDeltaBytes:farPack.length-farGeometryBytes,
  allTilesOnce:metrics(manifest.length+farPack.length+near.bytes),nearOnlyAllTiles:metrics(manifest.length+near.bytes),
  method:['Cold records use a fresh production terrainStream per view, with no prefetch route or history. The existing browser samples record active sets with hysteresis.',
    'oneFarPack retains a permanent fallback for all tiles, plus one manifest and one request per active near tile. separateFarSkipNear issues one request per tile plus the manifest, then needs the missing fallback before each eviction.',
    'Histories are sampled snapshots only. The union assumes permanent compressed tile caching. Unobserved transitions can increase traffic.',
    'Transmission deltas assume 20 decimal Mbps with zero overhead. HTTP, decode, JS, other data, GPU and real navigation costs are excluded.'],
  prerequisites:['Precompute tree bases and world geometry ground queries or localize those producers.','Retain exact walking, slope, stair, bridge and route checks independently of the drawable overview.','Index actual triangle bounds and original draw priority across seams. Pin foot and next route tiles until exact neighbors are ready.','Retaining the current full TIN as a startup navigation dependency removes the projected savings.'],
  cold,histories,records};
mkdirSync('shots',{recursive:true});
writeFileSync('shots/terrain-transfer.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined,histories:histories.map(x=>({...x,probes:undefined}))},null,2));
