import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {group,canvasTexture,TAU} from './core.js';
import {ankle} from './campus/runners.js';

const {sin,cos,atan2,hypot,acos,exp,min,max}=Math;
const {lerp,clamp,smoothstep}=T.MathUtils;

// Build each rigid section in joint space, then draw it as one coloured mesh.
// Forward is local -Z. Lengths are metres, angles are radians.
function section(parent,material,build){
  const pieces=[];
  function place(geo,color,x,y,z,tilt=0,roll=0){
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');
    g.rotateX(tilt).rotateZ(roll).translate(x,y,z);
    const rgb=new T.Color(color),n=g.attributes.position.count;
    const colors=new Float32Array(3*n);
    for(let i=0;i<n;i++)rgb.toArray(colors,3*i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(g)
  }
  const oval=(color,x,y,z,w,h,d,tilt,roll)=>place(new T.SphereGeometry(1,16,12).scale(w,h,d),color,x,y,z,tilt,roll);
  const box=(color,x,y,z,w,h,d,r=.008,tilt,roll)=>place(new RoundedBoxGeometry(w,h,d,1,r),color,x,y,z,tilt,roll);
  const fabric=(color,depth,profile)=>place(new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),20).scale(1,1,depth),color,0,0,0);
  build(oval,box,fabric,place);
  const mesh=new T.Mesh(mergeGeometries(pieces),material);
  mesh.receiveShadow=true;
  parent.add(mesh)
}

