import * as T from 'three';
import {historicRoof,slopeRoof} from './campus/hillside.js';
import {canvasTexture} from './core.js';
import {size,paintCity,cityBlocks} from './city-data.js';
import CityWorker from './city.worker.js?worker&inline';

function inputData(atlas){
  const palette=[0xf7f4e9,0xfff7ee,0xf6f8f6,0xe8ebea,0xe4ddd1,0xe5e5de,0xfdf6e9].map(c=>new T.Color(c).toArray());
  // The two authored roofs use the campus projection. Pass only their generated
  // patches, keeping the terrain worker and geography decoders out of this one.
  const roofs={};
  for(const [id,,height,,base] of atlas.buildings){
    const hip=historicRoof(id);
    if(!hip)continue;
    const coords=[];
    slopeRoof(hip,base,height,(...points)=>{for(const p of points)coords.push(...p)});
    roofs[id]={lip:hip.lip,coords:new Float64Array(coords)};
  }
  return {buildings:atlas.buildings,roofs,palette};
}
function attachCity(scene,blocks,pixels,backend){
  const map=pixels?new T.DataTexture(pixels,size,size):canvasTexture(size,size,paintCity);
  if(pixels){
    map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.flipY=true;map.needsUpdate=true;
  }
  map.anisotropy=2;
  const walls=new T.MeshStandardMaterial({map,color:0xffffff,vertexColors:true,roughness:.87,side:T.DoubleSide});
  walls.shadowSide=T.DoubleSide;
  walls.onBeforeCompile=s=>{
    s.vertexShader='attribute float facade;varying float styleBlock;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstyleBlock=facade;');
    s.fragmentShader='varying float styleBlock;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      float style=floor(styleBlock+.5);
      vec2 panel=vec2(mod(style,4.),3.-floor(style*.25));
      vec2 uvFrag=(panel+.003+fract(vMapUv)*.994)*.25;
      vec4 cladding=textureGrad(map,uvFrag,dFdx(vMapUv)*.249,dFdy(vMapUv)*.249);
      diffuseColor*=cladding;
    `)
  };
  const root=new T.Group();root.name='街区与宿舍 · 基于建筑轮廓';root.userData.backend=backend;scene.add(root);
  for(const b of blocks){
    const g=new T.BufferGeometry();
    for(const [name,n] of [['position',3],['uv',2],['facade',1],['color',3],['normal',3]])g.setAttribute(name,new T.BufferAttribute(b[name],n));
    g.setIndex(new T.BufferAttribute(b.index,1));
    g.boundingSphere=new T.Sphere(new T.Vector3().fromArray(b.sphere),b.sphere[3]);
    const m=new T.Mesh(g,walls);m.name='block '+b.key;m.receiveShadow=true;m.castShadow=true;root.add(m);
  }
  return root;
}
export function addCity(scene,world){
  return attachCity(scene,cityBlocks(inputData(world.atlas),T),null,'main');
}
export async function prepareCity(atlas){
  let worker,timer;
  try{
    worker=new CityWorker();
    const result=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('City worker timeout')),15000);
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      worker.onerror=e=>{e.preventDefault();reject(Error(e.message||'City worker unavailable'))};
      worker.onmessageerror=()=>reject(Error('Unable to decode city worker result'));
      const input=inputData(atlas);
      worker.postMessage(input,Object.values(input.roofs).map(r=>r.coords.buffer));
    });
    return scene=>attachCity(scene,result.blocks,result.pixels,result.pixels?'worker':'worker-geometry');
  }catch(error){
    console.warn('Preparing city on the main thread',error);
    return scene=>addCity(scene,{atlas});
  }finally{clearTimeout(timer);worker?.terminate()}
}
