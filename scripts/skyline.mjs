import * as T from 'three';
import {gzipSync} from 'node:zlib';
import {writeFile} from 'node:fs/promises';
import {buildLandmark,landmarkNames} from '../src/landmark-builders.js';
// Far surfaces are taken from the very same factories and coordinate frames as
// the detailed models. Keep long ridges and large faces, skip signs and plants.
const out=[],palette=[],lookup=new Map(),items=[];
const grain=new T.Texture(),assets={'granite-color':grain,'granite-normal':grain};
const v=()=>new T.Vector3(),a=v(),b=v(),c=v(),e=v(),f=v(),mat=new T.Matrix4();
for(const name of landmarkNames){
  const model=buildLandmark(name,{grain,assets,low:true});model.updateMatrixWorld(true);
  const start=out.length/10,box=new T.Box3();
  const small=/牌楼|鲲鹏|博望亭|珞瑜门/.test(name),threshold=small?.38:3.1;
  model.traverse(o=>{
    if(!o.isMesh||o.material.transparent||o.material.alphaTest>0||o.count>120) return;
    const g=o.geometry,p=g.attributes.position,index=g.index?.array,idx=i=>index?index[i]:i;
    const rgb=o.material.color?.getHex()??0xbdb8ae;
    if(!lookup.has(rgb)){lookup.set(rgb,palette.length);palette.push(rgb)}
    const key=lookup.get(rgb);
    for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
      if(o.isInstancedMesh){o.getMatrixAt(j,mat);mat.premultiply(o.matrixWorld)}else mat.copy(o.matrixWorld);
      for(let i=0;i<(index?.length??p.count);i+=3){
        a.fromBufferAttribute(p,idx(i)).applyMatrix4(mat);b.fromBufferAttribute(p,idx(i+1)).applyMatrix4(mat);c.fromBufferAttribute(p,idx(i+2)).applyMatrix4(mat);
        const area2=e.subVectors(b,a).cross(f.subVectors(c,a)).length();
        if(area2<threshold)continue;
        out.push(key);
        for(const t of [a,b,c]){
          box.expandByPoint(t);
          for(const x of t){if(!Number.isFinite(x)||Math.abs(x)>655)throw Error(name+' coordinate');out.push(Math.round(x*50))}
        }
      }
    }
  });
  const count=out.length/10-start;
  if(!count)throw Error('No silhouette for '+name);
  items.push({name,start,count,box:[...box.min,...box.max]});
}
const header=Buffer.from(JSON.stringify({items,palette})+' '),n=header.length+(header.length&1),bytes=Buffer.alloc(4+n+out.length*2,32);
bytes.writeUInt32LE(n);header.copy(bytes,4);new Int16Array(bytes.buffer,bytes.byteOffset+4+n,out.length).set(out);
const packed=gzipSync(bytes,{level:9});
await writeFile(new URL('../public/survey/skyline.bin',import.meta.url),packed);
console.log('Skyline:',items.length,'landmarks',out.length/10,'triangles',packed.byteLength,'bytes');

