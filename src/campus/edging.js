import * as T from 'three';
import {v,lcg,putInstances} from '../core.js';
const {hypot,abs,ceil,round,floor}=Math;
const routes=new Set(['自强大道','汉林西路','求是大道','求是一路','求是二路','樱花大道','桂园路','桂园一路','学府路','科技路','毕昇路','行政路','环山北路','环山南路','文体路','人文路','星湖路','学府东路','东湖南路']);

// Keep a traversable gap at junctions, paths, crossings and adjacent lanes.
// Samples both sides of the kerb against the actual triangulated land classes.
export function edging(scene,world,small){
  const lots=new Map(),sample={},rnd=lcg(48301);
  const rock=new T.MeshStandardMaterial({color:0xffffff,roughness:.87});
  const box=new T.BoxGeometry(),cast=new T.MeshStandardMaterial({color:0x4e5250,roughness:.74,metalness:.28});
  const lid=new T.CylinderGeometry(.32,.32,.048,16);
  const {roads,crossings}=world.atlas;
  function category(x,z){world.ground(x,z,sample);return sample.name}
  function lot(x,z){
    const id=round(x/213)+round(z/213)*31;
    if(!lots.has(id))lots.set(id,{x,z,block:[],tint:[],covers:[]});
    return lots.get(id)
  }
  for(const [id,name,width,minor,one,xy] of roads){
    if(!routes.has(name)||minor||width<4.75)continue;
    const half=width*.5;
    let since=20+rnd()*33;
    for(let i=2;i<xy.length;i+=2){
      const a=xy[i-2],b=xy[i-1],dx=xy[i]-a,dz=xy[i+1]-b,len=hypot(dx,dz);
      if(len<.04)continue;
      const n=ceil(len/(small?2.53:1.46)),ds=len/n,u=dx/len,w=dz/len;
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,xx=a+t*dx,zz=b+t*dz;
        if(xx<-368||xx>1570||zz<-1230||zz>912)continue;
        since+=ds;
        if(since>65.2&&name!=='樱花大道'){
          const x=xx+w*(half-.66),z=zz-u*(half-.66);
          if(category(x,z)==='asphalt'){
            const h=world.ground(x,z);
            const tangent=v(1,(world.ground(x+.5,z)-world.ground(x-.5,z)),0).normalize();
            const along=v(0,(world.ground(x,z+.5)-world.ground(x,z-.5)),1).normalize();
            const normal=along.clone().cross(tangent).normalize();
            lot(x,z).covers.push(new T.Matrix4().makeBasis(tangent,normal,along).setPosition(x,h-.013,z))
          }
          since=rnd()*12
        }
        for(const s of [-1,1]){
          const x=xx+s*w*(half+.11),z=zz-s*u*(half+.11);
          if(category(x-s*w*.38,z+s*u*.38)!=='asphalt')continue;
          if(!['grass','bed','edge','woodland'].includes(category(x+s*w*.34,z-s*u*.34)))continue;
          if(['asphalt','path','service','concrete','dirt'].includes(category(x+s*w*.82,z-s*u*.82)))continue;
          if(crossings.some(q=>abs(q[0]-x)<8&&abs(q[1]-z)<8&&hypot(q[0]-x,q[1]-z)<q[3]*.5+1.89))continue;
          const q1=v(x-u*ds*.5,0,z-w*ds*.5),q2=v(x+u*ds*.5,0,z+w*ds*.5);
          q1.y=world.ground(q1.x,q1.z);q2.y=world.ground(q2.x,q2.z);
          const front=q2.clone().sub(q1),right=v(w,0,-u);
          const middle=q1.clone().lerp(q2,.5),sub=lot(x,z);
          const scale=front.length();
          if(scale>ds*1.085||abs(middle.y-world.ground(x,z))>.149)continue;
          middle.y-=.074;
          const transform=new T.Matrix4().makeBasis(right,front.clone().normalize().cross(right),front.normalize());
          transform.scale(v(.215,.294,scale-.009)).setPosition(middle);
          sub.block.push(transform);sub.tint.push(new T.Color(0xbbb7ab).multiplyScalar(.82+rnd()*.23))
        }
      }
    }
  }
  for(const {x,z,block,tint,covers} of lots.values()){
    const pieces=putInstances(scene,box,rock,block,false,true,tint);
    const caps=putInstances(scene,lid,cast,covers,false,true);
    if(pieces)pieces.name='道路侧石';
    if(caps)caps.name='井盖';
    world.visualUpdates.push(({position:p})=>{
      const d=hypot(p.x-x,p.z-z);
      if(pieces)pieces.visible=d<(small?290:424);
      if(caps)caps.visible=d<239
    })
  }
}