import * as T from 'three';
import {box, canvasTexture, flatten, group, lcg, mesh, std, stoneUV} from '../core.js';

const PI = Math.PI;
const mix = T.MathUtils.lerp;

export const LIBRARY_SITE = Object.freeze({
  x: 364.95, y: 35.1, z: -291.55, yaw: -1.781,
  osm: 19725659, plazaWay: 1442863289, poolWay: 1443606750,
});
export const TEACHING_FIVE_SITE = Object.freeze({
  x: 277.65, y: 34.3, z: -376.25, yaw: -0.229,
  osm: 103751588, courtWay: 1472534529,
});
export const CONTEMPORARY_SITE = Object.freeze({
  x: 67.789, y: 25.65, z: -46.252, yaw: -2.250281,
  osm: 953298302, annexOsm: 953298303, forecourtWay: 1444044387,
});

// Rectangles are in each building's local coordinates, with the public front toward +Z.
const libraryVolumes = [
  {bounds: [-96.46,-69.47,-20.15,-6.43], height: 10.20, floors: 2, kind: 'terrace'},
  {bounds: [-89.95,-47.82,-64.92,-20.15], height: 28.00, floors: 8, kind: 'tower'},
  {bounds: [-69.47,-39.48,-18.80,-0.035], height: 10.01, floors: 2, kind: 'portico'},
  {bounds: [-39.48,-17.94,-18.81,-6.42], height: 12.52, floors: 3, kind: 'terrace'},
  {bounds: [-17.94,17.93,-18.82,-0.016], height: 11.58, floors: 2, kind: 'portico'},
  {bounds: [17.93,54.99,-43.54,-6.415], height: 19.80, floors: 5, kind: 'library'},
  {bounds: [17.93,54.95,-59.22,-43.54], height: 16.94, floors: 4, kind: 'terrace'},
  {bounds: [-16.72,17.93,-74.58,-18.80], height: 9.24, floors: 2, kind: 'terrace'},
  {bounds: [-47.83,-16.69,-74.58,-67.59], height: 10.83, floors: 2, kind: 'terrace'},
  {bounds: [-65.69,-47.83,-80.06,-64.92], height: 12.40, floors: 3, kind: 'terrace'},
  {bounds: [-97.52,-47.49,-116.92,-80.06], height: 17.23, floors: 4, kind: 'library'},
  {bounds: [-1.43,21.35,-103.0,-74.58], height: 9.95, floors: 2, kind: 'terrace'},
  {bounds: [-16.69,-1.43,-81.43,-74.58], height: 8.42, floors: 2, kind: 'terrace'},
  {bounds: [-47.50,-29.97,-103.01,-94.58], height: 11.73, floors: 3, kind: 'terrace'},
  {bounds: [-29.97,21.36,-131.11,-103.0], height: 15.82, floors: 4, kind: 'library'},
  {bounds: [-29.97,-1.43,-103.0,-94.59], height: 8.40, floors: 2, kind: 'terrace'},
  {bounds: [21.35,81.61,-95.67,-59.22], height: 12.45, floors: 3, kind: 'library'},
];
const teachingVolumes = [
  [-53.48,-9.0,-20.53,0.0],
  [-9.0,12.0,-21.27,-0.028],
  [12.0,53.55,-21.27,-0.049],
  [-8.55,11.58,-52.76,-21.27],
];
export const libraryBlocks = libraryVolumes.map(({bounds}) => [...bounds]);
export const teachingFiveBlocks = teachingVolumes.map(bounds => [...bounds]);

const libraryApproaches = [
  {x0:-64.94,x1:-44.01,rear:0.035,landing:1.49,front:4.68,rise:1.27,n:7},
  {x0:-11.73,x1:11.73,rear:0.014,landing:1.54,front:5.28,rise:1.40,n:8},
];
const teachingApproaches = [
  {x0:-7.75,x1:8.70,rear:0.011,landing:2.12,front:4.39,rise:1.12,n:7},
  {x0:-49.23,x1:-45.63,rear:0.045,landing:0.93,front:2.61,rise:0.86,n:5},
  {x0:46.12,x1:49.40,rear:0.045,landing:0.90,front:2.46,rise:0.83,n:5},
];

function approachHeight(approaches, x, z) {
  for (const a of approaches) {
    if (x < a.x0 || x > a.x1 || z < a.rear || z > a.front) continue;
    if (z <= a.landing) return a.rise;
    return a.rise * (a.front - z) / (a.front - a.landing);
  }
  return null;
}

export function libraryHeightAt(x,z) { return approachHeight(libraryApproaches,x,z); }
export function teachingFiveHeightAt(x,z) { return approachHeight(teachingApproaches,x,z); }

function shingles(color=[43,107,99]) {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return null;
  return canvasTexture(256,256, (ctx,w,h) => {
    const rand = lcg(9901);
    const image = ctx.createImageData(w,h);
    for (let y=0; y<h; y++) {
      const lap = Math.max(0, 1 - (y % 32) / 4);
      for (let x=0; x<w; x++) {
        const wave = Math.sin((x % 32) / 32 * PI);
        const tone = 23 * (wave-0.6) - 14 * lap + (rand()-0.5)*13;
        const i = (y*w+x)*4;
        image.data[i] = color[0] + tone;
        image.data[i+1] = color[1] + tone;
        image.data[i+2] = color[2] + tone;
        image.data[i+3] = 255;
      }
    }
    ctx.putImageData(image,0,0);
  });
}

