import * as T from 'three';
import {buildLandmark} from './landmark-builders.js';

// A worker exclusively owns new geometry until it transfers its backing stores.
// Cached material images stay valid between jobs. Only a copy of their pixels
// travels. Shared surface maps are sent by name and never cloned here.
function encode(root){
  const textures=[],materials=[],geometries=[],transfers=new Set(),ids=new Map();
  const owned=a=>{transfers.add(a.buffer);return a};
  function texture(t){
    if(t.userData.asset)return t.userData.asset;
    if(ids.has(t))return ids.get(t);
    const image=t.image,w=image.width,h=image.height;
    const data=t.isDataTexture?image.data.slice():new Uint8Array(image.getContext('2d').getImageData(0,0,w,h).data.buffer);
    const {wrapS,wrapT,magFilter,minFilter,anisotropy,flipY,generateMipmaps,colorSpace,rotation,premultiplyAlpha}=t;
    const key=textures.push({data:owned(data),w,h,repeat:t.repeat.toArray(),offset:t.offset.toArray(),center:t.center.toArray(),
      props:{wrapS,wrapT,magFilter,minFilter,anisotropy,flipY,generateMipmaps,colorSpace,rotation,premultiplyAlpha}})-1;
    ids.set(t,key);return key;
  }
  function material(m){
    if(ids.has(m))return ids.get(m);
    const props={},maps={},vectors={};
    for(const [k,value] of Object.entries(m)){
      if(value?.isTexture)maps[k]=texture(value);
      if(value?.isColor||value?.isVector2)vectors[k]=value.toArray();
    }
    for(const k of ['name','roughness','metalness','flatShading','fog','emissiveIntensity','side','shadowSide','opacity','transparent','vertexColors','bumpScale','normalMapType','alphaTest','depthTest','depthWrite','colorWrite','polygonOffset','polygonOffsetFactor','polygonOffsetUnits','toneMapped','envMapIntensity','reflectivity','forceSinglePass','dithering','blending','premultipliedAlpha'])if(k in m)props[k]=m[k];
    const key=materials.push({type:m.type,props,maps,vectors})-1;ids.set(m,key);return key;
  }
  function geometry(g){
    if(ids.has(g))return ids.get(g);
    if(!g.boundingSphere)g.computeBoundingSphere();
    const attrs=Object.entries(g.attributes).map(([k,a])=>[k,owned(a.array),a.itemSize,a.normalized]);
    const key=geometries.push({attrs,index:g.index&&owned(g.index.array),groups:g.groups,sphere:[...g.boundingSphere.center,g.boundingSphere.radius]})-1;
    ids.set(g,key);return key;
  }
  function node(o){
    if(o.matrixAutoUpdate)o.updateMatrix();
    const item={name:o.name,matrix:o.matrix.toArray(),visible:o.visible,order:o.renderOrder,children:o.children.map(node)};
    if(o.isMesh){
      item.geo=geometry(o.geometry);item.mat=Array.isArray(o.material)?o.material.map(material):material(o.material);
      item.cast=o.castShadow;item.receive=o.receiveShadow;
      if(o.isInstancedMesh){item.instances=owned(o.instanceMatrix.array);item.count=o.count;if(o.instanceColor)item.tints=owned(o.instanceColor.array)}
    }
    return item;
  }
  const tree=node(root);
  return {payload:{tree,geometries,materials,textures},transfers:[...transfers]};
}
const shared=asset=>{const t=new T.Texture();t.userData.asset=asset;return t};
const assets={'granite-color':shared('granite-color'),'granite-normal':shared('granite-normal')};
const grain=shared('grain');
self.onmessage=({data:{name,low}})=>{
  try{
    const {payload,transfers}=encode(buildLandmark(name,{grain,assets,low}));
    self.postMessage(payload,transfers);
  }catch(e){self.postMessage({error:e.stack??String(e)})}
};
