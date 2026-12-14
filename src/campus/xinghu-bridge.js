// Xinghu's two stone walks use the surveyed bridge axis. The middle way
// crosses the pavilion floor and is used only for routing and height queries.
import * as T from 'three';
import {lcg,mesh,putInstances,std,v} from '../core.js';

import {DECK as XINGHU_DECK,WATER as LAKE_LEVEL} from '../xinghu-level.js';
export {XINGHU_DECK};
export const PAVILION_WAY=1495928520;
export const xinghuWays=[1495928519,PAVILION_WAY,122625902];
// Clicks inside the pavilion should use the continuous centreline link. The
// router's one-metre raster alone cannot resolve the two narrow bends.
export const pavilionPortal=[{x:94.29,z:593.16,yaw:-.304},[-2.2,2.2,-2.8,2.8]];
const WATER=LAKE_LEVEL-XINGHU_DECK, ORIGIN=v(pavilionPortal[0].x,XINGHU_DECK,pavilionPortal[0].z);
const {abs,atan2,max,round}=Math;
const lerp=(a,b,f)=>a.clone().lerp(b,f);
const normal=d=>v(d.z,0,-d.x);
const along=(p,d,r)=>p.clone().addScaledVector(d,r);

// Compute one cross-section per point, shared by the slabs on either side.
// Offset the two railing paths independently: at a bend their lengths differ.
export function stoneWalk(world,{id,pts,w}){
  const p=pts.map(([x,z])=>v(x-ORIGIN.x,0,z-ORIGIN.z));
  const dir=p.slice(1).map((q,i)=>q.clone().sub(p[i]).normalize());
  const corners=[],sections=p.map((centre,i)=>{
    const a=dir[i-1]??dir[0], b=dir[i]??dir.at(-1), tangent=a.clone().add(b).normalize();
    const miter=normal(tangent).multiplyScalar(1/tangent.dot(b));
    const end=i===0||i===p.length-1;
    const door=end&&(i===0?id===122625902:id===1495928519);
    const s={centre,tangent,miter,end,door,at:t=>along(centre,miter,t)};
    if(end||a.dot(b)<.998)corners.push(s);
    return s;
  });
  const rails=[];
  for(const side of [-1,1]){
    const path=corners.map(s=>s.at(side*(w*.5-.048)));
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],d=b.clone().sub(a).normalize();
      // End posts sit just outside the two open faces of the pavilion.
      if(corners[i-1].door)a.addScaledVector(d,.47);
      if(corners[i].door)b.addScaledVector(d,-.47);
      const len=a.distanceTo(b),mid=lerp(a,b,.5).add(ORIGIN),yaw=atan2(d.x,d.z);
      // This is also the collider used by keyboard walking and route smoothing.
      world.place?.({x:mid.x,y:XINGHU_DECK,z:mid.z,yaw},[[-.08,.08,-len/2,len/2]],null,len/2+1);
      rails.push({a,b,len,yaw,last:i===path.length-1,shore:i===1&&!corners[0].door?-1:
        i===path.length-1&&!corners.at(-1).door?1:0});
    }
  }
  return {w,sections,corners,rails};
}