function finishes(grain) {
  const stone = (color, scale=0.78) => {
    const mat = std(color,{map:grain ?? null,bumpMap:grain ?? null,bumpScale:0.014});
    mat.userData.stone = scale;
    return mat;
  };
  const enamel = shingles();
  return {
    wall: stone(0xd8d0bd), trim: stone(0xe1d6bd), white: stone(0xe4ded1),
    concrete: stone(0xbfb5a5), pavement: stone(0xc3b9a7), cap: stone(0xd5cbb5),
    roof: std(enamel ? 0xffffff : 0x326d67,{map:enamel,roughness:0.44,bumpMap:enamel,bumpScale:0.03}),
    roofCap: stone(0x989287,0.49), eaveShade: std(0x656e62), trimGreen: std(0x3c8074),
    stripe: std(0xada698), rail: std(0x777d78,{metalness:0.39,roughness:0.56}),
    frame: std(0x898b79), aluminum: std(0xaeb3ae), blind: std(0x666d66),
    lintel: std(0xb5aa93), bronze: std(0x7e5c32,{metalness:0.18,roughness:0.58}), shade: std(0x252d2e),
    glass: [0x536875,0x435560,0x677c84,0x566c6b,0x6d7668,0x485859]
      .map(color => std(color,{roughness:0.32,metalness:0.16})),
    stairs: stone(0xc9c3b7), aggregate: stone(0xaa9f90),
  };
}

function beam(parent,mat,x,y,z,w,h,d) {
  const part=box(parent,mat,x,y,z,w,h,d);
  if (mat.userData.stone) stoneUV(part.geometry,mat.userData.stone);
  return part;
}

function plane(parent,mat,w,h,x,y,z) {
  return mesh(parent,new T.PlaneGeometry(w,h),mat,x,y,z,false);
}

function panelGeometry(parent,mat,pts,uv) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv.flat(),2));
  g.computeVertexNormals();
  return mesh(parent,g,mat);
}

function localFace(parent,x,z,yaw=0) {
  const a=group(parent,x,0,z);
  a.rotation.y=yaw;
  return a;
}

function solidFootprint(parent,mat,range,y0,y1) {
  const [x0,x1,z0,z1]=range;
  return beam(parent,mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0);
}

function roofSection(parent,m,bounds,y,{rise=1.53,skirt=1.65,eave=0.52,low}={}) {
  const [x0,x1,z0,z1]=bounds;
  const x=(x0+x1)/2,z=(z0+z1)/2,w=(x1-x0)/2,d=(z1-z0)/2;
  const ox=w+eave,oz=d+eave;
  const ix=w-skirt,iz=d-skirt;
  const bands=low ? 5 : 10;
  for (let side=0;side<4;side++) {
    const edge=(u,t) => {
      const a=mix(ox,ix,t),b=mix(oz,iz,t);
      const height=y+rise*t+0.15*Math.pow(Math.abs(u),7)*(1-t)*(1-t);
      if(side===0)return [x+u*a,height,z+b];
      if(side===1)return [x+a,height,z-u*b];
      if(side===2)return [x-u*a,height,z-b];
      return [x-a,height,z+u*b];
    };
    const positions=[], underside=[], uv=[];
    const width=2*(side%2?oz:ox)/2.41;
    for(let i=1;i<=bands;i++) {
      const s=(i-1)/bands,t=i/bands;
      const a=edge(s*2-1,0), b=edge(t*2-1,0), c=edge(t*2-1,1), g=edge(s*2-1,1);
      positions.push(a,b,c,a,c,g);
      uv.push([s*width,0],[t*width,0],[t*width,0.65],[s*width,0],[t*width,0.65],[s*width,0.65]);
      const down=p=>[p[0],p[1]-0.133,p[2]];
      underside.push(down(a),down(c),down(b),down(a),down(g),down(c),a,down(a),down(b),a,down(b),b);
    }
    panelGeometry(parent,m.roof,positions,uv);
    panelGeometry(parent,m.eaveShade,underside,underside.map(()=>[0,0]));
  }
  solidFootprint(parent,m.roofCap,[x-ix-0.08,x+ix+0.08,z-iz-0.08,z+iz+0.08],y+rise-0.20,y+rise+0.055);
  for(const s of [-1,1]) {
    beam(parent,m.cap,x,y+rise+0.147,z+s*iz,2*ix+0.26,0.24,0.18);
    beam(parent,m.cap,x+s*ix,y+rise+0.147,z,0.18,0.24,2*iz+0.18);
  }
}

function glassBay(parent,m,x,y,z,w,h,{rows=1,cols=2,seed=0,casement=true}={}) {
  plane(parent,m.shade,w+0.155,h+0.13,x,y,z+0.024);
  const cw=w/cols,ch=h/rows;
  for(let i=0;i<cols;i++) {
    for(let j=0;j<rows;j++) {
      const tone=(seed+5*i+7*j)%11;
      plane(parent,m.glass[tone<6?tone: tone===10?2:0],cw-0.044,ch-0.039,
        x+(i+0.5-cols/2)*cw,y+(j+0.5-rows/2)*ch,z+0.045);
    }
  }
  for(let i=0;i<=cols;i++) plane(parent,m.aluminum,0.062,h+0.067,x+(i-cols/2)*cw,y,z+0.083);
  for(let i=0;i<=rows;i++) plane(parent,m.aluminum,w+0.061,0.058,x,y+(i-rows/2)*ch,z+0.085);
  if (casement) beam(parent,m.lintel,x,y-h/2-0.081,z+0.11,w+0.163,0.118,0.298);
}

