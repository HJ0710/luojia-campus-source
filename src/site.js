import * as T from 'three';
import {xinghuBank} from './campus/xinghu-bank.js';
import {xinghuGarden} from './campus/xinghu-garden.js';
import {yingGarden} from './campus/ying-garden.js';
import {installXinghuWater} from './campus/xinghu-water.js';
import {gallery} from './campus/xinghu-park.js';
import {edging} from './campus/edging.js';
import {parking} from './campus/parking.js';
import {bridges} from './campus/crossings.js';
import {streets} from './streets.js';
import {avenueFloor} from './campus/avenue-floor.js';
import {fallingCherry} from './campus/blossoms.js';
import {createPlayer} from './player.js';
import {runners} from './campus/runners.js';
import {sports} from './sports.js';
import {stoneGrain} from './core.js';
import {plantCampus,prepareTrees} from './forest.js';
import {addGround,groundMaterials} from './geo.js';
import {byKey,views} from './views.js';
import {trails} from './trails.js';
import {lite} from './quality.js';
import {initNavigation,landmarkList} from './navigation.js';
import {createStream,nextPoint} from './stream.js';
export {YING,ADMIN,INFO,STAND,GYM} from './navigation.js';

// Warm the actual shaders and let the landmark worker start while the survey
// downloads. The provisional camera is private. Navigation chooses the exact
// foot position and overrides this prediction before any scene is shown.
export async function makeSite(scene,assets,time,geography,sky,progress,{camera,pipe,renderer,skyline,attach,city,turf}){
  const query=new URLSearchParams(location.search),trail=trails.find(t=>t.id===query.get('trail'));
  const entry=views[byKey[trail?.via[0]??query.get('view')]??0];
  const guess=camera.clone(),[x,h,z]=entry.at;
  guess.position.set(x,entry.air?h:entry.aim[1]-4,entry.air?z:h);
  guess.lookAt(...entry.aim);guess.fov=entry.fov;
  const structures=landmarkList(),opts={grain:stoneGrain(),assets,low:lite,sky};
  const stream=createStream(scene,structures,opts,skyline,pipe,renderer);
  stream.update(guess,true);
  const shaderStore=groundMaterials(assets,sky,time);
  const template=new T.Mesh(new T.PlaneGeometry(),[...shaderStore.values()]);
  const warming=[pipe.prewarmOutput?.(),pipe.prewarm(template).finally(()=>template.geometry.dispose())];
  const trees=prepareTrees(assets,time);
  trees.catch(()=>{});
  const prepared=city.then(add=>{
    const block=new T.Group();block.name='街区与远景';scene.add(block);
    const cityGroup=add(block);
    const map=cityGroup.children[0]?.material.map;
    if(map&&!lite)renderer.initTexture(map);
    return pipe.prewarm(block);
  });
  const world=await geography;
  initNavigation(world,structures);world.stream=stream;
  const updates=world.visualUpdates=[];
  world.player=createPlayer(scene,sky);
  const control=attach(world);
  const ground=addGround(scene,world,assets,sky,time,shaderStore),terrain=ground.userData.stream;
  stream.bindTerrain(terrain);
  installXinghuWater(terrain.xinghu,world,sky,time);
  const batch=(name,make)=>{
    const group=new T.Group();group.name=name;scene.add(group);make(group);
    warming.push(pipe.prewarm(group));
  };
  const first=stream.prime(camera);
  warming.push(prepared);
  await progress('连接路口、桥面与台阶',64);
  await progress('铺设操场与道路',71);
  const fields=await turf;
  batch('操场与桥梁',g=>{sports(g,assets,world,lite,fields);bridges(g,world,lite);runners(g,world,time,sky,lite)});
  await progress('生成行道树与珞珈山林',78);
  const types=await trees;
  batch('山林',g=>{world.trees=plantCampus(g,assets,world,time,sky,lite,types);fallingCherry(g,world,time,lite);avenueFloor(g,world,lite)});
  batch('星湖沿岸',g=>{xinghuBank(g,world,assets);xinghuGarden(g,world,assets,time,types)});
  batch('樱顶庭院绿化',g=>{yingGarden(g,types,world)});
  await progress('布置沿街设施',85);
  batch('街道',g=>{streets(g,world);parking(g,world,lite);edging(g,world,lite);gallery(g,world,lite)});
  world.update=(camera,force=false)=>{
    const hint=nextPoint(control);
    stream.update(camera,force,hint);
    if(terrain.update(camera,force,hint))renderer.shadowMap.needsUpdate=true;
    for(const cb of updates)cb(camera,force);
    return world.trees.update(camera,force);
  };
  await progress('准备视野内的光影',90);
  await Promise.all([first,...warming]);
  return world;
}


