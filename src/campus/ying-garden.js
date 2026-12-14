import * as T from 'three';
import {lcg,putInstances,v} from '../core.js';
import {YING_SITE} from './ying.js';

const greenBeds = [
  [[-51.10,-47.13],[-3.20,-46.45],[-2.86,-51.04],[-50.08,-51.84]],
  [[3.05,-46.38],[51.10,-45.78],[53.80,-50.23],[3.25,-51.04]],
  [[-23.30,-64.17],[-9.30,-61.69],[-9.30,-63.02],[-17.98,-65.60],[-19.28,-80.32],[-24.22,-80.32]],
  [[10.50,-61.52],[23.23,-61.35],[25.91,-63.70],[25.88,-79.67],[21.44,-79.67],[21.26,-66.41],[12.38,-64.39]],
];

function inside(x,z,polygon){
  let yes=false,previous=polygon.at(-1);
  for(const current of polygon){
    const [ax,az]=previous,[bx,bz]=current;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)yes=!yes;
    previous=current;
  }
  return yes;
}

function worldXZ(x,z){
  const c=Math.cos(YING_SITE.yaw),s=Math.sin(YING_SITE.yaw);
  return [YING_SITE.x+x*c+z*s,YING_SITE.z-x*s+z*c];
}

export function yingGarden(parent,types,world){
  const root=new T.Group();root.name='樱顶 · 庭院绿化';parent.add(root);
  const random=lcg(82026),shrubs=[],shrubPositions=[],shrubScales=[],shrubColors=[];
  const shrubGeometry=new T.IcosahedronGeometry(.5,2);
  const shrubMaterial=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true});
  const treeMatrices=[],treeColors=[],sample={};
  const shrubBed=(polygon,spacing,scaleRange)=>{
    const xs=polygon.map(p=>p[0]),zs=polygon.map(p=>p[1]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    for(let z=minZ+.36;z<maxZ-.2;z+=spacing){
      for(let x=minX+.34;x<maxX-.2;x+=spacing){
        if(!inside(x,z,polygon))continue;
        const [wx,wz]=worldXZ(x,z),y=world.ground(wx,wz,sample);
        if(sample.name==='path'||sample.name==='asphalt'||sample.name==='stair'||sample.name==='stairs')continue;
        const scale=scaleRange[0]+random()*(scaleRange[1]-scaleRange[0]);
        shrubs.push(new T.Matrix4().makeRotationY(random()*Math.PI*2)
          .scale(v(scale*(.82+random()*.32),scale*(.72+random()*.38),scale*(.82+random()*.32)))
          .setPosition(x,y-YING_SITE.y+scale*.58,z));
        shrubColors.push(new T.Color().setHSL(.285+random()*.065,.30+random()*.19,.22+random()*.11));
      }
    }
  };
  shrubBed(greenBeds[0],1.48,[.48,.68]);
  shrubBed(greenBeds[1],1.48,[.48,.68]);
  shrubBed(greenBeds[2],1.62,[.53,.76]);
  shrubBed(greenBeds[3],1.62,[.53,.76]);
  const bushes=putInstances(root,shrubGeometry,shrubMaterial,shrubs,false,true,shrubColors);
  if(bushes)bushes.name='樱顶 · 修剪灌木';

  // Four restrained evergreen forms anchor the side courts without masking windows.
  const treeParts=types(0,false);
  for(const [x,z,height] of [[-21.2,-69,7.2],[-16.5,-76.2,6.6],[22.8,-69.2,7.4],[18.6,-76.5,6.8]]){
    if(!greenBeds.slice(2).some(p=>inside(x,z,p)))continue;
    const [wx,wz]=worldXZ(x,z),y=world.ground(wx,wz,sample);
    const scaleY=height/10.32,scaleX=scaleY*.88;
    treeMatrices.push(new T.Matrix4().makeRotationY(random()*Math.PI*2)
      .scale(v(scaleX,scaleY,scaleX*.94)).setPosition(x,y-YING_SITE.y-.12,z));
    treeColors.push(new T.Color(.76+random()*.16,.86+random()*.13,.75+random()*.14));
  }
  for(let i=0;i<treeParts.length;i++){
    const part=treeParts[i];
    const trees=putInstances(root,part.geometry,part.material,treeMatrices,true,true,i?treeColors:null);
    if(trees)trees.name=i?'樱顶 · 香樟冠层':'樱顶 · 香樟树干';
  }
  return root;
}
