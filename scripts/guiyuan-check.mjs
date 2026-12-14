import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {inflate,relief,createSampler} from '../src/terrain-data.js';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {cityBlocks} from '../src/city-data.js';
import {isGuiyuanCourt,guiyuanAxis,guiyuanFront,guiyuanLanding,guiyuanFlights,guiyuanWall as W,guiyuanStairs,guiyuanBankHeight} from '../src/guiyuan.js';

// Use the real navigation and batch builders without starting browser workers.
const hook=registerHooks({resolve(id,context,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class {}',shortCircuit:true}:next(id,context);
}});
const {initNavigation}=await import('../src/navigation.js');
const {sports}=await import('../src/sports.js');
const {uvToWorld,localXY}=await import('../src/geo.js');
const {buildNav}=await import('../src/path.js');
hook.deregister();
const raw={};
for(const name of surveyFiles)raw[name]=read(`public/${['relief','overview'].includes(name)?'terrain':'survey'}/${name}.bin`);
const source=relief(inflate(read('public/survey/relief.bin'))),original=createSampler(source);
const {tin,tiles,overview,atlas,cost,decimated}=decodeGeography(raw);
assert(decimated);
const {header:h,p,idx}=tin,width=h.maxX-h.minX+1,datum=Math.fround(h.fields.osmanthus[3]);
const grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
const nav={cost,width,grid,at:(x,z)=>cost[grid(x,z)]||0,px:n=>h.minX+n%width,pz:n=>h.minZ+Math.floor(n/width)};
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
function intersects(tri,halfWidth=4.5,halfLength=9){
  const axes=[[1,0],[0,1]];
  for(const [i,[x,z]] of tri.entries()){
    const [u,v]=tri[(i+1)%3];axes.push([z-v,u-x]);
  }
  return axes.every(([u,v])=>{
    const r=halfWidth*Math.abs(u)+halfLength*Math.abs(v),proj=tri.map(([x,z])=>x*u+z*v);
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

// The two open stands must not also appear as windowed city buildings.
const blockFor=model=>cityBlocks({buildings:[model],roofs:{},palette:Array(7).fill([1,1,1])},T);
for(const id of [1445854275,1445854277])assert.deepEqual(blockFor(atlas.buildings.find(b=>b[0]===id)),[]);
const restroom=atlas.buildings.find(b=>b[0]===1445854278);
const [{position,facade,uv}]=blockFor(restroom),heights=position.filter((_,i)=>i%3===1);
const bottom=Math.min(...heights),roof=Math.max(...heights),panels=uv.filter((_,i)=>i%2&&facade[(i-1)/2]===6);
assert(Math.abs(roof-41.52)<.001&&panels.length&&Math.max(...panels)-Math.min(...panels)<=.25);
for(const ring of restroom[7])for(const [i,[x,z]] of ring.entries()){
  const [u,v]=ring[(i+1)%ring.length],n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)*10));
  for(let k=0;k<=n;k++)assert(world.ground(x+(u-x)*k/n,z+(v-z)*k/n)>=bottom,'floating restroom facade');
}

// A distant bank must never replace an exact triangle under the treads.
function bankFaces(points,indices,groups){
  const faces=new Set(),mid=(7.3+W.rear)*.5;
  for(const {start,count} of groups)for(let j=start;j<start+count;j+=3){
    const xyz=[indices[j]*3,indices[j+1]*3,indices[j+2]*3];
    const tri=xyz.map(i=>{
      const [u,v]=localXY(guiyuanAxis,points[i],points[i+2]);return [u-mid,v];
    });
    if(intersects(tri,W.rear-mid,68.5))faces.add(xyz.map(i=>points.subarray(i,i+3).join(',')).join('|'));
  }
  return faces;
}
const bank=bankFaces(p,idx,tiles[tile].groups);
assert(bank.size>0);
assert.deepEqual(bankFaces(q,index,[{start:0,count:index.length}]),bank);

