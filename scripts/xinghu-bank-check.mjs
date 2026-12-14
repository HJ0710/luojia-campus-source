import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
import {decodeGeography,surveyFiles,buffersOf} from '../src/terrain-decode.js';
import {createSampler,inflate,relief} from '../src/terrain-data.js';
import {DECK,WATER} from '../src/xinghu-level.js';
import {xinghuBank} from '../src/campus/xinghu-bank.js';
import {terrainStream} from '../src/terrain-stream.js';

const hook=registerHooks({resolve(id,ctx,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class WorkerStub {}',shortCircuit:true}:next(id,ctx);
}});
const {initNavigation}=await import('../src/navigation.js');
const {buildNav}=await import('../src/path.js');
hook.deregister();
const raw={};
for(const f of surveyFiles)raw[f]=read(`public/${['overview','relief'].includes(f)?'terrain':'survey'}/${f}.bin`);
const result=decodeGeography(raw);
const {tin,atlas,cost,tiles,overview,decimated}=structuredClone(result,{transfer:buffersOf(result)});
const {header:h,p,idx,shore,xinghu}=tin,sample=createSampler(tin),source=inflate(raw.walking);
Object.assign(tin,{sample,tiles,overview,decimated});
const width=h.maxX-h.minX+1,grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
const nav={at:(x,z)=>cost[grid(x,z)]||0,grid,cost,width};
const world={tin,ground:sample,atlas,fields:h.fields,nav,visualUpdates:[]};
const decodedCost=cost.slice(),blocked=cost.filter((v,i)=>source[i]!==v).length;
initNavigation(world);
const graph=buildNav(world);
assert.equal(shore.length,69);assert.equal(xinghu.count,519);assert.equal(blocked,39);
let samples=0,length=0;
for(const [i,[x,z]] of shore.entries()){
  const [a,b]=shore[(i+1)%shore.length],dx=a-x,dz=b-z,len=Math.hypot(dx,dz),n=Math.ceil(len*10);
  length+=len;
  for(let j=0;j<n;j++){
    const u=x+dx*j/n,v=z+dz*j/n;
    assert(Math.abs(sample(u,v)-DECK)<1e-5,`Shore ${i} at ${u},${v}`);
    const m=u+.04*dz/len,r=v-.04*dx/len;
    if(world.walkable(m,r))assert(world.elevation(m,r)>WATER+.1,`Wet step at ${m},${r}`);
    ++samples;
  }
}
const normal=new T.Vector3(),up=new T.Vector3(0,1,0);
for(let j=xinghu.start;j<xinghu.start+xinghu.count;j+=3){
  const centre=k=>(p[3*idx[j]+k]+p[3*idx[j+1]+k]+p[3*idx[j+2]+k])/3;
  assert.equal(sample(centre(0),centre(2),{normal}),WATER);assert(normal.equals(up));
}
const original=relief(inflate(read('public/survey/relief.bin')));
let maxSlope=0,changed=0;
for(const {tile,name,start,count} of tin.groups){
  if(tile!==xinghu.tile&&name==='lake')for(let j=start;j<start+count;j++){
    const y=idx[j]*3+1;assert.equal(p[y],original.p[y]);
  }
  if(tile!==xinghu.tile||name==='lake')continue;
  for(let j=start;j<start+count;j+=3){
    const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
    if(![a,b,c].some(v=>p[v+1]!==original.p[v+1]))continue;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    maxSlope=Math.max(maxSlope,Math.hypot(uy*vz-vy*uz,vy*ux-uy*vx)/Math.abs(ux*vz-uz*vx));
    ++changed;
  }
}
assert(changed>0&&maxSlope<=.72,`Bank slope ${maxSlope}`);
const styles=h.classes.map(()=>new T.MeshBasicMaterial()),mat=new T.MeshBasicMaterial(),group=new T.Group();
const stream=terrainStream(group,tin,styles,mat),lake=stream.xinghu;
assert.equal(lake.material,mat);assert.equal(lake.geometry.index.count,xinghu.count);
const pos=lake.geometry.attributes.position;
assert.equal(pos.count,122);
for(let i=0;i<pos.count;i++){
  assert.equal(pos.getY(i),Math.fround(WATER));
  assert(normal.fromBufferAttribute(lake.geometry.attributes.normal,i).equals(up));
}
const camera=new T.PerspectiveCamera(),far=lake.parent.geometry;
for(const near of [true,false]){
  if(near)camera.position.set(107.2,33.8,576.54);else camera.position.set(0,40,-1200);
  camera.lookAt(94.2,32,593.16);await stream.prime(camera);
  assert.equal(lake.parent.geometry!==far,near);
  assert(lake.parent.geometry.groups.every(g=>g.materialIndex!==xinghu.kind));
  assert.equal(stream.xinghu,lake);
}
// Exercise the actual offline water binding, geometry and resource eviction
// without creating a WebGL context. Rendering is covered by tests/detail.mjs.
const mobile=process.argv.includes('--mobile'),lite=process.argv.includes('--lite');
globalThis.location={search:lite?'?mode=lite':''};globalThis.matchMedia=()=>({matches:mobile});
globalThis.innerWidth=390;globalThis.innerHeight=844;
globalThis.window={__STOCK:{'survey/xinghu.bin':read('public/survey/xinghu.bin')}};
const {installXinghuWater}=await import('../src/campus/xinghu-water.js');
const clock={value:0};
installXinghuWater(lake,world,{sunDir:{value:new T.Vector3(0,1,0)},hour:{value:0}},clock);
mat.dispose();
const updateWater=world.visualUpdates.at(-1),uniforms=lake.material.uniforms;
const approach=()=>{camera.position.set(106.92,33.82,577.28);updateWater(camera)};
const leave=()=>{camera.position.set(0,70,-980);updateWater(camera)};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
leave();assert.equal(world.lakeStats().petals,0);
approach();leave();await settle();assert.equal(world.lakeStats().wind,0,'late resource revived after leaving');
approach();await settle();assert.equal(world.lakeStats().wind,1);
const drift=lake.children.find(o=>o.isInstancedMesh),petals=world.lakeStats().petals;
assert.equal(lake.children.length,1);assert.equal(drift.count,petals);
assert(petals>=(lite?420:840)&&petals<=(lite?625:1250));
assert(petals*drift.geometry.index.count/3<=10000);
assert(drift.instanceMatrix.array.byteLength+drift.instanceColor.array.byteLength<96000);
assert.equal(uniforms.shelterMap.value.image.width,mobile?384:512);
const matrix=new T.Matrix4();
for(let i=0;i<petals;i++){
  drift.getMatrixAt(i,matrix);assert(matrix.elements.every(Number.isFinite));
  const [x,y,z]=matrix.elements.slice(12,15);assert(Math.abs(y-WATER-.004)<1e-5);
  assert.equal(world.elevation(x,z),WATER,'petal at a bridge landing');
  for(const dx of [-.052,.052])for(const dz of [-.039,.039])assert.equal(sample(x+dx,z+dz),WATER,'petal drift crossed the quay');
}
const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader};drift.material.onBeforeCompile(shader);
assert.equal(shader.uniforms.lakeTime,clock);assert(shader.vertexShader.includes('vec2 drift='));
const released=[];
for(const obj of [drift,drift.geometry,drift.material,uniforms.slopes.value,uniforms.shelterMap.value])
  obj.addEventListener('dispose',()=>released.push(obj));
