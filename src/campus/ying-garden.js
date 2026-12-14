import * as T from 'three';
import {canvasTexture,lcg,putInstances,TAU,v} from '../core.js';
import {YING_SITE,yingBedTop,yingGardenBeds} from './ying.js';

// The two rows are on different decks in Zhan Song's 2024-08-14 aerial view
// (news.cjn.cn/whpd/ttxw_19945/202408/t4968226.htm). Positions and dimensions
// are visual estimates in building-local metres: x, z, height, spread, model,
// and optional linear RGB tint. The spring accents are artistic estimates,
// not a species survey. Keep the axial pair of conifers and large evergreens.
const upperTrees=[
  [-48.1,-49.2,6.1,7.1,0],[-44.8,-50.3,7.7,6.7,0],[-38.9,-48.6,6.2,8.6,4],
  [-31.6,-49.1,5.2,6.9,0],[-28.6,-50.2,6.9,7.1,0],[-23.5,-48.1,5.9,6.6,4],
  [-16.3,-49.6,6.7,8.8,6],[-10.7,-47.9,5.2,6.9,0],[-5.9,-49.4,10.1,5.3,2],
  [6.3,-48.3,9.2,5.4,2],[10.1,-49.7,6.1,7.4,0],[15.5,-47.6,6.7,8.9,6,[1.08,1.03,1.05]],
  [20.1,-49.1,5.2,6.2,4],[27.9,-48.1,5.5,8.1,0],[31.0,-49.6,6.8,7.5,0],
  [37.6,-47.4,6.5,8.2,4],[44.5,-49.2,4.4,6.6,0],[48.6,-47.8,6.8,6.7,4],
  // The small round crowns sit in front of the two end bays of the library.
  [-13.35,-63.25,4.5,5.0,0],[15.6,-63.4,5.1,5.6,4],
];
const terraceTrees=[
  [-47.1,-41.8,5.7,5.4,0],[-39.8,-41.5,4.7,6.4,4],[-31.4,-41.4,2.8,3.0,6,[.97,1.13,1.14]],
  [-27.4,-41.3,5.4,4.1,4],[-22.8,-41.2,3.1,2.9,0],[-19.0,-41.1,7.6,4.5,2],
  [-13.3,-41.0,5.9,6.7,4],[9.7,-40.7,6.6,8.3,4],[18.2,-40.6,7.7,7.6,0,[1.30,.60,.67]],
  [25.8,-40.5,2.7,2.5,6,[1.06,.94,.92]],[30.1,-40.4,5.9,4.3,2],[38.6,-40.3,6.7,7.9,4],
  [43.5,-40.2,4.3,4.9,4],[48.2,-40.1,3.2,3.3,0],
];
const pitHalf=.98,pitRim=pitHalf+.045,pitSoil=YING_SITE.dormitoryTerrace+.093;

// Stair landings and the L-shaped returns need tighter bounds than the full beds.
// At the east end the coping flares into the landing only after the final riser.
export const yingGardenBlocks=Object.freeze([
  [-51.1,-34,-51.84,-46.94],[-34,-18,-51.57,-46.70],[-18,-2.86,-51.31,-46.45],
  [3.05,19,-51.04,-46.2],[19,35,-50.81,-46.0],[35,51.1,-50.55,-45.78],
  [51.1,51.79,-50.3,-45.78],[51.79,52.48,-50.28,-46.9],[52.48,53.07,-50.26,-48.16],[53.07,53.65,-50.26,-49.05],
  [-24.22,-18.52,-80.32,-72],[-23.83,-17.98,-72,-63.15],
  [-18,-15,-65.6,-62.7],[-15,-12,-64.72,-62.16],[-12,-9.3,-63.83,-61.69],
  [21.26,25.91,-79.67,-63.53],[21.26,24.24,-63.53,-61.35],[24.24,25.91,-63.74,-62.21],
  [17,21.26,-66.41,-61.35],[12.38,17,-65.45,-61.42],[11.42,12.38,-64.39,-61.48],[10.5,11.42,-62.95,-61.48],
  ...terraceTrees.map(([x,z])=>[x-pitRim,x+pitRim,z-pitRim,z+pitRim]),
]);

