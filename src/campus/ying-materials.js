import * as T from 'three';
import { lcg, canvasTexture, TAU } from '../core.js';

// Texture periods are specified in local metres by Stonework. Each of the
// repeated surfaces is seamless, including the derivatives across its edges.
function image(bytes, w, h, linear = false) {
  const t = new T.DataTexture(bytes, w, h);
  if (!linear) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 6;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = t.needsUpdate = true;
  return t;
}

const clamp = a => Math.max(0, Math.min(1, a));
const fract = a => a - Math.floor(a);
const byte = a => Math.min(255, Math.max(0, a + .5));
const fade = a => a * a * (3 - 2 * a);
function field(rng, w, h = w) {
  const grids = Float32Array.from({length: w*h}, () => rng() - .5);
  return (u, v) => {
    const x = fract(u)*w, y = fract(v)*h;
    const i = x|0, j = (y|0)*w, k = (i+1)%w, l = (j+w)%(w*h);
    const s = fade(x-i), t = fade(fract(y));
    return ((1-s)*grids[i+j] + s*grids[k+j])*(1-t) + ((1-s)*grids[i+l] + s*grids[k+l])*t;
  };
}
function finish(rgb, height, w, h, scale, flip = false) {
  const normals = new Uint8Array(rgb.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = x + w*y;
    const dx = (height[y*w + (x+w-1)%w] - height[y*w + (x+1)%w])*scale;
    const dy = (height[x + ((y+h-1)%h)*w] - height[x + ((y+1)%h)*w])*scale*(flip ? -1 : 1);
    const m = 127.5 / Math.sqrt(1 + dx*dx + dy*dy);
    normals[4*i] = 128 + dx*m;
    normals[4*i+1] = 128 + dy*m;
    normals[4*i+2] = 128 + m;
    normals[4*i+3] = 255;
  }
  const map = image(rgb,w,h), normalMap = image(normals,w,h,true);
  map.flipY = normalMap.flipY = flip;
  return { map, normalMap };
}

// Lime pointing, fired brick and the dressed stone at the portals have
// different bond, weathering and edge relief. The stone columns are monoliths.
function masonry(seed, size, cols, rows, kind, base) {
  const r = lcg(seed), n = size*size;
  const brick = kind === 'brick', stone = kind === 'ashlar', paving = kind === 'paver';
  const stucco = kind === 'stucco';
  const patina = field(r, 5, 4), streaks = field(r, 41, 7), grit = field(r, 77, 77);
  const levels = Float32Array.from({length: cols*rows}, () => r()-.5);
  const tones = Float32Array.from(levels, () => r()-.5);
  const rgb = new Uint8Array(n*4), depth = new Float32Array(n);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i=y*size+x, u=x/size, v=y/size;
    const grain = r()-.5, f=grit(u,v), cloud=patina(u,v), rain=streaks(u,v);
    const jitter = (grain * .55 + f) * (brick ? .92 : .25);
    const b = fract(v + jitter/size)*rows, row = b|0;
    const a = fract(u + jitter/size)*cols + ((brick||stone) ? (row%2)*.5 : 0);
    const k=(a|0)%cols+row*cols;
    const edge = cols ? Math.min((.5-Math.abs(fract(a)-.5))*size/cols,
      (.5-Math.abs(fract(b)-.5))*size/rows) : 2;
    const joint = !cols || stucco ? 0 : clamp((brick ? 1.04 : paving ? 1.10 : stone ? 1.12 : .76)-edge);
    const lip = !cols ? 0 : clamp((brick ? 1.55 : 1.24)-edge);
    const pits = r()**19;
    const runoff = (brick || stone) ? Math.max(0,rain-.15)*Math.max(0,cloud+.36)*62 : 0;
    const weather = 14*cloud + 9*rain + 17*f + (brick ? 18 : 12)*grain - 26*pits - runoff;
    const unit = cols ? levels[k] : 0, tone = cols ? tones[k] : 0;
    const warmth = brick ? 25*tone + 11*cloud + 7*f : tone*(stone ? 8 : 10) + cloud*7;
    const q = weather + unit*(brick ? 38 : paving ? 17 : stone ? 19 : 10) + (lip-joint)*(brick ? 3 : 2);
    const jointTone = brick ? base[0] + 22 + weather*.30 : base[0] + weather*.35 - (paving ? 66 : stone ? 67 : 38);
    rgb[4*i] = byte((base[0]+q+warmth)*(1-joint) + jointTone*joint);
    rgb[4*i+1] = byte((base[1]+q+warmth*.29)*(1-joint)+(jointTone-10)*joint);
    rgb[4*i+2] = byte((base[2]+q-warmth*.59)*(1-joint)+(jointTone-25)*joint);
    rgb[4*i+3] = 255;
    depth[i] = unit*(brick ? .18 : .16) + .075*f + .052*grain - .11*pits
      - (brick ? .30 : stone ? .29 : .36)*joint - .065*lip;
  }
  const reliefScale = brick ? .62 : stone ? .53 : paving ? .40 : .22;
  return finish(rgb,depth,size,size,reliefScale);
}

