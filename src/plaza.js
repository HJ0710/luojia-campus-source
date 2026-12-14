import * as T from 'three';
import {createGate,posts} from './gate.js';
import {verge} from './landscape.js';

import {makeFurnishings} from './furnishings.js';
import {group,lcg,mesh,box,cyl,std,flatten,stoneGrain,putInstances,copyMany,canvasTexture,TAU,v} from './core.js';

// The plaza layout is shared between collision and render passes. This is
// plain placement data, so a walk through the gate never needs the flower,
// carving or lettering meshes to be resident.
const bedZ=-36.75;
const bollards=Array.from({length:13},(_,i)=>i-6).filter(i=>i!==0).map(i=>i*1.56);
const placements={pier:[],lamp:[],bin:[],bench:[],sign:[]};
export const plazaBlocks=[];
function block(x,z,w,d){plazaBlocks.push([x-w/2,x+w/2,z-d/2,z+d/2])}
for(const x of bollards)block(x,-60.7,.22,.22);
for(const x of posts){block(x,0,.77,.77);block(x,0,.342,3.5)}
block(.38,bedZ,5.62,36.6);
for(const s of [-1,1]){
  for(const z of [32.2,20.8,9.3,-.6,-10.4,-20.2,-30,-41.3,-52.5]){
    const x=s*11.14;placements.pier.push([x,z]);block(x,z,.58,.58)
  }
  for(let z=33.8;z>-61;z-=17.3)placements.lamp.push([s*10.01,z,-s*Math.PI/2]);
  for(const z of [27.25,13,-4.8,-17.2,-26.4,-38.5,-56]){
    const x=s*10.83;placements.bench.push([x,z,-s*Math.PI/2]);block(x,z,.53,1.88)
  }
  for(const z of [6.43,-23.4,-49.7]){placements.bin.push([s*10.92,z,-s*Math.PI/2]);block(s*10.92,z,.46,1)}
  for(const z of [-14.7,-44.5]){placements.sign.push([s*9.8,z,-s*.25]);block(s*9.8,z,.26,.27)}
}