const form=(x,y,z,angle,sx,sy,sz)=>new T.Matrix4().makeRotationY(angle).scale(v(sx,sy,sz)).setPosition(x,y,z);

// A pit has a low retaining lip and a raised timber frame on steel supports.
// Keep the two visible joints per side open and let the dark rail show through.
function squarePits(detail){
  const rand=lcg(1977),matrices=[],colors=[],capWidth=.205,post=pitRim-capWidth/2;
  function box(x,y,z,w,h,d,angle,tint,brightness=1){
    matrices.push(form(x,YING_SITE.dormitoryTerrace+y,z,angle,w,h,d));
    colors.push(new T.Color(tint).multiplyScalar(brightness));
  }
  for(const [x,z] of terraceTrees){
    const finish=.85+.25*rand();
    for(const sign of [-1,1]){
      for(const side of [false,true]){
        const length=2*(pitRim-(side?capWidth:0)),angle=side?Math.PI/2:0;
        const beam=(offset,y,along,w,h,d,tint,b=1)=>box(x+(side?sign*offset:along),y,
          z+(side?along:sign*offset),w,h,d,angle,tint,b);
        beam(.886,.054,0,side?1.685:1.856,.116,.086,0x413a31);
        beam(post,.255,0,length-.048,.05,.11,0x362f29);
        for(let j=-1;j<=1;j++)beam(post,.307,length*j/3,length/3-.012,.059,capWidth,0x89614a,finish*(.93+.16*rand()));
        beam(post,.168,0,.066,.153,.075,0x3c3531);
        box(x+sign*post,.168,z+(side?post:-post),.082,.153,.082,0,0x3c3531);
      }
    }
  }
  const map=canvasTexture(256,64,(ctx,w,h)=>{
    ctx.fillStyle='#f0ece8';ctx.fillRect(0,0,w,h);
    for(let i=0;i<185;i++){
      ctx.fillStyle=rand()<.3?'rgba(255,255,249,.3)':'rgba(72,57,44,.11)';
      ctx.fillRect(rand()*w,rand()*h,5+rand()*126,.24+rand()*1.1);
    }
  });
  putInstances(detail,new T.BoxGeometry(),new T.MeshLambertMaterial({map}),matrices,false,true,colors).name='樱顶 · 方形树池';
}

// The terrace pits expose bare soil. On the upper deck keep the survey bed
// and its coping intact, adding mulch only in the basins around tree bases.
function soilSurfaces(detail){
  const rand=lcg(831),matrices=[],colors=[];
  const map=canvasTexture(256,256,(ctx,w,h)=>{
    const rand=lcg(3801);
    const shade=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.65);
    shade.addColorStop(0,'#81786b');shade.addColorStop(.52,'#efe6d6');shade.addColorStop(1,'#bdb2a5');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    for(let i=0;i<6000;i++){
      ctx.fillStyle=rand()<.56?'rgba(51,43,34,.29)':'rgba(255,238,207,.31)';
      ctx.fillRect(rand()*w,rand()*h,.5+rand()*3,.5+rand()*2);
    }
  });
  const soil=new T.MeshLambertMaterial({map});
  for(const [x,z] of terraceTrees){
    matrices.push(form(x,pitSoil-.055,z,0,1.70,.11,1.70));
    colors.push(new T.Color(0x846044).multiplyScalar(.85+.32*rand()));
  }
  putInstances(detail,new T.BoxGeometry(),soil,matrices,false,true,colors).name='樱顶 · 树池土面';
  const ring=new T.CircleGeometry(1,18).rotateX(-Math.PI/2),p=ring.attributes.position;
  for(let i=1;i<p.count;i++){
    const r=.82+.18*rand();p.setXYZ(i,r*p.getX(i),0,r*p.getZ(i));
  }
  p.copyAt(p.count-1,p,1);p.setY(0,.041);
  matrices.length=colors.length=0;
  for(const [x,z,,spread] of upperTrees){
    const r=z<-60?.55:Math.min(.90,.38+spread*.064);
    matrices.push(form(x,yingBedTop+.007,z,rand()*TAU,r,1,r*.89));
    colors.push(new T.Color(0x695339).multiplyScalar(.84+.28*rand()));
  }
  putInstances(detail,ring,soil,matrices,false,true,colors).name='樱顶 · 树根覆盖土';
}

