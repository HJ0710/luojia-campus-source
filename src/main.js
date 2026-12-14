import * as T from 'three';
import {firmament,optics} from './optics.js';
import {prepareTurf} from './turf.js';
import {prepareCity} from './city.js';
import {makeSite} from './site.js';
import {mount} from './hud.js';
import {setupOrientation} from './orientation.js';
import {deviceReport} from './device-report.js';
import {loadSkyline} from './stream.js';
import {lite,constrained} from './quality.js';
import {loadGeography} from './geo.js';

const canvas=document.querySelector('#view'),status=document.querySelector('#loadlabel'),bar=document.querySelector('#bar');
const review=import.meta.env.DEV&&new URLSearchParams(location.search).has('review');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
function fail(text,e){
  if(e)console.error(e?.stack??e);
  const cover=document.querySelector('#loading');cover.hidden=false;cover.style.pointerEvents='auto';cover.style.opacity='1';
  status.textContent=text;status.appendChild(document.createElement('br'));
  const again=document.createElement('button');again.textContent='重新加载';again.onclick=()=>location.reload();status.appendChild(again)
}
function mipImage(image,maxEdge){
  if(image.width<=maxEdge&&image.height<=maxEdge)return image;
  const out=document.createElement('canvas'),k=maxEdge/Math.max(image.width,image.height);
  out.width=Math.round(image.width*k);out.height=Math.round(image.height*k);
  const ctx=out.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,out.width,out.height);
  return out
}
function trimMaps(scene,small){
  if(!small)return;
  const done=new Set();
  scene.traverse(o=>{
    if(!o.material)return;
    for(const m of [o.material].flat())for(const target of [m.map,m.alphaMap,m.normalMap]){
      if(!target?.isCanvasTexture||done.has(target))continue;
      done.add(target);
      const img=target.image;
      const edge=Math.max(img.width,img.height);
      if(edge>800){
        target.image=mipImage(img,edge>1600?1024:896);
        target.needsUpdate=true
      }
    }
  })
}
function loadMaps(small,getRenderer,reliefReady){
  const maps={},loader=new T.ImageLoader();
  const online=import.meta.env.PROD&&!window.__STOCK;
  const prefix=small&&online?'lite/':'';
  const progressive=!small&&online;
  const surfaces=['granite','grass','asphalt','bark','gravel'].flatMap(k=>[k+'-color',k+'-normal']);
  const upgrades=['ambient',...surfaces];
  const keys=['trees','cherry',...upgrades];
  const url=(k,dir)=>import.meta.env.BASE_URL+dir+(k==='trees'||k==='cherry'?'survey/'+k+'.webp':k==='ambient'?'survey/ambient.jpg':'materials/'+k+'.jpg');
  // Stable texture identities allow shader compilation before the images arrive.
  function create(k){
    const t=new T.Texture();
    if(k!=='ambient'&&!k.endsWith('normal'))t.colorSpace=T.SRGBColorSpace;
    if(k!=='ambient'&&k!=='trees'){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=small?2:4}
    return t;
  }
  for(const k of ['sky-spring',...keys])maps[k]=create(k);
  async function image(k,preview=false){
    const img=await loader.loadAsync(url(k,preview?'first/':prefix));
    const edge=k.startsWith('sky-')?(small?1536:2560):k==='trees'?(small?1536:3072):k==='ambient'?(small?1200:2048):small?704:k.includes('grass')?1024:1280;
    return mipImage(img,edge);
  }
  let loaded=0,cursor=0;
  async function prime(k){
    const t=maps[k],preview=progressive&&upgrades.includes(k);
    try{t.image=await image(k,preview)}
    catch(error){if(!preview)throw error;t.image=await image(k)}
    t.needsUpdate=true;
    if(k==='trees'||k==='sky-spring')getRenderer().initTexture(t);
    if(!document.body.dataset.ready&&Number.parseFloat(bar.style.width||'0')<55)bar.style.width=(5+50*++loaded/(keys.length+1))+'%';
  }
  const sky=prime('sky-spring');
  const ready=Promise.all([sky,...Array.from({length:constrained?3:5},async()=>{
    while(cursor<keys.length)await prime(keys[cursor++]);
  })]);
  ready.catch(()=>{});
  let late=null,running=false,started=false,retries=0,timer;
  const missing=new Set(progressive?upgrades:[]);
  async function refine(){
    if(running||!missing.size)return;
    running=true;
    const tasks=[...missing];
    // Refill network slots before the next frame. Limit decoded images waiting
    // on the GPU and serialize uploads, including on high refresh rate displays.
    let uploads=Promise.resolve(),queued=0;
    const maxQueue=constrained?1:2;
    async function download(){
      while(tasks.length){
        const key=tasks.shift();
        try{
          const source=await image(key);
          const commit=async()=>{
            try{
              await next();
              const t=maps[key],preview=t.image;
              try{
                t.dispose();t.image=source;t.needsUpdate=true;
                getRenderer().initTexture(t);missing.delete(key);
              }catch{t.dispose();t.image=preview;t.needsUpdate=true}
            }finally{queued--}
          };
          uploads=uploads.then(commit);queued++;
          if(queued>=maxQueue)await uploads;
        }catch{/* Keep drawing the existing mip while the network recovers. */}
      }
    }
    try{await Promise.all(Array.from({length:constrained?2:3},download));await uploads}
    finally{running=false}
    if(missing.size){
      document.body.dataset.incomplete=[...missing].join(',');
      if(retries<3&&navigator.onLine)timer=setTimeout(refine,750*2**retries++);
    }else{delete document.body.dataset.incomplete;removeEventListener('online',resume)}
  }
  function resume(){if(started){clearTimeout(timer);retries=0;refine()}}
  if(progressive){
    addEventListener('online',resume);
    Promise.all([ready,reliefReady]).then(()=>{started=true;return refine()}).catch(()=>{});
  }
  return {maps,sky,ready,get complete(){return !missing.size},get busy(){return running||!started&&progressive},
    sunset(){
      const key='sky-spring-alternate';
      return late??=image(key).then(img=>{
        const t=maps[key]=create(key);t.image=img;t.needsUpdate=true;return t;
      }).catch(e=>{late=null;throw e})
    }};
}
async function init(){
  if(window.__STOCK)T.DefaultLoadingManager.setURLModifier(url=>window.__STOCK[url.replace(/^\.?\//,'')]??url);
  const small=lite;
  let resolveCity,finishRelief;
  const reliefReady=new Promise(resolve=>{finishRelief=resolve});
  const city=new Promise(resolve=>{resolveCity=resolve});
  const geography=loadGeography(name=>{if(name==='relief')finishRelief()},atlas=>resolveCity(prepareCity(atlas)));
  const images=loadMaps(small,()=>renderer,reliefReady);
  const turf=prepareTurf();
  const resources=Promise.all([loadSkyline(),images.sky]);
  // Geography may fail before graphics initialization completes.
  geography.catch(()=>{});city.catch(()=>{});resources.catch(()=>{});
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:small,powerPreference:'high-performance'});
  if(!gl){fail('当前浏览器无法使用 WebGL 2。请开启硬件加速，或用新版 Chrome 或 Edge 打开。');return}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('显卡上下文已中断，请重新加载场景。')});
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:small,powerPreference:'high-performance'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(53,1,.163,2300);
  const time={value:0};
  const pipe=optics(renderer,scene,camera,small);
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=1.04;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const light=new T.DirectionalLight(),fill=new T.HemisphereLight();
  scene.add(light,light.target,fill);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-39,right:39,top:38,bottom:-40,near:1,far:530});
  light.shadow.camera.updateProjectionMatrix();
  const mapSize=Math.min(renderer.capabilities.maxTextureSize,small?1536:2560);
  light.shadow.mapSize.set(mapSize,mapSize);
  light.shadow.bias=-.000049;
  light.shadow.normalBias=.016;
  let control;
  // On mobile a change to canvas.width can itself enlarge innerWidth if
  // the intrinsic size is still being used. Resolve the CSS box first and
  // set the entire drawing buffer once, including during an orientation change.
  setupOrientation();
  let previousWidth=0,previousHeight=0,previousRatio=0;
  function resize(){
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
    if(w<1||h<1)return;
    const ratio=Math.min(devicePixelRatio||1,small?1.6:1.8,Math.sqrt((small?932000:1960000)/(w*h)));
    if(w===previousWidth&&h===previousHeight&&ratio===previousRatio)return;
    previousWidth=w;previousHeight=h;previousRatio=ratio;
    renderer.setDrawingBufferSize(w,h,ratio);
    camera.aspect=w/h;camera.updateProjectionMatrix();pipe.size();control?.resize()
  }
  resize();addEventListener('resize',resize);
  addEventListener('campusorientationchange',resize);
  new ResizeObserver(resize).observe(canvas);
  document.body.dataset.detailReady='false';
  const [skyline]=await resources;
  const assets=images.maps;
  const sky=firmament(scene,assets);
  const env=new T.CanvasTexture(mipImage(assets['sky-spring'].image,512));env.colorSpace=T.SRGBColorSpace;
  env.mapping=T.EquirectangularReflectionMapping;
  scene.environment=env;
  let sunset=false;
  const center=new T.Vector3(-2500,-6000,4500),dir=new T.Vector3();
  let shadowSpan=0;
  function lightAt(at,span){
    shadowSpan=span;center.copy(at);
    light.target.position.copy(center);
    const vec=sunset?[.94,.405,-.36]:[-.72,1,.67];
    light.position.set(...vec).normalize().multiplyScalar(Math.max(144,span*1.83)).add(light.target.position);
    const shadow=light.shadow.camera;
    Object.assign(shadow,{left:-span,right:span,top:span,bottom:-span,near:.1,far:Math.max(307,span*3.86)});
    shadow.updateProjectionMatrix();
    light.shadow.normalBias=Math.max(.013,span*.00047);
    light.shadow.bias=-.000066;
    sky.sunDir.value.copy(light.position).sub(light.target.position).normalize();
    renderer.shadowMap.needsUpdate=true
  }
  const fogs=[new T.FogExp2(0xd8e6ee,.00136),new T.FogExp2(0xf0c9a1,.00182)];
  let lightRequest=0;
  async function lighting(i){
    const request=++lightRequest;
    if(i){
      try{sky.late.value=await images.sunset()}catch{if(request===lightRequest)sky.late.value=sky.pano.value}
      if(request!==lightRequest)return;
    }
    sunset=!!i;sky.hour.value=i;
    light.color.set(i?0xffba73:0xfff3e1);
    fill.color.set(i?0xb9ccff:0xd0e4ff);fill.groundColor.set(i?0xffc393:0xe8ddcf);
    light.intensity=i?3.87:3.17;fill.intensity=i?1.17:1.51;
    renderer.toneMappingExposure=i?1.018:1.033;
    scene.environmentIntensity=i?.215:.27;
    scene.fog=fogs[+sunset];
    lightAt(center,shadowSpan||65)
  }
  const progress=async(label,pct)=>{if(review)console.log("step",label,performance.now()|0,performance.memory?.usedJSHeapSize/1048576|0);status.textContent=label;bar.style.width=pct+'%';await next()};
  lighting(0);await progress('连接校园地形',59);
  const mark=new T.Mesh(new T.RingGeometry(.22,.265,54),new T.MeshBasicMaterial({transparent:true,opacity:.9,color:0xfff4cc,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-4}));
  mark.rotation.x=-Math.PI/2;mark.visible=false;scene.add(mark);
  let markerAge=9;
  function point(end){mark.visible=true;mark.position.set(end.x,solids.elevation(end.x,end.z)+.085,end.z);markerAge=0}
  function picture(){
    mark.visible=false;pipe.draw();return new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  }
  const lab=review&&new URLSearchParams(location.search).has('lab');
  function attach(solids){
  if(lab){
    document.querySelector('#hud').hidden=true;document.querySelector('#shade').hidden=true;
    camera.position.set(471,144,-532);camera.lookAt(616,48,-737);
    control={step(){},resize(){}};
  }else control=mount(camera,canvas,solids,{picture,lighting,point});
  return control;
  }
  const [solids]=await Promise.all([
    makeSite(scene,assets,time,geography,sky,progress,{camera,pipe,renderer,skyline,attach,city,turf}),
    images.ready
  ]);
  const world=solids;
  trimMaps(scene,small);
  await progress('计算阳光与树影',95);
  const target=new T.Vector3();
  const shadowUpdate=(force=false)=>{
    const p=camera.position;
    const above=Math.max(.6,p.y-world.elevation(p.x,p.z));
    const span=above<8?58:above<23?87:above<56?145:above<108?211:above<194?310:455;
    const lod=solids.update(camera,force);
    camera.getWorldDirection(dir);
    target.copy(p).addScaledVector(dir,span*(above<7?.29:.41));
    target.y=world.elevation(target.x,target.z)+7;
    if(force||span!==shadowSpan||target.distanceTo(center)>span*.28)lightAt(target,span);
    else if(lod&&above<95&&target.distanceTo(center)>span*.135)renderer.shadowMap.needsUpdate=true;
    const haze=T.MathUtils.smoothstep(above,1.6,220);
    scene.fog.density=(sunset?.00179:.00147)*(1-.235*haze);
    const near=above<16?.135:above<45?.39:above<116?.86:1.64;
    if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
  };
  if(review)window.survey={camera,scene,renderer,light,fill,assets,solids,sky,pipe,control,lighting,shadowUpdate,world,time};
  const tickReport=new URLSearchParams(location.search).get('diagnose')==='1'
    ? deviceReport({renderer,canvas,stream:solids.stream,mode:small?'lite':'balanced'}) : null;
  let previous=performance.now(),ready=false;
  let freeze=false;
  document.addEventListener('visibilitychange',()=>{freeze=document.hidden;previous=performance.now()});
  function draw(now){
    // Let the machine idle behind the modal map and in other tabs.
    if(!review&&ready&&(freeze||(small&&now-previous<30.1)||((!document.querySelector('#picker').hidden||!document.querySelector('#popup').hidden)&&now-previous<190))){
      requestAnimationFrame(draw);return
    }
    const dt=Math.min(.11,Math.max(0,(now-previous)*.001));previous=now;
    if(!reduced)time.value+=dt;
    control.step(dt);
    shadowUpdate(!ready);ready=true;
    if(mark.visible){
      markerAge+=dt;mark.material.opacity=Math.max(0,.86-markerAge*.71);mark.scale.setScalar(.7+markerAge*.7);
      if(markerAge>1.25)mark.visible=false;
    }
    pipe.draw();
    tickReport?.(now);
    const complete=images.complete&&solids.stream.detailed;
    const streaming=images.busy||!solids.stream.clear;
    if(document.body.dataset.streaming!==String(streaming))document.body.dataset.streaming=String(streaming);
    if(complete&&document.body.dataset.ready&&document.body.dataset.detailReady!=='true')document.body.dataset.detailReady='true';
    if(!complete&&document.body.dataset.detailReady==='true')document.body.dataset.detailReady='false';
    requestAnimationFrame(draw)
  }
  draw(previous);
  bar.style.width='100%';status.textContent='校园漫游';
  await next();await next();
  document.body.dataset.ready='true';
  const cover=document.querySelector('#loading');cover.style.opacity='0';cover.style.pointerEvents='none';
  setTimeout(()=>{cover.hidden=true},500);
}
init().catch(e=>fail('网页资源加载失败。请确认文件下载完整后重试。',e))
