import * as T from 'three';
import {box,cyl,mesh,group,flatten,copyMany,TAU,std,stoneUV,v} from './core.js';
import letters from './letters.json' with {type:'json'};

export const posts=[-6.9875,-3.795,3.795,6.9875];
const PI=Math.PI, {sin,cos}=Math;
function carvings(material, dark, edge){
  // Rounded, two-tier ruyi relief on the cylindrical capital.
  const root=new T.Group();
  cyl(root,material,0,.545,0,.354,1.09,64);
  for(let y of [.015,.54,1.071]){
    cyl(root,edge,0,y,0,.361,.018,64);
    cyl(root,dark,0,y-.012,0,.357,.007,64)
  }
  const unit=new T.Group();
  function relief(fn,thickness,segments,mat){
    let pts=[];
    for(let i=0;i<=segments;i++){
      const [arc,y,rad]=fn(i/segments);
      pts.push(v(Math.sin(arc)*rad,y,Math.cos(arc)*rad));
    }
    mesh(unit,new T.TubeGeometry(new T.CatmullRomCurve3(pts),segments,thickness,5,false),mat);
  }
  for(let s of [-1,1]){
    relief(t=>[s*(.047+.033*sin(6.05*t))+.06*sin(2*PI*t),.079+.364*t,.358],.010,10,material);
    relief(t=>[s*.093*(1-t)+.025*sin(2*PI*t),.48-.128*sin(PI*t)-.104*t,.363],.009,10,edge)
  }
  relief(t=>[.092*(1-.81*t)*cos(t*PI*2.7),.455+.047*(1-.8*t)*sin(t*PI*2.7),.363],.010,17,material);
  relief(t=>[.098*(1-.79*t)*cos(t*PI*2.5),.07+.039*(1-.79*t)*sin(t*PI*2.5),.365],.010,15,edge);
  flatten(unit);
  // Build just one master capital and share its four placements.
  const ornament=new T.Group();
  for(let tier=0;tier<2;tier++)for(let k=0;k<18;k++){
    const f=unit.clone();f.rotation.y=(k+.5*tier)*TAU/18;f.position.y=tier*.532;ornament.add(f)
  }
  root.add(ornament);return flatten(root)
}
function rosette(stone,bright,groove){
  const r=new T.Group();
  const plaque=cyl(r,stone,0,0,0,.332,.037,60);plaque.rotation.x=PI/2;
  const ring=(rad,tube,z,m)=>mesh(r,new T.TorusGeometry(rad,tube,6,44),m,0,0,z);
  ring(.332,.006,.014,groove); ring(.319,.009,.021,bright);ring(.295,.004,.018,groove);
  ring(.105,.009,.03,bright);ring(.073,.006,.034,groove);
  const pts=[],uv=[],indices=[],n=100;
  for(let j=0;j<=16;j++)for(let i=0;i<=n;i++){
    const t=j/16,a=i*TAU/n,flute=.5+.5*cos(8*a);
    const radius=(.094+(.151+.041*flute)*t);
    const h=.018+.027*Math.pow(sin(t*PI),.8)*(.18+.82*flute)+.008*(.5+.5*cos(t*PI*5.3))*flute;
    pts.push(radius*cos(a),radius*sin(a),h);uv.push(radius*cos(a),radius*sin(a));
    if(i<n&&j<16){const k=j*(n+1)+i;indices.push(k,k+n+1,k+1,k+n+1,k+n+2,k+1)}
  }
  const collar=new T.BufferGeometry();
  collar.setIndex(indices);collar.setAttribute('position',new T.Float32BufferAttribute(pts,3));collar.setAttribute('uv',new T.Float32BufferAttribute(uv,2));collar.computeVertexNormals();mesh(r,collar,stone);
  const hull=new T.SphereGeometry(1,12,8);
  for(let i=0;i<8;i++){
    const a=TAU*i/8;
    const petal=mesh(r,hull,bright,.174*cos(a),.174*sin(a),.044);
    petal.scale.set(.061,.022,.013);petal.rotation.z=a;
    const pearl=mesh(r,hull,bright,.253*cos(a+.39),.253*sin(a+.39),.029);
    pearl.scale.setScalar(.014)
  }
  mesh(r,hull,bright,0,0,.034).scale.set(.065,.065,.022);
  return flatten(r)
}
function scrollFoot(stone,bright,groove){
  // A stepped stone drum seen in profile. Local X points out of the gate.
  const base=new T.Group(),s=new T.Shape();
  s.moveTo(.331,.009);s.lineTo(1.739,.009);
  s.bezierCurveTo(1.74,.12,1.68,.17,1.58,.18);
  s.bezierCurveTo(1.56,.253,1.51,.285,1.412,.293);
  s.quadraticCurveTo(1.395,.393,1.243,.405);
  s.bezierCurveTo(1.39,.73,1.225,1.069,.978,1.158);
  s.bezierCurveTo(.798,1.217,.721,1.32,.704,1.559);
  s.bezierCurveTo(.794,1.575,.778,1.669,.682,1.666);
  s.lineTo(.33,1.666);s.closePath();
  const geo=new T.ExtrudeGeometry(s,{depth:.286,bevelEnabled:true,bevelSegments:2,bevelSize:.009,bevelThickness:.009,curveSegments:9});
  mesh(base,stoneUV(geo),stone,0,0,-.143);
  box(base,bright,.518,1.561,0,.385,.03,.312,.008);
  const flower=rosette(stone,bright,groove);
  for(let d of [-1,1]){
    const clone=flower.clone();clone.position.set(.869,.743,d*.159);clone.rotation.y=d<0?PI:0;base.add(clone);
    const points=[v(.396,1.607,d*.154),v(.609,1.606,d*.154),v(.67,1.364,d*.154),v(.78,1.205,d*.154),v(1.08,1.075,d*.154),v(1.234,.875,d*.154)];
    mesh(base,new T.TubeGeometry(new T.CatmullRomCurve3(points),17,.009,6),bright);
    const spiral=[v(.44,.256,d*.156),v(.74,.316,d*.156),v(1.12,.38,d*.156),v(1.236,.329,d*.156),v(1.19,.258,d*.156),v(1.15,.294,d*.156)];
    mesh(base,new T.TubeGeometry(new T.CatmullRomCurve3(spiral),16,.012,6),bright)
  }
  return flatten(base)
}
function writing(root,side,material){
  const front=side===1,scale=front?.001015:.000836;
  const loop=pts=>{
    let p=[];for(let i=0;i<pts.length;i+=2)p.push(new T.Vector2(pts[i]*scale,pts[i+1]*scale*(front?1.061:.99)));
    return p
  };
  const outlines=letters[front?'south':'north'].map(arr=>{
    const shape=new T.Shape(loop(arr[0]));for(let j=1;j<arr.length;j++)shape.holes.push(new T.Path(loop(arr[j])));return shape
  });
  const g=new T.ExtrudeGeometry(outlines,{depth:.024,bevelEnabled:true,bevelThickness:.0025,bevelSize:.002,bevelSegments:2});
  mesh(root,g,material,0,5.095,side*.266).rotation.y=front?0:PI;
}
function makeTile(glaze,highlight,recess){
  // Each module has an interlocking barrel, lotus end disc and a concave drip tile.
  const part=new T.Group();
  for(let j=0;j<4;j++){
    const z=.117+j*.151;
    const tile=cyl(part,glaze,0,0,z,.071,.176,16,.083);tile.rotation.x=PI*.5;
    const lip=cyl(part,highlight,0,0,z+.068,.079,.018,16,.074);lip.rotation.x=PI*.5;
  }
  const front=cyl(part,glaze,0,.002,.672,.079,.034,22);front.rotation.x=PI/2;
  mesh(part,new T.TorusGeometry(.068,.007,5,22),highlight,0,.002,.69);
  mesh(part,new T.TorusGeometry(.049,.005,4,18),recess,0,.002,.687);
  const kernel=new T.SphereGeometry(1,7,4);
  for(let i=0;i<6;i++){
    let a=i*PI/3;let q=mesh(part,kernel,highlight,.032*cos(a),.002+.032*sin(a),.69);
    q.scale.set(.019,.009,.007);q.rotation.z=a;
  }
  mesh(part,kernel,highlight,0,.002,.695).scale.setScalar(.014);
  return flatten(part)
}
function trough(glaze,hi){
  const base=new T.Group();
  const lip=new T.Shape();
  lip.moveTo(-.103,0);lip.quadraticCurveTo(0,-.047,.103,0);lip.lineTo(.103,-.024);lip.quadraticCurveTo(0,-.068,-.103,-.024);lip.closePath();
  const g=new T.ExtrudeGeometry(lip,{depth:.17,bevelEnabled:false,curveSegments:7});
  for(let i=0;i<4;i++)mesh(base,g,glaze,0,-.012-i*.006,.015+.153*i);
  const drip=new T.Shape();drip.moveTo(-.093,-.031);drip.quadraticCurveTo(0,-.066,.093,-.031);
  drip.bezierCurveTo(.094,-.089,.042,-.086,0,-.131);drip.bezierCurveTo(-.043,-.086,-.094,-.089,-.093,-.031);
  mesh(base,new T.ExtrudeGeometry(drip,{depth:.026,bevelSize:.003,bevelThickness:.005,bevelSegments:1,curveSegments:5}),hi,0,0,.637);
  const s=mesh(base,new T.SphereGeometry(.025,7,4),glaze,0,-.076,.664);s.scale.set(1.22,.8,.29);
  return flatten(base)
}
export function createGate(scene,grain) {
  const root=group(scene);root.name='珞珈门 · 2013';
  const surface=(c)=>std(c,{map:grain,bumpMap:grain,bumpScale:.0055,roughness:.77}),
    stone=surface(0xfffdf8),trim=surface(0xfffefc),side=surface(0xe0ddd6),seam=surface(0xa59f94);
  const body=group(root),caps=carvings(stone,side,trim),feet=scrollFoot(stone,trim,side),finials=[],drums=[];
  function ashlar(mat,x,y,z,w,h,d,bevel=.008){
    const m=box(body,mat,x,y,z,w,h,d,bevel);stoneUV(m.geometry);return m
  }
  for(const x of posts){
    const high=Math.abs(x)<5,top=high?8.4:7.91,shaft=top-1.06;
    const column=cyl(body,stone,x,shaft*.5,0,.3924,shaft,8);
    column.rotation.y=PI/8;stoneUV(column.geometry);
    const lower=cyl(body,side,x,.018,0,.396,.036,8);lower.rotation.y=PI/8;
    finials.push([x,0,0,top-1.09]);
    for(let dir of [1,-1])drums.push([x,0,dir*PI*.5,0]);
  }
  copyMany(root,caps,finials);copyMany(root,feet,drums);
  const green=std(0x157f79,{roughness:.29,metalness:.09}),bright=std(0x37ad9e,{roughness:.24,metalness:.07}),deep=std(0x185652,{roughness:.34});
  const tile=makeTile(green,bright,deep),channel=trough(green,bright);
  const capsX=[],troughX=[];
  for(const offset of [0,-5.39125,5.39125]){
    const main=offset===0,dy=main?0:-.49,w=main?6.872:2.477,top=6.975+dy,bottom=4.409+dy;
    ashlar(stone,offset,(top+bottom)/2,0,w,top-bottom,.531,.01);
    ashlar(side,offset,bottom+.038,0,w+.002,.075,.566,.011);
    ashlar(trim,offset,bottom+.078,0,w+.002,.033,.584,.005);
    ashlar(side,offset,5.706+dy,0,w,.06,.569);
    ashlar(trim,offset,5.794+dy,0,w,.12,.664);
    ashlar(side,offset,5.902+dy,0,w+.145,.105,.87);
    ashlar(trim,offset,6.436+dy,0,w+.034,.08,.665);
    for(let dir of [1,-1]){
      if(main){
        for(let s of [-1,1]){
          ashlar(seam,s*w/6,6.72,.266*dir,.009,.483,.002,0);
          ashlar(side,s*(w*.5-.143),5.069,.266*dir,.011,1.016,.004,0)
        }
        ashlar(side,0,5.579,.266*dir,w-.277,.012,.004,0)
      }
      const width=main?7.385:2.985,n=main?25:10,step=width/n;
      const eaves=group(body,offset,6.358+dy,dir*.283);eaves.rotation.y=dir===1?0:PI;
      const tilt=group(eaves);tilt.rotation.x=.391;
      box(tilt,side,0,-.146,.292,width+.105,.121,.617,.006);
      box(tilt,trim,0,-.094,.327,width+.107,.063,.6,.008);
      for(let i=0;i<=n;i++){
        const x=-width/2+i*step;
        const mat=new T.Matrix4().makeRotationY(dir===1?0:PI).multiply(new T.Matrix4().makeRotationX(.391)).setPosition(offset+dir*x,6.358+dy,dir*.283);
        capsX.push(mat);
        box(tilt,trim,x,-.204,.306,.127,.071,.609,.005);
        if(i<n)troughX.push(mat.clone().multiply(new T.Matrix4().makeTranslation(step/2,0,0)))
      }
    }
  }
  function place(source,matrices){
    source.traverse(o=>{
      if(!o.isMesh)return;
      const m=new T.InstancedMesh(o.geometry,o.material,matrices.length);
      matrices.forEach((x,i)=>m.setMatrixAt(i,x));m.castShadow=m.receiveShadow=true;root.add(m)
    })
  }
  place(tile,capsX);place(channel,troughX);
  writing(body,1,std(0x111923,{metalness:.27,roughness:.48}));writing(body,-1,std(0x173a35,{metalness:.24,roughness:.55}));
  flatten(body);
  return root;
}