// The sheet runs uphill in V. Barrel tiles follow the eave caps in U and
// overlap the shallower pan tiles in the neighbouring half-period.
function glaze() {
  const w=512,h=384, r=lcg(3746), rgb=new Uint8Array(w*h*4), depth=new Float32Array(w*h);
  const vari=field(r,12,9), dirt=field(r,57,29), colours=field(r,6,6);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const u=x/w,v=y/h,j=y*w+x;
    const a=fract(u*12+.5)-.5, t=Math.abs(a), barrel=t<.248;
    const b=fract(v*9+(barrel?0:.48));
    const rise=barrel ? .36+.64*Math.sqrt(Math.max(0,1-(a/.248)**2)) : .08+4.1*(.5-t)**2;
    const seam=clamp(1-b*11), dirtLine=clamp(1-Math.abs(t-.248)*26);
    const pigment=vari((Math.floor(u*12+(barrel?.5:0))+.32)/12,(Math.floor(v*9+(barrel?0:.48))+.36)/9);
    const light=rise*38-20-31*seam-33*dirtLine+39*pigment+15*dirt(u,v)+(r()-.5)*15;
    const cool=colours(u,v)*22;
    rgb[4*j]=byte(65+light+cool*.37);rgb[4*j+1]=byte(138+light+cool*.45);
    rgb[4*j+2]=byte(135+light+cool);rgb[4*j+3]=255;
    depth[j]=rise+.20*(1-b)-.09*seam+.0016*light;
  }
  return finish(rgb,depth,w,h,4.65);
}

function sash(academy) {
  const w=160,h=224,r=lcg(9102), rgb=new Uint8Array(w*h*4),depth=new Float32Array(w*h);
  const canopy=field(r,10,7), twig=field(r,38,38);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u=x/w, v=y/h, i=y*w+x;
    const major=Math.min(u-.054,.946-u,Math.abs(u-.5)-.036,v-.06,.944-v);
    const minor=academy ? Math.min(Math.min(fract(u*4),1-fract(u*4))*.25,
      Math.abs(v-.748), Math.abs(v-.345)) : Math.min(Math.abs(v-.21),Math.abs(v-.438),Math.abs(v-.811),
        v<.21||v>.811 ? Math.abs(Math.abs(u-.5)-.25) : 1);
    const d=Math.min(major,minor-.012);
    const frame=d<=0, bevel=(d>-.008 && d<0 ? 16 : d<.008 && d>0 ? -22 : 0);
    const reflection = clamp(.18+v*.50+canopy(u,v)*.47+twig(u,v)*.14);
    const line = Math.max(0,1-Math.abs(u-.33*v-.44)*7);
    const value=bevel+(r()-.5)*5+(frame ? 5*Math.sin(31*u+v*2) :
      46*reflection + line*8 + (u>.5 ? 0 : -5) - 17*clamp(1-d*25));
    const base=frame?(academy ? [76,62,53] : [116,49,43]) : [38,42,41];
    for(let k=0;k<3;k++)rgb[4*i+k]=byte(base[k]+value+(!frame?k*4*reflection:0));
    // Store the pane mask in alpha. The opaque shader uses it only for reflections.
    rgb[4*i+3]=frame?0:255;depth[i]=clamp(-65*d);
  }
  return finish(rgb,depth,w,h,.53);
}

