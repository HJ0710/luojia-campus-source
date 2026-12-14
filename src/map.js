import {isGuiyuanStand,guiyuanAxis,guiyuanWall} from './guiyuan.js';
import {localPoint} from './coordinates.js';
import {views} from './views.js';
import {LIMITS,uvToWorld} from './geo.js';
import {lite} from './quality.js';

const {min,max,hypot,abs,PI,round,cos,sin}=Math,TAU=PI*2;
const $=s=>document.querySelector(s);
const clip=(x,l,h)=>max(l,min(h,x));
const font='px "Microsoft YaHei", Arial, sans-serif';
const two=i=>String(i+1).padStart(2,'0');
const extent=[-960,-1920,1920,1344];

function drawBackdrop(world){
  const {atlas:a}=world;
  const paper=document.createElement('canvas'),k=lite?.5:.75;
  const [x0,z0,x1,z1]=extent;
  paper.width=(x1-x0)*k;paper.height=(z1-z0)*k;
  const c=paper.getContext('2d',{alpha:false});
  c.scale(k,k);c.translate(-x0,-z0);
  c.fillStyle='#273f42';c.fillRect(x0,z0,x1-x0,z1-z0);
  c.lineCap=c.lineJoin='round';
  // Keep a low-resolution overview for the small compass. In the full map
  // repaint the visible vector features at screen resolution when zoomed in.
  const ink=[];let keep=false;
  function paint(g,shape,fill,stroke,w,even){
    if(fill){g.fillStyle=fill;g.fill(shape,even?'evenodd':'nonzero')}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(shape)}
  }
  function polygon(rings,color,edge=null,w=1){
    if(!rings?.length)return;
    const shape=new Path2D();
    let a=1e6,b=1e6,r=-1e6,d=-1e6;
    for(const ring of rings){
      if(!ring.length)continue;
      for(let j=0;j<ring.length;j++){
        const [x,z]=ring[j];
        a=min(a,x);r=max(r,x);b=min(b,z);d=max(d,z);
        if(j===0)shape.moveTo(x,z);else shape.lineTo(x,z)
      }
      shape.closePath()
    }
    paint(c,shape,color,edge,w,true);
    if(keep)ink.push({a,b,r,d,shape,color,edge,w,even:true})
  }
  function line(path,edge,w){
    if(path.length<4)return;
    const shape=new Path2D();
    let a=path[0],b=path[1],r=a,d=b;
    shape.moveTo(a,b);
    for(let i=2;i<path.length;i+=2){
      const x=path[i],z=path[i+1];shape.lineTo(x,z);
      a=min(a,x);r=max(r,x);b=min(b,z);d=max(d,z)
    }
    paint(c,shape,null,edge,w);
    if(keep)ink.push({a,b,r,d,shape,color:null,edge,w,even:false})
  }
  function track(g,f,scale){
    const [x,z,yaw,y,L,R,lanes]=f;
    g.save();g.translate(x,z);g.rotate(-yaw);
    function ring(r,color,edge,w){
      g.beginPath();g.arc(0,-L,r,Math.PI,TAU);g.arc(0,L,r,0,Math.PI);g.closePath();
      if(color){g.fillStyle=color;g.fill()}
      if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke()}
    }
    ring(R+1.22*lanes,'#be7a64','#ead1af',.67);
    ring(R,'#568161','#f2d8af',.62);
    if(scale>=1.39)for(let j=1;j<lanes;j++)ring(R+j*1.22,null,'#f3d9b686',.19);
    if(scale>.51){
      const y=min(52.5,L+10.25),u=33.9;
      g.fillStyle='#61936b';g.strokeStyle='#c1d9bdbd';g.lineWidth=max(.25,.92/scale);
      g.fillRect(-u,-y,u*2,y*2);
      g.fillStyle='#528869';
      for(let j=0;j<10;j+=2)g.fillRect(-u,(j/5-1)*y,u*2,y/5);
      g.strokeRect(-u,-y,u*2,y*2);g.beginPath();g.moveTo(-u,0);g.lineTo(u,0);
      g.moveTo(9.15,0);g.arc(0,0,9.15,0,TAU);g.stroke();
      for(const sign of [-1,1]){
        g.strokeRect(-20.16,sign*y,40.32,-sign*16.5);
        g.strokeRect(-9.16,sign*y,18.32,-sign*5.5)
      }
    }
    g.restore()
  }
  function vector(g,x,z,scale,w,h){
    const rx=w*.5/scale+12,rz=h*.5/scale+12;
    g.lineJoin=g.lineCap='round';
    for(const k of ink){
      if(k.a>x+rx||k.r<x-rx||k.b>z+rz||k.d<z-rz)continue;
      paint(g,k.shape,k.color,k.edge,k.w,k.even)
    }
    for(const field of Object.values(world.fields)){
      if(abs(field[0]-x)<rx+102&&abs(field[1]-z)<rz+102)track(g,field,scale)
    }
  }
  for(const rings of Object.values(a.campuses).flat())polygon(rings,'#34554d','#73947b',3);
  // Sparse, softly interpolated relief shading is sampled from the very same
  // triangle mesh as the first person camera. No online map provider needed.
  const dem=document.createElement('canvas');
  dem.width=(x1-x0)/16;dem.height=(z1-z0)/16;
  const dc=dem.getContext('2d');
  for(let i=0;i<dem.width;i++)for(let j=0;j<dem.height;j++){
    const x=x0+8+i*16,z=z0+8+j*16,alt=world.ground(x,z);
    const shade=clip((alt-world.ground(x-15,z-12))*.029+(alt-35)*.003,-.24,.37);
    dc.fillStyle=shade>0?'rgba(145,189,116,'+shade+')':'rgba(10,26,32,'+(-shade)+')';
    dc.fillRect(i,j,1,1)
  }
  c.drawImage(dem,x0,z0,x1-x0,z1-z0);
  keep=true;
  for(const rings of a.water)polygon(rings,'#1d465b','#709e99',2);
  for(const rings of a.squares)polygon(rings,'#587068');
  for(const r of a.beds)polygon(r,'#698e65');
  for(const [,sport,x,z,yaw,w,h] of world.pitches??a.pitches){
    c.save();c.translate(x,z);c.rotate(-yaw);
    c.fillStyle=sport==='soccer'?'#618668':'#52796c';
    c.fillRect(-w/2,-h/2,w,h);c.restore()
  }
  for(const f of Object.values(world.fields))track(c,f,k);
  for(const l of a.paths)line(l,'#809386',2.65);
  for(const [,,pts] of a.steps)line(pts,'#96a397',3);
  for(const [,,w,minor,,l] of a.roads)line(l,minor?'#73877c':'#445f57',w+3);
  for(const [,,w,minor,,l] of a.roads)line(l,minor?'#8b9b90':'#d0ccad',minor?max(3,w):max(6,w));
  for(const [,,pts] of a.bridge)line(pts.flatMap(q=>q.slice(0,2)),'#e5d9af',3);
  const {u,foot,end}=guiyuanWall;
  line([...uvToWorld(guiyuanAxis,u,foot),...uvToWorld(guiyuanAxis,u,end)],'#dfc9a6',.85);
  for(const [id,type,,,,,,rings] of a.buildings){
    if(isGuiyuanStand(id))polygon(rings,'#aaa48c','#6c786e',.65);
    else polygon(rings,type===5?'#719084':'#788f87','#35514e',1.25);
  }
  for(const [id,rings] of a.custom)polygon(rings,'#bbbfaa','#425d55',1.3);
  polygon(a.gate,'#cbb894');
  const [x,z,r,b]=LIMITS;
  c.fillStyle='#071c2861';c.beginPath();c.rect(x0,z0,x1-x0,z1-z0);c.rect(x,z,r-x,b-z);c.fill('evenodd');
  c.strokeStyle='#c7dfd964';c.setLineDash([9,13]);c.lineWidth=2;
  c.strokeRect(x,z,r-x,b-z);
  return {paper,vector}
}

