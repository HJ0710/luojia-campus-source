import * as T from 'three';
import {box,cyl,mesh,canvasTexture,lcg,v,std,group,flatten,copyMany,putInstances} from './core.js';
import {GATE,uvToWorld,orient} from './geo.js';
import {makeCycleRack} from './campus/mobility.js';
const {hypot,abs,min,max,sin,cos,floor,PI}=Math;
const mainNames=new Set(['自强大道','求是大道','学府路','汉林西路','学府东路','桂园一路','行政路','星湖路','文体路','科技路','人文路','求是一路','求是二路','桂园路','珞珈山路','茶港路','环山北路','环山南路','东湖南路','弘毅大道','松园中路','八一路','珞喻路','玉兰路','樱花大道']);
const mainRoad=(name,width,minor)=>!minor&&width>=4.65&&mainNames.has(name);

// Index the same carriageways used for road markings. Short segments share
// cells at intersections, so turning never requires snapping to a new road.
export function makeRoadTest(roads){
  const cells=new Map(),cell=x=>floor(x/32),key=(i,j)=>i+256*j;
  for(const [,name,width,minor,,points] of roads){
    if(!mainRoad(name,width,minor))continue;
    const r=width/2-.8; // Keep the wheels inside the road even when turning.
    for(let k=2;k<points.length;k+=2){
      const x=points[k-2],z=points[k-1],u=points[k],w=points[k+1];
      const dx=u-x,dz=w-z,len2=dx*dx+dz*dz;
      if(!len2)continue;
      const segment={x,z,dx,dz,len2,r2:r*r};
      for(let i=cell(min(x,u)-r);i<=cell(max(x,u)+r);i++){
        for(let j=cell(min(z,w)-r);j<=cell(max(z,w)+r);j++){
          const id=key(i,j);
          if(!cells.has(id))cells.set(id,[]);
          cells.get(id).push(segment)
        }
      }
    }
  }
  return (x,z)=>cells.get(key(cell(x),cell(z)))?.some(s=>{
    const u=x-s.x,w=z-s.z,t=max(0,min(1,(u*s.dx+w*s.dz)/s.len2));
    return (u-t*s.dx)**2+(w-t*s.dz)**2<=s.r2
  })??false
}
function among(a,b,k){return a+(b-a)*k}
function measured(list){
  const p=[];let arc=0;
  for(let i=0;i<list.length;i+=2){
    if(i)arc+=hypot(list[i]-list[i-2],list[i+1]-list[i-1]);
    p.push([list[i],list[i+1],arc])
  }
  function at(d){
    d=max(.0001,min(arc-.0001,d));
    let i=1;while(i<p.length-1&&p[i][2]<d)i++;
    const a=p[i-1],b=p[i],k=(d-a[2])/max(.00001,b[2]-a[2]);
    return [among(a[0],b[0],k),among(a[1],b[1],k)]
  }
  function axis(d,r=0){
    const a=at(d),b=at(d-.84),c=at(d+.84),yaw=Math.atan2(c[0]-b[0],c[1]-b[1]);
    return [a[0]+r*cos(yaw),a[1]-r*sin(yaw),yaw]
  }
  return {arc,at,axis}
}
function roadPaint(scene,world){
  const {ground,atlas}=world;
  const white=new T.Color(0xe2ded2),yellow=new T.Color(0xe3b953),zebra=new T.Color(0xf7f5eb);
  const batches=new Map(),posts=[],shrubs=[],signs=[],shown=new Set(),rnd=lcg(12363);
  const mat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.85,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-7});
  function mark(x,z,yaw,width,len,col){
    const id=floor((x+970)/240)+floor((z+1920)/240)*20;
    if(!batches.has(id))batches.set(id,{p:[],c:[],indices:[],x,z});
    const {p,c,indices}=batches.get(id),s=sin(yaw),b=cos(yaw),n=p.length/3;
    const rows=Math.max(Math.ceil(len/1.3),1);
    for(let j=0;j<=rows;j++){
      const v=(j/rows-.5)*len;
      for(const u of [-.5*width,.5*width]){
        const xx=x+b*u+s*v,zz=z-s*u+b*v;
        p.push(xx,ground(xx,zz)+.019,zz);c.push(col.r,col.g,col.b)
      }
      if(j<rows){const k=n+j*2;indices.push(k,k+2,k+1,k+2,k+3,k+1)}
    }
  }
  const surface={};
  for(const [x,z,yaw,width] of atlas.crossings){
    if(!(-426<x&&x<1580&&z>-1450&&z<950))continue;
    ground(x,z,surface);if(!['asphalt','service','edge'].includes(surface.name))continue;
    const s=sin(yaw),b=cos(yaw),n=max(4,Math.floor(width/.81)),pitch=(width-.34)/n;
    for(let j=0;j<n;j++){
      const u=(j+.5-n*.5)*pitch;
      mark(x+b*u,z-s*u,yaw,pitch*.55,min(width*.44,3.42),zebra)
    }
  }
  for(const [id,name,width,minor,one,list] of atlas.roads){
    if(!mainRoad(name,width,minor))continue;
    const {arc,axis}=measured(list);
    if(arc<13)continue;
    const inter=atlas.junctions.filter(([x,z])=>abs(x-list[0])<arc+10&&abs(z-list[1])<arc+10);
    const crossings=atlas.crossings.filter(([x,z])=>abs(x-list[0])<arc+10&&abs(z-list[1])<arc+10);
    const busy=(x,z,r=0)=>inter.some(q=>(x-q[0])**2+(z-q[1])**2<(q[2]*.53+1.51+r)**2)||crossings.some(q=>(x-q[0])**2+(z-q[1])**2<(3.35+r)**2);
    const hasStripe=name!=='樱花大道'&&width>=5.5;
    const border=width>6.25&&name!=='樱花大道';
    if(hasStripe)for(let d=3;d<arc-1.55;d+=6.25){
      const [x,z,yaw]=axis(d);if(busy(x,z))continue;
      if(!(-586<x&&x<1780&&z>-1490&&z<1015))continue;
      if(width>9.06){
        for(const s of [-1,1]){const [xx,zz]=axis(d,s*width/6);mark(xx,zz,yaw,.13,2.74,white)}
      }else mark(x,z,yaw,.115,2.84,one?white:yellow)
    }
    if(border)for(const s of [-1,1])for(let d=1;d<arc-.8;d+=1.89){
      const [x,z,a]=axis(d,s*(width/2-.23));
      if(busy(x,z,-.35))continue;
      ground(x,z,surface);if(surface.name!=='asphalt')continue;
      mark(x,z,a,.084,1.94,white)
    }
    if(arc<24)continue;
    for(const s of [-1,1]){
      if(one&&name==='自强大道'&&s===-1)continue;
      for(let d=s>0?6.67:17.46;d<arc-3;d+=name==='樱花大道'?22.8:30.8){
        const [x,z,yaw]=axis(d,s*(width/2+1.12));
        if(busy(x,z,.31)||!world.nav.at(x,z)||x<-449||x>1590||z<-1358||z>954)continue;
        const y=ground(x,z,surface);if(surface.name==='asphalt'||surface.name==='lake')continue;
        if(name==='樱花大道'&&x>419&&x<638&&s<0)continue;
        posts.push([x,z,yaw-PI*.5*s,y-.06]);
        if(d>12&&!shown.has(name)&&(-320<x&&x<1020&&z>-1137&&z<857)){
          shown.add(name);signs.push([name,x,z,yaw+(s===1?PI:0),y])
        }
      }
    }
    if(name==='自强大道'&&id!==1445855809&&arc>30){
      for(let d=2.68;d<arc-3;d+=.91){
        const [x,z,yaw]=axis(d,-(width*.5+.88));
        const y=ground(x,z,surface);
        if(!['woodland','grass','bed'].includes(surface.name)||busy(x,z,-1))continue;
        shrubs.push([x,z,yaw,y,.83+rnd()*.156])
      }
    }
  }
  for(const b of batches.values()){
    const g=new T.BufferGeometry();g.setIndex(b.indices);
    g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));g.computeVertexNormals();
    const obj=mesh(scene,g,mat,0,0,0,false);obj.name='校园道路标线';
    world.visualUpdates.push(camera=>obj.visible=(camera.position.x-b.x)**2+(camera.position.z-b.z)**2<580**2)
  }
  return {posts,shrubs,signs}
}
function fixtures(scene,world,items){
  const {posts,shrubs,signs}=items,metal=std(0x385453,{roughness:.67,metalness:.4}),trim=std(0x9c8760,{metalness:.6}),opal=std(0xf8f3d9),dark=std(0x283d3d);
  const lamp=new T.Group();
  cyl(lamp,metal,0,.31,0,.125,.62,10,.181);
  cyl(lamp,metal,0,2.5,0,.049,4.59,9,.095);
  for(const y of [.54,3.94,4.52])cyl(lamp,trim,0,y,0,y<1?.156:.082,.088,10);
  box(lamp,metal,0,4.01,.326,.071,.066,.81);
  const line=box(lamp,dark,0,3.76,.245,.056,.636,.065);line.rotation.x=.81;
  for(const [z,ht] of [[0,4.87],[.67,4.37]]){
    cyl(lamp,dark,0,ht-.174,z,.143,.19,10,.06);
    mesh(lamp,new T.SphereGeometry(.224,9,6),opal,0,ht,z)
  }
  flatten(lamp);
  const zones=new Map();
  for(const t of posts){
    const cell=floor(t[0]/400)+floor(t[1]/400)*12;
    if(!zones.has(cell))zones.set(cell,[]);zones.get(cell).push(t)
  }
  for(const lists of zones.values()){
    const a=group(scene);copyMany(a,lamp,lists);
    const [x,z]=lists[0];
    world.visualUpdates.push(c=>a.visible=hypot(c.position.x-x,c.position.z-z)<630)
  }
  const labelTex=canvasTexture(1024,1024,(c,W,H)=>{
    c.textBaseline='middle';c.textAlign='center';
    signs.forEach(([text],i)=>{
      const x=i%2*512,y=floor(i/2)*83;
      c.fillStyle='#195561';c.fillRect(x,y,512,83);
      c.strokeStyle='#f0eddc';c.lineWidth=2;c.strokeRect(x+5,y+5,502,73);
      c.font='bold 44px "Microsoft YaHei",sans-serif';c.fillStyle='#f4f3dd';
      c.fillText(text.split('').join(' '),x+256,y+41,444)
    })
  });
  const label=std(0xffffff,{map:labelTex,roughness:.7}),all=group(scene);
  for(let i=0;i<signs.length;i++){
    const [t,x,z,yaw,y]=signs[i],p=group(all,x,y-.05,z);p.rotation.y=yaw;
    cyl(p,dark,.11,1.29,1.46,.045,2.67,8);
    box(p,metal,.11,2.39,1.46,2.117,.351,.051);
    for(const s of [-1,1]){
      const g=new T.PlaneGeometry(2.10,.341),uv=g.attributes.uv;
      for(let k=0;k<uv.count;k++)uv.setXY(k,(i%2*512+uv.getX(k)*510+1)/1024,1-(floor(i/2)*83+82-81*uv.getY(k))/1024);
      mesh(p,g,label,.11,2.39,1.46+s*.031,false).rotation.y=s>0?0:PI
    }
  }
  flatten(all);
  if(shrubs.length){
    const geo=new T.IcosahedronGeometry(1,1);
    const pos=geo.attributes.position,r=lcg(653);
    for(let i=0;i<pos.count;i++){
      const f=.13*sin(pos.getX(i)*15+pos.getZ(i)*7)*cos(11*pos.getY(i));
      pos.setXYZ(i,pos.getX(i)*(.75+f),pos.getY(i)*(.55+f)+.385,pos.getZ(i)*(.86+f))
    }
    geo.computeVertexNormals();const material=new T.MeshLambertMaterial({color:0xffffff});
    const mats=shrubs.map(([x,z,a,y,s])=>new T.Matrix4().makeRotationY(a).scale(v(s,s,s)).setPosition(x,y,z));
    const hues=shrubs.map(([x,z])=>new T.Color(Math.sin(.2*z+.03*x)>.3?0x6b8d3d:0x43692c).multiplyScalar(.73+r()*.55));
    putInstances(scene,geo,material,mats,true,true,hues)
  }
}
export function registerBikes(world){
  const locations=[];
  function add(a,u,w,yaw=0){
    const [x,z]=uvToWorld(a,u,w);
    const placement={x,z,yaw:a.yaw+yaw,y:world.ground(x,z)+.025};
    locations.push(placement);
    world.place(placement,[[-2.42,2.42,-.5,1.36]],null,6)
  }
  for(const q of world.structures){
    const a=q.a;
    if(q.name==='信息科学分馆')for(const u of [26,31.45,-27,-32.5])add(a,u,26.8);
    if(q.name==='文理学部第五教学楼')for(const u of [-20,-14.5,14.5,20])add(a,u,12.3);
    if(q.name==='图书馆总馆')for(const u of [-31,-36.6,32,37.6])add(a,u,8.3);
    if(q.name==='竹园体育馆')for(const u of [-24,-18.5,20])add(a,u,18.75)
  }
  world.rackLocations=locations;
}
function bikes(scene,world){
  const racks=Array.from({length:3},(_,i)=>makeCycleRack({seed:55+239*i,count:6,low:true}));
  const pos=world.rackLocations.map((location,i)=>{
    const ob=orient(racks[i%racks.length].clone(),location);
    scene.add(ob);
    return ob;
  });
  world.visualUpdates.push(c=>{for(const ob of pos)ob.visible=ob.position.distanceToSquared(c.position)<125**2})
}
export function streets(scene,world){
  const items=roadPaint(scene,world);fixtures(scene,world,items);bikes(scene,world)
}
