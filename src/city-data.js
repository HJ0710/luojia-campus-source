// No renderer, scene graph or geography loader is needed for these operations.
import {isGuiyuanStand} from './guiyuan.js';
// The worker and the synchronous compatibility path share this exact code.
const {min,max,abs,round,floor}=Math;
function lcg(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export const size=2048;
export function paintCity(ctx){
  const rnd=lcg(7843);
  function rect(x,y,w,h,colour){ctx.fillStyle=colour;ctx.fillRect(x,y,w,h)}
  for(let s=0;s<16;s++){
    ctx.save();ctx.translate(s%4*512,(s>>2)*512);
    const exterior=['#e0d6c2','#dac5a7','#e7dfcd','#cec9bb','#d6d8cf','#dee0d7','#c1bca4','#c8ab9b','#a29f94','#3f7074','#b7765a','#c1c1b9','#ece5d8','#637378','#a59d91','#aea497'][s];
    rect(0,0,512,512,exterior);
    if(s<8||s>=12){
      for(let y=0;y<512;y+=128)for(let x=0;x<512;x+=128){
        const balcony=s===1||s===4||s===7,glass=s===3||s===5||s===13;
        const left=glass?1:s>=14?32:s===6?37:s===0?18:16;
        const top=glass?9:s===2?19:21;
        const w=128-2*left,h=glass?97:balcony?94:72,bottom=top+h;
        if(s===0||s===7||s===2||s>=14){
          for(let j=0;j<128;j+=6)rect(x,y+j,128,.77,'#6653401c');
          if(s>=14){for(let j=0;j<128;j+=12)rect(x,y+j,128,1.25,'#64564343');rect(x+9,y,9,128,'#76695866');rect(x+2,y,12,128,'#d0c4af');rect(x,y+122,128,6,'#bab3a5')}
          if(s===2){rect(x,y,10,128,'#efe3cd');rect(x+9,y,3,128,'#77644d57')}
        }
        if(balcony){rect(x+2,y+6,124,121,'#776e63');rect(x+6,y+10,116,111,'#ad9e86')}
        rect(x+left-3,y+top-4,w+6,h+8,'#797b74');
        rect(x+left-1,y+top-3,w+3,h+5,'#dad9d1');
        const count=glass?4:w>80?3:2;
        for(let j=0;j<count;j++){
          const xx=x+left+j*w/count;
          const bright=22+rnd()*60+(glass?17:0);
          const grad=ctx.createLinearGradient(xx,y+top,xx,y+bottom);
          grad.addColorStop(0,'rgb('+bright+','+(bright+13)+','+(bright+19)+')');
          grad.addColorStop(1,'rgb('+(bright+14)+','+(bright+34)+','+(bright+41)+')');
          rect(xx,y+top,w/count-1.6,h,grad);
          if(rnd()<.36){
            const hh=10+rnd()*h*.84;
            rect(xx,y+top,w/count-1.8,hh,rnd()>.5?'#dbd2bfac':'#b7c3c5c2');
            for(let k=0;k<hh;k+=4)rect(xx,y+top+k,w/count-1.8,.8,'#5c5e5a38')
          }
          rect(xx,y+top,w/count-1.6,5,'#0c152339')
        }
        rect(x+left,y+top+h*.31,w,2.2,'#b6b8ae');
        rect(x+left,y+top,w,3,'#152b2938');
        rect(x,y,128,4,'#5b514635');
        if(balcony){
          rect(x+1,y+94,126,32,'#ccbda6');
          rect(x,y+93,128,4,'#ece3d3');
          rect(x+3,y+101,119,16,'#93867a');
          for(let i=0;i<120;i+=8)rect(x+3+i,y+99,2.8,21,'#cbc9be');
          rect(x+5,y+12,4,114,'#ead8c0');
          rect(x,y+121,128,6,'#e6dac6')
        }else{
          rect(x+left-4,y+bottom+3,w+8,3.5,'#9e9b8d');
          rect(x+left-4,y+bottom,w+8,3.5,'#eae4d7');
          if(!glass&&rnd()<.57&&s<14){
            const u=x+left+w-23,q=y+bottom+6;
            rect(u-1,q+2,26,18,'#47483b6c');rect(u,q,24,14,'#dcddcf');
            ctx.fillStyle='#747e7f';ctx.beginPath();ctx.arc(u+8,q+7,6,0,Math.PI*2);ctx.fill();
            for(let k=0;k<12;k+=2)rect(u+1,q+1+k,15,.78,'#cccfc8')
          }
        }
        if(glass)rect(x,y+110,128,16,'#bec4bf')
      }
    }else if(s===9||s===10){
      for(let j=0;j<512;j+=8){
        rect(j,0,3,512,'#fffadd27');rect(j+3,0,1.5,512,'#07161c55')
      }
      for(let j=0;j<512;j+=12)rect(0,j,512,1.3,'#17242b31')
    }else{
      for(let j=0;j<512;j+=64)for(let i=0;i<512;i+=64){
        rect(i,j,63.2,63.2,'rgba(237,222,197,'+rnd()*.26+')');rect(i,j,63.2,1.2,'#7570674c')
      }
    }
    const img=ctx.getImageData(s%4*512,(s>>2)*512,512,512);const a=img.data;
    for(let i=0;i<a.length;i+=4){
      const off=17*(rnd()-.55);a[i]+=off;a[i+1]+=off;a[i+2]+=off
    }
    ctx.putImageData(img,s%4*512,(s>>2)*512);ctx.restore();
  }
}

// Keep the same Float32 accumulation order as computeVertexNormals. Vertex
// positions are already quantized to their final GPU representation here.
function finish(key,b){
  const position=new Float32Array(b.p),normal=new Float32Array(b.p.length);
  const index=b.ix.some(n=>n>=65535)?new Uint32Array(b.ix):new Uint16Array(b.ix);
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<position.length;i+=3){
    const x=position[i],y=position[i+1],z=position[i+2];
    x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y);z0=min(z0,z);z1=max(z1,z);
  }
  const x=(x0+x1)*.5,y=(y0+y1)*.5,z=(z0+z1)*.5;
  let r2=0;
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const cx=position[c]-position[b],cy=position[c+1]-position[b+1],cz=position[c+2]-position[b+2];
    const ax=position[a]-position[b],ay=position[a+1]-position[b+1],az=position[a+2]-position[b+2];
    const nx=cy*az-cz*ay,ny=cz*ax-cx*az,nz=cx*ay-cy*ax;
    for(let j=i;j<i+3;j++){
      const n=index[j]*3;
      normal[n]+=nx;normal[n+1]+=ny;normal[n+2]+=nz;
    }
  }
  for(let i=0;i<normal.length;i+=3){
    const nx=normal[i],ny=normal[i+1],nz=normal[i+2],scale=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    normal[i]=nx*scale;normal[i+1]=ny*scale;normal[i+2]=nz*scale;
    r2=max(r2,(position[i]-x)**2+(position[i+1]-y)**2+(position[i+2]-z)**2);
  }
  return {key,position,index,normal,uv:new Float32Array(b.uv),facade:new Float32Array(b.type),color:new Float32Array(b.c),sphere:[x,y,z,Math.sqrt(r2)]};
}

