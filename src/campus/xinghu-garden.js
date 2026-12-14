// Xinghu in spring. Only the bank line and ground levels are survey-derived.
// The trees are composed from the reference views, not an individual-tree inventory.
import * as T from 'three';
import {TAU,canvasTexture,lcg,putInstances,v} from '../core.js';
import {lite} from '../quality.js';

const {cos,sin,hypot,sqrt,min}=Math;
// x, z, mature height and crown width multiplier. Leave both bridge landings open.
const camphors=[
  [64.1,566.9,13.8,1.13],[85.2,566.2,11.3,1.12],[96.2,567.5,15.7,1.1],
  [117.3,570,13.5,1.09],[127.8,576.2,15.4,1.04],[141,583.9,13.6,1.11],
  [150.1,583.3,16.4,1.06],[155.3,590.5,13.7,1.09],[155.45,597.4,16.9,1.21],
  [154.4,604.3,12.5,1.21],[152.5,611.6,16.2,1.15],[145.5,615.1,10.3,1.03],
  [140.1,621.6,14.1,1.12],[127,626.1,11.3,1.12],[119.1,633.4,14.8,1.05],
  [97.7,629.2,13.4,.95],[89.6,632.4,11.6,1.06],[77.5,619.3,12.9,1.08],
  [65.1,627.8,15.8,1.04],[55.6,592.7,13.4,1.05]
];
const cherries=[
  [83.2,572.25,6.8,1.41],[99.1,574.97,6.4,1.59],[113.4,577.05,7.15,1.52],
  [121.6,579.12,5.6,1.41],[135.3,583.45,6.85,1.37],
  [134.75,618.76,6,1.57],[84.3,624.1,6.7,1.49],[72.9,611.1,5.65,1.35]
];
const willows=[
  [145.75,587.5,10.5,1.09],[151.7,598.7,11.8,1.04],
  [146.34,608.68,9.8,1.18],[114.6,628.9,10.8,1.06],[63.5,587.4,8.8,.98]
];
const form=(x,y,z,yaw,sx,sy,sz=sx)=>new T.Matrix4().makeRotationY(yaw).scale(v(sx,sy,sz)).setPosition(x,y,z);

// A narrow curtain of separate shoots. Wide gaps, staggered ends and different
// bends leave a view of the bark through the longer strands at the water's edge.
function willowMap(){
  const rand=lcg(6149);
  return canvasTexture(512,512,ctx=>{
    for(let i=0;i<4;i++){
      ctx.save();ctx.translate(i*128,0);ctx.beginPath();ctx.rect(2,1,124,510);ctx.clip();
      for(let j=0;j<9;j++){
        const len=245+rand()*257,drift=(rand()-.5)*25,x0=18+rand()*88,phase=rand()*TAU;
        const x=t=>x0+drift*t+5*sin(t*6+phase)+1.5*sin(t*16+phase);
        ctx.beginPath();ctx.moveTo(x(0),0);
        for(let y=8;y<len;y+=8)ctx.lineTo(x(y/len),y);
        ctx.strokeStyle='#9b8551';ctx.lineWidth=1.45;ctx.stroke();
        for(let k=0,y=4;y<len;k++,y+=4+rand()*5.5){
          const l=(12+rand()*21)*(1-.34*y/len),side=k%2?1:-1,w=2+rand()*2;
          ctx.save();ctx.translate(x(y/len),y);ctx.rotate(side*(.12+rand()*.72));
          ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-w,l*.31,-w,l*.67,1,l);
          ctx.quadraticCurveTo(w,l*.56,0,0);ctx.fillStyle=['#819452','#c6c968','#a5b257','#acbd73','#738c49'][Math.floor(rand()*5)];
          ctx.fill();ctx.restore();
        }
      }
      ctx.restore();
    }
  });
}

