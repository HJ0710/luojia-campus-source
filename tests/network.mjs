import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
await fs.mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:800,height:490},deviceScaleFactor:1});
page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('fail'))console.log(m.text())});page.on('pageerror',e=>console.log(e.stack));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,390))});
try{
 await page.goto('http://127.0.0.1:5288/?review=1&lab=1&mode=lite');
 await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:60000});
 const all=process.argv.includes('--all');
 const data=await page.evaluate(async all=>{
   const {world}=window.survey,{views,byKey}=await import('/src/views.js'),{buildNav}=await import('/src/path.js');
   const t=performance.now(),nav=buildNav(world),timing=performance.now()-t;
   const points=views.map(a=>{
    const [x,z]=a.walk;
    return {name:a.key,x,z,y:world.elevation(x,z).toFixed(2),valid:world.walkable(x,z),cost:world.nav.at(x,z),near:nav.nearest(x,z,50,true)}
   });
   const routes=[];
   const pairs=all?points.flatMap((a,i)=>points.slice(i+1).map(b=>a.name+' '+b.name)):['gate avenue','gate sakura','gate info','sakura old','old admin','stadium admin','admin info','info bamboo','bamboo liesmars','liesmars xinghu','bamboo luoyu','gate library','library museum','museum gym','gym kunpeng','kunpeng sakura','sakura science','admin mountain','luoyu old','avenue east','star liesmars','star xinghu','star bamboo','star teaching','luoyu teaching','teaching info','admin old','east mountain','bamboo gate','gate admin','info admin','gate crossroad','crossroad bend','bend hillroad','mountain hillroad','teaching bamboo','star luoyu'];
   for(const pair of pairs){
     const [src,dst]=pair.split(' ').map(k=>points[byKey[k]]);
     const t=performance.now();
     const path=nav.route(src,dst),dt=performance.now()-t;
     if(!path){console.warn(pair,'fail',JSON.stringify(Array.from(nav.assessed).slice(-18).map(n=>[world.nav.px(n),world.nav.pz(n)])));routes.push({pair,error:'unreachable'});continue}
     let l=0,asc=0,drop=0,steep=[],blocks=[],maxStep=0,maxIncline=0;
     for(let i=1;i<path.length;i++){
       const {x,z}=path[i-1],dx=path[i].x-x,dz=path[i].z-z;
       const d=Math.hypot(dx,dz),n=Math.ceil(d/.215);
       let y=world.elevation(x,z);
       for(let j=1;j<=n;j++){
         const u=x+dx*j/n,v=z+dz*j/n,yn=world.elevation(u,v),dy=yn-y;
         if(Math.abs(dy)>.42)steep.push([+u.toFixed(1),+v.toFixed(1),dy.toFixed(2)]);
         if(!world.walkable(u,v,.21))blocks.push([+u.toFixed(1),+v.toFixed(1)]);
         maxStep=Math.max(Math.abs(dy),maxStep);
         asc+=Math.max(0,dy);drop+=Math.max(0,-dy);y=yn;
       }
       maxIncline=Math.max(maxIncline,Math.abs(y-world.elevation(x,z))/d);l+=d;
     }
     routes.push({pair,dt:Math.round(dt),distance:Math.round(l),up:asc.toFixed(1),down:drop.toFixed(1),maxStep:maxStep.toFixed(2),maxIncline:maxIncline.toFixed(2),steep:steep.slice(0,12),blocks:blocks.slice(0,12),path})
   }
   const linkCheck=[];
   for(const p of world.stairways)for(let i=1;i<p.length;i++)if(!Number.isFinite(nav.segment(p[i-1],p[i],'deck')))linkCheck.push([p[i-1],p[i]]);
   return {timing,points,routes,linkCheck,stream:world.stream.stats()}
 },all);
 await fs.writeFile(all?'shots/all-routes.json':'shots/network.json',JSON.stringify(data,null,2));
 console.log('prep',data.timing.toFixed(0),'bad endpoints',data.points.filter(a=>!a.valid||!a.cost));
 for(const {pair,dt,distance,up,down,maxStep,steep,blocks,error} of data.routes)if(!all||error||blocks?.length||steep?.length)console.log(pair,error||[dt,distance,up,down,maxStep,steep?.length,blocks?.length].join(' '));
 const bad=data.routes.filter(r=>r.error||r.blocks.length||r.steep.length);
 console.log('walked',data.routes.length,'routes, problems',bad.length,'link warnings',data.linkCheck.length,'total simulated m',data.routes.reduce((s,r)=>s+(r.distance||0),0));
 if((all&&data.routes.length!==data.points.length*(data.points.length-1)/2)||bad.length||data.linkCheck.length||data.points.some(p=>!p.valid||!p.cost))process.exitCode=1
}finally{await browser.close()}
