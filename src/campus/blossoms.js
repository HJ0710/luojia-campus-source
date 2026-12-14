import * as T from 'three';
import {lcg} from '../core.js';

// Short-lived petals are emitted only around flowering crowns in range.
// Position comes from the shared scene clock, so hidden tabs and reduced
// motion need neither a second renderer nor an independent timer.
export function fallingCherry(scene,world,time,small){
  const trees=world.canopy.filter(a=>a.type===2);
  const n=small?310:590;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,0,.74, -.44,.09,.08, -.42,.19,-.34, -.22,.17,-.53,
    0,.07,-.42, .26,.21,-.56, .49,.22,-.29, .42,.1,.13, 0,-.083,0
  ],3));g.setIndex([8,0,1,8,1,2,8,2,3,8,3,4,8,4,5,8,5,6,8,6,7,8,7,0]);g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color:0xffffff,emissive:0x522a36,roughness:.86,side:T.DoubleSide});
  const cloud=new T.InstancedMesh(g,mat,n);cloud.frustumCulled=false;cloud.receiveShadow=true;
  cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);cloud.name='风吹落樱';scene.add(cloud);
  const random=lcg(79823),pi=2*Math.PI,matrix=new T.Matrix4(),spin=new T.Quaternion(),v=new T.Vector3(),scale=new T.Vector3(),angle=new T.Euler();
  const samples=Array.from({length:n},(_,i)=>{
    cloud.setColorAt(i,new T.Color().setHSL(.945+.042*random(),.57+random()*.34,.84+.156*random()));
    return {theta:pi*random(),rho:Math.sqrt(random())*2.85,offset:random(),delay:6.3+random()*4.6,size:.018+random()*.019}
  });
  const near=[],prev=new T.Vector3(1e4,0,0);
  world.visualUpdates.push((camera,force)=>{
    const p=camera.position;
    if(force||p.distanceToSquared(prev)>6.25){
      near.length=0;prev.copy(p);
      for(const a of trees){
        const d=(a.x-p.x)**2+(a.z-p.z)**2+(world.ground(a.x,a.z)+3-p.y)**2;
        if(d<24**2)near.push(a)
      }
    }
    cloud.visible=near.length!==0;if(!cloud.visible)return;
    let j=0;
    for(const a of near){
      const count=small?14:24;
      for(let i=0;i<count&&j<n;i++){
        const q=samples[(a.id*29+i)%n];
        const t=time.value,phase=(q.offset+t/q.delay)%1,s=t+q.theta;
        const x=a.x+q.rho*Math.sin(q.theta)+phase*1.68+Math.cos(s)*.38;
        const z=a.z+q.rho*Math.cos(q.theta)+Math.sin(s*1.3)*.48-phase*.64;
        const h=world.ground(x,z);
        const y=h+.037+Math.max(0,1-phase*1.17)*(a.height*.61+.22*Math.sin(s*2.2));
        const size=q.size*Math.min(1,phase*12,(1-phase)*8);
        angle.set(.91*Math.sin(s*3.09),q.theta+1.16*t,.83*Math.cos(s*2.73),'YZX');
        spin.setFromEuler(angle);
        cloud.setMatrixAt(j++,matrix.compose(v.set(x,y,z),spin,scale.setScalar(size)))
      }
    }
    cloud.count=j;cloud.instanceMatrix.needsUpdate=true
  })
}