function shadows(scene){
  const mats=[],colors=[];
  const tex=canvasTexture(128,128,ctx=>{
    const g=ctx.createRadialGradient(64,64,1,64,64,64);
    for(const [pos,a] of [[0,.99],[.23,.77],[.48,.36],[.7,.11],[1,0]])g.addColorStop(pos,'rgba(255,255,255,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  return {
    shade(x,z,w,d,strength){
      mats.push(new T.Matrix4().makeScale(w,1,d).setPosition(x,.008,z));colors.push(1-strength)
    },
    finish(){
      const mat=new T.MeshBasicMaterial({color:0xffffff,map:tex,transparent:true,blending:T.MultiplyBlending,depthWrite:false,fog:false});
      mat.premultipliedAlpha=true;
      const g=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
      const m=putInstances(scene,g,mat,mats,false,false,colors.map(t=>new T.Color().setRGB(t,t,t,T.SRGBColorSpace)));
      m.renderOrder=1
    }}
}
function ground(scene,assets,w){
  const r=lcg(391),p=[],uv=[],c=[],indices=[],n=[];
  const base=new T.Color();
  // Alternating grey, beige and occasional darker replacement pavers.
  for(let i=-16;i<16;i++){
    const x=.72*i,accent=i===-6||i===5||i===-11||i===10;
    let z=-61.2;
    while(z<41){
      const long=Math.abs(x+.36)<2.16, d=long?1.44:(r()>.83?1.44:.72);
      const a=p.length/3;
      const warmth=r()>.62;
      base.set(warmth?0xf5ebdf:0xf1efeb).multiplyScalar((accent?.82:1)*(.842+r()*.21)*(r()>.964?.72:1));
      const u0=r()>.5?.002:.502,v0=r()>.5?.002:.502;
      for(let [s,t] of [[0,0],[0,1],[1,1],[1,0]]){
        p.push(x+.0018+s*.7164,0,z+.0018+t*(d-.0036));n.push(0,1,0);c.push(...base.toArray());uv.push(u0+s*.496,v0+t*.496)
      }
      indices.push(a,a+1,a+2,a,a+2,a+3);z+=d
    }
  }
  const paving=new T.BufferGeometry();paving.setIndex(indices);
  for(const [key,arr,k] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]])paving.setAttribute(key,new T.Float32BufferAttribute(arr,k));
  mesh(scene,paving,std(0xffffff,{vertexColors:true,map:assets['granite-color'],normalMap:assets['granite-normal'],normalScale:new T.Vector2(1.58,1.58),roughness:.69}),0,0,0,false);
  mesh(scene,new T.PlaneGeometry(23.04,103.1).rotateX(-Math.PI/2),std(0x666256),0,-.009,-9.97,false);

  const hard=group(scene),kerb=std(0xb8b5a8),metal=std(0x858689,{metalness:.45});
  for(const s of [-1,1])box(hard,kerb,s*11.59,-.025,-10,.14,.119,102);
  for(const x of bollards){
    
    cyl(hard,metal,x,.182,-60.7,.105,.373,16);cyl(hard,kerb,x,.326,-60.7,.11,.051,16);
    w.shade(x,-60.7,.66,.64,.62)
  }
  flatten(hard)
}
function flowerbed(scene,areas,zCenter,compact){
  const r=lcg(981);
  const geo=new T.IcosahedronGeometry(1,0),flower=new T.SphereGeometry(1,5,2,0,TAU,0,Math.PI*.68);
  const greens=[],colors=[],heads=[],hue=[],petals=[],tints=[];
  const transform=(x,y,z,w,h,d,tilt)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,r()*TAU,tilt*.6,'YXZ')).scale(v(w,h,d)).setPosition(x,y,z);
  for(let area of areas)for(let z=area.minZ+.062;z<area.maxZ;z+=.188)for(let x=area.minX+.058;x<area.maxX;x+=.184){
    const xx=x+r()*.086-.043,zz=z+r()*.082-.041,y=.322+.097*r();
    const color=Math.abs(x)>2.58||z>8.61||z<-9.5?0xffe086:sinWave(x,z);
    greens.push(transform(xx,y-.005,zz+zCenter,.14,.13,.13,.5));colors.push(new T.Color(0x5b7b2c).multiplyScalar(.53+r()*.78));
    for(let i=0;i<(compact?2:3);i++){
      const px=xx+r()*.141-.07,pz=zz+zCenter+.14*r()-.07,py=y+.068+r()*.087;
      const radius=.033+r()*.031;
      heads.push(transform(px,py,pz,radius,radius*.72,radius,.4*r()));hue.push(new T.Color(color).multiplyScalar(.68+r()*.4));
      if(!compact&&i===1&&Math.abs(z)>6)for(let k=0;k<5;k++){
        const a=k*TAU/5;
        petals.push(transform(px+.038*Math.cos(a),py+.025,pz+.038*Math.sin(a),.026,.024,.024,r()*.75));tints.push(new T.Color(color).multiplyScalar(1.12))
      }
    }
  }
  function sinWave(x,z){const m=Math.sin(z*.72)*.94;return Math.abs(x-m)<.57?0xf9afa4:Math.abs(x-m)<1.14?0xfff0bf:0xd42a50}
  const leaves=std(0xffffff),bloom=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide});
  putInstances(scene,geo,leaves,greens,false,true,colors);
  putInstances(scene,flower,bloom,heads,false,true,hue);
  putInstances(scene,geo,bloom,petals,false,true,tints);
}
function furnishings(scene,w,grain,low){
  const set=makeFurnishings(grain);
  const flowers=group(scene,.38,0,bedZ);flowers.scale.set(.83,1,1.74);flowers.name='时令花卉';flowerbed(flowers,set.motto.userData.plantingAreas,0,low);
  set.motto.children[1].scale.set(.83,1,1.74);set.motto.children[0].position.z=16.34;set.motto.position.x=.38;
  set.motto.position.z=bedZ;scene.add(flatten(set.motto));
  for(let z=-18.5;z>-55.1;z-=1.4)w.shade(0,z,10.4,4.1,.34);
  for(const [x,z] of placements.pier)w.shade(x,z,1.46,1.46,.68);
  for(const [x,z] of placements.bench)w.shade(x,z,1.6,3.19,.6);
  for(const [x,z] of placements.bin)w.shade(x,z,1.32,1.84,.55);
  for(const [key,points] of Object.entries(placements))copyMany(scene,flatten(set[key]),points);
}

export function makePlaza(assets,grain,low=false){
  const scene=new T.Group(),w=shadows(scene);
  ground(scene,assets,w);createGate(scene,grain);
  for(const x of posts){
    w.shade(x,0,2.25,4.68,.47);
    w.shade(x,0,.99,4.41,.75);w.shade(x,0,1.46,1.58,.63)
  }
  furnishings(scene,w,grain,low);verge(scene);w.finish();scene.name='珞珈门 · 牌楼广场';
  return {scene,blocks:plazaBlocks}
}
