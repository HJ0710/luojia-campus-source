import {LIMITS,localXY} from './geo.js';
const {min,max,abs,round,ceil,floor,hypot}=Math;
const shifts=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[1,1],[-1,1]];
const octile=(dx,dz)=>max(dx,dz)+.41421356*min(dx,dz);

export function buildNav(world){
  const {width,grid,cost}=world.nav;
  // Refine the metre-scale public route raster with our exact model portals,
  // plinths, lamp piers, stair decks and cycle stands. Avoid allocating a
  // second world-sized graph. A* only materialises the local search rectangle.
  for(const a of world.areas){
    if(a.test)for(let z=round(a.z-a.reach);z<a.z+a.reach;z++)for(let x=round(a.x-a.reach);x<a.x+a.reach;x++){
      const dx=x-a.x,dz=z-a.z,u=dx*a.c-dz*a.s,w=dx*a.s+dz*a.c;
      if(a.test(u,w)!=null){const k=grid(x,z);if(!cost[k]||cost[k]>22)cost[k]=11}
    }
    for(const [x1,x2,z1,z2] of a.blocks){
      const cx=(x2+x1)*.5,cz=(z1+z2)*.5,wx=a.x+cx*a.c+cz*a.s,wz=a.z-cx*a.s+cz*a.c;
      const dx=abs((x2-x1)*a.c*.5)+abs((z2-z1)*a.s*.5)+1,dz=abs((x2-x1)*a.s*.5)+abs((z2-z1)*a.c*.5)+1;
      for(let i=round(wx-dx);i<=wx+dx;i++)for(let j=round(wz-dz);j<=wz+dz;j++){
        const u=(i-a.x)*a.c-(j-a.z)*a.s,w=(i-a.x)*a.s+(j-a.z)*a.c;
        if(u>=x1-.38&&u<=x2+.38&&w>=z1-.38&&w<=z2+.38)cost[grid(i,j)]=0
      }
    }
  }
  function nearest(x,z,maxDist=25,preferPaving=false){
    const [xmin,zmin,xmax,zmax]=LIMITS;
    const a=round(max(xmin,min(xmax,x))),b=round(max(zmin,min(zmax,z)));
    let pick=null,price=Infinity;
    function test(u,w){
      if(u<xmin||w<zmin||u>xmax||w>zmax)return;
      const k=grid(u,w);if(!cost[k])return;
      const penalty=preferPaving?max(0,cost[k]-16)*.24:0;
      const money=hypot(x-u,z-w)+penalty;
      if(money<price&&world.walkable(u,w,.24)){
        price=money;pick={x:u,z:w}
      }
    }
    for(let r=0;r<=maxDist;r++){
      if(!r)test(a,b);
      else for(let i=-r;i<r;i++){test(a+i,b-r);test(a+r,b+i);test(a-i,b+r);test(a-r,b-i)}
      if(r>price+1||(!preferPaving&&pick))break
    }
    return pick
  }
  // A metre raster cannot resolve the three switchbacks below the
  // administration building. Insert both continuous stair centre lines as
  // links in the search graph. There is no jump between the landings.
  const stairs=new Map(),fences=new Set();
  for(const [a,[x1,x2,z1,z2]] of world.pathBarriers||[]){
    const r=ceil(hypot(max(abs(x1),abs(x2)),max(abs(z1),abs(z2))))+1;
    for(let z=round(a.z)-r;z<=a.z+r;z++)for(let x=round(a.x)-r;x<=a.x+r;x++){
      const [u,v]=localXY(a,x,z);
      if(u>=x1&&u<=x2&&v>=z1&&v<=z2)fences.add(grid(x,z))
    }
  }
  const stairCentres=[];
  for(const path of world.stairways||[]){
    const a=nearest(path[0].x,path[0].z,4),b=nearest(path.at(-1).x,path.at(-1).z,4);
    if(!a||!b)continue;
    const both=[a,...path,b];
    if(both.some((q,j)=>j!==0&&!Number.isFinite(segment(both[j-1],q,'deck'))))continue;
    let len=0;
    for(let i=1;i<both.length;i++)len+=hypot(both[i].x-both[i-1].x,both[i].z-both[i-1].z);
    const src=grid(a.x,a.z),dst=grid(b.x,b.z);
    stairs.set(src,{dst:b,path:both,len});stairs.set(dst,{dst:a,path:both.slice().reverse(),len});
    fences.delete(src);fences.delete(dst);
    for(let i=1;i<both.length;i++){
      const a=both[i-1],b=both[i],n=ceil(hypot(a.x-b.x,a.z-b.z)*2);
      for(let j=0;j<n;j++)stairCentres.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n,line:both,i})
    }
  }
  const badEdges=new Set();
  function segment(a,b,plain=false){
    // On surveyed meshes a one-metre raster may merge a stair with the
    // railing beside it. Check the physical surface at 9 cm intervals
    // along authored centrelines. All other edges keep the raster checks.
    const deck=plain==='deck';
    const dx=b.x-a.x,dz=b.z-a.z,distance=hypot(dx,dz),n=max(1,ceil(distance*(deck?11.2:5.45)));
    let prev=world.elevation(a.x,a.z),charge=0,ox=round(a.x),oz=round(a.z);
    for(let k=1;k<=n;k++){
      const x=a.x+k*dx/n,z=a.z+k*dz/n,idx=grid(x,z),u=cost[idx];
      if((!u&&!deck)||(!plain&&fences.has(idx))||!world.walkable(x,z,.21))return Infinity;
      // Supercover: at diagonal cell crossings also check the two adjacent
      // squares. Otherwise a long segment can graze a blocked corner.
      const ix=round(x),iz=round(z);
      if(!deck&&ox!==ix&&oz!==iz&&(!cost[grid(ox,iz)]||!cost[grid(ix,oz)]))return Infinity;
      ox=ix;oz=iz;
      const y=world.elevation(x,z);
      if(abs(y-prev)>.385)return Infinity;prev=y;
      charge+=u||11
    }
    return charge/n*distance
  }
  function rememberBarrier(a,b){
    const x=grid(a.x,a.z),y=grid(b.x,b.z),d=b.x-a.x+3*(b.z-a.z);
    badEdges.add(x*10+d);badEdges.add(y*10-d)
  }
  const assessed=new Set();
  function guard(a,b){
    rememberBarrier(a,b);
    const bx=round(a.x/8)*8,bz=round(a.z/8)*8,here=grid(bx,bz);
    if(assessed.has(here))return;
    assessed.add(here);
    for(let z=bz-5;z<=bz+5;z++)for(let x=bx-5;x<=bx+5;x++){
      if(!cost[grid(x,z)])continue;
      for(const [dx,dz] of [[1,0],[0,1],[1,1],[-1,1]]){
        if(!cost[grid(x+dx,z+dz)])continue;
        const start={x,z},end={x:x+dx,z:z+dz};
        if(segment(start,end)===Infinity)rememberBarrier(start,end)
      }
    }
  }
  function search(src,dst,edge){
    const [x0,z0,x1,z1]=LIMITS;
    const left=max(x0,min(src.x,dst.x)-edge),right=min(x1,max(src.x,dst.x)+edge);
    const top=max(z0,min(src.z,dst.z)-edge),bottom=min(z1,max(src.z,dst.z)+edge);
    const w=right-left+1,h=bottom-top+1,base=grid(left,top);
    const n=w*h,prev=new Int8Array(n),scores=new Float32Array(n);
    const start=src.x-left+(src.z-top)*w,goal=dst.x-left+(dst.z-top)*w;
    const tx=dst.x-left,tz=dst.z-top;
    const via=new Map(),heap=[],values=[],di=shifts.map(([x,z])=>x+z*w);
    function push(i,val){
      let j=heap.length;heap.push(i);values.push(val);
      while(j>0){
        const p=(j-1)>>1;
        if(values[p]<=val)break;
        values[j]=values[p];heap[j]=heap[p];j=p
      }
      heap[j]=i;values[j]=val
    }
    function pop(){
      const i=heap[0],last=heap.pop(),val=values.pop();
      if(!heap.length)return i;
      let j=0;
      while(j*2+1<heap.length){
        let k=j*2+1;if(k+1<heap.length&&values[k+1]<values[k])k++;
        if(values[k]>=val)break;
        heap[j]=heap[k];values[j]=values[k];j=k
      }
      heap[j]=last;values[j]=val;return i
    }
    push(start,0);prev[start]=10;scores[start]=1;
    let found=false;
    while(heap.length){
      const a=pop();if(prev[a]<0)continue;
      if(a===goal){found=true;break}
      const u=a%w,v=floor(a/w),k=base+v*width+u;
      prev[a]=-prev[a];
      if(stairs.has(k)){
        const {dst,path,len}=stairs.get(k),x=dst.x-left,z=dst.z-top,ci=x+z*w;
        const g=scores[a]+len*10;
        if(x>=0&&z>=0&&x<w&&z<h&&prev[ci]>=0&&(!scores[ci]||scores[ci]>g)){
          prev[ci]=9;scores[ci]=g;via.set(ci,{src:a,path});
          push(ci,g+octile(abs(x-tx),abs(z-tz))*12.85)
        }
      }
      for(let j=0;j<8;j++){
        const dx=shifts[j][0],dz=shifts[j][1],x=u+dx,z=v+dz,ci=a+di[j];
        if(x<0||z<0||x>=w||z>=h||prev[ci]<0)continue;
        const cells=k+dx+dz*width,e=cost[cells];if(!e||fences.has(cells)||(badEdges.size&&badEdges.has(k*10+dx+dz*3)))continue;
        if(j>3&&(!cost[k+dx]||!cost[k+dz*width]))continue;
        const step=j>3?1.41421:1;
        const wall=(!cost[cells-1]||!cost[cells+width]||!cost[cells+1]||!cost[cells-width])?6.8:0;
        const g=scores[a]+(e+wall)*step+(j+1===-prev[a]?0:.89);
        if(scores[ci]&&g>=scores[ci]-.01)continue;
        scores[ci]=g;prev[ci]=j+1;
        const heuristic=octile(abs(x-tx),abs(z-tz));
        push(ci,g+heuristic*12.85)
      }
    }
    if(!found)return null;
    const track=[];
    for(let k=goal;;){
      const code=abs(prev[k]),link=code===9?via.get(k):null;
      track.push({x:left+k%w,z:top+floor(k/w),cost:scores[k],link});
      if(k===start)break;
      k=link?link.src:k-di[code-1]
    }
    track.reverse();
    const keep=[track[0]];
    let bad=false;
    for(let i=0;i<track.length-1;){
      if(track[i+1].link){
        keep.push(...track[i+1].link.path.slice(1));i++;continue
      }
      let last=i+1,next=i+1;
      while(last<min(track.length-1,i+28)&&!track[last+1].link)last++;
      for(let j=last;j>i+1;j--){
        const lineCost=segment(track[i],track[j]);
        if(lineCost<(track[j].cost-track[i].cost)*1.075+2.5){next=j;break}
      }
      if(next===i+1&&segment(track[i],track[next])===Infinity){
        guard(track[i],track[next]);bad=true
      }
      keep.push(track[next]);i=next
    }
    // Learn discontinuous edges only where a route actually meets them.
    // Full-campus precomputation of neighbouring heights is unnecessary.
    return bad?false:keep
  }
  function stairExit(pos,other){
    if(!fences.has(grid(pos.x,pos.z)))return null;
    let score=Infinity,pick;
    for(const p of stairCentres){
      const d=hypot(pos.x-p.x,pos.z-p.z);if(d<score){score=d;pick=p}
    }
    if(!pick||score>3)return null;
    const {line,i,x,z}=pick,first=line[0],last=line.at(-1);
    const trail=hypot(first.x-other.x,first.z-other.z)<hypot(last.x-other.x,last.z-other.z)?line.slice(0,i).reverse():line.slice(i);
    return [{x,z},...trail]
  }
  function route(one,two){
    const head=stairExit(one,two),tail=stairExit(two,one);
    const a=head?.at(-1)??nearest(one.x,one.z,90,false),b=tail?.at(-1)??nearest(two.x,two.z,90,false);
    if(!(a&&b))return null;
    const straight=hypot(two.x-one.x,two.z-one.z);
    if(straight<32&&segment(one,two,true)<Infinity)return [one,two];
    let path;
    for(let j=0;j<22;j++){
      path=search(a,b,straight<155?46:118);
      if(path===null)path=search(a,b,336);
      if(path!==false)break
    }
    if(!path)return null;
    if(head)path.unshift(one,...head);
    else if(world.walkable(one.x,one.z)&&segment(one,a)<Infinity)path.unshift(one);
    if(tail)path.push(...tail.reverse(),two);
    else if(world.walkable(two.x,two.z)&&segment(b,two)<Infinity)path.push(two);
    const result=[];
    for(const p of path)if(!result.length||hypot(result.at(-1).x-p.x,result.at(-1).z-p.z)>.04)result.push({x:p.x,z:p.z});
    return result
  }
  return {nearest,route,segment,stairs,badEdges,assessed}
}
