import * as T from 'three';
import TerrainWorker from './terrain.worker.js?worker&inline';
import {createSampler,trees,inflate,decodeJSON} from './terrain-data.js';
import {createDecoder,payload,surveyFiles} from './terrain-decode.js';
import {terrainStream} from './terrain-stream.js';
export {decodeJSON} from './terrain-data.js';

export const GATE={x:-29.1,z:-76.8,yaw:-.9066,y:25.5};
export const LIMITS=[-682,-1555,1770,1075];
export const uvToWorld=(a,u,v)=>[a.x+u*Math.cos(a.yaw)+v*Math.sin(a.yaw),a.z-u*Math.sin(a.yaw)+v*Math.cos(a.yaw)];
export const localXY=(a,x,z)=>[(x-a.x)*Math.cos(a.yaw)-(z-a.z)*Math.sin(a.yaw),(x-a.x)*Math.sin(a.yaw)+(z-a.z)*Math.cos(a.yaw)];
export const orient=(obj,a)=>{obj.rotation.y=a.yaw;obj.position.set(a.x,a.y??a.elevation,a.z);return obj};
async function binary(name,signal){
  const path=(name==='overview'||name==='relief'?'terrain/':'survey/')+name+'.bin';
  if(window.__STOCK){
    const value=window.__STOCK[path]??window.__STOCK['survey/'+name+'.bin'];
    if(!value)throw Error('Missing '+path);
    return value;
  }
  // Take ownership only once. A failed or CSP-blocked eager request falls
  // through to the regular fetch path, with the original survey as 404 fallback.
  if(name==='relief'&&window.__campusRelief){
    const early=window.__campusRelief;
    delete window.__campusRelief;
    const abort=()=>early.controller.abort();
    signal.addEventListener('abort',abort,{once:true});
    try{
      const data=await early.bytes;
      if(signal.aborted||early.controller.signal.aborted)throw Error('Timeout '+path);
      if(data?.byteLength)return new Blob([data]);
    }finally{signal.removeEventListener('abort',abort)}
  }
  // A stalled optional overview must not hold a usable exact terrain forever.
  const request=new AbortController(),cancel=()=>request.abort();
  const timeout=setTimeout(cancel,name==='overview'?12000:60000);
  signal.addEventListener('abort',cancel,{once:true});
  try{
    const options={signal:request.signal};
    let response=await fetch(import.meta.env.BASE_URL+path,options);
    if(name==='relief'&&response.status===404)response=await fetch(import.meta.env.BASE_URL+'survey/relief.bin',options);
    if(!response.ok)throw Error('Missing '+path);
    // Chromium can reject blob() on large, preloaded responses under bandwidth
    // limits. Read the bytes once, then share an immutable blob with the worker.
    return new Blob([await response.arrayBuffer()]);
  }finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
}
function geographyWorker(){
  let worker,timer,settle,closed=false;
  const ready=new Promise(resolve=>{settle=resolve});
  function finish(error,data){
    if(closed)return;
    closed=true;clearTimeout(timer);
    worker?.terminate();worker=null;
    settle({error,data});
  }
  try{
    worker=new TerrainWorker();
    worker.onmessage=({data})=>data?.tin?finish(null,data):finish(Error(data?.error||'Invalid terrain reply'));
    worker.onerror=e=>{e.preventDefault();finish(Error(e.message||'Terrain worker unavailable'))};
    worker.onmessageerror=()=>finish(Error('Terrain worker message error'));
  }catch(error){finish(error)}
  return {
    send(name,value){
      if(!closed)try{worker.postMessage({name,value})}catch(error){finish(error)}
    },
    wait(){
      // A slow download is not a worker stall. Start the watchdog only after
      // the final input has been submitted, even for an offline document.
      if(!closed)timer=setTimeout(()=>finish(Error('Terrain worker timeout')),15000);
      return ready;
    },
    close(){finish()}
  };
}
export async function loadGeography(tick,receiveAtlas){
  const inputs={},abort=new AbortController();
  // Start every fetch before initialising the inline worker. Each reply can
  // be decoded immediately, including a preloaded terrain response.
  const requests=surveyFiles.map(name=>binary(name,abort.signal));
  const worker=geographyWorker();
  let earlyAtlas;
  try{
    await Promise.all(surveyFiles.map(async(name,i)=>{
      let value;
      try{value=await requests[i]}
      catch(error){if(name!=='overview')throw error;value=null}
      if(abort.signal.aborted)return;
      if(name==='atlas'&&receiveAtlas){
        earlyAtlas=decodeJSON(inflate(await payload(value)));
        if(abort.signal.aborted)return;
        receiveAtlas(earlyAtlas);
        value=null; // The city and the world share this single parsed atlas.
      }
      inputs[name]=value;worker.send(name,value);
      if(name!=='overview')tick?.(name);
    }));
    const {data,error}=await worker.wait();
    if(!error){data.tin.backend='worker';return installGeography(data,earlyAtlas)}
    console.warn('Using main-thread terrain decoder',error);
    const accept=createDecoder();let result;
    for(const name of surveyFiles)result=accept(name,await payload(inputs[name]));
    result.tin.backend='main';return installGeography(result,earlyAtlas);
  }finally{
    worker.close();abort.abort();
  }
}
// Keep the returned sampler and navigation closures separate from the
// transfer/fallback buffers and the worker's lifetime.
function installGeography({tin,tiles,overview,decimated,warning,atlas,groves,cost},earlyAtlas){
  if(warning||!decimated)console.warn('Full terrain fallback',warning||'overview missing');
  const h=tin.header,canopy=trees(groves,h);
  Object.assign(tin,{tiles,overview,decimated,sample:createSampler(tin)});
  const width=h.maxX-h.minX+1,depth=h.maxZ-h.minZ+1;
  const grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
  const nav={cost,width,depth,grid,at:(x,z)=>cost[grid(x,z)]||0,px:n=>h.minX+n%width,pz:n=>h.minZ+Math.floor(n/width)};
  return {tin,atlas:earlyAtlas??atlas,canopy,nav,ground:tin.sample,fields:h.fields};
}
export function groundMaterials(maps,sky,time){
  const shaderStore=new Map();
  // Use the same cartesian coordinates for every layer to make tile edges seamless.
  function terrainMaterial(key,albedo,grain,scale,bump=.55,paver=0){
    const m=new T.MeshStandardMaterial({color:albedo,roughness:.95,
      map:maps[grain+'-color'],normalMap:maps[grain+'-normal'],normalScale:new T.Vector2(bump,bump)});
    if(grain==='asphalt')m.color.multiplyScalar(2.31);
    m.onBeforeCompile=s=>{
      s.uniforms.ambientTile={value:maps.ambient};s.uniforms.sunset=sky.hour;
      s.uniforms.surfaceScale={value:scale};s.uniforms.paver={value:paver};
      s.vertexShader='uniform float surfaceScale;varying vec2 groundPt;\n'+s.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vMapUv=vec2(position.x,-position.z)/surfaceScale;vNormalMapUv=vMapUv;groundPt=position.xz;`);
      s.fragmentShader='uniform sampler2D ambientTile; uniform float sunset,paver; varying vec2 groundPt;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 coords=(groundPt+vec2(960.5,1920.5))/vec2(2881.,3265.);
        vec3 amb=texture2D(ambientTile,vec2(coords.x,1.-coords.y)).rgb;
        float distCam=distance(cameraPosition.xz,groundPt);
        float cloud=mix(amb.r,amb.b,sunset);
        float soft=mix(.11,.68,smoothstep(22.,170.,distCam));
        float tone=mix(1.,cloud,soft)*mix(.56,1.,amb.g);
        float gr=sin(dot(groundPt,vec2(.25,.16)))+cos(dot(groundPt,vec2(-.17,.14)));
        if(paver<0.){
          float patchy=.41*sin(dot(groundPt,vec2(1.65,.5))+.7*gr)+.35*cos(dot(groundPt,vec2(-.63,2.0))+gr);
          tone*=1.08+.108*gr+.114*patchy+.086*sin(.087*groundPt.x+gr*.93);
          diffuseColor.rgb*=vec3(1.065+.072*gr,1.+.022*gr,1.12-.073*gr);
        } else if(paver==0.){
          // Multiple scales break up broad expanses of repeating road texture.
          float age=.5+.24*gr+.064*cos(dot(groundPt,vec2(1.83,-1.21)));
          float mottled=texture2D(map,vMapUv*.203+vec2(.41,.72)).r;
          tone*=.893+.12*age+.42*mottled;
          diffuseColor.rgb*=mix(vec3(.99,1.,1.03),vec3(1.11,1.054,.98),age);
        } else if(paver>.0){
          vec2 u=groundPt/paver;
          vec2 edge=abs(fract(u+.5)-.5)/max(vec2(.001),fwidth(u));
          float joint=1.-smoothstep(.18,1.,min(edge.x,edge.y));
          float rnd=fract(51.912*fract(dot(floor(u),vec2(.06711,.00583))));
          tone*=mix(1.,(.94+.105*rnd)*(1.-.18*joint),1.-smoothstep(19.,78.,distCam));
        }
        diffuseColor.rgb*=tone;
      `)
    };
    m.customProgramCacheKey=()=> 'ground.globe.3';
    shaderStore.set(key,m);
  }
  terrainMaterial('asphalt',0xece7e4,'asphalt',3.3,.34);
  terrainMaterial('service',0xe7dfd3,'asphalt',2.95,.46);
  terrainMaterial('edge',0xeadfcc,'granite',1.3,.52,.85);
  terrainMaterial('path',0xe1d9c9,'granite',2.20,.77,.74);
  terrainMaterial('concrete',0xc0bab0,'granite',2.1,.59,1.16);
  terrainMaterial('parking',0xd9d6cf,'asphalt',3.25,.38);
  terrainMaterial('cinder',0x729d8a,'granite',2.64,.21);
  terrainMaterial('dirt',0xc7b28a,'gravel',2.35,.91);
  terrainMaterial('bed',0x94a76b,'grass',3.1,.69,-1.);
  terrainMaterial('woodland',0x9eaa83,'grass',4.3,.64,-1.);
  terrainMaterial('grass',0xc7cca9,'grass',3.74,.56,-1.);
  const lake=new T.MeshStandardMaterial({color:0x497c7b,roughness:.29,metalness:.12,envMapIntensity:1.15});
  lake.onBeforeCompile=s=>{
    s.uniforms.pulse=time;
    s.vertexShader='varying vec2 wave;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwave=position.xz;');
    s.fragmentShader='varying vec2 wave;uniform float pulse;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 q=wave+vec2(.06,-.17)*pulse;
      float a=sin(2.1*q.x+3.1*q.y+sin(q.y*7.4))+sin(3.8*q.x-7.7*q.y+sin(6.4*q.x));
      float b=sin(3.7*q.x+8.4*q.y+sin(4.1*q.y))+sin(7.4*q.y-1.4*q.x+sin(7.6*q.x));
      normal=normalize(normal+(viewMatrix*vec4(.029*a,0.,.036*b,0.)).xyz);
      diffuseColor.rgb*=1.+.037*a;
    `)
  };
  shaderStore.set('lake',lake);
  return shaderStore;
}
export function addGround(scene,world,maps,sky,time,shaderStore=groundMaterials(maps,sky,time)){
  const tileGroup=new T.Group();tileGroup.name='Terrain | AEQD · WHU';scene.add(tileGroup);
  const materials=world.tin.header.classes.map(name=>shaderStore.get(name));
  tileGroup.userData.stream=terrainStream(tileGroup,world.tin,materials);
  return tileGroup;
}
