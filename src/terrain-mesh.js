// Global smoothing must happen before remapping so neighboring tiles agree.
// Accumulation uses the source triangle order and Float32 rounding of THREE.
export function normalsFor(p,idx){
  const n=new Float32Array(p.length);
  for(let j=0;j<idx.length;j+=3){
    const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
    const ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2];
    const vx=p[a]-p[b],vy=p[a+1]-p[b+1],vz=p[a+2]-p[b+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    n[a]+=x;n[a+1]+=y;n[a+2]+=z;
    n[b]+=x;n[b+1]+=y;n[b+2]+=z;
    n[c]+=x;n[c+1]+=y;n[c+2]+=z;
  }
  for(let j=0;j<n.length;j+=3){
    const s=1/(Math.sqrt(n[j]**2+n[j+1]**2+n[j+2]**2)||1);
    n[j]*=s;n[j+1]*=s;n[j+2]*=s;
  }
  return n;
}
export function overviewMap(bytes,header){
  if(!bytes)return null;
  const d=new Int32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  if(d[0]!==header.positions||d[1]!==header.faces||d.length!==header.positions+2)throw Error('Update terrain/overview.bin');
  const n=header.positions,parents=d.subarray(2);
  for(let v=0;v<n;v++){
    parents[v]+=v;
    if(parents[v]<0||parents[v]>=n)throw Error('Invalid overview vertex');
  }
  for(let v=0;v<n;v++){
    let q=v,steps=0;
    while(parents[q]!==q){q=parents[q];if(++steps>n)throw Error('Invalid overview chain')}
    parents[v]=q;
  }
  return parents;
}
export function tileDescriptors(tin){
  const byTile=new Map();
  for(const g of tin.groups){
    if(!byTile.has(g.tile))byTile.set(g.tile,{id:g.tile,groups:[],count:0});
    const t=byTile.get(g.tile);t.groups.push(g);t.count+=g.count;
  }
  return [...byTile.values()];
}
// Each draw owns its entire index and attribute arrays. Nothing in a tile is
// a view into navigation storage or another tile's WebGLBuffer. A reusable
// scratch map is the only mutable state shared by successive builds.
export function tileFactory({p,idx,normals,header},descriptors){
  const scratch=new Uint32Array(header.positions);
  const maxCount=Math.max(...descriptors.map(d=>d.count));
  const vertices=new Uint32Array(maxCount),indices=new Uint32Array(maxCount);
  return function build(tile,parent=null){
    let used=0,n=0;
    const ranges=[];
    for(const {kind,start,count} of tile.groups){
      const offset=n;
      for(let j=start;j<start+count;j+=3){
        let a=idx[j],b=idx[j+1],c=idx[j+2];
        if(parent){
          a=parent[a];b=parent[b];c=parent[c];
          if(a===b||a===c||b===c)continue;
        }
        if(!scratch[a]){vertices[used]=a;scratch[a]=++used}
        if(!scratch[b]){vertices[used]=b;scratch[b]=++used}
        if(!scratch[c]){vertices[used]=c;scratch[c]=++used}
        indices[n++]=scratch[a]-1;indices[n++]=scratch[b]-1;indices[n++]=scratch[c]-1;
      }
      if(n>offset)ranges.push({kind,start:offset,count:n-offset});
    }
    const position=new Float32Array(used*3);
    const normal=parent?new Int16Array(used*3):new Float32Array(used*3);
    const index=used<65535?new Uint16Array(n):new Uint32Array(n);
    index.set(indices.subarray(0,n));
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    for(let i=0;i<used;++i){
      const v=vertices[i],j=v*3,k=i*3,x=p[j],y=p[j+1],z=p[j+2];scratch[v]=0;
      position[k]=x;position[k+1]=y;position[k+2]=z;
      if(parent){
        normal[k]=Math.round(normals[j]*32767);normal[k+1]=Math.round(normals[j+1]*32767);normal[k+2]=Math.round(normals[j+2]*32767);
      }else{
        normal[k]=normals[j];normal[k+1]=normals[j+1];normal[k+2]=normals[j+2];
      }
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;
    }
    return {position,normal,index,ranges,bounds:[x0,y0,z0,x1,y1,z1],bytes:position.byteLength+normal.byteLength+index.byteLength};
  }
}
