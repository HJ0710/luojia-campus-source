import * as T from 'three';
import {TAU,v,lcg,putInstances,canvasTexture} from './core.js';
const {cos,sin,pow}=Math;
import {lite as compact} from './quality.js';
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
  return {p,uv,c,n,ix,finish(){
    const g=new T.BufferGeometry();
    for(const [key,data,sz] of [['position',p,3],['uv',uv,2],['color',c,3],['normal',n,3]])if(data.length)g.setAttribute(key,new T.Float32BufferAttribute(data,sz));
    g.setIndex(ix); if(!n.length)g.computeVertexNormals();g.computeBoundingSphere();return g
  }}
}
function limb(g,points,radii,sides){
  const first=g.p.length/3;
  let axis=v(0,0,1),length=0;
  for(let j=0;j<points.length;j++){
    const center=points[j],tangent=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
    const x=tangent.clone().cross(axis).normalize();axis=x.clone().cross(tangent).normalize();
    if(j>0)length+=center.distanceTo(points[j-1]);
    for(let i=0;i<=sides;i++){
      const a=TAU*i/sides,rad=radii[j]*(1+.055*sin(3*a+j*.27)+.032*sin(7*a));
      const off=x.clone().multiplyScalar(cos(a)).addScaledVector(axis,sin(a));
      const pos=center.clone().addScaledVector(off,rad);
      g.p.push(...pos.toArray());g.n.push(...off.toArray());g.uv.push(i/sides*(radii[0]>.14?1:.4),length*.55);
      const q=.155+.274*Math.min(1,pos.y/1.6);g.c.push(q,q*1.11,q*1.09);
      if(i<sides&&j<points.length-1){
        const k=first+j*(sides+1)+i;g.ix.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2)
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
function tree(seed,far,kind=0){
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
      if(kind!==2){
        const crossing=fork.clone().lerp(upper,.68).add(v(sin(4*a)*.62,.45,cos(4*a)*.71));
        limb(b,[fork,crossing,crossing.clone().lerp(end,.59).add(v(.22,.34,.29))],[.044,.027,.009],5);
      }
    }
    const clusters=kind===2?(far?3:5):(far?4:8);
    for(let j=0;j<clusters;j++){
      const h=a+j*2.4,extension=.65+r()*1.19;
      const mid=v2.clone().lerp(end,.23+r()*.83);
      const tip=mid.clone().add(v(cos(h)*extension,r()*1.81-.27,sin(h)*extension));
      if(!far){
        const joint=mid.clone().lerp(tip,.52).addScaledVector(randomVector(),.25);
        const twig=kind===2?.76:1;
        limb(b,[mid,joint,tip],[.042*twig,.025*twig,.006*twig],5);
        if(kind!==2&&j%2===0)limb(b,[joint,joint.clone().lerp(tip,.28).add(randomVector().multiplyScalar(.6)),tip.clone().add(randomVector().multiplyScalar(.85))],[.018,.013,.005],4)
      }
      const color=new T.Color();
      if(kind===2)color.setHSL(.952+.045*r(),.23+.19*r(),.79+.14*r());
      else if(kind===1)color.setHSL(.185+r()*.079,.366+r()*.31,.34+r()*.11);
      else color.setHSL(.218+r()*.094,.342+r()*.31,.29+r()*.114);
      const num=kind===2?(far?(compact?4:5):(compact?4:6)):
        far?(compact?6:9):(compact?10:17);
      for(let n=0;n<num;n++){
        const d=randomVector().normalize().multiplyScalar(pow(r(),.47)*(far?1.37:1.08));
        const pos=tip.clone().add(d);
        const radial=pos.clone().sub(treeMid);
        const normal=radial.clone().multiplyScalar(.32).addScaledVector(d,.78).add(v(0,.32,0)).normalize();
        const ao=kind===2
          ?T.MathUtils.clamp((.73+radial.length()*.07+Math.max(0,pos.y-4)*.035)*(.91+r()*.15),.60,1.08)
          :T.MathUtils.clamp((radial.length()*.16+(pos.y-4)*.085+.11)*(.71+r()*.51),.18,1.15);
        const col=color.clone().multiplyScalar(ao);
        col.r*=kind===2?1.045:.84+Math.max(0,normal.y)*.39;
        if(kind===2)col.g*=1.025;
        spray(f,r,pos,normal,(far?2.3:1.31)*(compact?1.18:1)*
          (kind===2 ? .82 : 1)*(.65+.61*r()),col)
      }
    }
  }
  if(kind===2){
    for(let i=0;i<b.c.length;i+=3){
      b.c[i]*=1.18;b.c[i+1]*=1.21;b.c[i+2]*=1.24;
    }
  }
  return {wood:b.finish(),leaves:f.finish()};
}
function foliageMaterial(tex,time,bloom=false){
  const m=new T.MeshLambertMaterial({map:tex,vertexColors:true,alphaTest:bloom ? .19 : .35,side:T.DoubleSide});
  m.shadowSide=T.DoubleSide;
  m.onBeforeCompile=s=>{
    s.uniforms.leafClock=time;
    if(bloom){
      s.vertexShader='varying float blossomDistance;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      blossomDistance=-mvPosition.z;
    `);
      s.fragmentShader='varying float blossomDistance;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float blossomHaze=smoothstep(24.,68.,blossomDistance);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,.86,.90),.48*blossomHaze);
      `);
    }
    s.vertexShader='uniform float leafClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=dot(position.xz,vec2(0.57,0.73));
      float gust=sin(leafClock*1.16+phase)+.38*sin(leafClock*2.03+position.z*1.8);
      transformed.x+=.0056*position.y*gust;
      transformed.z+=.0029*position.y*sin(phase*.7+leafClock);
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

// Open sprays of pale five-petalled flowers, small buds and fine warm twigs.
function petals(){
  const rnd=lcg(502);
  return canvasTexture(1024,1024,c=>{
    function flower(x,y,r,rotation){
      c.save();c.translate(x,y);c.rotate(rotation);
      const warmth=rnd();
      const edge=warmth>.55?[255,239,237]:[250,232,237];
      const middle=warmth>.55?[246,199,211]:[239,184,202];
      const base=warmth>.55?[221,139,168]:[211,122,157];
      const colors=a=>`rgb(${a[0]},${a[1]},${a[2]})`;
      for(let i=0;i<5;i++){
        const a=i*TAU/5+(rnd()-.5)*.12;
        const len=r*(.88+rnd()*.19),wide=r*(.30+rnd()*.10);
        c.save();c.rotate(a);c.globalAlpha=.84+rnd()*.16;
        const fill=c.createRadialGradient(r*.10,0,r*.025,len*.59,0,len);
        fill.addColorStop(0,colors(base));fill.addColorStop(.44,colors(middle));
        fill.addColorStop(1,colors(edge));c.fillStyle=fill;
        c.beginPath();c.moveTo(r*.07,0);
        c.bezierCurveTo(len*.29,-wide*.83,len*.75,-wide*1.02,len*.94,-wide*.30);
        c.quadraticCurveTo(len*1.015,-wide*.11,len*.90,0);
        c.quadraticCurveTo(len*1.015,wide*.11,len*.94,wide*.30);
        c.bezierCurveTo(len*.72,wide*1.02,len*.28,wide*.82,r*.07,0);
        c.fill();
        c.strokeStyle='rgba(187,105,137,.25)';c.lineWidth=Math.max(.55,r*.025);
        c.beginPath();c.moveTo(r*.16,0);c.quadraticCurveTo(len*.52,(rnd()-.5)*wide*.12,len*.82,0);c.stroke();
        c.restore();
      }
      const center=1.15+rnd()*1.25;
      c.fillStyle='rgba(198,112,135,.77)';c.beginPath();c.arc(0,0,center,0,TAU);c.fill();
      const filaments=7+Math.floor(rnd()*6);
      c.lineWidth=.52;c.strokeStyle='rgba(176,132,83,.84)';c.fillStyle='rgba(175,130,75,.94)';
      for(let i=0;i<filaments;i++){
        const a=rnd()*TAU,len=center+1.8+rnd()*r*.24;
        c.beginPath();c.moveTo(cos(a)*center*.45,sin(a)*center*.45);
        c.lineTo(cos(a)*len,sin(a)*len);c.stroke();
        c.beginPath();c.arc(cos(a)*len,sin(a)*len,.65+rnd()*.4,0,TAU);c.fill();
      }
      c.restore();
    }
    function bud(x,y,size,angle){
      c.save();c.translate(x,y);c.rotate(angle);
      c.strokeStyle='rgba(111,125,79,.82)';c.lineWidth=1.15;
      c.beginPath();c.moveTo(-size*1.35,size*.72);c.quadraticCurveTo(-size*.55,size*.1,0,0);c.stroke();
      const g=c.createRadialGradient(-size*.24,-size*.2,0,size*.18,size*.12,size*1.12);
      g.addColorStop(0,'#fff0ed');g.addColorStop(.56,'#efb6c4');g.addColorStop(1,'#c97991');
      c.fillStyle=g;c.beginPath();c.ellipse(0,0,size*.72,size*1.18,-.24,0,TAU);c.fill();
      c.fillStyle='rgba(126,145,91,.9)';c.beginPath();
      c.moveTo(-size*.26,size*.64);c.lineTo(0,size*.11);c.lineTo(size*.28,size*.66);
      c.quadraticCurveTo(0,size*.52,-size*.26,size*.64);c.fill();
      c.restore();
    }
    for(let k=0;k<4;k++){
      const ox=(k%2)*512,oy=(k>>1)*512;
      c.save();c.translate(ox,oy);c.beginPath();c.rect(18,18,476,476);c.clip();
      const drift=(rnd()-.5)*72,phase=(rnd()-.5)*68;
      const branch=(x0,y0,x1,y1,bend,width,color)=>{
        c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo((x0+x1)/2+bend,(y0+y1)/2-bend*.36,x1,y1);
        c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
      };
      const start=[42+Math.abs(drift)*.22,396+phase*.32];
      const end=[466-Math.abs(drift)*.20,104-phase*.28];
      branch(...start,...end,drift,2.0,'rgba(119,91,78,.82)');
      const nodes=8+Math.floor(rnd()*3);
      for(let j=0;j<nodes;j++){
        const t=.08+.84*j/(nodes-1)+(rnd()-.5)*.045;
        const x=start[0]+(end[0]-start[0])*t;
        const y=start[1]+(end[1]-start[1])*t+Math.sin(t*Math.PI)*drift*.12;
        const side=j%2?-1:1;
        const length=34+rnd()*53;
        const tx=x+side*(11+rnd()*28),ty=y-length;
        branch(x,y,tx,ty,(rnd()-.5)*16,1.05,'rgba(143,105,87,.76)');
        const bouquets=1+(rnd()>.42?1:0);
        for(let m=0;m<bouquets;m++){
          const fx=tx+(rnd()-.5)*48,fy=ty+(rnd()-.5)*43;
          const count=1+(rnd()>.52?1:0)+(rnd()>.88?1:0);
          for(let n=0;n<count;n++){
            const bx=fx+(rnd()-.5)*25,by=fy+(rnd()-.5)*24;
            if(rnd()<.17)bud(bx,by,3.0+rnd()*2.5,(rnd()-.5)*1.1);
            else flower(bx,by,13+rnd()*9,rnd()*TAU);
          }
        }
        if(rnd()<.28)bud(x+side*(10+rnd()*18),y-8-rnd()*12,2.8+rnd()*2,(rnd()-.5)*1.2);
      }
      // A few newly opened leaves mark the branch tips without filling the atlas.
      for(let j=0;j<3;j++){
        const t=.16+rnd()*.77,x=start[0]+(end[0]-start[0])*t,y=start[1]+(end[1]-start[1])*t;
        c.save();c.translate(x,y);c.rotate((rnd()-.5)*1.7);
        c.fillStyle='rgba(139,157,103,.75)';c.beginPath();
        c.moveTo(0,0);c.quadraticCurveTo(7,-12,21,-16);c.quadraticCurveTo(17,-4,0,0);c.fill();c.restore();
      }
      const fade=c.createRadialGradient(256,256,180,256,256,338);
      fade.addColorStop(0,'rgba(255,255,255,.98)');fade.addColorStop(1,'rgba(255,255,255,0)');
      c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,512,512);
      c.restore();
    }
  })
}
const {round}=Math;
const types=[0,0,0,0,1,1,2,2];
export function nursery(assets,time){
  const leaf=foliageMaterial(leafAtlas(),time);
  const bloom=foliageMaterial(petals(),time,true);
  const bark=new T.MeshStandardMaterial({map:assets['bark-color'],normalMap:assets['bark-normal'],normalScale:new T.Vector2(.62,.62),vertexColors:true,roughness:1});
  return (i,far=false)=>{
    const geo=tree(8451+i*734,far,types[i]);
    return [{geometry:geo.wood,material:bark},{geometry:geo.leaves,material:types[i]===2?bloom:leaf}]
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
    const parts=model(k%8,mid).map(({geometry,material},j)=>{
      const o=new T.InstancedMesh(geometry,material,cap);
      o.count=0;o.castShadow=!mid||!small;o.receiveShadow=true;o.frustumCulled=false;
      o.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if(j===1){o.setColorAt(0,new T.Color(1,1,1));o.instanceColor.setUsage(T.DynamicDrawUsage)}
      root.add(o);return o
    });
    return {cap,parts,count:0}
  });
  const scale=v(1,1,1),prev=v(-9999,-9999,-9999);let was=[];
  function update(camera,force=false){
    const a=camera.position;
    if(!force&&a.distanceToSquared(prev)<(small?51:31))return false;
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
    element.needsUpdate=true;
    return true
  }
  return {update,far,root}
}
const {floor}=Math;
