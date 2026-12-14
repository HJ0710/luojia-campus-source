// Vite development build. Run separately from tests/startup.mjs.
// node tests/streaming.mjs [--phone] [--rounds=2] [--minutes=15] [--trace] [--retained]
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {byKey} from '../src/views.js';
import {settle} from './settle.mjs';
const phone=process.argv.includes('--phone'),trace=process.argv.includes('--trace');
const number=(name,fallback)=>Number(process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??fallback);
const retained=process.argv.includes('--retained');
const minutes=number('minutes',0),rounds=number('rounds',2);
assert.ok(Number.isFinite(minutes)&&minutes>=0&&Number.isInteger(rounds)&&rounds>=1);
const url=new URL(process.env.DEV_URL||'http://127.0.0.1:5288/');url.searchParams.set('review','1');url.searchParams.set('view','stadium');
const device=phone?'touch':'desktop',width=phone?393:1440,height=phone?852:855;
const out='shots/streaming-'+device+(minutes?'-'+minutes+'min':'')+(retained?'-retained':'');
await mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[],samples=[],routes=[];
const report={device,minutes,rounds,viewport:[width,height],url:url.href,chrome:browser.version(),start:new Date().toISOString(),
  method:'Vite development build. Chrome touch emulation on the host GPU when --phone is set. Frame intervals use rAF timestamps following WebGL clears, including transitions. Heap and Three.js geometry/texture counts are periodic samples. Delete counts are distinct GL handles passed to deleteBuffer/deleteTexture on the main scene context, not measured driver memory.',
  samples,errors,routes};