// Assign the random tint in original survey order, then build and pack one
// district at a time. Only a single district holds temporary JS vertex lists.
export function cityBlocks({buildings,roofs,palette},T){
  const r=lcg(4739),districts=new Map();
  for(const model of buildings){
    const id=model[0];
    if(id===127025729||id===1444077815||id===1495928504)continue;
    // Consume each tint in survey order, including stands now drawn by sports.js.
    const tint=.78+.24*r();
    if(isGuiyuanStand(id))continue;
    const [x,z]=model[7][0][0],key=floor((x+960)/310)+16*floor((z+1920)/310);
    if(!districts.has(key))districts.set(key,[]);
    // The OSM amenity=toilets footprint was assigned six storeys by the
    // neighboring height raster. Keep the surveyed outline and use one storey.
    const building=id===1445854278?[id,6,3.15,1,model[4],model[5],0,model[7]]:model;
    districts.get(key).push([building,tint]);
  }
  const blocks=[];
  for(const [key,models] of districts){
    const dst={p:[],uv:[],c:[],ix:[],type:[]};
    for(const [[id,type,height,storeys,base,low,roof,outline],tint] of models){
      const ring=outline[0];
      const hip=roofs[id],early=hip||id===1383419891;
      const {p,uv,c,ix}=dst,top=base+(hip?.lip??height),flat=type===5||type===6;
      const [red,green,blue]=palette[id%7];
      const panel=early?(hip?15:14):type===0?(id%4===1?7:0):type===1?(id%2?1:7):type===2?(id%3===1?12:2):type===3?(id%2===0?3:13):type===4?4:type===6?6:5;
      function pt(x,y,z,u,w,m,b){
        p.push(x,y,z);uv.push(u,w);dst.type.push(m);
        c.push(red*tint*b,green*tint*b,blue*tint*b)
      }
      function quad(a,b,d,e){
        const j=p.length/3;
        pt(...a);pt(...b);pt(...d);pt(...e);ix.push(j,j+1,j+2,j,j+2,j+3)
      }
      // Use stone below the inhabited storey at both sloping sites.
      const plinth=id===1444077816?30.54:id===1445854278?low:null;
      const floorHeight=(top-base)/max(1,storeys),wallBottom=type===5?top-.19:plinth!=null?base+.12:low;
      const cap=roof===1?9:roof===2?10:8;
      let bx=Infinity,bz=Infinity,ex=-Infinity,ez=-Infinity;
      const threeRings=outline.map(o=>o.map(a=>new T.Vector2(...a)));
      const triangles=T.ShapeUtils.triangulateShape(threeRings[0],threeRings.slice(1));
      const roofPoints=threeRings.flat();
      const start=p.length/3;
      for(const q of roofPoints){
        const {x,y:z}=q;
        pt(x,top,z,x/13,z/13,cap,roof===1?.93:.88);
        bx=min(bx,x);bz=min(bz,z);ex=max(ex,x);ez=max(ez,z)
      }
      for(const [a,b,d] of triangles)ix.push(a+start,d+start,b+start);
      for(const o of outline){
        if(o.length<3)continue;
        const ccw=T.ShapeUtils.area(o.map(a=>new T.Vector2(...a)))>0;
        const ordered=(ccw===(o===ring))?[...o].reverse():o;
        for(let i=0;i<ordered.length;i++){
          const [x,z]=ordered[i],[xx,zz]=ordered[(i+1)%ordered.length];
          const dx=xx-x,dz=zz-z,len=Math.hypot(dx,dz);
          if(len<.05)continue;
          const count=max(1,round(len/(type===1?3.61:type===2?3.11:2.96)));
          const style=(flat&&len<9)||len<1.01||type===5?11:panel;
          const repeat=count*.25;
          const left=(id+i)%4*.25,right=left+repeat;
          const u0=(wallBottom-base)/floorHeight*.25,u1=storeys*.25;
          const dark=type===5?.75:.56;
          quad([x,wallBottom,z,left,u0,style,dark],[xx,wallBottom,zz,right,u0,style,dark],[xx,top,zz,right,u1,style,1],[x,top,z,left,u1,style,1]);
          if(plinth!=null){
            const bottom=plinth,t=len/8,v=(wallBottom-bottom)/8;
            quad([x,bottom,z,0,0,11,.55],[xx,bottom,zz,t,0,11,.55],
              [xx,wallBottom,zz,t,v,11,.89],[x,wallBottom,z,0,v,11,.89]);
          }
          if(!flat&&len>.68){
            const nx=-dz/len,nz=dx/len;
            const a=x+.165*nx,b=z+.165*nz,f=xx+.165*nx,g=zz+.165*nz;
            const rim=hip?top-.05:top+.28;
            quad([a,top-.17,b,0,0,11,.82],[f,top-.17,g,len*.09,0,11,.82],[f,rim,g,len*.09,.1,11,1.17],[a,rim,b,0,.1,11,1.17]);
            quad([a,rim,b,0,0,11,1],[f,rim,g,len*.09,0,11,1],[xx,top,zz,len*.09,.1,11,.76],[x,top,z,0,.1,11,.76]);
            if(height>9&&len>7){
              const ledge=base+floorHeight+.04,xxa=x+.16*nx,zza=z+.16*nz,xxb=xx+.16*nx,zzb=zz+.16*nz;
              quad([xxa,ledge-.2,zza,0,.04,11,.57],[xxb,ledge-.2,zzb,1,.04,11,.57],[xxb,ledge,zzb,1,.01,11,1.02],[xxa,ledge,zza,0,.01,11,1.02]);
            }
          }
        }
      }
      if(type===5){
        for(const [x,z] of ring.filter((_,i)=>i%2===0)){
          const w=.09;
          quad([x-w,low,z,0,0,11,.67],[x+w,low,z,.1,0,11,.67],[x+w,top,z,.1,.5,11,.98],[x-w,top,z,0,.5,11,.98]);
          quad([x,low,z-w,0,0,11,.67],[x,low,z+w,.1,0,11,.67],[x,top,z+w,.1,.5,11,.98],[x,top,z-w,0,.5,11,.98])
        }
      }
      // A roof access room sits on the largest interior triangle, never out
      // over a courtyard or across the gap between two wings of a residence.
      if(hip){
        const coords=hip.coords;
        for(let i=0;i<coords.length;i+=28){
          const j=p.length/3;
          for(let u=i;u<i+28;u+=7)pt(coords[u],coords[u+1],coords[u+2],coords[u+3],coords[u+4],coords[u+5],coords[u+6]);
          ix.push(j,j+1,j+2,j,j+2,j+3);
        }
      }
      if(!flat&&!early&&height>7&&ex-bx>8&&ez-bz>7&&triangles.length){
        let area=0,center;
        for(const tri of triangles){
          const [a,b,d]=tri.map(j=>roofPoints[j]);
          const w=a.distanceTo(b),e=a.distanceTo(d),f=b.distanceTo(d);
          const rad=abs((b.x-a.x)*(d.y-a.y)-(d.x-a.x)*(b.y-a.y))/(w+e+f);
          if(rad>area){area=rad;center=[(a.x*f+b.x*e+d.x*w)/(w+e+f),(a.y*f+b.y*e+d.y*w)/(w+e+f)]}
        }
        if(area>1.67){
          const [x,z]=center,w=min(3.54,area*.79),d=min(2.71,area*.62),y=top+(height>20?2.68:1.48);
          const corners=[[x-w,z-d],[x-w,z+d],[x+w,z+d],[x+w,z-d]];
          for(let i=0;i<4;i++){
            const [x1,z1]=corners[i],[x2,z2]=corners[(i+1)%4];
            quad([x1,top,z1,0,0,11,.67],[x2,top,z2,1,0,11,.67],[x2,y,z2,1,.36,11,1],[x1,y,z1,0,.36,11,1])
          }
          quad(...corners.map(([u,b],i)=>[u,y,b,(i>>1)*.51,(i===0||i===3)?.01:.59,cap,.96]))
        }
      }
    }
    blocks.push(finish(key,dst));
  }
  return blocks;
}
