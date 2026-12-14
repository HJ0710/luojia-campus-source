// A narrow triangle can amplify a small height difference across a crease.
// Project only movable bank corners towards the limiting plane gradient.
// Court corners and the uncut survey stay fixed throughout the adjustment.
export function smoothBanks({p,idx},faces,movable,level,limit=.9,passes=12){
  const banks=[];
  for(const j of faces){
    const a=idx[j]*3,b=idx[j+1]*3,d=idx[j+2]*3;
    const ma=movable.get(a),mb=movable.get(b),md=movable.get(d);
    if(!(ma||mb||md))continue;
    const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[d]-p[a],vz=p[d+2]-p[a+2];
    banks.push({a,b,d,ma,mb,md,ux,uz,vx,vz,det:ux*vz-uz*vx});
  }
  for(let pass=0;pass<passes;pass++){
    let adjusted=false;
    for(const {a,b,d,ma,mb,md,ux,uz,vx,vz,det} of banks){
      const dy=p[b+1]-p[a+1],ey=p[d+1]-p[a+1];
      const gx=(dy*vz-ey*uz)/det,gz=(ey*ux-dy*vx)/det;
      if(gx*gx+gz*gz<=limit*limit)continue;
      const slope=Math.hypot(gx,gz);
      const db=(gx*vz-gz*vx)/(slope*det),dd=(gz*ux-gx*uz)/(slope*det),da=-db-dd;
      const weights=(ma?da*da:0)+(mb?db*db:0)+(md?dd*dd:0);
      if(weights<1e-10)continue;
      const k=(slope-limit+.03)/weights;
      if(ma)p[a+1]=Math.max(level,Math.min(ma,p[a+1]-da*k));
      if(mb)p[b+1]=Math.max(level,Math.min(mb,p[b+1]-db*k));
      if(md)p[d+1]=Math.max(level,Math.min(md,p[d+1]-dd*k));
      adjusted=true;
    }
    if(!adjusted)break;
  }
}

// The downloaded collapse map predates this grading. Restore only the
// affected collapse clusters, expanding the fringe when a restored corner
// would otherwise reverse the winding of an adjacent coarse triangle.
export function retainTerrain(tin,parent,tile,vertices){
  if(!parent||!vertices.length)return;
  const {idx,p}=tin;
  const groups=tin.groups.filter(g=>g.tile===tile);
  const roots=new Set(vertices.map(i=>parent[i]));
  while(roots.size){
    for(const {start,count} of groups)for(let j=start;j<start+count;j++){
      const v=idx[j];if(roots.has(parent[v]))parent[v]=v;
    }
    roots.clear();
    for(const {start,count} of groups)for(let j=start;j<start+count;j+=3){
      const a=parent[idx[j]],b=parent[idx[j+1]],d=parent[idx[j+2]];
      if(a===b||a===d||b===d)continue;
      const det=(p[3*b]-p[3*a])*(p[3*d+2]-p[3*a+2])-(p[3*d]-p[3*a])*(p[3*b+2]-p[3*a+2]);
      if(det<0)continue;
      for(let k=j;k<j+3;k++)if(parent[idx[k]]!==idx[k])roots.add(parent[idx[k]]);
    }
  }
}
