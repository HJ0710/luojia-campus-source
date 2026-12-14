import * as T from 'three';
import {WATER} from '../xinghu-level.js';
import {constrained,lite} from '../quality.js';
import {lcg} from '../core.js';
import {loadXinghu} from './xinghu-asset.js';
import {PAVILION} from './xinghu-park.js';

// A single linear texture encodes distance from the surveyed quay (R),
// exposure below decks (G), and clearance from stone piers (B). Distance
// from shore approximates optical depth in the absence of bathymetry.
function shelter(world,box){
  const w=constrained?384:512,h=Math.round(w*(box.max.z-box.min.z)/(box.max.x-box.min.x));
  const dx=(box.max.x-box.min.x)/w,dz=(box.max.z-box.min.z)/h;
  const data=new Uint8Array(4*w*h).fill(255);
  // Visit only the neighbourhood of the segment, including its round ends.
  function stamp(channel,x,z,u,v,radius,falloff){
    const a=u-x,b=v-z,inv=1/(a*a+b*b||1),reach=radius+falloff;
    const x0=Math.max(0,Math.floor((Math.min(x,u)-reach-box.min.x)/dx));
    const z0=Math.max(0,Math.floor((Math.min(z,v)-reach-box.min.z)/dz));
    const x1=Math.min(w,Math.ceil((Math.max(x,u)+reach-box.min.x)/dx));
    const z1=Math.min(h,Math.ceil((Math.max(z,v)+reach-box.min.z)/dz));
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const px=box.min.x+(i+.5)*dx-x,pz=box.min.z+(j+.5)*dz-z;
      const f=Math.max(0,Math.min(1,(px*a+pz*b)*inv));
      const d=Math.sqrt((px-f*a)**2+(pz-f*b)**2)-radius;
      const id=(j*w+i)*4+channel;
      data[id]=Math.min(data[id],Math.round(255*Math.max(0,d)/falloff));
    }
  }
  const {shore}=world.tin,{x,z,yaw}=PAVILION;
  for(const [i,[a,b]] of shore.entries()){
    const [u,v]=shore[(i+1)%shore.length];stamp(0,a,b,u,v,0,6.5);
  }
  stamp(1,x,z,x,z,2.12,2.15);
  for(let i=0;i<6;i++){
    const angle=yaw+(i+.5)*Math.PI/3,u=x+2.52*Math.sin(angle),v=z+2.52*Math.cos(angle);
    stamp(2,u,v,u,v,.23,.8);
  }
  for(const deck of world.bridgeDecks)if(deck.walk){
    for(const r of deck.runs)stamp(1,r.x0,r.z0,r.x0+r.dx,r.z0+r.dz,deck.w*.25,1.9);
    for(const {centre,tangent,door} of deck.walk.corners)if(!door)for(const side of [-.675,.675]){
      const u=x+centre.x+side*tangent.z,v=z+centre.z-side*tangent.x;
      stamp(2,u,v,u,v,.18,.8);
    }
  }
  const texture=new T.DataTexture(data,w,h);
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}