// Each spray uses one cell of the forest's existing four-cell leaf atlas.
// Tilted sprays across the top also give the hedges volume in aerial views.
function shrubGeometry(){
  const count=26,rand=lcg(826),positions=[],normals=[],colors=[],uv=[],indices=[];
  for(let j=0;j<count;j++){
    const a=j*2.39996,r=Math.sqrt((j+.5)/count),x=.34*r*Math.cos(a),z=.34*r*Math.sin(a);
    const y=.75-.49*r*r+.13*rand(),angle=a+rand()*.88,tilt=.14+1.12*(1-r*r);
    const across=v(Math.cos(angle),0,Math.sin(angle)).multiplyScalar(.25+rand()*.11);
    const up=v(-Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt)).multiplyScalar(.35+rand()*.1);
    const normal=v(x,.14+.34*y,z).normalize(),k=positions.length/3;
    const u=rand()<.5?.25:.75,w=rand()<.5?.25:.75;
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const point=v(x,y,z).addScaledVector(across,s).addScaledVector(up,t);
      const light=.49+.64*point.y;
      positions.push(...point.toArray());normals.push(...normal.toArray());
      colors.push(light,light,light);uv.push(u+s*.246,w+t*.246);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2]]){
    g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  }
  g.setIndex(indices);
  return g;
}

