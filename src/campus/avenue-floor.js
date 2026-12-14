import * as T from 'three';
import {canvasTexture,lcg,TAU} from '../core.js';
import {YING_SITE as site} from './ying.js';

const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
// The avenue climbs across the paving. Wrap the surface detail over the same
// triangles as the walk mesh, leaving the three stone stair approaches intact.
function plantingMap(){
  return canvasTexture(768,384,(ctx,w,h)=>{
    const rnd=lcg(372),img=ctx.createImageData(w,h),pixels=img.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const paved=x<h,u=(x%h+.5)/h*2-1,v=(y+.5)/h*2-1;
      const edge=Math.max(Math.abs(u),Math.abs(v)),r=Math.hypot(u,v),k=4*(x+y*w);
      const grain=(rnd()+rnd()-1)*49+Math.sin(x*.17+y*.21)*3;
      const earth=.63+.33*Math.min(1,r*1.65)+.08*Math.sin(x*.16)*Math.cos(y*.11);
      let light=(101+grain)*earth,alpha=1,green=.79,blue=.59;
      if(!paved){
        light=32+grain*.24;green=.94;blue=.66;
        alpha=.86*Math.pow(Math.max(0,1-r),1.8);
      }else if(edge>.60){
        const seam=Math.min(Math.abs(u),Math.abs(v));
        light=(edge>.684||edge<.616||seam<.004?70:edge<.628?194:158)+grain*.59;
        green=.96;blue=.89;
        if(edge>.70){alpha=.64*Math.exp(-20*(edge-.70));light=26}
      }else light*=1-.45*Math.exp(-24*(.60-edge));
      pixels[k]=light;pixels[k+1]=light*green;pixels[k+2]=light*blue;pixels[k+3]=255*alpha;
    }
    ctx.putImageData(img,0,0);
    // Mulch chips and moss fragments break up the soil at walking distance.
    for(let i=0;i<1450;i++){
      const x=h*(.208+rnd()*.584),y=h*(.208+rnd()*.584);
      ctx.fillStyle=['#30251e77','#bd9e745e','#655e347a','#392f2194'][i%4];
      ctx.beginPath();ctx.ellipse(x,y,.5+rnd()*3,.42+rnd(),rnd()*TAU,0,TAU);ctx.fill();
    }
  });
}

function rootSurfaces(rows,ground){
  const p=[],uv=[],indices=[],steps=10,n=steps+1;
  for(const tree of rows){
    const base=p.length/3,span=tree.paved?1.02:1.28;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i/steps,v=j/steps,a=(u*2-1)*span,b=(v*2-1)*span;
      const x=tree.x+a*c+b*s,z=tree.z-a*s+b*c;
      const rim=tree.paved&&Math.max(Math.abs(i-5),Math.abs(j-5))===3;
      p.push(x,ground(x,z)+(rim?.017:.009),z);
      uv.push(((tree.id%2?u:1-u)*.99+.005+(tree.paved?0:1))*.5,(tree.id%3?v:1-v)*.99+.005);
      const k=base+j*n+i;
      if(i<steps&&j<steps)indices.push(k,k+n,k+1,k+1,k+n,k+n+1);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const material=new T.MeshLambertMaterial({map:plantingMap(),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;mesh.name='樱花大道 · 树穴与树荫';
  mesh.userData.pits=rows.filter(t=>t.paved).length;
  return mesh;
}

// Stable patches at root edges and on the leeward side of the path. Petals
// follow the local fall of the paving. The stairs have their own higher mesh.
function drift(rows,ground,small){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,0,.65, -.40,.045,.05, -.31,.10,-.43, 0,.05,-.36, .34,.11,-.42, .43,.036,.06
  ],3));geometry.setIndex([0,5,3,5,4,3,3,2,1,0,3,1]);geometry.computeVertexNormals();
  const material=new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
  const count=small?93:174,mesh=new T.InstancedMesh(geometry,material,rows.length*count);
  mesh.name='樱花大道 · 路缘落樱';mesh.receiveShadow=true;
  const m=new T.Matrix4(),q=new T.Quaternion(),spin=new T.Quaternion(),up=new T.Vector3(0,1,0);
  const v=new T.Vector3(),normal=new T.Vector3(),color=new T.Color(),scale=new T.Vector3(),surface={};
  let index=0;
  for(const t of rows){
    const rnd=lcg(91082+t.id*47),side=rnd()<.48?1:-1,centre=rnd()*2-1;
    for(let i=0;i<count;i++){
      const r=rnd(),a=rnd()*TAU;
      let u,vv;
      if(i%4===0){u=side*(.75+.41*r*r);vv=Math.sin(a)*.85}
      else if(i%4===1){u=centre+Math.sin(a)*r*2.3;vv=.84+.32*r*Math.cos(a)}
      else {u=3.6*Math.cos(a)*r;vv=.42+Math.sin(a)*r*3.85}
      const x=t.x+c*u+s*vv,z=t.z-s*u+c*vv;
      const h=ground(x,z,surface),along=(x-site.x)*c-(z-site.z)*s;
      if(Math.abs(along)<3.25||Math.abs(along-54.88)<3.95||Math.abs(along+53.79)<3.05)continue;
      if(!['path','asphalt','edge'].includes(surface.name)||Math.max(Math.abs(u),Math.abs(vv))<.47)continue;
      normal.set(h-ground(x+.06,z),.06,h-ground(x,z+.06)).normalize();
      if(normal.y<.94)continue;
      q.setFromUnitVectors(up,normal).multiply(spin.setFromAxisAngle(up,TAU*rnd()));
      const size=.015+.018*rnd(),light=.69+.29*rnd();
      scale.set(size*(.72+rnd()*.28),size,size);
      const bias=Math.max(Math.abs(u),Math.abs(vv))<1?.022:.007;
      mesh.setMatrixAt(index,m.compose(v.set(x,h+bias,z),q,scale));
      mesh.setColorAt(index++,color.setRGB(1,.66+.22*rnd(),.75+.19*rnd()).multiplyScalar(light));
    }
  }
  mesh.count=index;mesh.computeBoundingSphere();return mesh;
}

export function avenueFloor(scene,world,small){
  const rows=[],surface={};
  for(const tree of world.canopy){
    if(tree.type!==2)continue;
    const dx=tree.x-site.x,dz=tree.z-site.z,u=dx*c-dz*s,v=dx*s+dz*c;
    if(u< -50||u>105||v<5||v>21)continue;
    world.ground(tree.x,tree.z,surface);
    if(surface.name==='path'||surface.name==='woodland')rows.push({x:tree.x,z:tree.z,id:tree.id,paved:surface.name==='path'});
  }
  if(!rows.some(t=>t.paved))return;
  const group=new T.Group();group.name='樱花大道 · 林下';scene.add(group);
  const centre=new T.Vector3(site.x+27*c+13*s,site.y+site.avenueHeight,site.z-27*s+13*c);
  let roots,petals;
  world.visualUpdates.push(({position})=>{
    const distance2=position.distanceToSquared(centre);
    if(distance2>(roots?173:152)**2){
      if(roots){
        for(const mesh of [roots,petals]){
          mesh.removeFromParent();mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();mesh.dispose?.();
        }
        roots=petals=null;
      }
      return;
    }
    if(!roots){
      roots=rootSurfaces(rows,world.ground);petals=drift(rows.filter(t=>t.paved),world.ground,small);
      group.add(roots,petals);
    }
    petals.visible=distance2<120**2&&Math.abs(position.y-centre.y)<21;
  });
  return group;
}