function floorWindows(parent,m,length,height,floors,{low,kind,wide=false,minY=0.15,hidden=()=>false}={}) {
  const bayPitch=kind==='tower'?3.74:wide?3.24:3.55;
  const count=Math.max(1,Math.floor((length-0.92)/bayPitch));
  const pitch=(length-0.43)/count;
  const fh=(height-minY-0.55)/floors;
  const skip=kind==='tower'?0.52:0.75;
  for(let i=0;i<count;i++) {
    const x=(i+0.5-count/2)*pitch;
    for(let j=0;j<floors;j++) {
      if (kind==='tower' && ((i===0 && !wide) || (i+1===count && i%2===0))) continue;
      const y=minY+(j+0.54)*fh;
      if (hidden(x,y)) continue;
      const w=Math.min(pitch-skip,kind==='tower'?2.79:2.26);
      const h=Math.min(fh-0.81,kind==='terrace'?1.52:1.87);
      glassBay(parent,m,x,y,0,w,h,{rows:low?1:kind==='tower'?2:1,cols:low?1:kind==='tower'?3:2,
        seed:(i*j*11+5*j+7*i)%89,casement:!low});
      if(kind==='tower' && !low && (i%3===1 || i%3===2)) {
        const screen = w/4.3;
        for(let q=-1;q<=1;q++) plane(parent,m.cap,0.047,h*0.80,x+q*screen,y+0.08,0.177);
        for(const p of [-0.53,0.04,0.48]) plane(parent,m.cap,w,0.036,x,y+p*h*0.65,0.179);
      }
    }
    if(wide && kind!=='terrace' && i<count-1 && !hidden(x+pitch/2,height*0.76)) {
      beam(parent,m.trim,x+pitch/2,(height+minY)*0.5,0.183,kind==='tower'?0.32:0.23,height-minY,0.39);
    }
  }
  beam(parent,m.trim,0,height-0.054,0.022,length+0.02,0.18,0.345);
}

function upperHall(parent,m,bounds,base,height,low) {
  solidFootprint(parent,m.wall,bounds,base,base+height);
  const [x0,x1,z0,z1]=bounds;
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
  for(const [xx,zz,yaw,span] of [[x,z1,0,w],[x,z0,PI,w],[x1,z,PI/2,d],[x0,z,-PI/2,d]]) {
    const side=localFace(parent,xx,zz,yaw);
    const n=Math.max(1,Math.floor(span/2.57));
    for(let i=0;i<n;i++) {
      const q=(i+0.5-n/2)*span/n;
      glassBay(side,m,q,base+height*0.52,0,span/n*0.80,1.19,
        {cols:low?1:3,seed:i%5,casement:false});
    }
  }
  roofSection(parent,m,bounds,base+height+0.055,{rise:1.02,skirt:1.23,eave:0.47,low});
}

