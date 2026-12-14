import * as T from 'three';
import {WATER} from '../xinghu-level.js';
import {constrained} from '../quality.js';
import {loadXinghu} from './xinghu-asset.js';

// Local, soft contact occlusion under the bridge and along the stone quay.
// It stays attached to the shore as the directional shadow atlas recentres.
function shelter(world,box){
  const c=document.createElement('canvas');c.width=c.height=384;
  const ctx=c.getContext('2d'),w=box.max.x-box.min.x,d=box.max.z-box.min.z;
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
  ctx.scale(c.width/w,c.height/d);ctx.translate(-box.min.x,-box.min.z);
  ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle='#000';ctx.fillStyle='#000';
  function stroke(points,r,alpha){
    ctx.beginPath();for(const [x,z] of points)ctx.lineTo(x,z);
    for(let k=5;k>=1;k--){ctx.globalAlpha=alpha*(6-k)/5;ctx.lineWidth=r*(.5+.35*k);ctx.stroke()}
  }
  stroke([...world.tin.shore,world.tin.shore[0]],2.35,.27);
  for(const b of world.bridgeDecks)if(b.stone)stroke(b.pts,b.w,.29);
  for(let i=6;i>0;i--){ctx.globalAlpha=.23;ctx.beginPath();ctx.arc(94.29,593.16,1.95+.39*i,0,Math.PI*2);ctx.fill()}
  const t=new T.CanvasTexture(c);t.flipY=false;t.needsUpdate=true;
  return t;
}
const vertexShader=`
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
uniform mat4 reflected;
varying vec4 vReflection;
varying vec3 point;
void main(){
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
  point=(modelMatrix*vec4(position,1.)).xyz;
  vReflection=reflected*vec4(point,1.);
}`;
const fragmentShader=`
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D mirror,slopes,shelterMap;
uniform vec4 bounds;
uniform vec3 sunDir;
uniform float t,late,reflecting,wind;
uniform vec2 scale;
varying vec4 vReflection;
varying vec3 point;
vec2 ripples(vec2 p){return texture2D(slopes,p).rg-vec2(.501961);}
void main(){
  vec3 view=normalize(cameraPosition-point);
  float distanceEye=length(cameraPosition-point);
  vec2 p=point.xz-vec2(94.29,593.16);
  mat2 r=mat2(.8,-.6,.6,.8),s=mat2(.3846,.9231,-.9231,.3846);
  vec2 coast=(point.xz-bounds.xy)*bounds.zw;
  float openness=mix(1.,texture2D(shelterMap,coast).r,wind);
  float sun=getShadowMask();
  vec2 swell=ripples(r*p*.038+vec2(.0037,.0011)*t);
  vec2 gust=ripples(.016*p-vec2(.007,.001)*t+vec2(.46,.15));
  vec2 slope=(swell*.47+ripples(p*vec2(.103,.161)+t*vec2(-.018,.009)+swell*.012)
       +.68*ripples(s*p*.224+t*vec2(.021,-.013))+.38*ripples(r*p*.426+vec2(.011,.035)*t));
  slope*=wind*(.58+.42*openness)*clamp(.92+1.9*gust.y,.35,1.7);
  vec3 n=normalize(vec3(slope.x*.050,1.,slope.y*.050));
  float facing=clamp(dot(view,n),0.,1.);
  float fresnel=.023+.977*pow(1.-facing,5.);
  vec3 ray=reflect(-view,n);
  float haze=pow(1.-max(0.,ray.y),3.);
  vec3 distant=mix(vec3(.18,.30,.39),vec3(.58,.37,.18),late)*(.64+.32*haze);
  vec2 uv=vReflection.xy/max(.0001,vReflection.w);
  vec2 wav=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy;
  float bend=(.011+.019*smoothstep(.05,.6,view.y))*smoothstep(.45,4.5,distanceEye);
  uv+=vec2(wav.x*.56,wav.y+dot(view.xz,slope)*.84)*bend*scale;
  vec2 edge=min(uv,1.-uv);
  float valid=reflecting*smoothstep(.0,.024,min(edge.x,edge.y));
  vec3 reflected=mix(distant,texture2D(mirror,clamp(uv,.001,.999)).rgb,valid);
  float density=clamp(.51+.54*gust.x+.23*swell.x+.39*(1.-openness),0.,1.);
  vec3 body=mix(vec3(.043,.061,.033),vec3(.015,.031,.022),density);
  body*=mix(vec3(1.),vec3(1.12,.68,.44),late)*(.43+.57*sun)*(.32+.68*openness);
  float reflectionWeight=mix(.175,.86,fresnel)*(.60+.40*openness);
  reflectionWeight*=mix(.62,1.,smoothstep(.0,.22,valid));
  vec3 col=body*(1.-.76*fresnel)+reflected*reflectionWeight*vec3(.68,.87,.67);
  float spec=clamp(dot(ray,sunDir),0.,1.);
  col+=mix(vec3(1.,.92,.71),vec3(1.,.58,.26),late)*sun*(1.85*pow(spec,3400.)+.079*pow(spec,115.));
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function installXinghuWater(mesh,world,sky,time){
  if(!mesh)return;
  const box=mesh.geometry.boundingBox,center=box.getCenter(new T.Vector3());
  const u={...T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog]),t:time,sunDir:sky.sunDir,late:sky.hour,
    bounds:{value:new T.Vector4(box.min.x,box.min.z,1/(box.max.x-box.min.x),1/(box.max.z-box.min.z))},
    slopes:{value:null},shelterMap:{value:null},reflected:{value:new T.Matrix4()},mirror:{value:null},
    wind:{value:0},reflecting:{value:0},scale:{value:new T.Vector2(1,1)}};
  const mat=mesh.material=new T.ShaderMaterial({name:'星湖水面',uniforms:u,vertexShader,fragmentShader,lights:true,fog:true});
  const mirror=new T.PerspectiveCamera(),position=new T.Vector3(),forward=new T.Vector3(),aim=new T.Vector3();
  const clip=new T.Plane(),p=new T.Vector4(),q=new T.Vector4(),size=new T.Vector2(),normal=new T.Vector3(0,1,0);
  const lastView=new T.Matrix4(),lastLens=new T.Matrix4();
  let target=null,hour=-1,last=-Infinity,building=false,closed=false,passes=0,calls=0,triangles=0,notBefore=0;
  function begin(){
    if(building||u.wind.value||performance.now()<notBefore)return;
    building=true;
    loadXinghu().then(({slopes,ripple})=>{
      if(closed)return;
      const tex=new T.DataTexture(slopes,ripple,ripple,T.RGFormat,T.UnsignedByteType);
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
      tex.generateMipmaps=tex.needsUpdate=true;
      u.slopes.value=tex;u.shelterMap.value=shelter(world,box);u.wind.value=1;
    }).catch(e=>{notBefore=performance.now()+30000;console.warn('Using calm water',e)}).finally(()=>{building=false});
  }
  function release(){
    target?.dispose();target=null;u.mirror.value=null;u.reflecting.value=0;
  }
  mat.addEventListener('dispose',()=>{closed=true;release();u.slopes.value?.dispose();u.shelterMap.value?.dispose()});
  world.visualUpdates.push(({position:eye})=>{
    if(closed)return;
    const d=eye.distanceTo(center);
    if(d<166){begin();u.reflecting.value=1-T.MathUtils.smoothstep(d,135,224)}
    if(target&&d>267)release();
  });
  world.lakeStats=()=>({passes,calls,triangles,size:target?[target.width,target.height]:null,wind:u.wind.value});
  const hidden=[];
  function exclude(o){if(o?.visible){hidden.push(o);o.visible=false}}
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    const now=performance.now(),d=camera.position.distanceTo(center);
    if(d>224||camera.position.y<WATER+.025){u.reflecting.value=0;return}
    begin();
    u.reflecting.value=1-T.MathUtils.smoothstep(d,135,224);
    renderer.getDrawingBufferSize(size);
    const rate=Math.min(.87,Math.sqrt((constrained?475000:1140000)/(size.x*size.y)));
    const w=Math.ceil(size.x*rate),h=Math.ceil(size.y*rate);
    const moved=!camera.matrixWorld.equals(lastView)||!camera.projectionMatrix.equals(lastLens);
    if(target&&w===target.width&&h===target.height&&hour===sky.hour.value&&!moved&&now-last<280)return;
    if(!target){
      const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
      target=new T.WebGLRenderTarget(w,h,{type,depthBuffer:true});u.mirror.value=target.texture;
    }else target.setSize(w,h);
    lastView.copy(camera.matrixWorld);lastLens.copy(camera.projectionMatrix);hour=sky.hour.value;last=now;
    position.copy(camera.position);position.y=2*WATER-position.y;
    camera.getWorldDirection(forward);forward.y*=-1;
    mirror.position.copy(position);mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal);
    mirror.lookAt(aim.copy(position).add(forward));mirror.updateMatrixWorld();
    mirror.near=camera.near;mirror.far=Math.min(480,camera.far);mirror.aspect=camera.aspect;mirror.fov=camera.fov;
    mirror.zoom=camera.zoom*.946;mirror.updateProjectionMatrix();
    const m=mirror.projectionMatrix,e=m.elements;
    u.reflected.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(m).multiply(mirror.matrixWorldInverse);
    u.scale.value.set(e[0],e[5]);
    // Oblique near plane through the water line. Mask submerged stonework
    // and terrain without turning on per-fragment clipping for the whole site.
    clip.set(normal,-WATER+.007).applyMatrix4(mirror.matrixWorldInverse);
    p.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant);
    q.set(Math.sign(p.x)/e[0],Math.sign(p.y)/e[5],-1,(1+e[10])/e[14]);
    p.multiplyScalar(2/p.dot(q));e[2]=p.x;e[6]=p.y;e[10]=p.z+1;e[14]=p.w;
    mirror.projectionMatrixInverse.copy(m).invert();
    const previous=renderer.getRenderTarget(),xr=renderer.xr.enabled,shadows=renderer.shadowMap;
    const auto=shadows.autoUpdate,dirty=shadows.needsUpdate;
    try{
      exclude(mesh);exclude(world.trees.far);
      for(const l of world.structures)if(Math.hypot(l.a.x-center.x,l.a.z-center.z)>222){exclude(l.obj);exclude(l.proxy)}
      for(const tile of mesh.parent.parent.children)if(tile.geometry&&tile.geometry.boundingSphere.center.distanceTo(center)>195)exclude(tile);
      for(const root of scene.children){
        if(root.name==='街区与远景')for(const block of root.children[0].children){
          const sphere=block.geometry.boundingSphere;
          if(sphere.center.distanceTo(center)>sphere.radius+175)exclude(block);
        }
        if(root.name==='操场与桥梁'||root.name==='街道')for(const child of root.children)if(!child.name.startsWith('星湖'))exclude(child);
      }
      renderer.xr.enabled=false;shadows.autoUpdate=shadows.needsUpdate=false;
      renderer.setRenderTarget(target);renderer.state.buffers.depth.setMask(true);
      if(!renderer.autoClear)renderer.clear();
      renderer.render(scene,mirror);passes++;calls=renderer.info.render.calls;triangles=renderer.info.render.triangles;
    }finally{
      for(const o of hidden)o.visible=true;hidden.length=0;
      shadows.autoUpdate=auto;shadows.needsUpdate=dirty;renderer.xr.enabled=xr;renderer.setRenderTarget(previous);
    }
  };
}
