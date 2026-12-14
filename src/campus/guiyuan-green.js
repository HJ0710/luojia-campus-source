import * as T from 'three';
import {canvasTexture,lcg,mesh,putInstances,std,v,TAU} from '../core.js';
import {guiyuanBank,guiyuanBankHeight,guiyuanWall} from '../guiyuan.js';

const {bed,upper,north,turn}=guiyuanWall;
const {sin,cos}=Math;

// One continuous texture across the entire central facing. Stains follow
// runoff, while the smaller leaf clusters only interrupt parts of the finish.
function greenFinish(small){
  const rand=lcg(1445675331),vine=lcg(1445675332);
  const map=canvasTexture(small?1024:2048,small?86:172,(ctx,w,h)=>{
    const grid=Float32Array.from({length:512*48},()=>rand()-.5);
    function noise(x,y){
      const i=Math.floor(x),j=Math.floor(y),k=j*512+i;
      let u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);
      return (grid[k]*(1-u)+grid[k+1]*u)*(1-v)+(grid[k+512]*(1-u)+grid[k+513]*u)*v;
    }
    const image=ctx.createImageData(w,h),p=image.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/w,t=y/h,k=4*(y*w+x);
      const broad=noise(u*19,t*2.8),patch=noise(u*85,t*8.7),speck=noise(u*336,t*31);
      const streak=noise(u*196+1.4*broad+1,t*2.2);
      const damp=Math.max(0,t-.6+.12*patch)*78;
      const cover=Math.min(1,Math.max(0,.28+1.46*broad+.9*patch+.64*speck));
      const light=14*(1-t)+22*broad+22*patch+26*speck+13*streak+19*(rand()-.5)-damp;
      p[k]=110+light-37*cover;p[k+1]=129+light-18*cover;p[k+2]=83+light-32*cover;p[k+3]=255;
    }
    ctx.putImageData(image,0,0);
    ctx.scale(h,h);
    for(let i=0;i<88;i++){
      const x=vine()*w/h,t=vine(),length=.08+vine()**2*.7;
      const start=t<.62?0:t-.56,phase=vine()*TAU;
      const tone=vine()<.5?'#314e2c':'#466525';
      for(let j=0;j<length*78;j++){
        const f=j/(length*78),a=phase+f*9,side=j%2?1:-1;
        const px=x+sin(a)*.029+side*(.009+vine()*.052)*(1-.65*f),py=start+f*length;
        const r=(.007+vine()*.012)*(1-.37*f);
        ctx.fillStyle=tone;ctx.globalAlpha=.48;
        ctx.beginPath();ctx.ellipse(px,py+.008,r,r*.68,side*.86,0,TAU);ctx.fill();
        ctx.fillStyle=vine()<.5?'#78964a':'#9cab62';ctx.globalAlpha=.32+vine()*.33;
        ctx.beginPath();ctx.ellipse(px,py,r,r*.6,side*.86,0,TAU);ctx.fill();
      }
    }
  });
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  return std(0xffffff,{map,bumpMap:map,bumpScale:.014,vertexColors:true,roughness:.96,side:T.DoubleSide});
}

// Keep the existing wall and joint coordinates. All strips share
// the same projection so that the weathering continues across their edges.
export function guiyuanFacing(root,base,small){
  const {u,south,walk}=guiyuanWall,p=[],uv=[],colors=[],bottom=base-.15;
  function panel(x,a,b,lo,hi,tint){
    for(const [z,y] of [[a,lo],[b,lo],[b,hi],[a,lo],[b,hi],[a,hi]]){
      p.push(x,y,z);uv.push((z-north)/(south-north),(y-bottom)/(walk-bottom));
      colors.push(tint,tint,tint);
    }
  }
  panel(u,north,south,bottom,walk,1);
  for(let i=1;i<12;i++){
    const z=north+(south-north)*i/12;
    panel(u-.006,z-.017,z+.017,base+.26,walk-.05,.85);
  }
  for(let i=1;i<=5;i++)panel(u-.005,north,south,base+i*.52,base+i*.52+.019,.87);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  mesh(root,geo,greenFinish(small)).name='桂园操场 · 中央挡墙正面';
}

