// Measure the exported website. Every cold run uses a fresh Chrome process and
// profile. The warm run uses a second navigation in that same browser context.
// node tests/startup.mjs [--desktop|--phone] [--local|--limited] [--cold-only]
//   [--view=stadium,info] [--runs=5] [--prefix=trial]
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {views,byKey} from '../src/views.js';
const has=key=>process.argv.includes('--'+key);
const opt=(key,fallback)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.split('=')[1]??fallback;
const keys=opt('view','stadium,info').split(','),runs=Number(opt('runs','1'));
assert.ok(keys.every(key=>Object.hasOwn(byKey,key))&&Number.isInteger(runs)&&runs>0);
const base=process.env.TEST_URL||'http://127.0.0.1:4288/';
const devices=has('desktop')?[false]:has('phone')?[true]:[false,true];
const networks=has('local')?[false]:has('limited')?[true]:[false,true];
const tag=opt('prefix','startup');assert.match(tag,/^[a-zA-Z0-9_-]+$/);
const results=[],method={
  base,at:new Date().toISOString(),runs,
  browser:'Independent headless Chrome per cold case, cache initially empty. Warm navigation reuses the same context. No CPU throttling. Phone is desktop Chrome touch emulation.',
  network:'CDP Network.emulateNetworkConditions, 20 Mbps down, 10 Mbps up, 80 ms emulated latency in limited cases. Local cases have no throttling.',
  units:'ms since navigation start. readyMs uses body[data-ready], detailReadyMs uses body[data-detail-ready] if published. These are app milestones, not independent image quality checks.',
  drag:'A Playwright mouse or CDP touchscreen drag is issued as soon as the ready marker is observed. responseMs is the first animation frame after a changed minimap heading and a subsequent WebGL clear. Includes automation delay and the map update interval. Not a physical display or input latency measurement.',
  bytes:'Resource Timing entries completed by readyMs. Body includes cached bytes. Transfer includes estimated HTTP headers. Worker-only fetches may not appear in the document timeline.'
};
await mkdir('shots',{recursive:true});
const median=v=>{v.sort((a,b)=>a-b);return (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2};
async function save(){
  const grouped=Object.groupBy(results,r=>`${r.device}-${r.view}-${r.network}-${r.cache}`);
  const summary=Object.fromEntries(Object.entries(grouped).map(([id,rows])=>[id,{
    n:rows.length,...Object.fromEntries(['readyMs','responseMs','detailReadyMs','longestTaskMs','encodedBodyBytes','transferBytes'].map(k=>{
      const vals=rows.map(r=>r[k]).filter(Number.isFinite);
      return [k,vals.length?{median:median(vals),worst:Math.max(...vals)}:null]
    }))
  }]));
  await writeFile(`shots/${tag}.json`,JSON.stringify({method,summary,results},null,2)+'\n');
}
function instrument(){
  performance.setResourceTimingBufferSize(3000);
  const t=window.__bench={long:[],steps:[],lost:0};
  document.addEventListener('webglcontextlost',()=>t.lost++,true);
  new PerformanceObserver(list=>{for(const r of list.getEntries())t.long.push([Math.round(r.startTime),Math.round(r.duration)])}).observe({type:'longtask',buffered:true});
  new MutationObserver(()=>{
    const label=document.querySelector('#loadlabel')?.textContent;
    if(label&&label!==t.steps.at(-1)?.label)t.steps.push({label,ms:Math.round(performance.now())});
    if(!t.ready&&document.body?.dataset.ready==='true')t.ready=performance.now();
    if(!t.detail&&document.body?.dataset.detailReady==='true')t.detail=performance.now();
  }).observe(document,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-ready','data-detail-ready']});
  const ctx=CanvasRenderingContext2D.prototype,rotate=ctx.rotate;
  ctx.rotate=function(angle){
    if(this.canvas.parentElement?.id==='mini'){
      if(t.down&&t.initial!=null&&Math.abs(angle-t.initial)>.01)t.changed??=performance.now();
      t.heading=angle;
    }
    return rotate.apply(this,arguments);
  };
  document.addEventListener('pointerdown',e=>{if(e.target.id==='view'){t.down=performance.now();t.initial=t.heading}},true);
  const proto=WebGL2RenderingContext.prototype,clear=proto.clear;
  proto.clear=function(){
    const result=clear.apply(this,arguments);
    if(this.canvas.id==='view'){
      t.firstClear??=performance.now();
      if(t.changed&&!t.redraw){t.redraw=performance.now();requestAnimationFrame(()=>{t.response=performance.now()})}
    }
    return result
  };
}
for(const phone of devices)for(const limited of networks)for(const key of keys)for(let run=1;run<=runs;run++){
  const device=phone?'touch':'desktop',network=limited?'20mbps':'local';
  const url=new URL(base);url.searchParams.set('view',key);
  const width=phone?393:1440,height=phone?852:855;
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info','--disable-background-timer-throttling']});
  try{
    const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1});
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    if(limited)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:20e6/8,uploadThroughput:10e6/8});
    await page.addInitScript(instrument);
    let errors=[],navigations=0;
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>{if(r.url().startsWith('http'))errors.push(`${new URL(r.url()).pathname} ${r.failure()?.errorText}`)});
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('OUT_OF_MEMORY'))errors.push(m.text().slice(0,300))});
    page.on('framenavigated',f=>{if(f===page.mainFrame()&&f.url().startsWith('http'))navigations++});
    for(const cache of has('cold-only')?['cold']:['cold','warm']){
      const id={device,view:key,network,cache,run,chrome:browser.version()};
      errors=[];navigations=0;
      try{
        if(cache==='warm')await page.goto('about:blank');
        await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
        await page.waitForFunction(()=>window.__bench.ready||!!document.querySelector('#loading button'),null,{timeout:100000});
        const pivot=await page.evaluate(()=>{
          if(!window.__bench.ready)throw Error(document.querySelector('#loadlabel').textContent);
          for(const y of [.46,.38,.55])for(const x of [.58,.65,.5]){
            const pt={x:Math.round(x*innerWidth),y:Math.round(y*innerHeight)};
            if(document.elementFromPoint(pt.x,pt.y)?.id==='view')return {...pt,label:document.querySelector('#spot')?.textContent}
          }
          throw Error('Camera canvas is still covered at the ready marker');
        });
        if(phone){
          const send=(type,dx=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:pivot.x+dx,y:pivot.y}]});
          await send('touchStart');await send('touchMove',-55);await send('touchMove',-94);await send('touchEnd');
        }else{
          await page.mouse.move(pivot.x,pivot.y);await page.mouse.down();await page.mouse.move(pivot.x-94,pivot.y,{steps:2});await page.mouse.up()
        }
        await page.waitForFunction(()=>window.__bench.response,null,{timeout:20000});
        await page.waitForFunction(()=>document.body.dataset.detailReady!=='false',null,{timeout:60000});
        await page.waitForTimeout(300);
        const measured=await page.evaluate(()=>{
          const b=window.__bench,r=Math.round,canvas=document.querySelector('#view');
          const requests=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
            .filter(e=>e.name.startsWith('http')&&e.responseEnd<=b.ready).map(e=>({path:new URL(e.name).pathname,start:r(e.startTime),end:r(e.responseEnd),body:e.encodedBodySize,transfer:e.transferSize}));
          const sum=(field,rows=requests)=>rows.reduce((n,e)=>n+e[field],0);
          const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
          return {readyMs:r(b.ready),responseMs:r(b.response),downMs:r(b.down),responseAfterDownMs:r(b.response-b.down),detailReadyMs:b.detail?r(b.detail):null,firstClearMs:r(b.firstClear),
            longestTaskMs:Math.max(0,...b.long.filter(([start])=>start<b.ready).map(([,duration])=>duration)),longTasks:b.long,steps:b.steps,
            mode:document.querySelector('#detail')?.getAttribute('aria-pressed')==='true'?'lite':'balanced',label:document.querySelector('#spot')?.textContent,losses:b.lost,
            backing:[canvas.width,canvas.height],gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,requests,transferBytes:sum('transfer'),encodedBodyBytes:sum('body'),geoBytes:sum('body',requests.filter(q=>q.path.endsWith('.bin'))),
            cacheHits:requests.filter(q=>q.transfer===0&&q.body>0).length};
        });
        measured.afterDragLabel=measured.label;measured.label=pivot.label;
        assert.equal(measured.label,views[byKey[key]].name);
        assert.equal(measured.mode,'balanced');assert.equal(measured.losses,0);assert.equal(navigations,1);assert.deepEqual(errors,[]);
        results.push({...id,...measured,errors});await save();
        console.log(device,key,network,cache,run,'ready/drag/detail/longest ms',measured.readyMs,measured.responseMs,measured.detailReadyMs,measured.longestTaskMs,'transfer bytes',measured.transferBytes);
      }catch(error){
        results.push({...id,failure:error.message,errors,navigations});await save();throw error
      }
    }
  }finally{await browser.close()}
}