const routing=buildNav(world),point=(u,v)=>uvToWorld(guiyuanAxis,u,v);
assert(!world.walkable(248.34,-668.58));
let treadSamples=0,clearance=Infinity,maxStep=0,maxDrop=0;
for(const {v0,v1,y0,y1,count,run} of guiyuanFlights){
  const n=Math.ceil((v1-v0)*10);
  for(let t=0;t<=n;t++){
    const v=v0+.001+(v1-v0-.002)*t/n,top=y0+(y1-y0)*(v-v0)/(v1-v0);
    maxDrop=Math.max(maxDrop,Math.abs(top-world.elevation(...point(guiyuanLanding+.001,v))));
    maxStep=Math.max(maxStep,(top-datum)/count);
    for(let i=0;i<count;i++){
      const start=guiyuanFront+i*run,end=i===count-1?guiyuanLanding:start+run;
      const m=Math.ceil((end-start)*10),y=datum+(top-datum)*(i+1)/count;
      for(let k=0;k<=m;k++){
        const u=start+.001+(end-start-.002)*k/m,[x,z]=point(u,v);
        const side=u<guiyuanFront+.29&&((v>W.foot-.03&&v<W.north+.21)||(v>W.south-.21&&v<W.end+.03));
        const planting=u>W.bed-.21&&u<W.upper+.21&&v>W.north-.21&&v<W.turn+.21;
        assert.equal(world.walkable(x,z),!(side||planting),`unexpected stand barrier at ${u},${v}`);
        assert(Math.abs(world.elevation(x,z)-y)<.00001,'displaced tread');
        clearance=Math.min(clearance,y-world.ground(x,z));treadSamples++;
      }
    }
  }
}
assert(clearance>.02&&maxDrop<.385&&maxStep<.385);
const approach=(u,v)=>{const [x,z]=point(u,v);return {x,z}};
const crossings=[-68,-60,-53,10,16,24,37,44,59.8,67];
for(const v of crossings){
  const a=approach(5.5,v),b=approach(21,v);
  assert(Number.isFinite(routing.segment(a,b))&&Number.isFinite(routing.segment(b,a)),`blocked crossing at ${v}`);
  assert(routing.route(a,b)?.length>=2);
}

// The public raster is wider than the stair margins. Verify the actual
// continuous path, including stair links inserted by the search graph.
let detours=0,routeSamples=0,routeRise=0;
function verifyRoute(path){
  assert(path?.length>=2,'missing route');
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*22));
    let last=world.elevation(a.x,a.z);
    for(let k=0;k<=n;k++){
      const x=a.x+(b.x-a.x)*k/n,z=a.z+(b.z-a.z)*k/n,h=world.elevation(x,z);
      assert(world.walkable(x,z),`route through wall at ${localXY(guiyuanAxis,x,z)}`);
      routeRise=Math.max(routeRise,Math.abs(h-last));
      assert(Math.abs(h-last)<=.385,`jump in route at ${localXY(guiyuanAxis,x,z)}`);
      last=h;routeSamples++;
    }
  }
}
for(const v of [-42,-30,-22,-12,-8.5]){
  assert(!world.walkable(...point(W.u,v)));
  if(v<W.turn)assert(!world.walkable(...point(14,v)));
  const a=approach(5.5,v),b=approach(21,v);
  for(const [src,dst] of [[a,b],[b,a]]){
    assert.equal(routing.segment(src,dst),Infinity);
    const path=routing.route(src,dst);
    verifyRoute(path);
    assert(path.some(({x,z})=>{const [,t]=localXY(guiyuanAxis,x,z);return t<W.foot||t>W.end}));
    detours++;
  }
}
for(const v of [-53,1]){
  const src=approach(6,v),entry=approach(8.9,v),turn=approach(8.9,-8.5),exit=approach(21,-8.5);
  const walk=[src,entry,turn,exit];
  verifyRoute(walk);verifyRoute(walk.slice().reverse());
  const approachPath=routing.route(src,approach(8.9,v<0?-38:-9));
  verifyRoute(approachPath);
  assert(approachPath.some(({x,z})=>{const [u,t]=localXY(guiyuanAxis,x,z);return u>W.edge&&u<guiyuanFront&&t>W.north&&t<W.south}));
}
let stairClearance=Infinity,bankClearance=Infinity;
for(const {along,start,end,lo,hi,count} of guiyuanStairs){
  const bottom=along?datum:W.walk,top=along?W.walk:W.apron;
  for(let i=0;i<count;i++)for(const t of [.001,.5,.999])for(let j=0;j<=40;j++){
    const a=start+(i+t)*(end-start)/count,b=lo+.001+(hi-lo-.002)*j/40;
    const [x,z]=along?point(b,a):point(a,b),y=bottom+(top-bottom)*(i+1)/count;
    assert(Math.abs(world.elevation(x,z)-y)<.00001,'stair height mismatch');
    stairClearance=Math.min(stairClearance,y-world.ground(x,z));
  }
}
for(let u=W.bed+.001;u<W.upper;u+=.04)for(let v=W.north+.001;v<W.turn;v+=.07){
  const [x,z]=point(u,v),y=guiyuanBankHeight(u);
  assert(!world.walkable(x,z));assert(Math.abs(world.elevation(x,z)-y)<.0001);
  bankClearance=Math.min(bankClearance,y-world.ground(x,z));
}
assert(stairClearance>.02&&bankClearance>.02);

