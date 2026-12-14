// The wall face follows the water TIN edge for edge. Cap offsets are mitred
// at its original corners. No slab spans a bend, even at the 5 cm east return.
import * as T from 'three';
import {lcg,mesh,std} from '../core.js';
import {DECK,WATER,landings} from '../xinghu-level.js';

const {min,max,round,hypot,floor,sqrt}=Math;
const bed=WATER-.2,soffit=DECK-.104;
const clamp=x=>min(1,max(0,x));
const ease=x=>x*x*(3-2*x);

// A seamless field of differently sized quarried stones. Colour and height
// share the same warped cell boundaries, so the joint relief follows the
// mortar. The damp stripe is indexed by elevation above the actual water.
function rubble(){
  const w=768,h=192,nx=18,nz=7,rand=lcg(40532);
  const diffuse=new Uint8Array(w*h*4),relief=new Uint8Array(w*h);
  const colours=[[152,145,121],[142,136,122],[180,165,133],[150,140,126],[184,177,155],
    [128,129,115],[165,163,147],[165,154,129],[183,179,166],[137,134,123],[164,151,120]];
  const cells=Array.from({length:nx*nz},()=>({
    x:.084+rand()*.832,y:.086+rand()*.828,tone:colours[floor(rand()*colours.length)],
    tilt:rand()*.34-.17,weather:rand(),depth:rand()*.28+.64
  }));
  const grid=[];
  for(let j=-1;j<=nz;j++)for(let i=-1;i<=nx;i++){
    const a=cells[((j+nz)%nz)*nx+(i+nx)%nx];grid.push({...a,x:a.x+i,y:a.y+j});
  }
  function noise(n,k){
    const knots=Array.from({length:k},()=>rand()-.5);
    return Float32Array.from({length:n},(_,i)=>{
      const u=i*k/n,j=floor(u);return knots[j]+(knots[(j+1)%k]-knots[j])*ease(u-j);
    });
  }
  const wave=noise(w,19),speck=noise(w,151),stain=noise(w,43),coarse=noise(w,7);
  const band=noise(h,17),fleck=noise(h,53),shade=noise(h,8);
  const stride=nx+2;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const grit=rand()-.5,chip=rand()-.5;
    const x=i*nx/w+.089*band[j]+.039*fleck[j]+.029*grit;
    const y=j*nz/h+.13*wave[i]+.055*speck[i]+.033*chip;
    const base=max(0,min(nz-1,floor(y)))*stride+max(0,min(nx-1,floor(x)));
    let first=10,second=10,rock;
    for(let k=base;k<=base+2*stride;k+=stride)for(let q=k;q<=k+2;q++){
      const b=grid[q],dx=b.x-x,dy=b.y-y,d=dx*dx+dy*dy;
      if(d<first){second=first;first=d;rock=b}
      else if(d<second)second=d;
    }
    const edge=sqrt(second)-sqrt(first),inside=ease(clamp((edge-.029)*16));
    const bevel=ease(clamp((edge-.025)*6)),surface=(y-rock.y)*rock.tilt;
    const blot=wave[(i+3*j)%w]*.6+shade[j]*.43+speck[(i+2*j)%w]*.42+stain[i]*.68;
    const level=bed-WATER+j*(soffit-bed)/(h-1);
    const tide=.095+.047*wave[i]+.025*speck[i]+.02*grit;
    const wet=clamp((tide-level+.025)*17),salt=clamp(1-Math.abs(level-tide-.038)*32);
    const moss=clamp((.3-level)*2.1+.95*blot+.47*coarse[i]+.41*rock.weather-.41+.18*chip);
    const grain=grit*27+chip*15+blot*19+salt*32-((grit>.44&&chip<-.28)?47:0);
    const gain=(.84+.16*bevel+surface)*(1-.38*wet)*(1-.19*clamp((.125-soffit+WATER+level)*8));
    const k=j*w+i;
    for(let c=0;c<3;c++){
      const mortar=c<2?86:78,lichen=c===0?81:c===1?89:48;
      const dry=mortar+(rock.tone[c]-mortar)*inside;
      diffuse[k*4+c]=min(255,max(0,((dry+(lichen-dry)*moss)*gain+grain)));
    }
    diffuse[k*4+3]=255;
    relief[k]=round(255*clamp(bevel*(rock.depth+surface*.45)+grit*.054+.055*blot));
  }
  function texture(bytes,format,space){
    const t=new T.DataTexture(bytes,w,h,format);t.colorSpace=space;
    t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
  }
  return {map:texture(diffuse,T.RGBAFormat,T.SRGBColorSpace),
    bumpMap:texture(relief,T.RedFormat,T.NoColorSpace),bumpScale:.014};
}

