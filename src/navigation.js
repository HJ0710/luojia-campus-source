import {pavilionFootings,PAVILION,terrace} from './campus/xinghu-park.js';
import {TEACHING,schoolBlocks,teachingDeck} from './campus/teaching.js';
import {registerBridges} from './campus/crossings.js';
import {registerBikes,makeRoadTest} from './streets.js';
import {registerSports} from './sports.js';
import {GATE,LIMITS,uvToWorld} from './geo.js';
import {plazaBlocks} from './plaza.js';
import {YING_SITE,yingBlocks,yingHeightAt} from './campus/ying.js';
import {yingGardenBlocks} from './campus/ying-garden.js';
import {adminBlocks,adminHeightAt,standRoutes} from './campus/admin.js';
import * as I from './campus/info.js';
import * as X from './campus/xinghu.js';
import * as L from './campus/library.js';
import * as S from './campus/science.js';
import * as D from './campus/landmarks.js';
export const YING=YING_SITE,ADMIN={x:757.91846,y:53.10,z:-546.13609,yaw:-3.0324561};
export const INFO={...I.infoPlacement,y:33.15},STAND={...I.infoGrandstandPlacement,y:32.60},GYM={...I.bambooGymPlacement,y:34.4};
const {abs,max,sin,cos}=Math;
const YING_LIBRARY_FRONT=[-18.69,20.91,-80.5,-66.72];
const YING_ENTRY=[-1.31,2.29];
const YING_ENTRY_BLOCKS=Object.freeze(yingBlocks.flatMap(block=>
  block.every((value,index)=>value===YING_LIBRARY_FRONT[index])
    ? [[block[0],YING_ENTRY[0],block[2],block[3]],
       [YING_ENTRY[1],block[1],block[2],block[3]],
       [YING_ENTRY[0],YING_ENTRY[1],block[2],-70.20]]
    : [block]
).concat(yingGardenBlocks));
function yingNavigationHeightAt(x,z){
  if(x>=YING_ENTRY[0]&&x<=YING_ENTRY[1]&&z<-66.61&&z>-70.20)return 16.875;
  return yingHeightAt(x,z)
}

