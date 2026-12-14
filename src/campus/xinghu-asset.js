import * as T from 'three';
import {decodeJSON,inflate} from '../terrain-data.js';

// The only retained CPU copy is the compact, indexed asset. The landmark
// stream owns and releases the expanded geometry, materials and instances.
let pending;
export function loadXinghu(){
  if(!pending)pending=(async()=>{
    const path='survey/xinghu.bin';
    let bytes=window.__STOCK?.[path];
    if(!bytes){
      const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),9000);
      try{
        const r=await fetch(import.meta.env.BASE_URL+path,{signal:abort.signal});
        if(!r.ok)throw Error('Missing '+path);
        bytes=new Uint8Array(await r.arrayBuffer());
      }finally{clearTimeout(timer)}
    }
    return readXinghu(inflate(bytes));
  })().catch(e=>{pending=null;throw e});
  return pending;
}

export function readXinghu(raw){
  const data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  let offset=4+data.getUint32(0,true);
  const {version,batches,palette,ripple,waterVertices,waterFaces}=decodeJSON(raw.subarray(4,offset));
  if(version!==1||ripple!==192||batches.length!==4||waterVertices>255)throw Error('Invalid Xinghu header');
  for(const b of batches){
    b.start=offset;offset+=b.verts*6+b.faces*7;
    if(b.verts<1||b.verts>65535||b.faces<1||offset>raw.length)throw Error('Invalid pavilion geometry');
  }
  // The same TIN is already resident for walking. Its separate water sheet
  // survives transition between tiles. Keep this copy for offline validation.
  const footprint=offset;
  offset+=waterVertices*8+waterFaces*3;
  if(offset+ripple*ripple*2!==raw.length)throw Error('Invalid Xinghu water texture');
  return {data,batches,colors:palette.map(c=>new T.Color('#'+c)),ripple,slopes:raw.subarray(offset),footprint,waterVertices,waterFaces};
}

export function pavilionMesh({data,batches,colors},grain){
  const root=new T.Group(),matrix=new T.Matrix4();
  for(const {start,verts,faces,turns,name} of batches){
    const roof=name.startsWith('Curved');
    const pos=new Float32Array(faces*9),rgb=new Uint8Array(faces*9),uv=new Float32Array(faces*6);
    for(let i=0,k=start+verts*6;i<faces;i++,k+=7){
      const color=colors[data.getUint8(k+6)];
      for(let j=0;j<3;j++){
        const id=data.getUint16(k+2*j,true);
        if(id>=verts||!color)throw Error('Invalid Xinghu face');
        const f=start+6*id,p=9*i+3*j;
        const x=pos[p]=data.getInt16(f,true)*.001,y=pos[p+1]=data.getInt16(f+2,true)*.001,z=pos[p+2]=data.getInt16(f+4,true)*.001;
        const ambient=roof?1.035:y<-.32?.72:y>2.46?.74:y<.15?.92:1;
        rgb[p]=Math.min(255,Math.round(color.r*255*ambient));rgb[p+1]=Math.round(color.g*255*ambient);rgb[p+2]=Math.round(color.b*255*ambient);
        uv[i*6+j*2]=x*.79+z*.42;uv[i*6+j*2+1]=z*.72+y*.87;
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.BufferAttribute(pos,3));geom.setAttribute('color',new T.BufferAttribute(rgb,3,true));
    geom.setAttribute('uv',new T.BufferAttribute(uv,2));geom.computeVertexNormals();geom.computeBoundingSphere();
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:roof?.44:.85,
      map:roof?null:grain??null,envMapIntensity:roof?.86:.54});
    const o=new T.InstancedMesh(geom,mat,turns.length);
    turns.forEach((turn,i)=>o.setMatrixAt(i,matrix.makeRotationY(turn*Math.PI/3)));
    o.name=name;o.castShadow=o.receiveShadow=true;root.add(o);
  }
  return root;
}
