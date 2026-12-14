import {views,byKey} from './views.js';
import {uvToWorld} from './geo.js';
import {onTrack} from './campus/runners.js';
export const trails=[
  {id:'blossoms',title:'穿过牌坊上樱顶',image:'sakura',via:['gate','avenue','bend','kunpeng','sakura','old'],text:'珞珈门 · 教五转盘 · 鲲鹏广场 · 志德门 · 樱顶'},
  {id:'steps',title:'从樱顶走到行政楼',image:'admin',via:['old','sakura','stadium','admin',[749.53,-557.28],[750.71,-546.81]],end:'admin',text:'老图 · 樱花大道 · 九一二跑道 · 南看台折梯 · 行政楼前'},
  {id:'grove',title:'沿环山北路爬坡',image:'hillroad',via:['admin','mountain',[997.4,-373.2],[1059.5,-364.9],'hillroad',[1220.9,-345.6],[1313.6,-363.3]],text:'九一二南看台 · 学府路 · 环山北路 · 山林弯道'},
  {id:'southern',title:'从珞瑜门到信图',image:'bamboo',via:['luoyu','teaching',[199.04,704],[199.04,685],[199.04,666],'bamboo','info'],text:'珞瑜门 · 友谊广场 · 主教西拱门 · 信操 · 信部图书馆'},
  {id:'water',title:'信操到星湖',image:'star',via:['bamboo','liesmars','star',[77,613],'xinghu'],text:'信操 · 老国重楼 · 星湖折桥 · 博望亭 · 星湖综合实验大楼'},
  {id:'between',title:'从牌坊走到信图',image:'crossroad',via:['gate',[-60.6,3.2],[-84.45,19.35],[-85.6,34.8],[-84.1,102],[-104,169],[-58.7,269.4],[-24.2,346.0],[67,318.2],[199.7,318.2],[199.4,451.6],'info'],text:'珞珈门 · 汉林西路口 · 求是大道 · 求是二路 · 信部图书馆',labels:{2:'汉林西路口',4:'求是大道',7:'星湖二路口',9:'求是二路口'}},
  {id:'lap912',title:'绕九一二跑一圈',image:'stadium',via:['stadium'],lap:'september',text:'西直道出发 · 绕过南看台 · 北弯道返回'},
  {id:'lapinfo',title:'绕信操跑一圈',image:'bamboo',via:['bamboo'],lap:'bamboo',text:'主席台出发 · 经过信图 · 绕回主教一侧'},
];
export function composeTrail(world,nav,index){
  const trail=trails[index],pts=[],stops=[];
  function xy(v){
    const [x,z]=typeof v==='string'?views[byKey[v]].walk:v;
    return {x,z}
  }
  let total=0;
  if(trail.lap){
    // 30 cm out from the inner curb. Sample the same arcs as the lane
    // markings, independent of the path planner's shortcut smoothing.
    const [x,z,yaw,y,L,R]=world.fields[trail.lap];
    const r=R+.3,len=4*L+2*Math.PI*r,offset=trail.lap==='september'?len*.5:0;
    for(let j=0;j<=320;j++){
      const [u,v]=onTrack(L,r,offset+len*j/320);
      const [qx,qz]=uvToWorld({x,z,yaw},u,v);
      const last=pts.at(-1);if(last)total+=Math.hypot(qx-last.x,qz-last.z);
      pts.push({x:qx,z:qz})
    }
  }
  for(let j=1;j<trail.via.length;j++){
    const start=xy(trail.via[j-1]),end=xy(trail.via[j]),route=nav.route(start,end);
    if(!route?.length)return null;
    for(const q of route){
      const p=pts.at(-1),d=p?Math.hypot(p.x-q.x,p.z-q.z):0;
      if(p&&d<.04)continue;
      total+=d;pts.push(q)
    }
    const key=trail.via[j];
    if(typeof key==='string')stops.push({at:total,title:views[byKey[key]].name});
    else if(trail.labels?.[j])stops.push({at:total,title:trail.labels[j]})
  }
  if(pts.length<2)return null;
  const first=pts[0],profile=[{d:0,x:first.x,z:first.z,y:world.elevation(first.x,first.z)}];
  let d=0,low=profile[0].y,high=low;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z;
    const len=Math.hypot(dx,dz),n=Math.ceil(len/2);
    for(let j=1;j<=n;j++){
      const y=world.elevation(a.x+dx*j/n,a.z+dz*j/n);
      profile.push({d:d+len*j/n,x:a.x+dx*j/n,z:a.z+dz*j/n,y});low=Math.min(low,y);high=Math.max(high,y)
    }
    d+=len;
  }
  const last=trail.end??trail.via.at(-1);
  return {index,lap:trail.lap,title:trail.title,keys:trail.via.filter(v=>typeof v==='string'),pts,length:total,profile,low,high,stops,start:byKey[trail.via[0]],end:byKey[last]??-1,step:0}
}
export const metres=m=>m>999?(m/1000).toFixed(2)+' km':Math.round(m)+' m';
export function trailMarkup(trail){
  const {profile,low,high,length}=trail;
  const spread=Math.max(4,high-low),elev=Math.round(low)===Math.round(high)?'约 '+Math.round(low):Math.round(low)+'–'+Math.round(high);
  const points=profile.map(({d,y})=>(240*d/length).toFixed(2)+','+(37-32*(y-low)/spread).toFixed(2)).join(' ');
  return '<div class="lineStats"><span>'+metres(length)+'</span><span>模拟高程 '+elev+' m</span></div>'+
    '<svg viewBox="0 0 240 42" class="terrainProfile" preserveAspectRatio="none" role="slider" tabindex="0" aria-label="沿途模拟高程，拖动或按左右键查看位置" aria-valuemin="0" aria-valuemax="1000" aria-valuenow="0">'+
    '<path d="M0,42 L'+points+' L240,42 Z" fill="rgb(112 219 205 / .15)" />'+
    '<polyline points="'+points+'" fill="none" stroke="#88ddd1" stroke-linejoin="round" stroke-width="1.8"/><path class="probe" d="M0 0 V42" stroke="#ffe2a6" stroke-width="1.45" visibility="hidden"/></svg>'
}