// Sample the interiors of all rendered triangles, independent of the profile.
const stands=new T.Group();
sports(stands,{'gravel-color':new T.Texture()},{...world,pitches:[],fields:{osmanthus:h.fields.osmanthus},standBands:[]},false);
const facing=stands.getObjectByName('桂园操场 · 中央挡墙正面');
assert(facing?.material.map?.isTexture);
const {position:wall,uv:projection}=facing.geometry.attributes;
assert.equal(wall.count,6*(1+11+5),'unexpected wall or joint topology');
for(let i=0;i<wall.count;i++){
  const x=wall.getX(i),y=wall.getY(i),z=wall.getZ(i);
  assert(Math.abs(x-(i<6?W.u:i<72?W.u-.006:W.u-.005))<.00001);
  assert(Math.abs(z-(W.north+projection.getX(i)*(W.south-W.north)))<.00001);
  assert(Math.abs(y-(datum-.15+projection.getY(i)*(W.walk-datum+.15)))<.00001);
}
let treads=0,stairs=0;
stands.updateMatrixWorld(true);
stands.traverse(obj=>{
  const color=obj.material?.color?.getHex();
  if(color!==0xd0c4ad&&color!==0xd8d0bc)return;
  const attr=obj.geometry.getAttribute('position');
  for(let i=0;i<attr.count;i+=3){
    const center=new T.Vector3();
    for(let j=0;j<3;j++)center.add(new T.Vector3().fromBufferAttribute(attr,i+j));
    obj.localToWorld(center.divideScalar(3));
    assert(Math.abs(world.elevation(center.x,center.z)-center.y)<.0001,'visible and walkable treads diverge');
  }
  if(color===0xd0c4ad)treads+=attr.count/6;else stairs+=attr.count/6;
});
assert.equal(stairs,guiyuanStairs.reduce((sum,f)=>sum+f.count,0));
assert.equal(treads,guiyuanFlights.reduce((sum,f)=>sum+f.count,0));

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
console.log(JSON.stringify({courts:courts.length,samples,originalReliefM:before,maxShiftM:shift,datum,posts:sockets.length,modified:modified.size,farFaces,maxSlope,gymDelta,roof,bankFaces:bank.size,treads,treadSamples,clearance,maxStep,maxDrop,crossings:crossings.length,stairs,stairClearance,bankClearance,detours,routeSamples,routeRise},null,2));