// A shared repeating mineral grain. Broad staining and water lines are in
// vertex colours, leaving just one small image for all bridge components.
function stoneTexture(){
  const n=128,pixels=new Uint8Array(n*n*4),rand=lcg(1734),tau=2*Math.PI/n;
  for(let i=0;i<n*n;i++){
    const x=(i%n)*tau,z=Math.floor(i/n)*tau;
    const mottled=Math.sin(3*x+2*Math.cos(5*z))+.62*Math.cos(7*z+1.8*Math.sin(4*x));
    const c=228+mottled*6+rand()*21-65*rand()**17;
    pixels.set([c,c,c-2,255],4*i);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.anisotropy=2;map.needsUpdate=true;
  return map;
}

// Indexed hard-edged faces. Components are written directly into a common
// buffer instead of constructing a Three.js geometry for every small stone.
function stonework(){
  const position=[],normal=[],uv=[],color=[],index=[];
  const u=v(),n=v(),tint=new T.Color();
  function quad(a,b,c,d,paint,gain=1){
    const start=position.length/3;
    n.subVectors(b,a).cross(u.subVectors(d,a)).normalize();
    const top=abs(n.y)>.7,alongX=abs(n.z)>abs(n.x);
    tint.setHex(paint).multiplyScalar(gain);
    for(const q of [a,b,c,d]){
      position.push(q.x,q.y,q.z);normal.push(n.x,n.y,n.z);
      uv.push((top||alongX?q.x:q.z)*1.19,(top?q.z:q.y)*1.19);
      color.push(round(tint.r*255),round(tint.g*255),round(tint.b*255));
    }
    index.push(start,start+1,start+2,start,start+2,start+3);
  }
  function rim(a,b,paint,gain=1){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      quad(a[i],a[j],b[j],b[i],paint,gain);
    }
  }
  function slab(poly,lo,hi,paint,gain=1){
    const a=poly.map(p=>p.clone().setY(lo)),b=poly.map(p=>p.clone().setY(hi));
    quad(...a,paint,gain*.62);quad(b[0],b[3],b[2],b[1],paint,gain);
    rim(b,a,paint,gain*.86);
  }
  function box(x,z,width,depth,lo,hi,paint){
    const l=x-width/2,r=x+width/2,a=z-depth/2,b=z+depth/2;
    slab([v(l,0,a),v(r,0,a),v(r,0,b),v(l,0,b)],lo,hi,paint);
  }
  function finish(){
    const geo=new T.BufferGeometry();
    for(const [name,data,stride] of [['position',position,3],['normal',normal,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,stride));
    geo.setAttribute('color',new T.Uint8BufferAttribute(color,3,true));
    geo.setIndex(index);geo.computeBoundingSphere();return geo;
  }
  return {box,slab,quad,rim,finish};
}

// The concrete parapets in the photos have paired cut-through lights, a
// recessed bevel in the reveals and an open gap under the cap rail.
function panel(){
  const {rim,box,finish}=stonework();
  for(const z of [-.4,.4]){
    function ring(x,w,lo,hi,chamfer){
      const l=z-w,r=z+w,c=chamfer;
      return [[lo,l+c],[lo,r-c],[lo+c,r],[hi-c,r],[hi,r-c],[hi,l+c],[hi-c,l],[lo+c,l]].map(([y,t])=>v(x,y,t));
    }
    const outer=x=>ring(x,.4,.071,.666,.006), face=x=>ring(x,.326,.216,.495,.047),
      inner=x=>ring(x,.302,.24,.471,.035);
    const left=outer(-.065),right=outer(.065),l=inner(-.043),r=inner(.043);
    rim(left,face(-.065),0xb8b3a1);rim(face(-.065),l,0x999688);
    rim(l,r,0x787669);rim(r,face(.065),0x989384);rim(face(.065),right,0xbab5a5);
    rim(right,left,0x948f81);
  }
  box(0,0,.166,1.6,.012,.075,0x888571);
  box(0,0,.155,1.6,.659,.691,0xc5bda9);
  for(const z of [-.64,0,.64]){
    box(0,z,.119,.088,.686,.818,0x8e897a);
    box(0,z,.135,.149,.784,.821,0xbcb7ab);
  }
  box(0,0,.149,1.6,.818,.907,0xada997);
  box(0,0,.135,1.6,.907,.925,0xccc5b3);
  return finish();
}

function post(){
  const {box,rim,finish}=stonework();
  box(0,0,.201,.201,.005,.14,0x8f8a76);
  box(0,0,.178,.178,.14,.94,0xaaa492);
  box(0,0,.202,.202,.94,.988,0xb8b19e);
  box(0,0,.15,.15,.988,1.024,0x88816e);
  const ring=(r,h)=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([x,z])=>v(x,h,z));
  rim(ring(.093,1.045),ring(.075,1.024),0xafa891);
  rim(ring(.093,1.092),ring(.093,1.045),0xb7b09f);
  rim(ring(.063,1.119),ring(.093,1.092),0xd3cab5);
  box(0,0,.126,.126,1.118,1.12,0xd5cdb9);
  return finish();
}

