import * as T from 'three';
import {box,cyl,mesh,group,std,flatten,canvasTexture,lcg,v,putInstances} from '../core.js';

// Between the track and Friendship Square. Local +Z points toward the gate.
// The two side pavilions bridge Qiushi 2nd and 1st Roads at x=199.04,318.84.
export const TEACHING={x:258.94,y:34.55,z:684.48,yaw:-.00145};
const archRadius=3.69,spring=4.18,half=9.84,depth=24.8;
const {PI,sin,cos,abs}=Math;
export const schoolBlocks=[
  [-50.2,50.4,-9.09,8.72],[-36.05,36.44,8.65,10.44],[-9.96,10.22,9.94,16.7],
  ...[-59.9,59.9].flatMap(x=>[[x-half,x-archRadius,-11.55,13.18],[x+archRadius,x+half,-11.55,13.18]])
];
export function teachingDeck(x,z){
  if(abs(x)<10.37&&z>=16.55&&z<20.25)return Math.min(.54,(20.25-z)*.19);
  return null
}
function windowBays(){
  const rand=lcg(874);
  return canvasTexture(768,512,(c,w,h)=>{
    const pane=(x,y,ww,hh,fill)=>{c.fillStyle=fill;c.fillRect(x,y,ww,hh)};
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      c.save();c.translate(i*w/4,j*h/4);
      pane(0,0,192,128,'#3d5059');
      for(let x=4;x<184;x+=46){
        const grad=c.createLinearGradient(x,0,x+1,127);
        grad.addColorStop(0,rand()>.35?'#364d62':'#465b69');
        grad.addColorStop(1,rand()>.37?'#84a2a8':'#658691');
        pane(x,4,43,119,grad);
        if(rand()>.56){
          const b=rand()*87+25;
          pane(x,6,43,b,'#dddac7ba');for(let y=7;y<b;y+=3)pane(x,y,43,.5,'#acaaa899')
        }
        pane(x-2,3,2.55,122,'#cee0df');pane(x,38,46,2.5,'#d2dcdf');
        pane(x,4,44,7,'#24323588')
      }
      pane(2,2,189,3,'#a3b6bd');pane(2,122,189,4,'#cbd8d8');
      c.restore()
    }
  })
}
export function makeTeaching({grain,low=false}={}){
  const root=new T.Group(),rand=lcg(14994);
  const blue=std(0x70adc3,{map:grain}),blue2=std(0x4e88a2),stone=std(0xede9d9,{map:grain});
  const trim=std(0xe3e1d3),base=std(0x979e9c,{map:grain});
  const dark=std(0x3d5c6d),gray=std(0x8b9398),glass=std(0xd8e4e8,{map:windowBays(),roughness:.43,metalness:.07});
  const silver=std(0xb8c4c9,{metalness:.29,roughness:.57}),steel=std(0x899ba2,{metalness:.32});
  const sky=std(0x366d9e,{roughness:.35,metalness:.18});
  const windows=[],mullions=[],sills=[],randomPane=()=>Math.floor(rand()*16);
  function frame(x,y,z,w,h,s,mat=windows){
    const m=new T.Matrix4().makeRotationY(s>0?0:PI);
    m.scale(v(w,h,1));m.setPosition(x,y,z);
    mat.push([m,randomPane()])
  }
  function facade(x,z,w,count,from,to,s,center=false){
    const sign=Math.sign(s),gap=w/count,bw=gap*.715;
    for(let level=from;level<=to;level++){
      const y=level*3.78+2.24;
      for(let i=0;i<count;i++){
        const cx=x+gap*(i-(count-1)/2);
        if(center&&!level&&abs(cx)<4)continue;
        frame(cx,y,z+sign*.044,bw,2.22,sign);
        sills.push(new T.Matrix4().makeScale(bw+.34,.124,.32).setPosition(cx,y-1.17,z+sign*.083));
        if(!low||center||level===0)for(const dx of [-(bw*.5+.075),bw*.5+.075]){
          mullions.push(new T.Matrix4().makeScale(.148,2.45,.18).setPosition(cx+dx,y,z+sign*.07))
        }
      }
      box(root,level===0||level===5?stone:blue2,x,y+1.46,z+sign*.048,w+.06,.137,.23)
    }
  }
  function cornice(cx,cz,w,d,yt){
    box(root,stone,cx,yt-.41,cz,w+.56,.41,d+.73);
    box(root,gray,cx,yt-.1,cz,w+.86,.2,d+1.04);
    box(root,trim,cx,yt+.052,cz,w+.72,.153,d+.84);
    box(root,gray,cx,yt+.144,cz,w-.19,.08,d-.19);
    for(const s of [-1,1])box(root,trim,cx,yt+.32,cz+s*(d/2-.06),w,.474,.159)
  }
  function bridge(cx){
    const cz=.78,zs=cz+depth/2,zn=cz-depth/2;
    // Extrude a true semicircular soffit through each pavilion.
    const shape=new T.Shape();shape.moveTo(-half,-1.4);shape.lineTo(-archRadius,-1.4);shape.lineTo(-archRadius,spring);
    shape.absarc(0,spring,archRadius,PI,0,true);shape.lineTo(archRadius,-1.4);
    shape.lineTo(half,-1.4);shape.lineTo(half,27.05);shape.lineTo(-half,27.05);shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth,curveSegments:low?9:18});
    mesh(root,g,blue,cx,0,zn);
    for(const side of [-1,1]){
      const z=side===1?zs:zn;
      const rim=mesh(root,new T.RingGeometry(archRadius,archRadius+.62,38,1,0,PI),trim,cx,spring,z+side*.08);
      if(side===-1)rim.rotation.y=PI;
      for(const s of [-1,1]){
        box(root,stone,cx+s*(archRadius+.31),spring*.5-.52,z+side*.068,.62,spring+1.04,.26);
        box(root,base,cx+s*(archRadius+.31),.2,z+side*.12,.79,1.3,.36);
        box(root,trim,cx+s*(half-.29),13.36,z+side*.085,.58,27.2,.27);
        box(root,stone,cx+s*(archRadius+.33),spring,z+side*.128,.97,.34,.41);
        facade(cx+s*6.92,z,4.52,1,0,1,side)
      }
      box(root,stone,cx,8.62,z+side*.13,19.9,.52,.5);
      facade(cx,z,18,5,2,6,side)
    }
    for(const s of [-1,1]){
      box(root,base,cx+s*4.03,.026,cz,.64,1.33,depth+.1);
      for(let i=0;i<4;i++)box(root,trim,cx+s*3.95,spring*.52,cz-8.71+i*5.81,.57,4.66,.22);
      box(root,blue2,cx+s*(half+.036),13.45,cz,.14,27.05,4.87)
    }
    cornice(cx,cz,19.68,depth,27.23);
    cyl(root,trim,cx,27.95,cz,5.83,1.43,32);
    cyl(root,blue2,cx,28.54,cz,5.94,.38,32);
    cyl(root,silver,cx,28.85,cz,6.09,.19,32);
    mesh(root,new T.SphereGeometry(5.93,32,13,0,PI*2,0,PI*.5),silver,cx,28.89,cz).scale.y=.697;
    for(let j=0;j<12;j++){
      const rib=mesh(root,new T.TorusGeometry(5.975,.063,5,18,PI*.5),steel,cx,28.93,cz);
      rib.scale.y=.69;rib.rotation.y=PI*j/6
    }
    cyl(root,steel,cx,33.04,cz,.295,.29,16);
    cyl(root,silver,cx,33.76,cz,.054,1.38,9)
  }
  for(const s of [-1,1])bridge(s*59.9);
  box(root,blue,.2,12.79,-.15,100.94,28.27,17.64);
  box(root,blue,.4,12.79,8.96,73.7,28.27,2.46);
  box(root,blue,0,12.79,12.32,19.68,28.27,8.69);
  for(const s of [-1,1]){
    facade(s*43.97,8.67,13.18,4,0,6,1);
    facade(s*23.58,10.19,26.87,8,0,6,1);
    facade(s*30.16,-8.97,39.8,12,0,6,-1);
    for(const dx of [10.34,23.58,36.63])box(root,trim,s*dx,13.27,10.31,.34,26.73,.32);
    for(const side of [1,-1]){
      const z=side===1?16.665:-8.97;
      box(root,trim,s*9.56,13.28,z,.72,26.71,.51);
      box(root,stone,s*4.93,13.28,z,.49,26.71,.29)
    }
  }
  facade(0,16.665,17.78,5,0,6,1,true);facade(0,-8.97,18.82,5,0,6,-1,true);
  cornice(.13,-.02,100.28,18.16,26.95);
  cornice(.41,9.64,73.6,1.43,26.94);
  cornice(0,12.78,19.68,8.40,27.52);
  const barrel=mesh(root,new T.CylinderGeometry(2.56,2.56,19.22,16,1,true,-PI*.5,PI),sky,0,27.11,.45);
  barrel.rotation.x=-PI/2;
  const portico=group(root,0,0,16.85);
  box(portico,dark,0,2.22,-.082,8.7,3.54,.21);
  for(let x=-4.3;x<4.4;x+=1.075)box(portico,silver,x,2.28,.058,.075,3.55,.089);
  box(portico,stone,0,4.09,1.22,11.29,.38,3.22);
  box(portico,blue2,0,4.37,1.22,11.42,.22,3.38);
  for(const x of [-5.06,5.06]){cyl(portico,stone,x,2.19,2.02,.235,3.61,12);cyl(portico,base,x,.65,2.02,.342,.52,12)}
  for(let i=0;i<3;i++)box(root,base,0,.54-i*.174-.63,18.53+i*.49,19.95,1.26,2.46-i*.04);
  // Reuse one vertex buffer per material. Individual window panes reference
  // a deterministic 4x4 texture atlas with subtly different blades and glass.
  flatten(root);
  const side=new T.BoxGeometry();
  putInstances(root,side,trim,sills);putInstances(root,side,stone,mullions);
  const dst=[],uv=[],ix=[];
  for(const [m,n] of windows){
    const start=dst.length/3;
    for(const [u,w] of [[0,0],[1,0],[1,1],[0,1]]){
      dst.push(...v(u-.5,w-.5,0).applyMatrix4(m).toArray());uv.push((u+n%4)*.25,(w+(n>>2))*.25)
    }
    ix.push(start,start+1,start+2,start,start+2,start+3)
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(dst,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);geo.computeVertexNormals();mesh(root,geo,glass,0,0,0,false);
  return root
}