// A fringe flower head has several small florets, each with four twisted
// ribbon petals. The local plant notes (tianwenyu.github.io/whu-plants/)
// place Loropetalum in the strip between the old library and the dormitory.
function fringeHead(){
  const positions=[],colors=[],indices=[],rand=lcg(472);
  for(let i=0;i<4;i++){
    const phi=i*2.39996,base=v(.014*Math.cos(phi),.006*rand(),.014*Math.sin(phi));
    for(let j=0;j<4;j++){
      const a=phi+j*TAU/4+.57*rand(),side=v(-Math.sin(a),0,Math.cos(a));
      const tip=base.clone().addScaledVector(v(Math.cos(a),.24+rand(),Math.sin(a)),.021+.013*rand());
      const mid=base.clone().lerp(tip,.53).addScaledVector(side,(rand()-.5)*.016);
      mid.y+=.007;
      const start=positions.length/3;
      for(const [point,width,k] of [[base,.0021,.43],[mid,.0037,.91],[tip,.0018,1.24]]){
        for(const sign of [-1,1]){
          positions.push(...point.clone().addScaledVector(side,sign*width).toArray());
          colors.push(k,k,k);
        }
      }
      for(const n of [start,start+2])indices.push(n,n+1,n+2,n+1,n+3,n+2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();return geo;
}

function underplanting(detail,leafMaterial){
  const rand=lcg(82026),matrices=[],colors=[];
  function shrub(x,z,width,height,tint){
    matrices.push(form(x,yingBedTop-.025,z,rand()*TAU,width,height,width*.94));
    colors.push(new T.Color(tint).multiplyScalar(.85+rand()*.29));
  }
  // Low groundcover follows the coping. Separate clumps of taller shrubs
  // rise from the interior, with more exposed soil around trunk flares.
  const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
  const clear=(x,z,r)=>!upperTrees.some(([tx,tz])=>Math.hypot(x-tx,z-tz)<r);
  for(const [a,b,c,d] of yingGardenBeds.slice(0,2)){
    const bed=(t,u)=>mix(mix(a,b,t),mix(d,c,t),u);
    for(const edge of [.19,.81]){
      for(let t=.02;t<.985;t+=.013+rand()*.013){
        const [x,z]=bed(t,edge+(rand()-.5)*.115);
        if(rand()<.08||!clear(x,z,.59))continue;
        const shade=Math.sin(x*.58)+Math.cos(x*.87);
        shrub(x,z,.86+.5*rand(),.35+rand()*.37,shade>.34?0x779744:0x4e733c);
      }
    }
    for(let t=.046;t<.978;t+=.053+rand()*.047){
      const [x,z]=bed(t,.38+.22*rand());
      const width=1.48+rand()*.73,height=.86+rand()*.72;
      const tint=rand()<.6?0x456338:0x668338;
      if(clear(x,z,.88))shrub(x,z,width,height,tint);
      for(const sign of [-1,1]){
        const px=x+sign*width*(.42+rand()*.23),pz=z+(rand()-.5)*1.2;
        if(clear(px,pz,.64))shrub(px,pz,width*.7,height*(.52+rand()*.34),tint);
      }
    }
  }
  // The two L-shaped parterres have contrasting bronze and yellow-green ribbons.
  function hedge(path,tint,h,w){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(w*.48));
      for(let j=0;j<n;j++){
        const [x,z]=mix(a,b,(j+.5)/n);
        shrub(x,z,w*(.96+.08*rand()),h*(.94+.1*rand()),tint);
      }
    }
  }
  hedge([[-10,-62.46],[-22.55,-64.76],[-23.35,-79.75]],0x9eaf42,.6,.96);
  hedge([[-15.75,-64.21],[-21.56,-65.36],[-22.26,-79.68]],0x93423e,.56,1.09);
  hedge([[-20.25,-65.41],[-21.05,-79.7]],0xb1c643,.75,1.38);
  hedge([[11.77,-62.22],[22.87,-62.13],[25.09,-64.1],[25.08,-79.05]],0x9eaf42,.6,.96);
  hedge([[18.3,-63.36],[22.48,-63.24],[24,-64.57],[23.94,-79.04]],0x93423e,.56,1.09);
  hedge([[18.24,-64.57],[22.77,-65.46],[22.76,-79.02]],0xb1c643,.75,1.38);
  // Low mounds sit behind the coping, clear of the stairs and all paths.
  // Use the same shrub geometry for the leaf mass, then fit a few clusters to
  // its upper surface. One small instanced batch is enough for both beds.
  const heads=[],shades=[];
  for(const [x,z,width,height] of [
    [-4.13,-47.18,1.36,.84],[-5.12,-47.36,1.17,.75],[-5.96,-47.33,1.42,.94],[-6.97,-47.61,1.18,.76],
    [4.12,-47.19,1.36,.73],[5.01,-47.15,1.24,.93],[5.96,-47.09,1.14,.76],[7.65,-47.03,1.29,.81],
    [-9.53,-50.23,1.21,.78],[-8.56,-50.14,1.35,.84],[8.66,-50.18,1.37,.78],[9.67,-50.14,1.07,.74],
  ]){
    shrub(x,z,width,height,rand()<.5?0x993c50:0x8d393d);
    for(let k=0;k<5;k++){
      const phase=2.4*k+rand()*.76,d=.06+.31*rand();
      for(let j=0;j<6;j++){
        const a=phase+(rand()-.5)*.93,r=d+.12*(rand()-.5);
        const scale=.84+.55*rand();
        const y=yingBedTop+height*(.892-2.3*r*r+.105*rand());
        const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(.44+rand()*.95,Math.PI/2-a,.4*rand(),'YXZ'));
        heads.push(m.scale(v(scale,scale,scale)).setPosition(x+width*r*Math.cos(a),y,z+width*r*Math.sin(a)));
        shades.push(new T.Color(rand()<.6?0xeb477a:0xf884a1).multiplyScalar(.78+.44*rand()));
      }
    }
  }
  putInstances(detail,shrubGeometry(),leafMaterial,matrices,false,true,colors).name='樱顶 · 林下灌丛与两翼花篱';
  const flowers=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x471321});
  return putInstances(detail,fringeHead(),flowers,heads,false,true,shades);
}