function indicator(g,x,y,yaw,s){
  g.save();g.translate(x,y);g.rotate(-yaw);
  const glow=g.createRadialGradient(0,0,3,0,0,s*4.6);
  glow.addColorStop(0,'#9fefff9c');glow.addColorStop(1,'#8bd5f300');
  g.beginPath();g.moveTo(0,0);g.arc(0,0,s*4.6,-PI*.73,-PI*.27);g.closePath();g.fillStyle=glow;g.fill();
  g.shadowColor='#042c39';g.shadowBlur=5;
  g.beginPath();g.moveTo(0,-1.22*s);g.lineTo(.79*s,.89*s);g.lineTo(0,s*.59);g.lineTo(-.79*s,.89*s);g.closePath();
  g.fillStyle='#48c2e7';g.strokeStyle='#f6fffe';g.lineWidth=2.05;g.lineJoin='round';g.fill();g.stroke();g.restore()
}
function path(g,line,x,z,k){
  if(!line)return;
  const {pts,step}=line;
  g.save();g.lineJoin=g.lineCap='round';
  g.beginPath();g.moveTo(x,z);
  for(let i=step+1;i<pts.length;i++)g.lineTo(pts[i].x,pts[i].z);
  g.strokeStyle='#082e3a';g.lineWidth=6.3/k;g.stroke();
  g.strokeStyle='#83e5ee';g.lineWidth=3.55/k;g.stroke();
  g.beginPath();g.arc(pts.at(-1).x,pts.at(-1).z,4.37/k,0,PI*2);g.fillStyle='#fff';g.fill();
  g.restore()
}
export function charts(world,camera,ctrl){
  const {paper,vector}=drawBackdrop(world);
  const mini=$('#mini canvas'),chart=$('#chart'),mc=mini.getContext('2d',{alpha:false}),c=chart.getContext('2d',{alpha:false});
  const [x0,z0,x1,z1]=extent;
  let px=0,pz=0,angle=-1,lastRoute=null,preview=null,point=null;
  function draw(g,x,z,k,w,h){
    g.save();g.fillStyle='#1c393f';g.fillRect(0,0,w,h);
    g.translate(w*.5,h*.5);g.scale(k,k);g.translate(-x,-z);
    g.drawImage(paper,x0,z0,x1-x0,z1-z0);
    if(g===c&&k>.53)vector(g,x,z,k,w,h);
    if(g===c&&preview){
      const p=preview.pts[0];
      path(g,preview,p.x,p.z,k);
      g.beginPath();g.arc(p.x,p.z,6/k,0,PI*2);g.fillStyle='#f5c47a';g.fill();g.strokeStyle='#fff';g.lineWidth=1.65/k;g.stroke()
    }else path(g,ctrl.route,camera.position.x,camera.position.z,k);
    g.restore()
  }
  function redraw(force=false){
    const {x,z}=camera.position;
    if(!force&&hypot(x-px,z-pz)<.49&&abs(ctrl.yaw-angle)<.004&&lastRoute===ctrl.route)return;
    px=x;pz=z;angle=ctrl.yaw;lastRoute=ctrl.route;
    const k=ctrl.aerial?.582:1.19;
    draw(mc,x,z,k,256,256);
    for(const a of views){
      const u=128+(a.pin[0]-x)*k,w=128+(a.pin[1]-z)*k;
      if(hypot(u-128,w-128)>118)continue;
      mc.beginPath();mc.arc(u,w,6.8,0,PI*2);mc.fillStyle='#f9db9d';mc.fill();mc.strokeStyle='#795d3b';mc.lineWidth=1.7;mc.stroke()
    }
    indicator(mc,128,128,ctrl.yaw,18)
  }
  let cx=423,cz=-125,w=1,h=1,zoom=1,base=.18,zone=-1,selected=null,targets=[],pending=false;
  const ins=$('#chosen'),unproject=(x,z)=>({x:(x-w*.5)/zoom+cx,z:(z-h*.5)/zoom+cz});
  const project=(x,z)=>[(x-cx)*zoom+w*.5,(z-cz)*zoom+h*.5];
  function schedule(){
    if(pending)return;
    pending=true;requestAnimationFrame(()=>{pending=false;if(!$('#picker').hidden)render()})
  }
  function render(){
    const dpr=min(devicePixelRatio||1,lite?1.45:2);
    w=chart.clientWidth;h=chart.clientHeight;if(!w||!h)return;
    if(chart.width!==round(w*dpr)||chart.height!==round(h*dpr)){
      chart.width=round(w*dpr);chart.height=round(h*dpr)
    }
    c.setTransform(dpr,0,0,dpr,0,0);cx=clip(cx,LIMITS[0],LIMITS[2]);cz=clip(cz,LIMITS[1],LIMITS[3]);
    draw(c,cx,cz,zoom,w,h);targets=[];
    const small=w<455||h<352;
    const [u,v]=project(camera.position.x,camera.position.z);
    const boxes=[[u-12,v-17,u+12,v+16],[0,0,47,49],[w-50,0,w,170],[0,h-33,74,h]];
    if(selected)boxes.push([w/2-140,h-84,w/2+140,h]);
    const overlap=([x,y,r,b])=>boxes.some(([l,t,p,q])=>x<p&&r>l&&y<q&&b>t);
    function inside([x,y,r,b]){return x>1&&r<w-1&&y>1&&b<h-1}
    const pins=views.map((a,i)=>({i,...a,xy:project(...a.pin)})).filter(a=>preview?preview.keys.includes(a.key):zone<0||a.zone===zone);
    pins.sort((a,b)=>(a.i===selected?.id?-1:b.i===selected?.id?1:a.i===ctrl.index?-1:b.i===ctrl.index?1:a.i-b.i));
    const r=small?8.7:10.3;
    for(const {xy:[x,y]} of pins)boxes.push([x-r-1,y-r-1,x+r+1,y+r+1]);
    const dots=[];
    for(const {i,name,xy:[x,y]} of pins){
      if(x<-12||x>w+12||y<-12||y>h+12)continue;
      const high=selected?.id===i,focus=i===ctrl.index;
      c.font='500 '+(small?11:12)+font;
      const a=c.measureText(name).width,b=small?16:18;
      const probes=[[x+r+4,y],[x-r-a-4,y],[x-a*.5,y-r-b*.5-3],[x-a*.5,y+r+b*.5+3]];
      for(const [l,t] of probes){
        const block=[l-2,t-b/2,l+a+2,t+b/2];
        if(!inside(block)||overlap(block))continue;
        boxes.push(block);targets.push({box:block,id:i});
        c.textAlign='left';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=3.8;c.strokeStyle='#203a38d9';
        c.fillStyle=high||focus?'#ffe2ae':'#f5f6ed';c.strokeText(name,l,t);c.fillText(name,l,t);
        break
      }
      dots.push({i,x,y,high,focus})
    }
    if(zoom>.47){
      const named=new Set();
      const roads=world.atlas.roads;
      c.textBaseline='middle';c.lineJoin='round';c.textAlign='center';c.font='500 11'+font;
      for(const [,n,,minor,,xy] of roads){
        if(!n||minor||named.has(n))continue;
        const ww=c.measureText(n).width;
        for(let i=2;i<xy.length;i+=2){
          const dx=xy[i]-xy[i-2],dz=xy[i+1]-xy[i-1];
          if(hypot(dx,dz)*zoom<ww*.75)continue;
          const [x,y]=project(xy[i]-.5*dx,xy[i+1]-.5*dz),block=[x-ww/2-3,y-20,x+ww/2+3,y+20];
          if(!inside(block)||overlap(block))continue;
          boxes.push(block);named.add(n);c.save();c.translate(x,y);
          c.rotate(Math.atan2(dz,dx)+(dx<0?PI:0));c.strokeStyle='#30473ef0';c.lineWidth=3;c.strokeText(n,0,0);
          c.fillStyle='#d0dacd';c.fillText(n,0,0);c.restore();break
        }
      }
    }
    for(const {i,x,y,high,focus} of dots.reverse()){
      c.beginPath();c.arc(x,y,high?r+2:r,0,PI*2);c.fillStyle=high?'#fff9e9':focus?'#ffd293':'#eee2c1';
      c.fill();c.lineWidth=high?2.8:1.15;c.strokeStyle=high?'#dba361':'#434733';c.stroke();
      c.fillStyle='#243637';c.textAlign='center';c.font='600 '+(small?9:10)+'px Arial';c.fillText(two(i),x,y+.75);
      targets.unshift({box:[x-r-3,y-r-3,x+r+3,y+r+3],id:i})
    }
    if(preview&&point){
      const [x,y]=project(point.x,point.z);
      c.save();c.beginPath();c.arc(x,y,12,0,TAU);c.fillStyle='#ffd78c4d';c.fill();
      c.beginPath();c.arc(x,y,6.7,0,TAU);c.fillStyle='#ffd78c';c.fill();
      c.lineWidth=2.6;c.strokeStyle='#263f45';c.stroke();c.restore()
    }
    if(selected&&selected.id<0){
      const [x,y]=project(selected.x,selected.z);
      c.beginPath();c.arc(x,y,7.5,0,PI*2);c.lineWidth=2;c.fillStyle='#ed8757';c.fill();c.strokeStyle='#fff';c.stroke()
    }
    indicator(c,u,v,ctrl.yaw,small?8:10);
    const m=[10,20,30,50,100,200,300,500,1000].filter(n=>n*zoom<85).at(-1)??10;
    const sb=$('#scale');sb.textContent=m+' m';sb.style.width=m*zoom+'px';
  }
  function fit(z=-1){
    preview=null;point=null;zone=z;w=chart.clientWidth;h=chart.clientHeight;
    base=min((w-48)/1750,(h-55)/2110);
    if(z===1){cx=62;cz=637;zoom=min((w-62)/730,(h-55)/655)}
    else if(z===0){cx=605;cz=-603;zoom=min((w-56)/1580,(h-58)/1390)}
    else{cx=449;cz=-116;zoom=base}
    select(null);schedule()
  }
  function frameTrail(line){
    if(!line)return fit(-1);
    preview=line;point=null;zone=-1;select(null);
    w=chart.clientWidth;h=chart.clientHeight;base=min((w-48)/1750,(h-55)/2110);
    const xs=line.pts.map(q=>q.x),zs=line.pts.map(q=>q.z);
    const a=min(...xs),b=max(...xs),t=min(...zs),e=max(...zs);
    cx=(a+b)/2;cz=(t+e)/2;
    zoom=min(2.2,(w-106)/(b-a+18),(h-77)/(e-t+18));schedule()
  }
  function locate(){
    cx=camera.position.x;cz=camera.position.z;zoom=max(zoom,.78);schedule()
  }
  function scale(k,x=w/2,y=h/2){
    const pos=unproject(x,y);zoom=clip(zoom*k,base*.78,4.5);
    cx=pos.x-(x-w*.5)/zoom;cz=pos.z-(y-h*.5)/zoom;schedule()
  }
  function select(choice){
    selected=choice;ins.hidden=!choice;
    if(choice)$('#choice').textContent=views[choice.id]?.name??'选定位置';
    schedule()
  }
  function hit(x,z){
    const m=targets.find(({box:[x0,z0,x1,z1]})=>x>=x0&&x<=x1&&z>=z0&&z<=z1);
    if(m){const [x,z]=views[m.id].walk;select({id:m.id,x,z});return}
    const pos=unproject(x,z);
    if(pos.x<LIMITS[0]||pos.x>LIMITS[2]||pos.z<LIMITS[1]||pos.z>LIMITS[3])return select(null);
    select({id:-1,...pos})
  }
  const pointers=new Map();
  function clearPointers(){
    for(const id of pointers.keys())if(chart.hasPointerCapture(id))chart.releasePointerCapture(id);
    pointers.clear();
  }
  addEventListener('campusorientationchange',clearPointers);
  addEventListener('blur',clearPointers);
  chart.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointers.size>=2)return;
    chart.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{...localPoint(e,chart),d:0});
    if(pointers.size>1)for(const p of pointers.values())p.d=99
  });
  chart.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const {x,y}=localPoint(e,chart),dx=x-p.x,dy=y-p.y;
    p.d+=hypot(dx,dy);
    if(pointers.size===2){
      const [a,b]=pointers.values(),q=p===a?b:a;
      const gap=hypot(p.x-q.x,p.y-q.y),next=hypot(x-q.x,y-q.y);
      // Zoom about the previous midpoint, then follow its displacement.
      scale(gap>0&&next>0?next/gap:1,(p.x+q.x)/2,(p.y+q.y)/2);
      cx-=dx*.5/zoom;cz-=dy*.5/zoom;
    }else if(p.d>4){cx-=dx/zoom;cz-=dy/zoom;schedule()}
    p.x=x;p.y=y;
  });
  chart.addEventListener('pointerup',e=>{
    const p=pointers.get(e.pointerId);
    if(p&&p.d<=4)hit(p.x,p.y);
    pointers.delete(e.pointerId)
  });
  for(const type of ['lostpointercapture','pointercancel'])chart.addEventListener(type,e=>pointers.delete(e.pointerId));
  chart.addEventListener('wheel',e=>{
    e.preventDefault();const {x,y}=localPoint(e,chart);
    scale(Math.exp(-e.deltaY*.0022),x,y)
  },{passive:false});
  chart.addEventListener('keydown',e=>{
    const k=e.key;
    if(k==='+'||k==='=')scale(1.44);else if(k==='-')scale(1/1.44);
    else if(k.startsWith('Arrow')){
      e.preventDefault();cx+=55/zoom*((k==='ArrowRight')-(k==='ArrowLeft'));cz+=55/zoom*((k==='ArrowDown')-(k==='ArrowUp'));schedule()
    }
  });
  $('#unpick').onclick=()=>select(null);
  for(const b of document.querySelectorAll('[data-zoom]'))b.onclick=()=>{
    const z=b.dataset.zoom;if(z==='fit'){if(preview)frameTrail(preview);else fit(zone)}else if(z==='loc')locate();else scale(z==='more'?1.55:1/1.55)
  };
  new ResizeObserver(()=>{
    if($('#picker').hidden||!chart.clientWidth||!chart.clientHeight)return;
    if(preview)frameTrail(preview);
    else if(w!==chart.clientWidth||h!==chart.clientHeight)fit(zone);
    else schedule()
  }).observe(chart);
  redraw(true);
  return {fit,redraw,locate,frameTrail,probe(p){point=p;schedule()},get choice(){return selected}}
}

