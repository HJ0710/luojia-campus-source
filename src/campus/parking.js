import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {lcg,putInstances,v} from '../core.js';
const {abs,cos,sin,hypot,PI,round}=Math;

// One small, reusable set of meshes. Body colour, wheelbase and roof height
// vary per instance. All parked vehicles stay within a surveyed parking lot.
function vehicle(){
  const paint=[],trim=[];
  function part(g,tint){
    const geo=g.index?g.toNonIndexed():g;
    const attr=geo.getAttribute('position');
    if(tint!=null){
      const rgb=new T.Color(tint),data=[];
      for(let i=0;i<attr.count;i++)data.push(...rgb.toArray());
      geo.setAttribute('color',new T.Float32BufferAttribute(data,3))
    }
    geo.deleteAttribute('uv');
    (tint==null?paint:trim).push(geo)
  }
  function rect(x,y,z,w,h,d,tint,slope=0){
    part(new T.BoxGeometry(w,h,d).rotateX(slope).translate(x,y,z),tint)
  }
  function loft(rings,colour=null){
    const p=[],index=[];
    for(const [z,w,lo,hi] of rings){
      for(const [x,y] of [[-w*.92,lo],[-w,lo+.1],[-w,hi-.104],[-w*.878,hi-.029],[-w*.666,hi],[w*.666,hi],[w*.878,hi-.029],[w,hi-.104],[w,lo+.1],[w*.92,lo]])p.push(x,y,z)
    }
    for(let i=0;i+1<rings.length;i++)for(let j=0;j<10;j++){
      const n=i*10+j,m=i*10+(j+1)%10;
      index.push(n,n+10,m,m,n+10,m+10)
    }
    const last=10*(rings.length-1);
    for(let i=1;i<9;i++)index.push(0,i,i+1,last,last+i+1,last+i);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(index);g.computeVertexNormals();part(g,colour)
  }
  loft([[-2.215,.749,.28,.835],[-2.08,.868,.236,.90],[-1.64,.924,.19,.93],[-.32,.915,.19,.883],[1.2,.918,.19,.852],[1.71,.896,.226,.782],[2.1,.821,.252,.728],[2.21,.695,.32,.64]]);
  loft([[-1.694,.731,.844,.937],[-1.1,.796,.833,1.322],[-.74,.815,.835,1.421],[.393,.809,.824,1.405],[1.174,.777,.776,.879]],0x293d48);
  loft([[-1.12,.727,1.238,1.37],[-.749,.745,1.286,1.447],[.327,.742,1.275,1.44],[.51,.686,1.24,1.401]]);
  rect(0,.201,0,1.59,.101,4.04,0x243338);
  for(const s of [-1,1]){
    for(const z of [-1.37,1.35]){
      const wheel=(size,x,d,n,tint)=>part(new T.CylinderGeometry(size,size,d,n).rotateZ(PI*.5).translate(s*x,.323,z),tint);
      wheel(.323,.859,.233,14,0x222626);wheel(.214,.983,.038,14,0xb6b6ac);wheel(.128,1.003,.029,10,0x525b62)
    }
    rect(.814*s,1.109,-.183,.038,.47,.095,0x18282e);
    rect(.798*s,1.103,.772,.037,.63,.076,null,.883);
    rect(.783*s,1.135,-1.244,.07,.635,.111,null,-.897);
    for(const z of [-.879,.079])rect(.92*s,.754,z,.034,.048,.184,0xc5c4bb);
    rect(.944*s,.977,.698,.188,.113,.169);
    rect(.571*s,.666,2.102,.386,.125,.112,0xf6f0d2);
    rect(.561*s,.741,-2.177,.414,.137,.128,0xbe3930)
  }
  rect(0,.467,2.205,.955,.187,.052,0x203136);
  for(const z of [2.243,-2.236])rect(0,.499,z,.467,.139,.029,0x386498);
  return [mergeGeometries(paint),mergeGeometries(trim)]
}
export function parking(scene,world,small){
  const [shell,hardware]=vehicle();
  const carPaint=new T.MeshStandardMaterial({color:0xffffff,roughness:.36,metalness:.22,side:T.DoubleSide});
  const parts=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.16,side:T.DoubleSide});
  const options=[0xdddeda,0xededeb,0x303a43,0x647687,0x9a372b,0x9eabad,0x485c65];
  const random=lcg(94764),areas=new Map();
  const white=new T.MeshStandardMaterial({color:0xd9d6cc,roughness:.94,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
  const sample=(x,z)=>v(x,world.ground(x,z),z);
  for(const [x,z,a,car] of world.atlas.parking||[]){
    const id=round(x/225)+16*round(z/225);
    if(!areas.has(id))areas.set(id,{x,z,matrices:[],colors:[],stripe:[]});
    const b=areas.get(id),s=sin(a),c=cos(a);
    function at(u,f){return sample(x+c*u+s*f,z-s*u+c*f)}
    function line(u,t,du,dt){
      const q=[at(u-du,t-dt),at(u+du,t-dt),at(u-du,t+dt),at(u+du,t+dt)];
      for(const j of [0,2,1,1,2,3])b.stripe.push(q[j].x,q[j].y+.022,q[j].z)
    }
    for(const side of [-1,1])for(const t of [-1.2075,1.2075])line(side*1.34,t,.042,1.2075);
    for(const u of [-1.079,1.079])for(const t of [-2.37,2.37])line(u,t,.27,.045);
    if(!car)continue;
    const lift=at(random()*.18-.09,.18*random()-.09);
    const f=at(0,1.37).sub(at(0,-1.37)).normalize(),right=at(.896,0).sub(at(-.896,0)).normalize();
    const up=v().crossVectors(f,right).normalize();f.crossVectors(right,up);
    const basis=new T.Matrix4().makeBasis(right,up,f).setPosition(lift);
    basis.multiply(new T.Matrix4().makeRotationY((random()-.5)*.044));
    basis.scale(v(.94+random()*.072,.96+random()*.153,.927+random()*.106));
    b.matrices.push(basis);b.colors.push(new T.Color(options[car-1]))
  }
  for(const {matrices,colors,stripe,x,z} of areas.values()){
    const root=new T.Group();root.name='停车区';scene.add(root);
    putInstances(root,shell,carPaint,matrices,true,true,colors);
    const detail=putInstances(root,hardware,parts,matrices,!small,true);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(stripe,3));g.computeVertexNormals();
    const lines=new T.Mesh(g,white);root.add(lines);lines.receiveShadow=true;
    world.visualUpdates.push(({position:p})=>{
      const d=hypot(x-p.x,z-p.z);root.visible=d<(small?298:437);if(detail)detail.visible=d<(small?196:322)
    })
  }
}