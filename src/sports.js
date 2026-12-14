import {isGuiyuanCourt,normalizePitch,registerGuiyuan,guiyuanAxis,guiyuanFront,guiyuanFlights,guiyuanStairs,guiyuanWall,guiyuanLanding,guiyuanBank} from './guiyuan.js';
import * as T from 'three';
import {box,cyl,mesh,v,std,canvasTexture,group,lcg,flatten,copyMany,TAU} from './core.js';
import {uvToWorld,localXY,orient} from './geo.js';
import {guiyuanGreen,guiyuanFacing} from './campus/guiyuan-green.js';
import {paintTurf,width as turfWidth,height as turfHeight} from './turf-paint.js';
export {prepareTurf} from './turf.js';

const {sin,cos,abs,hypot,min,max,PI}=Math;
const offset=(n)=>({polygonOffset:true,polygonOffsetFactor:-n*.5,polygonOffsetUnits:-n});
const rubber=(color,map,depth=1)=>new T.MeshStandardMaterial({map,color,side:T.DoubleSide,roughness:.98,...offset(depth)});
function plane(parent,mat,x,y,z,w,d,repeat=0){
  const geo=new T.PlaneGeometry(w,d).rotateX(-PI/2);
  if(repeat){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/repeat,uv.getY(i)*d/repeat)
  }
  return mesh(parent,geo,mat,x,y,z,false)
}
function stadiumRing(parent,mat,inner,outer,L,y,segments=60){
  const p=[],uv=[],indices=[];
  for(const sign of [-1,1])for(let k=0;k<=segments;k++){
    const a=(k/segments+(sign<0?1:0))*PI;
    for(const r of [inner,outer]){
      const x=r*cos(a),z=L*sign+r*sin(a);
      p.push(x,y,z);uv.push(x/4,z/4)
    }
  }
  const n=p.length/3;
  for(let i=0;i<n;i+=2){const j=(i+2)%n;indices.push(i,j,i+1,i+1,j,j+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  mesh(parent,g,mat,0,0,0,false)
}
function trackBase(root,mat,r,L,y){
  const g=new T.Shape();
  g.moveTo(-r,-L);g.lineTo(-r,L);g.absarc(0,L,r,PI,0,true);
  g.lineTo(r,-L);g.absarc(0,-L,r,0,PI,true);g.closePath();
  const geo=new T.ShapeGeometry(g,40).rotateX(-PI/2);
  const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/4,uv.getY(i)/4);
  mesh(root,geo,mat,0,y,0,false)
}
function turfTexture(natural,pixels,small){
  // CanvasTexture stays compatible with the explicit lite-mode resampling pass.
  if(!pixels||small)return canvasTexture(turfWidth,turfHeight,ctx=>{
    const image=pixels?new ImageData(new Uint8ClampedArray(pixels.buffer,pixels.byteOffset,pixels.byteLength),turfWidth,turfHeight):paintTurf(ctx,natural);
    ctx.putImageData(image,0,0);
  });
  const map=new T.DataTexture(pixels,turfWidth,turfHeight);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.flipY=true;map.needsUpdate=true;
  return map;
}
function goalKit(){
  const parent=new T.Group(),white=std(0xe9eeee,{metalness:.3});
  const net=canvasTexture(256,256,c=>{
    c.fillStyle='#e8e7dc';
    for(let j=0;j<256;j+=32){c.fillRect(j,0,1.94,256);c.fillRect(0,j,256,1.94)}
  });
  const meshMat=new T.MeshLambertMaterial({color:0xf3f1ec,map:net,side:T.DoubleSide,transparent:true,opacity:.66,depthWrite:false});
  function cloth(x,y,z,w,h,rx=0,ry=0){
    const g=new T.PlaneGeometry(w,h);const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w,uv.getY(i)*h);
    const o=mesh(parent,g,meshMat,x,y,z,false);o.rotation.set(rx,ry,0)
  }
  for(const d of [-1,1]){
    cyl(parent,white,d*3.66,1.25,0,.058,2.5,10);
    cyl(parent,white,d*3.66,1.25,1.51,.035,2.5,8);
    cyl(parent,white,d*3.66,2.47,.755,.035,1.51,8).rotation.x=PI/2;
    cyl(parent,white,d*3.66,.085,.755,.045,1.51,8).rotation.x=PI/2;
    cloth(d*3.66,1.25,.755,1.51,2.44,0,PI/2)
  }
  cloth(0,2.47,.755,7.32,1.51,PI/2);cloth(0,1.245,1.51,7.32,2.44);
  for(const [z,y] of [[0,2.47],[1.51,.065],[1.51,2.47]])cyl(parent,white,0,y,z,y>2?.058:.033,7.4,10).rotation.z=PI/2;
  return flatten(parent)
}
function numberMarks(){
  const tex=canvasTexture(1024,240,c=>{
    c.fillStyle='#f7f6ef';c.font='italic 700 166px Arial';c.textAlign='center';c.textBaseline='middle';
    for(let i=0;i<8;i++)c.fillText(String(i+1),64+i*128,120,100)
  });
  return new T.MeshBasicMaterial({color:0xf6e8db,map:tex,side:T.DoubleSide,alphaTest:.4,...offset(6)})
}
function stadium(scene,key,field,palette,world){
  const [x,z,yaw,y,L,R,lanes]=field,a={x,z,yaw,y},outside=R+1.22*lanes;
  const block=group(scene);block.name=key;const b=group(block),paint=palette.line;
  trackBase(b,palette.border,outside+.58,L,.016);
  trackBase(b,palette.rubber,outside,L,.023);
  const wide=key==='september',second=key==='bamboo',short=key==='osmanthus';
  const w=short?68.4:wide?71.2:69.9,d=short?98.36:wide?110.5:107.2;
  plane(b,wide?palette.grass:palette.turf,0,.046,0,w,d);
  // Both aprons on Jiuyier are trapezoidal sand pits. Information campus
  // instead has two basketball courts inside the curves.
  if(wide||key==='engineering'){
    for(const s of [-1,1]){
      const g=new T.Shape();
      g.moveTo(s*1.7,-55.9);g.lineTo(s*25.1,-55.9);g.lineTo(s*6.6,-72.2);g.lineTo(s*2.1,-71.3);g.closePath();
      const geo=new T.ShapeGeometry(g).rotateX(-PI/2);mesh(b,geo,palette.sand,0,.048,0,false)
    }
    plane(b,palette.blue,0,.042,-58.65,7.45,4.81);
    box(b,palette.pad,0,.365,-58.65,6.4,.65,4.52);
  }
  for(let j=0;j<=lanes;j++){
    const rad=R+j*1.22;
    stadiumRing(b,paint,rad-.052,rad+.052,L,.054,76)
  }
  for(const s of [-1,1]){
    const cx=s*(R+(outside-R)*.5);
    for(const f of [-1,1])plane(b,paint,cx,.059,f*L,outside-R,.096);
    const labels=plane(b,palette.digits,cx,.068,s*(L-1.37),outside-R,2.24);
    labels.rotation.y=s<0?PI:0;
    for(let j=0;j<lanes;j++){
      const rad=R+(j+.5)*1.22;
      const off=(s===1?0:PI)-j*1.22*TAU/rad;
      const px=rad*cos(off),pz=rad*sin(off)-s*L;
      const stripe=plane(b,paint,px,.059,pz,1.19,.089);stripe.rotation.y=-off;
      for(let k=0;k<4;k++){
        plane(b,k%2?palette.yellow:palette.stripe,s*rad,.059,-25.2+k*15+.56*(j%3),.46,.16);
      }
    }
  }
  // White recessed drainage channel along the inner curb.
  stadiumRing(b,palette.drain,R-.24,R-.04,L,.049,76);
  for(const s of [-1,1]){
    const end=s*(52.5*d/108);
    const goal=palette.goals.clone();goal.position.set(0,.05,end);goal.rotation.y=s>0?0:PI;block.add(goal);
    world.visualUpdates.push(cam=>goal.visible=Math.hypot(x-cam.position.x,z-cam.position.z)<296)
  }
  flatten(b);
  orient(block,a);
  if(wide||second){
    const light=group(block),mast=std(0xcfcfc9,{metalness:.36}),frame=std(0x383f43,{metalness:.35}),faces=std(0xeef2ed);
    for(const s of [-1,1])for(const q of [-1,1]){
      const dx=s*(second?49.8:59.8),dz=q*(second?84.9:55.5);
      const [wx,wz]=uvToWorld(a,dx,dz);
      const mastGroup=group(light,dx,world.ground(wx,wz)-y-.17,dz);
      mastGroup.rotation.y=Math.atan2(-dx,-dz);
      const ht=second?18.65:19.35;
      cyl(mastGroup,frame,0,.52,0,.31,1.24,10,.39);
      cyl(mastGroup,mast,0,ht*.5,0,.111,ht,10,.257);
      for(const level of [2,ht-.78,ht-1.48])cyl(mastGroup,frame,0,level,0,level===2?.25:.155,.106,10);
      for(let j=0;j<2;j++){
        box(mastGroup,frame,0,ht+j*.65,0,3.68,.081,.139);
        for(let i=0;i<6;i++){
          const lamp=group(mastGroup,(i-2.5)*.60,ht+j*.65,.204);
          lamp.rotation.x=.42+j*.23;
          box(lamp,frame,0,0,0,.526,.43,.19);
          box(lamp,faces,0,0,.106,.459,.362,.036)
        }
      }
    }
    flatten(light)
  }
}