// Original vector linework for the vertical cartouche. No system font is
// required, so the character forms survive worker generation on all devices.
const inscription = [
  'M8 94V15Q8 6 18 6H81Q92 6 92 16V94H8 M25 38H75 M50 30V45 M34 15H66V29H34Z M25 84V46H75V84Z M38 56H62V74H38Z',
  'M22 10H80V35H22 M8 22H92 M50 3V54 M15 45H85 M6 55H94 M21 95V65H79V95H21 M21 80H79',
  'M4 27Q17 15 24 5L41 23 M24 25V35 M11 92V36H37V66H11 M11 52H37 M5 94L34 83 M27 74L41 94 M68 4V15 M46 31V16H94V31 M54 94V30H86V53H54 M54 67H90V94H54',
];
function relief(kind, w, h) {
  const pattern = canvasTexture(w, h, c => {
    c.fillStyle='#838383';c.fillRect(0,0,w,h);
    c.lineJoin='round';c.lineCap='round';
    const stroke=(p,width,ink)=>{c.lineWidth=width;c.strokeStyle=ink;c.stroke(new Path2D(p))};
    function carve(path,width=5) {
      stroke(path,width+6,'#242424');stroke(path,width+3,'#565656');
      stroke(path,width,'#bcbcbc');stroke(path,width*.48,'#e6e6e6');
    }
    function scroll(x,y,angle,scale=1) {
      c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
      carve('M-32 10C-10 16 -7 -22 19 -15C39 -9 23 17 9 9C-1 3 12 -7 16 0 M-23 5Q-14 -12 -1 -17',4);
      c.restore();
    }
    if(kind==='plaque') {
      c.scale(w/240,h/400);
      carve('M68 44H172V356H68Z M57 35H183V365H57Z',4);
      for (const s of [-1,1]) {
        c.save();c.translate(120,200);c.scale(s,1);
        for(let i=0;i<6;i++) scroll(86,i*52-129,i%2?Math.PI*.5:-Math.PI*.5,.86);
        for(const t of [-1,1]) {
          c.save();c.scale(1,t);scroll(34,180,0,1.04);scroll(87,174,-.62,1.03);c.restore();
        }
        c.restore();
      }
      inscription.forEach((p,i)=>{
        c.save();c.translate(83,56+i*98);c.scale(.74,.93);
        stroke(p,8.5,'#bdbdbd');stroke(p,7.4,'#313131');stroke(p,5.4,'#000000');c.restore();
      });
    } else if (kind==='rosette') {
      c.scale(w/180,h/180);c.translate(90,90);
      carve('M-82 -82H82V82H-82Z M-74 -74H74V74H-74Z',3);
      for (let i=0;i<4;i++) {
        scroll(48,49,-.86,.83);c.rotate(TAU/4);
      }
      for(let i=0;i<8;i++){
        carve('M0 -11C-13 -23 -15 -35 0 -54C15 -35 13 -23 0 -11Z',3.7);c.rotate(TAU/8);
      }
      carve('M-10 0A10 10 0 1 1 10 0A10 10 0 1 1 -10 0Z');
    } else {
      c.scale(w/640,h/100);
      carve('M6 6H634V94H6Z M86 15H554V32H571V68H554V85H86V68H69V32H86Z',3.6);
      carve('M112 27H528V39H543V61H528V73H112V61H97V39H112Z',3);
      for(const s of [-1,1]) {
        c.save();c.translate(320,50);c.scale(s,1);
        scroll(278,1,-1.34,1.10);scroll(170,1,.05,.85);scroll(82,0,3.08,.85);
        c.restore();
      }
    }
  });
  if(!pattern.image)return {};
  const p=pattern.image.getContext('2d').getImageData(0,0,w,h).data;
  const rgb=new Uint8Array(p.length), height=new Float32Array(w*h),r=lcg(7623);
  const value=(x,y)=>p[4*(Math.max(0,Math.min(y,h-1))*w+Math.max(0,Math.min(x,w-1)))];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    const f=(value(x,y)*4+value(x-1,y)+value(x+1,y)+value(x,y+1)+value(x,y-1))/8;
    const cut=kind==='plaque' && f<48 && x>w*.32 && x<w*.68 && y>h*.13 && y<h*.875;
    const k= (cut ? 50 : 105+f*.58) + (r()-.5)*22 + .19*(value(x,y+1)-value(x,y-1));
    rgb[4*i]=byte(k+9);rgb[4*i+1]=byte(k-11);rgb[4*i+2]=byte(k-39);rgb[4*i+3]=255;
    height[i]=f/255;
  }
  pattern.dispose();
  return finish(rgb,height,w,h,1.25,true);
}

