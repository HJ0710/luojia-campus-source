import {localPoint} from './coordinates.js';
import * as T from 'three';
import {v} from './core.js';
import {LIMITS} from './geo.js';
import {views,byKey} from './views.js';
import {buildNav} from './path.js';
export {views,byKey};
const {max,min,abs,sin,cos,hypot,exp,atan2,PI}=Math;
const clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp,RAD=PI/180;
const difference=(a,b)=>atan2(sin(b-a),cos(b-a));
const EYE=1.685;
// Each chapter uses one continuous camera move. Short fades separate places
// far apart on campus instead of carrying the camera through buildings.
const reels=[
  ['gate',8,[-43.08,27.2,-65.84],[-38,27.22,-69.79],[-29.1,29.53,-76.8],[-29.1,29.6,-76.8],45,55],
  ['crossroad',9,[63,126,23],[-30,95,-32],[19,27,-119],[52,28,-142],53,50],
  ['bend',6,[193.25,35.35,-405.8],[206.34,35.39,-418.03],[211.7,35.78,-421.18],[220,36.36,-431.8],60,60],
  ['library',7,[265,68,-334],[303,59,-293],[418,45,-283],[406,47,-277],48,51],
  ['osmanthus',7,[167,100,-468],[105,87,-510],[219,34,-623],[227,36,-620],50,48],
  ['sakura',9,[466,119,-639],[529,107,-661],[520,67,-770],[513,69,-777],49,47],
  ['sakura',8,[518.23,55.21,-733],[516.23,57.03,-744.43],[513.3,62.4,-754.5],[513.67,60.7,-755.5],61,65],
  ['old',6,[528.3,78.2,-781],[504.1,75.51,-783.98],[495.3,77.82,-834.95],[495.2,79.3,-835.1],54,59],
  ['stadium',9,[798,121,-789],[669,103,-770],[731,47,-602],[754,52,-580],50,46],
  ['admin',8,[726.63,50.35,-605.74],[750.4,46.35,-589.5],[758,57.85,-540],[758,58.62,-539],49,55],
  ['hillroad',6,[1128.4,74.41,-344.48],[1151,75.42,-340.88],[1166,76.36,-340],[1193,77.62,-341],59,60],
  ['mountain',7,[746,186,-523],[891,188,-490],[1115,96,-203],[1256,78,-317],50,51],
  ['teaching',7,[214,89.8,579],[279,77,600],[267,45,683],[257,46,681],53,51],
  ['bamboo',8,[347,111,665],[236,87,650],[256.8,37,503],[260,38,489],52,49],
  ['info',6,[249.3,34.98,461.35],[269.6,34.96,458.34],[259,42.6,397.1],[259,42.9,397],52,54],
  ['liesmars',6,[217,54,655],[212,48.4,632],[166,41.3,615],[170,41.8,621.3],54,52],
  ['star',7,[69,43.4,579],[74,37.5,604],[98,31.98,594],[95,33,593],53,51],
  ['stadium',8,[635,158,-802],[680,119,-787],[749,41,-611],[751,50,-603],50,51]
];
const duration=reels.reduce((sum,r)=>sum+r[1],0);
export function clipAt(t){
  let a=0;for(let j=0;j<reels.length;j++){
    const [key,d,start,end,aim,look,f,g]=reels[j];
    if(t<=a+d||j===reels.length-1){
      const u=clamp((t-a)/d,0,1),q=u*.78+.22*(u*u*(3-2*u));
      const interp=(v,w)=>v.map((k,i)=>mix(k,w[i],q));
      return {index:byKey[key],position:interp(start,end),look:interp(aim,look),fov:mix(f,g,q),
        fade:1-min(1,(t-a)/.5,(a+d-t)/.56)}
    }
    a+=d
  }
}
export function visitor(camera,canvas,world,events){
  let yaw=0,pitch=0,zoom=49,targetFov=49,flying=true,active=0,moved=false;
  let tour=null,way=null,bob=0,velocity=v(0,0,0),navTime=0,infoTime=0,speedRate=2;
  let savedGround=null,agl=70,thirdPerson=true,heading=0,boom=Infinity;
  let ride=null,bikeAvailable=false;
  // Navigation always owns the eye point, even when the lens trails behind.
  const stick={x:0,y:0},held=new Set(),p=v(0,0,0);
  const nav=buildNav(world),ray=new T.Raycaster();
  world.router=nav;
  const H=world.elevation;
  const up=v(0,1,0),desired=v(0,0,0);
  function syncBike(){
    const available=!flying&&!tour&&!way&&!!world.ridable(p.x,p.z);
    if(available!==bikeAvailable){
      bikeAvailable=available;
      events.bike(available,!!ride)
    }
  }
  function dismount(){
    if(!ride)return;
    ride=null;velocity.set(0,0,0);
    events.bike(bikeAvailable,false)
  }
  function toggleBike(){
    if(ride){
      dismount();events.toast('已下车')
    }else{
      syncBike();
      if(!bikeAvailable){
        events.toast(tour||way?'请先结束导览或步行路线':'请先走到主干道上，如环山北路');
        return
      }
      velocity.set(0,0,0);heading=yaw;
      ride={speed:0,distance:0,slope:0};
      events.acting();events.bike(true,true);
      events.toast(matchMedia('(pointer:coarse)').matches?'推摇杆骑行，左右转向':'W 前进 · S 刹车或倒车 · A / D 转向')
    }
    updateCamera()
  }
  function updateCamera(dt=0,pace=0){
    syncBike();
    let tilt=pitch,fov=zoom;
    camera.position.copy(p);
    if(flying||tour){
      world.player.hide();
      boom=Infinity
    }else{
      let foot=H(p.x,p.z);
      const facing=thirdPerson?heading:yaw;
      if(ride){
        const x=.55*sin(facing),z=.55*cos(facing);
        const front=H(p.x-x,p.z-z),rear=H(p.x+x,p.z+z);
        ride.slope=atan2(front-rear,1.1);
        foot=(front+rear)/2
      }
      let first=!thirdPerson;
      if(thirdPerson){
        // The shoulder pivot sits above the chest. Pitch orbits the pivot,
        // leaving room below the shoes for the touch controls.
        tilt=clamp(pitch-.19,-1.19,.26);
        fov=clamp(zoom,40,82);
        const range=clamp(4.6+(55-fov)*.04,3.15,5.2)+(ride ? .46:0);
        const offset=.37*min(1,camera.aspect);
        const dx=sin(yaw)*cos(tilt)+offset*cos(yaw)/range;
        const dz=cos(yaw)*cos(tilt)-offset*sin(yaw)/range;
        const pivot=p.y-EYE+1.39;
        let limit=range;
        for(let i=1,n=Math.ceil(range/.2);i<=n;i++){
          const distance=range*i/n,x=p.x+dx*distance,z=p.z+dz*distance;
          if(!world.walkable(x,z,.13)||H(x,z)+.26>pivot-sin(tilt)*distance){
            limit=max(0,distance-.29);break
          }
        }
        // Pull in immediately at an obstacle and ease back only once clear.
        boom=limit<boom?limit:mix(boom,limit,1-exp(-dt*7));
        if(boom<.79){first=true;tilt=pitch}
        else camera.position.set(p.x+dx*boom,pivot-sin(tilt)*boom,p.z+dz*boom)
      }else boom=Infinity;
      if(first){
        // Head hidden, body and feet still visible when looking down.
        if(ride)camera.position.y=foot+1.57;
        else camera.position.y+=.015*sin(bob)*min(1,pace/2);
        camera.position.x-=sin(yaw)*.115;
        camera.position.z-=cos(yaw)*.115
      }
      world.player.update(p,foot,first?yaw:heading,pace,dt,first,ride);
      if(ride)ride.distance=0
    }
    camera.rotation.set(tilt,yaw,0,'YXZ');
    if(abs(camera.fov-fov)>.001){camera.fov=fov;camera.updateProjectionMatrix()}
  }
  function toggleView(){
    if(tour||flying){events.toast('步行时可切换视角');return}
    thirdPerson=!thirdPerson;
    if(thirdPerson){heading=yaw;pitch=clamp(pitch,-1,.45)}
    events.view(thirdPerson);
    events.toast(thirdPerson?'第三人称':'第一人称');
    updateCamera()
  }
  function orientToward(aim,fov,adapt=true){
    const dx=aim[0]-p.x,dz=aim[2]-p.z;
    yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(aim[1]-p.y,Math.hypot(dx,dz));
    const vertical=adapt?clamp((1.32-camera.aspect)/.81,0,1):0;
    zoom=targetFov=clamp(fov+vertical*(flying?17:22),25,87);
    heading=yaw;boom=Infinity;updateCamera()
  }
  function label(i,force=false){
    if(i!==active||force){active=i;events.locate(i,flying)}
  }
  function pose(i,walk=false){
    dismount();
    const a=views[i],loc=walk?a.walk:a.at;
    flying=!walk&&a.air;
    if(flying){p.fromArray(loc);agl=p.y-H(p.x,p.z)}
    else{
      let [x,z]=loc;
      if(!world.walkable(x,z,.20)){const alt=nav.nearest(x,z,35,true);if(alt){x=alt.x;z=alt.z}}
      if(a.key==='gate'&&camera.aspect<1.06){
        const m=clamp((1.06-camera.aspect)*1.68,0,1);x-=m*7.8;z+=m*6.08
      }
      p.set(x,H(x,z)+EYE,z)
    }
    label(i,true);orientToward(a.aim,walk?55:a.fov);events.move?.(true)
  }
  function stopWay(){
    if(way){way=null;events.route(null);syncBike()}
  }
  function stopTour(){
    if(!tour)return;
    tour=null;events.tour(null);events.fade(0);flying=p.y>H(p.x,p.z)+3.4||!world.walkable(p.x,p.z);
    if(!flying)p.y=H(p.x,p.z)+EYE;
    else agl=max(3.0,p.y-H(p.x,p.z));
    heading=yaw;label(active,true);moved=true;updateCamera()
  }
  function interrupt(){
    stopTour();stopWay();moved=true;events.acting()
  }
  function visit(i,walk=false){
    if(!views[i])return;
    stopTour();stopWay();resetInput();savedGround=null;moved=false;
    pose(i,walk);events.move?.(true)
  }
  function takeFlight(){
    dismount();
    const atView=!moved;interrupt();resetInput();
    if(!flying){
      savedGround={x:p.x,z:p.z,yaw,pitch,fov:zoom};
      const back=36;
      p.x=clamp(p.x+back*sin(yaw),LIMITS[0],LIMITS[2]);p.z=clamp(p.z+back*cos(yaw),LIMITS[1],LIMITS[3]);
      agl=84;p.y=H(p.x,p.z)+agl;flying=true;pitch=-.746;zoom=targetFov=51
    }else{
      if(savedGround&&hypot(p.x-savedGround.x,p.z-savedGround.z)<48){
        const a=savedGround;p.set(a.x,H(a.x,a.z)+EYE,a.z);yaw=a.yaw;pitch=a.pitch;zoom=targetFov=a.fov
      }else if(atView||hypot(p.x-views[active].at[0],p.z-views[active].at.at(-1))<12&&views[active].air){
        pose(active,true);moved=true;return
      }else{
        const pt=nav.nearest(p.x,p.z,75,true);if(!pt){events.toast('此处无法落地，试试附近的道路');return}
        p.set(pt.x,H(pt.x,pt.z)+EYE,pt.z);pitch=.025;zoom=targetFov=59
      }
      flying=false;savedGround=null;heading=yaw
    }
    label(active,true);updateCamera();events.move?.(true)
  }
  function toggleTour(){
    if(tour){tour.paused=!tour.paused;events.tour(tour);return}
    dismount();stopWay();resetInput();savedGround=null;
    tour={t:0,duration,paused:false};events.tour(tour);events.acting();reel(0)
  }
  function reel(dt){
    if(!tour||tour.paused)return;
    tour.t=min(duration,tour.t+dt);
    const q=clipAt(tour.t);
    p.fromArray(q.position);p.y=max(p.y,H(p.x,p.z)+EYE);
    flying=p.y>H(p.x,p.z)+4.1;
    orientToward(q.look,q.fov);label(q.index);
    events.progress(tour.t/duration,tour.t);events.fade(q.fade);
    if(tour.t>=duration)visit(0)
  }
  function locate(){
    if(tour)return;
    let best=Infinity,id=active;
    views.forEach((a,i)=>{
      const d=(p.x-a.pin[0])**2+(p.z-a.pin[1])**2;
      if(d<(i===active?best*1.3:best)){id=i;best=d}
    });
    if(best<245**2)label(id)
  }
  function teleport(x,z,yaw0){
    const pos=nav.nearest(x,z,53,true);
    if(!pos){events.toast('附近没有适合步行的路面');return false}
    interrupt();resetInput();savedGround=null;
    dismount();flying=false;p.set(pos.x,H(pos.x,pos.z)+EYE,pos.z);
    yaw=heading=yaw0??yaw;boom=Infinity;pitch=.02;zoom=targetFov=58;
    locate();label(active,true);updateCamera();events.move?.(true);return true
  }
  function walkTo(target,title='',index=-1,follow=true){
    if(!target)return false;
    const dest=nav.nearest(target.x,target.z,38,false);
    if(!dest){events.toast('此处无法通行，请点选附近道路');return false}
    if(flying){
      const at=views[active];
      if(at.air&&hypot(at.at[0]-p.x,at.at[2]-p.z)<8){pose(active,true)}
      else if(!teleport(p.x,p.z))return false
    }
    interrupt();resetInput();savedGround=null;
    const end=world.walkable(target.x,target.z)?target:dest;
    const pts=nav.route({x:p.x,z:p.z},end);
    if(!pts||pts.length<2){events.toast(pts?'已在目的地附近':'暂未找到可行走的路线');return false}
    return startWalk(pts,title,index,follow)
  }
  function follow(trail){
    if(!trail?.pts?.length)return false;
    interrupt();resetInput();savedGround=null;
    dismount();
    const a=trail.pts[0],b=trail.pts.find(b=>Math.hypot(b.x-a.x,b.z-a.z)>2)??trail.pts[1];
    flying=false;p.set(a.x,H(a.x,a.z)+EYE,a.z);
    label(trail.start,true);
    orientToward([b.x,H(b.x,b.z)+EYE+.22,b.z],56);
    events.move?.(true);
    return startWalk(trail.pts,trail.title,trail.end,true,trail)
  }
  function startWalk(pts,title,index,follow,trail=null){
    dismount();
    const end=pts.at(-1);
    const dist=[0];for(let i=1;i<pts.length;i++)dist.push(dist[i-1]+hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z));
    way={pts,dist,trail,length:dist.at(-1),done:0,step:0,title,index,follow,paused:false,rate:trail?.lap?1:follow?speedRate:1};
    events.point(v(end.x,H(end.x,end.z),end.z));events.route(way);updateCamera();return true
  }
  function walkPoint(t){
    let k=way.step;
    while(k<way.pts.length-2&&way.dist[k+1]<t)k++;
    const a=way.pts[k],b=way.pts[k+1],r=clamp((t-way.dist[k])/(way.dist[k+1]-way.dist[k]),0,1);
    return {x:mix(a.x,b.x,r),z:mix(a.z,b.z,r)}
  }
  function walkStep(dt){
    if(way.paused)return;
    const speed=way.follow?(way.trail?.lap?3.13:3.55)*way.rate:4.61;
    const shift=min(way.length-way.done,dt*speed);
    way.done+=shift;
    if(way.length-way.done<.008)way.done=way.length;
    while(way.step<way.pts.length-2&&way.done>way.dist[way.step+1])way.step++;
    const q=walkPoint(way.done);
    p.x=q.x;p.z=q.z;
    if(way.follow){
      const b=walkPoint(way.done+5.8+way.rate*1.2);
      if(hypot(b.x-p.x,b.z-p.z)>.15){
        const wanted=atan2(p.x-b.x,p.z-b.z);
        yaw+=difference(yaw,wanted)*(1-exp(-dt*6.8));
        const incline=atan2(H(b.x,b.z)-H(p.x,p.z),max(2,hypot(b.x-p.x,b.z-p.z)));
        pitch=mix(pitch,clamp(incline*.6,-.24,.285)+.017,1-exp(-dt*5.5))
      }
    }
    p.y=H(p.x,p.z)+EYE;
    if(way.done>=way.length-.008){
      const goal=way.index,notify=way.follow,trail=way.trail;
      stopWay();if(goal>=0){
        label(goal);orientToward(views[goal].aim,views[goal].air?55:views[goal].fov);
      }
      if(notify)events.toast(trail?'已走完「'+trail.title+'」':'已到达目的地')
    }
  }
  function tap(e){
    const {x,y}=localPoint(e,canvas);
    const ndc=new T.Vector2(2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight);
    camera.updateMatrixWorld();ray.setFromCamera(ndc,camera);
    const end=world.pick(ray.ray.origin,ray.ray.direction);if(!end)return;
    if(flying){teleport(end.x,end.z);return}
    if(hypot(p.x-end.x,p.z-end.z)>149){events.toast('距离较远，可在校园地图选择路线');return}
    if(!world.walkable(end.x,end.z)){events.toast('请点选道路或空地');return}
    walkTo(end,'',-1,false)
  }

  const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyQ','KeyE','ShiftLeft','ShiftRight'];
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.target?.tagName==='INPUT'&&e.code!=='Escape')return;
    if(e.code==='Space'&&e.target.closest?.('button')&&e.target.matches(':focus-visible'))return;
    if(e.code==='KeyL'&&!events.isModal()&&!e.repeat){toggleMouse();return}
    if(e.code==='Escape'&&locked()){releaseMouse();return}
    if(keys.includes(e.code)&&!events.isModal()){
      e.preventDefault();interrupt();held.add(e.code)
    }else if(!e.repeat)events.key(e)
  });
  addEventListener('keyup',e=>held.delete(e.code));
  let pointer=null,joyId=null;
  const joy=document.querySelector('#stick'),knob=joy.firstElementChild;
  function endLook(){pointer=null;canvas.classList.remove('dragging')}
  function endTilt(){joyId=null;stick.x=stick.y=0;knob.style.transform='none'}
  function resetInput(){
    releaseMouse();
    held.clear();velocity.set(0,0,0);
    if(ride)ride.speed=0;
    if(pointer&&canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id);
    if(joyId!=null&&joy.hasPointerCapture(joyId))joy.releasePointerCapture(joyId);
    endLook();endTilt();
  }
  addEventListener('blur',resetInput);
  addEventListener('campusorientationchange',resetInput);
  const locked=()=>document.pointerLockElement===canvas;
  function releaseMouse(){if(locked())document.exitPointerLock()}
  function toggleMouse(){
    if(locked()){releaseMouse();return}
    if(flying||tour){events.toast('步行时可开启鼠标跟随');return}
    if(!canvas.requestPointerLock){events.toast('请按住鼠标拖动环顾');return}
    if(events.dismiss())return;
    interrupt();endLook();canvas.focus({preventScroll:true});
    canvas.requestPointerLock()?.catch(()=>events.toast('请按住鼠标拖动环顾'))
  }
  document.addEventListener('pointerlockchange',()=>{
    if(locked())events.toast('移动鼠标环顾，按 Esc 释放光标');
    else endLook()
  });
  function turn(dx,dy){
    const rate=zoom*RAD/Math.max(340,canvas.clientHeight)*1.26;
    const shoulder=thirdPerson&&!flying;
    yaw+=dx*rate;pitch=clamp(pitch+dy*rate,shoulder?-1:-1.48,shoulder?.45:1.43);
    updateCamera()
  }
  document.addEventListener('mousemove',e=>{
    if(locked()&&!events.isModal())turn(-e.movementX,-e.movementY)
  });
  canvas.addEventListener('pointerdown',e=>{
    if(locked())return;
    if(e.button!==0||pointer)return;
    if(events.dismiss())return;
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,...localPoint(e,canvas),drag:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return;
    const {x,y}=localPoint(e,canvas),dx=x-pointer.x,dy=y-pointer.y;
    if(!pointer.drag&&Math.hypot(dx,dy)<4)return;
    if(!pointer.drag){interrupt();pointer.drag=true;canvas.classList.add('dragging')}
    turn(dx,dy);pointer.x=x;pointer.y=y
  });
  canvas.addEventListener('pointerup',e=>{
    if(pointer?.id!==e.pointerId)return;
    const click=!pointer.drag;endLook();
    if(click)tap(e)
  });
  for(const type of ['lostpointercapture','pointercancel'])canvas.addEventListener(type,e=>{if(pointer?.id===e.pointerId)endLook()});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();interrupt();targetFov=clamp(targetFov+e.deltaY*.029,!flying&&thirdPerson?40:23,84)
  },{passive:false});
  function tilt(e){
    if(e.pointerId!==joyId)return;
    const point=localPoint(e,joy),x=point.x-joy.offsetWidth/2,y=point.y-joy.offsetHeight/2;
    const div=Math.max(joy.offsetWidth*.43,Math.hypot(x,y));stick.x=x/div;stick.y=y/div;
    knob.style.transform='translate('+stick.x*27+'px,'+stick.y*27+'px)'
  }
  joy.addEventListener('pointerdown',e=>{if(joyId!=null||e.button!==0||events.dismiss())return;interrupt();joyId=e.pointerId;joy.setPointerCapture(e.pointerId);tilt(e)});
  joy.addEventListener('pointermove',tilt);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(type,e=>{if(joyId===e.pointerId)endTilt()});
  function axisKeys(a,b){return held.has(a)||held.has(b)?1:0}
  function canStep(x,z,oldY){
    if(!world.walkable(x,z))return false;
    return abs(H(x,z)-oldY)<.59
  }
  function rideStep(dt,steer,throttle,rapid){
    yaw-=clamp(steer,-1,1)*dt*1.85;
    // Drag to look around while parked. Turn toward the camera when setting off.
    const target=clamp(throttle,-1,1);
    const speed=target*(target<0?2:rapid?10:7);
    const braking=speed*ride.speed<0||abs(speed)<abs(ride.speed);
    const change=dt*(braking?16:7);
    ride.speed+=clamp(speed-ride.speed,-change,change);
    if(!thirdPerson)heading=yaw;
    else if(steer||ride.speed)heading+=difference(heading,yaw)*(1-exp(-dt*12));
    const distance=ride.speed*dt,n=max(1,Math.ceil(abs(distance)/.18));
    for(let i=0;i<n&&distance;i++){
      const x=p.x-sin(heading)*distance/n,z=p.z-cos(heading)*distance/n;
      if(!world.ridable(x,z)||abs(H(x,z)-H(p.x,p.z))>.12){
        dismount();events.toast('前方禁止骑行，已自动下车');break
      }
      p.x=x;p.z=z;ride.distance+=distance/n
    }
  }
  function moveStep(dt,ax,az,rapid){
    // A comfortable campus walking pace, with Shift reserved for the run.
    const speed=flying?(rapid?109:41):(rapid?5.1:2.25);
    desired.set(ax,0,az);if(desired.length()>1)desired.normalize();desired.applyAxisAngle(up,yaw).multiplyScalar(speed);
    velocity.lerp(desired,1-exp(-dt*13.9));
    if(velocity.lengthSq()<.0001)velocity.set(0,0,0);
    const dx=velocity.x*dt,dz=velocity.z*dt;
    if(flying){
      p.x=clamp(p.x+dx,LIMITS[0],LIMITS[2]);p.z=clamp(p.z+dz,LIMITS[1],LIMITS[3]);
      const vertical=(held.has('KeyQ')?-1:0)+(held.has('KeyE')?1:0);
      if(vertical)agl=clamp(agl+vertical*dt*(rapid?64:26),5.7,358);
      if(moved){
        const floor=H(p.x,p.z);
        p.y=max(floor+4.75,mix(p.y,floor+agl,1-exp(-dt*5.6)))
      }
    }else if(moved){
      const n=max(1,Math.ceil(hypot(dx,dz)/.225));
      for(let i=0;i<n;i++){
        const oldY=H(p.x,p.z),x=p.x+dx/n,z=p.z+dz/n;
        if(canStep(x,z,oldY)){p.x=x;p.z=z}
        else if(canStep(x,p.z,oldY))p.x=x;
        else if(canStep(p.x,z,oldY))p.z=z
      }
    }
  }
  function step(dt){
    if(events.isModal())return;
    const startX=p.x,startZ=p.z,wasTour=!!tour;
    navTime-=dt;infoTime-=dt;
    if(tour){reel(dt)}
    else if(way)walkStep(dt);
    else{
      const rapid=axisKeys('ShiftLeft','ShiftRight')||(!flying&&hypot(stick.x,stick.y)>.96);
      const ax=stick.x+axisKeys('KeyD','ArrowRight')-axisKeys('KeyA','ArrowLeft');
      const az=stick.y+axisKeys('KeyS','ArrowDown')-axisKeys('KeyW','ArrowUp');
      if(ride)rideStep(dt,ax,-az,rapid);
      else moveStep(dt,ax,az,rapid);
      if(!flying&&moved){
        const foot=H(p.x,p.z);
        const height=foot+EYE;
        p.y=clamp(mix(p.y,height,1-exp(-dt*23)),foot+EYE-.105,foot+EYE+.105)
      }
    }
    if(moved&&infoTime<=0&&!tour){locate();infoTime=.45}
    if(navTime<=0){events.move?.(false);if(way)events.route(way);navTime=.122}
    const dx=p.x-startX,dz=p.z-startZ;
    const pace=dt&&!flying&&!wasTour?hypot(dx,dz)/dt:0;
    if(!ride&&pace>.03){
      heading+=difference(heading,atan2(-dx,-dz))*(1-exp(-dt*16));
      bob+=min(pace,5)*dt*3.1
    }
    zoom=mix(zoom,targetFov,1-exp(-dt*12));updateCamera(dt,pace)
  }
  const query=new URLSearchParams(location.search);
  const initial=byKey[query.get('view')]??0;
  visit(initial,!query.has('view'));
  events.view(thirdPerson);
  return {visit,step,toggleView,toggleBike,get riding(){return !!ride},stopTour,toggleTour,resetInput,teleport,walkTo,stopWay,takeFlight,nav,pose,
    get position(){return p},get thirdPerson(){return thirdPerson},
    follow,get touring(){return tour},get index(){return active},get aerial(){return flying},get yaw(){return yaw},
    get pitch(){return pitch},get route(){return way},get duration(){return duration},
    walkToView(i){const a=views[i];return walkTo({x:a.walk[0],z:a.walk[1]},a.name,i,true)},
    toggleRoute(){if(way){way.paused=!way.paused;events.route(way)}},
    cycleRate(){if(way){way.rate=way.rate===1?2:way.rate===2?4:1;if(!way.trail?.lap)speedRate=way.rate;events.route(way)}},
    raise(k){if(flying){agl=clamp(agl+k,5.7,358);moved=true}},
    resize(){if(!moved&&!tour&&!ride)pose(active,!flying);else updateCamera()},
    focusNorth(){interrupt();yaw=0;pitch=flying?-.69:.062;updateCamera()}
  }
}