const save=()=>writeFile(out+'.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'||/OUT_OF_MEMORY|CONTEXT_LOST_WEBGL/i.test(e.text()))errors.push(e.text().slice(0,220))});
 page.on('crash',()=>errors.push('page crashed'));
 let navs=0;page.on('framenavigated',f=>{if(f===page.mainFrame()&&++navs>1)errors.push('unexpected reload')});
 await page.addInitScript(()=>{
   const t=window.__streamTest={buffers:0,textures:0,deletedBuffers:0,deletedTextures:0,losses:0,frames:[],running:false};
   document.addEventListener('webglcontextlost',()=>t.losses++,true);
   const proto=WebGL2RenderingContext.prototype;
   for(const type of ['Buffer','Texture']){
     const create=proto['create'+type],remove=proto['delete'+type],live=new WeakSet();
     proto['create'+type]=function(){
       const v=create.apply(this,arguments);
       if(v&&this.canvas.id==='view'){live.add(v);t[type.toLowerCase()+'s']++}
       return v
     };
     proto['delete'+type]=function(v){
       const result=remove.apply(this,arguments);
       if(v&&live.delete(v))t['deleted'+type+'s']++;
       return result
     };
   }
   let dirty=false;
   const clear=proto.clear;
   proto.clear=function(){if(t.running&&this.canvas.id==='view')dirty=true;return clear.apply(this,arguments)};
   function next(ts){if(dirty)t.frames.push(ts);dirty=false;requestAnimationFrame(next)}
   requestAnimationFrame(next);
 });
 await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:65000});
 await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:90000});
 assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').innerText());
 assert.equal(await page.getAttribute('#detail','aria-pressed'),'false');
 assert.ok(await page.evaluate(()=>!!window.survey?.world?.stream?.stats&&!!window.survey.world.stream.idle),'Use Vite dev with ?review=1');
 const start=Date.now();
 const elapsed=()=>Math.round((Date.now()-start)/10)/100;
 const sample=async key=>{
   const before=Date.now();await settle(page);
   const state=await page.evaluate(()=>{
     const {world,camera,renderer}=survey;
     const {buffers,textures,deletedBuffers,deletedTextures,losses}=window.__streamTest;
     return {stream:world.stream.stats(),memory:{...renderer.info.memory,programs:renderer.info.programs?.length},
       gl:{buffers,textures,deletedBuffers,deletedTextures,liveBuffers:buffers-deletedBuffers,liveTextures:textures-deletedTextures,losses},
       heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576),position:camera.position.toArray(),areas:world.areas.length,structures:world.structures.length};
   });
   const row={key,sec:elapsed(),settleMs:Date.now()-before,...state};samples.push(row);
   if(trace)console.log(key,row.sec,state.stream.active.length,'active',state.stream.evicted,'evicted',state.gl.liveBuffers,'buffers',state.memory.geometries,'geometries');
   assert.equal(state.stream.pending,0,key+' pending');assert.equal(state.stream.errors,0);
   assert.ok(state.stream.active.length<=state.stream.limit,key+' landmark cache exceeded');
   assert.ok(state.stream.terrain.active.length<=12,key+' terrain residency exceeded');
   assert.equal(state.areas,samples[0].areas,key+' duplicated collision layer');
   assert.equal(state.gl.losses,0,key+' lost context');assert.deepEqual(errors,[]);
   assert.equal(state.stream.active.length,new Set(state.stream.active).size,key+' duplicate landmarks');
   assert.ok(state.position.every(Number.isFinite));
   return row
 };
 const walkSnapshot=()=>page.evaluate(async()=>{
   const {views,byKey}=await import('/src/views.js');const {world,control}=survey;
   const points=views.map(({walk:[x,z]})=>[world.elevation(x,z),world.walkable(x,z)]);
   const stairs=world.stairways.flatMap(line=>line.map(({x,z})=>[world.elevation(x,z),world.walkable(x,z)]));
   const point=key=>{const [x,z]=views[byKey[key]].walk;return {x,z}};
   const route=control.nav.route(point('stadium'),point('info'));
   if(!route?.length)throw Error('No route from 九一二 to 信图');
   return {points,stairs,length:route.reduce((s,p,i)=>i?s+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):s,0)}
 });
 const reference=await walkSnapshot();
 assert.ok(reference.points.every(([h,w])=>w&&Number.isFinite(h)));assert.ok(reference.stairs.length>0);
 report.navigation={points:reference.points.length,stairs:reference.stairs.length,distance:reference.length};
 const initial=await sample('start');
 assert.ok(initial.stream.active.includes('行政楼与九一二南看台'));
 assert.ok(!initial.stream.active.includes('信息科学分馆'),'Remote library is resident on launch');
 assert.ok(initial.stream.active.length<initial.structures,'All landmarks are resident on launch');
 const labels={stadium:'行政楼与九一二南看台',admin:'行政楼与九一二南看台',gate:'国立武汉大学牌楼',sakura:'老斋舍与老图书馆',old:'老斋舍与老图书馆',info:'信息科学分馆'};
 async function visit(key,round){
   await page.evaluate(i=>{survey.control.visit(i);survey.shadowUpdate(true)},byKey[key]);
   const row=await sample(`${round}-${key}`);
   if(labels[key])assert.ok(row.stream.active.includes(labels[key]),key+' missed primary landmark '+JSON.stringify(row.stream));
   if(key==='info'||key==='stadium')assert.deepEqual(await walkSnapshot(),reference,key+' navigation changed with residency');
   return row
 }
 // In the short test, advance the route in small simulation steps and yield
 // after each group. Duration mode uses actual walking and running.
 async function follow(id,realtime){
   const value=await page.evaluate(async ({id,realtime})=>{
     const {trails,composeTrail}=await import('/src/trails.js');const {world,control,camera}=survey;
     const trail=composeTrail(world,control.nav,trails.findIndex(v=>v.id===id));
     if(!trail||!control.follow(trail))throw Error('Could not start '+id);
     const start=performance.now(),deadline=start+Math.max(25000,trail.length*600);
     if(realtime&&!trail.lap)while(control.route.rate!==4)control.cycleRate();
     let steps=0;
     while(control.route){
       if(!realtime){for(let i=0;i<42&&control.route;i++)control.step(.056)}
       if(performance.now()>deadline)throw Error('Route timeout '+id);
       await new Promise(resolve=>requestAnimationFrame(resolve));steps++;
       const {x,y,z}=camera.position;
       if(!world.walkable(x,z)||!Number.isFinite(y)||Math.abs(y-world.elevation(x,z)-1.685)>.15)throw Error('Bad walking surface '+[id,x,y,z]);
     }
     const end=trail.pts.at(-1);
     return {id,realtime,length:trail.length,ms:Math.round(performance.now()-start),steps,err:Math.hypot(camera.position.x-end.x,camera.position.z-end.z)}
   },{id,realtime});
   routes.push(value);assert.ok(value.err<1e-5);await sample(id);
 }
 async function surveyFlight(){
   await page.evaluate(()=>{
     const {control}=survey;if(!control.aerial)control.takeFlight();control.raise(235);
     for(let i=0;i<24;i++)control.step(.06);
     survey.shadowUpdate(true)
   });
   await sample('flight');
   const yaw=await page.evaluate(()=>{survey.control.focusNorth();return survey.control.yaw});
   const a=Math.round(width*.75),b=Math.round(width*.21),y=Math.round(height*.45);
   if(phone){
     const cdp=await page.context().newCDPSession(page);
     try{for(let i=0;i<13;i++){
       await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a,y}]});
       await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b,y}]});
       await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
     }}finally{await cdp.detach()}
   }else for(let i=0;i<4;i++){await page.mouse.move(a,y);await page.mouse.down();await page.mouse.move(b,y);await page.mouse.up()}
   const turn=Math.abs(yaw-await page.evaluate(()=>survey.control.yaw));
   assert.ok(turn>=Math.PI,'Expected at least half a turn, got '+turn);await sample('turn');
 }
 const returns=[];
 // Diagnostic mode only. Forced collection is never used during a normal run.
 let collect;
 if(retained){
   const cdp=await page.context().newCDPSession(page);
   report.retained=[];
   report.method+=' Diagnostic mode forces main-target garbage collection at the start and on each return. Frame statistics include this overhead. Values are in bytes and exclude graphics driver memory.';
   collect=async key=>{
     const before=await cdp.send('Runtime.getHeapUsage');
     await cdp.send('HeapProfiler.collectGarbage');
     const after=await cdp.send('Runtime.getHeapUsage');
     const dom=await cdp.send('Memory.getDOMCounters');
     const workers=await Promise.all(page.workers().map(w=>w.evaluate(()=>({
       usedBytes:self.performance?.memory?.usedJSHeapSize??null
     }))));
     report.retained.push({key,sec:elapsed(),before,after,dom,workers});
     console.log('retained',key,after.usedSize,after.backingStorageSize,dom.nodes);
   };
   await collect('start');
 }
 await page.evaluate(()=>{window.__streamTest.running=true});
 let round=0;
 do{
   round++;
   await visit('admin',round);await visit('sakura',round);await visit('old',round);
   if(round===1||minutes)await follow('steps',minutes>0);
   await surveyFlight();
   await visit('info',round);await visit('bamboo',round);
   if(round===1||minutes)await follow('lapinfo',minutes>0);
   for(const key of ['liesmars','xinghu','gate'])await visit(key,round);
   await page.evaluate(async indexes=>{
     for(const i of indexes){survey.control.visit(i);survey.shadowUpdate(true);await new Promise(resolve=>requestAnimationFrame(resolve))}
   },['info','stadium','gate','old','info','gate'].map(k=>byKey[k]));
   await visit('info',round);
   const back=await visit('stadium',round);returns.push(back);if(retained)await collect(round);
   console.log('round',round,'s',back.sec,'created/evicted',back.stream.created,back.stream.evicted,'gl deletes',back.gl.deletedBuffers,back.gl.deletedTextures,'geometries/textures',back.memory.geometries,back.memory.textures,'JS MiB',back.heapMiB);
   await save();
 }while(minutes?elapsed()<minutes*60:round<rounds);
 const frames=await page.evaluate(()=>{window.__streamTest.running=false;return window.__streamTest.frames});
 const deltas=frames.slice(1).map((x,i)=>x-frames[i]).sort((a,b)=>a-b);
 const pct=p=>+deltas[Math.ceil(p*deltas.length)-1].toFixed(2);
 assert.ok(deltas.length>2);
 const end=returns.at(-1);
 report.summary={elapsed:elapsed(),rounds:round,frameIntervals:deltas.length,p50Ms:pct(.50),p95Ms:pct(.95),p99Ms:pct(.99),stallsOver100Ms:deltas.filter(t=>t>100).length,maxFrameMs:deltas.at(-1),
   maxActive:Math.max(...samples.map(r=>r.stream.active.length)),maxHeapSampleMiB:Math.max(...samples.map(r=>r.heapMiB)),
   deletedBuffers:end.gl.deletedBuffers-initial.gl.deletedBuffers,deletedTextures:end.gl.deletedTextures-initial.gl.deletedTextures,
   returned:returns.map(r=>({sec:r.sec,active:r.stream.active.length,heapMiB:r.heapMiB,liveBuffers:r.gl.liveBuffers,liveTextures:r.gl.liveTextures,...r.memory}))};
 assert.ok(end.stream.evicted>initial.stream.evicted,'No geographic evictions');
 assert.ok(end.stream.created>initial.stream.created,'No geographic loads');
 assert.ok(report.summary.deletedBuffers>0,'No WebGL buffers released while streaming');
 if(initial.stream.terrain?.decimated)assert.ok(end.stream.terrain.evicted>initial.stream.terrain.evicted,'No terrain evictions');
 assert.deepEqual(errors,[]);
 report.passed=true;
 console.log('stream summary',JSON.stringify(report.summary));
}catch(error){report.passed=false;report.failure=error.stack;throw error}
finally{await browser.close();await save()}
