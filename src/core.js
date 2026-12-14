import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU=Math.PI*2, v=(x,y,z)=>new T.Vector3(x,y,z);
export function lcg(seed) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
export function group(parent,x=0,y=0,z=0){
  const a=new T.Group(); a.position.set(x,y,z);parent.add(a);return a;
}
export function mesh(parent,geo,mat,x=0,y=0,z=0,shadow=true){
  const obj=new T.Mesh(geo,mat);
  obj.castShadow=shadow;obj.receiveShadow=true; obj.position.set(x,y,z);parent.add(obj);return obj;
}
export function box(parent,mat,x,y,z,w,h,d,bevel=0){
  return mesh(parent,bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d),mat,x,y,z)
}
export function cyl(parent,mat,x,y,z,r,h,n=24,rb=r){
  return mesh(parent,new T.CylinderGeometry(r,rb,h,n),mat,x,y,z)
}
export function canvasTexture(w,h,paint,space=T.SRGBColorSpace){
  // Offline silhouette extraction only needs material colour and topology.
  if(!globalThis.document&&!globalThis.OffscreenCanvas)return new T.Texture();
  const canvas=globalThis.document?document.createElement('canvas'):new OffscreenCanvas(w,h);canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=space;tex.anisotropy=4;tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}
export const std=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.83,...extra});
export function stoneGrain(){
  const r=lcg(493);
  return canvasTexture(768,768,(ctx,w,h)=>{
    const img=ctx.createImageData(w,h),data=img.data;
    for(let i=0;i<data.length;i+=4){
      const b=225+32*(r()-.5)-Math.pow(r(),14)*84;
      data[i]=b+3;data[i+1]=b+2;data[i+2]=b;data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    for(let i=0;i<11500;i++){
      ctx.fillStyle=r()>.6?'rgba(255,254,248,.45)':'rgba(91,79,65,.26)';
      ctx.fillRect(r()*w,r()*h,1+r()*2,1+r()*2)
    }
  })
}
// Give cut stone a stable grain density across differently sized pieces.
export function stoneUV(g,density=1.25){
  const {position:p,normal:n,uv:u}=g.attributes;
  for(let i=0;i<p.count;i++){
    const a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));
    u.setXY(i,(a>b&&a>c?p.getZ(i):p.getX(i))*density,(b>a&&b>c?p.getZ(i):p.getY(i))*density);
  }
  return g;
}
// Static pieces are batched by material, reflecting transforms are kept separate.
export function flatten(root) {
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert(), batches=new Map(),instances=[];
  root.traverse(o=>{
    if(!o.isMesh)return;
    const mat=o.material;
    const transform=inv.clone().multiply(o.matrixWorld);
    if(Array.isArray(mat)||o.isInstancedMesh||transform.determinant()<0){
      const obj=o.clone(false);transform.decompose(obj.position,obj.quaternion,obj.scale);instances.push(obj);return
    }
    const key=mat.uuid+'-'+(+o.castShadow)+'-'+(+o.receiveShadow)+'-'+Object.keys(o.geometry.attributes).sort().join(',');
    if(!batches.has(key)) batches.set(key,{mat,cast:o.castShadow,receive:o.receiveShadow,list:[]});
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(transform);g.clearGroups();batches.get(key).list.push(g)
  })
  root.clear();
  for(const o of instances)root.add(o);
  for(const {mat,list,cast,receive} of batches.values()){
    const geo=list.length===1?list[0]:mergeGeometries(list);
    const obj=mesh(root,geo,mat,0,0,0,cast);obj.receiveShadow=receive;
    if(list.length>1) for(const g of list)g.dispose();
  }
  return root;
}
export function putInstances(parent,geo,material,transforms,cast=true,receive=true,colors=null){
  if(!transforms.length)return;
  const m=new T.InstancedMesh(geo,material,transforms.length);
  for(let i=0;i<transforms.length;i++){m.setMatrixAt(i,transforms[i]);if(colors)m.setColorAt(i,colors[i])}
  m.castShadow=cast;m.receiveShadow=receive;parent.add(m);m.computeBoundingSphere();return m;
}
export function copyMany(parent,source,placements){
  source.updateWorldMatrix(true,true);
  const matrices=placements.map(([x,z,yaw=0,y=0,s=1])=>new T.Matrix4().makeRotationY(yaw).scale(v(s,s,s)).setPosition(x,y,z));
  source.traverse(o=>{
    if(!o.isMesh)return;
    putInstances(parent,o.geometry,o.material,matrices.map(m=>m.clone().multiply(o.matrixWorld)),o.castShadow,o.receiveShadow)
  });
}
