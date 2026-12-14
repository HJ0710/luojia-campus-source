// Run with node scripts/cherry-check.mjs [--lite] [--mobile].
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import sharp from 'sharp';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {trees,createSampler} from '../src/terrain-data.js';
import {YING_SITE} from '../src/campus/ying.js';

const small=process.argv.includes('--lite'),mobile=process.argv.includes('--mobile');
globalThis.location={search:`?mode=${small?'lite':'balanced'}`};
globalThis.innerWidth=390;globalThis.innerHeight=844;globalThis.matchMedia=()=>({matches:mobile});
const {plantCampus,nursery}=await import('../src/forest.js');
const raw={};
for(const key of surveyFiles){
  const dir=['relief','overview'].includes(key)?'terrain':'survey';
  raw[key]=readFileSync(new URL(`../public/${dir}/${key}.bin`,import.meta.url));
}
const {tin,groves}=decodeGeography(raw);
const world={canopy:trees(groves,tin.header),ground:createSampler(tin)};
const assets={trees:new T.Texture(),cherry:new T.Texture(),'bark-normal':new T.Texture(),'bark-color':new T.Texture()};
const time={value:0},make=nursery(assets,time),models=Array.from({length:16},(_,i)=>make(i%8,i>=8));
const triangles=g=>g.index.count/3;
function checkGeometry(g){
  const positions=g.attributes.position;
  for(const attribute of Object.values(g.attributes)){
    assert.equal(attribute.count,positions.count);
    assert(attribute.array.every(Number.isFinite));
  }
  assert(g.index.array.every(i=>i>=0&&i<positions.count));
  const a=new T.Vector3(),b=a.clone(),c=a.clone();
  for(let i=0;i<g.index.count;i+=3){
    a.fromBufferAttribute(positions,g.index.getX(i));b.fromBufferAttribute(positions,g.index.getX(i+1));c.fromBufferAttribute(positions,g.index.getX(i+2));
    assert(b.sub(a).cross(c.sub(a)).lengthSq()>1e-16,'Degenerate triangle');
  }
}
const {data:atlas,info:{width,height}}=await sharp(readFileSync(new URL('../public/survey/cherry.webp',import.meta.url)))
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
const atlasAlpha=(u,v)=>atlas[4*(Math.floor((1-v)*height)*width+Math.floor(u*width))+3]/255;
// Recover centre lines from the bark rings, excluding the duplicated UV seam.
// The two early forks should join the main branch below the mass of flowers.
function checkForks(g,crown){
  const position=g.attributes.position,sides=small?6:7,twigSides=3;
  const {position:petals,uv}=crown.geometry.attributes;
  const oldVertexBudget=180+9*(8*(sides+1)+7*((small?4:5)*4+24));
  assert(position.count<=oldVertexBudget,'Bark vertex budget exceeded');
  let spray=0,sprig=0;
  const ring=(start,n)=>{
    const points=Array.from({length:n},(_,i)=>new T.Vector3().fromBufferAttribute(position,start+i));
    const center=points.reduce((a,p)=>a.add(p),new T.Vector3()).divideScalar(n);
    return {center,radius:points.reduce((a,p)=>a+p.distanceTo(center),0)/n};
  };
  let offset=6*12+6*3*6; // Trunk and six roots.
  for(let k=0;k<9;k++){
    const main=Array.from({length:8},(_,i)=>ring(offset+i*(sides+1),sides));
    offset+=8*(sides+1);
    for(let i=1;i<main.length;i++){
      assert(main[i].radius<main[i-1].radius,'Branch failed to taper');
      if(i===1)continue;
      const incoming=main[i-1].center.clone().sub(main[i-2].center);
      const outgoing=main[i].center.clone().sub(main[i-1].center);
      assert(incoming.angleTo(outgoing)<Math.PI/4,'Sharp bend in exposed wood');
    }
    for(let j=0;j<7;j++){
      if(j<2){
        const split=ring(offset,twigSides);
        assert(split.center.distanceTo(main[4-j].center)<.003,'Detached lower fork');
        assert(split.radius<main[4-j].radius,'Oversized fork');
      }
      const branch=new T.Line3(ring(offset+2*twigSides,twigSides).center,ring(offset+3*twigSides,twigSides).center);
      offset+=4*twigSides;
      const count=small?6:8;
      for(let n=0;n<count;n++,spray++,offset+=4){
        const base=ring(offset,3).center,tip=new T.Vector3().fromBufferAttribute(position,offset+3);
        assert(branch.closestPointToPoint(base,true,new T.Vector3()).distanceTo(base)<.001,'Floating stem');
        const i=6*spray+2;
        const spine=new T.Line3(new T.Vector3().fromBufferAttribute(petals,i),new T.Vector3().fromBufferAttribute(petals,i+1));
        const t=spine.closestPointToPointParameter(tip,true);
        assert(spine.at(t,new T.Vector3()).distanceTo(tip)<.00001,'Blossom missing its stem');
        const v=T.MathUtils.lerp(uv.getY(i),uv.getY(i+1),t);
        assert(atlasAlpha(uv.getX(i),v)>.9,'Stem terminates in a transparent texel');
        if(n===0||n===3||n===count-1){
          const anchor=new T.Vector3().setFromMatrixPosition(crown.sprigs[sprig++]);
          assert(anchor.distanceTo(tip)<.00001,'3D flowers detached from their support');
        }
      }
    }
  }
  assert.equal(offset,position.count);assert.equal(spray*6,petals.count);assert.equal(sprig,crown.sprigs.length);
}
function checkPlanes(g,mid){
  const {position,uv,sprayPlane}=g.attributes,step=mid?4:6;
  assert(uv.normalized&&sprayPlane.normalized);
  assert(uv.array.byteLength+sprayPlane.array.byteLength<=position.count*8,'Extra vertex memory');
  const axis=new T.Vector3();
  for(let i=0;i<position.count;i+=step){
    const vertex=j=>new T.Vector3().fromBufferAttribute(position,i+j);
    const left=vertex(0).add(vertex(1)),right=vertex(step-2).add(vertex(step-1));
    const up=vertex(1).sub(vertex(0)).add(vertex(step-1)).sub(vertex(step-2));
    const plane=right.sub(left).cross(up).normalize();
    for(let j=0;j<step;j++){
      axis.fromBufferAttribute(sprayPlane,i+j).normalize();
      assert(axis.dot(plane)>.9999,'Inconsistent fade across folded blossom');
    }
  }
}
for(const i of [6,7,14,15]){
  const [bloomWood,crown]=models[i],mid=i>=8;
  checkGeometry(bloomWood.geometry);checkGeometry(crown.geometry);
  checkPlanes(crown.geometry,mid);
  if(!mid)checkForks(bloomWood.geometry,crown);
  const cost=triangles(bloomWood.geometry)+triangles(crown.geometry);
  assert.equal(cost,mid?726:small?4766:5774);
  assert.equal(triangles(crown.geometry)/(mid?2:4),mid?189:small?378:504);
  assert.equal(crown.sprigs.length,mid?0:189);
  for(const m of crown.sprigs)assert(m.determinant()>.1);
}
const {root,update}=plantCampus(new T.Group(),assets,world,time,{hour:{value:0}},small,(i,mid)=>models[i+(mid?8:0)]);
const detail=root.getObjectByName('Cherry blossom detail');
assert(detail?.isInstancedMesh);assert.equal(detail.castShadow,false);checkGeometry(detail.geometry);
assert.equal(triangles(detail.geometry),176);
const limit=small?20:mobile?36:64;
assert.equal(detail.instanceMatrix.count,limit);
const lens=new T.PerspectiveCamera(52,mobile?393/852:1600/912,.07,1250);
const {x,y,z,yaw}=YING_SITE;
const local=(u,h,v)=>new T.Vector3(x+u*Math.cos(yaw)+v*Math.sin(yaw),y+h,z-u*Math.sin(yaw)+v*Math.cos(yaw));
const matrix=new T.Matrix4(),p=new T.Vector3(),counts={};
function visibleTips(){
  let visible=0;
  for(let i=0;i<detail.count;i++){
    detail.getMatrixAt(i,matrix);
    p.set(-.044,.246,.113).applyMatrix4(matrix).project(lens);
    if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1)visible++;
  }
  return visible;
}
for(const [name,eye,aim,fov] of [
  ['canopy',[-12,2.7,10],[-8,4.35,5.2],52],['dorm',[15.5,-.63,12.7],[26,5,0],58],
  ['avenue',[-35,-.63,13.5],[9,2.9,10.7],58],['gate',[0,-.63,18.2],[0,7.5,-1.8],62],
  ['overlook',[-27,42,72],[0,14,-32],42]
]){
  lens.fov=fov;lens.updateProjectionMatrix();
  lens.position.copy(local(...eye));lens.lookAt(local(...aim));lens.updateMatrixWorld();update(lens,true);root.updateMatrixWorld(true);
  const n=detail.count;
  assert(n<=limit);assert.equal(detail.visible,n>0);
  if(name==='canopy')assert(n>0);
  if(name==='overlook')assert.equal(n,0);
  for(let i=0;i<n;i++){
    detail.getMatrixAt(i,matrix);assert(matrix.determinant()>0);
    assert(p.setFromMatrixPosition(matrix).distanceTo(lens.position)<(small?3.201:5.001));
  }
  if(name==='gate'){
    const ray=new T.Raycaster();
    detail.computeBoundingSphere();
    const cherryMeshes=[12,13,14,15].map(i=>root.children[i]);
    for(const mesh of cherryMeshes)mesh.computeBoundingSphere();
    for(const u of [-.8,0,.8])for(const h of [1.8,3.4,5]){
      const aim=local(u,h,0);ray.far=lens.position.distanceTo(aim);ray.set(lens.position,aim.sub(lens.position).normalize());
      assert(!ray.intersectObject(detail).length,`Close blossoms occluding entrance at ${u}, ${h}`);
      for(const mesh of cherryMeshes){
        assert(!ray.intersectObject(mesh).length,`Cherry occluding entrance at ${u}, ${h}`);
      }
    }
  }
  counts[name]={sprigs:n,tipsInFrame:visibleTips(),triangles:root.children.reduce((sum,m)=>sum+m.count*triangles(m.geometry),0)};
  if(name==='canopy'){
    const minimum=Math.floor(limit*(mobile?.44:.75));
    assert(counts.canopy.tipsInFrame>=minimum,'Too many offscreen blossoms');
    const before=detail.instanceMatrix.version;
    update(lens);assert.equal(detail.instanceMatrix.version,before,'Stationary camera rewrote the buffer');
    lens.rotateY(Math.PI*.15);lens.updateMatrixWorld();
    assert.equal(update(lens),false,'A camera turn should only update close blossoms');
    assert(detail.instanceMatrix.version>before,'Turning in place did not refresh blossoms');
    assert(visibleTips()>=minimum,'Blossoms failed to follow the camera');
    lens.rotateY(Math.PI*.85);lens.updateMatrixWorld();update(lens);
    assert(detail.count<limit*.5,'Blossoms remain active behind the camera');
  }
}
console.log({small,mobile,counts});
