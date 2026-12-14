// The source TIN is sorted by Z then X. In transmission only, predict the
// other two corners of each triangle relative to its first corner in a Morton
// ordering. Spatial neighbors usually differ by only a few ranks. Rebuild
// the original exact byte stream before any surface or navigation processing.
export const MORTON_V1=0x314d3354; // T3M1, little endian
function spread(v){
  v=(v|(v<<8))&0x00ff00ff;v=(v|(v<<4))&0x0f0f0f0f;
  v=(v|(v<<2))&0x33333333;return (v|(v<<1))&0x55555555;
}
export function permutation(xz,n){
  // Stable 16-bit radix passes also handle coincident source coordinates.
  const rank=new Uint32Array(n),order=new Uint32Array(n),tmp=new Uint32Array(n);
  const lo=new Uint32Array(65536),hi=new Uint32Array(65536);
  let x=0,z=0;
  for(let i=0;i<n;i++){
    x=(x+xz[i])&65535;z=(z+xz[n+i])&65535;
    const key=spread(x)|(spread(z)<<1);
    rank[i]=key;lo[key&65535]++;hi[key>>>16]++;
  }
  for(let k=0,a=0,b=0;k<65536;++k){
    const l=lo[k],h=hi[k];lo[k]=a;hi[k]=b;a+=l;b+=h;
  }
  for(let i=0;i<n;i++)tmp[lo[rank[i]&65535]++]=i;
  for(let i=0;i<n;i++)order[hi[rank[tmp[i]]>>>16]++]=tmp[i];
  for(let i=0;i<n;i++)rank[order[i]]=i;
  return {rank,order};
}
function reader(bytes,offset){
  let pos=offset;
  function read(){
    let b=bytes[pos++],u=b&127;
    if(b&128){
      b=bytes[pos++];u|=(b&127)<<7;
      if(b&128){b=bytes[pos++];u|=(b&127)<<14;if(b&128)throw Error('Oversized TIN difference')}
    }
    return (u>>>1)^-(u&1);
  }
  read.check=()=>{if(pos!==bytes.length)throw Error('Unexpected terrain payload size')};
  return read;
}
export const OVERVIEW_V1=0x314f3354;
export function restoreOverview(bytes,reliefRaw,spatial={}){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0,true)!==OVERVIEW_V1)return bytes;
  const n=view.getUint32(4,true),m=view.getUint32(8,true);
  if(!n||!m||bytes.length<n+12)throw Error('Invalid terrain overview');
  if(!spatial.order){
    const offset=new DataView(reliefRaw.buffer,reliefRaw.byteOffset).getUint32(0,true)+4;
    spatial=permutation(new Uint16Array(reliefRaw.buffer,reliefRaw.byteOffset+offset,2*n),n);
  }
  const {order}=spatial;
  if(order.length!==n)throw Error('Inconsistent terrain overview');
  const out=new Int32Array(n+2),read=reader(bytes,12);
  out[0]=n;out[1]=m;
  for(let i=0;i<n;i++){
    const j=i+read();if(j<0||j>=n)throw Error('Invalid overview delta');
    out[2+order[i]]=order[j]-order[i];
  }
  read.check();
  return new Uint8Array(out.buffer);
}
export function restoreRelief(bytes,spatial=null){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0,true)!==MORTON_V1)return bytes;
  const headerBytes=view.getUint32(4,true)+4;
  const {positions:n,faces:m,ib}=JSON.parse(new TextDecoder().decode(bytes.subarray(8,4+headerBytes)));
  const align=Math.ceil(6*n/4)*4;
  if(!(n>0&&m>0&&(ib===4||ib===2)&&4+headerBytes+5*n+3*m<=bytes.byteLength))throw Error('Invalid terrain header');
  const out=new Uint8Array(headerBytes+align+3*m*ib);
  out.set(bytes.subarray(4,4+headerBytes+4*n));
  const xz=new Uint16Array(out.buffer,headerBytes,2*n);
  const {rank,order}=permutation(xz,n);
  if(spatial)spatial.order=order;
  const heights=new Uint16Array(out.buffer,headerBytes+4*n,n);
  const indices=new (ib===4?Int32Array:Int16Array)(out.buffer,headerBytes+align,3*m);
  const read=reader(bytes,4+headerBytes+4*n);
  for(let i=0,y=0;i<n;i++)heights[order[i]]=y+=read();
  for(let i=n-1;i>0;i--)heights[i]-=heights[i-1];
  out.fill(32,headerBytes+6*n,headerBytes+align);
  const anchors=ib===4?indices:new Uint32Array(m);
  for(let i=0,a=0;i<m;i++){
    a+=read();if(a<0||a>=n)throw Error('Invalid TIN corner');
    anchors[i]=a;
  }
  for(let offset=m;offset<=2*m;offset+=m){
    for(let i=0;i<m;i++){
      const a=anchors[i],r=rank[a]+read();
      if(r<0||r>=n)throw Error('Invalid TIN index');
      indices[offset+i]=order[r]-a;
    }
  }
  for(let i=m-1;i>0;i--)indices[i]=anchors[i]-anchors[i-1];
  indices[0]=anchors[0];
  read.check();
  return out;
}
