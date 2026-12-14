// Run with node scripts/ying-garden-check.mjs [--lite]. Positions use local metres.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {yingGarden,yingGardenBlocks} from '../src/campus/ying-garden.js';
import {YING_SITE,yingBedTop,yingGardenBeds} from '../src/campus/ying.js';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {createSampler} from '../src/terrain-data.js';

// Exercise the same surveyed ground, navigation and tree models as the browser.
const mode=process.argv.includes('--lite')?'lite':'balanced';
globalThis.location={search:`?mode=${mode}`};
globalThis.matchMedia=()=>({matches:false});
const hook=registerHooks({resolve(id,context,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class {}',shortCircuit:true}:next(id,context);
}});
const {initNavigation,YING}=await import('../src/navigation.js');
const {uvToWorld}=await import('../src/geo.js');
const {buildNav}=await import('../src/path.js');
hook.deregister();
const {nursery}=await import('../src/forest.js');
const raw={};
for(const name of surveyFiles){
  const folder=['relief','overview'].includes(name)?'terrain':'survey';
  raw[name]=readFileSync(new URL(`../public/${folder}/${name}.bin`,import.meta.url));
}
const {tin,atlas,cost}=decodeGeography(raw);
const {header:h}=tin,width=h.maxX-h.minX+1,depth=h.maxZ-h.minZ+1;
const grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
const nav={cost,width,depth,grid,at:(x,z)=>cost[grid(x,z)]||0,px:n=>h.minX+n%width,pz:n=>h.minZ+Math.floor(n/width)};
const world={tin,nav,fields:h.fields,atlas,ground:createSampler(tin),visualUpdates:[]};
initNavigation(world);
const walk=(u,v,padding)=>world.walkable(...uvToWorld(YING,u,v),padding);
const point=(u,v)=>{const [x,z]=uvToWorld(YING,u,v);return {x,z}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-4,`Expected ${a} to match ${b}`);
assert.equal(YING,YING_SITE);

// Probe before building the route raster so a blocked survey cell cannot hide
// a missing bed, an unregistered tree pit, or an error in the rotation.
const layer=world.structures.find(s=>s.a===YING).layer;
assert(yingGardenBlocks.every(block=>layer.blocks.includes(block)));
let edgeSamples=0;
for(const bed of yingGardenBeds){
  for(const [i,[x,z]] of bed.entries()){
    const [x2,z2]=bed[(i+1)%bed.length];
    const count=Math.ceil(Math.hypot(x2-x,z2-z)/.05);
    for(let j=0;j<count;j++){
      const u=x+(x2-x)*j/count,v=z+(z2-z)*j/count;
      assert(!walk(u,v),`Open planting bed edge at ${u},${v}`);
      edgeSamples++;
    }
  }
}
const assets={cherry:new T.Texture(),'bark-color':new T.Texture(),'bark-normal':new T.Texture()};
const make=nursery(assets,{value:0}),models=new Map();
function types(i,far){
  const key=i+(far?8:0);
  if(!models.has(key))models.set(key,make(i,far));
  return models.get(key);
}
const root=yingGarden(new T.Group(),types,world);
root.updateWorldMatrix(true,true);
const [near,far,detail]=root.children;
const m=new T.Matrix4(),pos=new T.Vector3();
const fringe=detail.getObjectByName('樱顶 · 阶前红檵木');
assert(fringe?.isInstancedMesh && !fringe.castShadow);
assert(fringe.count*fringe.geometry.index.count/3<27000,'Flower detail over budget');
const flowerTrees=group=>group.children.find(mesh=>mesh.material.map===assets.cherry);
const blooms=flowerTrees(near),distant=flowerTrees(far);
assert.equal(blooms.count,4);
assert.deepEqual(blooms.instanceMatrix.array,distant.instanceMatrix.array);
assert.deepEqual(blooms.instanceColor.array,distant.instanceColor.array);
const quarters=new Set();
for(let i=0;i<blooms.count;i++){
  blooms.getMatrixAt(i,m);pos.setFromMatrixPosition(m);
  quarters.add(`${Math.sign(pos.x)} ${pos.z>-45?'pit':'bed'}`);
  assert(Math.abs(pos.x)>10,'Spring tree too close to the central stair');
}
assert.equal(quarters.size,4,'Missing spring tree on one deck or side');
let trees=0,pits=0,shrubs=0;
root.traverse(mesh=>{
  if(!mesh.isInstancedMesh)return;
  assert(mesh.instanceMatrix.array.every(Number.isFinite));
  assert(!mesh.instanceColor||mesh.instanceColor.array.every(Number.isFinite));
  assert(Number.isFinite(mesh.boundingSphere.radius));
  if(mesh.parent===far||mesh.name.endsWith('树冠'))return;
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);pos.setFromMatrixPosition(m);
    const {x,y,z}=pos;
    assert(!walk(x,z),`${mesh.name} has an open centre at ${x},${z}`);
    if(mesh.name.endsWith('枝干')){
      trees++;
      assert(!walk(x,z,0),`Unblocked trunk at ${x},${z}`);
      if(z>-45){
        pits++;
        close(y+.035,YING.dormitoryTerrace+.093);
        for(const dx of [-1,1])for(const dz of [-1,1]){
          assert(!walk(x+dx,z+dz,0),`Tree pit corner open at ${x+dx},${z+dz}`);
        }
      }else close(y+.035,yingBedTop);
    }else if(mesh===fringe){
      assert(Math.abs(x)>3.15 && z<-46.4 && y>yingBedTop && y<yingBedTop+1.1,'Flower outside stair bed');
    }else if(mesh.name.endsWith('花篱')){
      shrubs++;
      close(y+.025,yingBedTop);
    }
    const [wx,wz]=uvToWorld(YING,x,z);
    pos.applyMatrix4(mesh.matrixWorld);
    close(pos.x,wx);close(pos.y,YING.y+y);close(pos.z,wz);
  }
});
assert.equal(trees,34);assert.equal(pits,14);assert(shrubs>0);

