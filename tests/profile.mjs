import {settle} from './settle.mjs';
// Exercise the same production UI that a visitor sees. No runtime test hook
// is shipped. On Windows the GPU sample refers only to the spawned browser's
// GPU process, not to the NVIDIA adapter as a whole.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {views} from '../src/views.js';
await mkdir('shots',{recursive:true});
const name=process.env.MODE||'balanced';
const target=process.env.TEST_URL||'http://127.0.0.1:4288/?mode='+name+'&trail=blossoms';
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:[
  '--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding'
]});
let gpu,stage='blank';const counters=[],errors=[],rendered=[],memory=[];
const start=Date.now(),seconds=()=>+((Date.now()-start)/1000).toFixed(2);
try{
 const p=await browser.newPage({viewport:{width:1440,height:855},deviceScaleFactor:1});
 const cdp=await browser.newBrowserCDPSession();
 const processes=(await cdp.send('SystemInfo.getProcessInfo')).processInfo;
 const graphicsId=processes.find(q=>q.type.toLowerCase()==='gpu')?.id;
 if(process.platform==='win32'&&Number.isInteger(graphicsId)){
   const cmd=String.raw`$ErrorActionPreference='SilentlyContinue'
   Get-Counter -Counter '\GPU Process Memory(*)\Dedicated Usage' -SampleInterval 1 -Continuous | ForEach-Object {
     $total=($_.CounterSamples | Where-Object { $_.InstanceName -like 'pid_${graphicsId}_*' } | Measure-Object -Property CookedValue -Sum).Sum
     if ($total -gt 0) { [Console]::WriteLine([math]::Round($total / 1MB)) }
   }`;
   gpu=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',cmd],{windowsHide:true,stdio:['ignore','pipe','ignore']});
   createInterface({input:gpu.stdout}).on('line',v=>{if(Number(v)>0)counters.push({stage,t:seconds(),dedicatedMiB:Number(v)})});
 }
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',q=>{if(q.type()==='error'||q.text().includes('OUT_OF_MEMORY'))errors.push(q.text().slice(0,215))});
 await p.addInitScript(()=>{
   let dirty=false;const registry=WebGL2RenderingContext.prototype;
   const begin=registry.clear;
   registry.clear=function(...args){dirty=true;return begin.apply(this,args)};
   window.frameTimes=[];
   window.contextLosses=0;
   document.addEventListener('webglcontextlost',()=>window.contextLosses++,true);
   function next(t){if(dirty)window.frameTimes.push(t);dirty=false;requestAnimationFrame(next)}
   requestAnimationFrame(next)
 });
 const sample=async tag=>{
   const a=await p.evaluate(()=>({heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576),contexts:window.contextLosses,mode:document.querySelector('#detail')?.getAttribute('aria-pressed'),width:document.querySelector('#view')?.width,height:document.querySelector('#view')?.height}));
   memory.push({tag,t:seconds(),...a});assert.equal(a.contexts,0)
 };
 p.setDefaultTimeout(25000);
 await p.waitForTimeout(2750);
 stage='initialization';
 await p.goto(target,{waitUntil:'domcontentloaded',timeout:45000});
 await p.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.querySelector('#loading button'),null,{timeout:60000});
 await sample('ready');
 assert.equal(await p.getAttribute('body','data-ready'),'true');
 if(await p.isVisible('#picker')){
   await p.locator('#profile svg').waitFor();
   await p.click('#depart');await p.locator('#walking').waitFor();
   stage='route';await p.waitForTimeout(2320);await p.click('#exitWalk')
 }
 const jump=async (i)=>{
   await p.click('#places');
   const sel='#cards .listing:nth-child('+(i+1)+') .place';
   await p.click(sel);
   await p.waitForFunction(name=>document.querySelector('#spot')?.textContent===name,views[i].name);
   await settle(p)
 };
 const rate=async (key)=>{
   stage=key;await settle(p);await p.waitForTimeout(650);
   await p.evaluate(()=>window.frameTimes=[]);
   await p.waitForTimeout(3150);
   const [fps,n]=await p.evaluate(()=>{
     const ts=window.frameTimes;
     return [Math.round((ts.length-1)*1e4/(ts.at(-1)-ts[0]))/10,ts.length]
   });
   assert.ok(n>1);rendered.push({key,fps,frames:n});await sample(key)
 };
 for(const [i,key] of [[0,'stadium'],[2,'sakura'],[14,'bamboo'],[24,'hillroad']]){
   await jump(i);await rate(key)
 }
 for(let round=0;round<2;round++){
   stage='round'+(round+1);
   for(const [i,v] of views.entries()){
     await jump(i);await sample(stage+'-'+v.key)
   }
   await p.waitForTimeout(770);console.log(stage,seconds(),memory.at(-1))
 }
 await p.click('#home');await p.waitForTimeout(1050);await rate('stadium2');
 const result={name,version:browser.version(),elapsed:seconds(),rendered,memory,counters,errors,
   summary:{maxHeap:Math.max(...memory.map(v=>v.heapMiB)),dedicated:counters.length?Math.max(...counters.map(v=>v.dedicatedMiB)):null,baseline:counters.filter(v=>v.stage==='blank').at(-1)?.dedicatedMiB}};
 await writeFile('shots/benchmark-'+name+'.json',JSON.stringify(result,null,2));
 console.log('stats',JSON.stringify(result.summary),JSON.stringify(rendered));
 assert.deepEqual(errors,[]);
 assert.ok(memory.every(a=>a.mode===(name==='lite'?'true':'false')))
}finally{gpu?.kill();await browser.close()}