function clusterGeometry(){
  const p=[],n=[],uv=[],c=[],ix=[];
  return {p,n,uv,c,ix,finish(){
    const g=new T.BufferGeometry();
    for(const [key,values,width] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',c,3]])
      g.setAttribute(key,new T.Float32BufferAttribute(values,width));
    g.setIndex(ix);g.computeBoundingSphere();return g;
  }};
}

function willowCurtains(group,crown,placements,time){
  const g=clusterGeometry(),rand=lcg(2393),p=crown.geometry.attributes.position;
  // Anchor each strip to an existing leaf spray on the exact same instanced tree.
  for(let i=0;i<p.count;i+=4){
    const x=(p.getX(i)+p.getX(i+2))*.5,z=(p.getZ(i)+p.getZ(i+2))*.5;
    const y=(p.getY(i)+p.getY(i+2))*.5,r=hypot(x,z);
    if(r<1.75||y<3.25||rand()>(lite?.46:.79))continue;
    const phi=Math.atan2(z,x),a=phi+1.57+(rand()-.5)*1.8;
    const length=min(y-1.85,2.1+rand()*4.65),span=.33+rand()*.46;
    const offset=Math.floor(rand()*4)*.25,shade=.53+rand()*.64;
    const steps=lite?3:5,idx=g.p.length/3;
    for(let j=0;j<=steps;j++){
      const t=j/steps,out=.42*sin(t*2.6)+t*.08;
      for(const side of [-1,1]){
        const s=side*span*(.84+.26*sin(t*4));
        g.p.push(x+out*x/r+s*cos(a+t*.33),y-t*length,z+out*z/r+s*sin(a+t*.33));
        g.n.push(.88*x/r,.47,.88*z/r);g.uv.push(offset+.125+side*.122,1-t);
        const lum=shade*(.56+.58*sin(.5+t*2.6));g.c.push(lum*.84,lum,lum*.86);
      }
      const b=idx+j*2;
      if(j<steps)g.ix.push(b,b+1,b+2,b+2,b+1,b+3);
    }
  }
  const mat=new T.MeshLambertMaterial({map:willowMap(),side:T.DoubleSide,alphaTest:.29,vertexColors:true});
  mat.onBeforeCompile=s=>{
    s.uniforms.willowClock=time;
    s.vertexShader='uniform float willowClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=dot(instanceMatrix[3].xz,vec2(.21,.69))+dot(position.xz,vec2(.68,.27));
      float bend=(1.-uv.y)*(1.-uv.y);
      transformed.x+=bend*(.16*sin(willowClock*1.24+phase)+.051*cos(willowClock*2.48+phase));
      transformed.z+=bend*.118*sin(.87*willowClock+phase*.61);
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `);
  };
  const obj=putInstances(group,g.finish(),mat,placements,false,true);
  obj.name='垂柳 · 临水新梢';
}

// Overlapping angled sprays follow a spreading, lopsided growth habit. Reuse the
// existing four-cell leaf texture and shader, with a separate colour per stem.
function shrubGeometry(){
  const g=clusterGeometry(),rand=lcg(2106),count=lite?25:44;
  for(let j=0;j<count;j++){
    const a=j*2.39996,r=sqrt(rand()),x=cos(a)*r*.73,z=sin(a)*r*.64;
    const y=.16+.52*(1-r*r)+.28*rand()+.11*cos(a*3),angle=a+rand()*1.75;
    const size=(lite?.52:.42)*(.78+rand()*.7),tilt=.2+rand()*.95;
    const u=rand()<.5?.25:.75,b=rand()<.5?.25:.75,k=g.p.length/3;
    const normal=v(x,.36+y*.52,z).normalize();
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const w=size*s,h=t*size*.88;
      g.p.push(x+w*cos(angle)-h*sin(angle)*sin(tilt),y+h*cos(tilt),z+w*sin(angle)+h*cos(angle)*sin(tilt));
      g.n.push(normal.x,normal.y,normal.z);g.uv.push(u+s*.246,b+t*.246);
      const light=(.53+.50*y)*(t<0?.63:1.05);g.c.push(light,light,light);
    }
    g.ix.push(k,k+1,k+2,k,k+2,k+3);
  }
  return g.finish();
}

// Water ring is counterclockwise in map coordinates (screen z is south). Offset to
// the land side, then discard water, footways, both landings and the pump house.
function underplanting(group,world,material){
  const rand=lcg(1814),matrices=[],colors=[],probe={};
  const ring=world.atlas.water.find(([loop])=>loop.some(([x,z])=>hypot(x-146.8,z-601.7)<1))?.[0];
  if(!ring)return;
  const tint=[0x507041,0x63854b,0x789847,0x496541,0x94aa5b].map(n=>new T.Color(n));
  const scatter=(x,z,size,shade)=>{
    if(hypot(x-107.2,z-576.54)<3.1||hypot(x-77.18,z-613.29)<2.65)return;
    if(z>601.6&&z<608.15&&x>146.75-(z-601.7)*.14&&x<150.9)return;
    const y=world.ground(x,z,probe);
    if(!['woodland','grass','bed'].includes(probe.name))return;
    matrices.push(form(x,y-.075,z,rand()*TAU,size*(.82+rand()*.43),size*(.65+rand()*.46),size*.8));
    colors.push(tint[shade].clone().multiplyScalar(.8+rand()*.45));
  };
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[bx,bz]=ring[(i+1)%ring.length];
    const len=hypot(bx-x,bz-z);if(len<.25)continue;
    const dx=(bx-x)/len,dz=(bz-z)/len;
    for(let d=.5+rand()*1.4;d<len;d+=2.74+rand()*3.1){
      const east=x+d*dx>132;
      if(!east&&rand()<.33)continue;
      const n=(lite?3:5)+Math.floor(rand()*3),scale=(east?.8:.58)+rand()*.6;
      const shade=Math.floor(rand()*tint.length);
      for(let k=0;k<n;k++){
        const drift=d+(rand()-.5)*4.2,offset=.47+rand()*(east?1.68:1.4);
        scatter(x+dx*drift-dz*offset,z+dz*drift+dx*offset,scale*(.46+.68*rand()),k%3?shade:(shade+1)%tint.length);
      }
    }
  }
  const mesh=putInstances(group,shrubGeometry(),material,matrices,false,true,colors);
  if(mesh)mesh.name='星湖 · 岸边灌丛';
}

export function xinghuGarden(scene,world,assets,time,types){
  // prepareTrees returns a model accessor. Share its GPU resources without
  // registering more trunks in the original canopy and navigation datasets.
  const group=new T.Group(),crowns=new T.Group(),detail=new T.Group();
  group.name='星湖 · 春堤';crowns.name='星湖 · 白樱与香樟';detail.name='星湖 · 柳丝与灌木';
  scene.add(group);group.add(crowns,detail);group.visible=false;
  const rand=lcg(60735),probe={};
  function plant(label,sites,kind,far,color){
    const parts=types(kind,far),matrices=[],colors=[],meshes=[];
    for(const [x,z,h,w] of sites){
      const y=world.ground(x,z,probe);
      if(probe.name==='lake'||probe.name==='path')continue;
      const sy=h/10.32,sx=w*sy**.78;
      const matrix=form(x,y-.12,z,rand()*TAU,sx,sy,sx*(.89+rand()*.19));
      // The small east-bank building sits flush with the masonry quay.
      // Let the neighbouring willows lean out above the water from either end.
      if(sites===willows&&x>144){
        matrix.elements[4]=-.29*sy;
        matrix.elements[6]=(z>606?-.32:.18)*sy;
      }
      matrices.push(matrix);
      colors.push(color.clone().multiplyScalar(.85+rand()*.31));
    }
    for(let i=0;i<parts.length;i++){
      const {geometry,material}=parts[i];
      const mesh=putInstances(crowns,geometry,material,matrices,!lite||!far,true,i?colors:null);
      if(mesh){mesh.name=label+(i?' · 树冠':' · 枝干');meshes.push(mesh)}
    }
    return {parts,matrices,colors,meshes};
  }
  const green=plant('香樟',camphors,1,true,new T.Color(.56,.79,.66));
  // Cool the original pink-biased spring atlas toward white Somei-yoshino.
  const blooms=plant('染井吉野樱',cherries,6,lite,new T.Color(.94,1.29,1.19));
  const distant=[];
  if(!lite)for(const [i,part] of types(6,true).entries()){
    const obj=putInstances(crowns,part.geometry,part.material,blooms.matrices,false,true,i?blooms.colors:null);
    if(obj){obj.name='染井吉野樱 · 远景';distant.push(obj)}
  }
  const willow=plant('垂柳',willows,4,true,new T.Color(.93,1.08,.72));
  let ready=false;
  world.visualUpdates.push(({position:p})=>{
    const d2=(p.x-108)**2+(p.z-601)**2+(.78*(p.y-36))**2;
    group.visible=d2<(lite?245:365)**2;
    if(!group.visible)return;
    detail.visible=d2<(lite?118:165)**2;
    if(!lite){
      for(const o of blooms.meshes)o.visible=detail.visible;
      for(const o of distant)o.visible=!detail.visible;
    }
    if(detail.visible&&!ready){
      ready=true;
      if(willow.matrices.length)willowCurtains(detail,willow.parts[1],willow.matrices,time);
      underplanting(detail,world,green.parts[1].material);
    }
  });
  return group;
}
