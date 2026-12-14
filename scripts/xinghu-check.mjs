import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {createSampler,inflate,relief} from '../src/terrain-data.js';
import {DECK,WATER} from '../src/xinghu-level.js';
import {PAVILION,makePavilion} from '../src/campus/xinghu-park.js';
import {buildStoneBridge,xinghuWays} from '../src/campus/xinghu-bridge.js';

// Vite resolves this constructor in the page. Exercise the actual synchronous
// terrain decoder, placement, bridge builders and router without a browser.
const hook=registerHooks({resolve(id,ctx,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class {}',shortCircuit:true}:next(id,ctx);
}});
const {initNavigation}=await import('../src/navigation.js');
const {buildNav}=await import('../src/path.js');
const {orient,uvToWorld}=await import('../src/geo.js');
hook.deregister();
const raw={};
for(const name of surveyFiles)raw[name]=read(`public/${['relief','overview'].includes(name)?'terrain':'survey'}/${name}.bin`);
const original=relief(inflate(read('public/survey/relief.bin')));
const {tin,tiles,overview,atlas,cost,decimated}=decodeGeography(raw);
const {header:h,p,idx,shore,xinghu}=tin,width=h.maxX-h.minX+1,depth=h.maxZ-h.minZ+1;
const grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
const nav={cost,width,depth,grid,at:(x,z)=>cost[grid(x,z)]||0,px:n=>h.minX+n%width,pz:n=>h.minZ+Math.floor(n/width)};
const world={tin,nav,fields:h.fields,atlas,ground:createSampler(tin),visualUpdates:[]};
const survey=structuredClone(atlas.bridge);
initNavigation(world);
const router=buildNav(world);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const near=(actual,expected,tolerance=1e-5)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} differs from ${expected} by more than ${tolerance}`);
assert.equal(DECK,32.12);assert.equal(WATER,30.65);assert.equal(PAVILION.y,DECK);
assert.deepEqual(atlas.bridge,survey,'original bridge survey was modified');
const walks=world.bridgeDecks.filter(b=>b.walk).map(b=>b.walk);
assert.equal(walks.length,2);
for(const [id,w,points] of survey){
  const b=world.bridgeDecks.find(b=>b.id===id);
  assert.equal(b.w,w);
  assert.deepEqual(b.pts,xinghuWays.includes(id)?points.map(([x,z])=>[x,z,DECK]):points);
}

// Shared shore vertices belong to the raised coping in both terrain LODs.
// The interiors of all the original lake triangles still sample as water.
assert(decimated&&shore.length>3);
const far=overview[tiles.findIndex(tile=>tile.id===xinghu.tile)].position;
const retained=new Set();
for(let j=0;j<far.length;j+=3)retained.add(`${far[j]},${far[j+1]},${far[j+2]}`);
for(const [i,[x,z]] of shore.entries()){
  assert(retained.has(`${x},${Math.fround(DECK)},${z}`),'missing overview bank vertex');
  const [u,v]=shore[(i+1)%shore.length];
  for(const f of [0,.25,.5,.75])near(world.ground(x+(u-x)*f,z+(v-z)*f),DECK);
}
for(let j=xinghu.start;j<xinghu.start+xinghu.count;j+=3){
  let x=0,z=0;
  for(let k=j;k<j+3;k++){
    const n=idx[k]*3;
    assert.equal(idx[k],original.idx[k]);
    assert.equal(p[n],original.p[n]);assert.equal(p[n+2],original.p[n+2]);near(original.p[n+1],WATER);
    x+=p[n];z+=p[n+2];
  }
  near(world.ground(x/3,z/3),WATER);
}
near(world.ground(PAVILION.x,PAVILION.z),WATER);
const line=world.stairways.at(-1);
const centreline=[];
for(const id of xinghuWays)for(const [x,z] of survey.find(q=>q[0]===id)[2]){
  if(!centreline.length||distance(centreline.at(-1),{x,z})>.01)centreline.push({x,z});
}
assert.deepEqual(line,centreline);
for(const [a,b] of [[line[0],line[1]],[line.at(-1),line.at(-2)]]){
  const d=distance(a,b);
  for(let i=-10;i<=40;i++){
    const x=a.x+(a.x-b.x)*i*.05/d,z=a.z+(a.z-b.z)*i*.05/d;
    near(world.ground(x,z),i<0?WATER:DECK);
    near(world.elevation(x,z),DECK);assert(world.walkable(x,z),`blocked landing at ${x},${z}`);
  }
}

const points=[{x:107.2,z:576.54},{x:77,z:613},{x:PAVILION.x,z:PAVILION.z}],routes=[];
for(const a of points)for(const b of points){
  if(a===b)continue;
  const path=router.route(a,b);
  assert(path&&path.length>=3,'route did not use the stone walks');
  near(distance(path[0],a),0);near(distance(path.at(-1),b),0);
  let length=0;
  for(let i=1;i<path.length;i++){
    assert(Number.isFinite(router.segment(path[i-1],path[i],'deck')),'route clipped a railing or landing');
    length+=distance(path[i-1],path[i]);
  }
  assert(length<distance(a,b)*1.35,'navigation took a detour around the lake');
  routes.push(+length.toFixed(2));
}

const bridge=buildStoneBridge(walks);bridge.updateMatrixWorld(true);
const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
function pavilion(low){
  const model=orient(makePavilion({low}),PAVILION);model.updateMatrixWorld(true);
  let triangles=0,roofFaces=0,kept=0,bytes=0;
  const a=new T.Vector3(),b=a.clone(),c=a.clone();
  for(const {geometry:g,material:m} of model.children){
    for(const attr of Object.values(g.attributes)){
      assert(attr.array.every(Number.isFinite),'non-finite fallback geometry');bytes+=attr.array.byteLength;
    }
    const pos=g.attributes.position;
    triangles+=pos.count/3;
    if(low&&m.color.getHex()===0xa44936)for(let i=0;i<pos.count;i+=3){
      a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,i+1);c.fromBufferAttribute(pos,i+2);
      roofFaces++;
      if(b.sub(a).cross(c.sub(a)).length()>=.38)kept++;
    }
  }
  if(low)assert(roofFaces>0&&kept===roofFaces,'skyline area filter left holes in the roof');
  assert(model.children.length<=8&&triangles<(low?2500:14000));
  // Horizontal rays at waist level and above must see through both doors.
  for(const x of [-.72,0,.72])for(const y of [.45,1.2,2.1]){
    const start=model.localToWorld(new T.Vector3(x,y,-3.1));
    const end=model.localToWorld(new T.Vector3(x,y,3.1));
    ray.set(start,end.sub(start).normalize());ray.far=6.2;
    assert.equal(ray.intersectObject(model).length,0,'obstruction inside the pavilion');
  }
  // The four remaining bays have a stone seat at 529 mm. Use the centre of
  // each seat to check that the other two bays are open down to the floor.
  for(let i=0;i<6;i++){
    const [x,z]=uvToWorld(PAVILION,2.28*Math.sin(i*Math.PI/3),2.28*Math.cos(i*Math.PI/3));
    ray.set(new T.Vector3(x,DECK+1.7,z),down);ray.far=2;
    near(ray.intersectObject(model)[0]?.point.y,DECK+(i%3 ? .529 : 0));
  }
  // Looking outward below the slab, each corner has a separate pier, with
  // clear water through the centre and the six gaps between those piers.
  for(let i=0;i<12;i++){
    const [x,z]=uvToWorld(PAVILION,Math.sin(i*Math.PI/6),Math.cos(i*Math.PI/6));
    ray.set(new T.Vector3(PAVILION.x,DECK-.91,PAVILION.z),new T.Vector3(x-PAVILION.x,0,z-PAVILION.z).normalize());
    ray.far=3.2;
    const hit=ray.intersectObject(model)[0];
    if(i%2)assert(hit&&hit.distance>2.1&&hit.distance<2.5,'missing corner pier');
    else assert(!hit,'solid central foundation');
  }
  return {model,stats:{meshes:model.children.length,triangles,bytes,...(low?{keptRoofFaces:kept}:{})}};
}
const low=pavilion(true),fallback=pavilion(false);
let samples=0,raySamples=0,maxSurfaceError=0;
ray.far=2;
for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],d=distance(a,b),n=Math.ceil(d/.02);
  for(let j=0;j<=n;j++){
    const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;
    assert(world.walkable(x,z),`blocked crossing at ${x},${z}`);near(world.elevation(x,z),DECK);samples++;
    if(j%5&&j!==n)continue;
    for(const offset of [-.44,0,.44]){
      ray.set(new T.Vector3(x+(b.z-a.z)*offset/d,DECK+1.7,z-(b.x-a.x)*offset/d),down);
      const hit=ray.intersectObjects([bridge,fallback.model])[0];
      assert(hit,`gap in the rendered crossing at ${x},${z}`);
      const error=Math.abs(hit.point.y-DECK);
      // Inset joints between stone slabs expose bedding at -16 mm.
      assert(error<=.017,`uneven crossing at ${x},${z}: ${hit.point.y}`);
      maxSurfaceError=Math.max(maxSurfaceError,error);raySamples++;
    }
  }
}
console.log(JSON.stringify({shore:shore.length,waterFaces:xinghu.count/3,deck:DECK,water:WATER,samples,raySamples,
  maxSurfaceErrorMm:+(maxSurfaceError*1000).toFixed(2),routes,low:low.stats,fallback:fallback.stats},null,2));