function textPlate(parent,text,{width,height,x,y,z,fg='#987042',background=null,kai=false}) {
  if (!globalThis.document&&!globalThis.OffscreenCanvas) return;
  const texture=canvasTexture(768,256,(ctx,w,h)=>{
    if(background){ctx.fillStyle=background;ctx.fillRect(0,0,w,h);}
    const lines=Array.isArray(text)?text:[text];
    ctx.fillStyle=fg;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font=lines.length>1
      ? '500 90px "KaiTi","STKaiti","Noto Serif SC",serif'
      : `600 ${Math.min(160, Math.floor(640 / lines[0].length))}px ${kai?'KaiTi,"Noto Serif SC",serif':'"Microsoft YaHei","Noto Sans SC",sans-serif'}`;
    lines.forEach((line,i)=>ctx.fillText(line,w/2,(i+0.5)*h/lines.length+4,w-20));
  });
  const ink = std(0xffffff,{map:texture,transparent:!background,alphaTest:0.18,roughness:0.65,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  plane(parent,ink,width,height,x,y,z);
}

function approaches(parent,m,items,low) {
  for (const a of items) {
    const w=a.x1-a.x0, x=(a.x0+a.x1)/2;
    beam(parent,m.stairs,x,(a.rise-0.20)/2,(a.rear+a.landing)/2,w,a.rise+0.20,a.landing-a.rear);
    const tread=(a.front-a.landing)/a.n;
    for(let i=0;i<a.n;i++){
      const y=a.rise*(1-i/a.n);
      beam(parent,m.stairs,x,(y-0.20)/2,a.landing+(i+0.5)*tread,w,y+0.20,tread+0.004);
      if(!low) beam(parent,m.concrete,x,y-0.013,a.landing+(i+1)*tread-0.016,w,0.031,0.040);
    }
    for(const s of [-1,1]){
      beam(parent,m.pavement,x+s*(w/2+0.20),a.rise/2-0.04,(a.landing+a.rear)/2,0.39,
        a.rise+0.06,a.landing-a.rear);
    }
  }
}

function portico(parent,m,volume,index,low) {
  const [x0,x1,z0,z1]=volume.bounds;
  const x=(x0+x1)/2,w=x1-x0,d=z1-z0;
  const h=volume.height, landing=index===2?1.27:1.40;
  const retraction=index===2?4.47:4.09;
  solidFootprint(parent,m.wall,[x0,x1,z0,z1-retraction],-2.40,h);
  solidFootprint(parent,m.trim,[x0,x1,z1-retraction-0.04,z1+0.23],h-2.34,h);
  solidFootprint(parent,m.concrete,[x0+0.25,x1-0.25,z1-retraction,z1+0.037],-0.51,landing);
  const face=localFace(parent,x,z1-retraction+0.051);
  const count=index===2?6:7;
  const pitch=(w-1.82)/count;
  for(let i=0;i<count;i++){
    const xx=(i+0.5-count/2)*pitch;
    glassBay(face,m,xx,landing+2.69,0,pitch-0.92,5.36,{cols:low?2:3,rows:low?2:3,seed:7*i,casement:false});
    const capY=h-1.52;
    glassBay(face,m,xx,capY,0,pitch*0.81,1.27,{cols:low?1:3,seed:i,casement:false});
  }
  for(let i=0;i<=count;i++) {
    const xx=x+(i-count/2)*pitch;
    const pt=0.84+(i===0||i===count?0.17:0);
    beam(parent,m.trim,xx,(landing+h-1.98)/2,z1-0.362,pt,h-1.98-landing,0.83);
    beam(parent,m.cap,xx,landing+0.143,z1-0.362,pt+0.28,0.29,1.00);
    beam(parent,m.white,xx,h-2.02,z1-0.362,pt+0.36,0.28,1.04);
  }
  beam(parent,m.lintel,x,h-2.22,z1+0.244,w+0.51,0.209,0.32);
  if(index===4){
    beam(parent,m.white,x,h-1.31,z1+0.255,11.34,1.59,0.081);
    textPlate(parent,'图 书 馆',{width:8.77,height:1.57,x,y:h-1.22,z:z1+0.309,fg:'#997745',kai:true});
  }
  roofSection(parent,m,[x0-0.08,x1+0.08,z0,z1],h+0.064,{rise:1.34,skirt:1.66,low});
  if(index===2) {
    upperHall(parent,m,[x0+2.59,x1+3.52,z0+1.34,z1-3.72],h+1.22,2.33,low);
  }
  for(const s of [-1,1]){
    const side=localFace(parent,s>0?x1:x0,z0+d/2-retraction/2,s*PI/2);
    floorWindows(side,m,d-retraction,h,2,{low,kind:'terrace',minY:1.26});
  }
}

function libraryBody(parent,m,index,entry,low) {
  const {bounds,height,floors,kind}=entry;
  if(kind==='portico'){portico(parent,m,entry,index,low);return;}
  const [x0,x1,z0,z1]=bounds;
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
  solidFootprint(parent,m.wall,bounds,-2.95,height);
  solidFootprint(parent,m.concrete,[x0-0.06,x1+0.06,z0-0.06,z1+0.06],-2.9,0.58);
  for(const [xx,zz,yaw,span,wide] of [[x,z1,0,w,true],[x,z0,PI,w,false],
    [x1,z,PI/2,d,false],[x0,z,-PI/2,d,false]]){
    const side=localFace(parent,xx,zz,yaw);
    const s=Math.sin(yaw),c=Math.cos(yaw);
    const hidden=(u,y)=>{
      const px=xx+c*u+s*0.42, pz=zz-s*u+c*0.42;
      return libraryVolumes.some(other=>{
        if(other===entry || y+1.05>other.height) return false;
        const [a,b,d,e]=other.bounds;
        return px>=a && px<=b && pz>=d && pz<=e;
      });
    };
    floorWindows(side,m,span,height,floors,{low,kind,wide,minY:0.58,hidden});
  }
  if(kind==='tower'){
    roofSection(parent,m,bounds,height+0.08,{rise:1.44,skirt:1.42,eave:0.54,low});
    upperHall(parent,m,[x0+1.28,x1-1.26,z0+1.52,z1-1.17],height+1.38,2.64,low);
    const ridge=[x0+w*0.30,x1-w*0.30,z0+d*0.27,z1-d*0.30];
    solidFootprint(parent,m.wall,ridge,height+4.85,height+5.62);
    roofSection(parent,m,ridge,height+5.66,{rise:1.45,skirt:1.3,eave:0.43,low});
    if(!low){
      for(const s of [-1,1]) {
        beam(parent,m.trim,x+s*w*0.42,height*0.53,z1+0.16,0.72,height*0.95,0.53);
      }
    }
  } else {
    roofSection(parent,m,bounds,height+0.11,{rise:kind==='library'?1.55:1.19,skirt:1.46,low});
    if(kind==='library' && w>28 && d>25 && index!==5) {
      upperHall(parent,m,[x0+w*0.14,x1-w*0.14,z0+d*0.15,z1-d*0.18],height+1.43,2.28,low);
    }
    if(index===5) {
      upperHall(parent,m,[x0+2.79,x1-1.73,z0+2.82,z1-4.83],height+1.51,2.72,low);
    }
  }
}

/** 文理学部新图书馆总馆，原点在西门前广场的下层铺装。 */
export function makeLibrary({grain,low=false}={}) {
  const root=new T.Group();
  root.name='武汉大学图书馆总馆';
  const m=finishes(grain);
  for(let i=0;i<libraryVolumes.length;i++) libraryBody(root,m,i,libraryVolumes[i],low);
  approaches(root,m,libraryApproaches,low);
  root.userData.site={...LIBRARY_SITE};
  return flatten(root);
}

function accentRoof(parent,m,x0,x1,z,y,low,d=1.58,h=1.34) {
  const a=[x0,y,z+0.36],b=[x1,y,z+0.36],c=[x1,y+h,z-d],e=[x0,y+h,z-d];
  const tiles=(x1-x0)/2.41;
  panelGeometry(parent,m.roof,[a,b,c,a,c,e],[[0,0],[tiles,0],[tiles,0.68],[0,0],[tiles,0.68],[0,0.68]]);
  beam(parent,m.trim,(x0+x1)/2,y-0.025,z+0.33,x1-x0+0.14,0.12,0.18);
  beam(parent,m.cap,(x0+x1)/2,y+h,z-d,x1-x0+0.21,0.17,0.23);
  for(const s of [-1,1]){
    const px=s>0?x1:x0;
    beam(parent,m.white,px,y+h/2,z-d*0.43,low?0.145:0.21,h,2.19);
  }
}

function airConditioner(parent,m,x,y,z,low) {
  beam(parent,m.cap,x,y,z,0.67,0.52,0.24);
  if (low) return;
  const fan = new T.CircleGeometry(0.153,10);
  mesh(parent,fan,m.blind,x+0.12,y,z+0.126,false);
  for(const offset of [-0.092,0.001,0.095]) beam(parent,m.aluminum,x+0.12,y+offset,z+0.128,0.29,0.016,0.029);
}

function fifthWing(parent,m,range,side,low) {
  const [x0,x1,z0,z1]=range;
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
  const h=20.86, levels=6;
  solidFootprint(parent,m.white,range,-1.85,h);
  solidFootprint(parent,m.concrete,[x0-0.06,x1+0.06,z0-0.06,z1+0.07],-1.75,0.43);
  solidFootprint(parent,m.roofCap,[x0+0.21,x1-0.24,z0+0.28,z1-0.26],h-0.15,h+0.10);
  for(const [xx,zz,yaw,span] of [[x,z1,0,w],[x,z0,PI,w],[x0,z,-PI/2,d],[x1,z,PI/2,d]]) {
    const face=localFace(parent,xx,zz,yaw);
    const isFront=yaw===0;
    const count=Math.max(3,Math.floor(span/(isFront?4.78:3.39)));
    const pitch=(span-0.67)/count;
    for(let i=0;i<count;i++){
      const bx=(i+0.5-count/2)*pitch;
      for(let story=0;story<levels;story++){
        if(!isFront&&i===0&&story===0)continue;
        const y=1.72+story*3.26;
        const width=pitch*(isFront?0.82:0.65);
        glassBay(face,m,bx,y,0,width,story===levels-1?1.08:1.69,
          {cols:low?2:isFront?5:3,rows:1,seed:((story+3)*7+4*i)%103,casement:!low});
        if(!low&&((i*3+story+4)%5)<2) airConditioner(face,m,bx+width*0.36,y-1.06,0.21,low);
      }
      if(isFront && i<count-1) {
        beam(face,m.cap,bx+pitch/2,10.33,0.135,0.144,h-0.36,0.29);
      }
    }
    for(let i=1;i<levels;i++) beam(face,m.trim,0,i*3.26+0.14,0.044,span-0.17,0.24,0.145);
    beam(face,m.trim,0,h-0.09,0.081,span+0.10,0.30,0.29);
  }
  const wingEdge=side<0?x0:x1;
  const railCenter=wingEdge-side*3.15;
  solidFootprint(parent,m.white,[railCenter-2.94,railCenter+2.94,z0+0.07,z1-0.02],h-0.16,22.27);
  beam(parent,m.cap,railCenter,22.38,z0+0.20,6.31,0.24,0.39);
  beam(parent,m.cap,railCenter,22.38,z1-0.02,6.31,0.24,0.39);
  const rr=[railCenter-3.14,railCenter+3.14];
  accentRoof(parent,m,rr[0],rr[1],z1+0.08,20.91,low);
  if(!low) {
    for(let i=0;i<4;i++){
      const x0=x+(i-1.5)*8.31;
      beam(parent,m.wall,x0,h+0.58,z-2.04+(i%2)*3.29,0.53,1.06,0.69);
    }
  }
}

function fifthPortico(parent,m,low) {
  const [x0,x1,z0,z1]=teachingVolumes[1];
  const center=0.47, bodyTop=22.16;
  solidFootprint(parent,m.white,[x0,x1,z0,-0.46],-1.91,bodyTop);
  solidFootprint(parent,m.roofCap,[x0+0.33,x1-0.20,z0+0.24,z1-0.42],bodyTop-0.12,bodyTop+0.06);
  for(const s of [-1,1]){
    const x=center+s*8.27;
    beam(parent,m.white,x,11.31,-0.25,2.86,22.7,0.87);
    beam(parent,m.trim,x,6.63,0.251,0.73,13.13,0.14);
    for(let i=0;i<6;i++){
      glassBay(parent,m,x,2.57+i*3.01,0.29,0.92,1.39,{cols:2,seed:i,casement:false});
    }
  }
  const w=13.68;
  glassBay(parent,m,center,9.31,-0.189,w,10.76,{cols:low?8:14,rows:low?6:11,seed:3,casement:false});
  beam(parent,m.trim,center,17.90,0.026,w+0.20,5.32,0.43);
  textPlate(parent,['自 强  弘 毅','求 是  拓 新'],{width:10.72,height:3.45,x:center,y:18.08,z:0.253,fg:'#8b6339',kai:true});
  accentRoof(parent,m,center-7.09,center+7.09,0.43,20.52,low,0.60,2.63);
  beam(parent,m.concrete,center,3.72,1.11,15.10,0.45,3.08);
  for(const s of [-1,1]){
    beam(parent,m.aggregate,center+s*6.62,2.02,2.18,1.04,3.94,1.04);
  }
  beam(parent,m.trimGreen,center,3.61,2.686,14.45,0.98,0.26);
  textPlate(parent,'第 五 教 学 楼',{width:9.9,height:0.857,x:center,y:3.58,z:2.835,fg:'#d7b87d'});
  glassBay(parent,m,center,2.35,0.18,11.44,2.46,{cols:low?4:8,rows:2,seed:6,casement:false});
  beam(parent,m.cap,center,0.30,-0.07,14.12,0.65,0.44);
}

function fifthAnnex(parent,m,low) {
  const r=teachingVolumes[3];
  const [x0,x1,z0,z1]=r,x=(x0+x1)/2,z=(z0+z1)/2;
  solidFootprint(parent,m.wall,r,-1.28,15.27);
  for(const [xx,zz,yaw,span] of [[x,z0,PI,x1-x0],[x0,z,-PI/2,z1-z0],[x1,z,PI/2,z1-z0]]) {
    floorWindows(localFace(parent,xx,zz,yaw),m,span,15.30,4,{low,kind:'library',minY:0.48});
  }
  roofSection(parent,m,r,15.35,{rise:1.24,skirt:1.22,eave:0.415,low});
  solidFootprint(parent,m.cap,[x0+2.55,x1-2.10,z0+2.61,z0+10.08],16.45,17.96);
}

/** 文理学部第五教学楼与后侧报告厅，原点在南侧入口广场。 */
export function makeTeachingFive({grain,low=false}={}) {
  const root=new T.Group();
  root.name='文理学部第五教学楼';
  const m=finishes(grain);
  fifthWing(root,m,teachingVolumes[0],-1,low);
  fifthWing(root,m,teachingVolumes[2],1,low);
  fifthPortico(root,m,low);
  fifthAnnex(root,m,low);
  approaches(root,m,teachingApproaches,low);
  root.userData.site={...TEACHING_FIVE_SITE};
  return flatten(root);
}

export const contemporaryFootprint = [
  [[-35,0],[-35.58,-16.31],[-10.96,-16.85],[10,-17.48],
    [5.20,-54.34],[23.89,-59.78],[35,0]],
  [[-36.12,-31.90],[-37.94,-83.91],[21.67,-94.58],
    [25.16,-75.47],[-19.54,-66.02],[-18.41,-31.92]],
];
export const contemporaryBlocks = [
  [-35.46,-11.15,-16.23,-0.08], [4.92,33.62,-16.20,-0.10],
  [11.14,23.81,-54.32,-16.60], [-36.13,-19.57,-82.56,-31.93],
  [-19.75,21.82,-84.10,-71.23],
];

function footprintPrism(parent,mat,outline,gnd,top) {
  const shape=new T.Shape();
  outline.forEach(([x,z],i)=>i ? shape.lineTo(x,-z) : shape.moveTo(x,-z));
  shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:top-gnd,bevelEnabled:false,curveSegments:1});
  g.rotateX(-PI/2);
  if(mat.userData.stone)stoneUV(g,mat.userData.stone);
  g.clearGroups();
  return mesh(parent,g,mat,0,gnd,0);
}

