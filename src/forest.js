import * as T from 'three';
import {TAU,v,lcg,canvasTexture} from './core.js';
const {cos,sin,pow}=Math;
import {lite as compact,constrained} from './quality.js';
// Four different leafy sprays in one atlas. The midrib and two differently lit
// halves keep individual leaves visible at close range.
function leafAtlas(){
  const r=lcg(882);
  return canvasTexture(1024,1024,(ctx)=>{
    const leaf=(x,y,a,L,w,value)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      const shade=(k)=>'rgb('+Math.min(255,(value*k)|0)+','+Math.min(255,(value*k)|0)+','+Math.min(255,(value*k*.92)|0)+')';
      const bend=.14*L*(r()-.52);
      for(const d of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(.15*L,w*d*1.03,L*.61,w*d*1.17+bend,L,bend);
        ctx.quadraticCurveTo(L*.54,bend-.02*L,0,0);
        ctx.fillStyle=shade(d<0?1:.79+r()*.28);ctx.fill()
      }
      ctx.beginPath();ctx.moveTo(1,0);ctx.quadraticCurveTo(L*.44,bend-.02*L,L*.83,bend);ctx.strokeStyle=shade(1.13);ctx.lineWidth=.8;ctx.stroke();ctx.restore();
    };
    function twig(x,y,a,l,k,tint){
      const ex=x+cos(a)*l,ey=y+sin(a)*l;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.strokeStyle=k>1?'#64624b':'#a59f76';ctx.lineWidth=1.1+k*.73;ctx.stroke();
      if(k>0){
        const next=k==2?5:4;
        for(let i=0;i<next;i++){
          const t=.12+.86*i/(next-1);
          twig(x+(ex-x)*t,y+(ey-y)*t,a+(i===next-1?.13:(i%2?1:-1)*(.59+.69*r())),l*(.44+.23*r()),k-1,tint*(.84+.26*r()))
        }
      }else{
        for(let j=0;j<7;j++){
          const t=.09+.91*j/6,angle=a+(j===6?0:(j%2?1:-1)*(.47+.79*r()));
          leaf(x+(ex-x)*t,y+(ey-y)*t,angle,24+22*r(),5+r()*8,(155+98*r())*tint)
        }
      }
    }
    for(let j=0;j<4;j++){
      ctx.save();ctx.translate(j%2*512,Math.floor(j/2)*512);
      ctx.beginPath();ctx.ellipse(256,256,245,249,0,0,TAU);ctx.clip();
      for(let i=0;i<3;i++)twig(257,351,-Math.PI/2+(i-1)*1.13+r()*.21,145+r()*23,2,.94+i*.065);
      const fade=ctx.createRadialGradient(256,256,209,256,256,253);
      fade.addColorStop(0,'white');fade.addColorStop(1,'rgba(255,255,255,0)');
      ctx.globalCompositeOperation='destination-in';ctx.fillStyle=fade;ctx.fillRect(0,0,512,512);
      ctx.restore();
    }
  })
}
function geometry(){
  const p=[],uv=[],c=[],n=[],ix=[];
  return {p,uv,c,n,ix,finish(packAtlas=false){
    const g=new T.BufferGeometry();
    for(const [key,data,sz] of [['position',p,3],['uv',uv,2],['color',c,3],['normal',n,3]])if(data.length){
      // Atlas UVs are confined to [0,1]. Packing them frees four bytes per
      // vertex, enough to store the three-byte spray plane at no extra cost.
      const attr=key==='uv'&&packAtlas
        ?new T.BufferAttribute(Uint16Array.from(data,u=>Math.round(u*65535)),sz,true)
        :new T.Float32BufferAttribute(data,sz);
      g.setAttribute(key,attr);
    }
    g.setIndex(ix); if(!n.length)g.computeVertexNormals();g.computeBoundingSphere();return g
  }}
}
function limb(g,points,radii,sides,seam=true){
  const first=g.p.length/3,stride=sides+Number(seam);
  let axis=v(0,0,1),length=0;
  for(let j=0;j<points.length;j++){
    const center=points[j],tangent=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
    const x=tangent.clone().cross(axis).normalize();axis=x.clone().cross(tangent).normalize();
    if(j>0)length+=center.distanceTo(points[j-1]);
    for(let i=0;i<stride;i++){
      const a=TAU*i/sides,rad=radii[j]*(1+.055*sin(3*a+j*.27)+.032*sin(7*a));
      const off=x.clone().multiplyScalar(cos(a)).addScaledVector(axis,sin(a));
      const pos=center.clone().addScaledVector(off,rad);
      g.p.push(...pos.toArray());g.n.push(...off.toArray());g.uv.push(i/sides*(radii[0]>.14?1:.4),length*.55);
      const q=.155+.274*Math.min(1,pos.y/1.6);g.c.push(q,q*1.11,q*1.09);
      if(i<sides&&j<points.length-1){
        const ring=first+j*stride,k=ring+i,next=ring+(i+1)%stride;
        g.ix.push(k,k+stride,next,next,k+stride,next+stride);
      }
    }
  }
}
// A leaf cluster has an orientation independent from the canopy normals, so its
// shading remains continuous when the viewer walks around and under a tree.
function spray(g,r,center,outward,scale,color,vertical=0){
  const idx=g.p.length/3,a=r()*TAU,t=(r()-.5)*(vertical?1.4:2.87);
  const X=v(cos(a),0,sin(a)).multiplyScalar(scale*.5),Y=v(-sin(a)*sin(t),cos(t),cos(a)*sin(t)).multiplyScalar(scale*.48);
  const u=r()<.5?0:.5,v0=r()<.5?0:.5;
  for(const [s,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const delta=X.clone().multiplyScalar(s).addScaledVector(Y,b);
    g.p.push(...delta.clone().add(center).addScaledVector(v(sin(a)*cos(t),sin(t),-cos(a)*cos(t)),s*b*scale*.076).toArray());
    g.uv.push(u+.25+s*.246,v0+.25+b*.246);
    const normal=outward.clone().addScaledVector(delta,.49/scale).normalize();
    g.n.push(...normal.toArray());
    const q=b<0?.73:1.16;g.c.push(color.r*q,color.g*q,color.b*q)
  }
  g.ix.push(idx,idx+1,idx+2, idx,idx+2,idx+3)
}
// Three sides taper to a single attachment point inside a painted flower.
// The stem shares its bark draw and budget with the parent branch.
function blossomStem(g,root,tip,width){
  const start=g.p.length/3,axis=tip.clone().sub(root),length=axis.length();
  axis.normalize();
  const x=axis.clone().cross(Math.abs(axis.z)<.9?v(0,0,1):v(0,1,0)).normalize();
  const y=x.clone().cross(axis);
  for(let i=0;i<3;i++){
    const angle=i*TAU/3,normal=x.clone().multiplyScalar(cos(angle)).addScaledVector(y,sin(angle));
    const pos=root.clone().addScaledVector(normal,width);
    g.p.push(pos.x,pos.y,pos.z);g.n.push(normal.x,normal.y,normal.z);
    g.uv.push(i*.16,0);g.c.push(.429,.476,.468);
    g.ix.push(start+i,start+3,start+(i+1)%3);
  }
  g.p.push(tip.x,tip.y,tip.z);g.n.push(axis.x,axis.y,axis.z);
  g.uv.push(.16,length*.55);g.c.push(.52,.51,.45);
}

// All four atlas cells have solid petals at 70% of the tile height.
const blossomAnchor=.2;
// Each near spray folds along the stem of its 2x2 Blender atlas tile. The
// two lobes twist by different amounts. Keep the silhouette and attachment
// points independent of how many triangles represent them at each distance.
function floweringSpray(g,r,center,offset,normal,size,color,far){
  const start=g.p.length/3,angle=r()*TAU,tilt=(r()-.5)*2.85;
  const y=v(-sin(angle)*sin(tilt),cos(tilt),cos(angle)*sin(tilt)).addScaledVector(offset,1.45).normalize();
  const x=v(cos(angle),0,sin(angle)),z=x.clone().cross(y).normalize();x.crossVectors(y,z).normalize();
  const u=r()<.5?.25:.75,t=r()<.5?.25:.75;
  const bend=.085+.095*r(),twist=(r()-.5)*.19,lean=(r()-.5)*.15;
  const base=center.clone().addScaledVector(y,-.96*blossomAnchor*size).addScaledVector(z,.35*bend*size);
  // Both lobes share a plane for proximity fading. A separate normal for
  // each triangle would expose a straight seam along the fold.
  const plane=z.clone().addScaledVector(x,-2*lean).normalize().multiplyScalar(127).round();
  const sections=far?1:2;
  for(let i=0;i<=sections;i++)for(const j of [-1,1]){
    const s=2*i/sections-1;
    const depth=bend*(.35-s*s)+s*(twist*j+lean);
    const delta=x.clone().multiplyScalar(.5*s).addScaledVector(y,.48*j).addScaledVector(z,depth);
    const pos=delta.clone().multiplyScalar(size).add(center);
    const n=normal.clone().addScaledVector(delta,.58).addScaledVector(x,.22*s).normalize();
    g.p.push(pos.x,pos.y,pos.z);g.n.push(n.x,n.y,n.z);g.uv.push(u+.246*s,t+.246*j);
    g.planes.push(plane.x,plane.y,plane.z);
    const light=(j<0?.77:1.13)*(1.+.07*s*lean);
    g.c.push(color.r*light,color.g*light,color.b*light);
  }
  for(let i=start;i<start+2*sections;i+=2)g.ix.push(i,i+2,i+3,i,i+3,i+1);
  return {x,y,z,base};
}

// Branch knots are shared across both LODs. Only the near mesh resolves
// the twists in the wood and the short stems concealed by the distant crown.
function cherryTree(seed,far){
  const b=geometry(),f=geometry(),r=lcg(seed),detail=lcg(seed+271),cards=lcg(seed+141);
  f.planes=[];
  const phase=TAU*r(),twist=r()-.5,width=.218+.058*r(),sprigs=[];
  const jitter=(rand,span)=>v(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(span);
  const top=v(.46-r()*.92,2.32+r()*.64,.4-r()*.8);
  const base=[v(0,-.13,0),v(0,.14,0),v(.06,.64,.025),top.clone().multiplyScalar(.59),top.clone().multiplyScalar(.86),top];
  base[3].add(v(.085*sin(phase),0,.095*cos(phase)));
  limb(b,base,[width*1.51,width*1.28,width,width*.91,width*.67,width*.28],far?6:11);
  if(!far)for(let i=0;i<6;i++){
    const a=TAU*(i+detail()*.52)/6,u=v(cos(a),0,sin(a));
    limb(b,[v(.025,.37,0),u.clone().multiplyScalar(.25).setY(.075),u.clone().multiplyScalar(.39+detail()*.39).setY(-.039)],[.109,.08,.011],5);
  }
  for(let k=0;k<9;k++){
    const a=phase+k*2.39996+.23*(r()-.5),reach=k===8?.61:2.72+.66*r()-k*.103;
    const end=v(cos(a)*reach,4.36+k*.405+r()*.67,sin(a)*reach);
    const knot=k%3+3,first=base[knot].clone().lerp(end,.33).add(jitter(r,.69));
    const start=base[knot].clone().lerp(base[knot-1],knot===5?(k===8?.09:k===5?.31:.53):.07*(k%4));
    const elbow=first.clone().lerp(end,.68).add(jitter(r,.47));
    const crook=first.clone().lerp(elbow,.51).add(v(cos(a)*.14,-.16,sin(a)*.14));
    const radius=width*(.55-k*.026),side=v(-sin(a),0,cos(a));
    let lowFork,highFork;
    if(far)limb(b,[start,first,crook,elbow,end],[radius,radius*.62,radius*.35,radius*.21,.005],4);
    else{
      const sweep=(detail()-.5)*.28,bow=.045+.115*detail();
      const heel=start.clone().lerp(first,.29).addScaledVector(side,sweep*.62).addScaledVector(v(cos(a),0,sin(a)),bow*.6);
      const fork=start.clone().lerp(first,.69).addScaledVector(side,sweep).addScaledVector(v(cos(a),0,sin(a)),bow);
      highFork=first.clone().lerp(crook,.56).addScaledVector(side,-sweep*.55);
      lowFork=first.clone().lerp(fork.clone().lerp(highFork,.5),.36);
      limb(b,[start,heel,fork,lowFork,highFork,crook,elbow,end],
        [radius*1.14,radius,radius*.79,radius*.62,radius*.47,radius*.35,radius*.21,.005],compact?6:7);
    }
    for(let j=0;j<7;j++){
      const h=a+j*2.39996+twist,extension=.87+r()*.92;
      const t=j<2?r():(j-2+r())*.2;
      const mid=j<2?crook.clone().lerp(elbow,t):elbow.clone().lerp(end,t);
      const tip=mid.clone().add(v(cos(h)*extension,.15+r()*1.46-(j===0?.46:0),sin(h)*extension));
      const joint=mid.clone().lerp(tip,.53).add(jitter(r,.48));
      if(!far){
        // Split the first two laterals below the dense flowers. Their outer
        // joints and all blossom positions remain identical at both LODs.
        const anchor=j===1?lowFork:j===0?highFork:mid;
        const sub=anchor.clone().lerp(joint,.48).add(jitter(detail,.22));
        if(j<2)sub.addScaledVector(side,(j===1?-.14:.13)*sin(a+h));
        const girth=j===1?radius*.36:j===0?radius*.27:.8*T.MathUtils.lerp(radius*.21,.005,t);
        // A triangular cross-section with a shared seam pays for five more
        // tapered stems in balanced mode. Lite uses the same three sides.
        limb(b,[anchor,sub,joint,tip],[girth,girth*.71,girth*.38+.001,.0023],3,false);
      }
      const warmth=.9+r()*.11;
      const count=far?3:compact?6:8;
      for(let n=0;n<count;n++){
        const u=(n+cards())/count,angle=n*2.4+h,len=(.21+.65*cards())*(.68+.46*u);
        const root=joint.clone().lerp(tip,u);
        const offset=v(cos(angle)*len,(cards()-.44)*1.1,sin(angle)*len);
        // Keep one upper cluster close to the branch axis so it stays joined
        // to the crown when a narrow twig falls below one screen pixel.
        const bridge=!far&&n===3?T.MathUtils.smoothstep(root.y,6.4,7.8):0;
        const pos=root.clone().addScaledVector(offset,1-.88*bridge);
        const radial=pos.clone().sub(v(0,6.25,0));
        const normal=radial.clone().multiplyScalar(.28).addScaledVector(offset,.78).add(v(0,.41,0)).normalize();
        const ao=T.MathUtils.clamp((.62+radial.length()*.052+Math.max(0,pos.y-4)*.059)*(.86+cards()*.22),.50,1.04);
        const col=new T.Color(1.06,warmth*1.075,1.01+.04*cards()).multiplyScalar(ao);
        const size=(far?1.78:compact?1.27:1.12)*(.78+.47*cards());
        const {x,y,z,base}=floweringSpray(f,cards,pos,offset,normal,size,col,far);
        if(!far){
          blossomStem(b,root,base,.0067-.004*u);
          if(n===0||n===3||n===count-1){
            sprigs.push(new T.Matrix4().makeBasis(x,y,z).scale(v(size,size,size)).setPosition(base));
          }
        }
      }
    }
  }
  const leaves=f.finish(true);
  leaves.setAttribute('sprayPlane',new T.Int8BufferAttribute(f.planes,3,true));
  return {wood:b.finish(),leaves,sprigs};
}
function tree(seed,far,kind=0){
  if(kind===2)return cherryTree(seed,far);
  const r=lcg(seed),b=geometry(),f=geometry();
  const randomVector=()=>v(2*r()-1,2*r()-1,2*r()-1);
  const top=v(.52-r()*1.04,2.31+r()*1.7,.63-r()*1.12);
  const width=.205+r()*.105;
  limb(b,[v(0,-.12,0),v(0,.17,0),v(.015,.59,.02),top.clone().multiplyScalar(.53),top.clone().multiplyScalar(.81),top],
    [width*1.64,width*1.33,width,width*.88,width*.77,width*.58],far?6:11);
  if(!far)for(let j=0;j<7;j++){
    const a=TAU*(j+r()*.55)/7,u=v(cos(a),0,sin(a));
    limb(b,[v(0,.44,0),u.clone().multiplyScalar(.31).setY(.12),u.clone().multiplyScalar(.54+r()*.53).setY(-.045)],[.153,.112,.015],6)
  }
  const main=far?6:8,phase=r()*TAU;
  const treeMid=v(0,6.57,0);
  for(let k=0;k<main;k++){
    const a=phase+k*2.39996,reach=k===main-1?.4:1.97+r()*1.14;
    const level=k/(main-1);
    const end=v(cos(a)*reach,4.37+level*3.26+r()*.74,sin(a)*reach);
    const start=top.clone().multiplyScalar(.56+.44*r());
    const v1=start.clone().lerp(end,.43).addScaledVector(randomVector(),.48);
    const v2=start.clone().lerp(end,.78).addScaledVector(randomVector(),.27);
    if(far)limb(b,[start,v1,v2,end],[width*.46,.079,.041,.013],4);
    else{
      const fork=start.clone().lerp(v1,.48).add(v(.095*sin(k*4),.135,.112*cos(k*2)));
      const upper=v1.clone().lerp(v2,.51).add(v(.108*sin(5*a),-.065,.096*cos(3*a)));
      limb(b,[start,fork,v1,upper,v2,end],[width*.47,.099,.077,.062,.04,.012],7);
      {
        const crossing=fork.clone().lerp(upper,.68).add(v(sin(4*a)*.62,.45,cos(4*a)*.71));
        limb(b,[fork,crossing,crossing.clone().lerp(end,.59).add(v(.22,.34,.29))],[.044,.027,.009],5);
      }
    }
    const clusters=far?4:8;
    for(let j=0;j<clusters;j++){
      const h=a+j*2.4,extension=.65+r()*1.19;
      const mid=v2.clone().lerp(end,.23+r()*.83);
      const tip=mid.clone().add(v(cos(h)*extension,r()*1.81-.27,sin(h)*extension));
      if(!far){
        const joint=mid.clone().lerp(tip,.52).addScaledVector(randomVector(),.25);
        limb(b,[mid,joint,tip],[.042,.025,.006],5);
        if(j%2===0)limb(b,[joint,joint.clone().lerp(tip,.28).add(randomVector().multiplyScalar(.6)),tip.clone().add(randomVector().multiplyScalar(.85))],[.018,.013,.005],4)
      }
      const color=new T.Color();
      if(kind===1)color.setHSL(.185+r()*.079,.366+r()*.31,.34+r()*.11);
      else color.setHSL(.218+r()*.094,.342+r()*.31,.29+r()*.114);
      const num=far?(compact?6:9):(compact?10:17);
      for(let n=0;n<num;n++){
        const d=randomVector().normalize().multiplyScalar(pow(r(),.47)*(far?1.37:1.08));
        const pos=tip.clone().add(d);
        const radial=pos.clone().sub(treeMid);
        const normal=radial.clone().multiplyScalar(.32).addScaledVector(d,.78).add(v(0,.32,0)).normalize();
        const ao=T.MathUtils.clamp((radial.length()*.16+(pos.y-4)*.085+.11)*(.71+r()*.51),.18,1.15);
        const col=color.clone().multiplyScalar(ao);
        col.r*=.84+Math.max(0,normal.y)*.39;
        spray(f,r,pos,normal,(far?2.3:1.31)*(compact?1.18:1)*(.65+.61*r()),col)
      }
    }
  }
  return {wood:b.finish(),leaves:f.finish()};
}
function foliageMaterial(tex,time,bloom=false){
  const m=new T.MeshLambertMaterial({map:tex,vertexColors:true,alphaTest:bloom ? .315 : .35,side:T.DoubleSide});
  m.shadowSide=T.DoubleSide;
  m.customProgramCacheKey=()=>bloom?'cherry-sprays':'broadleaf';
  m.onBeforeCompile=s=>{
    s.uniforms.leafClock=time;
    if(bloom){
      s.vertexShader='attribute vec3 sprayPlane;\nvarying float blossomPlane;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        blossomPlane=0.;
        if(-mvPosition.z<26.){
          vec3 sprayAxis=sprayPlane;
          #ifdef USE_INSTANCING
            mat3 axes=mat3(instanceMatrix);
            sprayAxis=axes*(sprayAxis/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
          #endif
          blossomPlane=dot(normalize(normalMatrix*sprayAxis),mvPosition.xyz);
        }
      `);
      s.fragmentShader='varying float blossomPlane;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float blossomHaze=smoothstep(24.,68.,vViewPosition.z);
        // Preserve chroma in the increasingly transparent mip levels.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.782,.824),.25*blossomHaze);
        float sprayD2=dot(vViewPosition,vViewPosition);
        if(sprayD2<529.){
          float facing2=blossomPlane*blossomPlane/max(sprayD2,.001);
          // Keep the original walk-through fade. On the skyline only the
          // thinnest ribbons need attenuation, fading back out by 23 m.
          if(sprayD2<16.){
            float facing=smoothstep(.042,.23,facing2);
            diffuseColor.a*=smoothstep(.58,3.28,sprayD2)*mix(facing,1.,smoothstep(3.,16.,sprayD2));
          }
          float edge=smoothstep(.0025,.026,facing2);
          float range=smoothstep(16.,25.,sprayD2)*(1.-smoothstep(289.,529.,sprayD2));
          diffuseColor.a*=mix(1.,edge,range);
        }
      `);
    }
    s.vertexShader='uniform float leafClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=dot(position.xz,vec2(0.57,0.73));
      float gust=sin(leafClock*1.16+phase)+.38*sin(leafClock*2.03+position.z*1.8);
      // Hold the centre fold on its stem while the outer petals flex.
      float sway=position.y${bloom?'*abs(fract(uv.x*2.)-.5)*2.':''};
      transformed.x+=.0056*sway*gust;
      transformed.z+=.0029*sway*sin(phase*.7+leafClock);
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*.07;
      #include <opaque_fragment>
    `)
  };
  return m
}

const types=[0,0,0,0,1,1,2,2];
export function nursery(assets,time){
  const leaf=foliageMaterial(leafAtlas(),time);
  const bloom=foliageMaterial(assets.cherry,time,true);
  const bark=new T.MeshStandardMaterial({map:assets['bark-color'],normalMap:assets['bark-normal'],normalScale:new T.Vector2(.62,.62),vertexColors:true,roughness:1});
  return (i,far=false)=>{
    const geo=tree(8451+i*734,far,types[i]);
    return [{geometry:geo.wood,material:bark},{geometry:geo.leaves,material:types[i]===2?bloom:leaf,sprigs:geo.sprigs}]
  }
}

// Shape generation depends only on fixed seeds and texture identities. Prepare
// it while waiting for terrain, retaining exactly one set per variant.
export async function prepareTrees(assets,time){
  const pause=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  await pause();
  const make=nursery(assets,time),models=[];
  let start=performance.now();
  for(let i=0;i<16;i++){
    if(performance.now()-start>10){await pause();start=performance.now()}
    models.push(make(i%8,i>=8));
  }
  return (i,far)=>models[i+(far?8:0)];
}

// One instanced wood-and-flower mesh for the few sprays within reach. The
// local origin is the same branch joint that supports the projected flowers.
const sprigTip=v(-.044,.246,.113);
function cherrySprig(){
  const g=geometry(),r=lcg(15371);
  function point(p,color){g.p.push(p.x,p.y,p.z);g.c.push(...color);return g.p.length/3-1}
  function stem(a,b,width){
    const axis=b.clone().sub(a).normalize(),x=axis.clone().cross(v(0,0,1)).normalize(),y=axis.clone().cross(x);
    const start=g.p.length/3;
    for(let i=0;i<3;i++){
      const angle=i*TAU/3,d=x.clone().multiplyScalar(cos(angle)).addScaledVector(y,sin(angle));
      point(a.clone().addScaledVector(d,width),[.115,.05,.026]);
      point(b.clone().addScaledVector(d,width*.61),[.29,.105,.059]);
      const k=start+2*i,q=start+2*((i+1)%3);
      g.ix.push(k,q,q+1,k,q+1,k+1);
    }
  }
  function flower(center,normal,radius){
    const x=normal.clone().cross(v(0,1,0)).normalize(),y=normal.clone().cross(x),phase=r()*TAU;
    const heart=point(center,[.68,.138,.21]),pink=.72+r()*.17;
    for(let i=0;i<5;i++){
      const a=phase+i*TAU/5+.13*r(),reach=radius*(.84+r()*.27);
      const d=x.clone().multiplyScalar(cos(a)).addScaledVector(y,sin(a));
      const side=normal.clone().cross(d),cup=.23+.26*r(),tip=[1,pink,.46+.48*pink];
      const at=(l,w,h)=>center.clone().addScaledVector(d,l*reach).addScaledVector(side,w*reach).addScaledVector(normal,h*reach);
      const base=point(at(.43,0,.03),[.95,.48,.59]);
      point(at(.62,-.43,cup*.66),tip);point(at(1,-.22,cup),tip);point(at(.88,0,cup*.83),tip);
      point(at(1,.23,cup+.04),tip);point(at(.61,.44,cup*.71),tip);
      g.ix.push(heart,base+1,base,heart,base,base+5);
      for(let k=1;k<5;k++)g.ix.push(base,base+k,base+k+1);
      const pollen=point(at(.0,0,.165),[.88,.36,.09]);
      point(at(.23,-.105,.19),[1,.69,.15]);point(at(.23,.105,.19),[1,.75,.23]);
      g.ix.push(pollen,pollen+1,pollen+2);
    }
  }
  const knee=v(.012,.124,.045),tip=sprigTip;
  stem(v(),knee,.004);stem(knee,tip,.003);
  for(let i=0;i<4;i++){
    const a=i*2.4,dir=v(cos(a),.6+r()*.7,sin(a)*.87+.31).normalize();
    const fork=knee.clone().lerp(tip,.1+.3*i),center=fork.clone().addScaledVector(dir,.046+.029*r());
    stem(fork,center,.0019);flower(center,dir,.029+.012*r());
  }
  return g.finish();
}
function closeBlossoms(root,layers,small){
  const limit=small?20:constrained?36:64,reach=small?3.2:5;
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x341a20});
  const mesh=new T.InstancedMesh(cherrySprig(),mat,limit);
  mesh.name='Cherry blossom detail';mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);
  const cherries=layers.filter(l=>l.sprigs?.length),prev=v(-9999,-9999,-9999),probe=v(),tree=new T.Matrix4(),matrix=new T.Matrix4();
  const hits=[],rotation=new T.Quaternion(),inverse=new T.Quaternion();
  let fov,aspect;
  return (camera,force=false)=>{
    const {position:eye,quaternion}=camera;
    if(!force&&eye.distanceToSquared(prev)<.0625&&Math.abs(rotation.dot(quaternion))>.9996&&
      fov===camera.fov&&aspect===camera.aspect)return;
    prev.copy(eye);rotation.copy(quaternion);inverse.copy(rotation).invert();hits.length=0;
    fov=camera.fov;aspect=camera.aspect;
    const halfY=Math.tan(fov*Math.PI/360),halfX=halfY*aspect;
    for(const {parts,count,sprigs} of cherries)for(let j=0;j<count;j++){
      parts[0].getMatrixAt(j,tree);
      const bounds=parts[1].geometry.boundingSphere;
      probe.copy(bounds.center).applyMatrix4(tree);
      if(eye.distanceToSquared(probe)>(reach+tree.getMaxScaleOnAxis()*bounds.radius)**2)continue;
      for(const sprig of sprigs){
        probe.setFromMatrixPosition(sprig).applyMatrix4(tree);
        const d=eye.distanceToSquared(probe);
        if(d>=reach*reach)continue;
        // Rank flower heads in camera space. A small margin keeps petals at
        // the frame edge and lets the camera turn without a hard cut.
        probe.copy(sprigTip).applyMatrix4(sprig).applyMatrix4(tree).sub(eye).applyQuaternion(inverse);
        const edge=Math.max(0,Math.abs(probe.x)+probe.z*halfX,Math.abs(probe.y)+probe.z*halfY);
        if(probe.z>.14||edge>.38)continue;
        hits.push({d:d+edge*edge*120,sprig,parts,j});
      }
    }
    hits.sort((a,b)=>a.d-b.d);
    mesh.count=Math.min(hits.length,limit);mesh.visible=mesh.count>0;
    for(let i=0;i<mesh.count;i++){
      const {parts,j,sprig}=hits[i];parts[0].getMatrixAt(j,tree);
      mesh.setMatrixAt(i,matrix.multiplyMatrices(tree,sprig));
    }
    if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
  };
}

// Crossfade from crowns projected in three elevations to individual branches
// and alpha-tested leaves. One immutable regional instance buffer, plus two
// small rolling buffers, keep the tree cost local even on the wooded hill.
export function plantCampus(scene,assets,world,time,sky,small,model=nursery(assets,time)){
  const rows=world.canopy;
  const rnd=lcg(729),center=v(0,0,0),geo=new T.PlaneGeometry(1,1);
  const element=new T.InstancedBufferAttribute(new Float32Array(rows.length*2),2);
  geo.setAttribute('treeForm',element);
  const m=new T.MeshBasicMaterial({map:assets.trees,alphaTest:.37,side:T.DoubleSide});
  const cut={value:small?72:119};
  m.onBeforeCompile=s=>{
    s.uniforms.dusk=sky.hour;
    s.vertexShader='attribute vec2 treeForm;\n'+s.vertexShader.replace('#include <project_vertex>',`
      vec4 anchor=instanceMatrix[3];
      float tall=instanceMatrix[1].y;
      anchor.y+=tall*5.65;
      vec4 centerEye=viewMatrix*anchor;
      float inclination=(cameraPosition.y-anchor.y)/max(.1,distance(cameraPosition,anchor.xyz));
      float row=step(.295,inclination)+step(.77,inclination);
      vMapUv=vec2((treeForm.x+.004+uv.x*.992)/8.,(2.-row+.004+uv.y*.992)/3.);
      vec4 mvPosition=centerEye;
      mvPosition.xy+=position.xy*vec2(instanceMatrix[0].x,tall)*13.2;
      if(treeForm.y<.5)mvPosition=vec4(0.,0.,1.,1.);
      gl_Position=projectionMatrix*mvPosition;
    `);
    s.fragmentShader='uniform float dusk;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb*=mix(vec3(.81,.85,.88),vec3(.78,.55,.4),dusk);
    `)
  };
  const far=new T.InstancedMesh(geo,m,rows.length),matrix=new T.Matrix4();
  far.frustumCulled=false;far.name='丘陵 · 远处林冠';scene.add(far);
  const cells=new Map();
  for(const a of rows){
    const {x,z,height,type,id}=a;
    a.y=world.ground(x,z)-.064;
    a.i=type===0?floor(rnd()*4):type===1?4+floor(rnd()*2):6+floor(rnd()*2);
    a.sy=height/10.32;
    a.sx=(.86+rnd()*.28)*(type===2?1.18:1)*Math.pow(a.sy,.78);
    a.rot=rnd()*TAU;
    a.tint=new T.Color(.79+rnd()*.41,.83+rnd()*.31,.77+rnd()*.42);
    if(type===2){
      const light=.908+.12*a.tint.g;
      a.tint.setRGB(light*1.015,light*(.855+.165*a.tint.r),light*(.915+.105*a.tint.r));
    }
    far.setMatrixAt(id,matrix.makeScale(a.sx,a.sy,a.sx).setPosition(x,a.y,z));
    far.setColorAt(id,a.tint);
    element.setXY(id,a.i,1);
    const k=floor(x/68)+floor(z/68)*128;
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(a)
  }
  const root=new T.Group();scene.add(root);
  const layers=Array.from({length:16},(_,k)=>{
    const mid=k>=8;
    const cap=mid?(small?68:145):(small?16:35);
    const tree=model(k%8,mid);
    const parts=tree.map(({geometry,material},j)=>{
      const o=new T.InstancedMesh(geometry,material,cap);
      o.count=0;o.castShadow=!mid||!small;o.receiveShadow=true;o.frustumCulled=false;
      o.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if(j===1){o.setColorAt(0,new T.Color(1,1,1));o.instanceColor.setUsage(T.DynamicDrawUsage)}
      root.add(o);return o
    });
    return {cap,parts,count:0,sprigs:tree[1].sprigs}
  });
  const updateBlossoms=closeBlossoms(root,layers,small);
  const scale=v(1,1,1),prev=v(-9999,-9999,-9999);let was=[];
  function update(camera,force=false){
    const a=camera.position;
    if(!force&&a.distanceToSquared(prev)<(small?51:31)){updateBlossoms(camera);return false}
    prev.copy(a);
    const near=small?27:40,mid=cut.value;
    for(const layer of layers)layer.count=0;
    for(const t of was)element.setY(t.id,1);
    was=[];
    const hits=[];
    for(let j=floor((a.z-mid)/68);j<=floor((a.z+mid)/68);j++)for(let i=floor((a.x-mid)/68);i<=floor((a.x+mid)/68);i++){
      const list=cells.get(i+j*128);
      if(list)for(const t of list){
        const d=(a.x-t.x)**2+(a.z-t.z)**2+(a.y-t.y-t.height*.57)**2;
        if(d<mid*mid){t.d2=d;hits.push(t)}
      }
    }
    hits.sort((a,b)=>a.d2-b.d2);
    for(const t of hits){
      let bucket=layers[t.i+(t.d2>near*near?8:0)];
      if(bucket.count>=bucket.cap)bucket=layers[t.i+8];
      if(bucket.count>=bucket.cap)continue;
      const j=bucket.count++;
      matrix.makeRotationY(t.rot).scale(scale.set(t.sx,t.sy,t.sx)).setPosition(t.x,t.y,t.z);
      for(const p of bucket.parts)p.setMatrixAt(j,matrix);
      bucket.parts[1].setColorAt(j,t.tint);
      was.push(t);element.setY(t.id,0)
    }
    for(const {parts,count} of layers)for(const p of parts){
      p.count=count;p.visible=!!count;p.instanceMatrix.needsUpdate=true;
      if(p.instanceColor)p.instanceColor.needsUpdate=true
    }
    updateBlossoms(camera,true);
    element.needsUpdate=true;
    return true
  }
  return {update,far,root}
}
const {floor}=Math;
