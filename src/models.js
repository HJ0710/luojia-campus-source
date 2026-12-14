import * as T from 'three';
import Builder from './landmark-worker.js?worker&inline';
import {buildLandmark} from './landmark-builders.js';
import {loadXinghu,pavilionMesh} from './campus/xinghu-asset.js';
import {printTexture} from './furnishings.js';
import {installYingGlass,loadYingViews} from './campus/ying-glass.js';
import {signRequests} from './sign-requests.js';

const constructors={MeshBasicMaterial:T.MeshBasicMaterial,MeshLambertMaterial:T.MeshLambertMaterial,MeshStandardMaterial:T.MeshStandardMaterial};
function unpack({tree,geometries,materials,textures},assets){
  const maps=textures.map(({data,w,h,props,repeat,offset,center})=>{
    const t=new T.DataTexture(data,w,h);Object.assign(t,props);
    t.repeat.fromArray(repeat);t.offset.fromArray(offset);t.center.fromArray(center);t.needsUpdate=true;return t;
  });
  const mats=materials.map(({type,props,vectors,maps:links})=>{
    const m=new constructors[type]();Object.assign(m,props);
    for(const [k,value] of Object.entries(vectors))m[k].fromArray(value);
    for(const [k,id] of Object.entries(links)){
      if(typeof id==='string'&&id.startsWith('props/'))assets[id]??=printTexture(id.slice(6));
      m[k]=typeof id==='string'?assets[id]:maps[id];
    }
    return m;
  });
  const shapes=geometries.map(({attrs,index,groups,sphere})=>{
    const g=new T.BufferGeometry();for(const [k,a,n,normalized] of attrs)g.setAttribute(k,new T.BufferAttribute(a,n,normalized));
    if(index)g.setIndex(new T.BufferAttribute(index,1));g.groups=groups;
    g.boundingSphere=new T.Sphere(new T.Vector3().fromArray(sphere),sphere[3]);return g;
  });
  function node(d){
    let o;
    if(d.geo==null)o=new T.Group();else{
      const geo=shapes[d.geo],mat=Array.isArray(d.mat)?d.mat.map(k=>mats[k]):mats[d.mat];
      if(d.instances){
        o=new T.InstancedMesh(geo,mat,0);o.count=d.count;o.instanceMatrix=new T.InstancedBufferAttribute(d.instances,16);
        if(d.tints)o.instanceColor=new T.InstancedBufferAttribute(d.tints,3);
      }else o=new T.Mesh(geo,mat);
      o.castShadow=d.cast;o.receiveShadow=d.receive;
    }
    o.name=d.name;o.renderOrder=d.order;o.visible=d.visible;
    o.matrix.fromArray(d.matrix);o.matrix.decompose(o.position,o.quaternion,o.scale);
    for(const child of d.children)o.add(node(child));return o;
  }
  return node(tree);
}
export function modelFactory(opts){
  let worker,failures=0,enabled=!!(globalThis.Worker&&globalThis.OffscreenCanvas),cancel,closed=false;
  const signs=signRequests();
  // createStream submits one geometry job at a time. Each worker result,
  // failure, timeout and shutdown must release this slot exactly once.
  function run(name){
    return new Promise((resolve,reject)=>{
      const builder=worker??=new Builder();
      let settled=false;
      function finish(error,data){
        if(settled)return;
        settled=true;clearTimeout(timer);cancel=null;
        builder.onmessage=builder.onerror=builder.onmessageerror=null;
        if(error)reject(error);else resolve(data);
      }
      const timer=setTimeout(()=>finish(Error('Landmark worker timeout: '+name)),15000);
      cancel=()=>finish(null,null);
      builder.onmessage=({data})=>finish(data?.error?Error(data.error):null,data);
      builder.onmessageerror=()=>finish(Error('Landmark worker message error'));
      builder.onerror=e=>{e.preventDefault();finish(Error(e.message||'Landmark worker error'))};
      try{builder.postMessage({name,low:opts.low})}catch(error){finish(error)}
    });
  }
  return {
    async make(name){
      if(closed)throw Error('Landmark factory is closed');
      if(name==='星湖 · 博望亭')try{
        const asset=await loadXinghu();
        return closed?new T.Group():pavilionMesh(asset,opts.grain);
      }catch(e){console.warn('Using procedural pavilion',e);failures++}
      const glass=name==='老斋舍与老图书馆'&&opts.sky ? loadYingViews(opts.low) : null;
      let root;
      if(enabled)try{
        const data=await run(name);
        // The stream discards this empty, resource-free result on shutdown.
        if(closed)return new T.Group();
        root=unpack(data,{...opts.assets,grain:opts.grain});
      }catch(e){
        if(closed)return new T.Group();
        console.warn('Landmark worker unavailable',name,e);worker?.terminate();worker=null;enabled=false;failures++;
      }
      root??=buildLandmark(name,opts);
      if(glass){
        const atlas=await glass;
        if(atlas)installYingGlass(root,atlas,opts.sky.hour);
      }
      if(name==='国立武汉大学牌楼')signs.attach(root);
      return root;
    },
    stats:()=>({worker:enabled,fallbacks:failures,...signs.stats()}),
    close(){
      if(closed)return;
      closed=true;enabled=false;cancel?.();worker?.terminate();worker=null;signs.close();
    }
  };
}

// Pins shared texture references once for the whole site. Per-asset leases also
// cover repeated material, geometry and instance resources within a model.
export function leases(opts){
  const persistent=new Set([opts.grain,...Object.values(opts.assets)]),references=new Map();
  let bytes=0;
  // A transparent print can be resident before the PNG dimensions are known.
  const lateMaps=new Set();
  const pixelBytes=t=>Math.ceil((t.image?.width??0)*(t.image?.height??0)*4*(t.generateMipmaps?4/3:1));
  function acquire(root){
    const list=new Set(),textures=[];let size=0;
    function keep(resource,n=0){
      if(!resource||list.has(resource)||persistent.has(resource))return;
      list.add(resource);size+=n;
      let entry=references.get(resource);
      if(!entry){references.set(resource,entry={n:0,size:n});bytes+=n}
      entry.n++;
    }
    root.traverse(o=>{
      if(!o.geometry)return;
      const g=o.geometry;
      keep(g,(g.index?.array.byteLength??0)+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0));
      if(o.isInstancedMesh)keep(o,o.instanceMatrix.array.byteLength+(o.instanceColor?.array.byteLength??0));
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        if(list.has(m))continue;keep(m);
        for(const t of Object.values(m))if(t?.isTexture&&!list.has(t)&&!persistent.has(t)){
          if(t.userData.asset?.startsWith('props/'))lateMaps.add(t);
          keep(t,lateMaps.has(t)?0:pixelBytes(t));textures.push(t);
        }
      }
    });
    return {size,textures,release(){
      for(const r of list){const entry=references.get(r);if(--entry.n===0){r.dispose();references.delete(r);lateMaps.delete(r);bytes-=entry.size}}
      list.clear();textures.length=0;
    }};
  }
  return {acquire,stats(){
    let total=bytes;for(const map of lateMaps)total+=pixelBytes(map);
    return {resources:references.size,bytes:total};
  }};
}