// Lower the principal forks and shape the crown as one continuous surface.
// Position and normal buffers are local to the garden. UVs, colours, indices
// and materials still belong to the shared forest. The same profile applies
// to the branches and foliage at both viewing distances.
function gardenForm(source,kind){
  const geo=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes)){
    geo.setAttribute(name,name==='position'||name==='normal'?attribute.clone():attribute);
  }
  geo.setIndex(source.index);
  const {position:p,normal:n}=geo.attributes,normal=v();
  const drop=kind===2?2.1:kind===4?1.55:kind===6?.86:1.35;
  const taper=kind===2?.84:kind===4?.24:.11;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y<=0)continue;
    const t=Math.min(1,y/10.32),u=Math.max(0,(t-.37)/.63),r=1-taper*u*u;
    const dy=1-drop*32*t*(1-t)*(1-2*t)/10.32,dr=t===1?0:-2*taper*u/(.63*10.32);
    p.setXYZ(i,r*x,y-drop*16*t*t*(1-t)*(1-t),r*z);
    // Apply the inverse transpose of the local taper and vertical derivative.
    normal.fromBufferAttribute(n,i);normal.x/=r;normal.z/=r;
    normal.y=(normal.y-dr*(x*normal.x+z*normal.z))/dy;
    normal.normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
  }
  return geo;
}

export function yingGarden(parent,types,world){
  const root=new T.Group(),near=new T.Group(),far=new T.Group(),detail=new T.Group();
  root.name='樱顶 · 庭院绿化';
  root.position.set(YING_SITE.x,YING_SITE.y,YING_SITE.z);
  root.rotation.y=YING_SITE.yaw;
  parent.add(root);root.add(near,far,detail);far.visible=false;
  const random=lcg(7849),batches=new Map();
  for(const [sites,soil] of [[upperTrees,yingBedTop],[terraceTrees,pitSoil]]){
    for(const [x,z,height,spread,kind,tintOverride] of sites){
      if(!batches.has(kind))batches.set(kind,{matrices:[],colors:[]});
      const {matrices,colors}=batches.get(kind),sx=spread/10.32;
      // Along the narrower lower deck the long axes follow the walkway.
      const terrace=sites===terraceTrees,lean=kind===2?.035:terrace?.124:.092;
      const pitch=lean*(2*random()-1),yaw=random()*TAU,axis=Math.round(yaw/Math.PI)*Math.PI;
      const rotation=new T.Euler(terrace?pitch*.42:pitch,terrace?axis+.18*(yaw-axis):yaw,lean*(2*random()-1),'YXZ');
      const depth=terrace?.68+.10*random():.76+.34*random();
      matrices.push(new T.Matrix4().makeRotationFromEuler(rotation)
        .scale(v(sx,height/10.32,sx*depth)).setPosition(x,soil-.035,z));
      const tint=tintOverride?new T.Color(...tintOverride):kind===6?new T.Color(.95,1.14,1.09):
        kind===2?new T.Color(.44,.54,.68):kind===4?new T.Color(.73,.83,.67):new T.Color(.73,.79,.84);
      colors.push(tint.multiplyScalar(.88+random()*.27));
    }
  }
  for(const [kind,{matrices,colors}] of batches){
    for(const group of [near,far]){
      for(const [index,part] of types(kind,group===far).entries()){
        const mesh=putInstances(group,gardenForm(part.geometry,kind),part.material,matrices,group===near,true,index?colors:null);
        mesh.name=index?'樱顶 · 乔木树冠':'樱顶 · 乔木枝干';
      }
    }
  }
  squarePits(detail);
  soilSurfaces(detail);
  const fringe=underplanting(detail,types(0,false)[1].material);
  fringe.name='樱顶 · 阶前红檵木';
  const center=v(0,yingBedTop,-49).applyQuaternion(root.quaternion).add(root.position);
  world.visualUpdates?.push(({position})=>{
    const d2=position.distanceToSquared(center);
    root.visible=d2<410**2;
    near.visible=detail.visible=d2<145**2;
    fringe.visible=d2<40**2;
    far.visible=!near.visible;
  });
  return root;
}
