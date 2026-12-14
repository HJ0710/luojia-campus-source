import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {inflate,relief,createSampler} from '../src/terrain-data.js';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {cityBlocks} from '../src/city-data.js';
import {isGuiyuanCourt} from '../src/guiyuan.js';

// Use the real navigation and batch builders without starting browser workers.
const hook=registerHooks({resolve(id,context,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class {}',shortCircuit:true}:next(id,context);
}});
const {initNavigation}=await import('../src/navigation.js');
const {sports}=await import('../src/sports.js');
const {uvToWorld}=await import('../src/geo.js');
hook.deregister();
const raw={};
for(const name of surveyFiles)raw[name]=read(`public/${['relief','overview'].includes(name)?'terrain':'survey'}/${name}.bin`);
const source=relief(inflate(read('public/survey/relief.bin'))),original=createSampler(source);
const {tin,tiles,overview,atlas,cost,decimated}=decodeGeography(raw);
assert(decimated);
const {header:h,p,idx}=tin,width=h.maxX-h.minX+1,datum=Math.fround(h.fields.osmanthus[3]);
const nav={at:(x,z)=>cost[Math.round(z-h.minZ)*width+Math.round(x-h.minX)]||0};
const world={nav,fields:h.fields,atlas,ground:createSampler(tin),visualUpdates:[]};
initNavigation(world);
const courts=world.pitches.filter(a=>isGuiyuanCourt(a[0])).sort((a,b)=>a[3]-b[3]);
assert.equal(courts.length,6);
const sockets=[],before=[],corners=[];
let samples=0,shift=0;
for(const [i,[id,sport,x,z,yaw,w,d]] of courts.entries()){
  const [,,ox,oz,oa,ow,od]=atlas.pitches.find(a=>a[0]===id);
  const pos={x,z,yaw},old={x:ox,z:oz,yaw:oa};
  assert.deepEqual([sport,w,d,yaw],['volleyball',9,18,courts[0][4]]);
  shift=Math.max(shift,Math.hypot(x-ox,z-oz));
  if(i){
    const [xx,zz]=uvToWorld(pos,0,-23.39);
    assert(Math.hypot(xx-courts[i-1][2],zz-courts[i-1][3])<1e-6);
  }
  let low=Infinity,high=-Infinity;
  for(let u=-45;u<=45;u++)for(let v=-90;v<=90;v++){
    const [X,Z]=uvToWorld(pos,u/10,v/10),y=original(...uvToWorld(old,u*ow/90,v*od/180));
    low=Math.min(low,y);high=Math.max(high,y);
    assert.equal(world.ground(X,Z),datum);
    assert.equal(world.elevation(X,Z),datum);
    assert(world.walkable(X,Z));
    samples++;
  }
  before.push(+(high-low).toFixed(3));
  for(const side of [-1,1]){
    sockets.push(uvToWorld(pos,side*5,0));
    for(const end of [-1,1])corners.push(uvToWorld(pos,side*w/2,end*d/2));
  }
}
assert(shift<.4);
for(const point of sockets)assert.equal(world.elevation(...point),datum);
for(const [i,pitch] of atlas.pitches.entries()){
  if(!isGuiyuanCourt(pitch[0]))assert.equal(world.pitches[i],pitch);
  const [,sport,x,z]=pitch;
  if(sport==='basketball'&&x<200&&Math.abs(z+585)<110)assert.equal(world.ground(x,z),original(x,z));
}
const gym=[267.5,-616.9],gymDelta=world.ground(...gym)-original(...gym);
assert(Math.abs(gymDelta)<.05);

