import * as T from 'three';
import {gunzipSync} from 'fflate';
import {orient} from './geo.js';
import {modelFactory,leases} from './models.js';
import {constrained} from './quality.js';
import {clipAt} from './visitor.js';

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
export async function loadSkyline(){
  const path='survey/skyline.bin',stock=window.__STOCK?.[path];
  let data;
  if(stock){const text=atob(stock);data=new Uint8Array(text.length);for(let i=0;i<text.length;i++)data[i]=text.charCodeAt(i)}
  else{const r=await fetch(import.meta.env.BASE_URL+path);if(!r.ok)throw Error(path);data=new Uint8Array(await r.arrayBuffer())}
  if(data[0]===31&&data[1]===139)data=gunzipSync(data);
  const n=new DataView(data.buffer,data.byteOffset).getUint32(0,true);
  const {items,palette}=JSON.parse(new TextDecoder().decode(data.subarray(4,4+n)));
  const values=new Int16Array(data.buffer,data.byteOffset+4+n),result=new Map();
  const colors=palette.map(k=>new T.Color(k)),material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,flatShading:true});
  for(const {name,start,count} of items){
    const p=new Float32Array(count*9),rgb=new Uint8Array(count*9);
    for(let i=0,k=start*10;i<p.length;){
      const color=colors[values[k++]];
      for(let j=0;j<3;j++){
        rgb[i]=Math.round(color.r*255);rgb[i+1]=Math.round(color.g*255);rgb[i+2]=Math.round(color.b*255);
        for(let c=0;c<3;c++)p[i++]=values[k++]*.02;
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('color',new T.BufferAttribute(rgb,3,true));
    geo.computeBoundingSphere();const o=new T.Mesh(geo,material);o.name='远景 · '+name;o.castShadow=o.receiveShadow=true;result.set(name,o);
  }
  return result;
}

// Predict the next bend from the route polyline. Looking up a future point must
// not advance the visitor's own route cursor. Tours can jump across campus.
export function nextPoint(control){
  const t=control?.touring;
  if(t&&!t.paused){const [x,y,z]=clipAt(Math.min(control.duration,t.t+2.5)).position;return {x,y,z}}
  const w=control?.route;if(!w||w.paused)return null;
  const distance=Math.min(w.done+(constrained?65:110),w.length);let i=w.step;
  while(i+1<w.dist.length&&w.dist[i]<distance)i++;
  return w.pts[i];
}

export function createStream(scene,items,opts,skyline,pipe,renderer,terrain){
  const factory=modelFactory(opts),registry=leases(opts);
  const dir=new T.Vector3(),prior=new T.Vector3(Infinity,0,0),forward=new T.Vector3();
  const limit=constrained?7:9,linger=constrained?250:750;
  let busy=null,created=0,evicted=0,discarded=0,highWater=0,clock=0,lastHint=null,work=[],first=true,errors=0,closed=false;
  const now=()=>performance.now();
  const active=()=>items.filter(q=>q.obj);
  const failures=[];
  for(const q of items){
    const proxy=skyline.get(q.name);if(!proxy)throw Error('Missing skyline for '+q.name);
    q.proxy=orient(proxy,q.a);scene.add(q.proxy);
    q.radius=Math.min(129,Math.max(9,proxy.geometry.boundingSphere.radius));q.wanted=false;q.until=0;
  }
  function release(q){
    if(!q.obj)return;
    q.proxy.visible=q.visible;scene.remove(q.obj);q.lease.release();q.lease=q.obj=q.flowers=null;evicted++;
    if(q.near)renderer.shadowMap.needsUpdate=true;
  }
  function trim(stamp){
    const cold=active().filter(q=>!q.wanted).sort((a,b)=>a.until-b.until);
    let n=active().length;
    for(const q of cold){if(q.until>stamp&&n<=limit)break;release(q);n--}
  }
  async function prepare(q){
    let lease;
    try{
      const obj=await factory.make(q.name);
      lease=registry.acquire(obj);
      if(!q.wanted||closed){discarded++;return}
      orient(obj,q.a);obj.name=q.name;
      // Prewarm with the actual target, fog and lights. Polling must finish
      // before a cancelled job is allowed to dispose its material programs.
      const compiled=pipe.prewarm(obj);
      let at=now();
      for(const t of lease.textures){
        if(!q.wanted||closed)break;
        if(!t.image)continue;
        renderer.initTexture(t);
        if(!first&&now()-at>(constrained?1.3:2.6)){await frame();at=now()}
      }
      await compiled;
      if(!first)await frame();
      if(!q.wanted||closed){discarded++;return}
      q.lease=lease;lease=null;q.obj=obj;q.flowers=obj.getObjectByName('时令花卉');
      scene.add(obj);obj.visible=q.visible;q.proxy.visible=false;
      if(q.flowers)q.flowers.visible=q.distance<(opts.low?77:112);
      created++;renderer.shadowMap.needsUpdate=true;
      trim(now());highWater=Math.max(highWater,active().length);
    }catch(error){
      errors++;failures.push(q.name);q.failed=true;console.error('Landmark',q.name,error);
    }finally{lease?.release()}
  }
  function pump(){
    if(busy||closed)return;
    const q=work.find(q=>!q.obj&&!q.failed);if(!q)return;
    busy=q;prepare(q).finally(()=>{busy=null;pump()});
  }
  function update(camera,force=false,hint=null){
    const stamp=now(),p=camera.position;
    camera.getWorldDirection(dir);
    if(!force&&p.distanceToSquared(prior)<9&&dir.dot(forward)>.998&&stamp-clock<220&&!!hint===!!lastHint)return;
    clock=stamp;prior.copy(p);forward.copy(dir);lastHint=hint;
    const scale=T.MathUtils.clamp(53/camera.fov,.8,1.7),fov=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect);
    const critical=[],warm=[];
    for(const q of items){
      const a=q.a,dx=a.x-p.x,dz=a.z-p.z,dy=(a.y??a.elevation)+9-p.y;
      const d=Math.max(1,Math.hypot(dx,dz,dy)),surface=d-q.radius,dot=(dir.x*dx+dir.z*dz+dir.y*dy)/d;
      const inView=dot>Math.cos(Math.min(2.2,Math.max(fov,camera.fov*Math.PI/360)+.22+Math.asin(Math.min(.99,q.radius/d))));
      const pixels=scale*q.radius/d,approach=hint&&Math.hypot(hint.x-a.x,hint.z-a.z)<q.radius+92;
      q.distance=d;q.visible=dx*dx+dz*dz<q.cut*q.cut;q.near=surface<225;
      q.critical=surface<90||(inView&&surface<385*scale&&pixels>.055);
      // A nearby object behind the eye should not win the launch slot over
      // the landmark framed by the selected viewpoint.
      q.score=surface-155*dot+(q.obj?-25:0)-(approach?67:0)+(inView?0:260);
      if(q.critical)critical.push(q);
      else if(approach||surface<(constrained?138:204)||(inView&&surface<(constrained?450:555)*scale&&pixels>.038))warm.push(q);
      q.wanted=false;
      if(q.obj)q.obj.visible=q.visible;
      q.proxy.visible=q.visible&&!q.obj;
      if(q.flowers)q.flowers.visible=d<(opts.low?77:112);
    }
    const sort=(a,b)=>a.score-b.score;
    work=critical.sort(sort).concat(warm.sort(sort)).slice(0,limit);
    for(const q of work){q.wanted=true;q.until=stamp+linger}
    trim(stamp);pump();
  }
  const needsSigns=()=>work.some(q=>q.name==='国立武汉大学牌楼');
  const signsPending=()=>needsSigns()?(factory.stats().signsPending??0):0;
  function pending(){return signsPending()+work.reduce((n,q)=>n+(!q.obj&&!q.failed?1:0),0)+(busy&&!busy.wanted?1:0)}
  const terrainPending=()=>terrain?.pending??0;
  async function prime(camera){
    update(camera,true);
    const primary=work.find(q=>q.critical);
    await Promise.all([terrain?.prime(camera),(async()=>{while(!closed&&primary&&primary.wanted&&!primary.obj&&!primary.failed)await frame()})()]);
    first=false;
  }
  async function idle(){
    while(!closed&&(pending()||terrainPending()||active().some(q=>!q.wanted))){trim(now());await frame()}
    if(errors)throw Error('Failed models: '+failures.join('、'));
  }
  function stats(){
    const area=terrain?.stats();
    return {active:active().map(q=>q.name),created,evicted,discarded,errors,highWater,limit,pending:pending()+(area?.pending??0),
      requested:work.map(q=>q.name),...registry.stats(),...factory.stats(),terrain:area};
  }
  function forCamera(camera){
    update(camera,true);terrain?.update(camera,true);
    const primary=work.find(q=>q.critical);
    return ()=>closed||!primary||!primary.wanted||primary.failed||!!primary.obj&&!terrainPending();
  }
  return {update,prime,idle,stats,forCamera,bindTerrain(t){terrain=t},
    get clear(){return !pending()&&!terrainPending()},
    get detailed(){return !work.some(q=>q.critical&&!q.obj)&&!terrainPending()&&(!needsSigns()||(!signsPending()&&!factory.stats().signsFailed))},
    dispose(){
      if(closed)return;closed=true;work=[];const mats=new Set();
      for(const q of items){q.wanted=false;release(q);q.proxy.removeFromParent();q.proxy.geometry.dispose();mats.add(q.proxy.material)}
      for(const mat of mats)mat.dispose();factory.close();terrain?.dispose?.();
    }
  };
}