function makeSurfaces() {
  return {
    brick:masonry(306,768,30,108,'brick',[150,137,116]),
    stone:masonry(126,384,0,0,'stucco',[183,180,169]),
    library:masonry(271,768,8,15,'ashlar',[175,165,148]),
    lintel:masonry(916,256,0,0,'granite',[186,167,144]),
    pave:masonry(886,384,7,9,'paver',[168,160,148]),
    roof:glaze(),window:sash(false),academyWindow:sash(true),
    frieze:relief('frieze',640,112),rosette:relief('rosette',160,160),plaque:relief('plaque',256,448),
  };
}

let surfaces;
export function localMaterials(grain) {
  // The offline skyline exporter needs only representative swatches.
  const maps = globalThis.document || globalThis.OffscreenCanvas ? (surfaces ??= makeSurfaces()) : {};
  const colored = (color,settings) => new T.MeshStandardMaterial({color,roughness:.87,vertexColors:true,...settings});
  const stone = color => colored(color, {map:grain ?? null});
  const layer = (name, fallback, settings={}) => colored(maps[name]?.map ? 0xffffff : fallback,
    { ...maps[name], ...settings });
  const roofEdge = colored(0x40342b,{roughness:.81});
  roofEdge.name = 'roofEdge';
  return {
    stone:layer('stone',0xcabca6), library:layer('library',0xb7a996), brick:layer('brick',0x9a8870),
    libraryWindowFrame:colored(0x37312c,{roughness:.74}),
    lintel:layer('lintel',0xbaa790),frieze:layer('frieze',0xb39e7f),
    plaque:layer('plaque',0xc6af8d),rosette:layer('rosette',0xbba785),
    trim:stone(0xd2cabb),shade:stone(0xa89e8e),curb:stone(0xb6afa2),pave:layer('pave',0xa8a094),
    timber:colored(0x572c25,{roughness:.68}), red:colored(0x7e352e,{roughness:.53}),
    glass:colored(0x464742,{name:'Ying clear glass',roughness:.285,metalness:.045,envMapIntensity:.42}),
    window:layer('window',0x493d38,{name:'Ying casement',roughness:.42}),academyWindow:layer('academyWindow',0x45505a,{name:'Ying casement',roughness:.38}),
    joinery:colored(0xffffff,{map:grain??null,roughness:.69,name:'Carved eave support'}),
    bracket:stone(0x6a5341),roof:layer('roof',0x358982,{roughness:.38,side:T.FrontSide,shadowSide:T.DoubleSide}),
    roofEdge,roofUnder:colored(0x49372a,{roughness:.93,side:T.FrontSide}),ridge:stone(0x988b72),earth:stone(0x687641),
    metal:colored(0x897043,{metalness:.16,roughness:.52}),bronze:colored(0x685139,{metalness:.22,roughness:.56}),
  };
}