function student(root){
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
  const navy=0x173452,denim=0x32485e,trim=0xe4a348,ivory=0xfff5df,skin=0xe7a27b,hair=0x302324;
  const red=0xc8442d,leather=0x783f28,ochre=0xe69836,webbing=0x49332a;
  const pelvis=group(root),body=group(pelvis),head=group(body,0,.713,-.026);
  section(pelvis,cloth,(oval)=>oval(denim,0,.01,0,.174,.118,.122));
  section(body,cloth,(oval,box,fabric)=>{
    fabric(navy,.68,[[-.024,0],[-.024,.172],[.018,.178],[.05,.195],[.096,.189],[.17,.17],[.31,.191],[.432,.216],[.496,.211],[.529,.166],[.55,.094],[.54,0]]);
    for(const y of [-.018,.002])fabric(ivory,.68,[[y,.176],[y+.009,.179]]);
    fabric(skin,1,[[.51,.067],[.61,.063],[.651,.079]]);
    fabric(navy,.96,[[.526,.115],[.573,.09],[.573,.067]]);
    fabric(ivory,.97,[[.548,.106],[.557,.1]]);
    box(ivory,0,.252,-.129,.012,.446,.015);
    for(let i=0;i<5;i++)oval(trim,.003,.09+.086*i,-.141,.008,.008,.005);
    box(trim,-.087,.407,-.133,.049,.057,.011,.005);
    // Leather harness, canvas daypack, front pocket and enamel mountain patch.
    for(const s of [-1,1]){
      box(webbing,s*.144,.34,-.098,.047,.398,.046,.02,0,-s*.095);
      oval(leather,s*.126,.51,.014,.026,.045,.133);
      box(leather,s*.153,.209,.012,.04,.235,.198,.019,.55);
      box(trim,s*.145,.346,-.125,.048,.027,.013);
    }
    box(webbing,0,.489,.171,.126,.119,.03,.015);
    box(navy,0,.48,.17,.08,.082,.034);
    box(leather,0,.28,.182,.345,.434,.178,.079);
    box(ochre,0,.283,.208,.334,.429,.169,.073);
    box(leather,0,.109,.215,.331,.108,.157,.047);
    box(0xffb953,0,.406,.264,.324,.163,.093,.044);
    box(webbing,0,.261,.292,.266,.018,.037,.008);
    box(0xd8832f,0,.186,.301,.271,.15,.067,.026);
    box(leather,0,.177,.334,.082,.041,.009);
    box(ivory,0,.181,.34,.049,.008,.003);
    for(const s of [-1,1]){
      box(leather,s*.105,.339,.309,.034,.113,.017);
      box(trim,s*.105,.318,.321,.042,.028,.013);
      box(webbing,s*.105,.319,.329,.026,.012,.004)
    }
    oval(ivory,0,.41,.312,.046,.046,.004);
    oval(0x286164,0,.41,.315,.038,.038,.004);
    for(const s of [-1,1])box(ivory,s*.011,.41,.32,.009,.042,.003,.002,0,s*.6);
    box(0x487b82,.179,.236,.205,.065,.195,.071,.028);
    box(ivory,.179,.343,.205,.049,.03,.048);
    box(leather,.176,.179,.206,.075,.121,.082,.027)
  });
  section(head,cloth,(oval,box)=>{
    oval(skin,0,0,-.015,.111,.145,.123);
    oval(skin,0,-.041,-.041,.098,.105,.096);
    oval(hair,0,.03,.027,.123,.143,.127);
    oval(hair,0,-.014,.058,.111,.112,.089);
    for(const s of [-1,1]){
      oval(skin,s*.108,-.024,-.006,.023,.039,.023);
      oval(hair,s*.103,.023,-.047,.017,.059,.032);
      oval(hair,s*.04,-.02,-.133,.008,.012,.006);
      box(hair,s*.041,.006,-.133,.034,.008,.009,.004,0,s*.1);
      oval(hair,s*.075,-.06,.082,.036,.057,.042)
    }
    oval(skin,0,-.044,-.137,.015,.021,.016);
    box(0x954736,0,-.084,-.127,.035,.006,.005);
  });
  const cap=group(head),helmet=group(head);
  section(cap,cloth,(oval,box)=>{
    oval(red,0,.099,.005,.139,.11,.155);
    oval(red,0,.066,-.137,.138,.015,.107,-.13);
    oval(0x9a3023,0,.063,.009,.142,.033,.155);
    oval(red,0,.068,.01,.141,.033,.157);
    oval(hair,0,.054,.157,.062,.037,.009);
    box(0x962f23,0,.044,.163,.132,.023,.013);
    box(trim,-.035,.043,.171,.029,.021,.008);
    oval(0x982d23,0,.208,0,.016,.009,.016);
    oval(ivory,0,.116,-.147,.035,.032,.007)
  });
  section(helmet,cloth,(oval,box)=>{
    oval(navy,0,.032,.014,.154,.154,.166);
    oval(red,0,.06,.014,.158,.157,.17);
    oval(ivory,0,.068,.015,.045,.155,.173);
    oval(red,0,.067,-.13,.153,.018,.095);
    for(const s of [-1,1]){
      oval(navy,s*.129,-.026,.004,.023,.065,.064);
      box(webbing,s*.092,-.089,-.034,.015,.122,.02,.005,.34,-s*.53)
    }
  });
  const limbs=[-1,1].map(s=>{
    const arm=group(body,s*.214,.456,0),elbow=group(arm,0,-.307,0);
    const thigh=group(pelvis,s*.097,0,0),shin=group(thigh,0,-.445,0),foot=group(shin,0,-.445,0);
    section(arm,cloth,(oval,box,fabric)=>{
      oval(ivory,0,-.009,0,.084,.09,.091);
      fabric(ivory,1.09,[[-.348,0],[-.331,.054],[-.28,.065],[-.189,.068],[-.067,.08],[0,.082]]);
      fabric(navy,1.1,[[-.148,.074],[-.099,.079]]);
      fabric(trim,1.1,[[-.128,.078],[-.116,.079]])
    });
    section(elbow,cloth,(oval,box,fabric)=>{
      fabric(ivory,1.05,[[-.285,.043],[-.221,.058],[-.183,.058],[-.058,.065],[0,.06],[.046,0]]);
      fabric(navy,1.05,[[-.3,.038],[-.253,.054]]);
      fabric(trim,1.06,[[-.283,.047],[-.275,.05]]);
      oval(skin,0,-.347,-.003,.039,.083,.052);
      oval(skin,-s*.025,-.341,-.04,.018,.045,.023,.35)
    });
    section(thigh,cloth,(oval,box,fabric)=>{
      fabric(denim,1.18,[[-.497,0],[-.474,.066],[-.404,.073],[-.336,.078],[-.194,.085],[-.058,.095],[.046,.085],[.085,0]]);
      box(0x3d5368,s*.029,-.066,.098,.109,.11,.019,.009,.13)
    });
    section(shin,cloth,(oval,box,fabric)=>{
      fabric(denim,1.14,[[-.428,.052],[-.369,.064],[-.313,.058],[-.161,.073],[-.054,.07],[0,.072],[.045,0]]);
      fabric(0x506983,1.15,[[-.426,.057],[-.387,.064]])
    });
    section(foot,cloth,(oval,box)=>{
      box(0x382f2e,0,-.078,-.05,.136,.019,.287,.009);
      box(ivory,0,-.057,-.05,.14,.039,.294,.017);
      box(ivory,0,-.026,-.05,.133,.076,.282,.033);
      box(navy,0,.002,-.009,.134,.097,.198,.032);
      box(red,0,.002,.084,.109,.051,.022);
      for(let i=0;i<3;i++)box(ivory,0,.035-i*.011,-.072-.019*i,.094,.009,.012)
    });
    return {s,arm,elbow,thigh,shin,foot}
  });
  return {pelvis,body,head,limbs,cap,helmet}
}

