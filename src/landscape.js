import * as T from 'three';
import {v,lcg,putInstances,TAU} from './core.js';
export function verge(scene){
  const r=lcg(9833),matrices=[],shades=[];
  const leaf=new T.BufferGeometry();
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.56,-.192,.05,-.17,-.146,.09,.24,0,.082,.5,.202,.07,.13,.15,.021,-.25,0,.005,.02
  ],3));leaf.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6]);leaf.computeVertexNormals();
  const dry=new T.MeshLambertMaterial({side:T.DoubleSide});
  const colors=[0x967745,0x916b32,0x918439,0x807537,0x6d6639,0x998557,0xc9ac6c];
  for(let i=0;i<855;i++){
    const x=(r()<.5?1:-1)*(11.48-10.1*r()**3.6),z=32-r()*73.5,s=.029+r()*.087;
    matrices.push(new T.Matrix4().makeRotationY(r()*TAU).scale(v(s,s,s)).setPosition(x,.0032+r()*.001,z));
    shades.push(new T.Color(colors[Math.floor(r()*colors.length)]).multiplyScalar(.67+.59*r()))
  }
  putInstances(scene,leaf,dry,matrices,false,true,shades);
  // Short, curved blades along the planted edges.
  const blade=new T.BufferGeometry(),verts=[],idx=[],tints=[];
  for(let i=0;i<19;i++){
    const a=r()*TAU,h=.06+r()*.224,x=r()*.28,z=r()*.26,co=Math.cos(a),si=Math.sin(a),j=i*5;
    verts.push(x,-.015,z,x+si*.011,-.015,z-co*.011,x+co*.046,h*.64,z+si*.046,x+co*.046+si*.012,h*.64,z+si*.046-co*.012,x+co*h*.72,h,z+si*h*.72);
    idx.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4);
    for(let q of [.34,.37,.88,.87,1.32])tints.push(q,q,q)
  }
  blade.setIndex(idx);blade.setAttribute('position',new T.Float32BufferAttribute(verts,3));blade.setAttribute('color',new T.Float32BufferAttribute(tints,3));blade.computeVertexNormals();
  const mm=[],cc=[];
  for(let i=0;i<2690;i++){
    const d=r()>.5?1:-1,x=d*(12.08+r()*2.26),z=35-r()*92;
    mm.push(new T.Matrix4().makeRotationY(r()*TAU).scale(v(.96,r()*.61+.44,.94)).setPosition(x,-.044,z));
    cc.push(new T.Color().setHSL(.18+.1*r(),.41,.29+.085*r()))
  }
  putInstances(scene,blade,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),mm,false,true,cc)
}