// Check every edited face, including skinny triangles between the sample points.
const tile=tiles.findIndex(t=>t.id===14),modified=new Set();
let maxSlope=0;
for(const {start,count} of tiles[tile].groups)for(let j=start;j<start+count;j+=3){
  const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2];
  let affected=false;
  for(const v of [a,b,c])if(p[v+1]!==source.p[v+1]){
    assert.equal(p[v],source.p[v]);assert.equal(p[v+2],source.p[v+2]);
    assert(p[v+1]>=datum&&p[v+1]<=source.p[v+1]);affected=true;modified.add(v);
  }
  if(!affected)continue;
  const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
  const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
  maxSlope=Math.max(maxSlope,Math.hypot(uy*vz-vy*uz,vy*ux-uy*vx)/Math.abs(ux*vz-uz*vx));
}
assert(modified.size>0&&modified.size<800);assert(maxSlope<.91);

// A coarse face overlapping the rectangle must stay on its plane. Test the
// two rectangle axes and all three triangle edge normals for separation.
function intersects(tri){
  const axes=[[1,0],[0,1]];
  for(const [i,[x,z]] of tri.entries()){
    const [u,v]=tri[(i+1)%3];axes.push([z-v,u-x]);
  }
  return axes.every(([u,v])=>{
    const r=4.5*Math.abs(u)+9*Math.abs(v),proj=tri.map(([x,z])=>x*u+z*v);
    return Math.max(...proj)>-r&&Math.min(...proj)<r;
  });
}
const {position:q,index}=overview[tile];
let farFaces=0;
for(const [,,x,z,yaw] of courts){
  const c=Math.cos(yaw),s=Math.sin(yaw),start=farFaces;
  for(let j=0;j<index.length;j+=3){
    const a=index[j]*3,b=index[j+1]*3,d=index[j+2]*3;
    if(Math.min(q[a],q[b],q[d])>x+10||Math.max(q[a],q[b],q[d])<x-10||
       Math.min(q[a+2],q[b+2],q[d+2])>z+11||Math.max(q[a+2],q[b+2],q[d+2])<z-11)continue;
    const tri=[a,b,d].map(i=>[(q[i]-x)*c-(q[i+2]-z)*s,(q[i]-x)*s+(q[i+2]-z)*c]);
    if(!intersects(tri))continue;
    for(const i of [a,b,d])assert.equal(q[i+1],datum,'coarse triangle crosses a court');
    farFaces++;
  }
  assert(farFaces>start);
}

// Every facade below the gym must still meet the regraded bank.
for(const id of [1445854275,1445854277,1445854278]){
  const model=atlas.buildings.find(b=>b[0]===id);
  const [{position}]=cityBlocks({buildings:[model],roofs:{},palette:Array(7).fill([1,1,1])},T);
  const bottom=Math.min(...position.filter((_,i)=>i%3===1));
  for(const ring of model[7])for(const [i,[x,z]] of ring.entries()){
    const [u,v]=ring[(i+1)%ring.length],n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)*10));
    for(let k=0;k<=n;k++)assert(world.ground(x+(u-x)*k/n,z+(v-z)*k/n)>=bottom,`floating facade ${id}`);
  }
}

// Inspect the real flattened meshes so offsets added by sports.js are covered.
const scene=new T.Group();
sports(scene,{'gravel-color':new T.Texture()},{...world,pitches:courts,fields:{},standBands:[]},false);
const bases=[],lines=[];
scene.traverse(obj=>{
  if(!obj.isMesh)return;
  const points=obj.geometry.getAttribute('position');
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
    assert(y>=datum);
    if(obj.material.polygonOffset){assert.equal(y,datum);lines.push([x,z])}
    else if(y===datum)bases.push([x,z]);
  }
});
for(const [set,target] of [[lines,corners],[bases,sockets]])for(const [x,z] of target){
  assert(set.some(([u,v])=>Math.hypot(x-u,z-v)<.0001),'missing court corner or grounded net post');
}
console.log(JSON.stringify({courts:courts.length,samples,originalReliefM:before,maxShiftM:shift,datum,posts:sockets.length,modified:modified.size,farFaces,maxSlope,gymDelta},null,2));
