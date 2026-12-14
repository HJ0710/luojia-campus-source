import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {createSampler,trees} from '../src/terrain-data.js';
import {avenueFloor} from '../src/campus/avenue-floor.js';
import {yingHeightAt,YING_SITE as a} from '../src/campus/ying.js';

const raw={};
for(const key of surveyFiles){
  const dir=['relief','overview'].includes(key)?'terrain':'survey';
  raw[key]=readFileSync(new URL(`../public/${dir}/${key}.bin`,import.meta.url));
}
const {tin,groves}=decodeGeography(raw),ground=createSampler(tin),canopy=trees(groves,tin.header);
const c=Math.cos(a.yaw),s=Math.sin(a.yaw),matrix=new T.Matrix4(),report=[];
for(const small of [false,true]){
  const visualUpdates=[],scene=new T.Group();
  const group=avenueFloor(scene,{canopy,ground,visualUpdates},small),update=visualUpdates[0];
  const eye=new T.Vector3(a.x,a.y,a.z+13),lake=new T.Vector3(93,33,592);
  update({position:lake});assert.equal(group.children.length,0);
  update({position:eye});assert.equal(group.children.length,2);
  const [roots,petals]=group.children,positions=roots.geometry.getAttribute('position');
  assert(roots.userData.pits>=20&&petals.count>1000&&petals.visible);
  assert.equal(petals.geometry.index.count/3,4);
  assert(roots.geometry.index.count/3+petals.count*4<30000);
  for(let i=0;i<positions.count;i++){
    const offset=positions.getY(i)-ground(positions.getX(i),positions.getZ(i));
    assert(offset>.008&&offset<.018,`Root surface lifted by ${offset}`);
  }
  for(let i=0;i<petals.count;i++){
    petals.getMatrixAt(i,matrix);
    const [x,y,z]=matrix.elements.slice(12,15),h=ground(x,z);
    assert(y>h&&y<h+.023);
    const u=(x-a.x)*c-(z-a.z)*s,v=(x-a.x)*s+(z-a.z)*c;
    assert.equal(yingHeightAt(u,v),null,'Petal below stair or landing');
  }
  update({position:eye.clone().add(new T.Vector3(0,36,0))});assert(!petals.visible);
  let released=0;
  for(const item of [roots.geometry,roots.material,roots.material.map,petals,petals.geometry,petals.material]){
    item.addEventListener('dispose',()=>released++);
  }
  update({position:lake});assert.equal(group.children.length,0);assert.equal(released,6);
  update({position:eye});assert.deepEqual(group.children[1].instanceMatrix.array,petals.instanceMatrix.array);
  report.push({small,pits:roots.userData.pits,vertices:positions.count,petals:petals.count,released});
}
console.log(JSON.stringify(report));