function surfaceSystem(world){
  const areas=[],extra=[],domain=LIMITS;
  function place(a,blocks=[],test=null,reach=132){
    const {x,z,yaw}=a;
    const layer={x,z,c:cos(yaw),s:sin(yaw),y:a.y??a.elevation,blocks,test,reach};
    if(!blocks)layer.blocks=[];
    areas.push(layer);return layer
  }
  function patch(test){extra.push(test)}
  function elevation(x,z,result){
    const h=world.ground(x,z,result);
    for(const a of areas){
      if(!a.test)continue;
      const dx=x-a.x,dz=z-a.z;if(abs(dx)>a.reach||abs(dz)>a.reach)continue;
      const v=a.test(dx*a.c-dz*a.s,dx*a.s+dz*a.c);
      if(v!=null)return v+a.y
    }
    for(const test of extra){const t=test(x,z);if(t!=null)return t}
    return h
  }
  function walkable(x,z,padding=.21,roadOnly=false){
    if(x<domain[0]||x>domain[2]||z<domain[1]||z>domain[3])return false;
    let override=false;
    for(const a of areas){
      const dx=x-a.x,dz=z-a.z;if(abs(dx)>a.reach||abs(dz)>a.reach)continue;
      const u=dx*a.c-dz*a.s,w=dx*a.s+dz*a.c;
      for(const r of a.blocks)if(u>r[0]-padding&&u<r[1]+padding&&w>r[2]-padding&&w<r[3]+padding)return false;
      if(a.test&&a.test(u,w)!=null){
        if(roadOnly)return false; // Staircases, terraces and running tracks.
        override=true
      }
    }
    if(roadOnly)return world.nav.at(x,z)>0&&!extra.some(test=>test(x,z)!=null);
    return override||world.nav.at(x,z)>0||extra.some(test=>test(x,z)!=null)
  }
  function pick(origin,dir){
    let prev=0;
    for(let t=.14;t<1800;t+=max(.42,t*.019)){
      const x=origin.x+dir.x*t,z=origin.z+dir.z*t;
      if(x<-958||x>1918||z<-1918||z>1342)break;
      if(origin.y+dir.y*t<=elevation(x,z)){
        let hi=t;
        for(let k=0;k<13;k++){
          const mid=(prev+hi)*.5;
          if(origin.y+dir.y*mid>elevation(origin.x+dir.x*mid,origin.z+dir.z*mid))prev=mid;else hi=mid
        }
        return origin.clone().addScaledVector(dir,hi)
      }
      prev=t
    }
    return null
  }
  const onRoad=makeRoadTest(world.atlas.roads),surface={};
  function ridable(x,z){
    if(!onRoad(x,z))return false;
    surface.name=null;
    world.ground(x,z,surface);
    return surface.name==='asphalt'&&walkable(x,z,.4,true)
  }
  Object.assign(world,{areas,place,patch,elevation,walkable,ridable,pick})
}
// The entire campus remains navigable without building any Three.js meshes.
// The spatial scheduler owns visual resources independently of these layers.
export function landmarkList(){
  const structures=[];
  function add(name,a,blocks,test,reach=125,cut=1320){
    structures.push({name,a,cut,blocks,test,reach});
  }
  add('国立武汉大学牌楼',{...GATE,y:GATE.y+.028},plazaBlocks,(x,z)=>abs(x)<11.58&&z<42&&z>-61.2?0:null,89,562);
  add('当代楼与高等研究院',L.CONTEMPORARY_SITE,L.contemporaryBlocks,null);
  add('文理学部第五教学楼',L.TEACHING_FIVE_SITE,L.teachingFiveBlocks,L.teachingFiveHeightAt);
  add('图书馆总馆',L.LIBRARY_SITE,L.libraryBlocks,L.libraryHeightAt,190);
  add('老斋舍与老图书馆',YING,YING_ENTRY_BLOCKS,yingNavigationHeightAt,161);
  add('宋卿体育馆',D.LANDMARKS.songqing,D.songqingBlocks,D.songqingHeightAt,57);
  add('鲲鹏广场',D.LANDMARKS.kunpeng,D.kunpengBlocks,D.kunpengHeightAt,24,612);
  add('万林艺术博物馆',D.LANDMARKS.wanlin,D.wanlinBlocks,D.wanlinHeightAt,83);
  add('行政楼与九一二南看台',ADMIN,adminBlocks,adminHeightAt,84);
  add('老理学院',S.SCIENCE_SITES.science,S.scienceBlocks,S.scienceHeightAt,86);
  add('人文馆',S.SCIENCE_SITES.humanities,S.humanitiesBlocks,S.humanitiesHeightAt,70);
  add('星湖 · 博望亭',PAVILION,pavilionFootings,terrace,4.0,590);
  add('信息学部主教',TEACHING,schoolBlocks,teachingDeck,86);
  add('信息科学分馆',INFO,I.infoBlocks,I.infoHeightAt,70);
  add('竹园田径场主席台',STAND,I.infoGrandstandBlocks,I.infoGrandstandHeightAt,37,697);
  add('竹园体育馆',GYM,I.bambooGymBlocks,I.bambooGymHeightAt,56);
  add('珞瑜门',X.luoyuGatePlacement,X.luoyuGateBlocks,X.luoyuGateHeightAt,33,692);
  add('测绘遥感信息工程实验室',X.liesmarsPlacement,X.liesmarsBlocks,X.liesmarsHeightAt,47);
  add('星湖综合实验大楼',X.xinghuPlacement,X.xinghuBlocks,X.xinghuHeightAt,52);
  return structures;
}
export function initNavigation(world,structures=landmarkList()){
  surfaceSystem(world);
  for(const q of structures)q.layer=world.place(q.a,q.blocks,q.test,q.reach);
  world.stairways=standRoutes.map(line=>line.map(([u,v])=>{
    const [x,z]=uvToWorld(ADMIN,u,v);
    return {x,z}
  }));
  world.pathBarriers=[[ADMIN,[-16.48,15.5,19.47,31.8]]];
  world.structures=structures;
  // Keep registration order stable when overlapping surfaces compete.
  registerSports(world);
  registerBikes(world);
  registerBridges(world);
  return structures;
}