// A step-through electric scooter. Only the wheels move relative to the chassis.
function scooter(parent){
  const frame=group(parent),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.17});
  frame.name='电动车';
  const teal=0x138884,mint=0x56ccc0,cream=0xfff1cc,black=0x192730,grey=0x39505a,alloy=0xb8cacc;
  const radius=.25;
  const wheels=[-.55,.55].map(z=>{
    const axle=group(frame,0,radius,z);
    section(axle,paint,(oval,box,_,place)=>{
      place(new T.TorusGeometry(.199,.051,12,36).rotateY(Math.PI/2),0x181c25,0,0,0);
      place(new T.TorusGeometry(.154,.014,8,32).rotateY(Math.PI/2),alloy,0,0,0);
      for(let i=0;i<5;i++){
        const a=TAU*i/5;
        box(grey,0,.105*cos(a),.105*sin(a),.052,.104,.027,.006,a)
      }
      for(const s of [-1,1]){
        oval(black,s*.026,0,0,.036,.091,.091);
        oval(alloy,s*.053,0,0,.015,.057,.057)
      }
    });
    return axle
  });
  section(frame,paint,(oval,box,_,place)=>{
    // Battery enclosure, rubber footboard, rear fairing and saddle.
    box(teal,0,.145,-.093,.39,.112,.681,.048);
    box(black,0,.205,-.104,.384,.027,.62);
    box(teal,0,.408,.19,.302,.496,.386,.08,-.16);
    box(teal,0,.569,.376,.374,.237,.68,.106,.068);
    box(cream,0,.642,.356,.369,.048,.626,.022,.068);
    box(black,0,.699,.332,.355,.136,.645,.066,.053);
    box(grey,0,.737,.351,.338,.072,.602,.036,.053);
    box(black,0,.33,.718,.155,.28,.032,.01,-.38);
    box(cream,0,.325,.749,.18,.104,.02,.008,-.38);
    box(black,0,.564,.704,.255,.098,.049,.022);
    box(0xf23b26,0,.565,.731,.214,.064,.028,.014);
    // Front shield, steering column, lamp and instrument panel.
    box(teal,0,.48,-.482,.343,.641,.164,.076,.24);
    box(mint,0,.723,-.54,.36,.208,.175,.075,.24);
    box(black,0,.887,-.502,.074,.301,.081,.034,.29);
    box(grey,0,1.053,-.45,.557,.038,.041,.018);
    box(teal,0,1.05,-.491,.328,.149,.181,.067);
    oval(black,0,1.05,-.57,.111,.068,.034);
    oval(cream,0,1.05,-.584,.097,.055,.032);
    box(black,0,1.098,-.413,.147,.071,.03,.013,-.65);
    box(mint,0,1.104,-.397,.105,.035,.009,.004,-.65);
    place(new T.TorusGeometry(.285,.027,8,24,2.38).scale(1,1,2.7).rotateZ(.38).rotateY(Math.PI/2),teal,0,.25,-.55);
    for(const s of [-1,1]){
      box(black,s*.066,.392,-.533,.026,.307,.037,.012,.12);
      box(grey,s*.071,.251,.394,.045,.062,.406,.021);
      box(alloy,s*.087,.368,.486,.033,.283,.033,.013,-.48);
      box(cream,s*.184,.56,.36,.012,.024,.379,.006,.068);
      box(alloy,s*.154,.732,.658,.027,.031,.194,.013,-.34);
      box(0xffac2e,s*.14,.543,.684,.043,.031,.031);
      box(black,s*.254,1.055,-.414,.155,.044,.045,.02);
      box(alloy,s*.233,1.061,-.476,.154,.012,.012,.005);
      box(black,s*.232,1.142,-.482,.014,.19,.014,.005,0,-s*.55);
      oval(black,s*.298,1.222,-.488,.077,.047,.028);
      oval(0xa4d5df,s*.298,1.222,-.478,.067,.04,.024)
    }
    box(alloy,0,.765,.743,.33,.03,.029,.014)
  });
  return {frame,roll(distance){for(const wheel of wheels)wheel.rotation.x-=distance/radius}}
}