leave();assert.equal(new Set(released).size,5);assert.equal(lake.children.length,0);
assert.equal(world.lakeStats().petals,0);assert.equal(world.lakeStats().wind,0);
approach();await settle();assert.equal(world.lakeStats().petals,petals);
assert.deepEqual(lake.children[0].instanceMatrix.array,drift.instanceMatrix.array,'windrows changed after reloading');
stream.dispose();assert.equal(group.children.length,0);assert.equal(world.lakeStats().petals,0);
console.log({mobile,lite,petals,petalTriangles:petals*drift.geometry.index.count/3,released:released.length});
const scene=new T.Group(),root=xinghuBank(scene,world),ray=new T.Raycaster();
assert.equal(root.children.length,2);root.updateMatrixWorld();
const seams=[];
for(const [id,,points] of atlas.bridge.filter(a=>[122625902,1495928519].includes(a[0]))){
  const [[x,z],[xx,zz]]=id===122625902?points.toReversed():points;
  const len=Math.hypot(xx-x,zz-z),u=(x-xx)/len,r=(z-zz)/len;
  let hits=0;
  for(let k=-20;k<=20;k++)for(let j=0;j<=10;j++){
    const q=k*.05,d=j*.025,X=x+d*u+q*r,Z=z+d*r-q*u;
    assert(Math.abs(world.elevation(X,Z)-DECK)<.001);
    if(Math.abs(q)<.57)assert(world.walkable(X,Z));
    if(world.ground(X,Z)>DECK-.02)continue;
    ++hits;ray.set(new T.Vector3(X,35,Z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects(root.children)[0];
    assert(hit&&Math.abs(hit.point.y-DECK)<.001,`Gap at ${X},${Z}`);
  }
  assert(hits>0);seams.push(hits);
}
assert.equal(seams.length,2);
const n={x:107.2,z:576.54},s={x:74.37,z:615.6},centre={x:94.29,z:593.16};
const routes=[[n,s],[n,centre],[s,centre]].map(([a,b])=>{
  const path=graph.route(a,b);assert(path?.some(p=>Math.hypot(p.x-centre.x,p.z-centre.z)<1));return path.length;
});
const fallback=decodeGeography({...raw,walking:source,overview:null});
assert.equal(fallback.decimated,false);assert.deepEqual(fallback.cost,decodedCost);
assert.deepEqual(source,inflate(raw.walking));assert.deepEqual(fallback.tin.shore,shore);
console.log({length,samples,blocked,changed,maxSlope,seams,routes,waterFaces:xinghu.count/3});