function hollowBrickMap() {
  if(!globalThis.document&&!globalThis.OffscreenCanvas)return null;
  return canvasTexture(256,64,(ctx,w,h)=>{
    const rng=lcg(471);
    ctx.fillStyle='#9c5a4b';ctx.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=8) {
      for(let x=-10;x<w;x+=14) {
        const v=(rng()-0.5)*15;
        const a=x+(y%16?7:0);
        ctx.fillStyle=`rgb(${Math.floor(173+v)},${Math.floor(108+v)},${Math.floor(85+v)})`;
        ctx.fillRect(a,y,13,7);
        ctx.fillStyle='#5e433c';ctx.fillRect(a+1,y+1,10,4);
        ctx.fillStyle='#c6846b';ctx.fillRect(a+1,y+5,10,1);
      }
    }
  });
}

function modernFinishes(grain) {
  const m=finishes(grain);
  const tile=shingles([46,139,143]);
  const brick=hollowBrickMap();
  m.modernTile=std(tile?0xffffff:0x2d868b,{map:tile,bumpMap:tile,bumpScale:0.024,roughness:0.4});
  m.terracotta=std(brick?0xffffff:0xa26352,{map:brick,roughness:0.89});
  m.modernWall=std(0xa7aaa1,{map:grain ?? null,bumpMap:grain ?? null,bumpScale:0.013,roughness:0.88});
  m.modernWall.userData.stone=0.77;
  m.modernTrim=std(0xb4b4aa,{map:grain ?? null,roughness:0.79});
  m.modernTrim.userData.stone=0.74;
  m.modernShade=std(0x657076,{roughness:0.84});
  m.frosted=std(0x8a9a99,{roughness:0.46,metalness:0.12});
  return m;
}