// Preserve every break in the surveyed profile. Use shared vertices across the
// breaks for smooth lighting, and bake soft contact shade into the grass.
function grass(root,assets,plants){
  const p=[],uv=[],colors=[],index=[],rows=Math.ceil((turn-north)/.43);
  let column=0;
  for(let i=1;i<guiyuanBank.length;i++){
    const [a]=guiyuanBank[i-1],[b]=guiyuanBank[i],n=Math.ceil((b-a)/.39);
    for(let j=i===1?0:1;j<=n;j++,column++){
      const x=a+(b-a)*j/n,y=guiyuanBankHeight(x);
      for(let r=0;r<=rows;r++){
        const z=north+(turn-north)*r/rows,k=p.length/3;
        p.push(x,y,z);uv.push(x/3.1,-z/3.1);
        let shade=1;
        for(const plant of plants){
          const d=((x-plant.x)**2+(z-plant.z)**2)/(plant.width**2);
          if(d<1)shade=Math.min(shade,1-.52*(1-d)**2);
        }
        const patch=.10*sin(x*1.38+z*.46)+.065*cos(x*.68-z*1.77);
        colors.push(shade*(.97+patch),shade*(.96+patch*.53),shade*(.91-patch));
        if(column&&r)index.push(k-rows-2,k-rows-1,k,k-rows-2,k,k-1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();
  const mat=std(0xcad1a2,{map:assets['grass-color']??null,normalMap:assets['grass-normal']??null,
    normalScale:new T.Vector2(.53,.53),vertexColors:true,roughness:1});
  mesh(root,g,mat,0,0,0,false).name='桂园操场 · 护坡草地';
}

// Offset the stems and vary their reach instead of using a domed outline.
// The lower third of a broadleaf atlas cell contains the base of the twig.
function sprays(small){
  const rand=lcg(4451),p=[],uv=[],colors=[],normals=[],index=[];
  for(let j=0;j<(small?15:26);j++){
    const a=j*2.39996,r=rand()**.55,h=(1-.44*r)*(.65+.56*rand()),w=.23+.19*rand();
    const u=rand()<.5?.25:.75,t=rand()<.5?.25:.75,k=p.length/3;
    const direction=v(.65*cos(a),.95,.65*sin(a)).normalize();
    for(const [side,top] of [[-1,0],[1,0],[1,1],[-1,1]]){
      const span=r*(.23+.37*top),s=side*w,light=top?1.07+.23*h:.37;
      p.push(span*cos(a)-s*sin(a),h*(top-.26),span*sin(a)+s*cos(a));
      normals.push(...direction);uv.push(u+side*.246,t+(top-.5)*.492);
      colors.push(light,light,light);
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new T.BufferGeometry();
  for(const [key,array,size] of [['position',p,3],['normal',normals,3],['uv',uv,2],['color',colors,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(array,size));
  g.setIndex(index);return g;
}

export function guiyuanGreen(root,assets,world,small){
  const rand=lcg(1445675330),plants=[],matrices=[],colors=[];
  const palette=[0x658741,0x789b45,0x537b40,0x90a74f,0x60844b];
  for(let i=0;i<28;i++){
    const x=bed+1+rand()*(upper-bed-2),z=north+1+rand()*(turn-north-2);
    const count=4+Math.floor(rand()*6),angle=rand()*TAU,shade=palette[Math.floor(rand()*palette.length)];
    const size=.64+.57*rand();
    for(let j=0;j<count;j++){
      const a=angle+j*2.39996,d=Math.sqrt(j/count),px=x+cos(a)*d*1.08,pz=z+sin(a)*d*1.84;
      const width=size*(.94+rand()*.31-.44*d),height=width*(.54+.55*rand());
      const margin=width*.78;
      if(px<bed+.13+margin||px>upper-.28-margin||pz<north+margin||pz>turn-margin)continue;
      const slope=(guiyuanBankHeight(px+.18)-guiyuanBankHeight(px-.18))/.36;
      const m=new T.Matrix4().makeRotationZ(Math.atan(slope)).multiply(new T.Matrix4().makeRotationY(rand()*TAU));
      m.scale(v(width,height,width*(.72+.27*rand()))).setPosition(px,guiyuanBankHeight(px)-.025,pz);
      matrices.push(m);colors.push(new T.Color(shade).multiplyScalar(.83+.37*rand()));
      plants.push({x:px,z:pz,width});
    }
  }
  grass(root,assets,plants);
  // The forest is created after the sports batch. Bind its live material once
  // on the first scene update, avoiding another atlas, shader and wind clock.
  let foliage;
  world.visualUpdates.push(({position})=>{
    if(!foliage){
      const leaf=world.trees?.root.children.find(o=>o.material?.isMeshLambertMaterial&&o.material.alphaTest>0);
      if(!leaf)return;
      foliage=putInstances(root,sprays(small),leaf.material,matrices,false,true,colors);
      foliage.name='桂园操场 · 坡面簇生矮灌木';
    }
    foliage.visible=root.position.distanceToSquared(position)<(small?195:290)**2;
  });
}
