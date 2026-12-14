import * as T from 'three';
import {lcg,canvasTexture} from '../core.js';
import {uvToWorld} from '../geo.js';
const {sin,cos,PI,hypot,min,max,sqrt}=Math;
const TAU=PI*2;

// Arc length along two straights and two semicircles. Positive distance
// runs counter-clockwise in an east / south coordinate system.
export function onTrack(L,r,d){
  const loop=4*L+TAU*r;
  let s=((d%loop)+loop)%loop;
  if(s<2*L)return [r,L-s,0,-1];
  s-=2*L;
  if(s<PI*r){const t=s/r;return [r*cos(t),-L-r*sin(t),-sin(t),-cos(t)]}
  s-=PI*r;
  if(s<2*L)return [-r,s-L,0,1];
  const t=(s-2*L)/r;
  return [-r*cos(t),L+r*sin(t),sin(t),cos(t)]
}

// A plant interval with constant backwards speed keeps the sole planted on
// the track. The swing leg tucks under the body, then extends for contact.
export function ankle(t,stride){
  const a=.14*stride;
  if(t<.31){
    const heel=max(0,(t-.16)/.15)**2;
    return [a-t*stride,.084+.082*heel,.08*max(0,1-t/.07)-.54*heel]
  }
  const keys=[
    [.31,-.17*stride,.166,-.54],[.445,-.554,.375,-1.12],
    [.565,-.468,.48,-1.29],[.71,-.118,.353,-.94],[.837,.247,.186,-.23],
    [.933,a+.063,.109,.12],[1,a,.084,.08],[1.08,a-.08*stride,.084,0]
  ];
  let j=0;while(keys[j+1][0]<t)j++;
  const p=j?keys[j-1]:[.24,-.1*stride,.107,-.154],q=keys[j],r=keys[j+1],s=keys[j+2];
  const len=r[0]-q[0],v=(t-q[0])/len,w=1-v;
  const value=i=>w*w*(1+2*v)*q[i]+v*v*(1+2*w)*r[i]+
    len*v*w*(w*(r[i]-p[i])/(r[0]-p[0])-v*(s[i]-q[i])/(s[0]-q[0]));
  return [value(1),value(2),value(3)]
}
const col=[0xd0784c,0xe4ae87,0xf4c4a3,0xe7b58c,0xc59271,0xb8795e];
const tops=[0x073455,0xefe8ce,0xc1372c,0x3d6272,0x53b69b,0xe7aa38,0xb6c2cc,0x8a8db4,0xf9f6e9,0x2956a7,0xef6644,0x252f3c,0xe8868b];
const kits=[0x182239,0x252730,0x384559,0x283f49,0x27262a,0x564952];
const shoes=[0xf7f3e4,0x7bd3c5,0xf58a48,0xcfd4cc,0x364a6a,0xf2ea95,0xdaeff9];
const hair=0x201c20,cream=0xeee9da,nickel=0xd1cfcc;
export function runners(scene,world,time,sky,small){
  const group=new T.Group();group.name='校园慢跑';scene.add(group);
  const lod=small?8:10;
  const shell=profile=>new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),lod);
  const solid=new T.MeshStandardMaterial({roughness:.87});
  const rad=canvasTexture(48,48,(g,w,h)=>{
    const b=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    b.addColorStop(0,'#181018aa');b.addColorStop(.53,'#18101877');b.addColorStop(1,'#18101800');
    g.fillStyle=b;g.fillRect(0,0,w,h)
  });
  const shade=new T.MeshBasicMaterial({map:rad,transparent:true,opacity:.64,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1});
  const meshes=[],tints=new Map();
  function batch(g,cap,mat=solid){
    const b=new T.InstancedMesh(g,mat,cap);b.frustumCulled=false;
    b.count=0;b.receiveShadow=mat===solid;b.castShadow=false;
    b.setColorAt(0,new T.Color());
    b.instanceMatrix.setUsage(T.DynamicDrawUsage);b.instanceColor.setUsage(T.DynamicDrawUsage);
    group.add(b);meshes.push(b);return b
  }
  const sphere=batch(new T.SphereGeometry(1,lod,small?6:7),736);
  const leg=batch(shell([[-.035,.2],[0,.82],[.25,1],[.57,.853],[.94,.63],[1.08,.21]]),56);
  const shin=batch(shell([[-.045,.37],[.045,.88],[.32,1],[.68,.61],[.99,.51],[1.04,.13]]),164);
  const jersey=batch(shell([[0,.42],[.018,.926],[.075,1],[.33,.898],[.75,1.045],[.94,1.04],[1.02,.60],[1.04,.31]]),28);
  const cloth=batch(shell([[-.04,.19],[.03,.93],[.36,1],[.96,.94],[1,.95],[1.002,.54]]),220);
  const shadow=batch(new T.PlaneGeometry(1,1).rotateX(-Math.PI*.5),64,shade);
  const pos=new T.Vector3(),sz=new T.Vector3(),quat=new T.Quaternion(),m=new T.Matrix4(),local=new T.Matrix4();
  const axis=new T.Vector3(0,1,0),unitX=new T.Vector3(1,0,0),dir=new T.Vector3();
  const root=new T.Matrix4();
  function put(b,color){
    if(b.count>=b.instanceMatrix.count)return;
    m.multiplyMatrices(root,local.compose(pos,quat,sz));
    let c=tints.get(color);if(!c){c=new T.Color(color);tints.set(color,c)}
    b.setMatrixAt(b.count,m);b.setColorAt(b.count++,c)
  }
  // Model-space axes: x lateral, y vertical, z along the lane.
  function oval(color,x,y,z,w,h,d,bend=0){
    pos.set(x,y,z);sz.set(w,h,d);quat.setFromAxisAngle(unitX,bend);put(sphere,color)
  }
  function span(b,color,x,y,z,u,v,w,r,depth=r){
    pos.set(x,y,z);dir.set(u-x,v-y,w-z);
    sz.set(r,dir.length(),depth);quat.setFromUnitVectors(axis,dir.normalize());put(b,color)
  }
  const squads=[];
  let seed=0;
  for(const [key,[x,z,yaw,y,L,R,lanes]] of Object.entries(world.fields)){
    const rng=lcg(7621+(++seed)*101);
    const team={x,y,z,yaw,L,R,people:[]};
    const count=key==='bamboo'?10:key==='september'?12:5;
    for(let i=0;i<count;i++){
      const radius=R+(.5+[0,1,0,3,5,1,2,0,1,5,6,0][i])*1.22;
      const full=4*L+TAU*radius;
      const scale=.938+rng()*.106;
      const speed=(2.62+rng()*1.12)*scale;
      const period=.73-.047*(speed-2.6)+.021*(rng()-.5);
      const slot=[.025,.03,.158,.264,.327,.509,.502,.62,.785,.877,.899,.954][i];
      team.people.push({radius,scale,offset:full*slot+(seed===2?8:0),speed,period,
        start:rng(),top:tops[(i+seed+1)%tops.length],socks:rng()<.73?cream:kits[i%6],
        skin:col[(i+seed)%6],bottom:kits[(i+3*seed)%6],trainer:shoes[(i+seed)%7],
        cap:i%3===0,bun:i%3===1,sleeve:i%4!==1,slim:rng()>.48})
    }
    squads.push(team)
  }
  function pose(athlete,t,detail){
    const {scale,speed,period,start,top,skin,bottom,socks,trainer,cap,bun,sleeve,slim}=athlete;
    const p=(start+t/period)%1,phase=TAU*p,stride=min(2.38,speed*period/scale);
    const hip=.894-.036*cos((p-.145)*TAU*2),sway=.013*sin(phase);
    const shoulder=hip+.495,head=hip+.704,lean=.077;
    const chest=slim?.178:.198;
    oval(bottom,0,hip+.018,0,.162,.125,.13);
    span(jersey,top,0,hip+.024,0,sway,shoulder,lean,chest,.135);
    span(cloth,skin,sway,shoulder-.014,lean,sway,head-.097,lean+.025,.061);
    oval(skin,sway,head,lean+.033,.092,.125,.11,-.08);
    oval(hair,sway,head+.034,lean-.005,.097,.105,.109);
    if(bun)oval(hair,sway,head+.058,lean-.11,.064,.066,.063);
    if(cap){
      oval(cream,sway,head+.086,lean+.018,.109,.07,.128);
      oval(cream,sway,head+.066,lean+.136,.102,.012,.083,.09)
    }
    if(detail){
      oval(hair,sway,head+.088,lean+.072,.092,.044,.063,.26);
      oval(skin,sway,head-.021,lean+.14,.016,.024,.014,.17);
      oval(top,sway,shoulder-.002,lean,.087,.032,.092,.13);
      oval(nickel,sway-.092,shoulder-.128,lean+.102,.027,.012,.011,.2);
      oval(bottom,0,hip+.021,0,.167,.041,.141)
    }
    for(const side of [1,-1]){
      const u=(p+(side<0?.5:0))%1;
      const [az,ay,incline]=ankle(u,stride);
      const y=ay-hip;
      const dist=hypot(y,az),along=(.443**2-.435**2+dist**2)/max(.001,2*dist);
      const gap=sqrt(max(0,.443**2-along**2));
      const kz=(az*along-y*gap)/dist,ky=hip+(y*along+az*gap)/dist;
      const x=side*.086,xx=x*.76;
      span(leg,skin,x*.67+xx*.33,.67*hip+.33*ky,kz*.33,xx,ky,kz,.077);
      span(cloth,bottom,x,hip+.048,0,(x+xx)*.5,hip+(ky-hip)*.57,kz*.57,.105);
      span(shin,skin,xx,ky,kz,xx,ay,az,.062);
      span(cloth,socks,xx,ay+.29*(ky-ay),az+.29*(kz-az),xx,ay-.008,az,.038);
      const ty=ay+.072*sin(incline)-.029;
      const tz=az+.072*cos(incline);
      oval(trainer,xx,ty,tz,.058,.055,.139,-incline);
      if(detail){
        oval(cream,xx,ty-.031*cos(incline),tz+.031*sin(incline),.059,.027,.143,-incline);
        oval(skin,xx,ky,kz,.064,.068,.061)
      }
      // Shoulders counter-rotate relative to the pelvis.
      const swing=cos((u-.385)*TAU),sx=sway+chest*side*.968;
      const sy=shoulder-.026,sz=lean+swing*.048-.009;
      const ex=side*(chest+.047),ey=sy-.295*cos(.53*swing),ez=sz+.295*sin(.53*swing-.057);
      const wx=side*(chest-.026-.029*swing),wy=ey+.263*sin(.36+.635*swing),wz=ez+.263*cos(.36+.635*swing);
      span(shin,skin,sx,sy,sz,ex,ey,ez,.061);
      if(sleeve)span(cloth,top,sx,sy+.012,sz,(sx+ex)*.5,(sy+ey)*.5,(sz+ez)*.5,.077);
      oval(sleeve?top:skin,sx,sy,sz,.068,.067,.067);
      span(shin,skin,ex,ey,ez,wx,wy,wz,.047);
      oval(skin,wx,wy+.024,wz+.018,.038,.055,.04,-.03);
      if(detail){
        oval(skin,ex,ey,ez,.044,.046,.047);
        oval(skin,sway+.088*side,head-.002,lean+.014,.014,.032,.019);
        oval(hair,sway+.037*side,head+.009,lean+.131,.012,.005,.006);
        if(side===1)span(cloth,hair,wx,wy,wz,wx*.9+ex*.1,wy*.9+ey*.1,wz*.9+ez*.1,.033);
        if(ay<.255){
          pos.set(xx,.012,az);szShadow(.31,.51);put(shadow,0xffffff)
        }
      }
    }
  }
  function szShadow(x,z){sz.set(x,1,z);quat.identity()}
  const eye=new T.Vector3(),prev=new T.Vector3(0,-90,0);
  let last=-1;
  world.visualUpdates.push((camera,force)=>{
    const p=camera.position,t=time.value;
    if(!force&&t===last&&p.distanceToSquared(prev)<.12)return;
    last=t;prev.copy(p);
    for(const b of meshes)b.count=0;
    for(const a of squads){
      if((p.x-a.x)**2+(p.z-a.z)**2+(p.y-a.y)**2>340**2)continue;
      const C=cos(a.yaw),S=sin(a.yaw);
      for(const person of a.people){
        const {radius,speed,offset,scale}=person;
        const [u,v,du,dv]=onTrack(a.L,radius,t*speed+offset);
        const [x,z]=uvToWorld(a,u,v),fx=du*C+dv*S,fz=-du*S+dv*C;
        const y=a.y+.061;
        const d=eye.set(x,y+.94,z).distanceToSquared(p);
        if(d>240**2||d<.51**2)continue;
        const sun=sky.sunDir.value;
        const f=1/max(sun.y,.38),length=.88*f;
        root.makeTranslation(x,y+.015,z);
        pos.set(-sun.x*length,0,-sun.z*length);
        quat.setFromAxisAngle(axis,Math.atan2(sun.x,sun.z));
        sz.set(.89,1,.62+2.05*length*hypot(sun.x,sun.z));put(shadow,0xffffff);
        root.set(fz*scale,0,fx*scale,x,0,scale,0,y,-fx*scale,0,fz*scale,z,0,0,0,1);
        pose(person,t,d<(small?30:52)**2)
      }
    }
    for(const b of meshes){
      b.visible=b.count>0;
      if(!b.visible)continue;
      b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true
    }
  });
}