function courtTexture(sport,graded){
  // A texel spans five centimetres on the six aligned 9 x 18 m courts.
  if(graded)return canvasTexture(180,360,(c,w,h)=>{
    c.fillStyle='#c47760';c.fillRect(0,0,w,h);
    c.fillStyle='#f2ede3';
    for(const x of [0,w-1])c.fillRect(x,0,1,h);
    for(const y of [0,h/3,h/2-.5,h*2/3-1,h-1])c.fillRect(0,y,w,1);
  });
  const isBasket=sport==='basketball',isTennis=sport==='tennis',isVolley=sport==='volleyball';
  const isFoot=sport==='soccer';
  return canvasTexture(384,704,(c,w,h)=>{
    const col=isTennis?'#628e8e':isBasket?'#598c7e':isFoot?'#719557':isVolley?'#c47760':'#588976';
    c.fillStyle=col;c.fillRect(0,0,w,h);
    c.strokeStyle='#f2ede3';c.lineWidth=3;
    c.strokeRect(5,5,w-10,h-10);
    c.beginPath();c.moveTo(5,h/2);c.lineTo(w-5,h/2);c.stroke();
    const arc=(x,y,r,a=0,b=TAU)=>{c.beginPath();c.arc(x,y,r,a,b);c.stroke()};
    if(isBasket){
      arc(w/2,h/2,45);
      for(let i=0;i<2;i++){
        c.save();if(i){c.translate(w,h);c.rotate(PI)}
        c.fillStyle='#ad604f';c.fillRect(w/2-60,7,120,144);c.strokeRect(w/2-60,6,120,145);
        arc(w/2,151,44);arc(w/2,45,167,.17,PI-.17);
        for(const s of [-1,1]){c.beginPath();c.moveTo(w/2+165*s,72);c.lineTo(w/2+165*s,6);c.stroke()}
        c.strokeStyle='#fbf7ec';c.strokeRect(w/2-20,32,40,3);
        arc(w/2,43,9);c.restore()
      }
    }else if(isFoot){
      arc(w/2,h/2,56);
      c.strokeRect(78,6,228,109);c.strokeRect(78,h-115,228,109);
      c.strokeRect(140,6,104,41);c.strokeRect(140,h-47,104,41)
    }else if(isVolley){
      for(const s of [-1,1]){c.beginPath();c.moveTo(6,h/2+s*117);c.lineTo(w-6,h/2+s*117);c.stroke()}
    }else{
      for(const s of [-1,1]){
        c.beginPath();c.moveTo(w/2+142*s,6);c.lineTo(w/2+142*s,h-6);c.stroke();
        c.beginPath();c.moveTo(50,h/2+s*184);c.lineTo(w-50,h/2+s*184);c.stroke()
      }
      c.beginPath();c.moveTo(w/2,h/2-184);c.lineTo(w/2,h/2+184);c.stroke()
    }
  })
}
function baskets(){
  const a=new T.Group(),blue=std(0x28535b),glass=std(0xc4d5cc,{metalness:.24}),red=std(0xb94323),white=std(0xffffff);
  box(a,blue,0,.18,.78,.82,.32,1.47);
  box(a,blue,0,1.79,1.26,.21,3.48,.225);
  box(a,blue,0,3.42,.06,.19,.21,2.56);
  const b=box(a,blue,0,2.83,.16,.133,.145,2.48);b.rotation.x=.495;
  box(a,glass,0,3.45,-1.27,1.8,1.05,.07);
  for(const side of [-1,1]){
    box(a,white,side*.294,3.277,-1.313,.035,.451,.027);
    box(a,white,0,3.277+side*.213,-1.313,.622,.041,.027);
    box(a,blue,side*.91,3.45,-1.303,.032,1.08,.08);
    box(a,blue,0,3.45+side*.52,-1.31,1.82,.035,.08)
  }
  box(a,red,0,3.047,-1.382,.15,.061,.24);
  const ring=mesh(a,new T.TorusGeometry(.231,.023,5,20),red,0,3.05,-1.683);
  ring.rotation.x=PI/2;
  const net=new T.MeshBasicMaterial({color:0xeeeae1,wireframe:true});
  cyl(a,net,0,2.853,-1.683,.23,.384,10,.15);
  return flatten(a)
}
function courts(scene,world,sm){
  const bmat=new Map(),hoop=baskets(),pole=std(0xcdd1c3),tops=std(0xf9f6f0),net=std(0x485859,{transparent:true,opacity:.39,side:T.DoubleSide,depthWrite:false});
  const blocks=new Map();
  let weave,guiyuanPost,guiyuanBand;
  for(const [id,sport,x,z,yaw,w,d] of world.pitches??world.atlas.pitches.map(normalizePitch)){
    const graded=isGuiyuanCourt(id);
    const surface=graded?'guiyuan':sport;
    if(!bmat.has(surface))bmat.set(surface,new T.MeshStandardMaterial({map:courtTexture(sport,graded),roughness:.92,...offset(4)}));
    const mat=bmat.get(surface);
    const key=Math.floor(x/220)+Math.floor(z/220)*100;
    if(!blocks.has(key))blocks.set(key,{area:group(scene),stands:group(scene),x,z,hoops:[]});
    const block=blocks.get(key);
    const ground=world.ground;
    const pos={x,z,yaw},floor=block.area;
    const nX=graded?1:Math.ceil(w/2.9),nZ=graded?1:Math.ceil(d/2.9);
    const geo=new T.PlaneGeometry(w,d,nX,nZ).rotateX(-PI/2);
    const p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const [u,v]=uvToWorld(pos,p.getX(j),p.getZ(j));
      p.setXYZ(j,u,ground(u,v)+(graded?0:.092),v)
    }
    geo.computeVertexNormals();mesh(floor,geo,mat,0,0,0,false);
    if(sport==='basketball'&&w>11&&d>22){
      for(const s of [-1,1]){
        const [xx,zz]=uvToWorld(pos,0,d*.5*s);
        block.hoops.push([xx,zz,yaw+(s===1?0:PI),ground(xx,zz)+.095])
      }
    }else if(['volleyball','tennis','badminton'].includes(sport)){
      const a=group(block.stands,x,world.ground(x,z)+(graded?0:.1),z);a.rotation.y=yaw;
      if(graded){
        const span=w+1,ht=2.43;
        if(!weave){
          guiyuanPost=std(0x34433f,{metalness:.25,roughness:.68});
          guiyuanBand=std(0xedeada,{roughness:.93});
          const cells=canvasTexture(64,64,c=>{
            c.fillStyle='#fff';
            for(let i=0;i<64;i+=16){c.fillRect(i,0,1,64);c.fillRect(0,i,64,1)}
          });
          cells.repeat.set(span/.4,1/.4);
          weave=new T.MeshLambertMaterial({map:cells,color:0x333937,transparent:true,side:T.DoubleSide,depthWrite:false});
        }
        for(const s of [-1,1])cyl(a,guiyuanPost,s*span/2,1.275,0,.047,2.55,8);
        mesh(a,new T.PlaneGeometry(span,1),weave,0,ht-.5,0,false);
        box(a,guiyuanBand,0,ht-.035,0,span,.07,.022);
        box(a,guiyuanBand,0,ht-.975,0,span,.05,.019);
        continue;
      }
      const ht=sport==='volleyball'?2.39:sport==='tennis'?.94:1.53;
      for(const s of [-1,1])cyl(a,pole,s*(w+.6)/2,ht/2,0,.047,ht+.06,7);
      box(a,net,0,ht-.36,0,w+.6,.72,.024);box(a,tops,0,ht,0,w+.6,.049,.044)
    }
  }
  for(const {area,stands,x,z,hoops} of blocks.values()){
    flatten(area);flatten(stands);copyMany(stands,hoop,hoops);
    world.visualUpdates.push(camera=>{
      const d=Math.hypot(x-camera.position.x,z-camera.position.z);
      area.visible=d<1250;stands.visible=d<(sm?270:424)
    })
  }
}
// Derive stand geometry once from the surveyed polylines. Both collision
// tests and visible faces consume the same run, step and band endpoints.
export function registerSports(world){
  // The minimap, surface paint and hardware all use the same placements.
  world.pitches=world.atlas.pitches.map(normalizePitch);
  registerGuiyuan(world);
  for(const [x,z,yaw,y,L,R,lanes] of Object.values(world.fields)){
    const outside=R+1.22*lanes;
    world.place({x,z,yaw,y},[],(u,v)=>hypot(u,max(0,abs(v)-L))<outside+.53?.052:null,110);
  }
  const bands=[];
  function extrude(sequence,base,num,step,run,invert=false){
    for(let j=0;j<sequence.length-1;j++){
      const [ax,az]=sequence[j],[bx,bz]=sequence[j+1],len=Math.hypot(bx-ax,bz-az);
      if(len<.08)continue;
      const v=[(bz-az)/len,(ax-bx)/len];
      const d=(invert?-1:1)*run;const ux=v[0]*d,uz=v[1]*d;
      bands.push({ax,az,bx,bz,dx:bx-ax,dz:bz-az,len,ux,uz,rr:run*run,base,step,num,first:j===0,last:j===sequence.length-2})
    }
  }
  for(const [id,points] of world.atlas.stands){
    const a=[];for(let i=0;i<points.length;i+=2)a.push([points[i],points[i+1]]);
    if(id===1445854281)extrude(a.slice(1,18),43,7,.325,.716);
    if(id===1445854289)extrude(a.slice(1,12),43,5,.349,.65);
    if(id===1445859797)extrude(a.slice(1,9),43,5,.369,.57,true);
    if(id===1445859799)extrude(a.slice(32),43,6,.365,.79,true);
  }
  extrude([[683.1,-626.3],[674.44,-706.2]],43,5,.337,.687);
  extrude([[312.31,644.19],[208.3,643.89]],32.6,7,.338,.7);
  world.standBands=bands;
  world.patch((x,z)=>{
    if(!((x>667&&x<825&&z>-774&&z<-560)||(x>202&&x<320&&z>638&&z<659)))return null;
    for(const b of bands){
      const rx=x-b.ax,rz=z-b.az,k=(rx*b.dx+rz*b.dz)/(b.len**2);
      if(k<0||k>1)continue;
      const n=(rx*b.ux+rz*b.uz)/b.rr;
      if(n>=0&&n<=b.num)return b.base+b.step*Math.ceil(n)
    }return null
  })
}
function bleachers(scene,world){
  const root=group(scene),side=std(0xa59d87,{side:T.DoubleSide}),seat=std(0xd0c4ad,{side:T.DoubleSide});
  const vert=[],top=[];
  function face(arr,...a){for(const i of [0,1,2,0,2,3])arr.push(...a[i])}
  for(const {ax,az,bx,bz,ux,uz,base,step,num,first,last} of world.standBands){
    function q(x,z,n,y){return [x+n*ux,y,z+n*uz]}
    for(let i=0;i<num;i++){
      const y=base+(1+i)*step;
      const A=q(ax,az,i,y),B=q(bx,bz,i,y),C=q(bx,bz,i+1,y),E=q(ax,az,i+1,y);
      face(vert,A,B,q(bx,bz,i,y-step-.06),q(ax,az,i,y-step-.06));
      face(top,A,E,C,B);
      if(i===num-1)face(vert,E,C,q(bx,bz,num,base-.3),q(ax,az,num,base-.3));
      if(first)face(vert,A,E,q(ax,az,i+1,base-.3),q(ax,az,i,base-.3));
      if(last)face(vert,C,B,q(bx,bz,i,base-.3),q(bx,bz,i+1,base-.3))
    }
  }
  // The same tier profile drives both the near and distant scene. Reuse
  // the two stadium batches instead of adding one draw per tread or aisle.
  const datum=world.fields.osmanthus?.[3];
  if(datum!=null)for(const [j,{v0,v1,y0,y1,count,run}] of guiyuanFlights.entries()){
    function point(u,v,y){const [x,z]=uvToWorld(guiyuanAxis,u,v);return [x,y,z]}
    for(let i=0;i<count;i++){
      const u=guiyuanFront+i*run,end=i+1===count?guiyuanLanding:u+run;
      const p=(v,y,k,x=u)=>point(x,v,datum+(y-datum)*k/count);
      const a=p(v0,y0,i+1),b=p(v1,y1,i+1),c=p(v1,y1,i+1,end),d=p(v0,y0,i+1,end);
      face(top,a,b,c,d);
      face(vert,a,p(v0,y0,i),p(v1,y1,i),b);
      if(i+1===count)face(vert,d,c,point(end,v1,datum-.25),point(end,v0,datum-.25));
      // Between adjacent half-step aisles and seats only the lower half of
      // each riser is exposed. Close the two outer ends down to the bank.
      if(guiyuanFlights[j-1]?.v1!==v0)face(vert,a,d,point(end,v0,datum-.25),point(u,v0,datum-.25));
      if(guiyuanFlights[j+1]?.v0!==v1)face(vert,c,b,point(u,v1,datum-.25),point(end,v1,datum-.25));
      if(count===16){
        const mid=u+run/2;
        if(guiyuanFlights[j-1]?.v1===v0&&guiyuanFlights[j-1].count===32)face(vert,a,p(v0,y0,i+1,mid),p(v0,y0,i+.5,mid),p(v0,y0,i+.5));
        if(guiyuanFlights[j+1]?.v0===v1&&guiyuanFlights[j+1].count===32)face(vert,b,p(v1,y1,i+.5),p(v1,y1,i+.5,mid),p(v1,y1,i+1,mid));
      }
    }
  }
  for(const [arr,m] of [[vert,side],[top,seat]]){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.computeVertexNormals();
    mesh(root,g,m)
  }
}
// The front wall and the two end stairs are separate from the seating.
// Draw the stone, coping, rails and planting in one vertex-coloured batch.
function guiyuanRetaining(scene,base,assets,world,small){
  const w=guiyuanWall,root=orient(group(scene),{...guiyuanAxis,y:0});
  const stone=0xa9a99c,cap=0xd5cebc,slab=0xc5bdab,rail=0x485953;
  const positions=[],colors=[],steps=[],color=new T.Color();
  function face(hex,...a){
    if(hex!==null)color.setHex(hex);
    for(const i of [0,1,2,0,2,3]){
      if(hex===null)steps.push(...a[i]);
      else{positions.push(...a[i]);colors.push(color.r,color.g,color.b)}
    }
  }
  function plane(hex,u0,u1,v0,v1,y0,y1=y0){
    face(hex,[u0,y0,v0],[u0,y0,v1],[u1,y1,v1],[u1,y1,v0]);
  }
  function side(hex,u,v0,v1,b0,h0,b1=b0,h1=h0){
    face(hex,[u,b0,v0],[u,b1,v1],[u,h1,v1],[u,h0,v0]);
  }
  function end(hex,v,u0,u1,b,h0,h1=h0){
    face(hex,[u0,b,v],[u0,h0,v],[u1,h1,v],[u1,b,v]);
  }
  function beam(hex,u0,u1,v0,v1,y0,y1,thickness){
    for(const u of [u0,u1])side(hex,u,v0,v1,y0-thickness,y0,y1-thickness,y1);
    end(hex,v0,u0,u1,y0-thickness,y0);end(hex,v1,u0,u1,y1-thickness,y1);
    for(const dy of [0,-thickness])face(hex,[u0,y0+dy,v0],[u0,y1+dy,v1],[u1,y1+dy,v1],[u1,y0+dy,v0]);
  }
  function parapet(u,v0,v1,y0,y1){
    const n=Math.ceil(abs(v1-v0)/1.9);
    for(let i=0;i<=n;i++){
      const v=v0+(v1-v0)*i/n,y=y0+(y1-y0)*i/n;
      beam(rail,u-.032,u+.032,v-.032,v+.032,y+1.04,y+1.04,1.07);
    }
    for(const dh of [.40,.72,1.06])beam(rail,u-.031,u+.031,v0,v1,y0+dh,y1+dh,.054);
  }
  const {u,edge,foot,end:stop,north,south,walk,apron,bed,turn,lower,upper,rear}=w;
  guiyuanFacing(root,base,small);
  beam(cap,u-.065,edge,north,south,walk+.11,walk+.11,.16);
  beam(0x414e37,u-.086,u+.04,foot,stop,base+.27,base+.27,.40);
  parapet((u+edge)/2,north,south,walk+.11,walk+.11);
  plane(slab,edge,bed,north,turn,walk);plane(slab,edge,lower,turn,south,walk);
  for(let v=north+1.5;v<south;v+=1.5)plane(stone,edge,v<turn?bed:lower,v-.008,v+.008,walk+.005);
  plane(slab,upper,rear,north,south,apron);
  side(stone,rear,north,south,base,apron);
  for(const v of [north,south]){
    end(stone,v,upper,rear,base,apron);
    end(stone,v,guiyuanFront,v===north?bed:lower,base,walk);
  }
  for(const {along,start,end:finish,lo,hi,count} of guiyuanStairs){
    const bottom=along?base:walk,top=along?walk:apron,dy=(top-bottom)/count,run=(finish-start)/count;
    for(let i=0;i<count;i++){
      const a=start+run*i,b=a+run,y=bottom+dy*(i+1);
      if(along){
        plane(null,lo,hi,a,b,y);end(stone,a,lo,hi,y-dy,y);
        side(stone,hi,a,b,base-.15,y);
      }else{
        plane(null,a,b,lo,hi,y);side(stone,a,lo,hi,y-dy,y);
        end(stone,hi,a,b,base-.12,y);
        end(stone,lo+.003,a,b,walk-.03,y);
      }
    }
    if(!along)continue;
    side(stone,u,start,finish,base-.15,bottom+.18,base-.15,top+.08);
    side(stone,edge,start,finish,base-.15,bottom+.18,base-.15,top+.08);
    end(stone,start,u,edge,base-.15,bottom+.18);
    beam(cap,u-.065,edge,start,finish,bottom+.20,top+.11,.15);
    beam(cap,hi-.04,hi+.08,start,finish,bottom+.19,top+.11,.17);
    parapet((u+edge)/2,start,finish,bottom+.20,top+.11);
  }
  // The bank rises steeply through the middle, flattening below the back curb.
  for(let i=1;i<guiyuanBank.length;i++){
    const [a,y]=guiyuanBank[i-1],[b,h]=guiyuanBank[i];
    for(const v of [north,turn])end(stone,v,a,b,base-.12,y,h);
  }
  side(stone,bed,north,turn,walk-.05,guiyuanBank[0][1]);
  beam(cap,bed-.055,bed+.12,north,turn,walk+.21,walk+.21,.13);
  beam(stone,upper-.24,upper,north,turn,apron+.18,apron+.18,.47);
  beam(cap,upper-.27,upper+.025,north,turn,apron+.24,apron+.24,.09);
  guiyuanGreen(root,assets,world,small);
  for(const [arr,mat] of [[positions,std(0xffffff,{vertexColors:true,side:T.DoubleSide})],[steps,std(0xd8d0bc,{side:T.DoubleSide})]]){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(arr,3));
    if(arr===positions)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();mesh(root,geo,mat);
  }
}
export function sports(scene,assets,world,small,turf=null){
  const raw=canvasTexture(512,512,(ctx,w,h)=>{
    const r=lcg(556);const img=ctx.createImageData(w,h),data=img.data;
    for(let i=0;i<data.length;i+=4){
      const val=224+(r()-.5)*51-(r()>.91?45:0);data[i]=data[i+1]=data[i+2]=val;data[i+3]=255
    }
    ctx.putImageData(img,0,0)
  });
  const p={rubber:rubber(0xe0765e,raw),border:rubber(0x69a595,raw),grass:rubber(0xffffff,turfTexture(true,turf?.grass,small),3),turf:rubber(0xffffff,turfTexture(false,turf?.turf,small),3),line:std(0xf1eddb,{...offset(5),side:T.DoubleSide}),drain:std(0xd1c6b5,{...offset(4),side:T.DoubleSide}),digits:numberMarks(),
    stripe:std(0xb0dada,{...offset(5)}),yellow:std(0xf2c064,{...offset(5)}),sand:rubber(0xfdf1c5,assets['gravel-color'],3),blue:std(0x447797,{...offset(3)}),goals:goalKit(),pad:std(0x4282a7)};
  for(const [name,f] of Object.entries(world.fields))stadium(scene,name,f,p,world);
  courts(scene,world,small);
  bleachers(scene,world);
  if(world.fields.osmanthus)guiyuanRetaining(scene,world.fields.osmanthus[3],assets,world,small)
}