// Windrows beneath overhanging white cherries. The clusters are composed from
// spring views and are clipped to the same shoreline as the water mesh.
function blossomDrift(world,time){
  const rand=lcg(16752),m=new T.Matrix4(),color=new T.Color(),scale=new T.Vector3();
  const g=new T.BufferGeometry();
  // A shallow cup catches light at the two lobes of a floating petal.
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,-.04,0, 0,0,.62, .31,.05,.14, .36,.07,-.18, .18,.12,-.39,
    .02,.06,-.31, -.17,.1,-.41, -.35,.07,-.15, -.29,.05,.15
  ],3));
  g.setIndex([0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7,0,7,8,0,8,1]);g.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({color:0xfffaf6});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=time;
    shader.vertexShader='uniform float lakeTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 centre=instanceMatrix[3].xyz;
      transformed*=1.-smoothstep(12.,24.,distance(centre,cameraPosition));
      float phase=dot(centre.xz-vec2(94.,593.),vec2(1.81,1.13));
      vec2 drift=vec2(.031*sin(lakeTime*.63+phase),.019*cos(lakeTime*.82+.56*phase));
      vec2 axis=instanceMatrix[0].xz;
      transformed.xz+=vec2(dot(axis,drift),dot(instanceMatrix[2].xz,drift))/dot(axis,axis);
    `);
  };
  // Centre, angle along shore, half-length and petal count. Both landings
  // stay open. Most petals gather in a narrow band with a few loose tails.
  const pockets=[
    [83.5,573.95,.1,5,162],[98.6,576.26,.18,4.1,168],[104.3,577.81,.35,1.9,76],
    [113,579.44,.22,4.3,135],[121.7,581.34,.34,2.4,91],[134.8,585.36,.28,3.1,76],
    [134.3,616.03,-.22,3.3,113],[84.2,621.56,.94,2.7,101],[75.5,608.89,1.06,3.7,142],
    [71.6,600.85,1.08,2.3,55],[69.5,595.66,1.07,2.1,46],
    [100.7,580.16,.2,2.6,42],[107.22,581.47,1.68,1.7,35]
  ];
  const capacity=pockets.reduce((n,q)=>n+(lite?Math.ceil(q[4]/2):q[4]),0);
  const petals=new T.InstancedMesh(g,mat,capacity);
  petals.name='星湖 · 水面落樱';petals.receiveShadow=true;
  let n=0;
  for(const [x,z,angle,length,count] of pockets){
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let i=0;i<count;i++){
      const t=(rand()+rand()-1)*length;
      const along=t+.28*Math.sin(t*4.3),across=.22*Math.sin(t*1.9)+(rand()-.5)*(.44+rand()**4*3.6);
      const a=x+along*c-across*s,b=z+along*s+across*c;
      const size=.016+.016*rand(),yaw=rand()*Math.PI*2,tint=rand(),shade=.62+.28*rand();
      if((lite&&i%2)||world.ground(a,b)!==WATER||world.elevation(a,b)>WATER+.1)continue;
      // Allow room for horizontal drift and the full edge of the petal.
      if(world.ground(a+.08,b)!==WATER||world.ground(a-.08,b)!==WATER||
        world.ground(a,b+.08)!==WATER||world.ground(a,b-.08)!==WATER)continue;
      m.makeRotationY(yaw).scale(scale.setScalar(size)).setPosition(a,WATER+.004,b);
      petals.setMatrixAt(n,m);
      petals.setColorAt(n++,color.setRGB(1,.78+.17*tint,.82+.16*tint).multiplyScalar(shade));
    }
  }
  petals.count=n;petals.computeBoundingSphere();
  return petals;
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
uniform vec2 scale,mirrorTexel;
varying vec4 vReflection;
varying vec3 point;
vec2 ripples(vec2 p){return texture2D(slopes,p).rg-vec2(.501961);}
void main(){
  vec3 view=normalize(cameraPosition-point);
  float distanceEye=length(cameraPosition-point);
  vec2 p=point.xz-vec2(94.29,593.16);
  mat2 r=mat2(.8,-.6,.6,.8),s=mat2(.3846,.9231,-.9231,.3846);
  vec2 coast=(point.xz-bounds.xy)*bounds.zw;
  vec3 field=mix(vec3(1.),texture2D(shelterMap,coast).rgb,wind);
  float openWater=smoothstep(.0,.56,field.r)*smoothstep(.0,1.,field.g);
  float clearance=min(6.5*field.r,.8*field.b);
  float contact=1.-smoothstep(.035,.29,clearance);
  float sun=getShadowMask();
  vec2 swell=wind*ripples(r*p*.038+vec2(.0037,.0011)*t);
  vec2 gust=wind*ripples(.016*p-vec2(.007,.001)*t+vec2(.46,.15));
  vec2 slope=(swell*.52+ripples(p*vec2(.103,.161)+t*vec2(-.018,.009)+swell*.012)
       +.55*ripples(s*p*.224+t*vec2(.021,-.013))+.29*ripples(r*p*.426+vec2(.011,.035)*t));
  // Short capillary ripples remain visible in the wind shadow of the quay.
  vec2 capillary=ripples(s*p*vec2(.71,.97)+vec2(-.061,.044)*t+.018*swell);
  slope+=capillary*mix(.34,.13,openWater)*(1.-smoothstep(7.,22.,distanceEye));
  slope*=wind*(.46+.54*openWater)*clamp(.82+1.8*gust.y,.34,1.45);
  vec3 n=normalize(vec3(slope.x*.045,1.,slope.y*.045));
  float facing=clamp(dot(view,n),0.,1.);
  float fresnel=.021+.979*pow(1.-facing,5.);
  vec3 ray=reflect(-view,n);
  float haze=pow(1.-clamp(ray.y,0.,1.),3.);
  vec3 distant=mix(vec3(.21,.254,.29),vec3(.48,.31,.19),late)*(.64+.32*haze);
  vec2 uv=vReflection.xy/max(.0001,vReflection.w);
  vec2 wav=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy;
  // Keep the reflected stonework attached to the base of each pier.
  float bend=(.009+.016*smoothstep(.05,.6,view.y))*smoothstep(.45,4.5,distanceEye)*(1.-.9*contact);
  uv+=vec2(wav.x*.48,wav.y+dot(view.xz,slope)*.84)*bend*scale;
  vec2 edge=min(uv,1.-uv);
  float valid=reflecting*smoothstep(.0,.024,min(edge.x,edge.y));
  // The reflection filter collapses at pier contacts. Its footprint scales
  // with the resolution of the actual reflection target in either orientation.
  vec2 tap=mirrorTexel*vec2(slope.x*1.3,.74+.62*openWater)*(1.-.92*contact);
  vec3 filtered=.56*texture2D(mirror,uv).rgb+.22*(texture2D(mirror,uv+tap).rgb+texture2D(mirror,uv-tap).rgb);
  vec3 reflected=mix(distant,filtered,valid);
  // Suppress saturated canopy and sky colours without staining the white
  // railings, blossom or red eaves. The mirror target is in linear RGB.
  float neutral=dot(reflected,vec3(.25,.65,.10));
  float leaves=max(0.,reflected.g-max(reflected.r,reflected.b));
  float skyBlue=smoothstep(.018,.37,reflected.b-max(reflected.r,reflected.g));
  reflected=mix(reflected,vec3(neutral),.23+.24*skyBlue)+leaves*vec3(.19,-.15,.065);
  float depth=smoothstep(.0,1.,field.r);
  // Olive backscatter in open water, warmer suspended silt close to shore.
  // Shadowed water still receives diffuse skylight below the bridge.
  vec3 body=mix(vec3(.123,.109,.076),vec3(.078,.082,.065),depth);
  body*=mix(vec3(1.),vec3(.96,.68,.49),late)*(.66+.34*sun)*(.54+.46*field.g);
  body*=clamp(1.+.39*gust.x+.17*swell.y,.78,1.22);
  float reflectionWeight=mix(.265,.87,fresnel)*(.78+.22*field.g)*mix(.67,1.,valid);
  vec3 col=body*(1.-.58*fresnel)+reflected*reflectionWeight;
  // Dark contact at the wet stone with intermittent, narrow sky glints.
  float glint=smoothstep(.025,.21,dot(slope,view.xz)+.21*swell.x);
  col*=1.-.29*contact;
  col+=mix(vec3(.032,.035,.039),vec3(.052,.033,.018),late)*contact*glint*(.38+.62*sun);
  float spec=clamp(dot(ray,sunDir),0.,1.);
  col+=mix(vec3(1.,.92,.71),vec3(1.,.58,.26),late)*sun*(1.72*pow(spec,3400.)+.069*pow(spec,115.));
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
    wind:{value:0},reflecting:{value:0},scale:{value:new T.Vector2(1,1)},mirrorTexel:{value:new T.Vector2()}};
  const mat=mesh.material=new T.ShaderMaterial({name:'星湖水面',uniforms:u,vertexShader,fragmentShader,lights:true,fog:true});
  const mirror=new T.PerspectiveCamera(),position=new T.Vector3(),forward=new T.Vector3(),aim=new T.Vector3();
  const clip=new T.Plane(),p=new T.Vector4(),q=new T.Vector4(),size=new T.Vector2(),normal=new T.Vector3(0,1,0);
  const lastView=new T.Matrix4(),lastLens=new T.Matrix4();
  let petals=null,target=null,hour=-1,last=-Infinity,building=false,closed=false,wanted=false,passes=0,calls=0,triangles=0,notBefore=0;
  function begin(){
    wanted=true;
    if(building||u.wind.value||performance.now()<notBefore)return;
    building=true;
    loadXinghu().then(({slopes,ripple})=>{
      if(closed||!wanted)return;
      const tex=new T.DataTexture(slopes,ripple,ripple,T.RGFormat,T.UnsignedByteType);
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
      tex.generateMipmaps=tex.needsUpdate=true;
      u.slopes.value=tex;u.shelterMap.value=shelter(world,box);u.wind.value=1;
    }).catch(e=>{notBefore=performance.now()+30000;console.warn('Using calm water',e)}).finally(()=>{building=false});
  }
  function release(){
    wanted=false;
    u.slopes.value?.dispose();u.shelterMap.value?.dispose();
    u.slopes.value=u.shelterMap.value=null;u.wind.value=0;
    target?.dispose();target=null;u.mirror.value=null;u.reflecting.value=0;
    if(petals){
      petals.removeFromParent();petals.geometry.dispose();petals.material.dispose();petals.dispose();petals=null;
    }
  }
  mat.addEventListener('dispose',()=>{closed=true;release()});
  world.visualUpdates.push(({position:eye})=>{
    if(closed)return;
    const d=eye.distanceTo(center);
    if(d<166){begin();u.reflecting.value=1-T.MathUtils.smoothstep(d,135,224)}
    if(d<69&&!petals){petals=blossomDrift(world,time);mesh.add(petals)}
    if(petals)petals.visible=d<69;
    if(wanted&&d>267)release();
  });
  world.lakeStats=()=>({passes,calls,triangles,size:target?[target.width,target.height]:null,wind:u.wind.value,
    petals:petals?.count??0});
  const hidden=[];
  function exclude(o){if(o?.visible){hidden.push(o);o.visible=false}}
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    const now=performance.now(),d=camera.position.distanceTo(center);
    if(closed||d>224||camera.position.y<WATER+.025){u.reflecting.value=0;return}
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
    u.mirrorTexel.value.set(1/w,1/h);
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
