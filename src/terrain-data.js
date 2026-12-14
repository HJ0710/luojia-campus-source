// Shared between the geography worker, the in-page fallback and the offline checks.
// The sampler always indexes the original source faces in their original order.
import {WATER} from './xinghu-level.js';
import {gunzipSync} from 'fflate';
export const decodeJSON=data=>JSON.parse(new TextDecoder().decode(data));
export function inflate(raw){
  if(typeof raw==='string'){
    const decoded=atob(raw),bytes=new Uint8Array(decoded.length);
    for(let i=0;i<bytes.length;++i)bytes[i]=decoded.charCodeAt(i);
    raw=bytes;
  }
  return raw[0]===31&&raw[1]===139?gunzipSync(raw):raw;
}
export function relief(b){
  const n=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0,true);
  const header=decodeJSON(b.subarray(4,n+4));
  const {minX,minZ,maxX,maxZ,res,positions:N,faces:M}=header;
  const base=b.byteOffset+n+4;
  const vd=new Uint16Array(b.buffer,base,3*N);
  const id=new (header.ib===2?Int16Array:Int32Array)(b.buffer,base+Math.ceil(6*N/4)*4,3*M);
  const p=new Float32Array(N*3),idx=new Uint32Array(M*3);
  let u=0,w=0,h=0;
  for(let i=0;i<N;i++){
    u=(u+vd[i])&65535;w=(w+vd[N+i])&65535;h=(h+vd[2*N+i])&65535;
    p[3*i]=minX+res*u;p[3*i+1]=h*.01;p[3*i+2]=minZ+res*w
  }
  let a=0;
  for(let i=0;i<M;i++){a+=id[i];idx[i*3]=a;idx[i*3+1]=a+id[M+i];idx[i*3+2]=a+id[2*M+i]}
  const code=new Uint8Array(M);
  const groups=[];
  for(let i=0,start=0;i<header.tiles.length;i++){
    const amount=header.counts[i],key=header.tiles[i],kind=key>>6;
    code.fill(kind,start,start+amount);
    groups.push({start:start*3,count:amount*3,tile:key%64,kind,name:header.classes[kind]});start+=amount
  }
  // A two-pass compressed grid indexes the full-resolution triangles. The feet,
  // road paint, props and picking all sample one common piecewise-planar surface.
  const size=8,nx=Math.ceil((maxX-minX)/size)+1,nz=Math.ceil((maxZ-minZ)/size)+1;
  const offsets=new Uint32Array(nx*nz+1);
  let lookup,pointers;
  for(let pass=0;pass<2;pass++){
    if(pass){
      for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1];
      lookup=new Uint32Array(offsets[offsets.length-1]);pointers=offsets.slice()
    }
    for(let j=0;j<idx.length;j+=3){
      const k=idx[j]*3,l=idx[j+1]*3,m=idx[j+2]*3;
      const i0=Math.floor((Math.min(p[k],p[l],p[m])-minX)/size),i1=Math.floor((Math.max(p[k],p[l],p[m])-minX)/size);
      const j0=Math.floor((Math.min(p[k+2],p[l+2],p[m+2])-minZ)/size),j1=Math.floor((Math.max(p[k+2],p[l+2],p[m+2])-minZ)/size);
      for(let z=j0;z<=j1;z++)for(let x=i0;x<=i1;x++){
        const b=z*nx+x;if(pass)lookup[pointers[b]++]=j;else offsets[b+1]++
      }
    }
  }
  return {header,p,idx,groups,code,offsets,lookup,nx,size}
}
export function createSampler({header,p,idx,code,offsets,lookup,nx,size,xinghu}){
  const lakeStart=xinghu?.start??-1,lakeEnd=lakeStart+(xinghu?.count??0);
  const {minX,minZ,maxX,maxZ}=header;
  function sample(x,z,result){
    if(x<=minX||x>=maxX||z<=minZ||z>=maxZ)return 19.5;
    const cell=Math.floor((z-minZ)/size)*nx+Math.floor((x-minX)/size),end=offsets[cell+1];
    for(let i=offsets[cell];i<end;i++){
      const j=lookup[i],k=idx[j]*3,l=idx[j+1]*3,m=idx[j+2]*3;
      const dx=x-p[k],dz=z-p[k+2];
      const x1=p[l]-p[k],z1=p[l+2]-p[k+2],x2=p[m]-p[k],z2=p[m+2]-p[k+2];
      const den=x1*z2-x2*z1;
      const a=(dx*z2-dz*x2)/den;if(a<-.000015||a>1.000015)continue;
      const b=(x1*dz-z1*dx)/den;if(b<-.000015||a+b>1.000015)continue;
      // Lake and bank faces share x/z vertices. Only the land inherits the
      // raised rim. Match the separate water mesh for picking and walking.
      if(j>=lakeStart&&j<lakeEnd){
        const mask=xinghu.mask[(j-lakeStart)/3];
        if((mask&1&&a<=1e-6)||(mask&2&&b<=1e-6)||(mask&4&&a+b>=.999999)||
           (mask&8&&a+b<=1e-6)||(mask&16&&a>=.999999)||(mask&32&&b>=.999999))continue;
        if(result){
          result.kind=code[j/3];result.name=header.classes[result.kind];result.index=j;
          result.normal?.set(0,1,0);
        }
        return WATER;
      }
      if(result){
        result.kind=code[j/3];result.name=header.classes[result.kind];result.index=j;
        if(result.normal)result.normal.set((p[l+1]-p[k+1])*z2-z1*(p[m+1]-p[k+1]),-den,x1*(p[m+1]-p[k+1])-(p[l+1]-p[k+1])*x2).normalize();
      }
      return p[k+1]+a*(p[l+1]-p[k+1])+b*(p[m+1]-p[k+1])
    }
    return 19.5
  }
  return sample
}
export function trees(arr,h){
  const m=arr.length/6,b=new Uint16Array(arr.buffer,arr.byteOffset,m*2);
  const t=new Array(m);
  for(let i=0;i<m;i++){
    const x=b[i]*.1+h.minX,z=b[m+i]*.1+h.minZ,height=arr[4*m+i]*.1,type=arr[5*m+i];
    t[i]={x,z,height,type,id:i}
  }
  return t
}