// A walking foot travels backwards at ground speed for half a stride. Blend
// into the same flight and heel lift used by the athletes on the track.
function stride(t,length,run){
  const swing=max(0,2*t-1),u=swing*swing*(3-2*swing);
  const [forward,height,angle]=ankle(t,length);
  return [lerp((.25-min(t,.5)+u*.5)*length,forward,run),
    lerp(.088+.126*sin(Math.PI*swing)**2,height,run),
    lerp(-.41*sin(TAU*swing),angle,run)]
}

export function createPlayer(scene,sky){
  const root=group(scene);
  root.name='校园访客';root.visible=false;
  const {pelvis,body,head,limbs,cap,helmet}=student(root);
  let bike;
  // Campus shadows are cached. Move a soft contact shadow with the player
  // instead of rebuilding the whole directional shadow map on every step.
  const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    map:canvasTexture(64,64,g=>{
      const fill=g.createRadialGradient(32,32,0,32,32,32);
      fill.addColorStop(0,'#1c121ad0');fill.addColorStop(.42,'#19142382');fill.addColorStop(1,'#14101800');
      g.fillStyle=fill;g.fillRect(0,0,64,64)
    })});
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shade);
  const contact=shadow.clone();
  root.add(shadow,contact);contact.scale.set(.72,1,.52);contact.position.y=.012;
  let gait=0,speed=0,clock=0;
  function update(p,floor,facing,pace,dt,first,ride=null){
    root.visible=true;root.position.set(p.x,floor,p.z);root.rotation.set(ride?.slope??0,facing,0,'YXZ');
    if(ride&&!bike)bike=scooter(root);
    if(bike)bike.frame.visible=!!ride;
    helmet.visible=!!ride;cap.visible=!ride;
    contact.scale.z=ride?2.16:.52;
    head.visible=!first;
    const sun=sky.sunDir.value,k=.84/max(.38,sun.y),span=k*hypot(sun.x,sun.z);
    shadow.rotation.y=atan2(sun.x,sun.z)-facing;
    shadow.position.set(0,.01,-span).applyAxisAngle(T.Object3D.DEFAULT_UP,shadow.rotation.y);
    shadow.scale.set(.72,1,.65+span*2);
    if(ride){
      speed=gait=0;
      bike.roll(ride.distance);
      pelvis.position.set(0,.864,.16);
      body.position.y=0;body.rotation.set(-.14,0,0);head.rotation.set(.14,0,0);
      for(const {s,arm,elbow,thigh,shin,foot} of limbs){
        arm.rotation.set(.69,0,s*.164);elbow.rotation.x=1.02;
        thigh.rotation.x=1.27;shin.rotation.x=-1.34;
        foot.rotation.set(.07,-s*.055,0)
      }
      return
    }
    speed=lerp(speed,min(6,pace),1-exp(-dt*18));
    clock+=dt;
    const moving=smoothstep(speed,.03,1.2),run=smoothstep(speed,2.05,3.9);
    const length=lerp(1.53,2.38,run);
    gait=(gait+min(2.16,pace/length)*dt)%1;
    const phase=gait*TAU,wave=cos(phase),swing=sin(phase);
    const lift=lerp(-.043*wave*wave,-.058-.039*cos(2*(phase-.91)),run);
    pelvis.position.set(.014*swing*moving,.963+lift*moving,0);
    body.rotation.set(-.035-.19*moving*run,.13*swing*moving,.017*swing*moving);
    body.position.y=.004*sin(clock*2.4);
    head.rotation.set(.05+.13*run,.03*sin(clock*1.5)-body.rotation.y,0);
    for(const {s,arm,elbow,thigh,shin,foot} of limbs){
      const t=(gait+(s===1?0:.5))%1;
      const [z,h,tilt]=stride(t,length,run);
      const reach=lerp(s*.039,z,moving),down=pelvis.position.y-lerp(.088,h,moving);
      const bend=acos(clamp(hypot(reach,down)/.89,0,1));
      thigh.rotation.x=atan2(reach,down)+bend;
      shin.rotation.x=-2*bend;
      foot.rotation.x=tilt*moving-thigh.rotation.x-shin.rotation.x;
      foot.rotation.y=-s*.095*(1-moving);
      arm.rotation.z=s*(.098+.038*run+.013*sin(clock*2.2));
      arm.rotation.x=-.12-.011*s-.47*run+s*wave*moving*(.38+.37*run);
      elbow.rotation.x=.22+run*1.12+moving*.17
    }
  }
  return {update,hide(){root.visible=false;speed=gait=0}}
}
