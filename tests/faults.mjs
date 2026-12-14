// node tests/faults.mjs --unit       isolated image lifecycle, no browser
// node tests/faults.mjs              Vite + Chrome, hold/abort/recover two PNGs
// node tests/faults.mjs --worker-error   also inject a worker message failure
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {byKey} from '../src/views.js';
import {settle} from './settle.mjs';

async function unit(){
  const {signRequests}=await import('../src/sign-requests.js');
  const {printTexture}=await import('../src/furnishings.js');
  const {DefaultLoadingManager,MeshBasicMaterial,Mesh,Group}=await import('three');
  const network=new EventTarget(),images=[],timers=new Map();
  globalThis.addEventListener=network.addEventListener.bind(network);
  globalThis.removeEventListener=network.removeEventListener.bind(network);
  const online=()=>network.dispatchEvent(new Event('online'));
  Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
  globalThis.Image=class {
    constructor(){images.push(this)}
    removeAttribute(k){delete this[k]}
  };
  let serial=0;
  const original={setTimeout,clearTimeout};
  globalThis.setTimeout=(run,ms)=>{timers.set(++serial,{ms,run});return serial};
  globalThis.clearTimeout=id=>timers.delete(id);
  const tick=ms=>{
    const matches=[...timers].filter(([,t])=>t.ms===ms);assert.equal(matches.length,1);
    const [id,t]=matches[0];timers.delete(id);t.run()
  };
  try{
    const signs=signRequests();
    const attach=()=>{
      const root=new Group(),map=printTexture('campus-signs.png');
      // Two materials using the same map must result in a single PNG request.
      root.add(new Mesh(undefined,new MeshBasicMaterial({map})),new Mesh(undefined,new MeshBasicMaterial({map})));
      signs.attach(root);return map;
    };
    const state=(pending,failed)=>assert.deepEqual(signs.stats(),{signsPending:pending,signsFailed:failed});
    const a=attach();state(1,0);assert.equal(images.length,1);
    const late=images.at(-1).onload;tick(8000);state(1,0);tick(600);
    images.at(-1).onerror();tick(2200);images.at(-1).onerror();state(0,1);
    online();state(1,0);const recovered=images.at(-1);recovered.onload();state(0,0);
    late();assert.equal(a.image,recovered);assert.equal(a.version,1);
    const b=attach(),abandoned=images.at(-1),stale=abandoned.onload;
    b.dispose();assert.equal(abandoned.src,undefined);stale();online();state(0,0);assert.equal(b.image,null);
    navigator.onLine=false;const c=attach();state(0,1);navigator.onLine=true;online();state(1,0);
    images.at(-1).onerror();c.dispose();assert.equal(timers.size,0);state(0,0);
    navigator.onLine=false;DefaultLoadingManager.setURLModifier(url=>'data:image/png;base64,STUB');
    const embedded=attach();state(1,0);assert.match(images.at(-1).src,/^data:image/);images.at(-1).onload();state(0,0);
    assert.equal(embedded.image,images.at(-1));assert.equal(embedded.anisotropy,8);
    attach();signs.close();state(0,0);assert.equal(timers.size,0);
    console.log('Sign request lifecycle passed. Timeout, retries, reconnect, stale completion, embedded data, eviction and close.');
  } finally {Object.assign(globalThis,original)}
}

async function browserTest(){
  const {chromium}=await import('playwright-core');
  const inject=process.argv.includes('--worker-error');
  const url=new URL(process.env.DEV_URL||'http://127.0.0.1:5288/');url.searchParams.set('review','1');url.searchParams.set('view','stadium');
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
  let mode='hold',release;
  const held=new Promise(resolve=>release=resolve),report={inject,requests:[],errors:[],samples:[]};
  try{
    const page=await browser.newPage({viewport:{width:1120,height:680}});
    page.on('pageerror',e=>report.errors.push(e.message));
    await page.route('**/props/*.png',async route=>{
      const action=mode;
      report.requests.push({action,path:new URL(route.request().url()).pathname});
      if(action==='hold')await held;
      // The original intercepted request may already have been cancelled by eviction.
      if(action==='hold')return route.abort('aborted').catch(()=>{});
      if(action==='fail')return route.abort('internetdisconnected');
      return route.continue();
    });
    if(inject)await page.addInitScript(()=>{
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(message){
        if(message?.name==='国立武汉大学牌楼'){
          window.__injected=true;queueMicrotask(()=>this.dispatchEvent(new MessageEvent('messageerror')));return
        }
        return send.apply(this,arguments)
      }
    });
    const sample=async name=>{
      const stats=await page.evaluate(()=>survey.world.stream.stats());report.samples.push({name,stats});
      console.log(name,'pending/failed',stats.signsPending,stats.signsFailed,'fallbacks',stats.fallbacks);
      return stats
    };
    const jump=key=>page.evaluate(i=>{survey.control.visit(i);survey.shadowUpdate(true)},byKey[key]);
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:85000});await settle(page);
    await jump('gate');
    await page.waitForFunction(()=>{
      const s=survey.world.stream.stats();return s.active.includes('国立武汉大学牌楼')&&s.signsPending===2
    },null,{timeout:25000});
    await sample('geometry visible while both sign requests are stalled');
    await jump('stadium');
    await page.waitForFunction(()=>{
      const s=survey.world.stream.stats();return s.active.includes('行政楼与九一二南看台')&&!s.active.includes('国立武汉大学牌楼')&&!s.signsPending&&!s.signsFailed
    },null,{timeout:25000});
    await sample('gate evicted');release();mode='fail';
    await jump('gate');
    await page.waitForFunction(()=>{
      const s=survey.world.stream.stats();return s.active.includes('国立武汉大学牌楼')&&s.signsFailed===2&&document.body.dataset.detailReady==='false'
    },null,{timeout:30000});
    await sample('bounded retries exhausted');
    mode='ok';await page.evaluate(()=>window.dispatchEvent(new Event('online')));await settle(page);
    const final=await sample('restored');
    assert.equal(final.signsFailed,0);assert.equal(final.signsPending,0);assert.equal(final.errors,0);
    if(inject){assert.ok(await page.evaluate(()=>window.__injected));assert.ok(final.fallbacks>=1)}
    const seen=await page.evaluate(()=>{
      const found=new Set();
      for(const q of survey.world.structures)q.obj?.traverse(o=>{
        for(const m of [o.material].flat())if(m?.map?.userData.asset?.startsWith('props/')&&m.map.image?.naturalWidth>0)found.add(m.map.userData.asset)
      });
      return [...found].sort();
    });
    assert.deepEqual(seen,['props/campus-signs.png','props/motto-inscription.png']);
    assert.deepEqual(report.errors,[]);report.passed=true;
  }catch(e){report.passed=false;report.failure=e.stack;throw e}
  finally{
    release();await browser.close();await mkdir('shots',{recursive:true});
    await writeFile('shots/faults'+(inject?'-worker':'')+'.json',JSON.stringify(report,null,2)+'\n');
  }
}
if(process.argv.includes('--unit'))await unit();else await browserTest();