// Indexed strips with a hard normal at each change of direction. Paint the
// long variations in shade per vertex, independent of the repeating grain.
function strips(){
  const p=[],n=[],uv=[],colors=[],idx=[];
  const norm=new T.Vector3(),v=new T.Vector3();
  function strip(a,b,c,d,start,end,v0,v1,light,dark=light){
    const k=p.length/3;
    norm.subVectors(b,a).cross(v.subVectors(d,a)).normalize();
    for(const q of [a,b,c,d]){
      p.push(q.x,q.y,q.z);n.push(norm.x,norm.y,norm.z);
      const x=round(255*((q===a||q===b)?light:dark));colors.push(x,x,x);
    }
    uv.push(start,v0,start,v1,end,v1,end,v0);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  function geometry(){
    const g=new T.BufferGeometry();g.setIndex(idx);
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
    g.computeBoundingSphere();return g;
  }
  return {strip,geometry};
}

export function xinghuBank(scene,world,assets={}){
  const shore=world.tin.shore;
  if(!shore?.length)return;
  const root=new T.Group();root.name='星湖 · 块石驳岸';scene.add(root);
  const wall=strips(),cap=strips(),rand=lcg(437),N=shore.length;
  let length=0;
  const ring=shore.map(([x,z],i)=>{
    const [xx,zz]=shore[(i+1)%N],dx=xx-x,dz=zz-z,len=hypot(dx,dz),s=length;
    length+=len;
    return {x,z,len,s,dx:dx/len,dz:dz/len,light:.71+.27*rand()};
  });
  const repeats=round(length/6.25)/length;
  for(const [i,a] of ring.entries()){
    const b=ring[(i+N-1)%N],m=1+a.dx*b.dx+a.dz*b.dz;
    // The shoreline runs clockwise in x/z. The positive normal is lakeward.
    a.mx=(a.dz+b.dz)/m;a.mz=-(a.dx+b.dx)/m;
    // The bridge ends meet the shoreline obliquely. Carry the coping beneath
    // both corners of the first flagstone, leaving the walking surface flush.
    const d=min(...landings.map(([x,z])=>hypot(a.x-x,a.z-z)));
    a.lip=.036+.15*ease(clamp((3.5-d)/1.85));
  }
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%N];
    const pos=(q,y,off)=>new T.Vector3(q.x+q.mx*off,y,q.z+q.mz*off);
    const lo=a.s*repeats,hi=(a.s+a.len)*repeats;
    wall.strip(pos(a,bed,0),pos(a,soffit,0),pos(b,soffit,0),pos(b,bed,0),lo,hi,.003,.997,a.light,b.light);
    // At each corner the neighbouring runs use identical cross-sections.
    // Cut the diagonal joints within a run, never across a shoreline bend.
    const profile=q=>[pos(q,soffit,0),pos(q,soffit,q.lip-.011),pos(q,soffit+.012,q.lip),
      pos(q,DECK-.014,q.lip),pos(q,DECK,q.lip-.014),pos(q,DECK,-.346)];
    const A=profile(a),B=profile(b),depth=[0,.056,.072,.15,.17,.55];
    const slabs=max(1,round(a.len/1.18));
    const joint=a.len>.52?.011/a.len:0;
    let from=A;
    function section(f,g,light){
      const to=g===1?B:A.map((v,i)=>v.clone().lerp(B[i],g));
      for(let k=1;k<A.length;k++){
        const tint=light*(k<2?.46:k<4?.8:1);
        cap.strip(from[k-1],from[k],to[k],to[k-1],(a.s+a.len*f)*.67,(a.s+a.len*g)*.67,depth[k-1],depth[k],tint);
      }
      from=to;
    }
    for(let k=0;k<slabs;k++){
      const start=k/slabs;
      if(joint)section(start,start+joint,.28);
      section(start+joint,(k+1)/slabs,.76+.23*rand());
    }
  }
  mesh(root,wall.geometry(),std(0xffffff,{...rubble(),vertexColors:true,roughness:.98}),0,0,0,false).name='星湖 · 水痕与块石';
  const coping=std(0xe8deca,{vertexColors:true,map:assets['granite-color']??null,
    normalMap:assets['granite-normal']??null,normalScale:new T.Vector2(.31,.31),
    polygonOffset:true,polygonOffsetFactor:-.8,polygonOffsetUnits:-1,roughness:.89});
  mesh(root,cap.geometry(),coping,0,0,0,false).name='星湖 · 石压顶';
  return root;
}