export function buildStoneBridge(walks){
  const root=new T.Group();root.name='星湖 · 石曲桥';root.position.copy(ORIGIN);
  const mat=std(0xffffff,{map:stoneTexture(),vertexColors:true,roughness:.92});
  const rand=lcg(1739),deck=stonework(),posts=[],panels=[],postTint=[],panelTint=[];
  const tint=()=>new T.Color().setScalar(.82+rand()*.18);
  const matrix=(p,yaw,length=1)=>new T.Matrix4().makeRotationY(yaw).scale(v(1,1,length)).setPosition(p);
  for(const {w,sections,corners,rails} of walks){
    const half=w/2+.087;
    for(let j=1;j<sections.length;j++){
      const a=sections[j-1],b=sections[j];
      function strip(l,r,lo,hi,paint,gain=1,f=0,g=1){
        const p=a.at(l),q=a.at(r),s=b.at(l),t=b.at(r);
        deck.slab([lerp(p,s,f),lerp(q,t,f),lerp(q,t,g),lerp(p,s,g)],lo,hi,paint,gain);
      }
      // Continuous dark bedding under the actual inset joints. A small
      // overlap under the doorway is recessed so the pavilion floor wins.
      strip(-half,half,-.166,-.016,0x888575);
      strip(-half+.043,half-.043,-.225,-.166,0x696653);
      const length=a.centre.distanceTo(b.centre),n=max(1,round(length/.68));
      // The shore crosses the centreline at an angle. Extend the flush sill
      // 45 cm landward so both corners meet the bank, even on an oblique cut.
      if(a.door)strip(-half,half,-.17,-.016,0x888575,1,-.03/length,0);
      if(b.door)strip(-half,half,-.17,-.016,0x888575,1,1,1+.03/length);
      if(a.end&&!a.door)strip(-half,half,-.17,.003,0xaaa698,1,-.45/length,0);
      if(b.end&&!b.door)strip(-half,half,-.17,.003,0xaaa698,1,1,1+.45/length);
      for(let k=0;k<n;k++){
        const door=(a.door&&k===0)||(b.door&&k===n-1);
        const bank=(a.end&&!a.door&&k===0)||(b.end&&!b.door&&k===n-1);
        const top=door ? -.003 : bank ? .003 : 0;
        const f=k/n+.004/length,g=(k+1)/n-.004/length;
        for(const [lo,hi] of [[-half,-.402],[-.396,.396],[.402,half]])
          strip(lo,hi,-.016,top,0xada99e,.84+rand()*.16,f,g);
      }
      for(const sign of [-1,1]){
        const x=sign*(half-.23),z=sign*(half-.128);
        strip(x-.102,x+.102,-.383,-.218,0x706950);
        const start=a.door ? .39/length : 0,end=b.door?1-.39/length:1;
        strip(z-.118,z+.118,-.008,.035,0xb3ac99,1,start,end);
        strip(z-.112,z+.112,.035,.059,0x9a9584,1,start,end);
        // Streaks just below the overhanging edge, including damp joints.
        for(let k=0;k<4;k++){
          const u=rand()*.96,s=u+.008+rand()*.032;
          strip(sign*half-.002,sign*half+.002,-.08-rand()*.082,-.021,0x696448,.7+rand()*.28,u,s);
        }
      }
    }
    for(const c of corners){
      if(c.door)continue;
      const cross=normal(c.tangent);
      const block=(offset,width,depth,bottom,top,paint)=>{
        const p=along(c.centre,cross,offset),q=along(p,c.tangent,-depth/2),r=along(p,c.tangent,depth/2);
        deck.slab([along(q,cross,-width/2),along(q,cross,width/2),along(r,cross,width/2),along(r,cross,-width/2)],bottom,top,paint);
      };
      block(0,w+.1,.54,-.53,-.221,0x87816b);
      block(0,w-.018,.476,-.584,-.528,0x716f5e);
      for(const side of [-1,1]){
        const offset=side*.675;
        block(offset,.395,.443,-.685,-.57,0x9c917d);
        block(offset,.321,.346,WATER+.178,-.683,0xaaa593);
        block(offset,.324,.349,WATER+.065,WATER+.178,0x756f54);
        block(offset,.332,.355,WATER-.31,WATER+.065,0x474735);
      }
    }
    for(const {a,b,len,yaw,last,shore} of rails){
      const n=max(1,round(len/1.91));
      for(let i=0;i<n;i++){
        posts.push(matrix(lerp(a,b,i/n),yaw));postTint.push(tint());
        panels.push(matrix(lerp(a,b,(i+.5)/n),yaw,(len/n-.136)/1.6));panelTint.push(tint());
      }
      if(last){posts.push(matrix(b,yaw));postTint.push(tint())}
      if(shore){
        // Curled cheek stone at the step from the shore onto the bridge.
        const m=matrix(shore<0?a:b,yaw),pt=(x,y,z)=>v(x,y,z*shore).applyMatrix4(m);
        const profile=[[.04,.82],[.16,.81],[.25,.74],[.3,.59],[.36,.49],[.46,.43],[.56,.41],[.64,.34],[.69,.24]];
        for(let k=1;k<profile.length;k++){
          const [z,h]=profile[k-1],[zz,hh]=profile[k],x=.087*shore;
          const A=pt(-x,h,z),B=pt(x,h,z),C=pt(x,hh,zz),D=pt(-x,hh,zz);
          deck.quad(A,D,C,B,0xc1baa8);
          if(k===1)deck.quad(A,B,pt(x,0,z),pt(-x,0,z),0xa59f8d);
          deck.quad(pt(-x,0,z),pt(-x,0,zz),D,A,0xa59f8d);
          deck.quad(B,C,pt(x,0,zz),pt(x,0,z),0xa59f8d);
          if(k===profile.length-1)deck.quad(D,pt(-x,0,zz),pt(x,0,zz),C,0xa59f8d);
        }
      }
    }
  }
  mesh(root,deck.finish(),mat).name='折桥 · 桥面梁墩';
  putInstances(root,panel(),mat,panels,true,true,panelTint).name='折桥 · 双孔栏板';
  putInstances(root,post(),mat,posts,true,true,postTint).name='折桥 · 石柱';
  return root;
}