function canopyBand(parent,m,outerA,outerB,highA,highB,low,{eaves=17.84,ridge=23.40}={}) {
  const uSteps=low?7:16;
  const vSteps=low?5:12;
  const points=[], uv=[], underside=[], fascia=[], normals=[];
  const at=(u,v)=>{
    const y=eaves+(ridge-eaves)*Math.pow(v,1.84);
    return [
      mix(mix(outerA[0],outerB[0],u),mix(highA[0],highB[0],u),v),
      y,
      mix(mix(outerA[1],outerB[1],u),mix(highA[1],highB[1],u),v),
    ];
  };
  const width=Math.hypot(outerA[0]-outerB[0],outerA[1]-outerB[1])/2.41;
  const depth=(Math.hypot(outerA[0]-highA[0],outerA[1]-highA[1])+
    Math.hypot(outerB[0]-highB[0],outerB[1]-highB[1]))/6.2;
  const edgeA=at(0,0),edgeB=at(1,0),ridgeA=at(0,1);
  const winding=(edgeB[2]-edgeA[2])*(ridgeA[0]-edgeA[0])-(edgeB[0]-edgeA[0])*(ridgeA[2]-edgeA[2]);
  const indices=winding>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
  const unitNormal=(u,v)=>{
    const l=new T.Vector3(...at(Math.max(0,u-0.002),v));
    const r=new T.Vector3(...at(Math.min(1,u+0.002),v));
    const a=new T.Vector3(...at(u,Math.max(0,v-0.002)));
    const b=new T.Vector3(...at(u,Math.min(1,v+0.002)));
    return r.sub(l).cross(b.sub(a)).normalize().multiplyScalar(winding>0?1:-1).toArray();
  };
  const eaveBase=([x,,z])=>[x,eaves-0.22,z];
  const fillGable=(a,b)=>{
    const c=eaveBase(b),d=eaveBase(a);
    fascia.push(a,b,c,a,c,d);
  };
  for(let i=0;i<uSteps;i++){
    for(let j=0;j<vSteps;j++){
      const a=i/uSteps,b=(i+1)/uSteps,c=j/vSteps,d=(j+1)/vSteps;
      const domain=[[a,c],[b,c],[b,d],[a,d]];
      const face=domain.map(([x,y])=>at(x,y));
      const normal=domain.map(([x,y])=>unitNormal(x,y));
      const tile=[[a*width,c*depth],[b*width,c*depth],[b*width,d*depth],[a*width,d*depth]];
      for(const k of indices){points.push(face[k]);uv.push(tile[k]);normals.push(...normal[k]);}
      if(j===0){
        const f=[...face[0]],[x,y,z]=face[1];
        const lower0=[f[0],f[1]-0.34,f[2]],lower1=[x,y-0.34,z];
        const fas=[f,lower0,lower1,f,lower1,face[1]];
        underside.push(...(winding>0?fas:[fas[0],fas[2],fas[1],fas[3],fas[5],fas[4]]));
      }
      for(const k of [...indices].reverse()){
        const [x,y,z]=face[k];
        underside.push([x,y-0.23,z]);
      }
      if(i===0) fillGable(face[3],face[0]);
      if(i===uSteps-1) fillGable(face[1],face[2]);
      if(j===vSteps-1) fillGable(face[2],face[3]);
    }
  }
  const roof=panelGeometry(parent,m.modernTile,points,uv);
  roof.geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  panelGeometry(parent,m.modernShade,underside,underside.map(()=>[0,0]));
  const doubleFascia=fascia.flatMap((p,i)=>i%3===0?[p,fascia[i+1],fascia[i+2],p,fascia[i+2],fascia[i+1]]:[]);
  panelGeometry(parent,m.modernTrim,doubleFascia,doubleFascia.map(([x,y,z])=>[(x+z)*0.2,y*0.2]));
}