const router=buildNav(world);
let openSamples=0;
// At z=-66.51 the existing library wall and its 21 cm margin narrow the
// wide stair to the 3.6 m entrance corridor. The east stair turns at -47.93.
const clearances=[
  [-53.79,1.98,-41.4,-51.87],[.49,1.98,-44,-63.8],
  [54.88,1.98,-39.25,-47.93],[54.88,1,-47.93,-50.35],
  [.49,8.65,-63.84,-66.49],[.49,1.5,-66.49,-69.8],
];
for(const [x,halfWidth,start,end] of clearances){
  for(const offset of [-halfWidth,0,halfWidth])for(let z=start;z>=end;z-=.05){
    assert(walk(x+offset,z),`Stair or porch blocked at ${x+offset},${z}`);
    openSamples++;
  }
}
assert(!walk(.49,-70.4),'Library door should remain closed');
const directRoutes=[
  [[-53.79,-42],[-53.79,-51.55]],[[.49,-39.8],[.49,-69.55]],[[54.88,-40],[54.88,-50]],
  [[-49,-38.2],[49,-38.2]],[[-49,-44.25],[49,-44.25]],[[-45,-56],[49,-56]],
  [[-27,-55],[-27,-79]],[[28,-55],[28,-79]],
];
const detours=[
  [[-47.1,-38],[-47.1,-44]],[[18.2,-38],[18.2,-44]],[[15,-44],[15,-55]],
  [[-53.79,-42],[.49,-69.5]],[[54.88,-40],[.49,-69.5]],
];
for(const routes of [directRoutes,detours])for(const [from,to] of routes){
  const a=point(...from),b=point(...to),direct=routes===directRoutes;
  assert.equal(Number.isFinite(router.segment(a,b,'deck')),direct,`Incorrect clearance from ${from} to ${to}`);
  const path=router.route(a,b);
  assert(path?.length>=(direct?2:3),`Missing route from ${from} to ${to}`);
  assert(Math.hypot(path[0].x-a.x,path[0].z-a.z)<.05,`Shifted start at ${from}`);
  assert(Math.hypot(path.at(-1).x-b.x,path.at(-1).z-b.z)<.05,`Shifted destination at ${to}`);
  for(let i=1;i<path.length;i++)assert(Number.isFinite(router.segment(path[i-1],path[i],'deck')));
}
const center=new T.Vector3(0,yingBedTop,-49).applyMatrix4(root.matrixWorld);
for(const [d,visible,full] of [[0,true,true],[50,true,true],[175,true,false],[430,false,false],[0,true,true]]){
  const position=center.clone();position.x+=d;
  for(const update of world.visualUpdates)update({position});
  assert.equal(fringe.visible,d<40);
  assert.equal(root.visible,visible);assert.equal(near.visible,full);
  assert.equal(detail.visible,full);assert.equal(far.visible,!full);
  assert(!walk(-47.1,-41.8),'Distance culling removed a tree pit collision');
}
const ray=new T.Raycaster();
let sightlines=0;
for(const camera of [[.19,14.995,-39.86],[.49,15,-43.7],[.49,16.98,-52.4],[0,17.03,-42.7]]){
  const eye=root.localToWorld(new T.Vector3(...camera));
  for(const target of [[.4,18.8,-68],[.4,23,-66.1],[.4,27,-71],[-6.7,21.9,-66.1],[7.6,21.9,-66.1]]){
    const aim=root.localToWorld(new T.Vector3(...target));
    ray.far=eye.distanceTo(aim);ray.set(eye,aim.sub(eye).normalize());
    assert(!ray.intersectObjects([near,detail],true).length,`Occluded sightline from ${camera} to ${target}`);
    sightlines++;
  }
}
console.log('Ying garden checks passed',{mode,trees,pits,shrubs,flowering:blooms.count,flowerHeads:fringe.count,blocks:yingGardenBlocks.length,
  edgeSamples,openSamples,sightlines,routes:directRoutes.length+detours.length});