function modernFacade(parent,m,a,b,low,gateSide=false) {
  // Reverse the anticlockwise plan edge so that glazing faces outward.
  const dx=a[0]-b[0],dz=a[1]-b[1];
  const span=Math.hypot(dx,dz);
  const side=localFace(parent,(a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(-dz,dx));
  const bays=Math.max(1,Math.round(span/4.66));
  const bayWidth=span/bays;
  const y0=7.09,y1=17.67;
  for(let i=0;i<bays;i++){
    const x=(i+0.5-bays/2)*bayWidth;
    for(let row=0;row<3;row++){
      const y=y0+(row+0.5)*(y1-y0)/3;
      const brickY=y-1.13;
      beam(side,m.modernTrim,x,y+1.48,-0.31,bayWidth,0.318,0.78);
      beam(side,m.modernTrim,x,brickY-0.39,-0.35,bayWidth,0.23,0.83);
      plane(side,m.terracotta,bayWidth-0.39,0.639,x,brickY,0.039);
      glassBay(side,m,x,y+0.30,-0.51,bayWidth-1.05,1.98,
        {cols:low?2:4,rows:1,seed:(i*3+row*8)%97,casement:false});
      if(!low) {
        const w=bayWidth/2;
        const points=[[x-w+0.17,y-0.95,0.06],[x-w+0.45,y-0.85,-0.47],[x-w+0.45,y+1.42,-0.47],
          [x-w+0.17,y-0.95,0.06],[x-w+0.45,y+1.42,-0.47],[x-w+0.17,y+1.56,0.06]];
        panelGeometry(side,m.modernTrim,points,points.map(([xx,yy])=>[xx,yy]));
      }
    }
    beam(side,m.modernTrim,x+bayWidth/2,y0+(y1-y0)/2,0.007,0.30,y1-y0,0.63);
  }
  beam(side,m.modernTrim,-span/2,y0+(y1-y0)/2,0.008,0.32,y1-y0,0.68);
  beam(side,m.modernWall,0,7.17,0.057,span,0.66,0.87);
  beam(side,m.modernWall,0,17.66,0.041,span,0.57,0.81);
  if(!gateSide) {
    for(let i=0;i<bays;i++){
      const x=(i+0.5-bays/2)*bayWidth;
      for(const y of [2.31,5.34]) glassBay(side,m,x,y,-0.046,bayWidth-1.06,1.84,
        {cols:low?2:4,rows:1,seed:i+Math.round(y),casement:false});
    }
  }
}

function modernWing(parent,m,outline,low,gateSide) {
  const n=outline.length;
  const center=outline.reduce(([a,b],[x,z])=>[a+x/n,b+z/n],[0,0]);
  const inner=outline.map(([x,z])=>{
    const length=Math.hypot(center[0]-x,center[1]-z);
    const depth=0.87;
    return [x+(center[0]-x)*depth/length,z+(center[1]-z)*depth/length];
  });
  footprintPrism(parent,m.modernWall,inner,gateSide?7.02:-1.36,17.64);
  for(let i=0;i<n;i++) {
    const a=outline[i], b=outline[(i+1)%n];
    modernFacade(parent,m,a,b,low,gateSide&&i===n-1);
  }
}

function contemporaryPodium(parent,m,low) {
  footprintPrism(parent,m.modernWall,[[-34.91,-0.13],[-35.46,-16.22],[-11.04,-16.76],[-11.01,-0.13]],-1.48,7.08);
  footprintPrism(parent,m.modernWall,[[8.74,-0.13],[8.02,-17.45],[5.35,-54.21],[23.80,-59.61],[34.86,-0.15]],-1.48,7.08);
  for(const [a,b] of [[-33.95,-12.30],[9.0,33.90]]) {
    const count=low?15:28;
    for(const y of [2.03,5.54]){
      plane(parent,m.frosted,b-a,2.58,(a+b)/2,y,0.015);
      for(let i=0;i<=count;i++)
        plane(parent,m.aluminum,0.041,2.62,a+(b-a)*i/count,y,0.034);
    }
    beam(parent,m.modernTrim,(a+b)/2,3.62,0.075,b-a+0.13,0.21,0.28);
  }
  for(const x of [-12.86,-5.17,3.01,8.9]) beam(parent,m.modernTrim,x,3.50,-0.69,0.89,7.03,1.48);
  const backFace=localFace(parent,0.9,-14.98,0);
  glassBay(backFace,m,0.0,2.43,0,13.8,3.49,{cols:low?5:9,rows:2,seed:4,casement:false});
  beam(backFace,m.modernShade,0.0,4.39,0.17,15.37,0.34,0.70);
  textPlate(backFace,'当 代 楼',{width:5.62,height:0.91,x:0,y:5.50,z:0.085,fg:'#c5a775',kai:true});
  solidFootprint(parent,m.pavement,[-13.12,9.5,-16,4.12],-0.66,0.027);
  for(let i=0;i<3;i++) beam(parent,m.stairs,-1.81,-0.258-0.045*i,4.50+i*0.38,22.62,0.52,0.391);
  for(const x of [-12.89,8.96]){
    beam(parent,m.modernTrim,x,0.16,1.95,0.43,0.58,4.57);
  }
}

function modernRoofGroup(parent,m,low) {
  canopyBand(parent,m,[-35.36,0.46],[35.46,0.46],[-35.68,-16.41],[10.02,-17.54],low);
  canopyBand(parent,m,[35.46,0.46],[24.17,-60.10],[10.02,-17.54],[5.00,-54.37],low);
  beam(parent,m.modernTrim,-13.08,23.30,-16.98,45.92,0.28,0.39).rotation.y=0.024;
  canopyBand(parent,m,[-38.27,-84.27],[21.97,-94.90],[-19.57,-66.1],[25.3,-75.6],low,
    {eaves:17.84,ridge:22.89});
  canopyBand(parent,m,[-36.41,-31.69],[-38.27,-84.27],[-18.38,-31.86],[-19.57,-66.1],low,
    {eaves:17.84,ridge:22.89});
  footprintPrism(parent,m.roofCap,[[-37.02,-83.30],[21.80,-94.02],[24.98,-75.81],[-19.66,-66.27]],17.67,17.88);
}

/** 当代研究生楼及相邻高等研究院。 */
export function makeContemporary({grain,low=false}={}) {
  const root=new T.Group();
  root.name='武汉大学当代楼与高等研究院';
  const m=modernFinishes(grain);
  modernWing(root,m,contemporaryFootprint[0],low,true);
  modernWing(root,m,contemporaryFootprint[1],low,false);
  contemporaryPodium(root,m,low);
  modernRoofGroup(root,m,low);
  root.userData.site={...CONTEMPORARY_SITE};
  return flatten(root);
}
